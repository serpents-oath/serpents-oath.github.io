// World visual upgrade, building #B01 "Village House" (Roy 06.11 brief, section 5A; buildings sheet 03, concept 1).
// A whitewashed Greek village house, procedural, real geometry throughout:
//   a rubble-stone socle (deep enough to sit on a slope), lime-plaster walls with dressed limestone quoins at the corners,
//   a terracotta gable roof of modelled tiles (rows of round cover tiles down each slope, a ridge roll, eaves overhang),
//   the attic gables in plaster, a blue plank door in a stone frame with a lintel and two steps up to it, windows with
//   stone sills and open blue shutters, a lower annex on the east side with a lean-to tile roof, bougainvillea climbing
//   its corner, potted plants by the door and a stone bench along the front.
// Faces +z, pivot at ground contact on the centre of the main block. Units from flag.js UNITS (door 2.0 x .95 m, the
// player 1.85 m). Kit parts are the shared materials of kit.js (plaster, ashlar, terracotta, painted planks, marble).
// Collision proxy: two boxes (main block, annex), never the render mesh. Anchor `door`: the threshold, facing out (+z).
import * as THREE from '../three.module.min.js';
import { GeoSet, PAINT, paintedTexture, kitMaterial, tones, asset, anchor, xform } from './kit.js';
import { UNITS } from './flag.js';

function leafPaint(base, bloom) {
  return (P, R) => {
    const C = tones(base); P.fill(C[1]);
    for (let i = 0; i < P.w * P.h / 6; i++) { const x = R() * P.w, y = R() * P.h, c = C[1 + Math.floor(R() * 3)]; P.set(x, y, c); P.set(x + 1, y, c); P.set(x, y - 1, C[Math.min(4, 2 + Math.floor(R() * 3))]); }
    if (bloom) { const B = tones(bloom); for (let i = 0; i < P.w * P.h / 9; i++) { const x = R() * P.w, y = R() * P.h; P.set(x, y, B[2]); P.set(x + 1, y, B[3]); P.set(x, y + 1, B[1]); if (R() < .4) P.set(x + 1, y - 1, B[4]); } }
  };
}
export function houseMaterials() {
  return {
    plaster: kitMaterial('plaster', paintedTexture('plaster', 4, 4, PAINT.plaster('#f1e9d8'), 11)),
    ashlar: kitMaterial('ashlar', paintedTexture('ashlar', 4, 2, PAINT.ashlar('#c7b796', .375, [.5, 1.0]), 12)),
    rubble: kitMaterial('rubble', paintedTexture('rubble', 2, 2, PAINT.ashlar('#a99c82', .25, [.25, .55]), 13)),
    tile: kitMaterial('tile', paintedTexture('tile', 2, 2.04, PAINT.terracotta('#bb6644', .34), 14)),
    tile2: kitMaterial('tile2', paintedTexture('tile2', 2, 2.04, PAINT.terracotta('#d27f56', .34), 20)),
    blue: kitMaterial('blue-planks', paintedTexture('blue-planks', 1, 2, PAINT.planks('#2f6fb3', .16), 15)),
    dark: kitMaterial('dark', paintedTexture('dark', .5, .5, (P) => { const C = tones('#3a2e2a'); P.fill(C[1]); for (let x = 0; x < P.w; x += 2) P.set(x, P.h - 1, C[0]); }, 16)),
    leaf: kitMaterial('leaf', paintedTexture('leaf', 1, 1, leafPaint('#4f7a3a'), 17)),
    bloom: kitMaterial('bloom', paintedTexture('bloom', 1, 1, leafPaint('#4f7a3a', '#c8338c'), 18)),
    pot: kitMaterial('pot', paintedTexture('pot', 1, 1, PAINT.terracotta('#b8603a', .2), 19)),
  };
}

// one slope of round cover tiles: n rows across `width`, each a half pipe of length L laid down the slope
function tileSlope(S, width, L, pitch, ridgeY, side, x0) {
  const n = Math.round(width / .26), dx = width / n;
  const pipe = new THREE.CylinderGeometry(.085, .085, L, 5, 1, false, -Math.PI / 2, Math.PI);
  for (let i = 0; i < n; i++) {
    const x = x0 - width / 2 + (i + .5) * dx, cz = side * Math.cos(pitch) * L / 2, cy = ridgeY - Math.sin(pitch) * L / 2 + .06 / Math.cos(pitch);
    // the pipe's axis along the slope: rotate the y-axis cylinder onto the slope direction (down toward side)
    S.add('tile2', pipe, xform(x, cy, cz, -(Math.PI / 2 - side * pitch), 0, 0), 'box');
  }
}

export function makeVillageHouse(o = {}) {
  const S = new GeoSet(), M = houseMaterials(), seed = o.seed ?? 1;
  const W = 5.4, D = 4.4, sock = .45, wallTop = 3.05, ov = .38, pitch = 24 * Math.PI / 180;
  const fz = D / 2; // the front face
  // --- socle (rubble, buried .6 m for slopes), walls, quoins, a plain cornice band
  S.box('rubble', W + .16, 1.05, D + .16, 0, sock - .525, 0);
  S.box('plaster', W, wallTop - sock, D, 0, (wallTop + sock) / 2, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let k = 0, y = sock; y < wallTop - .1; k++, y += .32) {
    const long = k % 2 === 0, w1 = long ? .52 : .3, w2 = long ? .3 : .52, h = .3;
    S.box('ashlar', w1, h, .06, sx * (W / 2 - w1 / 2 + .03), y + h / 2, sz * (D / 2 + .01));
    S.box('ashlar', .06, h, w2, sx * (W / 2 + .01), y + h / 2, sz * (D / 2 - w2 / 2 + .03));
  }
  S.box('ashlar', W + .1, .14, D + .1, 0, wallTop - .07, 0);
  // --- roof: attic prism (plaster gables), two tile slabs, cover tiles, ridge roll
  const half = D / 2, rise = Math.tan(pitch) * half, ridgeY = wallTop + rise;
  const tri = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
  S.add('plaster', new THREE.ExtrudeGeometry(tri, { depth: W, bevelEnabled: false }), xform(-W / 2, wallTop, 0, 0, Math.PI / 2, 0), 'box');
  const L = (half + ov) / Math.cos(pitch), RW = W + ov * 2;
  for (const side of [-1, 1]) {
    S.box('tile', RW, .1, L, 0, ridgeY - Math.sin(pitch) * L / 2 + .02, side * Math.cos(pitch) * L / 2, 0, { rx: side * pitch });
    tileSlope(S, RW, L, pitch, ridgeY, side, 0);
    // eave fascia under the overhang, so the roof reads thick from below
    S.box('ashlar', RW, .12, .1, 0, ridgeY - Math.sin(pitch) * L - .02, side * (Math.cos(pitch) * L - .03));
  }
  S.add('tile2', new THREE.CylinderGeometry(.13, .13, RW + .06, 6), xform(0, ridgeY + .08, 0, 0, 0, Math.PI / 2), 'box');
  // --- the door (x = -0.9): stone jambs and lintel, a blue plank leaf set in, an iron ring, two steps up to it
  const dx = -.9, DH = UNITS.DOOR_HEIGHT, DW = UNITS.DOOR_WIDTH;
  S.box('dark', DW + .04, DH + .02, .1, dx, sock + DH / 2, fz - .02);
  S.box('blue', DW, DH, .06, dx, sock + DH / 2, fz + .005);
  for (const s of [-1, 1]) S.box('ashlar', .18, DH + .1, .14, dx + s * (DW / 2 + .09), sock + (DH + .1) / 2, fz + .04);
  S.box('ashlar', DW + .6, .24, .18, dx, sock + DH + .17, fz + .05);
  S.box('dark', .06, .06, .04, dx + DW * .32, sock + 1.0, fz + .05);
  S.box('ashlar', 1.5, .22, .55, dx, .11, fz + .5);
  S.box('ashlar', 1.3, .22, .3, dx, .33, fz + .16);
  // --- windows: dark opening, stone sill and lintel, two open blue shutters
  const win = (x, y, z, ry) => {
    const g = new THREE.Group(); // (built in local face space, then placed)
    const put = (mk, w, h, d, px, py, pz) => S.box(mk, w, h, d, x + Math.cos(ry) * px + Math.sin(ry) * pz, y + py, z - Math.sin(ry) * px + Math.cos(ry) * pz, ry);
    put('dark', .62, .74, .06, 0, 0, -.01); put('ashlar', .82, .08, .2, 0, -.41, .06); put('ashlar', .78, .12, .1, 0, .43, .03);
    for (const s of [-1, 1]) put('blue', .3, .74, .04, s * .48, 0, .04);
    void g;
  };
  win(1.25, 1.95, fz + .02, 0); win(.6, 1.95, -fz - .02, Math.PI); win(-W / 2 - .02, 1.95, .2, -Math.PI / 2);
  // --- the annex on the east, against the main block: lower walls, a lean-to tile roof falling east from the main wall
  const AW = 2.1, AD = 3.1, AH = 2.35, AX = W / 2 + AW / 2, AZ = -.55, apitch = 14 * Math.PI / 180, aRise = Math.tan(apitch) * AW;
  S.box('rubble', AW + .14, .9, AD + .14, AX + .07, -.2, AZ);
  S.box('plaster', AW, AH - .25, AD, AX, .25 + (AH - .25) / 2, AZ);
  const atri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(AW, 0), new THREE.Vector2(0, aRise)]);
  S.add('plaster', new THREE.ExtrudeGeometry(atri, { depth: AD, bevelEnabled: false }), xform(W / 2, AH, AZ - AD / 2), 'box');
  const AL = (AW + .35) / Math.cos(apitch), ax0 = W / 2, ay0 = AH + aRise + .06;
  const acx = ax0 + Math.cos(apitch) * AL / 2, acy = ay0 - Math.sin(apitch) * AL / 2;
  S.box('tile', AL, .08, AD + .4, acx, acy, AZ, 0, { rz: -apitch });
  const apipe = new THREE.CylinderGeometry(.08, .08, AL, 5, 1, false, 0, Math.PI);
  for (let i = 0, n = Math.round((AD + .4) / .26); i < n; i++) {
    const z = AZ - (AD + .4) / 2 + (i + .5) * (AD + .4) / n;
    S.add('tile2', apipe, xform(acx + Math.sin(apitch) * .05, acy + Math.cos(apitch) * .05, z, 0, 0, Math.PI / 2 - apitch), 'box');
  }
  S.box('blue', .8, 1.85, .06, AX + .2, .25 + .93, AZ + AD / 2 + .01);
  // --- bougainvillea up the annex's front corner and along its eave
  const R = (() => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })();
  for (let k = 0; k < 9; k++) { const t = k / 8; S.add(k % 3 ? 'bloom' : 'leaf', new THREE.IcosahedronGeometry(.32 + R() * .18, 0), xform(AX - AW / 2 + .15 + (t > .55 ? (t - .55) * 3.2 : 0), .5 + Math.min(t, .55) * 3.4, AZ + AD / 2 + .2, R(), R(), 0, 1, .8, .7), 'box'); }
  S.box('dark', .08, 2.0, .08, AX - AW / 2 + .12, 1.0, AZ + AD / 2 + .14);
  // --- pots by the door, a bench along the front
  for (const [x, z, s] of [[dx - 1.1, fz + .45, 1], [dx + 1.0, fz + .5, .8], [1.25 - .5, fz + .35, .7]]) {
    S.add('pot', new THREE.CylinderGeometry(.24 * s, .17 * s, .42 * s, 8), xform(x, .21 * s, z), 'box');
    S.add(R() < .5 ? 'bloom' : 'leaf', new THREE.IcosahedronGeometry(.3 * s, 1), xform(x, .52 * s, z, 0, R() * 3, 0, 1, .8, 1), 'box');
  }
  S.box('ashlar', 1.6, .42, .45, 1.25, .21, fz + .32);
  const root = S.build(M);
  const door = anchor(root, 'door', dx, 0, fz + .9, 0);
  return asset('B01_village_house', root, {
    colliders: [{ type: 'box', x: 0, z: 0, hw: W / 2 + .1, hd: D / 2 + .1, rot: 0 }, { type: 'box', x: AX, z: AZ, hw: AW / 2 + .08, hd: AD / 2 + .08, rot: 0 }],
    anchors: { door },
    snaps: { ground: [0, 0, 0] },
    meta: { footprint: [W + AW + .3, D + .9], height: ridgeY + .2, doorHeight: DH, doorWidth: DW, radius: Math.hypot((W + AW) / 2 + .2, D / 2 + .6), sourceConcept: 'buildings #1 Village House' },
  });
}
