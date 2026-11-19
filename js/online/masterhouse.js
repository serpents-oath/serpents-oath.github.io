// BETA ONLINE (Roy 11.11, branch jobs84): "Keep the masters' villages, they look great. Instead of the masters being in their own
// place, put each master inside an impressive house in their village. The house can be entered, and inside it is its own map
// (interior), nothing more." The warrior's, the archer's and the rogue's master each keep a house in their village (it stands
// where the gate to their old map stood, mastervil.js CONCEPTS[..].house); its door is the way in (mastervil.js masterGuide), and
// inside is a hall of its own (a realm, interiors.js enter('area', ...): the fade, the way back out to the same door) with only
// the master in it, who talks the hall's own talk (masterarea.js) and fights the job-4 duel there (masterArena, masterboss.js).
// The wizard (mage) keeps Hecate's temple in his village, which already is a building with his own interior (unchanged).
//   houseExterior(K, job, lx, lz, ry)  the house in the village's build (kit K, layout coordinates): its front (the porch, the
//                                      door) faces ry; the door's threshold is at (lx, lz). Returns the door, in layout terms
//   buildHouse(g, I, def)              the hall inside (a realm, in its own coordinates: the door at +z, toward the camera)
//   HOUSE                              the hall's numbers (the open floor of the duel, where the master stands, where V comes in)
import * as THREE from '../three.module.min.js';
import * as PR from '../props.js';
import { animateRig, box, cyl, tcyl, ball, cone, pivot } from '../models.js';
import { toonRamp } from '../render.js';
import { FlameSet, glowPools, brazier as tripod } from '../interiors.js';

const TAU = Math.PI * 2, PI = Math.PI;
// each house in its village's colours: walls, trim, the roof, columns, the door's glow, the cloth
export const HOUSE_STYLE = {
  warrior: { name: 'Hippolyta', wall: '#d6cdb8', wall2: '#c4bba6', base: '#a59a82', roof: '#9e1b1b', roof2: '#7e1414', trim: '#b07a3a', col: '#ece6d8', door: '#4a2216', glow: '#ff9a5a', cloth: '#9e1b1b', cloth2: '#2e5a9a',
    floor: ['#c8b48e', '#bca682', '#d2be98', '#b49c76'], rug: '#9e1b1b', rug2: '#b07a3a', inWall: '#e2d6bc', inWall2: '#9e1b1b', fire: '#ff9a40' },
  archer: { name: 'Atalanta', wall: '#b0946a', wall2: '#8a6a42', base: '#8a8478', roof: '#3f6b3a', roof2: '#2f5a2a', trim: '#d8dde3', col: '#7a5230', door: '#3a2616', glow: '#c8e8ff', cloth: '#3f7a3a', cloth2: '#d8dde3',
    floor: ['#8a6a42', '#7a5a36', '#94744a', '#6e5030'], rug: '#3f6b3a', rug2: '#d8c49a', inWall: '#c8ad84', inWall2: '#3f6b3a', fire: '#ffb060' },
  rogue: { name: 'Autolycus', wall: '#5a5060', wall2: '#4a4252', base: '#3e3a36', roof: '#3a2a44', roof2: '#2a1e34', trim: '#b07a3a', col: '#6a6070', door: '#1e1622', glow: '#c88aff', cloth: '#5b3a5e', cloth2: '#e5b43a',
    floor: ['#4a4552', '#3e3a46', '#565060', '#423e4c'], rug: '#5b3a5e', rug2: '#e5b43a', inWall: '#6a6070', inWall2: '#4a3a5a', fire: '#c88aff' },
};

// ------------------------------------------------------------------------------------------- the house in the village
// A two-storey house on a stone plinth: a deep porch of four columns under a pediment, the door (dark, framed in the master's
// trim, a soft glow in it so it reads as the way in), banners either side, torches, windows with shutters, a hipped tiled roof
// and an upper storey with its own roof; each job's touch (Marathon's shields and spears, the hunters' antlers and hides, the
// thieves' lanterns and a crow on the ridge). ~13 m wide, ~12 m deep, ~10 m to the ridge. Local +z is its front.
const W0 = 13, D0 = 12, PORCH = 3.2, H1 = 5.4, H2 = 3.2, B = .22; // (B: the porch floor's height)
// village175b (Roy 15.11: "the master's house in the middle, and it need not be so big from outside"): sc scales the whole house
// (its look, its colliders, its door and torches); 1 is the size it had
// worldlook4 (Roy 19.11: "all the buildings need to look much better", architectural detail): a hipped roof's dressing, on the
// roof's own lines (no change to its size): a cap of round ridge tiles down each hip, a fascia board along the eaves, and
// antefixes standing along the front eave. w x d at the eaves, h high, eaves at y, centred on z.
function dressRoof(q, w, d, h, y, z, S) {
  const up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(0, y + h + .05, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const C = new THREE.Vector3(sx * w / 2, y + .05, z + sz * d / 2), dir = A.clone().sub(C), L = dir.length();
    const m = box(q, .26, L, .26, S.roof2 || S.roof, 0, 0, 0, { noShadow: true }); m.position.copy(C).add(A).multiplyScalar(.5); m.quaternion.setFromUnitVectors(up, dir.normalize());
  }
  for (const sz of [-1, 1]) box(q, w + .1, .2, .12, S.trim, 0, y - .02, z + sz * (d / 2 + .02), { noShadow: true });
  for (const sx of [-1, 1]) box(q, .12, .2, d + .1, S.trim, sx * (w / 2 + .02), y - .02, z, { noShadow: true });
  for (let x = -w / 2 + .6; x < w / 2 - .3; x += 1.1) { const a = cone(q, .16, .34, S.trim, x, y + .2, z + d / 2 - .05, 4, { noShadow: true }); a.rotation.y = Math.PI / 4; }
}
export function houseExterior(K, job, lx, lz, ry, sc = 1, o = {}) {
  const S = { ...(HOUSE_STYLE[job] || HOUSE_STYLE.warrior), ...(o.style || {}) }, c = Math.cos(ry), s = Math.sin(ry);
  const L = (x, z) => [lx + (c * x + s * z) * sc, lz + (-s * x + c * z) * sc]; // the house's own x/z to the layout's
  const q = K.grp(lx, lz, ry); q.scale.setScalar(sc); const bz = -PORCH - (D0 - PORCH) / 2, BD = D0 - PORCH; // (the body's centre and depth, behind the porch)
  // the plinth and the steps up to the porch
  box(q, W0 + 1.2, .14, D0 + 1, S.base, 0, .07, -D0 / 2 + .2); box(q, W0 + .6, .1, D0 + .4, S.wall2, 0, .17, -D0 / 2 + .2);
  box(q, 5.4, .1, 1.2, S.base, 0, .05, .7); // (a low plinth: she walks onto the porch, her feet on it)
  // the body: walls, a band of trim, corner pilasters
  box(q, W0, H1, BD, S.wall, 0, B + H1 / 2, bz);
  box(q, W0 + .3, .35, BD + .3, S.trim, 0, B + H1 - .2, bz); box(q, W0 + .2, .4, BD + .2, S.wall2, 0, B + .2, bz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(q, .7, H1, .7, S.wall2, sx * (W0 / 2 - .2), B + H1 / 2, bz + sz * (BD / 2 - .2));
  // windows: dark openings with shutters and sills, on the front and the sides
  const win = (x, y, z, rot) => { const g0 = new THREE.Group(); g0.position.set(x, y, z); g0.rotation.y = rot; q.add(g0); box(g0, 1.1, 1.5, .12, '#1a1410', 0, 0, 0); box(g0, 1.4, .16, .3, S.trim, 0, -.85, .1); box(g0, 1.4, .16, .2, S.trim, 0, .85, .06); for (const sx of [-1, 1]) box(g0, .5, 1.5, .08, S.cloth, sx * .85, 0, .08); };
  for (const sx of [-1, 1]) { win(sx * 4.2, 3, -PORCH + .02, 0); win(sx * (W0 / 2 + .02), 3, bz - 1.5, sx * PI / 2); win(sx * (W0 / 2 + .02), 3, bz + 2.2, sx * PI / 2); }
  // the door: a tall frame in the trim, two dark leaves (one ajar), a lintel; a glow in the doorway, the threshold stone
  const dz = -PORCH + .05;
  box(q, 3, 4.1, .3, S.trim, 0, B + 2.05, dz); box(q, 2.4, 3.6, .32, '#120c0a', 0, B + 1.8, dz + .02);
  const lf = box(q, 1.15, 3.5, .12, S.door, -.6, B + 1.75, dz + .2); lf.rotation.y = .5; lf.position.x = -1.05;
  box(q, 1.15, 3.5, .12, S.door, .6, B + 1.75, dz + .18);
  for (let i = 0; i < 3; i++) box(q, 1.05, .1, .16, S.trim, .6, B + .7 + i * 1.1, dz + .22);
  box(q, 3.4, .45, .5, S.wall2, 0, B + 4.3, dz + .1); box(q, 2.6, .18, .12, S.cloth, 0, B + 4.3, dz + .36);
  box(q, 3.2, .06, 1.4, S.base, 0, B + .02, dz + .9);
  const dq = K.grp(lx, lz, ry, { dyn: true }); dq.scale.setScalar(sc);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.4), new THREE.MeshBasicMaterial({ color: S.glow, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }));
  glow.position.set(0, B + 1.75, dz + .4); dq.add(glow);
  // the porch: four columns, the architrave, a stepped pediment with the master's sign, the porch roof
  const ph = H1 + .1;
  for (const x of [-4.6, -1.8, 1.8, 4.6]) {
    if (job === 'archer') { tcyl(q, .3, .36, ph, S.col, x, B + ph / 2, -.4, 8); box(q, .9, .25, .9, S.wall2, x, B + .12, -.4); }
    else { tcyl(q, .42, .46, .26, S.wall2, x, B + .13, -.4, 10); tcyl(q, .32, .37, ph - .5, S.col, x, B + (ph - .5) / 2 + .26, -.4, 12); box(q, .9, .22, .9, S.wall2, x, B + ph - .11, -.4); }
  }
  box(q, W0 - 1, .5, .8, S.wall2, 0, B + ph + .25, -.4); box(q, W0 - 1, .25, PORCH, S.roof2, 0, B + ph + .55, -PORCH / 2 - .2);
  for (let i = 0; i < 4; i++) box(q, W0 - 2 - i * 2.6, .5, .6, i % 2 ? S.wall : S.wall2, 0, B + ph + .9 + i * .5, -.3);
  // the roofs: a hipped roof over the body (a four-sided cone, stretched), the upper storey and its own roof
  const hip = (w, d, h, y, z, col) => { const p = pivot(q, 0, y + h / 2, z); p.scale.set(w, 1, d); const r = cone(p, Math.SQRT1_2, h, col, 0, 0, 0, 4); r.rotation.y = PI / 4; return r; }; // (turned inside, stretched outside: a true rectangle)
  hip(W0 + 1.4, BD + 1.4, 2.2, B + H1 + .1, bz, S.roof); dressRoof(q, W0 + 1.4, BD + 1.4, 2.2, B + H1 + .1, bz, S);
  box(q, W0 - 4, H2, BD - 4.5, S.wall, 0, B + H1 + 1.6 + H2 / 2 - .6, bz - .5); box(q, W0 - 3.7, .25, BD - 4.2, S.trim, 0, B + H1 + 1 + H2, bz - .5);
  for (const sx of [-1, 1]) win(sx * 2.2, B + H1 + 2.6, bz - .5 + (BD - 4.5) / 2 + .02, 0);
  hip(W0 - 2.6, BD - 3.2, 2.4, B + H1 + 1.1 + H2, bz - .5, S.roof2); dressRoof(q, W0 - 2.6, BD - 3.2, 2.4, B + H1 + 1.1 + H2, bz - .5, S);
  // worldlook4: a row of dentils under the trim band along the front and the sides, a frieze of the master's cloth colour
  for (let x = -W0 / 2 + .4; x <= W0 / 2 - .3; x += .55) box(q, .22, .2, .14, S.trim, x, B + H1 - .52, -PORCH + .1, { noShadow: true });
  for (const sx of [-1, 1]) for (let z = bz - BD / 2 + .4; z <= bz + BD / 2 - .3; z += .55) box(q, .14, .2, .22, S.trim, sx * (W0 / 2 + .1), B + H1 - .52, z, { noShadow: true });
  box(q, W0 + .04, .3, BD + .04, S.cloth, 0, B + H1 - .82, bz);
  // banners either side of the door, hanging from the porch's architrave
  for (const sx of [-1, 1]) { box(q, 1.1, 3.4, .06, S.cloth, sx * 3.2, B + ph - 1.9, -.05); box(q, 1.2, .14, .1, S.trim, sx * 3.2, B + ph - .2, -.05); for (let i = 0; i < 4; i++) box(q, .14, .26, .06, S.cloth2, sx * 3.2 - .42 + i * .28, B + ph - 3.7, -.05, { noShadow: true }); box(q, .5, .5, .07, S.cloth2, sx * 3.2, B + ph - 1.6, -.02); }
  // the touch of each master
  if (job === 'warrior') {
    for (let i = 0; i < 5; i++) { const sh = cyl(q, .42, .08, i % 2 ? S.roof : S.trim, -3.4 + i * 1.7, B + H1 - .9, -PORCH + .12, 14); sh.rotation.x = PI / 2; ball(q, .1, S.trim, -3.4 + i * 1.7, B + H1 - .9, -PORCH + .18, 0); }
    for (const sx of [-1, 1]) { const sp = tcyl(q, .04, .04, 3.6, '#5e3d22', sx * 5.6, 2.6, -.2, 5); sp.rotation.z = sx * .35; cone(q, .09, .4, '#c8ccd4', sx * (5.6 + .62), 4.3, -.2, 4).rotation.z = sx * .35; }
    for (const sx of [-1, 1]) { const ac = cone(q, .35, .9, S.trim, sx * (W0 / 2 - .3), B + ph + 2.5, -.3, 4); ac.rotation.y = PI / 4; }
  } else if (job === 'archer') {
    const ant = new THREE.Group(); ant.position.set(0, B + ph + 2.4, .05); q.add(ant); box(ant, .5, .45, .4, '#e8dcc0', 0, 0, 0);
    for (const sx of [-1, 1]) { const an = new THREE.Group(); an.position.set(sx * .25, .1, 0); an.rotation.z = sx * -.55; ant.add(an); tcyl(an, .06, .07, 1.5, '#e8dcc0', 0, .75, 0, 4); for (let i = 0; i < 3; i++) { const b = tcyl(an, .04, .05, .6, '#e8dcc0', sx * .18, B + i * .32, 0, 4); b.rotation.z = sx * -.9; } }
    for (const sx of [-1, 1]) { box(q, 1.6, 1.2, .05, sx > 0 ? '#a8784a' : '#8a5a34', sx * 5.4, 2.4, -PORCH + .1); box(q, .12, .12, BD + .4, S.wall2, sx * (W0 / 2 + .05), B + H1 - .6, bz); }
    for (let i = 0; i < 5; i++) box(q, .14, .14, BD + .2, S.wall2, -W0 / 2 + 1.5 + i * 2.5, B + H1 + .25, bz, { noShadow: true });
  } else if (job === 'rogue') {
    for (const sx of [-1, 1]) { const lq = new THREE.Group(); lq.position.set(sx * 1.9, B + 3.9, dz + .55); q.add(lq); box(lq, .05, .6, .05, '#2a2430', 0, .3, 0); box(lq, .34, .45, .34, '#2a2430', 0, -.15, 0); box(lq, .26, .34, .36, '#c88aff', 0, -.15, 0, { basic: true, noShadow: true }); }
    const crow = new THREE.Group(); crow.position.set(1.2, B + H1 + 1.1 + H2 + 2.35, bz - .5); q.add(crow); ball(crow, .2, '#141018', 0, 0, 0, 0).scale.set(1, .8, 1.4); ball(crow, .12, '#141018', 0, .14, .2, 0); cone(crow, .05, .14, '#e5b43a', 0, .13, .34, 4).rotation.x = PI / 2;
    for (let i = 0; i < 3; i++) { const ch = box(q, .9, .6, .6, i % 2 ? '#5a3e26' : '#4a3220', -5.2 + i * .95, B + .3 + (i === 1 ? .6 : 0), -1.2); ch.rotation.y = .2 * (i - 1); }
  }
  // torches either side of the steps (the kit's own fires: they glow and flicker, and light the door at night)
  for (const sx of [-1, 1]) { const [tx, tz] = L(sx * 3.1, 1.3); K.torch(tx, tz, job === 'rogue' ? ['#6a2aff', '#a66bff', '#f0e0ff'] : job === 'archer' ? ['#9fd8ff', '#e8f6ff', '#ffffff'] : undefined, 2.3 * Math.max(.8, sc)); }
  // the walls block the walk (one box for the body, one round each porch column); the porch stays open to the door
  const [cx, cz] = L(0, bz), w = K.W(cx, cz), VIEWY = Math.PI / 4;
  K.cols.push({ type: 'box', x: w.x, z: w.z, hw: (W0 / 2 + .3) * sc, hd: (BD / 2 + .2) * sc, rot: -(ry + VIEWY) });
  for (const x of [-4.6, -1.8, 1.8, 4.6]) { const [px, pz] = L(x, -.4), pw = K.W(px, pz); K.cols.push({ type: 'circle', x: pw.x, z: pw.z, r: .45 * sc }); }
  const [ix, iz] = L(0, -PORCH + 1.2), [ox, oz] = L(0, 1.6);
  return { door: { x: ix, z: iz }, out: { x: ox, z: oz } }; // (door: where the "Enter" stands, under the porch; out: where she comes back out)
}

// ------------------------------------------------------------------------------------------- the hall inside
// A great hall: a floor of the master's own (stone flags / planks / slate) with a round rug in the middle, the two far walls tall
// and painted (a band of the master's colour, pilasters, high windows), the two near walls cut down to a parapet so the camera
// sees in (as the game's temples), a row of columns down each side, at the back a dais with the master's seat under banners,
// braziers in the corners, the master's things along the walls (racks of spears and shields / bows, antlers and hides / chests,
// coin and a table of maps). Nobody but the master. In its own coordinates: the door at +z (toward the camera).
export const HOUSE = { hw: 12.6, back: -17, door: 15, centre: { x: 0, z: -1 }, open: 9, master: { x: 0, z: -11 }, arrive: { x: 0, z: 12.6 } };
function floorTex(cols, kind) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); let r = 7;
  const R = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  if (kind === 'plank') { for (let j = 0; j < 8; j++) { const off = (j % 2) * 16; for (let i = -1; i < 3; i++) { x.fillStyle = cols[Math.floor(R() * cols.length)]; x.fillRect(off + i * 32, j * 8, 32, 8); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(off + i * 32, j * 8, 1, 8); } x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, j * 8 + 7, 64, 1); } }
  else { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = cols[Math.floor(R() * cols.length)]; x.fillRect(i * 16, j * 16, 16, 16); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(i * 16, j * 16, 16, 1); x.fillRect(i * 16, j * 16, 1, 16); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(i * 16 + 2, j * 16 + 2, 5, 1); } }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// def: { key, job, id, name, sub, make (the master's rig), talk (onUse of the master's interact), mapId }
export function buildHouse(g, I, def) {
  const S = HOUSE_STYLE[def.job] || HOUSE_STYLE.warrior, { hw: HW, back: BK, door: DR } = HOUSE;
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat); root.name = def.mapId;
  const own = [], cols = [], lamps = [], pools = [], flames = new FlameSet(), R = PR.rng(def.job.length * 31 + 3);
  const ground = () => 0;
  // the floor and what lies under it
  {
    const tex = floorTex(S.floor, def.job === 'archer' ? 'plank' : 'flag'); tex.repeat.set(HW * 2 / 4, (DR - BK) / 4); own.push(tex);
    const geo = new THREE.PlaneGeometry(HW * 2, DR - BK); geo.rotateX(-PI / 2); own.push(geo);
    const m = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp() }); own.push(m);
    const fl = new THREE.Mesh(geo, m); fl.position.set(0, .005, (DR + BK) / 2); fl.receiveShadow = true; root.add(fl);
    box(stat, HW * 2 + 2, .3, DR - BK + 2, S.base, 0, -.16, (DR + BK) / 2);
    box(stat, 4, .3, 5, S.base, 0, -.15, DR + 2.5); // the threshold outside
  }
  // the round rug in the middle (the duel's floor), its border and the master's sign
  const C = HOUSE.centre;
  cyl(stat, 5.4, .04, S.rug2, C.x, .02, C.z, 32, { noShadow: true }); cyl(stat, 5, .05, S.rug, C.x, .03, C.z, 32, { noShadow: true });
  cyl(stat, 2.2, .06, S.rug2, C.x, .035, C.z, 24, { noShadow: true }); cyl(stat, 1.8, .07, S.rug, C.x, .04, C.z, 24, { noShadow: true });
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; box(stat, .4, .02, .4, S.rug2, C.x + Math.cos(a) * 3.6, .06, C.z + Math.sin(a) * 3.6, { noShadow: true }).rotation.y = a; }
  // the far walls, tall: a dado in the master's colour, a frieze band, pilasters; the near walls a parapet
  const tall = 7.4, wall = (len, x, z, rot) => {
    const q = new THREE.Group(); q.position.set(x, 0, z); q.rotation.y = rot; stat.add(q);
    box(q, len, tall, .6, S.inWall, 0, tall / 2, 0); box(q, len + .1, 1.4, .66, S.inWall2, 0, .7, .02); box(q, len + .2, .5, .9, S.wall2, 0, tall + .2, 0);
    box(q, len + .1, .3, .68, S.trim, 0, 5.6, .02);
    for (let p = -len / 2 + 2; p < len / 2 - 1; p += 4) { box(q, .6, tall, .8, S.wall2, p, tall / 2, .1); }
    return q;
  };
  const back = wall(HW * 2 + 1.2, 0, BK - .3, 0), left = wall(DR - BK + .6, -HW - .3, (DR + BK) / 2, PI / 2);
  cols.push({ type: 'box', x: 0, z: BK - .3, hw: HW + 1, hd: .4, rot: 0 }, { type: 'box', x: -HW - .3, z: (DR + BK) / 2, hw: .4, hd: (DR - BK) / 2 + 1, rot: 0 });
  // high windows in the back wall, the night (or day) beyond
  for (const x of [-8, 8]) { box(back, 1.6, 2.2, .7, '#1a1a2a', x, 4.4, .02); box(back, 2, .2, .9, S.trim, x, 3.2, .1); }
  // the near walls: a parapet to the camera's side and the front, the door in the middle of the front
  box(stat, .6, 1.1, DR - BK + .6, S.inWall, HW + .3, .55, (DR + BK) / 2); box(stat, .8, .16, DR - BK + .8, S.wall2, HW + .3, 1.15, (DR + BK) / 2);
  cols.push({ type: 'box', x: HW + .3, z: (DR + BK) / 2, hw: .4, hd: (DR - BK) / 2 + 1, rot: 0 });
  for (const sx of [-1, 1]) {
    const x0 = sx * 1.8, x1 = sx * (HW + .6), cx = (x0 + x1) / 2, w = Math.abs(x1 - x0);
    box(stat, w, 1.1, .6, S.inWall, cx, .55, DR + .3); box(stat, w + .2, .16, .8, S.wall2, cx, 1.15, DR + .3);
    cols.push({ type: 'box', x: cx, z: DR + .3, hw: w / 2, hd: .4, rot: 0 });
    box(stat, .8, 3.6, .9, S.trim, sx * 1.95, 1.8, DR + .3); box(stat, 1, .3, 1.1, S.wall2, sx * 1.95, 3.7, DR + .3);
  }
  box(stat, 4.8, .45, 1.1, S.wall2, 0, 3.95, DR + .3);
  // two rows of columns down the sides (the open floor between them is the duel's)
  const column = (x, z) => {
    if (def.job === 'archer') { tcyl(stat, .34, .4, 5.6, S.col, x, 2.8, z, 8); box(stat, .9, .3, .9, S.wall2, x, .15, z); box(stat, 1.1, .3, 1.1, S.wall2, x, 5.6, z); }
    else { tcyl(stat, .5, .56, .26, S.wall2, x, .13, z, 10); tcyl(stat, .36, .41, 5.1, S.col, x, 2.81, z, 12); tcyl(stat, .5, .37, .24, S.wall2, x, 5.48, z, 10); box(stat, 1.05, .2, 1.05, S.trim, x, 5.66, z); }
    cols.push({ type: 'circle', x, z, r: .5 });
  };
  for (const z of [10.5, 4, -2.5, -9]) for (const sx of [-1, 1]) column(sx * 10, z);
  box(stat, .9, .4, 21, S.wall2, -10, 5.95, .75); // the beam over the far row (none over the near one: it would hide her)
  // the dais at the back, the master's seat, banners, braziers
  const dz = BK + 2.2;
  box(stat, 9, .45, 4, S.wall2, 0, .22, dz); box(stat, 9.4, .12, 4.4, S.trim, 0, .06, dz); box(stat, 8.6, .02, 3.6, S.rug, 0, .46, dz, { noShadow: true });
  { const q = new THREE.Group(); q.position.set(0, .45, dz - .6); stat.add(q); box(q, 1.6, .5, 1.2, S.wall2, 0, .25, 0); box(q, 1.6, 2.2, .3, S.trim, 0, 1.4, -.5); box(q, 1.4, .12, 1, S.rug, 0, .56, 0); for (const sx of [-1, 1]) { box(q, .2, .9, 1.1, S.wall2, sx * .75, .75, 0); ball(q, .14, S.trim, sx * .75, 1.25, .45, 0); } }
  cols.push({ type: 'box', x: 0, z: dz, hw: 4.6, hd: 2.1, rot: 0 });
  for (const sx of [-1, 1]) { box(back, 1.8, 5, .1, S.cloth, sx * 3.4, 3.6, .36); box(back, 1.9, .16, .14, S.trim, sx * 3.4, 6.1, .38); for (let i = 0; i < 6; i++) box(back, .16, .3, .08, S.cloth2, sx * 3.4 - .75 + i * .3, 1.0, .38, { noShadow: true }); box(back, .8, .8, .12, S.cloth2, sx * 3.4, 4.2, .42); }
  const fireC = def.job === 'rogue' ? '#a66bff' : S.fire;
  for (const [x, z] of [[-6, dz], [6, dz], [-8.6, 12.8], [8.6, 12.8]]) {
    const b = tripod(stat, x, 0, z, 1.15, def.job === 'rogue' ? '#4a3a5a' : '#9a6a30'); flames.add(b.x, b.y, b.z, 3);
    lamps.push({ x: b.x, y: b.y + 1, z: b.z, color: fireC, r: 15, i: 3 }); pools.push({ x: b.x, y: .03, z: b.z, r: 7, color: fireC, k: .35 });
    cols.push({ type: 'circle', x: b.x, z: b.z, r: .6 });
  }
  // a hanging lamp over the rug (no post on the floor: the floor stays open)
  lamps.push({ x: C.x, y: 6, z: C.z, color: '#ffe0b0', r: 20, i: 2.4, flicker: false });
  // the master's things along the far wall (left), clear of the open floor
  const lx = -HW + .9;
  if (def.job === 'warrior') {
    for (const z of [8, 1, -6]) { const q = new THREE.Group(); q.position.set(lx, 0, z); q.rotation.y = PI / 2; stat.add(q); box(q, 2.4, .12, .14, '#5e3d22', 0, 1.6, 0); for (const sx of [-1, 1]) box(q, .12, 1.7, .12, '#5e3d22', sx * 1.1, .85, 0); for (let k = 0; k < 4; k++) { const sp = tcyl(q, .03, .03, 2.6, '#6a4a2a', -.8 + k * .55, 1.3, .1, 4); sp.rotation.x = .12; cone(q, .07, .3, '#c8ccd4', -.8 + k * .55, 2.65, .25, 4); } }
    for (const z of [11, 4.5, -2.5]) { const sh = cyl(left, .55, .1, z % 2 ? S.inWall2 : S.trim, (DR + BK) / 2 - z, 3.6, .38, 14); sh.rotation.x = PI / 2; }
    { const q = new THREE.Group(); q.position.set(lx + .2, 0, -11.5); stat.add(q); tcyl(q, .05, .05, 1.4, '#5e3d22', 0, .7, 0, 4); ball(q, .42, S.trim, 0, 1.75, 0, 1).scale.set(1, 1.25, .8); ball(q, .26, S.trim, 0, 2.55, 0, 1); box(q, .1, .5, .3, S.roof, 0, 2.85, -.1); }
  } else if (def.job === 'archer') {
    for (const z of [8, 1, -6]) { const q = new THREE.Group(); q.position.set(lx, 0, z); q.rotation.y = PI / 2; stat.add(q); box(q, 2.4, .1, .1, '#5e3d22', 0, 1.7, 0); for (const sx of [-1, 1]) box(q, .1, 1.8, .1, '#5e3d22', sx * 1.1, .9, 0); for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.TorusGeometry(.6, .03, 4, 12, PI), new THREE.MeshToonMaterial({ color: '#7a5230' })); own.push(b.geometry, b.material); b.position.set(-.8 + k * .52, 1, .08); b.rotation.z = PI / 2; q.add(b); } }
    for (const z of [11, 4.5, -2.5]) { const zz = (DR + BK) / 2 - z; box(left, .5, .4, .3, '#e8dcc0', zz, 4.4, .45); for (const sx of [-1, 1]) { const a = tcyl(left, .04, .05, 1, '#e8dcc0', zz + sx * .35, 4.9, .45, 4); a.rotation.z = sx * -.6; } box(left, 1.6, 1.1, .06, z % 2 ? '#a8784a' : '#8a5a34', zz, 2.6, .36); }
    { const q = new THREE.Group(); q.position.set(lx + .4, 0, -11.5); stat.add(q); tcyl(q, .3, .25, .9, '#6a4a2a', 0, .45, 0, 8); for (let k = 0; k < 7; k++) { const a = tcyl(q, .015, .015, 1, '#c8a060', (R() - .5) * .3, 1.2, (R() - .5) * .3, 4); a.rotation.z = (R() - .5) * .3; } }
  } else {
    for (const z of [8.5, 2, -5.5]) { for (let k = 0; k < 3; k++) { const ch = box(stat, 1, .7, .7, k % 2 ? '#5a3e26' : '#4a3220', lx + .1, .35 + (k === 1 ? .7 : 0), z - .9 + k * .9); ch.rotation.y = (R() - .5) * .3; box(stat, 1.04, .1, .74, S.trim, lx + .1, .62 + (k === 1 ? .7 : 0), z - .9 + k * .9); } for (let k = 0; k < 9; k++) tcyl(stat, .08, .08, .03, '#e5b43a', lx + 1.1 + R() * .7, .02 + (k % 3) * .03, z - .6 + R() * 1.2, 6, { noShadow: true }); }
    { const q = new THREE.Group(); q.position.set(lx + 1, 0, -11.5); stat.add(q); box(q, 2.2, .1, 1.3, '#4a3220', 0, .9, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(q, .1, .9, .1, '#3a2618', sx * .95, .45, sz * .5); box(q, 1.6, .02, 1, '#d8c8a0', 0, .96, 0, { noShadow: true }); for (let k = 0; k < 3; k++) { const d = box(q, .05, .02, .35, '#c8ccd4', -.5 + k * .4, .99, .1); d.rotation.y = R(); } }
    for (const z of [11, 4.5, -2.5]) { const zz = (DR + BK) / 2 - z; box(left, 1.4, 4.8, .08, S.cloth, zz, 3.6, .36); }
  }
  cols.push({ type: 'box', x: lx + .4, z: 1.5, hw: .9, hd: 11, rot: 0 });
  // the master, before the dais, facing the door
  const M = HOUSE.master;
  let rig = null; try { rig = def.make(); } catch (e) { console.warn('masterhouse master', e); }
  if (rig) { rig.root.position.set(M.x, 0, M.z); rig.root.rotation.y = 0; root.add(rig.root); cols.push({ type: 'circle', x: M.x, z: M.z, r: .5 }); }
  // the daylight at the door
  lamps.push({ x: 0, y: 3, z: DR + 1.5, color: '#fff2d8', r: 12, i: 2.4, flicker: false }); pools.push({ x: 0, y: .02, z: DR + 2, r: 6, color: '#ffffff', k: .6 });
  flames.build(root, own); glowPools(root, own, pools); PR.bake(stat);
  root.visible = false;
  const st = { moving: false, talk: false }, arrive = HOUSE.arrive;
  const realm = {
    id: def.mapId, kind: 'area', root, colliders: cols, lamps, masterRig: rig, surface: def.job === 'archer' ? 'wood' : 'stone', fogNear: 14, fogFar: 60,
    points: { shore: arrive, arrive, door: { x: 0, z: DR }, exit: { x: 1e6, z: 1e6 }, master: M }, music: def.music,
    sky: def.job === 'rogue' ? { sun: '#c8b8e8', sunI: .45, sky: '#9a8ab8', ground: '#2c2436', hemiI: 1.0, fog: '#0a0810', night: .6, lamps: true }
      : { sun: '#ffe2b8', sunI: .55, sky: '#f0dcc0', ground: '#4a3a2c', hemiI: 1.05, fog: '#140f0b', night: .5, lamps: true },
    ground, own, waterLevel: () => null,
    inBounds: (x, z) => Math.abs(x) < HW + 2 && z > BK - 2 && z < DR + 6,
    blocked: (x, z) => Math.abs(x) > HW - .2 || z < BK + .3 || z > DR + 3 || (z > DR - .4 && Math.abs(x) > 1.4),
    update(dt, tt) {
      if (realm._tt === tt) return; realm._tt = tt;
      flames.update(tt);
      const p = g.player; if (!p) return;
      if (rig && rig.root.visible !== false) {
        const d = Math.hypot(p.pos.x - M.x, p.pos.z - M.z), want = d < 9 ? Math.atan2(p.pos.x - M.x, p.pos.z - M.z) : 0;
        let da = want - rig.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); rig.root.rotation.y += da * Math.min(1, dt * 3);
        st.talk = g.ui?.speaker === def.key; animateRig(rig, dt, st);
        if (g.speakers[def.key] !== rig) g.speakers[def.key] = rig; // (the master speaks from in here)
      }
      if (!p.dead && !g.cutscene && !I.busy && !g.masterBoss?.fight && p.pos.z > DR + .8 && Math.abs(p.pos.x) < 1.6) I.leave();
    },
    enter() {
      const its = [];
      its.push(g.addInteract({ pos: { x: M.x, z: M.z }, r: 2.8, h: 2.6, kind: 'social', label: def.talkLabel, cond: () => g.world.realm === realm && !g.cutscene && !g.masterBoss?.fight && def.canTalk(), onUse: () => def.talk(rig) }));
      its.push(g.addInteract({ pos: { x: 0, z: DR - .6 }, r: 2, h: 3, kind: 'quiet', label: def.leaveLabel, cond: () => g.world.realm === realm && !g.masterBoss?.fight, onUse: () => I.leave() }));
      return its;
    },
  };
  return realm;
}
