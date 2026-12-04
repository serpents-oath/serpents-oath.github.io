// Roy 03.12 (CAMPAIGN ONLY): campaign difficulty, four permanent tiers per save: MORTAL (easy), HERO (normal, the baseline),
// DEMIGOD (hard), TITAN (extreme). Spec: SerpentsOath_Campaign_Difficulty.md (v1.0).
//
// This module is pure data and pure functions: the one catalog (ids, names, accents, every multiplier and the boss-mechanic
// profile), the validation of a save's `campaignDifficulty` field and the resolver that turns a tier id into an immutable
// "context" (ctx). There is no mutable state here and nothing that reads a mode: the campaign's page puts the ctx on its own game
// object (`g.camp`, js/main.js) and ONLINE never does, so every hook (`g.camp` is null) is an identity there. Never import this
// from js/online/.
//
// Where the numbers are used (each exactly once):
//   regIn / bossIn   js/entities.js Player.damage: before her guard and the sets' protections, by the blow's source (o.cat)
//   out              js/entities.js Enemy.damage: every blow from her side, before the level gate and the monster's own defences
//   hpK              js/entities.js Enemy constructor: a boss's max HP, once, from its base value at spawn
//   rate / rec       js/campaign/cboss.js begin() and the story bosses' own begin(): wind-up / rate, recovery x rec
//   adv / ext        js/campaign/cbvariants.js: DEMIGOD+ and TITAN-only attacks; easy: MORTAL's simplified profile
// Tuning is centralised in TIERS below; CONFIG_VERSION is recorded in the save at selection and must be bumped when a tier's
// numbers are re-tuned. The selected tier (its id) never changes with tuning.
export const CONFIG_VERSION = 1;
export const TIER_IDS = Object.freeze(['mortal', 'hero', 'demigod', 'titan']);

const T = (o) => Object.freeze({ ...o, mult: Object.freeze(o.mult), tag: Object.freeze(o.tag), desc: Object.freeze(o.desc) });
export const TIERS = Object.freeze({
  mortal: T({
    id: 'mortal', order: 0, name: 'MORTAL', label: 'EASY', accent: '#64A879', ink: '#8fd3a4', trim: '#b07a3a', motif: 'wreath', profile: 'forgiving',
    tag: { en: 'Live the legend.', he: 'לחיות את האגדה.' },
    desc: {
      en: 'Experience the story with forgiving combat. Enemies deal less damage, your attacks hit harder, and bosses have less health, slower attacks and fewer dangerous combinations. Ideal for players who want to explore the campaign and its story.',
      he: 'לחוות את הסיפור בקרב סלחני. אויבים פוגעים פחות, המכות שלך חזקות יותר, ולבוסים יש פחות חיים, התקפות איטיות יותר ופחות שילובים מסוכנים. מתאים למי שרוצה לטייל בקמפיין ובסיפור.',
    },
    mult: { regIn: .65, out: 1.25, bossHp: .8, bossIn: .7, rate: .85, rec: 1.2 },
  }),
  hero: T({
    id: 'hero', order: 1, name: 'HERO', label: 'NORMAL', accent: '#5D93D6', ink: '#8db9ee', trim: '#aeb9c8', motif: 'shield', profile: 'core', recommended: true,
    tag: { en: 'The journey as intended.', he: 'המסע כפי שנועד.' },
    desc: {
      en: 'The campaign as intended. Balanced damage, standard boss health and attack speed, and all core boss mechanics. Recommended for a first playthrough.',
      he: 'הקמפיין כפי שנועד. נזק מאוזן, חיי בוסים ומהירות התקפה רגילים, וכל מכניקות הליבה של הבוסים. מומלץ למשחק ראשון.',
    },
    mult: { regIn: 1, out: 1, bossHp: 1, bossIn: 1, rate: 1, rec: 1 },
  }),
  demigod: T({
    id: 'demigod', order: 2, name: 'DEMIGOD', label: 'HARD', accent: '#D39A42', ink: '#eec078', trim: '#c9a24e', motif: 'flame', profile: 'advanced',
    tag: { en: 'Rise beyond mortal limits.', he: 'לעלות מעבר לגבולות בני התמותה.' },
    desc: {
      en: 'Enemies hit harder and your attacks deal less damage. Bosses are tougher and faster, with exclusive attacks and more demanding combinations. Precise dodges, positioning and skill timing matter.',
      he: 'אויבים פוגעים חזק יותר והמכות שלך חלשות יותר. הבוסים עמידים ומהירים יותר, עם התקפות בלעדיות ושילובים תובעניים. התחמקות מדויקת, מיקום ותזמון כישורים קובעים.',
    },
    mult: { regIn: 1.35, out: .85, bossHp: 1.25, bossIn: 1.4, rate: 1.15, rec: .9 },
  }),
  titan: T({
    id: 'titan', order: 3, name: 'TITAN', label: 'EXTREME', accent: '#D94B4B', ink: '#ff9090', trim: '#6a4a2a', motif: 'chains', profile: 'extreme',
    tag: { en: 'Even the gods will fear your resolve.', he: 'אפילו האלים יפחדו מהנחישות שלך.' },
    desc: {
      en: 'The ultimate test. Enemies are lethal, your attacks deal less damage, and bosses are faster and more resilient. Exclusive mechanics, layered patterns and shorter recovery windows demand mastery of the entire combat system.',
      he: 'המבחן האולטימטיבי. האויבים קטלניים, המכות שלך חלשות יותר, והבוסים מהירים ועמידים יותר. מכניקות בלעדיות, דפוסים שכבתיים וחלונות התאוששות קצרים דורשים שליטה בכל מערכת הקרב.',
    },
    mult: { regIn: 1.75, out: .7, bossHp: 1.5, bossIn: 1.8, rate: 1.3, rec: .8 },
  }),
});
// shown before a choice is confirmed (spec section 2)
export const WARNING = Object.freeze({ en: 'Difficulty is permanent for this save. You cannot change it after confirming.', he: 'הקושי קבוע לשמירה הזאת. אי אפשר לשנות אותו אחרי האישור.' });
export const LEGACY_COPY = Object.freeze({ en: 'Choose a permanent difficulty for this existing campaign. Your progress will be preserved.', he: 'בחרו קושי קבוע לקמפיין הקיים הזה. ההתקדמות שלכם תישמר.' });
// the shortest a boss's protected tell may become when the attack rate speeds it up (seconds): never below min(base, this)
export const WIND_FLOOR = .6;
// MORTAL's simplified profile: a phase's attacks of this weight of blow (def.mul) or more are left out while another remains
export const MORTAL_MUL_CAP = 1.4;

export const isTierId = (id) => typeof id === 'string' && TIER_IDS.includes(id);
const ctxCache = new Map(); // (constants only: one frozen ctx per tier; nothing mutable, nothing mode-dependent)
// the context a combat hook reads: one frozen object per tier, built once. null for an id that is not a tier.
export function ctxFor(id) {
  if (!isTierId(id)) return null;
  let c = ctxCache.get(id);
  if (!c) {
    const D = TIERS[id], m = D.mult, o = TIER_IDS.indexOf(id);
    c = Object.freeze({
      id, ver: CONFIG_VERSION, out: m.out, hpK: m.bossHp, rate: m.rate, rec: m.rec,
      inK: Object.freeze({ reg: m.regIn, boss: m.bossIn, script: 1 }), // (script: a story blow, a percentage-of-health sting or an instant death: never scaled)
      easy: id === 'mortal', adv: o >= 2, ext: o >= 3,
    });
    ctxCache.set(id, c);
  }
  return c;
}
// the pure resolver for one blow: the multiplier a blow of category `cat` on the hero gets in the given ctx (null: identity)
export const incomingK = (ctx, cat) => (ctx ? ctx.inK[cat || 'reg'] ?? 1 : 1);
export const outgoingK = (ctx) => (ctx ? ctx.out : 1);
// the blow's category by its source: a boss (any enemy that is one) or a regular monster
export const catOf = (e) => (e && e.boss ? 'boss' : 'reg');

// ---- the save's field. A missing field (a save from before this feature) and a corrupt one are different states.
//   { id, locked: true, selectedAt: ISO string, configVersionAtSelection: integer >= 1 }
export function makeRecord(id, now = Date.now()) {
  if (!isTierId(id)) throw new Error('not a difficulty: ' + id);
  return { id, locked: true, selectedAt: new Date(now).toISOString(), configVersionAtSelection: CONFIG_VERSION };
}
export function validRecord(r) {
  return !!r && typeof r === 'object' && !Array.isArray(r) && isTierId(r.id) && r.locked === true && typeof r.selectedAt === 'string'
    && Number.isFinite(Date.parse(r.selectedAt)) && Number.isInteger(r.configVersionAtSelection) && r.configVersionAtSelection >= 1;
}
// -> { state: 'legacy' | 'ok' | 'corrupt', id?: tier id }   (d: a slot record)
export function stateOf(d) {
  if (!d || typeof d !== 'object' || !('campaignDifficulty' in d)) return { state: 'legacy' };
  return validRecord(d.campaignDifficulty) ? { state: 'ok', id: d.campaignDifficulty.id } : { state: 'corrupt' };
}
export const pct = (x) => Math.round(x * 100) + '%';
// a boss attack's wind-up under the tier's attack rate: baseline / rate. A rate over 1 never takes a tell below min(baseline, floor);
// a slower rate (MORTAL) just stretches it. `floor` is an attack's own tested minimum (def.windFloor), else WIND_FLOOR.
export const windFor = (wind, rate, floor = WIND_FLOOR) => (rate > 1 ? Math.max(Math.min(wind, floor), wind / rate) : wind / rate);
// a story boss's attack record A ({ wind, end }, the wind-up and the end of its whole act) under the tier: the wind-up by the attack rate,
// the end moved by the same amount (what happens after the contact frame keeps its own length; the recovery between attacks is scaled
// by ctx.rec where the boss sets it). ctx null: nothing.
export function paceAttack(ctx, A) { if (!ctx) return; const w = A.wind; A.wind = windFor(w, ctx.rate, A.windFloor); if (A.end != null) A.end += A.wind - w; }
