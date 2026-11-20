// dmgfont (Roy 19.11: "this will be the DMG font"; his sheet refs/dmgfont_ref2.png, built into js/dmgfont_data.js by
// tools/dmgfont_extract.py, colours 15% softer by his word the same day): the floating combat numbers drawn with bitmap glyphs.
//   o orange: her normal hit on a monster (and the MISS word)       r red: her critical hit
//   p purple: her hit at the top of its roll (rpg.js swingDamage top; a crit at the top too: purple wins)
//   b blue: a monster's hit on her ('hurt', 'hurt crit')            g green: a heal ('+' and the digits)
// The words DODGE / MISS / FAIL are in the atlas in every colour; only the orange MISS is shown (a blow of hers that misses a
// monster far above her, entities.js levelGate); DODGE and FAIL wait for later (glyphWord is ready for them).
// Cheap by design (ui.js floatText already makes one element a number): one <span> a number, one <i> a glyph, each <i> a CSS
// sprite (classes made once, here, on first use: background-position / size in em, so the number follows the float's own
// font-size: the --ftk factor and the dmg / crit / hurt sizes of style.css, and its animations). No canvas, no WebGL.
// Size (Roy: "the same size as now, it can be 5% smaller"): a digit's glyph box is DIGIT_EM of the float's font-size, so its
// painted height (white outline included; the box has 2.5 atlas px of clear margin a side) is ~3% under the old Silkscreen
// digits' painted height with their outline (35 px against 36 px on a 50 px dmg float, 46 against 46 on a crit); a word's box
// is WORD_EM of the MISS float's font-size: painted ~24 px against the old MISS's 25.
// expfont (Roy 19.11: "the EXP font like the other DMG fonts, but noticeably smaller and in a soft white"): the atlas's last row
// 'w' (the orange glyphs recoloured soft white by the tool, plus a '+' and the word EXP drawn in the sheet's style) draws an EXP
// gain "+123 EXP" (glyphExp); its digits are EXP_DIGIT_EM of the float's font-size (the .ft.exp size of style.css, two thirds of
// a dmg float's), so they paint ~0.55 of a dmg number's height; EXP is EXP_WORD_EM / WH a px, its capitals ~3/4 of the digits.
// pq1melody (Roy 19.11, a wrong song at the grove's flute stones: "NOPE in our font, in red"): the atlas's row 'n' holds the word
// NOPE drawn by the tool in the words' style and recoloured to the damage-taken red; ui.js floatText shows it for kind 'miss' with
// o.word 'NOPE' and o.c 'n' (pq.js event), sized as MISS.
import { W, H, DH, WH, R, URL } from './dmgfont_data.js';

export const DIGIT_EM = .75;
export const WORD_EM = .8;
export const OVERLAP_PX = 7;   // atlas px each glyph tucks under the one before (the sheet's glyphs sit outline to outline)
export const COLOURS = ['o', 'r', 'p', 'b', 'g'];
export const WORDS = ['DODGE', 'MISS', 'FAIL'];
export const EXP_DIGIT_EM = .434;  // Roy 19.11 (2nd look): 30% smaller again (was .62)
export const EXP_WORD_EM = .385;   //   (was .55)
export const EXP_OPACITY = .7;     // Roy 19.11: the EXP float at 70% opacity
const EXP_GAP_EM = .1;

let ready = false;
const f = (v) => +v.toFixed(4);
function ensure() {
  if (ready || typeof document === 'undefined') return; ready = true;
  const rules = [`.gf{display:inline-flex;align-items:flex-end;text-shadow:none;color:transparent}`,
    `.gf>i{display:block;flex:none;background:url(${URL}) no-repeat}`, `.gf>i+i{margin-left:${f(-OVERLAP_PX * DIGIT_EM / DH)}em}`];
  for (const [n, [x, y, w, h]] of Object.entries(R)) {
    const word = n.length > 2, k = n[0] === 'w' ? (word ? EXP_WORD_EM / WH : EXP_DIGIT_EM / DH) : (word ? WORD_EM / WH : DIGIT_EM / DH);
    rules.push(`.gf>i.${cls(n)}{width:${f(w * k)}em;height:${f(h * k)}em;background-position:${f(-x * k)}em ${f(-y * k)}em;background-size:${f(W * k)}em ${f(H * k)}em}`);
  }
  rules.push(`.gf>i.${cls('wEXP')}{margin-left:${f(EXP_GAP_EM)}em}`);
  rules.push(`.ft.gf.gwd{font-size:calc(16px * var(--ftk, 1))}`);   // behindfont: a word on a crit float at the MISS word's size (style.css .ft.miss)   // (a small space between the number and EXP)
  rules.push(`.gf.gx>i{opacity:${EXP_OPACITY}}`);   // (on the glyphs, so the float's own fade animation still multiplies with it)
  const st = document.createElement('style'); st.id = 'dmgfont'; st.textContent = rules.join('\n'); document.head.appendChild(st);
}
// the class of glyph n ('o3', 'g+', 'oMISS'): ASCII, CSS-safe
const cls = (n) => 'q' + n.replace('+', 'P');
// pre-made class names: no string building per glyph per hit
const CLS = {}; for (const c of COLOURS) { for (let d = 0; d < 10; d++) CLS[c + d] = cls(c + d); CLS[c + '+'] = cls(c + '+'); for (const w of WORDS) CLS[c + w] = cls(c + w); }
for (let d = 0; d < 10; d++) CLS['w' + d] = cls('w' + d); CLS['w+'] = cls('w+'); CLS.wEXP = cls('wEXP');   // expfont
CLS.yBEHIND = cls('yBEHIND');   // behindfont
CLS.nNOPE = cls('nNOPE');   // pq1melody: the red NOPE (glyphWord(el, 'NOPE', 'n'))

// can s be drawn in glyphs of colour c? digits (and a leading '+' on green) only; "312k" and the like stay text
export const fits = (s, c) => (c === 'g' ? /^\+?\d{1,7}$/ : /^\d{1,7}$/).test(s);
// fill el (an empty .ft span) with the glyphs of s in colour c; el keeps its classes (its size and motion)
export function glyphNumber(el, s, c = 'o') {
  ensure();
  el.classList.add('gf'); el.setAttribute('aria-label', s);
  for (let i = 0; i < s.length; i++) {
    const n = CLS[c + s[i]]; if (!n) continue;
    const g = document.createElement('i'); g.className = n; el.appendChild(g);
  }
  return el;
}
// a word of the sheet: 'MISS' (shown), 'DODGE' / 'FAIL' (ready, not shown anywhere yet)
export function glyphWord(el, word, c = 'o') {
  ensure();
  const n = CLS[c + word]; if (!n) return null;
  el.classList.add('gf'); el.setAttribute('aria-label', word);
  const g = document.createElement('i'); g.className = n; el.appendChild(g);
  return el;
}
// expfont: an EXP gain "+123 EXP" (ui.js floatText, kind 'exp') in the soft white row; anything else ("+312k EXP", skill
// labels on the exp float) is not a match and stays text
const EXP_RE = /^\+(\d{1,7}) EXP$/;
export const fitsExp = (s) => typeof s === 'string' && EXP_RE.test(s);
export function glyphExp(el, s) {
  const m = EXP_RE.exec(s); if (!m) return null;
  glyphNumber(el, '+' + m[1], 'w');
  const g = document.createElement('i'); g.className = CLS.wEXP; el.appendChild(g);
  el.classList.add('gx'); el.setAttribute('aria-label', s);
  return el;
}
// behindfont (Roy 19.11: "the BEHIND text in our font too, in yellow"): the yellow BEHIND word of the atlas's last row (drawn by
// the tool in the style of the sheet's words), on the crit float a blow from behind shows (o.word 'BEHIND'), at the MISS word's
// size; every language shows the word, as with MISS
export function glyphBehind(el) {
  if (!glyphWord(el, 'BEHIND', 'y')) return null;
  el.classList.add('gwd');
  return el;
}
