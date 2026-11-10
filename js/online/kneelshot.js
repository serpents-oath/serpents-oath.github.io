// charge65 (Roy 10.11): "Remove the STRONG attack online, it is unnecessary. Keep it ONLY for the archer, and he cannot move
// while doing it: he kneels, and after drawing and loosing the arrow he stands up. Every other job loses it, and before a job
// there is none either. Tell it in the archer's job quest, maybe as part of the quest." ONLINE ONLY (main.js, after the
// archer's modules; never in the campaign, whose charged strike is untouched).
//   the gate     g.chargeGate (entities.js Player.canCharge): a held press winds up a charged strike only for an archer (her
//                ACTIVE job) with a bow in her hands (a drawing style, st.drawHold) who has learnt the Kneeling Shot, or who is
//                on its lesson's step. Anyone else (warrior, rogue, mage, no job yet, an archer with a dagger) just keeps
//                striking while the press is held (entities.js). The kneel itself: entities.js (rooted, a roll breaks it off)
//                and models.js kneelShot (the pose, from the synced pose state, so the others see it too).
//   the lesson   q_kneel_shot, "The Kneeling Shot": Atalanta teaches it right after the archer's first oath (jobplaces.js
//                talkMaster -> afterOath), or when an archer without it asks her (masterOptions); one step: loose a Kneeling Shot
//                into a training dummy (the grove's, or any hall's). Learnt: g.flags.kneel.ok (the world save).
//   old archers  a save that already holds the archer job the first time this runs (g.flags.kneel.mig unset) learns it at once,
//                and gets a one-time tip.
// The server keeps no charged-damage rule (a blow's size is the browser's, hitguard.js caps a blow whatever made it), so nothing
// changes there.
import { L } from '../text.js';
import { t } from '../i18n.js';
import { addQuests } from '../quests.js';
import { actionKey } from '../keys.js';
import { audio } from '../audio.js';

export const KNEEL_QUEST = 'q_kneel_shot';
export const KNEEL_NAME = L('הירייה המכריעה', 'The Kneeling Shot', 'El disparo de rodilla');
const atk = () => { const k = actionKey('attack'); return k && k !== '—' ? k : t(L('המכה', 'Strike', 'Golpe')); };
const HOW = () => L(`עם קשת ביד: החזיקי את ${atk()} כדי לכרוע על ברך ולמתוח, ושחררי כדי לירות. בזמן הכריעה אי אפשר לזוז (רק להסתובב), וגלגול מבטל אותה.`,
  `With a bow in hand: hold ${atk()} to drop to one knee and draw, let go to loose. While kneeling you cannot move (only turn), and a roll breaks it off.`,
  `Con un arco en la mano: mantén ${atk()} para hincar una rodilla y tensar, suelta para disparar. De rodillas no puedes moverte (solo girar), y rodar lo cancela.`);
const Q = {
  id: KNEEL_QUEST, ext: true, giver: { place: 'grove', role: 'atalanta' }, lvl: 10, noReturn: true, expMul: .1, jobs: true,
  title: KNEEL_NAME,
  offer: L('"ברך אחת על האדמה, והחץ שלך כבד פי שניים."', '"One knee on the earth, and your arrow weighs twice as much."', '"Una rodilla en tierra, y tu flecha pesa el doble."'),
  steps: [{ k: 'ext', id: 'kneel', text: L('כרעי, מתחי וירי ירייה מכריעה בבובת אימון (יש אחת בחורשת ארטמיס)', "Kneel, draw and loose a Kneeling Shot into a training dummy (there is one in Artemis' Grove)", 'Arrodíllate, tensa y lanza un disparo de rodilla contra un muñeco de práctica (hay uno en el Bosque de Artemisa)') }],
  reward: { items: [['potion_hp', 2]] },
};
const TEACH = () => [
  L('עכשיו כשאת קשתת, אלמד אותך את מה שאני לא מלמדת אף אחד אחר: הירייה המכריעה.', 'Now that you are an archer, I will teach you what I teach no one else: the Kneeling Shot.', 'Ahora que eres arquera, te enseñaré lo que no enseño a nadie más: el disparo de rodilla.'),
  L('לוחמים מסתערים, נוכלים קופצים. קשתת כורעת. ברך אחת על האדמה, הגוף שקט, והמיתר נמתח עד האוזן.', 'Warriors charge, rogues leap. An archer kneels. One knee on the earth, the body still, the string drawn to the ear.', 'Los guerreros cargan, los pícaros saltan. Una arquera se arrodilla. Una rodilla en tierra, el cuerpo quieto, la cuerda tensa hasta la oreja.'),
  HOW(),
  L('כל עוד את כורעת, את לא זזה. רק כשהחץ עף, את קמה. עכשיו תראי לי: ירייה אחת כזאת בבובת האימון.', 'As long as you kneel, you do not move. Only when the arrow flies do you stand. Now show me: one such shot into the training dummy.', 'Mientras estés de rodillas, no te mueves. Solo cuando la flecha vuela te levantas. Ahora muéstramelo: un disparo así contra el muñeco de práctica.'),
];

export function installKneelShot(g, { ui } = {}) {
  addQuests([Q]); // (before g.quests is made: main.js calls this at install, online only)
  const F = () => (g.flags ||= {}).kneel ||= {};
  const Qs = () => g.quests, J = () => g.jobs;
  const toast = (x, ms = 5000) => (ui || g.ui)?.toast?.(t(x), ms);
  const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
  const archer = () => J()?.active === 'archer';
  const onStep = () => Qs()?.extStep(KNEEL_QUEST) === 'kneel';
  const learnt = () => !!F().ok || !!Qs()?.done?.has?.(KNEEL_QUEST);
  // the gate (entities.js Player.canCharge)
  g.chargeGate = (p) => archer() && !!p.style?.drawHold && (learnt() || onStep());

  // where the step points (the tracker, the map): the nearest training dummy, else the grove
  const where = () => {
    const p = g.player?.pos; let best = null, bd = Infinity;
    for (const d of g.dummies || []) { if (!d?.dummy || d.gourd || d.dead || !d.pos) continue; const dd = p ? Math.hypot(d.pos.x - p.x, d.pos.z - p.z) : 0; if (dd < bd) { bd = dd; best = d.pos; } }
    if (best) return { x: best.x, z: best.z };
    const G = g.jobPlaces?.HALLS?.grove; return G ? { x: G.x + 4, z: G.z + 7 } : null;
  };
  // the lesson's step: a Kneeling Shot (a charged arrow: jobarms.js land, extra.charged) into a training dummy
  const basic0 = g.basicHit;
  if (basic0) g.basicHit = (e, mul, heavy, from, extra = {}) => { const r = basic0(e, mul, heavy, from, extra); if (extra?.charged && e?.dummy && !e.gourd) passed(); return r; };
  function passed() {
    if (!onStep()) return;
    F().ok = 1; F().tip = 1;
    Qs().advanceExt(KNEEL_QUEST, 'kneel');
    toast(L('אטלנטה מהנהנת: "ככה. עכשיו הירייה המכריעה שלך."', 'Atalanta nods: "Like that. The Kneeling Shot is yours now."', 'Atalanta asiente: "Así. El disparo de rodilla ya es tuyo."'), 5500); sfx('quest_done');
    g.autosave?.();
  }
  // Atalanta teaches it (after the oath, or when asked); say: her line
  async function teach(say, who) {
    if (learnt() || !archer()) return false;
    for (const l of TEACH()) await say(l);
    if (!Qs()?.act?.[KNEEL_QUEST]) { Qs()?.begin(KNEEL_QUEST, who || null); Qs()?.track(KNEEL_QUEST); Qs()?.refreshMarks?.(); }
    return true;
  }
  g.kneelShot = {
    // jobplaces.js talkMaster, right after a first oath is sworn
    afterOath: async (job, say, p) => { if (job === 'archer') await teach(say, p?.def?.n); },
    // jobplaces.js talkMaster: Atalanta's own option while an archer has not learnt it
    masterOptions: ({ p, add, say, key }) => {
      if (key !== 'atalanta' || !archer() || learnt()) return;
      if (onStep()) add(L('על הירייה המכריעה', 'About the Kneeling Shot', 'Sobre el disparo de rodilla'), async () => { await say(HOW()); await say(L('בובת אימון, ירייה אחת. אני מסתכלת.', 'A training dummy, one shot. I am watching.', 'Un muñeco de práctica, un disparo. Te estoy mirando.')); Qs()?.track(KNEEL_QUEST); Qs()?.refreshMarks?.(); });
      else add(KNEEL_NAME, async () => { await teach(say, p?.def?.n); });
    },
    // (the tests)
    learnt, onStep, where, F, quest: Q, how: HOW,
  };

  // once a second: the quest's marker hook, and the old archers' one-time grant (the first time a bound save is seen)
  let hooked = null, acc = 0, tipAt = 0;
  g.updaters.push({ fn: (dt) => {
    acc += dt; if (acc < 1) return; acc = 0;
    const Q0 = Qs(); if (!Q0 || !g.hero || g.state !== 'play') return;
    if (hooked !== Q0) { hooked = Q0; Q0.ext[KNEEL_QUEST] = () => where(); }
    if (!g.onlineStats?.bound || !J()) return;
    const f = F();
    if (!f.mig) {
      f.mig = 1;
      if (J().active === 'archer' || J().second === 'archer') { f.ok = 1; f.tip = 0; tipAt = (g.time || 0) + 4; g.autosave?.(); }
      else f.tip = 1; // (nothing to tell: she will hear it from Atalanta)
    }
    if (f.ok && !f.tip && tipAt && (g.time || 0) >= tipAt && !g.cutscene) {
      f.tip = 1; tipAt = 0;
      toast(L(`חדש לקשתים: <b>${KNEEL_NAME.he}</b>. ${HOW().he}`, `New for archers: <b>${KNEEL_NAME.en}</b>. ${HOW().en}`, `Nuevo para arqueros: <b>${KNEEL_NAME.es}</b>. ${HOW().es}`), 9000);
      g.autosave?.();
    }
  } });
  return g.kneelShot;
}
