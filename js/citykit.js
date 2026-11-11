// Town-planning kit (layout helper): the pieces poi.js lays out round the buildings that props.js owns. Harbour works
// and ships, the acropolis rock with its walls and stairs, a theatre and a stoa (used only while props.js has none of
// its own), market goods and awnings, farm pieces, and three cheap streamed systems: planted trees, farmland crops and
// animals, and the ambient crowds that walk the streets. Makers follow the props.js contract ({root, colliders} in
// local space, baked) and face +z. Everything here is for looks: ship hulls and the rock stop her like any building,
// piers are walked on through terrain decks (as bridges are), and nothing else changes the ground she walks on.
import * as THREE from './three.module.min.js';
import * as PR from './props.js';
import { box, cyl, tcyl, ball, cone, pivot, makeStatue, mat } from './models.js';
import { toonRamp, outlineMat, pxTwin } from './render.js';
import { PXART, NEU, ramp, paTex, paFolds, paHem, paHair } from './pxart.js';
import { vegKit } from './chunks.js';
import { FolkSet, folkIndex, folkLook, folkTick } from './folk.js'; // round 33 (CHARS): the crowd from the townsfolk's kit
import { isOnline } from './mode.js';
import { regionOf, REGIONS, ARCHETYPES } from './npcs.js'; // round 33 (NPC): each land's own crowd

const TAU = Math.PI * 2, HP = Math.PI / 2;
const P = PR.PAL;
const np = (name) => ({ name, root: new THREE.Group(), colliders: [] });
const done = (p) => { PR.bakeDeep(p.root); return p; };
const circ = (p, x, z, r) => p.colliders.push({ type: 'circle', x, z, r });
const rect = (p, x, z, hw, hd, rot = 0) => p.colliders.push({ type: 'box', x, z, hw, hd, rot });
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);
function rbox(r, w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0, o) { const m = box(r, w, h, d, c, x, y, z, o); m.rotation.set(rx, ry, rz); return m; }
function beam(r, a, b, w, h, c, o) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-3;
  const m = box(r, w, h, len, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, o);
  _m.lookAt(_a.set(...b), _b.set(...a), Math.abs(dy) > .98 * len ? _Z : _Y); m.quaternion.setFromRotationMatrix(_m); return m;
}
function amph(r, x, y, z, s = 1, c = P.terra) {
  const g = pivot(r, x, y, z); g.scale.setScalar(s);
  tcyl(g, .07, .12, .12, c, 0, .06, 0, 6); ball(g, .24, c, 0, .36, 0, 0).scale.set(1, 1.25, 1); tcyl(g, .07, .12, .22, c, 0, .7, 0, 6);
  tcyl(g, .245, .245, .06, '#2a1a12', 0, .42, 0, 7, { noShadow: true });
  return g;
}
function sack(r, x, y, z, s = 1, c = '#d8c8a0') { const m = ball(r, .32 * s, c, x, y + .24 * s, z, 0); m.scale.set(1, .78, 1.15); return m; }
function crate(r, x, y, z, s = 1, ry = 0) { const m = rbox(r, s, s, s, P.wood3, x, y + s / 2, z, 0, ry, 0); rbox(r, s * 1.02, s * .12, s * 1.02, P.wood2, x, y + s * .9, z, 0, ry, 0); return m; }
// columns, steps and pediments in the same marble as the temples
function column(r, x, z, y, h, rad, c = P.marble) { tcyl(r, rad * .82, rad, h, c, x, y + h / 2, z, 8); box(r, rad * 2.3, .22, rad * 2.3, P.marble2, x, y + h + .11, z); }
function pediment(r, w, d, y, z, c = P.marble, roof = P.terra) {
  const h = w * .2, a = Math.atan2(h, w / 2), L = Math.hypot(w / 2, h) + .25;
  for (const s of [-1, 1]) rbox(r, L, .26, d + .5, roof, s * w / 4, y + h / 2 + .1, z, 0, 0, -s * a);
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), side: THREE.DoubleSide })); m.position.set(0, y, z + s * d / 2); r.add(m); }
}
// a few parts merged into one vertex-coloured geometry (instanced trees, vines, crowds, animals); with atlas = [W, H] each
// part's own uvs are kept, squeezed into its rect [x, y, w, h] (texels, from the top left) of a W x H painted atlas
function mergeParts(parts, atlas = null) {
  const geos = parts.map(([geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, ar = null]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const c = new THREE.Color(color), n = g.attributes.position.count, cs = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && !(atlas && k === 'uv')) g.deleteAttribute(k);
    if (atlas) { // half a texel in from the rect's edges, so the nearest texel never comes from the next rect
      const uv = g.attributes.uv, [W, H] = atlas, [ax, ay, aw, ah] = ar;
      for (let i = 0; i < n; i++) uv.setXY(i, (ax + .5 + uv.getX(i) * (aw - 1)) / W, 1 - (ay + .5 + (1 - uv.getY(i)) * (ah - 1)) / H);
    }
    return g;
  });
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uvs = atlas ? new Float32Array(n * 2) : null; let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); if (uvs) uvs.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.computeBoundingSphere(); return out;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), ICO = new THREE.IcosahedronGeometry(1, 0), ICO1 = new THREE.IcosahedronGeometry(1, 1);
const CYL = (rt, rb, seg = 7) => new THREE.CylinderGeometry(rt, rb, 1, seg), CONE = (seg = 6) => new THREE.ConeGeometry(1, 1, seg);
let VCMAT = null; const vcMat = () => (VCMAT ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }));

// ================================================================== harbour
// A timber pier on piles, deck at y = 1 over the sea (lot y = 0), running out along +z from its root.
function makePier(len = 16, w = 3.2, seed = 1, top = 1) {
  const p = np('pier'), R = PR.rng(seed + 3), hw = w / 2, r = new THREE.Group();
  r.position.y = top - 1; p.root.add(r); // the deck sits at y = top
  for (let z = 0; z < len; z += .62) box(r, w, .14, .58, R() < .5 ? P.wood3 : '#8a6440', 0, .93, z + .31);
  for (const s of [-1, 1]) box(r, .18, .2, len, P.wood2, s * (hw - .09), .8, len / 2);
  for (let z = 1; z <= len; z += 3) for (const s of [-1, 1]) { cyl(r, .17, 4.4, P.woodD, s * (hw + .05), -1.3, z, 6); if (z > 3) tcyl(r, .14, .18, .45, P.wood2, s * (hw - .25), 1.2, z - 1.5, 6); }
  box(r, w + .6, .3, .5, P.wood2, 0, .85, len - .2);
  for (let i = 0; i < 2; i++) beam(r, [hw - .3, 1.15, 2 + i * 5 + R() * 2], [hw + 1.5, -.2, 3 + i * 5 + R() * 2], .06, .06, P.rope, { noShadow: true });
  return done(p);
}
// A stone mole (breakwater quay) out into the sea, its top at y = 1.4, a light tower at the far end when lit = 1.
function makeMole(len = 30, w = 6, lit = 0, seed = 1) {
  const p = np('mole'), r = p.root, R = PR.rng(seed + 11), hw = w / 2;
  box(r, w, 5.6, len, '#9d9480', 0, -1.4, len / 2);
  box(r, w + .1, .3, len, '#c4bba4', 0, 1.3, len / 2);
  for (let z = .8; z < len; z += 1.6) for (const s of [-1, 1]) box(r, .7 + R() * .3, .5, 1.5, R() < .5 ? '#b0a690' : '#a39a84', s * (hw - .2), .95, z, { noShadow: true });
  for (let i = 0; i < len / 3; i++) { const s = R() < .5 ? -1 : 1; ball(r, .8 + R() * .6, R() < .5 ? '#7d776e' : '#8e877c', s * (hw + .4 + R() * .6), -.3 + R() * .5, R() * len, 0).scale.y = .6; }
  for (let z = 4; z < len - 3; z += 7) tcyl(r, .2, .26, .7, '#6a6258', hw - .5, 1.75, z, 6);
  if (lit) {
    tcyl(r, 2.1, 2.5, 7, '#d8cfb8', 0, 4.9, len - 2.6, 10); box(r, 5, .4, 5, '#c4bba4', 0, 8.6, len - 2.6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cyl(r, .14, 1.6, P.marble, Math.cos(a) * 1.7, 9.6, len - 2.6 + Math.sin(a) * 1.7, 6); }
    tcyl(r, .8, .5, .6, P.bronze2, 0, 9.2, len - 2.6, 8); cone(r, 2.3, 1.2, P.terra, 0, 11, len - 2.6, 8);
    const fire = ball(r, .55, '#ffb02e', 0, 9.75, len - 2.6, 0, { basic: true, noShadow: true }); fire.userData.light = true;
    p.light = fire; p.lightColor = '#ffb35a'; p.flames = true;
    circ(p, 0, len - 2.6, 2.6);
  }
  return done(p);
}
// Long ships. Bow +z, the waterline at y = 0 (lot y = 0). sail: 0 furled on the yard, 1 set.
const SAILS = [['#efe4cc', '#b8382c'], ['#e8d8b0', '#2f6fb3'], ['#d8b878', '#7a3a28'], ['#f3efe6', '#1f1a18'], ['#c8402c', '#efe4cc']];
const HULLS = [['#2a2420', '#b8382c'], ['#33281f', '#2f6fb3'], ['#1f1a18', '#d9a536'], ['#3a2a1c', '#e8e0d0']];
function eye(r, x, y, z, side) { const w = ball(r, .42, '#f3efe6', x, y, z, 1, { noShadow: true }); w.scale.set(.12, .55, 1); const k = ball(r, .2, '#141010', x + side * .05, y, z + .06, 1, { noShadow: true }); k.scale.set(.12, 1, 1); }
function makeTrireme(seed = 1, sail = 0) {
  const p = np('trireme'), r = p.root, R = PR.rng(seed + 21), [HC, BC] = HULLS[seed % HULLS.length], [S0, S1] = SAILS[(seed >> 2) % SAILS.length];
  box(r, 3.0, 1.7, 17, HC, 0, .2, 0);
  for (let k = 0; k < 4; k++) box(r, 2.7 - k * .6, 1.6 - k * .12, 1.2, HC, 0, .25 + k * .05, 9.1 + k * 1.1);
  for (let k = 0; k < 4; k++) box(r, 2.6 - k * .55, 1.5 - k * .1, 1.2, HC, 0, .3 + k * .25, -9.1 - k * 1.1);
  const ram = cone(r, .38, 1.9, P.bronze, 0, -.35, 13.6, 6); ram.rotation.x = HP;
  box(r, .5, .6, 1.6, P.bronze2, 0, -.35, 12.4);
  for (let k = 0; k < 6; k++) { const a = k / 5; beam(r, [0, 1.0 + a * 3.4 - a * a * .6, -12.4 - a * 1.4 + a * a * 2.2], [0, 1.0 + (a + .2) * 3.4 - (a + .2) ** 2 * .6, -12.4 - (a + .2) * 1.4 + (a + .2) ** 2 * 2.2], .32 - a * .15, .32 - a * .15, HC); }
  ball(r, .3, P.gold, 0, 4.0, -12.1, 0);
  for (const s of [-1, 1]) {
    box(r, .06, .3, 18, BC, s * 1.52, .82, 0, { noShadow: true }); box(r, .06, .14, 18, '#efe4cc', s * 1.52, .52, 0, { noShadow: true });
    eye(r, s * 1.36, .45, 10.6, s);
    box(r, .5, .3, 15, P.wood2, s * 1.85, 1.2, -.5);
    for (let i = 0; i < 15; i++) {
      const z = -7.4 + i * 1.0;
      beam(r, [s * 2.0, 1.2, z], [s * (5.4 + R() * .2), -.05, z + .4], .09, .06, P.wood3, { noShadow: true });
      beam(r, [s * 1.45, .55, z + .5], [s * 4.6, -.05, z + .8], .08, .06, P.wood3, { noShadow: true });
      if (i % 2 === 0) ball(r, .3, i % 4 ? BC : P.bronze, s * 1.62, 1.55, z + .3, 0, { noShadow: true }).scale.x = .35;
    }
    beam(r, [s * 1.2, 1.6, -9.6], [s * 1.9, -.4, -11.4], .16, .4, P.wood2);
  }
  box(r, 2.5, .12, 18, P.wood3, 0, 1.1, 0);
  cyl(r, .17, 9.5, P.wood2, 0, 5.8, 1.4, 6);
  box(r, 9.4, .2, .2, P.wood2, 0, 9.6, 1.4);
  if (sail) { box(r, 8.4, 5.6, .06, S0, 0, 6.6, 1.55); for (const x of [-2.8, 0, 2.8]) box(r, .7, 5.6, .07, S1, x, 6.6, 1.57, { noShadow: true }); }
  else { const f = cyl(r, .34, 8.6, S0, 0, 9.3, 1.4, 7); f.rotation.z = HP; }
  beam(r, [0, 10.2, 1.4], [0, 1.4, 11.6], .05, .05, P.rope, { noShadow: true }); beam(r, [0, 10.2, 1.4], [0, 1.6, -10], .05, .05, P.rope, { noShadow: true });
  rect(p, 0, 0, 2.4, 12.4);
  return done(p);
}
function makeMerchantShip(seed = 1, sail = 1) {
  const p = np('merchantman'), r = p.root, R = PR.rng(seed + 31), [S0, S1] = SAILS[(seed + 2) % SAILS.length], HC = ['#6e4a2c', '#5a3c24', '#7a5634'][seed % 3];
  box(r, 4.4, 2.2, 9.5, HC, 0, .35, 0);
  for (let k = 0; k < 3; k++) { box(r, 4.0 - k * 1.0, 2.0 - k * .2, 1.3, HC, 0, .45 + k * .15, 5.2 + k * 1.1); box(r, 4.0 - k * 1.0, 2.0 - k * .1, 1.3, HC, 0, .55 + k * .25, -5.2 - k * 1.1); }
  for (const s of [-1, 1]) { box(r, .08, .26, 10, '#efe4cc', s * 2.22, 1.25, 0, { noShadow: true }); box(r, .08, .2, 10, '#2f6fb3', s * 2.22, .95, 0, { noShadow: true }); eye(r, s * 1.55, .9, 6.6, s); }
  for (let k = 0; k < 6; k++) { const a = k / 5; beam(r, [0, 1.6 + a * 2.6, -7.6 - a * .9 + a * a * 1.6], [0, 1.6 + (a + .2) * 2.6, -7.6 - (a + .2) * .9 + (a + .2) ** 2 * 1.6], .36 - a * .14, .36 - a * .14, HC); }
  ball(r, .34, '#efe4cc', 0, 4.4, -7.1, 0).scale.set(.7, 1, 1.3);
  box(r, 4.0, .12, 11, P.wood3, 0, 1.45, 0);
  for (let i = 0; i < 9; i++) amph(r, -1.2 + (i % 3) * 1.2, 1.5, -3.4 + Math.floor(i / 3) * .9, 1.1, i % 2 ? P.terra : '#c8743a');
  for (let i = 0; i < 4; i++) sack(r, -1 + (i % 2) * 2, 1.5, 2.2 + Math.floor(i / 2) * 1.1, 1.4, i % 2 ? '#d8c8a0' : '#b8a070');
  box(r, 2.2, 1.2, 1.8, P.wood, 0, 2.1, -5.2); box(r, 2.6, .14, 2.2, P.wood2, 0, 2.75, -5.2);
  cyl(r, .2, 10.5, P.wood2, 0, 6.6, .4, 6);
  box(r, 10.4, .22, .22, P.wood2, 0, 11.2, .4);
  if (sail) { box(r, 9.6, 6.6, .07, S0, 0, 7.8, .6); for (const y of [5.6, 8.6]) box(r, 9.6, .5, .08, S1, 0, y, .62, { noShadow: true }); }
  else { const f = cyl(r, .4, 9.6, S0, 0, 10.9, .4, 7); f.rotation.z = HP; }
  beam(r, [0, 11.6, .4], [0, 2, 8], .05, .05, P.rope, { noShadow: true }); beam(r, [0, 11.6, .4], [0, 2.6, -7.4], .05, .05, P.rope, { noShadow: true });
  for (const s of [-1, 1]) beam(r, [s * 1.9, 2.8, -6.6], [s * 2.4, -.8, -7.6], .14, .4, P.wood2);
  rect(p, 0, 0, 2.6, 8.4);
  void R; return done(p);
}
function makeFishingBoat(seed = 1, mast = 0) {
  const p = np('fishboat'), r = p.root, R = PR.rng(seed + 41), C = [['#2f6fb3', '#f3efe6'], ['#b8382c', '#efe4cc'], ['#3f8a5a', '#efe4cc'], ['#d9a536', '#2f6fb3']][seed % 4];
  box(r, 1.6, .7, 3.6, C[1], 0, .2, 0);
  box(r, 1.1, .62, .9, C[1], 0, .26, 2.15); box(r, .55, .55, .6, C[1], 0, .35, 2.75);
  box(r, 1.1, .62, .7, C[1], 0, .28, -2.05);
  for (const s of [-1, 1]) { box(r, .06, .2, 4.6, C[0], s * .82, .5, .2, { noShadow: true }); eye(r, s * .6, .35, 2.4, s); }
  box(r, 1.4, .08, 3.2, P.wood3, 0, .4, 0);
  for (const z of [-.6, .8]) box(r, 1.5, .1, .3, P.wood, 0, .58, z);
  for (const s of [-1, 1]) beam(r, [s * .8, .7, .2], [s * 2.1, .05, -1.4 - R()], .06, .05, P.wood3, { noShadow: true });
  ball(r, .45, '#8a7a5a', .2, .55, -1.1, 0).scale.set(1, .4, 1.2);
  if (mast) { cyl(r, .07, 3.4, P.wood2, 0, 2.1, .9, 5); beam(r, [0, 3.6, .9], [0, .6, -1.9], .05, .05, P.wood2); box(r, .05, 2.1, 1.8, '#efe4cc', 0, 2.2, -.1, { noShadow: true }); }
  rect(p, 0, 0, .9, 2.4);
  return done(p);
}
// a warehouse on the quay: long, tiled, wide doors to the water side (+z)
function makeWarehouse(seed = 1, len = 14) {
  const p = np('warehouse'), r = p.root, R = PR.rng(seed + 51), W = ['#e2d6bc', '#d8c8a4', '#e8dcc6'][seed % 3], hl = len / 2;
  box(r, len, .8, 7, '#a89e88', 0, .4, 0);
  box(r, len - .2, 3.6, 6.8, W, 0, 2.6, 0);
  const a = Math.atan2(1.6, 3.6), L = Math.hypot(3.6, 1.6) + .3;
  for (const s of [-1, 1]) rbox(r, len + .6, .22, L, s < 0 ? P.terra : P.terra2, 0, 5.2, s * 1.7, s * a, 0, 0);
  for (const sx of [-1, 1]) { const tri = cone(r, 3.6, 1.6, W, sx * (hl - .1), 5.2, 0, 3); tri.rotation.set(0, 0, 0); tri.scale.set(.02, 1, 1); tri.rotation.y = HP; }
  for (let i = 0; i < Math.floor(len / 4.4); i++) { const x = -hl + 2.4 + i * 4.4; box(r, 2.0, 2.6, .12, '#3a2a1c', x, 2.1, 3.42, { noShadow: true }); box(r, 2.4, .25, .2, P.wood2, x, 3.5, 3.45); }
  for (let i = 0; i < 7; i++) amph(r, -hl + 1 + R() * (len - 2), 0, 4.2 + R() * .8, 1.15, R() < .5 ? P.terra : '#c8743a');
  for (let i = 0; i < 4; i++) sack(r, -hl + 1.5 + R() * (len - 3), 0, 4.6, 1.2);
  crate(r, hl - 1.2, 0, 4.4, .9, .3);
  rect(p, 0, 0, hl, 3.6);
  PR.texturize(p, { '#a89e88': 'ash', [W]: 'plas', [P.terra]: 'tile', [P.terra2]: 'tile', [P.wood2]: 'grain', [P.wood3]: 'plank', '#3a2a1c': 'plank' });
  return done(p);
}
// a wooden harbour crane: an A-frame on a timber base with a boom out over the water (+z) and a net of amphorae
function makeCrane(seed = 1) {
  const p = np('crane'), r = p.root, R = PR.rng(seed + 61);
  box(r, 3, .4, 3, P.wood2, 0, .2, 0);
  for (const s of [-1, 1]) beam(r, [s * 1.3, .4, -1], [0, 7.2, 0], .3, .3, P.wood);
  beam(r, [0, .4, 1.2], [0, 7.2, 0], .3, .3, P.wood);
  beam(r, [0, 6.6, -.6], [0, 8.6, 5.4], .26, .26, P.wood3);
  const wheel = cyl(r, 1.3, .35, P.wood2, 0, 1.6, -1.6, 10); wheel.rotation.x = HP;
  beam(r, [0, 8.6, 5.4], [0, 3.6, 5.4], .04, .04, P.rope, { noShadow: true });
  ball(r, .75, '#8a7a5a', 0, 3.0, 5.4, 0).scale.set(1, .9, 1);
  for (let i = 0; i < 3; i++) amph(r, (i - 1) * .5, 2.6, 5.4 + (R() - .5) * .3, .9, P.terra);
  circ(p, 0, 0, 1.6);
  PR.texturize(p, { [P.wood2]: 'plank', [P.wood]: 'grain', [P.wood3]: 'grain' });
  return done(p);
}
// fishing gear on the shore: nets drying on poles, baskets, an upturned boat
function makeNets(seed = 1) {
  const p = np('nets'), r = p.root, R = PR.rng(seed + 71);
  for (const x of [-2.4, 0, 2.4]) cyl(r, .07, 2.2, P.wood2, x, 1.1, 0, 5);
  box(r, 5, .06, .06, P.wood2, 0, 2.1, 0);
  for (const s of [-1, 1]) { const n = box(r, 2.3, 1.7, .04, '#8a7a5a', s * 1.2, 1.2, 0, { noShadow: true }); n.rotation.z = s * .04; }
  for (let i = 0; i < 6; i++) ball(r, .08, '#d9a536', -2.2 + i * .9, .45, .03, 0, { noShadow: true });
  for (let i = 0; i < 3; i++) { tcyl(r, .35, .26, .4, '#a8804a', -1.5 + i * .9 + R() * .3, .2, 1.3 + R() * .4, 8); }
  const b = box(r, 1.4, .5, 3.4, '#2f6fb3', 1.8, .3, -1.6); b.rotation.set(0, .3, Math.PI);
  rect(p, 0, 0, 2.6, .3); circ(p, 1.8, -1.6, 1.2);
  return done(p);
}
// stacked trade goods: amphorae in a rack (0), sacks and crates (1), baskets of fish and a scale (2)
function makeGoods(seed = 0) {
  const p = np('goods'), r = p.root, R = PR.rng(seed + 81), k = ((seed | 0) % 3 + 3) % 3;
  if (k === 0) {
    box(r, 3, .14, 1.6, P.wood2, 0, .07, 0);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) amph(r, -1.1 + i * .55 + row * .27, .14 + row * .55, (row % 2 ? .2 : -.2), .95, R() < .3 ? '#c8743a' : P.terra);
  } else if (k === 1) {
    for (let i = 0; i < 6; i++) sack(r, -1 + (i % 3) * .8, Math.floor(i / 3) * .45, (R() - .5) * .4, 1.3, R() < .5 ? '#d8c8a0' : '#c0a878');
    crate(r, 1.6, 0, .2, .9, .4); crate(r, 1.6, .9, .2, .7, .1); crate(r, -1.9, 0, -.2, .8, -.3);
  } else {
    for (let i = 0; i < 4; i++) { const x = -1.2 + i * .8; tcyl(r, .34, .26, .32, '#a8804a', x, .16, 0, 8); for (let f = 0; f < 3; f++) { const m = box(r, .4, .06, .1, i % 2 ? '#9ab0c0' : '#b8c4cc', x + (R() - .5) * .2, .34, (R() - .5) * .3, { noShadow: true }); m.rotation.y = R() * 3; } }
    beam(r, [1.9, 0, 0], [1.9, 1.6, 0], .08, .08, P.wood2); box(r, .9, .05, .05, P.bronze, 1.9, 1.6, 0);
  }
  rect(p, 0, 0, 1.6, .9);
  return done(p);
}
// a market awning: a striped cloth on four poles over a rug of wares (pottery, cloth, fruit or oil)
const AWN = [['#b8382c', '#efe4cc'], ['#2f6fb3', '#efe4cc'], ['#d9a536', '#7a3a28'], ['#6a3a7a', '#efe4cc'], ['#3f8a5a', '#efe4cc'], ['#c8602a', '#f3efe6']];
function makeAwning(seed = 0) {
  const p = np('awning'), r = p.root, R = PR.rng(seed + 91), [A, B] = AWN[((seed | 0) % AWN.length + AWN.length) % AWN.length], k = (seed >> 1) % 4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(r, .06, sz < 0 ? 2.6 : 2.1, P.wood2, sx * 1.5, sz < 0 ? 1.3 : 1.05, sz * 1.2, 5);
  for (let i = 0; i < 6; i++) rbox(r, .52, .05, 2.7, i % 2 ? A : B, -1.3 + i * .52, 2.38, 0, -.2, 0, 0);
  box(r, 2.6, .03, 2, ['#8a3a2a', '#2f4f7a', '#7a6a3a'][seed % 3], 0, .02, 0, { noShadow: true });
  if (k === 0) for (let i = 0; i < 7; i++) amph(r, -1 + (i % 4) * .65, 0, -.5 + Math.floor(i / 4) * .8, .7 + R() * .3, R() < .5 ? P.terra : '#2a2a2a');
  else if (k === 1) for (let i = 0; i < 5; i++) { const c = cyl(r, .16, 1.0, AWN[i % 6][0], -.9 + i * .45, .16, (R() - .5) * .6, 7); c.rotation.x = HP; }
  else if (k === 2) for (let i = 0; i < 4; i++) { const x = -.9 + i * .6; tcyl(r, .3, .22, .24, '#a8804a', x, .12, 0, 8); for (let f = 0; f < 4; f++) ball(r, .1, ['#f08a2a', '#c8382c', '#9ac04a', '#6a3a7a'][i], x + (R() - .5) * .25, .3, (R() - .5) * .25, 0, { noShadow: true }); }
  else for (let i = 0; i < 5; i++) tcyl(r, .14, .2, .5, i % 2 ? '#d8b860' : '#7a8a3a', -.9 + i * .45, .25, 0, 7);
  sack(r, 1.1, 0, .6, 1); circ(p, -1.5, 1.2, .3); circ(p, 1.5, 1.2, .3); circ(p, -1.5, -1.2, .3); circ(p, 1.5, -1.2, .3); circ(p, 0, 0, .9);
  return done(p);
}
// ship sheds (neosoikoi): n roofed slipways side by side, open to the sea at +z
function makeShipShed(n = 3, seed = 1) {
  const p = np('shipshed'), r = p.root, B = 6.4, L = 26, W = n * B, R = PR.rng(seed + 101);
  for (let i = 0; i <= n; i++) { const x = -W / 2 + i * B; for (let z = -L / 2 + 1; z <= L / 2; z += 3.2) tcyl(r, .3, .36, 7, '#c8bfa8', x, 1.5, z, 7); box(r, .5, .5, L, '#b0a690', x, 5.2, 0); }
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (i + .5) * B, a = Math.atan2(1.5, B / 2), Lr = Math.hypot(B / 2, 1.5) + .2;
    for (const s of [-1, 1]) rbox(r, Lr, .2, L + .6, s < 0 ? P.terra : P.terra2, x + s * B / 4, 6.1, 0, 0, 0, -s * a);
    rbox(r, B - 1.2, .2, L, '#a89e88', x, -.6, 0, -.08, 0, 0);
    if (R() < .7) { const h = box(r, 2.6, 1.4, 14, HULLS[i % 4][0], x, .7, -2); h.rotation.x = -.08; rect(p, x, -2, 1.3, 7); } // (the hull is solid: round 19)
  }
  box(r, W + .6, 4, .5, '#b8ae98', 0, 2.9, -L / 2 - .2);
  for (let i = 0; i <= n; i++) circ(p, -W / 2 + i * B, 0, .5);
  rect(p, 0, -L / 2, W / 2 + .3, .5);
  for (let i = 0; i <= n; i++) rect(p, -W / 2 + i * B, 0, .4, L / 2);
  PR.texturize(p, { '#c8bfa8': ['ash', 1, 'flute'], '#b0a690': 'ash', [P.terra]: 'tile', [P.terra2]: 'tile', '#a89e88': 'ash', '#b8ae98': 'ash' });
  return done(p);
}

// ================================================================== the acropolis rock
// A steep rock with an ashlar wall round its crown, a paved top at y = h and a monumental stair with a gateway up the
// front (+z). It is scenery: she walks round its foot (one collider), the temples on top are lots of their own.
// Roy (city53): "a gorgeous staircase that cannot be climbed". The rock's stair and crown are walked now: the numbers the mesh, the
// colliders and poi.js's decks share. The stair is one flight of n treads (a tread a deck of its own, terrain.js addDeck step: true, so
// she steps up it like the road stairs), a landing at y = h through the gateway and the crown (a disc deck inside the wall);
// the wall, the stair's rails and the gateway's columns stop her, and the foot ring is open at the foot of the stair only.
export function acroGeo(rr = 26, h = 12, seed = 1) {
  const R = PR.rng(seed + 111), ph = R() * 9, L = h / .62, n = Math.ceil(h / .4), z0 = rr * 1.02, W = 9;
  const jm = (a) => 1 + Math.sin(a * 3 + ph) * .06 + Math.sin(a * 7 + ph * 2) * .04;
  return { rr, h, ph, L, n, z0, W, jm, wr: rr * .98, crown: (a) => rr * .98 * jm(a) + .55, gz: rr * .86 };
}
function makeAcroRock(rr = 26, h = 12, seed = 1, stairs = 1) {
  const p = np('acrorock'), r = p.root, R = PR.rng(seed + 111), A = acroGeo(rr, h, seed);
  const geo = new THREE.CylinderGeometry(rr, rr * 1.2, h, 18, 4, false), pos = geo.attributes.position, cl = new Float32Array(pos.count * 3);
  const ph = R() * 9, c0 = new THREE.Color('#a39783'), c1 = new THREE.Color('#8a7e6c'), c2 = new THREE.Color('#b8ac92'), top = new THREE.Color('#d6ccb4'), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), t = (y + h / 2) / h, rad = Math.hypot(x, z);
    const j = 1 + Math.sin(a * 3 + ph) * .06 + Math.sin(a * 7 + ph * 2) * .04 + (t < .99 && t > .01 ? (Math.sin(a * 11 + y) * .05) : 0);
    if (rad > .01) { pos.setX(i, x * j); pos.setZ(i, z * j); }
    pos.setY(i, y + h / 2);
    if (t > .99 && rad < rr * .99) tmp.copy(top); else tmp.copy(c0).lerp(Math.sin(a * 9 + t * 5) > 0 ? c1 : c2, .5 + Math.sin(a * 5 + t * 7) * .3);
    cl[i * 3] = tmp.r; cl[i * 3 + 1] = tmp.g; cl[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); geo.deleteAttribute('uv'); geo.computeVertexNormals();
  const rock = new THREE.Mesh(geo, vcMat()); rock.castShadow = true; r.add(rock);
  // the crown wall: ashlar courses and a parapet, broken by the gateway (a collider each: the crown is walked now)
  const n = 22, wr = rr * .98;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2;
    if (stairs && Math.abs(Math.atan2(Math.sin(am - HP), Math.cos(am - HP))) < .2) continue;
    const jm = 1 + Math.sin(am * 3 + ph) * .06 + Math.sin(am * 7 + ph * 2) * .04, x = Math.cos(am) * wr * jm, z = Math.sin(am) * wr * jm, L = TAU * wr * jm / n + .5;
    const w = rbox(r, L, 4.6, 1.1, i % 2 ? '#cfc4a8' : '#c4b89c', x, h - 1.4, z, 0, -am + HP, 0);
    for (const y of [-2.6, -1.4, -.2]) rbox(r, L + .02, .08, 1.12, '#a69a80', x, h + y, z, 0, -am + HP, 0, { noShadow: true });
    void w;
    if (i % 4 === 0) rbox(r, 3.2, 6.4, 3.2, '#c8bca0', x * 1.01, h - .6, z * 1.01, 0, -am + HP, 0);
    if (stairs) { rect(p, x, z, L / 2, .62, am - HP); if (i % 4 === 0) rect(p, x * 1.01, z * 1.01, 1.7, 1.7, am - HP); }
  }
  const SX = A.W / 2 + .5; // (the corridor of the stair: the rails, the foot ring's gap and the boulders keep to it)
  if (stairs) {
    const { L, n: n2, z0, W } = A;
    for (let i = 0; i < n2; i++) { const y = (i + 1) * h / n2, z = z0 + L - (i + .5) * L / n2; box(r, W, y, L / n2 + .02, i % 2 ? '#d8cfb8' : '#cbc2aa', 0, y / 2, z); }
    for (const s of [-1, 1]) {
      beam(r, [s * (W / 2 + .4), .9, z0 + L], [s * (W / 2 + .4), h + .9, z0 - 1], .8, 1.8, '#c4b89c');
      rect(p, s * SX, z0 + L / 2 - .5, .55, L / 2 + .6); // the rails: she climbs between them
    }
    // the gateway at the head of the stair (its floor flush with the crown, so the way through is level)
    const gz = A.gz;
    box(r, 15, .4, 7, P.marble2, 0, h - .2, gz);
    // (four columns a row, 3.4 m clear in the middle: the click-to-move planner's 1 m grid needs a gap wider than .6 m to find the way through)
    for (const zz of [gz + 2.6, gz - 2.6]) for (const x of [-6.4, -2.2, 2.2, 6.4]) { column(r, x, zz, h, 5.8, .45); circ(p, x, zz, .5); }
    box(r, 15, .8, 7.2, P.marble2, 0, h + 6.2, gz); box(r, 15.4, .3, 7.6, '#2f4f7a', 0, h + 6.75, gz, { noShadow: true });
    pediment(r, 15, 7.4, h + 6.9, gz);
  }
  for (let i = 0; i < 8; i++) { const a = R() * TAU, s = 1.2 + R() * 1.6, bx = Math.cos(a) * rr * 1.2, bz = Math.sin(a) * rr * 1.2; ball(r, s, R() < .5 ? '#8a7e6c' : '#9c907a', bx, .4, bz, 0).scale.y = .6; if (!(stairs && bz > 0 && Math.abs(bx) < SX + s + 1.5)) circ(p, bx, bz, s * .85); } // (round 19: solid; not on the stair's way)
  // Roy (round 19): one circle let her walk into the rock wherever its foot bulges out. The foot as she meets it (the
  // mesh's two lowest rings, the wider of each) is traced by a ring of boxes, one per face, with a disc inside them
  const ft = new Array(18).fill(0);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), rad = Math.hypot(x, z); if (rad < .01 || pos.getY(i) > h * .3) continue; const k = ((Math.round(Math.atan2(x, z) / TAU * 18) % 18) + 18) % 18; ft[k] = Math.max(ft[k], rad); }
  for (let k = 0; k < 18; k++) {
    const a0 = k / 18 * TAU, a1 = (k + 1) / 18 * TAU, x0 = Math.sin(a0) * ft[k], z0 = Math.cos(a0) * ft[k], x1 = Math.sin(a1) * ft[(k + 1) % 18], z1 = Math.cos(a1) * ft[(k + 1) % 18];
    const L = Math.hypot(x1 - x0, z1 - z0), ex = (x1 - x0) / L, ez = (z1 - z0) / L, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, s = -ez * mx + ex * mz > 0 ? -1 : 1; // s * (-ez, ex) points inward
    if (stairs && mz > 0 && Math.abs(mx) < L / 2 + SX) continue; // (the foot of the stair: open)
    rect(p, mx - ez * s * 2, mz + ex * s * 2, L / 2 + .3, 2, Math.atan2(ez, ex));
  }
  if (stairs) for (const sx of [-1, 1]) rect(p, sx * (SX + 2.5), (ft[0] + ft[17]) / 2 * .93, 2.7, 1.9); // (shuts the foot ring's gap either side of the rails: no way into the rock)
  else circ(p, 0, 0, Math.min(...ft) - 3); // (a rock with no stair is not climbed: its middle stays solid)
  return done(p);
}
// a raised temple platform (podium) with a stair at +z: the temple stands on it as a lot of its own. Roy (city53): the stair is climbed now,
// the platform walked (the tread's rise .4 m, the top tread flush with the platform; the sides, back and front of the platform and the
// stair's rails stop her; poi.js lays the decks from podiumGeo)
export function podiumGeo(w = 16, d = 26, h = 3) { const top = h + .2, n = Math.ceil(top / .4), tw = w * .7; return { w, d, h, top, n, tread: .55, L: n * .55, tw }; }
function makePodium(w = 16, d = 26, h = 3, seed = 1) {
  const p = np('podium'), r = p.root, R = PR.rng(seed + 121), G = podiumGeo(w, d, h);
  box(r, w, h, d, '#c4b89c', 0, h / 2, 0);
  for (let y = .6; y < h; y += .6) box(r, w + .04, .07, d + .04, '#a69a80', 0, y, 0, { noShadow: true });
  box(r, w + .4, .3, d + .4, '#d8cfb8', 0, h + .05, 0);
  const { n, L, top, tw } = G;
  for (let i = 0; i < n; i++) box(r, tw, (i + 1) * top / n, .57, i % 2 ? '#d8cfb8' : '#cbc2aa', 0, (i + 1) * top / n / 2, d / 2 + L - (i + .5) * .55);
  void R;
  // the walked platform: its four edges (the front in two halves either side of the stair) and the stair's two rails
  const e = .45, hw = w / 2 + .2, hd = d / 2 + .2, fw = (hw - tw / 2) / 2;
  rect(p, -hw + e, 0, e, hd); rect(p, hw - e, 0, e, hd); rect(p, 0, -hd + e, hw, e);
  for (const s of [-1, 1]) { rect(p, s * (tw / 2 + fw), d / 2 - .05, fw + .05, e); rect(p, s * (tw / 2 + .3), d / 2 + L / 2 - .1, .3, L / 2 + .1); }
  return done(p);
}

// ================================================================== terraces
// Roy (city53): "multi-level terraces, stepped plateaus with working stairs". A stepped garden hill of n levels, each a walled plateau
// narrower than the one below, a flight of stairs up each at the front (+z), a parapet round every edge and, on the crown, a small round
// colonnade with a brazier. The same numbers (terraceGeo) lay the walkable decks in poi.js: every ring a deck, every tread a step deck
// (terrain.js addDeck), so she and the click-to-move path climb it tread by tread. A tread rises .4 m (under the .45 m she may step up).
export function terraceGeo(n = 3, w = 30, d = 24) {
  const nS = 4, SH = .4, TR = .55, rise = nS * SH, run = nS * TR, SW = 4.4, inset = run + 1.5, lv = [];
  for (let k = 0; k < n; k++) lv.push({ hw: w / 2 - k * inset, hd: d / 2 - k * inset, y: (k + 1) * rise });
  return { n, w, d, nS, SH, TR, rise, run, SW, inset, lv, top: lv[n - 1].y, front: d / 2 + run };
}
function makeTerrace(n = 3, w = 30, d = 24, seed = 1) {
  const p = np('terrace'), r = p.root, R = PR.rng(seed + 151), G = terraceGeo(n, w, d), { rise, run, SW, SH, TR, lv } = G, e = .3;
  const STONE = ['#c9bfa6', '#d3c9b0', '#bfb59c'];
  for (let k = 0; k < n; k++) {
    const { hw, hd, y } = lv[k], y0 = k ? lv[k - 1].y : -.8, body = STONE[k % 3];
    box(r, hw * 2, y - y0, hd * 2, body, 0, (y + y0) / 2, 0);
    for (const yy of k ? [y0 + rise * .5] : [.5, 1.1]) box(r, hw * 2 + .05, .07, hd * 2 + .05, '#a69a80', 0, yy, 0, { noShadow: true }); // masonry courses
    box(r, hw * 2 + .5, .28, hd * 2 + .5, P.marble2, 0, y - .14, 0); // the cornice
    box(r, hw * 2 - .5, .06, hd * 2 - .5, '#e2d8c0', 0, y - .03, 0, { noShadow: true }); // the paved top
    // the parapet round the plateau's edge, open at the stair's mouth in front, a post at every corner and now and then along it
    const PH = .5;
    box(r, e * 2, PH, hd * 2, P.marble3, -hw + e, y + PH / 2, 0); box(r, e * 2, PH, hd * 2, P.marble3, hw - e, y + PH / 2, 0); box(r, hw * 2, PH, e * 2, P.marble3, 0, y + PH / 2, -hd + e);
    rect(p, -hw + e, 0, e, hd); rect(p, hw - e, 0, e, hd); rect(p, 0, -hd + e, hw, e);
    const fw = (hw - SW / 2) / 2;
    for (const sx of [-1, 1]) { box(r, fw * 2, PH, e * 2, P.marble3, sx * (SW / 2 + fw), y + PH / 2, hd - e); rect(p, sx * (SW / 2 + fw), hd - e, fw, e); }
    for (const [px, pz] of [[-hw + e, -hd + e], [hw - e, -hd + e], [-hw + e, hd - e], [hw - e, hd - e], [0, -hd + e], [-hw + e, 0], [hw - e, 0]]) box(r, .55, PH + .35, .55, P.marble, px, y + (PH + .35) / 2, pz);
    // the flight up to this level from the one below (or from the ground)
    const yb = k ? lv[k - 1].y : 0;
    for (let i = 0; i < G.nS; i++) { const top = yb + (i + 1) * SH; box(r, SW, top - (yb - (k ? 0 : .8)), TR + .02, i % 2 ? '#d8cfb8' : '#cbc2aa', 0, (top + yb - (k ? 0 : .8)) / 2, hd + run - (i + .5) * TR); }
    for (const sx of [-1, 1]) {
      const xs = sx * (SW / 2 + .22);
      beam(r, [xs, yb + .45, hd + run], [xs, y + .45, hd - .1], .44, .8, P.marble3);
      rect(p, xs, hd + run / 2 - .05, .3, run / 2 + .1);
    }
    // planters along the foot of the next level's wall, and the lamps at the stair's head
    if (k < n - 1) {
      const nx = lv[k + 1];
      for (let i = 0; i < 5; i++) {
        const x = -nx.hw + 1.5 + i * (nx.hw * 2 - 3) / 4; if (Math.abs(x) < SW / 2 + 1) continue;
        const pz = nx.hd + 1.1; box(r, 1.5, .5, .9, '#a89270', x, y + .25, pz); ball(r, .55 + R() * .2, R() < .5 ? P.leaf : P.leaf2, x, y + .7, pz, 0);
      }
    }
  }
  // the crown: a pavilion along its back (four columns, a roof, the brazier between them) so the front of the crown is left to walk on
  const T = lv[n - 1], cy = T.y, cz = -T.hd * .8;
  box(r, T.hw * 2 - 1.6, .35, 1.3, P.marble2, 0, cy + .17, cz, { noShadow: true });
  for (const x of [-3.3, -1.1, 1.1, 3.3]) { column(r, x, cz, cy + .35, 3.6, .3); circ(p, x, cz, .42); }
  box(r, 8.6, .5, 1.5, P.marble2, 0, cy + 4.5, cz); box(r, 8.2, .5, 1.2, P.terra, 0, cy + 5.0, cz); box(r, 7.4, .4, .7, P.terra, 0, cy + 5.45, cz);
  tcyl(r, .4, .55, .7, P.bronze2, 0, cy + .75, cz, 8); const fire = ball(r, .32, '#ffb02e', 0, cy + 1.3, cz, 0, { basic: true, noShadow: true }); fire.userData.light = true;
  p.light = fire; p.lightColor = '#ffb35a'; p.flames = true; circ(p, 0, cz, .45);
  for (const sx of [-1, 1]) { box(r, 1.6, .4, .5, '#a89270', sx * (T.hw - 2), cy + .2, T.hd - 2); box(r, 1.6, .5, .1, '#a89270', sx * (T.hw - 2), cy + .65, T.hd - 2.2); }
  return done(p);
}

// ================================================================== grand terraces
// Roy 11.11: "in all the cities (not the small ones) make levels (terraces); I don't mind them being higher, with beautiful stairs, so you can
// climb where you need if you want, even if it's just for beauty". A raised plaza of n levels in the city's own stone (marble, limestone, or
// limestone with red Minoan columns at Knossos), each level 2.4 m over the one below (six .4 m treads, under the .45 m she may step up). The
// flights wind round it, so it climbs high on the room a town has: the first up the front, the next up the left side of the level above,
// then the right side, then the back. Each flight is wide, its sides a stepped stringer under a balustrade, an urn on the newel at its foot
// and head; a balustrade (plinth, balusters, rail) runs round every level's edge, open where its flight arrives; cypresses in the corners;
// on the crown a colonnade with a roof along the back and a brazier. grandGeo is the one set of numbers: the mesh, its colliders and the
// walkable decks (poi.js grandDecks) all read it. Local frame: +z the front (the flight from the ground), levels as rectangles x0..x1, z0..z1.
const GT_FACES = ['front', 'left', 'right', 'back'];
export function grandGeo(n = 3, w = 24, d = 18) {
  const nS = 6, SH = .4, TR = .5, rise = nS * SH, run = nS * TR, SW = 5.2, land = 3, side = 2.6, inset = run + land, lv = [], fl = [];
  for (let k = 0; k < n; k++) {
    const f = GT_FACES[k % 4], q = k ? lv[k - 1] : { x0: -w / 2 - side, x1: w / 2 + side, z0: -d / 2 - side, z1: d / 2 + side };
    const L = { x0: q.x0 + (f === 'left' && k ? inset : side), x1: q.x1 - (f === 'right' ? inset : side), z0: q.z0 + (f === 'back' ? inset : side), z1: q.z1 - (f === 'front' && k ? inset : side), y: (k + 1) * rise, face: f };
    lv.push(L);
    const yb = k ? lv[k - 1].y : 0, mx = (L.x0 + L.x1) / 2, mz = (L.z0 + L.z1) / 2;
    // the flight up to level k: its rectangle, and dir the way it climbs (a unit step in x or z, towards the level)
    fl.push(f === 'front' ? { x0: mx - SW / 2, x1: mx + SW / 2, z0: L.z1, z1: L.z1 + run, dx: 0, dz: -1, yb, y: L.y, face: f }
      : f === 'left' ? { x0: L.x0 - run, x1: L.x0, z0: mz - SW / 2, z1: mz + SW / 2, dx: 1, dz: 0, yb, y: L.y, face: f }
      : f === 'right' ? { x0: L.x1, x1: L.x1 + run, z0: mz - SW / 2, z1: mz + SW / 2, dx: -1, dz: 0, yb, y: L.y, face: f }
      : { x0: mx - SW / 2, x1: mx + SW / 2, z0: L.z0 - run, z1: L.z0, dx: 0, dz: 1, yb, y: L.y, face: f });
  }
  // the tread a point of flight F stands on (0 the lowest .. nS-1), from how far it is from the level's face
  const tread = (F, x, z) => { const out = F.dx > 0 ? F.x1 - x : F.dx < 0 ? x - F.x0 : F.dz > 0 ? F.z1 - z : z - F.z0; return Math.min(nS - 1, Math.max(0, nS - 1 - Math.floor(out / TR))); };
  return { n, w, d, nS, SH, TR, rise, run, SW, land, side, inset, lv, fl, tread, top: lv[n - 1].y };
}
export const GRAND_STYLE = {
  marble: { body: ['#e6dfcd', '#ddd5c1', '#e9e3d3', '#e1dac8'], course: '#c7bca5', cornice: '#f2ede1', pave: '#efe9da', bal: '#f4efe4', tread: ['#ece6d6', '#e0d8c5'], col: P.marble, roof: P.marble2, urn: P.terra },
  stone: { body: ['#c4b597', '#b9aa8b', '#cbbd9f', '#bfb092'], course: '#988a6d', cornice: '#ddd2b8', pave: '#d8ccb1', bal: '#e2d8c0', tread: ['#d3c7ab', '#c7ba9c'], col: '#e0d6bd', roof: '#cbbfa4', urn: P.terra },
  minoan: { body: ['#d4c3a0', '#c9b893', '#dacaa8', '#cfbe9a'], course: '#9a3a2c', cornice: '#e6dabd', pave: '#e2d5b6', bal: '#ebe0c6', tread: ['#ddd0b1', '#d1c3a2'], col: '#a8322a', roof: '#2c2a30', urn: '#a8322a' },
};
function makeGrandTerrace(n = 3, w = 24, d = 18, seed = 1, style = 'marble', tubs = true) {
  const p = np('grandTerrace'), r = p.root, G = grandGeo(n, w, d), { lv, fl, nS, SH, TR, SW } = G, C = GRAND_STYLE[style] || GRAND_STYLE.marble, NS = { noShadow: true }, e = .3;
  void seed;
  // a balustrade from (x0, z0) at height y0 to (x1, z1) at y1: plinth, balusters every ~.75 m, a rail at 1 m
  const balustrade = (x0, z0, y0, x1, z1, y1 = y0) => {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < .4) return;
    beam(r, [x0, y0 + .12, z0], [x1, y1 + .12, z1], .5, .24, C.cornice, NS);
    beam(r, [x0, y0 + .98, z0], [x1, y1 + .98, z1], .44, .16, C.bal, NS);
    const k = Math.max(1, Math.round(L / .75));
    for (let i = 1; i < k; i++) { const t = i / k; box(r, .17, .66, .17, C.bal, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + .57, z0 + (z1 - z0) * t, NS); }
  };
  const post = (x, y, z, h = 1.3) => box(r, .62, h, .62, C.cornice, x, y + h / 2, z);
  const newel = (x, y, z, urn) => { box(r, .7, 1.25, .7, C.cornice, x, y + .62, z); box(r, .86, .14, .86, C.course, x, y + 1.3, z, NS); if (urn) amph(r, x, y + 1.37, z, 1.15, C.urn); };
  // an edge of a level, walked from a to b along x (axis 'x', at z = c) or along z: a balustrade and its collider, with a gap [g0, g1] where its flight arrives
  const edge = (y, axis, c, a, b, gap) => {
    const segs = gap ? [[a, gap[0]], [gap[1], b]] : [[a, b]];
    for (const [s0, s1] of segs) {
      if (s1 - s0 < .4) continue;
      if (axis === 'x') { balustrade(s0, c, y, s1, c); rect(p, (s0 + s1) / 2, c, (s1 - s0) / 2, e); } else { balustrade(c, s0, y, c, s1); rect(p, c, (s0 + s1) / 2, e, (s1 - s0) / 2); }
    }
  };
  for (let k = 0; k < n; k++) {
    const L = lv[k], F = fl[k], y = L.y, y0 = k ? lv[k - 1].y : -.8, W = L.x1 - L.x0, D = L.z1 - L.z0, mx = (L.x0 + L.x1) / 2, mz = (L.z0 + L.z1) / 2;
    box(r, W, y - y0, D, C.body[k % 4], mx, (y + y0) / 2, mz);
    for (let yy = y0 + .9; yy < y - .3; yy += .8) box(r, W + .05, .07, D + .05, C.course, mx, yy, mz, NS); // masonry courses
    // the cornice a lip 3 cm over the deck, the paving 1.5 cm over the deck inside it (no two faces share a plane: no z-fighting)
    box(r, W + .5, .3, D + .5, C.cornice, mx, y - .12, mz); box(r, W - .6, .05, D - .6, C.pave, mx, y - .01, mz, NS);
    // the balustrade round the edge, open where the flight to this level arrives (its width and its stringers)
    const x0 = L.x0 + e, x1 = L.x1 - e, z0 = L.z0 + e, z1 = L.z1 - e, gx = [F.x0 - .7, F.x1 + .7], gz = [F.z0 - .7, F.z1 + .7];
    edge(y, 'x', z1, x0, x1, F.face === 'front' ? gx : null); edge(y, 'x', z0, x0, x1, F.face === 'back' ? gx : null);
    edge(y, 'z', x0, z0, z1, F.face === 'left' ? gz : null); edge(y, 'z', x1, z0, z1, F.face === 'right' ? gz : null);
    for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) post(px, y, pz);
    // the flight: treads in two shades, a stepped stringer each side under a sloped balustrade, a newel at its foot and its head
    const foot = F.yb - (k ? 0 : .8), along = F.dx !== 0; // (along: it climbs along x)
    for (let i = 0; i < nS; i++) {
      const top = F.yb + (i + 1) * SH, o = G.run - (i + .5) * TR; // (o: the tread's middle, out from the face)
      const tx = along ? (F.dx > 0 ? F.x1 - o : F.x0 + o) : (F.x0 + F.x1) / 2, tz = along ? (F.z0 + F.z1) / 2 : (F.dz > 0 ? F.z1 - o : F.z0 + o);
      box(r, along ? TR + .02 : SW, top - foot, along ? SW : TR + .02, C.tread[i % 2], tx, (top + foot) / 2, tz);
      for (const s of [-1, 1]) { const sx = along ? tx : (s < 0 ? F.x0 - .3 : F.x1 + .3), sz = along ? (s < 0 ? F.z0 - .3 : F.z1 + .3) : tz; box(r, along ? TR + .02 : .6, top + .3 - foot, along ? .6 : TR + .02, C.cornice, sx, (top + .3 + foot) / 2, sz); }
    }
    for (const s of [-1, 1]) {
      // the stringer's line: from its outer end (the foot) to the face (the head)
      const [ax, az, bx, bz] = along ? (() => { const zz = s < 0 ? F.z0 - .3 : F.z1 + .3, fx = F.dx > 0 ? F.x0 : F.x1, hx = F.dx > 0 ? F.x1 : F.x0; return [fx, zz, hx, zz]; })()
        : (() => { const xx = s < 0 ? F.x0 - .3 : F.x1 + .3, fz = F.dz > 0 ? F.z0 : F.z1, hz = F.dz > 0 ? F.z1 : F.z0; return [xx, fz, xx, hz]; })();
      const ux = Math.sign(bx - ax), uz = Math.sign(bz - az);
      balustrade(ax + ux * .35, az + uz * .35, F.yb + SH + .3, bx - ux * .3, bz - uz * .3, y + .3);
      newel(ax + ux * .25, F.yb, az + uz * .25, true); newel(bx + ux * .05, y, bz + uz * .05, k === n - 1); // (the foot's newel on the stringer, not past its end)
      circ(p, bx + ux * .05, bz + uz * .05, .45);
      rect(p, (ax + bx) / 2, (az + bz) / 2, along ? G.run / 2 + .1 : .32, along ? .32 : G.run / 2 + .1);
    }
    // cypresses in the corners of the level below, clear of its flights and walks (only where the strip is wide enough)
    if (k > 0) {
      const B = lv[k - 1];
      for (const [cx, cz] of [[B.x0 + 1, B.z0 + 1], [B.x1 - 1, B.z0 + 1]]) {
        if (cx > L.x0 - 3.5 && cx < L.x1 + 3.5 && cz > L.z0 - 3.5 && cz < L.z1 + 3.5) continue; // (both walks by the corner 3.5 m wide or more)
        if (fl.some((Q) => cx > Q.x0 - 1.4 && cx < Q.x1 + 1.4 && cz > Q.z0 - 1.4 && cz < Q.z1 + 1.4)) continue;
        box(r, .9, .5, .9, C.course, cx, B.y + .25, cz); cone(r, .5, 2.6, P.leaf2, cx, B.y + 1.8, cz, 6); circ(p, cx, cz, .55);
      }
    }
  }
  // two cypresses in tubs on the ground either side of the first flight
  if (tubs) for (const sx of [-1, 1]) { const cx = sx * (SW / 2 + 2.4), cz = lv[0].z1 + 1.3; box(r, 1, .55, 1, C.course, cx, .27, cz); cone(r, .55, 3, P.leaf2, cx, 2, cz, 6); circ(p, cx, cz, .6); }
  // the crown: a colonnade with a roof along the back, a brazier and two benches in front of it
  const T = lv[n - 1], cy = T.y, W = T.x1 - T.x0, mx = (T.x0 + T.x1) / 2, cz = T.z0 + 1.5, nc = Math.max(3, Math.min(8, Math.floor((W - 3) / 2.4) + 1)), span = (nc - 1) * 2.4;
  box(r, span + 1.4, .3, 2.2, C.cornice, mx, cy + .15, cz, NS);
  for (let i = 0; i < nc; i++) { const x = mx - span / 2 + i * 2.4; column(r, x, cz, cy + .3, 4.2, .32, C.col); circ(p, x, cz, .42); }
  box(r, span + 1.6, .55, 1.9, C.roof, mx, cy + 4.95, cz); box(r, span + 1.2, .45, 1.6, P.terra, mx, cy + 5.45, cz); box(r, span + .4, .4, .9, P.terra, mx, cy + 5.85, cz);
  const fz = Math.min(cz + 3.4, (T.z0 + T.z1) / 2 + 1);
  tcyl(r, .45, .6, .8, P.bronze2, mx, cy + .4, fz, 8); box(r, 1, .12, 1, P.bronze, mx, cy + .84, fz, NS);
  const fire = ball(r, .36, '#ffb02e', mx, cy + 1.25, fz, 0, { basic: true, noShadow: true }); fire.userData.light = true;
  p.light = fire; p.lightColor = '#ffb35a'; p.flames = true; circ(p, mx, fz, .55);
  for (const sx of [-1, 1]) { const bxx = mx + sx * Math.min(W / 2 - 2, span / 2 - .6); box(r, 1.8, .45, .55, C.cornice, bxx, cy + .22, cz + 1.6); rect(p, bxx, cz + 1.6, .9, .3); }
  return done(p);
}

// ================================================================== shop fronts
// Roy (city53): "all shops must be much more visible". A shop's own landmark, built round the keeper's post (local +z: the way the keeper
// faces): a tall post with a big board hanging from an arm (the trade's own icon, both faces), a pennant in the trade's colour, a lantern
// that glows, and, for a keeper who stands out in the open, a striped canopy on two posts over the post. poi.js builds one per keeper
// (npc.sign) and turns the board toward the camera (the board's group is userData.board, as the old sign's was).
// Roy (shops95): "shrink all shops by about 20%, it looks really dumb" (the whole front is built at SHOP_SCALE, poi.js moves it in to match)
// and "the shop logos flicker": the icon was painted on a plane lying exactly on the board's own face (z-fighting, worst far off and in
// the post pass's depth outline); now each face's icon stands SIGN_GAP clear of the board, pulled forward in depth as well, and the
// canopy's stripes meet edge to edge instead of overlapping (their overlapping tops fought the same way).
export const SHOP_SCALE = .8;
export const SIGN_GAP = .04; // m between a sign's painted icon and the board behind it
const iconMats = new Map();
function iconMat(tex) { // the painted icon: one face only (the back face has its own plane), drawn in front of the board it hangs on
  let m = iconMats.get(tex); if (!m) iconMats.set(tex, (m = new THREE.MeshBasicMaterial({ map: tex, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
  return m;
}
// a square board of side w (frame fw round it, t thick) with the icon on both faces, SIGN_GAP clear of them
function iconBoard(parent, tex, w, fw, t, frame) {
  box(parent, w + fw * 2, w + fw * 2, t, frame, 0, 0, 0);
  const geo = new THREE.PlaneGeometry(w, w), m = iconMat(tex);
  const f = new THREE.Mesh(geo, m); f.position.z = t / 2 + SIGN_GAP; f.userData.icon = true; parent.add(f);
  const b = new THREE.Mesh(geo, m); b.position.z = -t / 2 - SIGN_GAP; b.rotation.y = Math.PI; b.userData.icon = true; parent.add(b);
}
export function makeShopFront(tex, color = '#b42a2a', canopy = 0) {
  const g = new THREE.Group(), wood = '#5a3a22', dark = '#2a1a10';
  box(g, .2, 5.4, .2, wood, 0, 2.7, 0); box(g, 1.9, .14, .14, wood, .95, 5.25, 0); box(g, .5, .4, .5, dark, 0, .2, 0);
  // the pennant on top of the post, in the trade's colour, with a darker tail
  const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.5, -.28), new THREE.Vector2(0, -.7)]), pm = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }));
  pm.position.set(.05, 5.6, 0); g.add(pm); box(g, .12, .55, .12, wood, 0, 5.6, 0);
  const hb = new THREE.Group(); hb.position.set(1.15, 5.15, 0); hb.rotation.order = 'YXZ'; hb.rotation.x = -.45; g.add(hb); g.userData.board = hb;
  for (const sx of [-.8, .8]) box(hb, .03, .3, .03, dark, sx, -.15, 0, { noShadow: true });
  const bp = pivot(hb, 0, -1.4, 0); iconBoard(bp, tex, 2.1, .1, .08, dark); box(hb, 2.4, .12, .14, color, 0, -.2, 0, { noShadow: true });
  // the lantern hanging below the arm, glowing
  const ln = ball(g, .22, '#ffd27a', -.55, 4.6, 0, 0, { basic: true, noShadow: true }); box(g, .04, .5, .04, dark, -.55, 4.95, 0, { noShadow: true }); void ln;
  if (canopy) { // the keeper stands at (1.8, -1.5) of this frame (poi.js dress): four posts and a striped roof tilted a little to the front over her
    const cx = 1.8, cz = -1.5, hz = 1.5, hx = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const ph = sz < 0 ? 3.3 : 2.9; box(g, .13, ph, .13, wood, cx + sx * hx, ph / 2, cz + sz * hz); }
    for (let i = 0; i < 6; i++) { const m = box(g, hx * 2 / 6, .09, hz * 2 + .5, i % 2 ? '#efe4cc' : color, cx - hx + (i + .5) * hx * 2 / 6, 3.15, cz, { noShadow: true }); m.rotation.x = .13; }
    box(g, hx * 2 + .2, .45, .06, color, cx, 2.8, cz + hz + .3, { noShadow: true });
  }
  g.scale.setScalar(SHOP_SCALE);
  return g;
}

// ================================================================== shop booths (Roy, shops95)
// "Shops should have defined places so you don't have to search for them, and it's clear where each one is; maybe change their look so
// it's clearer which shop sells what." Every town's trades keep shop side by side in one row of booths on its square (poi.js planShopRow),
// in the same order everywhere. A booth (local +z: its front, the way the keeper behind the counter faces): four posts, a sloping striped
// awning in the trade's own colours, a counter, the trade's icon board over the front (both faces, fixed: it no longer swings) and a pennant
// in its map colour on the back post, and the trade's own wares: the weaponsmith's rack of blades and spears, an anvil and a glowing
// brazier; the armourer's shields and an armour stand; the trader's crates, sacks and strongbox; the alchemist's bottles, amphorae and a
// bubbling cauldron; the artificer's tools, crystals, workbench and grindstone. All of it bakes into the town's few merged meshes.
const BOOTH_LOOK = { // awning colour, its second stripe, the counter's front panel
  weaponsmith: ['#9a2a22', '#2c2624', '#6a1e18'], armourer: ['#3f7a3a', '#e8dcb8', '#c8a040'], trader: ['#6a3a8a', '#e2ab38', '#4a2a62'],
  alchemist: ['#1f8a80', '#efe4cc', '#5a2a7a'], crafter: ['#c8602a', '#3a2a20', '#8a3a1a'], priest: ['#2f6fb3', '#efe4cc', '#22558f'],
};
export const BOOTH = { W: 3.2, D: 2.2, rad: 2.4, step: 5.0, keeper: [0, -.05] }; // size, its planning radius, booth to booth along the row, the keeper's place
let boothSignTex = null;
export const setBoothSign = (f) => { boothSignTex = f; }; // poi.js: the trade's icon texture (the one the maps use)
const steel = '#cfd6dc', iron = '#3a3a42';
function makeShopBooth(role = 'trader') {
  const p = np('shopBooth'), r = p.root, [aw, aw2, panel] = BOOTH_LOOK[role] || BOOTH_LOOK.trader, col = ARCHETYPES[role]?.color || aw;
  const W = BOOTH.W, D = BOOTH.D, hw = W / 2, hd = D / 2, bz = -hd + .2;
  for (const sx of [-1, 1]) { box(r, .14, 2.4, .14, P.wood2, sx * hw, 1.2, hd); box(r, .14, 2.8, .14, P.wood2, sx * hw, 1.4, -hd); circ(p, sx * hw, hd, .12); circ(p, sx * hw, -hd, .12); }
  // the awning: stripes edge to edge (no overlap), sloping to the front, and a scalloped valance
  const n = 6, sw = (W + .3) / n;
  for (let i = 0; i < n; i++) { const x = -hw - .15 + (i + .5) * sw, c = i % 2 ? aw2 : aw; beam(r, [x, 2.9, -hd - .2], [x, 2.42, hd + .25], sw, .07, c); box(r, sw * .9, .28, .04, c, x, 2.22, hd + .27, { noShadow: true }); }
  // the pennant in the trade's map colour on the back left post, raised
  box(r, .1, 1.6, .1, P.wood2, -hw, 3.6, -hd);
  const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.1, -.2), new THREE.Vector2(0, -.5)]);
  const pm = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })); pm.position.set(-hw + .06, 4.35, -hd); r.add(pm);
  // the counter, its front panel in the trade's colour, a lantern on the right front post
  box(r, 2.1, .9, .6, P.wood3, 0, .45, .85); box(r, 2.24, .08, .72, P.wood, 0, .94, .85); box(r, 1.9, .46, .04, panel, 0, .5, 1.17, { noShadow: true });
  rect(p, 0, .85, 1.12, .36);
  ball(r, .13, '#ffd27a', hw, 2.05, hd + .12, 0, { basic: true, noShadow: true }); box(r, .03, .2, .03, P.woodD, hw, 2.22, hd + .12, { noShadow: true });
  // the trade's icon over the front, tipped back a little toward the camera above
  if (boothSignTex) { const b = pivot(r, 0, 3.12, hd + .12); b.rotation.x = -.28; iconBoard(b, boothSignTex(role), 1.25, .1, .1, P.woodD); }
  const top = .98;
  if (role === 'weaponsmith') {
    for (const y of [1.0, 1.85]) box(r, W - .3, .08, .08, P.woodD, 0, y, bz - .08);
    for (const x of [-1.05, -.65, -.25]) { box(r, .09, 1.0, .03, steel, x, 1.42, bz); box(r, .34, .06, .07, P.bronze, x, .9, bz); box(r, .06, .24, .06, '#3a2418', x, .75, bz); }
    for (const x of [.25, .55]) { cyl(r, .03, 2.1, P.wood, x, 1.1, bz, 5); cone(r, .07, .3, steel, x, 2.3, bz, 5); }
    cyl(r, .035, 1.1, P.wood, 1.0, 1.0, bz, 5); box(r, .32, .26, .04, steel, 1.12, 1.45, bz);
    rect(p, 0, bz, hw - .2, .12);
    for (const [x, a] of [[-.5, .25], [.45, -.2]]) rbox(r, .85, .04, .12, steel, x, top + .02, .85, 0, a, 0, { noShadow: true });
    // the brazier (glowing coals) at the back right, an anvil on its block out front right, a barrel of spears out front left
    tcyl(r, .28, .18, .5, P.bronze2, 1.1, .25, -.8, 7); ball(r, .2, '#ff7a1a', 1.1, .55, -.8, 0, { basic: true, noShadow: true }); circ(p, 1.1, -.8, .28);
    box(r, .46, .42, .46, P.woodD, 1.98, .21, .7); box(r, .6, .2, .24, iron, 1.98, .52, .7); cone(r, .1, .26, iron, 2.36, .55, .7, 5).rotation.z = -HP; circ(p, 1.98, .7, .36);
    tcyl(r, .3, .27, .72, P.wood3, -1.98, .36, .7, 8); for (const [dx, dz] of [[-.1, -.08], [.1, .05], [0, .12], [-.05, -.12]]) { cyl(r, .028, 2.0, P.wood, -1.98 + dx, 1.2, .7 + dz, 5); cone(r, .06, .26, steel, -1.98 + dx, 2.3, .7 + dz, 5); }
    circ(p, -1.98, .7, .34);
  } else if (role === 'armourer') {
    box(r, W - .3, .08, .08, P.woodD, 0, 1.75, bz - .08);
    for (const [x, c] of [[-.9, P.bronze], [0, '#b8382c'], [.9, P.bronze]]) { const s = cyl(r, .38, .06, c, x, 1.55, bz, 10); s.rotation.x = HP; const b = ball(r, .09, P.gold, x, 1.55, bz + .05, 0); b.scale.z = .6; }
    rect(p, 0, bz, hw - .2, .12);
    ball(r, .17, P.bronze, -.5, top + .17, .85, 1).scale.set(1, 1.15, 1); box(r, .05, .14, .36, '#b8382c', -.5, top + .38, .85, { noShadow: true });
    for (const x of [.35, .6]) box(r, .14, .42, .14, P.bronze, x, top + .21, .85);
    // an armour stand out front left (a cuirass, the kilt of strips, a crested helmet), a big round shield leaning out front right
    box(r, .5, .08, .5, P.woodD, -1.98, .04, .7); cyl(r, .05, 1.3, P.wood2, -1.98, .7, .7, 5);
    box(r, .56, .6, .32, P.bronze, -1.98, 1.25, .7); box(r, .62, .26, .36, '#8a5a2a', -1.98, .85, .7); box(r, .7, .12, .34, P.bronze2, -1.98, 1.55, .7);
    ball(r, .2, P.bronze, -1.98, 1.78, .7, 1).scale.set(1, 1.15, 1); box(r, .06, .26, .46, '#b8382c', -1.98, 2.02, .7, { noShadow: true }); circ(p, -1.98, .7, .34);
    const sd = cyl(r, .5, .08, P.bronze, 1.95, .56, .75, 12); sd.rotation.x = HP - .28; ball(r, .11, P.gold, 1.95, .58, .82, 0); circ(p, 1.95, .7, .36);
    box(r, .45, .45, .45, P.wood3, 1.1, .225, -.8); ball(r, .16, P.bronze, 1.1, .6, -.8, 1); circ(p, 1.1, -.8, .28);
  } else if (role === 'trader') {
    box(r, W - .4, .07, .42, P.wood, 0, 1.45, bz + .1); rect(p, 0, bz + .1, hw - .2, .21);
    for (const [x, c] of [[-1.0, P.gold], [-.55, '#7a3a9a'], [.55, P.gold], [1.0, '#2f6fb3']]) tcyl(r, .1, .14, .34, c, x, 1.66, bz + .1, 7);
    ball(r, .12, '#c890ff', 0, 1.6, bz + .1, 0, { basic: true, noShadow: true });
    box(r, 2.1, .03, .74, aw, 0, top + .015, .85, { noShadow: true }); box(r, .9, .32, .03, aw2, 0, .74, 1.235, { noShadow: true });
    cyl(r, .03, .4, P.gold, .55, top + .2, .85, 5); box(r, .5, .03, .03, P.gold, .55, top + .4, .85); for (const sx of [-1, 1]) cyl(r, .1, .03, P.gold, .55 + sx * .24, top + .22, .85, 8);
    // crates and sacks out front left, a strongbox banded in gold out front right, more crates at the back right
    crate(r, -2.0, 0, .55, .7, .2); crate(r, -1.98, .7, .55, .5, -.3); sack(r, -1.95, 0, 1.2, .9); circ(p, -2.0, .65, .42);
    box(r, .8, .44, .5, P.wood3, 1.98, .22, .7); box(r, .84, .16, .54, '#6a3a1a', 1.98, .52, .7); for (const dx of [-.28, .28]) box(r, .07, .64, .56, P.gold, 1.98 + dx, .32, .7, { noShadow: true });
    ball(r, .13, P.gold2, 1.98, .68, .7, 0, { basic: true, noShadow: true }); circ(p, 1.98, .7, .44);
    crate(r, 1.1, 0, -.8, .45, .4); circ(p, 1.1, -.8, .3);
  } else if (role === 'alchemist') {
    for (const y of [1.2, 1.75]) box(r, W - .4, .07, .36, P.wood, 0, y, bz + .08);
    rect(p, 0, bz + .08, hw - .2, .18);
    const BT = ['#3ad07a', '#3a7ae0', '#a04ad8', '#e04a5a', '#e0c03a'];
    for (let i = 0; i < 9; i++) { const y = i < 5 ? 1.2 : 1.75, x = -1.1 + (i < 5 ? i : i - 5) * .55 + (i < 5 ? 0 : .25), c = BT[i % 5]; tcyl(r, .05, .1, .26, c, x, y + .17, bz + .08, 6); }
    for (const [x, c] of [[-.6, '#3ad07a'], [-.25, '#a04ad8'], [.6, '#3a7ae0']]) { ball(r, .12, c, x, top + .12, .85, 0); cyl(r, .03, .12, '#efe4cc', x, top + .27, .85, 5); }
    tcyl(r, .14, .1, .16, P.stone, .2, top + .08, .85, 7);
    // tall amphorae out front left, a bubbling cauldron on legs out front right, a small one at the back right
    amph(r, -2.0, 0, .45, 1.15, P.terra); amph(r, -1.9, 0, 1.05, .9, '#2a2a2a'); circ(p, -1.98, .7, .42);
    for (const a of [0, 2.1, 4.2]) cyl(r, .04, .4, iron, 1.98 + Math.cos(a) * .32, .2, .7 + Math.sin(a) * .32, 4);
    tcyl(r, .44, .3, .46, '#2a2a30', 1.98, .58, .7, 9); cyl(r, .37, .04, '#5aff9a', 1.98, .86, .7, 9, { basic: true, noShadow: true });
    ball(r, .08, '#b8ffd0', 2.08, .92, .62, 0, { basic: true, noShadow: true }); circ(p, 1.98, .7, .44);
    amph(r, 1.1, 0, -.8, .8, '#c8743a'); circ(p, 1.1, -.8, .28);
  } else if (role === 'crafter') {
    box(r, W - .3, .08, .08, P.woodD, 0, 1.6, bz - .08); rect(p, 0, bz, hw - .2, .12);
    for (const [x, t] of [[-.9, 0], [-.45, 1], [0, 0], [.45, 1], [.9, 0]]) { cyl(r, .03, .55, P.wood, x, 1.3, bz, 5); if (t) box(r, .1, .16, .1, iron, x, 1.05, bz); else box(r, .22, .1, .06, iron, x, 1.04, bz); }
    for (const [x, c] of [[-.55, '#7ff0e0'], [-.35, '#c890ff']]) cone(r, .08, .32, c, x, top + .16, .85, 5, { basic: true, noShadow: true });
    for (const [x, c] of [[.3, P.gold], [.55, steel]]) box(r, .22, .07, .11, c, x, top + .04, .85);
    // a workbench with a vise and a glowing crystal out front left, a grindstone on its frame out front right
    box(r, 1.0, .08, .56, P.wood3, -1.98, .82, .7); for (const [dx, dz] of [[-.42, -.22], [.42, -.22], [-.42, .22], [.42, .22]]) box(r, .08, .78, .08, P.wood2, -1.98 + dx, .39, .7 + dz);
    box(r, .16, .16, .2, iron, -1.62, .94, .7); cone(r, .11, .4, '#7ff0e0', -2.15, 1.06, .7, 5, { basic: true, noShadow: true }); circ(p, -1.98, .7, .5);
    const gs = cyl(r, .38, .12, P.stone, 1.98, .62, .7, 12); gs.rotation.z = HP; for (const dz of [-.14, .14]) box(r, .08, .62, .08, P.wood2, 1.98, .31, .7 + dz);
    box(r, .62, .16, .32, P.wood2, 1.98, .1, .7); circ(p, 1.98, .7, .4);
    box(r, .5, .45, .45, P.wood3, 1.1, .225, -.8); box(r, .3, .09, .16, P.gold, 1.1, .5, -.8); circ(p, 1.1, -.8, .3);
  }
  return done(p);
}

// ================================================================== theatre and stoa (used while props.js has none)
// A theatre: the cavea's stone tiers rise round the orchestra towards -z, the stage building (skene) stands at +z
function makeTheatre(R0 = 20, seed = 1) {
  const p = np('theatre'), r = p.root, R = PR.rng(seed + 131), r0 = 6.5, rows = Math.round((R0 - r0 - 1) / .9), A = 1.95;
  cyl(r, r0, .08, '#d8cfb8', 0, .04, 0, 24, { noShadow: true }); cyl(r, 1, .5, P.marble, 0, .25, 0, 10);
  for (let k = 0; k < rows; k++) {
    const rad = r0 + 1.2 + k * .9, y = .4 + k * .42, segs = Math.ceil(2 * A * rad / 2.2);
    for (let i = 0; i < segs; i++) {
      const a = -A + (i + .5) * 2 * A / segs; if (Math.abs(((i + .5) / segs * 6) % 1 - .5) > .46) continue;
      rbox(r, 2 * A * rad / segs + .05, y, .95, k % 2 ? '#d6ccb4' : '#c8bea6', Math.sin(a) * rad, y / 2, -Math.cos(a) * rad, 0, -a, 0);
    }
  }
  const Rt = r0 + 1.2 + rows * .9, Ht = .4 + rows * .42;
  for (let i = 0; i < 24; i++) { const a = -A + (i + .5) * 2 * A / 24; rbox(r, 2 * A * Rt / 24 + .1, Ht + 1.2, .8, '#b8ae98', Math.sin(a) * (Rt + .2), (Ht + 1.2) / 2, -Math.cos(a) * (Rt + .2), 0, -a, 0); }
  // skene with a colonnaded front (proskenion)
  const sz = r0 + 3.5;
  box(r, 22, 6, 4, '#d8cfb8', 0, 3, sz + 2); box(r, 22.6, .5, 4.6, P.marble2, 0, 6.2, sz + 2);
  for (let i = 0; i < 3; i++) box(r, 1.8, 3, .1, '#3a2a1c', -5 + i * 5, 1.5, sz - .02, { noShadow: true });
  box(r, 20, 2.6, 2, '#cbc2aa', 0, 1.3, sz - 1);
  for (let i = 0; i < 9; i++) column(r, -8.8 + i * 2.2, sz - 2.1, 0, 2.4, .25);
  for (let k = 0; k < rows; k += 2) { const rad = r0 + 1.2 + k * .9; for (let i = 0; i < Math.ceil(2 * A * rad / 3); i++) { const a = -A + (i + .5) * 2 * A / Math.ceil(2 * A * rad / 3); circ(p, Math.sin(a) * rad, -Math.cos(a) * rad, 1.7); } }
  rect(p, 0, sz + 1, 11.2, 3.2);
  void R; return done(p);
}
function makeStoa(len = 30, seed = 1, color = '#b42a2a') {
  const p = np('stoa'), r = p.root, hl = len / 2, D = 8, R = PR.rng(seed + 141);
  for (let s = 0; s < 3; s++) box(r, len + 1.2 - s * .4, .25, D + 1.2 - s * .4, s % 2 ? P.marble2 : P.marble3, 0, .125 + s * .25, 0);
  box(r, len, 5.4, .7, '#e2d6bc', 0, 3.45, -D / 2 + .5);
  for (const sx of [-1, 1]) box(r, .7, 5.4, D - 1, '#e2d6bc', sx * (hl - .35), 3.45, 0);
  const n = Math.round(len / 2.4);
  for (let i = 0; i <= n; i++) column(r, -hl + .6 + i * (len - 1.2) / n, D / 2 - .6, .75, 4.6, .32);
  for (let i = 1; i < n; i += 2) column(r, -hl + .6 + i * (len - 1.2) / n, 0, .75, 4.6, .3);
  box(r, len + .4, .7, D + .4, P.marble2, 0, 6.3, 0); box(r, len + .5, .22, .2, color, 0, 6.1, D / 2 + .2, { noShadow: true });
  const a = Math.atan2(1.8, D / 2), L = Math.hypot(D / 2, 1.8) + .3;
  for (const s of [-1, 1]) rbox(r, len + .8, .22, L, s < 0 ? P.terra2 : P.terra, 0, 7.6, s * D / 4, s * a, 0, 0);
  for (let i = 0; i < 4; i++) { const x = -hl + 3 + R() * (len - 6); amph(r, x, .75, -D / 2 + 1.4, 1, P.terra); }
  rect(p, 0, -D / 2 + .5, hl, .5); rect(p, -hl + .35, 0, .4, D / 2); rect(p, hl - .35, 0, .4, D / 2);
  for (let i = 0; i <= n; i++) circ(p, -hl + .6 + i * (len - 1.2) / n, D / 2 - .6, .4);
  return done(p);
}

// ================================================================== town blocks
// A row of n attached town houses sharing their side walls: the street front of a city block (insula). Plastered walls
// on a painted socle, a low tiled roof each (flat with a parapet in the island and Minoan looks, gabled in the rustic
// one), a door and small shuttered windows to the street (+z), now and then a second storey or a house round its own
// little courtyard with a tree in it. Plain boxes in the city style's colours (a mirror of props.js GS, which is not
// exported), so a whole row costs about what one detailed town house does. Houses are INSULA_W wide: the row is
// n * INSULA_W long along x, centred on the lot, d deep.
export const INSULA_W = 5.6;
const IST = [
  { hw: ['#f1e9d8', '#ede3cd', '#f4eee2', '#e9dfc8'], soc: ['#d2c8b2', '#cbc0a8'], rf: ['#c4643c', '#bb5a36', '#cc6e44'], door: ['#5a3a26', '#6e4629', '#4a3020'], shut: ['#6e4629', '#5a3a26'], band: '#a8322a', cap: '#fbf8ef', roof: 'hip', pitch: .36 },
  { hw: ['#f7f5ef', '#f3f1ea', '#fbf9f4'], soc: ['#c9ccd0', '#d3d1ca'], rf: ['#efede6'], door: ['#2f6fb3', '#2a62a8', '#3478c0', '#3a8a5a'], shut: ['#2f6fb3', '#2f8fae'], band: null, cap: '#fbfaf7', roof: 'flat' },
  { hw: ['#e0b46a', '#d8a050', '#e8c890', '#c88a48', '#ead2a4'], soc: ['#b2a589', '#a89a7e'], rf: ['#e4d0a4'], door: ['#6a2a1e', '#4e3420'], shut: ['#a8322a'], band: '#a8322a', cap: '#ecdcb4', roof: 'flat' },
  { hw: ['#ece4d2', '#e7dcc5', '#f0e9da', '#e2d6bf'], soc: ['#8a3e30', '#4e5c74', '#9a5a3c', '#7a4a3c'], rf: ['#b25c3e', '#ba6646', '#a8543a'], door: ['#8a5a32', '#7a4e2c', '#94643a'], shut: ['#4e5c74', '#7a3a30'], band: '#34508a', cap: '#ece5d4', roof: 'hip', pitch: .4 },
  { hw: ['#e2bc82', '#d8b47a', '#e6c48e', '#d2ac70'], soc: ['#c8a676'], rf: ['#b8643a', '#a85a36', '#c0703e', '#9e5232'], door: ['#5a3a26', '#3f5a3a', '#6e4629'], shut: ['#4a6a3a', '#5a3a26', '#3f6a5a'], band: null, cap: '#f0daae', roof: 'gable', pitch: .5 },
];
// a roof over W (x) by D (z) from y = 0: the ridge runs along the longer side; hipped ends, or upright gables
function roofGeo(W, D, h, hip) {
  const swap = W < D, a = swap ? D : W, b = swap ? W : D, e = hip ? Math.max(0, a / 2 - b / 2) : a / 2;
  const A = [-a / 2, 0, b / 2], B = [a / 2, 0, b / 2], C = [a / 2, 0, -b / 2], Dd = [-a / 2, 0, -b / 2], R1 = [-e, h, 0], R2 = [e, h, 0];
  const tri = [A, B, R2, A, R2, R1, C, Dd, R1, C, R1, R2, B, C, R2, Dd, A, R1].map((q) => swap ? [q[2], q[1], -q[0]] : q);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3)); g.computeVertexNormals(); return g;
}
const RG = new Map();
function roof(r, W, D, h, hip, c, x, y, z) { const k = [W, D, h, hip].map((v) => +v).join(), g = RG.get(k) || RG.set(k, roofGeo(W, D, h, hip)).get(k); const m = new THREE.Mesh(g, mat(c)); m.position.set(x, y, z); m.castShadow = true; r.add(m); return m; }
function makeInsula(n = 3, seed = 1, d = 7.6) {
  const st = IST[PR.CITY_STYLE] || IST[0], R = PR.rng(seed * 31 + n * 7 + 5), p = np('insula'), r = p.root, W = INSULA_W, hd = d / 2, L = n * W;
  const pick = (a) => a[Math.floor(R() * a.length) % a.length], ns = { noShadow: true }, flat = st.roof === 'flat';
  let lastTwo = false;
  for (let i = 0; i < n; i++) {
    const xc = -L / 2 + (i + .5) * W, two = !lastTwo && R() < .4, H = two ? 5.5 + R() * .5 : 3.2 + R() * .5, court = !two && d > 6.5 && R() < .32, wall = pick(st.hw);
    lastTwo = two;
    // the body: one block, or a front range and a back range round an open court
    const ranges = court ? [[d * .46, hd - d * .23, H], [d * .26, -hd + d * .13, H * .92]] : [[d, 0, H]];
    for (const [dd, zc, hh] of ranges) {
      box(r, W - .03, hh, dd, wall, xc, hh / 2, zc);
      if (flat) { box(r, W + .08, .2, dd + .1, pick(st.rf), xc, hh + .1, zc); box(r, W + .08, .42, .14, wall, xc, hh + .3, zc + dd / 2); }
      else roof(r, W + .45, dd + .5, Math.min(W, dd) / 2 * st.pitch * 1.5, st.roof === 'hip', pick(st.rf), xc, hh - .02, zc);
    }
    if (court) {
      const dc = d * .28, zc = hd - d * .46 - dc / 2;
      box(r, .24, 2.3, dc, wall, xc - W / 2 + .12, 1.15, zc);
      if (i === n - 1) box(r, .24, 2.3, dc, wall, xc + W / 2 - .12, 1.15, zc);
      if (R() < .6) { tcyl(r, .07, .1, 1.4, '#6a4c34', xc + (R() - .5) * 2, .7, zc, 5); ball(r, .8, R() < .5 ? '#5a7f36' : '#4f7a3a', xc + (R() - .5) * .6, 1.75, zc, 0); }
      else amph(r, xc + 1.2, 0, zc, 1.1);
    }
    // the street face: socle, a painted band under the eaves, door with a lintel, small windows
    box(r, W - .03, .7, .1, pick(st.soc), xc, .35, hd + .03, ns);
    if (st.band && !flat) box(r, W - .03, .2, .06, st.band, xc, H - .22, hd + .03, ns);
    const dx = xc + (R() - .5) * (W - 2.6);
    box(r, 1.0, 2.05, .08, pick(st.door), dx, 1.03, hd + .05, ns); box(r, 1.4, .2, .14, st.cap, dx, 2.17, hd + .06, ns);
    if (two) {
      box(r, W - .03, .12, .08, pick(st.soc), xc, 3.05, hd + .03, ns);
      for (const s of [-1, 1]) { const wx = xc + s * 1.35; box(r, .6, .75, .06, '#2a2019', wx, H - 1.55, hd + .03, ns); if (R() < .7) { const sc = pick(st.shut); box(r, .3, .75, .05, sc, wx - .46, H - 1.55, hd + .05, ns); box(r, .3, .75, .05, sc, wx + .46, H - 1.55, hd + .05, ns); } }
    } else box(r, .5, .42, .06, '#2a2019', dx > xc ? xc - 1.5 : xc + 1.5, 2.35, hd + .03, ns);
    // life on a flat roof: a jar, a cloth awning; a pot plant by a door in the street
    if (flat && R() < .3) amph(r, xc + (R() - .5) * 2.5, H + .2, (R() - .5) * (d - 2), 1.2);
    if (R() < .2) { tcyl(r, .22, .17, .38, P.terra, dx + (dx > xc ? -.95 : .95), .19, hd + .35, 6, ns); ball(r, .3, '#4f7f36', dx + (dx > xc ? -.95 : .95), .55, hd + .35, 0); }
  }
  rect(p, 0, 0, L / 2, hd);
  // plaster, socle and roof in the kit's textures (round 20: the plain town blocks were the smoothest thing in a city)
  const T = {}, wash = flat && PR.CITY_STYLE === 1 ? 'wash' : 'plas';
  for (const c of st.door) T[c] = 'plank'; for (const c of st.shut) T[c] = 'plank'; T[st.cap] = 'ash';
  for (const c of st.soc) T[c] = 'ash'; for (const c of st.rf) T[c] = flat ? wash : 'tile'; for (const c of st.hw) T[c] = wash;
  PR.texturize(p, T);
  return done(p);
}
// a stone planter by a house front or on a little square, with a shrub, flowers or a young cypress
function makePlanter(seed = 1) {
  const p = np('planter'), r = p.root, R = PR.rng(seed * 13 + 1), k = seed % 3;
  box(r, 1.3, .55, 1.3, '#bdb4a2', 0, .27, 0); box(r, 1.12, .06, 1.12, '#5a4632', 0, .55, 0, { noShadow: true });
  if (k === 0) { ball(r, .62, '#4f7f36', 0, 1.0, 0, 0); ball(r, .45, '#5e8e40', .25, 1.25, .1, 0); }
  else if (k === 1) { ball(r, .5, '#5a8a3a', 0, .85, 0, 0); for (let i = 0; i < 5; i++) ball(r, .12, ['#c8384a', '#e8c040', '#f0f0f0', '#b04ab0'][i % 4], (R() - .5) * .8, 1.05 + R() * .2, (R() - .5) * .8, 0); }
  else { cone(r, .42, 2.4, '#2f5a2e', 0, 1.75, 0, 6); }
  circ(p, 0, 0, .75);
  return done(p);
}
// ================================================================== farm pieces
function makeThreshing(seed = 1) {
  const p = np('threshing'), r = p.root, R = PR.rng(seed + 151);
  cyl(r, 4.2, .1, '#c8b88e', 0, .05, 0, 16, { noShadow: true });
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; box(r, .5, .35, 1.2, R() < .5 ? '#a39a84' : '#b0a690', Math.cos(a) * 4.3, .17, Math.sin(a) * 4.3).rotation.y = -a; }
  for (let i = 0; i < 3; i++) { const c = cone(r, 1.2 + R() * .5, 1.1 + R() * .4, P.straw, (R() - .5) * 4, .5, (R() - .5) * 4, 7); c.position.y = c.scale.y * .55; }
  box(r, 1.1, .2, 2, P.wood2, 1.4, .15, -.8).rotation.y = .5;
  PR.texturize(p, { '#c8b88e': 'cob', '#a39a84': 'rub', '#b0a690': 'rub', [P.straw]: 'thatch', [P.wood2]: 'plank' });
  return done(p);
}
function makeHaystack(seed = 1) {
  const p = np('haystack'), r = p.root, R = PR.rng(seed + 161);
  tcyl(r, 1.5, 1.7, 1.6, P.straw, 0, .8, 0, 8); cone(r, 1.6, 1.8, P.straw2, 0, 2.5, 0, 8); cyl(r, .06, 1.2, P.wood2, 0, 3.6, 0, 5);
  if (R() < .5) { tcyl(r, 1.2, 1.4, 1.3, P.straw, 2.8, .65, .6, 8); cone(r, 1.3, 1.4, P.straw2, 2.8, 2, .6, 8); circ(p, 2.8, .6, 1.3); }
  circ(p, 0, 0, 1.6);
  PR.texturize(p, { [P.straw]: 'thatch', [P.straw2]: 'thatch' });
  return done(p);
}
// a low dry-stone field wall along x
function makeFieldWall(len = 12, seed = 1) {
  const p = np('fieldwall'), r = p.root, R = PR.rng(seed + 171);
  box(r, len, .55, .7, '#a39a84', 0, .27, 0);
  for (let x = -len / 2 + .4; x < len / 2; x += .7) ball(r, .3 + R() * .12, R() < .5 ? '#b0a690' : '#968e7c', x, .62, (R() - .5) * .2, 0).scale.y = .6;
  rect(p, 0, 0, len / 2, .4); // knee-high, but a wall: she goes round it
  PR.texturize(p, { '#a39a84': 'fld' });
  return done(p);
}
// a wayside herm or statue base for avenues
function makeHerm(seed = 1) {
  const p = np('herm'), r = p.root, R = PR.rng(seed + 181);
  box(r, .9, .5, .9, '#b8ae98', 0, .25, 0); box(r, .55, 1.6, .45, P.marble, 0, 1.3, 0); ball(r, .3, P.marble, 0, 2.35, 0, 1);
  if (R() < .5) ball(r, .18, '#5e8a46', 0, 2.62, 0, 0, { noShadow: true }).scale.set(1.6, .4, 1.6);
  circ(p, 0, 0, .55);
  return done(p);
}

// the Colossus of Rhodes: a bronze Helios on a tall marble plinth at the harbour mouth
function makeHelios(seed = 1) {
  const p = np('helios'), r = p.root;
  box(r, 7, 1, 7, '#a39a84', 0, -.5, 0); box(r, 5.4, 7, 5.4, P.marble2, 0, 3.5, 0); box(r, 6, .6, 6, P.marble, 0, 7.2, 0); box(r, 5.8, .5, 5.8, P.marble3, 0, .25, 0);
  const st = makeStatue('#b8783a', false); st.root.scale.setScalar(8); st.root.position.set(0, 7.5 + 8 * .02, 0); r.add(st.root);
  const arm = beam(r, [1.6, 7.5 + 12.5, 0], [3.2, 7.5 + 17, .4], .8, .8, '#b8783a'); void arm;
  ball(r, .9, '#ffd27a', 3.3, 7.5 + 17.6, .4, 1, { basic: true, noShadow: true });
  void seed; rect(p, 0, 0, 3.6, 3.6);
  return done(p);
}
export const KIT = {
  helios: makeHelios,
  pier: makePier, mole: makeMole, trireme: makeTrireme, merchantShip: makeMerchantShip, fishingBoat: makeFishingBoat, warehouse: makeWarehouse,
  crane: makeCrane, nets: makeNets, goods: makeGoods, awning: makeAwning, shipShed: makeShipShed, acroRock: makeAcroRock, podium: makePodium,
  theatre: makeTheatre, stoa: makeStoa, threshing: makeThreshing, haystack: makeHaystack, fieldWall: makeFieldWall, herm: makeHerm,
  insula: makeInsula, planter: makePlanter, terrace: makeTerrace, shopBooth: makeShopBooth, grandTerrace: makeGrandTerrace,
};
// first-build cost (ms, rough) for poi.js's feature budget
export const KIT_COST = { insula: 1.2, planter: .3, helios: 4, pier: 1, mole: 1.5, trireme: 4, merchantShip: 3, fishingBoat: 1, warehouse: 1.5, crane: 1, nets: .8, goods: .8, awning: .8,
  shipShed: 3, acroRock: 8, podium: 1, terrace: 3, grandTerrace: 10, shopBooth: 1.2, theatre: 8, stoa: 3, threshing: 1, haystack: .6, fieldWall: .6, herm: .5 };

// ================================================================== instanced planting
// trees: [{k: 'olive'|'cypress'|'oak'|'stonepine'|'fruit'|'bush'|'vine', x, z, y?, s?, ry?}] -> a feature build
// (Roy 06.11: any kind of chunks.js vegKit().kinds, the tree kit's fig, laurel, poplar, holmoak, sapling, twisted and the
// landmarks ancientolive / ancientcypress included; a poplar or a landmark gets the tall trees' gentle sway)
let VINE = null;
function vineGeo() {
  return (VINE ||= mergeParts([[BOX, '#6a4c34', 0, .6, 0, .1, 1.2, .1], [BOX, '#6a4c34', 0, 1.15, 0, 1.9, .05, .05],
    [ICO, '#4f7f36', -.5, 1.05, 0, .55, .42, .42], [ICO, '#5e8e40', .45, 1.0, .05, .5, .4, .4], [ICO, '#47732f', 0, .85, -.08, .5, .45, .4], [ICO, '#6a2a5a', .2, .7, .2, .12, .14, .12]]));
}
export function buildTrees(g, list) {
  const { veg, treeMat, natMat, tallMat, tall, solid } = vegKit(), root = new THREE.Group(), colliders = [], by = {}, R = PR.rng(list.length + 7);
  root.name = 'planted';
  for (const t of list) { const k = t.k === 'vine' ? 'vine' : veg[t.k + '2'] && R() < .5 ? t.k + '2' : t.k; (by[k] ||= []).push(t); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
  for (const [k, arr] of Object.entries(by)) {
    const geo = k === 'vine' ? vineGeo() : veg[k]; if (!geo) continue;
    const sway = k !== 'vine' && k !== 'bush', mat = sway ? (tall?.(k) ? tallMat : treeMat) : k === 'bush' && natMat ? natMat : vcMat(), im = new THREE.InstancedMesh(geo, mat, arr.length);
    if (sway) im.customDepthMaterial = mat.userData.depth;
    arr.forEach((t, i) => {
      const s = t.s ?? .85 + R() * .35, y = t.y ?? g.world.ground(t.x, t.z);
      M.compose(V.set(t.x, y - .02, t.z), Q.setFromEuler(E.set(0, t.ry ?? R() * TAU, 0)), S.set(s, s * (k.startsWith('cypress') ? .95 + R() * .35 : 1), s));
      im.setMatrixAt(i, M); im.setColorAt(i, C.setRGB(1, 1, 1).multiplyScalar(.88 + R() * .22));
      const base = k.replace(/2$/, '');
      if (solid[base] && !t.noCol) colliders.push({ type: 'circle', x: t.x, z: t.z, r: solid[base] * s, kind: base });
    });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
  }
  return { root, colliders, dispose: () => {} };
}

// ================================================================== farm animals
// herds: [{x, z, hw, hd, rot, kind: 'sheep'|'goat'|'ox', n}] -> a feature build whose animals amble inside their pens.
// They can be hunted like the wild ones (Roy): each built herd sits in g.farmHerds as {x, z, r, list}; an animal has
// kind, pos, radius, hits, flee (main.js playerHit/hurtAnimal set them) and dispose() (it's gone until the herd rebuilds).
let ANI = null;
function animalGeo() {
  if (ANI) return ANI;
  const leg = (c, x, z, h) => [BOX, c, x, h / 2, z, .12, h, .12];
  ANI = {
    sheep: mergeParts([[ICO, '#eee6d6', 0, .72, 0, .42, .36, .58], [BOX, '#2a2422', 0, .8, .58, .2, .24, .3], leg('#2a2422', .2, .3, .5), leg('#2a2422', -.2, .3, .5), leg('#2a2422', .2, -.3, .5), leg('#2a2422', -.2, -.3, .5)]),
    goat: mergeParts([[BOX, '#8a6a4a', 0, .75, 0, .4, .38, .9], [BOX, '#6a4a32', 0, .98, .52, .2, .26, .32], [CONE(4), '#3a2a1c', .07, 1.22, .45, .04, .22, .04], [CONE(4), '#3a2a1c', -.07, 1.22, .45, .04, .22, .04],
      leg('#5a3e28', .15, .3, .56), leg('#5a3e28', -.15, .3, .56), leg('#5a3e28', .15, -.3, .56), leg('#5a3e28', -.15, -.3, .56)]),
    ox: mergeParts([[BOX, '#8a5a3a', 0, 1.2, 0, .9, .8, 1.9], [BOX, '#6e462c', 0, 1.3, 1.15, .5, .5, .6], [BOX, '#e8dcc0', 0, 1.6, 1.15, 1.0, .08, .08],
      leg('#5a3a24', .32, .6, .9), leg('#5a3a24', -.32, .6, .9), leg('#5a3a24', .32, -.6, .9), leg('#5a3a24', -.32, -.6, .9)]),
  };
  return ANI;
}
export function buildHerds(g, herds) {
  const geos = animalGeo(), root = new THREE.Group(), R = PR.rng(herds.length * 13 + 5), by = {};
  root.name = 'herds';
  for (const h of herds) for (let i = 0; i < h.n; i++) {
    const a = { h, lx: (R() - .5) * h.hw * 1.6, lz: (R() - .5) * h.hd * 1.6, tx: 0, tz: 0, ry: R() * TAU, t: R() * 4, graze: 0, s: .85 + R() * .3,
      kind: h.kind, pos: new THREE.Vector3(), radius: h.kind === 'ox' ? .9 : .45, hits: 0, flee: 0, dead: false, dispose() { this.dead = true; this.hide?.(); } };
    a.tx = a.lx; a.tz = a.lz; (by[h.kind] ||= []).push(a);
  }
  const meshes = [];
  let hx = 0, hz = 0; for (const h of herds) { hx += h.x / herds.length; hz += h.z / herds.length; }
  let hr = 0; for (const h of herds) hr = Math.max(hr, Math.hypot(h.x - hx, h.z - hz) + Math.hypot(h.hw, h.hd) + 3);
  const sphere = new THREE.Sphere(new THREE.Vector3(hx, g.world.ground(hx, hz), hz), hr + 10);
  for (const [k, arr] of Object.entries(by)) { const im = new THREE.InstancedMesh(geos[k], vcMat(), arr.length); im.castShadow = true; im.boundingSphere = sphere; root.add(im); meshes.push([im, arr]); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
  const Z = new THREE.Matrix4().makeScale(0, 0, 0);
  const place = (im, arr, dt) => {
    arr.forEach((a, i) => {
      const h = a.h;
      if (a.dead) { im.setMatrixAt(i, Z); return; }
      if (dt) {
        a.t -= dt;
        if (a.t < 0) { a.t = 3 + Math.random() * 6; a.tx = (Math.random() - .5) * h.hw * 1.6; a.tz = (Math.random() - .5) * h.hd * 1.6; }
        // struck: it bolts away from her (inside its pen) for a few seconds
        if (a.flee > 0 && g.player) {
          a.flee -= dt; const Pp = g.player.pos, wx = a.pos.x - Pp.x, wz = a.pos.z - Pp.z, wd = Math.hypot(wx, wz) || 1;
          a.tx = Math.max(-h.hw * .8, Math.min(h.hw * .8, a.lx + (wx * h.c + wz * h.s) / wd * 5)); a.tz = Math.max(-h.hd * .8, Math.min(h.hd * .8, a.lz + (wz * h.c - wx * h.s) / wd * 5)); a.t = .5;
        }
        const run = a.flee > 0 ? 7 : 1, dx = a.tx - a.lx, dz = a.tz - a.lz, d = Math.hypot(dx, dz);
        if (d > .2) { const sp = (h.kind === 'ox' ? .35 : .5) * run * dt; a.lx += dx / d * Math.min(d, sp); a.lz += dz / d * Math.min(d, sp); const want = Math.atan2(dx * h.c - dz * h.s, dx * h.s + dz * h.c); a.ry += Math.atan2(Math.sin(want - a.ry), Math.cos(want - a.ry)) * Math.min(1, dt * 3 * run); a.graze = 0; } else a.graze = Math.min(1, a.graze + dt);
      }
      const x = h.x + a.lx * h.c - a.lz * h.s, z = h.z + a.lx * h.s + a.lz * h.c;
      a.pos.set(x, g.world.ground(x, z), z);
      M.compose(V.copy(a.pos), Q.setFromEuler(E.set(a.graze * .18, a.ry, 0)), S.setScalar(a.s));
      im.setMatrixAt(i, M);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  for (const h of herds) { h.c = Math.cos(h.rot || 0); h.s = Math.sin(h.rot || 0); }
  for (const [im, arr] of meshes) { place(im, arr, 0); arr.forEach((a, i) => { a.hide = () => { im.setMatrixAt(i, Z); im.instanceMatrix.needsUpdate = true; }; }); }
  const set = { x: hx, z: hz, r: hr, list: meshes.flatMap(([, arr]) => arr) }; (g.farmHerds ||= new Set()).add(set);
  let acc = 0;
  // a struck animal is ticked every frame for a quick getaway; the calm ones a few times a second
  return { root, colliders: [], update: (dt) => { acc += dt; if (acc < (set.list.some((a) => a.flee > 0) ? 0 : .1)) return; const d = acc; acc = 0; for (const [im, arr] of meshes) place(im, arr, d); }, dispose: () => { g.farmHerds?.delete(set); } };
}

// ================================================================== ambient crowds
// Citizens with no names and no colliders walk the streets, the agora and the quays: two instanced meshes (clothes,
// and skin with hair and sandals) plus one for what some carry, shared by every town. Only the towns near V hold
// instances; the rest are dropped (and rebuilt when she comes back), and the walk only runs within a short range.
let CROWD = null;
// pixel-art dress for the crowd (round 16): each instanced mesh wears one painted atlas. The clothes are painted neutral
// (pxart NEU) and tinted per instance like the townsfolk's kit (cast.js); skin, hair, sandals and pots in their own colours,
// the skin tone still per instance. Rects are [x, y, w, h] in texels; cylinders turn half round so u .5 faces front (+z),
// and the balls face front at u .75.
const CA = { W: 64, H: 80, skirt: [0, 0, 64, 40], body: [0, 40, 64, 16], drape: [0, 56, 64, 24] };
const SA = { W: 64, H: 48, head: [0, 0, 64, 20], hair: [0, 20, 64, 16], arm: [0, 36, 16, 12], neck: [16, 36, 16, 12], foot: [32, 36, 16, 12] };
const KA = { W: 32, H: 32, jar: [0, 0, 32, 20], neck: [0, 20, 32, 4], basket: [0, 24, 32, 8] };
function crowdCloth(c) {
  const Q = NEU, { R, P } = c;
  R(0, 0, 64, 80, Q[3]);
  paFolds(c, Q, { y0: 2, y1: 36, n: 7, fan: .7 }); paHem(c, Q, 36); // the long chiton: folds from the girdle to a rolled hem
  R(0, 40, 64, 1, Q[4]); // the bodice: a lit shoulder edge, a V of shade at the neck, gathers, a girdle tied in front
  for (let j = 0; j < 4; j++) for (let i = j - 3; i < 3 - j; i++) P(32 + i, 40 + j, j ? Q[1] : Q[0]);
  for (let x = 3; x < 64; x += 6) for (let j = 42; j < 49; j++) { P(x, j, Q[2]); if (j < 47) P(x - 1, j, Q[4]); }
  R(0, 50, 64, 1, Q[1]); R(0, 51, 64, 1, Q[0]); R(0, 52, 64, 1, Q[1]); R(0, 53, 64, 3, Q[2]);
  P(32, 53, Q[0]); P(31, 54, Q[0]); P(33, 54, Q[1]); P(31, 55, Q[1]);
  R(0, 56, 64, 2, Q[4]); // the himation: a lit folded top edge, slanting folds, a rolled hem
  for (let k = 0; k < 6; k++) for (let j = 58; j < 76; j++) { const x = k * 11 + ((j - 58) * .6 | 0); P(x - 1, j, Q[4]); P(x, j, Q[1]); P(x + 1, j, Q[2]); }
  paHem(c, Q, 76);
}
function crowdSkin(c) {
  const S = ramp('#e8b48c', 6), Hr = ramp('#4a3020', 6), L = ramp('#5a3a24', 6), { R, P } = c, eye = '#1e1410', blush = '#e6a48a';
  // the head (front at x 48): hair down to a jagged fringe and the sideburns, brows, eyes, a nose, a mouth, a shaded jaw
  R(0, 0, 64, 20, S[3]); R(0, 15, 64, 3, S[2]); R(0, 18, 64, 2, S[1]);
  for (let x = 0; x < 64; x++) { const d = Math.abs(x - 48), h = d < 9 ? 4 + (x % 3 === 0) : d > 13 && d < 20 ? 9 : 6; R(x, 0, 1, h, Hr[2]); P(x, h - 1, Hr[1]); P(x, 1, Hr[3]); }
  for (const x of [45, 50]) { R(x, 7, 2, 1, Hr[1]); P(x + (x < 48 ? 1 : 0), 9, eye); P(x + (x < 48 ? 1 : 0), 10, eye); }
  P(48, 10, S[4]); P(48, 11, S[2]); R(47, 13, 2, 1, S[2]); P(44, 11, blush); P(52, 11, blush);
  for (const x of [32, 0, 63]) R(x, 8, 1, 3, S[2]); // the ears
  // the hair cap: locks from the crown
  paHair({ W: 64, H: 16, P: (x, y, col) => c.P(x, y + 20, col), R: (x, y, w, h, col) => c.R(x, y + 20, w, h, col), rnd: c.rnd }, Hr, { n: 12, tip0: 8, tip1: 14, lo: 9, sheen: .12 });
  // arms (a lit edge, a shaded one, the wrist and the hand), the neck and shins in shade, leather shoes (a lit welt, stitching)
  R(0, 36, 16, 12, S[3]); R(0, 36, 3, 12, S[4]); R(12, 36, 4, 12, S[2]); R(0, 36, 16, 2, S[2]); R(0, 44, 16, 1, S[2]); R(0, 47, 16, 1, S[1]);
  R(16, 36, 16, 12, S[2]); R(20, 36, 8, 12, S[3]);
  R(32, 36, 16, 12, L[3]); R(32, 36, 16, 2, L[4]); R(32, 44, 16, 2, L[2]); R(32, 46, 16, 2, L[1]); R(32, 47, 16, 1, L[0]); for (let x = 33; x < 48; x += 3) { P(x, 39, L[5]); P(x, 43, L[2]); }
}
function crowdCarry(c) {
  const J = ramp('#bc5a33', 6), K = ramp('#a8804a', 6), { R, P } = c, black = '#2a1a14';
  R(0, 0, 32, 20, J[3]); R(0, 0, 32, 2, J[4]); for (let x = 2; x < 32; x += 8) { P(x, 3, J[5]); P(x + 1, 3, J[5]); P(x + 1, 4, J[4]); } // the jar: a glint,
  R(0, 7, 32, 5, black); for (let x = 0; x < 32; x += 4) { P(x, 9, J[3]); P(x + 1, 9, J[3]); P(x + 1, 8, J[3]); P(x + 2, 10, J[3]); } // a black-figure band,
  R(0, 6, 32, 1, J[2]); R(0, 12, 32, 1, J[4]); R(0, 15, 32, 5, J[2]); R(0, 18, 32, 2, J[1]); // a darker belly underneath
  R(0, 20, 32, 4, J[3]); R(0, 20, 32, 1, J[4]); R(0, 23, 32, 1, J[1]); // its neck and lip
  for (let y = 24; y < 32; y++) for (let x = 0; x < 32; x++) P(x, y, ((x >> 1) + (y >> 1)) % 2 ? K[3] : K[2]); // a wicker basket
  R(0, 24, 32, 1, K[4]); R(0, 25, 32, 1, K[1]); R(0, 31, 32, 1, K[0]);
}
const CMAT = {};
function crowdMat(k) { // the vertex-coloured toon look, or (PXART) its atlas with the characters' pixel shading
  if (!PXART) return vcMat();
  return pxTwin(CMAT[k] ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(),
    map: k === 'cloth' ? paTex('crowdCloth', CA.W, CA.H, crowdCloth) : k === 'skin' ? paTex('crowdSkin', SA.W, SA.H, crowdSkin) : paTex('crowdCarry', KA.W, KA.H, crowdCarry) }));
}
const CLOTH_NB = 1 / new THREE.Color(NEU[3]).r; // a neutral texture's base texel times this tint shows the cloth colour
function crowdGeo() {
  if (CROWD) return CROWD;
  if (PXART) {
    const W = '#ffffff', PI = Math.PI;
    CROWD = {
      cloth: mergeParts([[CYL(.21, .3, 6), W, 0, .76, 0, 1, .96, 1, 0, PI, 0, CA.skirt], [CYL(.25, .21, 6), W, 0, 1.36, 0, 1.05, .34, .8, 0, PI, 0, CA.body], [BOX, '#d8d8d8', .07, 1.2, 0, .52, .78, .5, 0, 0, .35, CA.drape]], [CA.W, CA.H]),
      skin: mergeParts([[ICO1, W, 0, 1.7, .02, .19, .21, .19, 0, 0, 0, SA.head], [ICO1, W, 0, 1.79, -.05, .2, .13, .18, 0, 0, 0, SA.hair], [BOX, W, .3, 1.2, 0, .1, .52, .11, 0, 0, .14, SA.arm],
        [BOX, W, -.3, 1.2, 0, .1, .52, .11, 0, 0, -.14, SA.arm], [BOX, W, .1, .04, .04, .12, .08, .26, 0, 0, 0, SA.foot], [BOX, W, -.1, .04, .04, .12, .08, .26, 0, 0, 0, SA.foot], [BOX, W, 0, 1.53, 0, .1, .1, .1, 0, 0, 0, SA.neck],
        [BOX, W, .1, .18, .02, .075, .24, .075, 0, 0, 0, SA.neck], [BOX, W, -.1, .18, .02, .075, .24, .075, 0, 0, 0, SA.neck]], [SA.W, SA.H]), // + shins under the hem
      carry: mergeParts([[ICO1, W, 0, 2.12, 0, .2, .26, .2, 0, 0, 0, KA.jar], [CYL(.06, .1, 6), W, 0, 2.42, 0, 1, .22, 1, 0, 0, 0, KA.neck], [CYL(.24, .2, 8), W, .4, 1.0, .1, 1, .26, 1, 0, 0, 0, KA.basket]], [KA.W, KA.H]),
    };
    CROWD.hull = mergeParts([[CYL(.21, .3, 6), '#000', 0, .76, 0, 1, .96, 1], [CYL(.25, .21, 6), '#000', 0, 1.36, 0, 1.05, .34, .8], [ICO, '#000', 0, 1.72, 0, .21, .25, .21]]);
    return CROWD;
  }
  CROWD = {
    // long chiton for most, a himation over one shoulder; tinted per instance
    cloth: mergeParts([[CYL(.21, .3, 6), '#ffffff', 0, .76, 0, 1, .96, 1], [CYL(.25, .21, 6), '#ffffff', 0, 1.36, 0, 1.05, .34, .8], [BOX, '#d8d8d8', .07, 1.2, 0, .52, .78, .5, 0, 0, .35]]),
    // head, hair, arms and feet in one, the skin tone per instance (hair stays dark in any tone)
    skin: mergeParts([[ICO1, '#e8b48c', 0, 1.7, .02, .19, .21, .19], [ICO, '#3a2618', 0, 1.79, -.05, .2, .13, .18], [BOX, '#e8b48c', .3, 1.2, 0, .1, .52, .11, 0, 0, .14],
      [BOX, '#e8b48c', -.3, 1.2, 0, .1, .52, .11, 0, 0, -.14], [BOX, '#5a3a24', .1, .04, .04, .12, .08, .26], [BOX, '#5a3a24', -.1, .04, .04, .12, .08, .26], [BOX, '#e8b48c', 0, 1.53, 0, .1, .1, .1]]),
    carry: mergeParts([[ICO, '#bc5a33', 0, 2.12, 0, .2, .26, .2], [CYL(.06, .1, 6), '#bc5a33', 0, 2.42, 0, 1, .22, 1], [CYL(.24, .2, 8), '#a8804a', .4, 1.0, .1, 1, .26, 1]]),
  };
  CROWD.hull = mergeParts([[CYL(.21, .3, 6), '#000', 0, .76, 0, 1, .96, 1], [CYL(.25, .21, 6), '#000', 0, 1.36, 0, 1.05, .34, .8], [ICO, '#000', 0, 1.72, 0, .21, .25, .21]]);
  return CROWD;
}
// the characters' dark outline (render.js outlineMat), for instances: back faces pushed out a constant pixel width
let HULL = null;
function hullMat() {
  return (HULL ||= new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: outlineMat.uniforms,
    vertexShader: `uniform float px; void main(){ mat4 im = instanceMatrix; vec4 mv = modelViewMatrix * im * vec4(position, 1.); vec3 n = normalize(normalMatrix * mat3(im) * normal); mv.xyz += n * px * -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: outlineMat.fragmentShader }));
}
const CLOTH = ['#efe6d2', '#e8dcc0', '#f3efe6', '#c8b48a', '#b8382c', '#2f6fb3', '#7a9a4a', '#d9a536', '#8a5a9a', '#c8602a', '#e0d0a8', '#6a8aa8', '#a84a3a', '#efe6d2'];
const SKIN = [[1, .95, .92], [.93, .85, .8], [.82, .7, .62], [1.05, 1, .95], [.72, .58, .5]];
const SKIN0 = new THREE.Color('#e8b48c'); // the crowd atlas's own skin tone (a look's skin tints it)
// ---- v31: the crowd keeps out of what is solid (world.collide). A walker's point on its path, s metres along it
const FOLK_R = .3, LOOK = [1.1, 2.2, 3.4]; // a body's radius; how far ahead a walker looks (m)
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const _pa = { x: 0, z: 0, dx: 0, dz: 1 };
const WET_STEP = .5, _pw = { x: 0, z: 0, dx: 0, dz: 1 };
// the dry point of path q nearest s (Crowds.build: nobody starts in the water)
function drySpot(q, s) {
  const W = q.wet; if (!W) return s; const i0 = Math.max(0, Math.min(W.length - 1, Math.round(s / WET_STEP))); if (!W[i0]) return s;
  for (let k = 1; k < W.length; k++) { if (i0 + k < W.length && !W[i0 + k]) return Math.min(q.len, (i0 + k) * WET_STEP); if (i0 - k >= 0 && !W[i0 - k]) return (i0 - k) * WET_STEP; }
  return s;
}
function pathAt(q, s, out = _pa) {
  let k = 1; while (k < q.cum.length - 1 && q.cum[k] < s) k++;
  const a = q.pts[k - 1], b = q.pts[k], L = q.cum[k] - q.cum[k - 1] || 1, u = Math.max(0, Math.min(1, (s - q.cum[k - 1]) / L));
  out.x = a[0] + (b[0] - a[0]) * u; out.z = a[1] + (b[1] - a[1]) * u; out.dx = (b[0] - a[0]) / L; out.dz = (b[1] - a[1]) / L;
  return out;
}
const _pb = { x: 0, z: 0, dx: 0, dz: 1 };
// is lateral offset lat clear from here to a few steps ahead (in the way it walks)?
function clearAhead(C, f, q, lat, r) {
  for (const d of LOOK) {
    let s = f.s + f.dir * d; if (q.loop) s = (s % q.len + q.len) % q.len; else if (s < 0 || s > q.len) continue; // (past the end it turns anyway)
    const P = pathAt(q, s, _pb); if (C.blocked(P.x - P.dz * lat, P.z + P.dx * lat, r)) return false;
  }
  return true;
}
// pick the walker's way past what is ahead: its own side of the street if that is clear, else the nearest clear line
// (either side, as far as a few metres out), else it turns back
function steer(C, f, q) {
  const own = f.off * f.dir, r = FOLK_R + .12;
  if (clearAhead(C, f, q, own, r)) { f.dodge = null; return; }
  if (f.dodge != null && clearAhead(C, f, q, f.dodge, r)) return;
  const W = Math.max(1.6, (q.w || 3) * .5 + 1.2), now = f.lat ?? own;
  let best = null, bc = Infinity;
  for (let L = -W; L <= W + 1e-6; L += .3) {
    const c = Math.abs(L - own) + Math.abs(L - now) * .6; if (c >= bc) continue;
    if (clearAhead(C, f, q, L, r)) { best = L; bc = c; }
  }
  if (best != null) { f.dodge = best; return; }
  f.dir = -f.dir; f.wait = .6 + Math.random() * 1.6; f.dodge = null; // the way is shut: turn back
}
// v31: a townsperson's way to a spot round whatever stands between (houses, stalls, fountains): null when the straight line
// is clear, else the corners of a short way round (A* on a 0.75 m grid near the two ends, pulled taut), or null when there
// is none within reach (the walk then goes straight as before and gives up if it sticks)
// wet(x, z): optional, true where the way may not go either (Roy 27.10: the townsfolk keep out of the water, poi.js Townsfolk)
export function routeAround(C, x0, z0, x1, z1, r = .4, wet = null) {
  const bad = (x, z) => C.blocked(x, z, r) || (wet ? wet(x, z) : false);
  const free = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / .4)); for (let i = 1; i < n; i++) { const u = i / n; if (bad(ax + (bx - ax) * u, az + (bz - az) * u)) return false; } return true; };
  if (free(x0, z0, x1, z1)) return null;
  const G = .75, pad = 9, ox = Math.min(x0, x1) - pad, oz = Math.min(z0, z1) - pad, W = Math.ceil((Math.abs(x1 - x0) + 2 * pad) / G) + 1, H = Math.ceil((Math.abs(z1 - z0) + 2 * pad) / G) + 1;
  if (W * H > 9000) return null;
  const cell = (x, z) => Math.round((z - oz) / G) * W + Math.round((x - ox) / G), cx = (i) => ox + (i % W) * G, cz = (i) => oz + Math.floor(i / W) * G;
  const s0 = cell(x0, z0), s1 = cell(x1, z1), blk = new Int8Array(W * H).fill(-1), gS = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1);
  const isBlk = (i) => { if (blk[i] < 0) blk[i] = i !== s0 && i !== s1 && bad(cx(i), cz(i)) ? 1 : 0; return blk[i] === 1; };
  const h = (i) => Math.hypot(cx(i) - x1, cz(i) - z1), open = [s0]; gS[s0] = 0;
  const fS = new Float32Array(W * H).fill(Infinity); fS[s0] = h(s0);
  let found = false, it = 0;
  while (open.length && it++ < 6000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (fS[open[k]] < fS[open[bi]]) bi = k;
    const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (c === s1) { found = true; break; }
    const ci = c % W, cj = Math.floor(c / W);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const n = nj * W + ni; if (isBlk(n)) continue;
      if (di && dj && (isBlk(cj * W + ni) || isBlk(nj * W + ci))) continue; // (no cutting a corner)
      const gg = gS[c] + (di && dj ? 1.414 : 1) * G; if (gg >= gS[n]) continue;
      gS[n] = gg; fS[n] = gg + h(n); from[n] = c; if (!open.includes(n)) open.push(n);
    }
  }
  if (!found) return null;
  const pts = []; for (let c = s1; c !== -1 && c !== s0; c = from[c]) pts.push([cx(c), cz(c)]); pts.reverse(); pts[pts.length - 1] = [x1, z1];
  // pulled taut: from each corner straight on to the furthest one in clear sight
  const out = []; let ax = x0, az = z0, i = 0;
  while (i < pts.length) { let j = pts.length - 1; while (j > i && !free(ax, az, pts[j][0], pts[j][1])) j--; out.push({ x: pts[j][0], z: pts[j][1] }); ax = pts[j][0]; az = pts[j][1]; i = j + 1; }
  return out;
}
// Roy (city53): BETA ONLINE only, the crowd's idlers (the ones who just stand about) are 60% fewer: two of every five stay, the walkers
// and the campaign's crowd are untouched
export const IDLE_KEEP = .4;
export const thinIdle = (idle) => (isOnline() ? idle.filter((_, i) => i % 5 === 1 || i % 5 === 3) : idle);
export class Crowds {
  constructor(g) { this.g = g; this.towns = []; this.live = new Set(); this.acc = 0; }
  // paths: [{pts: [[x, z]...], loop, w}] polylines to walk; n: how many citizens
  add(id, cx, cz, r, paths, n, idle = []) { idle = thinIdle(idle); if (paths.length || idle.length) this.towns.push({ id, cx, cz, r, paths: paths.filter((q) => q.pts.length > 1), idle, n: paths.length ? n : 0, set: null }); }
  build(T) {
    const g = this.g, geo = crowdGeo(), R = PR.rng(T.cx * .37 + T.cz * .71), n = T.n + T.idle.length, M = [];
    for (const k of ['cloth', 'skin', 'carry', 'hull']) { const im = new THREE.InstancedMesh(geo[k], k === 'hull' ? hullMat() : crowdMat(k), n); im.castShadow = k === 'cloth'; im.receiveShadow = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(T.cx, g.world.ground(T.cx, T.cz), T.cz), T.r + 30); im.name = 'crowd_' + k; g.scene.add(im); M.push(im); }
    const C = new THREE.Color(), lens = T.paths.map((q) => { let L = 0; q.cum = [0]; for (let i = 1; i < q.pts.length; i++) { L += Math.hypot(q.pts[i][0] - q.pts[i - 1][0], q.pts[i][1] - q.pts[i - 1][1]); q.cum.push(L); } q.len = L; return L; });
    // Roy 27.10 ("the village NPCs shouldn't walk through water"): each path marked wet or dry every WET_STEP (a street that
    // runs over a canal with no bridge, a farm track through a stream); nobody starts on a wet stretch or on a path that is
    // all water, and a walker turns back where the water starts (place)
    for (const q of T.paths) { const m = Math.ceil(q.len / WET_STEP) + 1; q.wet = new Uint8Array(m); q.dryN = 0; for (let i = 0; i < m; i++) { const P = pathAt(q, i * WET_STEP); if (g.world.depthAt(P.x, P.z) > 0) q.wet[i] = 1; else q.dryN++; } }
    const total = T.paths.reduce((a, q) => a + (q.dryN ? q.len : 0), 0) || 1, folk = [];
    for (let i = 0; i < n; i++) {
      const idle = i >= T.n ? T.idle[i - T.n] : null;
      let path = null;
      if (!idle) { let u = R() * total; for (const q of T.paths) { if (!q.dryN) continue; if (u < q.len) { path = q; break; } u -= q.len; } path ||= T.paths.find((q) => q.dryN) || null; }
      if (!idle && !path || idle && g.world.depthAt(idle.x, idle.z) > 0) continue; // (every path under water, or a standing spot in it: nobody there)
      const f = { path, idle, s: path ? drySpot(path, R() * path.len) : 0, dir: R() < .5 ? 1 : -1, sp: .9 + R() * .55, off: (R() - .5) * (path ? (path.w || 3) * .7 : 0), ph: R() * TAU, sc: .9 + R() * .14, carry: R() < .22, night: R() < .3, x: 0, z: 0, ry: 0, wait: 0 };
      f.cc = new THREE.Color(CLOTH[Math.floor(R() * CLOTH.length)]).multiplyScalar((.9 + R() * .15) * (PXART ? CLOTH_NB : 1));
      const sk = SKIN[Math.floor(R() * SKIN.length)]; f.sk = new THREE.Color(sk[0], sk[1], sk[2]);
      M[0].setColorAt(i, f.cc); M[1].setColorAt(i, f.sk); M[2].setColorAt(i, C.setRGB(1, 1, 1));
      folk.push(f);
    }
    // round 33 (CHARS, folk.js): each citizen keeps one of the kit's looks (by town and place in the crowd): near the
    // point of interest drawn in full, further out these light figures in that look's own colours
    // round 33 (NPC): from its own land's pool of looks (npcs.js REGIONS), dealt out so no face comes twice in the first
    // pool's worth; each a touch broader or slighter than the next (f.sx)
    const pool = REGIONS[regionOf(T.id)].pool;
    if (PXART) folk.forEach((f, i) => {
      const L = folkLook(f.look = folkIndex(T.id, i, pool), pool), s = new THREE.Color(L.skin), b0 = SKIN0;
      f.cc.set(L.c1).multiplyScalar(CLOTH_NB); f.sk.setRGB(s.r / b0.r, s.g / b0.g, s.b / b0.b);
    });
    for (const f of folk) f.sx = .94 + R() * .12;
    T.set = { M, folk, fk: PXART ? new FolkSet(g, folk, T.cx, g.world.ground(T.cx, T.cz), T.cz, T.r, pool) : null };
    this.place(T, 0, 0);
  }
  drop(T) { for (const im of T.set.M) { im.removeFromParent(); im.dispose(); } T.set.fk?.dispose(); T.set = null; }
  // everyone walks, but only those near the camera's point of interest are drawn: packed to the front of the instance
  // buffers (the carriers on their own) so a big city's crowd costs the few dozen in view, not all of it
  place(T, dt0, t) {
    const g = this.g, { M, folk } = T.set, night = g.world.sky?.night > .55, Mx = this._M ||= new THREE.Matrix4(), Q = this._Q ||= new THREE.Quaternion(), V = this._V ||= new THREE.Vector3(), S = this._S ||= new THREE.Vector3(), E = this._E ||= new THREE.Euler();
    const cam = g.cam, fp = cam?.look || g.player.pos, ch = cam?.pos ? Math.max(0, cam.pos.y - fp.y) : 20, rr = 46 + ch * .9;
    let j = 0, jc = 0; const fk = T.set.fk; fk?.begin(); const fr = T.fr = (T.fr || 0) + 1; // (each town its own count: one shared by every live town moved by their number a frame, and with 2 or 4 of them some walkers' turn never came)
    folk.forEach((f, i) => {
      if (night && !f.night) return;
      let bob = 0, dt = dt0;
      // cores (Roy 29.10, "too heavy"): a walker well out of the drawn square round the point of interest steps a quarter
      // as often, with the time saved up (the same walk in bigger steps; it is never drawn there, and the square's edge is
      // 46 m or more away, so it is back on every frame long before anyone could see it)
      if (!f.idle && dt0) {
        if (Math.abs(f.x - fp.x) > rr + 8 || Math.abs(f.z - fp.z) > rr + 8) { f.acc = (f.acc || 0) + dt0; if ((fr + i) & 3) return; dt = Math.min(.25, f.acc); f.acc = 0; }
        else if (f.acc) { dt = Math.min(.25, dt0 + f.acc); f.acc = 0; }
      }
      if (f.idle) {
        if ((f.chk = (f.chk || 0) - dt) <= 0) { f.chk = 2; const pt = (this._pt ||= { x: 0, z: 0 }); pt.x = f.idle.x; pt.z = f.idle.z; if (this.g.world.collide.resolve(pt, FOLK_R, false)) { f.idle.x = pt.x; f.idle.z = pt.z; } } // (v31: an idler is never left standing inside a stall or a fountain)
        f.x = f.idle.x; f.z = f.idle.z; bob = Math.sin(t * 1.3 + f.ph) * .01;
        // round 33 (NPC): one standing about turns to look as V passes close, then back to the street
        const pp = g.player.pos, dv = Math.hypot(pp.x - f.x, pp.z - f.z), want = dv < 4.5 ? 1 : 0;
        f.gw = (f.gw || 0) + (want - (f.gw || 0)) * Math.min(1, dt * 2.5);
        const a0 = f.idle.ry + Math.sin(t * .4 + f.ph) * .4, a1 = Math.atan2(pp.x - f.x, pp.z - f.z), d = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        f.ry = a0 + d * f.gw;
      }
      else {
        const q = f.path;
        if (f.wait > 0) f.wait -= dt;
        else { const s1 = f.s + f.dir * f.sp * dt, P1 = pathAt(q, q.loop ? (s1 % q.len + q.len) % q.len : Math.max(0, Math.min(q.len, s1)), _pw); if (this.g.world.depthAt(P1.x, P1.z) > 0) { f.dir = -f.dir; f.wait = .8 + Math.random() * 2; f.dodge = null; } else f.s = s1; } // (Roy 27.10: back from the water's edge)
        if (q.loop) f.s = (f.s % q.len + q.len) % q.len;
        else if (f.s > q.len || f.s < 0) { f.dir = -f.dir; f.s = Math.max(0, Math.min(q.len, f.s)); f.wait = 1 + Math.random() * 3; f.dodge = null; }
        const P0 = pathAt(q, f.s);
        // v31 (Roy: "in the towns the NPCs walk through things: houses, fountains"): they keep to the right of the street,
        // but look a few steps ahead, and step aside round a fountain, a stall, a statue or a house's corner (or turn back
        // where the way is shut), easing across as people do; and wherever they are, never inside anything solid
        if (f.wait <= 0 && (f.aheadT = (f.aheadT ?? Math.random() * .3) - dt) <= 0) { f.aheadT = .22 + Math.random() * .12; steer(this.g.world.collide, f, q); }
        const want = f.dodge ?? f.off * f.dir, lmax = (.55 + .45 * f.sp) * dt;
        f.lat = f.lat == null || !dt ? want : f.lat + Math.max(-lmax, Math.min(lmax, want - f.lat));
        let x = P0.x - P0.dz * f.lat, z = P0.z + P0.dx * f.lat;
        const pt = (this._pt ||= { x: 0, z: 0 }); pt.x = x; pt.z = z;
        if (this.g.world.collide.resolve(pt, FOLK_R, false)) { x = pt.x; z = pt.z; if ((f.pushT = (f.pushT || 0) + dt) > 1.2) { f.dir = -f.dir; f.wait = .5 + Math.random(); f.dodge = null; f.pushT = 0; } } else f.pushT = 0;
        if (this.g.world.depthAt(x, z) > 0) { x = P0.x; z = P0.z; f.lat = 0; f.dodge = null; } // (a step aside never into a canal or the sea: back on the dry middle of the way)
        // facing: where they are actually going (a step aside turns them a little), eased
        const mx = x - f.x, mz = z - f.z, a1 = dt && mx * mx + mz * mz > 1e-6 && f.wait <= 0 ? Math.atan2(mx, mz) : Math.atan2(P0.dx * f.dir, P0.dz * f.dir);
        f.ry = f.ry == null || !dt ? a1 : f.ry + wrapA(a1 - f.ry) * Math.min(1, dt * 8);
        f.x = x; f.z = z;
        if (f.wait <= 0) bob = Math.abs(Math.sin(t * 6.5 * f.sp + f.ph)) * .06;
      }
      if (Math.abs(f.x - fp.x) > rr || Math.abs(f.z - fp.z) > rr) return;
      const y = g.world.ground(f.x, f.z) + bob;
      Mx.compose(V.set(f.x, y, f.z), Q.setFromEuler(E.set(0, f.ry, f.wait > 0 || f.idle ? 0 : Math.sin(t * 6.5 * f.sp + f.ph) * .05)), S.set(f.sc * (f.sx || 1), f.sc, f.sc * (f.sx || 1)));
      const lv = fk ? fk.near(f, Math.hypot(f.x - fp.x, f.z - fp.z)) : 0;
      if (lv) { fk.put(f, Mx, !f.idle && f.wait <= 0, f.sp, lv); return; } // drawn as a figure, in full or the middle one (folk.js)
      M[0].setMatrixAt(j, Mx); M[1].setMatrixAt(j, Mx); M[3].setMatrixAt(j, Mx); M[0].setColorAt(j, f.cc); M[1].setColorAt(j, f.sk);
      if (f.carry) M[2].setMatrixAt(jc++, Mx);
      j++;
    });
    M[0].count = M[1].count = M[3].count = j; M[2].count = jc;
    fk?.end(t, M[0].visible);
    for (const im of M) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  update(dt) {
    const g = this.g, p = g.player?.pos; if (!p) return;
    this.acc += dt; this.t = (this.t || 0) + dt;
    if (this.acc > .5) {
      this.acc = 0;
      for (const T of this.towns) {
        const d = Math.hypot(p.x - T.cx, p.z - T.cz), want = !g.world.realm && d < T.r + 90;
        if (want && !T.set) { this.build(T); this.live.add(T); } else if (!want && T.set && d > T.r + 130 || g.world.realm && T.set) { this.drop(T); this.live.delete(T); }
      }
    }
    folkTick();
    for (const T of this.live) {
      const d = Math.hypot(p.x - T.cx, p.z - T.cz);
      for (const im of T.set.M) im.visible = d < T.r + 110;
      T.set.fk?.visible(d < T.r + 110);
      if (d < T.r + 70) this.place(T, dt, this.t);
    }
  }
}
