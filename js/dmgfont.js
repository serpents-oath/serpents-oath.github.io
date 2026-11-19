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
// Option B (Roy 19.11: "a little less drawn: 20% toward the previous font", then "make it 50%"): ?dmgfont=b swaps in
// js/dmgfont_data_b.js (the same tool, --old 0.5 --suffix _b: flatter gloss, more upright, thinner white outline, crisper edge,
// same sizes). Dev pages
// only: the import path is joined at run time, so the release bundle neither carries nor needs it; no flag = the font as shipped.
import * as D0 from './dmgfont_data.js';
let D = D0;
const VARIANT = (() => { try { const v = new URLSearchParams(location.search).get('dmgfont'); return /^[a-z]$/.test(v || '') ? v : null; } catch { return null; } })();
if (VARIANT) import(['.', `dmgfont_data_${VARIANT}.js`].join('/')) // (a joined path: esbuild leaves it out of the bundle)
  .then((m) => { D = m; if (ready) build(); }).catch((e) => console.warn('[dmgfont]', e));

export const DIGIT_EM = .75;
export const WORD_EM = .8;
export const OVERLAP_PX = 7;   // atlas px each glyph tucks under the one before (the sheet's glyphs sit outline to outline)
export const COLOURS = ['o', 'r', 'p', 'b', 'g'];
export const WORDS = ['DODGE', 'MISS', 'FAIL'];

let ready = false;
const f = (v) => +v.toFixed(4);
function ensure() {
  if (ready || typeof document === 'undefined') return; ready = true;
  build();
}
function build() {
  const { W, H, DH, WH, R, URL } = D;
  const rules = [`.gf{display:inline-flex;align-items:flex-end;text-shadow:none;color:transparent}`,
    `.gf>i{display:block;flex:none;background:url(${URL}) no-repeat}`, `.gf>i+i{margin-left:${f(-OVERLAP_PX * DIGIT_EM / DH)}em}`];
  for (const [n, [x, y, w, h]] of Object.entries(R)) {
    const word = n.length > 2, k = (word ? WORD_EM / WH : DIGIT_EM / DH);
    rules.push(`.gf>i.${cls(n)}{width:${f(w * k)}em;height:${f(h * k)}em;background-position:${f(-x * k)}em ${f(-y * k)}em;background-size:${f(W * k)}em ${f(H * k)}em}`);
  }
  let st = document.getElementById('dmgfont');
  if (!st) { st = document.createElement('style'); st.id = 'dmgfont'; document.head.appendChild(st); }
  st.textContent = rules.join('\n');
}
// the class of glyph n ('o3', 'g+', 'oMISS'): ASCII, CSS-safe
const cls = (n) => 'q' + n.replace('+', 'P');
// pre-made class names: no string building per glyph per hit
const CLS = {}; for (const c of COLOURS) { for (let d = 0; d < 10; d++) CLS[c + d] = cls(c + d); CLS[c + '+'] = cls(c + '+'); for (const w of WORDS) CLS[c + w] = cls(c + w); }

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
