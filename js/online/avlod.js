// Perf (Roy 31.10: "in the city I get 70-90 FPS on a very strong computer ... when there are more people the game will
// just crash"). Another player's figure is the heroine's own rig: ~460 parts, and even merged by rigbatch.js ~130 draw
// calls (one per textured material) and its own copy of every vertex (~9 MB). Fifty players in a square were ~7,000 draw
// calls a frame and half a gigabyte. So, as a town's folk are drawn (folk.js), only the nearest few players get their full
// rig; the others are their own look baked once into one static mesh on a shared atlas, walking in the vertex shader,
// all players of one look in one instanced draw (and one for its outline). Same body, hair, colours, outfit, worn gear
// and weapon; what the baked figure does not show is a blow, a roll or a skill, only walking and standing, so whoever
// fights near me is always among the full ones (avatars.js picks them: nearest first, a fight in view counts as nearer).
//   const L = createAvLod(g)   L.figure(key, make, lvl) -> baked look or null (asked for: baked soon, one at a time)
//   per frame: L.begin(); L.put(key, lvl, x, y, z, ry, walking, pace, phase) for each; L.end(dt)
import * as THREE from '../three.module.min.js';
import { bakeFigure, folkClock, resetPool, poolFull } from '../folk.js';
import { animateRig, LOD } from '../models.js';
import { GFX } from '../render.js';

const POOL = 'players';
// how many players are drawn as their full rig, by graphics tier (scaled down by the frame-time governor in auto), and
// how far the middle figure (fewer sides, no outline) takes over from the full bake
export function avBudget() {
  const t = GFX.tier, L = GFX.load ?? 1;
  const n = t === 'low' ? 4 : t === 'medium' ? 7 : 10;
  return { full: Math.max(3, Math.round(n * (.5 + .5 * L))), mid: t === 'low' ? 18 : t === 'medium' ? 24 : 30, shadow: t === 'high', hull: t !== 'low' };
}

export function createAvLod(g) {
  const looks = new Map(); // key -> { lv: [ , mid, full] baked, m: Map(lvl -> {im, hull, geo, walk, cap, n}), used }
  const queue = new Map(); // `${lvl}|${key}` -> make
  let lastBake = -1e9, clockSeen = NaN;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

  // a look's baked figure at this level, or null (then asked for)
  function figure(key, make, lvl = 2, ask = true) {
    let L = looks.get(key); if (!L) looks.set(key, (L = { lv: [], m: new Map(), used: performance.now() }));
    L.used = performance.now();
    if (L.lv[lvl]) return L.lv[lvl];
    if (ask && L.lv[lvl] === undefined) queue.set(lvl + '|' + key, make);
    return null;
  }
  // at most one look baked, never two within a fifth of a second (as folk.js folkTick); the middle ones first (cheap)
  function tick(now = performance.now()) {
    if (!queue.size || now - lastBake < 200) return;
    let qk = null; for (const k of queue.keys()) if (k[0] === '1') { qk = k; break; }
    qk ||= queue.keys().next().value;
    const make = queue.get(qk); queue.delete(qk);
    const lvl = +qk[0], key = qk.slice(2), L = looks.get(key); if (!L || L.lv[lvl]) return;
    lastBake = now;
    let r = null;
    try {
      LOD.cap = lvl === 1 ? 6 : 0; // the middle figure: few sides (models.js LOD), as folk.js
      try { r = make(); } finally { LOD.cap = 0; }
      r.root.userData.rb = 'off'; // (never batched by rigbatch.js: it is only posed and read)
      for (let i = 0; i < 24; i++) animateRig(r, 1 / 60, { calm: true }); // standing, hair and cloth hung
      r.root.position.set(0, 0, 0); r.root.rotation.set(0, 0, 0);
      L.lv[lvl] = bakeFigure(r, POOL, lvl);
    } catch (e) { console.warn('[avlod] bake', e); L.lv[lvl] = null; }
  }

  function mesh(L, lvl) {
    let e = L.m.get(lvl); const B = L.lv[lvl]; if (!B) return null;
    if (e && e.n < e.cap) return e;
    const cap = e ? e.cap * 2 : 4, old = e;
    const geo = new THREE.BufferGeometry();
    for (const a in B.geo.attributes) geo.setAttribute(a, B.geo.attributes[a]);
    geo.setIndex(B.geo.index);
    const walk = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); walk.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWalk', walk);
    const bud = avBudget();
    const im = new THREE.InstancedMesh(geo, B.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0;
    im.frustumCulled = false; im.castShadow = bud.shadow && lvl === 2; im.receiveShadow = true; im.userData.avLod = true; im.name = 'avlod' + lvl;
    let hull = null;
    if (bud.hull && lvl === 2) { hull = new THREE.InstancedMesh(geo, B.hull, cap); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; hull.count = 0; hull.raycast = () => {}; hull.userData.avLod = true; hull.name = 'avlod_hull'; g.scene.add(hull); }
    im.raycast = () => {};
    g.scene.add(im);
    const n = e ? e.n : 0;
    if (old) { im.instanceMatrix.array.set(old.im.instanceMatrix.array); walk.array.set(old.walk.array); drop(old); } // (the ones already put this frame)
    e = { im, hull, geo, walk, cap, n, lvl }; L.m.set(lvl, e);
    return e;
  }
  function drop(e) { e.im.removeFromParent(); e.hull?.removeFromParent(); e.im.dispose(); e.hull?.dispose?.(); e.walk.array = null; }

  function begin() { for (const L of looks.values()) for (const e of L.m.values()) e.n = 0; }
  function put(key, lvl, x, y, z, ry, walking, pace, phase) {
    const L = looks.get(key); if (!L?.lv[lvl]) return false;
    const e = mesh(L, lvl); if (!e) return false;
    const j = e.n++;
    M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, ry), S1);
    e.im.setMatrixAt(j, M); e.walk.setXYZ(j, phase, 6.5 * pace, walking ? 1 : 0);
    return true;
  }
  function end(dt) {
    // the walk's clock: folk.js's own, which a town's crowd drives when there is one (then left alone here)
    if (folkClock.value === clockSeen || Number.isNaN(clockSeen)) folkClock.value += dt;
    clockSeen = folkClock.value;
    const now = performance.now();
    for (const [key, L] of looks) {
      for (const e of L.m.values()) {
        e.im.count = e.n; e.im.visible = e.n > 0; if (e.hull) { e.hull.count = e.n; e.hull.visible = e.n > 0; }
        if (e.n) { e.im.instanceMatrix.needsUpdate = true; e.walk.needsUpdate = true; }
      }
      // a look nobody has worn for half a minute: its draws let go (its baked geometry too)
      if (now - L.used > 30000) { for (const e of L.m.values()) drop(e); for (const B of L.lv) if (B) { B.geo.dispose(); B.mat.dispose(); B.hull.dispose(); } looks.delete(key); for (const q of [...queue.keys()]) if (q.slice(2) === key) queue.delete(q); }
    }
    // the atlas full and no look left on it: started again (new looks then get their textures back)
    if (!looks.size && poolFull(POOL)) resetPool(POOL);
    tick(now);
  }
  function clear() { for (const L of looks.values()) { for (const e of L.m.values()) drop(e); for (const B of L.lv) if (B) { B.geo.dispose(); B.mat.dispose(); B.hull.dispose(); } } looks.clear(); queue.clear(); }
  return { figure, begin, put, end, clear, looks, queue, stats: () => ({ looks: looks.size, baked: [...looks.values()].reduce((n, L) => n + L.lv.filter(Boolean).length, 0), queued: queue.size, drawn: [...looks.values()].reduce((n, L) => n + [...L.m.values()].reduce((a, e) => a + e.n, 0), 0) }) };
}
