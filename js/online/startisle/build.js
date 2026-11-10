// BETA ONLINE: Prote's buildings (Roy 05.11, starting-island-brief.md). Made from the game's own props (props.js PROPS,
// citykit.js KIT) and the primitives of models.js, like the job halls (online/jobplaces.js buildHall):
//   circle   the Circle of the Masters (Roy 09.11: made the Sanctuary of the Four Paths, see buildCircle): a raised round
//            plaza on stepped rings in a paved court, a gate and an avenue of statues, a ring of columns, four daises (Roy 07.11:
//            four masters, one a profession), each at a station of its path, the flame of four colours on the altar in the middle
//   ruins    the old watch-post on the eastern headland: the stump of a round tower, fallen columns, a broken arch, and the
//            watch-fire's brazier (dark until she lights it: q_si_letter)
//   skala    the harbour hamlet's plan (poi.js planHamlets calls it with the hamlet's own helpers): white houses, a stall, a
//            notice board, nets and goods, the pier out to sea (startisle.js pierOf), the fishing boats
//   boat     Nausithous' boat at the landing below the watch-post, with its own pier (route79: the far end, the way off)
// Each build returns what overworld.js addFeature expects: {root, colliders, lamps, update, dispose}.
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import * as PR from '../../props.js';
import { mat, box, cyl, tcyl, ball, cone } from '../../models.js';
import { pierOf, boatPier } from '../../startisle.js';
import { KIT } from '../../citykit.js';

const TAU = Math.PI * 2;
// Roy 09.11: the Sanctuary of the Four Paths (buildCircle): r the outer court, base the raised plaza (rise m over ramp m of
// steps round it), ring the masters' daises; the land flat to pad, kept clear of trees and lots to clear
export const CIRCLE = { r: 26, base: 15, ramp: 3.2, rise: 1.2, pad: 28, clear: 34, ring: 8, cols: 20, safe: 32 };
// the four daises, evenly spaced (90 degrees apart), by angle (degrees) round the middle from the way in (0, toward the road
// from the village), the way in itself left open; each master stands on his (Roy 07.11: four, not five)
export const DAIS = { atalanta: 45, kallimachos: 135, autolycus: 225, circe: 315 };
export const PATH_COLOR = { kallimachos: '#9e1b1b', atalanta: '#3f6b3a', autolycus: '#6a4a8a', circe: '#7a4ad8' };
const FLAME = ['#ff5a2a', '#2fe060', '#a85cff', '#3a98ff'];

// a feature's small builder: everything placed relative to (x, z), static parts baked, colliders and lamps collected
function kit(g, x, z, name) {
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat); root.name = name;
  const cols = [], lamps = [], live = [];
  const gy = (dx, dz) => g.world.ground(x + dx, z + dz);
  const grp = (dx, dz, ry = 0, o = {}) => { const q = new THREE.Group(); q.position.set(x + dx, (o.y ?? gy(dx, dz)) + (o.dy || 0), z + dz); q.rotation.y = ry; (o.dyn ? root : stat).add(q); return q; };
  const put = (p, dx, dz, ry = 0, o = {}) => {
    if (!p) return null; const r = p.root || p; r.position.set(x + dx, (o.y ?? gy(dx, dz)) + (o.dy || 0), z + dz); r.rotation.y = ry; r.scale.setScalar(o.s || 1); r.updateMatrix();
    ((p.update || o.dyn) ? root : stat).add(r);
    if (p.colliders && !o.noCol) cols.push(...PR.collidersToWorld(p, r));
    if (p.update) live.push(p); return r;
  };
  const col = (dx, dz, r) => cols.push({ type: 'circle', x: x + dx, z: z + dz, r });
  const finish = (update, dispose) => { if (stat.children.length) PR.bake(stat, { keepGeo: true }); return { root, colliders: cols, lamps, update: (dt, t) => { for (const p of live) p.update(dt, t); update?.(dt, t); }, dispose: () => dispose?.() }; };
  return { root, stat, grp, put, col, cols, lamps, finish };
}

// a flame of a few cones (the job halls' look), returned so it can flicker
function flame(parent, x, y, z, s, C) {
  const f = new THREE.Group(); f.position.set(x, y, z); parent.add(f);
  const o = { basic: true, noShadow: true };
  const a = cone(f, .16 * s, .5 * s, C[0], 0, .25 * s, 0, 6, o), b = cone(f, .1 * s, .36 * s, C[1] || C[0], .02 * s, .2 * s, 0, 5, o), c = cone(f, .05 * s, .22 * s, C[2] || '#fff2a8', 0, .14 * s, 0, 4, o);
  return { f, a, b, c, ph: x * 3.1 + z };
}
const flicker = (fl, tt) => { const k = Math.sin(tt * 13 + fl.ph) * .12 + Math.sin(tt * 7.3 + fl.ph * 2) * .08; fl.a.scale.set(1 + k, 1 + k * 1.6, 1 + k); fl.b.scale.set(1 - k, 1 + k, 1 - k); fl.c.rotation.y = tt * 3; };

// where a master stands in the circle (world x, z) and which way he faces (to the middle)
export function daisSpot(c, key) {
  const a = (DAIS[key] ?? 0) * Math.PI / 180 + (c.ry || 0), r = CIRCLE.ring;
  const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
  return { x, z, ry: Math.atan2(c.x - x, c.z - z) };
}

// ------------------------------------------------------------------------------------------- the Circle of the Masters
// Roy 09.11 ("the masters' area on the first map must be MUCH more impressive"): the Sanctuary of the Four Paths. A paved outer
// court; in its middle a raised round plaza on a stepped base (the land itself is raised under it, index.js: so every step is
// walked, from any side); a gate of columns with a gilded pediment and an avenue of statues and braziers up to the steps; a ring
// of columns carrying an architrave round the plaza; the altar with the flame of four colours in the middle, on a mosaic of the
// four paths' colours; and round it each master at a station of his own path:
//   the warrior   a sand ring for sparring, a wall of shields, spears and swords on racks, red banners, two braziers
//   the archer    a range of straw targets before a small colonnade, a marble goddess, blue and gold banners
//   the mage      a little round tholos under a starry dome, a ring of glowing runes on the floor, orbs floating over it
//   the rogue     a dark corner of awnings in purple, crates, barrels and jars, hanging lanterns
// The static parts are baked (one draw per material); the flames, the orbs and the runes' pulse are the few live parts. Lit at
// night: the altar, the four stations, the gate (sky lamps), and the unlit (basic) flames, runes and lanterns glow on their own.
export function buildCircle(g, c) {
  const K = kit(g, c.x, c.z, 'si_circle'), y0 = c.y, YP = y0 + CIRCLE.rise, ry0 = c.ry || 0;
  const P = (deg, r) => { const a = deg * Math.PI / 180 + ry0; return [Math.sin(a) * r, Math.cos(a) * r]; }; // (0: the way in)
  const toMid = (dx, dz) => Math.atan2(-dx, -dz);
  const ST = '#d8d0b8', ST2 = '#c4b99c', ST3 = '#a39a84', MAR = '#efe9d8', GOLD = '#d9a63a', BRONZE = '#b0783a', WOOD = '#6a4a2a';
  const o0 = { noShadow: true };
  const live = [], fires = [];
  // ---- the outer court and the stepped base (each step a ring; the land under them rises the same way: CIRCLE.rise over
  // CIRCLE.base .. CIRCLE.base + CIRCLE.ramp, index.js)
  const fl = K.grp(0, 0, 0, { y: y0 });
  cyl(fl, CIRCLE.r + .6, .3, ST3, 0, -.12, 0, 36); cyl(fl, CIRCLE.r, .3, '#cfc6ad', 0, -.1, 0, 36);
  for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; box(fl, .08, .02, CIRCLE.r - CIRCLE.base - CIRCLE.ramp - .6, '#b3a98f', Math.sin(a) * (CIRCLE.r + CIRCLE.base + CIRCLE.ramp) / 2, .06, Math.cos(a) * (CIRCLE.r + CIRCLE.base + CIRCLE.ramp) / 2, o0).rotation.y = a; }
  const NST = 6, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let k = NST - 1; k >= 0; k--) { // outer (low) first; each ring's top at the height of the land under its middle
    const r1 = CIRCLE.base + CIRCLE.ramp * (k + 1) / NST, rm = CIRCLE.base + CIRCLE.ramp * (k + .5) / NST, top = CIRCLE.rise * (1 - sm(CIRCLE.base, CIRCLE.base + CIRCLE.ramp, rm)) + .06;
    cyl(fl, r1, top + .3, k % 2 ? ST : ST2, 0, (top - .3) / 2, 0, 40);
  }
  // ---- the plaza: its paving, a gold ring, the mosaic of the four paths round the altar
  const pz = K.grp(0, 0, 0, { y: YP });
  cyl(pz, CIRCLE.base + .05, .2, '#ddd5bf', 0, -.04, 0, 40);
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; box(pz, .07, .02, CIRCLE.base - 4.6, '#c2b89e', Math.sin(a) * (CIRCLE.base + 4.2) / 2, .07, Math.cos(a) * (CIRCLE.base + 4.2) / 2, o0).rotation.y = a; }
  tcyl(pz, 4.25, 4.25, .03, GOLD, 0, .075, 0, 32, o0); tcyl(pz, 4.0, 4.0, .04, '#2a2a3a', 0, .08, 0, 32, o0);
  for (const [key, deg] of Object.entries(DAIS)) { const a = deg * Math.PI / 180 + ry0, m = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, .03, 8, 1, false, a - Math.PI / 4, Math.PI / 2), mat(PATH_COLOR[key])); m.position.y = .1; pz.add(m); } // (the four paths' quarters, each toward its master)
  tcyl(pz, 2.0, 2.0, .04, MAR, 0, .12, 0, 24, o0); tcyl(pz, 2.1, 2.1, .03, GOLD, 0, .115, 0, 24, o0);
  // ---- the ring of columns with the architrave on them, open at the way in and behind each station
  const NC = 20, CR = CIRCLE.base - .7, CH = 4.6, open = (deg) => { const d = ((deg % 360) + 360) % 360; if (d < 13 || d > 347) return true; return Object.values(DAIS).some((s) => Math.abs(((d - s + 540) % 360) - 180) < 7); };
  const cols = [];
  for (let i = 0; i < NC; i++) {
    const deg = (i + .5) / NC * 360; if (open(deg)) { cols.push(null); continue; }
    const [x, z] = P(deg, CR), q = K.grp(x, z, 0, { y: YP }); cols.push([x, z]);
    box(q, .95, .26, .95, ST, 0, .13, 0); tcyl(q, .36, .4, .22, MAR, 0, .37, 0, 12); cyl(q, .33, CH - .7, MAR, 0, .48 + (CH - .7) / 2, 0, 12);
    tcyl(q, .46, .34, .24, MAR, 0, CH - .1, 0, 12); box(q, 1.0, .2, 1.0, ST, 0, CH + .1, 0);
    K.col(x, z, .45);
  }
  for (let i = 0; i < NC; i++) { const a = cols[i], b = cols[(i + 1) % NC]; if (!a || !b) continue; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) + 1; const q = K.grp(mx, mz, Math.atan2(b[0] - a[0], b[1] - a[1]), { y: YP }); box(q, .6, .5, L, ST, 0, CH + .45, 0); box(q, .64, .12, L + .04, GOLD, 0, CH + .25, 0, o0); box(q, .7, .2, L + .1, MAR, 0, CH + .8, 0); }
  // ---- the altar in the middle: a round stone, the flame of four colours (as before), a gilded rim
  const al = K.grp(0, 0, 0, { y: YP + .1 }), alF = K.grp(0, 0, 0, { y: YP + .1, dyn: true }); // (the stone baked, the flames live)
  tcyl(al, .9, 1.05, .3, ST2, 0, .15, 0, 16); tcyl(al, .7, .85, .9, ST, 0, .75, 0, 12); tcyl(al, .82, .72, .12, GOLD, 0, 1.26, 0, 12); tcyl(al, .5, .35, .25, '#8a6a3a', 0, 1.42, 0, 10);
  FLAME.forEach((col, i) => { const a = i / FLAME.length * TAU; fires.push(flame(alF, Math.sin(a) * .18, 1.5, Math.cos(a) * .18, 1.2, [col, col, '#ffffff'])); });
  K.col(0, 0, 1.0);
  K.lamps.push({ x: c.x, y: YP + 2.2, z: c.z, color: '#ffe0a0', r: 18, i: 2.6, flicker: true });
  // ---- the four daises (the masters stand on them, index.js yOff), each edged in its path's colour
  for (const key of Object.keys(DAIS)) {
    const s = daisSpot(c, key), q = K.grp(s.x - c.x, s.z - c.z, s.ry, { y: YP });
    tcyl(q, 1.2, 1.35, .3, ST2, 0, .15, 0, 16); tcyl(q, 1.05, 1.12, .1, PATH_COLOR[key], 0, .33, 0, 16); tcyl(q, 1.14, 1.14, .04, GOLD, 0, .3, 0, 16, o0);
  }
  // a brazier on a tripod: a bronze bowl, a live flame, a lamp when lamp is set
  const brazier = (dx, dz, y, s = 1, C = ['#ff5a1a', '#ffb02e', '#fff2a8'], lamp = false) => {
    const q = K.grp(dx, dz, 0, { y }), qf = K.grp(dx, dz, 0, { y, dyn: true }); // (the stand baked, the flame live)
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = cyl(q, .04 * s, 1.2 * s, BRONZE, Math.sin(a) * .22 * s, .55 * s, Math.cos(a) * .22 * s, 5); l.rotation.set(Math.cos(a) * .25, 0, -Math.sin(a) * .25); }
    tcyl(q, .42 * s, .22 * s, .3 * s, BRONZE, 0, 1.2 * s, 0, 10); tcyl(q, .44 * s, .44 * s, .04 * s, GOLD, 0, 1.36 * s, 0, 10, o0);
    fires.push(flame(qf, 0, 1.3 * s, 0, 1.4 * s, C)); K.col(dx, dz, .4 * s);
    if (lamp) K.lamps.push({ x: c.x + dx, y: y + 2.6, z: c.z + dz, color: lamp === true ? '#ffb35a' : lamp, r: 12, i: 1.5, flicker: true });
  };
  // a station's frame: a group on the plaza at angle deg and radius r, its +z toward the middle (x across, -z away from it)
  const station = (deg, r, o = {}) => { const [x, z] = P(deg, r); return { q: K.grp(x, z, toMid(x, z), { y: YP, dyn: o.dyn }), x, z, ry: toMid(x, z),
    w: (lx, lz) => { const a = toMid(x, z); return [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)]; } }; };
  const stDeg = (k) => DAIS[k];
  // ---- the warrior's station: a sand ring, a shield wall, racks of spears and swords, red banners, two braziers
  {
    const S = station(stDeg('kallimachos'), CIRCLE.ring + 2.4), q = S.q, RED = PATH_COLOR.kallimachos;
    tcyl(q, 2.6, 2.6, .05, '#d8bf8a', 0, .03, .4, 20, o0); tcyl(q, 2.7, 2.7, .04, RED, 0, .02, .4, 20, o0);
    const sw = new THREE.Group(); sw.position.set(0, 0, -2.3); q.add(sw);
    box(sw, 4.6, .12, .3, WOOD, 0, 1.75, -.1); for (const x of [-2.2, 2.2]) box(sw, .16, 2.0, .16, WOOD, x, 1.0, -.1);
    for (let i = 0; i < 5; i++) { const x = -1.8 + i * .9; cyl(sw, .42, .07, i % 2 ? BRONZE : RED, x, 1.45, .06, 14).rotation.x = Math.PI / 2; cyl(sw, .45, .04, GOLD, x, 1.45, .02, 14, o0).rotation.x = Math.PI / 2; ball(sw, .1, GOLD, x, 1.45, .12, 0, o0); }
    for (const sx of [-1, 1]) { const rk = new THREE.Group(); rk.position.set(sx * 3.1, 0, -1.2); rk.rotation.y = -sx * .6; q.add(rk);
      box(rk, 1.4, .1, .1, WOOD, 0, 1.6, 0); box(rk, 1.4, .1, .1, WOOD, 0, .5, 0); for (const x of [-.65, .65]) box(rk, .1, 1.8, .1, WOOD, x, .9, 0);
      for (let i = 0; i < 4; i++) { const x = -.45 + i * .3; if (sx < 0) { cyl(rk, .025, 2.4, '#4a3420', x, 1.2, .08, 5); cone(rk, .05, .22, '#c8ccd4', x, 2.5, .08, 4); } else { box(rk, .06, .9, .02, '#c8ccd4', x, 1.15, .08); box(rk, .2, .04, .05, GOLD, x, .68, .08); } } }
    for (const sx of [-1, 1]) { const [bx, bz] = S.w(sx * 2.6, -2.9); const b = PR.PROPS.banner(RED, 1 + (sx > 0)); K.put(b, bx, bz, S.ry, { y: YP }); }
    for (const sx of [-1, 1]) { const [bx, bz] = S.w(sx * 2.0, 1.6); brazier(bx, bz, YP, 1, ['#ff4a1a', '#ff9a2e', '#fff2a8'], sx > 0 ? '#ff9a4a' : false); }
    for (const [lx, lz] of [[-2.2, -2.4], [2.2, -2.4], [0, -2.4]]) { const [x, z] = S.w(lx, lz); K.col(x, z, .35); }
  }
  // ---- the archer's station: straw targets on stands before a little colonnade, a marble goddess, blue and gold banners
  {
    const S = station(stDeg('atalanta'), CIRCLE.ring + 2.2), q = S.q, BL = '#2e4aa8';
    for (const [lx, lz, a] of [[-1.6, -1.0, .25], [1.5, -1.6, -.2]]) { const t = new THREE.Group(); t.position.set(lx, 0, lz); t.rotation.y = a; q.add(t);
      for (const sx of [-1, 1]) { const l = box(t, .08, 1.7, .08, WOOD, sx * .45, .8, -.15); l.rotation.z = sx * .15; }
      const fc = new THREE.Group(); fc.position.set(0, 1.15, 0); fc.rotation.x = -.15; t.add(fc);
      cyl(fc, .62, .2, '#d8c078', 0, 0, 0, 16).rotation.x = Math.PI / 2;
      for (const [rr, col] of [[.5, '#f2ecd8'], [.38, '#2e4aa8'], [.26, '#f2ecd8'], [.13, '#c8302a']]) cyl(fc, rr, .02, col, 0, 0, .11, 16, o0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++) { const ar = cyl(fc, .012, .6, '#7a5430', -.08 + i * .1, .05 - i * .06, .35, 4, o0); ar.rotation.x = Math.PI / 2; box(fc, .08, .02, .1, '#f6f4f0', -.08 + i * .1, .05 - i * .06, .62, o0); } }
    const cn = new THREE.Group(); cn.position.set(0, 0, -3.1); q.add(cn);
    for (const x of [-2.4, -.8, .8, 2.4]) { box(cn, .6, .2, .6, ST, x, .1, 0); cyl(cn, .22, 3.0, MAR, x, 1.7, 0, 10); box(cn, .66, .2, .66, ST, x, 3.3, 0); }
    box(cn, 5.6, .4, .7, MAR, 0, 3.6, 0); box(cn, 5.64, .1, .74, GOLD, 0, 3.45, 0, o0); box(cn, 5.4, .14, .02, BL, 0, 3.62, .37, o0);
    for (const x of [-2.4, -.8, .8, 2.4]) { const [wx, wz] = S.w(x, -3.1); K.col(wx, wz, .35); }
    { const [x, z] = S.w(0, -4.1); K.put(PR.PROPS.statueBase(1, 3), x, z, S.ry, { y: YP }); }
    for (const sx of [-1, 1]) { const [bx, bz] = S.w(sx * 3.4, -1.0); K.put(PR.PROPS.banner(BL, 2 + (sx > 0)), bx, bz, S.ry, { y: YP }); }
    { const [x, z] = S.w(2.6, .8); brazier(x, z, YP, .9, ['#ffb02e', '#ffe08a', '#ffffff'], '#ffd890'); }
  }
  // ---- the mage's station: a tholos under a starry dome, a ring of glowing runes, orbs floating over it
  let runes = null; const orbs = [];
  {
    const S = station(stDeg('circe'), CIRCLE.ring + 3.8), q = S.q, BL = '#2c3a96', GLOW = '#6ab8ff', TR = 2.1;
    const th = new THREE.Group(); th.position.set(0, 0, -.2); q.add(th);
    tcyl(th, TR + .3, TR + .5, .3, ST2, 0, .15, 0, 20); tcyl(th, TR + .15, TR + .15, .04, '#1e2448', 0, .32, 0, 20, o0);
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU; if (Math.cos(a) > .8) continue; const x = Math.sin(a) * TR, z = Math.cos(a) * TR; cyl(th, .16, 3.0, MAR, x, 1.8, z, 8); box(th, .4, .16, .4, GOLD, x, 3.35, z, o0); const [wx, wz] = S.w(x, z - .2); K.col(wx, wz, .3); }
    tcyl(th, TR + .3, TR + .3, .4, MAR, 0, 3.6, 0, 20); tcyl(th, TR + .35, TR + .35, .1, GOLD, 0, 3.42, 0, 20, o0);
    const dm = ball(th, TR + .2, BL, 0, 3.8, 0, 1); dm.scale.set(1, .6, 1);
    for (let i = 0; i < 18; i++) { const a = i * 2.39, e = .25 + (i % 4) * .2, rr = TR + .22; ball(th, .11, '#ffe890', Math.sin(a) * Math.cos(e) * rr, 3.8 + Math.sin(e) * rr * .6, Math.cos(a) * Math.cos(e) * rr, 0, { basic: true, noShadow: true }); }
    cone(th, .16, .6, GOLD, 0, 5.4, 0, 6); ball(th, .12, '#ffe890', 0, 5.8, 0, 0, { basic: true, noShadow: true });
    // the runes: a glowing ring with marks round it on the floor round the master's dais, its light pulsing
    const dsp = daisSpot(c, 'circe'), rg = K.grp(dsp.x - c.x, dsp.z - c.z, 0, { y: YP + .05, dyn: true });
    const rm = new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: .85, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.9, 40), rm); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2; ring.userData.fx = true; rg.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.38, 40), rm); ring2.rotation.x = -Math.PI / 2; ring2.userData.fx = true; rg.add(ring2);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, m = new THREE.Mesh(new THREE.PlaneGeometry(.16, .26), rm); m.rotation.set(-Math.PI / 2, 0, -a); m.position.set(Math.sin(a) * 2.08, .01, Math.cos(a) * 2.08); m.userData.fx = true; rg.add(m); }
    PR.bake(rg, { keepGeo: true }); runes = rm; // (the rings and marks one mesh: they share the pulsing material)
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5, o = K.grp(dsp.x - c.x + Math.sin(a) * 1.9, dsp.z - c.z + Math.cos(a) * 1.9, 0, { y: YP, dyn: true }); ball(o, .16, '#9ad8ff', 0, 0, 0, 1, { basic: true, noShadow: true }); const h = ball(o, .26, GLOW, 0, 0, 0, 1, { basic: true, noShadow: true }); h.material = h.material.clone(); Object.assign(h.material, { transparent: true, opacity: .3, depthWrite: false }); h.userData.fx = true; orbs.push({ o, y: YP + 2.0 + i * .3, ph: i * 2.1 }); }
    for (const sx of [-1, 1]) { const [bx, bz] = S.w(sx * 3.6, -.4); K.put(PR.PROPS.banner(BL, 1 + (sx > 0)), bx, bz, S.ry, { y: YP }); }
    { const x = dsp.x - c.x, z = dsp.z - c.z; K.lamps.push({ x: c.x + x, y: YP + 2.2, z: c.z + z, color: '#6ab8ff', r: 14, i: 2.4 }); }
  }
  // ---- the rogue's station: awnings in purple over crates, barrels and jars, hanging lanterns, a darker floor
  {
    const S = station(stDeg('autolycus'), CIRCLE.ring + 2.4), q = S.q, PU = '#5a3a7a', PU2 = '#3e2858';
    tcyl(q, 3.0, 3.0, .04, '#6e6458', 0, .03, -.6, 16, o0);
    for (const [lx, lz, w, d, a] of [[-1.8, -1.9, 2.6, 2.0, .35], [1.8, -2.1, 2.6, 2.0, -.3]]) { const aw = new THREE.Group(); aw.position.set(lx, 0, lz); aw.rotation.y = a; q.add(aw);
      for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) cyl(aw, .05, pz > 0 ? 2.1 : 2.5, WOOD, px, (pz > 0 ? 2.1 : 2.5) / 2, pz, 5);
      const cv = box(aw, w + .3, .06, d + .3, PU, 0, 2.32, 0); cv.rotation.x = -.18;
      for (let i = 0; i < 6; i++) box(aw, (w + .3) / 6, .26, .04, i % 2 ? PU : PU2, -w / 2 - .15 + (i + .5) * (w + .3) / 6, 2.05, d / 2 + .2, o0);
      const lt = new THREE.Group(); lt.position.set(0, 1.75, d / 2); aw.add(lt); box(lt, .02, .3, .02, '#2a2420', 0, .2, 0, o0); box(lt, .2, .26, .2, '#3a2a20', 0, -.05, 0); box(lt, .14, .18, .14, '#ffb84a', 0, -.05, 0, { basic: true, noShadow: true });
      const [wx, wz] = S.w(lx, lz); K.col(wx, wz, .9); }
    for (const [lx, lz, kind, sc] of [[-2.4, -1.2, 'crate', .5], [-1.6, -2.4, 'crate', .6], [-1.6, -2.4, 'crate2', .45], [2.5, -1.4, 'barrel', .9], [1.5, -2.6, 'barrel', .8], [2.2, -2.8, 'amphora', 1], [-.4, -2.9, 'amphora', .9], [.4, -3.0, 'sack', 1]]) {
      const [wx, wz] = S.w(lx, lz), o = K.grp(wx, wz, S.ry + lx, { y: YP + (kind === 'crate2' ? .5 : 0) });
      if (kind === 'crate' || kind === 'crate2') PR.DRESS.crate(o, 0, 0, 0, sc); else if (kind === 'barrel') PR.DRESS.barrel(o, 0, 0, 0, sc); else if (kind === 'amphora') PR.DRESS.amphora(o, 0, 0, 0, sc); else { const b = ball(o, .32, '#a8885a', 0, .28, 0, 0); b.scale.set(1, .9, .8); }
      if (kind !== 'crate2') K.col(wx, wz, .4);
    }
    { const [x, z] = S.w(0, 1.4); K.lamps.push({ x: c.x + x, y: YP + 2.0, z: c.z + z, color: '#ffa850', r: 10, i: 1.8, flicker: true }); }
  }
  // ---- the gate at the foot of the steps: two pylons, four columns, a lintel and a gilded pediment
  {
    const GR = CIRCLE.base + CIRCLE.ramp + 1.6, [gx, gz] = P(0, GR), q = K.grp(gx, gz, ry0, { y: y0 }), GW = 7.2, GH = 6.2;
    for (const sx of [-1, 1]) { box(q, 1.7, GH, 1.7, ST2, sx * (GW / 2 + .85), GH / 2, 0); box(q, 1.9, .3, 1.9, ST, sx * (GW / 2 + .85), GH + .15, 0); box(q, 1.9, .3, 1.9, ST, sx * (GW / 2 + .85), .15, 0); const [cx, cz] = P(0, GR); const a = ry0 + Math.PI / 2; K.col(cx + Math.sin(a) * sx * (GW / 2 + .85), cz + Math.cos(a) * sx * (GW / 2 + .85), 1.1); }
    for (const x of [-2.4, 2.4]) { box(q, .8, .25, .8, ST, x, .12, .4); cyl(q, .32, GH - .5, MAR, x, .25 + (GH - .5) / 2, .4, 12); tcyl(q, .44, .32, .25, MAR, x, GH - .15, .4, 12); const a = ry0 + Math.PI / 2; K.col(gx + Math.sin(a) * x + Math.sin(ry0) * .4, gz + Math.cos(a) * x + Math.cos(ry0) * .4, .4); }
    box(q, GW + 3.8, .7, 2.2, MAR, 0, GH + .35, .2); box(q, GW + 3.9, .16, 2.3, GOLD, 0, GH + .1, .2, o0); box(q, GW + 3.6, .3, .05, '#2a3a6a', 0, GH + .42, 1.32, o0);
    for (const [w, dz, col, o] of [[5.4, 1.9, MAR, {}], [4.7, .05, '#2a3a6a', o0]]) { const pg = new THREE.Group(); pg.position.set(0, GH + .72, .2 + (dz < 1 ? 1.12 : 0)); pg.scale.set(1, .32, 1); q.add(pg); box(pg, w / Math.SQRT2, w / Math.SQRT2, dz, col, 0, 0, 0, o).rotation.z = Math.PI / 4; } // (the pediment: a diamond whose lower half the lintel hides)
    for (const sx of [-1, 0, 1]) cone(q, .22, .6, GOLD, sx * 2.6, GH + (sx ? 1.0 : 1.75), .2, 6);
    ball(q, .3, GOLD, 0, GH + 1.15, 1.2, 0, o0);
    for (const sx of [-1, 1]) { const a = ry0 + Math.PI / 2, x = gx + Math.sin(a) * sx * (GW / 2 + .2) + Math.sin(ry0) * 2.2, z = gz + Math.cos(a) * sx * (GW / 2 + .2) + Math.cos(ry0) * 2.2; brazier(x, z, y0, 1.15, ['#ff5a1a', '#ffb02e', '#fff2a8'], sx > 0); }
    // the avenue up to it: two pairs of statues facing across it
    for (const [d, kind] of [[GR + 4.2, 0], [GR + 8.6, 3]]) for (const sx of [-1, 1]) { const a = ry0 + Math.PI / 2, x = Math.sin(ry0) * d + Math.sin(a) * sx * 3.6, z = Math.cos(ry0) * d + Math.cos(a) * sx * 3.6; K.put(PR.PROPS.statueBase(kind + (sx > 0 ? 2 : 0), 5 + d | 0), x, z, a + (sx > 0 ? Math.PI : 0), { y: y0 }); }
    // braziers at the head of the steps, where the plaza begins
    for (const sx of [-1, 1]) { const a = ry0 + Math.PI / 2, d = CIRCLE.base - 1.2, x = Math.sin(ry0) * d + Math.sin(a) * sx * 2.6, z = Math.cos(ry0) * d + Math.cos(a) * sx * 2.6; brazier(x, z, YP, 1, ['#ff5a1a', '#ffb02e', '#fff2a8']); }
  }
  // ---- fountains in the court on either side of the avenue, benches round the court for those who only watch
  for (const sx of [-1, 1]) { const [x, z] = P(sx * 42, CIRCLE.r - 3.8); K.put(PR.PROPS.fountain(sx > 0 ? 2 : 4), x, z, toMid(x, z)); }
  for (const deg of [90, -90, 150, -150]) { const [x, z] = P(deg, CIRCLE.r - 2.2); K.put(PR.PROPS.bench(3), x, z, toMid(x, z)); }
  for (const deg of [65, -65, 115, -115, 180]) { const [x, z] = P(deg, CIRCLE.r - 1.2); K.put(PR.PROPS.lampPost(1), x, z, 0); }
  let tt = 0;
  return K.finish((dt) => {
    tt += dt; for (const f of fires) flicker(f, tt);
    if (runes) runes.opacity = .6 + Math.sin(tt * 2.2) * .25;
    for (const b of orbs) { b.o.position.y = b.y + Math.sin(tt * 1.3 + b.ph) * .18; b.o.rotation.y = tt * .6; }
    void live;
  });
}

// ------------------------------------------------------------------------------------------- the old watch-post
export function buildRuins(g, c, st) {
  const K = kit(g, c.x, c.z, 'si_ruins');
  // the stump of the round tower: a ring of stones, one side higher. Roy 07.11 (v38: "the fire is exactly inside a blocked
  // stone circle"): the stones' colliders closed the ring and the watch-fire could not be reached; two stones of the low
  // west side (toward the road) are gone: the tower's fallen doorway, wide enough to walk in to the brazier
  const tw = K.grp(0, 0, 0);
  for (let i = 0; i < 16; i++) {
    if (i === 11 || i === 12) continue; // the doorway
    const a = i / 16 * TAU, h = 1 + Math.max(0, Math.sin(a + .6)) * 2.6 + (i % 3) * .3;
    box(tw, 1.3, h, .8, i % 2 ? '#a89f8a' : '#9a917c', Math.sin(a) * 3.2, h / 2, Math.cos(a) * 3.2).rotation.y = a;
    K.col(Math.sin(a) * 3.2, Math.cos(a) * 3.2, .7);
  }
  for (let i = 0; i < 9; i++) { const a = i * 2.1, r = 4.5 + (i % 3); ball(tw, .35 + (i % 3) * .12, '#8e877c', Math.sin(a) * r, .1, Math.cos(a) * r, 0).scale.y = .6; }
  K.put(PR.PROPS.ruinedColumns(3), 7, -3, .6);
  K.put(PR.PROPS.brokenArch(2), -7, 2.5, -.4);
  // the watch-fire on its stone, in the tower's middle: dark wood until it is lit
  const wf = K.grp(0, 0, 0, { dyn: true });
  tcyl(wf, .9, 1.05, .7, '#8e877c', 0, .35, 0, 10); tcyl(wf, .75, .55, .35, '#3a3640', 0, .85, 0, 10);
  for (let i = 0; i < 5; i++) { const lg = cyl(wf, .09, 1.1, '#5a3e26', 0, 1.15, 0, 5); lg.rotation.set(.5, i / 5 * TAU, 0); }
  const lit = new THREE.Group(); wf.add(lit);
  const fires = [flame(lit, 0, 1.15, 0, 2.6, ['#ff5a1a', '#ffb02e', '#fff2a8']), flame(lit, .25, 1.1, .1, 1.6, ['#ff7a2a', '#ffd06a', '#ffffff']), flame(lit, -.2, 1.1, -.15, 1.8, ['#ff6a1a', '#ffc04a', '#fff2a8'])];
  K.col(0, 0, 1.1);
  let tt = 0, smokeT = 0;
  return K.finish((dt) => {
    tt += dt; const on = !!st.lit(); lit.visible = on;
    if (!on) return;
    for (const f of fires) flicker(f, tt);
    if ((smokeT -= dt) <= 0) { smokeT = .25; g.fx?.spawn?.(new THREE.Vector3(c.x, g.world.ground(c.x, c.z) + 2.6, c.z), 2, { colors: ['#ffb02e', '#ff7a2a', '#5a5048'], speed: .6, life: 1.8, gravity: -1.4, size: .3, spread: .4 }); }
  });
}

// ------------------------------------------------------------------------------------------- Skala, the harbour hamlet
// poi.js planHamlets hands its helpers in: put(S, type, args, rad, r0, r1, o), addLot(lot), fits(x, z, rad, o), roadDir
export function planSkala(ctx, H, api) {
  const R = H.R, S = { R, cx: H.cx, cz: H.cz, lots: H.lots }, P = pierOf();
  const toSea = P.a; // houses face the sea; the stall and the board stand on the side toward the pier
  for (let k = 0; k < 4; k++) api.put(S, 'cycladicHouse', [k % 3, 7 + k], 5.2, 9, 18, { tries: 40, step: 2.4, gap: .8, road: 3.4 });
  api.put(S, 'marketStall', [2], 2.4, 4, 9, { ang: Math.PI / 2 - toSea, spread: 1.2, road: 2.6 });
  api.put(S, 'questBoard', [3], 1.2, 3, 7, { road: 2.4 });
  api.put(S, 'well', [], 1.7, 2, 6, { road: 3 });
  for (let k = 0; k < 3; k++) api.put(S, k ? 'goods' : 'nets', [k + 1], 1.4, 5, 13, { road: 2.2, step: 1.4 });
  api.put(S, 'lampPost', [0], .5, 4, 8, { road: 1.6 });
  api.put(S, 'bench', [2], 1, 4, 9, { road: 2 });
  // the pier: from the shore straight out to sea (a lot on the water, as the towns' docks: y 0, no pad)
  api.addLot({ type: 'pier', args: [P.len, 3.2, 5, 1], x: P.shore.x, z: P.shore.z, ry: P.a, y: 0, rad: 2, noPad: true, noReserve: true, noCol: true });
  // two fishing boats drawn up by the pier's sides
  for (const [s, k] of [[-1, 1], [1, 2]]) {
    const off = 4.2 * s, along = 6 + k * 3, bx = P.shore.x + Math.sin(P.a) * along + Math.cos(P.a) * off, bz = P.shore.z + Math.cos(P.a) * along - Math.sin(P.a) * off;
    if (T.heightAt(bx, bz) < -.4) api.addLot({ type: 'fishingBoat', args: [k, k - 1], x: bx, z: bz, ry: P.a + .2 * s, y: -.15, rad: 1.5, noPad: true, noReserve: true, noCol: true });
  }
  H.crowd.idle.push({ x: H.cx + 3, z: H.cz - 2, ry: toSea }, { x: H.cx - 4, z: H.cz + 3, ry: toSea + 1 });
  H.skala = true;
}

// ------------------------------------------------------------------------------------------- the boat at the landing
// Nausithous' rowing boat (props.js makeBoat, the game's own), moored by the pier's end; the voyage (voyage.js) takes it out.
// Roy 10.11 (route79): the boat waits at the island's far end, the landing below the watch-post (startisle.js boatPier), with
// a pier of its own (Skala's, the same kind, as the hamlet lays it out: planSkala); before, at Skala's pier
export function buildBoat(g) {
  const P = boatPier(), K = kit(g, P.moor.x, P.moor.z, 'si_boat');
  K.put(KIT.pier(P.len, 3.2, 7, 1), P.shore.x - P.moor.x, P.shore.z - P.moor.z, P.a, { y: 0, noCol: true });
  const b = PR.PROPS.boat(); const r = K.put(b, 0, 0, P.a, { y: .05, dyn: true, noCol: true });
  K.col(0, 0, 1.2);
  let tt = 0; const home = { x: P.moor.x, z: P.moor.z, a: P.a };
  const B = K.finish((dt) => { tt += dt; if (!B.sailing) { r.position.set(home.x, .05 + Math.sin(tt * 1.3) * .05, home.z); r.rotation.set(Math.sin(tt * .9) * .03, home.a, Math.sin(tt * 1.1) * .04); } });
  B.boat = r; B.home = home; B.sailing = false;
  return B;
}
