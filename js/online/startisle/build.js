// BETA ONLINE: Prote's buildings (Roy 05.11, starting-island-brief.md). Made from the game's own props (props.js PROPS,
// citykit.js KIT) and the primitives of models.js, like the job halls (online/jobplaces.js buildHall):
//   circle   the Circle of the Masters: a round paved floor, a ring of columns (some fallen), four daises with their path's
//            banner (Roy 07.11: four masters, one a profession; it was five), a flame of four colours on the altar in the
//            middle, where the demonstrations play (masterdemo.js)
//   ruins    the old watch-post on the eastern headland: the stump of a round tower, fallen columns, a broken arch, and the
//            watch-fire's brazier (dark until she lights it: q_si_letter)
//   skala    the harbour hamlet's plan (poi.js planHamlets calls it with the hamlet's own helpers): white houses, a stall, a
//            notice board, nets and goods, the pier out to sea (startisle.js pierOf), the fishing boats
// Each build returns what overworld.js addFeature expects: {root, colliders, lamps, update, dispose}.
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import * as PR from '../../props.js';
import { box, cyl, tcyl, ball, cone } from '../../models.js';
import { pierOf } from '../../startisle.js';

const TAU = Math.PI * 2;
export const CIRCLE = { r: 10, pad: 13, clear: 18, ring: 7.2, cols: 12, safe: 22 };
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
export function buildCircle(g, c) {
  const K = kit(g, c.x, c.z, 'si_circle'), y0 = c.y;
  // the floor: a paved disc, a darker ring, a step round it
  const fl = K.grp(0, 0, 0, { y: y0 });
  cyl(fl, CIRCLE.r + .6, .3, '#a39a84', 0, -.1, 0, 28);
  cyl(fl, CIRCLE.r, .32, '#cfc6ad', 0, -.06, 0, 28);
  cyl(fl, 3.2, .34, '#b8ad92', 0, -.04, 0, 20);
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; box(fl, .08, .02, CIRCLE.r - 3.4, '#a89e86', Math.sin(a) * (CIRCLE.r + 3.2) / 2, .11, Math.cos(a) * (CIRCLE.r + 3.2) / 2, { noShadow: true }).rotation.y = a; }
  // the columns: a ring, the one toward the way in left out (the gap), two of them fallen
  for (let i = 0; i < CIRCLE.cols; i++) {
    const a = (i + .5) / CIRCLE.cols * TAU + (c.ry || 0), x = Math.sin(a) * (CIRCLE.r - .2), z = Math.cos(a) * (CIRCLE.r - .2);
    const rel = Math.abs(Math.atan2(Math.sin(a - (c.ry || 0)), Math.cos(a - (c.ry || 0))));
    if (rel < .3) continue; // the way in
    if (i === 4 || i === 9) { // fallen: the drum on its side, the capital beside it
      const q = K.grp(x, z, a + Math.PI / 2, { y: y0 }); const d = cyl(q, .36, 3.2, '#e6dfcc', 0, .36, 0, 10); d.rotation.z = Math.PI / 2; box(q, .9, .3, .9, '#d8d0b8', 2, .15, .3); K.col(x, z, .6); continue;
    }
    const q = K.grp(x, z, 0, { y: y0 });
    box(q, .9, .25, .9, '#d8d0b8', 0, .12, 0); cyl(q, .34, 4.2, '#efe9d8', 0, 2.35, 0, 12); box(q, .95, .3, .95, '#d8d0b8', 0, 4.6, 0);
    K.col(x, z, .5);
  }
  // the four daises, each with its path's banner behind it
  for (const key of Object.keys(DAIS)) {
    const s = daisSpot(c, key), dx = s.x - c.x, dz = s.z - c.z, q = K.grp(dx, dz, s.ry, { y: y0 });
    tcyl(q, 1.15, 1.3, .3, '#bdb39a', 0, .15, 0, 14); tcyl(q, 1.0, 1.1, .1, PATH_COLOR[key], 0, .33, 0, 14);
    const bx = dx - Math.sin(s.ry) * 1.6, bz = dz - Math.cos(s.ry) * 1.6;
    K.put(PR.PROPS.banner(PATH_COLOR[key], key.length), bx, bz, s.ry, { y: y0 });
  }
  // the altar in the middle: a round stone, the flame of four colours
  const al = K.grp(0, 0, 0, { y: y0, dyn: true });
  tcyl(al, .7, .85, .9, '#d8d0b8', 0, .45, 0, 12); tcyl(al, .8, .7, .12, '#b8ad92', 0, .96, 0, 12); tcyl(al, .5, .35, .25, '#8a6a3a', 0, 1.12, 0, 10);
  const fires = FLAME.map((col, i) => { const a = i / FLAME.length * TAU; return flame(al, Math.sin(a) * .18, 1.2, Math.cos(a) * .18, .9, [col, col, '#ffffff']); });
  K.col(0, 0, .9);
  K.lamps.push({ x: c.x, y: y0 + 1.8, z: c.z, color: '#ffe0a0', r: 16, i: 2.4, flicker: true });
  // benches outside the ring, for those who only watch
  for (const a of [.9, -.9, 2.3, -2.3]) { const aa = a + (c.ry || 0), x = Math.sin(aa) * (CIRCLE.r + 2.2), z = Math.cos(aa) * (CIRCLE.r + 2.2); K.put(PR.PROPS.bench(3), x, z, aa + Math.PI); }
  let tt = 0;
  return K.finish((dt) => { tt += dt; for (const f of fires) flicker(f, tt); });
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

// ------------------------------------------------------------------------------------------- the boat at the pier
// Nausithous' rowing boat (props.js makeBoat, the game's own), moored by the pier's end; the voyage (voyage.js) takes it out
export function buildBoat(g) {
  const P = pierOf(), K = kit(g, P.moor.x, P.moor.z, 'si_boat');
  const b = PR.PROPS.boat(); const r = K.put(b, 0, 0, P.a, { y: .05, dyn: true, noCol: true });
  K.col(0, 0, 1.2);
  let tt = 0; const home = { x: P.moor.x, z: P.moor.z, a: P.a };
  const B = K.finish((dt) => { tt += dt; if (!B.sailing) { r.position.set(home.x, .05 + Math.sin(tt * 1.3) * .05, home.z); r.rotation.set(Math.sin(tt * .9) * .03, home.a, Math.sin(tt * 1.1) * .04); } });
  B.boat = r; B.home = home; B.sailing = false;
  return B;
}
