// Roy 07.11 ("Add PING please. Where the FPS is shown, show the PING too."): the round trip to the online realtime server,
// as the FPS counter (js/fpsmeter.js) and the F3 overlay (js/perfhud.js) show it next to the FPS, in ONLINE play only.
// What is measured: a Phoenix heartbeat frame (`[null, ref, "phoenix", "heartbeat", {}]`, ~50 bytes) sent on the game's own
// Supabase Realtime websocket every PING.every ms, and the time until the server's reply with the same ref comes back
// (js/online/realtime.js startPing). That is the client <-> Realtime-server transport round trip (the same path every
// position and monster message takes), without any database work; a heartbeat is not a channel message, so it reaches no
// other player and costs no broadcast quota. It is NOT the time to the database (see rt.rpc timings in js/netdiag.js).
// This module holds only the numbers, so the campaign's FPS counter can read them without loading any online code: there
// they stay null, and nothing is shown. No allocation per sample: a fixed ring of PING.keep samples, a sorted copy only
// when the p95 is asked for (every 2 s at most).
export const PING = {
  every: 2000, keep: 30, timeout: 8000, beat: 50, // ms between pings; samples kept (= 60 s); a ping unanswered this long counts as lost
  raw: null,    // the last plain difference (answer handled - frame sent), stalls of the main thread included (ms)
  stalled: 0,   // answers that were handled late because the main thread was busy (the shown ms leaves that out)
  ms: null,     // the last round trip (ms), null when not measured (campaign, offline, no answer yet)
  p95: null,    // over the last `keep` samples
  jitter: null, // mean |difference| between consecutive samples (RFC 3550-style estimate, ms)
  lost: 0,      // pings that got no answer within `timeout` (since connect)
  sent: 0, got: 0,
  at: 0,        // performance.now() of the last answer
};
const ring = new Float32Array(PING.keep); let ri = 0, rn = 0; const sorted = new Float32Array(PING.keep);
let jit = 0;
// a round trip measured (realtime.js): kept, and the summary numbers brought up to date
export function pingSample(ms, raw = ms) {
  if (!(ms >= 0) || !(ms < 60000)) return;
  PING.raw = Math.round(raw); if (raw - ms > 1) PING.stalled++;
  if (rn) jit += (Math.abs(ms - ring[(ri - 1 + PING.keep) % PING.keep]) - jit) / 16;
  ring[ri] = ms; ri = (ri + 1) % PING.keep; if (rn < PING.keep) rn++;
  sorted.set(ring.subarray(0, rn)); sorted.subarray(0, rn).sort();
  PING.ms = Math.round(ms); PING.p95 = Math.round(sorted[Math.min(rn - 1, Math.floor(rn * .95))]); PING.jitter = Math.round(jit * 10) / 10;
  PING.got++; PING.at = performance.now();
}
// offline again (or the campaign): nothing to show
export function pingReset() { PING.ms = PING.p95 = PING.jitter = PING.raw = null; PING.stalled = 0; PING.lost = PING.sent = PING.got = 0; PING.at = 0; ri = rn = 0; jit = 0; }
// the samples kept, oldest first (the diagnostics overlay's history, js/netdiag.js)
export function pingSamples() { const out = []; for (let k = 0; k < rn; k++) out.push(ring[(ri - rn + k + PING.keep) % PING.keep]); return out; }
// one short text for a HUD: "42 ms", "—" while unknown
export const pingText = () => (PING.ms == null ? '—' : `${PING.ms} ms`);
