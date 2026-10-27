// BETA ONLINE: the shared world clock (Roy 26.10, audit F7). Online, every player sees the same in-game hour, and it runs
// at the game's own speed (sky.js HOUR_SECONDS: one game hour every ~10.6 real seconds), counted from the server's clock
// (rpc world_clock: seconds since the epoch), never the computer's. The campaign's home screen keeps the computer's clock.
// Until the server has answered (or when it cannot be reached) the computer's clock stands in, so the hour is never
// missing; a later sync moves it to the server's.
import { HOUR_SECONDS } from '../sky.js';

// the hour at the epoch: chosen so the count lands on whole days (any fixed number would do: everyone uses the same one)
export const EPOCH_HOUR = 0;
// the in-game hour (0..24) at server time `sec` (seconds since the epoch)
export const hourAt = (sec) => (((sec / HOUR_SECONDS + EPOCH_HOUR) % 24) + 24) % 24;

export function createWorldClock(client, { now = () => Date.now() } = {}) {
  let offset = 0, synced = false, pending = null;
  return {
    get synced() { return synced; },
    // ask the server for its time; the round trip's middle is taken as the moment it answered
    sync() {
      pending ||= (async () => {
        try {
          const t0 = now(), s = await client.rpc('world_clock'), t1 = now();
          const sec = typeof s === 'number' ? s : +s;
          if (Number.isFinite(sec)) { offset = sec * 1000 - (t0 + t1) / 2; synced = true; }
        } catch { /* the computer's clock stands in */ } finally { pending = null; }
        return synced;
      })();
      return pending;
    },
    seconds: () => (now() + offset) / 1000,
    hour() { return hourAt((now() + offset) / 1000); },
  };
}
