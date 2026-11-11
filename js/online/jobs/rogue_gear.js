// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 6.6, 16.3, 18.2): the rogue's own set and the pieces of her
// later tiers, ONLINE ONLY (rogue.js installs it; nothing in the campaign registers or reads any of it).
//   set_nightthief  "Cloak of the Night Thief" (rogue, level 40, 6.6): stealth +0.5/1/1.5/2 s, ambush +5/10/15/20%, LUK
//                   +5/10/15/20 (counted in evasion) at 2/3/4/5 pieces. Its pieces: hood, body, boots, dagger, pair of blades,
//                   charm (the charm counts in the off hand beside a dagger; a pair holds both hands: two). Sold by Sinon in the
//                   den (16.3) and dropped by monsters of its levels (catalog.js rollItem: the sets' bases, 40-149)
//   the tier gifts  (18.2 "a starter item at every advancement") beside jobarms.js's dagger of the tier's level: job 2 the set's
//                   hood, job 3 a pair of blades (Heads of the Hydra needs one), job 4 a charm, job 5 a pair of its level
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SETS, SET_BY, SET_PASSIVES, BASES, BASE_IDS, CATS, makeId, resolve, setCounts, setStage, retirePairs } from '../../catalog.js';
import { KIT } from '../../weapons.js';
import { OFF_MOUNTS } from '../../models.js';

export const NIGHTTHIEF = { stealth: [.5, 1, 1.5, 2], ambush: [.05, .1, .15, .2], luk: [5, 10, 15, 20] };
const LVL = 40, MAX = 149;
const PIECES = {
  helmet: L('ברדס גנב הלילה', "Night Thief's Hood"), body: L('גלימת גנב הלילה', "Night Thief's Cloak"), boots: L('נעלי גנב הלילה', "Night Thief's Soft Boots"),
  dagger: L('פגיון גנב הלילה', "Night Thief's Dagger"), rogPair: L('להבי גנב הלילה', "Night Thief's Blades"), charm: L('קמע גנב הלילה', "Night Thief's Charm"),
};
const DESC = L('בד שחור־סגול, עור רך שלא משמיע קול, ואבזמי כסף שלא מנצנצים.', 'Black-violet cloth, soft leather that makes no sound, and silver buckles that never glint.');
// the palette: a night version of the hunt's hide (its models are borrowed, below)
const PAL = { m: '#2a2238', mL: '#4a3e62', mD: '#120e1a', a: '#9a8ad0', aL: '#d8ccff', c: '#1e1828', l: '#140f1c', g: '#c04ad8' };
// the set's stage now (0: under two pieces; 1-4: two to five)
export const nightthiefStage = (hero) => { if (!hero || !SET_BY.nightthief) return 0; const n = setCounts(hero).counts.nightthief | 0; return n >= 2 ? setStage(SET_BY.nightthief, n) : 0; };

let done = false;
export function installRogueGear(g, ui = null) {
  if (!done) {
    done = true;
    const S = { id: 'nightthief', lvl: LVL, name: L('גלימת גנב הלילה', 'Cloak of the Night Thief'), family: null, motif: 'hide', job: 'rogue',
      theme: DESC, mat: L('בד לילה ועור רך', 'night cloth and soft leather'), pal: PAL, trail: ['#d8ccff', '#4a3e62'],
      prof: { power: 1, atkSpeed: 1.2, crit: 1.3, defense: .7 }, tilt: { crit: 1.05 } };
    SETS.push(S); S.index = SETS.length - 1; SET_BY.nightthief = S;
    const pc = (v) => `${+(v * 100).toFixed(1)}%`;
    SET_PASSIVES.nightthief = { name: L('צעדי הלילה', 'Night Steps'), kind: 'nightthief', v: { stealth: NIGHTTHIEF.stealth, ambush: NIGHTTHIEF.ambush, luk: NIGHTTHIEF.luk }, icd: 0,
      text: (s, v) => L(`התגנבות ארוכה ב־${v.stealth[s]} ש׳, מארב +${pc(v.ambush[s])}, ו־${v.luk[s]} LUK (נספר בהתחמקות).`, `Stealth ${v.stealth[s]} s longer, ambush +${pc(v.ambush[s])}, and +${v.luk[s]} LUK (counted in evasion).`) };
    for (const [cat, name] of Object.entries(PIECES)) {
      const id = 'set_nightthief_' + cat; if (BASES[id] || !CATS[cat]) continue;
      BASES[id] = { id, kind: 'set', setId: 'nightthief', cat, lvl: LVL, max: MAX, family: null, name, desc: DESC, quality: 1, tilt: S.tilt, job: 'rogue' };
      BASE_IDS.push(id); resolve(id);
    }
    retirePairs(); // (combat93: the set's paired blades exist for old saves only: never sold, rolled or given)
    // the looks: the hunt's leather in the night's colours (its builders read SET_BY.hunt.pal when they build), the job's own
    // dagger, pair and charm models
    const { GEAR_BUILD, BUILD, SHIELD_BUILD, PXACC } = KIT, H = SET_BY.hunt;
    for (const cat of ['helmet', 'body', 'boots']) {
      const src = GEAR_BUILD['set_hunt_' + cat]; if (!src) continue;
      GEAR_BUILD['set_nightthief_' + cat] = (...a) => { const p0 = H.pal; H.pal = PAL; try { return src(...a); } finally { H.pal = p0; } };
      PXACC['set_nightthief_' + cat] = PAL.a;
    }
    if (BUILD.sa_rog_nyx_thorn) BUILD.set_nightthief_dagger = BUILD.sa_rog_nyx_thorn;
    if (BUILD.sa_rog_twin_keres) BUILD.set_nightthief_rogPair = BUILD.sa_rog_twin_keres;
    if (SHIELD_BUILD.sa_rog_ring_of_gyges) { SHIELD_BUILD.set_nightthief_charm = SHIELD_BUILD.sa_rog_ring_of_gyges; if (OFF_MOUNTS.sa_rog_ring_of_gyges) OFF_MOUNTS.set_nightthief_charm = OFF_MOUNTS.sa_rog_ring_of_gyges; }
    // the named pieces jobarms.js wrote down as stubs are played now (rogue.js): their lines lose "phase 7"
    const gy = BASES.sa_rog_ring_of_gyges; if (gy) gy.desc = L('קמע ליד השנייה של הפגיון. +30 LUK, והתגנבות באמצע קרב ארוכה בשנייה.', "A charm for the dagger's off hand. +30 LUK, and stealth mid-fight lasts 1 s longer.");
  }
  const give = (id) => { if (id && resolve(id)) { g.give?.(id, 1); return id; } return null; };
  g.rogueGear = {
    PIECES, PAL,
    // the outfitter (Sinon, 16.3): the set's pieces at her level inside the set's window
    stock: (lv) => (lv < LVL - 10 || lv > MAX + 5 ? [] : Object.keys(PIECES).filter((cat) => !BASES['set_nightthief_' + cat]?.retired).map((cat) => makeId('set_nightthief_' + cat, Math.max(LVL, Math.min(MAX, lv)), 0))),
    tierStarter(tier) {
      const A = g.jobArms, lv = { 2: 40, 3: 80, 4: 150, 5: 200 }[tier]; if (!lv) return null;
      let id = null;
      if (tier === 2) id = makeId('set_nightthief_helmet', LVL, 0);
      else { const cat = tier === 4 ? 'charm' : 'dagger', b = A?.baseAtLevel?.(cat, lv); id = b ? makeId(b, lv, 0) : null; } // (combat93: the paired blades are retired: two real daggers, one for each hand at level 70)
      const got = give(id); if (got && tier !== 4) give(id);
      if (got) ui?.toast?.(t(L(`מתנת הדרגה: ${resolve(got)?.name?.he || got}`, `The advancement's piece: ${resolve(got)?.name?.en || got}`)), 5000);
      return got;
    },
  };
  return g.rogueGear;
}
