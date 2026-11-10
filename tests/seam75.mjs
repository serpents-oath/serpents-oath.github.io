// Round 75 (Roy): "If you zoom out on the big map, you'll see that the water around and the map's water don't connect nicely;
// you can still see that they're separate." The world map's surround (mapsurround.js) met the map's own open sea with wave
// lines, flecks and streaks at full strength right at the edge (the map's open sea is plain), stripes of a shallow border cell's
// colour cut square at the edge, and no pixel grain (the map's sea has one): a visible diamond round the map.
//   PORT=9740 node tests/seam75.mjs      (own static servers on PORT (branch) and PORT+1 (master), one Chromium)
//   SHOTS=/mnt/project-files/serpents-oath/water-seam  -> before.png (master) and after.png (branch), same spot and zoom
// Master = merge-base with master, unpacked once into the scratchpad (deleted at the end unless KEEP_MASTER=1).
// Measured on a screenshot of the map at the fit zoom and at the max zoom-out (markers hidden), along the map's four edges:
// at each point where both sides are open sea (the map's side has no coast and no wave lines within the patches), the mean
// colour and the grain (std dev) of a 9x9 patch just outside the edge vs one just inside. The same is measured between two
// patches both inside the map (the control: how much plain map sea differs from itself). Checks:
// - branch: the colour step and the grain step across the edge are within the control's (plus a small margin);
// - master: at least one of them is well over it (the test can fail);
// - the surround still exists and the map tests' other rules hold (tests/map_surround.mjs covers the boundary itself).
import { execSync } from 'node:child_process';
import { rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { serve, browserUp, openGame, ok, tally, ROOT, sleep, masterTree } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9740), SHOTS = process.env.SHOTS || '';
const base = execSync(`git -C "${ROOT}" merge-base HEAD master`).toString().trim();
const MDIR = `/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/seam75_master_${base.slice(0, 8)}`;
await masterTree(base, MDIR);
const srvB = await serve(ROOT, PORT), srvM = await serve(MDIR, PORT + 1), br = await browserUp();

// in the page: the screenshot (base64 png) decoded, and the edge statistics at the current view
const MEASURE = async (b64) => {
  const el = document.querySelector('#worldmap'), M = el._M, N = M.iw, MI = M.img.getContext('2d').getImageData(0, 0, N, N).data;
  const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
  const x = cv.getContext('2d'); x.drawImage(bmp, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data, W = cv.width;
  const vr = M.view.getBoundingClientRect();
  const patch = (px, py) => { // mean colour and std dev of a 9x9 patch at screen px
    const s = [0, 0, 0], s2 = [0, 0, 0]; let n = 0;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const k = ((Math.round(py) + j) * W + Math.round(px) + i) * 4; for (let q = 0; q < 3; q++) { s[q] += D[k + q]; s2[q] += D[k + q] * D[k + q]; } n++; }
    const m = s.map((v) => v / n), sd = s2.reduce((a, v, q) => a + Math.sqrt(Math.max(0, v / n - m[q] * m[q])), 0) / 3;
    return { m, sd };
  };
  const plainSea = (u, v) => { // the map's own pixels round (u, v) (+-6 px): plain deep sea (maps.js SEA_DP with its grain), no shallows or wave lines
    const i0 = Math.floor(u * N), j0 = Math.floor(v * N);
    for (let j = j0 - 6; j <= j0 + 6; j++) for (let i = i0 - 6; i <= i0 + 6; i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue; const k = (j * N + i) * 4;
      if (Math.abs(MI[k] - 61) > 8 || Math.abs(MI[k + 1] - 111) > 8 || Math.abs(MI[k + 2] - 136) > 8) return false;
    }
    return true;
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const acc = { edge: { c: 0, t: 0, n: 0 }, ctl: { c: 0, t: 0, n: 0 } };
  const sides = [[(t) => [t, 0], [0, -1]], [(t) => [t, 1], [0, 1]], [(t) => [0, t], [-1, 0]], [(t) => [1, t], [1, 0]]];
  for (const [f, nrm] of sides) for (let t = .01; t < .99; t += .004) {
    const [u, v] = f(t), e = M.at(u, v), o = M.at(u + nrm[0] * .01, v + nrm[1] * .01), L = Math.hypot(o[0] - e[0], o[1] - e[1]), n = [(o[0] - e[0]) / L, (o[1] - e[1]) / L];
    const sp = (d) => [vr.left + e[0] + n[0] * d, vr.top + e[1] + n[1] * d];
    const pts = [sp(7), sp(-7), sp(-23)];
    if (pts.some(([px, py]) => px < vr.left + 24 || py < vr.top + 24 || px > vr.right - 24 || py > vr.bottom - 24)) continue;
    // the map side: plain sea under both inner patches (map px per screen px = 1 / (M.s))
    const k = 1 / (M.s * N), uvIn = (d) => [u - nrm[0] * d * k, v - nrm[1] * d * k];
    if (!plainSea(...uvIn(7)) || !plainSea(...uvIn(23))) continue;
    const pO = patch(...pts[0]), pI = patch(...pts[1]), pC = patch(...pts[2]);
    if (pO.m[2] - pO.m[0] < 12) continue; // the surround's side must be sea too
    acc.edge.c += dist(pO.m, pI.m); acc.edge.t += Math.abs(pO.sd - pI.sd); acc.edge.n++;
    acc.ctl.c += dist(pC.m, pI.m); acc.ctl.t += Math.abs(pC.sd - pI.sd); acc.ctl.n++;
  }
  const r = (a) => ({ colour: +(a.c / Math.max(1, a.n)).toFixed(2), grain: +(a.t / Math.max(1, a.n)).toFixed(2), n: a.n });
  return { edge: r(acc.edge), control: r(acc.ctl) };
};

async function run(port, label) {
  const { page, ctx, errors } = await openGame(br, port, { mode: 'campaign', lvl: 40, w: 1280, h: 720, label });
  await page.evaluate(() => { __g.map.startBuilding(); });
  await page.waitForFunction(() => __g.map.done, null, { timeout: 270000, polling: 1000 });
  await page.evaluate(() => { __g.map.open(); });
  await page.waitForFunction(() => document.querySelector('#worldmap .mapview.surr'), null, { timeout: 60000, polling: 500 });
  await page.addStyleTag({ content: '.mapmarks,.mapleads,.nextban,.nextptr,.mappop{display:none!important}' });
  const out = {};
  for (const [name, k] of [['fit', 1], ['max-out', 0]]) {
    await page.evaluate((k) => { const M = document.querySelector('#worldmap')._M; M.s = k ? M.minS * k : M.zmin; M.ox = 0; M.oy = 0; M.clampView(); M.apply(); }, k);
    await sleep(500);
    const png = await page.screenshot();
    out[name] = await page.evaluate(MEASURE, png.toString('base64'));
    if (SHOTS && name === 'fit') { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, label === 'branch' ? 'after.png' : 'before.png') }); }
  }
  await ctx.close();
  return { out, errors };
}

try {
  const B = await run(PORT, 'branch'), Mm = await run(PORT + 1, 'master');
  for (const z of ['fit', 'max-out']) {
    const b = B.out[z], m = Mm.out[z];
    console.log(`      ${z}: branch edge ${JSON.stringify(b.edge)} control ${JSON.stringify(b.control)} | master edge ${JSON.stringify(m.edge)} control ${JSON.stringify(m.control)}`);
    ok(`${z}: enough open-sea points along the edges were measured`, b.edge.n >= 40 && m.edge.n >= 40, { branch: b.edge.n, master: m.edge.n });
    ok(`${z}: branch: the colour step across the map's edge is no bigger than plain map sea's own (+2)`, b.edge.colour <= b.control.colour + 2, b);
    ok(`${z}: branch: the grain step across the map's edge is no bigger than plain map sea's own (+1)`, b.edge.grain <= b.control.grain + 1, b);
    ok(`${z}: master shows the seam (colour or grain step well over its control)`, m.edge.colour > m.control.colour + 2 || m.edge.grain > m.control.grain + 1.5, m);
    ok(`${z}: the seam is smaller on the branch than on master`, b.edge.colour + b.edge.grain * 2 < m.edge.colour + m.edge.grain * 2, { branch: b.edge, master: m.edge });
  }
  ok('no page errors (branch)', !B.errors.length, B.errors.slice(0, 2));
} finally {
  await br.close(); srvB.close(); srvM.close();
  if (!process.env.KEEP_MASTER) await rm(MDIR, { recursive: true, force: true });
}
const { pass, fail } = tally();
console.log(`SEAM75: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
