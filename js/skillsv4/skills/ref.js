// SKILLS V4, batch 0: the REFERENCE skills, authored complete (data, pose, VFX, SFX; the icon is the sheet's), the recipe the
// batch files (b01.js ... b10.js) copy: docs/skills-rework.md "Skills v4". One of each category from the warrior's jobs 1-2,
// the tutorial's Salmon Toss, the wizard's Mana Bloom (the warrior has no HEAL skill) and Chthonic Crocodile.
//   SKL-000 Salmon Toss (tutorial, STRIKE)   SKL-001 Bronze Cut (STRIKE)        SKL-012 Bronze Cyclone (AOE)
//   SKL-003 War Breath (BUFF)                SKL-010 Aegis Crack (DEBUFF)       SKL-006 Groundhook (CONTROL: pull)
//   SKL-015 Guardian's Debt (GUARD: absorb shield + redirect)                   SKL-009 Phalanx Rush (MOBILITY)
//   SKL-016 Spartan Eclipse (ULTIMATE)       SKL-126 Mana Bloom (party heal + mana)    SKL-192 Chthonic Crocodile (AOE)
//
// An entry: SKL id -> { e, run(c), sfx }
//   e    the cast's data in skillcat.js's catalog format (skillstd.js runs it): tgt, range / radius / arc / width / move, cap,
//        anim (a pose of skillcat.js POSES), dur, hits [{ at, beu, n, every, travel, heavy, once }], cc, buff, tags, el, and
//        the job tables' cost (mana = jobt1data.js manaFor(cost, level, tier), halved by skillrules.js) and cd (WRITTEN, before
//        skillrules.js: an attack reads 0, a blessing x.8; decisions.js FIXED_CD / MOBILITY_CD are read as they are).
//        beu is the JOB TABLES' unit (jobt1data.js: x tierK(level, tier) x JOB_MUL[job], then x.8 on an attack, skillrules.js).
//        desc {he, en, es}: player text (Hebrew neutral toward the player). The name comes from the manifest (names.js).
//   run  fills the cast's timeline: runStd(c, hooks) with the look and sound; everything it shows is a kit piece owned by the
//        cast (skillkit.js), so a cancelled cast leaves nothing behind
//   sfx  { name: audio.js def }: registered with addSfx when the switch installs v4
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { shield, partyHeal, debt, pull } from '../prims.js';
import { fl, lightProp, slash, thrust, rays } from '../vfx.js';

const PI = Math.PI;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });

// ------------------------------------------------------------------------------------------------ voxel masks (cached geometry)
// an Atlantic salmon seen from the side, nose to +x: silver-pink belly, blue-green back, dark spots, a forked tail
const SALMON = [
  '..............GG.....',
  '.T.......GGGGGBBGG...',
  'TTT...GGGBBBBBBBBBGG.',
  '.TTGGBBdBBBBdBBBBBBGE',
  '..TTSSSSSSSSSSSSSSSSK',
  '.TTPPPPPPPPPPPPPPPPP.',
  'TTT..PPPPPPPPPPPPPP..',
  '.T......FF...FF......',
];
const SALMON_PAL = { G: '#3e7a78', B: '#5a9a96', d: '#1e3a3a', S: '#c8d4dc', P: '#f0b8b0', T: '#4a8a84', E: '#101418', K: '#e8e0d8', F: '#d89a90' };
// the crocodile's upper jaw, seen from the side, snout to +x: dark bronze-green hide, a row of bone teeth, a red eye
const JAW = [
  '..RR...............',
  '.HHHHHH............',
  'HHHHHHHHHHHHHHH....',
  'HMMMMMMMMMMMMMMMHH.',
  'HMMMMMMMMMMMMMMMMMH',
  'WW.WW.WW.WW.WW.WW..',
];
const JAW_PAL = { H: '#2e3a24', M: '#4a5a34', R: '#ff4a2a', W: '#f0e6c8' };
const LOWER = [
  'WW.WW.WW.WW.WW.WW..',
  'HMMMMMMMMMMMMMMMMH.',
  '.HHHHHHHHHHHHHHHH..',
];
// a bronze round shield, seen from the front
const SHIELD = [
  '...BBBBB...',
  '.BBYYYYYBB.',
  '.BYYDDDYYB.',
  'BYYDYYYDYYB',
  'BYDYYOYYDYB',
  'BYYDYYYDYYB',
  '.BYYDDDYYB.',
  '.BBYYYYYBB.',
  '...BBBBB...',
];
const SHIELD_PAL = { B: '#6a4218', Y: '#d8a048', D: '#8a5a20', O: '#fff0b0' };

// v4look B (Roy 17.11, "keep the line of the skills before v4"): the cuts' palettes (fx2d.js's hand-drawn cuts: light, colour,
// deep) and the eclipse's round masks (made once, at load)
const CUT_GOLD = { W: '#fff4d0', H: '#f0b050', E: '#4a2a0a' };
const CUT_HOOK = { W: '#ffe8b0', H: '#c89048', E: '#3a2410' };
const round = (N, rIn, rOut) => { const C = (N - 1) / 2, rows = []; for (let y = 0; y < N; y++) { let r = ''; for (let x = 0; x < N; x++) { const d = Math.hypot(x - C, y - C); r += d >= rIn && d <= rOut ? 'H' : '.'; } rows.push(r); } return rows; };
const DISC = round(15, 0, 7.2), CORONA = round(19, 7.6, 9.3);

// the crocodile's head: its two jaws (lightProp) in one group, pooled whole (a jaw stays in its head, so the head is what is reused)
const HEADS = [];
function crocHead() {
  for (const h of HEADS) if (!h.parent) return h;
  const up = lightProp('ref192up', JAW, '#8ab048', { px: .2, depth: 3 }), lo = lightProp('ref192lo', LOWER, '#8ab048', { px: .2, depth: 3 }), h = new THREE.Group();
  h.add(up, lo); h.userData.up = up; h.userData.lo = lo; h.userData.mats = [...up.userData.mats, ...lo.userData.mats];
  if (HEADS.length < 4) HEADS.push(h);
  return h;
}

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ---- Salmon Toss: a real salmon spun out of her hand, arcing over a short range, a wet slap and a splash
  'SKL-000': {
    e: { tgt: 'proj', range: 6, speed: 15, cap: 1, los: true, anim: 'throw', dur: .5, el: 'water', tags: ['physical', 'projectile', 'single'],
      hits: [{ at: .26, beu: 1.06, travel: true }], cost: 8, cd: 4, // (1.06 x .8 = the manifest's .85 of a basic blow; 4 s: decisions.js FIXED_CD)
      desc: L('זריקת סלמון אטלנטי אמיתי לטווח קצר-בינוני. נזק צנוע אך מורגש. הכישור הראשון של כל דמות.', 'Throw a real Atlantic salmon at short to medium range. Modest but noticeable damage. Every character\'s first skill.', 'Lanza un salmón atlántico de verdad a corta o media distancia. Daño modesto pero notable. La primera habilidad de todo personaje.') },
    run(c) {
      play('sv4_000_swing', .8);
      runStd(c, {
        launch(c, from) {
          const fish = voxel(SALMON, SALMON_PAL, { px: .05, depth: 2, outline: '#0e1a1a' }), grp = new THREE.Group(); grp.add(fish); fish.position.x = -.5;
          grp.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(grp, 1.2, (e) => { fish.rotation.z = Math.sin(e.t * 22) * .35; grp.position.y += Math.sin(Math.min(1, e.t / .4) * PI) * .012; });
          return ent;
        },
        fly(c, pos, dir) { if (Math.random() < .35) c.g.fx?.spawn?.(new THREE.Vector3(pos.x, pos.y, pos.z), 1, { colors: ['#bfe8ff', '#ffffff'], speed: .6, gravity: 6, life: .35, size: .07 }); void dir; },
        contact(c, P, foe) {
          const Y = foe ? foe.pos.y + 1 : P.y;
          c.kit.flash({ x: P.x, y: Y, z: P.z }, { color: '#bfe8ff', r: 1.1, life: .18 });
          c.kit.debris({ x: P.x, y: Y, z: P.z }, { n: 6, colors: ['#bfe8ff', '#ffffff', '#5a9a96'], size: .07, speed: 2.6, up: 3.5, life: .5 });
          c.kit.groundMark({ x: P.x, y: P.y, z: P.z }, { kind: 'venom', r: .6, color: '#7fc8e8', life: 1.1 }); // (v4look B: a splash of drops, not the dark scorch)
          play(foe ? 'sv4_000_slap' : 'sv4_000_splash'); if (foe) c.g.hitstop?.(.03);
        },
      });
    },
    sfx: {
      sv4_000_swing: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 700], [.18, 1500]], a: .02, d: .14, v: .3 }); } },
      sv4_000_slap: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3200], [.08, 700]], a: .001, d: .09, v: .9 }); A.tone(t, { fc: [[0, 210], [.08, 120]], d: .08, v: .3 }); A.crinkle(t + .02, .14, .25, 2400, 1.2); } },
      sv4_000_splash: { rv: .25, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, fc: [[0, 2200], [.25, 900]], a: .005, d: .25, v: .5 }); A.crinkle(t, .3, .3, 3000, 1); } },
    },
  },

  // ---- Bronze Cut (STRIKE): one short, sharp cut ahead; a bronze arc and sparks where it bites
  'SKL-001': {
    e: { fx2d: 'flare', tgt: 'melee', range: 2.8, arc: 1.3, cap: 1, los: true, anim: 'sweep', dur: .45, el: 'physical', tags: ['physical', 'single'],
      hits: [{ at: .2, beu: 1.6 }], cc: [{ k: 'stagger', dur: .3, elite: .5, boss: 0 }], cost: 14,
      desc: L('חיתוך קדמי קצר וחד באויב אחד. אויב רגיל מתנודד לרגע.', 'One short, sharp cut at a single foe ahead. An ordinary foe reels for a moment.', 'Un corte corto y preciso a un enemigo delante. Un enemigo normal se tambalea un instante.') },
    run(c) {
      play('sv4_001_whoosh', .9);
      const p = c.p;
      c.at(.12, null, () => c.kit.shock(at(p, p.facing, 1.3, 0), { color: '#e8b060', r0: .4, r1: 1.4, life: .2, y: p.pos.y + 1.05 }));
      c.at(.14, null, () => slash(c, at(p, p.facing, 1.2, 1.15), p.facing, { pal: CUT_GOLD, kind: 'cut', size: 4, thick: 1.25, roll: -.35, life: .24 })); // (v4look B: one short sharp bronze cut)
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0], P = tg ? { x: tg.pos.x, y: tg.pos.y, z: tg.pos.z } : at(p, p.facing, 1.8, 0);
          c.kit.impact(P, { color: '#ffcf70', r: 1.2, h: 1.05, chips: tg ? 4 : 0, chipColors: ['#ffcf70', '#a86a28'] });
          play(tg ? 'sv4_001_hit' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_001_whoosh: { rv: .08, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.6, fc: [[0, 900], [.12, 2600]], a: .01, d: .1, v: .32 }); } },
      sv4_001_hit: { rv: .2, f(A, t) { A.metal(t, 1180, [1, 2.7, 4.1], [.5, .25, .12], [.4, .25, .15], .1); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .1, v: .7 }); } },
      sv4_001_miss: { rv: .1, f(A, t) { A.nz(t, { type: 'highpass', f: 2400, d: .06, v: .15 }); } },
    },
  },

  // ---- Bronze Cyclone (AOE): she spins three times, a bronze ring tearing round her, a blow on everyone near each turn
  'SKL-012': {
    e: { fx2d: 'flare', tgt: 'around', radius: 3.2, cap: 8, los: true, anim: 'whirl', dur: .95, el: 'earth', tags: ['physical', 'aoe'],
      hits: [{ at: .22, beu: .8, n: 3, every: .22 }], cost: 30,
      desc: L('שלוש סיבובים מהירים: טבעת ארד נקרעת סביבך ופוגעת בכל אויב קרוב בכל סיבוב.', 'Three fast turns: a bronze ring tears round you and strikes every foe near you on each turn.', 'Tres giros rápidos: un anillo de bronce gira a tu alrededor y golpea a cada enemigo cercano en cada vuelta.') },
    run(c) {
      const p = c.p;
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          c.kit.wall(p.pos, { color: '#e0a850', r0: .6, r1: 3.2, h: .5, layers: 2, life: .3 });
          slash(c, at(p, p.facing + i * 2.1, 1.6, 1), p.facing + i * 2.1, { pal: CUT_GOLD, kind: 'cut', size: 5.2, ground: p.pos.y + .9, thick: .8, life: .22, mirror: true }); // (v4look B: each turn a bronze crescent sweeping round her, flat)
          if (i === 2) c.kit.groundMark(p.pos, { kind: 'gcrack', r: 2.4, color: '#c89048', life: 1.2 });
          for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ffd890', r: .8, life: .15 });
          play('sv4_012_spin', .7 + i * .15);
        },
      });
    },
    sfx: {
      sv4_012_spin: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [.18, 1400], [.22, 600]], a: .03, d: .2, v: .35 }); A.metal(t + .05, 880, [1, 2.4], [.2, .1], [.2, .1], .05); } },
    },
  },

  // ---- War Breath (BUFF): a deep breath; a gold war-light rises round her and her blows grow stronger for 10 s
  'SKL-003': {
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'fire', tags: ['buff'], buff: { power: .2, dur: 10, group: 'offense', rank: 1 }, cost: 26, cd: 20,
      desc: L('נשימת קרב עמוקה: כוח ההתקפה עולה ב-20% למשך 10 שניות.', 'A deep battle breath: your attack power rises by 20% for 10 s.', 'Un hondo aliento de guerra: tu poder de ataque sube un 20 % durante 10 s.') },
    run(c) {
      play('sv4_003_breath', .9);
      runStd(c, { buffAt: .3, buff(c) { c.kit.runes(c.p.pos, { n: 5, r: .9, color: '#ffb84a', life: .9, rise: 1.2 }); c.kit.wall(c.p.pos, { color: '#ff9a3a', r0: .3, r1: 1.4, h: 1, layers: 3, life: .5 }); play('sv4_003_roar', .8); } });
    },
    sfx: {
      sv4_003_breath: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 400], [.3, 900]], a: .15, d: .2, v: .25 }); } },
      sv4_003_roar: { rv: .35, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.3, 150]], a: .03, d: .35, v: .12, filt: ['lowpass', 900] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .3, v: .4 }); } },
    },
  },

  // ---- Aegis Crack (DEBUFF): a shield rim driven into the foe's guard; its armour cracks: it takes more damage for 6 s
  'SKL-010': {
    e: { fx2d: 'flare', tgt: 'melee', range: 2.7, arc: 1.2, cap: 1, los: true, anim: 'aegis', dur: .55, el: 'earth', tags: ['physical', 'single', 'sunder'],
      hits: [{ at: .24, beu: 1.9, heavy: true }], cc: [{ k: 'mark', dur: 6 }], cost: 22,
      desc: L('מכת שפת מגן שסודקת את השריון: האויב מקבל יותר נזק מכל מקור למשך 6 שניות.', 'A blow with the shield\'s rim that cracks the armour: the foe takes more damage from every source for 6 s.', 'Un golpe con el borde del escudo que agrieta la armadura: el enemigo recibe más daño de toda fuente durante 6 s.') },
    run(c) {
      const p = c.p;
      play('sv4_010_lift', .8);
      const s = lightProp('ref010', SHIELD, '#e8b060', { px: .09, depth: 2 }); // (v4look B: the shield rim in bronze light, pooled)
      c.kit.add(s, .45, (e) => { const q = Math.min(1, e.t / .22), P = at(p, p.facing, .6 + q * .9, 1.1); s.position.set(P.x, P.y, P.z); s.rotation.set(0, p.facing, 0); setOpacity(s, e.t < .3 ? 1 : Math.max(0, 1 - (e.t - .3) / .15)); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0]; if (!tg) return;
          const P = { x: tg.pos.x, y: tg.pos.y, z: tg.pos.z };
          c.kit.impact(P, { color: '#ffe08a', r: 1.4, h: 1.1, chips: 5, chipColors: ['#c8a050', '#6a4218'] });
          c.kit.groundMark(P, { kind: 'gcrack', r: .9, color: '#e0b070', life: 1.6 });
          play('sv4_010_crack'); c.g.hitstop?.(.05); c.g.shake?.(.12);
        },
      });
    },
    sfx: {
      sv4_010_lift: { rv: .1, f(A, t) { A.crinkle(t, .15, .25, 1800, 1.4); } },
      sv4_010_crack: { rv: .3, f(A, t) { A.metal(t, 520, [1, 2.2, 3.7], [.6, .3, .2], [.6, .4, .3], .12); A.crk(t, .2, [120, 20], .3, 2600); A.tone(t, { fc: [[0, 140], [.15, 60]], d: .15, v: .4 }); } },
    },
  },

  // ---- Groundhook (CONTROL): a bronze hook flung along the ground; it bites the foes in its line and drags them to her feet
  'SKL-006': {
    e: { fx2d: 'flare', tgt: 'line', range: 7, width: 1.6, cap: 4, los: true, anim: 'slam', dur: .6, el: 'earth', tags: ['physical', 'control', 'pull'],
      hits: [{ at: .3, beu: .6 }], cc: [{ k: 'root', dur: .6, elite: .5, boss: 0 }], cost: 18,
      desc: L('וו ארד נזרק לאורך הקרקע, ננעץ באויבים שבקו וגורר אותם אליך. הם נתקעים במקום לרגע.', 'A bronze hook flung along the ground bites the foes in its line and drags them to you. They are held in place for a moment.', 'Un garfio de bronce lanzado a ras de suelo muerde a los enemigos en su línea y los arrastra hacia ti. Quedan sujetos un instante.') },
    run(c) {
      const p = c.p, f = p.facing;
      play('sv4_006_throw', .8);
      c.kit.trail(() => { const q = Math.min(1, c.t / .3); return at(p, f, .5 + q * 6.5, .3); }, { color: '#c89048', size: .14, life: .35, dur: .45, every: .02 });
      thrust(c, at(p, f, .6, .4), f, { pal: CUT_HOOK, kind: 'lance', len: 4.2, life: .5, width: 1.1 }); // (v4look B: the hook's line flung along the ground)
      runStd(c, {
        impact(c, h, ctr, foes) {
          const to = at(p, p.facing, 1.2, 0);
          pull(c, foes, to, { amt: 5.5 });
          for (const e of foes) c.kit.flash({ x: e.pos.x, y: e.pos.y + .8, z: e.pos.z }, { color: '#e0b070', r: .9, life: .2 });
          c.kit.groundMark(at(p, p.facing, 3.5, 0), { kind: 'gcrack', r: 1.6, color: '#a87038', life: 1, rot: p.facing });
          play(foes.length ? 'sv4_006_drag' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_006_throw: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1800], [.3, 700]], a: .01, d: .3, v: .25 }); A.metal(t, 1500, [1, 2.9], [.2, .1], [.15, .1], .05); } },
      sv4_006_drag: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 500], [.4, 200]], a: .02, d: .4, v: .6 }); A.crk(t, .35, [60, 20], .25, 1500, 'bandpass'); } },
    },
  },

  // ---- Guardian's Debt (GUARD): she raises her shield over the party: a bronze shell absorbs blows for her, and for 8 s a
  // third of every blow her party near her takes is hers instead (prims.js shield + debt)
  'SKL-015': {
    e: { tgt: 'self', anim: 'fate', dur: .6, el: 'earth', tags: ['guard', 'shield', 'party'], buff: { guard: .15, dur: 8, group: 'defense', rank: 1 }, cost: 30, cd: 24,
      desc: L('מגן הארד מורם: מגן בולע נזק של 12% מהבריאות שלך (על הדמות בלבד), ובמשך 8 שניות שליש מכל מכה שחבר קרוב בחבורה סופג עובר אליך. בזמן הזה הנזק שאתה מקבל קטן ב-15%.', 'Your bronze shield is raised: a shell on you alone absorbs damage worth 12% of your health, and for 8 s a third of every blow a party member near you takes is yours instead. Meanwhile you take 15% less damage.', 'Alzas tu escudo de bronce: un caparazón solo sobre ti absorbe daño por el 12 % de tu salud y durante 8 s un tercio de cada golpe que recibe un miembro cercano del grupo pasa a ti. Mientras, recibes un 15 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_015_raise', .9);
      runStd(c, { buffAt: .28, buff(c) {
        shield(g, { pct: .12, time: 8 }); debt(g, { share: .33, time: 8, r: 10 });
        c.kit.groundMark(p.pos, { kind: 'shield', r: 2.2, color: '#e0a850', life: 1.2, grow: .3, rot: p.facing });
        c.kit.wall(p.pos, { color: '#ffe08a', r0: .5, r1: 10, h: .4, layers: 2, life: .6 });
        play('sv4_015_bond', .8);
      } });
    },
    sfx: {
      sv4_015_raise: { rv: .2, f(A, t) { A.metal(t, 440, [1, 2.01, 3.4], [.4, .25, .1], [.8, .5, .3], .1); } },
      sv4_015_bond: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.5, 440]], a: .05, d: .5, v: .08 }); A.tone(t + .06, { w: 'triangle', fc: [[0, 495], [.5, 660]], a: .05, d: .45, v: .05 }); } },
    },
  },

  // ---- Phalanx Rush (MOBILITY): behind her shield she rushes 8 m; the foes in the way are shoved aside, nobody is struck
  'SKL-009': {
    e: { tgt: 'dash', move: 8, width: 1.6, cap: 6, anim: 'dash', dur: .55, el: 'earth', tags: ['movement', 'mobility', 'shield'], iframes: .25, hits: [], cost: 24, cd: 4,
      desc: L('הסתערות של 8 מטרים מאחורי המגן. אויבים בדרך נהדפים הצידה, בלי נזק.', 'An 8 m rush behind your shield. Foes in the way are shoved aside, with no damage.', 'Una carga de 8 m tras tu escudo. Los enemigos del camino son apartados, sin daño.') },
    run(c) {
      const p = c.p, shoved = new Set();
      play('sv4_009_go', .9);
      runStd(c, {
        dashStart(c) { c.kit.afterimage(p.rig, { color: '#e0a850', op: .4, life: .3 }); },
        dashStep(c, pos) {
          if (Math.random() < .5) c.g.fx?.spawn?.(new THREE.Vector3(pos.x, pos.y + .15, pos.z), 1, { colors: ['#c8a878', '#8a7058'], speed: .8, gravity: 2, life: .4, size: .1 });
          for (const e of c.core.targets({ kind: 'circle', x: pos.x, z: pos.z, r: 1.2, cap: 6, los: false })) if (!shoved.has(e)) { shoved.add(e); c.core.cc(c, e, { k: 'push', amt: 2.2, side: true, elite: .5, boss: 0 }, pos); play('sv4_009_shove', .6); }
        },
        dashEnd(c, pos) { c.kit.shock(pos, { color: '#c8a878', r0: .3, r1: 1.4, life: .3 }); },
      });
    },
    sfx: {
      sv4_009_go: { rv: .1, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 900]], a: .02, d: .4, v: .5 }); } },
      sv4_009_shove: { rv: .2, f(A, t) { A.tone(t, { fc: [[0, 160], [.1, 70]], d: .1, v: .35 }); A.metal(t, 700, [1, 2.3], [.25, .1], [.2, .1], .06); } },
    },
  },

  // ---- Spartan Eclipse (ULTIMATE): a black bronze disc swallows the sun over her; it falls, then breaks in a blinding ring
  'SKL-016': {
    e: { tgt: 'around', radius: 5.5, cap: 10, los: true, tele: true, anim: 'ult', dur: 2.1, el: 'celestial', tags: ['physical', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: .95, beu: 1.0 }, { at: 1.5, beu: 2.0, heavy: true }], cc: [{ k: 'stun', dur: 1, elite: .5, boss: 0 }], cost: 250, cd: 90,
      desc: L('מגן ארד שחור מכסה את השמש: הוא נופל ומכה סביבך, ואז מתנפץ בטבעת אור מסנוורת שמהממת אויבים.', 'A black bronze shield covers the sun: it falls and strikes round you, then shatters in a blinding ring of light that stuns foes.', 'Un escudo de bronce negro cubre el sol: cae y golpea a tu alrededor, y luego estalla en un anillo de luz cegadora que aturde a los enemigos.') },
    run(c) {
      const p = c.p, g = c.g, top = { x: p.pos.x, y: p.pos.y + 6, z: p.pos.z };
      play('sv4_016_dark', 1);
      // v4look B: the eclipse as the old skills drew light: a smooth dark-bronze disc and its gold corona, falling together
      const disc = lightProp('ref016disc', DISC, '#4a3220', { px: .32, depth: 1.2, lift: -.1 }), cor = lightProp('ref016cor', CORONA, '#ffd24a', { px: .32, depth: .8 });
      for (const o of [disc, cor]) c.kit.add(o, 1.6, (e) => { const q = Math.min(1, e.t / .95); o.position.set(top.x, top.y - q * q * 5 + (o === cor ? .02 : 0), top.z); o.rotation.set(-PI / 2, 0, e.t * (o === cor ? -1.5 : 2)); setOpacity(o, e.t < 1.4 ? 1 : Math.max(0, 1 - (e.t - 1.4) / .2)); });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          if (h.beu < 2) { c.kit.wall(p.pos, { color: '#5a3a1a', r0: .5, r1: 5.5, h: .8, layers: 3, life: .45 }); c.kit.groundMark(p.pos, { kind: 'gcrack', r: 3.6, color: '#c89048', life: 2.4 }); play('sv4_016_fall'); g.shake?.(.35); return; }
          c.kit.wall(p.pos, { color: '#fff2c0', r0: .8, r1: 6.5, h: 1.4, layers: 3, life: .55 });
          fl(c, { x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z }, { color: '#fff6d8', r: 5, life: .3 }); // (with the foes' flashes: one run)
          c.kit.runes(p.pos, { n: 8, r: 4, color: '#ffd24a', life: 1, rise: .6, out: .3 });
          c.kit.runeRing(p.pos, { r: 6.5, life: .7, color: '#ffd24a', spin: 1.4 }); rays(c, { x: p.pos.x, y: p.pos.y + 1.8, z: p.pos.z }, { size: 5.5, n: 12 }); // (v4look B: the break's one big moment)
          for (const f of foes) fl(c, { x: f.pos.x, y: f.pos.y + 1.2, z: f.pos.z }, { color: '#ffe9a0', r: 1.1, life: .2 }); // (under the HP plates: one draw for all, vfx.js fl)
          g.flash?.(.12, '#fff2c0'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_016_burst');
          void i; void ctr;
        },
      });
    },
    sfx: {
      sv4_016_dark: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.9, 42]], a: .2, d: .8, v: .14, filt: ['lowpass', 400] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 250, a: .3, d: .7, v: .4 }); } },
      sv4_016_fall: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 90], [.3, 35]], a: .002, d: .35, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .35, v: .9 }); A.crk(t, .3, [90, 10], .3, 1800); } },
      sv4_016_burst: { rv: .6, f(A, t) { A.metal(t, 660, [1, 1.5, 2.25, 3.4], [.5, .35, .25, .15], [1.2, .9, .6, .4], .14); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1200], [.5, 4000]], a: .003, d: .5, v: .5 }); } },
    },
  },

  // ---- Mana Bloom (the wizard's job 1, shared by both callings: decisions.js DESIGN): a lotus of light opens at her feet; she
  // and the allies near her heal a little over 4 s, and her mana flows back
  'SKL-126': {
    e: { tgt: 'self', anim: 'heal', dur: .6, el: 'water', tags: ['heal', 'party', 'magic'], heal: { party: true }, cost: 20, cd: 18,
      desc: L('לוטוס של אור נפתח מתחת לרגליים: אתה והחברים הקרובים מתרפאים ב-12% מהבריאות במשך 4 שניות, ו-10% מהמאנה חוזרת אליך.', 'A lotus of light opens at your feet: you and the allies near you heal 12% of your health over 4 s, and 10% of your mana flows back.', 'Un loto de luz se abre a tus pies: tú y los aliados cercanos curáis un 12 % de la salud en 4 s, y recuperas un 10 % de maná.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_126_bloom', .9);
      runStd(c, {}); // (the pose and the cast's length; a heal with no pct of its own has no buff step there: its own moment below)
      c.at(.25, 'launch', () => {
        partyHeal(g, { pct: .12, time: 4, every: 1, r: 10, mana: .1, manaTime: 2 });
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 1.8, color: '#8affd0', life: 2, grow: .4 });
        c.kit.runes(p.pos, { n: 6, r: 1.1, color: '#6ab8ff', life: 1.4, rise: 1.4, spin: 1.2 });
        c.kit.wall(p.pos, { color: '#8affa0', r0: .4, r1: 10, h: .3, layers: 2, life: .7 });
      });
    },
    sfx: {
      sv4_126_bloom: { rv: .5, f(A, t) { for (const [i, f] of [523, 659, 784, 1047].entries()) A.tone(t + i * .07, { w: 'sine', f, a: .02, d: .5, v: .05 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 3000], [.6, 6000]], a: .1, d: .5, v: .06 }); } },
    },
  },

  // ---- Chthonic Crocodile (AOE, decisions.js PROPOSED): the ground cracks in a ring where she points; a crocodile of the
  // underworld erupts from it and bites every foe inside once (at most 8), throwing the light ones up
  'SKL-192': {
    e: { tgt: 'point', range: 9, radius: 3.5, cap: 8, los: true, tele: true, anim: 'summon', dur: 1.4, el: 'underworld', tags: ['physical', 'aoe', 'summon'],
      hits: [{ at: .75, beu: 5.0, heavy: true, once: 'cast' }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 52,
      desc: L('הקרקע נסדקת במעגל במקום שבחרת: תנין מהעולם התחתון פורץ ממנה ונושך פעם אחת כל אויב בתוך המעגל (עד 8).', 'The ground cracks in a ring where you choose: a crocodile of the underworld erupts from it and bites every foe inside once (8 at most).', 'El suelo se agrieta en un círculo donde eliges: un cocodrilo del inframundo surge de él y muerde una vez a cada enemigo dentro (8 como máximo).') },
    run(c) {
      const g = c.g;
      play('sv4_192_rumble', .9);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.5, life, color: '#ff5a2a' }); c.kit.groundMark(pt, { kind: 'gcrack', r: 3.2, color: '#ff5a2a', life: 2.2, grow: .5 }); },
        impact(c, h, ctr, foes) {
          const P = { x: ctr.x, y: g.world?.ground?.(ctr.x, ctr.z) ?? ctr.y, z: ctr.z }, f = Math.atan2(c.p.pos.x - P.x, c.p.pos.z - P.z);
          const head = crocHead(), { up, lo } = head.userData; // (v4look B: the jaws in underworld light, one pooled head)
          up.position.set(-1.8, .25, 0); lo.position.set(-1.8, -.65, 0); up.rotation.set(0, 0, 0); lo.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0); setOpacity(head, 1); head.position.set(P.x, P.y - 1.5, P.z); head.rotation.y = f - PI / 2;
          c.kit.add(head, .9, (e) => { const t = e.t, rise = t < .18 ? t / .18 : t < .6 ? 1 : Math.max(0, 1 - (t - .6) / .3); head.position.y = P.y - 1.5 + rise * 2.1; up.rotation.z = t < .12 ? .7 : Math.max(0, .7 - (t - .12) * 9); lo.rotation.z = -up.rotation.z * .6; });
          c.kit.debris({ x: P.x, y: P.y + .3, z: P.z }, { n: 10, colors: ['#5a3a24', '#8a5a34', '#2a1a10'], size: .2, speed: 4.5, up: 7, life: 1.1 });
          c.kit.wall(P, { color: '#ff6a3a', r0: .6, r1: 3.6, h: .6, layers: 2, life: .4 });
          for (const e of foes) c.kit.flash({ x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }, { color: '#ffb08a', r: 1, life: .18 });
          g.shake?.(.45); g.hitstop?.(.06); play('sv4_192_bite');
        },
      });
    },
    sfx: {
      sv4_192_rumble: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 120], [.7, 380]], a: .2, d: .5, v: .7 }); A.crk(t + .2, .5, [20, 80], .25, 900, 'bandpass'); } },
      sv4_192_bite: { rv: .35, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .3, v: 1 }); A.tone(t, { fc: [[0, 120], [.25, 45]], a: .002, d: .3, v: .7 }); A.crk(t + .02, .12, 400, .5, 3000); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 180], [.3, 90]], a: .01, d: .3, v: .1, filt: ['lowpass', 1200] }); } },
    },
  },
};
