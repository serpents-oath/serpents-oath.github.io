// The fast run's line (Roy 09.11: "the nice run should not wait for speed 20, make it come at 10"). Pure, no imports, shared by the
// Player (entities.js), the other players' figures (online/avatars.js) and the stats window's note (online/balance.js).
// Her move speed over her base, as the stats window shows it: +10% move speed (x1.1). From there a sprint trails the weapon behind
// her (models.js trailV eases it in and out at 2.6/s, so the walk -> run look is a ~0.4 s blend, never a jump); a little under the
// line (HYST) to drop it, so a speed right at the line never flickers. Was +30% (x1.3).
export const FAST_RUN = 1.1, HYST = .02;
export const fastRun = (up, was = false) => up + 1e-9 >= (was ? FAST_RUN - HYST : FAST_RUN);
// the speed factor as a "+N%" number (what the player reads)
export const speedPct = (up) => Math.round((up - 1) * 1000) / 10;
// Roy 09.11 (combat57): her walk is 10% faster, 5.4 -> 5.94 m/s, in the campaign and online alike. Online there is no sprint on foot at
// all (SPRINT_K 1: Shift does nothing for her, so nothing in a move speed can ever read as a "run"; a mount's / boat's Shift boost
// stays); the campaign keeps its sprint where it was, 8.9 m/s absolute (5.94 x 1.5, was 5.4 x 1.65).
export const BASE_SPEED = 6.534; // her base speed on foot, m/s; entities.js re-exports it
export const WALK_UP = 1.1, SPRINT_CAMPAIGN = 1.3636363636363638;
// the auto-run ramp (entities.js Player: runT / autoK): after `wait` s of running the speed eases up over `ramp` s to `max` x
export const AUTO_RUN = Object.freeze({ wait: 5, ramp: 5, max: 2, out: .15, idle: .3, trailRef: 1.65 });
export const autoRunK = (t) => {
  const e = Math.min(1, Math.max(0, (t - AUTO_RUN.wait) / AUTO_RUN.ramp));
  return 1 + (AUTO_RUN.max - 1) * e * e * (3 - 2 * e);
};
