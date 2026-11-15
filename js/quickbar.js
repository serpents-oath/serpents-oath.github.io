// The bar takes everything (Roy 09.11: "skills / potions and the like: everything must be DRAGGABLE ... onto the keyboard when it is
// open, and also onto the bar's own slots, to swap things. Potions that RESET are not for the bar. System keys too: roll and the like").
//
// What was already the bar: the skill places (hero.slots, a key each, keys.js skillN), the two potion keys (potion0 health, potion1
// mana) and every default action on a key. What this adds is the QUICK slots: quick0, quick1, ... after the potions, each holding an
// item (a draught of any tier, the EXP potion, a map or scroll) or a default action (roll, sprint, guard, interact, map, ...).
// An item slot has a key of its own (keys.js quickN, the table the save already keeps); an action slot mirrors the action's own key
// (so a held action still holds) and a click on it does the action once. They are kept in g.flags.quick, in the character's world
// save (campaign and BETA ONLINE alike; "i:potion_hp3", "a:dodge", null for a hole): no schema change, an old save has none.
//
// Four zones carry a data-bz on the page: S a skill place (data-bi: its place), P a potion key (0 health, 1 mana: dropping a draught
// there pins the tier the key drinks), Q a quick slot, N the "+" slot that shows while something is dragged (a new quick slot).
// Refused, always with the small shake and "Cannot be placed on the bar": the draughts that RESET (a Water of Lethe, any stat / skill /
// job reset), quest things, keys, equipment, mounts, materials, trophies, coins. Nothing is ever taken from the satchel by a drop.
import { DX } from './dragdrop.js';

export const BAR_MAX = 12;
const RESET_RE = /(^|_)(reset|respec|lethe|forget|unlearn|refund)(_|$)/i;
export const isResetItem = (id, it) => !!(it?.lethe || it?.reset || it?.respec || RESET_RE.test(String(id || '')));
const NOT_USABLE_KINDS = new Set(['quest', 'key', 'trophy', 'coin', 'craft', 'relic']);
// may this item go on the bar? { ok } or { ok: false, why }
export function itemRule(id, ITEMS) {
  const it = ITEMS[id]; if (!it) return { ok: false, why: DX.refuse };
  if (isResetItem(id, it)) return { ok: false, why: DX.reset };
  if (NOT_USABLE_KINDS.has(it.kind) || !(it.usable ?? it.kind === 'potion')) return { ok: false, why: DX.refuse };
  return { ok: true };
}
const enc = (e) => e.k + ':' + e.id;
const dec = (s) => { const m = /^([ia]):(.+)$/.exec(typeof s === 'string' ? s : ''); return m ? { k: m[1], id: m[2] } : null; };

// D: { keys, ACTION, ITEMS, SKILLS, skillSlotOf, quickSlotOf, parsePotion, hero(), bindSkill, useItem(id), pulse(act), sync(), save(), keysChanged(),
//      toast(msg), iconOf(kind, id), freePlace(i) }
export function createBar(g, D) {
  const { keys, ACTION, ITEMS, SKILLS } = D;
  const arr = () => { const f = g.flags; if (!f) return []; if (!Array.isArray(f.quick)) f.quick = []; return f.quick; };
  const bar = {};
  bar.get = (i) => dec(arr()[i]);
  bar.list = () => arr().map(dec);
  bar.count = () => arr().filter(Boolean).length;
  const trim = () => { const a = arr(); while (a.length && !a[a.length - 1]) a.pop(); };
  bar.place = (ent, i = null) => {
    const a = arr();
    if (i == null || i < 0 || i >= BAR_MAX) { i = a.findIndex((x, j) => !x && j < BAR_MAX); if (i < 0) { if (a.length >= BAR_MAX) return -1; i = a.length; } }
    while (a.length <= i) a.push(null);
    a[i] = enc(ent); return i;
  };
  bar.clear = (i) => { const a = arr(); if (!a[i]) return false; a[i] = null; for (const c of keys.keysOf('quick' + i)) keys.clear(c); trim(); return true; };
  bar.swap = (i, j) => { const a = arr(); while (a.length <= Math.max(i, j)) a.push(null); [a[i], a[j]] = [a[j], a[i]]; trim(); };
  bar.slotOfItem = (id) => arr().findIndex((s) => s === 'i:' + id);

  // ---- what a dragged thing is, whatever it came from ----
  // { t: 'skill', id } | { t: 'S', i } | { t: 'Q', i } | { t: 'item', id } | { t: 'act', id } | { t: 'no', why }
  const norm = (p) => {
    if (!p) return { t: 'no', why: DX.refuse };
    if (p.kind === 'skill') return { t: 'skill', id: p.id };
    if (p.kind === 'slot') return p.zone === 'S' ? { t: 'S', i: p.i } : p.zone === 'Q' ? { t: 'Q', i: p.i } : p.zone === 'P' ? { t: 'act', id: 'potion' + p.i, fromP: true } : { t: 'no', why: DX.refuse };
    if (p.kind === 'key') {
      const a = p.action, n = D.skillSlotOf(a), q = D.quickSlotOf(a);
      if (n >= 0) return { t: 'S', i: n };
      if (q >= 0) return { t: 'Q', i: q };
      return a && ACTION[a] ? { t: 'act', id: a } : { t: 'no', why: DX.refuse };
    }
    if (p.kind === 'item') { const r = itemRule(p.id, ITEMS); return r.ok ? { t: 'item', id: p.id } : { t: 'no', why: r.why }; }
    if (p.kind === 'act') { const A = ACTION[p.id]; return A && A.group !== 'skill' && A.group !== 'quick' ? { t: 'act', id: p.id } : { t: 'no', why: DX.refuse }; }
    return { t: 'no', why: DX.refuse }; // equipment, mounts, anything else
  };
  bar.norm = norm;
  const H = () => D.hero();
  const learnt = (id) => !!(SKILLS[id] && H()?.skills.includes(id));
  const isUlt = (id) => !!SKILLS[id]?.ult;

  // ---- onto the bar's slots ----
  bar.accept = (p, zone, i) => {
    const n = norm(p); if (n.t === 'no') return { ok: false, why: n.why };
    const wrong = { ok: false, why: DX.wrongSlot };
    if (n.t === 'skill' && !learnt(n.id)) return { ok: false, why: DX.notLearnt };
    if (zone === 'S') {
      if (n.t === 'skill') return (i === 3) === isUlt(n.id) ? { ok: true } : wrong;
      if (n.t === 'S') return n.i === i ? { ok: true, noop: true } : (n.i === 3 || i === 3) ? wrong : { ok: true };
      return wrong;
    }
    if (zone === 'P') {
      if (n.t === 'item') { const P = D.parsePotion(n.id); return P && (P.kind === (i === 1 ? 'mp' : 'hp') || P.kind === 'both') ? { ok: true } : wrong; } // (potions178: a combined draught fits either potion slot)
      return n.t === 'act' && n.id === 'potion' + i ? { ok: true, noop: true } : wrong;
    }
    if (zone === 'Q') {
      if (n.t === 'item' || n.t === 'act') return { ok: true };
      if (n.t === 'Q') return n.i === i ? { ok: true, noop: true } : { ok: true };
      return wrong;
    }
    if (zone === 'N') {
      if (n.t === 'item' || n.t === 'act') return arr().filter(Boolean).length >= BAR_MAX && arr().length >= BAR_MAX ? wrong : { ok: true };
      if (n.t === 'skill') return { ok: true };
      return wrong;
    }
    return wrong;
  };
  // does the drop; returns { ok, msg? }
  bar.drop = (p, zone, i) => {
    const a = bar.accept(p, zone, i); if (!a.ok || a.noop) return a;
    const n = norm(p), h = H();
    let done = false;
    if (zone === 'S') {
      if (n.t === 'skill') { if (isUlt(n.id)) h.setUlt(n.id); else h.assign(i, n.id); done = true; }
      else if (n.t === 'S') { const id = h.slots[n.i]; h.assign(i, id || null); if (!h.slots[n.i] && n.i >= 6) D.freePlace(n.i); done = true; }
    } else if (zone === 'P') {
      const kind = i === 1 ? 'mp' : 'hp'; const pins = (g.flags.potPin ||= {}); pins[kind] = n.id; done = true;
    } else if (zone === 'Q') {
      if (n.t === 'Q') bar.swap(n.i, i);
      else bar.place({ k: n.t === 'item' ? 'i' : 'a', id: n.id }, i);
      done = true;
    } else if (zone === 'N') {
      if (n.t === 'skill') {
        const k = keys.freeKey(); if (!k) return { ok: false, why: DX.refuse };
        D.bindSkill(n.id, k); D.keysChanged(true); D.sync(); return { ok: true, key: k };
      }
      const j = bar.place({ k: n.t === 'item' ? 'i' : 'a', id: n.id });
      if (j < 0) return { ok: false, why: DX.wrongSlot };
      let key = null;
      if (n.t === 'item' && !keys.keyOf('quick' + j)) { key = keys.freeKey(); if (key) keys.place('quick' + j, key, { only: true }); }
      D.keysChanged(true); D.sync(); D.save(); return { ok: true, slot: j, key };
    }
    if (done) { D.sync(); D.save(); D.keysChanged(true); }
    return { ok: done };
  };
  // dragged off the bar: a slot is cleared
  bar.off = (p) => {
    if (p?.kind !== 'slot') return false;
    const h = H();
    if (p.zone === 'Q') { bar.clear(p.i); }
    else if (p.zone === 'P') { const pins = g.flags.potPin; if (pins) delete pins[p.i === 1 ? 'mp' : 'hp']; }
    else if (p.zone === 'S') {
      if (p.i === 3) { DX_say(DX.wrongSlot); return false; }
      if (!h.slots[p.i]) return false;
      h.slots[p.i] = null; if (p.i >= 6) D.freePlace(p.i);
    } else return false;
    D.sync(); D.save(); D.keysChanged(true); return true;
  };
  const DX_say = (m) => D.toast?.(m);

  // ---- onto a key of the keyboard window ----
  bar.acceptKey = (p, code) => {
    const n = norm(p); if (n.t === 'no') return { ok: false, why: n.why };
    if (n.t === 'skill' && !learnt(n.id)) return { ok: false, why: DX.notLearnt };
    if (n.t === 'key') return { ok: true };
    return { ok: true };
  };
  // returns { ok, name, displaced, out }
  bar.dropKey = (p, code) => {
    const a = bar.acceptKey(p, code); if (!a.ok) return a;
    const n = norm(p), h = H();
    if (n.t === 'skill') { const r = D.bindSkill(n.id, code); return { ...r, nameOf: SKILLS[n.id].name }; }
    if (n.t === 'S') {
      const id = h.slots[n.i];
      if (id) { const r = D.bindSkill(id, code); return { ...r, nameOf: SKILLS[id].name }; }
      return { ok: true, displaced: keys.place('skill' + n.i, code, { from: p.kind === 'key' ? p.code : null }), action: 'skill' + n.i };
    }
    if (n.t === 'Q') {
      const from = p.kind === 'key' ? p.code : null, held = keys.actionOf(code);
      let displaced = keys.place('quick' + n.i, code, { only: true, from });
      if (from && held && held !== 'quick' + n.i && !keys.isLocked(from)) displaced = keys.place(held, from) || (displaced === held ? null : displaced);
      return { ok: true, displaced, action: 'quick' + n.i };
    }
    if (n.t === 'item') {
      let j = bar.slotOfItem(n.id); if (j < 0) j = bar.place({ k: 'i', id: n.id });
      if (j < 0) return { ok: false, why: DX.wrongSlot };
      return { ok: true, displaced: keys.place('quick' + j, code, { only: true }), action: 'quick' + j };
    }
    // a default action (roll, sprint, guard, a potion key ...): onto the key; from another key it moves, swapping with what that key held
    const from = p.kind === 'key' ? p.code : null, held = keys.actionOf(code);
    let displaced = keys.place(n.id, code, { from });
    if (from && held && held !== n.id && !keys.isLocked(from)) displaced = keys.place(held, from) || (displaced === held ? null : displaced);
    return { ok: true, displaced, action: n.id };
  };

  // ---- using ----
  bar.use = (i) => {
    const e = bar.get(i); if (!e) return false;
    if (e.k === 'i') return D.useItem(e.id);
    return D.pulse(e.id);
  };
  // what the bar shows: every slot, for the HUD's quick row and the keyboard window's mini bar
  bar.view = () => {
    const out = [];
    arr().forEach((s, i) => {
      const e = dec(s); if (!e) return;
      const key = e.k === 'a' ? keys.keyOf(e.id) : keys.keyOf('quick' + i);
      let name, pi = null, count = null;
      if (e.k === 'i') { const it = ITEMS[e.id]; name = it ? it.name : { en: e.id }; count = h0().count(e.id); }
      else { const A = ACTION[e.id]; name = A?.name || { en: e.id }; pi = A?.pi || null; }
      out.push({ i, k: e.k, id: e.id, name, short: e.k === 'a' ? ACTION[e.id]?.short : null, pi, count, key, icon: e.k === 'i' ? D.iconOf('item', e.id) : null });
    });
    return out;
  };
  const h0 = () => H() || { count: () => 0 };
  return bar;
}
