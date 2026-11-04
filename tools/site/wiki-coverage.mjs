// Counts what the game has against what the site's wiki/data.json lists, category by category, so a gap shows at once.
//
//   node tools/site/wiki-coverage.mjs --site /path/to/serpents-oath.github.io [--port 8977]
//
// Opens the game twice (the campaign and BETA ONLINE, as wiki-gen.mjs does), counts the catalogs straight from the modules
// (js/catalog.js, js/weapons.js, js/online/jobarms.js, js/online/craft/data.js ...) and prints a table next to the counts in
// the wiki data. Exit code 1 when any row is short in the wiki.
import fs from 'fs';
import path from 'path';
import { args, gameServer, browser, newPage, openGame } from './common.mjs';

const A = args();
const PORT = +(A.port || 8977);
if (!A.site) { console.error('usage: node tools/site/wiki-coverage.mjs --site <site repo>'); process.exit(1); }
const D = JSON.parse(fs.readFileSync(path.join(path.resolve(A.site), 'wiki', 'data.json'), 'utf8'));
const O = D.online || {};

const srv = await gameServer(PORT);
const b = await browser();
let camp, onl;
try {
  const c = await newPage(b, 800, 500, { vclock: true });
  await openGame(c.page, PORT, 'play=1&nohow=1&nosave=1&gfx=low&god=1&lang=en&story=ch1&done=c1_card&place=athenai&hour=12');
  camp = await c.page.evaluate(async () => {
    const W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), T = await import('/js/terrain.js'), E = await import('/js/entities.js');
    const kinds = {}; for (const it of Object.values(W.ITEMS)) kinds[it.kind] = (kinds[it.kind] || 0) + 1;
    let ST = null; try { ST = await import('/js/skilltree.js'); } catch (e) { /* none */ }
    const sets = C.SETS.length, setPieces = Object.values(C.BASES).filter((x) => x.setId).length;
    return { sets, setPieces, standalone: C.STANDALONE.length, capes: C.CAPES.length, heirlooms: Object.keys(C.HEIRLOOMS || {}).length,
      items: Object.keys(W.ITEMS).length, itemKinds: kinds, legacyWeapons: Object.keys(W.WEAPONS).length, skills: Object.keys(W.SKILLS).length,
      places: Object.values(T.PLACES).filter((p) => p.x != null).length, bases: Object.keys(C.BASES).length };
  });
  const o = await newPage(b, 800, 500, { vclock: true });
  await openGame(o.page, PORT, 'play=1&nohow=1&nosave=1&gfx=low&god=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11');
  onl = await o.page.evaluate(async () => {
    const JA = await import('/js/online/jobarms.js'), C = await import('/js/catalog.js'), JS = await import('/js/online/jobskills.js'), J = await import('/js/online/jobs.js');
    let CR = null; try { CR = await import('/js/online/craft/data.js'); } catch (e) { /* none */ }
    const cats = {}; for (const x of JA.NAMED) cats[x.cat] = (cats[x.cat] || 0) + 1;
    const bases = {}; for (const x of Object.values(C.BASES)) bases[x.cat] = (bases[x.cat] || 0) + 1;
    return { named: JA.NAMED.length, namedByCat: cats, jobCats: Object.keys(JA.JOB_CATS).length + (C.CATS.rogPair ? 1 : 0), jobSkills: Object.keys(JS.JOB_SKILLS || {}).length,
      sets: C.SETS.filter((s) => s.job).length, recipes: CR?.RECIPES?.length ?? 0, materials: CR?.TIERS ? CR.TIERS.length * 2 : 0, forges: CR?.FORGES?.length ?? 0, basesByCat: bases };
  });
} finally { await b.close(); srv?.close(); }

const nonEmpty = (a) => (Array.isArray(a) ? a.length : 0);
const wikiNamedByCat = {}; for (const w of O.weapons || []) wikiNamedByCat[w.cat] = (wikiNamedByCat[w.cat] || 0) + 1;
const rows = [
  ['campaign sets', camp.sets, nonEmpty(D.sets)],
  ['campaign set pieces', camp.setPieces, (D.sets || []).reduce((s, x) => s + x.pieces.length, 0)],
  ['standalone gear', camp.standalone + camp.capes, nonEmpty(D.standalone)],
  ['heirlooms', camp.heirlooms, nonEmpty(D.heirlooms)],
  ['campaign skills', camp.skills, nonEmpty(D.skills)],
  ['campaign places', camp.places, nonEmpty(D.places)],
  ['items (potions, trophies, quest items, keys)', camp.items, nonEmpty(D.items)],
  ['job weapons and off hands (named)', onl.named, nonEmpty(O.weapons)],
  ...Object.entries(onl.namedByCat).map(([k, n]) => ['  ' + k, n, wikiNamedByCat[k] || 0]),
  ['job weapon kinds', onl.jobCats, nonEmpty(O.weaponKinds)],
  ['job sets', onl.sets, nonEmpty(O.sets)],
  ['crafting recipes', onl.recipes, nonEmpty(O.craft?.recipes)],
  ['crafting materials', onl.materials, nonEmpty(O.craft?.materials)],
];
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('category', 48) + pad('game', 8) + pad('wiki', 8));
let short = 0;
for (const [k, g, w] of rows) { console.log(pad(k, 48) + pad(g, 8) + pad(w, 8) + (w < g ? '  MISSING ' + (g - w) : '')); if (w < g) short++; }
console.log('\nitem kinds in the game: ' + JSON.stringify(camp.itemKinds));
process.exit(short ? 1 : 0);
