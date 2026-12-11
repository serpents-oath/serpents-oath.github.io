// Portals to other worlds, and the realms behind them. A realm is a self-contained place the World swaps in for
// the overworld's chunks: its own ground, walls, light, fog and music. The Underworld (chapter 3) lies beyond the
// Acheron; its far gate opens onto the Island of No Return. Other portals stand sealed until later chapters.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L, TX } from './text.js';
import { t } from './i18n.js';
import { audio } from './audio.js';
import { animateRig, box, tcyl, ball, cone, mat, skull, pivot } from './models.js';
import { makeHades, makeCerberus, makeLostSoul, makeCharon, makeFerryBoat, HADES_SEAT, torus } from './cast.js';
import * as P from './props.js';
import { paintWorld } from './worldpal.js';
import { toonRamp } from './render.js';
import { storySites } from './story.js';

const TAU = Math.PI * 2;
const off = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------- the Underworld
// Local layout, north is -z: the Styx shore (z 55), the Asphodel meadow, the gate (z -6), Hades' hall (throne z -52),
// then behind the throne the stair down into Tartarus: the descent, the cavern of the Phlegethon (a channel of fire
// crossed by one bridge), the cages of stolen souls, the prison of the Titans, the arena of Kampe around the cracked
// seal, and the far gate.
const cxOf = (z) => (z < -70 && z > -146 ? 7 * Math.sin((-70 - z) / 76 * Math.PI) : 0); // Tartarus winds a little
// round 20 (Roy): one more stretch before Kampe, the prison of the Titans (z0..z1): all that lay past it moved d further down
const HALL = { z0: -146, z1: -170, d: 24 };
const LAVA = { z0: -125.5, z1: -116.5, bridge: 2.3 }, ARENA = { x: 0, z: -167 - HALL.d, r: 17 };
const UW = {
  points: {
    shore: { x: 0, z: 55 }, soul: { x: 2.2, z: 43 }, meadow: { x: 0, z: 22 }, gate: { x: 0, z: -6 }, gateFront: { x: 0, z: -.5 },
    hall: { x: 0, z: -30 }, hallCam: { x: 6, y: 8, z: -36 }, throne: { x: 0, z: -52 }, boat: { x: 3.4, z: 63 },
    door: { x: 0, z: -64 }, stair: { x: cxOf(-82), z: -82 }, ambush: { x: cxOf(-106), z: -106 }, bridge: { x: cxOf(-121), z: -121 },
    farBank: { x: cxOf(-129), z: -129 }, pit: { x: cxOf(-136), z: -136 }, chains: { x: 0, z: -150.5 }, titan: { x: -5.2, z: -159.5 },
    arenaGate: { x: 0, z: -147.5 - HALL.d }, arena: { x: ARENA.x, z: ARENA.z },
    kampe: { x: 0, z: -175 - HALL.d }, seal: { x: 0, z: -167 - HALL.d }, exit: { x: 0, z: -194 - HALL.d }, exitIn: { x: 0, z: -189 - HALL.d },
  },
  cx: cxOf,
  half(z) { // walkable half-width at z, around the centre line cx(z)
    if (z > 61) return 0;
    if (z > 42) return 9;
    if (z > 8) return 9 + 15 * smooth(42, 34, z) * smooth(2, 12, z);
    if (z > -3) return 8;
    if (z > -10) return 2.4;
    if (z > -62) return 12;
    if (z > -70) return 2.8; // the doorway behind the throne
    if (z > -94) return 4.6; // the stair down
    if (z > -146) return 4.6 + 8.4 * smooth(-94, -102, z) * smooth(-146, -139, z); // the cavern of the Phlegethon
    if (z > HALL.z1) return 4.6 + 4.4 * smooth(HALL.z0, HALL.z0 - 5, z) * smooth(HALL.z1, HALL.z1 + 5, z); // the prison of the Titans
    if (z > -150 - HALL.d) return 3.2; // the arena's gateway
    if (z > -184 - HALL.d) return Math.max(3.2, Math.sqrt(Math.max(0, ARENA.r * ARENA.r - (z - ARENA.z) ** 2)));
    if (z > -197 - HALL.d) return 3;
    return 0;
  },
};
const onPath = (x, z) => { const h = UW.half(z); return h > 0 && Math.abs(x - cxOf(z)) <= h; }; // (a closed stretch has no centre line to slip along)
// the Styx shore: ashen sand running gently down to the water, its edge wandering a little
const STYX = -.3, shoreZ = (x) => 58.4 + Math.sin(x * .45) * .5 + Math.sin(x * .17 + 1.3) * .4;
// the Phlegethon's banks wander (the lava shader draws the same curves): near bank zA(x), far bank zB(x)
const bankK = (x, s) => .55 * Math.sin(x * .41 + s * 2.1) + .3 * Math.sin(x * .97 + s * 5.3) + .18 * Math.sin(x * 2.3 + s * 1.7);
const zA = (x) => LAVA.z1 + .25 + bankK(x, 1) * .6, zB = (x) => LAVA.z0 - .25 - bankK(x, 0) * .6;
const inLava = (x, z) => z < zA(x) && z > zB(x) && Math.abs(x - cxOf(z)) > LAVA.bridge;
function uwGround(x, z) {
  const n = (Math.sin(x * .31 + z * .17) + Math.sin(x * .13 - z * .29)) * .12;
  if (z > 48) { const w = shoreZ(x); return z < w ? n + (STYX - n) * smooth(48, w, z) : STYX - 2.1 * smooth(w, w + 3.2, z); }
  // up the gate's steps onto its threshold and the tunnel floor, then down into the hall
  if (z > -10) return z < -4.2 && Math.abs(x) < 6.5 ? Math.max(n, smooth(-4.2, -5.4, z) * (.5 - .25 * smooth(-9.2, -10, z))) : n;
  if (z > -62) return Math.abs(x) < 5 && z < -47 && z > -57 ? .9 : .25;
  if (z > -70) return .25;
  if (z > -96) return .25 - 4.25 * smooth(-70, -96, z);
  // the deep: the floor of Tartarus, the fire channel cut across it
  let y = -4 + n * .8;
  if (z < LAVA.z1 + 2 && z > LAVA.z0 - 2 && Math.abs(x - cxOf(z)) > LAVA.bridge) { const a = zA(x), b = zB(x); y -= 1.6 * smooth(a + .8, a - .5, z) * smooth(b - .8, b + .5, z); }
  if (Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r) y = -4 + n * .25;
  return y;
}
// Cerberus at the gate. dog.mode: 'guard' (on his feet in the doorway), 'growl', 'calm' (down on his belly, the
// middle head stretched low to be petted, tail going), 'walk' (to dog.to {x, z, face}), 'rest' (lying aside).
// dog.look {x, z}: where the heads turn. The story (c3_hound) drives the modes.
// Roy 11.12: he lay in the cave wall (x 8.4 is rock); now he rests on open ground beside the road, 2.7 times his size (was 3.1: no spot beside the gate held him whole)
const DOG_GUARD = { x: 0, z: -1.7 }, DOG_REST = { x: 4, z: 9, face: 2.749 }, DOG_SCALE = 2.7;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function driveDog(dog, dt) {
  const m = dog.mode || 'rest', p = dog.root.position;
  let moving = false, speed = 0;
  if (m === 'walk' && dog.to) {
    const dx = dog.to.x - p.x, dz = dog.to.z - p.z, d = Math.hypot(dx, dz);
    const turn = wrapA((d > .3 ? Math.atan2(dx, dz) : dog.to.face ?? dog.root.rotation.y) - dog.root.rotation.y);
    dog.root.rotation.y += turn * (1 - Math.pow(.08, dt));
    if (d > .3) { const sp = Math.min(d, dt * 3.6 * Math.max(.25, 1 - Math.abs(turn))); p.x += Math.sin(dog.root.rotation.y) * sp; p.z += Math.cos(dog.root.rotation.y) * sp; moving = true; speed = sp / Math.max(dt, 1e-4) / 3.6; }
    else if (Math.abs(turn) < .06) dog.mode = 'rest';
  }
  // the pose itself (lying down, crouching, the trot, the heads, serpents and tail) lives with the model in cast.js
  let look = null;
  if (dog.look && m !== 'walk') look = Math.max(-.7, Math.min(.7, wrapA(Math.atan2(dog.look.x - p.x, dog.look.z - p.z) - dog.root.rotation.y)));
  dog.pose(dt, { mode: m === 'walk' && !moving ? 'guard' : m, moving, speed, look });
}
function buildUnderworld(g, portals) {
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const cols = [], lamps = [], souls = [], R = UW.points;
  // ground: vertex-coloured sheets, the shore, meadow, path, basalt hall, and the red deep of Tartarus below it.
  // The shore gets a finer sheet of its own (z 41 on) so the water's edge can wander; their seam row matches.
  const sheet = (geo, seam) => {
    const pos = geo.attributes.position, colors = [], c = new THREE.Color();
    const yAt = (x, z) => {
      const cx = cxOf(z), inside = Math.abs(x - cx) < UW.half(z) + 1, deep = z < -62;
      if (inside || z > 60) return uwGround(x, z);
      // the ground heaped up outside the path; on the camera's side (+x+z) it rises only as fast as the view clears it
      let up = deep ? 3 + hash(x, z) * 4 : 1.5 + hash(x, z) * 2.5;
      for (let k = 1; k <= 8; k++) if (onPath(x - k * .64, z - k * .64)) { up = Math.min(up, .2 + k * .85); break; }
      return uwGround(x, z) + up;
    };
    for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), cx = cxOf(z), h = UW.half(z), inside = Math.abs(x - cx) < h + 1, deep = z < -62;
    pos.setY(i, seam != null && Math.abs(z - seam) < .01 && Math.abs(x % 2) > .5 ? (yAt(x - 1, z) + yAt(x + 1, z)) / 2 : yAt(x, z));
    const r = hash(Math.round(x), Math.round(z)), ad = Math.hypot(x - ARENA.x, z - ARENA.z), w = shoreZ(x);
    if (z > w + .15 && (inside || z > 60)) c.set(z > w + 1.6 ? '#1a2426' : '#2a3431');
    else if (!inside) c.set(deep ? (r < .5 ? '#1c0f0d' : '#140b0a') : '#17141c');
    else if (z > 44 + hash(x * 3, z) * 4) c.set(z > w - 1.4 ? (r < .5 ? '#5e554c' : '#565046') : r < .3 ? '#938676' : r < .6 ? '#89796a' : '#7f7262'); // ash-pale sand (the green light greys it), darker where wet
    else if (deep && z < zA(x) + .8 && z > zB(x) - .8 && Math.abs(x - cx) > LAVA.bridge) c.set('#2a1410');
    else if (deep && z < zA(x) + 3 && z > zB(x) - 3 && Math.abs(x - cx) > LAVA.bridge + .6) c.set(r < .4 ? '#6a2c1c' : r < .7 ? '#5a2618' : '#4a2016'); // banks lit by the fire
    else if (deep && ad < ARENA.r) c.set(Math.abs(ad % 4.2 - 2.1) > 1.85 ? '#2e2426' : r < .5 ? '#5a4a48' : '#524240');
    else if (deep && z < HALL.z0 && z > HALL.z1) c.set(Math.abs(x - cx) < 1.8 ? (r < .5 ? '#3e3a4a' : '#383444') : Math.round(-z) % 6 === 3 ? '#262430' : r < .3 ? '#2e2b3a' : r < .6 ? '#34303f' : '#2a2734'); // cold slate, in courses
    else if (deep && z < -96) c.set(Math.abs(x - cx) < 1.6 ? '#4a3a3a' : r < .3 ? '#4b3029' : r < .6 ? '#56362c' : '#3f2823');
    else if (deep) c.set(Math.abs(x - cx) < 2.2 ? (r < .5 ? '#4e4244' : '#463a3c') : '#3a2c2c');
    else if (z < -10) c.set(Math.abs(x) < 2.5 ? '#5a5266' : r < .5 ? '#3e3848' : '#463f52');
    else if (Math.abs(x) < 2.2 && z < 58) c.set(r < .5 ? '#6a6474' : '#625c6c');
    else if (inside) c.set(r < .3 ? '#6f8a7a' : r < .6 ? '#647e70' : '#7a9282');
    else c.set('#17141c');
    colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, paintWorld(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }), { kind: 'rock' })); m.receiveShadow = true; root.add(m); // round 33: painted ground (worldpal.js)
  };
  const geo = new THREE.PlaneGeometry(90, 246 + HALL.d, 45, 123 + HALL.d / 2); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -82 - HALL.d / 2); sheet(geo);
  const sgeo = new THREE.PlaneGeometry(90, 44, 90, 44); sgeo.rotateX(-Math.PI / 2); sgeo.translate(0, 0, 63); sheet(sgeo, 41);
  // the Styx, black and still (see-through enough to show the sand of the shallows)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(90, 34), new THREE.MeshBasicMaterial({ color: '#0b1e22', transparent: true, opacity: .84 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, STYX, 74); root.add(water);
  // the water's edge: a pale wash that laps up the sand and back
  const fp = [], fi = [];
  for (let k = 0, x = -45; x <= 45; x += .5, k++) { const w = shoreZ(x); fp.push(x, STYX + .02, w - .14, x, STYX + .02, w + .4); if (k) fi.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2 - 1, k * 2 + 1, k * 2); }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fgeo.setIndex(fi);
  const foam = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ color: '#b4d8cc', transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide })); root.add(foam);
  // the beach: pebbles, driftwood bleached by no sun, reeds at the edge, posts where Charon ties up
  const NP = 170, peb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.13, 0), mat('#ffffff'), NP), PC = ['#4a4650', '#5c5862', '#3a3640', '#6e6a62', '#55504a'].map((q) => new THREE.Color(q));
  const q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), e3 = new THREE.Euler();
  for (let i = 0; i < NP; i++) {
    const x = (hash(i, 21) * 2 - 1) * 8.6, z = 58.6 - Math.pow(hash(i, 22), 1.6) * 10, w = shoreZ(x), zz = Math.min(z, w + .5), k = .5 + hash(i, 23) * 1.3;
    peb.setMatrixAt(i, new THREE.Matrix4().compose(v3.set(x, uwGround(x, zz) + .03, zz), q4.setFromEuler(e3.set(0, hash(i, 24) * 6, 0)), s3.set(k * 1.2, k * .55, k)));
    peb.setColorAt(i, PC[Math.floor(hash(i, 25) * PC.length)]);
  }
  peb.receiveShadow = true; root.add(peb);
  for (const [x, z, a, len, rr] of [[-6.4, 56.2, .5, 3.4, .27], [5.9, 52.8, -.9, 2.6, .22], [-3.6, 51.2, 1.9, 1.8, .14], [7.1, 57.4, .2, 2.2, .19], [-7.6, 50.8, -1.2, 1.6, .13]]) {
    const y = uwGround(x, z) + rr * .7, col = hash(x, z) < .5 ? '#8c8576' : '#7a7366';
    tcyl(stat, rr * .8, rr, len, col, x, y, z, 6).rotation.set(0, a, Math.PI / 2);
    // a stub of a branch off the bigger logs, and a log lies in her way only where it is thick
    if (len > 2) { const b = tcyl(stat, .04, .07, .9, col, x + Math.cos(a) * len * .25, y + .3, z - Math.sin(a) * len * .25, 5); b.rotation.set(.5, a, .7); }
    if (rr > .15) for (const t of [-.3, .3]) cols.push({ type: 'circle', x: x + Math.cos(a) * len * t, z: z - Math.sin(a) * len * t, r: rr + .25 });
  }
  { const x = -5.1, z = 57.2, y = uwGround(x, z); const sk = ball(stat, .2, '#b8b0a0', x, y + .08, z, 1); sk.scale.set(1, .8, 1.15); sk.rotation.y = .7; box(stat, .07, .06, .05, '#121014', x - .12, y + .13, z + .16); box(stat, .07, .06, .05, '#121014', x - .01, y + .13, z + .2); }
  const NR = 150, reed = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, 1, .05).translate(0, .5, 0), mat('#56604a'), NR), head = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, .26, .09), mat('#3b2d22'), NR);
  for (let i = 0; i < NR; i++) {
    const cl = Math.floor(i / 15), side = cl % 2 ? 1 : -1, cxr = side * (4.6 + hash(cl, 31) * 4), czr = shoreZ(cxr) - .4 + hash(cl, 32) * .9;
    const x = cxr + (hash(i, 33) - .5) * 1.6, z = czr + (hash(i, 34) - .5) * 1.2, h = .7 + hash(i, 35) * .9, y = uwGround(x, z);
    q4.setFromEuler(e3.set((hash(i, 36) - .5) * .35, 0, (hash(i, 37) - .5) * .35));
    reed.setMatrixAt(i, new THREE.Matrix4().compose(v3.set(x, y - .05, z), q4, s3.set(1, h, 1)));
    const top = new THREE.Vector3(0, h - .05, 0).applyQuaternion(q4).add(v3);
    head.setMatrixAt(i, new THREE.Matrix4().compose(top, q4, s3.set(hash(i, 38) < .4 ? 1 : 0, 1, 1)));
  }
  root.add(reed, head);
  for (const [x, dz] of [[2, .5], [4.9, .8]]) { const z = shoreZ(x) + dz; tcyl(stat, .11, .14, 1.7, '#2c2018', x, STYX + .55, z, 6); cols.push({ type: 'circle', x, z, r: .2 }); }
  // walls of piled basalt along both sides (the hall and above; Tartarus gets its own below)
  for (let z = 60; z > -60; z -= 3.2) {
    if (z < -3 && z > -10) continue; // the gate's own rock walls in its doorway
    const h = Math.max(UW.half(z), UW.half(z + 1.6), UW.half(z - 1.6)) || 8;
    for (const sx of [-1, 1]) {
      const r = 2 + hash(z, sx) * 2.2, b = ball(stat, r, hash(sx, z) < .5 ? '#2c2932' : '#36323e', sx * (h + r * .7), r * .5, z, 1);
      b.scale.y = .8 + hash(z * 3, sx) * .7;
      const wc = { type: 'circle', x: b.position.x, z, r: r * .9 }; cols.push(wc); // her body stops at the rock, not her middle at the path's edge
      // the camera looks in from +x: the wall on that side is a low rubble bank, its big rocks set back, so she never
      // vanishes behind them when she walks along it
      if (sx > 0) { b.position.x += r * .6; wc.x = b.position.x; b.scale.y *= .6; for (const dz of [-.8, .8]) { const q = 1.1 + hash(z + dz, 7) * .7, s = ball(stat, q, hash(z, dz) < .5 ? '#2c2932' : '#36323e', h + q * .55, q * .3, z + dz, 1); s.scale.y = .7; cols.push({ type: 'circle', x: s.position.x, z: z + dz, r: q * .9 }); } }
    }
  }
  // asphodel: pale stalks and flowers across the meadow (instanced)
  const N = 260, stalk = new THREE.InstancedMesh(new THREE.BoxGeometry(.04, .5, .04), mat('#9aa89a'), N), bloom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.09, 0), mat('#f2eedc', { emissive: '#3a3a30' }), N);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const z = 8 + hash(i, 1) * 38, w = UW.half(z) - .8, x = (hash(i, 2) * 2 - 1) * w; // (none on the sand)
    if (Math.abs(x) < 2.4) { stalk.setMatrixAt(i, m4.makeScale(0, 0, 0)); bloom.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
    const y = uwGround(x, z);
    stalk.setMatrixAt(i, m4.makeTranslation(x, y + .25, z)); bloom.setMatrixAt(i, m4.makeTranslation(x, y + .52, z));
  }
  root.add(stalk, bloom);
  // green torches along the path and in the hall
  const torch = (x, z, h = 2.2, fire = false) => {
    const y = uwGround(x, z);
    tcyl(stat, .09, .12, h, '#2a2630', x, y + h / 2, z, 6); tcyl(stat, .22, .12, .22, '#3a3640', x, y + h + .05, z, 7);
    const f = cone(root, .14, .5, fire ? '#ffb04a' : '#7dffa8', x, y + h + .4, z, 5, { basic: true }); f.userData.flame = true;
    lamps.push({ x, y: y + h + .5, z, color: fire ? '#ff8a3a' : '#6dff9e', r: 13, i: 2.6 });
    cols.push({ type: 'circle', x, z, r: .25 });
    return f;
  };
  const flames = [];
  for (const z of [50, 38, 26, 14, 4]) for (const sx of [-1, 1]) flames.push(torch(sx * 3.4, z));
  // Charon's boat at the landing, its line made fast to the nearer post; he waits tying it off (see charonTick)
  const boat = new THREE.Group(); boat.position.set(R.boat.x, STYX - .25, R.boat.z); boat.rotation.y = .3; root.add(boat);
  const ferry = makeFerryBoat(); boat.add(ferry.root); ferry.moor(new THREE.Vector3(2, STYX + 1, shoreZ(2) + .5));
  const charon = makeCharon(); charon.root.position.set(0, .25, -.95); boat.add(charon.root);
  Object.assign(charon, { boat: ferry, mode: 'tie', anim: { moving: false } });
  { const lp = ferry.lantern.getWorldPosition(new THREE.Vector3()); lamps.push({ x: lp.x, y: lp.y, z: lp.z, color: '#9fd08a', r: 11, i: 2.2 }); }
  // the lost souls drifting by the path
  for (let i = 0; i < 7; i++) {
    const s = makeLostSoul(), z = i === 0 ? R.soul.z : 46 - i * 5.5, x = i === 0 ? R.soul.x + 1.4 : (i % 2 ? -1 : 1) * (4.5 + hash(i, 9) * 4);
    s.root.position.set(x, uwGround(x, z), z); s.root.rotation.y = i === 0 ? -Math.PI / 2 : hash(i, 3) * TAU; root.add(s.root);
    souls.push({ rig: s, anim: { moving: false }, home: { x, z }, ph: hash(i, 7) * 6 });
  }
  // the gate, and Cerberus asleep beside it
  const gate = P.makeUnderworldGate(); gate.root.position.set(R.gate.x, 0, R.gate.z); root.add(gate.root);
  // the prop is a solid facade; carve a walkway through its middle (blocked() holds it shut until the obol opens it)
  cols.push(...P.collidersToWorld(gate).filter((c) => !(c.type === 'box' && Math.abs(c.x - R.gate.x) < .01)));
  for (const sx of [-1, 1]) {
    cols.push({ type: 'box', x: R.gate.x + sx * 4.4, z: R.gate.z - 1.4, hw: 2.3, hd: 1.6, rot: 0 });
    cols.push({ type: 'box', x: R.gate.x + sx * 5.7, z: R.gate.z - 4.8, hw: 3.9, hd: 2.2, rot: 0 });
  }
  const gl = gate.light ? gate.light.getWorldPosition(new THREE.Vector3()) : null; if (gl) lamps.push({ x: gl.x, y: gl.y, z: gl.z, color: '#6dff9e', r: 16, i: 3 });
  // Cerberus, a giant, stands guard in the doorway until V wins him over (story beat c3_hound); then he lies aside
  const dog = makeCerberus(), calm = g.story?.done?.has('c3_hound') || g.story?.done?.has('c3_gate');
  dog.root.scale.setScalar(DOG_SCALE); root.add(dog.root);
  if (calm) { dog.root.position.set(DOG_REST.x, 0, DOG_REST.z); dog.root.rotation.y = DOG_REST.face; dog.mode = 'rest'; }
  else { dog.root.position.set(DOG_GUARD.x, 0, DOG_GUARD.z); dog.root.rotation.y = 0; dog.mode = 'guard'; }
  dog.guardAt = DOG_GUARD; dog.restAt = DOG_REST;
  for (const t of [-2.6, 0, 2.6]) cols.push({ type: 'circle', x: DOG_REST.x + Math.sin(DOG_REST.face) * t, z: DOG_REST.z + Math.cos(DOG_REST.face) * t, r: 2.1 }); // (his whole length, not one circle)
  // Hades' hall: basalt columns, braziers, the throne on its dais
  for (let z = -16; z >= -60; z -= 8) for (const sx of [-1, 1]) {
    tcyl(stat, .55, .65, 7, '#2e2a36', sx * 9.5, 3.5, z, 8); box(stat, 1.5, .4, 1.5, '#3a3542', sx * 9.5, 7.1, z);
    cols.push({ type: 'circle', x: sx * 9.5, z, r: .75 });
  }
  box(stat, 10, .9, 10, '#2a2630', 0, .45, -52); box(stat, 11, .45, 11, '#221f28', 0, .22, -52);
  // the throne: black basalt heaped with skulls, built to his seat (HADES_SEAT is in his rig units, so the group takes
  // his scale): seat and armrests with a skull under each hand, a high back banked with skulls above his head, spires
  // either side, a horned skull with burning eyes on top, skulls piled round its feet
  const HS = HADES_SEAT, TZ = -52.6, th = new THREE.Group(); th.position.set(0, .9, TZ); th.scale.setScalar(HS.scale); stat.add(th);
  const BAS = '#1e1c24', BAS2 = '#2b2733', BONE = '#cfc8b8', BONE2 = '#b3aa96', [az0, az1] = HS.armZ, azc = (az0 + az1) / 2, ad = az1 - az0, BZ = az0 - .1;
  const bones = (x, y, z, s, ry = 0) => { const k = skull(th, s, hash(x * 7, y + z) < .5 ? BONE : BONE2); k.position.set(x, y, z); k.rotation.set((hash(x, y * 3) - .5) * .5, ry + (hash(y, x * 3) - .5) * .7, (hash(x * 5, z) - .5) * .5); return k; };
  box(th, HS.armX * 2 - .1, HS.seat, ad, BAS, 0, HS.seat / 2, azc); box(th, HS.armX * 2 - .2, .06, ad - .08, '#3a2450', 0, HS.seat + .02, azc + .03);
  box(th, HS.armX * 2 + .34, 3, .26, BAS, 0, 1.5, BZ - .13); box(th, HS.armX * 2 - .04, 1.5, .03, '#2a1a36', 0, 1.15, BZ + .01);
  for (const sx of [-1, 1]) {
    box(th, .22, HS.armY, ad, BAS, sx * HS.armX, HS.armY / 2, azc); box(th, .28, .06, ad + .08, BAS2, sx * HS.armX, HS.armY + .02, azc);
    bones(sx * HS.armX, HS.armY - .1, az1 + .04, 1.9);
    for (let i = 0; i < 4; i++) bones(sx * (HS.armX + .12), .13 + (i % 2) * .22, az0 + .14 + i * .26, 1.5, sx * Math.PI / 2);
    box(th, .3, 3.5, .3, BAS2, sx * (HS.armX + .33), 1.75, BZ - .12); cone(th, .2, .6, BAS2, sx * (HS.armX + .33), 3.8, BZ - .12, 4);
    bones(sx * (HS.armX + .33), 3.42, BZ + .06, 1.8);
    for (let i = 0; i < 8; i++) { const a = hash(i, sx) * Math.PI - Math.PI / 2, rr = .2 + hash(sx, i) * .4, up = i > 5; bones(sx * (HS.armX + .4 + Math.cos(a) * rr * (up ? .3 : .6)), up ? .27 : .09, az1 - .15 + Math.sin(a) * rr * (up ? .5 : 1), 1.5 + hash(i * 3, sx) * .4, sx * .6); }
  }
  // skulls banked up the back above his head and down its edges
  for (let r = 0, y = 1.72; y < 3.0; r++, y += .2) for (let x = -HS.armX - .06 + (r % 2) * .11; x <= HS.armX + .07; x += .22) bones(x + (hash(x * 3, y) - .5) * .04, y, BZ + .05 + hash(y, x) * .03, 1.5 + hash(x, y) * .25);
  for (let y = .95; y < 1.7; y += .2) for (const sx of [-1, 1]) bones(sx * (HS.armX + .02), y, BZ + .06, 1.5);
  for (let i = 0; i < 5; i++) { const x = (i - 2) * .26, h = i === 2 ? .2 : .5 - Math.abs(i - 2) * .08; cone(th, .09, h, BAS2, x, 3.0 + h / 2 + (i === 2 ? 0 : .02), BZ - .12, 4); }
  { const crown = bones(0, 3.16, BZ + .04, 4.4); crown.rotation.set(-.1, 0, 0);
    for (const sx of [-1, 1]) { box(crown, .05, .03, .02, '#c9a4ff', sx * .11, .035, .265, { basic: true, noShadow: true });
      let p = pivot(crown, sx * .26, .12, -.04); p.rotation.set(-.2, 0, -sx * 1.2);
      for (let i = 0; i < 4; i++) { tcyl(p, .07 - i * .015, .09 - i * .015, .2, i < 2 ? '#3a3840' : '#8a8690', 0, .09, 0, 5); p = pivot(p, 0, .18, 0); p.rotation.set(-.12, 0, sx * (.5 + i * .12)); } } }
  lamps.push({ x: 0, y: .9 + 3.2 * HS.scale, z: TZ + BZ * HS.scale + .4, color: '#b07aff', r: 8, i: 1.4 });
  // a cold rim light either side just behind him, so the dark lord reads against his dark throne from across the hall
  for (const sx of [-1, 1]) lamps.push({ x: sx * (HS.armX + .9) * HS.scale, y: .9 + 2.2 * HS.scale, z: TZ - .2 * HS.scale, color: '#8fb0ff', r: 7, i: 1.7, flicker: false });
  const seatCol = { type: 'box', x: 0, z: TZ + (az0 + az1 + .1) / 2 * HS.scale, hw: (HS.armX + .12) * HS.scale, hd: (az1 + .1 - az0) / 2 * HS.scale, rot: 0 };
  cols.push(seatCol, { type: 'box', x: 0, z: TZ + (BZ - .14) * HS.scale, hw: (HS.armX + .5) * HS.scale, hd: .2 * HS.scale, rot: 0 });
  for (const sx of [-1, 1]) flames.push(torch(sx * 4, -47.5, 1.4));
  for (const z of [-20, -36]) for (const sx of [-1, 1]) flames.push(torch(sx * 7, z, 1.8));
  const hades = makeHades({ seated: true }); hades.root.position.set(0, .9, TZ); root.add(hades.root); // (the seat's collider holds his place)
  // ---------------- Tartarus, behind the throne
  // the doorway: two pillars and a lintel with a glowing glyph, red light rising from the stair below
  // (no lintel: anything tall over the path would hide her from the high camera)
  for (const sx of [-1, 1]) {
    tcyl(stat, .6, .75, 3.6, '#241c22', sx * 3.5, 1.8 + .25, -63, 8); tcyl(stat, .8, .5, .45, '#2e2428', sx * 3.5, 3.9 + .25, -63, 8);
    const f = cone(root, .32, .8, '#ffb04a', sx * 3.5, 4.6 + .25, -63, 6, { basic: true }); f.userData.flame = true; flames.push(f);
    lamps.push({ x: sx * 3.5, y: 5, z: -63, color: '#ff8a3a', r: 14, i: 2.6 });
  }
  lamps.push({ x: 0, y: 1.2, z: -70, color: '#ff6a2a', r: 15, i: 2.6 });
  for (const z of [-75, -83, -91]) for (const sx of [-1, 1]) flames.push(torch(cxOf(z) + sx * 4.1, z, 2, true));
  // the rock walls of the deep: rubble heaped along every edge of the path (any shape, the arena's circle too)
  const RK = ['#2a1a1a', '#3a2420', '#24161a', '#33201c'], RKC = ['#22202a', '#2c2834', '#1e1c26', '#282430']; // (colder in the Titans' hall)
  for (let z = -61.2; z > -200 - HALL.d; z -= 2.2) for (let x = -43; x < 43; x += 2.2) {
    const jx = x + (hash(x, z) - .5) * 1.2, jz = z + (hash(z, x) - .5) * 1.2;
    if (onPath(jx, jz) || jz > -61) continue;
    let near = 0;
    for (const rr of [.9, 1.8, 2.7]) { for (let k = 0; k < 8 && !near; k++) { const a = k / 8 * TAU; if (onPath(jx + Math.sin(a) * rr, jz + Math.cos(a) * rr)) near = rr; } if (near) break; }
    if (!near) continue;
    const r = near * .8 + hash(jx * 3, jz) * .8, gy = uwGround(jx, jz);
    // rubble between the path and the camera (which looks in from +x+z) stays low, and grows no spires
    const camSide = onPath(jx - near * .75, jz - near * .75) || onPath(jx - near, jz);
    const cold = jz < HALL.z0 + 1 && jz > HALL.z1 - 1;
    const b = ball(stat, r, (cold ? RKC : RK)[Math.floor(hash(jz, jx * 2) * 4) % 4], jx, gy + r * .35, jz, 1); b.scale.y = camSide ? .55 + hash(jx, jz * 5) * .3 : .9 + hash(jx, jz * 5) * .9;
    if (r > near - .6) cols.push({ type: 'circle', x: jx, z: jz, r: r * .85 }); // only the rubble that reaches the path
    if (hash(jx * 7, jz) < .16 && jz < -70 && !camSide) cone(stat, .45 + hash(jx, jz) * .5, 3 + hash(jz, jx) * 5, cold ? '#201e28' : '#2a1818', jx, gy + 1.6, jz, 5);
  }
  // the Phlegethon: a river of fire across the cavern, one stone bridge over it. A shader paints it in the game's
  // chunky pixels: molten swirls drifting slowly down the channel, white-hot veins, plates of black crust riding on it
  // (more of them toward the banks) with glowing seams and cracks, and a dark cooled rim where it meets the rock
  const lavaT = { value: 0 }, lavaZ = (LAVA.z0 + LAVA.z1) / 2, lmat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  lmat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = lavaT;
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = `uniform float uT; varying vec3 vW;
float lh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ln(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(lh(i), lh(i + vec2(1., 0.)), f.x), mix(lh(i + vec2(0., 1.)), lh(i + vec2(1., 1.)), f.x), f.y); }
float lf(vec2 p) { return ln(p) * .55 + ln(p * 2.03 + 7.1) * .3 + ln(p * 4.1 + 3.3) * .15; }
float bk(float x, float s) { return .55 * sin(x * .41 + s * 2.1) + .3 * sin(x * .97 + s * 5.3) + .18 * sin(x * 2.3 + s * 1.7); }
` + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );
  vec2 q = floor(vW.xz * 5.) / 5.;
  float d = min(${(LAVA.z1 + .25).toFixed(2)} + bk(q.x, 1.) * .6 - q.y, q.y - (${(LAVA.z0 - .25).toFixed(2)} - bk(q.x, 0.) * .6));
  if (d < -.7) discard;
  vec2 fl = vec2(q.x * .3 - uT * .16, q.y * .9);
  float m = lf(fl + vec2(lf(fl * .6 + vec2(uT * .04, 0.)) * 1.8, lf(fl * .9 + 3.) * .4));
  float vein = pow(1. - abs(lf(fl * vec2(1.2, 2.2) + 4.) * 2. - 1.), 9.);
  float plate = lf(vec2(q.x * .3 - uT * .1, q.y * .6) + 11.), ct = .6 - .38 * smoothstep(2.6, 0., d);
  float crust = step(ct, plate), seam = smoothstep(ct - .06, ct, plate) * (1. - crust);
  // (linear colours: the renderer writes sRGB, so these come out deep and saturated)
  vec3 col = mix(vec3(.2, .01, .002), vec3(.85, .1, .006), smoothstep(.28, .62, m));
  col = mix(col, vec3(1., .36, .025), smoothstep(.58, .8, m));
  col = mix(col, vec3(1., .78, .32), vein * .8);
  vec3 cr = mix(vec3(.012, .005, .004), vec3(.035, .012, .008), ln(q * 3.));
  cr = mix(cr, vec3(.8, .07, .004), pow(1. - abs(ln(q * 2.2 + 20.) * 2. - 1.), 16.) * .9);
  col = mix(col, cr, crust); col = mix(col, vec3(1., .26, .012), seam);
  col = mix(col, vec3(.01, .004, .003), smoothstep(.4, 0., d));
  col *= .85 + .15 * sin(uT * 1.3 + q.x * .3 + q.y * .8);
  diffuseColor.rgb = col;`);
  };
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(90, LAVA.z1 - LAVA.z0 + 5), lmat);
  lava.rotation.x = -Math.PI / 2; lava.position.set(0, -4.9, lavaZ); root.add(lava);
  // cooled rock broken along both banks, half sunk in the fire
  for (let dx = -13; dx <= 13; dx += .9) for (const [zf, s] of [[zA, 1], [zB, -1]]) {
    const x = cxOf(lavaZ) + dx + (hash(dx, s) - .5) * .5, z = zf(x) + s * (.1 + hash(dx * 3, s) * .45);
    if (Math.abs(x - cxOf(z)) < LAVA.bridge + .9 || !onPath(x, z) || hash(s, dx) < .25) continue;
    const q = .22 + hash(dx * 7, s) * .38, b = ball(stat, q, hash(dx, s * 5) < .5 ? '#2a1614' : '#3a1e18', x, Math.max(-4.95, uwGround(x, z)) + q * .2, z, 0);
    b.scale.set(1.3, .45 + hash(s, dx * 2) * .35, 1);
  }
  for (const dx of [-11, 0, 11]) lamps.push({ x: cxOf(lavaZ) + dx, y: -3, z: lavaZ, color: '#ff6a2a', r: 20, i: 3.2 });
  const bcx = cxOf(lavaZ), bridge = new THREE.Group(); bridge.position.set(bcx, 0, lavaZ); stat.add(bridge);
  bridge.rotation.y = Math.atan2(cxOf(LAVA.z1) - cxOf(LAVA.z0), LAVA.z1 - LAVA.z0);
  const bl = LAVA.z1 - LAVA.z0 + 2.6;
  box(bridge, LAVA.bridge * 2 + .2, .55, bl, '#3e3230', 0, -4.25, 0); box(bridge, LAVA.bridge * 2 - .6, .56, bl - .4, '#4a3c3a', 0, -4.24, 0);
  for (const sx of [-1, 1]) {
    box(bridge, .35, .45, bl, '#2a2022', sx * (LAVA.bridge + .05), -3.75, 0);
    for (const dz of [-5, 0, 5]) { tcyl(bridge, .2, .26, 1.1, '#2a2022', sx * (LAVA.bridge + .05), -3.45, dz, 6); ball(bridge, .2, '#3a2c2c', sx * (LAVA.bridge + .05), -2.85, dz, 0); }
  }
  // the cages: the souls stolen from the Asphodel, hung up in iron, their light drawn off toward the arena
  const caged = [], cageAt = [{ x: cxOf(-131) - 9.5, z: -131 }, { x: cxOf(-138) - 8.2, z: -138.5 }, { x: cxOf(-134) + 9.6, z: -134 }];
  for (const c of cageAt) {
    const y = uwGround(c.x, c.z);
    tcyl(stat, 1.35, 1.45, .3, '#2a2226', c.x, y + .15, c.z, 12); tcyl(stat, 1.3, 1.2, .25, '#2a2226', c.x, y + 3.35, c.z, 12);
    cone(stat, 1.25, .8, '#221c20', c.x, y + 3.85, c.z, 12);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; box(stat, .09, 3.1, .09, '#3c3438', c.x + Math.sin(a) * 1.22, y + 1.8, c.z + Math.cos(a) * 1.22); }
    box(stat, .12, 7, .12, '#2a2226', c.x, y + 7.6, c.z);
    cols.push({ type: 'circle', x: c.x, z: c.z, r: 1.5 });
    const s = makeLostSoul(); s.root.position.set(c.x, y + .5, c.z); s.root.rotation.y = hash(c.x, c.z) * TAU; root.add(s.root);
    caged.push({ rig: s, anim: { moving: false }, home: { x: c.x, y: y + .5, z: c.z }, ph: hash(c.z, c.x) * 6, free: 0 });
    lamps.push({ x: c.x, y: y + 1.6, z: c.z, color: '#9fffd8', r: 8, i: 1.6 });
  }
  // the stream: motes of soul-light drifting from each cage, through the gateway, into the seal at the arena's heart
  // (past the Titan's hand in the prison on the way: the light that stirs its fingers)
  const SEAL = R.seal, paths = cageAt.map((c) => [c, { x: cxOf(-141), z: -141 }, { x: 0, z: -148 }, { x: R.titan.x + 2.6, z: R.titan.z + 1 }, { x: 0, z: HALL.z1 + 1 }, { x: 0, z: -148 - HALL.d }, { x: SEAL.x, z: SEAL.z + 2.5 }, { x: SEAL.x, z: SEAL.z }]);
  const plen = paths.map((pp) => { const L = [0]; for (let i = 1; i < pp.length; i++) L.push(L[i - 1] + Math.hypot(pp[i].x - pp[i - 1].x, pp[i].z - pp[i - 1].z)); return L; });
  const NM = 80, motes = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, .2, .2), new THREE.MeshBasicMaterial({ color: '#b4ffdc' }), NM);
  motes.frustumCulled = false; root.add(motes);
  const mote = Array.from({ length: NM }, (_, i) => ({ p: i % 3, t: hash(i, 4) }));
  // the prison of the Titans: a hall of cold slate where chains as thick as tree trunks come down out of the dark into
  // the floor, and out of a crack in it one stone hand, big as a house, still cuffed at the wrist. Its fingers stir
  // as the stolen light streams past (realm.titan.twitch), and everything solid here has a collider
  const TI = R.titan, tgy = uwGround(TI.x, TI.z), _d = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _q90 = new THREE.Quaternion();
  const chainLine = (a, b, k = .42, c = '#3a3642') => { // torus links from a to b, every other one turned a quarter
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const n = Math.max(2, Math.round(_d.length() / (k * 1.5)));
    const u = _d.clone().normalize(); _q.setFromUnitVectors(_y, u); _q90.setFromAxisAngle(u, Math.PI / 2);
    for (let i = 0; i <= n; i++) { const f = i / n, m = torus(stat, k, k * .3, c, a[0] + _d.x * f, a[1] + _d.y * f, a[2] + _d.z * f); m.scale.set(1, 1.4, 1); m.quaternion.copy(_q); if (i % 2) m.quaternion.premultiply(_q90); }
  };
  const anchor = (x, z) => { const y = uwGround(x, z); tcyl(stat, .62, .78, .4, '#2a2830', x, y + .2, z, 8); torus(stat, .36, .1, '#5a4a32', x, y + .52, z).rotation.x = Math.PI / 2; cols.push({ type: 'circle', x, z, r: .75 }); return y + .55; };
  // the great chains: down from the dark along the left wall and at the far corners, each into its ring in the floor
  for (const [x, z] of [[-7.6, -151.5], [-8, -165.5], [7.4, -167.5]]) { const y = anchor(x, z); chainLine([x + (x < 0 ? -1.2 : 1.2), y + 15, z - .6], [x, y, z], .5); }
  const titan = pivot(root, TI.x, tgy, TI.z); titan.rotation.y = .75; // the palm half-turned to the path and the camera
  { const ST = '#5c5a68', SD = '#4a4856';
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = .45 + hash(i, 3) * .5; ball(stat, q, i % 2 ? '#24222c' : '#2e2b36', TI.x + Math.sin(a) * 2, tgy + q * .3, TI.z + Math.cos(a) * 2, 0).scale.y = .55; } // the broken floor round the crack
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .4, c = box(stat, .14, .05, 1.6 + hash(i, 9) * 1.4, '#a8b4ff', 0, 0, 0, { basic: true, noShadow: true }); c.position.set(TI.x + Math.sin(a) * 2.3, tgy + .06, TI.z + Math.cos(a) * 2.3); c.rotation.y = a; }
    const arm = pivot(titan, 0, 0, 0); arm.rotation.set(-.12, 0, .1);
    tcyl(arm, .95, 1.15, 2.6, ST, 0, 1.1, 0, 10);
    tcyl(arm, 1.22, 1.22, .75, '#5a4a32', 0, 1.55, 0, 12); for (const y of [1.25, 1.85]) tcyl(arm, 1.28, 1.28, .12, '#7a6440', 0, y, 0, 12); // the bronze cuff
    const palm = pivot(arm, 0, 2.5, 0); palm.rotation.x = -.18;
    box(palm, 2.3, 2.1, .9, ST, 0, 1.05, 0); box(palm, 2.1, .5, .3, SD, 0, 1.95, .38); box(palm, .8, 1.2, .3, SD, .6, .7, .38); // the palm, its knuckle ridge and the heel of the thumb
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const f = pivot(palm, -.84 + i * .56, 2.05, 0), len = [1.2, 1.38, 1.3, 1.05][i];
      box(f, .46, len, .5, i % 2 ? ST : SD, 0, len / 2, 0); const tip = pivot(f, 0, len, 0); box(tip, .42, len * .8, .46, ST, 0, len * .4, 0);
      f.rotation.set(.5 + i * .05, 0, (i - 1.5) * -.08); tip.rotation.x = .75; fingers.push({ f, tip, b: .5 + i * .05, ph: i * .7 }); // half-closed, reaching
    }
    const th = pivot(palm, 1.2, .7, .1); th.rotation.set(.3, 0, -.75); box(th, .5, 1.1, .5, SD, 0, .55, 0); const tj = pivot(th, 0, 1.1, 0); tj.rotation.x = .5; box(tj, .44, .8, .44, ST, 0, .4, 0);
    titan.userData.fingers = fingers;
  }
  cols.push({ type: 'circle', x: TI.x, z: TI.z, r: 2.3 }); // the arm and the broken floor round it
  // its own chains: from the cuff out to two rings in the floor
  for (const [dx, dz] of [[2.8, 2.2], [-1.2, 3.4]]) {
    const ax = TI.x + dx, az = TI.z + dz, y = anchor(ax, az), sx = TI.x + Math.sign(dx) * .9, sz = TI.z + dz * .3;
    chainLine([sx, tgy + 1.55, sz], [ax, y, az], .32, '#4a4234');
    for (const f of [.4, .7]) cols.push({ type: 'circle', x: sx + (ax - sx) * f, z: sz + (az - sz) * f, r: .45 }); // knee-high: not to be walked through
  }
  lamps.push({ x: TI.x + 1.5, y: tgy + 3.6, z: TI.z + 1.5, color: '#8a9cff', r: 14, i: 2.4 });
  // braziers of cold fire at the hall's corners
  for (const [x, z] of [[-7.4, -154], [7.4, -154], [-6.8, -166], [6.8, -166]]) {
    const y = uwGround(x, z); tcyl(stat, .2, .3, 1.3, '#26242c', x, y + .65, z, 6); tcyl(stat, .7, .35, .45, '#34303c', x, y + 1.45, z, 8);
    const f = cone(root, .45, 1, '#b8c8ff', x, y + 2.1, z, 6, { basic: true }); f.userData.flame = true; flames.push(f);
    lamps.push({ x, y: y + 2.4, z, color: '#8aa0ff', r: 15, i: 2.4 });
    cols.push({ type: 'circle', x, z, r: .6 });
  }
  // the arena: a broken ring of columns, braziers, a glyph circle and the cracked seal of Tartarus in the middle
  const ay = uwGround(ARENA.x, ARENA.z);
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) / 12 * TAU; if (Math.abs(Math.cos(a)) > .9) continue; // leave the gateway and the far passage clear
    const x = ARENA.x + Math.sin(a) * 14.8, z = ARENA.z + Math.cos(a) * 14.8, h = 2.4 + hash(i, 11) * 5;
    tcyl(stat, .62, .72, h, '#3a3034', x, ay + h / 2, z, 8); if (h > 5) box(stat, 1.6, .45, 1.6, '#433a3e', x, ay + h + .2, z);
    else ball(stat, .5, '#3a3034', x + .9, ay + .3, z + .4, 0);
    cols.push({ type: 'circle', x, z, r: .85 });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) / 4 * TAU, x = ARENA.x + Math.sin(a) * 11.2, z = ARENA.z + Math.cos(a) * 11.2;
    tcyl(stat, .2, .3, 1.3, '#2a2226', x, ay + .65, z, 6); tcyl(stat, .7, .35, .45, '#3a2c2a', x, ay + 1.45, z, 8);
    const f = cone(root, .45, 1, '#ffb04a', x, ay + 2.1, z, 6, { basic: true }); f.userData.flame = true; flames.push(f);
    lamps.push({ x, y: ay + 2.4, z, color: '#ff8a3a', r: 16, i: 2.8 });
    cols.push({ type: 'circle', x, z, r: .6 });
  }
  const glyph = new THREE.Mesh(new THREE.RingGeometry(9.4, 10, 48), new THREE.MeshBasicMaterial({ color: '#5affb0', transparent: true, opacity: .35, depthWrite: false }));
  glyph.rotation.x = -Math.PI / 2; glyph.position.set(ARENA.x, ay + .04, ARENA.z); root.add(glyph);
  const seal = new THREE.Group(); seal.position.set(SEAL.x, ay, SEAL.z); root.add(seal);
  tcyl(seal, 3.4, 3.6, .3, '#3a3036', 0, .12, 0, 18); tcyl(seal, 2.6, 2.6, .32, '#463c42', 0, .14, 0, 18);
  const cracks = [];
  for (let i = 0; i < 7; i++) { const c = box(seal, .14, .05, 1.5 + hash(i, 2) * 1.6, '#8affc4', 0, .32, 0, { basic: true, noShadow: true }); const a = i / 7 * TAU + hash(i, 5); c.position.set(Math.sin(a) * 1.3, .32, Math.cos(a) * 1.3); c.rotation.y = a; cracks.push(c); }
  ball(seal, .5, '#c8ffe4', 0, .3, 0, 1, { basic: true, noShadow: true }).scale.y = .3;
  lamps.push({ x: SEAL.x, y: ay + 1.4, z: SEAL.z, color: '#7dffb0', r: 14, i: 2.4 });
  // the arena's gateway: iron bars that rise out of the floor when the fight begins
  for (const sx of [-1, 1]) { tcyl(stat, .55, .7, 5.4, '#2e2428', sx * 4.1, ay + 2.7, -148.3 - HALL.d, 8); ball(stat, .55, '#3a3036', sx * 4.1, ay + 5.6, -148.3 - HALL.d, 0); }
  const bars = new THREE.Group(); bars.position.set(0, ay - 5.6, -148.3 - HALL.d); root.add(bars);
  for (let i = 0; i < 9; i++) { box(bars, .22, 4.8, .22, '#4a4048', -3.2 + i * .8, 2.4, 0); cone(bars, .14, .35, '#6a5e64', -3.2 + i * .8, 4.95, 0, 4); }
  box(bars, 7, .2, .25, '#3a3036', 0, 1.2, 0); box(bars, 7, .2, .25, '#3a3036', 0, 3.4, 0);
  // the far gate, out to the Island of No Return: sealed while Kampe holds the deep
  const exitOpen = () => !!g.story?.done?.has('c3_kampe');
  const exit = P.makePortal('underworld'); exit.root.position.set(R.exit.x, uwGround(R.exit.x, R.exit.z) + .25, R.exit.z); root.add(exit.root); P.setPortalState(exit, exitOpen() ? 'open' : 'sealed', true);
  cols.push(...P.collidersToWorld(exit).filter((q) => Math.abs(q.x - R.exit.x) > 1.4));
  P.bake(stat);
  root.visible = false;
  let emberT = 0;
  const col = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new THREE.Color(v)]));
  const SKY0 = col({ sun: '#b0ffd8', sky: '#86aab4', ground: '#2c2436', fog: '#17292e' }), SKY1 = col({ sun: '#ffc09a', sky: '#d2958a', ground: '#4a2018', fog: '#2c120e' });
  const SKY = col({ sun: '#b0ffd8', sky: '#86aab4', ground: '#2c2436', fog: '#17292e' }), SKY2 = col({ sun: '#aab8ff', sky: '#6c76aa', ground: '#24243a', fog: '#161a2e' });
  const realm = {
    id: 'underworld', root, colliders: cols, lamps, fogNear: 8, fogFar: 52, points: R,
    get surface() { return g.player && g.player.pos.z > 46 ? 'sand' : 'stone'; },
    get music() { return g.player && g.player.pos.z < -66 ? 'rl_tartarus' : 'rl_underworld'; }, // round 33b: the halls of Hades, and deeper down (songs33.js; audiodata.js REALM_AREAS maps them for our own score)
    sky: { sun: SKY.sun, sunI: .85, sky: SKY.sky, ground: SKY.ground, hemiI: 1.9, fog: SKY.fog, night: 1, lamps: true }, dk: 0,
    ground: uwGround,
    waterLevel: (x, z) => (z > shoreZ(x) - .5 ? STYX : null),
    inBounds: (x, z) => Math.abs(x) < 44 && z > -205 - HALL.d && z < 80,
    arenaLocked: false, freed: exitOpen(),
    get exitOpen() { return exitOpen(); },
    blocked: (x, z) => {
      if (z > -10 && z <= -3 && (!gate.open || Math.abs(x - R.gate.x) > 1.15)) return true; // the doorway is 3.2 wide; keep her body inside it
      if (dog.mode !== 'rest' && dog.mode !== 'walk' && Math.hypot(x - dog.root.position.x, z - dog.root.position.z) < 3.4) return true;
      if (realm.arenaLocked && z > -149.6 - HALL.d && z < -147 - HALL.d) return true;
      if (z < -187 - HALL.d && !exitOpen()) return true;
      if (z > shoreZ(x) + .7) return true; // she may wade into the shallows of the Styx, no further
      return !onPath(x, z);
    },
    gate, hades, dog, souls, flames, exit, charon, caged, bars, seal, titan: { root: titan, twitch: 0 }, ck: 0,
    update(dt, tt) {
      for (const f of flames) f.scale.y = 1 + Math.sin(tt * 11 + f.position.x * 3 + f.position.z) * .18;
      foam.position.z = Math.sin(tt * .9) * .16; foam.material.opacity = .36 + Math.sin(tt * .9 + 1.2) * .12;
      for (const s of souls) {
        s.rig.root.position.y = uwGround(s.home.x, s.home.z) + .15 + Math.sin(tt * 1.3 + s.ph) * .12;
        animateRig(s.rig, dt, s.anim);
      }
      animateRig(hades, dt, hades.anim || (hades.anim = { moving: false }));
      // Charon ties off his line while he waits, and turns to face her when they speak
      const pc = g.player; charon.mode = g.cutscene && pc && Math.hypot(pc.pos.x - boat.position.x, pc.pos.z - boat.position.z) < 16 ? 'face' : 'tie'; charon.faceAt = pc?.pos;
      charon.anim.talk = !!(g.ui?.talking && g.ui.speaker === 'charon');
      boat.position.y = STYX - .25 + Math.sin(tt * 1.1) * .03; boat.rotation.z = Math.sin(tt * .8) * .015;
      animateRig(charon, dt, charon.anim);
      driveDog(dog, dt);
      P.updatePortal(exit, dt, tt);
      const want = exitOpen() ? 'open' : 'sealed'; if (exit.state !== want) P.setPortalState(exit, want);
      const pz = g.player ? g.player.pos.z : 0;
      const dk = smooth(-60, -84, pz), ck = smooth(HALL.z0 + 2, HALL.z0 - 5, pz) * smooth(HALL.z1 - 2, HALL.z1 + 5, pz); // the red of the deep; cold in the Titans' hall
      if (dk !== realm.dk || ck !== realm.ck) { realm.dk = dk; realm.ck = ck; for (const k of ['sun', 'sky', 'ground', 'fog']) SKY[k].copy(SKY0[k]).lerp(SKY1[k], dk).lerp(SKY2[k], ck); realm.sky.sunI = .85 + .2 * dk; }
      if (pz > -58) return; // everything below only matters down in the deep
      // the Phlegethon burns: wading into the fire channel costs health every half second
      const pl = g.player;
      if (pl && !pl.dead && inLava(pl.pos.x, pl.pos.z) && pl.pos.y < -4.3) {
        realm.burnT = (realm.burnT || 0) - dt;
        if (realm.burnT <= 0) {
          realm.burnT = .5;
          const H = g.hero, inv = pl.inv; pl.inv = 0;
          pl.damage(H.maxHp * .07, null, { tick: true }); // (tick: a sting, not a blow: no grace, entities.js)
          if (pl.inv < inv) pl.inv = inv;
          g.ui?.toast?.(t(L('לבה! צאי מהאש!', 'Lava! Get out of the fire!')), 1200);
        }
        if (Math.random() < .5) g.fx.spawn(new THREE.Vector3(pl.pos.x, pl.pos.y + .6, pl.pos.z), 2, { colors: ['#ffb04a', '#ff6a1a', '#ffe08a'], speed: 1.6, gravity: -3, life: .5, size: .14 });
      } else realm.burnT = 0;
      lavaT.value = tt;
      // embers off the fire channel
      emberT -= dt;
      if (emberT <= 0 && Math.abs(pz - lavaZ) < 40) { // sparks off the river, now and then a bubble bursts
        emberT = .08; const ex = cxOf(lavaZ) + (Math.random() - .5) * 26, ez = zB(ex) + .4 + Math.random() * (zA(ex) - zB(ex) - .8);
        if (Math.abs(ex - cxOf(ez)) > LAVA.bridge + .5) g.fx.spawn(new THREE.Vector3(ex, -4.7, ez), Math.random() < .15 ? 6 : 1, { colors: ['#ffb04a', '#ff6a1a', '#ffe08a'], speed: .9, gravity: -1.6, life: 1.6, size: .12 });
      }
      // the caged souls bob; once freed they rise out through the cage tops and fade away
      if (exitOpen() && !realm.freed) realm.freed = true;
      for (const c of caged) {
        if (realm.freed) c.free = Math.min(1, c.free + dt * .25);
        const r = c.rig.root; r.position.y = c.home.y + Math.sin(tt * 1.6 + c.ph) * .15 + c.free * c.free * 9;
        r.visible = c.free < .98; r.scale.setScalar(1 - c.free * .5);
        animateRig(c.rig, dt, c.anim);
      }
      for (const cr of cracks) cr.material.color.setHSL(.42, 1, realm.freed ? .25 : .62 + Math.sin(tt * 5 + cr.position.x) * .12);
      glyph.material.opacity = realm.freed ? .12 : .3 + Math.sin(tt * 2.2) * .08 + (realm.arenaLocked ? .2 : 0);
      // the stream of stolen light
      motes.visible = !realm.freed;
      if (motes.visible) for (let i = 0; i < NM; i++) {
        const M = mote[i], pp = paths[M.p], L = plen[M.p], tot = L[L.length - 1];
        M.t = (M.t + dt * 3.2 / tot) % 1;
        const d = M.t * tot; let k = 1; while (k < L.length - 1 && L[k] < d) k++;
        const f = (d - L[k - 1]) / (L[k] - L[k - 1] || 1), x = pp[k - 1].x + (pp[k].x - pp[k - 1].x) * f, z = pp[k - 1].z + (pp[k].z - pp[k - 1].z) * f;
        const s = M.t > .94 ? (1 - M.t) / .06 : Math.min(1, M.t * 12);
        m4.makeScale(s, s, s); m4.setPosition(x + Math.sin(tt * 2 + i) * .3, uwGround(x, z) + 1.1 + Math.sin(tt * 3 + i * 1.7) * .35, z);
        motes.setMatrixAt(i, m4);
      }
      motes.instanceMatrix.needsUpdate = true;
      // the Titan's fingers: a slow stir as the light goes by, a clench when something wakes it (twitch, 0..1)
      const tn = realm.titan; tn.twitch = Math.max(0, tn.twitch - dt * .35);
      for (const F of tn.root.userData.fingers) { const k = Math.sin(tt * .7 + F.ph) * .06 + tn.twitch * (.45 + Math.sin(tt * 9 + F.ph) * .12); F.f.rotation.x = F.b + k; F.tip.rotation.x = .75 + k * 1.3; }
      // the gateway bars
      const by = realm.arenaLocked ? ay - .1 : ay - 5.6; bars.position.y += (by - bars.position.y) * Math.min(1, dt * (realm.arenaLocked ? 6 : 2));
    },
  };
  return realm;
}

// ---------------------------------------------------------------- portals standing in the overworld
// {id, place, kind, to: realm id | null (sealed for now), open: () => bool}
function dryNear(p, r0 = 18) {
  for (let r = r0; r < r0 + 40; r += 4) for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU + r * .1, q = off(p, a, r);
    if (T.waterLevelAt(q.x, q.z) != null || T.coastDist(q.x, q.z) < 10) continue;
    const h = T.heightAt(q.x, q.z), s = Math.abs(T.heightAt(q.x + 3, q.z) - h) + Math.abs(T.heightAt(q.x, q.z + 3) - h);
    if (s < 1.6 && T.roadAt(q.x, q.z) > 7) return { ...q, face: Math.atan2(p.x - q.x, p.z - q.z) };
  }
  return { x: p.x + r0, z: p.z, face: 0 };
}

export class Portals {
  constructor(g) {
    this.g = g; this.realms = {}; this.waiting = null; this.loopV = 0;
    const PL = T.PLACES, ST = storySites(), story = () => g.story;
    const after = (beat) => () => story()?.done?.has(beat);
    this.list = [
      // (no portal by the Acheron: Charon's boat is the only way across)
      { id: 'noreturn', kind: 'underworld', at: dryNear(PL.noreturn, 22), to: 'underworld', arrive: 'hall', open: after('c3_hades'), name: L('השער מן השאול', 'Gate from the Underworld') },
      { id: 'olympus', kind: 'olympus', at: dryNear(PL.olympus, 26), to: null, open: () => false, name: L('שער הרמס', "Hermes' Gate") },
      { id: 'hesperides', kind: 'origin', at: dryNear(PL.hesperides, 24), to: null, open: () => false, name: L('השער אל הראשית', 'Gate to the Origin') },
    ];
    const W = g.world;
    for (const pt of this.list) {
      const a = pt.at;
      g.claims.push({ x: a.x, z: a.z, r: 7 }); W.chunks.reserve(a.x, a.z, 7); T.addFlat(a.x, a.z, 4, 6);
      pt.feature = W.addFeature({
        id: 'portal_' + pt.id, x: a.x, z: a.z, r: 140,
        build: (w) => {
          const p = P.makePortal(pt.kind); p.root.position.set(a.x, w.ground(a.x, a.z), a.z); p.root.rotation.y = a.face;
          P.setPortalState(p, pt.open() ? 'open' : 'sealed', true); pt.prop = p;
          return { root: p.root, colliders: P.collidersToWorld(p).filter((q) => Math.hypot(q.x - a.x, q.z - a.z) > 1.4), update: (dt, tt) => { const want = pt.open() ? 'open' : 'sealed'; if (p.state !== want) { P.setPortalState(p, want); audio.sfxPlay('portal_exit'); } P.updatePortal(p, dt, tt); }, dispose: () => { pt.prop = null; } };
        },
      });
      pt.use = g.addInteract({
        pos: { x: a.x, z: a.z }, r: 3.2, h: 3.6, kind: 'quiet',
        door: () => (pt.open() ? pt.name : null),
        label: () => (pt.open() ? TX.enterPortal : pt.name),
        onUse: () => {
          if (!pt.open() || !pt.to) { g.ui.toast(t(TX.sealed), 3200); audio.sfxPlay('ui'); return; }
          this.enter(pt.to, { from: off(a, a.face, 4), arrive: pt.id === 'noreturn' && story()?.done?.has('c3_kampe') ? 'exitIn' : pt.arrive });
        },
      });
    }
    const nr = this.list.find((q) => q.id === 'noreturn'); this.exitTo = { ...off(nr.at, nr.at.face, 4) };
    // inside the Underworld: back across the Styx with Charon
    this.boatUse = null;
  }
  points(id) { return id === 'underworld' ? UW.points : null; }
  realm(id) {
    if (!this.realms[id] && id === 'underworld') this.realms[id] = buildUnderworld(this.g, this);
    return this.realms[id];
  }
  hades() { return this.realms.underworld?.hades || null; }
  async openGate(id, instant) {
    const R = this.realm(id); if (!R || R.gate.open) return;
    if (instant) { R.gate.open = true; R.gate.doors.forEach((d, i) => { d.rotation.y = (i ? -1 : 1) * 1.35; }); R.gate.dark?.forEach((d) => { d.visible = false; }); return; }
    if (audio.door) audio.door('iron', true); else audio.sfxPlay('door'); this.g.shake(.4);
    await P.openGate(R.gate, true);
  }
  mapMarkers() {
    if (this.g.world.realm) return [];
    return this.list.map((p) => ({ id: 'portal_' + p.id, kind: 'portal', x: p.at.x, z: p.at.z, name: p.name, known: this.g.discovered?.has?.(p.id) || p.open() }));
  }
  // step into another world
  async enter(id, o = {}) {
    const g = this.g, R = this.realm(id); if (!R || g.world.realm === R) return;
    if (id === 'underworld' && g.story?.done?.has('c3_gate')) this.openGate('underworld', true);
    const wasCut = g.cutscene; g.cutscene = true;
    if (!o.quiet) { audio.sfxPlay('portal_enter'); g.flash(.5, '#9affd0'); }
    await g.fade(1, .7);
    g.realmReturn = o.from ? [o.from.x, o.from.z] : [g.player.pos.x, g.player.pos.z]; g.realmCheckpoint = null;
    for (const e of g.enemies) e.dispose(); g.enemies = [];
    g.world.enterRealm(R);
    const a = R.points[o.arrive || 'shore'] || R.points.shore;
    await g.teleport(a.x, a.z);
    g.player.facing = o.arrive === 'exitIn' ? 0 : Math.PI; g.song = null; g.musicAuto = true;
    if (!this.boatUse) this.boatUse = g.addInteract({ pos: { x: R.points.boat.x - 1.6, z: R.points.boat.z - 4.8 }, r: 3, h: 2.6, label: L('לחזור עם כארון אל הגדה', 'Ride back across with Charon'), cond: () => g.world.realm === R && (g.story?.canFerry ? g.story.canFerry() : g.story?.done?.has('c3_hades')), onUse: () => (g.story?.rideBack ? g.story.rideBack() : this.leave(storySites().bank)) });
    if (!this.exitUse) this.exitUse = g.addInteract({ pos: { x: R.points.exit.x, z: R.points.exit.z + 1.5 }, r: 3, h: 3.6, kind: 'quiet', label: TX.enterPortal, cond: () => g.world.realm === R && R.exitOpen, onUse: () => this.takeExit() });
    g.cutscene = wasCut;
    await g.fade(0, 1);
  }
  async leave(to, o = {}) {
    const g = this.g; if (!g.world.realm) return;
    const wasCut = g.cutscene; g.cutscene = true;
    audio.sfxPlay('portal_exit'); g.flash(.5, '#ffffff');
    await g.fade(1, .7);
    for (const e of g.enemies) e.dispose(); g.enemies = [];
    g.world.leaveRealm();
    await g.teleport(to.x, to.z);
    g.realmReturn = null; g.song = null; g.musicAuto = true;
    g.cutscene = wasCut;
    if (!o.dark) await g.fade(0, 1);
    g.autosave();
  }
  async takeExit() { await this.leave(this.exitTo); if (this.waiting) { const w = this.waiting; this.waiting = null; w(); } }
  // resolves once V has stepped through the Underworld's far gate (the story waits on this)
  waitExit() { return new Promise((res) => { this.waiting = res; }); }
  update(dt) {
    const g = this.g, R = g.world.realm, p = g.player; if (!p) return;
    if (R?.update) R.update(dt, g.time);
    // walking into the far gate takes it too
    if (R && R.id === 'underworld' && R.exitOpen && Math.hypot(p.pos.x - R.points.exit.x, p.pos.z - R.points.exit.z) < 1.6 && !g.cutscene && !this.busy) {
      this.busy = true; this.takeExit().finally(() => { this.busy = false; });
    }
    // the hum of a nearby portal
    let near = R ? Math.max(0, 1 - Math.hypot(p.pos.x - R.points.exit.x, p.pos.z - R.points.exit.z) / 18) : 0;
    if (!R) for (const pt of this.list) { if (!pt.prop) continue; const d = Math.hypot(p.pos.x - pt.at.x, p.pos.z - pt.at.z); near = Math.max(near, (1 - d / 22) * (pt.open() ? 1 : .45)); }
    near = Math.max(0, near);
    if (Math.abs(near - this.loopV) > .03) { this.loopV = near; audio.setLoop?.('portal', near * .8); }
    // discover portals by walking up to them
    if (!R) for (const pt of this.list) if (!g.discovered.has(pt.id) && Math.hypot(p.pos.x - pt.at.x, p.pos.z - pt.at.z) < 14) { g.discovered.add(pt.id); g.ui.discover(pt.name, pt.open() ? TX.enterPortal : L('חתום', 'Sealed')); }
  }
}
