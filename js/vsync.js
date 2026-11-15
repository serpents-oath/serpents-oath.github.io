// V-Sync (02.11, Roy: "my monitor is 120 Hz; I want to see FPS above the refresh rate, 200+, for comparison"): Settings >
// Display, under the frame rate limit, only in the launcher. "V-Sync: On" (never more frames than the screen shows) or
// "Unlimited (no V-Sync)".
// vsync169 (Roy 14.11: "let's disconnect the V-SYNC from the LAUNCHER, so there is no connection between them"): which
// launcher runs the game decides how the button works (vsyncMode):
//   'game'   launcher 1.7.7+ (game-preload.js soShell.fpsCtl): the launcher always starts Chromium without its V-Sync and
//            without its frame-rate limit, so the game alone decides its frame rate, at once, without a restart: V-Sync On is
//            the game's own cap at the refresh rate of the screen the window is on (the launcher's soShell.displayHz; a
//            worker cannot measure it here, its frames are not tied to the screen any more), the player's limit (prefs.js
//            fpsCap) still applies under it. Kept with the other settings (prefs.js 'vsync'); a player who never chose here
//            keeps what the old launcher had (its gpu.json, soShell.fpsCtl.vsyncWas: On unless "Unlimited" was chosen).
//            The main loop is then paced by a timer, not by requestAnimationFrame (nextFrame below).
//   'legacy' launcher 1.7.6 and before (soShell.vsync + setVsync, no fpsCtl): as before. Chromium takes the switches
//            (disable-gpu-vsync, disable-frame-rate-limit) only when the app starts, so the launcher keeps the choice and it
//            applies after restarting the game (the launcher restarts itself when the game window closes with a change pending).
//   ''       a browser (or a launcher without V-Sync control): no button; the browser's own V-Sync always holds the frame rate.
// The F3 overlay (perfhud.js) and the owner benchmark (perfbench.js) show which one holds the frames.
import { t } from './i18n.js';
import { pref, setPref } from './prefs.js';

const X = (he, en, es) => ({ he, en, es });
const TXT = {
  on: X('V-Sync: מופעל', 'V-Sync: On', 'V-Sync: activado'),
  off: X('ללא הגבלה (בלי V-Sync)', 'Unlimited (no V-Sync)', 'Sin límite (sin V-Sync)'),
  restart: X('ייכנס לתוקף אחרי הפעלה מחדש של המשחק', 'Applies after restarting the game', 'Se aplica al reiniciar el juego'),
  tear: X('בלי V-Sync התמונה עלולה להיקרע', 'Without V-Sync the picture may tear', 'Sin V-Sync la imagen puede cortarse'),
};
const shell = () => globalThis.soShell;
export function vsyncMode() {
  const s = shell(); if (!s) return '';
  if (s.fpsCtl && s.fpsCtl.v >= 1) return 'game';
  return typeof s.setVsync === 'function' && s.vsync ? 'legacy' : '';
}
export const vsyncCan = () => vsyncMode() !== '';
// Chromium's own V-Sync holds the frames to the screen (a browser; an older launcher run with it on)
export function chromiumVsync() { const m = vsyncMode(); return m === 'game' ? false : m === 'legacy' ? shell().vsync.on !== false : true; }
// the game's own V-Sync (launcher 1.7.7+): the stored choice, else off (Roy 15.11: "V-Sync off by default from now on";
// before that a player who never chose kept the old launcher's choice, fpsCtl.vsyncWas)
export function gameVsync() { if (vsyncMode() !== 'game') return false; return pref('vsync') ?? false; }
// something holds the frames to the screen's rate (either of the two)
export const screenHeld = () => chromiumVsync() || gameVsync();

// ---------------------------------------------------------------- the screen's refresh rate (game mode)
// Asked of the launcher every 3 s (the window may move to another screen). Windows gives whole numbers and rounds the
// fractional TV rates down (59 for 59.94): those are read as the fractional rate. Unknown (the launcher could not tell):
// 60, the most common screen, and the HUD says so.
const COMMON = [60, 75, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 300, 360];
let hz = null, hzAt = 0;
function askHz(now) {
  hzAt = now + 3000;
  const f = shell()?.displayHz; if (typeof f !== 'function') return;
  try { Promise.resolve(f()).then((v) => { v = +v; hz = v > 0 ? (COMMON.includes(Math.round(v) + 1) && Math.round(v) === v ? (v + 1) * 1000 / 1001 : v) : null; }, () => {}); } catch { /* the launcher is gone */ }
}
export function screenRate(now = performance.now()) { if (now >= hzAt) askHz(now); return hz || 60; }
export const screenRateKnown = () => hz;
// the frame rate limit the main loop applies (main.js loop, once a frame): the player's (prefs.js fpsCap, 0 none), and with
// the game's own V-Sync on, at most the screen's rate
export function frameCap(cap, now) {
  if (!gameVsync()) return cap;
  const h = screenRate(now); return cap && cap < h ? cap : h;
}
// one word for the F3 line and the benchmark: 'on' (Chromium's), 'game <Hz>' (the game's cap at the screen's rate), 'OFF'
export function vsyncWord() { return chromiumVsync() ? 'on' : gameVsync() ? `game ${Math.round(screenRate())} Hz` : 'OFF'; }

// ---------------------------------------------------------------- pacing the main loop (main.js loop)
// With Chromium's V-Sync on, requestAnimationFrame comes once a screen refresh and a frame over the limit is simply skipped
// (as always). Without it (game mode; an older launcher run with it off), requestAnimationFrame comes as soon as a frame is
// done, but only after a frame that drew something: a skipped one leaves the compositor idle, and the next comes on its idle
// tick, ~16 ms later (measured in Chromium with the same switches: a 144 limit gave ~50 FPS that way). So with a limit there,
// the next frame is a timer set to when it is due (no busy wait: one timer a frame). Timers armed from timers are clamped to
// 4 ms after a few levels; one shorter than that is armed from a message task instead (it starts a fresh chain).
const pace = { fn: null, st: null, iv: 0 };
let ch = null;
function armShort() { if (!pace.fn) return; const fn = pace.fn, w = pace.st.last + pace.iv - 1 - performance.now(); pace.fn = null; setTimeout(fn, w > 0 ? Math.ceil(w) : 0); }
export function nextFrame(fn, st, cap, now) {
  if (!cap || chromiumVsync() || document.hidden || typeof MessageChannel !== 'function') { requestAnimationFrame(fn); return; }
  const iv = 1000 / cap, w = st.last + iv - 1 - now; // (st.last: the slot of the frame drawn last; the next is due one interval on, frameDue's tolerance)
  if (w >= 4) { setTimeout(fn, Math.ceil(w)); return; }
  if (!ch) { ch = new MessageChannel(); ch.port1.onmessage = armShort; }
  pace.fn = fn; pace.st = st; pace.iv = iv; ch.port2.postMessage(0);
}

// ---------------------------------------------------------------- the button and its note (main.js togglePause, Display)
let want = null; // legacy: the choice for the next start (null: as this run)
const now = () => shell()?.vsync?.on !== false;
const chosen = () => (vsyncMode() === 'game' ? gameVsync() : (want ?? shell()?.vsync?.want ?? now()));
const note = () => (vsyncMode() === 'game' ? (chosen() ? '' : t(TXT.tear)) : [chosen() !== now() ? t(TXT.restart) : '', !chosen() ? t(TXT.tear) : ''].filter(Boolean).join('. '));
// nothing outside the launcher
export function vsyncHtml() {
  if (!vsyncCan()) return '';
  return `<button class="slab ghost" data-a="vsync" aria-pressed="${!chosen()}">${t(chosen() ? TXT.on : TXT.off)}</button><small class="sethelp" data-a="vsyncnote"${note() ? '' : ' hidden'}>${note()}</small>`;
}
export function wireVsync(o, sfx) {
  const b = o.querySelector('[data-a=vsync]'), n = o.querySelector('[data-a=vsyncnote]'); if (!b) return;
  const show = (v) => { b.textContent = t(v ? TXT.on : TXT.off); b.setAttribute('aria-pressed', String(!v)); const s = note(); n.textContent = s; n.hidden = !s; };
  b.onclick = async () => {
    const v = !chosen();
    if (vsyncMode() === 'game') { setPref('vsync', v); show(v); sfx?.(); o.dispatchEvent(new Event('so-vsync')); return; } // (at once: the main loop reads it next frame; the FPS box redraws its note)
    want = v; show(v); sfx?.();
    try { const r = await shell().setVsync(v); if (r && typeof r.want === 'boolean') want = r.want; } catch { /* the launcher is gone */ }
  };
}
