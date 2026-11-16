// SKILLS V4, batch 7: wizard job 1 (shared) + damage jobs 2-3. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-120 SKL-121 SKL-122 SKL-123 SKL-124 SKL-125 SKL-127 SKL-128 SKL-129 SKL-130 SKL-131 SKL-132 SKL-133 SKL-134 SKL-135 SKL-136 SKL-137 SKL-138 SKL-139 SKL-140 SKL-141 SKL-142 SKL-143
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11 (the master's Hebrew line is each skill's brief; "every skill its own animation, speaking the game's language,
// impressive and exact; mind the optimisation"). Roy on the wizard: job 1 is common to both callings (damage and support), then
// they split, so the job-1 kit serves a future healer as well as a future damage mage:
//   job 1 Arcana Apprentice  arcane violet, each element modest       120 Ember Bolt, 123 Icy Shard, 125 Spell Focus, 121 Mana Veil
//        (shared)            (Mana Bloom 126 is ref.js's)             (a shell on her AND the party near her), 127 Novice Convergence,
//                                                                     124 Cinder Mark (a mark the whole party profits from),
//                                                                     122 Runic Circle (a blow on the foes inside, a small mend on the
//                                                                     allies inside)
//   job 2 Prometheus' Flame  the stolen fire: white-gold heart, orange 128 Flame Blink, 129 Heat Engine, 133 Ember Shield, 130 Ash
//                            flame, crimson, charcoal and ash          Prison, 131 Inferno Ribbon, 132 Scorch Field, 134 Furnace Pulse,
//                                                                     135 Prometheus' Wrath (ultimate II, telegraphed)
//   job 3 Storm Caller       Zeus' lightning: white-blue bolts, storm  136 Volt Spear, 139 Lightning Loom, 137 Static Crown, 138 Storm
//                            violet clouds, Olympian gold              Drum, 140 Charge Reservoir, 141 Cloudbreaker, 142 Stormheart,
//                                                                     143 Wrath of Zeus (ultimate III, telegraphed)
// The near-duplicates (skills-v4-review.md 4) inside this batch, made different in behaviour AND look:
//   Static Crown vs Stormheart   a STAT blessing (crit +12%, cast speed +10%, 12 s) shown as a crackling gold-and-blue crown
//                                hovering over her head, nothing round her body / an OFFENSIVE AURA (8 s): a dark storm-cloud ring
//                                wheels round her waist and every second throws a bolt at the nearest foe within 5 m (guard +10%).
//                                Neither is orbs (Celestial Engine, b08, keeps the orbiting orbs)
//   Cloudbreaker (DEBUFF)        a storm cloud gathers over one foe and a bolt splits it in two: every shield it holds (shell, shield
//                                wall, rage) is stripped BEFORE the blow lands, its action is cut and it is marked (more damage taken)
//   Lightning Loom vs Storm Drum lines woven between up to 5 foes (a loom: a loop and spokes) / four vertical drum-beat bolts on one
// Pose: each skill its own variant of its pose (e.pv 67-89: posevar.js, the registry sets POSE_VAR; numbers no wizard skill uses).
// Performance (Roy 14.11): every look is a kit piece (skillkit.js) owned by the cast; the voxel models come from the shared pool
// (../vfx.js pooled / vox: no material or geometry made per cast after the first casts; geometries are skillkit.js's cached
// ones, generated masks are made once at load); nothing allocates in the per-frame updates (scratch scalars only); sparks go
// through the game's pooled particles (g.fx.spawn). No ink outlines on pooled voxels (each mask carries its own dark rim).
// Local helpers that could move to the shared kit: link (a bolt between two points), pillar (a vertical bolt facing the camera),
// voxZ (a pooled model whose nose is turned to +z for lookAt), hurtMods (b01's, the same shape: g.sv4Hurt is shared by both).
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { tickBuffs } from '../../skillbook.js';
import { shield, partyHeal } from '../prims.js';
import { pooled, vox, bill } from '../vfx.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const ease = (k) => 1 - (1 - k) * (1 - k);
const V = new THREE.Vector3(); // (a scratch point for g.fx.spawn: no allocation in a frame)
const sparks = (g, P, n, o) => g.fx?.spawn?.(V.set(P.x, P.y, P.z), n, o);
// a piece that lives on when a skill cuts into the cast (Cast.interrupt keeps `launched` pieces), the cast open for its life
const lasting = (c, ent, life) => { if (ent) ent.launched = true; c.finish(c.t + life + .1); return ent; };

// ------------------------------------------------------------------------------------------------ generated masks (made once)
// a seeded jagged bolt along +x (len columns, 5 rows): a white core, a blue glow round it, a few forks
function hbolt(len, seed) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = Array.from({ length: 5 }, () => Array(len).fill('.')); let y = 2;
  for (let x = 0; x < len; x++) {
    if (x % 3 === 0) y = Math.max(1, Math.min(3, y + (rnd() < .5 ? -1 : 1)));
    g[y][x] = 'W'; if (g[y - 1][x] === '.') g[y - 1][x] = 'B'; if (g[y + 1][x] === '.') g[y + 1][x] = 'B';
  }
  for (let i = 0; i < 4; i++) { const x = 3 + Math.floor(rnd() * (len - 6)); g[rnd() < .5 ? 0 : 4][x] = 'B'; }
  return g.map((r) => r.join(''));
}
// a seeded jagged bolt top to bottom (len rows, 7 columns)
function vbolt(len, seed) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = Array.from({ length: len }, () => Array(7).fill('.')); let x = 3;
  for (let y = 0; y < len; y++) {
    if (y % 2 === 0) x = Math.max(1, Math.min(5, x + (rnd() < .5 ? -1 : 1)));
    g[y][x] = 'W'; if (g[y][x - 1] === '.') g[y][x - 1] = 'B'; if (g[y][x + 1] === '.') g[y][x + 1] = 'B';
    if (rnd() < .12) { const sx = x + (rnd() < .5 ? -2 : 2); if (sx >= 0 && sx < 7) g[y][sx] = 'B'; }
  }
  return g.map((r) => r.join(''));
}
// a flat disc / ring from above (N x N), each cell's char from its radius r and angle a
function disc(N, cell) {
  const C = (N - 1) / 2, rows = [];
  for (let y = 0; y < N; y++) { let s = ''; for (let x = 0; x < N; x++) { const dx = x - C, dy = y - C; s += cell(Math.hypot(dx, dy), Math.atan2(dy, dx), dx, dy); } rows.push(s); }
  return rows;
}
const HB = [hbolt(36, 7), hbolt(36, 23), hbolt(36, 41)];
const VB = [vbolt(30, 5), vbolt(30, 17), vbolt(30, 29)];
// Heat Engine's furnace grate: an iron ring with eight teeth, a glowing grate inside, a white-gold heart
const GRATE = disc(25, (r, a, dx) => {
  const tooth = ((a / TAU * 8) % 1 + 1) % 1 < .45;
  if (r > 11.6 || (r > 9.6 && !tooth)) return '.';
  if (r > 8.4) return 'I';
  if (r < 2.2) return 'W'; if (r < 3.4) return 'Y';
  return Math.round(dx) % 3 === 0 ? 'K' : 'O';
});
// Storm Drum's drum skin, from above: a storm-grey skin, a lightning streak across it, a gold rim with eight cords
const DRUM = disc(17, (r, a, dx, dy) => {
  if (r > 8.2) return '.';
  if (r > 6.8) return ((a / TAU * 8) % 1 + 1) % 1 < .25 ? 'C' : 'Y';
  return Math.abs(dx + dy * .4 - Math.round(dy * .6) % 2) < .8 && r < 6 ? 'w' : 'S';
});
// Stormheart's ring of storm cloud, from above: billowing puffs, dark inside, a lit rim, sparks caught in it
const STORMRING = disc(33, (r, a) => {
  const out = 14.2 + Math.sin(a * 9) * 1.1 + Math.sin(a * 4 + 1) * .5, inn = 10.4 - Math.sin(a * 7 + 2) * .7;
  if (r > out || r < inn) return '.';
  if (((a / TAU * 12) % 1 + 1) % 1 < .06 && r > inn + 1 && r < out - 1) return 'W';
  return r > out - 1.1 ? 'G' : r < inn + 1.1 ? 'D' : 'H';
});
// Wrath of Zeus's storm over the circle, from above: a lumpy dark disc, its edge lit
const ZEUSCLOUD = disc(29, (r, a) => {
  const R = 12.4 + Math.sin(a * 5) * 1.2 + Math.sin(a * 11 + 2) * .6;
  if (r > R) return '.';
  return r > R - 1.2 ? 'G' : r > R - 3.5 ? 'H' : 'D';
});

// ------------------------------------------------------------------------------------------------ drawn masks
// Ember Bolt's small fireball, side view, nose to +x: a white-gold heart, orange flame, a crimson tail
const COMET = [
  '......RROO..',
  '...rRROOYYO.',
  'rrRROOYYWWYO',
  '...rRROOYYO.',
  '......RROO..',
];
const COMET_PAL = { r: '#6a1a08', R: '#c83a10', O: '#ff7a1a', Y: '#ffc84a', W: '#fff6d0' };
// Icy Shard: a long ice crystal, nose to +x
const SHARD = [
  '.......dCCW.....',
  '..ddCCCccccWWW..',
  'ddCCccccccccWWWW',
  '..ddCCCccccWWW..',
  '.......dCCW.....',
];
const SHARD_PAL = { d: '#2a5a8a', C: '#7ad8ff', c: '#bff4ff', W: '#ffffff' };
// Cinder Mark's brand over the foe: a burning ring round a flame
const CINDER = [
  '...EEE...',
  '..E.O.E..',
  '.E..O..E.',
  'E..OYO..E',
  'E.OYWYO.E',
  'E..OYO..E',
  '.E.OOO.E.',
  '..E...E..',
  '...EEE...',
];
const CINDER_PAL = { E: '#c83a10', O: '#ff7a1a', Y: '#ffc84a', W: '#fff6d0' };
// Spell Focus: an arcane prism (a cut diamond), front view
const FOCUS = [
  '....W....',
  '...WVW...',
  '..WVvVW..',
  '.WVvPvVW.',
  'WVvPPPvVW',
  '.WVvPvVW.',
  '..WVvVW..',
  '...WVW...',
  '....W....',
];
const FOCUS_PAL = { W: '#f0e8ff', V: '#9a7aff', v: '#5a3ac8', P: '#ffffff' };
// Flame Blink's burning footprint, from above, toes to +x
const FOOT = [
  '.RRR...o',
  'RYYYR.O.',
  'RYWYYRO.',
  'RYYYR.O.',
  '.RRR...o',
];
const FOOT_PAL = { R: '#c83a10', Y: '#ff9a2a', W: '#ffe08a', O: '#ff7a1a', o: '#a82a08' };
// Ash Prison's bar: a charcoal column with ember seams, its top crumbling
const BAR = [
  '.k.',
  'kKk',
  'KCK', 'KCK', 'KOK', 'KCK', 'KCK', 'OCK', 'KCK', 'KCK', 'KCO', 'KCK', 'KOK', 'KCK', 'KCK',
  'kKk',
];
const BAR_PAL = { k: '#8a7a70', K: '#2a1e18', C: '#4a3a30', O: '#ff7a1a' };
// Scorch Field's flame tongue, side view
const FLAME = [
  '..Y..',
  '..Y..',
  '.YOY.',
  '.OYO.',
  'ROYOR',
  'ROWOR',
  '.RWR.',
  '..R..',
];
const FLAME_PAL = { R: '#c83a10', O: '#ff7a1a', Y: '#ffc84a', W: '#fff6d0' };
// Inferno Ribbon's ember (a link of the ribbon)
const BLOB = ['.YY.', 'YWWY', 'OYYO', '.RR.'];
// Prometheus' fire bird, from above, head to +x, wings swept back
const BIRD = [
  '....R........',
  '...ROR.......',
  '..ROYOR......',
  '..ROYYOR.....',
  '...ROYYOR....',
  'T...ROYYOOR..',
  'TTRRROOYWWOOK',
  'TTTOOYYWWWYOE',
  'TTRRROOYWWOOK',
  'T...ROYYOOR..',
  '...ROYYOR....',
  '..ROYYOR.....',
  '..ROYOR......',
  '...ROR.......',
  '....R........',
];
const BIRD_PAL = { R: '#a01a08', O: '#ff6a1a', Y: '#ffb43a', W: '#fff0c0', T: '#ff3a1a', K: '#ffd24a', E: '#2a0a04' };
// Volt Spear: a javelin of lightning with a gold head, nose to +x
const VSPEAR = [
  '.b....b....b..YY...',
  'BWWWWWWWWWWWWWYYYWW',
  '.b...b....b...YY...',
];
const VSPEAR_PAL = { b: '#6ab8ff', B: '#3a5ac8', W: '#e8f4ff', Y: '#ffd24a' };
// Static Crown: a gold band with five lightning spikes, front view
const CROWN = [
  'W...W...W...W...W',
  'BW.WBW.WBW.WBW.WB',
  'BBWBBBWBBBWBBBWBB',
  'YYYYYYYYYYYYYYYYY',
  'GYGYGYGYGYGYGYGYG',
];
const CROWN_PAL = { W: '#ffffff', B: '#8ad0ff', Y: '#ffd24a', G: '#a87a20' };
// Cloudbreaker's storm cloud, side view: its left half (the right one is the mirror)
const CLOUD_L = [
  '.....GGG...',
  '...GGHHHG..',
  '..GHHHHHHGG',
  '.GHHHHHHHHH',
  'GHHHHHHHHHH',
  'GDDDDDDDDDD',
  '.DDDDDDDDDD',
  '...DDD..DDD',
];
const CLOUD_R = CLOUD_L.map((r) => [...r].reverse().join(''));
// palettes
const BOLT_PAL = { W: '#ffffff', B: '#7ac8ff' };
const BOLT_GOLD = { W: '#fffbe8', B: '#ffd24a' };
const BOLT_FIRE = { W: '#fff0c0', B: '#ff7a1a' };
const GRATE_PAL = { I: '#4a2a1a', K: '#2a1008', O: '#ff7a1a', Y: '#ffc84a', W: '#fff6d0' };
const DRUM_PAL = { S: '#3a3a5a', w: '#bfe4ff', Y: '#ffd24a', C: '#8a5a20' };
const STORM_PAL = { D: '#20203a', H: '#3e3e66', G: '#9a9ad0', W: '#e8f4ff' };
const CLOUD_PAL = { D: '#1c1c30', H: '#3a3a5c', G: '#8a8ab8' };

// a pooled model whose nose (+x) is turned to +z, so lookAt (the projectile stepper's) aims it
const voxZ = (key, rows, pal, o) => pooled(key, () => { const g = new THREE.Group(), m = voxel(rows, pal, o); m.rotation.y = -PI / 2; g.add(m); g.userData.mats = m.userData.mats; return g; });
// a lightning bolt from A to B (a pooled jagged strip stretched between them; roll leans it back toward the camera)
function link(c, A, B, o = {}) {
  const v = o.v ?? ((Math.random() * HB.length) | 0), px = o.px ?? .07, w = o.w ?? 1, life = o.life ?? .16;
  const m = vox('hb' + v + (o.pk || 'b') + px, HB[v], o.pal || BOLT_PAL, { px, depth: 1, outline: false }); m.rotation.order = 'YZX';
  const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, h = Math.hypot(dx, dz), d = Math.max(.2, Math.hypot(h, dy));
  m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); m.rotation.set(o.roll ?? -.6, Math.atan2(dx, dz) - PI / 2, Math.atan2(dy, h)); m.scale.set(d / (36 * px), w, 1);
  return c.kit.add(m, life, (e, k) => { m.scale.y = w * (.75 + (((e.t * 60) | 0) % 3) * .2); setOpacity(m, k < .5 ? 1 : (1 - k) * 2); });
}
// a vertical bolt standing at P, hgt tall, always facing the camera; o.drop: it strikes down from its top over that time
function pillar(c, P, hgt, o = {}) {
  const v = o.v ?? ((Math.random() * VB.length) | 0), px = o.px ?? .08, rows = VB[v], w = o.w ?? 1, life = o.life ?? .22, y0 = P.y, sy = hgt / (rows.length * px);
  const m = vox('vb' + v + (o.pk || 'b') + px, rows, o.pal || BOLT_PAL, { px, depth: 1, outline: false });
  m.position.set(P.x, y0 + hgt / 2, P.z); m.scale.set(w, sy, 1);
  return c.kit.add(m, life, (e, k, dt, cam) => {
    if (cam) m.rotation.y = Math.atan2(cam.position.x - m.position.x, cam.position.z - m.position.z);
    const q = o.drop ? Math.min(1, e.t / o.drop) : 1; m.scale.y = sy * q; m.position.y = y0 + hgt - hgt * q / 2;
    m.scale.x = w * (.8 + (((e.t * 50) | 0) % 3) * .2); setOpacity(m, k < .55 ? 1 : (1 - k) / .45);
  });
}
// the blows that reach her go through every live change { until, fn(amount, from) -> amount, ent } (b01.js hurtMods' shape:
// both batches share the one g.sv4Hurt, whichever installs it first)
function hurtMods(g) {
  if (g.sv4Hurt) return g.sv4Hurt;
  const M = { list: [] }; let wrapped = null;
  const hook = () => {
    const it = g.items; if (!it || wrapped === it) return; wrapped = it;
    const hurt0 = it.hurt.bind(it);
    it.hurt = (amount, from) => {
      if (M.list.length && amount > 0) {
        const t = g.time || 0;
        for (let i = M.list.length - 1; i >= 0; i--) { const m = M.list[i]; if (m.until < t || m.ent?.dead) { M.list.splice(i, 1); continue; } amount = m.fn(amount, from); }
      }
      return hurt0(amount, from);
    };
  };
  hook();
  g.updaters?.push({ fn: hook }); // (g.items may be replaced: a check a frame, no allocation)
  g.sv4Hurt = M;
  return M;
}
// Heat Engine's numbers: +6% power, +4% for each of her skills that lands while it holds, 3 at most (+18%)
export const HEAT = { p0: .06, step: .04, max: 3 };
function heatTo(g, c, n) {
  const fx = g.skillFx, b = (fx?.buffs || []).find((x) => x.id === 'grp:heat' && x.skill === c.id && x.until > fx.now()); if (!b) return false;
  if (b.base == null) b.base = (b.bonus.power || 0) / HEAT.p0;
  b.bonus.power = b.base * (HEAT.p0 + HEAT.step * n); tickBuffs(fx); return true;
}
export const B07 = { HEAT }; // (the test reads it)

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ================================================================================== job 1: Arcana Apprentice (shared by both callings)
  // ---- Ember Bolt (STRIKE): a small fireball from her palm at one foe, embers falling from it; a pop of flame where it lands
  'SKL-120': {
    e: { tgt: 'proj', range: 9, speed: 18, cap: 1, los: true, anim: 'fireball', pv: 67, dur: .5, el: 'fire', tags: ['magic', 'fire', 'projectile', 'single'],
      hits: [{ at: .24, beu: 1.4, travel: true }], cost: 14,
      desc: L('כדור אש קטן נורה מכף היד אל אויב אחד, עד 9 מטרים.', 'A small fireball shot from your palm at one foe, up to 9 m away.', 'Una pequeña bola de fuego lanzada desde tu palma a un enemigo, hasta 9 m.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_120_kindle', .8);
      c.at(.08, null, () => c.kit.flash(at(p, p.facing + .35, .55, 1.25), { color: '#ffb43a', r: .55, life: .18 }));
      runStd(c, {
        launch(c, from) {
          const m = voxZ('comet.1', COMET, COMET_PAL, { px: .1, depth: 2, outline: false }); m.position.set(from.x, from.y, from.z);
          return c.kit.add(m, 1.2, (e) => { const s = 1 + Math.sin(e.t * 40) * .08; m.scale.set(s, s, s); });
        },
        fly(c, pos) { if (Math.random() < .45) sparks(g, pos, 1, { colors: ['#ffb43a', '#ff6a1a', '#fff0c0'], speed: .5, gravity: 3, life: .35, size: .07 }); },
        contact(c, P, foe) {
          const Y = foe ? foe.pos.y + 1 : P.y;
          c.kit.flash({ x: P.x, y: Y, z: P.z }, { color: '#ff8a3a', r: 1.1, life: .2 });
          c.kit.groundMark({ x: P.x, y: P.y, z: P.z }, { kind: 'scorch', r: .7, color: '#ff6a1a', life: 1.2 });
          sparks(g, { x: P.x, y: Y, z: P.z }, 7, { colors: ['#ffc84a', '#ff6a1a', '#c83a10'], speed: 2.4, gravity: 5, life: .5, size: .08 });
          play(foe ? 'sv4_120_pop' : 'sv4_120_fizz', .9);
        },
      });
    },
    sfx: {
      sv4_120_kindle: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 500], [.2, 1800]], a: .02, d: .18, v: .28 }); A.crk(t + .05, .18, 40, .14, 2600); } },
      sv4_120_pop: { rv: .25, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 2600], [.18, 500]], a: .003, d: .2, v: .7 }); A.tone(t, { fc: [[0, 180], [.12, 70]], a: .002, d: .14, v: .35 }); A.crk(t + .02, .2, 60, .2, 3000); } },
      sv4_120_fizz: { rv: .15, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.15, 1500]], d: .15, v: .15 }); } },
    },
  },

  // ---- Mana Veil (BUFF, for both callings): a veil of mana falls round her like a dome and is passed to the allies near her: a
  // shell that takes blows worth 10% of health, on her and on her party within 10 m, for 8 s; she takes 10% less meanwhile
  'SKL-121': {
    e: { tgt: 'self', anim: 'cast', pv: 68, dur: .55, el: 'void', tags: ['buff', 'shield', 'party', 'magic'], buff: { guard: .1, dur: 8, group: 'veil', rank: 1 }, cost: 24, cd: 22,
      desc: L('צעיף של מאנה יורד ככיפה: מגן קסם בולע נזק של 10% מהבריאות, עליך ועל החברים בחבורה עד 10 מטרים, למשך 8 שניות. בזמן הזה הנזק שנספג קטן ב-10%.', 'A veil of mana falls like a dome: a magic shell absorbs damage worth 10% of health, on you and on your party within 10 m, for 8 s. Meanwhile you take 10% less damage.', 'Un velo de maná cae como una cúpula: un escudo mágico absorbe daño por el 10 % de la salud, en ti y en tu grupo a 10 m, durante 8 s. Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_121_weave', .8);
      c.kit.runes(p.pos, { n: 6, r: 1.3, color: '#c8b8ff', life: .5, rise: 1.6, spin: 1.4, y: .2 });
      runStd(c, { buffAt: .28, buff(c) {
        shield(g, { pct: .1, time: 8, party: true, r: 10 });
        c.kit.wall(p.pos, { color: '#b08aff', r0: 1.7, r1: .8, h: 2.3, layers: 3, life: .42 });
        c.kit.groundMark(p.pos, { kind: 'shield', r: 1.3, color: '#b08aff', life: 1.1, grow: .25, rot: p.facing });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#d8c8ff', r: 1.3, life: .2 });
        // the veil passes to each ally near her: a violet spark over each
        const A = g.mageAllies; for (const h of A ? A.list({ r: 10, self: false }) : []) if (h.pos) c.kit.flash({ x: h.pos.x, y: (h.pos.y || p.pos.y) + 1.2, z: h.pos.z }, { color: '#c8b8ff', r: 1, life: .25 });
        play('sv4_121_veil', .8);
      } });
    },
    sfx: {
      sv4_121_weave: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 1200], [.28, 3200]], a: .1, d: .2, v: .12 }); A.tone(t, { w: 'sine', fc: [[0, 660], [.28, 990]], a: .05, d: .25, v: .04, vib: [7, 12, .05] }); } },
      sv4_121_veil: { rv: .5, f(A, t) { for (const [i, f] of [784, 988, 1175].entries()) A.tone(t + i * .04, { w: 'triangle', f, a: .01, d: .55, v: .045 }); A.nz(t, { type: 'highpass', fc: [[0, 5000], [.5, 2500]], a: .02, d: .45, v: .05 }); } },
    },
  },

  // ---- Runic Circle (AOE, the job's 8th): a ring of runes is drawn round her one by one, then the circle flares once: every foe
  // inside (6 at most) is struck and held a moment, and every ally standing inside is mended a little (both callings use it)
  'SKL-122': {
    e: { tgt: 'around', radius: 3.2, cap: 6, los: true, anim: 'summon', pv: 69, dur: .85, el: 'void', tags: ['magic', 'aoe', 'heal', 'party'],
      hits: [{ at: .55, beu: 1.7, heavy: true }], cc: [{ k: 'root', dur: .5, elite: .5, boss: 0 }], cost: 30,
      desc: L('מעגל רונות נחרט סביבך ומתפרץ: כל אויב בתוכו (עד 6) נפגע ונעצר לרגע, וכל חבר בחבורה שעומד בתוכו מתרפא ב-5% מהבריאות.', 'A circle of runes is carved round you and flares: every foe inside (6 at most) is struck and held a moment, and every party member standing inside heals 5% of health.', 'Un círculo de runas se graba a tu alrededor y estalla: cada enemigo dentro (6 como máximo) recibe un golpe y queda sujeto un instante, y cada miembro del grupo que esté dentro se cura un 5 % de la salud.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_122_carve', .8);
      c.kit.groundMark(p.pos, { kind: 'sigil', r: 3.2, color: '#9a7aff', life: 1.15, grow: .45, fade: .25 });
      c.kit.runes(p.pos, { n: 8, r: 3, color: '#c8b8ff', life: .3, rise: .15, spin: .35, delay: .03, y: .15, size: .5 }); // (all gone by the flare: fewer draws there)
      runStd(c, {
        impact(c, h, ctr, foes) {
          partyHeal(g, { pct: .05, time: 2, every: 1, r: 3.2 });
          c.kit.wall(p.pos, { color: '#b08aff', r0: .6, r1: 3.5, h: .9, layers: 1, life: .4 }); // (one layer: the sigil and the foes' own hit stars carry the rest, 3 draws)
          g.shake?.(.1); play('sv4_122_flare', .9);
        },
      });
    },
    sfx: {
      sv4_122_carve: { rv: .3, f(A, t) { for (let i = 0; i < 8; i++) A.tone(t + .05 + i * .05, { w: 'triangle', f: 523 * Math.pow(2, i / 12 * 2), a: .004, d: .12, v: .035 }); A.crinkle(t, .45, .1, 2400, 1.4); } },
      sv4_122_flare: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 150], [.25, 60]], a: .002, d: .25, v: .45 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 3000], [.35, 900]], a: .003, d: .35, v: .35 }); A.tone(t + .02, { w: 'triangle', f: 1047, a: .005, d: .4, v: .05 }); } },
    },
  },

  // ---- Icy Shard (STRIKE): a long ice crystal shot along a line; it pierces up to 3 foes and chills them (slowed 25% for 2 s)
  'SKL-123': {
    e: { tgt: 'line', range: 8, width: 1, cap: 3, los: true, anim: 'wave', pv: 70, dur: .5, el: 'ice', tags: ['magic', 'ice', 'pierce', 'line'],
      hits: [{ at: .28, beu: 1.5 }], cc: [{ k: 'slow', amt: .25, dur: 2 }], cost: 16,
      desc: L('רסיס קרח ארוך נורה בקו וחודר עד 3 אויבים, עד 8 מטרים. הקור מאט אותם ב-25% למשך 2 שניות.', 'A long ice shard shot along a line pierces up to 3 foes, up to 8 m away. The cold slows them by 25% for 2 s.', 'Una larga esquirla de hielo disparada en línea atraviesa a hasta 3 enemigos, hasta 8 m. El frío los ralentiza un 25 % durante 2 s.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_123_form', .8);
      c.at(.12, null, () => {
        const f = c.origin.f, x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y + 1.15, sx = Math.sin(f), sz = Math.cos(f);
        const m = vox('shard.1', SHARD, SHARD_PAL, { px: .1, depth: 2, outline: false }); m.rotation.set(-.35, f - PI / 2, 0);
        c.kit.add(m, .3, (e, k) => { const d = .6 + 8 * Math.min(1, e.t / .17); m.position.set(x0 + sx * d, y0 - .15 * k, z0 + sz * d); setOpacity(m, k < .6 ? 1 : (1 - k) / .4); });
        play('sv4_123_shoot', .8);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const e of foes) { const P = topOf(e, .55); c.kit.flash(P, { color: '#bff4ff', r: .9, life: .16 }); sparks(g, P, 5, { colors: ['#ffffff', '#bff4ff', '#7ad8ff'], speed: 2, gravity: 6, life: .45, size: .07 }); }
          if (foes[0]) c.kit.groundMark(foes[0].pos, { kind: 'crack', r: .9, color: '#9ae0ff', life: 1.2 });
          if (foes.length) play('sv4_123_crack', .9);
        },
      });
    },
    sfx: {
      sv4_123_form: { rv: .2, f(A, t) { for (let i = 0; i < 3; i++) A.tone(t + i * .03, { f: 2600 + i * 700, a: .002, d: .08, v: .03 }); A.crk(t, .1, 80, .1, 5000); } },
      sv4_123_shoot: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 4000], [.15, 1800]], a: .005, d: .15, v: .25 }); } },
      sv4_123_crack: { rv: .25, f(A, t) { A.crk(t, .15, [300, 40], .35, 5200); A.tone(t, { w: 'triangle', fc: [[0, 1900], [.1, 1200]], a: .001, d: .1, v: .07 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v: .4 }); } },
    },
  },

  // ---- Cinder Mark (DEBUFF): an ember flicked from her fingertip brands one foe: it burns 4 s, and a burning brand hangs over it
  // for 6 s while it takes more damage from every source (her party's blows too: a mark both callings set up)
  'SKL-124': {
    e: { tgt: 'mark', range: 9, cap: 1, los: true, anim: 'gaze', pv: 71, dur: .55, el: 'fire', tags: ['magic', 'fire', 'single', 'mark', 'burn'],
      hits: [{ at: .32, beu: .6 }], dot: { kind: 'burn', n: 4, every: 1, beu: .2, rule: 'refresh' }, cc: [{ k: 'mark', dur: 6 }], cost: 22,
      desc: L('גחלת נשלחת מקצה האצבע וצורבת סימן על אויב אחד עד 9 מטרים: הוא בוער 4 שניות, ולמשך 6 שניות מקבל יותר נזק מכל מקור, גם מהחברים בחבורה.', 'An ember flicked from your fingertip brands one foe up to 9 m away: it burns for 4 s, and for 6 s takes more damage from every source, your party\'s blows too.', 'Una brasa lanzada desde la punta del dedo marca a un enemigo a hasta 9 m: arde 4 s y durante 6 s recibe más daño de toda fuente, también de tu grupo.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_124_flick', .8);
      // the ember: from her fingertip to the foe she marks (or straight ahead)
      c.at(.12, null, () => {
        const x0 = p.pos.x + Math.sin(p.facing) * .5, z0 = p.pos.z + Math.cos(p.facing) * .5, y0 = p.pos.y + 1.4, T = c.markTgt, f = p.facing;
        c.kit.core({ x: x0, y: y0, z: z0 }, { color: '#ff8a3a', r: .1, life: .2, upd(e, k) {
          const tx = T ? T.pos.x : x0 + Math.sin(f) * 8, tz = T ? T.pos.z : z0 + Math.cos(f) * 8, ty = T ? T.pos.y + 1.2 : y0;
          e.obj.position.set(x0 + (tx - x0) * k, y0 + (ty - y0) * k + Math.sin(k * PI) * .5, z0 + (tz - z0) * k);
        } });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) return;
          c.kit.flash(topOf(f, .6), { color: '#ff8a3a', r: 1.1, life: .18 });
          // the brand over it while the mark lasts (it outlives the cast; gone with the foe or the mark)
          const m = vox('cinder.12', CINDER, CINDER_PAL, { px: .12, depth: 1, outline: false }), until = (g.time || 0) + 6;
          c.kit.raw.add(m, 6, (e, k, dt, cam) => {
            if (!alive(f) || (g.time || 0) > until) return false;
            m.position.set(f.pos.x, f.pos.y + (f.T?.height || 1.8) + 1.25 + Math.sin(e.t * 3) * .06, f.pos.z); bill(m, cam);
            const s = e.t < .2 ? .3 + e.t * 3.5 : 1 + Math.sin(e.t * 9) * .05; m.scale.set(s, s, s); setOpacity(m, k > .93 ? (1 - k) / .07 : .95);
          });
          play('sv4_124_brand', .8);
        },
      });
    },
    sfx: {
      sv4_124_flick: { rv: .1, f(A, t) { A.crk(t, .1, 60, .14, 3000); A.tone(t, { w: 'triangle', fc: [[0, 900], [.12, 1400]], a: .005, d: .12, v: .04 }); } },
      sv4_124_brand: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.4, 1500]], a: .005, d: .4, v: .16 }); A.crk(t, .4, 50, .18, 2400); A.tone(t, { fc: [[0, 120], [.15, 70]], d: .15, v: .3 }); } },
    },
  },

  // ---- Spell Focus (BUFF): a violet ring closes in on her and an arcane prism forms before her chest, spins, and sinks into her:
  // her spells' power +15% for 10 s
  'SKL-125': {
    e: { tgt: 'self', anim: 'fate', pv: 72, dur: .55, el: 'void', tags: ['buff', 'magic', 'power'], buff: { power: .15, dur: 10, group: 'focus', rank: 1 }, cost: 18, cd: 20,
      desc: L('ריכוז עמוק: פריזמה של קסם נבלעת בחזה, ועוצמת הכישופים עולה ב-15% למשך 10 שניות.', 'Deep focus: an arcane prism sinks into your chest, and your spells\' power rises by 15% for 10 s.', 'Concentración profunda: un prisma arcano se hunde en tu pecho y el poder de tus hechizos sube un 15 % durante 10 s.') },
    run(c) {
      const p = c.p;
      play('sv4_125_hum', .8);
      c.kit.shock(p.pos, { color: '#9a7aff', r0: 2.4, r1: .3, life: .38 });
      const m = vox('focus.11', FOCUS, FOCUS_PAL, { px: .11, depth: 2, outline: false });
      c.kit.add(m, .5, (e, k) => {
        const P = at(p, p.facing, .55 - k * .4, 1.2 + Math.sin(k * PI) * .15); m.position.set(P.x, P.y, P.z); m.rotation.set(0, p.facing + e.t * 9, 0);
        const s = k < .25 ? k / .25 : k < .7 ? 1 : 1 - (k - .7) / .3 * .8; m.scale.set(s, s, s); setOpacity(m, k < .8 ? 1 : (1 - k) / .2);
      });
      runStd(c, { buffAt: .36, buff(c) {
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.15, z: p.pos.z }, { color: '#c8b8ff', r: 1.3, life: .2 });
        c.kit.runes(p.pos, { n: 4, r: .7, color: '#9a7aff', life: .7, rise: 1, out: .8, y: .9, size: .4 });
        play('sv4_125_lock', .8);
      } });
    },
    sfx: {
      sv4_125_hum: { rv: .3, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.35, 330]], a: .08, d: .3, v: .04, filt: ['lowpass', 900] }); A.tone(t, { w: 'sine', fc: [[0, 440], [.35, 660]], a: .08, d: .3, v: .04 }); } },
      sv4_125_lock: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', f: 1320, a: .003, d: .35, v: .06 }); A.tone(t + .05, { w: 'triangle', f: 1760, a: .003, d: .3, v: .04 }); A.nz(t, { type: 'highpass', f: 5000, d: .08, v: .1 }); } },
    },
  },

  // ---- Novice Convergence (STRIKE): three small spheres (fire, ice, lightning) rise round her and curve in to meet on one foe
  // at the same instant: one heavy three-coloured blow, and the foe is slowed a moment
  'SKL-127': {
    e: { tgt: 'mark', range: 8, cap: 1, los: true, anim: 'prophecy', pv: 73, dur: .7, el: 'void', tags: ['magic', 'fire', 'ice', 'lightning', 'single'],
      hits: [{ at: .5, beu: 1.9, heavy: true }], cc: [{ k: 'slow', amt: .3, dur: 1.5 }], cost: 26,
      desc: L('שלושה כדורים קטנים, אש, קרח וברק, עולים סביבך ונפגשים יחד באויב אחד עד 8 מטרים. הפגיעה מאטה אותו ב-30% לרגע.', 'Three small spheres, fire, ice and lightning, rise round you and meet together on one foe up to 8 m away. The blow slows it by 30% for a moment.', 'Tres pequeñas esferas, fuego, hielo y rayo, se alzan a tu alrededor y se juntan sobre un enemigo a hasta 8 m. El golpe lo ralentiza un 30 % un instante.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_127_rise', .8);
      const COLS = ['#ff7a1a', '#7ad8ff', '#fff2a0'], SIDE = [-1.2, 0, 1.2];
      c.at(.08, null, () => {
        const f = p.facing, T = c.markTgt, aim = T ? null : c.aimPoint(8);
        for (let i = 0; i < 3; i++) {
          const s0 = at(p, f + SIDE[i], .9, i === 1 ? 2.1 : 1.4), x0 = s0.x, y0 = s0.y, z0 = s0.z;
          c.kit.core(s0, { color: COLS[i], r: .2, life: .42, upd(e, k) {
            const tx = T ? T.pos.x : aim.x, tz = T ? T.pos.z : aim.z, ty = T ? T.pos.y + 1.1 : p.pos.y + 1.1, q = k < .25 ? 0 : (k - .25) / .75, qq = q * q;
            const bow = Math.sin(q * PI) * .9 * (i - 1); // (the outer two curve wide, the middle one arcs over)
            e.obj.position.set(x0 + (tx - x0) * qq + Math.cos(f) * bow, y0 + (ty - y0) * qq + (i === 1 ? Math.sin(q * PI) * .6 : 0) + (k < .25 ? k * .6 : .15), z0 + (tz - z0) * qq - Math.sin(f) * bow);
          } });
        }
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? topOf(f, .55) : { x: ctr.x, y: ctr.y + 1, z: ctr.z };
          c.kit.flash(P, { color: '#ffffff', r: 1.5, life: .2 });
          for (let i = 0; i < 3; i++) c.kit.flash({ x: P.x + Math.sin(i * 2.1) * .35, y: P.y + Math.cos(i * 2.1) * .3, z: P.z }, { color: COLS[i], r: .8, life: .2 });
          sparks(g, P, 9, { colors: COLS, speed: 2.6, gravity: 4, life: .5, size: .08 });
          if (f) g.hitstop?.(.04); play(f ? 'sv4_127_meet' : 'sv4_120_fizz', .9);
        },
      });
    },
    sfx: {
      sv4_127_rise: { rv: .3, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 392], [.4, 784]], a: .02, d: .4, v: .04 }); A.tone(t + .02, { w: 'triangle', fc: [[0, 494], [.4, 988]], a: .02, d: .38, v: .035 }); A.tone(t + .04, { w: 'triangle', fc: [[0, 587], [.4, 1175]], a: .02, d: .36, v: .03 }); } },
      sv4_127_meet: { rv: .35, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.2, 600]], a: .002, d: .22, v: .6 }); A.crk(t, .12, 200, .25, 4000); A.tone(t, { fc: [[0, 220], [.2, 80]], a: .002, d: .2, v: .35 }); A.tone(t + .01, { w: 'triangle', f: 1568, a: .003, d: .3, v: .04 }); } },
    },
  },

  // ================================================================================== job 2: Prometheus' Flame (the stolen fire)
  // ---- Flame Blink (MOBILITY, pure: decisions.js PURE_MOBILITY, cd 4): she goes up in a column of fire and steps out of another
  // 7 m ahead; burning footprints are left along the way. No blow; for a moment none lands on her (i-frames)
  'SKL-128': {
    e: { tgt: 'dash', move: 7, width: 1.2, cap: 1, anim: 'dash', pv: 74, dur: .4, el: 'fire', tags: ['movement', 'mobility', 'fire'], iframes: .3, hits: [], cost: 22, cd: 4,
      desc: L('הבזק של להבה: היעלמות בעמוד אש והופעה 7 מטרים קדימה, ועקבות בוערים נשארים מאחור. בלי נזק; לרגע קצר שום מכה לא פוגעת.', 'A flash of flame: you vanish in a column of fire and step out 7 m ahead, leaving burning footprints. No damage; for a brief moment no blow lands on you.', 'Un destello de llama: desapareces en una columna de fuego y reapareces 7 m más adelante, dejando huellas ardientes. Sin daño; por un instante ningún golpe te alcanza.') },
    run(c) {
      const g = c.g, p = c.p; let went = 0, lx = 0, lz = 0, step = 0;
      play('sv4_128_ignite', .9);
      runStd(c, {
        dashStart(c) {
          lx = p.pos.x; lz = p.pos.z;
          c.kit.afterimage(p.rig, { color: '#ff6a1a', op: .7, life: .3 });
          c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#ff9a3a', r: 1.8, life: .22 });
          sparks(g, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, 10, { colors: ['#ffc84a', '#ff6a1a', '#fff0c0'], speed: 1.6, gravity: -3, life: .6, size: .09 });
        },
        dashStep(c, pos) {
          went += Math.hypot(pos.x - lx, pos.z - lz); lx = pos.x; lz = pos.z;
          if (went < .85) return; went = 0; step++;
          const f = p.facing, side = step % 2 ? .16 : -.16, x = pos.x + Math.cos(f) * side, z = pos.z - Math.sin(f) * side, gy = c.kit.raw.ground(x, z, pos.y);
          const m = vox('foot.06', FOOT, FOOT_PAL, { px: .06, depth: 1, outline: false }); m.position.set(x, gy + .04, z); m.rotation.set(-PI / 2, f - PI / 2, 0);
          lasting(c, c.kit.add(m, 1.3, (e, k) => setOpacity(m, k < .5 ? 1 : (1 - k) / .5)), 1.3);
        },
        dashEnd(c, pos) {
          c.kit.flash({ x: pos.x, y: pos.y + 1.1, z: pos.z }, { color: '#ffb43a', r: 1.4, life: .2 });
          c.kit.shock(pos, { color: '#ff7a1a', r0: .3, r1: 1.6, life: .3 });
          sparks(g, { x: pos.x, y: pos.y + .6, z: pos.z }, 8, { colors: ['#ffc84a', '#ff6a1a'], speed: 2.2, gravity: 2, life: .5, size: .08 });
          play('sv4_128_step', .8);
        },
      });
    },
    sfx: {
      sv4_128_ignite: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 600], [.1, 3200], [.3, 700]], a: .01, d: .3, v: .45 }); A.crk(t + .02, .25, 50, .2, 2600); } },
      sv4_128_step: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 500], [.15, 1800]], a: .005, d: .15, v: .3 }); A.tone(t, { fc: [[0, 160], [.1, 90]], d: .1, v: .2 }); } },
    },
  },

  // ---- Heat Engine (BUFF, accumulating): a furnace grate kindles under her feet and turns with her: her spells' power +6% for
  // 12 s, and each other skill of hers that lands while it burns stokes it +4% more (3 times at most: +18%); the grate glows
  // hotter and a ring of fire leaps up at each stoke
  'SKL-129': {
    e: { tgt: 'self', anim: 'rise', pv: 75, dur: .6, el: 'fire', tags: ['buff', 'fire', 'power'], buff: { power: .06, dur: 12, group: 'heat', rank: 1 }, cost: 26, cd: 24,
      desc: L('מנוע החום ניצת מתחת לרגליים: עוצמת הכישופים עולה ב-6% למשך 12 שניות, ועוד 4% על כל כישור שפוגע בזמן הזה (עד 18%).', 'The heat engine kindles under your feet: your spells\' power rises by 6% for 12 s, and 4% more for every skill that lands meanwhile (up to 18%).', 'El motor de calor se enciende bajo tus pies: el poder de tus hechizos sube un 6 % durante 12 s, y un 4 % más por cada habilidad que acierte mientras tanto (hasta un 18 %).') },
    run(c) {
      const g = c.g, p = c.p, core = c.core; let n = 0, glow = 0; const seen = new Set();
      play('sv4_129_kindle', .9);
      runStd(c, { buffAt: .3, buff(c) {
        c.kit.wall(p.pos, { color: '#ff7a1a', r0: .4, r1: 1.5, h: 1.6, layers: 3, life: .45 });
        sparks(g, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, 10, { colors: ['#ffc84a', '#ff6a1a', '#fff0c0'], speed: 1.2, gravity: -4, life: .8, size: .08 });
        const m = vox('grate.08', GRATE, GRATE_PAL, { px: .08, depth: 1, outline: false });
        const ent = lasting(c, c.kit.add(m, 12, (e, k) => {
          const gy = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y); m.position.set(p.pos.x, gy + .05, p.pos.z); m.rotation.set(-PI / 2, 0, e.t * (.6 + n * .5));
          glow = Math.max(0, glow - .02); const s = (e.t < .25 ? e.t / .25 : 1) * (1 + n * .1 + glow * .15); m.scale.set(s, s, 1);
          setOpacity(m, (.5 + n * .14 + glow * .2) * (k > .96 ? (1 - k) / .04 : 1));
        }), 12);
        const off = core.on((ev) => {
          if (ev.type === 'cleanup' && ev.cast === c) { off(); return; }
          if (ev.type !== 'strike' || !ev.cast || ev.cast === c || ev.cast.id === c.id || ent.dead || n >= HEAT.max || seen.has(ev.cast.serial)) return;
          seen.add(ev.cast.serial);
          if (!heatTo(g, c, n + 1)) return;
          n++; glow = 1;
          c.kit.wall(p.pos, { color: n === HEAT.max ? '#fff0c0' : '#ff9a3a', r0: .4, r1: 1.4 + n * .2, h: 1 + n * .3, layers: 2, life: .35 });
          play('sv4_129_stoke', .6 + n * .1);
        });
        play('sv4_129_roar', .8);
      } });
    },
    sfx: {
      sv4_129_kindle: { rv: .2, f(A, t) { A.crk(t, .3, [20, 80], .18, 2200); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.3, 700]], a: .1, d: .2, v: .4 }); } },
      sv4_129_roar: { rv: .35, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 500], [.15, 2600], [.5, 400]], a: .02, d: .45, v: .4 }); A.tone(t, { w: 'sawtooth', fc: [[0, 70], [.4, 95]], a: .05, d: .4, v: .1, filt: ['lowpass', 500] }); } },
      sv4_129_stoke: { rv: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 800], [.08, 3000], [.25, 600]], a: .005, d: .22, v: .4 }); A.metal(t, 330, [1, 2.1], [.25, .1], [.3, .2], .08); } },
    },
  },

  // ---- Ash Prison (CONTROL): eight charcoal bars split with ember seams rise round the spot she chooses: up to 4 foes inside are
  // held fast 1.5 s, then the bars crumble to ash and they wade on slowed 40% for 4 s. No damage; it keeps its cooldown
  'SKL-130': {
    e: { tgt: 'point', range: 8, radius: 2.2, cap: 4, los: true, anim: 'summon', pv: 76, dur: .7, el: 'fire', tags: ['magic', 'control', 'root', 'slow'], hits: [], cost: 28, cd: 14,
      desc: L('כלא של עמודי פחם צומח סביב המקום שנבחר: עד 4 אויבים בתוכו נתקעים למשך 1.5 שניות, ואז העמודים מתפוררים לאפר והם מואטים ב-40% למשך 4 שניות.', 'A prison of charcoal bars rises round the spot you choose: up to 4 foes inside are held for 1.5 s, then the bars crumble to ash and they are slowed by 40% for 4 s.', 'Una prisión de barras de carbón surge alrededor del punto que eliges: hasta 4 enemigos dentro quedan sujetos 1,5 s; luego las barras se deshacen en ceniza y quedan ralentizados un 40 % durante 4 s.') },
    run(c) {
      const g = c.g, core = c.core; let held = [];
      play('sv4_130_grind', .8);
      runStd(c, {});
      c.finish(2.2);
      c.at(.3, 'launch', () => {
        const P = c.point; if (!P) return;
        c.kit.groundMark(P, { kind: 'crack', r: 2.4, color: '#5a3a2a', life: 2.1, grow: .2 });
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8, x = P.x + Math.sin(a) * 2.2, z = P.z + Math.cos(a) * 2.2, gy = c.kit.raw.ground(x, z, P.y);
          const b = vox('bar.13', BAR, BAR_PAL, { px: .13, depth: 3, outline: false }); b.rotation.set(0, a, (i % 2 ? .06 : -.06));
          c.kit.add(b, 1.85, (e) => {
            const t = e.t, up = t < .15 ? ease(t / .15) : 1, sink = t > 1.6 ? (t - 1.6) / .25 : 0;
            b.position.set(x, gy - 1.2 + up * 2.25 - sink * 1.6, z); setOpacity(b, 1 - sink);
          });
        }
        sparks(g, { x: P.x, y: P.y + .2, z: P.z }, 10, { colors: ['#ff6a1a', '#3a2e26', '#8a7a70'], speed: 2.4, gravity: 3, life: .6, size: .1 });
      });
      c.at(.45, 'impact', () => {
        const P = c.point; if (!P) return;
        held = core.targets({ kind: 'circle', x: P.x, z: P.z, r: 2.2, cap: 4, los: { x: P.x, z: P.z } });
        for (const f of held) { core.cc(c, f, { k: 'root', dur: 1.5, elite: .5, boss: 0 }, P); c.kit.flash(topOf(f, .5), { color: '#ff8a3a', r: .8, life: .15 }); }
        g.shake?.(.12); play('sv4_130_shut', .9);
      });
      c.at(1.95, 'impact', () => {
        const P = c.point; if (!P) return;
        for (const f of held) { if (!alive(f) || (f.slow >= 1 && f.slowT > .12)) continue; if (f.slow >= 1) { f.slow = 0; f.slowT = 0; } core.cc(c, f, { k: 'slow', amt: .4, dur: 4 }, P); } // (the root's own hold ends first: slowBy keeps the larger)
        c.kit.debris({ x: P.x, y: P.y + .8, z: P.z }, { n: 12, colors: ['#8a7a70', '#4a3e36', '#c8b8a8'], size: .14, speed: 2.6, up: 1.5, gravity: 4, life: 1.1, r0: 2 });
        play('sv4_130_crumble', .8);
      });
    },
    sfx: {
      sv4_130_grind: { rv: .25, f(A, t) { A.nz(t + .25, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.2, 900]], a: .02, d: .2, v: .5 }); A.crk(t + .25, .2, [40, 120], .22, 1600, 'bandpass'); } },
      sv4_130_shut: { rv: .35, f(A, t) { A.tone(t, { fc: [[0, 130], [.2, 55]], a: .002, d: .22, v: .5 }); A.crk(t, .15, 160, .3, 2000); A.metal(t, 260, [1, 2.3], [.3, .1], [.25, .15], .06); } },
      sv4_130_crumble: { rv: .3, f(A, t) { A.crk(t, .45, [200, 20], .25, 1400); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 1500], [.4, 300]], a: .01, d: .4, v: .3 }); } },
    },
  },

  // ---- Inferno Ribbon (AOE): a ribbon of fire leaves her hand, reaches the foe she points at and coils round it, rising and
  // tightening: four turns, each a blow on it and on every foe close to it (5 at most)
  'SKL-131': {
    e: { tgt: 'mark', range: 9, radius: 2.4, cap: 5, los: true, anim: 'wave', pv: 77, dur: 1, el: 'fire', tags: ['magic', 'fire', 'aoe'],
      hits: [{ at: .38, beu: .6, n: 4, every: .14, r: 2.4 }], cost: 34,
      desc: L('סרט של אש יוצא מהיד, מגיע לאויב שנבחר עד 9 מטרים ומתפתל סביבו ארבע פעמים: כל פיתול פוגע בו ובכל אויב קרוב אליו (עד 5).', 'A ribbon of fire leaves your hand, reaches the foe you choose up to 9 m away and coils round it four times: each coil strikes it and every foe close to it (5 at most).', 'Una cinta de fuego sale de tu mano, alcanza al enemigo elegido a hasta 9 m y se enrosca a su alrededor cuatro veces: cada vuelta lo golpea a él y a cada enemigo cercano (5 como máximo).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_131_unfurl', .85);
      c.at(.1, null, () => {
        const T = c.markTgt, aim = T ? null : c.aimPoint(9), x0 = p.pos.x + Math.sin(p.facing) * .5, z0 = p.pos.z + Math.cos(p.facing) * .5, y0 = p.pos.y + 1.3;
        // the ribbon: fourteen pooled embers along the head's last positions (a ring of numbers, shifted in place: no allocation)
        const N = 14, H = new Float32Array(N * 3), segs = [];
        for (let j = 0; j < N; j++) { H[j * 3] = x0; H[j * 3 + 1] = y0; H[j * 3 + 2] = z0; const m = vox('rib.08', BLOB, FLAME_PAL, { px: .08, depth: 3, outline: false }); m.position.set(x0, y0, z0); m.scale.setScalar(.01); segs.push(m); c.kit.add(m, .9); }
        // the head: out to the foe (.1-.3), then four turns round it, rising and tightening (.3-.95)
        c.kit.add(null, .9, (e, k) => {
          const t = e.t, cx = T ? T.pos.x : aim.x, cz = T ? T.pos.z : aim.z, cy = (T ? T.pos.y : aim.y) + .4; let hx, hy, hz;
          if (t < .2) { const q = t / .2; hx = x0 + (cx - x0) * q; hy = y0 + (cy + .2 - y0) * q; hz = z0 + (cz - z0) * q; }
          else { const q = Math.min(1, (t - .2) / .65), a = q * TAU * 4, r = 1.6 - q; hx = cx + Math.sin(a) * r; hy = cy + q * 1.6; hz = cz + Math.cos(a) * r; }
          H.copyWithin(3, 0, (N - 1) * 3); H[0] = hx; H[1] = hy; H[2] = hz;
          const fade = k > .85 ? (1 - k) / .15 : 1;
          for (let j = 0; j < N; j++) { segs[j].position.set(H[j * 3], H[j * 3 + 1], H[j * 3 + 2]); segs[j].scale.setScalar((1.5 - j * .075) * fade); }
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          for (const f of foes) c.kit.flash(topOf(f, .5), { color: i % 2 ? '#ffc84a' : '#ff6a1a', r: .7, life: .12 });
          if (i === 3) { c.kit.shock(ctr, { color: '#ff7a1a', r0: .4, r1: 2.6, life: .3 }); sparks(g, { x: ctr.x, y: ctr.y + 2, z: ctr.z }, 8, { colors: ['#ffc84a', '#ff6a1a'], speed: 2, gravity: 4, life: .5, size: .08 }); }
          if (foes.length) play('sv4_131_lash', .6 + i * .1);
        },
      });
    },
    sfx: {
      sv4_131_unfurl: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [.3, 2000], [.9, 900]], a: .05, d: .8, v: .22, am: [14, .4] }); A.crk(t, .9, 40, .12, 2600); } },
      sv4_131_lash: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.1, 700]], a: .003, d: .1, v: .4 }); A.crk(t, .08, 80, .15, 3000); } },
    },
  },

  // ---- Scorch Field (AOE): a carpet of fire spreads over the circle she chooses (telegraphed): flame tongues lick up all over it
  // for 3 s and every foe on it (8 at most) is burnt six times
  'SKL-132': {
    e: { tgt: 'point', range: 9, radius: 3.4, cap: 8, los: true, tele: true, anim: 'quake', pv: 78, dur: .7, el: 'fire', tags: ['magic', 'fire', 'aoe', 'zone'],
      hits: [{ at: .5, beu: .4, n: 6, every: .5 }], cost: 34,
      desc: L('שטיח של אש נפרש על השטח שנבחר: לשונות אש מתרוממות ממנו 3 שניות, וכל אויב עליו (עד 8) נשרף שש פעמים.', 'A carpet of fire spreads over the ground you choose: flame tongues lick up from it for 3 s, and every foe on it (8 at most) is burnt six times.', 'Una alfombra de fuego se extiende sobre el terreno que eliges: lenguas de llama brotan de ella durante 3 s y cada enemigo encima (8 como máximo) arde seis veces.') },
    run(c) {
      const g = c.g;
      const SPOT = [[0, 0], [.4, .55], [1.5, .7], [2.6, .62], [3.7, .75], [4.8, .58], [5.8, .7], [2.1, .3], [4.3, .32]];
      play('sv4_132_draw', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.4, life, color: '#ff6a1a' }); },
        impact(c, h, ctr, foes, i) {
          if (i === 0) {
            c.kit.groundMark(ctr, { kind: 'scorch', r: 3.6, color: '#ff6a1a', life: 3, grow: .08, fade: .15 });
            c.kit.wall(ctr, { color: '#ff7a1a', r0: .5, r1: 3.6, h: .5, layers: 2, life: .35 });
            for (let j = 0; j < SPOT.length; j++) {
              const [a, r] = SPOT[j], x = ctr.x + Math.sin(a) * r * 3.2, z = ctr.z + Math.cos(a) * r * 3.2, gy = c.kit.raw.ground(x, z, ctr.y), ph = j * 1.7;
              const m = vox('flame.09', FLAME, FLAME_PAL, { px: .09, depth: 1, outline: false });
              c.kit.add(m, 2.85, (e, k, dt, cam) => {
                if (cam) m.rotation.y = Math.atan2(cam.position.x - x, cam.position.z - z);
                const fl = .75 + Math.abs(Math.sin(e.t * 7 + ph)) * .55, s = e.t < .15 ? e.t / .15 : k > .9 ? (1 - k) / .1 : 1;
                m.scale.set(s, s * fl, s); m.position.set(x, gy + .36 * s * fl, z);
              });
            }
            play('sv4_132_whoomp', .9);
          }
          if (foes.length) { for (const f of foes) c.kit.flash(topOf(f, .4), { color: '#ff8a3a', r: .6, life: .12 }); play('sv4_132_burn', .5); }
          sparks(g, { x: ctr.x, y: ctr.y + .4, z: ctr.z }, 4, { colors: ['#ffc84a', '#ff6a1a'], speed: 1.6, gravity: -2, life: .7, size: .08 });
        },
      });
    },
    sfx: {
      sv4_132_draw: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 300], [.45, 1200]], a: .2, d: .25, v: .25 }); } },
      sv4_132_whoomp: { rv: .35, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 400], [.1, 2600], [.5, 500]], a: .01, d: .5, v: .55 }); A.tone(t, { fc: [[0, 110], [.3, 50]], a: .005, d: .3, v: .4 }); A.crk(t + .05, .6, 60, .18, 2400); } },
      sv4_132_burn: { rv: .15, f(A, t) { A.crk(t, .2, 50, .14, 2600); A.nz(t, { type: 'lowpass', f: 1500, a: .01, d: .15, v: .15 }); } },
    },
  },

  // ---- Ember Shield (BUFF): a wall of fire closes round her into a ring of embers at her feet: a fire shell takes blows worth
  // 12% of her health for 8 s, and a foe that strikes her from close by is lashed back with an ember whip (at most every .6 s)
  'SKL-133': {
    e: { tgt: 'self', anim: 'aegis', pv: 79, dur: .55, el: 'fire', tags: ['buff', 'shield', 'fire', 'thorns'], buff: { guard: .1, dur: 8, group: 'ember', rank: 1 }, cost: 30, cd: 22,
      desc: L('שריון של גחלים: מגן אש בולע נזק של 12% מהבריאות למשך 8 שניות, וכל אויב שמכה מקרוב חוטף הצלפת גחל בחזרה. בזמן הזה הנזק שנספג קטן ב-10%.', 'An armour of embers: a fire shell absorbs damage worth 12% of your health for 8 s, and any foe that strikes you from close by is lashed back by an ember whip. Meanwhile you take 10% less damage.', 'Una armadura de brasas: un escudo de fuego absorbe daño por el 12 % de tu salud durante 8 s, y cada enemigo que te golpee de cerca recibe un latigazo de brasa. Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core;
      play('sv4_133_rise', .9);
      runStd(c, { buffAt: .25, buff(c) {
        shield(g, { pct: .12, time: 8 });
        c.kit.wall(p.pos, { color: '#ff6a1a', r0: 1.8, r1: .9, h: 2.1, layers: 3, life: .4 });
        sparks(g, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, 10, { colors: ['#ffc84a', '#ff6a1a', '#c83a10'], speed: 1.8, gravity: 2, life: .6, size: .08 });
        const ring = lasting(c, c.kit.groundMark(p.pos, { kind: 'shield', r: 1.15, color: '#ff7a1a', life: 8, grow: .05, fade: .06, opacity: .85, upd(e) {
          const o = e.obj; o.position.x = p.pos.x; o.position.z = p.pos.z; o.position.y = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .05; o.rotation.z += .01;
        } }), 8);
        let next = 0;
        hurtMods(g).list.push({ until: (g.time || 0) + 8, ent: ring, fn: (a, from) => {
          const t = g.time || 0; if (t < next || !from || !Number.isFinite(from.x)) return a;
          let foe = null, bd = 3.5;
          for (const e of g.enemies || []) { if (!alive(e)) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 4.5) { bd = d; foe = e; } }
          if (!foe || c.done) return a;
          next = t + .6;
          core.strike(c, foe, .6, { from: p.pos });
          link(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, topOf(foe, .55), { pal: BOLT_FIRE, pk: 'f', life: .2, w: 1.2 });
          c.kit.flash(topOf(foe, .55), { color: '#ffb43a', r: .9, life: .15 });
          play('sv4_133_lash', .8);
          return a;
        } });
        play('sv4_133_seal', .8);
      } });
    },
    sfx: {
      sv4_133_rise: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 500], [.25, 2200]], a: .05, d: .25, v: .35 }); A.crk(t, .25, 40, .15, 2400); } },
      sv4_133_seal: { rv: .4, f(A, t) { A.metal(t, 392, [1, 2.02, 3.1], [.3, .18, .08], [.6, .4, .25], .09); A.nz(t, { type: 'lowpass', fc: [[0, 1800], [.4, 500]], a: .005, d: .35, v: .25 }); } },
      sv4_133_lash: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 1200], [.08, 3800]], a: .002, d: .08, v: .3 }); A.crk(t + .02, .12, 120, .2, 3000); } },
    },
  },

  // ---- Furnace Pulse (AOE): she stamps and the furnace in her breathes out three times: three widening heat waves round her,
  // each a blow on every foe near (8 at most); the third, white-hot, throws them back
  'SKL-134': {
    e: { tgt: 'around', radius: 4, cap: 8, los: true, anim: 'slam', pv: 80, dur: .95, el: 'fire', tags: ['magic', 'fire', 'aoe'],
      hits: [{ at: .28, beu: .7, n: 3, every: .24 }], cc: [{ k: 'push', amt: 2.2, every: 3, elite: .5, boss: 0 }], cost: 38,
      desc: L('הכבשן נושם שלוש פעמים: שלושה גלי חום מתרחבים סביבך פוגעים בכל אויב קרוב (עד 8), והגל השלישי, הלוהט מכולם, הודף אותם.', 'The furnace breathes three times: three widening heat waves round you strike every foe near (8 at most), and the third, the hottest, throws them back.', 'El horno respira tres veces: tres olas de calor cada vez más amplias golpean a cada enemigo cercano (8 como máximo), y la tercera, la más ardiente, los repele.') },
    run(c) {
      const g = c.g, p = c.p;
      const COL = ['#c83a10', '#ff7a1a', '#fff0c0'], R = [2.6, 3.4, 4.3];
      play('sv4_134_draw', .8);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          c.kit.wall(p.pos, { color: COL[i], r0: .5, r1: R[i], h: .6 + i * .35, layers: i === 2 ? 3 : 2, life: .3 + i * .06 });
          if (i === 0) c.kit.groundMark(p.pos, { kind: 'scorch', r: 2, color: '#ff6a1a', life: 1.4 });
          if (i === 2) { c.kit.flash({ x: p.pos.x, y: p.pos.y + .8, z: p.pos.z }, { color: '#fff0c0', r: 2.4, life: .2 }); g.shake?.(.2); g.hitstop?.(.04); }
          for (const f of foes) c.kit.flash(topOf(f, .5), { color: COL[i], r: .7 + i * .15, life: .12 });
          sparks(g, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, 4 + i * 3, { colors: ['#ffc84a', '#ff6a1a'], speed: 3 + i, gravity: 3, life: .45, size: .08 });
          play('sv4_134_wave', .6 + i * .2);
        },
      });
    },
    sfx: {
      sv4_134_draw: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.25, 600]], a: .15, d: .1, v: .4 }); } },
      sv4_134_wave: { rv: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.2, 500]], a: .005, d: .2, v: .45 }); A.tone(t, { fc: [[0, 95], [.2, 45]], a: .002, d: .2, v: .45 }); } },
    },
  },

  // ---- Prometheus' Wrath (ULTIMATE II): a circle of warning on the ground (the telegraph); high over it a bird of the stolen fire
  // spreads its wings and wheels once, then dives and bursts: every foe within 5 m (10 at most) is struck hard, burns 4 s, and
  // the light ones are thrown up; burning feathers drift down
  'SKL-135': {
    e: { tgt: 'point', range: 10, radius: 5, cap: 10, los: true, tele: true, anim: 'ult', pv: 81, dur: 2.2, el: 'fire', tags: ['magic', 'fire', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: 1.35, beu: 2.6, heavy: true }], dot: { kind: 'burn', n: 4, every: 1, beu: .15, rule: 'refresh' }, cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 250, cd: 90,
      desc: L('עוף האש של פרומתאוס מופיע גבוה מעל המקום שנבחר, מסתובב, צולל ומתפוצץ: כל אויב ברדיוס 5 מטרים (עד 10) נפגע קשות ובוער 4 שניות, והקלים עפים באוויר.', 'Prometheus\' fire bird appears high above the spot you choose, wheels, dives and bursts: every foe within 5 m (10 at most) is struck hard and burns for 4 s, and the light ones are thrown up.', 'El ave de fuego de Prometeo aparece muy alto sobre el punto que eliges, gira, se lanza en picado y estalla: cada enemigo a 5 m (10 como máximo) recibe un golpe fuerte y arde 4 s, y los ligeros salen despedidos.') },
    run(c) {
      const g = c.g; let P = null;
      play('sv4_135_call', 1);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 5, life, color: '#ff5a1a' }); },
        impact(c, h, ctr, foes) {
          c.kit.wall(ctr, { color: '#ff7a1a', r0: .8, r1: 5.6, h: 1.8, layers: 3, life: .55 });
          c.kit.flash({ x: ctr.x, y: ctr.y + 1.4, z: ctr.z }, { color: '#fff0c0', r: 5, life: .3 });
          c.kit.groundMark(ctr, { kind: 'scorch', r: 4.6, color: '#ff5a1a', life: 2.4 });
          c.kit.debris({ x: ctr.x, y: ctr.y + 2.5, z: ctr.z }, { n: 14, colors: ['#ffc84a', '#ff6a1a', '#c83a10'], size: .16, speed: 3, up: 3, gravity: 3, life: 1.6, r0: 1 });
          for (const f of foes) c.kit.flash(topOf(f, .5), { color: '#ffb43a', r: 1, life: .2 });
          g.flash?.(.12, '#ffd8a0'); g.shake?.(.55); g.hitstop?.(.08); play('sv4_135_burst', 1);
        },
      });
      // the bird: appears over the point at .15, wheels once 9 m up (.15-.8), dives onto it (.8-1.35)
      c.at(.15, null, () => {
        P = c.point; if (!P) return;
        const b = vox('bird.22', BIRD, BIRD_PAL, { px: .22, depth: 2, outline: false }); b.rotation.order = 'YZX';
        const pos = { x: P.x, y: P.y + 9, z: P.z };
        c.kit.add(b, 1.2, (e) => {
          const t = e.t; let yaw, pitch;
          if (t < .65) { const a = t / .65 * TAU + PI; pos.x = P.x + Math.sin(a) * 3; pos.z = P.z + Math.cos(a) * 3; pos.y = P.y + 9 + Math.sin(t * 6) * .2; yaw = a + PI / 2; pitch = 0; }
          else { const q = Math.min(1, (t - .65) / .55), qq = q * q, sx = P.x + Math.sin(PI) * 3, sz = P.z + Math.cos(PI) * 3; pos.x = sx + (P.x - sx) * qq; pos.z = sz + (P.z - sz) * qq; pos.y = P.y + 9 - 8.5 * qq; yaw = Math.atan2(P.x - sx, P.z - sz); pitch = -1.2 * Math.min(1, q * 2); }
          b.position.set(pos.x, pos.y, pos.z); b.rotation.set(-PI / 2, yaw - PI / 2, pitch);
          const flap = t < .65 ? .8 + Math.abs(Math.sin(t * 12)) * .25 : .7; b.scale.set(1, flap, 1);
          setOpacity(b, t < .1 ? t / .1 : t > 1.15 ? 0 : 1);
        });
        c.kit.trail(() => pos, { color: '#ff6a1a', size: .35, life: .35, dur: 1.2, every: .02, jitter: .25 });
        play('sv4_135_screech', .8);
      });
    },
    sfx: {
      sv4_135_call: { rv: .5, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 300], [1.2, 1600]], a: .6, d: .6, v: .35 }); A.tone(t, { w: 'sawtooth', fc: [[0, 55], [1.2, 80]], a: .4, d: .8, v: .1, filt: ['lowpass', 400] }); } },
      sv4_135_screech: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 1400], [.25, 2200], [.6, 900]], a: .02, d: .55, v: .05, filt: ['bandpass', 1800, 3], vib: [12, 60, .05] }); A.tone(t + .65, { w: 'sawtooth', fc: [[0, 2400], [.5, 700]], a: .02, d: .5, v: .06, filt: ['bandpass', 1600, 2] }); } },
      sv4_135_burst: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 100], [.5, 32]], a: .002, d: .55, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .6, v: 1 }); A.nz(t, { type: 'lowpass', fc: [[0, 4000], [.8, 600]], a: .005, d: .8, v: .5 }); A.crk(t + .05, .9, [120, 20], .3, 2600); } },
    },
  },

  // ================================================================================== job 3: Storm Caller (Zeus' lightning)
  // ---- Volt Spear (STRIKE): a javelin of lightning with a gold head, thrown flat and fast at one foe up to 12 m; where it bites,
  // a bolt answers from the sky and an ordinary foe reels
  'SKL-136': {
    e: { tgt: 'proj', range: 12, speed: 34, cap: 1, los: true, anim: 'throw', pv: 82, dur: .5, el: 'lightning', tags: ['magic', 'lightning', 'projectile', 'single'],
      hits: [{ at: .26, beu: 2.6, travel: true }], cc: [{ k: 'stagger', dur: .35, elite: .5, boss: 0 }], cost: 40,
      desc: L('חנית ברק מדויקת נזרקת אל אויב אחד עד 12 מטרים, וברק עונה לה מהשמיים. אויב רגיל מתנודד.', 'A precise spear of lightning thrown at one foe up to 12 m away, and a bolt answers it from the sky. An ordinary foe reels.', 'Una lanza de rayo precisa lanzada a un enemigo a hasta 12 m, y un rayo le responde desde el cielo. Un enemigo normal se tambalea.') },
    run(c) {
      const g = c.g;
      play('sv4_136_charge', .8);
      runStd(c, {
        launch(c, from) {
          const m = voxZ('vspear.07', VSPEAR, VSPEAR_PAL, { px: .07, depth: 1, outline: false }); m.position.set(from.x, from.y, from.z);
          play('sv4_136_throw', .8);
          return c.kit.add(m, 1, (e) => { const j = (((e.t * 40) | 0) % 2) * .15; m.scale.set(1, 1 + j, 1 + j); });
        },
        fly(c, pos) { if (Math.random() < .5) sparks(g, pos, 1, { colors: ['#e8f4ff', '#7ac8ff'], speed: 1.4, gravity: 0, life: .18, size: .06 }); },
        contact(c, P, foe) {
          const B = foe ? { x: foe.pos.x, y: foe.pos.y, z: foe.pos.z } : { x: P.x, y: c.kit.raw.ground(P.x, P.z, P.y - 1), z: P.z };
          pillar(c, B, 4.5, { life: .22, drop: .05, w: 1.1 });
          c.kit.flash({ x: B.x, y: B.y + 1.1, z: B.z }, { color: '#bfe4ff', r: 1.4, life: .2 });
          c.kit.shock(B, { color: '#7ac8ff', r0: .3, r1: 1.6, life: .28 });
          sparks(g, { x: B.x, y: B.y + 1, z: B.z }, 8, { colors: ['#ffffff', '#7ac8ff', '#ffd24a'], speed: 3, gravity: 4, life: .4, size: .07 });
          if (foe) g.hitstop?.(.05);
          play(foe ? 'sv4_136_hit' : 'sv4_136_crack', .9);
        },
      });
    },
    sfx: {
      sv4_136_charge: { rv: .15, f(A, t) { const z = A.tone(t, { w: 'sawtooth', fc: [[0, 120], [.25, 240]], a: .02, d: .25, v: .06, filt: ['bandpass', 2000, 1] }); A.lfo(t, .25, 30, 40, z.osc.frequency, 'square'); } },
      sv4_136_throw: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2600], [.12, 1200]], a: .003, d: .12, v: .3 }); A.crk(t, .12, 200, .2, 4500); } },
      sv4_136_hit: { rv: .4, f(A, t) { A.crk(t, .2, [400, 60], .45, 5000); A.tone(t, { fc: [[0, 160], [.3, 50]], a: .002, d: .3, v: .55 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .35, v: .7 }); } },
      sv4_136_crack: { rv: .3, f(A, t) { A.crk(t, .2, [300, 40], .3, 5000); A.nz(t, { type: 'lowpass', f: 1500, d: .2, v: .3 }); } },
    },
  },

  // ---- Static Crown (BUFF): a bolt drops onto her head and leaves a crown of static there, a gold band with five crackling
  // spikes that hovers over her for 12 s: critical chance +12% and casting speed +10%. A blessing of her own hand, nothing round
  // her body (Stormheart's storm is the aura)
  'SKL-137': {
    e: { tgt: 'self', anim: 'thunder', pv: 83, dur: .55, el: 'lightning', tags: ['buff', 'lightning', 'crit'], buff: { crit: .12, atkSpeed: .1, dur: 12, group: 'crown', rank: 1 }, cost: 40, cd: 26,
      desc: L('ברק נוחת על הראש ומשאיר כתר של חשמל סטטי: למשך 12 שניות הסיכוי לפגיעה קריטית עולה ב-12% ומהירות ההטלה ב-10%.', 'A bolt lands on your head and leaves a crown of static: for 12 s your critical chance rises by 12% and your casting speed by 10%.', 'Un rayo cae sobre tu cabeza y deja una corona de estática: durante 12 s tu probabilidad de crítico sube un 12 % y tu velocidad de lanzamiento un 10 %.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_137_build', .8);
      runStd(c, { buffAt: .22, buff(c) {
        pillar(c, { x: p.pos.x, y: p.pos.y + 2, z: p.pos.z }, 5, { life: .2, drop: .04, w: .9 });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 2.1, z: p.pos.z }, { color: '#e8f4ff', r: 1.4, life: .2 });
        c.kit.shock(p.pos, { color: '#7ac8ff', r0: .3, r1: 1.4, life: .25 });
        const m = vox('crown.06', CROWN, CROWN_PAL, { px: .06, depth: 2, outline: false });
        lasting(c, c.kit.add(m, 12, (e, k, dt, cam) => {
          m.position.set(p.pos.x, p.pos.y + 2.35 + Math.sin(e.t * 2.5) * .04, p.pos.z); bill(m, cam);
          const j = (((e.t * 24) | 0) % 5 === 0) ? 1.15 : 1, s = e.t < .2 ? e.t / .2 : 1; m.scale.set(s, s * j, s);
          setOpacity(m, k > .97 ? (1 - k) / .03 : 1);
          if (Math.random() < .04) sparks(g, { x: p.pos.x + (Math.random() - .5) * .9, y: p.pos.y + 2.55, z: p.pos.z }, 1, { colors: ['#ffffff', '#8ad0ff'], speed: .8, gravity: 0, life: .15, size: .05 });
        }), 12);
        play('sv4_137_crown', .8);
      } });
    },
    sfx: {
      sv4_137_build: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 2000], [.2, 6000]], a: .1, d: .1, v: .1, am: [40, .7] }); } },
      sv4_137_crown: { rv: .45, f(A, t) { A.crk(t, .15, [300, 60], .35, 5000); A.metal(t + .03, 1568, [1, 1.5, 2.01], [.25, .15, .1], [.6, .4, .3], .06); A.tone(t + .03, { w: 'triangle', f: 2093, a: .005, d: .5, v: .03 }); } },
    },
  },

  // ---- Storm Drum (STRIKE): a drum of storm cloud with a gold rim appears over one foe up to 9 m; she beats it four times, boom,
  // boom, ba-BOOM: each beat a bolt straight down onto the foe, the last the heaviest (an ordinary foe reels from it)
  'SKL-138': {
    e: { tgt: 'mark', range: 9, cap: 1, los: true, anim: 'flurry', pv: 84, dur: .95, el: 'lightning', tags: ['magic', 'lightning', 'single', 'combo'],
      hits: [{ at: .22, beu: .7 }, { at: .44, beu: .7 }, { at: .62, beu: .6 }, { at: .74, beu: 1.2, heavy: true }], cost: 44,
      desc: L('תוף של סערה מופיע מעל אויב אחד עד 9 מטרים: ארבע פעימות ברק בקצב, בום, בום, בה-בום, והאחרונה כבדה מכולן ומטלטלת אויב רגיל.', 'A storm drum appears over one foe up to 9 m away: four lightning beats in rhythm, boom, boom, ba-boom, the last the heaviest; an ordinary foe reels from it.', 'Un tambor de tormenta aparece sobre un enemigo a hasta 9 m: cuatro latidos de rayo con ritmo, bum, bum, ba-bum, el último el más fuerte; un enemigo normal se tambalea.') },
    run(c) {
      const g = c.g, core = c.core; let beat = 0;
      const drumAt = () => { const T = c.markTgt, A = T || c.aimPoint(9); return { x: A.pos ? A.pos.x : A.x, y: (A.pos ? A.pos.y : A.y) + 3.4, z: A.pos ? A.pos.z : A.z }; };
      c.at(.06, null, () => {
        const m = vox('drum.1', DRUM, DRUM_PAL, { px: .1, depth: 2, outline: false });
        c.kit.add(m, .92, (e, k) => {
          const P = drumAt(); m.position.set(P.x, P.y, P.z); m.rotation.set(-PI / 2, 0, e.t * .8);
          beat = Math.max(0, beat - .08); const s = (e.t < .12 ? e.t / .12 : 1) * (1 - beat * .25); m.scale.set(s, s, 1 + beat); setOpacity(m, k > .85 ? (1 - k) / .15 : 1);
        });
        play('sv4_138_appear', .7);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const last = h.heavy, f = foes[0], D = drumAt(), B = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : { x: D.x, y: D.y - 3.4, z: D.z };
          beat = 1;
          pillar(c, B, 3.3, { life: last ? .25 : .14, drop: .03, w: last ? 1.6 : .9, pal: last ? BOLT_GOLD : BOLT_PAL, pk: last ? 'g' : 'b' });
          c.kit.shock(B, { color: last ? '#ffd24a' : '#7ac8ff', r0: .3, r1: last ? 2 : 1.1, life: .25 });
          if (f) c.kit.flash(topOf(f, .55), { color: last ? '#fff2c0' : '#bfe4ff', r: last ? 1.4 : .8, life: .14 });
          if (last && f) { core.cc(c, f, { k: 'stagger', dur: .4, elite: .5, boss: 0 }); g.hitstop?.(.05); g.shake?.(.15); }
          play(last ? 'sv4_138_boom' : 'sv4_138_beat', .8 + i * .05);
        },
      });
    },
    sfx: {
      sv4_138_appear: { rv: .3, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 150], [.2, 400]], a: .08, d: .15, v: .35 }); } },
      sv4_138_beat: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 140], [.12, 60]], a: .002, d: .14, v: .7 }); A.crk(t, .08, 300, .25, 5000); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .1, v: .5 }); } },
      sv4_138_boom: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 120], [.3, 40]], a: .002, d: .35, v: .9 }); A.crk(t, .25, [500, 50], .45, 5000); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .35, v: .9 }); A.metal(t, 880, [1, 1.5], [.2, .1], [.4, .3], .05); } },
    },
  },

  // ---- Lightning Loom (STRIKE): she sweeps her hand and threads of lightning stretch between the foe she points at and every foe
  // round it (5 at most), woven like a loom: a loop through them all and a spoke from each to the first. Three pulses run through
  // the weave, each a blow on all of them
  'SKL-139': {
    e: { tgt: 'mark', range: 9, radius: 4.5, cap: 5, los: true, anim: 'sweep', pv: 85, dur: .9, el: 'lightning', tags: ['magic', 'lightning', 'aoe', 'chain'],
      hits: [{ at: .3, beu: .8, n: 3, every: .2, r: 4.5 }], cost: 42,
      desc: L('חוטי ברק נמתחים בין האויב שנבחר (עד 9 מטרים) לבין כל האויבים סביבו (עד 5), שזורים כמו נול: שלוש פעימות עוברות בחוטים ופוגעות בכולם.', 'Threads of lightning stretch between the foe you choose (up to 9 m away) and every foe round it (5 at most), woven like a loom: three pulses run through them and strike them all.', 'Hilos de rayo se tienden entre el enemigo que eliges (a hasta 9 m) y cada enemigo a su alrededor (5 como máximo), tejidos como un telar: tres pulsos los recorren y golpean a todos.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_139_spin', .8);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          if (!foes.length) { if (i === 0) play('sv4_136_crack', .5); return; }
          const first = foes[0], hand = at(p, p.facing + .4, .5, 1.3), life = .19, pal = i === 2 ? BOLT_GOLD : BOLT_PAL, pk = i === 2 ? 'g' : 'b';
          if (i === 0) link(c, hand, topOf(first, .55), { life, pal, pk, w: 1.1 });
          // the loop: the foes in order of their angle round the first, each to the next; the spokes: each to the first
          const rest = foes.slice(1).sort((a, b) => Math.atan2(a.pos.x - first.pos.x, a.pos.z - first.pos.z) - Math.atan2(b.pos.x - first.pos.x, b.pos.z - first.pos.z));
          for (let j = 0; j < rest.length; j++) {
            link(c, topOf(first, .55), topOf(rest[j], .55), { life, pal, pk, v: (i + j) % 3 });
            if (rest.length > 1 && (j < rest.length - 1 || rest.length > 2)) link(c, topOf(rest[j], .5), topOf(rest[(j + 1) % rest.length], .5), { life, pal, pk, v: (i + j + 1) % 3, w: .8 });
          }
          for (const f of foes) c.kit.flash(topOf(f, .55), { color: i === 2 ? '#fff2c0' : '#bfe4ff', r: .7, life: .12 });
          play('sv4_139_pulse', .7 + i * .1);
        },
      });
    },
    sfx: {
      sv4_139_spin: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1000], [.3, 3000]], a: .05, d: .25, v: .16, am: [35, .6] }); } },
      sv4_139_pulse: { rv: .3, f(A, t) { const z = A.tone(t, { w: 'sawtooth', f: 180, a: .002, d: .16, v: .14, filt: ['bandpass', 2600, 1] }); A.lfo(t, .16, 50, 120, z.osc.frequency, 'square'); A.crk(t, .15, 250, .3, 4500); } },
    },
  },

  // ---- Charge Reservoir (BUFF): she gathers a ball of crackling charge in her raised hand and holds it up to 10 s; her next
  // skill blow that lands sets it free: a heavy bolt leaps from her to the foe it struck
  'SKL-140': {
    e: { tgt: 'self', anim: 'heal', pv: 86, dur: .55, el: 'lightning', tags: ['buff', 'lightning', 'charge'], buff: { dur: 10, group: 'reservoir', rank: 1 }, cost: 46, cd: 18,
      desc: L('כדור של מטען חשמלי נאסף ביד ונשמר עד 10 שניות: מכת הכישור הבאה שפוגעת משחררת אותו כברק כבד אל האויב שנפגע.', 'A ball of electric charge gathers in your hand and is held for up to 10 s: your next skill blow that lands sets it free as a heavy bolt at the foe it struck.', 'Una bola de carga eléctrica se reúne en tu mano y se mantiene hasta 10 s: tu siguiente golpe de habilidad que acierte la libera como un rayo pesado contra el enemigo golpeado.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core; let state = 'gather', grow = 0;
      play('sv4_140_gather', .85);
      const hand = { x: 0, y: 0, z: 0 }, place = () => { const f = p.facing + .55; hand.x = p.pos.x + Math.sin(f) * .45; hand.y = p.pos.y + 1.55; hand.z = p.pos.z + Math.cos(f) * .45; return hand; };
      const orb = lasting(c, c.kit.core(place(), { color: '#8ad0ff', r: .2, life: 10.3, upd(e) {
        if (state === 'spent') return false;
        grow = Math.min(1, e.t / .45); const P = place(), j = 1 + (((e.t * 30) | 0) % 3) * .08; e.obj.position.set(P.x, P.y, P.z); e.obj.scale.setScalar(Math.max(.05, grow) * j);
        if (Math.random() < .06) sparks(g, P, 1, { colors: ['#ffffff', '#8ad0ff'], speed: 1.2, gravity: 0, life: .14, size: .05 });
      } }), 10.3);
      runStd(c, { buffAt: .4, buff(c) {
        state = 'held'; c.kit.flash(place(), { color: '#e8f4ff', r: .9, life: .16 }); play('sv4_140_hold', .7);
        const off = core.on((ev) => {
          if (ev.type === 'cleanup' && ev.cast === c) { off(); return; }
          if (state !== 'held' || ev.type !== 'strike' || !ev.cast || ev.cast === c || ev.cast.id === c.id || orb.dead || !alive(ev.e) || c.done) return;
          const fx = g.skillFx, b = (fx?.buffs || []).find((x) => x.id === 'grp:reservoir' && x.skill === c.id && x.until > fx.now()); if (!b) return;
          state = 'spent'; b.until = fx.now(); tickBuffs(fx); off();
          const e = ev.e, A = { x: hand.x, y: hand.y, z: hand.z }, T = topOf(e, .55);
          core.strike(c, e, 2.4, { heavy: true, from: p.pos });
          for (let i = 0; i < 3; i++) link(c, A, T, { life: .22, w: 1.6 - i * .4, v: i, pal: i ? BOLT_PAL : BOLT_GOLD, pk: i ? 'b' : 'g' });
          c.kit.flash(T, { color: '#ffffff', r: 1.6, life: .2 }); c.kit.shock(e.pos, { color: '#7ac8ff', r0: .3, r1: 1.8, life: .3 });
          g.hitstop?.(.05); g.shake?.(.15); play('sv4_140_release', 1);
        });
      } });
    },
    sfx: {
      sv4_140_gather: { rv: .25, f(A, t) { const z = A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.45, 260]], a: .05, d: .4, v: .07, filt: ['bandpass', 1800, 1] }); A.lfo(t, .45, 25, 60, z.osc.frequency, 'square'); A.crinkle(t, .45, .1, 4000, 1.5); } },
      sv4_140_hold: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', f: 1175, a: .005, d: .25, v: .04, vib: [14, 20, .02] }); } },
      sv4_140_release: { rv: .5, f(A, t) { A.crk(t, .25, [600, 60], .5, 5500); A.tone(t, { fc: [[0, 200], [.35, 45]], a: .002, d: .35, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1400, d: .3, v: .7 }); } },
    },
  },

  // ---- Cloudbreaker (DEBUFF): a black storm cloud gathers over one foe up to 10 m; a bolt splits it in two and strikes: every
  // shield the foe holds (a shell, a shield wall, a rage) is stripped before the blow lands, what it was doing is cut short, and
  // for 6 s it takes more damage from every source
  'SKL-141': {
    e: { tgt: 'mark', range: 10, cap: 1, los: true, anim: 'smash', pv: 87, dur: .8, el: 'lightning', tags: ['magic', 'lightning', 'single', 'dispel', 'mark'],
      hits: [{ at: .55, beu: 2.2, heavy: true }], cc: [{ k: 'mark', dur: 6 }, { k: 'interrupt', dur: .5 }], cost: 44,
      desc: L('ענן סערה שחור נאסף מעל אויב אחד עד 10 מטרים, וברק מפצל אותו ופוגע: כל מגן של האויב נשבר לפני המכה, מה שהוא עושה נקטע, ולמשך 6 שניות הוא מקבל יותר נזק מכל מקור.', 'A black storm cloud gathers over one foe up to 10 m away, and a bolt splits it and strikes: every shield the foe holds breaks before the blow, what it was doing is cut short, and for 6 s it takes more damage from every source.', 'Una negra nube de tormenta se forma sobre un enemigo a hasta 10 m, y un rayo la parte y golpea: cada escudo del enemigo se rompe antes del golpe, lo que hacía se interrumpe y durante 6 s recibe más daño de toda fuente.') },
    run(c) {
      const g = c.g; let stripped = 0;
      const over = () => { const T = c.markTgt, A = T ? T.pos : c.aimPoint(10); return { x: A.x, y: A.y + (T?.T?.height || 1.8) + 2.2, z: A.z }; };
      play('sv4_141_gather', .85);
      c.at(.05, null, () => {
        for (const side of [-1, 1]) {
          const m = vox(side < 0 ? 'cloudL.11' : 'cloudR.11', side < 0 ? CLOUD_L : CLOUD_R, CLOUD_PAL, { px: .11, depth: 3, outline: false });
          c.kit.add(m, .85, (e, k, dt, cam) => {
            const t = e.t, O = over(), gap = t < .45 ? .9 * (1 - ease(t / .45)) : t < .5 ? 0 : 1.6 * ease(Math.min(1, (t - .5) / .3));
            const r = cam ? Math.atan2(cam.position.x - O.x, cam.position.z - O.z) : 0, ox = Math.cos(r) * side * (.6 + gap), oz = -Math.sin(r) * side * (.6 + gap);
            m.position.set(O.x + ox, O.y - (t > .5 ? (t - .5) * .8 : 0), O.z + oz); m.rotation.set(0, r, side * (t > .5 ? (t - .5) * .9 : 0));
            setOpacity(m, (t < .15 ? t / .15 : t > .55 ? Math.max(0, 1 - (t - .55) / .3) : 1) * .95);
          });
        }
        c.kit.trail(() => (c.t < .5 ? over() : null), { color: '#5a5a8a', size: .3, life: .5, dur: .5, every: .04, jitter: .8 });
      });
      // the shields go first, a hair before the bolt (a shell would turn the blow aside)
      c.at(.54, null, () => {
        const T = c.markTgt; if (!alive(T)) return; const t0 = g.time || 0;
        if (T.shellUntil > t0) { T.shellUntil = 0; stripped++; }
        if (T.wallUntil > t0) { T.wallUntil = 0; stripped++; }
        if (T.buffUntil > t0) { T.buffUntil = 0; T.buffK = 1; if (T.slow < 0) T.slow = 0; stripped++; }
        if (stripped) g.floatAt?.(T.pos, L('המגן נשבר!', 'Shield broken!', '¡Escudo roto!'), 'crit', (T.T?.height || 2) + .4);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], O = over(), B = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : { x: O.x, y: c.kit.raw.ground(O.x, O.z, O.y - 4), z: O.z };
          pillar(c, B, Math.max(2, O.y - B.y), { life: .28, drop: .04, w: 1.8 });
          c.kit.flash({ x: B.x, y: B.y + 1.1, z: B.z }, { color: '#e8f4ff', r: 1.6, life: .2 });
          c.kit.shock(B, { color: '#8ad0ff', r0: .3, r1: 2, life: .3 });
          c.kit.debris({ x: B.x, y: B.y + 1.1, z: B.z }, { n: stripped ? 12 : 5, colors: stripped ? ['#ffffff', '#bfe4ff', '#e0d8b0'] : ['#bfe4ff', '#5a5a8a'], size: .12, speed: stripped ? 4 : 2.5, up: 3, life: .7 });
          if (f) { g.hitstop?.(.06); g.shake?.(.2); }
          play(stripped ? 'sv4_141_shatter' : 'sv4_141_split', 1);
        },
      });
    },
    sfx: {
      sv4_141_gather: { rv: .45, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 120], [.5, 400]], a: .3, d: .25, v: .5 }); A.crk(t + .2, .3, 30, .12, 3000); } },
      sv4_141_split: { rv: .6, f(A, t) { A.crk(t, .3, [700, 40], .55, 5500); A.tone(t, { fc: [[0, 140], [.5, 35]], a: .002, d: .5, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1000, d: .5, v: .9 }); } },
      sv4_141_shatter: { rv: .6, f(A, t) { A.crk(t, .3, [700, 40], .55, 5500); A.tone(t, { fc: [[0, 140], [.5, 35]], a: .002, d: .5, v: .8 }); A.metal(t + .02, 2100, [1, 1.37, 2.13, 2.9], [.3, .22, .15, .1], [.4, .3, .25, .2], .08); A.crinkle(t + .03, .3, .3, 4000, 1.2); } },
    },
  },

  // ---- Stormheart (BUFF, an aura): a ring of storm cloud spins up round her waist and stays 8 s; every second it throws a bolt
  // at the nearest foe within 5 m, and she takes 10% less damage meanwhile
  'SKL-142': {
    e: { tgt: 'self', anim: 'whirl', pv: 88, dur: .7, el: 'lightning', tags: ['buff', 'lightning', 'aura', 'defense'], buff: { guard: .1, dur: 8, group: 'stormheart', rank: 1 }, cost: 54, cd: 30,
      desc: L('לב הסערה: טבעת של ענני סערה מסתחררת סביבך 8 שניות, ובכל שנייה ברק יוצא ממנה אל האויב הקרוב ביותר עד 5 מטרים. בזמן הזה הנזק שנספג קטן ב-10%.', 'Stormheart: a ring of storm clouds whirls round you for 8 s, and every second a bolt leaps from it at the nearest foe within 5 m. Meanwhile you take 10% less damage.', 'Corazón de tormenta: un anillo de nubes de tormenta gira a tu alrededor durante 8 s, y cada segundo un rayo salta de él al enemigo más cercano a 5 m. Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core;
      play('sv4_142_whirl', .9);
      runStd(c, { buffAt: .35, buff(c) {
        c.kit.wall(p.pos, { color: '#6a6aa8', r0: 2.4, r1: 1.4, h: 1.4, layers: 3, life: .4 });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#bfe4ff', r: 1.6, life: .2 });
        const m = vox('storm.075', STORMRING, STORM_PAL, { px: .075, depth: 2, outline: false });
        let acc = .4;
        lasting(c, c.kit.add(m, 8, (e, k, dt) => {
          m.position.set(p.pos.x, p.pos.y + .95 + Math.sin(e.t * 3) * .05, p.pos.z); m.rotation.set(-PI / 2, 0, -e.t * 2.4);
          const s = e.t < .3 ? ease(e.t / .3) : 1; m.scale.set(s, s, 1 + Math.sin(e.t * 11) * .2); setOpacity(m, (k > .95 ? (1 - k) / .05 : 1) * .92);
          if ((acc += dt) < 1 || c.done) return; acc = 0;
          const f = core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 5, cap: 1 })[0]; if (!f) return;
          const a = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z), A = { x: p.pos.x + Math.sin(a) * 1.15, y: p.pos.y + 1, z: p.pos.z + Math.cos(a) * 1.15 };
          core.strike(c, f, .45, { from: p.pos });
          link(c, A, topOf(f, .55), { life: .18, w: 1.1 });
          c.kit.flash(topOf(f, .55), { color: '#bfe4ff', r: .8, life: .14 });
          play('sv4_142_zap', .7);
        }), 8);
      } });
    },
    sfx: {
      sv4_142_whirl: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 300], [.5, 1200]], a: .15, d: .4, v: .35, am: [9, .5] }); A.tone(t, { fc: [[0, 60], [.5, 45]], a: .1, d: .4, v: .25 }); } },
      sv4_142_zap: { rv: .3, f(A, t) { A.crk(t, .1, [400, 80], .3, 5000); const z = A.tone(t, { w: 'sawtooth', f: 200, a: .002, d: .1, v: .08, filt: ['bandpass', 3000, 1] }); A.lfo(t, .1, 60, 120, z.osc.frequency, 'square'); } },
    },
  },

  // ---- Wrath of Zeus (ULTIMATE III): she raises her arm and calls the father of the gods: a ring of gold light marks the ground
  // (the telegraph) while a storm gathers overhead; five Olympian pillars of lightning fall one after another on the foes inside
  // (5.5 m), then a last, enormous pillar strikes the centre and stuns them all (10 at most)
  'SKL-143': {
    e: { tgt: 'point', range: 10, radius: 5.5, cap: 10, los: true, tele: true, anim: 'ult', pv: 89, dur: 2.6, el: 'lightning', tags: ['magic', 'lightning', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: 1.0, beu: .4, n: 5, every: .2 }, { at: 2.05, beu: 1.6, heavy: true }], cost: 250, cd: 100,
      desc: L('זאוס עונה לקריאה: סערה מתכנסת מעל המקום שנבחר, חמישה עמודי ברק אולימפיים נופלים בזה אחר זה על האויבים ברדיוס 5.5 מטרים, ועמוד אחרון וענק במרכז מהמם את כולם (עד 10).', 'Zeus answers the call: a storm gathers over the spot you choose, five Olympian pillars of lightning fall one after another on the foes within 5.5 m, and a last, enormous pillar in the centre stuns them all (10 at most).', 'Zeus responde a la llamada: una tormenta se forma sobre el punto que eliges, cinco pilares olímpicos de rayo caen uno tras otro sobre los enemigos a 5,5 m, y un último pilar enorme en el centro los aturde a todos (10 como máximo).') },
    run(c) {
      const g = c.g, core = c.core;
      const RING = [[0, 3.2], [2.5, 2.6], [5, 3.6], [1.2, 4.4], [3.8, 1.8]];
      play('sv4_143_gather', 1);
      c.at(.1, null, () => {
        const P = c.point; if (!P) return;
        const m = vox('zcloud.3', ZEUSCLOUD, CLOUD_PAL, { px: .3, depth: 2, outline: false, depthWrite: false });
        c.kit.add(m, 2.4, (e, k) => {
          m.position.set(P.x, P.y + 8.5, P.z); m.rotation.set(-PI / 2, 0, e.t * .35);
          const s = e.t < .5 ? .5 + ease(e.t / .5) * .5 : 1; m.scale.set(s, s, 1); setOpacity(m, (e.t < .5 ? e.t / .5 : k > .85 ? (1 - k) / .15 : 1) * .82);
        });
      });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 5.5, life, color: '#ffd24a' }); },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) {
            const f = foes[i % Math.max(1, foes.length)], [a, r] = RING[i], B = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : { x: ctr.x + Math.sin(a) * r, y: c.kit.raw.ground(ctr.x + Math.sin(a) * r, ctr.z + Math.cos(a) * r, ctr.y), z: ctr.z + Math.cos(a) * r };
            pillar(c, B, 8.5, { life: .3, drop: .05, w: 1.5, pal: BOLT_GOLD, pk: 'g', v: i % 3 });
            c.kit.shock(B, { color: '#ffd24a', r0: .3, r1: 1.6, life: .3 });
            c.kit.flash({ x: B.x, y: B.y + 1, z: B.z }, { color: '#fff2c0', r: 1.3, life: .16 });
            g.shake?.(.12); play('sv4_143_pillar', .7 + i * .06);
            return;
          }
          pillar(c, ctr, 8.5, { life: .45, drop: .06, w: 4.2, pal: BOLT_GOLD, pk: 'g' });
          pillar(c, ctr, 8.5, { life: .35, drop: .04, w: 2.2, v: 1 });
          c.kit.wall(ctr, { color: '#ffd24a', r0: 1, r1: 6.4, h: 1.6, layers: 3, life: .55 });
          c.kit.groundMark(ctr, { kind: 'crack', r: 4, color: '#c8a040', life: 2.2 });
          for (const f of foes) { core.cc(c, f, { k: 'stun', dur: 1, elite: .5, boss: 0 }, ctr); c.kit.flash(topOf(f, .55), { color: '#fff2c0', r: 1.1, life: .2 }); }
          g.flash?.(.15, '#fff6d8'); g.shake?.(.6); g.hitstop?.(.09); play('sv4_143_wrath', 1);
        },
      });
    },
    sfx: {
      sv4_143_gather: { rv: .6, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 80], [.9, 350]], a: .5, d: .5, v: .7 }); A.crk(t + .3, .7, [10, 60], .15, 2500, 'bandpass'); A.tone(t, { w: 'sawtooth', fc: [[0, 41], [.9, 55]], a: .4, d: .6, v: .1, filt: ['lowpass', 300] }); } },
      sv4_143_pillar: { rv: .5, f(A, t) { A.crk(t, .25, [600, 50], .5, 5500); A.tone(t, { fc: [[0, 150], [.35, 40]], a: .002, d: .35, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .35, v: .8 }); } },
      sv4_143_wrath: { rv: .8, f(A, t) { A.crk(t, .4, [900, 30], .6, 6000); A.tone(t, { fc: [[0, 110], [.8, 28]], a: .002, d: .85, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .9, v: 1 }); A.metal(t + .02, 523, [1, 1.5, 2.25, 3.4], [.4, .3, .2, .12], [1.2, .9, .6, .4], .12); } },
    },
  },
};
