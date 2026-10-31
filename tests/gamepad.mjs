// The controller (js/gamepad.js, Roy 27.10), campaign and BETA ONLINE: a stand-in pad (navigator.getGamepads) walks her,
// strikes, opens and works the settings window and the satchel, and closes them again.
//   PORT=9481 node tests/gamepad.mjs [campaign|online]   (a static server serving this folder on PORT)
// Prints one line per check and "GAMEPAD: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9481);
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(() => {
    localStorage.setItem('so_pad', '1');
    const pad = window.__pad = { id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(() => { __g.godmode = true; });
  return { page, errors, ctx };
}
const frames = (page, n = 4) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const btn = (page, i, v) => page.evaluate(([i, v]) => { __pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; }, [i, v]);
async function tap(page, i) { await btn(page, i, true); await frames(page, 3); await btn(page, i, false); await frames(page, 3); }
const axes = (page, a) => page.evaluate((a) => { __pad.axes = a; }, a);
const state = (page) => page.evaluate(() => ({ pause: !!document.getElementById('pause'), inv: !!__g.ui?.invOpen, padnav: document.body.classList.contains('padnav'), act: document.activeElement?.dataset?.a || document.activeElement?.dataset?.tab || document.activeElement?.tagName, tab: document.querySelector('#pause .ptab[aria-selected="true"]')?.dataset.tab }));

async function run(tag, q) {
  const { page, errors, ctx } = await boot(q);
  const inp = () => page.evaluate(async () => { const { input } = await import('/js/input.js'); return { atk: input.attackHeld, blk: input.blockHeld, used: input.padUsed, stick: { ...input.padStick } }; });
  let s = await state(page);
  ok(`${tag}: in play the pad is not in a window`, !s.padnav && !s.pause, s);
  // walk
  const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  // (held for game time, not the wall clock: the first frames after boot can take seconds each on a busy machine, and 1.2 s held
  // then saw no frame at all, "moved 0", while the stick itself was read; up to 90 s of wall time, until she covered .5 m)
  await axes(page, [1, 0, 0, 0]); await sleep(1200);
  await page.waitForFunction((p0) => Math.hypot(__g.player.pos.x - p0.x, __g.player.pos.z - p0.z) > .5, p0, { timeout: 90000, polling: 150 }).catch(() => {});
  const p1 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  await axes(page, [0, 0, 0, 0]); await frames(page, 4);
  const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  ok(`${tag}: the left stick walks her`, moved > .5, { moved: +moved.toFixed(2) });
  // strike held, shield held
  await btn(page, 0, true); await frames(page, 3); const a1 = await inp();
  await btn(page, 0, false); await frames(page, 3); const a2 = await inp();
  ok(`${tag}: A holds the strike and lets go`, a1.atk && !a2.atk && a1.used, { a1, a2 });
  await btn(page, 6, true); await frames(page, 3); const b1 = await inp();
  await btn(page, 6, false); await frames(page, 3); const b2 = await inp();
  ok(`${tag}: LT holds the shield`, b1.blk && !b2.blk, { b1, b2 });
  // settings: Menu opens, the D-pad moves, RB changes tab, B closes
  await tap(page, 9); await sleep(300); s = await state(page);
  ok(`${tag}: Menu opens the settings window`, s.pause && s.padnav, s);
  const f0 = s.act; await tap(page, 12); s = await state(page);
  ok(`${tag}: the D-pad moves the focus`, s.act && s.act !== 'BODY' && s.act !== f0, { from: f0, to: s.act });
  const t0 = s.tab; await tap(page, 5); await sleep(150); s = await state(page);
  ok(`${tag}: RB moves to the next tab`, s.tab && s.tab !== t0, { from: t0, to: s.tab });
  await page.evaluate(() => document.querySelector('#pause .ptab[data-tab="controls"]').click()); await sleep(150);
  const padBtn = await page.evaluate(() => { const b = document.querySelector('#pause [data-a=pad]'); return b && { text: b.textContent, help: !document.querySelector('#pause .padhelp').hidden }; });
  ok(`${tag}: Settings > Controls has the controller switch, on`, padBtn && /On/.test(padBtn.text) && padBtn.help, padBtn);
  // A presses the focused button: focus the switch, A turns it off and on again
  await page.evaluate(() => document.querySelector('#pause [data-a=pad]').focus());
  await tap(page, 0); const off = await page.evaluate(() => document.querySelector('#pause [data-a=pad]').textContent);
  await page.evaluate(() => document.querySelector('#pause [data-a=pad]').click()); // (off: the pad no longer answers, so on again by hand)
  ok(`${tag}: A presses the focused button`, /Off/.test(off), off);
  await tap(page, 1); await sleep(300); s = await state(page);
  ok(`${tag}: B closes the settings window`, !s.pause, s);
  // satchel
  await tap(page, 8); await sleep(400); s = await state(page);
  ok(`${tag}: View opens the satchel`, s.inv, s);
  await tap(page, 1); await sleep(400); s = await state(page);
  ok(`${tag}: B closes the satchel`, !s.inv, s);
  // View held is a shift: View + Y the skills window, View + X the quest log (each closed by B); neither casts, uses or opens the satchel
  const chord = async (i) => { await btn(page, 8, true); await frames(page, 2); await btn(page, i, true); await frames(page, 3); await btn(page, i, false); await frames(page, 2); await btn(page, 8, false); await frames(page, 3); };
  const win = () => page.evaluate(() => ({ skills: !!__g.ui.skillsOpen, quests: !!__g.questLog?.isOpen, inv: !!__g.ui.invOpen, cast: __g.player.skillT >= 0 }));
  await chord(3); await page.waitForFunction(() => __g.ui.skillsOpen, null, { timeout: 30000, polling: 150 }).catch(() => {}); let w = await win();
  ok(`${tag}: View + Y opens the skills window (no skill cast, no satchel)`, w.skills && !w.inv && !w.cast, w);
  await tap(page, 1); await page.waitForFunction(() => !__g.ui.skillsOpen, null, { timeout: 30000, polling: 150 }).catch(() => {}); w = await win();
  ok(`${tag}: B closes the skills window`, !w.skills && !w.inv, w);
  await chord(2); await page.waitForFunction(() => __g.questLog?.isOpen, null, { timeout: 30000, polling: 150 }).catch(() => {}); w = await win();
  ok(`${tag}: View + X opens the quest log (no satchel)`, w.quests && !w.inv, w);
  await tap(page, 1); await page.waitForFunction(() => !__g.questLog?.isOpen, null, { timeout: 30000, polling: 150 }).catch(() => {}); w = await win();
  ok(`${tag}: B closes the quest log`, !w.quests && !w.inv, w);
  const help = await page.evaluate(async () => (await import('/js/gamepad.js')).PAD_HELP.en);
  ok(`${tag}: the controller help names both`, /View \+ Y skills window/.test(help) && /View \+ X quest log/.test(help), help);
  // after the windows she walks again
  const q0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  await axes(page, [0, 1, 0, 0]); await sleep(1000);
  await page.waitForFunction((q0) => Math.hypot(__g.player.pos.x - q0.x, __g.player.pos.z - q0.z) > .5, q0, { timeout: 90000, polling: 150 }).catch(() => {});
  await axes(page, [0, 0, 0, 0]);
  const q1 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  ok(`${tag}: she walks again after the windows`, Math.hypot(q1.x - q0.x, q1.z - q0.z) > .5);
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}
if (want('campaign')) await run('campaign', 'play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en');
if (want('online')) await run('online', 'play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11');
console.log(`GAMEPAD: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
