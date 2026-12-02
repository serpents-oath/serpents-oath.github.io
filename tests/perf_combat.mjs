// perf86 (Roy 11.11: "when there's COMBAT the FPS really drops, it must be fixed"): the combat infrastructure changes, checked
// for cost AND for look (RULE ZERO: nothing may look different).
//  a. a monster's white hit blink draws its merged meshes in the blink's material (rigbatch.js flashOn), not part by part:
//     draw calls during a blink of 8 monsters, and the frame's pixels the same as the old part-by-part blink (?norbflash path,
//     FLASHB.on = false) up to the noise of two identical frames
//  b. a monster's windup glint flickering re-merges nothing (rigbatch.js sync: a leaf that is not a mesh)
//  (perf158: opt145=0, the sun's shadow map every frame, so that frame to frame compares like with like; hires=0, the old
//  grid: at the screen's own pixels with MSAA the merged and the part-by-part blink differ on ~0.3% of the pixels, all on
//  the rigs' antialiased edges)
//   PORT=9854 node tests/perf_combat.mjs
import { ok, tally, ROOT, sleep, serve } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9854);
const { chromium } = await import(process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs');
const srv = await serve(process.env.TREE || ROOT, PORT), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&mouse=0&gfx=high&fullres&god=1&lvl=40&story=ch2&place=larisa&dx=160&dz=160&hour=10&opt145=0&hires=0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await sleep(1500);

// eight monsters in view, until every one of them is merged (then the game is stopped: nothing moves between the frames compared)
await page.evaluate(() => {
  const g = __g, P = g.player.pos, c = g.R.camera, f = { x: P.x - c.position.x, z: P.z - c.position.z }, L = Math.hypot(f.x, f.z); f.x /= L; f.z /= L;
  if (g.spawner) g.spawner.update = () => {};
  for (const e of g.enemies) e.dead = true; g.enemies.length = 0;
  const kinds = ['wolf', 'boar', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur'];
  window.__mobs = kinds.map((k, i) => { const s = (i % 4 - 1.5) * 2.6, d = 4 + Math.floor(i / 4) * 3; const e = g.spawnEnemy(k, P.x + f.x * d - f.z * s, P.z + f.z * d + f.x * s, { level: 30, spawnFx: false }); return e; });
});
await page.waitForFunction(() => __mobs.every((e) => e.rig.root.userData.rb?.ready && e.rig.root.userData.rb.proxies.length), null, { timeout: 900000, polling: 500 });
await sleep(800);
console.log('all eight merged');
// the game stopped (nothing moves between the frames compared); a frame drawn on demand, its draw calls and its pixels
await page.evaluate(() => { __g.paused = true; });
await sleep(600);
// perfmd166 (coordinator 16.11: this check was flaky, two "identical" frames differed by up to ~4,300 pixels): the frame is
// read straight from the drawing buffer right after it is drawn, with the clock held (performance.now / Date.now stubbed
// while drawing: water, flags and effects that run by the clock stand still) and the sun's shadow map drawn for it; the
// screenshot used before caught whichever frame the (paused) game loop drew next. Frames are kept in the page and
// compared there.
const frame = async (flash, label) => page.evaluate(async ([flash, label]) => {
  const g = __g, RB = await import('/js/rigbatch.js'), ren = g.R.renderer, info = ren.info, gl = ren.getContext(), pn = performance.now, dn = Date.now; RB.FLASHB.on = flash;
  let calls = 0;
  performance.now = () => 123456.5; Date.now = () => 1.7e12;
  try { ren.shadowMap.needsUpdate = true; g.R.render(g.scene); info.autoReset = false; info.reset(); ren.shadowMap.needsUpdate = true; g.R.render(g.scene); calls = info.render.calls; }
  finally { performance.now = pn; Date.now = dn; info.autoReset = true; }
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  (window.__F ||= {})[label] = px; return { calls, label, area: w * h };
}, [flash, label]);
const blink = (on) => page.evaluate((on) => {
  // what entities.js Enemy.damage does for the blink (and restoreMats undoes): every part's material the one white
  const W = window.__WHITE ||= new window.__T.MeshBasicMaterial({ color: '#ffffff' });
  for (const e of __mobs) { if (on) { for (const [m] of e.mats) m.material = W; e.rig.root.userData.rbPause = true; } else e.restoreMats(); }
}, on);
await page.evaluate(async () => { window.__T = await import('/js/three.module.min.js'); });
const diff = async (a, b) => page.evaluate(([a, b]) => {
  const da = window.__F[a], db = window.__F[b];
  let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
  return n;
}, [a.label, b.label]);

// (after a change, the paused loop is let run some frames first: a blinking rig leaves the pools and its merge settles over
// the next frames; the readings then come from a world that no longer changes between them)
const settle = () => page.evaluate(() => new Promise((res) => { let k = 0; const f = () => (++k >= 20 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
const still = await frame(true, 'still');
await blink(true); await settle();
const oldA = await frame(false, 'oldA'), oldB = await frame(false, 'oldB'), now = await frame(true, 'now');
await blink(false); await settle();
const after = await frame(true, 'after');
const noise = await diff(oldA, oldB), d = await diff(oldA, now), white = await diff(still, now);
console.log(`draw calls: still ${still.calls}, blink old ${oldA.calls}, blink new ${now.calls}, after ${after.calls}; pixels differing: old vs old ${noise}, old vs new ${d}, blink vs still ${white}`);
ok('a. the blink is drawn (the frame changes when they blink)', white > 200, white);
ok('a. a blink of eight monsters costs far fewer draw calls than part by part', now.calls < oldA.calls - 8 * 30, { old: oldA.calls, now: now.calls });
// (perfmd166 item 2, rigbatch.js RBPOOL: still, the eight are drawn through the shared pools; a blinking rig leaves them and
// draws its own merged meshes, hull and shadow again, ~2-3 draws more a monster: allowed on top of the +-10)
ok('a. ...about what the merged rigs cost when still (+-10, plus up to 3 a blinking monster out of the pool)', now.calls - still.calls <= 10 + 8 * 3 && still.calls - now.calls <= 10, { still: still.calls, now: now.calls });
ok('a. the blink looks the same as before (pixels differing no more than between two identical frames + 0.1%)', d <= noise + now.area * .001, { noise, d });
ok('a. after the blink: back to the merged draw', Math.abs(after.calls - still.calls) <= 2, { still: still.calls, after: after.calls });
// b. a monster's windup glint (bestiary.js glint: a sprite shown and hidden many times a windup) no longer puts its whole rig
//    together again at every flicker (rigbatch.js: a leaf that is not a mesh holds no merged part); the glint still draws
const b = await page.evaluate(async () => {
  const g = __g, RB = await import('/js/rigbatch.js'), info = g.R.renderer.info, out = [];
  const e = __mobs.find((x) => x.rig.glints?.length); if (!e) return null;
  const s = e.rig.glints[0], b0 = RB.ST.builds;
  // (draws of the glint itself that three makes: perfmd166 fxrun.js may draw it in one call with the effects next to it)
  const ren = g.R.renderer, sd = [];
  for (let i = 0; i < 6; i++) { s.visible = i % 2 === 0; await new Promise((r) => requestAnimationFrame(() => r())); let n = 0; const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (c, sc, geo, mat, obj) { if (obj === s) n++; return rbd.apply(this, arguments); }; info.autoReset = false; info.reset(); try { g.R.render(g.scene); } finally { ren.renderBufferDirect = rbd; } out.push(info.render.calls); sd.push(n); info.autoReset = true; }
  s.visible = false; return { type: e.type, builds: RB.ST.builds - b0, calls: out, glintDraws: sd };
});
console.log('glint', JSON.stringify(b));
ok('b. a monster with a windup glint is in the fight', !!b, b);
if (b) {
  ok('b. six glint flickers: no rig merged again', b.builds === 0, b);
  ok('b. the glint draws when shown (drawn when shown, not when hidden)', b.glintDraws.every((n, i) => (i % 2 === 0 ? n >= 1 : n === 0)), { glintDraws: b.glintDraws, calls: b.calls });
}
// c. opt2811: her faint glow when hit (entities.js Player.flashBody) is drawn by her merged meshes in an emissive twin of their
//    material (rigbatch.js GLOWB), her merged parts keeping theirs: the same picture as her parts in the flash copies (the old
//    way, which re-merged her at every hit and after a few hits left her parts to draw by themselves), and no re-merge
const glow = (mode, I = .12) => page.evaluate(async ([mode, I]) => {
  const g = __g, root = g.player.rig.root, b = root.userData.rb, { pxTwin } = await import('/js/render.js');
  const C = window.__glowC ||= new Map(), list = window.__glowL ||= (() => { const L = []; root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.fx && !o.material?.transparent && !Array.isArray(o.material) && o.material.emissive) L.push([o, o.material]); }); return L; })();
  const fl = (m) => { let f = C.get(m); if (!f) { f = m.clone(); f.copy(m); f.emissive.set('#ffffff'); f.emissiveMap = null; f.onBeforeCompile = m.onBeforeCompile; f.customProgramCacheKey = m.customProgramCacheKey; C.set(m, f); } f.emissiveIntensity = I; return pxTwin(f); };
  root.userData.rbGlow = null;
  for (const [o, m] of list) o.material = mode === 'old' ? fl(m) : mode === 'new' && !(b?.ready && b.sources.has(o)) ? fl(m) : m;
  if (mode === 'new') root.userData.rbGlow = I;
  return { parts: list.length, merged: list.filter(([o]) => b?.sources?.has(o)).length };
}, [mode, I]);
const gOff = await frame(true, 'gOff');
const gi = await glow('old'); await settle();
const gOldA = await frame(true, 'gOldA'), gOldB = await frame(true, 'gOldB');
await glow('off'); await settle();
const builds0 = await page.evaluate(async () => (await import('/js/rigbatch.js')).ST.builds);
const gNew = await (async () => { await glow('new'); return frame(true, 'gNew'); })();
// ten glows on and off, a frame each, the new way: her merge is left as it is
const reb = await page.evaluate(async () => {
  const RB = await import('/js/rigbatch.js'), b0 = RB.ST.builds, root = __g.player.rig.root, ren = __g.R;
  for (let i = 0; i < 20; i++) { root.userData.rbGlow = i % 2 ? null : .12; ren.render(__g.scene); }
  root.userData.rbGlow = null; return RB.ST.builds - b0;
});
const builds1 = await page.evaluate(async () => (await import('/js/rigbatch.js')).ST.builds);
await glow('off'); await settle();
const gNoise = await diff(gOldA, gOldB), gd = await diff(gOldA, gNew), gShown = await diff(gOff, gNew);
console.log(`glow: parts ${gi.parts}, merged ${gi.merged}; draw calls off ${gOff.calls}, old ${gOldA.calls}, new ${gNew.calls}; pixels differing: old vs old ${gNoise}, old vs new ${gd}, glow vs none ${gShown}; merges during the new glow ${builds1 - builds0}, over ten glows ${reb}`);
ok('c. her glow is drawn (the frame changes)', gShown > 20, gShown);
ok('c. her glow looks the same as the flash copies (pixels differing no more than two identical frames + 0.1%)', gd <= gNoise + gNew.area * .001, { gNoise, gd });
// (the glow's first frame may merge once: her parts not merged change to the flash copies, as before; the merged ones never do)
ok('c. her glow re-merges nothing (ten glows on and off; at most one merge as it starts)', reb === 0 && builds1 - builds0 <= 1, { reb, builds: builds1 - builds0 });
ok('no page errors', !errors.length, errors.slice(0, 2));
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
