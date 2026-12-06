// nopause (Roy 26.10: "the inventory window should appear in the middle of the screen without the game stopping, in the
// campaign and online alike; the same for skills, for every window, nothing stops. In the campaign only the settings pause;
// online of course not even the settings"). Real game in headless Chromium, campaign and online:
//   1. every window (satchel, skills, map, key window, shop, fusion, quest scroll, skill card, mount card, the how-to card)
//      leaves the game running: game time advances, a wolf keeps moving, and the hero can be hurt under it
//   2. the settings: campaign -> the world stands still (time, the wolf, her health); online -> it runs on
//   3. keys and mouse under a window: WASD still walk her, the satchel's arrows stay the satchel's, a text field keeps its
//      keys, a click on the satchel is not a blow; the map's arrow follows her; a scene puts the satchel and map away;
//      dialogue still holds the fight back (calm); the campaign's x1.5 still toggles
//   4. the satchel is centred at 1280x720 and 1920x1080 (and a screenshot with the world running behind it)
//   PORT=9231 node tests/nopause.mjs     (serves this folder on PORT itself unless something already does)
//   SHOTS=<folder>  where the screenshots go (default: the scratchpad's nopause folder)
// Prints one line per check and "NOPAUSE: n passed, m failed"; exits 1 on any failure. Game time is waited on, never the wall
// clock alone: a crowded machine draws a frame a second or so, and a frame moves the game by 1/20 s at most.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9231);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/nopause';
const ONLY = process.env.ONLY || ''; // 'campaign' or 'online': one mode only
await mkdir(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// the game folder over http (unless PORT is already served)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
const own = await new Promise((r) => { srv.once('error', () => r(false)); srv.listen(PORT, '127.0.0.1', () => r(true)); });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(mode) {
  // a small view while the world is checked (a crowded machine draws it faster); the layout checks resize it
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort()); // (no internet: fonts, update check)
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.addInitScript(() => { try { for (const k of ['so_winpos_v1', 'so_winpos_v2']) localStorage.removeItem(k); } catch { /* */ } });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=30&story=ch2&lang=en&gfx=low&place=larisa&dx=60&dz=60&mode=${mode}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && !__g.paused, null, { timeout: 300000 });
  // online: a character of 30 with no job meets Chiron at once (jobplaces.js arrive(), since the jobs places merge 61e4e39), and
  // far from Elaia that is a talk that holds the fight (calm) until it is read; this test is about windows, so he has come already
  await page.evaluate(async () => {
    const g = __g; (g.flags.jp ||= {}).chironMet = 1;
    const w0 = Date.now(); while (g.jobPlaces?.people?.arriving && Date.now() - w0 < 120000) { g.ui?._adv?.(); await new Promise((r) => setTimeout(r, 300)); }
  });
  await sleep(1500);
  // test hooks: count every 'attack' edge (a blow), and keep a handle on the input module (the game's own instance)
  await page.evaluate(async () => {
    const I = await import('/js/input.js'); window.__I = I; window.__atk = 0;
    const add = I.input.edges.add.bind(I.input.edges); I.input.edges.add = (v) => { if (v === 'attack') window.__atk++; return add(v); };
    const g = __g; g.godmode = false; g.storyFight = false;
    for (const e of g.enemies) { e.hp = 0; e.dead = true; e.dispose?.(); } g.enemies = g.enemies.filter((e) => !e.dead);
    if (g.spawner) g.spawner.lull = 1e9; // (only the test's own wolf near her)
  });
  return { ctx, page, errors };
}

// a fresh wolf `d` m in front of her, hunting her; her health full and nothing guarding her
const wolf = (page, d = 1.3) => page.evaluate((d) => {
  const g = __g, p = g.player, H = g.hero;
  for (const e of g.enemies) { e.hp = 0; e.dead = true; e.dispose?.(); } g.enemies = g.enemies.filter((e) => !e.dead);
  H.hp = H.maxHp; p.inv = 0; g.godmode = false;
  const f = p.facing || 0, e = g.spawnEnemy('wolf', p.pos.x + Math.sin(f) * d, p.pos.z + Math.cos(f) * d, { level: 30 });
  e.frozen = false; e.state = 'chase'; e.aggroBonus = 60; window.__wolf = e;
  return true;
}, d);
// watch the world for up to `cap` ms of wall time (or until she has been hurt and `gt` s of game time went by)
const watch = (page, gt = 1, cap = 120000) => page.evaluate(async ([gt, cap]) => {
  const g = __g, e = window.__wolf, H = g.hero, sky = g.world?.sky;
  const t0 = g.time, h0 = sky?.hour ?? 0, hp0 = H.hp, x0 = e.pos.x, z0 = e.pos.z, w0 = Date.now();
  let hpMin = hp0, moved = 0, calm = false;
  while (Date.now() - w0 < cap) {
    await new Promise((r) => setTimeout(r, 150));
    hpMin = Math.min(hpMin, H.hp); moved = Math.max(moved, Math.hypot(e.pos.x - x0, e.pos.z - z0)); calm ||= !!g.calm?.on;
    if (hpMin < hp0 && g.time - t0 >= gt && moved > .02) break;
    if (H.hp < H.maxHp * .4) H.hp = H.maxHp; // (never let her fall: a fall is a scene, and a scene puts windows away)
  }
  return { dt: +(g.time - t0).toFixed(3), dh: +((sky?.hour ?? 0) - h0).toFixed(5), hurt: +(hp0 - hpMin).toFixed(1), moved: +moved.toFixed(3), calm, wall: Date.now() - w0, paused: g.paused };
}, [gt, cap]);
const runs = (r) => r.dt > 0 && r.moved > .02 && r.hurt > 0 && !r.calm && !r.paused;
const stands = (r) => r.dt === 0 && r.moved === 0 && r.hurt === 0;

// every window: how to open it, whether it is open, how to close it
const WINDOWS = [
  { id: 'satchel', open: () => __g.ui.invBtn.click(), is: () => __g.ui.invOpen && !!document.querySelector('#inventory .invbook'), close: () => __g.ui.closeInventory() },
  { id: 'skills', open: () => __g.ui.toggleSkills(), is: () => (__g.ui.skillsOpen && !!document.getElementById('skillwin')) || !!document.getElementById('dpwin'), close: () => { if (document.getElementById('dpwin')) __g.ui.toggleSkills(); else __g.ui.closeSkills(); } }, // (campaign: K's window is Divine Paths, js/divine/draft.js)
  { id: 'map', open: () => __g.ui.mapBtn.click(), is: () => __g.ui.mapOpen && !!document.getElementById('worldmap'), close: () => __g.ui.closeMap() },
  { id: 'keys', open: () => __g.openKeys(), is: () => !!document.getElementById('keybinds'), close: async () => (await import('/js/keyboard.js')).closeKeyboard() },
  { id: 'shop', open: () => { __g.ui.openShop({ who: 'trader', title: { he: 'חנות', en: 'Shop' }, intro: null, wallet: [], offers: [], sell: null }); }, is: () => !!document.querySelector('#shop.shopov'), close: () => __g.ui.closeShop?.() },
  { id: 'fusion', open: () => { __g.fusion.panel(null); }, is: () => !!document.querySelector('#shop.fusion'), close: () => __g.ui.closeShop?.() },
  { id: 'quest scroll', open: () => { __g.ui.questOffer({ giver: 'hero', title: { he: 'משימה', en: 'A quest' }, text: { he: 'טקסט', en: 'Text' } }); }, is: () => __g.ui.questOpen && !!document.getElementById('questoffer'), close: () => __g.ui.closeQuestOffer?.() },
  { id: 'skill card', open: () => { __g.showSkillHow(); }, is: () => !!document.getElementById('skillhow'), close: () => document.querySelector('#skillhow [data-a=go]')?.click() },
  { id: 'mount card', open: () => { __g.vehicles.showHelp(); }, is: () => !!document.getElementById('mounthelp'), close: () => document.querySelector('#mounthelp [data-a=go]')?.click() },
];

async function windows(mode, page) {
  for (const W of WINDOWS) {
    await wolf(page);
    await page.evaluate(W.open); await sleep(700);
    const isOpen = await page.evaluate(W.is);
    if (!isOpen) { ok(`${mode}: ${W.id} opens`, false); continue; }
    const r = await watch(page);
    ok(`${mode}: ${W.id} open, the game runs on (time, the wolf, she can be hurt)`, runs(r), JSON.stringify(r));
    await page.evaluate(W.close); await sleep(400);
    ok(`${mode}: ${W.id} closes`, !(await page.evaluate(W.is)));
  }
}

// the settings window (Esc): campaign -> it pauses; online -> it does not. Online, the how-to card it holds does not either
async function settings(mode, page) {
  await wolf(page);
  await page.keyboard.press('Escape'); await page.waitForSelector('#pause', { timeout: 30000 }); await sleep(500);
  const head = await page.$eval('#pause h2', (h) => h.textContent);
  if (mode === 'campaign') {
    const r = await watch(page, 1, 12000);
    ok('campaign: the settings pause the game (time, the wolf, her health all stand still)', stands(r) && r.paused, JSON.stringify(r));
    ok('campaign: the settings window says Paused', /Paused/.test(head), head);
    await page.click('#pause [data-a=how]'); await page.waitForSelector('#howto', { timeout: 20000 });
    const h = await watch(page, 1, 8000);
    ok('campaign: How to play (from the settings) stays paused', stands(h) && h.paused, JSON.stringify(h));
    await page.keyboard.press('Escape'); await page.waitForSelector('#pause', { timeout: 20000 }); await sleep(300); // Esc: back to the settings
    ok('campaign: Esc on How to play goes back to the settings', !(await page.$('#howto')) && !!(await page.$('#pause')));
  } else {
    const r = await watch(page);
    ok('online: the settings do not pause (time, the wolf, she can be hurt)', runs(r), JSON.stringify(r));
    ok('online: the settings window says Settings, not Paused', /Settings/.test(head) && !/Paused/.test(head), head);
    ok('online: the HUD button reads Settings', await page.evaluate(() => /Settings/.test(__g.ui.pauseBtn.title + __g.ui.pauseBtn.getAttribute('aria-label'))));
    await page.click('#pause [data-a=how]'); await page.waitForSelector('#howto', { timeout: 20000 });
    await wolf(page);
    const h = await watch(page);
    ok('online: How to play (from the settings) does not pause either', runs(h), JSON.stringify(h));
    await page.keyboard.press('Escape'); await page.waitForSelector('#pause', { timeout: 20000 }); await sleep(300);
  }
  await page.keyboard.press('Escape'); await sleep(600);
  ok(`${mode}: Esc closes the settings and the game is not paused`, !(await page.$('#pause')) && !(await page.evaluate(() => __g.paused)));
}

// keys and mouse under the satchel; the map's arrow; a scene; dialogue; x1.5
async function controls(mode, page) {
  await page.evaluate(() => { for (const e of __g.enemies) { e.hp = 0; e.dead = true; e.dispose?.(); } __g.enemies = __g.enemies.filter((e) => !e.dead); });
  // a click on the game itself is a blow (control); a click on the satchel is not
  const spot = await page.evaluate(() => { for (let y = 60; y < innerHeight - 60; y += 23) for (let x = 40; x < innerWidth - 40; x += 29) if (document.elementFromPoint(x, y)?.id === 'view') return [x, y]; return [innerWidth / 2, innerHeight / 3]; }); // (the game view itself, no HUD there)
  await page.evaluate(() => { window.__atk = 0; }); await page.mouse.click(spot[0], spot[1]); await sleep(200);
  const atkCanvas = await page.evaluate(() => window.__atk);
  await page.evaluate(() => __g.ui.invBtn.click()); await sleep(800);
  const bb = await page.locator('#inventory .invbook').boundingBox();
  await page.evaluate(() => { window.__atk = 0; });
  await page.mouse.click(bb.x + bb.width / 2, bb.y + 20); await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height - 30); await sleep(300);
  ok(`${mode}: a click on the game is a blow, a click on the satchel is not`, atkCanvas > 0 && (await page.evaluate(() => window.__atk)) === 0, `canvas ${atkCanvas}`);
  // the satchel's own keys stay the satchel's; WASD still walk her
  await page.evaluate(() => { __g.ui.invOpen || __g.ui.invBtn.click(); document.querySelector('#inventory .invbook')?.focus(); }); await sleep(300);
  const arrow = await page.evaluate(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const b = document.activeElement; const ins = !!b?.closest('#inventory'); return { ins }; });
  await page.keyboard.down('ArrowLeft'); await sleep(250);
  const arrowHeld = await page.evaluate(() => __I.input.keys.has('ArrowLeft'));
  await page.keyboard.up('ArrowLeft');
  ok(`${mode}: an arrow key in the satchel stays the satchel's (it does not walk her)`, arrow.ins && !arrowHeld, JSON.stringify({ ...arrow, arrowHeld }));
  const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, t: __g.time }));
  await page.keyboard.down('KeyW');
  const walked = await page.evaluate(async (p0) => { const w0 = Date.now(); let d = 0; while (Date.now() - w0 < 90000 && d < .3) { await new Promise((r) => setTimeout(r, 150)); d = Math.hypot(__g.player.pos.x - p0.x, __g.player.pos.z - p0.z); } return { d: +d.toFixed(2), held: __I.input.keys.has('KeyW'), open: __g.ui.invOpen }; }, p0);
  await page.keyboard.up('KeyW');
  ok(`${mode}: W walks her with the satchel open`, walked.d >= .3 && walked.held && walked.open, JSON.stringify(walked));
  // a text field keeps every key
  const typed = await page.evaluate(async () => {
    const i = document.createElement('input'); i.id = 'nptext'; document.querySelector('#inventory .invhead').appendChild(i); i.focus();
    return true;
  });
  await page.keyboard.down('KeyW'); await sleep(200);
  const tf = await page.evaluate(() => ({ held: __I.input.keys.has('KeyW'), focus: document.activeElement?.id }));
  await page.keyboard.up('KeyW'); await page.evaluate(() => document.getElementById('nptext')?.remove());
  ok(`${mode}: a text field keeps its keys (W types, she does not walk)`, typed && tf.focus === 'nptext' && !tf.held, JSON.stringify(tf));
  // a scene starting under the satchel puts it away
  await page.evaluate(() => { __g.ui.invOpen || __g.ui.invBtn.click(); }); await sleep(400);
  const scene = await page.evaluate(async () => { const g = __g; g.cutscene = true; const w0 = Date.now(); while (g.ui.invOpen && Date.now() - w0 < 60000) await new Promise((r) => setTimeout(r, 100)); const shut = !g.ui.invOpen; g.cutscene = false; return shut; });
  ok(`${mode}: a scene starting under the satchel puts it away`, scene);
  // the map: her arrow follows her while it is open
  await page.evaluate(() => __g.ui.mapBtn.click()); await sleep(1500);
  const mp = await page.evaluate(async () => {
    const g = __g, el = () => document.querySelector('#worldmap .mk.t-player'), tr0 = el()?.style.transform;
    g.player.pos.x += 40; g.player.snapGround?.();
    const w0 = Date.now(); while (el()?.style.transform === tr0 && Date.now() - w0 < 60000) await new Promise((r) => setTimeout(r, 150));
    return { tr0, tr1: el()?.style.transform };
  });
  ok(`${mode}: the open map's arrow follows her`, !!mp.tr0 && mp.tr1 !== mp.tr0, JSON.stringify(mp));
  await page.evaluate(() => __g.ui.closeMap());
  // dialogue still holds the fight back (unchanged: story talk keeps its calm)
  await wolf(page, 4);
  const talk = await page.evaluate(async () => {
    const g = __g; g.S.say('hero', { he: 'בדיקה', en: 'A test line.' });
    const w0 = Date.now(); while (!g.calm?.on && Date.now() - w0 < 60000) await new Promise((r) => setTimeout(r, 100));
    const on = { calm: !!g.calm?.on, cut: !!g.cutscene, inv: g.player.inv > 0 };
    for (let i = 0; i < 4 && g.ui._adv; i++) { g.ui._adv(); await new Promise((r) => setTimeout(r, 200)); }
    return on;
  });
  ok(`${mode}: dialogue still calms the fight (as before)`, talk.calm && talk.cut && talk.inv, JSON.stringify(talk));
  // Esc closes the newest first: the satchel opened over the mount card goes, then the card
  await page.evaluate(() => { __g.vehicles.showHelp(); }); await sleep(500);
  await page.evaluate(() => __g.ui.invBtn.click()); await sleep(800);
  const both = await page.evaluate(() => !!document.getElementById('mounthelp') && __g.ui.invOpen);
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !__g.ui.invOpen, null, { timeout: 60000 }).catch(() => {});
  const one = await page.evaluate(() => ({ inv: __g.ui.invOpen, card: !!document.getElementById('mounthelp') }));
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('mounthelp'), null, { timeout: 60000 }).catch(() => {});
  const none = await page.evaluate(() => ({ card: !!document.getElementById('mounthelp'), pause: !!document.getElementById('pause') }));
  ok(`${mode}: Esc closes the satchel over the mount card first, then the card`, both && !one.inv && one.card && !none.card && !none.pause, JSON.stringify({ both, one, none }));
  if (mode === 'campaign') {
    // the x1.5 key (left Ctrl, on release) still works, a window open or not
    await page.evaluate(() => __g.ui.invBtn.click()); await sleep(500);
    const f0 = await page.evaluate(() => !!__g.fast);
    await page.keyboard.press('ControlLeft'); await sleep(600);
    const f1 = await page.evaluate(() => !!__g.fast);
    await page.keyboard.press('ControlLeft'); await sleep(600);
    ok('campaign: the x1.5 key still toggles (with the satchel open)', f1 !== f0 && (await page.evaluate(() => !!__g.fast)) === f0, `${f0} -> ${f1}`);
    await page.evaluate(() => __g.ui.closeInventory());
  }
}

// the satchel in the middle of the screen
async function centred(mode, page, shot) {
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h }); await sleep(800);
    await page.evaluate(() => { if (!__g.ui.invOpen) __g.ui.invBtn.click(); }); await sleep(900);
    const r = await page.evaluate(() => { const b = document.querySelector('#inventory .invbook').getBoundingClientRect(); return { cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: b.width, h: b.height, top: b.top, bottom: b.bottom, vw: innerWidth, vh: innerHeight }; });
    ok(`${mode}: the satchel is centred at ${w}x${h}`, Math.abs(r.cx - r.vw / 2) <= 2 && Math.abs(r.cy - r.vh / 2) <= 2 && r.top >= 0 && r.bottom <= r.vh, JSON.stringify(r));
    if (shot && w === 1280) {
      // the world running behind it: wolves on both sides of the satchel (screen left and right of her), running in at her;
      // two shots a moment of game time apart
      await page.evaluate(() => {
        const g = __g, p = g.player, y = g.cam.yawCur; g.hero.hp = g.hero.maxHp; p.inv = 0;
        for (const e of g.enemies) { e.hp = 0; e.dead = true; e.dispose?.(); } g.enemies = g.enemies.filter((e) => !e.dead);
        for (const [s, d, up] of [[1, 9, 0], [-1, 10, -2], [1, 13, 3]]) { const x = p.pos.x + Math.cos(y) * s * d + Math.sin(y) * up, z = p.pos.z - Math.sin(y) * s * d + Math.cos(y) * up; const e = g.spawnEnemy('wolf', x, z, { level: 30 }); e.frozen = false; e.state = 'chase'; e.aggroBonus = 60; }
      });
      await page.waitForFunction(() => __g.enemies.every((e) => e.state !== 'spawn'), null, { timeout: 60000 }).catch(() => {});
      const t0 = await page.evaluate(() => __g.time);
      await page.screenshot({ path: `${SHOTS}/${mode}_satchel_1280_a.png`, timeout: 240000 });
      await page.waitForFunction((t0) => __g.time - t0 > .6, t0, { timeout: 120000 }).catch(() => {});
      await page.screenshot({ path: `${SHOTS}/${mode}_satchel_1280_b.png`, timeout: 240000 });
      console.log(`  .. shots: ${SHOTS}/${mode}_satchel_1280_a.png, _b.png (game time +${(await page.evaluate(() => __g.time)) - t0})`);
    }
    await page.evaluate(() => __g.ui.closeInventory()); await sleep(300);
  }
  await page.setViewportSize({ width: 640, height: 360 }); await sleep(500);
}

for (const mode of ['campaign', 'online']) {
  if (ONLY && ONLY !== mode) continue;
  let B = null;
  try {
    B = await boot(mode);
    console.log(`.. ${mode} up`);
    await windows(mode, B.page);
    await settings(mode, B.page);
    await controls(mode, B.page);
    await centred(mode, B.page, true);
    ok(`${mode}: no page errors`, !B.errors.length, B.errors[0]?.slice(0, 200));
  } catch (e) { fail++; console.log(`FAIL  ${mode} (crashed) ${e.stack || e}`); }
  finally { await B?.ctx.close(); }
}
await browser.close(); if (own) srv.close();
console.log(`NOPAUSE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
