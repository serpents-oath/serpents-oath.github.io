// The frame-rate counter (Roy 27.10: "an option in the settings to see the FPS"): Settings > Display > "FPS counter",
// kept in this browser. A small chip at the top of the screen with the frames per second (counted over half a second)
// and the slowest frame of that half second in ms, so a hitch shows even when the average is fine. Off by default; it
// costs nothing while off (no frame callback runs).
// Roy 07.11 ("Add PING please. Where the FPS is shown, show the PING too."): in ONLINE play the chip also shows the ping
// (js/netping.js, measured by js/online/realtime.js); in the campaign PING.ms stays null and the chip is exactly as before.
import { PING } from './netping.js';

const KEY = 'so_fps';
let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
let el = null, raf = 0, n = 0, t0 = 0, last = 0, worst = 0;
// Roy 02.11 (the frame rate limit, prefs.js): it counts the frames the game draws (main.js loop calls markFrame), not the
// screen's refreshes, so a limit of 30 reads 30
export function markFrame(now) { if (last) worst = Math.max(worst, now - last); last = now; n++; }
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (!t0) t0 = now;
  if (now - t0 >= 500) {
    const fps = Math.round(n * 1000 / (now - t0));
    el.firstChild.textContent = String(fps);
    el.children[2].textContent = `${Math.round(worst)} ms`;
    el.dataset.lvl = fps >= 50 ? 'ok' : fps >= 30 ? 'mid' : 'low';
    const P = el.children[3], pt = PING.ms == null ? '' : `ping ${PING.ms} ms`;
    if (P.textContent !== pt) { P.textContent = pt; P.hidden = !pt; P.dataset.lvl = !pt ? '' : PING.ms < 90 ? 'ok' : PING.ms < 180 ? 'mid' : 'low'; }
    n = 0; t0 = now; worst = 0;
  }
}
function start() {
  if (!el) {
    el = document.createElement('div'); el.id = 'fpsmeter'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<b>--</b><span>FPS</span><i></i><em hidden></em>';
    document.body.append(el);
  }
  el.hidden = false; n = 0; t0 = 0; last = 0; worst = 0;
  if (!raf) raf = requestAnimationFrame(tick);
}
function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (el) el.hidden = true; }
export const fpsOn = () => on;
export function setFps(v) {
  on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage off: this session only */ }
  if (on) start(); else stop();
}
if (on) start();
