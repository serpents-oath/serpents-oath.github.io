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
// Roy 13.11: "the top run 20% slower, the normal walk 5% slower, the time from walk to run 10% shorter": the walk 6.534 -> 6.2073 m/s;
// the top auto-run 13.068 -> 10.4544 m/s (x0.8: AR_MAX 1.6 / .95 of the new walk, was 2 x the old); wait 5 -> 4.5 s, ramp 5 -> 4.5 s.
// The campaign's Shift sprint stays 8.91 m/s (SPRINT_CAMPAIGN is over the new base), as he did not ask to change it.
// Roy 14.11: "after 3 seconds of continuous walking the ramp to the full run starts; the full run 90% of today's; the walk -> full
// run ramp 20% shorter": wait 4.5 -> 3 s, ramp 4.5 -> 3.6 s, the top auto-run 10.4544 -> 9.40896 m/s (AR_MAX x .9). What breaks
// the streak (autoRun: combat, a stop over .3 s, a roll / skill...) and the Shift sprint (8.91 m/s) are unchanged.
// Roy 19.11 (movefeel): "the run - slow it by 40%, it is really too fast. It should be about 30% faster than the walk": the top
// auto-run 9.40896 -> 8.06949 m/s, AR_MAX 1.516 -> 1.3 of the walk (the walk, the wait 3 s and the ramp 3.6 s unchanged). Speed
// a player earns (gear, buffs, the speed stat: Player.speedK) still multiplies on top, as before.
export const BASE_SPEED = 6.534 * .95; // her base speed on foot, m/s; entities.js re-exports it
const AR_MAX = 1.3;
export const WALK_UP = 1.1, SPRINT_CAMPAIGN = 8.91 / BASE_SPEED;
// Roy 27.11 (item 9, CAMPAIGN ONLY): "Val only runs, no other option (inside a town she walks); and run 10% slower". Outside a
// town (and a temple) she runs from the first step at 90% of the old top run (AR_MAX x .9 of the walk: 8.07 -> 7.26 m/s); no walk,
// no 3 s wait and ramp, no Shift sprint on foot. In a town she walks (BASE_SPEED), no run. Online is untouched (entities.js ONLINE).
export const CAMP_RUN = AR_MAX * .9;
// the auto-run ramp (entities.js Player: runT / autoK): after `wait` s of running the speed eases up over `ramp` s to `max` x
// trailRef: the factor her auto-run is read against for the trailing-weapon line (fastRun), the same point of the ramp as before
// (81.5% of the way up, was 1.65 of 2); online/avatars.js reads the other players' run against the same reference
export const AUTO_RUN = Object.freeze({ wait: 3, ramp: 3.6, max: AR_MAX, out: .15, idle: .3, trailRef: (1 + (AR_MAX - 1) * .815) / FAST_RUN });
export const autoRunK = (t) => {
  const e = Math.min(1, Math.max(0, (t - AUTO_RUN.wait) / AUTO_RUN.ramp));
  return 1 + (AUTO_RUN.max - 1) * e * e * (3 - 2 * e);
};
