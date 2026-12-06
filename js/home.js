// v31b (Roy 24.10, item 6) — the home screen the campaign opens on, and its save slots. Roy's pick (25.10): option 2,
// "Night Harbour", with option 1's game logo (the gold-leaf name, large and centred, the Hebrew name under it), no lighthouse,
// the whole scene one seamless loop, and the hour of the computer's clock (homescene.js: the game's own day phases).
// A quiet rail on the reading side: Continue (a card with the newest save and its picture), New Game (a separate outlined
// line with how many slots are used), Settings (the game's own settings window, main.js togglePause in 'home' mode) and
// Quit (the desktop app only). Continue slides in the save drawer (one row a save, newest first); New Game starts in a free
// slot, or, with all three slots full, the same drawer in red asks which save to delete, then a plaque asks once more,
// saying it cannot be undone, and the delete button must be held for two seconds. Saves carry no letters (Roy).
// Keys: arrows move, Enter / Space choose (hold to delete), Esc goes back; the mouse and touch work on everything.
// ?hour=0..24 forces the hour (tests, screenshots).
// Roy 06.12 (second pass): the tiers float free over a blurred, dimmed scene (no plates); the Choose button (.dgo) appears inside the picked tier only after a pick.
// Roy 03.12 (campaign difficulty, campdiff.js): New Game and a save with no tier yet open the selector (four cards, then a confirm: BACK /
// CONFIRM & BEGIN) before anything starts; every save card shows its tier (colour strip, crest, name, familiar label, a lock). The choice is
// written by opts.chooseDifficulty (save.js) and only then does the game start. Online never shows any of it.
// Roy 05.12 (no levels in the campaign, campttk.js): a save card shows no level any more (its chapter, place and time stay).
// Roy 20.11 (the new logo): the name is now the gold logotype (js/logodata.js, an inlined picture) in the lettered name's place.
import { drawTitleArt, ART_H } from './titleart.js';
import { PLACES, HALF } from './terrain.js';
import { LANG } from './i18n.js';
import { LOGOTYPE, LOGOTYPE_W, LOGOTYPE_H } from './logodata.js';
import { createScene, renderV, LOOP, SCENE_W, SCENE_H } from './homescene.js';
import { errorText } from './online/messages.js';
import { cleanInvite } from './online/client.js';
import { USERNAME } from './online/names.js';
import { LEGAL, legalFill } from './online/legal.js';
import { TIER_IDS, TIERS, WARNING, LEGACY_COPY, stateOf } from './campdiff.js'; // Roy 03.12: the campaign's four difficulties (selector, save-card tier)

const STAGE_W = 1280, STAGE_H = 720, HOLD_MS = 2000;
const S = {
  continue: ['להמשיך', 'Continue'],
  newGame: ['משחק חדש', 'New Game'],
  newSub: ['מתחילים מההתחלה, באליאה', 'Begin from the start, in Elaia'],
  newFirst: ['השבועה מתחילה באליאה', 'The oath begins in Elaia'],
  settings: ['הגדרות', 'Settings', 'Ajustes'],
  quit: ['יציאה', 'Quit', 'Salir'],
  pickTitle: ['בחירת שמירה', 'Choose a save'],
  pickSub: ['מאיזו שמירה ממשיכים?', 'Which journey goes on?'],
  fullTitle: ['כל שלוש השמירות תפוסות', 'All three save slots are full'],
  fullSub: ['כדי להתחיל משחק חדש, צריך לבחור שמירה אחת למחיקה.', 'To begin a new game, choose one save to delete.'],
  confirmTitle: ['למחוק את השמירה?', 'Delete this save?'],
  confirmBody: ['אי אפשר לבטל את זה: השמירה תימחק לתמיד, ואי אפשר יהיה להחזיר אותה.', 'This cannot be undone. The save will be gone for good and cannot be brought back.'],
  confirmThen: ['במקומה יתחיל משחק חדש.', 'A new game will begin in its place.'],
  delForever: ['למחוק לתמיד', 'Delete forever'],
  keep: ['לא, להשאיר', 'No, keep it'],
  back: ['חזרה', 'Back'],
  move: ['מעבר', 'Move'],
  del: ['מחיקה', 'Delete'],
  play: ['לשחק', 'Play'],
  lv: ['רמה', 'Lv'],
  latest: ['האחרונה', 'Latest'],
  loading: ['טוענים את ההתקדמות…', 'Loading your progress…'],
  sync: ['ההתקדמות נשמרת בחשבון Claude שלך', 'Progress saves to your Claude account'],
  syncLocal: ['ההתקדמות נשמרת בדפדפן הזה', 'Progress saves in this browser'],
  gameName: ['שבועת הנחש', "The Serpent's Oath", 'El Juramento de la Serpiente'],
  hold: ['להחזיק כדי למחוק', 'Hold to delete'],
  // Roy 03.12: the difficulty selector and the save card's tier
  dTitle: ['בחרו את הקושי שלכם', 'Choose your difficulty'],
  dSubNew: ['באיזו רמה תיפתח האגדה? אפשר להחליף כרטיס עד שמאשרים.', 'How hard will the legend be? Switch cards freely until you confirm.'],
  dMore: ['פרטים', 'Details'],
  dChoose: ['לבחור', 'Choose'], dPick: ['בחרו כרטיס', 'Pick a card'], dRec: ['מומלץ', 'Recommended'], dSel: ['נבחר', 'Selected'],
  dBeginQ: ['להתחיל את המסע ברמת', 'Begin your journey on'], dContQ: ['להמשיך את המסע ברמת', 'Continue your journey on'],
  dCannot: ['אי אפשר לשנות את הקושי לשמירה הזאת.', 'Difficulty cannot be changed for this save.'],
  dGo: ['לאשר ולהתחיל', 'CONFIRM & BEGIN'], dGoCont: ['לאשר ולהמשיך', 'CONFIRM & CONTINUE'], dBack: ['חזרה', 'BACK'],
  dErr: ['לא הצלחנו לשמור את הבחירה, ושום דבר לא התחיל. אפשר לנסות שוב.', 'Your choice could not be saved, so nothing was started. You can try again.'],
  dNone: ['הקושי לא נבחר', 'DIFFICULTY NOT SELECTED'], dNoneSub: ['נבחר בכניסה', 'Chosen when you enter'], dBad: ['נדרש שחזור', 'DIFFICULTY DATA DAMAGED'],
  dBadMsg: ['נתוני הקושי של השמירה הזאת פגומים, ואין עותק אמין לשחזר ממנו. המשחק לא יתחיל כדי לא לשנות את הבחירה. פנו לתמיכה.', 'This save\'s difficulty data is damaged and there is no reliable copy to restore it from. The game will not start, so the choice is not changed. Contact support.'],
  dLocked: ['נעול לשמירה הזאת', 'Locked for this save'],
  dEnemy: ['נזק אויבים', 'Enemy damage'], dYours: ['הנזק שלך', 'Your damage'], dBossHp: ['חיי בוס', 'Boss health'], dBossDmg: ['נזק בוס', 'Boss damage'],
  dBossRate: ['מהירות התקפת בוס', 'Boss attack speed'], dBossRec: ['התאוששות בוס', 'Boss recovery'], dMech: ['מכניקות בוס', 'Boss mechanics'],
  mForgiving: ['סלחניות', 'Forgiving'], mCore: ['ליבה', 'Core'], mAdvanced: ['ליבה + מתקדמות', 'Core + advanced'], mExtreme: ['ליבה + מתקדמות + קיצוניות', 'Core + advanced + extreme'],
  holdNote: ['להחזיק את Enter או את הכפתור שתי שניות', 'Hold Enter or the button for two seconds'],
  delSave: ['מחיקת שמירה', 'Delete save'],
  // online mode (the launcher's BETA ONLINE; Roy 26.10): the same home, a sign-in in place of the saves
  onBadge: ['בטא אונליין', 'Beta online', 'Beta en línea'],
  onTitle: ['כניסה למשחק המקוון', 'Sign in to play online', 'Inicia sesión para jugar en línea'],
  onUser: ['שם משתמש', 'Username', 'Usuario'],
  onPass: ['סיסמה', 'Password', 'Contraseña'],
  onEnter: ['כניסה', 'Sign in', 'Entrar'],
  onNeed: ['צריך למלא שם משתמש וסיסמה', 'Enter a username and a password', 'Escribe un usuario y una contraseña'],
  onFoot: ['גרסת בטא: המשחק המקוון בבנייה', 'Beta: online play is being built', 'Beta: el juego en línea está en construcción'],
  onRegTitle: ['יצירת חשבון', 'Create an account', 'Crear una cuenta'],
  onInvite: ['קוד הזמנה', 'Invitation code', 'Código de invitación'],
  onInviteHint: ['8 אותיות וספרות', '8 letters and digits', '8 letras y cifras'],
  onNeedInvite: ['צריך למלא קוד הזמנה', 'Enter your invitation code', 'Escribe tu código de invitación'],
  onPass2: ['הסיסמה שוב', 'Password again', 'Repite la contraseña'],
  onCreate: ['ליצור חשבון', 'Create account', 'Crear cuenta'],
  onToReg: ['ליצור חשבון חדש', 'Create an account', 'Crear una cuenta'],
  onToIn: ['כבר יש חשבון? לכניסה', 'Have an account? Sign in', '¿Ya tienes cuenta? Entra'],
  onUserHint: [`${USERNAME.min}-${USERNAME.max} אותיות, ספרות או _`, `${USERNAME.min}-${USERNAME.max} letters, digits or _`, `${USERNAME.min}-${USERNAME.max} letras, cifras o _`],
  onBusyIn: ['נכנסים…', 'Signing in…', 'Entrando…'],
  onBusyReg: ['יוצרים את החשבון…', 'Creating the account…', 'Creando la cuenta…'],
  onRestoring: ['מתחברים לחשבון…', 'Connecting to your account…', 'Conectando con tu cuenta…'],
  onSigned: ['מחוברים בתור', 'Signed in as', 'Sesión de'],
  onMade: ['החשבון נוצר. ברוכים הבאים!', 'Your account is ready. Welcome!', 'Tu cuenta está lista. ¡Te damos la bienvenida!'],
  onChars: ['הדמויות שלך', 'Your characters', 'Tus personajes'],
  onCharsSoon: ['בחירת דמויות ויצירת דמות חדשה יגיעו בשלב הבא של הבטא.', 'Choosing and creating characters comes in the next step of the beta.'],
  onOut: ['יציאה מהחשבון', 'Sign out', 'Cerrar sesión'],
  onOutDone: ['היציאה מהחשבון הושלמה.', 'Signed out.', 'Sesión cerrada.'],
  // "finish your account" (Roy 30.10: age and the terms, for every account; the launcher asks the same on its first page)
  onFinTitle: ['השלמת החשבון', 'Finish your account', 'Completa tu cuenta'],
  onFinSub: ['כמה פרטים לפני שמשחקים: תאריך לידה, מגדר ואישור התנאים.', 'A few details before you play: your date of birth, gender and the terms.', 'Unos datos antes de jugar: fecha de nacimiento, género y los términos.'],
  onFinTerms: ['התנאים התעדכנו. צריך לקרוא ולאשר את הגרסה החדשה.', 'The terms were updated. Please read and accept the new version.', 'Los términos se actualizaron. Léelos y acepta la nueva versión.'],
  onBirth: ['תאריך לידה', 'Date of birth', 'Fecha de nacimiento'], onDay: ['יום', 'Day', 'Día'], onMonth: ['חודש', 'Month', 'Mes'], onYear: ['שנה', 'Year', 'Año'],
  onGender: ['מגדר', 'Gender', 'Género'], onGMale: ['זכר', 'Male', 'Hombre'], onGFemale: ['נקבה', 'Female', 'Mujer'], onGOther: ['אחר / מעדיפים לא לומר', 'Other / prefer not to say', 'Otro / prefiero no decirlo'],
  onAccept: [`אני בן/בת ${LEGAL.minAge} לפחות ומאשר/ת את תנאי השימוש ואת מדיניות הפרטיות`, `I am at least ${LEGAL.minAge} and I accept the Terms of Service and the Privacy Policy`, `Tengo al menos ${LEGAL.minAge} años y acepto los Términos del Servicio y la Política de Privacidad`],
  onRead: ['לקריאת התנאים', 'Read the terms', 'Leer los términos'], onHide: ['להסתיר את התנאים', 'Hide the terms', 'Ocultar los términos'],
  onFinGo: ['המשך', 'Continue', 'Continuar'], onBusyFin: ['שומרים…', 'Saving…', 'Guardando…'],
};
// (online mode, the launcher's BETA ONLINE: main.js passes opts.online from js/mode.js isOnline())
const tx = (k) => { const s = S[k] || [k, k]; return LANG === 'he' ? s[0] : (LANG === 'es' && s[2]) || s[1]; }; // ([he, en, es]: Spanish in online mode only)
const L2 = (he, en) => (LANG === 'he' ? he : en);
const t3 = (o) => (LANG === 'he' ? o.he : o.en); // ({he, en} text of the difficulty catalog)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// chapters by the story's ids (story.js CHAPTERS), with the names on their chapter cards
export const CHAPTER = {
  prologue: { n: 0, he: 'היום שבו השמש נעצרה', en: 'The Day the Sun Stood Still', panel: 0 },
  ch1: { n: 1, he: 'מקדש אתנה ללא פנים', en: 'The Temple of Faceless Athena', panel: 2 },
  ch2: { n: 2, he: 'דרך הגיבורים המתים', en: 'The Road of Dead Heroes', panel: 1 },
  ch3: { n: 3, he: 'ממלכת האדס', en: 'The Kingdom of Hades', panel: 4 },
  ch4: { n: 4, he: 'האי שאין ממנו חזרה', en: 'The Island of No Return', panel: 3 },
};
const REALM = { underworld: { he: 'השאול', en: 'The Underworld' }, isle: { he: 'האי שאין ממנו חזרה', en: 'The Island of No Return' }, ferry: { he: 'על הספינה', en: 'Aboard the ship' } };
// the place a save is at: a realm's own name, else the nearest named place on the land
export function areaOf(pos, realmId) {
  if (realmId && REALM[realmId]) return REALM[realmId];
  if (!Array.isArray(pos)) return null;
  let best = null, bd = Infinity;
  for (const p of Object.values(PLACES)) {
    if (p.kind === 'sea' || !p.name) continue;
    const x = p.x ?? p.u * HALF, z = p.z ?? p.v * HALF, d = Math.hypot(pos[0] - x, pos[1] - z);
    if (d < bd) { bd = d; best = p.name; }
  }
  return best ? { he: best.he, en: best.en } : null;
}
// what a slot's card shows, from its summary (main.js autosave writes it), or from the save itself (a save from before slots)
export function summaryOf(d) {
  const s = d.sum || {};
  const ch = s.ch || d.story?.ch || 'prologue';
  return { ch, lv: s.lv || d.hero?.level || 1, area: s.area || areaOf(d.pos), pt: d.pt || 0, t: d.t || 0 };
}
const chapLabel = (ch) => { const c = CHAPTER[ch] || CHAPTER.prologue; return c.n ? L2(`פרק ${c.n}`, `Chapter ${c.n}`) : L2('פרולוג', 'Prologue'); };
const chapName = (ch) => { const c = CHAPTER[ch] || CHAPTER.prologue; return L2(c.he, c.en); };
const fmtTime = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60; return L2(`${h}:${String(m).padStart(2, '0')} שע׳`, `${h}h ${String(m).padStart(2, '0')}m`); };
function fmtWhen(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 864e5), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (days <= 0) return L2(`היום, ${hm}`, `Today, ${hm}`);
  if (days === 1) return L2(`אתמול, ${hm}`, `Yesterday, ${hm}`);
  if (days < 7) return L2(`לפני ${days} ימים`, `${days} days ago`);
  try { return new Intl.DateTimeFormat(LANG === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(d); } catch { return d.toDateString(); }
}

// pixel icons on a 9x9 grid (the mock's), crisp squares in currentColor (the online screens use them too: js/online/sanctuary.js)
export const ICONS = {
  gear: ['..#.#.#..', '.#######.', '##.....##', '.#.###.#.', '##.#.#.##', '.#.###.#.', '##.....##', '.#######.', '..#.#.#..'],
  hourglass: ['#########', '.#.....#.', '..#...#..', '...#.#...', '....#....', '...#.#...', '..#.#.#..', '.#.###.#.', '#########'],
  pin: ['..#####..', '.##...##.', '##..#..##', '##.###.##', '##..#..##', '.##...##.', '..##.##..', '...###...', '....#....'],
  door: ['.#######.', '.#.....#.', '.#.....#.', '.#.....#.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '#########'],
  trash: ['...###...', '#########', '.#.....#.', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '.#.....#.', '..#####..'],
  plus: ['.........', '....#....', '....#....', '....#....', '.#######.', '....#....', '....#....', '....#....', '.........'],
  clock: ['..#####..', '.#.....#.', '#...#...#', '#...#...#', '#...###.#', '#.......#', '#.......#', '.#.....#.', '..#####..'],
  play: ['.#.......', '.##......', '.###.....', '.####....', '.#####...', '.####....', '.###.....', '.##......', '.#.......'],
  back: ['.........', '...#.....', '..##.....', '.#######.', '########.', '.#######.', '..##.....', '...#.....', '.........'],
  // Roy 03.12: the four tiers' crests (campaign difficulty) and the lock
  wreath: ['#.#...#.#', '##.#.#.##', '#.#...#.#', '#.......#', '##.....##', '.#.....#.', '.##...##.', '..#####..', '...###...'],
  shield: ['#########', '#.......#', '#.##.##.#', '#.#####.#', '#.#####.#', '.#.###.#.', '..#...#..', '...#.#...', '....#....'],
  flame: ['....#....', '...##....', '...###.#.', '..#####..', '.#######.', '.###.###.', '.##...##.', '.###.###.', '..#####..'],
  chains: ['....###..', '...###...', '..###....', '.######..', '...###...', '..##.....', '.##......', '.#.......', '#........'],
  lock: ['..#####..', '.#.....#.', '.#.....#.', '#########', '#########', '####.####', '####.####', '#########', '#########'],
  chev: ['.........', '.........', '.##...##.', '..##.##..', '...###...', '....#....', '.........', '.........', '.........'],
  warn: ['....#....', '...###...', '...#.#...', '..##.##..', '..#.#.#..', '.##.#.##.', '.#.....#.', '##..#..##', '#########'],
};
export function icon(name, px = 2) {
  let r = '';
  ICONS[name].forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }));
  return `<svg class="ic" viewBox="0 0 9 9" width="${9 * px}" height="${9 * px}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
export const hint = (keys, label) => `<span class="hint"><kbd>${keys}</kbd>${label}</span>`;

// online: opts.online (js/mode.js isOnline) and opts.auth (js/online/client.js: register, signIn, signOut, restore, signedIn)
// opts: loadSlots() -> [{n, data|null}], thumb(n) -> dataURL|null, deleteSlot(n), cloud() -> bool, onPlay(n, data), onNew(n),
// onSettings(returnFocus), canQuit, onQuit(), sfx(name, vol), busy() -> true while a window of the game is open over the home,
// veil() -> a promise: the screen faded out to black before onPlay / onNew (Roy 19.11),
// hour: a forced hour (else the computer's clock)
export function createHome(root, opts) {
  const el = document.createElement('div'); el.id = 'title'; el.className = 'home';
  el.innerHTML = `<div class="hwide" aria-hidden="true" hidden><canvas class="seaw"></canvas><div class="wsh l"></div><div class="wsh r"></div></div><div class="hstage" data-screen="loading"><canvas class="sea"></canvas><div class="val"></div><canvas class="frieze"></canvas><div class="shade"></div><div class="scene" role="presentation"></div></div>`;
  root.appendChild(el);
  const stage = el.querySelector('.hstage'), scene = el.querySelector('.scene');
  stage.style.setProperty('--home-logo', `url("${LOGOTYPE}")`); // (the glint over the logotype is cut to its shape: style.css .logo.art::after)
  // Roy 27.11 ("on the entry page there are blue areas at the sides; widen the landscape a bit to the sides"): a window wider
  // than 16:9 shows the seascape carried on at both sides (.hwide, behind the stage at the stage's scale: homescene.js pad), the
  // rail's shade carried on at the left; the stage itself (the rail, V, the logo) is where it was. 16:9 and narrower: as before.
  const wide = el.querySelector('.hwide'), seaW = el.querySelector('.seaw'), seaC = el.querySelector('.sea');
  let sea = null;
  const fit = () => {
    const k = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H), tf = `translate(-50%, -50%) scale(${k})`;
    stage.style.transform = tf;
    const want = innerWidth / k > STAGE_W + 1, pad = sea ? sea.setPad(want ? Math.ceil((innerWidth / k - STAGE_W) / 4) + 2 : 0) : 0;
    wide.hidden = !pad; wide.style.transform = tf; wide.style.width = `${STAGE_W + pad * 4}px`; wide.style.setProperty('--side', `${pad * 2}px`);
  };
  addEventListener('resize', fit); fit();

  // ---- the seascape at the hour of the clock (or ?hour=), V on the cliff lit by the same light
  const forced = Number.isFinite(opts.hour) ? opts.hour : null;
  const clockHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  let hour = forced ?? clockHour();
  sea = createScene(seaW, { hour }); fit();
  seaC.width = SCENE_W; seaC.height = SCENE_H; const seaX = seaC.getContext('2d');
  const drawSea = (t) => { sea.draw(t); seaX.drawImage(seaW, sea.pad, 0, SCENE_W, SCENE_H, 0, 0, SCENE_W, SCENE_H); }; // (the stage's own picture: the middle)
  const val = el.querySelector('.val');
  const putV = () => { const c = renderV(sea.palette); val.replaceChildren(c); stage.dataset.light = wide.dataset.light = sea.palette.dark ? 'dark' : 'light'; stage.style.setProperty('--hour', hour.toFixed(2)); };
  putV();
  // the tablet's lower frieze, faint, along the foot (one still frame of titleart.js)
  try { const art = drawTitleArt({ portrait: false }), fz = el.querySelector('.frieze'); fz.width = art.width; fz.height = 40; fz.getContext('2d').drawImage(art, 0, art.height - 40, art.width, 40, 0, 0, art.width, 40); } catch { /* */ }
  const still = matchMedia?.('(prefers-reduced-motion: reduce)').matches || opts.still;
  const t0 = performance.now(); let last = 0, lastClock = 0;
  const frame = (now) => {
    if (!el.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden || now - last < 33) return; last = now;
    if (forced == null && now - lastClock > 60000) { lastClock = now; const h = clockHour(); if (Math.abs(h - hour) > .01) { hour = h; sea.setHour(h); if (Math.floor(h * 4) !== Math.floor(+stage.style.getPropertyValue('--hour') * 4)) putV(); } }
    drawSea(still ? 7 : ((now - t0) / 1000 + 7) % LOOP);
  };
  drawSea(7); requestAnimationFrame(frame);
  // a picture for a save that has none (made on another device, or before pictures): its chapter's panel of the tablet
  let tabArt = null;
  const panelPic = (ch) => {
    const i = (CHAPTER[ch] || CHAPTER.prologue).panel, c = document.createElement('canvas'); c.width = 120; c.height = 64;
    try { tabArt ||= drawTitleArt({ portrait: false }); c.getContext('2d').drawImage(tabArt, [8, 132, 256][i % 3], [16, ART_H - 80][Math.floor(i / 3)], 120, 64, 0, 0, 120, 64); return c.toDataURL(); } catch { return ''; }
  };

  const st = { screen: 'loading', slots: [], del: null, cloud: false,
    on: { view: 'signin', busy: false, msg: '', kind: '', u: '', inv: '', fin: null, terms: false, code: true } }; // online: signin | register | restoring | finish | in
  const saves = () => st.slots.filter((s) => s.data).sort((a, b) => (b.data.t || 0) - (a.data.t || 0)); // newest first
  const pic = (s) => opts.thumb?.(s.n) || panelPic(summaryOf(s.data).ch);
  const areaTxt = (m) => (m.area ? L2(m.area.he, m.area.en) : '');

  // Roy 03.12: a save card's difficulty line, from the save's own saved field (never a tier that was not saved): the crest and name in the
  // tier's colour, its familiar label, a lock; a save with no tier yet shows a neutral "not selected" state, a damaged field its own
  const tierOf = (d) => { const q = stateOf(d); return q.state === 'ok' ? { st: 'ok', D: TIERS[q.id] } : { st: q.state }; };
  const tierLine = (q) => {
    if (q.st === 'ok') { const D = q.D; return `<span class="dtier" style="--ta:${D.accent};--ti:${D.ink};--tt:${D.trim}"><i class="dcrest">${icon(D.motif, 2)}</i><b class="dnm">${D.name}</b><span class="dlbl">${D.label}</span><span class="dlk">${icon('lock', 1)}${tx('dLocked')}</span></span>`; }
    return `<span class="dtier ${q.st === 'legacy' ? 'none' : 'bad'}"><i class="dcrest">${icon(q.st === 'legacy' ? 'shield' : 'warn', 2)}</i><b class="dnm">${tx(q.st === 'legacy' ? 'dNone' : 'dBad')}</b></span>`;
  };
  const row = (s, i, del) => {
    const m = summaryOf(s.data), q = tierOf(s.data);
    const tn = q.st === 'ok' ? `${q.D.name}, ${q.D.label}. ${tx('dLocked')}` : tx(q.st === 'legacy' ? 'dNone' : 'dBad');
    return `<button type="button" class="row" data-slot="${s.n}"${q.st === 'ok' ? ` style="--ta:${q.D.accent};--ti:${q.D.ink};--tt:${q.D.trim}"` : ''} data-tier="${q.st === 'ok' ? q.D.id : q.st === 'legacy' ? 'none' : 'bad'}" title="${esc(q.st === 'ok' ? `${q.D.name} (${q.D.label}): ${t3(q.D.tag)} ${tx('dLocked')}.` : '')}" aria-label="${esc(`${chapLabel(m.ch)}: ${chapName(m.ch)}. ${areaTxt(m)}. ${tx('lv')} ${m.lv}. ${fmtTime(m.pt)}. ${fmtWhen(m.t)}. ${tn}`)}">
      <span class="shot"><img src="${pic(s)}" alt=""></span>
      <span class="info"><span class="ch">${chapLabel(m.ch)}</span><span class="nm">${esc(chapName(m.ch))}</span>
      <span class="hmeta">${m.area ? `<span>${icon('pin')}${esc(areaTxt(m))}</span>` : ''}<span>${icon('hourglass')}<span class="num">${fmtTime(m.pt)}</span></span><span>${icon('clock')}${fmtWhen(m.t)}</span></span>${tierLine(q)}</span>
      ${i === 0 && !del ? `<span class="hbadge">${tx('latest')}</span>` : ''}<span class="go">${del ? icon('trash') + tx('del') : `<kbd>Enter</kbd>${tx('play')}`}</span></button>`;
  };

  function render() {
    stage.dataset.screen = st.screen;
    const list = saves();
    const logo = `<div class="head"><h1 class="logo art"><img src="${LOGOTYPE}" alt="The Serpent's Oath" width="${LOGOTYPE_W}" height="${LOGOTYPE_H}" draggable="false"></h1><div class="logo-he">${tx('gameName')}</div></div>`;
    if (st.screen === 'loading') { scene.innerHTML = `${logo}<div class="rail"><p class="wait">${tx('loading')}</p></div>`; return; }
    const s0 = list[0], m0 = s0 && summaryOf(s0.data), used = list.length;
    const cont = s0 ? `<button type="button" class="cont" data-a="continue"><kbd>Enter</kbd><span class="shot"><img src="${pic(s0)}" alt=""></span><span class="ci"><b>${tx('continue')}</b><span class="m">${chapLabel(m0.ch)}: ${esc(chapName(m0.ch))}</span><span class="m2">${esc(areaTxt(m0))}${m0.area ? ' · ' : ''}${tx('lv')} <span class="num">${m0.lv}</span> · ${fmtWhen(m0.t)}</span>${tierLine(tierOf(s0.data))}</span></button>` : '';
    // no saves: New Game takes Continue's place and its gold
    const neu = s0 ? `<button type="button" class="li newg" data-a="new">${icon('plus')}${tx('newGame')}<span class="s"><span class="num">${used} / 3</span> ${L2('שמירות', 'saves')}</span></button>`
      : `<button type="button" class="cont first" data-a="new"><kbd>Enter</kbd><span class="plus">${icon('plus', 4)}</span><span class="ci"><b>${tx('newGame')}</b><span class="m">${tx('newFirst')}</span></span></button>`;
    if (opts.online) { scene.innerHTML = `${logo}${onlineRail()}`; return; }
    let out = `${logo}<div class="rail">${cont}<div class="list">${neu}
      <button type="button" class="li" data-a="settings">${icon('gear')}${tx('settings')}</button>
      ${opts.canQuit ? `<button type="button" class="li" data-a="quit">${icon('door')}${tx('quit')}</button>` : ''}</div>
      <div class="foot"><i></i>${tx(st.cloud ? 'sync' : 'syncLocal')}</div></div>`;
    if (st.screen !== 'home' && !isDiff(st.screen)) {
      const del = st.screen !== 'continue';
      out += `<div class="drawer" role="dialog" aria-label="${del ? tx('fullTitle') : tx('pickTitle')}"><button type="button" class="bk" data-a="back">${icon('back')}<kbd>Esc</kbd>${tx('back')}</button>
        <h2>${del ? tx('fullTitle') : tx('pickTitle')}</h2><p class="sub">${del ? tx('fullSub') : tx('pickSub')}</p>${st.err ? `<p class="derr dt" role="alert">${esc(st.err)}</p>` : ''}
        <div class="rows">${list.map((s, i) => row(s, i, del)).join('')}</div>
        <div class="dfoot">${hint('↑↓', tx('move'))}${hint('Enter', del ? tx('del') : tx('play'))}${hint('Esc', tx('back'))}</div></div>`;
    }
    if (st.screen === 'confirm') {
      const s = st.slots.find((x) => x.n === st.del), m = summaryOf(s.data);
      out += `<div class="dim"></div><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="hconf-t" aria-describedby="hconf-d"><div class="top">${icon('warn')}${tx('delSave')}</div><div class="bd">
        <h3 id="hconf-t">${tx('confirmTitle')}</h3>
        <div class="hwho"><img src="${pic(s)}" alt=""><div><b>${chapLabel(m.ch)}: ${esc(chapName(m.ch))}</b><span>${esc(areaTxt(m))}${m.area ? ' · ' : ''}${tx('lv')} <span class="num">${m.lv}</span> · <span class="num">${fmtTime(m.pt)}</span> · ${fmtWhen(m.t)}</span></div></div>
        <p id="hconf-d"><strong>${tx('confirmBody')}</strong> ${tx('confirmThen')}</p>
        <div class="btns"><button type="button" class="mb keep" data-a="keep">${tx('keep')}</button><button type="button" class="mb hold" data-a="hold">${icon('trash')}<span>${tx('hold')}</span></button></div>
        <span class="hnote">${tx('holdNote')}</span></div></div>`;
    }
    if (isDiff(st.screen)) out += diffHTML();
    scene.innerHTML = out;
  }
  // ---- Roy 03.12: the difficulty selector (new game; a legacy save's one-time choice) and its confirmation
  const isDiff = (s) => s === 'diff' || s === 'diffok';
  const mechTx = (D) => tx({ forgiving: 'mForgiving', core: 'mCore', advanced: 'mAdvanced', extreme: 'mExtreme' }[D.profile]);
  const x2 = (v) => '\u00d7' + (Math.round(v * 100) / 100).toFixed(2);
  const goBtn = (D) => `<button type="button" class="dgo" data-a="dgo" style="--ta:${D.accent};--ti:${D.ink}">${goTxt(D)}</button>`;
  const diffCard = (D, sel) => {
    const m = D.mult, rows = [[tx('dEnemy'), x2(m.regIn)], [tx('dYours'), x2(m.out)], [tx('dBossHp'), x2(m.bossHp)], [tx('dBossDmg'), x2(m.bossIn)],
      [tx('dBossRate'), x2(m.rate)], [tx('dBossRec'), x2(m.rec)], [tx('dMech'), mechTx(D)]];
    return `<div class="dslot" data-tier="${D.id}"><button type="button" class="dcard${sel === D.id ? ' sel' : ''}" data-a="dpick" data-tier="${D.id}" aria-pressed="${sel === D.id}" style="--ta:${D.accent};--ti:${D.ink};--tt:${D.trim}"
      aria-label="${esc(`${D.name}, ${D.label}. ${t3(D.tag)} ${t3(D.desc)}`)}">
      <span class="dtop"><i class="dmotif">${icon(D.motif, 5)}</i>${D.recommended ? `<span class="drec">${tx('dRec')}</span>` : ''}</span>
      <b class="dname">${D.name}</b><span class="dfam">${D.label}</span><span class="dtag dt">${esc(t3(D.tag))}</span>
      <span class="ddesc dt">${esc(t3(D.desc))}</span>
      <span class="dmore" role="button" tabindex="0" aria-expanded="false" aria-label="${tx('dMore')}" title="${tx('dMore')}">${icon('chev', 2)}</span>
      <span class="dcmp">${rows.map(([k, v]) => `<span class="dr"><span class="dk dt">${k}</span><span class="dv num">${v}</span></span>`).join('')}</span>
      <span class="dwarn dt">${icon('lock', 1)}${esc(t3(WARNING))}</span></button>
      <div class="dact">${sel === D.id ? goBtn(D) : ''}</div></div>`;
  };
  const goTxt = (D) => `${tx('dChoose')} <b>${D.name}</b>`;
  // a pick only moves the selection state in place (no render: the window is not rebuilt, nothing flashes, nothing scrolls)
  function pickDiff(id) {
    st.dc.sel = id; const D = TIERS[id];
    scene.querySelector('.dscreen')?.classList.add('has');
    for (const c of scene.querySelectorAll('.dcard')) { const on = c.dataset.tier === id; c.classList.toggle('sel', on); c.setAttribute('aria-pressed', on); }
    // Roy 06.12: the Choose button lives INSIDE the picked tier's area (one .dgo, moved to the tier's slot, with a small rise-in)
    const slot = scene.querySelector(`.dslot[data-tier="${id}"] .dact`); if (!slot) return;
    let go = scene.querySelector('.dgo');
    if (go && slot.contains(go)) { go.innerHTML = goTxt(D); return; }
    go?.remove(); slot.innerHTML = goBtn(D);
  }
  function toggleMore(c) { const on = !c.classList.contains('open'); c.classList.toggle('open', on); c.querySelector('.dmore')?.setAttribute('aria-expanded', on); }
  function diffHTML() {
    const d = st.dc, D = d.sel ? TIERS[d.sel] : null, legacy = d.kind === 'legacy';
    let out = `<div class="dscreen${d.seen ? ' still' : ''}${D ? ' has' : ''}" role="dialog" aria-label="${tx('dTitle')}"><div class="dhead"><h2>${tx('dTitle')}</h2><p class="dt">${esc(legacy ? t3(LEGACY_COPY) : tx('dSubNew'))}</p></div>
      <div class="dcards">${TIER_IDS.map((id) => diffCard(TIERS[id], d.sel)).join('')}</div>
      <div class="dfoot2"><button type="button" class="bk" data-a="dback">${icon('back')}<kbd>Esc</kbd>${tx('back')}</button></div></div>`;
    d.seen = true;
    if (st.screen === 'diffok' && D) {
      out += `<div class="dim"></div><div class="modal dmodal" role="alertdialog" aria-modal="true" aria-labelledby="dconf-t" aria-describedby="dconf-d" style="--ta:${D.accent};--ti:${D.ink}">
        <div class="top">${icon('lock')}${tx('dLocked')}</div><div class="bd"><h3 id="dconf-t" class="dt">${tx(legacy ? 'dContQ' : 'dBeginQ')} <span class="dn">${D.name}</span>?</h3>
        <p id="dconf-d" class="dt"><strong>${tx('dCannot')}</strong></p>${d.err ? `<p class="derr dt" role="alert">${tx('dErr')}</p>` : ''}
        <div class="btns"><button type="button" class="mb keep" data-a="dno">${tx('dBack')}</button><button type="button" class="mb yes" data-a="dyes">${tx(legacy ? 'dGoCont' : 'dGo')}</button></div></div></div>`;
    }
    return out;
  }
  function startDiff(n, kind, sel = null) { st.dc = { n, kind, sel, err: false }; go('diff', '.dcard[data-tier=hero]'); }
  function commitDiff() {
    const d = st.dc; if (!d || !d.sel || st.leaving) return;
    const r = opts.chooseDifficulty?.(d.n, d.sel, d.kind);
    if (!r || !r.ok) { d.err = true; render(); focusAt(scene.querySelector('.mb.yes')); return; } // (nothing started; the choice stays, try again)
    const s = st.slots.find((x) => x.n === d.n); if (s && d.kind === 'legacy') s.data = r.data;
    return enterWorld(() => (d.kind === 'new' ? opts.onNew(d.n, r.rec) : opts.onPlay(d.n, r.data)));
  }

  // ---- online (BETA ONLINE): sign in, create an account, the signed-in placeholder for the character select (Phase C)
  function onlineRail() {
    const o = st.on;
    const msg = `<p class="omsg${o.kind ? ' ' + o.kind : ''}" role="status" aria-live="polite">${esc(o.msg)}</p>`;
    const badge = `<span class="obadge">${tx('onBadge')}</span>`;
    const list = `<div class="list"><button type="button" class="li" data-a="settings">${icon('gear')}${tx('settings')}</button>
        ${opts.canQuit ? `<button type="button" class="li" data-a="quit">${icon('door')}${tx('quit')}</button>` : ''}</div>`;
    const foot = `<div class="foot"><i></i>${tx('onFoot')}</div>`;
    let card;
    if (o.view === 'finish') return `<div class="rail online">${finishCard(msg, badge)}${foot}</div>`;
    if (o.view === 'restoring') card = `<div class="login"><div class="ohead">${badge}<b>${tx('onTitle')}</b></div><p class="omsg">${tx('onRestoring')}</p></div>`;
    else if (o.view === 'in') {
      const u = opts.auth?.user?.username || '';
      card = `<div class="login signed"><div class="ohead">${badge}<b>${tx('onChars')}</b></div>
        <p class="ohello">${tx('onSigned')} <bdi>${esc(u)}</bdi></p><p class="osoon">${tx('onCharsSoon')}</p>
        <button type="button" class="li enter" data-a="signout">${icon('door')}${tx('onOut')}</button>${msg}</div>`;
    } else {
      const reg = o.view === 'register';
      card = `<form class="login${reg ? ' reg' : ''}" novalidate autocomplete="on">
        <div class="ohead"><div class="orow">${badge}<button type="button" class="olink" data-a="${reg ? 'tosignin' : 'toreg'}">${tx(reg ? 'onToIn' : 'onToReg')}</button></div><b>${tx(reg ? 'onRegTitle' : 'onTitle')}</b></div>
        ${reg && o.code ? inviteField(o.inv) : ''}
        <label class="fld"><span>${tx('onUser')}${reg ? ` <i class="ohint">· ${tx('onUserHint')}</i>` : ''}</span><input class="in" name="username" type="text" autocomplete="username" spellcheck="false" autocapitalize="off" maxlength="32" dir="auto" value="${esc(o.u)}"></label>
        <label class="fld"><span>${tx('onPass')}</span><input class="in" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" maxlength="72" dir="auto"></label>
        ${reg ? `<label class="fld"><span>${tx('onPass2')}</span><input class="in" name="password2" type="password" autocomplete="new-password" maxlength="72" dir="auto"></label>` : ''}
        <button type="submit" class="li enter" data-a="login">${icon('play')}${tx(reg ? 'onCreate' : 'onEnter')}</button>${msg}</form>`;
      if (reg) return `<div class="rail online">${card}${foot}</div>`; // (no Settings / Quit while making an account: Esc goes back)
    }
    return `<div class="rail online">${card}${list}${foot}</div>`;
  }
  // the invitation code (BETA): 8 letters and digits, capitals, no spaces; left to right in every language
  const inviteField = (v) => `<label class="fld" data-f="invite"><span>${tx('onInvite')} <i class="ohint">· ${tx('onInviteHint')}</i></span><input class="in oinvite" name="invite" type="text" autocomplete="off" spellcheck="false" autocapitalize="characters" maxlength="16" dir="ltr" style="text-transform:uppercase;letter-spacing:.18em" value="${esc(v || '')}"></label>`;
  // "finish your account": the account may not play online until it has these (the server refuses it otherwise)
  // (Roy 20.11: no username is asked for here; an account with no profile gets its public name from the server)
  function finishCard(msg, badge) {
    const u = opts.auth?.user || {}, d = st.on.fin || {};
    const L3 = LANG === 'he' ? 'he' : LANG === 'es' ? 'es' : 'en';
    const [by, bm, bd] = String(u.birthDate || d.birth || '').split('-');
    const now = new Date().getFullYear(), lock = u.birthDate ? ' disabled' : '';
    const opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
    const months = Array.from({ length: 12 }, (_, i) => opt(String(i + 1).padStart(2, '0'), new Intl.DateTimeFormat(L3 === 'he' ? 'he-IL' : L3 === 'es' ? 'es-ES' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, i, 1))), bm)).join('');
    const days = Array.from({ length: 31 }, (_, i) => opt(String(i + 1).padStart(2, '0'), String(i + 1), bd)).join('');
    const years = Array.from({ length: now - 1899 }, (_, i) => opt(String(now - i), String(now - i), by)).join('');
    const g = u.gender || d.gender || '';
    const docs = st.on.terms ? `<div class="oterms" tabindex="0">${['terms', 'privacy'].map((k) => { const x = LEGAL.docs[k][L3]; return `<h4>${esc(x.title)}</h4><p>${esc(legalFill(x.intro))}</p>${x.sections.map(([h, ps]) => `<h5>${esc(h)}</h5>${ps.map((q) => `<p>${esc(legalFill(q))}</p>`).join('')}`).join('')}`; }).join('')}</div>` : '';
    return `<form class="login fin" novalidate autocomplete="off">
      <div class="ohead">${badge}<b>${tx('onFinTitle')}</b></div><p class="osoon">${tx(u.problem === 'TERMS_OUTDATED' ? 'onFinTerms' : 'onFinSub')}</p>
      ${u.needInvite ? inviteField(d.invite) : ''}
      <div class="fld" data-f="birth"><span>${tx('onBirth')}</span><div class="obirth">
        <select class="in" name="bd" aria-label="${tx('onDay')}"${lock}><option value="">${tx('onDay')}</option>${days}</select>
        <select class="in" name="bm" aria-label="${tx('onMonth')}"${lock}><option value="">${tx('onMonth')}</option>${months}</select>
        <select class="in" name="by" aria-label="${tx('onYear')}"${lock}><option value="">${tx('onYear')}</option>${years}</select></div></div>
      <label class="fld"><span>${tx('onGender')}</span><select class="in" name="gender"><option value=""></option>${opt('male', tx('onGMale'), g)}${opt('female', tx('onGFemale'), g)}${opt('other', tx('onGOther'), g)}</select></label>
      <div class="fld ocheck" data-f="terms"><label><input type="checkbox" name="terms"${d.terms ? ' checked' : ''}><span>${tx('onAccept')}</span></label>
        <button type="button" class="olink" data-a="terms">${tx(st.on.terms ? 'onHide' : 'onRead')}</button></div>${docs}
      <button type="submit" class="li enter" data-a="login">${icon('play')}${tx('onFinGo')}</button>${msg}
      <button type="button" class="olink oout" data-a="signout">${tx('onOut')}</button></form>`;
  }
  function finRead(f) {
    const v = (n) => f.elements[n]?.value || '';
    const u = opts.auth?.user || {};
    return { invite: cleanInvite(v('invite')), username: v('username').trim(), birth: u.birthDate || (v('by') && v('bm') && v('bd') ? `${v('by')}-${v('bm')}-${v('bd')}` : ''), gender: v('gender'), terms: !!f.elements.terms?.checked };
  }
  async function submitFinish(f) {
    const d = st.on.fin = finRead(f);
    const bad = (sel) => f.querySelector(sel)?.closest('.fld')?.classList.add('bad');
    for (const x of f.querySelectorAll('.fld.bad')) x.classList.remove('bad');
    let code = null;
    if (opts.auth?.user?.needInvite && !d.invite) { code = 'INVITE_REQUIRED'; bad('[name=invite]'); }
    else if (!d.birth) { code = 'BIRTH_DATE_INVALID'; bad('[name=bd]'); }
    else if (!d.gender) { code = 'GENDER_INVALID'; bad('[name=gender]'); }
    else if (!d.terms) { code = 'TERMS_REQUIRED'; bad('[name=terms]'); }
    if (code) { onlineMsg(errorText(code, LANG), 'err'); opts.sfx?.('ui', .5); return; }
    opts.sfx?.('ui'); st.on.busy = true;
    const btn = f.querySelector('[data-a=login]'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    onlineMsg(tx('onBusyFin'), '');
    try {
      const user = await opts.auth.completeProfile({ username: d.username, birthDate: d.birth, gender: d.gender, acceptTerms: d.terms, inviteCode: d.invite });
      if (!el.isConnected) return;
      if (user?.complete) onlineView('in'); else { st.on.busy = false; btn.disabled = false; onlineMsg(errorText(user?.problem || 'PROFILE_INCOMPLETE', LANG), 'err'); }
    } catch (e) {
      if (!el.isConnected) return;
      st.on.busy = false; btn.disabled = false; btn.removeAttribute('aria-busy');
      const c = e?.code || '';
      if (/^INVITE/.test(c)) bad('[name=invite]'); else if (/^USERNAME/.test(c)) bad('[name=username]'); else if (/BIRTH|TOO_YOUNG/.test(c)) bad('[name=bd]'); else if (/GENDER/.test(c)) bad('[name=gender]'); else if (/TERMS/.test(c)) bad('[name=terms]');
      onlineMsg(errorText(e, LANG), 'err'); opts.sfx?.('ui', .5);
    }
  }
  // signed in: straight on (the sanctuary: the character select), unless the account must be finished first
  const nextView = () => (opts.auth?.user && opts.auth.user.complete === false ? 'finish' : 'in');

  function onlineView(view, { msg = '', kind = '', focus } = {}) {
    if (view === 'in' && opts.onSignedIn) return finish(() => opts.onSignedIn({ msg, kind })); // Phase C: the sanctuary (js/online/sanctuary.js, via main.js)
    const f = scene.querySelector('form.login'); if (f?.username) st.on.u = f.username.value.trim(); if (f?.invite) st.on.inv = cleanInvite(f.invite.value);
    Object.assign(st.on, { view, msg, kind, busy: false }); render();
    focusAt(scene.querySelector(focus || (view === 'in' ? '[data-a=signout]' : view === 'restoring' ? '[data-a=settings]' : '.in:not([disabled])')));
  }
  // Roy 20.11 (the codes are off for now): "Create account" asks for the invitation code unless the server says sign-up
  // needs none (auth.inviteRequired(): legal_info.invite_required). st.on.code: the field is shown and must be filled in.
  function checkInvite() {
    opts.auth?.inviteRequired?.().then((need) => {
      if (!el.isConnected || st.on.code === need) return;
      st.on.code = need;
      if (st.on.view !== 'register' || st.on.busy) return;
      if (need) onlineView('register'); else scene.querySelector('form.login [data-f=invite]')?.remove(); // (what was typed in the other fields stays)
    }).catch(() => { /* the code is asked for as before */ });
  }
  function onlineMsg(text, kind) { st.on.msg = text; st.on.kind = kind; const m = scene.querySelector('.omsg'); if (m) { m.className = 'omsg' + (kind ? ' ' + kind : ''); m.textContent = text; } }
  async function submit() {
    const f = scene.querySelector('form.login'); if (!f || st.on.busy) return;
    if (st.on.view === 'finish') return submitFinish(f);
    const reg = st.on.view === 'register', u = f.username, p = f.password, p2 = f.password2 || null, inv = reg ? f.invite : null;
    const fields = [inv, u, p, p2].filter(Boolean), empty = fields.filter((i) => (i === inv ? !cleanInvite(i.value) : i === u ? !i.value.trim() : !i.value));
    for (const i of fields) i.closest('.fld').classList.toggle('bad', empty.includes(i));
    if (inv) st.on.inv = cleanInvite(inv.value);
    if (empty.length) { onlineMsg(tx(empty[0] === inv ? 'onNeedInvite' : 'onNeed'), 'err'); focusAt(empty[0]); opts.sfx?.('ui', .5); return; }
    if (reg && p.value !== p2.value) { p2.closest('.fld').classList.add('bad'); onlineMsg(errorText('PASSWORD_MISMATCH', LANG), 'err'); p2.value = ''; focusAt(p2); opts.sfx?.('ui', .5); return; }
    opts.sfx?.('ui');
    st.on.u = u.value.trim(); st.on.busy = true;
    const btn = f.querySelector('[data-a=login]'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    onlineMsg(tx(reg ? 'onBusyReg' : 'onBusyIn'), '');
    try {
      if (!opts.auth) throw Object.assign(new Error('NOT_CONFIGURED'), { code: 'NOT_CONFIGURED' });
      if (reg) await opts.auth.register(u.value, p.value, inv ? inv.value : ''); else await opts.auth.signIn(u.value, p.value);
      if (!el.isConnected) return;
      onlineView(nextView(), reg ? { msg: tx('onMade'), kind: 'ok' } : {});
    } catch (e) {
      if (!el.isConnected) return;
      st.on.busy = false; btn.disabled = false; btn.removeAttribute('aria-busy');
      onlineMsg(errorText(e, LANG), 'err'); opts.sfx?.('ui', .5);
      const c = e?.code || '';
      const bad = /^INVITE/.test(c) ? inv : /^USERNAME/.test(c) ? u : /^PASSWORD|BAD_CREDENTIALS/.test(c) ? p : null;
      if (bad) { bad.closest('.fld').classList.add('bad'); if (bad === p) { p.value = ''; if (p2) p2.value = ''; } focusAt(bad); } else if (!scene.contains(document.activeElement)) focusAt(btn); // (else the focus stays where it was: Enter tries again)
    }
  }
  async function signOut() {
    if (st.on.busy) return; st.on.busy = true;
    try { await opts.auth?.signOut(); } finally { if (el.isConnected) onlineView('signin', { msg: tx('onOutDone'), kind: 'ok' }); }
  }
  async function restoreSession() {
    if (!opts.auth?.signedIn?.()) return onlineView('signin', opts.notice ? { msg: tx(opts.notice.key), kind: opts.notice.kind } : {});
    onlineView('restoring');
    try {
      const user = await opts.auth.restore();
      if (!el.isConnected) return;
      if (user) onlineView(nextView()); else onlineView('signin', { msg: errorText('SESSION_EXPIRED', LANG), kind: 'err' });
    } catch (e) { if (el.isConnected) onlineView('signin', { msg: errorText(e, LANG), kind: 'err' }); }
  }

  // focus: the element that has it shows it (.focus), a mouse that moves takes it (a screen redrawn under a still pointer keeps the keyboard's)
  const SEL = '.cont, .li, .row, .mb, .bk, .in, .olink, .dcard, .dgo';
  const focusables = () => [...scene.querySelectorAll(st.screen === 'confirm' || st.screen === 'diffok' ? '.modal .mb' : st.screen === 'diff' ? '.dcard, .dgo:not([disabled]), .dfoot2 .bk' : st.screen === 'home' ? '.rail .cont, .rail .olink, .rail .in, .rail .li' : '.drawer .row')];
  const focusAt = (elm) => elm?.focus({ preventScroll: true });
  scene.addEventListener('focusin', (e) => { for (const b of scene.querySelectorAll('.focus')) b.classList.remove('focus'); const b = e.target.closest(SEL); if (b) b.classList.add('focus'); });
  scene.addEventListener('pointermove', (e) => { const b = e.target.closest(SEL); if (b && document.activeElement !== b && focusables().includes(b)) focusAt(b); });

  function go(screen, focusSel) { st.screen = screen; st.err = ''; render(); focusAt(focusSel ? scene.querySelector(focusSel) : focusables()[0]); }
  async function act(a, b) {
    if (st.leaving) return; // (Roy 19.11: fading out into the world)
    if (a === 'hold' || a === 'login') return; // (held, not clicked: see below; login: the form's submit)
    if (a === 'toreg' || a === 'tosignin') { opts.sfx?.('ui'); if (a === 'toreg') checkInvite(); return onlineView(a === 'toreg' ? 'register' : 'signin'); }
    if (a === 'signout') { opts.sfx?.('ui'); return signOut(); }
    if (a === 'terms') { opts.sfx?.('ui'); const f = scene.querySelector('form.login.fin'); if (f) st.on.fin = finRead(f); st.on.terms = !st.on.terms; render(); return focusAt(scene.querySelector(st.on.terms ? '.oterms' : '[data-a=terms]')); }
    opts.sfx?.('ui');
    if (a === 'continue') return go('continue', '.row');
    if (a === 'dpick') { pickDiff(b.dataset.tier); return focusAt(b); } // (a preview only: nothing is written)
    if (a === 'dgo') { if (!st.dc.sel) return; st.dc.err = false; return go('diffok', '.mb.keep'); }
    if (a === 'dback') return back();
    if (a === 'dno') return go('diff', `.dcard[data-tier=${st.dc.sel}]`);
    if (a === 'dyes') return commitDiff();
    if (a === 'new') {
      const free = st.slots.find((s) => !s.data);
      if (free) return startDiff(free.n, 'new');
      return go('new', '.row');
    }
    if (a === 'settings') return opts.onSettings(() => focusAt(scene.querySelector('[data-a=settings]')));
    if (a === 'quit') return opts.onQuit();
    if (a === 'back') return back();
    if (a === 'keep') return go('new', `.row[data-slot="${st.del}"]`);
    if (b?.classList.contains('row')) {
      const n = +b.dataset.slot, s = st.slots.find((x) => x.n === n);
      if (st.screen === 'continue') {
        const q = stateOf(s.data).state;
        if (q === 'legacy') return startDiff(n, 'legacy'); // (a save from before the difficulties: the one-time choice, before anything runs)
        if (q === 'corrupt') { st.err = tx('dBadMsg'); render(); return focusAt(scene.querySelector(`.row[data-slot="${n}"]`)); } // (a damaged field is never a fresh choice: the game does not start)
        return enterWorld(() => opts.onPlay(n, s.data));
      }
      st.del = n; return go('confirm', '.mb.keep');
    }
  }
  // the delete button fills while it is held (the pointer, or Enter / Space on it); let go early and nothing happens
  let hold = null, holdT0 = 0;
  async function holdDone() { clearTimeout(hold); hold = null; const n = st.del; if (!n || st.killing) return; st.killing = true; opts.sfx?.('hit_blade'); await opts.deleteSlot(n); const sl = st.slots.find((x) => x.n === n); if (sl) sl.data = null; st.killing = false; startDiff(n, 'new'); }
  function holdStart() {
    const b = scene.querySelector('.mb.hold'); if (!b || hold || st.killing) return;
    b.classList.add('holding'); b.style.setProperty('--hold', HOLD_MS + 'ms');
    holdT0 = performance.now(); hold = setTimeout(holdDone, HOLD_MS);
  }
  // let go: held the whole time (the timer may simply be late on a busy machine) deletes, anything shorter cancels
  function holdCancel() { if (!hold) return; clearTimeout(hold); hold = null; scene.querySelector('.mb.hold')?.classList.remove('holding'); }
  function holdStop() { if (!hold) return; if (performance.now() - holdT0 >= HOLD_MS) return holdDone(); holdCancel(); }
  scene.addEventListener('pointerdown', (e) => { if (e.target.closest('.mb.hold')) { e.preventDefault(); focusAt(e.target.closest('.mb.hold')); holdStart(); } });
  addEventListener('pointerup', holdStop); scene.addEventListener('pointerleave', holdCancel); scene.addEventListener('pointercancel', holdCancel);
  function back() {
    holdCancel();
    if (st.screen === 'diffok') return go('diff', `.dcard[data-tier=${st.dc.sel}]`);
    if (st.screen === 'diff') { const n = st.dc.n, was = st.dc.kind; return was === 'legacy' ? go('continue', `.row[data-slot="${n}"]`) : go('home', '[data-a=new]'); } // (Back: no tier chosen, nothing written)
    if (st.screen === 'confirm') return go('new', `.row[data-slot="${st.del}"]`);
    if (st.screen === 'continue' || st.screen === 'new') { const was = st.screen; go('home', was === 'continue' ? '[data-a=continue]' : '[data-a=new]'); }
  }
  // Roy 19.11 (no loading screen: fade out, fade in): into the world, the home screen first fades out to black (opts.veil,
  // main.js); nothing on it answers meanwhile
  async function enterWorld(fn) { if (st.leaving) return; st.leaving = true; opts.sfx?.('enter_world', .8); /* Roy 03.12: the magical entering cue */ try { await opts.veil?.(); } finally { finish(fn); } }
  function finish(fn) { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('pointerup', holdStop); removeEventListener('resize', fit); el.remove(); fn(); }
  scene.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  scene.addEventListener('input', (e) => { e.target.closest('.fld')?.classList.remove('bad'); });
  scene.addEventListener('click', (e) => { const mo = e.target.closest('.dmore'); if (mo && scene.contains(mo)) { e.preventDefault(); e.stopPropagation(); return toggleMore(mo.closest('.dcard')); } const b = e.target.closest('button'); if (!b || !scene.contains(b)) return; act(b.dataset.a, b); });

  function onKey(e) {
    if (!el.isConnected || st.screen === 'loading') return;
    if (opts.busy?.()) return; // the settings, keys or how-to window is open over the home: it has the keys
    const list = focusables(); if (!list.length) return;
    const i = list.indexOf(document.activeElement), k = e.key;
    // a text field keeps its keys (letters, Space, Backspace, the side arrows); Enter signs in, up / down move, Esc leaves the field
    if (e.target.matches?.('input, select')) {
      e.stopPropagation();
      if (k === 'Enter') { e.preventDefault(); submit(); }
      else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); focusAt(list[(i + (k === 'ArrowDown' ? 1 : -1) + list.length) % list.length]); }
      else if (k === 'Escape') { e.preventDefault(); e.target.blur(); focusAt(scene.querySelector('[data-a=login]')); }
      return;
    }
    if ((k === 'Enter' || k === ' ') && document.activeElement?.classList?.contains('dmore')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) toggleMore(document.activeElement.closest('.dcard')); return; }
    let n = null;
    if (st.screen === 'confirm' || st.screen === 'diffok') { if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'Tab') n = i < 0 ? 0 : 1 - i; }
    else if (st.screen === 'diff') { if (k === 'ArrowRight' || k === 'ArrowDown') n = i + 1; else if (k === 'ArrowLeft' || k === 'ArrowUp') n = i - 1; } // (the four cards, then Choose, then Back)
    else if (k === 'ArrowDown') n = i + 1; else if (k === 'ArrowUp') n = i - 1;
    if (n != null) { e.preventDefault(); e.stopPropagation(); if (e.repeat && st.screen === 'confirm') return; holdCancel(); focusAt(list[(n + list.length) % list.length]); opts.sfx?.('ui', .5); return; }
    if (k === 'Escape' || k === 'Backspace') {
      e.preventDefault(); e.stopPropagation();
      if (st.screen !== 'home') { opts.sfx?.('ui'); back(); } else if (opts.online && st.on.view === 'register' && !st.on.busy) { opts.sfx?.('ui'); onlineView('signin'); }
      return;
    }
    if (k === 'Enter' || k === ' ') {
      e.preventDefault(); e.stopPropagation();
      const b = i >= 0 ? list[i] : list[0];
      if (b.dataset.a === 'hold') { if (!e.repeat) holdStart(); return; }
      if (b.dataset.a === 'login') { if (!e.repeat) submit(); return; }
      if (!e.repeat) act(b.dataset.a, b);
    }
  }
  function onKeyUp(e) { if (e.key === 'Enter' || e.key === ' ') holdStop(); }
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);

  (async () => {
    render();
    if (opts.online) { st.screen = 'home'; checkInvite(); return restoreSession(); }
    try { st.slots = await opts.loadSlots(); } catch (e) { console.warn('slots', e); st.slots = [1, 2, 3].map((n) => ({ n, data: null })); }
    try { st.cloud = !!(await opts.cloud?.()); } catch { /* */ }
    if (!el.isConnected) return;
    go('home', '.rail .cont');
  })();
  return { el, state: st, refresh: () => render(), setHour: (h) => { hour = h; sea.setHour(h); putV(); } };
}
