// BETA ONLINE security (Roy 11.11, branch logic94): the server's item level table (private.item_base_level in
// server/supabase/migrations/20261211140000_reward_budgets.sql), printed as SQL rows from the game's own data: every catalog
// base (js/catalog.js BASES: its first level; an id names another level with '@L') and every named weapon and piece of gear
// (js/weapons.js WEAPONS / GEAR: weapons.js itemLevel, ilvl or minLevel). A catalog id at its base's own level carries no
// '@L' (catalog.js makeId), so without this table the server cannot read its level (dungeon_ack's gear check needs it).
//   node tools/item_base_levels.mjs        (tests/reward_budget_sql.mjs checks the migration's rows against the same numbers)
const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;

export async function itemBaseRows() {
  const C = await import('../js/catalog.js'), W = await import('../js/weapons.js');
  const rows = new Map();
  for (const [id, d] of Object.entries(C.BASES)) rows.set(id, { id, lvl: Math.max(1, d.lvl | 0), kind: 'catalog' });
  for (const [id, d] of Object.entries(W.WEAPONS)) if (!rows.has(id) && !/\^[el]$/.test(id)) rows.set(id, { id, lvl: Math.max(1, W.itemLevel(d) | 0), kind: 'weapon' });
  for (const [id, d] of Object.entries(W.GEAR)) if (!rows.has(id) && !/\^[el]$/.test(id)) rows.set(id, { id, lvl: Math.max(1, W.itemLevel(d) | 0), kind: 'gear' });
  return [...rows.values()].filter((r) => /^[A-Za-z0-9_.:-]{1,120}$/.test(r.id)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
export const itemBaseSql = (rows) => rows.map((r) => `  ('${r.id}', ${r.lvl}, '${r.kind}')`).join(',\n');

if (import.meta.url === `file://${process.argv[1]}`) console.log(itemBaseSql(await itemBaseRows()) + ';');
