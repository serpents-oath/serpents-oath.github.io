// Every on-screen widget of The Serpent's Oath: HUD, dialogue, menus, world map, inventory, quests.
// Look (characters-sheet.jpg): aged parchment, dark-brown ink, bronze/gold trims, Greek meander bands,
// skull-and-bat emblems, crisp pixel edges. All ornaments are tiny pixel-art sprites generated below and
// handed to style.css as CSS custom properties (--mz, --emblem, --pi-<icon> ...).
import { t, UI, NAMES } from './i18n.js';
import * as I18N from './i18n.js';
import { input, consume } from './input.js';
import { keys as KEYS, actionKey } from './keys.js';
import { audio } from './audio.js';
import { CRIT_BASE, itemOf, itemLevel } from './weapons.js';
import { GRADES, gradeIndex } from './progress.js';
import { save, localLoad } from './save.js';

const LANGV = () => I18N.LANG;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
function h(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const tx = (o) => esc(t(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sfx = (n) => { try { audio.sfxPlay(n); } catch (e) { /* audio not started yet */ } };
const fmt = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RARITIES = ['common', 'rare', 'epic', 'legendary'];
const rar = (r) => (RARITIES.includes(r) ? r : 'common');
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const lum = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return 1;
  const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

// =====================================================================================
// pixel art
// =====================================================================================
const PAL = {
  k: '#1a110b', K: '#3a2416', b: '#5c3b20', n: '#8a5a2b', N: '#b07a44',
  B: '#9a6a26', g: '#d29a3a', G: '#f2cf72', Y: '#fff1b8',
  w: '#efe6cf', s: '#bfb293', S: '#857a64',
  r: '#c8322f', R: '#7c1616', o: '#ff8a2a', y: '#ffd04a',
  u: '#3f7fe0', U: '#a9d0ff', d: '#1d3a7a',
  t: '#7af0dc', T: '#2fc0ac', D: '#0f5249',
  e: '#62c457', E: '#2e7a2a',
  v: '#55657a', V: '#93a7ba',
  p: '#ecdfc0', P: '#c9b68a',
  m: '#8d929c', M: '#d6dae2',
  x: '#8a4fd8', X: '#d9a8ff', z: '#2a1446',
};
const mirror = (rows) => rows.map((r) => r + r.slice(0, -1).split('').reverse().join(''));
const SPR = {
  emblem: mirror([
    'k.............',
    'kk............',
    'kVk........kkk',
    'kVVk......kwww',
    'kVVVkk...kwwww',
    'kvVVVVkkkkwkkw',
    'kvvVVVVVVkwkkw',
    'kvkvvVVVVkswwk',
    'kk.kvvkvk.kwww',
    'k...kk.k...kwk',
    '...........kkk',
  ]),
  meander: [
    'qqqqqqqqqq',
    '..........',
    'qqqqqqqqq.',
    'q.......q.',
    'q.qqqqq.q.',
    'q.q...q.q.',
    'q.q.q.q.q.',
    'q.q.q...q.',
    'q.q.qqqqq.',
    'q.q.......',
    'q.qqqqqqqq',
    '..........',
    'qqqqqqqqqq',
  ],
  rivet: [
    '..kkk..',
    '.kGGgk.',
    'kGYGgBk',
    'kGGgBBk',
    'kgggBBk',
    '.kBBBk.',
    '..kkk..',
  ],
  arrow: [
    'kk..........',
    'kGkk........',
    'kGGGkk......',
    '.kGGGGkk....',
    '.kGGGGGGkk..',
    '..kYGGGGGGBk',
    '.kBgggggBkk.',
    '.kBBBBBkk...',
    'kBBBkk......',
    'kBkk........',
    'kk..........',
  ],
  // the guide's pointer: a gilded Greek spear-point (tip right) on a bronze socket, a bright midrib, lit from above
  goal: [
    '.....kkkk........',
    '....kGGGGkkk.....',
    'kkk.kYGGGGGGkkk..',
    'kBBkkGGGGGGGGGkk.',
    'kgBkkYYYYYYYYYYYk',
    'kBBkkgggggggggkk.',
    'kkk.kBgggggBkkk..',
    '....kBBBBkkk.....',
    '.....kkkk........',
  ],
  compass: [
    '.....k.....',
    '....kGk....',
    '....kGk....',
    '...kGGgk...',
    '.kkkGYgkkk.',
    'kGGGYkYgggk',
    '.kkkgYBkkk.',
    '...kggBk...',
    '....kBk....',
    '....kBk....',
    '.....k.....',
  ],
  bag: [
    '....kkkk....',
    '...kbnnbk...',
    '...kk..kk...',
    '..kkkkkkkk..',
    '.kNNNNNNNNk.',
    'kbnnnnnnnnbk',
    'kbkkkGGkkkbk',
    'kbnnnGgnnnbk',
    'kbnnnnnnnnbk',
    'kbbnnnnnnbbk',
    '.kbbbbbbbbk.',
    '..kkkkkkkk..',
  ],
  pause: [
    '............',
    '.kkkk..kkkk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kgBk..kgBk.',
    '.kkkk..kkkk.',
    '............',
  ],
  close: [
    'kk......kk',
    'kRk....kRk',
    '.kRk..kRk.',
    '..kRkkRk..',
    '...kRRk...',
    '...kRRk...',
    '..kRkkRk..',
    '.kRk..kRk.',
    'kRk....kRk',
    'kk......kk',
  ],
  quest: [
    '..kkkk..',
    '.kYGGgk.',
    '.kGGGgk.',
    '.kGGGgk.',
    '..kGgk..',
    '..kGgk..',
    '..kGgk..',
    '...kk...',
    '..kkkk..',
    '..kGgk..',
    '..kggk..',
    '..kkkk..',
  ],
  // round 22 (Roy): a quest V can take (the "!" above is now one under way)
  qmark: [
    '..kkkkkk..',
    '.kYGGGGgk.',
    'kYGgkkkGgk',
    'kGgk..kGgk',
    '.kk..kGGgk',
    '....kGGgk.',
    '...kGGgk..',
    '...kGgk...',
    '....kk....',
    '...kkkk...',
    '...kGgk...',
    '...kkkk...',
  ],
  waystone: [
    '....kkkk....',
    '...kMMmmk...',
    '...kMmmmk...',
    '...kMUUmk...',
    '...kMmUmk...',
    '...kMUUmk...',
    '...kMmmmk...',
    '..kMMmmmmk..',
    '..kMmmmmmk..',
    '.kkkkkkkkkk.',
    '.kmmmmmmmmk.',
    '.kkkkkkkkkk.',
  ],
  village: [
    '.....kk.....',
    '....krrk....',
    '...krrrRk...',
    '..krrrrrRk..',
    '.krrrrrrrRk.',
    'kkkkkkkkkkkk',
    '.kwwwwwwwsk.',
    '.kwkkwwwwsk.',
    '.kwkkwkkwsk.',
    '.kwwwwkbwsk.',
    '.kwwwwkbwsk.',
    '.kkkkkkkkkk.',
  ],
  landmark: [
    '.....kk.....',
    '...kkwwkk...',
    '.kkwwwwwwkk.',
    'kkkkkkkkkkkk',
    'kwkkwkkwkkwk',
    'kwkkwkkwkkwk',
    'kwkkwkkwkkwk',
    'kwkkwkkwkkwk',
    'kskkskkskksk',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwsk',
    'kkkkkkkkkkkk',
  ],
  portal: [
    '....kkkk....',
    '..kkxxxxkk..',
    '.kxxXXXXxxk.',
    '.kxXzzzzXxk.',
    'kxXzzttzzXxk',
    'kxXztzzzzXxk',
    'kxXzzzztzXxk',
    'kxXzzttzzXxk',
    '.kxXzzzzXxk.',
    '.kxxXXXXxxk.',
    '..kkxxxxkk..',
    '....kkkk....',
  ],
  ferry: [ // ferry.js: a port's ferry and her captain (a sailing ship on the water)
    '.....kk.....',
    '....kwrk....',
    '...kwwrrk...',
    '..kwwwrrrk..',
    '..kwwwrrrk..',
    '...kkkKkk...',
    '.....kK.....',
    'kk..kkKkk..k',
    'kNkkNNNNNkkN',
    '.kNNNnnnNNk.',
    'uukbbbbbbkuu',
    'UuuukkkkuuuU',
  ],
  dock: [
    '.....kk.....',
    '....kMmk....',
    '....kkkk....',
    '..kkkMmkkk..',
    '..kMMMmmmk..',
    '..kkkMmkkk..',
    'k...kMmk...k',
    'kk..kMmk..kk',
    'kMk.kMmk.kmk',
    '.kMkkMmkkmk.',
    '..kMMMmmmk..',
    '...kkkkkk...',
  ],
  horse: [
    '.......k.k..',
    '......kbkbk.',
    '.....kbnnbKk',
    '....kbnnnnKk',
    '...kbnknnnKk',
    '..kbnnnnnnKk',
    '.kbnnnnnnnKk',
    'kbnnnnnnnnKk',
    'knKnkkbnnnKk',
    'kkkk.kbnnnKk',
    '.....kbnnnKk',
    '.....kkkkkkk',
  ],
  city: [
    '......kk......',
    '.....krRk.....',
    '.kk.krrrRk.kk.',
    'krRkkkkkkkkrRk',
    'kkkkkwwwskkkkk',
    'kwskkwkkskkwsk',
    'kwskkwwwskkwsk',
    'kwskkkkkkkkwsk',
    'kwswwwwwwwwwsk',
    'kwswkwwwwkwwsk',
    'kwswwwkkwwwwsk',
    'kkkkkkkkkkkkkk',
  ],
  cave: [ // a cave mouth in a rock mound, a torch at its side (maps.js cave markers)
    '....kkkk....',
    '..kkmMMmkk..',
    '.kmMMMMMMmk.',
    'kmMMmkkmMmmk',
    'kMMkkkkkkmmk',
    'kMmkkkkkkkmk',
    'kmykkkkkkkmk',
    'kmokkkkkkkmk',
    'kkkkkkkkkkkk',
  ],
  hut: [
    '....kk....',
    '...knNk...',
    '..knNNNk..',
    '.knNNNNNk.',
    'kkkkkkkkkk',
    '.kwwwwwsk.',
    '.kwkbwwsk.',
    '.kwkbwwsk.',
    '.kkkkkkkk.',
  ],
  book: [
    '............',
    '.kkkk..kkkk.',
    'kpppPkkPpppk',
    'kpKKpkkpKKpk',
    'kppppkkppppk',
    'kpKKpkkpKKpk',
    'kppppkkppppk',
    'kPPPPkkPPPPk',
    '.kkkkRRkkkk.',
    '.....RR.....',
  ],
  horseshoe: [
    '...kkkkkk...',
    '.kkMMMMMMkk.',
    'kMMmkkkkmMMk',
    'kMmk....kmMk',
    'kMkk....kkMk',
    'kMmk....kmMk',
    'kMkk....kkMk',
    'kMmk....kmMk',
    'kMmk....kmMk',
    'kMMk....kMMk',
    'kkkk....kkkk',
    '............',
  ],
  player: [
    '......kk......',
    '.....kttk.....',
    '.....kttk.....',
    '....kttTTk....',
    '....kttTTk....',
    '...kttTTTTk...',
    '...kttTTTTk...',
    '..kttTTTTTTk..',
    '..kttTTTTTTk..',
    '.kttTTTTTTTTk.',
    '.ktTTTkkTTTTk.',
    'ktTTkk..kkTTTk',
    'kTkk......kkTk',
    'kk..........kk',
  ],
  sun: [
    '....yy....',
    '.y..yy..y.',
    '..yGGGGy..',
    '..GYYYYG..',
    'yyGYYYYGyy',
    'yyGYYYYGyy',
    '..GYYYYG..',
    '..yGGGGy..',
    '.y..yy..y.',
    '....yy....',
  ],
  sun6: ['.yGGy.', 'yGYYGy', 'GYYYYG', 'GYYYYG', 'yGYYGy', '.yGGy.'],
  moon6: ['..MMM.', '.MMm..', 'MMm...', 'MMm...', '.MMm..', '..MMM.'],
  potion: [
    '....kkkk....',
    '....knbk....',
    '....kkkk....',
    '....kwMk....',
    '...kkwMkk...',
    '..kwMMMMMk..',
    '.kwrrrrrrRk.',
    '.krwrrrrrRk.',
    '.krrrrrrrRk.',
    '.kRrrrrrRRk.',
    '..kRRRRRRk..',
    '...kkkkkk...',
  ],
  helm: [
    '....kkkk....',
    '..kkrrrrkk..',
    '.krrRRRRrrk.',
    '.kkkkkkkkkk.',
    '.kMMMMMMMmk.',
    'kMMMMMMMMmmk',
    'kMKKKMMKKKmk',
    'kMKKKMMKKKmk',
    'kMMMkMMkMMmk',
    'kMMMkKKkMmmk',
    '.kMMkKKkMmk.',
    '..kkk..kkk..',
  ],
  amulet: [
    '.k........k.',
    '.nk......kn.',
    '..n......n..',
    '..kn....nk..',
    '...n....n...',
    '...kn..nk...',
    '....kkkk....',
    '...kGGGGk...',
    '..kGgrrgGk..',
    '..kgrRRrgk..',
    '..kgrRRrgk..',
    '..kGgrrgBk..',
    '...kBggBk...',
    '....kkkk....',
  ],
  armor: [
    '.kkk....kkk.',
    'kGggkkkkggGk',
    'kgGGggggGGgk',
    '.kgGGggGGgk.',
    '.kggggggggk.',
    '.kgGgggggBk.',
    '.kggGgBgggk.',
    '.kkkkkkkkkk.',
    'knbnbnbnbnbk',
    'knbnbnbnbnbk',
    'kgkgkgkgkgkk',
    '.k.k.k.k.k..',
  ],
  boots: [
    '..kkkkkk....',
    '..kNnnnk....',
    '..kbbbbk....',
    '..knwnnk....',
    '..knnwnk....',
    '..knwnnk....',
    '..knnwnk....',
    '..knnnnkk...',
    '..knnnnnNkk.',
    '..knnnnnnnNk',
    '..kbbbbbbbbk',
    '..kkkkkkkkkk',
  ],
  axe: [
    'kk...kk...kk',
    'kMk.kggk.kMk',
    'kMMkkggkkMMk',
    'kMMMMggMMMMk',
    'kMMMMggMMMMk',
    'kMMkkggkkMMk',
    'kMk.kbbk.kMk',
    'kk..kbbk..kk',
    '....kbbk....',
    '....kbbk....',
    '....kbbk....',
    '....kkkk....',
  ],
  dual: [
    'kk........kk',
    'kMk......kMk',
    '.kMk....kMk.',
    '..kMk..kMk..',
    '...kMkkMk...',
    '....kMMk....',
    '...kgkkgk...',
    '..kgk..kgk..',
    '.kbk....kbk.',
    'kbk......kbk',
    'kk........kk',
  ],
  lock: [
    '...kkkk...',
    '..kMMMMk..',
    '.kMk..kMk.',
    '.kMk..kMk.',
    'kkkkkkkkkk',
    'kGGGGGGGBk',
    'kGggkkggBk',
    'kGggkkggBk',
    'kGgggkggBk',
    'kGgggkggBk',
    'kBBBBBBBBk',
    'kkkkkkkkkk',
  ],
  check: [
    '........kk',
    '.......kek',
    '......keEk',
    'kk...keEk.',
    'kek.keEk..',
    '.kekeEk...',
    '..keEk....',
    '...kk.....',
  ],
  sword: [
    '.........kkk',
    '........kMMk',
    '.......kMMk.',
    '......kMMk..',
    '.....kMMk...',
    '.kk.kMMk....',
    '.kgkMMk.....',
    '..kgMk......',
    '..kkgk......',
    '.kbk.kk.....',
    'kbk.........',
    'kk..........',
  ],
  bolt: [
    '.....kkkk...',
    '....kYGgk...',
    '...kYGgk....',
    '..kYGgk.....',
    '.kYGGgkkkk..',
    '.kkkkGGGgk..',
    '....kYGgk...',
    '...kYGgk....',
    '..kGgk......',
    '.kGk........',
    '.kk.........',
    '............',
  ],
  scroll: [
    '.kkkkkkkkk..',
    'kPpppppppPk.',
    'kkkkkkkkkkk.',
    '.kpppppppk..',
    '.kpKKKKppk..',
    '.kppppppPk..',
    '.kpKKKKKpk..',
    '.kppppppPk..',
    '.kpKKKppPk..',
    'kkkkkkkkkkk.',
    'kPpppppppPk.',
    '.kkkkkkkkk..',
  ],
  star: [
    '.....k.....',
    '....kYk....',
    '....kYk....',
    '...kYGYk...',
    '.kkYGGGYkk.',
    'kYYGGYGGYYk',
    '.kkYGGGYkk.',
    '...kYGYk...',
    '....kYk....',
    '....kYk....',
    '.....k.....',
  ],
  chevrons: [
    'kk....kk....',
    'kGk...kGk...',
    '.kGk...kGk..',
    '..kGk...kGk.',
    '...kGk...kGk',
    '...kgk...kgk',
    '..kgk...kgk.',
    '.kgk...kgk..',
    'kgk...kgk...',
    'kk....kk....',
  ],
  fire: [
    '....k.....',
    '...kok....',
    '...kook...',
    '..kooyok..',
    '..koyyok..',
    '.koyyYyok.',
    'koyYYYYyok',
    'koyYYYYyok',
    '.koyyyyok.',
    '..kkkkkk..',
  ],
  frost: [
    '....u....',
    '.u..u..u.',
    '..u.u.u..',
    '...uUu...',
    'uuuUUUuuu',
    '...uUu...',
    '..u.u.u..',
    '.u..u..u.',
    '....u....',
  ],
  poison: [
    '....kk....',
    '...kEek...',
    '..kEeeek..',
    '..keeeek..',
    '.kEeeeeek.',
    '.keYeeeEk.',
    '.keYeeeEk.',
    '.keeeeEEk.',
    '..kEEEEk..',
    '...kkkk...',
  ],
  shadow: [
    '...kkkk...',
    '.kkzzzzkk.',
    '.kzxxzzzk.',
    'kzxXzzzzzk',
    'kzxzzzzzzk',
    'kzzzzzzzzk',
    'kzzzzzzxzk',
    '.kzzzzxzk.',
    '.kkzzzzkk.',
    '...kkkk...',
  ],
  target: [
    '...kkkkk...',
    '..kGGGGGk..',
    '.kGk.k.kGk.',
    'kGk..k..kGk',
    'kGk.kKk.kGk',
    'kGkkKYKkkGk',
    'kGk.kKk.kGk',
    'kGk..k..kGk',
    '.kGk.k.kGk.',
    '..kGGGGGk..',
    '...kkkkk...',
  ],
  drop: [
    '...kk...',
    '..kUuk..',
    '..kUuk..',
    '.kUuuuk.',
    'kUuuuudk',
    'kuuuuudk',
    '.kudddk.',
    '..kkkk..',
  ],
  diamond: [
    '...k...',
    '..kYk..',
    '.kYGgk.',
    'kYGGgBk',
    '.kgBBk.',
    '..kBk..',
    '...k...',
  ],
  // round 23 (Roy): the wandering trader on the maps: a fat coin purse, its drawstring tied, a gold coin stamped on it
  purse: [
    '...kkkk...',
    '..kGgGgk..',
    '...kbbk...',
    '..kNnnNk..',
    '.kNnnnnNk.',
    'kNnnGGnnNk',
    'kNnGYggnNk',
    'kNnnGgnnNk',
    'kbNnnnnNbk',
    '.kbbnnbbk.',
    '..kkkkkk..',
  ],
  // the trades' signs (shops.js): the trader's amphora and the priest's temple with its flame
  amphora: [
    '...kkkkkk...',
    '...kNNNNk...',
    '.kkkkNNkkkk.',
    '.kNkkNNkkNk.',
    '.kNkNNNNkNk.',
    '..kkNNNNkk..',
    '..kNNNNNNk..',
    '..kNkkkkNk..',
    '..kNNNNNnk..',
    '...kNNNnk...',
    '....kNnk....',
    '...kkkkkk...',
  ],
  shrine: [
    '.....kk.....',
    '...kkUUkk...',
    '.kkUUuuUUkk.',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwsk',
    'kkkkkkkkkkkk',
    '.kwk.kk.kwk.',
    '.kwkkyykkwk.',
    '.kwkkookkwk.',
    '.kwk.kk.kwk.',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwsk',
  ],
};

function cnv(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; }
function sprite(rows, pal = {}) {
  const P = { ...PAL, ...pal };
  const w = Math.max(...rows.map((r) => r.length)), hh = rows.length, c = cnv(w, hh), x = c.getContext('2d');
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = P[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } } });
  return c;
}
// round bronze ring (minimap frame, level medallion, clock dome)
function ringSprite(S, { band = 3, fill = null, rivets = 0, inner = null } = {}) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, R = S / 2 - 0.25;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i - m, dy = j - m, d = Math.hypot(dx, dy);
    let col = null;
    if (d <= R) col = PAL.k;
    if (d <= R - 1) { const lit = (-dx - dy) / (d || 1); col = lit > 0.55 ? '#f6dc8a' : lit > -0.1 ? '#d29a3a' : lit > -0.65 ? '#a8742c' : '#734a1c'; }
    if (d <= R - 1 - band) col = PAL.k;
    if (d <= R - 2 - band) col = typeof fill === 'function' ? fill(dx, dy, d) : fill;
    if (inner && d <= R - 2 - band - inner[0] && d > R - 3 - band - inner[0]) col = inner[1];
    if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
  }
  for (let k = 0; k < rivets; k++) {
    const a = (k / rivets) * Math.PI * 2 + Math.PI / rivets, rr = R - 1 - band / 2;
    const px = Math.round(m + Math.cos(a) * rr - 0.5), py = Math.round(m + Math.sin(a) * rr - 0.5);
    x.fillStyle = PAL.k; x.fillRect(px, py, 2, 2); x.fillStyle = '#fff1b8'; x.fillRect(px, py, 1, 1);
  }
  return c;
}
function clockDisc(S = 24) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, R = S / 2;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dy = j - m; if (Math.hypot(i - m, dy) > R - 0.2) continue;
    const hh = Math.abs(dy) / m;
    x.fillStyle = dy < 0
      ? (hh < 0.14 ? '#f08a4a' : hh < 0.3 ? '#f7c97a' : hh < 0.62 ? '#9fd6f2' : '#74bde8')
      : (hh < 0.14 ? '#6a3f6e' : hh < 0.36 ? '#2c2f66' : '#191d48');
    x.fillRect(i, j, 1, 1);
  }
  x.fillStyle = '#fff1b8'; for (const [i, j] of [[5, 15], [17, 14], [8, 19], [15, 20], [3, 17], [19, 17], [11, 15]]) x.fillRect(i, j, 1, 1);
  x.drawImage(sprite(SPR.sun6), 9, 2); x.drawImage(sprite(SPR.moon6), 9, S - 8);
  return c;
}
function domeSprite() {
  const r = ringSprite(28, { band: 2 }), c = cnv(28, 16), x = c.getContext('2d');
  x.drawImage(r, 0, 0);
  x.fillStyle = PAL.k; x.fillRect(0, 13, 28, 3); x.fillStyle = '#d29a3a'; x.fillRect(1, 14, 26, 1);
  x.fillStyle = PAL.k; x.fillRect(12, 4, 4, 1); x.fillRect(13, 5, 2, 2);
  x.fillStyle = '#f6dc8a'; x.fillRect(13, 4, 2, 1);
  return c;
}
function parchTex(S = 64) {
  const c = cnv(S, S), x = c.getContext('2d'); let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dot = (i, j, col) => { x.fillStyle = col; x.fillRect(((i % S) + S) % S, ((j % S) + S) % S, 1, 1); };
  for (let b = 0; b < 7; b++) {
    const cx = rnd() * S, cy = rnd() * S, r = 3 + rnd() * 7;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && rnd() < 0.55) dot(Math.round(cx + i), Math.round(cy + j), 'rgba(150,110,60,.07)');
  }
  for (let f = 0; f < 26; f++) {
    const fx = (rnd() * S) | 0, fy = (rnd() * S) | 0, len = (2 + rnd() * 6) | 0, dark = rnd() < 0.6;
    for (let k = 0; k < len; k++) dot(fx + k, fy + (rnd() < 0.2 ? 1 : 0), dark ? 'rgba(110,80,40,.14)' : 'rgba(255,250,235,.42)');
  }
  for (let i = 0; i < S * S; i++) {
    const r = rnd();
    if (r < 0.045) dot(i % S, (i / S) | 0, 'rgba(105,75,35,.17)');
    else if (r < 0.085) dot(i % S, (i / S) | 0, 'rgba(255,252,240,.34)');
  }
  return c;
}

const ART = { size: {}, url: {}, cnv: {}, tex: null };
const QYEL = { Y: '#fffbd0', G: '#ffe14a', g: '#e0a81c' }, QDIM = { Y: '#e4ded0', G: '#aaa395', g: '#77715f', k: '#2a221a' };
// 3x5 pixel digits for the level on a grey quest mark
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
// the mark over a quest-giver's head in the world (quests.js draws it on a sprite): '?', '!' or 'lock' (a grey '?' over
// a small dark plate with the quest's level). One pixel per texel, a 1px ink rim all round.
const signCache = new Map();
export function questSignArt(kind, lvl = 0) {
  const key = kind + ':' + lvl; if (signCache.has(key)) return signCache.get(key);
  const rows = kind === '!' ? SPR.quest : SPR.qmark, pal = { ...PAL, ...(kind === 'lock' ? QDIM : QYEL) };
  const num = kind === 'lock' && lvl ? String(lvl) : '', nw = num.length * 4 - 1;
  const W = Math.max(rows[0].length, num ? nw + 4 : 0) + 2, H = rows.length + (num ? 9 : 0) + 2;
  const c = cnv(W, H), x = c.getContext('2d'), ox = Math.round((W - rows[0].length) / 2);
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = pal[r[i]]; if (col) { x.fillStyle = col; x.fillRect(ox + i, 1 + j, 1, 1); } } });
  if (num) {
    const py = rows.length + 2, px = Math.round((W - nw - 4) / 2);
    x.fillStyle = '#1a110b'; x.fillRect(px, py, nw + 4, 9); x.fillStyle = '#3a2416'; x.fillRect(px + 1, py + 1, nw + 2, 7);
    x.fillStyle = '#efe6cf';
    [...num].forEach((d, k) => { const m = DIG[+d]; for (let b = 0; b < 15; b++) if (m[b] === '1') x.fillRect(px + 2 + k * 4 + (b % 3), py + 2 + ((b / 3) | 0), 1, 1); });
  }
  signCache.set(key, c); return c;
}
function installArt() {
  if (ART.ready) return ART;
  // Silkscreen: crisp pixel digits/labels. Added here when the page did not load it already.
  const hasFont = (n) => [...document.querySelectorAll('link[href*="fonts.googleapis"], style')].some((e) => (e.href || e.textContent || '').includes(n));
  if (!hasFont('Silkscreen')) {
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap'; document.head.appendChild(l);
  }
  const st = document.documentElement.style;
  const set = (name, c) => { const u = c.toDataURL(); ART.cnv[name] = c; ART.url[name] = u; ART.size[name] = [c.width, c.height]; st.setProperty('--' + name, `url("${u}")`); };
  ART.tex = parchTex(); set('tex-parch', ART.tex);
  set('mz', sprite(SPR.meander, { q: '#8d7550' }));
  set('mz-gold', sprite(SPR.meander, { q: '#c9973f' }));
  set('mz-ink', sprite(SPR.meander, { q: '#4a3220' }));
  set('emblem', sprite(SPR.emblem));
  set('rivet', sprite(SPR.rivet));
  set('arrow', sprite(SPR.arrow));
  set('goal', sprite(SPR.goal));
  // the guide's medallion: a small riveted bronze disc holding the gold star the minimap uses for the goal
  { const d = ringSprite(19, { band: 2, rivets: 4, fill: (dx, dy, dd) => (dd < 4 ? '#3a2416' : '#2a1a10') }), x = d.getContext('2d'); x.drawImage(sprite(SPR.star, { Y: '#ffe08a', G: '#e9a92a' }), 4, 4); set('goal-disc', d); }
  set('mm-ring', ringSprite(104, { band: 4, rivets: 8 })); // drawn at 2x: --mm 208px (phones: 69 -> 138px)
  set('mm-ring-s', ringSprite(69, { band: 3, rivets: 8 }));
  set('medal', ringSprite(24, { band: 2, rivets: 6, fill: (dx, dy, d) => (d < 6 ? '#3a2416' : '#2a1a10') }));
  set('medal-hud', ringSprite(28, { band: 2, rivets: 6, fill: (dx, dy, d) => (d < 7 ? '#3a2416' : '#2a1a10') })); // the dock's level medallion, room for the larger digits
  set('clock-disc', clockDisc());
  set('clock-dome', domeSprite());
  const icons = ['compass', 'bag', 'pause', 'close', 'quest', 'waystone', 'village', 'landmark', 'portal', 'dock', 'ferry', 'horse', 'cave',
    'horseshoe', 'player', 'sun', 'potion', 'lock', 'check', 'sword', 'bolt', 'scroll', 'star', 'chevrons', 'fire', 'frost',
    'poison', 'shadow', 'target', 'drop', 'diamond', 'helm', 'amulet', 'armor', 'boots', 'axe', 'dual'];
  for (const n of icons) set('pi-' + n, sprite(SPR[n]));
  set('pi-city', sprite(SPR.city)); set('pi-hut', sprite(SPR.hut)); set('pi-book', sprite(SPR.book));
  set('pi-home', sprite(SPR.village, { r: '#2fc0ac', R: '#0f5249', b: '#c8322f' }));
  set('pi-potion-mp', sprite(SPR.potion, { r: '#3f7fe0', R: '#1d3a7a', w: '#cfe4ff' }));
  // the quest marks are yellow (round 22, Roy): '?' to take, '!' under way, a grey '?' while the quest is above V's level
  set('pi-quest', sprite(SPR.quest, QYEL)); set('pi-qmark', sprite(SPR.qmark, QYEL)); set('pi-qmark-dim', sprite(SPR.qmark, QDIM));
  set('pi-shield', ringSprite(12, { band: 2, fill: (dx, dy, d) => ((dx + 1.2) * (dx + 1.2) + dy * dy < 7 && !((dx - 0.3) * (dx - 0.3) + dy * dy < 4) ? '#d6dae2' : '#33404d') }));
  set('pi-emblem', sprite(SPR.emblem));
  set('pi-gstar', sprite(SPR.star, { Y: '#ffe08a', G: '#e9a92a' }));
  set('pi-amphora', sprite(SPR.amphora, { N: '#d9783e', n: '#9a4524' })); set('pi-shrine', sprite(SPR.shrine));
  // round 23 (Roy): the wandering trader's pin (g.mapPins, kind 'trader'): the purse on a disc of the trader's purple, so it
  // never reads as a town's trader (the amphora) or as V's own satchel
  { const d = ringSprite(18, { band: 2, fill: '#3e1a4e' }), x = d.getContext('2d'); x.drawImage(sprite(SPR.purse), 4, 4); set('pi-merchant', d); }
  installCursors(st);
  ART.ready = true;
  return ART;
}
// ---- mouse cursors: one pixel-art gold pointer everywhere and its pressed twin. Hand-placed pixels (k ink, G light,
// g metal, B shade, t enamel, Y pin), a hard 1px drop shadow, exported at 2x and 4x (the 1x / 2x of -webkit-image-set, at most 32 css px so Chrome never refuses them near the window edge) and handed to
// style.css as --cur-* custom properties holding complete cursor values with a keyword fallback.
// the pointer is the gold dart that used to mark the way: tip top-left, light wing up, shaded wing down
const CUR_ARROW = [
  'kkk', 'kYGkk', 'kBgGGkk', '.kBgGGGkk', '.kBBgGGGGkk', '..kBBgGGGGGkk', '..kBBBgGGGGGGk', '...kBBBkkkkkk',
  '...kBBBk', '....kBBk', '....kBBk', '.....kBk', '.....kBk', '......k',
];
function curSprite(rows, pal, { dx = 0, dy = 0, shadow = true } = {}) {
  const W = Math.max(...rows.map((r) => r.length)), H = rows.length;
  const c = cnv(W + 1, H + 1), x = c.getContext('2d');
  if (shadow) { x.fillStyle = 'rgba(12,7,3,.45)'; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') x.fillRect(i + 1, j + 1, 1, 1); }); }
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = pal[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i + dx, j + dy, 1, 1); } } });
  return c;
}
function installCursors(st) {
  const up = (c, k) => { const o = cnv(c.width * k, c.height * k), x = o.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL(); };
  const def = (name, c, hx, hy, kw) => {
    const v = `-webkit-image-set(url("${up(c, 2)}") 1x, url("${up(c, 4)}") 2x) ${hx} ${hy}, ${kw}`;
    ART.url['cur-' + name] = v; st.setProperty('--cur-' + name, v);
  };
  const gold = { k: '#1a110b', G: '#fff6d0', g: '#f2c35a', B: '#b07a2a', t: '#7af0dc', Y: '#ffffff' };
  const press = { k: '#1a110b', G: '#d9a441', g: '#a8742c', B: '#5c3b18', t: '#2fc0ac', Y: '#f2cf72' };
  // one gilded pointer everywhere (play, menus, map, shops, title), the same one the dialogue shows; only a press changes it
  const up_ = curSprite(CUR_ARROW, gold), down = curSprite(CUR_ARROW, press, { dx: 1, dy: 1, shadow: false });
  def('arrow', up_, 1, 1, 'default');
  def('hand', up_, 1, 1, 'pointer');
  def('press', down, 1, 1, 'pointer');
  def('grab', up_, 1, 1, 'grab');
  def('grabbing', down, 1, 1, 'grabbing');
  def('aim', up_, 1, 1, 'default');
  def('aim-hot', down, 1, 1, 'default');
}
// <i> pixel icon at an integer scale
function ico(name, scale = 2, cls = '') {
  const s = ART.size['pi-' + name] || [12, 12];
  return `<i class="pi ${cls}" aria-hidden="true" style="width:${s[0] * scale}px;height:${s[1] * scale}px;background-image:var(--pi-${name})"></i>`;
}
const ELEM_ICON = { fire: 'fire', frost: 'frost', lightning: 'bolt', poison: 'poison', shadow: 'shadow', holy: 'sun' };
// map marker kinds -> sprite. Places (city/town/village/landmark/home/story) are always drawn, even under fog.
const MK_ICON = {
  city: 'city', town: 'village', village: 'hut', landmark: 'landmark', home: 'home', story: 'book', waystone: 'waystone',
  quest: 'quest', qoffer: 'qmark', qlock: 'qmark-dim', portal: 'portal', dock: 'dock', ferry: 'ferry', horse: 'horse', player: 'player', next: 'star', cave: 'cave',
  weaponsmith: 'dual', armourer: 'helm', trader: 'amphora', priest: 'shrine', alchemist: 'star', // the town trades (shops.js)
  giant: 'helm', // a roaming colossus where she last saw it (knights.js)
  merchant: 'merchant', // round 23: the wandering trader while he is near (encounters.js sets g.mapPins 'trader'; maps.js turns it into this)
  tutshop: 'qmark', // round 23: a tutorial seller V still has to buy from (npc.tutSign, story.js): the yellow '?'
};
const TRADE_KINDS = ['weaponsmith', 'armourer', 'trader', 'priest', 'alchemist'];
// the round badge a trade wears over the head (poi.js): its sign's icon on a bronze disc of the trade's colour
const BADGE_FILL = { weaponsmith: '#5a1e12', armourer: '#24461c', trader: '#3e1a4e', priest: '#1d3a7a', alchemist: '#0e5a4a' };
const badges = {};
export function tradeBadge(role) {
  if (!BADGE_FILL[role]) return null;
  if (badges[role]) return badges[role];
  installArt();
  const c = ringSprite(24, { band: 2, fill: BADGE_FILL[role] }), x = c.getContext('2d'), ic = ART.cnv['pi-' + MK_ICON[role]];
  if (ic) x.drawImage(ic, 6, 6);
  return (badges[role] = c);
}
const MK_SCALE = { city: 3 };
const PLACE_KINDS = ['city', 'town', 'village', 'landmark', 'home', 'story'];
const mkKind = (m) => { const k = m.kind || m.type; return MK_ICON[k] ? k : 'landmark'; };
const mkKnown = (m) => m.known !== false && m.discovered !== false;
// skill requirements (as weapons.js NEEDS): 'shield' = sword or spear with a shield, 'twohand' = two-handed or polearm,
// 'dual' = pair of blades. style is the equipped weapon style, or an array of styles/tags.
const NEEDS_STYLES = { shield: ['blade', 'spear'], twohand: ['twohand', 'polearm'], dual: ['dual'], light: ['blade', 'spear', 'dual'], sword: ['blade'], reach: ['spear', 'polearm'] };
function needsOk(needs, style) {
  if (!needs || style == null) return true;
  const tags = Array.isArray(style) ? style : [style];
  return (Array.isArray(needs) ? needs : [needs]).some((n) => tags.includes(n) || (NEEDS_STYLES[n] || []).some((x) => tags.includes(x)));
}
const NEEDS_ICON = { shield: 'shield', blade: 'shield', spear: 'shield', twohand: 'axe', polearm: 'axe', dual: 'dual', light: 'sword', sword: 'shield', reach: 'axe' };

// icons from the engine may be data URLs, Promises of data URLs, canvases or nothing
const iconCache = new Map();
let iconSeq = 0;
function iconAttr(icon, key, fb) {
  if (key != null && iconCache.has(key)) return `style="background-image:url('${iconCache.get(key)}')"`;
  // pixel-sprite stand-in shown until the rendered icon arrives (or for good if none comes)
  const fbs = fb ? ` style="background-image:var(--pi-${fb})"` : '';
  if (!icon) return fbs;
  if (typeof icon === 'string') { if (key != null) iconCache.set(key, icon); return `style="background-image:url('${icon}')"`; }
  if (icon instanceof HTMLCanvasElement) { const u = icon.toDataURL(); if (key != null) iconCache.set(key, u); return `style="background-image:url('${u}')"`; }
  if (typeof icon.then === 'function') {
    const tok = 'ic' + ++iconSeq;
    icon.then((u) => {
      if (!u) return; if (key != null) iconCache.set(key, u);
      for (const el of $$(`[data-ictok="${tok}"]`)) el.style.backgroundImage = `url('${u}')`;
    }).catch(() => {});
    return `data-ictok="${tok}"${fbs}`;
  }
  return fbs;
}
// generic sprite for a weapon / gear / item / skill record
const GEAR_FB = { head: 'helm', neck: 'amulet', body: 'armor', feet: 'boots', shield: 'shield', back: 'chevrons', mount: 'horse' };
function fbIcon(o) {
  if (!o) return 'diamond';
  if (o.kind === 'horse') return 'horse'; // a trader's horse for sale (vehicles.js)
  if (o.slot && GEAR_FB[o.slot]) return GEAR_FB[o.slot];
  if (o.style) return o.style === 'dual' ? 'dual' : o.style === 'twohand' || o.style === 'polearm' ? 'axe' : 'sword';
  if (o.mana != null || o.cd != null) return 'bolt';
  const id = String(o.id || '');
  if (id.startsWith('potion_mp')) return 'potion-mp';
  if (id.startsWith('potion')) return 'potion';
  return 'diamond';
}
function setIconVar(el, icon, prop = '--icon', isCurrent = () => true) {
  const apply = (u) => { if (u && isCurrent()) el.style.setProperty(prop, `url("${u}")`); };
  if (!icon) { el.style.removeProperty(prop); return; }
  if (typeof icon === 'string') apply(icon);
  else if (icon instanceof HTMLCanvasElement) apply(icon.toDataURL());
  else if (typeof icon.then === 'function') { el.style.removeProperty(prop); icon.then(apply).catch(() => {}); }
}
// anything that may be a {he,en} object, a NAMES key, or plain text
const label = (o) => (o == null ? '' : t(o));

// the one UI (createUI): `tip` is also a module export so a file that never sees `g` can ask for a hint
let uiRef = null;
export const tip = (key, text) => uiRef?.tip?.(key, text) ?? false;

// =====================================================================================
export function createUI(root) {
  installArt();
  const ui = {};
  root.innerHTML = '';

  // ---------------- HUD ----------------
  const skillSlot = (i, k) => `<button class="slot skill empty" data-i="${i}" tabindex="-1"><span class="ic"></span><span class="cd"></span><kbd class="key">${k}</kbd><span class="mana"></span></button>`;
  const hud = h(`<div id="hud" class="hidden">
    <div class="hud-start">
      <div id="objective"></div>
      <div id="tracker" class="hidden"></div>
    </div>
    <div class="hud-end">
      <div id="minimap" role="button" tabindex="-1">
        <canvas width="188" height="188"></canvas><div class="ring"></div>
        <div class="north"><span>N</span></div>
        <div class="clock hidden"><div class="dome"><div class="disc"></div></div><span class="time"></span></div>
      </div>
      <div class="hudbtns"></div>
    </div>
    <div class="hud-bottom">
      <div class="bar ally hidden"><span class="lab">HP</span><div class="track"><div class="chip"></div><div class="fill"></div></div><span class="who"></span></div>
      <div class="dock">
        <div id="stats" class="plate">
          <div class="lvl"><span class="lv"></span><b class="n">1</b></div>
          <div class="bars">
            <div class="bar hp"><span class="lab">HP</span><div class="track"><div class="chip"></div><div class="fill"></div><span class="num"></span></div></div>
            <div class="bar mp"><span class="lab">MP</span><div class="track"><div class="chip"></div><div class="fill"></div><span class="num"></span></div></div>
            <div class="bar sp"><span class="lab">ST</span><div class="track"><div class="fill"></div></div></div>
            <div class="bar exp"><span class="lab">EXP</span><div class="track"><div class="fill"></div><span class="num"></span></div></div>
          </div>
        </div>
        <div id="skillbar"><div class="skslots">${[[0, 'Q'], [1, 'E'], [2, 'R'], [4, 'X'], [5, 'Z'], [3, 'F']].map(([i, k]) => skillSlot(i, k)).join('')}</div><span class="sep" aria-hidden="true"></span>
          <button class="slot potion php empty" data-p="0" tabindex="-1"><span class="ic"></span><kbd class="key">1</kbd><span class="cnt">0</span></button>
          <button class="slot potion pmp empty" data-p="1" tabindex="-1"><span class="ic"></span><kbd class="key">2</kbd><span class="cnt">0</span></button>
        </div>
      </div>
    </div>
  </div>`);
  const hudBtn = (id, icon, key) => h(`<button id="${id}" class="hudbtn hidden">${ico(icon)}<kbd class="k">${key}</kbd></button>`);
  const mapBtn = hudBtn('mapbtn', 'compass', 'M');
  const invBtn = hudBtn('invbtn', 'bag', 'I');
  const pauseBtn = hudBtn('pausebtn', 'pause', 'Esc');
  $('.hudbtns', hud).append(mapBtn, invBtn, pauseBtn);
  // round 23: every key cap on the HUD shows the key as the player bound it (keys.js); the skills' come with setSkills
  const keyCaps = () => {
    $('.k', mapBtn).textContent = actionKey('map', true) || '—'; $('.k', invBtn).textContent = actionKey('inventory', true) || '—';
    $('.k', pauseBtn).textContent = 'Esc';
    $$('.slot.potion .key', hud).forEach((k, i) => { k.textContent = actionKey('potion' + i, true) || '—'; });
  };
  keyCaps(); KEYS.onChange(keyCaps);

  const floats = h(`<div id="floats" aria-hidden="true"></div>`);
  const banner = h(`<div id="banner"></div>`);
  const feed = h(`<div id="itemfeed"></div>`);
  const live = h(`<div id="sr" class="sr-only" aria-live="polite"></div>`);
  const catcher = h(`<div id="catcher" class="hidden"></div>`);
  const dialog = h(`<div id="dialog" class="frame hidden"><div class="portrait hidden"><canvas width="56" height="56"></canvas></div><div class="name"><span class="rb"></span></div><div class="text"></div><div class="choices"></div><div class="more"></div></div>`);
  const narr = h(`<div id="narr" class="hidden"><div class="nrule"></div><p></p><div class="nrule"></div><div class="skip"></div></div>`);
  const card = h(`<div id="card" class="hidden"><div class="band"><div class="act"></div><div class="mzr"></div><div class="ttl"></div><div class="emb"></div></div></div>`);
  const prompt = h(`<div id="prompt" class="hidden"></div>`);
  const toast = h(`<div id="toast" class="frame hidden"></div>`);
  const objArrow = h(`<div id="objarrow" class="hidden" aria-hidden="true"><i class="disc"></i><i class="tip"></i><span class="d"></span></div>`);
  root.append(hud, floats, objArrow, banner, feed, prompt, toast, catcher, dialog, narr, card, live);
  ui.kit = { root, h, esc, tx, iconAttr, rar, sfx }; // for fusion.js (round 28)
  Object.assign(ui, { hud, pauseBtn, mapBtn, invBtn, dialog, narr, card, prompt, toast, objArrow });
  ui.portrait = $('.portrait', dialog); ui.portraitCanvas = $('.portrait canvas', dialog);
  ui.speaker = null; ui.talking = false; ui.speakerColor = null;
  ui.sounds = true; // UI plays its own sfx for map/inventory/level-up/items/discoveries/quests
  const play = (n) => { if (ui.sounds) sfx(n); };
  const say = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };

  let portraitOn = null, portraitCol = null;
  ui.showPortrait = (on, color) => {
    on = !!on;
    if (on !== portraitOn) { portraitOn = on; ui.portrait.classList.toggle('hidden', !on); dialog.classList.toggle('has-portrait', on); }
    if (color && color !== portraitCol) { portraitCol = color; ui.portrait.style.setProperty('--glow', color); }
  };

  // static labels follow the language (createUI runs before the language is picked)
  ui.relabel = () => {
    $('.lvl .lv', hud).textContent = t(UI.lv);
    for (const [b, l] of [[mapBtn, UI.map], [invBtn, UI.inventory]]) { b.setAttribute('aria-label', t(l)); b.title = t(l); }
    if (!pauseBtn.getAttribute('aria-label')) pauseBtn.setAttribute('aria-label', t(UI.pause));
    pauseBtn.title = t(UI.pause);
    mm.setAttribute('aria-label', t(UI.worldMap)); mm.title = t(UI.worldMap);
    $('.slot.php', hud).setAttribute('aria-label', t(UI.potionHp));
    $('.slot.pmp', hud).setAttribute('aria-label', t(UI.potionMp));
    if (trackerList) renderTracker(trackerList, true);
    if (objTxt) ui.objective(objTxt, true);
  };
  new MutationObserver(() => ui.relabel()).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  ui.showHud = (on) => {
    hud.classList.toggle('hidden', !on);
    for (const b of [pauseBtn, mapBtn, invBtn]) b.classList.toggle('hidden', !on);
    if (on) ui.relabel();
  };
  // the dock (stats over skills, bottom centre) steps aside while a scene plays; main.js calls this every frame
  ui.setCutscene = (on) => { hud.classList.toggle('cut', !!on); };
  // its height, so the use prompt (and, on touch, the objective under the stats plate) clear it
  const dockEl = $('.hud-bottom', hud);
  new ResizeObserver(() => root.style.setProperty('--dock', dockEl.offsetHeight + 'px')).observe(dockEl);

  // ---------------- bars ----------------
  const fills = {};
  for (const k of ['hp', 'mp', 'sp', 'exp', 'ally']) {
    const b = $('.bar.' + k, hud);
    fills[k] = { bar: b, fill: $('.fill', b), chip: $('.chip', b), num: $('.num', b), v: -1 };
  }
  function setFill(k, f) {
    const F = fills[k]; f = clamp(Number.isFinite(f) ? f : 0, 0, 1);
    if (Math.abs(f - F.v) < 0.0005) return;
    F.fill.style.transform = `scaleX(${f})`;
    if (F.chip) { F.chip.style.transitionDelay = f < F.v ? '.35s' : '0s'; F.chip.style.transitionDuration = f < F.v ? '.5s' : '0s'; F.chip.style.transform = `scaleX(${f})`; }
    F.v = f;
  }
  const stats = $('#stats', hud);
  // stamina: rolls and sprinting drain it; the bar flashes when there isn't enough
  ui.setStamina = (f, tired) => { setFill('sp', f); fills.sp.bar.classList.toggle('tired', !!tired); };
  ui.staminaFlash = () => { const b = fills.sp.bar; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); };
  const st = { hp: 1, maxHp: 1, mp: 0, maxMp: 0, exp: 0, expNext: 1, level: 1 };
  // V loses life: the HP bar blinks white and jolts (restarted on every new hit, so a flurry keeps it blinking)
  const hpHit = () => { const b = fills.hp.bar; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
  let lastHp = null, lastHpF = 1;
  ui.stats = st;
  let statKey = '';
  ui.setStats = (s = {}) => {
    for (const k of Object.keys(st)) if (s[k] != null && Number.isFinite(+s[k])) st[k] = +s[k];
    const key = `${st.hp}|${st.maxHp}|${st.mp}|${st.maxMp}|${st.exp}|${st.expNext}|${st.level}`;
    if (key === statKey) return; statKey = key;
    const hpF = st.hp / (st.maxHp || 1);
    if (lastHp != null && st.hp < lastHp - .01) hpHit(); lastHp = st.hp; lastHpF = hpF;
    setFill('hp', hpF); fills.hp.num.textContent = `${Math.max(0, Math.ceil(st.hp))}/${Math.round(st.maxHp)}`;
    setFill('mp', st.mp / (st.maxMp || 1)); fills.mp.num.textContent = st.maxMp ? `${Math.max(0, Math.floor(st.mp))}/${Math.round(st.maxMp)}` : '';
    setFill('exp', st.exp / (st.expNext || 1)); fills.exp.num.textContent = `${Math.floor(st.exp)}/${Math.round(st.expNext)}`;
    stats.classList.toggle('low', hpF < 0.25 && st.hp > 0);
    stats.classList.toggle('nomp', !st.maxMp);
    const n = $('.lvl .n', stats);
    if (n.textContent !== String(st.level)) {
      const up = +n.textContent < st.level; n.textContent = st.level;
      if (up) { stats.classList.remove('lvpulse'); void stats.offsetWidth; stats.classList.add('lvpulse'); }
    }
  };
  ui.setHp = (f) => { if (f < lastHpF - 1e-4) hpHit(); lastHpF = f; setFill('hp', f); stats.classList.toggle('low', f < 0.25 && f > 0); };
  ui.setAlly = (f, who) => {
    const b = fills.ally.bar;
    if (f == null) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden'); setFill('ally', f);
    if (who !== undefined) $('.who', b).textContent = label(NAMES[who]?.n ?? who);
  };
  let objTxt = null; // round 33: kept, so a language switch mid-game (main.js switchLang) redraws it
  ui.objective = (txt, quiet) => {
    const o = $('#objective', hud); objTxt = txt;
    o.innerHTML = txt ? `<b>${tx(UI.objective)}</b>${tx(txt)}` : '';
    o.classList.remove('new'); if (txt && !quiet) { void o.offsetWidth; o.classList.add('new'); }
  };

  // ---------------- quest tracker ----------------
  const TK = {
    goStep: { he: 'לסמן את הדרך למשימה', en: 'Guide me to the quest' },
    goGiver: { he: 'לסמן את הדרך אל נותן המשימה', en: 'Guide me back to the quest giver' },
    giver: (n, pl) => ({ he: `אל ${n?.he ?? n}${pl ? ', ' + (pl.he ?? pl) : ''}`, en: `To ${n?.en ?? n}${pl ? ', ' + (pl.en ?? pl) : ''}` }),
    headed: (n) => ({ he: `החץ מוביל עכשיו אל <b>${n?.he ?? n ?? ''}</b>`, en: `The arrow now leads to <b>${n?.en ?? n ?? ''}</b>` }),
  };
  const tracker = $('#tracker', hud);
  let trackerList = null, trackerKey = '';
  // every open side quest, newest-tracked first. Tapping a quest points the arrow at its next step; the small
  // button under it points the arrow back at the one who sent V, so she always knows where to collect the reward.
  // round 22 (Roy): the quest panel is a short list of what each quest needs (every step: done ticked, the current one
  // with its count, the ones ahead greyed); folded or open is kept in the save (and this browser), so it stays as she left it
  let tkOpen = !matchMedia('(max-width: 600px), (max-height: 520px)').matches, tkRead = false; // folded on phones until opened
  try { const v = localStorage.getItem('so_tk'); if (v) tkOpen = v === '1'; } catch (e) { /* storage blocked */ }
  const tkLoad = () => { if (tkRead) return; tkRead = true; const v = localLoad().tkOpen; if (typeof v === 'boolean') tkOpen = v; };
  const stepHtml = (st) => `<li class="${st.done ? 'ok' : st.cur ? 'cur' : 'next'}"><i aria-hidden="true"></i><span>${tx(st.text)}</span>${st.progress != null && !st.done ? `<em>${esc(st.progress)}</em>` : ''}</li>`;
  function renderTracker(list, force) {
    if (list?.length) tkLoad();
    const key = JSON.stringify([tkOpen, LANGV(), (list || []).map((q) => [label(q.title), label(q.text), q.progress, !!q.done, !!q.main, !!q.tracked, !!q.toGiver, (q.steps || []).map((x) => [label(x.text), x.done, x.cur, x.progress])])]);
    if (!force && key === trackerKey) return; trackerKey = key;
    if (!list || !list.length) { tracker.classList.add('hidden'); tracker.innerHTML = ''; return; }
    const first = tracker.classList.contains('hidden');
    tracker.classList.remove('hidden'); tracker.classList.toggle('shut', !tkOpen);
    tracker.innerHTML = `<button class="tk-head" aria-expanded="${tkOpen}" title="${tx(tkOpen ? UI.minimise : UI.expand)}">${ico('scroll', 1)}<span>${tx(UI.quests)}</span><em>${list.length}</em><i class="tk-fold" aria-hidden="true">${tkOpen ? '–' : '+'}</i></button>
      <div class="tk-list">` + list.map((q) => {
      // compact: the followed quest lists all its steps, the others only the step they are on
      const all = q.steps?.length ? q.steps : [{ text: q.text, cur: true, progress: q.progress }], steps = q.tracked || list.length === 1 ? all : all.filter((x) => x.cur);
      return `<div class="tk${q.main ? ' main' : ''}${q.done ? ' done' : ''}${q.tracked ? ' on' : ''}${q.ready ? ' ready' : ''}">
        <button class="tk-go" data-id="${esc(q.id)}" aria-pressed="${!!q.tracked && !q.toGiver}" title="${esc(tx(TK.goStep))}">
          <i class="dot" aria-hidden="true"></i><b>${tx(q.title)}</b></button>
        <ul class="tk-steps">${steps.map(stepHtml).join('')}</ul>
        ${q.giver && (q.tracked || q.ready) ? `<button class="tk-giver${q.toGiver ? ' on' : ''}" data-id="${esc(q.id)}" aria-pressed="${!!q.toGiver}" title="${esc(tx(TK.goGiver))}">${ico('quest', 1)}<span>${tx(TK.giver(q.giver, q.giverPlace))}</span></button>` : ''}
      </div>`;
    }).join('') + '</div>';
    $('.tk-head', tracker).onclick = () => {
      tkOpen = !tkOpen; try { localStorage.setItem('so_tk', tkOpen ? '1' : '0'); } catch (e) { /* storage blocked */ }
      save({ tkOpen }); sfx('ui'); renderTracker(trackerList, true);
    };
    for (const b of tracker.querySelectorAll('.tk-go, .tk-giver')) b.onclick = () => {
      const giver = b.classList.contains('tk-giver');
      if (ui.onTrackPick?.(b.dataset.id, giver ? 'giver' : 'step')) { sfx('ui'); if (giver) ui.toast(t(TK.headed(list.find((q) => q.id === b.dataset.id)?.giver)), 2600); }
    };
    if (first) ui.tip('tracker', UI.tips.tracker);
  }
  ui.setTracker = (list) => { trackerList = list; renderTracker(list); };

  // ---------------- minimap + clock ----------------
  const mm = $('#minimap', hud);
  ui.minimapCanvas = $('canvas', mm);
  ui.minimap = mm;
  ui.showMinimap = (on) => { mm.classList.toggle('hidden', !on); };
  mm.addEventListener('click', () => mapBtn.click());
  const clock = $('.clock', mm), disc = $('.disc', mm), clockTime = $('.time', mm);
  let lastHour = -99;
  ui.setClock = (hour) => {
    if (hour == null) { clock.classList.add('hidden'); return; }
    const hr = ((+hour % 24) + 24) % 24;
    clock.classList.remove('hidden');
    if (Math.abs(hr - lastHour) < 1 / 60) return; lastHour = hr;
    disc.style.transform = `rotate(${((hr - 12) * 15).toFixed(2)}deg)`;
    const hh = Math.floor(hr), mi = Math.floor((hr - hh) * 60);
    clockTime.textContent = `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
    const night = hr < 5.5 || hr >= 19.5;
    mm.classList.toggle('night', night); clock.title = t(night ? UI.night : UI.day);
  };
  // left Ctrl: a small badge by the clock while the x1.5 speed-up is on ('on'), dimmed while a fight holds it at x1 ('held')
  let fastEl = null;
  ui.setFast = (st) => {
    if (!st && !fastEl) return;
    if (!fastEl) { fastEl = h('<div class="fastk" aria-live="polite"><i aria-hidden="true">»</i>x1.5</div>'); mm.appendChild(fastEl); }
    if (fastEl.dataset.st === (st || '')) return;
    fastEl.dataset.st = st || ''; fastEl.hidden = !st; fastEl.classList.toggle('held', st === 'held'); fastEl.title = st ? t(st === 'held' ? UI.fastHeld : UI.fastOn).replace('{k}', actionKey('fast')) : '';
  };
  ui.setNorth = (rad) => { $('.north', mm).style.transform = `rotate(${rad || 0}rad)`; };
  // the first objective is behind her: the guide shows itself beside V aimed at the goal, then arcs into the minimap and
  // settles where the gold star now leads (sx, sy: screen start; ang: the way to the goal, screen radians)
  ui.guideFly = (sx, sy, ang) => new Promise((res) => {
    const c = ui.minimapCanvas, r = c.getBoundingClientRect();
    if (!r.width || mm.classList.contains('hidden') || hud.classList.contains('hidden')) { res(); return; }
    const k = r.width / (c.width || r.width), gp = MMS.goal || [c.width / 2, c.height / 2];
    const dx = r.left + gp[0] * k - sx, dy = r.top + gp[1] * k - sy;
    const el = h(`<div class="guidefly" aria-hidden="true"><i class="disc"></i><i class="tip"></i></div>`);
    el.style.left = sx + 'px'; el.style.top = sy + 'px'; el.style.setProperty('--a', ang + 'rad');
    root.appendChild(el);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // a soft arc: a quadratic curve bowed to one side of the straight line, sampled into keyframes
    const bow = Math.min(140, Math.hypot(dx, dy) * .35), nx = -dy / (Math.hypot(dx, dy) || 1) * bow, ny = dx / (Math.hypot(dx, dy) || 1) * bow;
    const at = (u, sc) => ({ transform: `translate(${(2 * u * (1 - u) * (dx / 2 + nx) + u * u * dx).toFixed(1)}px, ${(2 * u * (1 - u) * (dy / 2 + ny) + u * u * dy).toFixed(1)}px) scale(${sc})` });
    const fly = [.15, .3, .45, .6, .75, .9].map((u, i) => ({ ...at(u, 1 - u * .55), offset: .5 + (i + 1) * .065 }));
    const anim = el.animate(still ? [{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [
      { transform: 'translate(0px, 0px) scale(.3)', opacity: 0, offset: 0 },
      { transform: 'translate(0px, 0px) scale(1.3)', opacity: 1, offset: .1 },
      { transform: 'translate(0px, 0px) scale(1)', offset: .18 },
      { transform: 'translate(0px, 0px) scale(1)', offset: .5, easing: 'ease-in' },
      ...fly,
      { ...at(1, .4), opacity: 1, offset: .96 },
      { ...at(1, .25), opacity: 0, offset: 1 },
    ], { duration: still ? 1200 : 2400, fill: 'forwards' });
    // as it sets off, the spear-point turns from the goal to the minimap
    if (!still) setTimeout(() => el.style.setProperty('--a', Math.atan2(dy, dx) + 'rad'), 1150);
    anim.onfinish = anim.oncancel = () => {
      el.remove(); mm.classList.remove('ping'); void mm.offsetWidth; mm.classList.add('ping'); sfx('ui');
      setTimeout(() => mm.classList.remove('ping'), 1200); res();
    };
  });
  // Draws the minimap from the same data as the world map. Cheap enough to call every frame or a few times a second.
  const MMS = { imgSrc: undefined, img: null, fogSrc: undefined, fogVer: undefined, fogC: null, last: null, t0: performance.now() };
  function mmFog(src, ver) {
    if (src === MMS.fogSrc && ver === MMS.fogVer) return;
    MMS.fogSrc = src; MMS.fogVer = ver; MMS.fogC = null;
    toDrawable(src).then((d) => {
      if (MMS.fogSrc !== src || MMS.fogVer !== ver || !d) return;
      const [w, hh] = dimsOf(d); if (!w || !hh) return;
      const c = document.createElement('canvas'); c.width = w; c.height = hh;
      const x = c.getContext('2d'); x.drawImage(d, 0, 0);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = '#d6c69d'; x.fillRect(0, 0, w, hh);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = x.createPattern(ART.tex, 'repeat'); x.fillRect(0, 0, w, hh);
      MMS.fogC = c; if (MMS.last) ui.updateMinimap(MMS.last);
    });
  }
  ui.updateMinimap = (o = {}) => {
    MMS.last = o; MMS.goal = null;
    if (o.image !== MMS.imgSrc) {
      const src = o.image; MMS.imgSrc = src; MMS.img = null;
      toDrawable(src).then((d) => { if (MMS.imgSrc === src) { MMS.img = d; if (MMS.last) ui.updateMinimap(MMS.last); } });
    }
    if (o.fog) mmFog(o.fog, o.fogVersion); else { MMS.fogSrc = undefined; MMS.fogC = null; }
    if (mm.classList.contains('hidden') || hud.classList.contains('hidden')) return;
    const c = ui.minimapCanvas, W = Math.max(48, Math.round(c.clientWidth) || 160);
    if (c.width !== W) { c.width = W; c.height = W; }
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    const b = o.bounds || { x0: 0, z0: 0, x1: 1, z1: 1 };
    const bw = b.x1 - b.x0 || 1, bh = b.z1 - b.z0 || 1;
    const wz = (q) => [q.x ?? b.x0 + (q.u ?? 0.5) * bw, q.z ?? q.y ?? b.z0 + (q.v ?? 0.5) * bh];
    const P = o.player || { x: b.x0 + bw / 2, z: b.z0 + bh / 2 };
    const [px, pz] = wz(P);
    const R = o.radius ?? Math.max(bw, bh) / 8, sc = W / 2 / R, rot = o.rotate || 0;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#cdbb8e'; x.fillRect(0, 0, W, W);
    x.save(); x.translate(W / 2, W / 2); x.rotate(rot); x.scale(sc, sc); x.translate(-px, -pz);
    if (MMS.img) x.drawImage(MMS.img, b.x0, b.z0, bw, bh);
    if (MMS.fogC) x.drawImage(MMS.fogC, b.x0, b.z0, bw, bh);
    x.restore();
    const cs = Math.cos(rot), sn = Math.sin(rot), rim = W / 2 - 9;
    const tm = (performance.now() - MMS.t0) / 1000;
    const blit = (name, sx, sy, k = 1) => { const im = ART.cnv['pi-' + name]; if (!im) return; const w = im.width * k, hh = im.height * k; x.drawImage(im, Math.round(sx - w / 2), Math.round(sy - hh / 2), w, hh); };
    const list = [...(o.markers || [])].sort((m1, m2) => (m1.next ? 2 : m1.qnext ? 1 : 0) - (m2.next ? 2 : m2.qnext ? 1 : 0));
    for (const m of list) {
      const kind = mkKind(m), known = mkKnown(m);
      if (!known && !PLACE_KINDS.includes(kind) && !m.next) continue;
      const [mx, mz] = wz(m), dx = (mx - px) * sc, dz = (mz - pz) * sc;
      let sx = dx * cs - dz * sn, sy = dx * sn + dz * cs; const d = Math.hypot(sx, sy);
      if (m.next) {
        // the goal: on the map, the gold star sits on its real spot under a ripple; beyond the map's reach it rides the rim in
        // the guide's bronze medallion, the guide's spear-point aimed out toward it
        const rimG = W / 2 - 26, out = d > rimG, ux = d ? sx / d : 0, uy = d ? sy / d : -1;
        if (out) { sx = ux * rimG; sy = uy * rimG; }
        sx += W / 2; sy += W / 2; MMS.goal = [sx, sy];
        if (out) {
          const tp = ART.cnv.goal, nud = Math.floor(tm * 2.5) % 2;
          if (tp) { x.save(); x.translate(Math.round(sx + ux * (6 + nud)), Math.round(sy + uy * (6 + nud))); x.rotate(Math.atan2(uy, ux)); x.drawImage(tp, 0, -Math.floor(tp.height / 2)); x.restore(); }
          const dc = ART.cnv['goal-disc']; if (dc) x.drawImage(dc, Math.round(sx - dc.width / 2), Math.round(sy - dc.height / 2));
        } else {
          const ph = (tm * 1.2) % 1, rr = 7 + Math.floor(ph * 4) * 2;
          x.globalAlpha = 1 - ph * 0.8; x.strokeStyle = '#f2cf72'; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), rr, 0, Math.PI * 2); x.stroke();
          x.globalAlpha = 1; blit('gstar', sx, sy);
        }
        continue;
      }
      if (m.qnext) {
        // round 22 (Roy): the followed quest's own arrow, yellow like its '!': on its spot under a yellow ripple, or riding
        // the rim with a yellow point aimed out at it. It sits beside the story's gold star, never in its place.
        const rimQ = W / 2 - 28, out = d > rimQ, ux = d ? sx / d : 0, uy = d ? sy / d : -1;
        if (out) { sx = ux * rimQ; sy = uy * rimQ; }
        sx += W / 2; sy += W / 2;
        if (out) {
          // a dark medallion ringed in yellow, its point nudging outward toward the quest (as the story's bronze one does)
          const nud = Math.floor(tm * 2.5) % 2, b0 = 10 + nud, px = -uy, py = ux, tri = (r0, r1, w) => { x.beginPath(); x.moveTo(sx + ux * r1, sy + uy * r1); x.lineTo(sx + ux * r0 + px * w, sy + uy * r0 + py * w); x.lineTo(sx + ux * r0 - px * w, sy + uy * r0 - py * w); x.closePath(); x.fill(); };
          x.fillStyle = '#1a110b'; tri(b0 - 2, b0 + 11, 7); x.fillStyle = '#ffe14a'; tri(b0, b0 + 8, 4.2);
          x.fillStyle = '#1a110b'; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 11, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#3a2416'; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 8, 0, Math.PI * 2); x.fill();
          x.strokeStyle = '#ffe14a'; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 9.5, 0, Math.PI * 2); x.stroke();
        } else {
          const ph = (tm * 1.2 + .5) % 1, rr = 6 + Math.floor(ph * 4) * 2;
          x.globalAlpha = 1 - ph * 0.8; x.strokeStyle = '#ffe14a'; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), rr, 0, Math.PI * 2); x.stroke();
        }
        x.globalAlpha = 1; blit('quest', sx, sy);
        continue;
      }
      if (d > rim) { if (!(m.active || m.tracked)) continue; sx *= rim / d; sy *= rim / d; }
      sx += W / 2; sy += W / 2;
      x.globalAlpha = known ? 1 : 0.6;
      blit(MK_ICON[kind], sx, sy, kind === 'city' && W >= 140 ? 1.5 : 1);
    }
    x.globalAlpha = 1;
    const a = P.angle ?? P.yaw ?? P.facing ?? Math.PI, pl = ART.cnv['pi-player'];
    if (pl) { x.save(); x.translate(W / 2, W / 2); x.rotate(Math.PI - a + rot); x.drawImage(pl, -pl.width / 2, -pl.height / 2); x.restore(); }
    ui.setNorth(rot);
  };

  // ---------------- skills + potions ----------------
  // round 30 (Roy: unlimited skill places): the bar holds one button per place it is told to show (ui.setSkills' `bar`), made as needed
  const skillEls = [], skHud = [], skTouch = [{}, {}, {}, {}, {}, {}];
  const skRow = $('#skillbar .skslots', hud);
  const hookSkill = (b, i) => {
    skillEls[i] = b; skHud[i] = skHud[i] || {}; if (i === 3) b.classList.add('ult');
    b.addEventListener('click', () => ui.onSkill?.(i));
    b.addEventListener('mouseenter', () => tipShow(i)); b.addEventListener('mouseleave', tipHide);
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) tipShow(i); }); b.addEventListener('blur', tipHide);
    b.addEventListener('touchstart', () => { clearTimeout(tipHold); tipHold = setTimeout(() => tipShow(i), 450); }, { passive: true });
    for (const ev of ['touchend', 'touchcancel']) b.addEventListener(ev, () => { clearTimeout(tipHold); setTimeout(tipHide, 1400); });
  };
  let barKey = '0,1,2,4,5,3';
  function layoutBar(bar) {
    const k = bar.join(','); if (k === barKey) return; barKey = k;
    if (tipI >= 0 && !bar.includes(tipI)) tipHide();
    for (const el of [...skRow.children]) if (!bar.includes(+el.dataset.i)) { el.remove(); skillEls[+el.dataset.i] = null; skHud[+el.dataset.i] = {}; }
    for (const i of bar) { if (!skillEls[i]) hookSkill(h(skillSlot(i, '')), i); skRow.appendChild(skillEls[i]); } // (appendChild moves it into the bar's order)
    const n = bar.length; skRow.parentNode.classList.toggle('many', n > 8); skRow.parentNode.classList.toggle('lots', n > 13);
  }
  $$('.slot.potion', hud).forEach((b) => b.addEventListener('click', () => ui.onPotion?.(+b.dataset.p)));
  function applySkill(el, prev, s, touch) {
    const id = s ? s.id ?? s.name ?? '?' : null;
    if (prev.id !== id || prev.icon !== s?.icon) {
      prev.id = id; prev.icon = s?.icon; prev.cd = -1; prev.noMana = null; prev.mana = undefined; prev.wrong = null;
      el.classList.toggle('empty', !s);
      setIconVar(el, s?.icon, '--icon', () => prev.id === id);
      el.setAttribute('aria-label', s ? `${s.key ? s.key + ': ' : ''}${label(s.name)}${s.mana ? ` (${s.mana} ${t(UI.mana)})` : ''}` : t(UI.emptySlot));
      el.removeAttribute('title');
      if (touch && !$('.cd', el)) el.appendChild(h('<span class="cd"></span>'));
    }
    if (!s) return;
    const cd = clamp(+s.cd || 0, 0, 1);
    if (Math.abs(cd - prev.cd) > 0.002 || (cd === 0) !== (prev.cd === 0)) {
      if (prev.cd > 0 && cd === 0) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      prev.cd = cd; el.style.setProperty('--cd', cd.toFixed(3)); el.classList.toggle('cooling', cd > 0);
    }
    const noMana = s.noMana ?? (s.ready === false && cd <= 0);
    if (noMana !== prev.noMana) { prev.noMana = noMana; el.classList.toggle('nomana', !!noMana); }
    if (!!s.recast !== !!prev.recast) { prev.recast = !!s.recast; el.classList.toggle('recast', prev.recast); } // round 31: a double cast's second cast waits
    if (s.mana !== prev.mana) {
      prev.mana = s.mana;
      if (touch) { if (s.mana) el.dataset.mana = s.mana; else delete el.dataset.mana; } else $('.mana', el).textContent = s.mana || '';
    }
    if (s.color !== prev.color) { prev.color = s.color; el.style.setProperty('--sk', s.color || '#d29a3a'); }
    const wrong = !!(s.wrongWeapon ?? !needsOk(s.needs, ui.weaponStyle));
    if (wrong !== prev.wrong || s.needs !== prev.needs) {
      prev.wrong = wrong; prev.needs = s.needs; el.classList.toggle('wrong', wrong);
      if (s.needs) el.dataset.needs = s.needs; else delete el.dataset.needs;
    }
    if (!touch && prev.key !== s.key) { prev.key = s.key; $('.key', el).textContent = s.key || '—'; el.classList.toggle('nokey', !s.key); } // the key as bound (keys.js); none: '—'
  }
  let lastSlots = [];
  // ---- round 28 (Roy): a hover tooltip on the six skill slots (replaces the native title)
  const skTip = h('<div id="sktip" role="tooltip" aria-hidden="true"></div>'); root.appendChild(skTip);
  let tipI = -1, tipHtml = '', tipHold = null;
  const tipBlocked = () => hud.classList.contains('hidden') || hud.classList.contains('cut') || !!root.querySelector('.overlay:not(.hidden), #dialog:not(.hidden), #narr:not(.hidden)');
  function tipHide() { tipI = -1; tipHtml = ''; skTip.classList.remove('on'); skTip.setAttribute('aria-hidden', 'true'); }
  function tipRender() {
    if (tipI < 0) return;
    const el = skillEls[tipI], s = lastSlots[tipI];
    if (!el || tipBlocked()) { tipHide(); return; }
    const k = (s ? s.key : actionKey('skill' + tipI, true)) || '—';
    let html;
    if (!s) html = `<div class="tt-h"><b>${esc(t(UI.emptySlot))}</b><kbd>${esc(k)}</kbd></div><p>${esc(fmt(t(UI.skTipEmpty), { k: actionKey('inventory', true) || 'I' }))}</p>`;
    else {
      const wrong = !!(s.wrongWeapon ?? !needsOk(s.needs, ui.weaponStyle)), n = Array.isArray(s.needs) ? s.needs[0] : s.needs;
      const cdLeft = (s.cd || 0) * (s.cdTotal || 0), state = wrong ? ['bad', t(UI.wrongWeapon)] : cdLeft > 0 ? ['cool', fmt(t(UI.skTipCool), { n: cdLeft.toFixed(1) })] : s.noMana ? ['bad', t(UI.noMana)] : ['ok', t(UI.skTipReady)];
      html = `<div class="tt-h"><b style="color:${esc(s.color || '#f2cf72')}">${esc(label(s.name))}</b><kbd>${esc(k)}</kbd></div>`
        + `<div class="tt-t${n && wrong ? ' bad' : ''}">${esc(s.ult ? t(UI.skTipUlt) : n ? fmt(t(UI.needs), { x: t(UI.needsKind[n]) || n }) : t(UI.skTipAny))}</div>`
        + (s.desc ? `<p>${esc(label(s.desc))}</p>` : '')
        + `<div class="tt-n">${s.mana ? `<span class="m">${esc(s.mana)} ${esc(t(UI.mana))}</span>` : ""}<span>${esc(t(UI.cooldown))} ${esc(s.cdTotal ?? '—')}${esc(t(UI.sec))}</span>${s.power && !s.ult ? `<span>${esc(t({ he: 'עוצמה', en: 'Power' }))} ×${esc(s.power.toFixed(1))}</span>` : ''}</div>`
        + `<div class="tt-s ${state[0]}">${esc(state[1])}</div>`;
    }
    skTip.style.setProperty('--sk', s?.color || '#d29a3a');
    if (html !== tipHtml) { tipHtml = html; skTip.innerHTML = html; skTip.dir = document.documentElement.lang === 'he' ? 'rtl' : 'ltr'; }
    skTip.classList.add('on'); skTip.setAttribute('aria-hidden', 'false');
    const r = el.getBoundingClientRect(), w = skTip.offsetWidth, hh = skTip.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let y = r.top - hh - 12; if (y < 8) y = r.bottom + 12;
    skTip.style.left = x + 'px'; skTip.style.top = y + 'px';
  }
  function tipShow(i) { tipI = i; tipHtml = ''; tipRender(); }
  $$('.slot.skill', skRow).forEach((b) => hookSkill(b, +b.dataset.i)); // the first six, drawn with the HUD
  addEventListener('keydown', (e) => { if (tipI >= 0 && e.key === 'Escape') tipHide(); });
  // style: the equipped weapon's style ('blade' | 'spear' | 'twohand' | 'polearm' | 'dual') or an array of tags
  ui.weaponStyle = null;
  ui.setWeaponStyle = (style) => { ui.weaponStyle = style ?? null; ui.setSkills(lastSlots); };
  // slots: by place (null: empty); bar: the places the desktop bar shows, in order (main.js barSlots; none given: the first six)
  ui.setSkills = (slots = [], bar) => {
    lastSlots = slots;
    if (bar) layoutBar(bar);
    if (tipI >= 0) tipRender();
    for (let i = 0; i < skillEls.length; i++) {
      const s = slots[i] || null;
      if (skillEls[i]) { applySkill(skillEls[i], skHud[i], s, false); if (!s) { skHud[i].key = null; $('.key', skillEls[i]).textContent = actionKey('skill' + i, true) || '—'; skillEls[i].classList.remove('nokey'); } }
    }
    for (let i = 0; i < 4; i++) { // the touch arc: places 0 1 2 and the ultimate
      const tb = root.querySelector(`#touch .tb.s${i + 1}`);
      if (tb) { if (skTouch[i].el !== tb) skTouch[i] = { el: tb }; applySkill(tb, skTouch[i], slots[i] || null, true); }
    }
  };
  const potEls = $$('.slot.potion', hud);
  const potCount = [null, null];
  ui.setPotions = ({ hp, mp } = {}) => {
    [hp, mp].forEach((n, i) => {
      if (n == null) return; n = Math.max(0, n | 0);
      const el = potEls[i];
      if (potCount[i] !== n) {
        const more = potCount[i] != null && n > potCount[i];
        potCount[i] = n; $('.cnt', el).textContent = n; el.classList.toggle('empty', n === 0);
        if (more) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      }
      if (i === 0) { const tb = root.querySelector('#touch .tb.p1'); if (tb) { tb.dataset.count = n; tb.classList.toggle('empty', n === 0); } }
      if (i === 1) { const tb = root.querySelector('#touch .tb.p2'); if (tb) { tb.dataset.count = n; tb.classList.toggle('empty', n === 0); } }
    });
  };

  // ---------------- float texts ----------------
  // o.up (round 31, Roy): a skill's damage in ticks rises straight up (no sideways drift), each next number a little higher (o.lift px)
  ui.floatText = (x, y, text, kind = 'dmg', o) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    while (floats.childElementCount > 46) floats.firstChild.remove();
    let s = typeof text === 'object' && text ? t(text) : text;
    // round 30 (levels to 300): a big number reads short (312k, 3.3M)
    const big = typeof s === 'number' && kind !== 'lvl' && Math.abs(s) >= 1e5;
    if (big) s = Math.abs(s) >= 1e6 ? (s / 1e6).toFixed(Math.abs(s) < 1e7 ? 2 : 1).replace(/\.?0+$/, '') + 'M' : Math.round(s / 1e3) + 'k';
    if (typeof s === 'number' || big) s = kind === 'exp' ? `+${s} EXP` : kind === 'heal' ? `+${s}` : kind === 'lvl' ? `${t(UI.lv)} ${s}` : `${s}`;
    if ((s == null || s === '') && kind === 'miss') s = t(UI.miss);
    const el = document.createElement('span');
    el.className = 'ft ' + kind; el.textContent = s;
    // round 33 (Roy): a critical blow no longer says so over its number: its colour is enough
    if (kind === 'dmg' && o?.tone) el.classList.add('t' + o.tone); // round 33 (Roy): a darker yellow for a blow above what it should be (entities.js dmgTone)
    el.style.left = x + 'px'; el.style.top = y + 'px';
    if (o?.up) { el.classList.add('up'); el.style.setProperty('--dx', '0px'); if (o.lift) el.style.top = (y - o.lift) + 'px'; }
    else el.style.setProperty('--dx', ((Math.random() - 0.5) * 34).toFixed(1) + 'px');
    el.addEventListener('animationend', () => el.remove());
    floats.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  };

  // ---------------- level up / item get / discovery ----------------
  ui.levelUp = (level, sub) => {
    play('levelup');
    $$('.levelup', banner).forEach((e) => e.remove());
    const el = h(`<div class="levelup" role="status">
      <div class="rays" aria-hidden="true"></div>
      <div class="lu-title">LVL UP!</div>
      <div class="lu-medal"><span>${tx(UI.lv)}</span><b>${esc(level)}</b></div>
      <div class="lu-sub">${tx(sub ?? UI.levelUpSub)}</div></div>`);
    banner.appendChild(el);
    say(`${t(UI.levelUp)} ${t(UI.level)} ${level}`);
    setTimeout(() => el.remove(), 3600);
  };
  ui.itemGet = ({ name, icon, rarity = 'common', count = 1, id } = {}) => {
    const r = rar(rarity);
    play('item');
    const el = h(`<div class="itemget r-${r}">
      <span class="slotic"><span class="tic" ${iconAttr(icon, id)}></span></span>
      <span class="txt"><small>${tx(UI.received)}${r !== 'common' ? ` · <em>${tx(gradeTxt(r))}</em>` : ''}</small><b>${tx(name)}</b></span>
      ${count > 1 ? `<span class="x">×${esc(count)}</span>` : ''}</div>`);
    if (!icon && !iconCache.has(id)) $('.tic', el).style.backgroundImage = 'var(--pi-star)';
    feed.prepend(el);
    while (feed.childElementCount > 4) feed.lastChild.remove();
    say(`${t(UI.received)}: ${t(name)}${count > 1 ? ' ×' + count : ''}`);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, 3400);
  };
  let discQ = Promise.resolve();
  ui.discover = (title, subtitle) => {
    discQ = discQ.then(async () => {
      play('discover');
      const el = h(`<div class="discover" role="status">
        <div class="ds-sub">${tx(subtitle ?? UI.discovered)}</div>
        <div class="ds-rule" aria-hidden="true"></div>
        <div class="ds-title">${tx(title)}</div>
        <div class="ds-rule" aria-hidden="true"></div></div>`);
      banner.appendChild(el); say(t(title));
      await sleep(4300); el.remove();
    });
    return discQ;
  };

  // ---------------- dialogue ----------------
  let typing = null;
  const nameEl = $('.name', dialog), nameRb = $('.rb', nameEl);
  function setSpeaker(who) {
    const info = NAMES[who] || { n: who, c: '#e7ddc4' };
    nameRb.textContent = t(info.n);
    dialog.style.setProperty('--spk', info.c);
    nameEl.classList.toggle('dark', lum(info.c) < 0.5);
    nameEl.classList.toggle('hidden', who === 'none' || !info.n);
    ui.speaker = who; ui.speakerColor = info.c;
  }
  ui.say = (who, line) => new Promise((resolve) => {
    setSpeaker(who); ui.talking = true;
    const txt = $('.text', dialog); const full = t(line); txt.textContent = '';
    $('.choices', dialog).innerHTML = ''; dialog.classList.remove('choice');
    dialog.classList.remove('hidden'); catcher.classList.remove('hidden');
    $('.more', dialog).innerHTML = `<span>${tx(input.touch ? UI.contTouch : UI.contDesk)}</span><span class="arrow">${LANGV() === 'he' ? '◀' : '▶'}</span>`;
    let i = 0; let done = false;
    const step = () => {
      if (i < full.length) {
        i += 1; txt.textContent = full.slice(0, i);
        if (i % 3 === 0 && full[i - 1] !== ' ') audio.sfxPlay('text');
        typing = setTimeout(step, 22);
      } else { done = true; ui.talking = false; dialog.classList.add('done'); }
    };
    dialog.classList.remove('done');
    step();
    const adv = () => {
      if (!done) { clearTimeout(typing); txt.textContent = full; done = true; ui.talking = false; dialog.classList.add('done'); return; }
      ui.speaker = null; ui.talking = false;
      dialog.removeEventListener('click', adv); catcher.removeEventListener('click', adv); ui._adv = null; dialog.classList.add('hidden'); catcher.classList.add('hidden'); resolve();
    };
    dialog.addEventListener('click', adv); catcher.addEventListener('click', adv);
    ui._adv = adv;
  });
  ui.choose = (who, line, options) => new Promise((resolve) => {
    setSpeaker(who); ui.talking = false;
    $('.text', dialog).textContent = t(line);
    const box = $('.choices', dialog); box.innerHTML = '';
    dialog.classList.add('choice', 'done'); dialog.classList.remove('hidden');
    options.forEach((o, idx) => {
      const b = document.createElement('button'); b.type = 'button';
      b.innerHTML = `<i class="bullet" aria-hidden="true"></i><span>${tx(o)}</span>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); audio.sfxPlay('ui'); ui.speaker = null; dialog.classList.add('hidden'); dialog.classList.remove('choice'); ui._adv = null; resolve(idx); });
      box.appendChild(b);
    });
    ui._adv = null;
    setTimeout(() => box.querySelector('button')?.focus(), 30);
  });
  // arrow keys move between choice buttons
  $('.choices', dialog).addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const bs = $$('button', e.currentTarget), i = bs.indexOf(document.activeElement);
    const n = bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]; n?.focus(); e.preventDefault();
  });

  // ---------------- narration ----------------
  ui.narrate = async (lines, opts = {}) => {
    narr.classList.remove('hidden'); narr.style.background = opts.clear ? 'rgba(5,7,16,.35)' : '';
    narr.classList.toggle('clear', !!opts.clear);
    $('.skip', narr).textContent = t(UI.skip);
    const p = $('p', narr);
    for (const [i, line] of lines.entries()) {
      const big = typeof line === 'object' && line.big;
      p.className = big ? 'big' : ''; p.textContent = t(big ? line.text : line);
      narr.classList.toggle('isbig', !!big);
      void p.offsetWidth; p.classList.add('in');
      opts.onLine?.(i); // the story can set something going under a given caption (the prologue's glide down to the yard)
      await new Promise((res) => {
        let ready = false; setTimeout(() => (ready = true), 450);
        const go = () => { if (!ready) return; narr.removeEventListener('click', go); ui._adv = null; res(); };
        narr.addEventListener('click', go); ui._adv = go;
      });
      audio.sfxPlay('ui');
      p.classList.remove('in'); await sleep(350);
    }
    narr.classList.add('hidden');
  };

  ui.card = (act, title) => new Promise((res) => {
    $('.act', card).textContent = t(act); $('.ttl', card).textContent = t(title);
    card.classList.remove('hidden', 'show'); void card.offsetWidth; card.classList.add('show');
    setTimeout(() => { card.classList.add('hidden'); card.classList.remove('show'); res(); }, 3600);
  });

  let toastT = null;
  // ---------------- two kinds of message (round 23, Roy: "general notes, like the combo, under the icons by the map") ----------------
  // The centre parchment (#toast) is for what happens in the world and the story: a scene's words, someone calling out, the
  // wandering trader riding up (Roy likes that one where it is), an ambush, a boss's warning. Everything else is a general
  // note about the game itself (how to fight, quest accepted / updated, can wield, need level, speed on, a cave marked...)
  // and goes to a small column of notes under the map / satchel / pause buttons, out of the play area.
  // ui.toast(html, ms, where): `where` 'centre' or 'note' decides; without it: a line someone says ("<b>Name:</b> ...")
  // is centre, and so is anything from the story and world-event modules below; the rest is a note.
  const CENTRE_SRC = new Set(['story', 'isle', 'encounters', 'flow', 'boss']);
  const SPEAKER = /^\s*<b>[^<]{1,40}:<\/b>/;
  // the module that asked (the first one on the stack that isn't this file or main.js's g.S.toast relay; main.js itself
  // only sends notes): cheap, once a message, and every browser's stack names the script's URL
  const callerSrc = () => { const st = new Error().stack || ''; for (const m of st.matchAll(/\/js\/([\w-]+)\.js/g)) if (m[1] !== 'ui' && m[1] !== 'main') return m[1]; return 'main'; };
  ui.toastWhere = (html, where) => (where === 'centre' || where === 'note' ? where : SPEAKER.test(html) ? 'centre' : CENTRE_SRC.has(callerSrc()) ? 'centre' : 'note');
  ui.toast = (html, ms = 4200, where) => {
    if (!html) return;
    if (ui.toastWhere(String(html), where) === 'note') { ui.note(html, ms); return; }
    toast.innerHTML = html; toast.classList.remove('hidden');
    clearTimeout(toastT); if (ms) toastT = setTimeout(() => toast.classList.add('hidden'), ms);
  };
  ui.hideToast = () => toast.classList.add('hidden');
  // the notes column: newest at the foot, three at most (the oldest steps aside), the same note again only restarts its
  // clock. It never takes clicks, so it can't get in the way of the buttons above it.
  const notes = h(`<div id="notes" aria-live="polite"></div>`);
  root.append(notes);
  const dropNote = (el) => { if (!el || el._out) return; el._out = true; clearTimeout(el._t); el.classList.add('out'); setTimeout(() => el.remove(), 320); };
  ui.note = (html, ms = 4200) => {
    if (!html) return;
    html = String(html);
    let el = [...notes.querySelectorAll('.note')].find((e) => e._html === html && !e._out);
    if (!el) {
      el = h(`<div class="note"><i class="nd" aria-hidden="true"></i><p></p></div>`); el._html = html; $('p', el).innerHTML = html;
      notes.append(el);
      const live = [...notes.querySelectorAll('.note')].filter((e) => !e._out);
      while (live.length > 3) dropNote(live.shift());
    } else { el.classList.remove('pop'); void el.offsetWidth; }
    el.classList.add('pop');
    clearTimeout(el._t); el._t = setTimeout(() => dropNote(el), Math.max(2600, ms || 6000));
    return el;
  };
  ui.hideNotes = () => { for (const e of notes.querySelectorAll('.note')) dropNote(e); };

  // ---------------- first-time explanations (round 22, Roy) ----------------
  // ui.tip(key, L(he, en)): the shortest hint of what something is, the first time it opens; once per key, ever (kept in
  // the save, so it follows her to another device), never while Settings > Explanations is off. One at a time: later
  // ones wait their turn. Returns true when the hint will show.
  const tipEl = h(`<div id="tip" class="frame hidden" role="status" aria-live="polite"><i class="tq" aria-hidden="true"></i><p></p>
    <div class="tb"><button type="button" class="tgot"></button><button type="button" class="tno"></button></div></div>`);
  notes.prepend(tipEl); // round 23: the explanations are general notes too: at the head of the notes column (over a menu: at its foot, style.css)
  let TIPS = null, tipCur = null, tipT = null;
  const tipQ = [];
  const tipState = () => { if (!TIPS) { const sv = localLoad(); TIPS = { off: !!sv.tips?.off, seen: new Set(sv.tips?.seen || []) }; } return TIPS; };
  const tipSave = () => { const S = tipState(); save({ tips: { off: S.off, seen: [...S.seen] } }); };
  const hideTip = () => { clearTimeout(tipT); tipEl.classList.add('hidden'); tipCur = null; };
  function nextTip() {
    hideTip();
    const S = tipState(), n = tipQ.shift(); if (!n || S.off) { tipQ.length = 0; return; }
    tipCur = n; S.seen.add(n.key); tipSave();
    $('p', tipEl).innerHTML = t(n.text);
    $('.tgot', tipEl).textContent = t(UI.tipGot); $('.tno', tipEl).textContent = t(UI.tipNoMore);
    tipEl.classList.remove('hidden'); tipEl.classList.remove('pop'); void tipEl.offsetWidth; tipEl.classList.add('pop');
    say(`${t(UI.tipHint)}: ${$('p', tipEl).textContent}`);
    tipT = setTimeout(nextTip, clamp($('p', tipEl).textContent.length * 85, 7000, 14000));
  }
  $('.tgot', tipEl).onclick = (e) => { e.stopPropagation(); sfx('ui'); nextTip(); };
  $('.tno', tipEl).onclick = (e) => { e.stopPropagation(); sfx('ui'); ui.setTips(false); };
  ui.tip = (key, text) => {
    const S = tipState();
    if (S.off || !key || !text || S.seen.has(key) || tipCur?.key === key || tipQ.some((q) => q.key === key)) return false;
    tipQ.push({ key, text }); if (!tipCur) nextTip();
    return true;
  };
  ui.tipsOn = () => !tipState().off;
  ui.setTips = (on) => { tipState().off = !on; if (!on) { tipQ.length = 0; hideTip(); } tipSave(); };
  ui.tipSeen = (key) => tipState().seen.has(key);
  uiRef = ui;
  let promptTxt = null;
  ui.prompt = (txt) => {
    if (txt === promptTxt) return; promptTxt = txt;
    if (!txt) { prompt.classList.add('hidden'); return; }
    const m = /^\s*\[([^\]]{1,6})\]\s*(.*)$/.exec(txt);
    prompt.innerHTML = m ? `<kbd>${esc(m[1])}</kbd><span>${esc(m[2])}</span>` : `${ico('diamond', 1)}<span>${esc(txt)}</span>`;
    prompt.classList.remove('hidden');
  };

  // advance via keyboard / touch buttons
  ui.update = () => { if (consume('advance') && ui._adv) ui._adv(); };

  // ---------------- generic menus (pause, how to play, game over) ----------------
  const crest = '<i class="crest" aria-hidden="true"></i>';
  ui.overlay = (id, html) => {
    let o = document.getElementById(id); if (o) o.remove();
    o = h(`<div id="${id}" class="overlay" role="dialog" aria-modal="true"><div class="frame">${crest}${html}</div></div>`);
    root.appendChild(o); return o;
  };
  ui.closeOverlay = (id) => document.getElementById(id)?.remove();
  // volume sliders (pause menu): master, music, effects; audio.setVolume saves them in this browser
  ui.volumePanel = () => {
    const rows = [['master', UI.volMaster], ['music', UI.volMusic], ['sfx', UI.volSfx]].map(([k, lbl]) => {
      const v = Math.round((audio.getVolume?.(k) ?? 1) * 100);
      return `<label class="volrow"><span class="vl">${tx(lbl)}</span><input type="range" min="0" max="100" step="5" value="${v}" data-k="${k}" style="--v:${v}%" aria-label="${tx(UI.volume)}: ${tx(lbl)}"><output>${v}%</output></label>`;
    }).join('');
    const el = h(`<fieldset class="volbox"><legend>${tx(UI.volume)}</legend>${rows}</fieldset>`);
    el.querySelectorAll('input').forEach((inp) => {
      const out = inp.parentElement.querySelector('output');
      inp.addEventListener('input', () => { const v = +inp.value; inp.style.setProperty('--v', v + '%'); out.textContent = v + '%'; audio.setVolume?.(inp.dataset.k, v / 100); });
      inp.addEventListener('change', () => { if (inp.dataset.k !== 'music') sfx(inp.dataset.k === 'sfx' ? 'hit_blade' : 'ui'); });
      inp.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); }); // arrows move the slider, not V
    });
    // round 22 (Roy): Settings, under the volume: first-time explanations on or off (ui.tip). It rides with the volume
    // panel so the pause menu (main.js) needs no change to show it.
    const set = h(`<fieldset class="volbox setbox"><legend>${tx(UI.settings)}</legend>
      <button type="button" class="slab ghost tipsw"></button><small class="sethelp">${tx(UI.tipsHelp)}</small></fieldset>`);
    const sw = $('.tipsw', set), draw = () => { const on = ui.tipsOn(); sw.textContent = t(on ? UI.tipsOn : UI.tipsOff); sw.setAttribute('aria-pressed', String(on)); };
    sw.onclick = () => { ui.setTips(!ui.tipsOn()); draw(); sfx('ui'); };
    draw();
    const wrap = document.createElement('div'); wrap.className = 'setwrap'; wrap.append(el, set);
    return wrap;
  };
  // cheat codes (pause menu): a slab opens a small box; a code toggles its cheat, the chips show what is on (a click turns one off)
  ui.codesPanel = ({ text: C, list, enter }) => {
    const el = h(`<div class="codes"><button class="slab ghost" type="button" aria-expanded="false">${tx(C.codes)}</button>
      <fieldset class="volbox codebox hidden"><legend>${tx(C.codes)}</legend>
        <form class="coderow"><input type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" placeholder="${tx(C.enter)}" aria-label="${tx(C.enter)}"><button class="slab" type="submit">${tx(C.ok)}</button></form>
        <div class="chips"></div><p class="codemsg" role="status" aria-live="polite"></p></fieldset></div>`);
    const box = $('.codebox', el), inp = $('input', el), chips = $('.chips', el), msg = $('.codemsg', el), open = el.firstChild;
    const draw = () => {
      const on = list();
      chips.innerHTML = on.length ? on.map((c) => `<button type="button" class="chip" data-code="${esc(c.code)}" title="${esc(t(C.off(c.name, c.code)).replace(/<[^>]+>/g, ''))}"><kbd>${esc(c.code)}</kbd><span>${tx(c.name)}</span><i aria-hidden="true">×</i></button>`).join('') : `<span class="dim">${tx(C.none)}</span>`;
      chips.querySelectorAll('.chip').forEach((b) => { b.onclick = () => use(b.dataset.code); });
    };
    const use = (code) => {
      if (!String(code).trim()) return;
      const r = enter(code), m = !r.known ? C.unknown : r.on ? C.on(r.name, r.code) : C.off(r.name, r.code);
      msg.innerHTML = t(m); msg.classList.toggle('bad', !r.known); if (!r.once) ui.toast(t(m), 2600); // a one-off code (MAP) sends its own note
      sfx(r.known ? 'ui' : 'deflect'); inp.value = ''; draw(); msg.scrollIntoView({ block: 'nearest' });
    };
    open.onclick = () => { const on = box.classList.toggle('hidden') === false; open.setAttribute('aria-expanded', String(on)); if (on) { draw(); setTimeout(() => { box.scrollIntoView({ block: 'nearest' }); inp.focus({ preventScroll: true }); }, 20); } };
    $('form', el).onsubmit = (e) => { e.preventDefault(); use(inp.value); };
    inp.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // typed digits are not potions or skills
    draw();
    return el;
  };

  // =====================================================================================
  // world map
  // =====================================================================================
  let map = null;
  ui.mapOpen = false;
  function toDrawable(src) {
    return new Promise((res) => {
      if (!src) return res(null);
      if (typeof src === 'string') { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; return; }
      if (typeof src.then === 'function') return src.then((v) => toDrawable(v).then(res), () => res(null));
      res(src);
    });
  }
  const dimsOf = (d) => [d.naturalWidth || d.videoWidth || d.width || 0, d.naturalHeight || d.videoHeight || d.height || 0];

  ui.openMap = (opts = {}) => {
    if (map) { ui.refreshMap(opts); return; }
    play('map_open');
    const prevFocus = document.activeElement;
    const el = h(`<div id="worldmap" class="overlay mapov" role="dialog" aria-modal="true" aria-label="${tx(UI.worldMap)}">
      <div class="mapframe parch">
        <div class="maphead">
          <h2 class="ribbon"><span>${tx(UI.worldMap)}</span></h2>
          <div class="maptools">
            <button class="mt zout" aria-label="${tx(UI.zoomOut)}" title="${tx(UI.zoomOut)}"><span aria-hidden="true">−</span></button>
            <button class="mt zin" aria-label="${tx(UI.zoomIn)}" title="${tx(UI.zoomIn)}"><span aria-hidden="true">+</span></button>
            <button class="mt ctr" aria-label="${tx(UI.centerMe)}" title="${tx(UI.centerMe)}">${ico('target')}</button>
            <button class="mt leg" aria-label="${tx(UI.legend)}" title="${tx(UI.legend)}" aria-expanded="false">${ico('scroll')}</button>
            <button class="mt x" aria-label="${tx(UI.close)}" title="${tx(UI.close)}">${ico('close')}</button>
          </div>
        </div>
        <div class="mapbody">
          <div class="mapview" tabindex="0" aria-label="${tx(UI.worldMap)}">
            <div class="mapworld"><canvas class="mimg"></canvas><canvas class="mfog"></canvas></div>
            <div class="mapvig" aria-hidden="true"></div>
            <div class="mapmarks"></div>
            <button class="nextptr hidden" type="button"><span class="dir" aria-hidden="true"></span>${ico('gstar', 2)}</button>
            <button class="nextban hidden" type="button"></button>
            <div class="mappop hidden"></div>
            <div class="rose" aria-hidden="true">${ico('compass', 3)}<b>N</b></div>
          </div>
          <aside class="legend"><h3>${tx(UI.legend)}</h3><ul></ul></aside>
        </div>
        <p class="maphint${opts.onGround ? ' tp' : ''}">${opts.onGround && opts.groundHint ? esc(opts.groundHint) : tx(input.touch ? UI.mapHintTouch : UI.mapHintDesk)}</p>
      </div></div>`);
    root.appendChild(el);
    const M = map = {
      el, opts: { ...opts }, view: $('.mapview', el), world: $('.mapworld', el), img: $('.mimg', el), fog: $('.mfog', el),
      marks: $('.mapmarks', el), pop: $('.mappop', el), iw: 1024, ih: 1024, s: 1, ox: 0, oy: 0, minS: 0.1, maxS: 8,
      vw: 1, vh: 1, els: [], playerEl: null, nextEl: null, popFor: null, raf: 0, prevFocus, ready: false,
      ban: $('.nextban', el), ptr: $('.nextptr', el),
    };
    ui.mapOpen = true;
    const { view } = M;
    const layout = () => {
      const r = view.getBoundingClientRect(); M.vw = r.width || 1; M.vh = r.height || 1;
      const prevMin = M.minS;
      M.minS = Math.min(M.vw / M.iw, M.vh / M.ih); M.maxS = Math.max(M.minS * 10, 4);
      if (!M.ready) return;
      M.s = clamp(M.s * (M.minS / (prevMin || M.minS)), M.minS, M.maxS);
    };
    const clampView = () => {
      const w = M.iw * M.s, hh = M.ih * M.s;
      M.ox = w <= M.vw ? (M.vw - w) / 2 : clamp(M.ox, M.vw - w, 0);
      M.oy = hh <= M.vh ? (M.vh - hh) / 2 : clamp(M.oy, M.vh - hh, 0);
    };
    const apply = () => {
      M.raf = 0;
      M.world.style.transform = `translate(${M.ox}px,${M.oy}px) scale(${M.s})`;
      M.world.style.width = M.iw + 'px'; M.world.style.height = M.ih + 'px';
      const sw = M.iw * M.s, sh = M.ih * M.s;
      for (const e of M.els) e.style.transform = `translate(${(M.ox + e._uv[0] * sw).toFixed(1)}px,${(M.oy + e._uv[1] * sh).toFixed(1)}px)`;
      view.classList.toggle('far', M.s < M.minS * 1.6);
      view.classList.toggle('near', M.s > M.minS * 4);
      if (M.nextEl) {
        const nx = M.ox + M.nextEl._uv[0] * sw, ny = M.oy + M.nextEl._uv[1] * sh, pad = -6;
        const off = nx < pad || ny < pad || nx > M.vw - pad || ny > M.vh - pad;
        M.ptr.classList.toggle('hidden', !off);
        if (off) {
          const cx = M.vw / 2, cy = M.vh / 2, a = Math.atan2(ny - cy, nx - cx);
          const k = Math.min((cx - 30) / (Math.abs(Math.cos(a)) || 1e-6), (cy - 30) / (Math.abs(Math.sin(a)) || 1e-6));
          M.ptr.style.transform = `translate(${(cx + Math.cos(a) * k).toFixed(0)}px,${(cy + Math.sin(a) * k).toFixed(0)}px)`;
          M.ptr.firstElementChild.style.transform = `rotate(${a.toFixed(3)}rad)`;
        }
      } else M.ptr.classList.add('hidden');
      if (M.popFor) placePop();
    };
    const schedule = () => { if (!M.raf) M.raf = requestAnimationFrame(apply); };
    M.apply = apply; M.schedule = schedule; M.layout = layout; M.clampView = clampView;
    const zoomAt = (px, py, f) => {
      const ns = clamp(M.s * f, M.minS, M.maxS); if (ns === M.s) return;
      M.ox = px - ((px - M.ox) * ns) / M.s; M.oy = py - ((py - M.oy) * ns) / M.s; M.s = ns; clampView(); schedule();
    };
    M.centerOn = (uv, s) => {
      if (s) M.s = clamp(s, M.minS, M.maxS);
      M.ox = M.vw / 2 - uv[0] * M.iw * M.s; M.oy = M.vh / 2 - uv[1] * M.ih * M.s; clampView(); schedule();
    };
    // pan / zoom
    const ptrs = new Map(); let drag = null, pinch = null; M.moved = false;
    view.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, ox: M.ox, oy: M.oy }; M.moved = false; }
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()]; const r = view.getBoundingClientRect();
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: M.s, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, ox: M.ox, oy: M.oy };
        M.moved = true; for (const id of ptrs.keys()) { try { view.setPointerCapture(id); } catch (err) { /* gone */ } }
      }
    });
    view.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()]; const r = view.getBoundingClientRect();
        const ns = clamp((pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d, M.minS, M.maxS);
        const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
        const wx = (pinch.mx - pinch.ox) / pinch.s, wy = (pinch.my - pinch.oy) / pinch.s;
        M.s = ns; M.ox = mx - wx * ns; M.oy = my - wy * ns; clampView(); schedule(); return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!M.moved && Math.hypot(dx, dy) > 6) { M.moved = true; try { view.setPointerCapture(e.pointerId); } catch (err) { /* gone */ } view.classList.add('grabbing'); hidePop(); }
      if (M.moved) { M.ox = drag.ox + dx; M.oy = drag.oy + dy; clampView(); schedule(); }
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 1) { const [p] = ptrs.values(); drag = { x: p.x, y: p.y, ox: M.ox, oy: M.oy }; }
      if (!ptrs.size) { drag = null; view.classList.remove('grabbing'); }
    };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('click', (e) => {
      if (M.moved) { e.stopPropagation(); e.preventDefault(); M.moved = false; return; }
      M.popWas = M.popFor;
      if (!e.target.closest('.mk') && !e.target.closest('.mappop')) hidePop();
    }, true);
    // the teleport cheat: a click on open ground (not a marker, popup or button) hands back that world point
    if (opts.onGround) view.classList.add('tp');
    view.addEventListener('click', (e) => {
      if (!M.opts.onGround || M.popWas || e.target.closest('.mk, .mappop, button')) return;
      const r = view.getBoundingClientRect(), b = M.opts.bounds; if (!b) return;
      const u = (e.clientX - r.left - M.ox) / (M.iw * M.s), v = (e.clientY - r.top - M.oy) / (M.ih * M.s);
      if (u < 0 || v < 0 || u > 1 || v > 1) return;
      M.opts.onGround(b.x0 + u * (b.x1 - b.x0), b.z0 + v * (b.z1 - b.z0));
    });
    view.addEventListener('wheel', (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = view.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
    }, { passive: false });
    view.addEventListener('keydown', (e) => {
      const k = e.key, step = 60, a = KEYS.actionOf(e.code); // the arrows, and whatever keys walk V (keys.js)
      if (k === 'ArrowLeft' || a === 'left') M.ox += step;
      else if (k === 'ArrowRight' || a === 'right') M.ox -= step;
      else if (k === 'ArrowUp' || a === 'up') M.oy += step;
      else if (k === 'ArrowDown' || a === 'down') M.oy -= step;
      else if (k === '+' || k === '=') { zoomAt(M.vw / 2, M.vh / 2, 1.3); e.preventDefault(); return; }
      else if (k === '-' || k === '_') { zoomAt(M.vw / 2, M.vh / 2, 1 / 1.3); e.preventDefault(); return; }
      else if (k === 'c' || k === 'C' || k === '0') { centerPlayer(); return; }
      else return;
      e.preventDefault(); clampView(); schedule();
    });
    $('.zin', el).onclick = () => zoomAt(M.vw / 2, M.vh / 2, 1.4);
    $('.zout', el).onclick = () => zoomAt(M.vw / 2, M.vh / 2, 1 / 1.4);
    const centerPlayer = () => { const p = M.opts.player; if (p) M.centerOn(toUV(p)); };
    const goNext = () => { const e = M.nextEl; if (!e) return; M.centerOn(e._uv); setTimeout(() => { if (map === M) showPop(e._m, e); }, 40); };
    M.ban.onclick = goNext; M.ptr.onclick = goNext;
    $('.ctr', el).onclick = centerPlayer;
    const legBtn = $('.leg', el);
    legBtn.onclick = () => { const on = !el.classList.contains('legend-on'); el.classList.toggle('legend-on', on); legBtn.setAttribute('aria-expanded', String(on)); };
    $('.x', el).onclick = () => ui.closeMap();
    el.addEventListener('pointerdown', (e) => { if (e.target === el) ui.closeMap(); });
    M.onResize = () => { layout(); clampView(); schedule(); };
    window.addEventListener('resize', M.onResize);
    // content
    loadMapImage(M).then(() => {
      if (map !== M) return;
      layout(); M.ready = true;
      const p = M.opts.player;
      M.s = clamp(M.minS * (M.opts.zoom ?? 2.53), M.minS, M.maxS); // Roy: the map opens 15% closer than it used to (2.2)
      M.centerOn(p ? toUV(p) : [0.5, 0.5]);
      apply();
    });
    renderMarkers(M); drawFog(M); renderLegend(M);
    layout(); clampView(); apply();
    setTimeout(() => view.focus({ preventScroll: true }), 30);
    ui.tip('map', UI.tips.map);
  };
  function toUV(p) {
    const b = map?.opts.bounds;
    if (b) return [(p.x - b.x0) / (b.x1 - b.x0 || 1), ((p.z ?? p.y) - b.z0) / (b.z1 - b.z0 || 1)];
    return [p.x ?? p.u ?? 0.5, p.y ?? p.v ?? 0.5];
  }
  async function loadMapImage(M) {
    const d = await toDrawable(M.opts.image);
    const c = M.img;
    if (d) { const [w, hh] = dimsOf(d); M.iw = w || 1024; M.ih = hh || 1024; c.width = M.iw; c.height = M.ih; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(d, 0, 0, M.iw, M.ih); }
    else { c.width = M.iw; c.height = M.ih; const x = c.getContext('2d'); x.fillStyle = '#d8c9a3'; x.fillRect(0, 0, M.iw, M.ih); }
    await drawFog(M);
  }
  async function drawFog(M) {
    const c = M.fog, d = await toDrawable(M.opts.fog);
    if (!d) { c.width = 1; c.height = 1; c.style.display = 'none'; return; }
    c.style.display = ''; c.width = M.iw; c.height = M.ih;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, M.iw, M.ih);
    x.drawImage(d, 0, 0, M.iw, M.ih);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#d6c69d'; x.fillRect(0, 0, M.iw, M.ih);
    x.globalCompositeOperation = 'source-atop';
    const pat = x.createPattern(ART.tex, 'repeat'); x.fillStyle = pat;
    x.save(); x.scale(Math.max(1, Math.round(M.iw / 512)), Math.max(1, Math.round(M.iw / 512))); x.fillRect(0, 0, M.iw, M.ih); x.restore();
    x.globalCompositeOperation = 'source-over';
  }
  const mkName = (m, kind) => ((m.label ?? m.name) != null ? t(m.label ?? m.name) : t(UI.mk[kind] || UI.mk.landmark));
  const chapterOf = (m) => {
    const c = m.chapter; if (c == null || c === '') return '';
    return typeof c === 'number' || /^\d+$/.test(String(c)) ? fmt(t(UI.chapterN), { n: c }) : t(c);
  };
  const MK_RANK = { city: 6, town: 5, home: 5, village: 4, landmark: 4, story: 4 };
  function renderMarkers(M) {
    M.marks.innerHTML = ''; M.els = []; M.nextEl = null;
    const add = (html, m, uv) => { const e = h(html); e._m = m; e._uv = uv; M.marks.appendChild(e); M.els.push(e); return e; };
    // later in the DOM = drawn on top: small pins first, then places, then the next destination
    const rank = (m) => (m.next ? 20 : m.active || m.tracked ? 10 : 0) + (MK_RANK[mkKind(m)] || 1);
    const list = [...(M.opts.markers || [])].sort((a, b) => rank(a) - rank(b));
    for (const m of list) {
      const kind = mkKind(m), known = mkKnown(m), place = PLACE_KINDS.includes(kind);
      const name = mkName(m, kind), named = (m.label ?? m.name) != null;
      const cls = ['mk', 't-' + kind, place ? 'place' : '', TRADE_KINDS.includes(kind) ? 'trade' : '', known ? '' : 'unknown', m.next ? 'next' : '', m.active ? 'active' : '', m.tracked ? 'tracked' : ''].filter(Boolean).join(' ');
      const aria = [name, t(UI.mk[kind] || ''), m.next ? (chapterOf(m) || t(UI.nextDest)) : '', known ? '' : t(UI.mk.unexplored)].filter(Boolean).join(', ');
      const e = add(`<button type="button" class="${cls}" aria-label="${esc(aria)}">
        ${m.next ? '<span class="ring" aria-hidden="true"></span><span class="ring r2" aria-hidden="true"></span>' : ''}${ico(MK_ICON[kind], MK_SCALE[kind] || 2)}
        ${m.next ? `<span class="nstar" aria-hidden="true">${ico('gstar', 2)}</span>` : ''}${m.lvl ? `<span class="lvtag">${esc(m.lvl)}</span>` : ''}${named || m.next ? `<span class="lb">${esc(name)}</span>` : ''}</button>`, m, toUV(m.ax != null ? { x: m.ax, z: m.az } : m));
      if (m.ax != null) e.style.cssText = `--i:${m.i | 0};--n:${m.n || 1}`; // a town's trades in a row under its name
      e.addEventListener('click', (ev) => { ev.stopPropagation(); showPop(m, e); });
      if (m.next && !M.nextEl) M.nextEl = e;
    }
    const p = M.opts.player;
    if (p) {
      const a = p.angle ?? p.yaw ?? p.facing ?? Math.PI;
      M.playerEl = add(`<div class="mk t-player" role="img" aria-label="${tx(UI.mk.player)}"><span class="pulse"></span><span class="pa" style="transform:rotate(${(Math.PI - a).toFixed(3)}rad)">${ico('player', 2)}</span></div>`, p, toUV(p));
    }
    // "Chapter 3 · Thebes" banner for the next destination
    const nm = M.nextEl?._m;
    if (nm) {
      const ch = chapterOf(nm) || t(UI.nextDest);
      M.ban.innerHTML = `${ico('gstar', 2)}<span class="nb-ch">${esc(ch)}</span><span class="nb-dot" aria-hidden="true">·</span><span class="nb-nm">${esc(mkName(nm, mkKind(nm)))}</span>`;
      M.ban.setAttribute('aria-label', `${ch} · ${mkName(nm, mkKind(nm))}`);
      M.ptr.setAttribute('aria-label', `${t(UI.nextDest)}: ${mkName(nm, mkKind(nm))}`);
      M.ban.classList.remove('hidden');
    } else M.ban.classList.add('hidden');
    M.schedule?.();
  }
  function renderLegend(M) {
    const ms = M.opts.markers || [];
    const kinds = new Set(ms.map(mkKind));
    if (M.opts.player) kinds.add('player');
    const order = ['player', 'city', 'town', 'village', 'home', 'landmark', 'story', 'tutshop', 'qoffer', 'quest', 'qlock', 'waystone', 'portal', 'dock', 'ferry', 'horse', ...TRADE_KINDS, 'merchant'];
    const rows = order.filter((k) => kinds.has(k)).map((k) => `<li>${ico(MK_ICON[k], 2)}<span>${tx(UI.mk[k])}</span></li>`);
    if (ms.some((m) => m.next)) rows.splice(kinds.has('player') ? 1 : 0, 0, `<li class="lg-next">${ico('gstar', 2)}<span>${tx(UI.mk.next)}</span></li>`);
    if (ms.some((m) => !mkKnown(m))) rows.push(`<li class="lg-unknown">${ico('hut', 2)}<span>${tx(UI.mk.unexplored)}</span></li>`);
    $('.legend ul', M.el).innerHTML = rows.join('');
  }
  function placePop() {
    const M = map, e = M.els.find((x) => x._m === M.popFor); if (!e) return hidePop();
    const sw = M.iw * M.s, sh = M.ih * M.s;
    const x = M.ox + e._uv[0] * sw, y = M.oy + e._uv[1] * sh;
    const pw = M.pop.offsetWidth, ph = M.pop.offsetHeight;
    let left = clamp(x - pw / 2, 6, M.vw - pw - 6), top = y - ph - 30;
    if (top < 6) top = y + 28;
    M.pop.style.transform = `translate(${left.toFixed(0)}px,${top.toFixed(0)}px)`;
  }
  function showPop(m, e) {
    const M = map; if (!M) return;
    const kind = mkKind(m), known = mkKnown(m);
    const canTravel = kind === 'waystone' && known && !!M.opts.onPick;
    const ch = m.next ? chapterOf(m) : '';
    M.pop.innerHTML = `<div class="pophead">${ico(MK_ICON[kind], 2)}<div><b>${esc(mkName(m, kind))}</b><small>${tx(UI.mk[kind])}</small></div></div>
      ${m.next ? `<p class="nextline">${ico('gstar', 1)}<span>${esc(ch ? ch + ' · ' + t(UI.nextDest) : t(UI.nextDest))}</span></p>` : ''}
      ${m.text ? `<p>${tx(m.text)}</p>` : ''}${m.sub && /^q/.test(kind) ? `<p>${esc(m.sub)}</p>` : ''}
      ${kind === 'waystone' ? (canTravel ? `<button type="button" class="slab go">${ico('waystone', 2)}<span>${tx(UI.travelTo)}</span></button>` : (!known ? `<p class="dim">${tx(UI.notAttuned)}</p>` : ''))
        : !known ? `<p class="dim">${tx(UI.notVisited)}</p>` : ''}`;
    M.pop.classList.remove('hidden'); M.popFor = m; placePop();
    const go = $('.go', M.pop);
    if (go) { go.onclick = () => { play('fast_travel'); M.opts.onPick?.(m.id, m); }; setTimeout(() => go.focus(), 20); }
  }
  function hidePop() { if (!map) return; map.pop.classList.add('hidden'); map.popFor = null; }
  ui.refreshMap = (opts = {}) => {
    const M = map; if (!M) return;
    const imgChanged = opts.image && opts.image !== M.opts.image;
    Object.assign(M.opts, opts);
    if (imgChanged) loadMapImage(M).then(() => { M.layout(); M.clampView(); M.apply(); });
    else if ('fog' in opts) drawFog(M);
    if ('markers' in opts || 'player' in opts) { renderMarkers(M); renderLegend(M); if (M.popFor) hidePop(); }
  };
  ui.closeMap = () => {
    const M = map; if (!M) return;
    play('map_close');
    window.removeEventListener('resize', M.onResize); cancelAnimationFrame(M.raf);
    M.el.remove(); map = null; ui.mapOpen = false;
    if (M.prevFocus && M.prevFocus.isConnected && M.prevFocus !== document.body) M.prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
  };

  // =====================================================================================
  // inventory
  // =====================================================================================
  let inv = null;
  ui.invOpen = false;
  const TABS = [
    { id: 'weapons', icon: 'sword', label: UI.tabWeapons },
    { id: 'gear', icon: 'helm', label: UI.tabGear },
    { id: 'items', icon: 'potion', label: UI.tabItems },
    { id: 'skills', icon: 'bolt', label: UI.tabSkills },
    { id: 'quests', icon: 'scroll', label: UI.tabQuests },
  ];
  const TAB_ALIAS = { equipment: 'weapons', weapon: 'weapons', item: 'items', skill: 'skills', quest: 'quests', armor: 'gear', head: 'gear', neck: 'gear', amulets: 'gear', helmets: 'gear', body: 'gear', feet: 'gear', boots: 'gear' };
  const copyData = (D = {}) => ({
    ...D,
    weapons: (D.weapons || []).map((w) => ({ ...w })),
    items: (D.items || []).map((w) => ({ ...w })),
    skills: (D.skills || []).map((w) => ({ ...w })),
    quests: (D.quests || []).map((w) => ({ ...w })),
    gear: (D.gear || []).map((w) => ({ ...w })),
    equippedGear: { ...(D.equippedGear || {}) },
    slots: D.slots ? [...D.slots] : null,
    keys: D.keys ? [...D.keys] : null, bindKeys: !!D.bindKeys,
  });
  ui.openInventory = (opts = {}) => {
    if (inv) { ui.refreshInventory(opts.data, opts.tab); Object.assign(inv.cb, pickCbs(opts)); return; }
    play('inv_open');
    const prevFocus = document.activeElement;
    const el = h(`<div id="inventory" class="overlay invov" role="dialog" aria-modal="true" aria-labelledby="invttl">
      <div class="invbook parch">
        <div class="invhead">
          <div class="who"></div>
          <h2 id="invttl" class="ribbon"><span>${tx(UI.inventory)}</span></h2>
          <button class="mt x" aria-label="${tx(UI.close)}" title="${tx(UI.close)}">${ico('close')}</button>
        </div>
        <div class="tabs" role="tablist" aria-label="${tx(UI.inventory)}">
          ${TABS.map((tb) => `<button role="tab" class="tab" id="tab-${tb.id}" data-tab="${tb.id}" aria-controls="invpane" aria-selected="false" tabindex="-1">${ico(tb.icon)}<span>${tx(tb.label)}</span></button>`).join('')}
        </div>
        <div class="invpane" id="invpane" role="tabpanel"></div>
      </div></div>`);
    root.appendChild(el);
    inv = { el, pane: $('.invpane', el), tab: TAB_ALIAS[opts.tab] || opts.tab || 'weapons', data: copyData(opts.data), cb: pickCbs(opts), sel: {}, prevFocus };
    if (!TABS.some((x) => x.id === inv.tab)) inv.tab = 'weapons';
    ui.invOpen = true;
    $('.x', el).onclick = () => ui.closeInventory();
    el.addEventListener('pointerdown', (e) => { if (e.target === el) ui.closeInventory(); });
    const tabs = $$('.tab', el);
    tabs.forEach((b) => b.addEventListener('click', () => { if (inv.tab !== b.dataset.tab) { inv.tab = b.dataset.tab; sfx('ui'); renderInv(); } }));
    $('.tabs', el).addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement); if (i < 0) return;
      const rtl = document.documentElement.dir === 'rtl';
      let n = null;
      if (e.key === 'ArrowRight') n = i + (rtl ? -1 : 1); else if (e.key === 'ArrowLeft') n = i + (rtl ? 1 : -1);
      else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = tabs.length - 1;
      if (n == null) return;
      e.preventDefault(); n = (n + tabs.length) % tabs.length; inv.tab = tabs[n].dataset.tab; renderInv(); tabs[n].focus();
    });
    renderInv();
    setTimeout(() => inv && $(`.tab[data-tab="${inv.tab}"]`, el)?.focus(), 30);
    ui.tip('satchel', UI.tips.satchel); ui.tip('tab_' + inv.tab, UI.tips['tab_' + inv.tab]);
  };
  const pickCbs = (o) => ({ onDiscard: o.onDiscard, onEquip: o.onEquip, onEquipGear: o.onEquipGear, onUse: o.onUse, onAssignSkill: o.onAssignSkill, onBindSkill: o.onBindSkill, onKeys: o.onKeys, onTrack: o.onTrack });
  ui.refreshInventory = (data, tab) => {
    if (!inv) return;
    if (data) inv.data = copyData(data);
    if (tab) inv.tab = TAB_ALIAS[tab] || tab;
    renderInv(true);
  };
  ui.closeInventory = () => {
    if (!inv) return;
    play('inv_close');
    const pf = inv.prevFocus;
    inv.el.remove(); inv = null; ui.invOpen = false;
    if (pf && pf.isConnected && pf !== document.body) pf.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
  };
  function renderWho() {
    const D = inv.data, S = { ...st, ...(D.stats || {}) };
    if (D.level != null) S.level = D.level;
    $('.who', inv.el).innerHTML = `<span class="medal"><b>${esc(S.level)}</b></span>
      <span class="wtxt"><b>${tx(D.name ?? 'V')}</b><small>${tx(UI.level)} ${esc(S.level)}</small>
      <span class="minibar xp"><i style="width:${(clamp(S.exp / (S.expNext || 1), 0, 1) * 100).toFixed(1)}%"></i></span>
      <small class="nums">HP ${Math.ceil(S.hp)}/${S.maxHp} · MP ${Math.floor(S.mp)}/${S.maxMp} · EXP ${Math.floor(S.exp)}/${S.expNext}</small></span>`;
  }
  function renderInv(keepScroll) {
    if (!inv) return;
    const scroll = keepScroll ? $$('.scrolly', inv.pane).map((e) => e.scrollTop) : [];
    $$('.tab', inv.el).forEach((b) => { const on = b.dataset.tab === inv.tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    inv.pane.setAttribute('aria-labelledby', 'tab-' + inv.tab);
    inv.el.dataset.tab = inv.tab;
    renderWho();
    ({ weapons: renderWeapons, gear: renderGear, items: renderItems, skills: renderSkills, quests: renderQuests })[inv.tab]();
    if (ui.tipSeen?.('satchel')) ui.tip('tab_' + inv.tab, UI.tips['tab_' + inv.tab]); // each tab explains itself once
    $$('.scrolly', inv.pane).forEach((e, i) => { if (scroll[i]) e.scrollTop = scroll[i]; });
  }
  const empty = () => `<div class="empty-note">${ico('emblem', 2)}<p>${tx(UI.nothing)}</p></div>`;
  // parchment section header between two meander bands (reference sheet)
  const sech = (label, tag = 'h4') => `<${tag} class="sech"><span>${tx(label)}</span></${tag}>`;
  // round 28 (Roy): every item shows its grade (Masterwork / Heroic, in the rarity's colour) and its minimum level (red above the hero's)
  const gradeTxt = (r) => { const G = GRADES[gradeIndex(r)]; return G.en ? { he: G.he, en: G.en } : UI.rarity.common; };
  const minLvTag = (n, lvl) => (n ? `<span class="minlv${lvl != null && n > lvl ? ' low' : ''}">${esc(fmt(t(UI.minLevel), { n }))}</span>` : '');
  ui.minLvTag = minLvTag; ui.gradeTxt = gradeTxt;
  function tileHtml(o, { eq, locked, sel, count, fallback }) {
    const r = rar(o.rarity);
    const ic = iconAttr(o.icon, o.id, fallback || fbIcon(o));
    return `<button class="tile r-${r}${eq ? ' eq' : ''}${locked ? ' locked' : ''}${sel ? ' sel' : ''}${count === 0 ? ' zero' : ''}" data-id="${esc(o.id)}" aria-pressed="${!!sel}">
      <span class="tic" ${ic}></span><span class="tnm">${tx(o.name)}</span>${o.isNew && !eq ? `<span class="badge new">${tx(UI.isNew)}</span>` : ''}
      ${eq ? `<span class="badge eqb">${ico('check', 1)}</span>` : ''}${locked ? `<span class="badge lk">${ico('lock', 1)}${esc(o.minLevel)}</span>` : ''}
      ${count != null && count !== 1 ? `<span class="badge cnt">${esc(count)}</span>` : ''}</button>`;
  }
  // a second click on the same tile within a moment = double-click (mouse or a double tap): round 22 (Roy), any weapon or
  // piece of gear is equipped by it, through the same button the detail pane shows (so locks and checks stay the same)
  let lastTap = { id: null, t: 0 };
  function bindTiles(kind, render) {
    $$('.tile', inv.pane).forEach((b) => b.addEventListener('click', () => {
      const now = performance.now(), dbl = lastTap.id === kind + ':' + b.dataset.id && now - lastTap.t < 500;
      lastTap = { id: dbl ? null : kind + ':' + b.dataset.id, t: now };
      inv.sel[kind] = b.dataset.id; if (!dbl) sfx('ui');
      $$('.tile', inv.pane).forEach((x) => { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', String(on)); });
      render();
      if (dbl && (kind === 'weapons' || kind === 'gear')) { const go = $('.detail .act .go', inv.pane); if (go && !go.disabled) go.click(); }
    }));
  }
  // ---- weapons ----
  function renderWeapons() {
    const D = inv.data, list = D.weapons;
    if (!list.length) { inv.pane.innerHTML = empty(); return; }
    const eqId = D.equipped ?? list.find((w) => w.equipped)?.id;
    const lvl = D.level ?? D.stats?.level ?? st.level;
    if (!list.some((w) => w.id === inv.sel.weapons)) inv.sel.weapons = eqId ?? list[0].id;
    const tiles = (L) => L.map((w) => tileHtml(w, { eq: w.id === eqId, locked: (w.minLevel || 0) > lvl, sel: w.id === inv.sel.weapons, count: w.copies > 1 ? w.copies : undefined })).join('');
    const STY = ['blade', 'spear', 'twohand', 'polearm', 'dual'];
    const body = list.some((w) => STY.includes(w.style))
      ? [...STY, null].map((g) => { const L = list.filter((w) => (STY.includes(w.style) ? w.style : null) === g); return L.length ? `${sech(g ? UI.styles[g] : UI.tabWeapons)}<div class="grid" aria-label="${tx(g ? UI.styles[g] : UI.tabWeapons)}">${tiles(L)}</div>` : ''; }).join('')
      : `<div class="grid" aria-label="${tx(UI.tabWeapons)}">${tiles(list)}</div>`;
    inv.pane.innerHTML = `<div class="split"><div class="gearcol scrolly">${body}</div><div class="detail scrolly"></div></div>`;
    const draw = () => {
      const w = list.find((x) => x.id === inv.sel.weapons), eqW = list.find((x) => x.id === eqId);
      const max = (k) => Math.max(...list.map((x) => +x[k] || 0), 0.0001);
      const row = (k, lab, v, ev, dec) => {
        if (v == null) return '';
        const pct = clamp((v / max(k)) * 100, 3, 100), d = ev != null && w.id !== eqW?.id ? v - ev : 0;
        const delta = Math.abs(d) > 1e-6 ? `<em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d).toFixed(dec)}</em>` : '';
        return `<div class="srow"><span class="sl">${tx(lab)}</span><span class="sbar"><i style="width:${pct.toFixed(1)}%"></i>${ev != null && w.id !== eqW?.id ? `<u style="left:${clamp((ev / max(k)) * 100, 0, 100).toFixed(1)}%"></u>` : ''}</span><span class="sv">${(+v).toFixed(dec)}${delta}</span></div>`;
      };
      const locked = (w.minLevel || 0) > lvl, isEq = w.id === eqId, r = rar(w.rarity);
      const crit = w.crit == null ? null : w.crit <= 1 ? Math.round(Math.max(CRIT_BASE, w.crit) * 100) : Math.round(Math.max(CRIT_BASE * 100, w.crit));
      const spec = w.specialText ?? (w.special && (w.special.he || w.special.en) ? w.special : null);
      $('.detail', inv.pane).innerHTML = `
        <div class="dhead"><span class="bigic r-${r}"><span class="tic" ${iconAttr(w.icon, w.id, fbIcon(w))}></span></span>
          <div><h3 class="nm r-${r}">${tx(w.name)}</h3>
          <div class="tags"><span class="rar r-${r}">${tx(gradeTxt(r))}</span>${w.style ? `<span>${tx(UI.styles[w.style] || w.style)}</span>` : ''}${minLvTag(w.ilvl || w.minLevel, lvl)}${w.copies > 1 ? `<span>×${esc(w.copies)}</span>` : ''}</div></div></div>
        <div class="stats">${row('dmg', UI.dmg, w.dmg, eqW?.dmg, 0)}${row('speed', UI.speed, w.speed, eqW?.speed, 2)}${row('reach', UI.reach, w.reach, eqW?.reach, 1)}
          ${crit != null ? `<div class="srow"><span class="sl">${tx(UI.crit)}</span><span class="sv wide">${crit}%</span></div>` : ''}</div>
        ${w.element ? `<div class="elem e-${esc(w.element)}">${ico(ELEM_ICON[w.element] || 'star', 2)}<span>${tx(UI.elements[w.element] || w.element)}</span></div>` : ''}
        ${w.desc ? `<p class="desc">${tx(w.desc)}</p>` : ''}
        ${spec ? `<p class="spec"><b>${tx(UI.special)}:</b> ${tx(spec)}</p>` : ''}
        <div class="act">${isEq ? `<button class="slab" disabled>${ico('check', 2)}<span>${tx(UI.equipped)}</span></button>`
          : locked ? `<button class="slab" disabled>${ico('lock', 2)}<span>${esc(fmt(t(UI.needLevel), { n: w.minLevel }))}</span></button>`
          : `<button class="slab go">${ico('sword', 2)}<span>${tx(UI.equip)}</span></button>`}
          ${w.forged && !isEq ? `<button class="slab drop">${ico('close', 2)}<span>${tx({ he: 'להשליך', en: 'Discard' })}</span></button>` : ''}</div>`;
      const drop = $('.act .drop', inv.pane);
      if (drop) drop.onclick = () => { if (inv.cb.onDiscard?.(w.id) === false || !inv) return; sfx('ui'); };
      const go = $('.act .go', inv.pane);
      if (go) go.onclick = async () => {
        const res = await inv.cb.onEquip?.(w.id, w);
        if (res === false || !inv) return;
        play('equip'); D.equipped = w.id; list.forEach((x) => { x.equipped = x.id === w.id; });
        renderInv(true); $('.act .slab', inv.pane)?.focus();
      };
    };
    bindTiles('weapons', draw); draw();
  }
  // ---- gear: head (helmets), neck (amulets), body (armour) and feet (footwear) ----
  const GEAR_SLOTS = [{ id: 'head', icon: 'helm', label: UI.head, group: UI.helmets }, { id: 'neck', icon: 'amulet', label: UI.neck, group: UI.amulets },
    { id: 'body', icon: 'armor', label: UI.body, group: UI.armors }, { id: 'feet', icon: 'boots', label: UI.feet, group: UI.boots },
    { id: 'shield', icon: 'shield', label: UI.shield || { he: 'מגן', en: 'Shield' }, group: UI.shields || { he: 'מגינים', en: 'Shields' } }, // round 23: shields are gear (weapons.js SHIELD_GEAR)
    { id: 'back', icon: 'chevrons', label: UI.back || { he: 'גב', en: 'Back' }, group: UI.wings || { he: 'כנפיים', en: 'Wings' } }, // round 22: the dragon wings
    { id: 'mount', icon: 'horse', label: { he: 'רכוב', en: 'Mount' }, group: { he: 'רכובים', en: 'Mounts' } }]; // round 30: mounts are items (vehicles.js, mounts.js)
  const BONUS_ORDER = ['power', 'guard', 'block', 'hp', 'mp', 'crit', 'lifesteal', 'hpRegen', 'mpRegen', 'exp', 'speed']; // block: round 23, a shield's
  const BONUS_PCT = new Set(['guard', 'power', 'crit', 'exp', 'lifesteal', 'speed', 'block']);
  const BONUS_ICON = { power: 'sword', guard: 'shield', hp: 'potion', mp: 'potion-mp', crit: 'target', lifesteal: 'drop', hpRegen: 'potion', mpRegen: 'drop', exp: 'star', speed: 'chevrons', ice: 'boots', block: 'shield' };
  // {power:.08, hp:20, mpRegen:.5} -> [{k, num:'+8%', html:'<b>+8%</b> power'}]; fractions under 1 on % stats read as percents
  function bonusLines(g) {
    if (g.bonusText) return (Array.isArray(g.bonusText) ? g.bonusText : [g.bonusText]).map((x) => ({ k: 'text', html: tx(x), up: true }));
    const b = g.bonus || {}, keys = [...BONUS_ORDER, ...Object.keys(b).filter((k) => !BONUS_ORDER.includes(k))];
    const out = [];
    for (const k of keys) {
      const v = +b[k]; if (!v || !Number.isFinite(v)) continue;
      const sign = v > 0 ? '+' : '−', a = Math.abs(v);
      const num = BONUS_PCT.has(k) ? `${sign}${+(a < 1 ? a * 100 : a).toFixed(1)}%` : /Regen$/.test(k) ? `${sign}${+a.toFixed(2)}/s` : `${sign}${Math.round(a)}`;
      const tpl = UI.bonus[k] ? t(UI.bonus[k]) : `{v} ${k}`;
      out.push({ k, up: v > 0, html: esc(tpl).replace('{v}', `<b class="bn" dir="ltr">${num}</b>`) });
    }
    return out;
  }
  const bonusList = (g, cls = '') => { const L = bonusLines(g); return L.length ? `<ul class="bonus ${cls}">${L.map((l) => `<li class="${l.up ? '' : 'neg'}">${ico(BONUS_ICON[l.k] || 'diamond', 1)}<span>${l.html}</span></li>`).join('')}</ul>` : ''; };
  function renderGear() {
    const D = inv.data, list = D.gear;
    if (!list.length) { inv.pane.innerHTML = empty(); return; }
    const lvl = D.level ?? D.stats?.level ?? st.level;
    const eqOf = (slot) => { const v = D.equippedGear?.[slot]; return (v && typeof v === 'object' ? v.id : v) ?? list.find((g) => g.slot === slot && g.equipped)?.id ?? null; };
    const isEq = (g) => eqOf(g.slot) === g.id;
    const isLocked = (g) => !!g.locked || (g.minLevel || 0) > lvl;
    if (!list.some((g) => g.id === inv.sel.gear)) inv.sel.gear = eqOf('head') ?? eqOf('neck') ?? eqOf('body') ?? eqOf('feet') ?? list[0].id;
    const fb = (g) => (GEAR_SLOTS.find((S) => S.id === g.slot) || GEAR_SLOTS[0]).icon;
    const slotCard = (S) => {
      const g = list.find((x) => x.id === eqOf(S.id)), r = rar(g?.rarity);
      const ic = g ? iconAttr(g.icon, g.id, fb(g)) : '';
      return `<button type="button" class="gslot${g ? ' filled r-' + r : ''}${g && g.id === inv.sel.gear ? ' sel' : ''}" data-slot="${S.id}" ${g ? `data-id="${esc(g.id)}"` : ''}>
        <span class="gsl">${tx(S.label)}</span>
        <span class="bigic"><span class="tic" ${ic}></span>${g ? '' : `<span class="ghost">${ico(S.icon, 4)}</span>`}</span>
        <span class="gnm">${g ? tx(g.name) : tx(UI.emptySlotGear)}</span>${g ? bonusList(g, 'mini') : ''}</button>`;
    };
    inv.pane.innerHTML = `<div class="split"><div class="gearcol scrolly">
      <div class="doll">${GEAR_SLOTS.map(slotCard).join('')}</div>
      ${GEAR_SLOTS.map((S) => { const L = list.filter((g) => (g.slot || 'head') === S.id); return L.length ? `${sech(S.group)}<div class="grid" aria-label="${tx(S.group)}">${L.map((g) => tileHtml(g, { eq: isEq(g), locked: isLocked(g), sel: g.id === inv.sel.gear, fallback: fb(g), count: g.copies > 1 ? g.copies : undefined })).join('')}</div>` : ''; }).join('')}
      </div><div class="detail scrolly"></div></div>`;
    const draw = () => {
      const g = list.find((x) => x.id === inv.sel.gear); if (!g) return;
      const r = rar(g.rarity), eq = isEq(g), locked = isLocked(g), S = GEAR_SLOTS.find((x) => x.id === g.slot) || GEAR_SLOTS[0];
      const ic = iconAttr(g.icon, g.id, fb(g));
      $$('.gslot', inv.pane).forEach((b) => b.classList.toggle('sel', b.dataset.id === g.id));
      $('.detail', inv.pane).innerHTML = `
        <div class="dhead"><span class="bigic r-${r}"><span class="tic" ${ic}></span></span>
          <div><h3 class="nm r-${r}">${tx(g.name)}</h3>
          <div class="tags"><span class="rar r-${r}">${tx(gradeTxt(r))}</span><span>${tx(S.label)}</span>${minLvTag(g.minLevel, lvl)}${g.copies > 1 ? `<span>×${esc(g.copies)}</span>` : ''}</div></div></div>
        ${sech(UI.bonuses, 'h5')}
        ${bonusList(g) || `<p class="desc dim">—</p>`}
        ${g.desc ? `<p class="desc">${tx(g.desc)}</p>` : ''}
        <div class="act">${eq ? `<button type="button" class="slab ghost off">${ico(S.icon, 2)}<span>${tx(UI.remove)}</span></button>`
          : locked ? `<button type="button" class="slab" disabled>${ico('lock', 2)}<span>${esc(g.minLevel ? fmt(t(UI.needLevel), { n: g.minLevel }) : t(UI.locked))}</span></button>`
          : `<button type="button" class="slab go">${ico(S.icon, 2)}<span>${tx(UI.equip)}</span></button>`}</div>`;
      const go = $('.act .go', inv.pane), off = $('.act .off', inv.pane);
      if (go) go.onclick = async () => {
        const res = await inv.cb.onEquipGear?.(g.id, g);
        if (res === false || !inv) return;
        play('equip'); D.equippedGear = { ...(D.equippedGear || {}), [g.slot]: g.id };
        list.forEach((x) => { if (x.slot === g.slot) x.equipped = x.id === g.id; }); g.isNew = false;
        renderInv(true); $('.act .slab', inv.pane)?.focus();
      };
      if (off) off.onclick = async () => {
        const res = await inv.cb.onEquipGear?.(null, g.slot, g);
        if (res === false || !inv) return;
        sfx('ui'); D.equippedGear = { ...(D.equippedGear || {}), [g.slot]: null };
        list.forEach((x) => { if (x.slot === g.slot) x.equipped = false; });
        renderInv(true); $('.act .slab', inv.pane)?.focus();
      };
    };
    $$('.gslot', inv.pane).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.id ?? list.find((g) => g.slot === b.dataset.slot)?.id; if (!id) return;
      inv.sel.gear = id; sfx('ui');
      $$('.tile', inv.pane).forEach((x) => { const on = x.dataset.id === id; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', String(on)); });
      draw();
    }));
    bindTiles('gear', draw); draw();
  }
  // ---- items ----
  function renderItems() {
    const D = inv.data, list = D.items;
    if (!list.length) { inv.pane.innerHTML = empty(); return; }
    if (!list.some((w) => w.id === inv.sel.items)) inv.sel.items = list[0].id;
    inv.pane.innerHTML = `<div class="split"><div class="grid scrolly" aria-label="${tx(UI.tabItems)}">${list.map((it) => tileHtml(it, { sel: it.id === inv.sel.items, count: it.count ?? 1 })).join('')}</div><div class="detail scrolly"></div></div>`;
    const draw = () => {
      const it = list.find((x) => x.id === inv.sel.items), r = rar(it.rarity), cnt = it.count ?? 1;
      const usable = (it.usable ?? it.kind === 'potion') && cnt > 0;
      $('.detail', inv.pane).innerHTML = `
        <div class="dhead"><span class="bigic r-${r}"><span class="tic" ${iconAttr(it.icon, it.id, fbIcon(it))}></span></span>
          <div><h3 class="nm r-${r}">${tx(it.name)}</h3><div class="tags">${it.kind ? `<span>${tx(UI.kinds[it.kind] || it.kind)}</span>` : ''}<span>×${esc(cnt)}</span></div></div></div>
        ${it.desc ? `<p class="desc">${tx(it.desc)}</p>` : ''}
        ${(it.usable ?? it.kind === 'potion') ? `<div class="act"><button class="slab go"${usable ? '' : ' disabled'}>${ico(it.kind === 'potion' ? 'potion' : 'star', 2)}<span>${tx(UI.use)}</span></button></div>` : ''}`;
      const go = $('.act .go', inv.pane);
      if (go && usable) go.onclick = async () => {
        const res = await inv.cb.onUse?.(it.id, it);
        if (res === false || !inv) return;
        it.count = typeof res === 'number' ? res : Math.max(0, cnt - 1);
        renderInv(true); $('.act .slab', inv.pane)?.focus();
      };
    };
    bindTiles('items', draw); draw();
  }
  // ---- skills ----
  function renderSkills() {
    const D = inv.data, list = D.skills;
    if (!list.length) { inv.pane.innerHTML = empty(); return; }
    const keys = D.keys || (input.touch ? ['I', 'II', 'III', 'IV'] : ['Q', 'E', 'R', 'F', 'X', 'Z']);
    const reg = input.touch ? [0, 1, 2] : [0, 1, 2, 4, 5], shown = D.bar && !input.touch ? D.bar : [...reg, 3]; // slot 3 is the ultimate (F); the touch arc has four buttons; round 30: the desktop shows every bound place (main.js barSlots)
    const bindMode = !!D.bindKeys && !input.touch; // round 23 (Roy): one BIND button opens the keyboard window (keyboard.js)
    if (!D.slots) {
      D.slots = [null, null, null, null, null, null];
      for (const s of list) { let i = s.slot; if (typeof i === 'string') i = keys.indexOf(i.toUpperCase()); if (i >= 0 && i < 6) D.slots[i] = s.id; }
    }
    const byId = (id) => list.find((s) => s.id === id);
    // the BIND column: the key the skill sits on now (or '—'), and the button
    const bindHtml = (s, locked) => {
      const i = D.slots.indexOf(s.id), k = i >= 0 ? keys[i] || '—' : '—';
      return `<div class="assign bindas">${s.ult ? `<span class="ulttag">ULTIMATE${s.rank ? ' ' + 'I'.repeat(s.rank) : ''}</span>` : ''}<span class="bindrow"><kbd class="bk${k === '—' ? ' none' : ''}" title="${tx(UI.boundTo)}">${esc(k)}</kbd>${locked ? '' : `<button type="button" class="bindb" data-skill="${esc(s.id)}" aria-label="${tx(UI.bindAria)}: ${tx(s.name)}" title="${tx(UI.bindAria)}">${tx(UI.bind)}</button>`}</span></div>`;
    };
    const wstyle = D.weaponStyle ?? ui.weaponStyle ?? D.weapons.find((w) => w.id === D.equipped || w.equipped)?.style ?? null;
    const needHtml = (s) => {
      if (!s.needs) return '';
      const n = Array.isArray(s.needs) ? s.needs[0] : s.needs, ok = needsOk(s.needs, wstyle);
      return `<span class="need${ok ? '' : ' bad'}">${ico(NEEDS_ICON[n] || 'sword', 1)}${esc(fmt(t(UI.needs), { x: t(UI.needsKind[n]) || n }))}</span>`;
    };
    inv.pane.innerHTML = `<div class="skillpane scrolly">
      <div class="loadout">${sech(UI.loadout)}${bindMode ? `<button type="button" class="allkeys" title="${tx(UI.allKeysTip)}">${ico('scroll', 1)}<span>${tx(UI.allKeys)}</span></button>` : ''}<div class="ls-row">${shown.map((i) => {
        const k = keys[i] || '—', s = byId(D.slots[i]), wrong = s && !needsOk(s.needs, wstyle);
        return `<div class="ls${s ? '' : ' empty'}${wrong ? ' wrong' : ''}" style="--sk:${esc(s?.color || '#d29a3a')}"${wrong ? ` title="${tx(UI.wrongWeapon)}"` : ''}><kbd${k === '—' ? ' class="none"' : ''}>${esc(k)}</kbd><span class="tic" ${s ? iconAttr(s.icon, s.id, 'bolt') : ''}></span><span class="nm">${s ? tx(s.name) : '—'}</span></div>`;
      }).join('')}</div></div>
      ${sech(UI.tabSkills)}
      <ul class="sklist">${list.map((s) => {
        const locked = s.unlocked === false, wrong = !locked && !needsOk(s.needs, wstyle);
        return `<li class="sk${locked ? ' locked' : ''}${wrong ? ' wrong' : ''}" style="--sk:${esc(s.color || '#d29a3a')}">
          <span class="bigic"><span class="tic" ${iconAttr(s.icon, s.id, 'bolt')}></span>${locked ? `<span class="lk">${ico('lock', 2)}</span>` : ''}</span>
          <div class="info"><b>${tx(s.name)}</b>${s.desc ? `<p>${tx(s.desc)}</p>` : ''}
            <span class="meta">${s.mana != null ? `<span class="mana">${ico('drop', 1)}${esc(s.mana)} ${tx(UI.mana)}</span>` : ''}${s.cd != null ? `<span>${tx(UI.cooldown)} ${esc(s.cd)}${tx(UI.sec)}</span>` : ''}${s.grade && !s.ult ? `<span class="tierp">${tx({ he: 'דרגה', en: 'Grade' })} ${['I', 'II', 'III', 'IV', 'V'][s.grade - 1]}</span>` : ''}${s.power && !s.ult ? `<span class="tierp">${tx({ he: 'עוצמה', en: 'Power' })} ×${esc(s.power.toFixed(1))}</span>` : ''}${needHtml(s)}</span>
            ${s.note || locked ? `<span class="note">${tx(s.note || UI.locked)}</span>` : ''}</div>
          ${bindMode ? bindHtml(s, locked) : s.ult ? `<div class="assign ultas"><span class="ulttag">ULTIMATE${s.rank ? ' ' + 'I'.repeat(s.rank) : ''}</span>${locked ? '' : `<button class="key${D.slots[3] === s.id ? ' on' : ''}" data-skill="${esc(s.id)}" data-slot="3" aria-pressed="${D.slots[3] === s.id}" aria-label="${tx(UI.assign)} ${esc(keys[3])}">${esc(keys[3])}</button>`}</div>` : `<div class="assign" role="group" aria-label="${tx(UI.assign)}">${reg.map((i) => [keys[i], i]).map(([k, i]) => `<button class="key${D.slots[i] === s.id ? ' on' : ''}" data-skill="${esc(s.id)}" data-slot="${i}" aria-pressed="${D.slots[i] === s.id}" aria-label="${tx(UI.assign)} ${esc(k)}"${locked ? ' disabled' : ''}>${esc(k)}</button>`).join('')}</div>`}
        </li>`;
      }).join('')}</ul></div>`;
    // BIND: the keyboard window, holding this skill (main.js openKeys -> keyboard.js); the scroll button: every key
    $$('.bindb', inv.pane).forEach((b) => b.addEventListener('click', () => { inv.cb.onBindSkill?.(b.dataset.skill); }));
    const ak = $('.allkeys', inv.pane); if (ak) ak.onclick = () => inv.cb.onKeys?.();
    // double-click a learned skill: onto the first free key (the ultimate onto F); with every key taken, onto the first
    $$('.sklist .sk', inv.pane).forEach((li, k) => li.addEventListener('dblclick', (e) => {
      const s = list[k]; if (!s || s.unlocked === false || e.target.closest('.assign')) return;
      if (bindMode) { inv.cb.onBindSkill?.(s.id); return; }
      const i = s.ult ? 3 : reg.find((j) => !D.slots[j]) ?? reg[0];
      if (D.slots[i] === s.id || (!s.ult && D.slots.includes(s.id))) return;
      $(`.assign .key[data-skill="${CSS.escape(s.id)}"][data-slot="${i}"]`, li)?.click();
    }));
    $$('.assign .key', inv.pane).forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.skill, i = +b.dataset.slot;
      if (D.slots[i] === id) return;
      const next = [...D.slots]; const j = next.indexOf(id);
      if (j >= 0) next[j] = next[i];
      next[i] = id;
      const res = await inv.cb.onAssignSkill?.(id, i, keys[i], next);
      if (res === false || !inv) return;
      D.slots = next; play('equip');
      renderInv(true);
      $(`.assign .key[data-skill="${CSS.escape(id)}"][data-slot="${i}"]`, inv.pane)?.focus();
    }));
  }
  // ---- quests ----
  function renderQuests() {
    const D = inv.data, list = D.quests;
    if (!list.length) { inv.pane.innerHTML = empty(); return; }
    if (!list.some((q) => q.id === inv.sel.quests)) inv.sel.quests = (list.find((q) => q.tracked) || list.find((q) => !q.done) || list[0]).id;
    const act = list.filter((q) => !q.done).sort((a, b) => (b.tracked ? 2 : 0) + (b.main ? 1 : 0) - (a.tracked ? 2 : 0) - (a.main ? 1 : 0));
    const fin = list.filter((q) => q.done);
    const qbtn = (q) => `<button class="tile qrow${q.done ? ' done' : ''}${q.main ? ' main' : ''}${q.tracked ? ' trk' : ''}${q.id === inv.sel.quests ? ' sel' : ''}" data-id="${esc(q.id)}" aria-pressed="${q.id === inv.sel.quests}">
      ${ico(q.done ? 'check' : q.main ? 'star' : 'quest', 1)}<span class="tnm">${tx(q.title)}</span>${q.tracked ? `<span class="badge trkb">${tx(UI.tracked)}</span>` : q.progress != null ? `<em>${esc(q.progress)}</em>` : ''}</button>`;
    inv.pane.innerHTML = `<div class="split q"><div class="qlist scrolly">
      ${act.length ? `${sech(UI.active)}${act.map(qbtn).join('')}` : ''}
      ${fin.length ? `${sech(UI.completed)}${fin.map(qbtn).join('')}` : ''}</div><div class="detail qd scrolly"></div></div>`;
    const draw = () => {
      const q = list.find((x) => x.id === inv.sel.quests);
      const giver = q.giver ? (NAMES[q.giver] ? NAMES[q.giver] : { n: q.giver, c: '#d29a3a' }) : null;
      $('.detail', inv.pane).innerHTML = `
        <h3 class="qt">${q.main ? ico('star', 2) : ''}${tx(q.title)}</h3>
        ${giver ? `<div class="giver"><span>${tx(UI.from)}</span><span class="name${lum(giver.c) < 0.5 ? ' dark' : ''}" style="--spk:${esc(giver.c)}"><span class="rb">${tx(giver.n)}</span></span></div>` : ''}
        <div class="mzr" aria-hidden="true"></div>
        ${q.text ? `<p class="desc">${tx(q.text)}</p>` : ''}
        ${q.steps?.length ? `<ul class="steps">${q.steps.map((s) => `<li class="${s.done ? 'ok' : ''}">${ico(s.done ? 'check' : 'diamond', 1)}<span>${tx(s.text ?? s)}</span></li>`).join('')}</ul>` : ''}
        ${q.progress != null ? `<p class="prog">${esc(q.progress)}</p>` : ''}
        ${q.reward ? `<div class="reward"><b>${tx(UI.reward)}</b>${rewardHtml(q.reward)}</div>` : ''}
        ${!q.done && inv.cb.onTrack ? `<div class="act"><button class="slab go"${q.tracked ? ' disabled' : ''}>${ico('target', 2)}<span>${tx(q.tracked ? UI.tracked : UI.track)}</span></button></div>` : ''}`;
      const go = $('.act .go', inv.pane);
      if (go && !q.tracked) go.onclick = async () => {
        const res = await inv.cb.onTrack?.(q.id, q);
        if (res === false || !inv) return;
        list.forEach((x) => { x.tracked = x.id === q.id; }); sfx('ui');
        renderInv(true);
      };
    };
    bindTiles('quests', draw); draw();
  }
  function rewardHtml(rw) {
    if (rw == null) return '';
    if (Array.isArray(rw)) return rw.map(rewardHtml).join('');
    if (typeof rw === 'string' || rw.he || rw.en) return `<span class="chip">${tx(rw)}</span>`;
    let s = '';
    if (rw.exp) s += `<span class="chip xp">+${esc(rw.exp)} EXP</span>`;
    if (rw.gold) s += `<span class="chip gold">${esc(rw.gold)} ${tx(UI.gold)}</span>`;
    for (const it of rw.items || (rw.item ? [rw.item] : [])) s += `<span class="chip r-${rar(it.rarity)}"><span class="tic" ${iconAttr(it.icon, it.id)}></span>${tx(it.name)}${it.count > 1 ? ' ×' + esc(it.count) : ''}</span>`;
    if (rw.text) s += `<span class="chip">${tx(rw.text)}</span>`;
    return s;
  }

  // =====================================================================================
  // quest offer (accept / decline)
  // =====================================================================================
  ui.questOpen = false;
  // need: the quest's level (round 22, Roy): "recommended level N" on the scroll; with level below it Accept is locked
  // ("come back at level N") and the scroll resolves false
  ui.questOffer = ({ giver, title, text, reward, need, level } = {}) => new Promise((resolve) => {
    ui.closeQuestOffer?.();
    sfx('ui');
    const locked = need != null && level != null && level < need;
    const info = typeof giver === 'string' && NAMES[giver] ? NAMES[giver] : null;
    const gname = info ? t(info.n) : giver ? t(giver) : '';
    const gcol = info?.c || '#d29a3a';
    const el = h(`<div id="questoffer" class="overlay qov" role="dialog" aria-modal="true" aria-labelledby="qottl">
      <div class="qscroll"><div class="rod" aria-hidden="true"></div>
        <div class="sheet scrolly">
          <div class="kicker">${ico(locked ? 'qmark-dim' : 'qmark', 2)}<span>${tx(UI.newQuest)}</span>${ico(locked ? 'qmark-dim' : 'qmark', 2)}</div>
          ${gname ? `<div class="giver"><span class="name${lum(gcol) < 0.5 ? ' dark' : ''}" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
          <h2 id="qottl">${tx(title)}</h2>
          <div class="mzr" aria-hidden="true"></div>
          ${text ? `<p class="qtext">${tx(text)}</p>` : ''}
          ${reward ? `<div class="reward"><b>${tx(UI.reward)}</b>${rewardHtml(reward)}</div>` : ''}
          ${need != null ? `<p class="reclv${locked ? ' low' : ''}">${ico(locked ? 'lock' : 'star', 2)}<span>${esc(fmt(t(UI.recLevel), { n: need }))}</span></p>` : ''}
          ${locked ? `<p class="qlocked">${esc(fmt(t(UI.questLocked), { n: need }))}</p>` : ''}
          <div class="qbtns">${locked ? `<button class="slab accept" disabled>${ico('lock', 2)}<span>${esc(fmt(t(UI.comeBack), { n: need }))}</span></button><button class="slab ghost decline">${tx(UI.ok)}</button>`
            : `<button class="slab accept">${ico('check', 2)}<span>${tx(UI.accept)}</span></button><button class="slab ghost decline">${tx(UI.decline)}</button>`}</div>
        </div>
        <div class="rod" aria-hidden="true"></div><div class="seal" aria-hidden="true"></div></div></div>`);
    root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    const prevFocus = document.activeElement;
    const done = (v) => {
      if (!el.isConnected) return;
      el.remove(); ui.questOpen = false; ui.closeQuestOffer = null;
      if (v) play('quest_accept'); else sfx('ui');
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      resolve(v);
    };
    ui.closeQuestOffer = () => done(false);
    $('.accept', el).onclick = (e) => { e.stopPropagation(); if (!locked) done(true); };
    $('.decline', el).onclick = (e) => { e.stopPropagation(); done(false); };
    ui.tip('questOffer', UI.tips.questOffer);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(false); }
      e.stopPropagation(); // keep Space/T from also advancing dialogue or swinging
    });
    setTimeout(() => $(locked ? '.decline' : '.accept', el)?.focus(), 30);
  });

  // ---- town shops: the priest (skills), the weaponsmith (weapons), the armourer (gear) and the trader (anything, for relics).
  // o = { who: speaker key, title, intro, wallet: [{ id, name, icon, n }], offers: [{ key, id, name, desc, icon, rarity, kind,
  //   price: [{ id, n, name, icon }], can, owned, note }], sell: { text, n } | null }. onBuy(key) / onSell() do the trade and
  // return the shop's new state (or false); the scroll redraws from it. Resolves when it closes.
  ui.openShop = (o, { onBuy, onSell } = {}) => new Promise((resolve) => {
    ui.closeShop?.();
    sfx('ui');
    let S = o;
    const info = NAMES[S.who], gname = info ? t(info.n) : '', gcol = info?.c || '#d29a3a';
    const el = h(`<div id="shop" class="overlay qov shopov" role="dialog" aria-modal="true" aria-labelledby="shopttl">
      <div class="qscroll"><div class="rod" aria-hidden="true"></div><div class="sheet scrolly"></div><div class="rod" aria-hidden="true"></div></div></div>`);
    root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    const sheet = $('.sheet', el), prevFocus = document.activeElement;
    const price = (p) => p.map((c) => `<span class="coin"><i class="tic" ${iconAttr(c.icon, c.id, 'diamond')}></i><b>${esc(c.n)}</b><span class="sr">${tx(c.name)}</span></span>`).join('');
    const shopTags = (f) => {
      const d = f.kind === 'weapon' || f.kind === 'gear' ? itemOf(f.id) : null, mn = f.min || (d ? itemLevel(d) : 0), r = rar(f.rarity);
      if (!d && !f.min) return '';
      return `<span class="tags shoptags">${d ? `<span class="rar r-${r}">${tx(gradeTxt(r))}</span>` : ''}${minLvTag(mn, S.level)}</span>`;
    };
    const draw = (focusKey) => {
      sheet.innerHTML = `
        <div class="kicker">${ico('bag', 2)}<span>${tx(S.title)}</span>${ico('bag', 2)}</div>
        ${gname ? `<div class="giver"><span class="name${lum(gcol) < 0.5 ? ' dark' : ''}" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
        ${S.intro ? `<p class="qtext">${tx(S.intro)}</p>` : ''}
        <div class="wallet">${S.wallet.map((w) => `<span class="coin"><i class="tic" ${iconAttr(w.icon, w.id, 'diamond')}></i><b>${esc(w.n)}</b><span>${tx(w.name)}</span></span>`).join('')}</div>
        <div class="mzr" aria-hidden="true"></div>
        <ul class="offers">${S.offers.length ? S.offers.map((f) => `<li class="offer r-${rar(f.rarity)}${f.owned ? ' owned' : ''}">
          <span class="bigic r-${rar(f.rarity)}"><span class="tic" ${iconAttr(f.icon, f.id, fbIcon(f))}></span></span>
          <span class="otx"><b class="nm r-${rar(f.rarity)}">${tx(f.name)}</b>${shopTags(f)}${f.desc ? `<small>${tx(f.desc)}</small>` : ''}${f.note ? `<small class="note">${tx(f.note)}</small>` : ''}</span>
          <span class="obuy"><span class="price">${price(f.price)}</span>
            <button type="button" class="slab buy" data-k="${esc(f.key)}" ${f.can ? '' : 'disabled'}>${f.owned ? (f.can ? tx({ he: 'לקנות עוד', en: 'Buy another' }) : tx({ he: 'כבר שלך', en: 'Owned' })) : tx({ he: 'לקנות', en: 'Buy' })}</button></span></li>`).join('')
          : `<li class="empty-note"><p>${tx({ he: 'אין כרגע מה להציע לך.', en: 'Nothing to offer you right now.' })}</p></li>`}</ul>
        <div class="qbtns">${S.sell ? `<button type="button" class="slab sell" ${S.sell.n ? '' : 'disabled'}>${ico('star', 2)}<span>${tx(S.sell.text)}</span></button>` : ''}
          <button type="button" class="slab ghost close">${tx({ he: 'להתראות', en: 'Goodbye' })}</button></div>`;
      $$('.buy', sheet).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const r = onBuy?.(b.dataset.k); if (r) { S = r; play('equip'); draw(b.dataset.k); } else sfx('ui'); }; });
      const sl = $('.sell', sheet); if (sl) sl.onclick = (e) => { e.stopPropagation(); const r = onSell?.(); if (r) { S = r; play('equip'); draw(); } };
      $('.close', sheet).onclick = (e) => { e.stopPropagation(); done(); };
      setTimeout(() => ($(`.buy[data-k="${focusKey}"]`, sheet) || $('.close', sheet))?.focus({ preventScroll: true }), 20);
    };
    const done = () => {
      if (!el.isConnected) return;
      el.remove(); ui.questOpen = false; ui.closeShop = null; sfx('ui'); window.removeEventListener('keydown', keyClose, true);
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      resolve();
    };
    ui.closeShop = done;
    // (round 30, Roy: no tip note at the foot of the screen with a shop)
    // X or Escape closes any shop, wherever the focus is (caught before the game's own keys)
    const keyClose = (e) => { if (e.code === 'KeyX' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    window.addEventListener('keydown', keyClose, true);
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } e.stopPropagation(); });
    draw();
  });

  ui.relabel();
  Object.defineProperty(ui, 'modal', { get: () => ui.mapOpen || ui.invOpen || ui.questOpen });
  return ui;
}
