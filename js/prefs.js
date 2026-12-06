// General game settings (Roy 02.11: "add everything a game like this usually has in its settings, e.g. mouse speed, and an
// option to turn off the camera lock on the character, so the camera can be moved with the mouse by pushing it to the screen
// edges, like League of Legends. The default must be camera locked"). Kept in this browser (so_prefs), campaign and online,
// on the home screen's Settings and the game's alike. Every option here is read by the game itself:
//   camLock     the camera follows her (default). Off: in Mouse and keyboard mode the camera stays where it is and the mouse
//               at a screen edge pans it (main.js cameraInput / followTarget); the Centre camera key (` by default, keys.js
//               'camcentre') or the HUD's button brings it back onto her, held it keeps it there
//   camSpeed    how fast the edge pan goes and how big a step of the mouse wheel zooms (x0.25 ... x2.5)
//   zoomInvert  the mouse wheel zooms the other way round
//   cameraStyle 'hades' (default: soft critically damped follow, look-ahead, edge clamp; js/camhades.js) | 'classic' (the old follow, exact)
//   camLook     0..2 (1 default): how strongly the Hades camera leans toward the mouse cursor (0 off)
//   shake       the camera's shakes and jolts on heavy blows (main.js, where they are applied)
//   combatJuice 'full' (default) | 'low' | 'off': feel62 (Roy 09.11), the extra impact of her blows (the struck monster's recoil, the camera's
//               jolt / shake on a finisher, a crit, a charged or slam blow; js/combatfeel.js). The hit-stop and the step in are mechanics and stay
//   dmgNums     the numbers over the heads (damage dealt and taken, blocked); EXP, healing and level-ups still show
//   fx2d        the hand-drawn 2D effects over the skills (fx2d.js, Roy 06.11; ?fx2d=0/1 overrides it for one page)
//   aimHint     the small aim mark on the ground at the cursor while a skill key or a bow / staff is held (mouseaim.js)
//   hideUI      Roy 05.12: Settings > Display > Hide all UI: every HUD piece off (default off), only windows the player opens, dialogues,
//               subtitles, death screens and the Settings / pause menu show (hideui.js)
//   fpsCap      at most this many frames a second (0: Unlimited); the main loop skips frames over it. Roy 05.11: any whole
//               number from FPS_RANGE (30-360) the player sets (Settings > Display, fpsopts.js), not only the old 30/60/120
//   fpsCustom   the player's own limit, kept while the limit is switched to Unlimited (so switching back restores it)
//   vsync       vsync169 (Roy 14.11): the game's own V-Sync in launcher 1.7.7+ (vsync.js: at most the screen's refresh rate).
//               null until the player chooses: then the old launcher's choice (its gpu.json) stands; true / false once chosen
// Roy 05.11 (the controller pass, "it didn't work and wasn't realistic to use"), Settings > Controls > Controller:
//   padSens     the sticks' sensitivity (x0.5 ... x2): how quickly the walk and the aim reach full, the zoom speed (gamepad.js)
//   padInvY     the right stick's up and down the other way round (the aim's and the zoom's)
//   padRumble   the controller shakes on heavy blows taken and dealt (gamepad.js rumble)
//   padLayout   'standard' (A strike, B roll, RT ultimate) or 'triggers' (RT strike, A roll, B a skill, RB the ultimate)
//   aimAssist   'off' | 'low' | 'std': the gentle pull toward a foe in a narrow cone where she already faces or aims, for the
//               controller and Keyboard only (never Mouse and keyboard; aimassist.js). Standard by default
// Roy 06.11 (world visual upgrade brief, SerpentsOath_Instructions.md section 1.9):
//   movementV2  Movement V2 (js/movement.js, docs/movement/): her ground velocity and heading follow the stick through short accel / brake curves; ?mv2=0 / ?mv2=1 override it, no settings button (rollback)
//   worldVisualUpgrade  the new world assets (js/wvu/); on by default (Roy 07.11: finished, not a preview), no settings button; ?wvu=0 / ?wvu=1 override it (rollback)
// Roy 08.11 (mouse-only movement brief, docs/input/): controlMode is the MOVEMENT scheme of Mouse and keyboard mode, Settings > Controls:
//   controlMode 'wasd' (the legacy keys, as always) | 'mouse' (right-click to move, js/clickmove.js; WASD and the arrows no longer walk her;
//               Guard stays on its keyboard key, L). DEFAULT_CONTROL_MODE is the one constant to flip once Roy has tried it; ?mouse=1 / ?mouse=0 override it for one page
//   cityLevels  City-based monster levels, caves 12+, aggression by level, monsters +10% (js/cityprofile.js, docs/world-progression/): off = the old levels, sizes and sight rules. ?lvl51=0 / ?lvl51=1 override it for one page
//   monsterKnockback  Maple-style monster knockback (js/knockback.js, docs/knockback/): only a hit over the monster's threshold slides it back; bosses never move.
//               Off: every hit shoves a monster as before. ?kb=0 / ?kb=1 override it for one page, no settings button (the kill switch)
const KEY = 'so_prefs';
export const DEFAULT_CONTROL_MODE = 'wasd'; // <- flip to 'mouse' to make right-click-to-move the default for everyone without a stored choice
export const CONTROL_MODES = ['wasd']; // Roy 10.11: mouse movement retired; a stored 'mouse' (saved with any pref since v40) reads as 'wasd'
export const PREF_DEFAULTS = Object.freeze({ camLock: true, camSpeed: 1, zoomInvert: false, shake: true, cameraStyle: 'hades', camLook: 1, dmgNums: true, fx2d: true, fpsCap: 0, fpsCustom: 60, aimHint: true, hideUI: false,
  padSens: 1, padInvY: false, padRumble: true, padLayout: 'standard', aimAssist: 'std',
  worldVisualUpgrade: true, movementV2: true, monsterKnockback: true, cityLevels: true, controlMode: DEFAULT_CONTROL_MODE, combatJuice: 'full', vsync: null }); // Roy 06.11 world upgrade brief: the feature flag (js/wvu/flag.js; ?wvu=0 overrides), on by default since Roy 07.11
export const PAD_LAYOUTS = ['standard', 'triggers'];
export const AIM_ASSIST = ['off', 'low', 'std'];
export const JUICE_OPTS = ['full', 'low', 'off']; // feel62: combatJuice
export const SENS_RANGE = [.5, 2];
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
  if (k === 'padSens') return Number.isFinite(+v) ? Math.min(2, Math.max(.5, Math.round(+v * 20) / 20)) : d;
  if (k === 'padLayout') return ['standard', 'triggers'].includes(v) ? v : d;
  if (k === 'camLook') return Number.isFinite(+v) ? Math.min(2, Math.max(0, Math.round(+v * 20) / 20)) : d;
  if (k === 'cameraStyle') return v === 'classic' || v === 'hades' ? v : d;
  if (k === 'controlMode') return CONTROL_MODES.includes(v) ? v : d;
  if (k === 'aimAssist') return ['off', 'low', 'std'].includes(v) ? v : d;
  if (k === 'combatJuice') return JUICE_OPTS.includes(v) ? v : d;
  if (k === 'vsync') return typeof v === 'boolean' ? v : null; // (vsync169: null = not chosen in the game yet)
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
  styleHades: { he: 'סגנון מצלמה: היידס (חלק, מביט קדימה)', en: 'Camera style: Hades (smooth, looks ahead)', es: 'Estilo de cámara: Hades (suave, mira adelante)' },
  styleClassic: { he: 'סגנון מצלמה: קלאסי', en: 'Camera style: Classic', es: 'Estilo de cámara: clásico' },
  styleHelp: { he: 'היידס: המצלמה נגררת אחרי הדמות בעדינות, מקדימה מעט לכיוון ההליכה ולא חושפת את קצה העולם. קלאסי: ההתנהגות הישנה.', en: 'Hades: the camera trails your character softly, leans a little the way you walk and never shows past the edge of the world. Classic: the old behaviour.', es: 'Hades: la cámara sigue suavemente al personaje, se adelanta un poco hacia donde caminas y no muestra más allá del borde del mundo. Clásico: el comportamiento anterior.' },
  lookLbl: { he: 'הטיית מצלמה לעבר העכבר', en: 'Camera lean toward the cursor', es: 'Inclinación de cámara hacia el cursor' },
  lookHelp: { he: 'כמה המצלמה זזה לכיוון העכבר (0 = כבוי). במצב עכבר ומקלדת, בסגנון היידס.', en: 'How far the camera drifts toward the mouse cursor (0 = off). Mouse and keyboard mode, Hades style.', es: 'Cuánto se desplaza la cámara hacia el cursor (0 = apagado). Modo ratón y teclado, estilo Hades.' },
  speed: { he: 'מהירות', en: 'Speed', es: 'Velocidad' },
  speedFull: { he: 'מהירות מצלמה ועכבר', en: 'Camera and mouse speed', es: 'Velocidad de cámara y ratón' },
  speedHelp: { he: 'כמה מהר המצלמה זזה בקצות המסך, וכמה כל סיבוב של גלגלת העכבר מקרב.', en: 'How fast the camera pans at the screen edges, and how far each turn of the mouse wheel zooms.', es: 'Lo rápido que se mueve la cámara en los bordes y cuánto acerca cada giro de la rueda.' },
  invOn: { he: 'היפוך גלגלת הזום: מופעל', en: 'Invert zoom wheel: On', es: 'Invertir rueda de zoom: sí' },
  invOff: { he: 'היפוך גלגלת הזום: כבוי', en: 'Invert zoom wheel: Off', es: 'Invertir rueda de zoom: no' },
  shakeOn: { he: 'רעידות מסך: מופעלות', en: 'Screen shake: On', es: 'Temblor de pantalla: sí' },
  shakeOff: { he: 'רעידות מסך: כבויות', en: 'Screen shake: Off', es: 'Temblor de pantalla: no' },
  juice_full: { he: 'עוצמת מכות: מלאה', en: 'Hit impact: Full', es: 'Impacto de golpes: completo' },
  juice_low: { he: 'עוצמת מכות: מופחתת', en: 'Hit impact: Reduced', es: 'Impacto de golpes: reducido' },
  juice_off: { he: 'עוצמת מכות: כבויה', en: 'Hit impact: Off', es: 'Impacto de golpes: no' },
  dmgOn: { he: 'מספרי נזק: מוצגים', en: 'Damage numbers: On', es: 'Números de daño: sí' },
  dmgOff: { he: 'מספרי נזק: מוסתרים', en: 'Damage numbers: Off', es: 'Números de daño: no' },
  fx2dOn: { he: 'אפקטים מצוירים לכישורים: מופעלים', en: 'Hand-drawn skill effects: On', es: 'Efectos dibujados de habilidades: sí' },
  fx2dOff: { he: 'אפקטים מצוירים לכישורים: כבויים', en: 'Hand-drawn skill effects: Off', es: 'Efectos dibujados de habilidades: no' },
  cap: { he: 'הגבלת FPS: ', en: 'Frame rate limit: ', es: 'Límite de FPS: ' },
  capNone: { he: 'ללא', en: 'None', es: 'Sin límite' },
  aimOn: { he: 'סימן כוונה על הקרקע: מופעל', en: 'Aim mark on the ground: On', es: 'Marca de puntería en el suelo: sí' },
  aimOff: { he: 'סימן כוונה על הקרקע: כבוי', en: 'Aim mark on the ground: Off', es: 'Marca de puntería en el suelo: no' },
  hideOn: { he: 'הסתר את כל הממשק: מופעל', en: 'Hide all UI: On', es: 'Ocultar toda la interfaz: sí' },
  hideOff: { he: 'הסתר את כל הממשק: כבוי', en: 'Hide all UI: Off', es: 'Ocultar toda la interfaz: no' },
  centre: { he: 'מרכוז המצלמה', en: 'Centre camera', es: 'Centrar cámara' },
  // Roy 05.11: Settings > Controls > Controller
  pad: { he: 'שלט', en: 'Controller', es: 'Mando' },
  sens: { he: 'רגישות', en: 'Sensitivity', es: 'Sensibilidad' },
  sensFull: { he: 'רגישות הסטיקים', en: 'Stick sensitivity', es: 'Sensibilidad de los sticks' },
  sensHelp: { he: 'כמה מהר הסטיקים מגיעים למלוא התנועה, והזום והגלילה בחלונות.', en: 'How quickly the sticks reach full movement, and the zoom and window scrolling speed.', es: 'Lo rápido que los sticks llegan al máximo, y la velocidad del zoom y del desplazamiento en ventanas.' },
  invYOn: { he: 'היפוך ציר Y (סטיק ימני): מופעל', en: 'Invert Y (right stick): On', es: 'Invertir eje Y (stick derecho): sí' },
  invYOff: { he: 'היפוך ציר Y (סטיק ימני): כבוי', en: 'Invert Y (right stick): Off', es: 'Invertir eje Y (stick derecho): no' },
  rumbleOn: { he: 'רטט: מופעל', en: 'Vibration: On', es: 'Vibración: sí' },
  rumbleOff: { he: 'רטט: כבוי', en: 'Vibration: Off', es: 'Vibración: no' },
  layout: { he: 'פריסת כפתורים: ', en: 'Button layout: ', es: 'Distribución de botones: ' },
  layStandard: { he: 'רגילה (A מכה, B גלגול)', en: 'Standard (A strike, B roll)', es: 'Estándar (A golpe, B rodar)' },
  layTriggers: { he: 'הדקים (RT מכה, A גלגול)', en: 'Triggers (RT strike, A roll)', es: 'Gatillos (RT golpe, A rodar)' },
  assist: { he: 'סיוע בכיוון: ', en: 'Aim assist: ', es: 'Asistencia de puntería: ' },
  assistOff: { he: 'כבוי', en: 'Off', es: 'No' }, assistLow: { he: 'נמוך', en: 'Low', es: 'Baja' }, assistStd: { he: 'רגיל', en: 'Standard', es: 'Estándar' },
  assistHelp: { he: 'לשלט ולמקלדת בלבד: משיכה עדינה אל אויב בקונוס צר לכיוון שאליו את פונה. לא נועל ולא מסתובב לבד. בעכבר אין סיוע.', en: 'Controller and keyboard only: a gentle pull toward a foe in a narrow cone where you already face. It never locks on or turns you by itself. No assist with the mouse.', es: 'Solo mando y teclado: un leve tirón hacia un enemigo en un cono estrecho hacia donde ya miras. Nunca fija ni te gira por sí sola. Sin asistencia con ratón.' },
};
