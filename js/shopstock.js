// ROTATING TOWN STOCK (Roy 20.11: "in the cities themselves, by level, items should be sold at random. In a city surrounded by
// level 100 monsters, no problem selling an item for level 100 (random, not necessarily sets and not necessarily only a warrior's).
// And the beauty is that every few hours it changes, as if he has new stock. From level 120 you must obtain the items.").
// Both games (the campaign from the local clock, online from the server's clock: online/layer.js g.shopClock). It ADDS a few
// offers beside what a town's weaponsmith and armourer sell today; nothing of today's lists, prices or rules is read or changed here.
//   who        a town's weaponsmith and armourer (never a master's hall, a priest, a trader, the alchemist): the weaponsmith shows
//              STOCK.arms weapons / off hands, the armourer STOCK.armour pieces of armour; a village with no armourer shows
//              STOCK.village (weapons, armour) at its weaponsmith
//   level      the town's level = the area level its fixed shops already follow (rpg.js regionLevel at the town's centre, NOT the
//              online shops' cap of 100), online never under the level of the monsters at its gate (cityprofile.js A). The items are
//              made at a level inside [town - STOCK.below, town + STOCK.above], never above STOCK.maxLevel (119). A town whose level
//              is 120 or more shows none ("from level 120 you must obtain the items")
//   what       any catalog identity that is rolled today (catalog.js: not retired, not noRoll, not staff-only, no signature piece but
//              the 200), every job's, weapons, off hands, helmets, armour, boots and capes mixed; never wings (bosses), never the
//              counted arrows (their own shelf and server call). NORMAL grade only, at the shops' own price (drops.js drachmaPrice,
//              as the smiths price a Normal piece): nothing a drop, a set's higher grades, the Fateforge or a boss gives is undercut
//   when       a window of STOCK.ms (4 hours) on a fixed clock: window = floor(now / STOCK.ms) since the epoch (UTC), so everyone
//              online sees the same stock in the same window. The pick is a pure function of (the catalog, the town, the role, the
//              window): FNV-1a ranks, no Math.random, nothing stored anywhere
//   buying     an offer's key carries its window (r:<window>:<item id>). Shops.buy refuses a key whose window is not the current
//              one (the one before it is still honoured for STOCK.grace, 60 s, after the change) or whose item is not in that
//              window's pick for that town and role. Online, a purchase of gear is settled in the page like every shop's (the
//              server owns the purse and the save's buckets, migration 20261211140000_reward_budgets.sql): there is no server call
//              to refuse it in, see Documentation/CHANGE_LEDGER.md
// Cost: nothing per frame and nothing drawn in the world. The pick is made when a shop's state is read (a few hundred table rows).
import { BASES, BASE_IDS, SET_BY, CATS, makeId, resolve } from './catalog.js';
import { WEAPONS, ITEMS, iconFor, itemLevel } from './weapons.js';
import { drachmaPrice } from './drops.js';
import { gradeIndex } from './progress.js';
import { regionLevel } from './rpg.js';
import { isOnline } from './mode.js';
import { BY_CITY } from './cityprofile.js';

export const STOCK = {
  ms: 4 * 3600 * 1000, // a window (4 hours)
  grace: 60 * 1000,    // a key of the window before is still good this long after the change
  maxLevel: 119,       // the highest item level sold; a town of a higher level sells none
  below: 3, above: 5,  // the band round the town's level
  arms: 4, armour: 4,  // a walled town: the weaponsmith's and the armourer's
  village: [4, 2],     // a village (no armourer): weapons / off hands and armour, both at its weaponsmith
};
export const KEY = 'r:';
export const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// ------------------------------------------------------------------ the clock (pure)
export const windowOf = (now) => Math.floor(now / STOCK.ms);
export const windowEnd = (win) => (win + 1) * STOCK.ms;
// may an offer of window `win` be bought at `now`
export const windowOk = (win, now) => { const cur = windowOf(now); return win === cur || (win === cur - 1 && now - cur * STOCK.ms <= STOCK.grace); };
// the item levels a town of level lv sells: [lo, hi], or null (120 and above)
export const bandOf = (lv) => (!(lv >= 1) || lv > STOCK.maxLevel ? null : [Math.max(1, lv - STOCK.below), Math.min(STOCK.maxLevel, lv + STOCK.above)]);
export const parseKey = (key) => { const m = typeof key === 'string' ? /^r:(\d+):(.+)$/.exec(key) : null; return m ? { win: +m[1], id: m[2] } : null; };

// ------------------------------------------------------------------ the pick (pure)
// rows: [{ base, lvl, max, cat, job }] (an identity and its level window). -> [{ base, lvl }], n at most: the rows whose window
// meets the band, ranked by a hash of (base, town, window); first one of each kind and at most two of a job, then whatever is left
export function pickStock(rows, town, win, band, n) {
  if (!band || !(n > 0)) return [];
  const [lo, hi] = band, tag = '#' + town + '#' + win;
  const list = rows.filter((r) => r.lvl <= hi && r.max >= lo).map((r) => ({ r, h: fnv(r.base + tag) })).sort((a, b) => a.h - b.h || (a.r.base < b.r.base ? -1 : 1));
  const out = [], took = new Set(), cats = {}, jobs = {};
  const take = (ok) => { for (const { r } of list) { if (out.length >= n) return; if (took.has(r.base) || !ok(r)) continue; took.add(r.base); cats[r.cat] = (cats[r.cat] || 0) + 1; jobs[r.job] = (jobs[r.job] || 0) + 1; out.push(r); } };
  take((r) => !cats[r.cat] && (jobs[r.job] || 0) < 2);
  take((r) => !cats[r.cat]);
  take(() => true);
  return out.map((r) => { const a = Math.max(lo, r.lvl), b = Math.min(hi, r.max); return { base: r.base, lvl: a + fnv(r.base + '#L' + tag) % (b - a + 1) }; });
}

// ------------------------------------------------------------------ the catalog's side
const ARMOUR = new Set(['helmet', 'body', 'boots', 'wings']);
// what may be on a rotating shelf, read from the catalog as it is now (online the jobs' pieces and the 200 are in it)
export function poolRows() {
  const arms = [], armour = [];
  for (const b of BASE_IDS) {
    const d = BASES[b];
    if (!d || d.retired || d.noRoll || d.staffOnly || (d.signature && !d.w200) || d.cat === 'arrows' || (d.cat === 'wings' && !d.cape)) continue;
    const row = { base: b, lvl: d.lvl, max: d.max, cat: d.cat, job: d.job || SET_BY[d.setId]?.job || (CATS[d.cat]?.job) || 'any' };
    (ARMOUR.has(d.cat) ? armour : arms).push(row);
  }
  return { arms, armour };
}
// the level of the monsters round a town (S: poi.js's town, { id, cx, cz, big })
export function townLevel(S) {
  if (!S) return 0;
  let lv = Math.max(1, Math.round(regionLevel(S.cx, S.cz)));
  if (isOnline() && BY_CITY[S.id]) lv = Math.max(lv, BY_CITY[S.id].A); // (online the early cities' gates are harder than their area level: cityprofile.js)
  return lv;
}
// does this merchant keep a rotating shelf at all
export const sellsStock = (npc) => !!npc && !!npc.S && !npc.hall && (npc.role === 'weaponsmith' || npc.role === 'armourer') && !!bandOf(townLevel(npc.S));
// the item ids of a merchant's shelf in a window
export function stockIds(npc, win) {
  if (!sellsStock(npc)) return [];
  const S = npc.S, band = bandOf(townLevel(S)), P = poolRows(), town = S.id || npc.place || '', twoShops = S.big >= 2;
  const picks = npc.role === 'armourer' ? pickStock(P.armour, town, win, band, STOCK.armour)
    : twoShops ? pickStock(P.arms, town, win, band, STOCK.arms)
      : [...pickStock(P.arms, town, win, band, STOCK.village[0]), ...pickStock(P.armour, town, win, band, STOCK.village[1])];
  return picks.map((p) => makeId(p.base, p.lvl, 0)).filter((id) => id && resolve(id));
}
const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
// the shelf as shop offers (shops.js adds them after the merchant's own list)
export function stockOffers(g, npc, win) {
  const H = g.hero, out = [];
  for (const id of stockIds(npc, win)) {
    const d = resolve(id), weapon = !!WEAPONS[id];
    if (weapon && g.campGear) continue; // Roy 03.12 (campaign only): no catalog weapon on a campaign shelf (its own weapons: campgear.js)
    const o = { key: KEY + win + ':' + id, id, kind: weapon ? 'weapon' : 'gear', name: d.name, desc: d.desc, icon: iconFor(id), rarity: d.rarity || 'common', style: d.style, slot: d.slot,
      price: [coin(drachmaPrice(itemLevel(d), { gear: !weapon, grade: gradeIndex(d.rarity) }))], owned: weapon ? H.weapons.includes(id) : H.gearOwned.includes(id), min: d.minLevel || 1, rot: win };
    o.can = o.price.every((c) => H.count(c.id) >= c.n);
    if (g.jobs?.gearReqs) { o.reqs = g.jobs.gearReqs(id); o.unfit = g.jobs.fitNote?.(id) || null; } // (online: a job piece's needs, and "not for you", as on every shelf)
    out.push(o);
  }
  return out;
}
