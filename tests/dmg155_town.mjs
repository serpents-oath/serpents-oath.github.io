// dmg155 (Roy 13.11): the dropped drachma is the icon's coin; half the people in the towns.
//   C. js/itemkit.js I.drachma: ONE coin (one mesh: the icon's picture on both faces, a dark-gold rim), stood up leaning back,
//      unlit (MeshBasicMaterial), the same geometry and materials for every drop; a close-up beside the HUD icon (SHOTS)
//   D. against master (the commit this branch started from, unpacked beside it), campaign and online:
//      - poi.js planFolk: plain villagers halved in every town (the first stays), every other role exactly as on master
//      - citykit.js Crowds: every town's walkers and idlers halved (ceil), overall about half of master's
//      - a town (Elaia) seen from the same spot on master and on the branch (SHOTS)
// Usage: PORT=<free port> node tests/dmg155_town.mjs [coin|town]   (serves the branch on PORT, master on PORT+1; several minutes)
// SHOTS=<dir> to keep the pictures (default: the scratchpad's dmg155 folder)
import { ok, tally, serve, browserUp, openGame, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import { execSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = +(process.env.PORT || 8957);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/dmg155';
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
await mkdir(SHOTS, { recursive: true });
const srv = await serve(ROOT, PORT), browser = await browserUp();
const allErr = [];

// ---------------------------------------------------------------- C: the coin
if (want('coin')) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, q: '&god=1', w: 960, h: 600 });
  allErr.push(...errors);
  const C = await page.evaluate(async () => {
    const g = __g, W = await import('/js/weapons.js'), p = g.player; document.getElementById('ui')?.style.setProperty('visibility', 'hidden');
    const a = W.makeItemModel('drachma'), b = W.makeItemModel('drachma'), meshes = (r) => { const o = []; r.traverse((m) => { if (m.isMesh && !m.userData.outline) o.push(m); }); return o; };
    const A = meshes(a), B = meshes(b), m = A[0], mats = Array.isArray(m?.material) ? m.material : [m?.material];
    const tex = mats[1]?.map; await new Promise((r) => setTimeout(r, 300));
    // drop three on the ground before her, between her and the camera
    __g.cam.zoom = .6; await new Promise((r) => setTimeout(r, 900));
    const cp = g.R.camera.position, fx = cp.x - p.pos.x, fz = cp.z - p.pos.z, fl = Math.hypot(fx, fz) || 1, ux = fx / fl, uz = fz / fl;
    for (const k of [-1, 0, 1]) g.dropLoot('drachma', 5, p.pos.x + ux * 1.6 + uz * k * .9, p.pos.z + uz * 1.6 - ux * k * .9, false);
    for (const l of g.pickups) if (l.id === 'drachma') { l.pos.set(l.pos.x, l.pos.y, l.pos.z); l.update = function (dt) { this.t += dt; if (this.model) { const c = g.R.camera.position; this.model.position.y = .35; this.model.rotation.y = Math.atan2(c.x - this.pos.x, c.z - this.pos.z); } return true; }; } // (held still, face to the camera, not drawn in)
    window.__coinAt = { x: p.pos.x + ux * 1.6, y: p.pos.y + .5, z: p.pos.z + uz * 1.6 };
    return {
      one: A.length === 1, type: m?.geometry?.type, basic: mats.every((x) => x.isMeshBasicMaterial), map: !!tex, faces: mats[1] === mats[2] && !!mats[1]?.map,
      rim: '#' + mats[0]?.color?.getHexString(), shared: B[0].geometry === m.geometry && B[0].material === m.material, lean: +(m.rotation.x - Math.PI / 2).toFixed(3),
      icon: W.EXTRA_ICONS.drachma(), drops: g.pickups.filter((l) => l.id === 'drachma').length,
    };
  });
  ok('C: one coin (a single mesh), a cylinder', C.one && C.type === 'CylinderGeometry', C);
  ok('C: unlit (MeshBasicMaterial), the icon\'s picture on both faces', C.basic && C.map && C.faces, C);
  ok('C: a dark-gold rim', /^#[89a][0-9a-f]{5}$/.test(C.rim) && C.rim !== '#ffffff', C.rim);
  ok('C: leaning back a little (10-30 degrees)', C.lean < -.17 && C.lean > -.53, C.lean);
  ok('C: every drop shares one geometry and one set of materials', C.shared);
  ok('C: three drops on the ground', C.drops >= 3, C.drops);
  // the close-up: the camera low over the coins, then the HUD icon beside them
  await sleep(1500);
  const clip = await page.evaluate(() => { const g = __g, c = window.__coinAt, V = g.player.pos.clone().set(c.x, c.y, c.z); V.project(g.R.camera); return { x: (V.x + 1) / 2 * innerWidth, y: (1 - V.y) / 2 * innerHeight }; });
  const w = 300, h = 160, cx = Math.max(0, Math.min(960 - w, clip.x - w / 2)), cy = Math.max(0, Math.min(600 - h, clip.y - h / 2));
  const drop = await page.screenshot({ clip: { x: cx, y: cy, width: w, height: h } });
  await ctx.close();
  const sheet = await browser.newPage({ viewport: { width: 760, height: 360 } });
  await sheet.setContent(`<body style="margin:0;background:#15110d;color:#e8dcc0;font:14px sans-serif;display:flex;gap:24px;padding:18px">
    <div><div>the icon (HUD / satchel), x5</div><img src="${C.icon}" style="width:160px;image-rendering:pixelated;margin-top:12px"></div>
    <div><div>dropped drachmas, in the game, x2</div><img src="data:image/png;base64,${drop.toString('base64')}" style="width:${w * 2 - 60}px;image-rendering:pixelated;margin-top:12px"></div></body>`);
  await writeFile(path.join(SHOTS, 'dmg155_drachma.png'), await sheet.screenshot()); await sheet.close();
  console.log('      shot', path.join(SHOTS, 'dmg155_drachma.png'));
}

// ---------------------------------------------------------------- D: the towns
const count = (page) => page.evaluate(() => {
  const g = __g, towns = {}, crowd = {};
  for (const S of g.poiTowns) { const r = {}; for (const f of S.folk) r[f.role] = (r[f.role] || 0) + 1; towns[S.id] = r; }
  for (const T of g.poiCrowds.towns) crowd[T.id] = { n: T.n, idle: T.idle.length };
  return { towns, crowd, mode: new URL(location.href).searchParams.get('mode') };
});
// the same view of Elaia's square: the people on screen (townsfolk near, crowd figures drawn)
const view = async (page, file) => {
  await page.evaluate(() => { const g = __g; for (const e of g.enemies || []) e.dead = true; document.getElementById('ui')?.style.setProperty('visibility', 'hidden'); });
  await page.waitForFunction(() => { const g = __g; g._t155 ??= g.time; return g.time - g._t155 > 8; }, null, { timeout: 900000, polling: 1000 }); // (8 s of the game's own time: under a loaded CPU a frame can take seconds)
  const n = await page.evaluate(() => { const g = __g; let tf = 0; for (const v of g.villagers?.values?.() || []) if (!v.hidden && Math.hypot(v.pos.x - g.player.pos.x, v.pos.z - g.player.pos.z) < 40) tf++;
    let cr = 0; for (const T of g.poiCrowds.towns) if (T.set) for (const f of T.set.folk) if (Math.hypot(f.x - g.player.pos.x, f.z - g.player.pos.z) < 40) cr++; return { townsfolk: tf, crowd: cr }; });
  if (file) await writeFile(file, await page.screenshot({ type: 'jpeg', quality: 75 }));
  return n;
};
if (want('town')) {
  const base = execSync(`git -C "${ROOT}" merge-base HEAD master`).toString().trim(), dir = await masterTree(base, `/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/dmg155/master_${base.slice(0, 8)}`);
  const msrv = await serve(dir, PORT + 1);
  const R = {};
  for (const mode of ['campaign', 'online']) {
    for (const [side, port] of [['master', PORT + 1], ['branch', PORT]]) {
      const o = await openGame(browser, port, { mode, lvl: 40, q: '&hour=11&god=1', w: 960, h: 540 });
      allErr.push(...o.errors.map((e) => side + ' ' + mode + ': ' + e));
      R[mode + side] = await count(o.page);
      if (mode === 'campaign') R[mode + side].near = await view(o.page, path.join(SHOTS, `dmg155_town_${side}.jpg`));
      await o.ctx.close();
    }
    const M = R[mode + 'master'], B = R[mode + 'branch'], vill = [], other = [];
    for (const id of Object.keys(M.towns)) {
      const m = M.towns[id].villager || 0, b = B.towns[id]?.villager || 0;
      if (b !== Math.ceil(m / 2)) vill.push([id, m, b]);
      for (const role of new Set([...Object.keys(M.towns[id]), ...Object.keys(B.towns[id] || {})])) if (role !== 'villager' && (M.towns[id][role] || 0) !== (B.towns[id]?.[role] || 0)) other.push([id, role, M.towns[id][role] || 0, B.towns[id]?.[role] || 0]);
    }
    const sv = (X) => Object.values(X.towns).reduce((a, c) => a + (c.villager || 0), 0);
    ok(`D ${mode}: the page is ${mode}`, B.mode === mode && M.mode === mode, [M.mode, B.mode]);
    ok(`D ${mode}: plain villagers halved in every town (the first stays)`, vill.length === 0 && Object.keys(M.towns).length > 5, vill.slice(0, 6));
    ok(`D ${mode}: every role with a function exactly as on master`, other.length === 0, other.slice(0, 6));
    let mw = 0, bw = 0, mi = 0, bi = 0; const cw = [];
    for (const id of Object.keys(M.crowd)) if (B.crowd[id]) { mw += M.crowd[id].n; bw += B.crowd[id].n; mi += M.crowd[id].idle; bi += B.crowd[id].idle; if (B.crowd[id].n !== Math.ceil(M.crowd[id].n / 2)) cw.push([id, M.crowd[id].n, B.crowd[id].n]); }
    ok(`D ${mode}: every town's crowd walkers halved`, cw.length === 0 && mw > 0, cw.slice(0, 6));
    ok(`D ${mode}: the crowd's idlers about half of master's`, bi >= mi * .42 && bi <= mi * .58, { master: mi, branch: bi });
    console.log(`      ${mode}: villagers ${sv(M)} -> ${sv(B)}, crowd walkers ${mw} -> ${bw}, idlers ${mi} -> ${bi}`, mode === 'campaign' ? `| near Elaia's square: master ${JSON.stringify(M.near)}, branch ${JSON.stringify(B.near)}` : '');
  }
  msrv.close();
  const img = async (f) => 'data:image/jpeg;base64,' + (await (await import('node:fs/promises')).readFile(f)).toString('base64');
  const sheet = await browser.newPage({ viewport: { width: 980, height: 330 } }), nb = R.campaignmaster.near, na = R.campaignbranch.near;
  await sheet.setContent(`<body style="margin:0;background:#15110d;color:#e8dcc0;font:14px sans-serif;display:flex;gap:20px;padding:14px">
    <div><div>before (master): ${nb.townsfolk} townsfolk + ${nb.crowd} crowd within 40 m</div><img src="${await img(path.join(SHOTS, 'dmg155_town_master.jpg'))}" style="width:470px;margin-top:8px"></div>
    <div><div>after: ${na.townsfolk} townsfolk + ${na.crowd} crowd within 40 m</div><img src="${await img(path.join(SHOTS, 'dmg155_town_branch.jpg'))}" style="width:470px;margin-top:8px"></div></body>`);
  await writeFile(path.join(SHOTS, 'dmg155_town.jpg'), await sheet.screenshot({ type: 'jpeg', quality: 80 })); await sheet.close();
  console.log('      shot', path.join(SHOTS, 'dmg155_town.jpg'));
}
ok('no page errors', allErr.length === 0, allErr.slice(0, 3));
await browser.close(); srv.close();
const T = tally(); console.log(`\n${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
