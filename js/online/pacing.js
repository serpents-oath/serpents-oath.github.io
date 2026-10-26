// BETA ONLINE pacing: the one place for the online game's progression targets (Roy 26.10: "about 3 hours a day, level 300
// only after about 3 years"). ONLINE ONLY: the campaign keeps js/pacing.js exactly as it is, and nothing here is imported
// by campaign code. Later phases derive from these numbers: the online EXP curve (Phase E), drachma income against shop
// prices and the shop tiers (Phase F and the shops phase), drop rates, skill-rank costs and weapon power.
// The server keeps a copy for its plausibility checks (private.online_config 'pacing' in the Phase B migration);
// server/supabase/test/db.test.mjs checks that the two agree. Pure data and pure functions: node can import it.
// All values are PROVISIONAL until Roy signs off on them (phase-a-audit.md, "Online pacing model").

export const TARGET_HOURS = 3300; // ~3 h a day for ~3 years to reach MAX_LEVEL
export const MAX_LEVEL = 300;

// play hours to climb each band (from its first level to the next band's first level)
export const BANDS = [
  { from: 1, to: 10, hours: 3 },      // first evening: learn the game
  { from: 10, to: 30, hours: 30 },    // first two weeks
  { from: 30, to: 60, hours: 120 },
  { from: 60, to: 100, hours: 350 },  // level 100 after ~500 h (~5-6 months); the shops end here
  { from: 100, to: 150, hours: 600 }, // drops, bosses and quests only from here on
  { from: 150, to: 200, hours: 700 },
  { from: 200, to: 250, hours: 750 },
  { from: 250, to: 300, hours: 747 },
];

// hours one level takes (spread evenly inside its band)
export function hoursForLevel(L) {
  const b = BANDS.find((x) => L >= x.from && L < x.to);
  return b ? b.hours / (b.to - b.from) : 0;
}
// hours from level 1 to reaching level L
export function hoursToReach(L) {
  let h = 0;
  for (const b of BANDS) { if (L <= b.from) break; h += b.hours * (Math.min(L, b.to) - b.from) / (b.to - b.from); }
  return h;
}

// gear shops: the clothing and weapon sellers by town, in the order the world already ranks its towns by danger
// (js/monsterdb.js REGIONS: travel distance from Elaia blended with the authored danger table). Each town sells gear of
// these levels, at its price factor on top of the item's own level price. Nothing above SHOP_MAX_LEVEL is ever sold.
export const SHOP_MAX_LEVEL = 100;
export const SHOP_TIERS = [
  { town: 'elaia', levels: [1, 8], price: 1.0 },
  { town: 'athenai', levels: [6, 16], price: 1.1 },
  { town: 'korinthos', levels: [14, 24], price: 1.2 },
  { town: 'thebai', levels: [22, 34], price: 1.3 },
  { town: 'delphoi', levels: [32, 44], price: 1.4 },
  { town: 'sparta', levels: [42, 54], price: 1.5 },
  { town: 'larisa', levels: [52, 64], price: 1.6 },
  { town: 'knossos', levels: [62, 76], price: 1.7 },
  { town: 'pella', levels: [74, 88], price: 1.8 },
  { town: 'rhodos', levels: [86, 100], price: 1.9 },
];

// what the server copy holds (compared by the server test)
export const SERVER_COPY = { target_hours: TARGET_HOURS, max_level: MAX_LEVEL, shop_max_level: SHOP_MAX_LEVEL, bands: BANDS.map((b) => [b.from, b.to, b.hours]) };
