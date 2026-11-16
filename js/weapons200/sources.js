// WEAPONS 200, the system side, item 1 (Roy 16.11), ONLY with ?weapons200=1 and online (installed by online.js; with the switch
// off this file is never loaded and every shop, drop, recipe and reward is exactly as on master).
//   1. replacement (replace.js): the 200 are the game's weapons online. Every other weapon and off hand of today leaves the shops, the
//      drops, the craft and the rewards, except the three starting weapons (village blade / spear / axe) and the arrows (today's arrows
//      are not counted; the 200's are, and only an admin can raise their count yet: Roy's open call, so arrows stay as today):
//        catalog   every such base retired and never rolled (catalog.js rollItem, the shelves, the halls, the craft skip it); the 200
//                  are rolled instead (their noRoll off, arrows aside), so a drop, a weaponsmith's rack (rollWeapon) and a forged
//                  reward are one of the 200 of that level
//        give      anything still handed out as an old weapon (a chest's fallback under level 10, a quest's named piece, the oath's
//                  starter pieces, a dungeon's roll) is given as its 200 counterpart (replace.js mapOld: same class, kind, level and
//                  grade); a GM's or a staff grant (main.js give with quiet = true) is given as typed. Then put on: an equip of the old id
//                  she does not own takes its counterpart (the oath's "she holds them at once")
//        craft     each recipe's weapon pieces are the 200's of its level (its extra list), the set's armour as before
//      What a player OWNS is not touched here: the server maps it once (20261220100000_weapons200_replace.sql)
// Cost: nothing per frame. The shop lists are filtered when a shop opens (as today).
import { BASES, BASE_IDS, SET_BY, setCats, resolve, parseId, catOf } from '../catalog.js';
import { WEAPONS, GEAR, itemLevel, gradeOf } from '../weapons.js';
import { Hero } from '../rpg.js';
import { Player } from '../entities.js';
import { RECIPES as CRAFT_RECIPES } from '../online/craft/data.js';
import { KINDS, mapOld, isKept, targetOf } from './replace.js';

const replaced = (cat) => !!KINDS[cat] && cat !== 'arrows';

// an old weapon / off hand as the game reads it: { cat, lvl, g }, or null (a 200 item, a starting weapon, arrows, a staff piece, not a weapon)
export function oldInfo(id) {
  if (typeof id !== 'string' || isKept(id)) return null;
  const P = parseId(id);
  if (P) return P.def.w200 || P.def.staffOnly || !replaced(P.def.cat) ? null : { cat: P.def.cat, lvl: P.lvl, g: P.g };
  const cat = catOf(id); if (!replaced(cat)) return null;
  const x = WEAPONS[id] || GEAR[id];
  const lvl = id.startsWith('f~') ? Math.max(1, +id.split('~')[2] || 1) : x ? itemLevel(x) : 1;
  return { cat, lvl, g: gradeOf(id) };
}
// its counterpart { id, n } (registered), or null when it stays
export function swapOf(id) { const i = oldInfo(id), m = i && mapOld(i); if (!m || !resolve(m.id)) return null; return m; }

export function installSources(g) {
  // ---- the catalog: the old weapons out of every roll and shelf, the 200 in (again whenever the catalog grows: the jobs' sets register late)
  let swept = -1;
  const sweep = () => {
    if (swept === BASE_IDS.length) return; swept = BASE_IDS.length;
    for (const b of BASE_IDS) {
      const d = BASES[b];
      if (d.w200) { if (d.cat !== 'arrows') d.noRoll = false; continue; }
      if (d.staffOnly || !replaced(d.cat) || isKept(b)) continue;
      d.retired = true; d.noRoll = true; d.w200gone = true;
    }
  };
  // ---- craft: each recipe's weapon pieces -> the 200's of its level (recipePieces reads R.extra; the retired old ones drop out)
  for (const R of CRAFT_RECIPES) {
    if (R.w200) continue; R.w200 = true;
    const S = SET_BY[R.set]; if (!S) continue;
    const cats = [...setCats(S), ...(R.extra || []).map((b) => BASES[b]?.cat)].filter(replaced);
    const add = [...new Set(cats.map((c) => targetOf(c, R.lvl)?.row.base).filter(Boolean))];
    R.extra = [...(R.extra || []), ...add];
  }

  // ---- give: an old weapon handed out becomes its counterpart; a pair two of them
  const swapped = new Map();
  const give0 = g.give;
  if (give0 && !give0.w200) {
    g.give = Object.assign(function (id, n = 1, quiet = false, ...rest) {
      if (quiet !== true) { const m = swapOf(id); if (m) { swapped.set(id, m.id); let r; for (let i = 0; i < m.n; i++) r = give0.call(this, m.id, n, i > 0 || quiet, ...rest); return r; } }
      return give0.call(this, id, n, quiet, ...rest);
    }, { w200: true });
  }
  const drop0 = g.dropLoot;
  if (drop0 && !drop0.w200) g.dropLoot = Object.assign(function (id, n, ...rest) { const m = swapOf(id); if (m) swapped.set(id, m.id); return drop0.call(this, m ? m.id : id, n, ...rest); }, drop0, { w200: true });
  // an equip of an old id she does not own (it reached her as its counterpart): the counterpart
  const tr = (H, id) => {
    if (!H || !id || H.weapons?.includes(id) || H.gearOwned?.includes(id)) return id;
    const n = swapped.get(id) || swapOf(id)?.id; return n && (H.weapons?.includes(n) || H.gearOwned?.includes(n)) ? n : id;
  };
  if (!Player.prototype._w200eq) {
    const eq0 = Player.prototype.equip, sw0 = Hero.prototype.setWeapon, we0 = Hero.prototype.wear;
    Player.prototype.equip = function (id, ...a) { return eq0.call(this, tr(this.hero, id), ...a); };
    Hero.prototype.setWeapon = function (id, ...a) { return sw0.call(this, tr(this, id), ...a); };
    Hero.prototype.wear = function (id, ...a) { return we0.call(this, tr(this, id), ...a); };
    Player.prototype._w200eq = true;
  }

  // ---- the shops (an own property of g.shops: outermost, whatever wraps the prototype): no old weapon or off hand on a shelf
  function post(out, npc) {
    if (!g.hero || !npc) return out;
    sweep();
    return out.filter((o) => (o.kind !== 'weapon' && o.kind !== 'gear') || o.tut || isKept(o.id) || !oldInfo(o.id));
  }
  let hooked = null;
  const hook = () => {
    const S = g.shops; if (!S || hooked === S) return !!S;
    hooked = S; const st0 = (npc) => Object.getPrototypeOf(S).stock.call(S, npc); // (the prototype's, read at each call: later wraps of it count)
    // (defined, not assigned: archer.js traps Shops.prototype.stock with a setter, and an assignment would land in it, under the archer's wrap)
    Object.defineProperty(S, 'stock', { value: (npc) => post(st0(npc), npc), writable: true, configurable: true });
    return true;
  };
  if (!hook()) { // (g.shops may be made after this file loads: hooked the moment it is set, then a plain property again)
    let v; Object.defineProperty(g, 'shops', { configurable: true, enumerable: true, get: () => v,
      set: (s) => { v = s; if (s) { Object.defineProperty(g, 'shops', { value: s, writable: true, configurable: true, enumerable: true }); hook(); } } });
  }
  sweep();
  return { oldInfo, swapOf, sweep, swapped };
}
