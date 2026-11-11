// perf86 (Roy 11.11: "no need to load map parts more than ~10 seconds of travel away; load them on the fly, per character"):
// reach.js + chunks.js keep radius. A synthetic walk (her position stepped by hand, the chunk manager driven directly, every
// wanted chunk built at once) along a straight road, at a walk and at a gallop, with and without the reach (REACH.on):
//  - her reach follows her pace (10 s of it, never under her walk; a teleport is not travel)
//  - on foot fewer chunks stay loaded behind her than the old fixed margin kept
//  - nothing the camera can still see is dropped: no chunk within the draw distance or seeR (fog.far + camera) goes
//  - the minimap still draws
//   PORT=9857 node tests/perf_reach.mjs
import { ok, tally, ROOT, sleep, serve } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9857);
const { chromium } = await import(process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs');
const srv = await serve(process.env.TREE || ROOT, PORT), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&mouse=0&gfx=high&fullres&god=1&lvl=20&story=ch1&done=c1_card&place=athenai&hour=11&dx=260&dz=40`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await sleep(1500);
await page.evaluate(() => { __g.paused = true; }); // (the loop draws only: the chunks are driven by hand below)

const walk = (speed, on) => page.evaluate(async ({ speed, on }) => {
  const g = __g, RE = await import('/js/reach.js'), C = g.world.chunks, dt = .1, x0 = g.player.pos.x, z = g.player.pos.z;
  RE.REACH.on = on;
  let x = x0, maxN = 0, seen, bad = 0; const reach = [];
  for (let i = 0; i < 26; i++) { RE.reachTick({ x, z }, dt); x += speed * dt; } // her pace settles
  for (let i = 0; i < 40; i++) {
    for (let k = 0; k < 10; k++) { x += speed * dt; RE.reachTick({ x, z }, dt); } // a second of travel
    const prev = new Map([...C.chunks].map(([k, ch]) => [k, ch]));
    C.seeR = (g.scene.fog?.far || 0) + 20 + 8; C.update(x, z, 0, true);
    maxN = Math.max(maxN, C.chunks.size); reach.push(Math.round(RE.reachR()));
    // no chunk the camera could still see (its nearest point within max(draw distance, seeR) of her) was dropped
    const lim = Math.max(C.loadR, C.seeR);
    for (const [k, ch] of prev) if (!C.chunks.has(k)) { const d = Math.max(0, Math.hypot(ch.x0 + 32 - x, ch.z0 + 32 - z) - 64 * .71); if (d < lim) bad++; }
  }
  const n = C.chunks.size; seen = [...C.chunks.values()].map((ch) => Math.round(Math.hypot(ch.x0 + 32 - x, ch.z0 + 32 - z)));
  RE.REACH.on = true;
  return { n, maxN, far: Math.max(...seen), bad, reach: reach.slice(-1)[0], keepR: Math.round(C.keepR), walked: Math.round(x - x0) };
}, { speed, on });

const footOld = await walk(5.94, false); console.log('on foot, old margin', JSON.stringify(footOld));
const footNew = await walk(5.94, true); console.log('on foot, reach     ', JSON.stringify(footNew));
const ride = await walk(16, true); console.log('galloping, reach   ', JSON.stringify(ride));
const tp = await page.evaluate(async () => { const RE = await import('/js/reach.js'); RE.reachTick({ x: 0, z: 0 }, .1); RE.reachTick({ x: 5000, z: 0 }, .1); return Math.round(RE.reachR()); });
ok('reach on foot is 10 s of her walk (~59 m)', footNew.reach >= 55 && footNew.reach <= 65, footNew.reach);
ok('reach at a gallop follows the pace (~160 m)', ride.reach >= 150 && ride.reach <= 170, ride.reach);
ok('a teleport is not travel (reach stays near the walk)', tp < 200, tp);
ok('on foot: fewer chunks kept than the old fixed margin', footNew.n < footOld.n && footNew.far < footOld.far, { old: footOld.n, now: footNew.n, oldFar: footOld.far, nowFar: footNew.far });
ok('galloping: chunks kept out to 10 s of the ride', ride.keepR >= ride.reach, ride);
ok('no chunk within the draw distance or what the camera sees through the haze was dropped', !footNew.bad && !ride.bad && !footOld.bad, [footOld.bad, footNew.bad, ride.bad]);
const mm = await page.evaluate(() => { const P = __g.player; __g.map.drawMinimap(P.pos, P.facing, null); return { pins: __g.ui.minimapPins?.().w || 0 }; });
ok('the minimap still draws', mm.pins > 0, mm);
ok('no page errors', !errors.length, errors.slice(0, 2));
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
