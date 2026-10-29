// Builds the website's wiki data from the running game: wiki/data.json and the pictures in wiki/img/ (monster, NPC and
// mount portraits, item and skill icons, the world map), all drawn by the game's own renderer.
//
//   node tools/site/wiki-gen.mjs --site /path/to/serpents-oath.github.io [--port 8976] [--no-portraits] [--no-icons]
//
// It opens the game headless (index.html?play=1...), imports tools/site/wiki-extract.js into the page and writes what it
// returns. Modules that do not exist yet (js/monsterdb.js, js/skilltree.js) are simply skipped: re-run after the merges.
import fs from 'fs';
import path from 'path';
import { args, gameServer, browser, newPage, openGame, kb } from './common.mjs';

const A = args();
const PORT = +(A.port || 8976);
if (!A.site) { console.error('usage: node tools/site/wiki-gen.mjs --site <site repo> [--port 8976]'); process.exit(1); }
const SITE = path.resolve(A.site), OUT = path.join(SITE, 'wiki'), IMG = path.join(OUT, 'img');
const t0 = Date.now();
const srv = await gameServer(PORT);
const b = await browser();
let res;
try {
  const { page, errors } = await newPage(b, 1280, 720, { vclock: true }); // (the clock never starts: it only seeds Math.random, so a re-run gives the same numbers)
  await openGame(page, PORT, 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&story=ch1&done=c1_card&place=athenai&hour=12');
  console.log(`game loaded in ${((Date.now() - t0) / 1000) | 0}s; extracting...`);
  page.setDefaultTimeout(0);
  res = await page.evaluate(async (o) => { const X = await import('/tools/site/wiki-extract.js'); return X.extract(o); }, { portraits: !A['no-portraits'], icons: !A['no-icons'] });
  if (errors.length) console.log(`page errors: ${errors.length}`);
} finally { await b.close(); srv?.close(); }

// pictures: data URLs -> files; the data names them by key, the site loads wiki/img/<key>.png
fs.rmSync(IMG, { recursive: true, force: true }); fs.mkdirSync(IMG, { recursive: true });
let bytes = 0;
const safe = (k) => k.replace(/[^A-Za-z0-9_.-]+/g, '_');
for (const [k, url] of Object.entries(res.images)) {
  const m = /^data:image\/png;base64,(.*)$/.exec(url || ''); if (!m) continue;
  const buf = Buffer.from(m[1], 'base64'); bytes += buf.length;
  fs.writeFileSync(path.join(IMG, safe(k) + '.png'), buf);
}
// every `img` key in the data becomes its file name
const fix = (o) => { if (Array.isArray(o)) o.forEach(fix); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if ((k === 'img' || (o === res.data.rolePics)) && typeof v === 'string') o[k] = safe(v) + '.png'; else fix(v); } };
fix(res.data);
const json = JSON.stringify(res.data);
fs.writeFileSync(path.join(OUT, 'data.json'), json);
console.log(`wiki/data.json ${kb(json.length)}, ${Object.keys(res.images).length} pictures ${kb(bytes)} in wiki/img/`);
console.log('counts', JSON.stringify(res.data.counts)); // (onlineMonsters / onlineRegions: the online bestiary, each species at its one level in its home region: data.onlineMonsters)
if (res.data.warnings?.length) console.log(`warnings (${res.data.warnings.length}):\n  ` + res.data.warnings.slice(0, 40).join('\n  '));
console.log(`done in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
