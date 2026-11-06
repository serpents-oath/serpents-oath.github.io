// World visual upgrade, Phase 1 test (Roy 06.11 brief, sections 9-10): the registry's assets, the M28 tile's seams, the
// upgraded water's shader, the manifest, and the proof of concept in the real game with the flag off and on.
//   PORT=9461 node tests/wvu_poc.mjs [section...]   sections: kit tile water manifest off on   (serves this folder itself)
// kit       every registry asset builds; triangles and draw calls within its budget; colliders; B01's door anchor at the
//           door height of the game (flag.js UNITS) and on the ground; olives within the game's tree height range
// tile      M28: the 4 m tile's wrap edges differ no more than its neighbouring rows/columns do (no seam in a 5 x 5 repeat)
// water     the upgraded water material compiles (no shader error) and the old shader's anchor is still there
// manifest  docs/world_upgrade/ASSET_MANIFEST.json is up to date: 50 trees + 50 buildings + 40 materials, `generated` only
//           for ids the registry builds
// off       ?wvu=0: nothing of js/wvu/ in the scene, the water is the game's own, g.wvu unset
// on        ?wvu=1: the PoC stands (house, olives, columns, yard), its colliders are in, the water is upgraded round the spot,
//           and no settlement lot, place, NPC or road is within reach of it
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT, serve, ok, tally, browserUp, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9461), only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const errs = [];
const page0 = async (url) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => { errs.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errs.push(m.text()); console.log('console.error', m.text().slice(0, 300)); } });
  await page.goto(`http://127.0.0.1:${PORT}/${url}`, { timeout: 300000 }); return page;
};

if (want('kit') || want('tile') || want('water')) {
  const page = await page0('tools/wvu-lineup.html?view=lineup');
  await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  if (want('kit')) {
    const r = await page.evaluate(async () => {
      const { REGISTRY } = await import('/js/wvu/registry.js'), { UNITS } = await import('/js/wvu/flag.js'), THREE = await import('/js/three.module.min.js');
      const out = {};
      for (const [id, e] of Object.entries(REGISTRY)) {
        if (!e.build) continue;
        const a = e.build(); if (!a.root) { out[id] = { material: !!a.material, tex: a.texture?.image?.width }; continue; }
        a.root.updateMatrixWorld(true);
        const door = a.anchors?.door ? a.anchors.door.getWorldPosition(new THREE.Vector3()) : null;
        out[id] = { tris: a.meta.tris, draws: a.meta.draws, budget: e.budget, colliders: a.colliders.length, door: door && [+door.x.toFixed(2), +door.y.toFixed(2), +door.z.toFixed(2)], doorH: a.meta.doorHeight, height: a.meta.height, snaps: Object.keys(a.snaps || {}) };
      }
      return { out, UNITS };
    });
    const { out: A, UNITS } = r;
    for (const [id, a] of Object.entries(A)) if (a.budget) ok(`kit: ${id} within budget (tris ${a.tris} <= ${a.budget.tris}, draws ${a.draws} <= ${a.budget.draws})`, a.tris > 200 && a.tris <= a.budget.tris && a.draws <= a.budget.draws);
    for (const id of ['B01', 'T01', 'T02', 'kit_column_doric']) ok(`kit: ${id} has a collision proxy`, A[id]?.colliders >= 1, A[id]?.colliders);
    ok('kit: B01 door anchor on the ground, in front of the door', A.B01?.door && Math.abs(A.B01.door[1]) < .01 && A.B01.door[2] > 2.2, A.B01?.door);
    ok('kit: B01 door is the game door height', A.B01?.doorH === UNITS.DOOR_HEIGHT, A.B01?.doorH);
    ok('kit: B01 taller than the player, under 6 m', A.B01?.height > UNITS.PLAYER_HEIGHT_UNITS * 1.8 && A.B01.height < 6, A.B01?.height);
    for (const id of ['T01', 'T02']) ok(`kit: ${id} height in the game's tree range`, A[id]?.height >= UNITS.TREE_HEIGHT_RANGE[0] && A[id].height <= UNITS.TREE_HEIGHT_RANGE[1], A[id]?.height);
    ok('kit: T02 (ancient) bigger than T01 (young)', A.T02?.height > A.T01?.height * 1.3, [A.T01?.height, A.T02?.height]);
    ok('kit: column snaps foot and top', A.kit_column_doric?.snaps.includes('foot') && A.kit_column_doric.snaps.includes('top'), A.kit_column_doric?.snaps);
    ok('kit: M28 material with a 64 px tile (4 m at 16 texels/m)', A.M28?.material && A.M28.tex === 64, A.M28);
  }
  if (want('tile')) {
    const r = await page.evaluate(async () => {
      const { cobbleTexture } = await import('/js/wvu/ground.js'); const P = cobbleTexture().userData.pix, W = P.w, H = P.h;
      const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      // the mean difference across each pair of neighbouring columns (and rows); the wrap pair is the last with the first
      const col = (x0, x1) => { let s = 0; for (let y = 0; y < H; y++) s += d(P.get(x0, y), P.get(x1, y)); return s / H; };
      const row = (y0, y1) => { let s = 0; for (let x = 0; x < W; x++) s += d(P.get(x, y0), P.get(x, y1)); return s / W; };
      const cin = []; for (let x = 0; x < W - 1; x++) cin.push(col(x, x + 1)); const rin = []; for (let y = 0; y < H - 1; y++) rin.push(row(y, y + 1));
      const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length, max = (a) => Math.max(...a);
      const pct = (a, v) => +(a.filter((q) => q < v).length / a.length).toFixed(2); // the share of interior edges softer than the wrap
      return { w: W, h: H, colWrap: col(W - 1, 0), colMean: mean(cin), colMax: max(cin), colPct: pct(cin, col(W - 1, 0)), rowWrap: row(H - 1, 0), rowMean: mean(rin), rowMax: max(rin), rowPct: pct(rin, row(H - 1, 0)), rowTop: rin.map((v, i) => [i, Math.round(v)]).sort((a, b) => b[1] - a[1]).slice(0, 8) };
    });
    // (a wrap edge may fall on a course of joints, which is as strong as the other joint courses inside the tile: the test is
    // that it is not stronger than the strongest interior edge, i.e. no edge in a 5 x 5 repeat stands out as the tile's border)
    ok('tile: M28 wraps left-right with no seam (wrap edge within the interior column edges)', r.colWrap <= r.colMax, { colWrap: r.colWrap, colMean: r.colMean, colMax: r.colMax, softerShare: r.colPct });
    ok('tile: M28 wraps top-bottom with no seam (wrap edge within the interior row edges)', r.rowWrap <= r.rowMax, { rowWrap: r.rowWrap, rowMean: r.rowMean, rowMax: r.rowMax, softerShare: r.rowPct, strongest: r.rowTop });
  }
  if (want('water')) {
    const p2 = await page0('tools/wvu-lineup.html?view=water');
    await p2.waitForFunction(() => window.__ready, null, { timeout: 180000 }); await sleep(4000);
    const r = await p2.evaluate(() => window.__wvu[0]);
    ok('water: upgraded material built from the game\'s water shader', r?.upgraded, r);
    ok('water: no shader or page errors', !errs.some((e) => /Shader Error|WebGLProgram|ERROR:/.test(e)), errs.slice(0, 3));
    await p2.close();
  }
  await page.close();
}

if (want('manifest')) {
  let fine = true; try { execFileSync('node', [path.join(ROOT, 'tools/wvu-manifest.mjs'), '--check'], { stdio: 'pipe' }); } catch { fine = false; }
  ok('manifest: ASSET_MANIFEST.json up to date with the registry', fine);
  const M = (await import('node:fs')).readFileSync(path.join(ROOT, 'docs/world_upgrade/ASSET_MANIFEST.json'), 'utf8'), J = JSON.parse(M);
  ok('manifest: 50 trees, 50 buildings, 40 materials', J.trees.length === 50 && J.buildings.length === 50 && J.materials.length === 40);
  const gen = [...J.trees, ...J.buildings, ...J.materials].filter((e) => e.status !== 'planned').map((e) => e.assetId).sort();
  ok('manifest: only the Phase 1 ids are past planned', JSON.stringify(gen) === JSON.stringify(['B01', 'M01', 'M02', 'M08', 'M28', 'T01', 'T02']), gen);
}

const GAME = 'index.html?play=1&nohow=1&nosave=1&lang=en&lvl=5&story=ch1&place=elaia&dx=-44.6&dz=-217.6&hour=15';
for (const mode of ['off', 'on']) {
  if (!want(mode)) continue;
  const page = await page0(`${GAME}&wvu=${mode === 'on' ? 1 : 0}`);
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
  await page.waitForFunction(() => { const f = __g.world.features.find((q) => q.id === 'wvu-poc'); return !f || f.built; }, null, { timeout: 300000 }).catch(() => {});
  await sleep(8000);
  const r = await page.evaluate(async () => {
    const g = __g, T = await import('/js/terrain.js'), { POC_SPOT } = await import('/js/wvu/poc.js'), names = [];
    g.scene.traverse((o) => { if (o.name?.startsWith('wvu')) names.push(o.name); });
    const water = new Set(); g.scene.traverse((o) => { if (o.isMesh && o.userData.water) water.add(o.material.name || 'game'); });
    const f = g.world.features.find((q) => q.id === 'wvu-poc');
    const cols = f?.built?.colliders || [];
    const { x, z } = POC_SPOT;
    const lotsNear = g.world.chunks.reservations.filter((q) => !(q.x === x && q.z === z) && Math.hypot(q.x - x, q.z - z) < q.r + 14).length;
    const placesNear = Object.entries(T.PLACES).filter(([, p]) => Math.hypot(p.x - x, p.z - z) < (p.r || 50) + 40).map(([k]) => k);
    const people = []; g.scene.traverse((o) => { if (o.userData?.npc || o.userData?.folk) { const v = o.getWorldPosition(new o.position.constructor()); if (Math.hypot(v.x - x, v.z - z) < 30) people.push(o.name); } });
    const npcs = Object.values(g.npcs || {}).map((n) => n.pos || n.rig?.root?.position).filter((p) => p && Math.hypot(p.x - x, p.z - z) < 30).length;
    return { wvu: g.wvu ? { placed: g.wvu.placed, water: g.wvu.water, door: g.wvu.door } : null, names: [...new Set(names)], water: [...water], cols: cols.length, built: !!f?.built,
      road: T.roadAt(x, z), lotsNear, placesNear, people: people.length, npcs, doorGround: g.wvu?.door ? +(g.wvu.door.y - g.world.ground(g.wvu.door.x, g.wvu.door.z)).toFixed(2) : null };
  });
  if (mode === 'off') {
    ok('off: g.wvu unset (installer not run)', r.wvu === null, r.wvu);
    ok('off: nothing of js/wvu/ in the scene', r.names.length === 0, r.names);
    ok('off: the water is the game\'s own material', !r.water.some((n) => n.startsWith('wvu')), r.water);
  } else {
    ok('on: PoC placed, feature built', r.wvu?.placed && r.built, r);
    ok('on: house, olives, column, yard in the scene', ['wvu:B01_village_house', 'wvu:T01_young_olive', 'wvu:T02_ancient_olive', 'wvu:kit_column_doric', 'wvu:M28_cobblestone_road'].every((n) => r.names.includes(n)), r.names);
    ok('on: colliders in (2 house boxes, 2 columns, 4 trunks)', r.cols === 8, r.cols);
    ok('on: water upgraded round the spot', r.wvu?.water && r.water.includes('wvu:water-M01-M02-M08'), r.water);
    ok('on: door anchor on the ground (within 15 cm)', r.doorGround !== null && Math.abs(r.doorGround) < .15, r.doorGround);
    ok('on: no settlement lot, place, road or NPC near the spot', r.lotsNear === 0 && r.placesNear.length === 0 && r.road > 30 && r.people === 0 && r.npcs === 0, { lots: r.lotsNear, places: r.placesNear, road: r.road, people: r.people, npcs: r.npcs });
  }
  await page.close();
}
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`);
await browser.close(); srv.close?.(); process.exit(t.fail ? 1 : 0);
