// dragglow68 (Roy 10.11): "Nothing should ever glow while dragging anything" - not on the skill bar, not on the keyboard view's
// keys, not in the satchel. While a skill or an item is dragged, no slot, key, bag cell or worn slot changes its look (computed
// box-shadow, outline, filter, animation, opacity, background) - neither every valid target (the old gold dashed ring) nor the
// one under the pointer (the old solid ring / brightness, and the :hover rings). Only the ghost follows the pointer. The drop
// still lands. Campaign (skill -> bar slot, skill -> keyboard key, draught -> bar potion slot over another bag cell, weapon ->
// her worn slot / figure) and BETA ONLINE (skill -> bar slot, draught -> bar).
//   PORT=9812 node tests/dragglow68.mjs [campaign|online]   (serves this folder on PORT itself)
// Prints one line per check and "DRAGGLOW68: n passed, m failed"; exits 1 on any failure.
import { serve, ROOT } from './jobs_testkit.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9812);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const server = await serve(ROOT, PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 600000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000, polling: 700 });
  await sleep(1200);
  await page.evaluate(() => {
    __g.godmode = true; __g.townPeace = false;
    if (__g.spawner) __g.spawner.update = () => {}; for (const e of __g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } __g.enemies.length = 0;
  });
  return { ctx, page, errors };
}
const ev = (page, f, a) => page.evaluate(f, a);
const rect = (page, sel) => ev(page, (sel) => {
  const e = document.querySelector(sel); if (!e) return null;
  if (e.closest('#keybinds .kbbook') && e.getBoundingClientRect().bottom > innerHeight - 6) e.scrollIntoView({ block: 'nearest' });
  if (e.closest('#inventory .scrolly')) e.scrollIntoView({ block: 'nearest' });
  const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}, sel);

// every place that could light up: the bar's slots (and their icons), the keyboard view's keys and bar, the bag's cells, the worn
// slots and her figure, the skills window's loadout and nodes, the trade window's own side
const WATCH = '#skillbar .slot, #skillbar .slot .ic, #keybinds .kc, #keybinds .kbtray, #keybinds .slot, #keybinds .slot .ic, #keybinds .kchip, #inventory .bcell, #inventory .invpane, '
  + '#inventory .invbook, #previewwin .pdslot, #previewwin .pvview, #skillwin .ls, #skillwin .snode .sic, .trd-side, .trd-cell';
const look = (page, skip) => ev(page, ([W, skip]) => {
  const out = {};
  const els = [...document.querySelectorAll(W)];
  els.forEach((e, i) => {
    if (skip && (e.matches(skip) || e.closest(skip))) return; // (the dragged thing itself is dimmed, as it always was)
    const c = getComputedStyle(e);
    const id = `${e.closest('[id]')?.id || ''}|${e.className}|${e.dataset.k || e.dataset.code || e.dataset.bz || ''}${e.dataset.i || e.dataset.bi || ''}|${e.dataset.slot || e.dataset.id || ''}|${i}`;
    // (an element that runs its own looping animation, such as the ready ultimate's ultglow, changes filter / shadow / opacity by
    // itself all the time: for it only the animation's name and the outline / background are compared)
    const anim = c.animationName !== 'none';
    out[id.replace(/\b(dndsrc|dropok|dropover|dropno|dropno-soft)\b/g, '').replace(/\s+/g, ' ')] = [anim ? '~' : c.boxShadow, `${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}`, anim ? '~' : c.filter, c.animationName, anim ? '~' : c.opacity, c.backgroundColor, c.backgroundImage.slice(0, 80)].join(' ¦ ');
  });
  return out;
}, [WATCH, skip || null]);
const diff = (a, b) => Object.keys(a).filter((k) => k in b && a[k] !== b[k]).map((k) => ({ el: k, before: a[k], during: b[k] }));
const marks = (page) => ev(page, () => [...document.querySelectorAll('.dropok, .dropover, .dropno, .dropno-soft')].filter((e) => !e.classList.contains('dndghost')).map((e) => e.className));
const NEUTRAL = { x: 640, y: 110 };

// press on `from`, pass over each of `via` (looked at on the way), stop on `to`, look, then release
async function dragLook(page, tag, name, from, via, to, skip) {
  await page.mouse.move(NEUTRAL.x, NEUTRAL.y); await sleep(150);
  const a = await rect(page, from);
  if (!ok(`${tag}: ${name}: the source is on the page`, !!a, from)) return;
  const pts = [];
  for (const s of [...via, to]) { const r = await rect(page, s); if (!ok(`${tag}: ${name}: ${s} is on the page`, !!r)) return; pts.push([s, r]); }
  // the baseline: pressed on the source, not moved yet (so the focus a press gives is in it too; the source itself is not compared)
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await sleep(250);
  const before = await look(page, skip);
  await page.mouse.move(a.x + 12, a.y + 8, { steps: 3 }); await sleep(150);
  let ghost = false;
  for (const [s, r] of pts) {
    await page.mouse.move(r.x, r.y, { steps: 6 }); await sleep(250);
    const during = await look(page, skip), d = diff(before, during), m = await marks(page);
    ghost = ghost || await ev(page, () => !!document.querySelector('.dndghost'));
    ok(`${tag}: ${name}: over ${s} nothing glows (no slot / key / cell looks different)`, d.length === 0 && m.length === 0, d.length || m.length ? { changed: d.slice(0, 4), n: d.length, marks: m.slice(0, 4) } : '');
  }
  ok(`${tag}: ${name}: the dragged ghost follows the pointer`, ghost);
  await page.mouse.up(); await sleep(350);
  await page.mouse.move(NEUTRAL.x, NEUTRAL.y); await sleep(150);
  ok(`${tag}: ${name}: after the drop nothing is left marked`, (await marks(page)).length === 0 && !(await ev(page, () => document.documentElement.classList.contains('dnd-on'))));
}

async function stock(page) {
  return ev(page, async () => {
    const W = await import('/js/weapons.js'), H = __g.hero;
    Object.assign(H.items, { potion_hp: 4, potion_hp3: 3, potion_mp: 4 });
    await Promise.all(['potion_hp', 'potion_hp3', 'potion_mp'].map((id) => W.iconFor(id).catch(() => null)));
    return true;
  });
}
async function openSkills(page) {
  await ev(page, () => { if (!__g.ui.skillsOpen) __g.ui.toggleSkills(); });
  await page.waitForSelector('#skillwin .snode[data-id]', { timeout: 30000 }); await sleep(400);
}
async function openTab(page, tab) {
  await ev(page, async (tab) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!__g.ui.invOpen) __g.ui.invBtn.click();
    for (let i = 0; i < 60 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
    document.querySelector(`#inventory .tab[data-tab="${tab}"]`)?.click(); await sleep(300);
  }, tab);
}
const closeWins = async (page) => { await ev(page, () => { __g.ui.closeSkills?.(); __g.ui.invOpen && __g.ui.closeInventory?.(); document.querySelector('#keybinds .done')?.click(); }); await sleep(300); };
const pickNode = (page) => ev(page, () => {
  const H = __g.hero;
  const n = [...document.querySelectorAll('#skillwin .snode[data-id]')].find((b) => H.skills.includes(b.dataset.id) && !b.classList.contains('ult') && !H.slots.includes(b.dataset.id));
  return n ? n.dataset.id : null;
});

async function run(tag, query, full) {
  const { ctx, page, errors } = await boot(query);
  await stock(page);

  // ---- a skill from the skills window onto the bar ----
  await openSkills(page);
  const sk = await pickNode(page);
  ok(`${tag}: a learnt skill to drag`, !!sk, sk);
  if (sk) {
    await ev(page, () => __g.hero.assign(4, null));
    await dragLook(page, tag, 'skill -> bar', `#skillwin .snode[data-id="${sk}"]`, ['#skillbar .slot.skill[data-i="1"]'], '#skillbar .slot.skill[data-i="4"]', `#skillwin .snode[data-id="${sk}"]`);
    ok(`${tag}: skill -> bar: the drop still lands`, (await ev(page, () => __g.hero.slots[4])) === sk);
  }
  await closeWins(page);

  // ---- a skill onto a key of the keyboard view ----
  if (full) {
    await ev(page, () => __g.openKeys()); await page.waitForSelector('#keybinds .kc', { timeout: 30000 }); await sleep(300);
    await openSkills(page);
    const sk2 = await pickNode(page);
    if (sk2) {
      await dragLook(page, tag, 'skill -> keyboard key', `#skillwin .snode[data-id="${sk2}"]`, ['#keybinds .kc[data-code="KeyF"]'], '#keybinds .kc[data-code="KeyC"]', `#skillwin .snode[data-id="${sk2}"]`);
      const act = await ev(page, async () => (await import('/js/keys.js')).keys.actionOf('KeyC')), sl = await ev(page, (id) => __g.hero.slots.indexOf(id), sk2);
      ok(`${tag}: skill -> keyboard key: the drop still lands (C binds it)`, sl >= 0 && act === 'skill' + sl, { act, sl });
    }
    await closeWins(page);
  }

  // ---- a draught from the satchel, over another bag cell, onto the bar's HP slot ----
  await openTab(page, 'use');
  await dragLook(page, tag, 'item -> bar', '#inventory .bcell[data-k="item:potion_hp3"]', ['#inventory .bcell[data-k="item:potion_mp"]', '#inventory .bcell[data-k="item:potion_hp"]'], '#skillbar .slot.potion.php', '#inventory .bcell[data-k="item:potion_hp3"]');
  ok(`${tag}: item -> bar: the drop still lands (the HP slot drinks that draught)`, (await ev(page, () => __g.flags.potPin?.hp)) === 'potion_hp3');
  await closeWins(page);

  // ---- a weapon from the satchel over her worn slot, onto her figure ----
  if (full) {
    await openTab(page, 'weapons');
    const wk = await ev(page, () => [...document.querySelectorAll('#inventory .bcell[data-k^="weapon:"]')].find((b) => !b.classList.contains('eq') && b.dataset.k.slice(7) !== __g.hero.weapon)?.dataset.k || null);
    if (wk && await rect(page, '#previewwin .pvview')) {
      const id = wk.slice(7);
      await dragLook(page, tag, 'weapon -> her figure', `#inventory .bcell[data-k="${wk}"]`, ['#previewwin .pdslot[data-slot="main"]'], '#previewwin .pvview', `#inventory .bcell[data-k="${wk}"]`);
      ok(`${tag}: weapon -> her figure: the drop still lands (worn)`, (await ev(page, () => __g.hero.weapon)) === id, { id, worn: await ev(page, () => __g.hero.weapon) });
    } else ok(`${tag}: a spare weapon and her figure's panel to drag onto`, false, { wk });
    await closeWins(page);
  }
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

try {
  if (want('campaign')) await run('campaign', 'mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=30&god=1&story=ch2&place=elaia&hour=11', true);
  if (want('online')) await run('online', 'mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11', false);
} catch (e) { fail++; console.log('FAIL  test crashed', String(e.stack || e).slice(0, 600)); }
console.log(`DRAGGLOW68: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
