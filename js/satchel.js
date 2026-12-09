// Roy 29.10: "each satchel tab starts with 48 slots; more rows can be bought with drachmas, up to 96 a tab. A stackable thing
// stacks up to 9,999 in one slot; a weapon or a piece of gear takes a slot of its own. A full tab: the new thing stays on the
// ground, with a clear message. Quest items are never lost. An old save with more than its slots keeps them all (the tab is
// over-full: it just takes nothing new). A trade the receiver has no room for does not go through."
//
// The four bag tabs of the satchel (ui.js TABS: weapons, gear, use, items; the fifth, quests, is the quest log). What a tab
// holds is what the satchel shows in it: weapons (and shields) not in hand, armour not worn, the usable things (potions,
// maps, scrolls) and every other item. Each copy of a weapon or a piece is one slot; a stack takes ceil(n / 9,999) slots.
// No slot: the drachmas (the purse, shown in the satchel's head), the mounts (a collection, not things carried). Quest
// things and keys always go in, past the limit (they are counted, so a tab full of them takes nothing else).
//
// The rows bought live on the hero (rpg.js Hero.bag, saved in her JSON: online in the character's world, as the satchel is).
// THE PRICE CURVE: each extra row of 8 slots costs twice the one before it: 1,000, 2,000, 4,000, 8,000, 16,000, 32,000
// drachmas (6 rows: 48 -> 96 slots, 63,000 in all, for each tab).
import { ITEMS, WEAPONS, GEAR, forgedWeapon } from './weapons.js';
import { L } from './text.js';
import { isOnline } from './mode.js';

export const BAG = { base: 48, max: 96, row: 8, stack: 9999, price0: 1000, grow: 2, tabs: ['weapons', 'gear', 'use', 'items'] };
export const MAX_ROWS = (BAG.max - BAG.base) / BAG.row; // 6
// the price of the next row for a tab that has bought k rows already (k = 0..5); null past the last
export const rowPrice = (k) => (k >= 0 && k < MAX_ROWS ? Math.round(BAG.price0 * BAG.grow ** k) : null);
const NO_SLOT = new Set(['drachma']);
const EXEMPT_KIND = new Set(['quest', 'key']);
const usable = (it) => !!(it?.usable ?? it?.kind === 'potion'); // (as ui.js canUse: the Use tab)
const isWeapon = (id) => !!(WEAPONS[id] || (typeof id === 'string' && id.startsWith('f~') && forgedWeapon(id)));

// the tab a thing goes to, or null (no slot: the purse, a mount, an unknown id)
export function tabOf(id) {
  if (NO_SLOT.has(id)) return null;
  if (isWeapon(id)) return 'weapons';
  const G = GEAR[id]; if (G) return G.slot === 'mount' ? null : G.slot === 'shield' ? 'weapons' : 'gear';
  const it = ITEMS[id]; if (it) return usable(it) ? 'use' : 'items';
  return null;
}
// a quest thing or a key: always taken, past the limit (Roy: "quest items must never be lost")
export const exempt = (id) => EXEMPT_KIND.has(ITEMS[id]?.kind);
const slotsOfStack = (n) => (n > 0 ? Math.ceil(n / BAG.stack) : 0);
const wornOn = (H, id) => id === H.weapon || Object.values(H.gear || {}).includes(id);

// the slots a tab holds now
export function used(H, tab) {
  if (!H) return 0;
  let n = 0;
  if (tab === 'weapons' || tab === 'gear') {
    for (const id of H.weapons || []) if (tab === 'weapons') n += Math.max(0, H.copies(id) - (wornOn(H, id) ? 1 : 0));
    for (const id of H.gearOwned || []) { const t = tabOf(id); if (t === tab) n += Math.max(0, H.copies(id) - (wornOn(H, id) ? 1 : 0)); }
    return n;
  }
  for (const [id, k] of Object.entries(H.items || {})) if (tabOf(id) === tab) n += slotsOfStack(k);
  return n;
}
export const rows = (H, tab) => Math.max(0, Math.min(MAX_ROWS, (H?.bag?.[tab] | 0)));
// Roy 10.12 (CAMPAIGN ONLY): the weapons tab always has room for every weapon the story can hand her (the 65 campaign weapons, the
// story's named gifts, the starting kit, spare copies): its full 96 slots from the start, nothing to buy. Online is unchanged.
export const campWeaponRoom = (tab) => tab === 'weapons' && !isOnline();
export const cap = (H, tab) => (campWeaponRoom(tab) ? BAG.max : BAG.base + rows(H, tab) * BAG.row);
// the price of the next row of a tab for this hero, or null when there is none to buy
export const nextPrice = (H, tab) => (campWeaponRoom(tab) ? null : rowPrice(rows(H, tab)));
// the slots n more of id would take
export function need(H, id, n = 1) {
  const t = tabOf(id); if (!t || n <= 0) return 0;
  if (t === 'weapons' || t === 'gear') return n;
  const have = H?.items?.[id] | 0; return slotsOfStack(have + n) - slotsOfStack(have);
}
// may n more of id go into her satchel? (a full tab, or an over-full one, takes nothing that needs a new slot)
// no limit at all: the MAX code's whole armoury (noLocks, as no level lock) and the lvl= test start's (main.js devKit: every weapon and piece)
export const free = (H) => !!(H?.noLocks || H?.devKit);
export function fits(H, id, n = 1) {
  const t = tabOf(id); if (!t || !H || exempt(id) || free(H)) return true;
  const k = need(H, id, n); return k === 0 || used(H, t) + k <= cap(H, t);
}
// a trade (online/trade.js): what she gives leaves, what she gets comes; every tab that would grow must stay within its slots.
// gave / got: { i: [[kind, id, n], ...] } (kind i an item, w a weapon, g gear). Returns the first tab that cannot take it, or null
export function tradeRoom(H, gave, got) {
  if (!H || free(H)) return null;
  const items = { ...(H.items || {}) }, delta = {}, add = (t, d) => { if (t) delta[t] = (delta[t] || 0) + d; };
  const before = {}; for (const t of BAG.tabs) before[t] = used(H, t);
  for (const [k, id, n] of gave?.i || []) { if (k === 'i') { const h = items[id] | 0, m = Math.max(0, h - n); add(tabOf(id), slotsOfStack(m) - slotsOfStack(h)); items[id] = m; } else add(tabOf(id), -n); }
  for (const [k, id, n] of got?.i || []) { if (k === 'i') { if (exempt(id)) continue; const h = items[id] | 0; add(tabOf(id), slotsOfStack(h + n) - slotsOfStack(h)); items[id] = h + n; } else add(tabOf(id), n); }
  for (const t of BAG.tabs) if ((delta[t] || 0) > 0 && before[t] + delta[t] > cap(H, t)) return t;
  return null;
}
// buy the next row of a tab: { ok, price, rows } or { ok: false, why: 'max' | 'money' }
export function buyRow(H, tab) {
  if (!H || !BAG.tabs.includes(tab)) return { ok: false, why: 'tab' };
  const k = rows(H, tab), price = campWeaponRoom(tab) ? null : rowPrice(k);
  if (price == null) return { ok: false, why: 'max' };
  if (H.count('drachma') < price) return { ok: false, why: 'money', price };
  H.takeItem('drachma', price); H.bag = { ...(H.bag || {}), [tab]: k + 1 };
  return { ok: true, price, rows: k + 1 };
}

export const TAB_NAME = { weapons: L('נשקים', 'Weapons'), gear: L('שריון', 'Armour'), use: L('שימוש', 'Use'), items: L('פריטים', 'Items') };
export const TX = {
  // {x}: the thing, {tab}: the tab's name
  fullGround: L('אין מקום בתיק ({tab}): {x} נשאר על הקרקע.', 'No room in your satchel ({tab}): {x} stays on the ground.'),
  fullHere: L('התיק מלא ({tab}). אפשר לקנות עוד שורה בתחתית הלשונית, או לפנות מקום.', 'Your satchel is full ({tab}). Buy another row at the bottom of the tab, or make room.'),
  tradeFull: L('אין לך מקום בתיק ({tab}) למה שתקבלי.', 'You have no room in your satchel ({tab}) for what you would get.'),
  tradeFullM: L('אין לך מקום בתיק ({tab}) למה שתקבל.', 'You have no room in your satchel ({tab}) for what you would get.'),
  slots: L('{n} / {c} מקומות', '{n} / {c} slots'),
  buy: L('עוד שורה (+8): {p}', 'Another row (+8): {p}'),
  buyQ: L('לקנות עוד שורה של 8 מקומות בלשונית {tab} ב־{p} דרכמות?', 'Buy another row of 8 slots in {tab} for {p} drachmas?'),
  buyYes: L('לקנות', 'Buy'), buyNo: L('לא עכשיו', 'Not now'),
  bought: L('נוספה שורה: {c} מקומות ב{tab}.', 'A row added: {c} slots in {tab}.'),
  noMoney: L('אין מספיק דרכמות: צריך {p}.', 'Not enough drachmas: {p} needed.'),
  maxed: L('הלשונית בגודל המלא ({c} מקומות).', 'This tab is at its full size ({c} slots).'),
};
