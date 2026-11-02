// BETA ONLINE JOBS, the skill economy phase 1 (Roy 30.10): the ultimates' trials made long. They were one champion and back
// (15.7, ~15-20 min); an ultimate is the job's biggest skill, so its trial is now ~2 hours (the proposal's "ultimate: a ~2 h
// trial", Roy: "a skill should feel expensive"), and after it the trainer (or the master) teaches it at x2 (skillecon.js).
// Pure (node reads it for the tests): each job's quest module calls longTrial() on its own trial quests, so their own step 0
// (the champion / the elite, which their code reads as q.steps[0]) and their own `back` stay as they were. Between the two:
//   1  the land round the champion's area: a hunt          (kill, any creature of the area)
//   2  the champion's hoard, its kin on guard               (chest: three of its kind and one elite)
//   3  its trophy laid at the area's shrine                 (use)
//   4  the land held: a second hunt                         (kill)
// The pace (js/online/questpace.js, the lessons' own estimate): the hunts are sized here, not by hand, so that the whole trial
// (from the master's hall, the champion with a failed try, the hoard, the shrine, the way home) comes to TRIAL_MIN, 110-130 min
// (tests/skill_economy.mjs "ultimates").
import { questMin, killSecs, PLACE, HALL_OF_MASTER } from '../questpace.js';

export const TRIAL_MIN = 120;
const L = (he, en, es) => ({ he, en, es: es ?? en });
const r5 = (x) => Math.max(20, Math.round(x / 5) * 5);
// where each job's trials keep the extra steps: the champion's own area when it has a fixed one (and is of a fitting level;
// the rogue's ult-4 Ker waits at the Acheron, a land of level 16, so its hunt is at Ithaca), the archer's (whose elite was
// found by levelPlace) the land nearest the ultimate's level (levels.js ANCHORS: 50 gytheion / 95 rhodos / 160 ithaca / 230 thera)
export const TRIAL_AREA = {
  warrior: { 2: 'olympia', 3: 'dion', 4: 'samos', 5: 'hephaistia' },
  archer: { 2: 'gytheion', 3: 'rhodos', 4: 'ithaca', 5: 'thera' },
  rogue: { 2: 'olympia', 3: 'knossos', 4: 'ithaca', 5: 'thera' },
  mage: { 2: 'larisa', 3: 'rhodos', 4: 'samos', 5: 'hephaistia' },
};
const MASTER_OF = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus', mage: 'circe' };
const AREA = {
  olympia: L('אולימפיה', 'Olympia', 'Olimpia'), dion: L('דיון', 'Dion', 'Dion'), samos: L('סאמוס', 'Samos', 'Samos'), hephaistia: L('הפייסטיה', 'Hephaistia', 'Hefestia'),
  gytheion: L('גיתיאון', 'Gytheion', 'Gitión'), rhodos: L('רודוס', 'Rhodes', 'Rodas'), ithaca: L('איתקה', 'Ithaca', 'Ítaca'), thera: L('תרה', 'Thera', 'Tera'),
  knossos: L('קנוסוס', 'Knossos', 'Cnosos'), larisa: L('לריסה', 'Larisa', 'Larisa'),
};
const pre = (n, x) => L(`${n}/4 · ${x.he}`, `${n}/4 · ${x.en}`, `${n}/4 · ${x.es}`);

// the four steps between the champion and the way home; n = [hunt 1, hunt 2]
export function trialSteps(area, guard, n) {
  const A = AREA[area] || L(area, area, area);
  return [
    { k: 'kill', type: null, n: n[0], at: area, r: 520, trial: true,
      text: pre(1, L(`הביסי ${n[0]} יצורים סביב ${A.he}: הארץ של האלוף עוד רועדת`, `Defeat ${n[0]} creatures round ${A.en}: the champion's land still shakes`, `Derrota a ${n[0]} criaturas alrededor de ${A.es}: la tierra del campeón aún tiembla`)) },
    { k: 'chest', at: area, r0: 160, r1: 320, rarity: 'rare', trial: true, guards: [{ type: guard, n: 3 }, { type: guard, n: 1, elite: true }], items: [['potion_hp', 3], ['potion_mp', 3]],
      text: pre(2, L(`מצאי את המטמון של האלוף ליד ${A.he} (בני מינו שומרים עליו)`, `Find the champion's hoard near ${A.en} (its kin guard it)`, `Encuentra el tesoro del campeón cerca de ${A.es} (los suyos lo guardan)`)) },
    { k: 'use', at: area, r0: 140, r1: 300, shrine: true, trial: true,
      label: L('להניח את הגביע של האלוף', "Lay down the champion's trophy", 'Depositar el trofeo del campeón'),
      msg: L('האש במזבח עולה גבוה. מישהו רואה אותך מלמעלה.', 'The fire on the altar climbs high. Someone is watching you from above.', 'El fuego del altar sube alto. Alguien te observa desde arriba.'),
      text: pre(3, L(`הניחי את הגביע של האלוף במזבח שליד ${A.he}`, `Lay the champion's trophy at the shrine near ${A.en}`, `Deposita el trofeo del campeón en el altar cerca de ${A.es}`)) },
    { k: 'kill', type: null, n: n[1], at: area, r: 520, trial: true,
      text: pre(4, L(`החזיקי את הארץ: עוד ${n[1]} יצורים סביב ${A.he}`, `Hold the land: ${n[1]} more creatures round ${A.en}`, `Mantén la tierra: ${n[1]} criaturas más alrededor de ${A.es}`)) },
  ];
}
// the trial's minutes (questpace.js), from the master's hall and back
export function trialMin(q, job) { return questMin(q.steps, HALL_OF_MASTER[MASTER_OF[job]]); }

// make a trial quest long, in place (once): q.steps = [champion, ...trialSteps, back]; expMul .5 -> 1 (two hours of play, the
// exp of two hours: quests.js pays pacing.js questExp(lvl, expMul) x 1.5 online)
export function longTrial(q, { job, tier, guard }) {
  if (!q || q._long) return q; q._long = true;
  const area = TRIAL_AREA[job][tier]; q._trialArea = area;
  const [champ, ...rest] = q.steps, back = rest[rest.length - 1];
  // a champion without a fixed place (the archer's elite: levelPlace found it at run time) waits in the trial's area
  if (!champ.at) { champ.at = area; champ.r0 = 70; champ.r1 = 180; }
  guard ||= champ.foe?.type || champ.fight?.foe?.type || champ.type || 'stoneSoldier';
  // the hunts: what is left of TRIAL_MIN after the rest, in two halves, at the area's seconds a kill
  q.steps = [champ, ...trialSteps(area, guard, [20, 20]), back];
  const base = trialMin(q, job).total - 2 * 20 * killSecs(PLACE[area][2]) / 60;
  const half = Math.max(0, TRIAL_MIN - base) / 2 * 60 / killSecs(PLACE[area][2]);
  q.steps = [champ, ...trialSteps(area, guard, [r5(half), r5(half)]), back];
  q.expMul = 1;
  return q;
}
