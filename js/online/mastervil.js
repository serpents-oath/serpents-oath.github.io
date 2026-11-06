// BETA ONLINE, MOCKUPS ONLY (Roy 06.11: "every NPC who is a MASTER of a job (4 in all): it is a bit harsh that you just stuck
// them in the middle of nowhere. Make a real small village in a style of its own round each of them, with them in the middle
// of it, each in a different way: the archer by the targets, the warrior in a kind of arena, and so on; and real temples of
// their own, because they are MASTERS. Send me mockups and I will choose.")
// Phase 1: two or three concepts per master, built for real in the engine on the master's own hall site, behind a dev flag
// only: ?mode=online&play=1&mastervil=<job>:<A|B|C> (job: warrior, archer, rogue, mage). main.js imports this module only when
// that flag is in the address; nothing of it runs in normal play, and the live halls (jobplaces.js) are not changed.
//   what it does  the chosen hall's own build (jobplaces.js buildHall) is swapped for the concept's, the land under it is made
//                 flat a little wider (before the land streams), the hall's people stand where the concept puts them, and the
//                 master is posed the concept's way (on a throne, at the shooting line, on a ledge, kneeling at an altar...)
//   second pass   (Roy 06.11: "invest more in the graphics / detail / texture of all the areas around") the ground painted as
//                 the land's biomes (jobbiome.js mv) with laid flags, lanes, tufts, flowers, litter, puddles; the plain parts in
//                 the kit's textures (props.js texturize) and baked; dressing (props.js DRESS, yards with animals, offerings,
//                 laundry, ring walls / fences); fires glow and smoke; motes (dust, leaves, fireflies, embers, mist); a grade
//                 per place; statues baked with the static parts, critters batched (rigbatch) so the draw calls stay down
//   round 3       (Roy 06.11, round 2 review: "the wizard inside the building, and a random NPC in his village points you there")
//                 mage A and B: Circe keeps Hecate's basalt temple, inside (the game's temple interior, interiors.js keeper);
//                 its door is the quests' "where is she", and three villagers send V there (masterInside below)
//   round 4       (Roy 06.11: "every master needs an area of their own inside their village that looks like where they are
//                 now; the battle arena should be a map of its own") no master stands in the village: each keeps a map of their
//                 own (masterarea.js), entered by C.gate (or the mage's temple door); villagers point there (masterGuide)
//   not done yet  colliders are only the props' own (and the mage temples' and the gates'); no map/minimap change, no server positions, no paths for the people
//                 (that is phase 2, once Roy has chosen)
// g.masterVil.view(job, close) gives the screenshot harness a camera focus for the concept's overview / close shot.
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import * as PR from '../props.js';
import { animateRig, box, cyl, tcyl, ball, cone } from '../models.js';
import { animateCritter, makeDog, makeDeer, makeGoat, makeSheep, makeChicken } from '../bestiary.js';
import { makeGuard, makeVillager, makeAres, makeAthena, makeApollo, makeArtemis, makeHermes, makeHecate, makeTemplePriest } from '../cast.js';
import { PEOPLE, makeDummy, recolor } from './jobcast.js';
import { batchRig } from '../rigbatch.js';
import { jobBiomeHook } from './jobbiome.js';
import { t, NAMES } from '../i18n.js';
import { L } from '../text.js';
import { installMasterAreas, talkHere } from './masterarea.js';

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
      if (p.colliders && !o.noCol) { lay.updateMatrixWorld(true); cols.push(...PR.collidersToWorld(p, r)); }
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
    tufts(lx, lz, r0, r1, n, o = {}) { const cs = o.c || ['#5f8a3e', '#6f9a46', '#4f7a36', '#86a650']; for (let i = 0; i < n; i++) { const a = R() * TAU, r = r0 + Math.sqrt(R()) * (r1 - r0), x = lx + Math.cos(a) * r, z = lz + Math.sin(a) * r; if (o.not && o.not(x, z)) continue; const q = K.grp(x, z, R() * TAU), co = pick(cs), sc = (o.s || 1.35) * (.7 + R() * .6); for (let k = 0; k < 3; k++) { const b = cone(q, .05 * sc, .42 * sc, co, (k - 1) * .06 * sc, .2 * sc, 0, 3, { noShadow: true }); b.rotation.z = (k - 1) * .45; } if (o.flowers && R() < o.flowers) ball(q, .06, pick(o.fc || ['#e04848', '#f2e6c4', '#e8a33a', '#c25ad8', '#7ab0e8']), 0, .32 * sc, 0, 0, { noShadow: true }); } },
    flowers(lx, lz, r, n, fc) { const q = K.grp(lx, lz); for (let i = 0; i < Math.ceil(n / 6); i++) PR.DRESS.flowers(q, (R() - .5) * r * 2, (R() - .5) * r * 2, 6, R, fc); },
    litter(lx, lz, r, n, cs = ['#8a6a30', '#a8782e', '#6a5a2a', '#b08a3a']) { for (let i = 0; i < n; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * r, q = K.grp(lx + Math.cos(a) * rr, lz + Math.sin(a) * rr, R() * TAU); box(q, .16 + R() * .1, .02, .1, pick(cs), 0, .02, 0, { noShadow: true }); } },
    pebbles(lx, lz, r0, r1, n, cs = [PAL.rub, PAL.rub2, '#b0a690', PAL.rub3]) { for (let i = 0; i < n; i++) { const a = R() * TAU, r = r0 + R() * (r1 - r0), q = K.grp(lx + Math.cos(a) * r, lz + Math.sin(a) * r); ball(q, .1 + R() * .22, pick(cs), 0, .03, 0, 0).scale.set(1, .5 + R() * .3, 1.2); } },
    puddle(lx, lz, rx, rz, ry = 0) { const q = K.grp(lx, lz, ry); cyl(q, 1, .02, '#5a6a5a', 0, .015, 0, 12).scale.set(rx + .15, 1, rz + .15); cyl(q, 1, .025, '#7f97a8', 0, .025, 0, 12).scale.set(rx, 1, rz); box(q, rx * .5, .03, .06, '#c8dce8', -rx * .2, .03, -rz * .3, { noShadow: true }); },
    // a low dry-stone wall along layout points (gap: segments left open), its blocks each their own size and shade
    lowWall(pts, hgt = .9, o = {}) {
      for (let i = 0; i < pts.length - 1; i++) { if (o.gaps && o.gaps.includes(i)) continue; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L0 = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), n = Math.max(1, Math.round(L0 / .8));
        for (let k = 0; k < n; k++) { const t = (k + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, q = K.grp(x, z, ry + (R() - .5) * .1), hh = hgt * (.75 + R() * .35); box(q, .62, hh * .55, L0 / n + .06, pick(o.c || [PAL.rub, PAL.rub2, PAL.rub3]), 0, hh * .27, 0); box(q, .5, hh * .5, L0 / n * (.6 + R() * .4), pick(o.c || [PAL.rub, PAL.rub2, PAL.rub3]), (R() - .5) * .08, hh * .75, (R() - .5) * .2); if (R() < .18) box(q, .66, .06, .3 + R() * .4, '#6f8a4a', 0, hh + .02, (R() - .5) * .3); } }
    },
    fenceLine(pts, o = {}) { for (let i = 0; i < pts.length - 1; i++) { if (o.gaps && o.gaps.includes(i)) continue; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L0 = Math.hypot(bx - ax, bz - az); K.put(PR.makeFence(L0, i + 1), (ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az) + PI / 2, 1, { noCol: true }); } },
    treeRow(a, b, n, kind = 'cypress', sc = 1) { for (let i = 0; i < n; i++) { const t = n === 1 ? .5 : i / (n - 1); K.tree(a[0] + (b[0] - a[0]) * t + (R() - .5) * .6, a[1] + (b[1] - a[1]) * t + (R() - .5) * .6, sc * (.85 + R() * .3), kind); } },
    bushes(lx, lz, r, n, cs) { const q = K.grp(lx, lz); for (let i = 0; i < n; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * r; PR.DRESS.bush(q, Math.cos(a) * rr, 0, Math.sin(a) * rr, .6 + R() * .5, R, cs); } },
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
      rigs.push({ r, st: { moving: false, ...st }, pose: o.pose }); return r;
    },
    critter(make, lx, lz, ry = 0, o = {}) { const r = make(); if (o.tint) recolor(r, o.tint); try { batchRig(r); } catch { /* */ } const q = K.grp(lx, lz, ry, { dyn: true, dy: o.dy }); q.add(r.root); r.root.scale.multiplyScalar(o.s || 1); rigs.push({ r, critter: true }); return r; },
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
    done() {
      try { PR.texturize({ root: stat }, TEX, { min: .45 }); } catch (e) { console.warn('mastervil texturize', e); }
      PR.bake(stat, { keepGeo: true });
      for (const q of rigs) if (q.frozen) { animateRig(q.r, 1 / 60, q.st); if (q.pose) q.pose(q.r, 0); }
      lay.updateMatrixWorld(true); const v = new THREE.Vector3();
      for (const f of fires) { f.f.getWorldPosition(v); lamps.push({ x: v.x, y: v.y + .4, z: v.z, color: f.lamp, r: 14, i: 2.6, flicker: true }); f.w = v.clone(); }
      let tt = 0, sm = 0, smI = 0;
      return {
        root, colliders: cols, lamps,
        update: (dt, t0) => {
          tt += dt; for (const p of live) p.update(dt, t0);
          for (const f of fires) { const k = Math.sin(tt * 13 + f.ph) * .12 + Math.sin(tt * 7.3 + f.ph * 2) * .08; f.a.scale.set(1 + k, 1 + k * 1.6, 1 + k); f.b.scale.set(1 - k, 1 + k, 1 - k); f.c.rotation.y = tt * 3; f.gl.material.opacity = .45 + k * .6; }
          if ((sm -= dt) <= 0 && fires.length) { sm = .22; const f = fires[smI++ % fires.length]; if (f.smoke) g.fx?.spawn?.(new THREE.Vector3(f.w.x, f.w.y + .7, f.w.z), 1, { colors: ['#9a948c', '#b8b2a8', '#7a746c'], speed: .35, life: 2.6, gravity: -.55, size: .32, spread: .15 }); if (f.ember) g.fx?.spawn?.(new THREE.Vector3(f.w.x, f.w.y + .4, f.w.z), 1, { colors: ['#ffb04a', '#ff7a2a'], speed: 1, life: .9, gravity: -1.4, size: .07, spread: .2 }); }
          for (const m of motes) { const P = m.pts.geometry.attributes.position, A = P.array;
            for (let i = 0; i < m.seed.length; i++) { const sd = m.seed[i], ph = sd[3] + tt, j = i * 3;
              if (m.kind === 'leaf') { A[j + 1] -= dt * .5; A[j] += Math.sin(ph * 1.7) * dt * .6; A[j + 2] += Math.cos(ph * 1.3) * dt * .3; if (A[j + 1] < m.y0 - .2) { A[j + 1] = m.y1; A[j] = sd[0]; A[j + 2] = sd[2]; } }
              else if (m.kind === 'ember') { A[j + 1] += dt * .9; A[j] += Math.sin(ph * 3) * dt * .2; if (A[j + 1] > m.y1) { A[j + 1] = m.y0; A[j] = sd[0]; A[j + 2] = sd[2]; } }
              else { const amp = m.kind === 'fly' ? .9 : m.kind === 'mist' ? 1.5 : .6; A[j] = sd[0] + Math.sin(ph * .37 + i) * amp; A[j + 1] = sd[1] + Math.sin(ph * .51) * amp * .4; A[j + 2] = sd[2] + Math.cos(ph * .29 + i) * amp; } }
            P.needsUpdate = true; if (m.kind === 'fly') m.pts.material.opacity = .55 + Math.sin(tt * 2.3) * .3; }
          for (const q of rigs) { if (q.frozen) continue; if (q.critter) { animateCritter(q.r, dt, { moving: false }); continue; } animateRig(q.r, dt, q.st); if (q.pose) q.pose(q.r, tt); }
        },
      };
    },
  };
  return K;
}
// an arm raised (a spear up, a hand to the brow, a bow drawn): lies over animateRig's pose for that frame
const raise = (side, x = -2.6, z = 0) => (r) => { const a = r['arm' + side]; if (a) { a.rotation.x = x; a.rotation.z = z; } };
const both = (...fs) => (r, t) => fs.forEach((f) => f(r, t));

// ------------------------------------------------------------------------------------------- the concepts
// each: name (he/en, for the sheet), pad / clear (the flat land and the cleared ring, m), people {key: [x, z, ry]} (layout
// coordinates: +x screen right, +z toward the camera), build(K, h), view {x, z, k} (overview) and close {x, z, k}
const STONE = '#d6cdb8', STONE2 = '#c4bba6', SAND = '#d8c08a', SAND2 = '#cdb07a', BRONZE = '#b07a3a', RED = '#9e1b1b';
export const CONCEPTS = {
  warrior: {
    A: { he: 'זירת החול של ארס', en: 'The Sand Arena of Ares', pad: 30, clear: 40,
      gate: [0, -19.5, 0], // (round 4: the gate to the master's own map, masterarea.js)
      people: { enyo: [-13.5, -3, PI / 2], lykos: [14, 4, -PI / 2] },
      build(K) {
        // the arena: sand in a ring of stone, the stands rising on its far half in five rows
        K.wallRing(0, 2, 10.9, .9, STONE, 0, TAU, 32, { alt: STONE2, gap: (i) => i >= 7 && i <= 8 });
        for (let k = 0; k < 5; k++) K.wallRing(0, 2, 11.8 + k * 1.05, .55 + k * .5, k % 2 ? STONE : STONE2, PI + .25, TAU - .25, 22, { w: 1.1 });
        // the royal box at the top of the stands: a dais, two columns, the master's throne under an awning
        const bx = K.grp(0, -14.2); box(bx, 4.4, 2.9, 2.6, STONE2, 0, 1.45, 0); box(bx, 4.8, .2, 3, PAL.stone2, 0, 2.95, 0); box(bx, 3.6, .04, 2.2, RED, 0, 3.06, 0);
        for (const sx of [-1.9, 1.9]) { cyl(bx, .2, 3, STONE, sx, 4.4, -.9, 8); ball(bx, .3, BRONZE, sx, 6.1, -.9, 1); } box(bx, 4.4, .3, .4, STONE2, 0, 5.95, -.9);
        K.throne(0, -14.4, 0, STONE, BRONZE, { y: K.gy(0, -14.2) + 3.03 });
        for (const sx of [-3, 3]) K.banner(sx * 1.25, -14.6, RED, 2 + sx);
        // two hoplites sparring on the sand, racks of spears and shields at the gate, braziers round the ring
        K.fig(() => makeGuard(3, RED), -2.2, 3, PI / 2 - .2, { block: true });
        K.fig(() => makeGuard(5, RED), 1.6, 2.4, -PI / 2 - .2, {}, { pose: raise('R', -2.2) });
        K.put(makeDummy('war'), 5.5, -2.5, -.6, 1, { dyn: true });
        K.rack(-5.5, 12.6, .3); K.rack(5.5, 12.6, -.3);
        for (const a of [.35, PI - .35, PI / 2 - .55, PI / 2 + .55]) K.brazier(Math.cos(a) * 12, 2 + Math.sin(a) * 12, undefined, '#ff8a4a');
        // the temple of Ares on the left, facing the arena; the barracks and the armourer's forge on the right
        K.put(PR.makeTownTemple(4, RED), -21, -2, PI / 2, .9, { noCol: true });
        K.statue(makeAres, -14.5, 4, PI / 2, { s: 1.5, stone: '#b08a52', k: .65 });
        K.house(19, -7, -PI / 2, 2, 3, RED); K.house(21, 4, -PI / 2, 0, 5, RED);
        K.put(PR.makeForge(), 15, 12, -PI / 2 - .3, .9, { noCol: true });
        K.put(PR.makeTent(1), -16, 14, .7); K.put(PR.makeCampfire(), -11, 15);
        for (const [x, z] of [[-26, -14], [-27, 10], [26, -16], [25, 14], [-8, -21], [9, -21]]) K.tree(x, z, 1.1, 'cypress');
      },
      view: { x: 0, z: -1, k: 1.45 }, close: { x: 0, z: -13, k: .55 } },
    B: { he: 'הגימנסיון של אתנה', en: "Athena's Gymnasium", pad: 30, clear: 40,
      gate: [-20, 6, PI / 2], // (round 4: the gate to the master's own map, masterarea.js)
      people: { enyo: [-12.5, 8, PI / 2], lykos: [12.5, 9, -PI / 2] },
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
        for (let i = 0; i < 4; i++) K.put(makeDummy('war'), 8.5, -5 + i * 3, -PI / 2, 1, { dyn: true });
        K.rack(-8.5, -4, PI / 2); K.rack(-8.5, 1.5, PI / 2);
        for (let i = 0; i < 5; i++) { const q = K.grp(-7.5 + (i % 2) * .6, 6.5 + i * .7); ball(q, .28 + (i % 3) * .06, '#8a8478', 0, .22, 0, 0).scale.y = .7; }
        K.put(PR.makeFountain(2), 0, 13.5, 0, .8, { noCol: true });
        K.put(PR.makePropylaea(1), 0, 21, PI, .55, { noCol: true });
        for (const [x, z] of [[-24, -22], [24, -22], [-25, 14], [25, 14]]) K.tree(x, z, 1.1, 'olive');
      },
      view: { x: 0, z: -6, k: 1.6 }, close: { x: 0, z: -3, k: .62 } },
    C: { he: 'תל הנופלים של מרתון', en: 'The Mound of the Fallen', pad: 30, clear: 42,
      gate: [-11, -13, .7], // (round 4: the gate to the master's own map, masterarea.js)
      people: { enyo: [4.5, -9.5, -.6], lykos: [17, 9, -PI / 2] },
      build(K) {
        // the Soros at the back, a road of heroes' statues up to it, the great altar before it where the master kneels
        const sor = K.grp(0, -19); ball(sor, 1, '#5f6e3a', 0, 0, 0, 3).scale.set(9.5, 4.2, 9.5); ball(sor, 1, '#71813f', 0, .3, 0, 3).scale.set(7.2, 4.1, 7.2); ball(sor, 1, '#879a4f', 0, .6, 0, 3).scale.set(4.4, 3.9, 4.4);
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; box(sor, 1.1, .6, .55, i % 3 ? '#a59a82' : '#948a74', Math.cos(a) * 9.6, .25, Math.sin(a) * 9.6).rotation.y = -a; }
        K.put(PR.makeStele(3), 0, -19, 0, 1.4, { y: K.gy(0, -19) + 3.8, noCol: true });
        K.flags(0, 2, 4.4, 22, 0, { s: 1.1 }); for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) K.put(PR.makeStatueBase(i % 2 ? 0 : 3, 7 + i), sx * 3.6, 9 - i * 4.4, sx > 0 ? -PI / 2 : PI / 2, .7, { noCol: true });
        K.put(PR.makeAltar(4), 0, -6.5, 0, 1, { noCol: true });
        // the war camp round it: tents in rows, the long houses, a watchtower, a ring of spears
        for (let i = 0; i < 3; i++) { K.put(PR.makeTent(i), -13 - i * .6, -4 + i * 6, .3 + i * .2); K.put(PR.makeTent(i + 2), 12 + i * .6, -6 + i * 6, -.3 - i * .2); }
        K.banner(-9, 4, RED, 2); K.banner(9, 4, RED, 3); K.banner(-9, -8, RED, 4); K.banner(9, -8, RED, 5);
        K.house(-22, -6, PI / 2, 'farm', 2); K.put(PR.makeWatchtower(), 21, -14, -.4, 1, { noCol: true });
        K.put(PR.makeTownTemple(6, RED), 23, 6, -PI / 2, .8, { noCol: true });
        K.put(PR.makeCampfire(), -8, 12); K.rack(-14, 14, .5);
        for (let i = 0; i < 6; i++) K.fig(() => makeGuard(20 + i, RED), -6 + (i % 3) * 1.5, 15 + Math.floor(i / 3) * 1.6, PI, {});
        for (const [x, z] of [[-26, -20], [26, -24], [-26, 16], [-18, -24]]) K.tree(x, z, 1, 'olive');
      },
      view: { x: 0, z: -5, k: 1.5 }, close: { x: 0, z: -4.5, k: .55 } },
  },
  archer: {
    A: { he: 'המטווח של אפולו', en: "Apollo's Range", pad: 28, clear: 44,
      gate: [15, -7, 0], // (round 4: the gate to the master's own map, masterarea.js)
      people: { iphigenia: [-14, -8, PI / 2], teucer: [12.5, 12, -PI / 2] },
      build(K) {
        // the range: three lanes of trodden earth from the shooting line (near) to the targets and hay butts (far)
        const ln = K.grp(0, 11.5); box(ln, 15, .12, .5, '#efe8d6', 0, .06, 0);
        for (let i = 0; i < 8; i++) box(ln, .12, 1, .12, '#6a4a2a', -7 + i * 2, .5, .4); box(ln, 15, .08, .08, '#6a4a2a', 0, .95, .4);
        for (const [i, lx] of [-4.5, 0, 4.5].entries()) { K.hay(lx, -14.6, 0, 6); const tg = K.target(lx, -13, 0, 1.7); K.arrowsIn(tg, 0, 1.35, .12, 2 + i); }
        for (let i = 0; i < 2; i++) K.target(-2.25 + i * 4.5, -3, 0, 1.2);
        for (const sx of [-7.5, 7.5]) for (let i = 0; i < 9; i++) { const q = K.grp(sx, 10 - i * 3); box(q, .12, 1.1, .12, '#6a4a2a', 0, .55, 0); box(q, .08, .08, 3, '#6a4a2a', 0, .95, -1.5); if (i % 3 === 1) { const f = box(q, .04, .7, .5, '#3f6b3a', 0, 1.6, 0); cyl(q, .03, .9, '#6a4a2a', 0, 1.5, .25, 4); f.position.z = .5; } }
        K.put(PR.makeStoa(14, 6), -14, 4, PI / 2, .8, { noCol: true });
        // Atalanta at the line, drawing; two pupils beside her; Laelaps lying at her feet
        K.critter(makeDog, 1.3, 11.8, 2.2, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
        K.fig(() => makeVillager(4), -4.5, 12.2, PI, {}); K.fig(() => makeVillager(7), 4.5, 12.4, PI + .2, {});
        // the temple of Apollo up on the left, the watchtower right, the fletchers' huts and Teucer's shed near
        K.put(PR.makeTownTemple(3, '#e5b43a'), -21, -12, PI / 4, .9, { noCol: true });
        K.statue(makeApollo, -11, -15, PI / 4, { s: 1.5, stone: '#e5c46a', k: .55 });
        K.put(PR.makeWatchtower(), 14, -12, -.3, 1, { noCol: true });
        K.house(19, 2, -PI / 2, 'hut', 2); K.house(18, 10, -PI / 2 - .3, 'hut', 5); K.house(-18, 8, PI / 2, 'hut', 3);
        K.put(PR.makeCampfire(), -12, 13);
        for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, d = 26 + K.R() * 6; K.tree(Math.cos(a) * d, Math.sin(a) * d * .9, .9 + K.R() * .4, i % 3 ? 'oak' : 'cypress'); }
      },
      view: { x: -2, z: -2, k: 1.4 }, close: { x: 0, z: 6, k: .6 } },
    B: { he: 'כפר הצמרות של ארטמיס', en: "Artemis' Treetop Village", pad: 26, clear: 40,
      gate: [-6, 14, 0], // (round 4: the gate to the master's own map, masterarea.js)
      people: { iphigenia: [-5, -9, PI / 4], teucer: [10, 8, -PI / 2] },
      build(K) {
        // four great oaks, each with a round platform, ladders and rope bridges between them
        const T4 = [[-9, -3, 5.2], [0, -13, 6.4], [9.5, -4, 5.0], [2, 6, 4.2]];
        for (const [x, z, y] of T4) {
          const tr = K.grp(x, z); tcyl(tr, .8, 1.1, y + 3.2, '#5a4028', 0, (y + 3.2) / 2, 0, 9);
          for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .3; ball(tr, 1.9 + K.R() * .6, i % 2 ? '#3f6b3a' : '#4f7a42', Math.cos(a) * 4.4, y - 1.2 + K.R(), Math.sin(a) * 4.4, 1); } for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 1; ball(tr, 1.2, '#4f7a42', Math.cos(a) * 1.4, y + 3.4, Math.sin(a) * 1.4, 1); }
          cyl(tr, .12, 3, '#6a4a2a', 1.8, y + 1.5, -1.8, 5); const pn = box(tr, .05, .9, 1.4, '#d8dde3', 1.8, y + 2.6, -1.1);
          cyl(tr, 2.9, .24, '#7a5230', 0, y, 0, 14); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; cyl(tr, .05, .9, '#5e3d22', Math.cos(a) * 2.8, y + .55, Math.sin(a) * 2.8, 4); }
          for (let i = 0; i < Math.round(y / .5); i++) box(tr, .7, .06, .08, '#7a5230', 0, .45 + i * .5, 1.25).rotation.x = .12; for (const sx of [-.33, .33]) box(tr, .07, y, .07, '#5e3d22', sx, y / 2, 1.3);
          const hut = new THREE.Group(); hut.position.set(-1, y + .12, -.8); tr.add(hut); box(hut, 1.8, 1.4, 1.6, '#8a6a42', 0, .7, 0); cone(hut, 1.5, 1, '#c9ab6e', 0, 1.9, 0, 4).rotation.y = PI / 4;
        }
        const bridge = (a, b) => { const [x0, z0, y0] = a, [x1, z1, y1] = b, dx = x1 - x0, dz = z1 - z0, L0 = Math.hypot(dx, dz) - 5.6, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, q = K.grp(mx, mz, Math.atan2(dx, dz), { y: K.gy(x0, z0) + (y0 + y1) / 2 - .35 }); box(q, .9, .08, L0, '#8a6a42', 0, 0, 0).rotation.x = Math.atan2(y0 - y1, L0 + 5.6) * .6; for (const sx of [-.45, .45]) box(q, .03, .03, L0, '#c9ab6e', sx, .8, 0); };
        bridge(T4[0], T4[1]); bridge(T4[1], T4[2]); bridge(T4[0], T4[3]); bridge(T4[2], T4[3]);
        // Atalanta sits on the edge of the highest platform, her legs over the side; her hound waits below
        K.critter(makeDog, 1.6, -8.6, .4, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
        // the moon temple of Artemis in the open glade at the front-left, her silver statue, the spring, deer grazing
        K.put(PR.makeTownTemple(5, '#d8dde3'), -15, 12, PI * .75, .85, { noCol: true });
        K.statue(makeArtemis, -6, 13, PI * .9, { s: 1.5, stone: '#e8ecf0', k: .8 });
        K.put(PR.makeFountain(4), 8, 16, 0, .7, { noCol: true });
        for (let i = 0; i < 3; i++) K.critter(makeDeer, 13 - i * 3, 15 - i * 2.5, i * 1.3);
        for (let i = 0; i < 3; i++) K.target(15 + i * 2, -6 + i * 4, -PI / 2, .9);
        for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, d = 24 + K.R() * 8; K.tree(Math.cos(a) * d, Math.sin(a) * d, 1 + K.R() * .5, i % 4 ? 'oak' : 'cypress'); }
      },
      view: { x: 0, z: -1, k: 1.45 }, close: { x: 0, z: -10, k: .6, dy: 5 } },
    C: { he: 'אכסניית הציידים של אטלנטה', en: "Atalanta's Hunting Lodge", pad: 24, clear: 34,
      gate: [-12, -5, PI / 2], // (round 4: the gate to the master's own map, masterarea.js)
      people: { iphigenia: [9.5, -8.5, -.4], teucer: [-9.5, 6, PI / 2] },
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
        for (let i = 0; i < 3; i++) { const q = K.grp(-9 - i * 1.2, -4 + i * 2.8, PI / 2.2); for (const sx of [-1, 1]) cyl(q, .08, 2.2, '#5e3d22', sx, 1.1, 0, 4); box(q, 2.3, .08, .08, '#5e3d22', 0, 2.15, 0); box(q, 1.6, 1.4, .05, i % 2 ? '#a8784a' : '#8a5a34', 0, 1.3, 0); }
        const ken = K.grp(-10, -12, .4); box(ken, 3.4, 1.3, 2.2, '#7a5230', 0, .65, 0); cone(ken, 2.3, 1, '#8a6a42', 0, 1.8, 0, 4).rotation.y = PI / 4;
        for (let i = 0; i < 3; i++) K.critter(makeDog, -11.5 + i * 1.5, -9.8 + (i % 2) * .4, .3 + i, { tint: [['#c8955a', '#6a5a4a']] });
        for (let i = 0; i < 4; i++) { K.hay(13, -2 + i * 4, -PI / 2, 3); K.arrowsIn(K.target(12.2, -2 + i * 4, -PI / 2, 1.2), 0, 1.35, .12, 2); }
        K.put(PR.makeWatchtower(), -15, 9, .5, 1, { noCol: true });
        K.house(-4, 12, PI, 'hut', 6); K.house(5, 12.5, PI + .3, 'hut', 8); K.put(PR.makeCart(2), 9, 6, .4, 1, { noCol: true });
        for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, d = 21 + K.R() * 6; K.tree(Math.cos(a) * d, Math.sin(a) * d, 1 + K.R() * .5, i % 3 ? 'oak' : 'cypress'); }
      },
      view: { x: 0, z: -2, k: 1.2 }, close: { x: -1, z: 1, k: .5 } },
  },
  rogue: {
    A: { he: 'השוק השחור של הרמס', en: "Hermes' Black Market", pad: 15, clear: 30,
      gate: [-11, -5, PI / 2], // (round 4: the gate to the master's own map, masterarea.js)
      people: { agamede: [-6.5, 3, PI / 2], sinon: [6.5, 2.5, -PI / 2] },
      build(K, h) {
        // down in the pit: a ring of stalls under striped awnings, lanterns on poles, crates and amphorae of stolen goods
        K.flagRing(0, 0, 0, 6.2, { c: ['#7a6a52', '#6a5a46', '#8a7a5e', '#5e5040'], s: .8, miss: .16 });
        for (let i = 0; i < 6; i++) { const a = PI * .8 + i / 6 * PI * 1.4; K.stall(Math.cos(a) * 8.6, Math.sin(a) * 8.6, -a - PI / 2, i); }
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; K.torch(Math.cos(a) * 6, Math.sin(a) * 6, ['#a85cff', '#d8a8ff', '#ffffff'], 2); }
        for (let i = 0; i < 7; i++) K.put(PR.makeCrate(.45 + K.R() * .2), -2 + K.R() * 4, -2 + K.R() * 3, K.R() * 3, 1, { noCol: true });
        const dice = K.grp(2.5, 4); box(dice, 1.6, .08, 1, '#7a5230', 0, .8, 0); for (const [sx, sz] of [[-.7, -.4], [.7, -.4], [-.7, .4], [.7, .4]]) box(dice, .08, .8, .08, '#5e3d22', sx, .4, sz);
        K.fig(() => makeVillager(12), 2.5, 5.2, PI, { sit: false }); K.fig(() => makeVillager(15), 3.7, 3.2, -PI / 2, {});
        // up on the rim: the small dark temple of Hermes, two herms, the old olive press; a beam out over the pit, where
        // Autolycus sits with his legs swinging, watching the market below
        const rim = h.y + (h.sunk || 0);
        K.put(PR.makeTownTemple(7, '#5b3a5e'), 0, -21, 0, .75, { noCol: true, y: Math.max(rim, K.gy(0, -21)) });
        K.statue(makeHermes, -7, -15.5, PI / 8, { s: 1.4, stone: '#b8a890', k: .7, y: K.gy(-7, -15.5) });
        const bm = K.grp(4, -11, -.5, { y: rim }); box(bm, .35, .35, 7, '#4a3220', 0, .1, 2.6); for (const sx of [-.6, .6]) box(bm, .2, 1.2, .2, '#4a3220', sx, -.3, -.6);
        K.house(-14, -9, PI / 3, 1, 4, '#5b3a5e'); K.house(15, -6, -PI / 3, 0, 6, '#5b3a5e'); K.house(-16, 5, PI / 2, 'hut', 3);
        const ru = K.grp(0, 17, PI); box(ru, 6, 2.4, .5, '#b9b19f', 0, 1.2, -2.5); box(ru, .5, 1.8, 5, '#9d9686', -2.9, .9, 0); cyl(ru, 1.1, .45, '#8a8478', 0, .23, -.6, 14);
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + K.R() * .2, r0 = 13.5 + K.R() * 2.5; const q = K.grp(Math.cos(a) * r0, Math.sin(a) * r0); ball(q, 1 + K.R() * .8, i % 3 ? '#6a6458' : '#5a5448', 0, .2, 0, 0).scale.set(1, .8 + K.R() * .5, 1.2); }
      },
      view: { x: 0, z: -3, k: 1.25 }, close: { x: 2, z: -8, k: .55 } },
    B: { he: 'גגות הצללים ומקדש ניקס', en: 'The Shadow Roofs and Nyx', pad: 15, clear: 32,
      gate: [8, 16, 0], // (round 4: the gate to the master's own map, masterarea.js)
      people: { agamede: [-4.5, 5, PI * .75], sinon: [5, 6, -PI * .75] },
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
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .1, r0 = 19 + K.R() * 3; K.tree(Math.cos(a) * r0, Math.sin(a) * r0, .9 + K.R() * .3, i % 2 ? 'olive' : 'cypress'); }
      },
      view: { x: 0, z: -4, k: 1.3 }, close: { x: 4, z: -7, k: .6, dy: 3 } },
  },
  mage: {
    A: { he: 'מצפה הכוכבים בפרשת הדרכים', en: 'The Crossroads Observatory', pad: 28, clear: 38,
      temple: [-12, -12, PI / 4, .95], folk: [[2, 13, PI, 11], [-3, 4.5, 2.4, 23], [12, -1, -1.4, 37]], // (round 3: her temple, the folk who send V in)
      people: { sibyl: [-9, 2, PI / 2], telchis: [8.5, 9, -PI / 2], iaso: [15, -3, -PI / 2] },
      build(K) {
        // the three roads meeting in a round paved court; at its heart the Hekataion (the triple Hecate) where Circe stands
        for (const a of [PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3]) K.flags(Math.cos(a) * 15, Math.sin(a) * 15, 3.4, 15, -a + PI / 2, { c: [PAL.paveD, PAL.paveD2, '#9a95a2'], s: 1, miss: .1 });
        K.flagRing(0, 0, 1.4, 7.8, { c: [PAL.paveD, PAL.paveD2, '#9a95a2', '#8a8494'], s: 1 }); K.wallRing(0, 0, 8, .35, PAL.bas2, 0, TAU, 40, { w: .4, gap: (i) => [9, 10, 22, 23, 35, 36].includes(i % 40) });
        const hk = K.grp(0, 0); cyl(hk, 1.3, .5, '#403c49', 0, .25, 0, 12); cyl(hk, 1, .3, '#2f2d37', 0, .65, 0, 12);
        for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; hk.add(f); tcyl(f, .2, .3, 2.1, '#c8c4d0', 0, 1.85, .25, 7); ball(f, .18, '#d8d4e0', 0, 3.05, .27, 1); }
        for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3 + PI / 3; K.torch(Math.cos(a) * 3, Math.sin(a) * 3, ['#6a2aff', '#a66bff', '#f0e0ff'], 2.4); }
        // the observatory tower behind (a bronze armillary sphere on top), the basalt temple of Hecate on the left
        K.tower(9, -13, 3, 9, '#5a5664', { trim: '#403c49' });
        const ar = K.grp(9, -13, 0, { dyn: true, dy: 10.4 }); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.3, .07, 5, 22), new THREE.MeshToonMaterial({ color: '#d9a63a' })); t.rotation.set(i * .9, i * .6, 0); ar.add(t); } ball(ar, .35, '#a8e0ff', 0, 0, 0, 1);
        K.basalt(...this.temple); // (round 3: Circe keeps it, inside: masterInside below)
        // the white shrine of Asclepius on the right (Iaso's), its snake fountain; scroll stalls; the cauldron
        K.put(PR.makeShrine(5), 18, -6, -PI / 2, 1.3, { noCol: true }); K.put(PR.makeFountain(3), 16, 3, 0, .6, { noCol: true });
        const ca = K.grp(5, 6); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; box(ca, .06, .9, .06, '#3a3640', Math.cos(a) * .55, .45, Math.sin(a) * .55); } const bowl = ball(ca, .7, '#b0702f', 0, .9, 0, 1); bowl.scale.y = .6; cyl(ca, .62, .05, '#2a1840', 0, 1.2, 0, 14);
        const sv = K.grp(-12, 3, PI / 2); box(sv, 3, 2.4, .6, '#5e3d22', 0, 1.2, 0); for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) cyl(sv, .08, .5, k % 2 ? '#e7ddc4' : '#d8c8a0', -1.2 + k * .4, .5 + r * .55, .12, 6).rotation.z = PI / 2;
        K.house(-19, 9, PI / 2, 'cyc', 1); K.house(4, 17, PI, 'cyc', 3);
        for (let i = 0; i < 2; i++) K.critter(makeDog, -3.5 + i * 7, 4, PI + (i ? -.4 : .4), { tint: [['#c8955a', '#1e1a22'], ['#5a3e26', '#141018'], ['#efe6d6', '#2a2430']] });
        for (const [x, z] of [[-24, -2], [24, -16], [-6, -24], [22, 14], [-22, 18]]) K.tree(x, z, 1.1, 'cypress');
      },
      view: { x: 0, z: -3, k: 1.4 }, close: { x: 0, z: 1.5, k: .55 } },
    B: { he: 'מתחם האורקל והאסקלפיון', en: 'The Oracle and the Asklepieion', pad: 30, clear: 40,
      temple: [-15, -2, PI / 2, .85], folk: [[2.5, 13, PI, 11], [4, 4, -2.2, 23], [-7, 9, 2.6, 37]],
      people: { sibyl: [-5.5, -2, PI / 2], telchis: [-14, 12, PI / 2], iaso: [9.5, 1.5, -PI / 2] },
      build(K) {
        // the sacred court: Hecate's basalt temple on the left, Asclepius' white temple on the right, facing each other;
        // the incubation stoa at the back; in the middle the omphalos, where Circe sits on the oracle's tripod
        K.flags(0, 0, 31, 17, 0, { s: 1.2, miss: .05 });
        K.basalt(...this.temple); // (round 3: Circe keeps it, inside: masterInside below)
        K.put(PR.makeTownTemple(8, '#5a8a3a'), 15.5, -2, -PI / 2, .85, { noCol: true });
        K.put(PR.makeStoa(22, 5), 0, -15, 0, 1, { noCol: true });
        K.put(PR.makeOmphalos(), 0, -2, 0, 1, { noCol: true });
        const tp = K.grp(0, 2.2); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = tcyl(tp, .04, .04, 1, '#b07a3a', Math.cos(a) * .3, .5, Math.sin(a) * .3, 4); l.rotation.z = Math.cos(a) * .15; } tcyl(tp, .4, .3, .1, '#d9a63a', 0, .98, 0, 10);
        K.fig('iaso', 9.5, -2.5, -PI / 2, {}, { pose: raise('R', -1.2) });
        // the healer garden on the right: the snake fountain, stone beds of the sick, laurels; braziers each side
        K.put(PR.makeFountain(3), 9, 7, 0, .7, { noCol: true });
        for (let i = 0; i < 3; i++) { const q = K.grp(5 + i * 3, 12, 0); box(q, 1, .5, 2.1, '#dcd3c0', 0, .25, 0); box(q, .9, .1, .5, '#eee8d8', 0, .55, -.75); }
        K.fig(() => makeTemplePriest(13, '#7ab87a'), 14, 10, PI, {});
        for (const [x, c] of [[-4, ['#6a2aff', '#a66bff', '#f0e0ff']], [4, ['#ffd86a', '#fff1b0', '#ffffff']]]) { K.brazier(x, -6, c, c[1], 1.4); K.brazier(x, 6, c, c[1], 1.4); }
        K.put(PR.makePropylaea(2), 0, 16, PI, .6, { noCol: true });
        for (let i = 0; i < 6; i++) { K.tree(-24 + (i % 2) * 2, -14 + i * 5.5, 1, 'cypress'); K.tree(24 - (i % 2) * 2, -14 + i * 5.5, 1, 'olive'); }
      },
      view: { x: 0, z: -1, k: 1.45 }, close: { x: 0, z: 0, k: .55 } },
  },
};

// ------------------------------------------------------------------------------------------- the second pass: ground, dressing, air
// per concept: ground (jobbiome.js mv shapes, layout metres, later on top), grade (post: sat / con / expo, relative), dress(K)
const ring = (r, n, a0 = 0, a1 = TAU, cx = 0, cz = 0) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + (a1 - a0) * i / n) * r, cz + Math.sin(a0 + (a1 - a0) * i / n) * r]);
const GATE = (r, n, w = .35) => ring(r, n, PI / 2 + w, PI / 2 - w + TAU); // a ring wall open toward the camera (the way in)
const ROAD_IN = [[0, 12], [0, 22], [1, 34]];
const BLEND = (K, r0, r1, n, o) => K.tufts(0, 0, r0, r1, n, { flowers: .12, ...o }); // tufts and flowers where the site meets the land
export const DRESSUP = {
  'warrior:A': { yards: [['grove', -21, -19, .3], ['pen', 20, -19, -.4], ['garden', -22, 13, 1.2], ['coop', 20, 17, -.8]], wallR: 29, grade: { sat: .05, con: .05, expo: .02 },
    ground: [['p', [[0, 14], [-12, 13], [-14, 5]], 2, 'HEROES', .6], ['p', [[0, 14], [13, 12], [17, 5], [18, -7]], 2, 'HEROES', .6], ['p', [[-21, -11], [-21, -19]], 1.6, 'HEROES', .6], ['p', [[18, -10], [20, -19]], 1.6, 'HEROES', .6], ['c', 0, 2, 10.7, 'BEACH', .15], ['c', -21, -2, 10, 'HEROES', 1.4], ['c', 17, 3, 10, 'HEROES', 1.4], ['c', -13, 14, 5, 'HEROES', 1.2], ['p', ROAD_IN, 3.2, 'ROAD', .6], ['c', 0, 13.5, 3.2, 'ROAD', .5]],
    dress(K) {
      for (let i = 0; i < 9; i++) K.wallRing(0, 2, 2.5 + i * .9, .03, i % 2 ? '#cdb07a' : '#c4a670', PI + .3 + i * .1, TAU - .2 - i * .05, 20, { w: .12 }); // raked sand
      K.litter(0, 2, 9, 40, ['#c4a670', '#b8985e', '#d8c08a']); K.pebbles(0, 2, 9.4, 10.4, 30, ['#b8a888', '#a89878']);
      K.flags(0, 14.2, 4.4, 2.6, 0); K.stones(ROAD_IN, 3); K.lowWall(GATE(29, 40), .9); K.treeRow([-4, 16], [-4, 30], 5); K.treeRow([4, 16], [4, 30], 5);
      for (const a of [PI + .5, PI + 1.1, TAU - 1.1, TAU - .5]) K.banner(Math.cos(a) * 17.3, 2 + Math.sin(a) * 17.3, RED, 7 + a);
      for (const [x, z, ry, k] of [[-6, -9.6, .5, 1], [-3.2, -10.6, .2, 2], [5.5, -9.4, -.5, 1], [7.5, -8, -.7, 0]]) { const h0 = .55 + k * .5; K.fig(() => makeVillager(30 + x | 0), x, z, ry, { sit: true }, { y: K.gy(x, z) + h0 - .45 }); }
      K.amphorae(13, 9, 5); K.crates(17.5, 11, 4, .3); K.barrels(14.5, 15, 3); K.sacks(18, -11.5, 4); K.laundry([16, -1.5], [16, 1.5], 2); K.puddle(10, 17, 1.2, .7, .4);
      K.offerings(-13.3, 4, PI / 2, .7); K.brazier(-13.3, 1.8, undefined, '#ff8a4a'); K.flowers(-15, 9, 1.6, 18, ['#c94a3a', '#e8a33a']);
      K.bushes(-25, 0, 3, 5); K.bushes(24, -10, 3, 5); BLEND(K, 19, 34, 220); K.tufts(0, 2, 11.6, 13, 40, { not: (x, z) => z < 2 });
      K.motes('dust', 0, 2, 9, 40, { y0: .2, y1: 1.6 });
    } },
  'warrior:B': { yards: [['garden', -22, -21, .2], ['well', 22, -21, 0], ['grove', -23, 20, 0], ['wood', 22, 19, -.6]], wallR: 30, grade: { sat: .04, con: .04 },
    ground: [['p', [[0, 12], [-14, 12], [-22, 15]], 2, 'HEROES', .6], ['p', [[0, 12], [14, 12], [22, 17]], 2, 'HEROES', .6], ['p', [[-19, -9], [-22, -19]], 1.6, 'HEROES', .6], ['p', [[19, -9], [22, -19]], 1.6, 'HEROES', .6], ['r', 0, 1, 23, 19, 0, 'BEACH', .2], ['r', 0, -25, 15, 19, 0, 'ROCK', .8], ['p', [[0, 11], [0, 22], [1, 34]], 4, 'ROCK', .5], ['c', -21, 2, 5, 'GARDEN', 1.2], ['c', 21, 2, 5, 'GARDEN', 1.2]],
    dress(K) {
      K.flags(0, -8.4, 26, 2.4, 0); K.flags(-12.8, 1, 2.4, 18, 0); K.flags(12.8, 1, 2.4, 18, 0); K.flagRing(0, 13.5, 1.8, 3.8); K.flags(0, 27, 4, 12, 0, { s: 1.2 });
      K.litter(0, 1, 9, 50, ['#c4a670', '#b8985e', '#d8c08a']);
      K.treeRow([-21, -14], [-21, 14], 7, 'olive'); K.treeRow([21, -14], [21, 14], 7, 'olive'); K.treeRow([-8, -25], [-8, -32], 2); K.treeRow([8, -25], [8, -32], 2);
      for (const sx of [-1, 1]) { K.amphorae(sx * 14, -9.5, 5); K.put(PR.makeBench(2), sx * 10.6, 7, sx * -PI / 2, 1, { noCol: true }); K.fig(() => makeVillager(40 + sx), sx * 10.6, 7, sx * -PI / 2 + PI, { sit: true }, { y: K.gy(sx * 10.6, 7) + .05 }); }
      K.offerings(-5, -5.3, 0, .6); K.flowers(-3, -28, 2, 24); K.flowers(3, -28, 2, 24, ['#e8e0f0', '#7ab0e8']); K.bushes(-21, 2, 3, 6); K.bushes(21, 2, 3, 6, ['#5e8a46', '#6f9a4a', '#4f7a36']);
      K.lowWall(GATE(30, 44, .3), .8); K.puddle(4, 9, .8, .5); K.crates(-9.5, 9.5, 3); K.sacks(9.5, -6.5, 3);
      BLEND(K, 18, 34, 200, { not: (x, z) => Math.abs(x) < 13 && Math.abs(z - 1) < 11 }); K.motes('dust', 0, 1, 9, 40, { y0: .2, y1: 1.4 });
    } },
  'warrior:C': { yards: [['pen', -20, -18, .4], ['wood', 18, -21, -.3], ['well', -20, 14, 0], ['coop', 19, 18, -.5]], wallR: 28, grade: { sat: -.02, con: .06 },
    ground: [['p', [[0, 12], [-12, 10], [-20, 13]], 2, 'HEROES', .6], ['p', [[0, 12], [12, 10], [19, 16]], 2, 'HEROES', .6], ['p', [[-13, -2], [-20, -6], [-20, -16]], 1.8, 'HEROES', .6], ['p', [[13, -2], [21, -14], [18, -20]], 1.8, 'HEROES', .6], ['p', [[0, -9], [0, 14], [1, 34]], 5, 'ROCK', .4], ['c', -13, 2, 7, 'HEROES', 1.3], ['c', 13, 0, 7, 'HEROES', 1.3], ['r', -4.5, 16, 8, 5, 0, 'HEROES', .8], ['c', 23, 6, 7, 'ROCK', 1]],
    dress(K) {
      K.flowers(0, -10.8, 3, 40, ['#c94a3a', '#d8402a', '#e8d25a']); for (let i = 0; i < 10; i++) { const a = PI * 1.1 + i * .13, x = Math.cos(a) * 8.8, z = -19 + Math.sin(a) * 8.8; K.offerings(x, z + 1.6 * 0, -a - PI / 2, .3); }
      for (let i = 0; i < 12; i++) { const a = R0(i) * TAU, d = 4 + R0(i + 9) * 4, q = K.grp(Math.cos(a) * d, -19 + Math.sin(a) * d, R0(i + 3) * 3, { dy: 1.5 }); const sp = tcyl(q, .03, .03, 2, PAL.wood2, 0, 1, 0, 4); sp.rotation.x = (R0(i + 5) - .5) * .7; }
      for (const sx of [-1.8, 1.8]) K.offerings(sx, -4.2, 0, .3); K.brazier(-4.2, -9.5, undefined, '#ff8a4a'); K.brazier(4.2, -9.5, undefined, '#ff8a4a');
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const q = K.grp(sx * 4.6, 9 - i * 4.4 + .9, sx * .4); const d0 = cyl(q, .42, .06, '#1a1a1a', 0, .45, 0, 12); d0.rotation.x = 1.3; cyl(q, .44, .04, '#b07a3a', 0, .45, -.03, 12).rotation.x = 1.3; }
      K.amphorae(-15, -4, 4); K.sacks(-10, 6, 5); K.crates(12, 9, 4, -.4); K.barrels(15, -7, 4); K.laundry([-11, -1], [-11, 3], 1.9); K.put(PR.makeCart(1), 16, 12, -.6, 1, { noCol: true });
      K.put(PR.makeCampfire(), 12, 2); K.put(PR.makeCampfire(), -12, 8);
      K.fenceLine(GATE(28, 36, .25)); K.treeRow([-26, -10], [-26, 14], 5, 'cypress'); K.treeRow([26, -18], [26, -2], 3, 'cypress'); K.stones([[0, 13], [0, 22], [1, 34]], 4);
      BLEND(K, 18, 34, 220, { flowers: .2, fc: ['#c94a3a', '#d8402a', '#f2e6c4'] }); K.tufts(0, -19, 9.8, 11.5, 40); K.motes('dust', 0, 0, 14, 40, { y0: .2, y1: 2 });
    } },
  'archer:A': { yards: [['wood', 18, -4, -PI / 2], ['coop', 20, 14, -.6], ['garden', -20, 15, .8]], wallR: 25, grade: { sat: .06, con: .02, expo: .03 },
    ground: [['p', [[0, 14], [-12, 13], [-18, 8]], 2, 'HEROES', .6], ['p', [[0, 14], [12, 12], [18, 6], [18, 0]], 2, 'HEROES', .6], ['p', [[-8, 12], [-13, -6], [-19, -12]], 1.8, 'HEROES', .6], ['r', -4.5, -1, 2.6, 26, 0, 'HEROES', .25], ['r', 0, -1, 2.6, 26, 0, 'HEROES', .25], ['r', 4.5, -1, 2.6, 26, 0, 'HEROES', .25], ['r', 0, 12.2, 16, 2.6, 0, 'ROAD', .3], ['r', 0, -14.5, 16, 3, 0, 'HEROES', .4], ['p', ROAD_IN, 2.8, 'ROAD', .6], ['c', -19, -12, 9, 'ROCK', 1.1], ['c', 17, 6, 7, 'HEROES', 1.2], ['c', -14, 4, 6, 'ROAD', .8]],
    dress(K) {
      for (const lx of [-4.5, 0, 4.5]) K.flags(lx, -1, 2.6, 25, 0, { c: ['#a8905a', '#9a8250', '#b49a62', '#8a7448'], s: .75, miss: .22, moss: .2 });
      for (const lx of [-2.25, 2.25]) K.tufts(lx, -1, 0, 1.2, 50, { s: .9 }); K.litter(0, -1, 7, 30, ['#a8905a', '#8a7a4a']);
      for (const z of [6, 0, -6]) for (const lx of [-6.6, 6.6]) { const q = K.grp(lx, z); box(q, .14, .8, .14, PAL.stone2, 0, .4, 0); box(q, .18, .18, .02, '#3a3020', 0, .6, .08); }
      for (let i = 0; i < 14; i++) { const q = K.grp(-6 + K.R() * 12, -12 + K.R() * 4); K.arrowsIn(q, 0, .35, 0, 1); q.rotation.x = -1.2; }
      for (const lx of [-4.5, 0, 4.5]) { const b = K.barrels(lx + 1.2, 12.6, 1); K.arrowsIn(b, 0, 1.1, 0, 5); }
      K.put(PR.makeBench(3), -9.5, 13.5, PI, 1, { noCol: true }); K.crates(9.5, 13, 3); K.stones(ROAD_IN, 2.8);
      const ft = K.grp(14.5, 6, -PI / 2); box(ft, 2, .08, 1, PAL.wood3, 0, .8, 0); for (const [x, z] of [[-.9, -.4], [.9, -.4], [-.9, .4], [.9, .4]]) box(ft, .08, .8, .08, PAL.wood, x, .4, z); for (let i = 0; i < 10; i++) box(ft, .12, .02, .04, '#efe8d6', (K.R() - .5) * 1.6, .86, (K.R() - .5) * .7);
      K.fig(() => makeVillager(51), 15.5, 6.2, -PI / 2, {}); K.laundry([20, 6], [20, 9], 1.9); K.sacks(16.5, 0, 3);
      K.offerings(-11, -13.6, PI / 4, .5); K.flowers(-16, -6, 2.5, 30, ['#e5b43a', '#f2e6c4', '#e8a33a']); K.bushes(-25, -4, 3, 6); K.bushes(10, -16, 3, 5);
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, d = 27; K.litter(Math.cos(a) * d, Math.sin(a) * d * .9, 3, 12); }
      K.fenceLine(GATE(25, 32, .2)); BLEND(K, 16, 32, 240, { flowers: .18 }); K.motes('leaf', 0, -2, 22, 30, { y0: .2, y1: 6 }); K.motes('dust', 0, 0, 8, 25, { y0: .3, y1: 2 });
    } },
  'archer:B': { yards: [['wood', 13, -14, -.5], ['coop', 15, 8, -.4]], wallR: 24, tuftCs: ['#3f7a3a', '#4f8a3e', '#2f6a32'], grade: { sat: .08, con: .03, expo: .07 },
    ground: [['p', [[-9, -3], [0, -13], [9.5, -4], [2, 6], [-9, -3]], 2.4, 'HEROES', .5], ['p', [[2, 6], [-6, 12], [-14, 12]], 2.4, 'HEROES', .5], ['p', [[2, 6], [3, 20], [3, 34]], 2.4, 'ROAD', .6], ['c', 8, 16, 4.5, 'GARDEN', 1], ['c', -15, 12, 8, 'ROCK', 1.1]],
    dress(K) {
      for (const [x, z] of [[-9, -3], [0, -13], [9.5, -4], [2, 6]]) { K.litter(x, z, 4, 30); K.tufts(x, z, 1.4, 4, 24, { c: ['#3f7a3a', '#4f8a3e', '#2f6a32'], s: 1.6 }); K.crates(x + 1.6, z + 2.2, 2, .5); }
      K.litter(0, -2, 18, 140); K.tufts(0, -2, 6, 20, 120, { c: ['#3f7a3a', '#4f8a3e', '#2f6a32'], s: 1.5 }); K.bushes(-14, -10, 4, 7); K.bushes(15, 6, 4, 6); K.bushes(-2, 18, 3, 5);
      const lg = K.grp(-4, 3, .7); const l0 = cyl(lg, .35, 4.5, '#5a4028', 0, .35, 0, 8); l0.rotation.z = PI / 2; for (let i = 0; i < 4; i++) ball(lg, .1, '#d8c8a0', -1.5 + i, .7, .1, 0);
      for (let i = 0; i < 8; i++) { const q = K.grp(-12 + K.R() * 24, -16 + K.R() * 28); tcyl(q, .03, .04, .12, '#efe6d6', 0, .06, 0, 5); ball(q, .08, K.R() < .5 ? '#c94a3a' : '#d8a86a', 0, .14, 0, 0).scale.y = .5; } // mushrooms
      K.laundry([-6.5, -.5], [-1.5, 3.5], 2.3, ['#e8e0cc', '#3f6b3a', '#d8dde3']); K.offerings(-6, 14.1, PI * .9, .6); K.flowers(-12, 6, 2.5, 30, ['#f2efe6', '#d8dde3', '#c8a0d8']); K.flowers(8, 16, 2.5, 24);
      K.fig(() => makeVillager(61), 4, 9, PI, {}); K.stones([[2, 6], [3, 20], [3, 34]], 2.4);
      K.motes('fly', 0, -3, 16, 45, { y0: .6, y1: 4.5 }); K.motes('leaf', 0, -3, 18, 40, { y0: .2, y1: 9 }); BLEND(K, 18, 30, 140, { c: ['#3f7a3a', '#4f8a3e', '#2f6a32'] });
    } },
  'archer:C': { yards: [['pen', 5, 10, PI], ['coop', -14, 1, PI / 2]], wallR: 19, grade: { sat: .06, expo: .05 },
    ground: [['p', [[0, 0], [-10, -3], [-10, -10]], 1.8, 'HEROES', .6], ['p', [[0, 0], [9, -6], [12, -12]], 1.8, 'HEROES', .6], ['p', [[0, 4], [-4, 11]], 1.6, 'HEROES', .6], ['p', [[0, 4], [5, 11]], 1.6, 'HEROES', .6], ['c', 0, 0, 7, 'HEROES', 1], ['c', -3, -12, 8, 'HEROES', 1.2], ['r', 13, 4, 4, 17, 0, 'HEROES', .6], ['p', [[0, 7], [0, 20], [1, 34]], 2.6, 'ROAD', .6], ['c', 12, -15, 6, 'ROCK', 1], ['c', -12, -3, 4, 'HEROES', 1]],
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
      K.fenceLine(GATE(19, 28, .2)); BLEND(K, 9, 26, 220, { flowers: .15 }); K.motes('leaf', 0, 0, 20, 30, { y0: .2, y1: 7 }); K.motes('ember', 0, 0, .6, 12, { y0: .4, y1: 3.5 });
    } },
  'rogue:A': { yards: [['well', -13, 10, .5], ['coop', 14, 9, -.5], ['wood', -12, -14, .7]], wallR: 20, tuftCs: ['#6a7a3a', '#7a8a46', '#5a6a32'], bushCs: ['#4f6a3a', '#5e7a40', '#6a7a46'], grade: { sat: -.04, con: .08, expo: -.02 },
    ground: [['p', [[0, -13], [0, -20]], 1.8, 'ROAD', .6], ['p', [[-9, -12], [-14, -9]], 1.6, 'HEROES', .6], ['p', [[9, -12], [15, -6]], 1.6, 'HEROES', .6], ['c', 0, -20, 6.5, 'ROCK', 1], ['p', [[0, 13], [0, 22], [2, 34]], 2.4, 'ROAD', .6], ['c', -14, -9, 5, 'HEROES', 1.2], ['c', 15, -6, 5, 'HEROES', 1.2]],
    dress(K, h) {
      for (let i = 0; i < 6; i++) { const a = PI * .8 + i / 6 * PI * 1.4, x = Math.cos(a) * 6.6, z = Math.sin(a) * 6.6, q = K.grp(x, z, -a - PI / 2); box(q, 2, .03, 1.2, ['#8a2a3a', '#2a4a7a', '#7a5a2a', '#4a2a5a'][i % 4], 0, .02, 0); box(q, 1.6, .035, .8, ['#c9a03a', '#d8c8a0', '#c94a3a'][i % 3], 0, .03, 0); K.amphorae(Math.cos(a) * 10, Math.sin(a) * 10, 3, -a); if (i % 2) K.sacks(Math.cos(a + .25) * 9.6, Math.sin(a + .25) * 9.6, 3, -a); else K.crates(Math.cos(a + .25) * 9.8, Math.sin(a + .25) * 9.8, 2, -a); }
      for (let i = 0; i < 3; i++) { const a = i / 3 * PI + .4; K.laundry([Math.cos(a) * 9, Math.sin(a) * 9], [Math.cos(a + PI) * 9, Math.sin(a + PI) * 9], 3.2, ['#8a2a3a', '#c9a03a', '#2a4a7a', '#4a2a5a']); }
      const cage = K.grp(-3.5, 2.5); box(cage, .7, .05, .7, PAL.wood, 0, .6, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cyl(cage, .015, .8, '#b07a3a', Math.cos(a) * .3, 1, Math.sin(a) * .3, 3); } ball(cage, .12, '#3a6ab0', 0, .75, 0, 0);
      for (let i = 0; i < 6; i++) { const q = K.grp(-.6 + i * .25, 12.5 - i * .9, 0, { dy: -i * .7 }); box(q, 1.6, .25, .8, PAL.rub, 0, .1, 0); } // steps down the pit's mouth
      K.puddle(-2, -4.5, .9, .6); K.pebbles(0, 0, 11, 13.5, 40); K.litter(0, 0, 10, 40, ['#5e5040', '#7a6a52', '#c9a03a']);
      K.offerings(-7, -14.2, PI / 8, .6); K.bushes(-10, -17, 3, 5, ['#4f6a3a', '#5e7a40']); K.bushes(10, -15, 3, 5, ['#4f6a3a', '#5e7a40']);
      K.fig(() => makeVillager(81), -4.8, -3, .6, {}); K.fig(() => makeVillager(84), 4.5, -4.5, -1, {});
      K.lowWall(GATE(20, 32, .25), .8, { c: ['#7a7468', '#6a6458', '#8a8478'] }); BLEND(K, 15, 28, 180, { c: ['#6a7a3a', '#7a8a46', '#5a6a32'], flowers: .05 });
      K.motes('dust', 0, 0, 9, 40, { y0: .2, y1: 2.5, color: '#e8d0a0' }); K.motes('mist', 0, 0, 8, 16, { y0: .1, y1: .8, color: '#c8a0e8', op: .1 });
    } },
  'rogue:B': { yards: [['coop', -13, 13, .4], ['wood', 15, -12, -.6]], wallR: 21, tuftCs: ['#5a6a3a', '#4a5a32'], bushCs: ['#3f5a3a', '#4a6a40', '#3a4a32'], grade: { sat: -.06, con: .1, expo: -.05 },
    ground: [['c', 0, 0, 12.8, 'HEROES', .8], ['c', 0, 0, 9.2, 'DARK', .4], ['p', [[0, 9], [0, 20], [2, 34]], 2.6, 'ROAD', .5]],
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
    } },
  'mage:A': { yards: [['garden', 19, 9, -PI / 2], ['grove', -19, -20, .3], ['coop', -21, 14, .5]], wallR: 26, grade: { sat: .02, con: .06, expo: -.01 },
    ground: [['p', [[-5, 3], [-12, 3], [-19, 9]], 1.8, 'HEROES', .6], ['p', [[6, 1], [16, 3], [18, -6]], 1.8, 'HEROES', .6], ['c', 0, 0, 8.2, 'ROCK', .3], ...[PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3].map((a) => ['p', [[Math.cos(a) * 7, Math.sin(a) * 7], [Math.cos(a) * 30, Math.sin(a) * 30]], 3.6, 'ROCK', .3]), ['c', 17, -2, 6, 'GARDEN', 1.2], ['c', -12, -12, 9, 'ROCK', 1], ['c', 9, -13, 5, 'ROCK', 1]],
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
  'mage:B': { yards: [['garden', -21, 13, .3], ['grove', 21, 16, 0], ['well', -21, -14, 0]], wallR: 25, grade: { sat: .03, con: .05 },
    ground: [['p', [[0, 16], [-12, 14], [-21, 13]], 1.8, 'HEROES', .6], ['p', [[0, 16], [12, 15], [21, 16]], 1.8, 'HEROES', .6], ['r', 0, 0, 32, 18, 0, 'ROCK', .5], ['p', [[0, 17], [0, 24], [1, 34]], 4, 'ROCK', .5], ['r', 8, 11, 12, 6, 0, 'GARDEN', .8], ['c', -15, -2, 8, 'ROCK', 1]],
    dress(K) {
      for (const [x, k] of [[-10, 3], [-6, 1], [6, 2], [10, 0]]) K.put(PR.makeStatueBase(k, 20 + x), x, -10.5, 0, .55, { noCol: true });
      for (let i = 0; i < 8; i++) K.offerings(-9 + i * 2.6, -11.8, 0, .25);
      K.bushes(8, 11, 5, 9, ['#4f7a42', '#5e8a46', '#3f6b3a']); K.flowers(10, 9, 4, 50, ['#f2efe6', '#fff1b0', '#9fe8b0', '#e8b8d8']); K.puddle(-5, 6, .8, .5);
      const sn = K.grp(9, 7.2); for (let i = 0; i < 9; i++) ball(sn, .06, '#4a9a5a', Math.sin(i * .8) * .4, .1, -1 + i * .2, 0);
      K.amphorae(-12, 7, 5); K.crates(13, -9, 3); K.sacks(-13, -9, 3); K.put(PR.makeBench(4), -5, 7, PI, 1, { noCol: true });
      K.fig(() => makeVillager(101), -5, 7, 0, { sit: true }, { y: K.gy(-5, 7) + .05 }); K.fig(() => makeTemplePriest(4, '#a66bff'), -9, 1, PI / 2, {});
      for (let i = 0; i < 10; i++) { const q = K.grp(-3 + (i % 5) * 1.5, 6.5 + Math.floor(i / 5) * 1.5); tcyl(q, .05, .05, .22, '#efe8d6', 0, .11, 0, 5); }
      K.lowWall([[-17, -9], [-17, 9]], .8); K.lowWall([[17, -9], [17, 9]], .8); K.treeRow([-8, 20], [-8, 30], 4); K.treeRow([8, 20], [8, 30], 4);
      BLEND(K, 15, 30, 200, { not: (x, z) => Math.abs(x) < 16 && Math.abs(z) < 9.5 }); K.motes('fly', 0, 0, 14, 40, { y0: .6, y1: 4, color: '#fff1b0' }); K.motes('mist', 0, -2, 3, 14, { y0: .2, y1: 1.6, color: '#c8a0ff', op: .14 });
    } },
};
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
// an entrance in the village (C.temple: the basalt temple's door; C.gate: a gate of the master's colours, layout x, z, ry).
// The master's hall NPC stays hidden outside and every "where is the master" (the quests' arrow and map goal: ctx.npcPos)
// answers with the entrance. A few villagers (C.folk: x, z, ry, seed, or FOLK0) say so when asked (he/en/es; Hebrew by the
// master's own gender), turn to the entrance and point at it, and V's goal arrow (questarrow.js through marks.js GoalMark, and
// the map's goal) stands on the entrance until she reaches it.
const FOLK_N = { f: [L('פידרה', 'Phaedra', 'Fedra'), L('תאליה', 'Thaleia', 'Talía'), L('מירטו', 'Myrto', 'Mirto')], m: [L('ניקיאס', 'Nikias', 'Nicias'), L('דמון', 'Damon', 'Damón'), L('לאון', 'Leon', 'León')] };
const FOLK0 = [[2.5, 13, PI, 11], [-6, 6, 1.2, 23], [7, 2, -1.6, 37]];
// where each master is, in the villagers' words: "in" (she is ... / she sees pupils only ...) and "go" (the way in)
export const PLACE = {
  warrior: { in: L('בזירה של מרתון', 'in the arena of Marathon', 'en la arena de Maratón'), go: L('עברי בשער, שם', 'go through the gate, there', 'cruza el portón, allí'), gate: L('השער', 'gate', 'El portón') },
  archer: { in: L('במטווח שבחורשה', 'at the range in the grove', 'en el campo de tiro del bosque'), go: L('עברי בשער, שם', 'go through the gate, there', 'cruza el portón, allí'), gate: L('השער', 'gate', 'El portón') },
  rogue: { in: L('למטה, במאורה', 'down in the den', 'abajo, en la guarida'), go: L('עברי בשער, שם', 'go through the gate, there', 'cruza el portón, allí'), gate: L('השער', 'gate', 'El portón') },
  mage: { in: L('בפנים, במקדש השחור של הקטה', "inside, in Hecate's black temple", 'dentro, en el templo negro de Hécate'), go: L('היכנסי בדלת של המקדש, שם, בין העמודים', 'go in by the temple door, there, between the columns', 'entra por la puerta del templo, allí, entre las columnas'), gate: L('הדלת', 'door', 'La puerta') },
};
const FOLK_LINES = [
  (n, f, P) => L(`מחפשת את ${n.he}? ${f ? 'היא' : 'הוא'} ${P.in.he}. ${P.gate.he} שם, רואה?`, `Looking for ${n.en}? ${f ? 'She' : 'He'} is ${P.in.en}. The ${P.gate.en} is over there, see?`, `¿Buscas a ${n.es}? Está ${P.in.es}. ${P.gate.es} está allí, ¿ves?`),
  (n, f, P) => L(`${n.he} כמעט לא ${f ? 'יוצאת' : 'יוצא'} משם. ${f ? 'היא מקבלת' : 'הוא מקבל'} תלמידים רק ${P.in.he}.`, `${n.en} hardly ever comes out. ${f ? 'She sees' : 'He sees'} pupils only ${P.in.en}.`, `${n.es} casi nunca sale de allí. Solo recibe a sus alumnos ${P.in.es}.`),
  (n, f, P) => L(`לא כאן בחוץ. ${n.he} מחכה לך ${P.in.he}: ${P.go.he}.`, `Not out here. ${n.en} waits for you ${P.in.en}: ${P.go.en}.`, `Aquí fuera no. ${n.es} te espera ${P.in.es}: ${P.go.es}.`),
];
const GATE_C = { warrior: ['#9e1b1b', '#b07a3a', '#ff8a4a'], archer: ['#3f7a3a', '#d8dde3', '#c8e8ff'], rogue: ['#4a3a5a', '#b07a3a', '#c88aff'] };
function masterGuide(g, C, h, job, key, P) {
  const c = Math.cos(VIEW), s = Math.sin(VIEW), W = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c });
  const PL = PLACE[job], master = P.list.find((q) => q.key === key && q.hall === h), name = () => { const n = PEOPLE[key].n; return { he: n.he, en: n.en, es: n.es || n.en }; };
  let fem = null; const female = () => { if (fem == null) { try { const r = PEOPLE[key].make(); fem = !!(r.s?.female || r.info?.female); } catch { fem = true; } } return fem; }; // (Circe she; Damnameneus of masterlooks he)
  // the entrance: the basalt temple's door (mage), or the gate (layout x, z, ry: its front faces ry)
  let dl, face, enter, label;
  if (C.temple) {
    const [tx, tz, ry, sc] = C.temple; dl = { x: tx + Math.sin(ry) * 5.75 * sc, z: tz + Math.cos(ry) * 5.75 * sc }; face = ry + VIEW;
    const door = W(dl.x, dl.z);
    // the cult image inside: the triple Hecate of the court, in the interior's marble
    const statue = () => { const q = new THREE.Group(); cyl(q, .9, .4, '#5a5664', 0, .2, 0, 12); for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; q.add(f); tcyl(f, .32, .48, 3.2, '#e2dcea', 0, 2, .38, 8); ball(f, .3, '#ece6f2', 0, 3.85, .4, 1); cone(f, .14, .5, '#d9a63a', .45, 2.6, .55, 5); } return { root: q }; };
    const npc = { key, role: 'job_master', anim: { moving: false }, get talking() { return !!master?.busy; }, onTalk: () => master && talkHere(P, master, g.world.realm?.priest) };
    enter = () => g.interiors?.enterTemple({ id: 'mastervil_' + key + '_' + h.id, name: L('מקדש הקטה', 'The Temple of Hecate', 'El templo de Hécate'), sub: L('המורה מחכה בפנים', 'The master waits inside', 'El maestro espera dentro'),
      x: door.x, z: door.z, face, seed: 7, tint: '#7a4ad8', priest: npc, keeper: () => PEOPLE[key].make(), keeperAt: { x: 0, z: -4.6 }, statue });
    label = L('להיכנס למקדש של הקטה', 'Enter the temple of Hecate', 'Entrar en el templo de Hécate');
  } else {
    const [gx, gz, ry] = C.gate || [-20, -3, PI / 2]; dl = { x: gx + Math.sin(ry) * 1.6, z: gz + Math.cos(ry) * 1.6 }; face = ry + VIEW;
    const at = W(dl.x, dl.z);
    enter = () => g.masterAreas?.enter(key, { x: at.x, z: at.z, face });
    label = L('לעבור בשער', 'Go through the gate', 'Cruzar el portón');
  }
  const door = W(dl.x, dl.z);
  // the quests' "where is the master": the entrance while the master keeps that place (People.posOf answers null for a hidden one)
  const pos0 = P.posOf.bind(P); P.posOf = (k) => (k === key ? { x: door.x, z: door.z } : pos0(k));
  g.addInteract({ pos: { x: door.x, z: door.z }, r: 2.6, h: 3.4, kind: 'quiet', label, cond: () => !g.world.realm && !g.cutscene, onUse: () => enter() });
  // V's goal arrow on the entrance once a villager has sent her there, gone when she reaches it (or goes in)
  const goal = { x: door.x, z: door.z }; let goalOn = false;
  g.updaters?.push({ fn: () => { if (!goalOn) return; const p = g.player?.pos; if (g.markTarget !== goal) { goalOn = false; return; } if (g.world.realm || p && Math.hypot(p.x - goal.x, p.z - goal.z) < 3) { g.markTarget = null; goalOn = false; } } });
  // the folk: built with the village (rigs in the kit), asked through the game's talk (interact + S.say), pointing while they say it
  const folk = (C.folk || FOLK0).map(([lx, lz, ry0, seed], i) => ({ i, lx, lz, ry0, seed, rig: null, key: 'mv_folk_' + i, wp: W(lx, lz), point: 0 }));
  const nm = (F) => t(NAMES[F.key]?.n || L('', ''));
  for (const F of folk) {
    F.it = g.addInteract({ pos: { x: F.wp.x, z: F.wp.z }, r: 2.4, h: 2.4, kind: 'social', label: () => t(L(`לדבר עם ${nm(F)}`, `Talk to ${nm(F)}`, `Hablar con ${nm(F)}`)), cond: () => !!F.rig && !g.world.realm && !g.cutscene && !F.busy,
      onUse: async () => {
        F.busy = true; F.point = 1;
        try { g.speakers[F.key] = F.rig; await g.S.say(F.key, FOLK_LINES[F.i % FOLK_LINES.length](name(), female(), PL)); if (!g.markTarget || g.markTarget === goal) { g.markTarget = goal; goalOn = true; } }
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
        // the gate: two posts and a lintel in the master's colours, a glowing way through, banners, a torch each side
        const [gx, gz, ry] = C.gate || [-20, -3, PI / 2], [c0, c1, glow] = GATE_C[job] || GATE_C.warrior, q = K.grp(gx, gz, ry);
        for (const sx of [-1.5, 1.5]) { box(q, .6, .3, .6, PAL.rub2, sx, .15, 0); box(q, .45, 3.4, .45, PAL.stone, sx, 1.85, 0); box(q, .7, .3, .55, c1, sx, 3.6, 0); box(q, .9, 1.6, .04, c0, sx, 2.2, .26); }
        box(q, 3.9, .45, .6, PAL.stone, 0, 3.9, 0); box(q, 3.2, .18, .62, c1, 0, 3.6, 0);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.2), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: .26, side: THREE.DoubleSide, depthWrite: false })); pl.position.set(0, 1.7, 0); const dq = K.grp(gx, gz, ry, { dyn: true }); dq.add(pl);
        for (const sx of [-2.4, 2.4]) K.torch(gx + Math.cos(ry) * sx + Math.sin(ry) * .6, gz - Math.sin(ry) * sx + Math.cos(ry) * .6, undefined, 2);
        K.flags(gx + Math.sin(ry) * 2.4, gz + Math.cos(ry) * 2.4, 3.2, 3, ry, { s: .9, miss: .05 });
        for (const sx of [-1.5, 1.5]) { const w = W(gx + Math.cos(ry) * sx, gz - Math.sin(ry) * sx); K.cols.push({ type: 'circle', x: w.x, z: w.z, r: .45 }); }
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
const R0 = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------------------------------- the dev hook
// main.js, online and only with ?mastervil=<job>:<letter>, after installJobPlaces and before the land streams
export function installMasterVillages(g, spec) {
  const [job0, letter0] = String(spec || '').split(':'), job = job0 === 'wizard' ? 'mage' : job0, letter = (letter0 || 'A').toUpperCase();
  const C = CONCEPTS[job]?.[letter], JP = g.jobPlaces; if (!C || !JP) { console.warn('mastervil: no such concept', spec); return null; }
  const h = JP.HALLS[HALL_OF[job]];
  // the land: flat a little wider than the hall's own pad (the den keeps its pit), the trees and the grass kept off
  if (!h.sunk) T.addFlat(h.x, h.z, C.pad, 14, h.y);
  g.world.chunks.reserve(h.x, h.z, C.clear); g.claims.push({ x: h.x, z: h.z, r: C.clear + 6 });
  // the hall's own build swapped for the concept's
  const f = g.world.features.find((q) => q.id === 'jobhall_' + h.id);
  const D = DRESSUP[job + ':' + letter] || {}, c0 = Math.cos(VIEW), s0 = Math.sin(VIEW);
  // the ground painted as biomes (jobbiome.js mv), the hook rebuilt with the halls' own numbers plus this layout's shapes
  if (D.ground) { const wr = D.wallR || 26, vary = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3, rr = wr * (.55 + (i % 3) * .17); vary.push(['c', Math.cos(a) * rr, Math.sin(a) * rr, 3.5 + (i % 4), D.vary?.[i % (D.vary.length)] || ['SCRUB', 'GARDEN', 'OLIVE'][i % 3], 1.6]); } D.ground = [...vary, ...D.ground]; }
  if (D.ground) { const H = JP.HALLS, G = H.grove, M = H.marathon, HK = H.hecate, DN = H.den; const spec = { G: { x: G.x, z: G.z, clear: G.clear }, M: { x: M.x, z: M.z }, garden: { x: HK.x + 17, z: HK.z + 9 }, DN: { x: DN.x, z: DN.z, pad: DN.pad }, HK: { x: HK.x, z: HK.z }, mv: { x: h.x, z: h.z, c: c0, s: s0, shapes: D.ground } }; T.setBiomeHook(jobBiomeHook(spec), { mod: 'jobbiome', spec }); }
  // rounds 3-4 (Roy 06.11): the master keeps a place of their own (masterarea.js), the village points the way (masterGuide above)
  installMasterAreas(g, JP);
  const IN = masterGuide(g, C, h, job, MASTER[job], JP.people);
  const build = () => { const K = kit(g, h); C.build(K, h); D.dress?.(K, h); IN?.build(K); surround(K, C, D); const b = K.done(), up = b.update; b.update = (dt, t0) => { up(dt, t0); grade(); }; return b; };
  // a touch of the place's own grade while the camera is on it (post: saturation, contrast, exposure), eased in and out
  const U = g.R?.post?.uniforms, base = U && { sat: U.sat.value, con: U.con.value, expo: U.expo.value }; let gk = 0;
  const grade = () => { if (!U || !D.grade) return; const f = g.cam?.focus || g.player?.pos, d = f ? Math.hypot(f.x - h.x, f.z - h.z) : 1e9, want = d < 70 ? 1 : d < 110 ? 1 - (d - 70) / 40 : 0; gk += (want - gk) * .05; for (const k of ['sat', 'con', 'expo']) if (typeof base[k] === 'number' && D.grade[k]) U[k].value = base[k] * (1 + D.grade[k] * gk); };
  if (f) { if (f.built) g.world.unbuild(f); f.build = build; f.r = Math.max(f.r, 260); }
  // the hall's people: the master is the concept's own (posed); the others stand where it says, the rest stay away
  const c = Math.cos(VIEW), s = Math.sin(VIEW);
  for (const p of JP.people.list) {
    if (p.hall !== h) continue;
    const at = C.people[p.key];
    if (!at || p.key === MASTER[job] || p.key === 'circe' || p.key === 'iaso' && C.people.iaso == null) { p.on = () => false; continue; }
    if (job === 'mage' && p.key === 'iaso' && letter === 'B') { p.on = () => false; continue; } // (B poses her itself)
    const [lx, lz, ry] = at; p.x = h.x + lx * c + lz * s; p.z = h.z - lx * s + lz * c; p.pos.x = p.x; p.pos.z = p.z; p.ry = ry + VIEW;
  }
  const view = (j, close) => { const V = (close ? C.close : C.view) || C.view, w = { x: h.x + V.x * c + V.z * s, z: h.z - V.x * s + V.z * c }; const o = { x: h.x + 34 * s, z: h.z + 34 * c }; return { x: w.x, z: w.z, k: V.k * (close ? 1.3 : 1.75), dy: V.dy || 0, pitch: V.pitch ?? (close ? .7 : undefined), at: [o.x, o.z] }; }; // (she waits off to the camera's side, out of every roof's cut-away)
  g.masterVil = { job, letter, concept: C, hall: h, view, inside: IN };
  return g.masterVil;
}
