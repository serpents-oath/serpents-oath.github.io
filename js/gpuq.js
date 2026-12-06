// gpuq (Roy 06.12: "the game is still stuck / stuttering even though the FPS is fine; it came suddenly with one of the updates"):
// his F3 line read 187 FPS, frame 5.3 ms (1% 7.4, worst 7.5), CPU 4.8 ms, GPU 5.0 ms: "GPU-bound", V-Sync off, no limit.
// Suspected (not reproducible here: the development machine has no GPU): since the main thread's work fell under the GPU's
// (the November/December optimisation rounds), nothing holds the main thread back with V-Sync off and no limit: it starts a
// new frame as soon as the last is handed over while the graphics card still draws the ones before, so frames queue up
// (Chromium's and the driver's queues): what is on screen was decided from input several frames earlier and shows at uneven
// moments, while the main thread's own frame times (the F3 numbers) stay smooth. Headless Chromium with the launcher's switches
// shows the mechanism on a GPU-bound page (tests in the ledger, 06.12): the main thread ran at 100-170 FPS, the GPU at ~34, and
// a frame reached the GPU's end 3-8 s after it was made.
// Here: a fence after each frame's last draw (WebGL2 fenceSync). Measured always (cheap: one fence and a flush a frame; the
// F3 line / panel show "queue": frames still unfinished on the GPU when a frame starts, mean; "gpu lag": from a frame's last
// draw until the GPU was seen done, ms; "held": frames that waited). The LIMIT (a frame starts only while at most DEPTH frames
// before it are unfinished; otherwise the loop is asked again from a message task a moment later, not requestAnimationFrame:
// with Chromium's V-Sync off a frame that draws nothing leaves the next callback for the compositor's idle tick, vsync.js) is
// OFF by default: headless, Chromium reports a fence done ~10-20 ms late even with nothing to draw, and the limit then cut a
// 400 FPS loop to 87; on Roy's GPU that cost is unknown. Ctrl+Shift+F8 in play turns it on/off (kept in this browser), so the
// same spot can be compared; ?gpuq=1 on, ?gpuq=0 nothing at all (no fence, exactly as before).
// getSyncParameter does not wait for the GPU (WebGL2: a fence's status changes only between tasks; Chromium answers from a
// cache it refreshes asynchronously), so this reads no GL state in the sense of PERFORMANCE_RULES.
const Q0 = typeof location === 'object' ? /[?&]gpuq=([^&]*)/.exec(location.search)?.[1] : null;
const KEY = 'so-gpuq';
const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
let MODE = Q0 === '0' ? 0 : Q0 === '1' ? 2 : Q0 === 'm' ? 1 : stored() ? 2 : 1; // 0 off, 1 measure only (default), 2 limit
export const DEPTH = 1;       // frames the GPU may still be drawing when the next one starts
const MAX_WAIT = 200;         // ms: never hold longer than this (a driver that never signals, a lost context)
const GIVE_UP = 3000;         // ms without any fence finishing while frames are made: holding is switched off for this run
const KEEP = 8;               // fences kept at most (the oldest dropped unread past it)
let gl = null, dead = MODE === 0, wait0 = 0, ch = null, again = null, lastSig = 0;
const Q = [], T = new Float64Array(KEEP); let qh = 0; // (the fences in order; T: when each was set, by ring index)
// the last second's numbers for the F3 overlay (perfhud.js reads gpuqStats)
const S = { frames: 0, inflight: 0, held: 0, heldMs: 0, lat: 0, latN: 0, at: 0, out: null };

function reap(now) {
  while (Q.length) {
    let st; try { st = gl.getSyncParameter(Q[0], gl.SYNC_STATUS); } catch { st = null; }
    if (st !== gl.SIGNALED) return;
    gl.deleteSync(Q.shift()); S.lat += now - T[qh]; S.latN++; qh = (qh + 1) % KEEP; lastSig = now;
  }
}
// after the frame's last draw (main.js loop: the view, the post pass, the portrait)
export function gpuqMark(renderer) {
  if (dead) return;
  if (!gl) { const c = renderer?.getContext?.(); if (!c || typeof c.fenceSync !== 'function') { dead = true; return; } gl = c; }
  if (gl.isContextLost()) { Q.length = 0; return; }
  if (Q.length >= KEEP) { gl.deleteSync(Q.shift()); qh = (qh + 1) % KEEP; }
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return;
  T[(qh + Q.length) % KEEP] = performance.now(); Q.push(s);
  gl.flush(); // (the fence and the frame's commands go to the GPU process now, not at the end of the task)
}
function stats(now) {
  if (now - S.at < 1000) return;
  const n = S.frames || 1;
  S.out = { queue: S.inflight / n, held: S.held / n, heldMs: S.held ? S.heldMs / S.held : 0, lat: S.latN ? S.lat / S.latN : null };
  S.at = now; S.frames = S.inflight = S.held = S.heldMs = S.lat = S.latN = 0;
}
const ping = () => { const f = again; again = null; f?.(); };
// at the very start of the main loop: true = not now (the loop is called again shortly), false = go on with the frame
export function gpuqHold(fn, now) {
  if (dead || !gl) return false;
  reap(now); stats(now);
  if (!lastSig) lastSig = now; else if (now - lastSig > GIVE_UP && Q.length) { dead = true; for (const f of Q) gl.deleteSync(f); Q.length = 0; return false; } // (fences that never finish: as before, gpuq=0)
  if (MODE === 2 && Q.length > DEPTH && !document.hidden && typeof MessageChannel === 'function') {
    if (!wait0) wait0 = now;
    if (now - wait0 < MAX_WAIT) { if (!ch) { ch = new MessageChannel(); ch.port1.onmessage = ping; } again = fn; ch.port2.postMessage(0); return true; }
  }
  S.frames++; S.inflight += Q.length;
  if (wait0) { S.held++; S.heldMs += now - wait0; wait0 = 0; }
  return false;
}
export const gpuqStats = () => (dead || !gl ? null : S.out); // (null until a second has been measured)
export const gpuqMode = () => (dead ? 'off' : MODE === 1 ? 'measure' : 'hold');
// Ctrl+Shift+F8 (perfhud.js): the limit on or off, kept in this browser; returns the new mode word
export function gpuqToggle() {
  if (MODE === 0) return gpuqMode();
  MODE = MODE === 2 ? 1 : 2; wait0 = 0;
  try { if (MODE === 2) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* storage off */ }
  return gpuqMode();
}
