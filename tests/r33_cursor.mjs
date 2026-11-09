// v31b (Roy, cursor option 1): the gold dart over the ground, the steel xiphos over a live monster, the dart with a speech
// bubble over someone to talk to, each with a darker pressed twin; the dart over the windows. Runs the real game headless.
//   PORT=8991 node tests/r33_cursor.mjs        SHOTS=<dir> also saves composites (the cursor drawn in, as the OS would)
// Prints one line per check and "R33 CURSOR: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8991), SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&god=1&story=ch2&hour=11`, { timeout: 300000 }); // (a loaded machine takes a while to serve the page)
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
await sleep(1500);
// the game draws a frame a second or less on a loaded machine: after a mouse move or a change, wait for the game's own frames
// (the hover is read in its loop, hover.js), as well as the wall-clock pause, before reading what it did (bounded: 60 s)
const frames = (n = 3) => page.evaluate((n) => Promise.race([new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), new Promise((r) => setTimeout(r, 60000))]), n);
const settle = async (ms) => { await sleep(ms); await frames(); };

// the cursor the browser shows at (x, y): the element there and its computed cursor (image-set url 1x, hotspot)
const cursorAt = (x, y) => page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y), c = el ? getComputedStyle(el).cursor : '';
  const m = c.match(/url\("?(data:image\/png;base64,[^")]+)"?\)\s*1(?:x|dppx)/), h = c.match(/\)\s*(\d+)\s+(\d+)\s*,/);
  return { tag: el ? el.tagName + (el.id ? '#' + el.id : '') : '', cls: el?.id === 'view' ? el.className : null, url: m ? m[1] : '', hx: h ? +h[1] : 0, hy: h ? +h[2] : 0, twox: /\s2(?:x|dppx)\)/.test(c), raw: c.slice(-40) };
}, [x, y]);
const vars = await page.evaluate(() => Object.fromEntries(['arrow', 'aim', 'aim-hot', 'foe', 'foe-hot', 'talk', 'talk-hot'].map((k) => [k, (getComputedStyle(document.documentElement).getPropertyValue('--cur-' + k).match(/data:image\/png;base64,[^")]+/) || [''])[0]])));
ok('cursors: the sword, the bubble and their pressed twins are made', ['foe', 'foe-hot', 'talk', 'talk-hot'].every((k) => vars[k].length > 100) && new Set(Object.values(vars)).size === 6);
// a composite screenshot: the cursor image the browser would show, drawn where the mouse is
async function shot(name, x, y) {
  if (!SHOTS) return;
  const c = await cursorAt(x, y);
  await page.evaluate(([u, x, y]) => { const i = document.createElement('img'); i.id = 'curshot'; i.src = u; i.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:99999;pointer-events:none;image-rendering:pixelated`; document.body.appendChild(i); return new Promise((r) => (i.complete ? r() : (i.onload = r))); }, [c.url, x - c.hx, y - c.hy]);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.screenshot({ path: `${SHOTS}/${name}-zoom.png`, clip: { x: Math.max(0, x - 160), y: Math.max(0, y - 120), width: 320, height: 240 } });
  await page.evaluate(() => document.getElementById('curshot')?.remove());
}
// where a thing stands on the screen (its rig's middle), through the camera the hover check uses
await page.evaluate(async () => { const THREE = await import('/js/three.module.min.js'); window.__v3 = new THREE.Vector3(); });
const screenOf = (expr, up = .6) => page.evaluate(([expr, up]) => {
  const o = eval(expr), e = o.rig.root.matrixWorld.elements, v = window.__v3.set(e[12], e[13] + up, e[14]).project(__g.hover.cam);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
}, [expr, up]);

// ---- a wolf out of town: sword over it, darker sword while pressed; the plain dart beside it
await page.evaluate(() => {
  const g = __g, p = g.player; g.storyFight = true; // (out of town peace, as a fight would be)
  for (const e of g.enemies) { e.hp = 0; e.dead = true; } g.enemies = g.enemies.filter((e) => !e.dead);
  const f = p.facing || 0, x = p.pos.x + Math.sin(f) * 4.5, z = p.pos.z + Math.cos(f) * 4.5;
  const e = g.spawnEnemy('wolf', x, z, { level: 1, spawnFx: false }); e.maxHp = e.hp = 1e12; e.state = 'idle'; window.__wolf = e;
  g.updaters.push({ fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.state = 'idle'; e.cd = 9; return true; } });
});
await settle(1200);
let w = await screenOf('__wolf');
await page.mouse.move(w.x, w.y); await settle(350);
let c = await cursorAt(w.x, w.y);
ok('wolf: #view takes hot-foe', /hot-foe/.test(c.cls), c.cls);
ok('wolf: the sword cursor shows (hotspot at its tip, 2x for hi-DPI)', c.url === vars.foe && c.hx === 3 && c.hy === 3 && c.twox, c.raw);
await shot('monster-day', w.x, w.y);
await page.mouse.down(); await settle(120);
c = await cursorAt(w.x, w.y);
ok('wolf: pressed shows the darker sword', c.url === vars['foe-hot'], c.raw);
await shot('monster-day-press', w.x, w.y);
await page.mouse.up(); await settle(200);
// empty ground: well to the side of V and the wolf
const gx = 200, gy = 560;
await page.mouse.move(gx, gy); await settle(350);
c = await cursorAt(gx, gy);
ok('ground: no hover class, the gold dart', !/hot-/.test(c.cls) && c.url === vars.aim, `${c.cls} ${c.raw}`);
await shot('ground', gx, gy);
await page.mouse.down(); await settle(120);
c = await cursorAt(gx, gy);
ok('ground: pressed shows the darker dart', c.url === vars['aim-hot']);
await page.mouse.up(); await settle(200);
// at night
await page.evaluate(() => { __g.world.sky.hour = 22.5; }); await settle(1500);
w = await screenOf('__wolf');
await page.mouse.move(w.x, w.y); await settle(350);
c = await cursorAt(w.x, w.y);
ok('wolf at night: the sword', c.url === vars.foe);
await shot('monster-night', w.x, w.y);
await page.evaluate(() => { __g.world.sky.hour = 11; }); await settle(800);
// before she is armed (the opening) a click does not swing: no sword (the same rule as g.townPeace, both in main.js loop)
await page.mouse.move(w.x, w.y); await settle(300);
const peace = await page.evaluate(async () => { const r = __g.player.rig, was = r.unarmed, frame = () => new Promise((q) => requestAnimationFrame(q)); r.unarmed = true; const s = []; for (let i = 0; i < 6; i++) { await new Promise((q) => setTimeout(q, 120)); await frame(); s.push(__g.hover.state || '-'); } r.unarmed = was; return s; }); // (each look after a frame of the game's own)
ok('wolf while a click would not swing: no sword', peace.slice(2).every((x) => x !== 'foe'), peace.join(','));
await page.evaluate(() => { __g.storyFight = true; const e = __wolf; e.hp = 0; e.dead = true; __g.enemies = __g.enemies.filter((q) => !q.dead); });
await settle(400);
await page.mouse.move(w.x, w.y); await settle(350);
c = await cursorAt(w.x, w.y);
ok('a dead wolf: the dart again', !/hot-/.test(c.cls), c.cls);

// ---- someone to talk to: a villager in the nearest village
const vil = await page.evaluate(async () => {
  const g = __g, T = await import('/js/terrain.js'), p = g.player.pos;
  const pl = Object.values(T.PLACES).filter((q) => (q.kind === 'village' || q.kind === 'town') && q.x != null).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  for (const q of pl.slice(0, 4)) {
    await g.teleport(q.x + 6, q.z + 6);
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const v = [...g.villagers.values()].filter((n) => !n.hidden && !n.asleep && n.rig.root.visible && n.interact && !n.inside && !n.badge).sort((a, b) => Math.hypot(a.pos.x - g.player.pos.x, a.pos.z - g.player.pos.z) - Math.hypot(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z))[0];
      if (v && Math.hypot(v.pos.x - g.player.pos.x, v.pos.z - g.player.pos.z) < 30) {
        // stand V a few metres from her, facing her, and keep her still
        const a = Math.atan2(g.player.pos.x - v.pos.x, g.player.pos.z - v.pos.z);
        await g.teleport(v.pos.x + Math.sin(a) * 4, v.pos.z + Math.cos(a) * 4);
        window.__vil = v; const x = v.pos.x, z = v.pos.z;
        g.updaters.push({ fn: () => { if (window.__vil !== v) return false; v.pos.x = x; v.pos.z = z; return true; } });
        return { place: q.name?.en || q.name || '', id: v.id, role: v.role };
      }
    }
  }
  return null;
});
ok('a villager to talk to was found', !!vil, JSON.stringify(vil));
if (vil) {
  await settle(1500);
  const v = await screenOf('__vil', .9);
  await page.mouse.move(v.x, v.y); await settle(400);
  c = await cursorAt(v.x, v.y);
  ok('villager: #view takes hot-npc', /hot-npc/.test(c.cls), c.cls);
  ok('villager: the dart with the speech bubble', c.url === vars.talk && c.hx === 1 && c.hy === 1, c.raw);
  await shot('npc', v.x, v.y);
  await page.mouse.down(); await settle(120);
  c = await cursorAt(v.x, v.y);
  ok('villager: pressed shows the darker bubble', c.url === vars['talk-hot']);
  await page.mouse.up(); await settle(300);
  await page.mouse.move(v.x, v.y + 260); await settle(400);
  c = await cursorAt(v.x, v.y + 260);
  ok('beside her: the dart', !/hot-/.test(c.cls), c.cls);
}

// ---- over a window: the dart, never the system cursor; and no sword or bubble kept under it
await page.evaluate(() => { window.__vil = null; });
await page.evaluate(() => __g.ui.invBtn.click()); await settle(900); // the satchel
const win = await page.evaluate(() => { const el = document.getElementById('inventory'); if (!el || !el.offsetWidth) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width * .78), y: Math.round(r.y + 30), id: 'inventory' }; });
ok('a window opened', !!win, JSON.stringify(win));
if (win) {
  await page.mouse.move(win.x, win.y); await settle(400);
  c = await cursorAt(win.x, win.y);
  ok('window: the gold dart (not the system cursor)', c.url === vars.arrow || c.url === vars.aim, `${c.tag} ${c.raw}`);
  ok('window: no hover class left on the view', await page.evaluate(() => !/hot-/.test(document.getElementById('view').className)));
  await shot('window', win.x, win.y);
}
// every visible element in the open UI shows a game cursor (none falls back to the browser's own)
const sys = await page.evaluate(() => [...document.querySelectorAll('#ui *')].filter((e) => e.offsetWidth && getComputedStyle(e).pointerEvents !== 'none' && !/image-set|url\(/.test(getComputedStyle(e).cursor) && !['auto', 'text'].includes(getComputedStyle(e).cursor)).slice(0, 8).map((e) => e.tagName + '.' + e.className + ':' + getComputedStyle(e).cursor));
ok('window: no element shows a system cursor (a text box keeps its text caret)', sys.length === 0, sys.join(' | '));

ok('no page errors', errors.length === 0, errors[0]?.slice(0, 200));
console.log(`R33 CURSOR: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
