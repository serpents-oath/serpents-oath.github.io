// BETA ONLINE: the special events' words (specialevents, Roy 19.11), English, Hebrew and Spanish. Hebrew is written without a
// gendered "you". {x} places are filled by fmt (js/online/gmcmd/strings.js).
import { L } from '../../text.js';

export const SX = {
  // the banner and the tracker (every special event; the headline is these two words in every build of the spec, translated
  // like every other line of the game)
  headline: L('אירוע מיוחד', 'SPECIAL EVENT', 'EVENTO ESPECIAL'),
  pinName: L('אירוע מיוחד · {n}', 'SPECIAL EVENT · {n}', 'EVENTO ESPECIAL · {n}'),
  near: L('ליד {p}', 'near {p}', 'cerca de {p}'),
  startsIn: L('מתחיל בעוד {t}', 'starts in {t}', 'empieza en {t}'),
  left: L('נשארו {t}', '{t} left', 'quedan {t}'),
  now: L('עכשיו!', 'now!', '¡ahora!'),
  onMap: L('המקום מסומן במפה.', 'The place is marked on the map.', 'El lugar está marcado en el mapa.'),
  chatAnnounce: L('אירוע מיוחד: {n} {w}, {s}. {m}', 'SPECIAL EVENT: {n} {w}, {s}. {m}', 'EVENTO ESPECIAL: {n} {w}, {s}. {m}'),
  chatAnnounceNoSite: L('אירוע מיוחד: {n}, {s}.', 'SPECIAL EVENT: {n}, {s}.', 'EVENTO ESPECIAL: {n}, {s}.'),
  chatRun: L('אירוע מיוחד: {n} התחיל!', 'SPECIAL EVENT: {n} has begun!', 'EVENTO ESPECIAL: ¡{n} ha comenzado!'),
  chatLate: L('אירוע מיוחד פעיל עכשיו: {n} {w}.', 'A SPECIAL EVENT is on right now: {n} {w}.', 'Hay un EVENTO ESPECIAL en marcha: {n} {w}.'),
  chatCancel: L('האירוע המיוחד ({n}) בוטל.', 'The special event ({n}) was cancelled.', 'El evento especial ({n}) fue cancelado.'),
  chatEnd: L('האירוע המיוחד ({n}) הסתיים.', 'The special event ({n}) is over.', 'El evento especial ({n}) ha terminado.'),
  reward: L('תגמול האירוע המיוחד: {a} דרכמות.', 'Special event reward: {a} drachmas.', 'Recompensa del evento especial: {a} dracmas.'),
  // the list window (/specialevent)
  title: L('אירועים מיוחדים', 'Special events', 'Eventos especiales'),
  sub: L('פעם ביום, בשעה אקראית · שעון {tz}', 'Once a day, at a random hour · {tz} time', 'Una vez al día, a una hora al azar · hora de {tz}'),
  close: L('סגירה', 'Close', 'Cerrar'),
  loading: L('טוען…', 'Loading…', 'Cargando…'),
  notInstalled: L('חלק השרת של האירועים המיוחדים (המיגרציה 20261225100000_special_events.sql) עוד לא הותקן.',
    'The server part of the special events (migration 20261225100000_special_events.sql) is not installed yet.',
    'La parte del servidor de los eventos especiales (migración 20261225100000_special_events.sql) aún no está instalada.'),
  stIdle: L('לא פעיל', 'Idle', 'Inactivo'),
  stScheduled: L('מתוזמן להיום ב-{t}', 'Scheduled today at {t}', 'Programado hoy a las {t}'),
  stAnnounced: L('הוכרז · מתחיל בעוד {t}', 'Announced · starts in {t}', 'Anunciado · empieza en {t}'),
  stRunning: L('רץ עכשיו · נשארו {t}', 'Running · {t} left', 'En marcha · quedan {t}'),
  stMissed: L('היום לא יצא לפועל', 'Did not run today', 'Hoy no se celebró'),
  stDone: L('רץ היום', 'Ran today', 'Celebrado hoy'),
  stOff: L('היומי כבוי', 'Daily is off', 'Diario desactivado'),
  last: L('פעם אחרונה: {t} ({o})', 'Last run: {t} ({o})', 'Última vez: {t} ({o})'),
  never: L('עוד לא רץ', 'Never ran yet', 'Aún no se ha celebrado'),
  daily: L('יומי', 'Daily', 'Diario'),
  dailyOn: L('פעיל', 'on', 'sí'), dailyOff: L('כבוי', 'off', 'no'),
  start: L('להתחיל עכשיו', 'Start now', 'Empezar ahora'),
  cancel: L('לבטל', 'Cancel', 'Cancelar'),
  stop: L('לעצור', 'Stop', 'Detener'),
  refresh: L('רענון', 'Refresh', 'Actualizar'),
  unknownHere: L('האירוע הזה לא מוכר לגרסה הזאת של המשחק.', 'This build of the game does not know this event.', 'Esta versión del juego no conoce este evento.'),
  lead: L('הכרזה {l} לפני · משך {r}', 'Announced {l} ahead · lasts {r}', 'Se anuncia {l} antes · dura {r}'),
  outcome: { caught: L('נתפס', 'caught', 'atrapada'), egg: L('ביצת זהב', 'golden egg', 'huevo de oro'), cancelled: L('בוטל', 'cancelled', 'cancelado'), none: L('הסתיים', 'ended', 'terminado') },
  src: { gm: L('ידני', 'by hand', 'manual'), daily: L('יומי', 'daily', 'diario') },
  // the command's answers in the chat
  aStarted: L('האירוע המיוחד {n} הוכרז: מתחיל בעוד {t}.', 'Special event {n} announced: it starts in {t}.', 'Evento especial {n} anunciado: empieza en {t}.'),
  aAlready: L('האירוע המיוחד {n} כבר פעיל (לא התחיל שוב).', 'Special event {n} is already live (not started again).', 'El evento especial {n} ya está en marcha (no se inició de nuevo).'),
  aCancelled: L('האירוע המיוחד {n} בוטל.', 'Special event {n} cancelled.', 'Evento especial {n} cancelado.'),
  aNothing: L('אין אירוע מיוחד פעיל לבטל.', 'No special event is live to cancel.', 'No hay ningún evento especial en marcha que cancelar.'),
  aDaily: L('{n}: היומי {s}.', '{n}: daily is {s}.', '{n}: el diario está en {s}.'),
  aStatus: L('אירועים מיוחדים: {list}', 'Special events: {list}', 'Eventos especiales: {list}'),
};
export const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] != null ? o[k] : ''));
// m:ss of a count of ms (0:00 at or past the end)
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// a length of seconds in words short enough for a row: 45 s, 5 min, 2 h
export const span = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 360) / 10} h`);
