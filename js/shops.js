// Town shops. Four trades, dressed alike everywhere (see makeTemplePriest, makeWeaponsmith, makeArmourer and makeTrader
// in cast.js), each in its own fixed place with its own sign (poi.js):
//   priest      teaches skills, and sells the two draughts, for drachmas. In a walled town the priest stands inside
//               the temple (interiors.js); in a village, by the wayside shrine
//   weaponsmith sells weapons forged at the town's level for drachmas, by the forge (crossed swords on the sign)
//   armourer    sells gear (helmets, amulets, body armour, boots) for drachmas, at a market stall (a helm on the sign)
//   trader      swaps rare things (named weapons, fine gear, skills) for ancient relics: one in a thousand monsters drops
//               a relic, and the tunnels hide more. At the far end of the market (an amphora on the sign)
// The weaponsmith and the armourer both buy what the hunt brings home. Villages keep only the priest and the weaponsmith.
// What a town stocks follows its danger level, and the weaponsmith's rack changes every 24 real minutes (it was one game
// day; since the clock runs ten times faster that is now ten game days, so the rack doesn't churn every few minutes).
// (Before the split the armourer sold both weapons and gear; nothing of a shop is saved, so old saves simply meet the two.)
// Roy 20.11 (shopstock.js): beside those lists, a town's weaponsmith and armourer show a few random pieces of the level of the
// monsters round the town, every job's, new every 4 hours on a fixed clock (state() adds them after the list, buy() checks the
// window); towns of level 120 and above show none. The lists above are exactly as they were.
import { LESSONS } from './campv4data.js'; // Roy 27.11 (campaign only): the temples' v4 lessons
import * as PR from './props.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { regionLevel, isManaPotion } from './rpg.js';
import { isOnline } from './mode.js'; // BETA ONLINE: shops sell nothing past level 100 (townLevel)
import { reqWord } from './reqword.js'; // Roy 05.12 (campaign only): a level reads as the chapter that opens it
import { WEAPONS, ITEMS, SKILLS, GEAR, ULTS, SHIELD_NAMES, SHIELD_GEAR, iconFor, rollWeapon, forgedWeapon, withGrade, itemLevel, itemOf, fixOfferName, heroicOnly, HEIRLOOM_IDS } from './weapons.js';
import { gradeIndex } from './progress.js';
import { price as potionCost, stockFor as potionStock, serverKnows as potionsKnown } from './potions.js';
import * as SAT from './satchel.js'; // Roy 08.11: the room a quantity of potions needs in the satchel
import { maxBuy } from './shopqty.js';
import { drachmaPrice, relicPrice } from './drops.js';
import { setOutfit } from './models.js';
import { QUESTS } from './quests.js';
import { disposeInfo, questText, plainOutfit } from './dispose.js'; // Roy 10.11: what is kept, and why (the sale window lists it)
import * as T from './terrain.js';
import { gradeOf } from './skillbook.js';
import { CATALOG, TEMPLE_PRICE } from './skillcat.js'; // v31: the Path of Ascent, taught by every temple priest
import { horseOffer, horsePrice } from './vehicles.js';
import { BASES, BASE_IDS, makeId, resolve as resolveItem, isWeaponType } from './catalog.js'; // round 33: the shops sell the new catalog
import { stockOffers, windowOf, windowEnd, windowOk, parseKey, KEY as STOCK_KEY } from './shopstock.js'; // Roy 20.11: the rotating stock, beside the lists below

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// what the weaponsmith and the armourer pay for the hunt
export const TROPHY_BASE = 10; // (Roy 10.11: a trophy missing from SELL, the Golden Apple, was silently unsellable)
export const SELL = { wool: 3, goat_horn: 4, deer_hide: 7, raw_meat: 2, wolf_pelt: 6, boar_tusk: 6, harpy_feather: 9, serpent_scale: 12, minotaur_horn: 60 };
const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
// BETA ONLINE (Roy 27.10: "every coin earned should actually give 1.5x money"): every drachma she earns online (drops, chests,
// quest rewards, selling) is x1.5; main.js give() applies it to coins that come in, the sales below to their prices. The campaign
// keeps x1. (The server's drachma bucket was raised by the same 1.5: migration 20261031120000_online_coin_x15.sql)
export const ONLINE_COIN_MUL = 1.5;
export const coinIncome = (n) => (isOnline() && n > 0 ? Math.round(n * ONLINE_COIN_MUL) : n);
// Roy 27.10 (#11): every shop buys what she wants to sell, at half the price a shop asks for it (the amulet buy-back's rule,
// rpg.js); the hunt's trophies at SELL's prices; never what she wears or holds, a story gift, a quest's or a key item,
// coins, relics, maps and scrolls. A stack is sold in part or whole.
const NO_SELL_KINDS = new Set(['quest', 'key', 'coin', 'relic', 'map', 'scroll']);
const potionPrice = (id, lv) => potionCost(id, lv); // (the temple's prices, stock below; tier 1: (12 + 2 lv) x 2 health, (15 + 2 lv) x 2 mana as ever; the other nine tiers: potions.js price)
const relic = (n) => ({ id: 'relic', n, name: ITEMS.relic.name, icon: iconFor('relic') });

// the two smiths both buy the hunt
export const BUYS_HUNT = new Set(['weaponsmith', 'armourer']);
const BOUGHT_UNFIT = (x) => ({ he: `קנית: ${x.he ?? x.en}. שימי לב, הוא לא מתאים לך:`, en: `Bought: ${x.en}. Note, it is not for you:`, es: `Comprado: ${x.es ?? x.en}. Ojo, no es para ti:` });
// shop174 (Roy 14.11: "no reason people can't buy ITEMS not for their level ... everything can be bought"): a weapon or a piece
// of gear above her level is sold; its row says "Requires level N" (wearing it still waits for the level: rpg.js canWield /
// canWear), and so does a line as she buys it. markLevelReq also serves the halls' shops (online/jobshops.js)
export const REQ_LINE = (n) => L(`דורש רמה ${n}`, `Requires level ${n}`, `Requiere nivel ${n}`);
const STOCK_GONE = L('המלאי התחלף. הפריט הזה כבר לא נמכר כאן.', 'The stock has changed. This item is no longer sold here.', 'El surtido ha cambiado. Este objeto ya no se vende aquí.'); // Roy 20.11 (shopstock.js)
const BOUGHT_LOW = (x, n) => ({ he: `קנית: ${x.he ?? x.en}. אפשר ללבוש מרמה ${n}.`, en: `Bought: ${x.en}. It can be worn from level ${n}.`, es: `Comprado: ${x.es ?? x.en}. Se puede llevar desde el nivel ${n}.` });
export function markLevelReq(H, out) {
  for (const o of out) {
    if ((o.kind !== 'weapon' && o.kind !== 'gear') || o.tut || !((o.min || 1) > (H.gateLevel ?? H.level))) continue;
    o.lowLv = o.min;
    if (!o.note || o.note.en === `From level ${o.min}`) o.note = REQ_LINE(o.min);
  }
  return out;
}
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HUNT_KEEP = new Set(['epic', 'legendary']); // a trophy of these rarities is never sold with the hunt (the shop dock's sell-all)
const SAVE_SOON_MS = 1200; // the sale window's save, this long after the last sale (sellItems soon)
// round 33: the catalog's pieces (17 sets and the standalone identities) whose level window reaches the town's level (a little
// above it too), each made at the town's level inside its own window: NORMAL here; the trader grades them
function catalogNear(lv, catOk, below = 12) {
  const out = [];
  for (const b of BASE_IDS) {
    const d = BASES[b]; if (d.signature || d.retired || !catOk(d.cat) || d.lvl > lv + 4 || d.max < lv - below) continue;
    const id = makeId(d.id, Math.max(d.lvl, Math.min(d.max, lv))); resolveItem(id); out.push(id);
  }
  return out;
}
const SLOT_ORDER = { head: 0, neck: 1, body: 2, feet: 3, shield: 4, back: 5 };
// round 28: price by the item's level and grade (drops.js); the smiths sell Normal grade only
const gearPrice = (x) => drachmaPrice(itemLevel(x), { gear: true, grade: gradeIndex(x.rarity) });
const lvLine = (n) => reqWord(n) || L(`החל מרמה ${n}`, `From level ${n}`); // (Roy 05.12: the campaign names the chapter: reqword.js)
// a temple teaches only what nobody hands out: no story gift (a god, a priestess, Hades), no quest reward, no ultimate
const teachable = (s) => !s.catalog && (s.shopUlt || (!s.ult && !ULTS.includes(s.id))) && !s.gift && !QUESTS.some((q) => q.reward?.skill === s.id); // (round 31: Hera's Blessing, an ultimate the temples teach)
// a skill costs thirty times what it used to, so it grows with the grade it unlocks at (2,500 to 20,000 drachmas)
const skillCost = (s) => TEMPLE_PRICE(s.priceLvl ?? s.unlock); // (priceLvl: a campaign skill's price stays its old level's, Roy 05.12: campv4.js) // (v31: one rule, shared with the Path of Ascent, skillcat.js)
// what a temple could teach: the region's grade and the next; the far, dangerous towns (level 15+) reach one grade further
const templePool = (lv, place) => { const gr = gradeOf(lv), far = lv >= 15;
  return Object.values(SKILLS).filter((s) => teachable(s) && s.grade >= gr && s.grade <= gr + (far ? 2 : 1) && (s.unlock || 1) <= lv + (far ? 12 : 6))
    .sort((a, b) => hash(place + a.id) - hash(place + b.id)); };
// each temple teaches three or four of its pool, the same ones every visit, and every skill of the book is taught somewhere
let TEMPLES = null;
function templeBook() {
  if (TEMPLES) return TEMPLES;
  const m = new Map(), count = new Map(), n = (id) => count.get(id) || 0;
  for (const [id, p] of Object.entries(T.PLACES)) {
    if (!['town', 'village', 'city', 'home'].includes(p.kind)) continue;
    const pool = templePool(Math.max(1, Math.round(regionLevel(p.x, p.z))), id), pick = pool.slice(0, 3 + (hash(id + 'priest') % 2));
    m.set(id, { pool, pick }); for (const s of pick) count.set(s.id, n(s.id) + 1);
  }
  for (const s of Object.values(SKILLS)) {
    if (!teachable(s) || n(s.id)) continue;
    // nobody teaches it yet: the temple that could, with the shortest list, adds it or swaps out a skill taught elsewhere too
    for (const c of [...m.values()].filter((x) => x.pool.includes(s)).sort((a, b) => a.pick.length - b.pick.length)) {
      if (c.pick.length < 4) c.pick.push(s);
      else { const i = c.pick.findIndex((x) => n(x.id) > 1); if (i < 0) continue; count.set(c.pick[i].id, n(c.pick[i].id) - 1); c.pick[i] = s; }
      count.set(s.id, 1); break;
    }
  }
  return (TEMPLES = new Map([...m].map(([id, x]) => [id, x.pick])));
}

export const SHOP_TITLE = {
  priest: isOnline() ? L('המקדש: כישורים ושיקויים', 'The temple: skills and draughts') : L('המקדש: שיקויים', 'The temple: draughts'), // (Roy 06.12: the campaign temple sells no skills any more)
  weaponsmith: L('הנשקייה: להבים, חניתות וגרזנים', 'The weaponsmith: blades, spears and axes'),
  armourer: L('השריונאי: קסדות, קמעות, שריון ומגפיים', 'The armourer: helms, amulets, armour and boots'),
  trader: L('הסוחר הנודד: הכול, תמורת שרידים', 'The travelling trader: anything, for relics'),
};
const INTRO = {
  priest: L('האלים מלמדים את מי שמוכנה ללמוד.', 'The gods teach those willing to learn.'),
  weaponsmith: L('הכול חושל השבוע. ואני קונה עורות וקרניים.', 'All forged this week. I buy hides and horns too.'),
  armourer: L('קסדה טובה שווה יותר מחרב. ואני קונה עורות וקרניים.', 'A good helm beats a good sword. And I buy hides and horns.'),
  trader: L('אני לא לוקח מטבעות. רק חפצים זוהרים מהעידן הקדום. יש לך?', 'No coins. Only glowing things from the old age. Got any?'),
};
// ------------------------------------------------------------ the opening's shopping (round 22; round 23, Roy)
// Once only, in V's own town: the weaponsmith has a sword AND a shield (round 23, Roy: "you buy the shield too, besides
// the sword"), the armourer the black battle dress she wears for the rest of the game, the temple the starter skill
// (the skills owner's 'charge'; without it the list is three). Her savings cover exactly what is left on the list (story.js
// sets the purse when the morning starts). Each item is bought once and put on at the stall; nothing else in those
// three shops can be bought until the list is done (so she can't spend the sword's money on a second dress and be stuck).
// Each tutorial seller wears a "!" (npc.tutSign, drawn by quests.js and maps.js) until all of theirs is bought, and the first time she
// steps up to one, the seller says what to buy in a dialogue line before the shop opens.
// State, saved in g.flags.tutShop: {place, want: [item], got: {item: 1}, said: {role: 1}, skill, done, v: 2}.
export const TUT_ITEMS = {
  sword: { role: 'weaponsmith', price: 100 }, shield: { role: 'weaponsmith', price: 60 },
  dress: { role: 'armourer', price: 180 }, charge: { role: 'priest', price: 200 },
};
export const TUT_PRICE = Object.fromEntries(Object.entries(TUT_ITEMS).map(([k, v]) => [k, v.price]));
// the sword: a plain bronze kopis forged at level 1 (about Philon's xiphos, which he still hands her in chapter 2); it
// carries a round bronze aspis, shown on her arm only once the shield is bought (see tutApply)
export const TUT_SWORD = 'set_hunt_sword1'; // round 33: the Hide of the Hunt's sword (the catalog's first one-handed sword)
const TUT_SAY = {
  weaponsmith: L('בשביל הדרך שלך: חרב ומגן. החרב ביד ימין, המגן בשמאל. קני את שניהם.', 'For your road: a sword and a shield. Sword in the right hand, shield on the left. Buy both.'),
  armourer: L('שמלת הקרב השחורה. עור ומגיני ארד, נוחה לדרך ארוכה. היא שלך.', 'The black battle dress. Leather and bronze guards, easy on a long road. It\'s yours.'),
  priest: L('הכישור הראשון שלך: נעיצה. את רצה קדימה ומפילה את מי שבדרך.', 'Your first skill: Thrust. You rush ahead and knock down whoever is in the way.'),
};
const TUT_MARK = L('★ את זה קונים', '★ Buy this');
export function tutStart(g, skill, roles) {
  const T = g.flags.tutShop ||= { place: 'elaia', got: {} };
  if (T.v !== 2) { // a save from round 22, in the middle of the old list (spear, dress, skill): the dress and the skill carry over
    const o = T.got || {}; T.got = {}; if (o.armourer) T.got.dress = 1; if (o.priest) T.got.charge = 1; T.v = 2;
  }
  T.said ||= {}; T.skill = skill;
  T.want = Object.keys(TUT_ITEMS).filter((k) => roles.includes(TUT_ITEMS[k].role) && (k !== 'charge' || (skill && SKILLS[skill])));
  return T;
}
export const tutLeft = (g) => { const T = g.flags.tutShop; return T ? T.want.reduce((n, k) => n + (T.got[k] ? 0 : TUT_PRICE[k]), 0) : 0; };
export const tutDone = (g) => { const T = g.flags.tutShop; return !T || T.want.every((k) => T.got[k]); };
// what of a seller's list is still to buy
export const tutRoleLeft = (g, role) => { const T = g.flags.tutShop; return !!T && !T.done && T.want.some((k) => TUT_ITEMS[k].role === role && !T.got[k]); };
const tutOf = (g, npc) => { const T = g.flags.tutShop; return T && !T.done && T.v === 2 && npc.place === T.place ? T : null; };
// the black battle dress as a shop icon (round 23, Roy: the black one she wears from then on, not the white chiton)
let DRESS_ICON = null;
function dressIcon() {
  if (DRESS_ICON) return DRESS_ICON;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'), R = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    R('#141218', 17, 6, 14, 3); R('#1c1a22', 14, 9, 20, 15); // shoulders and bodice
    R('#c08a3a', 12, 9, 6, 4); R('#c08a3a', 30, 9, 6, 4); R('#e2b060', 13, 10, 3, 1); R('#e2b060', 32, 10, 3, 1); // bronze shoulder guards
    R('#2a2632', 18, 12, 12, 9); R('#3a3442', 19, 13, 2, 7); // laced front
    R('#8a5a2a', 14, 23, 20, 3); R('#e2b060', 22, 23, 4, 3); // belt and buckle
    x.fillStyle = '#1c1a22'; x.beginPath(); x.moveTo(14, 26); x.lineTo(34, 26); x.lineTo(39, 43); x.lineTo(9, 43); x.closePath(); x.fill(); // the skirt
    R('#2e2a36', 16, 27, 2, 15); R('#2e2a36', 23, 27, 2, 16); R('#2e2a36', 30, 27, 2, 15); // its leather strips
    for (const sx of [12, 20, 28, 35]) R('#c08a3a', sx, 41, 3, 2); // bronze studs on the hem
    R('#0a090c', 9, 43, 30, 1);
    DRESS_ICON = c.toDataURL();
  } catch (e) { DRESS_ICON = null; }
  return DRESS_ICON;
}
// Roy 06.12: what the campaign starts her with, which a purchase at the start may replace (shops.js putOn): the village weapons
// and the morning's sword, the black battle dress (body), the morning's shield (gearShield)
const START_WEAPONS = new Set(['village_spear', 'village_blade', TUT_SWORD]);
const starterGear = (id, slot) => (slot === 'body' && id === 'battle_dress') || (slot === 'shield' && id === gearShield()?.id);
// a shield of its own (the arms owner may add shields as gear, slot 'shield'): the cheapest one, if there is any
const gearShield = () => GEAR.set_hunt_shield || GEAR.shield_buckler || Object.values(GEAR).filter((x) => x.slot === 'shield' && !x.gift).sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1))[0] || null; // (the level-1 round buckler: she buys it at level 1)
function tutOffer(g, T, k) {
  const got = !!T.got[k], price = [coin(TUT_PRICE[k])], base = { key: 't:' + k, tut: k, price, owned: got, note: got ? null : TUT_MARK };
  if (k === 'sword') { const w = forgedWeapon(TUT_SWORD);
    return { ...base, id: w.id, kind: 'weapon', name: w.name, desc: L(`נזק ${w.dmg}, טווח ${w.reach}. חרב ליד אחת: המגן בשנייה.`, `Damage ${w.dmg}, reach ${w.reach}. A one-handed sword: the shield goes on the other arm.`), icon: iconFor(w.id), rarity: 'common', style: w.style }; }
  if (k === 'shield') { const gs = gearShield();
    if (gs) return { ...base, id: gs.id, kind: 'gear', slot: gs.slot, name: gs.name, desc: gs.desc, icon: iconFor(gs.id), rarity: gs.rarity || 'common' };
    return { ...base, id: 'shield_round', kind: 'shield', name: SHIELD_NAMES.round, desc: L('מגן ארד עגול. החזיקי חסימה כדי לעצור מכות.', 'A round bronze shield. Hold block to stop blows.'), icon: iconFor('shield_round'), rarity: 'common' }; }
  if (k === 'dress') return { ...base, id: 'battle_dress', kind: 'outfit', name: L('שמלת קרב שחורה', 'Black Battle Dress'), desc: L('עור שחור ומגיני ארד. הבגד שלך לכל הדרך.', 'Black leather and bronze guards. Your clothes for the whole road.'), icon: dressIcon(), rarity: 'rare' };
  const s = SKILLS[T.skill];
  return { ...base, id: s.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(s.id), rarity: 'epic', mana: s.mana, cd: s.cd };
}
// what the list puts on her, now: the dress, the sword in her hand, the shield on her arm only once bought. Also run
// after a reload in the middle of the list (story.js morning), and every frame of it (tutHold) so nothing she hasn't
// bought shows: a new game's hero owns the village spear, and the sword's own aspis comes with the sword
export function tutApply(g, k) {
  const T = g.flags.tutShop, H = g.hero, p = g.player, r = p?.rig; if (!T || !r) return;
  // Roy 06.12 ("when you buy Val's black dress it makes her naked"): her empty body slot left r.dressKind 'bare', and setOutfit('war') ends in
  // setDress(r, r.dressKind): it hid the whole battle dress again (bare body, loincloth) and, unarmed, nothing put it back (setDress returns
  // early while unarmed). The kind is the black dress from the moment it is bought.
  if (T.got.dress && (!k || k === 'dress')) { r.dressKind = 'war'; setOutfit(r, 'war'); if (!T.got.sword) r.unarmed = true; }
  if (T.got.sword && (!k || k === 'sword' || k === 'shield')) {
    if (!H.weapons.includes(TUT_SWORD)) g.give?.(TUT_SWORD, 1);
    r.unarmed = false; // (in her home chiton too: Roy wants it in her hand the moment it is bought)
    if (H.weapon !== TUT_SWORD || k) p.equip?.(TUT_SWORD);
  }
  if (T.got.shield && k === 'shield') { const gs = gearShield(); if (gs && !H.gearOwned?.includes(gs.id)) g.give?.(gs.id, 1); if (gs && H.wear?.(gs.id, gs.slot)) p.wearGear?.(); }
  tutHold(g);
}
export function tutHold(g) {
  const T = g.flags.tutShop, r = g.player?.rig; if (!T || T.done || !r) return;
  const hide = (o) => { if (o) o.visible = false; };
  if (!T.got.sword) { for (const q of ['weaponR', 'weaponL', 'shieldL', 'sword']) hide(r[q]); hide(r.shieldBase ?? r.shield); hide(r.shieldBack); }
  else if (!T.got.shield) { hide(r.shieldL); hide(r.shieldBase ?? r.shield); hide(r.shieldBack); }
}
// the highlight on what to buy (the shop window is ui.js's; this only styles what the tutorial marks: its offers' keys
// start with "t:"), and everything else in that shop greyed out
function tutCss() {
  if (typeof document === 'undefined' || document.getElementById('tutShopCss')) return;
  const st = document.createElement('style'); st.id = 'tutShopCss';
  st.textContent = `#shop .offer:has(.buy[data-k^="t:"]:not([disabled])){outline:2px solid #ffd54a;outline-offset:2px;border-radius:8px;box-shadow:0 0 14px rgba(255,213,74,.55);animation:tutPulse 1.5s ease-in-out infinite}
#shop .offer:has(.buy[data-k^="t:"]:not([disabled])) .note{color:#a86a00;font-weight:700}
#shop .offer:has(.buy[data-k^="t:"]:not([disabled])) .buy{box-shadow:0 0 0 2px #ffd54a}
#shop .offers:has(.buy[data-k^="t:"]) .offer:not(:has(.buy[data-k^="t:"])){opacity:.45;filter:grayscale(.7)}
@keyframes tutPulse{50%{box-shadow:0 0 22px rgba(255,213,74,.9)}}
@media (prefers-reduced-motion:reduce){#shop .offer{animation:none!important}}`;
  document.head.appendChild(st);
}
// ------------------------------------------------------------ the black dragon's set (round 23, Roy)
// Not a story gift any more: a set for very high levels. Its pieces (set 'dragon' in WEAPONS and GEAR) show on the
// weaponsmith's and the armourer's tables only once V is level 60, and never cheap.
// Round 30 (Roy): no longer sold at all. It is one of the five winged sets (level 150, Heroic only), and those come only
// from bosses, by a tiny chance (drops.js DROPS.winged). dragonOffer is kept unused for now.
export const DRAGON_LV = 60;
const DRAGON_PRICE = { body: 90000, back: 80000, weapon: 75000, head: 60000, neck: 60000, feet: 60000 };
const dragonOffer = (H, x, kind) => { const min = Math.max(DRAGON_LV, x.minLevel || 1);
  return { key: (kind === 'weapon' ? 'w:' : 'g:') + x.id, id: x.id, kind, name: x.name, desc: x.desc, icon: iconFor(x.id), rarity: 'legendary', style: x.style, slot: x.slot,
    price: [coin(DRAGON_PRICE[kind === 'weapon' ? 'weapon' : x.slot] || 70000)], owned: kind === 'weapon' ? H.weapons.includes(x.id) : H.gearOwned.includes(x.id), min, note: min > (H.gateLevel ?? H.level) ? lvLine(min) : null }; };
// a trader with a horse to sell (vehicles.js) takes drachmas for that one
const INTRO_HORSE = L('הסחורה עולה שרידים עתיקים. את הסוס אמכור בדרכמות.', "My wares cost relics. The horse I'll sell for drachmas.");


// v31: the Path of Ascent's offers at a temple: the skills she can learn now (level and prerequisites), then up to three the
// path leads to next that her level does not reach yet (shown, not sold); a missing prerequisite is said in the note
const NEED_FIRST = (n) => L(`קודם: ${n.he}`, `First: ${n.en}`);
function pathOffers(H) {
  const has = (id) => H.skills.includes(id), out = [];
  const open = CATALOG.filter((e) => e.ready && SKILLS[e.id] && !has(e.id) && e.node.req.every(has));
  for (const e of open.filter((x) => x.lvl <= H.level)) out.push(pathOffer(H, e));
  for (const e of open.filter((x) => x.lvl > H.level).sort((a, b) => a.lvl - b.lvl).slice(0, 3)) out.push(pathOffer(H, e));
  return out;
}
function pathOffer(H, e) {
  const s = SKILLS[e.id], miss = e.node.req.filter((r) => !H.skills.includes(r));
  return { key: 's:' + e.id, id: e.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(e.id), rarity: e.slot === 'ult' ? 'legendary' : 'epic', mana: s.mana, cd: s.cd,
    price: [coin(e.price)], owned: H.skills.includes(e.id), min: e.lvl, needs: e.node.req, path: true,
    note: e.lvl > (H.gateLevel ?? H.level) ? lvLine(e.lvl) : miss.length ? NEED_FIRST(SKILLS[miss[0]]?.name || { he: miss[0], en: miss[0] }) : null };
}

export class Shops {
  constructor(g) { this.g = g; }
  townLevel(npc) { const S = npc.S, lv = Math.max(1, Math.round(regionLevel(S.cx, S.cz))); return isOnline() ? Math.min(100, lv) : lv; } // BETA ONLINE: the online map runs to 300, its shops stop at 100 (phase-a-audit 2.4)
  day() { return Math.floor((this.g.time || 0) / 1440); } // the rack's "day": 24 real minutes (ten game days, see sky.js)
  // ------------------------------------------------------------ stock
  stock(npc) {
    const g = this.g, H = g.hero, lv = this.townLevel(npc), role = npc.role, seed = hash(npc.place + (role === 'weaponsmith' ? 'armourer' : role)); // the rack keeps the old armourer's seed
    const out = [];
    if (role === 'priest') {
      // three or four skills of the region's grade and the next (see templeBook)
      // Roy 27.11 (item 10, CAMPAIGN ONLY): the temples teach the campaign's v4 lessons (campv4data.js LESSONS) up to six levels over
      // her level or the town's, in place of the old book and the Path of Ascent; online (no g.campOld) is as before
      const camp = !!(g.campOld || g.divine); // (Roy 05.12: Divine Paths, js/divine/: no skill is sold in the campaign; every skill comes by a chapter or a draft pick)
      const pool = g.divine ? [] : camp ? LESSONS.filter(([id, l]) => SKILLS[id] && (SKILLS[id].unlock || l) <= Math.max(H.level, lv) + 6) // (Roy 05.12: unlock = the power of the skill's chapter, campv4.js)
       .map(([id]) => SKILLS[id])
        : templeBook().get(npc.place) || templePool(lv, npc.place).slice(0, 3 + (seed % 2));
      for (const s of pool) {
        const own = H.skills.includes(s.id), cost = skillCost(s);
        out.push({ key: 's:' + s.id, id: s.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(s.id), rarity: 'epic', mana: s.mana, cd: s.cd,
          price: [coin(cost)], owned: own, min: s.unlock || 1, note: (s.unlock || 1) > (H.gateLevel ?? H.level) ? lvLine(s.unlock) : null });
      }
      out.sort((a, b) => a.min - b.min);
      // v31: the Path of Ascent: every temple teaches its next steps (a ready skill whose prerequisites she has; the side skill
      // too), and shows the next ones her level does not reach yet; never a skill whose behaviour is still a placeholder
      if (!camp) out.push(...pathOffers(H));
      // Roy 1.11: ten tiers of each draught (potions.js): a temple sells the tier of its town's level and the one below it (a
      // town under level 10: only the first), the lower one first; the first tier's prices are what they always were
      // Roy 08.11: EVERY temple sells the whole ladder, ten tiers of each kind, cheap (potions.js price); a tier whose band she has
      // not reached shows greyed with "From level N" (gate: a level-5 hero cannot stock up on the tenth tier)
      // potions178 (Roy 15.11: "every potion can always be bought ... potions are sold by town"): no level gate on a draught; a temple
      // sells the sizes of its town's level (potions.js stockFor: Elaia the starter ones), the percentage and combined lines from
      // the towns of level 15 / 10 / 18; online, until the server knows the new ids, only the old twenty (potions.js serverKnows)
      for (const id of potionStock(lv, !isOnline() || potionsKnown())) {
        if (isManaPotion(id)) continue; // Roy 03.12: no mana potions in the campaign (rpg.js setCampNoMana; never true online)
        out.push({ key: 'i:' + id, id, kind: 'item', name: ITEMS[id].name, desc: ITEMS[id].desc, icon: iconFor(id), rarity: 'common', price: [coin(potionPrice(id, lv))] }); } // (no min, no note: nothing on a draught's row speaks of a level)
    } else if (role === 'weaponsmith' && g.campGear) {
      // Roy 03.12 (campaign only, campgear.js): the campaign's own weapons, never the catalog's: the shop weapons of every chapter
      // she reached (the newest first); their strength follows her level. The shields as before.
      for (const d of g.campGear.shopWeapons()) {
        const w = WEAPONS[d.id];
        out.push({ key: 'w:' + d.id, id: d.id, kind: 'weapon', name: w.name, desc: w.desc, icon: iconFor(d.id), rarity: w.rarity, style: w.style, price: [coin(g.campGear.priceOf(d))], owned: H.weapons.includes(d.id), min: w.minLevel, note: w.minLevel > (H.gateLevel ?? H.level) ? lvLine(w.minLevel) : null });
      }
      for (const id of catalogNear(lv, (c) => c === 'shield')) {
        const x = GEAR[id];
        out.push({ key: 'g:' + id, id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(id), rarity: x.rarity, slot: 'shield', price: [coin(gearPrice(x))], owned: H.gearOwned.includes(id), min: x.minLevel || 1, note: (x.minLevel || 1) > (H.gateLevel ?? H.level) ? lvLine(x.minLevel) : null });
      }
    } else if (role === 'weaponsmith') {
      // this week's rack: five weapons forged around the town's level, honed to fine; the same all day in a town
      const R = PR.rng((seed + this.day() * 7919) % 2147483647 || 1);
      const rack = (npc.rack && npc.rackDay === this.day()) ? npc.rack : null;
      const ids = rack || Array.from({ length: 5 }, () => rollWeapon(Math.max(1, lv + Math.round((R() - .4) * 3)), R));
      npc.rack = ids; npc.rackDay = this.day();
      for (const id of ids) {
        const w = WEAPONS[id];
        out.push({ key: 'w:' + id, id, kind: 'weapon', name: w.name, desc: L(`נזק ${w.dmg}, מהירות ${w.speed}, טווח ${w.reach}, רמה ${w.ilvl}.`, `Damage ${w.dmg}, speed ${w.speed}, reach ${w.reach}, level ${w.ilvl}.`),
          icon: iconFor(id), rarity: w.rarity, style: w.style, price: [coin(drachmaPrice(w.ilvl, { grade: w.grade | 0 }))], owned: H.weapons.includes(id), min: w.minLevel, note: w.minLevel > (H.gateLevel ?? H.level) ? lvLine(w.minLevel) : null });
      }
      // round 23 (Roy: "in the weapon shop she buys the shield too"): the shields of the town's level and a little above
      // (weapons.js SHIELD_GEAR, buckler to tower); the legendary ones only from the wandering traders, her own never
      for (const id of catalogNear(lv, (c) => c === 'shield')) {
        const x = GEAR[id];
        out.push({ key: 'g:' + id, id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(id), rarity: x.rarity, slot: 'shield', price: [coin(gearPrice(x))], owned: H.gearOwned.includes(id), min: x.minLevel || 1, note: (x.minLevel || 1) > (H.gateLevel ?? H.level) ? lvLine(x.minLevel) : null });
      }
    } else if (role === 'armourer') {
      // the gear of the town's level and a little above, helm to boots
      for (const x of catalogNear(lv, (c) => c !== 'shield' && !isWeaponType(c)).map((id) => GEAR[id])) { // (shields hang in the weaponsmith's)
        out.push({ key: 'g:' + x.id, id: x.id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(x.id), rarity: x.rarity, slot: x.slot,
          price: [coin(gearPrice(x))], owned: H.gearOwned.includes(x.id), min: x.minLevel || 1,
          note: (x.minLevel || 1) > (H.gateLevel ?? H.level) ? lvLine(x.minLevel) : null });
      }
      out.sort((a, b) => (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9) || a.min - b.min);
      // Roy 03.12 (campaign only, campgear.js: "sell the relevant sets conveniently across the map"): every armourer sells the
      // campaign's shop sets of the last three chapters she reached, whole (helm, armour, boots), at the head of the list
      if (g.campGear) out.unshift(...g.campGear.shopSets().flatMap(({ s, pieces }) => pieces.map((id) => { const x = GEAR[id];
        return { key: 'g:' + id, id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(id), rarity: x.rarity, slot: x.slot, price: [coin(g.campGear.priceOf(s, true))], owned: H.gearOwned.includes(id), min: x.minLevel || 1, note: (x.minLevel || 1) > (H.gateLevel ?? H.level) ? lvLine(x.minLevel) : null }; })));
    } else if (role === 'trader') {
      // named weapons and fine gear from the far places, and skills the temples near here don't teach yet
      // round 28: the only shop that sells Epic and Legendary, for relics, items of about V's level (a rack that changes every
      // five levels she gains); named weapons and gear from the ladder, plus a forged Epic at her own level
      const rS = PR.rng((seed + Math.floor(H.level / 5) * 104729) % 2147483647 || 1);
      const near = (x) => (x.minLevel || 1) <= H.level + 4 && (x.minLevel || 1) >= H.level - 8;
      const named = g.campGear ? [] : catalogNear(H.level, isWeaponType, 8).map((id) => WEAPONS[id]).filter(near); // (Roy 03.12: the campaign sells only its own weapons, campgear.js)
      const gear = catalogNear(H.level, (c) => !isWeaponType(c), 8).map((id) => GEAR[id]).filter(near);
      const skills = g.campOld || g.divine ? [] : Object.values(SKILLS).filter((s) => teachable(s) && !s.templeOnly && (s.unlock || 1) > lv + 3); // (Roy 27.11: in the campaign the temples alone teach, campv4data.js) // round 23: Pegasus' Bound is a temple's to teach
      const pickG = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rS() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
      for (const x0 of pickG(named, 2)) { const gr = rS() < .3 ? 2 : 1, id = withGrade(x0.id, gr), w = WEAPONS[id];
        out.push({ key: 'w:' + id, id, kind: 'weapon', name: w.name, desc: w.desc, icon: iconFor(id), rarity: w.rarity, style: w.style,
          price: [relic(relicPrice(gr))], owned: H.weapons.includes(id), min: w.minLevel || 1, note: (w.minLevel || 1) > (H.gateLevel ?? H.level) ? lvLine(w.minLevel) : null }); }
      for (const x0 of pickG(gear, 2)) { const gr = rS() < .3 ? 2 : 1, id = withGrade(x0.id, gr), x = GEAR[id];
        out.push({ key: 'g:' + id, id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(id), rarity: x.rarity, slot: x.slot,
          price: [relic(relicPrice(gr))], owned: H.gearOwned.includes(id), min: x.minLevel || 1, note: (x.minLevel || 1) > (H.gateLevel ?? H.level) ? lvLine(x.minLevel) : null }); }
      for (const s of pickG(skills, 1)) out.push({ key: 's:' + s.id, id: s.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(s.id), rarity: 'epic',
        price: [relic(6)], owned: H.skills.includes(s.id), min: s.unlock || 1, note: (s.unlock || 1) > (H.gateLevel ?? H.level) ? lvLine(s.unlock) : null });
      // a forged Epic weapon at V's own level (not in the campaign: Roy 03.12, its own weapons only)
      if (!g.campGear) {
      const hid = npc.heroic && npc.heroicLv === H.level ? npc.heroic : withGrade(rollWeapon(H.level, rS), 1);
      npc.heroic = hid; npc.heroicLv = H.level;
      const hw = WEAPONS[hid];
      out.push({ key: 'w:' + hid, id: hid, kind: 'weapon', name: hw.name, desc: L(`נזק ${hw.dmg}, רמה ${hw.ilvl}. מעולה, עשוי לפי רמתך.`, `Damage ${hw.dmg}, level ${hw.ilvl}. Masterwork, made to your level.`),
        icon: iconFor(hid), rarity: hw.rarity, style: hw.style, price: [relic(relicPrice(1))], owned: H.weapons.includes(hid), min: hw.minLevel || 1 });
      }
      // now and then a horse, beside his stall on a lead rope (vehicles.js)
      const coat = g.vehicles?.forSale(npc); if (coat) out.unshift(horseOffer(coat, [coin(horsePrice(lv))]));
    }
    // Roy 27.10 (#4, "it took his money and didn't give him the hat"): a weapon or a piece of gear above her level was sold to her
    // (only skills waited for the level), and then sat locked in the satchel, never on her. Now it waits like a skill does
    // (the "From level N" note says when); noLocks: the MAX code (cheats.js)
    // shop174 (Roy 14.11): weapons and gear are sold whatever her level (markLevelReq marks them); skills and the draughts' tiers keep their level
    // (potions178, Roy 15.11: the draughts no longer do: they carry no gate)
    const lvOk = (o) => H.noLocks || (o.min || 1) <= (H.gateLevel ?? H.level) || // (gateLevel: rpg.js, the campaign's story over opens every gate)
      (!o.gate && o.kind !== 'skill');
    for (const o of out) o.can = (!o.owned || o.kind === 'weapon' || o.kind === 'gear') && o.price.every((c) => H.count(c.id) >= c.n) && lvOk(o) && !(o.needs || []).some((r) => !H.skills.includes(r));
    for (const o of out) fixOfferName(o);
    markLevelReq(H, out);
    this.qtyOffers(out);
    // the opening's shopping: what she came for heads the list, marked, and the rest waits (her purse is exactly enough)
    const T = tutOf(g, npc);
    if (T) {
      tutCss();
      const mine = T.want.filter((k) => TUT_ITEMS[k].role === role).map((k) => tutOffer(g, T, k));
      for (const o of mine) o.can = !o.owned && H.count('drachma') >= TUT_PRICE[o.tut];
      const rest = out.filter((o) => !mine.some((m) => m.id === o.id)); // (the temple's own Charge isn't listed twice)
      for (const o of rest) { o.can = false; delete o.qmax; o.note = L('לא עכשיו: קודם מה שבאת לקנות', 'Not now: first, what you came for'); }
      return [...mine, ...rest].filter((o) => !(o.kind === 'skill' && o.owned)); // (shop174: a skill bought is not listed)
    }
    // shop174 (Roy 14.11: "after you buy a SKILL in a shop it disappears"): a skill she already knows is not listed
    return out.filter((o) => !(o.kind === 'skill' && o.owned));
  }
  // Roy 08.11 (quantity): a stackable item bought for drachmas alone can be bought in a number. qmax: the most she can take now (her
  // coins, the satchel's room for it, 999); 1 or absent: one at a time (a weapon, a piece, a skill, a horse, a tutorial offer)
  qtyOffers(list) {
    const H = this.g.hero;
    for (const o of list) {
      if (o.kind !== 'item' || o.tut || !o.can || o.price?.length !== 1 || o.price[0].id !== 'drachma' || !ITEMS[o.id]?.stack) continue;
      const q = maxBuy({ coins: H.count('drachma'), unit: o.price[0].n, fits: (n) => SAT.fits(H, o.id, n) });
      if (q > 1) o.qmax = q;
    }
    return list;
  }
  // trophies the smiths will take: everything the hunt brings, except what an open quest still asks for
  sellable() {
    const H = this.g.hero, keep = new Set();
    for (const q of QUESTS) if (this.g.quests?.act?.[q.id]) for (const s of q.steps) if (s.k === 'collect') keep.add(s.item);
    return Object.entries(SELL).filter(([id]) => H.count(id) > 0 && !keep.has(id)).map(([id, v]) => [id, H.count(id), v]);
  }
  state(npc) {
    const H = this.g.hero, role = npc.role;
    const horse = role === 'trader' && !!this.g.vehicles?.forSale(npc), coins = { id: 'drachma', n: H.count('drachma'), name: ITEMS.drachma.name, icon: iconFor('drachma') };
    const wallet = role === 'trader' ? [{ id: 'relic', n: H.count('relic'), name: ITEMS.relic.name, icon: iconFor('relic') }, ...(horse ? [coins] : [])] : [coins];
    let sell = null;
    if (BUYS_HUNT.has(role)) { const n = this.huntList(this.townLevel(npc)).reduce((a, e) => a + e.n * e.each, 0); sell = { n, text: L(`למכור את השלל (${n} דרכמות)`, `Sell the hunt (${n} drachmas)`, `Vender el botín (${n} dracmas)`) }; }
    // Roy 20.11: the rotating stock after the merchant's own list; rot: when the window ends (ui.js shows the time left)
    const offers = this.stock(npc), now = this.now(), win = windowOf(now), rot = this.rotating(npc, win);
    return { level: H.gateLevel ?? H.level, who: npc.key, title: SHOP_TITLE[role], intro: horse ? INTRO_HORSE : INTRO[role], wallet, offers: rot.length ? [...offers, ...rot] : offers, sell,
      ...(rot.length ? { rot: { win, left: Math.max(0, windowEnd(win) - now) } } : {}) };
  }
  // ------------------------------------------------------------ the rotating stock (Roy 20.11, shopstock.js)
  // the clock the windows are cut on: online the server's (online/layer.js sets g.shopClock), else this computer's
  now() { try { const v = this.g.shopClock?.(); if (Number.isFinite(v)) return v; } catch { /* the local clock */ } return Date.now(); }
  // a merchant's rotating offers of a window (none in the middle of the opening's shopping list: her purse is exactly that list's)
  rotating(npc, win = windowOf(this.now())) {
    const g = this.g; if (!npc || tutOf(g, npc)) return [];
    const out = stockOffers(g, npc, win);
    for (const o of out) fixOfferName(o);
    return markLevelReq(g.hero, out);
  }
  // buying one: only in its own window (the one before it for a short grace) and only what that window's shelf holds here
  buyRotating(npc, key) {
    const g = this.g, H = g.hero, K = parseKey(key), gone = () => { g.ui.toast?.(escH(t(STOCK_GONE)), 4500, 'centre'); try { document.dispatchEvent(new Event('shop:sold')); } catch { /* no page */ } return false; };
    if (!K || !windowOk(K.win, this.now())) return gone();
    const o = this.rotating(npc, K.win).find((x) => x.key === key);
    if (!o) return gone();
    if (!o.can) return false;
    for (const c of o.price) H.takeItem(c.id, c.n);
    g.give(o.id, 1); this.putOn(o);
    if (o.unfit) { const ttl = BOUGHT_UNFIT(o.name); g.ui.toast?.(`<b>${escH(t(ttl))}</b> ${escH(t(o.unfit))}`, 6500, 'centre'); }
    else if (o.lowLv) g.ui.toast?.(`<b>${escH(t(BOUGHT_LOW(o.name, o.lowLv)))}</b>`, 5000, 'centre');
    this.saveNow();
    return this.state(npc);
  }
  // ------------------------------------------------------------ trading
  buy(npc, key, qty = 1) {
    if (typeof key === 'string' && key.startsWith(STOCK_KEY)) return this.buyRotating(npc, key); // Roy 20.11: a piece of the rotating stock
    const g = this.g, H = g.hero, o = this.stock(npc).find((x) => x.key === key);
    if (!o || !o.can) return false;
    const n = o.qmax > 1 ? Math.max(1, Math.min(o.qmax, Math.floor(+qty) || 1)) : 1; // Roy 08.11: a number of a stackable item (qtyOffers)
    for (const c of o.price) H.takeItem(c.id, c.n * n);
    if (o.tut) { // the opening's list: each thing goes on her at the stall, once (round 23, Roy: no going home to dress)
      const T = g.flags.tutShop; T.got[o.tut] = 1;
      if (o.kind === 'skill' && !H.skills.includes(o.id)) { g.learnSkill(o.id); g.ui.tip?.('skills', L('כישור עולה מאנה (הפס הכחול) ונטען אחרי כל שימוש.', 'Skills cost mana (the blue bar) and recharge after use.')); }
      tutApply(g, o.tut);
      npc.tutSign = tutRoleLeft(g, npc.role); if (npc.S?.priestStub) npc.S.priestStub.tutSign = npc.tutSign;
      g.syncHud?.(true); g.autosave?.();
      return this.state(npc);
    }
    if (o.kind === 'skill') g.learnSkill(o.id); else if (o.kind === 'horse') g.vehicles.buySale(npc); else { g.give(o.id, n); this.putOn(o); }
    // Roy 05.11: a piece that is not for her (online: jobs.js fitNote, on the offer as `unfit`) is still sold, and says so as
    // she buys it, over the shop (the offer's own line said it before she clicked)
    if (o.unfit) { const ttl = BOUGHT_UNFIT(o.name); g.ui.toast?.(`<b>${escH(t(ttl))}</b> ${escH(t(o.unfit))}`, 6500, 'centre'); }
    else if (o.lowLv) g.ui.toast?.(`<b>${escH(t(BOUGHT_LOW(o.name, o.lowLv)))}</b>`, 5000, 'centre'); // shop174: bought above her level
    this.saveNow();
    return this.state(npc);
  }
  // Roy 27.10 (#4): a piece of gear bought for a place she wears nothing in goes on at the stall, so what she paid for shows on her
  // Roy 06.12 (CAMPAIGN ONLY: "everything you buy, only at the start, should auto-equip and show on the character"): the same
  // at the start of the road also when the place still holds her STARTER piece (the black battle dress, the morning's sword and
  // aspis, the village spear), and for a weapon: the first thing she chooses herself is never replaced by a purchase, a later
  // purchase just goes into the satchel as before. Online keeps the empty-place rule only.
  putOn(o) {
    const g = this.g, H = g.hero; if (!H) return false;
    const camp = !isOnline() && !!g.campGear;
    if (o.kind === 'weapon') { // a weapon: in hand when she has none or holds a starter one (and she may wield it)
      if (!camp || H.weapon === o.id || !H.weapons.includes(o.id) || !H.canWield(o.id) || !(H.bare || START_WEAPONS.has(H.weapon))) return false;
      if (!g.player?.equip) return false; g.player.equip(o.id); H.newWeapons?.delete(o.id); g.syncHud?.(true); return true;
    }
    const id = o.kind === 'gear' ? heroicOnly(o.id) : null, slot = id && GEAR[id]?.slot;
    if (!slot || !(slot in H.gear) || !H.gearOwned.includes(id) || H.gear[slot] === id || !H.canWear(id)) return false;
    const cur = H.gear[slot];
    if (cur && !(camp && starterGear(cur, slot))) return false;
    if (!H.wear(id, slot)) return false;
    g.player?.wearGear?.(); g.syncHud?.(true); return true;
  }
  // BETA ONLINE: the purse goes to the server with the progress reports and the satchel with the world saves (play.js, at most
  // one every 15 s); after a trade both go at once, so the money and the goods are always stored together
  saveNow() { const g = this.g; if (!g.online?.save || !g.onlineRecord) return; try { const r = g.onlineRecord(); if (r) g.online.save(r, { now: true }); g.onlineProgress?.report?.({ now: true }); } catch (e) { console.warn('shop save', e); } }
  sell(npc) {
    const g = this.g, H = g.hero; let n = 0;
    for (const [id, k, v] of this.sellable()) { H.takeItem(id, k); n += k * v; }
    if (!n) return false;
    H.addItem('drachma', coinIncome(n)); g.syncHud?.(true); g.autosave?.(); this.saveNow();
    return this.state(npc);
  }
  // ------------------------------------------------------------ the sale window (Roy 27.10, #11; ui sellwin.js)
  // what she could sell here: [{ key, id, kind, name, icon, rarity, slot, style, lvl (a piece's item level), n (how many she can sell), each (drachmas each,
  // online x1.5 included), stack }]; lv: the town's level (potions), or her own away from a town
  sellList(lv = this.g.hero?.level || 1) {
    const g = this.g, H = g.hero, out = [], keep = new Set();
    for (const q of QUESTS) if (g.quests?.act?.[q.id]) for (const s of q.steps) if (s.k === 'collect') keep.add(s.item);
    const worn = (id) => H.isWorn(id); // (Roy 10.11: a shield put away by the hands rule is NOT worn: it is sold like any spare)
    const piece = (id, kind) => {
      const d = itemOf(id); if (!d || !plainOutfit(id) && (d.gift || d.outfit || HEIRLOOM_IDS.includes(id)) || disposeInfo(H, id).sell?.key === 'heir') return; // (her story's keepsakes and her two dresses stay hers)
      const n = H.copies(id) - (worn(id) ? 1 : 0); if (n <= 0) return;
      const each = coinIncome(Math.max(1, Math.round(drachmaPrice(itemLevel(d), { gear: kind === 'gear', grade: gradeIndex(d.rarity) }) / 2)));
      out.push(fixOfferName({ key: (kind === 'weapon' ? 'w:' : 'g:') + id, id, kind, name: d.name, icon: iconFor(id), rarity: d.rarity || 'common', slot: d.slot, style: d.style, lvl: itemLevel(d), n, each, stack: n > 1 }));
    };
    for (const id of H.weapons) piece(id, 'weapon');
    for (const id of H.gearOwned) piece(id, 'gear');
    for (const [id, n] of Object.entries(H.items)) {
      const d = ITEMS[id]; if (!d || n <= 0 || d.noSell || NO_SELL_KINDS.has(d.kind) || keep.has(id)) continue; // (noSell: the EXP potion, weapons.js)
      const base = d.kind === 'potion' ? Math.round(potionPrice(id, lv) / 2) : SELL[id] ?? (d.kind === 'trophy' ? TROPHY_BASE : 0); if (!base) continue; // (a trophy with no table price still sells: Roy 10.11)
      out.push({ key: 'i:' + id, id, kind: 'item', name: d.name, icon: iconFor(id), rarity: d.rarity || 'common', n, each: coinIncome(base), stack: true });
    }
    return out;
  }
  // Roy 10.11 (bug A): what she holds that the sale window will NOT take, each with the reason (dispose.js): [{ key, id, kind, name, icon, rarity, n, why }]
  sellKept() {
    const g = this.g, H = g.hero, out = [];
    const row = (id, kind, d, n) => { /* (what she wears is plain to see: not listed) */ const w = disposeInfo(H, id).sell; if (!w || w.key === 'worn' || !d || n <= 0) return; out.push({ key: 'k:' + id, id, kind, name: d.name, icon: iconFor(id), rarity: d.rarity || 'common', n, why: w.text, whyKey: w.key }); };
    for (const id of H.weapons) row(id, 'weapon', itemOf(id), 1);
    for (const id of H.gearOwned) { const d = itemOf(id); if (d && !(GEAR[id]?.slot === 'mount')) row(id, 'gear', d, 1); }
    const keep = new Set(); for (const q of QUESTS) if (g.quests?.act?.[q.id]) for (const st of q.steps) if (st.k === 'collect') keep.add(st.item);
    for (const [id, n] of Object.entries(H.items)) {
      if (id === 'drachma') continue;
      row(id, 'item', ITEMS[id], n);
      if (keep.has(id) && ITEMS[id] && !disposeInfo(H, id).sell && n > 0) out.push({ key: 'k:' + id, id, kind: 'item', name: ITEMS[id].name, icon: iconFor(id), rarity: ITEMS[id].rarity || 'common', n, why: questText(id), whyKey: 'quest' }); // (an open quest still asks for it)
    }
    return out;
  }
  // sells picks ({ key: how many }); returns the drachmas paid (0: nothing was sold). soon (the sale window, Roy 05.11: a
  // click a sale): the save (online: the server's, the same save_character_world and report_progress as every trade) waits
  // until the clicks stop (SAVE_SOON_MS after the last one), and flushSales() sends it at once (the window closing)
  sellItems(picks, lv, { soon = false } = {}) {
    const g = this.g, H = g.hero, list = this.sellList(lv); let paid = 0;
    for (const [key, k0] of Object.entries(picks || {})) {
      const e = list.find((x) => x.key === key), k = Math.min(e?.n || 0, Math.max(0, Math.floor(+k0 || 0))); if (!e || !k) continue;
      if (e.kind === 'item') { if (!H.takeItem(e.id, k)) continue; } else H.loseCopies(e.id, k);
      paid += k * e.each;
    }
    if (!paid) return 0;
    H.addItem('drachma', paid); g.syncHud?.(true);
    if (soon) { clearTimeout(this._saleT); this._saleT = setTimeout(() => this.flushSales(), SAVE_SOON_MS); this._salePending = true; }
    else { g.autosave?.(); this.saveNow(); }
    return paid;
  }
  flushSales() { clearTimeout(this._saleT); if (!this._salePending) return; this._salePending = false; this.g.autosave?.(); this.saveNow(); }
  // the hunt's loot: a trophy with a SELL price (shopdock.js sells these all at once)
  isHuntLoot(id) { const it = ITEMS[id]; return !!it && it.kind === 'trophy' && SELL[id] != null; }
  huntList(lv) { return this.sellList(lv).filter((e) => e.kind === 'item' && this.isHuntLoot(e.id) && !HUNT_KEEP.has(e.rarity)); }
  // the level the open shop prices a sale at (a town's shop: the town's; otherwise hers)
  saleAt(npc) { this._saleLv = npc?.S ? this.townLevel(npc) : null; }
  saleLv() { return this._saleLv ?? this.g.hero?.level ?? 1; }
  // the sale window for npc (any shopkeeper: the smiths, the temple, the traders, the alchemist, the riding trader)
  async sellWin(npc, { who, title } = {}) {
    const g = this.g, lv = npc?.S ? this.townLevel(npc) : g.hero.level, { openSellWin } = await import('./sellwin.js');
    this._saleLv = lv;
    return openSellWin(g, { who: who || npc?.key, title: title || (npc?.role && SHOP_TITLE[npc.role]), list: () => this.sellList(lv), kept: () => this.sellKept(), sell: (picks) => this.sellItems(picks, lv, { soon: true }), flush: () => this.flushSales() });
  }
  async open(npc) {
    const g = this.g;
    if (g.ui.modal || npc.talking) return;
    npc.talking = true;
    // round 23 (Roy): a tutorial seller first says what to buy, in a line of dialogue, and only then opens the shop
    const T = tutOf(g, npc);
    if (T && tutRoleLeft(g, npc.role) && !T.said[npc.role] && g.S?.say) {
      T.said[npc.role] = 1;
      try { if (npc.anim) npc.anim.talk = true; await g.S.say(npc.key, TUT_SAY[npc.role]); } catch (e) { console.warn('tut say', e); }
    }
    // round 30 (Roy): no tip note at the foot of the screen with any shop (the old SHOP_TIP); the shop says what it sells
    try {
      // Roy 27.10 (#11): "Sell" opens the sale window (the shop facing her satchel); "Back to the wares" returns here
      for (;;) {
        this.saleAt(npc);
        const r = await g.ui.openShop(this.state(npc), { onBuy: (k, n) => this.buy(npc, k, n), onSell: () => (g.shopDock ? g.shopDock.sellHunt().then((ok) => (ok ? this.state(npc) : false)) : this.sell(npc)), onSellWin: true, data: () => g.invData?.(), refresh: () => this.state(npc) });
        if (r !== 'sell') break;
        if ((await this.sellWin(npc)) !== 'back') break;
      }
    }
    finally { npc.talking = false; if (npc.anim) npc.anim.talk = false; g.autosave?.(); }
  }
}
