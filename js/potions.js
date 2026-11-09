// The ten tiers of healing draughts and the ten tiers of nectar (Roy 1.11: "ten tiers of HP potions and ten tiers of mana
// potions, each one relevant to higher levels"). Pure data and rules, no imports: weapons.js builds the 20 ITEMS from TIERS
// (ids potion_hp, potion_hp2 .. potion_hp10, potion_mp, potion_mp2 .. potion_mp10; tier 1 keeps its old ids, so every save,
// quest reward, drop table and test that names potion_hp / potion_mp is unchanged), ui.js paints their icons, itemkit.js and
// weapons.js their 3D flasks, shops.js sells them by town level, drops.js drops them by monster level, main.js drinks them.
//
// ROY 08.11 ("all kinds of mana and health potions sold in every city, mainly by AMOUNT, not percentages, but cheap"): the ten
// tiers and their 20 ids are unchanged (so every save, quest reward, drop table, the server's item list and the HUD keys work as
// ever); what moved is HOW MUCH and HOW DEAR and WHERE:
//   * tiers 2-9 are now FLAT draughts: a flat amount of health / mana (the old floors for health; for mana 42% of what the four
//     jobs' average hero has in the middle of the band, vitals.js), with only a small percentage (12% / 15%) behind it so the
//     very top of a band, or a hero who outgrew it, still gets something. Tier 1 (the 40% / 50% draught) and tier 10 (60% / 70%)
//     stay the percentage ones, which scale with any pool (a wizard's, a warrior's).
//   * the price is cheap and by TIER, not by the town's level: 3 drachmas for the first health draught up to 13 for the tenth
//     (nectar x1.25), about 6-12% of what one kill pays at the tier's own level from tier 5 (below that the 3-6 drachma floor decides; price() below)
//   * every temple (campaign and online) sells ALL TEN tiers of both kinds; a tier whose band the hero has not reached yet shows
//     greyed with "From level N" (shops.js), so a level-5 hero cannot stock up on tier-10 draughts
// HOW MUCH A DRAUGHT RESTORES: max(pct x the hero's max, flat). A hero's base max HP is 82 + 18 L and base max MP 42 + 8 L
// (pacing.js heroStats; online stat points and gear add on top, so a real hero has a little more), so a plain percentage keeps
// up with her level by itself (tier 1: 40% health / 50% mana, the old numbers, no flat part). From tier 2 each draught also
// has a FLAT floor: what its percentage heals a hero in the MIDDLE of the tier's level band, so a hero who has just reached
// the band is healed a little more than the percentage says, and one who has outgrown it gets the percentage (a tier-2
// draught at level 100 is a plain 42% sip, which is why the higher tiers cost more and the HUD key reaches for them first).
// The percentage rises slowly (health 40% -> 60%, mana 50% -> 70%), the flat floors rise with the band.
//
//   tier  from level  band      health: pct / flat   mana: pct / flat   price x (tier-1 price at max(town level, from level))
//    1       1        1-9         40% /    -          50% /   -          1.0   (exactly the old prices)
//    2      10       10-24        42% /  165          52% /  95          1.3
//    3      25       25-44        44% /  305          54% / 170          1.6
//    4      45       45-69        46% /  510          56% / 280          2.0
//    5      70       70-99        48% /  765          58% / 415          2.4
//    6     100      100-139       50% / 1110          60% / 595          2.9
//    7     140      140-184       52% / 1560          62% / 830          3.5
//    8     185      185-234       54% / 2075          64% / 1095         4.2
//    9     235      235-279       56% / 2635          66% / 1385         5.0
//   10     280      280-300       60% / 3180          70% / 1655         6.0
// (the flat columns are computed below from the two formulas; this table is the same numbers, rounded to 5)
//
// WHERE: a town's priest sells the tier of the town's level and the one below it (a town under level 10 sells only tier 1);
// a monster, a boss, a chest drops the tier of its own level; the HUD keys (1 / 2) drink the best tier she carries whose band
// she has reached, else the lowest she carries (bestPotion).
export const TIER_FROM = [1, 10, 25, 45, 70, 100, 140, 185, 235, 280];       // the level each tier is meant for (the top of the last band is MAX_LEVEL)
export const TIER_MAX_LEVEL = 300;
export const HP_PCT = [.40, .12, .12, .12, .12, .12, .12, .12, .12, .60]; // (Roy 08.11: the flat tiers keep a small share; tiers 1 and 10 are the percentage draughts)
export const MP_PCT = [.50, .15, .15, .15, .15, .15, .15, .15, .15, .70];
export const PRICE_MUL = [1, 1.3, 1.6, 2, 2.4, 2.9, 3.5, 4.2, 5, 6]; // (the old price ladder; kept for the drops' and tests' sake, price() no longer reads it)
import { meanMp, neutralHp, neutralMp } from './vitals.js';
export const baseHp = (L) => neutralHp(L); // = 82 + 18 L, pacing.js heroStats with no job (checked by tests/potions.mjs)
export const baseMp = (L) => neutralMp(L); // = 42 + 8 L
const mid = (k) => Math.floor((TIER_FROM[k] + (k < 9 ? TIER_FROM[k + 1] - 1 : TIER_MAX_LEVEL)) / 2); // the middle of tier k's band (k from 0)
const flat5 = (v) => Math.round(v / 5) * 5;
// a flat draught restores this share of the pool at the middle of its band (health: the neutral pool = exactly the old floors, so nobody in a band heals less health than before; mana: the four jobs' average pool)
export const FLAT_HP = [0, .42, .44, .46, .48, .50, .52, .54, .56, .60], FLAT_MP = FLAT_HP.map((v) => +(v * .7).toFixed(3)); // (mana: 70% of the health shares, because the four jobs' average pool is bigger than the old one and the old shares would refill a warrior's whole bar; the result is about the old mana floors)

// the liquid colours: red-to-gold for health, blue-to-silver for mana (every one different: the icon, the flask, the HUD slot)
export const HP_COLORS = ['#d42a36', '#ec5a2a', '#f08a28', '#e8b82a', '#8cc43a', '#22b27a', '#e0489a', '#a54ae0', '#f4a0a0', '#ffd24a'];
export const MP_COLORS = ['#2f6dff', '#2f9bff', '#2fd0e8', '#34d6b0', '#5a5cff', '#7a3ae0', '#b04ce8', '#e04ccc', '#a8d8ff', '#e8f0ff'];

// names: Greek flavour, he / en / es
const HP_NAMES = [
  { he: 'שיקוי ריפוי', en: 'Healing Draught', es: 'Brebaje curativo' },
  { he: 'תמצית היגיאה', en: "Hygieia's Tonic", es: 'Tónico de Higía' },
  { he: 'אליקסיר אסקלפיוס', en: 'Asclepian Elixir', es: 'Elixir de Asclepio' },
  { he: 'מִשחת פאיון', en: "Paeon's Salve", es: 'Ungüento de Peón' },
  { he: 'תרופת כירון', en: "Chiron's Remedy", es: 'Remedio de Quirón' },
  { he: 'שיקוי הפנאקיאה', en: 'Panacea Draught', es: 'Poción de la Panacea' },
  { he: 'אליקסיר פיבוס', en: 'Phoebus Elixir', es: 'Elixir de Febo' },
  { he: 'אמברוזיה', en: 'Ambrosia', es: 'Ambrosía' },
  { he: 'עוצמתו של הרקלס', en: "Heracles' Vigour", es: 'Vigor de Heracles' },
  { he: 'שיקוי האלמוות', en: 'Draught of the Immortals', es: 'Poción de los Inmortales' },
];
const MP_NAMES = [
  { he: 'צוף האלים', en: 'Nectar', es: 'Néctar' },
  { he: 'לגימת המוזות', en: "Muses' Sip", es: 'Sorbo de las Musas' },
  { he: 'טל ההליקון', en: 'Dew of Helicon', es: 'Rocío del Helicón' },
  { he: 'מי קסטליה', en: 'Castalian Spring', es: 'Aguas de Castalia' },
  { he: 'שיקוי האורקל', en: "Oracle's Draught", es: 'Poción del Oráculo' },
  { he: 'טל הירח של הקטה', en: "Hecate's Moondew", es: 'Rocío lunar de Hécate' },
  { he: 'חלב הירח של סלנה', en: "Selene's Moonmilk", es: 'Leche lunar de Selene' },
  { he: 'צוף אור הכוכבים', en: 'Starlight Nectar', es: 'Néctar de luz estelar' },
  { he: 'צוף האולימפוס', en: 'Olympian Nectar', es: 'Néctar del Olimpo' },
  { he: 'גביע זאוס', en: "Zeus' Cup", es: 'Copa de Zeus' },
];
// descriptions: flavour first, then the amount (the same sentence the old two had)
const HP_FLAV = [
  { he: 'יין אדום ממקדש אסקלפיוס, סמיך מעשבים.', en: "Red wine from Asclepius' temple, thick with herbs.", es: 'Vino tinto del templo de Asclepio, espeso de hierbas.' },
  { he: 'מי מעיין וקמומיל מקודשים לבת אסקלפיוס.', en: "Spring water and chamomile blessed for Asclepius' daughter.", es: 'Agua de manantial y manzanilla bendecidas para la hija de Asclepio.' },
  { he: 'שמן זית, דבש ועשבי מרפא, מזוג בידי כוהני המקדש.', en: 'Olive oil, honey and healing herbs, mixed by the temple priests.', es: 'Aceite de oliva, miel y hierbas curativas, mezclados por los sacerdotes del templo.' },
  { he: 'משחה נוזלית של האל המרפא של האולימפוס.', en: 'A flowing balm of the physician of Olympus.', es: 'Un bálsamo líquido del médico del Olimpo.' },
  { he: 'עשבי ההר של הקנטאור החכם, שריפא גיבורים.', en: 'Mountain herbs of the wise centaur who tended heroes.', es: 'Hierbas de montaña del sabio centauro que curó a héroes.' },
  { he: 'תרופה אחת לכל פצע, כך אומרים.', en: 'One cure for every wound, so they say.', es: 'Una cura para cada herida, dicen.' },
  { he: 'אור שמש נוזלי, חם כמו קרני אפולו.', en: "Liquid sunlight, warm as Apollo's rays.", es: 'Luz de sol líquida, cálida como los rayos de Apolo.' },
  { he: 'מאכל האלים. מי שטעם אותו שוכח מה זה כאב.', en: 'The food of the gods. Whoever tastes it forgets what pain is.', es: 'El alimento de los dioses. Quien lo prueba olvida qué es el dolor.' },
  { he: 'כוחו של בן זאוס, שנלחם בהידרה ובאריה.', en: 'The strength of the son of Zeus, who fought the Hydra and the lion.', es: 'La fuerza del hijo de Zeus, que luchó contra la Hidra y el león.' },
  { he: 'טיפה מהגביע שמחזיק את האלמוות.', en: 'A drop from the cup that holds immortality.', es: 'Una gota de la copa que guarda la inmortalidad.' },
];
const MP_FLAV = [
  { he: 'לגימה ממשקה האלים.', en: 'A sip of the drink of the gods.', es: 'Un sorbo de la bebida de los dioses.' },
  { he: 'מים מזמרים, בידי תשע האחיות.', en: 'Singing water, poured by the nine sisters.', es: 'Agua que canta, vertida por las nueve hermanas.' },
  { he: 'טיפות טל מהר המוזות, צלולות ומתוקות.', en: "Dewdrops from the Muses' mountain, clear and sweet.", es: 'Gotas de rocío del monte de las Musas, claras y dulces.' },
  { he: 'המעיין שמעורר שירה, קר כקרח.', en: 'The spring that wakes poetry, cold as ice.', es: 'La fuente que despierta la poesía, fría como el hielo.' },
  { he: 'אדים מדלפי, בקבוק שמדבר בחידות.', en: 'Vapours from Delphi, a flask that speaks in riddles.', es: 'Vapores de Delfos, un frasco que habla en acertijos.' },
  { he: 'טל שנאסף בליל סהר ללא כוכבים.', en: 'Dew gathered on a starless new-moon night.', es: 'Rocío recogido en una noche de luna nueva sin estrellas.' },
  { he: 'נוזל לבן וקריר, חלבה של אלת הירח.', en: 'A cool white liquid, the milk of the moon goddess.', es: 'Un líquido blanco y fresco, la leche de la diosa de la luna.' },
  { he: 'צוף שנוצק מאור הכוכבים עצמו.', en: 'Nectar poured from starlight itself.', es: 'Néctar vertido de la propia luz de las estrellas.' },
  { he: 'הצוף שנשתה בשולחנות הפסגה.', en: 'The nectar drunk at the tables on the summit.', es: 'El néctar que se bebe en las mesas de la cumbre.' },
  { he: 'הגביע שממנו שותה מלך האלים.', en: 'The cup from which the king of the gods drinks.', es: 'La copa de la que bebe el rey de los dioses.' },
];

export const idOf = (kind, tier) => (tier <= 1 ? 'potion_' + kind : 'potion_' + kind + tier);
export const parseId = (id) => { const m = /^potion_(hp|mp)(\d{0,2})$/.exec(id || ''); if (!m) return null; const tier = m[2] ? +m[2] : 1; return tier <= 10 && tier >= 1 && (!m[2] || tier >= 2) ? { kind: m[1], tier } : null; };
// the name of the tier's small UI sprite (ui.js 'pi-' + this): potion, potion2 .. potion10, potion-mp, potion-mp2 ..
export const iconName = (id) => { const P = parseId(id); return P ? (P.kind === 'mp' ? 'potion-mp' : 'potion') + (P.tier > 1 ? P.tier : '') : 'potion'; };
export const ids = (kind) => TIER_FROM.map((_, i) => idOf(kind, i + 1));
export const ALL_IDS = [...ids('hp'), ...ids('mp')];

// the tier (1..10) meant for a level
export function tierForLevel(lv) { lv = Math.max(1, Math.floor(+lv || 1)); let t = 1; for (let i = 0; i < 10; i++) if (lv >= TIER_FROM[i]) t = i + 1; return t; }
// the id of the draught of this kind for a monster / chest / town of this level (drops)
export const mulForLevel = (lv) => PRICE_MUL[tierForLevel(lv) - 1];
export const forLevel = (kind, lv) => idOf(kind, tierForLevel(lv));

// the table row of every tier: what weapons.js turns into an item
export const TIERS = TIER_FROM.map((from, i) => {
  // health: the neutral pool in the middle of the band (= the old floors); mana: the four jobs' average pool there
  const tier = i + 1, fh = flat5(FLAT_HP[i] * baseHp(mid(i))), fm = flat5(FLAT_MP[i] * meanMp(mid(i)));
  return {
    tier, from, to: i < 9 ? TIER_FROM[i + 1] - 1 : TIER_MAX_LEVEL, mul: PRICE_MUL[i],
    hp: { id: idOf('hp', tier), color: HP_COLORS[i], name: HP_NAMES[i], flav: HP_FLAV[i], pct: HP_PCT[i], flat: fh },
    mp: { id: idOf('mp', tier), color: MP_COLORS[i], name: MP_NAMES[i], flav: MP_FLAV[i], pct: MP_PCT[i], flat: fm },
  };
});

// the description's amount sentence (he / en / es): a flat draught says its amount first, a percentage one its percentage
export function amountText(kind, pct, flat) {
  const p = Math.round(pct * 100);
  if (flat && p < 30) return kind === 'hp'
    ? { he: `משיב ${flat} חיים (או ${p}% מהחיים, אם זה יותר).`, en: `Restores ${flat} health (or ${p}% of your health, if that is more).`, es: `Restaura ${flat} de salud (o el ${p}% de tu salud, si es más).` }
    : { he: `משיבה ${flat} מאנה (או ${p}% מהמאנה, אם זה יותר).`, en: `Restores ${flat} mana (or ${p}% of your mana, if that is more).`, es: `Restaura ${flat} de maná (o el ${p}% de tu maná, si es más).` };
  if (kind === 'hp') return { he: `משיב ${p}% מהחיים${flat ? ` (לפחות ${flat})` : ''}.`, en: `Restores ${p}% of your health${flat ? ` (at least ${flat})` : ''}.`, es: `Restaura el ${p}% de tu salud${flat ? ` (al menos ${flat})` : ''}.` };
  return { he: `משיבה ${p}% מהמאנה${flat ? ` (לפחות ${flat})` : ''}.`, en: `Restores ${p}% of your mana${flat ? ` (at least ${flat})` : ''}.`, es: `Restaura el ${p}% de tu maná${flat ? ` (al menos ${flat})` : ''}.` };
}
export const levelText = (tier) => (tier > 1 ? { he: ` מיועד מרמה ${TIER_FROM[tier - 1]}.`, en: ` Meant for level ${TIER_FROM[tier - 1]} and up.`, es: ` Pensada para el nivel ${TIER_FROM[tier - 1]} en adelante.` } : { he: '', en: '', es: '' });

// how much a draught restores to a hero with these maximums: { hp, mp } (only the one it restores is non-zero)
export function heal(restore, maxHp, maxMp) {
  const R = restore || {};
  return { hp: R.hp ? Math.max(R.hp * maxHp, R.hpMin || 0) : 0, mp: R.mp ? Math.max(R.mp * maxMp, R.mpMin || 0) : 0 };
}

// the shop's price for a draught (Roy 08.11, cheap): by TIER, the same in every town. Health: the larger of 2 + tier drachmas and
// 3.6% of the coins one kill drops on average at the tier's mid level (60% of kills drop 2 + 1.2 L: rpg.js lootFor); nectar
// x1.25. 3, 4, 5, 6, 7, 8, 9, 10, 11, 13 for health; 4, 5, 6, 8, 9, 10, 11, 13, 14, 16 for nectar. lv is accepted and ignored.
export const KILL_COIN = (L) => .6 * (2 + 1.2 * L);
export const PRICE_KILL_SHARE = .036;
export function price(id, lv) {
  const P = parseId(id); if (!P) return 0;
  const hp = Math.max(2 + P.tier, Math.round(PRICE_KILL_SHARE * KILL_COIN(mid(P.tier - 1))));
  return P.kind === 'mp' ? Math.round(hp * 1.25) : hp;
}
// what every town sells: the whole ladder of the kind (Roy 08.11), lower tiers first. townLv is accepted and ignored
export function stockFor(kind, townLv) { return ids(kind); }
// may a hero of this level buy the draught? A tier's band must be reached (tier 1: always)
export const buyable = (id, heroLevel) => { const P = parseId(id); return !!P && heroLevel >= TIER_FROM[P.tier - 1]; };

// the HUD key: which draught of this kind she drinks. have(id) -> how many she carries. The highest tier she carries whose
// level band she has reached; if she has reached none of them, the lowest she carries. null when she carries none.
export function bestPotion(kind, heroLevel, have) {
  const mine = ids(kind).map((id, i) => ({ id, tier: i + 1, n: have(id) | 0 })).filter((x) => x.n > 0);
  if (!mine.length) return null;
  const reached = mine.filter((x) => TIER_FROM[x.tier - 1] <= heroLevel);
  return (reached.length ? reached[reached.length - 1] : mine[0]).id;
}
// the liquid's lighter and darker shades (icons, flasks)
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function shade(hex, to, k) { const a = hexToRgb(hex), b = hexToRgb(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); }
export const lighter = (hex, k = .45) => shade(hex, '#ffffff', k);
export const darker = (hex, k = .4) => shade(hex, '#000000', k);
