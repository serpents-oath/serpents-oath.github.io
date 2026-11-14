// BETA ONLINE: PARTY QUESTS, the things the party clicks (pqlook165, Roy 14.11: "invest more in the OBJECTS that need to be
// clicked"). pq.js builds each task prop (a cage, a tablet, a plate, a valve...) from its look; dressProp() then, on the
// look only (its place, its ring, its hit area, its glyph and its logic stay pq.js's):
//   * grounds it: a worn round stone base with a gilt rim and pebbles (a plate keeps its own disc);
//   * gives it more of a silhouette where it was a bare box or two: a bramble cage of bent withies over the trapped
//     creatures, a stone frame and glowing runes on the tablets and plaques, a crown of gems on the pillars;
//   * marks it as a thing to use, the same in every quest: a soft glow on the ground in the ring's colour, a column of light
//     and a gem over it, turning, all one additive mesh, one draw (tick: shown while pq.js shows its ring, hidden once done);
//   * bakes its static parts into one mesh per material class (fewer draws than its loose boxes were; its turning parts,
//     the wheel, the valve, the needle, stay apart and keep turning).
// No allocation per frame: tick() moves and fades what dressProp() built.
import * as THREE from '../../three.module.min.js';
import { box, tcyl, cone, ball } from '../../models.js';
import { bake } from '../../props.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();
const CREATURE = new Set(['fawn', 'owl', 'kid']);
const SLAB = new Set(['tablet', 'plaque', 'oathTablet', 'mural', 'flute', 'echo', 'runeFlute']);
const FLAT = new Set(['plate', 'mold', 'sigil', 'vista']); // (low things: no hovering gem over the face)

// one additive mesh: a radial glow on the ground, two crossed soft quads rising from it and a faceted gem over it (one draw)
function auraGeo(r, h, gy) {
  const p = [], c = [], n = 20;
  const V = (x, y, z, a) => { p.push(x, y, z); c.push(a, a, a); };
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; V(0, .07, 0, .6); V(Math.sin(a1) * r, .07, Math.cos(a1) * r, 0); V(Math.sin(a0) * r, .07, Math.cos(a0) * r, 0); }
  for (const a of [.4, .4 + Math.PI / 2]) { const dx = Math.cos(a) * .5, dz = Math.sin(a) * .5; V(-dx, .1, -dz, .55); V(dx, .1, dz, .55); V(dx * .3, h, dz * .3, 0); V(-dx, .1, -dz, .55); V(dx * .3, h, dz * .3, 0); V(-dx * .3, h, -dz * .3, 0); }
  const o = new THREE.OctahedronGeometry(.2, 0), op = o.attributes.position; // (the gem: each facet its own shade)
  for (let i = 0; i < op.count; i++) { const f = 1.5 + .5 * (((i / 3) | 0) % 3) / 2; V(op.getX(i), gy + op.getY(i) * 1.6, op.getZ(i), f); }
  o.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeBoundingSphere(); return g;
}

export function dressProp(r, look, th, own) {
  const top = new THREE.Box3().setFromObject(r), H = Math.max(.5, top.max.y - r.position.y), W = Math.max(.6, Math.max(top.max.x - top.min.x, top.max.z - top.min.z) / 2);
  const stone = new THREE.Color(th.marble || th.stone || '#a8a090').multiplyScalar(.78).getStyle(), gold = '#d8b060', moss = th.moss || '#5a8a3a', col = th.ring || th.rootGlow || '#ffd060', lit = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), .35).getStyle();
  // the base (a plate already is one)
  if (look !== 'plate' && look !== 'vista') {
    const R = Math.min(1.25, W + .35);
    tcyl(r, R, R + .1, .12, stone, 0, .06, 0, 12); tcyl(r, R + .04, R + .04, .04, '#a88a4a', 0, .13, 0, 12);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .3, d = R + .25 + (i % 3) * .1; ball(r, .1 + (i % 2) * .05, i % 3 ? stone : moss, Math.sin(a) * d, .04, Math.cos(a) * d, 0).scale.y = .5; }
  }
  // the trapped creatures: a cage of bent withies over them, bound with cord
  if (CREATURE.has(look)) {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU;
      for (let j = 0; j < 4; j++) { const t0 = j / 4, t1 = (j + 1) / 4, P = (t) => [Math.sin(a) * .85 * Math.sin(Math.PI * (.5 + t * .5)), .15 + 1.6 * Math.sin(Math.PI * t * .5), Math.cos(a) * .85 * Math.sin(Math.PI * (.5 + t * .5))];
        const A = P(t0), B = P(t1), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), m = tcyl(r, .035, .045, L + .04, i % 2 ? '#6a4a2a' : '#7a5a34', (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, 4);
        m.quaternion.setFromUnitVectors(UP, DIR.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize()); }
    }
    tcyl(r, .9, .9, .08, '#5a3a20', 0, .2, 0, 10); tcyl(r, .14, .14, .14, '#c8a060', 0, 1.72, 0, 6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .5; cone(r, .06, .22, '#3a2a14', Math.sin(a) * .7, .9 + (i % 3) * .3, Math.cos(a) * .7, 3).rotation.z = 1.4; ball(r, .07, i % 2 ? '#e86a8a' : '#f0d070', Math.sin(a) * .74, .7 + (i % 3) * .35, Math.cos(a) * .74, 0); }
  }
  // the slabs: a frame, and runes that glow in the ring's colour
  if (SLAB.has(look)) {
    const w = Math.min(1.8, W * 2 + .1), h = Math.min(2.6, H);
    box(r, .14, h, .4, gold, -w / 2, h / 2 + .05, 0); box(r, .14, h, .4, gold, w / 2, h / 2 + .05, 0); box(r, w + .3, .16, .45, gold, 0, h + .1, 0);
    for (let i = 0; i < 4; i++) box(r, .12, .2, .05, lit, -.3 + i * .2, h * .6, .2); // (toon, so they bake with the rest: one draw; the cue glows over them)
  }
  // a crown of gems on the tall ones
  if (!FLAT.has(look) && !CREATURE.has(look) && H > 1.8) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; cone(r, .06, .3, lit, Math.sin(a) * .25, H + .1, Math.cos(a) * .25, 4); }
  // bake the static parts: everything but the turning groups
  for (const k of ['spin', 'needle']) if (r.userData[k]) r.userData[k].userData.dynamic = true;
  bake(r);
  r.traverse((o) => { if (o.userData?.baked) own.push(o.geometry); });
  // the cue: glow on the ground, a column of light and a gem over it, one additive mesh (under the telegraphs' render order)
  const am = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), .3), vertexColors: true, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
  const gy = FLAT.has(look) ? 1.6 : H + .75, ag = auraGeo(Math.min(1.9, W + .9), Math.max(2.4, H + 1.2), gy), aura = new THREE.Mesh(ag, am); aura.renderOrder = 3; aura.userData.fx = true; r.add(aura);
  own.push(am, ag);
  const ph = Math.random() * 6;
  return { tick(t, on) { aura.visible = on; if (!on) return; am.opacity = .38 + .14 * Math.sin(t * 2.6 + ph); aura.rotation.y = t * 1.2 + ph; } };
}
