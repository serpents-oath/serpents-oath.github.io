// BETA ONLINE: PARTY QUESTS, the second look pass (pq163, Roy 14.11: "our whole game should shout to people 'take a SCREENSHOT'
// ... improve the whole look, sharpen details ... the whole area of the entrance to the PQ also looks awful"). Over pq159's
// dressing (pqlook.js), per room: a path to follow (its own painted ribbon of earth / flags / grating / star-stone, kerbs at its
// sides, pools of light on it), one landmark the camera sees beyond the far wall (an oak, a fallen Pan, a waterfall, a forge
// face, a broken colossus, a loom...), the walls layered (base, mid detail, top silhouette), the room's edges darkened toward
// the fog, the land beyond the walls filled (no pale void), a few cheap moving things (falling leaves, embers, god rays,
// scrolling water), and in the boss's arena a shaped ring with a backdrop and a light that rides on the boss and turns with
// its phase (read from the realm's onPhase, nothing of the fight changed).
// Nothing here is walked on or collides: every solid part stands outside the walkable floor (realm.onFloor) or lies flat on it,
// every flat part sits under the telegraphs (renderOrder 3 < 5). Draws: the solid parts go into pqlook's baked group (one draw
// per material class), the glows into its one additive sheet; of its own this adds one path mesh, one dark sheet, one shaft
// sheet, one points cloud and one ground skirt (+1 scrolling water where a room has a fall). No allocation per frame.
import * as THREE from '../../three.module.min.js';
import { box, tcyl, cone, ball, mat } from '../../models.js';
import { onFloor } from './realm.js';
import { VMesh, art3Room, art3Realm, hotPipe, groveFar, courtFar, pavePlaza, seatGate, plantTrees, SPRING } from './pqart3.js';

const TAU = Math.PI * 2;
const C = (c) => new THREE.Color(c);
const mix = (a, b, k) => C(a).lerp(C(b), k).getStyle();
const dark = (a, k) => C(a).multiplyScalar(k).getStyle();
// the floor's height where a flat piece lies (the rooms' relief: reliefmesh.js sets realm.ground; the lobby: the land's)
let GY = () => 0;

// ------------------------------------------------------------------ painted strips (the path, the water)
function canvasTex(w, h, paint) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); paint(x, w, h);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a path tile: W px across (the path's width), H px along (TL metres), ragged edges in alpha (alphaTest cuts them crisp)
function pathTex(kind, R0) {
  const W = 48, H = 96, r = () => R0(), ri = (n) => (R0() * n) | 0;
  return canvasTex(W, H, (x) => {
    const px = (c, X, Y, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
    const tone = (c, a, b) => C(c).multiplyScalar(a + r() * (b - a)).getStyle();
    const P = PATHS[kind]; x.clearRect(0, 0, W, H);
    // the body, its edge eaten away a little row by row
    for (let y = 0; y < H; y++) { const e0 = 2 + ri(4) + Math.round(Math.sin(y / 7) * 1.5), e1 = W - 2 - ri(4) + Math.round(Math.sin(y / 9 + 2) * 1.5); px(P.base, e0, y, e1 - e0, 1); px(P.edge, e0, y, 2, 1); px(P.edge, e1 - 2, y, 2, 1); }
    for (let i = 0; i < 380; i++) { const X = 6 + ri(W - 12), Y = ri(H); px(tone(P.base, .8, 1.18), X, Y, 1 + ri(2), 1); }
    // (pqlook165, Roy: "what are all these squares?": no laid flags or stepping stones any more; the way is worn earth, soft
    // patches of a lighter and a darker tone where feet wore it, a few pebbles)
    for (let i = 0; i < 14; i++) { const cx = 8 + ri(W - 16), cy = ri(H), rr = 3 + ri(5), c = tone(i % 3 ? P.base : P.stone, i % 3 ? .78 : .55, i % 3 ? 1.2 : .75); for (let k = 0; k < rr * rr * 2; k++) { const a = r() * TAU, d = Math.sqrt(r()) * rr, X = Math.round(cx + Math.sin(a) * d), Y = Math.round(cy + Math.cos(a) * d * 1.4); if (X > 5 && X < W - 6) px(c, X, (Y + H) % H); } }
    for (let i = 0; i < 26; i++) px(tone(P.stone, .7, 1.1), 7 + ri(W - 14), ri(H), 1, 1);
    if (P.flags) { // laid stones in rows (flags), each its own tone, dark joints
      const fw = P.flags[0], fh = P.flags[1];
      for (let j = 0; j < H / fh; j++) for (let X = 4 + (j % 2) * (fw >> 1) - fw; X < W - 4; X += fw) {
        const x0 = Math.max(5, X + 1), x1 = Math.min(W - 5, X + fw - 1); if (x1 - x0 < 3) continue;
        px(tone(P.stone, .82, 1.12), x0, j * fh + 1, x1 - x0, fh - 2);
        for (let k = 0; k < 6; k++) px(tone(P.stone, .7, 1.25), x0 + ri(x1 - x0), j * fh + 1 + ri(fh - 2));
        px('rgba(255,255,255,.12)', x0, j * fh + 1, x1 - x0, 1);
      }
    }
    if (P.steps) for (let j = 0; j < 3; j++) { const cy = 10 + j * 32 + ri(8), cx = 12 + ri(W - 30), w = 12 + ri(8), h = 8 + ri(5); px(dark(P.stone, .6), cx - 1, cy - 1, w + 2, h + 2); px(P.stone, cx, cy, w, h); for (let k = 0; k < 14; k++) px(tone(P.stone, .75, 1.2), cx + ri(w), cy + ri(h)); px('rgba(255,255,255,.18)', cx, cy, w, 1); px(P.moss || P.edge, cx + ri(w - 3), cy + h - 2, 3, 2); }
    if (P.inlay) for (let y = 0; y < H; y++) { const X = (W >> 1) + Math.round(Math.sin(y / 6) * 6); px(y % 8 ? P.inlay : '#fff2c0', X, y, 1, 1); px(P.inlay, W - X, y, 1, 1); }
    if (P.seam) for (let i = 0; i < 3; i++) { let X = 10 + ri(W - 20); for (let y = ri(H); y < H; y++) { px(y % 5 ? P.seam : '#ffd060', X, y); if (r() < .3) X += r() < .5 ? -1 : 1; if (r() < .05) break; } }
    for (let i = 0; i < 40; i++) px(tone(P.edge, .8, 1.3), 3 + ri(W - 6), ri(H), 1, 1); // (grit)
  });
}
// the path's look per quest (base colour, its rim, stones laid in it)
const PATHS = {
  grove: { base: '#86704a', edge: '#5a7a34', stone: '#cfc6a6', moss: '#6a9a3a', w: 2.8 },
  forge: { base: '#55504e', edge: '#8a5a2a', stone: '#8e8680', seam: '#ff8a20', w: 3.2 }, // (pqlook165: lighter: it read as a black strip)
  court: { base: '#7a8a86', edge: '#3a6a5a', stone: '#c8d4d0', w: 3.2 },
  maze: { base: '#7a6252', edge: '#4a3228', stone: '#c8b098', w: 3 },
  loom: { base: '#3a2e58', edge: '#6a5a8a', stone: '#5a4a7a', inlay: '#d8b060', w: 3.2 },
};
const TL = 6; // metres one path tile spans along

// one mesh of ribbons and discs, every vertex on the floor with UVs in the tile's frame
class Ribbon {
  constructor() { this.p = []; this.u = []; }
  tri(a, b, c) { for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.u.push(v[3], v[4]); } }
  // a strip through points [[x, z], ...] of width w
  strip(pts, w, y = .03) {
    let L = 0, prev = null;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = dz / l * w / 2, nz = -dx / l * w / 2;
      if (i) L += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const cur = [[x - nx, y + GY(x - nx, z - nz), z - nz, 0, L / TL], [x + nx, y + GY(x + nx, z + nz), z + nz, 1, L / TL]];
      if (prev) { this.tri(prev[0], cur[0], cur[1]); this.tri(prev[0], cur[1], prev[1]); }
      prev = cur;
    }
  }
  // a round paved floor of radius r (planar UVs; the tile's sides are its rim, so a disc is paved with the middle of it)
  disc(cx, cz, r, y = .035, n = 28) {
    const s = 1 / (r * 2.4);
    const V = (a, rr) => { const x = cx + Math.sin(a) * rr, z = cz + Math.cos(a) * rr; return [x, y + GY(x, z), z, .5 + (x - cx) * s, (z - cz) / TL]; };
    for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; this.tri([cx, y + GY(cx, cz), cz, .5, 0], V(a0, r), V(a1, r)); }
  }
  // a ring band from r0 to r1 (the tile across the band, along the rim)
  ring(cx, cz, r0, r1, y = .035, n = 48) {
    const per = TAU * (r0 + r1) / 2 / TL;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, v0 = i / n * per, v1 = (i + 1) / n * per;
      const P = (a, rr, u, v) => { const x = cx + Math.sin(a) * rr, z = cz + Math.cos(a) * rr; return [x, y + GY(x, z), z, u, v]; };
      this.tri(P(a0, r0, 0, v0), P(a0, r1, 1, v0), P(a1, r1, 1, v1)); this.tri(P(a0, r0, 0, v0), P(a1, r1, 1, v1), P(a1, r0, 0, v1));
    }
  }
  mesh(own, tex) {
    if (!this.p.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    own.push(geo, mat, tex); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 1; m.userData.dgFloor = 1; return m;
  }
}

// pq172 (Roy 14.11: the area seen behind the door "looks unimpressive ... no flat squares, invest in trees, in the things to
// click, in the water"): the grove's way in. Pan's spring in its west half (pqart3.js draws the water: one mesh) with a rim of
// mossy stones, reeds, lily pads and a willow leaning over it; flowering oaks and cypresses crowding both sides beyond the
// walls (the instanced trees: no new draw but the willow's kind); meadow flowers in clumps off the path; Thyra's note and the spring's offerings are lit things to read (content.js gr_arch, pq.js).
// All static: baked with the room (no draw of its own), nothing per frame.
function archDress(K, stone, stone2, L3) {
  const { Rm, G, glow, rnd, R0, plant, GY } = K, sx = Rm.cx + SPRING.x, sz = Rm.cz + SPRING.dz, r = SPRING.r;
  // the spring's rim: worn stones half sunk in moss, the gaps filled with moss cushions
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + rnd(-.1, .1), rr = r + rnd(.1, .3), x = sx + Math.sin(a) * rr, z = sz + Math.cos(a) * rr;
    const b = ball(G, rnd(.22, .38), i % 3 ? stone : stone2, x, GY(x, z) + .05, z, 0); b.scale.set(1.2, .55, 1); if (i % 2) ball(G, .2, K.TH.moss, x + rnd(-.15, .15), GY(x, z) + .15, z + rnd(-.15, .15), 0).scale.y = .5; }
  // reeds and cattails at its back (west), lily pads with a flower or two on the water
  for (let i = 0; i < 9; i++) { const a = Math.PI * (1.25 + i / 8 * .55), x = sx + Math.sin(a) * (r + .1), z = sz + Math.cos(a) * (r + .1);
    for (let j = 0; j < 3; j++) { const h = rnd(.7, 1.4), c = cone(G, .04, h, j % 2 ? '#6a9a3a' : '#4e7e2e', x + rnd(-.15, .15), GY(x, z) + h / 2, z + rnd(-.15, .15), 3); c.rotation.z = rnd(-.2, .2); }
    if (i % 3 === 1) tcyl(G, .05, .05, .22, '#6a4424', x, GY(x, z) + 1.25, z, 4); }
  for (let i = 0; i < 6; i++) { const a = i * 2.1 + .3, rr = rnd(.3, r - .35), x = sx + Math.sin(a) * rr, z = sz + Math.cos(a) * rr;
    tcyl(G, rnd(.2, .3), rnd(.2, .3), .03, i % 2 ? '#4e8a36' : '#3e7a2e', x, GY(sx, sz) + .12, z, 7);
    if (i % 2 === 0) { ball(G, .09, '#ffd8f0', x + .05, GY(sx, sz) + .19, z, 1); glow.gem(x + .05, GY(sx, sz) + .23, z, .05, '#fff0f8', .6); } }
  pool(glow, sx, sz, r * 1.8, '#a8f0e8', .16); K.key(sx, 2.2, sz + .5, '#b8f0ff', 8, 1.2);
  // a thin fall out of the mossy west bank feeding it (the realm's waterfall sheet, turned to spill east), wet stones at its lip
  const fx = Rm.x0 - .15; K.fall(fx, sz, 1, 2.4, sz - .5, Math.PI / 2);
  for (let i = 0; i < 4; i++) ball(G, rnd(.3, .45), i % 2 ? '#6a7a5a' : K.TH.moss, fx - .2, 2.3 + rnd(-.1, .2), sz + (i - 1.5) * .45, 0).scale.y = .6;
  // trees crowding the hall: a willow leaning over the spring, flowering oaks and dark cypresses beyond the walls
  plant.push({ k: 'willow', x: Rm.x0 - 1.6, z: sz - .6, s: 1.05, ry: 1.2, c: 1.05 });
  plant.push({ k: 'oak', x: Rm.x1 + 2.2, z: Rm.cz + 2.5, s: 1.1, ry: 2.4, c: 1 }, { k: 'cypress', x: Rm.x1 + 1.4, z: Rm.z0 - 1.4, s: 1.05, sy: 1.3, ry: .4, c: .9 });
  plant.push({ k: 'cypress', x: Rm.x0 - 1.3, z: Rm.z0 - 1.2, s: 1, sy: 1.25, ry: 2, c: .9 }, { k: 'holmoak', x: Rm.x1 + 2.4, z: Rm.z1 + 2.8, s: 1.05, ry: 1, c: 1 });
  // meadow flowers in clumps off the path (anemones, poppies, crocus), a few glowing in the shade
  const FL = ['#f0f0ff', '#ff6a5a', '#c8a0ff', '#ffe070', '#ff9ad0'];
  for (let i = 0; i < 14; i++) { const x = rnd(Rm.x0 + 1, Rm.x1 - 1), z = rnd(Rm.z1 + 1.5, Rm.z0 - 1.5); if (Math.abs(x - Rm.cx) < 1.9 || Math.hypot(x - sx, z - sz) < r + .8) continue;
    const c = FL[i % FL.length];
    for (let j = 0; j < 5; j++) { const fx = x + rnd(-.5, .5), fz = z + rnd(-.5, .5), h = rnd(.18, .38); tcyl(G, .018, .018, h, '#4e7e2e', fx, GY(fx, fz) + h / 2, fz, 3); ball(G, .07, c, fx, GY(fx, fz) + h + .03, fz, 1).scale.y = .6; }
    for (let j = 0; j < 3; j++) cone(G, .06, rnd(.25, .4), L3[j], x + rnd(-.4, .4), GY(x, z) + .14, z + rnd(-.4, .4), 3).rotation.z = rnd(-.4, .4);
    if (i % 4 === 0) glow.gem(x, GY(x, z) + .35, z, .05, c, .55); }
}

// the soft sheets: pools of light (additive, pqlook's glow sheet) and the dark round the rooms' edges (a normal-blended sheet)
function pool(S, x, z, r, col, al, y = .06, n = 20) {
  const V = THREE.Vector3;
  const P = (px, pz) => new V(px, y + GY(px, pz), pz);
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; S.quad(P(x, z), P(x + Math.sin(a0) * r, z + Math.cos(a0) * r), P(x + Math.sin(a1) * r, z + Math.cos(a1) * r), P(x, z), col, [al, 0, 0, al]); }
}
// a dark band from a wall line inward (x0,z0)-(x1,z1), the inside to the left of travel by `side` sign, `w` metres wide
function shade(S, x0, z0, x1, z1, w, col, al, y = .045) {
  const V = THREE.Vector3, a = Math.atan2(x1 - x0, z1 - z0), nx = Math.cos(a) * w, nz = -Math.sin(a) * w, P = (px, pz) => new V(px, y + GY(px, pz), pz);
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5));
  // (pqlook165: the band fades out toward its two ends, so no band ends in a hard dark edge: Roy saw squares)
  const L = Math.hypot(x1 - x0, z1 - z0), fe = (k) => Math.max(0, Math.min(1, k * L / 3, (1 - k) * L / 3));
  for (let i = 0; i < n; i++) { const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n; S.quad(P(ax, az), P(bx, bz), P(bx + nx, bz + nz), P(ax + nx, az + nz), col, [al * fe(i / n), al * fe((i + 1) / n), 0, 0]); }
}
function shadeRing(S, cx, cz, r, w, col, al, y = .045, n = 48) {
  const V = THREE.Vector3;
  const P = (a, rr) => { const px = cx + Math.sin(a) * rr, pz = cz + Math.cos(a) * rr; return new V(px, y + GY(px, pz), pz); };
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; S.quad(P(a0, r), P(a1, r), P(a1, r - w), P(a0, r - w), col, [al, al, 0, 0]); }
}

// ------------------------------------------------------------------ shared figures
// a statue on a plinth: the god of the place (Pan with his pipes and horns, a smith, a triton, a horned king, a veiled Fate),
// s: its height scale (1 = about 4.5 m over its plinth), facing +z (the camera)
function statue(G, x, z, s, kind, stone, stone2, glow) {
  box(G, 2.6 * s, .5 * s, 2.2 * s, stone2, x, .25 * s, z); box(G, 2.1 * s, 1.2 * s, 1.8 * s, stone, x, 1.1 * s, z); box(G, 2.4 * s, .3 * s, 2 * s, stone2, x, 1.85 * s, z);
  const y0 = 2 * s;
  if (kind === 'pan') { // goat legs, a man's chest, a bearded head with horns, the pipes at his mouth
    for (const sx of [-1, 1]) { tcyl(G, .2 * s, .28 * s, 1.1 * s, stone, x + sx * .32 * s, y0 + .55 * s, z + .1 * s, 6).rotation.x = .35; tcyl(G, .14 * s, .2 * s, .9 * s, stone, x + sx * .32 * s, y0 + .45 * s, z + .35 * s, 6).rotation.x = -.5; box(G, .24 * s, .16 * s, .3 * s, stone2, x + sx * .32 * s, y0 + .08 * s, z + .5 * s); }
    tcyl(G, .55 * s, .42 * s, 1.4 * s, stone, x, y0 + 1.75 * s, z, 7); ball(G, .52 * s, stone, x, y0 + 1.2 * s, z, 0).scale.set(1, .6, .8);
    ball(G, .38 * s, stone, x, y0 + 2.75 * s, z, 1); cone(G, .26 * s, .6 * s, stone2, x, y0 + 2.4 * s, z + .2 * s, 5).rotation.x = Math.PI; // (the beard)
    for (const sx of [-1, 1]) { const h = cone(G, .1 * s, .8 * s, stone2, x + sx * .3 * s, y0 + 3.2 * s, z - .05 * s, 4); h.rotation.set(-.3, 0, -sx * .6); tcyl(G, .12 * s, .14 * s, 1.2 * s, stone, x + sx * .62 * s, y0 + 1.95 * s, z + .25 * s, 5).rotation.set(.9, 0, sx * .5); }
    for (let i = 0; i < 6; i++) tcyl(G, .05 * s, .05 * s, (.7 - i * .07) * s, '#c8a860', x - .25 * s + i * .1 * s, y0 + 2.35 * s - (i * .035) * s, z + .5 * s, 4);
    if (glow) { glow.gem(x, y0 + 2.8 * s, z + .4 * s, .06 * s, '#e8ffb0', .9); }
  } else if (kind === 'smith') { // a squat bearded smith, his hammer raised on his shoulder
    box(G, 1.5 * s, 1.5 * s, 1 * s, stone, x, y0 + .9 * s, z); box(G, 1.1 * s, .9 * s, .9 * s, stone, x, y0 + 2 * s, z); ball(G, .45 * s, stone, x, y0 + 2.8 * s, z, 0); cone(G, .3 * s, .7 * s, stone2, x, y0 + 2.35 * s, z + .3 * s, 5).rotation.x = Math.PI;
    tcyl(G, .08 * s, .08 * s, 2 * s, stone2, x + .8 * s, y0 + 2.6 * s, z, 5).rotation.z = .5; box(G, .7 * s, .4 * s, .4 * s, stone2, x + 1.3 * s, y0 + 3.4 * s, z);
  } else if (kind === 'triton') { // a fish-tailed herald with a conch and a trident
    tcyl(G, .3 * s, .55 * s, 1.6 * s, stone, x, y0 + .8 * s, z, 7); cone(G, .5 * s, .6 * s, stone2, x + .4 * s, y0 + .2 * s, z + .4 * s, 4).rotation.z = 1.2;
    tcyl(G, .5 * s, .4 * s, 1.2 * s, stone, x, y0 + 2.1 * s, z, 7); ball(G, .38 * s, stone, x, y0 + 3 * s, z, 1);
    tcyl(G, .06 * s, .06 * s, 4 * s, stone2, x - .7 * s, y0 + 2 * s, z + .2 * s, 5); for (const dx of [-.25, 0, .25]) cone(G, .07 * s, .45 * s, stone2, x - .7 * s + dx * s, y0 + 4.2 * s, z + .2 * s, 4);
    cone(G, .2 * s, .7 * s, stone2, x + .55 * s, y0 + 3 * s, z + .2 * s, 5).rotation.z = -1.1;
  } else if (kind === 'bull') { // a horned king on a throne-block, arms crossed
    box(G, 1.4 * s, 1.6 * s, 1 * s, stone, x, y0 + .8 * s, z); box(G, 1.2 * s, 1 * s, .9 * s, stone, x, y0 + 2.1 * s, z); box(G, .7 * s, .6 * s, .7 * s, stone, x, y0 + 2.9 * s, z + .1 * s); box(G, .4 * s, .3 * s, .3 * s, stone2, x, y0 + 2.75 * s, z + .5 * s);
    for (const sx of [-1, 1]) { const h = cone(G, .13 * s, 1.1 * s, '#e8d8b8', x + sx * .6 * s, y0 + 3.4 * s, z, 5); h.rotation.z = -sx * 1; }
  } else { // a veiled Fate holding a spindle high
    cone(G, .9 * s, 2.6 * s, stone, x, y0 + 1.3 * s, z, 7); ball(G, .4 * s, stone2, x, y0 + 2.8 * s, z, 1); cone(G, .55 * s, .9 * s, stone2, x, y0 + 3 * s, z, 7);
    tcyl(G, .07 * s, .07 * s, 1.6 * s, stone2, x + .6 * s, y0 + 2.9 * s, z + .2 * s, 5).rotation.z = -.3; tcyl(G, .18 * s, .18 * s, .5 * s, '#d8b060', x + .8 * s, y0 + 3.7 * s, z + .2 * s, 8);
    if (glow) glow.gem(x + .8 * s, y0 + 3.7 * s, z + .4 * s, .2 * s, '#fff2c0', .9);
  }
}
// a round tree crown of many leaf clusters, lit from above-left (light tops, dark undersides): a big landmark tree
function bigTree(G, x, z, s, bark, leaves, glow, R0) {
  const rnd = (a, b) => a + R0() * (b - a);
  tcyl(G, .9 * s, 1.5 * s, 8 * s, bark, x, 4 * s, z, 8);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R0() * .4; const r = tcyl(G, .25 * s, .7 * s, 3 * s, dark(bark, .85), x + Math.sin(a) * 1.4 * s, .5 * s, z + Math.cos(a) * 1.4 * s, 5); r.rotation.set(Math.cos(a) * 1.15, 0, -Math.sin(a) * 1.15); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .5; const b = tcyl(G, .2 * s, .5 * s, 4.5 * s, bark, x + Math.sin(a) * 1.6 * s, 8.4 * s, z + Math.cos(a) * 1.6 * s, 5); b.rotation.set(Math.cos(a) * .85, 0, -Math.sin(a) * .85); }
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = Math.sqrt((i + 1) / n) * 4.6 * s, y = (9.5 + (1 - d / (4.6 * s)) * 2.4 + rnd(-.5, .5)) * s;
    const lite = y > 10.6 * s ? 2 : d > 3.2 * s ? 0 : 1; // (top: sunlit, rim: shade)
    ball(G, rnd(1.4, 2.1) * s, leaves[lite], x + Math.sin(a) * d, y, z + Math.cos(a) * d * .85, 1);
  }
  if (glow) for (let i = 0; i < 6; i++) { const a = R0() * TAU, d = rnd(1.5, 4) * s; glow.gem(x + Math.sin(a) * d, rnd(8.5, 11) * s, z + Math.cos(a) * d, .12 * s, '#fff6c0', .7); }
}

// ------------------------------------------------------------------ the rooms' paths (pure: the points a room's path runs through)
export function pathOf(Rm, last, w = 2.8) {
  if (Rm.shape === 'c') { const pts = []; for (let k = 0; k <= 6; k++) pts.push([Rm.cx, Rm.z0 + .6 - k / 6 * (Rm.r - 3.2)]); return pts; }
  const n = Math.max(12, Math.round(Rm.len / .8)), A = Math.min(Rm.w * .2, 3.4) * (Rm.i % 2 ? 1 : -1), end = last ? Rm.z0 - Rm.len * .62 : Rm.z1 - .6, pts = [];
  for (let k = 0; k <= n; k++) { const t = k / n, z = Rm.z0 + .6 + (end - Rm.z0 - .6) * t; pts.push([Rm.cx + A * Math.sin(t * Math.PI) * (Rm.w > 14 ? 1 : .3), z]); }
  return pts;
}

// ------------------------------------------------------------------ the quests
// each: mood (per room id / kind: the light), pal (the far forest / land), build(ctx) for its rooms
const ART = {};

ART.rootbound = {
  path: 'grove', skirt: '#2a3e20', far: ['#1f3a1c', '#2a4a22'], vign: '#0e1e10', vignK: .55,
  leaves: { n: 150, colors: ['#9ac048', '#d8c050', '#c87a30', '#6a9a3a', '#e8e070'], size: .2, fall: .55, sway: .9, y: 9 },
  rays: '#fff0b0', rayLight: [-.5, .35], dapple: '#fff0a0',
  // golden light from the upper left, cool blue-green shade in the fog: warm play area, cold edges
  mood: {
    // (pqlook165: the glade lighter: more sun and sky, a green-gold haze in place of the dark teal fog)
    entry: { sun: '#ffe0a0', sunI: 2.2, sky: '#c8e8c8', ground: '#4a6a30', hemiI: 1.5, fog: '#5a7a58', near: 22, far: 74, lamps: true },
    quest: { sun: '#fff0b8', sunI: 2.3, sky: '#c8ecc8', ground: '#4e7030', hemiI: 1.55, fog: '#62845a', near: 22, far: 76, lamps: true },
    gr_stream: { sun: '#fff8e0', sunI: 2.05, sky: '#b8e4ec', ground: '#3e6048', hemiI: 1.5, fog: '#4a7a78', near: 20, far: 72, lamps: true },
    gr_stones: { sun: '#ffdc90', sunI: 2.15, sky: '#d0e0b8', ground: '#56683a', hemiI: 1.4, fog: '#6a7a52', near: 22, far: 76, lamps: true },
    gate: { sun: '#c8b0ff', sunI: .8, sky: '#7a78b8', ground: '#22243a', hemiI: .95, fog: '#1c1a3a', near: 12, far: 50, lamps: true },
    arena: { sun: '#ffd890', sunI: 2.05, sky: '#a8d0b0', ground: '#3e5a30', hemiI: 1.35, fog: '#2e5040', near: 20, far: 70, lamps: true },
    reward: { sun: '#fff0b0', sunI: 2.1, sky: '#d8ecc8', ground: '#56683a', hemiI: 1.45, fog: '#5a7a58', near: 22, far: 76, lamps: true },
  },
  // the boss's light per phase: [colour of the light on him, of the heart, fog tint, its strength]
  phases: [['#ffe8a0', '#c8f070', '#16302a', 0], ['#ffb050', '#e0d050', '#3a2a10', .35], ['#ff6a40', '#ff7a3a', '#3a1010', .5], ['#d060ff', '#c060ff', '#24103a', .55]],
  build(K) {
    const { Rm, TH, G, glow, rnd, R0, isA, last } = K;
    const stone = TH.stone, stone2 = '#a8a088', L3 = ['#2e5a26', '#4a7e32', '#7aaa44'];
    // the wall's top silhouette: on the far sides, a second rank of trunks with hanging ivy, ferns at the bank's foot
    for (const e of K.edges(isA ? 5 : 4.4)) {
      const far = e.side === 'n' || e.side === 'w', bx = e.x - e.nx * (far ? 1.6 : 1.4), bz = e.z - e.nz * (far ? 1.6 : 1.4);
      if (far && R0() < .6) { for (let j = 0; j < 3; j++) { const v = tcyl(G, .04, .04, rnd(1, 2.6), j % 2 ? '#4a8a34' : '#3a6a2a', bx + rnd(-.8, .8), rnd(2, 3.2), bz + rnd(-.3, .3), 3); v.rotation.z = rnd(-.15, .15); } }
      if (R0() < .5) for (let j = 0; j < 4; j++) { const a = j / 4 * TAU + R0(); const f = cone(G, .1, rnd(.8, 1.3), L3[j % 3], e.x + e.nx * .2 + Math.sin(a) * .3, .4, e.z + e.nz * .2 + Math.cos(a) * .3, 3); f.rotation.set(Math.cos(a) * 1, a, -Math.sin(a) * 1); }
    }
    const nZ = isA ? Rm.z1 : Rm.z1, cx = Rm.cx;
    // the landmark of each room, beyond its far wall (or in its corner, off the floor), and its light
    if (Rm.id === 'gr_arch') { // two herms of Pan either side of the way on, a golden pool at the doorway
      for (const sx of [-1, 1]) statue(G, sx * 4.4, nZ - 1.6, .62, 'pan', stone, stone2, glow);
      pool(glow, 0, nZ + 1.5, 3.2, '#ffe080', .22); K.key(0, 3, nZ + 1, '#ffe0a0', 12, 1.8);
      archDress(K, stone, stone2, L3);
    }
    if (Rm.id === 'gr_glade') { // a great flowering oak over the north-west corner, a sun pool in the middle, meadow flowers
      K.plant.push({ k: 'grandoak', x: Rm.x0 - 6, z: nZ - 2.5, s: 1.25, ry: .6, c: 1.05 }); // (pqlook165: the game's grand oak, not a ball crown)
      // (pqlook165: the ball crown's blossoms went with it)
      pool(glow, Rm.cx + 2, Rm.cz - 2, 5.5, '#fff0b0', .16); K.key(Rm.cx + 2, 5, Rm.cz - 2, '#fff0c0', 16, 1.6);
      K.rays(Rm.cx + 2, Rm.cz - 2, 4, 3);
    }
    if (Rm.id === 'gr_stones') { // the fallen colossus of Pan: his head and a horn lying beyond the stone arc, a glowing spiral menhir
      const hx = Rm.x1 - 4, hz = nZ - 3.2;
      ball(G, 2.6, stone, hx, 1.6, hz, 1).scale.set(1, .95, 1.05); cone(G, 1.7, 2.2, stone2, hx - .4, .9, hz + 2.2, 6).rotation.x = Math.PI * .85;
      const h = cone(G, .7, 4.5, stone2, hx + 2, 2.6, hz - .5, 5); h.rotation.set(-.4, 0, -1.1); box(G, 2, .4, 1.6, TH.moss, hx - .4, 4.1, hz - .3);
      for (let i = 0; i < 5; i++) ball(G, rnd(.4, .7), TH.moss, hx + rnd(-2, 2), rnd(.3, 3.6), hz + rnd(-1.5, 1.5), 0);
      const mx = Rm.x0 - 2.2, mz = nZ - 1.5; box(G, 1.4, 6, 1.1, stone, mx, 3, mz).rotation.y = .2; box(G, 1.5, .4, 1.2, TH.moss, mx, 6.1, mz).rotation.y = .2;
      for (let j = 0; j < 7; j++) { const a = j * .9, rr = .1 + j * .06; glow.gem(mx + Math.sin(a) * rr, 3.5 + Math.cos(a) * rr, mz + .58, .08, '#d8ff90', .8); }
      pool(glow, Rm.cx, nZ + 3, 4, '#ffd890', .2); K.key(hx, 4, hz + 3, '#ffd080', 14, 1.6); K.key(mx + 1, 3, mz + 1.5, '#c8f070', 8, 1.2);
      K.rays(Rm.cx - 3, Rm.cz, 3, 3);
    }
    if (Rm.id === 'gr_stream') { // a waterfall down a mossy cliff beyond the north wall, feeding the stream
      const fx = Rm.x0 + 4, fz = nZ - 2.4;
      for (let i = 0; i < 9; i++) { const sx = (i % 3 - 1) * 2.4, sy = Math.floor(i / 3); box(G, rnd(2.2, 3), rnd(2.2, 3), 2.4, [TH.rock, '#6a6a58', '#7a7a62'][i % 3], fx + sx + (sx === 0 ? 0 : sx * .4), 1.2 + sy * 2.2, fz - 1.2 - sy * .5).rotation.y = rnd(-.2, .2); }
      for (let i = 0; i < 6; i++) ball(G, rnd(.6, 1), TH.moss, fx + rnd(-3.5, 3.5), rnd(1.5, 6.8), fz - rnd(0, 1), 0);
      K.fall(fx, fz - .2, 1.8, 6.4, nZ + .2);
      pool(glow, fx, nZ + 1.5, 3.5, '#a8f0ff', .2); K.key(fx, 3, nZ + 1, '#c8f0ff', 12, 1.6);
      K.plant.push({ k: 'holmoak', x: Rm.x1 + 4, z: nZ - 1, s: 1.2, ry: 2.1, c: 1 });
    }
    if (Rm.id === 'gr_ring') { // the fairy ring at dusk: giant glowing mushrooms beyond the walls
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - .5) * 2.8, x = Rm.cx + Math.sin(a) * (Rm.w / 2 + 2.5), z = Rm.cz - Math.cos(a) * (Rm.len / 2 + 1.8), s = rnd(1.4, 2.4), c = ['#b090ff', '#80c0ff', '#d8a0ff'][i % 3];
        tcyl(G, .18 * s, .26 * s, 1.6 * s, '#e8e0f0', x, .8 * s, z, 6); cone(G, .9 * s, .55 * s, dark(c, .55), x, 1.8 * s, z, 8);
        for (let j = 0; j < 4; j++) glow.gem(x + Math.sin(j * 1.6) * .5 * s, 1.75 * s, z + Math.cos(j * 1.6) * .5 * s, .07 * s, c, .9);
        pool(glow, x, z, 1.6 * s, c, .25);
      }
      K.key(Rm.cx, 2.5, Rm.z1 - 1, '#a080ff', 14, 2);
    }
    if (Rm.id === 'gr_shrine') { // Pan's shrine: his statue at the north, offerings, candles, a shaft of gold on it
      statue(G, Rm.cx, nZ - 1.8, .95, 'pan', stone, stone2, glow);
      for (let i = 0; i < 6; i++) { const x = Rm.cx + (i - 2.5) * .9, z = nZ + .5; tcyl(G, .06, .07, rnd(.3, .6), '#f0e8d0', x, .2, z, 5); glow.gem(x, .62, z, .07, '#ffd060', .95); }
      pool(glow, Rm.cx, nZ + 1.2, 4, '#ffe080', .26); K.key(Rm.cx, 5, nZ, '#fff0b0', 14, 2.2); K.rays(Rm.cx, nZ - 1, 2, 2.4);
    }
    if (isA) { // the heart's arena: root arches from the heart tree over the rim, a ring of carved stones, the dais
      const tx = Rm.cx, tz = Rm.z1 - 5;
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
        // (pqlook165 follow-up: the roots hug the rim from outside, low; they crossed over the arena and hid the floor, the boss
        // and the telegraphs from the game camera)
        const a0 = Math.PI + sx * (.12 + k * .1); let px = tx + sx * 1.5, py = 2.4, pz = tz + .5;
        for (let j = 1; j <= 8; j++) { const t = j / 8, a = a0 + sx * t * (.75 + k * .3), rr = Rm.r + 1.5 + k * .8 + Math.sin(t * Math.PI) * .3, nx = Rm.cx + Math.sin(a) * rr, nz = Rm.cz + Math.cos(a) * rr, ny = 2.4 + Math.sin(t * Math.PI) * (1.4 - k * .3) - t * 2.4; const L = Math.hypot(nx - px, ny - py, nz - pz); const seg = tcyl(G, .5 - t * .3, .6 - t * .3, L + .3, TH.bark, (px + nx) / 2, (py + ny) / 2, (pz + nz) / 2, 6); seg.lookAt(nx, ny, nz); seg.rotateX(Math.PI / 2); if (j % 3 === 0) glow.gem(nx, ny + .4, nz, .14, '#c8f070', .7); px = nx; py = ny; pz = nz; }
      }
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; if (Math.abs(Math.sin(a)) < .2) continue; const x = Rm.cx + Math.sin(a) * (Rm.r + 1.6), z = Rm.cz + Math.cos(a) * (Rm.r + 1.6), h = Math.cos(a) < 0 ? rnd(2.6, 3.8) : rnd(.9, 1.4); box(G, 1.2, h, .9, i % 2 ? stone : stone2, x, h / 2, z).rotation.y = a; box(G, 1.3, .25, 1, TH.moss, x, h + .1, z).rotation.y = a; if (Math.cos(a) < 0) glow.gem(x - Math.sin(a) * .5, h * .6, z - Math.cos(a) * .5, .1, '#c8f070', .7); }
      K.ribbon.ring(Rm.cx, Rm.cz, 3.6, 5.2); K.ribbon.ring(Rm.cx, Rm.cz, Rm.r * .8, Rm.r * .8 + 1.4);
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, rr = Rm.r * .8 + .7; glow.gem(Rm.cx + Math.sin(a) * rr, .12 + GY(Rm.cx + Math.sin(a) * rr, Rm.cz + Math.cos(a) * rr), Rm.cz + Math.cos(a) * rr, .16, '#c8f070', .55); }
      pool(glow, Rm.cx, Rm.cz, 6, '#fff0b0', .2); pool(glow, tx, tz + 4, 7, '#c8f070', .22);
      if (Rm.heartCrown) K.hideNorth(Rm.heartCrown, Rm.z1 + 1);
      K.rays(Rm.cx - 4, Rm.cz - 4, 5, 4.5);
    }
  },
};

// the forge: basalt and bronze over rivers of fire; cool smoke in the fog against the lava's orange
const pipeRun = (G, e, h, col, band, glow) => { // a bronze pipe up the wall's back, banded, and a run along it (pqlook165: hot bands glow)
  const x = e.x - e.nx * 1.3, z = e.z - e.nz * 1.3; tcyl(G, .28, .28, h, col, x, h / 2, z, 8); for (let y = .8; y < h; y += 1.6) tcyl(G, .34, .34, .16, band, x, y, z, 8); if (glow) hotPipe(glow, x + e.nx * .3, z + e.nz * .3, h);
  const r = tcyl(G, .22, .22, 2.8, col, x, h - .6, z, 6); r.rotation.set(Math.PI / 2, 0, 0); r.rotation.z = Math.atan2(e.nz, e.nx);
};
ART.kabeiroi = {
  path: 'forge', skirt: '#1e1a1e', farKind: 'basalt', far: ['#2e2a30', '#3a343a'], vign: '#0a0608', vignK: .5, dapple: null, rays: '#a8c4ff', rayLight: [-.3, .2],
  leaves: { n: 160, colors: ['#ff9a4a', '#ffd060', '#ff5a10', '#ffb070'], size: .14, fall: -1.1, sway: .5, y: 8, add: true },
  mood: { // (a cold shaft of daylight down the vents against the fire's orange; pqlook165: brighter, the haze smoky amber, not black)
    entry: { sun: '#e0e6ff', sunI: 2.2, sky: '#7a7890', ground: '#b04a14', hemiI: 2, fog: '#3a2826', near: 20, far: 72, lamps: true },
    quest: { sun: '#e0e6ff', sunI: 2.25, sky: '#7a7890', ground: '#b04a14', hemiI: 2, fog: '#3a2826', near: 20, far: 72, lamps: true },
    gate: { sun: '#f0dcd0', sunI: 2.1, sky: '#7a7088', ground: '#c0501a', hemiI: 2, fog: '#44261e', near: 18, far: 66, lamps: true },
    arena: { sun: '#e0e6ff', sunI: 2.2, sky: '#7a7890', ground: '#c0541a', hemiI: 2, fog: '#3a2420', near: 22, far: 76, lamps: true },
    reward: { sun: '#fff0d8', sunI: 2.3, sky: '#8a8498', ground: '#a8561e', hemiI: 2.1, fog: '#3e2c26', near: 22, far: 76, lamps: true },
  },
  phases: [['#ffb070', '#ff7a2a', '#3a2420', 0], ['#ff8a30', '#ffa040', '#4a1c0c', .35], ['#ff4a20', '#ff5a20', '#561008', .5], ['#ffe0a0', '#ffffff', '#4a3418', .45], ['#ff3010', '#ff3010', '#5a0c06', .6]],
  build(K) {
    const { Rm, TH, G, glow, rnd, R0, isA } = K, BZ = '#d0904a', IR = TH.iron || '#3a3438', BS = ['#2e2420', '#3a2c26', '#241a16'];
    for (const e of K.edges(isA ? 4.6 : 4)) {
      const far = e.side === 'n' || e.side === 'w';
      if (far && R0() < .55) pipeRun(G, e, rnd(4.5, 6.5), R0() < .5 ? BZ : dark(BZ, .85), IR, glow);
      if (R0() < .45) glow.strip(e.x + e.nx * .15 - e.nz * 1.2, e.z + e.nz * .15 + e.nx * 1.2, e.x + e.nx * .15 + e.nz * 1.2, e.z + e.nz * .15 - e.nx * 1.2, .14, .06 + GY(e.x, e.z), '#ff6a20', .55); // (a lava seam at the wall's foot)
      if (far && R0() < .3) { const x = e.x - e.nx * 1.2, z = e.z - e.nz * 1.2; for (let j = 0; j < 6; j++) box(G, .18, .26, .12, IR, x, 6.4 - j * .3, z).rotation.y = j % 2 ? 0 : Math.PI / 2; box(G, .5, .4, .5, IR, x, 4.5, z); }
    }
    const nZ = Rm.z1, cx = Rm.cx;
    if (Rm.id === 'fg_gate') { for (const sx of [-1, 1]) statue(G, sx * 4.2, nZ - 1.8, .6, 'smith', BS[1], BZ, null); pool(glow, 0, nZ + 1.5, 3.2, '#ff8a40', .25); K.key(0, 3, nZ + 1, '#ffa060', 12, 2); }
    if (Rm.id === 'fg_pressure') { // a great boiler with gauges beyond the north wall, pipes into the room's wall
      const bx = Rm.x1 - 5, bz = nZ - 3.5; tcyl(G, 2.4, 2.4, 6, BZ, bx, 3, bz, 12); tcyl(G, 2.6, 2.6, .3, IR, bx, 1, bz, 12); tcyl(G, 2.6, 2.6, .3, IR, bx, 5, bz, 12); ball(G, 2.4, dark(BZ, .85), bx, 6, bz, 1).scale.y = .5;
      for (let j = 0; j < 3; j++) { tcyl(G, .45, .45, .12, '#e8dcc0', bx - 1.2 + j * 1.2, 3.6, bz + 2.4, 10).rotation.x = Math.PI / 2; glow.gem(bx - 1.2 + j * 1.2, 3.6, bz + 2.5, .08, '#ff4a20', .9); }
      for (let j = 0; j < 3; j++) { const p = tcyl(G, .3, .3, 6, dark(BZ, .8), bx - 4 - j * 2, 4.4 - j * .5, bz + 1, 6); p.rotation.z = Math.PI / 2; }
      pool(glow, bx, nZ + 2, 4, '#ff9a50', .22); K.key(bx, 4, nZ + 1, '#ffa060', 14, 2); K.rays(Rm.cx + 2, Rm.cz - 2, 3, 3);
    }
    if (Rm.id === 'fg_galleries') { // hanging cages and chains from a gantry over the far wall, a lava fall
      for (let j = 0; j < 3; j++) { const x = Rm.x0 + 5 + j * 6, z = nZ - 1.6; box(G, .4, 8, .4, IR, x, 4, z); for (let k = 0; k < 8; k++) box(G, .14, .22, .1, IR, x + 1, 7.6 - k * .26, z + .6).rotation.y = k % 2 ? 0 : Math.PI / 2; box(G, .9, 1.2, .9, dark(BZ, .7), x + 1, 5.2, z + .6); }
      box(G, Rm.w + 2, .5, .6, IR, Rm.cx, 8, nZ - 1.6);
      K.lava(Rm.x1 - 4, nZ - 2.4, 2, 6.5, nZ + .2); pool(glow, Rm.x1 - 4, nZ + 1.5, 4, '#ff6a20', .3); K.key(Rm.x1 - 4, 3, nZ + 1, '#ff7a30', 14, 2.2);
    }
    if (Rm.id === 'fg_casting') { // a bronze colossus half-cast: its head and a hand lying in the moulds beyond the wall
      const hx = Rm.x0 + 4, hz = nZ - 3.4; ball(G, 2.3, BZ, hx, 1.6, hz, 1); box(G, 1.4, .5, .3, dark(BZ, .6), hx, 1.9, hz + 2.2); for (const sx of [-1, 1]) glow.gem(hx + sx * .8, 2.1, hz + 2.25, .18, '#ffd060', .9);
      for (let j = 0; j < 4; j++) { const f = tcyl(G, .35, .4, 2.6, BZ, Rm.x1 - 6 + j * .9, .5, nZ - 2.6, 6); f.rotation.x = Math.PI / 2; }
      for (let j = 0; j < 3; j++) box(G, 3, .6, 2, BS[j], Rm.cx - 2 + j * 3, .3, nZ - 2.8);
      pool(glow, hx, nZ + 2, 4, '#ffb060', .25); K.key(hx, 4, nZ + 1, '#ffb070', 14, 2);
    }
    if (Rm.kind === 'gate') { // the crucible hung over the way on, pouring
      const x = Rm.cx + 3.6, z = nZ - 2.2; cone(G, 1.6, 2.2, IR, x, 6.4, z, 10).rotation.x = Math.PI; tcyl(G, 1.7, 1.7, .3, BZ, x, 7.5, z, 10); for (const sx of [-1, 1]) box(G, .12, 4, .12, IR, x + sx * 1.4, 9.5, z);
      K.lava(x, z + .4, .5, 5.4, nZ + .2); pool(glow, x, nZ + 1, 2.6, '#ff6a20', .35); K.key(x, 3, nZ + 1, '#ff6a20', 12, 2.4);
    }
    if (isA) { // the great hall: furnace mouths round the rim, the unfinished colossus's frame behind, an anvil on the dais's north
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + .31; if (Math.cos(a) > .5) continue; const x = Rm.cx + Math.sin(a) * (Rm.r + 2.2), z = Rm.cz + Math.cos(a) * (Rm.r + 2.2); box(G, 3, 4.4, 1.6, BS[i % 3], x, 2.2, z).rotation.y = a; box(G, 3.4, .5, 2, BZ, x, 4.6, z).rotation.y = a; const ix = x - Math.sin(a) * .85, iz = z - Math.cos(a) * .85; const V = THREE.Vector3, ca = Math.cos(a) * .9, sa = -Math.sin(a) * .9; glow.quad(new V(ix - ca, .2, iz - sa), new V(ix + ca, .2, iz + sa), new V(ix + ca, 2.4, iz + sa), new V(ix - ca, 2.4, iz - sa), '#ff7a2a', [.8, .8, .2, .2]); pool(glow, ix - Math.sin(a) * 1.5, iz - Math.cos(a) * 1.5, 2.6, '#ff6a20', .3); }
      const fx = Rm.cx, fz = Rm.z1 - 6; for (const sx of [-1, 1]) { box(G, 1.2, 14, 1.2, IR, fx + sx * 4, 7, fz); box(G, 1, 1, 6, IR, fx + sx * 4, 12, fz); } box(G, 9.2, 1, 1.2, IR, fx, 14, fz); ball(G, 2.2, BZ, fx, 11, fz + .5, 1); box(G, 3.2, 3.6, 2, BZ, fx, 7.6, fz + .4);
      K.ribbon.ring(Rm.cx, Rm.cz, 3.6, 5); K.ribbon.ring(Rm.cx, Rm.cz, Rm.r * .8, Rm.r * .8 + 1.2);
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; glow.strip(Rm.cx + Math.sin(a) * 5.2, Rm.cz + Math.cos(a) * 5.2, Rm.cx + Math.sin(a) * (Rm.r * .8 - .1), Rm.cz + Math.cos(a) * (Rm.r * .8 - .1), .12, .05 + GY(Rm.cx, Rm.cz), '#ff6a20', .3); }
      pool(glow, Rm.cx, Rm.cz, 6, '#ffb070', .2); K.rays(Rm.cx, Rm.cz - 4, 4, 5);
    }
    if (Rm.kind === 'reward') { statue(G, Rm.cx, nZ - 1.8, .9, 'smith', BS[1], BZ, null); for (let j = 0; j < 14; j++) box(G, .5, .18, .25, j % 3 ? BZ : '#e8c060', Rm.cx + 2.5 + (j % 4) * .55, .1 + Math.floor(j / 4) * .18, nZ + .2); pool(glow, Rm.cx, nZ + 1.4, 4, '#ffd090', .26); K.key(Rm.cx, 5, nZ, '#ffd090', 14, 2.2); }
  },
};

// the sunken court: drowned marble under green water light, cold cyan glows, warm coral
ART.anemoi = {
  path: 'court', skirt: '#0a1e24', farKind: 'columns', far: ['#4a6a6a', '#2a4a50'], vign: '#020c10', dapple: '#9ff0e8', rays: '#9ff0ff', rayLight: [-.25, .15],
  leaves: null, // (pqlook's own motes rise here already: no second draw for bubbles, the room's budget)
  mood: {
    entry: { sun: '#c8f0e8', sunI: 1.42, sky: '#5a9aa0', ground: '#1a3a3a', hemiI: 1.26, fog: '#0a2830', near: 14, far: 56, lamps: true },
    quest: { sun: '#b8f0e0', sunI: 1.42, sky: '#5a9aa0', ground: '#1a3a3a', hemiI: 1.26, fog: '#0a2a34', near: 14, far: 56, lamps: true },
    gate: { sun: '#a8e0ff', sunI: 1.26, sky: '#4a7aa0', ground: '#14303a', hemiI: 1.2, fog: '#08203a', near: 12, far: 50, lamps: true },
    arena: { sun: '#c8f8f0', sunI: 1.47, sky: '#5a9aa0', ground: '#1a3a3a', hemiI: 1.26, fog: '#082630', near: 16, far: 60, lamps: true },
    reward: { sun: '#fff0c8', sunI: 1.52, sky: '#6aa0a0', ground: '#2a3a30', hemiI: 1.32, fog: '#0e2c30', near: 16, far: 60, lamps: true },
  },
  phases: [['#c8f8f0', '#7af0ff', '#082630', 0], ['#7af0ff', '#5ad0e0', '#04303a', .35], ['#4a90ff', '#5a7aff', '#081840', .5], ['#e0fff8', '#ffffff', '#0a3a40', .45]],
  build(K) {
    const { Rm, TH, G, glow, rnd, R0, isA } = K, M = TH.marble || '#b8c4c0', M2 = dark(M, .8), MO = TH.moss || '#3a6a5a';
    for (const e of K.edges(isA ? 4.6 : 4)) {
      if (R0() < .5) for (let j = 0; j < 3; j++) { const k = cone(G, .1, rnd(1.2, 2.6), j % 2 ? MO : '#4a8a6a', e.x - e.nx * .2 + rnd(-.4, .4), .9, e.z - e.nz * .2 + rnd(-.4, .4), 4); k.rotation.z = rnd(-.25, .25); } // (kelp up the wall)
      if (R0() < .2) { ball(G, .22, '#e88a7a', e.x + e.nx * .3, .15 + GY(e.x, e.z), e.z + e.nz * .3, 0); glow.gem(e.x + e.nx * .3, .4 + GY(e.x, e.z), e.z + e.nz * .3, .07, '#7af0ff', .6); }
    }
    const nZ = Rm.z1;
    if (Rm.kind === 'entry') { for (const sx of [-1, 1]) statue(G, sx * 4.3, nZ - 1.8, .6, 'triton', M, M2, null); pool(glow, 0, nZ + 1.5, 3.2, '#9ff0e8', .25); K.key(0, 3, nZ + 1, '#a8f0e8', 12, 2); }
    if (Rm.id === 'sc_atria') { // the fallen head of Poseidon beyond the north wall, half sunk, weed in his beard
      const hx = Rm.x1 - 5, hz = nZ - 3.4; ball(G, 2.8, M, hx, 1.8, hz, 1); cone(G, 1.9, 2.6, M2, hx, .9, hz + 2.2, 7).rotation.x = Math.PI * .85; for (let j = 0; j < 5; j++) cone(G, .3, 1.4, M2, hx - 2 + j, 4.4, hz - .4, 4); // (his crown's spikes)
      for (let j = 0; j < 5; j++) cone(G, .1, rnd(1, 2), MO, hx + rnd(-2, 2), 1.4, hz + rnd(1, 2.5), 4).rotation.z = rnd(-.4, .4);
      pool(glow, hx, nZ + 2, 4, '#9ff0e8', .22); K.key(hx, 4, nZ + 1, '#a8f0e8', 14, 1.8); K.rays(Rm.cx, Rm.cz, 4, 4);
    }
    if (Rm.id === 'sc_mosaics') { K.ribbon.disc(Rm.cx, Rm.cz, 4.2); pool(glow, Rm.cx, Rm.cz, 5, '#7af0ff', .16); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; glow.gem(Rm.cx + Math.sin(a) * 4.4, .1 + GY(Rm.cx, Rm.cz), Rm.cz + Math.cos(a) * 4.4, .14, i % 2 ? '#7af0ff' : '#ffd890', .6); } K.rays(Rm.cx, Rm.cz, 3, 2.5); }
    if (Rm.id === 'sc_channels') { const fx = Rm.x0 + 5, fz = nZ - 2.4; for (let j = 0; j < 3; j++) { box(G, 1.2, 7, 1.2, M, fx - 3 + j * 3, 3.5, fz - 1); } box(G, 9, 1, 1.6, M2, fx, 7.3, fz - 1); K.fall(fx, fz - .2, 1.8, 6.6, nZ + .2); pool(glow, fx, nZ + 1.5, 3.5, '#a8f0ff', .22); K.key(fx, 3, nZ + 1, '#c8f0ff', 12, 1.8); }
    if (Rm.kind === 'gate') { const x = Rm.cx + 3.8, z = nZ - 1.8; tcyl(G, .12, .12, 7, M2, x, 3.5, z, 5); for (const dx of [-.5, 0, .5]) cone(G, .14, .9, M2, x + dx, 7.4, z, 4); box(G, 1.4, .16, .16, M2, x, 6.9, z); glow.gem(x, 7.6, z, .25, '#7af0ff', .8); K.key(x, 4, nZ + 1, '#7af0ff', 12, 2.2); pool(glow, x, nZ + 1, 2.6, '#7af0ff', .3); }
    if (isA) { // the court: a trident colossus behind the throne, a mosaic ring, shafts of water light
      const tx = Rm.cx, tz = Rm.z1 - 5; statue(G, tx, tz, 1.5, 'triton', M, M2, null);
      K.ribbon.ring(Rm.cx, Rm.cz, 3.6, 5); K.ribbon.ring(Rm.cx, Rm.cz, Rm.r * .8, Rm.r * .8 + 1.2);
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, rr = Rm.r * .8 + .6; glow.gem(Rm.cx + Math.sin(a) * rr, .12 + GY(Rm.cx + Math.sin(a) * rr, Rm.cz + Math.cos(a) * rr), Rm.cz + Math.cos(a) * rr, .15, '#7af0ff', .5); }
      pool(glow, Rm.cx, Rm.cz, 6, '#c8fff0', .2); K.rays(Rm.cx - 3, Rm.cz - 3, 6, 5);
    }
    if (Rm.kind === 'reward') { statue(G, Rm.cx, nZ - 1.8, .9, 'triton', M, M2, null); for (let j = 0; j < 8; j++) ball(G, .25, j % 2 ? '#e8c060' : '#e88a7a', Rm.cx + 2.6 + rnd(-.6, .6), .2, nZ + .4 + rnd(-.4, .4), 0); pool(glow, Rm.cx, nZ + 1.4, 4, '#fff0c0', .24); K.key(Rm.cx, 5, nZ, '#fff0c8', 14, 2); K.rays(Rm.cx, nZ - 1, 2, 2.4); }
  },
};

// the labyrinth: oxblood and ochre stone, bone and gold, torchlight against a cold violet dark
ART.helike = {
  path: 'maze', skirt: '#141018', farKind: 'blocks', far: ['#3a2c30', '#4a3a3a'], vign: '#06040a', vignK: .6, dapple: '#ff9a60', rays: '#9ab0ff', rayLight: [-.4, .3],
  leaves: { n: 110, colors: ['#ffb070', '#ff7a4a', '#ffd0a0'], size: .1, fall: -.7, sway: .3, y: 6, add: true },
  mood: {
    // (pqlook165: the split clear: a cold violet-blue moonlight from above and the haze, the torches' orange from the walls)
    entry: { sun: '#b8c0ff', sunI: 2.1, sky: '#8088b0', ground: '#8a4a28', hemiI: 2.1, fog: '#2a2444', near: 20, far: 70, lamps: true },
    quest: { sun: '#b8c4ff', sunI: 2.15, sky: '#8088b0', ground: '#8a4a28', hemiI: 2.1, fog: '#2a2444', near: 20, far: 70, lamps: true },
    gate: { sun: '#c8b8ff', sunI: 2, sky: '#6a6ab8', ground: '#8a3a20', hemiI: 2, fog: '#2c1c40', near: 18, far: 64, lamps: true },
    arena: { sun: '#b8c0ff', sunI: 2.15, sky: '#8088b0', ground: '#904a26', hemiI: 2.1, fog: '#261e3c', near: 22, far: 74, lamps: true },
    reward: { sun: '#ffe8c0', sunI: 2.2, sky: '#8a84c0', ground: '#8a5a30', hemiI: 2.2, fog: '#2e2440', near: 22, far: 74, lamps: true },
  },
  phases: [['#ffb080', '#ff5a3a', '#261e40', 0], ['#ff7a4a', '#ff4a2a', '#3a1414', .35], ['#ff3a2a', '#ff2a1a', '#4a0c0c', .5], ['#b080ff', '#a060ff', '#2a1440', .5]],
  build(K) {
    const { Rm, TH, G, glow, rnd, R0, isA } = K, M = TH.marble || '#c8b8a8', ST = '#5a4440', OX = '#6a1a1a';
    for (const e of K.edges(isA ? 5 : 4.4)) {
      const far = e.side === 'n' || e.side === 'w';
      if (far && R0() < .4) { const x = e.x - e.nx * .2, z = e.z - e.nz * .2; tcyl(G, .06, .08, .9, '#4a3020', x, 2.6, z, 4); glow.gem(x, 3.2, z, .14, '#ff9a40', .9); glow.gem(x, 3.45, z, .08, '#fff0c0', .9); K.flick(x, 3.3, z); } // (a torch on the wall)
      if (far && R0() < .5) for (let j = 0; j < 3; j++) box(G, .7, .16, .12, j % 2 ? OX : '#d8b060', e.x - e.nx * .35 + (e.nz ? (j - 1) * .8 : 0), 4.2 + (j % 2) * .2, e.z - e.nz * .35 + (e.nx ? (j - 1) * .8 : 0)).rotation.y = Math.atan2(e.nx, e.nz) + Math.PI / 2; // (the meander frieze)
    }
    const nZ = Rm.z1;
    if (Rm.kind === 'entry') { for (const sx of [-1, 1]) { const x = sx * 4.6, z = nZ - 1.6; box(G, 1.4, 5, 1.4, ST, x, 2.5, z); const h = cone(G, .5, 3, '#e8d8b8', x - sx * .3, 6, z, 6); h.rotation.z = -sx * .7; } pool(glow, 0, nZ + 1.5, 3.2, '#ff9a60', .25); K.key(0, 3, nZ + 1, '#ffa070', 12, 2); }
    if (Rm.id === 'lb_courts') { statue(G, Rm.x1 - 5, nZ - 2.2, .9, 'bull', ST, '#3a2c28', null); pool(glow, Rm.x1 - 5, nZ + 2, 4, '#ff9a60', .22); K.key(Rm.x1 - 5, 4, nZ + 1, '#ffa070', 14, 1.8); }
    if (Rm.id === 'lb_mural') { // the bull-leaping fresco along the far wall: painted panels, a sun disc of gold
      for (let j = 0; j < 4; j++) { const x = Rm.x0 + 3 + j * (Rm.w - 6) / 3, z = nZ - 1; box(G, 4.2, 3.2, .3, '#d8c0a0', x, 2.4, z); box(G, 4.4, .3, .4, OX, x, 4.1, z); box(G, 4.4, .3, .4, OX, x, .7, z); box(G, 1.6, .7, .1, '#2a1a14', x - .3, 2.2, z + .2); cone(G, .1, .6, '#e8d8b8', x - 1.1, 2.6, z + .2, 4).rotation.z = 1.2; box(G, .2, .8, .1, '#c86040', x + .4, 2.9, z + .2); }
      pool(glow, Rm.cx, nZ + 2, 5, '#ffa070', .2); K.key(Rm.cx, 4, nZ + 1, '#ffa070', 14, 1.8);
    }
    if (Rm.id === 'lb_oaths') { for (let j = 0; j < 5; j++) { const x = Rm.x0 + 3 + j * (Rm.w - 6) / 4, z = nZ - 1.4, h = rnd(1.6, 3); box(G, 1, h, .5, M, x, h / 2, z).rotation.z = rnd(-.15, .15); glow.strip(x - .3, z + .3, x + .3, z + .3, .06, h * .6, '#ff5a3a', .7); } pool(glow, Rm.cx, nZ + 2, 4, '#ff7a4a', .2); K.key(Rm.cx, 3, nZ + 1, '#ff7a4a', 12, 1.8); }
    if (Rm.kind === 'gate') { for (const sx of [-1, 1]) { const x = sx * 4.4, z = nZ - 1.6; tcyl(G, .14, .14, 5, '#3a2c28', x, 2.5, z, 5); for (const s2 of [-1, 1]) { const b = cone(G, .7, .5, '#d8b060', x + s2 * .45, 4.6, z, 3); b.rotation.z = s2 * Math.PI / 2; } glow.gem(x, 5.3, z, .15, '#ffd060', .8); } pool(glow, 0, nZ + 1, 3, '#ff7a4a', .3); K.key(0, 3, nZ + 1, '#ff7a4a', 12, 2.2); }
    if (isA) { const tx = Rm.cx, tz = Rm.z1 - 5; statue(G, tx, tz, 1.5, 'bull', ST, '#3a2c28', null); K.ribbon.ring(Rm.cx, Rm.cz, 3.6, 5); K.ribbon.ring(Rm.cx, Rm.cz, Rm.r * .8, Rm.r * .8 + 1.2); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .26, x = Rm.cx + Math.sin(a) * (Rm.r + .8), z = Rm.cz + Math.cos(a) * (Rm.r + .8); tcyl(G, .3, .4, 1.4, '#3a2c28', x, .7, z, 6); tcyl(G, .6, .35, .4, '#8a6a3a', x, 1.5, z, 8); for (let j = 0; j < 3; j++) glow.gem(x + rnd(-.15, .15), 1.9 + j * .24, z + rnd(-.15, .15), .24 - j * .06, j ? '#ff7a3a' : '#fff0c0', .9); pool(glow, x, z, 3, '#ff7a3a', .22); K.flick(x, 2.2, z); } pool(glow, Rm.cx, Rm.cz, 6, '#ffb080', .18); }
    if (Rm.kind === 'reward') { const x = Rm.cx, z = nZ - 1.6; box(G, 3, 1, 2, ST, x, .5, z); box(G, 2.4, 2.4, .5, '#3a2c28', x, 2, z - .7); for (const sx of [-1, 1]) cone(G, .25, 1.4, '#e8d8b8', x + sx * 1.1, 3.6, z - .7, 5).rotation.z = -sx * .6; for (let j = 0; j < 10; j++) box(G, .3, .3, .3, '#e8c060', x + 2.2 + rnd(-.6, .6), .15 + rnd(0, .3), z + 1.2 + rnd(-.4, .4)); pool(glow, x, nZ + 1.4, 4, '#ffd090', .26); K.key(x, 5, nZ, '#ffd090', 14, 2.2); }
  },
};

// the loom of the Moirai: violet star-stone floating in the void, golden threads of fate
ART.starfall = {
  path: 'loom', skirt: null, farKind: null, vign: '#05030c', dapple: '#9a80ff', rays: '#ffe8b0', rayLight: [-.2, .15],
  leaves: { n: 150, colors: ['#ffd060', '#fff2c0', '#f0e0ff'], size: .12, fall: -.35, sway: .7, y: 8, add: true },
  mood: {
    entry: { sun: '#e8d4ff', sunI: 1.7, sky: '#7a6ab4', ground: '#3a2a50', hemiI: 1.78, fog: '#0a0618', near: 16, far: 60, lamps: true },
    quest: { sun: '#f0dcff', sunI: 1.75, sky: '#7a6ab4', ground: '#3a2a50', hemiI: 1.8, fog: '#0a0618', near: 16, far: 60, lamps: true },
    gate: { sun: '#d0b0ff', sunI: 1.38, sky: '#5a4a90', ground: '#24183a', hemiI: 1.5, fog: '#0c0620', near: 14, far: 54, lamps: true },
    arena: { sun: '#ffe8c0', sunI: 1.54, sky: '#6a5aa0', ground: '#2a1e40', hemiI: 1.58, fog: '#0a0618', near: 18, far: 64, lamps: true },
    reward: { sun: '#fff0c8', sunI: 1.59, sky: '#7a6aa8', ground: '#30244a', hemiI: 1.65, fog: '#0e0a20', near: 18, far: 64, lamps: true },
  },
  phases: [['#ffe8c0', '#ffd060', '#0a0618', 0], ['#ffd060', '#ffc040', '#1a1008', .3], ['#ff8a60', '#ff7a4a', '#200810', .45], ['#c0a0ff', '#e0d0ff', '#100828', .5], ['#ffffff', '#ffffff', '#181030', .5]],
  build(K) {
    const { Rm, TH, G, glow, rnd, R0, isA } = K, ST = TH.rock || '#4a3e66', M = TH.marble || '#6a5a8a', GD = '#d8b060';
    for (const e of K.edges(isA ? 5 : 4.4)) if (R0() < .3) { const x = e.x - e.nx * 2.5, z = e.z - e.nz * 2.5, s = rnd(.5, 1.2); const r = ball(G, s, ST, x, rnd(-2, 1), z, 0); r.scale.y = 1.6; glow.gem(x, .2, z, .1, '#fff2c0', .6); } // (rocks adrift off the isle's edge)
    const nZ = Rm.z1;
    if (Rm.kind === 'entry') { for (const sx of [-1, 1]) statue(G, sx * 4.3, nZ - 1.8, .6, 'fate', M, ST, glow); pool(glow, 0, nZ + 1.5, 3.2, '#ffd890', .25); K.key(0, 3, nZ + 1, '#ffe0a0', 12, 2); }
    if (Rm.id === 'lm_threads') { // a great loom frame beyond the north edge, its warp of golden threads running down into the room's edge
      const lx = Rm.cx, lz = nZ - 3; for (const sx of [-1, 1]) box(G, .7, 9, .7, M, lx + sx * 7, 4.5, lz); box(G, 15, .7, .8, M, lx, 9, lz); box(G, 15, .5, .6, M, lx, 1.2, lz);
      { const V = THREE.Vector3; for (let j = 0; j < 13; j++) { const x = lx - 6 + j; glow.quad(new V(x - .08, 8.7, lz + .1), new V(x + .08, 8.7, lz + .1), new V(x + .08, 1.5, lz + .1), new V(x - .08, 1.5, lz + .1), '#ffd060', [1, 1, 1, 1]); glow.quad(new V(x - .025, 8.7, lz + .12), new V(x + .025, 8.7, lz + .12), new V(x + .025, 1.5, lz + .12), new V(x - .025, 1.5, lz + .12), '#ffffff', [.9, .9, .9, .9]); } } // (pqlook165: thicker, a white core)
      pool(glow, lx, nZ + 2, 5, '#ffd060', .2); K.key(lx, 4, nZ + 1, '#ffd890', 14, 2); K.rays(Rm.cx, Rm.cz, 3, 3);
    }
    if (Rm.id === 'lm_timeline') { const hx = Rm.x0 + 4, hz = nZ - 2.6; for (const sy of [1, -1]) cone(G, 1.4, 2.4, '#c8d8ff', hx, 3.6 + sy * 1.2, hz, 8).rotation.x = sy > 0 ? Math.PI : 0; for (const y of [1.1, 6.1]) tcyl(G, 1.7, 1.7, .4, GD, hx, y, hz, 10); glow.gem(hx, 3.6, hz, .3, '#fff2c0', .9); pool(glow, hx, nZ + 1.5, 3.5, '#ffe8b0', .22); K.key(hx, 4, nZ + 1, '#ffe8b0', 12, 1.8); }
    if (Rm.id === 'lm_anchors') { for (let j = 0; j < 3; j++) { const x = Rm.x0 + 4 + j * (Rm.w - 8) / 2, z = nZ - 2; const o = cone(G, .9, 7, M, x, 3.5, z, 4); o.rotation.y = Math.PI / 4; tcyl(G, .45, .45, 1.2, GD, x, 7.4, z, 8); glow.gem(x, 8.3, z, .3, '#fff2c0', .85); } pool(glow, Rm.cx, nZ + 2, 4.5, '#ffd890', .2); K.key(Rm.cx, 4, nZ + 1, '#ffd890', 14, 1.8); }
    if (Rm.kind === 'gate') { const x = Rm.cx + 3.8, z = nZ - 1.8; glow.ring(x, 3.4, z, 1.6, 2, '#c0a0ff', .6, 24); K.key(x, 3, nZ + 1, '#c0a0ff', 12, 2.2); pool(glow, x, nZ + 1, 2.6, '#c0a0ff', .3); }
    if (isA) { const tx = Rm.cx, tz = Rm.z1 - 5; statue(G, tx, tz, 1.6, 'fate', M, ST, glow); K.ribbon.ring(Rm.cx, Rm.cz, 3.6, 5); K.ribbon.ring(Rm.cx, Rm.cz, Rm.r * .8, Rm.r * .8 + 1.2); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, rr = Rm.r * .8 + .6; glow.gem(Rm.cx + Math.sin(a) * rr, .12 + GY(Rm.cx + Math.sin(a) * rr, Rm.cz + Math.cos(a) * rr), Rm.cz + Math.cos(a) * rr, .15, '#ffd060', .55); } pool(glow, Rm.cx, Rm.cz, 6, '#ffe8c0', .2); K.rays(Rm.cx, Rm.cz - 3, 6, 6); }
    if (Rm.kind === 'reward') { for (const dx of [-2.2, 0, 2.2]) statue(G, Rm.cx + dx, nZ - 1.8, .55, 'fate', M, ST, glow); pool(glow, Rm.cx, nZ + 1.4, 4, '#ffe8b0', .26); K.key(Rm.cx, 5, nZ, '#ffe8b0', 14, 2.2); }
  },
};

// ------------------------------------------------------------------ build
// ctx from pqlook.dressRealm: { g, d, R, stat (baked later), glow (its additive sheet), Sheet, own, keys, edgePoints, R0 }
export function artRealm(c) {
  const { g, d, R, stat, glow, Sheet, own, keys, edgePoints, R0 } = c, A = ART[d.id]; if (!A) return null;
  const TH = d.theme, LY = R.layout, rooms = LY.rooms, lastI = rooms.length - 1;
  GY = (x, z) => (onFloor(LY, x, z, -.2) ? R.ground?.(x, z) || 0 : 0);
  const rnd = (a, b) => a + R0() * (b - a);
  const grp = new THREE.Group(); grp.userData.pqArt = d.id;
  const ribbon = new Ribbon(), shadeS = new Sheet(), falls = [], hides = [], VB = Object.assign(new VMesh(), { flow: [] }), gy = (x, z) => GY(x, z), stats = {}, plant = []; grp.userData.pq3 = stats;
  const P = PATHS[A.path];
  const key = (x, y, z, color, r, i, fl = false) => keys.push({ x, y, z, color, r, i, flicker: fl });
  for (const Rm of rooms) {
    const isA = Rm.shape === 'c', last = Rm.i === lastI;
    // the path, its kerbs and its pools of light
    const pts = pathOf(Rm, last, P.w);
    ribbon.strip(pts, P.w);
    if (isA) ribbon.disc(Rm.cx, Rm.cz, 3.2); else if (last) ribbon.disc(pts[pts.length - 1][0], pts[pts.length - 1][1], 2.2);
    for (let k = 1; k < pts.length - 1; k += 3) for (const s of [-1, 1]) {
      const [x, z] = pts[k], [bx, bz] = pts[k + 1], l = Math.hypot(bx - x, bz - z) || 1, nx = (bz - z) / l, nz = -(bx - x) / l, ox = x + nx * s * (P.w / 2 + .15), oz = z + nz * s * (P.w / 2 + .15);
      if (!onFloor(LY, ox, oz, .3)) continue;
      if (R0() < .35) continue; const b = ball(stat, rnd(.16, .28) * .8, dark(mix(dark(P.stone, .7), P.edge, .35 + R0() * .4), .62), ox, GY(ox, oz), oz, 1); b.scale.y *= .4; b.rotation.y = rnd(0, 3); // (pqlook165: round worn pebbles, low and dark, not flat square kerb stones)
    }
    for (let k = 3; k < pts.length - 1; k += 7) pool(glow, pts[k][0], pts[k][1], P.w * 1.3, A.rays || '#fff0c0', .12);
    // dappled light through the canopy (or the theme's glow on the floor): small soft pools scattered over the floor
    if (A.dapple) { const area = isA ? Math.PI * Rm.r * Rm.r : Rm.w * Rm.len; for (let i = 0; i < area / 10; i++) { const p = isA ? (() => { const a = R0() * TAU, dd = Math.sqrt(R0()) * (Rm.r - 1); return [Rm.cx + Math.sin(a) * dd, Rm.cz + Math.cos(a) * dd]; })() : [rnd(Rm.x0 + .5, Rm.x1 - .5), rnd(Rm.z1 + .5, Rm.z0 - .5)]; pool(glow, p[0], p[1], rnd(.7, 2), A.dapple, rnd(.12, .22), .05, 10); } }
    // the darker edges: a soft band along the walls, a deeper one on the far sides
    const vk = A.vignK ?? 1; // (pqlook165: lighter edges where the rooms read too dark)
    if (isA) shadeRing(shadeS, Rm.cx, Rm.cz, Rm.r + .2, 4.5, A.vign, .4 * vk);
    else {
      shade(shadeS, Rm.x0, Rm.z1, Rm.x0, Rm.z0, 3, A.vign, .38 * vk); shade(shadeS, Rm.x1, Rm.z0, Rm.x1, Rm.z1, 2.5, A.vign, .25 * vk);
      shade(shadeS, Rm.x1, Rm.z1, Rm.x0, Rm.z1, 3, A.vign, .35 * vk); shade(shadeS, Rm.x0, Rm.z0, Rm.x1, Rm.z0, 2, A.vign, .2 * vk);
    }
    // the far land: a band of crowns (or the theme's mass) beyond every wall, darker further out
    if (A.far) for (const e of edgePoints(Rm, isA ? 4.5 : 4, 5, last)) for (let k = 0; k < 2; k++) {
      const dd = 6 + k * 4.5 + rnd(-1, 1), x = e.x - e.nx * dd + rnd(-1.5, 1.5), z = e.z - e.nz * dd + rnd(-1.5, 1.5);
      if (onFloor(LY, x, z, -2) || e.side === 's' || (isA && e.nz < -.3)) continue;
      const fk = A.farKind || 'crowns', cc = k ? dark(A.far[0], .8) : A.far[1], s2 = rnd(.9, 1.3);
      if (fk === 'crowns') groveFar({ G: stat, stats, plant }, x, z, R0); // (pqlook165: oaks and cypresses, not round blobs)
      else if (fk === 'basalt') { const h = rnd(4, 9) * s2; box(stat, rnd(2, 3.2), h, rnd(2, 3.2), cc, x, h / 2 - .5, z); if (R0() < .25) glow.strip(x - 1, z + 1.7, x + 1, z + 1.7, .12, rnd(1, h - 1), '#ff6a20', .5); }
      else if (fk === 'columns') courtFar({ G: stat, stats }, x, z, R0, !k); // (pqlook165: taller colonnades, broken statues)
      else if (fk === 'blocks') { const h = rnd(5, 8); box(stat, 4, h, 4, cc, x, h / 2 - .2, z); box(stat, 4.2, .3, 4.2, A.far[0], x, h, z); }
    }
    const K = { Rm, TH, G: stat, glow, rnd, R0, isA, last, ribbon, edges: (step) => edgePoints(Rm, step, 5, last), key,
      // (pqlook165: the light's shafts as soft pools where they land: the slanted quads read as pale slabs from the game's high camera)
      rays: (x, z, n, w) => { for (let i = 0; i < n; i++) { const px = x + rnd(-w, w) * 1.4, pz = z + rnd(-w, w); if (onFloor(LY, px, pz, .5)) pool(glow, px, pz, rnd(1.4, 2.6), A.rays, rnd(.12, .2)); } },
      fall: (x, z, w, h, zb, rot = 0) => falls.push({ x, z, w, h, zb, rot }), lava: (x, z, w, h, zb, rot = 0) => falls.push({ x, z, w, h, zb, lava: true, rot }), flick: (x, y, z) => key(x, y, z, '#ffa050', 9, 1.6, true), hideNorth: (o, z) => hides.push({ o, z }),
      VB, pool, GY: gy, LY, stats, plant };
    A.build(K); art3Room(d.id, K); // (pqlook165: the third pass's furnaces, lava, reliefs, foam, threads)
  }
  // the ground beyond the walls: one dark sheet under it all, cut round the rooms (their relief dips below it: the hollows)
  if (A.skirt) {
    const p = [], CS = 2, z0 = 12, z1 = LY.zEnd - 14;
    for (let z = z1; z < z0; z += CS) for (let x = -50; x < 50; x += CS) {
      if (onFloor(LY, x + CS / 2, z + CS / 2, -1.6)) continue;
      p.push(x, -.08, z, x, -.08, z + CS, x + CS, -.08, z + CS, x, -.08, z, x + CS, -.08, z + CS, x + CS, -.08, z);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat(A.skirt)); stat.add(m); own.push(geo); // (baked with the rest: no draw of its own)
  }
  { const vb = VB.mesh(own, true); if (vb) stat.add(vb); } // (unlit glowing parts: baked with the rest)
  const pm = ribbon.mesh(own, pathTex(A.path, R0)); if (pm) grp.add(pm);
  const sm = shadeS.mesh(own, false); if (sm) { sm.renderOrder = 3; grp.add(sm); }
  // waterfalls (and falls of molten bronze): one scrolling sheet each kind (the fall + its spill on the floor)
  const scrolls = [];
  for (const lava of [false, true]) {
    const FS = falls.filter((F) => !!F.lava === lava); if (!FS.length) continue;
    const c0 = lava ? '#ff6a14' : '#7ad0ea', c1 = lava ? '#ffe070' : '#e8fbff', c2 = lava ? '#ffa030' : '#a8e4f4'; // (pqlook165: brighter water and lava)
    const tex = canvasTex(16, 64, (x) => { x.fillStyle = c0; x.fillRect(0, 0, 16, 64); for (let X = 0; X < 16; X++) { const ph = (X * 37) % 64, len = 10 + (X * 13) % 22; for (let k = 0; k < len; k++) { x.fillStyle = k < 3 ? '#ffffff' : k < len * .5 ? c1 : c2; x.fillRect(X, (ph + k) % 64, 1, 1); } } });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: lava ? 1 : .85, side: THREE.DoubleSide, depthWrite: false, fog: true, blending: lava ? THREE.AdditiveBlending : THREE.NormalBlending }); own.push(mat, tex);
    // (one mesh per room's falls, culled on its own: a room with no fall in view pays no draw for it; pqlook165: a room's
    // several falls share one mesh, not one each, and the forge's molten falls, in every room, are all one mesh)
    const near = (F) => { let bi = 0, bd = 1e9; rooms.forEach((Rm, i) => { const dd = Rm.shape === 'c' ? Math.max(0, Math.hypot(F.x - Rm.cx, F.z - Rm.cz) - Rm.r) : Math.hypot(Math.max(Rm.x0 - F.x, 0, F.x - Rm.x1), Math.max(Rm.z1 - F.z, 0, F.z - Rm.z0)); if (dd < bd) { bd = dd; bi = i; } }); return bi; }; // (the room it hangs on: nearest to its walls)
    const byRoom = new Map(); for (const F of FS) { const k = lava ? 0 : near(F); if (!byRoom.has(k)) byRoom.set(k, []); byRoom.get(k).push(F); }
    for (const RF of byRoom.values()) {
    const p = [], u = [];
    for (const F of RF) {
    const rc = Math.cos(F.rot || 0), rs = Math.sin(F.rot || 0); // (pqlook165: a fall turned to its wall: rot 0 spills south (+z), pi/2 east)
    const T = F.rot ? (v) => { const dx = v[0] - F.x, dz = v[2] - F.z; return [F.x + dx * rc + dz * rs, v[1], F.z - dx * rs + dz * rc, v[3], v[4]]; } : (v) => v;
    const Q = (...q) => { const [a2, b2, c3, d2] = q.map(T); for (const v of [a2, b2, c3, a2, c3, d2]) { p.push(v[0], v[1], v[2]); u.push(v[3], v[4]); } };
    Q([F.x - F.w / 2, F.h, F.z, 0, 0], [F.x + F.w / 2, F.h, F.z, 1, 0], [F.x + F.w / 2 + .3, .05, F.z + .6, 1, F.h / 3], [F.x - F.w / 2 - .3, .05, F.z + .6, 0, F.h / 3]); Q([F.x - F.w / 2 - .3, .07, F.z + .6, 0, F.h / 3], [F.x + F.w / 2 + .3, .07, F.z + .6, 1, F.h / 3], [F.x + F.w / 2 + .8, .07, F.zb + 2, 1, F.h / 3 + 1], [F.x - F.w / 2 - .8, .07, F.zb + 2, 0, F.h / 3 + 1]);
    }
    if (lava) { const fl = VB.flow; for (let i = 0; i < fl.length; i += 4) { const x = fl[i], z = fl[i + 1], c = fl[i + 2], y = fl[i + 3] + .03, U = (px, pz) => { p.push(px, y, pz); u.push(px / 3, pz / 3); }; U(x, z); U(x + c, z); U(x + c, z + c); U(x, z); U(x + c, z + c); U(x, z + c); } fl.length = 0; } // (the fields' crust flows)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); geo.computeBoundingSphere(); own.push(geo);
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.userData.fx = true; grp.add(m);
    }
    scrolls.push([tex, lava ? .5 : .9]);
  }
  // falling leaves (or the theme's drift): one Points, each its own fall and sway
  const LV = A.leaves; let pts = null, base = null, seed = null, pg = null;
  if (LV) {
    const n = LV.n, pos = new Float32Array(n * 3), col = new Float32Array(n * 3); seed = new Float32Array(n); base = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const Rm = rooms[i % rooms.length], x = Rm.shape === 'c' ? Rm.cx + rnd(-Rm.r, Rm.r) : rnd(Rm.x0 - 2, Rm.x1 + 2), z = Rm.shape === 'c' ? Rm.cz + rnd(-Rm.r, Rm.r) : rnd(Rm.z1, Rm.z0); base[i * 2] = x; base[i * 2 + 1] = z; pos[i * 3] = x; pos[i * 3 + 1] = rnd(0, LV.y); pos[i * 3 + 2] = z; const cc = C(LV.colors[i % LV.colors.length]); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; seed[i] = R0() * 100; }
    pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // (pqlook165: each point drawn as a leaf (or, glowing, a soft round spark), not a square: Roy saw squares)
    const sprite = canvasTex(16, 16, (x) => { x.clearRect(0, 0, 16, 16); if (LV.add) { const gr = x.createRadialGradient(8, 8, 0, 8, 8, 8); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 16, 16); } else { x.fillStyle = '#ffffff'; x.translate(8, 8); x.rotate(.7); x.beginPath(); x.ellipse(0, 0, 7, 3.2, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(-6, -.4, 12, .8); } });
    sprite.magFilter = THREE.LinearFilter; sprite.minFilter = THREE.LinearFilter; sprite.generateMipmaps = false;
    const mat = new THREE.PointsMaterial({ size: LV.size * 1.6, map: sprite, alphaTest: LV.add ? 0 : .5, vertexColors: true, transparent: LV.add || false, depthWrite: !LV.add, blending: LV.add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true }); own.push(pg, mat, sprite);
    pts = new THREE.Points(pg, mat); pts.frustumCulled = false; pts.userData.fx = true; grp.add(pts);
  }
  stats.trees = plantTrees(plant, grp, own, gy); // (pqlook165: the grove's trees, instanced, one draw a kind)
  const a3 = art3Realm(d.id, { LY, grp, own, Sheet, R0, GY: gy, stats }); // (the court's caustics, the loom's stars)
  R.root.add(grp);
  // the boss's light: a lamp that rides on him, its colour and the arena's fog tint by phase
  const arena = rooms.find((r) => r.shape === 'c'), bossLamp = arena ? { x: arena.cx, y: 7, z: arena.cz, color: A.phases?.[0][0] || '#ffffff', r: 14, i: 0, flicker: false } : null;
  if (bossLamp) keys.push(bossLamp);
  const PH = A.phases || [];
  let ph = 0, phK = 0, t = 0;
  return {
    group: grp,
    phase(p) { ph = Math.max(0, Math.min(PH.length - 1, p | 0)); },
    // the mood a room wants (pqlook eases toward it); in the arena the phase tints its fog and light
    mood(Rm) { const m = A.mood?.[Rm.id] || A.mood?.[Rm.kind] || A.mood?.quest; return m || null; },
    fogTint(Rm) { if (Rm?.shape !== 'c' || !PH[ph]) return null; return PH[ph]; },
    update(dt, heroPos) {
      t += dt;
      // a tall thing over the next room (the heart tree's crown over the shrine) steps aside once she walks under it
      if (heroPos) for (const H of hides) H.o.visible = heroPos.z > H.z;
      for (let i = 0; i < scrolls.length; i++) { const tx = scrolls[i][0]; tx.offset.y = (tx.offset.y - dt * scrolls[i][1]) % 1; }
      if (a3) a3.tick(t);
      if (pts) {
        const a = pg.attributes.position.array, n = LV.n;
        for (let i = 0; i < n; i++) { const s = seed[i], k = i * 3; let y = a[k + 1] - LV.fall * dt * (.6 + (s % 1) * .8); if (y < .05) y = LV.y; else if (y > LV.y) y = .05; a[k + 1] = y; a[k] = base[i * 2] + Math.sin(t * .9 + s) * LV.sway; a[k + 2] = base[i * 2 + 1] + Math.sin(t * .6 + s * 1.7) * LV.sway * .6; }
        pg.attributes.position.needsUpdate = true;
      }
      if (bossLamp) {
        const B = g.dungeons?.run?.boss, on = B && !B.dead && B.pos && arena && Math.hypot(B.pos.x - arena.cx, B.pos.z - arena.cz) < arena.r + 2;
        phK += ((on ? 1 : 0) - phK) * Math.min(1, dt * 1.5);
        if (on) { bossLamp.x = B.pos.x; bossLamp.z = B.pos.z + 1.5; }
        const P = PH[ph]; if (P) bossLamp.color = P[0]; // (a hex string of the table: nothing new per frame)
        bossLamp.i = phK * (2.4 + .5 * Math.sin(t * (2 + ph * 1.5)));
      }
    },
    dispose() { grp.removeFromParent(); }, // (the boss's lamp is one of pqlook's keys: its dispose takes it out of the realm's lamps)
  };
}

// ------------------------------------------------------------------ the entrance in the world (pqlook.dressLobby)
// Roy 14.11: "the whole area of the entrance to the PQ also looks awful, it must be improved significantly". A monumental gate
// round the warden's door (local -z): three broad steps up to it, two great piers and a lintel with a pediment, the quest's
// own flanking mass (twin oaks, basalt chimneys, a colonnade, horned towers, golden spindles) tall enough to stand over the
// trees as a landmark, a glowing threshold and a beam of light over it, banners hanging from the piers, the god's statues and
// bronze braziers either side of the steps, and a paved plaza that frays into the land round it (no target of rings).
const GATE = {
  rootbound: { stone: '#cfc6a6', stone2: '#a8a088', dark: '#3a4a2c', accent: '#d8f070', flame: '#c8f070', banner: '#3e7a2e', emblem: '#f0e070', statue: 'pan', flank: 'oaks', ground: ['#5a8a3a', '#6a9a40', '#4a7a2e'], pave: '#bdb496', moss: '#5a8a3a' },
  kabeiroi: { stone: '#4a3a34', stone2: '#2e2420', dark: '#1a0e0a', accent: '#ff7a2a', flame: '#ff8a30', banner: '#8a2a14', emblem: '#ffb040', statue: 'smith', flank: 'chimneys', ground: ['#3a2a22', '#4a3a2a', '#2a1c16'], pave: '#6a5c52', moss: '#5a3a24', bronze: '#b07a3a' },
  anemoi: { stone: '#c8d4d0', stone2: '#8a9a98', dark: '#0e2a32', accent: '#7af0ff', flame: '#7af0ff', banner: '#1a5a6a', emblem: '#7af0ff', statue: 'triton', flank: 'columns', ground: ['#c8b890', '#a8a080', '#3a6a5a'], pave: '#b8c4c0', moss: '#3a6a5a' },
  helike: { stone: '#9a8a7a', stone2: '#5a4a44', dark: '#1a0c0a', accent: '#ff5a3a', flame: '#ff6a3a', banner: '#6a1a1a', emblem: '#ffd060', statue: 'bull', flank: 'horns', ground: ['#6a5a48', '#5a4a3a', '#7a6a50'], pave: '#8a7a6a', moss: '#4a3a30' },
  starfall: { stone: '#7a6a9a', stone2: '#4a3e66', dark: '#0a0618', accent: '#ffd890', flame: '#ffd890', banner: '#3a2a6a', emblem: '#ffd890', statue: 'fate', flank: 'spindles', ground: ['#5a4a7a', '#6a5a8a', '#3a2e58'], pave: '#6a5a8a', moss: '#4a3e66' },
};
export const hasArtLobby = (id) => !!GATE[id];
// c: { g, d, TH, st (baked later), glow (additive sheet), Sheet, own, B, CY, BL, CO (ground-following box / cylinder / ball /
// cone in the lobby's frame), gy(x, z), R0 }; returns { tick(dt), dispose() } for its own moving parts
export function artLobby(c) {
  const { g, d, TH, st, glow, Sheet, own, B, CY, BL, CO, gy, R0, grp } = c, S = GATE[d.id]; if (!S) return null;
  GY = () => 0; // (the lobby's flat pieces add gy() themselves)
  const rnd = (a, b) => a + R0() * (b - a);
  const gz = -6.6, PX = 4.3, H = 7.4; // the gate's line, its piers' x, the lintel's height
  // the plaza: irregular stones laid on a ragged round, thinning out at its rim into the land; the way to the village frays the
  // same way (pqlook165: Roy saw a grid of square tiles: a Voronoi of jittered sites now, one lit mesh, pqart3.js pavePlaza)
  const edge = (a) => 10.5 + Math.sin(a * 3 + 1) * 1.6 + Math.sin(a * 5) * 1.1;
  const keep = (x, z) => {
    if (z < gz + 4.6 && Math.abs(x) < 5.4) return -1; // (under the steps and the gate)
    const dz = z - 1, a = Math.atan2(x, dz), r = Math.hypot(x, dz), road = z > 8 && Math.abs(x) < 2.4 + (z - 8) * .02;
    if (z < gz - 1.2) return -1;
    const lim = road ? 30 : edge(a); if (r > lim + 1.5) return -1;
    return 1 - (road ? Math.max(0, (z - 14) / 9) : Math.max(0, (r - lim + 2.5) / 4));
  };
  const plaza = pavePlaza({ R0, gy, own, BL }, -14, gz - 1, 14, 22, keep, [S.pave, mix(S.pave, S.stone, .35), mix(S.pave, '#fff4e0', .14), mix(S.pave, S.stone2, .25), mix(S.pave, S.moss, .18)], S.moss);
  if (plaza) { plaza.userData.dynamic = true; grp.add(plaza); } // (its own Lambert: one draw, not baked into the toon paint)
  seatGate({ B, BL, CO, R0 }, S, gz, PX, H);
  // three broad steps up to the gate, and its threshold
  for (let i = 0; i < 3; i++) B(10.4 - i * 1.2, .22 + i * .22, 1.3, i % 2 ? S.stone2 : S.stone, 0, (.22 + i * .22) / 2, gz + 3.9 - i * 1.1);
  B(8.6, .7, 2.4, S.stone2, 0, .35, gz + .2);
  // the two piers: plinth, shaft with bands, capital; the lintel with a pediment and the god's mask in it
  for (const sx of [-1, 1]) {
    const x = sx * PX;
    B(2.6, .8, 2.6, S.stone2, x, .4, gz); B(2.1, H - 1.4, 2.1, S.stone, x, .8 + (H - 1.4) / 2, gz); B(2.6, .5, 2.6, S.stone2, x, H - .35, gz);
    for (const y of [1.6, 3.6, 5.6]) B(2.2, .18, 2.2, S.stone2, x, y, gz);
    for (let j = 0; j < 4; j++) glow.gem(x, 1.9 + j * 1.2 + gy(x, gz), gz + 1.08, .12, S.accent, .8); // (runes cut in the pier's face)
    // a long banner hanging from the lintel down the pier's face
    for (const f of [1, -1]) { const bz = gz + f * 1.12; B(1.3, 4.2, .08, S.banner, x, H - 2.6, bz); B(1.36, .18, .12, S.emblem, x, H - .55, bz + f * .01); B(1.3, .16, .1, S.emblem, x, H - 4.55, bz + f * .01); B(.5, .5, .1, S.emblem, x, H - 2.2, bz + f * .03).rotation.z = Math.PI / 4; }
  }
  B(PX * 2 + 3, 1, 2.8, S.stone, 0, H + .5, gz); B(PX * 2 + 3.4, .3, 3, S.stone2, 0, H + 1.15, gz);
  for (let i = 0; i < 5; i++) { const w = PX * 2 + 3 - i * 2.3; if (w < 1) break; B(w, .45, 2.4, i % 2 ? S.stone2 : S.stone, 0, H + 1.5 + i * .45, gz); } // (the stepped pediment)
  BL(.75, S.stone2, 0, H + .5, gz + 1.25, 0); glow.gem(0, H + .6 + gy(0, gz), gz + 1.95, .2, S.accent, .95);
  // the threshold: a curtain of light in the doorway, a pool before it, a faint beam over the gate seen from afar
  { const V = THREE.Vector3, y0 = gy(0, gz); glow.quad(new V(-2.9, y0 + .2, gz + .4), new V(2.9, y0 + .2, gz + .4), new V(2.9, y0 + H - .2, gz + .4), new V(-2.9, y0 + H - .2, gz + .4), S.flame, [.5, .5, 0, 0]); }
  pool(glow, 0, gz + 3, 4.5, S.flame, .3, .3 + gy(0, gz + 3));
  const beamS = new Sheet(); { const V = THREE.Vector3, y0 = gy(0, gz) + H + 2; for (const a of [0, Math.PI / 2]) { const dx = Math.cos(a) * 1.4, dz = Math.sin(a) * 1.4; beamS.quad(new V(-dx, y0, gz - dz), new V(dx, y0, gz + dz), new V(dx * .4, y0 + 26, gz + dz * .4), new V(-dx * .4, y0 + 26, gz - dz * .4), S.flame, [.35, .35, 0, 0]); } }
  const beam = beamS.mesh(own, true); if (beam) { beam.userData.pqArtGate = d.id; grp.add(beam); }
  // the god's statues either side of the steps, braziers before the piers
  for (const sx of [-1, 1]) {
    const x = sx * 8, z = gz + 2.6, y = gy(x, z);
    const sg = new THREE.Group(); sg.position.set(0, y, 0); st.add(sg); statue(sg, x, z, .78, S.statue, S.stone, S.stone2, glow ? { gem: (gx, gyy, gzz, s2, col, al) => glow.gem(gx, gyy + y, gzz, s2, col, al) } : null);
    const bx = sx * 2.9, bz = gz + 4.6;
    for (let j = 0; j < 3; j++) { const a = j / 3 * TAU; CY(.05, .07, 1.3, S.bronze || '#8a6a3a', bx + Math.sin(a) * .35, .6, bz + Math.cos(a) * .35, 4).rotation.set(Math.cos(a) * .25, 0, -Math.sin(a) * .25); }
    CY(.6, .3, .35, S.bronze || '#b08a4a', bx, 1.35, bz, 8);
    for (let j = 0; j < 4; j++) glow.gem(bx + rnd(-.2, .2), 1.65 + j * .25 + gy(bx, bz), bz + rnd(-.2, .2), .26 - j * .05, j ? S.flame : '#fff2c0', .9);
    pool(glow, bx, bz, 2.4, S.flame, .22, .25 + gy(bx, bz));
  }
  // the quest's flank: tall masses either side that read from afar and frame the gate
  const flank = S.flank;
  for (const sx of [-1, 1]) {
    const x = sx * 9.5, z = gz - 2.5;
    if (flank === 'oaks') { // (slim: cypresses and a menhir, so the gate stays seen from the high camera on every side)
      for (let i = 0; i < 3; i++) { const cx2 = sx * (7.6 + i * 1.5), cz2 = gz - 2.6 - i * 1.4, h = 11 - i * 2; CY(.25, .35, 1.6, TH.bark || '#5a4630', cx2, .8, cz2, 5); CO(1.15, h, ['#2a4a22', '#335a28', '#24401e'][i], cx2, 1.4 + h / 2, cz2, 7); CO(.7, h * .5, '#4a7a34', cx2 - .25, 2 + h * .55, cz2 + .3, 6); }
      for (let i = 0; i < 5; i++) { const v = CY(.05, .05, rnd(1.5, 3), '#4a8a34', sx * (PX + .9), H - rnd(1, 2.5), gz + 1.1, 3); v.rotation.z = rnd(-.2, .2); }
      for (let i = 0; i < 4; i++) BL(rnd(.6, .9), ['#3e7a2e', '#5e9a3a', '#4a8a34'][i % 3], sx * (PX - .6 + i * .5), H + 1.1 + rnd(0, .4), gz + rnd(-.8, .8), 1);
    }
    else if (flank === 'chimneys') { for (let i = 0; i < 3; i++) B(2.4 - i * .4, 4, 2.4 - i * .4, i % 2 ? S.stone2 : S.stone, x, 2 + i * 4, z); B(1.6, .4, 1.6, S.bronze, x, 12.2, z); for (let j = 0; j < 3; j++) glow.gem(x, 12.6 + j * .4 + gy(x, z), z, .4 - j * .1, j ? S.flame : '#fff2c0', .85); for (const y of [3, 7]) B(2.6, .22, 2.6, S.bronze, x, y, z); }
    else if (flank === 'columns') { for (let i = 0; i < 3; i++) { const cx2 = x + sx * i * 2.2, h = i === 2 ? 4 : 9 - i; CY(.55, .62, h, S.stone, cx2, h / 2, z + i * .6, 10); B(1.6, .35, 1.6, S.stone2, cx2, .18, z + i * .6); if (i < 2) B(1.6, .4, 1.6, S.stone2, cx2, h + .2, z + i * .6); } B(5.2, .7, 1.7, S.stone, x + sx * 1.1, 9.3, z + .3); for (let j = 0; j < 4; j++) CO(.1, rnd(.8, 1.4), '#3a6a5a', x + rnd(-1, 1), rnd(1, 6), z + 1.1, 4).rotation.z = rnd(-.4, .4); }
    else if (flank === 'horns') { B(3, 9, 3, S.stone2, x, 4.5, z); for (const y of [2, 4.5, 7]) B(3.2, .25, 3.2, S.stone, x, y, z); const h = CO(.7, 4.5, '#e8d8b8', x - sx * .2, 10.6, z, 6); h.rotation.z = -sx * .55; for (let i = 0; i < 9; i++) B(.6, .2, .12, '#8a2a20', x - 1.2 + (i % 3) * 1.2, 2.6 + Math.floor(i / 3) * 2.5, z + 1.55); }
    else if (flank === 'spindles') { const o = CO(1.1, 12, S.stone, x, 6, z, 4); o.rotation.y = Math.PI / 4; CY(.5, .5, 1.6, '#d8b060', x, 12.4, z, 8); glow.gem(x, 13.6 + gy(x, z), z, .5, '#fff2c0', .9); for (let j = 0; j < 7; j++) glow.strip(x, z + .2, -sx * PX, gz + .2, .05, 3 + j * .9 + gy(x, z), '#ffd060', .4); }
  }
  // the land round it: the theme's own scatter beyond the plaza
  for (let i = 0; i < 90; i++) {
    const a = R0() * TAU, rr = edge(a) + rnd(.5, 7), x = Math.sin(a) * rr, z = 1 + Math.cos(a) * rr;
    if (z > 8 && Math.abs(x) < 3) continue;
    if (d.id === 'rootbound') { const k = R0(); if (k < .4) { for (let j = 0; j < 4; j++) { const f = CO(.1, rnd(.6, 1), ['#3e7a2e', '#5e9a3a', '#6aaa40'][j % 3], x + rnd(-.3, .3), .3, z + rnd(-.3, .3), 3); f.rotation.set(rnd(-.8, .8), rnd(0, 3), rnd(-.8, .8)); } } else if (k < .75) { CY(.03, .03, .3, '#4a7a2a', x, .15, z, 3); BL(.13, ['#f0e070', '#ff9ac0', '#ffffff', '#d0a0ff'][i % 4], x, .34, z, 0); } else BL(rnd(.3, .6), mix('#8a8a6e', S.moss, R0()), x, .1, z, 0).scale.y = .6; }
    else if (R0() < .7) B(rnd(.3, .8), rnd(.2, .6), rnd(.3, .8), S.ground[i % 3], x, .1, z).rotation.y = R0() * 3;
  }
  // lamps for the night (the sky lights the nearest)
  const sky = g.world?.sky, lamps = [{ x: 0, y: 3, z: gz + 2, color: S.flame, r: 14, i: 2.6, flicker: false }];
  if (sky?.addLamp) { const cs = Math.cos(grp.rotation.y), sn = Math.sin(grp.rotation.y); for (const l of lamps) { const lx = l.x, lz = l.z; l.x = grp.position.x + lx * cs + lz * sn; l.z = grp.position.z - lx * sn + lz * cs; l.y += grp.position.y; sky.addLamp(l); } }
  let t = 0;
  return {
    tick(dt) { t += dt; if (beam) beam.material.opacity = .6 + .4 * Math.sin(t * 1.3); },
    lamps, dispose() { if (sky?.removeLamp) for (const l of lamps) sky.removeLamp(l); },
  };
}
