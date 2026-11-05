// SKILLS V2, package A (the archer): the look's building blocks every archer skill is composed from (skills.js). All of them
// draw through fx.js (soft motes in two shared draws, soft rings, real arrows) inside the cast's particle budget, and take
// their colours from the skill (its palette in the catalog, its tier's accent):
//   tip / chest / ahead    where things are: the nocked arrow's head (bow.js lays it there each frame), a foe's chest
//   gather                 the anticipation: light gathering into the arrowhead while she draws (a charge: a ring of wind
//                          tightening round it too)
//   muzzle                 the release: a soft flash at the bow, the string's snap, a feather or two shed
//   hitFx                  the impact: a precise point of light, sparks thrown along the arrow's line, feather flakes, a thin
//                          ring standing across the line of the shot (a crit adds a tiny camera nudge)
//   shoot                  the runner's projectile hooks (launch / fly / contact): her arrow leaves the string where it lies,
//                          follows the true flight (a curve offset that is zero at both ends, so the hit stays where the
//                          runner puts it), trails light and feathers, sticks where it lands and sinks away
//   arrowTo / skyArrow     a visual arrow for the skills whose effect is not a projectile (a mark, a net, a rain, a trap):
//                          from the bow to the spot, arriving on the hit frame
//   telegraph, sigil, onFoe, figure (a hound, a stag, a steed drawn in lines of light), bolt, beam, haze, rainWave, wings
import * as THREE from '../../../three.module.min.js';
import { makeArrow, rgb, ease, TRAIL, shade as shadeHex } from './fx.js';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const alive = (e) => !!e && !e.dead && !e.hidden;
export const chest = (f) => ({ x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * .55 + (f.hop || 0), z: f.pos.z });
export const head = (f) => ({ x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * 1.05 + .35 + (f.hop || 0), z: f.pos.z });
export const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + (b.y || 0) * k, z: a.z + b.z * k });
export const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
export const dist = (a, b) => Math.hypot(a.x - b.x, (a.y || 0) - (b.y || 0), a.z - b.z);

export function toolkit(W, g) {
  const X = { W, g };
  const ground = (x, z, y0 = 0) => { const y = g.world?.ground?.(x, z); return Number.isFinite(y) ? y : y0; };
  X.ground = ground;
  X.B = (c) => c._arc?.B || null;
  // ---------------------------------------------------------------- where
  X.fwd = (c) => ({ x: Math.sin(c.p.facing), y: 0, z: Math.cos(c.p.facing) });
  X.handPt = (c) => { const p = c.p, f = p.facing; return { x: p.pos.x + Math.sin(f) * .5 - Math.cos(f) * .08, y: p.pos.y + 1.42 + (p.lift || 0) + (p.fxLift || 0), z: p.pos.z + Math.cos(f) * .5 + Math.sin(f) * .08 }; };
  X.tip = (c) => { const r = c.p.rig; return r?._arcTipW && r._arcTipF >= (r._fn || 0) - 2 ? { x: r._arcTipW.x, y: r._arcTipW.y, z: r._arcTipW.z } : X.handPt(c); };
  X.ahead = (c, d, y = 0) => { const f = c.p.facing; return { x: c.p.pos.x + Math.sin(f) * d, y: ground(c.p.pos.x + Math.sin(f) * d, c.p.pos.z + Math.cos(f) * d, c.p.pos.y) + y, z: c.p.pos.z + Math.cos(f) * d }; };
  X.target = (c, R) => { const t = alive(c.markTgt) ? c.markTgt : alive(c.tgt) ? c.tgt : null; return t && dist(t.pos, c.p.pos) <= (R || c.e.range || 18) + 2 ? t : null; };
  X.aimPt = (c, R) => { const t = X.target(c, R); if (t) return chest(t); const q = c.point || c.aimPoint(R || c.e.range || 12); return { x: q.x, y: ground(q.x, q.z, c.p.pos.y) + .9, z: q.z }; };
  // ---------------------------------------------------------------- the anticipation: light gathering into the arrowhead
  // o = { colors, rate (motes/s), until (cast s), r (start radius), wind (a charge's tightening ring), sparkle }
  X.gather = (c, o = {}) => {
    const B = X.B(c), cols = o.colors || ['#fff2c8'], until = o.until ?? c._arc.plan.first; let acc = 0, n = 0;
    const plan = c._arc.plan, big = (o.orb ?? .42) * (plan.charge ? 1.5 : 1), t0 = c.t;
    // the arrowhead's light: one soft orb riding the nocked point, growing with the draw (a charge: bigger, pulsing once full)
    const orb = W.mote(B, X.tip(c), { color: cols[0], size: .08, size1: .08, life: Math.max(.12, until - c.t + .04), hold: .05, hot: .9, alpha: 1, fn: (p) => {
      const Q = X.tip(c), k = Math.min(1, (c.t - t0) / Math.max(.05, until - t0)); p.x = Q.x; p.y = Q.y; p.z = Q.z; p.s0 = p.s1 = big * (.25 + .75 * ease(k)) * (plan.charge && k > .7 ? 1 + .12 * Math.sin(c.t * 30) : 1); } });
    const halo = plan.charge || o.wind ? W.mote(B, X.tip(c), { color: o.wind || cols[cols.length - 1], size: .1, size1: .1, life: Math.max(.12, until - c.t + .04), hold: .05, hot: .1, alpha: .55, fn: (p) => { const Q = X.tip(c), k = Math.min(1, (c.t - t0) / Math.max(.05, until - t0)); p.x = Q.x; p.y = Q.y; p.z = Q.z; p.s0 = p.s1 = big * 2.6 * ease(k); } }) : null;
    void orb; void halo;
    return W.ent(Math.max(.1, until - c.t), (e, k, dt) => {
      const T = X.tip(c); acc += dt * (o.rate ?? 26) * .45 * (B && B.live > B.max * .45 ? 0 : 1); // (the draw's light takes at most half the budget: the arrow and its hit come first)
      while (acc >= 1) {
        acc -= 1; n++; const a = Math.random() * TAU, el = (Math.random() - .5) * 2, r = (o.r ?? .75) * (.6 + Math.random() * .5);
        const P0 = { x: T.x + Math.cos(el) * Math.sin(a) * r, y: T.y + Math.sin(el) * r * .7, z: T.z + Math.cos(el) * Math.cos(a) * r }, life = .3 + Math.random() * .1;
        W.mote(B, P0, { color: cols[n % cols.length], size: o.size ?? .07, size1: .03, life, hot: .7, alpha: .95, fn: (p, dt2, kk) => { const Q = X.tip(c), u = ease(kk); p.x = P0.x + (Q.x - P0.x) * u; p.y = P0.y + (Q.y - P0.y) * u; p.z = P0.z + (Q.z - P0.z) * u; p.sx = (Q.x - P0.x) * .12; p.sy = (Q.y - P0.y) * .12; p.sz = (Q.z - P0.z) * .12; } });
      }
      if (o.wind && Math.random() < dt * 30 && !(B && B.live > B.max * .6)) { // a ring of wind round the point, tightening as the draw holds
        const a0 = Math.random() * TAU, R = .8 * (1 - k * .7) + .15, sp = 9 + k * 8;
        W.mote(B, X.tip(c), { color: o.wind, size: .045, size1: .02, life: .3, hot: .3, alpha: .8, fn: (p, dt2, kk) => { const Q = X.tip(c), a = a0 + kk * sp * .3, f = c.p.facing, rr = R * (1 - kk * .3); p.x = Q.x + Math.cos(a) * rr * Math.cos(f); p.y = Q.y + Math.sin(a) * rr; p.z = Q.z - Math.cos(a) * rr * Math.sin(f); p.sx = -Math.sin(a) * .16 * Math.cos(f); p.sy = Math.cos(a) * .16; p.sz = Math.sin(a) * .16 * Math.sin(f); } });
      }
    }, null, null, c);
  };
  // ---------------------------------------------------------------- the release
  X.muzzle = (c, col = '#fff2c8', o = {}) => {
    const B = X.B(c), T = X.tip(c), F = X.fwd(c);
    W.glow(B, T, col, o.size ?? .75, .16, .95); W.glow(B, T, '#ffffff', .3, .07, 1);
    W.mote(B, add(T, F, -.35), { color: '#ffffff', size: .04, sv: [F.x * -.3, .02, F.z * -.3], life: .1, hot: .8, alpha: .9, drag: 0 }); // (the string's snap)
    if (o.feathers !== 0) W.feathers(B, add(T, F, -.5), o.feathers ?? 1, { speed: .8, life: .8, colors: o.flake });
    W.ring(T, { color: col, r0: .1, r1: o.ring || .6, life: .24, thick: .3, up: [F.x, 0, F.z], y: T.y, abs: true, alpha: .85, cast: c }); // (the release: a ring of air thrown off the bow)
  };
  // ---------------------------------------------------------------- the impact
  X.hitFx = (c, pos, dir, pal, o = {}) => {
    const B = X.B(c), d = dir || X.fwd(c), cols = pal || ['#fff2c8', '#ffffff'], s = o.scale ?? 1;
    W.glow(B, pos, cols[0], 1.15 * s, .26, 1); W.glow(B, pos, '#ffffff', .45 * s, .1, 1); // (a coloured flash, a hot white point inside it)
    W.burst(B, pos, o.sparks ?? 6, { colors: cols, dir: [-d.x * .4 + (Math.random() - .5) * .2, .3, -d.z * .4], spread: 1, speed: 5 * s, life: .42, size: .06 * s, stretch: .09, hot: .7, drag: 4 });
    if (o.feathers !== 0) W.feathers(B, pos, o.feathers ?? 2, { speed: 1.6, life: 1, colors: o.flake });
    if (o.ring !== false) W.ring(pos, { color: cols[0], r0: .15, r1: (o.ring || .55) * 1.8 * s, life: .36, thick: .22, up: [d.x, d.y || 0, d.z], y: pos.y, abs: true, alpha: .9, cast: c });
    const gy = ground(pos.x, pos.z, pos.y - 1); if (pos.y - gy < 2.2) W.ring({ x: pos.x, z: pos.z }, { color: cols[0], r0: .2, r1: 1.1 * s, life: .5, thick: .3, alpha: .55, cast: c }); // (and its light on the ground)
    if (o.crit) { g.shake?.(.08); W.ring(pos, { color: '#ffffff', r0: .2, r1: 2.2 * s, life: .3, thick: .08, up: [d.x, 0, d.z], y: pos.y, abs: true, alpha: .9, cast: c }); }
  };
  // ---------------------------------------------------------------- a visual arrow along a path: from -> to in T s
  // o = { look, scale, arc (m of rise), side (m of sideways bow), delay, trail: {color, feathers}, stay, sink, onLand }
  X.arrowTo = (c, from, to, T, o = {}) => {
    const B = X.B(c), A = o.arc || 0, S = o.side || 0, dx = to.x - from.x, dz = to.z - from.z, L = Math.hypot(dx, dz) || 1, px = dz / L, pz = -dx / L;
    const path = (k) => { const b = Math.sin(k * Math.PI); return { x: from.x + dx * k + px * S * b, y: from.y + (to.y - from.y) * k + A * b, z: from.z + dz * k + pz * S * b }; };
    return W.flight(B, path, Math.max(.05, T), { look: o.look, scale: (o.scale ?? 1) * 1.3, delay: o.delay, stay: o.stay, sink: o.sink, onLand: o.onLand, trail: { feathers: 10, color: TRAIL[o.look] || TRAIL.plain, ...(o.trail || {}) }, cast: c });
  };
  // ---------------------------------------------------------------- the runner's projectiles: her arrows in flight
  // o = { look, scale, trail, curve: (i) -> { side, up } (m of bow at mid-flight), hit(c, pos, dir, foe, i), miss(c, pos), visible: (i) -> bool }
  X.shoot = (o = {}) => ({
    launch(c, from, dir, i) {
      const st = c._arc.fly[i] = { from: { ...from }, dir: { ...dir }, tip: X.tip(c), i, done: false, at: null, t0: c.t };
      const tgt = X.target(c); st.d0 = tgt ? Math.max(1, Math.hypot(tgt.pos.x - from.x, tgt.pos.z - from.z)) : (c.e.range || 14);
      const vis = o.visible ? o.visible(i) : true;
      const m = makeArrow((typeof o.look === 'function' ? o.look(i) : o.look) || 'plain', (o.scale ?? 1) * 1.3); m.visible = false; W.scene?.add(m); st.m = m;
      let stuck = 0;
      const ent = W.ent(6, (e, k, dt) => {
        if (st.done) { stuck += dt; if (!st.at || stuck > .4) return false; if (stuck < .18) m.translateZ(.6 * dt); m.scale.setScalar((o.scale ?? 1) * (1 - Math.max(0, stuck - .2) / .2 * .7)); }
      }, () => { m.removeFromParent(); }, m, c);
      if (vis && o.trail !== false) { const lk = (typeof o.look === 'function' ? o.look(i) : o.look) || 'plain'; W.trail(X.B(c), () => (st.done || !m.visible ? null : m.position), 4, { feathers: 12, color: TRAIL[lk] || TRAIL.plain, ...(typeof o.trail === 'function' ? o.trail(i) : o.trail || {}), cast: c }); }
      st.vis = vis; st.ent = ent;
      o.onLaunch?.(c, st, i);
      return { obj: m, kill() { st.done = true; }, get dead() { return ent.dead; } };
    },
    fly(c, pos, dir, i) {
      const st = c._arc.fly[i]; if (!st || st.done) return;
      const m = st.m, went = Math.hypot(pos.x - st.from.x, pos.z - st.from.z), u = clamp(went / st.d0, 0, 1);
      const cv = o.curve ? o.curve(i, c) : null, side = cv?.side || 0, up = cv?.up || 0, b = Math.sin(u * Math.PI);
      const px = dir.z, pz = -dir.x, bl = clamp(went / 1.2, 0, 1), sb = ease(bl);
      const at = (bb) => ({ x: pos.x + px * side * bb, y: pos.y + up * bb, z: pos.z + pz * side * bb });
      const P = at(b), P2 = at(Math.sin(clamp(u + .03, 0, 1) * Math.PI));
      const Q = { x: st.tip.x + (P.x - st.tip.x) * sb, y: st.tip.y + (P.y - st.tip.y) * sb, z: st.tip.z + (P.z - st.tip.z) * sb };
      m.visible = st.vis; m.position.set(Q.x, Q.y, Q.z);
      m.updateWorldMatrix(true, false); m.lookAt(P2.x + dir.x * .4, P2.y, P2.z + dir.z * .4);
      o.fly?.(c, Q, dir, i, u, st);
    },
    contact(c, pos, foe, wall, i) {
      const st = c._arc.fly[i]; if (st) { st.done = true; st.at = st.m.visible ? pos : null; if (!st.m.visible) st.ent?.kill(); }
      const d = st?.dir || X.fwd(c);
      if (foe) { o.hit?.(c, chest(foe), d, foe, i, st); c._arc.sfx('hit', { n: i }); }
      else { o.miss ? o.miss(c, pos, d, i) : W.burst(X.B(c), { x: pos.x, y: ground(pos.x, pos.z, pos.y) + .1, z: pos.z }, 4, { colors: ['#d8c8a8', '#f4f0e6'], speed: 1.4, up: .6, life: .4, size: .06, add: false, grav: 3 }); }
    },
  });
  // ---------------------------------------------------------------- ground and air marks
  X.telegraph = (c, pt, life, col = '#ffffff', r = 3) => {
    W.ring(pt, { color: col, r0: r, r1: r, life: life + .15, thick: .07, soft: .03, alpha: .85, grow: () => 1, fadeOut: .1, cast: c, pulse: 9 });
    W.ring(pt, { color: col, r0: r * .96, r1: r * .96, life: life + .15, thick: .08, dash: Math.round(r * 5), duty: .45, spin: .8, alpha: .7, grow: () => 1, fadeOut: .1, cast: c });
    W.ring(pt, { color: col, r0: .05, r1: r, life: life + .05, thick: 1, fill: 1, alpha: .32, grow: (k) => ease(k), fadeOut: .08, cast: c });
  };
  // a ground decal for an area: a soft fill, a bright rim, a turning dashed inner ring, for life s (pass 2: AoE reads at a glance)
  X.decal = (c, ctr, r, col, life, o = {}) => {
    W.ring(ctr, { color: shadeHex(col, .28), r0: r * .5, r1: r * 1.03, life, thick: .14, normal: true, alpha: .7, grow: 'hold', fadeOut: Math.min(.4, .5 / life), cast: c, order: 5 }); // (pass 2b: a dark edge under the rim, so the area reads on bright sand)
    W.ring(ctr, { color: col, r0: r * .3, r1: r, life, thick: 1, fill: 1, alpha: o.fill ?? .38, grow: 'hold', fadeOut: Math.min(.4, .5 / life), cast: c, order: 5 });
    W.ring(ctr, { color: col, r0: r * .5, r1: r, life, thick: .07, alpha: .95, grow: 'hold', fadeOut: Math.min(.4, .5 / life), cast: c, order: 6 });
    W.ring(ctr, { color: o.col2 || col, r0: r * .78, r1: r * .78, life, thick: .06, dash: Math.max(6, Math.round(r * 4)), duty: .5, spin: o.spin ?? .7, alpha: .8, grow: 'hold', fadeOut: Math.min(.4, .5 / life), cast: c, order: 6 });
  };
  // a slowly turning dashed ring over a foe (a mark, a weak point, a brand) for life s; o = { r, color, dash, y ('head' | 'chest' | m), up, glints }
  X.sigil = (c, foe, life, o = {}) => {
    const B = X.B(c), at = () => (alive(foe) ? (o.y === 'chest' ? chest(foe) : o.y === 'feet' ? { x: foe.pos.x, y: foe.pos.y + .08, z: foe.pos.z } : head(foe)) : null);
    W.ring(at() || foe.pos, { color: o.color || '#ffe08a', r0: (o.r ?? .42) * 1.6, r1: o.r ?? .42, life, thick: o.thick ?? .2, dash: o.dash ?? 6, duty: o.duty ?? .6, spin: o.spin ?? 1.2, up: o.up || [0, 1, 0], at, abs: true, y: 0, alpha: o.alpha ?? .85, grow: (k) => ease(Math.min(1, k * life / .25)), fadeOut: Math.min(.4, .5 / life), cast: c, order: 30, upd: o.through ? (m) => { m.material.depthTest = false; } : null });
    if (o.glints) for (let i = 0; i < o.glints; i++) W.mote(B, at() || foe.pos, { color: o.glintColor || o.color || '#fff2c8', size: .05, size1: .05, life, hot: .8, alpha: .9, hold: .2, fn: (p, dt, k) => { const P = at(); if (!P) return false; const a = i / o.glints * TAU + p.t * (o.spin ?? 1.2) * -1.4; p.x = P.x + Math.sin(a) * (o.r ?? .42) * 1.15; p.y = P.y + Math.sin(p.t * 5 + i) * .03; p.z = P.z + Math.cos(a) * (o.r ?? .42) * 1.15; } });
  };
  // something that lives on a foe for a while: fn(P chest, t, dt, k) each frame while it lives (return false to end)
  X.onFoe = (c, foe, life, fn) => W.ent(life, (e, k, dt) => (alive(foe) ? fn(chest(foe), e.t, dt, k, e) : false), null, null, c);
  // ---------------------------------------------------------------- figures drawn in lines of light (a hound, a stag, a steed)
  // segs: [[x0, y0, x1, y1, leg?, w?]] in the figure's side view (x forward, y up, metres; w a body part's thickness, so the
  // torso and head read as mass, not wire); moved by place(t) -> { x, y, z, yaw, gait }, asked once a frame for the whole figure
  X.figure = (c, segs, life, place, o = {}) => {
    const B = X.B(c), out = []; let lastT = -1, lastP = null;
    const at = (t, k) => { if (t !== lastT) { lastT = t; lastP = place(t, k); } return lastP; };
    const dark = shadeHex(o.color || '#e8f0ff', .25), fs = (o.scale ?? 1) * 1.45;
    for (const [x0, y0, x1, y1, leg, w] of segs) for (const under of (o.outline === false ? [0] : [1, 0])) {
      const sz = w ? w * fs : (o.size ?? .07) * 2.2;
      const p = W.mote(B, { x: 0, y: -99, z: 0 }, { ...(under ? { add: false, color: dark, size: sz * 1.25, size1: sz * 1.25, alpha: .8, hot: 0 } : {}), color: under ? dark : o.color || '#e8f0ff', size: under ? sz * 1.25 : sz, size1: under ? sz * 1.25 : sz, life, hot: under ? 0 : .6, alpha: under ? .8 : Math.min(1, (o.alpha ?? .85) * 1.25), hold: .18, fadeIn: .12, fn: (q, dt, k) => {
        const P = at(q.t, k); if (!P) return false;
        let a0 = x0, b0 = y0, a1 = x1, b1 = y1;
        if (leg) { const sw = Math.sin(P.gait * TAU + (leg === 1 ? 0 : Math.PI) + (a0 > 0 ? 0 : .9)) * .32; a1 = a0 + (a1 - a0) * Math.cos(sw) - (b1 - b0) * Math.sin(sw); b1 = b0 + (b1 - b0) * Math.cos(sw) + (x1 - x0) * Math.sin(sw); }
        const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), s = (o.scale ?? 1) * 1.45; // (pass 2: a figure big enough to read at the game's camera)
        const w0 = { x: P.x + sy * a0 * s, y: P.y + b0 * s, z: P.z + cy * a0 * s }, w1 = { x: P.x + sy * a1 * s, y: P.y + b1 * s, z: P.z + cy * a1 * s };
        q.x = (w0.x + w1.x) / 2; q.y = (w0.y + w1.y) / 2; q.z = (w0.z + w1.z) / 2; q.sx = (w1.x - w0.x) / 2; q.sy = (w1.y - w0.y) / 2; q.sz = (w1.z - w0.z) / 2;
      } });
      if (p) out.push(p); else return out;
    }
    return out;
  };
  // ---------------------------------------------------------------- lightning between two points (jagged, flickering)
  X.bolt = (c, a, b, o = {}) => {
    const B = X.B(c), n = o.n ?? 7, pts = [a];
    for (let i = 1; i < n; i++) { const k = i / n, j = (o.jag ?? .45) * Math.sin(k * Math.PI); pts.push({ x: a.x + (b.x - a.x) * k + (Math.random() - .5) * j * 2, y: a.y + (b.y - a.y) * k + (Math.random() - .5) * j, z: a.z + (b.z - a.z) * k + (Math.random() - .5) * j * 2 }); }
    pts.push(b);
    for (let i = 0; i < pts.length - 1; i++) { const P = pts[i], Q = pts[i + 1]; W.mote(B, mix(P, Q, .5), { color: o.color || '#dff0ff', size: o.size ?? .05, size1: o.size ?? .05, life: o.life ?? .2, hot: .9, alpha: 1, sv: [(Q.x - P.x) / 2, (Q.y - P.y) / 2, (Q.z - P.z) / 2], fadeIn: .01, drag: 0 }); }
    W.glow(B, b, o.color || '#dff0ff', o.flash ?? .6, .15, 1);
  };
  // ---------------------------------------------------------------- a beam held from getA to getB: thick soft core + motes running along it
  X.beam = (c, getA, getB, life, o = {}) => {
    const B = X.B(c), n = o.n ?? 10; let acc = 0;
    const segs = [];
    for (let i = 0; i < n; i++) segs.push(W.mote(B, { x: 0, y: -99, z: 0 }, { color: o.color || '#fff0b0', size: (o.width ?? .12) * 1.6, size1: (o.width ?? .12) * 1.6, life, hot: .8, alpha: o.alpha ?? .8, hold: .12, fadeIn: .06, fn: (q, dt, k) => {
      const A = getA(), Bp = getB(); if (!A || !Bp) return false; const w = (o.grow ? o.grow(k) : 1);
      const u0 = i / n, u1 = (i + 1) / n; q.x = A.x + (Bp.x - A.x) * (u0 + u1) / 2; q.y = A.y + (Bp.y - A.y) * (u0 + u1) / 2; q.z = A.z + (Bp.z - A.z) * (u0 + u1) / 2;
      q.sx = (Bp.x - A.x) / n / 2; q.sy = (Bp.y - A.y) / n / 2; q.sz = (Bp.z - A.z) / n / 2; q.s0 = q.s1 = (o.width ?? .12) * 1.6 * 1.6 * w;
    } }));
    W.ent(life, (e, k, dt) => {
      const A = getA(), Bp = getB(); if (!A || !Bp) return false; acc += dt * (o.rate ?? 30);
      while (acc >= 1) { acc -= 1; const u = Math.random(); W.mote(B, mix(A, Bp, u), { color: (o.motes || ['#ffffff'])[Math.random() * (o.motes?.length || 1) | 0], size: .05, size1: .01, life: .35, v: [(Math.random() - .5) * .8, .4 + Math.random() * .6, (Math.random() - .5) * .8], hot: .6, drag: 2 }); }
    }, null, null, c);
    return segs;
  };
  // ---------------------------------------------------------------- a lingering haze over a disc (plague, sand, mist)
  X.haze = (c, ctr, r, life, o = {}) => {
    const B = X.B(c); let acc = 0;
    return W.ent(life, (e, k, dt) => {
      acc += dt * (o.rate ?? 7) * (k > .85 ? 0 : 1);
      while (acc >= 1) { acc -= 1; const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * r, x = ctr.x + Math.sin(a) * rr, z = ctr.z + Math.cos(a) * rr;
        W.mote(B, { x, y: ground(x, z, ctr.y) + .25 + Math.random() * .5, z }, { add: o.add ?? false, color: (o.colors || ['#c8d870'])[Math.random() * (o.colors?.length || 1) | 0], size: (o.size ?? .9) * (.6 + Math.random() * .6), size1: (o.size ?? .9) * 1.3, life: o.mlife ?? 1.6, v: [(Math.random() - .5) * .3, .12, (Math.random() - .5) * .3], alpha: o.alpha ?? .22, hot: 0, drag: .5, fadeIn: .3 }); }
    }, null, null, c);
  };
  // ---------------------------------------------------------------- arrows falling from the sky onto a disc (a wave)
  X.rainWave = (c, ctr, r, n, o = {}) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * r, x = ctr.x + Math.sin(a) * rr, z = ctr.z + Math.cos(a) * rr, gy = ground(x, z, ctr.y);
      const lean = o.lean || { x: -Math.sin(c.p.facing) * .9, z: -Math.cos(c.p.facing) * .9 }, h = o.h ?? 7, d = (o.delay || 0) + i * (o.every ?? .03);
      if (o.shadow !== false) W.mote(X.B(c), { x, y: gy + .05, z }, { add: false, color: '#1a1a24', size: .22, size1: .1, life: d + (o.fall ?? .2) + .05, alpha: .28, hot: 0, drag: 0, fadeIn: .5 });
      X.arrowTo(c, { x: x + lean.x * h * .18, y: gy + h, z: z + lean.z * h * .18 }, { x, y: gy + .3, z }, o.fall ?? .2, { look: o.look, delay: d, stay: o.stay ?? .55, sink: .25, trail: { color: o.trail || '#e8f0ff', feathers: 0, size: .035 }, onLand: o.onLand ? (P) => o.onLand(P, i) : (P) => W.burst(X.B(c), { x: P.x, y: gy + .1, z: P.z }, 2, { colors: ['#d8c8a8'], speed: 1, up: .8, life: .35, size: .05, add: false, grav: 4 }) });
    }
  };
  // ---------------------------------------------------------------- wings of feathers / wind on her back for life s
  X.wings = (c, life, o = {}) => {
    const B = X.B(c), n = o.n ?? 7, out = [];
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) for (const under of (o.outline ? [1, 0] : [0])) { // (o.outline: each feather over a dark one, so white wings read on bright ground)
      const u = (i + .5) / n, fz = (o.size ?? .09) * (1.2 - u * .5) * (under ? 1.35 : 1);
      out.push(W.mote(B, c.p.pos, { add: under ? false : o.add ?? false, color: under ? '#3a2a18' : (o.colors || ['#ffffff', '#e8eef8'])[i % 2], size: fz, size1: fz, life, hot: o.add && !under ? .4 : 0, alpha: under ? .55 : o.alpha ?? .85, hold: .2, fadeIn: .15, fn: (p, dt, k) => {
        const P = c.p.pos, f = c.p.facing, flap = Math.sin(p.t * (o.beat ?? 7)) * (o.flap ?? .28) * u, span = (o.span ?? 1.1) * Math.min(1, p.t / .25);
        const out_ = u * span, up = .2 + u * (.45 + (o.lift ?? 0)) + flap, back = -.22 - u * (o.sweep ?? .1);
        const rx = Math.cos(f) * side, rz = -Math.sin(f) * side; // her right * side
        p.x = P.x + rx * out_ + Math.sin(f) * back; p.y = P.y + (o.y ?? 1.35) + (c.p.lift || 0) + (c.p.fxLift || 0) + up; p.z = P.z + rz * out_ + Math.cos(f) * back;
        p.sx = rx * .08 + Math.sin(f) * -.1 * u; p.sy = -.12 - u * .12; p.sz = rz * .08 + Math.cos(f) * -.1 * u;
      } }));
    }
    return out;
  };
  X.col = (hex) => rgb(hex);
  return X;
}
