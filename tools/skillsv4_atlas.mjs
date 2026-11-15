// SKILLS V4 (Roy 15.11): build the ONE icon sheet every skill icon is drawn from (HUD bar, skill window, shops, tooltips):
//   node tools/skillsv4_atlas.mjs [--icons DIR] [--ref atlas.png]
// writes js/skillsv4/sheet.js (the sheet as ONE WebP data URL: the launcher's game is one bundle, game.js, and ships no loose image
// files, so the sheet travels inside the code; CELL px cells, COLS a row, cell n = skill number n: SKL-007 -> cell 7) and js/skillsv4/atlasmeta.js.
// Per skill, in this order:
//   1. Roy's production icon DIR/ICO-xxx_*.png (the manifest's icon_file; 128x128), scaled to the cell;
//   2. while those files are missing: a PLACEHOLDER cut from his style board atlas.png (CROP below: the board's cell of that skill,
//      4 px inside its baked gold frame so the frame does not come along). Flagged src 'board' in atlasmeta.js.
// Rules applied while drawing (the manifest's latest_visual_rules): no frame in the icon (the UI draws the slot); a BUFF icon carries a
// small green "+" top-right: when the art has none (no bright-green "+" found in its top-right corner) it is drawn here, in the game's
// own badge style (weapons.js buffBadge, scaled to the cell). A non-BUFF icon whose art shows a "+" is listed (plusWrong) for Roy.
// Runs in headless Chromium (the repo's toolchain: no image library in node). Build time only; the game just loads the sheet.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { SKILLS_V4 as DATA, BY_ID } from '../js/skillsv4/index.js'; // (batch 0: the effective records: the BUFF "+" follows the effective category)
import { ICON_SWAP } from '../js/skillsv4/decisions.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SPEC = '/mnt/project-files/serpents-oath/specs/skills-v4';
const ICONS = arg('--icons', join(SPEC, 'icons')), REF = arg('--ref', join(SPEC, 'atlas.png'));
export const CELL = 64, COLS = 14;

// ---- the style board's grid (atlas.png 1672x941, measured: the dark gaps between its cells): per class row, per tier panel, 8 cells
// in the board's reading order (4 a row, 2 rows) = the manifest's display_index_in_job (checked by eye for all 193; exceptions below)
const PANEL_X = [[282, 341, 400, 458], [546, 606, 664, 722], [808, 867, 924, 982], [1068, 1127, 1188, 1244], [1332, 1390, 1449, 1507]];
const CELL_W = 56;
const ROW_Y = { warrior: [[176, 231], [238, 292]], archer: [[350, 399], [403, 452]], rogue: [[510, 554], [558, 603]], damage: [[657, 703], [708, 755]], support: [[804, 850], [855, 902]] };
const OVERRIDE = { // skill -> [row, panel 0-4, cell 0-7] where the board differs from the reading order
  'SKL-192': ['warrior', 3, 6], 'SKL-031': ['warrior', 3, 7], // (the crocodile sits 7th in warrior job 4, March of the Hundred 8th)
  'SKL-191': ['support', 4, 6], // (the chalice: the board's 5th support column, the manifest's reference render of Ambrosia Ascendant)
};
const SALMON = [283, 34, 362, 108]; // the STARTER box
// batch 0 (review 6, "swapped on the board"): the right picture of each pair sits on its neighbour's cell; each takes the other's
const SWAP = Object.fromEntries(ICON_SWAP.flatMap(([a, b]) => [[a, b], [b, a]]));
export function cropOf(s0) {
  const s = SWAP[s0.id] ? BY_ID.get(SWAP[s0.id]) : s0;
  if (s.id === 'SKL-000') return SALMON;
  let row, panel, pos;
  if (OVERRIDE[s.id]) [row, panel, pos] = OVERRIDE[s.id];
  else {
    row = s.job === 'mage' ? (s.path === 'support' ? 'support' : 'damage') : s.job;
    panel = s.path === 'support' ? s.tier - 2 : s.tier - 1; // (the board draws the support path's jobs 2-5 in its columns 1-4)
    pos = s.order - 1;
  }
  const x = PANEL_X[panel][pos % 4], [y0, y1] = ROW_Y[row][pos >> 2], I = 4;
  return [x + I, y0 + I, x + CELL_W - I, y1 - I];
}

async function main() {
  const files = existsSync(ICONS) ? readdirSync(ICONS) : [];
  const jobs = DATA.map((s) => {
    const base = s.file.split('/').pop(), own = files.includes(base) ? base : files.find((f) => f.startsWith(s.ico + '_') && f.endsWith('.png'));
    return { id: s.id, n: +s.id.slice(4), buff: s.buff, src: own ? 'png' : 'board', url: own ? 'data:image/png;base64,' + readFileSync(join(ICONS, own)).toString('base64') : null, crop: own ? null : cropOf(s) };
  });
  const req = createRequire(import.meta.url);
  const { chromium } = process.env.PW_CORE ? await import(process.env.PW_CORE) : req('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const page = await browser.newPage();
    const ref = existsSync(REF) ? 'data:image/png;base64,' + readFileSync(REF).toString('base64') : null;
    const res = await page.evaluate(async ({ jobs, ref, CELL, COLS }) => {
      const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
      const board = ref ? await load(ref) : null;
      const rows = Math.ceil(jobs.length / COLS), cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = rows * CELL;
      const o = cv.getContext('2d', { willReadFrequently: true }); o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
      const meta = {}, sizes = {};
      for (const j of jobs) {
        const x = (j.n % COLS) * CELL, y = Math.floor(j.n / COLS) * CELL;
        if (j.url) { const im = await load(j.url); sizes[j.id] = [im.naturalWidth, im.naturalHeight]; o.drawImage(im, x, y, CELL, CELL); }
        else if (board) { const [a, b, c, d] = j.crop; o.drawImage(board, a, b, c - a, d - b, x, y, CELL, CELL); }
        else { o.fillStyle = '#2a2030'; o.fillRect(x, y, CELL, CELL); }
        // a "+" already in the art: bright green pixels in the cell's top-right quarter
        // (the badge: saturated green packed in that corner, far denser there than in the rest of the icon; green art alone is not it)
        const q = Math.round(CELL * .36), G = (d) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 190 && d[i] < 130 && d[i + 2] < 150 && d[i + 1] - d[i] > 90) n++; return n; };
        const green = G(o.getImageData(x + CELL - q, y, q, q).data), all = G(o.getImageData(x, y, CELL, CELL).data);
        const dense = green / (q * q), rest = (all - green) / (CELL * CELL - q * q);
        const hasPlus = green >= 12 && dense > rest * 4;
        let added = false;
        if (j.buff && !hasPlus) { // weapons.js buffBadge at 48 px (32,3 13x13), scaled to the cell
          const k = CELL / 48, R = (a, b, w, h, c) => { o.fillStyle = c; o.fillRect(x + Math.round(a * k), y + Math.round(b * k), Math.round(w * k), Math.round(h * k)); };
          R(32, 3, 13, 13, '#0e0a08'); R(33, 4, 11, 11, '#2f9a3e'); R(33, 4, 11, 1, '#7fe08a'); R(33, 4, 1, 11, '#5ac868'); R(33, 14, 11, 1, '#1a5a24');
          R(35, 8, 7, 3, '#ffffff'); R(37, 6, 3, 7, '#ffffff'); added = true;
        }
        meta[j.id] = { src: j.src, plusArt: hasPlus, plusAdded: added };
      }
      return { png: cv.toDataURL('image/webp', .9), meta, sizes, w: cv.width, h: cv.height };
    }, { jobs, ref, CELL, COLS });
    writeFileSync(join(ROOT, 'js/skillsv4/sheet.js'), `// GENERATED by tools/skillsv4_atlas.mjs: do not edit by hand. The skill icon sheet (${res.w}x${res.h} WebP, ${CELL} px cells), one data URL.\nexport const SHEET_URL = '${res.png}';\n`);
    const ids = DATA.map((s) => s.id);
    const pick = (f) => ids.filter((id) => f(res.meta[id], DATA.find((s) => s.id === id)));
    const out = `// GENERATED by tools/skillsv4_atlas.mjs: do not edit by hand. The skill icon sheet js/skillsv4/sheet.js (${res.w}x${res.h}).
// cell n (row n / COLS, column n % COLS) is skill SKL-n. src: 'png' Roy's own icon file, 'board' a placeholder cut from his atlas.png.
export const SHEET = { cell: ${CELL}, cols: ${COLS}, w: ${res.w}, h: ${res.h}, built: ${JSON.stringify(new Date().toISOString())} };
export const FROM_BOARD = ${JSON.stringify(pick((m) => m.src === 'board'))};
// BUFF icons whose "+" this build drew (the art had none) / non-BUFF icons whose art shows a "+" (for Roy)
export const PLUS_ADDED = ${JSON.stringify(pick((m) => m.plusAdded))};
export const PLUS_WRONG = ${JSON.stringify(pick((m, s) => m.plusArt && !s.buff))};
// Roy's icon files that are not 128x128 (should be none)
export const BAD_SIZE = ${JSON.stringify(Object.entries(res.sizes).filter(([, [w, h]]) => w !== 128 || h !== 128).map(([id]) => id))};
`;
    writeFileSync(join(ROOT, 'js/skillsv4/atlasmeta.js'), out);
    console.log('wrote js/skillsv4/sheet.js', (res.png.length / 1024 | 0) + ' KB', res.w + 'x' + res.h, '| from board', pick((m) => m.src === 'board').length, '| plus added', pick((m) => m.plusAdded).length, '| plus wrong', pick((m, s) => m.plusArt && !s.buff).join(' '));
  } finally { await browser.close(); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
