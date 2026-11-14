// FPS options (Roy 05.11: "add an Unlimited FPS option, and a limit the player sets himself"). Settings > Display, in place of the
// old cycling "Frame rate limit" button (30 / 60 / 120 / none), above the launcher's V-Sync button (vsync.js):
//   * "Unlimited" / "Custom limit": two buttons; Unlimited is prefs.js fpsCap 0, Custom is the player's own number
//   * the number: a slider (30-360, steps of 5) and a number field beside it (any whole number 30-360); kept in fpsCustom, so
//     switching to Unlimited and back restores it. Both are stored with the other settings (prefs.js so_prefs: this player's
//     browser profile; in the launcher, its own profile), and the main loop reads fpsCap every frame (main.js frameDue)
//   * a note on what really holds the frame rate: with V-Sync on (always in a browser; the launcher's default) the game never
//     draws more frames than the screen refreshes, so "Unlimited" or a limit above the screen's rate means that rate; only the
//     V-Sync button below, "Unlimited (no V-Sync)", lifts it (vsync169: launcher 1.7.7+ at once, it is the game's own cap
//     there; an older launcher after a restart; a browser never)
// The layout is the same in every language (only the text runs right to left in Hebrew).
import { t } from './i18n.js';
import { pref, setPref, FPS_RANGE } from './prefs.js';
import { vsyncCan, screenHeld, vsyncMode, screenRateKnown } from './vsync.js';

const X = (he, en, es) => ({ he, en, es });
export const FPS_TEXT = {
  legend: X('הגבלת FPS', 'Frame rate limit', 'Límite de FPS'),
  unl: X('ללא הגבלה', 'Unlimited', 'Sin límite'),
  custom: X('הגבלה משלי', 'Custom limit', 'Límite propio'),
  fps: X('FPS', 'FPS', 'FPS'),
  slider: X('מספר הפריימים המרבי בשנייה', 'Most frames per second', 'Máximo de fotogramas por segundo'),
  field: X('הקלידו מספר בין {a} ל-{b}', 'Type a number from {a} to {b}', 'Escribe un número de {a} a {b}'),
  vsBrowser: X('בדפדפן V-Sync תמיד פועל: המשחק לא מצייר יותר פריימים ממה שהמסך מרענן{hz}, גם בלי הגבלה.',
    'In a browser V-Sync is always on: the game never draws more frames than your screen refreshes{hz}, even when Unlimited.',
    'En el navegador V-Sync siempre está activo: el juego nunca dibuja más fotogramas de los que refresca tu pantalla{hz}, ni siquiera sin límite.'),
  vsOn: X('V-Sync מופעל: לכל היותר כקצב הרענון של המסך{hz}. ליותר מזה בחרו "ללא הגבלה (בלי V-Sync)" למטה.',
    'V-Sync is on: at most your screen\'s refresh rate{hz}. For more, choose "Unlimited (no V-Sync)" below.',
    'V-Sync está activado: como máximo la frecuencia de tu pantalla{hz}. Para más, elige "Sin límite (sin V-Sync)" abajo.'),
  vsOff: X('V-Sync כבוי: ההגבלה כאן היא הגבול היחיד.', 'V-Sync is off: this limit is the only cap.', 'V-Sync está desactivado: este límite es el único tope.'),
};
const shell = () => globalThis.soShell;
const inLauncher = vsyncCan; // (an older launcher without V-Sync control is treated as a browser: V-Sync on)
const vsyncOn = screenHeld; // (vsync169: Chromium's V-Sync, or in launcher 1.7.7+ the game's own)
let screenHz = null; // the launcher's screen rate (game-preload.js soShell.displayHz), asked when the pane is drawn
function askHz(after) {
  const f = shell()?.displayHz; if (typeof f !== 'function') return;
  try { Promise.resolve(f()).then((v) => { if (v > 0) { screenHz = Math.round(+v); after?.(); } }, () => {}); } catch { /* an older launcher */ }
}
// the note under the controls: what V-Sync does to the chosen limit ('' when nothing holds it back)
export function fpsNote(cap = pref('fpsCap'), hz = screenHz || (vsyncMode() === 'game' && screenRateKnown() ? Math.round(screenRateKnown()) : null)) {
  const hzTxt = hz ? ` (${hz} Hz)` : '';
  if (!vsyncOn()) return t(FPS_TEXT.vsOff);
  if (cap && hz && cap < hz) return ''; // (a limit under the screen's rate: the limit is what she gets)
  return t(inLauncher() ? FPS_TEXT.vsOn : FPS_TEXT.vsBrowser).replace('{hz}', hzTxt);
}
const pct = (v) => Math.round((v - FPS_RANGE[0]) / (FPS_RANGE[1] - FPS_RANGE[0]) * 100);
export function fpsHtml() {
  const cap = pref('fpsCap'), n = cap || pref('fpsCustom'), [a, b] = FPS_RANGE, note = fpsNote();
  return `<fieldset class="volbox fpsbox"><legend>${t(FPS_TEXT.legend)}</legend>
    <div class="pduo"><button type="button" class="slab ghost" data-a="fpsunl" aria-pressed="${!cap}">${t(FPS_TEXT.unl)}</button><button type="button" class="slab ghost" data-a="fpscustom" aria-pressed="${!!cap}">${t(FPS_TEXT.custom)}</button></div>
    <label class="volrow fpsrow"><span class="vl">${t(FPS_TEXT.fps)}</span><input type="range" data-a="fpscap" min="${a}" max="${b}" step="5" value="${n}" style="--v:${pct(n)}%" aria-label="${t(FPS_TEXT.slider)}"${cap ? '' : ' disabled'}><input type="number" class="fpsnum" data-a="fpsnum" min="${a}" max="${b}" step="1" value="${n}" inputmode="numeric" aria-label="${t(FPS_TEXT.field).replace('{a}', a).replace('{b}', b)}"${cap ? '' : ' disabled'}></label>
    <small class="sethelp" data-a="fpsnote"${note ? '' : ' hidden'}>${note}</small></fieldset>`;
}
export function wireFps(o, sfx) {
  const box = o.querySelector('.fpsbox'); if (!box) return;
  const $ = (a) => box.querySelector(`[data-a=${a}]`), unl = $('fpsunl'), cus = $('fpscustom'), sl = $('fpscap'), num = $('fpsnum'), note = $('fpsnote');
  const draw = () => {
    const cap = pref('fpsCap'), n = cap || pref('fpsCustom');
    unl.setAttribute('aria-pressed', String(!cap)); cus.setAttribute('aria-pressed', String(!!cap));
    sl.disabled = num.disabled = !cap; sl.value = String(n); sl.style.setProperty('--v', pct(+sl.value) + '%');
    if (document.activeElement !== num) num.value = String(n);
    const s = fpsNote(); note.textContent = s; note.hidden = !s;
  };
  const setN = (v) => { const n = setPref('fpsCustom', v); setPref('fpsCap', n); draw(); };
  unl.onclick = () => { setPref('fpsCap', 0); draw(); sfx?.(); };
  cus.onclick = () => { setPref('fpsCap', pref('fpsCustom')); draw(); sfx?.(); };
  sl.addEventListener('input', () => setN(+sl.value));
  num.addEventListener('change', () => { setN(num.value); num.value = String(pref('fpsCustom')); });
  num.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') num.blur(); }); // (typing a number moves no character and opens no window)
  sl.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); });
  o.addEventListener('so-vsync', draw); // (vsync169: the V-Sync button of launcher 1.7.7+ applies at once: the note follows it)
  askHz(draw);
  draw();
}
