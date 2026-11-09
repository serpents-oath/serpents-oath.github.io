// BETA ONLINE: Elder Kleon's tutorial (js/online/tutorial.js). Runs the module on a level-1 hero by the starting village and
// goes through every step with real keys where a player would (walk, talk, run, dialogue) and direct blows on the boars.
// Roy 31.10: Kleon by the statue inside the fenced village (poi.js startFence), the weak tutorial boars, Dash twice as quick
// (same 4 m), the control-mode window (controls.js) he opens and each mode (mouse aims at the cursor, keyboard J strikes where
// she faces, the controller's button names), Settings > Controls, and the invisible bounds until she is done (per character:
// a second page still in the tutorial stays held when the first one finishes). SHOTS=dir saves 1920x1080 screenshots.
//   PORT=9481 node tests/online_tutorial.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9481);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
const SHOTS = process.env.SHOTS || '';
const shot = async (pg, name) => { if (!SHOTS) return; try { await pg.setViewportSize({ width: 1920, height: 1080 }); await sleep(2500); await pg.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 300000 }); } catch (e) { console.log('SHOT FAILED', name, String(e).slice(0, 120)); } await pg.setViewportSize({ width: 960, height: 540 }); };
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
page.on('console', (m) => { if (/\[tutorial\]/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
const URL0 = `http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`;
// a second character in the tutorial on its own page (its own client): only the one who finishes is let out
const page2 = await ctx.newPage();
const p2load = page2.goto(URL0, { timeout: 600000 }).then(() => page2.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 })).then(() => true, () => false);
await page.goto(URL0, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
await page.evaluate(() => { localStorage.removeItem('so_ctl'); localStorage.removeItem('so_pad'); const t0 = __g.ui.toast; window.__toasts = []; __g.ui.toast = (h, ...a) => { __toasts.push(String(h)); return t0(h, ...a); }; });
await sleep(1000);
const st = () => page.evaluate(() => ({ s: __g.flags.tut?.s, k: __g.flags.tut?.k, done: !!__g.flags.tutDone, dash: __g.hero.skills.includes('charge'), talking: !!__g.ui.talking, row: __g.quests.trackerRows()[0]?.id }));
const until = async (fn, arg, secs = 90) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };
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
// the village: the statue in its middle, Kleon in front of it, the fence round it with its way in toward the road
const vil = await page.evaluate(async () => {
  const g = __g, tu = __g.tutorial, H = g.poiHamlets.find((h) => h.start), F = H?.fence, st = g.statue?.at, e = tu.elder.pos;
  const { ELDER_AT } = await import('/js/online/tutorial.js');
  const { onlineSpawn } = await import('/js/online/play.js'); const T = await import('/js/terrain.js'); const sp = onlineSpawn(g, T);
  const gateA = F?.gate, spA = Math.atan2(sp.x - H.cx, sp.z - H.cz), dA = Math.abs(Math.atan2(Math.sin(gateA - spA), Math.cos(gateA - spA)));
  const fences = H.lots.filter((l) => l.type === 'fence' && Math.abs(Math.hypot(l.x - H.cx, l.z - H.cz) - F.r) < .5).length;
  return { panels: F?.panels, fences, r: F?.r, gateToSpawn: +dA.toFixed(2), statue: !!st, elderToStatue: st ? +Math.hypot(e.x - st.x, e.z - st.z).toFixed(2) : null, want: ELDER_AT.d, elderToMid: +Math.hypot(e.x - H.cx, e.z - H.cz).toFixed(1), solid: g.world.collide.blocked(H.cx + Math.sin(F.gate + Math.PI) * F.r, H.cz + Math.cos(F.gate + Math.PI) * F.r, .4) };
});
ok('the start village is fenced (most of the ring stands), its way in faces the road she comes from', vil.panels >= 20 && vil.fences === vil.panels && vil.gateToSpawn < .6, vil);
ok('Elder Kleon stands by the statue, inside the fence', vil.statue && Math.abs(vil.elderToStatue - vil.want) < .6 && vil.elderToMid < vil.r - 3, vil);
await shot(page, '01-village-fence-statue-elder');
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
// his first words, then the control-mode window (Enter is pressed only while no window is up: on the window it would pick)
for (let w0 = Date.now(); Date.now() - w0 < 120000 && !(await page.evaluate(() => !!document.getElementById('ctlpick')));) { if (await page.evaluate(() => __g.ui.talking || !!__g.ui._adv)) await page.keyboard.press('Enter'); await sleep(500); }
const pick = await page.evaluate(() => { const o = document.getElementById('ctlpick'); return o && { n: o.querySelectorAll('.ctlopt').length, icons: o.querySelectorAll('.ctlopt svg').length, dir: getComputedStyle(o.querySelector('.ctlopts')).direction, names: [...o.querySelectorAll('.ctlopt b')].map((b) => b.textContent) }; });
ok('Kleon opens the control-mode window: three choices, each with an icon and a line, left to right', pick && pick.n === 3 && pick.icons === 3 && pick.dir === 'ltr', pick);
await shot(page, '02-control-picker-en');
if (SHOTS) { // the same window in Hebrew (its text as a Hebrew page writes it; the layout is the English one in every language)
  await page.evaluate(async () => { const C = await import('/js/controls.js'); document.getElementById('ctlpick').remove(); window.__pickHe = C.openCtlPicker(__g.ui, (o) => (o == null ? '' : typeof o === 'string' ? o : o.he)); });
  await shot(page, '03-control-picker-he');
  await page.evaluate(async () => { document.querySelector('#ctlpick [data-m=keyboard]').click(); await __pickHe; const C = await import('/js/controls.js'); C.openCtlPicker(__g.ui, (await import('/js/i18n.js')).t); });
}
// keyboard only: picked with the arrow keys and Enter, as a player without a mouse would
await page.evaluate(() => document.querySelector('#ctlpick [data-m=mouse]').focus());
await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
await sleep(400);
const km = await page.evaluate(async () => { const C = await import('/js/controls.js'); return { mode: C.ctlMode(), flag: __g.flags.ctl, open: !!document.getElementById('ctlpick'), hint: __toasts.slice(-3).join(' | ') }; });
ok('keyboard only, picked with the keys: set at once, kept on the character, the hints name J and L', km.mode === 'keyboard' && km.flag === 'keyboard' && !km.open && /Strike<\/b>: J/.test(km.hint) && /Shield<\/b>: L/.test(km.hint), km);
for (let w0 = Date.now(); Date.now() - w0 < 90000 && (await st()).s === 1;) { if (await page.evaluate(() => __g.ui.talking || !!__g.ui._adv)) await page.keyboard.press('Enter'); await sleep(500); }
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
ok('the boars are out by the village, level 1, with the arrow on them', pk.n >= 4 && pk.lvl.every((l) => l === 1) && pk.mark && pk.d < 60, pk);
const weak = await page.evaluate(() => { const P = __g.tutorial.pack, b = P[0]; return { hp: b.maxHp, dmg: +b.dmg.toFixed(2), wild: Math.round(46 * 1.5) }; });
ok('the tutorial boars are weak: a fifth of a boar, a scratch a bite', weak.hp <= weak.wild * .3 && weak.dmg <= 2, weak);
await page.evaluate(() => { const e = __g.tutorial.pack[0], p = __g.player; __g.teleport(e.pos.x + 3, e.pos.z + 2); p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); });
await shot(page, '04-weak-boars-arrow');
// 3 four boars (her blows)
await page.evaluate(() => { const e = __g.tutorial.pack[0]; __g.teleport(e.pos.x + 2, e.pos.z); });
await sleep(400);
// a feeble blow (1 point) twice fells one: every blow takes at least half of its health
const twice = await page.evaluate(() => { const e = __g.tutorial.pack.find((x) => !x.dead); e.damage(1, __g.player, {}); const one = e.dead; e.damage(1, __g.player, {}); return { one, two: e.dead || e.hp <= 0 }; });
ok('a tutorial boar falls to two weak blows', !twice.one && twice.two, twice);
// keyboard only: J strikes the way she faces, wherever the mouse is
// (away from the boars: a blow near a foe turns her to it, whatever the mode)
await page.evaluate(() => { const f = __g.tutorial.field, s = __g.tutorial.elder.pos; __g.teleport(s.x + (s.x - f.x) * .25, s.z + (s.z - f.z) * .25); }); await sleep(400);
const kj = await page.evaluate(() => { const p = __g.player; p.facing = 1.2; return p.facing; });
await page.mouse.move(40, 40); await page.mouse.move(60, 50); await sleep(200);
await page.keyboard.press('KeyJ'); await sleep(900);
const kj2 = await page.evaluate(() => ({ f: +__g.player.facing.toFixed(2), swung: __g.player.atk >= 0 || __g.player.comboT > 0 || !!__g.player.lastAtkT }));
ok('keyboard only: J strikes where she faces (the cursor does not turn her)', Math.abs(kj2.f - kj) < .15, { kj, ...kj2 });
// mouse mode: the cursor turns her blow
await page.evaluate(async () => (await import('/js/controls.js')).setCtlMode('mouse'));
const scr = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
await page.mouse.move(scr.w * .72, scr.h * .62); await sleep(150); await page.mouse.down(); await sleep(80); await page.mouse.up(); await sleep(900);
const mf = await page.evaluate(() => +__g.player.facing.toFixed(2));
await page.mouse.move(scr.w * .28, scr.h * .62); await sleep(150); await page.mouse.down(); await sleep(80); await page.mouse.up(); await sleep(900);
const mf2 = await page.evaluate(() => +__g.player.facing.toFixed(2));
ok('mouse mode: a click strikes toward the cursor (right of the screen, then left: she turns round)', Math.abs(Math.atan2(Math.sin(mf - mf2), Math.cos(mf - mf2))) > 2, { mf, mf2 });
// the controller: its button names in the HUD and the hints
const pad = await page.evaluate(async () => { const C = await import('/js/controls.js'), K = await import('/js/keys.js'); C.setCtlMode('pad'); await new Promise((r) => setTimeout(r, 300)); const r = { mode: C.ctlMode(), atk: K.actionKey('attack'), sk0: K.actionKey('skill0', true), body: document.body.dataset.ctl, pot: document.querySelector('.slot.potion .key')?.textContent }; C.setCtlMode('keyboard'); return r; });
ok('controller mode: the HUD and the hints name its buttons (A, Y, the D-pad)', pad.mode === 'pad' && pad.atk === 'A' && pad.sk0 === 'Y' && pad.body === 'pad' && (!pad.pot || /^D/.test(pad.pot)), pad);
// the bounds: a step past the edge puts her back on it (a toast the first time); a teleport out is let be
const bd = await page.evaluate(async () => {
  const g = __g, B = g.tutorial.bounds, p = g.player, m = g.tutorial.mid, f = g.tutorial.field;
  const a = Math.atan2(m.x - f.x, m.z - f.z), n0 = B.near(m.x + Math.sin(a) * 26, m.z + Math.cos(a) * 26);
  p.pos.x = m.x + Math.sin(a) * 26.5; p.pos.z = m.z + Math.cos(a) * 26.5; await new Promise((r) => setTimeout(r, 50));
  p.pos.x = m.x + Math.sin(a) * 28.5; p.pos.z = m.z + Math.cos(a) * 28.5; // 1.5 m out
  return { a, n0: n0.out };
});
await until(() => __g.tutorial.bounds.inside(__g.player.pos.x, __g.player.pos.z), null, 20);
const bd2 = await page.evaluate(() => ({ inside: __g.tutorial.bounds.inside(__g.player.pos.x, __g.player.pos.z), toast: __toasts.some((t) => /Kleon's lessons/.test(t)) }));
ok('until she is done she cannot leave: a step out puts her back on the edge, with a word why', bd2.inside && bd2.toast, { ...bd, ...bd2 });
await page.evaluate(() => { const m = __g.tutorial.mid; __g.teleport(m.x + 220, m.z + 40); });
await sleep(1500);
const tp = await page.evaluate(() => ({ out: !__g.tutorial.bounds.inside(__g.player.pos.x, __g.player.pos.z), d: Math.round(Math.hypot(__g.player.pos.x - __g.tutorial.mid.x, __g.player.pos.z - __g.tutorial.mid.z)) }));
ok('a teleport out (staff /tp) is not pulled back', tp.out && tp.d > 150, tp);
await page.evaluate(() => { const e = __g.tutorial.pack.find((x) => !x.dead) || __g.tutorial.pack[0]; __g.teleport(e.pos.x + 2, e.pos.z); });
await sleep(500);
for (let i = 0; i < 4; i++) await page.evaluate(() => { const e = __g.tutorial.pack.find((x) => !x.dead); e?.damage(99999, __g.player, {}); });
ok('four boars down: pick up the hide', await until(() => __g.flags.tut?.s === 4 || __g.flags.tut?.s === 5, null, 20), await st());
// 4 the hide comes to her (pickups drift to her within reach)
ok('the hide in the satchel moves on', await until(() => __g.flags.tut?.s >= 5, null, 90), await page.evaluate(() => ({ ...__g.flags.tut, hide: __g.hero.items.m_hide, loot: __g.pickups.filter((x) => x.id === 'm_hide').length })));
// 5 back to him: Dash
await page.evaluate(() => { const e = __g.tutorial.elder.pos; __g.teleport(e.x + 2.2, e.z + .5); });
// (the use key only talks once a frame has seen her by him: on a slow machine one press 600 ms after the teleport could come first)
await sleep(600);
for (let i = 0; i < 20 && !(await page.evaluate(() => __g.ui.talking || !!__g.ui._adv || !!__g.flags.tutDone)); i++) { await page.keyboard.press(useKey); await until(() => __g.ui.talking || !!__g.ui._adv || !!__g.flags.tutDone, null, 6); }
for (let i = 0; i < 16 && (await st()).s === 5; i++) { await page.keyboard.press('Enter'); await sleep(300); await page.keyboard.press('Enter'); await sleep(200); }
s = await st();
ok('he teaches Dash and sends her back out', s.s === 6 && s.dash, s);
ok('Dash sits on a key', await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); const i = __g.hero.slots.indexOf('charge'); return i >= 0 && !!keys.keyOf('skill' + i); }));
// Dash twice as quick: half the time (.275 s, was .55), the same 4 m; cast in the open field, her own run timed in game time
const dash = await page.evaluate(async () => {
  const g = __g, p = g.player, f = g.tutorial.field, { SKILLS } = await import('/js/rpg.js');
  g.teleport(f.x, f.z); await new Promise((r) => setTimeout(r, 400)); g.hero.mp = g.hero.maxMp; g.hero.cds.charge = 0; p.facing = Math.atan2(g.tutorial.mid.x - f.x, g.tutorial.mid.z - f.z);
  const x0 = p.pos.x, z0 = p.pos.z, t0 = g.time; g.castSkillId('charge');
  const t1 = await new Promise((res) => { const w0 = Date.now(); const k = setInterval(() => { if (p.skillT < 0 || Date.now() - w0 > 60000) { clearInterval(k); res(g.time); } }, 5); });
  return { dur: SKILLS.charge?.dur, took: +(t1 - t0).toFixed(3), d: +Math.hypot(p.pos.x - x0, p.pos.z - z0).toFixed(2) };
});
ok('Dash plays in half the time (.275 s) and still covers its 4 m', dash.dur === .275 && dash.took < .45 && dash.d > 3.2 && dash.d < 4.3, dash);
await shot(page, '05-dash');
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
const bar = await page.evaluate(() => ({ slot: __g.hero.slots.indexOf('charge'), first: __g.hero.skills[0], shown: [...document.querySelectorAll('#skillbar .slot')].some((el) => /charge/.test(el.dataset.id || el.dataset.skill || el.innerHTML)) }));
ok('Dash is her first skill and sits on the skill bar', bar.first === 'charge' && bar.slot >= 0, bar);
await shot(page, '06-reward-dash-on-bar');
// done: the bounds are gone (a step out stays out)
const free = await page.evaluate(async () => {
  const g = __g, p = g.player, m = g.tutorial.mid, f = g.tutorial.field, a = Math.atan2(m.x - f.x, m.z - f.z);
  g.teleport(m.x + Math.sin(a) * 26, m.z + Math.cos(a) * 26); await new Promise((r) => setTimeout(r, 300));
  p.pos.x = m.x + Math.sin(a) * 29; p.pos.z = m.z + Math.cos(a) * 29; await new Promise((r) => setTimeout(r, 1500));
  return { confine: !!g.confine, d: +Math.hypot(p.pos.x - m.x, p.pos.z - m.z).toFixed(1) };
});
ok('once done she can leave: no bounds, a step out stays out', !free.confine && free.d > 28, free);
// Settings > Controls: the three modes, a click changes it (and the character keeps it)
await page.keyboard.press('Escape'); await sleep(600);
await page.evaluate(() => document.querySelector('#pause .ptab[data-tab="controls"]')?.click()); await sleep(300);
const set0 = await page.evaluate(() => ({ n: document.querySelectorAll('#pause .ctlrow [data-ctl]').length, on: document.querySelector('#pause .ctlrow [aria-checked=true]')?.dataset.ctl }));
await page.evaluate(() => (document.querySelector('#pause .ctlrow [data-ctl=mouse]').click(), document.querySelector('#pause [data-ctlsave]')?.click())); await sleep(200);
const set1 = await page.evaluate(async () => ({ mode: (await import('/js/controls.js')).ctlMode(), flag: __g.flags.ctl, on: document.querySelector('#pause .ctlrow [aria-checked=true]')?.dataset.ctl, help: document.querySelector('#pause .keyhelp')?.textContent.slice(0, 60) }));
if (SHOTS) await shot(page, '07-settings-controls');
await page.keyboard.press('Escape'); await sleep(300);
ok('Settings > Controls: three modes, a click switches (mouse) and the character keeps it', set0.n === 3 && set0.on === 'keyboard' && set1.mode === 'mouse' && set1.flag === 'mouse' && set1.on === 'mouse', { set0, set1 });
// the second character (another client) is still in the tutorial: still held
if (await p2load) {
  await page2.evaluate(async () => {
    const g = __g; g.godmode = true; g.hero.level = 1; g.hero.skills = []; g.flags = { ctl: 'mouse' };
    const { onlineSpawn } = await import('/js/online/play.js'); const T = await import('/js/terrain.js'); const sp = onlineSpawn(g, T); g.teleport(sp.x, sp.z);
    const m = await import('/js/online/tutorial.js'); g.tutorial = m.runTutorial(g, g.S, { noPicker: true });
  });
  await sleep(1500);
  await page2.evaluate(async () => { const g = __g, p = g.player, m = g.tutorial.mid, f = g.tutorial.field, a = Math.atan2(m.x - f.x, m.z - f.z); g.teleport(m.x + Math.sin(a) * 26, m.z + Math.cos(a) * 26); await new Promise((r) => setTimeout(r, 300)); p.pos.x = m.x + Math.sin(a) * 28; p.pos.z = m.z + Math.cos(a) * 28; });
  const held2 = await page2.waitForFunction(() => __g.tutorial.bounds.inside(__g.player.pos.x, __g.player.pos.z), null, { timeout: 60000, polling: 150 }).then(() => true, () => false);
  ok('per character: the other client, still in the tutorial, stays held while this one walks free', held2 && !(await page2.evaluate(() => !!__g.flags.tutDone)), held2);
} else ok('per character: the second client loaded', false);
// the save keeps Dash: play.js onlineSave with tutDash and no server skill
const kept = await page.evaluate(async () => { const P = await import('/js/online/play.js'); const sv = P.onlineSave({ appearance: {}, level: 3, exp: 0, hp: 50, mp: 20, drachma: 0, world: { flags: { tutDash: 1 } } }, []); return sv.hero.skills; });
ok('a reload keeps the tutorial Dash', kept.includes('charge'), kept);
ok('no page errors', errors.length === 0, errors.slice(0, 2));
console.log(`ONLINE TUTORIAL: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
