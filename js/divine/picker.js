// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the draft gate's offer picker (spec 3). Pure and deterministic (seed per save), no DOM.
// HARD rules (never relaxed): three distinct ids; every one a draft card whose earliest chapter <= the gate, not owned, shown fewer
// than MAX_EXPOSE (3) times before, not of the alignment opposite to a locked affinity; the start gate (1, Roy 06.12: the first skill at
// the start, no temple) offers three base AOE cards of three different elements (no mobility; AOE cards are chapter-3 cards, the start
// pick is the one exception to "nothing before its chapter"); gate 2 is an ordinary pick whose reach is chapter 3 (so it is not
// mobility-only: chapter 2's cards are the five mobility ones, Charge itself comes with chapter 2's reward); and the offer must leave
// every later gate able to offer three (feasibility, below). The start pick's three are not counted as exposures (a 20th pick from the
// same 39 cards would otherwise leave the last gates short of three eligible cards).
// SOFT preferences, in order (relaxed one by one only when the hard rules demand it): at the first overlay gate (15) one light and
// one dark card while unaligned (after the lock: one of the locked alignment); the attuned element's missing role (AOE, BOSS, BUFF,
// UTILITY); unseen cards, not the previous offer's, not a third exposure (cap 2 preferred); different elements and roles; seeded
// stable tie-break. A third exposure is logged (offer.log).
// FEASIBILITY (spec 3: "validate future eligibility under all possible picks ... reject a bad seed before displaying"): a candidate
// offer is accepted only if, for each of its three picks, the rest of the campaign can still be played out under every adversary in
// ADVERSARIES (pick the first / last / most-exposed / least-exposed card, and at the overlay gates each alignment), each later gate
// built by this same picker (one level of lookahead per simulated gate, memoised by state). This is a bounded search, not an
// exhaustive proof; tests/divine_paths.mjs runs it over thousands of seeds and every adversary. If no candidate is feasible the
// picker throws DesignBug (the save is kept; never a two-card offer, never a fourth exposure).
import { DRAFT, BASE, OVERLAY, OVERLAY_CH, LAST_CH, MAX_EXPOSE, SOFT_EXPOSE, START_GATE } from './registry.js';

export class DesignBug extends Error {}
const ROLE_ORDER = ['AOE', 'BOSS', 'BUFF', 'UTILITY'];

// a small seeded generator (mulberry32) over a string hash
export function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
export function rng(seedStr) { let a = hashStr(String(seedStr)) || 1; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// the picker's view of a save: { owned: [ids], exp: {id: n}, last: [ids], aff: null|'light'|'dark', att: element|null }
// the latest chapter of a card a gate may offer (Roy 06.12: the start pick and gate 2 reach chapter 3, see the header)
export const reach = (gate) => (gate <= 2 ? 3 : gate);
export function eligible(gate, st) {
  const own = new Set(st.owned);
  if (gate === START_GATE) return DRAFT.filter((s) => s.role === 'AOE' && BASE.includes(s.el) && !own.has(s.id) && (st.exp[s.id] || 0) < MAX_EXPOSE);
  return DRAFT.filter((s) => s.ch <= reach(gate) && !own.has(s.id) && (st.exp[s.id] || 0) < MAX_EXPOSE && !(OVERLAY.includes(s.el) && st.aff && s.el !== st.aff));
}

// the preferred offer (soft rules) from the eligible list, skipping `ban` (ids a feasibility retry rules out)
function prefer(gate, st, seed, ban) {
  const R = rng(seed + ':' + gate), el = eligible(gate, st).filter((s) => !ban.has(s.id));
  const noise = new Map(el.map((s) => [s.id, R()])), last = new Set(st.last || []);
  const key = (s) => [(st.exp[s.id] || 0) >= SOFT_EXPOSE ? 1 : 0, last.has(s.id) ? 1 : 0, st.exp[s.id] || 0, noise.get(s.id)];
  const cmp = (a, b) => { const A = key(a), B = key(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return A[i] - B[i]; return 0; };
  const out = [];
  const add = (list) => { const c = list.filter((s) => !out.includes(s)).sort(cmp); if (c.length && out.length < 3) { out.push(c[0]); return true; } return false; };
  if (gate === START_GATE) { // the start: three base AOE cards of three elements (Roy 06.12)
    for (const s of el.slice().sort(cmp)) if (out.length < 3 && !out.some((o) => o.el === s.el)) out.push(s);
    return out;
  }
  if (gate >= OVERLAY_CH) {
    if (!st.aff) { add(el.filter((s) => s.el === 'light')); add(el.filter((s) => s.el === 'dark')); }
    else add(el.filter((s) => s.el === st.aff));
  }
  if (st.att) { // the attuned element's first missing role (it is never forced: the other two cards stay free)
    const own = new Set(st.owned), have = new Set(DRAFT.filter((s) => own.has(s.id) && s.el === st.att).map((s) => s.role));
    for (const r of ROLE_ORDER) { if (have.has(r)) continue; if (add(el.filter((s) => s.el === st.att && s.role === r))) break; }
  }
  // diversity: a card of an element and a role not yet in the offer, then anything
  while (out.length < 3) {
    if (add(el.filter((s) => !out.some((o) => o.el === s.el) && !out.some((o) => o.role === s.role)))) continue;
    if (add(el.filter((s) => !out.some((o) => o.el === s.el)))) continue;
    if (!add(el)) break;
  }
  return out;
}

// apply an offer and a pick to a picker state (a copy)
export function advance(st, offer, pick) {
  const exp = { ...st.exp }; for (const id of offer) exp[id] = (exp[id] || 0) + 1;
  const s = DRAFT.find((x) => x.id === pick);
  return { owned: [...st.owned, pick], exp, last: offer.slice(), aff: st.aff || (s && OVERLAY.includes(s.el) ? s.el : null), att: st.att || (s && BASE.includes(s.el) ? s.el : null) };
}

const ADVERSARIES = [
  (o) => o[0], (o) => o[2], (o) => o[1],
  (o, st) => o.slice().sort((a, b) => (st.exp[b] || 0) - (st.exp[a] || 0))[0],
  (o) => o.find((id) => DRAFT.find((s) => s.id === id).el === 'light') || o[0],
  (o) => o.find((id) => DRAFT.find((s) => s.id === id).el === 'dark') || o[0],
];
const skey = (gate, st) => gate + '|' + st.owned.slice().sort().join(',') + '|' + Object.entries(st.exp).filter(([, n]) => n).sort().map(([k, n]) => k + n).join(',') + '|' + (st.last || []).join(',') + '|' + st.aff + '|' + st.att;
// can every gate from `gate` on be played out from st, under every adversary? (the later gates without their own lookahead)
function playable(gate, st, seed, memo) {
  if (gate > LAST_CH) return true;
  const k = skey(gate, st); if (memo.has(k)) return memo.get(k);
  let ok = true;
  const o = prefer(gate, st, seed, new Set()).map((s) => s.id);
  if (o.length < 3) ok = false;
  else for (const adv of ADVERSARIES) { const p = adv(o, st); if (!playableLine(gate + 1, advance(st, o, p), seed, adv)) { ok = false; break; } }
  memo.set(k, ok); return ok;
}
function playableLine(gate, st, seed, adv) {
  for (let c = gate; c <= LAST_CH; c++) { const o = prefer(c, st, seed, new Set()).map((s) => s.id); if (o.length < 3) return false; st = advance(st, o, adv(o, st)); }
  return true;
}

// the offer for a gate: { ids: [3], log: [notes] }. Throws DesignBug when nothing feasible exists.
export function offerFor(gate, st, seed, { lookahead = true } = {}) {
  const log = [];
  const tryOffer = (ban) => {
    const o = prefer(gate, st, seed, ban); if (o.length < 3) return null;
    const ids = o.map((s) => s.id);
    if (lookahead && gate < LAST_CH) { const memo = new Map(); for (const p of ids) if (!playable(gate + 1, advance(st, gate === START_GATE ? [] : ids, p), seed, memo)) return null; }
    return ids;
  };
  let ids = tryOffer(new Set());
  if (!ids) { // relax: rule out one or two of the preferred cards at a time (bounded), the most-exposed first
    const base = prefer(gate, st, seed, new Set()).map((s) => s.id), pool = eligible(gate, st).map((s) => s.id);
    const order = base.concat(pool.filter((id) => !base.includes(id))).sort((a, b) => (st.exp[b] || 0) - (st.exp[a] || 0));
    outer: for (let n = 1; n <= 2; n++) for (let i = 0; i < order.length; i++) for (let j = n === 1 ? i : i + 1; j < order.length; j++) {
      const ban = new Set(n === 1 ? [order[i]] : [order[i], order[j]]);
      if ((ids = tryOffer(ban))) { log.push('relaxed: without ' + [...ban].join(',')); break outer; }
      if (n === 1) break;
    }
  }
  if (!ids) throw new DesignBug(`no feasible offer at gate ${gate} (eligible ${eligible(gate, st).length})`);
  for (const id of ids) if ((st.exp[id] || 0) + 1 >= MAX_EXPOSE) log.push('third exposure: ' + id);
  if (new Set(ids).size !== 3) throw new DesignBug('duplicate ids');
  return { ids, log };
}
