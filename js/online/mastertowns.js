// BETA ONLINE, village175b (Roy 15.11, on the masters' villages: "it is still not good, all you did was move the fence. I want
// every village to be a real small town (really) of its own. The MASTER's house in the middle, and it need not be so big from
// outside. If you made the floor dark in the rogue's village, make everything around it dark, really create an atmosphere. The
// same for the other villages. In the archer's village make everything very tropical, with lots of tall trees, so it is fun to
// come back there. And the style of the houses may change a little in each master's village, they are special places.")
// Each town here is a concept (mastervil.js CONCEPTS: house, terraces, people, folk, ladders, build, view) and its dressing
// (mastervil.js DRESSUP: ground, mood, shade, grade, dress), built with mastervil.js's kit:
//   the plan      the master's house (masterhouse.js, scaled down) on a podium in the middle; a square before it; streets out
//                 from it; 10-14 houses in the town's own style; the four sellers' booths (citykit.js shopBooth) on the square;
//                 a well / statue / fountain; a wall or a natural border with a gate on the road; levels and stairs
//                 (villagelevels.js terraces) and a ladder (climb.js) as part of the plan
//   atmosphere    the ground painted far round the town (jobbiome.js mv shapes), the light, fog and grade there (mood), every
//                 built part's colour (shade), the planted trees' colour (tint), motes
//   performance   (Documentation/PERFORMANCE_RULES.md) everything static is baked (mastervil.js kit done: props.js bake), the
//                 trees instanced (one draw a kind), all fires one batch (mastervil.js fireBatch), few figures
// master-towns (Roy 25.11: "their houses need to be integrated in a better way and not be put stuck in the middle of the
// town"): the master's house no longer stands in the town's middle. In each town it closes the far end of the main street,
// in line with the buildings there, its door to the square: the warrior's against the north wall between the barracks, the
// archer's at the back of the hollow, 4 m north, under the edge of the two giant trees' crowns, the rogue's
// up on the rim at the head of the north stair between the townhouses, Hecate's temple before the mage's north houses. The
// square in the middle is open. Only C.house / C.temple, the house's own podium and the ground under it moved (and three
// small props out of its way: the archer's two bush clumps behind the old podium, the mage's crystal and owl idol).
// Layout coordinates as mastervil.js: +x screen right, +z toward the camera.
import * as THREE from '../three.module.min.js';
import * as PR from '../props.js';
import { box, cyl, tcyl, ball, cone } from '../models.js';
import { makeVillager, makeHecate, makeArtemis, makeGuard, makeAthena } from '../cast.js';
import { makeDummy } from './jobcast.js';
import { makeDog, makeChicken, makeGoat } from '../bestiary.js';

const TAU = Math.PI * 2, PI = Math.PI;
const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r]; // (a: the layout angle, 0 = +x, PI/2 = +z toward the camera)
const toward = (x, z, fx, fz) => Math.atan2(fx - x, fz - z); // the turn that faces (fx, fz)
// a house of the kit (props.js) with a collider round its walls (the town's streets go round them)
const bld = (K, x, z, ry, kind, seed, color) => { K.house(x, z, ry, kind, seed, color); const w = K.W(x, z), [hw, hd] = kind === 'hut' ? [1.9, 1.7] : [2.9, 2.5]; K.cols.push({ type: 'box', x: w.x, z: w.z, hw, hd, rot: -(ry + PI / 4) }); };
const near = (a, b, w) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < w;
// the sellers' booths: [role (citykit.js BOOTH_LOOK), the seller's key, x, z, the point its front faces] -> people and booths
const booths = (L) => ({ people: Object.fromEntries(L.map(([, k, x, z, fx, fz]) => [k, [x, z, toward(x, z, fx, fz)]])), build: (K) => { for (const [role, , x, z, fx, fz] of L) K.booth(role, x, z, fx, fz); } });
// a landing on a rim / a raised street, its stair down to the lower level (toward the centre) and a short one out
const landing = (r, a, o = {}) => { const [x, z] = polar(r, a); return { x, z, w: o.w || 5.2, d: o.d || 2.6, ry: Math.atan2(x, z), h: o.h ?? .35, stairs: [{ side: 'n', at: 0, w: o.sw || 3.2, len: o.len || 7.6 }, { side: 's', at: 0, w: o.sw || 3.2, len: o.out || 1.2 }], c: o.c, noTop: true }; };

// ================================================================== the rogue: the Night Market of Autolycus
// Identity: a sunken thieves' quarter at night under violet skies. The old den's pit is the market square (open: Nyx's
// black statue on it), the master's house up on the rim at the head of the north stair (master-towns); the four sellers' booths round the pit floor; a retaining
// wall rings the floor, four stairs climb it to the rim, where the dark townhouses stand shoulder to shoulder, lantern lines
// strung between them; a rough wall with a torch-lit gate outside them, and a black forest beyond it. Everything is dark
// (shade, tint, ground, light and fog): the lanterns, the violet fires and the booths' wares carry the colour.
const DK = ['#4a4552', '#3e3a46', '#565060', '#423e4c'], DKW = ['#5a5464', '#4a4552', '#6a6474', '#55505e'], GOLD = '#e2b84a';
const ROGUE_STREETS = [PI / 2, PI, 0, -PI / 2]; // the four ways out of the pit: south (the gate road), west, east, north
const ROGUE_BOOTHS = booths([['weaponsmith', 'sinon', -8.6, 4.4, 0, 6.5], ['armourer', 'myrrhine', 8.6, 4.4, 0, 6.5], ['priest', 'agamede', -9.4, -4.2, -2, 4], ['alchemist', 'nyctimene', 9.4, -4.2, 2, 4]]);
const RIM_DUSK = new THREE.Color('#231d30'), HSL = {};
export const ROGUE_TOWN = {
  C: { he: 'שוק הלילה של אוטוליקוס', en: 'The Night Market of Autolycus', pad: 15, clear: 46,
    house: [0, -25.4, 0, .7], houseOnPodium: true, houseFlat: [6.5, 3], // (master-towns: on the rim, at the head of the north stair, between the townhouses; it stands on the rim's own ground)
    houseStyle: { wall: '#4e4656', wall2: '#3e3848', base: '#2e2a30', roof: '#2a1e34', roof2: '#1e1628', col: '#5a5262', glow: '#d0a0ff' },
    terraces: [
      ...ROGUE_STREETS.map((a) => landing(20.9, a, { c: ['#4a4454', '#3e3848', '#5a5464'], top: DK })),
    ],
    people: ROGUE_BOOTHS.people,
    folk: [[-2.8, 11.6, PI * .8, 11], [4.6, 6.4, -1.2, 23], [-24.5, 3.2, 1.6, 37]],
    dummy: [-7.6, -.4, PI / 2],
    ladders: [{ x: 15.9, z: -15.9, r: 1.6, top: 6.3, dir: 0 }],
    build(K, h) {
      const rim = h.y + (h.sunk || 0);
      // the pit floor: dark cobbles in rings, the square before the house laid in slabs
      for (const [x, z, ry] of [[11.6, .4, -PI / 2], [-4.8, -10.4, 0], [4.8, -10.4, 0]]) K.stall(x, z, ry, Math.floor(K.R() * 4));
      ROGUE_BOOTHS.build(K);
      // the retaining wall round the floor (the stairs cut it: K.off), lantern posts on its top
      K.lowWall(Array.from({ length: 61 }, (_, i) => polar(13.5, i / 60 * TAU)), 1.2, { c: DKW });
      // Nyx's statue on the square, offerings, violet braziers by the podium's stair
      K.statue(makeHecate, 0, 8.4, 0, { s: 1.35, stone: '#241e2c', k: .88, ped0: '#3a3640' }); K.offerings(0, 9.6, 0, .7);
      for (const sx of [-1, 1]) K.brazier(sx * 3, 3.4, ['#6a2aff', '#a66bff', '#f0e0ff'], '#a66bff', 1.2);
      // the dice game, a cistern, a fence's table of stolen silver
      { const x = -5.4, z = 9.6, q = K.grp(x, z, -.5); box(q, 1, .5, .8, '#5a4030', 0, .25, 0); for (let k = 0; k < 3; k++) box(q, .1, .1, .1, '#efe8d6', (k - 1) * .2, .55, (K.R() - .5) * .3, { noShadow: true }); for (let k = 0; k < 8; k++) tcyl(q, .06, .06, .03, GOLD, (K.R() - .5) * .7, .52, (K.R() - .5) * .5, 6, { noShadow: true });
        K.fig(() => makeVillager(133), x - .9, z + .9, 2.3, { kneel: true }); K.fig(() => makeVillager(147), x + .9, z - .5, -1.1, { sit: true }, { y: K.gy(x + .9, z - .5) + .05 }); }
      { const q = K.grp(5.6, 9.8); cyl(q, 1.2, .6, '#4a4552', 0, .3, 0, 14); cyl(q, 1, .02, '#141a26', 0, .55, 0, 14); for (let i = 0; i < 2; i++) { const p = tcyl(q, .05, .05, 1.7, '#2a2228', i ? .9 : -.9, .85, 0, 4); p.rotation.z = 0; } box(q, 2, .08, .08, '#2a2228', 0, 1.7, 0); }
      K.critter(makeDog, 3.2, 11.4, 2.4, { tint: [['#c8955a', '#3a3036'], ['#5a3e26', '#241e22']] });
      // the rim: dark townhouses round the pit, shoulder to shoulder, their doors to the pit; sheds and lean-tos behind them
      const roofs = ['#3a2a44', '#2a2232', '#4a2a3a', '#2e2a3e'];
      let n = 0;
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU + .13; if (ROGUE_STREETS.some((s) => near(a, s, .36))) continue; const [x, z] = polar(26 + (i % 2) * 1.2, a); bld(K, x, z, toward(x, z, 0, 0), [0, 1, 4, 0, 3, 1][n % 6], 30 + i, roofs[n % 4]); n++; }
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + .3; if (ROGUE_STREETS.some((s) => near(a, s, .3))) continue; const [x, z] = polar(31.5, a); bld(K, x, z, toward(x, z, 0, 0), 'hut', 60 + i); }
      // the lookout tower on the rim (its ladder: climb.js, C.ladders), a crouching lookout on top
      K.tower(15.9, -15.9, 1.6, 6, '#4a4552', { trim: '#3a3640', base: '#3e3a46', y: rim }); { const w = K.W(15.9, -15.9); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: 1.75 }); }
      K.fig(() => makeVillager(158), 15.4, -16.5, PI * .85, { kneel: true }, { y: rim + 6.32 });
    },
    view: { x: 0, z: 2, k: 1.55 }, close: { x: 0, z: 5, k: .62 } },
  D: { lean: .25, wallR: 35, surround: false, vary: ['DARK', 'DARK', 'ROCK'],
    mood: { sun: .5, hemi: .62, sky: '#4a4068', sunC: '#b8a8e0', skyK: .55, fog: '#1c1826', fogK: .7, night: .55 },
    grade: { sat: -.1, con: .12, expo: -.1 },
    // every built part a good deal darker and cooler (the leaves the most), drawn toward the night's violet
    shade: (c) => { c.getHSL(HSL); const leaf = HSL.h > .14 && HSL.h < .5 && HSL.s > .12; c.setHSL(HSL.h, HSL.s * (leaf ? .5 : .55), HSL.l * (leaf ? .4 : .44)); c.lerp(RIM_DUSK, .2); },
    ground: [['c', 0, 0, 66, 'DARK', 6], ['c', 0, 0, 36, 'VOLCANIC', 2], ['c', 0, 0, 13.4, 'VOLCANIC', .8], ...ROGUE_STREETS.map((a) => ['p', [polar(14, a), polar(a === PI / 2 ? 40 : 33, a)], 3, 'VOLCANIC', .5]), ['c', 0, 0, 24.2, 'VOLCANIC', .4], ['c', 0, 0, 22.2, 'DARK', .4]],
    dress(K, h) {
      const R = K.R, pick = K.pick, rim = h.y + (h.sunk || 0);
      // the wall outside the houses, open on the gate road; its gate posts and their torches
      const WR = 35.5, WG = .2;
      K.lowWall(Array.from({ length: 73 }, (_, i) => polar(WR, PI / 2 + WG + i / 72 * (TAU - 2 * WG))), 1.9, { c: DKW });
      for (const a of [PI / 2 + WG, PI / 2 - WG]) { const [x, z] = polar(WR, a), q = K.grp(x, z); box(q, 1, 3, 1, '#3e3a46', 0, 1.5, 0); box(q, 1.2, .25, 1.2, '#4a4552', 0, 3.1, 0); const [tx, tz] = polar(WR - 1.1, a); K.torch(tx, tz, ['#ff6a1a', '#ffb02e', '#fff2a8'], 2.4); }
      // cobbled streets from the landings out (the gate road to the gate), litter and puddles
      // lanterns: on lines strung between the rim houses, on posts round the pit's wall, at the booths
      const lantern = (x, z, y) => { const q = K.grp(x, z, 0, { y }); box(q, .26, .34, .26, '#2a2228', 0, 0, 0); cone(q, .22, .18, '#2a2228', 0, .26, 0, 4); box(q, .02, .5, .02, '#c9ab6e', 0, .45, 0); K.fire(K.grp(x, z, 0, { dyn: true, y: y - .12 }), 0, 0, 0, .42, ['#ff8a2a', '#ffc04a', '#fff2a8'], '#ffb050', { smoke: false }); };
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8, [x0, z0] = polar(22.9, a - .2), [x1, z1] = polar(22.9, a + .2), q = K.grp((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), { y: rim + 4.4 }), L0 = Math.hypot(x1 - x0, z1 - z0);
        box(q, .03, .03, L0, '#c9ab6e', 0, 0, 0); for (let k = 0; k < 5; k++) box(q, .4, .45, .03, ['#8a2a3a', GOLD, '#5b3a5e', '#3a5a8a', '#efe8d6'][(k + i) % 5], 0, -.3, -L0 / 2 + 1 + k * (L0 - 2) / 4, { noShadow: true }); lantern((x0 + x1) / 2, (z0 + z1) / 2, rim + 3.9); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8, [x, z] = polar(14.6, a), q = K.grp(x, z); box(q, .14, 2.8, .14, '#2a2228', 0, 1.4, 0); box(q, .8, .08, .08, '#2a2228', .35, 2.75, 0); lantern(x + .7, z, K.gy(x, z) + 2.4); }
      // awnings over goods on the rim streets, loot and clutter, laundry between the houses
      for (const a of [PI * .75, PI * .25, -PI * .75]) { const [x, z] = polar(21.2, a), ry = toward(x, z, 0, 0) + PI; K.stall(x, z, ry, Math.floor(R() * 4)); K.crates(x + Math.cos(ry) * 2.2, z - Math.sin(ry) * 2.2, 3, ry); }
      for (const [x, z] of [[-8.4, -8.8], [8.4, -8.8], [-10.4, 7.4], [10.4, 7.4]]) { K.barrels(x, z, 3); K.sacks(x + .9, z + .8, 2, R()); }
      K.amphorae(-3.6, -9.6, 5, 0, '#3a3036'); K.amphorae(3.6, -9.6, 4, 0, '#5a3a3a');
      for (const a of [2.4, .75, -2.4, -.75]) { const [x0, z0] = polar(33.4, a - .11), [x1, z1] = polar(33.4, a + .11); K.laundry([x0, z0], [x1, z1], 2.6, ['#3a2a44', '#5b3a5e', '#1e1622', '#8a2a3a', '#d8c8a0']); }
      for (let i = 0; i < 22; i++) { const a = R() * TAU, r = 2 + R() * 10.5, q = K.grp(Math.cos(a) * r, Math.sin(a) * r, R() * TAU); if (i % 3) tcyl(q, .06, .06, .02, GOLD, 0, .02, 0, 6, { noShadow: true }); else box(q, .2, .03, .12, '#a8552e', 0, .02, 0, { noShadow: true }); }
      K.litter(0, 0, 13, 60, ['#3a2a22', '#2a2428', '#4a3a30', '#3b2a3e']); K.litter(0, 0, 30, 60, ['#3a2a22', '#2a2428', '#4a3a30']);
      K.puddle(-4, 4.8, .9, .5, .3); K.puddle(6.4, -1, .7, .5); K.puddle(-14, 21, 1, .6, .4); K.puddle(19, -9, .8, .5);
      // a notice of rewards by the way in; a trapdoor in the floor
      { const q = K.grp(-3.6, 23.4, .15); for (const sx of [-.8, .8]) box(q, .12, 2.2, .12, '#2a2228', sx, 1.1, 0); box(q, 1.9, 1.1, .08, '#3a2a22', 0, 1.55, 0); for (let k = 0; k < 5; k++) box(q, .36, .46, .02, pick(['#bfb3a0', '#a89c88', '#b4a690']), -.62 + (k % 3) * .62, 1.82 - Math.floor(k / 3) * .55, .06, { noShadow: true }); }
      { const q = K.grp(-7.4, 1.6, .3); box(q, 1.4, .06, 1.2, '#2a1e16', 0, .03, 0); for (let k = 0; k < 4; k++) box(q, .3, .07, 1.22, '#3a2a22', -.5 + k * .33, .05, 0); }
      // the slope between the floor and the rim: dark rock and brush
      K.tufts(0, 0, 14, 19.5, 120, { c: ['#2e3a2a', '#283224', '#363a2e'] });
      // the black forest outside the wall (instanced, tinted), a few dead trees and cypresses on the rim
      const T0 = []; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU + R() * .08, r = 39 + R() * 20; if (near(a, PI / 2, .14) && r < 50) continue; T0.push([pick(['blackpine', 'blackpine', 'cypress', 'titanfir', 'dead']), Math.cos(a) * r, Math.sin(a) * r, .9 + R() * .4]); }
      for (const a of [.4, 1.2, 2.0, 2.75, 3.5, 4.3, 5.2, 5.95]) { const [x, z] = polar(33.2, a); T0.push([pick(['cypress', 'dead', 'cypress']), x, z, .85 + R() * .2]); }
      K.trees(T0, { tint: '#6a6488' });
      K.bushes(-30, -14, 3, 5, ['#2a3a2a', '#24302a', '#323a30']); K.bushes(29, -15, 3, 5, ['#2a3a2a', '#24302a']); K.bushes(-31, 12, 3, 4, ['#2a3a2a', '#24302a']); K.bushes(30, 14, 3, 4, ['#2a3a2a', '#24302a']);
      K.tufts(0, 0, 24, 35, 200, { c: ['#2e3a2a', '#283224', '#363a2e'], flowers: .02, fc: ['#8a6ab8'] });
      // the air: low violet mist in the pit, moths round the lanterns, a haze over the rim
      K.motes('mist', 0, 0, 12, 46, { y0: .1, y1: 1.3, color: '#6a58a0', op: .16 }); K.motes('fly', 0, 2, 12, 30, { y0: .6, y1: 3.2, color: '#c89aff' }); K.motes('mist', 0, 0, 30, 40, { y0: 4.6, y1: 6.2, color: '#4a4068', op: .12 });
    } },
};

// ================================================================== the archer: the Green Hollow of Atalanta
// Identity: a hunters' town deep in a tropical forest. Giant trees close it in on every side (a natural border, a timber
// palisade and a gate on the road), palms and broad-leaved figs stand between the huts, vines on the fences, a spring pool
// with reeds, fireflies and falling leaves in a warm, humid green light. Atalanta's house sits in the middle on a mossy
// stone podium, the hunters' fire and its spit on the square before it, the four sellers' booths round the square; thatched
// huts along the streets, two of them up on timber stilts with their stairs, the kennel, the tanner's racks, Artemis'
// shrine in the trees, the range down the east street and a lookout with a ladder over the canopy's edge.
const ARCHER_BOOTHS = booths([['weaponsmith', 'teucer', -8.8, 2.6, 0, 6.5], ['armourer', 'kyrene', 8.8, 2.6, 0, 6.5], ['priest', 'iphigenia', -8.8, 10.4, 0, 6.5], ['alchemist', 'melampus', 8.8, 10.4, 0, 6.5]]);
const MOSS = ['#7a8a6a', '#6a7a5a', '#8a9a7a'], PLANK = ['#8a6a42', '#7a5a36', '#94744a', '#6e5030'], LOGS = ['#6a4a2a', '#5a3e22', '#7a5634'];
const STILTS = [{ x: -21.6, z: -12, w: 7.4, d: 6, h: 2.4, stairs: [{ side: 'e', at: 0, w: 2.2, len: 4 }], c: LOGS, top: PLANK, s: .9 }, { x: 22, z: -9, w: 7.4, d: 6, h: 2.4, stairs: [{ side: 'w', at: 0, w: 2.2, len: 4 }], c: LOGS, top: PLANK, s: .9 }];
const POOL = [-11.5, 20.5, 3.4];
export const ARCHER_TOWN = {
  C: { he: 'החורשה הירוקה של אטלנטה', en: 'The Green Hollow of Atalanta', pad: 30, clear: 48,
    house: [0, -8, 0, .75], houseOnPodium: true, // (master-towns: at the back of the hollow, 4 m north of where it stood: further and the giant trees' crowns hide its roof)
    houseStyle: { wall: '#a48a62', wall2: '#7a6040', base: '#6a7a5a', roof: '#3f6b3a', roof2: '#2f5a2a' },
    terraces: [{ x: 0, z: -12.45, w: 12, d: 12.1, h: 1, stairs: [{ side: 's', at: 0, w: 4.2, len: 2.4 }], c: MOSS, top: ['#8a8a6a', '#7a7a5a', '#96967a'] }, ...STILTS],
    people: ARCHER_BOOTHS.people,
    folk: [[4.6, 13.2, PI, 11], [-13, 7.8, 1.2, 23], [13, 8, -1.6, 37]],
    dummy: [-4.6, .6, PI / 2],
    ladders: [{ x: 19, z: -21, rect: [1.9, 1.9, 0], top: 5.2, dir: 0, wood: '#5a3e22', rung: '#7a5634' }],
    build(K) {
      ARCHER_BOOTHS.build(K);
      // the square: the hunters' fire with a stag on the spit, log seats; Atalanta's hound; a hunter resting by the fire
      { const q = K.grp(0, 6.5); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ball(q, .2, '#6a645a', Math.cos(a) * .75, .08, Math.sin(a) * .75, 0).scale.y = .6; } for (let i = 0; i < 4; i++) { const l = cyl(q, .09, 1.1, '#5a3e22', 0, .18, 0, 6); l.rotation.set(PI / 2 - .4, i / 4 * TAU, 0, 'YXZ'); } box(q, .9, .04, .9, '#2a1e16', 0, .02, 0); K.fire(K.grp(0, 6.5, 0, { dyn: true }), 0, .15, 0, 1.6, undefined, '#ffaa50', { ember: true }); const w = K.W(0, 6.5); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: .9 }); } // (the hunters' fire: one of the batched flames) const sp = K.grp(0, 6.5); for (const sx of [-1.1, 1.1]) { const l = tcyl(sp, .05, .05, 1.4, '#5e3d22', sx, .7, 0, 4); l.rotation.z = sx * .2; } box(sp, 2.6, .06, .06, '#5e3d22', 0, 1.3, 0); const deer = ball(sp, .35, '#8a5a34', 0, 1.15, 0, 1); deer.scale.set(2.2, 1, 1);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .5, q = K.grp(Math.cos(a) * 3.1, 6.5 + Math.sin(a) * 3.1, -a + PI / 2); const lg = cyl(q, .24, 1.6, '#6a4a2a', 0, .24, 0, 7); lg.rotation.z = PI / 2; }
      K.critter(makeDog, -1, 9.6, 2.6, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
      K.fig(() => makeVillager(21), 2.7, 8, -2.2, { sit: true }, { y: K.gy(2.7, 8) + .01 });
      // thatched huts along the streets, their doors to the street; two up on timber stilts (STILTS: terraces with stairs)
      for (const [x, z, ry, k] of [[-15, -.6, 0, 3], [-22, -.2, 0, 5], [-15, 13.2, PI, 7], [13.6, -1.8, 0, 9], [14.6, 14, PI, 11], [7.6, 19.5, -PI / 2, 13], [-6.4, 25.6, PI / 2, 15], [7.4, 26, -PI / 2, 17]]) bld(K, x, z, ry, 'hut', k);
      for (const S of STILTS) { const e = S.stairs[0].side === 'e' ? 1 : -1; bld(K, S.x - e * 1.3, S.z, e * PI / 2, 'hut', 21 + S.x); } // (the hut at the far side, its door to the stair: room on the deck before it)
      // Artemis' shrine in the trees behind the house, her statue and a pale-fire brazier
      { const tp = PR.makeTownTemple(5, '#3f6b3a'); const fl = []; for (const f of tp.flames || []) f.traverse?.((m) => { if (m.isMesh && m.material?.type === 'MeshBasicMaterial') fl.push(m); }); for (const m of fl) m.removeFromParent(); tp.update = null; K.put(tp, -17, -21, toward(-17, -21, 0, 0), .72, { noCol: true }); } // (its own altar flames hidden: draws of their own each) { const w = K.W(-17, -21); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: 4.6 }); }
      K.statue(makeArtemis, -10.5, -15.5, toward(-10.5, -15.5, 0, 0), { s: 1.4, stone: '#e8ecf0', k: .8 }); K.brazier(-8.4, -14.6, ['#9fd8ff', '#e8f6ff', '#ffffff'], '#c8e8ff');
      // the range down the east street: the shooting line, four butts and their hay
      for (let i = 0; i < 4; i++) { K.hay(27.6, 1 + i * 3.2, -PI / 2, 2); K.target(26.6, 1 + i * 3.2, -PI / 2, 1.1); }
      { const q = K.grp(18.6, 5.8, PI / 2); for (let i = 0; i < 6; i++) box(q, .08, .9, .08, '#5e3d22', -2.6 + i * 1.04, .45, 0); box(q, 5.4, .08, .1, '#5e3d22', 0, .86, 0); }
      // the kennel and its pack at the west street's end; the tanner's racks of hides
      { const q = K.grp(-24.4, 6.2, PI / 2); box(q, 3.4, 1.3, 2.2, '#7a5230', 0, .65, 0); cone(q, 2.3, 1, '#8a6a42', 0, 1.8, 0, 4).rotation.y = PI / 4; const w = K.W(-24.4, 6.2); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: 1.8 }); }
      for (let i = 0; i < 2; i++) K.critter(makeDog, -21.6, 4.4 + i * 3.4, PI / 2 + i, { tint: [['#c8955a', '#6a5a4a']] });
      for (let i = 0; i < 3; i++) { const q = K.grp(-18.6 + i * 2.6, 2.6, 0); for (const sx of [-1, 1]) cyl(q, .08, 2.2, '#5e3d22', sx, 1.1, 0, 4); box(q, 2.3, .08, .08, '#5e3d22', 0, 2.15, 0); box(q, 1.6, 1.4, .05, i % 2 ? '#a8784a' : '#8a5a34', 0, 1.3, 0); }
      // the spring pool: a ring of mossy stones, its water, lily pads, reeds (planted below)
      { const [px, pz, pr] = POOL, q = K.grp(px, pz); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; box(q, .9, .5 + (i % 3) * .08, .55, MOSS[i % 3], Math.cos(a) * pr, .25, Math.sin(a) * pr).rotation.y = -a + PI / 2; } cyl(q, pr - .1, .32, '#2f6a72', 0, .16, 0, 20); cyl(q, pr - .5, .33, '#3a7f86', 0, .17, 0, 20);
        for (let i = 0; i < 7; i++) { const a = K.R() * TAU, r = K.R() * (pr - .9); cyl(q, .28 + K.R() * .15, .02, '#4f8a3e', Math.cos(a) * r, .34, Math.sin(a) * r, 8, { noShadow: true }); }
        const w = K.W(px, pz); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: pr + .3 }); }
      // the lookout over the canopy's edge (its ladder: C.ladders): four posts, a planked platform with a rail, a thatch hood
      { const q = K.grp(19, -21); for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) { cyl(q, .16, 5.3, '#5a3e22', sx, 2.65, sz, 6); const w = K.W(19 + sx, -21 + sz); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: .25 }); }
        box(q, 3.8, .22, 3.8, '#7a5634', 0, 5.1, 0); for (const [sx, sz, w0, d0] of [[0, -1.8, 3.8, .1], [-1.8, 0, .1, 3.8], [1.8, 0, .1, 3.8]]) box(q, w0, .1, d0, '#5a3e22', sx, 6.1, sz);
        for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) cyl(q, .08, 2.6, '#5a3e22', sx, 6.4, sz, 5); const hd = cone(q, 3, 1.4, PAL_THATCH, 0, 8.3, 0, 4); hd.rotation.y = PI / 4;
        for (let k = 0; k < 4; k++) box(q, 3.4, .06, .06, '#5a3e22', 0, 1.2 + k * 1.1, k % 2 ? 1.5 : -1.5).rotation.z = k % 2 ? .5 : -.5; }
    },
    view: { x: 0, z: 2, k: 1.55 }, close: { x: 0, z: 6, k: .62 } },
  D: { wallR: 31, surround: false, vary: ['GARDEN', 'FOREST', 'MARSH'],
    mood: { sun: 1, hemi: 1.06, sky: '#a8e0a8', sunC: '#fff0c0', skyK: .32, fog: '#8cc49a', fogK: .42, night: 0 },
    grade: { sat: .16, con: .05, expo: .03 },
    ground: [['c', 0, 0, 64, 'FOREST', 6], ['c', 0, 0, 31, 'GARDEN', 3], ['c', 0, 6.5, 8.5, 'HEROES', 1.4],
      ['p', [[0, 13], [0, 40]], 3.2, 'HEROES', .6], ['p', [[0, -2], [0, -4.5]], 3.2, 'HEROES', .6], ['p', [[-9, 6.5], [-26, 5]], 2.6, 'HEROES', .6], ['p', [[9, 6.5], [19, 5.8]], 2.6, 'HEROES', .6], ['p', [[-6, -2], [-12, -12], [-15, -17]], 2, 'HEROES', .6], ['p', [[6, -2], [14, -10], [19, -18]], 2, 'HEROES', .6],
      ['c', POOL[0], POOL[1], 6.5, 'MARSH', 1.6], ['r', 23, 5.8, 10, 14, 0, 'MEADOW', 1], ['c', -17, -21, 6, 'ROCK', 1.4]],
    dress(K) {
      const R = K.R, pick = K.pick;
      // the palisade round the town, open on the gate road; the gate's posts, its antlers, its pale torches
      K.fenceLine(Array.from({ length: 49 }, (_, i) => polar(31, PI / 2 + .16 + i / 48 * (TAU - .32))));
      for (const sx of [-1, 1]) { const x = sx * 3.2, q = K.grp(x, 31); cyl(q, .3, 4.2, '#5a3e22', 0, 2.1, 0, 7); const w = K.W(x, 31); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: .4 }); K.torch(x - sx * .9, 30.2, ['#9fd8ff', '#e8f6ff', '#ffffff'], 2.4); }
      { const q = K.grp(0, 31, 0, { dy: 3.9 }); box(q, 7, .3, .35, '#5a3e22', 0, 0, 0); for (const sx of [-1, 1]) { const an = new THREE.Group(); an.position.set(sx * .3, .15, 0); an.rotation.z = sx * -.5; q.add(an); tcyl(an, .05, .06, 1.2, '#e8dcc0', 0, .6, 0, 4); for (let i = 0; i < 3; i++) { const b = tcyl(an, .035, .045, .5, '#e8dcc0', sx * .15, .5 + i * .25, 0, 4); b.rotation.z = sx * -.9; } } }
      // trodden streets, stepping stones on the gate road, leaf litter everywhere, flowers
      K.pebbles(0, 6.5, 1, 1.5, 14); K.litter(0, 6.5, 8, 40, ['#8a6a30', '#6a5a2a', '#4a3a2a']);
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 12 + R() * 16; K.litter(Math.cos(a) * r, Math.sin(a) * r, 3, 12, ['#6a7a30', '#8a7a30', '#5a6a2a', '#a8782e']); }
      K.flowers(-4.5, 15, 2.5, 30, ['#e04848', '#f2e6c4', '#e8a33a', '#e05a9a']); K.flowers(5, 16, 2, 24, ['#e05a9a', '#f2e6c4', '#ff8a3a']); K.flowers(-11, -6, 2, 20, ['#f2efe6', '#e05a9a']); K.flowers(POOL[0] + 4.2, POOL[1] - 2, 1.6, 18, ['#f2efe6', '#7ab0e8']);
      K.offerings(-10.5, -14, 0, .6); K.barrels(-11.6, 10.8, 3); K.sacks(11.6, 10.8, 3); K.amphorae(11.8, 1.4, 4); K.crates(-12, .8, 2);
      K.laundry([-19.6, 9.6], [-15.4, 9.6], 1.9, ['#a8784a', '#e8e0cc', '#3f6b3a', '#8a5a34']); K.laundry([16, 9.8], [20, 9.8], 1.9, ['#e8e0cc', '#3f7a3a', '#c94a3a']);
      K.put(PR.makeCart(2), 4.6, 16.4, .4, 1, { noCol: true }); K.yard('coop', 13, 21.4, -PI / 2);
      // the forest: giant trees all round outside the palisade (a natural wall of green), palms and figs inside between the
      // huts and along the streets, willows and reeds at the pool, vines on the fence posts (instanced: a draw a kind)
      const T0 = [];
      for (let i = 0; i < 60; i++) { const a = i / 60 * TAU + R() * .06, r = 34 + R() * 22; if (near(a, PI / 2, .1) && r < 46) continue; const front = a > .45 && a < PI - .45; T0.push([front ? pick(['palm', 'fig', 'bush', 'plane']) : pick(['titan', 'titan', 'grandoak', 'plane', 'palm', 'titan']), Math.cos(a) * r, Math.sin(a) * r, (front ? .75 : .95) + R() * .35]); } // (the camera's side kept lower: they stand between her and the camera)
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + .1, r = 33 + R() * 2.5; if (near(a, PI / 2, .14)) continue; const front = a > .45 && a < PI - .45; T0.push([front ? pick(['bush', 'oleander', 'fig']) : pick(['palm', 'fig', 'plane', 'palm']), Math.cos(a) * r, Math.sin(a) * r, 1 + R() * .3]); }
      for (const [x, z, k, sc] of [[-11.5, -1, 'palm', 1.2], [-18.5, -3, 'palm', 1.3], [-11.5, 13, 'palm', 1.15], [11, -4.5, 'palm', 1.25], [17.8, 2.4, 'palm', 1.1], [16.5, 10.5, 'palm', 1.2], [-17.5, 6.8, 'palm', 1.15],
        [-24, -6, 'plane', 1.1], [24.5, -2, 'titan', .8], [-25, 15, 'titan', .85], [21, 18, 'plane', 1.1], [-8, -19, 'titan', .8], [9, -20, 'grandoak', 1], [-26.5, -16, 'plane', 1], [26.5, -16, 'titan', .8],
        [-16.5, 17.5, 'willow', 1], [-26, 9.5, 'fig', 1.05], [25.6, 12.4, 'fig', 1]]) T0.push([k, x, z, sc]);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = POOL[2] + .5 + R() * .7; T0.push(['reeds', POOL[0] + Math.cos(a) * r, POOL[1] + Math.sin(a) * r, .9 + R() * .4]); }
      for (let i = 0; i < 26; i++) { const a = R() * TAU, r = 13 + R() * 16, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 3 && z > 10) continue; T0.push([pick(['bush', 'oleander', 'bush', 'fruit', 'agave']), x, z, .9 + R() * .5]); }
      for (let i = 0; i < 18; i++) { const [x, z] = polar(30.4, PI / 2 + .3 + i / 18 * (TAU - .6)); T0.push(['vine', x, z, 1, -Math.atan2(x, z)]); }
      K.trees(T0);
      K.tufts(0, 0, 10, 30, 260, { flowers: .14, c: ['#4f8a3e', '#5f9a46', '#3f7a36', '#6fa650'], fc: ['#e04848', '#f2e6c4', '#e8a33a', '#e05a9a'] });
      K.bushes(-9.5, -17, 2.4, 5, ['#3f7a36', '#4f8a3e', '#5f9a46']); K.bushes(10, -16, 2.4, 5, ['#3f7a36', '#4f8a3e']); /* (master-towns: from (-6, -16) and (7, -15), where the house's podium stands now: 3.5 m and 3 m out to its sides) */ K.bushes(-26, 2, 2, 4); K.bushes(26, 7, 2, 4);
      // the air: fireflies over the square and the pool, leaves falling from the canopy, a low warm mist
      K.motes('fly', 0, 4, 22, 60, { y0: .5, y1: 4.5, color: '#e8ff8a' }); K.motes('leaf', 0, 0, 30, 50, { y0: .2, y1: 10, color: '#8ab040' }); K.motes('mist', POOL[0], POOL[1], 6, 16, { y0: .1, y1: 1, color: '#e0f0e8', op: .14 });
    } },
};
const PAL_THATCH = '#c9ab6e';

// ================================================================== the warrior: the Bronze Drill-Town of Kallimachos
// Identity: a Spartan garrison town in pale stone and bronze under a hot sun. A square curtain of walls with four towers and
// a pylon gate (red banners, braziers on the gate road), the master's house on a stone podium against the north wall between the barracks (master-towns), the drill court of
// beaten sand before it where a line of hoplites trains, the four sellers' booths round the court, the raised palaestra with
// Athena's statue, dummies and racks on the west, a fountain court under a stoa on the east, barrack houses with red roofs
// round the walls, olives and cypresses; dust and embers in a golden light.
const WAR_BOOTHS = booths([['weaponsmith', 'lykos', -9.2, 3, 0, 7.5], ['armourer', 'melanippe', 9.2, 3, 0, 7.5], ['priest', 'enyo', -9.2, 11.6, 0, 7.5], ['alchemist', 'machaon', 9.2, 11.6, 0, 7.5]]);
const WST = ['#c4bba6', '#b0a68e', '#d6cdb8'], WRED = '#9e1b1b', WBRZ = '#b07a3a', WTOWERS = [-PI / 4, -3 * PI / 4, PI / 4, 3 * PI / 4];
export const WARRIOR_TOWN = {
  C: { he: 'עיר התרגול של קאלימכוס', en: "Kallimachos' Bronze Drill-Town", pad: 34, clear: 50,
    house: [0, -9.3, 0, .72], houseOnPodium: true, // (master-towns: against the north wall, between the barracks; a 1.5 m alley behind its podium)
    terraces: [{ x: 0, z: -13.6, w: 12, d: 11.8, h: 1.2, stairs: [{ side: 's', at: 0, w: 4.6, len: 2.6 }], c: WST },
      { x: -19.5, z: -8, w: 9, d: 11, h: 1.6, stairs: [{ side: 'e', at: 2.5, w: 3.4, len: 4.2 }], c: WST }],
    people: WAR_BOOTHS.people,
    folk: [[4.6, 15, PI, 11], [-14, 8.2, 1.2, 23], [14, 8.2, -1.6, 37]],
    dummy: [-5.6, 1.2, PI / 2],
    ladders: [{ x: 21.2, z: -21.2, rect: [1.7, 1.7, -PI / 4], top: 6.25, dir: -PI / 4 }],
    build(K) {
      WAR_BOOTHS.build(K);
      // the drill: five hoplites in line on the sand, shields up, the drill-master before them, spear raised
      for (let i = 0; i < 5; i++) K.fig(() => makeGuard(2 + i, i % 2 ? WRED : '#2e5a9a'), -4 + i * 2, 8.6, 0, { block: true });
      K.fig(() => makeGuard(9, WRED), 0, 12.2, PI, {});
      for (let i = 0; i < 6; i++) { const q = K.grp(-6 + (i % 2) * .6, 15 + i * .7); ball(q, .28 + (i % 3) * .06, '#8a8478', 0, .22, 0, 0).scale.y = .7; }
      // the palaestra up on its terrace: Athena, the dummies, the racks of spears and shields
      K.statue(makeAthena, -21.5, -11.5, toward(-21.5, -11.5, 0, 0), { s: 1.5, stone: '#ece6d8' });
      for (let i = 0; i < 3; i++) K.put(makeDummy('war'), -17.4, -11.5 + i * 2.6, PI / 2, 1);
      K.rack(-22.6, -6.4, PI / 2); K.rack(-22.6, -2.8, PI / 2);
      // the fountain court under its stoa on the east
      K.put(PR.makeStoa(14, 2), 22, -7, -PI / 2, 1, { noCol: true }); { const w = K.W(23.2, -7); K.cols.push({ type: 'box', x: w.x, z: w.z, hw: 3.6, hd: 7.2, rot: -(-PI / 2 + PI / 4) }); }
      K.put(PR.makeFountain(2), 14.5, -7, 0, .8, { noCol: true }); { const w = K.W(14.5, -7); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: 2 }); }
      // barrack houses with red roofs round the walls, their doors to the streets
      for (const [x, z, ry, v] of [[-12, -22, 0, 0], [-4, -23.5, 0, 1], [4, -23.5, 0, 4], [12, -22, 0, 0], [21, -.5, 0, 1], [21.5, 15, PI, 0], [13.5, 21.5, -PI / 2, 4], [-21.5, 15, PI, 1], [-13.5, 21.5, PI / 2, 0], [-22.4, 4.2, PI, 3]]) bld(K, x, z, ry, v, 80 + x * 3 + z, WRED);
      // the curtain wall: four towers, the pylon gate on the road
      for (const a of WTOWERS) { const [x, z] = polar(30, a), ty = Math.atan2(-Math.cos(a), -Math.sin(a)), q = K.grp(x, z, ty); box(q, 3.4, 6, 3.4, WST[(a > 0) ? 0 : 1], 0, 3, 0); box(q, 3.8, .3, 3.8, WST[2], 0, 6.1, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(q, .7, .6, .7, WST[1], sx * 1.55, 6.55, sz * 1.55); box(q, 3.5, .25, .1, WRED, 0, 5.2, 1.71); const w = K.W(x, z); K.cols.push({ type: 'box', x: w.x, z: w.z, hw: 1.75, hd: 1.75, rot: -(ty + PI / 4) }); } // (each tower set corner-on, its banner and its ladder toward the square)
      for (const sx of [-1, 1]) { const q = K.grp(sx * 3.6, 30); box(q, 1.6, 5.2, 1.6, WST[0], 0, 2.6, 0); box(q, 1.9, .3, 1.9, WST[2], 0, 5.35, 0); box(q, .9, 3, .06, WRED, 0, 3.2, .82); const w = K.W(sx * 3.6, 30); K.cols.push({ type: 'box', x: w.x, z: w.z, hw: .85, hd: .85, rot: -PI / 4 }); }
      { const q = K.grp(0, 30, 0, { dy: 5.2 }); box(q, 9, .7, 1.4, WST[1], 0, .35, 0); for (let i = 0; i < 5; i++) { const sh = cyl(q, .42, .08, i % 2 ? WRED : WBRZ, -3 + i * 1.5, .35, .72, 14); sh.rotation.x = PI / 2; } }
    },
    view: { x: 0, z: 3, k: 1.6 }, close: { x: 0, z: 7, k: .62 } },
  D: { wallR: 30, surround: false, vary: ['OLIVE', 'HEROES', 'ROCK'],
    mood: { sun: 1.04, hemi: 1, sky: '#f0dcb8', sunC: '#ffdcb0', skyK: .22, fog: '#e2c8a0', fogK: .25, night: 0 },
    grade: { sat: .07, con: .1, expo: .02 },
    ground: [['c', 0, 0, 62, 'OLIVE', 6], ['c', 0, 0, 30, 'HEROES', 2], ['r', 0, 8, 17, 15, 0, 'BEACH', 1], ['r', 0, -13.6, 15, 15, 0, 'ROCK', 1], ['r', -19.5, -8, 12, 14, 0, 'ROCK', 1],
      ['p', [[0, 15], [0, 40]], 3.6, 'ROAD', .6], ['p', [[0, .5], [0, -5.2]], 3.6, 'ROAD', .6], ['p', [[-9, 7.5], [-30, 7.5]], 2.8, 'ROAD', .6], ['p', [[9, 7.5], [30, 7.5]], 2.8, 'ROAD', .6], ['c', 14.5, -7, 6, 'GARDEN', 1.2]],
    dress(K) {
      const R = K.R, pick = K.pick;
      // the walls between the towers, the gate open on the road
      for (let i = 0; i < 4; i++) { const a0 = WTOWERS[[0, 1, 3, 2][i]], a1 = WTOWERS[[1, 3, 2, 0][i]], [x0, z0] = polar(30, a0), [x1, z1] = polar(30, a1), n = 14, pts = Array.from({ length: n + 1 }, (_, k) => [x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
        if (Math.abs(z0 - z1) < 1 && z0 > 0) { K.lowWall(pts.filter(([x]) => x <= -4.2), 2.6, { c: WST }); K.lowWall(pts.filter(([x]) => x >= 4.2), 2.6, { c: WST }); } else K.lowWall(pts, 2.6, { c: WST }); }
      // the sand of the drill court trampled (the streets are the land's own beaten road: no laid tiles, Roy 15.11 "squares")
      K.litter(0, 8, 9, 60, ['#c4a670', '#b8985e', '#d8c08a']); K.pebbles(0, 8, 6, 9, 30);
      // braziers down the gate road and round the court, banners on the court's corners, bronze shields
      for (const [x, z] of [[-3.8, 18.5], [3.8, 18.5], [-3.8, 25], [3.8, 25], [-6.8, 1.4], [6.8, 1.4], [-6.8, 15.2], [6.8, 15.2]]) K.brazier(x, z, undefined, '#ff8a4a', 1.2);
      for (const [x, z] of [[-12.4, 0], [12.4, 0], [-12.4, 15], [12.4, 15], [-5, 29], [5, 29]]) K.banner(x, z, WRED, Math.round(x + z));
      K.amphorae(-12.5, -3, 5); K.amphorae(12.5, -3, 4); K.crates(-12.6, 18, 3); K.sacks(12.6, 18, 3); K.offerings(-21.5, -10, 0, .6);
      K.laundry([-17, 18], [-17, 22], 1.9, [WRED, '#2e5a9a', '#e8e0cc', WBRZ]); K.laundry([17, 18], [17, 22], 1.9, ['#e8e0cc', WRED, '#2e5a9a']);
      // olives in the corners and along the walls, cypresses by the gate; olive groves outside (instanced)
      const T0 = [];
      for (const [x, z] of [[-16, -16], [16, -16], [-17, 22], [17, 22], [-24.5, -16], [24.5, 18], [-25, 22], [-8.5, -15.5], [8.5, -15.5]]) T0.push(['olive', x, z, 1 + R() * .2]);
      for (const [x, z] of [[-7.4, 27], [7.4, 27], [-25, -24], [25, -24]]) T0.push(['cypress', x, z, 1.1]);
      for (let i = 0; i < 58; i++) { const a = i / 58 * TAU + R() * .05, r = 34 + R() * 20; if (near(a, PI / 2, .1) && r < 46) continue; T0.push([pick(['olive', 'olive', 'cypress', 'stonepine']), Math.cos(a) * r, Math.sin(a) * r, .95 + R() * .3]); }
      K.trees(T0);
      K.tufts(0, 0, 18, 30, 160, { flowers: .06, not: (x, z) => Math.abs(x) < 15 && z > -1 && z < 17 });
      K.bushes(-26, -2, 2.4, 5); K.bushes(26, 2, 2.4, 5); K.bushes(-11, 25, 2, 4); K.bushes(11, 25, 2, 4);
      K.motes('dust', 0, 8, 12, 50, { y0: .2, y1: 1.6 }); K.motes('ember', 0, 18, 6, 18, { y0: 1, y1: 4 });
    } },
};

// ================================================================== the mage: the Starlit Crossroads of Circe
// Identity: a white-marble crossroads town under a violet night. Hecate's black temple (the way in to the master) stands in
// the middle; the three roads meet on the moon court before it round the triple Hekataion; cubic Cycladic houses in cool
// white, glowing crystal clusters and blue fires along the ways, the observatory tower with its armillary sphere (a ladder
// up to its top), the raised moon terrace with standing stones, Asclepius' white shrine; stars and violet mist overhead.
const MAGE_BOOTHS = booths([['priest', 'sibyl', -8.6, 5, 0, 9], ['weaponsmith', 'telchis', 8.6, 5, 0, 9], ['armourer', 'philyra', -8.6, 13, 0, 9], ['alchemist', 'perimede', 8.6, 13, 0, 9]]);
const MAG_ROADS = [PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3], BLUE = ['#2a6aff', '#7ab8ff', '#e8f4ff'], MDUSK = new THREE.Color('#2c2848');
const crystal = (K, x, z, sc = 1, col = '#8ad8ff') => { const q = K.grp(x, z, K.R() * TAU); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, l = (1 + K.R()) * sc, c = cone(q, .16 * sc, l, i % 2 ? col : '#c8a8ff', Math.cos(a) * .25 * sc, l / 2, Math.sin(a) * .25 * sc, 5, { basic: true }); c.rotation.z = Math.cos(a) * .3; c.rotation.x = -Math.sin(a) * .3; } return q; };
export const MAGE_TOWN = {
  C: { he: 'פרשת הדרכים המכוכבת של קירקה', en: 'The Starlit Crossroads of Circe', pad: 30, clear: 46,
    temple: [0, -11.5, 0, .85], // (master-towns: 6 m north, before the north houses; the moon court and the ways to it open)
    folk: [[3.6, 17, PI, 11], [-13, 2.4, 1.2, 23], [13, 2.4, -1.6, 37]],
    terraces: [{ x: -19.5, z: -8, w: 9, d: 10, h: 1.6, stairs: [{ side: 'e', at: 2, w: 3.4, len: 4.2 }], c: ['#5a5664', '#4a4756', '#6a6474'], top: ['#8f8a96', '#7a7684', '#9a95a2', '#8a8494'] }],
    people: { ...MAGE_BOOTHS.people, iaso: [18.5, 4.4, -PI / 2] },
    dummy: [5.2, 2.4, 0],
    ladders: [{ x: 15, z: -15, r: 2.6, top: 8.3, dir: 0 }],
    build(K) {
      MAGE_BOOTHS.build(K);
      K.basalt(...this.temple);
      // the moon court (the land's own stone, no laid tiles: Roy 15.11 "squares") ringed by a kerb, its Hekataion
      K.wallRing(0, 9, 6.9, .35, '#403c49', 0, TAU, 40, { w: .4, gap: (i) => [9, 10, 22, 23, 35, 36].includes(i % 40) });
      const hk = K.grp(0, 9); cyl(hk, 1.3, .5, '#403c49', 0, .25, 0, 12); cyl(hk, 1, .3, '#2f2d37', 0, .65, 0, 12);
      for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; hk.add(f); tcyl(f, .2, .3, 2.1, '#c8c4d0', 0, 1.85, .25, 7); ball(f, .18, '#d8d4e0', 0, 3.05, .27, 1); }
      for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3 + PI / 3; K.torch(Math.cos(a) * 3, 9 + Math.sin(a) * 3, ['#6a2aff', '#a66bff', '#f0e0ff'], 2.4); }
      // the observatory (its ladder: C.ladders), its armillary sphere turning slowly
      K.tower(15, -15, 2.6, 8, '#5a5664', { trim: '#403c49' }); { const w = K.W(15, -15); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: 2.75 }); }
      const ar = K.grp(13.6, -16.4, 0, { dyn: true, dy: 11.4 }); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.1, .07, 5, 22), new THREE.MeshToonMaterial({ color: '#d9a63a' })); t.rotation.set(i * .9, i * .6, 0); ar.add(t); } ball(ar, .3, '#a8e0ff', 0, 0, 0, 1);
      // the moon terrace: standing stones, crystals
      K.put(PR.makeStandingStones(3), -21, -10, PI / 2, .7, { noCol: true }); crystal(K, -17, -11.5, 1.2); crystal(K, -21.5, -5, 1);
      // Asclepius' white shrine (Iaso's), its snake fountain; a scroll seller's shelf; the cauldron
      K.put(PR.makeShrine(5), 22, 4.4, -PI / 2, 1.2, { noCol: true }); { const w = K.W(22.6, 4.4); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: 2.6 }); } K.put(PR.makeFountain(3), 17.5, 11, 0, .6, { noCol: true });
      const ca = K.grp(-4.6, 2.2); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; box(ca, .06, .9, .06, '#3a3640', Math.cos(a) * .55, .45, Math.sin(a) * .55); } const bowl = ball(ca, .7, '#b0702f', 0, .9, 0, 1); bowl.scale.y = .6; cyl(ca, .62, .05, '#2a1840', 0, 1.2, 0, 14);
      for (let i = 0; i < 2; i++) K.critter(makeDog, -2.6 + i * 5.2, 15.6, PI + (i ? -.4 : .4), { tint: [['#c8955a', '#1e1a22'], ['#5a3e26', '#141018'], ['#efe6d6', '#2a2430']] });
      // white cubic houses along the roads and round the court
      for (const [x, z, ry, v] of [[-14, 17, PI / 2, 0], [14, 19, -PI / 2, 1], [-7, 24, PI / 2, 2], [7.4, 25, -PI / 2, 3], [-20, 10, PI / 2, 1], [-23, 0, PI / 2, 0], [-12, -18, PI / 4, 2], [-4, -21, 0, 3], [6, -22, 0, 0], [23, -6, -PI / 2, 1], [21, 17, -PI / 2, 2]]) { K.put(PR.makeCycladicHouse(v, 40 + v + x), x, z, ry, 1, { noCol: true }); const w = K.W(x, z); K.cols.push({ type: 'box', x: w.x, z: w.z, hw: 2.6, hd: 2.4, rot: -(ry + PI / 4) }); }
    },
    view: { x: 0, z: 3, k: 1.55 }, close: { x: 0, z: 9, k: .62 } },
  D: { wallR: 28, surround: false, vary: ['SCRUB', 'DARK', 'PINE'],
    mood: { sun: .6, hemi: .76, sky: '#6a60b0', sunC: '#c8c0ff', skyK: .5, fog: '#221e3a', fogK: .6, night: .45 },
    grade: { sat: -.02, con: .1, expo: -.06 },
    shade: (c) => { c.getHSL(HSL); const leaf = HSL.h > .14 && HSL.h < .5 && HSL.s > .12; c.setHSL(leaf ? HSL.h + .03 : HSL.h, HSL.s * (leaf ? .7 : .85), HSL.l * (leaf ? .58 : .8)); c.lerp(MDUSK, .1); },
    ground: [['c', 0, 0, 62, 'DARK', 6], ['c', 0, 0, 28, 'SCRUB', 2], ['c', 0, 9, 7.2, 'ROCK', .3], ...MAG_ROADS.map((a) => ['p', [[Math.cos(a) * 6.5, 9 + Math.sin(a) * 6.5], [Math.cos(a) * 36, 9 + Math.sin(a) * 36]], 3.4, 'ROCK', .3]),
      ['c', 0, -11.5, 9, 'ROCK', 1], ['p', [[0, 2.1], [0, -7]], 3.4, 'ROCK', .3], ['c', 15, -15, 5, 'ROCK', 1], ['c', -19.5, -8, 8, 'ROCK', 1], ['c', 20, 6, 6, 'GARDEN', 1.2]],
    dress(K) {
      const R = K.R, pick = K.pick;
      // the low marble wall round the town, open where the three roads leave it; blue fire braziers on the gates
      { const pts = Array.from({ length: 73 }, (_, i) => polar(28, i / 72 * TAU)).map(([x, z]) => [x, z + 2]).filter(([x, z]) => !MAG_ROADS.some((a) => near(Math.atan2(z - 9, x), a, .14))); K.lowWall(pts, .8, { c: ['#cfc8d8', '#bdb6c8', '#d8d2e0'], gaps: pts.map((p, i) => i).filter((i) => i < pts.length - 1 && Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) > 3) }); }
      for (const a of MAG_ROADS) for (const s0 of [-1, 1]) { const b = a + s0 * .2, x = Math.cos(b) * 26, z = 9 + Math.sin(b) * 26; K.brazier(x, z, BLUE, '#6aa8ff', 1.3); }
      // crystals along the ways, blue fires on the tallest
      for (const [x, z, sc] of [[-11, 9, 1], [11, 9, 1.1], [-8, -12, .9], [8, -9, 1], [-17, 15, .9], [16, -2, .8], [-3, 21, .8], [24, 12, .9]]) { crystal(K, x, z, sc, pick(['#8ad8ff', '#b88aff'])); }
      for (const [x, z] of [[-11, 9], [11, 9], [8, -9]]) K.fire(K.grp(x, z, 0, { dyn: true }), 0, 2.2, 0, .9, BLUE, '#7ab8ff', { smoke: false });
      K.put(PR.makeOwlIdol(), -8, -12.5, PI / 4, 1, { noCol: true }); /* (master-towns: it and the crystal by it 2 m west, off the temple's new west wall) */ K.put(PR.makeWell(), -16, 3, .5, 1, { noCol: true });
      { const sv = K.grp(-12.6, 13, PI / 2); box(sv, 3, 2.4, .6, '#5e3d22', 0, 1.2, 0); for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) cyl(sv, .08, .5, k % 2 ? '#e7ddc4' : '#d8c8a0', -1.2 + k * .4, .5 + r * .55, .12, 6).rotation.z = PI / 2; }
      K.offerings(0, 10.6, 0, .9); K.amphorae(-12, 1, 4); K.crates(12.4, 1, 3); K.sacks(12.6, 16.6, 3);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, q = K.grp(Math.cos(a) * 1.9, 9 + Math.sin(a) * 1.9, -a); tcyl(q, .05, .05, .2, '#efe8d6', 0, .1, 0, 5); }
      // dark cypresses round the town and in it (instanced, cooled)
      const T0 = [];
      for (let i = 0; i < 62; i++) { const a = i / 62 * TAU + R() * .05, r = 31 + R() * 22; if (MAG_ROADS.some((b) => near(a, b, .1)) && r < 44) continue; T0.push([pick(['cypress', 'cypress', 'pine', 'cypresses', 'olive']), Math.cos(a) * r, 2 + Math.sin(a) * r, .95 + R() * .35]); }
      for (const [x, z] of [[-24, 6], [24, -12], [-8, -26], [10, -27], [-26, -14], [26, 22], [-18, 22]]) T0.push(['cypress', x, z, 1.1]);
      K.trees(T0, { tint: '#9aa0c8' });
      K.tufts(0, 0, 10, 28, 200, { flowers: .1, fc: ['#c8a0e8', '#f2efe6', '#7ab0e8'], not: (x, z) => Math.hypot(x, z - 9) < 7 });
      K.bushes(-22, -16, 2.4, 5, ['#3e5a4a', '#4a6a56']); K.bushes(22, 24, 2.4, 4, ['#3e5a4a', '#4a6a56']);
      // the air: stars wheeling high over the town, fireflies, violet mist on the court
      K.motes('fly', 0, 4, 40, 140, { y0: 10, y1: 26, color: '#f4f0ff', size: .16 }); K.motes('fly', 0, 6, 18, 40, { y0: .6, y1: 5, color: '#b8a0ff' }); K.motes('mist', 0, 9, 7, 20, { y0: .2, y1: 1.5, color: '#a66bff', op: .16 });
    } },
};
void makeChicken; void makeGoat;
