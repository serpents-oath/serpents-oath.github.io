// dress181 (Roy 15.11: "the first clothes at character creation (white, a brown one, black) need to be really improved, they
// look awful. The white dress basically like in the campaign; the black dress of a beautiful black fabric with texture; the
// brown one a leather dress. All three exactly the same STATS. The same for the man's clothes.")
// The three starting clothes are one cut (Val's white dress for a woman, the knee-length chiton for a man: the cloth's physics,
// the hem that swings round the legs and the folds all stay), each worn in its own material, painted texel by texel with the
// game's pixel-art kit (pxart.js: 6-shade ramps, folds, hems, woven bands, stitches) so nothing is one flat colour any more:
//   white    cream linen: a fine weave, soft folds, gathers at the neckline, the sea-blue hem with its cream key, a saffron
//            himation with a dark-red edge, a twisted rope belt, a gold pin (the campaign's Val wears the very same: makeV)
//   dark     black cloth: a twill weave with a cool violet sheen along the folds, a gold-embroidered neck band and hem, a deep
//            wine mantle bordered in gold, a black sash with a gold clasp
//   leather  a leather dress: matte tan hide in stitched panels (a seam down every panel, the edges burnished darker), a laced
//            front, a dark leather hem with a stitched welt and bronze rivets, a shoulder strap and a belt with a bronze buckle
// Each part of the outfit carries its role (userData.wear: bodice, skirt, cloth, sleeve, hem, key, drape, belt, pin), set where
// it is built (models.js makeV / homeSkirt, online/heroes.js makeMan). wearMat(look, role) is the material it wears; models.js
// setDress swaps them (toneDress). Every texture is small (at most 48 x 48) and a plain MeshToonMaterial with a map, so the rig
// batch packs it into the rig's one atlas like every other pixel-art part: no draw call is added.
// ?wear181=0: the old clothes (the white one's plain colours, the other two as its copies in one tone).
import * as THREE from './three.module.min.js';
import { PXART, PAL, paTex, paOnce, ramp, paFolds, paHem, paStitch, paBand, stud, rivet } from './pxart.js';
import { toonRamp } from './render.js';

export const WEAR181 = { on: PXART && !/[?&]wear181=0\b/.test(typeof location < 'u' ? location.search : '') };
export const WEAR_LOOKS = ['home', 'leather', 'dark'];
export const WEAR_ROLES = ['bodice', 'skirt', 'robe', 'cloth', 'sleeve', 'hem', 'key', 'drape', 'belt', 'pin'];

// ---------- the palettes, darkest first (ramp: shades cooler and purpler, lights warmer, as every pixel-art part)
const P = {
  home: { cloth: () => ['#a89a8c', '#c4b8a6', '#dbd0ba', '#efe4cc', '#f8f0de', '#fffbf2'], trim: () => ramp('#2f7f9a', 6), key: () => ['#c4b8a6', '#dbd0ba', '#efe4cc', '#f8f0de', '#fffbf2', '#ffffff'], drape: () => ramp('#d89a3a', 6), edge: () => ramp('#9a3a2a', 6), rope: () => ramp('#c8a060', 6), metal: () => PAL.gold },
  dark: { cloth: () => ['#040307', '#09080e', '#100e17', '#18151f', '#2c2840', '#4a4670'], trim: () => ramp('#c89a3c', 6), key: () => ramp('#e8c060', 6), drape: () => ramp('#5a1a2c', 6), edge: () => ramp('#c89a3c', 6), rope: () => ['#060509', '#0e0c13', '#16131d', '#201c2a', '#36304a', '#56507a'], metal: () => PAL.gold },
  leather: { cloth: () => ramp('#a8744a', 6), trim: () => ramp('#5a3a24', 6), key: () => ramp('#c8903e', 6), drape: () => ramp('#8a5a34', 6), edge: () => ramp('#3e2818', 6), rope: () => ramp('#4e3220', 6), metal: () => ramp('#c8903e', 6) },
};

// ---------- painters (c: the paTex kit; Q: a 6-shade ramp)
function weave(c, Q, dense = 4) { // a fine linen / twill weave over the cloth's own colour
  const { W, H, P: p, R } = c; R(0, 0, W, H, Q[3]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = (x + 2 * y) % dense; if (d === 0) p(x, y, Q[2]); else if (d === 2 && (x + y) % 3 === 0) p(x, y, Q[4]); }
}
function sheen(c, Q) { // black cloth: a cool soft sheen across the folds (lit ridges catch it brighter)
  const { W, H, P: p, rnd } = c;
  for (let k = 0; k < 3; k++) { const y0 = Math.floor(H * (.15 + k * .3 + rnd() * .1)); for (let x = 0; x < W; x++) { const y = y0 + Math.round(Math.sin(x * .35 + k) * 2); if ((x + k) % 2 === 0) p(x, y, Q[4]); if (x % 5 === 1) p(x, y + 1, Q[5]); } }
}
function grain(c, Q) { // matte hide: a sparse grain of pores and lighter scuffs
  const { W, H, P: p, R, rnd } = c; R(0, 0, W, H, Q[3]);
  for (let i = 0; i < W * H * .14; i++) p(Math.floor(rnd() * W), Math.floor(rnd() * H), rnd() < .6 ? Q[2] : Q[4]);
  for (let i = 0; i < W * H * .02; i++) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H); p(x, y, Q[4]); p(x + 1, y, Q[4]); }
}
function seams(c, Q, every, light) { // leather panels: a stitched seam every `every` texels, its edges burnished darker
  const { W, H, P: p } = c;
  for (let x0 = 0; x0 < W; x0 += every) {
    for (let y = 0; y < H; y++) { p(x0, y, Q[1]); p(x0 + 1, y, Q[2]); p(x0 - 1, y, Q[2]); if (y % 3 === 1) { p(x0 + 2, y, light); p(x0 - 2, y, light); } }
  }
}
const SIZES = { bodice: [48, 32], skirt: [24, 40], robe: [48, 40], cloth: [48, 16], sleeve: [24, 16], hem: [32, 8], key: [8, 8], drape: [16, 40], belt: [48, 8], pin: [8, 8] };
const PAINT = {
  home: {
    bodice: (c) => { const Q = P.home.cloth(); weave(c, Q); paFolds(c, Q, { y0: 6, n: 7, fan: .3 }); for (let i = 0; i < 9; i++) { c.S(i * 2, 0, Q[2]); c.S(i * 2, 1, Q[4]); c.S(i * 2 + 1, 2, Q[2]); } c.R(0, c.H - 2, c.W, 1, Q[2]); },
    skirt: (c) => { const Q = P.home.cloth(); weave(c, Q); paFolds(c, Q, { n: 2, fan: .5 }); c.R(0, 0, 1, c.H, Q[2]); },
    robe: (c) => { const Q = P.home.cloth(); weave(c, Q); paFolds(c, Q, { y0: 2, n: 8, fan: .5 }); },
    cloth: (c) => { const Q = P.home.cloth(); weave(c, Q); paFolds(c, Q, { n: 9, fan: .2 }); },
    sleeve: (c) => { const Q = P.home.cloth(), T = P.home.trim(); weave(c, Q); paFolds(c, Q, { y1: c.H - 3, n: 4, fan: .4 }); c.R(0, c.H - 3, c.W, 2, T[3]); c.R(0, c.H - 1, c.W, 1, T[1]); },
    hem: (c) => paBand(c, P.home.trim(), 'key', { light: true }),
    key: (c) => { const Q = P.home.key(); c.R(0, 0, c.W, c.H, Q[3]); c.R(0, 0, c.W, 1, Q[5]); c.R(0, c.H - 1, c.W, 1, Q[1]); },
    drape: (c) => { const Q = P.home.drape(); weave(c, Q, 5); paFolds(c, Q, { n: 3, fan: .3 }); for (let y = 0; y < c.H; y += 2) { c.P(1, y, Q[1]); c.P(c.W - 2, y + 1, Q[1]); } },
    belt: (c) => { const Q = P.home.rope(); c.R(0, 0, c.W, c.H, Q[3]); for (let x = 0; x < c.W; x++) for (let y = 0; y < c.H; y++) { const d = (x + y) % 4; c.P(x, y, d === 0 ? Q[1] : d === 1 ? Q[4] : d === 2 ? Q[3] : Q[2]); } },
    pin: (c) => { const Q = P.home.metal(); c.R(0, 0, c.W, c.H, Q[2]); c.R(1, 1, 4, 4, Q[3]); c.P(2, 2, Q[4]); },
  },
  dark: {
    bodice: (c) => { const Q = P.dark.cloth(), G = P.dark.trim(); weave(c, Q, 3); paFolds(c, Q, { y0: 6, n: 7, fan: .3 }); sheen(c, Q); paBand({ ...c, H: 5, R: (x, y, w, h, col) => c.R(x, y, w, h, col) }, G, 'key', { light: true }); c.R(0, 5, c.W, 1, Q[0]); c.R(0, c.H - 2, c.W, 1, G[2]); },
    skirt: (c) => { const Q = P.dark.cloth(); weave(c, Q, 3); paFolds(c, Q, { n: 2, fan: .5 }); sheen(c, Q); c.R(0, 0, 1, c.H, Q[1]); },
    robe: (c) => { const Q = P.dark.cloth(); weave(c, Q, 3); paFolds(c, Q, { y0: 2, n: 8, fan: .5 }); sheen(c, Q); },
    cloth: (c) => { const Q = P.dark.cloth(); weave(c, Q, 3); paFolds(c, Q, { n: 9, fan: .2 }); sheen(c, Q); },
    sleeve: (c) => { const Q = P.dark.cloth(), G = P.dark.trim(); weave(c, Q, 3); paFolds(c, Q, { y1: c.H - 3, n: 4, fan: .4 }); c.R(0, c.H - 3, c.W, 1, G[4]); c.R(0, c.H - 2, c.W, 1, G[2]); c.R(0, c.H - 1, c.W, 1, Q[0]); },
    hem: (c) => paBand(c, P.dark.trim(), 'key', { light: true }),
    key: (c) => { const Q = P.dark.key(); c.R(0, 0, c.W, c.H, Q[3]); c.R(0, 0, c.W, 1, Q[5]); c.R(0, c.H - 1, c.W, 1, Q[1]); c.P(2, 2, Q[5]); },
    drape: (c) => { const Q = P.dark.drape(), G = P.dark.edge(); weave(c, Q, 3); paFolds(c, Q, { n: 3, fan: .3 }); sheen(c, Q); for (let y = 1; y < c.H; y += 3) { c.P(1, y, G[4]); c.P(c.W - 2, y + 1, G[3]); } },
    belt: (c) => { const Q = P.dark.rope(), G = P.dark.trim(); c.R(0, 0, c.W, c.H, Q[3]); c.R(0, 0, c.W, 1, G[3]); c.R(0, c.H - 1, c.W, 1, G[1]); for (let x = 0; x < c.W; x += 3) c.P(x, 3, Q[4]); for (let x = 1; x < c.W; x += 6) c.P(x, 5, Q[5]); },
    pin: (c) => { const Q = P.dark.metal(); c.R(0, 0, c.W, c.H, Q[2]); c.R(1, 1, 4, 4, Q[3]); c.P(2, 2, Q[4]); },
  },
  leather: {
    bodice: (c) => { const Q = P.leather.cloth(), D = P.leather.trim(), B = P.leather.metal(); grain(c, Q); seams(c, Q, 12, Q[5]); for (let y = 4; y < c.H - 3; y += 3) { c.S(0, y, D[1]); c.S(1, y + 1, D[2]); c.S(2, y + 2, B[3]); } for (let y = 3; y < c.H - 3; y += 3) { c.S(3, y, B[4]); } c.R(0, 0, c.W, 2, D[2]); c.R(0, c.H - 2, c.W, 2, D[1]); paStitch(c, Q[5], 2); },
    skirt: (c) => { const Q = P.leather.cloth(); grain(c, Q); c.R(0, 0, 1, c.H, Q[0]); c.R(1, 0, 1, c.H, Q[1]); c.R(c.W - 1, 0, 1, c.H, Q[1]); for (let y = 1; y < c.H; y += 3) { c.P(2, y, Q[5]); c.P(c.W - 3, y, Q[5]); } c.R(c.W >> 1, 0, 1, c.H, Q[2]); },
    robe: (c) => { const Q = P.leather.cloth(), D = P.leather.trim(); grain(c, Q); seams(c, Q, 8, Q[5]); c.R(0, 0, c.W, 4, D[2]); c.R(0, 4, c.W, 1, D[0]); paStitch(c, Q[5], 2); },
    cloth: (c) => { const Q = P.leather.cloth(); grain(c, Q); seams(c, Q, 12, Q[5]); },
    sleeve: (c) => { const Q = P.leather.cloth(), D = P.leather.trim(); grain(c, Q); c.R(0, c.H - 3, c.W, 3, D[2]); paStitch(c, Q[5], c.H - 4); },
    hem: (c) => { const Q = P.leather.trim(), B = P.leather.metal(); grain(c, Q); c.R(0, 0, c.W, 1, Q[4]); c.R(0, c.H - 1, c.W, 1, Q[0]); paStitch(c, Q[5], 2); for (let x = 2; x < c.W; x += 6) rivet(c, x, 4, B); },
    key: (c) => { const Q = P.leather.metal(); c.R(0, 0, c.W, c.H, Q[2]); stud(c, 3, 3, Q, Q[0]); },
    drape: (c) => { const Q = P.leather.drape(); grain(c, Q); for (let y = 1; y < c.H; y += 3) { c.P(2, y, Q[5]); c.P(c.W - 3, y, Q[5]); } for (let y = 0; y < c.H; y++) { c.P(1, y, Q[2]); c.P(c.W - 2, y, Q[2]); } },
    belt: (c) => { const Q = P.leather.rope(), B = P.leather.metal(); grain(c, Q); c.R(0, 0, c.W, 1, Q[4]); c.R(0, c.H - 1, c.W, 1, Q[0]); paStitch(c, Q[5], 1); paStitch(c, Q[5], c.H - 2); c.R((c.W >> 1) - 3, 1, 6, 6, B[3]); c.R((c.W >> 1) - 2, 2, 4, 4, Q[1]); c.P((c.W >> 1) - 3, 1, B[5]); for (let x = 4; x < c.W; x += 8) rivet(c, x, 3, B); },
    pin: (c) => { const Q = P.leather.metal(); c.R(0, 0, c.W, c.H, Q[2]); stud(c, 3, 3, Q, Q[0]); },
  },
};

// the material a part of `role` wears in `look` (null: no such part; ?wear181=0 or ?art=off: null, the old clothes)
export function wearMat(look, role) {
  if (!WEAR181.on || !PAINT[look]?.[role]) return null;
  return paOnce('mw181' + look + role, () => {
    const [W, H] = SIZES[role];
    const m = new THREE.MeshToonMaterial({ map: paTex('w181' + look + role, W, H, PAINT[look][role]), gradientMap: toonRamp() });
    m.userData.wear181 = look + ':' + role; return m;
  });
}
// tag a part (and the meshes under it) with its role; returns it
export const wearRole = (o, role) => { if (o) o.traverse((m) => { if (m.isMesh && !m.userData.outline) m.userData.wear = role; }); return o; };
// put `look`'s materials on every tagged part of a rig's outfit (parts: its home parts and the rig's own parts it wears as
// cloth); a mesh with no role keeps what it has. Returns the number of parts dressed.
export function wearLook(parts, look) {
  let n = 0; if (!WEAR181.on) return 0;
  for (const p of parts) p?.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.userData.rbProxy || !o.userData.wear) return;
    const m = wearMat(look, o.userData.wear); if (m) { o.material = m; n++; }
  });
  return n;
}
