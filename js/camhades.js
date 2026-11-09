// Hades-style follow camera (Roy 09.11: "look at how the camera moves in Hades; I want it like that in ours"). See docs/camera_hades.md.
// The ANGLE never changes (yaw PI/4, pitch .98 stay main.js's); this only decides WHERE the look point is each frame:
//   * (Roy 09.11, the main feature) a lean toward the MOUSE CURSOR in every direction: bounded (MOUSE_X / MOUSE_Y m), dead zone in the middle, eased
//   * a critically damped spring follows her (short, soft lag; no overshoot at any frame rate: the step is the exact solution);
//   * a small, smoothed look-ahead along her velocity (bounded by LA_MAX, fades in/out with speed, never flips abruptly);
//   * a slight shift so she sits a little below the middle of the screen;
//   * a soft clamp at the edge of the mainland so the camera does not show the void past the world;
//   * a teleport (a jump of more than SNAP_DIST in one frame) is a snap, not a swoop.
// ALL THE TUNING IS IN `HC` BELOW: change numbers here only. cameraStyle 'classic' (prefs.js) bypasses this file entirely.
export const HC = {
  W_XZ: 5.5,        // follow spring stiffness (1/s) on the ground plane. Steady lag at speed v is 2 v / W_XZ (7 m/s: 2.5 m). Higher = tighter
  W_Y: 9,           // the same for height (stairs, jumps), tighter so she never leaves the frame
  LA_MAX: 2.2,      // m, the farthest the look-ahead leans along her motion
  LA_V0: 1.0,       // m/s, below this no look-ahead (standing, shuffling)
  LA_V1: 5.0,       // m/s, at and above this the full look-ahead
  LA_RATE: 2.5,     // 1/s, how fast the lean builds and drains (about .4 s)
  VEL_RATE: 9,      // 1/s, smoothing of her measured velocity (kills dash / knockback spikes and single-frame noise)
  DROP: .7,         // m, she rides this far below the screen's middle (look point moved up-screen along the ground)
  MOUSE_X: 3.4,    // m, the lean toward the cursor at the screen's left / right edge (the cursor's offset from the middle, -1..1, times this)
  MOUSE_Y: 2.6,    // m, the same at the top / bottom edge (the ground is foreshortened, so a little less than X for the same screen distance)
  MOUSE_DEAD: .14, // the cursor within this fraction of the half-screen from the middle leans nothing; the lean grows from 0 outside it (no step)
  MOUSE_RATE: 4,   // 1/s, how fast the lean follows the cursor and returns (about .25 s)
  DT_MAX: 1 / 20,   // s, the longest step taken (a stall is not a lurch)
  SNAP_DIST: 7,     // m moved in one frame that counts as a teleport (zone change, respawn, boarding): snap
  EDGE_HALF: 5018,  // m, half the mainland (terrain.js HALF), set by main.js
  EDGE_MARGIN: 8,   // m, how far inside the world edge the look point is let go: the view's far side shows sea, not void
  EDGE_SOFT: 14,    // m, the soft zone before that: the look point slows down into the limit instead of stopping dead
};
const T = (x) => Math.tanh(x);
export function softLimit(v, lim, soft) { // v kept inside +-lim, eased over the last `soft` metres (monotone, continuous, slope 1 inside)
  const a = Math.abs(v), s0 = lim - soft; if (a <= s0) return v;
  return Math.sign(v) * (s0 + soft * T((a - s0) / soft));
}
export function makeHadesCam() {
  return { nx: 0, nz: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0, mx: 0, mz: 0, lx: 0, lz: 0, has: false, // spring state, last raw point, smoothed velocity, look-ahead
    outX: 0, outY: 0, outZ: 0 };
}
// exact critically damped step toward target t (position x, velocity v) over dt; no overshoot for a constant target
const SP = [0, 0]; // (scratch: no allocation per frame)
function spring(x, v, t, w, dt) { const e = x - t, j = v + w * e, ex = Math.exp(-w * dt); SP[0] = t + (e + j * dt) * ex; SP[1] = (v - w * j * dt) * ex; return SP; }
// raw: (rx, ry, rz) the point to look at (her), yaw: camera yaw (for the screen-down shift), o: { ahead: bool (look-ahead allowed), edge: bool (clamp), snap: bool }
export function hadesStep(H, rx, ry, rz, yaw, dt, o = {}) {
  dt = Math.min(Math.max(dt, 0), HC.DT_MAX);
  if (!H.has || o.snap || Math.hypot(rx - H.px, rz - H.pz) > HC.SNAP_DIST) { hadesSnap(H, rx, ry, rz); }
  else if (dt > 0) {
    const ivx = (rx - H.px) / dt, ivz = (rz - H.pz) / dt, k = 1 - Math.exp(-HC.VEL_RATE * dt);
    H.mx += (ivx - H.mx) * k; H.mz += (ivz - H.mz) * k;
    const sp = Math.hypot(H.mx, H.mz); let want = 0; // look-ahead target: a smoothstep of speed
    if (o.ahead !== false && sp > HC.LA_V0) { const u = Math.min(1, (sp - HC.LA_V0) / (HC.LA_V1 - HC.LA_V0)); want = u * u * (3 - 2 * u) * HC.LA_MAX / sp; }
    const kl = 1 - Math.exp(-HC.LA_RATE * dt), tx = H.mx * want, tz = H.mz * want;
    H.lx += (tx - H.lx) * kl; H.lz += (tz - H.lz) * kl;
    // the cursor's lean: (o.cx, o.cy) the cursor from the screen's middle, -1..1 (right / down +), o.cs the strength (0 = off); eased in and out
    let wx = 0, wz = 0;
    if (o.cs > 0 && o.cx !== undefined) {
      const r = Math.hypot(o.cx, o.cy), u = r > HC.MOUSE_DEAD ? Math.min(1, (r - HC.MOUSE_DEAD) / (1 - HC.MOUSE_DEAD)) / r : 0, sx = o.cx * u * HC.MOUSE_X * o.cs, sy = o.cy * u * HC.MOUSE_Y * o.cs, c = Math.cos(yaw), s = Math.sin(yaw);
      wx = c * sx + s * sy; wz = -s * sx + c * sy; // screen right is (cos y, -sin y) on the ground, screen down (sin y, cos y)
    }
    const km = 1 - Math.exp(-HC.MOUSE_RATE * dt); H.nx += (wx - H.nx) * km; H.nz += (wz - H.nz) * km;
    const mx = (rx + H.px) / 2, my = (ry + H.py) / 2, mz = (rz + H.pz) / 2; // (the target at the middle of the step: no half-frame lead at low frame rates)
    H.px = rx; H.py = ry; H.pz = rz;
    let a;
    a = spring(H.x, H.vx, mx + H.lx + H.nx, HC.W_XZ, dt); H.x = a[0]; H.vx = a[1];
    a = spring(H.z, H.vz, mz + H.lz + H.nz, HC.W_XZ, dt); H.z = a[0]; H.vz = a[1];
    a = spring(H.y, H.vy, my, HC.W_Y, dt); H.y = a[0]; H.vy = a[1];
  }
  // output: the spring's point, her below-middle shift (screen up on the ground is (-sin yaw, -cos yaw)), then the edge clamp
  let ox = H.x - Math.sin(yaw) * HC.DROP, oz = H.z - Math.cos(yaw) * HC.DROP;
  if (o.edge !== false) { const lim = HC.EDGE_HALF - HC.EDGE_MARGIN; ox = softLimit(ox, lim, HC.EDGE_SOFT); oz = softLimit(oz, lim, HC.EDGE_SOFT); }
  H.outX = ox; H.outY = H.y; H.outZ = oz;
  return H;
}
export function hadesSnap(H, rx, ry, rz) { H.x = H.px = rx; H.y = H.py = ry; H.z = H.pz = rz; H.vx = H.vy = H.vz = 0; H.mx = H.mz = H.lx = H.lz = H.nx = H.nz = 0; H.has = true; }
