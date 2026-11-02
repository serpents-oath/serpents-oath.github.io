// THE WINGS' OWN FLIGHT (Roy 2.11: "they really need to move by themselves, as if she is really flying"): on top of the stroke
// the rig gives a wing pivot (models.js wingBeat in the world, selectposes.js selectWings on the select), the wing itself
// lives: its tip trails the stroke (the shape bends back in its own plane, lagging a quarter beat), it twists a little as a
// bird's does, and every feather or blade tagged userData.flex = { r0, d, lag } opens on the downstroke and closes on the
// upstroke, a ripple running out along it. Blades tagged with a flap pivot (userData.flex.flap) also beat out of their plane,
// each a little after the one before. phase: the stroke's phase (radians: the wing is highest at sin = 1); amp: 0 still, 1 full.
// Any wing pivot (userData.wing) whose shape group is its first grandchild (wingRig, the dragon's).
const _flex = new WeakMap(); // (kept off userData: a model's userData is copied as JSON when it is cloned)
const flexOf = (p) => {
  let F = _flex.get(p); if (F !== undefined) return F;
  const f = p.children[0]?.children[0] || null, list = [];
  if (f) f.traverse((o) => { if (o.userData.flex) list.push([o, o.userData.flex, o.children.find((c) => c.userData.flexFlap) || null]); });
  F = f ? { f, list, y0: f.rotation.y, z0: f.rotation.z } : null; _flex.set(p, F); return F;
};
// (prefers-reduced-motion: the wing's own life is kept subtle, a third of it; the select draws its heroes still then)
const REDUCED = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
export function wingFlex(p, phase, amp, spread = 0) { // spread 0..1: the fan held wide open (the select's revelation)
  const F = flexOf(p); if (!F) return;
  if (REDUCED) amp *= .33;
  const c = Math.cos(phase), s = Math.sin(phase);
  F.f.rotation.y = F.y0 + amp * .13 * c; F.f.rotation.z = F.z0 + amp * .07 * s;
  for (const [o, X, fl] of F.list) {
    o.rotation.y = X.r0 + X.d * (amp * .2 * -Math.cos(phase - X.lag) + spread * .45);
    if (fl) fl.rotation.z = (X.fk || 0) * amp * Math.sin(phase - X.lag - .5);
  }
}
