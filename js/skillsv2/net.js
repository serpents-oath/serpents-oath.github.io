// SKILLS V2, package N: the network (Documentation/skills-v2/IMPLEMENTATION_PLAN.md "N"; MIGRATION.md 4; RUNTIME_API.md 6 and 8).
// What other players see of a v2 skill, and what this page shows of theirs. NO NEW TRAFFIC: nothing here sends a message of its
// own or adds a per-frame field. It rides the two messages the game already has:
//   the act    a cast goes out once, as the skill act every cast already is (realtime.js queueSkill, with the next position):
//                [n, 'k', legacy id, dx, dz, base pose, dur, v2 id]   when the record has a legacy_ids[0] this page knows
//                [n, 'k', v2 id, dx, dz, base pose, dur]              when it has none (the eighth field would only repeat it)
//              An old page (or one with the switch off) reads the first seven fields: the legacy look and the base pose, as on
//              master; an unknown v2 id draws nothing there, as any unknown id. A v2 page reads the v2 id (the eighth field, or
//              the third when it is a catalog id) and draws the v2 skill. The act goes through realtime's own queueSkill, so its
//              pose watcher knows it was sent (kSerial) and sends no second 's' act: p.skillAnim is never hidden (the gap
//              runtime.js had: it hid the pose name for a tick to keep that watcher quiet)
//   the party  a party buff is the jbuff message partybuff.js already sends on the party channel ('v2_<id>' as its kind): no
//              new field either, since a v2 page reads the record (its look, its name) from the kind
// What this page draws of theirs:
//   the cast   a class pack's own look when it registered one (REMOTE_LOOKS below, or its overrideSkill hooks/look: RUNTIME_API.md
//              8), replayed on a visual-only cast (no damage, mana, cooldown, statuses or buffs: a sandboxed core whose
//              strike / cc / buff do nothing, her body a copy). Without one: remotefx.js's generic look by shape, as before.
//   buffs      a v2 buff cast by another player: its look (buffvfx.js) on that player's body for its time, through
//              g.skillsV2.showOn(host, entries, 'party'); a party buff also on each party member it reached (the jbuff
//              message: where she stood, its radius, behind her); mine from the party gets the record's look and name in the bar
//   foes       every foe's statuses (synergy.js activeOf online, the runtime's own e._sv2st, the core's stun and root) as one
//              look each, through g.skillsV2.showOn(foe, entries, 'enemy') (the enemy budget: one look a foe, 'reduced')
// Budgets: the same caps as remotefx.js (RFX: 45 m, per player, per second, off screen), at most MAX_REPLAYS pack replays at
// once; foes and party looks are refreshed 4 times a second (no work per frame but the replays' own clocks).
// Behind the switch: install.js loads it (after the runtime) only with ?skillsv2=1.
import * as THREE from '../three.module.min.js';
import { SKILLS } from '../weapons.js';
import { Cast } from '../skillcore.js';
import { runStd, centerOf } from '../skillstd.js';
import { audio } from '../audio.js';
import { RFX } from '../online/remotefx.js';
import { OVERRIDES, genericLook } from './runtime.js';
import { VIS_COLOR } from './buffs.js';

// ---- the registry the class packs fill (RUNTIME_API.md 8). key: a skill id, or a class ('warrior' | 'rogue' | 'archer' |
// 'wizard') for every skill of that class without its own entry. value:
//   (c, ctx) => {}            a remote look of its own, run like an override's run on the visual-only cast (c.kit, c.at, ...)
//   { hooks, look }           runStd hooks (and/or a look(ctx) returning hooks) replayed over the generic look, as a local cast
//   false                     always the generic remote look (remotefx.js)
export const REMOTE_LOOKS = new Map();
export function registerRemoteLook(key, look) { if (typeof key === 'string' && key) REMOTE_LOOKS.set(key, look); return look; }
export const MAX_REPLAYS = 6, REPLAY_MAX_S = 12;

// the id the act carries first (MIGRATION.md 4): its legacy id when this page has that old skill, else its own
export function wireId(rec) { const l = rec?.legacy_ids?.[0]; return l && SKILLS[l] && !SKILLS[l].sv2 ? l : rec?.skill_id; }

// ---- a foe's status -> its look (buffvfx.js KINDS) and colour, in priority order (the enemy budget shows the first)
export const STATUS_LOOK = [
  ['stun', 'orbit_orbs', '#ffe08a'], ['petrify', 'orbit_orbs', '#c8b8a0'], ['frozen', 'shell_dome', '#cfefff'], ['freeze', 'shell_dome', '#cfefff'],
  ['root', 'ward_ring', '#8ee08a'], ['silence', 'orbit_runes', '#b89aff'], ['taunt', 'halo_crown', '#ff6a3a'], ['mark', 'reticle', '#ff5a5a'],
  ['vuln', 'reticle', '#ff8a8a'], ['brand', 'reticle', '#ffb060'], ['star', 'reticle', '#d8e8ff'], ['reveal', 'reticle', '#e8e0ff'],
  ['broken', 'plate_bands', '#ffd27a'], ['sunder', 'plate_bands', '#c88a3a'], ['break', 'plate_bands', '#c88a3a'], ['weaken', 'plate_bands', '#a08a70'],
  ['expose', 'thorn_ring', '#ffb070'], ['shock', 'orbit_runes', '#bfe0ff'], ['chill', 'ward_ring', '#9fe0ff'], ['slow', 'ward_ring', '#9fd0c0'],
  ['burn', 'fury_flames', '#ff8a3a'], ['poison', 'shadow_wisps', '#7fe08a'], ['venom', 'shadow_wisps', '#5ad070'], ['bleed', 'thorn_ring', '#c02a2a'],
  ['blind', 'shadow_wisps', '#6a4a8a'],
];
const ST_ORDER = new Map(STATUS_LOOK.map(([k, kind, color], i) => [k, { i, kind, color }]));
// the look a buff record wears (the runtime's own choice for a shield without one)
export const buffVisOf = (r) => r?.buff?.vis || (r?.category === 'Shield' ? 'shell_dome' : null);

const NOOP = () => {};
const SHAPE_SND = { melee: 'swing3', cone: 'swing3', line: 'proj_cast', beam: 'proj_cast', proj: 'proj_cast', dash: 'dash_zip', leap: 'dash_zip', blink: 'dash_zip', chain: 'magic', tether: 'magic', circle: 'fire_boom', ground: 'fire_boom', zone: 'magic', ring: 'whirl_start', aura: 'heal_bloom', self: 'heal_bloom', summon: 'heal_bloom' };
const BLOCK = new Set(['hitEnemy', 'damagePlayer', 'castSkill', 'castSkillId', 'onSkillCast', 'floatAt', 'syncHud', 'interruptSkill']);

export function installNet(g, api = g.skillsV2) {
  const R = api?.runtime; if (!R) return null;
  if (api.net) return api.net;
  const cat = () => api.catalog;
  const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const stats = { sent: 0, legacy: 0, recvV2: 0, replays: 0, generic: 0, broken: 0, partyLooks: 0, foeLooks: 0 };
  const broken = new Set();
  const avatars = () => globalThis.__rt?.layer?.avatars || null; // (avatars.js: get(cid), and the map itself as .avatars)

  // ------------------------------------------------------------------------------------------------ sending (the act)
  // castSkill reports a cast through g.onSkillCast (realtime.js queueSkill). The runtime had put an accessor there; this takes it
  // over: a v2 cast goes to queueSkill with its legacy id and its v2 id (queueSkill's third argument, the act's eighth field), so
  // the act and the watcher's bookkeeping are realtime's own. The getter hands back the plain function at any other time
  // (realtime.js compares g.onSkillCast with its queueSkill to let go of it on disconnect)
  let inner = null, taken = false;
  const starting = () => { const p = g.player; return !!p && R.isV2(p.skillId) && p.skillT >= 0 && p.skillT < .05; };
  function send(id, tgt) {
    if (!R.isV2(id) || !inner) return inner?.(id, tgt);
    const w = wireId(R.recordOf(id)); stats.sent++;
    if (w && w !== id) { stats.legacy++; return inner(w, tgt, id); }
    return inner(id, tgt);
  }
  function takeSender() {
    if (taken) return true;
    if (starting()) return false; // (the runtime's getter would hand its own wrapper this instant: next time)
    let cur = null; try { cur = g.onSkillCast; } catch { /* */ }
    try {
      Object.defineProperty(g, 'onSkillCast', { configurable: true, enumerable: true,
        get() { return inner && starting() ? send : inner; },
        set(fn) { inner = typeof fn === 'function' ? fn : null; } });
    } catch { return false; }
    inner = typeof cur === 'function' ? cur : null; taken = true;
    return true;
  }

  // ------------------------------------------------------------------------------------------------ receiving (the act)
  // the runtime's onState wrapper reads the eighth field; a v2 id sent as the act's own id (no legacy id) is handed to it there
  function wrapRecv() {
    const rt = globalThis.__rt, h = rt?.hooks?.onState; if (!h || h._sv2net || !h._sv2) return; // (after the runtime's own wrap)
    rt.hooks.onState = Object.assign((cid, s) => {
      const e = s?.act;
      if (Array.isArray(e) && e[1] === 'k' && typeof e[2] === 'string' && typeof e[7] !== 'string' && cat()?.skill(e[2])) e[7] = e[2];
      return h(cid, s);
    }, { _sv2: true, _sv2net: true });
  }
  // remotefx.js draws their casts (avatars.js calls rfx.skill, the same object as g.remoteFx): a v2 id with a pack look is
  // replayed here, every other cast goes on to the generic look
  function wrapFx() {
    const fx = g.remoteFx; if (!fx?.skill || fx._sv2net) return;
    const s0 = fx.skill; fx._sv2net = true;
    fx.skill = function (cid, a, id, dx, dz) {
      const r = typeof id === 'string' ? cat()?.skill(id) : null;
      if (r) {
        stats.recvV2++;
        try { buffOnCaster(cid, a, r); } catch (err) { console.warn('skillsv2 net buff', err); }
        const L = lookOf(r);
        if (L) {
          const d = gate(cid, a); if (d == null) return false;
          if (replay(cid, a, r, L, +dx || 0, +dz || 0, d)) return true;
        }
        stats.generic++;
      }
      return s0.call(this, cid, a, id, dx, dz);
    };
  }
  // the pack's look for a record, or null (the generic look)
  function lookOf(r) {
    if (broken.has(r.skill_id)) return null;
    const pick = (v) => (v === false ? false : typeof v === 'function' ? { run: v } : v && typeof v === 'object' && (v.hooks || v.look || v.run) ? v : null);
    let x = pick(REMOTE_LOOKS.get(r.skill_id)); if (x !== null) return x || null;
    const O = OVERRIDES.get(r.skill_id);
    if (O) {
      if (O.remote !== undefined) { x = pick(O.remote); if (x !== null) return x || null; }
      if (O.hooks || O.look) return { hooks: O.hooks, look: O.look }; // (an override's run is never replayed: it is the whole cast, damage too)
    }
    return pick(REMOTE_LOOKS.get(r.class)) || null;
  }
  // remotefx.js's caps (RFX): their place known and shown, within range, on screen when not close, per player and per second
  let secT = 0, secN = 0, sndN = 0; const lastBy = new Map(); const tv = new THREE.Vector3();
  function gate(cid, a) {
    const me = g.player; if (!me || !a?.shown) return null;
    const t = performance.now();
    if (t - secT > 1000) { secT = t; secN = 0; sndN = 0; }
    if (secN >= RFX.perSecond || t - (lastBy.get(cid) || -1e9) < RFX.perPlayerGap) return null;
    const d = Math.hypot(a.x - me.pos.x, a.z - me.pos.z); if (d > RFX.range) return null;
    if (d > RFX.near) { const cam = g.R?.camera; if (cam) { tv.set(a.x, a.y + 1, a.z).project(cam); if (tv.z > 1 || Math.abs(tv.x) > 1.4 || Math.abs(tv.y) > 1.4) return null; } }
    secN++; lastBy.set(cid, t);
    return d;
  }
  function sound(r, O, k, d) {
    if (sndN >= RFX.soundsPerSecond) return;
    const own = O?.sfx?.[k]; if (typeof own === 'function' || own === null) return; // (a pack's own function may touch her state: not replayed)
    const name = own ? [].concat(own)[0] : k === 'cast' ? SHAPE_SND[r.vfx_spec.shape] || 'magic' : null; if (!name) return;
    const q = Math.max(0, 1 - d / RFX.range), vol = .55 * q * q; if (vol < .03) return;
    if (audio.has && !audio.has(name)) return;
    sndN++; try { audio.sfxPlay(name, { vol }); } catch { /* audio not started */ }
  }

  // ---- the visual-only cast: the real Cast and runStd on a core whose every rule does nothing, her body a copy
  const replays = [];
  function replay(cid, a, r, L, dx, dz, d) {
    const core = g.skillCore, id = r.skill_id;
    if (!core?.kit || replays.length >= MAX_REPLAYS || !R.ensure(id)) return false;
    const e = R.entryOf(id); if (!e) return false;
    const hasT = Math.abs(dx) + Math.abs(dz) > .01, f = hasT ? Math.atan2(dx, dz) : +a.ry || 0;
    const P = { pos: new THREE.Vector3(a.x, a.y, a.z), facing: f, rig: a.rig, hp: 1, maxHp: 1, inv: 0, lift: 0, remote: cid, dead: false,
      moveBy(x, z) { this.pos.x += x; this.pos.z += z; return true; } };
    const ty = g.world?.ground?.(a.x + dx, a.z + dz), T = hasT ? { pos: new THREE.Vector3(a.x + dx, Number.isFinite(ty) ? ty : a.y, a.z + dz), radius: .5, T: { height: 1.8 }, hp: 1, maxHp: 1, remote: true } : null;
    const near = (sh) => (T && sh && Math.hypot(T.pos.x - sh.x, T.pos.z - sh.z) <= (sh.r ?? sh.len ?? 3) + 1 && (!sh.filter || sh.filter(T)) ? [T] : []);
    let G = null;
    const stub = new Proxy({ kit: core.kit, strike: () => true, targets: near, statusOn: () => [], start: () => null }, { get: (t, k) => (k === 'g' ? G : k in t ? t[k] : NOOP) });
    G = new Proxy(g, { get: (t, k) => (k === 'player' ? P : k === 'skillCore' ? stub : BLOCK.has(k) ? NOOP : Reflect.get(t, k)), set: () => true });
    let c = null;
    try {
      c = new Cast(stub, id, { tgt: T, s: SKILLS[id] });
      c.color = r.vfx_spec.palette?.[0] || c.color; c.rec = r; c.sv2 = true; c.remote = cid; c.k = e.k;
      const O = OVERRIDES.get(id);
      const ctx = { g: G, rec: r, entry: e, cast: c, runtime: R, remote: cid, body: a, target: T, applyStatuses: NOOP, applyBuff: NOOP, sound: (k) => sound(r, O, k, d) };
      sound(r, O, 'cast', d);
      if (L.run) L.run(c, ctx);
      else {
        const Hk = { ...genericLook(r, ctx), ...(L.hooks || {}), ...(L.look ? L.look(ctx) || {} : {}) };
        const quiet = !e.hits.length && !e.dot, H = { ...Hk };
        if (quiet) delete H.impact;
        runStd(c, H);
        if (quiet) c.at(e.hitAt, 'impact', () => { sound(r, O, 'impact', d); Hk.impact?.(c, { r: ['around', 'point'].includes(e.tgt) ? e.radius : 0 }, centerOf(c, {}), T ? [T] : [], 0); });
      }
      // (a buff's duration is how long it lasts on her, which buffOnCaster shows on her body: the replay itself ends with its
      // look, as her own cast does. Kept for 10-12 s it held one of the MAX_REPLAYS slots per remote buff once a class pack
      // gave buffs a look (the warrior's war1_stoneskin): with a few buffs around, the next pack looks fell back to generic)
      c.finish(Math.max(e.dur || .5, r.buff || r.category === 'Buff' ? 0 : r.duration || 0, .5));
      replays.push(c); stats.replays++;
      return true;
    } catch (err) {
      broken.add(id); stats.broken++; console.warn('skillsv2 net: the remote look of', id, 'failed; the generic look from now on', err);
      try { c?.cancel('remote'); } catch { /* */ }
      return false;
    }
  }

  // ------------------------------------------------------------------------------------------------ looks on other players
  // cid -> { host, a, list: Map key -> { kind, color, until } }; host: a stable object buffvfx follows (pos = the avatar: x, y, z)
  const bodies = new Map();
  function hostOf(cid, a) {
    let b = bodies.get(cid);
    if (!b || b.a !== a) {
      if (b) api.showOn?.(b.host, [], 'party');
      const host = { pos: a, height: 1.8, get removed() { return avatars()?.get(cid) !== a || !a.shown; } };
      b = { host, a, list: new Map() }; bodies.set(cid, b);
    }
    return b;
  }
  function look(cid, a, key, kind, color, dur) {
    if (!a || !kind || !(dur > 0)) return false;
    const b = hostOf(cid, a); b.list.set(key, { kind, color: color || VIS_COLOR[kind], until: now() + dur });
    sync(b); stats.partyLooks++;
    return true;
  }
  function sync(b) { const t = now(), out = []; for (const [k, v] of b.list) { if (v.until > t) out.push({ key: k, kind: v.kind, color: v.color }); else b.list.delete(k); } api.showOn?.(b.host, out, 'party'); return out.length; }
  // a v2 buff they cast: its look on their body (the act already told every page in range: no message)
  function buffOnCaster(cid, a, r) {
    const vis = buffVisOf(r), me = g.player?.pos; if (!vis || !a?.shown || !me) return false;
    if (Math.hypot(a.x - me.x, a.z - me.z) > RFX.range) return false;
    return look(cid, a, 'v2:' + r.skill_id, vis, null, Math.min(30, r.buff?.duration_s || r.duration || 4));
  }
  // a party buff that reached members (partybuff.js's jbuff message, kind 'v2_<id>'): its look on each of them I can see.
  // members: the party's member ids (null: any player I see, for tests)
  function showPartyBuff(m, members = null) {
    if (!m || typeof m.kind !== 'string' || !m.kind.startsWith('v2_')) return 0;
    const r = cat()?.skill(m.kind.slice(3)), vis = buffVisOf(r), av = avatars()?.avatars; if (!r || !vis || !av) return 0;
    const dur = Math.max(.2, Math.min(30, +m.dur || r.buff?.duration_s || 4)), R0 = +m.r || 10; let n = 0;
    for (const [cid, a] of av) {
      if (!a?.shown) continue;
      if (cid !== m.from) {
        if (members && !members.has(cid)) continue;
        const dx = a.x - m.x, dz = a.z - m.z; if (Math.hypot(dx, dz) > R0) continue;
        if (m.behind && dx * Math.sin(m.f) + dz * Math.cos(m.f) > 0) continue;
      }
      if (look(cid, a, 'v2:' + r.skill_id, vis, null, dur)) n++;
    }
    return n;
  }
  // the party's channel (as partybuff.js follows it: a listener only, nothing sent)
  let topic = null, unsub = null;
  function followParty() {
    const S = g.social, st = S?.state?.(), tp = st?.party ? 'party:' + st.party.id : null;
    if (tp === topic) return;
    try { unsub?.(); } catch { /* */ }
    unsub = tp && S?.rt?.on ? S.rt.on(tp, onParty) : null; topic = tp;
  }
  function onParty(m) {
    if (!m || m.type !== 'jbuff' || typeof m.kind !== 'string' || !m.kind.startsWith('v2_')) return;
    const S = g.social, me = S?.rt?.me?.(); if (!me || m.from === me.character_id) return;
    const ms = S?.state?.()?.party?.members; if (!ms?.some((x) => x.id === m.from)) return;
    if ((m.zone ?? null) !== (me.zone ?? null)) return;
    try { showPartyBuff(m, new Set(ms.map((x) => x.id))); } catch (err) { console.warn('skillsv2 net party', err); }
  }
  // mine from the party: the blessing partybuff.js made ('pb:v2_<id>') reads the record's look and name in the bar and on her
  function tagPartyBlessings() {
    for (const b of g.skillFx?.buffs || []) if (!b.skill && typeof b.id === 'string' && b.id.startsWith('pb:v2_')) { const id = b.id.slice(6); if (cat()?.skill(id)) b.skill = id; }
  }

  // ------------------------------------------------------------------------------------------------ foes' statuses
  let shownFoes = new Set();
  function statusLooks(e, t0) {
    const ks = new Set(g.synergy?.activeOf?.(e) || []);
    for (const [k, u] of Object.entries(e._sv2st || {})) if (u > t0) ks.add(k);
    if ((e.stunT || 0) > 0) ks.add('stun');
    if (e.slow >= 1 && e.slowT > 0) ks.add('root');
    const out = [];
    for (const k of ks) { const L = ST_ORDER.get(k); if (L) out.push({ key: 'st:' + k, kind: L.kind, color: L.color, i: L.i }); }
    return out.sort((x, y) => x.i - y.i);
  }
  function foes() {
    const me = g.player?.pos; if (!me || !api.showOn) return;
    const t0 = now(), seen = new Set(), R2 = RFX.range * RFX.range;
    for (const e of g.enemies || []) {
      if (!e || e.dead || e.hidden || !e.pos || (e.pos.x - me.x) ** 2 + (e.pos.z - me.z) ** 2 > R2) continue;
      const list = statusLooks(e, t0); if (!list.length) continue;
      api.showOn(e, list, 'enemy'); seen.add(e); if (!shownFoes.has(e)) stats.foeLooks++;
    }
    for (const e of shownFoes) if (!seen.has(e)) api.showOn(e, [], 'enemy');
    shownFoes = seen;
  }

  // ------------------------------------------------------------------------------------------------ the beat
  let acc = 0;
  g.updaters?.push({ fn: (dt) => {
    for (let i = replays.length - 1; i >= 0; i--) {
      const c = replays[i];
      if (!c.done) { try { c.update(dt); } catch (err) { console.warn('skillsv2 net replay', err); c.cancel('remote'); } }
      if (!c.done && c.t > REPLAY_MAX_S) c.cancel('remote');
      if (c.done) replays.splice(i, 1);
    }
    if ((acc -= dt) > 0) return; acc = .25;
    takeSender(); wrapRecv(); wrapFx(); followParty(); tagPartyBlessings();
    for (const [cid, b] of bodies) if (b.host.removed || !sync(b)) bodies.delete(cid);
    foes();
  } });
  takeSender(); wrapRecv(); wrapFx();

  const N = api.net = {
    REMOTE_LOOKS, registerRemoteLook, STATUS_LOOK, MAX_REPLAYS, wireId, lookOf, buffVisOf, stats, broken,
    showPartyBuff, statusLooks, replays: () => replays.length, bodies, sender: () => taken,
  };
  return N;
}
