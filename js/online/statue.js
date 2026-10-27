// BETA ONLINE (Roy 27.10): the coffee statue in the starting village. A young man in a t-shirt with a backpack on both
// shoulders, a takeaway cup of coffee in his left hand at belly height and his right index finger dipped INTO it, with
// question marks floating round his head and rising from the cup: a modern, slightly odd statue on a plinth in the
// hamlet near Elaia where every new online character first stands (play.js onlineSpawn). Online only: main.js imports
// this module only when isOnline(), so the campaign never builds, draws or collides with any of it.
//
// Five versions to choose from, ?statue=1..5 (default STATUE_DEFAULT): the pose and props are the same in all five, only the
// material and the question marks change.
//   1 painted (polychrome, as Greek statues once were), close to the reference's colours, white marble plinth; pale teal
//     question marks glowing softly, floating and slowly bobbing
//   2 white marble, classical; the question marks carved in marble, held up on thin bronze rods
//   3 bronze with a green patina (the nose, the dipping finger and the cup's rim rubbed bright by passers-by); teal-white
//     glowing question marks, and a faint steam of small ones rising from the cup
//   4 gilded, on a dark stone plinth; golden question marks orbiting slowly round the head
//   5 weathered limestone with moss and cracks (an old, forgotten statue); the cup is a tiny fountain, water welling over
//     the finger and trickling down into a shallow basin on the plinth, and the question marks are drifting mist
//
// Cheap to draw: the statue and its plinth are baked into one vertex-coloured mesh (props.js bake); the question marks
// are one instanced mesh (two with the glow's halo); version 5 adds the fountain's three water meshes (fountainfx.js).
// Nothing is allocated per frame, and the marks only move while she is near.
//   buildStatue(option) -> { root, marks, update(dt, t, camera), colliders, option }   (local: faces +z, ground at y 0)
//   statueSpot(g, T)    -> { x, z, ry, hamlet } where it stands: beside the spawn's road, toward the hamlet
//   placeStatue(g)      -> the placed statue (g.statue), with its plinth solid in g.world.collide
import * as THREE from '../three.module.min.js';
import { box, tcyl } from '../models.js';
import { bake } from '../props.js';
import { toonRamp } from '../render.js';
import { fountainFx } from '../fountainfx.js';
import * as T from '../terrain.js';
import { onlineSpawn } from './play.js';

export const STATUE_OPTIONS = [1, 2, 3, 4, 5];
export const STATUE_DEFAULT = 1; // (until Roy picks one)
export function statueOption(search) {
  try { const n = +new URLSearchParams(search ?? location.search).get('statue'); if (STATUE_OPTIONS.includes(n)) return n; } catch { /* no location */ }
  return STATUE_DEFAULT;
}

const TAU = Math.PI * 2;
// the plinth (metres) and the figure on it (built at life size in its own units, then scaled up a little: a statue)
const PL = { base: 1.7, baseH: .2, body: 1.3, bodyH: .58, cap: 1.46, capH: .14, foot: .6 };
const TOP = PL.baseH + PL.bodyH + PL.capH; // the plinth's top, where his feet stand
const FIG = 1.42;
const HALF = PL.base / 2; // the plinth's footprint (its collider)

// ------------------------------------------------------------------ the palettes (one per version)
// Every part of the figure is painted by role; each version maps the roles to its own colours.
const POLY = {
  skin: '#e7b48e', skin2: '#d9a07a', nose: '#d39a74', hair: '#3a2416', beard: '#4a2f1d', brow: '#2e1c10', frame: '#3b3b40',
  eyeW: '#f4efe6', eye: '#2a1a12', teeth: '#fbf8f0', mouth: '#7a3a2c',
  shirt: '#2c3550', shirt2: '#232a40', pants: '#34352f', pants2: '#2a2b26', shoe: '#2a2624', sole: '#d8d2c6',
  pack: '#6c7074', pack2: '#565a5e', strap: '#7a7e82', buckle: '#2a2a2e',
  cup: '#f2efe8', sleeve: '#9a6434', coffee: '#3a2214', finger: '#e7b48e', rim: '#f2efe8',
  pl: '#eee8d8', pl2: '#dcd3c0', pl3: '#c7bca5', plaque: '#b0702f', plaque2: '#e2ab38', rod: '#7f4c22',
};
// a single stone or metal in four tones: the body (a), what is set back or carved apart (b: the hair, the trousers, the
// pack), its highlights (c) and the deep cuts that draw the face (d: the glasses, the eyes, the smile)
const mono = (a, b, c, d, extra = {}) => {
  const o = {};
  for (const k of Object.keys(POLY)) o[k] = a;
  Object.assign(o, { hair: b, beard: b, brow: d, frame: d, eye: d, mouth: d, buckle: d, coffee: d, shirt2: b, pants: b, pants2: b, shoe: b, pack: b, pack2: d, strap: a, sleeve: b, nose: c, teeth: c, eyeW: c, sole: c, rim: c, finger: a }, extra);
  return o;
};
const PALS = {
  1: POLY,
  2: { ...mono('#f1ebdc', '#d2c8b2', '#fffcf4', '#8c8170'), pl: '#e9e2d0', pl2: '#d6cdb9', pl3: '#bfb49c', plaque: '#b0702f', plaque2: '#d9a441', rod: '#8a5a2a' },
  3: { ...mono('#62a18b', '#467a69', '#86c2ab', '#24463c', { nose: '#7fb39b', finger: '#c8904a', rim: '#d6a05c', sleeve: '#a0703a', teeth: '#a8dccb' }), pl: '#e3dccb', pl2: '#cfc6b1', pl3: '#b4a98f', plaque: '#5f9d88', plaque2: '#c08a48', rod: '#3e6e60' },
  4: { ...mono('#e6b546', '#bf8a2a', '#fbe08e', '#6e4a10'), pl: '#34313c', pl2: '#26242d', pl3: '#46424f', plaque: '#e2ab38', plaque2: '#f7d67e', rod: '#b07a20' },
  5: { ...mono('#cbc1a8', '#aea38a', '#ddd4bd', '#6f6754', { coffee: '#3f84ad' }), pl: '#bdb39a', pl2: '#a39a82', pl3: '#cfc6ae', plaque: '#a99e85', plaque2: '#8a806b', rod: '#a99e85', moss: '#6f8a3e', moss2: '#55702f', crack: '#5e5646' },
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
// the same "?" built from boxes into a group (the carved marble ones, the plaque's): baked with the statue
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
// where the cup stands and where the dipping finger goes (figure units; facing +z, his left hand at +x)
const CUP = { x: .08, y: 1.0, z: .31, r: .082, rb: .066, h: .2 };
const CUP_TOP = CUP.y + CUP.h / 2;
export const FIGURE = { CUP, CUP_TOP, FINGER_TIP: [.06, CUP_TOP - .07, .31] };

function figure(f, P, opt) {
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
  // his left arm (+x): down to the elbow, the forearm forward, the hand round the cup from its outer side
  const sh = 1.44;
  seg(f, [.235, sh + .01, 0], [.27, 1.18, .03], .1, .11, S('skin'));
  seg(f, [.235, sh + .02, 0], [.255, 1.32, .012], .125, .135, S('shirt')); // the short sleeve
  seg(f, [.27, 1.18, .03], [.175, 1.03, .27], .088, .09, S('skin'));
  box(f, .06, .12, .11, S('skin'), .175, CUP.y + .005, CUP.z - .005); // the palm on the cup's side
  for (let i = 0; i < 4; i++) box(f, .075, .026, .03, S(i === 0 ? 'skin2' : 'skin'), .14 - (i === 3 ? .005 : 0), CUP.y + .05 - i * .03, CUP.z + CUP.r - .005); // fingers round its front, from the side
  seg(f, [.16, CUP.y + .06, CUP.z - .05], [.095, CUP.y + .07, CUP.z - .075], .03, .03, S('skin')); // the thumb behind the rim
  // the cup: a white takeaway cup in a brown sleeve, open, coffee in it
  tcyl(f, CUP.r, CUP.rb, CUP.h - .01, S('cup'), CUP.x, CUP.y - .005, CUP.z, 8);
  tcyl(f, CUP.r * .985 + .006, CUP.rb * 1.04 + .008, CUP.h * .42, S('sleeve'), CUP.x, CUP.y - .01, CUP.z, 8);
  tcyl(f, CUP.r + .008, CUP.r + .006, .018, S('rim'), CUP.x, CUP_TOP - .006, CUP.z, 8);
  tcyl(f, CUP.r - .01, CUP.r - .01, .01, S('coffee'), CUP.x, CUP_TOP - .004, CUP.z, 8);
  // his right arm (-x): down to the elbow, the forearm across his front, the hand over the cup, index finger down into it
  seg(f, [-.235, sh + .01, 0], [-.29, 1.2, .06], .1, .11, S('skin'));
  seg(f, [-.235, sh + .02, 0], [-.262, 1.33, .03], .125, .135, S('shirt'));
  seg(f, [-.29, 1.2, .06], [-.075, 1.18, .29], .088, .09, S('skin'));
  const hx = -.02, hy = 1.18, hz = .3; // the back of the hand, palm down
  box(f, .1, .06, .1, S('skin'), hx, hy, hz).rotation.z = -.25;
  for (let i = 0; i < 3; i++) box(f, .035, .05, .027, S('skin2'), .03, hy - .035, hz - .035 + i * .03); // curled fingers under the knuckles
  seg(f, [-.03, hy - .02, hz + .045], [.02, hy - .045, hz + .065], .03, .03, S('skin')); // the thumb
  const tip = FIGURE.FINGER_TIP;
  seg(f, [.03, hy + .005, hz + .005], [tip[0] - .005, CUP_TOP + .03, tip[2]], .032, .032, S('finger')); // the index finger, bent down
  seg(f, [tip[0] - .005, CUP_TOP + .03, tip[2]], tip, .03, .03, S('finger')); // its tip, in the coffee
  void opt;
}

// ------------------------------------------------------------------ the plinth
function plinth(r, P, opt) {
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
  if (opt === 5) { // the basin on top: a low rim round a shallow pool he stands in
    for (const [w, d, x, z] of [[PL.cap, .1, 0, PL.cap / 2 - .05], [PL.cap, .1, 0, -PL.cap / 2 + .05], [.1, PL.cap, PL.cap / 2 - .05, 0], [.1, PL.cap, -PL.cap / 2 + .05, 0]]) box(r, w, .12, d, P.pl3, x, TOP + .06, z);
    box(r, PL.cap - .2, .02, PL.cap - .2, '#3f84ad', 0, TOP + .07, 0);
  }
}

// version 5: moss on everything that faces up, cracks down the plinth and the figure, a chipped corner
function weather(r, f, P) {
  const R = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const M = [P.moss, P.moss2];
  // the plinth: moss along the cap's edges and down the base, cracks on its faces
  for (let i = 0; i < 14; i++) {
    const side = i % 4, u = (R() - .5) * (PL.cap - .2), w = .12 + R() * .25;
    const [x, z, sw, sd] = side === 0 ? [u, PL.cap / 2 - .1, w, .14] : side === 1 ? [u, -PL.cap / 2 + .1, w, .14] : side === 2 ? [PL.cap / 2 - .1, u, .14, w] : [-PL.cap / 2 + .1, u, .14, w];
    box(r, sw + .02, .035, sd + .02, M[i % 2], x * 1.01, TOP + .005 + (i % 3) * .005, z * 1.01);
  }
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10, x = Math.cos(a) * (PL.base / 2 - .05), z = Math.sin(a) * (PL.base / 2 - .05);
    box(r, .2 + R() * .2, .05, .2 + R() * .2, M[i % 2], x, PL.baseH + .01, z);
  }
  for (let k = 0; k < 4; k++) box(r, .04 + R() * .05, .08 + R() * .2, .03, M[k % 2], -PL.body / 2 + .05 + R() * .3, PL.baseH + .1 + R() * .3, PL.body / 2 + .01); // creeping up the front
  const crack = (x0, y0, z0, n, dx, face) => { // a zigzag crack down a face (face: 'z' front, 'x' side)
    let x = x0, y = y0;
    for (let i = 0; i < n; i++) { const w = .02, h = .07 + R() * .05; if (face === 'z') box(r, w, h, .01, P.crack, x, y, z0); else box(r, .01, h, w, P.crack, z0, y, x); y -= h * .9; x += (R() - .5) * .06 + dx; }
  };
  crack(.42, TOP - .2, PL.body / 2 + .006, 5, -.005, 'z');
  crack(-.2, TOP - .25, PL.body / 2 + .006, 3, .01, 'z');
  crack(.3, TOP - .22, PL.body / 2 + .006, 4, .01, 'x');
  // the figure: moss on the hair, the shoulders, the top of the pack, the shoes; cracks on the shirt and a leg
  for (const [w, d, x, y, z] of [[.24, .2, -.02, 1.925, -.03], [.12, .12, .07, 1.99, .09], [.1, .22, .2, 1.505, -.02], [.1, .2, -.21, 1.505, -.02], [.3, .12, 0, 1.455, -.18], [.12, .2, -.1, .105, .04], [.1, .14, .1, .105, .07]]) box(f, w, .025, d, M[(x * 100 | 0) & 1], x, y, z);
  for (const [x, y, z, n] of [[.06, 1.36, .119, 4], [-.1, .7, .085, 3]]) { let xx = x, yy = y; for (let i = 0; i < n; i++) { box(f, .014, .05, .006, P.crack, xx, yy, z); yy -= .045; xx += (i % 2 ? .012 : -.01); } }
}

// ------------------------------------------------------------------ the question marks
// where they float, in figure units: a cluster beside his head (his right, the viewer's left) and a few rising from the cup
// [x, y, z, size(m tall, figure units), phase]
const HEAD_Q = [[-.4, 1.95, .14, .2, 0], [-.58, 1.74, .16, .25, 1.3], [-.36, 2.2, .1, .17, 2.1], [-.66, 2.06, .1, .22, .7], [-.44, 1.52, .2, .15, 2.9], [-.22, 2.38, .08, .13, 3.7]];
const CUP_Q = [[.2, 1.27, .46, .12, .4], [.3, 1.4, .47, .16, 1.8], [.1, 1.5, .5, .2, 3.1]];
// version 4: the golden ones circle his head on a tilted ring
const ORBIT_N = 7;
// version 3's steam and version 5's mist: small ones rising from the cup and fading, on a loop
const STEAM_N = 6, MIST_N = 9;

function markMaterials(opt) {
  if (opt === 4) return { core: new THREE.MeshToonMaterial({ color: '#f2c14a', emissive: '#6a4300', gradientMap: toonRamp() }) };
  if (opt === 5) return { core: new THREE.MeshBasicMaterial({ color: '#e8f2f8', transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending }), halo: new THREE.MeshBasicMaterial({ color: '#6f8796', transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }) };
  const core = new THREE.MeshBasicMaterial({ color: opt === 3 ? '#e8fff9' : '#bff3e6', fog: true });
  const halo = new THREE.MeshBasicMaterial({ color: opt === 3 ? '#8af0e0' : '#7fe6d4', transparent: true, opacity: .38, depthWrite: false });
  return { core, halo };
}

// ------------------------------------------------------------------ build
export function buildStatue(option = STATUE_DEFAULT) {
  const opt = STATUE_OPTIONS.includes(+option) ? +option : STATUE_DEFAULT, P = PALS[opt];
  const root = new THREE.Group(); root.name = 'coffeeStatue';
  plinth(root, P, opt);
  const f = new THREE.Group(); f.position.y = TOP + (opt === 5 ? .02 : 0); f.scale.setScalar(FIG); root.add(f);
  figure(f, P, opt);
  if (opt === 5) weather(root, f, P);
  // figure units -> the root's
  const F = (x, y, z) => [x * FIG, f.position.y + y * FIG, z * FIG];
  // version 2: the carved marble question marks, each held up on a thin bronze rod: from his backpack (the head's), from the cup's rim
  if (opt === 2) {
    // the head's: rods sprouting from the top of his backpack, like antennae
    const rod = (a, b) => { seg(root, a, b, .016, .016, P.rod); box(root, .04, .04, .04, P.rod, a[0], a[1], a[2]); };
    for (const [k, [x, y, z, s]] of HEAD_Q.entries()) {
      const px = s / QH * FIG, [X, Y, Z] = F(x * .9, y, z * .5 - .05);
      qmarkBoxes(root, px, P.teeth, X, Y, Z, 0, -.2); rod(F(-.05 - k * .025, 1.44, -.2 - (k % 2) * .03), [X, Y - (QH / 2 - .2) * px, Z]);
    }
    for (const [x, y, z, s] of CUP_Q) {
      const px = s / QH * FIG, [X, Y, Z] = F(x, y, z), [cx, cy, cz] = F(CUP.x + .035, CUP_TOP - .005, CUP.z - .04); // (the rod from the cup's back rim, clear of his fingers)
      qmarkBoxes(root, px, P.teeth, X, Y, Z, 0, -.2); seg(root, [cx, cy, cz], [X, Y - (QH / 2 - .2) * px, Z], .014, .014, P.rod);
    }
  }
  bake(root);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // the floating marks: one instanced mesh (and its halo)
  const M = markMaterials(opt);
  const list = []; // { x, y, z, s, ph, kind } in the root's units; kind: 'bob' | 'orbit' | 'rise'
  if (opt === 1 || opt === 3) for (const q of [...HEAD_Q, ...CUP_Q]) { const [x, y, z] = F(q[0], q[1], q[2]); list.push({ x, y, z, s: q[3] * FIG / QH, ph: q[4], kind: 'bob' }); }
  if (opt === 3) for (let i = 0; i < STEAM_N; i++) list.push({ x: 0, y: 0, z: 0, s: .045 * FIG / QH * 2.2, ph: i / STEAM_N, kind: 'rise' });
  if (opt === 4) for (let i = 0; i < ORBIT_N; i++) list.push({ x: 0, y: 0, z: 0, s: (.17 + (i % 3) * .035) * FIG / QH, ph: i / ORBIT_N, kind: 'orbit' });
  if (opt === 5) for (let i = 0; i < MIST_N; i++) list.push({ x: 0, y: 0, z: 0, s: (.17 + (i % 3) * .06) * FIG / QH, ph: i / MIST_N, kind: 'mist' });
  const marks = [];
  const mk = (material, k) => { const im = new THREE.InstancedMesh(qmarkGeo(k), material, list.length); im.userData.dynamic = true; im.userData.noBake = true; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.userData.scaleK = k; root.add(im); marks.push(im); return im; };
  if (list.length) { if (M.halo) { const h = mk(M.halo, .5); h.userData.halo = true; h.renderOrder = 2; } mk(M.core, 0).renderOrder = 3; }
  // (the marks drawn adding light fade through their colour)
  for (const im of marks) if (im.material.blending === THREE.AdditiveBlending) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3).fill(1), 3); }

  // version 5: the fountain: water welling up over the finger and back into the cup, brimming over onto his fingers
  let fx = null;
  if (opt === 5) {
    fx = fountainFx();
    const tip = FIGURE.FINGER_TIP;
    // a little jet welling up beside the finger, arching over its knuckle and back into the cup
    const arc = (a, b, hgt, n = 6) => Array.from({ length: n + 1 }, (_, k) => { const u = k / n; return F(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * hgt, a[2] + (b[2] - a[2]) * u); });
    fx.fall(arc([CUP.x + .03, CUP_TOP, CUP.z + .02], [tip[0] - .035, CUP_TOP + .08, tip[2] + .01], .1), .028, .022);
    fx.fall(arc([CUP.x + .045, CUP_TOP, CUP.z - .02], [CUP.x - .045, CUP_TOP, CUP.z + .03], .13), .022, .018);
    // brimming over: down the cup's front onto his fingers, and off the outer side of his hand in drops
    fx.fall([F(CUP.x - .03, CUP_TOP + .005, CUP.z + CUP.r), F(CUP.x - .035, CUP.y + .06, CUP.z + CUP.r + .012), F(CUP.x - .04, CUP.y - .07, CUP.z + CUP.r + .018), F(CUP.x - .04, CUP.y - .12, CUP.z + CUP.r + .02)], .03, .016);
    const [px, py, pz] = F(CUP.x, CUP_TOP - .004, CUP.z); fx.pool(px, py - .002, pz, (CUP.r - .01) * FIG, { seg: 8 });
    fx.splash(...F(CUP.x + .02, CUP_TOP, CUP.z), .5);
    fx.pool(0, TOP + .08, 0, (PL.cap - .2) / 2, { w: PL.cap - .2, d: PL.cap - .2 });
    fx.build(root);
  }

  // per frame (nothing allocated): the marks face the camera and move
  const qInv = new THREE.Quaternion(), qFace = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const [cx, cy, cz] = F(CUP.x, CUP_TOP, CUP.z), [hx, hy, hz] = F(0, 1.75, 0);
  function update(dt, t, camera) {
    if (!marks.length) return;
    root.getWorldQuaternion(qInv).invert();
    if (camera) qFace.copy(qInv).multiply(camera.quaternion); else qFace.identity();
    for (let i = 0; i < list.length; i++) {
      const L = list[i]; let x = L.x, y = L.y, z = L.z, s = L.s, a = 1, roll = 0;
      if (L.kind === 'bob') { y += Math.sin(t * 1.1 + L.ph * 1.7) * .06; x += Math.sin(t * .6 + L.ph) * .02; roll = Math.sin(t * .8 + L.ph) * .12; }
      else if (L.kind === 'orbit') { const w = t * .45 + L.ph * TAU; x = hx + Math.cos(w) * .62; z = hz + Math.sin(w) * .62; y = hy + .25 + Math.sin(w * 2 + L.ph * 5) * .08 + Math.sin(w) * .12; roll = Math.sin(w) * .2; }
      else if (L.kind === 'rise') { const u = (t * .22 + L.ph) % 1; x = cx + Math.sin(u * 9 + L.ph * 6) * .05 + (L.ph - .5) * .08; y = cy + .04 + u * .75; z = cz + .03; s = L.s * (.5 + u * .9); a = Math.sin(Math.PI * Math.min(1, u * 1.15)); roll = Math.sin(u * 7 + L.ph * 4) * .3; }
      else if (L.kind === 'mist') { const u = (t * .09 + L.ph) % 1, side = i % 3; const bx = side === 0 ? cx + .1 : hx - .5 - (i % 2) * .25, by = side === 0 ? cy + .08 : hy - .1; x = bx + (side === 0 ? u * .55 : 0) + Math.sin(u * 5 + i) * .1; y = by + u * (side === 0 ? .8 : 1.1); z = (side === 0 ? cz + .15 : hz + .15) + Math.cos(u * 4 + i) * .08; s = L.s * (.7 + u * .6); a = Math.sin(Math.PI * u); roll = Math.sin(u * 6 + i) * .25; }
      e.set(0, 0, roll); q2.setFromEuler(e).premultiply(qFace); v.set(x, y, z);
      for (const im of marks) {
        // a fading mark: through its colour where the material adds light (the halo, the mist), else it shrinks away
        const k = im.instanceColor ? 1 : Math.max(.05, a);
        sc.set(s * k, s * k, s * k);
        m4.compose(v, q2, sc); im.setMatrixAt(i, m4);
        if (im.instanceColor) { col.setScalar(a); im.setColorAt(i, col); }
      }
    }
    for (const im of marks) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
  update(0, 0, null);
  const colliders = [{ type: 'box', x: 0, z: 0, hw: HALF, hd: HALF, rot: 0 }];
  return { root, marks, update, colliders, option: opt, top: TOP, height: TOP + 2 * FIG };
}

// ------------------------------------------------------------------ where it stands
// Beside the road the new character first stands on, a few steps toward the hamlet and off to one side, so it is the
// first thing in view without being in the way: clear of every house, well, shrine, pen and tree of the hamlet and of the
// villagers' idle spots, off the road, on gentle ground. Facing the follow camera (it looks from the south-east,
// main.js g.cam.yaw), turned a little toward the road she arrives on.
export function statueSpot(g, Tm = T) {
  const at = onlineSpawn(g, Tm), H = (g.poiHamlets || []).find((h) => h.id === at.hamlet);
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
  const up = Math.sign(-(-dz) * Math.sin(Math.PI / 4) - dx * Math.cos(Math.PI / 4)) || 1;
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
  const cam = Math.PI / 4, toSpawn = Math.atan2(at.x - best.x, at.z - best.z);
  let da = toSpawn - cam; da = Math.atan2(Math.sin(da), Math.cos(da));
  return { x: best.x, z: best.z, ry: cam + Math.max(-.45, Math.min(.45, da * .35)), hamlet: H?.id || null };
}

// ------------------------------------------------------------------ place it in the world (online only)
export function placeStatue(g, { option = statueOption() } = {}) {
  if (!g.scene || !g.world) return null;
  if (g.statue?.root.parent === g.scene) return g.statue;
  g.statue?.dispose(); // (one left from an earlier world: Back to title, then into the world again)
  const W = g.world, scene = g.scene;
  const at = statueSpot(g, T), S = buildStatue(option), root = S.root;
  root.position.set(at.x, g.world.ground(at.x, at.z), at.z); root.rotation.y = at.ry;
  g.scene.add(root);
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
    if ((tGround -= dt) <= 0) { tGround = 1; root.position.y = W.ground(at.x, at.z); }
    S.update(dt, t, g.R?.camera);
  } });
  // (tests, and a change of version: take it all away again)
  const dispose = () => { gone = true; scene.remove(root); if (col) W.collide.remove(col); if (g.statue === st) g.statue = null; };
  const st = g.statue = { ...S, at, collider: col, dispose };
  return st;
}
