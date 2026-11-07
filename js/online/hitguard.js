// BETA ONLINE: what a blow another page says it landed on MY hero must look like before authority.js takeHits applies it
// (audit F-03-01 / F-03-06). Receiver-side only, silent: a blow that fails is dropped and counted (stats.drop), nobody is
// kicked. Every bound is generous on purpose (lag, a runner far from its monster, multi-hit ticks): an honest runner never
// reaches one. Pure (no game, no network) so tests/sec_takehits.mjs can run it in node.
import { monsterDmgLevel } from '../pacing.js';

export const GUARD = {
  reach: 320,     // m: the sender (as its presence says) must be within this of the blow's origin and of me (a runner is within
                  //    AUTH.dropR 175 of its monster and a monster's blow within ~20 m of its target; x2 for presence lag)
  lethalReach: 160, // m: a pierce+boss blow (the lethal path) must have its origin this near ME
  ampMul: 400,    // per-blow cap = monsterDmgLevel(L) x this (the hardest authored blow x heavy x boss is ~100 x 1-2 at L1 scale)
  levelSlack: 60, // levels a monster may stand over the highest level this page knows of (sender, me, the monster I hold)
  rate: 60,       // blows a second per sender (token bucket refill): a crowd of monsters ticking on me, a multi-hit's ticks
  burst: 120,     // ...and the bucket's size
  knock: 60,      // |h[6]|, |h[7]| at most (the knock vector is a few m/s)
  slowDur: 12,    // s at most
};

// per-sender token buckets; now = ms. Returns true when the sender may send one more blow.
export function newBuckets() { return new Map(); }
export function takeToken(buckets, id, now, G = GUARD) {
  let b = buckets.get(id);
  if (!b) { b = { n: G.burst, t: now }; buckets.set(id, b); if (buckets.size > 400) for (const [k, v] of buckets) if (now - v.t > 60000) buckets.delete(k); }
  b.n = Math.min(G.burst, b.n + (Math.max(0, now - b.t) / 1000) * G.rate); b.t = now;
  if (b.n < 1) return false;
  b.n -= 1; return true;
}

// v: { h (the entry), sender: { x, z, level } | null (a known peer in my zones, from presence), me: { x, z, level },
//      mon: { x, z, level } | null (the monster as I hold it), buckets, now }
// -> { ok: true, lv, base, knockX, knockZ, slowK, slowT } or { ok: false, why }
export function vetHit(v, G = GUARD) {
  const { h, sender: S, me: M, mon: E } = v;
  if (!S || !Number.isFinite(S.x) || !Number.isFinite(S.z)) return { ok: false, why: 'peer' };
  if (!takeToken(v.buckets, v.id, v.now, G)) return { ok: false, why: 'rate' };
  const ox = Number.isFinite(+h[3]) && +h[3] ? +h[3] : (E ? E.x : M.x), oz = Number.isFinite(+h[4]) && +h[4] ? +h[4] : (E ? E.z : M.z);
  const flags = h[5] | 0, lethal = !!(flags & 2) && !!(flags & 4);
  if (Math.hypot(S.x - ox, S.z - oz) > G.reach || Math.hypot(S.x - M.x, S.z - M.z) > G.reach) return { ok: false, why: 'range' };
  if (E && Math.hypot(S.x - E.x, S.z - E.z) > G.reach) return { ok: false, why: 'range' };
  if (lethal && Math.hypot(ox - M.x, oz - M.z) > G.lethalReach) return { ok: false, why: 'range' };
  const top = Math.max(E?.level || 0, S.level || 1, M.level || 1) + G.levelSlack;
  const lv = Math.max(1, Math.min(top, +h[10] || E?.level || 1));
  const base = Math.min(+h[2], monsterDmgLevel(lv) * G.ampMul);
  const c = (x, m) => Math.max(-m, Math.min(m, +x || 0));
  return { ok: true, lv, base, lethal, knockX: c(h[6], G.knock), knockZ: c(h[7], G.knock), slowK: Math.max(0, Math.min(.7, +h[8] || 0)), slowT: Math.max(0, Math.min(G.slowDur, +h[9] || 1)) };
}
