// cores (Roy 29.10, "too heavy"): still things keep their matrices (js/freeze.js, chunks.js, overworld.js). In Athens and
// Elaia, after the towns have been watched and frozen: many nodes are frozen; every node in the scene (frozen or not) has
// the world matrix three would work out for it from scratch (nothing stale: frozen ones did not move, moving ones still
// follow); a frozen node moved by hand is handed back and lands where it was put within a few frames; no character
// rig is frozen; small still props far from the point of interest cast no shadow, near ones do; ?nofreeze freezes nothing.
//   PORT=9793 node tests/freeze.mjs        Prints "FREEZE: n passed, m failed"; exits 1 on a failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9793);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&gfx=high&god=1${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  return page;
}
const check = (page) => page.evaluate(async () => {
  const THREE = await import('/js/three.module.min.js'), g = __g, F = g.world.freezer, t0 = performance.now();
  // wait for the watch to end on what is built (frames are slow here)
  while (performance.now() - t0 < 120000 && F.recs.some((r) => !r.frozen)) await new Promise((r) => setTimeout(r, 500));
  await new Promise((r) => setTimeout(r, 3000));
  const st = F.stats(), M = new THREE.Matrix4(), out = { ...st, stale: [], checked: 0, rigFrozen: 0, chunkNodes: 0, chunkAuto: 0 };
  g.scene.updateMatrixWorld(); // (as the renderer does before it draws)
  g.scene.traverse((o) => {
    if (o === g.scene) return;
    M.compose(o.position, o.quaternion, o.scale); if (o.parent) M.premultiply(o.parent.matrixWorld);
    out.checked++;
    const a = M.elements, b = o.matrixWorld.elements; let d = 0; for (let k = 0; k < 16; k++) d = Math.max(d, Math.abs(a[k] - b[k]));
    if (d > 1e-4 && out.stale.length < 8 && o.matrixWorldAutoUpdate) out.stale.push([o.name || o.type, o.parent?.name || o.parent?.type, d.toFixed(4), o.matrixAutoUpdate]);
  });
  for (const r of F.recs) for (const i of r.frozen || []) { let a = r.nodes[i]; for (; a; a = a.parent) if (a.userData.rb) { out.rigFrozen++; break; } }
  // small still casters: off far from the point of interest, on near it
  const fp = g.cam.look; out.shadow = { small: 0, off: 0, wrong: 0 };
  for (const r of F.recs) for (const e of r.small || []) { out.shadow.small++; const d = Math.hypot(e.x - fp.x, e.z - fp.z); if (e.off) out.shadow.off++; if (e.off ? (d < 24 || e.o.castShadow) : (d > 26 || !e.o.castShadow)) out.shadow.wrong++; }
  for (const ch of g.world.chunks.chunks.values()) ch.group.traverse((o) => { out.chunkNodes++; if (o.matrixAutoUpdate) out.chunkAuto++; });
  // a frozen node moved by hand: handed back to three within a few frames, and drawn where it was put
  const r = F.recs.find((q) => q.frozen?.length), i = r?.frozen[0], o = r?.nodes[i];
  if (o) {
    o.position.y += 2;
    for (let k = 0; k < 12 && !o.matrixAutoUpdate; k++) await new Promise((res) => requestAnimationFrame(res));
    await new Promise((res) => requestAnimationFrame(res));
    M.compose(o.position, o.quaternion, o.scale).premultiply(o.parent.matrixWorld);
    out.moved = { back: o.matrixAutoUpdate, at: Math.abs(M.elements[13] - o.matrixWorld.elements[13]) < 1e-4 };
    o.position.y -= 2;
  }
  return out;
});
for (const [label, q] of [['athens', '&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16'], ['elaia', '&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11']]) {
  const page = await boot(q);
  const r = await check(page);
  ok(`${label}: still nodes of the sites and towns frozen (${r.frozen} of ${r.watched} watched, in ${r.roots} sites)`, r.frozen > 100 && r.frozen < r.watched, r);
  ok(`${label}: every node's world matrix is what three would work out from scratch (${r.checked} nodes)`, r.stale.length === 0, r.stale);
  ok(`${label}: the chunks keep their matrices (${r.chunkNodes} nodes)`, r.chunkNodes > 50 && r.chunkAuto === 0, { chunkNodes: r.chunkNodes, auto: r.chunkAuto });
  ok(`${label}: small still props cast no shadow past 24 m from the point of interest, and do nearer (${r.shadow.off} of ${r.shadow.small} off)`, r.shadow.small > 10 && r.shadow.off > 0 && r.shadow.wrong === 0, r.shadow);
  ok(`${label}: no character rig frozen`, r.rigFrozen === 0, r.rigFrozen);
  ok(`${label}: a frozen node moved by hand is handed back and drawn where it was put`, r.moved?.back && r.moved?.at, r.moved);
  ok(`${label}: no page errors`, !page.errors.length, page.errors.slice(0, 2));
  await page.context().close();
}
{
  const page = await boot('&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&nofreeze');
  const r = await page.evaluate(async () => { await new Promise((res) => setTimeout(res, 8000)); return __g.world.freezer.stats(); });
  ok('nofreeze: nothing frozen', r.frozen === 0 && r.roots === 0, r);
  await page.context().close();
}
await browser.close();
console.log(`FREEZE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
