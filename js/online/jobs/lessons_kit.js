// BETA ONLINE JOBS, the skill economy (Roy 30.10): the lessons of jobs 3-5, built from a short spec. Pure (node reads it for
// the tests). The same shape as lessons_t2.js's lessons (the Herald's Road's): three stages, each opened by a talk with a
// townsperson (the priest or the weaponsmith: every town and village has both, poi.js tradesOf), then a hunt, then
//   stage 1   a shrine to raise (`use`)
//   stage 2   a guarded chest (`chest`)
//   stage 3   the lesson's champion (`ext` boss: an elite of the kind given, 2 levels over her, x8 health, two at its side)
//   back      to the master (`ext` back); then the hall's trainer teaches the pair, at x1.5 (skillecon.js)
// What is new here: a stage's talk is in a town, its hunt, shrine, chest or champion may be out in a `field` (a landmark of
// the right level: job 5's lands past 250 have no village, so its lessons talk in Hephaistia or Thera and fight on the Last
// Island, on Olympus or in the Hesperides' garden); and the hunts are SIZED here, not by hand, so that the whole lesson
// (js/online/questpace.js: from the master's hall, the walk, the marks, the guards, the champion with a failed try, home)
// comes to PACE_TARGET minutes, each stage about a third (ult_long.js's way).
// Spec: d = { master, lvl, tier, stages: [{ town, field?, who: 'priest'|'weaponsmith' } x3], title, offer, said [2], won,
//   lines [3], use { label, msg, text }, chest { text, guards }, boss { type, tint, name, title, start },
//   collect? { stage, item, n, hunt [types], name, desc, color, text }, reward? }
// collect: quest-only items (js/questitems.js): one entry right after that stage's hunt, questItem: true; the item is listed in
// the module's ITEMS (lessons.js registers it as an ITEMS entry of kind 'quest', id qi_..., its icon drawn in its colour).
import { questMin, killSecs, PLACE, HALL_OF_MASTER, COLLECT_P } from '../questpace.js';
import { MASTER, CITY } from './lessons_t2.js';

export const PACE_TARGET = 210; // minutes (Roy: ~3.5 h a lesson; tests/skill_economy.mjs: 200-220)
const L = (he, en, es) => ({ he, en, es: es ?? en });
// the places of jobs 3-5 (and the job-2 towns' names, lessons_t2.js CITY)
export const PLACE_NAME = {
  ...CITY,
  pella: L('פלה', 'Pella', 'Pela'), dodona: L('דודונה', 'Dodona', 'Dodona'), rhodos: L('רודוס', 'Rhodes', 'Rodas'), naxos: L('נקסוס', 'Naxos', 'Naxos'),
  kos: L('קוס', 'Kos', 'Cos'), mykonos: L('מיקונוס', 'Mykonos', 'Míconos'), kastoria: L('קסטוריה', 'Kastoria', 'Kastoriá'), samos: L('סאמוס', 'Samos', 'Samos'),
  ithaca: L('איתקה', 'Ithaca', 'Ítaca'), chios: L('כיוס', 'Chios', 'Quíos'), kerkyra: L('קרקירה', 'Kerkyra', 'Corcira'), mytilene: L('מיטילנה', 'Mytilene', 'Mitilene'),
  hephaistia: L('הפייסטיה', 'Hephaistia', 'Hefestia'), thera: L('תרה', 'Thera', 'Tera'),
  gorgon: L('האי האחרון', 'the Last Island', 'la Última Isla'), olympus: L('הר האולימפוס', 'Mount Olympus', 'el monte Olimpo'),
  hesperides: L('גני ההספרידות', 'the Garden of the Hesperides', 'el jardín de las Hespérides'),
};
const ROLE = { priest: L('הכוהן', 'the priest', 'el sacerdote'), weaponsmith: L('מוכר הנשק', 'the weaponsmith', 'el armero') };
const N = (p) => PLACE_NAME[p] || L(p, p, p);
const pre = (n, c, x) => L(`${n}/3 · ${N(c).he}: ${x.he}`, `${n}/3 · ${N(c).en}: ${x.en}`, `${n}/3 · ${N(c).es}: ${x.es}`);
const r5 = (x) => Math.max(25, Math.round(x / 5) * 5);
const REWARD = { 3: 2500, 4: 4000, 5: 6000 }; // drachmas (quests give little: the proposal's 1.5)

// the steps, with the hunts of n[0..2]
function stepsOf(id, d, n, items) {
  const S = d.stages, M0 = MASTER[d.master], fld = (i) => S[i].field || S[i].town;
  const talk = (i) => { const c = S[i].town, w = S[i].who || (i === 1 ? 'weaponsmith' : 'priest');
    return { stage: i + 1, k: 'talk', who: { place: c, role: w }, line: d.lines[i],
      text: pre(i + 1, c, L(`דברי עם ${ROLE[w].he} של ${N(c).he}`, `Talk to ${ROLE[w].en} of ${N(c).en}`, `Habla con ${ROLE[w].es} de ${N(c).es}`)) }; };
  const kill = (i) => { const f = fld(i), k = n[i];
    return { stage: i + 1, k: 'kill', type: null, n: k, at: f, r: 520,
      text: pre(i + 1, S[i].town, L(`הביסי ${k} יצורים סביב ${N(f).he}`, `Defeat ${k} creatures round ${N(f).en}`, `Derrota a ${k} criaturas alrededor de ${N(f).es}`)) }; };
  const steps = [
    talk(0), kill(0), { stage: 1, k: 'use', at: fld(0), r0: 120, r1: 260, shrine: true, label: d.use.label, msg: d.use.msg, text: pre(1, S[0].town, d.use.text) },
    talk(1), kill(1), { stage: 2, k: 'chest', at: fld(1), r0: 130, r1: 280, rarity: 'rare', guards: d.chest.guards, items: [['potion_hp', 3], ['potion_mp', 3]], text: pre(2, S[1].town, d.chest.text) },
    talk(2), kill(2), { stage: 3, k: 'ext', id: 'boss', at: fld(2), r0: 130, r1: 250, boss: { dl: 2, hp: 8, escorts: 2, ...d.boss }, start: d.boss.start,
      text: pre(3, S[2].town, L(`הביסי את ${d.boss.name.he}, ${d.boss.title.he}`, `Defeat ${d.boss.name.en}, ${d.boss.title.en}`, `Derrota a ${d.boss.name.es}, ${d.boss.title.es}`)) },
    { stage: 4, k: 'ext', id: 'back', master: d.master, text: L(`חזרי ל${M0.n.he} ${M0.at.he}`, `Go back to ${M0.n.en} ${M0.at.en}`, `Vuelve con ${M0.n.es} ${M0.at.es}`) },
  ];
  if (d.collect) { // the quest-only items, right after that stage's hunt
    const c = d.collect, i = c.stage - 1, at = fld(i), j = steps.findIndex((s) => s.stage === c.stage && s.k === 'kill');
    if (items) items[c.item] = { id: c.item, quest: id, n: c.n, name: c.name, desc: c.desc, color: c.color };
    steps.splice(j + 1, 0, { stage: c.stage, k: 'collect', item: c.item, n: c.n, questItem: true, hunt: c.hunt, at, r: 520, drop: COLLECT_P, text: pre(c.stage, S[i].town, c.text) });
  }
  return steps;
}

// a lesson quest from its spec; items: the module's table of quest-only items (filled here)
export function lessonQuest(id, d, items) {
  const hall = HALL_OF_MASTER[d.master], S = d.stages;
  // the hunts: each stage gets a third of what is left of PACE_TARGET once the walk, the talks, the marks, the guards, the
  // champion and the way home are counted, at its land's seconds a kill (a stage with a long walk in gets fewer)
  const probe = stepsOf(id, d, [0, 0, 0], null), m0 = questMin(probe, hall);
  const back = m0.stages[3] || 0, each = (PACE_TARGET - back) / 3;
  const n = d.kills || S.map((s, i) => r5(Math.max(0, each - (m0.stages[i] || 0)) * 60 / killSecs(PLACE[s.field || s.town][2])));
  const names = [...new Set(S.map((s) => s.field || s.town))].map(N);
  const list = (k, and) => (names.length === 1 ? names[0][k] : names.slice(0, -1).map((x) => x[k]).join(', ') + and + names.at(-1)[k]);
  return {
    id, ext: true, giver: { place: hall, role: d.master }, lvl: d.lvl, noReturn: true, expMul: 1.5, jobs: true, lesson: true, tier: d.tier,
    title: d.title, offer: d.offer, said: d.said, won: d.won,
    hint: L(`${list('he', ' ו')}. אחר כך אליי.`, `${list('en', ' and ')}. Then back to me.`, `${list('es', ' y ')}. Luego vuelve conmigo.`),
    steps: stepsOf(id, d, n, items),
    reward: d.reward || { items: [['potion_hp', 5], ['potion_mp', 5], ['drachma', REWARD[d.tier] || 1500]] },
  };
}
