// The follow camera and the mountains (peek89, Roy 11.11: "On the map itself, there are various times when you stand right next
// to a mountain and then see the water through it. Need to do 1 of 2 options: 1. limit geography height, or 2. zoom out when
// standing close."). Option 2. The follow camera stands ~29 m out at a fixed angle (yaw PI/4, pitch .98: ~24 m up, ~16 m back);
// with a steep slope rising on the camera's side of her, that point was inside the hill, or the hill was nearer than the 4 m near
// plane, so the slope was cut away and the far sea plane under the world showed through it (the far land, farland.js, is not
// drawn where a chunk stands); a ridge between her and the camera hid her. Terrain is not a see-through occluder (seethru.js
// skips userData.terrain) and the chunks have no LOD, so neither of those is the cause.
// Now, each frame, the smallest "lift" s (0..1) is found that gives a clear view: the camera pulled up and out along one path
// (distance x (1 + K_OUT s), pitch + DPITCH s: it backs off and looks down more steeply, she stays in the middle of the frame), clear when
//   * the camera stands CAM_CLR m above the ground under it and round it (CAM_R),
//   * the near plane does not cut the ground: points NEAR..NEAR+NEAR_D m out along the view's middle and its four edges are above it,
//   * the line from the camera to her chest passes LINE_CLR m over the ground (she is not behind a ridge).
// s eases toward that quickly when it must rise (RISE) and back down slowly after a pause (HOLD, FALL), so the camera is lifted
// smoothly and returns to the player's own zoom and angle once she is clear of the slope. Where the view is clear (nearly
// everywhere) s is 0 and the camera is exactly as before: one candidate tested, nothing changed.
// Pure: ground(x, z) is passed in (main.js: g.world.ground); no three.js. In the realms (caves, interiors) main.js does not use it.
export const CT = {
  K_OUT: .55,      // the camera's distance at full lift, times the player's (1.55: "zoom out")
  DPITCH: .42,     // rad added to the pitch at full lift (.98 -> 1.40, ~80 degrees: looking down over the slope)
  STEPS: 20,       // lift candidates between 0 and 1 (the first clear one is taken)
  CAM_CLR: 2.5,    // m, the camera above the ground at its foot
  CAM_R: 3,        // m, ...and round it (four samples)
  NEAR: 4,         // m, the near plane (render.js: 4; main.js nearFit only brings it in for a person close by)
  NEAR_D: 4,       // m, how far past the near plane the view's rays are tested
  NEAR_CLR: .4,    // m, those points over the ground
  LINE_CLR: .8,    // m, the line camera -> her chest over the ground
  LINE_T0: .1,     // the first part of that line (her own feet and the ground she stands on) is not tested
  RISE: 9,         // 1/s, the lift catching up when the slope comes (about .1 s)
  HOLD: .6,        // s, the lift is kept this long after it was last needed (no pumping at the edge of a slope)
  FALL: 1.6,       // 1/s, the lift easing back to the player's view (about .6 s)
};
export function makeCamTerrain() { return { s: 0, want: 0, hold: 0, tested: 0 }; }
const D = [0, 0, 0], Q = [0, 0, 0];
// the camera's offset from the look point for lift s: [x, y, z] (fills out)
export function liftOffset(out, yaw, pitch, d, s) {
  const k = d * (1 + CT.K_OUT * s), p = Math.min(1.5, pitch + CT.DPITCH * s);
  out[0] = Math.sin(yaw) * Math.cos(p) * k; out[1] = Math.sin(p) * k; out[2] = Math.cos(yaw) * Math.cos(p) * k; return out;
}
// is the view clear with the camera at c (look point l, her chest h)? vfov / aspect: the camera's (degrees, w / h)
export function viewClear(ground, c, l, h, vfov, aspect) {
  const gc = ground(c[0], c[2]); if (c[1] - gc < CT.CAM_CLR) return false;
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; if (c[1] - ground(c[0] + Math.cos(a) * CT.CAM_R, c[2] + Math.sin(a) * CT.CAM_R) < CT.CAM_CLR) return false; }
  // the view's middle and edges, near the camera
  let fx = l[0] - c[0], fy = l[1] - c[1], fz = l[2] - c[2]; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; // right (horizontal)
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // up = right x forward
  const tv = Math.tan(vfov * Math.PI / 360), th = tv * aspect;
  for (let e = 0; e < 5; e++) {
    const a = e === 1 ? th : e === 2 ? -th : 0, b = e === 3 ? tv : e === 4 ? -tv : 0;
    D[0] = fx + rx * a + ux * b; D[1] = fy + uy * b; D[2] = fz + rz * a + uz * b; // (forward part 1: r along it is depth r, like the near plane)
    for (const r of [CT.NEAR, CT.NEAR + CT.NEAR_D / 2, CT.NEAR + CT.NEAR_D]) {
      Q[0] = c[0] + D[0] * r; Q[1] = c[1] + D[1] * r; Q[2] = c[2] + D[2] * r;
      if (Q[1] - ground(Q[0], Q[2]) < CT.NEAR_CLR) return false;
    }
  }
  // her chest seen from the camera
  const dx = c[0] - h[0], dy = c[1] - h[1], dz = c[2] - h[2], len = Math.hypot(dx, dz), n = Math.max(6, Math.ceil(len / 2.5));
  for (let i = 0; i <= n; i++) { const t = CT.LINE_T0 + (1 - CT.LINE_T0) * i / n, x = h[0] + dx * t, z = h[2] + dz * t; if (h[1] + dy * t - ground(x, z) < CT.LINE_CLR) return false; }
  return true;
}
// the smallest clear lift (1 when none is clear)
const C = [0, 0, 0], O = [0, 0, 0];
export function liftNeeded(ground, l, h, yaw, pitch, d, vfov, aspect, S) {
  for (let i = 0; i <= CT.STEPS; i++) {
    const s = i / CT.STEPS; liftOffset(O, yaw, pitch, d, s); C[0] = l[0] + O[0]; C[1] = l[1] + O[1]; C[2] = l[2] + O[2];
    if (S) S.tested = i + 1;
    if (viewClear(ground, C, l, h, vfov, aspect)) return s;
  }
  return 1;
}
// one frame: the lift eased toward what is needed now; snap: at once (a teleport, a new game)
export function camTerrainStep(S, want, dt, snap) {
  S.want = want;
  if (snap || !(dt >= 0)) { S.s = want; S.hold = want > 0 ? CT.HOLD : 0; return S.s; }
  if (want >= S.s - 1e-4) { S.hold = CT.HOLD; S.s += (want - S.s) * (1 - Math.exp(-CT.RISE * dt)); }
  else if (S.hold > 0) S.hold -= dt;
  else { S.s = want + (S.s - want) * Math.exp(-CT.FALL * dt); if (S.s < 1e-3 && want === 0) S.s = 0; }
  return S.s;
}
