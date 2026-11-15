// BETA ONLINE: the four job masters' villages (Roy 06.11: "every NPC who is a MASTER of a job (4 in all): it is a bit harsh that you just stuck
// them in the middle of nowhere. Make a real small village in a style of its own round each of them, with them in the middle
// of it, each in a different way: the archer by the targets, the warrior in a kind of arena, and so on; and real temples of
// their own, because they are MASTERS. Send me mockups and I will choose.")
// Phase 1: two or three concepts per master, built for real in the engine on the master's own hall site (round 5: one village
// each, Roy's pick; live since 07.11, see "live" below).
//   what it does  the chosen hall's own build (jobplaces.js buildHall) is swapped for the concept's, the land under it is made
//                 flat a little wider (before the land streams), the hall's people stand where the concept puts them, and the
//                 master is posed the concept's way (on a throne, at the shooting line, on a ledge, kneeling at an altar...)
//   second pass   (Roy 06.11: "invest more in the graphics / detail / texture of all the areas around") the ground painted as
//                 the land's biomes (jobbiome.js mv) with laid flags, lanes, tufts, flowers, litter, puddles; the plain parts in
//                 the kit's textures (props.js texturize) and baked; dressing (props.js DRESS, yards with animals, offerings,
//                 laundry, ring walls / fences); fires glow and smoke; motes (dust, leaves, fireflies, embers, mist); a grade
//                 per place; statues baked with the static parts, critters batched (rigbatch) so the draw calls stay down
//   round 3       (Roy 06.11, round 2 review: "the wizard inside the building, and a random NPC in his village points you there")
//                 mage A and B: the master keeps Hecate's basalt temple, inside (the game's temple interior, interiors.js keeper);
//                 its door is the quests' "where is she", and three villagers send V there (masterInside below)
//   round 4       (Roy 06.11: "every master needs an area of their own inside their village that looks like where they are
//                 now; the battle arena should be a map of its own") no master stands in the village: each keeps a map of their
//                 own (masterarea.js), entered by C.gate (or the mage's temple door); villagers point there (masterGuide)
//   round 5       (Roy 06.11, his picks: warrior B, archer C, rogue B ("improved"), mage A ("the whole area a bit darker, the
//                 temple kept as it stands, and darker inside")) the picks are the villages (PICKS; the other mockups removed);
//                 ?mastervil=<job> builds one, ?mastervil=all all four; rogue B made a thieves' quarter (rogueQuarter), mage A
//                 darker (DRESSUP shade and mood, a darker temple inside: interiors.js marble / dim / sky / shaft)
//   live          (Roy 07.11, branch integ2: everything approved) main.js builds all four in every online game (never in the
//                 campaign), on the halls' own sites (jobplaces.js HALLS, after siteSpot); ?mastervil=<job> builds only that one,
//                 ?mastervil=0 none (the old halls, for comparing). The job-4 duel is fought in the master's own map (duelArena:
//                 g.masterBossArena, jobs/masterboss.js). Colliders are only the props' own (and the mage temples' and the gates')
// g.masterVil.view(job, close) gives the screenshot harness a camera focus for the concept's overview / close shot.
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import * as PR from '../props.js';
import { animateRig, box, cyl, tcyl, ball, cone } from '../models.js';
import { OPT167 } from '../opt167.js';
import { ANIMVIS, visNeed } from '../animvis.js'; // logic167: the same test as the monsters' animation (anim168)
import { viewSees } from '../viewcull.js';
import { animateCritter, makeDog, makeGoat, makeSheep, makeChicken } from '../bestiary.js';
import { makeGuard, makeVillager, makeAthena, makeArtemis, makeHecate } from '../cast.js';
import { PEOPLE, makeDummy, recolor } from './jobcast.js';
import { batchRig, releaseRig } from '../rigbatch.js';
import { freeUnused } from '../gpufree.js';
import { jobBiomeHook } from './jobbiome.js';
import { t, NAMES } from '../i18n.js';
import { L } from '../text.js';
import { installMasterAreas, talkHere, masterArena } from './masterarea.js';
import { dummyOf } from './jobplaces.js';
import { houseExterior } from './masterhouse.js';
import { OPT166 } from '../render.js';
import { addTerraceDecks, buildTerrace, onLevels } from './villagelevels.js'; // village175 (Roy 14.11): terraces and stairs in the villages

const TAU = Math.PI * 2, PI = Math.PI, VIEW = PI / 4; // the game camera's yaw: a concept is laid out in screen terms (+x right, +z toward the camera)
const HALL_OF = { warrior: 'marathon', archer: 'grove', rogue: 'den', mage: 'hecate' };
const MASTER = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus', mage: 'circe' };

// ------------------------------------------------------------------------------------------- the build kit
// Roy 06.11, second pass ("invest more in the graphics / detail / texture of all the areas around"): the ground is painted
// as the land's own biomes (jobbiome.js mv: courts, lanes, yards blend into the grass round them) and dressed with laid
// stones, tufts, flowers, litter and puddles; the plain parts are dressed in the kit's textures (props.js texturize: stone
// courses, fluting, roof tiles, wood grain, colour noise per block) and baked; braziers glow and smoke; small motes float
// (dust, leaves, fireflies, embers); each place gets a touch of its own grade (post sat / contrast / exposure).
const MAT = new Map(); // statues: one material per colour, so a statue's parts merge (rigbatch) like a cast rig's
const sharedMat = (src, to, k) => { const c = src.color ? src.color.clone().lerp(to, k) : to.clone(), key = src.type + c.getHexString(); let m = MAT.get(key); if (!m) { m = src.clone(); if (m.color) m.color.copy(c); if (m.emissive) m.emissive.set(0); MAT.set(key, m); } return m; };
// Perf (village_perf.mjs, docs/village-perf.md): small props below LEAN m (bounding radius) cast no shadow in any village; beyond FAR m from the hall the
// glows, motes, banners and people are idle; people animate at 30 / 15 / 8 Hz by the ring they stand in (RIG_RING) and not at all beyond 46 m (animateRig is the dearest thing a village does each frame: 3-5 ms of CPU for its 14 people)
const LEAN = .25, FAR = 62, RIG_RING = [[16, 2], [30, 4], [46, 8]]; // (people: within 16 m every 2nd frame, 30 m every 4th, 46 m every 8th, beyond not at all)
let GLOW = null; // a soft round glow for the fires (one texture for all)
const glowTex = () => GLOW || (GLOW = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(.35, 'rgba(255,150,60,.55)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; })());
// the colours of the parts built here, and the kit texture each wears (props.js CTS kinds)
export const PAL = { stone: '#d6cdb8', stone2: '#c4bba6', marble: '#e6dfcf', rub: '#9d9686', rub2: '#8a8478', rub3: '#a59a82', bas: '#2f2d37', bas2: '#403c49', bas3: '#23212a', grey: '#5a5664', grey2: '#7f796c',
  wood: '#5e3d22', wood2: '#6a4a2a', wood3: '#7a5230', wood4: '#8a6a42', wood5: '#4a3220', thatch: '#c9ab6e', plaster: '#e8dcc4', pave: '#b8ad96', pave2: '#a89e88', pave3: '#c8bea8', paveD: '#8f8a96', paveD2: '#7a7684' };
const TEX = { [PAL.stone]: ['iso', 1, 'flute'], [PAL.stone2]: ['ash', 1, 'flute'], [PAL.marble]: ['marb', 1, 'flute'], [PAL.rub]: 'rub', [PAL.rub2]: 'rub', [PAL.rub3]: 'rub', [PAL.bas]: ['iso', 1.1], [PAL.bas2]: ['iso', 1.1, 'flute'], [PAL.bas3]: ['ash', 1.1],
  [PAL.grey]: 'rub', [PAL.grey2]: 'rub', [PAL.wood]: 'grain', [PAL.wood2]: 'grain', [PAL.wood3]: 'plank', [PAL.wood4]: 'plank', [PAL.wood5]: 'grain', [PAL.thatch]: 'thatch', [PAL.plaster]: 'plas', [PAL.pave]: 'cob', [PAL.pave2]: 'cob', [PAL.pave3]: 'cob', [PAL.paveD]: 'cob', [PAL.paveD2]: 'cob' };
export function kit(g, h) {
  const root = new THREE.Group(), stat = new THREE.Group(), lay = new THREE.Group(); root.name = 'mastervil_' + h.id;
  root.add(lay); lay.add(stat); lay.position.set(h.x, 0, h.z); lay.rotation.y = VIEW;
  const R = PR.rng(h.id.length * 11 + 5), live = [], rigs = [], fires = [], lamps = [], cols = [], motes = [];
  const c = Math.cos(VIEW), s = Math.sin(VIEW);
  const W = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c }); // the layout's x/z to the world's
  const gy = (lx, lz) => { const w = W(lx, lz); return g.world.ground(w.x, w.z); };
  const pick = (a) => a[Math.floor(R() * a.length) % a.length];
  const K = {
    R, W, gy, root, lay, stat, rigs, lamps, cols, pick,
    put(p, lx, lz, ry = 0, sc = 1, o = {}) {
      if (!p) return null; const r = p.root || p; r.position.set(lx, (o.y ?? gy(lx, lz)) + (o.dy || 0), lz); r.rotation.y = ry; r.scale.multiplyScalar(sc);
      ((p.update || o.dyn) ? lay : stat).add(r); r.updateMatrix();
      if (p.colliders && !o.noCol) { const w = W(lx, lz); cols.push(...PR.collidersToWorld(p, { position: w, rotation: { y: ry + VIEW }, scale: r.scale })); } // (in world terms: the layout turned by VIEW)
      if (p.update) live.push(p); return r;
    },
    grp(lx, lz, ry = 0, o = {}) { const q = new THREE.Group(); q.position.set(lx, (o.y ?? gy(lx, lz)) + (o.dy || 0), lz); q.rotation.y = ry; (o.dyn ? lay : stat).add(q); return q; },
    // a flame (three cones, flickering) with a warm glow and its lamp; smoke: it smokes now and then
    fire(parent, x, y, z, sc = 1, C = ['#ff6a1a', '#ffb02e', '#fff2a8'], lamp = '#ff9a4a', o = {}) {
      const f = new THREE.Group(); f.position.set(x, y, z); parent.add(f);
      const a = cone(f, .16 * sc, .5 * sc, C[0], 0, .25 * sc, 0, 6, { basic: true, noShadow: true }), b = cone(f, .1 * sc, .36 * sc, C[1], .02 * sc, .2 * sc, 0, 5, { basic: true, noShadow: true }), d = b;
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: lamp, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 })); gl.scale.setScalar(1.6 * sc); gl.position.y = .25 * sc; f.add(gl);
      fires.push({ f, a, b, c: d, gl, ph: R() * 9, lamp, smoke: o.smoke !== false, ember: !!o.ember }); return f;
    },
    // braziers / torches: the stand is static (baked), only the flame moves
    brazier(lx, lz, C, lamp, hgt = 1.1) { const q = K.grp(lx, lz); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = tcyl(q, .03, .03, hgt + .1, '#3a3640', Math.cos(a) * .18, hgt / 2, Math.sin(a) * .18, 4); l.rotation.z = Math.cos(a) * .18; l.rotation.x = -Math.sin(a) * .18; } tcyl(q, .34, .22, .2, '#6a4a2a', 0, hgt, 0, 9); cyl(q, .3, .05, '#2a1e18', 0, hgt + .1, 0, 9); const fq = K.grp(lx, lz, 0, { dyn: true }); K.fire(fq, 0, hgt + .1, 0, 1.3, C, lamp, { ember: true }); return q; },
    torch(lx, lz, C, hgt = 2.2) { const q = K.grp(lx, lz); tcyl(q, .05, .06, hgt, '#4a3220', 0, hgt / 2, 0, 5); tcyl(q, .09, .06, .2, '#3a3640', 0, hgt - .05, 0, 6); const fq = K.grp(lx, lz, 0, { dyn: true }); K.fire(fq, 0, hgt, 0, 1, C, C && C[1] || '#ffb02e', { smoke: false }); return q; },
    // ground: a disc / slab laid on the ground (kept for raised floors: arena boards, stages)
    disc(lx, lz, r, color, o = {}) { const q = K.grp(lx, lz, 0, { y: o.y }); cyl(q, r, .08, color, 0, .04 + (o.lift || 0), 0, o.seg || 28); if (o.rim) cyl(q, r + .35, .05, o.rim, 0, .03 + (o.lift || 0), 0, o.seg || 28); return q; },
    slab(lx, lz, w, d, color, ry = 0, o = {}) { const q = K.grp(lx, lz, ry, { y: o.y }); box(q, w, o.h || .08, d, color, 0, (o.h || .08) / 2 + (o.lift || 0), 0); return q; },
    // laid flagstones over a rectangle: each its own size, shade and tilt, a few missing (the biome shows), moss in the joints
    flags(lx, lz, w, d, ry = 0, o = {}) {
      const cs = o.c || [PAL.pave, PAL.pave2, PAL.pave3], sz = o.s || 1.1, cr = Math.cos(ry), sr = Math.sin(ry), miss = o.miss ?? .07, moss = o.moss ?? .1;
      for (let i = 0; i < Math.round(w / sz); i++) for (let k = 0; k < Math.round(d / sz); k++) {
        if (R() < miss) continue; const u = -w / 2 + (i + .5) * sz + (k % 2 ? sz * .3 : 0), v = -d / 2 + (k + .5) * sz; if (u > w / 2) continue;
        const x = lx + u * cr + v * sr, z = lz - u * sr + v * cr, q = K.grp(x, z, ry + (R() - .5) * .08), a = sz * (.82 + R() * .12), b = sz * (.8 + R() * .14);
        if (R() < .12) { box(q, a / 2 - .04, .07, b, pick(cs), -a / 4, .035, 0); box(q, a / 2 - .04, .06, b, pick(cs), a / 4 + .02, .03, 0); } else box(q, a, .06 + R() * .03, b, pick(cs), 0, .035, 0);
        if (R() < moss) box(q, .25 + R() * .3, .07, .08, R() < .5 ? '#6f8a4a' : '#5e7a40', (R() - .5) * a, .04, b / 2);
      }
    },
    // flagstones in rings round a centre (a court, the orchestra of an arena)
    flagRing(lx, lz, r0, r1, o = {}) {
      const cs = o.c || [PAL.pave, PAL.pave2, PAL.pave3], sz = o.s || 1.1;
      for (let r = r0 + sz / 2; r < r1; r += sz) { const n = Math.max(6, Math.round(TAU * r / sz)); for (let i = 0; i < n; i++) { if (R() < (o.miss ?? .06)) continue; const a = (i + (r * 7 % 1)) / n * TAU, x = lx + Math.cos(a) * r, z = lz + Math.sin(a) * r, q = K.grp(x, z, -a); box(q, sz * .86, .06 + R() * .03, TAU * r / n * .88, pick(cs), 0, .035, 0); } }
    },
    // stepping stones along a lane (layout points), pebbles at its sides
    stones(pts, w = 2, o = {}) {
      const cs = o.c || [PAL.pave2, PAL.rub3, PAL.pave];
      for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L0 = Math.hypot(bx - ax, bz - az), n = Math.round(L0 / (o.step || 1.3)), ry = Math.atan2(bx - ax, bz - az);
        for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, off = (R() - .5) * w * .5, q = K.grp(x + Math.cos(ry) * off, z - Math.sin(ry) * off, ry + R()); box(q, .55 + R() * .5, .07, .45 + R() * .4, pick(cs), 0, .03, 0); if (R() < .5) { const p2 = K.grp(x + Math.cos(ry) * w * (R() < .5 ? -.6 : .6), z - Math.sin(ry) * w * .6); ball(p2, .12 + R() * .1, pick([PAL.rub, PAL.rub2, '#b0a690']), 0, .04, 0, 0).scale.y = .5; } } }
    },
    // grass tufts (three blades), flowers and leaf litter scattered in a ring (r0..r1) round a point
    tufts(lx, lz, r0, r1, n, o = {}) { const cs = o.c || ['#5f8a3e', '#6f9a46', '#4f7a36', '#86a650']; for (let i = 0; i < n; i++) { const a = R() * TAU, r = r0 + Math.sqrt(R()) * (r1 - r0), x = lx + Math.cos(a) * r, z = lz + Math.sin(a) * r; if (o.not && o.not(x, z)) continue; const q = K.grp(x, z, R() * TAU), co = pick(cs), sc = (o.s || 1.35) * (.7 + R() * .6); for (let k = 0; k < 3; k++) { const b = cone(q, .05 * sc, .42 * sc, co, (k - 1) * .06 * sc, .2 * sc, 0, 3, { noShadow: true }); b.rotation.z = (k - 1) * .45; } if (o.flowers && R() < o.flowers) ball(q, .06, pick(o.fc || ['#e04848', '#f2e6c4', '#e8a33a', '#c25ad8', '#7ab0e8']), 0, .32 * sc, 0, 0, { noShadow: true }); if (K.off?.(x, z)) q.removeFromParent(); } }, // (village175: none on a terrace; made all the same, the dice kept)
    flowers(lx, lz, r, n, fc) { const q = K.grp(lx, lz); for (let i = 0; i < Math.ceil(n / 6); i++) PR.DRESS.flowers(q, (R() - .5) * r * 2, (R() - .5) * r * 2, 6, R, fc); },
    litter(lx, lz, r, n, cs = ['#8a6a30', '#a8782e', '#6a5a2a', '#b08a3a']) { for (let i = 0; i < n; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * r, q = K.grp(lx + Math.cos(a) * rr, lz + Math.sin(a) * rr, R() * TAU); box(q, .16 + R() * .1, .02, .1, pick(cs), 0, .02, 0, { noShadow: true }); } },
    pebbles(lx, lz, r0, r1, n, cs = [PAL.rub, PAL.rub2, '#b0a690', PAL.rub3]) { for (let i = 0; i < n; i++) { const a = R() * TAU, r = r0 + R() * (r1 - r0), q = K.grp(lx + Math.cos(a) * r, lz + Math.sin(a) * r); ball(q, .1 + R() * .22, pick(cs), 0, .03, 0, 0).scale.set(1, .5 + R() * .3, 1.2); } },
    puddle(lx, lz, rx, rz, ry = 0) { const q = K.grp(lx, lz, ry); cyl(q, 1, .02, '#5a6a5a', 0, .015, 0, 12).scale.set(rx + .15, 1, rz + .15); cyl(q, 1, .025, '#7f97a8', 0, .025, 0, 12).scale.set(rx, 1, rz); box(q, rx * .5, .03, .06, '#c8dce8', -rx * .2, .03, -rz * .3, { noShadow: true }); },
    // a low dry-stone wall along layout points (gap: segments left open), its blocks each their own size and shade
    lowWall(pts, hgt = .9, o = {}) {
      for (let i = 0; i < pts.length - 1; i++) { if (o.gaps && o.gaps.includes(i)) continue; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L0 = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), n = Math.max(1, Math.round(L0 / .8));
        for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, q = K.grp(x, z, ry + (R() - .5) * .1), hh = hgt * (.75 + R() * .35); box(q, .62, hh * .55, L0 / n + .06, pick(o.c || [PAL.rub, PAL.rub2, PAL.rub3]), 0, hh * .27, 0); box(q, .5, hh * .5, L0 / n * (.6 + R() * .4), pick(o.c || [PAL.rub, PAL.rub2, PAL.rub3]), (R() - .5) * .08, hh * .75, (R() - .5) * .2); if (R() < .18) box(q, .66, .06, .3 + R() * .4, '#6f8a4a', 0, hh + .02, (R() - .5) * .3); if (K.off?.(x, z)) q.removeFromParent(); else K.segCol(ax + (bx - ax) * (k / n), az + (bz - az) * (k / n), ax + (bx - ax) * ((k + 1) / n), az + (bz - az) * ((k + 1) / n), .31, .03); } } // (none under the master's house, Roy 11.11)
    },
    fenceLine(pts, o = {}) { for (let i = 0; i < pts.length - 1; i++) { if (o.gaps && o.gaps.includes(i)) continue; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L0 = Math.hypot(bx - ax, bz - az); if (K.off && (K.off(ax, az) || K.off(bx, bz) || K.off((ax + bx) / 2, (az + bz) / 2))) continue; /* (Roy 11.11: open where the master's house stands) */ K.put(PR.makeFence(L0, i + 1), (ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az) + PI / 2, 1, { noCol: true }); K.segCol(ax, az, bx, bz, .12, .08); } },
    // a wall or fence segment's collider: a thin box from (ax, az) to (bx, bz) in the layout's terms
    segCol(ax, az, bx, bz, hd, pad = 0) {
      const a = W(ax, az), b = W(bx, bz), len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < .05) return;
      cols.push({ type: 'box', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hw: len / 2 + pad, hd, rot: Math.atan2(b.z - a.z, b.x - a.x), fence: true });
    },
    treeRow(a, b, n, kind = 'cypress', sc = 1) { for (let i = 0; i < n; i++) { const t = n === 1 ? .5 : i / (n - 1); K.tree(a[0] + (b[0] - a[0]) * t + (R() - .5) * .6, a[1] + (b[1] - a[1]) * t + (R() - .5) * .6, sc * (.85 + R() * .3), kind); } },
    bushes(lx, lz, r, n, cs) { const q = K.grp(lx, lz); for (let i = 0; i < n; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * r; PR.DRESS.bush(q, Math.cos(a) * rr, 0, Math.sin(a) * rr, .6 + R() * .5, R, cs); } if (K.off?.(lx, lz)) q.removeFromParent(); }, // (Roy 11.11: none under the master's house)
    // the clutter of a place: amphorae, crates, barrels, sacks, bales, a rope coil
    amphorae(lx, lz, n, ry = 0, color) { const q = K.grp(lx, lz, ry); for (let i = 0; i < n; i++) { const a = PR.DRESS.amphora(q, (i % 3) * .5 - .5 + (R() - .5) * .1, 0, Math.floor(i / 3) * .5 + (R() - .5) * .1, .8 + R() * .3, color || pick(['#b8653a', '#a8552e', '#c47a48']), R() * TAU); if (R() < .15) { a.rotation.z = 1.4; a.position.y = .22; } } return q; },
    crates(lx, lz, n, ry = 0) { const q = K.grp(lx, lz, ry); for (let i = 0; i < n; i++) { const s0 = .5 + R() * .25; PR.DRESS.crate(q, (i % 3) * .75 - .75, i >= 3 ? .62 : 0, (i >= 3 ? 0 : (R() - .5) * .3), s0, (R() - .5) * .4); } return q; },
    barrels(lx, lz, n) { const q = K.grp(lx, lz); for (let i = 0; i < n; i++) PR.DRESS.barrel(q, (i % 2) * .72 - .36, 0, Math.floor(i / 2) * .72, .85); return q; },
    sacks(lx, lz, n, ry = 0) { const q = K.grp(lx, lz, ry); for (let i = 0; i < n; i++) { const b = ball(q, .3, pick(['#c8b48a', '#b8a47a', '#d8c49a']), (i % 3) * .5 - .5, .25 + (i >= 3 ? .45 : 0), (R() - .5) * .3, 1); b.scale.set(1, .85, .8); } return q; },
    bales(lx, lz, n, ry = 0) { const q = K.grp(lx, lz, ry); for (let i = 0; i < n; i++) PR.DRESS.bale(q, (i % 3) * 1.15 - 1.15, (i >= 3 ? .5 : 0), (R() - .5) * .2, 1.1, (R() - .5) * .2); return q; },
    // laundry on a line between two posts (cloths, a tunic, a cloak)
    laundry(a, b, hgt = 2.1, cs = ['#e8e0cc', '#c94a3a', '#3a6ab0', '#e5b43a', '#efe8d6']) { const [ax, az] = a, [bx, bz] = b, L0 = Math.hypot(bx - ax, bz - az), q = K.grp((ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az)); for (const sz of [-L0 / 2, L0 / 2]) cyl(q, .06, hgt + .1, PAL.wood, 0, hgt / 2, sz, 5); box(q, .02, .02, L0, '#c9ab6e', 0, hgt, 0); for (let i = 0; i < Math.floor(L0 / .7); i++) { const w = .4 + R() * .3; box(q, .03, .5 + R() * .4, w, pick(cs), 0, hgt - .32, -L0 / 2 + .5 + i * .7); } return q; },
    // offerings at an altar or a statue's foot: bowls of fruit, a wreath, little jars, a lamp
    offerings(lx, lz, ry = 0, r = .8) { const q = K.grp(lx, lz, ry); for (let i = 0; i < 6; i++) { const a = (i / 6 - .5) * 2.2, x = Math.sin(a) * r, z = Math.cos(a) * r * .5; if (i % 3 === 0) { tcyl(q, .16, .1, .08, '#b0702f', x, .04, z, 8); for (let k = 0; k < 3; k++) ball(q, .05, pick(['#c94a3a', '#e5b43a', '#7a3a6a', '#8ab04a']), x + (k - 1) * .06, .1, z, 0); } else if (i % 3 === 1) PR.DRESS.pot(q, x, 0, z, .6, pick(['#c25ad8', '#e04848', '#f2e6c4'])); else { const w = new THREE.Mesh(new THREE.TorusGeometry(.13, .035, 4, 10), new THREE.MeshToonMaterial({ color: '#5e8a46' })); w.rotation.x = PI / 2; w.position.set(x, .04, z); q.add(w); } } return q; },
    banner(lx, lz, color, seed = 1, sc = 1) { return K.put(PR.makeBanner(color, seed), lx, lz, 0, sc); },
    wallRing(lx, lz, r, hgt, color, a0 = 0, a1 = TAU, n = 28, o = {}) { const q = K.grp(lx, lz, 0, { y: o.y }); const da = (a1 - a0) / n, len = 2 * r * Math.sin(da / 2) + .1; for (let i = 0; i < n; i++) { if (o.gap && o.gap(i)) continue; const a = a0 + (i + .5) * da, b = box(q, len, hgt, o.w || .5, i % 3 ? color : (o.alt || color), Math.cos(a) * r, hgt / 2, Math.sin(a) * r); b.rotation.y = -a + PI / 2; if (o.cap) { const cp = box(q, len + .04, .14, (o.w || .5) + .12, o.cap, Math.cos(a) * r, hgt + .07, Math.sin(a) * r); cp.rotation.y = -a + PI / 2; } } return q; },
    // a person of the cast, posed (st: animateRig's state: sit, kneel, block, talk...) and kept alive (breathing) every frame
    fig(make, lx, lz, ry = 0, st = {}, o = {}) {
      let r; try { r = typeof make === 'string' ? PEOPLE[make].make() : make(); } catch (e) { console.warn('mastervil fig', e); return null; }
      if (o.tint) recolor(r, o.tint);
      const q = K.grp(lx, lz, ry, { dyn: true, y: o.y, dy: o.dy }); q.add(r.root); r.root.scale.multiplyScalar(o.s || 1);
      r.root.userData.rbCull = r.root.userData.rbCull || 4.5; rigs.push({ r, st: { moving: false, ...st }, pose: o.pose, acc: 0, i: rigs.length }); return r;
    },
    critter(make, lx, lz, ry = 0, o = {}) { const r = make(); if (o.tint) recolor(r, o.tint); try { batchRig(r); } catch { /* */ } const q = K.grp(lx, lz, ry, { dyn: true, dy: o.dy }); q.add(r.root); r.root.scale.multiplyScalar(o.s || 1); r.root.userData.rbCull = r.root.userData.rbCull || 3; rigs.push({ r, critter: true, acc: 0, i: rigs.length }); return r; },
    // a god's statue: a cast figure turned to painted marble (or bronze) on a moulded pedestal; materials shared per colour
    statue(make, lx, lz, ry = 0, o = {}) {
      const ph = o.ped ?? 1.3, M = o.ped0 || PAL.stone, k0 = (o.s || 1.6) / 1.6, base = K.grp(lx, lz, ry, { y: o.y });
      box(base, 1.8 * k0, .25, 1.8 * k0, PAL.stone2, 0, .12, 0); box(base, 1.5 * k0, ph - .4, 1.5 * k0, M, 0, .25 + (ph - .4) / 2, 0); box(base, 1.75 * k0, .18, 1.75 * k0, PAL.stone2, 0, ph - .06, 0); box(base, .9 * k0, .22, .05, '#3a3020', 0, ph * .55, .76 * k0);
      const q = K.grp(lx, lz, ry, { y: o.y });
      let r; try { r = make(); } catch (e) { console.warn('mastervil statue', e); return q; }
      const to = new THREE.Color(o.stone || '#ece6d8'), k = o.k ?? .78;
      r.root.traverse((m) => { if (!(m.isMesh || m.isSprite) || !m.material) return; if (m.material.transparent && m.material.opacity < .9) { m.visible = false; return; } m.material = Array.isArray(m.material) ? m.material.map((x) => sharedMat(x, to, k)) : sharedMat(m.material, to, k); });
      r.root.position.y = ph + .09; r.root.scale.multiplyScalar(o.s || 1.6); q.add(r.root); r.root.traverse((m) => { if (m.userData) m.userData.dynamic = false; });
      return q;
    },
    // a throne: a stone seat with a high back, arms and a footstool (seat top at .48 above its base)
    throne(lx, lz, ry, color = PAL.stone, trim = '#b07a3a', o = {}) {
      const q = K.grp(lx, lz, ry, { y: o.y });
      box(q, 1.1, .44, .9, color, 0, .22, 0); box(q, 1.2, .06, 1, trim, 0, .47, 0); box(q, 1.1, 1.7, .18, color, 0, 1.3, -.42); box(q, 1.24, .12, .26, trim, 0, 2.18, -.42);
      for (const sx of [-.55, .55]) { box(q, .14, .4, .8, color, sx, .7, 0); ball(q, .1, trim, sx, .92, .34, 0); }
      box(q, 1.6, .08, 1.5, '#9a3a2c', 0, .02, .15); box(q, .7, .14, .4, color, 0, .07, .7); return q;
    },
    rack(lx, lz, ry = 0) {
      const q = K.grp(lx, lz, ry); box(q, 2.4, .1, .1, PAL.wood, 0, 1.2, 0); box(q, 2.4, .1, .1, PAL.wood, 0, .4, 0); for (const sx of [-1.15, 1.15]) box(q, .1, 1.5, .1, PAL.wood, sx, .75, 0);
      for (let i = 0; i < 6; i++) { const sp = new THREE.Group(); sp.position.set(-1 + i * .4, 0, 0); sp.rotation.x = -.12; q.add(sp); tcyl(sp, .028, .032, 2.4, PAL.wood2, 0, 1.1, 0, 5); cone(sp, .06, .26, i % 2 ? '#b07a3a' : '#c8ccd4', 0, 2.4, 0, 4); }
      for (const sx of [-.7, .7]) { const sh = new THREE.Group(); sh.position.set(sx, .75, .14); q.add(sh); const d = cyl(sh, .45, .07, '#9e1b1b', 0, 0, 0, 12); d.rotation.x = PI / 2; const e = cyl(sh, .47, .05, '#b07a3a', 0, 0, -.01, 12); e.rotation.x = PI / 2; }
      return q;
    },
    target(lx, lz, ry = 0, sc = 1) {
      const q = K.grp(lx, lz, ry); q.scale.setScalar(sc);
      for (const sx of [-.4, .4]) { const l = tcyl(q, .05, .05, 1.6, PAL.wood2, sx, .8, -.15, 4); l.rotation.x = .15; }
      cyl(q, .62, .2, '#d2b062', 0, 1.35, 0, 14).rotation.x = PI / 2; for (const [r, co] of [[.45, '#f2efe6'], [.3, '#b42a2a'], [.14, '#e5b43a']]) cyl(q, r, .21, co, 0, 1.35, 0, 14).rotation.x = PI / 2;
      K.arrowsIn(q, 0, 1.35, .12, 1 + Math.floor(R() * 4)); return q;
    },
    hay(lx, lz, ry = 0, n = 1) { const q = K.grp(lx, lz, ry); for (let i = 0; i < n; i++) { const b = box(q, 1.3, .7, .8, i % 2 ? '#d8b860' : '#cfae55', (i % 3) * 1.32 - 1.32, .35 + Math.floor(i / 3) * .7, 0); b.rotation.y = (R() - .5) * .1; for (const sx of [-.35, .35]) box(q, .05, .72, .82, '#a88a40', (i % 3) * 1.32 - 1.32 + sx, .35 + Math.floor(i / 3) * .7, 0, { noShadow: true }); } K.litter(lx, lz + .8, 1.6, 10, ['#d8b860', '#cfae55', '#e8c870']); return q; },
    arrowsIn(parent, x, y, z, n = 3) { for (let i = 0; i < n; i++) { const a = new THREE.Group(); a.position.set(x + (R() - .5) * .5, y + (R() - .5) * .5, z); a.rotation.x = PI / 2 + (R() - .5) * .3; a.rotation.z = (R() - .5) * .3; parent.add(a); tcyl(a, .012, .012, .7, PAL.wood2, 0, -.35, 0, 4); cone(a, .04, .12, '#efe8d6', 0, -.7, 0, 3); } },
    tree(lx, lz, sc = 1, kind = 'oak') {
      const q = K.grp(lx, lz); q.scale.setScalar(sc);
      if (kind === 'cypress') PR.DRESS.cypress(q, 0, 0, 1.5);
      else if (kind === 'olive') PR.DRESS.olive(q, 0, 0, 1.6, R);
      else { tcyl(q, .3, .45, 3, '#5a4028', 0, 1.5, 0, 7); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R(); ball(q, 1.5 + R() * .6, i % 2 ? '#3f6b3a' : '#4f7a42', Math.cos(a) * 1.3, 3.6 + R(), Math.sin(a) * 1.3, 1); } ball(q, 1.8, '#3a6236', 0, 4.8, 0, 1); ball(q, .9, '#6a9a4a', .4, 5.9, .4, 1); PR.DRESS.bush(q, .8, 0, .6, .5, R); }
      if (K.off?.(lx, lz)) q.removeFromParent(); // (Roy 11.11: the master's house stands there; built all the same, so the village's dice stay as they were)
      return q;
    },
    basalt(lx, lz, ry = 0, sc = 1) {
      const tp = K.grp(lx, lz, ry); tp.scale.setScalar(sc); const BS = PAL.bas, BS2 = PAL.bas2, BS3 = PAL.bas3;
      box(tp, 12.5, .4, 9.5, BS3, 0, .2, 0); box(tp, 11.8, .4, 8.8, BS2, 0, .6, 0); box(tp, 11, .3, 8, BS, 0, .95, 0);
      for (let i = 0; i < 4; i++) for (const sz of [-3.6, 3.6]) { cyl(tp, .36, 4, BS2, -4.2 + i * 2.8, 3.1, sz, 10); box(tp, .9, .2, .9, BS3, -4.2 + i * 2.8, 5.1, sz); box(tp, .86, .2, .86, BS3, -4.2 + i * 2.8, 1.2, sz); }
      for (const sx of [-5, 5]) for (const sz of [-1.2, 1.2]) { cyl(tp, .36, 4, BS2, sx, 3.1, sz, 10); box(tp, .86, .2, .86, BS3, sx, 1.2, sz); }
      box(tp, 11.6, .5, 8.6, BS3, 0, 5.45, 0); box(tp, 11.8, 1.3, 8.8, BS, 0, 6.1, 0); for (let i = 0; i < 14; i++) box(tp, .25, .9, .06, '#e2b84a', -5.4 + i * .83, 6.1, 4.42); for (const sx of [-1, 1]) { const rf = box(tp, 6.2, .25, 9, BS3, sx * 2.9, 6.6, 0); rf.rotation.z = -sx * .2; }
      box(tp, 9, 3.6, .2, BS3, 0, 3, -3.4);
      const cr = new THREE.Mesh(new THREE.TorusGeometry(.6, .08, 6, 20, PI * 1.3), new THREE.MeshBasicMaterial({ color: '#c9cfdc' })); cr.position.set(0, 6.2, 4.45); cr.rotation.z = PI * .85; tp.add(cr);
      const st = new THREE.Group(); st.position.set(0, 1.1, -1.5); tp.add(st); cyl(st, .7, .6, BS2, 0, .3, 0, 10);
      for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; st.add(f); tcyl(f, .18, .28, 1.9, '#c8c4d0', 0, 1.55, .2, 7); ball(f, .16, '#d8d4e0', 0, 2.65, .22, 1); }
      return tp;
    },
    tower(lx, lz, r, hgt, color, o = {}) {
      const q = K.grp(lx, lz); cyl(q, r + .4, .5, o.base || PAL.rub2, 0, .25, 0, 14); cyl(q, r, hgt, color, 0, hgt / 2, 0, 14);
      for (let i = 1; i < hgt / 1.6; i++) cyl(q, r + .03, .08, o.trim || PAL.grey2, 0, i * 1.6, 0, 14);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; box(q, .5, .9, .1, '#1a1a22', Math.cos(a) * (r + .01), hgt * (.35 + (i % 2) * .3), Math.sin(a) * (r + .01)).rotation.y = -a + PI / 2; }
      cyl(q, r + .35, .3, o.trim || PAL.grey2, 0, hgt + .15, 0, 14);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; box(q, .4, .5, .3, o.trim || PAL.grey2, Math.cos(a) * (r + .2), hgt + .55, Math.sin(a) * (r + .2)).rotation.y = -a; }
      if (o.dome) { const d = ball(q, r * .9, o.dome, 0, hgt + .3, 0, 2); d.scale.y = .7; }
      if (o.ivy) for (let i = 0; i < 6; i++) { const a = R() * TAU; ball(q, .4 + R() * .3, '#4f7a36', Math.cos(a) * r, R() * hgt * .6 + .5, Math.sin(a) * r, 0).scale.set(.6, 1.2, .6); }
      return q;
    },
    stall(lx, lz, ry, seed = 0) { return K.put(PR.makeMarketStall(seed), lx, lz, ry, 1, { noCol: true }); },
    house(lx, lz, ry, kind = 0, seed = 1, color = '#b42a2a') { return K.put(kind === 'cyc' ? PR.makeCycladicHouse(seed % 4, seed) : kind === 'farm' ? PR.makeFarmhouse(seed) : kind === 'hut' ? PR.makeHut(seed) : PR.makeTownhouse(kind, seed, color), lx, lz, ry, 1, { noCol: true }); },
    // a themed corner of the village: 'pen' (goats / sheep in a fence), 'garden' (beds of greens on stakes), 'grove' (olives,
    // a bench, stones), 'coop' (chickens and their coop), 'wood' (a log pile, a chopping block), 'well' (the kit's well, jars)
    yard(kind, lx, lz, ry = 0) {
      const q = K.grp(lx, lz, ry), at = (x, z) => [lx + x * Math.cos(ry) + z * Math.sin(ry), lz - x * Math.sin(ry) + z * Math.cos(ry)];
      if (kind === 'pen') { const P = [[-3, -2], [3, -2], [3, 2], [-3, 2], [-3, -2]].map(([x, z]) => at(x, z)); K.fenceLine(P, { gaps: [2] }); for (let i = 0; i < 3; i++) { const [x, z] = at(-1.8 + i * 1.5, (i % 2) - .5); K.critter(i % 2 ? makeGoat : makeSheep, x, z, ry + i * 1.3); } box(q, 1.6, .35, .5, PAL.wood3, 1.6, .18, 1.3); const [bx, bz] = at(-2, 1.2); K.bales(bx, bz, 1, ry); K.litter(lx, lz, 3, 24, ['#d8b860', '#a88a40', '#6a5a2a']); }
      else if (kind === 'garden') { for (let r0 = 0; r0 < 4; r0++) { box(q, 4.4, .12, .7, '#6a4a2e', 0, .06, -1.6 + r0 * 1.05); for (let k = 0; k < 7; k++) { ball(q, .2 + R() * .08, pick(['#4f8a3e', '#6f9a46', '#3f7a3a']), -1.9 + k * .63, .2, -1.6 + r0 * 1.05, 0).scale.y = .7; if (r0 === 3 && k % 2) { cyl(q, .02, .9, PAL.wood2, -1.9 + k * .63, .45, -1.6 + r0 * 1.05, 3); ball(q, .07, '#c94a3a', -1.9 + k * .63, .6, -1.5 + r0 * 1.05, 0); } } } const sc = new THREE.Group(); sc.position.set(2.8, 0, 0); q.add(sc); cyl(sc, .05, 1.8, PAL.wood, 0, .9, 0, 4); box(sc, 1.2, .06, .06, PAL.wood, 0, 1.4, 0); box(sc, .5, .6, .3, '#a8784a', 0, 1.25, 0); ball(sc, .18, '#d8c49a', 0, 1.75, 0, 0); cone(sc, .3, .25, '#c9ab6e', 0, 1.95, 0, 5); }
      else if (kind === 'grove') { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + R(), [x, z] = at(Math.cos(a) * 3, Math.sin(a) * 3); K.tree(x, z, .9 + R() * .3, 'olive'); } const [bx, bz] = at(0, 0); K.put(PR.makeBench(5), bx, bz, ry, 1, { noCol: true }); K.pebbles(lx, lz, 1.5, 4.5, 14); K.tufts(lx, lz, 1, 5, 40, { flowers: .3 }); }
      else if (kind === 'coop') { box(q, 1.6, 1, 1.2, PAL.wood3, 0, .7, 0); for (const sx of [-.7, .7]) for (const sz of [-.5, .5]) box(q, .08, .5, .08, PAL.wood, sx, .25, sz); const rf = cone(q, 1.3, .6, PAL.thatch, 0, 1.5, 0, 4); rf.rotation.y = PI / 4; box(q, .3, .05, .9, PAL.wood2, .9, .3, 0).rotation.z = -.4; for (let i = 0; i < 3; i++) { const [x, z] = at(-1.5 + i * 1.2, 1.4 + (i % 2) * .6); K.critter(makeChicken, x, z, R() * TAU); } K.litter(lx, lz + 1, 2.5, 20, ['#d8b860', '#e8d8a0', '#8a7a4a']); }
      else if (kind === 'wood') { for (let r0 = 0; r0 < 3; r0++) for (let i = 0; i < 5 - r0; i++) { const l = cyl(q, .17, 2, i % 2 ? '#6a4a2a' : '#5a4028', -.8 + i * .36 + r0 * .18, .18 + r0 * .32, 0, 7); l.rotation.x = PI / 2; } cyl(q, .32, .55, '#6a4a2a', 2, .27, .4, 8); K.litter(lx, lz, 2.5, 18, ['#c8a870', '#a8784a', '#e8d0a0']); }
      else if (kind === 'well') { K.put(PR.makeWell(), lx, lz, ry, 1, { noCol: true }); K.amphorae(...at(1.6, .6), 3, ry); K.puddle(...at(-1.2, 1.1), .6, .4); }
      return q;
    },
    // floating motes (one draw): 'dust' drifting, 'leaf' falling, 'fly' (fireflies) wandering, 'ember' rising, 'mist' low
    motes(kind, lx, lz, r, n, o = {}) {
      const pos = new Float32Array(n * 3), seed = [], y0 = (o.y0 ?? .3) + gy(lx, lz), y1 = (o.y1 ?? 3) + gy(lx, lz);
      for (let i = 0; i < n; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * r; pos[i * 3] = lx + Math.cos(a) * rr; pos[i * 3 + 1] = y0 + R() * (y1 - y0); pos[i * 3 + 2] = lz + Math.sin(a) * rr; seed.push([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], R() * 9]); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const add = kind === 'fly' || kind === 'ember', mat = new THREE.PointsMaterial({ color: o.color || { dust: '#f2e2b0', leaf: '#c8a040', fly: '#e8ff8a', ember: '#ffb04a', mist: '#e8e0ff' }[kind], size: o.size || { dust: .09, leaf: .16, fly: .14, ember: .1, mist: .5 }[kind], transparent: true, opacity: o.op ?? (kind === 'mist' ? .18 : .85), depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; lay.add(pts); motes.push({ kind, pts, seed, lx, lz, r, y0, y1 }); return pts;
    },
    // o.shade(color): every built part's colour passed through it (copies of the materials: the shared ones stay as they are)
    done(o = {}) {
      try { PR.texturize({ root: stat }, TEX, { min: .45 }); } catch (e) { console.warn('mastervil texturize', e); }
      if (o.shade) { const cp = new Map(), sw = (m) => { let n = cp.get(m); if (!n) { n = m.clone(); if (n.color) o.shade(n.color); cp.set(m, n); } return n; }; const skip = new Set([...rigs.map((q) => q.r.root), ...fires.map((f) => f.f), ...motes.map((m) => m.pts)]); (function walk(o) { for (const m of o.children) { if (skip.has(m)) continue; if (m.isMesh && m.material) m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material); walk(m); } })(lay); } // (the people, the flames and the motes keep their colours)
      // small props cast no shadow (decided BEFORE the bake, so they merge into the non-casting bucket and the casting one is lighter)
      { const lean = o.lean ?? LEAN, skip = new Set([...fires.map((f) => f.f), ...motes.map((m) => m.pts)]);
        if (lean) (function walk(n) { for (const m of n.children) { if (skip.has(m) || m.userData.dynamic || m.userData.outline) continue; if (m.isMesh && m.castShadow && !m.isSkinnedMesh && !m.isInstancedMesh && m.geometry) { const gg = m.geometry; if (!gg.boundingSphere) gg.computeBoundingSphere(); if (gg.boundingSphere.radius * Math.max(m.scale.x, m.scale.y, m.scale.z) < lean) m.castShadow = false; } walk(m); } })(lay); }
      PR.bake(stat, { keepGeo: true });
      for (const q of rigs) if (q.frozen) { animateRig(q.r, 1 / 60, q.st); if (q.pose) q.pose(q.r, 0); }
      lay.updateMatrixWorld(true); const v = new THREE.Vector3();
      for (const f of fires) { f.f.getWorldPosition(v); lamps.push({ x: v.x, y: v.y + .4, z: v.z, color: f.lamp, r: 14, i: 2.6, flicker: true }); f.w = v.clone(); }
      // Perf (rogue village, Roy: ~20 FPS): small props (coins, dice, cloth fringes, jars) stop casting shadows (o.lean: rogue B only),
      // and the glow sprites and the mist / firefly points are hidden while the camera is far from the village (they cannot be seen there)
      for (const q of rigs) q.f = q.r.root.getWorldPosition(v).clone(); // (where each person stands, for the animation rings)
      let tt = 0, sm = 0, smI = 0, far = 0, frameN = 0;
      return {
        root, colliders: cols, lamps,
        dispose: () => freeVillage(g, root, rigs),
        update: (dt, t0) => {
          tt += dt; frameN++;
          const f0 = g.cam?.focus || g.player?.pos; far = f0 ? Math.hypot(f0.x - h.x, f0.z - h.z) > FAR : 0; // (every village: out of sight, nothing of it moves, glows or drifts)
          for (const f of fires) f.gl.visible = !far; for (const m of motes) m.pts.visible = !far; if (far) return;
          for (const p of live) p.update(dt, t0);
          for (const f of fires) { const k = Math.sin(tt * 13 + f.ph) * .12 + Math.sin(tt * 7.3 + f.ph * 2) * .08; f.a.scale.set(1 + k, 1 + k * 1.6, 1 + k); f.b.scale.set(1 - k, 1 + k, 1 - k); f.c.rotation.y = tt * 3; f.gl.material.opacity = .45 + k * .6; }
          if ((sm -= dt) <= 0 && fires.length) { sm = .22; const f = fires[smI++ % fires.length]; if (f.smoke) g.fx?.spawn?.(new THREE.Vector3(f.w.x, f.w.y + .7, f.w.z), 1, { colors: ['#9a948c', '#b8b2a8', '#7a746c'], speed: .35, life: 2.6, gravity: -.55, size: .32, spread: .15 }); if (f.ember) g.fx?.spawn?.(new THREE.Vector3(f.w.x, f.w.y + .4, f.w.z), 1, { colors: ['#ffb04a', '#ff7a2a'], speed: 1, life: .9, gravity: -1.4, size: .07, spread: .2 }); }
          for (const m of motes) { const P = m.pts.geometry.attributes.position, A = P.array;
            for (let i = 0; i < m.seed.length; i++) { const sd = m.seed[i], ph = sd[3] + tt, j = i * 3;
              if (m.kind === 'leaf') { A[j + 1] -= dt * .5; A[j] += Math.sin(ph * 1.7) * dt * .6; A[j + 2] += Math.cos(ph * 1.3) * dt * .3; if (A[j + 1] < m.y0 - .2) { A[j + 1] = m.y1; A[j] = sd[0]; A[j + 2] = sd[2]; } }
              else if (m.kind === 'ember') { A[j + 1] += dt * .9; A[j] += Math.sin(ph * 3) * dt * .2; if (A[j + 1] > m.y1) { A[j + 1] = m.y0; A[j] = sd[0]; A[j + 2] = sd[2]; } }
              else { const amp = m.kind === 'fly' ? .9 : m.kind === 'mist' ? 1.5 : .6; A[j] = sd[0] + Math.sin(ph * .37 + i) * amp; A[j + 1] = sd[1] + Math.sin(ph * .51) * amp * .4; A[j + 2] = sd[2] + Math.cos(ph * .29 + i) * amp; } }
            P.needsUpdate = true; if (m.kind === 'fly') m.pts.material.opacity = .55 + Math.sin(tt * 2.3) * .3; }
          // the people and animals: held still between their turns (they keep the pose they were left in, the time they missed is added to the next turn)
          for (const q of rigs) {
            if (q.frozen) continue;
            const dq = f0 && q.f ? Math.hypot(f0.x - q.f.x, f0.z - q.f.z) : 0, ring = RIG_RING.find((e) => dq <= e[0]); if (!ring) { q.acc = 0; continue; }
            if (OPT167.on && q.f && !q.st?.talk && !(ANIMVIS.on ? visNeed : viewSees)(q.f.x, q.f.y + 1.5, q.f.z, 3)) { q.acc = Math.min(q.acc + dt, .25); continue; } // logic167: out of view and shadow, the pose is held (opt167.js)
            if ((frameN + q.i) % ring[1]) { q.acc += dt; continue; }
            const dr = dt + q.acc; q.acc = 0;
            if (q.critter) { animateCritter(q.r, dr, { moving: false }); continue; } animateRig(q.r, dr, q.st); if (q.pose) q.pose(q.r, tt);
          }
        },
      };
    },
  };
  return K;
}
// perf158 (Roy 14.11: "The FPS only gets worse from moment to moment"): a master village is built anew each time she comes
// near and was dropped without letting go of its GPU buffers (its people's own geometries, the baked buildings, the motes):
// ~800 geometries more on the card at each visit, for good. Now, when the village is taken down (overworld.js unbuild),
// every geometry of it that nothing left in the scene still uses is disposed (gpufree.js), and its people's merged copies (rigbatch.js) are let go at once. Built again, it is the same village.
function freeVillage(g, root, rigs) {
  for (const q of rigs) releaseRig(q.r?.root);
  root.removeFromParent(); freeUnused(root, g.scene); // (geometries only: the materials are shared with the kits' caches and with a new build still compiling)
}
// an arm raised (a spear up, a hand to the brow, a bow drawn): lies over animateRig's pose for that frame
const raise = (side, x = -2.6, z = 0) => (r) => { const a = r['arm' + side]; if (a) { a.rotation.x = x; a.rotation.z = z; } };

// ------------------------------------------------------------------------------------------- the concepts
// each: name (he/en, for the sheet), pad / clear (the flat land and the cleared ring, m), people {key: [x, z, ry]} (layout
// coordinates: +x screen right, +z toward the camera), build(K, h), view {x, z, k} (overview) and close {x, z, k}
const HSL = {}, DUSK = new THREE.Color('#3a3458');
const STONE = '#d6cdb8', STONE2 = '#c4bba6', BRONZE = '#b07a3a', RED = '#9e1b1b';
export const CONCEPTS = {
  warrior: {
    B: { he: 'הגימנסיון של אתנה', en: "Athena's Gymnasium", pad: 30, clear: 46, // (village175: 40, the ring wall drawn out to 40)
      // village175 (Roy 14.11: "bring the masters' houses into the village itself"): the house inside the ring wall now, beside the
      // way in, raised on a terrace whose stair comes down toward the gate (villagelevels.js); the clothier and the potion seller on it
      house: [-14, 19.5, PI / 2], // (Roy 11.11: the master's house, its door's threshold and front, masterhouse.js)
      terraces: [{ x: -17.5, z: 19.5, w: 16, d: 19, ry: PI / 2, h: 1.2, stairs: [{ side: 'w', at: 7, w: 3.6, len: 3.6 }] }],
      people: { enyo: [-12.5, 8, PI / 2], lykos: [12.5, 9, -PI / 2], melanippe: [-10.5, 13.6, PI / 2], machaon: [-10.2, 23.2, PI / 2] },
      build(K) {
        // the palaestra: a square court of beaten sand inside two stoas, the temple of Athena at its head
        K.put(PR.makeStoa(26, 2), 0, -12.5, 0, 1, { noCol: true });
        K.put(PR.makeStoa(20, 3), -16.5, 1, PI / 2, 1, { noCol: true }); K.put(PR.makeStoa(20, 4), 16.5, 1, -PI / 2, 1, { noCol: true });
        K.put(PR.makeTownTemple(2, '#2e5a9a'), 0, -25, 0, 1, { noCol: true });
        K.statue(makeAthena, -5, -6.5, .2, { s: 1.6, stone: '#ece6d8' }); K.brazier(4, -6.5, undefined, '#ff8a4a');
        // the drill: a line of hoplites, shields up, before the bema where the polemarch stands with his spear raised
        const bm = K.grp(0, -6); box(bm, 3.4, .6, 2.4, STONE, 0, .3, 0); box(bm, 2.6, .3, 1.8, STONE2, 0, .75, 0); box(bm, 3.6, .1, .3, BRONZE, 0, .62, 1.15);
        for (let i = 0; i < 5; i++) K.fig(() => makeGuard(2 + i, i % 2 ? RED : '#2e5a9a'), -5 + i * 2.5, 1.5, PI, { block: true });
        for (let i = 0; i < 4; i++) K.fig(() => makeGuard(9 + i, RED), -3.75 + i * 2.5, 3.6, PI, { block: true });
        // the dummies down the side, the racks, the stone weights, the bath basin
        for (let i = 0; i < 4; i++) K.put(makeDummy('war'), 8.5, -5 + i * 3, -PI / 2, 1);
        K.rack(-8.5, -4, PI / 2); K.rack(-8.5, 1.5, PI / 2);
        for (let i = 0; i < 5; i++) { const q = K.grp(-7.5 + (i % 2) * .6, 6.5 + i * .7); ball(q, .28 + (i % 3) * .06, '#8a8478', 0, .22, 0, 0).scale.y = .7; }
        K.put(PR.makeFountain(2), 0, 13.5, 0, .8, { noCol: true });
        K.put(PR.makePropylaea(1), 0, 21, PI, .55, { noCol: true });
        for (const [x, z] of [[-24, -22], [24, -22], [-25, 14], [25, 14]]) K.tree(x, z, 1.1, 'olive');
      },
      // village175 (Roy 14.11): the two new sellers' stalls on the house's terrace
      more(K) { K.stall(-10.7, 13.6, PI / 2, 0); K.stall(-10.4, 23.2, PI / 2, 3); K.amphorae(-13.4, 25, 3, PI / 2); K.laundry([-12.4, 11.6], [-12.4, 15.6], 1.9, [RED, '#2e5a9a', '#e8e0cc', BRONZE]); },
      view: { x: 0, z: -6, k: 1.6 }, close: { x: 0, z: -3, k: .62 } },
  },
  archer: {
    C: { he: 'אכסניית הציידים של אטלנטה', en: "Atalanta's Hunting Lodge", pad: 24, clear: 34,
      house: [-15, -6, PI / 2], // (Roy 11.11: the master's house, its door's threshold and front, masterhouse.js: on the yard's west side, facing the fire)
      // village175 (Roy 14.11): the fence drawn wider round it (DRESSUP), the house raised on a terrace, its stair down toward the
      // huts; the clothier and the potion seller on it
      terraces: [{ x: -19.5, z: -6, w: 16, d: 17, ry: PI / 2, h: 1.2, stairs: [{ side: 'w', at: 5, w: 3, len: 3.6 }], c: ['#a09682', '#8a8478', '#b4aa94'] }],
      people: { iphigenia: [9.5, -8.5, -.4], teucer: [-9.5, 6, PI / 2], kyrene: [-12.6, -11.5, PI / 2], melampus: [-12.6, -2.5, PI / 2] },
      build(K) {
        // the lodge of the hunters at the back, a stag's antlers over its door; the temple of Artemis Agrotera beside it
        K.put(PR.makeFarmhouse(4), -3, -12, 0, 1.25, { noCol: true });
        const ant = K.grp(-3, -8.2, 0, { dy: 3.4 }); for (const sx of [-1, 1]) { const an = new THREE.Group(); an.position.set(sx * .3, 0, 0); an.rotation.z = sx * -.5; ant.add(an); tcyl(an, .05, .06, 1.2, '#e8dcc0', 0, .6, 0, 4); for (let i = 0; i < 3; i++) { const b = tcyl(an, .035, .045, .5, '#e8dcc0', sx * .15, .5 + i * .25, 0, 4); b.rotation.z = sx * -.9; } }
        K.put(PR.makeTownTemple(5, '#3f6b3a'), 12, -15, -PI / 5, .75, { noCol: true });
        K.statue(makeArtemis, 6, -7, -.3, { s: 1.4, stone: '#e8ecf0', k: .8 });
        K.brazier(7.8, -6, ['#9fd8ff', '#e8f6ff', '#ffffff'], '#c8e8ff');
        // the yard: the fire in the middle with a stag on the spit, log seats; Atalanta sits on one, Laelaps at her feet
        K.put(PR.makeCampfire(), 0, 0); const sp = K.grp(0, 0); for (const sx of [-1.1, 1.1]) { const l = tcyl(sp, .05, .05, 1.4, '#5e3d22', sx, .7, 0, 4); l.rotation.z = sx * .2; } box(sp, 2.6, .06, .06, '#5e3d22', 0, 1.3, 0); const deer = ball(sp, .35, '#8a5a34', 0, 1.15, 0, 1); deer.scale.set(2.2, 1, 1);
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .8, q = K.grp(Math.cos(a) * 3, Math.sin(a) * 3, -a + PI / 2); const lg = cyl(q, .24, 1.8, '#6a4a2a', 0, .24, 0, 7); lg.rotation.z = PI / 2; }
        K.critter(makeDog, -1, 3.2, 2.6, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
        K.fig(() => makeVillager(21), 2.6, 1.6, -2.2, { sit: true }, { y: K.gy(2.6, 1.6) + .01 });
        // hides on the drying racks, the kennel with the pack, the range of hay butts down the right
        for (let i = 0; i < 3; i++) { const q = K.grp(-8.2 - i * 1.2, -4 + i * 2.8, PI / 2.2); /* (village175: .8 m east, clear of the terrace) */ for (const sx of [-1, 1]) cyl(q, .08, 2.2, '#5e3d22', sx, 1.1, 0, 4); box(q, 2.3, .08, .08, '#5e3d22', 0, 2.15, 0); box(q, 1.6, 1.4, .05, i % 2 ? '#a8784a' : '#8a5a34', 0, 1.3, 0); }
        const ken = K.grp(-10, -12, .4); box(ken, 3.4, 1.3, 2.2, '#7a5230', 0, .65, 0); cone(ken, 2.3, 1, '#8a6a42', 0, 1.8, 0, 4).rotation.y = PI / 4;
        for (let i = 0; i < 3; i++) K.critter(makeDog, -11.5 + i * 1.5, -9.8 + (i % 2) * .4, .3 + i, { tint: [['#c8955a', '#6a5a4a']] });
        for (let i = 0; i < 4; i++) { K.hay(13, -2 + i * 4, -PI / 2, 3); K.arrowsIn(K.target(12.2, -2 + i * 4, -PI / 2, 1.2), 0, 1.35, .12, 2); }
        K.put(PR.makeWatchtower(), -15, 9, .5, 1, { noCol: true });
        K.house(-4, 12, PI, 'hut', 6); K.house(5, 12.5, PI + .3, 'hut', 8); K.put(PR.makeCart(2), 9, 6, .4, 1, { noCol: true });
        for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, d = 21 + K.R() * 6; K.tree(Math.cos(a) * d, Math.sin(a) * d, 1 + K.R() * .5, i % 3 ? 'oak' : 'cypress'); }
      },
      // village175 (Roy 14.11): the new sellers' wares on the house's terrace (hides and cloaks on a line, the root-cutter's jars)
      more(K) { K.laundry([-13.8, -13.6], [-13.8, -9.4], 1.9, ['#a8784a', '#3f6b3a', '#e8e0cc', '#8a5a34']); K.amphorae(-13.9, -1, 3, PI / 2); K.crates(-13.9, -4.2, 2, PI / 2); K.barrels(-12.2, -14, 2); },
      view: { x: 0, z: -2, k: 1.2 }, close: { x: -1, z: 1, k: .5 } },
  },
  rogue: {
    B: { he: 'גגות הצללים ומקדש ניקס', en: 'The Shadow Roofs and Nyx', pad: 15, clear: 40, // (village175: 32, the wall drawn out to 37)
      // village175 (Roy 14.11: "bring the masters' houses into the village itself"): the house inside the quarter's wall now (the
      // wall drawn wider round it, rogueQuarter), on the rim by the way in, raised on a terrace whose stair comes down onto the road;
      // the clothier and the potion seller on it. With the pit below the rim, three levels
      house: [7, 21.5, -PI / 2], // (Roy 11.11: the master's house, its door's threshold and front, masterhouse.js)
      terraces: [{ x: 12.2, z: 21.5, w: 15, d: 15.6, ry: -PI / 2, h: 1.2, stairs: [{ side: 's', at: 0, w: 3.5, len: 3.6 }], c: ['#5a5060', '#4a4252', '#6a6070'], top: ['#4a4552', '#3e3a46', '#565060', '#423e4c'] }],
      people: { agamede: [-4.5, 5, PI * .75], sinon: [5, 6, -PI * .75], myrrhine: [5.6, 16.4, -PI / 2], nyctimene: [5.6, 26.6, -PI / 2] },
      build(K, h) {
        // a huddle of houses round the pit's rim, roof to roof, a rope line and planks from one to the next
        const rim = h.y + (h.sunk || 0);
        const HS = [[-13, -6, PI / 2.4, 1], [-9, -14, PI / 5, 0], [0, -17, 0, 2], [9, -14, -PI / 5, 1], [14, -5, -PI / 2.4, 0], [-15, 5, PI / 1.8, 0], [15, 6, -PI / 1.8, 2]];
        HS.forEach(([x, z, ry, v], i) => K.house(x, z, ry, v, 10 + i, i % 2 ? '#3a2a44' : '#5b3a5e'));
        for (let i = 0; i < HS.length - 1; i++) { const [x0, z0] = HS[i], [x1, z1] = HS[i + 1]; if (i === 4) continue; const q = K.grp((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), { y: rim + 6 }); box(q, .03, .03, Math.hypot(x1 - x0, z1 - z0), '#c9ab6e', 0, 0, 0); for (let k = 0; k < 4; k++) box(q, .5, .5, .03, ['#b42a2a', '#e5b43a', '#efe8d6', '#5b3a5e'][k], 0, -.3, -2 + k * 1.3); }
        // Autolycus crouched on top of the old lookout tower between the roofs, looking down at the yard
        K.tower(6.5, -11, 1.5, 5.5, '#7f796c', { trim: '#5a5448' }); const lad = K.grp(6.5, -9.3); for (let i = 0; i < 11; i++) box(lad, .6, .05, .07, '#6a4a2a', 0, .4 + i * .5, 0); for (const sx of [-.3, .3]) box(lad, .06, 5.6, .06, '#5e3d22', sx, 2.8, 0);
        // in the pit: Nyx's shrine (a dark ruined temple), violet braziers, the black veiled statue, the cistern and a table
        K.flagRing(0, 0, 1.2, 8.8, { c: ['#4a4552', '#3e3a46', '#565060', '#423e4c'], s: 1, miss: .1 });
        K.put(PR.makeRuinedTemple(5, true), 0, -2, 0, .65, { noCol: true });
        K.statue(makeHecate, 0, -2.5, 0, { s: 1.4, stone: '#2a2430', k: .85, ped0: '#3a3640' });
        for (const sx of [-1, 1]) K.brazier(sx * 3, 3.2, ['#6a2aff', '#a66bff', '#f0e0ff'], '#a66bff', 1.3);
        const cis = K.grp(-5.5, 5.5); cyl(cis, 1.2, .6, '#7f796c', 0, .3, 0, 14); cyl(cis, 1, .02, '#1a2a3a', 0, .55, 0, 14);
        const dg = K.critter(makeDog, 3, 7.5, 2.4, { tint: [['#c8955a', '#3a3036'], ['#5a3e26', '#241e22']] }); dg.root.scale.y *= .7;
        for (let i = 0; i < 6; i++) K.torch(-12 + i * 4.8, 13, ['#ff6a1a', '#ffb02e', '#fff2a8'], 2);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .1, r0 = 19 + K.R() * 3; if (Math.abs(a - Math.atan2(16, 8)) < .2) { K.tree(3.8, 15.6, 1.05, 'cypress'); continue; } /* (round 5 took the cypress that stood in front of the gate; Roy 07.11 brought it back, just beside the gate on its left, clear of it) */ K.tree(Math.cos(a) * r0, Math.sin(a) * r0, .9 + K.R() * .3, i % 2 ? 'olive' : 'cypress'); }
      },
      // village175 (Roy 14.11): the new sellers' wares on the house's terrace (cloaks on a line, the night brewer's jars and her cauldron)
      more(K) {
        K.laundry([7.6, 14.6], [7.6, 18.2], 2, ['#3a2a44', '#5b3a5e', '#1e1622', '#8a2a3a']); K.amphorae(7.4, 28.4, 4, -PI / 2, '#3a3036'); K.crates(7.6, 25.4, 2, -PI / 2);
        for (const [x, z, k] of [[-28, 10, 'cypress'], [-31, -6, 'olive'], [-21, -26, 'cypress'], [1, -32, 'olive'], [21, -26, 'cypress'], [31, -5, 'olive'], [29, 11, 'cypress'], [-24, 24, 'olive']]) K.tree(x, z, .95, k); // (the band out to the wider wall)
        const cu = K.grp(6.4, 28.8); cyl(cu, .45, .5, '#2a2430', 0, .25, 0, 10); cyl(cu, .4, .04, '#4a2a6a', 0, .5, 0, 10);
      },
      view: { x: 0, z: -4, k: 1.3 }, close: { x: 4, z: -7, k: .6, dy: 3 } },
  },
  mage: {
    A: { he: 'מצפה הכוכבים בפרשת הדרכים', en: 'The Crossroads Observatory', pad: 28, clear: 38,
      temple: [-12, -12, PI / 4, .95], folk: [[2, 13, PI, 11], [-3, 4.5, 2.4, 23], [12, -1, -1.4, 37]], // (round 3: her temple, the folk who send V in)
      // village175 (Roy 14.11: "an interesting combination of levels"): a raised terrace on the way in, left of the court, its stair
      // down toward the court; the clothier and the potion seller on it (the temple and its place kept, round 5)
      terraces: [{ x: -9, z: 14, w: 9, d: 7, h: 1, stairs: [{ side: 'n', at: 0, w: 3.5, len: 3 }], c: ['#5a5664', '#4a4756', '#6a6474'], top: [PAL.paveD, PAL.paveD2, '#9a95a2', '#8a8494'] }],
      people: { sibyl: [-9, 2, PI / 2], telchis: [8.5, 9, -PI / 2], iaso: [15, -3, -PI / 2], philyra: [-11.4, 13.4, PI], perimede: [-6.6, 13.4, PI] },
      build(K) {
        // the three roads meeting in a round paved court; at its heart the Hekataion (the triple Hecate) where the master stood
        for (const a of [PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3]) K.flags(Math.cos(a) * 15, Math.sin(a) * 15, 3.4, 15, -a + PI / 2, { c: [PAL.paveD, PAL.paveD2, '#9a95a2'], s: 1, miss: .1 });
        K.flagRing(0, 0, 1.4, 7.8, { c: [PAL.paveD, PAL.paveD2, '#9a95a2', '#8a8494'], s: 1 }); K.wallRing(0, 0, 8, .35, PAL.bas2, 0, TAU, 40, { w: .4, gap: (i) => [9, 10, 22, 23, 35, 36].includes(i % 40) });
        const hk = K.grp(0, 0); cyl(hk, 1.3, .5, '#403c49', 0, .25, 0, 12); cyl(hk, 1, .3, '#2f2d37', 0, .65, 0, 12);
        for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; hk.add(f); tcyl(f, .2, .3, 2.1, '#c8c4d0', 0, 1.85, .25, 7); ball(f, .18, '#d8d4e0', 0, 3.05, .27, 1); }
        for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3 + PI / 3; K.torch(Math.cos(a) * 3, Math.sin(a) * 3, ['#6a2aff', '#a66bff', '#f0e0ff'], 2.4); }
        // the observatory tower behind (a bronze armillary sphere on top), the basalt temple of Hecate on the left
        K.tower(9, -13, 3, 9, '#5a5664', { trim: '#403c49' });
        const ar = K.grp(9, -13, 0, { dyn: true, dy: 10.4 }); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.3, .07, 5, 22), new THREE.MeshToonMaterial({ color: '#d9a63a' })); t.rotation.set(i * .9, i * .6, 0); ar.add(t); } ball(ar, .35, '#a8e0ff', 0, 0, 0, 1);
        K.basalt(...this.temple); // (round 3: the master keeps it, inside: masterInside below)
        // the white shrine of Asclepius on the right (Iaso's), its snake fountain; scroll stalls; the cauldron
        K.put(PR.makeShrine(5), 18, -6, -PI / 2, 1.3, { noCol: true }); K.put(PR.makeFountain(3), 16, 3, 0, .6, { noCol: true });
        const ca = K.grp(5, 6); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; box(ca, .06, .9, .06, '#3a3640', Math.cos(a) * .55, .45, Math.sin(a) * .55); } const bowl = ball(ca, .7, '#b0702f', 0, .9, 0, 1); bowl.scale.y = .6; cyl(ca, .62, .05, '#2a1840', 0, 1.2, 0, 14);
        const sv = K.grp(-12, 3, PI / 2); box(sv, 3, 2.4, .6, '#5e3d22', 0, 1.2, 0); for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) cyl(sv, .08, .5, k % 2 ? '#e7ddc4' : '#d8c8a0', -1.2 + k * .4, .5 + r * .55, .12, 6).rotation.z = PI / 2;
        K.house(-19, 9, PI / 2, 'cyc', 1); K.house(4, 17, PI, 'cyc', 3);
        for (let i = 0; i < 2; i++) K.critter(makeDog, -3.5 + i * 7, 4, PI + (i ? -.4 : .4), { tint: [['#c8955a', '#1e1a22'], ['#5a3e26', '#141018'], ['#efe6d6', '#2a2430']] });
        for (const [x, z] of [[-24, -2], [24, -16], [-6, -24], [22, 14], [-22, 18]]) K.tree(x, z, 1.1, 'cypress');
      },
      // village175 (Roy 14.11): the new sellers' stalls on the terrace, robes on a line behind them
      more(K) { K.stall(-11.4, 13.6, PI, 1); K.stall(-6.6, 13.6, PI, 3); K.laundry([-13, 16.8], [-5, 16.8], 2, ['#3a4462', '#5a4a8a', '#e8e0f0', '#2a2440']); },
      view: { x: 0, z: -3, k: 1.4 }, close: { x: 0, z: 1.5, k: .55 } },
  },
};

// ------------------------------------------------------------------------------------------- the second pass: ground, dressing, air
// per concept: ground (jobbiome.js mv shapes, layout metres, later on top), grade (post: sat / con / expo, relative), dress(K)
const ring = (r, n, a0 = 0, a1 = TAU, cx = 0, cz = 0) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + (a1 - a0) * i / n) * r, cz + Math.sin(a0 + (a1 - a0) * i / n) * r]);
const GATE = (r, n, w = .35) => ring(r, n, PI / 2 + w, PI / 2 - w + TAU); // a ring wall open toward the camera (the way in)
const BLEND = (K, r0, r1, n, o) => K.tufts(0, 0, r0, r1, n, { flowers: .12, ...o }); // tufts and flowers where the site meets the land
export const DRESSUP = {
  'warrior:B': { yards: [['garden', -22, -21, .2], ['well', 22, -21, 0], ['grove', -31, -2, 0], ['wood', 22, 19, -.6]], wallR: 40, grade: { sat: .04, con: .04 }, // (village175: the ring wall wider, round the master's house; the grove clear of it)
    ground: [['p', [[0, 12], [-14, 12], [-22, 15]], 2, 'HEROES', .6], ['p', [[0, 12], [14, 12], [22, 17]], 2, 'HEROES', .6], ['p', [[-19, -9], [-22, -19]], 1.6, 'HEROES', .6], ['p', [[19, -9], [22, -19]], 1.6, 'HEROES', .6], ['r', 0, 1, 23, 19, 0, 'BEACH', .2], ['r', 0, -25, 15, 19, 0, 'ROCK', .8], ['p', [[0, 11], [0, 22], [1, 34]], 4, 'ROCK', .5], ['c', -21, 2, 5, 'GARDEN', 1.2], ['c', 21, 2, 5, 'GARDEN', 1.2],
      // village175 (Roy 14.11: "make the floor more interesting"): worn ground where the drill tramples the sand, a trodden way from
      // the fountain to the master's terrace, rock round its foot, a garden at the far side of the court
      ['c', -4, 2, 4.5, 'HEROES', 1.4], ['c', 5, 6, 3.5, 'HEROES', 1.2], ['c', 6, -4, 3, 'ROCK', 1], ['p', [[0, 30], [-6, 31.5], [-10.5, 31.5]], 3.4, 'ROAD', .6], ['r', -17.5, 19.5, 21, 19, 0, 'ROCK', .8], ['c', 27, 10, 5, 'GARDEN', 1.4], ['c', -30, -2, 5, 'OLIVE', 1.4]],
    dress(K) {
      K.flags(0, -8.4, 26, 2.4, 0); K.flags(-12.8, 1, 2.4, 18, 0); K.flags(12.8, 1, 2.4, 18, 0); K.flagRing(0, 13.5, 1.8, 3.8); K.flags(0, 27, 4, 12, 0, { s: 1.2 });
      K.litter(0, 1, 9, 50, ['#c4a670', '#b8985e', '#d8c08a']);
      K.treeRow([-21, -14], [-21, 14], 7, 'olive'); K.treeRow([21, -14], [21, 14], 7, 'olive'); K.treeRow([-8, -25], [-8, -32], 2); K.treeRow([8, -25], [8, -32], 2);
      for (const sx of [-1, 1]) { K.amphorae(sx * 14, -9.5, 5); K.put(PR.makeBench(2), sx * 10.6, 7, sx * -PI / 2, 1, { noCol: true }); K.fig(() => makeVillager(40 + sx), sx * 10.6, 7, sx * -PI / 2 + PI, { sit: true }, { y: K.gy(sx * 10.6, 7) + .05 }); }
      K.offerings(-5, -5.3, 0, .6); K.flowers(-3, -28, 2, 24); K.flowers(3, -28, 2, 24, ['#e8e0f0', '#7ab0e8']); K.bushes(-21, 2, 3, 6); K.bushes(21, 2, 3, 6, ['#5e8a46', '#6f9a4a', '#4f7a36']);
      K.lowWall(GATE(40, 58, .22), .8); K.puddle(4, 9, .8, .5); K.crates(-9.5, 9.5, 3); K.sacks(9.5, -6.5, 3);
      BLEND(K, 18, 34, 200, { not: (x, z) => Math.abs(x) < 13 && Math.abs(z - 1) < 11 }); K.motes('dust', 0, 1, 9, 40, { y0: .2, y1: 1.4 });
    } },
  'archer:C': { yards: [['pen', 5, 10, PI], ['coop', -21, 9, PI / 2]], wallR: 30, grade: { sat: .06, expo: .05 }, // (village175: the fence wider, round the master's house)
    ground: [['p', [[0, 0], [-10, -3], [-10, -10]], 1.8, 'HEROES', .6], ['p', [[0, 0], [9, -6], [12, -12]], 1.8, 'HEROES', .6], ['p', [[0, 4], [-4, 11]], 1.6, 'HEROES', .6], ['p', [[0, 4], [5, 11]], 1.6, 'HEROES', .6], ['c', 0, 0, 7, 'HEROES', 1], ['c', -3, -12, 8, 'HEROES', 1.2], ['r', 13, 4, 4, 17, 0, 'HEROES', .6], ['p', [[0, 7], [0, 20], [1, 34]], 2.6, 'ROAD', .6], ['c', 12, -15, 6, 'ROCK', 1], ['c', -12, -3, 4, 'HEROES', 1],
      // village175 (Roy 14.11: "make the floor more interesting"): a trodden way from the fire to the terrace's stair, rock under the terrace
      ['p', [[0, 2], [-6, 5.4], [-11, 7.2], [-14.5, 5.6]], 1.8, 'HEROES', .6], ['r', -19.5, -6, 19, 18, 0, 'ROCK', .8], ['c', -22, 16, 6, 'GARDEN', 1.4], ['c', 20, -20, 6, 'PINE', 1.6]],
    dress(K) {
      K.pebbles(0, 0, .9, 1.4, 14); K.litter(0, 0, 6, 30, ['#8a6a30', '#6a5a2a', '#4a3a2a']); const cf = K.grp(0, 0, 0, { dyn: true }); K.fire(cf, 0, .2, 0, 1.4);
      const wp = K.grp(4, -11, 0); for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) { const l = cyl(wp, .18, 2.2, i % 2 ? '#6a4a2a' : '#5a4028', -1 + i * .38 + r * .19, .2 + r * .34, 0, 7); l.rotation.x = PI / 2; }
      const cb = K.grp(6.5, -9); cyl(cb, .35, .6, '#6a4a2a', 0, .3, 0, 8); const ax = box(cb, .05, .7, .05, PAL.wood, .1, .8, 0); ax.rotation.z = .4; box(cb, .25, .15, .03, '#c8ccd4', .25, 1.1, 0);
      for (let i = 0; i < 3; i++) { const q = K.grp(-4 + i * 2.6, 4.8 + (i % 2) * .4, K.R()); box(q, 1.3, .03, .9, i % 2 ? '#8a5a34' : '#a8784a', 0, .02, 0); }
      for (const [x, z] of [[-8, 4], [8, -4.5]]) { const q = K.grp(x, z); cyl(q, .08, 2.4, PAL.wood, 0, 1.2, 0, 5); for (const sx of [-1, 1]) { const an = tcyl(q, .03, .04, .6, '#e8dcc0', sx * .15, 2.5, 0, 4); an.rotation.z = sx * -.6; } }
      K.barrels(-6, -8.5, 3); K.sacks(1, -7.5, 4); K.amphorae(-1.5, 8.5, 4); K.laundry([-8, 10], [-3, 9], 1.9, ['#a8784a', '#e8e0cc', '#3f6b3a']);
      K.offerings(6, -5.8, -.3, .6); K.flowers(12, -10, 2.5, 24, ['#f2efe6', '#d8dde3']); K.bushes(-17, -6, 3, 6); K.bushes(16, 12, 3, 5); K.stones([[0, 7], [0, 20], [1, 34]], 2.6);
      K.fig(() => makeVillager(71), -11.5, 4, PI / 2, { sit: true }, { y: K.gy(-11.5, 4) + .01 });
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; K.litter(Math.cos(a) * 23, Math.sin(a) * 23, 3, 10); }
      K.fenceLine(GATE(30, 44, .2)); BLEND(K, 9, 26, 220, { flowers: .15 }); K.motes('leaf', 0, 0, 20, 30, { y0: .2, y1: 7 }); K.motes('ember', 0, 0, .6, 12, { y0: .4, y1: 3.5 });
    } },
  // round 5 (Roy: "B, but it must be improved, it doesn't look good enough"): the same layout and gate, made a thieves' quarter
  // (rogueQuarter below): its own wall, cobbles, awnings over the fence's stalls, lanterns on the lines, a dice game, lookouts,
  // and a dimmer light of its own there (mood) so the lanterns and the violet fires tell
  'rogue:B': { lean: .25, yards: [['coop', -13, 13, .4], ['wood', 15, -12, -.6]], wallR: 35, vary: ['SCRUB', 'HEROES', 'ROCK'], // (village175: the wall wider, round the master's house)
    mood: { sun: .8, hemi: .86, sky: '#9a90b8', sunC: '#ffd8b0', skyK: .3, fog: '#3a3448', fogK: .35, night: .3 }, tuftCs: ['#5a6a3a', '#4a5a32'], bushCs: ['#3f5a3a', '#4a6a40', '#3a4a32'], grade: { sat: -.06, con: .1, expo: -.05 },
    ground: [['c', 0, 0, 36, 'SCRUB', 2], ['c', 0, 0, 22.5, 'HEROES', 1.4], ['c', 0, 0, 12.8, 'HEROES', .8], ['c', 0, 0, 9.2, 'DARK', .4], ['p', [[0, 9], [0, 20], [2, 34]], 2.6, 'ROAD', .5],
      ['c', 12.2, 21.5, 10, 'ROCK', 1.2], ['p', [[0, 19], [3, 21.5]], 3, 'ROAD', .4]], // (village175: the ground out to the wider wall, rock round the master's terrace)
    dress(K, h) {
      for (const [x, z, ry] of [[-11, 1, .4], [11, 0, -.4], [-7, -11, .9], [7, -10, -.9], [-12, -7, .2]]) { K.crates(x, z, 3, ry); K.amphorae(x + Math.cos(ry) * 1.4, z - Math.sin(ry) * 1.4, 3, ry); }
      K.barrels(13, 9, 3); K.sacks(-12, 9, 4); K.put(PR.makeCart(3), 9, 11, -.8, 1, { noCol: true });
      K.laundry([-12, 3], [-9, -9], 2.6, ['#3a2a44', '#5b3a5e', '#e8e0cc']); K.laundry([12, 3], [9, -9], 2.6, ['#5b3a5e', '#8a2a3a', '#d8c8a0']);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; K.offerings(Math.cos(a) * 4, Math.sin(a) * 4 - 1, -a - PI / 2, .3); }
      K.puddle(3, 5, 1, .6, .3); K.puddle(-6, -3, .7, .5); K.pebbles(0, 0, 8.6, 9.6, 36, ['#3a3640', '#4a4552', '#5a5664']); K.litter(0, 0, 12, 40, ['#4a3a2a', '#3a3036', '#6a5a46']);
      K.tufts(0, 0, 9.5, 12, 50, { c: ['#4a5a3a', '#3a4a30'] }); K.stones([[0, 9], [0, 20], [2, 34]], 2.4, { c: ['#6a6458', '#5a5448', '#7a7468'] });
      K.fig(() => makeVillager(91), -3.5, 6.5, PI * .8, {});
      BLEND(K, 18, 28, 150, { c: ['#5a6a3a', '#4a5a32'], flowers: .03 });
      K.motes('mist', 0, 0, 8, 30, { y0: .1, y1: 1, color: '#9a78d0', op: .14 }); K.motes('fly', 0, -1, 7, 24, { y0: .5, y1: 3, color: '#c89aff' });
      rogueQuarter(K, h);
    } },
  // round 5 (Roy: "this whole area a bit darker in general, including the trees, including everything"; the temple's place and
  // angle kept): every part of the village a shade darker and cooler (the trees and the grass the most: shade), the light there
  // dimmed and cooled, the fog darker, the lamps lit a little (mood: grades below), a darker grade; its ground darker biomes
  'mage:A': { yards: [['garden', 19, 9, -PI / 2], ['grove', -19, -20, .3], ['coop', -21, 14, .5]], wallR: 26, grade: { sat: -.06, con: .08, expo: -.1 },
    vary: ['SCRUB', 'DARK', 'PINE'],
    mood: { sun: .62, hemi: .78, sky: '#8a80b8', sunC: '#c8c0ff', skyK: .45, fog: '#2e2a40', fogK: .55, night: .32 },
    shade: (c) => { c.getHSL(HSL); const leaf = HSL.h > .14 && HSL.h < .5 && HSL.s > .12; c.setHSL(leaf ? HSL.h + .02 : HSL.h, HSL.s * (leaf ? .78 : .8), HSL.l * (leaf ? .6 : .74)); c.lerp(DUSK, .1); },
    ground: [['p', [[-5, 3], [-12, 3], [-19, 9]], 1.8, 'HEROES', .6], ['p', [[6, 1], [16, 3], [18, -6]], 1.8, 'HEROES', .6], ['c', 0, 0, 8.2, 'ROCK', .3], ...[PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3].map((a) => ['p', [[Math.cos(a) * 7, Math.sin(a) * 7], [Math.cos(a) * 30, Math.sin(a) * 30]], 3.6, 'ROCK', .3]), ['c', 17, -2, 6, 'GARDEN', 1.2], ['c', -12, -12, 9, 'ROCK', 1], ['c', 9, -13, 5, 'ROCK', 1],
      // village175 (Roy 14.11: "make the floor more interesting"): rock round the new terrace, a way from the path up to its stair
      ['c', -9, 14, 7, 'ROCK', 1.2], ['p', [[-9, 3], [-9, 8]], 3, 'HEROES', .5]],
    dress(K) {
      for (const a of [PI / 2 + TAU / 3 + PI / 3 + .3, PI / 2 - TAU / 3 - PI / 3 - .3]) K.put(PR.makeStandingStones(3), Math.cos(a) * 20, Math.sin(a) * 20, -a, .8, { noCol: true });
      K.put(PR.makeOwlIdol(), -6, -6, PI / 4, 1, { noCol: true }); K.put(PR.makeWell(), -16, -2, .5, 1, { noCol: true });
      for (let i = 0; i < 4; i++) { const q = K.grp(14 + (i % 2) * 3, -5 + Math.floor(i / 2) * 3.5); box(q, 2.2, .3, 1.2, PAL.stone2, 0, .15, 0); } K.flowers(15.5, -3, 3, 40, ['#f2efe6', '#e8b8d8', '#fff1b0', '#9fe8b0']); K.bushes(19, -9, 2.5, 5, ['#5e8a46', '#6f9a4a']);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, q = K.grp(Math.cos(a) * 1.9, Math.sin(a) * 1.9, -a); tcyl(q, .05, .05, .2, '#efe8d6', 0, .1, 0, 5); }
      K.offerings(0, 1.6, 0, .9); K.amphorae(-10.5, 5, 4); K.crates(-13.5, 6, 3); K.sacks(6.5, 8, 3);
      for (const [x, z] of [[-4, 9], [4, -9], [9, 3]]) { const q = K.grp(x, z, K.R() * 3); box(q, 1.8, .45, .5, PAL.stone2, 0, .22, 0); }
      K.treeRow([-23, -6], [-23, 8], 4); K.treeRow([22, 10], [22, 18], 3, 'olive'); K.bushes(-6, -20, 3, 5);
      K.lowWall(GATE(26, 40, .18), .7, { gaps: [9, 10, 22, 23], c: ['#6a6474', '#5a5664', '#7a7484'] }); BLEND(K, 9, 30, 260, { not: (x, z) => Math.hypot(x, z) < 8.5, flowers: .1, fc: ['#c8a0e8', '#f2efe6', '#7ab0e8'] });
      K.motes('fly', 0, -3, 14, 40, { y0: .6, y1: 6, color: '#b8a0ff' }); K.motes('mist', 0, 0, 3, 14, { y0: .2, y1: 1.5, color: '#a66bff', op: .16 }); K.motes('fly', 9, -13, 3, 14, { y0: 8, y1: 12, color: '#a8e0ff' });
    } },
};
// rogue B's quarter (round 5): everything here is added round the layout of round 2, nothing of it moved
function rogueQuarter(K, h) {
  const R = K.R, pick = K.pick, rim = h.y + (h.sunk || 0), DK = ['#4a4552', '#3e3a46', '#565060', '#423e4c'], GOLD = '#e2b84a';
  const toC = (x, z) => Math.atan2(-x, -z); // a thing at x, z turned to face the pit
  // its own wall behind the houses (rough dark stone, open toward the road and the gate) and cobbles round the pit's rim
  // (village175, Roy 14.11: the wall drawn out from 23.5 m to 37 m so the master's house stands inside it; the gate as wide)
  const WR = 37, WG = .34;
  K.lowWall(GATE(WR, 72, WG), 1.7, { c: ['#5a5464', '#4a4552', '#6a6474', '#55505e'] });
  for (const a of [PI / 2 + WG + .04, PI / 2 - WG - .04]) { const q = K.grp(Math.cos(a) * WR, Math.sin(a) * WR); box(q, .9, 2.6, .9, '#4a4552', 0, 1.3, 0); box(q, 1.1, .25, 1.1, '#5a5464', 0, 2.7, 0); K.torch(Math.cos(a) * (WR - .9), Math.sin(a) * (WR - .9), ['#ff6a1a', '#ffb02e', '#fff2a8'], 2.4); }
  K.flagRing(0, 0, 12.4, 16.4, { c: DK, s: 1.05, miss: .2 }); K.flags(0, 15.5, 3, 7, 0, { c: DK, s: 1, miss: .15 }); K.flags(8, 12.75, 3, 2.4, 0, { c: DK, s: 1, miss: .1 }); /* (village175: up to the terrace's wall) */
  // awnings in the fence's colours over the stalls before the houses: poles, a sagging cloth, a fringe; the goods under them
  const awning = (x, z, ry, w, cl) => {
    const q = K.grp(x, z, ry); for (const sx of [-w / 2, w / 2]) { box(q, .1, 2.3, .1, PAL.wood5, sx, 1.15, 1.3); box(q, .1, 2.9, .1, PAL.wood5, sx, 1.45, -1.2); }
    const c = box(q, w + .3, .05, 2.9, cl, 0, 2.62, .05); c.rotation.x = -.22; for (let i = 0; i < Math.round(w / .5); i++) box(q, .22, .26, .03, i % 2 ? cl : '#e2c27a', -w / 2 + .25 + i * .5, 2.18, 1.46, { noShadow: true });
    // the table and what is on it: stolen silver, jars, a scale, a chest of coins, rugs
    box(q, w - .5, .1, 1, PAL.wood3, 0, .82, .2); for (const sx of [-1, 1]) for (const sz of [-.3, .7]) box(q, .08, .8, .08, PAL.wood5, sx * (w / 2 - .4), .4, sz);
    for (let i = 0; i < 5; i++) { const gx = -w / 2 + .6 + i * (w - 1.2) / 4; if (i % 2) PR.DRESS.pot(q, gx, .87, .2, .55, pick(['#c0c4cc', GOLD, '#b0702f'])); else for (let k = 0; k < 3; k++) tcyl(q, .07, .07, .03, k ? GOLD : '#c0c4cc', gx + (k - 1) * .08, .9 + k * .03, .25, 6, { noShadow: true }); }
    const ch = new THREE.Group(); ch.position.set(w / 2 - .9, 0, -.6); q.add(ch); box(ch, .9, .5, .6, '#5e3d22', 0, .25, 0); box(ch, .92, .08, .62, GOLD, 0, .3, 0); const lid = box(ch, .9, .06, .6, '#6a4a2a', 0, .62, -.25); lid.rotation.x = -1.1; for (let k = 0; k < 9; k++) ball(ch, .07, GOLD, (R() - .5) * .7, .52, (R() - .5) * .4, 0, { noShadow: true });
    for (let k = 0; k < 2; k++) { const rg = cyl(q, .18, 1.4, pick(['#8a2a3a', '#3a5a8a', '#b07a3a']), -w / 2 + .5, .18, -.4 + k * .4, 8); rg.rotation.z = PI / 2; }
  };
  // sheds and lean-tos crowding the gaps behind the houses (the quarter packed tight)
  for (const [x, z, k] of [[-19.5, -1, 3], [-16.5, -14, 5], [-5.5, -20.5, 7], [5.5, -21, 9], [20, 1, 13]]) K.house(x, z, toC(x, z), 'hut', k);
  awning(0, -12.4, 0, 4.4, '#5b3a5e'); awning(-11.4, 4.2, toC(-15, 5), 3.4, '#8a2a3a'); awning(11.6, 4.8, toC(15, 6), 3.4, '#3a4a6a');
  // lanterns under the lines between the roofs, and on posts round the rim
  const lantern = (x, z, y) => { const q = K.grp(x, z, 0, { y }); box(q, .26, .34, .26, '#2a2228', 0, 0, 0); cone(q, .22, .18, '#2a2228', 0, .26, 0, 4); box(q, .02, .5, .02, '#c9ab6e', 0, .45, 0); K.fire(K.grp(x, z, 0, { dyn: true, y: y - .12 }), 0, 0, 0, .42, ['#ff8a2a', '#ffc04a', '#fff2a8'], '#ffb050', { smoke: false }); };
  const HS = [[-13, -6], [-9, -14], [0, -17], [9, -14], [14, -5], [-15, 5], [15, 6]];
  for (let i = 0; i < HS.length - 1; i++) { if (i === 4) continue; const [x0, z0] = HS[i], [x1, z1] = HS[i + 1]; lantern((x0 + x1) / 2, (z0 + z1) / 2, rim + 5.35); }
  for (const a of [PI / 2 + 1.1, PI / 2 - 1.1, PI / 2 + 2.2, PI / 2 - 2.2]) { const x = Math.cos(a) * 12, z = Math.sin(a) * 12, q = K.grp(x, z); box(q, .12, 2.6, .12, PAL.wood5, 0, 1.3, 0); box(q, .7, .08, .08, PAL.wood5, .3, 2.55, 0); lantern(x + .6, z, K.gy(x, z) + 2.2); }
  // the dice game on an upturned crate: two players squatting, the stakes between them, a lamp
  { const x = 6.6, z = -4.2, q = K.grp(x, z, -.5); box(q, 1, .5, .8, PAL.wood3, 0, .25, 0); for (let k = 0; k < 3; k++) box(q, .1, .1, .1, '#efe8d6', (k - 1) * .2, .55, (R() - .5) * .3, { noShadow: true }); for (let k = 0; k < 8; k++) tcyl(q, .06, .06, .03, GOLD, (R() - .5) * .7, .52, (R() - .5) * .5, 6, { noShadow: true }); PR.DRESS.pot(q, .4, .5, -.25, .5, '#b0702f');
    K.fig(() => makeVillager(133), x - .9, z + .9, 2.3, { kneel: true }); K.fig(() => makeVillager(147), x + .9, z - .5, -1.1, { sit: true }, { y: K.gy(x + .9, z - .5) + .05 }); }
  // a lookout crouched on the old tower, another leaning by the gate; a notice of rewards by the way in; a trapdoor
  K.fig(() => makeVillager(158), 6.5, -11, PI * .85, { kneel: true }, { y: K.gy(6.5, -11) + 5.85 });
  K.fig(() => makeVillager(171), -4.2, 14.8, .6, {}); // (village175: the other side of the way in, the master's house stands where he leaned)
  { const q = K.grp(-3.2, 12.4, .15); for (const sx of [-.8, .8]) box(q, .12, 2.2, .12, PAL.wood5, sx, 1.1, 0); box(q, 1.9, 1.1, .08, PAL.wood3, 0, 1.55, 0); for (let k = 0; k < 5; k++) box(q, .36, .46, .02, pick(['#efe3c4', '#e2d6bc', '#d8c8a0']), -.62 + (k % 3) * .62, 1.82 - Math.floor(k / 3) * .55, .06, { noShadow: true }); }
  { const q = K.grp(-7.6, 10.4, .3); box(q, 1.4, .06, 1.2, '#3a2a1e', 0, .03, 0); for (let k = 0; k < 4; k++) box(q, .3, .07, 1.22, PAL.wood5, -.5 + k * .33, .05, 0); box(q, .5, .08, .1, '#7f796c', 0, .1, .4); }
  // loot and clutter in the alleys between the houses, scattered coins and shards, more mist down in the pit
  for (const [x, z, ry] of [[-15.5, -1, .9], [16, 0, -.9], [-4.5, -16.5, .2], [4.6, -16.5, -.2]]) { K.crates(x, z, 4, ry); K.sacks(x + Math.cos(ry) * 1.6, z - Math.sin(ry) * 1.6, 3, ry); }
  K.barrels(-10.5, -11.5, 4); K.amphorae(12.4, -9.4, 5, -.6);
  for (let i = 0; i < 18; i++) { const a = R() * TAU, r = 3 + R() * 10, q = K.grp(Math.cos(a) * r, Math.sin(a) * r, R() * TAU); if (i % 3) tcyl(q, .06, .06, .02, GOLD, 0, .02, 0, 6, { noShadow: true }); else box(q, .2, .03, .12, '#a8552e', 0, .02, 0, { noShadow: true }); }
  K.litter(0, 2, 15, 50, ['#4a3a2a', '#3a3036', '#6a5a46', '#5b3a5e']); K.puddle(-9, 7.5, .8, .5, .4); K.puddle(5.5, 12, .9, .5);
  K.motes('mist', 0, 0, 14, 40, { y0: .1, y1: 1.4, color: '#7a68a8', op: .12 });
}
// every concept: the band where the site meets the land, bushes and tall grass at the foot of its ring wall or fence
function surround(K, C, D) {
  const r = D.wallR || Math.min(29, C.pad - 1);
  for (const y of D.yards || []) K.yard(...y);
  for (let i = 0; i < 14; i++) { const a = PI / 2 + .55 + i / 14 * (TAU - 1.1); K.bushes(Math.cos(a) * (r - 1.5), Math.sin(a) * (r - 1.5), 1.6, 2 + (i % 2), D.bushCs); }
  K.tufts(0, 0, r - 3, r + 3, 160, { flowers: .1, c: D.tuftCs });
}
// ------------------------------------------------------------------------------------------- rounds 3-4: the master's own place
// Roy 06.11 (round 2 review): "I want the wizard to be inside the building, but if you ask a random NPC in his village, he
// points you there." Round 4: "Every master needs an area of their own inside their village that looks like where they are
// now. The battle arena, for example, should be a map of its own." So no master stands in the village any more: each keeps a
// map of their own (masterarea.js: the hall they stand in today, built again as its own map and made richer: Marathon's arena,
// Artemis' grove and range, the den in its cliffs; the wizard keeps Hecate's temple, the game's temple interior), entered by
// an entrance in the village (C.temple: the basalt temple's door; C.gate: a gate of the master's colours, layout x, z, ry; Roy 11.11: C.house, the master's house, its door's threshold x, z and front ry, masterhouse.js, in place of the gate).
// The master's hall NPC stays hidden outside and every "where is the master" (the quests' arrow and map goal: ctx.npcPos)
// answers with the entrance. A few villagers (C.folk: x, z, ry, seed, or FOLK0) say so when asked (he/en/es; Hebrew by the
// master's own gender), turn to the entrance and point at it, and V's goal arrow (questarrow.js through marks.js GoalMark, and
// the map's goal) stands on the entrance until she reaches it.
const FOLK_N = { f: [L('פידרה', 'Phaedra', 'Fedra'), L('תאליה', 'Thaleia', 'Talía'), L('מירטו', 'Myrto', 'Mirto')], m: [L('ניקיאס', 'Nikias', 'Nicias'), L('דמון', 'Damon', 'Damón'), L('לאון', 'Leon', 'León')] };
const FOLK0 = [[2.5, 13, PI, 11], [-6, 6, 1.2, 23], [7, 2, -1.6, 37]];
// where each master is, in the villagers' words: "in" (she is ... / she sees pupils only ...) and "go" (the way in)
export const PLACE = {
  // (Roy 11.11: the warrior, the archer and the rogue each in their house in the village, masterhouse.js)
  warrior: { in: L('בבית הגדול עם הגג האדום', 'in the great house with the red roof', 'en la casa grande del tejado rojo'), go: L('היכנסי בדלת שלו, שם', 'go in by its door, there', 'entra por su puerta, allí'), gate: L('הבית', 'house', 'La casa') },
  archer: { in: L('בבית הגדול עם הגג הירוק', 'in the great house with the green roof', 'en la casa grande del tejado verde'), go: L('היכנסי בדלת שלו, שם', 'go in by its door, there', 'entra por su puerta, allí'), gate: L('הבית', 'house', 'La casa') },
  rogue: { in: L('בבית הגדול עם הגג הכהה', 'in the great house with the dark roof', 'en la casa grande del tejado oscuro'), go: L('היכנסי בדלת שלו, שם', 'go in by its door, there', 'entra por su puerta, allí'), gate: L('הבית', 'house', 'La casa') },
  mage: { in: L('בפנים, במקדש השחור של הקטה', "inside, in Hecate's black temple", 'dentro, en el templo negro de Hécate'), go: L('היכנסי בדלת של המקדש, שם, בין העמודים', 'go in by the temple door, there, between the columns', 'entra por la puerta del templo, allí, entre las columnas'), gate: L('הדלת', 'door', 'La puerta') },
};
const FOLK_LINES = [
  (n, f, P) => L(`מחפשת את ${n.he}? ${f ? 'היא' : 'הוא'} ${P.in.he}. ${P.gate.he} שם, רואה?`, `Looking for ${n.en}? ${f ? 'She' : 'He'} is ${P.in.en}. The ${P.gate.en} is over there, see?`, `¿Buscas a ${n.es}? Está ${P.in.es}. ${P.gate.es} está allí, ¿ves?`),
  (n, f, P) => L(`${n.he} כמעט לא ${f ? 'יוצאת' : 'יוצא'} משם. ${f ? 'היא מקבלת' : 'הוא מקבל'} תלמידים רק ${P.in.he}.`, `${n.en} hardly ever comes out. ${f ? 'She sees' : 'He sees'} pupils only ${P.in.en}.`, `${n.es} casi nunca sale de allí. Solo recibe a sus alumnos ${P.in.es}.`),
  (n, f, P) => L(`לא כאן בחוץ. ${n.he} מחכה לך ${P.in.he}: ${P.go.he}.`, `Not out here. ${n.en} waits for you ${P.in.en}: ${P.go.en}.`, `Aquí fuera no. ${n.es} te espera ${P.in.es}: ${P.go.es}.`),
];
function masterGuide(g, C, h, job, key, P) {
  const c = Math.cos(VIEW), s = Math.sin(VIEW), W = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c });
  const PL = PLACE[job], master = P.list.find((q) => q.key === key && q.hall === h), name = () => { const n = PEOPLE[key].n, s1 = (x) => String(x).split(/[,،]/)[0]; return { he: s1(n.he), en: s1(n.en), es: s1(n.es || n.en) }; }; // (the short name: "Hippolyta", not her title)
  let fem = null; const female = () => { if (fem == null) { try { const r = PEOPLE[key].make(); fem = !!(r.s?.female || r.info?.female); } catch { fem = true; } } return fem; }; // (Hippolyta she; Damnameneus he)
  // the entrance: the basalt temple's door (mage), or the gate (layout x, z, ry: its front faces ry)
  let dl, face, enter, label, doorName;
  if (C.temple) {
    const [tx, tz, ry, sc] = C.temple; dl = { x: tx + Math.sin(ry) * 5.75 * sc, z: tz + Math.cos(ry) * 5.75 * sc }; face = ry + VIEW;
    const door = W(dl.x, dl.z);
    // the cult image inside: the triple Hecate of the court, in the interior's marble
    const statue = () => { const q = new THREE.Group(); cyl(q, .9, .4, '#5a5664', 0, .2, 0, 12); for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; q.add(f); tcyl(f, .32, .48, 3.2, '#e2dcea', 0, 2, .38, 8); ball(f, .3, '#ece6f2', 0, 3.85, .4, 1); cone(f, .14, .5, '#d9a63a', .45, 2.6, .55, 5); } return { root: q }; };
    const npc = { key, role: 'job_master', anim: { moving: false }, get talking() { return !!master?.busy; }, onTalk: () => master && !g.masterBoss?.fight && talkHere(P, master, g.world.realm?.priest) }; // (not while the duel is on: masterboss.js)
    enter = () => g.interiors?.enterTemple({ id: 'mastervil_' + key + '_' + h.id, name: L('מקדש הקטה', 'The Temple of Hecate', 'El templo de Hécate'), sub: L('המורה מחכה בפנים', 'The master waits inside', 'El maestro espera dentro'),
      x: door.x, z: door.z, face, seed: 7, tint: '#7a4ad8', priest: npc, keeper: () => PEOPLE[key].make(), keeperAt: { x: 0, z: -4.6 }, statue,
      // round 5 (Roy: "make the temple itself inside darker, so it fits its exterior"): basalt for the marble, the painted floor
      // and walls dimmed, a cooler, dimmer light, moonlight in the high windows; the fires and lamps as warm as before
      marble: ['#5a5666', '#4a4756', '#3c3a47'], dim: { floor: '#8c84a0', wall: '#77708a', base: '#2c2a34' }, shaft: '#c8bcff',
      sky: { sun: '#c8b8f0', sunI: .42, sky: '#a094c8', ground: '#2c2436', hemiI: .95, fog: '#09070d', night: .65, lamps: true } });
    label = L('להיכנס למקדש של הקטה', 'Enter the temple of Hecate', 'Entrar en el templo de Hécate'); doorName = L('המקדש של הקטה', 'The temple of Hecate', 'El templo de Hécate');
  } else {
    // Roy 11.11: the master's house (masterhouse.js; C.house: layout x, z of its door's threshold, ry its front): the "Enter"
    // stands under its porch, before the door; she comes back out on its steps
    const [gx, gz, ry] = C.house; dl = { x: gx - Math.sin(ry) * 2, z: gz - Math.cos(ry) * 2 }; face = ry + VIEW;
    const at = W(gx + Math.sin(ry) * 1.6, gz + Math.cos(ry) * 1.6);
    enter = () => g.masterAreas?.enter(key, { x: at.x, z: at.z, face });
    const n = PEOPLE[key].n, s1 = (x) => String(x).split(/[,،]/)[0];
    label = () => t(L(`להיכנס לבית של ${s1(n.he)}`, `Enter ${s1(n.en)}'s house`, `Entrar en la casa de ${s1(n.es || n.en)}`)); doorName = L(`הבית של ${s1(n.he)}`, `${s1(n.en)}'s house`, `La casa de ${s1(n.es || n.en)}`);
  }
  const door = W(dl.x, dl.z);
  // the quests' "where is the master": the entrance while the master keeps that place (People.posOf answers null for a hidden one)
  const pos0 = P.posOf.bind(P); P.posOf = (k) => (k === key ? { x: door.x, z: door.z } : pos0(k));
  g.addInteract({ pos: { x: door.x, z: door.z }, r: 2.6, h: 3.4, kind: 'quiet', door: doorName, label, cond: () => !g.world.realm && !g.cutscene, onUse: () => enter() });
  // V's goal arrow on the entrance once a villager has sent her there, gone when she reaches it (or goes in)
  const goal = { x: door.x, z: door.z }; let goalOn = false; const needed = () => !!g.quests?.needsAt?.(door.x, door.z); // (the star only while a quest wants this door)
  g.updaters?.push({ fn: () => { if (!goalOn) return; const p = g.player?.pos; if (g.markTarget !== goal) { goalOn = false; return; } if (g.world.realm || p && Math.hypot(p.x - goal.x, p.z - goal.z) < 3 || !needed()) { g.markTarget = null; goalOn = false; } } });
  // the folk: built with the village (rigs in the kit), asked through the game's talk (interact + S.say), pointing while they say it
  const folk = (C.folk || FOLK0).map(([lx, lz, ry0, seed], i) => ({ i, lx, lz, ry0, seed, rig: null, key: 'mv_folk_' + job + '_' + i, wp: W(lx, lz), point: 0 }));
  const nm = (F) => t(NAMES[F.key]?.n || L('', ''));
  for (const F of folk) {
    F.it = g.addInteract({ pos: { x: F.wp.x, z: F.wp.z }, r: 2.4, h: 2.4, kind: 'social', label: () => t(L(`לדבר עם ${nm(F)}`, `Talk to ${nm(F)}`, `Hablar con ${nm(F)}`)), cond: () => !!F.rig && !g.world.realm && !g.cutscene && !F.busy,
      onUse: async () => {
        F.busy = true; F.point = 1;
        try { g.speakers[F.key] = F.rig; await g.S.say(F.key, FOLK_LINES[F.i % FOLK_LINES.length](name(), female(), PL)); if ((!g.markTarget || g.markTarget === goal) && needed()) { g.markTarget = goal; goalOn = true; } }
        finally { F.busy = false; F.point = 0; }
      } });
  }
  const toLay = (x, z) => { const dx = x - h.x, dz = z - h.z; return [dx * c - dz * s, dx * s + dz * c]; };
  return {
    door, enter, folk, job, key,
    // in the village's build (kit K): the temple blocks the walk, or the gate stands; the folk stand where C.folk says
    build(K) {
      if (C.temple) { const [tx, tz, , sc] = C.temple, w = W(tx, tz); K.cols.push({ type: 'box', x: w.x, z: w.z, hw: 6.25 * sc, hd: 4.75 * sc, rot: -face }); }
      else {
        // Roy 11.11: the master's house (masterhouse.js), in place of the round-4 gate; laid stones up to its steps
        const [gx, gz, ry] = C.house; houseExterior(K, job, gx, gz, ry);
        K.flags(gx + Math.sin(ry) * 2.6, gz + Math.cos(ry) * 2.6, 3.4, 2.6, ry, { s: .9, miss: .05 });
      }
      for (const F of folk) {
        const r = K.fig(() => makeVillager(F.seed), F.lx, F.lz, 0, {}, { pose: (rr) => {
          // she looks at V when V is near, at the entrance (pointing, her arm out) while she tells of it
          const p = g.player?.pos, [px, pz] = p ? toLay(p.x, p.z) : [0, 0], near = p && Math.hypot(px - F.lx, pz - F.lz) < 6;
          const want = F.point ? Math.atan2(dl.x - F.lx, dl.z - F.lz) : near ? Math.atan2(px - F.lx, pz - F.lz) : F.ry0;
          const t1 = g.time || 0, dt = Math.min(.25, Math.max(0, t1 - (F.tt ?? t1))); F.tt = t1; let da = want - rr.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); rr.root.rotation.y += da * (1 - Math.pow(.002, dt)); // (by time, not frames)
          if (F.point) raise('R', -1.55, .05)(rr);
        } });
        if (!r) continue; F.rig = r; r.root.rotation.y = F.ry0; F.female = !!r.info?.female;
        NAMES[F.key] = { n: FOLK_N[F.female ? 'f' : 'm'][F.i % 3], c: '#e7ddc4' };
      }
    },
  };
}

// ------------------------------------------------------------------------------------------- the hook
// Roy 06.11, round 5: his picks are the villages (warrior B, archer C, rogue B, mage A); the other mockups are gone. Live
// (07.11): main.js passes 'all' in every online game; ?mastervil=<job> builds only that master's village (a letter after it is
// the pick's or nothing), ?mastervil=0 none
export const PICKS = { warrior: 'B', archer: 'C', rogue: 'B', mage: 'A' };
// main.js, online only (spec 'all' unless ?mastervil= says otherwise), after installJobPlaces and before the land streams
export function installMasterVillages(g, spec) {
  const JP = g.jobPlaces; if (!JP) return null;
  const s0 = String(spec || '').toLowerCase().split(':')[0], jobs = s0 === 'all' || s0 === '1' ? Object.keys(PICKS) : [s0 === 'wizard' ? 'mage' : s0];
  if (!jobs.every((j) => PICKS[j])) { console.warn('mastervil: no such master', spec); return null; }
  installMasterAreas(g, JP);
  const vils = jobs.map((job) => village(g, JP, job)), mv = vils.map((v) => v.mv).filter(Boolean);
  // the ground painted as biomes (jobbiome.js mv), the hook rebuilt with the halls' own numbers plus these layouts' shapes
  if (mv.length) { const H = JP.HALLS, G = H.grove, M = H.marathon, HK = H.hecate, DN = H.den; const sp = { G: { x: G.x, z: G.z, clear: G.clear }, M: { x: M.x, z: M.z }, garden: { x: HK.x + 17, z: HK.z + 9 }, DN: { x: DN.x, z: DN.z, pad: DN.pad }, HK: { x: HK.x, z: HK.z }, mv }; T.setBiomeHook(jobBiomeHook(sp), { mod: 'jobbiome', spec: sp }); }
  g.masterVils = Object.fromEntries(vils.map((v) => [v.job, v])); g.masterVil = vils.length === 1 ? vils[0] : null;
  g.masterBossArena = (job, path) => duelArena(g, job, path);
  return g.masterVils;
}
// Roy 07.11 (integ2): the job-4 duel (jobs/masterboss.js, its hook g.masterBossArena) is fought in the master's own map: the arena
// is masterArena's (that map's coordinates, its centre and open radius). enter() takes V in through the village's own entrance
// (the gate's g.masterAreas.enter, or the wizard's temple door) when she is not in there yet, as the archer is when Iphigenia asks
// for it in the village; back: after a win she walks out again to the one who asked (the archer's Iphigenia); rig(): the master
// standing in the map, hidden while the boss (her own body) fights. The healer's path (Iaso, who has no map of her own and stands
// in the wizard's village) answers null: her duel stays on the open ground beside the village (masterboss.js findArena).
function duelArena(g, job, path) {
  const v = g.masterVils?.[job]; if (!v) return null;
  if (job === 'mage' && path === 'asclepius') return null;
  const A = masterArena(MASTER[job]); if (!A) return null;
  const here = () => g.world.realm?.id === A.map;
  return { x: A.centre.x, z: A.centre.z, r: A.radius, map: A.map, key: A.key, here, back: job === 'archer',
    rig: () => (here() ? g.world.realm.masterRig || g.world.realm.priest || null : null),
    async enter() { if (here()) return true; if (g.world.realm) await g.interiors?.leave?.(); if (g.world.realm) return false; await v.inside.enter(); return here(); },
    async leave() { if (here()) await g.interiors?.leave?.(); } };
}
// one master's village: the land, the build swapped in, the hall's people placed, the way to the master's own map
// the house's ground (its door's threshold [x, z, ry]: 3 m in front of it back to its back wall, a metre round): no tree there
function houseFoot([hx, hz, ry]) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return (lx, lz) => { const dx = lx - hx, dz = lz - hz, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) < 8.5 && v < 4 && v > -13.5; };
}
function village(g, JP, job) {
  const letter = PICKS[job], C = CONCEPTS[job][letter], h = JP.HALLS[HALL_OF[job]];
  // the land: flat a little wider than the hall's own pad (the den keeps its pit), the trees and the grass kept off
  if (!h.sunk) T.addFlat(h.x, h.z, C.pad, 14, h.y);
  // Roy 11.11: the master's house stands on level ground of its own, at the village's height, past the pad's edge if it must
  if (C.house) { const [hx, hz, ry] = C.house, lx = hx - Math.sin(ry) * 5.5, lz = hz - Math.cos(ry) * 5.5; const cv = Math.cos(VIEW), sv = Math.sin(VIEW), wx = h.x + lx * cv + lz * sv, wz = h.z - lx * sv + lz * cv; T.addFlat(wx, wz, 8, 3, h.y + (h.sunk || 0)); g.world.chunks.reserve(wx, wz, 14); g.claims.push({ x: wx, z: wz, r: 15 }); }
  g.world.chunks.reserve(h.x, h.z, C.clear); g.claims.push({ x: h.x, z: h.z, r: C.clear + 6 });
  // the hall's own build swapped for the concept's
  const f = g.world.features.find((q) => q.id === 'jobhall_' + h.id);
  const D = DRESSUP[job + ':' + letter] || {}, c0 = Math.cos(VIEW), s0 = Math.sin(VIEW);
  let mv = null;
  if (D.ground) { const wr = D.wallR || 26, vary = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3, rr = wr * (.55 + (i % 3) * .17); vary.push(['c', Math.cos(a) * rr, Math.sin(a) * rr, 3.5 + (i % 4), D.vary?.[i % (D.vary.length)] || ['SCRUB', 'GARDEN', 'OLIVE'][i % 3], 1.6]); } mv = { x: h.x, z: h.z, c: c0, s: s0, shapes: [...vary, ...D.ground] }; }
  // rounds 3-4 (Roy 06.11): the master keeps a place of their own (masterarea.js), the village points the way (masterGuide above)
  const IN = masterGuide(g, C, h, job, MASTER[job], JP.people);
  const near = () => { const f0 = g.cam?.focus || g.player?.pos, d = f0 && !g.world.realm ? Math.hypot(f0.x - h.x, f0.z - h.z) : 1e9; return d < 70 ? 1 : d < 110 ? 1 - (d - 70) / 40 : 0; };
  const GD = { near, grade: D.grade, mood: D.mood, k: 0 };
  // village175 (Roy 14.11: "an interesting combination of levels"): the village's terraces, walkable decks laid now, before its land streams
  const TR = (C.terraces || []).map((S0) => addTerraceDecks(h, { ...S0 }));
  const build = () => { const K = kit(g, h), hf = C.house && houseFoot(C.house); if (hf || TR.length) K.off = (lx, lz) => !!hf?.(lx, lz) || onLevels(TR, lx, lz); C.build(K, h); D.dress?.(K, h); IN?.build(K); surround(K, C, D); const TD = trainDummy(g, K, h, job); for (const S of TR) buildTerrace(K, S); C.more?.(K, h); /* (village175: last, so the village's dice stay as they were) */ return withDummy(g, K.done({ shade: D.shade, lean: D.lean }), TD); };
  if (f) { if (f.built) g.world.unbuild(f); f.build = build; f.r = Math.max(f.r, 260); }
  grades(g).push(GD);
  // the hall's people: the master keeps their own map (hidden here); the others stand where the village says, the rest stay away
  for (const p of JP.people.list) {
    if (p.hall !== h) continue;
    const at = C.people[p.key];
    if (!at || p.key === MASTER[job] || p.key === 'circe') { p.on = () => false; continue; }
    const [lx, lz, ry] = at; p.x = h.x + lx * c0 + lz * s0; p.z = h.z - lx * s0 + lz * c0; p.pos.x = p.x; p.pos.z = p.z; p.ry = ry + VIEW;
  }
  const view = (j, close) => { const V = (close ? C.close : C.view) || C.view, w = { x: h.x + V.x * c0 + V.z * s0, z: h.z - V.x * s0 + V.z * c0 }; const o = { x: h.x + 34 * s0, z: h.z + 34 * c0 }; return { x: w.x, z: w.z, k: V.k * (close ? 1.3 : 1.75), dy: V.dy || 0, pitch: V.pitch ?? (close ? .7 : undefined), at: [o.x, o.z] }; }; // (she waits off to the camera's side, out of every roof's cut-away)
  return { job, letter, concept: C, hall: h, view, inside: IN, mv, terraces: TR };
}
// Roy 07.11 (integ2): the hall's training dummy with its DPS meter (jobplaces.js dummyOf, 16.1) stood in the hall the village
// replaces; it stays in the village (DUMMY: layout x, z, facing), counting as before (the den's "Behind!", Hecate's elements)
const DUMMY = { warrior: [8.5, 7.2, -PI / 2], archer: [-5.5, .5, PI / 2], rogue: [-8, -1, PI / 2], mage: [5, -4, 0] };
const DUMMY_KIND = { warrior: 'war', archer: 'arc', rogue: 'rog', mage: 'mag' };
function trainDummy(g, K, h, job) {
  const [lx, lz, ry] = DUMMY[job] || [], kind = h.dummy?.[2] || DUMMY_KIND[job]; if (lx == null) return null;
  try {
    const dum = makeDummy(kind), dg = K.grp(lx, lz, ry, { dyn: true }); dg.add(dum.root);
    const w = K.W(lx, lz), D = dummyOf(g, h, dum, dg); DUMMY_GRP.set(D, dg); D.pos.set(w.x, K.gy(lx, lz), w.z); D.facing = ry + VIEW;
    K.cols.push({ type: 'circle', x: w.x, z: w.z, r: .35 }); return D;
  } catch (e) { console.warn('mastervil dummy', e); return null; }
}
// perfmd166 (soak, tools/perf158.mjs LEAK=1: "tex CanvasTexture 256x64 @ jobplaces.js dummyOf < mastervil.js trainDummy", one
// per visit for good): the DPS sign's canvas texture and sprite material are made for this village alone (freeVillage
// frees geometries only), so they are let go with it; ?opt166=0 keeps them as before
const DUMMY_GRP = new WeakMap(); // (trainDummy: the dummy -> its group, which holds its DPS sign)
function withDummy(g, b, D) {
  if (!D) return b; const up = b.update, dis = b.dispose;
  return { ...b, update: (dt, t0) => { up?.(dt, t0); D.tick(dt); }, dispose: () => { dis?.(); const i = g.dummies?.indexOf(D); if (i >= 0) g.dummies.splice(i, 1);
    const grp = DUMMY_GRP.get(D); if (OPT166.on && grp) grp.traverse((o) => { if (o.isSprite && o.material?.map?.isCanvasTexture) { o.material.map.dispose(); o.material.dispose(); } }); } };
}
// each village's touch of its own grade while the camera is on it (post: saturation, contrast, exposure), eased in and out;
// the nearest one wins (all four can be built). mood (round 5, Roy: the wizard's village "a bit darker in general, including
// the trees, including everything"): the light dimmed and cooled there too, the fog darker, the lamps lit a little
function grades(g) {
  if (g._mvGrades) return g._mvGrades;
  const L0 = g._mvGrades = [], U = g.R?.post?.uniforms, base = U && { sat: U.sat.value, con: U.con.value, expo: U.expo.value }, sky = g.world.sky;
  if (sky && !sky._mvMood) {
    const ap = sky.apply.bind(sky), cc = new THREE.Color(); sky._mvMood = true;
    sky.apply = (...a) => { ap(...a); let best = null; for (const q of L0) if (q.mood && q.k > .001 && (!best || q.k > best.k)) best = q; if (!best || g.world.realm) return;
      const M = best.mood, k = best.k;
      sky.sun.intensity *= 1 - (1 - M.sun) * k; sky.hemi.intensity *= 1 - (1 - M.hemi) * k;
      if (M.sky) sky.hemi.color.lerp(cc.set(M.sky), M.skyK * k); if (M.sunC) sky.sun.color.lerp(cc.set(M.sunC), M.skyK * k);
      if (M.fog) { sky.fogColor.lerp(cc.set(M.fog), M.fogK * k); sky.scene.fog.color.copy(sky.fogColor); sky.scene.background.copy(sky.fogColor); }
      if (M.night) sky.night = Math.max(sky.night, M.night * k); };
  }
  g.updaters?.push({ fn: () => grade(g) });
  L0.base = base; L0.U = U; return L0;
}
function grade(g) {
  const L0 = grades(g), U = L0.U, t1 = g.time || 0; if (L0.t === t1) return; L0.t = t1;
  let best = null; for (const q of L0) { q.k += (q.near() - q.k) * .05; if (!best || q.k > best.k) best = q; }
  if (!U || !L0.base) return;
  for (const k of ['sat', 'con', 'expo']) if (typeof L0.base[k] === 'number') U[k].value = L0.base[k] * (1 + (best?.grade?.[k] || 0) * (best?.k || 0));
}
