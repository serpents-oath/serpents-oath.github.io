// The controller, drawn (Roy 02.11: "when you pick the joystick, the explanation words aren't good enough. I want, really in
// the game's design language, a line drawing of a gamepad with arrows and an explanation of what each button does").
// Settings > Controls with the Controller mode: an outline of a modern pad in the window language's gold hairlines on the
// dark plum plate, a gold leader with an arrowhead from every control to its label: the button's chip and what it does.
// What each control does is read from gamepad.js padMap() (the button layout in use), the tables the controller itself is polled with, so the picture
// follows any change to the mapping. Laid out left to right in every language (Roy: the layout is never mirrored); only the
// Hebrew lines run right to left inside their labels.
import { padMap } from './gamepad.js';
import { ACTION } from './keys.js';
import { isOnline } from './mode.js';
import { glyph } from './padui.js';

const X3 = (he, en, es) => ({ he, en, es });
// a short name for every action the controller can do in play (keys.js ACTION's name is used for anything not here)
const ACT = {
  attack: X3('מכה', 'Strike', 'Golpe'), block: X3('מגן', 'Shield', 'Escudo'), dodge: X3('גלגול', 'Roll', 'Rodar'),
  interact: X3('פעולה: לדבר, לרכוב, לעלות לסירה', 'Use: talk, ride, board', 'Usar: hablar, montar, embarcar'),
  skill0: X3('כישור 1', 'Skill 1', 'Habilidad 1'), skill1: X3('כישור 2', 'Skill 2', 'Habilidad 2'), skill2: X3('כישור 3', 'Skill 3', 'Habilidad 3'),
  skill3: X3('כוח עליון', 'Ultimate', 'Definitiva'), skill4: X3('כישור 4', 'Skill 4', 'Habilidad 4'),
  potion0: X3('שיקוי חיים', 'Health potion', 'Poción de vida'), potion1: X3('שיקוי מאנה', 'Mana potion', 'Poción de maná'),
  whistle: X3('לקרוא לרכוב', 'Call mount', 'Llamar montura'), map: X3('מפת העולם', 'World map', 'Mapa del mundo'),
  padmenu: X3('תפריט צד: כל החלונות', 'Side menu: every window', 'Menú lateral: todas las ventanas'),
  pause: isOnline() ? X3('הגדרות', 'Settings', 'Ajustes') : X3('הפסקה והגדרות', 'Pause and settings', 'Pausa y ajustes'), // (nopause: online the settings don't pause)
  inventory: X3('התיק', 'Satchel', 'Morral'), skills: X3('חלון הכישורים', 'Skills window', 'Ventana de habilidades'), quests: X3('יומן המשימות', 'Quest log', 'Diario de misiones'),
  sprint: X3('ריצה (הפעלה / כיבוי)', 'Run (on / off)', 'Correr (sí / no)'), move: X3('תנועה', 'Move', 'Mover'), aim: X3('כיוון המכות', 'Aim', 'Apuntar'),
};
export const PAD_TEXT = {
  title: X3('השלט', 'The controller', 'El mando'),
  hold: X3('בהחזקה', 'hold', 'mantener'),
  charged: X3('בהחזקה: מכה טעונה', 'Hold: charged blow', 'Mantener: golpe cargado'),
  press: X3('לחיצה: ', 'Click the stick: ', 'Pulsar el stick: '),
  withView: X3('View + {b}: ', 'Hold View + {b}: ', 'View + {b}: '),
  tapView: X3('לחיצה', 'Tap', 'Pulsar'),
  ls: X3('סטיק שמאלי', 'Left stick', 'Stick izquierdo'), rs: X3('סטיק ימני', 'Right stick', 'Stick derecho'),
  dpad: X3('חיצים', 'D-pad', 'Cruceta'),
  menus: X3('בחלונות: חיצים או סטיק שמאלי לבחירה · A בחירה / שימוש · X משני · Y מידע · B חזרה · LB / RB לשוניות · LT / RT בין חלונות · סטיק ימני גלילה',
    'In windows: D-pad or left stick to choose · A select / use · X secondary · Y info · B back · LB / RB tabs · LT / RT between windows · right stick scrolls',
    'En ventanas: cruceta o stick izquierdo para elegir · A elegir / usar · X secundaria · Y info · B atrás · LB / RB pestañas · LT / RT entre ventanas · stick derecho desplaza'),
  bank2: X3('LT + {b}: כישור {n}', 'Hold LT + {b}: skill {n}', 'LT + {b}: habilidad {n}'),
  zoom: X3('View + סטיק ימני: זום', 'Hold View + right stick: zoom', 'View + stick derecho: zoom'),
};

// a line too long for its side of the picture (Spanish, a long skill name) is set a little smaller, never cut: measured with
// the label's own font on a canvas, so it needs no layout (the pane may still be hidden when it is drawn)
let mctx = null;
function fitSize(text, size, weight, room) {
  try {
    mctx ||= document.createElement('canvas').getContext('2d');
    const fam = getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim() || 'sans-serif';
    mctx.font = `${weight} ${size}px ${fam}`;
    const w = mctx.measureText(text).width;
    return w > room ? Math.max(10, Math.floor(size * room / w * 10) / 10) : size;
  } catch { return size; }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nameOf = (t, a) => t(ACT[a] || ACTION[a]?.name || { en: a });

// the pad, in the picture's own units (viewBox 820 x 400); every control: where it is, and the side its label goes
const BODY = 'M312 150C350 142 470 142 508 150C542 157 558 190 568 234C580 286 578 326 553 338C530 348 512 330 500 310C490 292 478 284 460 284L360 284C342 284 330 292 320 310C308 330 290 348 267 338C242 326 240 286 252 234C262 190 278 157 312 150Z';
const PTS = {
  LT: { x: 324, y: 119, w: 52, h: 24, tip: [324, 107] }, RT: { x: 496, y: 119, w: 52, h: 24, tip: [496, 107] },
  LB: { x: 321, y: 141, w: 70, h: 12, tip: [289, 137] }, RB: { x: 499, y: 141, w: 70, h: 12, tip: [531, 137] },
  VIEW: { x: 388, y: 180, w: 16, h: 11, tip: [379, 180] }, MENU: { x: 432, y: 180, w: 16, h: 11, tip: [441, 180] },
  LS: { x: 338, y: 202, r: 23 }, RS: { x: 452, y: 252, r: 23 }, DPAD: { x: 368, y: 252, r: 22 },
  Y: { x: 482, y: 180, r: 10 }, X: { x: 460, y: 202, r: 10 }, B: { x: 504, y: 202, r: 10 }, A: { x: 482, y: 224, r: 10 },
};
const COL_L = 232, COL_R = 588; // the chips' inner edges (the leaders start 4 px past them)

// the callouts, read from the mapping. Each: control, side, row (its first line's baseline), elbow x, chip, lines
function callouts(t) {
  const gl = (k) => glyph({ VIEW: 'View', MENU: 'Menu' }[k] || k), M = padMap(), B = M.buttons, nm = (a) => nameOf(t, a);
  const act = (b) => M.press[B[b]] || M.hold[B[b]] || M.toggle[B[b]] || null;
  const btn = (b) => { // a button's own line, and "(hold)" for one that is held
    const a = act(b); if (!a) return null;
    const held = M.hold[B[b]] && a !== 'attack';
    return held ? `${nm(a)} (${t(PAD_TEXT.hold)})` : nm(a);
  };
  const sub = (b) => (M.hold[B[b]] === 'attack' && isOnline() ? [t(PAD_TEXT.charged)] : []); // (Roy 06.12: the campaign has no charged blow)
  const shifts = Object.entries(M.view.shift).map(([i, a]) => t(PAD_TEXT.withView).replace('{b}', gl(Object.keys(B).find((k) => B[k] === +i))) + nm(a));
  const bank2 = Object.entries(M.bank2 || {}).map(([i, a]) => t(PAD_TEXT.bank2).replace('{b}', gl(Object.keys(B).find((k) => B[k] === +i))).replace('{n}', +a.slice(5) + 1));
  const dir = (k, g) => (M.press[B[k]] ? `${g} ${nm(M.press[B[k]])}` : null);
  const pressOf = (b) => { const a = M.press[B[b]] || M.toggle[B[b]]; return a ? [t(PAD_TEXT.press) + nm(a)] : []; };
  const L = [
    { c: 'LT', row: 52, elbow: 268, chip: gl('LT'), lines: [btn('LT'), ...bank2] },
    { c: 'LB', row: 100, elbow: 268, chip: gl('LB'), lines: [btn('LB'), ...sub('LB')] },
    { c: 'VIEW', row: 156, elbow: 268, chip: gl('View'), lines: [`${nm(M.view.tap)} (${t(PAD_TEXT.tapView)})`, ...shifts] },
    { c: 'LS', row: 232, elbow: 268, chip: 'LS', lines: [`${t(PAD_TEXT.ls)}: ${nm(M.sticks.left)}`, ...pressOf('L3')] },
    { c: 'DPAD', row: 300, elbow: 268, chip: '✚', lines: [t(PAD_TEXT.dpad), [dir('UP', '▲'), dir('DOWN', '▼')].filter(Boolean).join(' · '), [dir('LEFT', '◀'), dir('RIGHT', '▶')].filter(Boolean).join(' · ')] },
  ];
  const R = [
    { c: 'RT', row: 52, elbow: 552, chip: gl('RT'), lines: [btn('RT'), ...sub('RT')] },
    { c: 'RB', row: 98, elbow: 552, chip: gl('RB'), lines: [btn('RB'), ...sub('RB')] },
    { c: 'MENU', row: 144, elbow: 500, chip: gl('Menu'), lines: [btn('MENU')] },
    { c: 'Y', row: 188, elbow: 552, chip: gl('Y'), lines: [btn('Y'), ...sub('Y')] },
    { c: 'X', row: 230, elbow: 552, chip: gl('X'), lines: [btn('X'), ...sub('X')] },
    { c: 'B', row: 272, elbow: 552, chip: gl('B'), lines: [btn('B'), ...sub('B')] },
    { c: 'A', row: 314, elbow: 552, chip: gl('A'), lines: [btn('A'), ...sub('A')] },
    { c: 'RS', row: 362, elbow: 552, chip: 'RS', lines: [`${t(PAD_TEXT.rs)}: ${nm(M.sticks.right)}`, ...pressOf('R3'), t(PAD_TEXT.zoom)] },
  ];
  return [...L.map((o) => ({ ...o, side: 'L' })), ...R.map((o) => ({ ...o, side: 'R' }))].filter((o) => o.lines[0]);
}

// where a leader lands on its control: a set point, or the round control's rim facing the elbow
function tipOf(p, ex, ey) {
  if (p.tip) return p.tip;
  const dx = ex - p.x, dy = ey - p.y, l = Math.hypot(dx, dy) || 1;
  return [p.x + dx / l * (p.r + 3), p.y + dy / l * (p.r + 3)];
}

// the pad in two layers: its body (under the leaders) and its controls (over them, so a leader that passes under a
// button stops at its rim)
const BASE = `<path class="pd-body" d="${BODY}"/><path class="pd-in" d="M330 168C356 162 464 162 490 168"/><circle class="pd-in" cx="410" cy="160" r="8"/>`;
function padControls() {
  const P = PTS, rr = (p, rx) => `<rect class="pd-ctl" x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="${rx}"/>`;
  const stick = (p) => `<circle class="pd-ctl" cx="${p.x}" cy="${p.y}" r="${p.r}"/><circle class="pd-in" cx="${p.x}" cy="${p.y}" r="${p.r - 8}"/>`;
  const D = P.DPAD, a = 7, l = 21;
  const cross = `<path class="pd-ctl" d="M${D.x - a} ${D.y - l}h${2 * a}v${l - a}h${l - a}v${2 * a}h${-(l - a)}v${l - a}h${-2 * a}v${-(l - a)}h${-(l - a)}v${-2 * a}h${l - a}z"/>`;
  const face = ['Y', 'X', 'B', 'A'].map((k) => `<circle class="pd-ctl" cx="${P[k].x}" cy="${P[k].y}" r="${P[k].r}"/><text class="pd-fl" x="${P[k].x}" y="${P[k].y + 4.5}">${glyph(k)}</text>`).join('');
  return `${rr(P.LT, 8)}${rr(P.RT, 8)}${rr(P.LB, 6)}${rr(P.RB, 6)}${rr(P.VIEW, 3)}${rr(P.MENU, 3)}${stick(P.LS)}${stick(P.RS)}${cross}${face}`;
}

// the picture as an element: <figure class="paddia"> with the SVG and the windows' line under it. t: the text function (i18n.js)
export function padDiagram(t, lang = document.documentElement.lang || 'en') {
  css();
  const rtl = lang === 'he';
  const parts = callouts(t).map((o) => {
    const p = PTS[o.c], L = o.side === 'L', y0 = o.row - 5;
    const cw = Math.max(26, 12 + o.chip.length * 8.5);
    const chipX = L ? COL_L - cw : COL_R, start = L ? COL_L + 4 : COL_R - 4;
    const [tx, ty] = tipOf(p, o.elbow, y0);
    const lead = `M${start} ${y0}H${o.elbow}L${tx.toFixed(1)} ${ty.toFixed(1)}`;
    // the text beyond the chip: in Hebrew its start is its right end, so the anchors swap (the layout itself does not)
    const textX = L ? chipX - 8 : chipX + cw + 8, anchor = (L !== rtl) ? 'end' : 'start';
    const room = L ? textX - 6 : 820 - textX - 6;
    const lines = o.lines.map((s, i) => { const sz = i ? 13.5 : 16, f = fitSize(s, sz, i ? 500 : 600, room);
      return `<text class="${i ? 'pd-sub' : 'pd-main'}" x="${textX}" y="${o.row + i * 17}" text-anchor="${anchor}" direction="${rtl ? 'rtl' : 'ltr'}"${f !== sz ? ` style="font-size:${f}px"` : ''}>${esc(s)}</text>`; }).join('');
    return {
      lead: `<path class="pd-halo" d="${lead}"/><path class="pd-lead" d="${lead}" marker-end="url(#pd-arrow)"/><circle class="pd-dot" cx="${start}" cy="${y0}" r="2.6"/>`,
      label: `<g class="pd-label" data-c="${o.c}"><rect class="pd-chip" x="${chipX}" y="${y0 - 11}" width="${cw}" height="22" rx="5"/><text class="pd-ck" x="${chipX + cw / 2}" y="${y0 + 4.5}">${esc(o.chip)}</text>${lines}</g>`,
    };
  });
  const fig = document.createElement('figure');
  fig.className = 'paddia'; fig.dir = 'ltr';
  fig.innerHTML = `<svg viewBox="0 0 820 400" role="group" aria-label="${esc(t(PAD_TEXT.title))}" xmlns="http://www.w3.org/2000/svg">
    <defs><marker id="pd-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--gold)"/></marker></defs>
    <g class="pd-pad">${BASE}</g>
    ${parts.map((x) => x.lead).join('')}
    <g class="pd-top">${padControls()}</g>
    ${parts.map((x) => x.label).join('')}
  </svg><figcaption class="pd-menus" dir="${rtl ? 'rtl' : 'ltr'}">${esc(t(PAD_TEXT.menus))}</figcaption>`;
  return fig;
}

const CSS = `.paddia{margin:2px 0 0;padding:10px 8px 10px;border-radius:var(--gw-rad-md,12px);background:var(--gw-box,rgba(255,255,255,.035));box-shadow:var(--gw-box-line,inset 0 0 0 1px rgba(226,173,72,.18))}
.paddia svg{display:block;width:100%;height:auto;overflow:visible}
.paddia .pd-body{fill:rgba(255,255,255,.04);stroke:var(--gold);stroke-width:2.2;stroke-linejoin:round}
.paddia .pd-in{fill:none;stroke:rgba(226,173,72,.45);stroke-width:1.4}
.paddia .pd-ctl{fill:#1f141a;stroke:var(--gold);stroke-width:1.8;stroke-linejoin:round}
.paddia .pd-fl{fill:var(--parch-hi);font:700 12px/1 var(--font-body,sans-serif);text-anchor:middle}
.paddia .pd-halo{fill:none;stroke:#140b10;stroke-width:4.5;stroke-linecap:round;stroke-linejoin:round}
.paddia .pd-lead{fill:none;stroke:var(--gold);stroke-width:1.4;stroke-linejoin:round}
.paddia .pd-dot{fill:var(--gold)}
.paddia .pd-chip{fill:rgba(255,255,255,.07);stroke:rgba(226,173,72,.7);stroke-width:1.2}
.paddia .pd-ck{fill:var(--gold);font:700 13px/1 var(--font-body,sans-serif);text-anchor:middle}
.paddia .pd-main{fill:var(--parch-hi);font:600 16px/1 var(--font-body,sans-serif)}
.paddia .pd-sub{fill:var(--parch-2);font:500 13.5px/1 var(--font-body,sans-serif)}
.paddia .pd-menus{margin:6px 6px 0;font:500 14px/1.4 var(--font-body,sans-serif);color:var(--parch-3);text-align:center}`;
function css() { if (document.getElementById('paddia-css')) return; const s = document.createElement('style'); s.id = 'paddia-css'; s.textContent = CSS; document.head.appendChild(s); }
