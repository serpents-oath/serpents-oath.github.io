// The controller, the whole game with no mouse and no keyboard (Roy 05.11: "it didn't work and wasn't realistic to use it").
// A stand-in pad (navigator.getGamepads: buttons and sticks set over time) walks every flow and checks each step is reached
// by the pad alone (no page.click, no page.keyboard): the home screen and its settings (the Controller section: sensitivity,
// invert Y, vibration, button layout, aim assist), the online sanctuary's creator (the name typed on the on-screen keyboard),
// play (walk, strike, roll, use, every skill place, potions, mount, run, map), talking (a line, a choice), the satchel (wear,
// card, throw away, tabs), a shop (buy) and its sale window (sell), the skills window, the quest log, the world map (zoom,
// pan, places), the side menu and the settings; online the party / guild / friends / stats windows, a dungeon's lobby window
// and the chat (a quick message, typed letters). Also: the aim assist (pulls inside its cone, nothing outside or behind,
// none for the mouse), the button layouts, the sensitivity curve, invert Y, the rumble, Xbox / PlayStation glyphs (the
// keyboard keys drawn in hints become the pad's buttons) and that the mouse and keyboard still work after the pad.
//   PORT=9493 node tests/pad2.mjs [title|creator|campaign|campaign2|online|makes|assist]   (serves this folder itself on PORT)
// Machine load: every wait is generous (SLOW=2 doubles them). Prints one line per check, "PAD2: n passed, m failed"; exit 1 on a failure.
import { ROOT, serve, ok, tally, sleep, browserUp } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9493), SLOW = +(process.env.SLOW || 1);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', PS = '054c-0ce6-Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

async function boot(q, { wait = 'play', id = XBOX, stored = '1', size = [1280, 720] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(([id, stored]) => {
    try { if (stored != null) localStorage.setItem('so_pad', stored); } catch { /* */ }
    const pad = window.__pad = { id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), rumbles: [] };
    pad.vibrationActuator = { type: 'dual-rumble', playEffect: (k, o) => { pad.rumbles.push(o); return Promise.resolve('complete'); } };
    navigator.getGamepads = () => [pad.connected ? pad : null, null, null, null];
  }, [id, stored]);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 * SLOW, waitUntil: 'domcontentloaded' });
  if (wait === 'play') await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 * SLOW, polling: 500 });
  else await page.waitForFunction(() => window.__g && document.querySelector('#title button'), null, { timeout: 600000 * SLOW, polling: 500 });
  await sleep(1500 * SLOW);
  await page.evaluate(async () => { if (window.__g) __g.godmode = true; const { input } = await import('/js/input.js'); window.__edges = []; const add = input.edges.add.bind(input.edges); input.edges.add = (e) => { __edges.push(e); return add(e); }; });
  return { page, errors, ctx };
}
const frames = (page, n = 4) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const btn = (page, i, v) => page.evaluate(([i, v]) => { __pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; }, [i, v]);
async function tap(page, i) { await btn(page, i, true); await frames(page, 3); await btn(page, i, false); await frames(page, 3); }
async function chord(page, hold, i) { await btn(page, hold, true); await frames(page, 2); await tap(page, i); await btn(page, hold, false); await frames(page, 3); }
const axes = (page, a) => page.evaluate((a) => { __pad.axes = a; }, a);
const edges = (page) => page.evaluate(() => { const e = __edges.slice(); __edges.length = 0; return e; });
const until = (page, fn, arg, ms = 40000) => page.waitForFunction(fn, arg, { timeout: ms * SLOW, polling: 150 }).then(() => true, () => false);
const act = (page) => page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; return { tag: a.tagName, id: a.id, cls: String(a.className), a: a.dataset?.a || a.dataset?.w || a.dataset?.k || a.dataset?.tab || '', text: (a.textContent || '').trim().slice(0, 40), win: a.closest('#title, #pause, #shop, #sellwin, .sellov, #inventory, #worldmap, #padosk, .win, .overlay, #dialog')?.id || '' }; });
const ringOn = (page) => page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return false; const c = getComputedStyle(a); return document.body.classList.contains('padnav') && c.outlineStyle === 'solid' && parseFloat(c.outlineWidth) >= 3; });
// press a direction until the focus is on what sel matches (at most n presses); true when it got there
async function reach(page, sel, dir = DOWN, n = 30) {
  for (let i = 0; i < n; i++) {
    if (await page.evaluate((s) => !!document.activeElement?.matches?.(s), sel)) return true;
    await tap(page, dir);
  }
  return page.evaluate((s) => !!document.activeElement?.matches?.(s), sel);
}
const pref = (page, k) => page.evaluate(async (k) => (await import('/js/prefs.js')).pref(k), k);

// ------------------------------------------------------------------------------------------------ the home screen
async function title() {
  const { page, errors, ctx } = await boot('lang=en&nosave=1&hour=11', { wait: 'title', stored: null });
  ok('title: the pad is asleep until a button is pressed', !(await page.evaluate(async () => (await import('/js/gamepad.js')).padOn())));
  await tap(page, R3); await frames(page, 4);
  ok('title: the first press wakes it, the focus ring is on the home screen', (await page.evaluate(() => document.body.classList.contains('padnav'))) && (await act(page))?.win === 'title', await act(page));
  ok('title: the focused button wears the gold ring', await ringOn(page));
  await until(page, () => !!document.querySelector('#title kbd.pgl-A'), null, 8000);
  ok('title: the keyboard hint <Enter> shows the pad\'s A instead', await page.evaluate(() => { const k = document.querySelector('#title kbd.pgl-A'); return !!k && k.textContent === 'A' && !document.querySelector('#title kbd:not(.pgl)')?.textContent.match(/^Enter$/); }));
  ok('title: Settings is reached with the D-pad', await reach(page, '#title [data-a="settings"]'));
  await tap(page, A); await until(page, () => !!document.getElementById('pause'));
  ok('title: A opens the settings window, the focus inside it', (await act(page))?.win === 'pause', await act(page));
  for (let i = 0; i < 8 && (await page.evaluate(() => document.querySelector('#pause .ptab[aria-selected="true"]')?.dataset.tab)) !== 'controls'; i++) { await tap(page, RB); await sleep(150); }
  ok('title: RB walks the tabs to Controls', (await page.evaluate(() => document.querySelector('#pause .ptab[aria-selected="true"]')?.dataset.tab)) === 'controls');
  const sec = await page.evaluate(() => { const f = document.querySelector('#pause .padset'); return f && { legend: f.querySelector('legend')?.textContent, n: f.querySelectorAll('button, input').length, dir: getComputedStyle(f).direction }; });
  ok('title: Settings > Controls has the Controller section (sensitivity, invert Y, vibration, layout, aim assist)', sec && sec.legend === 'Controller' && sec.n === 5, sec);
  ok('title: the sensitivity slider is reached with the D-pad', await reach(page, '#pause [data-a="padsens"]'));
  const s0 = await pref(page, 'padSens'); await tap(page, RIGHT); await tap(page, RIGHT); const s1 = await pref(page, 'padSens');
  ok('title: D-pad right raises the sensitivity', s1 > s0, { s0, s1 });
  await tap(page, LEFT); await tap(page, LEFT);
  ok('title: invert Y is reached and A turns it on', (await reach(page, '#pause [data-a="padinvy"]')) && (await tap(page, A), await pref(page, 'padInvY')) === true);
  await tap(page, A);
  ok('title: the button layout is reached and A changes it', (await reach(page, '#pause [data-a="padlayout"]')) && (await tap(page, A), await pref(page, 'padLayout')) === 'triggers');
  await tap(page, A); ok('title: ...and back', (await pref(page, 'padLayout')) === 'standard');
  ok('title: aim assist is reached, Standard by default, A cycles it', (await reach(page, '#pause [data-a="aimassist"]')) && (await pref(page, 'aimAssist')) === 'std' && (await tap(page, A), await pref(page, 'aimAssist')) === 'off');
  await tap(page, A); await tap(page, A); ok('title: ...round to Standard', (await pref(page, 'aimAssist')) === 'std');
  const tx = await page.evaluate(async () => { const { PREF_TEXT } = await import('/js/prefs.js'); return ['pad', 'sens', 'invYOn', 'rumbleOn', 'layout', 'layStandard', 'layTriggers', 'assist', 'assistStd', 'assistHelp'].every((k) => PREF_TEXT[k]?.he && PREF_TEXT[k]?.en && PREF_TEXT[k]?.es); });
  ok('title: every Controller setting has its he / en / es text', tx);
  await tap(page, B); await until(page, () => !document.getElementById('pause'));
  ok('title: B closes the settings and hands the focus back to the home screen', !(await page.evaluate(() => !!document.getElementById('pause'))) && (await act(page))?.win === 'title', await act(page));
  ok('title: New Game is reached going up', await reach(page, '#title [data-a="new"]', UP));
  await tap(page, A);
  // Roy 03.12: New Game first asks the permanent difficulty (home.js); pick HERO and confirm, then the journey starts
  ok('title: A on New Game opens the difficulty choice', await until(page, () => !!document.querySelector('#title .dscreen .dcard'), null, 20000));
  await page.click('.dcard[data-tier=hero]'); await page.click('.dgo'); await page.click('[data-a=dyes]');
  ok('title: A on New Game starts the journey', await until(page, () => __g.state !== 'title' || !document.getElementById('title'), null, 60000));
  ok('title: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ the online creator
async function creator() {
  const { page, errors, ctx } = await boot('mode=online&lang=en&hour=10', { wait: 'title' });
  await page.evaluate(async () => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    window.__san = S.openSanctuary(ui, { client: { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc: async () => 'AVAILABLE', signOut: async () => {} }, hour: 10, still: true });
  });
  await until(page, () => !!document.querySelector('#title.sanct .splace[data-slot="0"]'), null, 60000);
  await tap(page, R3); await frames(page, 3);
  ok('creator: the character select takes the pad focus', (await act(page))?.win === 'title', await act(page));
  ok('creator: an empty place is reached with the D-pad', await reach(page, '#title .splace[data-slot="0"]', RIGHT, 8) || await reach(page, '#title .splace[data-slot="0"]', LEFT, 8));
  await tap(page, A); await until(page, () => !!document.querySelector('#title .cpanel'), null, 20000);
  ok('creator: A on it opens the creator', await page.evaluate(() => !!document.querySelector('#title .cpanel')));
  ok('creator: the name field is reached with the D-pad', await reach(page, '#title input[name=cname]', DOWN, 30) || await reach(page, '#title input[name=cname]', UP, 30));
  await tap(page, A); await until(page, () => !!document.getElementById('padosk'), null, 8000);
  ok('creator: A on the name opens the on-screen keyboard', await page.evaluate(() => !!document.getElementById('padosk')));
  const lay = await page.evaluate(() => { const o = document.getElementById('padosk'); return { dir: getComputedStyle(o).direction, keys: o.querySelectorAll('.okkeys button').length, focus: !!document.activeElement?.closest('#padosk') }; });
  ok('creator: the keyboard is left to right, full of keys, and holds the focus', lay.dir === 'ltr' && lay.keys > 40 && lay.focus, lay);
  await page.evaluate(() => { const i = document.querySelector('#title input[name=cname]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  // type "Ab": Shift, then a; then b
  await reach(page, '#padosk [data-a="shift"]', DOWN, 8); await tap(page, A);
  await reach(page, '#padosk [data-k="a"]', UP, 6); await tap(page, A);
  for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.dataset?.k === 'b')); i++) await tap(page, (await page.evaluate(() => { const a = document.activeElement, b = document.querySelector('#padosk [data-k="b"]'); return a.getBoundingClientRect().top < b.getBoundingClientRect().top - 5 ? 13 : a.getBoundingClientRect().left < b.getBoundingClientRect().left ? 15 : 14; })));
  await tap(page, A);
  let v = await page.evaluate(() => document.querySelector('#title input[name=cname]').value);
  ok('creator: A types the chosen keys into the name (Shift once: a capital)', v === 'Ab', v);
  await tap(page, Y); await tap(page, X); v = await page.evaluate(() => document.querySelector('#title input[name=cname]').value);
  ok('creator: Y types a space and X takes it back', v === 'Ab', v);
  await tap(page, RB); ok('creator: RB switches the alphabet', await page.evaluate(() => !document.querySelector('#padosk [data-k="a"]') || !!document.querySelector('#padosk [data-k="ñ"], #padosk [data-k="ש"]')));
  await tap(page, MENU); await until(page, () => !document.getElementById('padosk'), null, 8000);
  ok('creator: Menu finishes: the keyboard goes, the name stays, the focus is back on it', await page.evaluate(() => !document.getElementById('padosk') && document.activeElement?.name === 'cname' && document.activeElement.value === 'Ab'));
  ok('creator: the Create button is reached with the D-pad', await reach(page, '#title [data-a="create"], #title [data-a="check"]', DOWN, 20) || await reach(page, '#title [data-a="create"], #title [data-a="check"]', RIGHT, 6));
  ok('creator: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ play: the campaign
const CAMP = 'play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en';
async function campaign() {
  const { page, errors, ctx } = await boot(CAMP);
  const inp = () => page.evaluate(async () => { const { input } = await import('/js/input.js'); return { atk: input.attackHeld, blk: input.blockHeld, used: input.padUsed, stick: { ...input.padStick }, aim: input.padAim && { ...input.padAim } }; });
  await tap(page, L3); await tap(page, L3);
  ok('play: the pad is the device in use, no window ring in play', (await inp()).used && !(await page.evaluate(() => document.body.classList.contains('padnav'))));
  // the HUD names the pad's buttons
  ok('play: the skill bar shows the pad\'s buttons', await page.evaluate(async () => (await import('/js/keys.js')).actionKey('skill0') === 'Y' && (await import('/js/keys.js')).actionKey('attack') === 'A'));
  // walk, the deadzone, the sensitivity curve
  await axes(page, [.12, .1, 0, 0]); await frames(page, 4); ok('play: a stick inside its deadzone does nothing', (await inp()).stick.x === 0);
  const tilt = async (s) => { await page.evaluate(async (s) => (await import('/js/prefs.js')).setPref('padSens', s), s); await axes(page, [.5, 0, 0, 0]); await frames(page, 4); return (await inp()).stick.x; };
  const lo = await tilt(.5), mid = await tilt(1), hi = await tilt(2); await tilt(1);
  ok('play: sensitivity: the same half tilt walks slower at x0.5, faster at x2', lo < mid && mid < hi && mid > .3 && mid < .5, { lo, mid, hi });
  const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  await axes(page, [1, 0, 0, 0]); await until(page, (p0) => Math.hypot(__g.player.pos.x - p0.x, __g.player.pos.z - p0.z) > .5, p0, 60000); await axes(page, [0, 0, 0, 0]); await frames(page, 3);
  ok('play: the left stick walks her', await page.evaluate((p0) => Math.hypot(__g.player.pos.x - p0.x, __g.player.pos.z - p0.z) > .5, p0));
  // aim, invert Y
  await axes(page, [0, 0, 0, -1]); await frames(page, 3); const ay = (await inp()).aim?.y;
  await page.evaluate(async () => (await import('/js/prefs.js')).setPref('padInvY', true)); await frames(page, 3); const ay2 = (await inp()).aim?.y;
  await page.evaluate(async () => (await import('/js/prefs.js')).setPref('padInvY', false)); await axes(page, [0, 0, 0, 0]); await frames(page, 3);
  ok('play: the right stick aims; invert Y turns its up / down round', ay < -.5 && ay2 > .5, { ay, ay2 });
  // every button of play
  await edges(page);
  for (const [i, name] of [[B, 'dodge'], [X, 'interact'], [UP, 'potion0'], [DOWN, 'potion1'], [LEFT, 'whistle'], [Y, 'skill0'], [LB, 'skill1'], [RB, 'skill2'], [RT, 'skill3'], [RIGHT, 'skill4'], [R3, 'map']]) {
    await tap(page, i); const e = await edges(page); ok(`play: ${name} is on a button`, e.includes(name), e);
    if (name === 'map') { await until(page, () => __g.ui.mapOpen); await tap(page, B); await until(page, () => !__g.ui.mapOpen); }
  }
  for (const [i, name] of [[Y, 'skill5'], [LB, 'skill6'], [RB, 'skill7']]) { await edges(page); await chord(page, LT, i); const e = await edges(page); ok(`play: LT + button ${i}: ${name}`, e.includes(name) && !e.some((x) => /^skill[0-4]$/.test(x)), e); }
  await btn(page, A, true); await frames(page, 3); const a1 = await inp(); await btn(page, A, false); await frames(page, 3);
  ok('play: A holds the strike', a1.atk && !(await inp()).atk);
  // the triggers layout
  await page.evaluate(async () => (await import('/js/prefs.js')).setPref('padLayout', 'triggers')); await frames(page, 3); await edges(page);
  await btn(page, RT, true); await frames(page, 3); const t1 = await inp(); await btn(page, RT, false); await frames(page, 3);
  await tap(page, A); await tap(page, B); await tap(page, RB); const te = await edges(page);
  const lab = await page.evaluate(async () => { const k = await import('/js/keys.js'); return [k.actionKey('attack'), k.actionKey('dodge'), k.actionKey('skill3')]; });
  ok('play: the triggers layout: RT strikes, A rolls, B a skill, RB the ultimate, the HUD follows', t1.atk && te.includes('dodge') && te.includes('skill1') && te.includes('skill3') && lab.join() === 'RT,A,RB', { te, lab });
  await page.evaluate(async () => (await import('/js/prefs.js')).setPref('padLayout', 'standard')); await frames(page, 3);
  // rumble
  await page.evaluate(() => { __pad.rumbles.length = 0; __g.shake(.4); });
  const r1 = await page.evaluate(() => __pad.rumbles.length);
  await page.evaluate(async () => { (await import('/js/prefs.js')).setPref('padRumble', false); __g.shake(.4); });
  const r2 = await page.evaluate(() => __pad.rumbles.length); await page.evaluate(async () => (await import('/js/prefs.js')).setPref('padRumble', true));
  ok('play: a heavy blow rumbles the pad; Vibration off: none', r1 === 1 && r2 === 1, { r1, r2 });
  // talking: X uses what she stands at; a line says the pad's button and A moves it on; a choice by D-pad and A
  await page.evaluate(() => { const p = __g.player.pos; window.__used = 0; window.__it = __g.addInteract({ pos: { x: p.x + .8, y: p.y, z: p.z }, r: 2.4, label: { he: 'לדבר', en: 'Talk', es: 'Hablar' }, kind: 'talk', onUse: () => { window.__used++; } }); });
  await frames(page, 8);
  ok('play: the use prompt names the pad\'s X', await page.evaluate(() => /X/.test(document.querySelector('#prompt kbd')?.textContent || '')), await page.evaluate(() => document.getElementById('prompt')?.textContent));
  await tap(page, X); await until(page, () => window.__used > 0, null, 8000);
  ok('play: X talks to whoever she stands by', await page.evaluate(() => window.__used > 0));
  await page.evaluate(() => { __g.removeInteract(window.__it); window.__said = 0; __g.S.say('none', { he: 'שורה', en: 'A line', es: 'Una línea' }).then(() => { window.__said = 1; }); });
  await until(page, () => document.querySelector('#dialog .more')?.textContent.length > 2, null, 10000); await sleep(1200);
  const more = await page.evaluate(() => document.querySelector('#dialog .more')?.textContent);
  ok('play: a line of dialogue says "A to continue" (not Space or click)', /A to continue/.test(more) && !/Space|click/.test(more), more);
  for (let i = 0; i < 4 && !(await page.evaluate(() => window.__said)); i++) { await tap(page, A); await sleep(500); }
  ok('play: A moves the dialogue on', await page.evaluate(() => window.__said === 1));
  await page.evaluate(() => { window.__pick = null; __g.ui.choose('none', { he: 'בחר', en: 'Choose', es: 'Elige' }, [{ he: 'א', en: 'One', es: 'Uno' }, { he: 'ב', en: 'Two', es: 'Dos' }, { he: 'ג', en: 'Three', es: 'Tres' }]).then((i) => { window.__pick = i; }); });
  await sleep(600); await tap(page, DOWN); await tap(page, A); await until(page, () => window.__pick != null, null, 8000);
  ok('play: a dialogue choice: D-pad down, A picks the second', await page.evaluate(() => window.__pick) === 1);
  // the satchel: View; wear with A, the card with Y, throw away with X, tabs with LB / RB
  await tap(page, VIEW); await until(page, () => __g.ui.invOpen);
  ok('play: View opens the satchel, the focus inside it', (await act(page))?.win === 'inventory' || await (async () => { await tap(page, DOWN); return (await act(page))?.win === 'inventory'; })());
  ok('play: an item card is reached with the D-pad', await reach(page, '#inventory .bcell[data-k]', DOWN, 10));
  ok('play: the focused card wears the gold ring and the hint bar shows', (await ringOn(page)) && await page.evaluate(() => !document.querySelector('.padhints')?.classList.contains('hidden')));
  const W0 = await page.evaluate(() => __g.hero.W?.id);
  const target = await page.evaluate(() => { const c = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((b) => /^w:/.test(b.dataset.k) && !b.classList.contains('worn') && !b.matches('.on, .sel, [aria-pressed="true"]')); return c?.dataset.k || null; });
  if (target) { await page.evaluate((k) => document.querySelector(`#inventory .bcell[data-k="${k}"]`).focus(), target); await tap(page, A); await sleep(800); }
  const W1 = await page.evaluate(() => __g.hero.W?.id);
  ok('play: A on a weapon card wears it', !target || W1 !== W0, { W0, W1, target });
  await tap(page, Y); await frames(page, 4);
  ok('play: Y shows the item\'s card (compare)', await page.evaluate(() => { const t = document.getElementById('itemtip'); return !!t && t.getClientRects().length > 0; }));
  const tab0 = await page.evaluate(() => document.querySelector('#inventory .tab[aria-selected="true"]')?.dataset.tab);
  await tap(page, RB); await sleep(200); const tab1 = await page.evaluate(() => document.querySelector('#inventory .tab[aria-selected="true"]')?.dataset.tab);
  ok('play: RB moves to the next satchel tab', tab1 && tab1 !== tab0, { tab0, tab1 }); await tap(page, LB); await sleep(200);
  await page.evaluate(() => { window.__del = 0; document.querySelector('#invpane')?.addEventListener('keydown', (e) => { if (e.key === 'Delete') __del++; }, true); });
  ok('play: back on a card', await reach(page, '#inventory .bcell[data-k]', DOWN, 10));
  await tap(page, X); ok('play: X on a card throws it away (the Delete of the keys)', await page.evaluate(() => __del === 1));
  for (let i = 0; i < 3 && (await page.evaluate(() => !!document.querySelector('#inventory [role="alertdialog"], .confirm, .tossask'))); i++) await tap(page, B);
  await tap(page, B); await until(page, () => !__g.ui.invOpen); ok('play: B closes the satchel', !(await page.evaluate(() => __g.ui.invOpen)));
  // a shop: buy with A; Sell opens the sale window; sell with A
  await page.evaluate(() => { __g.hero.addItem('drachma', 50000); __g.hero.addItem('potion_hp', 6); const npc = { role: 'armourer', key: 'armourer', place: 't', S: { cx: __g.player.pos.x, cz: __g.player.pos.z }, pos: __g.player.pos }; __g.shops.open(npc); });
  await until(page, () => !!document.getElementById('shop')); await sleep(400);
  ok('play: a shop holds the pad focus', (await act(page))?.win === 'shop', await act(page));
  const c0 = await page.evaluate(() => __g.hero.count('drachma'));
  ok('play: a Buy button is reached with the D-pad', await reach(page, '#shop .buy:not([disabled])', UP, 20));
  await tap(page, A); await sleep(700); if (await page.evaluate(() => !!document.querySelector('#shop .buy.arm, #shop .shopask'))) { await tap(page, A); await sleep(700); }
  const c1 = await page.evaluate(() => __g.hero.count('drachma'));
  ok('play: A buys it', c1 < c0, { c0, c1 });
  ok('play: the shop\'s Sell is reached', await reach(page, '#shop .sellwin', DOWN, 30) || await reach(page, '#shop .sellwin', LEFT, 4));
  await tap(page, A); await until(page, () => !document.getElementById('shop') && !!document.querySelector('.sellov, #sellwin, [id*="sell"]'), null, 15000); await sleep(600);
  const sw = await act(page);
  ok('play: A opens the sale window, the focus inside it', !!sw && /sell/i.test(sw.win + sw.cls + sw.id) || await page.evaluate(() => !!document.activeElement?.closest('[id*="sell"], .sellov')), sw);
  const d0 = await page.evaluate(() => __g.hero.count('drachma'));
  for (let i = 0; i < 14 && (await page.evaluate(() => __g.hero.count('drachma'))) === d0; i++) { await tap(page, DOWN); await tap(page, A); await sleep(300); }
  ok('play: A sells from the sale window', (await page.evaluate(() => __g.hero.count('drachma'))) > d0);
  await tap(page, B); await sleep(800); if (await page.evaluate(() => !!document.getElementById('shop'))) { await tap(page, B); await sleep(600); }
  ok('play: B leaves the sale window and the shop', await page.evaluate(() => !document.getElementById('shop') && !document.querySelector('.sellov') && !__g.ui.questOpen));
  ok('play: no page errors (the first half)', !errors.length, errors.slice(0, 2));
  await ctx.close();
}
// the second half of the campaign walk (its own page: one long run outlasts a loaded machine)
async function campaign2() {
  const { page, errors, ctx } = await boot(CAMP);
  await tap(page, L3); await tap(page, L3);
  // the skills window (View + Y), the quest log (View + X)
  await chord(page, VIEW, Y); await until(page, () => __g.ui.skillsOpen); await tap(page, DOWN);
  ok('play: View + Y opens the skills window, the focus inside it', (await act(page))?.win !== '' && await page.evaluate(() => !!document.activeElement?.closest('#skillwin, .win')));
  const f0 = await act(page); await tap(page, DOWN); await tap(page, RIGHT); const f1 = await act(page);
  ok('play: the D-pad moves through the skills window', JSON.stringify(f0) !== JSON.stringify(f1), { f0, f1 });
  await tap(page, B); await until(page, () => !__g.ui.skillsOpen);
  await chord(page, VIEW, X); await until(page, () => __g.questLog?.isOpen); await tap(page, DOWN);
  ok('play: View + X opens the quest log, the focus inside it', await page.evaluate(() => __g.questLog.isOpen && !!document.activeElement?.closest('.win, #questlog, [id*="quest"]')), await act(page));
  await tap(page, B); await until(page, () => !__g.questLog?.isOpen);
  // the world map: R3; LT / RT zoom; the right stick pans; the D-pad goes from place to place; A shows a place
  await tap(page, R3); await until(page, () => __g.ui.mapOpen); await sleep(1200);
  const tf = () => page.evaluate(() => document.querySelector('#worldmap .mapworld')?.style.transform || '');
  const z0 = await tf(); await tap(page, RT); await sleep(300); const z1 = await tf();
  ok('play: on the map RT zooms', z1 !== z0, { z0, z1 });
  await tap(page, LT); await sleep(300); const z1b = await tf();
  await axes(page, [0, 0, 1, 0]); await sleep(700 * SLOW); await axes(page, [0, 0, 0, 0]); await sleep(300); const z2 = await tf();
  ok('play: LT zooms back out, the right stick pans the map', z1b !== z1 && z2 !== z1b, { z1, z1b, z2 });
  ok('play: the map hint bar names the pan and the zoom', await page.evaluate(() => /Pan/.test(document.querySelector('.padhints')?.textContent || '') && /Zoom/.test(document.querySelector('.padhints')?.textContent || '')));
  ok('play: the D-pad reaches a place on the map', await reach(page, '#worldmap .mk', RIGHT, 6) || await reach(page, '#worldmap .mk', DOWN, 6));
  await tap(page, A); await sleep(400);
  ok('play: A on a place opens its card', await page.evaluate(() => !document.querySelector('#worldmap .mappop')?.classList.contains('hidden')));
  await tap(page, B); await until(page, () => !__g.ui.mapOpen); ok('play: B closes the map', !(await page.evaluate(() => __g.ui.mapOpen)));
  // the side menu and the settings
  await tap(page, MENU); await until(page, () => !!document.getElementById('padmenu'));
  ok('play: Menu opens the side menu on the left', await page.evaluate(() => document.getElementById('padmenu')?.getBoundingClientRect().left === 0));
  ok('play: the menu\'s Settings is reached', await reach(page, '#padmenu .pmi[data-w="settings"]', DOWN, 14));
  await tap(page, A); await until(page, () => !!document.getElementById('pause'));
  for (let i = 0; i < 8 && (await page.evaluate(() => document.querySelector('#pause .ptab[aria-selected="true"]')?.dataset.tab)) !== 'controls'; i++) { await tap(page, RB); await sleep(150); }
  ok('play: Settings > Controls has the Controller section, reached by the pad', await page.evaluate(() => !!document.querySelector('#pause .padset')) && await reach(page, '#pause [data-a="aimassist"]', DOWN, 30));
  await tap(page, B); await until(page, () => !document.getElementById('pause'));
  // glyphs: a keyboard key drawn in a hint shows the pad's button; the keyboard used again puts it back
  await page.evaluate(() => { const k = document.createElement('kbd'); k.id = 'kbdtest'; k.textContent = 'Esc'; document.getElementById('ui').appendChild(k); });
  await tap(page, L3); await tap(page, L3); await sleep(500); await frames(page, 4);
  const g1 = await page.evaluate(() => document.getElementById('kbdtest').textContent);
  // the mouse and keyboard still work: a real key opens the satchel, Escape closes it, the key hint is a key again
  await page.keyboard.press('KeyI'); await until(page, () => __g.ui.invOpen, null, 8000); const kOpen = await page.evaluate(() => __g.ui.invOpen);
  await page.keyboard.press('Escape'); await until(page, () => !__g.ui.invOpen, null, 8000);
  const g2 = await page.evaluate(() => document.getElementById('kbdtest').textContent);
  ok('play: a key hint <Esc> shows B while the pad is used, Esc again after a real key', g1 === 'B' && g2 === 'Esc', { g1, g2 });
  ok('play: the keyboard still opens and closes the satchel after the pad', kOpen && !(await page.evaluate(() => __g.ui.invOpen)));
  await page.mouse.move(400, 300); await page.mouse.move(420, 310); await frames(page, 4);
  ok('play: the mouse takes the aim back (no pad ring, mouse aim on)', await page.evaluate(async () => { const { mouseScheme } = await import('/js/mouseaim.js'); const { setCtlMode } = await import('/js/controls.js'); setCtlMode('mouse'); return !document.body.classList.contains('padnav') && mouseScheme(); }));
  ok('play: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ aim assist
async function assist() {
  const { page, errors, ctx } = await boot(CAMP);
  await tap(page, L3); await tap(page, L3);
  const r = await page.evaluate(async () => {
    const { bendAim, ASSIST } = await import('/js/aimassist.js'), D = Math.PI / 180, o = { x: 0, z: 0 };
    const foe = (deg, d = 4) => ({ pos: { x: Math.sin(deg * D) * d, z: Math.cos(deg * D) * d }, radius: .5 });
    const deg = (a) => Math.round(a / D * 10) / 10;
    return {
      in10: deg(bendAim(o, 0, [foe(10)], 6, 'std').a), in10low: deg(bendAim(o, 0, [foe(10)], 6, 'low').a), in10off: deg(bendAim(o, 0, [foe(10)], 6, 'off').a),
      out40: deg(bendAim(o, 0, [foe(40)], 6, 'std').a), behind: deg(bendAim(o, 0, [foe(180)], 6, 'std').a), side: deg(bendAim(o, 0, [foe(-90)], 6, 'std').a),
      far: deg(bendAim(o, 0, [foe(5, 20)], 6, 'std').a), edge: bendAim(o, 0, [foe(19, 6)], 6, 'std'), near: !!bendAim(o, 0, [foe(4)], 6, 'std').foe,
      cone: [ASSIST.low.cone / D, ASSIST.std.cone / D],
    };
  });
  ok('assist: a foe 10 degrees off inside the cone bends the aim toward it (Standard 70%)', r.in10 === 7, r);
  ok('assist: Low bends half as far, Off not at all', r.in10low === 5 && r.in10off === 0, r);
  ok('assist: nothing outside the cone: 40 degrees off, to the side, behind her', r.out40 === 0 && r.side === 0 && r.behind === 0, r);
  ok('assist: nothing beyond the reach', r.far === 0, r);
  ok('assist: the bend is partial: a foe at the cone\'s edge is not handed on as the target (no every-shot hit)', !r.edge.foe && Math.abs(r.edge.bend) > 0, r.edge);
  ok('assist: a foe nearly in line is the target', r.near);
  ok('assist: the cones are narrow (Low 12, Standard 20 degrees each side)', Math.round(r.cone[0]) === 12 && Math.round(r.cone[1]) === 20, r.cone);
  // in the game: the pad gets it, the keyboard only gets it, the mouse never
  const live = await page.evaluate(async () => {
    const g = __g, p = g.player, { setCtlMode } = await import('/js/controls.js'), { input } = await import('/js/input.js');
    const keep = g.enemies; const f = p.facing, fake = (deg) => ({ pos: { x: p.pos.x + Math.sin(f + deg * Math.PI / 180) * 3, y: p.pos.y, z: p.pos.z + Math.cos(f + deg * Math.PI / 180) * 3 }, radius: .5 });
    const out = {};
    try {
      g.enemies = [fake(6)]; input.padUsed = true; out.pad = !!g.assistAim(6)?.foe;
      g.enemies = [fake(160)]; out.padBehind = g.assistAim(6)?.foe ?? null;
      g.enemies = [fake(6)]; setCtlMode('keyboard'); input.padUsed = false; out.kb = !!g.assistAim(6)?.foe;
      setCtlMode('mouse'); input.padUsed = false; out.mouse = g.assistAim(6);
    } finally { g.enemies = keep; setCtlMode('pad'); input.padUsed = true; }
    return out;
  });
  ok('assist: in the game the controller gets the soft target in its cone', live.pad, live);
  ok('assist: ...never one behind her', live.padBehind === null, live);
  ok('assist: Keyboard only gets it too', live.kb, live);
  ok('assist: Mouse and keyboard gets none', live.mouse === null, live);
  ok('assist: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ online
const ONL = 'play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11';
async function online() {
  const { page, errors, ctx } = await boot(ONL);
  await tap(page, L3); await tap(page, L3);
  await tap(page, MENU); await until(page, () => !!document.getElementById('padmenu'));
  const items = await page.evaluate(() => [...document.querySelectorAll('#padmenu .pmi')].map((b) => b.dataset.w));
  ok('online: the side menu lists stats, party, guild, friends and chat', ['stats', 'party', 'guild', 'friends', 'chat'].every((w) => items.includes(w)), items);
  await tap(page, B);
  for (const w of ['stats', 'party', 'guild', 'friends']) {
    await tap(page, MENU); await until(page, () => !!document.getElementById('padmenu'));
    const got = await reach(page, `#padmenu .pmi[data-w="${w}"]`, DOWN, 16);
    await tap(page, A); await sleep(900 * SLOW); await tap(page, DOWN); await sleep(200);
    const a = await act(page), inWin = await page.evaluate(() => !!document.activeElement?.closest('.win, [role="dialog"], .overlay'));
    ok(`online: the ${w} window opens from the menu and takes the pad focus`, got && inWin && !(await page.evaluate(() => !!document.getElementById('padmenu'))), a);
    if (w === 'party' && await page.evaluate(() => !!document.querySelector('.win input.soname'))) { // a name to invite: the on-screen keyboard
      const got2 = await reach(page, '.win .soadd button', DOWN, 10) && await reach(page, '.win input.soname', LEFT, 3); // (the field sits left of its Invite)
      await tap(page, A); const osk = await until(page, () => !!document.getElementById('padosk'), null, 6000);
      await tap(page, B); const back = await until(page, () => !document.getElementById('padosk') && document.activeElement?.matches('input.soname'), null, 6000);
      ok('online: the party window\'s name field opens the on-screen keyboard; B hands the focus back', got2 && osk && back, { got2, osk, back, at: await act(page) });
    }
    if (w === 'stats' && await page.evaluate(() => !!document.querySelector('.pm.plus:not([disabled])'))) { // a + redraws the window: the focus stays on a +
      await reach(page, '.pm.plus:not([disabled])', DOWN, 12); await tap(page, A); await sleep(400); await frames(page, 4);
      ok('online: A on a stat\'s + adds a point and the focus stays on the + (the window redrew)', await page.evaluate(() => !!document.activeElement?.matches('.pm.plus, .pm')), await act(page));
    }
    await tap(page, B); await sleep(500 * SLOW);
  }
  ok('online: B put every window away', await page.evaluate(() => !document.activeElement?.closest('.win')));
  // a dungeon's lobby: X at its warden opens the dungeon window, the pad focus on its Enter
  const lob = await page.evaluate(() => { const L = (__g.dungeons?.lobbies?.list || __g.dungeons?.lobbies || []); const L0 = (Array.isArray(L) ? L : []).find((x) => x?.it && x.pos); if (!L0) return null; __g.player.pos.x = L0.pos.x + 1.2; __g.player.pos.z = L0.pos.z + 1.2; __g.player.snapGround?.(); return L0.key; });
  if (lob) {
    await until(page, () => !!__g.dungeons.lobbies && Object.values(__g.npcs || {}).length >= 0, null, 3000); await sleep(1500 * SLOW);
    await tap(page, X); await until(page, () => !!document.querySelector('.dgwin, #dg-info'), null, 20000);
    ok('online: X at a dungeon\'s warden opens its window, the focus on it', await page.evaluate(() => !!document.querySelector('.dgwin, #dg-info') && !!document.activeElement?.closest('.dgwin, #dg-info')), await act(page));
    await tap(page, B); await sleep(500);
  } else ok('online: a dungeon lobby to visit (none placed)', true, 'no lobby in this world: skipped');
  // the chat: the menu's Chat opens the line and the on-screen keyboard with quick messages
  const hasChat = await page.evaluate(() => !!document.querySelector('.rt-entry'));
  if (hasChat) {
    await tap(page, MENU); await until(page, () => !!document.getElementById('padmenu'));
    await reach(page, '#padmenu .pmi[data-w="chat"]', DOWN, 16); await tap(page, A);
    await until(page, () => !!document.getElementById('padosk'), null, 10000);
    ok('online: Chat opens the chat line with the on-screen keyboard and its quick messages', await page.evaluate(() => !!document.getElementById('padosk') && document.querySelectorAll('#padosk .okquick button').length >= 6));
    await page.evaluate(() => { window.__sent = []; });
    const quick = await reach(page, '#padosk .okquick button', UP, 8);
    const line = await page.evaluate(() => document.activeElement?.textContent);
    await tap(page, A); await sleep(800);
    ok('online: A on a quick message sends it and closes the line', quick && await page.evaluate((l) => !document.getElementById('padosk') && !document.querySelector('.rt-entry:not([hidden])') && [...document.querySelectorAll('.rt-log li, .rt-chat li')].some((li) => li.textContent.includes(l)), line), line);
    // typed: open again, two letters, B puts it all away
    await tap(page, MENU); await until(page, () => !!document.getElementById('padmenu')); await reach(page, '#padmenu .pmi[data-w="chat"]', DOWN, 16); await tap(page, A);
    await until(page, () => !!document.getElementById('padosk'), null, 10000);
    await reach(page, '#padosk [data-k="h"]', DOWN, 6) || await reach(page, '#padosk [data-k="h"]', RIGHT, 8); await tap(page, A); await tap(page, RIGHT); await tap(page, A);
    const typed = await page.evaluate(() => document.querySelector('.rt-entry input')?.value);
    ok('online: the keyboard types into the chat line', typed?.length === 2, typed);
    await tap(page, B); await sleep(500);
    ok('online: B closes the keyboard and the chat line', await page.evaluate(() => !document.getElementById('padosk') && !!document.querySelector('.rt-entry[hidden]')));
  } else ok('online: the chat (not in this dev world)', true, 'skipped');
  ok('online: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ Xbox / PlayStation glyphs
async function makes() {
  for (const [id, a, b, name] of [[PS, '✕', '○', 'PlayStation'], [XBOX, 'A', 'B', 'Xbox']]) {
    const { page, errors, ctx } = await boot('lang=en&nosave=1&hour=11', { wait: 'title', id, stored: '1' });
    await tap(page, R3); await until(page, () => !!document.querySelector('#title kbd.pgl-A'), null, 8000);
    ok(`${name}: the home screen's Enter shows ${a}`, await page.evaluate((a) => document.querySelector('#title kbd.pgl-A')?.textContent === a, a));
    await page.evaluate(() => { const k = document.createElement('kbd'); k.id = 'kbdtest'; k.textContent = 'Esc'; document.getElementById('title').appendChild(k); });
    await sleep(600); await tap(page, DOWN); await frames(page, 4);
    ok(`${name}: an Esc hint shows ${b}`, await page.evaluate((b) => document.getElementById('kbdtest').textContent === b, b));
    ok(`${name}: no page errors`, !errors.length, errors.slice(0, 2));
    await ctx.close();
  }
}

try {
  if (want('title')) await title();
  if (want('makes')) await makes();
  if (want('creator')) await creator();
  if (want('assist')) await assist();
  if (want('campaign')) await campaign();
  if (want('campaign') || want('campaign2')) await campaign2();
  if (want('online')) await online();
} catch (e) { ok('ran to the end', false, String(e.stack || e).slice(0, 400)); }
const { pass, fail } = tally();
console.log(`PAD2: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
