// SKILLS V4, batch 1: warrior jobs 1-3 (Roy 15.11, docs/skills-rework.md "Skills v4"; the pattern is ref.js). Each skill its own
// pose (or its own way of a shared pose: e.pv, posevar.js), its own look from the kit (skillkit.js, owned by the cast) and its
// own sounds. Review section 4 (too alike): Anvil Verdict and Hammerfall share "a heavy blow that cracks the ground" with b02's
// Crater Maker and Worldsplitter. Here they part: Anvil Verdict is ONE foe in front, an iron anvil dropped from the sky onto
// it and a straight fissure under it (a stun); Hammerfall is a LEAP onto a point, a ring of force where she lands and a wider
// second ring of dust (an area, light foes thrown up).
//   SKL-002 Shield Knell (CONTROL)    SKL-004 Copper Arc (STRIKE)      SKL-005 Bastion Skin (BUFF)     SKL-007 Twin Tempo (STRIKE)
//   SKL-008 Battle Rhythm (BUFF)      SKL-011 Hold the Line (BUFF)     SKL-013 War Drum (BUFF)         SKL-014 Threefold Cleave (STRIKE)
//   SKL-017 Anvil Verdict (STRIKE)    SKL-018 Aegis Orbit (BUFF)       SKL-019 Hoplite Echo (BUFF)     SKL-020 Bronze Tribunal (STRIKE)
//   SKL-021 Banner of Ash (BUFF)      SKL-022 Hammerfall (AOE)         SKL-023 Vital Forge (BUFF)      SKL-024 Colossus Heart (ULTIMATE)
// To author: SKL-002 SKL-004 SKL-005 SKL-007 SKL-008 SKL-011 SKL-013 SKL-014 SKL-017 SKL-018 SKL-019 SKL-020 SKL-021 SKL-022 SKL-023 SKL-024 (all authored)
// Local helpers (candidates for the shared kit): hurtMods (a timed change to the blows that reach her, after her guard: Hold
// the Line's front, Aegis Orbit's charges), stick (keep a kit piece on her as she moves), lasting (a piece that outlives a
// skill cutting in and holds the cast open for its life), upright (a flat kit ring stood up to face a way).
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { dmgMulOf } from '../../skillrules.js';
import { SKILLS } from '../../weapons.js';
import { shield } from '../prims.js';

const PI = Math.PI;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const chest = (e, y = 1) => ({ x: e.pos.x, y: e.pos.y + y, z: e.pos.z });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (q) => 1 - (1 - q) * (1 - q);
const TMP = new THREE.Vector3();
// chips and sparks through the game's pooled particles (one draw for all of them), not kit pieces of their own
const sparks = (g, P, n, o) => g.fx?.spawn?.(TMP.set(P.x, P.y, P.z), n, o);

// ------------------------------------------------------------------------------------------------ local helpers
// keep a kit piece on a moving point (her feet, by default): its own update runs after
function stick(ent, p, dy = null) {
  if (!ent?.obj) return ent;
  const u = ent.upd, o = ent.obj, y0 = o.position.y - p.pos.y;
  ent.upd = (e, k, dt, cam) => { o.position.x = p.pos.x; o.position.z = p.pos.z; o.position.y = p.pos.y + (dy ?? y0); return u ? u(e, k, dt, cam) : undefined; };
  return ent;
}
// a piece that lives on when a skill cuts into the cast (skillcore.js Cast.interrupt keeps `launched` pieces), and the cast
// open for its life (the cast cleans up what it owns when it ends)
function lasting(c, ent, life) { if (ent) ent.launched = true; c.finish(c.t + life + .1); return ent; }
// a flat kit ring (shock) stood up, facing f, its centre at height y
function upright(ent, f) { if (ent?.obj) ent.obj.rotation.set(0, f, 0); return ent; }
// the blows that reach her (Player.damage: after her guard, before the allies' shield and the debt, g.items.hurt) go through
// every live change: { until, fn(amount, from) -> amount, ent } (the change ends with its time or its kit piece)
function hurtMods(g) {
  if (g.sv4Hurt) return g.sv4Hurt;
  const M = { list: [] };
  let wrapped = null;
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
// is `from` (a point) in front of her, within half-angle `arc`?
function inFront(p, from, arc) {
  if (!from || !Number.isFinite(from.x)) return false;
  const a = Math.atan2(from.x - p.pos.x, from.z - p.pos.z); let d = Math.abs(a - p.facing) % (PI * 2); if (d > PI) d = PI * 2 - d;
  return d < arc;
}

// ------------------------------------------------------------------------------------------------ voxel masks (cached geometry)
// Shield Knell: a bronze shield with a silver bell on its face
const BELLSHIELD = [
  '...BBBBB...',
  '.BBYYYYYBB.',
  '.BYYYWYYYB.',
  'BYYYWWWYYYB',
  'BYYWWWWWYYB',
  'BYYWWWWWYYB',
  'BYWWWWWWWYB',
  '.BYYYKYYYB.',
  '.BBYYYYYBB.',
  '...BBBBB...',
];
const BELLSHIELD_PAL = { B: '#5a3814', Y: '#c88a3a', W: '#e8e4d8', K: '#3a3430' };
// Copper Arc: a flat crescent of beaten copper, its cutting edge hot, its inner rim green with verdigris (bulge forward)
const ARC = [
  'P.................P',
  'CPP.............PPC',
  'HCCPP.........PPCCH',
  '.HHCCCPPPPPPPCCCHH.',
  '...HHHCCCCCCCHHH...',
  '......HHHHHHH......',
];
const ARC_PAL = { P: '#3aa88a', C: '#d8783a', H: '#ffd8a8' };
// a blade's streak (Twin Tempo: cold steel; Threefold Cleave: red bronze), seen side on
const STREAK = [
  '.......WWWWWWWWW......',
  '...WWWWHHHHHHHHHWWW...',
  'WWWHHHHHHHHHHHHHHHHWWW',
  '...GGGGGGGGGGGGGGGG...',
];
const STEEL_PAL = { W: '#ffffff', H: '#c8e8ff', G: '#5a7a9a' };
const BRONZE_PAL = { W: '#fff0c8', H: '#ff9a4a', G: '#8a2a14' };
// Bastion Skin: a slab of granite with bronze studs
const PLATE = [
  '.SSSSS.',
  'SBSSSBS',
  'SSDSSSS',
  'SSSSDSS',
  'SBSSSBS',
  '.SSSSS.',
];
const PLATE_PAL = { S: '#8a8478', D: '#5a564e', B: '#d8a048' };
// Hold the Line: five tower shields side by side, a phalanx
const TOWER = ['BBBBB', 'BYYYB', 'BYOYB', 'BYYYB', 'BYOYB', 'BYYYB', 'BYYYB', '.BYB.'];
const LINE = TOWER.map((r) => [r, r, r, r, r].join('.'));
const LINE_PAL = { B: '#6a4218', Y: '#d8a048', O: '#fff0b0' };
// War Drum: a red war drum with bronze cords, its hide on top
const DRUM = [
  '.HHHHHHHHH.',
  'HhhhhhhhhhH',
  'RRBRRRRRBRR',
  'RRRBRRRBRRR',
  'RRRRBRBRRRR',
  'RRRRRBRRRRR',
  'RRRRBRBRRRR',
  'RRRBRRRBRRR',
  'BBBBBBBBBBB',
];
const DRUM_PAL = { H: '#f0e0b8', h: '#c8b088', R: '#a82a1a', B: '#e0a848' };
// Anvil Verdict: an iron anvil, its face catching the light
const ANVIL = [
  'HHHHHHHHHHHHHHHH....',
  '.IIIIIIIIIIIIIIIIIII',
  '..IIIIIIIIIIIIIIII..',
  '.....IIIIIIIIII.....',
  '......IIIIIIII......',
  '.....DDDDDDDDDD.....',
  '....DDDDDDDDDDDD....',
];
const ANVIL_PAL = { H: '#6a7480', I: '#3a3e48', D: '#22242c' };
// Aegis Orbit: a small silver aegis
const AEGIS = ['.BBB.', 'BYOYB', 'BOWOB', 'BYOYB', '.BBB.'];
const AEGIS_PAL = { B: '#8aa0c8', Y: '#e8f0ff', O: '#a8c8f0', W: '#ffffff' };
// Hoplite Echo: a ghost's Corinthian helmet, its crest
const HELM = [
  '...RRRRR...',
  '..RRRRRRR..',
  '.HHHHHHHHH.',
  'HHHHHHHHHHH',
  'HHH.HHH.HHH',
  'HHH..H..HHH',
  'HHHH.H.HHHH',
  '.HHH.H.HHH.',
  '..HH...HH..',
];
const HELM_PAL = { H: '#9ad8ff', R: '#e8f6ff' };
// Bronze Tribunal: a bronze-headed spear, point to +x
const SPEAR = [
  '.......................YY...',
  'BBWWWWWWWWWWWWWWWWWWWWYYYYYY',
  '.......................YY...',
];
const SPEAR_PAL = { B: '#e0a848', W: '#7a4a22', Y: '#ffd890' };
// Banner of Ash: a torn grey banner with an ember on it, on a pole with a gilded tip
const BANNER = [
  'G...........',
  'PAAAAAAAAA..',
  'PAAAAEEAAAA.',
  'PAAAEEEEAAA.',
  'PAAAAEEAAA..',
  'PAAAAAAAAAA.',
  'PAAAAAAAAA..',
  'PA.AAA.AAAA.',
  'P..A....A...',
  'P...........', 'P...........', 'P...........', 'P...........', 'P...........', 'P...........', 'P...........', 'P...........',
];
const BANNER_PAL = { G: '#ffd24a', P: '#6a4a2a', A: '#4a4448', E: '#ff7a2a' };
// Colossus Heart: a titan's bronze cuirass, its heart burning
const CUIRASS = [
  '..BB.....BB..',
  '.BYYB...BYYB.',
  'BYYYYBBBYYYYB',
  'BYYDYYYYYDYYB',
  'BYDDDYYYDDDYB',
  'BYYDYYHYYDYYB',
  '.BYYYYHYYYYB.',
  '.BYYDYYYDYYB.',
  '.BYYYDYDYYYB.',
  '..BYYYDYYYB..',
  '..BBBBBBBBB..',
  '..B.B.B.B.B..',
];
const CUIRASS_PAL = { B: '#5a3a18', Y: '#e0a848', D: '#a06a28', H: '#ff5a2a' };

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ---- Shield Knell (CONTROL): a shield driven into the foe's face; the bell on it tolls in three rings and the foe's cast breaks
  'SKL-002': {
    e: { tgt: 'melee', range: 2.6, arc: 1.3, cap: 1, los: true, anim: 'charge', dur: .5, el: 'earth', tags: ['physical', 'single', 'control', 'interrupt'],
      hits: [{ at: .2, beu: 1.3, heavy: true }], cc: [{ k: 'interrupt', dur: .9 }, { k: 'stagger', dur: .5, elite: .5, boss: 0 }], cost: 22,
      desc: L('דחיפת מגן לפנים האויב: פעמון המגן מצלצל, ההטלה או ההכנה של האויב נקטעות והוא מתנודד.', 'A shield thrust into the foe\'s face: the bell on it tolls, the foe\'s cast or wind-up is broken and it reels.', 'Un empujón de escudo a la cara del enemigo: la campana del escudo tañe, su conjuro o su preparación se rompe y se tambalea.') },
    run(c) {
      const p = c.p, f = p.facing;
      play('sv4_002_thrust', .8);
      const s = voxel(BELLSHIELD, BELLSHIELD_PAL, { px: .085, depth: 2, outline: false });
      c.kit.add(s, .42, (e) => { const q = Math.min(1, e.t / .2), P = at(p, p.facing, .5 + ease(q) * 1.1, 1.15); s.position.set(P.x, P.y, P.z); s.rotation.set(0, p.facing, 0); setOpacity(s, e.t < .3 ? 1 : Math.max(0, 1 - (e.t - .3) / .12)); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0], P = tg ? chest(tg, 1.25) : at(p, f, 2, 1.2);
          for (let i = 0; i < 3; i++) c.at(.2 + i * .09, null, () => upright(c.kit.shock(P, { color: i ? '#e8e0c8' : '#ffffff', r0: .25, r1: 1.1 + i * .55, life: .38, y: P.y - .07 }), p.facing));
          if (tg) { c.kit.flash(P, { color: '#fff4d0', r: 1, life: .16 }); c.g.hitstop?.(.05); }
          play(tg ? 'sv4_002_knell' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_002_thrust: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.4, fc: [[0, 500], [.16, 1200]], a: .01, d: .14, v: .3 }); } },
      sv4_002_knell: { rv: .6, f(A, t) { A.metal(t, 392, [1, 2.76, 5.4, 8.9], [.6, .35, .2, .1], [1.6, 1.1, .7, .4], .16); A.tone(t, { fc: [[0, 150], [.1, 80]], d: .1, v: .4 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v: .5 }); } },
    },
  },

  // ---- Copper Arc (STRIKE): one wide cut ahead; a crescent of copper sweeps from her right to her left and bites every foe in it
  'SKL-004': {
    e: { tgt: 'cone', range: 3.4, arc: 2.2, cap: 5, los: true, anim: 'sweep', pv: 3, dur: .5, el: 'physical', tags: ['physical', 'cleave'],
      hits: [{ at: .2, beu: 1.4 }], cost: 17,
      desc: L('חיתוך רחב לפנים: סהר נחושת נע מימין לשמאל ופוגע בכל אויב שבקשת (עד 5).', 'One wide cut ahead: a copper crescent sweeps from right to left and strikes every foe in its arc (5 at most).', 'Un corte amplio al frente: una media luna de cobre barre de derecha a izquierda y golpea a cada enemigo de su arco (5 como máximo).') },
    run(c) {
      const p = c.p, f0 = p.facing;
      play('sv4_004_sweep', .9);
      c.at(.08, null, () => {
        const hold = new THREE.Group(), arc = voxel(ARC, ARC_PAL, { px: .14, depth: 1, outline: false });
        arc.rotation.x = -PI / 2; arc.position.z = 1.75; hold.add(arc); hold.position.set(p.pos.x, p.pos.y + 1, p.pos.z);
        c.kit.add(hold, .38, (e) => {
        const q = Math.min(1, e.t / .15); hold.position.set(p.pos.x, p.pos.y + 1 - q * .15, p.pos.z); hold.rotation.y = f0 + 1.2 - ease(q) * 1.6;
          const s = .8 + q * .3; hold.scale.set(s, 1, s); setOpacity(arc, e.t < .2 ? 1 : Math.max(0, 1 - (e.t - .2) / .18));
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          c.kit.shock(at(p, f0, 1.6, 0), { color: '#d8783a', r0: .5, r1: 2.6, life: .3 });
          for (const e of foes) c.kit.flash(chest(e), { color: '#ffb070', r: .9, life: .16 });
          play(foes.length ? 'sv4_004_bite' : 'sv4_001_miss', .7 + Math.min(.3, foes.length * .08));
        },
      });
    },
    sfx: {
      sv4_004_sweep: { rv: .12, f(A, t) { A.nz(t + .06, { type: 'bandpass', q: 1.1, fc: [[0, 600], [.16, 2200], [.24, 900]], a: .02, d: .2, v: .34 }); A.metal(t + .1, 1320, [1, 2.4], [.12, .06], [.25, .15], .04); } },
      sv4_004_bite: { rv: .2, f(A, t) { A.metal(t, 980, [1, 2.2, 3.9], [.4, .2, .1], [.35, .2, .12], .09); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1300, d: .09, v: .55 }); } },
    },
  },

  // ---- Bastion Skin (BUFF): four slabs of stone rise round her and close on her body; for 8 s she takes 20% less damage
  'SKL-005': {
    e: { tgt: 'self', anim: 'cast', pv: 5, dur: .55, el: 'earth', tags: ['buff', 'defense'], buff: { guard: .2, dur: 8, group: 'bastion', rank: 1 }, cost: 30, cd: 20,
      desc: L('ארבעה לוחות אבן עולים מהאדמה ונסגרים על הגוף: הנזק שמתקבל קטן ב-20% למשך 8 שניות.', 'Four slabs of stone rise from the ground and close on your body: you take 20% less damage for 8 s.', 'Cuatro losas de piedra se alzan del suelo y se cierran sobre tu cuerpo: recibes un 20 % menos de daño durante 8 s.') },
    run(c) {
      const p = c.p;
      play('sv4_005_rise', .8);
      for (let i = 0; i < 4; i++) {
        const a0 = p.facing + PI / 4 + i * PI / 2, s = voxel(PLATE, PLATE_PAL, { px: .12, depth: 2, outline: false });
        c.kit.add(s, .5, (e) => {
          const t = e.t, up = Math.min(1, t / .2), inn = t < .22 ? 0 : Math.min(1, (t - .22) / .1), r = 1.6 - inn * 1.15, a = a0 + t * 1.2;
          s.position.set(p.pos.x + Math.sin(a) * r, p.pos.y - .6 + ease(up) * 1.7, p.pos.z + Math.cos(a) * r); s.rotation.set(0, a, 0);
          setOpacity(s, t < .38 ? 1 : Math.max(0, 1 - (t - .38) / .12));
        });
      }
      runStd(c, { buffAt: .32, buff(c) {
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#d8d0c0', r: 1.6, life: .2 });
        sparks(c.g, { x: p.pos.x, y: p.pos.y + .8, z: p.pos.z }, 10, { colors: ['#8a8478', '#5a564e', '#d8a048'], speed: 2.6, gravity: 8, life: .6, size: .12 });
        play('sv4_005_close', .9);
      } });
    },
    sfx: {
      sv4_005_rise: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.25, 700]], a: .05, d: .25, v: .5 }); A.crk(t, .2, [40, 120], .2, 1400, 'bandpass'); } },
      sv4_005_close: { rv: .25, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .1, v: .8 }); A.tone(t, { fc: [[0, 120], [.12, 60]], d: .12, v: .45 }); A.metal(t + .02, 660, [1, 2.3], [.15, .07], [.3, .2], .05); } },
    },
  },

  // ---- Twin Tempo (STRIKE): two blows a beat apart on one foe: a quick cold flick, then a heavy chop that lands as it reels
  'SKL-007': {
    e: { tgt: 'melee', range: 2.8, arc: 1.3, cap: 1, los: true, anim: 'flurry', pv: 2, dur: .72, el: 'physical', tags: ['physical', 'single', 'combo'],
      hits: [{ at: .14, beu: .8 }, { at: .5, beu: 1.2, heavy: true }], cc: [{ k: 'stagger', dur: .45, elite: .5, boss: 0 }], cost: 20,
      desc: L('שתי מכות בפער של פעימה באויב אחד: הצלפה מהירה שמנדנדת אותו, ואז מכה כבדה בזמן שהוא מתנודד.', 'Two blows a beat apart on one foe: a quick flick that makes it reel, then a heavy chop while it does.', 'Dos golpes a un compás de distancia sobre un enemigo: un tajo rápido que lo hace tambalearse y luego un golpe pesado mientras se tambalea.') },
    run(c) {
      const p = c.p;
      play('sv4_007_one', .8);
      const streak = (P, rot, big) => {
        const s = voxel(STREAK, STEEL_PAL, { px: big ? .11 : .075, depth: 2, outline: false }), hold = new THREE.Group(); hold.add(s); s.rotation.z = rot;
        hold.position.set(P.x, P.y, P.z); hold.rotation.y = p.facing;
        c.kit.add(hold, big ? .32 : .2, (e, k) => { s.position.x = (big ? -.5 : .6) * (1 - ease(Math.min(1, k * 3))); setOpacity(s, 1 - k * k); });
      };
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const tg = foes[0], P = tg ? chest(tg, 1.1) : at(p, p.facing, 1.8, 1.1), two = h.beu > 1;
          streak(P, two ? 1.25 : .18, two);
          if (two) { if (tg) c.kit.groundMark(tg.pos, { kind: 'crack', r: .7, color: '#9ab8d8', life: .9, rot: p.facing }); c.kit.flash(P, { color: '#d8f0ff', r: 1.3, life: .18 }); c.g.hitstop?.(tg ? .05 : 0); play(tg ? 'sv4_007_two' : 'sv4_001_miss'); }
          else { c.kit.flash(P, { color: '#e8f6ff', r: .7, life: .12 }); play(tg ? 'sv4_007_tick' : 'sv4_001_miss', .8); c.at(.32, null, () => play('sv4_007_one', .9)); }
          void i;
        },
      });
    },
    sfx: {
      sv4_007_one: { rv: .06, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 1800], [.08, 4200]], a: .005, d: .07, v: .26 }); } },
      sv4_007_tick: { rv: .12, f(A, t) { A.metal(t, 2100, [1, 2.6], [.3, .12], [.12, .08], .07); } },
      sv4_007_two: { rv: .25, f(A, t) { A.metal(t, 820, [1, 2.5, 4.2], [.5, .25, .12], [.5, .3, .2], .12); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .14, v: .8 }); A.tone(t, { fc: [[0, 130], [.12, 60]], d: .12, v: .35 }); } },
    },
  },

  // ---- Battle Rhythm (BUFF): cast on the move, no pose: a war beat thumps at her feet four times; her blows come 20% faster for 10 s
  'SKL-008': {
    e: { tgt: 'self', onMove: true, anim: 'rise', dur: .3, el: 'fire', tags: ['buff', 'speed'], buff: { atkSpeed: .2, dur: 10, group: 'tempo', rank: 1 }, cost: 24, cd: 22,
      desc: L('נלחשת בלי לעצור: מקצב מלחמה פועם ארבע פעמים, וקצב ההתקפה עולה ב-20% למשך 10 שניות.', 'Cast without stopping: a war beat thumps four times, and your attack speed rises by 20% for 10 s.', 'Se lanza sin detenerse: un ritmo de guerra retumba cuatro veces y tu velocidad de ataque sube un 20 % durante 10 s.') },
    run(c) {
      const p = c.p;
      for (let i = 0; i < 4; i++) c.at(i * .16, null, () => {
        stick(c.kit.shock(p.pos, { color: i === 3 ? '#ffd890' : '#ff9a3a', r0: .3, r1: 1.2 + i * .25, life: .3 }), p, .07);
        play(i % 2 ? 'sv4_008_dum' : 'sv4_008_ba', .7 + i * .08);
      });
      runStd(c, { buffAt: .5, buff(c) { stick(c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#ffb84a', r: 1.1, life: .18 }), p, 1); } });
    },
    sfx: {
      sv4_008_ba: { rv: .15, f(A, t) { A.tone(t, { fc: [[0, 140], [.08, 70]], a: .002, d: .1, v: .55 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 500, d: .06, v: .4 }); } },
      sv4_008_dum: { rv: .2, f(A, t) { A.tone(t, { fc: [[0, 110], [.12, 50]], a: .002, d: .14, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 400, d: .1, v: .5 }); } },
    },
  },

  // ---- Hold the Line (BUFF): she plants her shield; a phalanx of tower shields of light stands before her for 8 s: foes in
  // front are shoved back, blows from the front lose 35% more (10% from anywhere)
  'SKL-011': {
    e: { tgt: 'self', anim: 'aegis', pv: 2, dur: .6, el: 'earth', tags: ['buff', 'defense', 'shield'], buff: { guard: .1, dur: 8, group: 'line', rank: 1 }, cost: 44, cd: 22,
      desc: L('נעיצת המגן וקיר מגינים לפנים: אויבים שמלפנים נהדפים, ולמשך 8 שניות מכות מלפנים מאבדות עוד 35% (ו-10% מכל כיוון).', 'You plant your shield and a wall of shields stands before you: foes in front are shoved back, and for 8 s blows from the front lose 35% more (10% from anywhere).', 'Clavas el escudo y un muro de escudos se alza ante ti: los enemigos de delante retroceden y durante 8 s los golpes de frente pierden un 35 % más (un 10 % de cualquier lado).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_011_plant', .9);
      runStd(c, { buffAt: .26, buff(c) {
        for (const e of c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.4, arc: 1.9, cap: 6, los: false })) c.core.cc(c, e, { k: 'push', amt: 1.8, elite: .5, boss: 0 }, p.pos);
        c.kit.wall(at(p, p.facing, 1.2, 0), { color: '#ffd890', r0: .3, r1: 2.2, h: .6, layers: 2, life: .35 });
        const wall = voxel(LINE, LINE_PAL, { px: .12, depth: 1, outline: false }); let hitT = 0;
        const ent = lasting(c, c.kit.add(wall, 8, (e, k, dt) => {
          const P = at(p, p.facing, 1.3, .6 - Math.max(0, .3 - e.t) * 2); wall.position.set(P.x, P.y, P.z); wall.rotation.set(0, p.facing, 0);
          hitT = Math.max(0, hitT - dt); setOpacity(wall, (e.t < 7.5 ? .42 : .42 * (8 - e.t) / .5) + hitT * 2);
        }), 8);
        const M = hurtMods(g); let clang = 0;
        M.list.push({ until: (g.time || 0) + 8, ent, fn: (a, from) => {
          if (!inFront(p, from, 1.15)) return a;
          if ((g.time || 0) - clang > .25) { clang = g.time || 0; hitT = .25; c.kit.flash(at(p, p.facing, 1.25, 1), { color: '#fff0b0', r: .9, life: .14 }); play('sv4_011_block', .7); }
          return a * .65;
        } });
      } });
    },
    sfx: {
      sv4_011_plant: { rv: .25, f(A, t) { A.metal(t + .2, 300, [1, 2.1, 3.3], [.5, .3, .15], [.8, .5, .3], .12); A.nz(t + .2, { buf: 'brown', type: 'lowpass', f: 600, d: .2, v: .7 }); A.tone(t + .2, { fc: [[0, 100], [.2, 45]], d: .2, v: .5 }); } },
      sv4_011_block: { rv: .2, f(A, t) { A.metal(t, 700, [1, 2.4, 3.6], [.35, .2, .1], [.3, .2, .1], .08); } },
    },
  },

  // ---- War Drum (BUFF): a war drum swells over her and thunders three times; she and the allies near her strike 15% harder for 10 s
  'SKL-013': {
    e: { tgt: 'self', anim: 'thunder', dur: .85, el: 'fire', tags: ['buff', 'party', 'offense'], cost: 36, cd: 30,
      desc: L('תוף מלחמה מעל הראש רועם שלוש פעמים: אתה והחברים הקרובים (12 מטרים) מכים חזק יותר ב-15% למשך 10 שניות.', 'A war drum over your head thunders three times: you and the allies near you (12 m) strike 15% harder for 10 s.', 'Un tambor de guerra sobre tu cabeza retumba tres veces: tú y los aliados cercanos (12 m) golpeáis un 15 % más fuerte durante 10 s.') },
    run(c) {
      const g = c.g, p = c.p, beats = [.18, .42, .66];
      const drum = voxel(DRUM, DRUM_PAL, { px: .11, depth: 5, outline: false });
      c.kit.add(drum, 1.05, (e) => {
        const t = e.t, P = at(p, p.facing - 2.4, .7, 2.5); drum.position.set(P.x, P.y, P.z); drum.rotation.set(0, p.facing + .5, 0);
        let sq = 0; for (const b of beats) if (t >= b && t < b + .12) sq = 1 - (t - b) / .12;
        drum.scale.set(1 + sq * .12, 1 - sq * .22, 1 + sq * .12); setOpacity(drum, t < .1 ? t / .1 : t > .9 ? Math.max(0, (1.05 - t) / .15) : 1);
      });
      beats.forEach((b, i) => c.at(b, null, () => {
        c.kit.wall(p.pos, { color: i === 2 ? '#ff6a2a' : '#c83a1a', r0: .5, r1: i === 2 ? 12 : 4 + i * 2, h: .35, layers: 2, life: .45 });
        g.shake?.(.08 + i * .05); play('sv4_013_boom', .7 + i * .15);
      }));
      runStd(c, {});
      c.at(.68, 'launch', () => {
        const A = g.mageAllies; if (!A) return;
        A.many(A.list({ r: 12 }), { k: 'buff', id: 'sv4_wardrum', power: .15, time: 10, color: '#ff6a2a', label: L('תוף המלחמה', 'War Drum') });
        c.kit.runes(p.pos, { n: 6, r: 1, color: '#ff8a4a', life: .8, rise: 1, spin: -.8, seed: 3 });
      });
    },
    sfx: {
      sv4_013_boom: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 95], [.25, 42]], a: .003, d: .3, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 700], [.2, 200]], d: .25, v: .7 }); A.nz(t, { type: 'bandpass', q: 1, f: 2400, d: .03, v: .15 }); } },
    },
  },

  // ---- Threefold Cleave (STRIKE): three cuts in place, left, right and across: a burning delta of bronze hangs before her
  'SKL-014': {
    e: { tgt: 'cone', range: 3.1, arc: 2.3, cap: 5, los: true, anim: 'wave', dur: .85, el: 'fire', tags: ['physical', 'cleave', 'combo'],
      hits: [{ at: .16, beu: .95, n: 3, every: .2 }], cc: [{ k: 'stagger', dur: .4, every: 3, elite: .5, boss: 0 }], cost: 24,
      desc: L('שלושה חיתוכים ברצף במקום, משמאל, מימין ולרוחב: כל אחד פוגע בכל אויב שלפנים (עד 5), והשלישי מנדנד אותם.', 'Three cuts in a row where you stand, from the left, the right and across: each strikes every foe in front (5 at most), the third makes them reel.', 'Tres cortes seguidos sin moverte, desde la izquierda, la derecha y de través: cada uno golpea a cada enemigo de delante (5 como máximo) y el tercero los hace tambalear.') },
    run(c) {
      const p = c.p, f0 = p.facing, C = at(p, f0, 1.7, 1.15), cuts = [[1.05, -.62, .1], [-1.05, .62, .1], [0, 0, -.5]];
      const hold = new THREE.Group(); hold.position.set(C.x, C.y, C.z); hold.rotation.y = f0;
      c.kit.add(hold, 1.05, (e) => { if (e.t > .85) setOpacity(hold, Math.max(0, 1 - (e.t - .85) / .2)); });
      hold.userData.mats = [];
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const [rot, x, y] = cuts[i], s = voxel(STREAK, BRONZE_PAL, { px: .11, depth: 1, outline: false }), dx = Math.cos(rot), dy = Math.sin(rot);
          s.rotation.z = rot; hold.add(s); hold.userData.mats.push(...s.userData.mats);
          c.kit.add(null, .12, (e, k) => { const q = 1 - ease(k); s.position.set(x - dx * q * 1.2, y - dy * q * 1.2, 0); });
          c.kit.shock(at(p, f0, 1.5, 0), { color: '#ff8a3a', r0: .4, r1: 2 + i * .4, life: .25 });
          for (const e of foes) c.kit.flash(chest(e), { color: '#ffc080', r: .8 + i * .15, life: .14 });
          if (i === 2) { c.kit.flash(C, { color: '#ffd8a0', r: 1.8, life: .2 }); c.g.hitstop?.(foes.length ? .04 : 0); }
          play(foes.length ? 'sv4_014_cut' : 'sv4_001_whoosh', .75 + i * .12);
        },
      });
    },
    sfx: {
      sv4_014_cut: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.8, fc: [[0, 1200], [.1, 3000]], a: .005, d: .1, v: .3 }); A.metal(t + .02, 1040, [1, 2.3, 3.8], [.3, .15, .08], [.25, .15, .1], .08); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 1000, d: .07, v: .45 }); } },
    },
  },

  // ---- Anvil Verdict (STRIKE): she raises her weapon; an iron anvil falls from the sky onto the foe in front as she brings it
  // down; a straight fissure opens under it, sparks fly and the foe is stunned
  'SKL-017': {
    e: { tgt: 'melee', range: 3, arc: 1.3, cap: 1, los: true, anim: 'smash', pv: 3, dur: .85, el: 'earth', tags: ['physical', 'single', 'heavy'],
      hits: [{ at: .5, beu: 5.0, heavy: true }], cc: [{ k: 'stun', dur: 1, elite: .5, boss: 0 }], cost: 48,
      desc: L('סדן ברזל נופל מהשמיים על האויב שלפנים בדיוק כשהנשק יורד: מכה כבדה מאוד, סדק ישר בקרקע, והאויב המום לשנייה.', 'An iron anvil falls from the sky on the foe in front just as your weapon comes down: a very heavy blow, a straight crack in the ground, and the foe is stunned for a second.', 'Un yunque de hierro cae del cielo sobre el enemigo de delante justo cuando bajas el arma: un golpe muy pesado, una grieta recta en el suelo y el enemigo queda aturdido un segundo.') },
    run(c) {
      const g = c.g, p = c.p, f = p.facing;
      const tg = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f, r: 3.4, arc: 1.3, cap: 1 })[0] || null;
      const spot = () => (tg && !tg.dead ? tg.pos : at(p, f, 2, 0));
      play('sv4_017_whistle', .8);
      c.at(.1, null, () => { const S = spot(); c.kit.telegraph(S, { r: 1.1, life: .4, color: '#ff7a3a' }); });
      const anv = voxel(ANVIL, ANVIL_PAL, { px: .12, depth: 5, outline: false });
      c.kit.add(anv, .82, (e) => {
        const t = e.t, S = spot(), fall = Math.min(1, Math.max(0, (t - .08) / .42)), y = S.y + (fall < 1 ? 6.5 * (1 - fall * fall) + .45 : .45 - Math.min(.5, (t - .5) * 1.2));
        anv.position.set(S.x, y, S.z); anv.rotation.set(0, f + PI / 2, fall < 1 ? (1 - fall) * .25 : 0);
        setOpacity(anv, t < .08 ? 0 : t < .14 ? (t - .08) / .06 : t > .66 ? Math.max(0, (.82 - t) / .16) : 1);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const S = spot(), P = { x: S.x, y: S.y, z: S.z };
          c.kit.groundMark(P, { kind: 'crack', r: 2.1, color: '#ff8a3a', life: 1.8, rot: f, opacity: 1 });
          c.kit.flash({ x: P.x, y: P.y + .7, z: P.z }, { color: '#ffd090', r: 2.2, life: .22 });
          sparks(g, { x: P.x, y: P.y + .6, z: P.z }, 18, { colors: ['#ffd24a', '#ff8a2a', '#ffffff'], speed: 6, gravity: 10, life: .7, size: .1 });
          g.shake?.(.4); if (foes.length) g.hitstop?.(.08);
          play('sv4_017_clang');
        },
      });
    },
    sfx: {
      sv4_017_whistle: { rv: .3, f(A, t) { A.nz(t + .1, { type: 'bandpass', q: 6, fc: [[0, 2600], [.4, 700]], a: .2, d: .2, v: .18 }); } },
      sv4_017_clang: { rv: .5, f(A, t) { A.metal(t, 1240, [1, 2.76, 5.4, 8.1], [.7, .4, .25, .12], [1.4, .9, .5, .3], .18); A.tone(t, { fc: [[0, 110], [.3, 40]], a: .002, d: .3, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .3, v: .9 }); A.crk(t + .03, .25, [80, 20], .3, 2200); } },
    },
  },

  // ---- Aegis Orbit (BUFF): three small silver aegises wheel round her for 10 s; each takes 60% of one blow and breaks
  'SKL-018': {
    e: { tgt: 'self', anim: 'cast', pv: 6, dur: .55, el: 'celestial', tags: ['buff', 'defense', 'shield'], buff: { guard: .08, dur: 10, group: 'orbit', rank: 1 }, cost: 50, cd: 24,
      desc: L('שלושה מגיני אגיס קטנים מסתובבים סביבך 10 שניות: כל אחד בולע 60% ממכה אחת ונשבר. בזמן הזה הנזק קטן ב-8%.', 'Three small aegises wheel round you for 10 s: each takes 60% of one blow and breaks. Meanwhile you take 8% less damage.', 'Tres pequeñas égidas giran a tu alrededor durante 10 s: cada una absorbe el 60 % de un golpe y se rompe. Mientras, recibes un 8 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_018_spin', .8);
      runStd(c, { buffAt: .25, buff(c) {
        c.kit.wall(p.pos, { color: '#c8d8f0', r0: .4, r1: 1.6, h: 1.2, layers: 3, life: .4 });
        const live = [];
        for (let i = 0; i < 3; i++) {
          const s = voxel(AEGIS, AEGIS_PAL, { px: .12, depth: 1, outline: '#3a4a6a' }), a0 = i * PI * 2 / 3; s.rotation.order = 'YXZ';
          const ent = lasting(c, c.kit.add(s, 10, (e) => {
            const a = a0 + e.t * 3.1, r = Math.min(1, e.t / .25) * 1.15; s.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + 1.1 + Math.sin(e.t * 4 + i * 2) * .12, p.pos.z + Math.cos(a) * r);
            s.rotation.set(-.75, a, 0); if (e.t > 9.6) setOpacity(s, Math.max(0, (10 - e.t) / .4));
          }), 10);
          live.push({ ent, s });
        }
        const guard = lasting(c, c.kit.add(null, 10, () => (live.some((x) => !x.ent.dead) ? undefined : false)), 10); // (the change lives while an aegis does)
        hurtMods(g).list.push({ until: (g.time || 0) + 10, ent: guard, fn: (a) => {
          const i = live.findIndex((x) => !x.ent.dead); if (i < 0) return a;
          const { ent, s } = live[i], P = { x: s.position.x, y: s.position.y, z: s.position.z }; ent.kill();
          c.kit.flash(P, { color: '#e8f2ff', r: .9, life: .16 }); sparks(g, P, 8, { colors: ['#c8d8f0', '#8ab0e0', '#ffffff'], speed: 2.5, gravity: 6, life: .45, size: .08 });
          play('sv4_018_break', .8);
          return a * .4;
        } });
      } });
    },
    sfx: {
      sv4_018_spin: { rv: .35, f(A, t) { for (const [i, f] of [880, 1175, 1480].entries()) A.metal(t + .25 + i * .06, f, [1, 2.7], [.18, .06], [.5, .3], .05); A.nz(t, { type: 'bandpass', q: 2.5, fc: [[0, 900], [.4, 2400]], a: .1, d: .3, v: .12 }); } },
      sv4_018_break: { rv: .25, f(A, t) { A.metal(t, 1600, [1, 2.4, 3.9], [.3, .15, .08], [.25, .15, .1], .08); A.crinkle(t, .2, .3, 3600, 1.2); } },
    },
  },

  // ---- Hoplite Echo (BUFF): a hoplite's ghost answers her call; for 8 s it waits at her shoulder, and the next skill blow she
  // lands it strikes again at 70%, a moment later, at her foes' side
  'SKL-019': {
    e: { tgt: 'self', anim: 'gaze', dur: .6, el: 'celestial', tags: ['buff', 'echo'], buff: { dur: 8, group: 'echo', rank: 1 }, cost: 52, cd: 20,
      desc: L('רוח של הופליט מחכה לידך עד 8 שניות: את מכת הכישור הבאה שלך היא מכה שוב, רגע אחריך, ב-70% מהנזק, בכל אויב שנפגע.', 'A hoplite\'s ghost waits beside you for up to 8 s: it strikes your next skill blow again a moment later, at 70% of its damage, on every foe it hit.', 'El espíritu de un hoplita espera a tu lado hasta 8 s: repite tu siguiente golpe de habilidad un instante después, al 70 % de su daño, en cada enemigo alcanzado.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core;
      play('sv4_019_call', .8);
      c.kit.afterimage(p.rig, { color: '#9ad8ff', op: .5, life: .5, drift: new THREE.Vector3(-Math.sin(p.facing) * .8, .3, -Math.cos(p.facing) * .8) });
      const helm = voxel(HELM, HELM_PAL, { px: .07, depth: 6, outline: false, opacity: .7 });
      let state = 'wait', src = null, t0 = 0, fade = 0; const echo = [];
      const ent = lasting(c, c.kit.add(helm, 8, (e, k, dt) => {
        const P = at(p, p.facing + 2.3, .55, 2.15 + Math.sin(e.t * 3) * .06); helm.position.set(P.x, P.y, P.z); helm.rotation.set(0, p.facing, 0);
        if (state === 'queued' && (g.time || 0) - t0 >= .3) { state = 'done'; fire(); }
        if (state === 'done') { fade += dt; setOpacity(helm, Math.max(0, .7 * (1 - fade / .4))); if (fade > .4) return false; }
        else setOpacity(helm, Math.min(.7, e.t * 3) * (e.t > 7.6 ? (8 - e.t) / .4 : 1));
      }), 8.2);
      const off = core.on((ev) => {
        if (ev.type === 'cleanup' && ev.cast === c) { off(); return; }
        if (ev.type !== 'strike' || !ev.cast || ev.cast === c || ev.cast.id === c.id || ent.dead) return;
        if (state === 'wait' && c.t > .2) { state = 'queued'; src = ev.cast; t0 = g.time || 0; }
        if (state === 'queued' && ev.cast === src && (g.time || 0) - t0 < .06 && echo.length < 6 && !echo.some((x) => x.e === ev.e)) echo.push({ e: ev.e, mul: ev.mul });
      });
      function fire() {
        const k = c.k * dmgMulOf(SKILLS[c.id]) || 1;
        for (const { e, mul } of echo) {
          if (e.dead) continue;
          const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
          const ghost = c.kit.afterimage(p.rig, { color: '#bfe8ff', op: .55, life: .4 });
          if (ghost?.obj) ghost.obj.position.set(e.pos.x - dx / d * 1.1, p.pos.y, e.pos.z - dz / d * 1.1);
          core.strike(c, e, .7 * mul / k, { heavy: true, from: p.pos });
          c.kit.flash(chest(e), { color: '#bfe8ff', r: 1.2, life: .18 });
        }
        if (echo.length) play('sv4_019_echo');
      }
      runStd(c, { buffAt: .3, buff(c) { c.kit.runes(p.pos, { n: 4, r: .8, color: '#9ad8ff', life: .7, rise: 1.4, seed: 5 }); } });
    },
    sfx: {
      sv4_019_call: { rv: .6, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 220], [.5, 330]], a: .1, d: .4, v: .07 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 600], [.5, 1600]], a: .15, d: .35, v: .12 }); } },
      sv4_019_echo: { rv: .7, f(A, t) { A.metal(t, 1180, [1, 2.7, 4.1], [.35, .18, .08], [.6, .4, .25], .09); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1800], [.3, 5000]], a: .005, d: .3, v: .18 }); } },
    },
  },

  // ---- Bronze Tribunal (STRIKE): where she points, three bronze spears hang in the air on three sides and drive down one after
  // another into the same spot; the foes there are pinned for a moment
  'SKL-020': {
    e: { tgt: 'point', range: 8, radius: 1.8, cap: 4, los: true, tele: true, anim: 'prophecy', dur: .9, el: 'earth', tags: ['physical', 'aoe', 'spear'],
      hits: [{ at: .55, beu: 1.4 }, { at: .67, beu: 1.4 }, { at: .79, beu: 1.7, heavy: true }], cc: [{ k: 'root', dur: 1, elite: .5, boss: 0 }], cost: 48,
      desc: L('שלוש חניתות ארד מרחפות משלושה צדדים מעל המקום שבחרת וננעצות בו בזו אחר זו (עד 4 אויבים). האויבים שם מרותקים לרגע.', 'Three bronze spears hang on three sides over the spot you choose and drive into it one after another (4 foes at most). The foes there are pinned for a moment.', 'Tres lanzas de bronce flotan a tres lados sobre el lugar que eliges y se clavan en él una tras otra (4 enemigos como máximo). Los enemigos allí quedan clavados un instante.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_020_summon', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 1.8, life, color: '#e0a848' }); },
        windup(c) {
          c.at(.02, null, () => {
            const P = c.point || at(p, p.facing, 6, 0), gy = g.world?.ground?.(P.x, P.z) ?? P.y, f = p.facing, hits = [.55, .67, .79];
            [f + PI * .5, f - PI * .5, f + PI].forEach((a, i) => {
              const sp = voxel(SPEAR, SPEAR_PAL, { px: .1, depth: 2, outline: false }), hold = new THREE.Group(); sp.rotation.y = -PI / 2; hold.add(sp);
              const sx = P.x + Math.sin(a) * 3.2, sz = P.z + Math.cos(a) * 3.2, sy = gy + 3.2, T = hits[i], end = { x: P.x + Math.sin(a) * .5, y: gy + .55, z: P.z + Math.cos(a) * .5 };
              hold.position.set(sx, sy, sz); hold.lookAt(P.x, gy, P.z);
              c.kit.add(hold, 1.9, (e) => {
                const t = e.t, fly = Math.max(0, Math.min(1, (t - (T - .14)) / .12));
                if (fly <= 0) { hold.position.set(sx, sy + Math.sin(t * 9 + i) * .05, sz); setOpacity(sp, Math.min(1, t / .15)); return; }
                const q = fly * fly; hold.position.set(sx + (end.x - sx) * q, sy + (end.y - sy) * q, sz + (end.z - sz) * q);
                if (t > 1.5) setOpacity(sp, Math.max(0, (1.9 - t) / .4));
              });
            });
          });
        },
        impact(c, h, ctr, foes, i) {
          const P = { x: ctr.x, y: g.world?.ground?.(ctr.x, ctr.z) ?? ctr.y, z: ctr.z };
          c.kit.flash({ x: P.x, y: P.y + .5, z: P.z }, { color: '#ffd890', r: 1 + i * .35, life: .16 });
          sparks(g, { x: P.x, y: P.y + .3, z: P.z }, 5 + i * 3, { colors: ['#8a6a4a', '#c8a878', '#ffd890'], speed: 3, gravity: 9, life: .55, size: .1 });
          if (i === 2 || h.beu > 1.5) { c.kit.groundMark(P, { kind: 'sigil', r: 1.9, color: '#e0a848', life: 1.6, grow: .25 }); g.shake?.(.2); }
          for (const e of foes) c.kit.flash(chest(e), { color: '#ffe0a0', r: .8, life: .14 });
          play('sv4_020_stab', .75 + (h.beu > 1.5 ? .25 : 0));
        },
      });
    },
    sfx: {
      sv4_020_summon: { rv: .4, f(A, t) { A.metal(t, 520, [1, 1.5, 2.25], [.12, .08, .05], [.7, .5, .3], .05); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [.5, 1400]], a: .2, d: .3, v: .12 }); } },
      sv4_020_stab: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3000], [.06, 900]], a: .002, d: .06, v: .3 }); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 700, d: .14, v: .7 }); A.metal(t + .02, 760, [1, 2.4], [.25, .1], [.25, .15], .06); } },
    },
  },

  // ---- Banner of Ash (BUFF, an area): she plants a torn war banner; for 12 s, every 2 s, she and the allies within 6 m of it
  // strike 12% harder and take 8% less damage
  'SKL-021': {
    e: { tgt: 'self', anim: 'quake', pv: 2, dur: .7, el: 'fire', tags: ['buff', 'party', 'zone'], cost: 56, cd: 40,
      desc: L('נעיצת דגל קרב קרוע לידך ל-12 שניות: כל מי שבחבורה בטווח 6 מטרים ממנו (גם אתה) מכה חזק יותר ב-12% ומקבל פחות נזק ב-8%.', 'You plant a torn war banner beside you for 12 s: everyone of your side within 6 m of it (you too) strikes 12% harder and takes 8% less damage.', 'Clavas un estandarte de guerra roto a tu lado durante 12 s: todos los de tu bando a 6 m de él (tú también) golpean un 12 % más fuerte y reciben un 8 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_021_unfurl', .8);
      runStd(c, {});
      c.at(.32, 'launch', () => {
        const B = at(p, p.facing + .6, .9, 0), gy = g.world?.ground?.(B.x, B.z) ?? p.pos.y, ban = voxel(BANNER, BANNER_PAL, { px: .13, depth: 1 });
        const pos = { x: B.x, y: gy, z: B.z }, f = p.facing;
        c.kit.wall(pos, { color: '#ff8a3a', r0: .3, r1: 6, h: .5, layers: 2, life: .5 });
        c.kit.groundMark(pos, { kind: 'crack', r: 1.2, color: '#5a5048', life: 2 });
        lasting(c, c.kit.groundMark(pos, { kind: 'sigil', r: 6, color: '#c86a3a', life: 12, grow: .03, opacity: .32, fade: .06 }), 12);
        g.shake?.(.15); play('sv4_021_plant');
        let acc = 2, n = 0;
        lasting(c, c.kit.add(ban, 12, (e, k, dt) => {
          const rise = Math.min(1, e.t / .15); ban.position.set(pos.x, pos.y + 1.05 - (1 - rise) * 1.6, pos.z); ban.rotation.set(0, f + .9 + Math.sin(e.t * 1.7) * .25, Math.sin(e.t * 2.3) * .03);
          if (e.t > 11.5) setOpacity(ban, Math.max(0, (12 - e.t) / .5));
          if ((acc += dt) < 2 || e.t > 11.8) return; acc = 0; n++;
          const A = g.mageAllies; if (A) A.many(A.list({ r: 6, at: pos }), { k: 'buff', id: 'sv4_ashbanner', power: .12, guard: .08, time: 2.3, color: '#ff8a3a', label: n === 1 ? L('דגל האפר', 'Banner of Ash') : null });
          c.kit.shock(pos, { color: '#ff9a4a', r0: .5, r1: 6, life: .6, opacity: .7 });
          g.fx?.spawn?.(new THREE.Vector3(pos.x, pos.y + 2, pos.z), 6, { colors: ['#ff8a2a', '#ffd24a', '#5a5048'], speed: .8, gravity: -1.5, life: 1.1, size: .09 });
        }), 12);
      });
    },
    sfx: {
      sv4_021_unfurl: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: .8, fc: [[0, 400], [.3, 1100]], a: .05, d: .25, v: .25 }); } },
      sv4_021_plant: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 90], [.25, 40]], a: .002, d: .3, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .3, v: .7 }); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 196], [.5, 196]], a: .05, d: .5, v: .05, filt: ['lowpass', 1100] }); } },
    },
  },

  // ---- Hammerfall (AOE): she leaps onto a spot; where she lands a ring of force throws light foes up, then a wider ring of
  // dust rolls out and strikes again
  'SKL-022': {
    e: { tgt: 'leap', move: 6, range: 6, radius: 3.2, cap: 8, los: true, tele: true, anim: 'slam', pv: 3, dur: 1, el: 'earth', tags: ['physical', 'aoe', 'leap', 'heavy'],
      hits: [{ at: .6, phase: 'land', beu: 3.0, r: 3.2, cap: 8, heavy: true }, { at: .82, beu: .9, r: 5.2, cap: 10 }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 57,
      desc: L('קפיצה של עד 6 מטרים אל המקום שבחרת: בנחיתה טבעת כוח מעיפה אויבים קלים באוויר (עד 8), ואחריה טבעת אבק רחבה יותר מכה שוב.', 'A leap of up to 6 m onto the spot you choose: as you land a ring of force throws light foes into the air (8 at most), then a wider ring of dust strikes again.', 'Un salto de hasta 6 m al lugar que eliges: al caer, un anillo de fuerza lanza por el aire a los enemigos ligeros (8 como máximo) y luego un anillo de polvo más amplio golpea otra vez.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_022_jump', .9);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.2, life, color: '#ffb050' }); },
        dashStart(c) { c.kit.afterimage(p.rig, { color: '#e0a850', op: .45, life: .35 }); c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + 1 + (p.lift || 0), z: p.pos.z }), { color: '#ffb050', size: .16, life: .35, dur: .5, every: .02 }); },
        land(c, pos) {
          c.kit.wall(pos, { color: '#ffcf70', r0: .5, r1: 3.6, h: 1.1, layers: 3, life: .4 });
          c.kit.flash({ x: pos.x, y: pos.y + .6, z: pos.z }, { color: '#fff0c0', r: 2.6, life: .2 });
          c.kit.groundMark(pos, { kind: 'crack', r: 3.2, color: '#c8904a', life: 2.2, grow: .08 });
          sparks(g, { x: pos.x, y: pos.y + .3, z: pos.z }, 20, { colors: ['#8a6a4a', '#c8a878', '#5a4a3a'], speed: 5, gravity: 12, life: 1, size: .16 });
          g.shake?.(.45); g.hitstop?.(.06); play('sv4_022_land');
        },
        impact(c, h, ctr, foes) {
          if (h.phase === 'land') { for (const e of foes) c.kit.flash(chest(e), { color: '#ffe0a0', r: 1, life: .16 }); return; }
          c.kit.shock(p.pos, { color: '#b89a70', r0: 2.5, r1: 5.4, life: .45 });
          c.kit.wall(p.pos, { color: '#c8a878', r0: 2.5, r1: 5.4, h: .35, layers: 2, life: .45 });
          play('sv4_022_roll', .8);
        },
      });
    },
    sfx: {
      sv4_022_jump: { rv: .15, f(A, t) { A.nz(t + .08, { type: 'bandpass', q: 1, fc: [[0, 400], [.4, 1400]], a: .05, d: .35, v: .25 }); } },
      sv4_022_land: { rv: .55, f(A, t) { A.tone(t, { fc: [[0, 80], [.4, 30]], a: .002, d: .45, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .4, v: 1 }); A.metal(t, 330, [1, 2.2, 3.4], [.3, .2, .1], [.6, .4, .3], .08); A.crk(t + .02, .35, [100, 15], .35, 1800); } },
      sv4_022_roll: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 120]], a: .02, d: .45, v: .6 }); } },
    },
  },

  // ---- Vital Forge (BUFF): a forge's coals glow at her feet for 10 s; each second she heals, more for every second she stands
  // her ground (from 1% of her health up to 2.5%); moving cools it back
  'SKL-023': {
    e: { tgt: 'self', anim: 'heal', pv: 4, dur: .6, el: 'fire', tags: ['buff', 'heal', 'regen'], buff: { dur: 10, group: 'forge', rank: 1 }, cost: 50, cd: 30,
      desc: L('גחלי כור נדלקות מתחת לרגליים ל-10 שניות: בכל שנייה מתרפאים, ויותר על כל שנייה של עמידה במקום (מ-1% מהבריאות ועד 2.5%). תזוזה מצננת את הכור.', 'A forge\'s coals glow at your feet for 10 s: each second you heal, more for every second you stand your ground (from 1% of your health up to 2.5%). Moving cools the forge.', 'Las brasas de una fragua brillan a tus pies durante 10 s: cada segundo te curas, más por cada segundo que te mantienes quieto en el sitio (del 1 % de tu salud hasta el 2,5 %). Moverte enfría la fragua.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_023_bellows', .8);
      runStd(c, { buffAt: .3, buff(c) {
        c.kit.flash({ x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }, { color: '#ffb050', r: 1.2, life: .2 });
        let acc = 0, still = 0, heat = 0; const last = { x: p.pos.x, z: p.pos.z };
        const coals = c.kit.groundMark(p.pos, { kind: 'sigil', r: 1, color: '#ff7a2a', life: 10, grow: .02, fade: .05 });
        lasting(c, stick(coals, p, .045), 10);
        const base = coals.upd;
        coals.upd = (e, k, dt) => {
          const r = base(e, k, dt); heat += ((still ? Math.min(1, still / 3) : 0) - heat) * Math.min(1, dt * 4);
          const s = 2 * (.8 + heat * .7); coals.obj.scale.set(s, s, 1); coals.obj.material.opacity *= .55 + heat * .45;
          if ((acc += dt) >= 1) {
            acc = 0; const H = g.hero, moved = flat(p.pos, last) > .3; last.x = p.pos.x; last.z = p.pos.z; still = moved ? 0 : still + 1;
            if (H && !p.dead) {
              const pct = Math.min(.025, .01 + .005 * still), add = H.maxHp * pct, room = H.maxHp - H.hp;
              H.hp = Math.min(H.maxHp, H.hp + add); if (room > 0) g.floatAt?.(p.pos, Math.max(1, Math.round(Math.min(add, room))), 'heal', 2.2);
              g.fx?.spawn?.(new THREE.Vector3(p.pos.x, p.pos.y + .3, p.pos.z), 3 + still * 2, { colors: ['#ff8a2a', '#ffd24a', '#ffffff'], speed: 1, gravity: -3, life: .7, size: .08 });
              if (still >= 2) play('sv4_023_pulse', .4 + still * .08);
            }
          }
          return r;
        };
      } });
    },
    sfx: {
      sv4_023_bellows: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 300], [.3, 900]], a: .12, d: .2, v: .35 }); A.crinkle(t + .2, .4, .2, 2200, .8); } },
      sv4_023_pulse: { rv: .3, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 260], [.2, 330]], a: .02, d: .22, v: .06 }); A.crinkle(t, .2, .15, 2600, .8); } },
    },
  },

  // ---- Colossus Heart (ULTIMATE): a titan's heart wakes in her chest; a towering bronze cuirass closes round her: 6 s of
  // titan armour (35% less damage and a shell of 15% of her health); the heart beats faster, a warning ring closes in, and it
  // bursts round her (stunning those it strikes)
  'SKL-024': {
    e: { tgt: 'around', radius: 5.5, cap: 10, los: true, anim: 'ult', pv: 2, dur: 1.2, el: 'fire', tags: ['physical', 'aoe', 'ultimate', 'defense'], ult: true,
      hits: [{ at: .45, beu: .6, r: 3 }, { at: 6, beu: 3.8, heavy: true }], cc: [{ k: 'push', amt: 2, elite: .5, boss: 0 }], cost: 250, cd: 100,
      desc: L('לב של טיטאן מתעורר: 6 שניות של שריון טיטאן (35% פחות נזק ומגן של 15% מהבריאות), ובסופן הלב מתפוצץ סביבך ומהמם את מי שנפגע.', 'A titan\'s heart wakes in you: 6 s of titan armour (35% less damage and a shell of 15% of your health), then the heart bursts round you and stuns those it strikes.', 'Despierta en ti un corazón de titán: 6 s de armadura de titán (un 35 % menos de daño y un escudo del 15 % de tu salud); después el corazón estalla a tu alrededor y aturde a quienes golpea.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_024_wake', 1);
      const plate = voxel(CUIRASS, CUIRASS_PAL, { px: .2, depth: 2, outline: false, opacity: .5 });
      lasting(c, c.kit.add(plate, 5.98, (e) => {
        const t = e.t, q = Math.min(1, t / .45), P = at(p, p.facing, .15, 1.35 + (1 - ease(q)) * 1.2); plate.position.set(P.x, P.y, P.z); plate.rotation.set(0, p.facing, 0);
        const beat = t > .45 ? Math.max(0, 1 - ((t * (1 + t * .35)) % 1) * 4) : 0, s = .7 + ease(q) * .3 + beat * .04; plate.scale.set(s, s, s);
        setOpacity(plate, Math.min(.55, t * 2) + beat * .25);
      }), 6.4);
      lasting(c, c.kit.core({ x: p.pos.x, y: p.pos.y + 1.3, z: p.pos.z }, { color: '#ff5a2a', r: .2, life: 6.05, upd: (e) => {
        const t = e.t, beat = Math.max(0, 1 - ((t * (1 + t * .35)) % 1) * 4), P = at(p, p.facing, .45, 1.35); e.obj.position.set(P.x, P.y, P.z); e.obj.scale.setScalar(1 + beat * .8 + t * .08);
      } }), 6.4);
      // the heartbeats, faster toward the burst
      { let tb = .5; for (let i = 0; i < 12 && tb < 5.8; i++) { const at0 = tb; c.at(at0, null, () => play('sv4_024_beat', .5 + at0 * .08)); tb += Math.max(.32, 1 - tb * .12); } }
      c.at(.38, 'launch', () => {
        c.core.buff(c, { guard: .35, dur: 6, group: 'colossus', rank: 3 }, L('לב הקולוסוס', 'Colossus Heart'));
        shield(g, { pct: .15, time: 6 });
        c.kit.wall(p.pos, { color: '#ff7a3a', r0: .4, r1: 3, h: 1.6, layers: 3, life: .4 }); g.shake?.(.25);
      });
      c.at(5, null, () => { lasting(c, stick(c.kit.telegraph(p.pos, { r: 5.5, life: .98, color: '#ff4a1a' }), p, .06), 1.2); play('sv4_024_rise', .9); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          if (h.beu < 1) { c.kit.shock(p.pos, { color: '#ff9a4a', r0: .4, r1: 3, life: .3 }); return; }
          for (const e of foes) c.core.cc(c, e, { k: 'stun', dur: 1.2, elite: .5, boss: 0 });
          const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          c.kit.wall(P, { color: '#ffd090', r0: .8, r1: 6.5, h: 1.8, layers: 3, life: .55 });
          c.kit.flash({ x: P.x, y: P.y + 1.4, z: P.z }, { color: '#fff0d0', r: 5.5, life: .3 });
          c.kit.groundMark(P, { kind: 'crack', r: 4.4, color: '#ff8a3a', life: 2.6 });
          sparks(g, { x: P.x, y: P.y + 1.3, z: P.z }, 26, { colors: ['#e0a848', '#a06a28', '#ff7a2a'], speed: 7, gravity: 9, life: 1.1, size: .16 }); // (the cuirass's shards)
          for (const e of foes) c.kit.flash(chest(e, 1.2), { color: '#ffe0a0', r: 1.1, life: .2 });
          g.flash?.(.12, '#ffd0a0'); g.shake?.(.55); g.hitstop?.(.08); play('sv4_024_burst');
        },
      });
    },
    sfx: {
      sv4_024_wake: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.6, 82]], a: .1, d: .6, v: .14, filt: ['lowpass', 500] }); A.metal(t + .35, 220, [1, 2.01, 3.1], [.4, .25, .1], [1, .6, .4], .1); } },
      sv4_024_beat: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 70], [.1, 40]], a: .002, d: .12, v: .7 }); A.tone(t + .13, { fc: [[0, 60], [.1, 35]], a: .002, d: .1, v: .45 }); } },
      sv4_024_rise: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 300], [1, 2400]], a: .8, d: .2, v: .25 }); } },
      sv4_024_burst: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 90], [.5, 28]], a: .002, d: .55, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .5, v: 1 }); A.metal(t, 440, [1, 1.5, 2.3, 3.4], [.5, .35, .25, .12], [1.2, .9, .6, .4], .13); A.crk(t + .03, .4, [120, 15], .35, 2000); } },
    },
  },
};
