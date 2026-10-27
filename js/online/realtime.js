// BETA ONLINE, Phase H: the online layer the social features build on. One Supabase Realtime websocket per player
// (the official @supabase/supabase-js browser build, vendored and pinned: js/vendor/supabase-js-2.117.3.mjs, loaded only
// here, only when online play connects; the campaign never loads it and never opens a socket).
//
// The API other modules code against (keep these names):
//   rt.connect() / rt.disconnect()
//   rt.me()                      my character_id (null while offline)
//   rt.players()                 Map character_id -> { character_id, name, level, weapon, appearance, zone, x, z, ry, anim,
//                                hp, maxHp, party_id, guild_id, guild_emblem } of the OTHER players online (rt.myState(): mine)
//   rt.onPlayers(fn)             fn(players, { type: 'join' | 'leave' | 'update', ids }) on join, leave and update; returns off()
//   rt.setMyState(patch)         merged into what I publish: party_id, guild_id, guild_emblem (and any other small field) go
//                                with my presence on `world`; x, z, ry, anim, hp, maxHp are filled from the game every tick
//   rt.on(topic, fn)             fn(payload, { event, topic, from, signed }) for every message on a topic (e.g. 'party:<id>');
//                                joins the private channel when needed; returns off(). `from` is the sender's character_id when
//                                the message carried a valid signature (rt.send signs everything), else null: a message from
//                                the server (realtime.send in an RPC) or from no one we can vouch for
//   rt.send(topic, payload, event = 'msg')   a signed broadcast on a topic (the topic's RLS policy must let players write it)
//   rt.playerEntity(character_id)  the three.js group of that player in the world (mine too), or null
//   rt.setOverhead(character_id, { hpBar: true }) / rt.overhead(character_id)  the HP bar under a name; the overhead element
//   rt.chat                      the chat (js/online/chat.js): rt.chat.registerCommand(fn), rt.chat.system(text), ...
//
// Channels (server/supabase/migrations/*_phase_h_realtime.sql has the policies; every channel is private):
//   world                  presence of everyone online: my character id, zone, and the slow state above, signed
//   zone:<id>              Broadcast of positions, a few a second while moving (a beat every few seconds while still), only
//                          while someone else is in or next to my zone; receivers interpolate (js/online/avatars.js)
//   chat:global            chat lines, written only by the chat_send RPC (js/online/chat.js)
//   player:<character_id>  mine alone: whispers (the whisper RPC), and later invites
// Who sent what: each session makes an ECDSA P-256 key pair, and registers the public half for its own character with
// rt_hello. Presence and positions are signed; receivers check them against the key rt_who gives for that character, and
// take the name, level and look from the server, never from the message. So no one can move, show up or speak as another.
import { online as defaultClient } from './client.js';
import { isOnline } from '../mode.js';
import { HALF } from '../terrain.js';

export const RT = {
  hz: 5,              // position messages a second while moving
  beat: 3000,         // ms between position messages while standing still
  cell: 1000,         // m: an overworld zone is one cell of this size (the 10 km world: 10 x 10 cells)
  edge: 160,          // m: closer than this to a cell's border, the next cell is listened to as well
  presenceEvery: 60000, presenceMaxAge: 150000, // my presence is renewed each minute; one older than this is not believed
  stale: 45000,       // ms without a position (15 missed beats: a stalled or hidden tab): the figure is taken out of the world (still listed while present)
  // the library, loaded on the first connect: a literal import() so the launcher's esbuild bundle carries it (lazily)
  vendor: () => import('../vendor/supabase-js-2.117.3.mjs'),
};
const FAST = new Set(['x', 'y', 'z', 'ry', 'anim', 'hp', 'maxHp', 'stow']);
const NAMED = new Set(['character_id', 'name', 'appearance', 'zone']); // never taken from a patch or a message

const enc = new TextEncoder();
const b64u = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const round = (v, k = 100) => Math.round(v * k) / k;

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

export function createRealtime({ client = defaultClient, vendor = RT.vendor } = {}) {
  let g = null, sb = null, socket = null, status = 'off', meId = null, meInfo = null, keys = null, offset = 0, seq = 0;
  const chans = new Map();          // topic -> { ch, fns: Set, ready: Promise }
  const who = new Map();            // character_id -> { name, level, appearance, pub, key (CryptoKey) | null, at }
  const asking = new Set(); let askT = null;
  const pres = new Map();           // character_id -> { t, zone, slow } (newest verified presence)
  const fast = new Map();           // character_id -> { q, t, x, y, z, ry, anim, hp, maxHp, stow, at }
  const list = new Map();           // the players() map
  const playerFns = new Set(), changed = new Set();
  const mySlow = {}; let myFast = {}, lastSent = 0, lastPres = 0, presDirty = true, lastZoneKey = '', zoneTopics = new Set();
  const hooks = { entity: null, overhead: null, setOverhead: null }; // filled by the world layer (avatars.js / overhead.js)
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
    if (w && !again) return;
    if (w && again && performance.now() - w.at < 10000) return;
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
      who.set(r.character_id, { name: r.name, level: r.level, appearance: r.appearance || {}, pub: r.pubkey, key, at: performance.now() });
      if (old?.pub && old.pub !== r.pubkey) fast.delete(r.character_id); // a new session: its message numbers start again
    }
    for (const i of ids) if (!rows.some((r) => r.character_id === i)) who.set(i, { at: performance.now(), key: null });
    readPresence(); // the presences that waited for these keys
    for (const i of ids) { const p = pending.get(i); pending.delete(i); if (p) for (const m of p) onState(m); }
  }
  const pending = new Map(); // character_id -> a few position messages that came before its key

  // ---------- channels ----------
  function channel(topic, opts = {}) {
    let c = chans.get(topic);
    if (c) return c;
    const ch = socket.channel(topic, { config: { private: true, broadcast: { self: !!opts.self, ack: false }, ...(opts.presence ? { presence: { key: meId, enabled: true } } : {}) } });
    c = { ch, fns: new Set(), topic, joined: false };
    ch.on('broadcast', { event: '*' }, (m) => deliver(c, m));
    if (opts.onPresence) ch.on('presence', { event: 'sync' }, opts.onPresence); // (every callback before subscribe())
    c.ready = new Promise((res) => {
      ch.subscribe((st, err) => {
        if (st === 'SUBSCRIBED') { c.joined = true; res(true); opts.onJoin?.(); }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { c.joined = false; c.lastSt = st; res(false); if (err) log(topic, st, err.message || err); }
      });
    });
    chans.set(topic, c);
    return c;
  }
  function leave(topic) { const c = chans.get(topic); if (!c) return; chans.delete(topic); try { socket.removeChannel(c.ch); } catch { /* */ } }
  async function deliver(c, m) {
    const p = m.payload ?? {};
    if (c.topic.startsWith('zone:') && m.event === 'st') return onState(p);
    if (!c.fns.size) return;
    let payload = p, from = null, signed = false;
    if (p && typeof p.d === 'string' && typeof p.s === 'string' && typeof p.c === 'string') { // a signed message (rt.send)
      if (!who.get(p.c)?.key) { need(p.c); await new Promise((r) => setTimeout(r, 400)); }
      if (!(await verify(p.c, p))) return; // forged or unknown: dropped
      try { payload = JSON.parse(p.d).p; } catch { return; }
      from = p.c; signed = true;
    }
    for (const fn of c.fns) { try { fn(payload, { event: m.event, topic: c.topic, from, signed }); } catch (e) { console.error(e); } }
  }

  // ---------- presence on `world` ----------
  async function track() {
    const w = chans.get('world'); if (!w?.joined || !keys) return;
    const z = zoneOf(g);
    const msg = await sign({ c: meId, t: now(), z, sl: mySlow });
    presDirty = false; lastPres = performance.now();
    try { await w.ch.track({ c: meId, ...msg }); } catch (e) { log('track', e.message || e); }
  }
  let presGen = 0;
  async function readPresence() {
    const w = chans.get('world'); if (!w) return;
    const gen = ++presGen, state = w.ch.presenceState(), seen = new Set(), found = new Map();
    for (const [key, metas] of Object.entries(state)) {
      if (key === meId) continue;
      let best = null;
      for (const m of metas || []) {
        if (m.c !== key || typeof m.d !== 'string') continue;
        if (!who.get(key)?.key) { need(key); continue; }
        if (!(await verify(key, m))) { need(key, true); continue; }
        let d; try { d = JSON.parse(m.d); } catch { continue; }
        if (d.c !== key || !Number.isFinite(d.t) || now() - d.t > RT.presenceMaxAge) continue;
        if (!best || d.t > best.t) best = d;
      }
      if (best) { seen.add(key); found.set(key, { t: best.t, zone: typeof best.z === 'string' ? best.z : null, slow: best.sl && typeof best.sl === 'object' ? best.sl : {} }); }
    }
    if (gen !== presGen) return; // a newer look at the presence list is under way
    for (const [k, v] of found) pres.set(k, v);
    for (const k of [...pres.keys()]) if (!seen.has(k)) pres.delete(k);
    rebuild();
  }

  // ---------- positions on zone:<id> ----------
  async function onState(p) {
    const cid = p?.c; if (typeof cid !== 'string' || cid === meId) return;
    if (!who.get(cid)?.key) { need(cid); const q = pending.get(cid) || []; q.push(p); if (q.length > 3) q.shift(); pending.set(cid, q); return; }
    if (!(await verify(cid, p))) { need(cid, true); return; }
    let d; try { d = JSON.parse(p.d); } catch { return; }
    if (d.c !== cid || !Number.isFinite(d.q) || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return;
    const f = fast.get(cid);
    if (f && d.q <= f.q) return; // an old or replayed message
    const s = { q: d.q, t: d.t, x: d.x, y: Number.isFinite(d.y) ? d.y : null, z: d.z, ry: +d.r || 0, anim: String(d.a || 'idle').slice(0, 12), hp: +d.h || 0, maxHp: +d.m || 0, stow: !!d.k, zone: typeof d.zn === 'string' ? d.zn : null, at: performance.now() };
    fast.set(cid, s);
    hooks.onState?.(cid, s);
    if (!list.has(cid)) rebuild(); else { mergeInto(list.get(cid), cid); changed.add(cid); }
  }
  function mergeInto(o, cid) {
    const w = who.get(cid) || {}, pr = pres.get(cid) || { slow: {} }, f = fast.get(cid) || {};
    const sl = pr.slow || {};
    for (const [k, v] of Object.entries(sl)) if (!NAMED.has(k) && !FAST.has(k)) o[k] = v;
    o.character_id = cid; o.name = w.name || '?'; o.appearance = w.appearance || {};
    o.level = Number.isFinite(+sl.level) && +sl.level > 0 ? +sl.level : w.level || 1;
    o.weapon = typeof sl.weapon === 'string' ? sl.weapon : o.appearance.weapon || null;
    o.zone = pr.zone || f.zone || null;
    o.x = f.x ?? null; o.y = f.y ?? null; o.z = f.z ?? null; o.ry = f.ry ?? 0; o.anim = f.anim || 'idle'; o.stow = !!f.stow;
    o.hp = f.hp ?? null; o.maxHp = f.maxHp ?? null;
    o.party_id = sl.party_id ?? null; o.guild_id = sl.guild_id ?? null; o.guild_emblem = sl.guild_emblem ?? null;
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

  // what the game shows of me now
  function readMe() {
    const p = g?.player, H = g?.hero; if (!p?.pos) return null;
    const a = p.anim || {};
    const anim = p.dead ? 'dead' : p.swimming ? 'swim' : (p.mounted || p.boat) ? 'ride' : a.moving ? (a.run ? 'run' : 'walk') : 'idle';
    return { x: round(p.pos.x), y: round(p.pos.y), z: round(p.pos.z), ry: round(p.facing || 0, 1000), anim, hp: Math.round(H?.hp ?? p.hp ?? 0), maxHp: Math.round(H?.maxHp ?? p.maxHp ?? 0), stow: !!p.rig?._stowed };
  }
  function zoneSubs() {
    const want = new Set(zonesNear(g).map((z) => 'zone:' + z));
    const key = [...want].sort().join();
    if (key === lastZoneKey) return;
    lastZoneKey = key;
    for (const t of zoneTopics) if (!want.has(t)) leave(t);
    for (const t of want) if (!zoneTopics.has(t)) channel(t, { onJoin: () => { lastSent = 0; } });
    zoneTopics = want;
    presDirty = true; // my zone changed: everyone hears it
  }
  // anyone online who could see me (in my zone or a cell next to it)
  function someoneNear(z) { for (const p of pres.values()) if (p.zone && neighbours(p.zone, z)) return true; return false; }

  let sending = false, mySeq = 0;
  async function tick() {
    if (status !== 'on' || !g?.player) return;
    zoneSubs();
    const t = performance.now();
    if (presDirty || t - lastPres > RT.presenceEvery) { presDirty = false; track(); }
    const me = readMe(); if (!me) return;
    const z = zoneOf(g), c = chans.get('zone:' + z);
    const moved = !myFast.x || Math.hypot(me.x - myFast.x, me.z - myFast.z) > .05 || Math.abs(me.ry - myFast.ry) > .05 || me.anim !== myFast.anim || me.stow !== myFast.stow || me.hp !== myFast.hp;
    const due = t - lastSent > (moved ? 1000 / RT.hz : RT.beat);
    if (!due || sending || !c?.joined || !someoneNear(z)) return;
    sending = true; lastSent = t; myFast = me;
    try {
      const msg = await sign({ c: meId, q: ++mySeq, t: now(), x: me.x, y: me.y, z: me.z, r: me.ry, a: me.anim, h: me.hp, m: me.maxHp, k: me.stow ? 1 : 0, zn: z });
      await c.ch.send({ type: 'broadcast', event: 'st', payload: { c: meId, ...msg } });
    } catch (e) { log('send', e.message || e); } finally { sending = false; }
    seq = mySeq;
  }
  // a frame of the game: zone channels, presence, my position, and the batched 'update' to listeners
  function frame() {
    if (status !== 'on') return;
    tick();
    const t = performance.now();
    for (const [cid, f] of fast) if (t - f.at > RT.stale && list.has(cid)) { fast.delete(cid); mergeInto(list.get(cid), cid); changed.add(cid); }
    if (changed.size) { const ids = [...changed]; changed.clear(); emit('update', ids); }
  }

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
      // the character I play: the one the sanctuary entered with (g.onlineChar), else (a dev start) my first one
      meId = opts.character_id || g?.onlineChar?.id || null;
      if (!meId) { const rows = await client.select('characters?select=id,name&order=slot&limit=1'); meId = rows?.[0]?.id || null; }
      if (!meId) throw Object.assign(new Error('NO_CHARACTER'), { code: 'NO_CHARACTER' });
      keys = await crypto.subtle.generateKey(ECDSA, false, ['sign', 'verify']);
      const pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)));
      meInfo = await client.rpc('rt_hello', { p_character: meId, p_key: pub });
      if (Number.isFinite(meInfo?.now)) offset = meInfo.now - Date.now();
      sb ||= (await (typeof vendor === 'function' ? vendor() : import(vendor))).default;
      const token = await client.accessToken();
      socket = new sb.RealtimeClient(String(client.url).replace(/\/+$/, '') + '/realtime/v1', {
        params: { apikey: client.key }, accessToken: () => client.accessToken(), heartbeatIntervalMs: 25000,
        timeout: 30000, // (a join on a busy page, e.g. the first seconds of a big area, can take longer than the default 10 s)
      });
      await socket.setAuth(token);
      status = 'on';
      const w = channel('world', { presence: true, onPresence: () => readPresence(), onJoin: () => { presDirty = true; track(); } });
      channel('player:' + meId);
      const ok = await w.ready;
      if (!ok) { const c = w.lastSt === 'TIMED_OUT' ? 'JOIN_TIMEOUT' : 'JOIN_REFUSED'; throw Object.assign(new Error(c), { code: c }); }
      refreshT = setInterval(async () => { try { await socket.setAuth(await client.accessToken()); } catch (e) { log('token', e.code || e.message); } }, 4 * 60000);
      log('connected as', meInfo?.name);
      return true;
    } catch (e) {
      log('connect failed', e.code || e.message || e);
      await disconnect(); status = 'error'; lastError = e.code || e.message || String(e);
      return false;
    }
  }
  let refreshT = null, lastError = null;
  async function disconnect() {
    clearInterval(refreshT); refreshT = null;
    const ids = [...list.keys()];
    for (const t of [...chans.keys()]) leave(t);
    try { socket?.disconnect(); } catch { /* */ }
    socket = null; status = 'off'; zoneTopics = new Set(); lastZoneKey = ''; pres.clear(); fast.clear(); list.clear();
    if (ids.length) emit('leave', ids);
  }

  const rt = {
    RT, zoneOf, zonesNear,
    get status() { return status; }, get lastError() { return lastError; }, get socketOpen() { return !!socket?.isConnected?.(); },
    attach(game) { g = game; return rt; },
    connect, disconnect, frame,
    me: () => meId,
    myName: () => meInfo?.name || null,
    myInfo: () => meInfo,
    players: () => list,
    myState: () => ({ character_id: meId, name: meInfo?.name || null, level: mySlow.level ?? meInfo?.level ?? 1, appearance: meInfo?.appearance || {}, zone: zoneOf(g), ...readMe(), party_id: mySlow.party_id ?? null, guild_id: mySlow.guild_id ?? null, guild_emblem: mySlow.guild_emblem ?? null }),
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
      if (status !== 'on') { const w = { topic, fn, off: false }; waiting.push(w); return () => { w.off = true; rt.off(topic, fn); }; }
      const c = channel(topic); c.fns.add(fn); return () => rt.off(topic, fn);
    },
    off(topic, fn) { const c = chans.get(topic); if (!c) return; c.fns.delete(fn); if (!c.fns.size && !['world', 'player:' + meId].includes(topic) && !zoneTopics.has(topic) && !topic.startsWith('chat:')) leave(topic); },
    async send(topic, payload, event = 'msg') {
      if (status !== 'on') return 'offline';
      const c = channel(topic); if (!(await c.ready)) return 'refused';
      const msg = await sign({ c: meId, t: now(), p: payload });
      try { return await c.ch.send({ type: 'broadcast', event, payload: { c: meId, ...msg } }); } catch { return 'error'; }
    },
    playerEntity(cid) { if (cid && cid === meId) return g?.player?.rig?.root || null; return hooks.entity?.(cid) || null; },
    setOverhead(cid, o) { return hooks.setOverhead?.(cid, o); },
    overhead(cid) { return hooks.overhead?.(cid) || null; },
    rpc: (fn, args) => client.rpc(fn, args),
    serverNow: now,
    hooks, chat: null,
    _debug: () => ({ status, me: meId, chans: [...chans.keys()], pres: [...pres.entries()], fast: [...fast.entries()], who: [...who.entries()].map(([k, v]) => [k, v.name, !!v.key]) }),
  };
  const waiting = [];
  // listeners added before the socket was up join their channels once it is
  const _connect = connect;
  rt.connect = async (o) => { const ok = await _connect(o); if (ok) for (const w of waiting.splice(0)) if (!w.off) rt.on(w.topic, w.fn); return ok; };
  return rt;
}

// the game's one online layer (main.js starts it in online play only)
export const rt = createRealtime();
