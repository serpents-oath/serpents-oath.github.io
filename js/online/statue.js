// BETA ONLINE (Roy 27.10): the statue in the starting village. A young man in a t-shirt with a backpack on both shoulders,
// a clear glass of water in his left hand at belly height and his right index finger dipped INTO the water, with pale teal
// question marks glowing softly round his head and rising from the glass, floating and slowly bobbing: a modern, slightly
// odd statue, painted (polychrome, as Greek statues once were) on a white marble plinth, in the hamlet near Elaia where
// every new online character first stands (play.js onlineSpawn). Online only: main.js imports this module only when
// isOnline(), so the campaign never builds, draws or collides with any of it.
// (Roy picked the painted one of five versions, and swapped the takeaway coffee for a glass of water.)
//
// Cheap to draw: the statue and its plinth are baked into one vertex-coloured mesh (props.js bake); the glass of water is
// four small see-through meshes; the question marks are one instanced mesh and its halo. Nothing is allocated per frame,
// and the marks only move while she is near.
//   buildStatue()    -> { root, marks, glass, update(dt, t, camera), colliders, top, height }   (local: faces +z, ground y 0)
//   statueSpot(g, T) -> { x, z, ry, hamlet } where it stands: beside the spawn's road, toward the hamlet
//   placeStatue(g)   -> the placed statue (g.statue), with its plinth solid in g.world.collide
import * as THREE from '../three.module.min.js';
import { box, animateRig } from '../models.js';
import { makeVillager } from '../cast.js';
import { bake } from '../props.js';
import * as T from '../terrain.js';
import { onlineSpawn } from './play.js';
import { VIEW_YAW } from '../view.js';

// the plinth (metres) and the figure on it (built at life size in its own units, then scaled up a little: a statue)
const PL = { base: 1.7, baseH: .2, body: 1.3, bodyH: .58, cap: 1.46, capH: .14, foot: .6 };
const TOP = PL.baseH + PL.bodyH + PL.capH; // the plinth's top, where his feet stand
const FIG = 1.42;
const HALF = PL.base / 2; // the plinth's footprint (its collider)

// ------------------------------------------------------------------ the colours
const P = {
  skin: '#e7b48e', skin2: '#d9a07a', nose: '#d39a74', hair: '#3a2416', beard: '#4a2f1d', brow: '#2e1c10', frame: '#3b3b40',
  eyeW: '#f4efe6', eye: '#2a1a12', teeth: '#fbf8f0', mouth: '#7a3a2c',
  shirt: '#2c3550', shirt2: '#232a40', pants: '#34352f', pants2: '#2a2b26', shoe: '#2a2624', sole: '#d8d2c6',
  pack: '#6c7074', pack2: '#565a5e', strap: '#7a7e82', buckle: '#2a2a2e', finger: '#e7b48e',
  pl: '#eee8d8', pl2: '#dcd3c0', pl3: '#c7bca5', plaque: '#b0702f', plaque2: '#e2ab38',
};

// ------------------------------------------------------------------ the question mark, in pixels
// a bold 6 x 8 pixel "?" (row 0 at the top), one pixel deep: one geometry, centred, one unit per pixel
const QM = ['.####.', '##..##', '....##', '...##.', '..##..', '..##..', '......', '..##..'];
const QW = QM[0].length, QH = QM.length;
const qGeos = new Map();
function qmarkGeo(grow = 0) { // grow: each pixel run widened by this much on every side (the glow's halo round the strokes)
  if (qGeos.has(grow)) return qGeos.get(grow);
  const pos = [], nor = [], idx = [];
  const cube = (cx, cy, w, h) => { // one run of pixels as a box (w x h x 1)
    const B = new THREE.BoxGeometry(w + grow * 2, h + grow * 2, 1); B.translate(cx, cy, -grow * 2); // (the halo sits just behind)
    const P = B.attributes.position, N = B.attributes.normal, I = B.index, o = pos.length / 3;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); }
    for (let i = 0; i < I.count; i++) idx.push(o + I.getX(i));
    B.dispose();
  };
  QM.forEach((row, r) => { // runs along each row
    for (let c = 0; c < QW;) {
      if (row[c] !== '#') { c++; continue; }
      let e = c; while (e < QW && row[e] === '#') e++;
      cube((c + e) / 2 - QW / 2, QH / 2 - r - .5, e - c, 1); c = e;
    }
  });
  const qGeo = new THREE.BufferGeometry();
  qGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); qGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  qGeo.setIndex(idx); qGeo.computeBoundingSphere(); qGeos.set(grow, qGeo);
  return qGeo;
}
// the same "?" built from boxes into a group (the plaque's): baked with the statue
function qmarkBoxes(parent, px, color, x, y, z, ry = 0, rx = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, 0); parent.add(g);
  QM.forEach((row, r) => { for (let c = 0; c < QW;) { if (row[c] !== '#') { c++; continue; } let e = c; while (e < QW && row[e] === '#') e++; box(g, (e - c) * px, px, px, color, ((c + e) / 2 - QW / 2) * px, (QH / 2 - r - .5) * px, 0); c = e; } });
  return g;
}

// ------------------------------------------------------------------ the figure
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
// a box from point a to point b (w across, d deep): an arm, a finger, a strap
function seg(parent, a, b, w, d, color, twist = 0) {
  _a.fromArray(a); _b.fromArray(b); _d.subVectors(_b, _a); const len = _d.length();
  const m = box(parent, w, len, d, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.quaternion.setFromUnitVectors(_Y, _d.normalize());
  if (twist) m.rotateY(twist);
  return m;
}
// where the glass stands and where the dipping finger goes (figure units; facing +z, his left hand at +x)
const CUP = { x: .08, y: 1.0, z: .31, r: .08, rb: .068, h: .2 };
const CUP_TOP = CUP.y + CUP.h / 2, WATER = CUP_TOP - .05; // the water's surface, a little under the rim
export const FIGURE = { CUP, CUP_TOP, WATER, FINGER_TIP: [.06, WATER - .035, .31] };

function figure(f, P) {
  const S = (k) => P[k];
  // feet and legs (dark trousers, trainers)
  for (const s of [-1, 1]) {
    box(f, .135, .09, .28, S('shoe'), s * .1, .055, .035);
    box(f, .14, .03, .29, S('sole'), s * .1, .015, .035);
    box(f, .145, .8, .165, S('pants'), s * .095, .49, 0);
    box(f, .15, .05, .17, S('pants2'), s * .095, .13, .002); // the hem over the shoe
    box(f, .02, .5, .01, S('pants2'), s * .095 + s * .03, .5, .084); // a crease
  }
  box(f, .37, .15, .2, S('pants'), 0, .91, 0);
  // the t-shirt, a little loose at the hem, a crew neck
  box(f, .4, .5, .22, S('shirt'), 0, 1.18, 0);
  box(f, .43, .2, .235, S('shirt'), 0, 1.37, 0);
  box(f, .41, .05, .228, S('shirt2'), 0, .955, 0);
  box(f, .17, .03, .15, S('shirt2'), 0, 1.475, 0);
  box(f, .02, .14, .01, S('shirt2'), -.08, 1.16, .111); // a fold where the shirt bunches
  // neck and head
  box(f, .11, .08, .11, S('skin'), 0, 1.515, 0);
  const H = { y: 1.71, z: .14 }; // the head's middle, its face
  box(f, .27, .31, .28, S('skin'), 0, H.y, 0);
  for (const s of [-1, 1]) box(f, .035, .065, .055, S('skin2'), s * .145, 1.715, -.005); // ears
  box(f, .045, .065, .045, S('nose'), 0, 1.7, H.z + .015);
  // eyes, brows, the round thin glasses (a voxel ring round each eye, a bridge, temples back to the ears)
  for (const s of [-1, 1]) {
    const ex = s * .058, ey = 1.738, fz = H.z + .012;
    box(f, .048, .028, .01, S('eyeW'), ex, ey, H.z + .002);
    box(f, .02, .028, .012, S('eye'), ex + s * -.006, ey, H.z + .004);
    box(f, .062, .015, .016, S('brow'), ex, 1.778, H.z + .004);
    // the ring: top and bottom bars, sides, rounded corners
    box(f, .056, .011, .012, S('frame'), ex, ey + .038, fz);
    box(f, .056, .011, .012, S('frame'), ex, ey - .038, fz);
    box(f, .011, .052, .012, S('frame'), ex - .041, ey, fz);
    box(f, .011, .052, .012, S('frame'), ex + .041, ey, fz);
    for (const cx of [-1, 1]) for (const cy of [-1, 1]) box(f, .013, .013, .012, S('frame'), ex + cx * .033, ey + cy * .03, fz);
    box(f, .012, .011, .15, S('frame'), s * .142, ey + .012, .065); // the temple
    box(f, .03, .011, .012, S('frame'), s * .12, ey + .012, H.z + .006);
  }
  box(f, .03, .01, .012, S('frame'), 0, 1.748, H.z + .012); // the bridge
  // the short dark beard and moustache, and a big friendly smile showing teeth
  box(f, .25, .05, .02, S('beard'), 0, 1.583, H.z + .002); // the chin
  box(f, .2, .03, .2, S('beard'), 0, 1.552, .05); // under the chin
  for (const s of [-1, 1]) {
    box(f, .02, .12, .2, S('beard'), s * .136, 1.625, .045); // along the jaw up to the ears
    box(f, .035, .045, .012, S('beard'), s * .107, 1.625, H.z + .002); // the cheeks' beard, below the smile
    box(f, .02, .07, .02, S('hair'), s * .136, 1.705, .02); // sideburns
  }
  box(f, .11, .016, .014, S('beard'), 0, 1.672, H.z + .006); // the moustache
  // the big smile: a curve, wide at the top, the teeth showing, its corners turned up into the cheeks
  box(f, .092, .02, .01, S('teeth'), 0, 1.646, H.z + .004);
  box(f, .06, .012, .01, S('teeth'), 0, 1.632, H.z + .004);
  box(f, .06, .01, .01, S('mouth'), 0, 1.622, H.z + .004);
  for (const s of [-1, 1]) { box(f, .018, .012, .01, S('mouth'), s * .036, 1.629, H.z + .004); box(f, .014, .014, .01, S('mouth'), s * .051, 1.643, H.z + .004); box(f, .012, .012, .01, S('mouth'), s * .058, 1.656, H.z + .004); }
  for (const s of [-1, 1]) box(f, .04, .022, .006, S('skin2'), s * .078, 1.692, H.z + .003); // round cheeks lifted by the smile
  // short hair swept up at the front
  box(f, .29, .075, .29, S('hair'), 0, 1.885, -.005);
  box(f, .29, .035, .03, S('hair'), 0, 1.86, H.z + .002);
  box(f, .22, .06, .09, S('hair'), .01, 1.93, .085);
  box(f, .15, .045, .07, S('hair'), .025, 1.965, .11);
  box(f, .27, .21, .035, S('hair'), 0, 1.79, -.148);
  for (const s of [-1, 1]) box(f, .025, .1, .22, S('hair'), s * .142, 1.815, -.03);
  // the backpack on both shoulders
  box(f, .34, .42, .14, S('pack'), 0, 1.24, -.18);
  box(f, .27, .16, .05, S('pack2'), 0, 1.11, -.272);
  box(f, .1, .03, .06, S('pack2'), 0, 1.465, -.17); // the handle
  for (const s of [-1, 1]) {
    box(f, .055, .022, .25, S('strap'), s * .125, 1.49, -.01); // over the shoulder
    seg(f, [s * .125, 1.48, .12], [s * .135, 1.02, .118], .05, .02, S('strap'));
    box(f, .06, .025, .025, S('buckle'), s * .132, 1.26, .126);
  }
  // his left arm (+x): down to the elbow, the forearm forward, the hand round the glass from its outer side
  const sh = 1.44;
  seg(f, [.235, sh + .01, 0], [.27, 1.18, .03], .1, .11, S('skin'));
  seg(f, [.235, sh + .02, 0], [.255, 1.32, .012], .125, .135, S('shirt')); // the short sleeve
  seg(f, [.27, 1.18, .03], [.175, 1.03, .27], .088, .09, S('skin'));
  box(f, .06, .12, .11, S('skin'), .175, CUP.y + .005, CUP.z - .005); // the palm on the glass's side
  for (let i = 0; i < 4; i++) box(f, .075, .026, .03, S(i === 0 ? 'skin2' : 'skin'), .14 - (i === 3 ? .005 : 0), CUP.y + .05 - i * .03, CUP.z + CUP.r - .005); // fingers round its front, from the side
  seg(f, [.16, CUP.y + .06, CUP.z - .05], [.095, CUP.y + .07, CUP.z - .075], .03, .03, S('skin')); // the thumb behind the rim
  // (the glass of water itself is see-through: glassOfWater, built apart from the baked stone)
  // his right arm (-x): down to the elbow, the forearm across his front, the hand over the glass, index finger down into it
  seg(f, [-.235, sh + .01, 0], [-.29, 1.2, .06], .1, .11, S('skin'));
  seg(f, [-.235, sh + .02, 0], [-.262, 1.33, .03], .125, .135, S('shirt'));
  seg(f, [-.29, 1.2, .06], [-.075, 1.18, .29], .088, .09, S('skin'));
  const hx = -.02, hy = 1.18, hz = .3; // the back of the hand, palm down
  box(f, .1, .06, .1, S('skin'), hx, hy, hz).rotation.z = -.25;
  for (let i = 0; i < 3; i++) box(f, .035, .05, .027, S('skin2'), .03, hy - .035, hz - .035 + i * .03); // curled fingers under the knuckles
  seg(f, [-.03, hy - .02, hz + .045], [.02, hy - .045, hz + .065], .03, .03, S('skin')); // the thumb
  const tip = FIGURE.FINGER_TIP;
  seg(f, [.03, hy + .005, hz + .005], [tip[0] - .005, CUP_TOP + .03, tip[2]], .032, .032, S('finger')); // the index finger, bent down
  seg(f, [tip[0] - .005, CUP_TOP + .03, tip[2]], tip, .03, .03, S('finger')); // its tip, in the water
}

// ------------------------------------------------------------------ the plinth
function plinth(r, P) {
  box(r, PL.base + .1, PL.foot, PL.base + .1, P.pl3, 0, -PL.foot / 2, 0); // the footing, sunk into the ground
  box(r, PL.base, PL.baseH, PL.base, P.pl2, 0, PL.baseH / 2, 0);
  box(r, PL.body, PL.bodyH, PL.body, P.pl, 0, PL.baseH + PL.bodyH / 2, 0);
  box(r, PL.body + .08, .06, PL.body + .08, P.pl2, 0, PL.baseH + .03, 0); // a moulding at the foot
  box(r, PL.cap, PL.capH, PL.cap, P.pl2, 0, TOP - PL.capH / 2, 0);
  box(r, PL.body + .06, .05, PL.body + .06, P.pl3, 0, TOP - PL.capH - .025, 0);
  // the plaque: no words, only a small "?" in relief
  const pz = PL.body / 2 + .012, py = PL.baseH + PL.bodyH / 2;
  box(r, .62, .36, .024, P.plaque, 0, py, pz);
  box(r, .56, .3, .01, P.plaque2, 0, py, pz + .013);
  qmarkBoxes(r, .034, P.plaque, 0, py + .005, pz + .025);
}

// ------------------------------------------------------------------ the glass of water
// A clear tumbler (eight-sided, like everything round in the game): faint glass walls seen from both sides, a thicker
// base, a bright rim, two white glints down its front; the water inside up to a little under the rim, its surface lighter.
// See-through, so kept out of the bake; drawn water first, then the glass over it (the finger and fingers show through).
function glassOfWater(F) {
  const g = new THREE.Group(); g.name = 'glassOfWater';
  const [x, y, z] = F(CUP.x, CUP.y, CUP.z); g.position.set(x, y, z); g.scale.setScalar(FIG);
  const see = (color, opacity, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...o });
  const add = (geo, m, order, py = 0) => { const k = new THREE.Mesh(geo, m); k.position.y = py; k.renderOrder = order; k.castShadow = k.receiveShadow = false; g.add(k); return k; };
  const h = CUP.h, base = .022, wTop = WATER - CUP.y, wr = (u) => CUP.rb + (CUP.r - CUP.rb) * u - .006; // (the inner radius at height u of the glass)
  const wb = -h / 2 + base, wh = wTop - wb, uT = (wTop + h / 2) / h, uB = base / h;
  add(new THREE.CylinderGeometry(wr(uT), wr(uB), wh, 8), see('#2f8fd4', .62), 1, wb + wh / 2); // the water
  add(new THREE.CylinderGeometry(wr(uT) - .002, wr(uT) - .002, .004, 8), see('#9fe2fa', .9), 2, wTop); // its surface
  add(new THREE.CylinderGeometry(wr(uT) * .55, wr(uT) * .55, .005, 8), see('#effbff', .85), 2, wTop + .001); // a gleam on it
  add(new THREE.CylinderGeometry(CUP.rb + base * (CUP.r - CUP.rb) / h, CUP.rb, base, 8), see('#d8f2fa', .55), 3, -h / 2 + base / 2); // the thick base
  add(new THREE.CylinderGeometry(CUP.r, CUP.rb, h, 8, 1, true), see('#eaf8ff', .16, { side: THREE.DoubleSide }), 4); // the walls
  add(new THREE.CylinderGeometry(CUP.r + .004, CUP.r + .004, .014, 8, 1, true), see('#ffffff', .95, { side: THREE.DoubleSide }), 5, h / 2 - .007); // the rim
  const glint = see('#ffffff', .8);
  for (const [a, w, hh] of [[-.62, .014, .15], [-.32, .007, .1], [.7, .008, .12]]) { // glints down its front, the brightest toward the light
    const k = add(new THREE.BoxGeometry(w, hh, .002), glint, 6, .01);
    k.position.x = Math.sin(a) * (CUP.r - .004); k.position.z = Math.cos(a) * (CUP.r - .004); k.rotation.y = a;
  }
  g.traverse((o) => { o.userData.dynamic = true; o.userData.noBake = true; });
  return g;
}

// ------------------------------------------------------------------ the question marks
// where they float, in figure units: a cluster beside his head (his right, the viewer's left) and a few rising from the glass
// [x, y, z, size(m tall, figure units), phase]
const HEAD_Q = [[-.4, 1.95, .14, .2, 0], [-.58, 1.74, .16, .25, 1.3], [-.36, 2.2, .1, .17, 2.1], [-.66, 2.06, .1, .22, .7], [-.44, 1.52, .2, .15, 2.9], [-.22, 2.38, .08, .13, 3.7]];
// (the glass's: up and off to his left of it and close to his chest, so from the play camera above none hides the glass)
const CUP_Q = [[.27, 1.28, .3, .12, .4], [.37, 1.43, .28, .16, 1.8], [.33, 1.55, .26, .18, 3.1]];

// ------------------------------------------------------------------ build
export function buildStatue() {
  const root = new THREE.Group(); root.name = 'waterStatue';
  plinth(root, P);
  const f = new THREE.Group(); f.position.y = TOP; f.scale.setScalar(FIG); root.add(f);
  figure(f, P);
  const F = (x, y, z) => [x * FIG, f.position.y + y * FIG, z * FIG]; // figure units -> the root's
  bake(root);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const glass = glassOfWater(F); root.add(glass);

  // the floating marks: one instanced mesh, and its halo (the same marks a little bolder, just behind, faint)
  const core = new THREE.MeshBasicMaterial({ color: '#bff3e6' });
  const haloM = new THREE.MeshBasicMaterial({ color: '#7fe6d4', transparent: true, opacity: .38, depthWrite: false });
  const list = [...HEAD_Q, ...CUP_Q].map(([x, y, z, s, ph]) => { const [X, Y, Z] = F(x, y, z); return { x: X, y: Y, z: Z, s: s * FIG / QH, ph }; });
  const mk = (material, grow, order) => { const im = new THREE.InstancedMesh(qmarkGeo(grow), material, list.length); im.userData.dynamic = true; im.userData.noBake = true; im.frustumCulled = false; im.castShadow = im.receiveShadow = false; im.renderOrder = order; root.add(im); return im; };
  const marks = [mk(haloM, .5, 7), mk(core, 0, 8)];

  // per frame (nothing allocated): the marks face the camera, bob and sway
  const qInv = new THREE.Quaternion(), qFace = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function update(dt, t, camera) {
    root.getWorldQuaternion(qInv).invert();
    if (camera) qFace.copy(qInv).multiply(camera.quaternion); else qFace.identity();
    for (let i = 0; i < list.length; i++) {
      const L = list[i];
      e.set(0, 0, Math.sin(t * .8 + L.ph) * .12); q2.setFromEuler(e).premultiply(qFace);
      v.set(L.x + Math.sin(t * .6 + L.ph) * .02, L.y + Math.sin(t * 1.1 + L.ph * 1.7) * .06, L.z); sc.setScalar(L.s);
      m4.compose(v, q2, sc);
      for (const im of marks) im.setMatrixAt(i, m4);
    }
    for (const im of marks) im.instanceMatrix.needsUpdate = true;
  }
  update(0, 0, null);
  const colliders = [{ type: 'box', x: 0, z: 0, hw: HALF, hd: HALF, rot: 0 }];
  return { root, marks, glass, update, colliders, top: TOP, height: TOP + 2 * FIG };
}

// ------------------------------------------------------------------ where it stands
// Beside the road the new character first stands on, a few steps toward the hamlet and off to one side, so it is the
// first thing in view without being in the way: clear of every house, well, shrine, pen and tree of the hamlet and of the
// villagers' idle spots, off the road, on gentle ground. Facing the follow camera (it looks from the south,
// main.js g.cam.yaw), turned a little toward the road she arrives on.
// Roy 27.10: "in the village you start in, put the statue in the middle of the village": where the start hamlet keeps
// its middle open for it (poi.js H.plaza), it stands there, facing the follow camera, turned a little toward the road she
// arrives on; the old spot beside the road only when the hamlet has no green (a world laid out before it had one).
export function statueSpot(g, Tm = T) {
  const at = onlineSpawn(g, Tm), H = (g.poiHamlets || []).find((h) => h.id === at.hamlet);
  if (H?.plaza) {
    const cam = VIEW_YAW, toSpawn = Math.atan2(at.x - H.plaza.x, at.z - H.plaza.z);
    let da = toSpawn - cam; da = Math.atan2(Math.sin(da), Math.cos(da));
    return { x: H.plaza.x, z: H.plaza.z, ry: cam + Math.max(-.45, Math.min(.45, da * .35)), hamlet: H.id, middle: true };
  }
  const town = Tm.PLACES?.elaia, tx = H ? H.cx : town?.x ?? at.x + 10, tz = H ? H.cz : town?.z ?? at.z;
  let dx = tx - at.x, dz = tz - at.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  const R = HALF + .9, lots = H?.lots || [], trees = H?.trees || [], idle = H?.crowd?.idle || [];
  const clear = (x, z) => {
    for (const l of lots) if (Math.hypot(l.x - x, l.z - z) < (l.rad || 1) + R + .6) return false;
    for (const t of trees) if (Math.hypot(t.x - x, t.z - z) < R + 1.6) return false;
    for (const p of idle) if (Math.hypot(p.x - x, p.z - z) < R + 1.5) return false;
    if (Tm.roadAt(x, z) < R + 3.2) return false;
    const h0 = Tm.heightAt(x, z); let lo = h0, hi = h0;
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const h = Tm.heightAt(x + u * R, z + v * R); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo < .7;
  };
  // the side away from the follow camera first (higher on the screen, clear of the action bar)
  const up = Math.sign(dz * Math.sin(VIEW_YAW) - dx * Math.cos(VIEW_YAW)) || 1;
  let best = null;
  for (const d of [6, 7, 5, 8, 9, 10, 11, 12, 13, 14]) {
    for (const l0 of [2.5, 3.5, 4.5, 5.5, 6.5, -2.5, -3.5, -4.5, -5.5, -6.5]) {
      const lat = l0 * up;
      const x = at.x + dx * d - dz * lat, z = at.z + dz * d + dx * lat;
      if (clear(x, z)) { best = { x, z }; break; }
    }
    if (best) break;
  }
  best ||= { x: at.x + dx * 8 - dz * 4, z: at.z + dz * 8 + dx * 4 };
  const cam = VIEW_YAW, toSpawn = Math.atan2(at.x - best.x, at.z - best.z);
  let da = toSpawn - cam; da = Math.atan2(Math.sin(da), Math.cos(da));
  return { x: best.x, z: best.z, ry: cam + Math.max(-.45, Math.min(.45, da * .35)), hamlet: H?.id || null };
}

// ------------------------------------------------------------------ place it in the world (online only)
export function placeStatue(g) {
  if (!g.scene || !g.world) return null;
  if (g.statue?.root.parent === g.scene) return g.statue;
  g.statue?.dispose(); // (one left from an earlier world: Back to title, then into the world again)
  const W = g.world, scene = g.scene;
  const at = statueSpot(g, T), S = buildStatue(), root = S.root;
  root.position.set(at.x, g.world.ground(at.x, at.z), at.z); root.rotation.y = at.ry;
  g.scene.add(root);
  const W0 = worshippers(g, at);
  // the plinth is solid (collide.js boxes turn by -rotation.y)
  const c = S.colliders[0];
  const col = g.world.collide?.add({ type: 'box', x: at.x, z: at.z, hw: c.hw, hd: c.hd, rot: -at.ry, kind: 'statue' });
  // its marks move while she is near; it settles onto the ground as the land streams in under it
  let tGround = 0, t = 0, gone = false;
  g.updaters.push({ fn: (dt) => {
    if (gone) return false;
    t += dt;
    const P = g.player?.pos; if (!P) return;
    const d = Math.hypot(P.x - at.x, P.z - at.z); if (d > 90) return;
    if ((tGround -= dt) <= 0) { tGround = 1; root.position.y = W.ground(at.x, at.z); W0.ground(); }
    S.update(dt, t, g.R?.camera);
    if (d < 60) W0.update(dt);
  } });
  // (tests, and a new world: take it all away again)
  const dispose = () => { gone = true; scene.remove(root); if (col) W.collide.remove(col); W0.dispose(); if (g.statue === st) g.statue = null; };
  const st = g.statue = { ...S, at, collider: col, dispose, worshippers: W0.list };
  return st;
}

// ------------------------------------------------------------------ the worshippers (Roy 27.10: "show people praying to it")
// A few villagers (cast.js makeVillager, the hamlet's own folk) kneel on one knee round the plinth, on its front and its
// sides (so from the follow camera they never hide him), each turned to the statue and praying (the pray gesture of npcs.js: now and
// then the palms lifted to the sky and the face raised, then lowered), each on a clock of its own, with a slow breath and
// sway. Each is a small solid circle. Their rigs animate only while she is near (placeStatue's updater).
export const WORSHIP = { n: 4, r: 2.45, arc: [-1.75, -.62, .62, 1.75] }; // how many, how far from his middle (m), where round him (rad from his front)
function worshippers(g, at) {
  const W = g.world, list = [], cols = [], st = { moving: false, kneel: true, calm: true };
  WORSHIP.arc.slice(0, WORSHIP.n).forEach((a0, i) => {
    const a = at.ry + a0, x = at.x + Math.sin(a) * WORSHIP.r, z = at.z + Math.cos(a) * WORSHIP.r;
    const r = makeVillager(4101 + i * 37);
    r.root.position.set(x, W.ground(x, z), z); r.root.rotation.y = Math.atan2(at.x - x, at.z - z); // facing him
    r.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.scene.add(r.root);
    const c = W.collide?.add({ type: 'circle', x, z, r: .38, kind: 'worshipper' }); if (c) cols.push(c);
    list.push({ rig: r, x, z, t: i * 4.1 + 1.3, sway: i * 1.7 });
  });
  // One knee down, the other foot flat (the pose models.js gives the player's own kneel, set here outright: for a villager's
  // plain rig animateRig's walk-IK and smoothing left the legs half-way, one thigh forward, the other turned, a skirt in the
  // ground), the back straight with a slight bow, the hands joined at the breast; now and then the palms lifted, the face raised.
  const pose = (w, dt) => {
    const r = w.rig, ph = (w.t % 16) / 16, up = ph < .3 ? Math.sin(ph / .3 * Math.PI) : 0, br = Math.sin(w.t * .5 + w.sway);
    animateRig(r, dt, st);
    r.hip.position.y = .5; r.hip.rotation.set(0, 0, 0);
    r.legL.rotation.set(-1.45, 0, 0); r.kneeL.rotation.set(1.5, 0, 0); r.legR.rotation.set(.25, 0, 0); r.kneeR.rotation.set(1.65, 0, 0);
    r.torso.rotation.set(.1 + br * .02 + up * -.06, 0, 0);
    for (const [arm, elb, sd] of [[r.armL, r.elbowL, 1], [r.armR, r.elbowR, -1]]) {
      arm.rotation.set(-.62 - up * 1.0, 0, sd * (.2 - up * .1)); // (the hands in at the breast; lifted forward and up, a little apart)
      elb.rotation.set(-1.55 + up * .85, 0, 0);
    }
    r.head.rotation.set(.1 - up * .4, 0, 0);
  };
  for (const w of list) for (let k = 0; k < 20; k++) pose(w, 1 / 30); // (kneeling from the first frame)
  return {
    list,
    update(dt) { for (const w of list) { w.t += dt; pose(w, dt); } },
    ground() { for (const w of list) w.rig.root.position.y = W.ground(w.x, w.z); },
    dispose() { for (const w of list) w.rig.root.removeFromParent(); for (const c of cols) W.collide?.remove(c); list.length = 0; },
  };
}
