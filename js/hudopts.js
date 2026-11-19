// HUD options (Roy 30.10: "more options for a new HUD ... denser, while everything reads better ... 5 options, I'll
// choose"). Five looks for the HUD (the stats plate, the skill bar, the objective and quest panels, the minimap's clock,
// the centre note and the "Received" cards), each one class on #ui (hud-o1 ... hud-o5) and rules scoped to it in
// js/hudopts.css. No markup changes: the ornaments are pseudo-elements painted with the small pixel sprites drawn here.
// Options 6 and 7 (Roy 31.10: "option 2's arrangement, option 1's design, the HP / MP / EXP numbers inside the bars like
// today; make 2 options of this"): option 2's layout (the level at the start of the stats, HP | MP over ST | EXP, the
// stats over the skill row) in option 1's lacquer, Greek key and bronze rivets, the figures inside the bars.
// Option 8 (Roy 31.10, replaces 1-7: "the design one to one as today, change nothing; the bars (mana, health, stamina,
// EXP) and the level move to the left side, the gaps between the skill squares and between the bars tighter, so the whole
// HUD comes out a bit smaller although nothing shrinks"): today's plate, colours, fonts, bars and slots at today's sizes,
// laid out as one low strip, the level and the four bars stacked on the left of the skill row. Layout and spacing only.
// Roy 31.10 picked option 8 ("option 8 is the right one; make sure its design is identical to the current state, and round
// the skill squares' corners very slightly"): it is the HUD everyone sees (HUD_DEFAULT = 8), with slightly rounded slots.
//   ?hud=1 ... ?hud=8   one option;  no flag: HUD_DEFAULT;  ?hud=0: the HUD before 31.10 (two rows)
// To change the HUD everyone sees, set HUD_DEFAULT to its number (one line).
export const HUD_DEFAULT = 8;

export const HUD_OPTIONS = {
  1: { name: 'Meander Rail', motif: 'Greek key, bronze rivets', desc: 'One low lacquer rail: level, bars and skills in a single row, the numbers in gold beside each bar, a gold Greek-key edge and four bronze rivets.' },
  2: { name: 'Laurel Crest', motif: 'laurel wreath and sprigs', desc: 'No plates at all: the bars and the quest panels float over the world as quiet gold text, the level sits in a pixel laurel wreath and two sprigs close the skill row.' },
  3: { name: 'Ionic Stoa', motif: 'Ionic capitals, dentils, fluting', desc: 'A dark basalt stoa: two Ionic capitals crown the plate, a dentil cornice runs over it and the HP and MP figures sit in stone tablets at the ends of the bars.' },
  4: { name: 'Serpent Coil', motif: 'serpent heads, scales, coiled ring', desc: 'The bars flank the skill row like two serpents, HP to the left and MP to the right, the level coiled in a verdigris ring above and the EXP a thin line underneath.' },
  5: { name: 'Black-Figure', motif: 'amphora, owl, running wave', desc: 'Painted-vase colours: black glaze with terracotta bands, a narrow neck of bars over a wide body of skills, the level in an amphora and a running-wave border.' },
  6: { name: 'Meander Plate', motif: 'Greek key, bronze rivets', desc: "Option 2's arrangement on one lacquer plate: the level square and the HP | MP over ST | EXP bars above the skill row, the gold labels beside the bars, the figures inside them, a Greek-key edge along the top and a rivet at each corner." },
  7: { name: 'Meander Tiers', motif: 'Greek key, bronze rivets, stepped base', desc: "Option 2's arrangement as two stacked lacquer rails: a narrower stats rail stands on the wider skill rail like a stepped base, labels and figures both inside thicker bars, the Greek key on the top rail's crown and under the bottom rail." },
  8: { name: 'Today, One Strip', motif: "today's plate", desc: "Today's HUD as it is, one low strip instead of two rows: the level medallion and the HP, MP, ST and EXP bars stacked on the left of the skill row, the gaps between the bars and between the skill squares tighter; nothing smaller." },
};

const MAX = 8;
const CLASSES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'hud-o' + n);
export function hudOption() {
  let n = HUD_DEFAULT;
  try { const q = new URLSearchParams(location.search).get('hud'); if (q != null && q !== '') n = +q; } catch { /* no location */ }
  return Number.isInteger(n) && n >= 0 && n <= MAX ? n : HUD_DEFAULT;
}
// put option n (0 = today's) on the HUD root; the sprites are drawn the first time an option is used
export function applyHudOption(root, n) {
  if (!root) return 0;
  n = Number.isInteger(+n) && +n >= 0 && +n <= MAX ? +n : 0;
  root.classList.remove(...CLASSES);
  if (n) { installHudArt(); loadCss(); root.classList.add('hud-o' + n); }
  root.dataset.hud = String(n);
  return n;
}

// EXP bar options (Roy 19.11: "move the EXP bar down to the bottom part of the HUD, nicely; 3 options; everything in a
// tidy grid; don't change the HUD's shape"). On HUD option 8 (desktop), one class on #ui (exp-b1 ... exp-b3) moves the EXP
// bar out of the stacked bars to the bottom of the plate; the plate's size, outline and corners stay as they are.
//   ?expbar=1  Rim line: a thin gold pill along the plate's bottom edge, the whole width (numbers on hover)
//   ?expbar=2  Stats footer: a row under the level and HP / MP / ST, "EXP" under the medallion, the % in the bar
//   ?expbar=3  Segmented rail: a 20-step bar under the whole bar to the last potion, "EXP" and the % inside it
//   no flag: EXPBAR_DEFAULT (3);  ?expbar=0: the EXP bar where it was before 19.11
// Roy 19.11 picked option 3 (the segmented rail): it is the HUD everyone sees. ?expbar=0: the EXP bar where it was.
export const EXPBAR_DEFAULT = 3;
const EXPBAR_CLASSES = ['exp-b1', 'exp-b2', 'exp-b3'];
export function expbarOption() {
  let n = EXPBAR_DEFAULT;
  try { const q = new URLSearchParams(location.search).get('expbar'); if (q != null && q !== '') n = +q; } catch { /* no location */ }
  return Number.isInteger(n) && n >= 0 && n <= EXPBAR_CLASSES.length ? n : EXPBAR_DEFAULT;
}
export function applyExpbar(root, n) {
  if (!root) return 0;
  n = Number.isInteger(+n) && +n >= 0 && +n <= EXPBAR_CLASSES.length ? +n : 0;
  root.classList.remove(...EXPBAR_CLASSES);
  if (n) { loadCss(); root.classList.add('exp-b' + n); }
  root.dataset.expbar = String(n);
  return n;
}

// the options' rules (js/hudopts.css), loaded the first time an option is used (the launcher's build has them in style.css)
function loadCss() {
  if (typeof document === 'undefined' || document.getElementById('so-hudopts-css') || !import.meta.url) return;
  const l = document.createElement('link'); l.id = 'so-hudopts-css'; l.rel = 'stylesheet'; l.href = new URL('./hudopts.css', import.meta.url).href;
  document.head.appendChild(l);
}
// ---------------------------------------------------------------- the ornaments (crisp, limited palette, 1px outlines)
const P = {
  k: '#140b12', G: '#fff1b8', g: '#f6d67a', B: '#e2ad48', b: '#ad7430', d: '#6b4024',
  e: '#9be3b0', E: '#3fae74', n: '#1f6a48', m: '#0f3a28', y: '#ffd84a', r: '#d8402f',
  t: '#d8743c', T: '#9a4a22', c: '#f0d9b5', K: '#0d0808',
  s: '#ece6da', S: '#bdb3a2', z: '#7d7466',
};
const SPR = {
  // a laurel sprig, stem from the left, the tip to the right (mirrored for the other side)
  laurel: [
    '..........kk....',
    '...kk....kBgk...',
    '..kBgk..kBgGk.k.',
    '.kBgGkkkBgGkkkgk',
    'kddbbbbbbbbbbbbgk',
    '.kbdkkkbdkkkkdbk',
    '..kbdk..kbdk.kk.',
    '...kk....kk.....',
  ],
  // the Greek key, one 8 px period; repeats along x
  key: [
    'gggggggg',
    '........',
    'gggggg..',
    '.....g..',
    'ggg..g..',
    'g.g..g..',
    'g.gggg..',
    'g.......',
    'gggggggg',
  ],
  rivet: [
    '.kkk.',
    'kGgbk',
    'kgbdk',
    'kbddk',
    '.kkk.',
  ],
  // an Ionic capital: two volutes on an abacus
  capital: [
    'kkkkkkkkkkkkkkkkkkkk',
    'kssssssssssssssssssk',
    'kkkkkkkkkkkkkkkkkkkk',
    '.kkkkk........kkkkk.',
    'kSssSk.kkkkkk.kSssSk',
    'ksk.SskSSSSSSksS.ksk',
    'kskzkSssssssssSkzksk',
    'kSssSkkkkkkkkkkSssSk',
    '.kkkk..kSSSSk..kkkk.',
    '.......kszzSk.......',
  ],
  // dentils (one period)
  dentil: [
    'SSSSSS',
    'ss.ss.',
    'ss.ss.',
    'zz.zz.',
  ],
  // a serpent's head looking right
  snake: [
    '....kkkkk....',
    '..kkeEEEEkk..',
    '.keEEEEkyEEk.',
    'kEEEnEEkkEEEk',
    'kEnnnnEEEEEEkrr',
    '.knmmnnnnnnk.r.',
    '..kkmmmmmkk..r',
    '....kkkkk.....',
  ],
  // scales (one period, 6 x 4)
  scale: [
    'nEEEEn',
    'mnEEnm',
    'EEnmEE',
    'EnmmnE',
  ],
  // the owl of Athena (black-figure: terracotta on black)
  owl: [
    '.t.....t.',
    '.tt...tt.',
    'tttttttt.',
    'tccttcct.',
    'tcKttcKt.',
    'tttTTttt.',
    '.ttTTtt..',
    '.tTttTt..',
    '.ttttTt..',
    '..t..t...',
  ],
  amphora: [
    '...tttttt...',
    '....tTTt....',
    '.tt.tTTt.tt.',
    't..ttTTtt..t',
    't.tTTTTTTt.t',
    '.ttTTTTTTtt.',
    '..tTTTTTTt..',
    '..tTTTTTTt..',
    '..tTTTTTTt..',
    '...tTTTTt...',
    '....tTTt....',
    '...tttttt...',
  ],
  // the running wave (Vitruvian scroll), one 8 px period, terracotta on black
  wave: [
    '........',
    '...tttt.',
    '..t...tt',
    '.t..tt.t',
    't..t.t.t',
    't...tt.t',
    'tt....t.',
    'tttttt..',
  ],
};
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; }
function sprite(rows, pal = {}) {
  const PP = { ...P, ...pal }, w = Math.max(...rows.map((r) => r.length)), c = cnv(w, rows.length), x = c.getContext('2d');
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = PP[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } } });
  return c;
}
function flip(c) { const o = cnv(c.width, c.height), x = o.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return o; }
// a pixel laurel wreath (open at the top) round a dark disc: leaves set along two arcs
function wreath(S = 30) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, px = (i, j, col) => { x.fillStyle = col; x.fillRect(Math.round(i), Math.round(j), 1, 1); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const d = Math.hypot(i - m, j - m); if (d <= m - 4.2) px(i, j, d > m - 5.4 ? P.k : '#24161e'); }
  const R = m - 2;
  for (const side of [-1, 1]) for (let k = 0; k < 7; k++) {
    const a = Math.PI / 2 + side * (0.25 + k * 0.38), cx = m + Math.cos(a) * R, cy = m + Math.sin(a) * R;
    const tx = -Math.sin(a) * side, ty = Math.cos(a) * side; // along the arc, toward the top
    for (let s = -1; s <= 1; s++) { px(cx + tx * s + Math.cos(a) * 1.2, cy + ty * s + Math.sin(a) * 1.2, s === 1 ? P.G : P.g); px(cx + tx * s - Math.cos(a) * 1.1, cy + ty * s - Math.sin(a) * 1.1, s === -1 ? P.d : P.b); }
    px(cx, cy, P.B);
  }
  px(m - 0.5, S - 2, P.b); px(m + 0.5, S - 2, P.b); px(m, S - 1, P.d);
  return c;
}
// the serpent's coil: a ring of scales (green with gold rivets)
function coil(S = 30) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, R = S / 2 - 0.3;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i - m, dy = j - m, d = Math.hypot(dx, dy); let col = null;
    if (d <= R) col = P.k;
    if (d <= R - 1) { const a = Math.atan2(dy, dx), band = ((a * 7 / Math.PI) % 1 + 1) % 1; const lit = (-dx - dy) / (d || 1); col = band < 0.18 ? P.m : lit > 0.3 ? P.e : lit > -0.4 ? P.E : P.n; }
    if (d <= R - 4) col = P.k;
    if (d <= R - 5) col = '#13201a';
    if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
  }
  return c;
}
let drawn = false;
export function installHudArt() {
  if (drawn || typeof document === 'undefined') return; drawn = true;
  const st = document.documentElement.style, set = (n, c) => st.setProperty('--ho-' + n, `url("${c.toDataURL()}")`);
  const laurel = sprite(SPR.laurel);
  set('laurel-r', laurel); set('laurel-l', flip(laurel));
  set('key', sprite(SPR.key)); set('key-b', sprite(SPR.key, { g: '#c9973f' }));
  set('rivet', sprite(SPR.rivet));
  set('capital', sprite(SPR.capital)); set('dentil', sprite(SPR.dentil));
  const sn = sprite(SPR.snake); set('snake-r', sn); set('snake-l', flip(sn));
  set('scale', sprite(SPR.scale));
  set('owl', sprite(SPR.owl)); set('amphora', sprite(SPR.amphora)); set('wave', sprite(SPR.wave));
  set('wreath', wreath()); set('coil', coil());
}
