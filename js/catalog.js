// STUB (UI agent, round 33): the ITEMS agent owns js/catalog.js and builds the real catalog in parallel. This file only exists
// so the UI (inventory sections, filters, cards, tooltips, set status) can be built and tested against the agreed contract
// before that lands. It reads today's weapons.js data. At merge the ITEMS file wins and this one is dropped as a whole.
//
// Contract (BRIEF.md):
//   SETS, FAMILIES, WEAPON_TYPES
//   itemInfo(id) -> { id, name, desc, rarity:'normal'|'epic'|'legendary', reqLevel, slot:'helmet'|'body'|'boots'|'wings'|'weapon',
//     weaponType|null, setId|null, setName|null, family|null, familyPassive|null, stats:{power, atkSpeed, crit, defense, hp, move}, handling|null }
//   setStatus(hero) -> [{ setId, name, count, max, pct, stage, nextAt|null, nextPct|null, passive:{name, desc, stage} }]
import { WEAPONS, GEAR, SET_DEFS, itemOf, itemLevel, forgedWeapon, gradeOf } from './weapons.js';

const L = (he, en) => ({ he, en });
export const WEAPON_TYPES = ['shield', 'sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe'];
export const FAMILIES = {};
export const SETS = Object.fromEntries(SET_DEFS.map((S) => [S.id, { id: S.id, name: L(S.he, S.en), reqLevel: S.lvl, wings: S.lvl >= 150, max: S.lvl >= 150 ? 6 : 5,
  passive: { name: L(`ברכת ${S.he}`, `${S.en} Blessing`), desc: S.desc } }]));

const SLOT = { head: 'helmet', body: 'body', feet: 'boots', back: 'wings', shield: 'weapon', neck: 'amulet' };
const AXE = /axe|labrys|maul|club|hammer|scythe|warbringer/;
function weaponTypeOf(w) {
  const k = String(w.baseId || w.base || w.model || w.id), axe = AXE.test(k) || AXE.test(String(w.id));
  if (w.style === 'dual') return axe || /sickle/.test(k) ? 'dualAxe' : 'dualSword';
  if (w.style === 'twohand') return axe ? 'axe2' : 'sword2';
  if (w.style === 'polearm' || w.style === 'spear') return 'spear2';
  return axe ? 'axe1' : 'sword1';
}
const RAR = ['normal', 'epic', 'legendary'];
const rarityOf = (id) => RAR[Math.max(0, Math.min(2, gradeOf(id) | 0))] || 'normal';
const n = (v) => (v == null || !Number.isFinite(+v) || +v === 0 ? null : +v);

export function itemInfo(id) {
  if (!id) return null;
  const w = WEAPONS[id] || forgedWeapon(id), g = !w && (itemOf(id), GEAR[id]);
  if (!w && !g) return null;
  const d = w || g, set = d.suit ? SETS[d.suit] : null;
  const shield = g && g.slot === 'shield';
  const wt = w ? weaponTypeOf(w) : shield ? 'shield' : null;
  const b = (g && g.bonus) || {};
  return {
    id, name: d.name, desc: d.desc || null, rarity: rarityOf(id), reqLevel: itemLevel(d),
    slot: w ? 'weapon' : SLOT[g.slot] || g.slot, weaponType: wt,
    setId: set ? set.id : null, setName: set ? set.name : null,
    family: null, familyPassive: null,
    stats: w ? { power: n(w.dmg), atkSpeed: n(w.speed), crit: n(w.crit), defense: null, hp: null, move: null }
      : { power: n(b.power), atkSpeed: null, crit: n(b.crit), defense: n(b.guard ?? b.block), hp: n(b.hp), move: n(b.speed) },
    handling: null,
  };
}

const THRESH = { 5: [0, 0, 25, 50, 75, 100], 6: [0, 0, 20, 40, 60, 80, 100] };
export function setStatus(hero) {
  if (!hero) return [];
  const worn = [hero.weapon, ...Object.values(hero.gear || {})].filter(Boolean), count = {};
  for (const id of worn) {
    const i = itemInfo(id); if (!i || !i.setId) continue;
    const two = i.weaponType && /2$|^dual/.test(i.weaponType); // a two-hander or a pair fills both hands
    count[i.setId] = (count[i.setId] || 0) + (two ? 2 : 1);
  }
  return Object.entries(count).map(([setId, c]) => {
    const S = SETS[setId], max = S.max, T = THRESH[max]; c = Math.min(c, max);
    const stage = Math.max(0, c - 1), nextAt = c < max ? Math.max(2, c + 1) : null;
    return { setId, name: S.name, count: c, max, pct: T[c] || 0, stage, nextAt, nextPct: nextAt ? T[nextAt] : null, passive: { ...S.passive, stage } };
  });
}
