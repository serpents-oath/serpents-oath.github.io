// combat57 (Roy 09.11: "the monsters just vanish when they die: give them a proper death"). A monster's death used to be one burst of
// particles and its rig gone the same frame (entities.js Enemy.die). Now the rig stays for ~1 s and plays a death of its BODY PLAN
// (hitreact.js planOf: the same classes as the hit reactions), on the rig's root only (no part of the monster's own animators runs):
//   stagger  a lurch back / a shudder / a rearing, the weight going
//   collapse topples AWAY from the killer about its feet (a biped on its back, a giant to its knees then onto its face, a beast onto its
//            side, a flyer spirals down to the ground, a bug onto its back with a hop, a serpent coils and flattens, stone crumbles
//            and sinks, an ooze melts flat, a plant wilts, a spirit rises and thins), a little bounce on the ground, dust where it lands
//   hold     lies there a beat
//   dissolve fades out through see-through copies of its materials (pooled), soul / dust motes rising; the outline hulls go as it starts
// A boss, a giant or a big body takes twice as long and throws more dust. Nothing here is a game object: the corpse is NOT in g.enemies (the
// frame's filter drops the dead one at once), so it cannot be targeted, struck, collided with or counted, and onEnemyKilled (EXP, loot, kill
// credit, respawn timers, the netloot / authority reports) runs in Enemy.die exactly as before: it is a local picture of an existing
// state, so another player's client plays it too from the same die() (online/mobspots.js remoteKill); no network message is added.
// Cost: at most DEATH.cap corpses animate at once (the rest vanish as they always did); the fade materials come from a small pool; when one ends its
// batch (rigbatch.js releaseRig), its own geometry and the pooled materials beyond DEATH.pool are disposed. prefers-reduced-motion (or
// DEATH.reduced): no topple and no spin, just a short fade.
// swing73 (Roy 10.11: "the monsters' death animation needs to be more dramatic"): LAUNCH. The killing blow throws the body: a flash and a
// spray of sparks where it was struck, then it flies back along the blow (away from whoever struck it: Enemy.damage keeps the blow's origin in
// e._kill) and up in an arc, turning as it goes, lands (dust and a few sparks, the old bounce), lies a longer beat (the whole death x durK)
// and crumbles to dust as before. Scaled by size (sizeRef / height: a rat flies further than a cyclops; a boss / giant only shifts), a heavy
// blow / finisher / crit throws harder, and the plans that do not fall over (stone, ooze, serpent, spirit) are pushed less. Root transform
// only (no extra objects); the flash is the pooled impact sprite (fx.js impact). prefers-reduced-motion: none of it (the short fade).
import * as THREE from './three.module.min.js';
import { planOf } from './hitreact.js';
import { releaseRig } from './rigbatch.js';
import { isSharedGeo } from './models.js';

export const DEATH = { on: true, cap: 8, pool: 48, reduced: null, bossK: 2, maxMs: 9000 };
// back / up: metres for a body of sizeRef height (x size factor, clamped to [minK, maxK]); heavy: the factor for a heavy blow, a finisher
// or a crit; spin: radians of turn over the flight; durK: every death this much longer (the beat on the ground); sparks: per flash
export const LAUNCH = { on: true, back: 1.5, up: .6, heavy: 1.35, spin: 1.1, sizeRef: 1.9, minK: .3, maxK: 1.2, bigK: .3, durK: 1.2, sparks: 8,
  plan: { construct: .35, blob: .5, serpent: .6, spirit: 0, giant: .5, plant: .6, tentacle: .5 } };
const reducedMotion = () => { if (DEATH.reduced != null) return !!DEATH.reduced; try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
// per body plan: d seconds; s1 stagger ends, s2 it has landed, s3 the hold ends (the dissolve runs s3..1); tip the topple's angle (rad, away
// from the killer); back the lurch the other way in the stagger; sy / sxz the end squash and spread of the body; sink metres per body height
// it sinks while dissolving; hop a bounce in metres per body height at the fall; spin a turn about its up axis in the fall; wob a twitch on
// the ground; rise (a spirit) metres per body height it floats up; drop (a flyer) it falls to the ground; dust a landing puff (0 none)
const PLANS = {
  humanoid: { d: 1.2, s1: .2, s2: .52, s3: .74, tip: 1.5, back: .16, sy: .94, hop: .03, wob: .03, dust: 1 },
  giant: { d: 1.9, s1: .24, s2: .62, s3: .8, tip: 1.5, back: .08, sy: .84, hop: .02, wob: 0, dust: 2.2, kneel: 1 },
  quad: { d: 1.15, s1: .16, s2: .48, s3: .73, tip: 1.45, back: .12, sy: .95, hop: .04, wob: .05, dust: 1 },
  lizard: { d: 1.1, s1: .14, s2: .44, s3: .72, tip: 1.3, back: .06, sy: .9, hop: .02, wob: .08, dust: .8 },
  flyer: { d: 1.25, s1: .1, s2: .56, s3: .76, tip: 1.0, back: .2, sy: 1, hop: .08, spin: 5.2, wob: .05, drop: true, dust: .8 },
  fowl: { d: 1.0, s1: .12, s2: .42, s3: .7, tip: 1.5, back: .1, sy: 1, hop: .35, wob: .08, dust: .6 },
  serpent: { d: 1.2, s1: .2, s2: .62, s3: .78, tip: .28, back: .3, sy: .3, sxz: 1.2, hop: 0, wob: .22, sink: .1, dust: .8 },
  bug: { d: 1.1, s1: .12, s2: .44, s3: .72, tip: 3.0, back: .0, sy: 1, hop: .5, wob: .1, dust: .7 },
  construct: { d: 1.3, s1: .26, s2: .7, s3: .82, tip: .16, back: 0, sy: .5, sxz: 1.12, hop: 0, wob: .05, sink: .35, shake: 1, dust: 2 },
  blob: { d: 1.0, s1: .12, s2: .5, s3: .72, tip: 0, back: 0, sy: .12, sxz: 1.6, hop: 0, wob: .12, dust: .6 },
  plant: { d: 1.3, s1: .2, s2: .66, s3: .8, tip: 1.35, back: .1, sy: .9, hop: 0, wob: .04, sink: .1, dust: .6 },
  tentacle: { d: 1.4, s1: .2, s2: .66, s3: .8, tip: 1.0, back: .1, sy: .8, hop: 0, wob: .08, dust: 1 },
  spirit: { d: .95, s1: .1, s2: .3, s3: .4, tip: 0, back: .1, sy: 1.25, sxz: .6, hop: 0, wob: 0, rise: .6, dust: 0 },
  fish: { d: 1.1, s1: .1, s2: .4, s3: .72, tip: 1.5, back: .06, sy: 1, hop: .1, spin: 1.2, wob: .2, dust: .5 },
};
const REDUCED = { d: .45, s1: 0, s2: 0, s3: .15, tip: 0, back: 0, sy: 1, hop: 0, wob: 0, dust: 0 };
const DUST = ['#b9a98c', '#8a7c66', '#d6cdb8'], SOUL = ['#cfeeff', '#9fe8ff', '#ffffff'];
const _q = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _A = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3();

export function createCorpses(g) {
  const list = [], pool = new Map(); let poolN = 0;
  const S = { started: 0, finished: 0, refused: 0, maxLive: 0, matsMade: 0, matsDisposed: 0, geosDisposed: 0, log: [] };
  const acquire = (src) => {
    const a = pool.get(src); if (a?.length) { poolN--; return a.pop(); }
    const f = src.clone(); f.onBeforeCompile = src.onBeforeCompile; f.customProgramCacheKey = src.customProgramCacheKey; S.matsMade++; f._src = src; return f;
  };
  const release = (f) => {
    if (poolN >= DEATH.pool) { f.dispose(); S.matsDisposed++; return; }
    f.opacity = 1; const a = pool.get(f._src) || (pool.set(f._src, []), pool.get(f._src)); a.push(f); poolN++;
  };
  // the corpse takes over a dying monster's rig (Enemy.die): true when it did (the caller then does not remove it)
  function start(e) {
    if (!DEATH.on || !e?.rig?.root || list.length >= DEATH.cap) { if (DEATH.on && e?.rig?.root) S.refused++; return false; }
    const root = e.rig.root; if (!root.parent || root.visible === false || e.hidden) return false;
    try { e.restoreMats?.(); } catch { /* */ }
    const T = e.T || {}, plan = planOf(e.type, T), red = reducedMotion(), P = red ? REDUCED : PLANS[plan] || PLANS.humanoid;
    const big = !!(T.boss || T.bossScale || e.boss || e.giant || (T.height || 2) * (e.baseScale || 1) > 4.5), K = red ? 1 : big ? DEATH.bossK : 1;
    const H = Math.max(.4, (T.height || 2) * (e.baseScale || 1)), rad = Math.max(.25, e.radius || .5);
    const pl = g.player, kb = e._kill, by = Number.isFinite(kb?.x) ? kb : pl?.pos; // (swing73: from the killing blow's origin when it is known)
    const dx = by ? e.pos.x - by.x : Math.sin(e.facing || 0), dz = by ? e.pos.z - by.z : Math.cos(e.facing || 0), dl = Math.hypot(dx, dz) || 1;
    const lk = red || !LAUNCH.on ? 0 : Math.min(LAUNCH.maxK, Math.max(LAUNCH.minK, LAUNCH.sizeRef / H)) * (big ? LAUNCH.bigK : 1) * (kb?.heavy ? LAUNCH.heavy : 1) * (LAUNCH.plan[plan] ?? 1);
    const C = {
      root, plan, P, big, K, t: 0, dur: P.d * K * (red ? 1 : LAUNCH.durK), H, rad, lk, x0: root.position.x, z0: root.position.z, phase: 'stagger', dx: dx / dl, dz: dz / dl, color: T.color || '#8a7a6a', y0: root.position.y, gy: g.world?.ground ? g.world.ground(e.pos.x, e.pos.z) : root.position.y,
      q0: root.quaternion.clone(), s0: root.scale.clone(), realm: g.world?.realm, born: performance.now(), fade: null, outlines: [], meshes: [], landed: false, motes: 0, flip: (e.netId ? e.netId.length : (e.level || 1)) % 2 ? 1 : -1, red,
    };
    root.traverse((o) => { if (!o.isMesh) return; o.raycast = () => {}; if (o.userData.outline) C.outlines.push(o); else if (!o.userData.fx) C.meshes.push(o); }); // (never a click target, whatever the picking asks)
    root.userData.rbPause = true; // (rigbatch.js: the parts draw as they are while their materials are swapped)
    C.gy0 = C.gy; C.lb = LAUNCH.back * lk;
    if (lk > 0) { // never into a wall, a rock or a house: the flight is cut back to the last free quarter of its line (4 probes, once)
      const W = g.world, r = Math.min(.6, rad * .6), stuck = !!W?.collide?.blocked?.(e.pos.x, e.pos.z, r), rr = stuck ? .08 : r; // (a body already touching a collider: its centre line only)
      for (let k = 1; k <= 4; k++) { const d = C.lb * k / 4, x = e.pos.x + C.dx * d, z = e.pos.z + C.dz * d; if (W?.collide?.blocked?.(x, z, rr) || W?.realm?.blocked?.(x, z)) { C.lb = C.lb * (k - 1) / 4; break; } }
      flash(C, kb?.heavy);
    }
    list.push(C); S.started++; if (list.length > S.maxLive) S.maxLive = list.length;
    return true;
  }
  const fadeOn = (C) => {
    C.fade = new Map(); for (const o of C.outlines) o.visible = false;
    for (const o of C.meshes) {
      const one = (m) => { let f = C.fade.get(m); if (!f) { f = acquire(m); f.transparent = true; f.depthWrite = false; C.fade.set(m, f); } return f; };
      o.userData._m = o.material; o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      o.castShadow = false;
    }
  };
  function finish(C, why = 'end') {
    if (S.log.length < 40) S.log.push([C.plan, why, +C.t.toFixed(2)]);
    const root = C.root;
    try { releaseRig(root); } catch { /* */ }
    root.removeFromParent();
    if (C.fade) for (const f of C.fade.values()) release(f);
    root.traverse((o) => { if (o.isMesh && o.geometry && !isSharedGeo(o.geometry)) { o.geometry.dispose(); S.geosDisposed++; } });
    C.done = true; S.finished++;
  }
  function pose(C, u) {
    const P = C.P, root = C.root, H = C.H;
    const stag = clamp01(u / Math.max(1e-4, P.s1)), fall = clamp01((u - P.s1) / Math.max(1e-4, P.s2 - P.s1)), fe = fall * fall, since = Math.max(0, u - P.s2) * C.dur;
    // the topple: a lurch back first, then forward over the feet (accelerating), a damped bounce when it lands
    let th = (u < P.s1 ? -P.back * Math.sin(Math.PI * stag) : 0) + P.tip * fe;
    if (P.tip && u > P.s2) th += P.tip * .045 * Math.exp(-9 * since) * Math.cos(20 * since);
    if (P.kneel) { // a giant goes to its knees first (the weight sinking), then over onto its face
      const k1 = clamp01(fall / .55), k2 = clamp01((fall - .55) / .45);
      th = (u < P.s1 ? -P.back * Math.sin(Math.PI * stag) : 0) + .75 * smooth(k1) + (P.tip - .75) * k2 * k2 + (u > P.s2 ? P.tip * .03 * Math.exp(-9 * since) * Math.cos(20 * since) : 0);
    }
    // a shudder (stone), a twitch on the ground (the wob), a turn in the fall
    const shake = P.shake ? Math.sin(u * 70) * .05 * Math.min(1, u / P.s1) * (u < P.s2 ? 1 : Math.exp(-14 * (u - P.s2))) : 0;
    const wob = P.wob ? Math.sin(u * 46) * P.wob * (u > P.s1 ? Math.exp(-5 * Math.max(0, u - P.s2)) * clamp01(1.2 - u) : 0) : 0;
    // swing73: the launch. Out along the blow (fast, easing out) over the stagger and the fall, up in an arc that comes down as it lands
    const lu = clamp01(u / Math.max(1e-4, P.s2)), lo = C.lk * (1 - (1 - lu) * (1 - lu));
    const yaw = (P.spin ? P.spin * fe * C.flip : 0) + wob * C.flip + (P.spin ? 0 : LAUNCH.spin * C.lk * smooth(lu) * C.flip);
    _A.set(C.dz, 0, -C.dx); // the tip's axis: turns the up axis toward the fall direction (away from the killer)
    _q.setFromAxisAngle(_A, th + shake * .6);
    _qw.setFromAxisAngle(_Y, yaw);
    root.quaternion.copy(_q).multiply(C.q0).multiply(_qw);
    // squash and spread (crouching, melting, crumbling), eased in over the collapse
    const sq = smooth(fall), crouch = C.plan === 'giant' || C.plan === 'humanoid' ? Math.sin(Math.PI * clamp01((u - P.s1) / .3)) * .06 : 0;
    const sy = 1 + (P.sy - 1) * sq - crouch, sxz = 1 + ((P.sxz || 1) - 1) * sq;
    root.scale.set(C.s0.x * sxz, C.s0.y * sy, C.s0.z * sxz);
    // where it is: the hover falls to the ground (a flyer), a lying body is lifted by its own thickness, a bounce, a sink while it dissolves
    const lying = Math.sin(Math.min(Math.PI, Math.abs(th))) * Math.max(.1, C.rad * .55);
    const dsv = clamp01((u - P.s3) / Math.max(1e-4, 1 - P.s3));
    let y = C.y0;
    if (P.drop) y = C.gy + (C.y0 - C.gy) * (1 - fe);
    y += lying + (P.hop ? P.hop * H * Math.abs(Math.sin(Math.PI * clamp01(fall * 1.0))) * (u < P.s2 ? 1 : 0) : 0);
    if (P.rise) y += P.rise * H * smooth((u - P.s1) / Math.max(1e-4, 1 - P.s1));
    if (P.sink) y -= P.sink * H * smooth(dsv);
    if (P.hop && u > P.s2) y += P.hop * H * .22 * Math.abs(Math.sin(18 * since)) * Math.exp(-9 * since); // (a small bounce when it lands)
    if (C.lk > 0) {
      const f = lo / C.lk, x = C.x0 + C.dx * C.lb * f, z = C.z0 + C.dz * C.lb * f;
      root.position.x = x; root.position.z = z;
      const gy = g.world?.ground ? g.world.ground(x, z) : C.gy0; if (Number.isFinite(gy)) { y += gy - C.gy0; C.gy = gy; } // (the ground under where it has flown to)
      if (u < P.s2) y += LAUNCH.up * C.lk * 4 * lu * (1 - lu);
    }
    root.position.y = y;
    C.phase = u < P.s1 ? 'stagger' : u < P.s2 ? 'flight' : u < P.s3 ? 'ground' : 'crumble';
    return dsv;
  }
  // swing73: the killing blow's flash (the pooled impact sprite and ring) and a spray of sparks thrown along the blow
  function flash(C, heavy) {
    const p = C.root.position, n = Math.round(LAUNCH.sparks * (C.big ? 1.5 : 1) * (heavy ? 1.3 : 1));
    _p.set(p.x, p.y + C.H * .55, p.z);
    try { g.cfx?.impact?.(_p, ['#ffffff', '#fff2c0'], true); } catch { /* */ }
    g.fx?.spawn?.(_p, n, { colors: ['#ffffff', '#fff2a8', '#ffc24a'], speed: 5.5, up: .6, life: .38, gravity: 9, size: .09, spread: .25 });
  }
  function burst(C, kind) {
    const fx = g.fx; if (!fx?.spawn) return; const p = C.root.position, ground = Math.max(C.gy, p.y - .2);
    if (kind === 'land') {
      const n = Math.round((6 + 8 * C.P.dust) * (C.big ? 1.6 : 1)); if (!C.P.dust) return;
      fx.spawn(_p.set(p.x, ground + .12, p.z), n, { colors: DUST, speed: 2.2 * Math.min(1.6, C.rad + .5), up: .5, life: .6, gravity: -.4, size: C.big ? .22 : .14, spread: Math.min(2, C.rad * 1.4) });
      if (C.lk > 0) fx.spawn(_p.set(p.x, ground + .2, p.z), C.big ? 6 : 4, { colors: ['#fff2a8', '#ffc24a'], speed: 3.5, up: .8, life: .3, gravity: 9, size: .07, spread: Math.min(1.2, C.rad) }); // (swing73: a few sparks off the landing)
    } else {
      const n = C.big ? 14 : 7;
      fx.spawn(_p.set(p.x, ground + C.H * .35, p.z), n, { colors: [C.color, ...SOUL], speed: 1.3, up: 1, life: .9, gravity: -2, size: .1, spread: Math.min(2.2, C.rad * 1.2 + .3) });
    }
  }
  function update(dt) {
    if (!list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const C = list[i], now = performance.now();
      if (C.done) { list.splice(i, 1); continue; }
      C.t += dt; const u = clamp01(C.t / C.dur), P = C.P;
      if (!C.root.parent || (g.world?.realm !== C.realm) || now - C.born > DEATH.maxMs) { finish(C, !C.root.parent ? 'orphan' : g.world?.realm !== C.realm ? 'realm' : 'age'); list.splice(i, 1); continue; }
      const dsv = pose(C, u);
      if (!C.landed && u >= P.s2) { C.landed = true; burst(C, 'land'); }
      if (u >= P.s3) {
        if (!C.fade) { fadeOn(C); burst(C, 'soul'); }
        const a = 1 - smooth(dsv); for (const f of C.fade.values()) f.opacity = a;
        if (C.big && (C.motes -= dt) <= 0 && a > .1) { C.motes = .12; burst(C, 'soul'); }
      }
      if (u >= 1) { finish(C); list.splice(i, 1); }
    }
  }
  function clear() { for (const C of list) if (!C.done) finish(C); list.length = 0; }
  return { start, update, clear, list, stats: S, pool, get live() { return list.length; }, get poolSize() { return poolN; } };
}
export function installCorpses(g) { const c = createCorpses(g); g.corpses = c; return c; }
