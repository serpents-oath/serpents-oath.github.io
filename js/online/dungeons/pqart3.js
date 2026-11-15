// BETA ONLINE: PARTY QUESTS, the third look pass (pqlook165, Roy 14.11: "its graphics are at level 0.. the whole game should shout
// 'take a SCREENSHOT'.. The whole area of the entrance to the PQ also looks awful, it must be improved significantly"). Over
// pqart.js (pq163), per quest:
//   * the forge: falls of molten bronze down the far walls and the arena's rim, a lava river beyond the low east wall, lit
//     furnaces as landmarks over the far walls (glowing mouths, bronze bands, chimneys), hot bands on the pipes; the light
//     (pqart's moods) a bright cold key against the lava's orange, the floor lighter basalt;
//   * the labyrinth: a great bull relief (gilded horns, burning eyes, double axes, torches) over the far wall of every hall,
//     two over the arena's rim; violet moonlight against the torches, lighter ochre flags;
//   * the grove: tree silhouettes beyond the walls (oaks and cypresses of many heights) instead of round blobs, the waterfall's
//     cliff dark and wet behind white water and foam;
//   * the court: drowned colonnades and broken statues standing tall beyond the walls, caustic light rippling over the floor;
//   * the loom: a starfield and nebulae in the void round the isle, threads of gold strung bright across it;
//   * the entrances: the plaza laid as irregular stones (opus incertum: a Voronoi of jittered sites, gaps of grass and moss,
//     fraying into the land), the gate seated in its ground (stepped footings, wing walls that fall to rubble, tufts).
// Nothing here is walked on or collides: every solid part stands outside the walkable floor or lies flat on it; the flat glows
// lie under the telegraphs. Draws: every solid part goes into pqlook's baked group (lit parts into the toon bucket, unlit
// glowing parts into the basic bucket: one draw each for the whole realm), glows into pqart's / pqlook's sheets; of its own a
// realm adds at most the caustic sheet (court) or the star sheet (loom); the lobby one plaza mesh. No allocation per frame.
import * as THREE from '../../three.module.min.js';
import { box, tcyl, cone, ball } from '../../models.js';
import { onFloor } from './realm.js';
import { vegKit } from '../../chunks.js';

const TAU = Math.PI * 2;
const C = (c) => new THREE.Color(c);
const mixC = (a, b, k) => C(a).lerp(C(b), k);

// ------------------------------------------------------------------ a vertex-coloured mesh (baked with the rest)
// lit: MeshToonMaterial (merges into the toon bucket), basic: MeshBasicMaterial (unlit, the basic bucket: glowing things)
export class VMesh {
  constructor() { this.p = []; this.c = []; }
  // a triangle whose face looks along `up` (the winding is turned to match)
  tri(a, b, c, ca, cb = ca, cc = ca, up = UP) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * up[0] + ny * up[1] + nz * up[2] < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; }
    for (const [v, k] of [[a, ca], [b, cb], [c, cc]]) { this.p.push(v[0], v[1], v[2]); this.c.push(k.r, k.g, k.b); }
  }
  quad(a, b, c, d, ca, cb = ca, cc = ca, cd = ca, up = UP) { this.tri(a, b, c, ca, cb, cc, up); this.tri(a, c, d, ca, cc, cd, up); }
  mesh(own, basic = false) {
    if (!this.p.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); geo.computeVertexNormals();
    const m = basic ? new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }) : new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true });
    own.push(geo, m); const o = new THREE.Mesh(geo, m); o.castShadow = false; return o;
  }
}
const UP = [0, 1, 0];

// a soft upright halo (a fan facing +z or `nx, nz`): bright in the middle, gone at the rim (pqlook's additive sheet)
function halo(S, x, y, z, rx, ry, col, al, nx = 0, nz = 1, n = 16) {
  const V = THREE.Vector3, tx = nz, tz = -nx; // (the fan's horizontal axis)
  const P = (a) => new V(x + tx * Math.sin(a) * rx, y + Math.cos(a) * ry, z + tz * Math.sin(a) * rx);
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; S.quad(new V(x, y, z), P(a0), P(a1), new V(x, y, z), col, [al, 0, 0, al]); }
}

// the value noise of the lava's crust (pure sines: the same pattern every run)
const lavaN = (x, z) => .5 + .26 * Math.sin(x * .9 + Math.sin(z * .7) * 1.6) + .18 * Math.sin(z * 1.25 + x * .45 + 2) + .12 * Math.sin((x + z) * 2.3 + Math.sin(x * 1.7));
const LAVA = [[0, '#2a0c06'], [.3, '#4a1206'], [.4, '#c8300a'], [.55, '#ff6a12'], [.72, '#ffb428'], [.88, '#fff0a8'], [1.2, '#ffffff']].map(([k, c]) => [k, C(c)]);
const lavaCol = (v) => { for (let i = 1; i < LAVA.length; i++) if (v <= LAVA[i][0]) return LAVA[i - 1][1].clone().lerp(LAVA[i][1], (v - LAVA[i - 1][0]) / (LAVA[i][0] - LAVA[i - 1][0])); return LAVA[LAVA.length - 1][1].clone(); };
// a field of lava over a rectangle (cells of `cs` m), `inside(x, z)` its shape, `hot` lifts it toward white
function lavaField(VB, x0, z0, x1, z1, y, inside, hot = 0, cs = .6) {
  let n = 0;
  for (let x = x0; x < x1 - 1e-6; x += cs) for (let z = z0; z < z1 - 1e-6; z += cs) {
    const cx = x + cs / 2, cz = z + cs / 2; if (!inside(cx, cz)) continue;
    const P = (px, pz) => [px, y, pz], K = (px, pz) => lavaCol(lavaN(px, pz) + hot);
    VB.quad(P(x, z), P(x + cs, z), P(x + cs, z + cs), P(x, z + cs), K(x, z), K(x + cs, z), K(x + cs, z + cs), K(x, z + cs)); n++;
    if (VB.flow) VB.flow.push(x, z, cs, y); // (pqlook165: and its moving crust, drawn with the molten falls' scrolling sheet)
  }
  return n;
}

// beyond a room's north wall, x pushed clear of the passage to the next room (its walls stand 3.3 m off the middle), for a thing
// `hw` metres half wide (the last room has no way on)
const offPass = (K, x, hw) => (K.last ? x : (x < 0 ? -1 : 1) * Math.max(Math.abs(x), 4.3 + hw));

// ------------------------------------------------------------------ the forge
// a smelting furnace: plinth, a tapered iron body banded in bronze, a white-hot mouth facing +z, a chimney (s: ~16 m tall at 1)
function furnace(K, x, z, s) {
  K.stats.furnaces = (K.stats.furnaces || 0) + 1;
  const { G, glow, VB } = K, IR = '#5a5058', IR2 = '#463e46', BZ = '#d8984a', y0 = .2;
  box(G, 7.4 * s, 1.4 * s, 5.4 * s, '#3e3438', x, y0 + .7 * s, z);
  box(G, 6.2 * s, 4.6 * s, 4.4 * s, IR, x, y0 + 1.4 * s + 2.3 * s, z); box(G, 5 * s, 2.6 * s, 3.6 * s, IR2, x, y0 + 6 * s + 1.3 * s, z);
  for (const y of [1.6, 4.2, 6.1, 8.4]) box(G, (y > 6 ? 5.2 : 6.4) * s, .32 * s, (y > 6 ? 3.8 : 4.6) * s, BZ, x, y0 + y * s, z);
  tcyl(G, 1 * s, 1.4 * s, 7 * s, IR2, x - 1 * s, y0 + 8.6 * s + 3.5 * s, z - .4 * s, 8); tcyl(G, 1.25 * s, 1.25 * s, .4 * s, BZ, x - 1 * s, y0 + 15.3 * s, z - .4 * s, 8);
  for (const sx of [-1, 1]) { box(G, .5 * s, 4.6 * s, .6 * s, BZ, x + sx * 1.9 * s, y0 + 3.7 * s, z + 2.25 * s); } // (the mouth's bronze cheeks)
  box(G, 4.4 * s, .55 * s, .7 * s, BZ, x, y0 + 6 * s, z + 2.25 * s); // (its lintel)
  // the mouth: hot rim, white-hot core (unlit), the glow it throws
  const fz = z + 2.22 * s;
  box(G, 3.3 * s, 3.9 * s, .12, '#ff5a10', x, y0 + 3.75 * s, fz, { basic: true });
  box(G, 2.5 * s, 3 * s, .12, '#ffb030', x, y0 + 3.6 * s, fz + .03, { basic: true });
  box(G, 1.5 * s, 1.8 * s, .12, '#fff2b0', x, y0 + 3.3 * s, fz + .06, { basic: true });
  halo(glow, x, y0 + 3.6 * s, fz + .2, 4.2 * s, 3.8 * s, '#ff8a30', .45);
  for (let j = 0; j < 4; j++) glow.gem(x - 1 * s + (j - 1.5) * .3 * s, y0 + 15.8 * s + j * .35 * s, z - .4 * s, (.5 - j * .1) * s, j ? '#ff7a2a' : '#ffd060', .7); // (sparks over the chimney)
  // the light it throws: a strong orange lamp before the mouth (lights the far wall and the floor near it)
  K.key(x, y0 + 4 * s, z + 4.5 * s, '#ff9a40', 20 * s, 3.4);
  void VB;
}
// a river of lava beyond a room's low east wall (x from xa to xb, z from za to zb), banks of basalt, its glow on the room's edge
function lavaRiver(K, xa, xb, za, zb) {
  const { G, VB, glow, R0 } = K, w = xb - xa;
  const bank = (z) => Math.sin(z * .45) * .5 + Math.sin(z * 1.3 + 1) * .25;
  K.stats.lavaCells = (K.stats.lavaCells || 0) + lavaField(VB, xa, zb, xb, za, .12, (x, z) => x > xa + .4 + bank(z) * .6 && x < xb - .3 + bank(z + 3) * .5, .08);
  for (let z = zb; z < za; z += 1.6) { // (crusted rocks along its banks, some adrift)
    const s = .35 + R0() * .5; ball(G, s, '#2e2428', xb - .2 + bank(z + 3) * .5 + R0() * .4, .1, z + R0(), 0).scale.y = .55;
    if (R0() < .35) ball(G, .2 + R0() * .3, '#3a2c2c', xa + .8 + R0() * (w - 1.6), .14, z + R0(), 0).scale.y = .5;
  }
  for (let z = zb + 2; z < za - 1; z += 5) halo(glow, xa + w / 2, 1.6, z, w * .7, 1.6, '#ff7a2a', .22, 0, 1, 12);
  const L = za - zb; for (let k = 0; k < Math.max(1, Math.round(L / 14)); k++) K.key(xa + w * .3, 1.6, zb + (k + .5) * L / Math.max(1, Math.round(L / 14)), '#ff7a30', 15, 3.2);
}
const FORGE = (K) => {
  const { Rm, G, glow, isA, pool, GY } = K, nZ = Rm.z1;
  if (!isA) {
    // the river beyond the low east wall, all along the room
    lavaRiver(K, Rm.x1 + 2.2, Rm.x1 + 6.6, Rm.z0 - .5, Rm.z1 + .5);
    for (let z = Rm.z0 - 3; z > Rm.z1 + 2; z -= 5.5) pool(glow, Rm.x1 - .6, z, 3.2, '#ff7a2a', .2); // (its light over the wall onto the floor's edge)
    // a furnace over the far wall where the room's own landmark leaves room for it
    const fs = Rm.kind === 'entry' || Rm.kind === 'gate' || Rm.kind === 'reward' ? .62 : .8;
    const fx = offPass(K, { fg_pressure: Rm.x0 + 5, fg_galleries: Rm.x0 + 4, fg_casting: Rm.x1 - 5.5 }[Rm.id] ?? (Rm.kind === 'gate' ? Rm.cx - 3.6 : Rm.kind === 'reward' ? Rm.x1 - 3.5 : Rm.x1 - 4), 3.7 * fs);
    furnace(K, fx, nZ - 5.4, fs);
    pool(glow, fx, nZ + 1.2, 4.5, '#ff9a40', .26);
    // molten bronze pouring down the far walls' faces (the walls the camera looks at), pooling at their foot
    for (const fx0 of [Rm.x0 + Rm.w * .3, Rm.x1 - Rm.w * .22]) { const fxw = offPass(K, fx0, .6); K.lava(fxw, nZ + .45, 1.1, 5.2, nZ - 1.2); pool(glow, fxw, nZ + 1, 2.8, '#ff7a2a', .32); K.key(fxw, 1.8, nZ + 1.6, '#ff8a30', 12, 2.6); }
    { const z = Rm.cz + Rm.len * .12; K.lava(Rm.x0 + .4, z, 1.1, 5.2, z - 1.2, Math.PI / 2); pool(glow, Rm.x0 + .8, z, 2.6, '#ff7a2a', .3); }
    // cold daylight down the vents: blue-white pools on the floor (the warm / cool split)
    for (let i = 0; i < 2; i++) { const x = Rm.cx + (i ? -1 : 1) * Rm.w * .2, z = Rm.cz + (i ? 1 : -1) * Rm.len * .18; if (onFloor(K.LY, x, z, 1)) { pool(glow, x, z, 3.6, '#a8c4ff', .24); pool(glow, x, z, 1.8, '#e0e8ff', .18); } }
  } else {
    // the Great Anvil's hall: molten bronze pouring down the far side of its rim wall (the side the camera sees), pooling at the
    // foot, its glow on the floor's edge; furnaces over the far side
    for (let i = 0; i < 7; i++) {
      const a = Math.PI - 1.35 + i * .45, x = Rm.cx + Math.sin(a) * (Rm.r - .35), z = Rm.cz + Math.cos(a) * (Rm.r - .35);
      K.lava(x, z, 1.2, 5.4, z - 1.25, a + Math.PI); pool(glow, x - Math.sin(a) * 1.2, z - Math.cos(a) * 1.2, 3, '#ff7a2a', .26, .05 + GY(x, z));
      if (i % 2 === 0) K.key(x - Math.sin(a) * 2, 2, z - Math.cos(a) * 2, '#ff8a30', 13, 2.6);
    }
    for (const sx of [-1, 1]) furnace(K, Rm.cx + sx * 12, Rm.z1 - 3.5, .95);
  }
};
// hot bands up the forge's wall pipes (pqart's pipeRun calls this with the pipe's foot and height)
export function hotPipe(glow, x, z, h) { for (let y = 1.6; y < h; y += 3.2) glow.gem(x, y, z, .16, '#ff8a30', .55); }

// ------------------------------------------------------------------ the labyrinth
// a great relief of the bull of Minos (facing +z, s ~1: 12 m wide, 10 m high): a framed slab, the head in high relief with
// gilded horns sweeping up and burning eyes, double axes either side, a meander under it, torches at its corners
function bullRelief(K, x, z, s, y0 = 1.4) { // (y0: its foot, raised on a plinth so it stands clear over the maze's tall walls)
  K.stats.reliefs = (K.stats.reliefs || 0) + 1;
  const { G, glow } = K, ST = '#a88a72', ST2 = '#7a5e4e', OX = '#8a2418', GD = '#e8c060';
  if (y0 > 1.4) { box(G, 12.6 * s, y0, 1.6 * s, '#5a463c', x, y0 / 2, z - .1); box(G, 13.2 * s, .5, 2 * s, '#6a5244', x, y0 - .25, z + .1); }
  box(G, 12 * s, 8.6 * s, 1.2 * s, ST2, x, y0 + 4.3 * s, z);
  box(G, 11 * s, 7.6 * s, .3, ST, x, y0 + 4.3 * s, z + .6 * s + .1);
  for (const [w, h, X, Y] of [[12.4, .7, 0, 8.6], [12.4, .7, 0, 0], [.7, 8.6, -6, 4.3], [.7, 8.6, 6, 4.3]]) box(G, w * s, h * s, 1.5 * s, OX, x + X * s, y0 + Y * s, z + .15 * s);
  for (let i = 0; i < 11; i++) box(G, .5 * s, .5 * s, .2, i % 2 ? GD : '#2a1410', x + (i - 5) * s, y0 + .95 * s, z + .82 * s); // (the meander's beats)
  // the head: skull block, brow, muzzle, nostrils, ears, the burning eyes
  const hz = z + .8 * s, hy = y0 + 4.6 * s;
  box(G, 3.2 * s, 3.4 * s, 1.4 * s, '#c8aa8a', x, hy, hz + .4 * s); box(G, 3.8 * s, .9 * s, 1.6 * s, '#b8987a', x, hy + 1.2 * s, hz + .5 * s);
  box(G, 2.4 * s, 1.7 * s, 1.5 * s, '#c8aa8a', x, hy - 1.9 * s, hz + .9 * s); for (const sx of [-1, 1]) box(G, .45 * s, .4 * s, .2, '#3a1a12', x + sx * .55 * s, hy - 2.2 * s, hz + 1.66 * s);
  for (const sx of [-1, 1]) { const e = cone(G, .45 * s, 1.4 * s, '#b8987a', x + sx * 2.2 * s, hy + .7 * s, hz + .3 * s, 4); e.rotation.z = -sx * 1.9; }
  for (const sx of [-1, 1]) { box(G, .7 * s, .42 * s, .2, '#ff3a14', x + sx * .85 * s, hy + .55 * s, hz + 1.12 * s, { basic: true }); glow.gem(x + sx * .85 * s, hy + .55 * s, hz + 1.3 * s, .32 * s, '#ff5a2a', .9); }
  // the horns: out, then up and in, gilded, tipped
  for (const sx of [-1, 1]) {
    let px = x + sx * 1.6 * s, py = hy + 1.4 * s; const pz = hz + .5 * s;
    for (let j = 1; j <= 5; j++) { const a = j / 5 * 1.5, nx = x + sx * (1.6 + Math.sin(a) * 2.6) * s, ny = hy + (1.4 + (1 - Math.cos(a)) * 2.4) * s, L = Math.hypot(nx - px, ny - py); const seg = tcyl(G, (.5 - j * .07) * s, (.56 - j * .07) * s, L + .15, j > 3 ? '#fff0b0' : GD, (px + nx) / 2, (py + ny) / 2, pz, 6); seg.rotation.z = Math.atan2(-(nx - px), ny - py); px = nx; py = ny; }
    cone(G, .2 * s, .9 * s, '#fff0c0', px - sx * .15 * s, py + .4 * s, pz, 5).rotation.z = sx * .4;
  }
  // double axes either side, the torches at the corners and the light on it
  for (const sx of [-1, 1]) {
    const ax = x + sx * 4.3 * s, ay = y0 + 4.6 * s, az = z + .85 * s;
    box(G, .22 * s, 4.6 * s, .22 * s, '#6a4a2a', ax, ay, az);
    for (const sy of [-1, 1]) { const b = cone(G, .9 * s, 1.1 * s, GD, ax + sy * .7 * s, ay + 1.5 * s, az, 3); b.rotation.z = sy * Math.PI / 2; }
    const tx = x + sx * 6.6 * s, tz = z + 1.4 * s, ty = y0 + 6.4 * s;
    tcyl(G, .12, .16, 1.2, '#4a3020', tx, ty - .6, tz, 5); box(G, .5, .2, .5, '#3a2c28', tx, ty - .05, tz);
    glow.gem(tx, ty + .35, tz, .32, '#ff9a40', .95); glow.gem(tx, ty + .7, tz, .18, '#fff0c0', .95); halo(glow, tx, ty + .4, tz + .2, 1.8, 1.8, '#ff8a3a', .35);
    K.key(tx, ty + .5, tz + 1.5, '#ffa050', 16, 3, true);
  }
  halo(glow, x, hy - .4 * s, hz + 1.8 * s, 4 * s, 4 * s, '#ff9a50', .14);
}
const MAZE = (K) => {
  const { Rm, isA, glow, pool } = K, nZ = Rm.z1;
  if (isA) { for (const sx of [-1, 1]) { const x = Rm.cx + sx * 13.5, z = Rm.z1 - 3.4; bullRelief(K, x, z, 1.15, 4); } return; } // (either side of the bull king's statue)
  if (Rm.kind === 'quest') {
    const s = Rm.w >= 24 ? .85 : .72, x = offPass(K, Rm.id === 'lb_courts' ? Rm.x0 + 7 : Rm.id === 'lb_mural' ? Rm.x0 + 6 : Rm.x1 - 6, 6.2 * s);
    // (pqlook165 follow-up: set in the north wall's face, from the floor up, where the game camera sees it; raised on the rim
    // behind the wall it stood above the frame. The mural hall keeps its place: its fresco has that wall)
    if (Rm.id === 'lb_mural') bullRelief(K, x, nZ - 2.8, s, 5); else bullRelief(K, x, nZ - .4, s, .3);
    pool(glow, x, nZ + 1.5, 5, '#ffa060', .2);
  }
  // the warm / cool split: torchlight pools at the far walls' foot, cold moonlight pools in the middle of the floor
  if (!isA) for (let i = 0; i < 2; i++) { const x = Rm.cx + (i ? 1 : -1) * Rm.w * .18, z = Rm.cz + (i ? -1 : 1) * Rm.len * .15; if (onFloor(K.LY, x, z, 1)) pool(glow, x, z, 3.6, '#8aa0ff', .13); }
};

// ------------------------------------------------------------------ the grove
// a tree's silhouette beyond the walls: an oak (trunk, branches, a crown of lit clusters) or a cypress (a dark spire)
function silTree(G, x, z, s, kind, R0, L) {
  const rnd = (a, b) => a + R0() * (b - a);
  if (kind === 'cypress') {
    tcyl(G, .3 * s, .45 * s, 2.4 * s, '#4a3a28', x, 1.2 * s, z, 5);
    const h = rnd(9, 13) * s; cone(G, 1.5 * s, h, L[0], x, 1.6 * s + h / 2, z, 7); cone(G, 1.1 * s, h * .6, L[1], x - .3 * s, 2.6 * s + h * .5, z + .35 * s, 6); cone(G, .6 * s, h * .3, L[2], x - .35 * s, 2.4 * s + h * .8, z + .5 * s, 5);
    return;
  }
  const H = rnd(6, 8.5) * s;
  tcyl(G, .45 * s, .8 * s, H, '#5a4630', x, H / 2, z, 6);
  for (let i = 0; i < 3; i++) { const a = R0() * TAU, b = tcyl(G, .15 * s, .3 * s, 3 * s, '#5a4630', x + Math.sin(a) * .9 * s, H - .4 * s, z + Math.cos(a) * .9 * s, 5); b.rotation.set(Math.cos(a) * .9, 0, -Math.sin(a) * .9); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = (i ? 1.4 + R0() * 1.6 : 0) * s, y = H + (1.2 + R0() * 1.6 + (i ? 0 : 1)) * s; ball(G, (i ? 1.5 + R0() * .6 : 2) * s, L[y > H + 2.2 * s ? 2 : i % 2], x + Math.sin(a) * d, y, z + Math.cos(a) * d * .8, 0); }
}
// the game's own trees (chunks.js vegKit: the wild's oaks, holm oaks, cypresses and grand oaks, with their sway), planted
// instanced: one draw per kind for the whole realm, no collider (they stand beyond the walls, off the floor)
// (pqlook165, Roy 14.11: "invest more in the trees")
export function plantTrees(list, grp, own, gy) {
  if (!list.length) return 0;
  let kit; try { kit = vegKit(); } catch (e) { return 0; }
  const { veg, treeMat, tallMat, tall } = kit, by = {};
  for (const t of list) if (veg[t.k]) (by[t.k] ||= []).push(t);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), Cc = new THREE.Color();
  let n = 0;
  for (const [k, arr] of Object.entries(by)) {
    const mat = tall(k) ? tallMat : treeMat, im = new THREE.InstancedMesh(veg[k], mat, arr.length);
    im.customDepthMaterial = mat.userData.depth;
    arr.forEach((t, i) => { M.compose(V.set(t.x, gy(t.x, t.z) - .05, t.z), Q.setFromEuler(E.set(0, t.ry, 0)), S.set(t.s, t.s * (t.sy || 1), t.s)); im.setMatrixAt(i, M); im.setColorAt(i, Cc.setRGB(t.c, t.c, t.c)); });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.pqTrees = k; grp.add(im); own.push(im); n += arr.length;
  }
  return n;
}
export function groveFar(K, x, z, R0) { // (pqart's far land for the grove: called in place of its round crowns)
  if (K.stats) K.stats.silTrees = (K.stats.silTrees || 0) + 1;
  if (K.plant) { // (pqlook165: the game's own trees, of several kinds and sizes; tinted a little each)
    const q = R0(), k = q < .3 ? 'cypress' : q < .62 ? 'oak' : q < .9 ? 'holmoak' : 'grandoak';
    K.plant.push({ k, x, z, s: (k === 'grandoak' ? .8 : k === 'cypress' ? 1.1 : 1) * (.85 + R0() * .45), sy: k === 'cypress' ? 1 + R0() * .4 : 1, ry: R0() * TAU, c: .8 + R0() * .3 });
    return;
  }
  const s = .75 + R0() * .55, kind = R0() < .38 ? 'cypress' : 'oak';
  silTree(K.G, x, z, s, kind, R0, kind === 'cypress' ? ['#24402a', '#2e5030', '#3e6a38'] : ['#2e5228', '#3a6630', '#5e8e3e']);
}
const GROVE = (K) => {
  const { Rm, G, glow, pool, R0 } = K, nZ = Rm.z1;
  // a near rank of the game's trees just beyond the far banks (north, west) and smaller ones east: the rooms framed by forest
  if (K.plant) for (const e of K.edges(4.2)) {
    if (e.side === 's' || R0() < .35) continue;
    const dd = 2.6 + R0() * 1.4, x = e.x - e.nx * dd + (R0() - .5), z = e.z - e.nz * dd + (R0() - .5);
    if (onFloor(K.LY, x, z, -1.6)) continue;
    const q = R0(), k = e.side === 'e' ? (q < .5 ? 'cypress' : 'holmoak') : q < .25 ? 'cypress' : q < .7 ? 'oak' : 'holmoak';
    K.plant.push({ k, x, z, s: (e.side === 'e' ? .7 : 1) * (.8 + R0() * .4), sy: k === 'cypress' ? 1 + R0() * .3 : 1, ry: R0() * TAU, c: .9 + R0() * .25 });
  }
  if (Rm.id === 'gr_stream') { // the waterfall's cliff dark and wet behind white water, foam and mist at its foot
    const fx = Rm.x0 + 4, fz = nZ - 2.4;
    for (let i = 0; i < 6; i++) box(G, 2.6 + R0(), 3 + R0() * 2, 1.2, i % 2 ? '#2c3632' : '#36423c', fx + (i % 3 - 1) * 2.2, 1.6 + Math.floor(i / 3) * 3.2, fz - 2.1).rotation.y = (R0() - .5) * .3;
    for (let i = 0; i < 9; i++) { const x = fx + (R0() - .5) * 3.2, z = nZ + .4 + R0() * 1.6; ball(G, .25 + R0() * .3, '#f4fbff', x, .1, z, 0).scale.y = .4; }
    pool(glow, fx, nZ + 1, 2.6, '#ffffff', .35); pool(glow, fx, nZ + 1.4, 4.2, '#c8f4ff', .2);
    // the spring out of the west bank, feeding the stream (in place of dress.js's pale flat sheet), its foam, wet stones
    // along both banks and the light's glints on the water
    const zc = Rm.cz - 1; K.fall(Rm.x0 + .35, zc, 2.2, 4.2, zc + 1.2, Math.PI / 2);
    for (let i = 0; i < 7; i++) { const b = ball(G, .2 + R0() * .25, '#f4fbff', Rm.x0 + .9 + R0() * 1.6, .1, zc + (R0() - .5) * 2.4, 0); b.scale.y = .45; }
    for (let x = Rm.x0 + 1; x < Rm.x1 - .5; x += .9 + R0() * .8) for (const sd of [-1, 1]) { if (R0() < .45) continue; const zz = zc + Math.sin(x * .35) * .25 + sd * (1.6 + Math.sin(x * .7 + (sd > 0 ? 3 : 1)) * .22 + .15); const b = ball(G, .14 + R0() * .18, R0() < .5 ? '#3e4a40' : '#56624e', x, .06, zz, 0); b.scale.y = .5; }
    for (let i = 0; i < 8; i++) { const x = Rm.x0 + 3 + i * (Rm.w - 6) / 8; pool(glow, x, zc + Math.sin(x * .35) * .25 + (i % 2 ? .5 : -.4), .5 + (i % 3) * .2, '#ffffff', .22, .1, 10); }
    for (let j = 0; j < 6; j++) halo(glow, fx + (j - 2.5) * .6, .8 + (j % 3) * .5, nZ + .9, 1.2, .9, '#ffffff', .16);
  }
};

// ------------------------------------------------------------------ the court
export function courtFar(K, x, z, R0, near) { // (tall drowned colonnades and broken statues: pqart's far land for the court)
  if (K.stats) K.stats.farCols = (K.stats.farCols || 0) + 1;
  const { G } = K, cc = near ? '#5a7a7a' : '#3e5a5e', cap = near ? '#6a8a88' : '#4a6a6a';
  const k = R0();
  if (k < .14 && near) { const s = 1.6 + R0() * .5; box(G, 2.4 * s, 1.6 * s, 2 * s, cap, x, .8 * s, z); tcyl(G, .6 * s, .9 * s, 3.4 * s, cc, x, 3.3 * s, z, 7); ball(G, .7 * s, cc, x, 5.6 * s, z, 1); tcyl(G, .08 * s, .08 * s, 5 * s, cap, x + .9 * s, 4 * s, z + .2, 5); for (const dx of [-.3, 0, .3]) cone(G, .1 * s, .6 * s, cap, x + .9 * s + dx * s, 6.7 * s, z + .2, 4); return; }
  const h = R0() < .3 ? 3 + R0() * 3 : 9 + R0() * 6;
  tcyl(G, .7, .8, h, cc, x, h / 2, z, 8); box(G, 2, .5, 2, cap, x, .25, z);
  for (let i = 0; i < 6; i++) box(G, .1, h * .9, .1, cap, x + Math.sin(i / 6 * TAU) * .74, h * .48, z + Math.cos(i / 6 * TAU) * .74);
  if (h > 8) { box(G, 2, .6, 2, cap, x, h + .3, z); if (R0() < .6) box(G, 4.4 + R0() * 2, .9, 1.6, cc, x + (R0() - .5) * 2, h + 1, z).rotation.z = (R0() - .5) * .2; }
  for (let j = 0; j < 3; j++) cone(G, .1, 1 + R0() * 2, j % 2 ? '#3a7a62' : '#4a8a6a', x + (R0() - .5) * 1.4, .8, z + .9, 4).rotation.z = (R0() - .5) * .5;
}
// the caustic light: one additive sheet over every floor, its rippling texture scrolled (two layers in one texture's channels)
function causticTex() {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), im = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S * TAU, v = j / S * TAU;
    // a web of bright lines: where two crossed wave sums pass near zero
    const a = Math.sin(u * 2 + Math.sin(v * 3) * 1.2) + Math.sin(v * 2 + Math.sin(u * 2 + 1) * 1.3), b = Math.sin((u + v) * 3 + Math.sin(u - v) * 1.5);
    const k = (Math.max(0, 1 - Math.abs(a) * 2.2) * .8 + Math.max(0, 1 - Math.abs(b) * 3) * .45) * (.45 + .55 * Math.abs(Math.sin(u * .5 + 1) * Math.sin(v * .5 + .4))), q = Math.min(255, Math.round(k * 255));
    const o = (j * S + i) * 4; im.data[o] = q * .75; im.data[o + 1] = q; im.data[o + 2] = q * .95; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function causticSheet(LY, own, GY) {
  const p = [], u = [], CS = 2, M = 9; // (2 m cells over every room's floor; uv: metres / M)
  const cell = (x, z) => { const P = (px, pz) => { p.push(px, .07 + GY(px, pz), pz); u.push(px / M, pz / M); }; P(x, z); P(x, z + CS); P(x + CS, z + CS); P(x, z); P(x + CS, z + CS); P(x + CS, z); };
  for (const R of LY.rooms) {
    const x0 = R.shape === 'c' ? R.cx - R.r : R.x0, x1 = R.shape === 'c' ? R.cx + R.r : R.x1, z0 = R.shape === 'c' ? R.cz - R.r : R.z1, z1 = R.shape === 'c' ? R.cz + R.r : R.z0;
    for (let x = x0; x < x1; x += CS) for (let z = z0; z < z1; z += CS) if (onFloor(LY, x + CS / 2, z + CS / 2, -.6)) cell(x, z);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); geo.computeBoundingSphere();
  const tex = causticTex(), mat = new THREE.MeshBasicMaterial({ map: tex, color: '#4ab8b0', transparent: true, opacity: .42, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  own.push(geo, mat, tex); const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.userData.fx = true; m.frustumCulled = false;
  return { mesh: m, tick(t) { tex.offset.x = (t * .035) % 1; tex.offset.y = (Math.sin(t * .4) * .06 + t * .02) % 1; mat.opacity = .38 + .07 * Math.sin(t * 1.3); } };
}

// ------------------------------------------------------------------ the loom
// stars and nebulae in the void round the isle: one additive sheet, no fog (the void is the fog's colour)
function starSheet(LY, Sheet, own, R0) {
  const S = new Sheet(), V = THREE.Vector3, cols = ['#ffffff', '#fff2c0', '#c8d8ff', '#e0c8ff', '#ffd890'];
  const zA = 14, zB = LY.zEnd - 20;
  for (let i = 0; i < 900; i++) {
    const z = zB + R0() * (zA - zB), side = R0() < .5 ? -1 : 1, x = side * (14 + R0() * 60) * (R0() < .15 ? .3 : 1), y = -6 - R0() * 40;
    if (onFloor(LY, x, z, -6)) continue;
    const s = R0() < .08 ? .22 + R0() * .14 : .07 + R0() * .08, c = cols[i % cols.length], al = .5 + R0() * .5;
    S.quad(new V(x - s, y, z), new V(x, y, z - s), new V(x + s, y, z), new V(x, y, z + s), c, [al, al, al, al]);
    if (s > .2) { S.quad(new V(x - s * 3, y, z), new V(x - s * .3, y, z - s * .3), new V(x + s * 3, y, z), new V(x - s * .3, y, z + s * .3), c, [0, al * .6, 0, al * .6]); S.quad(new V(x, y, z - s * 3), new V(x + s * .3, y, z), new V(x, y, z + s * 3), new V(x - s * .3, y, z), c, [0, al * .6, 0, al * .6]); }
  }
  // nebulae: wide soft clouds of violet, blue and rose under the isle
  for (let i = 0; i < 26; i++) {
    const z = zB + R0() * (zA - zB), x = (R0() < .5 ? -1 : 1) * (18 + R0() * 40), y = -18 - R0() * 20, r = 10 + R0() * 16, c = ['#6a3aaa', '#3a4aaa', '#aa3a8a', '#5a2a8a'][i % 4];
    const n = 14, P = (a, rr) => new V(x + Math.sin(a) * rr, y, z + Math.cos(a) * rr * .7);
    for (let k = 0; k < n; k++) { const a0 = k / n * TAU, a1 = (k + 1) / n * TAU; S.quad(new V(x, y, z), P(a0, r), P(a1, r), new V(x, y, z), c, [.22, 0, 0, .22]); }
  }
  const m = S.mesh(own, true); if (m) { m.material.fog = false; m.renderOrder = -1; }
  return m;
}
const LOOM = (K) => {
  const { Rm, glow, isA, R0, GY } = K;
  // threads of fate strung across the void: from the isle's edge out to the drifting rocks, bright gold, a bead of light on each
  const n = isA ? 10 : 5;
  for (let i = 0; i < n; i++) {
    const a = R0() * TAU, ex = isA ? Rm.cx + Math.sin(a) * Rm.r : (R0() < .5 ? Rm.x0 : Rm.x1), ez = isA ? Rm.cz + Math.cos(a) * Rm.r : Rm.z1 + R0() * Rm.len;
    const ox = ex + (isA ? Math.sin(a) : Math.sign(ex - Rm.cx)) * (6 + R0() * 8), oz = ez + (R0() - .5) * 8, y0 = .2 + GY(ex, ez), y1 = -2 + R0() * 8;
    const V = THREE.Vector3, w = .07, dx = oz - ez, dz = -(ox - ex), l = Math.hypot(dx, dz) || 1;
    glow.quad(new V(ex - dx / l * w, y0, ez - dz / l * w), new V(ex + dx / l * w, y0, ez + dz / l * w), new V(ox + dx / l * w, y1, oz + dz / l * w), new V(ox - dx / l * w, y1, oz - dz / l * w), '#ffd060', [.95, .95, .5, .5]);
    glow.quad(new V(ex, y0 - w, ez), new V(ex, y0 + w, ez), new V(ox, y1 + w, oz), new V(ox, y1 - w, oz), '#ffe8a0', [.9, .9, .45, .45]);
    K.stats.threads = (K.stats.threads || 0) + 1; glow.gem(ox, y1, oz, .3, '#fff2c0', .9); glow.gem((ex + ox) / 2, (y0 + y1) / 2, (ez + oz) / 2, .14, '#ffffff', .8);
  }
};

const EXTRA = { kabeiroi: FORGE, helike: MAZE, rootbound: GROVE, starfall: LOOM };
// per room (pqart's build loop), after the quest's own build: K as pqart's, with VB (unlit vertex mesh), pool, GY, LY
export function art3Room(id, K) { EXTRA[id]?.(K); }
// per realm, after the rooms: the meshes of its own; returns { tick(t), dispose() } or null
// the grove's stream (pqlook165, Roy 14.11: "invest more in the water"): banks that wander, deep teal in its middle, light
// over the shallows, foam along both banks and ripples that run downstream (one scrolling texture), glints on it
function waterTex() {
  const W = 64, H = 32, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < H; j++) { // across: foam, shallows, deep, shallows, foam
    const v = j / (H - 1), d = Math.sin(v * Math.PI), c = mixC('#9adce0', '#1e6a7a', Math.pow(d, 1.6));
    x.fillStyle = c.getStyle(); x.fillRect(0, j, W, 1);
  }
  for (let i = 0; i < 70; i++) { const X = (r() * W) | 0, Y = 3 + ((r() * (H - 6)) | 0), L = 3 + ((r() * 9) | 0); x.fillStyle = i % 3 ? 'rgba(200,245,255,.55)' : 'rgba(255,255,255,.85)'; x.fillRect(X, Y, L, 1); if (X + L > W) x.fillRect(0, Y, X + L - W, 1); }
  for (const Y of [0, 1, H - 2, H - 1]) for (let X = 0; X < W; X++) if (r() < .8) { x.fillStyle = r() < .5 ? '#ffffff' : '#e0f8ff'; x.fillRect(X, Y + (r() < .3 ? (Y < 2 ? 1 : -1) : 0), 1, 1); }
  for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect((r() * W) | 0, (r() < .5 ? 2 : H - 4) + ((r() * 2) | 0), 2, 1); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function stream(LY, own, GY, Rm, R0) {
  const zc = Rm.cz - 1, x0 = Rm.x0 + .2, x1 = Rm.x1 - .2, p = [], u = [], idx = [], n = Math.ceil((x1 - x0) / .5);
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, w0 = 1.55 + Math.sin(x * .7 + 1) * .22 + Math.sin(x * 1.9) * .08, w1 = 1.55 + Math.sin(x * .6 + 3) * .22 + Math.sin(x * 2.3 + 1) * .08, mid = Math.sin(x * .35) * .25;
    p.push(x, .085, zc + mid - w0, x, .085, zc + mid + w1); u.push(x / 5, 1, x / 5, 0);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const tex = waterTex(), m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .93, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  own.push(g, tex, m); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.userData.fx = true; mesh.userData.pqWater = true;
  // (pq172: how fast it runs follows userData.flow, set by pq.js: a trickle before the waterwheel turns; eased, no jump)
  let ph = 0, last = null, f = 1;
  return { mesh, tick(t) { const dt = last == null ? 0 : Math.max(0, Math.min(.1, t - last)); last = t; f += ((mesh.userData.flow ?? 1) - f) * Math.min(1, dt * 1.5); ph += dt * .16 * f; tex.offset.x = (-ph) % 1; m.opacity = .6 + .33 * f; } };
}

// pq172 (Roy 14.11, the grove's way in "looks unimpressive ... invest in trees, things to click and water"): Pan's spring in the
// hall behind the door: a round pool, deep teal in its middle, foam at its rim, ripples drifting across (one mesh, one draw)
export const SPRING = { x: -3.7, dz: .5, r: 1.45 }; // (in the entry hall: x, z from its middle, radius; pqart.js dresses its rim)
function spring(own, GY, x, z, r) {
  const n = 28, p = [x, .09 + GY(x, z), z], u = [x / 5, .5], idx = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = r * (1 + Math.sin(a * 3 + 1) * .06), px = x + Math.sin(a) * rr, pz = z + Math.cos(a) * rr; p.push(px, .09 + GY(x, z), pz); u.push(px / 5, .98); idx.push(0, 1 + i, 1 + (i + 1) % n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const tex = waterTex(), m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .92, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  own.push(g, tex, m); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.userData.fx = true; mesh.userData.pqSpring = true;
  return { mesh, tick(t) { tex.offset.x = (-t * .05) % 1; } };
}

export function art3Realm(id, c) {
  const { LY, grp, own, Sheet, R0, GY, stats } = c;
  if (id === 'rootbound') {
    const Rm = LY.rooms.find((r) => r.id === 'gr_stream'); if (!Rm) return null; const st = stream(LY, own, GY, Rm, R0); grp.add(st.mesh); stats.water = true;
    const E = LY.rooms.find((r) => r.id === 'gr_arch'); if (!E) return st;
    const sp = spring(own, GY, E.cx + SPRING.x, E.cz + SPRING.dz, SPRING.r); grp.add(sp.mesh); stats.spring = true;
    return { tick(t) { st.tick(t); sp.tick(t); } };
  }
  if (id === 'anemoi') { const cs = causticSheet(LY, own, GY); cs.mesh.userData.pqCaustic = true; grp.add(cs.mesh); stats.caustic = true; return cs; }
  if (id === 'starfall') { const m = starSheet(LY, Sheet, own, R0); if (m) { m.userData.pqStars = true; grp.add(m); stats.stars = m.geometry.attributes.position.count / 6; } return null; }
  return null;
}

// ------------------------------------------------------------------ the entrances
// the plaza as irregular stones: the sites on a jittered grid (some left out: bigger stones), each stone its Voronoi cell shrunk
// by a joint, a little tilt and height of its own, laid on the land (gy), its sides sunk into it. One lit vertex-coloured mesh.
// keep(x, z) -> 0..1: the chance a stone is laid there (the rim frays), or -1: never (under the steps). Returns the mesh.
export function pavePlaza(c, x0, z0, x1, z1, keep, tones, moss) {
  const { R0, gy, own, BL } = c, SP = 1.3, sites = [];
  for (let z = z0; z <= z1; z += SP) for (let x = x0; x <= x1; x += SP) {
    if (R0() < .14) continue; // (left out: its neighbours grow into a big stone)
    sites.push([x + (R0() - .5) * SP * .8, z + (R0() - .5) * SP * .8]);
  }
  const grid = new Map(), key = (x, z) => `${Math.floor(x / SP)},${Math.floor(z / SP)}`;
  sites.forEach((s, i) => { const k = key(s[0], s[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const VM = new VMesh(), joint = .07, st = { stones: 0, sides: {}, areas: [] };
  for (let i = 0; i < sites.length; i++) {
    const [sx, sz] = sites[i], k = keep(sx, sz); if (k < 0) continue;
    if (R0() > k) { if (k > 0 && R0() < .5) BL(.14 + R0() * .2, moss, sx + (R0() - .5) * .6, .02, sz + (R0() - .5) * .6, 0).scale.y = .4; continue; }
    // the cell: a square round the site clipped by the half planes against every near site
    let poly = [[sx - 2.4, sz - 2.4], [sx + 2.4, sz - 2.4], [sx + 2.4, sz + 2.4], [sx - 2.4, sz + 2.4]];
    const gx = Math.floor(sx / SP), gz = Math.floor(sz / SP);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const j of grid.get(`${gx + a},${gz + b}`) || []) {
      if (j === i) continue; const [tx, tz] = sites[j], nx = tx - sx, nz = tz - sz, l = Math.hypot(nx, nz); if (!l) continue;
      const mx = sx + nx / 2 - nx / l * joint / 2, mz = sz + nz / 2 - nz / l * joint / 2, f = (p) => (p[0] - mx) * nx + (p[1] - mz) * nz; // (<= 0: on the site's side)
      const out = [];
      for (let q = 0; q < poly.length; q++) { const A = poly[q], B = poly[(q + 1) % poly.length], fa = f(A), fb = f(B); if (fa <= 0) out.push(A); if ((fa < 0) !== (fb < 0)) { const t = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
      poly = out; if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    // worn corners: each corner pulled a little toward the site
    poly = poly.map(([x, z]) => { const w = .06 + R0() * .1; return [x + (sx - x) * w, z + (sz - z) * w]; });
    st.stones++; st.sides[poly.length] = (st.sides[poly.length] || 0) + 1; { let A = 0; for (let q = 0; q < poly.length; q++) { const P0 = poly[q], P1 = poly[(q + 1) % poly.length]; A += P0[0] * P1[1] - P1[0] * P0[1]; } st.areas.push(Math.abs(A) / 2); }
    const tone = C(tones[(R0() * tones.length) | 0]).multiplyScalar(.82 + R0() * .32), side = tone.clone().multiplyScalar(.55);
    const h = .05 + R0() * .07, tx = (R0() - .5) * .04, tz = (R0() - .5) * .04, Y = (x, z) => gy(x, z) + h + (x - sx) * tx + (z - sz) * tz;
    const top = poly.map(([x, z]) => [x, Y(x, z), z]), ctr = [sx, Y(sx, sz), sz], edgeT = tone.clone().multiplyScalar(1.08);
    for (let q = 0; q < top.length; q++) {
      const A = top[q], B = top[(q + 1) % top.length];
      VM.tri(ctr, A, B, tone, edgeT, edgeT);
      const a0 = [A[0], gy(A[0], A[2]) - .1, A[2]], b0 = [B[0], gy(B[0], B[2]) - .1, B[2]], ox = (A[0] + B[0]) / 2 - sx, oz = (A[2] + B[2]) / 2 - sz;
      VM.quad(A, B, b0, a0, side, side, side, side, [ox, 0, oz]);
    }
  }
  const m = VM.mesh(own, false); if (!m) return null;
  // (lit by its own Lambert, not the toon bucket: the toon paint's grain would stripe every stone like brick)
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true }); own.push(lam); m.material.dispose(); m.material = lam; m.receiveShadow = true; m.userData.pqPlaza = st;
  return m;
}
// the gate seated in its ground: stepped footings round the piers, wing walls falling to rubble either side, earth and tufts
export function seatGate(c, S, gz, PX, H) {
  const { B, BL, CO, R0 } = c, rnd = (a, b) => a + R0() * (b - a);
  for (const sx of [-1, 1]) {
    const x = sx * PX;
    B(3.3, .35, 3.3, S.stone2, x, .1, gz); B(3.0, .3, 3.0, S.stone, x, .4, gz); // (the footing's two courses)
    // the wing wall: courses of blocks running out from the pier, its top falling away, ending in rubble
    for (let i = 0; i < 7; i++) {
      const wx = x + sx * (1.7 + i * 1.05), top = Math.max(.5, 3.6 - i * .5 - rnd(0, .5));
      for (let y = 0; y < top; y += .7) { const hh = Math.min(.7, top - y); if (hh < .2) break; B(1.05 - rnd(0, .08), hh - .04, 1.3, (i + Math.round(y / .7)) % 2 ? S.stone : S.stone2, wx + rnd(-.04, .04), y + hh / 2 - .05, gz - .4 + rnd(-.05, .05)); }
      if (i > 2 && R0() < .7) BL(rnd(.3, .55), S.stone2, wx + rnd(-.4, .4), .15, gz + .6 + rnd(0, .8), 0).scale.y = .6;
    }
    for (let i = 0; i < 6; i++) BL(rnd(.25, .5), i % 2 ? S.stone : S.stone2, x + sx * (9 + rnd(0, 2.5)), .12, gz + rnd(-1.2, 1.2), 0).scale.y = .55;
    // tufts and moss at the footings and along the wall's foot
    for (let i = 0; i < 9; i++) { const tx = x + sx * rnd(-.8, 8), tz = gz + rnd(.6, 1.4); for (let j = 0; j < 3; j++) { const f = CO(.07, rnd(.4, .8), j % 2 ? S.moss : '#6a8a3a', tx + rnd(-.2, .2), .2, tz + rnd(-.2, .2), 3); f.rotation.set(rnd(-.5, .5), rnd(0, 3), rnd(-.5, .5)); } }
  }
  // the steps' cheeks: two blocks either end of the flight, so it reads as built into the slope
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) B(.9, .5 + i * .25, 1.2, S.stone2, sx * (5.6 - i * .6), (.5 + i * .25) / 2, gz + 3.9 - i * 1.1);
  void H;
}
