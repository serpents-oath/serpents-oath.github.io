// SKILLS V4, batch 9 (Roy 15.11, coordinator 16.11): the wizard's support calling, jobs 2-3. This file is this batch's alone.
// To author: SKL-160 SKL-161 SKL-162 SKL-163 SKL-164 SKL-165 SKL-166 SKL-167 SKL-168 SKL-169 SKL-170 SKL-171 SKL-172 SKL-173 SKL-174 SKL-175
//   job 2 Keeper of Ambrosia: gold-white light, nectar, petals (el 'light')
//   job 3 Oracle of Delphi: teal-violet prophecy, omens, stars (el 'celestial')
// Everything done to allies goes through the jobs' allies layer (js/online/jobs/allies.js g.mageAllies: herself, the members of
// her party near her (a signed zone message to their own page, clamped there) and a quest's friendly figures) and prims.js.
// The review's pairs (docs/skills-v4-review.md section 4), each clearly different in what it does and in how it looks:
//   the shields   Aegis Petal: ONE ally (the nearest other, else her), an absorb shield of 20% of its health; gold petals close
//                 round it into a bud.  Sunlit Ward: EVERY ally within 10 m, no absorb: each blow 25% weaker for 8 s; a rayed
//                 sun rises over her and its light falls on the ground round the whole group.
//   the cleanses  Purity Seal: ONE ally (the lowest), every debuff off AND 4 s in which none can land; a gold seal stamps down on
//                 it.  Clear Vision: EVERY ally within 12 m, every debuff off, nothing after; an eye opens over her and a teal
//                 wave of sight runs out across the group.
//   the group blessings  Sunlit Ward (damage taken down, a sun), Clear Vision (debuffs off, an eye and a wave), Star Blessing
//                 (mana back over 8 s, a star falls on each one), Delphic Revelation's shield (the ultimate's, with its beams)
// v4look B (Roy 17.11, "keep the line of the skills before v4"): every voxel mask below has a smooth twin (b07.js pv: stepped
// tones, pxify's dithered fade), drawn by the same calls at the same size; the ultimates' moment adds a ray starburst (b07.js burst).
// Pose variants: e.pv (posevar.js through the registry), each skill its own body.
import { runStd, resolveHit } from '../../skillstd.js';
import { setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { shield, partyHeal, healBoost } from '../prims.js';
import { vox as vox0, bill, glowBurst } from '../vfx.js';
import { pv as spv, burst, glowPack, aura, column, halo } from './b07.js';
import { SMOOTH } from '../../skillkit.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const ease = (k) => 1 - (1 - k) * (1 - k);
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });

// ------------------------------------------------------------------------------------------------ voxel masks (cached geometry)
const gen = (W, H, f) => { const rows = []; for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) s += f(x, y) || '.'; rows.push(s); } return rows; };
// job 2: light, nectar, petals
const DART = ['.....GGYYYWW...', 'GGYYYYYYYYYWWWW', '.....GGYYYWW...'];
const DART_PAL = { G: '#e8a020', Y: '#ffe08a', W: '#ffffff' };
const PETAL = ['..W..', '.WPW.', '.PPP.', 'PPPPP', 'PPGPP', 'PPGPP', '.PGP.', '.PGP.', '..G..'];
const PETAL_PAL = { W: '#ffffff', P: '#fff0c8', G: '#ffc040' };
const SEAL = gen(17, 17, (x, y) => {
  const dx = x - 8, dy = y - 8, r = Math.hypot(dx, dy); if (r > 8.3) return null;
  if (r > 7.2) return 'G'; if (r > 6.3) return 'W';
  if ((Math.abs(dx) <= 1 || Math.abs(dy) <= 1) && r < 5.2) return 'W';
  if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 1 && r < 4.4) return 'G';
  return 'Y';
});
const SEAL_PAL = { G: '#d89018', W: '#fff8e0', Y: '#ffd860' };
const SUNR = gen(27, 27, (x, y) => {
  const dx = x - 13, dy = y - 13, r = Math.hypot(dx, dy); if (r > 13.3) return null;
  if (r < 5.5) return r < 3 ? 'W' : 'C';
  if (r < 7.4) return 'Y';
  const a = Math.atan2(dy, dx) / TAU * 12, f = Math.abs(a - Math.round(a));
  return f < .14 * (1 - (r - 7.4) / 6) + .03 ? (r < 10 ? 'Y' : 'O') : null;
});
const SUNR_PAL = { W: '#ffffff', C: '#fffbe0', Y: '#ffe070', O: '#ffb030' };
const DROP = gen(11, 15, (x, y) => {
  let inside, edge;
  if (y < 6) { const half = y * .85 + .2; inside = Math.abs(x - 5) <= half; edge = Math.abs(x - 5) > half - 1; }
  else { const r = Math.hypot(x - 5, y - 9.6); inside = r <= 5.1; edge = r > 4.1; }
  if (!inside) return null; if (edge) return 'G';
  if ((x === 3 || x === 4) && (y === 8 || y === 9)) return 'W';
  return 'Y';
});
const DROP_PAL = { G: '#d88a10', Y: '#ffd050', W: '#ffffff' };
const CHALICE = gen(23, 29, (x, y) => {
  const d = Math.abs(x - 11);
  if (y <= 1) return d <= 10 ? 'W' : null;
  if (y <= 11) { const half = 10 - (y - 2) * (y - 2) / 13; if (d > half) return null; if (y === 2 && d < half - 1) return 'L'; return d > half - 1.2 ? 'D' : (d < 3 && y < 8 ? 'Y' : 'G'); }
  if (y <= 14) return d <= (y === 13 ? 3 : 2) ? (y === 13 ? 'R' : 'G') : null;
  if (y <= 22) return d <= 1 ? (d === 0 ? 'Y' : 'G') : null;
  if (y <= 28) { const half = 2 + (y - 22) * 1.3; return d <= half ? (y === 28 || d > half - 1 ? 'D' : 'G') : null; }
  return null;
});
const CHALICE_PAL = { W: '#fffbe8', L: '#ffffff', D: '#a06810', G: '#ffc040', Y: '#ffe9a0', R: '#ff6a8a' };
// job 3: prophecy, omens, stars
const EYE = ['...VVVVV...', '.VVTTTTTVV.', 'VTTAAKAATTV', 'VTAAKKKAATV', 'VTTAAKAATTV', '.VVTTTTTVV.', '...VVVVV...'];
const EYE_PAL = { V: '#8a5aff', T: '#e8fff8', A: '#3ae0d0', K: '#1a0a3a' };
const BIGEYE = gen(41, 19, (x, y) => {
  const dx = (x - 20) / 20, dy = (y - 9) / 9, lid = 1 - dx * dx; if (Math.abs(dy) > lid + .02) return null;
  if (Math.abs(dy) > lid - .2) return 'V';
  const r = Math.hypot(x - 20, (y - 9) * 1.05);
  if (r < 2.6) return 'K'; if (r < 6.2) return r < 4 ? 'A' : 'D'; if (r < 7) return 'V';
  return 'T';
});
const BIGEYE_PAL = { V: '#6a3ae0', T: '#eafff8', A: '#5affe8', D: '#1aa898', K: '#10062a' };
const LAUREL = gen(25, 25, (x, y) => {
  const dx = x - 12, dy = y - 12, r = Math.hypot(dx, dy); if (r < 8.6 || r > 12.2) return null;
  const a = (Math.atan2(dy, dx) + PI) / TAU * 16, f = a - Math.floor(a);
  if (r < 9.6) return 'D';
  return f < .62 ? (r > 11.2 ? 'W' : 'L') : null;
});
const LAUREL_PAL = { D: '#1a8a80', L: '#3ae0d0', W: '#c8fff4' };
const OMEN = gen(17, 15, (x, y) => {
  const half = (y + 1) * .56, d = Math.abs(x - 8); if (d > half) return null;
  if (d > half - 1.1 || y === 14) return 'V';
  const r = Math.hypot(x - 8, (y - 9) * 1.5);
  if (r < 1.3) return 'K'; if (r < 2.6) return 'A'; if (r < 3.6) return 'E';
  return null;
});
const OMEN_PAL = { V: '#8a5aff', E: '#e8d8ff', A: '#3ae0d0', K: '#10062a' };
const STAR = ['....W....', '....V....', '...VSV...', '..VSWSV..', 'WVSWWWSVW', '..VSWSV..', '...VSV...', '....V....', '....W....'];
const STAR_PAL = { W: '#ffffff', S: '#c8fff4', V: '#8a5aff' };
const CLOCK = gen(23, 23, (x, y) => {
  const dx = x - 11, dy = y - 11, r = Math.hypot(dx, dy); if (r > 11.3) return null;
  if (r > 10.2) return 'V';
  const a = (Math.atan2(dy, dx) + PI) / TAU * 12, f = Math.abs(a - Math.round(a));
  if (r > 7.6 && f < .14) return 'T';
  if (Math.abs(dx) <= .5 && dy < 0 && r < 8) return 'W';
  return null;
});
const CLOCK_PAL = { V: '#8a5aff', T: '#3ae0d0', W: '#e8fff8' };
const TRIPOD = gen(15, 21, (x, y) => {
  const d = Math.abs(x - 7);
  if (y < 9) { const half = (9 - y) * .5 + (y > 5 ? 1.2 : 0); const fl = Math.abs(x - 7 - Math.sin(y * .9) * .8); if (fl > half * .55 + .4) return null; return y < 3 ? 'W' : y < 6 ? 'A' : 'V'; }
  if (y <= 12) { const half = 7 - (y - 9) * .8; return d <= half ? (y === 9 ? 'R' : 'B') : null; }
  if (y <= 20) { const s = (y - 12) * .55; return Math.abs(d - (2 + s)) < .7 || (d === 0 && y < 18) ? 'B' : null; }
  return null;
});
const TRIPOD_PAL = { W: '#e8fff8', A: '#5affe8', V: '#8a5aff', R: '#c8a060', B: '#7a6038' };
const BEAM = ['TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT', 'TWT'];
const BEAM_PAL = { T: '#5affe8', W: '#ffffff' };

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): each voxel mask above has a smooth twin (b07.js vgeo builders, unit size
// -1 to 1 along the mask's longer side, the same centre and facing), drawn in stepped tones with pxify's dithered fade; vox() below
// is the old call's drop-in (same size by o.px), so every piece keeps its placement, timing and animation and only its look changes.
const DART_V = (P) => (B) => B.both(() => { B.seg(-1, 0, .3, 0, .06, .2, P.G, P.Y); B.poly([[1, 0], [.3, .2], [.18, 0], [.3, -.2]], P.Y); B.seg(-.5, 0, .95, 0, .04, .07, P.W, '#ffffff'); });
const PETAL_V = (P) => (B) => { B.disc(0, -.05, .6, [P.G, P.P, P.P, P.W], 18, 1.55); B.seg(0, -.9, 0, .3, .1, .03, P.G, P.P); };
const SEAL_V = (P) => (B) => { B.disc(0, 0, 1, [P.G, P.W, P.Y, P.Y], 36); B.seg(-.6, 0, .6, 0, .2, .2, P.W); B.seg(0, -.6, 0, .6, .2, .2, P.W); for (let i = 0; i < 4; i++) B.ray(0, 0, PI / 4 + i * PI / 2, 0, .52, .16, P.G, P.W); B.disc(0, 0, .14, ['#ffffff'], 10); };
const SUNR_V = (P) => (B) => { for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .5, 1, .3, P.Y, P.O); B.disc(0, 0, .56, [P.Y, P.Y, P.C, P.C, P.W], 32); };
const DROP_V = (P) => (B) => { B.disc(0, -.28, .66, [P.G, P.Y, P.Y], 22); B.poly([[-.62, -.12], [0, 1], [.62, -.12]], P.G); B.poly([[-.48, -.18], [0, .8], [.48, -.18]], P.Y); B.disc(-.24, -.18, .14, [P.W], 10); };
const CHALICE_V = (P) => (B) => { // the dawn chalice: a gold bowl with a white rim, a ruby on its knot, a stem and a foot
  const S = 1 / 14.5; const Y = (y) => (14 - y) * S;
  B.poly([[-10 * S, Y(2)], [10 * S, Y(2)], [7 * S, Y(8)], [3 * S, Y(11.5)], [-3 * S, Y(11.5)], [-7 * S, Y(8)]], P.D);
  B.poly([[-9 * S, Y(2.4)], [9 * S, Y(2.4)], [6.2 * S, Y(8)], [2.6 * S, Y(11)], [-2.6 * S, Y(11)], [-6.2 * S, Y(8)]], P.G);
  B.poly([[-2.6 * S, Y(3)], [2.6 * S, Y(3)], [2 * S, Y(8)], [-2 * S, Y(8)]], P.Y); B.seg(-10.5 * S, Y(1), 10.5 * S, Y(1), 2 * S, 2 * S, P.W, P.L);
  B.seg(0, Y(11.5), 0, Y(22), 2.6 * S, 2 * S, P.G); B.disc(0, Y(13), 2.2 * S, [P.R, '#ffb0c0'], 10); B.seg(0, Y(12), 0, Y(21), .9 * S, .9 * S, P.Y);
  B.poly([[-2 * S, Y(22)], [2 * S, Y(22)], [9.5 * S, Y(28)], [-9.5 * S, Y(28)]], P.D); B.poly([[-1.6 * S, Y(22.5)], [1.6 * S, Y(22.5)], [8 * S, Y(27.3)], [-8 * S, Y(27.3)]], P.G);
};
const EYE_V = (P) => (B) => { B.disc(0, 0, 1, [P.V, P.T, P.T], 28, .62); B.disc(0, 0, .42, [P.A, P.A, P.K], 20); B.disc(-.12, .12, .08, ['#ffffff'], 8); };
const BIGEYE_V = (P) => (B) => { B.disc(0, 0, 1, [P.V, P.T, P.T, P.T], 40, .45); B.disc(0, 0, .34, [P.V, P.D, P.A, P.K, P.K], 28); B.disc(-.1, .1, .07, ['#ffffff'], 10); for (let i = 0; i < 9; i++) B.ray(0, .38, PI / 2 + (i - 4) * .22, .48, .62 + (i % 2) * .08, .05, P.V, P.A); };
const LAUREL_V = (P) => (B) => { B.ring(0, 0, .7, .77, P.D, P.D, 0, TAU, 40); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = Math.cos(a) * .86, y = Math.sin(a) * .86; B.ray(x, y, a + .9, -.02, .22, .16, P.L, P.W); B.ray(x, y, a - .9 + PI, -.02, .2, .14, P.L, P.L); } };
const OMEN_V = (P) => (B) => { B.poly([[0, 1], [-1, -.85], [1, -.85]], P.V); B.poly([[0, .72], [-.74, -.7], [.74, -.7]], P.E); B.disc(0, -.25, .38, [P.E, P.A, P.A, P.K], 18, .7); B.disc(-.08, -.18, .05, ['#ffffff'], 6); };
const STAR_V = (P) => (B) => { B.star(0, 0, 4, 1, .2, P.V, P.W); B.star(0, 0, 4, .62, .18, P.S, P.W, PI / 4); B.disc(0, 0, .16, [P.W], 10); };
const CLOCK_V = (P) => (B) => { B.ring(0, 0, .88, 1, P.V, P.V, 0, TAU, 44); for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .66, .88, .1, P.T, P.T); B.seg(0, 0, 0, .7, .1, .04, P.W); B.disc(0, 0, .08, [P.W], 8); };
const TRIPOD_V = (P) => (B) => { // the Pythia's tripod: three bronze legs, a bowl, a teal oracle flame over it
  const S = 1 / 10.5; const Y = (y) => (10 - y) * S;
  for (const s of [-1, 0, 1]) B.seg(s * 2 * S, Y(12), s * 6.4 * S, Y(20.5), 1.1 * S, .9 * S, P.B, P.R);
  B.poly([[-7 * S, Y(9)], [7 * S, Y(9)], [4.6 * S, Y(12)], [-4.6 * S, Y(12)]], P.B); B.seg(-7 * S, Y(9), 7 * S, Y(9), 1.1 * S, 1.1 * S, P.R);
  B.disc(0, Y(6.5), 3 * S, [P.V, P.A], 14); B.poly([[-3 * S, Y(6.5)], [.6 * S, Y(0)], [3 * S, Y(6.5)]], P.V); B.poly([[-1.8 * S, Y(6.5)], [.3 * S, Y(1.5)], [1.8 * S, Y(6.5)]], P.A); B.disc(0, Y(6.8), 1.3 * S, [P.W], 10);
};
const BEAM_V = (P) => (B) => { B.quad(-.15, -1, .15, -1, .15, 1, -.15, 1, P.T); B.quad(-.07, -1, .07, -1, .07, 1, -.07, 1, P.W); };
const TWIN = new Map([[DART, DART_V], [PETAL, PETAL_V], [SEAL, SEAL_V], [SUNR, SUNR_V], [DROP, DROP_V], [CHALICE, CHALICE_V], [EYE, EYE_V], [BIGEYE, BIGEYE_V],
  [LAUREL, LAUREL_V], [OMEN, OMEN_V], [STAR, STAR_V], [CLOCK, CLOCK_V], [TRIPOD, TRIPOD_V], [BEAM, BEAM_V]]);
const _pk = new WeakMap();
const vox = (key, rows, pal, o = {}) => {
  const T = TWIN.get(rows); if (!T) return vox0(key, rows, pal, o);
  let pk = _pk.get(pal); if (!pk) _pk.set(pal, (pk = Object.values(pal).join('')));
  return spv('b09' + key + pk, T(pal), { r: Math.max(rows[0].length, rows.length) * (o.px ?? .12) / 2 });
};

// ------------------------------------------------------------------------------------------------ local helpers (kit candidates)
const allies = (g) => g.mageAllies || null;
// a heal's share, raised by her running healing blessings as prims.js partyHeal's are (Spell Focus: buff.heal)
const healPct = (g, pct) => pct * (1 + healBoost(g));
// the ally a single-target support skill picks: 'other' the nearest party member or friendly figure (else herself), 'lowest'
// the one with the least health (herself included)
function pickAlly(g, how, r = 12) {
  const A = allies(g); if (!A) return null;
  return how === 'lowest' ? A.lowest({ r }) : A.other({ r });
}
const allyList = (g, r) => allies(g)?.list({ r }) || [];
// where an ally stands now (hers and a figure's are live; a party member's is the last its page told)
const posOf = (h) => h?.ref?.pos && h.kind !== 'peer' ? h.ref.pos : h?.pos;
// every debuff off: herself and a figure take Infinity, a party member's page reads 'all' (allies.js sane)
const cleanseFx = (h) => ({ k: 'cleanse', n: h.kind === 'peer' ? 'all' : Infinity });
// the share of its health an ally is missing (0..1)
const missing = (h) => (h && h.maxHp > 0 ? Math.max(0, 1 - h.hp / h.maxHp) : 0);
// lay a flat or upright voxel strip from (x0, z0) toward yaw, `len` m long (its mask is `base` m)
function stretchUp(o, x, y0, z, len, base) { const k = Math.max(.02, len / base); o.position.set(x, y0 + len / 2, z); o.scale.set(1, k, 1); }
// blow i of h on foes[i % n] (the living ones of the dome, picked when the rain starts), each its own strike
function rainRun(c, h, pick, onBlow) {
  let foes = null; const n = Math.max(1, h.n | 0);
  for (let i = 0; i < n; i++) c.at(h.at + i * (h.every || 0), 'impact', () => {
    if (!foes) foes = pick();
    const live = foes.filter(alive); if (!live.length) { onBlow?.(null, i); return; }
    const f = live[i % live.length]; onBlow?.(f, i);
    resolveHit(c, h, i, null, i === n - 1, [f]);
  });
}

// Harmony Pulse's heal timer (coordinator 16.11): the attack has no cooldown (an attack's rule), its group heal happens at most
// once every HARMONY.every s of her game clock (the blow still lands on every cast); another player's replay never touches it
export const HARMONY = { every: 3, next: -1e9 };

export default glowPack({
  // ================================================================================== job 2: Keeper of Ambrosia (gold-white)
  // ---- Grace Step (MOBILITY, pure): a short step of light (5 m), no blow; petals scatter where she left and gold where she lands
  'SKL-160': {
    e: { tgt: 'dash', move: 5, width: 1, anim: 'dash', pv: 7, dur: .35, el: 'light', tags: ['movement', 'mobility'], iframes: .2, cost: 14, cd: 4,
      desc: L('פסיעת אור קצרה של 5 מטרים: עלי כותרת מתפזרים מאחור ואור זהוב נוחת איתך. ללא נזק.', 'A short step of light, 5 m: petals scatter behind you and golden light lands with you. No damage.', 'Un breve paso de luz de 5 m: los pétalos se dispersan detrás y una luz dorada aterriza contigo. Sin daño.') },
    run(c) {
      const p = c.p; play('sv4_160_step', .8);
      runStd(c, {
        dashStart(c) {
          const x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y;
          for (let i = 0; i < 6; i++) {
            const pe = vox('b9petal', PETAL, PETAL_PAL, { px: .11, depth: 1, outline: false }), a = i * TAU / 6 + .4, sp = 1.4 + (i % 2) * .6;
            c.kit.add(pe, .7, (e, k, dt, cam) => {
              pe.position.set(x0 + Math.sin(a) * sp * e.t, y0 + .9 + e.t * 1.1 - e.t * e.t * 1.6, z0 + Math.cos(a) * sp * e.t); bill(pe, cam); pe.rotateZ(a + e.t * 6);
              setOpacity(pe, k < .6 ? 1 : (1 - k) / .4);
            });
          }
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }), { color: '#ffe08a', size: .32, life: .5, dur: .35, rise: .6 });
        },
        dashEnd(c, pos) { void pos; c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#fff2c0', r: 1.3, life: .2 }); play('sv4_160_land', .6); },
      });
      c.finish(.8); // (the petals' fall: every piece lives with the cast)
    },
    sfx: {
      sv4_160_step: { rv: .4, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 880], [.2, 1320]], a: .01, d: .2, v: .05 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 2500], [.2, 5000]], a: .01, d: .2, v: .12 }); } },
      sv4_160_land: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', f: 1760, a: .003, d: .3, v: .04 }); A.tone(t, { w: 'sine', f: 2637, a: .003, d: .25, v: .025 }); } },
    },
  },

  // ---- Radiant Dart (STRIKE, level 65 by decisions.js): a needle of light shot at one foe (11 m), fast and straight
  'SKL-161': {
    e: { tgt: 'proj', range: 11, speed: 26, cap: 1, los: true, anim: 'fireball', pv: 8, dur: .4, el: 'light', tags: ['magic', 'single', 'projectile'],
      hits: [{ travel: true, at: .16, beu: 1.4 }], cost: 18,
      desc: L('מחט של אור נורית במהירות בקו ישר אל אויב אחד (11 מטרים) ומתנפצת עליו בכוכב זהוב.', 'A needle of light shot fast and straight at one foe (11 m); it shatters on it in a golden star.', 'Una aguja de luz disparada rápida y recta a un enemigo (11 m); se rompe en él en una estrella dorada.') },
    run(c) {
      play('sv4_161_draw', .7);
      let dart = null;
      runStd(c, {
        fly() { dart?.rotateY(-PI / 2); }, // (the runner turned its +z along the flight: the needle's tip is its +x)
        launch(c, from) {
          play('sv4_161_shot', .8);
          const d = vox('b9dart', DART, DART_PAL, { px: .11, depth: 1, outline: false }); d.position.set(from.x, from.y, from.z); dart = d;
          const ent = c.kit.add(d, 1, null);
          c.kit.trail(() => (ent.dead ? null : d.position), { color: '#ffe08a', size: .22, life: .25, dur: .8 });
          return ent;
        },
        contact(c, at, f) {
          c.kit.flash({ x: at.x, y: at.y, z: at.z }, { color: '#fff2c0', r: f ? 1.3 : .8, life: .18 });
          if (f) play('sv4_161_hit', .9);
        },
      });
    },
    sfx: {
      sv4_161_draw: { rv: .2, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 660], [.12, 1320]], a: .05, d: .1, v: .04 }); } },
      sv4_161_shot: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.15, 7000]], a: .003, d: .15, v: .2 }); A.tone(t, { w: 'triangle', fc: [[0, 1568], [.15, 2093]], d: .15, v: .04 }); } },
      sv4_161_hit: { rv: .4, f(A, t) { A.metal(t, 2093, [1, 2.4, 3.9], [.2, .1, .05], [.25, .15, .1], .06); A.nz(t, { type: 'bandpass', q: 2, f: 4000, d: .08, v: .2 }); } },
    },
  },

  // ---- Aegis Petal (BUFF): an absorb shield on ONE ally (the nearest member of her party or friendly figure within 12 m, else
  // herself): 20% of its health for 8 s. Six gold-white petals rise round it and close over it into a bud
  'SKL-162': {
    e: { tgt: 'self', anim: 'aegis', pv: 9, dur: .55, el: 'light', tags: ['buff', 'shield', 'ally'], cost: 26, cd: 12,
      desc: L('שישה עלי כותרת של אור נסגרים סביב חבר אחד קרוב (12 מטרים; בלי חבר: סביבך) ונהיים מגן שבולע נזק בשיעור 20% מהבריאות שלו, ל-8 שניות.', 'Six petals of light close round one ally near you (12 m; with none, round you) and become a shield that absorbs damage worth 20% of its health, for 8 s.', 'Seis pétalos de luz se cierran alrededor de un aliado cercano (12 m; si no hay, alrededor de ti) y se vuelven un escudo que absorbe daño por el 20 % de su salud, durante 8 s.') },
    run(c) {
      const g = c.g; play('sv4_162_open', .8);
      runStd(c, {});
      c.at(.2, 'launch', () => {
        const h = pickAlly(g, 'other'); if (!h) return;
        const P = posOf(h), gy = c.kit.raw.ground(P.x, P.z, P.y ?? 0);
        for (let i = 0; i < 6; i++) {
          const pe = vox('b9petalL', PETAL, PETAL_PAL, { px: .13, depth: 1, outline: false }), a0 = i * TAU / 6;
          c.kit.add(pe, 1.1, (e, k) => {
            const q = posOf(h), close = ease(Math.min(1, e.t / .3)), a = a0 + e.t * 1.6, r = .95 - .55 * close;
            pe.position.set(q.x + Math.sin(a) * r, gy + .2 + 1.1 * close, q.z + Math.cos(a) * r);
            pe.rotation.set(-.2 - close * .9, a + PI, 0); setOpacity(pe, k < .75 ? 1 : (1 - k) / .25);
          });
        }
        if (SMOOTH.on) aura(c, { x: P.x, y: gy, z: P.z }, { color: '#ffd24a', r: 1.4, life: 1.1, h: 1.6 }); // (Phase C: the petals close in a ring of gold light)
        else c.kit.groundMark({ x: P.x, y: gy, z: P.z }, { kind: 'shield', r: 1.3, color: '#ffe08a', life: 1.2, grow: .3 });
        c.at(.5, 'impact', () => { allies(g)?.apply(h, { k: 'shield', pct: .2, time: 8, cap: .2 }); play('sv4_162_close', .9); }); // (within her pose: a skill cast next never cuts it off)
      });
      c.finish(1.35);
    },
    sfx: {
      sv4_162_open: { rv: .5, f(A, t) { for (const [i, f] of [784, 988, 1175].entries()) A.tone(t + i * .06, { w: 'sine', f, a: .02, d: .4, v: .04 }); } },
      sv4_162_close: { rv: .5, f(A, t) { A.metal(t, 1046, [1, 2.01, 3.02], [.2, .1, .05], [.6, .4, .2], .05); A.tone(t, { w: 'sine', f: 523, a: .01, d: .5, v: .06 }); } },
    },
  },

  // ---- Purity Seal (BUFF, a cleanse on ONE): the ally with the least health within 12 m (herself too): every debuff off, and
  // for 4 s none can land on it. A gold seal comes down over it and stamps the ground
  'SKL-163': {
    e: { tgt: 'self', anim: 'heal', pv: 10, dur: .65, el: 'light', tags: ['buff', 'cleanse', 'ally'], cost: 30, cd: 15,
      desc: L('חותם זהב יורד על החבר הפגוע ביותר בטווח 12 מטרים (גם עליך): כל הדיבאפים יורדים ממנו, ובמשך 4 שניות שום דיבאף חדש לא נדבק.', 'A golden seal comes down on the most hurt ally within 12 m (you too): every debuff comes off, and for 4 s no new one takes hold.', 'Un sello dorado desciende sobre el aliado más herido a 12 m (tú también): se le quitan todos los perjuicios y durante 4 s ninguno nuevo prende.') },
    run(c) {
      const g = c.g; play('sv4_163_rise', .8);
      runStd(c, {});
      c.at(.15, 'launch', () => {
        const h = pickAlly(g, 'lowest'); if (!h) return;
        const sl = vox('b9seal', SEAL, SEAL_PAL, { px: .1, depth: 1, outline: false });
        c.kit.add(sl, .8, (e, k) => {
          const q = posOf(h), gy = c.kit.raw.ground(q.x, q.z, q.y ?? 0), down = e.t < .3 ? 0 : ease(Math.min(1, (e.t - .3) / .14));
          sl.position.set(q.x, gy + 3.2 - 3.05 * down, q.z); sl.rotation.set(-PI / 2 * (.35 + .65 * down), 0, e.t * 2.2);
          const s = 1 + (down >= 1 ? (e.t - .44) * .6 : 0); sl.scale.set(s, s, s); setOpacity(sl, k < .7 ? 1 : (1 - k) / .3);
        });
        c.at(.6, 'impact', () => {
          const A = allies(g); if (!A) return;
          A.apply(h, cleanseFx(h)); if (h.kind !== 'npc') A.apply(h, { k: 'shelter', time: 4 });
          const q = posOf(h); c.kit.flash({ x: q.x, y: (q.y ?? c.p.pos.y) + 1, z: q.z }, { color: '#fff8e0', r: 1.6, life: .2 });
          if (SMOOTH.on) { aura(c, { x: q.x, y: q.y ?? c.p.pos.y, z: q.z }, { color: '#ffe08a', r: 1.6, life: .8 }); column(c, { x: q.x, y: c.kit.raw.ground(q.x, q.z, q.y ?? 0), z: q.z }, 2.6, { color: '#fff0b0', w: .7, life: .5 }); } // (Phase C: the seal's light)
          c.kit.shock(q, { color: '#ffd860', r0: .3, r1: 2, life: .35 }); play('sv4_163_stamp', 1);
        });
      });
      c.finish(1.0);
    },
    sfx: {
      sv4_163_rise: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 523], [.4, 784]], a: .1, d: .3, v: .04 }); } },
      sv4_163_stamp: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 220], [.2, 110]], a: .002, d: .25, v: .3 }); A.metal(t, 1568, [1, 2.76], [.2, .08], [.5, .3], .05); A.nz(t, { type: 'highpass', f: 5000, a: .01, d: .3, v: .08 }); } },
    },
  },

  // ---- Harmony Pulse (HEAL, level 44 by decisions.js): a ringing pulse of nectar-light runs out from her: every foe within 6 m
  // takes a blow and every ally within 8 m (herself too) heals 6% of its health at once (the heal at most once every 3 s: HARMONY)
  'SKL-164': {
    e: { tgt: 'around', radius: 6, cap: 6, los: true, anim: 'wave', pv: 11, dur: .55, el: 'light', tags: ['magic', 'aoe', 'heal'], heal: { party: true },
      hits: [{ at: .3, beu: 1.0 }], cost: 24,
      desc: L('גל של אור צלצל יוצא ממך: כל אויב בטווח 6 מטרים נפגע (עד 6), וכל חבר בטווח 8 מטרים (גם את/ה) מתרפא מיד ב-6% מהבריאות (הריפוי לכל היותר פעם ב-3 שניות).', 'A ringing wave of light goes out from you: every foe within 6 m is struck (6 at most) and every ally within 8 m (you too) heals 6% of its health at once (the heal at most once every 3 s).', 'Una onda de luz que resuena sale de ti: cada enemigo a 6 m recibe un golpe (6 como máximo) y cada aliado a 8 m (tú también) cura al instante un 6 % de su salud (la curación como mucho una vez cada 3 s).') },
    run(c) {
      const g = c.g, p = c.p; play('sv4_164_chime', .9);
      runStd(c, {
        impact(c, h, ctr, foes) {
          c.kit.wall(p.pos, { color: '#ffe08a', r0: .5, r1: 7.5, h: .45, layers: 2, life: .55 });
          c.kit.shock(p.pos, { color: '#fff8e0', r0: .3, r1: 4.5, life: .4 });
          const t = g.skillFx?.now?.() ?? 0;
          if (!c.remote && t >= HARMONY.next) { HARMONY.next = t + HARMONY.every; allies(g)?.many(allyList(g, 8), { k: 'heal', pct: healPct(g, .06) }); }
          if (foes.length) play('sv4_164_hit', .7);
        },
      });
    },
    sfx: {
      sv4_164_chime: { rv: .7, f(A, t) { for (const [i, f] of [523, 784, 1046, 1568].entries()) A.tone(t + .25 + i * .03, { w: 'sine', f, a: .005, d: .7, v: .05 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 800], [.3, 3000]], a: .2, d: .1, v: .1 }); } },
      sv4_164_hit: { rv: .3, f(A, t) { A.metal(t, 1320, [1, 2.4], [.15, .06], [.2, .1], .05); } },
    },
  },

  // ---- Sunlit Ward (BUFF, the group's): a rayed sun rises over her; every ally within 10 m (herself too) takes every blow 25%
  // weaker for 8 s. No absorb (that is Aegis Petal's, on one); the sun's light lies on the ground over the whole group
  'SKL-165': {
    e: { tgt: 'self', anim: 'rise', pv: 12, dur: .7, el: 'light', tags: ['buff', 'party', 'ward'], cost: 40, cd: 30,
      desc: L('שמש קורנת עולה מעלייך/מעליך: כל חבר בטווח 10 מטרים (גם את/ה) מקבל כל מכה חלשה ב-25% למשך 8 שניות.', 'A rayed sun rises above you: every ally within 10 m (you too) takes every blow 25% weaker for 8 s.', 'Un sol radiante se alza sobre ti: cada aliado a 10 m (tú también) recibe cada golpe un 25 % más débil durante 8 s.') },
    run(c) {
      const g = c.g, p = c.p; play('sv4_165_rise', .9);
      runStd(c, {});
      const sun = vox('b9sun', SUNR, SUNR_PAL, { px: .13, depth: 1, outline: false });
      c.kit.add(sun, 1.6, (e, k, dt, cam) => {
        const up = ease(Math.min(1, e.t / .5)); sun.position.set(p.pos.x, p.pos.y + 1.2 + 2.6 * up, p.pos.z); bill(sun, cam);
        const s = .3 + .7 * up + (e.t > .5 ? Math.sin((e.t - .5) * 9) * .03 : 0); sun.scale.set(s, s, s); sun.rotateZ(e.t * .7);
        setOpacity(sun, k < .75 ? 1 : (1 - k) / .25);
      });
      c.at(.5, 'launch', () => {
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 10, color: '#ffd860', life: 1.4, grow: .35, opacity: .7 });
        allies(g)?.many(allyList(g, 10), { k: 'buff', id: 'sv4_165', ward: .25, time: 8, color: '#ffd860', label: L('מגן השמש', 'Sunlit Ward', 'Guarda Solar') });
        play('sv4_165_shine', .9);
      });
      c.finish(1.65);
    },
    sfx: {
      sv4_165_rise: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 262], [.5, 392]], a: .2, d: .3, v: .03, filt: ['lowpass', 1200] }); A.tone(t, { w: 'sine', fc: [[0, 523], [.5, 784]], a: .2, d: .3, v: .04 }); } },
      sv4_165_shine: { rv: .7, f(A, t) { for (const [i, f] of [392, 494, 587, 784].entries()) A.tone(t + i * .02, { w: 'triangle', f, a: .01, d: .9, v: .035 }); A.nz(t, { type: 'highpass', f: 6000, a: .05, d: .6, v: .05 }); } },
    },
  },

  // ---- Ambrosia Drop (HEAL, signature): a great drop of ambrosia falls on the ally with the least health within 12 m (herself
  // too) and heals it 24% of its health over 6 s; it splashes in gold and leaves a glowing pool a moment
  'SKL-166': {
    e: { tgt: 'self', anim: 'heal', pv: 13, dur: .6, el: 'light', tags: ['heal', 'ally', 'hot'], heal: { party: true }, cost: 34, cd: 10,
      desc: L('טיפת אמברוסיה גדולה נופלת על החבר הפגוע ביותר בטווח 12 מטרים (גם עליך) ומרפאת אותו ב-24% מהבריאות במשך 6 שניות.', 'A great drop of ambrosia falls on the most hurt ally within 12 m (you too) and heals it 24% of its health over 6 s.', 'Una gran gota de ambrosía cae sobre el aliado más herido a 12 m (tú también) y le cura un 24 % de su salud en 6 s.') },
    run(c) {
      const g = c.g; play('sv4_166_gather', .8);
      runStd(c, {});
      c.at(.12, 'launch', () => {
        const h = pickAlly(g, 'lowest'); if (!h) return;
        const dr = vox('b9drop', DROP, DROP_PAL, { px: .1, depth: 2, outline: false });
        c.kit.add(dr, .6, (e, k, dt, cam) => {
          const q = posOf(h), gy = c.kit.raw.ground(q.x, q.z, q.y ?? 0), fall = Math.min(1, Math.max(0, (e.t - .12) / .3));
          dr.position.set(q.x, gy + 4.4 - 3.4 * fall * fall, q.z); bill(dr, cam); const s = e.t < .12 ? e.t / .12 : 1; dr.scale.set(s, s * (1 + fall * .25), s);
          setOpacity(dr, fall >= 1 ? 0 : 1);
        });
        c.at(.55, 'impact', () => {
          const q = posOf(h), gy = c.kit.raw.ground(q.x, q.z, q.y ?? 0);
          allies(g)?.apply(h, { k: 'hot', pct: healPct(g, .24), time: 6, every: 1 });
          c.kit.shock({ x: q.x, y: gy, z: q.z }, { color: '#ffd050', r0: .2, r1: 1.8, life: .3 });
          c.kit.groundMark({ x: q.x, y: gy, z: q.z }, { kind: 'sigil', r: 1.2, color: '#ffc040', life: 1.6, grow: .15 });
          c.kit.debris({ x: q.x, y: gy, z: q.z }, { n: 6, colors: ['#ffd050', '#fff2c0'], size: .1, speed: 2.4, up: 4, life: .5 });
          play('sv4_166_splash', 1);
        });
      });
      c.finish(2.2);
    },
    sfx: {
      sv4_166_gather: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 1046], [.4, 1568]], a: .1, d: .3, v: .03 }); } },
      sv4_166_splash: { rv: .6, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 1800], [.2, 600]], a: .003, d: .2, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, 880], [.3, 660]], a: .003, d: .4, v: .06 }); A.tone(t + .05, { w: 'sine', f: 1318, a: .01, d: .5, v: .04 }); } },
    },
  },

  // ---- Chalice of Dawn (ULTIMATE II): a great chalice of dawn rises before her (telegraphed, 7 m), tips and pours: the light
  // bursts over everything round her: every foe within 7 m takes a heavy blow (8 at most); every ally within 10 m (herself too)
  // heals 30% of its health at once and 10% more over 4 s
  'SKL-167': {
    e: { tgt: 'around', radius: 7, cap: 8, los: true, tele: true, anim: 'ult', pv: 14, dur: 2.2, el: 'light', tags: ['magic', 'aoe', 'ultimate', 'heal'], ult: true, heal: { party: true },
      hits: [{ at: 1.5, beu: 3.4, heavy: true }], cost: 250, cd: 90,
      desc: L('גביע שחר ענק עולה לפנייך/לפניך, נוטה ושופך אור: הפיצוץ פוגע מכה כבדה בכל אויב בטווח 7 מטרים (עד 8), וכל חבר בטווח 10 מטרים (גם את/ה) מתרפא מיד ב-30% מהבריאות ועוד 10% במשך 4 שניות.', 'A great chalice of dawn rises before you, tips and pours its light: the burst deals a heavy blow to every foe within 7 m (8 at most), and every ally within 10 m (you too) heals 30% of its health at once and 10% more over 4 s.', 'Un gran cáliz del alba se alza ante ti, se inclina y vierte su luz: el estallido asesta un golpe pesado a cada enemigo a 7 m (8 como máximo), y cada aliado a 10 m (tú también) cura al instante un 30 % de su salud y un 10 % más en 4 s.') },
    run(c) {
      const g = c.g, p = c.p; play('sv4_167_rise', 1);
      const f0 = p.facing, cx = p.pos.x + Math.sin(f0) * 1.6, cz = p.pos.z + Math.cos(f0) * 1.6, gy = c.kit.raw.ground(cx, cz, p.pos.y);
      runStd(c, {
        telegraph(c, pt, life) { void pt; c.kit.telegraph(p.pos, { r: 7, life, color: '#ffd860' }); }, // (v4look B: its sigil dropped, the rune ring under it was a second ring)
        impact(c, h, ctr, foes) {
          void foes;
          c.kit.wall(p.pos, { color: '#ffe08a', r0: 1, r1: 7.6, h: 1.6, layers: 2, life: .6 });
          c.kit.flash({ x: cx, y: gy + 3, z: cz }, { color: '#ffffff', r: 4.2, life: .3 }); burst(c, { x: cx, y: gy + 3.2, z: cz }, { col: '#ffd860', r: 4.4, life: .5, n: 16, opacity: .8 });
          allies(g)?.many(allyList(g, 10), { k: 'heal', pct: healPct(g, .3) });
          partyHeal(g, { pct: .1, time: 4, every: 1, r: 10 });
          g.flash?.(.14, '#fff2c0'); g.shake?.(.45); g.hitstop?.(.08); play('sv4_167_burst', 1);
        },
      });
      // the chalice: rises (0 .. .8), glows, tips toward her (1.1 .. 1.45) and pours; gone in the burst's light
      const ch = vox('b9chalice', CHALICE, CHALICE_PAL, { px: .13, depth: 3, outline: false });
      c.kit.add(ch, 1.55, (e, k, dt, cam) => {
        const up = ease(Math.min(1, e.t / .8)), tip = e.t > 1.1 ? ease(Math.min(1, (e.t - 1.1) / .35)) : 0;
        ch.position.set(cx, gy - 1.6 + 3.4 * up + Math.sin(e.t * 3) * .05, cz); ch.rotation.set(0, cam ? Math.atan2(cam.position.x - cx, cam.position.z - cz) : f0, 0); ch.rotateZ(tip * .9);
        setOpacity(ch, Math.min(1, e.t / .2));
      });
      c.at(.85, null, () => { c.kit.runes({ x: cx, y: gy, z: cz }, { n: 6, r: 1.6, color: '#ffe08a', life: .7, rise: 2, spin: 1.6, y: 2.2 }); play('sv4_167_glow', .8); });
    },
    sfx: {
      sv4_167_rise: { rv: .8, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 131], [1.2, 262]], a: .6, d: .6, v: .04, filt: ['lowpass', 900] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 400], [1.2, 2400]], a: .8, d: .4, v: .08 }); } },
      sv4_167_glow: { rv: .7, f(A, t) { for (const [i, f] of [523, 659, 784, 1046, 1318].entries()) A.tone(t + i * .08, { w: 'sine', f, a: .02, d: .7, v: .04 }); } },
      sv4_167_burst: { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 196], [.6, 65]], a: .003, d: .7, v: .5 }); A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 5000], [.5, 800]], a: .005, d: .5, v: .3 }); for (const [i, f] of [1046, 1318, 1568, 2093].entries()) A.tone(t + .05 + i * .03, { w: 'triangle', f, a: .005, d: 1, v: .04 }); } },
    },
  },

  // ================================================================================== job 3: Oracle of Delphi (teal-violet)
  // ---- Oracle Bolt (STRIKE): the oracle's eye flies at one foe (12 m), slower than Radiant Dart and heavier, leaving a violet wake
  'SKL-168': {
    e: { tgt: 'proj', range: 12, speed: 18, cap: 1, los: true, anim: 'gaze', pv: 15, dur: .5, el: 'celestial', tags: ['magic', 'single', 'projectile'],
      hits: [{ travel: true, at: .22, beu: 1.7 }], cost: 22,
      desc: L('עין האורקל עפה אל אויב אחד (12 מטרים) ומתפוצצת עליו בניצוץ נבואי טורקיז-סגול.', 'The oracle\'s eye flies at one foe (12 m) and bursts on it in a teal-violet flash of prophecy.', 'El ojo del oráculo vuela hacia un enemigo (12 m) y estalla en él en un destello profético turquesa y violeta.') },
    run(c) {
      play('sv4_168_open', .7);
      let eye = null;
      runStd(c, {
        fly() { if (eye) bill(eye, c.g.skillFx?.camera); }, // (after the runner's lookAt: the eye always faces the camera)
        launch(c, from) {
          play('sv4_168_fly', .7);
          const ey = vox('b9eye', EYE, EYE_PAL, { px: SMOOTH.on ? .19 : .14, depth: 1, outline: false }); // (Phase C: bigger, it reads from the far camera) ey.position.set(from.x, from.y, from.z);
          eye = ey; const ent = c.kit.add(ey, 1.2, (e) => { const s = 1 + Math.sin(e.t * 16) * .08; ey.scale.set(s, s, s); });
          c.kit.trail(() => (ent.dead ? null : ey.position), { color: '#8a5aff', size: .3, life: .38, dur: 1, every: .016 });
          return ent;
        },
        contact(c, at, f) {
          c.kit.flash({ x: at.x, y: at.y, z: at.z }, { color: '#5affe8', r: f ? 1.5 : .9, life: .2 });
          if (f) { c.kit.shock(f.pos, { color: '#8a5aff', r0: .2, r1: 1.6, life: .3 }); if (SMOOTH.on) glowBurst(c, { x: at.x, y: at.y, z: at.z }, { color: '#5affe8', size: 1.4, n: 12, r: 1.6 }); play('sv4_168_hit', .9); }
        },
      });
    },
    sfx: {
      sv4_168_open: { rv: .4, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 330], [.15, 660]], a: .05, d: .12, v: .05, vib: [9, 15, .05] }); } },
      sv4_168_fly: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 880], [.4, 740]], a: .01, d: .4, v: .03, vib: [12, 20, .05] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 4, fc: [[0, 1200], [.4, 2400]], a: .02, d: .4, v: .08 }); } },
      sv4_168_hit: { rv: .5, f(A, t) { A.metal(t, 1480, [1, 2.2, 3.7], [.2, .1, .05], [.35, .2, .1], .06); A.tone(t, { w: 'sine', fc: [[0, 440], [.3, 220]], a: .003, d: .3, v: .1 }); } },
    },
  },

  // ---- Prophetic Mend (HEAL, by what is missing): the ally with the least health within 12 m (herself too) heals half the
  // health it is missing (8% at least, 40% at most). A teal laurel rises round it from its feet to its head
  'SKL-169': {
    e: { tgt: 'self', anim: 'prophecy', pv: 16, dur: .6, el: 'celestial', tags: ['heal', 'ally'], heal: { party: true }, cost: 38, cd: 12,
      desc: L('זר דפנה טורקיז עולה סביב החבר הפגוע ביותר בטווח 12 מטרים (גם סביבך) ומרפא אותו בחצי מהבריאות שחסרה לו (לפחות 8%, לכל היותר 40%).', 'A teal laurel rises round the most hurt ally within 12 m (you too) and heals it half the health it is missing (8% at least, 40% at most).', 'Un laurel turquesa se alza alrededor del aliado más herido a 12 m (tú también) y le cura la mitad de la salud que le falta (8 % como mínimo, 40 % como máximo).') },
    run(c) {
      const g = c.g; play('sv4_169_see', .8);
      runStd(c, {});
      c.at(.15, 'launch', () => {
        const h = pickAlly(g, 'lowest'); if (!h) return;
        const lr = vox('b9laurel', LAUREL, LAUREL_PAL, { px: .11, depth: 1, outline: false });
        c.kit.add(lr, .9, (e, k) => {
          const q = posOf(h), gy = c.kit.raw.ground(q.x, q.z, q.y ?? 0), up = ease(Math.min(1, e.t / .5));
          lr.position.set(q.x, gy + .15 + 1.9 * up, q.z); lr.rotation.set(-PI / 2, 0, e.t * 1.8); const s = 1.15 - .35 * up; lr.scale.set(s, s, s);
          setOpacity(lr, k < .7 ? 1 : (1 - k) / .3);
        });
        c.at(.55, 'impact', () => {
          const pct = Math.min(.4, Math.max(.08, missing(h) * .5));
          allies(g)?.apply(h, { k: 'heal', pct: healPct(g, pct) });
          const q = posOf(h); c.kit.flash({ x: q.x, y: (q.y ?? c.p.pos.y) + 2.1, z: q.z }, { color: '#5affe8', r: 1.4, life: .22 });
          if (SMOOTH.on) { const gq = c.kit.raw.ground(q.x, q.z, q.y ?? 0); column(c, { x: q.x, y: gq, z: q.z }, 2.4, { color: '#5affe8', w: .8, life: .6, up: 12 }); aura(c, { x: q.x, y: gq, z: q.z }, { color: '#3ae0d0', r: 1.3, life: .8 }); } // (Phase C: healing light rises round her)
          play('sv4_169_mend', .9);
        });
      });
      c.finish(1.1);
    },
    sfx: {
      sv4_169_see: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 392], [.5, 587]], a: .2, d: .3, v: .04, vib: [6, 8, .1] }); } },
      sv4_169_mend: { rv: .7, f(A, t) { for (const [i, f] of [587, 740, 880, 1175].entries()) A.tone(t + i * .05, { w: 'sine', f, a: .01, d: .6, v: .04 }); } },
    },
  },

  // ---- Omen Seal (DEBUFF by decisions.js): an omen is set on one foe (10 m) for 8 s: every blow it takes, from anyone, is 25%
  // heavier (the core's mark). An omen-eye in a triangle hangs over it and a violet sign lies under it while it holds
  'SKL-170': {
    e: { tgt: 'mark', range: 10, cap: 1, los: true, anim: 'gaze', pv: 17, dur: .5, el: 'celestial', tags: ['debuff', 'mark', 'single'], cost: 26, cd: 14,
      desc: L('אות רע מונח על אויב אחד (10 מטרים) ל-8 שניות: כל מכה שהוא סופג, מכל אחד, חזקה ב-25%.', 'An omen is set on one foe (10 m) for 8 s: every blow it takes, from anyone, is 25% heavier.', 'Se impone un augurio a un enemigo (10 m) durante 8 s: cada golpe que recibe, de quien sea, es un 25 % más fuerte.') },
    run(c) {
      const g = c.g; play('sv4_170_whisper', .8);
      runStd(c, {});
      c.at(.3, 'impact', () => {
        const f = alive(c.markTgt) ? c.markTgt : null; if (!f) { play('sv4_001_miss', .5); return; }
        c.core.cc(c, f, { k: 'mark', dur: 8 });
        const until = f.marked;
        const om = vox('b9omen', OMEN, OMEN_PAL, { px: .09, depth: 1, outline: false });
        const ent = c.kit.raw.add(om, 8.2, (e, k, dt, cam) => {
          const now = g.skillFx?.now?.() ?? g.time;
          if (!alive(f) || (f.marked || 0) < until - .01 || now > (f.marked || 0)) return false;
          om.position.set(f.pos.x, f.pos.y + (f.T?.height || 1.8) + .8 + Math.sin(e.t * 3) * .08, f.pos.z); bill(om, cam);
          const s = e.t < .2 ? .4 + 3 * e.t : 1; om.scale.set(s, s, s); setOpacity(om, (f.marked - now) < 1 ? (f.marked - now) : .95);
        });
        void ent;
        c.kit.groundMark(f.pos, { kind: 'sigil', r: 1.3, color: '#8a5aff', life: 1.2, grow: .3 });
        c.kit.flash(topOf(f, .7), { color: '#c8a8ff', r: 1.1, life: .18 });
        play('sv4_170_seal', .9);
      });
      c.finish(1.5);
    },
    sfx: {
      sv4_170_whisper: { rv: .6, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 6, fc: [[0, 900], [.3, 1600]], a: .1, d: .2, v: .1 }); } },
      sv4_170_seal: { rv: .7, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 196], [.4, 147]], a: .005, d: .5, v: .05, filt: ['lowpass', 1000] }); A.metal(t, 740, [1, 1.5, 2.9], [.2, .1, .05], [.6, .4, .2], .05); } },
    },
  },

  // ---- Clear Vision (BUFF, the group's cleanse): an eye opens over her and a teal wave of sight runs out 12 m: every ally in
  // it (herself too) loses every debuff. Nothing stays after (that is Purity Seal's, on one)
  'SKL-171': {
    e: { tgt: 'self', anim: 'fate', pv: 18, dur: .65, el: 'celestial', tags: ['buff', 'cleanse', 'party'], cost: 44, cd: 24,
      desc: L('עין נפתחת מעלייך/מעליך וגל ראייה טורקיז יוצא ל-12 מטרים: כל חבר בתוכו (גם את/ה) מאבד את כל הדיבאפים.', 'An eye opens above you and a teal wave of sight runs out 12 m: every ally in it (you too) loses every debuff.', 'Un ojo se abre sobre ti y una onda turquesa de visión recorre 12 m: cada aliado en ella (tú también) pierde todos los perjuicios.') },
    run(c) {
      const g = c.g, p = c.p; play('sv4_171_open', .8);
      runStd(c, {});
      const ey = vox('b9bigeye', BIGEYE, BIGEYE_PAL, { px: .085, depth: 1, outline: false });
      c.kit.add(ey, 1.1, (e, k, dt, cam) => {
        const open = e.t < .35 ? ease(e.t / .35) : 1;
        ey.position.set(p.pos.x, p.pos.y + 3.1, p.pos.z); bill(ey, cam); ey.scale.set(1, Math.max(.05, open), 1);
        setOpacity(ey, k < .7 ? 1 : (1 - k) / .3);
      });
      c.at(.4, 'launch', () => {
        c.kit.wall(p.pos, { color: '#5affe8', r0: .5, r1: 12, h: .9, layers: 2, life: .6 });
        allies(g)?.many(allyList(g, 12), cleanseFx);
        play('sv4_171_wave', .9);
      });
      c.finish(1.15);
    },
    sfx: {
      sv4_171_open: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 220], [.35, 440]], a: .2, d: .2, v: .05 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 500], [.35, 1500]], a: .3, d: .1, v: .06 }); } },
      sv4_171_wave: { rv: .8, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 2000], [.6, 8000]], a: .01, d: .6, v: .1 }); for (const [i, f] of [880, 1109, 1319].entries()) A.tone(t + i * .04, { w: 'sine', f, a: .01, d: .7, v: .035 }); } },
    },
  },

  // ---- Star Blessing (BUFF, the group's mana): a star falls on every ally within 10 m (herself too, 6 at most shown): each gets
  // 25% of its mana back over 8 s
  'SKL-172': {
    e: { tgt: 'self', anim: 'summon', pv: 19, dur: .6, el: 'celestial', tags: ['buff', 'party', 'mana'], cost: 30, cd: 40,
      desc: L('כוכב נופל על כל חבר בטווח 10 מטרים (גם עלייך/עליך): כל אחד מקבל בחזרה 25% מהמאנה שלו במשך 8 שניות.', 'A star falls on every ally within 10 m (you too): each gets 25% of its mana back over 8 s.', 'Una estrella cae sobre cada aliado a 10 m (tú también): cada uno recupera un 25 % de su maná en 8 s.') },
    run(c) {
      const g = c.g, p = c.p; play('sv4_172_call', .8);
      runStd(c, {});
      c.at(.2, 'launch', () => {
        const hs = allyList(g, 10);
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 2.2, color: '#8a5aff', life: 1.2, grow: .3 });
        hs.slice(0, 6).forEach((h, i) => {
          const st = vox('b9star', STAR, STAR_PAL, { px: .19, depth: 1, outline: false }), d0 = i * .07;
          c.kit.add(st, .75 + d0, (e, k, dt, cam) => {
            const q = posOf(h), gy = c.kit.raw.ground(q.x, q.z, q.y ?? 0), fall = Math.min(1, Math.max(0, (e.t - d0) / .45));
            st.position.set(q.x + (1 - fall) * 1.2, gy + 5.5 - 4.2 * ease(fall), q.z - (1 - fall) * .6); bill(st, cam); st.rotateZ(e.t * 5);
            st.visible = e.t >= d0; setOpacity(st, fall < 1 ? 1 : Math.max(0, 1 - (e.t - d0 - .45) / .3));
            if (fall >= 1 && !e.hit) { e.hit = true; allies(g)?.apply(h, { k: 'mana', pct: .25, time: 8 }); play('sv4_172_land', .6); }
          }).launched = true; // (a star on its way still lands when a skill cuts into the cast)
        });
      });
      c.finish(1.4); // (each star gives its mana where it lands: the cast lives till the last one has)
    },
    sfx: {
      sv4_172_call: { rv: .7, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 1568], [.5, 2349]], a: .1, d: .4, v: .025 }); A.tone(t, { w: 'sine', fc: [[0, 784], [.5, 1175]], a: .1, d: .4, v: .03 }); } },
      sv4_172_land: { rv: .5, f(A, t) { A.metal(t, 2349, [1, 2.01], [.12, .05], [.4, .2], .04); } },
    },
  },

  // ---- Future Wound (STRIKE, delayed): a light cut now (10 m, one foe) and a prophecy written on it: a violet clock closes round
  // it and 1.3 s later the wound it foretold bursts (the heavier blow). Cast another skill meanwhile: the wound still comes
  'SKL-173': {
    e: { tgt: 'mark', range: 10, cap: 1, los: true, anim: 'cast', pv: 20, dur: .5, el: 'celestial', tags: ['magic', 'single', 'delayed'],
      hits: [{ at: .25, beu: .6 }, { at: 1.55, beu: 2.0, heavy: true }], cost: 30,
      desc: L('חתך קל עכשיו על אויב אחד (10 מטרים) ונבואה נכתבת עליו: שעון סגול נסגר סביבו, ואחרי 1.3 שניות הפצע שנחזה מתפוצץ במכה הכבדה. גם אם מטילים סקיל אחר בינתיים, הפצע מגיע.', 'A light cut now on one foe (10 m) and a prophecy written on it: a violet clock closes round it and 1.3 s later the foretold wound bursts in the heavier blow. Even if you cast another skill meanwhile, the wound comes.', 'Un corte leve ahora a un enemigo (10 m) y una profecía escrita en él: un reloj violeta se cierra a su alrededor y 1,3 s después la herida anunciada estalla en el golpe más fuerte. Aunque lances otra habilidad mientras tanto, la herida llega.') },
    run(c) {
      const g = c.g, H = c.e.hits; play('sv4_173_write', .8);
      c.e = Object.assign({}, c.e, { hits: [H[0]] });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) return;
          c.kit.flash(topOf(f, .6), { color: '#c8a8ff', r: .9, life: .14 });
          // the clock and the burst live with the prophecy, not with her pose (launched: a skill cut in leaves them)
          const cl = vox('b9clock', CLOCK, CLOCK_PAL, { px: .1, depth: 1, outline: false });
          halo(c, () => (cl.parent ? cl.position : null), { color: '#8a5aff', size: 1.8, dur: 1.4 }).launched = true; // (Phase C: the prophecy's clock glows round the foe)
          // (its life is longer than the wait: the kit never calls a piece whose life ran out, so a long frame cannot skip the burst)
          const ent = c.kit.add(cl, 2, (e, k0, dt) => {
            if (!alive(f)) return false;
            const k = Math.min(1, e.t / 1.3), gy = c.kit.raw.ground(f.pos.x, f.pos.z, f.pos.y), s = 1.25 - .8 * k;
            cl.position.set(f.pos.x, gy + .9, f.pos.z); cl.rotation.set(-PI / 2, 0, -e.t * 4.6); cl.scale.set(s, s, s);
            setOpacity(cl, .55 + .45 * k);
            if (e.t >= 1.3) {
              if (!e.burst) { e.burst = true; resolveHit(c, H[1], 0, null, true, [f]); c.kit.flash(topOf(f, .55), { color: '#5affe8', r: 2, life: .24 }); c.kit.shock(f.pos, { color: '#8a5aff', r0: .2, r1: 2.4, life: .3 }); if (SMOOTH.on) glowBurst(c, topOf(f, .55), { color: '#8a5aff', size: 1.8, rays: 8, n: 14, r: 2.4 }); g.hitstop?.(.05); play('sv4_173_burst', 1); }
              return false;
            }
            if (Math.floor(e.t / .33) !== Math.floor((e.t - dt) / .33)) play('sv4_173_tick', .4 + k * .4);
          });
          ent.launched = true;
          play('sv4_173_cut', .7);
        },
      });
      c.finish(1.75);
    },
    sfx: {
      sv4_173_write: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 5, fc: [[0, 2000], [.2, 3500]], a: .02, d: .15, v: .08 }); } },
      sv4_173_cut: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.08, 1500]], a: .002, d: .08, v: .25 }); } },
      sv4_173_tick: { rv: .3, f(A, t) { A.metal(t, 1760, [1, 2.3], [.12, .05], [.06, .04], .04); } },
      sv4_173_burst: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 330], [.4, 110]], a: .003, d: .45, v: .35 }); A.metal(t, 1109, [1, 2.4, 3.9], [.25, .12, .06], [.5, .3, .2], .07); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 4000], [.3, 900]], a: .003, d: .3, v: .25 }); } },
    },
  },

  // ---- Oracle's Mercy (HEAL, signature): the Pythia's tripod appears by the ally with the least health within 12 m (herself
  // too); its teal smoke rises round it: it heals 15% of its health at once and is shielded by 10% of it for 6 s
  'SKL-174': {
    e: { tgt: 'self', anim: 'heal', pv: 21, dur: .65, el: 'celestial', tags: ['heal', 'ally', 'shield'], heal: { party: true }, cost: 42, cd: 16,
      desc: L('החצובה של הפיתיה מופיעה ליד החבר הפגוע ביותר בטווח 12 מטרים (גם לידך): העשן הטורקיז שלה מרפא אותו ב-15% מהבריאות מיד ונותן לו מגן של 10% ממנה ל-6 שניות.', 'The Pythia\'s tripod appears by the most hurt ally within 12 m (you too): its teal smoke heals it 15% of its health at once and shields it for 10% of it for 6 s.', 'El trípode de la Pitia aparece junto al aliado más herido a 12 m (tú también): su humo turquesa le cura al instante un 15 % de su salud y lo escuda con un 10 % de ella durante 6 s.') },
    run(c) {
      const g = c.g; play('sv4_174_smoke', .8);
      runStd(c, {});
      c.at(.12, 'launch', () => {
        const h = pickAlly(g, 'lowest'); if (!h) return;
        const tp = vox('b9tripod', TRIPOD, TRIPOD_PAL, { px: .13, depth: 2, outline: false }), side = c.p.facing + PI / 2;
        c.kit.add(tp, 1.15, (e, k, dt, cam) => {
          const q = posOf(h), x = q.x + Math.sin(side) * 1.1, z = q.z + Math.cos(side) * 1.1, gy = c.kit.raw.ground(x, z, q.y ?? 0), up = ease(Math.min(1, e.t / .25));
          tp.position.set(x, gy - 1.3 + 2.65 * up, z); bill(tp, cam); setOpacity(tp, k < .75 ? 1 : (1 - k) / .25);
        });
        c.kit.trail(() => { const q = posOf(h); return { x: q.x + Math.sin(side) * 1.1 + Math.sin(c.t * 9) * .2, y: (q.y ?? c.p.pos.y) + 1.9, z: q.z + Math.cos(side) * 1.1 }; }, { color: '#5affe8', size: .3, life: .6, dur: .9, rise: 1.6, jitter: .25 });
        c.at(.6, 'impact', () => {
          const A = allies(g); if (!A) return;
          A.apply(h, { k: 'heal', pct: healPct(g, .15) }); A.apply(h, { k: 'shield', pct: .1, time: 6, cap: .1 });
          const q = posOf(h); c.kit.groundMark(q, { kind: 'shield', r: 1.2, color: '#8a5aff', life: 1, grow: .25 });
          play('sv4_174_mercy', .9);
        });
      });
      c.finish(1.6);
    },
    sfx: {
      sv4_174_smoke: { rv: .6, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 400], [.6, 1200]], a: .2, d: .4, v: .15 }); } },
      sv4_174_mercy: { rv: .8, f(A, t) { for (const [i, f] of [440, 554, 659, 880].entries()) A.tone(t + i * .06, { w: 'triangle', f, a: .02, d: .7, v: .035 }); A.metal(t, 880, [1, 2.76], [.12, .05], [.8, .4], .04); } },
    },
  },

  // ---- Delphic Revelation (ULTIMATE III): the heavens' eye opens high over her (telegraphed, 8 m); every ally within 10 m
  // (herself too) is shielded by 15% of its health for 8 s, and the eye rains six beams of light, each on a foe of the dome in
  // turn (8 at most), the last one the heaviest
  'SKL-175': {
    e: { tgt: 'around', radius: 8, cap: 8, los: true, tele: true, anim: 'ult', pv: 22, dur: 2.6, el: 'celestial', tags: ['magic', 'aoe', 'ultimate', 'shield'], ult: true,
      hits: [{ at: 1.1, beu: .6, n: 5, every: .2 }, { at: 2.15, beu: 1.6, heavy: true, r: 8 }], cost: 250, cd: 100,
      desc: L('עין השמיים נפתחת גבוה מעלייך/מעליך: כל חבר בטווח 10 מטרים (גם את/ה) מקבל מגן של 15% מהבריאות ל-8 שניות, והעין ממטירה חמש קרני אור, כל אחת על אויב אחר בכיפה (8 מטרים), ובסוף קרן ענקית על כולם.', 'The heavens\' eye opens high above you: every ally within 10 m (you too) is shielded by 15% of its health for 8 s, and the eye rains five beams of light, each on another foe of the dome (8 m), and at the end one great beam on them all.', 'El ojo del cielo se abre en lo alto sobre ti: cada aliado a 10 m (tú también) recibe un escudo del 15 % de su salud durante 8 s, y el ojo hace llover cinco rayos de luz, cada uno sobre otro enemigo de la cúpula (8 m), y al final un gran rayo sobre todos.') },
    run(c) {
      const g = c.g, p = c.p, cx = p.pos.x, cz = p.pos.z, cy = p.pos.y, hs = c.e.hits; play('sv4_175_heavens', 1);
      c.e = Object.assign({}, c.e, { hits: [hs[1]] });
      runStd(c, {
        telegraph(c, pt, life) { void pt; c.kit.telegraph(p.pos, { r: 8, life: Math.min(life, 1.1), color: '#5affe8' }); }, // (v4look B: its sigil dropped, a second ring under the rune ring)
        impact(c, h, ctr, foes) {
          void foes;
          c.kit.wall({ x: cx, y: cy, z: cz }, { color: '#5affe8', r0: 1, r1: 8.4, h: 2.2, layers: 2, life: .6 });
          g.flash?.(.14, '#d8fff8'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_175_judgement', 1);
        },
      });
      // the eye: opens over her (0 .. .7), watches, closes after the last beam
      const ey = vox('b9bigeye', BIGEYE, BIGEYE_PAL, { px: .13, depth: 1, outline: false });
      c.kit.add(ey, 2.45, (e, k, dt, cam) => {
        const open = e.t < .7 ? ease(e.t / .7) : e.t > 2.15 ? Math.max(.05, 1 - (e.t - 2.15) / .3) : 1;
        ey.position.set(cx, cy + 6.8, cz); bill(ey, cam); ey.scale.set(1, Math.max(.05, open), 1); setOpacity(ey, Math.min(1, e.t / .2));
      });
      c.at(.8, 'launch', () => { shield(g, { pct: .15, time: 8, cap: .15, r: 10, party: true }); play('sv4_175_ward', .8); });
      const beam = (x, z, big) => {
        const b = vox('b9beam', BEAM, BEAM_PAL, { px: big ? .5 : .16, depth: 1, outline: false }), gy = c.kit.raw.ground(x, z, cy);
        c.kit.add(b, big ? .4 : .19, (e, k, dt, cam) => {
          stretchUp(b, x, gy, z, 6.2 * Math.min(1, e.t / .05), (big ? .5 : .16) * 20);
          if (cam) b.rotation.set(0, Math.atan2(cam.position.x - x, cam.position.z - z), 0); setOpacity(b, k < .5 ? 1 : (1 - k) / .5);
        });
      };
      rainRun(c, hs[0], () => c.core.targets({ kind: 'circle', x: cx, z: cz, r: 8, cap: 8 }), (f, i) => {
        const a = i * 2.4, x = f ? f.pos.x : cx + Math.sin(a) * 4, z = f ? f.pos.z : cz + Math.cos(a) * 4;
        beam(x, z, false); play('sv4_175_beam', .7 + i * .06);
      });
      c.at(2.1, null, () => { beam(cx, cz, true); burst(c, { x: cx, y: cy + 3.2, z: cz }, { col: '#5affe8', r: 4.4, life: .5, n: 16, opacity: .8 }); });
    },
    sfx: {
      sv4_175_heavens: { rv: .9, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 110], [1, 165]], a: .5, d: .6, v: .05, filt: ['lowpass', 800] }); A.tone(t, { w: 'sine', fc: [[0, 440], [1, 660]], a: .5, d: .5, v: .03, vib: [5, 6, .3] }); } },
      sv4_175_ward: { rv: .7, f(A, t) { A.metal(t, 659, [1, 2.01, 3.02], [.2, .1, .05], [.8, .5, .3], .05); } },
      sv4_175_beam: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 6000], [.15, 2000]], a: .003, d: .15, v: .2 }); A.tone(t, { w: 'sine', fc: [[0, 1760], [.15, 880]], a: .003, d: .15, v: .05 }); } },
      sv4_175_judgement: { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 165], [.7, 55]], a: .003, d: .8, v: .5 }); A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 6000], [.6, 700]], a: .005, d: .6, v: .3 }); for (const [i, f] of [880, 1109, 1319, 1760].entries()) A.tone(t + .05 + i * .04, { w: 'sine', f, a: .005, d: 1.1, v: .035 }); } },
    },
  },
});
