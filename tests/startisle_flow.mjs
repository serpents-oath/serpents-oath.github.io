// BETA ONLINE, the starting island (Roy 05.11, starting-island-brief.md): a new character's whole way through Prote.
//   1. spawn     a new character (no place saved) wakes on the island, outside the copied village (statue, fence, Kleon's
//                lessons), facing its houses; the old village beside Elaia is not laid out any more
//   2. hidden    the world map paints the island as sea and shows none of its places (checked once she is across); nothing of
//                it on the mainland map's road layer. Roy 07.11: on the island the map opens and shows the island alone
//                (tests/startisle_isle2.mjs has the whole of it)
//   3. masters   all four stand on their daises in the Circle (Roy 07.11: four, one a profession); each demonstration opens a
//                live stage (her own body with the path's weapon, the skill's own pose, the game's skill light), steps /
//                pauses / mutes / closes (Esc too), and leaves nothing behind; the four seen move the first quest on
//   4. quests    Phaedra's line and Lykon's line, kill by kill and talk by talk, the levels each one asks, the EXP they give
//                (with the kills' own EXP: she reaches level 8+ before the letter and ~10 after it)
//   5. boat      the watch-fire, Lykon's letter, the boatman: two clicks at once sail once; she lands on Elaia's quay facing the
//                town, the flag saved, the quest at Chiron, Chiron on the square; a third click does nothing; a reload that
//                finds her back on the island puts her on the quay; the map opens again; Chiron takes the letter
//   6. falls     a fall on the island wakes her on the island; off it, the old rule
//   PORT=9611 node tests/startisle_flow.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9611);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
page.on('console', (m) => { if (/\[startisle\]|si demo/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
const until = async (fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };

// ---- a new character: level 1, nothing done; the talks answered by script (what was said is kept), the toasts kept
await page.evaluate(async () => {
  const g = __g; g.godmode = true;
  g.hero.level = 1; g.hero.exp = 0; g.flags = {}; g.quests.act = {}; g.quests.done = new Set();
  window.__said = []; window.__answers = []; window.__toasts = [];
  const t0 = g.ui.toast; g.ui.toast = (h, ...a) => { __toasts.push(String(h)); return t0(h, ...a); };
  g.S.say = async (who, l) => { __said.push([who, l?.en]); };
  g.S.talk = async (lines) => { for (const [w, l] of lines) __said.push([w, l?.en]); };
  g.S.choose = async (who, l, opts) => { __said.push([who, l?.en, opts.map((o) => o.en)]); return __answers.length ? __answers.shift() : 0; };
});

// ---- 1. spawn
const sp = await page.evaluate(async () => {
  const g = __g, { onlineSpawn } = await import('/js/online/play.js'), T = await import('/js/terrain.js'), SI = await import('/js/startisle.js');
  const at = onlineSpawn(g, T); g.teleport(at.x, at.z); g.player.facing = at.facing;
  const H = g.poiHamlets.find((h) => h.start), E = T.PLACES.elaia;
  const nearElaia = g.poiHamlets.filter((h) => Math.hypot(h.cx - E.x, h.cz - E.z) < 700).map((h) => h.id);
  return { at, isle: SI.onIsle(at.x, at.z), H: H && { id: H.id, isle: H.isle, plaza: !!H.plaza, fence: H.fence?.panels, lots: H.lots.length, d: Math.hypot(at.x - H.cx, at.z - H.cz) }, nearElaia, faces: Math.abs(Math.atan2(Math.sin(Math.atan2(H.cx - at.x, H.cz - at.z) - at.facing), Math.cos(Math.atan2(H.cx - at.x, H.cz - at.z) - at.facing))) };
});
ok('a new character wakes on the island, by the copied village (start, plaza, fence, houses)', sp.isle && sp.H?.isle && sp.H.id === 'hamletStart' && sp.H.plaza && sp.H.fence >= 15 && sp.H.lots > 20 && sp.H.d < 70, sp);
ok('she faces the village', sp.faces < .3, sp.faces);
ok('beside Elaia no start village is laid out any more (Stage G)', !sp.nearElaia.includes('hamletStart'), sp.nearElaia);
await sleep(4000);
const vil = await page.evaluate(async () => {
  const g = __g, { input, held, moveVector } = await import('/js/input.js'), m = await import('/js/online/tutorial.js');
  const tu = m.runTutorial(g, g.S, { input, running: () => false }); g.tutorial = tu;
  const H = g.poiHamlets.find((h) => h.start), st = g.statue?.at, e = tu?.elder?.pos;
  return { tut: !!tu, here: g.startIsle.here(), statue: !!st && Math.hypot(st.x - H.cx, st.z - H.cz) < 6, elder: !!e && Math.hypot(e.x - H.cx, e.z - H.cz) < 20 };
});
ok("Elder Kleon's lessons run in the island village, the statue in its middle", vil.tut && vil.here && vil.elder && vil.statue, vil);
// (the lessons themselves: tests/online_tutorial.mjs) done; Kleon sends her to the Circle
const t1 = await page.evaluate(() => { const g = __g; g.flags.tutDone = 1; delete g.flags.tut; g.startIsle.afterTutorial(); return { act: Object.keys(g.quests.act), step: g.quests.extStep('q_si_masters'), kleon: g.startIsle.kleonEnd.map((l) => l.en).join(' ') }; });
ok("after the lessons: Kleon's last words send her to the Circle, the quest 'Four Paths' starts", t1.act.includes('q_si_masters') && t1.step === 'masters' && /Circle of the Masters/.test(t1.kleon), t1);

// ---- 2. hidden from the world map (the mainland's); on the island the map shows the island alone (Roy 07.11)
await until(() => __g.map.done, null, 300);
const mp = await page.evaluate(async () => {
  const g = __g, SI = await import('/js/startisle.js'), T = await import('/js/terrain.js'), c = SI.isleCentre(), v = SI.siteOf('village');
  const N = g.map.canvas.width, px = (x, z) => { const d = g.map.ctx.getImageData(Math.floor((x + T.HALF) / T.SIZE * N), Math.floor((z + T.HALF) / T.SIZE * N), 1, 1).data; return [d[0], d[1], d[2]]; };
  const mini = g.map.markers().filter((m) => m.x != null && SI.onIsle(m.x, m.z)).length;
  const was = g.ui.mapOpen; __toasts.length = 0;
  document.dispatchEvent(new KeyboardEvent('keydown', {})); // (nothing)
  g.ui.mapBtn?.onclick?.();
  const opened = !!g.ui.mapOpen, o = g.map.options(), isleOnly = o.markers.every((m) => SI.onIsle(m.x, m.z)), b = o.bounds; if (opened) g.ui.mapBtn.onclick();
  return { village: px(v.x, v.z), centre: px(c.x, c.z), sea: px(c.x + 1100, c.z + 300), mini, opened, isleOnly, marks: o.markers.length, isleBounds: Math.abs(b.x1 - b.x0 - 2 * SI.ISLE.R) < 1 && Math.abs((b.x0 + b.x1) / 2 - c.x) < 1, was, toast: __toasts.join(' | '), roads: T.roads.filter((r) => r.isle).length };
});
const seaLike = (p) => p[2] > p[0] && p[2] >= p[1] - 25; // the map's sea: blue over red
ok('the world map paints the island as open sea', seaLike(mp.village) && seaLike(mp.centre), mp);
ok('the minimap keeps its places and people near her', mp.mini > 0, mp);
ok("opening the map on the island: it opens, over the island's own bounds, with the island's marks alone (Roy 07.11)", mp.opened && mp.isleBounds && mp.isleOnly && mp.marks > 0 && !mp.toast, mp);
ok('its roads are laid (and kept off the painted mainland map)', mp.roads >= 3, mp.roads);

// ---- 3. the masters and their demonstrations
const ms = await page.evaluate(() => { const SI = __g.startIsle; return SI.folk.list.filter((p) => p.key.startsWith('si_') && p.def.role === 'isle_master').map((p) => ({ key: p.key, d: Math.hypot(p.x - SI.circle.x, p.z - SI.circle.z) })); });
ok('the four masters stand on their daises in the Circle', ms.length === 4 && ms.every((m) => Math.abs(m.d - 7.2) < .3), ms);
const MASTERS = ['kallimachos', 'atalanta', 'autolycus', 'circe'];
for (const [i, key] of MASTERS.entries()) {
  await page.evaluate((key) => { const p = __g.startIsle.folk.list.find((q) => q.key === 'si_' + key); __g.teleport(p.x + (__g.startIsle.circle.x - p.x) * .3, p.z + (__g.startIsle.circle.z - p.z) * .3); }, key);
  await sleep(1500);
  await page.evaluate((key) => { window.__talk = __g.startIsle.talk.master(key); }, key);
  const opened = await until(() => !!__g.siDemo && !!document.getElementById('si-demo'), null, 30);
  if (!opened) { ok(`${key}: the demonstration opens`, false); continue; }
  if (i === 0) {
    // the first one in full: the stage, a pose, the light, the controls, the keys
    await sleep(600);
    const a = await page.evaluate(() => { const D = __g.siDemo; return { ids: D.ids, inScene: !!D.rig.root.parent && !!D.dummy.root.parent, cut: __g.cutscene, focus: !!__g.cam.focus, buttons: [...document.querySelectorAll('#si-demo button')].map((b) => b.textContent), pose: D.pose, cur: D.cur }; });
    ok(`${key}: a live stage (her body + the path's weapon, a dummy), the game held, the camera on it`, a.inScene && a.cut && a.focus && a.ids.length >= 4 && a.ids[0] === '__basic', a);
    ok(`${key}: the controls: Previous, Replay, Pause, Next, Mute, Close`, a.buttons.length === 6, a.buttons);
    const bp = await page.evaluate(async () => { const D = __g.siDemo; D.replay(); const seen = new Set(); for (let k = 0; k < 20; k++) { await new Promise((r) => setTimeout(r, 50)); if (D.pose) seen.add(D.pose); } return [...seen]; });
    ok(`${key}: the basic attack plays its combo`, bp.includes('attack'), bp);
    await page.evaluate(() => __g.siDemo.next());
    if (process.env.SHOTS) { await sleep(400); await page.screenshot({ path: `${process.env.SHOTS}/startisle-demo.png` }); } // (SHOTS=dir: a picture of the stage)
    await sleep(300);
    const b = await page.evaluate(async () => { const D = __g.siDemo, { SKILLS } = await import('/js/weapons.js'); const poses = new Set(); let fx = 0; for (let k = 0; k < 20; k++) { await new Promise((r) => setTimeout(r, 60)); if (D.pose) poses.add(D.pose); fx = Math.max(fx, D.fx); } return { cur: D.cur, anim: SKILLS[D.cur]?.anim, poses: [...poses], fx, name: document.querySelector('#si-demo .cap b').textContent }; });
    ok(`${key}: Next: the first skill in its own pose, with the game's skill light`, b.cur !== '__basic' && b.poses.includes(b.anim || 'cast') && b.fx > 0 && b.name.length > 2, b);
    const c = await page.evaluate(async () => { const D = __g.siDemo; D.pause(true); const i0 = D.idx; await new Promise((r) => setTimeout(r, 2500)); const held = D.idx === i0; D.pause(false); D.mute(true); const m = D.muted; D.prev(); const back = D.idx; D.replay(); return { held, m, back, txt: document.querySelector('[data-a=mute]').textContent }; });
    ok(`${key}: Pause holds it, Mute toggles (and says so), Previous steps back`, c.held && c.m && c.back === 0 && c.txt === 'Sound', c);
    await page.keyboard.press('ArrowRight'); await sleep(100);
    const k1 = await page.evaluate(() => __g.siDemo?.idx);
    await page.keyboard.press('Escape');
    const closed = await until(() => !__g.siDemo && !document.getElementById('si-demo'), null, 10);
    const after = await page.evaluate(() => ({ cut: __g.cutscene, focus: __g.cam.focus, demoRigs: __g.scene.children.filter((o) => o.userData?.siDemo).length }));
    ok(`${key}: the arrow key steps; Esc closes it and nothing is left (no hold, the camera back)`, k1 === 1 && closed && !after.cut && !after.focus, { k1, after });
  } else {
    const a = await page.evaluate(() => ({ ids: __g.siDemo.ids, master: __g.siDemo.master }));
    ok(`${key}: its own path's reel`, a.master === key && a.ids.length >= 3, a.ids);
    await page.evaluate(() => document.querySelector('#si-demo [data-a=close]').click());
    await until(() => !__g.siDemo, null, 10);
  }
  await page.evaluate(() => window.__talk);
}
const m5 = await page.evaluate(() => ({ step: __g.quests.extStep('q_si_masters'), met: __g.flags.si?.met }));
ok('all four seen: "Four Paths" moves on to Phaedra', m5.step === 'phaedra', m5);

// ---- 4. the quest lines
const kill = (type, n, site) => page.evaluate(async ([type, n, site]) => {
  const g = __g, SI = await import('/js/startisle.js'), { killExp } = await import('/js/pacing.js'), B = await import('/js/online/bestiary.js'), s = SI.siteOf(site);
  const L = B.ROWS.find((r) => r.id === type)?.lv || 1;
  for (let i = 0; i < n; i++) { g.quests.onKill({ type, pos: { x: s.x + i, z: s.z }, level: L }); g.giveExp(killExp(L), null); }
}, [type, n, site]);
const talk = (who) => page.evaluate((who) => __g.startIsle.talk[who](), who);
const state = () => page.evaluate(() => ({ lvl: __g.hero.level, act: Object.fromEntries(Object.entries(__g.quests.act).map(([k, v]) => [k, v.s])), done: [...__g.quests.done].filter((q) => q.startsWith('q_si')) }));
const levels = {};
await talk('phaedra');
let s = await state();
ok('Phaedra: "Four Paths" done, "Nets and Coops" given', s.done.includes('q_si_masters') && s.act.q_si_nets === 0, s);
levels.masters = s.lvl;
await kill('obFieldRat', 4, 'skala'); await kill('obGrainBeetle', 2, 'skala'); await kill('obHenThief', 3, 'skala');
s = await state(); ok('the nets: the kills count, back to Phaedra', s.act.q_si_nets === 2, s);
await talk('phaedra'); s = await state(); levels.nets = s.lvl;
ok('the nets done; "The Last Harvest" given (or its level asked)', s.done.includes('q_si_nets') && (s.act.q_si_crows === 0), s);
await kill('obOliveCrow', 5, 'east'); await kill('obGoose', 3, 'east');
await talk('phaedra'); s = await state(); levels.crows = s.lvl;
ok('the harvest done; "The Stone Walls" given', s.done.includes('q_si_crows') && s.act.q_si_billy === 0, s);
await page.evaluate(() => { __said.length = 0; }); await talk('lykon');
s = await state(); const early = await page.evaluate(() => __said.map((x) => x[1]).join(' '));
ok('Lykon before the walls are done: "Phaedra still needs you"', /Phaedra still needs you/.test(early) && !s.act.q_si_boars, early);
await kill('obBilly', 6, 'ridge');
s = await state(); ok('the walls: the billies count, the step is Lykon', s.act.q_si_billy === 1, s);
await talk('lykon'); s = await state(); levels.billy = s.lvl;
ok('Lykon: the walls done, "The Road to the Tower" given', s.done.includes('q_si_billy') && s.act.q_si_boars === 0, s);
await kill('obOliveBoar', 6, 'east'); await talk('lykon'); s = await state(); levels.boars = s.lvl;
ok('the road done; "Old Tusk" given', s.done.includes('q_si_boars') && s.act.q_si_tusk === 0, s);
await kill('obOldTusk', 1, 'ruins'); await kill('obOliveBoar', 3, 'ruins'); await talk('lykon'); s = await state(); levels.tusk = s.lvl;
ok('Old Tusk done', s.done.includes('q_si_tusk'), s);
if (s.act.q_si_letter == null) { // (under level 8: Lykon asks for it; a little hunting on the island gets her there)
  const said = await page.evaluate(() => __said.slice(-1)[0]?.[1]);
  ok('the letter waits for level 8 (Lykon says so)', /level 8/.test(said || ''), said);
  let n = 0; while ((await state()).lvl < 8 && n < 400) { await kill('obOliveBoar', 5, 'ruins'); n += 5; }
  levels.extraKills = n;
  await talk('lykon'); s = await state();
}
levels.beforeLetter = s.lvl;
ok('"A Letter for Chiron" given at level 8+', s.act.q_si_letter === 0 && s.lvl >= 8, s);
ok('the pacing: about level 8-9 before the letter', levels.beforeLetter >= 8 && levels.beforeLetter <= 10, levels);

// ---- 5. the fire, the letter, the boat
await page.evaluate(() => { const r = __g.startIsle.ruins; __g.teleport(r.x + 2, r.z + 2); });
await sleep(1500);
const fire = await page.evaluate(() => { const it = __g.interactables.find((i) => /watch-fire/.test(typeof i.label === 'function' ? i.label() : '')); if (!it || !it.cond()) return { it: !!it }; it.onUse(); return { it: true, step: __g.quests.extStep('q_si_letter'), lit: !!__g.flags.si.fire }; });
ok('the watch-fire lit at the old tower', fire.step === 'lykon' && fire.lit, fire);
await talk('lykon'); s = await state();
ok("Lykon's letter: the next step is the boat", s.act.q_si_letter === 2, s);
const pre = await page.evaluate(() => { const P = __g.startIsle.folk.list.find((q) => q.key === 'si_boatman'); __g.teleport(P.x + 1.5, P.z + 1); return true; });
await sleep(3000);
const boat = await page.evaluate(async () => {
  const g = __g, SI = await import('/js/startisle.js'); let tps = 0; const tp0 = g.teleport; g.teleport = (...a) => { tps++; return tp0(...a); };
  const lab = g.interactables.find((i) => i.pos === g.startIsle.folk.list.find((q) => q.key === 'si_boatman').pos)?.label?.();
  const t0 = performance.now();
  const a = g.startIsle.talk.boatman(), b = g.startIsle.talk.boatman(); // (two clicks at once)
  await Promise.all([a, b]);
  const AR = SI.arrivalOf(), p = g.player.pos, E = (await import('/js/terrain.js')).PLACES.elaia;
  const r = { label: lab, tps, secs: Math.round((performance.now() - t0) / 100) / 10, left: g.flags.si.left, dQuay: Math.hypot(p.x - AR.x, p.z - AR.z), dElaia: Math.hypot(p.x - E.x, p.z - E.z), here: g.startIsle.here(), step: g.quests.extStep('q_si_letter'), chiron: g.flags.jp?.chironMet, cut: g.cutscene, visible: g.player.rig.root.visible, check: g.checkpoint };
  const third = g.startIsle.talk.boatman(); await third; r.tps2 = tps;
  g.teleport = tp0; return r;
});
ok('the boatman offers "Sail to Elaia"', boat.label === 'Sail to Elaia', boat.label);
ok('two clicks at once: one crossing (one teleport)', boat.tps === 1, boat);
ok("she lands on Elaia's quay, near the town, off the island; the flag set, the checkpoint there", boat.left === 1 && boat.dQuay < 3 && boat.dElaia < 250 && !boat.here && Math.hypot(boat.check.x - 1218.3, boat.check.z + 231.5) < 3, boat);
ok('the quest now at Chiron; Chiron on the square; the game hers again', boat.step === 'chiron' && boat.chiron === 1 && !boat.cut && boat.visible, boat);
ok('a third click (already across) does nothing', boat.tps2 === 1, boat.tps2);
// the map again
const mp2 = await page.evaluate(async () => { const SI = await import('/js/startisle.js'); __g.ui.mapBtn?.onclick?.(); const o = !!__g.ui.mapOpen, opts = __g.map.options(); if (o) __g.ui.mapBtn.onclick(); return { o, isleMarks: opts.markers.filter((m) => m.x != null && SI.onIsle(m.x, m.z)).map((m) => m.id), mainland: opts.bounds.x0 === -5018 }; });
ok("across, the mainland's world map opens, with none of the island's places or people on it", mp2.o && mp2.mainland && mp2.isleMarks.length === 0, mp2);
// a reload that finds her on the island with the flag (the save of the place missed): settled on the quay
const rl = await page.evaluate(async () => { const g = __g, SI = await import('/js/startisle.js'), v = SI.siteOf('skala'); g.teleport(v.x, v.z); g.startIsle.settleOnLoad(); await new Promise((r) => setTimeout(r, 500)); const AR = SI.arrivalOf(); return Math.hypot(g.player.pos.x - AR.x, g.player.pos.z - AR.z); });
ok('a reload half-way (flag saved, still on the island): she is put on the quay, not sent across again', rl < 3, rl);
// Chiron takes the letter
await sleep(3000);
const ch = await page.evaluate(async () => { const g = __g; const r = await g.startIsle.chironHandoff(); return { r, done: g.quests.done.has('q_si_letter'), lvl: g.hero.level, said: __said.slice(-2).map((x) => x[1]) }; });
levels.afterLetter = ch.lvl;
ok("Chiron takes Lykon's letter: the island's last quest done", ch.r && ch.done, ch);
ok('the pacing: about level 9-10 after the letter', ch.lvl >= 9 && ch.lvl <= 11, levels);
console.log('LEVELS', JSON.stringify(levels));

// ---- 6. falls
const fl = await page.evaluate(async () => { const g = __g, SI = await import('/js/startisle.js'), r = SI.siteOf('ruins'), h = g.startIsle.haven(r), off = g.startIsle.haven({ x: 1200, z: -200 }); return { on: !!h && SI.onIsle(h.x, h.z), off }; });
ok('a fall on the island wakes her on the island; off it, the old rule (no island haven)', fl.on && fl.off === null, fl);
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`STARTING ISLAND FLOW: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
