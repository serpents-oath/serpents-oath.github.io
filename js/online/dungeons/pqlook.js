// BETA ONLINE: PARTY QUESTS, the look (Roy 14.11, pq159: "its graphics are at level 0 ... our whole game should shout 'take a
// SCREENSHOT' ... improve the whole look, sharpen details"). One layer over each quest's realm (realm.js / deeprealm.js and the
// themes), built once per run (instance.js enter), in three draw-call-cheap parts:
//   * paintFloor(): the floor's texture painted with detail per theme (grass with moss, dirt and leaf litter; basalt with
//     glowing seams; worn flagstones; drowned marble with weed and sand; violet star-stone with gold inlay) instead of one
//     colour with specks. realm.js / deeprealm.js call it for their floor texture.
//   * dressRealm(): the rooms dressed along their walls and over their floors (a forest edge of trunks, ferns, boulders and
//     canopy in the grove; rubble, slag and chains in the forge; coral and fallen marble in the court; rubble, bones and urns
//     in the maze; crystal shards and spools on the loom) and a set piece in the boss's arena. Every solid part goes into one
//     group baked by props.js bake() (one draw per material class); every glowing part into ONE additive mesh (vertex colour
//     and alpha); the drifting motes (pollen and fireflies, embers, bubbles, dust, star sparks) into ONE Points; the light
//     shafts into ONE mesh (none placed for now: seen from above they read as pale slabs). So a room gains a handful of draws, never one per prop.
//   * the mood: each room its own light and fog (the sky override and the realm's fog distances, eased as she walks from room
//     to room), and a few key lights per room (the realm's lamps: sky.js lights the nearest ones).
import * as THREE from '../../three.module.min.js';
import { box, tcyl, cone, ball } from '../../models.js';
import * as PR from '../../props.js';
import { artRealm, artLobby, hasArtLobby } from './pqart.js';

const TAU = Math.PI * 2;
const C = (c) => new THREE.Color(c);
const mix = (a, b, k) => C(a).lerp(C(b), k).getStyle();
const dark = (a, k) => C(a).multiplyScalar(k).getStyle();

// ------------------------------------------------------------------ per quest: palette, motes, moods
const LOOK = {
  rootbound: {
    floor: 'grove', motes: { n: 220, colors: ['#f0ffa0', '#fff2c0', '#c8f070', '#ffffff'], rise: .12, sway: .5, size: .16, y: [.3, 4] }, shaft: '#fff2c0',
    mood: {
      entry: { sun: '#ffe2a8', sunI: 1.35, sky: '#b8e0c8', ground: '#4a6a30', hemiI: 1.25, fog: '#b0d0a0', near: 16, far: 70, lamps: false },
      quest: { sun: '#fff0c8', sunI: 1.25, sky: '#a8d8c0', ground: '#3e5e30', hemiI: 1.2, fog: '#9cc490', near: 16, far: 70, lamps: false },
      gr_stream: { sun: '#e8f8ff', sunI: 1.15, sky: '#9ad8e0', ground: '#3a5a40', hemiI: 1.25, fog: '#90c4bc', near: 15, far: 66, lamps: false },
      gr_stones: { sun: '#ffd890', sunI: 1.3, sky: '#c0d8b0', ground: '#4a5a2c', hemiI: 1.15, fog: '#b8c890', near: 16, far: 70, lamps: false },
      gate: { sun: '#d8c0ff', sunI: .75, sky: '#8a88c0', ground: '#2e3446', hemiI: 1.05, fog: '#4a4a78', near: 10, far: 52, lamps: true },
      arena: { sun: '#ffd890', sunI: 1.15, sky: '#90c8a0', ground: '#3a5228', hemiI: 1.15, fog: '#4a6a40', near: 15, far: 64, lamps: true },
      reward: { sun: '#fff0b0', sunI: 1.35, sky: '#d0e8c0', ground: '#5a6a34', hemiI: 1.35, fog: '#d0e4b4', near: 18, far: 76, lamps: true },
    },
  },
  kabeiroi: { floor: 'forge', motes: { n: 200, colors: ['#ff9a4a', '#ffd060', '#ff5a10'], rise: .9, sway: .3, size: .12, y: [0, 6] }, shaft: '#ff8a40', lift: 1.4, tint: { arena: ['#ff6a20', .12], gate: ['#ff9a4a', .08] } },
  anemoi: { floor: 'court', motes: { n: 180, colors: ['#bff8ff', '#7af0ff', '#ffffff'], rise: .45, sway: .35, size: .12, y: [0, 5] }, shaft: '#9ff0ff', tint: { arena: ['#5ad0e0', .12] } },
  helike: { floor: 'maze', motes: { n: 150, colors: ['#ffd0a0', '#c8b8a8', '#ff7a4a'], rise: .05, sway: .25, size: .1, y: [.3, 4] }, shaft: '#ffb080', lift: 1.3, tint: { arena: ['#ff5a3a', .12], gate: ['#ff7a4a', .06] } },
  starfall: { floor: 'loom', motes: { n: 220, colors: ['#fff2c0', '#ffd890', '#f0e0ff', '#ffffff'], rise: .2, sway: .4, size: .14, y: [0, 7] }, shaft: '#ffd890', tint: { arena: ['#ffd060', .1] } },
};

// ------------------------------------------------------------------ the floor
// a 128 px tile for 8 m of floor (16 texels a metre, as the old 64 px for 4 m)
export function paintFloor(TH, kind, R0) {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  const r = () => R0(), ri = (n) => (R0() * n) | 0, px = (c, X, Y, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
  const tone = (c, a, b) => C(c).multiplyScalar(a + r() * (b - a)).getStyle();
  const blob = (c, X, Y, rad) => { for (let i = 0; i < rad * rad * 2; i++) { const a = r() * TAU, d = Math.sqrt(r()) * rad; px(c, (X + Math.sin(a) * d + S) % S | 0, (Y + Math.cos(a) * d + S) % S | 0, 2, 2); } };
  const base = TH.floor;
  // pqlook165: what this pass adds is drawn with its own generator (R1), so the realm's R0 is drawn exactly as many times as before
  // (realm.js goes on drawing the rooms' walls and props from it after the floor)
  const R1 = PR.rng(4242 + S), r1 = () => R1(), ri1 = (n) => (R1() * n) | 0, tone1 = (c, a, b) => C(c).multiplyScalar(a + r1() * (b - a)).getStyle();
  const blob1 = (c, X, Y, rad) => { for (let i = 0; i < rad * rad * 2; i++) { const a = r1() * TAU, d = Math.sqrt(r1()) * rad; px(c, (X + Math.sin(a) * d + S) % S | 0, (Y + Math.cos(a) * d + S) % S | 0, 2, 2); } };
  px(base, 0, 0, S, S);
  if (kind === 'grove') { // (calm: a few soft shades, blades catching the light, a little litter; no loud blotches)
    const moss = TH.moss || '#5a8a3a';
    px(mix(base, '#7aa044', .3), 0, 0, S, S); // (pqlook165: a lighter green under it all)
    for (let i = 0; i < 6; i++) blob(tone(mix(base, '#7aa044', .3), .9, .95), ri(S), ri(S), 8 + ri(10));
    for (let i = 0; i < 5; i++) blob(mix(base, '#9ac050', .32 + r() * .14), ri(S), ri(S), 7 + ri(9)); // (pq163: sunlit swathes, the floor not one flat dark green)
    for (let i = 0; i < 3; i++) blob1(mix(base, '#b0d060', .3), ri1(S), ri1(S), 6 + ri1(6));
    for (let i = 0; i < 5; i++) blob(mix(base, moss, .3 + r() * .2), ri(S), ri(S), 5 + ri(7));
    for (let i = 0; i < 520; i++) px(tone(mix(base, '#7aa044', .3), .9, 1.14), ri(S), ri(S), 1, 1 + ri(2)); // (blades)
    for (let i = 0; i < 90; i++) px(mix(base, '#9ac058', .45), ri(S), ri(S), 1, 2); // (the light catching them)
    for (let i = 0; i < 16; i++) px(mix(base, ['#c89a40', '#a8702a', '#d8b860'][i % 3], .6), ri(S), ri(S), 1, 1); // (leaf litter)
    for (let i = 0; i < 8; i++) px(['#f0e070', '#ffffff', '#ff9ac0', '#d0a0ff'][i % 4], ri(S), ri(S));
  } else if (kind === 'forge') {
    const BS = '#5e5854'; // (pq163: cooler basalt, so the fire's orange stands out against it; pqlook165: lighter, it read black)
    px(BS, 0, 0, S, S);
    for (let i = 0; i < 700; i++) px(tone(BS, .72, 1.3), ri(S), ri(S), 1 + ri(2), 1 + ri(2));
    for (let i = 0; i < 9; i++) blob1(tone1(BS, .86, 1.12), ri1(S), ri1(S), 8 + ri1(10)); // (plates of their own tone)
    // basalt plates: dark seams, some of them glowing
    x.fillStyle = 'rgba(0,0,0,.45)';
    for (let i = 0; i < 6; i++) { let X = ri(S), Y = ri(S); for (let k = 0; k < 40; k++) { px('rgba(0,0,0,.5)', X, Y); X = (X + (r() < .5 ? 1 : 0) + S) % S; Y = (Y + (r() < .6 ? 1 : -1 + ri(2)) + S) % S; } }
    for (let i = 0; i < 4; i++) { let X = ri(S), Y = ri(S); for (let k = 0; k < 28; k++) { px(k % 5 ? '#ff5a14' : '#ffc040', X, Y); X = (X + 1) % S; Y = (Y + (r() < .5 ? 1 : 0)) % S; } }
    for (let i = 0; i < 30; i++) px('#7a4a2a', ri(S), ri(S), 2, 1);
    for (let i = 0; i < 60; i++) px('#8a8490', ri1(S), ri1(S), 1, 1); // (ash catching the light)
  } else if (kind === 'maze') { // (pqlook165: lighter ochre flags, each its own tone, a clear joint: the floor reads)
    const MB = mix(base, '#9a7e64', .55); px(MB, 0, 0, S, S);
    for (let i = 0; i < 500; i++) px(tone(MB, .8, 1.2), ri(S), ri(S), 1 + ri(2), 1 + ri(2));
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const X = i * 16 + (j % 2) * 8, Y = j * 16, T = tone(MB, .82, 1.16); px(T, X + 1, Y + 1, 14, 14); px(mix(T, '#ffffff', .12), X + 1, Y + 1, 14, 1); for (let k = 0; k < 10; k++) px(tone(MB, .72, 1.25), X + 1 + ri(14), Y + 1 + ri(14)); }
    x.fillStyle = 'rgba(20,10,8,.55)'; for (let j = 0; j <= 8; j++) { x.fillRect(0, j * 16, S, 1); for (let i = 0; i <= 8; i++) x.fillRect(i * 16 + (j % 2) * 8, j * 16, 1, 16); }
    for (let i = 0; i < 12; i++) blob('rgba(40,20,16,.35)', ri(S), ri(S), 3 + ri(4));
    for (let i = 0; i < 16; i++) px('#8a2a20', ri(S), ri(S), 1, 1);
  } else if (kind === 'court') {
    const M = TH.marble || '#b8c4c0';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const X = i * 32, Y = j * 32; px(tone(mix(base, M, .35), .85, 1.12), X + 1, Y + 1, 30, 30); for (let k = 0; k < 40; k++) px(tone(mix(base, M, .35), .75, 1.25), X + 1 + ri(30), Y + 1 + ri(30)); }
    x.fillStyle = 'rgba(0,0,0,.35)'; for (let j = 0; j <= 4; j++) { x.fillRect(0, j * 32, S, 1); x.fillRect(j * 32, 0, 1, S); }
    for (let i = 0; i < 6; i++) blob(tone(TH.moss || '#3a6a5a', .9, 1.2), ri(S), ri(S), 3 + ri(5));
    for (let i = 0; i < 5; i++) blob('rgba(210,190,140,.35)', ri(S), ri(S), 3 + ri(4)); // (sand drifts)
    for (let i = 0; i < 10; i++) px('#e8f0e0', ri(S), ri(S), 1, 1); // (shells)
  } else if (kind === 'loom') {
    for (let i = 0; i < 700; i++) px(tone(base, .7, 1.3), ri(S), ri(S), 1 + ri(2), 1 + ri(2));
    for (let i = 0; i < 6; i++) blob(tone(TH.marble || '#6a5a8a', .7, 1), ri(S), ri(S), 4 + ri(6));
    // gold thread inlay
    for (let i = 0; i < 3; i++) { const Y = ri(S); for (let X = 0; X < S; X++) { const y = (Y + Math.round(Math.sin(X / 9 + i) * 3) + S) % S; px(X % 9 ? '#ffc858' : '#fff6d0', X, y); px('#a8742c', X, (y + 1) % S); } } // (pqlook165: brighter, a shadowed edge)
    for (let i = 0; i < 40; i++) px(i % 3 ? '#e8d8ff' : '#fff2c0', ri(S), ri(S), 1, 1);
  } else {
    for (let i = 0; i < 600; i++) px(tone(base, .75, 1.3), ri(S), ri(S), 1 + ri(3), 1 + ri(2));
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const FLOOR_M = 8; // metres the painted tile covers
export const floorKindOf = (d) => LOOK[d?.id]?.floor || null;

// ------------------------------------------------------------------ glow and shafts: one mesh each (vertex colour + alpha)
class Sheet {
  constructor() { this.p = []; this.c = []; }
  quad(a, b, c2, d, col, al = [1, 1, 1, 1]) { // corners a b c d (THREE.Vector3), col '#rgb', alpha per corner
    const k = C(col); for (const [v, A] of [[a, al[0]], [b, al[1]], [c2, al[2]], [a, al[0]], [c2, al[2]], [d, al[3]]]) { this.p.push(v.x, v.y, v.z); this.c.push(k.r, k.g, k.b, A); }
  }
  // a flat glowing disc / ring on the ground
  ring(x, y, z, r0, r1, col, al = .6, n = 24) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, V = THREE.Vector3;
      this.quad(new V(x + Math.sin(a0) * r0, y, z + Math.cos(a0) * r0), new V(x + Math.sin(a0) * r1, y, z + Math.cos(a0) * r1), new V(x + Math.sin(a1) * r1, y, z + Math.cos(a1) * r1), new V(x + Math.sin(a1) * r0, y, z + Math.cos(a1) * r0), col, r0 > 0 ? [al, 0, 0, al] : [al, al * .2, al * .2, al]);
    }
  }
  // a glowing strip on the ground from (x0, z0) to (x1, z1)
  strip(x0, z0, x1, z1, w, y, col, al = .6) {
    const a = Math.atan2(x1 - x0, z1 - z0), nx = Math.cos(a) * w / 2, nz = -Math.sin(a) * w / 2, V = THREE.Vector3;
    this.quad(new V(x0 - nx, y, z0 - nz), new V(x0 + nx, y, z0 + nz), new V(x1 + nx, y, z1 + nz), new V(x1 - nx, y, z1 - nz), col, [al, al, al * .5, al * .5]);
  }
  // a small upright glowing diamond (a gem, a flame, a rune), seen from every side (two crossed quads)
  gem(x, y, z, s, col, al = .9) {
    const V = THREE.Vector3;
    this.quad(new V(x - s, y, z), new V(x, y - s * 1.6, z), new V(x + s, y, z), new V(x, y + s * 1.6, z), col, [al, al, al, al]);
    this.quad(new V(x, y, z - s), new V(x, y - s * 1.6, z), new V(x, y, z + s), new V(x, y + s * 1.6, z), col, [al, al, al, al]);
  }
  // a shaft of light: a slanted quad from high up to the floor, bright at the top, gone at the bottom
  shaft(x, z, w, h, lean, rot, col, al = .12) {
    const V = THREE.Vector3, dx = Math.sin(rot) * lean, dz = Math.cos(rot) * lean, nx = Math.cos(rot) * w / 2, nz = -Math.sin(rot) * w / 2;
    this.quad(new V(x - nx + dx, h, z - nz + dz), new V(x + nx + dx, h, z + nz + dz), new V(x + nx * 1.6, 0, z + nz * 1.6), new V(x - nx * 1.6, 0, z - nz * 1.6), col, [al, al, 0, 0]);
  }
  mesh(own, add = true) {
    if (!this.p.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true });
    own.push(geo, mat); const m = new THREE.Mesh(geo, mat); m.userData.fx = true; m.renderOrder = 4; m.frustumCulled = false; return m;
  }
}

// ------------------------------------------------------------------ the dressing
// a room's edge points: every `step` metres along its walls, with the inward normal (rect: four sides; circle: the rim),
// leaving the doorways (south and north, the passages' width + 1) free
function edgePoints(R, step, CW = 5, last = false) {
  const out = [], half = CW / 2 + 1;
  if (R.shape === 'c') {
    const n = Math.round(TAU * R.r / step);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, sx = Math.sin(a), sz = Math.cos(a); if (Math.abs(sx * R.r) < half && (sz > 0 || !last)) continue; out.push({ x: R.cx + sx * R.r, z: R.cz + sz * R.r, nx: -sx, nz: -sz, side: sz > .3 ? 's' : sz < -.3 ? 'n' : sx < 0 ? 'w' : 'e' }); }
    return out;
  }
  for (let z = R.z0 - step / 2; z > R.z1; z -= step) { out.push({ x: R.x0, z, nx: 1, nz: 0, side: 'w' }); out.push({ x: R.x1, z, nx: -1, nz: 0, side: 'e' }); }
  for (let x = R.x0 + step / 2; x < R.x1; x += step) {
    if (Math.abs(x) > half) out.push({ x, z: R.z0, nx: 0, nz: -1, side: 's' });
    if (Math.abs(x) > half || last) out.push({ x, z: R.z1, nx: 0, nz: 1, side: 'n' });
  }
  return out;
}
// inside the room's floor, `pad` metres from its edge
function inner(R, R0, pad = 1.5) {
  if (R.shape === 'c') { const a = R0() * TAU, d = Math.sqrt(R0()) * (R.r - pad); return { x: R.cx + Math.sin(a) * d, z: R.cz + Math.cos(a) * d }; }
  return { x: R.x0 + pad + R0() * (R.w - 2 * pad), z: R.z1 + pad + R0() * (R.len - 2 * pad) };
}

// the grove's pieces
const GROVE = {
  tree(G, x, z, s, TH, R0) { // a gnarled trunk with root flares and a canopy of round leaf clusters
    const bark = TH.bark || '#5a4630', L = [TH.leaf || '#3e7a2e', TH.leaf2 || '#5e9a3a', '#4a8a34', '#2e5e24'];
    tcyl(G, .26 * s, .5 * s, 4.2 * s, bark, x, 2.1 * s, z, 7);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + R0(); const r = tcyl(G, .08 * s, .22 * s, 1.5 * s, dark(bark, .85), x + Math.sin(a) * .45 * s, .3 * s, z + Math.cos(a) * .45 * s, 5); r.rotation.set(Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1); }
    for (let i = 0; i < 2; i++) { const a = R0() * TAU; const b = tcyl(G, .07 * s, .14 * s, 1.8 * s, bark, x + Math.sin(a) * .7 * s, 3.6 * s, z + Math.cos(a) * .7 * s, 5); b.rotation.set(Math.cos(a) * .8, 0, -Math.sin(a) * .8); }
    const n = 5 + ((R0() * 3) | 0);
    for (let i = 0; i < n; i++) { const a = i / n * TAU + R0() * .6, d = (i ? .9 + R0() * .7 : 0) * s, rr = (i ? 1 + R0() * .5 : 1.5) * s; ball(G, rr, L[(i + ((x * 3) | 0)) & 3], x + Math.sin(a) * d, (4.6 + R0() * 1.1 + (i ? 0 : .8)) * s, z + Math.cos(a) * d, i ? 0 : 1); } // (the crown's middle round, the rest faceted: few triangles)
  },
  fern(G, x, z, s, TH, R0) { const c = [TH.leaf2 || '#5e9a3a', '#6aaa40', TH.leaf || '#3e7a2e']; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R0(); const f = cone(G, .14 * s, .9 * s, c[i % 3], x + Math.sin(a) * .25 * s, .4 * s, z + Math.cos(a) * .25 * s, 4); f.rotation.set(Math.cos(a) * .9, a, -Math.sin(a) * .9); } },
  bush(G, x, z, s, TH, R0) { const c = [TH.leaf || '#3e7a2e', '#4a8a34', TH.leaf2 || '#5e9a3a']; for (let i = 0; i < 3; i++) ball(G, (.55 + R0() * .3) * s, c[i], x + (R0() - .5) * s, (.4 + R0() * .3) * s, z + (R0() - .5) * s, 1); },
  boulder(G, x, z, s, TH, R0) { const b = ball(G, .8 * s, mix(TH.rock || '#8a8a6e', '#6a6a58', R0() * .5), x, .3 * s, z, 0); b.scale.set(1.3, .75, 1.05); b.rotation.y = R0() * 3; const m = ball(G, .62 * s, TH.moss || '#5a8a3a', x, .72 * s, z, 0); m.scale.set(1.25, .35, 1); },
  mushroom(G, x, z, s, glow, col) { tcyl(G, .06 * s, .08 * s, .35 * s, '#e8e0c8', x, .17 * s, z, 5); ball(G, .2 * s, col, x, .38 * s, z, 1).scale.y = .55; glow.gem(x, .42 * s, z, .1 * s, col, .5); }, // (pqlook165: a round cap, not a six-sided one)
};

// the other quests' pieces (rubble, chains, coral, bones, crystal)
function rubble(G, x, z, s, cols, R0) { for (let i = 0; i < 3; i++) { const b = box(G, (.3 + R0() * .5) * s, (.2 + R0() * .35) * s, (.3 + R0() * .5) * s, cols[i % cols.length], x + (R0() - .5) * s, .12 * s, z + (R0() - .5) * s); b.rotation.set(R0() * .4, R0() * 3, R0() * .4); } }
function column(G, x, z, h, col, cap) { tcyl(G, .42, .48, h, col, x, h / 2, z, 8); box(G, 1.1, .28, 1.1, cap, x, .14, z); box(G, 1.1, .3, 1.1, cap, x, h + .1, z); for (let i = 0; i < 6; i++) box(G, .08, h * .9, .08, dark(col, .8), x + Math.sin(i / 6 * TAU) * .44, h * .48, z + Math.cos(i / 6 * TAU) * .44); }

export function dressRealm(g, d, R) {
  const L = LOOK[d.id]; if (!L || !R?.layout) return null;
  const TH = d.theme, LY = R.layout, R0 = PR.rng(901 + d.n * 53), own = [];
  const grp = new THREE.Group(), stat = new THREE.Group(); grp.add(stat); grp.userData.pqLook = d.id;
  const glow = new Sheet(), shafts = new Sheet(), keys = [];
  const rnd = (a, b) => a + R0() * (b - a);
  const rooms = LY.rooms, lastI = rooms.length - 1, CW = 5;
  const free = (x, z, r = 1.2) => !(R.props?.arena?.pillars || []).some((p) => Math.hypot(x - p.x, z - p.z) < p.r + r);
  for (const Rm of rooms) {
    const isA = Rm.shape === 'c', last = Rm.i === lastI;
    if (d.id === 'rootbound') {
      // the forest edge: trunks and canopy just behind the wall line, ferns, bushes and mossy boulders softening its foot
      for (const e of edgePoints(Rm, isA ? 4.2 : 3.6, CW, last)) {
        const bx = e.x - e.nx * (isA ? 3.2 : 2.6), bz = e.z - e.nz * (isA ? 3.2 : 2.6), far = e.side === 'n' || e.side === 'w';
        if (far || R0() < .45) GROVE.tree(stat, bx + rnd(-.6, .6), bz + rnd(-.6, .6), rnd(.85, 1.25) * (far ? 1.1 : .8), TH, R0);
        const fx = e.x + e.nx * .4, fz = e.z + e.nz * .4;
        const k = R0(); if (k < .4) GROVE.fern(stat, fx, fz, rnd(.9, 1.4), TH, R0); else if (k < .75) GROVE.bush(stat, fx - e.nx * .3, fz - e.nz * .3, rnd(.8, 1.2), TH, R0); else GROVE.boulder(stat, fx - e.nx * .4, fz - e.nz * .4, rnd(.7, 1.1), TH, R0);
      }
      // the floor: tufts and pebbles, a few mushrooms with a faint glow, fallen logs in the big rooms
      const area = isA ? Math.PI * Rm.r * Rm.r : Rm.w * Rm.len, n = Math.round(area / 9);
      for (let i = 0; i < n; i++) { const p = inner(Rm, R0, 1.2); if (!free(p.x, p.z)) continue; if (R0() < .7) { for (let j = 0; j < 3; j++) cone(stat, .05, rnd(.25, .45), [TH.leaf2, '#7aa048', TH.moss][j], p.x + rnd(-.2, .2), .15, p.z + rnd(-.2, .2), 3).rotation.z = rnd(-.4, .4); } else { const w = rnd(.15, .3), l = rnd(.15, .3), b = ball(stat, (w + l) / 3, dark(mix(mix(TH.rock, '#6a6a58', R0()), TH.moss || '#5a8a3a', .45), .5), p.x, -.02, p.z, 1); b.scale.y = .3; b.rotation.y = R0() * 3; } } // (pqlook165: round pebbles, not little square tiles)
      for (let i = 0; i < (isA ? 10 : 4); i++) { const p = inner(Rm, R0, isA ? 3 : 1.4); if (free(p.x, p.z)) GROVE.mushroom(stat, p.x, p.z, rnd(.8, 1.4), glow, ['#c8f070', '#ffd060', '#a0e0ff'][i % 3]); }
      // light: a warm key light per room
      if (Rm.kind === 'gate') { // the mushroom ring at dusk: the ring glows violet, fireflies thicker
        glow.ring(Rm.cx, .06, Rm.cz, 3.0, 4.2, '#b090ff', .35); keys.push({ x: Rm.cx, y: 2.5, z: Rm.cz, color: '#c0a0ff', r: 12, i: 2.2, flicker: false });
      }
      if (Rm.kind === 'entry') { // the way in: two carved standing stones with a lintel of living branches, a lantern each side
        for (const sx of [-1, 1]) { box(stat, 1, 3.4, .9, TH.stone, sx * 3.6, 1.7, Rm.z0 - 3, undefined); box(stat, 1.1, .3, 1, TH.moss, sx * 3.6, 3.45, Rm.z0 - 3); for (let j = 0; j < 3; j++) glow.gem(sx * 3.6 + sx * .02, 1 + j * .7, Rm.z0 - 3 + .48, .1, '#c8f070', .7); keys.push({ x: sx * 3.6, y: 2.4, z: Rm.z0 - 3.6, color: '#fff0b0', r: 11, i: 1.8 }); }
      }
      if (Rm.kind === 'reward') { glow.ring(Rm.cx, .06, Rm.cz - 1.5, 1.6, 3.4, '#fff2a0', .3); keys.push({ x: Rm.cx, y: 3, z: Rm.cz, color: '#fff0c0', r: 14, i: 2.4, flicker: false }); }
      if (!isA && Rm.kind === 'quest') keys.push({ x: Rm.cx + rnd(-3, 3), y: 4, z: Rm.cz, color: '#fff0c8', r: 16, i: 1.4, flicker: false });
      if (isA) {
        // the heart's set piece: a ring of worn stones half lost in moss round the arena, glowing root veins from the heart tree to
        // its middle, the heart's glow and fireflies thick in the air
        const n2 = 36; for (let i = 0; i < n2; i++) { const a = i / n2 * TAU, rr = Rm.r * .82; if (!free(Rm.cx + Math.sin(a) * rr, Rm.cz + Math.cos(a) * rr, .6)) continue; const b = ball(stat, .62, mix(TH.stone, TH.floor, i % 3 ? .55 : .7), Rm.cx + Math.sin(a) * rr, .02, Rm.cz + Math.cos(a) * rr, 0); b.scale.set(1.05, .06, .66); b.rotation.y = a; } // (pqlook165: worn round stones, not square flags)
        for (let i = 0; i < 7; i++) { const a = (i / 7 - .5) * 2.2 + Math.PI, x0 = Rm.cx + Math.sin(a) * (Rm.r - .5), z0 = Rm.cz + Math.cos(a) * (Rm.r - .5); let px = x0, pz = z0; for (let k = 1; k <= 5; k++) { const t = k / 5, nx = x0 + (Rm.cx - x0) * t * .75 + Math.sin(k * 1.7 + i) * 1.2, nz = z0 + (Rm.cz - z0) * t * .75 + Math.cos(k * 1.3 + i) * 1.2; glow.strip(px, pz, nx, nz, .32 - t * .18, .05, TH.rootGlow || '#c8f070', .55 - t * .35); tcyl(stat, .12 - t * .06, .16 - t * .06, Math.hypot(nx - px, nz - pz) + .2, TH.root, (px + nx) / 2, .06, (pz + nz) / 2, 5).rotation.set(Math.PI / 2, 0, -Math.atan2(nx - px, nz - pz)); px = nx; pz = nz; } }
        glow.ring(Rm.cx, 4.5, Rm.z1 - 5, 0, 3.2, TH.rootGlow || '#c8f070', .25); // (the heart's light in the trunk, seen through the bark)
        for (let i = 0; i < 4; i++) glow.gem(Rm.cx + rnd(-1, 1), 3.5 + i * .9, Rm.z1 - 3.2, .22, '#e8ffb0', .85);
        keys.push({ x: Rm.cx, y: 5, z: Rm.z1 - 3, color: '#c8f070', r: 22, i: 3, flicker: false }, { x: Rm.cx - Rm.r * .6, y: 4, z: Rm.cz + Rm.r * .4, color: '#ffd890', r: 14, i: 1.6, flicker: false }, { x: Rm.cx + Rm.r * .6, y: 4, z: Rm.cz + Rm.r * .4, color: '#ffd890', r: 14, i: 1.6, flicker: false });
        for (const P of R.props?.arena?.pillars || []) for (let j = 0; j < 3; j++) glow.gem(P.x + Math.sin(j * 2.1) * .2, 1.2 + j * 1.1, P.z + Math.cos(j * 2.1) * .2, .14, '#c8f070', .7);
      }
    } else {
      // the other four: the walls' foot softened with the theme's debris, a few glowing accents, the key lights
      const id = d.id, rockC = [TH.rock, dark(TH.rock, .8), mix(TH.rock, TH.marble || TH.rock, .4)];
      for (const e of edgePoints(Rm, isA ? 3 : 2.6, CW, last)) {
        const fx = e.x + e.nx * .5, fz = e.z + e.nz * .5, k = R0();
        if (id === 'kabeiroi') { if (k < .5) rubble(stat, fx, fz, rnd(.8, 1.3), rockC, R0); else if (k < .7) { const s = ball(stat, rnd(.3, .5), '#2a1a14', fx, .15, fz, 0); s.scale.y = .5; glow.gem(fx, .3, fz, .12, '#ff6a20', .6); } }
        else if (id === 'helike') { if (k < .45) rubble(stat, fx, fz, rnd(.8, 1.2), rockC, R0); else if (k < .6) { tcyl(stat, .22, .3, .6, '#8a5a3a', fx, .3, fz, 6); tcyl(stat, .12, .22, .2, '#6a3a2a', fx, .7, fz, 6); } else if (k < .7) for (let j = 0; j < 3; j++) box(stat, .06, .06, rnd(.3, .6), '#e8dcc8', fx + rnd(-.3, .3), .04, fz + rnd(-.3, .3)).rotation.y = R0() * 3; }
        else if (id === 'anemoi') { if (k < .35) rubble(stat, fx, fz, rnd(.8, 1.2), [TH.marble, dark(TH.marble, .85), TH.rock], R0); else if (k < .6) for (let j = 0; j < 3; j++) cone(stat, .08, rnd(.5, 1.1), j % 2 ? TH.moss : '#4a8a6a', fx + rnd(-.3, .3), .35, fz + rnd(-.3, .3), 4).rotation.z = rnd(-.3, .3); else if (k < .7) { ball(stat, .18, '#e88a7a', fx, .12, fz, 0); glow.gem(fx, .3, fz, .08, '#7af0ff', .5); } }
        else if (id === 'starfall') { if (k < .4) { const c = cone(stat, rnd(.12, .25), rnd(.5, 1.2), mix(TH.crystal, TH.glow, .5), fx, .4, fz, 4); c.rotation.z = rnd(-.4, .4); glow.gem(fx, .7, fz, .1, '#ffe8b0', .5); } else if (k < .55) rubble(stat, fx, fz, rnd(.7, 1.1), rockC, R0); }
      }
      const tint = L.tint || {}, sc = TH.light || '#ffffff';
      if (!isA && Rm.kind === 'quest') keys.push({ x: Rm.cx, y: 4, z: Rm.cz, color: sc, r: 15, i: 1.2, flicker: false });
      if (isA) {
        // the arena's set piece: a ring inlaid in the floor (the theme's glow), and its light
        const col = TH.rootGlow || TH.light;
        glow.ring(Rm.cx, .05, Rm.cz, Rm.r * .78, Rm.r * .84, col, .4, 48); glow.ring(Rm.cx, .05, Rm.cz, Rm.r * .3, Rm.r * .33, col, .35, 32);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; glow.strip(Rm.cx + Math.sin(a) * Rm.r * .34, Rm.cz + Math.cos(a) * Rm.r * .34, Rm.cx + Math.sin(a) * Rm.r * .77, Rm.cz + Math.cos(a) * Rm.r * .77, .18, .05, col, .22); }
        if (id === 'kabeiroi') for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .26, x = Rm.cx + Math.sin(a) * (Rm.r + 1.6), z = Rm.cz + Math.cos(a) * (Rm.r + 1.6); for (let j = 0; j < 7; j++) box(stat, .22, .32, .14, '#4e4850', x, 8 - j * .34, z).rotation.y = j % 2 ? 0 : Math.PI / 2; ball(stat, .45, '#3a3438', x, 5.4, z, 0); glow.gem(x, 5.4, z, .3, '#ff6a20', .7); }
        if (id === 'helike') for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = Rm.cx + Math.sin(a) * (Rm.r + 1.4), z = Rm.cz + Math.cos(a) * (Rm.r + 1.4); if (Math.abs(Math.sin(a)) < .25) continue; column(stat, x, z, 5.5, TH.marble, dark(TH.marble, .8)); cone(stat, .2, 1, '#e8d8b8', x - .4, 5.9, z, 4).rotation.z = .9; cone(stat, .2, 1, '#e8d8b8', x + .4, 5.9, z, 4).rotation.z = -.9; }
        if (id === 'anemoi') for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, x = Rm.cx + Math.sin(a) * (Rm.r + 1.4), z = Rm.cz + Math.cos(a) * (Rm.r + 1.4); if (Math.abs(Math.sin(a)) < .25) continue; column(stat, x, z, i % 3 ? 5 : 2.4, TH.marble, dark(TH.marble, .82)); glow.gem(x, .5, z, .14, '#7af0ff', .6); }
        if (id === 'starfall') for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, x = Rm.cx + Math.sin(a) * (Rm.r + 2), z = Rm.cz + Math.cos(a) * (Rm.r + 2); const c = cone(stat, .5, rnd(2, 4), mix(TH.crystal, TH.glow, .4), x, rnd(-.5, 1), z, 4); c.rotation.z = rnd(-.3, .3); glow.gem(x, 2, z, .25, '#ffe8b0', .6); glow.strip(x, z, Rm.cx + Math.sin(a) * Rm.r * .84, Rm.cz + Math.cos(a) * Rm.r * .84, .12, 1.5, TH.thread || '#ffd060', .75); } // (pqlook165: the threads brighter)
        keys.push({ x: Rm.cx, y: 6, z: Rm.cz, color: col, r: Rm.r * 1.3, i: 2.4, flicker: false });
      }
      void tint;
    }
  }
  // pq163: the second pass (pqart.js): paths, landmarks, layered walls, the land beyond, motion, the boss's light
  let art = null; try { art = artRealm({ g, d, R, stat, glow, Sheet, own, keys, edgePoints, R0 }); } catch (e) { console.warn('[dungeons] art', e); art = null; }
  if (art) { const op = R.onPhase; R.onPhase = (ph, P) => { art.phase(ph || 0); return op?.(ph, P); }; }
  PR.bake(stat);
  const gm = glow.mesh(own, true); if (gm) grp.add(gm);
  const sm = shafts.mesh(own, true); if (sm) grp.add(sm);
  // the motes: one Points over every room
  const M = L.motes, pos = new Float32Array(M.n * 3), col = new Float32Array(M.n * 3), seed = new Float32Array(M.n);
  for (let i = 0; i < M.n; i++) { const Rm = rooms[i % rooms.length], p = inner(Rm, R0, .8); pos[i * 3] = p.x; pos[i * 3 + 1] = rnd(M.y[0], M.y[1]); pos[i * 3 + 2] = p.z; const c = C(M.colors[i % M.colors.length]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; seed[i] = R0() * 100; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // (pqlook165: each mote a soft round spark, not a square: Roy saw squares)
  const mcv = document.createElement('canvas'); mcv.width = mcv.height = 16; { const x = mcv.getContext('2d'), gr = x.createRadialGradient(8, 8, 0, 8, 8, 8); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 16, 16); }
  const mtex = new THREE.CanvasTexture(mcv); mtex.colorSpace = THREE.SRGBColorSpace;
  const pmat = new THREE.PointsMaterial({ size: M.size * 1.7, map: mtex, vertexColors: true, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  own.push(pg, pmat, mtex); const pts = new THREE.Points(pg, pmat); pts.frustumCulled = false; pts.userData.fx = true; grp.add(pts);
  const base = pos.slice();
  R.root.add(grp);
  for (const l of keys) R.lamps.push(l);

  // the mood: per room, eased
  const sky = R.sky, start = sky ? { ...sky } : null, fog0 = { near: R.fogNear, far: R.fogFar };
  let tintM = {};
  const moodOf = (Rm) => {
    if (!Rm || !start) return null;
    const am = art?.mood(Rm); if (am) { const ft = art.fogTint(Rm); if (!(ft && ft[3])) return am; if (tintM.am !== am || tintM.ft !== ft) tintM = { am, ft, m: { ...am, fog: mix(am.fog, ft[2], ft[3]), sun: mix(am.sun, ft[0], ft[3] * .6) } }; return tintM.m; } // (made once per phase)
    if (L.mood) { const m = L.mood[Rm.id] || L.mood[Rm.kind] || L.mood.quest; return m; }
    // lift: a quest whose rooms read too dark on a screen (the forge) gets more sky and sun light everywhere
    const t = (L.tint || {})[Rm.kind], lf = L.lift || 1, base = { ...start, sunI: (start.sunI || 1) * lf, hemiI: (start.hemiI || 1) * lf, near: fog0.near, far: fog0.far };
    if (!t) return base;
    return { ...base, fog: mix(start.fog, t[0], t[1]), sun: mix(start.sun, t[0], t[1] * 1.5), sunI: base.sunI * 1.1 };
  };
  const cur = start && { sun: C(start.sun), sky: C(start.sky), ground: C(start.ground), fog: C(start.fog), sunI: start.sunI, hemiI: start.hemiI, near: fog0.near, far: fog0.far };
  let first = true, t = 0;
  const api = {
    group: grp, keys,
    update(dt, heroPos) {
      t += dt;
      // the motes drift and rise, wrapping round their band
      const P = pg.attributes.position, a = P.array;
      for (let i = 0; i < M.n; i++) {
        const s = seed[i], k = i * 3; let y = a[k + 1] + M.rise * dt * (.6 + (s % 1));
        if (y > M.y[1]) y = M.y[0];
        a[k] = base[k] + Math.sin(t * .7 + s) * M.sway; a[k + 1] = y; a[k + 2] = base[k + 2] + Math.cos(t * .5 + s * 1.3) * M.sway;
      }
      P.needsUpdate = true; pmat.opacity = .75 + .2 * Math.sin(t * 2.3);
      if (gm) gm.material.opacity = .85 + .15 * Math.sin(t * 1.7);
      art?.update(dt, heroPos);
      // the room's mood
      if (!sky || !heroPos) return;
      const Rm = roomOfLY(LY, heroPos.x, heroPos.z); if (!Rm) return;
      const m = moodOf(Rm); if (!m) return;
      const k = first ? 1 : Math.min(1, dt * 1.2); first = false;
      cur.sun.lerp(C(m.sun), k); cur.sky.lerp(C(m.sky), k); cur.ground.lerp(C(m.ground), k); cur.fog.lerp(C(m.fog), k);
      cur.sunI += (m.sunI - cur.sunI) * k; cur.hemiI += (m.hemiI - cur.hemiI) * k; cur.near += ((m.near ?? fog0.near) - cur.near) * k; cur.far += ((m.far ?? fog0.far) - cur.far) * k;
      sky.sun = '#' + cur.sun.getHexString(); sky.sky = '#' + cur.sky.getHexString(); sky.ground = '#' + cur.ground.getHexString(); sky.fog = '#' + cur.fog.getHexString();
      sky.sunI = cur.sunI; sky.hemiI = cur.hemiI; if (m.lamps != null) sky.lamps = m.lamps; R.fogNear = cur.near; R.fogFar = cur.far;
    },
    dispose() { art?.dispose(); grp.removeFromParent(); grp.traverse((o) => { if (o.userData?.baked) o.geometry?.dispose(); }); for (const x of own) x.dispose?.(); for (const l of keys) { const i = R.lamps.indexOf(l); if (i >= 0) R.lamps.splice(i, 1); } if (sky && start) Object.assign(sky, start); },
  };
  return api;
}
function roomOfLY(LY, x, z) {
  for (const R of LY.rooms) { if (R.shape === 'c') { if (Math.hypot(x - R.cx, z - R.cz) < R.r + 1) return R; } else if (x > R.x0 - 1 && x < R.x1 + 1 && z < R.z0 + 1 && z > R.z1 - 1) return R; }
  return null;
}

// ------------------------------------------------------------------ the entrance in the world (lobby.js build)
// Roy 14.11: "the whole area of the entrance to the PQ looks awful, it must be improved significantly". Round the warden and
// his door: a paved plaza with a worn ring of flagstones under the gathering circle, a road of slabs toward the village, the
// gate dressed as its quest (the grove's standing stones and living arch, the forge's bronze-bound basalt, the court's
// colonnade, the maze's horned gate, the loom's golden spindles), a pair of statues, two banners in its colours, braziers with
// their flames, and the ground round it (grass and flowers, rubble, embers, shells, crystal). Built in lobby.js's group (local
// -z: the door, +z: the circle and the village), on the ground under each piece; every solid part baked into a few draws,
// every glow in one additive mesh. Returns { own, tick(dt) }.
const LOBBY = {
  rootbound: { stone: '#c8c0a4', stone2: '#a8a088', banner: '#4e8a34', emblem: '#f0e070', flame: '#c8f070', ground: ['#5a8a3a', '#6a9a40', '#4a7a2e'] },
  kabeiroi: { stone: '#4a3a34', stone2: '#3a2c26', banner: '#8a2a14', emblem: '#ffb040', flame: '#ff7a2a', ground: ['#3a2a22', '#4a3a2a', '#2a1c16'] },
  anemoi: { stone: '#b8c4c0', stone2: '#8a9a98', banner: '#1a5a6a', emblem: '#7af0ff', flame: '#7af0ff', ground: ['#c8b890', '#a8a080', '#3a6a5a'] },
  helike: { stone: '#8a7a70', stone2: '#5a4a44', banner: '#6a1a1a', emblem: '#ffd060', flame: '#ff5a3a', ground: ['#6a5a48', '#5a4a3a', '#7a6a50'] },
  starfall: { stone: '#7a6a9a', stone2: '#4a3e66', banner: '#3a2a6a', emblem: '#ffd890', flame: '#ffd890', ground: ['#5a4a7a', '#6a5a8a', '#ffd890'] },
};
export function dressLobby(g, grp, L0) {
  const d = L0.d, S = LOBBY[d.id]; if (!S) return null;
  const TH = d.theme, R0 = PR.rng(77 + d.n * 13), own = [], st = new THREE.Group(), glow = new Sheet();
  const rnd = (a, b) => a + R0() * (b - a);
  grp.updateMatrixWorld(true);
  const W = g.world, y0 = grp.position.y, cs = Math.cos(grp.rotation.y), sn = Math.sin(grp.rotation.y);
  const gy = (x, z) => { const wx = grp.position.x + x * cs + z * sn, wz = grp.position.z - x * sn + z * cs; return (W.ground(wx, wz) || 0) - y0; };
  const B = (w, h, dd, c, x, y, z) => box(st, w, h, dd, c, x, y + gy(x, z), z);
  const CY = (r0, r1, h, c, x, y, z, seg = 7) => tcyl(st, r0, r1, h, c, x, y + gy(x, z), z, seg);
  const BL = (r, c, x, y, z, det = 1) => ball(st, r, c, x, y + gy(x, z), z, det);
  const CO = (r, h, c, x, y, z, seg = 6) => cone(st, r, h, c, x, y + gy(x, z), z, seg);
  // pq163: the monumental gate and the plaza that frays into the land (pqart.js) in place of the rings and the small gate below
  let art = null; if (hasArtLobby(d.id)) try { art = artLobby({ g, d, TH, st, glow, Sheet, own, B, CY, BL, CO, gy, R0, grp }); } catch (e) { console.warn('[dungeons] lobby art', e); art = null; }
  if (!art) {
  // the plaza: rings of flagstones round the circle (local (0, 4)), worn, some missing, grass between
  for (let ring = 0; ring < 5; ring++) {
    const rr = 3 + ring * 2.2, n = Math.round(TAU * rr / 1.45);
    for (let i = 0; i < n; i++) { if (R0() < .03 + ring * .03) continue; const a = i / n * TAU + ring * .3, x = Math.sin(a) * rr, z = 4 + Math.cos(a) * rr; B(TAU * rr / n - .12, .14, 2.05, R0() < .5 ? S.stone : S.stone2, x, .02, z).rotation.y = a + rnd(-.04, .04); }
  }
  B(2.4, .18, 2.4, S.stone2, 0, .04, 4).rotation.y = Math.PI / 4; glow.ring(0, .16 + gy(0, 4), 4, .5, 1.4, S.flame, .35); // (the centre stone and its rune)
  // the road toward the village (+z), slabs in pairs
  for (let i = 0; i < 9; i++) { const z = 16 + i * 1.6; for (const sx of [-.7, .7]) B(1.2, .12, 1.3, R0() < .5 ? S.stone : S.stone2, sx + rnd(-.15, .15), .02, z).rotation.y = rnd(-.15, .15); }
  // the gate behind the warden, dressed as its quest
  const gz = -6.6;
  if (d.id === 'rootbound') {
    for (const sx of [-1, 1]) { // two great standing stones with spirals cut in them, ivy, a crown of leaves
      B(1.6, 6, 1.3, S.stone, sx * 3.4, 3, gz); B(1.7, .4, 1.4, TH.moss, sx * 3.4, 6.1, gz);
      for (let j = 0; j < 4; j++) glow.gem(sx * 3.4, 1.4 + j * 1.1, gz + .7 + gy(sx * 3.4, gz), .14, '#c8f070', .75);
      for (let j = 0; j < 5; j++) BL(rnd(.9, 1.4), [TH.leaf, TH.leaf2, '#4a8a34'][j % 3], sx * 3.4 + rnd(-1, 1), rnd(6.4, 7.6), gz + rnd(-.8, .8));
      for (let j = 0; j < 6; j++) CY(.05, .05, rnd(1, 2.4), '#4a8a34', sx * (3.4 - .8), rnd(1.5, 5), gz + .7, 4);
    }
    for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.4; BL(rnd(.8, 1.2), [TH.leaf, TH.leaf2, '#4a8a34'][i % 3], Math.sin(a) * 3.4, 6.6 + Math.cos(a) * 1.4, gz); }
    for (let i = 0; i < 6; i++) { const x = rnd(-9, 9), z = rnd(-12, -8); GROVE.tree(st, x, z, rnd(.9, 1.3), TH, R0); }
  } else if (d.id === 'kabeiroi') {
    for (const sx of [-1, 1]) { B(1.8, 6.2, 1.6, S.stone, sx * 3.4, 3.1, gz); for (const y of [1.2, 3, 4.8]) B(1.95, .3, 1.75, TH.bronze, sx * 3.4, y, gz); BL(.6, TH.bronze, sx * 3.4, 6.6, gz, 0); glow.gem(sx * 3.4, 6.6 + gy(sx * 3.4, gz), gz + .65, .3, '#ff7a2a', .8); }
    B(8.6, .9, 1.8, S.stone2, 0, 6.6, gz); for (let i = 0; i < 5; i++) CO(.25, .7, TH.bronze, -2.6 + i * 1.3, 7.3, gz, 4);
    for (let i = 0; i < 5; i++) { const x = rnd(-8, 8), z = rnd(-12, -8); B(rnd(2, 3.5), rnd(2, 5), rnd(2, 3), i % 2 ? S.stone : S.stone2, x, 1, z).rotation.y = rnd(0, 3); }
  } else if (d.id === 'anemoi') {
    for (let i = 0; i < 6; i++) { const x = -6 + i * 2.4; if (Math.abs(x) < 2) continue; column(st, x, gz, i % 3 ? 5.4 : 2.2, S.stone, S.stone2); }
    B(10, .6, 1.4, S.stone, 0, 5.8, gz); for (let i = 0; i < 6; i++) glow.gem(rnd(-5, 5), .3 + gy(0, gz + 1.5), gz + 1.5, .1, '#7af0ff', .55);
  } else if (d.id === 'helike') {
    for (const sx of [-1, 1]) { B(2, 6, 2, S.stone2, sx * 3.6, 3, gz); for (let j = 0; j < 3; j++) B(2.1, .2, 2.1, S.stone, sx * 3.6, 1 + j * 2, gz); const h = CO(.45, 2.2, '#e8d8b8', sx * 3.9, 7.2, gz, 5); h.rotation.z = -sx * .8; }
    B(9.4, 1, 2, S.stone, 0, 6.4, gz); for (let i = 0; i < 9; i++) B(.9, .2, .2, '#8a2a20', -4 + i, 6.2, gz + 1.02); // (a meander under the lintel)
  } else if (d.id === 'starfall') {
    for (const sx of [-1, 1]) { const o = CO(.8, 7, S.stone, sx * 3.6, 3.5, gz, 4); o.rotation.y = Math.PI / 4; CY(.35, .35, 1.4, TH.thread || '#ffd060', sx * 3.6, 7.4, gz, 8); glow.gem(sx * 3.6, 8.4 + gy(sx * 3.6, gz), gz, .35, '#fff2c0', .85); }
    for (let i = 0; i < 9; i++) glow.strip(-3.6, gz + .1, 3.6, gz + .1, .06, 2 + i * .55 + gy(0, gz), '#ffd060', .35);
  }
  // the statues either side of the circle, facing it
  for (const sx of [-1, 1]) {
    const x = sx * 8.5, z = 1;
    B(1.8, .6, 1.8, S.stone2, x, .3, z); B(1.4, 1.6, 1.4, S.stone, x, 1.4, z); B(1.6, .3, 1.6, S.stone2, x, 2.3, z);
    if (d.id === 'rootbound') { CY(.35, .45, 1.6, S.stone, x, 3.2, z); BL(.42, S.stone, x, 4.3, z, 0); CO(.12, .7, S.stone2, x - .25, 4.9, z, 4); CO(.12, .7, S.stone2, x + .25, 4.9, z, 4); CY(.04, .04, .9, '#c8a860', x + sx * -.5, 3.4, z + .3, 4); }
    else if (d.id === 'kabeiroi') { B(1.2, .5, .7, '#3a3438', x, 2.7, z); B(.5, .4, .5, '#3a3438', x, 3.1, z); CY(.08, .08, 1.6, '#6a4a2a', x + .3, 3.5, z, 5).rotation.z = .6; B(.5, .3, .3, TH.iron || '#3a3438', x + .8, 4.1, z); }
    else if (d.id === 'anemoi') { CY(.08, .08, 3.4, TH.marble, x, 4, z, 5); for (const dx of [-.3, 0, .3]) CO(.08, .5, TH.marble, x + dx, 5.8, z, 4); }
    else if (d.id === 'helike') { BL(.6, S.stone, x, 3, z, 0); CO(.14, .9, '#e8d8b8', x - .5, 3.5, z, 4).rotation.z = .9; CO(.14, .9, '#e8d8b8', x + .5, 3.5, z, 4).rotation.z = -.9; }
    else { CY(.15, .5, 2.2, S.stone, x, 3.5, z, 6); glow.gem(x, 4.9 + gy(x, z), z, .25, '#fff2c0', .8); }
    // a brazier in front of each
    const bx = sx * 6.2, bz = 3.2;
    CY(.18, .26, 1.1, S.stone2, bx, .55, bz, 6); CY(.5, .3, .3, TH.bronze || S.stone2, bx, 1.2, bz, 8);
    for (let j = 0; j < 3; j++) glow.gem(bx + rnd(-.15, .15), 1.55 + j * .22 + gy(bx, bz), bz + rnd(-.15, .15), .22 - j * .05, j ? S.flame : '#fff2c0', .9);
    // a banner on a tall pole
    const px = sx * 4.6, pz = -3.4;
    CY(.08, .1, 6, '#5a4630', px, 3, pz, 5); B(1.3, .08, .08, '#5a4630', px, 5.9, pz);
    B(1.2, 2.6, .06, S.banner, px, 4.55, pz); B(1.2, .14, .08, S.emblem, px, 3.3, pz); B(.36, .36, .08, S.emblem, px, 4.9, pz + .01).rotation.z = Math.PI / 4;
  }
  // the ground round it
  for (let i = 0; i < 70; i++) {
    const a = R0() * TAU, rr = rnd(13, 19), x = Math.sin(a) * rr, z = 4 + Math.cos(a) * rr;
    if (z > 14 && Math.abs(x) < 2.5) continue;
    if (d.id === 'rootbound') { if (R0() < .5) GROVE.fern(st, x, z + 0, rnd(.8, 1.2), TH, R0); else { CY(.03, .03, .3, '#4a7a2a', x, .15, z, 3); BL(.12, S.ground[i % 3] === '#5a8a3a' ? '#f0e070' : '#ff9ac0', x, .35, z, 0); } }
    else if (R0() < .6) B(rnd(.3, .7), rnd(.2, .5), rnd(.3, .7), S.ground[i % 3], x, .1, z).rotation.y = R0() * 3;
  }
  }
  st.traverse((o) => { o.castShadow = o.isMesh && (!art || o.castShadow !== false); }); // (pq163: the art's flat plaza flags keep theirs off)
  grp.add(st); PR.bake(st);
  const gm = glow.mesh(own, true); if (gm) grp.add(gm);
  let t = 0;
  return { own, tick(dt) { t += dt; art?.tick(dt); if (gm) gm.material.opacity = .8 + .2 * Math.sin(t * 3.1) * Math.sin(t * 1.7); }, dispose() { art?.dispose(); st.traverse((o) => { if (o.userData?.baked) o.geometry?.dispose(); }); for (const x of own) x.dispose?.(); } };
}
