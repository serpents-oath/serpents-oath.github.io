// WEAPONS 200 (phase 2): the model and icon recipe's acceptance checks, for every batch that has its models (docs/weapons/01_DESIGN.md,
// "Weapons 200: the model and icon recipe"). A batch agent runs it with BATCH=<its batch> before handing back.
//   node    every batch file names its batch and only its own ids; a made batch covers all of its ids with a name (he, es) and a
//           spec / recipe; the spec's kind is the item's category (the category wins); every silhouette key differs from every
//           other item's, in all the batches (silKey: the outline's parameters)
//   page    (tools/weapons200_sheet.html: the game's modules, no world) every model builds with no texture, no light, within the
//           triangle budget of today's weapons of the kind (registry.js lookAs: a crossbow against the greatbows, an orb / a book
//           against the foci; an off hand is measured as its gear model); its icon at 32 px differs from every other made item's of the same kind
//           by at least MASK_MIN of their pixels; the baked icon (icons/<batch>.js) is exactly the game's fresh icon of the model
//   BATCH=w1a node tests/weapons200_models.mjs [node|page]   Env: PORT (default 9897), PW_CORE, CHROMIUM
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ok, tally, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9897), MASK_MIN = .12;
const imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const { ROWS, BY_ID } = await imp('js/weapons200/data.js');
const { batches } = await imp('js/weapons200/registry.js');
const B = batches(ROWS), names = Object.keys(B), focus = process.env.BATCH ? [process.env.BATCH] : names;
// (a batch file imports kit.js, which imports weapons.js: three.js and the DOM; so node reads the files as text, the page runs the specs)
const fs = await import('node:fs');
const made = names.filter((b) => { const t = fs.readFileSync(path.join(ROOT, 'js/weapons200/models', b + '.js'), 'utf8'); return /export const SPECS = \{/.test(t) && !/export const SPECS = \{\};/.test(t); });
const PAGE = { srv: null, browser: null, page: null };
async function page() {
  if (PAGE.page) return PAGE.page;
  const { serve, browserUp } = await import('./jobs_testkit.mjs');
  PAGE.srv = await serve(ROOT, PORT); PAGE.browser = await browserUp();
  const ctx = await PAGE.browser.newContext({ viewport: { width: 800, height: 600 } }); PAGE.page = await ctx.newPage();
  PAGE.errors = []; PAGE.page.on('pageerror', (e) => PAGE.errors.push(String(e.message || e)));
  await PAGE.page.goto(`http://localhost:${PORT}/tools/weapons200_sheet.html`);
  await PAGE.page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  return PAGE.page;
}
try {
  if (want('node')) {
    for (const b of names) {
      const src = fs.readFileSync(path.join(ROOT, 'js/weapons200/models', b + '.js'), 'utf8'), ids = [...src.matchAll(/'(WPN-\d{4})'\s*:/g)].map((m) => m[1]);
      ok(`node: models/${b}.js names its batch and holds only its own ids`, src.includes(`export const BATCH = '${b}'`) && ids.every((id) => B[b].includes(id)), ids.filter((id) => !B[b].includes(id)));
      const isrc = fs.readFileSync(path.join(ROOT, 'js/weapons200/icons', b + '.js'), 'utf8'), iids = [...isrc.matchAll(/'(WPN-\d{4})'\s*:/g)].map((m) => m[1]);
      ok(`node: icons/${b}.js holds only its own ids`, iids.every((id) => B[b].includes(id)), iids.filter((id) => !B[b].includes(id)));
    }
    ok('node: made batches: ' + made.join(', '), made.length >= 1, made);
  }
  if (want('page')) {
    const pg = await page();
    const r = await pg.evaluate(async ({ focus, made, B }) => {
      const M = await import('/js/weapons200/models/index.js'), K = await import('/js/weapons200/kit.js'), D = await import('/js/weapons200/data.js'), I = await import('/js/weapons200/icons/index.js');
      const C = await import('/js/catalog.js'), W = await import('/js/weapons.js');
      const out = { cover: [], kind: [], names: [], keys: {}, dupKeys: [], budget: {}, tex: [], light: [], baked: [], ref: {} };
      const all = made.flatMap((b) => B[b]);
      for (const b of made) for (const id of B[b]) {
        const s = M.SPECS[id], n = M.NAMES[id], row = D.BY_ID.get(id);
        if (!s || !M.RECIPES[id]) out.cover.push(id);
        if (!n?.he || !n?.es || /[A-Za-z]/.test(n.he) || /[֐-׿]/.test(n.es)) out.names.push(id);
        if (s && s.kind && s.kind !== row.cat) out.kind.push([id, s.kind, row.cat]);
        if (s) { const k = K.silKey(s); if (out.keys[k]) out.dupKeys.push([out.keys[k], id]); else out.keys[k] = id; }
      }
      // today's weapons of each kind: the triangle budget (the most of today's catalog bases of that kind, at their own level)
      const OFF = new Set(['shield', 'charm', 'arrows', 'orb', 'book', 'focus']), R = await import('/js/weapons200/registry.js');
      const model = (id) => (OFF.has(C.catOf(id)) ? W.makeGearModel(id) : W.makeWeapon(id).right); // (an off hand: its gear model, as she wears it)
      const meas = (id) => { let t = 0; const maps = new Set(); const g = model(id); g.traverse((o) => { if (o.isMesh && !o.userData.outline) { const ix = o.geometry.index; t += (ix ? ix.count : o.geometry.attributes.position.count) / 3; for (const m of [].concat(o.material)) if (m?.map) maps.add(m.map.uuid); } }); return [t, maps.size]; };
      out.refTex = {};
      for (const cat of new Set(all.map((id) => D.BY_ID.get(id).cat))) {
        const rc = R.lookAs(cat); // (a crossbow is measured against today's greatbows, an orb / a book against today's foci)
        let mx = 0, mt = 0; for (const b of C.BASE_IDS) { const d = C.BASES[b]; if (d.cat !== rc || d.w200 || d.retired) continue; const id = C.makeId(b, d.lvl, 2); try { C.resolve(id); const [t, x] = meas(id); mx = Math.max(mx, t); mt = Math.max(mt, x); } catch { /* not drawable */ } }
        out.ref[cat] = Math.round(mx); out.refTex[cat] = mt;
      }
      for (const id of all) {
        const row = D.BY_ID.get(id), wid = C.makeId(row.base, row.lvl, 2); C.resolve(wid);
        model(wid).traverse((o) => { if (o.isLight) out.light.push(id); });
        const [t, x] = meas(wid); out.budget[id] = [Math.round(t), out.ref[row.cat]];
        if (x > out.refTex[row.cat]) out.tex.push([id, x, out.refTex[row.cat]]); // (the pixel dressing's own small maps: no more than today's weapons carry)
      }
      for (const b of focus) for (const id of B[b]) if (I.ICONS[id]) { const row = D.BY_ID.get(id), wid = C.makeId(row.base, row.lvl, 0); C.resolve(wid); if (I.ICONS[id] !== await W.iconFor(wid)) out.baked.push(id); }
      return out;
    }, { focus, made, B });
    ok('page: every made item has its spec and recipe', !r.cover.length, r.cover);
    ok('page: every made item has a Hebrew and a Spanish name', !r.names.length, r.names);
    ok('page: the spec\'s kind is the item\'s category (the category wins)', !r.kind.length, r.kind);
    ok('page: every silhouette key is its own (no two items share an outline)', !r.dupKeys.length, r.dupKeys);
    const over = Object.entries(r.budget).filter(([, [t, ref]]) => !(t <= Math.max(ref, 600) * 1.25));
    ok('page: triangles within 1.25x the most of today\'s weapons of the kind (Legendary)', !over.length, { over, ref: r.ref });
    ok('page: no light, and no more textures than today\'s weapons of the kind (the kit\'s pixel dressing only)', !r.tex.length && !r.light.length, { tex: r.tex, light: r.light, ref: r.refTex });
    ok('page: the baked icons are the game\'s fresh icons of the models (icon and model match)', !r.baked.length, r.baked);
    // 32 px masks: every pair of made items of the same kind differs by MASK_MIN of the pixels either covers
    const all = made.flatMap((b) => B[b]), masks = await pg.evaluate((ids) => window.__masks(ids, 32), all);
    const near = []; let least = 1;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; if (BY_ID.get(a).cat !== BY_ID.get(b).cat || !(focus.some((f) => B[f].includes(a) || B[f].includes(b)))) continue;
      const A = masks[a], Bm = masks[b]; let x = 0, u = 0; for (let k = 0; k < A.length; k++) { const p = A[k] === '1', q = Bm[k] === '1'; if (p || q) u++; if (p !== q) x++; }
      const d = u ? x / u : 0; least = Math.min(least, d); if (d < MASK_MIN) near.push([a, b, +d.toFixed(3)]);
    }
    console.log('      least 32 px mask difference', least.toFixed(3));
    ok(`page: at 32 px every item differs from every other of its kind by >= ${MASK_MIN * 100}% of their pixels`, !near.length, near.slice(0, 6));
    ok('page: no page errors', !PAGE.errors.length, PAGE.errors.slice(0, 3));
  }
} finally { if (PAGE.browser) { await PAGE.browser.close(); PAGE.srv.close(); } }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
