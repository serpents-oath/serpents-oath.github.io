// BETA ONLINE JOBS (Roy 08.11: "the masters must say WHY there is no lesson; you cannot leave the player wondering why things do not
// work for them"; docs/quests/quest-audit.md, lessons). ONLINE ONLY: jobplaces.js talkMaster asks here when a master has nothing
// to offer. PURE (no g, no DOM: node imports it as it is, tests/master_why.mjs): it lists what each of the four masters (five
// people: the mage has two) could give her, and, for the state she is in, what holds each one back: the job tier, the level, or the
// lesson that must come first. It changes nothing about when an offer appears (lessons.js, the *_quests.js masters keep their rules);
// it only reads the same gates (job, tier, path, level, `after`) from the same tables, and says them in the master's voice.
import { L } from '../text.js';
import { LESSON_QUESTS, MASTER } from './jobs/lessons_all.js';
import { LESSON_BY } from './skillecon.js';
import { WQ_BY } from './jobs/warrior_quests.js';
import { ULTS as WAR_ULTS } from './jobs/warrior_data.js';
import { AQ_BY, ARC_ULT_QUEST } from './jobs/archer_quests.js';
import { MQ_BY, ULTS as MAG_ULTS } from './jobs/mage_quests.js';
import { QUESTS as ROG_QUESTS, ULT_QUEST as ROG_ULT_QUEST } from './jobs/rogue_quests.js';
import { JQ_BY } from './jobquests.js';

// the people who give lessons: key -> job, and (the mage) the path they teach
export const MASTER_JOB = { kallimachos: 'warrior', atalanta: 'archer', autolycus: 'rogue', circe: 'mage', iaso: 'mage' };
export const MASTER_PATH = { circe: 'hecate', iaso: 'asclepius' };
const JOB_NAME = { warrior: L('הלוחמים', 'warrior', 'guerrero'), archer: L('הקשתים', 'archer', 'arquero'), rogue: L('הנוכלים', 'rogue', 'pícaro'), mage: L('האשפים', 'mage', 'mago') };
const PATH_NAME = { hecate: L('הקטה', 'Hecate', 'Hécate'), asclepius: L('אסקלפיוס', 'Asclepius', 'Asclepio') };

const ROG_BY = Object.fromEntries(ROG_QUESTS.map((q) => [q.id, q]));
const ALL_BY = { ...Object.fromEntries(LESSON_QUESTS.map((q) => [q.id, q])), ...WQ_BY, ...AQ_BY, ...MQ_BY, ...ROG_BY, ...JQ_BY };
export const questTitle = (id) => ALL_BY[id]?.title || null;

// everything a master could give that the player may not have yet: { kind, id, title, tier, path, lvl, after }. `tier` is the job
// tier she must hold (lessons.js fits(): tier >= l.tier; the ultimates: tier >= their tier; a rank quest of another giver: the tier
// before it), `path` the mage path it belongs to, `after` the quest that must be done first.
export function masterOffers(key) {
  const job = MASTER_JOB[key], out = [];
  if (!job) return out;
  for (const q of LESSON_QUESTS) {
    const l = LESSON_BY[q.id]; if (!l || l.master !== key) continue;
    out.push({ kind: 'lesson', id: q.id, title: q.title, tier: l.tier, path: l.path || null, lvl: l.lvl, after: l.after || null });
  }
  const ult = (id, tier, path = null) => { const q = ALL_BY[id]; if (q) out.push({ kind: 'ultimate', id, title: q.title, tier, path, lvl: q.lvl, after: null }); };
  if (job === 'warrior') for (const tr of [2, 3, 4, 5]) ult('q_ult_war_' + tr, tr);
  if (job === 'archer') for (const tr of [2, 3, 4, 5]) ult(ARC_ULT_QUEST[tr], tr);
  if (job === 'rogue') for (const tr of [2, 3, 4, 5]) ult(ROG_ULT_QUEST[tr], tr);
  if (job === 'mage') { const mp = MASTER_PATH[key]; for (const tr of [2, 3, 4, 5]) if (MAG_ULTS[mp]?.[tr]) ult(`q_ult_mag_${tr}_${mp}`, tr, mp); }
  if (job === 'archer') {
    // Atalanta's menu hides the rank quest that Iphigenia gives (q_job_arc_4) until its level, and the arrows until theirs
    for (const q of Object.values(AQ_BY)) if (q.id.startsWith('q_job_arc_') && q.giver?.role !== 'atalanta') out.push({ kind: 'rank', id: q.id, title: q.title, tier: Math.max(1, (+q.id.slice(-1)) - 1), path: null, lvl: q.lvl, after: null, by: q.giver.role });
    const sc = JQ_BY.q_arrows_scythian; if (sc) out.push({ kind: 'arrows', id: sc.id, title: sc.title, tier: 1, path: null, lvl: sc.lvl, after: null });
    const ap = AQ_BY.q_arrows_apollo; if (ap) out.push({ kind: 'arrows', id: ap.id, title: ap.title, tier: 1, path: null, lvl: ap.lvl, after: 'q_job_arc_5' });
  }
  return out;
}

// what holds one offer back in state `st` = { job (active), second, tier, path, level, done(id) }; null: nothing does (or it is not hers)
export function lockOf(o, st) {
  if (o.path && st.path && st.tier >= 2 && st.path !== o.path) return null; // the other master's, never hers
  const lock = {};
  if ((st.tier || 1) < o.tier) lock.tier = { need: o.tier, have: st.tier || 1 };
  if ((st.level || 0) < o.lvl) lock.level = { need: o.lvl, have: st.level || 0 };
  if (o.after && !st.done(o.after)) lock.after = { id: o.after, title: questTitle(o.after) };
  return Object.keys(lock).length ? lock : null;
}

const WORDS = {
  he: { tier: (n, h) => `עבודה ${n} (את בעבודה ${h})`, level: (n, h) => `רמה ${n} (את ברמה ${h})`, after: (t) => `קודם לסיים את "${t}"`, and: ' ו', sep: ', ' },
  en: { tier: (n, h) => `job ${n} (you are job ${h})`, level: (n, h) => `level ${n} (you are level ${h})`, after: (t) => `first finish "${t}"`, and: ' and ', sep: ', ' },
  es: { tier: (n, h) => `oficio de rango ${n} (eres de rango ${h})`, level: (n, h) => `nivel ${n} (eres de nivel ${h})`, after: (t) => `terminar antes "${t}"`, and: ' y ', sep: ', ' },
};
const tx = (o, lg) => (typeof o === 'string' ? o : o?.[lg] ?? o?.en ?? '');
// "job 3 (you are job 2), level 62 (you are level 45) and first finish "X""
function need(lock, lg) {
  const W = WORDS[lg], parts = [];
  if (lock.tier) parts.push(W.tier(lock.tier.need, lock.tier.have));
  if (lock.level) parts.push(W.level(lock.level.need, lock.level.have));
  if (lock.after) parts.push(W.after(tx(lock.after.title, lg) || lock.after.id));
  return parts.length < 2 ? parts[0] : parts.slice(0, -1).join(W.sep) + W.and + parts[parts.length - 1];
}
// one locked offer, as a line in all three languages
export function offerLine(o, lock, key) {
  const lg3 = (lg) => {
    const nm = tx(o.title, lg), n = need(lock, lg), by = o.by ? tx({ he: 'איפיגניה בחורשת ארטמיס', en: "Iphigenia in Artemis' Grove", es: 'Ifigenia en el bosque de Artemisa' }, lg) : '';
    if (lg === 'he') return `${nm}: צריך ${n}.${by ? ` את זה נותנת ${by}.` : ''}${lock.after && o.kind === 'lesson' ? ' את השיעור הקודם תמצאי כאן אצלי.' : ''}`;
    if (lg === 'es') return `${nm}: necesitas ${n}.${by ? ` Eso lo da ${by}.` : ''}${lock.after && o.kind === 'lesson' ? ' La lección anterior la tienes aquí conmigo.' : ''}`;
    return `${nm}: you need ${n}.${by ? ` ${by} gives that one.` : ''}${lock.after && o.kind === 'lesson' ? ' The lesson before it you will find here, with me.' : ''}`;
  };
  void key;
  return L(lg3('he'), lg3('en'), lg3('es'));
}

// the master's own voice: the opening line and the closing one
const VOICE = {
  kallimachos: {
    open: L('אין לי שיעור בשבילך עכשיו. הנה למה, ומה חסר:', 'I have no lesson for you now. Here is why, and what is missing:', 'No tengo lección para ti ahora. Esto es por qué, y lo que falta:'),
    close: L('תחזרי כשזה מוכן. הקו מחכה.', 'Come back when it is done. The line waits.', 'Vuelve cuando esté hecho. La línea espera.') },
  atalanta: {
    open: L('אין לי מה ללמד אותך עכשיו. הנה מה שחסר:', 'I have nothing to teach you yet. Here is what you lack:', 'Aún no tengo nada que enseñarte. Esto es lo que te falta:'),
    close: L('אל תמהרי. תחזרי כשאת מוכנה.', 'Do not rush it. Come back when you are ready.', 'No tengas prisa. Vuelve cuando estés lista.') },
  autolycus: {
    open: L('שיעור? עוד לא. אני לא פותח את הכיסים לכל אחת. הנה מה שחסר לך:', 'A lesson? Not yet. I do not open my pockets to just anyone. Here is what you lack:', '¿Una lección? Aún no. No abro mis bolsillos a cualquiera. Esto es lo que te falta:'),
    close: L('סבלנות. הגניבות הטובות מתוכננות. תחזרי כשיש לך את זה.', 'Patience. The best thefts are planned. Come back when you have it.', 'Paciencia. Los mejores robos se planean. Vuelve cuando lo tengas.') },
  circe: {
    open: L('הלפיד עוד לא מוכן להידלק עבורך. הנה מה שחסר:', 'The torch is not yet ready to be lit for you. Here is what is missing:', 'La antorcha aún no está lista para encenderse por ti. Esto es lo que falta:'),
    close: L('להקטה יש שעה לכל דבר. תחזרי כשהיא תגיע.', 'Hecate has an hour for everything. Return when yours comes.', 'Hécate tiene una hora para cada cosa. Vuelve cuando llegue la tuya.') },
  iaso: {
    open: L('עוד לא, יקירה. ריפוי הוא עבודה איטית. הנה מה שחסר:', 'Not yet, dear. Healing is slow work. Here is what is missing:', 'Todavía no, querida. Sanar es un trabajo lento. Esto es lo que falta:'),
    close: L('נשימה, מים, סבלנות. תחזרי כשהכול מוכן.', 'Breath, water, patience. Come back when it is all ready.', 'Respiración, agua, paciencia. Vuelve cuando todo esté listo.') },
};
export const VOICES = VOICE;
const MAX_LISTED = 3;

// The master's lines for state `st`, or [] when nothing is held back (nothing to explain). Used only when the menu offers nothing.
export function masterWhy(key, st) {
  const job = MASTER_JOB[key]; if (!job || !VOICE[key]) return [];
  // she serves another job, or the same job as her second: the lessons are for the active one
  if (st.job !== job) {
    if (st.second !== job) return [];
    const nm = JOB_NAME[job];
    return [L(`השיעורים שלי הם רק לדרך של ה${nm.he} כשהיא הפעילה, והדרך הפעילה שלך עכשיו אחרת. החליפי אליה בחלון הכישורים, ונדבר.`,
      `My lessons are only for the ${nm.en} path while it is the active one, and your active path is another now. Switch to it in the skills window, and we will talk.`,
      `Mis lecciones son solo para el camino del ${nm.es} cuando está activo, y ahora tu camino activo es otro. Cámbiate a él en la ventana de habilidades y hablaremos.`)];
  }
  // a mage on the other door's path: those lessons are the other master's
  const mp = MASTER_PATH[key];
  if (mp && (st.tier || 1) >= 2 && st.path && st.path !== mp) {
    const other = key === 'circe' ? MASTER.iaso : MASTER.circe, op = PATH_NAME[st.path];
    return [L(`השיעורים כאן הם של דרך ${PATH_NAME[mp].he}, והדרך שלך היא ${op.he}. את השיעורים שלך תמצאי אצל ${other.n.he} ${other.at.he}.`,
      `The lessons here are of the path of ${PATH_NAME[mp].en}, and yours is ${op.en}. Your lessons are taught by ${other.n.en} ${other.at.en}.`,
      `Las lecciones de aquí son del camino de ${PATH_NAME[mp].es}, y el tuyo es el de ${op.es}. Tus lecciones las enseña ${other.n.es} ${other.at.es}.`)];
  }
  const locked = [];
  for (const o of masterOffers(key)) {
    if (st.done(o.id)) continue;
    const lock = lockOf(o, st); if (lock) locked.push({ o, lock });
  }
  if (!locked.length) return [];
  locked.sort((a, b) => a.o.lvl - b.o.lvl || a.o.tier - b.o.tier);
  const lines = [VOICE[key].open, ...locked.slice(0, MAX_LISTED).map(({ o, lock }) => offerLine(o, lock, key))];
  if (locked.length > MAX_LISTED) { const n = locked.length - MAX_LISTED; lines.push(L(`ויש עוד ${n} אחרי אלה, בהמשך הדרך.`, `And ${n} more lie beyond these, further along your road.`, `Y hay ${n} más después de estas, más adelante en tu camino.`)); }
  lines.push(VOICE[key].close);
  return lines;
}
