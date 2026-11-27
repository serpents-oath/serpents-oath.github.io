// BETA ONLINE, Phase H: the online layer the social features build on. One Supabase Realtime websocket per player
// (the official @supabase/supabase-js browser build, vendored and pinned: js/vendor/supabase-js-2.117.3.mjs, loaded only
// here, only when online play connects; the campaign never loads it and never opens a socket).
//
// The API other modules code against (keep these names):
//   rt.connect() / rt.disconnect()
//   rt.me()                      my own entry, as players() has the others' ({ character_id, name, level, zone, x, z, hp, ... });
//                                null while offline. rt.meId(): just my character_id
//   rt.players()                 Map character_id -> { character_id, name, level, weapon, appearance, zone, x, z, ry, anim,
//                                hp, maxHp, party_id, guild_id, guild_name, guild_emblem } of the OTHER players online.
//                                guild_id, guild_name and guild_emblem come from the server (rt_guilds), never from a message;
//                                party_id is what that player says (the social layer checks parties on the server itself)
//   rt.onPlayers(fn)             fn(players, { type: 'join' | 'leave' | 'update', ids }) on join, leave and update; returns off()
//   rt.setMyState(patch)         merged into what I publish: party_id, guild_id, guild_emblem (and any other small field) go
//                                with my presence on `world`; x, z, ry, anim, hp, maxHp are filled from the game every tick
//   rt.on(topic, fn)             fn(payload, { event, topic, from, signed }) for every message on a topic (e.g. 'party:<id>');
//                                joins the private channel when needed; returns off(). `from` is the sender's character_id when
//                                the message carried a valid signature (rt.send signs everything), else null: a message from
//                                the server (realtime.send in an RPC) or from no one we can vouch for
//   rt.send(topic, payload, event = 'msg')   a signed broadcast on a topic (the topic's RLS policy must let players write it)
//   rt.sendZone(event, payload) / rt.onZone(event, fn)   a signed broadcast on my zone channel to the players near me, and
//                                fn(payload, from) for every one from a player near me (online/shared.js: monster deaths)
//   rt.act(kind, ...args)        an action of mine the others play on my figure (sent with the next position, at once);
//                                attacks, rolls, skills, drinking and the cheer are picked up from the game by themselves
//   rt.playerEntity(character_id)  the three.js group of that player in the world (mine too), or null
//   rt.setOverhead(character_id, { hpBar, emblem, guild }) / rt.overhead(character_id)  the HP bar under a name (party
//                                members), the guild emblem and name beside it; the overhead element
//   rt.chat                      the chat (js/online/chat.js): rt.chat.registerCommand(fn), rt.chat.system(text), ...
//
// Channels (server/supabase/migrations/*_phase_h_realtime.sql has the policies; every channel is private):
//   world                  presence of everyone online: my character id, zone, and the slow state above, signed
//   zone:<id>              Broadcast of positions, a few a second while moving (one a second while everyone who listens is
//                          known to be over RT.far m away; a beat every few seconds while still), only
//                          while someone else is in or next to my zone; receivers interpolate (js/online/avatars.js)
//   chat:global            chat lines, written only by the chat_send RPC (js/online/chat.js)
//   player:<character_id>  mine alone: whispers (the whisper RPC) and social nudges (rt_nudge), both sent by the server
//   party:<party_id>       the members of that party (signed broadcasts: kills shared for EXP, refresh)
// Who sent what: each session makes an ECDSA P-256 key pair, and registers the public half for its own character with
// rt_hello. Presence and positions are signed; receivers check them against the key rt_who gives for that character, and
// take the name, level and look from the server, never from the message. So no one can move, show up or speak as another.
import { online as defaultClient } from './client.js';
import { isOnline } from '../mode.js';
import { HALF } from '../terrain.js';
import { PING, pingSample, pingReset } from '../netping.js'; // Roy 07.11: the PING next to the FPS (a heartbeat on this socket every 2 s)

export const RT = {
  hz: 5,              // position messages a second while moving
  // Perf audit 07.11 (docs/performance/03 §2.3): the server hands each position to every other player in the zone, so a zone of
  // n players costs n(n-1) x hz messages a second, and the Free plan's 100 msg/s covers the whole project (six players moving
  // at 5 Hz are already past it). With k others near, my rate is the smaller of hz and budget / ((k+1) k), never under hzMin:
  // one other (or two) still 5 a second, five others 2.3, eight others 2.
  budget: 70, hzMin: 2,
  beat: 3000,         // ms between position messages while standing still
  cell: 1000,         // m: an overworld zone is one cell of this size (the 10 km world: 10 x 10 cells)
  edge: 160,          // m: closer than this to a cell's border, the next cell is listened to as well
  presenceEvery: 60000, presenceMaxAge: 150000, // my presence is renewed each minute; one older than this is not believed
  // Roy 27.10: "after a few minutes we were in the same place and didn't see each other". A hidden tab's timers are slowed
  // to one a minute after five minutes (Chrome), so the beat it still sends (below: `hidden`) can be a minute apart
  stale: 75000,       // ms without a position (a stalled tab): the figure is taken out of the world (still listed while present)
  posKeep: 12000,     // ms: a player whose presence I lost but whose signed positions still come is kept for this long after the last one
  lonely: 10000,      // ms between beats when no one I know of is near (so a player whose presence I missed still finds me)
  heal: 3000, rejoin: 15000, // every `heal` ms the channels I want are checked; one not joined for `rejoin` ms is made again
  hidden: 2000,       // ms between ticks while the tab is hidden (the game's frames stop then; timers still run, slowed)
  actGap: 60,         // ms: an action goes out at once, but not closer than this to the message before
  // Perf (perf-online 05.11, interest management): while every other player near enough to listen (my zone or one beside it)
  // is known to be further than `far` m, my moving positions go out once every `farEvery` ms instead of `hz` a second. They
  // draw a figure only within 140 m (avatars.js AV.near) and monsters care within 150 m (authority.js AUTH.near): the margin
  // covers two riders closing at full gallop for over three seconds. Someone whose place I don't know keeps the full rate.
  // Same messages, same format: only fewer of them (a zone channel's broadcast is counted once per listener). ?rtnofar: off
  far: 300, farEvery: 1000,
  // the library, loaded on the first connect: a literal import() so the launcher's esbuild bundle carries it (lazily)
  vendor: () => import('../vendor/supabase-js-2.117.3.mjs'),
};
const NOFAR = typeof location !== 'undefined' && /[?&]rtnofar\b/.test(location.search);
const FAST = new Set(['x', 'y', 'z', 'ry', 'anim', 'hp', 'maxHp', 'stow', 'block']);
// the actions a figure plays (avatars.js), and the longest each may take (s): anything else in a message is dropped
export const ACTS = { a: 3, r: 1, s: 6, d: 2, c: 2, k: 6 }; // (k: a skill, its light on their side: online/remotefx.js)
const NAMED = new Set(['character_id', 'name', 'appearance', 'zone']); // never taken from a patch or a message
const FROM_SERVER = new Set(['guild_id', 'guild_name', 'guild_emblem', 'job2', 'job2_level']); // others': only from rt_guilds, never from their message
const LOCAL_ONLY = ['guild_emblem']; // mine: kept for rt.me(), never published (too big for presence; the server has it)
// a guild emblem from the server as an image URL (a base64 PNG only: it goes into a CSS url())
const emblemUrl = (b64) => (typeof b64 === 'string' && b64.length <= 41000 && /^[A-Za-z0-9+/]+=*$/.test(b64) ? 'data:image/png;base64,' + b64 : null);

const enc = new TextEncoder();
const b64u = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const round = (v, k = 100) => Math.round(v * k) / k;
// an action from a message, checked: [n, kind, ...args] with a known kind, a whole n, and short numbers and names only
function actOf(e) {
  if (!Array.isArray(e) || e.length > 8 || !Number.isInteger(e[0]) || ACTS[e[1]] == null) return null;
  const out = [e[0], e[1]];
  if (e[1] === 'k' && Number.isInteger(e[2]) && e[2] >= 0 && e[2] <= 999) out.push(e[2]); // (a v4 skill: its cell number, skillsv4/net.js)
  for (const v of e.slice(out.length)) out.push(typeof v === 'number' && Number.isFinite(v) ? Math.max(-99, Math.min(99, v)) : typeof v === 'string' ? v.slice(0, 32) : 0);
  return out;
}

// the zone a place belongs to: a realm (cave, temple, the underworld...) is its own; the overworld is cut into cells
export function zoneOf(g) {
  const R = g?.world?.realm;
  if (R) return 'r.' + String(R.id || 'realm').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 46);
  const p = g?.player?.pos; if (!p) return null;
  return `w.${Math.floor((p.x + HALF) / RT.cell)}.${Math.floor((p.z + HALF) / RT.cell)}`;
}
// the zones whose players I may see from here: mine, and in the overworld the cells whose border is near
export function zonesNear(g) {
  const z = zoneOf(g); if (!z) return [];
  if (!z.startsWith('w.')) return [z];
  const p = g.player.pos, cx = Math.floor((p.x + HALF) / RT.cell), cz = Math.floor((p.z + HALF) / RT.cell);
  const fx = (p.x + HALF) - cx * RT.cell, fz = (p.z + HALF) - cz * RT.cell, out = [z];
  const dx = fx < RT.edge ? -1 : fx > RT.cell - RT.edge ? 1 : 0, dz = fz < RT.edge ? -1 : fz > RT.cell - RT.edge ? 1 : 0;
  if (dx) out.push(`w.${cx + dx}.${cz}`);
  if (dz) out.push(`w.${cx}.${cz + dz}`);
  if (dx && dz) out.push(`w.${cx + dx}.${cz + dz}`);
  return out;
}
const neighbours = (a, b) => { // two zones close enough that their players might see each other
  if (a === b) return true;
  const m = /^w\.(-?\d+)\.(-?\d+)$/.exec(a), n = /^w\.(-?\d+)\.(-?\d+)$/.exec(b);
  return !!(m && n && Math.abs(m[1] - n[1]) <= 1 && Math.abs(m[2] - n[2]) <= 1);
};

export function createRealtime({ client = defaultClient, vendor = null } = {}) {
  let g = null, sb = null, socket = null, status = 'off', meId = null, meInfo = null, keys = null, offset = 0, seq = 0;
  const chans = new Map();          // topic -> { ch, ready: Promise, joined }
  const subs = new Map();           // topic -> Set of listeners (kept across reconnects: rt.on before or after connect)
  const fakes = new Set();          // (tests: players shown only in this tab, rt._test)
  const who = new Map();            // character_id -> { name, level, appearance, pub, key (CryptoKey) | null, at }
  const asking = new Set(); let askT = null;
  const pres = new Map();           // character_id -> { t, zone, slow } (newest verified presence)
  const fast = new Map();           // character_id -> { q, t, x, y, z, ry, anim, hp, maxHp, stow, at }
  const list = new Map();           // the players() map
  const playerFns = new Set(), changed = new Set();
  const mySlow = {}; let myFast = {}, lastSent = 0, lastPres = 0, presDirty = true, lastZoneKey = '', zoneTopics = new Set();
  const hooks = { entity: null, overhead: null, setOverhead: null }; // filled by the world layer (avatars.js / overhead.js)
  // Diagnostics (perf audit 07.11, js/netdiag.js reads these): plain counters, a few integer adds per message (nothing is
  // kept per message, nothing is shown unless the overlay is on). sent/recv count channel messages (presence tracks too),
  // bytes are JSON payload lengths; proc is the main-thread ms spent in deliver() (verify + handlers); dup/ooo/gap: position
  // messages by their sequence number (a gap is NOT proof of packet loss: Realtime may drop or reorder, and a sender's rate
  // change leaves none); late: positions older than the interpolation delay when they arrive (seen behind the shown time)
  const diag = { sent: 0, sentBytes: 0, recv: 0, recvBytes: 0, procMs: 0, procN: 0, dup: 0, ooo: 0, gap: 0, late: 0, reconnects: 0, joins: 0, joinFails: 0, tracks: 0, connectedAt: 0, lastRecvAt: 0, lastSendAt: 0 };
  const log = (...a) => { try { console.info('[online]', ...a); } catch { /* */ } };
  const now = () => Date.now() + offset; // the server's clock (rt_hello sends it)

  // ---------- signing ----------
  async function sign(obj) { const d = JSON.stringify(obj); const s = new Uint8Array(await crypto.subtle.sign(SIGN, keys.privateKey, enc.encode(d))); return { d, s: b64u(s) }; }
  async function verify(cid, msg) {
    const w = who.get(cid); if (!w?.key || typeof msg?.d !== 'string' || typeof msg?.s !== 'string') return false;
    try { return await crypto.subtle.verify(SIGN, w.key, unb64u(msg.s), enc.encode(msg.d)); } catch { return false; }
  }
  // who these characters are, from the server, a few at a time (and again when a key may have changed)
  function need(cid, again = false) {
    if (!cid || cid === meId) return;
    const w = who.get(cid);
    // (one we could not get a key for, because rt_who failed or had no row yet, is asked again after 10 s: before, it was never
    // asked again and that player stayed invisible for the whole session)
    if (w && !again && w.key) return;
    if (w && performance.now() - w.at < 10000) return;
    asking.add(cid);
    askT ||= setTimeout(askNow, 120);
  }
  async function askNow() {
    askT = null; const ids = [...asking].slice(0, 64); for (const i of ids) asking.delete(i);
    if (asking.size) askT = setTimeout(askNow, 120);
    if (!ids.length || status !== 'on') return;
    let rows = [];
    try { rows = await client.rpc('rt_who', { p_ids: ids }) || []; } catch (e) { log('rt_who', e.code || e.message); for (const i of ids) who.set(i, { at: performance.now(), key: null }); return; }
    for (const r of rows) {
      let key = null;
      try { key = await crypto.subtle.importKey('raw', unb64u(r.pubkey), ECDSA, false, ['verify']); } catch { key = null; }
      const old = who.get(r.character_id);
      who.set(r.character_id, { ...(old || {}), name: r.name, level: r.level, appearance: r.appearance || {}, job2: /^(warrior|archer|rogue|mage)$/.test(r.job2 || '') ? r.job2 : null, job2_level: r.job2 ? Math.max(1, Math.min(300, +r.job2_level || 1)) : null, pub: r.pubkey, key, at: performance.now() });
      guildAsk.add(r.character_id);
      if (old?.pub && old.pub !== r.pubkey) fast.delete(r.character_id); // a new session: its message numbers start again
    }
    for (const i of ids) if (!rows.some((r) => r.character_id === i)) who.set(i, { at: performance.now(), key: null });
    askGuilds();
    readPresence(); // the presences that waited for these keys
    for (const i of ids) { const p = pending.get(i); pending.delete(i); if (p) for (const m of p) onState(m); }
  }
  const pending = new Map(); // character_id -> a few position messages that came before its key
  // their guild (name, emblem) from the server: when first seen, and again when their presence says it changed
  const guildAsk = new Set();
  async function askGuilds() {
    const ids = [...guildAsk].slice(0, 64); for (const i of ids) guildAsk.delete(i);
    if (!ids.length || status !== 'on') return;
    for (const i of ids) { const w = who.get(i); if (w) w.gAt = performance.now(); }
    let rows = [];
    try { rows = await client.rpc('rt_guilds', { p_ids: ids }) || []; } catch (e) { log('rt_guilds', e.code || e.message); return; }
    for (const i of ids) {
      const w = who.get(i); if (!w) continue;
      const r = rows.find((x) => x.character_id === i);
      w.guild_id = r?.guild_id || null; w.guild_name = r?.guild_name || null; w.guild_emblem = r ? emblemUrl(r.emblem) : null;
      if (list.has(i)) { mergeInto(list.get(i), i); changed.add(i); }
    }
    if (guildAsk.size) askGuilds();
  }

  // ---------- channels ----------
  function channel(topic, opts = {}) {
    let c = chans.get(topic);
    if (c) return c;
    const ch = socket.channel(topic, { config: { private: true, broadcast: { self: !!opts.self, ack: false }, ...(opts.presence ? { presence: { key: meId, enabled: true } } : {}) } });
    c = { ch, topic, joined: false, opts, made: performance.now() };
    ch.on('broadcast', { event: '*' }, (m) => deliver(c, m));
    if (opts.onPresence) ch.on('presence', { event: 'sync' }, opts.onPresence); // (every callback before subscribe())
    c.ready = new Promise((res) => {
      ch.subscribe((st, err) => {
        if (chans.get(topic) !== c) return; // (an old channel of this topic, made again since)
        if (st === 'SUBSCRIBED') { c.joined = true; c.lastSt = st; c.downAt = 0; diag.joins++; res(true); opts.onJoin?.(); }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { c.joined = false; c.lastSt = st; c.downAt ||= performance.now(); diag.joinFails++; res(false); if (err) log(topic, st, err.message || err); }
      });
    });
    chans.set(topic, c);
    return c;
  }
  function leave(topic) { const c = chans.get(topic); if (!c) return; chans.delete(topic); try { socket.removeChannel(c.ch); } catch { /* */ } }
  async function deliver(c, m) {
    const p = m.payload ?? {};
    diag.recv++; diag.lastRecvAt = performance.now(); if (typeof p.d === 'string') diag.recvBytes += p.d.length + (typeof p.s === 'string' ? p.s.length : 0) + 60; // (the signed body and signature; ~60 bytes of framing)
    if (c.topic.startsWith('zone:') && m.event === 'st') { const t0 = performance.now(); await onState(p); diag.procMs += performance.now() - t0; diag.procN++; return; }
    if (c.topic.startsWith('zone:') && zoneFns.has(m.event)) { const t0 = performance.now(); await onZoneEvent(m.event, p); diag.procMs += performance.now() - t0; diag.procN++; return; }
    const fns = subs.get(c.topic); if (!fns?.size) return;
    let payload = p, from = null, signed = false;
    if (p && typeof p.d === 'string' && typeof p.s === 'string' && typeof p.c === 'string') { // a signed message (rt.send)
      if (!who.get(p.c)?.key) { need(p.c); await new Promise((r) => setTimeout(r, 400)); }
      if (!(await verify(p.c, p))) return; // forged or unknown: dropped
      try { payload = JSON.parse(p.d).p; } catch { return; }
      from = p.c; signed = true;
    }
    for (const fn of [...fns]) { try { fn(payload, { event: m.event, topic: c.topic, from, signed }); } catch (e) { console.error(e); } }
  }

  // ---------- presence on `world` ----------
  async function track() {
    // (not joined, or the track fails: presDirty stays, and the next tick tries again; before, a zone change made while the
    // world channel was rejoining was lost for a whole minute, and the others kept me in my old zone)
    const w = chans.get('world'); if (!w?.joined || !keys) { presDirty = true; return; }
    const z = zoneOf(g);
    const sl = { ...mySlow }; for (const k of LOCAL_ONLY) delete sl[k]; // (the emblem: the others get it from the server)
    const msg = await sign({ c: meId, t: now(), z, sl });
    presDirty = false; lastPres = performance.now(); diag.tracks++; diag.sent++; diag.sentBytes += msg.d.length + msg.s.length + 60;
    try { const r = await w.ch.track({ c: meId, ...msg }); if (r && r !== 'ok') { presDirty = true; log('track', r); } } catch (e) { presDirty = true; log('track', e.message || e); }
  }
  let presGen = 0; const presOk = new Map(); // character_id -> the presence entry last verified { s, dd (its signed text), pub, d }
  async function readPresence() {
    const w = chans.get('world'); if (!w) return;
    const gen = ++presGen, state = w.ch.presenceState(), seen = new Set(), found = new Map();
    for (const [key, metas] of Object.entries(state)) {
      if (key === meId) continue;
      let best = null;
      for (const m of metas || []) {
        if (m.c !== key || typeof m.d !== 'string') continue;
        const wk = who.get(key);
        if (!wk?.key) { need(key); continue; }
        // Perf (perf-online 05.11): every sync of the world channel (anyone's join, leave or renewal) hands over the whole list,
        // and each entry was verified again: N signatures on every page for every one of N players' renewals. One already
        // verified (the same signed text and signature, under the same key) is not checked again
        let d; const pc = presOk.get(key);
        if (pc && pc.s === m.s && pc.dd === m.d && pc.pub === wk.pub) d = pc.d;
        else {
          if (!(await verify(key, m))) { need(key, true); continue; }
          try { d = JSON.parse(m.d); } catch { continue; }
          presOk.set(key, { s: m.s, dd: m.d, pub: wk.pub, d });
        }
        if (d.c !== key || !Number.isFinite(d.t) || now() - d.t > RT.presenceMaxAge) continue;
        if (!best || d.t > best.t) best = d;
      }
      if (best) { seen.add(key); found.set(key, { t: best.t, zone: typeof best.z === 'string' ? best.z : null, slow: best.sl && typeof best.sl === 'object' ? best.sl : {} }); }
    }
    for (const k of presOk.keys()) if (!(k in state)) presOk.delete(k); // (gone from the list: forgotten)
    if (gen !== presGen) return; // a newer look at the presence list is under way
    for (const [k, v] of found) pres.set(k, v);
    // (one missing from the list whose signed positions still come is kept, marked, until they stop: realtime.js frame)
    for (const k of [...pres.keys()]) if (!seen.has(k) && !fakes.has(k)) { if (posFresh(k)) pres.get(k).viaPos = true; else pres.delete(k); }
    rebuild();
  }

  // ---------- positions on zone:<id> ----------
  async function onState(p) {
    const cid = p?.c; if (typeof cid !== 'string' || cid === meId) return;
    if (!who.get(cid)?.key) { need(cid); const q = pending.get(cid) || []; q.push(p); if (q.length > 3) q.shift(); pending.set(cid, q); return; }
    if (!(await verify(cid, p))) { need(cid, true); return; }
    let d; try { d = JSON.parse(p.d); } catch { return; }
    applyState(cid, d);
  }
  // a verified position message's body (also rt._test.state: the same path for a crowd of test players, tools/crowdprof.mjs)
  function applyState(cid, d) {
    if (d.c !== cid || !Number.isFinite(d.q) || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return;
    const f = fast.get(cid);
    if (f && d.q <= f.q) { if (d.q === f.q) diag.dup++; else diag.ooo++; return; } // an old or replayed message
    if (f && d.q > f.q + 1) diag.gap += d.q - f.q - 1;
    if (Number.isFinite(d.t) && now() - d.t > 260 + 200) diag.late++; // (older than the avatars' delay plus one send interval when it arrives: shown late or extrapolated over)
    const s = { q: d.q, t: d.t, x: d.x, y: Number.isFinite(d.y) ? d.y : null, z: d.z, ry: +d.r || 0, anim: String(d.a || 'idle').slice(0, 12), hp: +d.h || 0, maxHp: +d.m || 0, stow: !!d.k, block: !!d.b, unseen: !!d.v, zone: typeof d.zn === 'string' ? d.zn.slice(0, 50) : null, at: performance.now(), act: actOf(d.e) };
    fast.set(cid, s);
    // a signed position is proof enough that they are here: if their presence has not reached me (a lost sync, a world
    // channel that was rejoining), they are listed from it until it does
    if (!pres.has(cid)) pres.set(cid, { t: d.t, zone: s.zone, slow: {}, viaPos: true });
    else if (pres.get(cid).viaPos) pres.get(cid).zone = s.zone;
    hooks.onState?.(cid, s);
    if (!list.has(cid)) rebuild(); else { mergeInto(list.get(cid), cid); changed.add(cid); }
  }
  function mergeInto(o, cid) {
    const w = who.get(cid) || {}, pr = pres.get(cid) || { slow: {} }, f = fast.get(cid) || {};
    const sl = pr.slow || {};
    for (const [k, v] of Object.entries(sl)) if (!NAMED.has(k) && !FAST.has(k) && !FROM_SERVER.has(k)) o[k] = v;
    o.character_id = cid; o.name = w.name || '?'; o.appearance = w.appearance || {};
    o.level = Number.isFinite(+sl.level) && +sl.level > 0 ? +sl.level : w.level || 1;
    o.weapon = typeof sl.weapon === 'string' ? sl.weapon : o.appearance.weapon || null;
    o.zone = (f.zone && f.at && performance.now() - f.at < RT.posKeep ? f.zone : null) || pr.zone || f.zone || null; // (the zone in their last position is newer than their presence's)
    o.x = f.x ?? null; o.y = f.y ?? null; o.z = f.z ?? null; o.ry = f.ry ?? 0; o.anim = f.anim || 'idle'; o.stow = !!f.stow;
    o.hp = f.hp ?? null; o.maxHp = f.maxHp ?? null;
    o.party_id = sl.party_id ?? null;
    o.job2 = w.job2 ?? null; o.job2_level = w.job2_level ?? null; // the second job and its level: the server's (rt_who), never their message
    o.guild_id = w.guild_id ?? null; o.guild_name = w.guild_name ?? null; o.guild_emblem = w.guild_emblem ?? null;
    // their presence says another guild than the server told us: ask the server again (not more than every 5 s)
    if ((sl.guild_id ?? null) !== (w.guild_id ?? null) && w.key && !fakes.has(cid) && performance.now() - (w.gAt || 0) > 5000) { w.gAt = performance.now(); guildAsk.add(cid); setTimeout(askGuilds, 0); }
    o.seenAt = f.at || 0;
    return o;
  }
  // players(): everyone with a verified presence
  function rebuild() {
    const joined = [], left = [];
    for (const cid of pres.keys()) if (!list.has(cid)) { list.set(cid, mergeInto({}, cid)); joined.push(cid); } else { mergeInto(list.get(cid), cid); changed.add(cid); }
    for (const cid of [...list.keys()]) if (!pres.has(cid)) { list.delete(cid); fast.delete(cid); left.push(cid); }
    if (joined.length) { emit('join', joined); lastSent = 0; } // someone new: they get my place at once
    if (left.length) emit('leave', left);
  }
  function emit(type, ids) { for (const fn of playerFns) { try { fn(list, { type, ids }); } catch (e) { console.error(e); } } }

  const p_ladder = () => !!g?.player?.ladder; // ladder176: on a ladder she moves up and down only (climb.js)
  // what the game shows of me now
  function readMe() {
    const p = g?.player, H = g?.hero; if (!p?.pos) return null;
    const a = p.anim || {};
    const anim = p.dead ? 'dead' : p.ladder ? p.ladder.anim : p.swimming ? 'swim' : (p.mounted || p.boat) ? 'ride' : a.moving ? (a.run ? 'run' : 'walk') : 'idle';
    return { x: round(p.pos.x), y: round(p.pos.y), z: round(p.pos.z), ry: round(p.facing || 0, 1000), anim, hp: Math.round(H?.hp ?? p.hp ?? 0), maxHp: Math.round(H?.maxHp ?? p.maxHp ?? 0), stow: !!p.rig?._stowed, block: !!(a.block && !p.dead), unseen: !!p._rogUnseen && !p.dead }; // (unseen: Roy 26.11, the rogue's Unseen Step, js/skillsv4/rog/runtime.js)
  }
  function zoneSubs() {
    const want = new Set(zonesNear(g).map((z) => 'zone:' + z));
    const key = [...want].sort().join();
    if (key === lastZoneKey) return;
    lastZoneKey = key;
    for (const t of zoneTopics) if (!want.has(t)) leave(t);
    for (const t of want) if (!zoneTopics.has(t)) channel(t, zoneOpts());
    zoneTopics = want;
    presDirty = true; // my zone changed: everyone hears it
  }
  // anyone online who could see me (in my zone or a cell next to it)
  // how many others could see me (the same test as someoneNear), and from it the rate my moving positions go out at
  function nearCount(z) {
    let n = 0;
    for (const p of pres.values()) if (p.zone && neighbours(p.zone, z)) n++;
    for (const [cid, f] of fast) if (!pres.has(cid) && f.zone && neighbours(f.zone, z)) n++;
    return n;
  }
  let hzAt = 0, hzVal = RT.hz;
  function hzNow(z, t) {
    if (t - hzAt > 1000) { hzAt = t; const k = nearCount(z); hzVal = k < 2 ? RT.hz : Math.max(RT.hzMin, Math.min(RT.hz, RT.budget / ((k + 1) * k))); }
    return hzVal;
  }
  function someoneNear(z) {
    for (const p of pres.values()) if (p.zone && neighbours(p.zone, z)) return true;
    for (const f of fast.values()) if (f.zone && neighbours(f.zone, z)) return true;
    return false;
  }
  const posFresh = (cid) => { const f = fast.get(cid); return !!f && performance.now() - f.at < RT.posKeep; };
  // every other player who could see me (as someoneNear) is known to be further than RT.far from me (me: {x, z})
  function othersFar(me, z) {
    if (!(RT.far < Infinity) || NOFAR) return false;
    let any = false; const t = performance.now();
    for (const [cid, p] of pres) {
      const f = fast.get(cid), zn = (f && t - f.at < RT.posKeep && f.zone) || p.zone;
      if (!zn || !neighbours(zn, z)) continue;
      if (!f || t - f.at > RT.posKeep || !Number.isFinite(f.x) || !Number.isFinite(f.z)) return false; // (where they are is not known: as if near)
      if ((f.x - me.x) ** 2 + (f.z - me.z) ** 2 < RT.far * RT.far) return false;
      any = true;
    }
    return any;
  }

  // ---------- my actions (Roy 27.10: "even when I see my friend, I don't see any of his animation: no attack, no running")
  // Each frame the game's own state of her is watched for the start of a blow, a roll, a skill, a drink or the cheer; the
  // start goes out with the next position, at once ([n, kind, ...]: n counts them, so each plays once on the others' side)
  // (a short queue: a skill's act and the blow in the same frame both go out, one a message, 60 ms apart)
  let actN = 0, was = {}, kSerial = -1; const actQs = [];
  function queueAct(kind, ...args) { if (actQs.length >= 4) actQs.shift(); actQs.push([++actN, kind, ...args]); }
  // a skill I cast (skills.js castSkill calls g.onSkillCast): its id, where my target stood relative to me, and the pose, so the
  // others draw its light (online/remotefx.js: generic, visual only). Pose-less skills (on the move) are only this.
  function queueSkill(id, tgt, v2 = null) { // (v2: skills v2's own id when id is its legacy id, sent as the act's eighth field: js/skillsv2/net.js)
    const p = g?.player; if (!p?.pos || typeof id !== 'string') return;
    const dx = tgt?.pos ? round(Math.max(-99, Math.min(99, tgt.pos.x - p.pos.x)), 10) : 0, dz = tgt?.pos ? round(Math.max(-99, Math.min(99, tgt.pos.z - p.pos.z)), 10) : 0;
    const posed = p.skillT >= 0 && p.skillId === (v2 || id) && p.skillAnim;
    if (posed) kSerial = p.skillSerial;
    const v4 = /^SKL-\d{3}$/.test(id) ? +id.slice(4) : null; // (a v4 skill goes as its cell number n: skillsv4/net.js)
    queueAct('k', v4 ?? id.slice(0, 32), dx, dz, posed ? String(p.skillAnim + (p.skillPV ? '~' + p.skillPV : '')).slice(0, 24) : 0, round(p.skillDur || .5), ...(typeof v2 === 'string' && v2 && v2 !== id ? [v2.slice(0, 32)] : []));
  }
  function watchActs() {
    const p = g?.player; if (!p || p.dead) { was = {}; return; }
    const atk = p.atk ?? -1, roll = p.roll ?? -1, sk = p.skillT ?? -1, dr = p.drinkT ?? -1, ch = p.cheerT ?? -1, cg = p.charge ?? -1;
    if (atk >= 0 && (!(was.atk >= 0) || atk < was.atk || p.move !== was.move)) queueAct('a', p.anim?.combo ?? p.combo ?? 0, round(p.atkDur || .5), typeof p.anim?.move === 'string' ? p.anim.move.slice(0, 16) : 0);
    else if (roll >= 0 && (!(was.roll >= 0) || roll < was.roll)) queueAct('r', .38);
    else if (sk >= 0 && (!(was.sk >= 0) || sk < was.sk || p.skillId !== was.skId) && p.skillAnim && p.skillSerial !== kSerial) queueAct('s', String(p.skillAnim + (p.skillPV ? '~' + p.skillPV : '')).slice(0, 24), round(p.skillDur || .5)); // ('cast~3': the pose and the skill's way of playing it, js/posevar.js)
    else if (cg >= 0 && !(was.cg >= 0) && p.style?.drawHold) queueAct('s', 'chargeHold', ACTS.s); // Roy 05.11: a bow's held charge, drawn and crouching on their side too (until her shot replaces it)
    else if (dr >= 0 && !(was.dr >= 0)) queueAct('d', .383, ...(p.anim?.eat ? [p.anim.eat.id] : [])); // (Roy 27.11: a food draught's id, so the others see her eat it: avatars.js)
    else if (ch >= 0 && !(was.ch >= 0)) queueAct('c', 1.1);
    was = { atk, roll, sk, dr, ch, cg, move: p.move, skId: p.skillId };
  }
  let sending = false, mySeq = 0, lastTrack = 0;
  async function tick() {
    if (status !== 'on' || !g?.player) return;
    zoneSubs();
    const t = performance.now();
    if (t - lastHeal > RT.heal) heal(t);
    if ((presDirty || t - lastPres > RT.presenceEvery) && t - lastTrack > 1500) { lastTrack = t; track(); }
    watchActs();
    const me = readMe(); if (!me) return;
    const z = zoneOf(g), c = chans.get('zone:' + z);
    const moved = !myFast.x || Math.hypot(me.x - myFast.x, me.z - myFast.z) > .05 || (p_ladder() && Math.abs(me.y - myFast.y) > .05) || Math.abs(me.ry - myFast.ry) > .05 || me.anim !== myFast.anim || me.stow !== myFast.stow || me.hp !== myFast.hp || me.block !== myFast.block || me.unseen !== myFast.unseen;
    const near = someoneNear(z);
    const due = actQs.length ? t - lastSent > RT.actGap : t - lastSent > (!near ? RT.lonely : moved ? (othersFar(me, z) ? RT.farEvery : 1000 / hzNow(z, t)) : RT.beat);
    if (!due || sending || !c?.joined) return;
    if (!near && actQs.length) { actQs.length = 0; return; } // (no one to show it to)
    sending = true; lastSent = t; myFast = me;
    const e = actQs.shift() || null;
    try {
      const msg = await sign({ c: meId, q: ++mySeq, t: now(), x: me.x, y: me.y, z: me.z, r: me.ry, a: me.anim, h: me.hp, m: me.maxHp, k: me.stow ? 1 : 0, ...(me.block ? { b: 1 } : {}), ...(me.unseen ? { v: 1 } : {}), ...(e ? { e } : {}), zn: z });
      diag.sent++; diag.sentBytes += msg.d.length + msg.s.length + 60; diag.lastSendAt = performance.now();
      await c.ch.send({ type: 'broadcast', event: 'st', payload: { c: meId, ...msg } });
    } catch (e) { log('send', e.message || e); } finally { sending = false; }
    seq = mySeq;
  }
  // the channels I want, kept joined: one that has not been joined for RT.rejoin ms (a join that timed out, a channel the
  // server closed, a socket that came back without it) is made again. The library rejoins by itself after most drops,
  // but not after every one, and before this nothing did: a zone channel lost once stayed lost until I changed zone
  let lastHeal = 0, sockDown = 0;
  function heal(t = performance.now()) {
    lastHeal = t;
    if (status !== 'on' || !socket) return;
    const up = socket.isConnected?.() ?? true;
    if (!up) { sockDown ||= t; if (t - sockDown > RT.rejoin) { sockDown = t; diag.reconnects++; try { log('socket down: connecting again'); socket.connect?.(); } catch { /* */ } } } else sockDown = 0;
    const want = ['world', 'player:' + meId, ...zoneTopics, ...subs.keys()];
    for (const topic of new Set(want)) {
      const c = chans.get(topic);
      if (!c) { channel(topic, topic === 'world' ? worldOpts() : topic.startsWith('zone:') ? zoneOpts() : {}); continue; }
      if (c.joined) continue;
      const since = c.downAt || c.made;
      if (t - since < RT.rejoin) continue;
      log(topic, 'not joined (' + (c.lastSt || 'waiting') + '): joining again');
      const opts = c.opts; leave(topic); channel(topic, opts);
    }
  }
  const worldOpts = () => ({ presence: true, onPresence: () => readPresence(), onJoin: () => { presDirty = true; track(); } });
  const zoneOpts = () => ({ onJoin: () => { lastSent = 0; } });
  // a hidden tab: the game's frames stop (no requestAnimationFrame), so nothing would be sent and the others would lose me;
  // a slow timer keeps my presence and a beat of my (still) position going, and the channels joined. Back in view: my
  // presence and position at once
  let hidT = null;
  function onVis() {
    if (typeof document === 'undefined') return;
    if (document.hidden) { if (!hidT) hidT = setInterval(() => { if (status === 'on') { tick(); flush(); } }, RT.hidden); }
    else { clearInterval(hidT); hidT = null; if (status === 'on') { presDirty = true; lastSent = 0; lastTrack = 0; heal(); tick(); } }
  }
  function onZoneEvent(event, p) {
    return (async () => {
      const cid = p?.c; if (typeof cid !== 'string' || cid === meId || typeof p.d !== 'string') return;
      if (!who.get(cid)?.key) { need(cid); await new Promise((r) => setTimeout(r, 400)); }
      if (!(await verify(cid, p))) { need(cid, true); return; }
      let d; try { d = JSON.parse(p.d); } catch { return; }
      if (d.c !== cid) return;
      for (const fn of [...(zoneFns.get(event) || [])]) { try { fn(d.p, cid); } catch (e) { console.error(e); } }
    })();
  }
  const zoneFns = new Map(); // event -> Set(fn)
  // a frame of the game: zone channels, presence, my position, and the batched 'update' to listeners
  function frame() {
    if (status !== 'on') return;
    tick();
    const t = performance.now();
    if (fakes.size) rt._test.tick();
    flush(t);
  }
  function flush(t = performance.now()) {
    for (const [cid, f] of fast) if (t - f.at > RT.stale && list.has(cid)) { fast.delete(cid); mergeInto(list.get(cid), cid); changed.add(cid); }
    let gone = false;
    for (const [cid, p] of pres) if (p.viaPos && !fakes.has(cid) && !posFresh(cid)) { pres.delete(cid); gone = true; } // (listed from their positions alone, and those stopped)
    if (gone) rebuild();
    if (changed.size) { const ids = [...changed]; changed.clear(); emit('update', ids); }
  }

  // ---------- the ping (Roy 07.11: "Add PING please. Where the FPS is shown, show the PING too.") ----------
  // Every PING.every ms a Phoenix heartbeat frame of our own goes down the same websocket the positions ride (the library's
  // own heartbeat stays as it is, every 25 s); the server answers with the same ref, and the round trip is the ping
  // (js/netping.js has the numbers; fpsmeter.js and perfhud.js show them). The library's socket is reached through its
  // adapter (vendor: RealtimeClient.socketAdapter.socket, the Phoenix Socket: push, makeRef, onMessage); a stand-in socket
  // without them (the tests' stubs) measures nothing, and the HUD shows "—". One pending ping at a time; one unanswered for
  // PING.timeout ms counts as lost and the next goes out. No allocation per ping beyond the one small frame object.
  let pingT = null, pingRef = null, pingAt = 0, pingOff = null, beatT = null, seen = 0, stallFrom = 0, stallTo = 0;
  // the network part of a raw round trip: when the main thread was stalled (`alive` = the last time it was seen running), the
  // answer arrived no earlier than `alive`, so the round trip was at most alive - pingAt (+ half a beat, the beat's own resolution)
  const pingNet = (raw, alive) => (alive == null ? raw : Math.max(0, Math.min(raw, alive - pingAt + PING.beat / 2)));
  const phoenix = () => socket?.socketAdapter?.socket || socket;
  function startPing() {
    stopPing(); pingReset();
    const ph = phoenix();
    if (!ph || typeof ph.push !== 'function' || typeof ph.makeRef !== 'function' || typeof ph.onMessage !== 'function') return;
    // The answer is read in a websocket message task, which the browser runs only when the main thread is free: a long frame
    // (a chunk build, a GC, a village appearing) delays that task and the raw difference then reads "200 ms" on a quiet
    // network. A 50 ms beat records the last time the main thread was seen alive; when the answer is handled after a stall
    // (the beat is overdue), it cannot have arrived before the thread was last seen alive (it would have been handled then),
    // so the network part is (last seen - sent) at most; that, not the stall, is what is shown (PING.raw keeps the plain difference).
    seen = performance.now(); stallFrom = stallTo = 0;
    beatT = setInterval(() => { const n = performance.now(); if (n - seen > PING.beat * 2) { stallFrom = seen; stallTo = n; } seen = n; }, PING.beat); // (a late beat = a stall: when it began, when it ended)
    const ref = ph.onMessage((m) => {
      if (!(pingRef && m && m.ref === pingRef && m.topic === 'phoenix')) return;
      pingRef = null;
      const now = performance.now(), raw = now - pingAt;
      // stalled: the beat is overdue (this task came first), or it already ran and noted a stall that ended within a beat before this task
      const alive = document.hidden ? null : now - seen > PING.beat * 2 ? seen : stallTo > pingAt && now - stallTo < PING.beat ? Math.max(stallFrom, pingAt) : null;
      pingSample(pingNet(raw, alive), raw);
    });
    pingOff = () => { try { ph.off?.([ref]); } catch { /* */ } };
    pingT = setInterval(() => {
      if (status !== 'on' || !(ph.isConnected?.() ?? true)) { pingRef = null; return; }
      if (pingRef) { if (performance.now() - pingAt < PING.timeout) return; PING.lost++; pingRef = null; PING.ms = null; }
      pingRef = ph.makeRef(); pingAt = performance.now(); PING.sent++;
      try { ph.push({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: pingRef }); } catch { pingRef = null; }
    }, PING.every);
  }
  function stopPing() { clearInterval(pingT); clearInterval(beatT); pingT = beatT = null; pingRef = null; pingOff?.(); pingOff = null; pingReset(); }

  // ---------- connect / disconnect ----------
  async function connect(opts = {}) {
    if (!isOnline()) return false; // the campaign never connects
    if (status === 'on' || status === 'connecting') return status === 'on';
    if (client.configured && !client.configured()) { status = 'off'; lastError = 'NOT_CONFIGURED'; return false; }
    if (!client.signedIn?.()) { status = 'off'; lastError = 'SIGNED_OUT'; return false; }
    if (!globalThis.crypto?.subtle) { status = 'error'; lastError = 'NO_CRYPTO'; log('no WebCrypto here (needs a secure page: https, file:// or localhost)'); return false; }
    status = 'connecting';
    try {
      g = opts.g || g;
      if (g) g.onSkillCast = queueSkill; // (castSkill reports my casts: queueSkill)
      // the character I play: the one the sanctuary entered with (g.onlineChar), else (a dev start) my first one
      meId = opts.character_id || g?.onlineChar?.id || null;
      if (!meId) { const rows = await client.select('characters?select=id,name&order=slot&limit=1'); meId = rows?.[0]?.id || null; }
      if (!meId) throw Object.assign(new Error('NO_CHARACTER'), { code: 'NO_CHARACTER' });
      keys = await crypto.subtle.generateKey(ECDSA, false, ['sign', 'verify']);
      const pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)));
      meInfo = await client.rpc('rt_hello', { p_character: meId, p_key: pub });
      if (Number.isFinite(meInfo?.now)) offset = meInfo.now - Date.now();
      { const v = vendor || RT.vendor; sb ||= (await (typeof v === 'function' ? v() : import(v))).default; } // (RT.vendor read now: a test can stand in for the library)
      const token = await client.accessToken();
      socket = new sb.RealtimeClient(String(client.url).replace(/\/+$/, '') + '/realtime/v1', {
        params: { apikey: client.key }, accessToken: () => client.accessToken(), heartbeatIntervalMs: 25000,
        timeout: 30000, // (a join on a busy page, e.g. the first seconds of a big area, can take longer than the default 10 s)
      });
      await socket.setAuth(token);
      status = 'on'; diag.connectedAt = performance.now();
      const w = channel('world', worldOpts());
      if (typeof document !== 'undefined' && !visOn) { visOn = true; document.addEventListener('visibilitychange', onVis); }
      channel('player:' + meId);
      for (const t of subs.keys()) channel(t); // (listeners added before this connect, or kept from the last one)
      const ok = await w.ready;
      if (!ok) { const c = w.lastSt === 'TIMED_OUT' ? 'JOIN_TIMEOUT' : 'JOIN_REFUSED'; throw Object.assign(new Error(c), { code: c }); }
      refreshT = setInterval(async () => { try { await socket.setAuth(await client.accessToken()); } catch (e) { log('token', e.code || e.message); } }, 4 * 60000);
      startPing();
      log('connected as', meInfo?.name);
      return true;
    } catch (e) {
      log('connect failed', e.code || e.message || e);
      await disconnect(); status = 'error'; lastError = e.code || e.message || String(e);
      return false;
    }
  }
  let refreshT = null, lastError = null, visOn = false;
  async function disconnect() {
    clearInterval(refreshT); refreshT = null; clearInterval(hidT); hidT = null; actQs.length = 0; if (g && g.onSkillCast === queueSkill) g.onSkillCast = null;
    stopPing();
    const ids = [...list.keys()];
    for (const t of [...chans.keys()]) leave(t);
    try { socket?.disconnect(); } catch { /* */ }
    socket = null; status = 'off'; zoneTopics = new Set(); lastZoneKey = ''; pres.clear(); fast.clear(); list.clear(); presOk.clear();
    if (ids.length) emit('leave', ids);
  }

  const rt = {
    RT, zoneOf, zonesNear,
    get status() { return status; }, get lastError() { return lastError; }, get socketOpen() { return !!socket?.isConnected?.(); },
    attach(game) { g = game; return rt; },
    connect, disconnect, frame,
    me: () => (meId ? rt.myState() : null),
    meId: () => meId,
    myName: () => meInfo?.name || null,
    myInfo: () => meInfo,
    players: () => list,
    myState: () => ({ character_id: meId, name: meInfo?.name || null, level: mySlow.level ?? meInfo?.level ?? 1, appearance: meInfo?.appearance || {}, zone: zoneOf(g), ...readMe(), party_id: mySlow.party_id ?? null, guild_id: mySlow.guild_id ?? null, guild_name: mySlow.guild_name ?? null, guild_emblem: mySlow.guild_emblem ?? null }),
    onPlayers(fn) { playerFns.add(fn); return () => playerFns.delete(fn); },
    setMyState(patch = {}) {
      let dirty = false;
      for (const [k, v] of Object.entries(patch || {})) {
        if (NAMED.has(k)) continue;
        if (FAST.has(k)) { myFast = {}; continue; } // (the game's own: sent with the next position)
        if (mySlow[k] !== v) { if (v === undefined) delete mySlow[k]; else mySlow[k] = v; dirty = true; }
      }
      if (dirty) presDirty = true;
    },
    on(topic, fn) {
      let set = subs.get(topic); if (!set) subs.set(topic, (set = new Set()));
      set.add(fn);
      if (status === 'on') channel(topic);
      return () => rt.off(topic, fn);
    },
    off(topic, fn) {
      const set = subs.get(topic); if (!set) return; set.delete(fn);
      if (set.size) return; subs.delete(topic);
      if (!['world', 'player:' + meId].includes(topic) && !zoneTopics.has(topic)) leave(topic);
    },
    async send(topic, payload, event = 'msg') {
      if (status !== 'on') return 'offline';
      const c = channel(topic); if (!(await c.ready)) return 'refused';
      const msg = await sign({ c: meId, t: now(), p: payload });
      diag.sent++; diag.sentBytes += msg.d.length + msg.s.length + 60; diag.lastSendAt = performance.now();
      try { return await c.ch.send({ type: 'broadcast', event, payload: { c: meId, ...msg } }); } catch { return 'error'; }
    },
    async sendZone(event, payload) {
      if (status !== 'on') return 'offline';
      const c = chans.get('zone:' + zoneOf(g)); if (!c?.joined) return 'not-joined';
      const msg = await sign({ c: meId, t: now(), p: payload });
      diag.sent++; diag.sentBytes += msg.d.length + msg.s.length + 60; diag.lastSendAt = performance.now();
      try { return await c.ch.send({ type: 'broadcast', event, payload: { c: meId, ...msg } }); } catch { return 'error'; }
    },
    onZone(event, fn) { let s = zoneFns.get(event); if (!s) zoneFns.set(event, (s = new Set())); s.add(fn); return () => s.delete(fn); },
    act(kind, ...args) { if (ACTS[kind] != null) queueAct(kind, ...args); },
    heal: () => heal(),
    playerEntity(cid) { if (cid && cid === meId) return g?.player?.rig?.root || null; return hooks.entity?.(cid) || null; },
    setOverhead(cid, o) { return hooks.setOverhead?.(cid, o); },
    overhead(cid) { return hooks.overhead?.(cid) || null; },
    rpc: (fn, args) => client.rpc(fn, args),
    serverNow: now,
    ping: PING, // (the round trip to the realtime server: js/netping.js)
    diag, // (the counters above: js/netdiag.js)
    chanCount: () => chans.size, joinedCount: () => { let n = 0; for (const c of chans.values()) if (c.joined) n++; return n; },
    hooks, chat: null,
    _debug: () => ({ status, me: meId, chans: [...chans.keys()], joined: [...chans.values()].filter((c) => c.joined).map((c) => c.topic), pres: [...pres.entries()], fast: [...fast.entries()], who: [...who.entries()].map(([k, v]) => [k, v.name, !!v.key]) }),
  };
  // ---------- tests only: players shown in this tab alone (nothing is sent; no other player ever sees them) ----------
  rt._test = {
    add(p) {
      const id = p.character_id; fakes.add(id);
      const w = who.get(id) || {};
      who.set(id, { ...w, name: p.name ?? w.name, level: p.level ?? w.level ?? 1, appearance: p.appearance ?? w.appearance ?? {}, key: null, at: performance.now(),
        guild_id: p.guild_id !== undefined ? p.guild_id : w.guild_id ?? null, guild_name: p.guild_name !== undefined ? p.guild_name : w.guild_name ?? null,
        guild_emblem: p.guild_emblem !== undefined ? p.guild_emblem : w.guild_emblem ?? null });
      const pr = pres.get(id) || { slow: {} }, f = fast.get(id) || {};
      const slow = { ...pr.slow }; if ('party_id' in p) slow.party_id = p.party_id; if ('level' in p) slow.level = p.level; for (const k of ['gear', 'weapon']) if (k in p) slow[k] = p[k]; // (STAFF tests: what a fake player wears)
      pres.set(id, { t: now(), zone: p.zone ?? pr.zone ?? zoneOf(g), slow });
      const st = { q: (f.q || 0) + 1, t: now(), x: p.x ?? f.x, y: null, z: p.z ?? f.z, ry: p.facing ?? p.ry ?? f.ry ?? 0, anim: 'idle', hp: p.hp ?? f.hp ?? 0, maxHp: p.maxHp ?? f.maxHp ?? 0, stow: false, zone: p.zone ?? f.zone ?? zoneOf(g), at: performance.now() };
      fast.set(id, st); hooks.onState?.(id, st);
      if (list.has(id)) { mergeInto(list.get(id), id); changed.add(id); } else rebuild();
      return list.get(id);
    },
    remove(id) { fakes.delete(id); pres.delete(id); fast.delete(id); who.delete(id); rebuild(); },
    deliver(topic, payload, meta = {}) { for (const fn of [...(subs.get(topic) || [])]) fn(payload, { event: 'msg', topic, from: null, signed: false, ...meta }); },
    mine: () => mySlow,
    state: (cid, d) => applyState(cid, d), flush: () => flush(),
    tick() { const t = performance.now(); for (const id of fakes) { const f = fast.get(id); if (f) { f.at = t; f.t = now(); hooks.onState?.(id, f); } } },
  };
  return rt;
}

// the game's one online layer (main.js starts it in online play only)
export const rt = createRealtime();
