// SKILLS V2, package Z: what every wizard look shares. A look is a set of runStd hooks (runtime.js overrideSkill: look(ctx)),
// built over QUIET: every hook the generic look would add is silenced here, so nothing of the placeholder shows under hers.
// Two effect kits per cast: FX(c) (the cast's own pieces: the gathering in her hand, the bodies in flight; cut with the cast)
// and LG(c) (pieces that outlive the pose: the impact's bloom, a zone, a lasting aura; they end on their own clock).
import { fxFor, lingerFor, hand, chest, feet, ahead, over, rnd, TAU } from './fx.js';
import { PAL, hit, gather, body } from './elements.js';
import { centerOf } from '../../../skillstd.js';

export { hand, chest, feet, ahead, over, rnd, TAU, PAL, hit, gather, body };
export const FX = (c) => (c._wz ||= fxFor(c, c.rec));
export const LG = (c) => (c._wzL ||= lingerFor(c, c.rec));
export const QUIET = { windup() {}, impact() {}, contact() {}, telegraph() {}, dashStart() {}, dashStep() {}, dashEnd() {}, land() {}, buff() {}, zone() {}, fly() {}, end() {} };
export const ctrOf = (c) => centerOf(c, {});
export const tgtOf = (c) => (c.markTgt && !c.markTgt.dead ? c.markTgt : null);
export const heroAt = (c, k = .55) => () => (c.p && !c.p.dead ? chest(c.p, k) : null);
export const feetOf = (c) => () => (c.p && !c.p.dead ? feet(c.p) : null);
export const handOf = (c, side = 1, up = 1.25) => () => (c.p && !c.p.dead ? hand(c.p, side, up) : null);
export const lifeOf = (c) => Math.min(12, c.rec.duration || 1);
// a point that circles a moving centre (an owl rune about her chest, a torch about her shoulders)
export const orbit = (get, r, w, y = 0, a0 = 0, t0 = performance.now()) => () => {
  const P = get(); if (!P) return null; const a = a0 + (performance.now() - t0) / 1000 * w;
  return { x: P.x + Math.cos(a) * r, y: P.y + y, z: P.z + Math.sin(a) * r };
};
// the gathering in her hand from the first frame to the hit frame
export const windup = (el, o = {}) => (c) => gather(FX(c), el, o.left ? handOf(c, -1, o.up ?? 1.25) : handOf(c, 1, o.up ?? 1.25), Math.max(.2, c.rec.animation_spec.hit_frame_s));
// a rune circle telegraph where the spell will land, for as long as it waits (runStd telegraph(c, point, life))
export const sigilTele = (kind, color, o = {}) => (c, pt, life) => {
  const F = FX(c), r = o.r ?? (c.e.radius || 2.5);
  F.sigil(pt, { kind, color, r, life: Math.max(.25, life + .05), op: o.op ?? .6, spin: o.spin ?? .5, out: .15 });
  F.ring(pt, { color, r0: r, r1: r * .92, life: Math.max(.25, life), hold: true, op: .5 });
};
// a projectile with its element's body and hit (o.hit: extra on contact)
export const shot = (el, o = {}) => ({
  launch(c, from) { const e = body(FX(c), el, from, o); o.launch?.(c, e); return e; },
  contact(c, pos, foe) { const F = LG(c), at = foe ? chest(foe) : pos; hit(F, el, at, o.s ?? 1); o.hit?.(F, at, foe, c); },
});
// a repeating effect over a lasting piece's life: fn(i) every `gap` seconds, n times (the first now, or after a gap: wait)
export function every(F, n, gap, fn, life, wait = false) {
  let i = 0, acc = wait ? 0 : gap;
  return F.c.kit.raw.add(null, life ?? n * gap + .05, (e, k, dt) => { acc += dt; while (acc >= gap && i < n) { acc -= gap; try { fn(i++); } catch (err) { console.warn('wizard fx', err); return false; } } if (i >= n) return false; });
}
// fn once, t seconds from now (a piece that outlives the cast)
export const later = (F, t, fn) => F.c.kit.raw.add(null, t + .5, (e) => { if (e.t < t) return; try { fn(); } catch (err) { console.warn('wizard fx', err); } return false; });
// a ground-plane rotation that lays a decal's long side along the yaw f
export const along = (f) => f - Math.PI / 2;
// a point at distance d along yaw f from a point
export const step = (P, f, d, y = 0) => ({ x: P.x + Math.sin(f) * d, y: (P.y ?? 0) + y, z: P.z + Math.cos(f) * d });
