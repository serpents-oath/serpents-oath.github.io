// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the save's skill state and its rules (pure, no DOM; tests/divine_paths.mjs runs it in node).
// Saved as record.divine beside record.hero (main.js saveRecord); online never has one. Shape (v1):
//   { v, seed, owned: [CP ids in the order she got them], rewards: {ch: id} (one receipt per completed chapter), gates: {gate: {tx, ids,
//     pick, log}} (the persisted offer: written and saved BEFORE the cards are shown; a reload shows the same three), exp: {id: times
//     shown}, last: [previous offer], aff: null|'light'|'dark' (locked by the first drafted overlay), att: base element (attunement),
//     load: { act: [5], mob: id|null (null: the plain roll), pas: [4] }, legacy: {from, ch} | null }
// Loadout (spec 2.1): 5 active slots + the mobility slot (the roll's key) + 4 passive-only sockets; an id in one place only; a card's
// passive works only while it sits in one of the ten places. Changes only at a safe moment (runtime.js safe()).
// Legacy saves (spec 6): Charge and the reward of every chapter she has completed, once; each missed pick waits, oldest first, for
// the next safe moment (pendingGates), offered as at its own gate (eligibility by that gate's chapter: no later card, no spoiler).
import { BY, STARTER, REWARD_OF, GATES, LAST_CH, OVERLAY, BASE, isCP } from './registry.js';
import { offerFor, advance } from './picker.js';

export const VERSION = 1;
export const ACT = 5, PAS = 4;
export const fresh = (seed) => ({ v: VERSION, seed: String(seed), owned: [STARTER], rewards: {}, gates: {}, exp: {}, last: [], aff: null, att: null,
  load: { act: [STARTER, null, null, null, null], mob: null, pas: [null, null, null, null] }, legacy: null });

// a stored state checked and repaired (unknown ids dropped, places made unique); returns a clean copy or null when unusable
export function validate(D) {
  if (!D || typeof D !== 'object' || !Array.isArray(D.owned)) return null;
  const owned = [...new Set(D.owned.filter(isCP))]; if (!owned.includes(STARTER)) owned.unshift(STARTER);
  const seen = new Set(), keep = (id) => (id && owned.includes(id) && !seen.has(id) ? (seen.add(id), id) : null);
  const L = D.load || {};
  const mob = L.mob && BY.get(L.mob)?.role === 'MOBILITY' ? keep(L.mob) : null;
  const act = Array.from({ length: ACT }, (_, i) => keep(L.act?.[i])), pas = Array.from({ length: PAS }, (_, i) => keep(L.pas?.[i]));
  const gates = {}; for (const [k, x] of Object.entries(D.gates || {})) if (Array.isArray(x?.ids) && x.ids.length === 3 && x.ids.every(isCP)) gates[k] = { tx: x.tx, ids: x.ids.slice(), pick: x.ids.includes(x.pick) ? x.pick : null, log: x.log || [] };
  return { v: VERSION, seed: String(D.seed ?? 'x'), owned, rewards: { ...(D.rewards || {}) }, gates, exp: { ...(D.exp || {}) }, last: (D.last || []).filter(isCP),
    aff: OVERLAY.includes(D.aff) ? D.aff : null, att: BASE.includes(D.att) ? D.att : null, load: { act, mob, pas }, legacy: D.legacy || null };
}

const own = (D, id) => { if (!D.owned.includes(id)) D.owned.push(id); };
// put a new card somewhere it works: the first free active slot, else the first free passive socket (else it waits in the collection)
function place(D, id) {
  const L = D.load; if (L.mob === id || L.act.includes(id) || L.pas.includes(id)) return;
  const a = L.act.indexOf(null); if (a >= 0) { L.act[a] = id; return; }
  const p = L.pas.indexOf(null); if (p >= 0) L.pas[p] = id;
}
// the reward of chapter ch (1..20), once; true when it was new
export function grantReward(D, ch) {
  const id = REWARD_OF.get(ch | 0); if (!id || D.rewards[ch]) return false;
  D.rewards[ch] = id; own(D, id); place(D, id); return true;
}
// the gates still to be picked once chapters 1..done are complete, oldest first (gate g opens when chapter g-1 is done)
export const pendingGates = (D, done) => GATES.filter((gt) => gt <= Math.min(LAST_CH, (done | 0) + 1) && !D.gates[gt]?.pick);
export const pickerState = (D) => ({ owned: D.owned.slice(), exp: { ...D.exp }, last: D.last.slice(), aff: D.aff, att: D.att });
// the gate's offer: the persisted one, else a new one recorded now (exposures counted per persisted offer, never per render)
export function openGate(D, gate) {
  const x = D.gates[gate]; if (x) return x;
  const { ids, log } = offerFor(gate, pickerState(D), D.seed);
  for (const id of ids) D.exp[id] = (D.exp[id] || 0) + 1;
  return (D.gates[gate] = { tx: D.seed + ':' + gate + ':' + ids.join(','), ids, pick: null, log });
}
// confirm a pick (one of the persisted three, once). Returns the id or null
export function confirmPick(D, gate, id) {
  const x = D.gates[gate]; if (!x || x.pick || !x.ids.includes(id) || D.owned.includes(id)) return null;
  const st = advance(pickerState(D), [], id); // (exposures were counted when the offer was made)
  x.pick = id; own(D, id); D.last = x.ids.slice(); D.aff = st.aff; D.att = D.att || st.att;
  const s = BY.get(id);
  if (s.role === 'MOBILITY' && !D.load.mob && BASE.includes(s.el)) D.load.mob = id; // the first drafted mobility takes the roll's key
  else place(D, id);
  return id;
}

// ---- loadout
export const placeOf = (D, id) => (D.load.mob === id ? ['mob', 0] : D.load.act.includes(id) ? ['act', D.load.act.indexOf(id)] : D.load.pas.includes(id) ? ['pas', D.load.pas.indexOf(id)] : null);
export const enabled = (D) => new Set([D.load.mob, ...D.load.act, ...D.load.pas].filter(Boolean));
// put id into a place (kind 'act' | 'mob' | 'pas', index); what was there swaps to id's old place. id null empties it (never the
// mobility slot once a drafted mobility holds it: it may only be replaced). Returns a reason string when refused
export function equip(D, id, kind, i = 0) {
  const L = D.load;
  if (id && !D.owned.includes(id)) return 'notOwned';
  if (kind === 'mob') {
    if (!id) return L.mob ? 'mobEmpty' : null;
    if (BY.get(id).role !== 'MOBILITY') return 'notMobility';
  } else if (kind === 'act' ? !(i >= 0 && i < ACT) : !(kind === 'pas' && i >= 0 && i < PAS)) return 'badSlot';
  const cur = kind === 'mob' ? L.mob : L[kind][i];
  const from = id ? placeOf(D, id) : null;
  if (from && from[0] === 'mob' && (!cur || BY.get(cur).role !== 'MOBILITY')) return 'mobEmpty'; // the roll's key never goes empty
  if (from) { if (from[0] === 'mob') L.mob = cur; else L[from[0]][from[1]] = cur; }
  if (kind === 'mob') L.mob = id; else L[kind][i] = id;
  return null;
}
// the attunement (a base element of a drafted card she owns)
export function attune(D, el) { if (!BASE.includes(el) || !D.owned.some((id) => BY.get(id).src === 'draft' && BY.get(id).el === el)) return 'notOwned'; D.att = el; return null; }

// ---- legacy (a save from before Divine Paths): done = chapters completed. Charge + one reward per completed chapter, exactly once
export function migrateLegacy(seed, done, from = 'v4') {
  const D = fresh(seed); D.legacy = { from, ch: done | 0 };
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
