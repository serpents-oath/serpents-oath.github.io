// The Seraph set's cost (Roy 2.11, bug #7: "lots of lag and low FPS"; the ADMIN wings are ~1,200 meshes): what the hero in
// the whole set costs the renderer once rigbatch.js has merged her, and that the wings still live.
//   * the 48 eyes on the six wings merge (no wing-eye white drawn by itself: their search runs on the wing's glow, not on the
//     white's own onBeforeRender, which kept each white out of the batch)
//   * the feathers' edge plates share their looks (PXFAM: dressed as feathers, not as steel cut to each feather's outline,
//     which gave every feather shape its own textured material, so its own draw call)
//   * her draws, view pass, batched: under a ceiling (373 before this fix, 244 after; the bare hero ~63)
//   * the eyes still search (their gaze pivots move from frame to frame) and the wings still flex
//   PORT=9641 node tests/seraph_draws.mjs     (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9641), CEIL = +(process.env.CEIL || 290);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&mode=online&lvl=40&story=ch2&place=elaia&hour=15&lang=en`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await sleep(3000);
const on = await page.evaluate(async () => { const S = await import('/js/online/staffrole.js'); S.setStaffRole('admin'); __g.staffDev = true; __g.staff.putOn(); return { back: __g.hero.gear.back, wings: __g.player.rig.wings?.length || 0 }; });
ok('the Seraph set is on (six-winged pair)', /^sa_staff_wings/.test(on.back || '') && on.wings === 2, on);
// batched: wait out rigbatch's watch of the new parts
await page.evaluate(async () => { const rb = await import('/js/rigbatch.js'), t0 = performance.now(); await new Promise((r) => setTimeout(r, 1500)); while (rb.rigBatchStats().watching && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 500)); });
await sleep(2000);
const S = await page.evaluate(async () => {
  const b = __g.player.rig.root.userData.rb, OBR = (await import('/js/three.module.min.js')).Object3D.prototype.onBeforeRender;
  let wing = null; __g.player.rig.root.traverse((o) => { if (!wing && /^gear:sa_staff_wings/.test(o.name)) wing = o; });
  const solo = []; wing?.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.rbProxy && !o.userData.fx && !b.sources.has(o) && o.visible) solo.push([o.geometry.type, o.onBeforeRender !== OBR]); });
  // her draws in one frame, view pass (perspective camera), batched
  const ren = __g.R.renderer, orig = ren.renderBufferDirect; let V = 0;
  ren.renderBufferDirect = function (cam, sc, geo, mat, obj) { for (let a = obj; a; a = a.parent) if (a === __g.player.rig.root) { if (!cam.isOrthographicCamera) V++; break; } return orig.apply(this, arguments); };
  await new Promise((r) => requestAnimationFrame(r)); V = 0; await new Promise((r) => requestAnimationFrame(r));
  ren.renderBufferDirect = orig;
  // the eyes' gaze pivots and the wings' flex, over a few frames
  const gaze = []; wing?.traverse((o) => { if (!o.isMesh && o.children.length === 6 && o.children.every((c) => c.isMesh && c.geometry.type === 'IcosahedronGeometry')) gaze.push(o); });
  const flex = []; wing?.traverse((o) => { if (o.userData.flex) flex.push(o); });
  const g0 = gaze.map((o) => o.position.x + o.position.z), f0 = flex.map((o) => o.rotation.y);
  await new Promise((r) => setTimeout(r, 2500));
  const gMoved = gaze.filter((o, i) => Math.abs(o.position.x + o.position.z - g0[i]) > 1e-5).length, fMoved = flex.filter((o, i) => Math.abs(o.rotation.y - f0[i]) > 1e-5).length;
  return { V, proxies: b.proxies.length, solo: solo.length, soloObr: solo.filter((s) => s[1]).length, eyes: gaze.length, gMoved, flex: flex.length, fMoved };
});
// (one hook stays by itself on purpose: the harness eye's white, eyeAt: one eye, one draw; the 49 before were it and the 48 wing eyes)
ok('the wings\' eye whites merge: at most the harness eye\'s white is drawn by itself with its own onBeforeRender (49 before)', S.soloObr <= 1, S);
ok('the wings leave next to nothing to draw by itself', S.solo <= 4, S);
ok(`her view-pass draws with the whole set stay under ${CEIL} (373 before the fix)`, S.V > 0 && S.V <= CEIL, S);
ok('48 eyes on the wings, and they still search (their gaze moves)', S.eyes === 48 && S.gMoved >= 24, S);
ok('the wings still flex on their own', S.flex === 6 && S.fMoved >= 3, S);
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`\nSERAPH DRAWS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
