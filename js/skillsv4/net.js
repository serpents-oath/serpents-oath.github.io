// SKILLS V4: what other players see of a v4 cast (coordinator 16.11: "other players must see v4 skills as they are"; until now a
// remote v4 cast showed remotefx.js's generic look by shape). Online only, only with the switch on (online.js installs it).
//   the wire    a v4 cast goes out as the skill act every cast already is (realtime.js queueSkill), its id as the skill's CELL
//               NUMBER n (0..192, SKL-n): [n, 'k', n, dx, dz, pose, dur]. realtime.js actOf keeps a whole number 0..999 in a 'k'
//               act's id field; an older page clamps it to 99 and its remotefx.js draws nothing for a number (as it drew nothing
//               for an SKL id it did not know), the pose still plays. An 'SKL-nnn' string (a page before this change) is read too.
//   the look    g.remoteFx.skill is wrapped: an authored v4 skill replays its own run(c) on a VISUAL-ONLY cast: the real Cast and
//               kit, a core whose strike / cc / dot / buff do nothing and whose targets are only the point they aimed at, her body
//               a copy (their avatar's place and rig), a g whose every field outside the scene, the effects and the world is a
//               sink (no damage, HP, mana, cooldown, buff, shield, heal, camera shake, hitstop, floating text or hook reaches this
//               page). g.sv4Remote and c.remote are true there: a skill that keeps state outside its cast (vfx.js B03_STATE /
//               EVADE, b04's and b06's blessings) writes it only when !c.remote. Its sounds are quieter with distance and capped.
//   the budget  remotefx.js's caps first (RFX: within 45 m, on screen when further than 10 m, one cast a player per 110 ms, 8
//               a second). Then a cast gets its own look only when it is within RV4.full m and the live replays' weight leaves
//               room for it (a normal skill weighs its 3 draws, an ultimate 6; RV4.weight = 12 draws at once, at most
//               RV4.max replays): anything else (far, or over the budget) gets the generic pooled look (RFX.maxPieces in all).
//               A replay is cut at RV4.maxS seconds (a long blessing's look on them ends early; b06's own blessing pieces end
//               with their time).
import * as THREE from '../three.module.min.js';
import { SKILLS } from '../weapons.js';
import { Cast } from '../skillcore.js';
import { audio } from '../audio.js';
import { RFX } from '../online/remotefx.js';
import { BY_ID } from './index.js';
import { AUTHORED } from './skills/index.js';
import { dress } from './vfx.js';

export const RV4 = { full: 30, weight: 12, max: 4, normal: 3, ult: 6, maxS: 6 };
// the wire: an SKL id <-> its cell number
export const wireOf = (id) => (typeof id === 'string' && /^SKL-\d{3}$/.test(id) ? +id.slice(4) : null);
export const idOfWire = (v) => {
  if (typeof v === 'string') return /^SKL-\d{3}$/.test(v) ? v : null;
  if (!Number.isInteger(v) || v < 0 || v > 999) return null;
  const id = 'SKL-' + String(v).padStart(3, '0'); return BY_ID.has(id) ? id : null;
};

const NOOP = () => {};
// a value every read, call or write of goes nowhere (g.hero, g.items, g.jobs ... on a replay)
const SINK = new Proxy(function sink() {}, {
  get: (t, k) => (k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'length' ? 0 : SINK),
  apply: () => SINK, construct: () => SINK, set: () => true, has: () => false, deleteProperty: () => true,
});
// what a replay may read of the real g: the scene, the effects, the world, the clock (everything else is SINK)
const OPEN = new Set(['scene', 'fx', 'R', 'world', 'time', 'cam', 'camera', 'skillFx', 'state', 'map']);

export function installNetV4(g) {
  if (g.sv4Net) return g.sv4Net;
  const stats = { replays: 0, generic: 0, far: 0, budget: 0, broken: 0, recv: 0 };
  const broken = new Set(), replays = [];
  const tv = new THREE.Vector3();
  let secT = 0, secN = 0, sndN = 0; const lastBy = new Map();
  // remotefx.js's caps (RFX): shown, within range, on screen when not close, per player and per second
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
  const weightOf = (id) => (SKILLS[id]?.ult ? RV4.ult : RV4.normal);
  const liveWeight = () => { let w = 0; for (const r of replays) w += r.w; return w; };

  // the visual-only cast of their skill `id` (a: their avatar on this page; dx, dz: where their target stood)
  function replay(cid, a, id, dx, dz, d) {
    const core = g.skillCore, A = AUTHORED[id]; if (!core?.kit || !A?.run || !SKILLS[id]) return false;
    const hasT = Math.abs(dx) + Math.abs(dz) > .01, f = hasT ? Math.atan2(dx, dz) : +a.ry || 0;
    const P = { pos: new THREE.Vector3(a.x, a.y, a.z), facing: f, rig: a.rig || null, hp: 1, maxHp: 1, inv: 0, lift: 0, remote: cid, dead: false, skillT: -1,
      moveBy() { return false; } };
    const ty = g.world?.ground?.(a.x + dx, a.z + dz);
    const T = hasT ? { pos: new THREE.Vector3(a.x + dx, Number.isFinite(ty) ? ty : a.y, a.z + dz), radius: .5, T: { height: 1.8 }, hp: 1, maxHp: 1, level: 1, remote: true, dead: false } : null;
    const near = (sh) => {
      if (!T || !sh) return [];
      const dx2 = T.pos.x - sh.x, dz2 = T.pos.z - sh.z, dd = Math.hypot(dx2, dz2);
      return dd <= (sh.r ?? sh.len ?? 3) + 1 && (!sh.filter || sh.filter(T)) ? [T] : [];
    };
    let G = null;
    const stub = new Proxy({ kit: core.kit, strike: () => true, targets: near, statusOn: () => [], start: () => null, on: () => NOOP, emit: NOOP, live: () => [] },
      { get: (t, k) => (k === 'g' ? G : k in t ? t[k] : NOOP) });
    G = new Proxy(g, { get: (t, k) => (k === 'player' ? P : k === 'skillCore' ? stub : k === 'sv4Remote' ? true : k === 'enemies' ? [] : OPEN.has(k) ? Reflect.get(t, k) : SINK), set: () => true });
    const q = Math.max(0, 1 - d / RFX.range), vol = .55 * q * q;
    const R = { c: null, a, cid, P, w: weightOf(id), id,
      // her sounds through this page's mixer: quieter with distance, at most RFX.soundsPerSecond a second
      prev: null, own: false,
      snd: (n, o) => { if (vol < .03 || sndN >= RFX.soundsPerSecond) return; sndN++; return R.prev.call(audio, n, { ...(o || {}), vol: (o?.vol ?? 1) * vol }); } };
    let c = null;
    try {
      c = new Cast(stub, id, { tgt: T, s: SKILLS[id] });
      c.remote = cid; c.k = SKILLS[id].cat?.k ?? c.k; R.c = c;
      mute(R); try { A.run(dress(c)); } finally { unmute(R); } // (vfx.js dress: as her own cast looks, v4look)
      replays.push(R); stats.replays++;
      return true;
    } catch (err) {
      broken.add(id); stats.broken++; console.warn('skillsv4 net: the remote look of', id, 'failed; the generic look from now on', err);
      try { c?.cancel('remote'); } catch { /* */ }
      return false;
    }
  }
  // while a replay runs, this page's sound goes through its quiet mixer (over whatever sfxPlay is now: combatsfx.js wraps it
  // as an own property; that one is put back as it was)
  function mute(R) { R.own = Object.prototype.hasOwnProperty.call(audio, 'sfxPlay'); R.prev = audio.sfxPlay; audio.sfxPlay = R.snd; }
  function unmute(R) { if (R.own) audio.sfxPlay = R.prev; else delete audio.sfxPlay; R.prev = null; }

  // remotefx.js draws their casts (avatars.js calls rfx.skill: the same object as g.remoteFx)
  function wrapFx() {
    const fx = g.remoteFx; if (!fx?.skill || fx._sv4net) return false;
    const s0 = fx.skill; fx._sv4net = true;
    fx.skill = function (cid, a, v, dx, dz) {
      const id = idOfWire(v);
      if (!id) return s0.call(this, cid, a, v, dx, dz);
      stats.recv++;
      if (AUTHORED[id]?.run && !broken.has(id)) {
        const me = g.player?.pos, far = !me || !a || Math.hypot(a.x - me.x, a.z - me.z) > RV4.full;
        const w = weightOf(id), room = replays.length < RV4.max && liveWeight() + w <= RV4.weight;
        if (far) stats.far++;
        else if (!room) stats.budget++;
        else {
          const d = gate(cid, a); if (d == null) return false;
          if (replay(cid, a, id, +dx || 0, +dz || 0, d)) return true;
        }
      }
      stats.generic++;
      return s0.call(this, cid, a, id, dx, dz); // (the generic look by shape, from the record this page registered)
    };
    return true;
  }

  // the beat: each replay's clock (her copy follows their avatar), cut at RV4.maxS
  g.updaters?.push({ fn: (dt) => {
    if (!g.remoteFx?._sv4net) wrapFx();
    for (let i = replays.length - 1; i >= 0; i--) {
      const R = replays[i], c = R.c;
      if (!c.done) {
        if (R.a?.shown) R.P.pos.set(R.a.x, R.a.y, R.a.z);
        mute(R); try { c.update(dt); } catch (err) { console.warn('skillsv4 net replay', err); c.cancel('remote'); } finally { unmute(R); }
        if (!c.done && c.t > RV4.maxS) c.cancel('remote');
      }
      if (c.done) replays.splice(i, 1);
    }
  } });
  wrapFx();
  return (g.sv4Net = { RV4, stats, broken, replays: () => replays.length, weight: liveWeight, wireOf, idOfWire, wrapFx });
}
