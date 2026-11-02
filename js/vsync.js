// V-Sync (02.11, Roy: "my monitor is 120 Hz; I want to see FPS above the refresh rate, 200+, for comparison"): Settings >
// Display, under the frame rate limit, only in the launcher (launcher/app/game-preload.js soShell.vsync / setVsync).
// "V-Sync: On" (the default: never more frames than the screen shows) or "Unlimited (no V-Sync)". Chromium takes the
// switches for it (disable-gpu-vsync, disable-frame-rate-limit) only when the app starts, so the launcher keeps the choice
// and it applies after restarting the game (the launcher restarts itself when the game window closes with a change
// pending). The main loop needs nothing for it: it runs on requestAnimationFrame, which then simply comes faster, with
// real time steps (THREE.Clock); the frame rate limit (prefs.js fpsCap) still applies on top. The F3 overlay shows it.
import { t } from './i18n.js';

const X = (he, en, es) => ({ he, en, es });
const TXT = {
  on: X('V-Sync: מופעל', 'V-Sync: On', 'V-Sync: activado'),
  off: X('ללא הגבלה (בלי V-Sync)', 'Unlimited (no V-Sync)', 'Sin límite (sin V-Sync)'),
  restart: X('ייכנס לתוקף אחרי הפעלה מחדש של המשחק', 'Applies after restarting the game', 'Se aplica al reiniciar el juego'),
  tear: X('בלי V-Sync התמונה עלולה להיקרע', 'Without V-Sync the picture may tear', 'Sin V-Sync la imagen puede cortarse'),
};
const shell = () => globalThis.soShell;
export const vsyncCan = () => typeof shell()?.setVsync === 'function' && !!shell()?.vsync;
let want = null; // the choice for the next start (null: as this run)
const now = () => shell()?.vsync?.on !== false;
const chosen = () => (want ?? shell()?.vsync?.want ?? now());
const note = () => [chosen() !== now() ? t(TXT.restart) : '', !chosen() ? t(TXT.tear) : ''].filter(Boolean).join('. ');
// the button and its note, for the Display pane (main.js togglePause); nothing outside the launcher
export function vsyncHtml() {
  if (!vsyncCan()) return '';
  return `<button class="slab ghost" data-a="vsync" aria-pressed="${!chosen()}">${t(chosen() ? TXT.on : TXT.off)}</button><small class="sethelp" data-a="vsyncnote"${note() ? '' : ' hidden'}>${note()}</small>`;
}
export function wireVsync(o, sfx) {
  const b = o.querySelector('[data-a=vsync]'), n = o.querySelector('[data-a=vsyncnote]'); if (!b) return;
  b.onclick = async () => {
    const v = !chosen(); want = v;
    b.textContent = t(v ? TXT.on : TXT.off); b.setAttribute('aria-pressed', String(!v));
    const s = note(); n.textContent = s; n.hidden = !s; sfx?.();
    try { const r = await shell().setVsync(v); if (r && typeof r.want === 'boolean') want = r.want; } catch { /* the launcher is gone */ }
  };
}
