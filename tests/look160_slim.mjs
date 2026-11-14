// look160 (Roy 14.11: "make all the clothes a bit slimmer, less bombastic"): renders tests/look160_sheet.html for every job
// (front / side / back of both bodies, and the poses: idle, run, attack, roll, sit, ride) and checks that the worn armour
// stands closer to the body than the authored models do (models.js slimGear).
//   PORT=9716 node tests/look160_slim.mjs        (serves this folder itself on PORT)
//   SHOTS=<folder>  where the sheets go (default: the scratchpad's look160 folder); JOBS=warrior,archer,... MODES=views,poses
// Prints one line per check and "LOOK160: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9716);
const OUT = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/look160';
const JOBS = (process.env.JOBS || 'warrior,archer,rogue,mage').split(',');
const MODES = (process.env.MODES || 'views').split(',');
const TAG = process.env.TAG || 'now';
await mkdir(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  for (const job of JOBS) for (const mode of MODES) {
    await page.goto(`http://127.0.0.1:${PORT}/tests/look160_sheet.html?job=${job}&mode=${mode}&up=2${process.env.SLIM0 ? '&slim=0' : ''}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__done, null, { timeout: 600000 });
    const url = await page.evaluate(() => document.getElementById('out').toDataURL('image/jpeg', +(new URLSearchParams(location.search).get('q') || .74)));
    const f = path.join(OUT, `look160_${job}_${mode}_${TAG}.jpg`); await writeFile(f, Buffer.from(url.split(',')[1], 'base64'));
    console.log('sheet', f);
  }
  // the numbers: every armour piece of every set, worn by each body as authored (slim off) and as worn now: the extent of
  // its vertices round the body (width and depth at rest) must shrink, and by a moderate amount
  await page.goto(`http://127.0.0.1:${PORT}/tests/look160_sheet.html?job=warrior&mode=views&up=1`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__done, null, { timeout: 600000 });
  const m = await page.evaluate(async () => {
    const C = await import('../js/catalog.js'), H = await import('../js/online/heroes.js'), S = await import('../js/slimgear.js'), THREE = await import('../js/three.module.min.js');
    const v = new THREE.Vector3(), ext = (r, G) => { r.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(r.root.matrixWorld).invert(), b = new THREE.Box3();
      for (const o of G) o.traverse((q) => { if (!q.isMesh || q.userData.outline) return; const pa = q.geometry.attributes.position, mm = new THREE.Matrix4().multiplyMatrices(inv, q.matrixWorld); for (let i = 0; i < pa.count; i++) b.expandByPoint(v.fromBufferAttribute(pa, i).applyMatrix4(mm)); });
      const s = b.getSize(new THREE.Vector3()); return s.x + s.z; };
    const res = { pieces: 0, slimmed: 0, red: { head: [], body: [], feet: [] } };
    for (const body of ['f', 'm']) for (const s of C.SETS) for (const cat of ['helmet', 'body', 'boots']) {
      const id = C.makeId(`set_${s.id}_${cat}`, s.lvl); if (!id) continue;
      const slot = { helmet: 'head', body: 'body', boots: 'feet' }[cat], look = { body, hair: body === 'f' ? 'f_braids' : 'm_crop', skin: 'skin_2', outfit: body === 'f' ? 'f_dark_dress' : 'm_dark_chiton', eyes: 'round', eye_color: 'blue', weapon: 'sword' };
      const parts = (r) => slot === 'head' ? [r.gear.helm] : Object.entries(r.gearSocks || {}).filter(([k]) => k.startsWith(slot + ':')).map(([, o]) => o);
      S.SLIM.on = false; const r0 = H.heroOf({ appearance: look, gear: { [slot]: id } }); const e0 = ext(r0, parts(r0));
      S.SLIM.on = true; const r1 = H.heroOf({ appearance: look, gear: { [slot]: id } }); const e1 = ext(r1, parts(r1));
      res.pieces++; if ((slot === 'head' ? r1.gear.helm : r1.gear[slot])?.userData.slim) res.slimmed++;
      res.red[slot].push(1 - e1 / e0);
    }
    const avg = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3);
    return { pieces: res.pieces, slimmed: res.slimmed, head: avg(res.red.head), body: avg(res.red.body), feet: avg(res.red.feet), min: +Math.min(...Object.values(res.red).flat()).toFixed(3), max: +Math.max(...Object.values(res.red).flat()).toFixed(3) };
  });
  ok('every set piece worn by a hero is slimmed', m.pieces > 80 && m.slimmed === m.pieces, { pieces: m.pieces, slimmed: m.slimmed });
  ok('each piece stands closer to the body (width + depth smaller), moderately', m.min > 0 && m.max < .35, m);
  ok('on average about an eighth to a fifth less bulk per slot', [m.head, m.body, m.feet].every((x) => x > .06 && x < .3), m);
  ok('no page errors', !errs.length, errs.slice(0, 3));
} finally { await browser.close(); server.close(); }
console.log(`LOOK160: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
