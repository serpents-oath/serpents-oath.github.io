// BETA ONLINE, SPECIAL EVENT "TARTARUS": the land's body (Roy 19.11; the spec's art bible: "Tartarus IS the land": the head
// and mouth are terrain, the hands are limbs of the world; modelled stone blocks, not a painting). Everything stone is ONE
// skinned mesh and everything that glows is ONE more (Documentation/PERFORMANCE_RULES.md rule 1: 2 draws + 1 in the sun's
// shadow pass for the whole arena, whatever moves): the floor with the maw's hole and its terraced skirt, the throat, the
// buried head with its upper jaw, the six hands with their fingers, the barrier's fourteen wrists and chains, the chain
// anchors, the fists, the small hands of the condemned and the prison pillars. Each moving piece is a "bone" that is not an
// object of the scene: its matrix is written here once a frame from a pivot, an offset and three angles, so three never
// walks it (and stillgroups.js / freeze.js never see it). Built from boxes with a small painted stone texture and vertex
// colours (the game's toon ramp, render.js toonRamp); the post pass draws the outlines as on everything else.
//   buildTartarus() -> { root, bone(name), bones, update(), dispose(), glow (the material: its colour is the pulse), tris }
//   Metres from the arena's middle; y = 0 is the arena's floor. The head lies towards core.js MOUTH_A.
import * as THREE from '../../../three.module.min.js';
import { toonRamp } from '../../../render.js';
import { TT, MOUTH_A, HAND_SLOTS, ANCHORS, MAW, PILLARS, pillarAt } from './core.js';

export const LIFT = 4.5;          // m: the floor stands this far over the highest ground under the arena
export const SKIRT = [[TT.arenaR + .5, 0], [35, -1.5], [40, -3.5], [47, -7.5]]; // the terraces round it: [radius, height] (the deck walks the same line: arena.js)
export const skirtY = (r) => { if (r <= SKIRT[0][0]) return 0; for (let i = 1; i < SKIRT.length; i++) if (r <= SKIRT[i][0]) { const [a, ya] = SKIRT[i - 1], [b, yb] = SKIRT[i]; return ya + (yb - ya) * (r - a) / (b - a); } return -99; };
export const HAND_S = .72;        // the hands' size (their height: ~10 m)
export const N_FIST = 3, N_SMALL = 14, N_PRISON = 6;

const C = { basalt: '#3b3442', dark: '#2a2530', stone: '#6b5d68', stone2: '#85747c', lime: '#b3a391', lime2: '#cdbfa8', bronze: '#93602c', bronze2: '#b98a45', tooth: '#e2d4b8', tooth2: '#bfae92',
  throat: '#1d0c12', crimson: '#6e1a1c', banner: '#57161c', lava: '#ff7a22', hot: '#ffd070', ember: '#ff4a1e', blood: '#b3201c', violet: '#9a5cf0', violet2: '#c9a4ff' };

function stoneTex() {
  const S = 32, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = 222 + Math.floor(rnd() * 4) * 9; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, 1, 1); }
  x.fillStyle = 'rgb(150,146,150)'; // the joints of the blocks: courses 8 px high, every other one shifted
  for (let r = 0; r < 4; r++) { x.fillRect(0, r * 8, S, 1); for (let c = 0; c < 2; c++) x.fillRect((c * 16 + (r % 2) * 8 + 3) % S, r * 8, 1, 8); }
  x.fillStyle = 'rgb(186,180,184)'; for (let k = 0; k < 14; k++) x.fillRect(Math.floor(rnd() * S), Math.floor(rnd() * S), 1 + Math.floor(rnd() * 2), 1); // chips
  x.fillStyle = 'rgb(255,255,255)'; for (let r = 0; r < 4; r++) x.fillRect(0, r * 8 + 1, S, 1); // the lit top edge of each course
  const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTartarus() {
  const bones = [], byName = new Map();
  const mkBone = (name, px = 0, py = 0, pz = 0, parent = -1, yaw = 0) => {
    const b = { name, i: bones.length, parent, pivot: new THREE.Vector3(px, py, pz), pos: new THREE.Vector3(), rx: 0, ry: 0, rz: 0, s: 1, qy: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), qyi: null, m: new THREE.Matrix4(), obj: new THREE.Bone() };
    b.qyi = b.qy.clone().invert(); bones.push(b); byName.set(name, b); return b.i;
  };
  // two piles of vertices: stone (lit) and glow (unlit)
  const mkPile = () => ({ pos: [], nor: [], col: [], uv: [], si: [], idx: [] });
  const stone = mkPile(), glow = mkPile();
  const col = new THREE.Color(), v = new THREE.Vector3(), n = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let hs = 1; const jit = () => ((hs = (hs * 1103515245 + 12345) >>> 0) / 4294967296);
  // a frame: where a part's own metres sit in the arena (origin, yaw: its +z turned to face yaw's direction, scale)
  const frame = (x, y, z, yaw = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
  const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  // a box of w x h x d centred at (x, y, z) of frame F, turned by o.rx / ry / rz about its centre; o.glow: unlit; o.taper: its top face x this
  function box(bone, F, w, h, d, x, y, z, color, o = {}) {
    const P = o.glow ? glow : stone, base = P.pos.length / 3, k = o.glow ? 1 : .9 + jit() * .2, uo = jit(), vo = jit(), tp = o.taper ?? 1;
    col.set(color); if (!o.glow) col.multiplyScalar(k);
    M.compose(v.set(x, y, z), q.setFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0)), n.set(1, 1, 1)).premultiply(F);
    const sc = Math.cbrt(Math.abs(F.determinant()));
    for (let f = 0; f < 6; f++) {
      const [nx, ny, nz] = FACES[f], ax = nx ? 2 : 0, ay = ny ? 2 : 1; // the face's two in-plane axes
      for (let c = 0; c < 4; c++) {
        const su = c === 0 || c === 3 ? -1 : 1, sv = c < 2 ? -1 : 1, p = [nx, ny, nz];
        if (nx) { p[2] = su * -nx; p[1] = sv; } else if (ny) { p[0] = su; p[2] = sv * -ny; } else { p[0] = su * nz; p[1] = sv; }
        const top = p[1] > 0 ? tp : 1;
        v.set(p[0] * w / 2 * top, p[1] * h / 2, p[2] * d / 2 * top).applyMatrix4(M); P.pos.push(v.x, v.y, v.z);
        n.set(nx, ny, nz).transformDirection(M); P.nor.push(n.x, n.y, n.z);
        const sh = o.glow ? 1 : ny > 0 ? 1.06 : ny < 0 ? .7 : 1; P.col.push(col.r * sh, col.g * sh, col.b * sh);
        const dims = [w, h, d]; P.uv.push(uo + p[ax] * dims[ax] * sc / 8, vo + p[ay] * dims[ay] * sc / 8);
        P.si.push(bone);
      }
      P.idx.push(base + f * 4, base + f * 4 + 1, base + f * 4 + 2, base + f * 4, base + f * 4 + 2, base + f * 4 + 3);
    }
  }
  const I = new THREE.Matrix4();

  // ---------------------------------------------------------------- the floor, its skirt, the maw's hole and the throat
  const bFloor = mkBone('floor');
  {
    const P = stone, RINGS = [0, 6, 12, 18, 24, TT.arenaR + .5], SEG = 56;
    const inHole = (x, z) => Math.hypot(x - MAW.x, z - MAW.z) < MAW.r;
    const vert = (r, a, y, c, ny = 1, nr = 0) => { P.pos.push(Math.sin(a) * r, y, Math.cos(a) * r); P.nor.push(Math.sin(a) * nr, ny, Math.cos(a) * nr); P.col.push(c.r, c.g, c.b); P.uv.push(Math.sin(a) * r / 8, Math.cos(a) * r / 8); P.si.push(bFloor); return P.pos.length / 3 - 1; };
    for (let ri = 0; ri < RINGS.length - 1; ri++) for (let s = 0; s < SEG; s++) { // flagstones: every cell its own shade
      const a0 = s / SEG * Math.PI * 2, a1 = (s + 1) / SEG * Math.PI * 2, r0 = RINGS[ri], r1 = RINGS[ri + 1], am = (a0 + a1) / 2, rm = (r0 + r1) / 2;
      if (inHole(Math.sin(am) * rm, Math.cos(am) * rm)) continue;
      const slab = Math.floor(s / (ri < 2 ? 4 : 2)) + ri * 7; col.set((slab * 7 + ri) % 5 === 0 ? C.stone2 : (slab + ri) % 3 === 0 ? C.basalt : C.stone).multiplyScalar(.82 + ((slab * 2654435761 >>> 0) % 100) / 100 * .22);
      const a = vert(r0, a0, 0, col), b = vert(r1, a0, 0, col), c = vert(r1, a1, 0, col), d = vert(r0, a1, 0, col); P.idx.push(a, b, c, a, c, d);
    }
    for (let k = 0; k < SKIRT.length - 1; k++) for (let s = 0; s < SEG; s++) { // the terraces: a riser and a tread each
      const a0 = s / SEG * Math.PI * 2, a1 = (s + 1) / SEG * Math.PI * 2, [r0, y0] = SKIRT[k], [r1, y1] = SKIRT[k + 1];
      col.set(k % 2 ? C.basalt : C.dark).multiplyScalar(.85 + ((s * 40503 + k * 977) % 100) / 100 * .25);
      const a = vert(r0, a0, y0, col, .5, .86), b = vert(r1, a0, y1, col, .5, .86), c = vert(r1, a1, y1, col, .5, .86), d = vert(r0, a1, y0, col, .5, .86); P.idx.push(a, b, c, a, c, d);
    }
    // the throat: stepped rings going down and back under the head, each with a ring of fire, to a dark floor
    const mx = Math.sin(MOUTH_A), mz = Math.cos(MOUTH_A), GL = [C.hot, C.lava, C.ember, C.blood, C.crimson];
    for (let s = 0; s < 5; s++) {
      const R = MAW.r + .3 - s * 1.25, cx = MAW.x + mx * s * .9, cz = MAW.z + mz * s * .9, y = -.45 - s * .85, K = 16;
      for (let k = 0; k < K; k++) { const a = k / K * Math.PI * 2, F = frame(cx + Math.sin(a) * R, y, cz + Math.cos(a) * R, a); box(bFloor, F, R * .42, .9, 1.5, 0, 0, 0, s % 2 ? C.throat : C.crimson); box(bFloor, F, R * .4, .16, .22, 0, .42, -.72, GL[s], { glow: true }); }
    }
    box(bFloor, frame(MAW.x + mx * 4, -LIFT + .25, MAW.z + mz * 4), 9, .3, 9, 0, 0, 0, C.throat); box(bFloor, frame(MAW.x + mx * 4.4, -LIFT + .45, MAW.z + mz * 4.4, MOUTH_A), 2.6, .12, 2.6, 0, 0, 0, C.blood, { glow: true, ry: .78 });
    // the lower jaw: gums and teeth round the near side of the hole
    for (let k = -5; k <= 5; k++) {
      const a = MOUTH_A + Math.PI + k * .29, F = frame(MAW.x + Math.sin(a) * (MAW.r + .9), 0, MAW.z + Math.cos(a) * (MAW.r + .9), a + Math.PI), big = Math.abs(k) === 3 || k === 0 ? 1.35 : 1;
      box(bFloor, F, 2.5, 1.3, 2.2, 0, .5, 0, k % 2 ? C.crimson : C.basalt);
      box(bFloor, F, 1.25 * big, 1.9 * big, 1.2 * big, 0, 1.2 + .95 * big, .25, C.tooth, { taper: .62, rx: .2 }); box(bFloor, F, .78 * big, 1.5 * big, .75 * big, 0, 1.2 + 2.5 * big, .62 * big, C.tooth2, { taper: .25, rx: .3 });
    }
    // broken columns and rubble of the land that stood here
    for (const [da, r, h] of [[2.2, 28, 4.2], [-2.2, 28, 2.6], [2.95, 27.5, 5.4], [-2.95, 27.5, 3.4], [1.55, 28.5, 1.8], [-1.55, 28.5, 2.8]]) {
      const a = MOUTH_A + da, F = frame(Math.sin(a) * r, 0, Math.cos(a) * r, a);
      box(bFloor, F, 1.9, .5, 1.9, 0, .25, 0, C.lime); box(bFloor, F, 1.3, h, 1.3, 0, .5 + h / 2, 0, C.lime2, { rz: (jit() - .5) * .08 }); if (h > 4) box(bFloor, F, 1.8, .5, 1.8, 0, .75 + h, 0, C.lime);
      box(bFloor, F, 1.1, .7, 1.4, 1.9, .35, .6, C.lime, { ry: jit() * 3 }); box(bFloor, F, .8, .5, .7, -1.6, .25, -1.1, C.stone2, { ry: jit() * 3 });
    }
  }

  // ---------------------------------------------------------------- the head: buried skull, upper jaw that opens
  const hx = Math.sin(MOUTH_A) * 33, hz = Math.cos(MOUTH_A) * 33, HY = MOUTH_A + Math.PI; // (its +z looks at the arena's middle; the maw's middle is at its z = +6)
  const bHead = mkBone('head'), FH = frame(hx, 0, hz, HY);
  const pj = new THREE.Vector3(0, 9, -4).applyMatrix4(FH), bJaw = mkBone('jaw', pj.x, pj.y, pj.z, bHead, HY);
  {
    const H = (w, h, d, x, y, z, c, o) => box(bHead, FH, w, h, d, x, y, z, c, o), J = (w, h, d, x, y, z, c, o) => box(bJaw, FH, w, h, d, x, y, z, c, o);
    H(34, 9, 12, 0, 2.5, -7, C.basalt); H(30, 8, 11, 0, 10, -8, C.dark); H(24, 6, 10, 0, 16.5, -9, C.basalt); H(15, 4, 8, 0, 21, -10, C.stone);
    H(9, 8, 9, 18, 2, -4, C.basalt, { ry: .25 }); H(9, 8, 9, -18, 2, -4, C.basalt, { ry: -.25 }); H(6, 4, 6, 22, 0, 1, C.dark, { ry: .5 }); H(6, 4, 6, -22, 0, 1, C.dark, { ry: -.5 });
    for (const sx of [1, -1]) { H(5.5, 10, 8, sx * 12.8, 4, -.5, C.stone); H(4, 5, 6, sx * 13.4, 1.5, 5, C.basalt, { ry: sx * .3 }); H(3.2, 2.4, 3.2, sx * 12.2, 9.6, 1.5, C.stone2); } // the cheeks, the jaw's hinges
    H(22, 9, 2, 0, 3.5, -1.8, C.throat); for (let k = 0; k < 4; k++) H(15 - k * 3, 6.5 - k * 1.4, .3, 0, 3.6 - k * .2, -.6 + k * .32, [C.blood, C.ember, C.lava, C.hot][k], { glow: true }); // the back of the throat: rings of fire
    // the upper jaw: the palate, the face (brow, eyes that are slits in the rock, the nose), the teeth
    J(24, 3, 13, 0, 11.5, 3, C.dark); J(26, 5.5, 3.2, 0, 13.6, 9, C.stone); J(27, 5, 9, 0, 18.4, 6, C.basalt); J(22, 3.5, 7, 0, 22.2, 4.5, C.stone); J(14, 2.5, 5, 0, 24.8, 3, C.stone2);
    for (const sx of [1, -1]) {
      J(5, 2.3, .7, sx * 6.2, 15.3, 10.5, C.throat, { rz: sx * -.22 }); J(3.9, 1.05, .6, sx * 6.2, 15.25, 10.75, C.lava, { glow: true, rz: sx * -.22 }); J(1.7, .6, .6, sx * 5.6, 15.3, 10.85, C.hot, { glow: true, rz: sx * -.22 });
      J(7, 1.7, 2.2, sx * 6.4, 17.3, 10.1, C.stone2, { rz: sx * -.3 }); J(3.6, 1.6, 2, sx * 11.6, 15.4, 9.2, C.stone, { rz: sx * -.5 });   // the brows, drawn down in anger
      J(2.4, 6, 2.6, sx * 12.4, 12.2, 7.5, C.basalt); J(.5, 3.2, .5, sx * 9.6, 20.6, 10.6, C.ember, { glow: true, rz: sx * .5 });           // cheekbones; a fissure on the brow
      J(2.2, 5, 2.2, sx * 9.5, 27, 2, C.stone, { taper: .5, rz: sx * -.18 }); J(1.2, 3, 1.2, sx * 10, 30.6, 2, C.stone2, { taper: .3, rz: sx * -.18 }); // crags like horns
    }
    J(2.6, 3.4, 1.8, 0, 13.4, 10.6, C.stone2, { taper: .7 }); J(.7, .7, .4, .65, 12.2, 11.5, C.throat); J(.7, .7, .4, -.65, 12.2, 11.5, C.throat);
    for (let k = -4; k <= 4; k++) { const big = Math.abs(k) === 4 ? 1.5 : k === 0 ? .8 : 1.1; J(1.7 * big, 2.2 * big, 1.5 * big, k * 2.7, 10 - 1.1 * big, 9.4, C.tooth, { taper: 1.5, rx: -.08 }); J(1.05 * big, 1.9 * big, .95 * big, k * 2.7, 10 - 3.05 * big, 9.6, C.tooth2, { taper: 2.6 }); }
    for (const sx of [1, -1]) for (let k = 0; k < 3; k++) { J(1.5, 2.2, 1.6, sx * 10.6, 9, 6.2 - k * 2.8, C.tooth, { taper: 1.5 }); J(.9, 1.7, .9, sx * 10.6, 7.1, 6.2 - k * 2.8, C.tooth2, { taper: 2.4 }); }
    // the chains of the first prison, over the brow and down to the ground
    for (const sx of [1, -1]) for (let k = 0; k < 11; k++) { const u = k / 10, x = sx * (3 + u * 17), y = 24.5 - u * u * 21, z = 6 - u * 2; J(k % 2 ? 1.5 : .7, k % 2 ? .7 : 1.5, .8, x, y, z + 3.2 - u * 3, k % 2 ? C.bronze : C.bronze2, { rz: sx * (-.5 - u * .6) }); }
  }

  // ---------------------------------------------------------------- the six hands (wrist, palm, four fingers and a thumb of two joints each)
  const hands = HAND_SLOTS.map((S, hi) => {
    const yaw = S.a + Math.PI, F = frame(S.x, 0, S.z, yaw, HAND_S), root = mkBone('hand' + hi, S.x, 0, S.z, -1, yaw);
    const B = (b, w, h, d, x, y, z, c, o) => box(b, F, w, h, d, x, y, z, c, o), piv = (x, y, z, par) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(F); return mkBone('', p.x, p.y, p.z, par, yaw); };
    B(root, 3.1, 7, 2.7, 0, -.5, 0, C.basalt); B(root, 3.5, .9, 3.1, 0, 3.3, 0, C.bronze); B(root, 3.6, .35, 3.2, 0, 2.5, 0, C.bronze2); B(root, 2.9, 1.5, 2.3, 0, 4.4, 0, C.stone);
    B(root, 4.7, 3.9, 1.6, 0, 7, 0, C.stone); B(root, 4.8, .9, 1.9, 0, 9.1, 0, C.stone2); B(root, 1.3, 2.6, .8, -2.2, 6.2, .5, C.stone2);
    B(root, 1.5, 1.5, .3, 0, 7, .86, C.lava, { glow: true, ry: 0, rz: .78 }); B(root, .7, .7, .34, 0, 7, .9, C.hot, { glow: true, rz: .78 }); // the weak point: the fire in the palm
    B(root, .22, 1.6, .3, .9, 5.6, .84, C.ember, { glow: true, rz: -.5 }); B(root, .22, 1.3, .3, -1, 8.2, .84, C.ember, { glow: true, rz: .7 }); B(root, .22, 1.9, .3, .2, 1.2, 1.38, C.ember, { glow: true, rz: .25 });
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const x = -1.78 + f * 1.19, len = f === 1 || f === 2 ? 1.12 : .95, b1 = piv(x, 9.4, 0, root), b2 = piv(x, 9.4 + 2.3 * len, 0, b1);
      B(b1, 1.0, 2.3 * len, 1.15, x, 9.4 + 1.15 * len, 0, f % 2 ? C.stone : C.stone2); B(b1, 1.08, .3, 1.22, x, 9.5, 0, C.basalt);
      B(b2, .9, 2.0 * len, 1.05, x, 9.4 + 3.3 * len, 0, C.stone); B(b2, .62, 1.0, .7, x, 9.4 + 4.6 * len, .12, C.tooth2, { taper: .3 });
      fingers.push([b1, b2]);
    }
    const t1 = piv(2.5, 5.6, .2, root), t2 = piv(3.75, 7.3, .3, t1);
    B(t1, 1.15, 2.3, 1.15, 3.1, 6.5, .3, C.stone2, { rz: -.62 }); B(t2, 1.0, 1.9, 1.05, 4.2, 8.1, .35, C.stone, { rz: -.4 }); B(t2, .62, .9, .7, 4.75, 9.2, .4, C.tooth2, { taper: .3, rz: -.4 });
    fingers.push([t1, t2]);
    return { root, fingers, yaw, x: S.x, z: S.z };
  });
  // the ward of the Chains of Erebus: a ring of runes round every wrist (one bone lifts them all)
  const bWard = mkBone('ward');
  for (const S of HAND_SLOTS) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; box(bWard, frame(S.x + Math.sin(a) * 3.3, 0, S.z + Math.cos(a) * 3.3, a), 1.5, 2.4, .22, 0, 1.3, 0, k % 2 ? C.violet : C.violet2, { glow: true }); }

  // ---------------------------------------------------------------- the barrier: fourteen petrified wrists, chained
  const pillars = [];
  for (let i = 0; i < PILLARS; i++) {
    const S = pillarAt(i), y0 = skirtY(TT.barrierR), F = frame(S.x, y0, S.z, S.a + Math.PI), b = mkBone('pillar' + i); pillars.push(b);
    box(b, F, 2.9, 1, 2.9, 0, .1, 0, C.dark); box(b, F, 2.3, 7.2, 2.3, 0, 4, 0, i % 2 ? C.basalt : C.stone); box(b, F, 2.9, .7, 2.9, 0, 7.8, 0, C.stone2); box(b, F, 2.5, .3, 2.5, 0, 6.4, 0, C.bronze);
    box(b, F, 2.1, 1.9, 2.1, 0, 9.1, 0, C.stone); for (let k = 0; k < 4; k++) box(b, F, .46, .6, 2.2, -.78 + k * .52, 10.2, 0, C.stone2); box(b, F, .7, 1.2, .8, 1.25, 8.9, .5, C.stone2); // the fist on top
    box(b, F, 1.7, 3.6, .14, 0, 4.4, 1.2, C.banner); box(b, F, .16, 2, .1, 0, 4.2, 1.3, C.lava, { glow: true }); box(b, F, 1, .16, .1, 0, 4.9, 1.3, C.lava, { glow: true }); // the banner, the trident
    for (const sx of [-1, 0, 1]) box(b, F, .16, .8, .1, sx * .46, 5.35, 1.3, C.hot, { glow: true });
    const N = pillarAt((i + 1) % PILLARS), last = i === PILLARS - 1; // the chain to the next wrist (the head closes the gap past the last)
    const T2 = last ? { x: hx + Math.cos(HY) * -19, z: hz - Math.sin(HY) * -19 } : N, dx = T2.x - S.x, dz = T2.z - S.z, L = Math.hypot(dx, dz), ya = Math.atan2(dx, dz), K = Math.round(L / 1.25);
    for (let k = 1; k < K; k++) { const u = k / K, y = y0 + 5.6 - Math.sin(u * Math.PI) * 2.2, F2 = frame(S.x + dx * u, y, S.z + dz * u, ya); if (k % 2) box(b, F2, .34, .62, 1.3, 0, 0, 0, C.bronze); else box(b, F2, .7, .26, 1.25, 0, 0, 0, C.violet, { glow: true }); }
    if (i === 0) { const T0 = { x: hx + Math.cos(HY) * 19, z: hz - Math.sin(HY) * 19 }, ex = T0.x - S.x, ez = T0.z - S.z, L0 = Math.hypot(ex, ez), K0 = Math.round(L0 / 1.25); for (let k = 1; k < K0; k++) { const u = k / K0, F2 = frame(S.x + ex * u, y0 + 5.6 - Math.sin(u * Math.PI) * 2.2, S.z + ez * u, Math.atan2(ex, ez)); if (k % 2) box(b, F2, .34, .62, 1.3, 0, 0, 0, C.bronze); else box(b, F2, .7, .26, 1.25, 0, 0, 0, C.violet, { glow: true }); } }
  }
  // ---------------------------------------------------------------- the chain anchors (the shield's weak points)
  const anchors = ANCHORS.map((S, i) => {
    const F = frame(S.x, 0, S.z, S.a + Math.PI), b = mkBone('anchor' + i);
    box(b, F, 3.2, .8, 3.2, 0, .4, 0, C.dark); box(b, F, 1.8, 3.6, 1.8, 0, 2.4, 0, C.bronze); box(b, F, 2.2, .5, 2.2, 0, 1.4, 0, C.bronze2); box(b, F, 2.2, .5, 2.2, 0, 3.6, 0, C.bronze2);
    for (const [w, h, x, y] of [[3, .6, 0, 4.6], [3, .6, 0, 7], [.6, 3, 1.2, 5.8], [.6, 3, -1.2, 5.8]]) box(b, F, w, h, .7, x, y, 0, C.bronze);
    box(b, F, 1.1, 1.1, .5, 0, 5.8, 0, C.violet2, { glow: true, rz: .78 }); for (let k = 0; k < 6; k++) box(b, F, .5, .22, 1.2, 0, 7.6 + k * 1.1, -k * 1.5, k % 2 ? C.violet : C.violet2, { glow: true, rx: .6 });
    return b;
  });
  // ---------------------------------------------------------------- the pools: fists, the small hands of the condemned, prison pillars
  const fists = [], smalls = [], prisons = [];
  for (let i = 0; i < N_FIST; i++) {
    const b = mkBone('fist' + i); fists.push(b);
    box(b, I, 2.8, 7, 2.6, 0, .5, 0, C.basalt); box(b, I, 3.2, .7, 3, 0, 3, 0, C.bronze); box(b, I, 4.2, 3.2, 3.8, 0, 5.6, 0, C.stone); for (let k = 0; k < 4; k++) box(b, I, .92, 1.1, 3.9, -1.56 + k * 1.04, 7.4, .1, k % 2 ? C.stone2 : C.stone); box(b, I, 1.2, 2.2, 1.4, 2.5, 5.2, .9, C.stone2);
    box(b, I, .24, 2.2, .3, .8, 1.5, 1.34, C.ember, { glow: true, rz: .4 }); box(b, I, .24, 1.5, .3, -.9, 5.6, 1.94, C.lava, { glow: true, rz: -.5 });
  }
  for (let i = 0; i < N_SMALL; i++) {
    const b = mkBone('small' + i), F = frame(0, 0, 0, i * 2.4); smalls.push(b);
    box(b, F, .8, 2.6, .8, 0, .8, 0, C.basalt); box(b, F, 1.5, 1.2, .6, 0, 2.6, 0, C.stone); for (let k = 0; k < 4; k++) box(b, F, .3, 1 + (k % 2) * .2, .4, -.56 + k * .37, 3.6, .05, C.stone2, { rx: .25 }); box(b, F, .34, .8, .4, .95, 2.7, .1, C.stone2, { rz: -.6 });
    box(b, F, .4, .4, .2, 0, 2.6, .33, C.violet2, { glow: true, rz: .78 });
  }
  for (let i = 0; i < N_PRISON; i++) {
    const b = mkBone('prison' + i), F = frame(0, 0, 0, i * 1.1); prisons.push(b);
    box(b, F, 3.2, 1, 3.2, 0, .3, 0, C.dark); box(b, F, 2.5, 6.5, 2.5, 0, 3.6, 0, i % 2 ? C.basalt : C.stone, { taper: .8 }); box(b, F, 1.5, 1.6, 1.5, .1, 7.4, 0, C.stone2, { taper: .4, rz: .1 }); box(b, F, .2, 2.4, .2, .5, 3, 1.2, C.ember, { glow: true, rz: .3 });
  }

  // ---------------------------------------------------------------- the two meshes on one skeleton
  const skeleton = new THREE.Skeleton(bones.map((b) => b.obj), bones.map(() => new THREE.Matrix4()));
  const geoOf = (P) => {
    const g = new THREE.BufferGeometry(), nV = P.pos.length / 3, si = new Uint16Array(nV * 4), sw = new Float32Array(nV * 4);
    for (let i = 0; i < nV; i++) { si[i * 4] = P.si[i]; sw[i * 4] = 1; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(P.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(nV > 65535 ? new THREE.Uint32BufferAttribute(P.idx, 1) : new THREE.Uint16BufferAttribute(P.idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 62); g.boundingBox = new THREE.Box3(new THREE.Vector3(-62, -30, -62), new THREE.Vector3(62, 40, 62));
    return g;
  };
  const tex = stoneTex();
  const mStone = new THREE.MeshToonMaterial({ map: tex, vertexColors: true, gradientMap: toonRamp() });
  const mGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mk = (P, m, shadow) => {
    const s = new THREE.SkinnedMesh(geoOf(P), m); s.bindMode = THREE.DetachedBindMode; s.bind(skeleton, new THREE.Matrix4());
    s.boundingSphere = s.geometry.boundingSphere.clone(); s.boundingBox = s.geometry.boundingBox.clone(); s.castShadow = shadow; s.receiveShadow = shadow; s.matrixAutoUpdate = false; return s;
  };
  const root = new THREE.Group(), meshStone = mk(stone, mStone, true), meshGlow = mk(glow, mGlow, false);
  root.add(meshStone, meshGlow); root.userData.tartarus = true;

  // every bone's matrix from its pivot, offset and angles (parents first: a child's index is always higher). No allocation.
  const T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), Rm = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  function update() {
    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      qq.setFromEuler(ee.set(b.rx, b.ry, b.rz)).premultiply(b.qy).multiply(b.qyi);
      pv.copy(b.pivot).add(b.pos); Rm.compose(pv, qq, b.s === 1 ? one : sv.set(b.s, b.s, b.s)); T2.makeTranslation(-b.pivot.x, -b.pivot.y, -b.pivot.z);
      b.m.multiplyMatrices(Rm, T2); if (b.parent >= 0) b.m.premultiply(bones[b.parent].m);
      b.obj.matrixWorld.copy(b.m);
    }
  }
  update();
  return {
    root, bones, bone: (name) => byName.get(name), update, glow: mGlow, stone: mStone, meshStone, meshGlow,
    ix: { floor: bFloor, head: bHead, jaw: bJaw, ward: bWard, hands, pillars, anchors, fists, smalls, prisons },
    tris: (stone.idx.length + glow.idx.length) / 3, nBones: bones.length,
    dispose() { root.removeFromParent(); meshStone.geometry.dispose(); meshGlow.geometry.dispose(); mStone.dispose(); mGlow.dispose(); tex.dispose(); skeleton.dispose(); },
  };
}
