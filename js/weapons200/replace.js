// WEAPONS 200, the system side, item 1 (Roy 16.11: "replace all the weapons except the 3 of the start"). Pure data and pure
// functions (no DOM, no three.js; the page and node read the same rule; the server's copy is
// server/supabase/migrations/20261220100000_weapons200_replace.sql, private.w200_map_id). Nothing here runs unless the switch is on
// (js/weapons200/online.js -> sources.js), and nothing here touches what a player owns: that is the server's, once (the SQL).
//
// THE THREE STARTING WEAPONS (kept): what a new character holds from the creator (online/appearance.js WEAPON_ITEM: sword, spear or
// axe): village_blade, village_spear, village_axe. Every other weapon and off hand of today (the catalog's sets and named pieces, the
// jobs' named pieces and sets, the story keepsakes, a forged f~ weapon) is mapped to a WPN item:
//   class   by its category (the 200's categories belong to one class each): sword / axe / spear / pairs / shield -> warrior,
//           bow / greatbow / arrows -> archer, dagger / rogue pair / charm -> rogue, wand / staff / focus -> wizard
//   kind    its own kind; a kind the 200 do not have (or have only from a higher level) goes to the nearest kind of the same hands
//           (KINDS: the order tried): spear -> two-handed sword; one-handed axe under 80 -> one-handed sword (the 200's first one-handed
//           axe is at 80, its first two-handed axe at 70); greatbow -> crossbow; bow under 15 -> crossbow; staff under 20 -> wand;
//           focus -> energy orb (the 200's first orb is at 40: a focus under 40 becomes the level-40 orb, the off hand's own level)
//   level   the same item level: the WPN item of that kind whose window holds it (rules.js: an item exists at every level from its
//           own to the next of its kind), made at that level, so its power is the old item's level's
//   grade   the same (Normal / Epic / Legendary)
//   pairs   a bundled pair (retired at combat93; an old save may still hold one) -> two of the one-handed kind (one item in, two out)
import { ROWS } from './data.js';

export const KEEP = Object.freeze(['village_blade', 'village_spear', 'village_axe']); // the three starting weapons (never replaced)
export const KINDS = Object.freeze({
  sword1: ['sword1'], axe1: ['axe1', 'sword1'], sword2: ['sword2'], axe2: ['axe2', 'sword2'], spear2: ['sword2'],
  dualSword: ['sword1'], dualAxe: ['axe1', 'sword1'], shield: ['shield'],
  bow: ['bow', 'crossbow'], greatbow: ['crossbow', 'bow'], arrows: ['arrows'],
  dagger: ['dagger'], rogPair: ['dagger'], charm: ['charm'],
  wand: ['wand', 'staff'], staff: ['staff', 'wand'], focus: ['orb', 'book'],
});
export const PAIRS = Object.freeze(['dualSword', 'dualAxe', 'rogPair']);
export const OLD_CATS = Object.freeze(Object.keys(KINDS));
const SUF = ['', '^e', '^l'];
const BY_CAT = {};
for (const r of ROWS) (BY_CAT[r.cat] ||= []).push(r);
for (const k of Object.keys(BY_CAT)) BY_CAT[k].sort((a, b) => a.lvl - b.lvl || a.n - b.n);
export const isKept = (id) => typeof id === 'string' && KEEP.includes(id.replace(/\^[el]$/, ''));

// the WPN row and level an old item of category `cat` at item level `lvl` becomes (null: not a weapon / off-hand category)
export function targetOf(cat, lvl) {
  const ks = KINDS[cat]; if (!ks) return null;
  const L = Math.max(1, Math.min(300, lvl | 0 || 1));
  for (const k of ks) {
    const below = (BY_CAT[k] || []).filter((r) => r.lvl <= L);
    if (below.length) { const r = below[below.length - 1]; return { row: r, lvl: Math.max(r.lvl, Math.min(r.max, L)) }; }
  }
  const r = (BY_CAT[ks[0]] || [])[0]; return r ? { row: r, lvl: r.lvl } : null;
}
// the catalog id of that WPN item (catalog.js makeId's form: '@L' only when it is not the item's own level, then the grade)
export const wpnId = (row, lvl, g = 0) => row.base + (lvl !== row.lvl ? '@' + lvl : '') + SUF[Math.max(0, Math.min(2, g | 0))];
// an old item -> { id, n } (n copies: 2 for a pair), or null when it stays as it is (a WPN item, a starting weapon, not a weapon)
// info: { cat, lvl, g } as the game reads the old id (catalog.js parseId / catOf; a forged f~ id's level and grade)
export function mapOld(info) {
  if (!info || !KINDS[info.cat]) return null;
  const t = targetOf(info.cat, info.lvl); if (!t) return null;
  return { id: wpnId(t.row, t.lvl, info.g), n: PAIRS.includes(info.cat) ? 2 : 1, row: t.row.id, cat: t.row.cat };
}
