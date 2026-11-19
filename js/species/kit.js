// Round 33 (Roy's monster-ecology spec): the model kit of the new species, in the new V art direction (render.js NEWV, models.js
// refineV): rounder masses (balls and capsules, not boxes), every material a 6-tone pixel tile painted on ramp() (cool violet
// shade, warm light), finishes (trims, rivets, seams, hems, markings), and silhouettes that read from the high camera.
// Twelve body plans, each with its own anatomy options, so species built here differ in skeleton and parts, not in colour:
//   beast (four-legged mammals), saurian (sprawled reptiles, amphibians, tortoises), bird, bug (insects and arachnids), crust
//   (crabs, lobsters, hermits, isopods), fish (shallow-water swimmers), worm (snakes, eels, leeches, sandworms), folk (humanoids),
//   golem (stone, bronze, clay, pottery, hollow armour), wraith (floating spirits), blob (oozes, elementals, urchins) and plant.
// Every builder takes the species' options plus { leader } (the mini-boss variant: its own species-specific additions, see each
// plan's leader block) and returns a rig the engine animates through the plan's animate function (the same state contract as
// bestiary.js: {moving, speed, windup, attackT, flinch, stagger, fly, feat, featPh, featK, lurk, mab, mabPh}).
// Phones: static parts under each joint are merged into one mesh per material (bakeRig), outlines are added after, and textures
// are shared per colour through pxart's caches.
import * as THREE from '../three.module.min.js';
import { box, tcyl, ball, cone, pivot, finish, mat } from '../models.js';
import { PXART, ramp, paTile, paFur, paGrit, paScallops, paStrands, paWood, paMetal, paLeather, skin, paOnce } from '../pxart.js';
import { rigBase, phases, weights, layer, toward, glance, eyes, nightKit, glint, tick, seg, leg, quadBase, applyQuad, hurt, biped, bipedBase, applyBiped } from '../bestiary.js';

export const TAU = Math.PI * 2, PI = Math.PI;
export const cl = (t) => Math.min(1, Math.max(0, t));
export const ease = (t) => 1 - Math.pow(1 - cl(t), 3);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (dt, r) => 1 - Math.pow(r, dt);
export const NS = { noShadow: true }, GLOW = { basic: true, noShadow: true };
const _c = new THREE.Color(), _h = {};
export const shade = (hex, k) => { _c.set(hex).getHSL(_h); return '#' + _c.setHSL(_h.h, _h.s, cl(_h.l + k)).getHexString(); };
export { box, tcyl, ball, cone, pivot, seg, eyes, glint, nightKit, tick, phases, weights, layer, toward, glance, leg, quadBase, applyQuad, hurt, biped, bipedBase, applyBiped };

// ------------------------------------------------------------------ V-style tiles (6 tones on ramp(): violet shade, warm light)
const Q6 = (hex) => ramp(hex, 6);
const wrap = (c) => (x, y, col) => c.P(x, y, col);
const vFur = (h) => paTile('vfur' + h, 20, 20, (c) => paFur(c, Q6(h), { cw: 5, ch: 4, long: 3, glint: .3 }));
const vShag = (h) => paTile('vshag' + h, 24, 24, (c) => paFur(c, Q6(h), { cw: 6, ch: 6, long: 5, glint: .25 }));
const vScale = (h) => paTile('vsca' + h, 24, 12, (c) => paScallops(c, Q6(h), { w: 6, h: 6, rim: 1 }));
const vFine = (h) => paTile('vfin' + h, 16, 8, (c) => paScallops(c, Q6(h), { w: 4, h: 4, rim: 1 }));
const vFeather = (h) => paTile('vfea' + h, 20, 24, (c) => paScallops(c, Q6(h), { w: 5, h: 10, quill: 1, rim: 2 }));
const vStone = (h) => paTile('vsto' + h, 32, 32, (c) => paGrit(c, Q6(h), { fleck: 9, pit: 1.4, crack: .25, bump: .5 }));
const vBone = (h) => paTile('vbon' + h, 32, 32, (c) => paGrit(c, Q6(h), { fleck: 4, pit: 1, crack: .14 }));
const vHide = (h) => paTile('vhid' + h, 24, 24, (c) => paGrit(c, Q6(h), { fleck: 7, pit: .6, bump: .2 }));
const vSkin = (h) => paTile('vski' + h, 32, 32, (c) => paGrit(c, Q6(h), { fleck: 1.2 }));
const vWood = (h) => paTile('vwoo' + h, 16, 32, (c) => paWood(c, Q6(h)));
const vLeather = (h) => paTile('vlea' + h, 24, 12, (c) => paLeather(c, Q6(h)));
const vMetal = (h) => paTile('vmet' + h, 24, 12, (c) => paMetal(c, Q6(h), { glint: 8 }));
const vCloth = (h) => paTile('vclo' + h, 27, 24, (c) => { paStrands(c, Q6(h), { gap: 3, wave: 1 }); const Q = Q6(h); for (let x = 0; x < c.W; x++) { c.P(x, c.H - 2, Q[1]); c.P(x, c.H - 1, Q[4]); } });
const vChitin = (h) => paTile('vchi' + h, 24, 24, (c) => { // glossy plates: a lit arc top left on each, a dark seam between rows
  const Q = Q6(h), P = wrap(c); c.R(0, 0, c.W, c.H, Q[3]);
  for (let y = 0; y < c.H; y += 8) { for (let x = 0; x < c.W; x++) { P(x, y, Q[1]); P(x, y + 1, Q[2]); } for (let x = (y / 8 & 1) * 6; x < c.W; x += 12) { P(x + 2, y + 3, Q[5]); P(x + 3, y + 3, Q[4]); P(x + 4, y + 3, Q[4]); P(x + 2, y + 4, Q[4]); } }
  for (let k = 0; k < 6; k++) P(c.rnd() * c.W, c.rnd() * c.H, Q[2]);
});
const vShell = (h) => paTile('vshe' + h, 24, 24, (c) => { // growth bands across a shell, a ridge lit on top
  const Q = Q6(h), P = wrap(c); c.R(0, 0, c.W, c.H, Q[3]);
  for (let y = 0; y < c.H; y += 4) for (let x = 0; x < c.W; x++) { P(x, y, Q[2]); if ((x + y) % 7 === 0) P(x, y + 1, Q[5]); else P(x, y + 1, Q[4]); }
  for (let k = 0; k < 10; k++) P(c.rnd() * c.W, c.rnd() * c.H, Q[1]);
});
const vSlime = (h) => paTile('vsli' + h, 24, 24, (c) => { // wet ooze: bubbles with a white glint, darker swirls
  const Q = Q6(h), P = wrap(c); c.R(0, 0, c.W, c.H, Q[3]);
  for (let k = 0; k < 9; k++) { const x = c.rnd() * c.W | 0, y = c.rnd() * c.H | 0; P(x, y, Q[4]); P(x + 1, y, Q[4]); P(x, y + 1, Q[2]); P(x + 1, y + 1, Q[2]); P(x, y - 1, Q[5]); }
  for (let k = 0; k < 14; k++) P(c.rnd() * c.W, c.rnd() * c.H, Q[1]);
});
const vEmber = (h) => paTile('vemb' + h, 32, 32, (c) => { // a charred crust split by glowing seams
  const Q = Q6(h), P = wrap(c), G = ['#ff6a1a', '#ffb04a', '#fff0a0']; c.R(0, 0, c.W, c.H, Q[2]);
  for (let k = 0; k < 40; k++) P(c.rnd() * c.W, c.rnd() * c.H, c.rnd() < .5 ? Q[1] : Q[3]);
  for (let k = 0; k < 5; k++) { let x = c.rnd() * c.W, y = c.rnd() * c.H; for (let s = 6 + c.rnd() * 9; s > 0; s--) { P(x, y, G[0]); P(x + 1, y, s % 3 ? G[1] : G[2]); x += Math.round(c.rnd() * 2 - 1); y++; } }
});
const vGhost = (h) => paTile('vgho' + h, 27, 24, (c) => { paStrands(c, Q6(h), { gap: 3, wave: 2, waves: 2 }); });
const vLeaf = (h) => paTile('vlea2' + h, 12, 12, (c) => { const Q = Q6(h), P = wrap(c); c.R(0, 0, 12, 12, Q[2]); for (let i = 0; i < 4; i++) { const x = (i & 1) * 6, y = (i >> 1) * 6; for (let k = 0; k < 5; k++) { P(x + k, y + 5 - k, Q[4]); P(x + k + 1, y + 5 - k, Q[3]); } P(x + 1, y + 4, Q[5]); P(x + 3, y + 3, Q[1]); } });
const vMoss = (h) => paTile('vmos' + h, 24, 24, (c) => paFur(c, Q6(h), { cw: 4, ch: 3, long: 2, glint: .15 }));
const vRings = (h) => paTile('vrin' + h, 12, 16, (c) => { const Q = Q6(h); c.R(0, 0, 12, 16, Q[3]); for (let y = 0; y < 16; y += 4) for (let x = 0; x < 12; x++) { c.P(x, y, Q[1]); c.P(x, y + 1, Q[5]); c.P(x, y + 2, Q[4]); } });
export const TILE = { fur: vFur, shag: vShag, scale: vScale, fine: vFine, feather: vFeather, stone: vStone, bone: vBone, hide: vHide, skin: vSkin, wood: vWood,
  leather: vLeather, metal: vMetal, cloth: vCloth, chitin: vChitin, shell: vShell, slime: vSlime, ember: vEmber, ghost: vGhost, leaf: vLeaf, moss: vMoss, rings: vRings };
// dress(r, [[hex, tileKind], ...]): every part still in one of those flat colours wears that colour's tile
export function dress(r, pairs) {
  if (!PXART) return;
  const map = {}; for (const [hex, k] of pairs) if (typeof hex === 'string' && TILE[k] && !map[hex.toLowerCase()]) map[hex.toLowerCase()] = TILE[k](hex.toLowerCase());
  skin(r.root, map, 110);
}

// ------------------------------------------------------------------ finishes: trims, rivets, seams
const torusGeo = new Map();
export function band(par, R, tube, color, x = 0, y = 0, z = 0, rx = PI / 2, opts) {
  const k = R.toFixed(3) + ',' + tube.toFixed(3);
  if (!torusGeo.has(k)) torusGeo.set(k, new THREE.TorusGeometry(R, tube, 4, 14));
  const m = new THREE.Mesh(torusGeo.get(k), mat(color)); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = !(opts && opts.noShadow); par.add(m); return m;
}
export function rivets(par, n, R, y, z, color, size = .022, arc = TAU, a0 = 0, axis = 'y') {
  for (let i = 0; i < n; i++) { const a = a0 + (arc >= TAU ? i / n : i / Math.max(1, n - 1)) * arc; if (axis === 'y') ball(par, size, color, Math.sin(a) * R, y, z + Math.cos(a) * R, 0, NS); else ball(par, size, color, Math.sin(a) * R, y + Math.cos(a) * R, z, 0, NS); }
}
export function seam(par, len, color, x, y, z, rx = 0, ry = 0, rz = 0, w = .014) { const m = box(par, w, w, len, color, x, y, z, NS); m.rotation.set(rx, ry, rz); return m; }
// a rounded mass: a ball stretched to (rx, ry, rz)
export function blob(par, rx, ry, rz, color, x = 0, y = 0, z = 0, det = 1, opts) { const m = ball(par, 1, color, x, y, z, det, opts); m.scale.set(rx, ry, rz); return m; }
// a capsule along the segment a -> b
export function caps(par, a, b, r1, r2, color, sides = 7) { seg(par, a, b, r1, r2, color, sides); ball(par, r1, color, a[0], a[1], a[2], 0, NS); ball(par, r2, color, b[0], b[1], b[2], 0, NS); }
export const sized = (r, S) => { r.s = { scale: S }; r.root.scale.setScalar(S); return r; };

// ------------------------------------------------------------------ bake: merge static parts per joint (phones)
// For every node, its direct mesh children that have no children of their own, share a material, are not eyes, glows, night bits
// or fx, and are opaque, become one mesh. Saves most draw calls (the outline pass doubles each one).
export function bakeRig(r) {
  const keep = new Set([...(r.dayEyes || []), ...(r.nightBits || []), ...(r.motes || []), ...(r.glints || []), ...(r.noBake || [])]);
  const nodes = []; r.root.traverse((o) => { if (o.children.length) nodes.push(o); });
  for (const n of nodes) {
    const groups = new Map();
    for (const m of n.children) {
      if (!m.isMesh || m.children.length || keep.has(m) || m.userData.fx || m.userData.outline || m.material?.transparent || m.material?.isMeshBasicMaterial || !m.geometry) continue;
      const k = m.material.uuid + (m.castShadow ? 's' : 'n'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const pos = [], nor = [], uv = [];
      for (const m of list) {
        m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
        const M = m.matrix, NM = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); nor.push(v.x, v.y, v.z); if (U) uv.push(U.getX(i) * (m.material.map?.repeat ? 1 : 1), U.getY(i)); else uv.push(0, 0); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeBoundingSphere();
      const one = new THREE.Mesh(geo, list[0].material); one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow;
      for (const m of list) n.remove(m);
      n.add(one);
    }
  }
  return r;
}
// the last steps of every maker: tiles, bake, outlines, size
export function done(r, S, pairs) { dress(r, pairs); bakeRig(r); finish(r); return sized(r, S); }

// ================================================================== BEAST: four-legged mammals
// o: {s, len, w, h, c coat, d back, l belly, x hooves/paws, head ('canid'|'feline'|'boar'|'bovine'|'caprine'|'ursine'|'rodent'|
//    'mustelid'|'equine'|'hyena'), horns ('curl'|'spike'|'branch'|'bull'|'single'|'lyre'|'crown'), hornC, hornS, tusks, mane, hump,
//    quills, plates (armour bands), spots, stripes, mask, beard, tail ('brush'|'tuft'|'stub'|'rat'|'whip'|'club'|'fan'|'bushy'),
//    ears, hoof, claw, deep (chest), gait {walk, run, amp, knee}, eye, glow, lead {horns, armor, scar, mane, marks, crest}}
function beastHead(r, par, o, k) {
  const c = o.c, d = o.d, l = o.l, kind = o.head, R = o.headR ?? .17;
  const neck = pivot(par, 0, o.neckY ?? o.w * .42, o.neckZ ?? o.len * .5); r.neck = r.neck || neck;
  const head = pivot(neck, k * o.w * .5, 0, 0); if (k) head.rotation.y = k * .3;
  const H = pivot(head, 0, 0, 0); H.scale.setScalar(o.headS ?? 1);
  caps(neck, [0, -.04, -.12], [0, .02, .06], o.w * .34, R * .82, c);
  let jaw = null; const teeth = (jw, n, len, z0, sp) => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) cone(jw, .012, len, '#f4efe2', s * sp, .025, z0 - i * .045, 3, NS); };
  const ears = (xs, y, z, rr, hh, tilt, round) => { r.ears = r.ears || []; for (const x of xs) { const e = pivot(H, x, y, z); if (round) blob(e, rr, rr, rr * .45, d, 0, rr * .6, 0); else { const m = cone(e, rr, hh, d, 0, hh * .45, 0, 4); m.rotation.z = -Math.sign(x) * tilt; ball(e, rr * .5, shade(l, .05), 0, hh * .3, rr * .25, 0, NS).scale.set(.7, 1.6, .3); } r.ears.push(e); } };
  if (kind === 'canid' || kind === 'hyena') {
    blob(H, R, R * .92, R * 1.05, c, 0, .02, 0);
    caps(H, [0, -.02, .08], [0, -.04, .26 * (o.snout ?? 1)], R * .55, R * .38, c); ball(H, R * .3, '#1a1418', 0, -.02, .28 * (o.snout ?? 1) + R * .25, 0, NS);
    jaw = pivot(H, 0, -.08, .07); caps(jaw, [0, 0, 0], [0, -.01, .17 * (o.snout ?? 1)], R * .3, R * .2, l); teeth(jaw, 2, .045, .17 * (o.snout ?? 1), .035);
    ears([-.09, .09], .12, -.04, kind === 'hyena' ? .075 : .055, kind === 'hyena' ? .14 : .17, .25, kind === 'hyena');
    eyes(r, H, [-.075, .075], .06, R * .85, .045, .032, o.eye || '#e3b540', o.glow || '#ffe65a', -.15);
  } else if (kind === 'feline') {
    blob(H, R * 1.05, R, R, c, 0, .02, 0); blob(H, R * .55, R * .42, R * .45, l, 0, -.04, R * .75); ball(H, R * .16, '#d87a8a', 0, 0, R * 1.18, 0, NS);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) box(H, .14, .006, .006, '#f4efe2', s * .1, -.03 - i * .02, R * 1.05, NS).rotation.y = s * .2;
    jaw = pivot(H, 0, -.09, .06); blob(jaw, R * .38, R * .2, R * .4, l, 0, -.01, .08); teeth(jaw, 1, .06, .14, .04);
    ears([-.1, .1], .13, -.02, .06, .1, .1, true);
    eyes(r, H, [-.07, .07], .05, R * .92, .05, .035, o.eye || '#e8c040', o.glow || '#ffe060', -.1, 'slit');
  } else if (kind === 'boar') {
    blob(H, R * 1.15, R * 1.05, R * 1.25, c, 0, 0, 0);
    const sn = tcyl(H, R * .5, R * .62, .24, d, 0, -.04, R * 1.25, 9); sn.rotation.x = PI / 2; const disc = tcyl(H, R * .5, R * .5, .04, '#c87a7a', 0, -.04, R * 1.25 + .13, 9); disc.rotation.x = PI / 2;
    for (const s of [-1, 1]) ball(disc, .025, '#3a1a1a', s * .06, .03, 0, 0, NS);
    jaw = pivot(H, 0, -.12, .08); blob(jaw, R * .55, R * .22, R * .7, l, 0, 0, .08);
    const tk = o.tusks ?? 1; for (const s of [-1, 1]) { const t = pivot(jaw, s * .09, .02, .17); seg(t, [0, 0, 0], [s * .04, .1 * tk, .06 * tk], .03 * Math.sqrt(tk), .008, o.tuskC || '#efe6cc', 5); seg(t, [s * .04, .1 * tk, .06 * tk], [s * .02, .17 * tk, -.01], .012, .004, o.tuskC || '#efe6cc', 4); }
    ears([-.12, .12], .14, -.08, .06, .12, .5);
    eyes(r, H, [-.1, .1], .07, R * .95, .035, .03, o.eye || '#c83020', o.glow || '#ff4a2a', -.2);
  } else if (kind === 'bovine' || kind === 'caprine' || kind === 'equine') {
    const cap = kind === 'caprine', eq = kind === 'equine';
    blob(H, R * (cap ? .9 : 1.1), R * (cap ? .95 : 1.05), R * 1.05, c, 0, .03, 0);
    caps(H, [0, 0, .05], [0, -.07, eq ? .38 : cap ? .26 : .22], R * (cap ? .5 : .66), R * (cap ? .38 : .55), cap || eq ? c : l);
    if (!cap) { for (const s of [-1, 1]) ball(H, .03, '#2a1414', s * .05, -.07, (eq ? .38 : .22) + R * .5, 0, NS); }
    jaw = pivot(H, 0, -.11, .06); blob(jaw, R * .45, R * .16, R * (eq ? 1.4 : .9), l, 0, 0, eq ? .2 : .1);
    if (o.beard || cap) { const bd = pivot(jaw, 0, -.04, .15); cone(bd, .05, .18, o.beardC || d, 0, -.08, 0, 4).rotation.x = PI; }
    if (eq) { r.ears = []; for (const s of [-1, 1]) { const e = pivot(H, s * .07, .16, -.05); cone(e, .04, .13, c, 0, .06, 0, 4); r.ears.push(e); } }
    else ears([-.15, .15], .06, -.03, .05, .14, 1.25);
    eyes(r, H, [-.11, .11], .07, R * .7, .04, .035, o.eye || '#2a1a10', o.glow || '#ff8a2a', 0, cap ? 'bar' : 'round');
  } else if (kind === 'ursine') {
    blob(H, R * 1.2, R * 1.1, R * 1.1, c, 0, .02, 0); caps(H, [0, -.02, .08], [0, -.05, .22], R * .58, R * .45, l); ball(H, R * .28, '#1a1418', 0, -.03, .22 + R * .4, 0, NS);
    jaw = pivot(H, 0, -.1, .08); blob(jaw, R * .45, R * .18, R * .6, l, 0, 0, .08); teeth(jaw, 1, .05, .15, .05);
    ears([-.14, .14], .15, -.03, .06, 0, 0, true);
    eyes(r, H, [-.08, .08], .07, R * 1.02, .035, .03, o.eye || '#2a1a10', o.glow || '#ffb03a');
  } else if (kind === 'rodent' || kind === 'mustelid') {
    const mu = kind === 'mustelid';
    blob(H, R * (mu ? 1.1 : .95), R * (mu ? .8 : .9), R * 1.1, c, 0, 0, 0); caps(H, [0, -.02, .05], [0, -.05, mu ? .2 : .24], R * .5, R * .22, c); ball(H, R * .18, '#d87a8a', 0, -.05, (mu ? .2 : .24) + R * .2, 0, NS);
    if (o.mask) { blob(H, R * .9, R * .3, R * .6, o.mask, 0, .04, R * .5); }
    jaw = pivot(H, 0, -.08, .06); blob(jaw, R * .3, R * .12, R * .5, l, 0, 0, .06);
    if (!mu) for (const s of [-1, 1]) box(H, .025, .05, .012, '#f4ead0', s * .014, -.09, .23 + R * .2, NS);
    ears([-.1, .1], .1, -.04, mu ? .05 : .085, 0, 0, true);
    eyes(r, H, [-.08, .08], .04, R * .95, .04, .035, o.eye || '#1a1418', o.glow || '#ff4a2a', 0, 'bead');
  }
  // horns
  const hc = o.hornC || '#e6d6aa', hs = (o.hornS ?? 1) * (o.leader ? (o.lead?.horns ?? 1.3) : 1), hn = o.horns;
  if (hn === 'curl') for (const s of [-1, 1]) { let p = [s * .08, .1, -.02]; for (let i = 0; i < 6; i++) { const a = i * .9, q = [s * (.12 + Math.sin(a) * .1 * hs), .1 + Math.cos(a) * .1 * hs, -.04 - i * .02 * hs]; seg(H, p, q, (.05 - i * .006) * hs, (.045 - i * .006) * hs, hc, 6); p = q; } }
  else if (hn === 'spike') for (const s of [-1, 1]) seg(H, [s * .06, .12, -.04], [s * .1 * hs, .32 * hs, -.18 * hs], .035 * hs, .008, hc, 5);
  else if (hn === 'bull') for (const s of [-1, 1]) { seg(H, [s * .1, .08, -.02], [s * .25 * hs, .12 * hs, 0], .045 * hs, .035 * hs, hc, 6); seg(H, [s * .25 * hs, .12 * hs, 0], [s * .28 * hs, .28 * hs, .05], .035 * hs, .008, hc, 5); }
  else if (hn === 'lyre') for (const s of [-1, 1]) { seg(H, [s * .05, .12, -.04], [s * .12 * hs, .32 * hs, -.1], .03 * hs, .02 * hs, hc, 5); seg(H, [s * .12 * hs, .32 * hs, -.1], [s * .06 * hs, .48 * hs, -.05], .02 * hs, .006, hc, 4); }
  else if (hn === 'single') seg(H, [0, .14, .06], [0, .42 * hs, .22 * hs], .045 * hs, .006, hc, 6);
  else if (hn === 'branch') for (const s of [-1, 1]) { const a = [s * .06, .13, -.03], b = [s * .2 * hs, .38 * hs, -.1]; seg(H, a, b, .025, .018, hc, 5); seg(H, b, [s * .32 * hs, .55 * hs, -.05], .018, .006, hc, 4); seg(H, [s * .14 * hs, .28 * hs, -.07], [s * .1 * hs, .45 * hs, .08], .014, .005, hc, 4); seg(H, b, [s * .14 * hs, .58 * hs, -.2], .016, .005, hc, 4); }
  else if (hn === 'crown') for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.2; seg(H, [Math.sin(a) * .1, .12, -.02], [Math.sin(a) * .18 * hs, (.3 - Math.abs(a) * .05) * hs, -.12], .025 * hs, .006, hc, 4); }
  return { head, H, jaw };
}
export function mkBeast(o) {
  o = Object.assign({ s: 1, len: 1, w: .5, h: .6, c: '#7a6a55', head: 'canid' }, o);
  o.d ??= shade(o.c, -.13); o.l ??= shade(o.c, .16); o.x ??= '#2a2420';
  const r = rigBase(o.h), { body } = r, { c, d, l, len, w } = o, ld = o.leader ? (o.lead || {}) : null;
  blob(body, w * .6, w * .6 * (o.deep ?? 1), len * .36, c, 0, .05, len * .2);
  blob(body, w * .56, w * .54, len * .34, c, 0, .02, -len * .22);
  blob(body, w * .44, w * .26, len * .46, l, 0, -w * .3, 0);
  blob(body, w * .38, w * .16, len * .5, d, 0, w * .44, -len * .02);
  if (o.hump) blob(body, w * .46, w * .42 * o.hump, len * .22, c, 0, w * .5, len * .15);
  if (o.mane) { blob(body, w * .62, w * .62, len * .22, o.mane, 0, w * .18, len * .36); for (let i = 0; i < 6; i++) cone(body, w * .1, w * .45, o.mane, 0, w * .55, len * (.35 - i * .07), 4).rotation.x = -.9; }
  if (o.quills) for (let i = 0; i < o.quills; i++) { const a = (i % 5 - 2) * .35, z = len * (.2 - Math.floor(i / 5) * .14); const q = cone(body, w * .05, w * .7, i % 2 ? o.quillC || '#efe6cc' : shade(o.quillC || '#efe6cc', -.25), Math.sin(a) * w * .45, w * .45 + Math.cos(a) * w * .1, z, 4); q.rotation.set(-1.15, 0, -a * 1.2); }
  if (o.plates) for (let i = 0; i < 6; i++) { const b = band(body, w * .52, w * .05, o.plates, 0, .04, len * (.32 - i * .12), 0); b.scale.set(1, 1.15, 1); }
  if (o.spots) for (let i = 0; i < 10; i++) { const a = i * 2.39, s = i % 2 ? 1 : -1; blob(body, w * .09, w * .07, w * .1, o.spots, s * w * .52 * Math.cos(a * .2), w * (.15 + (i % 3) * .12), len * (.3 - i * .06), 0, NS); }
  if (o.stripes) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const b = box(body, .02, w * .55, w * .09, o.stripes, s * w * .5, w * .15, len * (.3 - i * .12), NS); b.rotation.z = s * .25; }
  const n = o.heads || 1, hs = []; for (let k = 0; k < n; k++) hs.push(beastHead(r, body, o, n > 1 ? (k ? 1 : -1) : 0));
  r.head = hs[0].head; r.jaw = hs[0].jaw; r.heads = hs; r.headX0 = o.headX0 || 0;
  const reach = o.h - .02, L1 = o.l1 ?? reach * .48, R1 = o.legR ?? w * .2, R2 = R1 * .62, fx = w * .36, hx = w * .38, fz = len * .32, hz = -len * .34;
  const lo = (front) => ({ l1: L1, r1: front ? R1 : R1 * 1.2, r2: R2, c1: c, c2: o.legC || d, cf: o.hoof ? o.x : o.legC || d, joint: true, claw: o.claw ? (o.clawC || '#efe6cc') : null, cleft: o.hoof ? '#0c0806' : null, fh: o.hoof ? .06 : .045 });
  r.legs = [leg(body, -fx, -.02, fz, reach, lo(1)), leg(body, fx, -.02, fz, reach, lo(1)), leg(body, -hx, -.02, hz, reach, lo(0)), leg(body, hx, -.02, hz, reach, lo(0))];
  const tail = pivot(body, 0, w * .25, -len * .5); r.tail = tail; r.tailX0 = o.tailX0 ?? -.6; r.tailSeg = [];
  const tk = o.tail || 'brush';
  if (tk === 'brush' || tk === 'bushy') { blob(tail, w * (tk === 'bushy' ? .3 : .2), w * (tk === 'bushy' ? .3 : .2), w * .5, c, 0, 0, -.22); blob(tail, w * .16, w * .16, w * .3, o.tailTip || d, 0, .01, -.45); }
  else if (tk === 'tuft') { seg(tail, [0, 0, 0], [0, -.05, -.5 * len], .03, .02, c, 5); blob(tail, .07, .07, .11, o.mane || d, 0, -.05, -.52 * len); }
  else if (tk === 'stub') ball(tail, .07, d, 0, 0, -.05, 0);
  else if (tk === 'rat' || tk === 'whip') { let par = tail; for (let i = 0; i < 5; i++) { const p = pivot(par, 0, 0, i ? -.16 * len : 0); seg(p, [0, 0, 0], [0, -.02, -.17 * len], .032 - i * .005, .026 - i * .005, tk === 'rat' ? '#c89a8a' : d, 4); r.tailSeg.push(p); par = p; } }
  else if (tk === 'club') { seg(tail, [0, 0, 0], [0, -.05, -.45 * len], w * .15, w * .1, c, 6); blob(tail, w * .22, w * .18, w * .22, d, 0, -.05, -.5 * len); for (let i = 0; i < 4; i++) cone(tail, .03, .1, '#efe6cc', Math.sin(i * 1.6) * w * .2, -.05 + Math.cos(i * 1.6) * w * .16, -.5 * len, 3).rotation.z = i * 1.6; }
  else if (tk === 'fan') for (let i = 0; i < 5; i++) { const q = cone(tail, w * .05, w * .6, i % 2 ? '#efe6cc' : d, (i - 2) * w * .1, .05, -.1, 4); q.rotation.set(-1.2, 0, (i - 2) * .35); }
  r.tailKind = tk;
  // the leader's own additions: battle scars, heavier horns/tusks (in the head), a bronze-riveted harness, a wilder mane, war marks
  if (ld) {
    if (ld.scar !== false) { seam(r.head, .22, '#e8a0a0', .07, .08, .12, .3, 0, .9, .02); seam(body, w * .7, '#d88a8a', w * .4, w * .3, len * .2, 0, 0, 1.1, .022); }
    if (ld.armor) { const sad = pivot(body, 0, w * .48, 0); blob(sad, w * .55, w * .14, len * .3, ld.armor, 0, 0, 0); band(sad, w * .5, .02, shade(ld.armor, .25), 0, 0, len * .26, 0); band(sad, w * .5, .02, shade(ld.armor, .25), 0, 0, -len * .26, 0); rivets(sad, 7, w * .48, .02, 0, shade(ld.armor, .35), .024, 2.6, -1.3); }
    if (ld.mane) for (let i = 0; i < 7; i++) cone(body, w * .08, w * .55, ld.mane, 0, w * .6, len * (.38 - i * .1), 4).rotation.x = -.7;
    if (ld.marks) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) seam(body, w * .5, ld.marks, s * w * .55, w * .1, len * (.25 - i * .12), 0, 0, s * .5, .03);
    if (ld.crest) for (let i = 0; i < 4; i++) cone(r.head, .03, .2, ld.crest, 0, .2, -.04 - i * .05, 3).rotation.x = -.9 - i * .15;
  }
  r.gaitO = o.gait || { walk: 8, run: 12, amp: .5, knee: .85 }; r.kind = 'beast'; r.o = o;
  glint(r, r.head, 0, .05, .35, .6);
  nightKit(r, o.glow || '#ffcf3a', w * 1.2, body, .5);
  const ft = o.tile || 'fur';
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.22) : 1), [[c, ft], [d, ft], [l, o.tileL || ft], [o.mane, 'shag'], [o.legC, ft], [o.hornC || '#e6d6aa', 'rings'], [o.tuskC || '#efe6cc', 'bone'], [o.quillC, 'rings'], [o.plates, 'shell'], [ld?.armor, 'metal'], [ld?.mane, 'shag']].concat(o.dress || []));
}
const beastWind = (r, wu, pure) => {
  const n = pure ? 0 : Math.sin(r.t * 47) * .03 * wu, o = r.o;
  if (o.charge) return { bY: -.05, bX: .16, bZ: n, hX: .5, hY: 0, jaw: 0, tX: 1.1, tY: pure ? 0 : Math.sin(r.t * 30) * .3, lh: [-.25, .35 + Math.sin(r.t * 17) * .4, .3, .3], lk: [.1, .5, .2, .2], ear: 0 };
  if (o.rear) return { bY: .15, bX: -.55, bZ: n, hX: -.2, jaw: .5, tX: .4, lh: [-1.3, -1.1, .4, .4], lk: [1, 1, .3, .3], ear: -.5 };
  return { bY: -.12, bX: .18, bZ: n, hX: .1, hY: 0, jaw: .5 + n * 3, ear: -.8, tX: .5, tY: 0, lh: [-.7, -.7, -.25, -.25], lk: [.9, .9, .9, .9] };
};
const beastAtk = (r, at, W) => {
  const c1 = ease(at / .3), c2 = ease((at - .45) / .4), o = r.o;
  if (o.charge || o.horns === 'bull' || o.horns === 'curl') { let P = toward(W, { bX: .2, hX: .7, bY: .05, lh: [-.9, -.9, .7, .7], lk: [.3, .3, .2, .2] }, c1); return toward(P, { hX: -.5, bX: -.15, lh: [0, 0, 0, 0], lk: [0, 0, 0, 0] }, c2); }
  if (o.rear) { let P = toward(W, { bY: -.05, bX: .35, hX: .4, jaw: .8, lh: [.4, .5, -.2, -.2], lk: [.2, .2, .4, .4] }, c1); return toward(P, { bY: 0, bX: 0, hX: 0, jaw: .1 }, c2); }
  let P = toward(W, { bY: .25, bX: -.3, hX: -.25, jaw: .8, tX: .8, lh: [-1.3, -1.2, 1, 1], lk: [.25, .3, .15, .15] }, c1);
  return toward(P, { bY: 0, bX: .12, hX: .25, jaw: 0, tX: .4, lh: [-.3, -.4, .3, .3], lk: [.2, .2, .4, .4] }, c2);
};
export function animBeast(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = quadBase(r, dt, st, r.gaitO); P.tX += -.1 * r.gw;
  const F = st.feat || st.mab, k = st.featK ?? 0, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  if (F === 'breath' || F === 'gaze' || F === 'howl' || F === 'roar') Object.assign(P, { hX: go ? -.45 : -.2 * k, bX: go ? -.1 : -.12 * k, jaw: go ? .95 : .3, bY: -.03 });
  if (F === 'slam' || F === 'stomp') { P.bX = go ? .15 : -.55 * k; P.bY = go ? -.08 : .2 * k; P.lh[0] = P.lh[1] = go ? -.3 : -1.2 * k; P.lk[0] = P.lk[1] = go ? .2 : 1.1 * k; P.hX = go ? .5 : -.3; P.jaw = .6; }
  if (F === 'curl') { P.bY = -.2; P.hX = .9; P.bX = .3; P.lk = [1.2, 1.2, 1.2, 1.2]; }
  if (st.lurk) { P.bY = -.18; P.hX = .35; P.lk = [.9, .9, .9, .9]; P.lh = [-.6, -.6, -.4, -.4]; }
  layer(r, P, ph, beastWind, beastAtk); hurt(r, P, st); applyQuad(r, P);
  for (const h of r.heads.slice(1)) { h.head.rotation.x = r.head.rotation.x + Math.sin(r.t * 2.3) * .08; h.head.rotation.y = .3 - P.hY * .5; if (h.jaw) h.jaw.rotation.x = r.jaw ? r.jaw.rotation.x * .8 : 0; }
  if (r.tailSeg.length) r.tailSeg.forEach((sg, i) => { sg.rotation.y = Math.sin(r.t * 2.5 - i * .8) * (.25 + r.gw * .2); });
  tick(r, dt, ph);
}

// ================================================================== SAURIAN: sprawled lizards, crocodiles, frogs, tortoises
// o: {s, len, w, h (hip height, low), c, d, l, head ('lizard'|'croc'|'frog'|'turtle'|'frill'|'monitor'|'horned'), shell (dome colour),
//    flippers, spines, sail, tailN, tailL, eye, glow, toes}
export function mkSaurian(o) {
  o = Object.assign({ s: 1, len: 1, w: .45, h: .32, c: '#5a7a3a', head: 'lizard', tailN: 5, tailL: 1 }, o);
  o.d ??= shade(o.c, -.14); o.l ??= shade(o.c, .2);
  const r = rigBase(o.h), { body } = r, { c, d, l, len, w } = o, frog = o.head === 'frog', ld = o.leader ? (o.lead || {}) : null;
  if (o.shell) {
    const sh = blob(body, w * 1.05, w * .62, len * .55, o.shell, 0, w * .22, 0); band(body, w * 1.02, w * .06, shade(o.shell, -.2), 0, w * .02, 0, PI / 2).scale.set(1, len * .55 / w / 1.02, 1);
    for (let i = 0; i < 5; i++) blob(body, w * .26, w * .1, w * .26, shade(o.shell, .12), (i % 2 ? 1 : -1) * w * .3 * (i ? 1 : 0), w * .78, len * (.25 - i * .12), 0, NS);
    blob(body, w * .9, w * .2, len * .5, l, 0, -w * .12, 0); r.shell = sh;
  } else {
    blob(body, w * (frog ? .75 : .62), w * (frog ? .6 : .48), len * (frog ? .42 : .5), c, 0, frog ? .06 : 0, 0);
    blob(body, w * .52, w * .2, len * .46, l, 0, -w * .26, .02);
    blob(body, w * .35, w * .14, len * .52, d, 0, w * .38, 0);
  }
  if (o.spines) for (let i = 0; i < o.spines; i++) cone(body, w * .07, w * (.35 - Math.abs(i - o.spines / 2) * .03), o.spineC || d, 0, w * .48, len * (.4 - i * .8 / o.spines), 4).rotation.x = -.35;
  if (o.sail) for (let i = 0; i < 6; i++) { seg(body, [0, w * .4, len * (.3 - i * .12)], [0, w * (1.1 - Math.abs(i - 2.5) * .12), len * (.25 - i * .12)], .015, .008, '#efe6cc', 3); }
  if (o.sail) { const m = box(body, .012, w * .55, len * .65, o.sail, 0, w * .72, -len * .05); r.sail = m; }
  // head
  const neck = pivot(body, 0, frog ? .05 : 0, len * (frog ? .35 : .48)); r.neck = neck;
  const head = pivot(neck, 0, 0, 0), H = pivot(head, 0, 0, 0); r.head = head; let jaw = null;
  const hk = o.head, R = o.headR ?? w * .42;
  if (hk === 'croc') { blob(H, R * .8, R * .55, R * 1.4, c, 0, 0, R * .9); jaw = pivot(H, 0, -R * .3, 0); blob(jaw, R * .7, R * .2, R * 1.4, l, 0, 0, R * .95); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) cone(H, .012, .05, '#f4efe2', s * R * .55, -R * .3, R * (.3 + i * .32), 3, NS).rotation.x = PI; eyes(r, H, [-R * .4, R * .4], R * .5, R * .2, .04, .03, o.eye || '#e8d040', o.glow || '#c8ff60', 0, 'slit'); }
  else if (hk === 'frog') { blob(H, R * 1.25, R * .65, R * .95, c, 0, R * .2, R * .4); jaw = pivot(H, 0, -R * .05, -R * .1); blob(jaw, R * 1.15, R * .3, R * .9, l, 0, -R * .15, R * .5); for (const s of [-1, 1]) { blob(H, R * .32, R * .32, R * .32, c, s * R * .75, R * .7, R * .3); } eyes(r, H, [-R * .75, R * .75], R * .78, R * .55, .06, .05, o.eye || '#e8c040', o.glow || '#c8ff60', 0, 'bar'); }
  else if (hk === 'turtle') { caps(H, [0, 0, 0], [0, .02, R * .8], R * .45, R * .55, c); blob(H, R * .62, R * .5, R * .7, c, 0, .02, R * 1.05); cone(H, R * .25, R * .3, '#3a3020', 0, -.02, R * 1.6, 4).rotation.x = PI / 2 + .4; jaw = pivot(H, 0, -R * .2, R * .9); blob(jaw, R * .45, R * .12, R * .45, l, 0, 0, R * .25); eyes(r, H, [-R * .4, R * .4], R * .15, R * 1.35, .04, .035, o.eye || '#1a1418', o.glow || '#9ff0ff', 0, 'bead'); }
  else { // lizard / monitor / frill / horned
    blob(H, R * .7, R * .55, R * 1.1, c, 0, 0, R * .7); jaw = pivot(H, 0, -R * .25, R * .2); blob(jaw, R * .55, R * .18, R * .9, l, 0, 0, R * .6);
    if (hk === 'monitor') { const tg = pivot(jaw, 0, .02, R * 1.4); seg(tg, [0, 0, 0], [0, 0, R * .5], .015, .01, '#c83050', 3); r.tongue = tg; }
    if (hk === 'frill') { r.frill = pivot(H, 0, R * .1, R * .1); for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 3; const f = cone(r.frill, R * .2, R * 1.3, i % 2 ? (o.frillC || '#e85a2a') : shade(o.frillC || '#e85a2a', -.15), Math.sin(a) * R * .7, Math.cos(a) * R * .55, -R * .2, 3); f.rotation.set(-Math.cos(a) * 1.35 - .2, 0, -Math.sin(a) * 1.35); } }
    if (hk === 'horned') for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.4; cone(H, R * .1, R * .55, '#efe6cc', Math.sin(a) * R * .5, R * .3, -R * .2, 4).rotation.set(-1.3, 0, -a * .6); }
    eyes(r, H, [-R * .45, R * .45], R * .3, R * .9, .035, .03, o.eye || '#e8c040', o.glow || '#ffb03a', -.2, 'slit');
  }
  r.jaw = jaw; r.headX0 = 0;
  // legs: sprawled (hips turned out), short; a frog's hind legs long and folded
  const reach = o.h - .01, R1 = o.legR ?? w * .17, fx = w * .55, fz = len * .3, hz = -len * .3;
  const lo = (front) => ({ l1: reach * (front ? .55 : frog ? .7 : .55), r1: front ? R1 : R1 * (frog ? 1.5 : 1.15), r2: R1 * .7, c1: c, c2: d, cf: o.flippers ? c : d, joint: true, claw: o.claw ? '#efe6cc' : null, fw: o.flippers ? .3 : null, fl: o.flippers ? .38 : null, fh: o.flippers ? .03 : .04 });
  r.legs = [leg(body, -fx, -.02, fz, reach, lo(1)), leg(body, fx, -.02, fz, reach, lo(1)), leg(body, -fx * (frog ? 1.1 : 1), -.02, hz, reach, lo(0)), leg(body, fx * (frog ? 1.1 : 1), -.02, hz, reach, lo(0))];
  // tail: a chain that swings
  r.tailSeg = []; r.tail = null;
  if (!frog && o.tailN) { let par = pivot(body, 0, 0, -len * .48); r.tail = par; r.tailX0 = .05; for (let i = 0; i < o.tailN; i++) { const p = pivot(par, 0, 0, i ? -len * .2 * o.tailL : 0), rr = w * .3 * (1 - i / o.tailN * .8); blob(p, rr, rr * .8, len * .14 * o.tailL, i % 2 ? c : d, 0, 0, -len * .1 * o.tailL); if (o.spines && i < 3) cone(p, rr * .3, rr * .9, o.spineC || d, 0, rr * .8, -len * .1, 3).rotation.x = -.4; r.tailSeg.push(p); par = p; } if (o.tailClub) blob(par, w * .3, w * .25, w * .3, o.tailClub, 0, 0, -len * .3 * o.tailL); }
  if (ld) { // a leader: a crown of horn knobs, a scarred jaw, bronze bands or brighter war colours down the back
    for (let i = 0; i < 4; i++) cone(r.head, w * .06, w * .28, ld.crest || '#efe6cc', (i - 1.5) * w * .14, w * .32, 0, 4).rotation.x = -.5;
    if (ld.armor) { band(body, w * .7, .03, ld.armor, 0, w * .1, len * .15, PI / 2); band(body, w * .68, .03, ld.armor, 0, w * .08, -len * .15, PI / 2); rivets(body, 8, w * .65, w * .35, 0, shade(ld.armor, .3), .025, 2.4, -1.2, 'z'); }
    if (ld.marks) for (let i = 0; i < 5; i++) blob(body, w * .1, w * .05, w * .14, ld.marks, (i % 2 ? 1 : -1) * w * .2, w * .5, len * (.3 - i * .14), 0, NS);
    seam(r.head, .16, '#e8a0a0', w * .2, w * .25, w * .4, 0, .3, .9, .02);
  }
  r.gaitO = o.gait || { walk: frog ? 6 : 10, run: frog ? 9 : 15, amp: frog ? .3 : .55, knee: .7 }; r.kind = 'saurian'; r.o = o;
  glint(r, r.head, 0, .1, .4, .55);
  nightKit(r, o.glow || '#c8ff60', w * 1.6, body, .3);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.22) : 1), [[c, o.tile || 'scale'], [d, o.tile || 'scale'], [l, 'fine'], [o.shell, 'shell'], [o.spineC, 'rings'], [o.sail, 'skin'], [ld?.armor, 'metal']].concat(o.dress || []));
}
export function animSaurian(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); const o = r.o, frog = o.head === 'frog';
  const P = quadBase(r, dt, st, r.gaitO);
  const F = st.feat || st.mab, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  if (frog) { const hopK = Math.max(0, Math.sin(r.phase * .5)) * r.gw; P.bY += hopK * .25; P.bX -= hopK * .3; P.lh[2] = P.lh[3] = -hopK * 1.2; }
  if (F === 'breath' || F === 'spit' || F === 'tongue') { P.hX = go ? -.1 : -.35; P.jaw = go ? .9 : .4; }
  if (F === 'shell' || st.lurk) { P.bY = -.15; P.hX = .3; if (o.shell) { r.head.scale.setScalar(.6); } }
  else if (o.shell) r.head.scale.setScalar(1);
  if (ph.wu >= 0) { P.hX = -.35 * ph.wu; P.jaw = .7 * ph.wu; P.bY -= .05 * ph.wu; }
  if (ph.at >= 0) { const c1 = ease(ph.at / .3), c2 = ease((ph.at - .5) / .5); P.hX = lerp(-.35, .3, c1) * (1 - c2); P.jaw = lerp(.8, 0, c1); P.bX = .12 * c1 * (1 - c2); }
  hurt(r, P, st); applyQuad(r, P);
  for (let i = 0; i < 4; i++) r.legs[i].hip.rotation.z = (i % 2 ? -1 : 1) * (frog && i > 1 ? .9 : .6);
  if (r.tailSeg.length) r.tailSeg.forEach((sg, i) => { sg.rotation.y = Math.sin(r.phase * .5 - i * .7) * (.18 + r.gw * .25) + (ph.at >= 0 && o.tailClub ? Math.sin(ph.at * PI) * .6 : 0); });
  if (r.frill) { const f = ph.wu >= 0 || F ? 1 : .35; r.frill.scale.setScalar(lerp(r.frill.scale.x || .35, f, damp(dt, .02))); }
  if (r.tongue) r.tongue.scale.z = ph.at >= 0 ? 1 + Math.sin(ph.at * PI) * 3 : .6 + Math.max(0, Math.sin(r.t * 3)) * .6;
  tick(r, dt, ph);
}

// ================================================================== BIRD: fliers and long-legged ground birds
// o: {s, c, l belly, wc wings, beak ('hook'|'spear'|'short'|'pouch'|'saw'), beakC, span, neck (length), legs ('short'|'long'),
//    legC, crest, tail ('fan'|'long'|'forked'), ground (a walker, no hover), wattle, eye, glow}
export function mkBird(o) {
  o = Object.assign({ s: 1, c: '#4a3a3a', beak: 'hook', span: 1, neck: .3, legs: 'short', tail: 'fan' }, o);
  const r = rigBase(o.legs === 'long' ? .9 : .32), { body } = r, c = o.c, l = o.l || shade(c, .2), wc = o.wc || c, ld = o.leader ? (o.lead || {}) : null;
  const core = pivot(body, 0, 0, 0); r.core = core;
  blob(core, .27, .25, .36, c, 0, 0, 0); blob(core, .21, .18, .26, l, 0, -.07, .1);
  // neck and head
  const nk = pivot(core, 0, .12, .26); r.neck = nk; const NL = o.neck;
  seg(nk, [0, 0, 0], [0, NL * .8, NL * .4], .1, .07, c, 6);
  const head = pivot(nk, 0, NL * .8, NL * .4); r.head = head;
  blob(head, .12, .11, .14, o.headC || c, 0, .02, .02);
  const bc = o.beakC || '#e0a030';
  r.beakU = pivot(head, 0, .02, .1); r.beakL = pivot(head, 0, -.02, .1);
  if (o.beak === 'hook') { seg(r.beakU, [0, 0, 0], [0, -.01, .14], .045, .02, bc, 5); cone(r.beakU, .02, .06, bc, 0, -.03, .15, 4).rotation.x = PI * .8; seg(r.beakL, [0, 0, 0], [0, 0, .1], .03, .01, shade(bc, -.1), 4); }
  else if (o.beak === 'spear') { seg(r.beakU, [0, 0, 0], [0, -.02, .34], .035, .006, bc, 5); seg(r.beakL, [0, 0, 0], [0, -.01, .3], .025, .005, shade(bc, -.1), 4); }
  else if (o.beak === 'pouch') { seg(r.beakU, [0, 0, 0], [0, 0, .32], .045, .02, bc, 5); blob(r.beakL, .05, .07, .14, shade(bc, .1), 0, -.05, .14); }
  else if (o.beak === 'saw') { seg(r.beakU, [0, 0, 0], [0, -.02, .26], .04, .01, bc, 5); for (let i = 0; i < 5; i++) cone(r.beakU, .008, .03, '#f4efe2', 0, -.03, .05 + i * .045, 3, NS).rotation.x = PI; seg(r.beakL, [0, 0, 0], [0, 0, .22], .03, .008, shade(bc, -.1), 4); }
  else { cone(r.beakU, .045, .1, bc, 0, 0, .04, 4).rotation.x = PI / 2; cone(r.beakL, .035, .07, shade(bc, -.1), 0, -.01, .03, 4).rotation.x = PI / 2; }
  if (o.wattle) blob(head, .03, .06, .03, o.wattle, 0, -.09, .08);
  if (o.crest) for (let i = 0; i < 4; i++) cone(head, .03, .2, o.crest, 0, .12, -.04 - i * .05, 3).rotation.x = -.9 - i * .15;
  eyes(r, head, [-.075, .075], .04, .09, .035, .03, o.eye || '#e8c040', o.glow || '#ffe060', 0, 'bead');
  // wings: three panels of layered feathers, the outer on its own joint
  r.wings = [];
  for (const s of [-1, 1]) {
    const sh = pivot(core, s * .2, .1, .05), sp = o.span;
    for (let i = 0; i < 3; i++) blob(sh, sp * (.28 - i * .03), .025, .1, i % 2 ? wc : (o.wl || shade(wc, .15)), s * sp * (.26 - i * .02), -i * .02, -.04 - i * .1).rotation.y = s * i * .1;
    const el = pivot(sh, s * sp * .5, 0, 0);
    for (let i = 0; i < 4; i++) blob(el, sp * (.3 - i * .03), .02, .085, i % 2 ? wc : (o.wl || shade(wc, .15)), s * sp * .28, -i * .02, -.03 - i * .11).rotation.y = s * (i * .16 + .05);
    if (o.tips) for (let i = 0; i < 3; i++) cone(el, .025, .14, o.tips, s * sp * (.45 + i * .07), 0, -.1 - i * .1, 3).rotation.z = -s * PI / 2;
    r.wings.push({ sh, el, s });
  }
  // tail
  const tail = pivot(core, 0, .02, -.32); r.tail = tail;
  if (o.tail === 'fan') for (let i = 0; i < 5; i++) blob(tail, .045, .012, .2, i % 2 ? c : (o.wl || l), (i - 2) * .06, 0, -.16).rotation.y = (i - 2) * .2;
  else if (o.tail === 'long') for (let i = 0; i < 3; i++) blob(tail, .04, .012, .4, i % 2 ? (o.tailC || c) : (o.wl || l), (i - 1) * .05, 0, -.35).rotation.y = (i - 1) * .1;
  else if (o.tail === 'forked') for (const s of [-1, 1]) blob(tail, .035, .01, .32, c, s * .06, 0, -.28).rotation.y = s * .3;
  // legs
  r.feet = [];
  const LL = o.legs === 'long' ? .85 : .3, lc = o.legC || '#d89a34';
  for (const s of [-1, 1]) { const lg = pivot(core, s * .1, -.18, 0); seg(lg, [0, 0, 0], [0, -LL * .5, -.06], .035, .025, lc, 4); const kn = pivot(lg, 0, -LL * .5, -.06); seg(kn, [0, 0, 0], [0, -LL * .5 + .06, .06], .025, .02, lc, 4); for (const a of [-.45, 0, .45]) cone(kn, .014, .11, '#221a1c', Math.sin(a) * .06, -LL * .5 + .04, .1, 3, NS).rotation.x = PI / 2 + .3; r.feet.push({ lg, kn, s }); }
  if (ld) { // the leader: a crown of long plumes, gold-shod talons and beak tip, a war-painted breast
    for (let i = 0; i < 5; i++) cone(head, .025, .32, ld.crest || '#e8b84a', (i - 2) * .03, .14, -.06, 3).rotation.set(-1.1, 0, (i - 2) * .25);
    cone(r.beakU, .03, .07, '#e8b84a', 0, 0, .12, 4).rotation.x = PI / 2;
    for (let i = 0; i < 3; i++) seam(core, .24, ld.marks || '#c8323c', 0, .02 - i * .06, .26, 0, PI / 2, 0, .025);
  }
  r.kind = 'bird'; r.o = o; r.lift = 0; r.ground = !!o.ground;
  glint(r, head, 0, .05, .2, .55);
  nightKit(r, o.glow || '#ffe060', .45 * o.span + .2, body, .8);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.2) : 1), [[c, 'feather'], [l, 'feather'], [wc, 'feather'], [o.wl, 'feather'], [o.headC, 'feather'], [o.tailC, 'feather'], [lc, 'rings']]);
}
export function animBird(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const fly = st.fly && !r.ground, F = st.feat || st.mab, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (fly ? 8.5 : st.moving ? 10 : 1.5);
  const fp = r.phase;
  let wZ, oZ, wY = 0, bX, lift;
  if (fly) { wZ = Math.sin(fp) * .85 + .15; oZ = Math.sin(fp - .9) * .5; bX = st.moving ? .25 : .08; lift = .25 + Math.sin(fp - 1) * .08; }
  else { wZ = -.25 + Math.sin(r.t * 1.2) * .03; oZ = -.1; wY = 1.2; bX = r.gw * .15; lift = Math.abs(Math.sin(fp)) * .04 * r.gw; }
  if (ph.wu >= 0 || (F && !go)) { const k = ph.wu >= 0 ? ph.wu : st.featK; wZ = lerp(wZ, 1.1, k); wY = lerp(wY, 0, k); bX = lerp(bX, -.35, k); lift += .12 * k; }
  if (ph.at >= 0 || (F && go)) { const a = ph.at >= 0 ? ph.at : .5; wZ = lerp(wZ, -.3, Math.sin(a * PI)); wY = .9 * Math.sin(a * PI); bX = lerp(bX, .8, Math.sin(a * PI)); }
  if (st.flinch) { bX -= st.flinch * 1.2; wZ += st.flinch * 2; }
  r.core.position.y = lift; r.core.rotation.x = bX; r.core.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .2 : 0;
  for (const { sh, el, s } of r.wings) { sh.rotation.set(0, s * wY, s * wZ); el.rotation.set(0, s * wY * .4, s * oZ); }
  r.neck.rotation.x = -bX * .5 + (ph.wu >= 0 ? -.4 * ph.wu : 0) + (ph.at >= 0 ? .7 * Math.sin(ph.at * PI) : 0) + (!fly ? Math.sin(fp * 2) * .1 * r.gw : 0);
  r.head.rotation.y = glance(r, dt, .6) * (1 - r.gw);
  const open = ph.wu >= 0 ? .4 * ph.wu : ph.at >= 0 ? .4 * (1 - ph.at) : 0; r.beakL.rotation.x = open; r.beakU.rotation.x = -open * .3;
  for (const f of r.feet) { if (fly) { f.lg.rotation.x = .9; f.kn.rotation.x = .6; } else { f.lg.rotation.x = Math.sin(fp + (f.s > 0 ? PI : 0)) * .5 * r.gw; f.kn.rotation.x = Math.max(0, Math.cos(fp + (f.s > 0 ? PI : 0))) * .6 * r.gw; } }
  r.lift = lift;
  tick(r, dt, ph);
}

// ================================================================== BUG: insects and arachnids
// o: {s, kind ('ant'|'beetle'|'mantis'|'spider'|'scorpion'|'tick'|'wasp'|'cicada'), c, d, l, x (legs), legs (pairs), horn,
//    mand (size), abd (abdomen scale), stinger, scythes, wings, wingC, stripes, mark, hair, legR, eye, glow, flyer}
export function mkBug(o) {
  o = Object.assign({ s: 1, kind: 'beetle', c: '#3a2a22' }, o);
  const k = o.kind, r = rigBase(o.h ?? (k === 'tick' ? .32 : k === 'mantis' ? .55 : .42)), { body } = r, c = o.c, d = o.d || shade(c, -.14), l = o.l || shade(c, .2), x = o.x || d, ld = o.leader ? (o.lead || {}) : null;
  const A = o.abd ?? 1;
  const thorax = pivot(body, 0, 0, 0); r.thorax = thorax;
  if (k === 'beetle' || k === 'cicada') { blob(thorax, .3, .2, .22, c, 0, .02, .18); const sh = blob(thorax, .36, .26, .44 * A, c, 0, .07, -.25); r.abdomen = sh; seam(thorax, .8 * A, d, 0, .32, -.25, 0, 0, 0, .02); band(thorax, .3, .03, l, 0, .03, .32, 0); }
  else if (k === 'spider' || k === 'tick') { blob(thorax, .24, .16, .25, c, 0, 0, .12); const ab = blob(thorax, .36 * A, .3 * A, .42 * A, k === 'tick' ? l : d, 0, .1, -.34 * A); r.abdomen = ab; if (o.mark) for (let i = 0; i < 3; i++) blob(thorax, .08, .02, .06, o.mark, 0, .1 + .3 * A, -.22 - i * .12 * A, 0, NS); if (o.hair) for (let i = 0; i < 12; i++) cone(thorax, .025, .1, shade(d, -.1), Math.sin(i) * .28 * A, .26 * A, -.32 * A + Math.cos(i * 1.7) * .25 * A, 3).rotation.z = Math.sin(i) * .8; }
  else if (k === 'scorpion') { blob(thorax, .3, .14, .4, c, 0, 0, 0); for (let i = 0; i < 4; i++) band(thorax, .26 - i * .02, .02, l, 0, .02, .2 - i * .14, 0).scale.set(1, .5, 1); }
  else if (k === 'mantis') { caps(thorax, [0, 0, -.05], [0, .25, .25], .07, .06, c); const ab = blob(thorax, .16, .14, .4 * A, l, 0, .02, -.38); r.abdomen = ab; }
  else { blob(thorax, .18, .16, .2, c, 0, .02, .12); const ab = blob(thorax, .22 * A, .2 * A, .32 * A, o.stripes ? '#1a1410' : d, 0, .04, -.3 * A); r.abdomen = ab; if (o.stripes) for (let i = 0; i < 3; i++) band(thorax, (.2 - i * .03) * A, .035, o.stripes, 0, .04, -.2 * A - i * .12 * A, 0); }
  // head
  const hz = k === 'mantis' ? .32 : k === 'scorpion' ? .42 : k === 'beetle' ? .38 : .3, hy = k === 'mantis' ? .3 : .02;
  const head = pivot(thorax, 0, hy, hz); r.head = head;
  blob(head, k === 'mantis' ? .12 : .13, k === 'mantis' ? .1 : .11, .12, k === 'tick' ? d : c, 0, 0, .03);
  r.mand = [];
  const ms = o.mand ?? 1;
  for (const s of [-1, 1]) { const m = pivot(head, s * .06, -.05, .1); seg(m, [0, 0, 0], [-s * .05 * ms, -.02, .14 * ms], .025 * ms, .008, x, 4); r.mand.push(m); }
  if (o.horn) { seg(head, [0, .05, .08], [0, .3 * o.horn, .25 * o.horn], .05 * o.horn, .01, d, 5); seg(head, [0, .2 * o.horn, .2 * o.horn], [0, .32 * o.horn, .1 * o.horn], .02, .006, d, 4); }
  if (k !== 'spider' && k !== 'tick' && k !== 'scorpion') for (const s of [-1, 1]) { seg(head, [s * .04, .08, .05], [s * .14, .22, .18], .012, .008, d, 3); seg(head, [s * .14, .22, .18], [s * .18, .18, .34], .008, .005, d, 3); }
  const ek = k === 'spider' ? [-.06, -.025, .025, .06] : [-.09, .09];
  eyes(r, head, ek, .04, .13, k === 'spider' ? .03 : .06, k === 'spider' ? .03 : .05, o.eye || '#1a1418', o.glow || '#ff3a2a', 0, 'gem');
  // legs: pairs along the thorax, a high knee and a long shin down to the ground
  const pairs = o.legs ?? (k === 'spider' || k === 'tick' || k === 'scorpion' ? 4 : 3);
  r.bl = []; const span = o.span ?? (k === 'spider' ? .55 : k === 'mantis' ? .4 : .42), hh2 = r.bodyH, LR = o.legR ?? .032;
  for (let i = 0; i < pairs * 2; i++) {
    const s = i % 2 ? 1 : -1, row = Math.floor(i / 2), z = (k === 'scorpion' ? .2 : .14) - row * (k === 'scorpion' ? .13 : .12);
    if (k === 'mantis' && row === 0) continue; // its first pair are the scythes
    const hip = pivot(thorax, s * .12, 0, z); hip.rotation.y = s * ((row - (pairs - 1) / 2) * -.32);
    seg(hip, [0, 0, 0], [s * span * .55, span * .45, 0], LR, LR * .8, x, 4);
    const kn = pivot(hip, s * span * .55, span * .45, 0); seg(kn, [0, 0, 0], [s * span * .45, -(hh2 + span * .45), 0], LR * .8, .01, x, 4);
    r.bl.push({ hip, kn, s, row, ph: (row % 2 === (s > 0 ? 0 : 1)) ? 0 : PI });
  }
  // pincers (scorpion), scythes (mantis), a sting tail (scorpion, wasp), wings
  r.claws = [];
  if (k === 'scorpion' || o.pincers) for (const s of [-1, 1]) { const sh = pivot(thorax, s * .22, .02, .38); seg(sh, [0, 0, 0], [s * .2, .06, .22], .05, .045, c, 5); const fo = pivot(sh, s * .2, .06, .22); blob(fo, .1, .07, .15, c, 0, 0, .08); const up = pivot(fo, 0, .03, .18); cone(up, .05, .22, l, 0, 0, .1, 4).rotation.x = PI / 2; cone(fo, .05, .2, l, 0, -.04, .26, 4).rotation.x = PI / 2; r.claws.push({ sh, fo, up, s }); }
  if (k === 'mantis' || o.scythes) for (const s of [-1, 1]) { const sh = pivot(thorax, s * .08, .22, .22); seg(sh, [0, 0, 0], [s * .04, -.05, .25], .04, .035, c, 5); const fo = pivot(sh, s * .04, -.05, .25); seg(fo, [0, 0, 0], [0, .25, .05], .03, .01, l, 4); for (let i = 0; i < 4; i++) cone(fo, .008, .04, '#f4efe2', 0, .05 + i * .05, .03, 3, NS).rotation.x = PI / 2; r.claws.push({ sh, fo, up: fo, s, scythe: true }); }
  r.stingT = null;
  if (k === 'scorpion' || o.stinger) { let par = pivot(thorax, 0, .08, k === 'scorpion' ? -.38 : -.55 * A); r.stingT = []; const n = k === 'scorpion' ? 5 : 1; for (let i = 0; i < n; i++) { const p = pivot(par, 0, i ? .1 : 0, i ? -.06 : 0); blob(p, .07 - i * .005, .07, .07, i % 2 ? c : d, 0, .05, -.03); p.rotation.x = k === 'scorpion' ? -.55 : 0; r.stingT.push(p); par = p; } const tip = pivot(par, 0, .1, -.02); blob(tip, .07, .06, .09, o.stingC || '#d8b040', 0, 0, 0); cone(tip, .025, .14, '#1a1410', 0, -.05, .08, 4).rotation.x = PI * .65; }
  r.wings = [];
  if (o.wings) for (const s of [-1, 1]) { const w = pivot(thorax, s * .1, .2, .05); const m = box(w, .9 * (o.wingS ?? 1), .006, .26, o.wingC || '#d8e8f0', s * .45 * (o.wingS ?? 1), 0, -.12, { opacity: .55 }); m.rotation.y = s * -.2; r.wings.push({ w, s }); }
  if (k === 'beetle' && !o.wings) r.elytra = [-1, 1].map((s) => { const e = pivot(thorax, s * .02, .3, .05); blob(e, .2, .05, .4 * A, l, s * .17, 0, -.28); return e; });
  if (ld) { // the leader: a crown of horn spikes on the head, bright brood markings on the back, a heavier sting or claws
    for (let i = 0; i < 3; i++) cone(head, .03, .18, ld.crest || '#e8d8b0', (i - 1) * .06, .1, -.02, 3).rotation.x = -.5;
    for (let i = 0; i < 4; i++) blob(thorax, .05, .015, .07, ld.marks || '#ffcf4a', (i % 2 ? 1 : -1) * .1, .3 * A, -.1 - i * .1 * A, 0, NS);
    if (r.claws.length) for (const C of r.claws) cone(C.fo, .03, .1, ld.crest || '#e8d8b0', 0, .07, .05, 3);
  }
  r.kind = 'bug'; r.o = o;
  glint(r, head, 0, .05, .25, .6);
  nightKit(r, o.glow || '#ff3a2a', .6 * (o.s || 1), body, .4);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.22) : 1), [[c, o.tile || 'chitin'], [d, o.tile || 'chitin'], [l, 'chitin'], [x, 'chitin'], [o.stingC || '#d8b040', 'chitin'], [o.mark, null]]);
}
export function animBug(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt; const o = r.o;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (st.moving ? 14 * Math.max(.6, Math.min(1.8, st.speed ?? 1)) : 1);
  for (const B of r.bl) { const q = r.phase + B.ph; B.hip.rotation.x = Math.sin(q) * .35 * r.gw; B.hip.rotation.z = B.s * Math.max(0, Math.cos(q)) * .25 * r.gw; }
  let bX = 0, bY = Math.abs(Math.sin(r.phase)) * .02 * r.gw, hX = 0, m = .2 + Math.abs(Math.sin(r.t * 6)) * .15;
  if (ph.wu >= 0) { bX = -.25 * ph.wu; bY += .06 * ph.wu; m = .6; }
  if (ph.at >= 0) { const c1 = ease(ph.at / .3), c2 = ease((ph.at - .5) / .5); bX = lerp(lerp(-.25, .25, c1), 0, c2); m = lerp(.6, 0, c1); hX = .3 * c1 * (1 - c2); }
  const F = st.feat || st.mab; if (F && (st.featPh || st.mabPh) === 'wind') { bX = -.3; bY += .08; }
  if (st.flinch) bX -= st.flinch;
  if (st.lurk) bY -= .15;
  r.body.position.y = r.bodyH + bY + (st.fly && o.flyer ? .9 + Math.sin(r.t * 3) * .08 : 0); r.body.rotation.x = bX; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0; r.head.rotation.x = hX;
  r.mand.forEach((md, i) => { md.rotation.y = (i ? -1 : 1) * m; });
  for (const C of r.claws) { const op = ph.wu >= 0 ? .6 : ph.at >= 0 ? lerp(.6, 0, ease(ph.at / .25)) : .15 + Math.sin(r.t * 2 + C.s) * .1; if (C.scythe) { C.sh.rotation.x = ph.wu >= 0 ? -1.2 : ph.at >= 0 ? -1.2 + 2 * Math.sin(ph.at * PI) : -.3; C.fo.rotation.x = ph.at >= 0 ? -.5 : -1.6; } else { C.up.rotation.x = -op; C.sh.rotation.x = ph.wu >= 0 ? -.6 : ph.at >= 0 ? -.6 + 1.1 * Math.sin(ph.at * PI) : Math.sin(r.t * 1.5) * .1; } }
  if (r.stingT) r.stingT.forEach((p, i) => { p.rotation.x = (o.kind === 'scorpion' ? -.55 : 0) - (ph.wu >= 0 ? .25 * ph.wu : 0) + (ph.at >= 0 ? .5 * Math.sin(ph.at * PI) * (i === 0 ? 1 : .4) : Math.sin(r.t * 2 + i) * .05); });
  for (const W of r.wings) { const flap = st.fly || o.flyer ? Math.sin(r.t * 40) * .5 : -.2; W.w.rotation.set(0, W.s * .3, W.s * flap); }
  if (r.elytra) for (const e of r.elytra) e.rotation.z = (ph.wu >= 0 ? .5 * ph.wu : 0) * (e.position.x < 0 ? 1 : -1);
  if (r.abdomen) r.abdomen.position.y = (o.kind === 'spider' || o.kind === 'tick' ? .1 : .04) + Math.sin(r.t * 2.2) * .015;
  tick(r, dt, ph);
}

// ================================================================== CRUST: crabs, lobsters, hermits, isopods
// o: {s, kind ('crab'|'lobster'|'hermit'|'isopod'|'shrimp'), c, d, l, claw (size), clawL (left size, fiddler), shellC (hermit), spikes,
//    barnacles, eye, glow, tailN}
export function mkCrust(o) {
  o = Object.assign({ s: 1, kind: 'crab', c: '#c8502a', claw: 1 }, o);
  const k = o.kind, r = rigBase(k === 'isopod' ? .28 : .4), { body } = r, c = o.c, d = o.d || shade(c, -.15), l = o.l || shade(c, .22), ld = o.leader ? (o.lead || {}) : null;
  const W = k === 'crab' ? .5 : .32;
  if (k === 'crab') { blob(body, .5, .2, .4, c, 0, .05, 0); blob(body, .42, .08, .32, l, 0, -.08, 0); for (let i = 0; i < 5; i++) cone(body, .04, .12, d, (i - 2) * .17, .1, .38, 3).rotation.x = PI / 2; band(body, .44, .02, d, 0, .14, 0, PI / 2).scale.set(1, .8, 1); }
  else if (k === 'isopod') { for (let i = 0; i < 7; i++) { const sg = blob(body, .32 - Math.abs(i - 3) * .03, .16, .1, i % 2 ? c : d, 0, .04, .36 - i * .12); } }
  else { blob(body, .2, .17, .3, c, 0, .05, .1); }
  // eyes on stalks, antennae
  const head = pivot(body, 0, .1, k === 'crab' ? .35 : k === 'isopod' ? .45 : .38); r.head = head;
  for (const s of [-1, 1]) { seg(head, [s * .08, 0, 0], [s * .1, .16, .04], .018, .016, d, 3); ball(head, .04, '#1a1418', s * .1, .18, .05, 0); }
  eyes(r, head, [-.1, .1], .18, .085, .035, .035, '#1a1418', o.glow || '#ff8a4a', 0, 'gem');
  if (k !== 'crab') for (const s of [-1, 1]) { seg(head, [s * .04, 0, .03], [s * .25, .2, .45], .012, .005, d, 3); }
  // tail (lobster, shrimp): a curled fan of segments
  r.tailSeg = [];
  if (k === 'lobster' || k === 'shrimp') { let par = pivot(body, 0, .05, -.18); for (let i = 0; i < (o.tailN ?? 5); i++) { const p = pivot(par, 0, 0, i ? -.12 : 0); blob(p, .15 - i * .015, .1, .09, i % 2 ? c : d, 0, 0, -.06); r.tailSeg.push(p); par = p; } for (let i = 0; i < 3; i++) blob(par, .08, .015, .14, l, (i - 1) * .08, 0, -.2).rotation.y = (i - 1) * .3; }
  // hermit: a spiral shell on its back
  if (k === 'hermit') { const shc = o.shellC || '#e8d8b0'; for (let i = 0; i < 5; i++) blob(body, .3 - i * .05, .28 - i * .05, .3 - i * .05, i % 2 ? shc : shade(shc, -.12), 0, .25 + i * .1, -.25 - i * .04); cone(body, .07, .2, shade(shc, -.2), 0, .78, -.42, 5).rotation.x = -.5; }
  // claws
  r.claws = [];
  for (const s of [-1, 1]) {
    const sz = (s < 0 ? o.clawL ?? o.claw : o.claw) * (o.leader ? 1.35 : 1);
    const sh = pivot(body, s * W * .85, .05, k === 'crab' ? .3 : .3); seg(sh, [0, 0, 0], [s * .2 * sz, .08 * sz, .2 * sz], .06 * sz, .05 * sz, c, 5);
    const fo = pivot(sh, s * .2 * sz, .08 * sz, .2 * sz); blob(fo, .11 * sz, .08 * sz, .17 * sz, c, 0, 0, .08 * sz);
    const up = pivot(fo, 0, .04 * sz, .2 * sz); cone(up, .06 * sz, .26 * sz, l, 0, 0, .12 * sz, 4).rotation.x = PI / 2;
    cone(fo, .06 * sz, .24 * sz, l, 0, -.04 * sz, .3 * sz, 4).rotation.x = PI / 2;
    if (o.spikes) for (let i = 0; i < 3; i++) cone(fo, .015, .06, '#f4efe2', s * .06 * sz, .06 * sz, i * .06 * sz, 3, NS);
    r.claws.push({ sh, fo, up, s });
  }
  // legs: four pairs out to the sides (an isopod's many short ones underneath)
  r.bl = []; const pairs = k === 'isopod' ? 7 : 4;
  for (let i = 0; i < pairs * 2; i++) {
    const s = i % 2 ? 1 : -1, row = Math.floor(i / 2), z = (k === 'isopod' ? .32 - row * .11 : .15 - row * .12);
    const hip = pivot(body, s * W * .8, 0, z); hip.rotation.y = s * ((row - (pairs - 1) / 2) * -.25);
    const sp = k === 'isopod' ? .2 : .42;
    seg(hip, [0, 0, 0], [s * sp * .55, sp * .45, 0], .03, .025, d, 4);
    const kn = pivot(hip, s * sp * .55, sp * .45, 0); seg(kn, [0, 0, 0], [s * sp * .45, -(r.bodyH + sp * .45), 0], .025, .008, d, 4);
    r.bl.push({ hip, kn, s, row, ph: (row % 2 === (s > 0 ? 0 : 1)) ? 0 : PI });
  }
  if (o.barnacles || ld) for (let i = 0; i < 9; i++) { const a = i * 2.4; tcyl(body, .04, .06, .05, i % 3 ? '#d8d2c0' : '#a8a090', Math.sin(a) * W * .6, .17, Math.cos(a) * .25, 5); }
  if (ld) { for (let i = 0; i < 6; i++) cone(body, .05, .22, ld.crest || '#f0e0c0', (i - 2.5) * .15, .2, .15 - (i % 2) * .15, 4).rotation.x = -.3; band(body, .5, .03, ld.marks || '#e8b84a', 0, .16, 0, PI / 2).scale.set(1, .8, 1); }
  r.kind = 'crust'; r.o = o; r.side = k === 'crab';
  glint(r, head, 0, .2, .2, .6);
  nightKit(r, o.glow || '#ff8a4a', .8, body, .4);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.25) : 1), [[c, 'shell'], [d, 'chitin'], [l, 'chitin'], [o.shellC || (k === 'hermit' ? '#e8d8b0' : null), 'shell']]);
}
export function animCrust(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (st.moving ? 13 * Math.max(.6, Math.min(1.8, st.speed ?? 1)) : 1);
  for (const B of r.bl) { const q = r.phase + B.ph; B.hip.rotation.x = Math.sin(q) * .2 * r.gw; B.hip.rotation.z = B.s * Math.max(0, Math.cos(q)) * .3 * r.gw; }
  let bY = Math.abs(Math.sin(r.phase)) * .02 * r.gw, bX = 0;
  const F = st.feat || st.mab, guard = F === 'shell' || F === 'guard';
  if (ph.wu >= 0) { bX = -.15 * ph.wu; bY += .05 * ph.wu; }
  if (st.flinch) bX -= st.flinch;
  r.body.position.y = r.bodyH + bY - (guard ? .12 : 0); r.body.rotation.x = bX; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  r.body.rotation.y = r.side ? Math.sin(r.t * 1.3) * .04 : 0;
  for (const C of r.claws) {
    const op = ph.wu >= 0 ? .7 : ph.at >= 0 ? lerp(.7, 0, ease(ph.at / .25)) : .15 + Math.max(0, Math.sin(r.t * 2.4 + C.s)) * .2;
    C.up.rotation.x = -op;
    C.sh.rotation.x = guard ? -.2 : ph.wu >= 0 ? -.9 * ph.wu : ph.at >= 0 ? -.9 + 1.3 * Math.sin(ph.at * PI) : Math.sin(r.t * 1.5 + C.s) * .1;
    C.sh.rotation.y = guard ? -C.s * .9 : 0;
  }
  r.tailSeg.forEach((p, i) => { p.rotation.x = .25 + Math.sin(r.t * 3 - i) * .06 + (ph.at >= 0 ? -.5 * Math.sin(ph.at * PI) : 0); });
  tick(r, dt, ph);
}

// ================================================================== FISH: shallow-water swimmers (they keep to the water: T.aquatic)
// o: {s, kind ('fish'|'ray'|'puffer'|'angler'|'jelly'|'squid'|'urchin'), c, d, l, len, fin, teeth, lure, spikes, tent (count), glow}
export function mkFish(o) {
  o = Object.assign({ s: 1, kind: 'fish', c: '#5a7a9a', len: 1 }, o);
  const k = o.kind, r = rigBase(o.float ?? .45), { body } = r, c = o.c, d = o.d || shade(c, -.15), l = o.l || shade(c, .25), fin = o.fin || shade(c, -.05), ld = o.leader ? (o.lead || {}) : null;
  const sw = pivot(body, 0, 0, 0); r.sw = sw; r.tailSeg = []; let jaw = null;
  const head = pivot(sw, 0, 0, .3 * o.len); r.head = head;
  if (k === 'fish' || k === 'angler') {
    const L = o.len; blob(sw, .2, .22, .5 * L, c, 0, 0, 0); blob(sw, .17, .12, .42 * L, l, 0, -.1, .02); blob(sw, .12, .1, .45 * L, d, 0, .14, 0);
    box(sw, .02, .3, .4 * L, fin, 0, .25, -.05); for (const s of [-1, 1]) blob(sw, .12, .015, .08, fin, s * .2, -.05, .1).rotation.z = s * .5;
    let par = pivot(sw, 0, 0, -.45 * L); for (let i = 0; i < 2; i++) { const p = pivot(par, 0, 0, i ? -.16 * L : 0); blob(p, .12 - i * .04, .14 - i * .04, .14 * L, i ? d : c, 0, 0, -.08 * L); r.tailSeg.push(p); par = p; }
    const tf = pivot(par, 0, 0, -.18 * L); for (const s of [-1, 1]) blob(tf, .02, .2, .14, fin, 0, s * .12, -.08).rotation.x = s * .5;
    blob(head, .18, .2, .16, c, 0, 0, .12); jaw = pivot(head, 0, -.08, .1); blob(jaw, .14, .05, .14, l, 0, -.02, .1);
    if (o.teeth || k === 'angler') for (let i = 0; i < 5; i++) for (const s of [-1, 1]) cone(head, .01, .07, '#f4efe2', s * (.03 + i * .025), -.06, .24 - i * .02, 3, NS).rotation.x = PI;
    if (k === 'angler') { seg(head, [0, .18, .05], [0, .42, .28], .015, .01, d, 3); const lure = ball(head, .05, o.lureC || '#9ff8ff', 0, .42, .3, 0, GLOW); (r.noBake ||= []).push(lure); }
    eyes(r, head, [-.15, .15], .06, .15, .05, .05, o.eye || '#e8d040', o.glow || '#9ff8ff', 0, 'bead');
  } else if (k === 'ray') {
    blob(sw, .7, .08, .5, c, 0, 0, 0); blob(sw, .62, .04, .44, l, 0, -.05, 0);
    r.wings = [-1, 1].map((s) => { const w = pivot(sw, s * .35, 0, 0); blob(w, .4, .05, .35, c, s * .3, 0, -.05); return { w, s }; });
    let par = pivot(sw, 0, 0, -.45); for (let i = 0; i < 4; i++) { const p = pivot(par, 0, 0, i ? -.22 : 0); seg(p, [0, 0, 0], [0, 0, -.24], .035 - i * .006, .03 - i * .006, d, 4); r.tailSeg.push(p); par = p; }
    cone(par, .03, .2, o.stingC || '#e8d0a0', 0, 0, -.32, 4).rotation.x = -PI / 2;
    eyes(r, head, [-.12, .12], .06, .1, .04, .04, o.eye || '#1a1418', o.glow || '#9ff8ff', 0, 'bead');
  } else if (k === 'puffer' || k === 'urchin') {
    const R = k === 'urchin' ? .38 : .34; r.puff = blob(sw, R, R, R, c, 0, k === 'urchin' ? -.1 : 0, 0);
    const sp = o.spikes ?? (k === 'urchin' ? 40 : 22); for (let i = 0; i < sp; i++) { const y = 1 - (i + .5) / sp * 2, rr = Math.sqrt(1 - y * y), a = i * 2.4; const q = cone(sw, .025, k === 'urchin' ? .45 : .14, i % 2 ? (o.spikeC || l) : d, Math.cos(a) * rr * R, y * R + (k === 'urchin' ? -.1 : 0), Math.sin(a) * rr * R, 3); q.lookAt(Math.cos(a) * rr * 9, y * 9, Math.sin(a) * rr * 9); q.rotateX(PI / 2); }
    if (k === 'puffer') { for (const s of [-1, 1]) blob(sw, .1, .02, .07, fin, s * .32, 0, 0).rotation.z = s * .5; jaw = pivot(head, 0, -.02, .02); blob(jaw, .07, .05, .05, l, 0, 0, .05); }
    eyes(r, head, [-.13, .13], k === 'urchin' ? .1 : .08, .03, .05, .05, o.eye || '#1a1418', o.glow || '#c8ff60', 0, k === 'urchin' ? 'gem' : 'round');
  } else if (k === 'jelly' || k === 'squid') {
    const jl = k === 'jelly';
    if (jl) { const bell = blob(sw, .42, .32, .42, c, 0, .3, 0, 1, { opacity: .75 }); r.bell = bell; blob(sw, .22, .18, .22, o.core || l, 0, .26, 0, 1, GLOW); }
    else { blob(sw, .22, .55, .22, c, 0, .45, 0); cone(sw, .3, .3, d, 0, .95, 0, 4); eyes(r, sw, [-.18, .18], .2, .1, .07, .07, o.eye || '#e8d040', o.glow || '#9ff8ff', 0, 'bead'); }
    r.tent = [];
    const n = o.tent ?? (jl ? 7 : 8);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; let par = pivot(sw, Math.sin(a) * .25, jl ? .1 : -.05, Math.cos(a) * .25); const chain = []; for (let j = 0; j < 4; j++) { const p = pivot(par, 0, j ? -.18 : 0, 0); seg(p, [0, 0, 0], [0, -.2, 0], .035 - j * .006, .03 - j * .006, jl ? (o.tentC || l) : (j % 2 ? c : l), 4); chain.push(p); par = p; } r.tent.push({ chain, a }); }
    if (jl) eyes(r, sw, [-.1, .1], .3, .4, .04, .04, o.eye || '#ffffff', o.glow || '#9ff8ff', 0, 'gem');
    r.head = sw;
  }
  if (ld) { // a leader: a ridge of gold-tipped spines, a scarred lip, a glowing marking along the flank
    for (let i = 0; i < 6; i++) cone(sw, .03, .2, ld.crest || '#e8b84a', 0, .3, .3 - i * .12, 3).rotation.x = -.6;
    for (const s of [-1, 1]) seam(sw, .5, ld.marks || '#9ff8ff', s * .2, 0, 0, 0, 0, 0, .025);
  }
  r.jaw = jaw; r.kind = 'fish'; r.o = o;
  glint(r, r.head, 0, .2, .2, .6);
  nightKit(r, o.glow || '#9ff8ff', .7, body, .3);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.25) : 1), [[c, k === 'jelly' ? null : k === 'urchin' ? 'chitin' : 'fine'], [d, 'fine'], [l, 'fine'], [fin, 'fine']]);
}
export function animFish(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt; const o = r.o;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (st.moving ? 7 : 2.5);
  const lunge = ph.at >= 0 ? Math.sin(ph.at * PI) : 0, wind = ph.wu >= 0 ? ph.wu : 0;
  r.sw.position.y = Math.sin(r.t * 1.6) * .06 + wind * .1; r.sw.position.z = lunge * .3 - wind * .15;
  r.sw.rotation.x = -wind * .25 + lunge * .25 - (st.flinch || 0); r.sw.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .2 : 0;
  r.tailSeg.forEach((p, i) => { p.rotation.y = Math.sin(r.phase - i * .9) * (.3 + r.gw * .2); });
  if (r.wings) for (const { w, s } of r.wings) w.rotation.z = s * Math.sin(r.phase * .7) * .35;
  if (r.jaw) r.jaw.rotation.x = wind * .6 + (ph.at >= 0 ? .6 * (1 - ph.at) : Math.max(0, Math.sin(r.t * 1.4)) * .1);
  if (r.puff) { const p = o.kind === 'puffer' ? 1 + wind * .45 + lunge * .3 : 1 + Math.sin(r.t * 2) * .03; r.sw.scale.setScalar(p); }
  if (r.tent) for (const T of r.tent) T.chain.forEach((p, j) => { p.rotation.x = Math.sin(r.t * 2.4 + T.a + j * .8) * (.25 + wind * .3) * Math.cos(T.a); p.rotation.z = Math.sin(r.t * 2.4 + T.a + j * .8) * (.25 + wind * .3) * Math.sin(T.a) + (lunge * .8 * (j === 0 ? 1 : 0)); });
  if (r.bell) r.bell.scale.y = .32 * (1 + Math.sin(r.t * 3) * .12);
  tick(r, dt, ph);
}

// ================================================================== WORM: snakes, sandworms, leeches, giant eels on land
// o: {s, n, r, c, d, l, head ('viper'|'cobra'|'maw'|'leech'|'eel'), hood, rattle, stripe, rings, fins, glow}
export function mkWorm(o) {
  o = Object.assign({ s: 1, n: 9, r: .2, c: '#5a6a2a', head: 'viper' }, o);
  const R = o.r, r = rigBase(R * .9), { body } = r, c = o.c, d = o.d || shade(c, -.15), l = o.l || shade(c, .22), ld = o.leader ? (o.lead || {}) : null;
  r.segs = []; let par = body;
  for (let i = 0; i < o.n; i++) {
    const p = pivot(par, 0, 0, i ? -R * 1.5 : 0), rr = R * (1 - (i / o.n) * (o.head === 'maw' || o.head === 'leech' ? .3 : .7));
    blob(p, rr, rr * .85, rr * 1.15, o.stripe && i % 3 === 1 ? o.stripe : i % 2 ? c : d, 0, 0, -R * .7);
    if (o.rings) band(p, rr * .95, rr * .1, o.rings, 0, 0, -R * .7, 0);
    blob(p, rr * .8, rr * .35, rr, l, 0, -rr * .45, -R * .7);
    if (o.fins && i % 2 === 0) box(p, .015, rr * 1.2, rr * 1.4, o.fins, 0, rr * .9, -R * .7);
    r.segs.push(p); par = p;
  }
  if (o.rattle) for (let i = 0; i < 4; i++) blob(par, R * (.35 - i * .05), R * .3, R * .25, o.rattle, 0, 0, -R * (1.4 + i * .35));
  // the neck rises, then the head
  const nk = pivot(body, 0, R * .3, R * .4); r.n1 = pivot(nk, 0, 0, 0);
  const NL = o.neck ?? 2.2; caps(r.n1, [0, 0, 0], [0, R * NL, R * NL * .5], R * .82, R * .65, c);
  const tip = pivot(r.n1, 0, R * NL, R * NL * .5); r.head = tip; const H = pivot(tip, 0, 0, 0); r.H = H; let jaw = null;
  if (o.head === 'maw' || o.head === 'leech') {
    blob(H, R * 1.1, R * 1.1, R * .8, c, 0, 0, R * .3); const ring = band(H, R * .7, R * .18, o.head === 'leech' ? '#a83a4a' : '#5a1a1a', 0, 0, R * .85, 0);
    const n = o.head === 'maw' ? 10 : 0; for (let i = 0; i < n; i++) { const a = i / n * TAU; cone(H, R * .08, R * .4, '#f4efe2', Math.sin(a) * R * .55, Math.cos(a) * R * .55, R * .85, 3, NS).rotation.set(PI / 2 - Math.cos(a) * .5, 0, Math.sin(a) * .5); }
    if (o.head === 'maw') eyes(r, H, [-R * .7, R * .7], R * .55, R * .55, R * .2, R * .15, o.eye || '#e8d040', o.glow || '#ffb03a', 0, 'gem');
    r.mawRing = ring;
  } else {
    blob(H, R * 1.05, R * .75, R * 1.45, c, 0, 0, R * .4); jaw = pivot(H, 0, -R * .3, R * .1); blob(jaw, R * .8, R * .22, R * 1.1, l, 0, -R * .05, R * .55);
    for (const s of [-1, 1]) cone(H, R * .08, R * .45, '#f4efe2', s * R * .35, -R * .35, R * 1.2, 3, NS).rotation.x = PI;
    if (o.head === 'viper') for (const s of [-1, 1]) blob(H, R * .35, R * .2, R * .4, d, s * R * .65, R * .25, R * .2);
    if (o.hood) { r.hood = pivot(H, 0, -R * .2, -R * .6); for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.4; blob(r.hood, R * .5, R * 1.2, R * .12, i % 2 ? o.hood : shade(o.hood, -.12), Math.sin(a) * R * 1.1, Math.cos(a) * R * .2, 0).rotation.z = -a * .4; } }
    if (o.head === 'eel') box(H, R * .05, R * .9, R * 1.6, o.fins || d, 0, R * .6, -R * .2);
    eyes(r, H, [-R * .55, R * .55], R * .3, R * 1.0, R * .28, R * .2, o.eye || '#e8d040', o.glow || '#c8ff60', -.3, 'slit');
    const tg = pivot(jaw, 0, .01, R * 1.5); seg(tg, [0, 0, 0], [0, 0, R * .8], .012, .008, '#c83050', 3); r.tongue = tg;
  }
  r.jaw = jaw;
  if (ld) { for (let i = 0; i < 5; i++) cone(H, R * .1, R * .6, ld.crest || '#e8d8b0', (i - 2) * R * .3, R * .6, -R * .1, 3).rotation.x = -.6; for (let i = 0; i < Math.min(5, r.segs.length); i++) band(r.segs[i], R * .9, R * .1, ld.marks || '#e8b84a', 0, 0, -R * .7, 0); }
  r.kind = 'worm'; r.o = o;
  glint(r, r.head, 0, R, R * 2, .6);
  nightKit(r, o.glow || '#c8ff60', R * 3, body, .6);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.25) : 1), [[c, o.tile || 'scale'], [d, o.tile || 'scale'], [l, 'fine'], [o.hood, 'fine'], [o.stripe, o.tile || 'scale'], [o.rattle, 'rings']]);
}
export function animWorm(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt; const o = r.o;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (st.moving ? 6 * Math.max(.6, Math.min(1.8, st.speed ?? 1)) : 1.5);
  const amp = .18 + r.gw * .22;
  r.segs.forEach((p, i) => { p.rotation.y = Math.sin(r.phase - i * .9) * amp * (i ? 1 : .5); if (o.head === 'leech') p.position.y = Math.max(0, Math.sin(r.phase * .7 - i * .6)) * .06; });
  const F = st.feat || st.mab, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  let rx = -.15 + Math.sin(r.t * 1.4) * .08, hx = .2, jaw = Math.max(0, Math.sin(r.t * 1.1)) * .1;
  if (ph.wu >= 0 || (F && !go)) { const w = ph.wu >= 0 ? ph.wu : st.featK ?? 1; rx = lerp(rx, -.75, w); hx = lerp(hx, -.3, w); jaw = lerp(jaw, .7, w); }
  if (ph.at >= 0) { const a = ph.at, c1 = ease(a / .3), c2 = ease((a - .5) / .5); rx = lerp(lerp(-.75, .55, c1), -.15, c2); hx = lerp(lerp(-.3, .45, c1), .2, c2); jaw = lerp(.9, .1, c1); }
  if (F && go) { rx = .35; hx = .3; jaw = .9; }
  if (st.flinch) rx -= st.flinch * 1.5;
  r.n1.rotation.x = rx; r.n1.rotation.y = Math.sin(r.t * .9) * .15 * (1 - r.gw); r.H.rotation.x = hx; if (r.jaw) r.jaw.rotation.x = jaw;
  if (r.mawRing) r.mawRing.scale.setScalar(1 + (ph.wu >= 0 ? .3 * ph.wu : 0) + Math.sin(r.t * 4) * .05);
  if (r.hood) r.hood.scale.x = lerp(.4, 1, ph.wu >= 0 || F ? 1 : .2 + Math.max(0, Math.sin(r.t * .5)) * .3);
  if (r.tongue) r.tongue.scale.z = Math.max(0, Math.sin(r.t * 5)) > .7 ? 1.4 : .2;
  r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  r.body.position.y = r.bodyH + (st.lurk ? -o.r * .8 : 0);
  tick(r, dt, ph);
}

// ================================================================== FOLK: humanoids (the more human, the smarter: humanoidness drives AI)
// o: {s, build, skin, cloth, cloth2, metal, head ('goblin'|'skull'|'jackal'|'boar'|'lizard'|'frog'|'fungus'|'helm'|'hood'|'drowned'|
//    'ash'|'mask'|'cyclops'|'bird'|'insect'|'bull'|'crab'), hair, body ('rags'|'armor'|'robe'|'fur'|'scale'|'bark'|'bare'|'chitin'),
//    lower ('legs'|'goat'|'digi'), tail, weapon ('spear'|'sword'|'club'|'axe'|'bow'|'sling'|'trident'|'net'|'staff'|'torch'|'sickle'|
//    'claws'|'hammer'|'pick'|'javelin'|'dagger'|'whip'), shield ('round'|'tower'|'pelta'|'buckler'), shieldC, horns, hunch, cape, quiver,
//    pauldrons, crest, wings, lantern, glow, eye, lead {crest, cape, metal, marks}}
function folkHead(r, o) {
  const H = r.head, sk = o.skin, k = o.head, mt = o.metal || '#b4822e';
  let jaw = null;
  const face = (ey, ez, w, kind = 'round', col) => eyes(r, H, [-w, w], ey, ez, .04, .03, col || o.eye || '#2a1a10', o.glow || '#ffcf4a', 0, kind);
  if (k === 'goblin' || k === 'drowned' || k === 'ash' || k === 'cyclops') {
    blob(H, .17, .16, .16, sk, 0, .16, 0); blob(H, .1, .07, .08, shade(sk, -.08), 0, .1, .12); // brow and muzzle
    if (k === 'goblin') { for (const s of [-1, 1]) { const e = cone(H, .05, .2, sk, s * .19, .2, -.02, 4); e.rotation.z = -s * 1.2; } cone(H, .035, .09, shade(sk, -.1), 0, .14, .19, 4).rotation.x = PI / 2 + .3; }
    if (k === 'drowned') { for (let i = 0; i < 5; i++) seg(H, [(i - 2) * .06, .25, -.05], [(i - 2) * .08, -.05, -.12], .02, .01, o.hair || '#3a5a3a', 3); for (let i = 0; i < 4; i++) tcyl(H, .025, .03, .03, '#d8d2c0', Math.sin(i * 2) * .12, .2 + (i % 2) * .06, .1, 5); }
    if (k === 'ash') for (let i = 0; i < 6; i++) seam(H, .1, '#ff8a2a', Math.sin(i) * .12, .1 + (i % 3) * .05, .14, 0, 0, i, .015);
    jaw = pivot(H, 0, .07, .05); blob(jaw, .11, .04, .08, sk, 0, 0, .04); for (const s of [-1, 1]) cone(jaw, .012, .045, '#f4efe2', s * .05, .03, .1, 3, NS);
    if (k === 'cyclops') { const e = box(H, .12, .09, .02, '#f4ecd8', 0, .19, .155, NS); (r.noBake ||= []).push(e); eyes(r, H, [0], .19, .162, .07, .06, o.eye || '#a8242a', o.glow || '#ff4a2a', 0, 'round'); }
    else face(.18, .14, .06, k === 'drowned' ? 'bead' : 'round');
  } else if (k === 'skull') {
    blob(H, .15, .16, .15, '#e6dec8', 0, .17, 0); jaw = pivot(H, 0, .08, .04); blob(jaw, .1, .035, .09, '#d8d0b8', 0, 0, .04); for (let i = 0; i < 5; i++) box(jaw, .015, .025, .01, '#f4efe2', (i - 2) * .025, .03, .12, NS);
    for (const s of [-1, 1]) box(H, .055, .045, .02, '#231c20', s * .055, .18, .14, NS); eyes(r, H, [-.055, .055], .18, .15, .025, .025, o.eye || '#d45a24', o.glow || '#7dffd8', 0, 'gem');
  } else if (k === 'jackal' || k === 'boar' || k === 'bull') {
    blob(H, .16, .15, .15, sk, 0, .17, 0); const sl = k === 'jackal' ? 1.2 : k === 'boar' ? .9 : .8;
    caps(H, [0, .14, .05], [0, .1, .16 + .1 * sl], .09, .07, sk); ball(H, .045, k === 'boar' ? '#c87a7a' : '#1a1418', 0, .1, .2 + .1 * sl, 0, NS);
    jaw = pivot(H, 0, .06, .08); blob(jaw, .07, .03, .1 * sl, shade(sk, .1), 0, 0, .08);
    if (k === 'jackal') for (const s of [-1, 1]) cone(H, .04, .2, sk, s * .08, .34, -.02, 4).rotation.z = -s * .15;
    if (k === 'boar') for (const s of [-1, 1]) seg(jaw, [s * .05, .01, .12], [s * .08, .1, .16], .018, .005, '#efe6cc', 4);
    if (k === 'bull') for (const s of [-1, 1]) { seg(H, [s * .12, .22, -.02], [s * .3, .28, .02], .04, .03, o.hornC || '#e6d6aa', 5); seg(H, [s * .3, .28, .02], [s * .32, .42, .06], .03, .006, o.hornC || '#e6d6aa', 4); }
    face(.22, .13, .065, 'slit');
  } else if (k === 'lizard' || k === 'frog' || k === 'crab') {
    if (k === 'lizard') { blob(H, .14, .12, .2, sk, 0, .15, .05); jaw = pivot(H, 0, .08, .05); blob(jaw, .1, .03, .15, shade(sk, .2), 0, 0, .08); face(.18, .15, .08, 'slit'); for (let i = 0; i < 4; i++) cone(H, .02, .1, o.crest || shade(sk, -.2), 0, .26, -.08 - i * .05, 3).rotation.x = -.6; }
    else if (k === 'frog') { blob(H, .2, .12, .17, sk, 0, .14, .03); jaw = pivot(H, 0, .08, -.02); blob(jaw, .18, .04, .14, shade(sk, .2), 0, 0, .06); for (const s of [-1, 1]) blob(H, .06, .06, .06, sk, s * .13, .24, .05); eyes(r, H, [-.13, .13], .25, .1, .045, .04, o.eye || '#e8c040', o.glow || '#c8ff60', 0, 'bar'); }
    else { blob(H, .18, .12, .14, sk, 0, .14, 0); for (const s of [-1, 1]) { seg(H, [s * .06, .2, .05], [s * .08, .32, .08], .015, .015, shade(sk, -.1), 3); ball(H, .035, '#1a1418', s * .08, .33, .08, 0); } eyes(r, H, [-.08, .08], .33, .1, .03, .03, '#1a1418', o.glow || '#ff8a4a', 0, 'gem'); jaw = pivot(H, 0, .06, .1); for (const s of [-1, 1]) seg(jaw, [s * .04, 0, 0], [s * .02, -.03, .06], .015, .005, shade(sk, -.2), 3); }
  } else if (k === 'fungus') {
    blob(H, .1, .12, .1, sk, 0, .12, 0); const cap = blob(H, .32, .14, .32, o.capC || '#a83a2a', 0, .26, 0); for (let i = 0; i < 7; i++) blob(H, .04, .02, .04, '#f4efe2', Math.sin(i * 2.4) * .2, .36, Math.cos(i * 2.4) * .2, 0, NS);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; seam(H, .06, shade(o.capC || '#a83a2a', -.3), Math.sin(a) * .25, .17, Math.cos(a) * .25, PI / 2, a, 0, .012); }
    eyes(r, H, [-.04, .04], .12, .09, .025, .025, o.eye || '#1a1418', o.glow || '#c8ff60', 0, 'bead');
  } else if (k === 'face' || k === 'crested') {
    // BETA ONLINE bestiary (online/bestiary.js, Roy 28.10: "the more humanoid it is, the stronger"): two heads for the people of the
    // high lands. face: a plain human head (brow, nose, chin; o.hair adds the hair below), for amazons, priestesses, athletes,
    // suitors; crested: a Corinthian helmet with cheek guards, a T-slit and a horse-hair crest (o.crest), for hoplites and phalangites
    if (k === 'face') {
      blob(H, .145, .16, .145, sk, 0, .16, 0); blob(H, .1, .05, .07, shade(sk, -.06), 0, .065, .07); // the jaw and chin
      cone(H, .028, .08, shade(sk, -.08), 0, .15, .155, 4).rotation.x = PI / 2 + .25; // the nose
      for (const s of [-1, 1]) box(H, .06, .016, .02, o.hair || shade(sk, -.35), s * .05, .215, .13, NS); // the brows
      box(H, .06, .012, .015, shade(sk, -.3), 0, .085, .14, NS); // the mouth
      face(.18, .135, .048, 'round');
    } else {
      const hm = o.metal || '#b4822e', cr = o.crest || '#c83a2a';
      blob(H, .15, .15, .15, sk, 0, .16, 0); blob(H, .175, .16, .18, hm, 0, .2, -.005);
      for (const s of [-1, 1]) { const g = box(H, .045, .17, .1, hm, s * .1, .1, .11); g.rotation.y = -s * .35; } // the cheek guards
      box(H, .04, .12, .03, '#140f18', 0, .14, .175, NS); box(H, .12, .03, .03, '#140f18', 0, .19, .175, NS); // the T-slit
      band(H, .175, .015, shade(hm, .25), 0, .19, 0, PI / 2); blob(H, .04, .05, .2, shade(hm, -.1), 0, .37, -.02);
      for (let i = 0; i < 7; i++) cone(H, .035, .2, i % 2 ? cr : shade(cr, -.12), 0, .44 - Math.abs(i - 2) * .015, .17 - i * .065, 4).rotation.x = -.5 - i * .14; // the crest, front to back
      face(.17, .16, .045);
    }
  } else if (k === 'helm' || k === 'mask') {
    blob(H, .15, .15, .15, sk, 0, .16, 0); const hm = o.metal || '#b4822e';
    blob(H, .17, .14, .17, hm, 0, .22, 0); for (const s of [-1, 1]) box(H, .05, .16, .12, hm, s * .13, .12, .04); box(H, .05, .1, .05, hm, 0, .14, .16);
    band(H, .17, .015, shade(hm, .25), 0, .16, 0, PI / 2); rivets(H, 6, .17, .19, 0, shade(hm, .35), .015, 2.6, -1.3);
    if (k === 'mask') { blob(H, .13, .14, .05, '#e8e0c8', 0, .15, .14); for (const s of [-1, 1]) box(H, .04, .02, .02, '#1a1418', s * .05, .18, .19, NS); }
    face(.17, .155, .05);
  } else if (k === 'hood') {
    blob(H, .13, .14, .13, sk, 0, .15, 0); blob(H, .2, .2, .2, o.cloth || '#3a3040', 0, .19, -.06); cone(H, .14, .2, o.cloth || '#3a3040', 0, .38, -.1, 6).rotation.x = -.5;
    blob(H, .13, .12, .04, '#140f18', 0, .15, .155); band(H, .13, .022, shade(o.cloth || '#3a3040', .18), 0, .16, .15, 0); eyes(r, H, [-.045, .045], .16, .19, .032, .024, o.eye || '#ffcf4a', o.glow || '#ffcf4a', 0, 'gem');
  } else if (k === 'bird') {
    blob(H, .15, .15, .15, sk, 0, .17, 0); seg(H, [0, .16, .12], [0, .08, .34], .05, .01, o.beakC || '#e0a030', 5); for (let i = 0; i < 5; i++) cone(H, .03, .22, o.crest || shade(sk, -.15), 0, .3, -.03 - i * .04, 3).rotation.x = -1 - i * .12; face(.2, .12, .08, 'bead');
  } else if (k === 'insect') {
    blob(H, .15, .14, .17, sk, 0, .16, .02); for (const s of [-1, 1]) { blob(H, .07, .08, .07, o.eye || '#a02020', s * .11, .19, .08); seg(H, [s * .05, .27, .06], [s * .2, .45, .22], .012, .006, shade(sk, -.2), 3); }
    jaw = pivot(H, 0, .08, .12); for (const s of [-1, 1]) seg(jaw, [s * .05, 0, 0], [-s * .02, -.02, .1], .022, .006, shade(sk, -.25), 4); r.dayEyes.length || eyes(r, H, [-.11, .11], .19, .14, .03, .03, o.eye || '#a02020', o.glow || '#ff3a2a', 0, 'gem');
  }
  if (o.hair && k !== 'drowned') { blob(H, .17, .1, .18, o.hair, 0, .27, -.03); for (let i = 0; i < 4; i++) box(H, .08, .28, .04, o.hair, (i - 1.5) * .06, .07, -.13); }
  if (o.horns) for (const s of [-1, 1]) seg(H, [s * .09, .27, -.02], [s * .18, .45, -.12], .035, .006, o.hornC || '#e6d6aa', 5);
  return jaw;
}
export function mkFolk(o) {
  o = Object.assign({ s: 1, skin: '#8a9a6a', cloth: '#5a4a3a', head: 'goblin', body: 'rags', lower: 'legs', weapon: 'club', build: 1 }, o);
  const r = biped(1), { torso, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR, handL } = r;
  const sk = o.skin, c1 = o.cloth, c2 = o.cloth2 || shade(c1, -.15), mt = o.metal || '#b4822e', G = o.build, ld = o.leader ? (o.lead || {}) : null;
  const bodyC = o.body === 'bark' || o.body === 'chitin' || o.body === 'scale' ? o.bodyC || sk : sk;
  // torso: a rounded chest over a waist, hunched if asked
  if (o.hunch) torso.rotation.x = .25;
  blob(torso, .2 * G, .14, .16 * G, o.lower === 'legs' || o.lower === 'goat' || o.lower === 'digi' ? c1 : bodyC, 0, .04, 0);
  blob(torso, .26 * G, .3, .19 * G, bodyC, 0, .36, 0);
  blob(torso, .07 * G, .07, .07 * G, bodyC, 0, .63, 0);
  if (o.body === 'armor' || ld?.metal) { const am = ld?.metal || mt; blob(torso, .28 * G, .24, .21 * G, am, 0, .4, 0); band(torso, .27 * G, .018, shade(am, .25), 0, .2, 0, PI / 2).scale.set(1, .78, 1); rivets(torso, 7, .26 * G, .3, 0, shade(am, .35), .018, 2.4, -1.2); for (let i = 0; i < 7; i++) { const a = (i / 7 - .5) * 4.4; const b = box(torso, .07, .2, .03, i % 2 ? c1 : c2, Math.sin(a) * .2 * G, -.12, Math.cos(a) * .17 * G); b.rotation.set(.2 * Math.cos(a), a, 0); } }
  if (o.body === 'robe' || o.body === 'rags') { blob(torso, .24 * G, .38, .2 * G, c1, 0, -.12, 0); band(torso, .22 * G, .02, c2, 0, .14, 0, PI / 2).scale.set(1, .85, 1); if (o.body === 'rags') for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cone(torso, .06, .22, c2, Math.sin(a) * .24 * G, -.48, Math.cos(a) * .2 * G, 3).rotation.x = PI; } else seam(torso, .5, c2, 0, -.15, .2 * G, 0, 0, 0, .03); }
  if (o.body === 'fur') for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; cone(torso, .1, .22, i % 2 ? c1 : c2, Math.sin(a) * .24 * G, .52, Math.cos(a) * .18 * G, 4).rotation.set(PI + .4 * Math.cos(a), 0, -.4 * Math.sin(a)); }
  if (o.body === 'scale' || o.body === 'chitin') for (let i = 0; i < 4; i++) band(torso, .25 * G - i * .01, .025, shade(bodyC, -.15), 0, .2 + i * .1, 0, PI / 2).scale.set(1, .78, 1);
  if (o.body === 'bark') for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; seg(torso, [Math.sin(a) * .2, -.1, Math.cos(a) * .15], [Math.sin(a + .5) * .22, .6, Math.cos(a + .5) * .16], .05, .04, i % 2 ? sk : shade(sk, -.15), 5); }
  if (o.belt !== false) { blob(torso, .23 * G, .045, .19 * G, o.beltC || '#3a2616', 0, .05, 0); ball(torso, .035, shade(mt, .2), 0, .05, .19 * G, 0, NS); }
  if (o.pauldrons || ld) for (const s of [-1, 1]) { blob(torso, .13, .07, .12, ld?.metal || o.pauldrons || mt, s * .29 * G, .58, 0); rivets(torso, 3, .1, .62, 0, shade(ld?.metal || o.pauldrons || mt, .3), .016, 1.4, s > 0 ? .9 : -2.3); }
  if (o.cape || ld?.cape) { const cp = pivot(torso, 0, .6, -.16 * G); r.cape = cp; blob(cp, .24 * G, .45, .03, ld?.cape || o.cape, 0, -.42, -.04); seam(cp, .44, shade(ld?.cape || o.cape, .2), 0, -.85, -.06, 0, PI / 2, 0, .02); }
  if (o.quiver) { const q = pivot(torso, .12, .45, -.18); q.rotation.z = -.4; tcyl(q, .06, .06, .45, '#5a3418', 0, 0, 0, 6); for (let i = 0; i < 3; i++) cone(q, .02, .1, '#e8e0c8', (i - 1) * .025, .28, 0, 3); }
  // head
  r.jaw = folkHead(r, o);
  if (ld) { if (ld.crest !== false) { const cr = ld.crest || '#c8323c'; blob(r.head, .03, .1, .2, cr, 0, .4, -.02); for (let i = 0; i < 5; i++) cone(r.head, .025, .15, cr, 0, .4, .12 - i * .07, 3).rotation.x = -.3 - i * .15; } if (ld.marks) for (let i = 0; i < 3; i++) seam(torso, .3, ld.marks, 0, .25 + i * .08, .2 * G, 0, PI / 2, 0, .022); }
  // arms
  const arm = (A, E) => {
    const ac = o.body === 'armor' ? mt : o.armC || bodyC;
    ball(A, .085 * G, ac, 0, 0, 0, 0); caps(A, [0, -.02, 0], [0, -.28, 0], .068 * G, .058 * G, ac);
    caps(E, [0, 0, 0], [0, -.28, 0], .058 * G, .048 * G, o.foreC || bodyC); ball(E, .058 * G, o.handC || bodyC, 0, -.31, 0, 0);
    if (o.bracers) band(E, .06 * G, .015, o.bracers, 0, -.2, 0, PI / 2);
    if (o.weapon === 'claws' || o.claws) for (const s of [-1, 0, 1]) cone(E, .014, .12, o.clawC || '#efe5c8', s * .03, -.38, .03, 3, NS).rotation.x = PI - .3;
  };
  arm(armL, elbowL); arm(armR, elbowR);
  // legs: plain, a goat's, or digitigrade (a beast-man's reversed knee)
  const lc = o.legC || (o.body === 'armor' ? c2 : bodyC);
  for (const [Lg, K, i] of [[legL, kneeL, 0], [legR, kneeR, 1]]) {
    const goat = o.lower === 'goat', digi = o.lower === 'digi', cc = goat ? (o.furC || '#5d3f2c') : lc;
    caps(Lg, [0, 0, 0], [0, -.42, 0], .09 * G, .07 * G, cc);
    caps(K, [0, 0, 0], [0, -.4, digi || goat ? -.06 : 0], .07 * G, .05 * G, goat ? shade(cc, -.1) : o.shinC || cc);
    if (goat) blob(K, .055, .04, .07, '#1c1310', 0, -.43, .02); else if (digi) { blob(K, .05, .04, .12, o.footC || shade(cc, -.15), 0, -.43, .05); for (const s of [-1, 0, 1]) cone(K, .012, .06, '#efe6cc', s * .03, -.44, .16, 3, NS).rotation.x = PI / 2; } else blob(K, .06 * G, .04, .11 * G, o.footC || '#3a2a20', 0, -.43, .04);
  }
  if (o.tail) { const t = pivot(r.hip, 0, 0, -.12); r.tailP = t; let p = [0, 0, 0]; for (let i = 0; i < 4; i++) { const q = [0, -.12 - i * .1, -.15 - i * .14]; seg(t, p, q, .06 - i * .012, .05 - i * .012, o.tail, 5); p = q; } }
  if (o.wings) { r.wings = []; for (const s of [-1, 1]) { const sh = pivot(torso, s * .14, .5, -.15); for (let i = 0; i < 4; i++) blob(sh, .45 - i * .06, .02, .08, i % 2 ? o.wings : shade(o.wings, .15), s * (.45 - i * .04), -i * .04, -.05 - i * .1).rotation.y = s * i * .12; r.wings.push({ sh, s }); } }
  if (o.lantern) { const lt = pivot(handL, 0, -.05, .03); tcyl(lt, .02, .02, .15, '#3a2a20', 0, -.07, 0, 4); const gl = ball(lt, .07, o.lantern, 0, -.2, 0, 0, GLOW); (r.noBake ||= []).push(gl); band(lt, .07, .01, '#2a2018', 0, -.2, 0, 0); }
  // weapons
  const W = o.weapon, wm = ld?.metal || o.wMetal || '#d8dce4';
  if (W === 'spear' || W === 'trident' || W === 'staff' || W === 'javelin' || W === 'torch' || W === 'pick' || W === 'hammer' || W === 'sickle') {
    const g = pivot(handR, 0, 0, 0); r.wpn = g; const len = W === 'javelin' ? 1.5 : W === 'torch' ? .8 : W === 'sickle' ? .55 : 2;
    const shaft = tcyl(g, .025, .025, len, '#6a4a2a', 0, 0, len * .15, 5); shaft.rotation.x = PI / 2;
    if (W === 'spear' || W === 'javelin') { cone(g, .06, .3, wm, 0, 0, len * .65 + .12, 4).rotation.x = PI / 2; band(g, .03, .012, shade(mt, .2), 0, 0, len * .63, 0); }
    if (W === 'trident') { for (const x of [-.1, 0, .1]) cone(g, .03, .26, mt, x, 0, 1.42, 4).rotation.x = PI / 2; box(g, .24, .03, .03, mt, 0, 0, 1.28); }
    if (W === 'staff') { const gl = ball(g, .09, o.glowC || '#9fe8ff', 0, 0, 1.33, 1, GLOW); (r.noBake ||= []).push(gl); band(g, .08, .015, mt, 0, 0, 1.33, PI / 2); }
    if (W === 'torch') { const f = cone(g, .08, .25, '#ff8a2a', 0, 0, .58, 5, GLOW); f.rotation.x = PI / 2; (r.noBake ||= []).push(f); }
    if (W === 'pick') { seg(g, [0, -.25, len * .64], [0, .25, len * .66], .03, .012, wm, 4); }
    if (W === 'hammer') { blob(g, .12, .12, .18, wm, 0, 0, len * .64); band(g, .12, .02, shade(wm, .2), 0, 0, len * .64, PI / 2); }
    if (W === 'sickle') { for (let i = 0; i < 5; i++) { const a = i / 4 * 2.2; seg(g, [0, Math.sin(a) * .2, len * .55 + Math.cos(a) * .2 - .2], [0, Math.sin(a + .45) * .2, len * .55 + Math.cos(a + .45) * .2 - .2], .022, .012, wm, 3); } }
    glint(r, g, 0, 0, len * .7, .6);
  } else if (W === 'sword' || W === 'dagger') { const g = pivot(handR, 0, 0, 0); r.wpn = g; const L = W === 'dagger' ? .55 : 1; box(g, .045, .045, .18, '#3a2618', 0, 0, .02); box(g, .2, .04, .05, mt, 0, 0, .12); box(g, .075, .022, .5 * L, wm, 0, 0, .14 + .25 * L); cone(g, .05, .14, wm, 0, 0, .16 + .5 * L, 4, NS).rotation.x = PI / 2; glint(r, g, 0, 0, .7 * L, .6); }
  else if (W === 'club' || W === 'axe') { const g = pivot(handR, 0, 0, 0); r.wpn = g; const sh = tcyl(g, .035, .03, 1, '#5a3a22', 0, 0, .35, 5); sh.rotation.x = PI / 2; if (W === 'club') { blob(g, .12, .12, .26, '#7a5232', 0, 0, .8); for (let i = 0; i < 5; i++) cone(g, .025, .08, '#d8d0b8', Math.sin(i * 2.4) * .11, Math.cos(i * 2.4) * .11, .72 + i * .04, 3).rotation.z = i * 2.4; } else { for (const s of [-1, 1]) blob(g, .02, .16, .13, wm, 0, s * .12, .78); band(g, .035, .015, mt, 0, 0, .7, 0); } glint(r, g, 0, 0, .85, .7); }
  else if (W === 'bow') { const bw = pivot(handL, 0, 0, .02); r.bow = bw; for (let i = 0; i < 6; i++) { const a0 = (i / 6 - .5) * 2.1, a1 = ((i + 1) / 6 - .5) * 2.1; seg(bw, [0, Math.sin(a0) * .55, Math.cos(a0) * .2], [0, Math.sin(a1) * .55, Math.cos(a1) * .2], .022, .022, o.bowC || '#d8d0b8', 5); } box(bw, .01, 1, .01, '#e8e2d4', 0, 0, .1, NS); glint(r, bw, 0, 0, .3, .6); }
  else if (W === 'sling' || W === 'net' || W === 'whip') { const g = pivot(handR, 0, 0, 0); r.wpn = g; if (W === 'net') { for (let i = 0; i < 4; i++) seam(g, .4, '#d8c8a0', (i - 1.5) * .08, -.1, .1, PI / 2.5, 0, 0, .012); for (let i = 0; i < 4; i++) seam(g, .35, '#d8c8a0', 0, -.05 - i * .07, .1, 0, 0, PI / 2, .012); } else { let p = [0, 0, 0]; for (let i = 0; i < 5; i++) { const q = [0, -.1 - i * .08, .05 + i * .03]; seg(g, p, q, .012, .01, W === 'whip' ? '#5a3418' : '#a8865a', 3); p = q; } if (W === 'sling') ball(g, .05, '#8a7b62', p[0], p[1], p[2], 0); } }
  if (o.shield) {
    const sh = pivot(elbowL, -.06, -.14, .1); sh.rotation.set(.3, 0, 0); const sc = o.shieldC || mt;
    if (o.shield === 'tower') { blob(sh, .3, .55, .05, sc, 0, 0, 0); band(sh, .26, .02, shade(sc, .25), 0, 0, .04, 0).scale.set(1, 1.9, 1); }
    else if (o.shield === 'pelta') { for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.6; blob(sh, .12, .14, .04, sc, Math.sin(a) * .22, Math.cos(a) * .12, 0); } }
    else { const R = o.shield === 'buckler' ? .22 : .36; const d = tcyl(sh, R, R, .05, sc, 0, 0, 0, 12); d.rotation.x = PI / 2; band(sh, R * .95, .02, shade(sc, .25), 0, 0, .03, 0); if (o.shieldF) { const f = tcyl(sh, R * .6, R * .6, .02, o.shieldF, 0, 0, .035, 10); f.rotation.x = PI / 2; } ball(sh, .06, shade(sc, .2), 0, 0, .05, 0); rivets(sh, 8, R * .82, 0, .035, shade(sc, .35), .016, TAU, 0, 'z'); }
    r.shield = sh;
  }
  const st = W;
  r.gait = o.gaitR ?? 9; r.stride = o.stride ?? .55;
  r.guard = o.shield ? { aLx: -.5, aLz: .32, eL: -.9, aRx: -.15, aRz: .12, eR: -.35, hRx: 1, tX: .04, swing: .3 }
    : st === 'spear' || st === 'trident' || st === 'staff' || st === 'javelin' ? { aLx: -.6, aLz: .1, eL: -.6, aRx: -.4, aRz: .1, eR: -.8, hRx: 1.5, tX: .06, swing: .2 }
    : st === 'bow' ? { aLx: -.2, aLz: .1, eL: -.3, aRx: -.1, aRz: .1, eR: -.3, hRx: .3, tX: .02, swing: .4 }
    : { aLx: -.25, aLz: .18, eL: -.5, aRx: -.25, aRz: .15, eR: -.5, hRx: .8, tX: .1 + (o.hunch ? .15 : 0), swing: .6 };
  r.windupPose = folkWind(st); r.attackPose = folkAtk(st);
  r.kind = 'folk'; r.o = o;
  nightKit(r, o.glow || '#ffcf4a', .55 * G, r.body, 1.5);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.15) : 1), [[sk, o.skinTile || 'skin'], [c1, o.clothTile || 'cloth'], [c2, o.clothTile || 'cloth'], [mt, 'metal'], [ld?.metal, 'metal'], [o.hair, 'cloth'], [o.furC, 'fur'], [o.bodyC, o.bodyTile || null], [o.beltC || '#3a2616', 'leather'], [o.cape, 'cloth'], [ld?.cape, 'cloth'], [o.shieldC, 'metal'], [o.tail, o.tailTile || 'scale'], [o.capC, 'skin'], [wm, 'metal']].concat(o.dress || []));
}
function folkWind(w) {
  return (r, wu, pure) => {
    const n = pure ? 0 : Math.sin(r.t * 50) * .05 * wu;
    if (w === 'spear' || w === 'trident' || w === 'javelin') return { hipY: .84, lL: -.45, lR: .35, kL: .25, kR: .35, aLx: -1.2, aLz: .2, eL: -.4, aRx: -.9 + n, aRz: .3, eR: -1.6, hRx: 1.7, tX: -.08, tY: .45, nX: -.1, nY: -.3 };
    if (w === 'bow') return { hipY: .86, lL: -.3, lR: .3, aLx: -1.55, aLz: .05, eL: 0, aRx: -1.6, aRz: .3, eR: -1.9 + n, tY: .7, nY: -.6, tX: 0 };
    if (w === 'sling' || w === 'net') return { hipY: .86, lL: -.3, lR: .35, aLx: -.8, aLz: .3, eL: -.4, aRx: -2.9 + Math.sin(r.t * 22) * .4, aRz: .5, eR: -.3, tY: .4, tX: -.05 };
    if (w === 'staff' || w === 'torch') return { hipY: .86, lL: -.3, lR: .3, aLx: -2.2, aLz: .3, eL: -.3, aRx: -2.4 + n, aRz: -.3, eR: -.3, tX: -.15, nX: -.25 };
    if (w === 'claws' || w === 'none') return { hipY: .82, lL: -.4, lR: .3, kL: .3, kR: .35, aLx: -2.3, aLz: .6, eL: -.6, aRx: -2.4 + n, aRz: -.5, eR: -.6, tX: -.2, nX: -.2, jaw: .4 };
    return { hipY: .84, lL: -.4, lR: .3, kL: .25, kR: .35, aLx: -1.0, aLz: .5, eL: -1, aRx: -2.8 + n, aRz: .35, eR: -.5, hRx: .5, tX: -.15, tY: .5, nX: -.1, nY: -.35, jaw: .3 };
  };
}
function folkAtk(w) {
  return (r, at, W) => {
    const c = ease((at - .02) / .3), c2 = ease((at - .55) / .45);
    let P;
    if (w === 'spear' || w === 'trident' || w === 'javelin') P = toward(W, { hipY: .8, lL: -.7, lR: .5, kL: .4, aLx: -.6, aRx: -1.5, aRz: 0, eR: -.05, hRx: 1.55, tX: .3, tY: -.3, nY: .2 }, c);
    else if (w === 'bow') P = toward(W, { eR: -.3, aRx: -1.2, tY: .5 }, c);
    else if (w === 'sling' || w === 'net' || w === 'staff' || w === 'torch') P = toward(W, { aRx: -1, aRz: -.1, eR: -.1, tX: .25, tY: -.3, aLx: -1.2 }, c);
    else if (w === 'claws' || w === 'none') P = toward(W, { hipY: .78, lL: -.6, lR: .5, kL: .5, aLx: -.9, aLz: .1, eL: -.1, aRx: -.8, aRz: -.1, eR: -.1, tX: .45, nX: .2, jaw: .6 }, c);
    else P = toward(W, { hipY: .78, lL: -.65, lR: .5, kL: .5, kR: .3, aLx: -.6, aRx: -.35, aRz: -.25, eR: -.1, hRx: 1.35, tX: .4, tY: -.45, nX: .15, nY: .3 }, c);
    return toward(P, { hipY: .86, tX: .15, tY: -.2 }, c2 * .5);
  };
}
export function animFolk(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = bipedBase(r, dt, st), F = st.feat || st.mab, k = st.featK ?? 0, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  if (r.jaw) P.jaw = Math.max(0, Math.sin(r.t * 1.3)) * .06;
  if (F === 'slam' || F === 'stomp') Object.assign(P, go ? { hipY: .7, aLx: -.6, aRx: -.6, eL: -.1, eR: -.1, tX: .55, kL: .6, kR: .6 } : { hipY: .9 + .05 * k, aLx: -2.9 * k, aRx: -2.9 * k, eL: -.3, eR: -.3, tX: -.25 * k, nX: -.3 * k });
  if (F === 'spin') { Object.assign(P, { aLx: -1.4, aLz: 1.3, aRx: -1.4, aRz: -1.3, eL: -.1, eR: -.1 }); r.body.rotation.y = go ? r.body.rotation.y + dt * 22 : r.body.rotation.y * (1 - damp(dt, .001)); }
  else if (r.body.rotation.y) r.body.rotation.y *= 1 - damp(dt, .001);
  if (F === 'summon' || F === 'rally' || F === 'breath' || F === 'gaze' || F === 'howl' || F === 'roar' || F === 'hex') Object.assign(P, { aLx: -2.6, aLz: .5, aRx: -2.6, aRz: -.5, eL: -.2, eR: -.2, tX: -.25, nX: -.35, jaw: .7 });
  if (F === 'wall' || F === 'guard') Object.assign(P, { aLx: -1.3, aLz: .1, eL: -1.3, hipY: .8, kL: .4, kR: .4, tX: .15 });
  if (st.lurk) Object.assign(P, { hipY: .5, kL: 2, kR: 2, lL: -1.4, lR: -1.4, tX: .7, aLx: -.5, aRx: -.5 });
  layer(r, P, ph, r.windupPose, r.attackPose);
  applyBiped(r, P, st, dt);
  if (r.tailP) r.tailP.rotation.y = Math.sin(r.t * 2) * .3;
  if (r.wings) { r.wp = (r.wp || 0) + dt * (st.fly ? 8 : 1.5); for (const { sh, s } of r.wings) sh.rotation.set(-.2, s * .3, s * (st.fly ? Math.sin(r.wp) * .7 + .2 : -.3 + Math.sin(r.wp) * .05)); }
  tick(r, dt, ph);
}

// ================================================================== GOLEM: built things (stone, bronze, clay, pottery, hollow armour, obsidian, coral)
// o: {s, mat ('stone'|'bronze'|'clay'|'pot'|'hollow'|'obsidian'|'coral'|'bone'), c, d, core (glow colour), arms ('fists'|'blades'|'hammer'|'shield'),
//    build, head ('rock'|'helm'|'none'|'mask'|'jar'), moss, vents}
export function mkGolem(o) {
  o = Object.assign({ s: 1, mat: 'stone', c: '#8a8278', arms: 'fists', build: 1.25, head: 'rock' }, o);
  o.d ??= shade(o.c, -.15); o.l ??= shade(o.c, .15);
  const r = biped(1), { torso, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, head } = r, { c, d, l } = o, G = o.build, M = o.mat, ld = o.leader ? (o.lead || {}) : null;
  const tile = { stone: 'stone', obsidian: 'stone', bronze: 'metal', hollow: 'metal', clay: 'hide', pot: 'skin', coral: 'shell', bone: 'bone' }[M] || 'stone';
  // body: hollow armour shows only plates over darkness; a pot is a round amphora belly; the rest are heavy rounded masses
  if (M === 'pot') { blob(torso, .34 * G, .4, .34 * G, c, 0, .3, 0); band(torso, .3 * G, .025, d, 0, .55, 0, PI / 2); band(torso, .33 * G, .02, d, 0, .2, 0, PI / 2); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; seam(torso, .14, '#1a1418', Math.sin(a) * .34 * G, .32, Math.cos(a) * .34 * G, 0, a, 0, .02); } tcyl(torso, .12, .16, .14, c, 0, .7, 0, 10); band(torso, .14, .03, d, 0, .77, 0, PI / 2); for (const s of [-1, 1]) band(torso, .1, .025, c, s * .22, .6, 0, 0).rotation.y = PI / 2; }
  else if (M === 'hollow') { blob(torso, .27 * G, .28, .2 * G, c, 0, .38, 0); band(torso, .26 * G, .02, l, 0, .2, 0, PI / 2).scale.set(1, .8, 1); rivets(torso, 9, .26 * G, .4, 0, l, .02, 2.6, -1.3); const dark = blob(torso, .18 * G, .1, .1, '#0c0810', 0, .66, 0, 0, NS); for (let i = 0; i < 7; i++) { const a = (i / 7 - .5) * 4.4; const b = box(torso, .07, .22, .03, i % 2 ? c : d, Math.sin(a) * .2 * G, -.12, Math.cos(a) * .17 * G); b.rotation.set(.2 * Math.cos(a), a, 0); } }
  else { blob(torso, .3 * G, .32, .24 * G, c, 0, .38, 0); blob(torso, .22 * G, .16, .18 * G, d, 0, .04, 0); blob(torso, .2 * G, .18, .12, l, 0, .42, .14);
    if (M === 'stone' || M === 'obsidian') for (let i = 0; i < 6; i++) blob(torso, .09, .07, .08, i % 2 ? d : l, Math.sin(i * 2.1) * .26 * G, .25 + (i % 3) * .14, Math.cos(i * 2.1) * .2 * G, 0, NS);
    if (M === 'bronze') { band(torso, .3 * G, .022, l, 0, .2, 0, PI / 2).scale.set(1, .8, 1); band(torso, .3 * G, .022, l, 0, .52, 0, PI / 2).scale.set(1, .8, 1); rivets(torso, 9, .3 * G, .36, 0, l, .022, 2.6, -1.3); seam(torso, .5, d, 0, .38, .24 * G, PI / 2, 0, 0, .02); }
    if (M === 'clay') for (let i = 0; i < 5; i++) seam(torso, .3, '#2a1a12', (i - 2) * .1, .38, .23 * G, 0, 0, .3 * (i - 2), .015);
    if (M === 'coral') for (let i = 0; i < 7; i++) { const a = i * 1.7; seg(torso, [Math.sin(a) * .22, .45 + (i % 3) * .08, Math.cos(a) * .15], [Math.sin(a) * .36, .75 + (i % 2) * .15, Math.cos(a) * .22], .03, .015, i % 2 ? o.coralC || '#e86a6a' : shade(o.coralC || '#e86a6a', .15), 4); }
    if (M === 'bone') for (let i = 0; i < 4; i++) band(torso, .26 * G - i * .02, .03, l, 0, .2 + i * .1, .02, PI / 2).scale.set(1, .7, 1);
  }
  if (o.core) { const cg = ball(torso, .085, o.core, 0, .42, (M === 'pot' ? .34 : .25) * G, 1, GLOW); (r.noBake ||= []).push(cg); r.coreGlow = cg; band(torso, .09, .018, d, 0, .42, (M === 'pot' ? .33 : .24) * G, 0); }
  if (o.vents) for (const s of [-1, 1]) { const v = cone(torso, .05, .14, o.core || '#ff8a2a', s * .2 * G, .66, -.08, 4, GLOW); (r.noBake ||= []).push(v); }
  if (o.moss) for (let i = 0; i < 4; i++) blob(torso, .14, .04, .12, o.moss, Math.sin(i * 1.9) * .18, .66, Math.cos(i * 1.9) * .1, 0, NS);
  // head
  const hk = o.head; let jaw = null;
  if (hk === 'rock') { blob(head, .16, .13, .15, c, 0, .12, .04); blob(head, .18, .05, .1, d, 0, .18, .1); eyes(r, head, [-.06, .06], .13, .17, .05, .025, o.eye || '#ffb03a', o.glow || o.core || '#ffcf4a', 0, 'gem'); }
  else if (hk === 'helm' || hk === 'mask') { blob(head, .15, .16, .15, M === 'hollow' ? c : l, 0, .14, 0); blob(head, .17, .1, .17, c, 0, .22, -.01); band(head, .16, .015, l, 0, .14, 0, PI / 2); box(head, .2, .025, .04, '#0c0810', 0, .15, .14, NS); eyes(r, head, [-.05, .05], .15, .16, .035, .02, o.eye || '#7dffd8', o.glow || o.core || '#7dffd8', 0, 'gem'); if (hk === 'helm') for (let i = 0; i < 5; i++) cone(head, .03, .12, o.crest || '#c8323c', 0, .32, .1 - i * .06, 3).rotation.x = -.3 - i * .2; }
  else if (hk === 'jar') { tcyl(head, .1, .13, .18, c, 0, .12, 0, 10); band(head, .12, .02, d, 0, .2, 0, PI / 2); box(head, .14, .03, .02, '#1a1418', 0, .14, .13, NS); eyes(r, head, [-.04, .04], .12, .13, .03, .03, '#1a1418', o.glow || '#ffcf4a', 0, 'bead'); }
  else if (hk === 'none') { r.dayEyes.length || eyes(r, torso, [-.05, .05], .7, .05, .035, .02, '#0c0810', o.glow || '#7dffd8', 0, 'gem'); }
  r.jaw = jaw;
  // arms: long and heavy, fists bigger than a head
  const arm = (A, E, s) => {
    ball(A, .12 * G, d, 0, 0, 0, 1); blob(A, .14 * G, .1, .14 * G, c, 0, .04, 0);
    caps(A, [0, -.02, 0], [0, -.3, 0], .1 * G, .085 * G, c); caps(E, [0, 0, 0], [0, -.3, 0], .085 * G, .08 * G, l);
    if (M === 'bronze' || M === 'hollow') { band(A, .1 * G, .015, l, 0, -.15, 0, PI / 2); band(E, .085 * G, .015, d, 0, -.12, 0, PI / 2); }
    const fist = o.arms === 'blades' ? null : blob(E, .13 * G, .12 * G, .13 * G, d, 0, -.38, 0);
    if (o.arms === 'blades') { cone(E, .06, .55, o.bladeC || '#2a1a3a', 0, -.55, 0, 4).rotation.x = PI; }
    if (fist && (M === 'stone' || M === 'obsidian')) for (let i = 0; i < 3; i++) cone(E, .03, .08, l, (i - 1) * .06, -.44, .1, 3, NS).rotation.x = PI / 2;
  };
  arm(armL, elbowL, -1); arm(armR, elbowR, 1);
  if (o.arms === 'hammer') { const g = pivot(r.handR, 0, -.05, 0); r.wpn = g; const sh = tcyl(g, .035, .03, 1.1, '#5a3a22', 0, 0, .4, 5); sh.rotation.x = PI / 2; blob(g, .17, .17, .24, o.hammerC || d, 0, 0, .95); band(g, .17, .02, l, 0, 0, .95, PI / 2); glint(r, g, 0, 0, .95, .7); }
  if (o.arms === 'shield') { const sh = pivot(elbowL, -.08, -.18, .12); r.shield = sh; blob(sh, .34, .6, .06, c, 0, 0, 0); band(sh, .3, .025, l, 0, 0, .05, 0).scale.set(1, 1.9, 1); rivets(sh, 8, .28, 0, .05, l, .02, TAU, 0, 'z'); }
  for (const [Lg, K] of [[legL, kneeL], [legR, kneeR]]) { caps(Lg, [0, 0, 0], [0, -.42, 0], .12 * G, .1 * G, c); caps(K, [0, 0, 0], [0, -.4, 0], .1 * G, .09 * G, d); blob(K, .12 * G, .06, .15 * G, d, 0, -.43, .04); }
  if (ld) { // a leader: a crown of the same stuff, a brighter core, marked plates
    const cc = ld.crest || shade(c, .25); for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2; cone(head, .04, .2, cc, Math.sin(a) * .13, .28, Math.cos(a) * .05, 4).rotation.z = -a * .4; }
    if (ld.marks) for (let i = 0; i < 3; i++) seam(torso, .35, ld.marks, 0, .25 + i * .1, .25 * G, 0, PI / 2, 0, .025);
    if (ld.metal) for (const s of [-1, 1]) { blob(torso, .16, .09, .15, ld.metal, s * .34 * G, .62, 0); rivets(torso, 3, .12, .67, 0, shade(ld.metal, .3), .018, 1.4, s > 0 ? .9 : -2.3); }
  }
  r.gait = o.gaitR ?? 6; r.stride = .4; r.robeLim = 0;
  r.guard = o.arms === 'shield' ? { aLx: -.5, aLz: .32, eL: -.9, aRx: -.15, aRz: .2, eR: -.35, hRx: .8, tX: .12, swing: .25 } : { aLx: -.15, aLz: .28, eL: -.35, aRx: -.15, aRz: -.28, eR: -.35, hRx: .8, tX: .12, swing: .35 };
  r.windupPose = folkWind(o.arms === 'blades' ? 'claws' : 'club'); r.attackPose = folkAtk(o.arms === 'blades' ? 'claws' : 'club');
  r.kind = 'golem'; r.o = o;
  nightKit(r, o.glow || o.core || '#ffcf4a', .6 * G, r.body, 1.5);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.18) : 1), [[c, tile], [d, tile], [l, tile], [o.moss, 'moss'], [o.coralC, 'shell'], [ld?.metal, 'metal'], [o.hammerC, 'metal']].concat(o.dress || []));
}
export function animGolem(r, dt, st) {
  animFolk(r, dt, st);
  if (r.coreGlow) r.coreGlow.scale.setScalar(1 + Math.sin(r.t * 3) * .12 + (st.windup != null && st.windup >= 0 ? .4 : 0));
}

// ================================================================== WRAITH: floating spirits (hooded, cloaked, tattered, no legs)
// o: {s, c cloak, d, glow, face ('skull'|'void'|'mask'|'woman'|'flame'), hands ('claws'|'chains'|'scythe'|'lantern'|'urn'), tatters, hover, crown, horns}
export function mkWraith(o) {
  o = Object.assign({ s: 1, c: '#3a3448', face: 'void', hands: 'claws', tatters: 9, hover: .5, glow: '#9ff0ff' }, o);
  o.d ??= shade(o.c, -.12); o.l ??= shade(o.c, .14);
  const r = rigBase(o.hover + .55), { body } = r, { c, d, l } = o, ld = o.leader ? (o.lead || {}) : null;
  // cloak: a bell narrowing to a hood; tatters hang in a ring and stream back while moving
  blob(body, .3, .42, .26, c, 0, .1, 0); cone(body, .38, .7, d, 0, -.35, 0, 9).rotation.x = PI; band(body, .3, .02, l, 0, .12, 0, PI / 2).scale.set(1, .85, 1);
  r.tat = []; for (let i = 0; i < o.tatters; i++) { const a = i / o.tatters * TAU, p = pivot(body, Math.sin(a) * .26, -.55, Math.cos(a) * .22); cone(p, .07, .38, i % 2 ? c : d, 0, -.15, 0, 3).rotation.x = PI; r.tat.push({ p, a }); }
  const neck = pivot(body, 0, .48, .02); r.neck = neck; const H = pivot(neck, 0, 0, 0); r.head = neck;
  blob(H, .22, .24, .22, c, 0, .08, -.03); cone(H, .14, .22, c, 0, .32, -.1, 6).rotation.x = -.6; band(H, .18, .02, l, 0, .02, .05, 0).scale.set(1, 1.2, 1);
  const fk = o.face;
  if (fk === 'skull') { blob(H, .12, .13, .1, '#e6dec8', 0, .05, .1); for (const s of [-1, 1]) box(H, .045, .04, .02, '#231c20', s * .045, .07, .19, NS); eyes(r, H, [-.045, .045], .07, .2, .025, .025, o.glow, o.glow, 0, 'gem'); }
  else if (fk === 'mask') { blob(H, .12, .14, .04, o.maskC || '#e8e0c8', 0, .05, .15); for (const s of [-1, 1]) box(H, .04, .015, .02, '#1a1418', s * .045, .08, .19, NS); box(H, .05, .012, .02, '#1a1418', 0, -.02, .19, NS); eyes(r, H, [-.045, .045], .08, .195, .03, .015, '#1a1418', o.glow, 0, 'gem'); }
  else if (fk === 'woman') { blob(H, .11, .13, .1, o.skinC || '#c8c0d8', 0, .04, .09); for (let i = 0; i < 6; i++) seg(H, [(i - 2.5) * .05, .14, .02], [(i - 2.5) * .08, -.35, -.06], .02, .01, o.hair || '#1a1420', 3); eyes(r, H, [-.04, .04], .06, .18, .03, .02, o.glow, o.glow, 0, 'gem'); }
  else if (fk === 'flame') { const f = cone(H, .1, .3, o.glow, 0, .12, .05, 6, GLOW); (r.noBake ||= []).push(f); r.flame = f; eyes(r, H, [-.04, .04], .06, .15, .03, .025, '#1a1418', '#1a1418', 0, 'bead'); }
  else { blob(H, .14, .15, .06, '#0c0810', 0, .04, .1, 1, NS); eyes(r, H, [-.05, .05], .06, .16, .035, .022, o.glow, o.glow, 0, 'gem'); }
  if (o.crown) for (let i = 0; i < 5; i++) cone(H, .02, .12, o.crown, (i - 2) * .05, .26, .04, 3);
  if (o.horns) for (const s of [-1, 1]) seg(H, [s * .1, .2, -.04], [s * .22, .36, -.16], .03, .006, o.horns, 4);
  // arms: long sleeves ending in what this spirit carries
  r.arms = []; for (const s of [-1, 1]) { const A = pivot(body, s * .28, .3, .02), E = pivot(A, 0, -.3, 0); caps(A, [0, 0, 0], [0, -.3, 0], .08, .06, c); cone(A, .12, .22, d, 0, -.22, 0, 5).rotation.x = PI; caps(E, [0, 0, 0], [0, -.26, 0], .03, .025, o.armC || '#9a94a8'); r.arms.push({ A, E, s });
    if (o.hands === 'claws' || o.hands === 'chains' || o.hands === 'lantern' || o.hands === 'urn') for (const k of [-1, 0, 1]) cone(E, .012, .14, '#e6dec8', k * .025, -.34, .02, 3, NS).rotation.x = PI - .3;
    if (o.hands === 'chains') { let p = [0, -.3, 0]; for (let i = 0; i < 4; i++) { const q = [s * .03, -.38 - i * .1, .02 * i]; band(E, .03, .01, '#7a7a88', q[0], q[1], q[2], i % 2 ? 0 : PI / 2); p = q; } blob(E, .06, .06, .06, '#5a5a68', s * .03, -.8, .08); }
  }
  const [AL, AR] = r.arms;
  if (o.hands === 'scythe') { const g = pivot(AR.E, 0, -.3, 0); r.wpn = g; seg(g, [0, -.4, 0], [0, .9, 0], .022, .022, '#3a2a20', 5); for (let i = 0; i < 6; i++) { const a = i / 5 * 1.6; seg(g, [0, .88, i ? Math.sin(a - .32) * .6 : 0], [0, .88 - (1 - Math.cos(a)) * .3, Math.sin(a) * .6], .03, .02, '#c8ccd8', 3); } glint(r, g, 0, .8, .4, .7); }
  if (o.hands === 'lantern' || o.hands === 'urn') { const g = pivot(AL.E, 0, -.32, .04); if (o.hands === 'lantern') { const gl = ball(g, .08, o.glow, 0, -.12, 0, 0, GLOW); (r.noBake ||= []).push(gl); band(g, .08, .01, '#2a2018', 0, -.12, 0, 0); band(g, .08, .01, '#2a2018', 0, -.12, 0, PI / 2); } else { blob(g, .1, .12, .1, '#7a4a2a', 0, -.12, 0); band(g, .07, .015, '#2a1a12', 0, -.04, 0, PI / 2); } }
  if (ld) { // a leader: a crown or broken halo, a longer cloak with a gilt hem, a chain of office
    const cc = ld.crest || '#e8c060'; for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.4; cone(H, .025, .16, cc, Math.sin(a) * .16, .3, Math.cos(a) * .06 - .02, 3).rotation.z = -a * .3; }
    band(body, .36, .025, cc, 0, -.95, 0, PI / 2); for (let i = 0; i < 6; i++) band(body, .035, .01, cc, Math.sin(i / 5 * 2.4 - 1.2) * .26, .22 - Math.cos(i / 5 * 2.4 - 1.2) * .1, .2, 0);
  }
  r.kind = 'wraith'; r.o = o; r.hoverY = o.hover;
  nightKit(r, o.glow, .6, body, .2, 6);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.2) : 1), [[c, 'ghost'], [d, 'ghost'], [l, 'cloth'], [o.maskC, 'bone'], ['#e6dec8', 'bone']].concat(o.dress || []));
}
export function animWraith(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const mv = st.moving ? 1 : 0; r.gw += (mv - r.gw) * damp(dt, .01);
  const F = st.feat || st.mab, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  r.body.position.y = r.bodyH + Math.sin(r.t * 1.7) * .08 + (st.lurk ? -.5 : 0);
  let bx = r.gw * .35, nx = 0, a1 = -.3 - r.gw * .3, a2 = .3, z = .35;
  if (ph.wu >= 0) { a1 = lerp(a1, -2.4, ph.wu); a2 = lerp(a2, .2, ph.wu); bx = lerp(bx, -.25, ph.wu); nx = -.2 * ph.wu; }
  if (ph.at >= 0) { const c1 = ease(ph.at / .3), c2 = ease((ph.at - .5) / .5); a1 = lerp(lerp(-2.4, -.8, c1), -.3, c2); bx = lerp(lerp(-.25, .45, c1), .1, c2); z = .1; }
  if (F) { a1 = go ? -1.6 : -2.6; z = go ? 1 : .6; nx = -.3; }
  if (st.flinch) bx -= st.flinch * 1.1;
  r.body.rotation.x = bx; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : Math.sin(r.t * 1.1) * .05; r.neck.rotation.x = nx;
  for (const { A, E, s } of r.arms) { A.rotation.set(a1 + Math.sin(r.t * 2 + s) * .1, 0, s * z); E.rotation.x = a2; }
  for (const { p, a } of r.tat) { p.rotation.x = Math.cos(a) * .2 - r.gw * .7 * Math.max(0, -Math.cos(a)) + Math.sin(r.t * 4 + a * 3) * .15; p.rotation.z = Math.sin(r.t * 3 + a * 2) * .15; }
  if (r.flame) r.flame.scale.set(1, 1 + Math.sin(r.t * 9) * .15, 1);
  tick(r, dt, ph);
}

// ================================================================== BLOB: oozes, lava, tar, gas sacs, whirls of dust or sparks
// o: {s, kind ('ooze'|'magma'|'tar'|'gas'|'whirl'|'mud'), c, d, core, eyes (n), bits (debris colour), tendrils}
export function mkBlob(o) {
  o = Object.assign({ s: 1, kind: 'ooze', c: '#6aa04a', eyesN: 2 }, o);
  o.d ??= shade(o.c, -.15); o.l ??= shade(o.c, .18);
  const K = o.kind, float = K === 'gas' || K === 'whirl', r = rigBase(float ? .9 : 0), { body } = r, { c, d, l } = o, ld = o.leader ? (o.lead || {}) : null;
  const core = pivot(body, 0, float ? 0 : .38, 0); r.core = core;
  if (K === 'whirl') { r.spin = []; for (let i = 0; i < 6; i++) { const p = pivot(core, 0, -.5 + i * .2, 0); const rr = .14 + i * .07; band(p, rr, .05, i % 2 ? c : d, 0, 0, 0, PI / 2).scale.set(1, 1, 1.4); for (let k = 0; k < 3; k++) blob(p, .05, .03, .04, o.bits || l, Math.sin(k * 2.1) * rr, 0, Math.cos(k * 2.1) * rr, 0, NS); r.spin.push(p); } eyes(r, core, [-.08, .08], .45, .3, .05, .03, o.eye || '#1a1418', o.glow || '#ffcf4a', 0, 'gem'); }
  else if (K === 'gas') { blob(core, .42, .38, .42, c, 0, 0, 0); blob(core, .3, .1, .3, d, 0, -.3, 0); for (let i = 0; i < 6; i++) blob(core, .07, .06, .07, l, Math.sin(i * 1.05) * .32, .15 + (i % 2) * .1, Math.cos(i * 1.05) * .32, 0, NS); r.tend = []; for (let i = 0; i < (o.tendrils ?? 5); i++) { const a = i / (o.tendrils ?? 5) * TAU, p = pivot(core, Math.sin(a) * .2, -.32, Math.cos(a) * .2); let q = [0, 0, 0]; for (let k = 0; k < 3; k++) { const n = [0, -.18 * (k + 1), .03 * k]; seg(p, q, n, .035 - k * .008, .03 - k * .008, d, 4); q = n; } r.tend.push({ p, a }); } eyes(r, core, [-.13, .13], .08, .38, .07, .05, o.eye || '#1a1418', o.glow || '#c8ff60', 0, 'round'); }
  else {
    const R = K === 'mud' ? .5 : .45; blob(core, R, R * .82, R, c, 0, 0, 0); blob(core, R * .95, R * .25, R * .95, d, 0, -R * .55, 0); blob(core, R * .4, R * .25, R * .3, l, -R * .3, R * .45, R * .3, 0, NS);
    if (K === 'magma') { for (let i = 0; i < 7; i++) { const a = i * .9; const m = blob(core, .1, .06, .1, i % 2 ? '#2a1a1a' : '#3a2420', Math.sin(a) * R * .8, R * (.2 + (i % 3) * .2), Math.cos(a) * R * .8); m.rotation.y = a; } const g = ball(core, R * .5, o.core || '#ff8a2a', 0, R * .1, R * .55, 1, GLOW); g.scale.set(1, .6, .5); (r.noBake ||= []).push(g); }
    if (K === 'tar' || K === 'mud') for (let i = 0; i < 5; i++) blob(core, .08, .12, .08, d, Math.sin(i * 1.3) * R * .7, R * .55, Math.cos(i * 1.3) * R * .6);
    if (o.bits) for (let i = 0; i < 8; i++) { const b = box(core, .07, .07, .07, o.bits, Math.sin(i * 2.4) * R * .6, (i % 3 - 1) * R * .3, Math.cos(i * 2.4) * R * .6, NS); b.rotation.set(i, i * 2, 0); }
    if (o.core && K !== 'magma') { const g = ball(core, R * .28, o.core, 0, 0, 0, 1, GLOW); (r.noBake ||= []).push(g); r.coreGlow = g; }
    const n = o.eyesN, xs = n === 1 ? [0] : n === 3 ? [-.14, 0, .14] : [-.12, .12]; eyes(r, core, xs, R * .3, R * .88, .07, .07, o.eye || '#1a1418', o.glow || '#ffef6a', 0, 'round');
    const mouth = pivot(core, 0, -R * .05, R * .9); r.jaw = mouth; blob(mouth, R * .3, .03, .03, '#140f18', 0, 0, 0, 0, NS);
  }
  if (ld) { // a leader: a crown of what it is made of, more of it, and a brighter core
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; cone(core, .05, .22, ld.crest || l, Math.sin(a) * .2, float ? .45 : .4, Math.cos(a) * .2, 4); }
    if (ld.marks) for (let i = 0; i < 4; i++) blob(core, .08, .04, .08, ld.marks, Math.sin(i * 1.6) * .35, .1, Math.cos(i * 1.6) * .35, 0, NS);
  }
  r.kind = 'blob'; r.o = o;
  nightKit(r, o.glow || o.core || '#ffef6a', .7, body, .4);
  const tile = K === 'magma' ? 'ember' : K === 'gas' ? 'skin' : K === 'whirl' ? 'stone' : 'slime';
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.25) : 1), [[c, tile], [d, tile], [l, tile], [o.bits, 'stone']].concat(o.dress || []));
}
export function animBlob(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const mv = st.moving ? 1 : 0; r.gw += (mv - r.gw) * damp(dt, .01); r.phase += dt * (mv ? 7 : 2);
  const K = r.o.kind, F = st.feat || st.mab, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  let sy = 1 + Math.sin(r.phase) * (.06 + r.gw * .1), sx = 1 / Math.sqrt(sy), y = 0, lean = r.gw * .15;
  if (ph.wu >= 0) { sy = lerp(sy, .65, ph.wu); sx = lerp(sx, 1.25, ph.wu); }
  if (ph.at >= 0) { const c1 = ease(ph.at / .25), c2 = ease((ph.at - .4) / .6); sy = lerp(lerp(.65, 1.45, c1), 1, c2); sx = 1 / Math.sqrt(sy); y = Math.sin(ph.at * PI) * .3; lean = .5 * (1 - c2); }
  if (F) { sy = go ? 1.3 : .7; sx = go ? .85 : 1.3; }
  if (st.lurk) { sy = .35; sx = 1.4; }
  if (st.flinch) { sy -= st.flinch * .4; sx += st.flinch * .3; }
  r.core.scale.set(sx, sy, sx); r.core.position.y = (K === 'gas' || K === 'whirl' ? Math.sin(r.t * 1.5) * .1 : .38 * sy) + y; r.core.rotation.x = lean;
  if (r.spin) r.spin.forEach((p, i) => { p.rotation.y += dt * (6 + i * 1.5) * (F && go ? 2.5 : 1); p.position.x = Math.sin(r.t * 2 + i) * .05; });
  if (r.tend) for (const { p, a } of r.tend) { p.rotation.x = Math.sin(r.t * 2.4 + a * 2) * .35; p.rotation.z = Math.cos(r.t * 2 + a) * .3; }
  if (r.coreGlow) r.coreGlow.scale.setScalar(1 + Math.sin(r.t * 4) * .15);
  if (r.jaw) r.jaw.scale.y = ph.wu >= 0 ? 1 + ph.wu * 4 : 1;
  r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  tick(r, dt, ph);
}

// ================================================================== PLANT: rooted snappers, walking roots, thorn vines, fungi, cacti
// o: {s, kind ('snapper'|'mandrake'|'thorn'|'shroom'|'cactus'), c stem/body, d, l, bloom (flower/head colour), capC, spines}
export function mkPlant(o) {
  o = Object.assign({ s: 1, kind: 'snapper', c: '#4a7a3a' }, o);
  o.d ??= shade(o.c, -.15); o.l ??= shade(o.c, .18);
  const K = o.kind, r = rigBase(0), { body } = r, { c, d, l } = o, ld = o.leader ? (o.lead || {}) : null;
  r.legs = null; r.stem = [];
  if (K === 'snapper' || K === 'thorn') {
    // a rooted mound with leaves, a stem in segments, a head of jaws (snapper) or a whip of thorns (thorn)
    blob(body, .45, .18, .45, d, 0, .08, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const lf = blob(body, .26, .025, .12, i % 2 ? c : l, Math.sin(a) * .42, .1, Math.cos(a) * .42); lf.rotation.y = a + PI / 2; lf.rotation.z = .3; }
    let par = pivot(body, 0, .18, 0); const n = K === 'thorn' ? 6 : 4;
    for (let i = 0; i < n; i++) { const p = pivot(par, 0, i ? .26 : 0, 0); caps(p, [0, 0, 0], [0, .26, 0], .07 - i * .006, .06 - i * .006, c); if (K === 'thorn' || o.spines) for (let k = 0; k < 3; k++) cone(p, .02, .1, '#d8d0a8', Math.sin(k * 2.1) * .07, .13, Math.cos(k * 2.1) * .07, 3, NS).rotation.set(Math.cos(k * 2.1) * 1.4, 0, -Math.sin(k * 2.1) * 1.4); r.stem.push(p); par = p; }
    const head = pivot(par, 0, .28, 0); r.head = head;
    if (K === 'snapper') { const H = pivot(head, 0, 0, 0); blob(H, .26, .14, .28, o.bloom || '#c83a4a', 0, .08, .08); const jaw = pivot(H, 0, 0, -.15); blob(jaw, .25, .1, .27, shade(o.bloom || '#c83a4a', .1), 0, -.06, .22); for (let i = 0; i < 7; i++) { cone(H, .018, .07, '#f4efe2', (i - 3) * .06, -.03, .3 - Math.abs(i - 3) * .02, 3, NS).rotation.x = PI; cone(jaw, .018, .07, '#f4efe2', (i - 3) * .06, -.02, .45 - Math.abs(i - 3) * .02, 3, NS); } for (let i = 0; i < 4; i++) blob(H, .04, .03, .04, '#f4e080', Math.sin(i * 1.6) * .18, .2, .05 + Math.cos(i * 1.6) * .12, 0, NS); r.jaw = jaw; eyes(r, H, [-.1, .1], .18, .25, .035, .03, '#1a1418', o.glow || '#c8ff60', 0, 'bead'); }
    else { blob(head, .12, .1, .12, o.bloom || '#7a2a5a', 0, .05, 0); for (let i = 0; i < 6; i++) cone(head, .03, .16, '#d8d0a8', Math.sin(i) * .1, .05 + Math.cos(i) * .1, .05, 3).rotation.set(Math.cos(i) * 1.2, 0, -Math.sin(i) * 1.2); eyes(r, head, [-.05, .05], .07, .11, .03, .025, '#1a1418', o.glow || '#ff4a6a', 0, 'gem'); }
    r.rooted = true;
  } else if (K === 'mandrake' || K === 'shroom' || K === 'cactus') {
    // a walker: a body on two or three root-legs
    const cac = K === 'cactus', sh = K === 'shroom';
    const core = pivot(body, 0, .45, 0); r.core = core;
    if (cac) { caps(core, [0, 0, 0], [0, .8, 0], .2, .18, c); for (const s of [-1, 1]) { const a = pivot(core, s * .18, .35, 0); caps(a, [0, 0, 0], [s * .22, 0, 0], .1, .1, c); caps(a, [s * .22, 0, 0], [s * .22, .3, 0], .1, .09, c); r.stem.push(a); } for (let i = 0; i < 18; i++) cone(core, .012, .07, '#efe6cc', Math.sin(i * 1.3) * .2, .1 + (i % 6) * .13, Math.cos(i * 1.3) * .2, 3, NS).rotation.set(Math.cos(i * 1.3) * 1.5, 0, -Math.sin(i * 1.3) * 1.5); for (let i = 0; i < 6; i++) seam(core, .7, d, Math.sin(i / 6 * TAU) * .2, .4, Math.cos(i / 6 * TAU) * .2, 0, 0, 0, .02).rotation.x = 0; if (o.bloom) blob(core, .1, .06, .1, o.bloom, 0, .92, 0); eyes(r, core, [-.07, .07], .6, .19, .04, .03, '#1a1418', o.glow || '#ffcf4a', 0, 'bead'); r.jaw = pivot(core, 0, .48, .19); blob(r.jaw, .07, .015, .02, '#1a1418', 0, 0, 0, 0, NS); }
    else if (sh) { caps(core, [0, -.05, 0], [0, .35, 0], .16, .13, o.stalk || '#e8dcc0'); const cap = pivot(core, 0, .42, 0); r.cap = cap; blob(cap, .42, .2, .42, o.capC || '#a83a2a', 0, .05, 0); blob(cap, .38, .04, .38, shade(o.stalk || '#e8dcc0', -.15), 0, -.08, 0); for (let i = 0; i < 9; i++) blob(cap, .05, .025, .05, '#f4efe2', Math.sin(i * 2.4) * .28, .2, Math.cos(i * 2.4) * .28, 0, NS); for (let i = 0; i < 12; i++) seam(cap, .1, shade(o.capC || '#a83a2a', -.3), Math.sin(i / 12 * TAU) * .32, -.06, Math.cos(i / 12 * TAU) * .32, PI / 2, i / 12 * TAU, 0, .012); eyes(r, core, [-.06, .06], .22, .15, .035, .035, '#1a1418', o.glow || '#c8ff60', 0, 'bead'); }
    else { blob(core, .22, .3, .2, c, 0, .1, 0); for (let i = 0; i < 6; i++) seam(core, .4, d, Math.sin(i) * .18, .1, Math.cos(i) * .16, .1, 0, Math.sin(i) * .3, .02); for (let i = 0; i < 5; i++) { const lf = blob(core, .05, .22, .1, o.bloom || '#5aa040', (i - 2) * .06, .5, 0); lf.rotation.z = (i - 2) * .35; } eyes(r, core, [-.07, .07], .2, .18, .04, .035, '#1a1418', o.glow || '#ffcf4a', 0, 'bead'); r.jaw = pivot(core, 0, .08, .18); blob(r.jaw, .08, .04, .03, '#2a1a12', 0, 0, 0, 0, NS); }
    r.legs = []; for (const s of [-1, 1]) { const hp = pivot(body, s * .12, .45, 0), kn = pivot(hp, 0, -.22, 0); caps(hp, [0, 0, 0], [0, -.22, 0], .06, .05, cac ? d : sh ? (o.stalk || '#e8dcc0') : d); caps(kn, [0, 0, 0], [s * .03, -.22, .05], .05, .03, cac ? d : sh ? shade(o.stalk || '#e8dcc0', -.1) : d); for (const k of [-1, 1]) seg(kn, [0, -.2, .04], [k * .08, -.24, .12], .02, .008, d, 3); r.legs.push({ hp, kn, s }); }
    if (!cac) { r.arms = []; for (const s of [-1, 1]) { const A = pivot(core, s * (sh ? .14 : .2), sh ? .2 : .2, 0); caps(A, [0, 0, 0], [s * .1, -.25, .05], .04, .025, sh ? (o.stalk || '#e8dcc0') : d); for (const k of [-1, 1]) seg(A, [s * .1, -.25, .05], [s * .1 + k * .05, -.34, .08], .015, .006, d, 3); r.arms.push({ A, s }); } }
  }
  if (ld) { // a leader: a crown of blossoms or thorns, more spines, a ring of glowing pods
    const at = r.head || r.cap || r.core; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cone(at, .03, .16, ld.crest || '#f4d040', Math.sin(a) * .18, .25, Math.cos(a) * .18, 4); }
    if (ld.marks) for (let i = 0; i < 5; i++) { const g = ball(body, .05, ld.marks, Math.sin(i * 1.26) * .5, .15, Math.cos(i * 1.26) * .5, 0, GLOW); (r.noBake ||= []).push(g); }
  }
  r.kind = 'plant'; r.o = o;
  nightKit(r, o.glow || '#c8ff60', .6, body, .6);
  return done(r, o.s * (o.leader ? (o.lead?.size ?? 1.25) : 1), [[c, K === 'cactus' ? 'skin' : 'leaf'], [d, K === 'cactus' ? 'skin' : 'wood'], [l, 'leaf'], [o.bloom, 'skin'], [o.capC, 'skin'], [o.stalk || '#e8dcc0', 'skin']].concat(o.dress || []));
}
export function animPlant(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const mv = st.moving ? 1 : 0; r.gw += (mv - r.gw) * damp(dt, .01); r.phase += dt * (mv ? 9 : 1.5);
  const F = st.feat || st.mab, go = (st.featPh || st.mabPh) && (st.featPh || st.mabPh) !== 'wind';
  if (r.rooted) {
    let bend = Math.sin(r.t * 1.3) * .08, jaw = Math.max(0, Math.sin(r.t * .9)) * .2;
    if (ph.wu >= 0) { bend = lerp(bend, -.35, ph.wu); jaw = lerp(jaw, 1, ph.wu); }
    if (ph.at >= 0) { const c1 = ease(ph.at / .25), c2 = ease((ph.at - .45) / .55); bend = lerp(lerp(-.35, .55, c1), .05, c2); jaw = lerp(1, 0, c1); }
    if (F) { bend = go ? .2 : -.3; jaw = .9; }
    if (st.lurk) { bend = .9; jaw = 0; }
    if (st.flinch) bend -= st.flinch;
    r.stem.forEach((p, i) => { p.rotation.x = bend * (.6 + i * .15); p.rotation.z = Math.sin(r.t * 1.7 + i) * .05; });
    if (r.jaw) r.jaw.rotation.x = -jaw * .9;
  } else {
    const sw = Math.sin(r.phase) * r.gw; let lean = r.gw * .12, aX = 0;
    if (ph.wu >= 0) { lean = lerp(lean, -.3, ph.wu); aX = -2 * ph.wu; }
    if (ph.at >= 0) { const c1 = ease(ph.at / .3), c2 = ease((ph.at - .5) / .5); lean = lerp(lerp(-.3, .45, c1), .1, c2); aX = lerp(-2, -.4, c1) * (1 - c2); }
    if (F) { lean = go ? .2 : -.35; aX = -2.5; }
    if (st.flinch) lean -= st.flinch;
    r.core.rotation.set(lean, 0, sw * .12); r.core.position.y = .45 + Math.abs(Math.cos(r.phase)) * .05 * r.gw + (st.lurk ? -.35 : 0);
    if (r.legs) for (const { hp, kn, s } of r.legs) { hp.rotation.x = sw * s * .6; kn.rotation.x = Math.max(0, -sw * s) * .8; }
    if (r.arms) for (const { A, s } of r.arms) A.rotation.set(aX + Math.sin(r.phase + s) * .3 * r.gw, 0, s * .2);
    if (r.cap) r.cap.rotation.z = Math.sin(r.t * 1.4) * .06;
    if (r.stem.length) r.stem.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (ph.at >= 0 ? .5 : Math.sin(r.t * 2) * .1); });
  }
  r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  tick(r, dt, ph);
}

// the plan registry: species name a plan, the plan gives the maker and its animator
export const PLANS = { beast: [mkBeast, animBeast], saurian: [mkSaurian, animSaurian], bird: [mkBird, animBird], bug: [mkBug, animBug], crust: [mkCrust, animCrust],
  fish: [mkFish, animFish], worm: [mkWorm, animWorm], folk: [mkFolk, animFolk], golem: [mkGolem, animGolem], wraith: [mkWraith, animWraith], blob: [mkBlob, animBlob], plant: [mkPlant, animPlant] };

// ------------------------------------------------------------------ the drops' small models (the bag's icons and the loot on the ground)
// one per shape, coloured per material: a hide, a tooth, a claw, a horn, a plume, a plate, a scale, a sac, an orb, a shard, a bone,
// a bundle, a spool, a mushroom, a pile, a branch, a medal
// Roy 19.11 (ETC, js/etc.js: the "monster drops v1" files' art brief, "distinct silhouette per material family ... rare items
// read richer than commons ... high-level variants may have subtle internal glow"): the families of the files that shared a
// shape get their own (a spiral shell, an armour scrap, an essence wisp, a leaf, a gel, a cinder, a crystal cluster), and the
// species' signature trophies theirs (a pearl in its shell, a venom vial, a raptor's talon, a long fang, an eye, a seed, a
// pair of tusks, a hoof, an antler, a seal, a ringed core, a cracked tablet). o.rich (a signature trophy): a gold mount or
// tip; o.glow (a trophy of a high-level species): its heart is drawn unlit, so it shines. Each stays a handful of small parts
// (the same models lie on the ground as loot)
const GOLD = '#e0b040';
export function matIcon(g, shape, c, o) {
  const d = shade(c, -.18), l = shade(c, .18), rich = !!o?.rich, lit = o?.glow ? GLOW : undefined, au = rich ? GOLD : d;
  const run = (pts, r0, r1, col, sides = 6, tip) => { for (let i = 0; i < pts.length - 1; i++) { const k = (j) => r0 + (r1 - r0) * j / (pts.length - 1); seg(g, pts[i], pts[i + 1], k(i), k(i + 1), typeof col === 'function' ? col(i) : col, sides, i === pts.length - 2 ? tip : undefined); } }; // (a tapering curve through the points; tip: the last piece's material options)
  switch (shape) {
    case 'hide': { const b = box(g, .46, .06, .34, c, 0, .05, 0); b.rotation.y = .25; box(g, .4, .05, .28, l, .02, .1, .02).rotation.y = .12; for (const x of [-.14, .14]) box(g, .08, .05, .1, d, x, .06, .2, NS); break; }
    case 'tooth': { const t = cone(g, .07, .3, c, 0, .16, 0, 5); t.rotation.z = .35; ball(g, .07, d, -.05, .03, 0, 0); break; }
    case 'claw': { let p = [0, .04, 0]; for (let i = 0; i < 4; i++) { const q = [i * .07, .06 + Math.sin(i * .7) * .1, 0]; seg(g, p, q, .05 - i * .01, .04 - i * .01, i < 3 ? c : l, 5, i === 3 ? lit : undefined); p = q; } if (rich) { ball(g, .065, GOLD, -.01, .04, 0, 0); for (const z of [-.05, .05]) cone(g, .025, .09, d, .03, .0, z, 4).rotation.z = 2.4; } break; }
    case 'horn': { let p = [0, .02, 0]; for (let i = 0; i < 5; i++) { const a = i * .5, q = [Math.sin(a) * .16, .05 + i * .06, Math.cos(a) * .05 - .02]; seg(g, p, q, .07 - i * .012, .06 - i * .012, i % 2 ? c : l, 6, i === 4 ? lit : undefined); p = q; } if (rich) { band(g, .075, .02, GOLD, 0, .03, -.02); band(g, .05, .016, GOLD, Math.sin(1.25) * .16, .2, Math.cos(1.25) * .05 - .02); } break; }
    case 'feather': { const f = blob(g, .06, .02, .26, c, 0, .06, 0); f.rotation.y = .4; seam(g, .52, l, 0, .08, 0, 0, .4, 0, .014); break; }
    case 'plate': { const p = blob(g, .22, .05, .18, c, 0, .06, 0); band(g, .2, .015, l, 0, .07, 0, PI / 2).scale.set(1, .8, 1); seam(g, .3, d, 0, .11, 0, 0, .3, 0, .014); break; }
    case 'scale': for (let i = 0; i < 3; i++) { const s = blob(g, .1, .025, .12, i % 2 ? c : l, (i - 1) * .1, .04 + i * .02, (i % 2) * .05); s.rotation.y = i * .5; } break;
    case 'sac': { blob(g, .14, .12, .14, c, 0, .12, 0); cone(g, .04, .1, d, 0, .27, 0, 5); ball(g, .04, '#ffffff', -.05, .17, .1, 0, NS); break; }
    case 'orb': { const o = ball(g, .13, c, 0, .14, 0, 1, GLOW); o.userData.glow = true; band(g, .1, .015, d, 0, .02, 0, PI / 2); break; }
    case 'shard': { for (let i = 0; i < 3; i++) { const s = cone(g, .07 + i * .02, .22 + i * .05, i % 2 ? c : l, (i - 1) * .1, .12, (i % 2) * .06, 4); s.rotation.z = (i - 1) * .4; } break; }
    case 'bone': { tcyl(g, .035, .035, .4, c, 0, .06, 0, 6).rotation.z = PI / 2; for (const x of [-.2, .2]) for (const z of [-.04, .04]) ball(g, .05, l, x, .06, z, 0); break; }
    case 'bundle': { tcyl(g, .12, .12, .3, c, 0, .12, 0, 8).rotation.z = PI / 2; for (const x of [-.08, .08]) band(g, .125, .015, d, x, .12, 0, 0).rotation.y = PI / 2; break; }
    case 'spool': { tcyl(g, .1, .1, .22, c, 0, .12, 0, 10); for (const y of [.01, .23]) tcyl(g, .13, .13, .03, d, 0, y, 0, 10); break; }
    case 'mushroom': { tcyl(g, .04, .05, .16, '#efe6cc', 0, .08, 0, 6); blob(g, .15, .08, .15, c, 0, .18, 0); for (let i = 0; i < 4; i++) ball(g, .02, '#ffffff', Math.sin(i * 1.6) * .08, .25, Math.cos(i * 1.6) * .08, 0, NS); break; }
    case 'pile': { blob(g, .2, .08, .18, c, 0, .05, 0); blob(g, .12, .07, .1, l, .05, .1, .02); break; }
    case 'branch': { seg(g, [0, 0, 0], [0, .3, 0], .04, .03, c, 5); seg(g, [0, .12, 0], [.12, .26, 0], .03, .02, c, 5); seg(g, [0, .18, 0], [-.1, .3, .03], .025, .015, l, 5); break; }
    case 'medal': { const m = tcyl(g, .14, .14, .04, c, 0, .14, 0, 12); m.rotation.x = PI / 2; band(g, .14, .015, l, 0, .14, .02, 0); ball(g, .05, d, 0, .14, .03, 0); break; }
    // ---- Roy 19.11 (ETC): the files' families
    case 'shell': { const p = pivot(g, 0, .16, 0); p.rotation.z = .4; const s = cone(p, .16, .36, c, 0, 0, 0, 8); s.rotation.z = -PI / 2; for (let i = 0; i < 3; i++) band(p, .125 - i * .04, .016, d, -.1 + i * .09, 0, 0, 0).rotation.y = PI / 2; blob(p, .03, .13, .13, l, -.18, 0, 0); break; }
    case 'scrap': { const p = box(g, .3, .28, .05, c, 0, .17, 0); p.rotation.z = .2; const q = box(g, .2, .16, .055, l, .1, .09, .012); q.rotation.z = -.5; box(g, .27, .03, .06, d, -.01, .2, .012).rotation.z = .2; for (const [x, y] of [[-.11, .27], [.04, .3], [-.09, .08]]) ball(g, .024, d, x, y, .035, 0, NS); break; }
    case 'essence': { for (let i = 0; i < 4; i++) ball(g, .105 - i * .024, i % 2 ? l : c, Math.sin(i * 1.2) * .05, .1 + i * .1, 0, 1, GLOW).userData.glow = true; band(g, .17, .016, au, 0, .12, 0, PI / 2 - .45); if (rich) band(g, .11, .014, GOLD, 0, .3, 0, PI / 2 + .45); break; }
    case 'leaf': { for (const i of [-1, 1, 0]) { const y = .22 - Math.abs(i) * .04, f = blob(g, .075, .16, .022, i ? c : l, i * .11, y, i ? 0 : .02); f.rotation.z = -i * .7; seg(g, [i * .03, y - .12, .03], [i * .17, y + .1, .03], .01, .008, d, 4); } seg(g, [0, 0, 0], [0, .1, 0], .02, .016, d, 5); break; }
    case 'gel': { blob(g, .2, .12, .17, c, 0, .11, 0); blob(g, .11, .1, .1, l, .06, .2, .02); ball(g, .035, '#ffffff', -.07, .17, .12, 0, NS); ball(g, .05, c, -.21, .04, .08, 0); break; }
    case 'cinder': { const k = '#3a2c2a'; ball(g, .15, k, 0, .15, 0, 0); ball(g, .1, k, .13, .09, -.02, 0); const e = ball(g, .1, c, -.03, .17, .08, 0, GLOW); e.userData.glow = true; ball(g, .04, l, .13, .13, .07, 0, GLOW); break; }
    case 'crystal': { for (const [x, h, r, a, k] of [[0, .3, .07, 0, c], [-.12, .18, .055, .5, l], [.11, .2, .05, -.45, d]]) { const p = pivot(g, x, 0, 0); p.rotation.z = a; tcyl(p, r, r, h, k, 0, h / 2, 0, 6, lit); cone(p, r, r * 1.5, shade(k, .14), 0, h + r * .75, 0, 6, lit); } if (rich) band(g, .15, .022, GOLD, 0, .03, 0); break; }
    case 'pearl': { blob(g, .21, .05, .18, d, 0, .04, 0); blob(g, .17, .03, .14, l, 0, .06, 0); ball(g, .12, shade(c, .3), 0, .18, 0, 1, lit); ball(g, .035, '#ffffff', -.05, .23, .09, 0, NS); band(g, .2, .016, GOLD, 0, .05, 0); break; }
    case 'vial': { ball(g, .13, c, 0, .14, 0, 1, lit); tcyl(g, .05, .06, .12, '#d8ece6', 0, .3, 0, 7); tcyl(g, .065, .055, .05, '#8a5a30', 0, .38, 0, 7); band(g, .062, .016, GOLD, 0, .25, 0); ball(g, .035, '#ffffff', -.06, .19, .1, 0, NS); break; }
    case 'talon': { ball(g, .08, d, 0, .32, 0, 0); for (const sx of [-1, 0, 1]) run([[sx * .04, .3, 0], [sx * .12, .22, .02], [sx * .17, .12, .04], [sx * .15, .02, .07]], .042, .008, (i) => (i < 2 ? c : GOLD), 5, lit); break; }
    case 'fang': { run([[-.11, .37, 0], [-.07, .26, 0], [-.01, .16, 0], [.07, .08, 0], [.15, .03, 0]], .075, .01, (i) => (i < 1 ? d : i < 3 ? c : l)); ball(g, .08, GOLD, -.12, .39, 0, 0, lit); band(g, .072, .018, GOLD, -.09, .31, 0, PI / 2 + .3).rotation.z = .35; break; }
    case 'eye': { ball(g, .15, '#ece6d8', 0, .17, 0, 1); blob(g, .115, .115, .05, shade(c, -.1), 0, .17, .115, 1, lit); blob(g, .045, .09, .03, '#120c10', 0, .17, .16, 0, NS); band(g, .16, .022, GOLD, 0, .17, -.02, 0); break; }
    case 'seed': { const s = blob(g, .12, .17, .1, c, 0, .17, 0); s.rotation.z = .3; seg(g, [.05, .05, .1], [-.05, .29, .09], .012, .012, d, 4); seg(g, [-.05, .32, 0], [-.02, .42, 0], .016, .012, '#7ab04a', 5); blob(g, .055, .028, .03, '#9ad05a', .035, .43, 0, 1, lit).rotation.z = .5; band(g, .1, .016, GOLD, .02, .1, 0, PI / 2 - .3); break; }
    case 'tusk': { for (const sx of [-1, 1]) run([[sx * .05, .03, 0], [sx * .06, .12, 0], [sx * .09, .21, 0], [sx * .15, .3, 0], [sx * .24, .37, 0]], .05, .01, (i) => (i ? (i > 2 ? l : c) : GOLD), 6, lit); blob(g, .12, .05, .07, d, 0, .03, 0); break; }
    case 'hoof': { const k = '#3a2e28'; for (const sx of [-1, 1]) tcyl(g, .06, .085, .16, k, sx * .075, .08, .02, 6).rotation.z = -sx * .12; tcyl(g, .12, .14, .12, c, 0, .22, 0, 7); for (const i of [-1, 0, 1]) cone(g, .04, .08, l, i * .08, .14, .1, 4).rotation.x = PI; band(g, .125, .018, GOLD, 0, .27, 0); if (lit) ball(g, .032, '#ffe9a0', 0, .27, .13, 0, lit); break; }
    case 'antler': { run([[0, 0, 0], [.03, .14, 0], [.1, .27, 0], [.2, .38, 0]], .046, .02, c); seg(g, [.03, .14, 0], [-.1, .27, 0], .03, .01, l, 5, lit); seg(g, [.1, .27, 0], [0, .42, 0], .028, .01, l, 5, lit); seg(g, [.06, .2, 0], [.21, .22, 0], .026, .01, l, 5, lit); band(g, .05, .018, GOLD, 0, .03, 0); break; }
    case 'seal': { const m = tcyl(g, .15, .15, .05, c, 0, .25, 0, 10); m.rotation.x = PI / 2; band(g, .15, .02, GOLD, 0, .25, .01, 0); box(g, .16, .04, .03, l, 0, .25, .035, lit); box(g, .04, .16, .03, l, 0, .25, .035, lit); for (const sx of [-1, 1]) box(g, .07, .16, .02, d, sx * .06, .06, -.01).rotation.z = sx * .25; break; }
    case 'core': { const b = ball(g, .11, c, 0, .19, 0, 1, GLOW); b.userData.glow = true; band(g, .17, .02, GOLD, 0, .19, 0, PI / 2 - .35); band(g, .17, .02, d, 0, .19, 0, .25).rotation.y = .6; tcyl(g, .08, .11, .05, d, 0, .025, 0, 6); break; }
    case 'tablet': { box(g, .28, .26, .06, c, 0, .13, 0); box(g, .17, .1, .06, c, -.055, .31, 0); seg(g, [.14, .2, .035], [-.02, .08, .035], .012, .008, d, 4); for (let i = 0; i < 3; i++) box(g, .16 - i * .02, .022, .02, GOLD, -.04, .31 - i * .07, .035, lit || NS); break; }
    default: ball(g, .12, c, 0, .12, 0, 1);
  }
}
