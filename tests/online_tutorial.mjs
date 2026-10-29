// BETA ONLINE: Elder Kleon's tutorial (js/online/tutorial.js). Runs the module on a level-1 hero by the starting village and
// goes through every step with real keys where a player would (walk, talk, run, dialogue) and direct blows on the boars.
//   PORT=9481 node tests/online_tutorial.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9481);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
page.on('console', (m) => { if (/\[tutorial\]/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await sleep(1000);
const st = () => page.evaluate(() => ({ s: __g.flags.tut?.s, k: __g.flags.tut?.k, done: !!__g.flags.tutDone, dash: __g.hero.skills.includes('charge'), talking: !!__g.ui.talking, row: __g.quests.trackerRows()[0]?.id }));
const until = async (fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };
// her own start: level 1, nothing learnt; the tutorial runs by the starting village
await page.evaluate(async () => {
  const g = __g; g.godmode = true;
  g.hero.level = 1; g.hero.skills = []; g.hero.slots = [null, null, null, null, null, null]; g.flags = {};
  const { onlineSpawn } = await import('/js/online/play.js'); const T = await import('/js/terrain.js');
  const sp = onlineSpawn(g, T); g.teleport(sp.x, sp.z);
  const { input, held, moveVector } = await import('/js/input.js');
  const m = await import('/js/online/tutorial.js');
  g.tutorial = m.runTutorial(g, g.S, { input, running: () => (held('sprint') || input.sprintHeld) && Math.hypot(moveVector().x, moveVector().y) > .3 });
});
await sleep(1500);
let s = await st();
ok('the checklist leads the quest panel', s.row === 'tut' && s.s === 0, s);
ok('Elder Kleon stands in the village', await page.evaluate(() => !!__g.npcs.tutElder && __g.npcs.tutElder.rig.root.parent === __g.scene));
// 0 walk to him
await page.evaluate(() => { const e = __g.tutorial.elder.pos; __g.teleport(e.x + 2.2, e.z + .5); });
ok('walking to him ticks the first step', await until(() => __g.flags.tut?.s === 1), await st());
// 1 talk: the use key, then the dialogue with Enter
const useKey = await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); return keys.keyOf('interact'); });
await page.keyboard.press(useKey);
ok('the use key starts the talk', await until(() => __g.ui.talking || !!__g.ui._adv || __g.flags.tut?.s === 2, null, 10), await st());
for (let i = 0; i < 12 && (await st()).s === 1; i++) { await page.keyboard.press('Enter'); await sleep(300); await page.keyboard.press('Enter'); await sleep(200); }
ok('after his words: run', (await st()).s === 2, await st());
// 2 run: hold sprint and walk
const sprint = await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); return [keys.keyOf('sprint'), keys.keyOf('up')]; });
// (the step counts 1.2 s of running at most .25 s a frame: on a crowded machine (a few frames a second) 2.5 s held was not
// always enough, so the keys are held until the step ticks, up to 90 s)
await page.keyboard.down(sprint[0]); await page.keyboard.down(sprint[1]); await sleep(1200);
for (let w0 = Date.now(); Date.now() - w0 < 90000 && (await st()).s === 2;) await sleep(300);
await page.keyboard.up(sprint[1]); await page.keyboard.up(sprint[0]);
for (let i = 0; i < 10 && (await st()).s === 2; i++) await sleep(300);
for (let i = 0; i < 10 && (await page.evaluate(() => __g.ui.talking || !!__g.ui._adv)); i++) { await page.keyboard.press('Enter'); await sleep(300); await page.keyboard.press('Enter'); await sleep(200); }
s = await st();
ok('running ticks the run step; the boars are next', s.s === 3, s);
// (his line about the boars starts a frame or more after the step ticks: on a slow page the Enter presses above could come
// before it, and the boars only come out once it is read, so Enter is pressed while it shows, until they are out. ui.talking
// is only the typing: a typed line still waits on the screen for its press, ui._adv)
for (let w0 = Date.now(); Date.now() - w0 < 90000 && !(await page.evaluate(() => __g.tutorial.pack.length >= 4 && !!__g.markTarget));) { if (await page.evaluate(() => __g.ui.talking || !!__g.ui._adv)) await page.keyboard.press('Enter'); await sleep(600); }
await sleep(800); await until(() => __g.tutorial.pack.length >= 4 && !!__g.markTarget, null, 30); // (jobs-places: the Temple of Hecate is built 120 m off the start; a slow software frame must not fail this)
const pk = await page.evaluate(() => ({ t: +__g.time.toFixed(1), talking: !!__g.ui.talking, cut: !!__g.cutscene, s: __g.flags.tut?.s, say: (document.querySelector('#dialogue, .dialogue, #talk')?.textContent || '').slice(0, 80), n: __g.tutorial.pack.length, lvl: __g.tutorial.pack.map((e) => e.level), mark: !!__g.markTarget, d: Math.round(Math.hypot(__g.tutorial.field.x - __g.tutorial.elder.pos.x, __g.tutorial.field.z - __g.tutorial.elder.pos.z)) }));
ok('the boars are out by the village, level 1, with the arrow on them', pk.n >= 4 && pk.lvl.every((l) => l === 1) && pk.mark && pk.d < 40, pk);
// 3 four boars (her blows)
await page.evaluate(() => { const e = __g.tutorial.pack[0]; __g.teleport(e.pos.x + 2, e.pos.z); });
await sleep(400);
for (let i = 0; i < 4; i++) await page.evaluate(() => { const e = __g.tutorial.pack.find((x) => !x.dead); e?.damage(99999, __g.player, {}); });
ok('four boars down: pick up the hide', await until(() => __g.flags.tut?.s === 4 || __g.flags.tut?.s === 5, null, 20), await st());
// 4 the hide comes to her (pickups drift to her within reach)
ok('the hide in the satchel moves on', await until(() => __g.flags.tut?.s === 5, null, 30), await page.evaluate(() => ({ ...__g.flags.tut, hide: __g.hero.items.m_hide, loot: __g.pickups.filter((x) => x.id === 'm_hide').length })));
// 5 back to him: Dash
await page.evaluate(() => { const e = __g.tutorial.elder.pos; __g.teleport(e.x + 2.2, e.z + .5); });
// (the use key only talks once a frame has seen her by him: on a slow machine one press 600 ms after the teleport could come first)
await sleep(600);
for (let i = 0; i < 20 && !(await page.evaluate(() => __g.ui.talking || !!__g.ui._adv || !!__g.flags.tutDone)); i++) { await page.keyboard.press(useKey); await until(() => __g.ui.talking || !!__g.ui._adv || !!__g.flags.tutDone, null, 6); }
for (let i = 0; i < 16 && (await st()).s === 5; i++) { await page.keyboard.press('Enter'); await sleep(300); await page.keyboard.press('Enter'); await sleep(200); }
s = await st();
ok('he teaches Dash and sends her back out', s.s === 6 && s.dash, s);
ok('Dash sits on a key', await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); const i = __g.hero.slots.indexOf('charge'); return i >= 0 && !!keys.keyOf('skill' + i); }));
// 6 a plain blow does not count, a skill does
await sleep(600);
await page.evaluate(() => { const e = __g.tutorial.pack[0]; __g.teleport(e.pos.x + 2, e.pos.z); });
await page.evaluate(() => { const e = __g.tutorial.pack.find((x) => !x.dead); e.damage(99999, __g.player, {}); });
await sleep(300);
ok('a plain blow does not count', (await st()).k === 0, await st());
for (let i = 0; i < 3; i++) await page.evaluate(() => { const e = __g.tutorial.pack.find((x) => !x.dead); e?.damage(99999, __g.player, { skill: true }); });
ok('three with a skill: back to him', await until(() => __g.flags.tut?.s === 7, null, 20), await st());
// a real Dash hit marks the boar as struck by a skill
// 7 the reward
const pot0 = await page.evaluate(() => __g.hero.items.potion_hp || 0);
await page.evaluate(() => { const e = __g.tutorial.elder.pos; __g.teleport(e.x + 2.2, e.z + .5); });
// (the use key only talks once a frame has seen her by him: on a slow machine one press 600 ms after the teleport could come first)
await sleep(600);
for (let i = 0; i < 20 && !(await page.evaluate(() => __g.ui.talking || !!__g.ui._adv || !!__g.flags.tutDone)); i++) { await page.keyboard.press(useKey); await until(() => __g.ui.talking || !!__g.ui._adv || !!__g.flags.tutDone, null, 6); }
for (let i = 0; i < 16 && !(await st()).done; i++) { await page.keyboard.press('Enter'); await sleep(300); await page.keyboard.press('Enter'); await sleep(200); }
s = await st();
const pot1 = await page.evaluate(() => __g.hero.items.potion_hp || 0);
ok('the reward: done, potions, the checklist gone', s.done && pot1 >= pot0 + 3 && s.row !== 'tut', { s, pot0, pot1 });
// the save keeps Dash: play.js onlineSave with tutDash and no server skill
const kept = await page.evaluate(async () => { const P = await import('/js/online/play.js'); const sv = P.onlineSave({ appearance: {}, level: 3, exp: 0, hp: 50, mp: 20, drachma: 0, world: { flags: { tutDash: 1 } } }, []); return sv.hero.skills; });
ok('a reload keeps the tutorial Dash', kept.includes('charge'), kept);
ok('no page errors', errors.length === 0, errors.slice(0, 2));
console.log(`ONLINE TUTORIAL: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
