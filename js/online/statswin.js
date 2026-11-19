// BETA ONLINE, Phase E: the stats window (ONLINE ONLY; O, the 'stats' action in keys.js, rebindable in the keyboard window).
// Each stat with its points and what they give now, + and - buttons (shift: 10 at a time), the unspent points, a preview of
// what changes ("Max HP 1,882 → 1,884"), and Confirm, which spends them on the server (stats.js spend -> rpc/allocate_stats).
// Points chosen but not confirmed are only a preview: nothing about the hero changes until the server says yes. - only takes
// back points not yet confirmed; confirmed ones come back only with the Water of Lethe (its button here, spec 3.10).
// JOBS (Roy's jobs spec 3.11): the page shown is the ACTIVE job's ("Stats – Warrior, level 87"); LUK has its row; the job's
// primary stat is marked gold and its secondary silver; the numbers shown are Power (StatPower; a mage's: spell power) and
// Evasion (against a monster of her level; the hover shows the level-gap table of spec 3.6); "Recommended" fills 75% primary,
// 17% secondary, the rest VIT. Like the skills window it never pauses the game (Roy: nothing pauses
// online), it is dragged by its head (winmgr.js) and opens centred (or where the player last dragged it, within 10 minutes,
// as every window does); Escape, O or the X close it.
// Its look is the skills window's (the dark plate, the gold title), from its own style block below.
// panels83 (Roy 11.11: "shrink it about 30%; show how strong the character is overall and its stats (speed, power...), and a
// section that sums up all the stats and describes the character's state, like MapleStory"): 30% narrower and tighter rows;
// on top the Combat Power box (one number, js/charsheet.js: her expected damage a second from the game's own maths) with her
// blow's damage range, attack rate, move speed and crit; "Details" opens the sum-up: every stat's total and where it comes
// from (level, gear, set, blessings, stat points), her health and mana now. Every control and key of before stays (each
// stat's long line, "Power for the Warrior...", is now its name's hover, as it was cut short before).
import { t, LANG } from '../i18n.js';
import { audio } from '../audio.js';
import { actionKey } from '../keys.js';
import { makeDraggable, frontmost } from '../winmgr.js';
import { STAT_KEYS, STATS, statEffect, FAST_RUN, JOB_STATS, evadeChance, recommendedAdd, normalSplitAdd } from './balance.js';
import { errorText } from './messages.js';
import { speedRating, critRating, WS } from '../weaponstats.js';
import { heroSheet } from '../charsheet.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });
export const SX = {
  title: L('תכונות', 'Stats'),
  unspent: L('נקודות פנויות', 'Unspent points'),
  perLevel: L('8 נקודות בכל רמה', '8 points every level'),
  confirm: L('אישור', 'Confirm'),
  clear: L('ניקוי', 'Clear'),
  close: L('סגירה', 'Close'),
  preview: L('מה ישתנה', 'What changes'),
  nothing: L('אפשר לחלק נקודות בכפתורי ה-+ (עם Shift: עשר בכל פעם), ואז לאשר.', 'Spend points with the + buttons (Shift: ten at a time), then confirm.'),
  none: L('אין נקודות פנויות. כל רמה מביאה 8.', 'No points to spend. Every level brings 8.'),
  saving: L('שומרים…', 'Saving…'),
  saved: L('הנקודות נשמרו.', 'Points saved.'),
  loading: L('קוראים את הדמות מהשרת…', 'Reading the character from the server…'),
  noChar: L('אין דמות מחוברת: אפשר לראות, אבל הנקודות לא יישמרו.', 'No character connected: the points can be previewed, not saved.'),
  noReset: L('נקודות שאושרו חוזרות רק עם מי הלתה.', 'Confirmed points come back only with the Water of Lethe.', 'Los puntos confirmados solo vuelven con el Agua del Lete.'),
  spellPower: L('עוצמת כישופים', 'Spell power', 'Poder de hechizos'),
  titleJob: L('תכונות – {job}, רמה {n}', 'Stats – {job}, level {n}', 'Atributos – {job}, nivel {n}'),
  primary: L('ראשי', 'primary', 'principal'), secondary: L('משני', 'secondary', 'secundario'),
  primaryTip: L('הסטאט הראשי של המקצוע: העוצמה של המכות והכישורים', "The job's primary stat: the power of blows and skills", 'El atributo principal de la clase: el poder de golpes y habilidades'),
  secondaryTip: L('הסטאט המשני: רבע מזה בעוצמה, והדרישה של הנשקים של המקצוע', "The secondary stat: a quarter of that in power, and what the job's weapons ask for", 'El atributo secundario: un cuarto de eso en poder, y lo que piden las armas de la clase'),
  now: L('עכשיו', 'Now', 'Ahora'),
  recommend: L('חלוקה מומלצת', 'Recommended', 'Recomendado'),
  recommendTip: L('75% לראשי, 17% למשני (מספיק לנשקים), השאר ל־VIT. רק מוסיף: אפשר לשנות לפני האישור.', '75% primary, 17% secondary (enough for weapons), the rest VIT. It only adds: change it before you confirm.', '75% principal, 17% secundario (suficiente para las armas), el resto VIT. Solo añade: puedes cambiarlo antes de confirmar.'),
  // (a jobless character, Roy r36: nothing places her points by itself; the button offers the normal split as a preview)
  recommendTipNoJob: L('כמו לוחם בלי מקצוע: רוב הנקודות ל־STR, 15% ל־DEX, השאר ל־VIT. רק תצוגה: שום דבר לא נשמר בלי אישור.', 'As a warrior without a job: most points to STR, 15% to DEX, the rest VIT. Only a preview: nothing is saved until you confirm.', 'Como un guerrero sin clase: casi todo a STR, 15% a DEX, el resto a VIT. Solo una vista previa: nada se guarda hasta confirmar.'),
  lethe: L('מי הלתה ({n})', 'Water of Lethe ({n})', 'Agua del Lete ({n})'),
  letheTip: L('לשכוח את כל הנקודות של הדף הזה ולחלק מחדש', 'Forget every point on this page and spend them again', 'Olvidar todos los puntos de esta página y repartirlos de nuevo'),
  evadeVs: L('התחמקות מול מפלצת: ', 'Evasion against a monster ', 'Esquiva contra un monstruo '),
  gap: { up20: L('20+ רמות מעלייך', '20+ levels above you', '20+ niveles por encima'), up10: L('10 מעלייך', '10 above', '10 por encima'), same: L('באותה רמה', 'of your level', 'de tu nivel'), d10: L('10 מתחתייך', '10 below', '10 por debajo'), d25: L('25 מתחתייך', '25 below', '25 por debajo'), d40: L('40 מתחתייך', '40 below', '40 por debajo'), d70: L('70 מתחתייך', '70 below', '70 por debajo') },
  max: L('מקסימום', 'max'),
  add: L('להוסיף נקודה', 'Add a point'), sub: L('להוריד נקודה', 'Take a point back'),
  fast: L('מעל 10% מהירות: ריצה עם הנשק מאחור', 'Over +10% speed: she runs with her weapon swept back'),
  // panels83: the Combat Power box and the details
  cp: L('עוצמת קרב', 'Combat Power', 'Poder de combate'),
  cpTip: L('כמה נזק היא עושה בשנייה, בממוצע: הנשק, העוצמה, מהירות ההתקפה והקריטי (הגבוה מבין מכות רגילות לכישורים). עולה עם כל תכונה, ציוד וברכה.',
    'Her expected damage a second: weapon, Power, attack speed and crits (the higher of basic blows and skills). It rises with every stat, piece of gear and blessing.',
    'Su daño esperado por segundo: arma, Poder, velocidad de ataque y críticos (lo mayor entre golpes básicos y habilidades). Sube con cada atributo, pieza y bendición.'),
  dmg: L('נזק מכה', 'Blow damage', 'Daño por golpe'),
  dmgSkill: L('נזק כישור', 'Skill damage', 'Daño de habilidad'),
  rate: L('קצב התקפה', 'Attack rate', 'Ritmo de ataque'),
  perSec: L('{n} מכות/ש׳', '{n} hits/s', '{n} golpes/s'),
  move: L('מהירות תנועה', 'Move speed', 'Velocidad'),
  critCh: L('סיכוי קריטי', 'Crit chance', 'Prob. crítica'),
  details: L('פירוט', 'Details', 'Detalles'),
  detailsTip: L('כל התכונות יחד, ומאיפה כל אחת באה', 'Every stat summed up, and where each comes from', 'Todos los atributos sumados, y de dónde viene cada uno'),
  state: L('מצב', 'State', 'Estado'),
  hpNow: L('חיים', 'Health', 'Vida'), mpNow: L('מאנה', 'Mana', 'Maná'),
  capped: L('מקסימום', 'capped', 'máximo'),
  src: { level: L('רמה', 'Level', 'Nivel'), weapon: L('נשק', 'Weapon', 'Arma'), gear: L('ציוד', 'Gear', 'Equipo'), set: L('סט', 'Set', 'Conjunto'), buff: L('ברכות', 'Blessings', 'Bendiciones'), points: L('נקודות', 'Points', 'Puntos') },
  row: {
    power: L('עוצמה', 'Power', 'Poder'), maxHp: L('חיים מרביים', 'Max HP', 'Vida máx.'), maxMp: L('מאנה מרבית', 'Max Mana', 'Maná máx.'),
    guard: L('הגנה', 'Guard', 'Defensa'), crit: L('סיכוי קריטי', 'Crit chance', 'Prob. crítica'), critDmg: L('נזק קריטי', 'Crit damage', 'Daño crítico'),
    atkSpeed: L('מהירות התקפה', 'Attack speed', 'Vel. de ataque'), move: L('מהירות תנועה', 'Move speed', 'Velocidad'), block: L('חסימה', 'Block', 'Bloqueo'),
    lifesteal: L('גניבת חיים', 'Lifesteal', 'Robo de vida'), hpRegen: L('התחדשות חיים', 'HP regen', 'Regen. de vida'), mpRegen: L('התחדשות מאנה', 'Mana regen', 'Regen. de maná'),
    exp: L('בונוס ניסיון', 'EXP bonus', 'Bono de EXP'), evade: L('התחמקות (באותה רמה)', 'Evasion (same level)', 'Esquiva (mismo nivel)'),
  },
};
// (JOBS, spec 3.5: what each stat does now; spec 3.11 for LUK's line)
export const STAT_TEXT = {
  str: { name: L('כוח', 'Strength', 'Fuerza'), ab: 'STR', what: L('עוצמה ללוחם (ומעט לקשת), ועוד חיים', 'Power for the Warrior (a little for the Archer), and more health', 'Poder del Guerrero (algo del Arquero), y más vida') },
  dex: { name: L('זריזות', 'Dexterity', 'Destreza'), ab: 'DEX', what: L('עוצמה לקשת (ומעט ללוחם ולנוכל), ועוד קריטי', 'Power for the Archer (a little for the Warrior and Rogue), and more crit', 'Poder del Arquero (algo del Guerrero y del Pícaro), y más crítico') },
  int: { name: L('תבונה', 'Intelligence', 'Inteligencia'), ab: 'INT', what: L('עוצמת הכישופים של האשף, והרבה מאנה', "The Mage's spell power, and a lot of Mana", 'El poder de los hechizos del Mago, y mucho maná') },
  luk: { name: L('מזל', 'Luck', 'Suerte'), ab: 'LUK', what: L('התחמקות – מפלצות מחטיאות אותך. נזק לנוכל, וקצת לכישופי האשף.', "Evasion – monsters miss you. Damage for the Rogue, and a little for the Mage's spells.", 'Esquiva: los monstruos fallan. Daño del Pícaro, y algo de los hechizos del Mago.') },
  vit: { name: L('חיוניות', 'Vitality'), ab: 'VIT', what: L('חיים והגנה מפני מכות', 'Health and protection from blows') },
  hp: { name: L('חיים', 'Health'), ab: 'HP', what: L('עוד חיים, בלי תוספות', 'More health, nothing else') },
  mp: { name: L('מאנה', 'Mana'), ab: 'MP', what: L('עוד מאנה, בלי תוספות', 'More Mana, nothing else') },
  spd: { name: L('מהירות', 'Speed'), ab: 'SPD', what: L('מהירות תנועה', 'Movement speed') },
};
const EFF = {
  phys: L('נזק פיזי', 'physical damage'), magic: L('נזק קסם', 'magic damage'), hp: L('חיים מרביים', 'max HP'), mp: L('מאנה מרבית', 'max Mana'),
  guard: L('הגנה', 'guard'), atkSpeed: L('מהירות התקפה', 'attack speed'), crit: L('קריטי', 'crit'), speed: L('מהירות תנועה', 'move speed'),
};
// the preview's lines: what the hero's numbers become (stats.js preview)
let RLV = 1; // her level, for the speed and crit ratings
const LINES = [
  ['maxHp', L('חיים מרביים', 'Max HP'), (v) => num(v)],
  ['maxMp', L('מאנה מרבית', 'Max Mana'), (v) => num(v)],
  ['power', L('עוצמה', 'Power', 'Poder'), (v) => num(v * 100) + '%'],
  ['evade', L('התחמקות (באותה רמה)', 'Evasion (same level)', 'Esquiva (mismo nivel)'), (v) => pc(v)],
  ['atkSpeed', WS.speed, (v) => String(speedRating(v, RLV))], // (Roy 09.11: plain numbers, not percentages: weaponstats.js, at her level)
  ['crit', WS.crit, (v) => String(critRating(v, RLV))],
  ['guard', L('הגנה', 'Guard'), (v) => pc(v)],
  ['speedRatio', L('מהירות תנועה', 'Move speed'), (v) => '×' + v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')],
];
const STATS_ERR = {
  ALLOC_OVER: L('אין מספיק נקודות פנויות.', 'Not enough unspent points.'),
  ALLOC_NEGATIVE: L('אי אפשר לחלק מספר שלילי של נקודות.', 'Points cannot be negative.'),
  ALLOC_UNKNOWN_KEY: L('תכונה לא מוכרת.', 'Unknown stat.'),
  ALLOC_INVALID: L('החלוקה לא תקינה.', 'That allocation is not valid.'),
  ALLOC_DECREASE: L('אין איפוס בגרסת הבטא: אי אפשר להוריד נקודות שאושרו.', 'No reset in the beta: confirmed points cannot be taken back.'),
  STALE_REV: L('הדמות השתנתה בחלון אחר. הנתונים נקראו מחדש; אפשר לנסות שוב.', 'The character changed in another window. It was read again; try once more.'),
  NOT_FOUND: L('הדמות לא נמצאה בשרת.', 'The character was not found on the server.'),
  NO_CHARACTER: SX.noChar,
  JOB_NOT_ACTIVE: L('אפשר לחלק נקודות רק למקצוע הפעיל.', 'Points can only be spent on the active job.', 'Solo se pueden repartir puntos en la clase activa.'),
  NO_LETHE: L('אין לך מי לתה.', 'You have no Water of Lethe.', 'No tienes Agua del Lete.'),
  NO_JOBS_SERVER: L('השרת עוד לא מכיר מזל ומקצועות (חסר עדכון).', "The server doesn't know Luck and jobs yet (an update is missing).", 'El servidor aún no conoce Suerte ni clases (falta una actualización).'),
};
const errText = (code) => (STATS_ERR[code] ? t(STATS_ERR[code]) : errorText(code, LANG === 'he'));
const num = (v) => Math.round(v).toLocaleString('en-US');
const pc = (v) => { const x = Math.round(v * 1000) / 10; return (Number.isInteger(x) ? x : x.toFixed(1)) + '%'; };
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = (n) => { try { audio.sfxPlay(n); } catch { /* audio not started */ } };

// one stat's effect now, as a short line: "+3.4% physical damage · +1% crit" (capped parts marked)
function effLine(k, n, level) {
  if (k === 'luk') return `<span>${esc(t(SX.evadeVs))}${esc(t(SX.gap.same))}: ${pc(evadeChance(n, level, level))}</span>`;
  return Object.entries(STATS[k]).map(([eff, e]) => {
    const v = statEffect(k, eff, n), capped = n * e.per >= e.cap - 1e-12;
    const val = eff === 'guard' ? '+' + (Math.round(v * 1000) / 10) : eff === 'crit' ? '+' + critRating(v, level) : eff === 'atkSpeed' ? '+' + speedRating(v, level) : '+' + pc(v);
    return `<span class="${capped ? 'cap' : ''}">${val} ${esc(t(EFF[eff]))}${capped ? ` <em>(${esc(t(SX.max))})</em>` : ''}</span>`;
  }).join('<i>·</i>');
}
const allCapped = (k, n) => Object.values(STATS[k]).length > 0 && Object.values(STATS[k]).every((e) => n * e.per >= e.cap - 1e-12); // (JOBS: no caps, so never)
// the level-gap table of spec 3.6 for this many LUK (the evasion line's hover)
const GAPS = [['up20', 20], ['up10', 10], ['same', 0], ['d10', -10], ['d25', -25], ['d40', -40], ['d70', -70]];
const evadeTable = (luk, level) => GAPS.map(([k, d]) => `${t(SX.gap[k])}: ${pc(evadeChance(luk, level, level + d))}`).join('\n');

// panels83: the Combat Power box and the details (js/charsheet.js reads every number from the game's own maths)
let detOpen = false; // (the details stay open or shut for the session)
const CORE = new Set(['power', 'maxHp', 'maxMp', 'guard', 'crit', 'critDmg', 'atkSpeed', 'move']);
const PART_ORDER = ['level', 'weapon', 'points', 'gear', 'set', 'buff'];
const fx = (unit, v, sign) => {
  const sg = sign && v > 0 ? '+' : '';
  if (unit === 'pct') { const x = Math.round(v * 1000) / 10; return sg + (Number.isInteger(x) ? x : x.toFixed(1)) + '%'; }
  if (unit === 'mul') return '×' + (Math.round(v * 100) / 100);
  if (unit === 'rate') return sg + (Math.round(v * 10) / 10) + '/s';
  return sg + num(v);
};
function cpHtml(sh) {
  if (!sh) return '';
  const it = (label, val) => `<span class="cpi"><i>${esc(t(label))}</i><b dir="ltr">${esc(val)}</b></span>`;
  const ms = sh.moveMs != null ? `${(Math.round(sh.moveMs * 10) / 10)} m/s · ×${Math.round(sh.moveMul * 100) / 100}` : `×${Math.round(sh.moveMul * 100) / 100}`;
  return `<div class="cpl" title="${esc(t(SX.cpTip))}"><span>${esc(t(SX.cp))}</span><b class="cpn" dir="ltr">${num(sh.cp)}</b></div>
    <div class="cpg">${it(SX.dmg, `${num(sh.blowMin)} ~ ${num(sh.blowMax)}`)}${it(SX.dmgSkill, `${num(sh.skillMin)} ~ ${num(sh.skillMax)}`)}${it(SX.rate, fmt(t(SX.perSec), { n: Math.round(sh.hits * 10) / 10 }))}${it(SX.move, ms)}${it(SX.critCh, `${pc(sh.critCh)} · ×${Math.round(sh.critX * 100) / 100}`)}
      <button type="button" class="dbtn" data-a="detail" aria-expanded="${detOpen}" title="${esc(t(SX.detailsTip))}">${esc(t(SX.details))}<span aria-hidden="true">${detOpen ? '▴' : '▾'}</span></button></div>`;
}
function detHtml(sh, g) {
  if (!sh || !detOpen) return '';
  const H = g.hero, P = g.player, jobName = g.onlineStats?.job && g.jobs ? g.jobs.jobName(g.onlineStats.job) : '';
  const hp = P?.hp ?? H.hp, mp = H.mp;
  const rows = sh.rows.filter((r) => CORE.has(r.k) || r.k === 'evade' || Math.abs(r.total) > 1e-9).map((r) => {
    const parts = PART_ORDER.filter((k) => r.parts[k] != null && Math.abs(r.parts[k]) > 1e-9).map((k, i) => `<span>${esc(t(SX.src[k]))} <b dir="ltr">${esc(fx(r.unit, r.parts[k], i > 0))}</b></span>`).join('<i>·</i>');
    const cap = r.cap != null && r.total >= r.cap - 1e-9 ? ` <em>(${esc(t(SX.capped))})</em>` : '';
    return `<div class="dr" data-d="${r.k}"><span class="dn">${esc(t(SX.row[r.k]))}</span><b class="dv" dir="ltr">${esc(fx(r.unit, r.total))}</b>${cap}<span class="dp">${parts}</span></div>`;
  }).join('');
  const state = `${esc(t(SX.state))}: ${esc(jobName ? jobName + ' · ' : '')}${esc(fmt(t({ he: 'רמה {n}', en: 'level {n}', es: 'nivel {n}' }), { n: sh.level }))} · ${esc(t(SX.hpNow))} <b dir="ltr">${num(hp)} / ${num(sh.maxHp)}</b> · ${esc(t(SX.mpNow))} <b dir="ltr">${num(mp)} / ${num(sh.maxMp)}</b>`;
  return `<h4>${esc(t(SX.details))}</h4><p class="dst">${state}</p><div class="drs">${rows}</div>`;
}

let styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'statswin-css';
  // the game's window plate: the shared uilang tokens at the end of style.css (--gw-plate, --gw-frame), as every window
  s.textContent = `
#statswin { width: min(392px, calc(100vw - 16px)); max-height: calc(100vh - 16px); border: 0; border-radius: 16px; color: var(--parch); image-rendering: auto; cursor: var(--cur-arrow, default);
  background: var(--gw-plate);
  box-shadow: var(--gw-frame), 0 16px 40px rgba(0, 0, 0, .55); }
#statswin.dragging { box-shadow: 0 0 0 2px #0d070b, inset 0 0 0 1px rgba(226, 173, 72, .55), 0 22px 48px rgba(0, 0, 0, .6) !important; }
#statswin .whead { min-height: 0; gap: 10px; padding: 14px 16px 0; border: 0; border-radius: 16px 16px 0 0; background: none; }
#statswin .whead .ribbon { filter: none; }
#statswin .whead .ribbon > span { padding: 0; clip-path: none; background: none; box-shadow: none; font: 700 19px/1 var(--font-title); color: var(--gold); letter-spacing: .05em; text-shadow: 0 2px 0 #000; }
html[lang="he"] #statswin .whead .ribbon > span { font-size: 21px; letter-spacing: 0; }
#statswin .kk kbd { display: inline-block; min-width: 26px; padding: 4px 6px 3px; text-align: center; font: 700 13px/1.2 var(--font-num); color: var(--parch-hi); background: var(--ink-2); border: 0; box-shadow: inset 0 -3px 0 rgba(18, 6, 26, .35); border-radius: 5px; }
#statswin .whead .x { background-image: none; }
#statswin .whead .x:active { transform: none; }
#statswin .pts { display: flex; align-items: center; gap: 12px; margin: 12px 16px 4px; padding: 10px 14px; border-radius: 12px; background: radial-gradient(ellipse 60% 120% at 15% 50%, rgba(246, 214, 122, .14), transparent 70%), rgba(0, 0, 0, .2); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .35); }
#statswin .pts b { font: 700 30px/1 var(--font-num); color: var(--gold); text-shadow: 0 2px 0 #000; min-width: 2ch; }
#statswin .pts.zero b { color: var(--parch-3); }
#statswin .pts span { font: 600 15px/1.2 var(--font-body); color: var(--parch-hi); }
#statswin .pts small { margin-inline-start: auto; font: 500 12px/1.2 var(--font-body); color: var(--parch-3); text-align: right; }
#statswin .srows { flex: 1 1 auto; min-height: 0; display: grid; align-content: start; gap: 5px; padding: 6px 16px 4px; overflow: auto; scrollbar-width: thin; scrollbar-color: rgba(226, 173, 72, .35) transparent; }
#statswin .srow { display: grid; grid-template-columns: 46px minmax(0, 1fr) auto auto; align-items: center; gap: 1px 10px; padding: 4px 10px; border-radius: 10px; background: #2c1d24; box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .22); }
#statswin .srow.pend { box-shadow: inset 0 0 0 2px rgba(246, 214, 122, .7), 0 0 10px rgba(246, 214, 122, .18); }
#statswin .ab { grid-row: span 2; display: grid; place-items: center; height: 36px; border-radius: 8px; font: 700 13px/1 var(--font-num); color: #1a0f17; background: linear-gradient(var(--gold), var(--bronze-hi)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11; }
#statswin .nm { min-width: 0; font: 700 15px/1.2 var(--font-body); color: var(--parch-hi); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#statswin .nm .role { margin-inline-start: 6px; padding: 1px 6px; border-radius: 6px; font: 700 10.5px/1.3 var(--font-body); font-style: normal; letter-spacing: .03em; vertical-align: 1px; }
#statswin .srow.prim { box-shadow: inset 0 0 0 2px rgba(246, 214, 122, .75); }
#statswin .srow.prim .ab { background: linear-gradient(#fbe7a1, #e2ad48); }
#statswin .srow.prim .role { color: #1a0f17; background: linear-gradient(#fbe7a1, #e2ad48); }
#statswin .srow.sec { box-shadow: inset 0 0 0 2px rgba(214, 222, 232, .6); }
#statswin .srow.sec .ab { background: linear-gradient(#f2f5f8, #a9b4c2); }
#statswin .srow.sec .role { color: #1a0f17; background: linear-gradient(#f2f5f8, #a9b4c2); }
#statswin .nm small { font: 500 12px/1.2 var(--font-body); color: var(--parch-3); margin-inline-start: 6px; }
html[lang="he"] #statswin .nm :is(small, .role) { margin-inline: 0 6px; } /* (a Hebrew line runs right to left: the badge and the line after the name sit to its left) */
#statswin .ef { grid-column: 2; font: 500 12.5px/1.3 var(--font-body); color: var(--parch-2); }
#statswin .ef i { margin: 0 6px; font-style: normal; color: var(--parch-3); }
#statswin .ef .cap { color: var(--gold); }
#statswin .ef em { font-style: normal; font-size: 11px; }
#statswin .val { grid-row: span 2; min-width: 4.5ch; text-align: right; font: 700 18px/1 var(--font-num); color: var(--parch-hi); }
#statswin .val small { display: block; margin-top: 3px; font: 700 12px/1 var(--font-num); color: var(--gold); }
#statswin .btns { grid-row: span 2; display: flex; gap: 6px; }
#statswin .pm { width: 32px; height: 32px; padding: 0; border: 0; border-radius: 8px; font: 700 20px/1 var(--font-num); color: #1a0f17; background: linear-gradient(var(--parch-hi), var(--parch-2)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .45), 0 0 0 2px #150c11; cursor: var(--cur-pointer, pointer); }
#statswin .pm.minus { color: var(--parch); background: #3a2830; box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .35), 0 0 0 2px #150c11; }
#statswin .pm:hover:not(:disabled) { filter: brightness(1.12); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .45), 0 0 0 2px #150c11, 0 0 12px rgba(246, 214, 122, .45); }
#statswin .pm:disabled { opacity: .3; cursor: var(--cur-arrow, default); }
#statswin .pm:focus-visible, #statswin .sbtn:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
#statswin .prev { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; margin: 8px 16px 0; padding: 10px 14px; min-height: 48px; border-radius: 12px; background: rgba(0, 0, 0, .22); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .18); font: 500 13px/1.45 var(--font-body); color: var(--parch-3); }
#statswin .prev h4 { grid-column: 1 / -1; margin: 0 0 4px; font: 600 11px/1 var(--font-body); letter-spacing: .08em; text-transform: uppercase; color: var(--gold); opacity: .85; }
html[lang="he"] #statswin .prev h4 { font-size: 12.5px; letter-spacing: 0; }
#statswin .pl { display: flex; gap: 8px; color: var(--parch-hi); font-weight: 600; }
#statswin .pl b { font: 700 13px/1.45 var(--font-num); color: var(--parch-2); }
#statswin .pl b.to { color: var(--ally-hi); }
#statswin .pl .ar { color: var(--gold); }
#statswin .pl.fastnote { grid-column: 1 / -1; color: var(--teal); font-weight: 500; }
#statswin .prev .hint { grid-column: 1 / -1; }
#statswin .sfoot { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 16px 16px; }
#statswin .msg { flex: 1; min-width: 0; font: 500 12.5px/1.3 var(--font-body); color: var(--parch-3); }
#statswin .msg.err { color: var(--hp-hi); } #statswin .msg.ok { color: var(--ally-hi); }
#statswin .sbtn { height: 38px; padding: 0 18px; border: 0; border-radius: 10px; font: 700 14px/1 var(--font-body); cursor: var(--cur-pointer, pointer); }
#statswin .sbtn.go { color: #1a0f17; background: linear-gradient(var(--gold), var(--bronze-hi)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11; }
#statswin .sbtn.go:hover:not(:disabled) { box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11, 0 0 14px rgba(246, 214, 122, .5); }
#statswin .sbtn.clr { color: var(--parch-2); background: rgba(255, 255, 255, .05); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .3); }
#statswin .sbtn:disabled { opacity: .4; cursor: var(--cur-arrow, default); }
@media (max-width: 520px) { #statswin .srow { grid-template-columns: 40px minmax(0, 1fr) auto; } #statswin .val { display: none; } #statswin .prev { grid-template-columns: 1fr; } }
/* panels83 (Roy 11.11: "shrink it about 30%"): 560 -> 392 wide, tighter rows; the Combat Power box and the details */
#statswin { border-radius: 12px; display: flex; flex-direction: column; }
#statswin .whead { gap: 8px; padding: 10px 12px 0; }
#statswin .whead .ribbon > span { font-size: 15px; }
html[lang="he"] #statswin .whead .ribbon > span { font-size: 16px; }
#statswin .kk kbd { min-width: 20px; padding: 2px 5px; font-size: 11px; }
#statswin .whead .x { width: 26px; height: 26px; }
#statswin .whead .x .pi { width: 18px !important; height: 18px !important; }
#statswin .cpbox { flex: none; margin: 8px 12px 0; padding: 8px 10px; border-radius: 10px; background: radial-gradient(ellipse 70% 120% at 0% 0%, rgba(246, 214, 122, .18), transparent 70%), rgba(0, 0, 0, .25); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .45); }
#statswin .cpl { display: flex; align-items: baseline; gap: 10px; cursor: help; }
#statswin .cpl span { font: 700 11px/1 var(--font-body); letter-spacing: .08em; text-transform: uppercase; color: var(--gold); }
html[lang="he"] #statswin .cpl span { font-size: 12.5px; letter-spacing: 0; }
#statswin .cpn { margin-inline-start: auto; font: 700 26px/1 var(--font-num); color: #fff1c4; text-shadow: 0 0 12px rgba(246, 214, 122, .45), 0 2px 0 #000; }
#statswin .cpg { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 12px; margin-top: 7px; padding-top: 6px; border-top: 1px solid rgba(226, 173, 72, .22); }
#statswin .cpi { display: flex; justify-content: space-between; gap: 6px; min-width: 0; font: 500 11px/1.35 var(--font-body); color: var(--parch-3); }
#statswin .cpi i { font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#statswin .cpi b { font: 700 11px/1.35 var(--font-num); color: var(--parch-hi); white-space: nowrap; }
#statswin .dbtn { justify-self: end; align-self: center; display: inline-flex; gap: 4px; align-items: center; height: 20px; padding: 0 8px; border: 0; border-radius: 999px; font: 600 11px/1 var(--font-body); color: var(--parch-2); background: rgba(255, 255, 255, .06); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .35); cursor: var(--cur-pointer, pointer); }
#statswin .dbtn:hover, #statswin .dbtn[aria-expanded="true"] { color: var(--parch-hi); background: rgba(246, 214, 122, .14); }
#statswin .dbtn:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
#statswin .pts { gap: 8px; margin: 6px 12px 2px; padding: 5px 10px; border-radius: 9px; }
#statswin .pts b { font-size: 20px; }
#statswin .pts span { font-size: 12px; }
#statswin .pts small { font-size: 9.5px; line-height: 1.2; }
#statswin .srows { gap: 3px; padding: 4px 12px 2px; }
#statswin .srow { grid-template-columns: 34px minmax(0, 1fr) auto auto; gap: 0 7px; padding: 2px 7px; border-radius: 8px; }
#statswin .ab { height: 26px; border-radius: 6px; font-size: 10.5px; }
#statswin .nm { font-size: 12.5px; }
#statswin .nm small { display: none; } /* (the line is the name's hover, as before) */
#statswin .nm .role { font-size: 9px; padding: 0 4px; }
#statswin .ef { font-size: 10.5px; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#statswin .ef i { margin: 0 3px; }
#statswin .val { min-width: 3.5ch; font-size: 14px; }
#statswin .val small { font-size: 10px; margin-top: 1px; }
#statswin .btns { gap: 4px; }
#statswin .pm { width: 24px; height: 24px; border-radius: 6px; font-size: 16px; }
#statswin .prev { gap: 0 12px; margin: 6px 12px 0; padding: 6px 10px; min-height: 0; border-radius: 9px; font-size: 11px; line-height: 1.4; }
#statswin .prev h4 { font-size: 10px; margin-bottom: 2px; }
#statswin .pl { gap: 6px; }
#statswin .pl b { font-size: 11px; line-height: 1.4; }
#statswin .sdet { flex: none; margin: 6px 12px 0; padding: 6px 10px 8px; overflow: auto; border-radius: 9px; background: rgba(0, 0, 0, .22); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .3); scrollbar-width: thin; scrollbar-color: rgba(226, 173, 72, .35) transparent; }
#statswin .sdet[hidden] { display: none; }
#statswin .sdet h4 { margin: 0 0 3px; font: 600 10px/1 var(--font-body); letter-spacing: .08em; text-transform: uppercase; color: var(--gold); }
html[lang="he"] #statswin .sdet h4 { font-size: 11.5px; letter-spacing: 0; }
#statswin .dst { margin: 0 0 5px; font: 500 11px/1.35 var(--font-body); color: var(--parch-2); unicode-bidi: plaintext; }
#statswin .dst b { font-family: var(--font-num); color: var(--parch-hi); }
#statswin .drs { display: grid; gap: 2px; }
#statswin .dr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; padding: 3px 0; border-top: 1px solid rgba(226, 173, 72, .12); font: 500 11.5px/1.3 var(--font-body); }
#statswin .dn { color: var(--parch-hi); font-weight: 600; }
#statswin .dv { text-align: right; font: 700 11.5px/1.3 var(--font-num); color: var(--ally-hi); }
#statswin .dr em { grid-column: 2; text-align: right; font-style: normal; font-size: 10px; color: var(--gold); }
#statswin .dp { grid-column: 1 / -1; font-size: 10px; color: var(--parch-3); }
#statswin .dp b { font: 600 10px/1.3 var(--font-num); color: var(--parch-2); }
#statswin .dp i { margin: 0 4px; font-style: normal; opacity: .6; }
#statswin .sfoot { gap: 6px; padding: 8px 12px 10px; flex-wrap: wrap; }
#statswin .msg { flex-basis: 100%; font-size: 11px; }
#statswin .msg:empty { display: none; }
#statswin .sbtn { height: 28px; padding: 0 8px; border-radius: 8px; font-size: 11.5px; }
/* the details open beside the window, as MapleStory's detail panel: a second column, the stats column as it was */
#statswin.det { width: min(672px, calc(100vw - 16px)); display: grid; grid-template-columns: minmax(0, 1fr) 270px; grid-template-rows: auto auto auto minmax(0, 1fr) auto auto; }
#statswin.det > * { grid-column: 1; }
#statswin.det > .sdet { grid-column: 2; grid-row: 1 / 7; margin: 10px 12px 10px 0; min-height: 0; }
#statswin .srow { min-height: 0; grid-template-rows: auto auto; align-content: center; }
#statswin .srow > .ab { grid-column: 1; grid-row: 1 / span 2; } #statswin .srow > .nm { grid-column: 2; grid-row: 1; } #statswin .srow > .ef { grid-column: 2; grid-row: 2; } #statswin .srow > .val { grid-column: 3; grid-row: 1 / span 2; } #statswin .srow > .btns { grid-column: 4; grid-row: 1 / span 2; }
#statswin .nm, #statswin .ef { line-height: 1.2; }
#statswin .sbtn.go { margin-inline-start: auto; }
/* shop174 (Roy 14.11: "highlight POWER in the STATS in another colour, so it shows"): the Power line (now, the preview, the
   details) in ember orange with a soft glow, on a faint band of its own; every other line as it was */
#statswin .pl[data-l="power"] { margin: 1px -5px; padding: 0 5px; border-radius: 6px; color: #ffb36b; background: linear-gradient(90deg, rgba(255, 112, 48, .2), rgba(255, 112, 48, .05)); box-shadow: inset 0 0 0 1px rgba(255, 140, 70, .45); text-shadow: 0 0 8px rgba(255, 110, 40, .55); }
#statswin .pl[data-l="power"] b, #statswin .pl[data-l="power"] b.to { color: #ffd08a; text-shadow: 0 0 8px rgba(255, 120, 40, .7), 0 1px 0 #000; }
#statswin .dr[data-d="power"] { margin: 0 -5px; padding: 3px 5px; border-radius: 6px; border-top-color: transparent; background: linear-gradient(90deg, rgba(255, 112, 48, .2), rgba(255, 112, 48, .05)); box-shadow: inset 0 0 0 1px rgba(255, 140, 70, .45); }
#statswin .dr[data-d="power"] .dn { color: #ffb36b; text-shadow: 0 0 8px rgba(255, 110, 40, .55); }
#statswin .dr[data-d="power"] .dv { color: #ffd08a; text-shadow: 0 0 8px rgba(255, 120, 40, .7), 0 1px 0 #000; }
`;
  document.head.appendChild(s);
}

// the window's controller: toggle() from the 'stats' action (main.js loop), open(), close(), isOpen
export function openStatsWindow(g, S, { ui } = {}) {
  let el = null, win = null, pend = null, busy = false, msg = { text: '', kind: '' }, onKey = null;
  const zero = () => Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  const pendSum = () => STAT_KEYS.reduce((s, k) => s + pend[k], 0);
  const left = () => S.unspent - pendSum();
  const canOpen = () => g.state === 'play' && !g.cutscene && !document.getElementById('pause');
  // panels83: her sheet (js/charsheet.js), and a light refresh while the window is open (gear, a blessing, a level, her health)
  let poll = 0, lastCp = '', lastDet = '';
  const sheet = () => { try { return heroSheet(g); } catch (e) { console.warn('charsheet', e); return null; } };
  const bindDetail = () => { const b = el?.querySelector('[data-a=detail]'); if (b) b.onclick = () => { detOpen = !detOpen; sfx('ui'); el.style.width = ''; el.style.height = ''; render(); }; }; // (winmgr fixes the size it opened at: the details column widens it)
  const refreshSheet = () => {
    if (!el) return;
    const sh = sheet(), c = cpHtml(sh), d = detHtml(sh, g), cb = el.querySelector('.cpbox'), db = el.querySelector('.sdet');
    if (cb && c !== lastCp) { lastCp = c; cb.innerHTML = c; bindDetail(); }
    if (db && d !== lastDet) { lastDet = d; db.innerHTML = d; db.hidden = !detOpen; win?.clamp?.(); }
  };
  const W = {
    get isOpen() { return !!el; },
    toggle() { if (el) W.close(); else if (canOpen()) W.open(); },
    open() {
      if (el) { win.front(); return; }
      addStyle(); pend = zero(); msg = { text: '', kind: '' };
      el = document.createElement('div');
      el.id = 'statswin'; el.className = 'win statswin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'stttl');
      (document.getElementById('ui') || document.body).appendChild(el);
      render();
      win = makeDraggable(el, { id: 'stats', handle: el.querySelector('.whead') });
      if (!win.restore()) win.center();
      sfx('inv_open');
      // Escape closes it when it is the frontmost window (main.js's pause chain asks ui.closeFrontWin)
      onKey = (e) => { if (e.key === 'Escape' && el && frontmost()?.id === 'stats' && !document.getElementById('pause')) { e.preventDefault(); e.stopPropagation(); W.close(); } };
      window.addEventListener('keydown', onKey, true);
      poll = setInterval(refreshSheet, 500);
      // fresh numbers from the server (the level the points come from, the allocation, the rev)
      if (S.bound) { msg = { text: t(SX.loading), kind: '' }; render(); S.load().then(() => { if (el) { msg = { text: '', kind: '' }; render(); } }).catch((e) => { if (el) { msg = { text: errText(e?.code || 'NETWORK'), kind: 'err' }; render(); } }); }
    },
    close() {
      if (!el) return;
      sfx('inv_close'); window.removeEventListener('keydown', onKey, true); clearInterval(poll); poll = 0; lastCp = lastDet = '';
      win.destroy(); el.remove(); el = null; win = null; pend = null;
      document.activeElement?.blur?.();
    },
    render: () => el && render(),
  };
  function render() {
    if (!el) return;
    const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.k + '|' + document.activeElement.dataset.a : null;
    const A = S.alloc, un = left(), key = actionKey('stats'), JS = JOB_STATS[S.job], lv = g.hero?.level ?? S.level;
    const sh = sheet(); lastCp = cpHtml(sh); lastDet = detHtml(sh, g);
    const rows = STAT_KEYS.map((k) => {
      const T = STAT_TEXT[k], n = A[k] + pend[k], p = pend[k], role = JS?.primary === k ? 'prim' : JS?.secondary === k ? 'sec' : '';
      return `<div class="srow${p ? ' pend' : ''}${role ? ' ' + role : ''}" data-k="${k}"${k === 'luk' ? ` title="${esc(t(SX.evadeVs).trim() + ':\n' + evadeTable(n, lv))}"` : ''}>
        <span class="ab" aria-hidden="true">${T.ab}</span>
        <span class="nm" title="${esc(t(T.what))}">${esc(t(T.name))}${role ? `<em class="role" title="${esc(t(role === 'prim' ? SX.primaryTip : SX.secondaryTip))}">${esc(t(role === 'prim' ? SX.primary : SX.secondary))}</em>` : ''}<small>${esc(t(T.what))}</small></span>
        <span class="ef">${effLine(k, n, lv)}</span>
        <span class="val" aria-label="${esc(t(T.name))}">${n}${p ? `<small>+${p}</small>` : ''}</span>
        <span class="btns">
          <button type="button" class="pm minus" data-k="${k}" data-a="sub" aria-label="${esc(t(SX.sub))}: ${esc(t(T.name))}" title="${esc(t(SX.sub))}"${p ? '' : ' disabled'}>−</button>
          <button type="button" class="pm plus" data-k="${k}" data-a="add" aria-label="${esc(t(SX.add))}: ${esc(t(T.name))}" title="${esc(t(SX.add))}"${un > 0 && !allCapped(k, n) && !busy ? '' : ' disabled'}>+</button>
        </span></div>`;
    }).join('');
    const title = S.job && g.jobs ? fmt(t(SX.titleJob), { job: g.jobs.jobName(S.job), n: lv }) : t(SX.title);
    const recBtn = S.bound || S.job ? `<button type="button" class="sbtn clr" data-a="rec" title="${esc(t(S.job ? SX.recommendTip : SX.recommendTipNoJob))}"${un > 0 && !busy ? '' : ' disabled'}>${esc(t(SX.recommend))}</button>` : '';
    const letheBtn = S.lethe > 0 ? `<button type="button" class="sbtn clr" data-a="lethe" title="${esc(t(SX.letheTip))}"${S.total - S.unspent > 0 && !busy ? '' : ' disabled'}>${esc(fmt(t(SX.lethe), { n: S.lethe }))}</button>` : '';
    el.innerHTML = `<div class="whead"><h2 id="stttl" class="ribbon"><span>${esc(title)}</span></h2>
        <span class="kk">${key && key !== '—' ? `<kbd>${esc(key)}</kbd>` : ''}</span>
        <button type="button" class="mt x" aria-label="${esc(t(SX.close))}" title="${esc(t(SX.close))}"><i class="pi" aria-hidden="true" style="width:24px;height:24px;background-image:var(--pi-close)"></i></button></div>
      <div class="cpbox">${lastCp}</div>
      <div class="pts${un ? '' : ' zero'}" aria-live="polite"><b class="un">${un}</b><span>${esc(t(SX.unspent))}</span><small>${esc(t(SX.perLevel))}<br>${esc(t(SX.noReset))}</small></div>
      <div class="srows">${rows}</div>
      <div class="prev" aria-live="polite">${previewHtml()}</div>
      <div class="sdet"${detOpen ? '' : ' hidden'}>${lastDet}</div>
      <div class="sfoot"><span class="msg ${msg.kind}">${esc(msg.text || (S.bound ? '' : t(SX.noChar)))}</span>${letheBtn}${recBtn}
        <button type="button" class="sbtn clr" data-a="clear"${pendSum() && !busy ? '' : ' disabled'}>${esc(t(SX.clear))}</button>
        <button type="button" class="sbtn go" data-a="confirm"${pendSum() && !busy && S.bound ? '' : ' disabled'}>${esc(busy ? t(SX.saving) : t(SX.confirm))}</button></div>`;
    el.classList.toggle('det', detOpen);
    el.querySelector('.x').onclick = () => W.close();
    for (const b of el.querySelectorAll('.pm')) b.onclick = (e) => step(b.dataset.k, b.dataset.a === 'add' ? (e.shiftKey ? 10 : 1) : (e.shiftKey ? -10 : -1));
    el.querySelector('[data-a=clear]').onclick = () => { pend = zero(); msg = { text: '', kind: '' }; sfx('ui'); render(); };
    el.querySelector('[data-a=confirm]').onclick = confirm;
    bindDetail();
    const rb = el.querySelector('[data-a=rec]'); if (rb) rb.onclick = () => { const add = S.job ? recommendedAdd(S.level, S.alloc, S.job) : normalSplitAdd(S.level, S.alloc); if (add) { pend = { ...zero(), ...add }; msg = { text: '', kind: '' }; sfx('ui'); render(); } };
    const lb = el.querySelector('[data-a=lethe]'); if (lb) lb.onclick = () => { sfx('ui'); g.onUseItem?.('lethe_water'); };
    if (focus) { const [k, a] = focus.split('|'); const f = el.querySelector(`[data-k="${k}"][data-a="${a}"]`) || el.querySelector(`[data-a="${a}"]`); if (f && !f.disabled) f.focus({ preventScroll: true }); }
    win?.addHandle(el.querySelector('.whead')); // dragall (Roy 19.11, "it didn't happen"): the head is drawn anew with the window, so the new one is handed over (only the first head dragged before)
    win?.clamp?.();
  }
  function previewHtml() {
    if (!pendSum()) { // her numbers now (JOBS, spec 3.11: Power and Evasion among them), and the hint
      const now = S.preview(S.alloc), lv = g.hero?.level ?? S.level; RLV = lv;
      const lines = now ? LINES.filter(([k]) => k !== 'speedRatio').map(([k, name, f]) => `<div class="pl" data-l="${k}"${k === 'evade' ? ` title="${esc(t(SX.evadeVs).trim() + ':\n' + evadeTable(S.alloc.luk, lv))}"` : ''}><span>${esc(t(k === 'power' && S.job === 'mage' ? SX.spellPower : name))}</span><b class="to">${esc(f(now[k]))}</b></div>`).join('') : '';
      return `<h4>${esc(t(SX.now))}</h4>${lines}<span class="hint">${esc(t(S.unspent > 0 ? SX.nothing : SX.none))}</span>`;
    }
    RLV = g.hero?.level ?? S.level;
    const now = S.preview(S.alloc), next = S.preview(Object.fromEntries(STAT_KEYS.map((k) => [k, S.alloc[k] + pend[k]])));
    if (!now || !next) return '';
    const lines = LINES.filter(([k, , f]) => f(now[k]) !== f(next[k])).map(([k, name, f]) =>
      `<div class="pl" data-l="${k}"><span>${esc(t(name))}</span><b>${esc(f(now[k]))}</b><span class="ar">→</span><b class="to">${esc(f(next[k]))}</b></div>`);
    return `<h4>${esc(t(SX.preview))}</h4>${lines.join('')}`;
  }
  function step(k, d) {
    if (busy) return;
    const A = S.alloc;
    if (d > 0) { let n = Math.min(d, left()); while (n > 0 && !allCapped(k, A[k] + pend[k])) { pend[k]++; n--; } }
    else pend[k] = Math.max(0, pend[k] + d);
    msg = { text: '', kind: '' }; sfx('ui'); render();
  }
  async function confirm() {
    if (busy || !pendSum()) return;
    busy = true; msg = { text: t(SX.saving), kind: '' }; render();
    const r = await S.spend(pend);
    busy = false;
    if (!el) return;
    if (r.ok) { pend = zero(); msg = { text: t(SX.saved), kind: 'ok' }; sfx('equip'); }
    else { msg = { text: errText(r.code), kind: 'err' }; sfx('ui'); if (r.code === 'STALE_REV') pend = zero(); }
    render();
  }
  // Escape through the game's own chain too (main.js loop: 'pause' -> ui.closeFrontWin), when this is the frontmost window
  if (ui) {
    const prev = ui.closeFrontWin;
    ui.closeFrontWin = () => { if (el && frontmost()?.id === 'stats') { W.close(); return true; } return prev ? prev() : false; };
  }
  return W;
}
