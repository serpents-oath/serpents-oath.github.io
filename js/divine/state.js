// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the save's skill state and its rules (pure, no DOM; tests/divine_paths.mjs runs it in node).
// Saved as record.divine beside record.hero (main.js saveRecord); online never has one. Shape (v2, Roy 06.12):
//   { v, seed, owned: [CP ids in the order she got them], rewards: {ch: id} (one receipt per completed chapter), gates: {gate: {tx, ids,
//     pick, log}} (the persisted offer: written and saved BEFORE the cards are shown; a reload shows the same three), exp: {id: times
//     shown}, last: [previous offer], aff: null|'light'|'dark' (locked by the first drafted overlay), att: base element (attunement),
//     load: { bar: [20] }, legacy: {from, ch} | null, first: true on a new game (the start pick, gate 1, is hers to make; Roy 06.12) }
//     (Roy 06.12: the v2 mobility slot is gone; an old save's moves into a bar cell)
// Loadout (Roy 06.12, later: "make up to 10 slots, and an arrow that opens 10 more ... no need to limit"; replaces spec 2.1's 5 active
// + 4 passive places, v1): the campaign's skill bar IS the loadout: 20 cells (0-9 the HUD's bar, 10-19 the bar the arrow opens), each a
// skill id (a CP card, or RISE), an item 'i:<item id>', an action 'a:<action id>' ('a:potion0': the health potion key, its draught as
// that key chooses it) or null. An id sits in one place only (moving it swaps). A card's
// passive works while it sits anywhere on the bar. Roy 06.12: a mobility card is a skill like any other; Space stays the roll unless she binds
// the card's cell to Space herself (keys.js place). Changes that move a CP card only at a safe moment
// (runtime.js safe()). A v1 state moves in as: its 5 active places -> cells 0-4 (Q E R X Z), the health potion -> cell 6 (its key 1),
// its 4 passive sockets -> cells 7-10.
// Legacy saves (spec 6; a new game has no Charge until chapter 2's reward, Roy 06.12): Charge and the reward of every chapter she has completed, once; each missed pick waits, oldest first, for
// the next safe moment (pendingGates), offered as at its own gate (eligibility by that gate's chapter: no later card, no spoiler).
import { BY, STARTER, CHARGE_CH, REWARD_OF, GATES, START_GATE, LAST_CH, OVERLAY, BASE, isCP } from './registry.js';
import { offerFor, advance } from './picker.js';

export const VERSION = 2;
export const CELLS = 20, ROW = 10, POTION_CELL = 6;
const freshBar = () => { const b = Array(CELLS).fill(null); b[POTION_CELL] = 'a:potion0'; return b; };
export const fresh = (seed) => ({ v: VERSION, seed: String(seed), owned: [], rewards: {}, gates: {}, exp: {}, last: [], aff: null, att: null,
  load: { bar: freshBar() }, legacy: null, first: true }); // (Roy 06.12: no starter skill; the start pick (gate 1) is her first; Charge comes with chapter CHARGE_CH's reward)
const isThing = (v) => typeof v === 'string' && /^[ia]:[\w.-]{1,64}$/.test(v); // an item or an action on the bar
const isOtherSkill = (v) => typeof v === 'string' && !isCP(v) && !isThing(v) && /^[\w-]{1,48}$/.test(v); // (RISE: runtime.js checks she owns it)

// a stored state checked and repaired (unknown ids dropped, places made unique); returns a clean copy or null when unusable
export function validate(D) {
  if (!D || typeof D !== 'object' || !Array.isArray(D.owned)) return null;
  const owned = [...new Set(D.owned.filter(isCP))]; // (Roy 06.12: a save that owns Charge keeps it; a new one no longer owns it from the start)
  const seen = new Set(), keep = (id) => (id && owned.includes(id) && !seen.has(id) ? (seen.add(id), id) : null);
  const L = D.load || {};
  const cell = (v) => (isCP(v) ? keep(v) : (isThing(v) || isOtherSkill(v)) && !seen.has(v) ? (seen.add(v), v) : null);
  let bar;
  if (Array.isArray(L.bar)) bar = Array.from({ length: CELLS }, (_, i) => cell(L.bar[i]));
  else { // v1: 5 active, 4 passive -> the bar (see the header)
    bar = Array(CELLS).fill(null);
    for (let i = 0; i < 5; i++) bar[i] = cell(L.act?.[i]);
    bar[POTION_CELL] = cell('a:potion0');
    for (let i = 0; i < 4; i++) bar[7 + i] = cell(L.pas?.[i]);
  }
  const gates = {}; for (const [k, x] of Object.entries(D.gates || {})) if (Array.isArray(x?.ids) && x.ids.length === 3 && x.ids.every(isCP)) gates[k] = { tx: x.tx, ids: x.ids.slice(), pick: x.ids.includes(x.pick) ? x.pick : null, log: x.log || [] };
  const out = { v: VERSION, seed: String(D.seed ?? 'x'), owned, rewards: { ...(D.rewards || {}) }, gates, exp: { ...(D.exp || {}) }, last: (D.last || []).filter(isCP),
    aff: OVERLAY.includes(D.aff) ? D.aff : null, att: BASE.includes(D.att) ? D.att : null, load: { bar }, legacy: D.legacy || null,
    // (the start pick: a new game's; also a save made while a new game owned nothing at all, before this. A save that owns a skill gets none)
    first: !!D.first || (!D.legacy && !owned.length && !Object.keys(D.rewards || {}).length) };
  // Roy 06.12 ("it does not replace the roll"): a save from the days of the mobility slot keeps that skill, in a bar cell; Space is the roll again
  const m = L.mob; if (isCP(m) && owned.includes(m) && !seen.has(m)) place(out, m);
  return out;
}

const own = (D, id) => { if (!D.owned.includes(id)) D.owned.push(id); };
// put a new card on the bar: the first free cell of the HUD's bar, else of the second bar (else it waits in the collection)
function place(D, id) {
  const L = D.load; if (L.bar.includes(id)) return;
  const a = L.bar.indexOf(null); if (a >= 0) L.bar[a] = id;
}
// the reward of chapter ch (1..20), once; true when it was new
export function grantReward(D, ch) {
  const id = REWARD_OF.get(ch | 0); if (!id || D.rewards[ch]) return false;
  D.rewards[ch] = id; own(D, id); place(D, id);
  if (ch === CHARGE_CH && !D.rewards.charge) { D.rewards.charge = STARTER; own(D, STARTER); place(D, STARTER); } // (Roy 06.12: Charge, the dash, joins here)
  return true;
}
// the gates still to be picked once chapters 1..done are complete, oldest first (gate g opens when chapter g-1 is done; gate 1, the
// start pick, only on a new game: D.first)
export const pendingGates = (D, done) => GATES.filter((gt) => (gt !== START_GATE || D.first) && gt <= Math.min(LAST_CH, (done | 0) + 1) && !D.gates[gt]?.pick);
export const pickerState = (D) => ({ owned: D.owned.slice(), exp: { ...D.exp }, last: D.last.slice(), aff: D.aff, att: D.att });
// the gate's offer: the persisted one, else a new one recorded now (exposures counted per persisted offer, never per render)
export function openGate(D, gate) {
  const x = D.gates[gate]; if (x) return x;
  const { ids, log } = offerFor(gate, pickerState(D), D.seed);
  if (gate !== START_GATE) for (const id of ids) D.exp[id] = (D.exp[id] || 0) + 1; // (the start pick is not counted as an exposure: picker.js)
  return (D.gates[gate] = { tx: D.seed + ':' + gate + ':' + ids.join(','), ids, pick: null, log });
}
// confirm a pick (one of the persisted three, once). Returns the id or null
export function confirmPick(D, gate, id) {
  const x = D.gates[gate]; if (!x || x.pick || !x.ids.includes(id) || D.owned.includes(id)) return null;
  const st = advance(pickerState(D), [], id); // (exposures were counted when the offer was made)
  x.pick = id; own(D, id); D.last = x.ids.slice(); D.aff = st.aff; D.att = D.att || st.att;
  const s = BY.get(id);
  place(D, id); // (Roy 06.12: a mobility card is an ordinary skill of the bar; the roll stays on its own key)
  return id;
}

// ---- loadout
export const placeOf = (D, v) => (D.load.bar.includes(v) ? ['bar', D.load.bar.indexOf(v)] : null);
export const enabled = (D) => new Set(D.load.bar.filter(isCP));
// put v into a bar cell (kind 'bar', cell 0..19); what was there swaps to v's old place. v null empties it. v: a CP card she owns, another
// skill id, 'i:item' or 'a:action'. Returns a reason string when refused (Roy 06.12: no mobility slot any more, so no 'mob' place)
export function equip(D, v, kind, i = 0) {
  const L = D.load;
  if (v && isCP(v) && !D.owned.includes(v)) return 'notOwned';
  if (v && !isCP(v) && !isThing(v) && !isOtherSkill(v)) return 'badSlot';
  if (!(kind === 'bar' && i >= 0 && i < CELLS)) return 'badSlot';
  const cur = L.bar[i], from = v ? placeOf(D, v) : null;
  if (from) L.bar[from[1]] = cur;
  L.bar[i] = v;
  return null;
}
// the attunement (a base element of a drafted card she owns)
export function attune(D, el) { if (!BASE.includes(el) || !D.owned.some((id) => BY.get(id).src === 'draft' && BY.get(id).el === el)) return 'notOwned'; D.att = el; return null; }

// ---- legacy (a save from before Divine Paths): done = chapters completed. Charge + one reward per completed chapter, exactly once
export function migrateLegacy(seed, done, from = 'v4') {
  const D = fresh(seed); D.legacy = { from, ch: done | 0 }; D.first = false; // (a save from before: no start pick)
  own(D, STARTER); place(D, STARTER); D.rewards.charge = STARTER; // (a save from before already had Charge: nothing is taken from it)
  for (let c = 1; c <= Math.min(LAST_CH, done | 0); c++) grantReward(D, c);
  return D;
}
// the chapters completed from the story's state (story.js: ch is the chapter she is in; the story over once c20_end is done)
export function chaptersDone(story) {
  if (!story) return 0;
  const n = typeof story.ch === 'string' ? (story.ch === 'prologue' ? 0 : parseInt(story.ch.slice(2), 10) || 0) : 0;
  if ((story.done || []).includes('c20_end')) return LAST_CH;
  return Math.max(0, n - 1);
}
