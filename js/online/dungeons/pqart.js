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
import { box, tcyl, cone, ball } from '../../models.js';
import { onFloor } from './realm.js';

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
  grove: { base: '#86704a', edge: '#5a7a34', stone: '#cfc6a6', moss: '#6a9a3a', steps: true, w: 2.8 },
  forge: { base: '#2a2020', edge: '#5a3a24', stone: '#5a4a44', flags: [12, 12], seam: '#ff6a20', w: 3.2 },
  court: { base: '#7a8a86', edge: '#3a6a5a', stone: '#c8d4d0', flags: [16, 12], w: 3.2 },
  maze: { base: '#5a4a40', edge: '#3a2a24', stone: '#a89480', flags: [10, 16], w: 3 },
  loom: { base: '#3a2e58', edge: '#6a5a8a', stone: '#5a4a7a', flags: [24, 16], inlay: '#d8b060', w: 3.2 },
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
  for (let i = 0; i < n; i++) { const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n; S.quad(P(ax, az), P(bx, bz), P(bx + nx, bz + nz), P(ax + nx, az + nz), col, [al, al, 0, 0]); }
}
function shadeRing(S, cx, cz, r, w, col, al, y = .045, n = 48) {
  const V = THREE.Vector3;
  const P = (a, rr) => { const px = cx + Math.sin(a) * rr, pz = cz + Math.cos(a) * rr; return new V(px, y + GY(px, pz), pz); };
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; S.quad(P(a0, r), P(a1, r), P(a1, r - w), P(a0, r - w), col, [al, al, 0, 0]); }
}
// a god ray: a long slanted quad from the canopy to the floor along the light, faint, brightest high up
function ray(S, x, z, w, h, lx, lz, col, al) {
  const V = THREE.Vector3, k = Math.hypot(lx, lz) || 1, nx = -lz / k * w / 2, nz = lx / k * w / 2;
  S.quad(new V(x - nx + lx * h, h, z - nz + lz * h), new V(x + nx + lx * h, h, z + nz + lz * h), new V(x + nx * 1.5, 0, z + nz * 1.5), new V(x - nx * 1.5, 0, z - nz * 1.5), col, [al, al, 0, 0]);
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
    ball(G, rnd(1.4, 2.1) * s, leaves[lite], x + Math.sin(a) * d, y, z + Math.cos(a) * d * .85, 1).castShadow = false; // (no shadow: the rooms keep their light)
  }
  if (glow) for (let i = 0; i < 6; i++) { const a = R0() * TAU, d = rnd(1.5, 4) * s; glow.gem(x + Math.sin(a) * d, rnd(8.5, 11) * s, z + Math.cos(a) * d, .12 * s, '#fff6c0', .7); }
}
// a far crown for the forest beyond the walls (few triangles)
function farCrown(G, x, z, s, cols, R0) { const y = (6 + R0() * 3) * s; ball(G, 2.2 * s, cols[0], x, y, z, 0).castShadow = false; ball(G, 1.6 * s, cols[1], x + .6 * s, y + 1.1 * s, z - .3 * s, 0).castShadow = false; }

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
  path: 'grove', skirt: '#1e2e18', far: ['#1f3a1c', '#2a4a22'], vign: '#08140a',
  leaves: { n: 150, colors: ['#9ac048', '#d8c050', '#c87a30', '#6a9a3a', '#e8e070'], size: .2, fall: .55, sway: .9, y: 9 },
  rays: '#fff0b0', rayLight: [-.5, .35], dapple: '#fff0a0',
  // golden light from the upper left, cool blue-green shade in the fog: warm play area, cold edges
  mood: {
    entry: { sun: '#ffd890', sunI: 1.8, sky: '#a8d0c0', ground: '#2a3a20', hemiI: 1.1, fog: '#203c38', near: 20, far: 62, lamps: true },
    quest: { sun: '#ffe0a0', sunI: 1.85, sky: '#a8d0c0', ground: '#2a3a20', hemiI: 1.1, fog: '#22403a', near: 20, far: 64, lamps: true },
    gr_stream: { sun: '#fff0d0', sunI: 1.45, sky: '#9ad0e0', ground: '#24383a', hemiI: 1, fog: '#1c3a44', near: 18, far: 60, lamps: true },
    gr_stones: { sun: '#ffd080', sunI: 1.6, sky: '#b8d0a8', ground: '#2e3a20', hemiI: .9, fog: '#2a3a30', near: 20, far: 64, lamps: true },
    gate: { sun: '#c8b0ff', sunI: .8, sky: '#7a78b8', ground: '#22243a', hemiI: .95, fog: '#1c1a3a', near: 12, far: 50, lamps: true },
    arena: { sun: '#ffcf80', sunI: 1.7, sky: '#90b8a0', ground: '#2a3a24', hemiI: 1.05, fog: '#16302a', near: 18, far: 62, lamps: true },
    reward: { sun: '#fff0b0', sunI: 1.6, sky: '#d0e8c0', ground: '#3a4a28', hemiI: 1.05, fog: '#2a4a38', near: 20, far: 66, lamps: true },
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
    }
    if (Rm.id === 'gr_glade') { // a great flowering oak over the north-west corner, a sun pool in the middle, meadow flowers
      bigTree(G, Rm.x0 - 6, nZ - 2.5, 1.05, TH.bark, ['#2e5a26', '#4e8a34', '#8aba4a'], glow, R0);
      for (let i = 0; i < 18; i++) { const a = R0() * TAU, d = rnd(2, 6); ball(G, .24, ['#ffffff', '#ffb0d0', '#f0e070'][i % 3], Rm.x0 - 6 + Math.sin(a) * d, rnd(9.5, 12), nZ - 2.5 + Math.cos(a) * d, 0); }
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
      bigTree(G, Rm.x1 + 4, nZ - 1, .8, TH.bark, ['#2a5226', '#467e34', '#7aaa44'], null, R0);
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
        const a0 = Math.PI + sx * (.35 + k * .5); let px = tx + sx * 1.5, py = 3.5, pz = tz + .5;
        for (let j = 1; j <= 8; j++) { const t = j / 8, a = a0 + sx * t * .9, rr = 3 + t * (Rm.r + 2 - 3), nx = Rm.cx + Math.sin(a) * rr, nz = Rm.cz + Math.cos(a) * rr, ny = 3.5 + Math.sin(t * Math.PI) * (4 - k) - t * 3.5; const L = Math.hypot(nx - px, ny - py, nz - pz); const seg = tcyl(G, .5 - t * .3, .6 - t * .3, L + .3, TH.bark, (px + nx) / 2, (py + ny) / 2, (pz + nz) / 2, 6); seg.lookAt(nx, ny, nz); seg.rotateX(Math.PI / 2); if (j % 3 === 0) glow.gem(nx, ny + .4, nz, .14, '#c8f070', .7); px = nx; py = ny; pz = nz; }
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

// ------------------------------------------------------------------ build
// ctx from pqlook.dressRealm: { g, d, R, stat (baked later), glow (its additive sheet), Sheet, own, keys, edgePoints, R0 }
export function artRealm(c) {
  const { g, d, R, stat, glow, Sheet, own, keys, edgePoints, R0 } = c, A = ART[d.id]; if (!A) return null;
  const TH = d.theme, LY = R.layout, rooms = LY.rooms, lastI = rooms.length - 1;
  GY = (x, z) => (onFloor(LY, x, z, -.2) ? R.ground?.(x, z) || 0 : 0);
  const rnd = (a, b) => a + R0() * (b - a);
  const grp = new THREE.Group(); grp.userData.pqArt = d.id;
  const ribbon = new Ribbon(), shadeS = new Sheet(), rayS = new Sheet(), falls = [], hides = [];
  const P = PATHS[A.path];
  const key = (x, y, z, color, r, i) => keys.push({ x, y, z, color, r, i, flicker: false });
  const [lx, lz] = A.rayLight || [-.5, .35];
  for (const Rm of rooms) {
    const isA = Rm.shape === 'c', last = Rm.i === lastI;
    // the path, its kerbs and its pools of light
    const pts = pathOf(Rm, last, P.w);
    ribbon.strip(pts, P.w);
    if (isA) ribbon.disc(Rm.cx, Rm.cz, 3.2); else if (last) ribbon.disc(pts[pts.length - 1][0], pts[pts.length - 1][1], 2.2);
    for (let k = 1; k < pts.length - 1; k += 3) for (const s of [-1, 1]) {
      const [x, z] = pts[k], [bx, bz] = pts[k + 1], l = Math.hypot(bx - x, bz - z) || 1, nx = (bz - z) / l, nz = -(bx - x) / l, ox = x + nx * s * (P.w / 2 + .15), oz = z + nz * s * (P.w / 2 + .15);
      if (!onFloor(LY, ox, oz, .3)) continue;
      if (R0() < .35) continue; const b = box(stat, rnd(.25, .45), rnd(.06, .12), rnd(.3, .5), mix(dark(P.stone, .7), P.edge, .35 + R0() * .4), ox, .03 + GY(ox, oz), oz); b.rotation.y = rnd(0, 3); b.castShadow = false;
    }
    for (let k = 3; k < pts.length - 1; k += 7) pool(glow, pts[k][0], pts[k][1], P.w * 1.3, A.rays || '#fff0c0', .12);
    // dappled light through the canopy (or the theme's glow on the floor): small soft pools scattered over the floor
    if (A.dapple) { const area = isA ? Math.PI * Rm.r * Rm.r : Rm.w * Rm.len; for (let i = 0; i < area / 10; i++) { const p = isA ? (() => { const a = R0() * TAU, dd = Math.sqrt(R0()) * (Rm.r - 1); return [Rm.cx + Math.sin(a) * dd, Rm.cz + Math.cos(a) * dd]; })() : [rnd(Rm.x0 + .5, Rm.x1 - .5), rnd(Rm.z1 + .5, Rm.z0 - .5)]; pool(glow, p[0], p[1], rnd(.7, 2), A.dapple, rnd(.12, .22), .05, 10); } }
    // the darker edges: a soft band along the walls, a deeper one on the far sides
    if (isA) shadeRing(shadeS, Rm.cx, Rm.cz, Rm.r + .2, 4.5, A.vign, .4);
    else {
      shade(shadeS, Rm.x0, Rm.z1, Rm.x0, Rm.z0, 3, A.vign, .38); shade(shadeS, Rm.x1, Rm.z0, Rm.x1, Rm.z1, 2.5, A.vign, .25);
      shade(shadeS, Rm.x1, Rm.z1, Rm.x0, Rm.z1, 3, A.vign, .35); shade(shadeS, Rm.x0, Rm.z0, Rm.x1, Rm.z0, 2, A.vign, .2);
    }
    // the far land: a band of crowns (or the theme's mass) beyond every wall, darker further out
    if (A.far) for (const e of edgePoints(Rm, isA ? 4.5 : 4, 5, last)) for (let k = 0; k < 2; k++) {
      const dd = 6 + k * 4.5 + rnd(-1, 1), x = e.x - e.nx * dd + rnd(-1.5, 1.5), z = e.z - e.nz * dd + rnd(-1.5, 1.5);
      if (onFloor(LY, x, z, -2) || e.side === 's' || (isA && e.nz < -.3)) continue;
      farCrown(stat, x, z, rnd(.9, 1.3) * (e.side === 's' ? .7 : 1), k ? [dark(A.far[0], .8), A.far[0]] : A.far, R0);
    }
    A.build({ Rm, TH, G: stat, glow, rnd, R0, isA, last, ribbon, edges: (step) => edgePoints(Rm, step, 5, last), key,
      rays: (x, z, n, w) => { for (let i = 0; i < n; i++) ray(rayS, x + rnd(-w, w) * 1.4, z + rnd(-w, w), rnd(.8, 1.8), rnd(9, 12), lx, lz, A.rays, rnd(.07, .13)); },
      fall: (x, z, w, h, zb) => falls.push({ x, z, w, h, zb }), hideNorth: (o, z) => hides.push({ o, z }) });
  }
  // the ground beyond the walls: one dark sheet under it all, cut round the rooms (their relief dips below it: the hollows)
  {
    const p = [], CS = 2, z0 = 12, z1 = LY.zEnd - 14;
    for (let z = z1; z < z0; z += CS) for (let x = -50; x < 50; x += CS) {
      if (onFloor(LY, x + CS / 2, z + CS / 2, -1.6)) continue;
      p.push(x, -.08, z, x, -.08, z + CS, x + CS, -.08, z + CS, x, -.08, z, x + CS, -.08, z + CS, x + CS, -.08, z);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: A.skirt }); own.push(geo, mat);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; grp.add(m);
  }
  const pm = ribbon.mesh(own, pathTex(A.path, R0)); if (pm) grp.add(pm);
  const sm = shadeS.mesh(own, false); if (sm) { sm.renderOrder = 3; grp.add(sm); }
  const rm = rayS.mesh(own, true); if (rm) grp.add(rm);
  // waterfalls: one scrolling sheet (vertical fall + its foam strip on the floor)
  let wtex = null;
  if (falls.length) {
    wtex = canvasTex(16, 64, (x) => { x.fillStyle = '#6ac0dc'; x.fillRect(0, 0, 16, 64); for (let X = 0; X < 16; X++) { const ph = (X * 37) % 64, len = 10 + (X * 13) % 22; for (let k = 0; k < len; k++) { x.fillStyle = k < 3 ? '#ffffff' : k < len * .5 ? '#bdf0ff' : '#8ad4ec'; x.fillRect(X, (ph + k) % 64, 1, 1); } } });
    const p = [], u = [];
    const Q = (a, b, c2, d2) => { for (const v of [a, b, c2, a, c2, d2]) { p.push(v[0], v[1], v[2]); u.push(v[3], v[4]); } };
    for (const F of falls) { Q([F.x - F.w / 2, F.h, F.z, 0, 0], [F.x + F.w / 2, F.h, F.z, 1, 0], [F.x + F.w / 2 + .3, .05, F.z + .6, 1, F.h / 3], [F.x - F.w / 2 - .3, .05, F.z + .6, 0, F.h / 3]); Q([F.x - F.w / 2 - .3, .07, F.z + .6, 0, F.h / 3], [F.x + F.w / 2 + .3, .07, F.z + .6, 1, F.h / 3], [F.x + F.w / 2 + .8, .07, F.zb + 2, 1, F.h / 3 + 1], [F.x - F.w / 2 - .8, .07, F.zb + 2, 0, F.h / 3 + 1]); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    const mat = new THREE.MeshBasicMaterial({ map: wtex, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false, fog: true }); own.push(geo, mat, wtex);
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.userData.fx = true; m.frustumCulled = false; grp.add(m);
  }
  // falling leaves (or the theme's drift): one Points, each its own fall and sway
  const LV = A.leaves; let pts = null, base = null, seed = null, pg = null;
  if (LV) {
    const n = LV.n, pos = new Float32Array(n * 3), col = new Float32Array(n * 3); seed = new Float32Array(n); base = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const Rm = rooms[i % rooms.length], x = Rm.shape === 'c' ? Rm.cx + rnd(-Rm.r, Rm.r) : rnd(Rm.x0 - 2, Rm.x1 + 2), z = Rm.shape === 'c' ? Rm.cz + rnd(-Rm.r, Rm.r) : rnd(Rm.z1, Rm.z0); base[i * 2] = x; base[i * 2 + 1] = z; pos[i * 3] = x; pos[i * 3 + 1] = rnd(0, LV.y); pos[i * 3 + 2] = z; const cc = C(LV.colors[i % LV.colors.length]); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; seed[i] = R0() * 100; }
    pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: LV.size, vertexColors: true, transparent: LV.add || false, depthWrite: !LV.add, blending: LV.add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true }); own.push(pg, mat);
    pts = new THREE.Points(pg, mat); pts.frustumCulled = false; pts.userData.fx = true; grp.add(pts);
  }
  R.root.add(grp);
  // the boss's light: a lamp that rides on him, its colour and the arena's fog tint by phase
  const arena = rooms.find((r) => r.shape === 'c'), bossLamp = arena ? { x: arena.cx, y: 7, z: arena.cz, color: A.phases?.[0][0] || '#ffffff', r: 14, i: 0, flicker: false } : null;
  if (bossLamp) keys.push(bossLamp);
  const PH = A.phases || [], phC = new THREE.Color(), heartC = new THREE.Color();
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
      if (wtex) wtex.offset.y = (wtex.offset.y - dt * .9) % 1;
      if (rm) rm.material.opacity = .75 + .25 * Math.sin(t * .6) * Math.sin(t * .23 + 1);
      if (pts) {
        const a = pg.attributes.position.array, n = LV.n;
        for (let i = 0; i < n; i++) { const s = seed[i], k = i * 3; let y = a[k + 1] - LV.fall * dt * (.6 + (s % 1) * .8); if (y < .05) y = LV.y; a[k + 1] = y; a[k] = base[i * 2] + Math.sin(t * .9 + s) * LV.sway; a[k + 2] = base[i * 2 + 1] + Math.sin(t * .6 + s * 1.7) * LV.sway * .6; }
        pg.attributes.position.needsUpdate = true;
      }
      if (bossLamp) {
        const B = g.dungeons?.run?.boss, on = B && !B.dead && B.pos && arena && Math.hypot(B.pos.x - arena.cx, B.pos.z - arena.cz) < arena.r + 2;
        phK += ((on ? 1 : 0) - phK) * Math.min(1, dt * 1.5);
        if (on) { bossLamp.x = B.pos.x; bossLamp.z = B.pos.z + 1.5; }
        const P = PH[ph]; if (P) { phC.set(P[0]); bossLamp.color = '#' + phC.getHexString(); heartC.set(P[1]); }
        bossLamp.i = phK * (2.4 + .5 * Math.sin(t * (2 + ph * 1.5)));
      }
    },
    dispose() { grp.removeFromParent(); const i = keys.indexOf(bossLamp); if (i >= 0) keys.splice(i, 1); },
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
  kabeiroi: { stone: '#4a3a34', stone2: '#2e2420', dark: '#1a0e0a', accent: '#ff7a2a', flame: '#ff8a30', banner: '#8a2a14', emblem: '#ffb040', statue: 'smith', flank: 'chimneys', ground: ['#3a2a22', '#4a3a2a', '#2a1c16'], pave: '#4a3e38', moss: '#5a3a24', bronze: '#b07a3a' },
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
  // the plaza: flags laid on a ragged round, thinning out at its rim into the land; the way to the village frays the same way
  const edge = (a) => 10.5 + Math.sin(a * 3 + 1) * 1.6 + Math.sin(a * 5) * 1.1;
  for (let z = -14; z <= 22; z += 1.5) for (let x = -14; x <= 14; x += 1.5) {
    const ox = x + ((Math.round(z / 1.5) & 1) ? .75 : 0), dz = z - 1, a = Math.atan2(ox, dz), r = Math.hypot(ox, dz), road = z > 8 && Math.abs(ox) < 2.4 + (z - 8) * .02;
    const lim = road ? 30 : edge(a); if (r > lim + 1.5 || z < gz - 1.2) continue;
    const k = road ? Math.max(0, (z - 14) / 9) : Math.max(0, (r - lim + 2.5) / 4);
    if (R0() < k) { if (R0() < .5) BL(rnd(.15, .3), S.moss, ox + rnd(-.4, .4), .02, z + rnd(-.4, .4), 0).scale.y = .4; continue; }
    const b = B(1.42 - rnd(0, .3), .14, 1.42 - rnd(0, .3), mix(S.pave, R0() < .5 ? S.stone2 : S.stone, rnd(0, .45)), ox + rnd(-.05, .05), .01 + rnd(0, .04), z + rnd(-.05, .05)); b.rotation.y = rnd(-.12, .12); b.castShadow = false;
    if (R0() < .12) BL(rnd(.12, .2), S.moss, ox + .7, .05, z + .7, 0).scale.y = .35;
  }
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
  const beam = beamS.mesh(own, true); if (beam) grp.add(beam);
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
    dispose() { if (sky?.removeLamp) for (const l of lamps) sky.removeLamp(l); },
  };
}
