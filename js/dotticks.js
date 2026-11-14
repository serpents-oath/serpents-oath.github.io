// dmg155 (Roy 13.11: "sometimes with poison ticks or such, lots and lots of ticks of 1 come up; it should tick every half second,
// 4 times and that's it; just split all the damage it did into 4 times"). Every damage-over-time on a monster (poison, burn,
// bleed: weapon specials, set and family passives, skills, job skills) now lands in DOT_TICKS ticks, one every DOT_EVERY s.
// The damage is the same: what an application added to the old total (its dps x its time, or what a refresh of a full stack
// added) goes into its monster's queue of that kind; the queue pays itself out in 4 ticks, the rounding remainder on the last.
// A new application of a kind already ticking merges into it: the 4 ticks start over with the whole pool, the rhythm keeps.
//
// Enemy.addDot (entities.js and its subclasses' update loops): the old stacks (e.dots: kind, dps, t) stay exactly as they were,
// counting down their old time for whoever reads them (synergies, the rogue's layers, cleanses); they no longer deal damage.
// The damage is dotTicks(e, dt): [{ kind, n }] for each tick due this frame (n: whole hit points, never 0).
// skillcore.js statuses (core.dot) use the same DOT_TICKS / DOT_EVERY on their own queue (e._skq), see there.
// Monsters' damage-over-time on the player is not on these paths and is unchanged.

export const DOT_TICKS = 4, DOT_EVERY = .5;
const EPS = 1e-9, NONE = Object.freeze([]);

// add `amount` hit points to e's queue of `kind` (a negative amount: a refresh that cut a stack's time short takes it back)
export function queueDot(e, kind, amount) {
  if (!Number.isFinite(amount)) return;
  const Q = e._dq || (e._dq = {}), s = Q[kind];
  if (s) { s.pool = Math.max(0, s.pool + amount); s.n = DOT_TICKS; } // (merged: the 4 ticks start over, the rhythm keeps)
  else if (amount > EPS) Q[kind] = { pool: amount, n: DOT_TICKS, next: DOT_EVERY };
}

// Enemy.addDot's bookkeeping, as it always was (a full stack refreshes its oldest one's time), plus what that added to the queue
export function applyDot(e, kind, dps, dur, stacks = 1) {
  const same = e.dots.filter((d) => d.kind === kind);
  if (same.length >= stacks) { const d = same[0]; queueDot(e, kind, d.dps * (dur - Math.max(0, d.t))); d.t = dur; return; }
  e.dots.push({ kind, dps, t: dur, acc: 0 });
  queueDot(e, kind, dps * dur);
}

// the ticks due this frame: [{ kind, n }]
export function dotTicks(e, dt) {
  const Q = e._dq; if (!Q) return NONE;
  let out = NONE;
  for (const kind in Q) {
    const s = Q[kind]; s.next -= dt;
    while (s.next <= 0 && s.n > 0) {
      s.next += DOT_EVERY;
      const n = Math.max(0, Math.floor((s.n === 1 ? s.pool : s.pool / s.n) + EPS)); s.n--; s.pool -= n;
      if (n > 0) (out === NONE ? (out = []) : out).push({ kind, n });
    }
    if (s.n <= 0) delete Q[kind];
  }
  return out;
}

// what is still to come of a kind (the rogue's Coup de Grâce bursts it), and clearing it
export const dotPending = (e, kind) => e._dq?.[kind]?.pool || 0;
export function clearDots(e, kind) { if (!e._dq) return; if (kind) delete e._dq[kind]; else e._dq = null; }
