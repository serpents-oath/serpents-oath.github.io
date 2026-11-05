// BETA ONLINE: PARTY DUNGEONS, the route's mechanics as pure state (tests/dungeons_rules.mjs plays them in node; realm.js
// builds their props and feeds them the pulls; every page of the instance gets the same pulls on the 'dg' channel).
// The spec: "mechanics that need more than one player must have a solo-safe alternative; no soft lock."
//   Winches (the sluice room, data.js mech kind 'twin'): n winches must all be turned within a window of each other.
//     A party (two or more inside): partyWindow seconds (6: two players, one at each, count to three).
//     Alone: soloWindow, or (0) the time to run from one winch to the farthest one at walking pace, x1.5, plus 2 s; every miss
//     widens it by 25% (up to x2), and a turned winch only springs back when its window runs out, so she can always try again:
//     there is no state from which the door cannot be opened.
//   ReadyCheck (the boss gate): everyone inside says ready, or the first one's word plus `waitS` seconds (no one can hold the
//     party at the door for ever); alone, her word is enough.
export const WALK = 5.2; // m/s: the pace the solo window is reckoned at (a little under her run, so a stumble still makes it)

export function soloWindowOf(mech, spots) {
  if (mech.soloWindow > 0) return mech.soloWindow;
  let far = 0;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) far = Math.max(far, Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z));
  return Math.round(((far / WALK) * 1.5 + 2) * 10) / 10;
}

export class Winches {
  constructor(mech, spots) {
    this.mech = mech; this.spots = spots; this.n = mech.n || spots.length;
    this.pulled = new Array(this.n).fill(null); // [t, by] while turned
    this.open = false; this.misses = 0; this.log = [];
  }
  // the window right now: party or solo (players: how many are inside, alive)
  window(players = 1) {
    if (players >= 2) return this.mech.partyWindow || 6;
    return Math.min(2, 1 + .25 * this.misses) * soloWindowOf(this.mech, this.spots);
  }
  // one turned at t (seconds of the shared clock); returns 'open' when this pull opened the door, 'held' when it now waits
  // for the others, 'already' when it was already turned or the door is open
  pull(i, t, by = null, players = 1) {
    if (this.open) return 'already';
    if (!(i >= 0 && i < this.n)) return 'bad';
    this.tick(t, players);
    if (this.pulled[i]) return 'already';
    this.pulled[i] = [t, by];
    this.log.push({ i, t, by });
    if (this.pulled.every(Boolean)) { this.open = true; return 'open'; }
    return 'held';
  }
  // the turned ones whose window ran out spring back (a miss, when it was not the last one)
  tick(t, players = 1) {
    if (this.open) return 0;
    const W = this.window(players); let back = 0;
    for (let i = 0; i < this.n; i++) if (this.pulled[i] && t - this.pulled[i][0] > W) { this.pulled[i] = null; back++; }
    if (back) this.misses++;
    return back;
  }
  // 0..1 of the window left on a turned one (the prop's dial), 0 when it is not turned
  left(i, t, players = 1) { const p = this.pulled[i]; if (!p || this.open) return 0; return Math.max(0, 1 - (t - p[0]) / this.window(players)); }
  get turned() { return this.pulled.filter(Boolean).length; }
}

export class ReadyCheck {
  constructor({ waitS = 20 } = {}) { this.waitS = waitS; this.ready = new Map(); this.first = null; this.done = false; }
  say(id, t) { if (this.done) return false; if (!this.ready.has(id)) this.ready.set(id, t); this.first ??= t; return true; }
  // ids: who is inside now (alive or not): all ready, or the first word plus waitS
  check(ids, t) {
    if (this.done) return true;
    if (this.first == null) return false;
    if (ids.length && ids.every((id) => this.ready.has(id))) return (this.done = true);
    if (t - this.first >= this.waitS) return (this.done = true);
    return false;
  }
  countdown(t) { return this.first == null || this.done ? null : Math.max(0, Math.ceil(this.waitS - (t - this.first))); }
}
