// Perf audit (07.11, docs/performance): a LOCAL stand-in for Supabase Realtime + the few REST calls the online layer makes,
// so the real game (the vendored supabase-js RealtimeClient, js/online/realtime.js, authority.js, avatars.js) can be
// measured over a real websocket with no live project involved. Never points at, and never talks to, the live project.
//   * Phoenix channels protocol v1.0.0 as the vendored library speaks it: frames `[join_ref, ref, topic, event, payload]`;
//     phx_join / phx_leave / heartbeat / access_token answered with phx_reply ok; broadcast fanned out to the topic's other
//     members (self: false, as the game configures it); presence track -> presence_diff to every member (presence_state on
//     join), as Supabase Realtime does. No RLS, no database: everything in memory.
//   * REST: POST /rest/v1/rpc/<fn> answers rt_hello (registers the key), rt_who, rt_guilds, world_clock, and swallows
//     report_progress / save_character_world / social_state / staff_role (their call count, timing and body size are kept:
//     stats.rpc). Static files are served from ROOT so one server does for the page too.
//   * Network simulation (Phase 5 of the brief): setNetsim({ rtt, jitter, loss }) delays every frame to and from the
//     connections tagged `page` (the game pages; synthetic players are not delayed) by rtt/2 ± jitter/2 each way. Frames
//     keep their order (a websocket rides TCP: jitter never reorders it); a "lost" frame (probability `loss`) is delayed by
//     one extra rtt, as a TCP retransmit would, and the frames behind it wait (head-of-line blocking). So loss shows up as
//     stalls, which is what it does to a websocket in the real world.
//   * stats: messages and bytes in/out per topic, presence tracks, joins, per-connection counts; reset() zeroes them.
// Used by tests/perf/netaudit_load.mjs and tests/perf/netaudit_latency.mjs. Node 22, no dependencies.
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// ---------------------------------------------------------------- websocket frames (RFC 6455, text frames only)
function encodeFrame(str) {
  const b = Buffer.from(str), n = b.length;
  let h;
  if (n < 126) { h = Buffer.alloc(2); h[1] = n; }
  else if (n < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  h[0] = 0x81;
  return Buffer.concat([h, b]);
}
// parses whole frames out of `buf`; returns [{ op, data }], and the bytes left over
// supabase-js 2.x (serializer 2.0.0) sends a user broadcast as a binary frame: [3, joinRefLen, refLen, topicLen, eventLen,
// metaLen, encoding(0 binary, 1 json)] + joinRef + ref + topic + event + meta + payload. Turned back into the text frame
// the 1.0.0 serializer would have sent, so the rest of the stand-in sees one kind of frame.
function binaryBroadcast(b) {
  if (b[0] !== 3) return null;
  const [jl, rl, tl, el, ml, enc] = [b[1], b[2], b[3], b[4], b[5], b[6]]; let o = 7;
  const take = (n) => { const t = b.subarray(o, o + n).toString(); o += n; return t; };
  const joinRef = take(jl), ref = take(rl), topic = take(tl), event = take(el); o += ml;
  let payload; try { payload = enc === 1 ? JSON.parse(b.subarray(o).toString()) : {}; } catch { return null; }
  return JSON.stringify([joinRef || null, ref || null, topic, 'broadcast', { type: 'broadcast', event, payload }]);
}
function decodeFrames(buf) {
  const out = []; let i = 0;
  while (buf.length - i >= 2) {
    const b0 = buf[i], b1 = buf[i + 1], op = b0 & 0x0f, masked = !!(b1 & 0x80); let len = b1 & 0x7f, j = i + 2;
    if (len === 126) { if (buf.length - j < 2) break; len = buf.readUInt16BE(j); j += 2; }
    else if (len === 127) { if (buf.length - j < 8) break; len = Number(buf.readBigUInt64BE(j)); j += 8; }
    let mask = null; if (masked) { if (buf.length - j < 4) break; mask = buf.subarray(j, j + 4); j += 4; }
    if (buf.length - j < len) break;
    const data = Buffer.from(buf.subarray(j, j + len));
    if (mask) for (let k = 0; k < len; k++) data[k] ^= mask[k & 3];
    out.push({ op, data }); i = j + len;
  }
  return [out, buf.subarray(i)];
}

export function startRealtimeStub({ port, root = null, now = () => Date.now(), verbose = false } = {}) {
  const conns = new Set();            // { sock, tag, chans: Map(topic -> joinRef), presence: Map(topic -> key), inQ, outQ }
  const members = new Map();          // topic -> Set(conn)
  const presence = new Map();         // topic -> Map(key -> { meta, phx_ref })
  const keys = new Map();             // character_id -> { pubkey, name, level, appearance }
  const stats = { in: 0, out: 0, inBytes: 0, outBytes: 0, byEvent: {}, byTopic: {}, tracks: 0, joins: 0, rpc: {}, saves: [], conns: 0, dropped: 0 };
  let netsim = { rtt: 0, jitter: 0, loss: 0 };
  const log = (...a) => { if (verbose) console.log('[stub]', ...a); };
  const count = (o, k) => { o[k] = (o[k] || 0) + 1; };
  const set = (m, k) => { let s = m.get(k); if (!s) m.set(k, (s = new Set())); return s; };
  let refN = 0; const phxRef = () => String(++refN);

  // --------------------------------------------------------------- delivery with the simulated network (ordered)
  function sendRaw(c, arr) {
    const str = JSON.stringify(arr), frame = encodeFrame(str);
    stats.out++; stats.outBytes += str.length; count(stats.byEvent, 'out:' + arr[3]);
    c.outN++; c.outBytes += str.length;
    deliver(c, 'outQ', () => { if (!c.sock.destroyed) c.sock.write(frame); });
  }
  // one direction's queue: each item goes no earlier than the one before it (TCP keeps the order)
  function deliver(c, q, fn) {
    if (c.tag !== 'page' || (!netsim.rtt && !netsim.jitter && !netsim.loss)) return fn();
    const one = netsim.rtt / 2 + (Math.random() - .5) * netsim.jitter, lost = Math.random() < netsim.loss;
    if (lost) stats.dropped++;
    const t = Math.max(c[q], performance.now() + Math.max(0, one) + (lost ? netsim.rtt : 0));
    c[q] = t;
    setTimeout(fn, Math.max(0, t - performance.now()));
  }
  const reply = (c, joinRef, ref, topic, response = {}, status = 'ok') => sendRaw(c, [joinRef, ref, topic, 'phx_reply', { status, response }]);
  const fanout = (topic, arr, except = null) => { for (const m of members.get(topic) || []) if (m !== except) sendRaw(m, arr); };

  // --------------------------------------------------------------- presence (as Phoenix.Presence sends it)
  function presState(topic) { const o = {}; for (const [k, v] of presence.get(topic) || []) o[k] = { metas: [{ ...v.meta, phx_ref: v.phx_ref }] }; return o; }
  function track(c, topic, key, meta) {
    stats.tracks++;
    let P = presence.get(topic); if (!P) presence.set(topic, (P = new Map()));
    const old = P.get(key), ent = { meta, phx_ref: phxRef() }; P.set(key, ent); c.presence.set(topic, key);
    const diff = { joins: { [key]: { metas: [{ ...meta, phx_ref: ent.phx_ref }] } }, leaves: old ? { [key]: { metas: [{ ...old.meta, phx_ref: old.phx_ref }] } } : {} };
    fanout(topic, [null, null, topic, 'presence_diff', diff]);
  }
  function untrack(c, topic) {
    const key = c.presence.get(topic); if (!key) return; c.presence.delete(topic);
    const P = presence.get(topic), old = P?.get(key); if (!old) return; P.delete(key);
    fanout(topic, [null, null, topic, 'presence_diff', { joins: {}, leaves: { [key]: { metas: [{ ...old.meta, phx_ref: old.phx_ref }] } } }]);
  }
  function leave(c, topic) { untrack(c, topic); members.get(topic)?.delete(c); c.chans.delete(topic); }

  // --------------------------------------------------------------- one frame from a client
  function onFrame(c, str) {
    let m; try { m = JSON.parse(str); } catch { return; }
    const [joinRef, ref, topic, event, payload] = m;
    stats.in++; stats.inBytes += str.length; count(stats.byEvent, 'in:' + event); c.inN++; c.inBytes += str.length;
    if (topic === 'phoenix' && event === 'heartbeat') return reply(c, null, ref, 'phoenix');
    if (event === 'phx_join') {
      stats.joins++; set(members, topic).add(c); c.chans.set(topic, joinRef);
      reply(c, joinRef, ref, topic, { postgres_changes: [] });
      if (payload?.config?.presence?.enabled || topic.replace(/^realtime:/, '') === 'world') sendRaw(c, [null, null, topic, 'presence_state', presState(topic)]);
      return;
    }
    if (event === 'phx_leave') { leave(c, topic); return reply(c, joinRef, ref, topic); }
    if (event === 'access_token') return reply(c, joinRef, ref, topic);
    if (event === 'broadcast') {
      count(stats.byTopic, topic.replace(/^realtime:/, '').split(':')[0] + ':' + (payload?.event || '?'));
      fanout(topic, [null, null, topic, 'broadcast', payload], c);
      if (payload?.ack) reply(c, joinRef, ref, topic); // (the game sends with ack: false: no reply)
      return;
    }
    if (event === 'presence') {
      if (payload?.event === 'track') track(c, topic, c.presKey(topic) || payload.payload?.c || c.id, payload.payload || {});
      else if (payload?.event === 'untrack') untrack(c, topic);
      return reply(c, joinRef, ref, topic);
    }
    log('unknown event', event, topic);
  }

  // --------------------------------------------------------------- REST stand-ins
  async function rpc(fn, a, t0) {
    const S = stats.rpc[fn] ||= { n: 0, ms: 0, bytes: 0 }; S.n++; S.bytes += JSON.stringify(a || {}).length;
    const done = (r) => { S.ms += performance.now() - t0; return r; };
    if (fn === 'rt_hello') { const k = keys.get(a.p_character) || {}; keys.set(a.p_character, { ...k, pubkey: a.p_key }); return done({ character_id: a.p_character, name: k.name || 'P' + String(a.p_character).slice(-3), level: k.level || 40, appearance: k.appearance || {}, now: now() }); }
    if (fn === 'rt_who') return done((a.p_ids || []).filter((i) => keys.get(i)?.pubkey).map((i) => ({ character_id: i, name: keys.get(i).name || 'P' + i.slice(-3), level: keys.get(i).level || 40, appearance: keys.get(i).appearance || {}, pubkey: keys.get(i).pubkey })));
    if (fn === 'rt_guilds') return done([]);
    if (fn === 'world_clock') return done(now() / 1000);
    if (fn === 'save_character_world') { stats.saves.push(JSON.stringify(a.p_world || {}).length); return done((a.p_rev | 0) + 1); }
    if (fn === 'report_progress') return done({ level: a.p_level, exp: a.p_exp, drachma: a.p_drachma });
    if (fn === 'social_state') return done({ party: null, guild: null, friends: [], invites: [] });
    if (fn === 'staff_role') return done(null);
    return done(null);
  }

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'POST' && u.pathname.startsWith('/rest/v1/rpc/')) {
      const t0 = performance.now(); let body = ''; for await (const ch of req) body += ch;
      let a = {}; try { a = JSON.parse(body || '{}'); } catch { /* */ }
      const r = await rpc(u.pathname.slice('/rest/v1/rpc/'.length), a, t0);
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end(JSON.stringify(r));
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); return res.end(); }
    if (req.method === 'POST' && u.pathname === '/netsim') { let body = ''; for await (const ch of req) body += ch; try { Object.assign(netsim, JSON.parse(body)); } catch { /* */ } res.writeHead(200); return res.end(JSON.stringify(netsim)); }
    if (req.method === 'GET' && u.pathname === '/stub/stats') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(snapshot())); }
    if (!root) { res.writeHead(404); return res.end(); }
    const p = decodeURIComponent(u.pathname), f = path.join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  server.on('upgrade', (req, sock) => {
    const u = new URL(req.url, 'http://x');
    if (!u.pathname.startsWith('/realtime/v1')) { sock.destroy(); return; }
    const key = req.headers['sec-websocket-key'], acc = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
    const c = { sock, id: 'c' + (++stats.conns), tag: /page/.test(u.searchParams.get('apikey') || '') || u.searchParams.get('tag') === 'page' ? 'page' : 'synth', chans: new Map(), presence: new Map(), inQ: 0, outQ: 0, inN: 0, outN: 0, inBytes: 0, outBytes: 0, presKey: (topic) => c.presence.get(topic) || null };
    conns.add(c);
    let buf = Buffer.alloc(0);
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      const [frames, rest] = decodeFrames(buf); buf = rest;
      for (const f of frames) {
        if (f.op === 8) { sock.end(); break; }
        if (f.op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, f.data.length]), f.data])); continue; }
        let str;
        if (f.op === 2) { str = binaryBroadcast(f.data); if (!str) continue; } // (the page's client speaks protocol 2.0.0: a broadcast it sends is a binary frame)
        else if (f.op !== 1) continue;
        else str = f.data.toString();
        deliver(c, 'inQ', () => onFrame(c, str));
      }
    });
    const gone = () => { if (!conns.has(c)) return; conns.delete(c); for (const t of [...c.chans.keys()]) leave(c, t); };
    sock.on('close', gone); sock.on('error', gone); sock.on('end', gone);
  });
  function snapshot() { return { ...stats, netsim: { ...netsim }, conns: conns.size, members: Object.fromEntries([...members].map(([t, s]) => [t, s.size])) }; }
  return new Promise((res) => server.listen(port, '127.0.0.1', () => res({
    server, port, stats, snapshot, keys,
    setNetsim: (o) => { netsim = { ...netsim, ...o }; return netsim; },
    reset: () => { stats.in = stats.out = stats.inBytes = stats.outBytes = stats.tracks = stats.joins = stats.dropped = 0; stats.byEvent = {}; stats.byTopic = {}; stats.rpc = {}; stats.saves = []; for (const c of conns) { c.inN = c.outN = c.inBytes = c.outBytes = 0; } },
    conns: () => [...conns].map((c) => ({ id: c.id, tag: c.tag, chans: [...c.chans.keys()], inN: c.inN, outN: c.outN, inBytes: c.inBytes, outBytes: c.outBytes })),
    // a character the stand-in rt_hello / rt_who know by name and look (the synthetic players register theirs)
    character: (id, info) => keys.set(id, { ...(keys.get(id) || {}), ...info }),
    close: () => new Promise((r) => { for (const c of conns) c.sock.destroy(); server.close(() => r()); }),
  })));
}

// the page side (addInitScript): the game's client points at the stub, its REST calls go to the stub over HTTP (real round
// trips), the realtime library is the real vendored one; `tag=page` marks the socket for the network simulation
export const PAGE_STUB = ({ me, name, port }) => {
  if (!/^https?:$/.test(location.protocol)) return;
  (async () => {
    const C = await import('/js/online/client.js');
    const base = `http://127.0.0.1:${port}`;
    Object.assign(C.online, {
      configured: () => true, signedIn: () => true, accessToken: async () => 'tok',
      select: async () => [{ id: me, name }],
      rpc: async (fn, a) => { const r = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a || {}) }); return r.json(); },
    });
    Object.defineProperty(C.online, 'url', { get: () => base, configurable: true });
    Object.defineProperty(C.online, 'key', { get: () => 'stub&tag=page', configurable: true }); // (the apikey param carries the tag; the stub reads it)
  })();
};
