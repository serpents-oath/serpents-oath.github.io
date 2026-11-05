// BETA ONLINE: PARTY DUNGEONS 4 and 5 (Roy 05.11, party-dungeons-brief.md 5: "The Drowned Reliquary" and "The Starfall Abyss";
// Documentation/dungeons/IMPLEMENTATION_PLAN.md WP4 / WP5), the pure half: no DOM, no three.js, node imports it
// (tests/dungeons_deep.mjs). The 3D half is deeprealm.js (the places), deepboss.js (the fights), keteios.js / ouranos.js
// (the bodies) and deep.js (what a run of these two dungeons adds to instance.js).
//   Valves      the Tide Locks (dungeon 4's mechanic room): three valves, any order, all open within the tide's window. A
//               current crosses the room and drags the swimmer west, so the walk between them is slower than it looks.
//               Party: partyWindow s. Alone: the shortest walk through all of them against the current, x1.5, + 2 s; every
//               miss widens it by 25% (up to x2). Same contract as mechanics.js Winches (instance.js drives either one).
//   Orrery      the Orrery (dungeon 5's): three rings of `steps` notches, each console turns its ring one notch; aligned
//               (every ring at 0) opens the gate. With two or more alive inside the stars drift: every driftS s the next
//               unaligned ring slips one notch back (deterministic from the shared clock, so every page agrees). Alone the
//               rings stay where they are and hint() names the next turn. No state from which it cannot be aligned.
//   shapes      the new blows' shapes, judged by each page for its own hero (deep.js): annulus, half-disc flood, facing a gaze,
//               the tidal wave's two lanes with a gap, the starfall arena's plates (which plate a point stands on)
import { Winches, WALK } from './mechanics.js';

const TAU = Math.PI * 2;
export const dAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

// ------------------------------------------------------------------ the tide locks
// the shortest open walk through every spot (n is 3: all the orders)
export function tourLen(spots) {
  const n = spots.length, idx = [...Array(n).keys()]; let best = Infinity;
  const perm = (a, k) => {
    if (k === a.length) { let L = 0; for (let i = 1; i < a.length; i++) L += Math.hypot(spots[a[i]].x - spots[a[i - 1]].x, spots[a[i]].z - spots[a[i - 1]].z); best = Math.min(best, L); return; }
    for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; perm(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; }
  };
  perm(idx, 0); return n > 1 ? best : 0;
}
export function soloValveWindow(mech, spots) {
  if (mech.soloWindow > 0) return mech.soloWindow;
  const v = Math.max(2, WALK - (mech.current || 0) * .5); // (half the walk is against the current, half with it)
  return Math.round(((tourLen(spots) / v) * 1.5 + 2) * 10) / 10;
}
export class Valves extends Winches {
  window(players = 1) {
    if (players >= 2) return this.mech.partyWindow || 9;
    return Math.min(2, 1 + .25 * this.misses) * soloValveWindow(this.mech, this.spots);
  }
}

// ------------------------------------------------------------------ the orrery
// a small deterministic hash of the instance id: the rings' starting notches (every page the same)
export function seedOf(id) { let h = 2166136261; for (const c of String(id || 'x')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
export class Orrery {
  constructor(mech, spots, seed = 1) {
    this.mech = mech; this.spots = spots; this.n = mech.n || spots.length; this.steps = mech.steps || 6; this.driftS = mech.driftS || 7;
    let s = seed >>> 0 || 1; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    this.init = Array.from({ length: this.n }, () => 1 + Math.floor(rnd() * (this.steps - 1))); // (never already in line)
    this.turns = new Array(this.n).fill(0); this.drift = new Array(this.n).fill(0);
    this.pulled = new Array(this.n).fill(null); // (Winches' contract: a console is never "held"; every use turns its ring)
    this.open = false; this.misses = 0; this.log = []; this.t0 = null; this.epoch = 0;
  }
  pos(i) { return ((this.init[i] + this.turns[i] - this.drift[i]) % this.steps + this.steps) % this.steps; }
  aligned(i) { return this.pos(i) === 0; }
  get turned() { let k = 0; for (let i = 0; i < this.n; i++) if (this.aligned(i)) k++; return k; }
  window() { return this.driftS; }
  left() { return 0; }
  // a console used at t: its ring one notch on; 'open' when this lined them all up
  pull(i, t, by = null, players = 1) {
    if (this.open) return 'already';
    if (!(i >= 0 && i < this.n)) return 'bad';
    if (this.t0 == null || t < this.t0) { this.t0 = t; this.epoch = 0; }
    this.tick(t, players);
    this.turns[i]++; this.log.push({ i, t, by });
    if (this.check()) return 'open';
    return 'held';
  }
  check() { if (!this.open && Array.from({ length: this.n }, (_, i) => this.aligned(i)).every(Boolean)) this.open = true; return this.open; }
  // the stars drift (a party only): one notch back on the next unaligned ring for every driftS s since the first turn
  tick(t, players = 1) {
    if (this.open || this.t0 == null) return 0;
    const ep = Math.floor((t - this.t0) / this.driftS); let back = 0;
    while (this.epoch < ep) {
      this.epoch++;
      if (players < 2) continue; // (alone: the rings keep their place)
      for (let k = 0; k < this.n; k++) { const i = (this.epoch + k) % this.n; if (!this.aligned(i)) { this.drift[i]++; back++; break; } }
    }
    if (back) this.misses += back;
    return back;
  }
  // the hint (solo, and shown to everyone): the ring to turn next and how many notches it still needs
  hint() { for (let i = 0; i < this.n; i++) if (!this.aligned(i)) return { i, need: (this.steps - this.pos(i)) % this.steps }; return null; }
}

// ------------------------------------------------------------------ the shapes (each page judges its own hero)
export const inAnnulus = (S, x, z, pad = .4) => { const d = Math.hypot(x - S.x, z - S.z); return d > S.r1 - pad && d < S.r2 + pad; };
// the flooded half of the arena: the side of the line through its centre at angle a (1 m of margin on the dry side)
export const inFlood = (F, x, z, pad = 0) => (x - F.x) * Math.sin(F.a) + (z - F.z) * Math.cos(F.a) > 1 - pad && Math.hypot(x - F.x, z - F.z) < F.r + 2;
// a gaze: does this hero face the lantern (her facing within `half` of the way to it)
export const facesIt = (fx, x, z, lx, lz, half = 1.15) => dAng(fx, angTo(x, z, lx, lz)) < half;
// the tidal wave: two lanes across the arena along a, leaving a gap `gap` wide at `u` across (centre 0)
export function waveLanes(cx, cz, R, a, u, gap) {
  const fx = Math.sin(a), fz = Math.cos(a), sx = Math.cos(a), sz = -Math.sin(a), out = [];
  const x0 = cx - fx * (R + 1), z0 = cz - fz * (R + 1), len = 2 * R + 2;
  const add = (lo, hi) => { if (hi - lo < .5) return; const c = (lo + hi) / 2; out.push({ s: 'l', x: x0 + sx * c, z: z0 + sz * c, a, len, w: hi - lo }); };
  add(-R - 1, u - gap / 2); add(u + gap / 2, R + 1);
  return out;
}
// the starfall arena: an inner island (never falls) and a ring of `n` plates; `off` turns the ring (radians)
export const PLATES = { n: 8, inner: 9 };
export function plateAt(A, x, z, off = 0) {
  const dx = x - A.x, dz = z - A.z, d = Math.hypot(dx, dz);
  if (d < PLATES.inner || d > A.r + 1) return -1;
  const a = ((Math.atan2(dx, dz) - off) % TAU + TAU) % TAU;
  return Math.floor(a / (TAU / PLATES.n)) % PLATES.n;
}
export const plateMid = (A, i, off = 0) => { const a = off + (i + .5) * TAU / PLATES.n, r = (PLATES.inner + A.r) / 2; return { x: A.x + Math.sin(a) * r, z: A.z + Math.cos(a) * r }; };
// a beam's lane at time s of its dur (it turns from a0 through sw)
export const beamAngle = (a0, sw, s, dur) => a0 + sw * Math.max(0, Math.min(1, s / dur));
