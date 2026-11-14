// Movement V2 (Roy's movement/physics overhaul brief, docs/movement/): the feel layer of her walk. Nothing here changes a speed, a
// skill, a dash, a hitbox or a cooldown: the top speeds are the game's own (entities.js BASE_SPEED, speedK, sprint x1.65, ...);
// V2 only changes HOW she gets to them and how she turns:
//   - her ground velocity follows the stick through a short exponential approach (accel / brake / reversal), integrated
//     analytically, so the distance walked is the same at 30 / 60 / 120 / 144 fps
//   - her heading catches up with a turn-rate cap (wrap-safe), not the old fixed 250 ms lag
//   - cosmetic only: a lean into the push (anim.lean, models.js), never read by collision, hits or the network
// Flag: `?mv2=0` / `?mv2=1` for one page, else the pref `movementV2` (prefs.js). Off, entities.js runs its old lines exactly.
// Dashes, rolls, knockbacks, teleports, skills that carry her, swimming and the speed-cheat are NOT touched (docs/movement/AUDIT.md).
import { pref } from './prefs.js';

const q = (() => { try { return new URLSearchParams(location.search).get('mv2'); } catch { return null; } })();
const qOn = q === '1' ? true : q === '0' ? false : null;

// Tunables. Times are in milliseconds so the Movement Lab and TUNING_GUIDE.md can speak in the brief's own terms:
//   accel90   from rest to 90% of the target speed          (brief: run 80-160, sprint 100-200, walk 100-200)
//   brake10   from the speed she has to 10% when the stick is let go   (brief: 80-170)
//   reverse90 stick pushed the opposite way: to 90% of the new speed    (brief: 120-240)
//   turn90    stick pushed sideways to her motion: to 90% of the new velocity
//   face90    her heading to 90% of a turn (brief: 90-180); maxTurn: the fastest she may swing (rad/s)
//   lean      cosmetic lean, radians per m/s^2 (forward) and the cap
export const DEFAULTS = Object.freeze({
  ground: { accel90: 110, brake10: 100, reverse90: 170, turn90: 120, face90: 130, maxTurn: 18, leanK: .006, leanMax: .07 },
  sprint: { accel90: 150, brake10: 120, reverse90: 210, turn90: 150, face90: 140, maxTurn: 16, leanK: .006, leanMax: .09 },
  combat: { accel90: 110, brake10: 80, reverse90: 150, turn90: 110, face90: 150, maxTurn: 14, leanK: .004, leanMax: .05 },
});
export const MV = {
  on: qOn ?? !!pref('movementV2'),
  cfg: Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), { gaitK: 70 }),
  tele: { mode: 'ground', speed: 0, target: 0, ix: 0, iz: 0, vx: 0, vz: 0, facing: 0, turn: 0, ax: 0, az: 0, steps: 0 }, // what the Lab draws
  setOn(v) { MV.on = !!v; },
  reset() { MV.cfg = Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), { gaitK: 70 }); },
};
export const kOf = (ms) => Math.LN10 / Math.max(1, ms) * 1000; // exponential rate (1/s) that covers 90% of the way in `ms`

export const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // shortest signed angle, any magnitude

// heading `cur` toward `target`: the shortest way round (so +-PI is no special case), an exponential catch-up of rate k (1/s)
// whose swing is capped at maxRate rad/s. Returns the new heading (cur plus a step: it stays continuous, as lerpAng did).
export function turnStep(cur, target, dt, k, maxRate) {
  const d = wrapPi(target - cur), step = d * (1 - Math.exp(-k * dt)), cap = maxRate * dt;
  return cur + (step > cap ? cap : step < -cap ? -cap : step);
}

// one frame of ground velocity. v (vx, vz) is her velocity now, (tx, tz) the velocity the stick asks for, prof a profile name.
// The rate: let go -> brake; the stick against her motion -> reverse; across it -> turn; with it -> accel (and brake when the
// target is slower than she is). With one rate for the frame the exponential is exact, so the velocity at the frame's end is
// t + (v - t) e^(-k dt) and the ground covered is the integral: (t + (v - t)(1 - e^(-k dt)) / (k dt)) dt. The result goes to out:
// vx, vz (end of frame), mx, mz (mean velocity over the frame: what moves her), k.
export function groundVel(vx, vz, tx, tz, dt, prof, out, mul = null) { // mul: { accel, brake } rate factors
  const P = MV.cfg[prof] || MV.cfg.ground, ts = Math.hypot(tx, tz), cs = Math.hypot(vx, vz);
  let k;
  if (ts < 1e-6) k = kOf(P.brake10);
  else if (cs < .05) k = kOf(P.accel90);
  else {
    const a = (vx * tx + vz * tz) / (cs * ts), ka = kOf(P.accel90), kr = kOf(P.reverse90), kt = kOf(P.turn90);
    k = a >= 0 ? kt + (ka - kt) * a : kt + (kr - kt) * -a;
    if (a > .5 && cs > ts * 1.05) k = Math.max(k, kOf(P.brake10)); // slowing to a lower speed in the same line (sprint -> walk, a guard raised)
  }
  if (mul) k *= ts < 1e-6 ? mul.brake : mul.accel;
  const e = Math.exp(-k * dt), m = dt > 0 ? (1 - e) / (k * dt) : 1;
  out.vx = tx + (vx - tx) * e; out.vz = tz + (vz - tz) * e;
  out.mx = tx + (vx - tx) * m; out.mz = tz + (vz - tz) * m; out.k = k;
  return out;
}
