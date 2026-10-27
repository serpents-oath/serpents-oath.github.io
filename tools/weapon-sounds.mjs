// Renders every weapon type's sound sets (the game's own = 0 and weaponsfx.js candidates 1..5: swing, hit, heavy) to
// 22.05 kHz mono 16-bit WAVs and a JSON of their loudness, through tools/weapon-sounds.html in headless Chromium.
//   PORT=8981 OUT=<dir> node tools/weapon-sounds.mjs [type ...]     (a static server serving this repo on PORT)
//   CAL=<levels.json>  trial levels {type: {n: {sw, hit, sl}}} in place of weaponsfx.js CAL's
//   JOBS=4 (pages rendering at once)  QUIET=1 (no line per clip)
//   PW_CORE=<playwright-core/index.mjs>  CHROMIUM=<chromium binary>
import fs from 'node:fs';
import path from 'node:path';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8981), OUT = process.env.OUT || 'weapon-sounds-out', PICKS = (process.env.PICKS || '0,1,2,3,4,5').split(',').map(Number);
const TYPES = process.argv.slice(2).length ? process.argv.slice(2) : ['shield', 'sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe'];
fs.mkdirSync(OUT, { recursive: true });
const CALT = process.env.CAL ? JSON.parse(fs.readFileSync(process.env.CAL, 'utf8')) : null; // trial levels (see the harness)
function wav(pcm, sr = 22050) {
  const h = Buffer.alloc(44), n = pcm.length;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, pcm]);
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
const meta = fs.existsSync(path.join(OUT, 'meta.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'meta.json'))) : {};
const jobs = []; for (const type of TYPES) for (const pick of PICKS) for (const clip of ['swing', 'hit', 'heavy']) jobs.push([type, pick, clip]);
async function worker() {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/tools/weapon-sounds.html`);
  await page.waitForFunction(() => window.__ready);
  for (let j; (j = jobs.shift());) {
    const [type, pick, clip] = j, r = await page.evaluate(([a, b, c, d]) => window.renderClip(a, b, c, d), [type, pick, clip, CALT]);
    const f = `${type}_${pick}_${clip}.wav`; fs.writeFileSync(path.join(OUT, f), wav(Buffer.from(r.b64, 'base64')));
    delete r.b64; meta[`${type}_${pick}_${clip}`] = r;
    if (!process.env.QUIET) console.log(f.padEnd(26), JSON.stringify(r));
  }
}
await Promise.all(Array.from({ length: +(process.env.JOBS || 4) }, worker));
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
await browser.close();
