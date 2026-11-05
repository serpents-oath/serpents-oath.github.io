// General game settings (Roy 02.11: "add everything a game like this usually has in its settings, e.g. mouse speed, and an
// option to turn off the camera lock on the character, so the camera can be moved with the mouse by pushing it to the screen
// edges, like League of Legends. The default must be camera locked"). Kept in this browser (so_prefs), campaign and online,
// on the home screen's Settings and the game's alike. Every option here is read by the game itself:
//   camLock     the camera follows her (default). Off: in Mouse and keyboard mode the camera stays where it is and the mouse
//               at a screen edge pans it (main.js cameraInput / followTarget); the Centre camera key (` by default, keys.js
//               'camcentre') or the HUD's button brings it back onto her, held it keeps it there
//   camSpeed    how fast the edge pan goes and how big a step of the mouse wheel zooms (x0.25 ... x2.5)
//   zoomInvert  the mouse wheel zooms the other way round
//   shake       the camera's shakes and jolts on heavy blows (main.js, where they are applied)
//   dmgNums     the numbers over the heads (damage dealt and taken, blocked); EXP, healing and level-ups still show
//   aimHint     the small aim mark on the ground at the cursor while a skill key or a bow / staff is held (mouseaim.js)
//   fpsCap      at most this many frames a second (0: Unlimited); the main loop skips frames over it. Roy 05.11: any whole
//               number from FPS_RANGE (30-360) the player sets (Settings > Display, fpsopts.js), not only the old 30/60/120
//   fpsCustom   the player's own limit, kept while the limit is switched to Unlimited (so switching back restores it)
const KEY = 'so_prefs';
export const PREF_DEFAULTS = Object.freeze({ camLock: true, camSpeed: 1, zoomInvert: false, shake: true, dmgNums: true, fpsCap: 0, fpsCustom: 60, aimHint: true });
export const FPS_CAPS = [0, 30, 60, 120]; // (the old presets: still valid values)
export const FPS_RANGE = [30, 360];
const fpsNum = (v) => { if (v == null || v === '' || typeof v === 'boolean') return null; const n = Math.round(+v); return Number.isFinite(n) ? Math.min(FPS_RANGE[1], Math.max(FPS_RANGE[0], n)) : null; };
const SPEED_MIN = .25, SPEED_MAX = 2.5;
const fix = (k, v) => {
  const d = PREF_DEFAULTS[k];
  if (typeof d === 'boolean') return typeof v === 'boolean' ? v : d;
  if (k === 'camSpeed') return Number.isFinite(+v) ? Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(+v * 20) / 20)) : d;
  if (k === 'fpsCap') return v === 0 || v === '0' ? 0 : fpsNum(v) ?? d;
  if (k === 'fpsCustom') return fpsNum(v) ?? d;
  return d;
};
const P = (() => {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { s = {}; }
  return Object.fromEntries(Object.keys(PREF_DEFAULTS).map((k) => [k, fix(k, s[k])]));
})();
const subs = new Set();
export const pref = (k) => P[k];
export function setPref(k, v) {
  if (!(k in PREF_DEFAULTS)) return undefined;
  P[k] = fix(k, v);
  try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* storage off: this session only */ }
  for (const f of subs) { try { f(k, P[k]); } catch (e) { console.warn('prefs', e); } }
  return P[k];
}
export const onPref = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const SPEED_RANGE = [SPEED_MIN, SPEED_MAX];
// the frame rate limit's gate (main.js loop, once a screen refresh): is a frame due at `now` (ms)? st.last is the time the last
// drawn frame was due; it moves on by whole frame intervals, so a 144 Hz screen limited to 60 draws 60 a second on average,
// not every third refresh (48)
export function frameDue(st, now, cap) {
  if (!cap) return true;
  const iv = 1000 / cap;
  if (now - st.last < iv - 1) return false;
  st.last += iv; if (now - st.last > iv) st.last = now; // (after a stall the count starts again from now: no burst to catch up)
  return true;
}

export const PREF_TEXT = {
  camera: { he: 'מצלמה', en: 'Camera', es: 'Cámara' },
  lockOn: { he: 'נעילת מצלמה על הדמות: מופעלת', en: 'Camera locked on character: On', es: 'Cámara fija en el personaje: sí' },
  lockOff: { he: 'נעילת מצלמה על הדמות: כבויה', en: 'Camera locked on character: Off', es: 'Cámara fija en el personaje: no' },
  lockHelp: { he: 'כבויה: הזיזו את העכבר לקצה המסך כדי להזיז את המצלמה. {k} מחזיר אותה לדמות (בהחזקה: נשארת עליה). רק במצב עכבר ומקלדת.', en: 'Off: move the mouse to a screen edge to pan the camera. {k} brings it back to your character (hold to keep it there). Mouse and keyboard mode only.', es: 'Desactivada: lleva el ratón al borde de la pantalla para mover la cámara. {k} la devuelve a tu personaje (mantén para fijarla). Solo en modo ratón y teclado.' },
  speed: { he: 'מהירות', en: 'Speed', es: 'Velocidad' },
  speedFull: { he: 'מהירות מצלמה ועכבר', en: 'Camera and mouse speed', es: 'Velocidad de cámara y ratón' },
  speedHelp: { he: 'כמה מהר המצלמה זזה בקצות המסך, וכמה כל סיבוב של גלגלת העכבר מקרב.', en: 'How fast the camera pans at the screen edges, and how far each turn of the mouse wheel zooms.', es: 'Lo rápido que se mueve la cámara en los bordes y cuánto acerca cada giro de la rueda.' },
  invOn: { he: 'היפוך גלגלת הזום: מופעל', en: 'Invert zoom wheel: On', es: 'Invertir rueda de zoom: sí' },
  invOff: { he: 'היפוך גלגלת הזום: כבוי', en: 'Invert zoom wheel: Off', es: 'Invertir rueda de zoom: no' },
  shakeOn: { he: 'רעידות מסך: מופעלות', en: 'Screen shake: On', es: 'Temblor de pantalla: sí' },
  shakeOff: { he: 'רעידות מסך: כבויות', en: 'Screen shake: Off', es: 'Temblor de pantalla: no' },
  dmgOn: { he: 'מספרי נזק: מוצגים', en: 'Damage numbers: On', es: 'Números de daño: sí' },
  dmgOff: { he: 'מספרי נזק: מוסתרים', en: 'Damage numbers: Off', es: 'Números de daño: no' },
  cap: { he: 'הגבלת FPS: ', en: 'Frame rate limit: ', es: 'Límite de FPS: ' },
  capNone: { he: 'ללא', en: 'None', es: 'Sin límite' },
  aimOn: { he: 'סימן כוונה על הקרקע: מופעל', en: 'Aim mark on the ground: On', es: 'Marca de puntería en el suelo: sí' },
  aimOff: { he: 'סימן כוונה על הקרקע: כבוי', en: 'Aim mark on the ground: Off', es: 'Marca de puntería en el suelo: no' },
  centre: { he: 'מרכוז המצלמה', en: 'Centre camera', es: 'Centrar cámara' },
};
