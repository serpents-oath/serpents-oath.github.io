// WEAPONS 200, the system side, items 1-2 (Roy 16.11), ONLY with ?weapons200=1 and online (installed by online.js; with the switch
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
//   2. sources (places.js): levels 1-29 at the master's village of the class, 30-50 split over the cities of those levels (tier 3, and Sparta, Gytheion, Pylos; two hubs), above 50
//      as today (the racks roll the 200, the trader's named pieces and the hall outfitter's pieces round her level are the 200's,
//      the weaponsmith's shields are the 200's). Clothes (today's armour, nothing new) follow the same bands.
//   arrows (the coordinator 16.11): the 200's counted arrows are sold for drachmas, by the arrow (up to the stack of 500), where bows
//      are: a kind of level 10 / 20 at the archer master's village (Artemis' Grove's outfitter); 40 at a city of 30-50 whose
//      weaponsmith sells a bow or a crossbow of the 200; above 50 at every weaponsmith (bow on its rack or not), the kind whose
//      window holds the town's real level (not the online shops' cap of 100: for the arrows only), and at the Grove round her
//      level (the outfitter's rule). The server takes the drachmas and raises the count (rpc w200_arrows_buy, migration
//      20261221100000_weapons200_arrows_shop.sql; the price rules.js arrowPrice); a dev start with no character pays from the
//      satchel here
// Cost: nothing per frame. The shop lists are built when a shop opens (as today); the city plan once (again only if the catalog grows).
import { BASES, BASE_IDS, SET_BY, setCats, makeId, resolve, parseId, catOf } from '../catalog.js';
import { WEAPONS, GEAR, ITEMS, iconFor, itemLevel, gradeOf } from '../weapons.js';
import { markLevelReq } from '../shops.js';
import { drachmaPrice, relicPrice } from '../drops.js';
import { gradeIndex } from '../progress.js';
import { Hero, regionLevel } from '../rpg.js';
import { Player } from '../entities.js';
import { RECIPES as CRAFT_RECIPES } from '../online/craft/data.js';
import { ROWS, BY_BASE } from './data.js';
import { ARROW, arrowPrice } from './rules.js';
import { online as client } from '../online/client.js';
import { KINDS, mapOld, isKept, targetOf } from './replace.js';
import { cityPlan, CITY_SHELF, CITY_MAX, VILLAGE_MAX, CITY_ARMOURER, CITY_BAND, fnv } from './places.js';
import { t } from '../i18n.js';

const L3 = (he, en, es) => ({ he, en, es });
const ARMOUR = new Set(['helmet', 'body', 'boots', 'wings']);
const CLASS_OF_JOB = { warrior: 'warrior', archer: 'archer', rogue: 'rogue', mage: 'wizard' };
const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
const relic = (n) => ({ id: 'relic', n, name: ITEMS.relic.name, icon: iconFor('relic') });
const lvLine = (n) => L3(`החל מרמה ${n}`, `From level ${n}`, `Desde el nivel ${n}`);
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
    if (swept === BASE_IDS.length) return; swept = BASE_IDS.length; plan = null;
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

  // ---- the shops (an own property of g.shops: outermost, whatever wraps the prototype)
  let plan = null, planUnits = null;
  const units = () => {
    sweep();
    if (plan) return planUnits;
    const u = [];
    for (const r of ROWS) if (r.cat !== 'arrows' && r.lvl >= 30 && r.lvl <= CITY_MAX) u.push({ key: r.base, lvl: r.lvl, kind: r.cls + ':' + r.cat, weapon: true });
    for (const b of BASE_IDS) {
      const d = BASES[b]; if (!ARMOUR.has(d.cat) || d.staffOnly || d.retired || d.signature) continue;
      for (const L of CITY_SHELF) if (L >= d.lvl && L <= d.max) u.push({ key: makeId(b, L, 0), lvl: L, kind: d.cat, weapon: false });
    }
    planUnits = u; plan = cityPlan(u); return u;
  };
  const planFor = (city) => { units(); return plan?.[city] || []; };
  const offer = (H, id, price = null) => {
    if (!id || !resolve(id)) return null;
    const d = resolve(id), weapon = !!WEAPONS[id];
    return { key: (weapon ? 'w:' : 'g:') + id, id, kind: weapon ? 'weapon' : 'gear', name: d.name, desc: d.desc, icon: iconFor(id), rarity: d.rarity || 'common', style: d.style, slot: d.slot,
      price: price || [coin(drachmaPrice(itemLevel(d), { gear: !weapon, grade: gradeIndex(d.rarity) }))], owned: weapon ? H.weapons.includes(id) : H.gearOwned.includes(id), min: d.minLevel || 1,
      note: (d.minLevel || 1) > H.level ? lvLine(d.minLevel) : null, w200src: true };
  };
  const levelOf = (o) => { const P = parseId(o.id); if (P) return P.lvl; const x = WEAPONS[o.id] || GEAR[o.id]; return x ? itemLevel(x) : 1; };
  const isArmourOffer = (o) => { const P = parseId(o.id); return !!P && ARMOUR.has(P.def.cat); };
  const isWpnOffer = (o) => !!parseId(o.id)?.def?.w200;
  const rowsOf = (cls) => ROWS.filter((r) => r.cls === cls && r.cat !== 'arrows');
  // an arrow kind on a shelf: one arrow a unit, the number she can still carry (to the stack) and pay for
  const arrowCount = (H, base) => Math.max(0, H?.w200arrows?.[base] | 0);
  const arrowOffer = (H, r) => {
    const id = r.base; if (!resolve(id)) return null;
    const d = resolve(id), each = arrowPrice(r.lvl), have = arrowCount(H, r.base), room = ARROW.stack - have, afford = Math.floor(H.count('drachma') / each);
    return { key: 'w200a:' + r.base, id, kind: 'gear', name: d.name, desc: d.desc, icon: iconFor(id), rarity: 'common', slot: d.slot, price: [coin(each)], owned: false, min: r.lvl,
      can: room > 0 && afford > 0, qmax: Math.max(1, Math.min(room, afford)), w200arrows: true, w200src: true,
      note: room > 0 ? L3(`חצים: ${have} מתוך ${ARROW.stack}. ${each} דרכמות לחץ.`, `Arrows: ${have} of ${ARROW.stack}. ${each} drachmas an arrow.`, `Flechas: ${have} de ${ARROW.stack}. ${each} dracmas por flecha.`)
        : L3(`חצים: ${ARROW.stack} מתוך ${ARROW.stack}, האשפה מלאה.`, `Arrows: ${ARROW.stack} of ${ARROW.stack}, the quiver is full.`, `Flechas: ${ARROW.stack} de ${ARROW.stack}, la aljaba está llena.`) };
  };
  // buying them: the server takes the drachmas and raises the count (the world's saves held around the call, as the bank does); a
  // dev start with no character: here, from the satchel
  const ARROW_ERR = { NOT_ENOUGH_DRACHMA: L3('אין מספיק דרכמות.', 'Not enough drachmas.', 'No tienes suficientes dracmas.'), FULL: L3('האשפה מלאה.', 'The quiver is full.', 'La aljaba está llena.') };
  async function buyArrows(S, npc, o, qty) {
    const H = g.hero, base = o.id, n = Math.max(1, Math.min(o.qmax || 1, Math.floor(+qty) || 1)), each = o.price[0].n;
    if (!o.can) return false;
    const cid = g.onlineChar?.id, sess = g.online;
    if (cid && sess?.freeze) {
      let v = null;
      try {
        try { await g.onlineProgress?.flush?.(); } catch { /* the purse is the server's anyway */ }
        const rev = await sess.freeze(g.onlineRecord?.());
        v = await client.rpc('w200_arrows_buy', { p_char: cid, p_base: base, p_n: n, p_rev: rev });
      } catch (e) {
        sess.thaw?.(); const m = ARROW_ERR[e?.code]; g.ui?.toast?.(m ? t(m) : `${e?.code || e?.message || e}`, 3500); return S.state(npc);
      }
      (H.w200arrows ||= {})[base] = Math.max(0, Math.min(ARROW.stack, v?.count | 0));
      if (!H.gearOwned.some((x) => parseId(x)?.base === base)) H.gearOwned.push(base);
      await sess.thaw?.(Number.isInteger(v?.rev) ? v.rev : undefined);
      try { await g.onlineProgress?.sync?.(); } catch { /* the next report brings the purse */ }
    } else {
      const k = Math.min(n, ARROW.stack - arrowCount(H, base), Math.floor(H.count('drachma') / each)); if (k < 1) return false;
      H.takeItem('drachma', k * each); (H.w200arrows ||= {})[base] = arrowCount(H, base) + k;
      if (!H.gearOwned.some((x) => parseId(x)?.base === base)) g.give(base, 1, true);
    }
    g.syncHud?.(true); S.saveNow?.();
    return S.state(npc);
  }
  function post(out, npc) {
    const H = g.hero; if (!H || !npc) return out;
    sweep();
    const hall = !!npc.hall, role = npc.role, cls = CLASS_OF_JOB[npc.job] || null;
    const lv = (() => { try { return g.shops.townLevel(npc); } catch { return H.level; } })();
    // what stays of today's list: everything but weapons and gear; the starting weapons, the arrows, the tutorial's and the outfits
    // as they are; an item of the 200 or a piece of armour above 50 (today's way); armour of 1-29 at a master's village
    out = out.filter((o) => {
      if ((o.kind !== 'weapon' && o.kind !== 'gear') || o.tut || isKept(o.id)) return true;
      if (oldInfo(o.id)) return false; // (an old weapon / off hand: never on a shelf with the switch on)
      const wpn = isWpnOffer(o), arm = isArmourOffer(o);
      if (!wpn && !arm) return true; // (arrows, outfits, a named piece of gear: as today)
      const L = levelOf(o);
      if (L > CITY_MAX) return true;
      return hall && arm && L <= VILLAGE_MAX; // (1-29: the master's village; 30-50: the cities' plan below)
    });
    const added = [], seen = new Set(out.map((o) => o.id)), add = (o) => { if (o && !seen.has(o.id)) { seen.add(o.id); added.push(o); } };
    if (hall && role === 'job_outfitter' && cls) {
      for (const r of rowsOf(cls)) if (r.lvl <= VILLAGE_MAX) add(offer(H, r.base)); // (1-29, each at its own level)
      if (lv > CITY_MAX) for (const r of rowsOf(cls)) { // (above 50: today's "pieces round her level", made at her level)
        if (r.lvl > lv + 5 || r.max < lv - 10) continue;
        const L = Math.max(r.lvl, Math.min(r.max, lv)); if (L > CITY_MAX) add(offer(H, makeId(r.base, L, 0)));
      }
    }
    if (!hall && (role === 'weaponsmith' || role === 'armourer')) {
      const mine = planFor(npc.place), U = new Map(planUnits.map((u) => [u.key, u]));
      // (weapons and off hands at the weaponsmith, clothes at the armourer; a village with no armourer: all at its weaponsmith)
      for (const k of mine) { const u = U.get(k); if (u && (u.weapon ? role === 'weaponsmith' : role === 'armourer' || !CITY_ARMOURER[npc.place])) add(offer(H, k)); }
      if (role === 'weaponsmith' && lv > CITY_MAX) for (const r of ROWS) { // (today: the shields of the town's level and a little above)
        if (r.cat !== 'shield' || r.lvl > lv + 4 || r.max < lv - 12) continue;
        add(offer(H, makeId(r.base, Math.max(r.lvl, Math.min(r.max, lv)), 0)));
      }
    }
    if (role === 'trader' && H.level > CITY_MAX) { // (today: two named weapons of about her level for relics, Epic or Legendary)
      const near = ROWS.filter((r) => r.cat !== 'arrows' && !['shield', 'charm', 'orb', 'book'].includes(r.cat) && r.lvl <= H.level + 4 && r.max >= H.level - 8);
      const k = Math.floor(H.level / 5), pick = near.sort((a, b) => fnv(a.base + '#' + npc.place + k) - fnv(b.base + '#' + npc.place + k)).slice(0, 2);
      for (const r of pick) { const gr = fnv(r.base + '#g' + k) % 10 < 3 ? 2 : 1; add(offer(H, makeId(r.base, Math.max(r.lvl, Math.min(r.max, H.level)), gr), [relic(relicPrice(gr))])); }
    }
    for (const o of added) { o.can = o.price.every((c) => H.count(c.id) >= c.n); if (g.jobs?.gearReqs) { o.reqs = g.jobs.gearReqs(o.id); o.unfit = g.jobs.fitNote?.(o.id) || null; } }
    markLevelReq(H, added);
    const all = [...out, ...added];
    // the arrows of the 200 (by the arrow, a stack at most): 30-50 where the bows of their level are sold, above 50 every weaponsmith
    const bows = () => all.some((o) => ['bow', 'crossbow'].includes(BY_BASE.get(parseId(o.id)?.def?.id)?.cat));
    const arrowRows = ROWS.filter((r) => r.cat === 'arrows'), pick = [];
    if (hall && role === 'job_outfitter' && cls === 'archer') {
      for (const r of arrowRows) if (r.lvl <= VILLAGE_MAX || (lv > CITY_MAX && r.lvl > CITY_MAX && r.lvl <= lv + 5 && r.max >= lv - 10)) pick.push(r);
    } else if (!hall && role === 'weaponsmith') {
      if (CITY_BAND[npc.place] && bows()) for (const r of arrowRows) { if (r.lvl > VILLAGE_MAX && r.lvl <= CITY_MAX) pick.push(r); }
      // above 50 every weaponsmith, bow on its rack or not (the coordinator 16.11: a high-level archer never runs dry)
      // (the town's real level, not the online shops' cap of 100: the arrows are a new item, the cap stays for everything else;
      // the coordinator 16.11, so 140 / 200 / 260 sell in the high towns too)
      const realLv = (() => { try { return npc.S ? Math.max(1, Math.round(regionLevel(npc.S.cx, npc.S.cz))) : lv; } catch { return lv; } })();
      if (lv > CITY_MAX) for (const r of arrowRows) { if (r.lvl > CITY_MAX && r.lvl <= realLv && r.max >= realLv) pick.push(r); }
    }
    for (const r of pick) { const o = arrowOffer(H, r); if (o && !seen.has(o.key)) { seen.add(o.key); all.push(o); } }
    return all.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'weapon' ? -1 : b.kind === 'weapon' ? 1 : 0) || (a.min || 1) - (b.min || 1));
  }
  let hooked = null;
  const hook = () => {
    const S = g.shops; if (!S || hooked === S) return !!S;
    hooked = S; const st0 = (npc) => Object.getPrototypeOf(S).stock.call(S, npc); // (the prototype's, read at each call: later wraps of it count)
    // (defined, not assigned: archer.js traps Shops.prototype.stock with a setter, and an assignment would land in it, under the archer's wrap)
    Object.defineProperty(S, 'stock', { value: (npc) => post(st0(npc), npc), writable: true, configurable: true });
    const buy0 = (npc, key, qty) => Object.getPrototypeOf(S).buy.call(S, npc, key, qty);
    Object.defineProperty(S, 'buy', { value: (npc, key, qty) => { if (typeof key === 'string' && key.startsWith('w200a:')) { const o = S.stock(npc).find((x) => x.key === key); return o ? buyArrows(S, npc, o, qty) : false; } return buy0(npc, key, qty); }, writable: true, configurable: true });
    return true;
  };
  if (!hook()) { // (g.shops may be made after this file loads: hooked the moment it is set, then a plain property again)
    let v; Object.defineProperty(g, 'shops', { configurable: true, enumerable: true, get: () => v,
      set: (s) => { v = s; if (s) { Object.defineProperty(g, 'shops', { value: s, writable: true, configurable: true, enumerable: true }); hook(); } } });
  }
  sweep();
  return { oldInfo, swapOf, sweep, plan: () => { units(); return { plan, units: planUnits }; }, swapped };
}
