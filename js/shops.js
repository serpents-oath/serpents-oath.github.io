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
import * as PR from './props.js';
import { L } from './text.js';
import { regionLevel } from './rpg.js';
import { WEAPONS, ITEMS, SKILLS, GEAR, ULTS, iconFor, rollWeapon, forgedWeapon, QUALITY } from './weapons.js';
import { QUESTS } from './quests.js';
import * as T from './terrain.js';
import { gradeOf } from './skillbook.js';
import { horseOffer, horsePrice } from './vehicles.js';

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// what the weaponsmith and the armourer pay for the hunt
export const SELL = { wool: 3, goat_horn: 4, deer_hide: 7, raw_meat: 2, wolf_pelt: 6, boar_tusk: 6, harpy_feather: 9, serpent_scale: 12, minotaur_horn: 60 };
const RAR_MUL = { common: 1, rare: 1.8, epic: 3.2, legendary: 6 };
const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
const relic = (n) => ({ id: 'relic', n, name: ITEMS.relic.name, icon: iconFor('relic') });
// the same forged weapon at another quality (f~pattern~level~quality~salt)
const withQuality = (id, f) => { const p = id.split('~'); p[3] = String(f(+p[3])); const nid = p.join('~'); forgedWeapon(nid); return nid; };
// the two smiths both buy the hunt
export const BUYS_HUNT = new Set(['weaponsmith', 'armourer']);
const SLOT_ORDER = { head: 0, neck: 1, body: 2, feet: 3, back: 4 };
const lvLine = (n) => L(`החל מרמה ${n}`, `From level ${n}`);
// a temple teaches only what nobody hands out: no story gift (a god, a priestess, Hades), no quest reward, no ultimate
const teachable = (s) => !s.ult && !ULTS.includes(s.id) && !s.gift && !QUESTS.some((q) => q.reward?.skill === s.id);
// a skill costs thirty times what it used to, so it grows with the grade it unlocks at (2,500 to 20,000 drachmas)
const skillCost = (s) => Math.round(30 * (40 + (s.unlock || 1) * 22) / 50) * 50;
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
  priest: L('המקדש: כישורים ושיקויים', 'The temple: skills and draughts'),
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
// round 22 (Roy): the first time V opens each trade, the shortest word on what it is for (the tip UI is ui.js's)
const SHOP_TIP = {
  priest: L('במקדש לומדים כישורים וקונים שיקויים.', 'The temple teaches skills and sells draughts.'),
  weaponsmith: L('נשק ברמת העיר. הנפח גם קונה את השלל.', "Weapons at the town's level. The smith buys your hunt too."),
  armourer: L('קסדות, קמעות, שריון ומגפיים.', 'Helms, amulets, armour and boots.'),
  trader: L('הסוחר לוקח רק שרידים עתיקים, ממפלצות נדירות.', 'The trader takes only ancient relics, from rare monsters.'),
};
// ------------------------------------------------------------ the opening's shopping (round 22, Roy)
// Once only, in V's own town: the weaponsmith has the spear, the armourer the battle dress, the temple the starter skill
// (the skills owner's 'charge'; without it the list is two), and her savings cover exactly what is left on the list
// (story.js sets the purse when the morning starts). The state lives in g.flags.tutShop (saved): {place, want, got, skill, done}.
export const TUT_PRICE = { weaponsmith: 120, armourer: 180, priest: 200 };
export function tutStart(g, skill, roles) {
  const T = g.flags.tutShop ||= { place: 'elaia', got: {} };
  T.skill = skill; T.want = ['weaponsmith', 'armourer', 'priest'].filter((r) => roles.includes(r) && (r !== 'priest' || (skill && SKILLS[skill])));
  return T;
}
export const tutLeft = (g) => { const T = g.flags.tutShop; return T ? T.want.reduce((n, r) => n + (T.got[r] ? 0 : TUT_PRICE[r]), 0) : 0; };
export const tutDone = (g) => { const T = g.flags.tutShop; return !T || T.want.every((r) => T.got[r]); };
const tutOf = (g, npc) => { const T = g.flags.tutShop; return T && !T.done && npc.place === T.place ? T : null; };
function tutOffer(g, T, role) {
  const got = !!T.got[role], price = [coin(TUT_PRICE[role])];
  if (role === 'weaponsmith') { const w = WEAPONS.village_spear;
    return { key: 't:' + role, tut: role, id: w.id, kind: 'weapon', name: w.name, desc: L(`נזק ${w.dmg}, טווח ${w.reach}. חנית פשוטה לשתי ידיים.`, `Damage ${w.dmg}, reach ${w.reach}. A plain two-handed spear.`), icon: iconFor(w.id), rarity: 'common', style: w.style, price, owned: got }; }
  if (role === 'armourer') return { key: 't:' + role, tut: role, id: 'battle_dress', kind: 'outfit', name: L('שמלת קרב', 'Battle Dress'), desc: L('עור שחור ומגיני ארד. בגד לדרך, לא לשוק.', 'Black leather and bronze guards. Made for the road.'), icon: iconFor('linen_cuirass'), rarity: 'rare', price, owned: got };
  const s = SKILLS[T.skill];
  return { key: 't:' + role, tut: role, id: s.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(s.id), rarity: 'epic', mana: s.mana, cd: s.cd, price, owned: got };
}
// a trader with a horse to sell (vehicles.js) takes drachmas for that one
const INTRO_HORSE = L('הסחורה עולה שרידים עתיקים. את הסוס אמכור בדרכמות.', "My wares cost relics. The horse I'll sell for drachmas.");


export class Shops {
  constructor(g) { this.g = g; }
  townLevel(npc) { const S = npc.S; return Math.max(1, Math.round(regionLevel(S.cx, S.cz))); }
  day() { return Math.floor((this.g.time || 0) / 1440); } // the rack's "day": 24 real minutes (ten game days, see sky.js)
  // ------------------------------------------------------------ stock
  stock(npc) {
    const g = this.g, H = g.hero, lv = this.townLevel(npc), role = npc.role, seed = hash(npc.place + (role === 'weaponsmith' ? 'armourer' : role)); // the rack keeps the old armourer's seed
    const out = [];
    if (role === 'priest') {
      // three or four skills of the region's grade and the next (see templeBook)
      const pool = templeBook().get(npc.place) || templePool(lv, npc.place).slice(0, 3 + (seed % 2));
      for (const s of pool) {
        const own = H.skills.includes(s.id), cost = skillCost(s);
        out.push({ key: 's:' + s.id, id: s.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(s.id), rarity: 'epic', mana: s.mana, cd: s.cd,
          price: [coin(cost)], owned: own, min: s.unlock || 1, note: (s.unlock || 1) > H.level ? lvLine(s.unlock) : null });
      }
      out.sort((a, b) => a.min - b.min);
      out.push({ key: 'i:potion_hp', id: 'potion_hp', kind: 'item', name: ITEMS.potion_hp.name, desc: ITEMS.potion_hp.desc, icon: iconFor('potion_hp'), rarity: 'common', price: [coin((12 + lv * 2) * 2)] });
      out.push({ key: 'i:potion_mp', id: 'potion_mp', kind: 'item', name: ITEMS.potion_mp.name, desc: ITEMS.potion_mp.desc, icon: iconFor('potion_mp'), rarity: 'common', price: [coin((15 + lv * 2) * 2)] });
    } else if (role === 'weaponsmith') {
      // this week's rack: five weapons forged around the town's level, honed to fine; the same all day in a town
      const R = PR.rng((seed + this.day() * 7919) % 2147483647 || 1);
      const rack = (npc.rack && npc.rackDay === this.day()) ? npc.rack : null;
      const ids = rack || Array.from({ length: 5 }, () => withQuality(rollWeapon(Math.max(1, lv + Math.round((R() - .4) * 3)), R), (q) => Math.min(4, Math.max(1, q))));
      npc.rack = ids; npc.rackDay = this.day();
      for (const id of ids) {
        const w = WEAPONS[id], q = QUALITY[w.quality];
        out.push({ key: 'w:' + id, id, kind: 'weapon', name: w.name, desc: L(`נזק ${w.dmg}, מהירות ${w.speed}, טווח ${w.reach}, רמה ${w.ilvl}.`, `Damage ${w.dmg}, speed ${w.speed}, reach ${w.reach}, level ${w.ilvl}.`),
          icon: iconFor(id), rarity: w.rarity, style: w.style, price: [coin(Math.round((15 + w.ilvl * 9) * q.mul * q.mul * 3 / 5) * 5)], owned: H.weapons.includes(id) });
      }
    } else if (role === 'armourer') {
      // the gear of the town's level and a little above, helm to boots
      for (const x of Object.values(GEAR)) {
        if (x.rarity === 'legendary' || (x.minLevel || 1) > lv + 4) continue;
        out.push({ key: 'g:' + x.id, id: x.id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(x.id), rarity: x.rarity, slot: x.slot,
          price: [coin(Math.round((50 + (x.minLevel || 1) * 18) * RAR_MUL[x.rarity] * 3 / 5) * 5)], owned: H.gearOwned.includes(x.id), min: x.minLevel || 1,
          note: (x.minLevel || 1) > H.level ? lvLine(x.minLevel) : null });
      }
      out.sort((a, b) => (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9) || a.min - b.min);
    } else if (role === 'trader') {
      // named weapons and fine gear from the far places, and skills the temples near here don't teach yet
      const R = PR.rng(seed % 2147483647 || 1), pickN = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
      const named = Object.values(WEAPONS).filter((w) => !w.forged && !w.gift && w.id !== 'village_blade' && w.rarity !== 'common');
      const gear = Object.values(GEAR).filter((x) => (x.rarity === 'epic' || x.rarity === 'legendary') && !x.set); // (the black dragon set is a reward, never on a trader's table)
      const skills = Object.values(SKILLS).filter((s) => teachable(s) && (s.unlock || 1) > lv + 3);
      for (const w of pickN(named, 3)) out.push({ key: 'w:' + w.id, id: w.id, kind: 'weapon', name: w.name, desc: w.desc, icon: iconFor(w.id), rarity: w.rarity, style: w.style,
        price: [relic(w.rarity === 'legendary' ? 9 : w.rarity === 'epic' ? 6 : 3)], owned: H.weapons.includes(w.id), min: w.minLevel || 1, note: (w.minLevel || 1) > H.level ? lvLine(w.minLevel) : null });
      for (const x of pickN(gear, 2)) out.push({ key: 'g:' + x.id, id: x.id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(x.id), rarity: x.rarity, slot: x.slot,
        price: [relic(x.rarity === 'legendary' ? 9 : 6)], owned: H.gearOwned.includes(x.id), min: x.minLevel || 1, note: (x.minLevel || 1) > H.level ? lvLine(x.minLevel) : null });
      for (const s of pickN(skills, 1)) out.push({ key: 's:' + s.id, id: s.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(s.id), rarity: 'epic',
        price: [relic(6)], owned: H.skills.includes(s.id), min: s.unlock || 1, note: (s.unlock || 1) > H.level ? lvLine(s.unlock) : null });
      // a heroic weapon forged at V's own level, the best a forge can make
      const hid = npc.heroic && npc.heroicLv === H.level ? npc.heroic : withQuality(rollWeapon(H.level, R), () => 5);
      npc.heroic = hid; npc.heroicLv = H.level;
      const hw = WEAPONS[hid];
      out.push({ key: 'w:' + hid, id: hid, kind: 'weapon', name: hw.name, desc: L(`נזק ${hw.dmg}, רמה ${hw.ilvl}. הטוב ביותר בנפחייה.`, `Damage ${hw.dmg}, level ${hw.ilvl}. The forge's best.`),
        icon: iconFor(hid), rarity: hw.rarity, style: hw.style, price: [relic(3)], owned: H.weapons.includes(hid) });
      // now and then a horse, beside his stall on a lead rope (vehicles.js)
      const coat = g.vehicles?.forSale(npc); if (coat) out.unshift(horseOffer(coat, [coin(horsePrice(lv))]));
    }
    for (const o of out) o.can = !o.owned && o.price.every((c) => H.count(c.id) >= c.n) && (o.kind !== 'skill' || (o.min || 1) <= H.level);
    // the opening's shopping: what she came for heads the list, and the rest waits (her purse is exactly enough)
    const T = tutOf(g, npc);
    if (T) {
      for (const o of out) { o.can = false; o.note = L('קודם מה שבאת לקנות', 'First, what you came for'); }
      if (T.want.includes(role)) { const o = tutOffer(g, T, role); o.can = !o.owned && H.count('drachma') >= TUT_PRICE[role]; out.unshift(o); }
    }
    return out;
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
    if (BUYS_HUNT.has(role)) { const L0 = this.sellable(), n = L0.reduce((a, [, k, v]) => a + k * v, 0); sell = { n, text: L(`למכור את השלל (${n} דרכמות)`, `Sell the hunt (${n} drachmas)`) }; }
    return { who: npc.key, title: SHOP_TITLE[role], intro: horse ? INTRO_HORSE : INTRO[role], wallet, offers: this.stock(npc), sell };
  }
  // ------------------------------------------------------------ trading
  buy(npc, key) {
    const g = this.g, H = g.hero, o = this.stock(npc).find((x) => x.key === key);
    if (!o || !o.can) return false;
    for (const c of o.price) H.takeItem(c.id, c.n);
    if (o.tut) { // the opening's list: the spear is the one she already carries in a new game, the dress is put on at home
      g.flags.tutShop.got[o.tut] = 1;
      if (o.kind === 'skill' && !H.skills.includes(o.id)) { g.learnSkill(o.id); g.ui.tip?.('skills', L('כישור עולה מאנה (הפס הכחול) ונטען אחרי כל שימוש.', 'Skills cost mana (the blue bar) and recharge after use.')); }
      if (o.kind === 'weapon' && !H.weapons.includes(o.id)) g.give(o.id, 1);
      g.syncHud?.(true); g.autosave?.();
      return this.state(npc);
    }
    if (o.kind === 'skill') g.learnSkill(o.id); else if (o.kind === 'horse') g.vehicles.buySale(npc); else g.give(o.id, 1);
    return this.state(npc);
  }
  sell(npc) {
    const g = this.g, H = g.hero; let n = 0;
    for (const [id, k, v] of this.sellable()) { H.takeItem(id, k); n += k * v; }
    if (!n) return false;
    H.addItem('drachma', n); g.syncHud?.(true); g.autosave?.();
    return this.state(npc);
  }
  async open(npc) {
    const g = this.g;
    if (g.ui.modal || npc.talking) return;
    npc.talking = true;
    g.ui.tip?.('shop_' + npc.role, SHOP_TIP[npc.role]);
    try { await g.ui.openShop(this.state(npc), { onBuy: (k) => this.buy(npc, k), onSell: () => this.sell(npc) }); }
    finally { npc.talking = false; if (npc.anim) npc.anim.talk = false; g.autosave?.(); }
  }
}
