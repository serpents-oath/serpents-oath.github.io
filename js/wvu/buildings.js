// World visual upgrade, the buildings (Roy 06.11 brief, section 5; buildings sheet 03, concepts 1-50) and the modular kit
// they are made of. One grammar for all fifty: a building is blocks (a socle, walls of plaster, ashlar, rubble, adobe,
// sandstone, dark fortress stone or logs, a cornice), each under a roof (gable of modelled tiles, hip, flat with a
// parapet, dome, cone, pyramid, lean-to, crenellated, a snow-laden steep gable), with doors (2.0 m, flag.js UNITS),
// windows with shutters, colonnades, towers, and the dressing of its trade (kilns, ovens, awnings, stalls, nets,
// lanterns, banners, steam). Every family keeps its own palette and materials:
//   civilian (1-10) white plaster, terracotta, blue doors     fortified (11-20) dressed grey stone, crenels, banners
//   harbour (21-30) plaster and planks, nets, ropes, lights    desert (31-40) adobe and sandstone, flat roofs, domes, awnings
//   snow (41-50) logs and dark stone, steep roofs under snow, chimneys, warm lit windows
// Faces +z, pivot at ground contact on the centre of the footprint; the socle reaches .6 m under ground for slopes.
// Collision: one box per block (and a circle per tower), never the render mesh. Anchor `door`: the main threshold.
// buildingAsset(id, { W, D, H }) builds a concept at a given footprint (the world's own lot, in place: installBuildings).
import * as THREE from '../three.module.min.js';
import { GeoSet, PAINT, paintedTexture, kitMaterial, tones, asset, anchor, xform, rng } from './kit.js';
import { houseMaterials, makeVillageHouse } from './house.js';
import { UNITS } from './flag.js';
import { toonRamp } from '../render.js';
import * as T from '../terrain.js';

const TAU = Math.PI * 2;
// ------------------------------------------------------------------ painted materials (all tile seamlessly)
const P2 = {
  // adobe: smooth mud render over brick, its own darker patches, straw flecks, a few bricks showing where it fell off
  adobe: (base) => (P, R) => { const C = tones(base); P.fill(C[2]); for (let i = 0; i < P.w * P.h / 40; i++) P.patch(R() * P.w, R() * P.h, 1 + Math.floor(R() * 2), R() < .5 ? C[1] : C[3], R, .4);
    for (let i = 0; i < P.w * P.h / 30; i++) P.set(R() * P.w, R() * P.h, C[4]);
    for (let k = 0; k < 2; k++) { const x0 = R() * P.w, y0 = R() * P.h; for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 6; xx++) P.set(x0 + i * 6 + (j % 2) * 3 + xx, y0 + j * 3 + yy, yy === 2 || xx === 0 ? C[0] : C[1]); } },
  // logs laid horizontally: each log lit on top, shaded under, end-grain checks, dark chinking between
  logs: (base, logM = .28) => (P, R) => { const C = tones(base), lh = Math.max(4, Math.round(logM * 16)); for (let y = 0; y < P.h; y++) { const k = y % lh, t = Math.floor(y / lh); for (let x = 0; x < P.w; x++) { let c = k === 0 ? C[0] : k === 1 ? C[3] : k === lh - 1 ? C[1] : C[2]; if (k > 1 && ((x * 5 + t * 17) % 29) === 0) c = C[1]; P.set(x, y, c); } } },
  // snow: near-white with blue shade pockets and sparkle
  snow: () => (P, R) => { const C = tones('#e9f0f6'); P.fill(C[3]); for (let i = 0; i < P.w * P.h / 30; i++) P.patch(R() * P.w, R() * P.h, 1 + Math.floor(R() * 2), R() < .6 ? C[2] : C[4], R, .5); for (let i = 0; i < P.w * P.h / 90; i++) P.set(R() * P.w, R() * P.h, [255, 255, 255]); },
  // thatch: straw courses down the slope
  thatch: (base) => (P, R) => { const C = tones(base), ch = 8; for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const k = y % ch; let c = k === 0 ? C[4] : k >= ch - 2 ? C[0 + (k === ch - 1 ? 0 : 1)] : C[2]; if (((x * 3 + Math.floor(y / ch) * 7) % 5) === 0 && k < ch - 2) c = C[3]; P.set(x, y, c); }
    // worldlook4 (Roy 19.11): every strand its own stroke down the course, lit tips hanging over the lip, dark gaps between bundles
    for (let i = 0; i < P.w * P.h / 10; i++) { const x = Math.floor(R() * P.w), y0 = Math.floor(R() * P.h), L = 2 + Math.floor(R() * 4), c = R() < .45 ? C[3] : R() < .6 ? C[1] : C[4]; for (let k = 0; k < L; k++) if ((y0 + k) % ch < ch - 2) P.set(x, y0 + k, c); }
    for (let y = 0; y < P.h; y += ch) for (let x = 0; x < P.w; x++) if (R() < .35) { P.set(x, y + ch - 2, C[3]); if (R() < .4) P.set(x, y + ch - 1, C[2]); } },
  // slate shingles: small overlapping courses in blue-grey
  slate: (base) => (P, R) => { const C = tones(base), ch = 5, cw = 6; for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const r = Math.floor(y / ch), k = y % ch, xx = (x + (r % 2) * 3) % cw; const t = ((Math.floor((x + (r % 2) * 3) / cw) * 13 + r * 7) % 5) / 5; let c = k === ch - 1 ? C[0] : xx === 0 ? C[1] : k === 0 ? C[3] : t < .3 ? C[1] : C[2]; P.set(x, y, c); } },
  // awning cloth: broad stripes with a lit fold and a shaded fold
  stripes: (a, b) => (P) => { const A = tones(a), Bt = tones(b); for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const s = Math.floor(x / 8) % 2, k = x % 8, T = s ? Bt : A; P.set(x, y, k === 0 ? T[1] : k === 7 ? T[1] : k < 3 ? T[3] : T[2]); } },
  plain: (base, k = 2) => (P) => { const C = tones(base); P.fill(C[k]); for (let y = 0; y < P.h; y += 4) P.set(0, y, C[k - 1]); },
};
let MAT = null;
export function buildingMaterials() {
  if (MAT) return MAT;
  const t = (name, mw, mh, paint, seed) => kitMaterial(name, paintedTexture(name, mw, mh, paint, seed));
  MAT = {
    ...houseMaterials(),
    marble: t('marble', 2, 2, PAINT.marble('#ece6da'), 31), plasterW: t('plaster-ochre', 4, 4, PAINT.plaster('#e6caa0'), 32), plasterB: t('plaster-blue', 4, 4, PAINT.plaster('#cfdbe6'), 33),
    grey: t('fort-stone', 4, 2, PAINT.ashlar('#9a968c', .5, [.6, 1.3]), 34), greyD: t('fort-stone-dark', 4, 2, PAINT.ashlar('#6e6a66', .5, [.6, 1.3]), 35),
    sand: t('sandstone', 4, 2, PAINT.ashlar('#d8b47a', .5, [.7, 1.4]), 36), adobe: t('adobe', 4, 4, P2.adobe('#c99a64'), 37), adobeL: t('adobe-light', 4, 4, P2.adobe('#e2c495'), 38),
    log: t('logs', 2, 2, P2.logs('#7a5534'), 39), snow: t('snow', 2, 2, P2.snow(), 40), thatch: t('thatch', 2, 2, P2.thatch('#c8a560'), 41), slate: t('slate', 2, 2, P2.slate('#5f6f86'), 42),
    wood: t('planks-brown', 1, 2, PAINT.planks('#8a5a34', .2), 43), woodD: t('planks-dark', 1, 2, PAINT.planks('#5a3e28', .2), 44), green: t('planks-green', 1, 2, PAINT.planks('#3f7a4a', .16), 45),
    red: t('cloth-red', 1, 1, P2.plain('#b53a2a', 2), 46), awnR: t('awning-red', 1, 1, P2.stripes('#c0412e', '#efe6d0'), 47), awnB: t('awning-blue', 1, 1, P2.stripes('#2f68a8', '#efe6d0'), 48),
    awnY: t('awning-ochre', 1, 1, P2.stripes('#d09a2a', '#7a3a22'), 49), gold: t('gold', 1, 1, P2.plain('#e2ab38', 3), 50), iron: t('iron', 1, 1, P2.plain('#3a3a42', 2), 51),
    water: t('water', 2, 2, P2.plain('#4aa6b8', 3), 52), cob: t('cobble-kit', 4, 4, PAINT.cobble('#a99f8e', .42), 53), roofG: t('tile-green', 2, 2.04, PAINT.terracotta('#4f7a6a', .34), 54),
  };
  // the lit things (lanterns, windows at night, braziers): unlit basic material, the same flat colour day and night
  const glow = new THREE.MeshBasicMaterial({ color: '#ffc066' }); glow.name = 'wvu:glow'; glow.userData.keep = true; MAT.glow = glow;
  const steam = new THREE.MeshBasicMaterial({ color: '#f4f6f8', transparent: true, opacity: .55, depthWrite: false }); steam.name = 'wvu:steam'; steam.userData.keep = true; MAT.steam = steam;
  return MAT;
}

// ------------------------------------------------------------------ one material for a whole building
// Every painted material of the buildings sits in one texture array (a layer each, 64 x 64 texels = 4 x 4 m at 16
// texels/m), so a building is one mesh and one draw (plus its lit and steam bits), and a town's baked lots merge into a
// few meshes. The layer rides on the uv (u + 1000 x layer; u stays within +-500 m), the one attribute the town baker
// (props.js bake) keeps beside position, normal and colour.
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const M = buildingMaterials(), keys = Object.keys(M).filter((k) => M[k].map?.userData?.pix), N = keys.length, S = 64;
  const data = new Uint8Array(S * S * 4 * N);
  keys.forEach((k, L) => {
    const P = M[k].map.userData.pix, tx = Math.max(1, Math.round(S / P.w)), ty = Math.max(1, Math.round(S / P.h));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = P.get(Math.floor(x * tx * P.w / S) % P.w, P.h - 1 - (Math.floor(y * ty * P.h / S) % P.h)), o = ((L * S + y) * S + x) * 4; // (canvas rows run down, texture rows up)
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
    }
  });
  const tex = new THREE.DataArrayTexture(data, S, S, N);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; // (a map, so the baker keeps the uvs)
  const mat = new THREE.MeshToonMaterial({ map: white, gradientMap: toonRamp() }); mat.name = 'wvu:buildings'; mat.userData.keep = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWvuB = { value: tex };
    sh.fragmentShader = 'uniform highp sampler2DArray uWvuB;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      'float wvL = floor((vMapUv.x + 500.) / 1000.); vec2 wvS = vec2(vMapUv.x - wvL * 1000., vMapUv.y) / 4.;\n  diffuseColor.rgb *= texture(uWvuB, vec3(wvS, wvL)).rgb;');
  };
  mat.customProgramCacheKey = () => 'wvu-buildings';
  const layer = new Map(keys.map((k, i) => [M[k], i]));
  return (ATLAS = { mat, layer, keys, tex });
}
// fold every atlas-painted mesh under root into one
export function atlasRoot(root) {
  const A = atlas(), parts = root.children.filter((m) => m.isMesh && A.layer.has(m.material)); if (!parts.length) return root;
  let n = 0; for (const m of parts) n += m.geometry.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let at = 0;
  for (const m of parts) {
    const G = m.geometry, L = A.layer.get(m.material), c = G.attributes.position.count, U = G.attributes.uv.array;
    pos.set(G.attributes.position.array, at * 3); nor.set(G.attributes.normal.array, at * 3);
    for (let i = 0; i < c; i++) { uv[(at + i) * 2] = U[i * 2] + L * 1000; uv[(at + i) * 2 + 1] = U[i * 2 + 1]; }
    at += c; m.removeFromParent(); G.dispose();
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  G.computeBoundingSphere(); G.computeBoundingBox();
  const mesh = new THREE.Mesh(G, A.mat); mesh.name = 'wvu:painted'; mesh.castShadow = mesh.receiveShadow = true; root.add(mesh);
  return root;
}

// ------------------------------------------------------------------ the builder
export class Bld {
  constructor(seed) { this.S = new GeoSet(); this.R = rng(seed); this.cols = []; this.top = 0; this.doorAt = null; this.minY = 0; }
  box(mk, w, h, d, x, y, z, ry = 0, o) { this.top = Math.max(this.top, y + h / 2); return this.S.box(mk, w, h, d, x, y, z, ry, o); }
  add(mk, geo, M, uv = 'box') { return this.S.add(mk, geo, M, uv); }
  // a block of walls on its socle: [x, z] centre, w (x) by d (z), h to the wall top; returns the block for roofs/doors
  block(o) {
    const { x = 0, z = 0, w, d, h, wall = 'plaster', socle = 'rubble', cornice = 'ashlar', quoin = null, col = true } = o, sh = o.sh ?? .45;
    if (socle) this.box(socle, w + .16, sh + .6, d + .16, x, (sh - .6) / 2, z);
    this.box(wall, w, h - (socle ? sh : 0), d, x, (h + (socle ? sh : 0)) / 2, z);
    if (cornice) this.box(cornice, w + .1, .14, d + .1, x, h - .07, z);
    // worldlook4 (Roy 19.11: the buildings "much better", architectural detail): a plinth course at the foot of the wall (a
    // timber sill where there is no socle), and on rubble, adobe and log walls oak corner posts and a wall plate under the eaves
    const b0 = socle ? sh : 0, rough = /^(rubble|adobe|adobeL|log)$/.test(wall);
    this.box(socle ? (cornice || 'ashlar') : 'woodD', w + .08, .12, d + .08, x, b0 + .06, z);
    if (rough && !quoin) { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box('woodD', .2, h - b0, .2, x + sx * (w / 2 - .06), (h + b0) / 2, z + sz * (d / 2 - .06)); if (!cornice) this.box('woodD', w + .12, .16, d + .12, x, h - .08, z); }
    if (!quoin && /^plaster/.test(wall) && h > 2.4) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let k = 0, y = b0 + .12; y < h - .45; k++, y += .4) { const L = k % 2 ? .26 : .42; this.box('ashlar', L, .32, .05, x + sx * (w / 2 - L / 2 + .02), y + .16, z + sz * (d / 2 + .01)); this.box('ashlar', .05, .32, k % 2 ? .42 : .26, x + sx * (w / 2 + .01), y + .16, z + sz * (d / 2 - (k % 2 ? .21 : .13) + .02)); } // worldlook5: stone quoins up a plastered block's corners
    if (quoin) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let k = 0, y = sh; y < h - .3; k++, y += .34) { const L = k % 2 ? .3 : .5; this.box(quoin, L, .3, .06, x + sx * (w / 2 - L / 2 + .03), y + .15, z + sz * (d / 2 + .01)); this.box(quoin, .06, .3, k % 2 ? .5 : .3, x + sx * (w / 2 + .01), y + .15, z + sz * (d / 2 - (k % 2 ? .25 : .15) + .03)); }
    if (col) this.cols.push({ type: 'box', x, z, hw: w / 2 + .1, hd: d / 2 + .1, rot: 0 });
    return { x, z, w, d, h, sh: socle ? sh : 0 };
  }
  // roofs over a block b
  roof(b, kind = 'gable', o = {}) {
    const S = this.S, mk = o.mat || 'tile', ov = o.ov ?? .35, y0 = b.h, W = b.w + ov * 2, D = b.d + ov * 2;
    if (kind === 'gable' || kind === 'steep') {
      const pitch = (o.pitch ?? (kind === 'steep' ? 40 : 24)) * Math.PI / 180, half = b.d / 2, rise = Math.tan(pitch) * half, ridge = y0 + rise;
      const tri = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
      S.add(o.gableMat || o.wall || 'plaster', new THREE.ExtrudeGeometry(tri, { depth: b.w, bevelEnabled: false }), xform(b.x - b.w / 2, y0, b.z, 0, Math.PI / 2, 0), 'box');
      const L = (half + ov) / Math.cos(pitch);
      for (const side of [-1, 1]) {
        S.box(mk, W, .12, L, b.x, ridge - Math.sin(pitch) * L / 2 + .02, b.z + side * Math.cos(pitch) * L / 2, 0, { rx: side * pitch });
        if (o.pipes !== false && mk.startsWith('tile')) { // modelled cover tiles down the slope, chunky enough for the game's pixels, and the tile courses across
          const n = Math.round(W / .42), pipe = new THREE.CylinderGeometry(.12, .12, L, 5, 1, false, -Math.PI / 2, Math.PI), t2 = mk === 'tile' ? 'tile2' : mk;
          for (let i = 0; i < n; i++) S.add(t2, pipe, xform(b.x - W / 2 + (i + .5) * W / n, ridge - Math.sin(pitch) * L / 2 + .07, b.z + side * Math.cos(pitch) * L / 2, -(Math.PI / 2 - side * pitch), 0, 0), 'box');
          for (let k = 1, c = Math.floor(L / .5); k < c; k++) { const f = k / c; S.box(t2, W, .07, .07, b.x, ridge - Math.sin(pitch) * L * f + .1, b.z + side * Math.cos(pitch) * L * f, 0, { rx: side * pitch }); }
        }
        if (mk === 'thatch') for (let k = 1, c = Math.max(2, Math.round(L / .55)); k <= c; k++) { const f = k / c - .02; S.box('thatch', W + .04, .1, .16, b.x, ridge - Math.sin(pitch) * L * f + .1, b.z + side * Math.cos(pitch) * L * f, 0, { rx: side * pitch }); } // worldlook4: the thatch laid in thick courses, each lip catching the light
        for (const ex of [-1, 1]) S.box(o.fascia || 'woodD', .1, .2, L + .04, b.x + ex * (W / 2 + .03), ridge - Math.sin(pitch) * L / 2 + .04, b.z + side * Math.cos(pitch) * L / 2, 0, { rx: side * pitch }); // worldlook4: barge boards along both gables
        if (o.snow) S.box('snow', W - .1, .14, L * .92, b.x, ridge - Math.sin(pitch) * L * .46 + .14, b.z + side * Math.cos(pitch) * L * .46, 0, { rx: side * pitch });
        S.box(o.fascia || 'woodD', W, .12, .1, b.x, ridge - Math.sin(pitch) * L - .02, b.z + side * (Math.cos(pitch) * L - .03));
      }
      S.add(o.snow ? 'snow' : mk === 'tile' ? 'tile2' : mk, new THREE.CylinderGeometry(.13, .13, W + .06, 6), xform(b.x, ridge + .08, b.z, 0, 0, Math.PI / 2), 'box');
      // worldlook5 (Roy 19.11, architectural detail): on each gable end a timber tie beam along its foot and, where the gable is
      // tall enough, a louvred vent in a timber frame under the ridge
      if (o.gableDress !== false && b.w > 2) for (const ex of [-1, 1]) {
        const gx = b.x + ex * (b.w / 2 + .03);
        S.box('woodD', .1, .14, b.d + .14, gx, y0 + .07, b.z);
        if (rise > .9) { const vh = Math.min(.5, rise * .36), vy = y0 + rise * .42;
          S.box('woodD', .08, vh + .14, vh * .9 + .14, gx, vy, b.z); S.box('dark', .1, vh, vh * .9, gx + ex * .01, vy, b.z);
          for (let k = 0; k < 3; k++) S.box('woodD', .12, .04, vh * .9, gx + ex * .02, vy - vh / 3 + k * vh / 3, b.z); }
      }
      this.top = Math.max(this.top, ridge + .2); return ridge;
    }
    if (kind === 'hip' || kind === 'pyramid') {
      const rise = o.rise ?? (kind === 'pyramid' ? Math.max(W, D) * .55 : Math.min(W, D) * .32), g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4);
      S.add(mk, g, xform(b.x, y0 + rise / 2, b.z, 0, 0, 0, W, rise, D), 'top');
      if (o.snow) S.add('snow', g, xform(b.x, y0 + rise / 2 + .1, b.z, 0, 0, 0, W * .9, rise * .9, D * .9), 'top');
      if (kind === 'hip' && W > D * 1.3) S.add(mk, g, xform(b.x + (W - D) / 4, y0 + rise / 2, b.z, 0, 0, 0, D, rise, D), 'top'), S.add(mk, g, xform(b.x - (W - D) / 4, y0 + rise / 2, b.z, 0, 0, 0, D, rise, D), 'top');
      this.top = Math.max(this.top, y0 + rise); return y0 + rise;
    }
    if (kind === 'flat' || kind === 'crenel') {
      S.box(o.wall || 'plaster', b.w, .12, b.d, b.x, y0 + .06, b.z);
      const ph = kind === 'crenel' ? .5 : .35, pm = o.parapet || o.wall || 'plaster';
      for (const [w, d, x, z] of [[b.w + .2, .25, b.x, b.z + b.d / 2], [b.w + .2, .25, b.x, b.z - b.d / 2], [.25, b.d, b.x + b.w / 2, b.z], [.25, b.d, b.x - b.w / 2, b.z]]) S.box(pm, w, ph, d, x, y0 + ph / 2, z);
      if (kind === 'crenel') { const step = .9; for (const [len, fx, fz, ax] of [[b.w, 0, 1, 'x'], [b.w, 0, -1, 'x'], [b.d, 1, 0, 'z'], [b.d, -1, 0, 'z']]) for (let u = -len / 2 + .3; u <= len / 2 - .2; u += step) S.box(pm, ax === 'x' ? .45 : .3, .45, ax === 'x' ? .3 : .45, b.x + (ax === 'x' ? u : fx * b.w / 2), y0 + ph + .22, b.z + (ax === 'x' ? fz * b.d / 2 : u)); }
      this.top = Math.max(this.top, y0 + ph + (kind === 'crenel' ? .45 : 0)); return y0 + ph;
    }
    if (kind === 'dome') {
      const r = o.r ?? Math.min(b.w, b.d) * .42, g = new THREE.SphereGeometry(r, 12, 6, 0, TAU, 0, Math.PI / 2);
      S.box(o.wall || 'plaster', b.w, .12, b.d, b.x, y0 + .06, b.z); S.add(o.drum || o.wall || 'plaster', new THREE.CylinderGeometry(r * 1.02, r * 1.05, .35, 12), xform(b.x + (o.dx || 0), y0 + .25, b.z + (o.dz || 0)));
      S.add(mk, g, xform(b.x + (o.dx || 0), y0 + .4, b.z + (o.dz || 0)), 'top'); if (o.finial) S.add(o.finial, new THREE.OctahedronGeometry(.18), xform(b.x + (o.dx || 0), y0 + .4 + r + .12, b.z + (o.dz || 0)));
      this.top = Math.max(this.top, y0 + .4 + r); return y0 + .4 + r;
    }
    if (kind === 'lean') {
      const pitch = (o.pitch ?? 14) * Math.PI / 180, L = (b.d + ov) / Math.cos(pitch), rise = Math.tan(pitch) * b.d;
      const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(b.d, 0), new THREE.Vector2(0, rise)]);
      S.add(o.wall || 'plaster', new THREE.ExtrudeGeometry(tri, { depth: b.w, bevelEnabled: false }), xform(b.x - b.w / 2, y0, b.z - b.d / 2, 0, Math.PI / 2, 0).multiply(xform(0, 0, 0, 0, Math.PI, 0)).multiply(xform(-b.d, 0, -b.w)), 'box');
      S.box(mk, W, .1, L, b.x, y0 + rise / 2 + .05, b.z + ov / 2, 0, { rx: pitch });
      this.top = Math.max(this.top, y0 + rise); return y0 + rise;
    }
    return y0;
  }
  // a door on the +z face (or face -1: -z) of block b at offset u: jambs, lintel (or an arch), leaf, steps
  door(b, u = 0, o = {}) {
    const DH = o.h ?? UNITS.DOOR_HEIGHT, DW = o.w ?? UNITS.DOOR_WIDTH, f = o.face ?? 1, z = b.z + f * b.d / 2, y = b.sh, fr = o.frame || 'ashlar';
    const rz = (dz) => z + f * dz;
    this.box('dark', DW + .04, DH + .02, .1, b.x + u, y + DH / 2, rz(-.02));
    if (o.open !== true) this.box(o.leaf || 'blue', DW, DH, .06, b.x + u, y + DH / 2, rz(.005));
    for (const s of [-1, 1]) this.box(fr, .18, DH + .1, .14, b.x + u + s * (DW / 2 + .09), y + (DH + .1) / 2, rz(.04));
    if (o.arch) this.add(fr, new THREE.TorusGeometry(DW / 2 + .09, .1, 4, 8, Math.PI), xform(b.x + u, y + DH, rz(.04)));
    else { this.box(fr, DW + .6, .24, .18, b.x + u, y + DH + .17, rz(.05)); if (o.hood !== false && b.h > y + DH + .7) { this.box('woodD', DW + .9, .08, .62, b.x + u, y + DH + .48, rz(.32), 0, { rx: f * .22 }); for (const s of [-1, 1]) this.box('woodD', .08, .08, .5, b.x + u + s * (DW / 2 + .3), y + DH + .38, rz(.26), 0, { rx: -f * .6 }); } } // (worldlook4: a small timber hood over the door, on brackets)
    if (y > .1) { this.box(fr, 1.5, Math.min(.22, y / 2), .55, b.x + u, y / 4, rz(.5)); this.box(fr, 1.3, Math.min(.22, y / 2), .3, b.x + u, y * .75, rz(.16)); }
    if (!this.doorAt) this.doorAt = [b.x + u, 0, rz(.9), f > 0 ? 0 : Math.PI];
  }
  // windows along face (+1 / -1 z, or 'x+' / 'x-') at height y: dark opening, sill, lintel, shutters (or a warm glow)
  windows(b, face, us, y, o = {}) {
    const sh = o.shutter ?? 'blue', ww = o.w ?? .62, wh = o.h ?? .74;
    for (const u of us) {
      let x, z, ry;
      if (face === 'x+' || face === 'x-') { const s = face === 'x+' ? 1 : -1; x = b.x + s * (b.w / 2 + .02); z = b.z + u; ry = s * Math.PI / 2; } else { x = b.x + u; z = b.z + face * (b.d / 2 + .02); ry = face > 0 ? 0 : Math.PI; }
      const put = (mk, w, h, d, px, py, pz) => this.box(mk, w, h, d, x + Math.cos(ry) * px + Math.sin(ry) * pz, y + py, z - Math.sin(ry) * px + Math.cos(ry) * pz, ry);
      put(o.lit ? 'glow' : 'dark', ww, wh, .06, 0, 0, -.01); put(o.frame || 'ashlar', ww + .2, .08, .2, 0, -wh / 2 - .04, .06); put(o.frame || 'ashlar', ww + .16, .12, .1, 0, wh / 2 + .06, .03);
      if (o.arch) this.add(o.frame || 'ashlar', new THREE.TorusGeometry(ww / 2, .06, 3, 6, Math.PI), new THREE.Matrix4().compose(new THREE.Vector3(x, y + wh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)));
      if (sh) for (const s of [-1, 1]) put(sh, ww / 2 - .01, wh, .04, s * (ww * .78), 0, .04);
      if (sh && !o.lit && y > 1.2) { put('wood', ww + .1, .16, .18, 0, -wh / 2 - .17, .14); for (const s of [-1, 0, 1]) put(this.R() < .5 ? 'bloom' : 'leaf', .2, .16, .16, s * ww * .32, -wh / 2 - .03, .15); } // worldlook4: a planter box under it
    }
  }
  column(x, z, y0, h, r = .2, mk = 'marble', o = {}) {
    this.add(mk, new THREE.CylinderGeometry(r * .86, r, h, o.seg ?? 10), xform(x, y0 + h / 2, z));
    this.box(mk, r * 2.5, .14, r * 2.5, x, y0 + h + .07, z); this.add(mk, new THREE.CylinderGeometry(r * 1.2, r * .9, .14, 10), xform(x, y0 + h - .04, z));
    this.box(mk, r * 2.4, .12, r * 2.4, x, y0 + .06, z);
  }
  colonnade(x0, x1, z, y0, h, n, r = .2, mk = 'marble', beam = 'marble') { for (let i = 0; i < n; i++) this.column(x0 + (x1 - x0) * i / Math.max(1, n - 1), z, y0, h, r, mk); this.box(beam, Math.abs(x1 - x0) + r * 3, .3, r * 3, (x0 + x1) / 2, y0 + h + .29, z); }
  tower(o) {
    const { x = 0, z = 0, r = 1.6, h = 8, wall = 'grey', top = 'crenel', seg = 10, mat = 'tile' } = o;
    this.add('rubble', new THREE.CylinderGeometry(r + .12, r + .2, 1.2, seg), xform(x, -.15, z));
    this.add(wall, new THREE.CylinderGeometry(r, r * 1.04, h, seg), xform(x, h / 2, z));
    this.add(o.band || 'ashlar', new THREE.CylinderGeometry(r * 1.06, r * 1.06, .22, seg), xform(x, h - .11, z));
    if (top === 'crenel') { this.add(wall, new THREE.CylinderGeometry(r * 1.08, r * 1.08, .5, seg, 1, true), xform(x, h + .25, z)); for (let i = 0; i < seg; i += 1) { const a = (i + .5) / seg * TAU; if (i % 2) this.box(wall, .5, .5, .3, x + Math.cos(a) * r * 1.06, h + .75, z + Math.sin(a) * r * 1.06, -a + Math.PI / 2); } this.add(wall, new THREE.CylinderGeometry(r * 1.02, r * 1.02, .1, seg), xform(x, h + .05, z)); }
    else if (top === 'cone') { this.add(mat, new THREE.ConeGeometry(r * 1.25, r * 1.6, seg), xform(x, h + r * .8, z), 'top'); if (o.snow) this.add('snow', new THREE.ConeGeometry(r * 1.05, r * 1.0, seg), xform(x, h + r * 1.05, z), 'top'); }
    else if (top === 'lantern') { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; this.box('iron', .1, 1.4, .1, x + Math.cos(a) * r * .7, h + .7, z + Math.sin(a) * r * .7); } this.add('glow', new THREE.CylinderGeometry(r * .45, r * .45, 1.0, 8), xform(x, h + .6, z)); this.add('iron', new THREE.ConeGeometry(r * .95, 1.1, 8), xform(x, h + 1.95, z)); this.add('gold', new THREE.OctahedronGeometry(.22), xform(x, h + 2.6, z)); }
    else if (top === 'dome') { this.add(mat, new THREE.SphereGeometry(r * 1.02, 10, 5, 0, TAU, 0, Math.PI / 2), xform(x, h, z), 'top'); }
    for (let k = 0; k < (o.slits ?? 3); k++) { const a = this.R() * TAU, y = h * (.35 + k * .2); this.box('dark', .22, .7, .1, x + Math.cos(a) * (r + .01), y, z + Math.sin(a) * (r + .01), -a + Math.PI / 2); }
    this.cols.push({ type: 'circle', x, z, r: r + .15 }); this.top = Math.max(this.top, h + (top === 'cone' ? r * 1.6 : top === 'lantern' ? 2.8 : 1));
  }
  // dressing
  chimney(x, z, y0, h = 1.1, mk = 'ashlar', smoke = false) { this.box(mk, .5, h, .5, x, y0 + h / 2, z); this.box('dark', .36, .06, .36, x, y0 + h + .01, z); if (smoke) for (let i = 0; i < 3; i++) this.add('steam', new THREE.IcosahedronGeometry(.25 + i * .12, 0), xform(x + i * .2, y0 + h + .4 + i * .45, z)); }
  awning(x, z, w, d, y, mk = 'awnR', face = 1) { const pitch = .32; this.box(mk, w, .06, d / Math.cos(pitch), x, y - Math.sin(pitch) * d / 2, z + face * d / 2, 0, { rx: face * pitch }); for (const s of [-1, 1]) this.box('wood', .1, y - Math.sin(pitch) * d, .1, x + s * (w / 2 - .1), (y - Math.sin(pitch) * d) / 2, z + face * (d - .05)); }
  stall(x, z, w = 2, mk = 'awnR', R = this.R) { this.box('wood', w, .8, .8, x, .4, z); this.box('woodD', w + .1, .06, .9, x, .82, z); for (const s of [-1, 1]) for (const t of [-1, 1]) this.box('wood', .08, 2.1, .08, x + s * (w / 2 - .05), 1.05, z + t * .4); this.box(mk, w + .3, .06, 1.3, x, 2.15, z, 0, { rx: .18 });
    for (let i = 0; i < 4; i++) this.add(['pot', 'leaf', 'gold', 'red'][Math.floor(R() * 4)], new THREE.IcosahedronGeometry(.16, 0), xform(x - w / 2 + .3 + i * (w - .6) / 3, .96, z + (R() - .5) * .3)); }
  jar(x, z, s = 1) { this.add('pot', new THREE.CylinderGeometry(.18 * s, .14 * s, .5 * s, 8), xform(x, .25 * s, z)); this.add('pot', new THREE.SphereGeometry(.24 * s, 8, 5), xform(x, .38 * s, z, 0, 0, 0, 1, .9, 1)); this.add('pot', new THREE.CylinderGeometry(.1 * s, .12 * s, .14 * s, 8), xform(x, .64 * s, z)); }
  barrel(x, z) { this.add('wood', new THREE.CylinderGeometry(.32, .32, .8, 8), xform(x, .4, z)); for (const y of [.15, .65]) this.add('iron', new THREE.CylinderGeometry(.335, .335, .06, 8), xform(x, y, z)); }
  crate(x, z, s = .6, ry = 0) { this.box('wood', s, s, s, x, s / 2, z, ry); this.box('woodD', s * 1.02, .06, s * 1.02, x, s * .85, z, ry); }
  banner(x, z, y, h = 1.6, mk = 'red', f = 1) { this.box('iron', .06, h + .4, .06, x, y + h / 2, z + f * .1); this.box(mk, .7, h, .04, x, y + h / 2 - .1, z + f * .14); this.box('gold', .74, .08, .05, x, y + h - .05, z + f * .15); }
  lantern(x, y, z) { this.box('iron', .26, .34, .26, x, y, z); this.box('glow', .18, .24, .18, x, y, z); }
  plants(x, z, n = 3) { for (let i = 0; i < n; i++) { const s = .7 + this.R() * .4, px = x + (i - (n - 1) / 2) * .6; this.add('pot', new THREE.CylinderGeometry(.22 * s, .16 * s, .38 * s, 8), xform(px, .19 * s, z)); this.add(this.R() < .5 ? 'bloom' : 'leaf', new THREE.IcosahedronGeometry(.28 * s, 1), xform(px, .5 * s, z, 0, this.R() * 3, 0, 1, .8, 1)); } }
  // the yard things the game's own building had beside it, one for each of its other colliders (so every collider keeps
  // something to stand for it): a woodshed under a lean-to, a rack, a jar, a barrel, crates
  dress(c, snow) {
    if (c.type === 'circle') { if (c.r > .42) this.jar(c.x, c.z, c.r / .4); else this.barrel(c.x, c.z); return; }
    const w = c.hw * 2, d = c.hd * 2, ry = -(c.rot || 0);
    if (Math.min(w, d) < .5) { const L = Math.max(w, d), al = w >= d; for (const s of [-1, 1]) this.box('wood', .1, 1.6, .1, c.x + (al ? s * L / 2 : 0), .8, c.z + (al ? 0 : s * L / 2)); this.box('wood', al ? L : .08, .08, al ? .08 : L, c.x, 1.55, c.z); return; }
    if (w * d > 2.2) { // a woodshed: posts, a lean-to roof, stacked logs
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box('woodD', .14, 2.0, .14, c.x + sx * (c.hw - .1), 1.0, c.z + sz * (c.hd - .1));
      this.box(snow ? 'snow' : 'wood', w + .3, .1, d + .3, c.x, 2.05, c.z, ry, { rz: .16 });
      for (let k = 0; k < 3; k++) this.add('log', new THREE.CylinderGeometry(.5, .5, d * .8, 8, 1), xform(c.x - c.hw * .3 + k * .1, .45 + k * .5, c.z, Math.PI / 2, 0, 0, Math.min(1, w * .35), .8, .5), 'box');
      return;
    }
    this.crate(c.x - c.hw * .3, c.z, Math.min(.7, d * .8), ry); this.crate(c.x + c.hw * .35, c.z + .05, Math.min(.55, d * .7), ry + .3);
  }
  snowdrift(x, z, w, d) { this.add('snow', new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI / 2), xform(x, -.05, z, 0, 0, 0, w / 2, .35, d / 2), 'top'); }
  steam(x, y, z, n = 4) { for (let i = 0; i < n; i++) this.add('steam', new THREE.IcosahedronGeometry(.35 + this.R() * .3, 0), xform(x + (this.R() - .5) * 1.2, y + i * .55, z + (this.R() - .5) * 1.2)); }
  stairs(x, z, w, n, rise = .2, run = .35, mk = 'ashlar', f = 1) { for (let i = 0; i < n; i++) this.box(mk, w, rise, run * (n - i), x, rise * (i + .5), z + f * run * i / 2); }
  finish(id, meta = {}) {
    const root = atlasRoot(this.S.build(buildingMaterials())), da = this.doorAt || [0, 0, 1, 0];
    const door = anchor(root, 'door', da[0], da[1], da[2], da[3]);
    return asset(id, root, { colliders: this.cols, anchors: { door }, snaps: { ground: [0, 0, 0] }, meta: { height: +this.top.toFixed(2), doorHeight: UNITS.DOOR_HEIGHT, ...meta } });
  }
}

// ------------------------------------------------------------------ the fifty, each a plan over a footprint W x D (metres)
// (W along x, the front faces +z; F: the default footprint and height scale of the concept)
const civ = (b, W, D, o = {}) => { // the shared plan of a plastered house: main block, roof, door, windows, steps
  const H = o.h ?? 3.1, m = b.block({ w: W, d: D, h: H, wall: o.wall ?? 'plaster', socle: o.socle ?? 'rubble', quoin: o.quoin ?? null, cornice: o.cornice ?? 'ashlar' });
  const ridge = b.roof(m, o.roof ?? 'gable', { mat: o.roofMat ?? 'tile', wall: o.wall ?? 'plaster', snow: o.snow, pitch: o.pitch, fascia: o.fascia });
  b.door(m, o.doorU ?? -W * .18, { leaf: o.leaf ?? 'blue', arch: o.arch, frame: o.frame });
  const us = W > 5 ? [W * .22, W * .4] : [W * .25];
  b.windows(m, 1, us.filter((u) => Math.abs(u - (o.doorU ?? -W * .18)) > 1), H * .62, { shutter: o.shutter ?? 'blue', lit: o.lit, arch: o.archWin, frame: o.frame });
  b.windows(m, -1, [0], H * .62, { shutter: o.shutter ?? 'blue', lit: o.lit, frame: o.frame });
  if (D > 3.5) b.windows(m, 'x-', [0], H * .62, { shutter: o.shutter ?? 'blue', lit: o.lit, frame: o.frame });
  return { m, ridge, H };
};
const fort = (b, W, D, o = {}) => { const H = o.h ?? 5, m = b.block({ w: W, d: D, h: H, wall: o.wall ?? 'grey', socle: 'greyD', cornice: o.cornice ?? 'greyD', sh: .7 }); b.roof(m, o.roof ?? 'crenel', { wall: o.wall ?? 'grey', parapet: o.wall ?? 'grey', mat: o.roofMat ?? 'tile', snow: o.snow }); b.door(m, 0, { leaf: 'woodD', arch: true, frame: 'greyD', w: o.gate ?? UNITS.DOOR_WIDTH * 1.3, h: o.gateH ?? 2.4 }); b.windows(m, 1, [-W * .3, W * .3], H * .7, { shutter: null, w: .3, h: .8, frame: 'greyD' }); return { m, H }; };
export const BUILDINGS = {
  // civilian (Mediterranean town)
  B01: { name: 'Village House', F: [7.8, 5.3], make: null }, // (house.js, Phase 1)
  B02: { name: 'Merchant House', F: [7, 6], make: (b, W, D) => { const { m, H } = civ(b, W, D, { h: 4.6, quoin: 'ashlar', archWin: true }); b.windows(m, 1, [-W * .3, W * .3], 1.4, { shutter: 'green' }); b.box('wood', W * .5, .12, 1.1, W * .1, 3.0, m.z + D / 2 + .55); for (const s of [-1, 1]) b.box('woodD', .08, .9, .08, W * .1 + s * W * .24, 3.45, m.z + D / 2 + 1.05); b.box('woodD', W * .5, .08, .08, W * .1, 3.9, m.z + D / 2 + 1.05); b.crate(W * .38, D / 2 + .7); b.jar(W * .45 - 1, D / 2 + .5); b.awning(W * .25, D / 2, 2.2, 1, 2.3, 'awnB'); } },
  B03: { name: 'Pottery Workshop', F: [7, 5], make: (b, W, D) => { const { m } = civ(b, W * .7, D, { h: 2.9, wall: 'plasterW', roof: 'gable' }); const k = { x: W * .33, z: 0 }; b.add('rubble', new THREE.SphereGeometry(1.1, 10, 6, 0, TAU, 0, Math.PI / 2), xform(k.x, 0, k.z, 0, 0, 0, 1, 1.25, 1)); b.box('dark', .6, .6, .2, k.x, .35, k.z + 1.0); b.box('glow', .4, .3, .1, k.x, .3, k.z + 1.06); b.chimney(k.x, k.z - .2, 1.2, .9, 'rubble', true); b.cols.push({ type: 'circle', x: k.x, z: k.z, r: 1.15 }); for (let i = 0; i < 6; i++) b.jar(-W * .3 + i * .45, D / 2 + .9 + (i % 2) * .4, .8 + (i % 3) * .15); b.box('wood', 1.6, .8, .7, -W * .3, .4, -D / 2 - .7); void m; } },
  B04: { name: 'Bakery House', F: [6.5, 5.5], make: (b, W, D) => { const { m } = civ(b, W, D, { h: 3.2, wall: 'plasterW', roof: 'gable', leaf: 'green', shutter: 'green' }); b.add('ashlar', new THREE.SphereGeometry(.95, 10, 6, 0, TAU, 0, Math.PI / 2), xform(m.x + W * .3, 0, m.z + D / 2 + 1.0, 0, 0, 0, 1, 1.1, 1)); b.box('glow', .5, .35, .1, m.x + W * .3, .3, m.z + D / 2 + 1.9); b.chimney(m.x - W * .3, m.z - D * .2, m.h + .8, 1.2, 'ashlar', true); b.awning(m.x + W * .05, m.z + D / 2, 2.4, 1.1, 2.5, 'awnY'); b.box('wood', 1.4, .8, .6, m.x - W * .05, .4, m.z + D / 2 + .8); for (let i = 0; i < 4; i++) b.add('pot', new THREE.SphereGeometry(.14, 6, 4), xform(m.x - W * .05 - .5 + i * .33, .9, m.z + D / 2 + .8, 0, 0, 0, 1.4, .7, 1)); b.cols.push({ type: 'circle', x: m.x + W * .3, z: m.z + D / 2 + 1, r: 1 }); } },
  B05: { name: 'Herbalist Hut', F: [4.5, 4], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 2.4, wall: 'rubble', socle: null, cornice: null }); b.roof(m, 'gable', { mat: 'thatch', wall: 'woodD', pitch: 34, ov: .5 }); b.door(m, 0, { leaf: 'wood', frame: 'woodD' }); b.windows(m, 'x+', [0], 1.5, { shutter: 'green', frame: 'woodD' }); for (let i = 0; i < 5; i++) b.add(i % 2 ? 'leaf' : 'bloom', new THREE.IcosahedronGeometry(.13, 0), xform(-W / 2 + .5 + i * (W - 1) / 4, 2.0, D / 2 + .45, 0, 0, 0, 1, 1.6, 1)); b.box('woodD', W - .6, .06, .06, 0, 2.22, D / 2 + .45); b.plants(-W * .3, D / 2 + 1.0, 3); b.box('wood', 1.2, .6, .5, W * .32, .3, D / 2 + .9); } },
  B06: { name: 'Courtyard Home', F: [9, 8], make: (b, W, D) => { const m = b.block({ x: 0, z: -D * .25, w: W, d: D * .5, h: 3.2 }); b.roof(m, 'gable', {}); for (const s of [-1, 1]) { const w = b.block({ x: s * (W / 2 - 1.1), z: D * .2, w: 2.2, d: D * .45, h: 2.8 }); b.roof(w, 'lean', { pitch: 14 }); } b.box('plaster', W - 4.4, 2.2, .3, 0, 1.1, D / 2 - .15); b.door({ ...m, z: D * .5 - .15, d: .3, w: W - 4.4, sh: 0, x: 0 }, 0, { arch: true }); b.box('cob', W - 4.6, .04, D * .45, 0, .02, D * .17); b.add('ashlar', new THREE.CylinderGeometry(.6, .7, .7, 10), xform(0, .35, D * .15)); b.add('water', new THREE.CylinderGeometry(.5, .5, .05, 10), xform(0, .7, D * .15)); b.plants(0, -D * .02, 3); b.windows(m, 1, [-W * .3, W * .3], 2.0, {}); } },
  B07: { name: 'Small Temple House', F: [6, 8], make: (b, W, D) => { const st = .6; b.box('marble', W + .6, st, D + .6, 0, st / 2 - .1, 0); b.stairs(0, D / 2 + .3, W * .6, 3, st / 3, .35, 'marble'); const m = b.block({ z: -D * .12, w: W * .8, d: D * .7, h: 3.6, wall: 'marble', socle: null, cornice: 'marble' }); m.sh = 0; b.colonnade(-W * .4 + .25, W * .4 - .25, D * .38, st, 3.0, 4, .2); const roofB = { x: 0, z: 0, w: W * .82, d: D * .98, h: 3.6 + st, sh: 0 }; b.roof(roofB, 'gable', { pitch: 16, gableMat: 'marble', fascia: 'marble' }); b.door({ ...m, sh: st }, 0, { leaf: 'gold', frame: 'marble' }); b.add('gold', new THREE.OctahedronGeometry(.3), xform(0, 3.6 + st + Math.tan(16 * Math.PI / 180) * D * .49 + .3, D * .5)); b.cols.push({ type: 'box', x: 0, z: 0, hw: W / 2 + .3, hd: D / 2 + .3, rot: 0 }); } },
  B08: { name: 'Public Bath', F: [10, 8], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.4, wall: 'plasterW', quoin: 'ashlar' }); b.roof(m, 'dome', { mat: 'plasterB', r: Math.min(W, D) * .32, finial: 'gold' }); b.roof({ ...m, w: W * .9, d: D * .9 }, 'flat', {}); b.door(m, 0, { arch: true, leaf: 'wood' }); b.windows(m, 1, [-W * .32, W * .32], 2.2, { arch: true, shutter: null }); b.colonnade(-W * .4, W * .4, D / 2 + .9, 0, 2.6, 5, .17); b.steam(-W * .3, 3.6, -D * .2, 3); b.steam(W * .3, 3.6, -D * .2, 3); } },
  B09: { name: 'Market Stall Cluster', F: [6, 4], make: (b, W, D) => { const n = Math.max(1, Math.round(W / 2.4)); const k = ['awnR', 'awnB', 'awnY']; for (let i = 0; i < n; i++) b.stall(-W / 2 + (i + .5) * W / n, -D * .1, W / n - .3, k[(i + (b.v || 0)) % 3]); for (let i = 0; i < 3; i++) b.jar(-W / 2 + .4 + i * .5, D / 2 - .3, .8); b.crate(W / 2 - .5, D / 2 - .4); b.barrel(W / 2 - 1.2, D / 2 - .4); b.cols.push({ type: 'box', x: 0, z: -D * .1, hw: W / 2, hd: .5, rot: 0 }); b.doorAt = [0, 0, D / 2 + .5, 0]; } },
  B10: { name: 'Town Villa', F: [11, 8], make: (b, W, D) => { const { m } = civ(b, W, D * .75, { h: 4.4, quoin: 'ashlar', roof: 'hip', archWin: true, shutter: 'green' }); b.windows(m, 1, [-W * .35, W * .35], 1.4, { shutter: 'green' }); b.colonnade(-W * .3, W * .3, D * .375 + 1.4, 0, 3.0, 4, .18); b.box('tile', W * .65, .1, 1.8, 0, 3.4, D * .375 + .9, 0, { rx: .2 }); b.plants(-W * .42, D * .375 + 1.6, 2); b.plants(W * .42, D * .375 + 1.6, 2); b.box('cob', W, .04, 2.4, 0, .02, D * .375 + 1.2); } },
  // fortified (acropolis, citadel)
  B11: { name: 'Guard House', F: [5, 5], make: (b, W, D) => { const { m, H } = fort(b, W, D, { h: 3.6 }); b.banner(W * .35, D / 2, 1.2, 1.4, 'red'); b.lantern(-W * .28, 2.4, D / 2 + .2); b.box('wood', .9, .5, .4, W * .3, .25, D / 2 + .7); void m; void H; } },
  B12: { name: 'Barracks', F: [12, 6], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.4, wall: 'grey', socle: 'greyD', cornice: 'greyD' }); b.roof(m, 'gable', { mat: 'slate', wall: 'grey', pitch: 22 }); b.door(m, 0, { leaf: 'woodD', frame: 'greyD' }); b.windows(m, 1, [-W * .3, -W * .15, W * .15, W * .3], 2.1, { shutter: 'woodD', frame: 'greyD', w: .5 }); for (const s of [-1, 1]) b.banner(s * W * .45, D / 2, .9, 1.5, 'red'); for (let i = 0; i < 3; i++) b.barrel(-W * .45 + i * .7, -D / 2 - .5); } },
  B13: { name: 'Stone Watchtower', F: [4, 4], make: (b, W, D) => { const r = Math.min(W, D) * .42; b.tower({ r, h: 9, wall: 'grey', top: 'crenel' }); b.door({ x: 0, z: 0, w: r * 2, d: r * 2, h: 9, sh: 0 }, 0, { leaf: 'woodD', frame: 'greyD', arch: true }); b.banner(0, r * .9, 9.6, 1.6, 'red'); } },
  B14: { name: 'Gatehouse', F: [12, 6], make: (b, W, D) => { for (const s of [-1, 1]) b.tower({ x: s * (W / 2 - 1.8), r: 1.8, h: 8, wall: 'grey', top: 'crenel' }); const m = b.block({ w: W - 6, d: D * .8, h: 6, wall: 'grey', socle: 'greyD', cornice: 'greyD', col: false }); b.roof(m, 'crenel', { wall: 'grey' }); b.box('dark', 3.2, 3.8, D * .82, 0, 1.9, 0); b.add('greyD', new THREE.TorusGeometry(1.7, .25, 4, 10, Math.PI), xform(0, 3.8, D * .41)); for (const s of [-1, 1]) b.cols.push({ type: 'box', x: s * (W / 2 - 3) / 1, z: 0, hw: (W - 6) / 2 / 2 - .8, hd: D * .4, rot: 0 }); b.banner(-1.6, D * .42, 4.4, 1.6, 'red'); b.banner(1.6, D * .42, 4.4, 1.6, 'red'); b.doorAt = [0, 0, D / 2 + 1, 0]; } },
  B15: { name: 'Inner Wall Tower', F: [5, 5], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 7, wall: 'grey', socle: 'greyD', cornice: 'greyD', sh: .8 }); b.roof(m, 'crenel', { wall: 'grey' }); b.windows(m, 1, [0], 5, { shutter: null, w: .25, h: .9, frame: 'greyD' }); b.windows(m, 'x+', [0], 3.4, { shutter: null, w: .25, h: .9, frame: 'greyD' }); b.door(m, 0, { leaf: 'woodD', frame: 'greyD' }); } },
  B16: { name: 'Noble Manor', F: [12, 9], make: (b, W, D) => { const { m } = civ(b, W, D * .8, { h: 5, wall: 'plasterW', quoin: 'ashlar', roof: 'hip', archWin: true, shutter: 'red' }); b.windows(m, 1, [-W * .38, -W * .2, W * .2, W * .38], 1.5, { shutter: 'red', arch: true }); b.colonnade(-W * .2, W * .2, D * .4 + 1.2, 0, 3.2, 4, .2); b.box('marble', W * .45, .3, 1.8, 0, 3.5, D * .4 + .7); for (const s of [-1, 1]) b.banner(s * W * .3, D * .4, 2.5, 1.6, 'red'); } },
  B17: { name: 'Castle Courtyard Hall', F: [14, 10], make: (b, W, D) => { const m = b.block({ w: W, d: D * .6, z: -D * .2, h: 6, wall: 'grey', socle: 'greyD', cornice: 'greyD' }); b.roof(m, 'gable', { mat: 'slate', wall: 'grey', pitch: 30 }); b.door(m, 0, { leaf: 'woodD', frame: 'greyD', arch: true, w: 1.6, h: 2.6 }); b.windows(m, 1, [-W * .3, W * .3], 3.6, { shutter: null, arch: true, w: .6, h: 1.4, frame: 'greyD' }); for (const s of [-1, 1]) b.tower({ x: s * (W / 2 - .8), z: D * .1, r: 1.2, h: 8, top: 'cone', mat: 'slate' }); b.box('cob', W, .04, D * .4, 0, .02, D * .3); b.banner(-2, -D * .2 + D * .3, 3.4, 1.6, 'red'); b.banner(2, -D * .2 + D * .3, 3.4, 1.6, 'red'); } },
  B18: { name: 'Armory', F: [8, 6], make: (b, W, D) => { const { m } = fort(b, W, D, { h: 4.2, roof: 'gable', roofMat: 'slate' }); for (let i = 0; i < 4; i++) { b.box('iron', .06, 1.8, .06, -W * .45 + i * .4, .9, D / 2 + .6); b.add('iron', new THREE.ConeGeometry(.08, .3, 4), xform(-W * .45 + i * .4, 1.95, D / 2 + .6)); } b.add('red', new THREE.CylinderGeometry(.45, .45, .08, 10), xform(W * .35, 1.4, D / 2 + .1, Math.PI / 2, 0, 0)); b.add('gold', new THREE.CylinderGeometry(.15, .15, .1, 8), xform(W * .35, 1.4, D / 2 + .15, Math.PI / 2, 0, 0)); b.chimney(W * .3, -D * .2, m.h + .9, 1.2, 'greyD', true); } },
  B19: { name: 'Fortress Keep', F: [10, 10], make: (b, W, D) => { const { m } = fort(b, W, D, { h: 9, gate: 1.6, gateH: 2.8 }); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.tower({ x: sx * W / 2, z: sz * D / 2, r: 1.3, h: 10.5, top: 'crenel', slits: 2 }); b.windows(m, 1, [-W * .2, W * .2], 6.5, { shutter: null, w: .3, h: 1.0, frame: 'greyD' }); b.banner(0, D / 2 + .2, 6.6, 2, 'red'); } },
  B20: { name: 'Hilltop Citadel', F: [16, 14], make: (b, W, D) => { b.box('greyD', W + 1, 1.6, D + 1, 0, .2, 0); const m = b.block({ w: W * .6, d: D * .5, z: -D * .1, h: 7, wall: 'grey', socle: null, cornice: 'greyD' }); m.sh = 1; b.roof(m, 'crenel', { wall: 'grey' }); const t = { x: 0, z: -D * .1, w: W * .3, d: D * .25, h: 11, sh: 0 }; b.block({ ...t, wall: 'marble', socle: null, cornice: 'marble', col: false }); b.roof(t, 'gable', { pitch: 16, gableMat: 'marble' }); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.tower({ x: sx * W / 2, z: sz * D / 2, r: 1.5, h: 7, top: 'crenel', slits: 2 }); b.stairs(0, D / 2 + .5, 3, 5, .3, .45, 'greyD'); b.door({ ...m, sh: 1.5 }, 0, { leaf: 'woodD', frame: 'greyD', arch: true }); b.cols.push({ type: 'box', x: 0, z: 0, hw: W / 2 + .5, hd: D / 2 + .5, rot: 0 }); } },
  // harbour
  B21: { name: 'Fisherman House', F: [5.5, 4.5], make: (b, W, D) => { const { m } = civ(b, W, D, { h: 2.8, shutter: 'blue', leaf: 'blue' }); for (let i = 0; i < 3; i++) b.box('wood', .06, 1.8, .06, W / 2 + .4, .9, -D / 2 + .6 + i * 1.2); b.box('wood', .06, .06, 2.4, W / 2 + .4, 1.75, -D / 2 + 1.8); b.add('iron', new THREE.PlaneGeometry(2.3, 1.4, 4, 3), xform(W / 2 + .43, 1.0, -D / 2 + 1.8, 0, Math.PI / 2, 0)); b.barrel(-W / 2 - .4, D / 2 - .4); b.add('wood', new THREE.TorusGeometry(.35, .07, 4, 10), xform(W * .2, .07, D / 2 + .8, Math.PI / 2, 0, 0)); void m; } },
  B22: { name: 'Harbor Warehouse', F: [12, 7], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 4.4, wall: 'ashlar', socle: 'rubble', cornice: 'woodD' }); b.roof(m, 'gable', { mat: 'tile', wall: 'wood', pitch: 18, pipes: W < 14 }); for (const s of [-1, 1]) b.door(m, s * W * .22, { leaf: 'wood', frame: 'woodD', w: 2.0, h: 2.6 }); b.box('woodD', .2, .2, 1.4, 0, 4.0, D / 2 + .7); b.box('iron', .04, 1.4, .04, 0, 3.3, D / 2 + 1.35); for (let i = 0; i < 4; i++) b.crate(-W * .45 + i * .7, D / 2 + .7, .6, i * .4); for (let i = 0; i < 3; i++) b.barrel(W * .3 + i * .7, D / 2 + .8); for (let i = 0; i < 4; i++) b.jar(W * .45, -D / 2 + .6 + i * .5, .8); } },
  B23: { name: 'Dock Tavern', F: [8, 6], make: (b, W, D) => { const { m } = civ(b, W, D, { h: 4.2, wall: 'plasterW', leaf: 'wood', shutter: 'green', lit: false }); b.box('wood', W, .15, 2.2, 0, .5, D / 2 + 1.1); for (const s of [-1, 0, 1]) b.box('woodD', .15, 2.6, .15, s * (W / 2 - .2), 1.8, D / 2 + 2.1); b.box('awnR', W + .2, .08, 2.4, 0, 3.1, D / 2 + 1.1, 0, { rx: .12 }); b.lantern(-W * .3, 2.6, D / 2 + 2.05); b.lantern(W * .3, 2.6, D / 2 + 2.05); for (let i = 0; i < 2; i++) { b.box('wood', 1.0, .7, .7, -W * .25 + i * W * .5, .9, D / 2 + 1.3); } b.box('wood', .8, .5, .06, W * .2, 3.6, D / 2 + .1); b.barrel(W / 2 + .4, D / 2 + .3); void m; } },
  B24: { name: 'Boathouse', F: [8, 10], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.6, wall: 'wood', socle: 'rubble', cornice: 'woodD' }); b.roof(m, 'gable', { mat: 'tile', wall: 'wood', pitch: 28 }); b.box('dark', W * .7, 3.0, .1, 0, 1.5, D / 2 + .01); b.box('woodD', W * .75, .25, .2, 0, 3.1, D / 2 + .05); b.doorAt = [0, 0, D / 2 + 1, 0]; for (let i = 0; i < 3; i++) b.add('wood', new THREE.CylinderGeometry(.12, .12, 1.2, 6), xform(-W * .3 + i * W * .3, .6, D / 2 + 1.2)); } },
  B25: { name: 'Lighthouse', F: [5, 5], make: (b, W, D) => { const r = Math.min(W, D) * .36; b.box('rubble', W, .8, D, 0, .1, 0); b.tower({ r, h: 12, wall: 'plaster', band: 'red', top: 'lantern', slits: 4 }); b.add('red', new THREE.CylinderGeometry(r * 1.03, r * 1.03, .5, 10), xform(0, 7, 0)); b.door({ x: 0, z: 0, w: r * 2, d: r * 2, h: 12, sh: .5 }, 0, { leaf: 'blue', arch: true }); } },
  B26: { name: 'Harbor Market', F: [10, 6], make: (b, W, D) => { b.box('cob', W, .05, D, 0, .02, 0); const n = Math.max(2, Math.round(W / 2.6)); for (let i = 0; i < n; i++) b.stall(-W / 2 + (i + .5) * W / n, -D * .2, W / n - .4, ['awnB', 'awnR'][i % 2]); for (let i = 0; i < 4; i++) b.add('iron', new THREE.SphereGeometry(.22, 6, 4), xform(-W * .3 + i * .5, .3, D * .3, 0, 0, 0, 1.6, .5, .8)); b.box('wood', 1.6, .5, .9, W * .3, .25, D * .3); b.cols.push({ type: 'box', x: 0, z: -D * .2, hw: W / 2, hd: .5, rot: 0 }); b.doorAt = [0, 0, D / 2 + .5, 0]; } },
  B27: { name: 'Sea Shrine', F: [4, 4], make: (b, W, D) => { b.box('marble', W, .4, D, 0, .1, 0); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.column(sx * (W / 2 - .4), sz * (D / 2 - .4), .3, 2.6, .17); b.roof({ x: 0, z: 0, w: W - .3, d: D - .3, h: 3.2, sh: 0 }, 'dome', { mat: 'plasterB', r: Math.min(W, D) * .42, wall: 'marble', finial: 'gold' }); b.add('marble', new THREE.CylinderGeometry(.35, .45, 1.0, 8), xform(0, .8, 0)); b.add('plasterB', new THREE.TorusKnotGeometry(.18, .05, 24, 4), xform(0, 1.55, 0)); b.add('pot', new THREE.SphereGeometry(.2, 6, 4), xform(.6, .5, .6)); b.cols.push({ type: 'circle', x: 0, z: 0, r: Math.min(W, D) / 2 }); b.doorAt = [0, 0, D / 2 + .8, 0]; } },
  B28: { name: 'Cliff Villa', F: [10, 7], make: (b, W, D) => { b.box('rubble', W + 1, 2.0, D + 1, 0, -.2, 0); const m = b.block({ w: W * .65, d: D * .7, x: -W * .15, z: -D * .1, h: 3.4, socle: null }); m.sh = .8; b.roof(m, 'flat', {}); const u = b.block({ w: W * .35, d: D * .45, x: -W * .25, z: -D * .2, h: 5.6, socle: null, col: false }); b.roof(u, 'dome', { mat: 'plasterB', finial: 'gold' }); b.box('cob', W * .35, .05, D * .9, W * .3, .82, 0); for (let i = 0; i < 4; i++) b.box('plaster', .12, .9, .12, W * .15 + i * (W * .35) / 3, 1.25, D / 2); b.box('plaster', W * .35, .1, .14, W * .3, 1.72, D / 2); b.door(m, 0, { leaf: 'blue', arch: true }); b.windows(m, 1, [-W * .2], 2.4, {}); b.plants(W * .3, -D * .3, 3); b.cols.push({ type: 'box', x: 0, z: 0, hw: W / 2 + .5, hd: D / 2 + .5, rot: 0 }); } },
  B29: { name: 'Port Customs House', F: [10, 7], make: (b, W, D) => { const { m } = civ(b, W, D, { h: 4.6, wall: 'ashlar', socle: 'rubble', quoin: null, roof: 'hip', shutter: 'blue', archWin: true }); b.colonnade(-W * .4, W * .4, D / 2 + 1.0, 0, 3.0, 5, .18); b.box('tile', W * .85, .1, 1.6, 0, 3.45, D / 2 + .7, 0, { rx: .2 }); b.banner(-W * .45, D / 2, 2.0, 1.4, 'awnB'); b.banner(W * .45, D / 2, 2.0, 1.4, 'awnB'); for (let i = 0; i < 3; i++) b.crate(-W * .1 + i * .7, D / 2 + 2.2, .55, i); void m; } },
  B30: { name: 'Naval Watchtower', F: [5, 5], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 9, wall: 'ashlar', socle: 'rubble', cornice: 'ashlar' }); b.roof(m, 'crenel', { wall: 'ashlar' }); b.add('iron', new THREE.CylinderGeometry(.5, .35, .5, 8), xform(0, 9.6, 0)); b.add('glow', new THREE.ConeGeometry(.4, .7, 6), xform(0, 10.1, 0)); b.door(m, 0, { leaf: 'wood' }); b.windows(m, 1, [0], 6, { shutter: null, w: .35, h: .9 }); b.banner(W * .35, D / 2, 7, 1.5, 'awnB'); } },
  // desert (oasis, badlands)
  B31: { name: 'Desert Clay House', F: [6, 5], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.0, wall: 'adobe', socle: 'sand', cornice: null }); b.roof(m, 'flat', { wall: 'adobe' }); for (let i = 0; i < 4; i++) b.box('woodD', .1, .1, .5, -W / 2 + .5 + i * (W - 1) / 3, 2.6, D / 2 + .2); b.door(m, -W * .2, { leaf: 'wood', frame: 'sand', arch: true }); b.windows(m, 1, [W * .25], 2.0, { shutter: null, w: .4, h: .5, frame: 'sand' }); b.jar(W * .4, D / 2 + .5); } },
  B32: { name: 'Oasis Hut', F: [4.5, 4.5], make: (b, W, D) => { const r = Math.min(W, D) * .45; b.add('adobeL', new THREE.CylinderGeometry(r, r * 1.05, 2.2, 10), xform(0, 1.1, 0)); b.add('thatch', new THREE.ConeGeometry(r * 1.3, 1.8, 10), xform(0, 3.0, 0), 'top'); b.door({ x: 0, z: 0, w: r * 2, d: r * 2, h: 2.2, sh: 0 }, 0, { leaf: 'red', frame: 'wood' }); b.cols.push({ type: 'circle', x: 0, z: 0, r: r + .1 }); b.jar(r + .3, .3); b.top = 3.9; } },
  B33: { name: 'Caravanserai', F: [16, 14], make: (b, W, D) => { for (const [x, z, w, d] of [[0, -D / 2 + 1.5, W, 3], [0, D / 2 - 1.5, W, 3], [-W / 2 + 1.5, 0, 3, D - 6], [W / 2 - 1.5, 0, 3, D - 6]]) { const m = b.block({ x, z, w, d, h: 4, wall: 'adobe', socle: 'sand', cornice: null }); b.roof(m, 'flat', { wall: 'adobe' }); } b.box('dark', 2.6, 3.0, 3.1, 0, 1.5, D / 2 - 1.5); b.add('sand', new THREE.TorusGeometry(1.3, .2, 4, 10, Math.PI), xform(0, 3.0, D / 2 + .02)); b.cols = b.cols.filter((c) => !(c.z > D / 2 - 3)); for (const s of [-1, 1]) b.cols.push({ type: 'box', x: s * (W / 4 + .8), z: D / 2 - 1.5, hw: W / 4 - .8, hd: 1.6, rot: 0 }); b.roof({ x: 0, z: D / 2 - 1.5, w: 3.5, d: 3, h: 4.6, sh: 0 }, 'dome', { mat: 'adobeL' }); b.add('water', new THREE.CylinderGeometry(1.2, 1.2, .1, 12), xform(0, .3, 0)); b.add('sand', new THREE.CylinderGeometry(1.4, 1.5, .5, 12), xform(0, .2, 0)); b.doorAt = [0, 0, D / 2 + .8, 0]; } },
  B34: { name: 'Desert Market Stall', F: [5, 3.5], make: (b, W, D) => { b.stall(0, 0, W - .6, 'awnY'); b.box('red', W * .8, .04, 1.4, 0, .02, D / 2 - .5); for (let i = 0; i < 3; i++) b.add(['gold', 'adobeL', 'red'][i], new THREE.ConeGeometry(.25, .4, 6), xform(-W * .3 + i * W * .3, .2, D / 2 - .5)); b.cols.push({ type: 'box', x: 0, z: 0, hw: W / 2 - .2, hd: .5, rot: 0 }); b.doorAt = [0, 0, D / 2 + .5, 0]; } },
  B35: { name: 'Sandstone Shrine', F: [5, 5], make: (b, W, D) => { b.stairs(0, 0, W, 3, .25, D / 6, 'sand'); const m = b.block({ w: W * .6, d: D * .6, h: 3.4, wall: 'sand', socle: null, cornice: 'gold' }); m.sh = .75; b.roof(m, 'pyramid', { mat: 'sand' }); b.add('gold', new THREE.OctahedronGeometry(.25), xform(0, 3.4 + W * .6 * .55 + .3, 0)); b.door(m, 0, { open: true, frame: 'sand', arch: true }); b.add('glow', new THREE.SphereGeometry(.18, 6, 4), xform(0, 1.4, D * .2)); b.cols.push({ type: 'box', x: 0, z: 0, hw: W / 2, hd: D / 2, rot: 0 }); } },
  B36: { name: 'Date Merchant House', F: [7, 6], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.6, wall: 'adobeL', socle: 'sand', cornice: 'sand' }); b.roof(m, 'flat', { wall: 'adobeL' }); const u = b.block({ x: -W * .25, z: -D * .2, w: W * .45, d: D * .5, h: 5.2, wall: 'adobeL', socle: null, cornice: 'sand', col: false }); b.roof(u, 'flat', { wall: 'adobeL' }); b.door(m, W * .15, { leaf: 'green', frame: 'sand', arch: true }); b.awning(-W * .2, D / 2, 2.6, 1.2, 2.4, 'awnY'); for (let i = 0; i < 4; i++) b.add('pot', new THREE.SphereGeometry(.22, 6, 4), xform(-W * .3 + i * .4, .25, D / 2 + .7, 0, 0, 0, 1, .8, 1)); b.windows(u, 1, [0], 4.2, { shutter: 'green', w: .45, h: .55, frame: 'sand' }); } },
  B37: { name: 'Desert Bathhouse', F: [9, 7], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.2, wall: 'sand', socle: 'sand', cornice: 'adobe' }); b.roof(m, 'dome', { mat: 'adobeL', r: Math.min(W, D) * .32, dx: -W * .2 }); b.roof({ ...m, x: W * .25, w: W * .35, d: D * .5 }, 'dome', { mat: 'adobeL' }); b.door(m, 0, { leaf: 'wood', frame: 'adobe', arch: true }); b.steam(-W * .2, 5, 0, 3); b.windows(m, 1, [-W * .3, W * .3], 2.2, { shutter: null, arch: true, w: .35, h: .6, frame: 'adobe' }); } },
  B38: { name: 'Dune Watchtower', F: [4, 4], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 8, wall: 'adobe', socle: 'sand', cornice: 'sand' }); b.roof(m, 'crenel', { wall: 'adobe' }); b.awning(0, 0, W * .6, 1, 9.2, 'awnY', 1); b.door(m, 0, { leaf: 'wood', frame: 'sand', arch: true }); b.windows(m, 1, [0], 5.5, { shutter: null, w: .3, h: .7, frame: 'sand' }); } },
  B39: { name: 'Sun Temple', F: [10, 12], make: (b, W, D) => { b.stairs(0, 0, W, 4, .3, D / 8, 'sand'); const m = b.block({ w: W * .7, d: D * .55, z: -D * .1, h: 4.6, wall: 'sand', socle: null, cornice: 'gold' }); m.sh = 1.2; b.roof(m, 'gable', { mat: 'sand', gableMat: 'sand', pitch: 14, fascia: 'gold' }); b.colonnade(-W * .33, W * .33, D * .25, 1.2, 3.4, 4, .22, 'sand', 'gold'); b.door({ ...m }, 0, { leaf: 'gold', frame: 'gold' }); b.add('gold', new THREE.CircleGeometry(.8, 12), xform(0, 5.6, D * .18 + .02)); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.box('gold', .08, .5, .04, Math.cos(a) * 1.1, 5.6 + Math.sin(a) * 1.1, D * .18 + .02, 0, { rz: a + Math.PI / 2 }); } b.cols.push({ type: 'box', x: 0, z: 0, hw: W / 2, hd: D / 2, rot: 0 }); } },
  B40: { name: 'Desert Palace Hall', F: [16, 12], make: (b, W, D) => { const m = b.block({ w: W, d: D * .7, z: -D * .1, h: 5.2, wall: 'adobeL', socle: 'sand', cornice: 'gold' }); b.roof(m, 'dome', { mat: 'roofG', r: Math.min(W, D) * .28, finial: 'gold' }); for (const s of [-1, 1]) { b.tower({ x: s * W / 2, z: D * .25, r: 1, h: 8, wall: 'adobeL', top: 'dome', mat: 'roofG', band: 'gold', slits: 1 }); } b.colonnade(-W * .3, W * .3, D * .25 + .6, 0, 3.6, 6, .22, 'sand', 'sand'); b.door({ ...m }, 0, { leaf: 'gold', frame: 'gold', arch: true, w: 1.5, h: 2.6 }); b.box('awnR', W * .7, .05, 1.8, 0, 4.2, D * .25 + 1.4, 0, { rx: .12 }); b.add('water', new THREE.BoxGeometry(W * .4, .06, 1.6), xform(0, .05, D * .45)); } },
  // snow (alpine, frozen highlands)
  B41: { name: 'Snow Cottage', F: [5, 4.5], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 2.5, wall: 'log', socle: 'greyD', cornice: null }); b.roof(m, 'steep', { mat: 'woodD', wall: 'log', snow: true, ov: .55 }); b.door(m, -W * .2, { leaf: 'woodD', frame: 'woodD' }); b.windows(m, 1, [W * .25], 1.5, { shutter: 'red', lit: true, frame: 'woodD' }); b.chimney(W * .3, -D * .15, 3.4, 1.0, 'greyD', true); b.snowdrift(W * .4, D / 2 + .5, 2, 1.2); for (let i = 0; i < 6; i++) b.box('woodD', .9, .14, .14, -W / 2 - .5, .1 + i * .15, -D * .2 + (i % 2) * .1); } },
  B42: { name: 'Fur Trader House', F: [7, 5.5], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.2, wall: 'log', socle: 'greyD', cornice: null }); b.roof(m, 'steep', { mat: 'slate', wall: 'log', snow: true, pitch: 36 }); b.door(m, 0, { leaf: 'woodD', frame: 'woodD' }); b.windows(m, 1, [-W * .3, W * .3], 1.8, { shutter: 'red', lit: true, frame: 'woodD' }); for (let i = 0; i < 3; i++) b.box(['wood', 'plasterW', 'woodD'][i], .9, 1.1, .05, -W * .35 + i * .7, 1.6, D / 2 + .5); b.box('woodD', 2.4, .08, .08, -W * .35 + .7, 2.2, D / 2 + .5); b.lantern(W * .1, 2.6, D / 2 + .2); b.snowdrift(-W * .4, D / 2 + .5, 2, 1.2); } },
  B43: { name: 'Mountain Lodge', F: [10, 7], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.0, wall: 'greyD', socle: 'greyD', cornice: 'woodD' }); const up = { ...m, h: 5.6, sh: 0 }; b.box('log', W, 2.6, D, 0, 4.3, 0); b.roof(up, 'steep', { mat: 'woodD', wall: 'log', snow: true, pitch: 34, ov: .6 }); b.box('wood', W * .6, .14, 1.4, 0, 3.1, D / 2 + .7); for (let i = 0; i < 5; i++) b.box('woodD', .08, .8, .08, -W * .3 + i * W * .15, 3.5, D / 2 + 1.35); b.door(m, 0, { leaf: 'woodD', frame: 'woodD' }); b.windows(m, 1, [-W * .32, W * .32], 1.6, { shutter: null, lit: true, frame: 'woodD' }); b.windows(up, 1, [-W * .25, 0, W * .25], 4.4, { shutter: null, lit: true, frame: 'woodD', w: .5 }); b.chimney(W * .35, 0, 6.2, 1.3, 'greyD', true); } },
  B44: { name: 'Snow Chapel', F: [5, 7], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.4, wall: 'greyD', socle: 'greyD', cornice: 'ashlar' }); b.roof(m, 'steep', { mat: 'slate', wall: 'greyD', snow: true, pitch: 42 }); const t = { x: 0, z: -D / 2 + 1, w: 1.6, d: 1.6, h: 6.2, sh: 0 }; b.block({ ...t, wall: 'greyD', socle: null, cornice: 'ashlar', col: false }); b.roof(t, 'pyramid', { mat: 'slate', snow: true }); b.door(m, 0, { leaf: 'red', frame: 'ashlar', arch: true }); b.windows(m, 'x+', [-D * .2, D * .2], 2.0, { shutter: null, lit: true, arch: true, w: .35, h: .8 }); b.windows(m, 'x-', [-D * .2, D * .2], 2.0, { shutter: null, lit: true, arch: true, w: .35, h: .8 }); b.lantern(.9, 2.3, D / 2 + .2); } },
  B45: { name: 'Ice Storehouse', F: [6, 5], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 2.2, wall: 'greyD', socle: 'greyD', cornice: null }); b.roof(m, 'steep', { mat: 'woodD', wall: 'greyD', snow: true, pitch: 30 }); b.door(m, 0, { leaf: 'woodD', frame: 'greyD', w: 1.3 }); for (let i = 0; i < 5; i++) b.box('plasterB', .6, .45, .5, -W / 2 - .5, .23 + (i % 2) * .45, -D * .3 + Math.floor(i / 2) * .55); b.snowdrift(0, -D / 2 - .4, W, 1.4); } },
  B46: { name: 'Hot Spring Bathhouse', F: [10, 8], make: (b, W, D) => { const m = b.block({ w: W * .6, d: D * .7, x: -W * .2, z: -D * .15, h: 3.2, wall: 'log', socle: 'greyD', cornice: null }); b.roof(m, 'steep', { mat: 'woodD', wall: 'log', snow: true, pitch: 30 }); b.door(m, 0, { leaf: 'woodD', frame: 'woodD' }); b.windows(m, 1, [-W * .2], 1.7, { shutter: null, lit: true, frame: 'woodD' }); b.add('greyD', new THREE.CylinderGeometry(1.7, 1.9, .5, 12), xform(W * .3, .15, D * .15)); b.add('water', new THREE.CylinderGeometry(1.45, 1.45, .06, 12), xform(W * .3, .38, D * .15)); b.steam(W * .3, .8, D * .15, 5); b.chimney(-W * .35, -D * .3, 4.6, 1.2, 'greyD', true); b.cols.push({ type: 'circle', x: W * .3, z: D * .15, r: 1.9 }); } },
  B47: { name: 'Frost Guard Post', F: [5, 5], make: (b, W, D) => { const { m } = fort(b, W, D, { h: 3.4, wall: 'greyD', roof: 'steep', roofMat: 'slate', snow: true }); b.add('iron', new THREE.CylinderGeometry(.35, .25, .4, 8), xform(W * .4, 1.0, D / 2 + .5)); b.add('glow', new THREE.ConeGeometry(.3, .5, 6), xform(W * .4, 1.4, D / 2 + .5)); b.banner(-W * .35, D / 2, 1.2, 1.3, 'awnB'); b.snowdrift(-W * .3, -D / 2 - .4, 2.5, 1.2); void m; } },
  B48: { name: 'Pine Hall', F: [14, 8], make: (b, W, D) => { const m = b.block({ w: W, d: D, h: 3.6, wall: 'log', socle: 'greyD', cornice: null }); b.roof(m, 'steep', { mat: 'woodD', wall: 'log', snow: true, pitch: 38, ov: .7 }); for (const s of [-1, 1]) { b.box('woodD', .25, 1.4, .25, s * (W / 2 + .1), m.h + Math.tan(38 * Math.PI / 180) * D / 2 + .6, 0, 0, { rz: s * .4 }); } b.door(m, 0, { leaf: 'woodD', frame: 'woodD', w: 1.5, h: 2.4 }); b.windows(m, 1, [-W * .35, -W * .18, W * .18, W * .35], 1.9, { shutter: null, lit: true, frame: 'woodD', w: .5 }); b.chimney(W * .3, -D * .2, 6.5, 1.4, 'greyD', true); for (const s of [-1, 1]) b.banner(s * W * .1, D / 2, .8, 1.6, 'awnB'); } },
  B49: { name: 'Mountain Watchtower', F: [5, 5], make: (b, W, D) => { const r = Math.min(W, D) * .4; b.tower({ r, h: 9, wall: 'greyD', top: 'cone', mat: 'slate', snow: true }); b.door({ x: 0, z: 0, w: r * 2, d: r * 2, h: 9, sh: 0 }, 0, { leaf: 'woodD', frame: 'ashlar', arch: true }); b.lantern(r * .7, 7.4, r * .8); b.snowdrift(r, r, 2, 1.2); } },
  B50: { name: 'Snow Citadel Gate', F: [14, 7], make: (b, W, D) => { for (const s of [-1, 1]) b.tower({ x: s * (W / 2 - 2), r: 2, h: 9, wall: 'greyD', top: 'cone', mat: 'slate', snow: true }); const m = b.block({ w: W - 6, d: D * .8, h: 7, wall: 'greyD', socle: 'greyD', cornice: 'ashlar', col: false }); b.roof(m, 'crenel', { wall: 'greyD' }); b.box('snow', W - 6, .15, D * .8, 0, 7.5, 0); b.box('dark', 3.4, 4, D * .82, 0, 2, 0); b.add('ashlar', new THREE.TorusGeometry(1.8, .25, 4, 10, Math.PI), xform(0, 4, D * .41)); for (const s of [-1, 1]) b.cols.push({ type: 'box', x: s * ((W - 6) / 4 + 1), z: 0, hw: (W - 6) / 4 - 1, hd: D * .4, rot: 0 }); b.banner(-1.8, D * .42, 4.6, 1.6, 'awnB'); b.banner(1.8, D * .42, 4.6, 1.6, 'awnB'); b.doorAt = [0, 0, D / 2 + 1, 0]; } },
};
// a concept at footprint W x D (defaults: the concept's own): the kit asset
export function buildingAsset(id, o = {}) {
  const s = BUILDINGS[id], [W0, D0] = s.F, W = o.W ?? W0, D = o.D ?? D0, b = new Bld(o.seed ?? Number(id.slice(1)) * 97 + 13);
  if (!s.make) return makeVillageHouse({ seed: o.seed });
  s.make(b, W, D);
  return b.finish(id + '_' + s.name.toLowerCase().replace(/[^a-z]+/g, '_'), { footprint: [+W.toFixed(2), +D.toFixed(2)], sourceConcept: 'buildings #' + Number(id.slice(1)) + ' ' + s.name });
}
export const BUILDING_IDS = Object.keys(BUILDINGS);

// ------------------------------------------------------------------ in the world (flag on): the game's own lots, in place
// The world's farmhouses, huts, market stalls and quay warehouses keep their lot, position, turn, colliders, lights and
// anything that moves; only their static look becomes a concept fitted to their main collider (and their other colliders
// keep a yard thing each, dress above). Which concept: by the ground the lot stands on (snow, the coast) and the lot's seed.
// The pick travels as one extra argument on the lot ({ __wvu: id }) so the town's prototype cache keeps one per concept.
const FAMILY = {
  farmhouse: (q, s) => q.snow ? ['B42', 'B41', 'B43'][s % 3] : q.coast ? ['B21', 'B04', 'B21'][s % 3] : ['B04', 'B03', 'B02'][s % 3],
  hut: (q) => q.snow ? 'B41' : q.coast ? 'B21' : 'B05',
  marketStall: (q) => q.coast ? 'B26' : 'B09',
  warehouse: () => 'B22',
};
export const BUILDING_KINDS = Object.keys(FAMILY);
function placeAt(x, z) {
  const h = T.heightAt(x, z), sd = T.coastDist(x, z), b = T.biomeAt(x, z, h, 0, sd);
  return { snow: b === T.B.SNOW || h > 96, coast: sd < 40 && h < 12 };
}
// a prop (props.js contract: root, colliders) wearing concept `id`: its static meshes go, the concept comes in their place
export function refitProp(p, id, seed = 1) {
  const boxes = p.colliders.filter((c) => c.type === 'box'); if (!boxes.length) return p;
  const main = boxes.reduce((a, c) => (c.hw * c.hd > a.hw * a.hd ? c : a));
  const W = Math.max(2.4, main.hw * 2 - .2), D = Math.max(1.6, main.hd * 2 - .2), s = BUILDINGS[id];
  const a = s.make ? (() => { const b = new Bld(seed * 131 + Number(id.slice(1))); b.v = seed; s.make(b, W, D); return b.finish(id, { footprint: [W, D] }); })() : makeVillageHouse({ seed });
  if (!s.make) { const bb = new THREE.Box3().setFromObject(a.root), sz = bb.getSize(new THREE.Vector3()); a.root.scale.set((W + .2) / sz.x, 1, (D + .2) / sz.z); }
  const dressing = new Bld(seed * 7 + 3), snowy = id >= 'B41';
  for (const c of p.colliders) if (c !== main) dressing.dress(c, snowy);
  const gone = [];
  p.root.traverse((o) => { if (o.isMesh && !o.userData.dynamic && !inDynamic(o, p.root)) gone.push(o); });
  for (const o of gone) { o.removeFromParent(); if (!o.userData.shared) o.geometry?.dispose?.(); }
  a.root.position.set(main.x, 0, main.z); a.root.rotation.y = -(main.rot || 0); p.root.add(a.root);
  if (dressing.S.by.size) { const d = dressing.finish(id + '_yard'); if (d.meta.tris) p.root.add(d.root); }
  p.root.userData.wvu = id; p.wvu = id;
  return p;
}
function inDynamic(o, top) { for (let n = o.parent; n && n !== top; n = n.parent) if (n.userData.dynamic) return true; return false; }
let BSTATE = null;
export function installBuildings(g, stores) {
  if (BSTATE) return BSTATE;
  const st = { wrapped: [], tagged: 0, byId: {}, built: 0 };
  for (const type of BUILDING_KINDS) {
    const store = stores.find((S) => S[type]); if (!store) continue;
    const orig = store[type];
    const f = (...args) => {
      let id = null; const last = args[args.length - 1];
      if (last && typeof last === 'object' && last.__wvu) { id = last.__wvu; args = args.slice(0, -1); }
      const p = orig(...args);
      try { refitProp(p, id || FAMILY[type]({}, Math.abs(args[0] | 0) || 1), Math.abs(args[0] | 0) + 1); st.built++; } catch (e) { console.warn('wvu: building', type, e); } // (refit seed: the lot's own seed or kind, 1 up)
      return p;
    };
    f.wvuOrig = orig; store[type] = f; st.wrapped.push(type);
  }
  for (const F of g.world?.features || []) for (const lot of F.lots || []) {
    if (!FAMILY[lot.type] || lot.built) continue;
    const args = lot.args || [], last = args[args.length - 1]; if (last && last.__wvu) continue;
    const id = FAMILY[lot.type](placeAt(lot.x, lot.z), Math.abs(args[0] | 0) || 1);
    lot.args = [...args, { __wvu: id }]; st.tagged++; st.byId[id] = (st.byId[id] || 0) + 1;
  }
  return (BSTATE = st);
}
