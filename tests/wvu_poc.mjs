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
      const { STATUS } = await import('/js/wvu/status.js'), { MATERIALS } = await import('/js/wvu/materials.js');
      const orphan = Object.keys(STATUS).filter((k) => !REGISTRY[k] && !MATERIALS[k] && !/^M0[1-8]$/.test(k));
      return { out, UNITS, orphan };
    });
    const { out: A, UNITS } = r;
    ok('kit: every id status.js lists has a runtime asset (registry, material library or the water shader)', r.orphan.length === 0, r.orphan);
    for (const [id, a] of Object.entries(A)) if (a.budget) ok(`kit: ${id} within budget (tris ${a.tris} <= ${a.budget.tris}, draws ${a.draws} <= ${a.budget.draws})`, (id.startsWith('kit_') ? a.tris >= 12 : a.tris > 200) && a.tris <= a.budget.tris && a.draws <= a.budget.draws);
    for (const id of ['B01', 'T01', 'T02', 'kit_column_doric']) ok(`kit: ${id} has a collision proxy`, A[id]?.colliders >= 1, A[id]?.colliders);
    ok('kit: B01 door anchor on the ground, in front of the door', A.B01?.door && Math.abs(A.B01.door[1]) < .01 && A.B01.door[2] > 2.2, A.B01?.door);
    ok('kit: B01 door is the game door height', A.B01?.doorH === UNITS.DOOR_HEIGHT, A.B01?.doorH);
    ok('kit: B01 taller than the player, under 6 m', A.B01?.height > UNITS.PLAYER_HEIGHT_UNITS * 1.8 && A.B01.height < 6, A.B01?.height);
    const trees = Object.keys(A).filter((k) => /^T\d\d$/.test(k));
    ok('kit: all 50 tree concepts build', trees.length === 50, trees.length);
    ok('kit: every tree has a trunk collider and a height in the game\'s tree range', trees.every((id) => A[id].colliders === 1 && A[id].height >= UNITS.TREE_HEIGHT_RANGE[0] && A[id].height <= UNITS.TREE_HEIGHT_RANGE[1]), trees.filter((id) => !(A[id].colliders === 1 && A[id].height >= UNITS.TREE_HEIGHT_RANGE[0] && A[id].height <= UNITS.TREE_HEIGHT_RANGE[1])).map((id) => [id, A[id].height]));
    const blds = Object.keys(A).filter((k) => /^B\d\d$/.test(k));
    ok('kit: all 50 building concepts build', blds.length === 50, blds.length);
    ok('kit: every building has colliders, a door anchor on the ground in front, the game door height, a height from 2 to 16 m', blds.every((id) => A[id].colliders >= 1 && A[id].door && Math.abs(A[id].door[1]) < .01 && A[id].door[2] > 0 && A[id].doorH === UNITS.DOOR_HEIGHT && A[id].height >= 2 && A[id].height <= 16), blds.filter((id) => !(A[id].colliders >= 1 && A[id].door && Math.abs(A[id].door[1]) < .01 && A[id].door[2] > 0 && A[id].height >= 2 && A[id].height <= 16)).map((id) => [id, A[id].door, A[id].height]));
    for (const id of ['T01', 'T02']) ok(`kit: ${id} height in the game's tree range`, A[id]?.height >= UNITS.TREE_HEIGHT_RANGE[0] && A[id].height <= UNITS.TREE_HEIGHT_RANGE[1], A[id]?.height);
    ok('kit: T02 (ancient) bigger than T01 (young)', A.T02?.height > A.T01?.height * 1.3, [A.T01?.height, A.T02?.height]);
    ok('kit: column snaps foot and top', A.kit_column_doric?.snaps.includes('foot') && A.kit_column_doric.snaps.includes('top'), A.kit_column_doric?.snaps);
    ok('kit: M28 material with a 128 px tile (8 m at 16 texels/m)', A.M28?.material && A.M28.tex === 128, A.M28);
  }
  if (want('tile')) {
    // every ground material (js/wvu/materials.js), each its 8 m tile: the wrap edges against the tile's own interior edges
    const R = await page.evaluate(async () => {
      const { GROUND_IDS, materialPix } = await import('/js/wvu/materials.js'), res = {};
      for (const id of GROUND_IDS) {
        const P = materialPix(id), W = P.w, H = P.h, d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
        const col = (x0, x1) => { let s = 0; for (let y = 0; y < H; y++) s += d(P.get(x0, y), P.get(x1, y)); return s / H; };
        const row = (y0, y1) => { let s = 0; for (let x = 0; x < W; x++) s += d(P.get(x, y0), P.get(x, y1)); return s / W; };
        const cin = [], rin = []; for (let x = 0; x < W - 1; x++) cin.push(col(x, x + 1)); for (let y = 0; y < H - 1; y++) rin.push(row(y, y + 1));
        res[id] = { w: W, colWrap: +col(W - 1, 0).toFixed(1), colMax: +Math.max(...cin).toFixed(1), rowWrap: +row(H - 1, 0).toFixed(1), rowMax: +Math.max(...rin).toFixed(1) };
      }
      return res;
    });
    // (a wrap edge may fall on a course of joints, as strong as the other joint courses inside the tile: the test is that
    // it is not stronger than the strongest interior edge, i.e. no edge in a 5 x 5 repeat stands out as the tile's border)
    for (const [id, r] of Object.entries(R)) ok(`tile: ${id} repeats with no seam (wrap edges within the interior edges, 128 px)`, r.w === 128 && r.colWrap <= r.colMax && r.rowWrap <= r.rowMax, r);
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
  const { STATUS } = await import(path.join(ROOT, 'js/wvu/status.js'));
  ok('manifest: every id past planned is in status.js, and only those', gen.every((id) => STATUS[id]) && Object.keys(STATUS).filter((k) => !k.startsWith('kit_')).every((k) => gen.includes(k)), gen.length);
}

const TREE_STATE = {}, BLD_STATE = {}; // BLD_STATE: per built feature with houses, flag off: its lots' places and its colliders // per chunk, flag off: [instances, sum x, sum z, colliders] of the vegetation (the on pass must match)
const GAME = 'index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=5&story=ch1&place=elaia&dx=-44.6&dz=-217.6&hour=15';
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
    const veg = {}; let oldGeo = 0, wvuGeo = 0;
    const { KIND_MAP } = await import('/js/wvu/trees.js');
    for (const [key, ch] of g.world.chunks.chunks) {
      if (!ch.mesh || Math.hypot(ch.x0 + 32 - POC_SPOT.x, ch.z0 + 32 - POC_SPOT.z) < 110) continue; // (the PoC's own lot clears the ground round it)
      let n = 0, sx = 0, sz = 0; const per = {};
      for (const o of ch.group.children) { if (!o.isInstancedMesh || !o.userData.kind || o.userData.kind.startsWith('meadow')) continue; const M = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { n++; sx += M[i * 16 + 12]; sz += M[i * 16 + 14]; } per[o.userData.kind] = (per[o.userData.kind] || 0) + o.count;
        if (KIND_MAP[o.userData.kind] && o.count) { if (o.geometry.userData.wvu) wvuGeo++; else oldGeo++; } }
      veg[key] = [n, +sx.toFixed(1), +sz.toFixed(1), ch.colliders.length, per];
    }
    return { veg, oldGeo, wvuGeo, trees: g.wvu?.treeState ? { split: g.wvu.treeState.split, used: g.wvu.treeState.used.size, kinds: g.wvu.treeState.kinds } : null, ground: g.wvu?.ground ? { ...g.wvu.ground } : null, terr: (() => { let n = 0, m = 0; for (const ch of g.world.chunks.chunks.values()) { if (!ch.mesh) continue; n++; if (ch.mesh.geometry.attributes.aWvA) m++; } return [n, m]; })(), wvu: g.wvu ? { placed: g.wvu.placed, water: g.wvu.water, door: g.wvu.door } : null, names: [...new Set(names)], water: [...water], cols: cols.length, built: !!f?.built,
      road: T.roadAt(x, z), lotsNear, placesNear, people: people.length, npcs, doorGround: g.wvu?.door ? +(g.wvu.door.y - g.world.ground(g.wvu.door.x, g.wvu.door.z)).toFixed(2) : null };
  });
  // the houses: go to Elaia's market (the town and the farms round it), let them build, then read their lots
  await page.evaluate(() => { const g = __g; g.teleport ? g.teleport(1150, -172) : g.player.pos.set(1150, g.world.ground(1150, -172), -172); });
  await page.waitForFunction(() => __g.world.features.some((f) => f.built && (f.lots || []).some((l) => l.type === 'marketStall' && l.built)), null, { timeout: 300000 }).catch(() => {});
  await sleep(6000);
  Object.assign(r, await page.evaluate(async () => {
    const g = __g;
    const KINDS = ['farmhouse', 'hut', 'marketStall', 'warehouse'], bld = {}, lotsAt = {}; let refit = 0, plain = 0;
    for (const f of g.world.features) {
      const L = (f.lots || []).filter((l) => KINDS.includes(l.type)); if (!L.length) continue;
      lotsAt[f.id] = L.map((l) => [l.type, +l.x.toFixed(2), +l.z.toFixed(2), +(l.ry || 0).toFixed(3)]).join(';');
      if (!f.built) continue;
      bld[f.id] = (f.built.colliders || []).map((c) => [c.type, +c.x.toFixed(2), +c.z.toFixed(2), +(c.hw ?? c.r).toFixed(2), +(c.hd ?? 0).toFixed(2), +(c.rot || 0).toFixed(3)].join(',')).sort().join(';');
      for (const l of L) if (l.built) { if (l.built.p.wvu) refit++; else plain++; }
    }
    let same = 0, diff = [];
    if (g.wvu?.buildings) { const PR = await import('/js/props.js'), CK = await import('/js/citykit.js'); const seen = new Set();
      for (const f of g.world.features) for (const l of f.lots || []) { if (!KINDS.includes(l.type)) continue; const id = l.args[l.args.length - 1].__wvu, k = l.type + id; if (seen.has(k)) continue; seen.add(k);
        const S = PR.PROPS[l.type] ? PR.PROPS : CK.KIT, a = S[l.type](...l.args), b = S[l.type].wvuOrig(...l.args.slice(0, -1));
        if (JSON.stringify(a.colliders) === JSON.stringify(b.colliders) && a.wvu === id) same++; else diff.push(k); } }
    return { bld, lotsAt, refit, plain, same, diff };
  }));
  if (mode === 'off') {
    ok('off: g.wvu unset (installer not run)', r.wvu === null, r.wvu);
    ok('off: nothing of js/wvu/ in the scene', r.names.length === 0, r.names);
    ok('off: no chunk carries the upgrade\'s attributes', r.terr[1] === 0, r.terr);
    ok('off: the water is the game\'s own material', !r.water.some((n) => n.startsWith('wvu')), r.water);
    ok('off: the trees are the game\'s own shapes', r.wvuGeo === 0 && r.oldGeo > 0, [r.oldGeo, r.wvuGeo]);
    Object.assign(TREE_STATE, r.veg); Object.assign(BLD_STATE, { bld: r.bld, lotsAt: r.lotsAt });
    ok('off: the houses are the game\'s own (no lot refitted)', r.refit === 0 && r.plain > 0, [r.refit, r.plain]);
  } else {
    ok('on: PoC placed, feature built', r.wvu?.placed && r.built, r);
    ok('on: house, olives, column, yard in the scene', ['wvu:B01_village_house', 'wvu:T01_young_olive', 'wvu:T02_ancient_olive', 'wvu:kit_column_doric', 'wvu:M28_cobblestone_road'].every((n) => r.names.includes(n)), r.names);
    ok('on: colliders in (2 house boxes, 2 columns, 4 trunks, a ruined column and its 3 fallen pieces)', r.cols === 12, r.cols);
    ok('on: ground materials on, every standing chunk carries its biome weights', r.ground?.ok === true && r.terr[0] > 0 && r.terr[0] === r.terr[1], { ground: r.ground, chunks: r.terr });
    ok('on: every tree kind of the world wears its concept (no old shape left in a standing chunk)', r.oldGeo === 0 && r.wvuGeo > 0 && r.trees?.kinds === 50, [r.oldGeo, r.wvuGeo, r.trees]);
    ok('on: local cousins split out (fruit, juniper, autumn oak...)', r.trees?.split > 0, r.trees);
    const keys = Object.keys(r.veg).filter((k) => TREE_STATE[k]);
    if (Object.keys(TREE_STATE).length) ok('on: every tree stands where it stood with the flag off, same colliders (chunks seen both times)', keys.length > 0 && keys.every((k) => r.veg[k][0] === TREE_STATE[k][0] && Math.abs(r.veg[k][1] - TREE_STATE[k][1]) < .5 && Math.abs(r.veg[k][2] - TREE_STATE[k][2]) < .5 && r.veg[k][3] === TREE_STATE[k][3]), keys.filter((k) => JSON.stringify(r.veg[k]) !== JSON.stringify(TREE_STATE[k])).map((k) => [k, r.veg[k].slice(0, 4), TREE_STATE[k].slice(0, 4), Object.keys({ ...r.veg[k][4], ...TREE_STATE[k][4] }).filter((q) => r.veg[k][4][q] !== TREE_STATE[k][4][q]).map((q) => q + ' ' + TREE_STATE[k][4][q] + '>' + r.veg[k][4][q])]).slice(0, 4));
    ok('on: farmhouses, huts, market stalls and warehouses wear their concept (every built one)', r.refit > 0 && r.plain === 0, [r.refit, r.plain]);
    ok('on: each refitted kind keeps the game\'s own colliders exactly (one prop per kind and concept)', r.same > 0 && r.diff.length === 0, [r.same, r.diff]);
    if (BLD_STATE.lotsAt) { const ks = Object.keys(BLD_STATE.lotsAt); ok('on: every house lot where it was (type, place, turn)', ks.length > 0 && ks.every((k) => r.lotsAt[k] === BLD_STATE.lotsAt[k]), ks.filter((k) => r.lotsAt[k] !== BLD_STATE.lotsAt[k]).slice(0, 4)); }
    if (BLD_STATE.bld) { const ks = Object.keys(BLD_STATE.bld).filter((k) => r.bld[k]); ok('on: the settlements built both times have the same colliders', ks.length > 0 && ks.every((k) => r.bld[k] === BLD_STATE.bld[k]), [ks.length, ks.filter((k) => r.bld[k] !== BLD_STATE.bld[k])]); }
    ok('on: water upgraded round the spot', r.wvu?.water && r.water.includes('wvu:water-M01-M08'), r.water);
    ok('on: door anchor on the ground (within 15 cm)', r.doorGround !== null && Math.abs(r.doorGround) < .15, r.doorGround);
    ok('on: no settlement lot, place, road or NPC near the spot', r.lotsNear === 0 && r.placesNear.length === 0 && r.road > 30 && r.people === 0 && r.npcs === 0, { lots: r.lotsNear, places: r.placesNear, road: r.road, people: r.people, npcs: r.npcs });
  }
  await page.close();
}
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`);
await browser.close(); srv.close?.(); process.exit(t.fail ? 1 : 0);
