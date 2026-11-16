// WEAPONS 200, the system side, item 2 (Roy 16.11: "the new ones are obtained the same way: up to level 30 the village of the
// relevant MASTER sells them; levels 30 to 50 at random in one of the cities of those levels (a city whose monsters are of that
// level); then one city with weapons for about level 40 and another for about level 50 that sell every kind, but no city holds
// 100% of the level-50 weapons. All of this goes for clothes too."). Pure data and pure functions (no DOM, no three.js): the page
// (sources.js, only with ?weapons200=1, online) and node (tests/wsys_sources.mjs, the table in the report) read the same plan.
//
// THE BANDS (an item's own level; an armour piece is offered at the shelf levels its window holds, as the halls do today):
//   village   1-29   the master's village of the item's class (warrior: Marathon, archer: Artemis' Grove, rogue: the Den, wizard:
//                    Hecate's Temple): its outfitter (weapons, off hands) and its clothier (armour at 10, 15, 20, 25)
//   cities   30-50   the market cities whose monsters are of those levels (js/cityprofile.js: tier 3, 31-50, and the three of tier 4 whose
//                    band starts at 46-50: Sparta, Gytheion, Pylos): each unit is sold in ONE home city, picked
//                    by a hash of its id among the cities whose band (A - 5 .. B + 5) holds its level; two of them are the hubs that
//                    sell every kind: Delphi for 30-44 (~40) and Olympia for 45-50 (~50). A hub stocks every unit of its range
//                    except one of each level (the withheld one, by the hash, always sold in another city), so no city ever holds
//                    every item of a level. Weapons and off hands at the weaponsmith, armour at the armourer.
//   above 50         as today: drops, the racks, the trader, the outfitter round her level, craft (sources.js maps the old to the 200)
// Deterministic: FNV-1a of the unit's key, no Math.random, the same for every player and every session.
export const VILLAGE_MAX = 29, CITY_MIN = 30, CITY_MAX = 50;
export const CITY_SHELF = [30, 35, 40, 45, 50]; // (armour's shelf levels in the city band, as hallwares.js SHELF_LEVELS steps by 5)
export const VILLAGE_SHELF = [10, 15, 20, 25];
// the cities (cityprofile.js CITIES: id, A, B) that have shops (copied so node needs no terrain). The other two of tier 3, the Navel of
// the World and the Forgotten Library, are landmarks with no market. A village (poi.js tradesOf: big < 2) has a weaponsmith and no
// armourer: there its weaponsmith sells the city's clothes too; Delphi and Sparta (towns) have both
export const CITY_BAND = { kirrha: [31, 38], delphoi: [36, 43], naupaktos: [40, 47], olympia: [44, 50], sparta: [46, 54], gytheion: [46, 54], pylos: [50, 57] };
export const CITY_ARMOURER = { delphoi: true, sparta: true };
export const HUBS = [{ city: 'delphoi', from: 30, to: 44 }, { city: 'olympia', from: 45, to: 50 }];
export const HALL_OF_CLASS = { warrior: 'marathon', archer: 'grove', rogue: 'den', wizard: 'hecate' };
export const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const bandOf = (lvl) => (lvl <= VILLAGE_MAX ? 'village' : lvl <= CITY_MAX ? 'city' : 'high');
const eligible = (L) => Object.keys(CITY_BAND).filter((c) => L >= CITY_BAND[c][0] - 5 && L <= CITY_BAND[c][1] + 5);
const hubOf = (L) => HUBS.find((h) => L >= h.from && L <= h.to)?.city || null;

// units: [{ key, lvl, kind }] (key: the offer's item id; kind: the class / category, or the armour slot). -> { city: [keys] }
export function cityPlan(units) {
  const cities = Object.keys(CITY_BAND), at = new Map(cities.map((c) => [c, new Set()]));
  const inBand = units.filter((u) => u.lvl >= CITY_MIN && u.lvl <= CITY_MAX).sort((a, b) => fnv(a.key) - fnv(b.key) || (a.key < b.key ? -1 : 1));
  const levels = [...new Set(inBand.map((u) => u.lvl))].sort((a, b) => a - b), ofL = (L) => inBand.filter((u) => u.lvl === L);
  const holders = (k) => cities.filter((c) => at.get(c).has(k));
  // 1. each unit's home: one city of its band, by the hash
  for (const u of inBand) { const el = eligible(u.lvl); at.get(el[fnv(u.key + '#home') % el.length]).add(u.key); }
  // 2. the hubs: every unit of the range but one of each level (the first by the hash that is sold elsewhere too)
  for (const H of HUBS) for (const L of levels) {
    if (L < H.from || L > H.to) continue;
    const list = ofL(L), hold = at.get(H.city);
    for (const u of list) hold.add(u.key);
    if (list.length < 2) continue;
    const out = list.find((u) => holders(u.key).length > 1) || list[0];
    hold.delete(out.key);
    if (!holders(out.key).length) { const away = eligible(L).filter((c) => c !== H.city); at.get(away.length ? away[fnv(out.key + '#away') % away.length] : cities.find((c) => c !== H.city)).add(out.key); }
  }
  // 3. every kind of its range at each hub: a kind left out goes back in, and another unit of that level (sold elsewhere, its kind
  //    still at the hub through another unit) comes out instead
  const kindAt = (H, k, but = null) => inBand.some((u) => u.kind === k && u.key !== but && u.lvl >= H.from && u.lvl <= H.to && at.get(H.city).has(u.key));
  for (const H of HUBS) {
    const kinds = [...new Set(inBand.filter((u) => u.lvl >= H.from && u.lvl <= H.to).map((u) => u.kind))];
    for (const k of kinds) {
      if (kindAt(H, k)) continue;
      const u = inBand.find((v) => v.kind === k && v.lvl >= H.from && v.lvl <= H.to); at.get(H.city).add(u.key);
      const list = ofL(u.lvl);
      if (list.length > 1 && list.every((v) => at.get(H.city).has(v.key))) {
        const v = list.find((x) => x.key !== u.key && holders(x.key).length > 1 && kindAt(H, x.kind, x.key)); if (v) at.get(H.city).delete(v.key);
      }
    }
  }
  // 4. no city holds every unit of a level (a level of two or more): one that is sold elsewhere too comes off its shelf
  for (const L of levels) {
    const list = ofL(L); if (list.length < 2) continue;
    for (const c of cities) {
      if (!list.every((u) => at.get(c).has(u.key))) continue;
      const v = list.find((u) => holders(u.key).length > 1 && !(HUBS.some((H) => H.city === c && !kindAt(H, u.kind, u.key))));
      if (v) at.get(c).delete(v.key);
      else { const u = list[list.length - 1], away = cities.filter((x) => x !== c); at.get(away[fnv(u.key + '#move') % away.length]).add(u.key); at.get(c).delete(u.key); }
    }
  }
  return Object.fromEntries(cities.map((c) => [c, [...at.get(c)].sort()]));
}
// the checks the test prints: every unit sold somewhere; no city holds every unit of a level that has two or more; each hub sells
// every kind of its range
export function planProblems(units, plan) {
  const bad = [], at = new Map();
  for (const [c, keys] of Object.entries(plan)) for (const k of keys) { if (!at.has(k)) at.set(k, new Set()); at.get(k).add(c); }
  const inBand = units.filter((u) => u.lvl >= CITY_MIN && u.lvl <= CITY_MAX);
  for (const u of inBand) if (!at.has(u.key)) bad.push('unsold ' + u.key);
  const lv = [...new Set(inBand.map((u) => u.lvl))];
  for (const L of lv) {
    const of = inBand.filter((u) => u.lvl === L); if (of.length < 2) continue;
    for (const c of Object.keys(plan)) if (of.every((u) => at.get(u.key)?.has(c))) bad.push(`${c} holds every item of level ${L}`);
  }
  for (const H of HUBS) {
    const kinds = new Set(inBand.filter((u) => u.lvl >= H.from && u.lvl <= H.to).map((u) => u.kind));
    for (const k of kinds) if (!inBand.some((u) => u.kind === k && u.lvl >= H.from && u.lvl <= H.to && at.get(u.key)?.has(H.city))) bad.push(`${H.city} lacks ${k}`);
  }
  return bad;
}
