// BETA ONLINE JOBS, the skill economy phase 2 (Roy 30.10): the lessons of jobs 3, 4 and 5 are built from this kit
// (lessons_t345_rog.js, lessons_t345_mag.js). Pure data and arithmetic (node reads it for the tests). The same shape as job 2's
// lessons (lessons_t2.js lesson(): three stages, each a talk with a townsperson, a hunt, then a shrine / a guarded chest / the
// champion; then back to the master), with three differences:
//   * a stage may be fought on a place with no townspeople (the Last Island, Mount Olympus, the Garden of the Hesperides, the
//     Island of No Return: landmarks of the far levels): its talk is then in the nearest village (`town`), its hunt, mark,
//     chest or champion at the landmark (`at`)
//   * the hunts are SIZED here, not by hand (as ult_long.js sizes the trials): what is left of LESSON_MIN after the walks,
//     the talks, the marks, the chest, the champion, the quest-only items and the way home, in kills of the area's seconds
//     (questpace.js killSecs), spread so the three stages come out as even as the walks allow
//   * the guards, the champion and the quest-only items' quarry are the area's own species (online/bestiary.js ROWS: each
//     region its own kinds at its own level), so every foe of the lesson fits the land's level band
// A built lesson joins lessons_t2.js's tables (LESSON_QUESTS, LESSON_Q_BY, LESSON_ITEMS) when its module is imported (lessons.js
// imports both), so lessons.js, jobshops.js and lessons_t2.js PACE_MIN see every lesson the same way.
import { questMin, HALL_OF_MASTER, COLLECT_P, killSecs, PLACE } from '../questpace.js';
import { MASTER, LESSON_QUESTS, LESSON_Q_BY, LESSON_ITEMS } from './lessons_t2.js';

export const LESSON_MIN = 210; // Roy's ~3.5 h (tests/skill_economy.mjs: 200-220)
export const L = (he, en, es) => ({ he, en, es: es ?? en });
export const PLACE_NAME = {
  pella: L('פלה', 'Pella', 'Pela'), dion: L('דיון', 'Dion', 'Dion'), dodona: L('דודונה', 'Dodona', 'Dodona'), rhodos: L('רודוס', 'Rhodes', 'Rodas'),
  naxos: L('נקסוס', 'Naxos', 'Naxos'), mykonos: L('מיקונוס', 'Mykonos', 'Míconos'), kos: L('קוס', 'Kos', 'Cos'), kastoria: L('קסטוריה', 'Kastoria', 'Kastoriá'),
  noreturn: L('האי שאין ממנו חזרה', 'the Island of No Return', 'la Isla sin Retorno'), samos: L('סאמוס', 'Samos', 'Samos'), ithaca: L('איתקה', 'Ithaca', 'Ítaca'),
  chios: L('כיוס', 'Chios', 'Quíos'), kerkyra: L('קרקירה', 'Kerkyra', 'Corcira'), mytilene: L('מיטילנה', 'Mytilene', 'Mitilene'), hephaistia: L('הפאיסטיה', 'Hephaistia', 'Hefestia'),
  thera: L('תרה', 'Thera', 'Tera'), gorgon: L('האי האחרון', 'the Last Island', 'la Última Isla'), olympus: L('האולימפוס', 'Mount Olympus', 'el Olimpo'),
  hesperides: L('גן ההספרידות', 'the Garden of the Hesperides', 'el Jardín de las Hespérides'),
};
const ROLE = { priest: L('הכוהן', 'the priest', 'el sacerdote'), weaponsmith: L('מוכר הנשק', 'the weaponsmith', 'el armero') };
const N = (c) => PLACE_NAME[c];
const pre = (n, c, x) => L(`${n}/3 · ${N(c).he}: ${x.he}`, `${n}/3 · ${N(c).en}: ${x.en}`, `${n}/3 · ${N(c).es}: ${x.es}`);
const r5 = (x) => Math.max(40, Math.round(x / 5) * 5);

// a lesson from its spec: d = { master, lvl, tier, stages: [{ at, town?, who }] x3 (town: the talk's village when `at` has no
// townspeople), title, offer, said [2], won, lines [3], use { label, msg, text }, chest { text, guard }, boss { type, tint?, name,
// title, start }, collect? { stage, item, n, hunt: [species], icon, color, name, desc, text } }
export function lesson(id, d) {
  const M0 = MASTER[d.master], hall = HALL_OF_MASTER[d.master], S = d.stages, at = S.map((s) => s.at);
  const build = (kills) => {
    const steps = [];
    S.forEach((s, i) => {
      const n = i + 1, town = s.town || s.at, who = s.who || (i === 1 ? 'weaponsmith' : 'priest');
      steps.push({ stage: n, k: 'talk', who: { place: town, role: who }, line: d.lines[i],
        text: pre(n, town, L(`דברי עם ${ROLE[who].he} של ${N(town).he}`, `Talk to ${ROLE[who].en} of ${N(town).en}`, `Habla con ${ROLE[who].es} de ${N(town).es}`)) });
      steps.push({ stage: n, k: 'kill', type: null, n: kills[i], at: s.at, r: 520,
        text: pre(n, s.at, L(`הביסי ${kills[i]} יצורים סביב ${N(s.at).he}`, `Defeat ${kills[i]} creatures round ${N(s.at).en}`, `Derrota a ${kills[i]} criaturas alrededor de ${N(s.at).es}`)) });
      if (d.collect?.stage === n) {
        const c = d.collect;
        steps.push({ stage: n, k: 'collect', item: c.item, n: c.n, questItem: true, hunt: c.hunt, at: s.at, r: 520, drop: COLLECT_P, text: pre(n, s.at, c.text) });
      }
      if (n === 1) steps.push({ stage: 1, k: 'use', at: s.at, r0: 110, r1: 240, shrine: true, label: d.use.label, msg: d.use.msg, text: pre(1, s.at, d.use.text) });
      if (n === 2) steps.push({ stage: 2, k: 'chest', at: s.at, r0: 120, r1: 260, rarity: 'rare', guards: [{ type: d.chest.guard, n: 3 }, { type: d.chest.guard, n: 1, elite: true }], items: [['potion_hp', 3], ['potion_mp', 3]], text: pre(2, s.at, d.chest.text) });
      if (n === 3) steps.push({ stage: 3, k: 'ext', id: 'boss', at: s.at, r0: 110, r1: 230, boss: { dl: 2, hp: 8, escorts: 2, ...d.boss }, start: d.boss.start,
        text: pre(3, s.at, L(`הביסי את ${d.boss.name.he}, ${d.boss.title.he}`, `Defeat ${d.boss.name.en}, ${d.boss.title.en}`, `Derrota a ${d.boss.name.es}, ${d.boss.title.es}`)) });
    });
    steps.push({ stage: 4, k: 'ext', id: 'back', master: d.master, text: L(`חזרי ל${M0.n.he} ${M0.at.he}`, `Go back to ${M0.n.en} ${M0.at.en}`, `Vuelve con ${M0.n.es} ${M0.at.es}`) });
    return steps;
  };
  // the hunts: every stage's minutes without its hunt, then the hunts' share of LESSON_MIN, evened out over the stages
  const ks = at.map((a) => killSecs(PLACE[a][2]) / 60), probe = build([0, 0, 0]), m0 = questMin(probe, hall);
  const base = m0.stages.slice(0, 3).map((m) => m - 1); // (a hunt of n: n x secs + 1 min; the probe's n is 0)
  const home = m0.total - m0.stages.slice(0, 3).reduce((a, b) => a + b, 0);
  let left = [0, 1, 2], target = 0;
  for (;;) { // water-filling: a stage whose walk alone is past the even share keeps the least hunt, the others share the rest
    target = (LESSON_MIN - home - [0, 1, 2].filter((i) => !left.includes(i)).reduce((a, i) => a + base[i] + 1 + 40 * ks[i], 0)) / left.length;
    const over = left.filter((i) => base[i] + 1 + 40 * ks[i] > target); if (!over.length) break;
    left = left.filter((i) => !over.includes(i)); if (!left.length) break;
  }
  const kills = [0, 1, 2].map((i) => (left.includes(i) ? r5((target - base[i] - 1) / ks[i]) : 40));
  const steps = build(kills);
  if (d.collect) LESSON_ITEMS[d.collect.item] = { id: d.collect.item, quest: id, n: d.collect.n, name: d.collect.name, desc: d.collect.desc, color: d.collect.color, icon: d.collect.icon };
  return {
    id, ext: true, giver: { place: hall, role: d.master }, lvl: d.lvl, noReturn: true, expMul: 1.5, jobs: true, lesson: true, tier: d.tier,
    title: d.title, offer: d.offer, said: d.said, won: d.won,
    hint: L(`שלוש תחנות: ${N(at[0]).he}, ${N(at[1]).he} ו${N(at[2]).he}. אחר כך אליי.`, `Three stops: ${N(at[0]).en}, ${N(at[1]).en} and ${N(at[2]).en}. Then back to me.`, `Tres paradas: ${N(at[0]).es}, ${N(at[1]).es} y ${N(at[2]).es}. Luego vuelve conmigo.`),
    steps,
    reward: { items: [['potion_hp', 6], ['potion_mp', 6], ['drachma', 1500 * (d.tier - 1)]] },
  };
}

// a built tier's lessons join lessons_t2.js's tables (once)
export function addLessons(list) {
  for (const q of list) if (!LESSON_Q_BY[q.id]) { LESSON_QUESTS.push(q); LESSON_Q_BY[q.id] = q; }
  return list;
}
