// Settings v2 (Roy 02.11): the home screen's Settings hold only the general settings (no key bindings: the control mode only),
// the general options are real (prefs.js: camera lock on by default, edge pan only when unlocked, the centre key, damage
// numbers, screen shake, the frame rate limit, the wheel's speed and way round), and Controls with the controller picked
// shows the controller drawn with a label on every control (paddiagram.js), in English and Hebrew.
//   PORT=9532 node tests/settings_v2.mjs [home|game]   (serves this folder on PORT itself)
//   SHOTS=<folder>  where the screenshots go (default: the scratchpad's settings-v2 folder)
// Prints one line per check and "SETTINGS_V2: n passed, m failed"; exits 1 on any failure.
import { mkdir } from 'node:fs/promises';
import { serve, ROOT } from './jobs_testkit.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9532);
const SHOTS = (process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/settings-v2').replace(/\/$/, '');
await mkdir(SHOTS, { recursive: true });
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const server = await serve(ROOT, PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function ctxOf(init) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  return { ctx, page, errors };
}
// the pause menu opens and closes on the game's next frame: wait for it (a fixed 400-500 ms was too short on a loaded machine)
const pauseOpen = async (page, open) => { try { await page.waitForFunction((o) => !!document.querySelector('#pause .ptab') === o, open, { timeout: 30000, polling: 50 }); } catch { /* the checks below say what is missing */ } };
const escPause = async (page, open) => { await page.keyboard.press('Escape'); await pauseOpen(page, open); await sleep(100); };
const tab = async (page, id) => { await page.evaluate((id) => document.querySelector(`#pause .ptab[data-tab="${id}"]`)?.click(), id); await sleep(250); };
// the picture: its labels, each label's box inside the drawing (nothing cut at either side), and every label's text
const diagram = (page) => page.evaluate(() => {
  const box = document.querySelector('#pause .padhelp'), svg = box?.querySelector('svg');
  if (!svg || box.hidden) return { shown: false };
  const vb = svg.viewBox.baseVal, labels = [...svg.querySelectorAll('.pd-label')];
  const out = labels.map((g) => { const b = g.getBBox(); return { c: g.dataset.c, text: [...g.querySelectorAll('.pd-main, .pd-sub')].map((x) => x.textContent).join(' | '), inside: b.x >= -1 && b.x + b.width <= vb.width + 1 }; });
  const r = svg.getBoundingClientRect();
  return { shown: true, n: labels.length, leads: svg.querySelectorAll('.pd-lead').length, labels: out, w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), fs: Math.round(parseFloat(getComputedStyle(svg.querySelector('.pd-main')).fontSize) * r.width / vb.width * 10) / 10 };
});

async function home(lang) {
  const { ctx, page, errors } = await ctxOf();
  await page.goto(`http://localhost:${PORT}/index.html?lang=${lang}&still=1&hour=11`, { timeout: 300000 });
  await page.waitForSelector('[data-a=settings]', { timeout: 300000 }); await sleep(1200);
  const P = await page.evaluate(async () => { const m = await import('/js/prefs.js'); return { lock: m.pref('camLock'), speed: m.pref('camSpeed'), shake: m.pref('shake'), dmg: m.pref('dmgNums'), cap: m.pref('fpsCap') }; });
  ok(`home ${lang}: a fresh player's camera is locked on the character (and the other defaults)`, P.lock === true && P.speed === 1 && P.shake && P.dmg && P.cap === 0, P);
  await page.click('[data-a=settings]'); await pauseOpen(page, true); await sleep(200);
  const s = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#pause .ptab')].map((b) => b.dataset.tab), home: document.getElementById('pause')?.classList.contains('homeset') }));
  ok(`home ${lang}: the settings have the general topics, Camera among them`, s.home && ['game', 'sound', 'display', 'camera', 'controls'].every((x) => s.tabs.includes(x)), s);
  await tab(page, 'controls');
  const c = await page.evaluate(() => ({ keys: !!document.querySelector('#pause [data-a=keys]'), pad: !!document.querySelector('#pause [data-a=pad]'), keyhelp: !!document.querySelector('#pause .keyhelp'), modes: [...document.querySelectorAll('#pause .ctlrow [data-ctl]')].map((b) => b.dataset.ctl), bindText: [...document.querySelectorAll('#ppane-controls button')].some((b) => /^(Key bindings|מקשים)$/.test(b.textContent.trim())) }));
  ok(`home ${lang}: Controls has no key bindings (no keys window, no key help, no second controller switch)`, !c.keys && !c.pad && !c.keyhelp && !c.bindText, c);
  ok(`home ${lang}: Controls has the control mode row (mouse, keyboard, controller)`, c.modes.join() === 'mouse,keyboard,pad', c.modes);
  let d = await diagram(page);
  ok(`home ${lang}: no controller picture while the mouse is picked`, !d.shown, d);
  const mk = await page.evaluate(async () => { const C = await import('/js/controls.js'); document.querySelector('#pause .ctlrow [data-ctl=keyboard]').click();
    const r = { mode: C.ctlMode(), marked: document.querySelector('#pause .ctlrow [aria-checked=true]')?.dataset.ctl, inuse: document.querySelector('#pause .ctlrow .inuse')?.dataset.ctl, save: !document.querySelector('#pause [data-ctlsave]').disabled,
      tiles: [...document.querySelectorAll('#pause .ctlrow .ctltile')].map((b) => { const i = b.querySelector('.ti').getBoundingClientRect(), x = b.querySelector('.tx').getBoundingClientRect(), r = b.getBoundingClientRect(); return { above: i.bottom <= x.top + 1, mid: Math.abs((i.left + i.right) / 2 - (r.left + r.right) / 2) < 2 && Math.abs((x.left + x.right) / 2 - (r.left + r.right) / 2) < 2, vmid: Math.abs((i.top - r.top) - (r.bottom - x.bottom)) < 14, w: r.width }; }) };
    document.querySelector('#pause [data-ctlsave]').click(); r.after = C.ctlMode(); r.saved = document.querySelector('#pause [data-ctlsave]').disabled; return r; });
  ok(`home ${lang}: (Roy 2.11) three rounded tiles side by side, icon above the words, both in the middle; a click only marks one, Save keeps it`, mk.tiles.length === 3 && mk.tiles.every((x) => x.above && x.mid && x.vmid && x.w > 150) && mk.mode === 'mouse' && mk.marked === 'keyboard' && mk.inuse === 'mouse' && mk.save && mk.after === 'keyboard' && mk.saved, mk);
  await page.evaluate(() => (document.querySelector('#pause .ctlrow [data-ctl=pad]').click(), document.querySelector('#pause [data-ctlsave]')?.click())); await sleep(300);
  d = await diagram(page);
  const byC = Object.fromEntries((d.labels || []).map((l) => [l.c, l.text]));
  ok(`home ${lang}: picking the controller draws it, a leader and a label for every control`, d.shown && d.n >= 13 && d.leads === d.n, { n: d.n, leads: d.leads });
  ok(`home ${lang}: every label fits inside the picture`, d.shown && d.labels.every((l) => l.inside && l.text.trim()), (d.labels || []).filter((l) => !l.inside));
  ok(`home ${lang}: the picture is large enough to read at 1280x720 and on screen`, d.w >= 600 && d.fs >= 13 && d.bottom <= 720, { w: d.w, fs: d.fs, bottom: d.bottom });
  if (lang === 'en') ok('home en: the labels say what the mapping does (A strike, B roll, LT shield, RT ultimate, View satchel, D-pad potions)',
    /Strike/.test(byC.A) && /charged/.test(byC.A) && /Roll/.test(byC.B) && /Shield/.test(byC.LT) && /Ultimate/.test(byC.RT) && /Satchel/.test(byC.VIEW) && /Skills window/.test(byC.VIEW) && /Health potion/.test(byC.DPAD) && /World map/.test(byC.RS), byC);
  if (lang === 'he') ok('home he: the labels are in Hebrew', /מכה/.test(byC.A) && /גלגול/.test(byC.B) && /מגן/.test(byC.LT), byC);
  await page.screenshot({ path: `${SHOTS}/home-controls-gamepad-${lang}.png` });
  await page.evaluate(() => (document.querySelector('#pause .ctlrow [data-ctl=mouse]').click(), document.querySelector('#pause [data-ctlsave]')?.click())); await sleep(250);
  d = await diagram(page); ok(`home ${lang}: back on the mouse, the picture goes`, !d.shown);
  await page.screenshot({ path: `${SHOTS}/home-controls-${lang}.png` });
  for (const id of ['camera', 'display', 'sound']) { await tab(page, id); await page.screenshot({ path: `${SHOTS}/home-${id}-${lang}.png` }); }
  // a picked control mode is kept, and the setting written goes to the store the game reads
  await tab(page, 'camera');
  await page.evaluate(() => document.querySelector('#pause [data-a=camlock]').click()); await sleep(100);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('so_prefs') || '{}'));
  ok(`home ${lang}: the camera lock switch is kept in this browser`, st.camLock === false, st);
  await page.evaluate(() => document.querySelector('#pause [data-a=camlock]').click());
  ok(`home ${lang}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

async function game(lang) {
  const { ctx, page, errors } = await ctxOf(() => { localStorage.setItem('so_ctl', 'mouse'); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=${lang}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(() => { __g.godmode = true; });
  const camOff = () => page.evaluate(() => { const g = __g, p = g.player.pos; return { look: Math.hypot(g.cam.look.x - p.x, g.cam.look.z - p.z), anchor: g.cam.anchor ? Math.hypot(g.cam.anchor.x - p.x, g.cam.anchor.z - p.z) : null, btn: !!document.querySelector('#camcentre:not([hidden])') }; });
  const gameWait = (s) => page.evaluate((s) => new Promise((r) => { const t0 = __g.time; const f = () => (__g.time - t0 >= s ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), s);
  // locked (the default): the mouse at the right edge moves nothing
  await page.mouse.move(640, 360); await page.mouse.move(1279, 360); await gameWait(1.2);
  let c = await camOff();
  ok(`game ${lang}: locked, the mouse at the screen edge does not move the camera`, c.anchor === null && c.look < 1.5 && !c.btn, c);
  // the settings: everything of the game's own is there
  await escPause(page, true);
  await tab(page, 'controls');
  const s = await page.evaluate(() => ({ keys: !!document.querySelector('#pause [data-a=keys]'), pad: !!document.querySelector('#pause [data-a=pad]'), keyhelp: !!document.querySelector('#pause .keyhelp:not([hidden])'), cam: !!document.querySelector('#pause [data-a=camlock]'), home: document.getElementById('pause').classList.contains('homeset') }));
  ok(`game ${lang}: the game's settings keep the key bindings, the controller switch and the key help`, !s.home && s.keys && s.pad && s.keyhelp && s.cam, s);
  await tab(page, 'camera');
  const lockTxt = await page.evaluate(() => document.querySelector('#pause [data-a=camlock]').getAttribute('aria-pressed'));
  ok(`game ${lang}: Camera says the lock is on`, lockTxt === 'true', lockTxt);
  await page.screenshot({ path: `${SHOTS}/game-camera-${lang}.png` });
  await page.evaluate(() => document.querySelector('#pause [data-a=camlock]').click()); await sleep(100);
  await page.screenshot({ path: `${SHOTS}/game-camera-unlocked-${lang}.png` });
  await tab(page, 'display'); await page.screenshot({ path: `${SHOTS}/game-display-${lang}.png` });
  await page.mouse.move(640, 360); await escPause(page, false);
  // unlocked: the mouse at the right edge pans the camera away from her; the HUD offers the way back
  await page.mouse.move(640, 360); await gameWait(.3);
  c = await camOff();
  ok(`game ${lang}: unlocked, the cursor in the middle leaves the camera on her`, c.anchor !== null && c.anchor < .5, c);
  await page.mouse.move(1279, 360); await gameWait(1.2); await page.mouse.move(640, 360);
  c = await camOff();
  const right = await page.evaluate(() => { const g = __g, p = g.player.pos, A = g.cam.anchor, y = g.cam.yawCur; return A ? (A.x - p.x) * Math.cos(y) - (A.z - p.z) * Math.sin(y) : 0; });
  ok(`game ${lang}: unlocked, the mouse at the right edge pans the camera to screen right`, c.anchor > 3 && right > 3, { ...c, right: +right.toFixed(2) });
  await gameWait(.5); c = await camOff();
  ok(`game ${lang}: the camera stays where it was panned, and the HUD shows "Centre camera"`, c.anchor > 3 && c.btn, c);
  await page.screenshot({ path: `${SHOTS}/game-panned-${lang}.png` });
  // the centre key (` by default) brings it back
  await page.keyboard.down('Backquote'); await gameWait(.2); await page.keyboard.up('Backquote'); await gameWait(.3);
  c = await camOff();
  ok(`game ${lang}: the Centre camera key (\`) brings it back onto her`, c.anchor !== null && c.anchor < .5, c);
  // the HUD button does too
  await page.mouse.move(1279, 360); await gameWait(.8); await page.mouse.move(640, 360); await gameWait(.2);
  await page.evaluate(() => document.querySelector('#camcentre').click()); await gameWait(.2);
  c = await camOff(); ok(`game ${lang}: the HUD's Centre camera button brings it back`, c.anchor !== null && c.anchor < .5, c);
  // locked again: it follows her again
  await page.mouse.move(1279, 360); await gameWait(.8); await page.mouse.move(640, 360);
  await page.evaluate(async () => { const m = await import('/js/prefs.js'); m.setPref('camLock', true); });
  await gameWait(1); c = await camOff();
  ok(`game ${lang}: locked again, the camera follows her again`, c.anchor === null && c.look < 1.5, c);
  // damage numbers
  const ft = (on) => page.evaluate(async (on) => { const m = await import('/js/prefs.js'); m.setPref('dmgNums', on); document.querySelectorAll('.ft').forEach((e) => e.remove()); const p = __g.player.pos; __g.floatAt(p, 123, 'dmg'); __g.floatAt(p, 45, 'hurt'); __g.floatAt(p, '+30 EXP', 'exp'); const r = [...document.querySelectorAll('.ft')].map((e) => e.textContent); m.setPref('dmgNums', true); return r; }, on);
  const fOn = await ft(true), fOff = await ft(false);
  ok(`game ${lang}: Damage numbers off hides blows' numbers but keeps EXP`, fOn.includes('123') && fOn.includes('45') && !fOff.includes('123') && !fOff.includes('45') && fOff.some((x) => /EXP/.test(x)), { fOn, fOff });
  // screen shake
  const sh = await page.evaluate(async () => { const m = await import('/js/prefs.js'); m.setPref('shake', false); __g.shake(1); __g.impact(1); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const r = { shake: __g.cam.shake, imp: !!__g.cam.imp }; m.setPref('shake', true); return r; });
  ok(`game ${lang}: Screen shake off: no shake, no jolt`, sh.shake === 0 && !sh.imp, sh);
  // the frame rate limit: the loop's gate, fed a fast screen's refreshes (headless Chromium draws too slowly to limit for real),
  // and the loop really skips: with a limit far under the page's own rate no frame is drawn between two due times
  const fr = await page.evaluate(async () => {
    const { frameDue } = await import('/js/prefs.js');
    const rate = (hz, cap) => { const st = { last: 0 }; let n = 0; for (let k = 1; k <= hz * 10; k++) if (frameDue(st, k * 1000 / hz, cap)) n++; return n / 10; };
    return { r144c60: rate(144, 60), r144c30: rate(144, 30), r60c60: rate(60, 60), r60c30: rate(60, 30), r60c0: rate(60, 0), r240c120: rate(240, 120) };
  });
  ok(`game ${lang}: the frame rate limit's gate draws at the limit (144 Hz -> 60 / 30, 60 Hz -> 60 / 30, none -> all)`, Math.abs(fr.r144c60 - 60) <= 1 && Math.abs(fr.r144c30 - 30) <= 1 && Math.abs(fr.r60c60 - 60) <= 1 && Math.abs(fr.r60c30 - 30) <= 1 && fr.r60c0 === 60 && Math.abs(fr.r240c120 - 120) <= 1, fr);
  const skip = await page.evaluate(async () => { const m = await import('/js/prefs.js'); m.setPref('fpsCap', 30); const t0 = __g.time; let n = 0; const u = { fn: () => { n++; return true; } }; __g.updaters.push(u); await new Promise((r) => setTimeout(r, 1500)); u.fn = () => false; m.setPref('fpsCap', 0); return { frames: n, ok: __g.time > t0 }; });
  ok(`game ${lang}: with a 30 FPS limit the game still runs`, skip.ok && skip.frames >= 1 && skip.frames <= 47, skip);
  // the wheel: speed and way round
  const wz = await page.evaluate(async () => { const m = await import('/js/prefs.js'); const { input } = await import('/js/input.js'); const g = __g, z0 = .7; const step = async (w) => { g.cam.zoom = z0; input.wheel = w; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return g.cam.zoom; };
    const plain = await step(1); m.setPref('zoomInvert', true); const inv = await step(1); m.setPref('zoomInvert', false); m.setPref('camSpeed', 2); const fast = await step(1); m.setPref('camSpeed', 1); return { plain, inv, fast }; });
  ok(`game ${lang}: the wheel follows Invert zoom and Camera speed`, wz.plain > .7 && wz.inv < .7 && wz.fast > wz.plain, wz);
  // the controller picture in the game's settings too
  await escPause(page, true); await tab(page, 'controls');
  await page.evaluate(() => (document.querySelector('#pause .ctlrow [data-ctl=pad]').click(), document.querySelector('#pause [data-ctlsave]')?.click())); await sleep(300);
  const d = await diagram(page);
  ok(`game ${lang}: the game's Controls draws the controller when it is picked`, d.shown && d.n >= 13 && d.labels.every((l) => l.inside), { n: d.n });
  await page.evaluate(() => document.querySelector('#ppane-controls .padhelp').scrollIntoView({ block: 'start' })); await sleep(150);
  await page.screenshot({ path: `${SHOTS}/game-controls-gamepad-${lang}.png` });
  await page.evaluate(() => (document.querySelector('#pause .ctlrow [data-ctl=mouse]').click(), document.querySelector('#pause [data-ctlsave]')?.click())); await sleep(200);
  await page.keyboard.press('Escape'); await sleep(300);
  ok(`game ${lang}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

if (want('home')) { await home('en'); await home('he'); }
if (want('game')) { await game('en'); await game('he'); }
console.log(`SETTINGS_V2: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
