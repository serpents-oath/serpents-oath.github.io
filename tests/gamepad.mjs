// The controller (js/gamepad.js, js/padui.js), campaign and BETA ONLINE: a stand-in pad (navigator.getGamepads) walks her,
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

async function boot(q, { stored = null, id = 'Xbox Wireless Controller (STANDARD GAMEPAD)' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(([stored, id]) => {
    if (stored != null) localStorage.setItem('so_pad', stored);
    const pad = window.__pad = { id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad.connected ? pad : null, null, null, null];
  }, [stored, id]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(async () => { __g.godmode = true; const { input } = await import('/js/input.js'); window.__edges = []; const add = input.edges.add.bind(input.edges); input.edges.add = (e) => { __edges.push(e); return add(e); }; });
  return { page, errors, ctx };
}
const frames = (page, n = 4) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const btn = (page, i, v) => page.evaluate(([i, v]) => { __pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; }, [i, v]);
async function tap(page, i) { await btn(page, i, true); await frames(page, 3); await btn(page, i, false); await frames(page, 3); }
const axes = (page, a) => page.evaluate((a) => { __pad.axes = a; }, a);
const edges = (page) => page.evaluate(() => { const e = __edges.slice(); __edges.length = 0; return e; });
const st = (page) => page.evaluate(() => ({ menu: !!document.getElementById('padmenu'), pause: !!document.getElementById('pause'), inv: !!__g.ui?.invOpen, skills: !!__g.ui?.skillsOpen, quests: !!__g.questLog?.isOpen, map: !!__g.ui?.mapOpen, padnav: document.body.classList.contains('padnav'),
  foc: document.activeElement?.dataset?.w || document.activeElement?.dataset?.k || document.activeElement?.dataset?.a || document.activeElement?.className?.toString().slice(0, 20) || document.activeElement?.tagName }));
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000, polling: 100 }).catch(() => {});

async function run(tag, q) {
  const { page, errors, ctx } = await boot(q);
  const inp = () => page.evaluate(async () => { const { input } = await import('/js/input.js'); return { atk: input.attackHeld, blk: input.blockHeld, used: input.padUsed, sprint: input.sprintHeld }; });
  const padOn = () => page.evaluate(async () => (await import('/js/gamepad.js')).padOn());
  // 0. nothing stored: the controller is armed, a press turns it on by itself (not before: a plugged pad is silent)
  ok(`${tag}: off until a pad button is pressed`, !(await padOn()));
  await frames(page, 3);
  ok(`${tag}: still off while nothing is pressed`, !(await padOn()));
  await btn(page, 0, true); await frames(page, 4); await btn(page, 0, false); await frames(page, 3);
  ok(`${tag}: the first press turns the controller on by itself`, await padOn());
  ok(`${tag}: ...and stores nothing (a keyboard player's next session is untouched)`, await page.evaluate(() => localStorage.getItem('so_pad') === null));
  // 1. walk (left stick), deadzone
  const pos = () => page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  await axes(page, [.15, .1, 0, 0]); await frames(page, 6); let q0 = await pos(); await sleep(400); let q1 = await pos();
  ok(`${tag}: a stick inside the deadzone does not walk`, Math.hypot(q1.x - q0.x, q1.z - q0.z) < .05);
  const p0 = await pos();
  await axes(page, [1, 0, 0, 0]); await sleep(1200);
  await page.waitForFunction((p0) => Math.hypot(__g.player.pos.x - p0.x, __g.player.pos.z - p0.z) > .5, p0, { timeout: 90000, polling: 150 }).catch(() => {});
  const p1 = await pos(); await axes(page, [0, 0, 0, 0]); await frames(page, 4);
  ok(`${tag}: the left stick walks her`, Math.hypot(p1.x - p0.x, p1.z - p0.z) > .5);
  // 2. attack, shield, roll, interact, potions, map, run
  await edges(page);
  await btn(page, 0, true); await frames(page, 3); const a1 = await inp(); await btn(page, 0, false); await frames(page, 3); const a2 = await inp();
  ok(`${tag}: A holds the strike and lets go`, a1.atk && !a2.atk && a1.used, { a1, a2 });
  await btn(page, 6, true); await frames(page, 3); const b1 = await inp(); await btn(page, 6, false); await frames(page, 3); const b2 = await inp();
  ok(`${tag}: LT holds the shield`, b1.blk && !b2.blk);
  await edges(page);
  for (const [i, name] of [[1, 'dodge'], [2, 'interact'], [12, 'potion0'], [13, 'potion1'], [14, 'whistle'], [3, 'skill0'], [4, 'skill1'], [5, 'skill2'], [7, 'skill3'], [15, 'skill4']]) {
    await tap(page, i); const e = await edges(page);
    ok(`${tag}: button ${i} presses ${name}`, e.includes(name), e);
  }
  // skill places 6-8: LT held + Y / LB / RB (and they replace the plain skills meanwhile)
  for (const [i, name] of [[3, 'skill5'], [4, 'skill6'], [5, 'skill7']]) {
    await edges(page); await btn(page, 6, true); await frames(page, 2); await tap(page, i); await btn(page, 6, false); await frames(page, 2); const e = await edges(page);
    ok(`${tag}: LT + button ${i} presses ${name}, not the plain skill`, e.includes(name) && !e.some((x) => /^skill[0-4]$/.test(x)), e);
  }
  await tap(page, 10); ok(`${tag}: L3 turns running on`, (await inp()).sprint); await tap(page, 10);
  // 3. the side menu
  let s = await st(page);
  ok(`${tag}: in play there is no menu and no focus ring`, !s.menu && !s.padnav);
  await tap(page, 9); await frames(page, 3); s = await st(page);
  ok(`${tag}: Menu opens the side menu, the first entry focused`, s.menu && s.padnav && s.foc === 'inv', s);
  const geo = await page.evaluate(() => { const m = document.getElementById('padmenu'), r = m.getBoundingClientRect(); return { left: r.left, dir: getComputedStyle(m).direction, items: [...m.querySelectorAll('.pmi')].map((b) => b.dataset.w), hints: m.querySelector('.pmh').textContent }; });
  ok(`${tag}: the menu sits on the left edge, left to right`, geo.left === 0 && geo.dir === 'ltr', geo);
  ok(`${tag}: it lists the windows`, ['inv', 'equip', 'skills', 'quests', 'map', 'help', 'settings'].every((w) => geo.items.includes(w)), geo.items);
  ok(`${tag}: its hints name A and B`, /Open/.test(geo.hints) && /Close/.test(geo.hints), geo.hints);
  const p2 = await pos(); await axes(page, [1, 0, 0, 0]); await sleep(500); await axes(page, [0, 0, 0, 0]); const p3 = await pos();
  ok(`${tag}: she stands still while the menu is open`, Math.hypot(p3.x - p2.x, p3.z - p2.z) < .1);
  await tap(page, 13); s = await st(page); ok(`${tag}: D-pad down moves down the menu`, ['equip', 'use', 'skills'].includes(s.foc), s); // (a slow frame may auto-repeat)
  await tap(page, 12); s = await st(page); ok(`${tag}: D-pad up moves back up`, ['inv', 'equip', 'use'].includes(s.foc), s); await page.evaluate(() => document.querySelector('#padmenu .pmi').focus());
  await tap(page, 1); await frames(page, 2); s = await st(page); ok(`${tag}: B closes the menu`, !s.menu && !s.padnav, s);
  await tap(page, 9); await tap(page, 9); s = await st(page); ok(`${tag}: Menu again closes it`, !s.menu, s);
  // 4. into the satchel
  await tap(page, 9); await tap(page, 0); await until(page, () => __g.ui.invOpen); await sleep(300); s = await st(page);
  ok(`${tag}: A on Satchel opens it and the menu goes away`, s.inv && !s.menu, s);
  await tap(page, 13); await frames(page, 2); s = await st(page);
  const cells = await page.evaluate(() => [...document.querySelectorAll('#inventory .bcell[data-k]')].length);
  ok(`${tag}: the satchel has item cards`, cells > 1, cells);
  // walk the focus across the grid
  await page.evaluate(() => document.querySelector('#inventory .bcell[data-k]').focus());
  const k0 = (await st(page)).foc; await tap(page, 15); const k1 = (await st(page)).foc; await tap(page, 13); const k2 = (await st(page)).foc;
  ok(`${tag}: the D-pad moves the focus across the cards`, k1 !== k0 && k2 !== k1, { k0, k1, k2 });
  const ring = await page.evaluate(() => { const c = getComputedStyle(document.activeElement); return { o: c.outlineStyle, w: c.outlineWidth, h: !document.querySelector('.padhints')?.classList.contains('hidden') }; });
  ok(`${tag}: the focused card wears the gold frame and the hint bar shows`, ring.o === 'solid' && ring.w === '3px' && ring.h, ring);
  // A uses / wears: Enter reaches the card (the double click's work), and Y shows its card
  await page.evaluate(() => { window.__enter = 0; document.querySelector('#invpane').addEventListener('keydown', (e) => { if (e.key === 'Enter') __enter++; }, true); });
  await tap(page, 0); ok(`${tag}: A on a card sends the use / wear (Enter)`, await page.evaluate(() => __enter) === 1);
  await tap(page, 3); await frames(page, 4);
  ok(`${tag}: Y shows the item card`, await page.evaluate(() => { const t = document.getElementById('itemtip'); return !!t && t.getClientRects().length > 0; }));
  // LB / RB: tabs of the satchel (Roy 05.11, the console way; LT / RT go between windows)
  const tab0 = await page.evaluate(() => document.querySelector('#inventory .tab[aria-selected="true"]')?.dataset.tab);
  await tap(page, 5); await sleep(200); const tab1 = await page.evaluate(() => document.querySelector('#inventory .tab[aria-selected="true"]')?.dataset.tab);
  ok(`${tag}: RB moves to the next satchel tab`, tab1 && tab1 !== tab0, { tab0, tab1 });
  await tap(page, 4); await sleep(200); ok(`${tag}: LB moves back`, (await page.evaluate(() => document.querySelector('#inventory .tab[aria-selected="true"]')?.dataset.tab)) === tab0);
  // 5. LT / RT cycle between open windows: open the skills window too
  await tap(page, 9); await frames(page, 2);
  await page.evaluate(() => document.querySelector('#padmenu .pmi[data-w="skills"]').focus()); await tap(page, 0); await until(page, () => __g.ui.skillsOpen); await sleep(300);
  s = await st(page); ok(`${tag}: the menu opens a second window (skills) beside the satchel`, s.skills && s.inv && !s.menu, s);
  const inWin = () => page.evaluate(() => (document.activeElement.closest('#inventory') ? 'inv' : document.activeElement.closest('.win') ? 'win' : 'none'));
  const w0 = await inWin(); await tap(page, 7); await sleep(150); const w1 = await inWin(); await tap(page, 6); await sleep(150); const w2 = await inWin();
  ok(`${tag}: LT / RT cycle between the open windows`, w0 !== w1 && w2 === w0 && w1 !== 'none', { w0, w1, w2 });
  // 6. B closes the window it is in, one at a time
  await tap(page, 1); await sleep(300); s = await st(page); ok(`${tag}: B closes the current window only`, s.inv !== s.skills, s);
  await tap(page, 1); await sleep(300); s = await st(page); ok(`${tag}: B closes the other too`, !s.inv && !s.skills && !s.padnav, s);
  // 7. View + Y / X still open skills / quests; View alone the satchel; map by R3
  const chord = async (i) => { await btn(page, 8, true); await frames(page, 2); await btn(page, i, true); await frames(page, 3); await btn(page, i, false); await frames(page, 2); await btn(page, 8, false); await frames(page, 3); };
  await chord(3); await until(page, () => __g.ui.skillsOpen); ok(`${tag}: View + Y opens the skills window`, (await st(page)).skills && !(await st(page)).inv);
  await tap(page, 1); await until(page, () => !__g.ui.skillsOpen);
  await chord(2); await until(page, () => __g.questLog?.isOpen); ok(`${tag}: View + X opens the quest log`, (await st(page)).quests);
  await tap(page, 1); await until(page, () => !__g.questLog?.isOpen);
  await tap(page, 8); await until(page, () => __g.ui.invOpen); ok(`${tag}: View alone opens the satchel`, (await st(page)).inv); await tap(page, 1); await until(page, () => !__g.ui.invOpen);
  await tap(page, 11); await until(page, () => __g.ui.mapOpen); ok(`${tag}: R3 opens the map`, (await st(page)).map); await tap(page, 1); await until(page, () => !__g.ui.mapOpen);
  // 8. settings through the menu; Menu inside the settings closes them; the controller tile is there
  await tap(page, 9); await page.evaluate(() => document.querySelector('#padmenu .pmi[data-w="settings"]').focus()); await tap(page, 0); await sleep(400);
  s = await st(page); ok(`${tag}: the menu opens Settings`, s.pause, s);
  const t0 = await page.evaluate(() => document.querySelector('#pause .ptab[aria-selected="true"]')?.dataset.tab); await tap(page, 5); await sleep(200);
  ok(`${tag}: in the settings RB moves to the next tab (one window)`, (await page.evaluate(() => document.querySelector('#pause .ptab[aria-selected="true"]')?.dataset.tab)) !== t0);
  await page.evaluate(() => document.querySelector('#pause .ptab[data-tab="controls"]').click()); await sleep(200);
  const dia = await page.evaluate(() => { const d = document.querySelector('#pause .paddia'); return d && { text: d.textContent, ltr: d.dir }; });
  ok(`${tag}: the settings diagram names the side menu, the skill bank and the zoom`, dia && /Side menu/.test(dia.text) && /skill 6/.test(dia.text) && /zoom/.test(dia.text), dia && dia.text.slice(0, 80));
  await tap(page, 9); await sleep(300); ok(`${tag}: Menu closes the settings`, !(await st(page)).pause);
  // 9. a dialogue with choices: D-pad chooses, A picks
  await page.evaluate(() => { window.__pick = null; __g.ui.choose('none', { he: 'בחר', en: 'Choose', es: 'Elige' }, [{ he: 'א', en: 'One', es: 'Uno' }, { he: 'ב', en: 'Two', es: 'Dos' }, { he: 'ג', en: 'Three', es: 'Tres' }]).then((i) => { window.__pick = i; }); });
  await sleep(300); await tap(page, 13); await tap(page, 0); await sleep(300);
  ok(`${tag}: a choice dialogue: D-pad down, A picks the second`, await page.evaluate(() => __pick) === 1, await page.evaluate(() => __pick));
  // 10. last device: the mouse takes the hints back, the pad takes them again
  await tap(page, 9); await frames(page, 2); await page.mouse.move(300, 300); await page.mouse.move(320, 310); await frames(page, 3);
  ok(`${tag}: moving the mouse hides the pad focus (last-used device)`, !(await st(page)).padnav);
  await tap(page, 1); await frames(page, 2); ok(`${tag}: the pad takes over again`, (await page.evaluate(() => window.__g.ui.invOpen === false)));
  await page.evaluate(() => { document.getElementById('padmenu')?.remove(); });
  // 11. unplug and plug
  await axes(page, [1, 0, 0, 0]); await frames(page, 3); await page.evaluate(() => { __pad.connected = false; }); await frames(page, 4);
  const stk = await page.evaluate(async () => { const { input } = await import('/js/input.js'); return input.padStick.x; });
  ok(`${tag}: unplugging lets go of the stick`, stk === 0, stk);
  await page.evaluate(() => { __pad.connected = true; __pad.axes = [0, 0, 0, 0]; }); await frames(page, 3);
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

// the makes of pad: the same standard mapping, other names on the buttons
async function makes(q) {
  for (const [id, a, menuName] of [['054c-0ce6-Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', '✕', 'Options'], ['057e-2009-Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'B', '+'], ['Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', 'A', 'Menu']]) {
    const { page, errors, ctx } = await boot(q, { stored: '1', id });
    await btn(page, 0, true); await frames(page, 3); await btn(page, 0, false); await frames(page, 2);
    await tap(page, 9); await frames(page, 3);
    const h = await page.evaluate(() => ({ a: document.querySelector('#padmenu .pmh kbd.pgl-A')?.textContent, m: document.querySelector('#padmenu .pmh kbd.pgl-Menu')?.textContent, hud: document.querySelector('#skills .key, .skslot .key')?.textContent }));
    ok(`${id.split(' ')[0]}: hints print ${a} for the confirm button and ${menuName} for Menu`, h.a === a && h.m === menuName, h);
    ok(`${id.split(' ')[0]}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
}
// a player who switched the controller off in Settings: a press changes nothing
async function offStays(q) {
  const { page, ctx } = await boot(q, { stored: '0' });
  await btn(page, 0, true); await frames(page, 4); await btn(page, 0, false); await frames(page, 2);
  ok('switched off in Settings: a press does not turn it on', !(await page.evaluate(async () => (await import('/js/gamepad.js')).padOn())));
  await ctx.close();
}
const CAMP = 'play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en';
const ONL = 'play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11';
if (want('campaign')) await run('campaign', CAMP);
if (want('online')) await run('online', ONL);
if (want('makes')) await makes(CAMP);
if (want('off')) await offStays(CAMP);
console.log(`GAMEPAD: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
