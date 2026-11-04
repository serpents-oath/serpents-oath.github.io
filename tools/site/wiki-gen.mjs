// Builds the website's wiki data from the running game: wiki/data.json and the pictures in wiki/img/ (monster, NPC and
// mount portraits, item and skill icons, the world map), all drawn by the game's own renderer.
//
//   node tools/site/wiki-gen.mjs --site /path/to/serpents-oath.github.io [--port 8976] [--no-portraits] [--no-icons] [--no-online] [--no-sources]
//
// The campaign is read in one page; the BETA ONLINE jobs (and the online bestiary's numbers) in a second page in online mode
// (wiki-extract.js extractOnline), written to data.online and marked online only on the site.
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
  // BETA ONLINE (jobs phase 9b, spec 18.1 step 9): a second page in online mode, where the jobs, their halls, people, quests, weapons and
  // sets exist (main.js installs them only online), read by extractOnline into data.online; the campaign's data above is not touched.
  // It also gives each online species its hit points, blow and EXP as the online game makes them (x1.5 HP), merged into onlineMonsters
  if (!A['no-online']) {
    const t1 = Date.now(), { page: op, errors: oerr } = await newPage(b, 1280, 720, { vclock: true });
    await openGame(op, PORT, 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11');
    console.log(`online game loaded in ${((Date.now() - t1) / 1000) | 0}s; extracting the jobs...`);
    op.setDefaultTimeout(0);
    const r2 = await op.evaluate(async (o) => { const X = await import('/tools/site/wiki-extract.js'); return X.extractOnline(o); }, { portraits: !A['no-portraits'], icons: !A['no-icons'], skipIds: (res.data.items || []).map((x) => x.id) });
    if (oerr.length) console.log(`online page errors: ${oerr.length}`);
    const O = r2.data.online, MS = O.monsterStats || {};
    for (const m of res.data.onlineMonsters || []) if (MS[m.id]) { m.stats = MS[m.id]; m.hpMul = O.hpMul; }
    delete O.monsterStats;
    res.data.online = O;
    Object.assign(res.images, r2.images);
    res.data.counts.online = O.counts;
    if (O.warnings?.length) res.data.warnings = [...(res.data.warnings || []), ...O.warnings.map((w) => 'online: ' + w)];
  }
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
// where each job skill is learned and the lessons' quest items: the second step (wiki-skill-sources.mjs), run here so one command rebuilds the whole wiki data
if (!A['no-sources']) {
  const { execFileSync } = await import('child_process'), { GAME } = await import('./common.mjs');
  console.log(execFileSync('node', [path.join(path.dirname(new URL(import.meta.url).pathname), 'wiki-skill-sources.mjs'), GAME, path.join(OUT, 'data.json')], { encoding: 'utf8' }).trim());
}
console.log(`done in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
