// The opening of the game (round 23, Roy): "start with clouds at night drifting to the sides, then you see Olympus; right
// after, a fade to a scene where Rain is busy with something unclear, and says exactly what he says now; then the screen
// goes black slowly, and the game starts with the town." Roy also asked for it to be very shady: dark, so it is not 100%
// sure that it's Rain, but almost. So: no name and no portrait on his line, his face lit only from below by one bowl of
// embers, a cold doorway of moonlight behind him, and his long hair (models.js rainHair) is the tell.
// Two sets, both built high over Elaia off to one side of their house (like round 22's terrace), so the town streams in
// below while the opening plays: the night sky with Olympus behind a bank of cloud, and a hall of the gods inside it.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { NAMES } from './i18n.js';
import { makeRain, box, tcyl, ball, cone, mat, poseReach } from './models.js';
import { torus } from './cast.js';
import { audio } from './audio.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const off = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
const angOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const ease = (k) => k * k * (3 - 2 * k);
// the one who speaks in the dark has no name on screen at all (round 24, Roy: not even "???"; an empty name hides the
// plate, ui.js setSpeaker), only Rain's own colour on the box
Object.assign(NAMES, { veiled: { n: '', c: '#8fb4ff' } });

const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; };
const flat = (map, w, h, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: o.color ?? '#ffffff', transparent: true, depthWrite: false, fog: false, opacity: o.op ?? 1, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending })); m.renderOrder = o.order ?? 0; return m; };
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------- paintings
const nightSkyTex = (lit) => canvasTex(256, 128, (x, W, H) => { // (2:1, the shape of the planes it goes on: square stars)
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#02030a'); g.addColorStop(.5, lit ? '#14204a' : '#08102a'); g.addColorStop(.85, lit ? '#2c3c74' : '#16224a'); g.addColorStop(1, lit ? '#3a4c88' : '#22305a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = rng(11); for (let i = 0; i < 220; i++) { const y = r() * H * .8; x.fillStyle = `rgba(255,248,226,${.25 + r() * .75 * (1 - y / H)})`; x.fillRect(r() * W | 0, y | 0, 1, 1); }
});
const moonTex = () => canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 6, 32, 32, 32); g.addColorStop(0, 'rgba(220,232,255,.55)'); g.addColorStop(1, 'rgba(160,180,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#eef2ff'; x.beginPath(); x.arc(32, 32, 9, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgba(150,160,200,.5)'; x.fillRect(27, 28, 3, 3); x.fillRect(34, 34, 2, 2);
});
// the massif by moonlight: three ranges going dark toward the foot, moonlit snow, and the palaces of the gods along the
// ledges, their colonnades pale and their doorways lit gold; the highest hall glows
function olympusNightTex() {
  return canvasTex(480, 220, (x, W, H) => {
    const rnd = rng(7);
    const ridge = (base, amp, peaks) => { const pts = []; for (let i = 0; i <= W; i += 4) { let y = base; for (const [px, ph, pw] of peaks) y = Math.min(y, base - ph * Math.max(0, 1 - Math.abs(i - px) / pw)); pts.push([i, y + (rnd() - .5) * amp]); }
      for (let k = 1; k < pts.length - 1; k++) pts[k][1] = (pts[k - 1][1] + pts[k][1] * 2 + pts[k + 1][1]) / 4; return pts; };
    const fill = (pts, top, bot) => { const g = x.createLinearGradient(0, Math.min(...pts.map((q) => q[1])), 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.beginPath(); x.moveTo(0, H); for (const [a, b] of pts) x.lineTo(a, b); x.lineTo(W, H); x.fill(); };
    const snow = (pts, line, col) => { x.fillStyle = col; for (let k = 1; k < pts.length; k++) { const [a, b] = pts[k]; if (b < line) x.fillRect(a - 2, b, 4, Math.max(2, (line - b) * .55 + rnd() * 6)); } };
    const back = ridge(140, 10, [[90, 40, 90], [300, 55, 110], [430, 30, 70]]); fill(back, '#2a3460', '#141a38'); snow(back, 110, 'rgba(150,170,220,.6)');
    const mid = ridge(170, 8, [[60, 30, 70], [210, 110, 120], [250, 140, 70], [330, 86, 90], [420, 40, 60]]); fill(mid, '#1e2550', '#0c1028');
    snow(mid, 78, '#b8c8ee');
    x.fillStyle = 'rgba(190,210,255,.14)'; for (const [px, top] of [[250, 30], [210, 60], [330, 84]]) { x.beginPath(); x.moveTo(px, top); x.lineTo(px + 40, H * .66); x.lineTo(px + 12, H * .66); x.fill(); } // moonlight on the western faces
    const front = ridge(200, 6, [[140, 44, 80], [380, 50, 90]]); fill(front, '#141a3a', '#06081a');
    const halo = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 1, cx, cy, r); g.addColorStop(0, `rgba(255,200,110,${a})`); g.addColorStop(1, 'rgba(255,180,90,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
    const palace = (cx, by, w, lit) => { // stylobate, columns with gold light between them, a pediment
      x.fillStyle = '#8a9cc8'; x.fillRect(cx - w / 2 - 1, by - 2, w + 2, 2);
      x.fillStyle = '#ffc860'; x.fillRect(cx - w / 2 + 1, by - 9, w - 2, 7 * lit);
      x.fillStyle = '#9aaad6'; for (let i = 0; i <= w; i += 3) x.fillRect(cx - w / 2 + i, by - 9, 1.5, 7);
      x.fillStyle = '#6a7aa8'; x.beginPath(); x.moveTo(cx - w / 2 - 2, by - 9); x.lineTo(cx, by - 14); x.lineTo(cx + w / 2 + 2, by - 9); x.fill(); };
    halo(250, 32, 24, .3); halo(214, 62, 12, .22); halo(332, 86, 10, .22);
    palace(250, 36, 26, 1); palace(214, 64, 14, .8); palace(288, 70, 12, .6); palace(332, 90, 12, .8); palace(170, 108, 10, .5); palace(392, 124, 9, .4);
    x.fillStyle = 'rgba(255,214,140,.9)'; for (const [a, b] of [[176, 118], [182, 120], [300, 96], [228, 84]]) x.fillRect(a, b, 1, 1); // lamps on the stair paths
    x.globalCompositeOperation = 'destination-out'; const f = x.createLinearGradient(0, H * .66, 0, H); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = f; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
  });
}
// a bank of night cloud, painted the game's way: flat tones with hard edges, no airbrush. One outline of heaped
// lumps on a flat base; inside it the body, and a deep belly, each shifted down from the top so that only the upper edges
// keep the moon's silver
const cloudTex = (seed) => canvasTex(256, 128, (x, W, H) => {
  const r = rng(seed), lumps = [];
  for (let i = 0; i < 34; i++) { const u = r(), cx = 14 + u * (W - 28), hump = Math.sin(u * Math.PI); lumps.push([cx, H * .74 - hump * H * .36 + r() * 8, 6 + hump * 14 + r() * 8]); }
  const shape = (dx, dy, k, col) => { x.fillStyle = col; x.beginPath(); for (const [cx, cy, rad] of lumps) { x.moveTo(cx + dx + rad * k, cy + dy); x.arc(cx + dx | 0, cy + dy | 0, rad * k | 0, 0, Math.PI * 2); } x.fill(); x.fillRect(10, H * .74, W - 20, H * .1); };
  shape(0, 0, 1, '#8294c8'); // the silvered rims
  x.globalCompositeOperation = 'source-atop';
  shape(3, 4, 1, '#36427a'); shape(5, 10, .95, '#232b58'); shape(7, 18, .9, '#151a3a');
  x.globalCompositeOperation = 'source-over';
});
const cloudSeaTex = () => { const t = canvasTex(128, 128, (x, W, H) => { x.fillStyle = '#141c38'; x.fillRect(0, 0, W, H); const r = rng(5); for (let i = 0; i < 50; i++) { const cx = r() * W, cy = r() * H, rad = 8 + r() * 18, g = x.createRadialGradient(cx, cy, 1, cx, cy, rad); g.addColorStop(0, i % 3 ? 'rgba(70,84,130,.8)' : 'rgba(110,126,170,.7)'); g.addColorStop(1, 'rgba(60,70,110,0)'); x.fillStyle = g; for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) x.fillRect(cx - rad + dx, cy - rad + dy, rad * 2, rad * 2); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); return t; };
const glowTex = () => canvasTex(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
// a bolt of lightning: a jagged stroke down the canvas with a fork, a cold halo round a white core
const boltTex = (seed) => canvasTex(64, 256, (x, W, H) => {
  const r = rng(seed), main = [[W / 2, 0]]; let px = W / 2;
  for (let y = 10; y <= H; y += 10) { px = Math.max(10, Math.min(W - 10, px + (r() - .5) * 16)); main.push([px, y]); }
  const k0 = 8 + (r() * 6 | 0), fork = [main[k0]]; let fx = main[k0][0];
  for (let y = main[k0][1] + 10; y < main[k0][1] + 90; y += 10) { fx = Math.max(4, Math.min(W - 4, fx + (r() > .5 ? 7 : -3) + (r() - .5) * 8)); fork.push([fx, y]); }
  x.lineCap = x.lineJoin = 'round';
  for (const pts of [main, fork]) for (const [w, c] of [[10, 'rgba(120,150,255,.22)'], [4, 'rgba(190,210,255,.7)'], [1.6, '#ffffff']]) {
    x.strokeStyle = c; x.lineWidth = pts === fork ? w * .6 : w; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }
});
const shaftTex = () => canvasTex(16, 64, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); const s = x.createLinearGradient(0, 0, W, 0); s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(.25, 'rgba(0,0,0,0)'); s.addColorStop(.75, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = s; x.fillRect(0, 0, W, H); });

// ---------------------------------------------------------------- the sets
function stageRoot(g, ST, side) {
  const W = g.world, base = ST.home, O = T.PLACES.olympus || { x: base.x, z: base.z - 1 }, dir = angOf(base, O);
  const c = off(base, dir + Math.PI / 2, side), y0 = W.ground(base.x, base.z) + 220;
  const root = new THREE.Group(); root.position.set(c.x, y0, c.z); root.rotation.y = dir; g.scene.add(root); // local +z faces Olympus
  root.updateMatrixWorld(true);
  return { root, dir, loc: (x, y, z) => root.localToWorld(V3(x, y, z)) };
}
const dispose = (root) => { root.removeFromParent(); root.traverse((m) => { if ((m.isMesh || m.isSprite) && m.material?.map) { m.material.map.dispose(); m.material.dispose(); } }); };

// the night: Olympus far off across a sea of cloud, hidden behind a bank of cloud that parts to the sides
function revealSet(g, ST) {
  const s = stageRoot(g, ST, 34), { root } = s;
  const sky = flat(nightSkyTex(), 460, 230); sky.position.set(0, 50, 210); root.add(sky);
  const moon = flat(moonTex(), 20, 20, { order: 1 }); moon.position.set(-58, 52, 200); root.add(moon);
  const mtn = flat(olympusNightTex(), 210, 96, { order: 2 }); mtn.position.set(0, 22, 170); mtn.scale.x = -1; root.add(mtn); // (seen from behind: scaled back unmirrored)
  const sea = flat(cloudSeaTex(), 520, 520, { op: 1 }); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -12, 80); root.add(sea);
  // the bank in front: two halves meeting in the middle of the frame, in three layers, each sliding out its own way
  const banks = [];
  for (let layer = 0; layer < 3; layer++) for (const sx of [-1, 1]) {
    const z = 30 + layer * 14, w = 70 + layer * 22, p = flat(cloudTex(3 + layer * 2 + (sx > 0 ? 1 : 0)), w, w * .8, { order: 6 - layer, color: ['#7078a0', '#a4acd0', '#ffffff'][layer] }); // the nearer, the darker against the ones behind
    const x0 = sx * w * (.12 + layer * .04), y = 10 + layer * 3.5; p.position.set(x0, y, z); p.scale.x = sx; root.add(p); // (tall, and well over the middle: no gap at the top of the frame where the halves meet)
    banks.push({ p, x0, x1: sx * (w * .95 + 18), y, dz: layer });
  }
  // round 24 (Roy: lightning and thunder): the sky behind the massif flares, the cloud lights from within, and now and
  // then a bolt comes down in the gap. strike(x, power, bolt) sets one off; the light flickers twice and dies
  const skyFlash = flat(glowTex(), 400, 210, { add: true, op: 0, color: '#8ea4ff', order: 1 }); skyFlash.position.set(0, 40, 195); root.add(skyFlash);
  const cloudFlash = flat(glowTex(), 170, 80, { add: true, op: 0, color: '#b8c6ff', order: 7 }); cloudFlash.position.set(0, 12, 26); root.add(cloudFlash);
  const bolts = [boltTex(3), boltTex(9), boltTex(17)].map((m) => { const b = flat(m, 12, 54, { add: true, op: 0, order: 3 }); b.position.set(0, 34, 140); root.add(b); return b; });
  let L = 0, Lt = 9, bolt = null, nb = 0;
  const strike = (x, pw = 1, withBolt = false) => {
    L = pw; Lt = 0; skyFlash.position.x = x * .6; cloudFlash.position.x = x * .25;
    for (const b of bolts) b.material.opacity = 0;
    bolt = withBolt ? bolts[nb++ % bolts.length] : null; if (bolt) { bolt.position.x = x; bolt.scale.x = nb % 2 ? 1 : -1; }
  };
  const flashAt = (t) => (t < .07 ? 1 : t < .13 ? .25 : t < .22 ? .9 : Math.max(0, 1 - (t - .22) / .5) * .55);
  const wisps = []; for (let i = 0; i < 5; i++) { const p = flat(cloudTex(20 + i), 40, 14, { op: .7, order: 3 }); p.position.set(-80 + i * 40, -4 + (i % 2) * 3, 90 + i * 12); root.add(p); wisps.push(p); }
  let tt = 0, k = 0; const u = { fn: (dt) => { tt += dt; Lt += dt;
    const e = L * flashAt(Lt); skyFlash.material.opacity = Math.min(1, e * .6); cloudFlash.material.opacity = Math.min(1, e * .4);
    if (bolt) bolt.material.opacity = Lt < .3 ? Math.min(1, e * 1.2) : 0;
    for (const w of wisps) w.position.x += dt * .8; for (const b of banks) { const e = ease(Math.min(1, k)); b.p.position.x = b.x0 + (b.x1 - b.x0) * Math.pow(e, 1 + b.dz * .25); b.p.position.y = b.y + Math.sin(tt * .4 + b.dz) * .3; } return !u.done; } };
  g.updaters.push(u);
  return { ...s, strike, part: (v) => { k = v; }, kill() { u.done = true; dispose(root); } };
}

// a hall of the gods, inside Olympus, at night: a dark nave of columns, a tall doorway on the moonlit peaks behind, and
// at its end one figure bent over a stone table, working at something in his hands above a bowl of embers
function hallSet(g, ST) {
  const s = stageRoot(g, ST, -40), { root, loc } = s;
  const FL = '#5a5670', COL = '#7a7690', DK = '#16141f';
  box(root, 18, .6, 40, FL, 0, -.3, 0); // the floor, dark marble in squares
  for (let i = -4; i <= 4; i++) box(root, .06, .02, 40, '#3a364c', i * 2, .01, 0, { noShadow: true });
  for (let j = -10; j <= 10; j++) box(root, 18, .02, .06, '#3a364c', 0, .01, j * 2, { noShadow: true });
  box(root, 18, .6, 40, DK, 0, 9.3, 0); // the coffered roof
  for (const sx of [-1, 1]) box(root, .6, 10, 40, DK, sx * 8.5, 4.5, 0); // the side walls
  box(root, 18, 10, .6, DK, 0, 4.5, -18); // behind the camera
  // the back wall, with its doorway on the night: everything round it in the dark
  box(root, 6.5, 10, .6, DK, -5.25, 4.5, 9); box(root, 6.5, 10, .6, DK, 5.25, 4.5, 9); box(root, 4, 3.2, .6, DK, 0, 7.6, 9);
  box(root, 4.4, .3, .9, '#4a4660', 0, 6, 9); for (const sx of [-1, 1]) box(root, .3, 6, .9, '#4a4660', sx * 2.1, 3, 9);
  const back = flat(nightSkyTex(true), 60, 30); back.position.set(0, 8, 28); root.add(back);
  const moon = flat(moonTex(), 5, 5, { order: 1 }); moon.position.set(1.6, 8.6, 27); root.add(moon);
  const peaks = flat(olympusNightTex(), 40, 19, { order: 2 }); peaks.position.set(-1.8, -1.4, 26); peaks.scale.x = -1; root.add(peaks); // the summit and its hall at the right of the doorway, his head against the sky
  const shaft = flat(shaftTex(), 4, 9, { add: true, op: .14, color: '#8aa4ff', order: 4 }); shaft.position.set(0, 2.6, 6.6); shaft.rotation.x = -.62; root.add(shaft);
  const pool = flat(glowTex(), 3.4, 5, { add: true, op: .14, color: '#7a94e8', order: 4 }); pool.rotation.x = -Math.PI / 2; pool.position.set(0, .03, 5.4); root.add(pool);
  // the nave: two rows of tall columns, gold barely showing at their capitals
  for (const sx of [-1, 1]) for (let z = -14; z <= 6; z += 4) { tcyl(root, .42, .48, 8.4, COL, sx * 4.6, 4.2, z, 10); box(root, 1.2, .4, 1.2, '#6a6044', sx * 4.6, 8.6, z); box(root, 1.2, .3, 1.2, COL, sx * 4.6, .15, z); }
  // the stone table, the bronze bowl, and the embers
  box(root, 1.4, .8, .7, '#64607a', 0, .4, 3.2); box(root, 1.6, .1, .9, '#727090', 0, .85, 3.2);
  tcyl(root, .26, .18, .14, '#7a5a2a', 0, .97, 3.2, 10);
  const embers = []; for (let i = 0; i < 7; i++) embers.push(ball(root, .05 + (i % 3) * .015, i % 2 ? '#ff6a1a' : '#ffb04a', Math.cos(i * 2.4) * .12, 1.05, 3.2 + Math.sin(i * 2.4) * .1, 0, { basic: true, noShadow: true }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ff8a3a', transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.setScalar(.9); glow.position.set(0, 1.08, 3.2); glow.renderOrder = 5; root.add(glow);
  // Rain, in the clothes of the gods, behind the table, facing the hall
  const rain = makeRain({ god: true }); rain.root.position.copy(loc(0, 0, 3.85)); rain.root.rotation.y = s.dir + Math.PI; rain.noTurn = true; g.scene.add(rain.root);
  rain.root.traverse((m) => { if (m.isMesh && m.material?.isMeshBasicMaterial && m.material.color?.getHexString() === 'e8f4ff') m.visible = false; }); // the pale brooch would burn like a star in here
  // (an npc of the scene, not a speaker: no portrait and no name, but the camera's near plane comes in for him, main.js nearFit)
  g.npcs.__veiled = { rig: rain, pos: rain.root.position, facing: rain.root.rotation.y, anim: { moving: false }, name: '__veiled' };
  // what he works at: a small gold thing between his hands (it never shows whole)
  const glint = torus(root, .035, .01, '#ffe07a', 0, 1.22, 3.42, { basic: true, noShadow: true });
  const lamps = [{ x: 0, y: 0, z: 0, color: '#ff7a30', r: 3.2, i: .9 }, { x: 0, y: 0, z: 0, color: '#6c86d8', r: 9, i: 1.3, flicker: false }];
  Object.assign(lamps[0], loc(0, 1.05, 3.05)); Object.assign(lamps[1], loc(0, 3.2, 6.8)); // the embers, low under his face; the moon, behind him
  for (const l of lamps) g.world.sky.addLamp(l);
  // his hands at work over the bowl: bent to it, the fingers turning the thing round and round
  let work = 1, t = 0; const tl = V3(), tr = V3();
  rain.tick = (r, dt) => {
    t += dt; const k = Math.min(1, work); if (k <= .001) return;
    const c = loc(0, 1.22, 3.42); tl.copy(c).add(loc(-.09, 0, .02).sub(loc(0, 0, 0))); tr.copy(c).add(loc(.09, 0, .02).sub(loc(0, 0, 0)));
    poseReach(r, 'L', tl, k, { stroke: .03, t }); poseReach(r, 'R', tr, k, { stroke: .03, t: t + 1.7 });
    r.head.rotation.x += (.5 - r.head.rotation.x) * Math.min(1, dt * 4) * k; // looking down at his hands
  };
  let tt = 0; const u = { fn: (dt) => {
    tt += dt; glint.rotation.y += dt * 2.2; glint.rotation.x = Math.sin(tt * 1.3) * .5;
    embers.forEach((e, i) => e.scale.setScalar(.8 + Math.sin(tt * 7 + i * 1.7) * .2)); glow.material.opacity = .42 + Math.sin(tt * 5.3) * .08;
    return !u.done; } };
  g.updaters.push(u);
  return { ...s, rain, glint, embers, glow, lamps, stopWork: () => { work = 0; }, kill() { u.done = true; for (const l of lamps) g.world.sky.removeLamp(l); rain.tick = null; rain.root.removeFromParent(); delete g.npcs.__veiled; dispose(root); } };
}

// ---------------------------------------------------------------- the opening
const NIGHT = { sun: '#4a5a90', sunI: .14, sky: '#1a2244', ground: '#04030a', hemiI: .32, fog: '#03040b', night: 1, lamps: true };
export async function olympusOpening(S, g, ST) {
  const p = g.player, sky = g.world.sky, ov = sky.override, ui = g.ui;
  p.rig.root.visible = false; ui?.showHud?.(false);
  // the town's name card waits for the town (main.js checkDiscovery would put "Elaia" over the clouds: she stands in it)
  const hold = !g.discovered?.has('elaia') && g.discovered?.add('elaia');
  sky.override = { ...NIGHT };
  const shot = (st, a, b, k) => { S.camTo(st.loc(...a), st.loc(...b), k); if (!k) { g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true; } };
  // round 24 (Roy: "the whole opening must be much faster, up to the point where we see him; the sound doesn't fit:
  // dark music, and lightning and thunder"): about five seconds of storm over Olympus (was thirteen), on 'omen'
  // (audio.js: low drones a semitone apart), with the storm's wind and no crickets
  const at = (sec, fn) => { let tt = 0; S.every((dt) => { tt += dt; if (tt < sec) return true; fn(); return false; }); };
  g.musicAuto = false; audio.play('omen', { fade: .8 });
  g.ambOverride = { wind: .9 };
  // 1. the night: a bank of cloud, and as it parts to the sides, Olympus by moonlight, its halls lit gold, in a storm
  g.__intro = 'clouds';
  const A = revealSet(g, ST);
  shot(A, [0, 6, -14], [0, 17, 120], 0); g.cam.k = .3;
  S.camTo(A.loc(0, 6.5, -8), A.loc(0, 19, 120), .45);
  const bolt = (x, pw, b, vol, far) => { A.strike(x, pw, b); S.flash(far ? .08 : .22 * pw, '#c8d4ff'); if (!far) S.shake(.12 * pw); S.sfx('thunder', { vol, far }); };
  at(.25, () => bolt(-50, .6, false, .55, true));
  at(1.7, () => bolt(34, 1, true, .9));
  at(3.05, () => bolt(-14, 1.25, true, 1.1));
  await g.fade(0, .8);
  let k = 0; await new Promise((res) => S.every((dt) => { k = Math.min(1, k + dt / 2.6); A.part(k); if (k >= 1) { res(); return false; } return true; }));
  g.__intro = 'olympus';
  await S.wait(.9);
  audio.play(null, { fade: .7 }); g.ambOverride = {}; // the music and the wind go with the light: in there, nothing
  await g.fade(1, .7); // and away
  A.kill();
  // 2. inside: a hall of the gods at night, and someone at the end of it, working at something in the dark. Round 24
  // (Roy: no music, only the sound of his hands at it; an angle that makes it harder to see that it's him): straight to
  // him, from behind and over his shoulder, low in the dark of the nave. The moon from the doorway catches the long
  // hair down his back and the embers show his hands at work past his arm; the face is turned away from us
  g.__intro = 'hall';
  sky.override = { ...NIGHT, hemiI: .3, sunI: .1 };
  const H = hallSet(g, ST);
  let busy = true, nx = .2; S.every((dt) => { if (!busy || H.root.parent == null) return false; nx -= dt; if (nx <= 0) { nx = .3 + Math.random() * .75; S.sfx('fiddle', { vol: .55 + Math.random() * .35, pan: (Math.random() - .5) * .3 }); } return true; });
  g.__intro = 'close';
  shot(H, [-1.9, 2.15, 7.4], [.1, 1.3, 3.4], 0); g.cam.k = .25;
  S.camTo(H.loc(-1.65, 2.05, 6.9), H.loc(.1, 1.25, 3.4), .25);
  await g.fade(0, 1);
  await S.wait(1);
  S.fx(H.glint.getWorldPosition(V3()), 6, { colors: ['#fff2b0', '#ffd86a'], speed: .5, life: .6, gravity: -.4, size: .045 }); S.sfx('fiddle', { k: 2, vol: .8 });
  await S.wait(.9);
  // the line itself (round 22's, word for word; Roy: "don't change the text, what he says now is great")
  g.__intro = 'line';
  await S.say('veiled', L('אם זה המחיר, אני משלם אותו.', "If that's the price, I'll pay it."));
  // his hands close on it; the embers sink; and the screen goes black, slowly
  g.__intro = 'dark';
  H.stopWork(); H.glint.visible = false; busy = false;
  let dim = 1; S.every((dt) => { dim = Math.max(.15, dim - dt * .35); H.lamps[0].i = .9 * dim; H.glow.material.opacity = .45 * dim; return dim > .15 && H.root.parent != null; });
  await S.wait(.5);
  await g.fade(1, 3.2);
  await S.wait(1);
  if (hold) g.discovered.delete('elaia');
  H.kill(); sky.override = ov || null; g.ambOverride = null; g.musicAuto = true; g.song = null; // (the town's own music and air come back with it)
  p.rig.root.visible = true; ui?.showHud?.(true); g.__intro = 'town';
}
