// BETA ONLINE: ANTICHEAT, what the pages show of the ban policy (server/supabase/migrations/20261110160000_anticheat_ban_policy.sql;
// which flag kinds ban, alert or are only logged: 20261110180000_anticheat_rules.sql, online_config 'anticheat' -> 'rules').
// The server sends three events (realtime.send; no player can write these topics):
//   chat:global          'ac_ban'   {n: name, k: offence kind, min: null | minutes}   every page: the game-wide line
//   player:<me>          'ac_ban'   {k, min}                                          my own account was banned: out of the world
//   player:<me>          'ac_alert' {n, k, sev, src, ban, min, detail}                 I am a GM: an alert
// Each page writes them in its own language (Hebrew, English, Spanish), with a friendly name for each offence kind.
import { L } from '../text.js';
import { t } from '../i18n.js';

// the offence kinds (private.anticheat_flags.kind) as players read them
export const OFFENCE = {
  item_unknown: L('חפץ שלא קיים במשחק', 'an item that does not exist in the game', 'un objeto que no existe en el juego'),
  item_count: L('כמות חפצים בלתי אפשרית', 'an impossible item count', 'una cantidad de objetos imposible'),
  item_rate: L('צבירת חפצים מהירה מדי', 'gaining items impossibly fast', 'obtener objetos demasiado rápido'),
  quest_item_excess: L('יותר מדי חפצי משימה', 'too many quest items', 'demasiados objetos de misión'),
  kit_rate: L('צבירת נשק וציוד מהירה מדי', 'gaining weapons and gear impossibly fast', 'obtener armas y equipo demasiado rápido'),
  equip_level: L('ציוד מעל הרמה', 'wearing gear above their level', 'usar equipo por encima de su nivel'),
  exp_blatant: L('ניסיון (EXP) מזויף', 'forged experience (EXP)', 'experiencia (EXP) falsificada'),
  drachma_held: L('דרכמות מזויפות', 'forged drachmas', 'dracmas falsificadas'),
  vacuum: L('משיכת כל המפלצות אליו (כמה שחקנים ראו)', 'pulling all the monsters to themselves (seen by several players)', 'atraer a todos los monstruos hacia sí (visto por varios jugadores)'),
  witness_vacuum: L('משיכת מפלצות (דיווח שחקן)', 'pulling monsters (a player\'s report)', 'atraer monstruos (aviso de un jugador)'),
  witness_vacuum_confirmed: L('משיכת מפלצות (כמה שחקנים)', 'pulling monsters (several players)', 'atraer monstruos (varios jugadores)'),
  exp_rate: L('קצב ניסיון (EXP) חריג', 'an abnormal experience (EXP) rate', 'un ritmo de experiencia (EXP) anómalo'),
  carry_level: L('נשק או ציוד מעל הרמה בתיק', 'a weapon or gear above their level in the satchel', 'un arma o equipo por encima de su nivel en la bolsa'),
  pos_jump: L('קפיצת מיקום בין שמירות', 'a position jump between saves', 'un salto de posición entre guardados'),
  pos_jump_many: L('הרבה קפיצות מיקום', 'many position jumps', 'muchos saltos de posición'),
  witness_speed: L('מהירות תנועה חריגה (דיווח שחקן)', 'abnormal movement speed (a player\'s report)', 'velocidad de movimiento anómala (aviso de un jugador)'),
  witness_speed_confirmed: L('מהירות תנועה חריגה (כמה שחקנים)', 'abnormal movement speed (several players)', 'velocidad de movimiento anómala (varios jugadores)'),
  client_integrity: L('קובצי משחק ששונו', 'modified game files', 'archivos del juego modificados'),
  client_devtools: L('כלי מפתחים פתוחים', 'developer tools open', 'herramientas de desarrollo abiertas'),
  client_debugger: L('דיבאגר', 'a debugger', 'un depurador'),
  client_other: L('דיווח של המשחק', 'a report from the game', 'un aviso del juego'),
};
const ABNORMAL = L('פעילות חריגה', 'abnormal activity', 'actividad anómala');
export const offenceName = (k) => t(OFFENCE[k] || ABNORMAL);
const clean = (s) => String(s ?? '?').replace(/[\u0000-\u001f‪-‮⁦-⁩]/g, '').slice(0, 40); // (a name never reorders the line around it)

export const AC_TEXT = {
  // Roy 31.10: "a message to the whole game that player "name" committed offence "X" according to the suspicions, and will be banned until further notice"
  ban: (n, x, min) => min
    ? L(`השחקן "${n}" ביצע עבירה "${x}" לפי החשדות, ויורחק ל-${min} דקות.`, `Player "${n}" committed the offence "${x}", according to the suspicions, and is banned for ${min} minutes.`, `El jugador "${n}" cometió la infracción "${x}", según las sospechas, y queda expulsado durante ${min} minutos.`)
    : L(`השחקן "${n}" ביצע עבירה "${x}" לפי החשדות, ויורחק עד להודעה חדשה.`, `Player "${n}" committed the offence "${x}", according to the suspicions, and is banned until further notice.`, `El jugador "${n}" cometió la infracción "${x}", según las sospechas, y queda expulsado hasta nuevo aviso.`),
  me: (x) => L(`החשבון הורחק מהעולם המקוון עד להודעה חדשה (${x}). ההתקדמות שלך שמורה. אם זו טעות, כדאי לפנות לצוות.`, `This account is banned from the online world until further notice (${x}). Your progress is saved. If this is a mistake, tell the team.`, `Esta cuenta queda expulsada del mundo en línea hasta nuevo aviso (${x}). Tu progreso está guardado. Si es un error, avisa al equipo.`),
  alert: (a) => {
    const x = offenceName(a.k), n = clean(a.n), sev = String(a.sev || ''), src = String(a.src || '');
    return a.ban
      ? L(`[GM] אנטי-צ'יט: "${n}" הורחק: ${x} (${sev}, ${src}). להסרה: /unban ${n}`, `[GM] Anticheat: "${n}" banned: ${x} (${sev}, ${src}). To lift: /unban ${n}`, `[GM] Antitrampas: "${n}" expulsado: ${x} (${sev}, ${src}). Para levantarlo: /unban ${n}`)
      : L(`[GM] אנטי-צ'יט, התראה בלבד: "${n}": ${x} (${sev}, ${src}). /flags low`, `[GM] Anticheat, alert only: "${n}": ${x} (${sev}, ${src}). /flags low`, `[GM] Antitrampas, solo aviso: "${n}": ${x} (${sev}, ${src}). /flags low`);
  },
};
export const banLine = (m) => t(AC_TEXT.ban(clean(m?.n), offenceName(m?.k), Number.isFinite(m?.min) && m.min > 0 ? Math.round(m.min) : null));
export const alertLine = (a) => t(AC_TEXT.alert(a || {}));

// the listeners (online/layer.js, once the chat is up). onBanned(text): my own account was banned (the layer leaves the world)
export function installAcNotice(chat, rt, { onBanned = () => {}, sfx = () => {} } = {}) {
  const offs = [
    rt.on('chat:global', (m, meta) => { if (meta.event === 'ac_ban' && !meta.signed && m?.n) chat.system(banLine(m), true); }),
    rt.on('player:' + rt.meId(), (m, meta) => {
      if (meta.signed) return;
      if (meta.event === 'ac_alert') { chat.system(alertLine(m), true); sfx('bell', 0.5); }
      else if (meta.event === 'ac_ban') { const text = t(AC_TEXT.me(offenceName(m?.k))); chat.system(text, true); onBanned(text); }
    }),
  ];
  return { dispose: () => offs.forEach((f) => f?.()) };
}
