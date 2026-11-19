// POTIONS V1 (Roy 19.11, the "HP/MP useables 160 v1" package; potionlook.js, potionart.js, tools/potionicons_build.py): every
// draught below keeps its id, effect, price, stack, shops, drops and quests; it takes the NAME and the PICTURE of a package
// candidate (applyLook below: potionlook.js LOOK; iconName: the per-draught sprite names, the starting two now pot-hp / pot-mp
// so the shared 'potion' / 'potion-mp' glyphs of the HUD's empty keys and the stats stay as they were). And a PROPOSED LADDER,
// LADDER_V1, OFF (LADDER_V1_ON; ?potv1=1 turns it on in a dev run): two larger health sizes, four larger mana sizes (the
// measured pools of high-level warriors and mages outgrow the ladder's +3180 / +2090) and 75% of health / of mana as a rare
// boss-cave drop. While it is off none of the eight is an item (not in DEF, ITEMS, a shop, a drop or a GM list); on, they are
// registered, sold by stockFor and dropped by ladderDrops, online only once the server lists them (migration
// 20261226120000_potions_v1.sql). Numbers and reasons: potions_audit/Balance_Simulations.md (shared folder).
//
// POTIONS178 (Roy 15.11, the whole spec: "skills above the character's level cannot be bought. There should be no high-level
// potions: every potion can always be bought, just play with their price. Most potions should restore HP / mana not by
// percentage but by a NUMBER; the bigger the number the dearer (but also a little better value), so someone with 500 HP has
// no reason to buy a potion that restores 1000. Percentage potions can be sold too, 30%, 25%, 50%, 100%, and even potions that
// give both mana and health by percentage or by number, but those should be relatively expensive. Potions are sold by town:
// the first town, ELAIA, mainly starter potions"). What this file now says (it supersedes the 08.11 notes below where they differ):
//   * NO LEVEL GATE on any draught (buyable() is always true; the shops mark nothing "From level N" on a potion).
//   * the FLAT LADDER, ten sizes of each kind: potion_hp1 / potion_mp1 (new: +70 health / +40 mana, the starter draughts) and
//     the old ids potion_hp2 .. potion_hp10 / potion_mp2 .. potion_mp10, now pure numbers (the 08.11 floors, no percentage
//     behind them; tier 10, which was 60% / 70% with those floors, is now its floor: +3180 / +2090).
//   * PRICE BY SIZE (price()): points x a price per point that falls gently with the size, 3/70 of a drachma a health point
//     at +70 down to ~17% less at +3180 (PPP_EXP); a mana point costs x1.25 (the old nectar ratio).
//   * the PERCENTAGE LINE (sold from town level 15): 25%, 30%, 50%, 100% of health, the same of mana (new ids potion_hpp25 ..
//     potion_mpp100), and the COMBINED draughts (both pools): by number, potion_both1 .. potion_both10 (a tier's health and
//     mana together, from town level 10), by percentage potion_bothp30 / p50 / p100 (from town level 18). Expensive on
//     purpose: a percentage draught is priced as what it restores to a level-300 hero (the most it can ever restore) x1.25,
//     so it is never a bargain against the ladder; a combined one by number x1.2 the two draughts, by percentage x1.1.
//   * the old potion_hp / potion_mp (40% health / 50% mana) are UNCHANGED (effect, price, sale price): the starting satchel,
//     the quests and the drops of levels 1-9 still give them; no shop stocks them any more (a 40% draught for 3 drachmas
//     would be the cheapest heal a level-300 hero could buy), except online while the server does not know the new ids.
//   * WHERE (stockFor): a town of level lv (shops.js townLevel; the halls' sellers: her own level) sells the ladder tiers
//     T-2 .. T+1 of both kinds (T = the tier of lv: Elaia, a level-1 town, sells tiers 1 and 2), the combined ones by
//     number T-1 .. T+1 from level 10, the percentage line from 15, the combined percentage ones from 18.
//   * ONLINE: the 23 new ids exist on the server only after migration 20261216100000_potions178.sql (private.ac_items; an
//     unknown id in a save is an anticheat flag). Until the server answers public.potion_ids() with them (serverKnows /
//     setServerIds, js/online/jobshops.js asks), an online shop sells what it sold before: potion_hp / potion_mp in place
//     of tier 1, no percentage or combined line. Drops, quests and caves name only the old 20 ids, so nothing else changes.
//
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
// (potions178: only tier 1, potion_hp / potion_mp, keeps a percentage; tiers 2-10 restore their flat amount and nothing else)
export const HP_PCT = [.40, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export const MP_PCT = [.50, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export const PRICE_MUL = [1, 1.3, 1.6, 2, 2.4, 2.9, 3.5, 4.2, 5, 6]; // (the old price ladder; kept for the drops' and tests' sake, price() no longer reads it)
import { meanHp, meanMp, neutralHp, neutralMp } from './vitals.js';
import { LOOK, HE_VERB } from './potionlook.js';
export const baseHp = (L) => neutralHp(L); // = 82 + 18 L, pacing.js heroStats with no job (checked by tests/potions.mjs)
export const baseMp = (L) => neutralMp(L); // = 42 + 8 L
const mid = (k) => Math.floor((TIER_FROM[k] + (k < 9 ? TIER_FROM[k + 1] - 1 : TIER_MAX_LEVEL)) / 2); // the middle of tier k's band (k from 0)
const flat5 = (v) => Math.round(v / 5) * 5;
// a flat draught restores this share of the pool at the middle of its band (health: the neutral pool = exactly the old floors, so nobody in a band heals less health than before; mana: the four jobs' average pool)
export const FLAT_HP = [0, .42, .44, .46, .48, .50, .52, .54, .56, .60], FLAT_MP = FLAT_HP.map((v) => +(v * .7).toFixed(3)); // (mana: 70% of the health shares, because the four jobs' average pool is bigger than the old one and the old shares would refill a warrior's whole bar; the result is about the old mana floors)
// potions178: the ladder's first size (potion_hp1 / potion_mp1): about 40% of a level-5 hero's health and her mana
export const START_HP = 70, START_MP = 40;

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


// ---------------------------------------------------------------------------------------------------- potions178: the new draughts
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
// the ladder's first size (new ids: potion_hp1 / potion_mp1)
const START = {
  hp: { color: '#c81e4a', name: { he: 'שיקוי ריפוי קטן', en: 'Small Healing Draught', es: 'Brebaje curativo pequeño' },
    flav: { he: 'בקבוקון חרס קטן של יין מתובל ממקדש אסקלפיוס.', en: "A small clay vial of spiced wine from Asclepius' temple.", es: 'Un frasco de barro pequeño con vino especiado del templo de Asclepio.' } },
  mp: { color: '#5a8cff', name: { he: 'צוף קטן', en: 'Small Nectar', es: 'Néctar pequeño' },
    flav: { he: 'כמה טיפות מתוקות של צוף, מספיק ללחש או שניים.', en: 'A few sweet drops of nectar, enough for a spell or two.', es: 'Unas gotas dulces de néctar, suficientes para un hechizo o dos.' } },
};
// the percentage line: [percent, colour, name, flavour] for health, mana and both
const PCT_LINE = {
  hp: [
    [25, '#f06070', { he: 'בקבוקון אפיונה', en: 'Vial of Epione', es: 'Vial de Epíone' }, { he: 'אפיונה מרגיעה כל כאב, ורבע מהגוף חוזר לעצמו.', en: 'Epione soothes every pain, and a quarter of the body mends.', es: 'Epíone calma todo dolor, y una cuarta parte del cuerpo sana.' }],
    [30, '#e83a5a', { he: 'שיקוי יאסו', en: "Iaso's Draught", es: 'Poción de Yaso' }, { he: 'מבתו של אסקלפיוס, אלת ההחלמה.', en: "From Asclepius' daughter, the goddess of recovery.", es: 'De la hija de Asclepio, diosa de la recuperación.' }],
    [50, '#c01830', { he: 'אליקסיר אקסו', en: "Aceso's Elixir", es: 'Elixir de Aceso' }, { he: 'אקסו סוגרת פצעים, חצי מהדרך בלגימה אחת.', en: 'Aceso closes wounds, half the way in a single sip.', es: 'Aceso cierra las heridas, la mitad del camino en un sorbo.' }],
    [100, '#ff4a1a', { he: 'זוהר איגלה', en: "Aegle's Radiance", es: 'Resplandor de Egle' }, { he: 'האור של אלת הבריאות הזוהרת. גוף שלם, כמו חדש.', en: 'The light of the radiant goddess of health. A whole body, as new.', es: 'La luz de la radiante diosa de la salud. Un cuerpo entero, como nuevo.' }],
  ],
  mp: [
    [25, '#6ab0ff', { he: 'לגימת קליופה', en: "Calliope's Sip", es: 'Sorbo de Calíope' }, { he: 'שיר קצר של המוזה הבכירה.', en: 'A short song of the eldest Muse.', es: 'Un canto breve de la musa mayor.' }],
    [30, '#4a7af0', { he: 'שיקוי קליאו', en: "Clio's Draught", es: 'Poción de Clío' }, { he: 'מוזת ההיסטוריה זוכרת כל לחש.', en: 'The Muse of history remembers every spell.', es: 'La musa de la historia recuerda cada hechizo.' }],
    [50, '#2a40c0', { he: 'אליקסיר אורניה', en: "Urania's Elixir", es: 'Elixir de Urania' }, { he: 'נמזג מהכוכבים של מוזת השמיים.', en: 'Poured from the stars of the Muse of the heavens.', es: 'Vertido de las estrellas de la musa de los cielos.' }],
    [100, '#1a8aff', { he: 'באר מנמוסינה', en: "Mnemosyne's Well", es: 'Pozo de Mnemósine' }, { he: 'מי הזיכרון של אם המוזות. כל המאנה חוזרת.', en: 'The waters of memory of the Muses\' mother. All the mana returns.', es: 'Las aguas de la memoria de la madre de las musas. Todo el maná regresa.' }],
  ],
  both: [
    [30, '#e86ad8', { he: 'גביע הבה', en: "Hebe's Cup", es: 'Copa de Hebe' }, { he: 'מגישת האלים מוזגת לגוף ולרוח גם יחד.', en: 'The cupbearer of the gods pours for body and spirit alike.', es: 'La copera de los dioses sirve al cuerpo y al espíritu por igual.' }],
    [50, '#d04ac0', { he: 'גביע גנימדס', en: 'Cup of Ganymede', es: 'Copa de Ganimedes' }, { he: 'מהשולחן של זאוס, צוף ואמברוזיה בכוס אחת.', en: "From Zeus' table, nectar and ambrosia in one cup.", es: 'De la mesa de Zeus, néctar y ambrosía en una copa.' }],
    [100, '#ff8af0', { he: 'איכור', en: 'Ichor', es: 'Icor' }, { he: 'דם האלים. גוף ורוח שלמים בלגימה אחת.', en: 'The blood of the gods. Body and spirit made whole in one sip.', es: 'La sangre de los dioses. Cuerpo y espíritu enteros en un sorbo.' }],
  ],
};
const BOTH_COLORS = ['#a04ab8', '#b25ad0', '#9a3ab0', '#c06ae0', '#8a2aa0', '#d07af0', '#7a1a90', '#e08aff', '#6a0a80', '#f0a0ff'];
const BOTH_NAME = (k) => ({ he: `קיקאון ${ROMAN[k]}`, en: `Kykeon ${ROMAN[k]}`, es: `Kykeon ${ROMAN[k]}` });
const BOTH_FLAV = { he: 'משקה שעורה, דבש ונענע של אלאוסיס: מחזק את הגוף ואת הרוח גם יחד.', en: 'The barley, honey and mint drink of Eleusis: it restores body and spirit alike.', es: 'La bebida de cebada, miel y menta de Eleusis: restaura cuerpo y espíritu por igual.' };

export const idOf = (kind, tier) => (tier <= 1 ? 'potion_' + kind : 'potion_' + kind + tier);
// the ladder's id of a size (tier 1: the new potion_hp1 / potion_mp1; 2-10 the old ids); combined by number: potion_both1 .. 10
export const flatId = (kind, tier) => 'potion_' + kind + tier;
export const pctId = (kind, p) => 'potion_' + (kind === 'both' ? 'bothp' : kind + 'p') + p;
export const ids = (kind) => TIER_FROM.map((_, i) => idOf(kind, i + 1)); // (the old twenty: drops, quests, the HUD keys)
export const ALL_IDS = [...ids('hp'), ...ids('mp')];
export const ladder = (kind) => TIER_FROM.map((_, i) => flatId(kind, i + 1)); // the flat ladder a shop sells (kind hp, mp or both)

// every draught there is: id -> { id, kind ('hp' | 'mp' | 'both'), line ('old' | 'flat' | 'pct'), tier, add: {hp, mp}, pct: {hp, mp}, color, name, flav }
const DEF = new Map();
const def = (o) => { DEF.set(o.id, o); return o; };

// the table row of every tier: what weapons.js turns into an item (tier 1: potion_hp / potion_mp, 40% / 50%; 2-10: flat)
export const TIERS = TIER_FROM.map((from, i) => {
  // health: the neutral pool in the middle of the band (= the old floors); mana: the four jobs' average pool there
  const tier = i + 1, fh = i ? flat5(FLAT_HP[i] * baseHp(mid(i))) : 0, fm = i ? flat5(FLAT_MP[i] * meanMp(mid(i))) : 0;
  const row = {
    tier, from, to: i < 9 ? TIER_FROM[i + 1] - 1 : TIER_MAX_LEVEL, mul: PRICE_MUL[i],
    hp: { id: idOf('hp', tier), color: HP_COLORS[i], name: HP_NAMES[i], flav: HP_FLAV[i], pct: HP_PCT[i], flat: fh },
    mp: { id: idOf('mp', tier), color: MP_COLORS[i], name: MP_NAMES[i], flav: MP_FLAV[i], pct: MP_PCT[i], flat: fm },
  };
  for (const k of ['hp', 'mp']) { const X = row[k]; def({ id: X.id, kind: k, line: i ? 'flat' : 'old', tier, add: { [k]: X.flat }, pct: { [k]: X.pct }, color: X.color, name: X.name, flav: X.flav }); }
  return row;
});
// the amounts of the ladder's ten sizes, by kind
export const FLAT = { hp: [START_HP, ...TIERS.slice(1).map((T) => T.hp.flat)], mp: [START_MP, ...TIERS.slice(1).map((T) => T.mp.flat)] };
// the new draughts (potions178), in the order a shop lists them
export const LINES = [
  ...['hp', 'mp'].map((k) => def({ id: flatId(k, 1), kind: k, line: 'flat', tier: 1, add: { [k]: FLAT[k][0] }, pct: {}, ...START[k] })),
  ...TIER_FROM.map((_, i) => def({ id: flatId('both', i + 1), kind: 'both', line: 'flat', tier: i + 1, add: { hp: FLAT.hp[i], mp: FLAT.mp[i] }, pct: {}, color: BOTH_COLORS[i], name: BOTH_NAME(i), flav: BOTH_FLAV })),
  ...['hp', 'mp', 'both'].flatMap((k) => PCT_LINE[k].map(([p, color, name, flav]) => def({ id: pctId(k, p), kind: k, line: 'pct', tier: 0, add: {}, pct: k === 'both' ? { hp: p / 100, mp: p / 100 } : { [k]: p / 100 }, color, name, flav }))),
];
export const NEW_IDS = LINES.map((x) => x.id);
export const defOf = (id) => DEF.get(id) || null;

// ---------------------------------------------------------------------------------------------------- potions v1: the ladder (OFF)
// one flag for both modes. Off (the default): the eight below are data only. ?potv1=1 turns it on for a dev run (the launcher opens
// the game from a file with no query, so a player cannot); a release that wants it sets LADDER_V1_ON = true and nothing else.
export const LADDER_V1_ON = false || (typeof location !== 'undefined' && /[?&]potv1=1(&|$)/.test(location.search || ''));
// from: the level it is meant for (the HUD key reaches for it from there, a seller of that level stocks it); amounts: about half the
// pool of the job it is for at that level, with the recommended stat points (Balance_Simulations.md): health for a warrior, mana
// for a mage. The 75% ones are sold nowhere: a boss of a boss cave of level LADDER_DROP_FROM or more drops one now and then
export const LADDER_DROP_FROM = 150, LADDER_DROP_P = .08;
export const LADDER_V1 = [
  { id: 'potion_hp11', kind: 'hp', line: 'flat', tier: 11, from: 220, add: { hp: 4200 }, pct: {}, color: '#e83a3a' },
  { id: 'potion_hp12', kind: 'hp', line: 'flat', tier: 12, from: 270, add: { hp: 5800 }, pct: {}, color: '#ff7a3a' },
  { id: 'potion_mp11', kind: 'mp', line: 'flat', tier: 11, from: 140, add: { mp: 3000 }, pct: {}, color: '#3a8aff' },
  { id: 'potion_mp12', kind: 'mp', line: 'flat', tier: 12, from: 170, add: { mp: 4000 }, pct: {}, color: '#5ab0ff' },
  { id: 'potion_mp13', kind: 'mp', line: 'flat', tier: 13, from: 205, add: { mp: 5200 }, pct: {}, color: '#3ad0e0' },
  { id: 'potion_mp14', kind: 'mp', line: 'flat', tier: 14, from: 265, add: { mp: 7700 }, pct: {}, color: '#8ab0ff' },
  { id: 'potion_hpp75', kind: 'hp', line: 'pct', tier: 0, from: LADDER_DROP_FROM, add: {}, pct: { hp: .75 }, color: '#ff3a5a', drop: true },
  { id: 'potion_mpp75', kind: 'mp', line: 'pct', tier: 0, from: LADDER_DROP_FROM, add: {}, pct: { mp: .75 }, color: '#4a6aff', drop: true },
];
export const LADDER_IDS = LADDER_V1.map((x) => x.id);
export const LADDER_LIVE = LADDER_V1_ON ? LADDER_V1 : []; // (weapons.js makes items of these only)
for (const X of LADDER_LIVE) def(X);

// potions v1: the names and pictures of the package (potionlook.js); the old tables above stay, for going back
function applyLook() {
  for (const [id, L] of Object.entries(LOOK)) {
    const D = DEF.get(id) || LADDER_V1.find((x) => x.id === id); if (!D) continue;
    D.name = L.name; D.flav = L.flav; D.heVerb = HE_VERB[L.g]; D.cand = L.c;
  }
  for (const T of TIERS) for (const k of ['hp', 'mp']) { const D = DEF.get(T[k].id); T[k].name = D.name; T[k].flav = D.flav; }
}
applyLook();

// { kind, tier, line } of a draught's id, or null (the EXP potion is not one of these)
export const parseId = (id) => { const D = DEF.get(id); return D ? { kind: D.kind, tier: D.tier, line: D.line } : null; };
// the name of the draught's small UI sprite (ui.js 'pi-' + this): the old twenty potion, potion2 .. potion10, potion-mp, potion-mp2 ..;
// the new ones pot-<what follows potion_> (pot-hp1, pot-hpp25, pot-both3, ...)
// (potions v1: the starting potion_hp / potion_mp are pot-hp / pot-mp, their own picture; 'potion' / 'potion-mp' stay the shared glyphs)
export const iconName = (id) => { const D = DEF.get(id); if (!D) return 'potion'; if (D.line === 'flat' && D.kind !== 'both' && D.tier > 1 && D.tier <= 10) return (D.kind === 'mp' ? 'potion-mp' : 'potion') + D.tier; return 'pot-' + id.slice(7); };

// the tier (1..10) meant for a level
export function tierForLevel(lv) { lv = Math.max(1, Math.floor(+lv || 1)); let t = 1; for (let i = 0; i < 10; i++) if (lv >= TIER_FROM[i]) t = i + 1; return t; }
// the id of the draught of this kind for a monster / chest / town of this level (drops: the old twenty only)
export const mulForLevel = (lv) => PRICE_MUL[tierForLevel(lv) - 1];
export const forLevel = (kind, lv) => idOf(kind, tierForLevel(lv));

// what a draught restores, as weapons.js ITEMS keeps it: { hpAdd, mpAdd, hpPct, mpPct } (only the parts it has)
export function restoreOf(id) {
  const D = DEF.get(id); if (!D) return null; const r = {};
  if (D.pct.hp) r.hpPct = D.pct.hp; if (D.pct.mp) r.mpPct = D.pct.mp; if (D.add.hp) r.hpAdd = D.add.hp; if (D.add.mp) r.mpAdd = D.add.mp;
  return r;
}
// the description's amount sentence (he / en / es): the number, or the percentage, of each pool it restores
export function amountText(id) {
  const D = DEF.get(id), R = restoreOf(id) || {}, P = (v) => Math.round(v * 100);
  const hp = R.hpAdd ? { he: `${R.hpAdd} חיים`, en: `${R.hpAdd} health`, es: `${R.hpAdd} de salud` } : R.hpPct ? { he: `${P(R.hpPct)}% מהחיים`, en: `${P(R.hpPct)}% of your health`, es: `el ${P(R.hpPct)}% de tu salud` } : null;
  const mp = R.mpAdd ? { he: `${R.mpAdd} מאנה`, en: `${R.mpAdd} mana`, es: `${R.mpAdd} de maná` } : R.mpPct ? { he: `${P(R.mpPct)}% מהמאנה`, en: `${P(R.mpPct)}% of your mana`, es: `el ${P(R.mpPct)}% de tu maná` } : null;
  const both = (l, and) => [hp?.[l], mp?.[l]].filter(Boolean).join(and);
  if (!D) return { he: '', en: '', es: '' };
  return { he: `${D.heVerb || (D.kind === 'mp' ? 'משיבה' : 'משיב')} ${both('he', ' וגם ')}.`, en: `Restores ${both('en', ' and ')}.`, es: `Restaura ${both('es', ' y ')}.` };
}
export const levelText = (tier) => (tier > 1 ? { he: ` מיועד מרמה ${TIER_FROM[tier - 1]}.`, en: ` Meant for level ${TIER_FROM[tier - 1]} and up.`, es: ` Pensada para el nivel ${TIER_FROM[tier - 1]} en adelante.` } : { he: '', en: '', es: '' });

// how much a draught restores to a hero with these maximums: { hp, mp }. restore: ITEMS[id].restore ({ hpAdd, mpAdd, hpPct, mpPct });
// the 08.11 shape ({ hp: pct, hpMin: flat }) is read too
export function heal(restore, maxHp, maxMp) {
  const R = restore || {}, hpP = R.hpPct ?? R.hp ?? 0, mpP = R.mpPct ?? R.mp ?? 0, hpA = R.hpAdd ?? R.hpMin ?? 0, mpA = R.mpAdd ?? R.mpMin ?? 0;
  return { hp: Math.max(hpP * maxHp, hpA), mp: Math.max(mpP * maxMp, mpA) };
}

// ---------------------------------------------------------------------------------------------------- prices (potions178)
// a health point costs PPP0 drachmas at START_HP points, a little less the more points a draught holds: x (points / START_HP)^PPP_EXP
// (+70: 3 drachmas; +3180: ~17% less a point); a mana point x MP_MUL. A percentage draught: what it restores to a level-300 hero
// (the four jobs' average pools, vitals.js) at that rate, x PCT_PREMIUM; a combined one: its two parts x BOTH_PREMIUM (by percentage
// x BOTHP_PREMIUM on the two percentage prices, which already carry theirs)
export const PPP0 = 3 / START_HP, PPP_EXP = -.05, MP_MUL = 1.25, PCT_REF_LEVEL = TIER_MAX_LEVEL, PCT_PREMIUM = 1.25, BOTH_PREMIUM = 1.2, BOTHP_PREMIUM = 1.1;
export const perPoint = (points, kind = 'hp') => PPP0 * Math.pow(Math.max(1, points) / START_HP, PPP_EXP) * (kind === 'mp' ? MP_MUL : 1);
const pointsCost = (points, kind) => points * perPoint(points, kind);
const pctCost = (kind, p) => PCT_PREMIUM * pointsCost(p * (kind === 'hp' ? meanHp(PCT_REF_LEVEL) : meanMp(PCT_REF_LEVEL)), kind);
// the old (08.11) price of the old tier-1 draughts, which no shop stocks any more but every shop still buys back at half
export const KILL_COIN = (L) => .6 * (2 + 1.2 * L);
export const PRICE_KILL_SHARE = .036;
const oldPrice = (D) => { const hp = Math.max(2 + D.tier, Math.round(PRICE_KILL_SHARE * KILL_COIN(mid(D.tier - 1)))); return D.kind === 'mp' ? Math.round(hp * 1.25) : hp; };
// the shop's price of a draught in drachmas, the same in every town (lv is accepted and ignored)
// (the ladder's whole-drachma prices are rounded so that the price of a point never rises with the size: LADDER_PRICE)
const LADDER_PRICE = {};
for (const k of ['hp', 'mp']) { let last = Infinity; LADDER_PRICE[k] = FLAT[k].map((n) => { const v = Math.max(1, Math.min(Math.round(pointsCost(n, k)), Math.floor(last * n))); last = v / n; return v; }); }
// potions v1, the ladder (when on): its sizes go on from the tenth by the same rule (a point never dearer in a bigger draught);
// its 75% ones are priced as what they restore to the largest pool there is (a level-300 warrior's health, a level-300 mage's
// mana, with the recommended stat points: MAX_POOL), x PCT_PREMIUM, so they are dearer than the largest size of their kind
export const MAX_POOL = { hp: 10221, mp: 18397 }; // (tests/potions_v1.mjs checks them against vitals.js + online/balance.js)
const LADDER_EXT_PRICE = {};
for (const k of ['hp', 'mp']) { let last = LADDER_PRICE[k][9] / FLAT[k][9]; for (const X of LADDER_V1.filter((x) => x.kind === k && x.line === 'flat')) { const n = X.add[k], v = Math.max(1, Math.min(Math.round(pointsCost(n, k)), Math.floor(last * n))); last = v / n; LADDER_EXT_PRICE[X.id] = v; } }
const ladderPrice = (D) => (D.line === 'flat' ? LADDER_EXT_PRICE[D.id] : Math.round(PCT_PREMIUM * pointsCost(D.pct[D.kind] * MAX_POOL[D.kind], D.kind)));
export function price(id, lv) {
  const D = DEF.get(id); if (!D) return 0;
  if (D.from) return ladderPrice(D); // (potions v1: only the ladder's draughts carry a from-level)
  if (D.line === 'old') return oldPrice(D);
  if (D.line === 'flat') return D.kind === 'both' ? Math.round(BOTH_PREMIUM * (LADDER_PRICE.hp[D.tier - 1] + LADDER_PRICE.mp[D.tier - 1])) : LADDER_PRICE[D.kind][D.tier - 1];
  return D.kind === 'both' ? Math.round(BOTHP_PREMIUM * (pctCost('hp', D.pct.hp) + pctCost('mp', D.pct.mp))) : Math.round(pctCost(D.kind, D.pct[D.kind]));
}

// ---------------------------------------------------------------------------------------------------- where (potions178)
// the online server's list of draught ids (public.potion_ids, migration 20261216100000_potions178.sql): null = not asked yet or
// not there (the SQL not run): an online shop then sells the old twenty only. The campaign never asks: every draught is its own.
let SERVER_IDS = null;
export const setServerIds = (list) => { SERVER_IDS = Array.isArray(list) ? new Set(list) : null; };
export const serverKnows = () => !!SERVER_IDS && NEW_IDS.every((id) => SERVER_IDS.has(id));
// potions v1: may the ladder be sold / dropped? Its flag on, and online the server lists its ids (the campaign never asks: null)
const ladderOk = (online) => LADDER_V1_ON && (online ? !!SERVER_IDS && LADDER_IDS.every((id) => SERVER_IDS.has(id)) : SERVER_IDS === null || LADDER_IDS.every((id) => SERVER_IDS.has(id)));
// the town levels each line starts at
export const BOTH_FROM = 10, PCT_FROM = 15, BOTHP_FROM = 18; // (the campaign's towns run from 1 to about 21, the online ones to 100: both see every line)
// what a town of this level sells, in the order the shop lists them: the ladder's tiers T-2 .. T+1 (health, then mana), the
// combined ones by number T-1 .. T+1 (from level 10), the percentage line (from 15: health, mana), the combined percentage
// ones (from 18). newOk false (online before the SQL): the old twenty only, potion_hp / potion_mp in place of tier 1
export function stockFor(townLv, newOk = true) {
  const lv = Math.max(1, Math.floor(+townLv || 1)), T = tierForLevel(lv), out = [];
  const span = (a, b) => { const r = []; for (let t = Math.max(1, a); t <= Math.min(10, b); t++) r.push(t); return r; };
  for (const k of ['hp', 'mp']) for (const t of span(T - 2, T + 1)) out.push(t === 1 && !newOk ? idOf(k, 1) : flatId(k, t));
  if (!newOk) return out;
  if (lv >= BOTH_FROM) for (const t of span(T - 1, T + 1)) out.push(flatId('both', t));
  if (lv >= PCT_FROM) for (const k of ['hp', 'mp']) for (const [p] of PCT_LINE[k]) out.push(pctId(k, p));
  if (lv >= BOTHP_FROM) for (const [p] of PCT_LINE.both) out.push(pctId('both', p));
  // potions v1 (the ladder, when on): of each kind, the two largest sizes meant for at most 20 levels above the seller's
  if (ladderOk(false)) for (const k of ['hp', 'mp']) out.push(...LADDER_V1.filter((x) => x.kind === k && !x.drop && x.from <= lv + 20).slice(-2).map((x) => x.id));
  return out;
}
// potions v1 (the ladder, when on): what a boss cave's boss of level lv adds to its loot: [[id, n]] (none while it is off, below
// LADDER_DROP_FROM, or before the server lists the ids). Online only (js/online/bosscaves.js)
export function ladderDrops(lv, rnd = Math.random) {
  if (!ladderOk(true) || lv < LADDER_DROP_FROM) return [];
  return LADDER_V1.filter((x) => x.drop && rnd() < LADDER_DROP_P).map((x) => [x.id, 1]);
}
// may a hero of this level buy the draught? Always (Roy 15.11: "every potion can always be bought"); the price decides
export const buyable = (id, heroLevel) => !!DEF.get(id);

// the HUD key: which draught of this kind she drinks. have(id) -> how many she carries. Among the old ladder of the kind (with
// the new tier-1 size next to the old one, which comes first when she carries both), the highest tier she carries whose level
// band she has reached; if she has reached none of them, the lowest she carries. null when she carries none. The percentage and
// combined draughts are drunk from the satchel or a slot she puts them on (main.js keyPotion: the pin)
export function bestPotion(kind, heroLevel, have) {
  const list = [{ id: flatId(kind, 1), tier: 1 }, ...ids(kind).map((id, i) => ({ id, tier: i + 1 })), ...LADDER_LIVE.filter((x) => x.kind === kind && x.line === 'flat').map((x) => ({ id: x.id, from: x.from }))]; // (potions v1: the ladder's larger sizes, when on)
  const mine = list.map((x) => ({ ...x, n: have(x.id) | 0 })).filter((x) => x.n > 0);
  if (!mine.length) return null;
  const reached = mine.filter((x) => (x.from ?? TIER_FROM[x.tier - 1]) <= heroLevel);
  return (reached.length ? reached[reached.length - 1] : mine[0]).id;
}
// the liquid's lighter and darker shades (icons, flasks)
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function shade(hex, to, k) { const a = hexToRgb(hex), b = hexToRgb(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); }
export const lighter = (hex, k = .45) => shade(hex, '#ffffff', k);
export const darker = (hex, k = .4) => shade(hex, '#000000', k);
