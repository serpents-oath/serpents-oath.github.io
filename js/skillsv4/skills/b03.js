// SKILLS V4, batch 3: archer jobs 1-3. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-040 SKL-041 SKL-042 SKL-043 SKL-044 SKL-045 SKL-046 SKL-047 SKL-048 SKL-049 SKL-050 SKL-051 SKL-052 SKL-053 SKL-054 SKL-055 SKL-056 SKL-057 SKL-058 SKL-059 SKL-060 SKL-061 SKL-062 SKL-063
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11: "pay attention to the small details, everything is super critical ... it has to speak the game's language and be
// impressive and precise. Remember the optimisation." Each skill below has its own pose and timing, its own pieces and sounds:
//   job 1 Arcadian Hunter (10-39)   040 Split Fletching   047 Falcon Shot   042 Steady Hand   045 Hunter's Eye   043 Fox Mark
//                                   041 Briar Tip         044 Barbed Line   046 Oak Trap
//   job 2 Moon Sniper (40-79)       048 Windstep          052 Ricochet Shaft 054 Crescent Shot 050 Hawk Focus    049 Lunar Pin
//                                   051 Falling Arrows    053 Rain Needle   055 Moonfall Barrage (ultimate II)
//   job 3 Forest Stalker (80-149)   059 Sunbeam Bolt      057 Thorn Constellation 058 Eagle Oath 061 Quiver Storm 056 Viper Arrow
//                                   060 Bloom Trap        062 Warden's Seal 063 Arcadian Judgment (ultimate III)
// The review's near-duplicates (skills-v4-review.md 4) inside this batch, made apart:
//   Falling Arrows / Rain Needle   a ground circle hit from the sky in four waves (arrows fall point down, stick and fade) /
//                                  a PIERCING LINE: a level storm of thin silver needles straight out of the bow (no circle)
//   Steady Hand / Hawk Focus       +15% power (her blows land harder), a reticle closing on her hands /
//                                  +4 m bow reach and +10% crit, a hawk wheeling over her and a sight line thrown ahead
//   Hunter's Eye                   +15% critical chance: a green hunter's eye opening over her head (no creature, no reticle)
//
// Performance (Roy 14.11): looks only from c.kit and cached pieces. The voxel models here (arrows, the falcon, the fox, the
// moon, the spirits...) come from a small POOL (pv below): built once each (cached geometry, one material set each, never
// disposed), handed back out when the kit drops them, so no cast makes a material or a geometry of its own; they draw with no
// ink hull (one draw each) unless they are big. Per-frame updates allocate nothing (module temporaries).
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { trap } from '../prims.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const chest = (e) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .55, z: e.pos.z });
const bow = (p) => at(p, p.facing, .6, 1.25);
const gy = (c, x, z, y0) => c.kit.raw.ground(x, z, y0);
const now = (g) => g.time || 0;

// ------------------------------------------------------------------------------------------------ the pool (local helper)
// pv(key, rows, pal, o): a voxel model from the pool. o.z: the model's +x (its nose) turned to +z, so lookAt aims it; o.flat:
// laid flat (seen from above); o.ink: an outline hull (two draws). Built once per free slot; the kit's drop() takes it out of
// the scene (its materials are not marked own, so they live on) and the next pv() hands the same object out again.
// CANDIDATE FOR THE KIT (skillkit.js): a pooled voxelAt.
const POOL = new Map();
function pv(key, rows, pal, o = {}) {
  let list = POOL.get(key); if (!list) POOL.set(key, (list = []));
  let grp = null;
  for (let i = 0; i < list.length; i++) if (!list[i].parent) { grp = list[i]; break; }
  if (!grp) {
    const m = voxel(rows, pal, { px: o.px ?? .06, depth: o.depth ?? 1, outline: o.ink ? o.ink : false, opacity: o.opacity ?? 1, order: o.order });
    for (const mt of m.userData.mats) { mt.userData.own = false; mt.depthWrite = false; }
    grp = new THREE.Group(); grp.add(m); grp.userData.mats = m.userData.mats; grp.userData.inner = m; grp.userData.op = o.opacity ?? 1;
    if (o.z) m.rotation.y = -PI / 2;
    if (o.flat) m.rotation.x = -PI / 2;
    list.push(grp);
  }
  grp.position.set(0, 0, 0); grp.rotation.set(0, 0, 0); grp.scale.set(1, 1, 1); grp.visible = true;
  setOpacity(grp, grp.userData.op);
  return grp;
}
const fade = (grp, k) => setOpacity(grp, grp.userData.op * k);

// a look-only arrow (or any pooled model) from a to b in T s on an arc of height h; it sticks where it lands for `stick` s
// (fading), onLand(pos) once. The damage is never its business (the runner's or the cast's own blow).
function fly(c, obj, a, b, T, o = {}) {
  const h = o.h ?? 0, stick = o.stick ?? 0, kit = o.raw ? c.kit.raw : c.kit; let landed = false;
  obj.position.set(a.x, a.y, a.z);
  const ent = kit.add(obj, T + stick + .01, (e) => {
    const q = Math.min(1, e.t / T);
    if (q < 1) {
      const q2 = q + .02, y = a.y + (b.y - a.y) * q + Math.sin(q * PI) * h, y2 = a.y + (b.y - a.y) * q2 + Math.sin(q2 * PI) * h;
      obj.position.set(a.x + (b.x - a.x) * q, y, a.z + (b.z - a.z) * q);
      obj.lookAt(a.x + (b.x - a.x) * q2, y2, a.z + (b.z - a.z) * q2);
      if (o.spin) obj.rotateZ(e.t * o.spin);
      o.step?.(obj.position, q);
    } else {
      if (!landed) { landed = true; obj.position.set(b.x, b.y, b.z); o.onLand?.(obj.position); if (!stick) return false; }
      fade(obj, Math.max(0, 1 - (e.t - T) / stick));
    }
  });
  if (o.launched) ent.launched = true;
  return ent;
}
// a status's look over a foe for as long as it lasts (the kit itself, not the cast: a status outlives the cast, as a burn does)
function overFoe(c, e, obj, dur, o = {}) {
  const until = now(c.g) + dur, H = (e.T?.height || 1.8) + (o.y ?? .7);
  return c.kit.raw.add(obj, dur, (en, k, dt, cam) => {
    if (!alive(e) || now(c.g) > until || (o.still && !o.still())) return false;
    obj.position.set(e.pos.x, e.pos.y + H + Math.sin(en.t * 3) * .07, e.pos.z);
    if (cam && o.face !== false) obj.quaternion.copy(cam.quaternion);
    fade(obj, Math.min(1, en.t / .15) * (k > .85 ? (1 - k) / .15 : 1));
  });
}
// the foe she means: the target if alive and in range and sight, else the nearest in a cone ahead; prefer(f) picks first
function foeAhead(c, R, prefer) {
  const p = c.p, o = c.origin;
  if (prefer) { const fs = c.core.targets({ kind: 'circle', x: o.x, z: o.z, r: R, cap: 12 }).filter(prefer); if (fs.length) return fs[0]; }
  if (alive(c.tgt) && flat(o, c.tgt.pos) <= R + 1) return c.tgt;
  return c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: R, arc: 1.6, cap: 1 })[0] || null;
}

// ------------------------------------------------------------------------------------------------ two buffs the core has no field for
// (local helpers; CANDIDATES FOR THE CORE): Hawk Focus's bow reach and Eagle Oath's damage on marked foes. Time-based state
// read by one updater (installed on the first cast), so a cut or cancelled cast can never leave a weapon stretched.
const ST = { reachUntil: 0, reachAdd: 0, W: null, base: 0, oathUntil: 0, oathAdd: 0, inst: null };
function install(g) {
  if (ST.inst === g) return; ST.inst = g;
  g.updaters?.push({ fn: () => {
    const H = g.hero, W = H?.W, on = now(g) < ST.reachUntil && W?.ranged;
    if (ST.W && (!on || ST.W !== W)) { ST.W.reach = ST.base; ST.W = null; }
    if (on && !ST.W) { ST.W = W; ST.base = W.reach; W.reach = W.reach + ST.reachAdd; }
  } });
  // Eagle Oath: her blows (skills: g.hitEnemy; her arrows: g.basicHit) on a marked foe weigh oathAdd more while it holds
  const wrap = (k) => { const f0 = g[k]; if (typeof f0 !== 'function') return; g[k] = (e, mul, ...r) => f0(e, now(g) < ST.oathUntil && e && e.marked > now(g) ? mul * (1 + ST.oathAdd) : mul, ...r); };
  wrap('hitEnemy'); wrap('basicHit');
}

// ------------------------------------------------------------------------------------------------ voxel masks
// an arrow, nose to +x: F fletching, S shaft, H head (palettes per skill)
const ARROW = ['FF.......H.', '.FSSSSSSSHH', 'FF.......H.'];
const NEEDLE = ['SSSSSSSSSSW'];
const THORN_ARROW = ['FF.t...t...H.', '.FSSSSSSSSSHH', 'FF...t...t.H.'];
const VIPER = ['..........GGG...', 'FF.......GGGYG...', '.FSSSSSSSGGGGGGRR', 'FF.......GGGGGG..', '..........GGG...'];
// a falcon diving, seen from the side, beak to +x
const FALCON = ['.....WW.......', '....WWWW......', '...WWWWWW.....', 'TTBBBBBBBBBY...', '.TTBBBBBBBBBYK.', '..TBBBBBBBBBBYY', '....WWWW.......'];
const FALCON_PAL = { W: '#8a6a3a', B: '#c89858', T: '#5a4024', Y: '#ffd860', K: '#14100c' };
// a fox's mask, seen from the front (Fox Mark)
const FOX = ['O.......O', 'OO.....OO', 'OOOOOOOOO', 'OWOOOOOWO', 'OKWOOOWKO', '.OOWWWOO.', '..OWWWO..', '...WKW...'];
const FOX_PAL = { O: '#ff7a1a', W: '#fff2d8', K: '#1a0c06' };
// the hunter's eye
const EYE = ['....GGGGG....', '..GGWWWWWGG..', '.GWWWIIIWWWG.', 'GWWWIIKIIWWWG', '.GWWWIIIWWWG.', '..GGWWWWWGG..', '....GGGGG....'];
const EYE_PAL = { G: '#2a5a1a', W: '#e8f4d0', I: '#5ad83a', K: '#0a1406' };
// a hawk seen from above, head to the top (laid flat)
const HAWK = ['......Y......', '.....BBB.....', 'WWW..BBB..WWW', '.WWWWBBBWWWW.', '..WWWBBBWWW..', '.....BBB.....', '....TTTTT....', '.....T.T.....'];
const HAWK_PAL = { W: '#a87a48', B: '#6a4a2a', Y: '#ffd040', T: '#e8dcc0' };
// golden eagle wings, from behind (Eagle Oath)
const WINGS = ['GG...............GG', 'GGG.............GGG', '.GGGG.........GGGG.', '.GGGGG.......GGGGG.', '..GGGGGG...GGGGGG..', '..YYGGGGG.GGGGGYY..', '...YYGGG...GGGYY...', '....YY.......YY....'];
const WINGS_PAL = { G: '#ffcf4a', Y: '#fff2b0' };
// a crescent blade laid flat (Crescent Shot), its horns to +x
const CRESCENT = ['...WWWW...', '.WWBB.....', 'WWB.......', 'WB........', 'WB........', 'WWB.......', '.WWBB.....', '...WWWW...'];
const CRESCENT_PAL = { W: '#f0f8ff', B: '#8ac8ff' };
// the moon (Moonfall Barrage)
const MOON = ['....MMMMM....', '..MMMMMMMMM..', '.MMMCCMMMMMM.', '.MMMCCMMMCMM.', 'MMMMMMMMMMMMM', 'MMCMMMMMMMMMM', 'MMMMMMMCCMMMM', '.MMMMMMCCMMM.', '.MMMMMMMMMMM.', '..MMMMMMMMM..', '....MMMMM....'];
const MOON_PAL = { M: '#e8f0ff', C: '#a8b8d8' };
// a spirit archer of Arcadia, side view facing +x, bow raised
const SPIRIT = ['...HHH.....', '...HHH..B..', '....T...BB.', '..TTTTTSSB.', '..TTTTT..B.', '...TTT..BB.', '...TTT..B..', '...T.T.....', '..TT.TT....', '..T...T....'];
const SPIRIT_PAL = { H: '#c8ffd0', T: '#6ad88a', B: '#e8ffb0', S: '#ffffff' };
const ACORN = ['..BB..', '.CCCC.', 'CCCCCC', '.AAAA.', '.AAAA.', '..AA..'];
const ACORN_PAL = { B: '#4a3018', C: '#7a5228', A: '#c8903a' };
const ROOT = ['..R..', '..R..', '.RR..', '.RRR.', 'RRRR.', 'RRRRR'];
const ROOT_PAL = { R: '#6a4a24' };
const BUD = ['..P..', '.PPP.', 'PPWPP', '.PPP.', '..G..', '.GGG.'];
const BUD_PAL = { P: '#ff7ab8', W: '#fff0a0', G: '#3a9a3a' };
const THORN = ['GG...', 'GGGGT', 'GG...'];
const THORN_PAL = { G: '#3a8a2a', T: '#e8ffb0' };
const BEAM = ['YYYYYYYYYYYYYYYY'];

// ------------------------------------------------------------------------------------------------ shared archer sounds
const TWANG = (f0, v = .3) => (A, t) => { A.tone(t, { w: 'triangle', fc: [[0, f0], [.12, f0 * .7]], a: .002, d: .14, v: v * .5 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2400], [.1, 900]], a: .001, d: .08, v }); };
const THUD = (v = .5) => (A, t) => { A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v }); A.tone(t, { fc: [[0, 220], [.06, 110]], d: .07, v: v * .5 }); };

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ================================================================ job 1 · Arcadian Hunter
  // ---- Split Fletching (STRIKE, 10): two ash arrows loosed together at a narrow angle, their split green fletching fanning
  'SKL-040': {
    e: { tgt: 'proj', range: 18, speed: 40, cap: 1, los: true, anim: 'bowshot', dur: .5, el: 'physical', tags: ['physical', 'arrow', 'projectile', 'single'],
      hits: [{ at: .26, beu: .75, n: 2, every: 0, travel: true }], cost: 11, cd: 3,
      desc: L('שני חצים נורים יחד בזווית צרה. מול אויב קרוב שניהם פוגעים בו.', 'Two arrows loosed together at a narrow angle. At a near foe both strike it.', 'Dos flechas disparadas a la vez en un ángulo estrecho. A un enemigo cercano lo alcanzan las dos.') },
    run(c) {
      play('sv4_040_draw', .7);
      const pal = { F: '#7ad86a', S: '#d8c49a', H: '#e8ecf0' };
      runStd(c, {
        launch(c, from, dir, i) {
          if (!i) { play('sv4_040_loose'); c.kit.flash(from, { color: '#b8f0a8', r: .55, life: .12 }); }
          const m = pv('a040', ARROW, pal, { z: true }); m.position.set(from.x, from.y + (i ? .07 : -.07), from.z);
          const ent = c.kit.add(m, 1);
          c.kit.trail(() => (ent.dead ? null : m.position), { color: i ? '#a8f098' : '#ffffff', size: .045, life: .2, dur: .7, every: .014 });
          return ent;
        },
        contact(c, P, foe, wall, i) {
          c.kit.flash(P, { color: '#c8f0b8', r: foe ? .75 : .5, life: .14 });
          if (foe && !i) { c.kit.debris(P, { n: 4, colors: ['#7ad86a', '#e8e0c8'], size: .05, speed: 2.2, up: 2, life: .45 }); play('sv4_040_hit'); }
        },
      });
    },
    sfx: {
      sv4_040_draw: { rv: .1, f(A, t) { A.crinkle(t, .16, .18, 1400, 1.4); } },
      sv4_040_loose: { rv: .15, f(A, t) { TWANG(420)(A, t); TWANG(520, .24)(A, t + .03); } },
      sv4_040_hit: { rv: .15, f: THUD(.45) },
    },
  },

  // ---- Falcon Shot (STRIKE, 13): the arrow becomes a falcon that climbs, wheels and stoops on her MARKED quarry (any foe if
  // none is marked): it never misses the one it chose
  'SKL-047': {
    e: { tgt: 'mark', range: 22, cap: 1, los: true, anim: 'bowshot', dur: .62, el: 'wind', tags: ['physical', 'arrow', 'single', 'homing'],
      hits: [{ at: .62, beu: 1.6 }], cost: 14, cd: 4,
      desc: L('החץ הופך לבז שמתרומם ועט על הטרף המסומן (או על האויב שמולך). הוא לא מחטיא את מי שבחר.', 'The arrow turns into a falcon that climbs and stoops on your marked prey (or the foe ahead). It never misses the one it chose.', 'La flecha se convierte en un halcón que asciende y cae en picado sobre tu presa marcada (o el enemigo de delante). Nunca falla a quien elige.') },
    run(c) {
      const g = c.g, p = c.p;
      const tg = foeAhead(c, 22, (f) => f.marked > now(g)); if (tg) c.tgt = tg;
      play('sv4_040_draw', .6);
      c.at(.24, null, () => {
        const a = bow(p), t = alive(c.tgt) ? c.tgt : null, b = t ? chest(t) : at(p, p.facing, 14, 1);
        play('sv4_047_cry', .8); play('sv4_040_loose', .6);
        const m = pv('falcon', FALCON, FALCON_PAL, { z: true, px: .07, ink: '#1a120a' });
        const mid = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + 3.2, z: (a.z + b.z) / 2 };
        // two legs: the climb (to the side, wheeling) then the stoop, steep and fast
        fly(c, m, a, mid, .22, { h: .6 });
        c.at(.47, null, () => { const m2 = pv('falcon', FALCON, FALCON_PAL, { z: true, px: .07, ink: '#1a120a' }); const tt = alive(c.tgt) ? chest(c.tgt) : b; fly(c, m2, mid, tt, .15, {}); c.kit.trail(() => (m2.parent ? m2.position : null), { color: '#ffd890', size: .07, life: .25, dur: .2, every: .01 }); });
        c.kit.trail(() => (m.parent ? m.position : null), { color: '#e8c890', size: .06, life: .3, dur: .25, every: .015 });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? chest(f) : ctr;
          c.kit.flash(P, { color: '#ffe0a0', r: 1.1, life: .18 });
          c.kit.debris(P, { n: 6, colors: ['#c89858', '#8a6a3a', '#fff2d8'], size: .07, speed: 2.4, up: 3, life: .7, gravity: 6 });
          if (f) { play('sv4_047_hit'); g.hitstop?.(.03); }
        },
      });
    },
    sfx: {
      sv4_047_cry: { rv: .3, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 2600], [.08, 3400], [.22, 2200]], a: .01, d: .24, v: .05, filt: ['bandpass', 3000, 4] }); } },
      sv4_047_hit: { rv: .2, f(A, t) { THUD(.5)(A, t); A.crinkle(t, .2, .2, 2600, 1.2); } },
    },
  },

  // ---- Steady Hand (BUFF, 17): she breathes out and her hands go still: a reticle closes on her; her blows land 15% harder for 10 s
  'SKL-042': {
    e: { tgt: 'self', anim: 'fate', dur: .55, el: 'earth', tags: ['buff'], buff: { power: .15, dur: 10, group: 'arc_steady', rank: 1 }, cost: 18, cd: 20,
      desc: L('נשיפה ארוכה, והידיים מתייצבות: כוח ההתקפה עולה ב-15% למשך 10 שניות.', 'A long breath out and your hands go still: your attack power rises by 15% for 10 s.', 'Una larga exhalación y tus manos se quedan quietas: tu poder de ataque sube un 15 % durante 10 s.') },
    run(c) {
      const p = c.p;
      play('sv4_042_breath', .8);
      c.kit.shock(p.pos, { color: '#ffd890', r0: 2.6, r1: .45, life: .45, y: p.pos.y + 1.15 }); // (the reticle closing, at her hands)
      c.at(.12, null, () => c.kit.shock(p.pos, { color: '#c8a050', r0: 1.9, r1: .35, life: .38 }));
      runStd(c, { buffAt: .4, buff(c) {
        const h = at(p, p.facing, .45, 1.2);
        c.kit.flash(h, { color: '#fff0c0', r: .9, life: .22 });
        c.kit.groundMark(p.pos, { kind: 'sigil', r: .9, color: '#e8c070', life: .9, grow: .2 });
        play('sv4_042_lock', .8);
      } });
    },
    sfx: {
      sv4_042_breath: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 900], [.4, 400]], a: .08, d: .3, v: .2 }); } },
      sv4_042_lock: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', f: 660, a: .004, d: .4, v: .07 }); A.tone(t, { w: 'sine', f: 990, a: .004, d: .3, v: .03 }); A.crk(t, .03, 400, .2, 3000); } },
    },
  },

  // ---- Hunter's Eye (BUFF, 22): a green hunter's eye opens over her head and looks out: +15% critical chance for 10 s
  'SKL-045': {
    e: { tgt: 'self', anim: 'gaze', dur: .5, el: 'poison', tags: ['buff', 'crit'], buff: { crit: .15, dur: 10, group: 'arc_eye', rank: 1 }, cost: 20, cd: 22,
      desc: L('עין צייד ירוקה נפתחת מעל הראש: סיכוי הפגיעה הקריטית עולה ב-15% למשך 10 שניות.', 'A green hunter\'s eye opens over your head: your critical chance rises by 15% for 10 s.', 'Un ojo verde de cazador se abre sobre tu cabeza: tu probabilidad de crítico sube un 15 % durante 10 s.') },
    run(c) {
      const p = c.p;
      play('sv4_045_open', .8);
      const eye = pv('eye', EYE, EYE_PAL, { px: .09, ink: '#0a1406' });
      c.kit.add(eye, 1.1, (e, k, dt, cam) => {
        const o = Math.min(1, e.t / .18); eye.position.set(p.pos.x, p.pos.y + 2.75 + e.t * .25, p.pos.z);
        if (cam) eye.quaternion.copy(cam.quaternion);
        eye.scale.set(1 + (1 - o) * .3, Math.max(.05, o * (e.t > .3 && e.t < .4 ? .2 : 1)), 1); // (it opens, blinks once)
        fade(eye, k > .7 ? (1 - k) / .3 : 1);
      });
      runStd(c, { buffAt: .2, buff(c) {
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 2.75, z: p.pos.z }, { color: '#8af06a', r: 1.3, life: .2 });
        c.kit.shock(p.pos, { color: '#5ad83a', r0: .4, r1: 2.2, life: .4 });
      } });
    },
    sfx: {
      sv4_045_open: { rv: .35, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.3, 495]], a: .05, d: .35, v: .07 }); A.nz(t + .18, { type: 'highpass', f: 5000, a: .002, d: .1, v: .1 }); } },
    },
  },

  // ---- Fox Mark (DEBUFF, 27): a fox-fire wisp runs weaving to the foe; a fox's mask burns over its head: it takes +25% damage
  // from everyone for 10 s
  'SKL-043': {
    e: { tgt: 'mark', range: 22, cap: 1, los: true, anim: 'throw', dur: .5, el: 'fire', tags: ['physical', 'single', 'mark'],
      hits: [{ at: .45, beu: .5 }], cc: [{ k: 'mark', dur: 10 }], cost: 18, cd: 3,
      desc: L('להבת שועל רצה בזיגזג אל הטרף ומסמנת אותו: הוא מקבל 25% יותר נזק מכל מקור למשך 10 שניות.', 'A fox-fire wisp runs weaving to the prey and marks it: it takes 25% more damage from every source for 10 s.', 'Un fuego fatuo de zorro corre zigzagueando hasta la presa y la marca: recibe un 25 % más de daño de toda fuente durante 10 s.') },
    run(c) {
      const p = c.p, g = c.g;
      const tg = foeAhead(c, 22); if (tg) c.tgt = tg;
      play('sv4_043_yip', .7);
      c.at(.16, null, () => {
        const a = at(p, p.facing, .7, 1.1), t = alive(c.tgt) ? c.tgt : null, b = t ? chest(t) : at(p, p.facing, 10, 1);
        const wisp = c.kit.core(a, { color: '#ff8a2a', r: .16, life: .3 });
        const perp = { x: Math.cos(p.facing), z: -Math.sin(p.facing) };
        c.kit.add(null, .29, (e) => { const q = Math.min(1, e.t / .29), w = Math.sin(q * PI * 3) * .9 * (1 - q); wisp.obj.position.set(a.x + (b.x - a.x) * q + perp.x * w, a.y + (b.y - a.y) * q + Math.sin(q * PI) * .5, a.z + (b.z - a.z) * q + perp.z * w); });
        c.kit.trail(() => (wisp.dead ? null : wisp.obj.position), { color: '#ffb04a', size: .1, life: .3, dur: .32, every: .012, rise: .6 });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) return;
          c.kit.flash(chest(f), { color: '#ff9a3a', r: 1.2, life: .2 });
          overFoe(c, f, pv('fox', FOX, FOX_PAL, { px: .07, ink: '#2a0c04' }), 10, { still: () => f.marked > now(g) });
          play('sv4_043_mark');
        },
      });
    },
    sfx: {
      sv4_043_yip: { rv: .2, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 900], [.06, 1400], [.12, 1000]], a: .005, d: .12, v: .04, filt: ['bandpass', 1200, 3] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 800], [.3, 2000]], a: .03, d: .25, v: .1 }); } },
      sv4_043_mark: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.3, 600]], a: .002, d: .3, v: .3 }); A.tone(t, { w: 'triangle', fc: [[0, 520], [.3, 700]], a: .01, d: .35, v: .06 }); } },
    },
  },

  // ---- Briar Tip (DEBUFF, 31): a briar-wrapped arrow; its thorns tear: the foe bleeds for 3 s
  'SKL-041': {
    e: { tgt: 'proj', range: 18, speed: 36, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'earth', tags: ['physical', 'arrow', 'projectile', 'single', 'bleed'],
      hits: [{ at: .28, beu: 1.0, travel: true }], dot: { kind: 'bleed', n: 3, every: 1, beu: .25, rule: 'refresh' }, cost: 20, cd: 4,
      desc: L('חץ עטוף קוצים: הקוצים קורעים והאויב מדמם במשך 3 שניות.', 'An arrow wrapped in briars: the thorns tear and the foe bleeds for 3 s.', 'Una flecha envuelta en zarzas: las espinas desgarran y el enemigo sangra durante 3 s.') },
    run(c) {
      play('sv4_040_draw', .7);
      const pal = { F: '#5a7a2a', S: '#3a5a1a', H: '#c82a2a', t: '#8ac04a' };
      runStd(c, {
        launch(c, from) {
          play('sv4_041_loose');
          const m = pv('a041', THORN_ARROW, pal, { z: true }); m.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(m, 1.2, (e) => { m.rotateZ(.25); });
          c.kit.trail(() => (ent.dead ? null : m.position), { color: '#8a1a1a', size: .05, life: .35, dur: 1, every: .03, rise: -1.2 });
          return ent;
        },
        contact(c, P, foe) {
          c.kit.flash(P, { color: '#ff6a5a', r: .8, life: .15 });
          if (!foe) return;
          c.kit.debris(P, { n: 6, colors: ['#c82a2a', '#7a1010', '#5a8a2a'], size: .06, speed: 2, up: 2.5, life: .6 });
          c.kit.groundMark(foe.pos, { kind: 'venom', r: .75, color: '#9a1a1a', life: 3, fade: .3 });
          play('sv4_041_tear');
        },
      });
    },
    sfx: {
      sv4_041_loose: { rv: .15, f(A, t) { TWANG(380)(A, t); A.crinkle(t, .2, .15, 2000, 1); } },
      sv4_041_tear: { rv: .2, f(A, t) { THUD(.45)(A, t); A.nz(t + .02, { type: 'bandpass', q: 1.5, fc: [[0, 1800], [.15, 600]], a: .004, d: .16, v: .3 }); } },
    },
  },

  // ---- Barbed Line (DEBUFF, 35): an iron arrow trailing a barbed cord; it bites and the cord coils round the foe: slowed 40% for 3 s
  'SKL-044': {
    e: { tgt: 'proj', range: 18, speed: 30, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'physical', tags: ['physical', 'arrow', 'projectile', 'single', 'slow'],
      hits: [{ at: .3, beu: 1.4, travel: true }], cc: [{ k: 'slow', amt: .4, dur: 3, elite: .6, boss: .5 }], cost: 22, cd: 5,
      desc: L('חץ ברזל שגורר חוט דוקרני: החוט מתלפף סביב האויב והוא מואט ב-40% למשך 3 שניות.', 'An iron arrow trailing a barbed cord: the cord coils round the foe and slows it by 40% for 3 s.', 'Una flecha de hierro que arrastra un cordel de púas: el cordel se enrolla en el enemigo y lo ralentiza un 40 % durante 3 s.') },
    run(c) {
      const g = c.g;
      play('sv4_040_draw', .9);
      const pal = { F: '#5a5a62', S: '#3a3a42', H: '#a8b0c0' };
      runStd(c, {
        launch(c, from) {
          play('sv4_044_loose');
          const m = pv('a044', ARROW, pal, { z: true, px: .065 }); m.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(m, 1.2);
          c.kit.trail(() => (ent.dead ? null : m.position), { color: '#4a4a52', size: .045, life: .55, dur: 1.2, every: .02, jitter: .1 });
          return ent;
        },
        contact(c, P, foe) {
          c.kit.flash(P, { color: '#d8e0f0', r: .7, life: .14 });
          if (!foe) return;
          play('sv4_044_coil');
          const until = now(g) + 3;
          c.kit.raw.groundMark(foe.pos, { kind: 'sigil', r: .85, color: '#8a90a0', life: 3, fade: .2, grow: .05, upd: (e) => { if (alive(foe) && now(g) < until) e.obj.position.set(foe.pos.x, gy(c, foe.pos.x, foe.pos.z, foe.pos.y) + .05, foe.pos.z); e.obj.rotation.z += .03; } });
          c.kit.shock(foe.pos, { color: '#a8b0c0', r0: 1.4, r1: .5, life: .3 });
        },
      });
    },
    sfx: {
      sv4_044_loose: { rv: .15, f(A, t) { TWANG(300, .35)(A, t); A.metal(t + .02, 1900, [1, 2.6], [.1, .05], [.2, .1], .05); } },
      sv4_044_coil: { rv: .2, f(A, t) { A.metal(t, 1300, [1, 2.2, 3.1], [.25, .15, .1], [.15, .1, .08], .12); A.crinkle(t, .35, .2, 3000, 2); } },
    },
  },

  // ---- Oak Trap (CONTROL, 39): she plants an acorn of the sacred oak ahead; the first foe that steps near it is gripped by roots
  // bursting from the earth (held 2.5 s, up to 4 foes). The trap lies 12 s.
  'SKL-046': {
    e: { tgt: 'point', range: 7, radius: 1.9, cap: 4, anim: 'slam', dur: .6, el: 'earth', tags: ['control', 'trap', 'root'], hits: [],
      cc: [{ k: 'root', dur: 2.5, elite: .5, boss: 0 }], cost: 24, cd: 14,
      desc: L('בלוט של אלון קדוש נטמן לפנייך. האויב הראשון שמתקרב אליו נלפת בשורשים שפורצים מהאדמה ונעצר ל-2.5 שניות (עד 4 אויבים). המלכודת נשארת 12 שניות.', 'An acorn of the sacred oak is planted ahead of you. The first foe that comes near it is gripped by roots bursting from the earth and held for 2.5 s (up to 4 foes). The trap lies for 12 s.', 'Plantas ante ti una bellota del roble sagrado. El primer enemigo que se acerca queda atrapado por raíces que brotan de la tierra durante 2,5 s (hasta 4 enemigos). La trampa dura 12 s.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius;
      play('sv4_046_plant', .8);
      const pt = c.aimPoint(c.e.range); pt.y = gy(c, pt.x, pt.z, p.pos.y);
      c.at(.3, null, () => {
        const ac = pv('acorn', ACORN, ACORN_PAL, { px: .07, ink: '#1a0e04' });
        const ent = fly(c, ac, at(p, p.facing, .5, 1.1), { x: pt.x, y: pt.y + .15, z: pt.z }, .22, { h: .8, stick: 11.8, launched: true });
        void ent;
        trap(c, pt, { life: 12, r: R, arm: .4, look(q, life) {
          const m = c.kit.groundMark(q, { kind: 'sigil', r: R, color: '#7a9a3a', life, grow: .05, fade: .05, opacity: .55 }); m.launched = true;
        }, fire(foes) {
          const fs = foes.slice(0, 4);
          for (const f of fs) {
            c.core.cc(c, f, c.e.cc[0], pt);
            for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4, r = pv('root', ROOT, ROOT_PAL, { px: .1 }), X = f.pos.x + Math.sin(a) * .55, Z = f.pos.z + Math.cos(a) * .55, Y = gy(c, X, Z, f.pos.y);
              r.rotation.set(Math.cos(a) * -.35, 0, Math.sin(a) * .35);
              c.kit.raw.add(r, 2.5, (e, k) => { r.position.set(X, Y - .6 + Math.min(1, e.t / .12) * .65, Z); fade(r, k > .85 ? (1 - k) / .15 : 1); }); }
            c.kit.raw.debris(f.pos, { n: 5, colors: ['#6a4a24', '#3a2a14', '#7a9a3a'], size: .1, speed: 2, up: 4, life: .7 });
          }
          c.kit.raw.groundMark(pt, { kind: 'crack', r: R + .4, color: '#6a4a24', life: 2.5 });
          c.kit.raw.shock(pt, { color: '#9aba5a', r0: .3, r1: R + .6, life: .35 });
          play('sv4_046_grip'); g.shake?.(.12);
        } });
      });
    },
    sfx: {
      sv4_046_plant: { rv: .1, f(A, t) { A.nz(t + .3, { buf: 'brown', type: 'lowpass', f: 500, d: .12, v: .5 }); A.crinkle(t + .3, .15, .2, 900, 1.5); } },
      sv4_046_grip: { rv: .3, f(A, t) { A.crk(t, .4, [80, 20], .4, 700, 'bandpass'); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 120]], a: .01, d: .4, v: .8 }); A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.35, 60]], a: .02, d: .35, v: .06, filt: ['lowpass', 400] }); } },
    },
  },

  // ================================================================ job 2 · Moon Sniper
  // ---- Windstep (MOBILITY, 40, pure: no shot): she glides 6 m on the wind, light off the ground, feathers in her wake
  'SKL-048': {
    e: { tgt: 'dash', move: 6, width: 1.2, anim: 'dash', dur: .45, el: 'wind', tags: ['movement', 'mobility'], iframes: .25, hits: [], cost: 18, cd: 4,
      desc: L('גלישה קלה של 6 מטרים על הרוח, בלי ירי. לרגע קצר אי אפשר לפגוע בך.', 'A light 6 m glide on the wind, without a shot. For a short moment you cannot be hit.', 'Un ligero planeo de 6 m sobre el viento, sin disparar. Por un instante no te pueden golpear.') },
    run(c) {
      const p = c.p; c.liftOwner = true;
      play('sv4_048_gust', .8);
      let d0 = null;
      runStd(c, {
        dashStart(c) {
          d0 = { x: p.pos.x, z: p.pos.z };
          c.kit.afterimage(p.rig, { color: '#c8f8e8', op: .45, life: .35 });
          c.kit.shock(p.pos, { color: '#d8fff0', r0: .3, r1: 1.6, life: .3 });
          c.kit.trail(() => p.pos, { color: '#d8fff0', size: .09, life: .4, dur: .3, every: .02, rise: .4, jitter: .3 });
        },
        dashStep(c, pos) { if (d0) p.lift = Math.sin(Math.min(1, Math.hypot(pos.x - d0.x, pos.z - d0.z) / 6) * PI) * .45; },
        dashEnd(c, pos) {
          p.lift = 0;
          c.kit.debris(pos, { n: 5, colors: ['#ffffff', '#c8f8e8', '#a8c8a0'], size: .08, speed: 1.6, up: 2.5, life: .9, gravity: 3 });
          c.kit.shock(pos, { color: '#c8f8e8', r0: .2, r1: 1.2, life: .25 });
          play('sv4_048_land', .6);
        },
      });
    },
    sfx: {
      sv4_048_gust: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: .8, fc: [[0, 600], [.2, 2400], [.4, 1200]], a: .03, d: .35, v: .35 }); } },
      sv4_048_land: { rv: .1, f(A, t) { A.nz(t, { type: 'highpass', f: 2500, a: .005, d: .12, v: .1 }); } },
    },
  },

  // ---- Ricochet Shaft (STRIKE, 44): a copper shaft strikes the foe she aims at and glances off, pinging, to ONE more within 6 m
  'SKL-052': {
    e: { tgt: 'mark', range: 18, radius: 6, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'fire', tags: ['physical', 'arrow', 'multi', 'ricochet'],
      hits: [{ at: .3, beu: 1.7 }, { at: .44, beu: 1.1, cond: 'others', cap: 1 }], cost: 26, cd: 5,
      desc: L('חץ נחושת פוגע באויב שבחרת וניתז ממנו, בצלצול, לעוד אויב אחד במרחק עד 6 מטרים.', 'A copper shaft strikes the foe you aim at and glances off it, ringing, to one more foe within 6 m.', 'Un astil de cobre golpea al enemigo al que apuntas y rebota, tintineando, hacia un enemigo más a 6 m.') },
    run(c) {
      const p = c.p, pal = { F: '#ff9a3a', S: '#c86a2a', H: '#ffd0a0' };
      play('sv4_040_draw', 1);
      c.at(.2, null, () => { const t = alive(c.markTgt) ? c.markTgt : null, b = t ? chest(t) : at(p, p.facing, 12, 1.1); play('sv4_052_loose'); fly(c, pv('a052', ARROW, pal, { z: true }), bow(p), b, .1, {}); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const second = h.cond === 'others';
          for (const f of foes) {
            const b = chest(f);
            if (second && c.primary) { const a = chest(c.primary), m = pv('a052', ARROW, pal, { z: true }); fly(c, m, a, b, .12, { h: 1.1 }); c.kit.trail(() => (m.parent ? m.position : null), { color: '#ffb060', size: .06, life: .3, dur: .14, every: .008 }); }
            c.kit.flash(b, { color: second ? '#ffd0a0' : '#ff9a3a', r: second ? .9 : 1.1, life: .16 });
            c.kit.debris(b, { n: 3, colors: ['#ffb060', '#fff0d0'], size: .05, speed: 3, up: 2, life: .35 });
          }
          if (foes.length) play(second ? 'sv4_052_ping' : 'sv4_040_hit', .9);
          else if (!second) { const b = at(p, p.facing, 12, .2); c.kit.flash(b, { color: '#ff9a3a', r: .6, life: .14 }); }
        },
      });
    },
    sfx: {
      sv4_052_loose: { rv: .15, f: TWANG(460, .32) },
      sv4_052_ping: { rv: .35, f(A, t) { A.metal(t, 2100, [1, 2.76, 5.4], [.4, .2, .1], [.4, .25, .12], .1); } },
    },
  },

  // ---- Crescent Shot (STRIKE, 49): a spinning silver crescent instead of an arrow; on the first foe it splits in two and the
  // halves curve out into up to two more foes within 3.5 m
  'SKL-054': {
    e: { tgt: 'proj', range: 18, speed: 26, cap: 1, radius: 3.5, los: true, anim: 'throw', dur: .55, el: 'ice', tags: ['physical', 'projectile', 'split'],
      hits: [{ at: .3, beu: 1.8, travel: true }, { at: .3, beu: .9, travel: true, cond: 'others', cap: 2 }], cost: 28, cd: 5,
      desc: L('סהר כסוף מסתובב נורה במקום חץ. באויב הראשון הוא מתפצל לשניים, והחצאים מתעקלים לעוד עד שני אויבים במרחק 3.5 מטרים.', 'A spinning silver crescent flies instead of an arrow. On the first foe it splits in two and the halves curve into up to two more foes within 3.5 m.', 'Una media luna plateada y giratoria vuela en lugar de una flecha. En el primer enemigo se parte en dos y las mitades se curvan hacia hasta dos enemigos más a 3,5 m.') },
    run(c) {
      play('sv4_054_hum', .8);
      runStd(c, {
        launch(c, from) {
          const m = pv('crescent', CRESCENT, CRESCENT_PAL, { px: .08, flat: true, ink: '#2a4a6a' }); m.position.set(from.x, from.y, from.z);
          const inner = m.userData.inner, ent = c.kit.add(m, 1.4, (e) => { inner.rotation.z = e.t * 18; });
          c.kit.trail(() => (ent.dead ? null : m.position), { color: '#bfe8ff', size: .08, life: .25, dur: 1.4, every: .015 });
          return ent;
        },
        contact(c, P, foe) {
          c.kit.flash(P, { color: '#e0f4ff', r: 1, life: .16 });
          if (!foe) return;
          play('sv4_054_split');
          const f = c.p.facing;
          for (const s of [-1, 1]) {
            const m = pv('crescent_s', CRESCENT, CRESCENT_PAL, { px: .05, flat: true }), b = { x: P.x + Math.sin(f + s * 1.1) * 3.2, y: P.y, z: P.z + Math.cos(f + s * 1.1) * 3.2 };
            fly(c, m, P, b, .22, { h: .3, step: (pos, q) => { m.rotation.set(0, 0, 0); m.userData.inner.rotation.z = q * 20 * s; } });
          }
          c.kit.shock(foe.pos, { color: '#bfe8ff', r0: .3, r1: 1.4, life: .28 });
        },
      });
    },
    sfx: {
      sv4_054_hum: { rv: .25, f(A, t) { A.tone(t + .25, { w: 'sine', fc: [[0, 880], [.4, 700]], a: .02, d: .4, v: .05, am: [24, .6] }); A.nz(t + .25, { type: 'bandpass', q: 6, f: 3200, a: .02, d: .35, v: .08 }); } },
      sv4_054_split: { rv: .35, f(A, t) { A.metal(t, 1600, [1, 1.5, 2.9], [.3, .25, .1], [.35, .3, .15], .1); A.nz(t, { type: 'highpass', f: 3000, d: .08, v: .2 }); } },
    },
  },

  // ---- Hawk Focus (BUFF, 54): a hawk wheels over her, then folds into her eyes; a sight line flies out ahead: +4 m reach for
  // her bow and +10% critical chance for 12 s
  'SKL-050': {
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'wind', tags: ['buff', 'range', 'crit'], buff: { crit: .1, dur: 12, group: 'arc_hawk', rank: 1 }, cost: 30, cd: 24,
      desc: L('נץ חג מעלייך ונכנס אל העיניים: הקשת יורה 4 מטרים רחוק יותר, וסיכוי הפגיעה הקריטית עולה ב-10%, למשך 12 שניות.', 'A hawk wheels over you and folds into your eyes: your bow reaches 4 m further and your critical chance rises by 10%, for 12 s.', 'Un halcón gira sobre ti y se funde en tus ojos: tu arco alcanza 4 m más y tu probabilidad de crítico sube un 10 %, durante 12 s.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_047_cry', .9);
      const hk = pv('hawk', HAWK, HAWK_PAL, { px: .09, flat: true, ink: '#2a1a0a' });
      c.kit.add(hk, .55, (e, k) => {
        const a = e.t * 9, r = 1.6 * (1 - k * .8), y = p.pos.y + 3.1 - k * k * 1.4;
        hk.position.set(p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r); hk.rotation.set(0, a + PI, Math.sin(a) * .3);
        fade(hk, k > .8 ? (1 - k) / .2 : 1);
      });
      runStd(c, { buffAt: .5, buff(c) {
        install(g); ST.reachAdd = 4; ST.reachUntil = now(g) + 12;
        const eye = at(p, p.facing, .2, 1.7);
        c.kit.flash(eye, { color: '#ffe8a0', r: 1, life: .2 });
        let d = 0; const f = p.facing;
        const tip = { x: eye.x, y: eye.y - .4, z: eye.z };
        c.kit.add(null, .3, (e, k) => { d = k * 21; tip.x = p.pos.x + Math.sin(f) * d; tip.z = p.pos.z + Math.cos(f) * d; });
        c.kit.trail(() => tip, { color: '#fff0c0', size: .06, life: .35, dur: .3, every: .008 });
        play('sv4_050_focus', .8);
      } });
    },
    sfx: {
      sv4_050_focus: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 440], [.3, 880]], a: .02, d: .3, v: .06 }); A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 1500], [.3, 5000]], a: .02, d: .25, v: .08 }); } },
    },
  },

  // ---- Lunar Pin (CONTROL, 59): a moonlit arrow strikes; a great spectral arrow drops from the sky and nails the foe to the
  // ground: held 1.6 s (a boss is slowed instead)
  'SKL-049': {
    e: { tgt: 'proj', range: 20, speed: 38, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'ice', tags: ['physical', 'arrow', 'projectile', 'single', 'root'],
      hits: [{ at: .3, beu: 2.2, travel: true }], cc: [{ k: 'root', dur: 1.6, elite: .5, boss: 0 }], cost: 30, cd: 6,
      desc: L('חץ אור ירח פוגע, ומיד חץ רפאים ענק נופל מהשמיים ונועץ את האויב בקרקע ל-1.6 שניות. בוס רק מואט.', 'A moonlit arrow strikes, and at once a giant spectral arrow falls from the sky and nails the foe to the ground for 1.6 s. A boss is only slowed.', 'Una flecha de luz de luna impacta y al instante una flecha espectral gigante cae del cielo y clava al enemigo al suelo durante 1,6 s. A un jefe solo lo ralentiza.') },
    run(c) {
      play('sv4_040_draw', .8);
      const pal = { F: '#bfe0ff', S: '#e8f0ff', H: '#ffffff' };
      runStd(c, {
        launch(c, from) {
          play('sv4_049_loose');
          const m = pv('a049', ARROW, pal, { z: true }); m.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(m, 1.2);
          c.kit.trail(() => (ent.dead ? null : m.position), { color: '#bfe0ff', size: .06, life: .3, dur: 1.2, every: .012 });
          return ent;
        },
        contact(c, P, foe) {
          c.kit.flash(P, { color: '#d8ecff', r: .8, life: .14 });
          if (!foe) return;
          const X = foe.pos.x, Z = foe.pos.z, Y = gy(c, X, Z, foe.pos.y);
          const big = pv('pin', ARROW, { F: '#8ab8ff', S: '#c8e0ff', H: '#ffffff' }, { px: .2, z: true, opacity: .8, ink: '#2a4a8a' });
          fly(c, big, { x: X - .3, y: Y + 6, z: Z }, { x: X, y: Y + .9, z: Z }, .14, { stick: 1.5, raw: true, onLand() {
            c.kit.raw.groundMark({ x: X, y: Y, z: Z }, { kind: 'sigil', r: 1.1, color: '#9ac8ff', life: 1.6, fade: .3 });
            c.kit.raw.shock({ x: X, y: Y, z: Z }, { color: '#d8ecff', r0: .3, r1: 1.8, life: .3 });
            play('sv4_049_pin'); c.g.shake?.(.1);
          } });
        },
      });
    },
    sfx: {
      sv4_049_loose: { rv: .25, f(A, t) { TWANG(500, .3)(A, t); A.tone(t, { w: 'sine', f: 1320, a: .01, d: .3, v: .03 }); } },
      sv4_049_pin: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 180], [.15, 70]], a: .002, d: .2, v: .5 }); A.metal(t, 990, [1, 2.01, 3], [.3, .2, .1], [.6, .4, .2], .1); } },
    },
  },

  // ---- Falling Arrows (AOE, 65): she looses one arrow straight up; over the circle she picked arrows fall point down in four
  // waves, sticking in the earth (a blow on every foe inside per wave, up to 8)
  'SKL-051': {
    e: { tgt: 'point', range: 14, radius: 3.5, cap: 8, los: true, tele: true, anim: 'thunder', dur: .9, el: 'physical', tags: ['physical', 'arrow', 'aoe'],
      hits: [{ at: .75, beu: .7, n: 4, every: .2 }], cost: 38, cd: 6,
      desc: L('חץ אחד נורה ישר למעלה, ומעל המעגל שבחרת חצים נופלים בארבעה גלים. כל גל פוגע בכל אויב בתוך המעגל (עד 8).', 'One arrow is loosed straight up, and over the circle you choose arrows fall in four waves. Each wave strikes every foe inside (up to 8).', 'Disparas una flecha hacia arriba y sobre el círculo que eliges caen flechas en cuatro oleadas. Cada oleada golpea a cada enemigo dentro (hasta 8).') },
    run(c) {
      const p = c.p, pal = { F: '#e8dcc0', S: '#a88858', H: '#d8e0e8' };
      play('sv4_040_draw', .9);
      c.at(.25, null, () => { play('sv4_051_up'); const a = at(p, p.facing, .3, 1.6); fly(c, pv('a051', ARROW, pal, { z: true }), a, { x: a.x, y: a.y + 9, z: a.z }, .3, {}); c.kit.flash(a, { color: '#fff0d0', r: .6, life: .12 }); });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.5, life, color: '#e8d0a0' }); },
        impact(c, h, ctr, foes, i) {
          const R = 3.3;
          for (let j = 0; j < 5; j++) {
            const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R, X = ctr.x + Math.sin(a) * r, Z = ctr.z + Math.cos(a) * r, Y = gy(c, X, Z, ctr.y);
            fly(c, pv('a051', ARROW, pal, { z: true }), { x: X + .4, y: Y + 7, z: Z + .2 }, { x: X, y: Y + .3, z: Z }, .12, { stick: .5 + i * .1 });
          }
          c.kit.debris(ctr, { n: 4, colors: ['#a88858', '#6a5a40'], size: .09, speed: 2.5, up: 2.5, life: .5, r0: 1.5 });
          for (const f of foes) c.kit.flash(chest(f), { color: '#fff0d0', r: .7, life: .12 });
          play('sv4_051_rain', .6 + i * .1);
        },
      });
    },
    sfx: {
      sv4_051_up: { rv: .2, f(A, t) { TWANG(360, .3)(A, t); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1200], [.4, 3500]], a: .01, d: .4, v: .08 }); } },
      sv4_051_rain: { rv: .25, f(A, t) { for (let i = 0; i < 4; i++) A.nz(t + i * .03, { buf: 'brown', type: 'lowpass', f: 1000, d: .05, v: .3 }); A.nz(t, { type: 'highpass', f: 4000, a: .002, d: .1, v: .08 }); } },
    },
  },

  // ---- Rain Needle (AOE, 72; the review: not a second rain): a LEVEL storm of thin silver needles out of the bow, piercing
  // everything along a 14 m line, six bursts
  'SKL-053': {
    e: { tgt: 'line', range: 14, width: 2, cap: 8, los: true, anim: 'bowshot', dur: .8, el: 'water', tags: ['physical', 'arrow', 'aoe', 'line', 'pierce'],
      hits: [{ at: .3, beu: .42, n: 6, every: .07 }], cost: 40, cd: 6,
      desc: L('סערה שטוחה של מחטי כסף דקות יוצאת מהקשת וחודרת כל אויב לאורך קו של 14 מטרים, בשש פרצים.', 'A level storm of thin silver needles leaves your bow and pierces every foe along a 14 m line, in six bursts.', 'Una tormenta rasante de finas agujas de plata sale de tu arco y atraviesa a cada enemigo a lo largo de una línea de 14 m, en seis ráfagas.') },
    run(c) {
      const p = c.p, pal = { S: '#c8d8e8', W: '#ffffff' };
      play('sv4_040_draw', 1.1);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const o = c.origin, f = o.f, a = { x: o.x + Math.sin(f) * .6, y: p.pos.y + 1.25, z: o.z + Math.cos(f) * .6 };
          for (let j = 0; j < 3; j++) {
            const sd = (Math.random() - .5) * 1.6, up = (Math.random() - .5) * .5, b = { x: o.x + Math.sin(f) * 14 + Math.cos(f) * sd, y: a.y + up, z: o.z + Math.cos(f) * 14 - Math.sin(f) * sd };
            fly(c, pv('needle', NEEDLE, pal, { z: true, px: .05 }), { x: a.x + Math.cos(f) * sd * .1, y: a.y + up * .2, z: a.z - Math.sin(f) * sd * .1 }, b, .2, {});
          }
          if (!i) c.kit.flash(a, { color: '#bfefff', r: .9, life: .2 });
          for (const e of foes) c.kit.flash(chest(e), { color: '#9ae8ff', r: .5, life: .1 });
          if (i === 5) c.kit.debris({ x: o.x + Math.sin(f) * 13, y: a.y - .6, z: o.z + Math.cos(f) * 13 }, { n: 6, colors: ['#9ae8ff', '#ffffff'], size: .06, speed: 3, up: 2, life: .5 });
          play('sv4_053_hiss', .5 + (i % 2) * .2);
        },
      });
    },
    sfx: {
      sv4_053_hiss: { rv: .15, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 6000], [.07, 3500]], a: .001, d: .07, v: .18 }); A.tone(t, { w: 'triangle', f: 2400 + Math.random() * 600, a: .001, d: .05, v: .02 }); } },
    },
  },

  // ---- Moonfall Barrage (ULTIMATE II, 79): the moon rises over the foe she chose, swells, then empties a quiver of moonlight on
  // the ring round it (five waves) and falls apart in a last silver blow that slows what is left
  'SKL-055': {
    e: { tgt: 'point', range: 18, radius: 4.5, cap: 10, los: true, tele: true, anim: 'ult', dur: 2.3, el: 'ice', tags: ['physical', 'arrow', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: 1.0, beu: .32, n: 5, every: .16 }, { at: 1.9, beu: 1.4, heavy: true }], cc: [{ k: 'slow', amt: .35, dur: 3, elite: .6, boss: .4 }], cost: 250, cd: 90,
      desc: L('הירח עולה מעל האויב שבחרת, מתנפח ומרוקן אשפת אור ירח על המעגל סביבו בחמישה גלים, ואז מתנפץ במכה כסופה אחרונה שמאטה את מי שנשאר.', 'The moon rises over the foe you chose, swells and empties a quiver of moonlight on the ring round it in five waves, then breaks in a last silver blow that slows whoever is left.', 'La luna se alza sobre el enemigo elegido, crece y vacía un carcaj de luz lunar sobre el círculo a su alrededor en cinco oleadas, y luego estalla en un último golpe plateado que ralentiza a los que quedan.') },
    run(c) {
      const g = c.g, pal = { F: '#bfe0ff', S: '#e8f0ff', H: '#ffffff' };
      let ctr0 = null, moon = null;
      play('sv4_055_rise', 1);
      runStd(c, {
        telegraph(c, pt, life) {
          ctr0 = pt; const Y = gy(c, pt.x, pt.z, pt.y);
          c.kit.telegraph(pt, { r: 4.5, life, color: '#9ac8ff' });
          moon = pv('moon', MOON, MOON_PAL, { px: .3, ink: '#3a4a7a', opacity: .92 });
          c.kit.add(moon, 2.25, (e, k, dt, cam) => {
            const t = e.t, rise = Math.min(1, t / .8), s = .5 + rise * .5 + (t > 1.7 && t < 1.9 ? (t - 1.7) * 2.5 : 0);
            moon.position.set(pt.x, Y + 2 + rise * 5.5, pt.z); moon.scale.setScalar(s);
            if (cam) moon.quaternion.copy(cam.quaternion);
            fade(moon, t < 1.9 ? Math.min(1, t / .3) : Math.max(0, 1 - (t - 1.9) / .2));
          });
          c.kit.runes(pt, { n: 8, r: 4.3, color: '#bfe0ff', life: 1, rise: .4, spin: .5 });
        },
        impact(c, h, ctr, foes, i) {
          const Y = gy(c, ctr.x, ctr.z, ctr.y), top = { x: ctr.x, y: Y + 7.5, z: ctr.z };
          if (!h.heavy) {
            for (let j = 0; j < 5; j++) { const a = (j / 5 + i * .13) * TAU, r = 1 + (j % 3) * 1.3, X = ctr.x + Math.sin(a) * r, Z = ctr.z + Math.cos(a) * r; fly(c, pv('a055', ARROW, pal, { z: true }), top, { x: X, y: gy(c, X, Z, Y) + .25, z: Z }, .14, { stick: .35 }); }
            for (const f of foes) c.kit.flash(chest(f), { color: '#d8ecff', r: .7, life: .12 });
            play('sv4_051_rain', .7); return;
          }
          c.kit.wall(ctr, { color: '#bfe0ff', r0: .8, r1: 5.5, h: 1.2, layers: 2, life: .5 });
          c.kit.groundMark(ctr, { kind: 'sigil', r: 4.5, color: '#9ac8ff', life: 1.8 });
          c.kit.flash({ x: ctr.x, y: Y + 1.5, z: ctr.z }, { color: '#f0f8ff', r: 4.5, life: .3 });
          g.flash?.(.1, '#d8ecff'); g.shake?.(.45); g.hitstop?.(.07); play('sv4_055_break');
          void ctr0;
        },
      });
    },
    sfx: {
      sv4_055_rise: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 220], [1, 330]], a: .3, d: .7, v: .08 }); A.tone(t + .1, { w: 'sine', fc: [[0, 330], [1, 495]], a: .3, d: .7, v: .05 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2000], [1, 6000]], a: .4, d: .6, v: .05 }); } },
      sv4_055_break: { rv: .6, f(A, t) { A.metal(t, 880, [1, 1.5, 2.01, 3.03], [.5, .35, .25, .15], [1, .8, .6, .4], .14); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1500], [.5, 5000]], a: .003, d: .45, v: .4 }); A.tone(t, { fc: [[0, 120], [.3, 50]], d: .3, v: .5 }); } },
    },
  },

  // ================================================================ job 3 · Forest Stalker
  // ---- Sunbeam Bolt (STRIKE, 80): she draws sunlight into the arrow; it leaves as a beam of light that pierces every foe on an
  // 18 m line (up to 5)
  'SKL-059': {
    e: { tgt: 'line', range: 18, width: 1.3, cap: 5, los: true, anim: 'bowshot', dur: .6, el: 'light', tags: ['physical', 'arrow', 'line', 'pierce'],
      hits: [{ at: .4, beu: 2.2 }], cost: 22, cd: 4,
      desc: L('אור שמש נאסף בחץ, והוא יוצא כקרן אור שחודרת כל אויב בקו של 18 מטרים (עד 5).', 'Sunlight gathers in the arrow and it leaves as a beam that pierces every foe on an 18 m line (up to 5).', 'La luz del sol se reúne en la flecha y sale como un rayo que atraviesa a cada enemigo en una línea de 18 m (hasta 5).') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_059_charge', .8);
      c.at(.06, null, () => c.kit.core(bow(p), { color: '#ffe060', r: .2, life: .34, upd: (e) => { const b = bow(p); e.obj.position.set(b.x, b.y, b.z); e.obj.scale.setScalar(.5 + e.t * 2); } }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const o = c.origin, f = o.f, a = { x: o.x + Math.sin(f) * .7, y: p.pos.y + 1.25, z: o.z + Math.cos(f) * .7 };
          const beam = pv('beam', BEAM, { Y: '#fff2a0' }, { z: true, px: .12, depth: 1, opacity: .9 });
          beam.position.set(a.x + Math.sin(f) * 9, a.y, a.z + Math.cos(f) * 9); beam.rotation.y = f;
          c.kit.add(beam, .35, (e, k) => { beam.scale.set(1 - k * .7, 1 - k * .7, 18 / 1.92); fade(beam, 1 - k); });
          c.kit.flash(a, { color: '#ffe060', r: 1.6, life: .2 });
          c.kit.flash({ x: o.x + Math.sin(f) * 18, y: a.y, z: o.z + Math.cos(f) * 18 }, { color: '#ffe060', r: 1.2, life: .22 });
          for (const e of foes) c.kit.flash(chest(e), { color: '#fff6c0', r: 1, life: .18 });
          play('sv4_059_beam'); if (foes.length) g.hitstop?.(.03);
        },
      });
    },
    sfx: {
      sv4_059_charge: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 440], [.38, 1320]], a: .05, d: .35, v: .05 }); A.nz(t, { type: 'bandpass', q: 5, fc: [[0, 1000], [.38, 5000]], a: .1, d: .3, v: .06 }); } },
      sv4_059_beam: { rv: .45, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 1760], [.3, 880]], a: .002, d: .3, v: .04, filt: ['lowpass', 4000] }); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 2000], [.3, 6000]], a: .002, d: .3, v: .3 }); } },
    },
  },

  // ---- Thorn Constellation (STRIKE, 88): five arrows planted round the foe in a star; lines of green light join them; the star
  // bursts (one blow on every foe inside, up to 8)
  'SKL-057': {
    e: { tgt: 'point', range: 12, radius: 3, cap: 8, los: true, anim: 'bowshot', dur: 1.05, el: 'poison', tags: ['physical', 'arrow', 'aoe', 'delayed'],
      hits: [{ at: 1.0, beu: 2.4, heavy: true }], cost: 30, cd: 5,
      desc: L('חמישה חצים ננעצים סביב האויב בצורת כוכב, קווי אור ירוק מחברים ביניהם, והכוכב מתפוצץ ופוגע בכל אויב בתוכו (עד 8).', 'Five arrows are planted round the foe in a star, lines of green light join them, and the star bursts, striking every foe inside (up to 8).', 'Cinco flechas se clavan alrededor del enemigo en forma de estrella, líneas de luz verde las unen y la estrella estalla golpeando a cada enemigo dentro (hasta 8).') },
    run(c) {
      const p = c.p, g = c.g, pal = { F: '#3a8a2a', S: '#5a4a24', H: '#c8ff8a' };
      play('sv4_040_draw', 1.2);
      const ptsFor = (ctr) => { const out = []; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + c.origin.f, X = ctr.x + Math.sin(a) * 2.3, Z = ctr.z + Math.cos(a) * 2.3; out.push({ x: X, y: gy(c, X, Z, ctr.y), z: Z }); } return out; };
      let P5 = null;
      runStd(c, {
        windup(c) {
          for (let i = 0; i < 5; i++) c.at(.16 + i * .07, null, () => {
            P5 = P5 || ptsFor(c.point); const q = P5[i];
            if (!i) play('sv4_057_volley');
            fly(c, pv('a057', ARROW, pal, { z: true }), bow(p), { x: q.x, y: q.y + .35, z: q.z }, .2, { h: 1.6, stick: .95 - i * .07, onLand: (pos) => c.kit.flash(pos, { color: '#8aff6a', r: .5, life: .12 }) });
          });
          c.at(.62, null, () => { // the constellation: a spark walks the star's lines (0 2 4 1 3 0)
            const ord = [0, 2, 4, 1, 3, 0], q = { x: 0, y: 0, z: 0 };
            c.kit.add(null, .34, (e, k) => { const s = Math.min(4.999, k * 5), j = Math.floor(s), u = s - j, A = P5[ord[j]], B = P5[ord[j + 1]]; q.x = A.x + (B.x - A.x) * u; q.y = A.y + .45 + (B.y - A.y) * u; q.z = A.z + (B.z - A.z) * u; });
            c.kit.trail(() => q, { color: '#a8ff7a', size: .1, life: .5, dur: .36, every: .006 });
            play('sv4_057_link', .7);
          });
        },
        impact(c, h, ctr, foes) {
          c.kit.wall(ctr, { color: '#8aff6a', r0: .5, r1: 3.4, h: .8, layers: 2, life: .4 });
          for (const q of P5 || []) c.kit.flash({ x: q.x, y: q.y + .5, z: q.z }, { color: '#c8ff8a', r: 1, life: .2 });
          c.kit.debris(ctr, { n: 7, colors: ['#3a8a2a', '#8aff6a', '#5a4a24'], size: .09, speed: 4, up: 4, life: .7 });
          for (const f of foes) c.kit.flash(chest(f), { color: '#e8ffc0', r: .9, life: .16 });
          play('sv4_057_burst'); g.shake?.(.2); g.hitstop?.(.04);
        },
      });
    },
    sfx: {
      sv4_057_volley: { rv: .2, f(A, t) { for (let i = 0; i < 5; i++) TWANG(380 + i * 30, .18)(A, t + i * .07); } },
      sv4_057_link: { rv: .5, f(A, t) { for (const [i, f] of [784, 988, 1175, 1568, 1319].entries()) A.tone(t + i * .065, { w: 'sine', f, a: .003, d: .25, v: .035 }); } },
      sv4_057_burst: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1400, d: .25, v: .8 }); A.crk(t, .25, [200, 40], .3, 2500); A.tone(t, { fc: [[0, 160], [.2, 60]], d: .22, v: .4 }); } },
    },
  },

  // ---- Eagle Oath (BUFF, 97): golden eagle wings open at her back: for 12 s her blows on a MARKED foe (Fox Mark, Warden's Seal,
  // anyone's mark) weigh 30% more
  'SKL-058': {
    e: { tgt: 'self', anim: 'summon', dur: .7, el: 'light', tags: ['buff', 'mark'], buff: { dur: 12, group: 'arc_eagle', rank: 1 }, cost: 34, cd: 26,
      desc: L('כנפי נשר מוזהבות נפתחות מאחורייך: במשך 12 שניות המכות שלך באויב מסומן חזקות ב-30%.', 'Golden eagle wings open at your back: for 12 s your blows on a marked foe are 30% stronger.', 'Unas alas doradas de águila se abren a tu espalda: durante 12 s tus golpes a un enemigo marcado son un 30 % más fuertes.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_058_wings', .9);
      const w = pv('wings', WINGS, WINGS_PAL, { px: .13, ink: '#5a3a08', opacity: .95 });
      c.kit.add(w, 1.1, (e, k) => {
        const o = Math.min(1, e.t / .3), f = p.facing;
        w.position.set(p.pos.x - Math.sin(f) * .35, p.pos.y + 1.45 + e.t * .5, p.pos.z - Math.cos(f) * .35); w.rotation.set(0, f, 0);
        w.scale.set(.15 + o * .85, .6 + o * .4 + Math.sin(e.t * 12) * .05 * o, 1);
        fade(w, k > .65 ? (1 - k) / .35 : 1);
      });
      runStd(c, { buffAt: .3, buff(c) {
        install(g); ST.oathAdd = .3; ST.oathUntil = now(g) + 12;
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 1.6, color: '#ffcf4a', life: 1.4, grow: .3 });
        c.kit.debris({ x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }, { n: 7, colors: ['#ffcf4a', '#fff2b0'], size: .08, speed: 2.4, up: 3, life: 1, gravity: 4 });
        for (const f of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 20, cap: 6 })) if (f.marked > now(g)) c.kit.flash(chest(f), { color: '#ffcf4a', r: .9, life: .3 });
        play('sv4_047_cry', .9);
      } });
    },
    sfx: {
      sv4_058_wings: { rv: .3, f(A, t) { for (let i = 0; i < 2; i++) A.nz(t + i * .18, { buf: 'pink', type: 'lowpass', fc: [[0, 400], [.12, 1400], [.2, 500]], a: .03, d: .18, v: .45 }); A.tone(t + .3, { w: 'triangle', fc: [[0, 392], [.4, 523]], a: .02, d: .5, v: .06 }); } },
    },
  },

  // ---- Quiver Storm (STRIKE, 107): she empties her quiver at one foe: seven bronze arrows a beat apart, feathers bursting off
  // the string, the last one heavier
  'SKL-061': {
    e: { tgt: 'proj', range: 18, speed: 46, cap: 1, los: true, anim: 'flurry', dur: 1.0, el: 'physical', tags: ['physical', 'arrow', 'projectile', 'single', 'rapid'],
      hits: [{ at: .2, beu: .42, n: 7, every: .085, travel: true }], cost: 30, cd: 4,
      desc: L('ריקון האשפה על אויב אחד: שבעה חצי ארד בזה אחר זה, נוצות מתפזרות מהמיתר.', 'You empty your quiver at one foe: seven bronze arrows one after another, feathers bursting off the string.', 'Vacías el carcaj sobre un enemigo: siete flechas de bronce una tras otra, con plumas saltando de la cuerda.') },
    run(c) {
      const pal = { F: '#e8d0a0', S: '#a86a2a', H: '#ffb84a' };
      play('sv4_040_draw', 1.3);
      runStd(c, {
        launch(c, from, dir, i) {
          play('sv4_061_shot', .7 + (i === 6 ? .3 : 0));
          const m = pv('a061', ARROW, pal, { z: true, px: i === 6 ? .08 : .06 }); m.position.set(from.x, from.y + (i % 2 ? .1 : -.06), from.z);
          const ent = c.kit.add(m, 1);
          if (i % 2 === 0) c.kit.debris(from, { n: 2, colors: ['#e8d0a0', '#fff2d8'], size: .05, speed: 1.5, up: 1.5, life: .5, gravity: 3 });
          if (i === 6) c.kit.trail(() => (ent.dead ? null : m.position), { color: '#ffb84a', size: .07, life: .25, dur: 1, every: .012 });
          return ent;
        },
        contact(c, P, foe, wall, i) {
          c.kit.flash(P, { color: i === 6 ? '#ffd890' : '#ffe0b0', r: i === 6 ? 1.1 : .55, life: .12 });
          if (foe && i === 6) { c.kit.debris(P, { n: 4, colors: ['#a86a2a', '#ffb84a'], size: .06, speed: 2.5, up: 2, life: .4 }); c.g.hitstop?.(.03); play('sv4_040_hit', 1); }
        },
      });
    },
    sfx: {
      sv4_061_shot: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2600], [.06, 1100]], a: .001, d: .06, v: .25 }); A.tone(t, { w: 'triangle', fc: [[0, 520], [.05, 380]], d: .06, v: .08 }); } },
    },
  },

  // ---- Viper Arrow (DEBUFF, 119): an arrow with a viper's head writhing on it; its bite poisons, and the poison STACKS (three
  // bites at most): each stack 4 s of venom
  'SKL-056': {
    e: { tgt: 'proj', range: 18, speed: 32, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'poison', tags: ['physical', 'arrow', 'projectile', 'single', 'poison'],
      hits: [{ at: .28, beu: 1.2, travel: true }], dot: { kind: 'poison', n: 4, every: 1, beu: .3, rule: 'stack', max: 3 }, cost: 28, cd: 4,
      desc: L('חץ שראש צפע מתפתל עליו. הנשיכה מרעילה והרעל מצטבר (עד שלוש נשיכות), כל אחת 4 שניות של ארס.', 'An arrow with a viper\'s head writhing on it. Its bite poisons and the poison stacks (three bites at most), each one 4 s of venom.', 'Una flecha con una cabeza de víbora que se retuerce. Su mordisco envenena y el veneno se acumula (tres mordiscos como máximo), cada uno 4 s de ponzoña.') },
    run(c) {
      const pal = { F: '#2a5a1a', S: '#4a7a2a', G: '#5aa83a', Y: '#ffe040', R: '#ff3a3a' };
      play('sv4_040_draw', .9);
      runStd(c, {
        launch(c, from) {
          play('sv4_056_hiss', .8);
          const m = pv('a056', VIPER, pal, { z: true, px: .055, ink: '#0e1a08' }); m.position.set(from.x, from.y, from.z);
          const inner = m.userData.inner, ent = c.kit.add(m, 1.2, (e) => { inner.rotation.x = Math.sin(e.t * 30) * .35; });
          c.kit.trail(() => (ent.dead ? null : m.position), { color: '#7ae04a', size: .07, life: .3, dur: 1.2, every: .02, rise: -.5 });
          return ent;
        },
        contact(c, P, foe) {
          c.kit.flash(P, { color: '#8fe05a', r: .9, life: .15 });
          if (!foe) return;
          c.kit.groundMark(foe.pos, { kind: 'venom', r: 1, color: '#5ac83a', life: 2.2, fade: .3 });
          c.kit.debris(P, { n: 5, colors: ['#8fe05a', '#3a7a1a', '#ffe040'], size: .06, speed: 2.4, up: 2.5, life: .55 });
          play('sv4_056_bite');
        },
      });
    },
    sfx: {
      sv4_056_hiss: { rv: .2, f(A, t) { A.nz(t + .2, { type: 'highpass', fc: [[0, 4000], [.3, 7000]], a: .02, d: .3, v: .12, am: [30, .5] }); } },
      sv4_056_bite: { rv: .2, f(A, t) { THUD(.4)(A, t); A.nz(t + .02, { type: 'bandpass', q: 2, fc: [[0, 1200], [.2, 300]], a: .01, d: .25, v: .25 }); } },
    },
  },

  // ---- Bloom Trap (CONTROL, 131): a rose-briar bud planted ahead; when a foe comes near it bursts open into a ring of thorns:
  // a blow on every foe within 2.6 m (up to 6) and they are held for 1 s. It lies 12 s.
  'SKL-060': {
    e: { tgt: 'point', range: 8, radius: 2.6, cap: 6, anim: 'slam', dur: .6, el: 'poison', tags: ['physical', 'trap', 'aoe', 'root'],
      hits: [{ at: .4, beu: 2.8 }], cc: [{ k: 'root', dur: 1, elite: .5, boss: 0 }], cost: 40, cd: 12,
      desc: L('ניצן של שושנת קוצים נטמן לפנייך. כשאויב מתקרב הוא מתפרץ לטבעת קוצים: מכה בכל אויב ב-2.6 מטרים (עד 6), והם נעצרים לשנייה. המלכודת נשארת 12 שניות.', 'A briar-rose bud is planted ahead of you. When a foe comes near it bursts open into a ring of thorns: a blow on every foe within 2.6 m (up to 6), held for 1 s. The trap lies for 12 s.', 'Plantas ante ti un capullo de rosal espinoso. Cuando se acerca un enemigo estalla en un anillo de espinas: un golpe a cada enemigo a 2,6 m (hasta 6), que quedan sujetos 1 s. La trampa dura 12 s.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius, h = c.e.hits[0];
      play('sv4_046_plant', .8);
      const pt = c.aimPoint(c.e.range); pt.y = gy(c, pt.x, pt.z, p.pos.y);
      c.at(.3, null, () => {
        const bud = pv('bud', BUD, BUD_PAL, { px: .09, ink: '#1a0a10' });
        fly(c, bud, at(p, p.facing, .5, 1.1), { x: pt.x, y: pt.y + .3, z: pt.z }, .22, { h: .7, stick: 11.8, launched: true });
        trap(c, pt, { life: 12, r: 1.9, arm: .4, look(q, life) { const m = c.kit.groundMark(q, { kind: 'sigil', r: 1.9, color: '#d86a9a', life, grow: .05, fade: .05, opacity: .5 }); m.launched = true; }, fire() {
          const fs = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: R, cap: c.e.cap });
          const set = c.set('bloom');
          for (const f of fs) { if (c.core.strike(c, f, h.beu, { set, from: pt })) c.core.cc(c, f, c.e.cc[0], pt); }
          for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; fly(c, pv('thorn', THORN, THORN_PAL, { z: true, px: .09 }), { x: pt.x, y: pt.y + .4, z: pt.z }, { x: pt.x + Math.sin(a) * R, y: pt.y + .3, z: pt.z + Math.cos(a) * R }, .14, { stick: .5, raw: true }); }
          c.kit.raw.debris(pt, { n: 8, colors: ['#ff7ab8', '#ffd0e8', '#3a9a3a'], size: .09, speed: 3, up: 4, life: 1.1, gravity: 5 });
          c.kit.raw.wall(pt, { color: '#ff8ac8', r0: .4, r1: R + .3, h: .5, layers: 2, life: .35 });
          for (const f of fs) c.kit.raw.flash(chest(f), { color: '#ffc0e0', r: .9, life: .16 });
          play('sv4_060_burst'); g.shake?.(.15);
        } });
      });
    },
    sfx: {
      sv4_060_burst: { rv: .35, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 600], [.15, 2600]], a: .002, d: .2, v: .6 }); A.crinkle(t, .3, .3, 3400, 1.2); A.tone(t + .02, { w: 'triangle', fc: [[0, 660], [.25, 990]], a: .01, d: .3, v: .05 }); } },
    },
  },

  // ---- Warden's Seal (DEBUFF, 141): the forest warden's seal is stamped on the ground she chose: every foe inside is struck once
  // and MARKED for 8 s (+25% damage taken from everyone), up to 8; the seal glows there while the marks last
  'SKL-062': {
    e: { tgt: 'point', range: 12, radius: 4, cap: 8, los: true, tele: true, anim: 'prophecy', dur: .8, el: 'earth', tags: ['physical', 'aoe', 'mark', 'seal'],
      hits: [{ at: .6, beu: 1.0 }], cc: [{ k: 'mark', dur: 8 }], cost: 44, cd: 6,
      desc: L('חותם שומר היער מוטבע בקרקע במקום שבחרת: כל אויב בתוכו מקבל מכה ומסומן ל-8 שניות (מקבל 25% יותר נזק מכל מקור), עד 8 אויבים.', 'The forest warden\'s seal is stamped on the ground you choose: every foe inside takes a blow and is marked for 8 s (25% more damage taken from every source), up to 8.', 'El sello del guardián del bosque se estampa en el suelo que eliges: cada enemigo dentro recibe un golpe y queda marcado 8 s (recibe un 25 % más de daño de toda fuente), hasta 8.') },
    run(c) {
      const g = c.g;
      play('sv4_062_chant', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 4, life, color: '#c8e070' }); c.kit.runes(pt, { n: 6, r: 3.6, color: '#d8f080', life: .9, rise: .3, spin: -.8, y: .2 }); },
        impact(c, h, ctr, foes) {
          const s = c.kit.groundMark(ctr, { kind: 'shield', r: 4, color: '#b8d860', life: 8, grow: .06, fade: .12, opacity: .85, upd: (e) => { e.obj.rotation.z += .004; } }); s.launched = true;
          c.kit.wall(ctr, { color: '#d8f080', r0: 3.6, r1: 4.4, h: 1.6, layers: 3, life: .45 });
          c.kit.flash({ x: ctr.x, y: ctr.y + .6, z: ctr.z }, { color: '#f0ffc0', r: 2.6, life: .25 });
          for (const f of foes) { c.kit.flash(chest(f), { color: '#e0ff90', r: 1, life: .2 }); c.kit.raw.runes({ x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8), z: f.pos.z }, { n: 1, r: 0, color: '#d8f080', life: 1.4, rise: .5, seed: 4 }); }
          play('sv4_062_stamp'); g.shake?.(.25); g.hitstop?.(.04);
        },
      });
    },
    sfx: {
      sv4_062_chant: { rv: .5, f(A, t) { A.tone(t, { w: 'triangle', f: 196, a: .1, d: .5, v: .06 }); A.tone(t + .05, { w: 'triangle', f: 294, a: .1, d: .45, v: .04 }); } },
      sv4_062_stamp: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 110], [.3, 45]], a: .002, d: .35, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .3, v: .8 }); A.metal(t + .02, 392, [1, 2, 3.01], [.3, .2, .1], [.8, .5, .3], .08); } },
    },
  },

  // ---- Arcadian Judgment (ULTIMATE III, 149): the spirits of Arcadia's hunters rise round her in a ring; three volleys from all
  // of them at once at every foe within 9 m (up to 12), the last a judgment that staggers
  'SKL-063': {
    e: { tgt: 'around', radius: 9, cap: 12, los: true, tele: true, anim: 'ult', dur: 2.6, el: 'poison', tags: ['physical', 'arrow', 'aoe', 'ultimate', 'summon'], ult: true,
      hits: [{ at: 1.2, beu: .9 }, { at: 1.65, beu: .9 }, { at: 2.15, beu: 1.65, heavy: true }], cc: [{ k: 'stagger', dur: .6, elite: .5, boss: 0 }], cost: 250, cd: 100,
      desc: L('רוחות הציידים של ארקדיה עולות סביבך במעגל ויורות יחד שלושה מטחים בכל אויב ב-9 מטרים (עד 12). המטח האחרון הוא משפט שמטלטל אותם.', 'The spirits of Arcadia\'s hunters rise round you in a ring and loose three volleys together at every foe within 9 m (up to 12). The last volley is a judgment that sends them reeling.', 'Los espíritus de los cazadores de Arcadia se alzan a tu alrededor en un círculo y disparan juntos tres andanadas a cada enemigo a 9 m (hasta 12). La última es un juicio que los hace tambalearse.') },
    run(c) {
      const p = c.p, g = c.g, N = 6, sp = [], pal = { F: '#c8ff8a', S: '#8ad86a', H: '#ffffff' };
      play('sv4_063_horn', 1);
      runStd(c, {
        telegraph(c, pt, life) {
          c.kit.telegraph(p.pos, { r: 9, life, color: '#6ad88a' });
          for (let i = 0; i < N; i++) c.at(.1 + i * .08, null, () => {
            const a = i / N * TAU + c.origin.f, X = p.pos.x + Math.sin(a) * 3.6, Z = p.pos.z + Math.cos(a) * 3.6, Y = gy(c, X, Z, p.pos.y);
            const s = pv('spirit', SPIRIT, SPIRIT_PAL, { px: .17, opacity: .7 }); s.rotation.y = a - PI / 2; sp[i] = { s, x: X, y: Y, z: Z, a };
            c.kit.add(s, 2.5 - i * .08, (e, k) => { s.position.set(X, Y - 1.7 + Math.min(1, e.t / .35) * 1.7 + Math.sin(e.t * 3 + i) * .06, Z); fade(s, (k > .9 ? (1 - k) / .1 : 1) * Math.min(1, e.t / .25)); });
            c.kit.shock({ x: X, y: Y, z: Z }, { color: '#8af0a0', r0: .2, r1: 1, life: .3 });
          });
        },
        impact(c, h, ctr, foes, i) {
          for (let j = 0; j < N; j++) {
            const q = sp[j]; if (!q) continue;
            const f = foes.length ? foes[j % foes.length] : null, a = { x: q.x, y: q.y + 1.1, z: q.z };
            const b = f ? chest(f) : { x: q.x + Math.sin(q.a) * 5, y: q.y + (h.heavy ? 6 : .4), z: q.z + Math.cos(q.a) * 5 };
            fly(c, pv('a063', ARROW, pal, { z: true, px: h.heavy ? .085 : .06 }), a, b, .12, {});
            q.s.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) - PI / 2;
          }
          for (const f of foes) c.kit.flash(chest(f), { color: h.heavy ? '#f0ffd0' : '#a8ffb0', r: h.heavy ? 1.3 : .8, life: .16 });
          if (!h.heavy) { play('sv4_057_volley', .8); return; }
          c.kit.wall(p.pos, { color: '#8af0a0', r0: 1, r1: 9.5, h: 1.4, layers: 3, life: .55 });
          c.kit.groundMark(p.pos, { kind: 'sigil', r: 5, color: '#6ad88a', life: 2 });
          c.kit.debris(p.pos, { n: 10, colors: ['#6ad88a', '#c8ff8a', '#3a7a2a'], size: .12, speed: 5, up: 5, life: 1.2, r0: 3 });
          g.flash?.(.12, '#c8ffd0'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_063_judge');
          void ctr; void i;
        },
      });
    },
    sfx: {
      sv4_063_horn: { rv: .7, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 146], [.8, 196]], a: .25, d: .8, v: .07, filt: ['lowpass', 1200] }); A.tone(t + .4, { w: 'sawtooth', fc: [[0, 220], [.6, 294]], a: .2, d: .6, v: .05, filt: ['lowpass', 1500] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 400], [1, 1600]], a: .5, d: .6, v: .08 }); } },
      sv4_063_judge: { rv: .7, f(A, t) { for (let i = 0; i < 6; i++) TWANG(330 + i * 40, .2)(A, t + i * .012); A.nz(t + .05, { buf: 'brown', type: 'lowpass', f: 1200, d: .4, v: .9 }); A.metal(t + .05, 523, [1, 1.5, 2, 3], [.4, .3, .2, .1], [1, .8, .5, .3], .12); } },
    },
  },
};
