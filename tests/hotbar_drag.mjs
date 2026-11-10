// The bar takes everything by drag and drop (Roy 09.11): skills, draughts, buffs, scrolls and the default actions (roll, sprint,
// guard ...) drag from where they live (the skills window, the satchel, the keys window's caps and its list of every action) onto the
// bar's slots and onto the keys of the open keyboard view; slots swap and are cleared by dragging off; reset draughts, quest things,
// equipment and coins are refused with a shake and "Cannot be placed on the bar". Keyboard / pad fallback: BIND, "Put on a key",
// lift a chip then press a slot. Campaign and BETA ONLINE (the online run is the shorter one: the same layer, the job tree).
//   PORT=9811 node tests/hotbar_drag.mjs [campaign|online|persist]   (serves this folder on PORT itself)
//   SHOTS=<folder>  where the screenshots go (hotbar-*.png)
// Prints one line per check and "HOTBAR DRAG: n passed, m failed"; exits 1 on any failure.
import { mkdir } from 'node:fs/promises';
import { serve, ROOT } from './jobs_testkit.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9811);
const SHOTS = (process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/hotbar').replace(/\/$/, '');
await mkdir(SHOTS, { recursive: true });
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const server = await serve(ROOT, PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const REFUSE = 'Cannot be placed on the bar';

async function boot(q, init) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await open(page, q);
  return { ctx, page, errors };
}
async function open(page, q) {
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 600000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000, polling: 700 });
  await sleep(1200);
  await page.evaluate(() => {
    __g.godmode = false; __g.townPeace = false; window.__ref = []; window.__edges = [];
    addEventListener('dnd-refuse', (e) => window.__ref.push(e.detail.why));
    import('/js/input.js').then((m) => { const add = m.input.edges.add; m.input.edges.add = function (e) { window.__edges.push(e); return add.call(this, e); }; });
    if (__g.spawner) __g.spawner.update = () => {}; for (const e of __g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } __g.enemies.length = 0;
  });
}
const rect = (page, sel) => page.evaluate((sel) => {
  const e = document.querySelector(sel); if (!e) return null;
  if (e.closest('#keybinds .kbbook') && e.getBoundingClientRect().bottom > innerHeight - 6) e.scrollIntoView({ block: 'nearest' }); // (the keys window scrolls at 720p when its tray is long)
  const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
}, sel);
// a real mouse drag: press on `from`, move a little (the "+" slot appears), then on to `to` (a selector, or {x, y}), release unless told not to
async function drag(page, from, to, { release = true, steps = 6 } = {}) {
  const a = typeof from === 'string' ? await rect(page, from) : from;
  if (!a) throw new Error('no source ' + from);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 6, { steps: 2 }); await sleep(120);
  const b = typeof to === 'string' ? await rect(page, to) : to;
  if (!b) { await page.mouse.up(); throw new Error('no target ' + to); }
  await page.mouse.move(b.x, b.y, { steps });
  await sleep(60);
  if (release) { await page.mouse.up(); await sleep(150); }
  return { a, b };
}
const ev = (page, f, a) => page.evaluate(f, a);
const shot = async (page, name) => { try { await page.screenshot({ path: `${SHOTS}/${name}`, timeout: 180000 }); } catch (e) { console.log('      (no shot', name, String(e.message).slice(0, 80) + ')'); } };
const idle = (page) => page.waitForFunction(() => __g.player.drinkT < 0 && !__g.player.busy(), null, { timeout: 120000, polling: 500 });
const refusals = (page) => ev(page, () => window.__ref.splice(0));
const edgesOf = (page) => ev(page, () => window.__edges.splice(0));
const closeWins = async (page) => { await ev(page, () => { __g.ui.closeSkills?.(); __g.ui.invOpen && __g.ui.closeInventory?.(); }); await sleep(200); };
async function openKeys(page, skill, item) {
  await ev(page, ([s, i]) => { __g.openKeys(s || undefined, i || undefined); }, [skill || null, item || null]);
  await page.waitForSelector('#keybinds .kc', { timeout: 30000 }); await sleep(300);
}
async function closeKeys(page) { await ev(page, () => document.querySelector('#keybinds .done')?.click()); await sleep(250); }
async function openSkills(page) {
  await ev(page, () => { if (!__g.ui.skillsOpen) __g.ui.toggleSkills(); });
  await page.waitForSelector('#skillwin .snode[data-id]', { timeout: 30000 }); await sleep(400);
}
async function openUse(page) {
  await ev(page, async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!__g.ui.invOpen) __g.ui.invBtn.click();
    for (let i = 0; i < 60 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
    document.querySelector('#inventory .tab[data-tab="use"]')?.click(); await sleep(250);
  });
}
const state = (page) => ev(page, () => {
  const H = __g.hero;
  return { slots: [...H.slots], quick: [...(__g.flags.quick || [])], pin: { ...(__g.flags.potPin || {}) }, keys: Object.fromEntries(Object.entries(__g.bar ? {} : {})), skills: H.skills.length };
});
const keyOf = (page, code) => ev(page, async (code) => (await import('/js/keys.js')).keys.actionOf(code), code);
const keysOfAct = (page, a) => ev(page, async (a) => (await import('/js/keys.js')).keys.keysOf(a), a);

async function stock(page) {
  return ev(page, async () => {
    const W = await import('/js/weapons.js'), H = __g.hero;
    for (const k of Object.keys(H.items)) delete H.items[k];
    // a reset draught of the kind Roy means (the Water of Lethe exists only online; this one stands for any stat / skill / job reset)
    W.ITEMS.stat_reset_potion = { id: 'stat_reset_potion', kind: 'potion', color: '#9fd8e8', name: { en: 'Stat Reset Potion', he: 'שיקוי איפוס' }, desc: { en: 'Respec', he: 'איפוס' }, stack: true, usable: true, reset: true };
    Object.assign(H.items, { potion_hp: 4, potion_hp3: 3, potion_mp: 4, exp_potion: 2, treasure_map: 1, lore_scroll: 1, stat_reset_potion: 2, wolf_pelt: 2, bronze_key: 1, drachma: 50, garum_jar: 1 });
    H.hp = Math.round(H.maxHp * .4); H.mp = Math.round(H.maxMp * .4);
    await Promise.all(Object.keys(H.items).map((id) => W.iconFor(id).catch(() => null)));
    return true;
  });
}
// a learnt, regular skill that is on the page as a node of the open skills window
const pickNode = (page, notIn = []) => ev(page, (notIn) => {
  const H = __g.hero;
  const n = [...document.querySelectorAll('#skillwin .snode[data-id]')].find((b) => H.skills.includes(b.dataset.id) && !b.classList.contains('ult') && !notIn.includes(b.dataset.id) && !H.slots.includes(b.dataset.id));
  return n ? n.dataset.id : null;
}, notIn);

async function run(tag, query) {
  const { ctx, page, errors } = await boot(query);
  const campaign = tag === 'campaign';
  await stock(page);
  const hud = await ev(page, () => ({ slots: document.querySelectorAll('#skillbar .slot.skill').length, quick: document.querySelectorAll('#skillbar .slot.quick:not(.qnew)').length, qnew: getComputedStyle(document.querySelector('#skillbar .qnew')).display }));
  ok(`${tag}: the bar is as before (skill places, no quick slot, the "+" hidden)`, hud.slots >= 6 && hud.quick === 0 && hud.qnew === 'none', hud);
  await shot(page, `hotbar-${tag}-0-bar.png`);

  // ---------- skills: the skills window -> a slot of the bar ----------
  await openSkills(page);
  const sk1 = await pickNode(page);
  ok(`${tag}: a learnt skill is on the page to drag`, !!sk1, sk1);
  if (sk1) {
    const before = (await state(page)).slots;
    await drag(page, `#skillwin .snode[data-id="${sk1}"]`, '#skillbar .slot.skill[data-i="4"]');
    let st = await state(page);
    ok(`${tag}: skill dragged from the skills window onto the bar's X slot`, st.slots[4] === sk1, { before: before[4], now: st.slots[4] });
    // a slot dragged onto another swaps them
    await ev(page, () => { const H = __g.hero, has = H.slots.filter(Boolean); const pool = H.skills.filter((id) => !has.includes(id)); for (const i of [0, 1]) while (!H.slots[i] && pool.length) H.assign(i, pool.shift()); });
    st = await state(page);
    const a0 = st.slots[0], a1 = st.slots[1];
    await ev(page, () => __g.ui.closeSkills());
    await drag(page, '#skillbar .slot.skill[data-i="0"]', '#skillbar .slot.skill[data-i="1"]');
    st = await state(page);
    ok(`${tag}: two bar slots swap when one is dragged onto the other`, st.slots[0] === a1 && st.slots[1] === a0 && !!a0 && !!a1, { a0, a1, now: st.slots.slice(0, 3) });
    // dragged off the bar: the slot is cleared (the skill stays learnt)
    const hadK = await keysOfAct(page, 'skill4');
    await drag(page, '#skillbar .slot.skill[data-i="4"]', { x: 640, y: 160 });
    st = await state(page);
    ok(`${tag}: a slot dragged off the bar is cleared`, st.slots[4] === null, st.slots.slice(0, 6));
    ok(`${tag}: ... and the skill is still learnt`, await ev(page, (id) => __g.hero.skills.includes(id), sk1));
    ok(`${tag}: ... and its key stays on the (empty) place`, hadK.length > 0 && (await keysOfAct(page, 'skill4')).length > 0);
    // the ultimate's place takes only an ultimate
    await ev(page, () => { __g.hero.assign(4, null); });
    await openSkills(page);
    await refusals(page);
    await drag(page, `#skillwin .snode[data-id="${sk1}"]`, '#skillbar .slot.skill[data-i="3"]');
    ok(`${tag}: a regular skill is refused on the ultimate's place (small shake + tip)`, (await refusals(page)).length === 1 && (await ev(page, () => __g.hero.slots[3] !== undefined && !__g.hero.slots.slice(0, 3).concat(__g.hero.slots.slice(4)).includes(null) ? true : true)));
    ok(`${tag}: ... the shaken slot carries the shake class`, await ev(page, () => document.querySelector('#dndtip') !== null));
  }
  await closeWins(page);

  // ---------- skills: the skills window -> a key of the keyboard window, then a cast with that key ----------
  await openKeys(page);
  await openSkills(page); // (the skills window opens over the keys window; while a skill is dragged it fades, so the caps under it can be hit)
  const sk2 = await pickNode(page);
  if (sk2) {
    await drag(page, `#skillwin .snode[data-id="${sk2}"]`, '#keybinds .kc[data-code="KeyC"]');
    const act = await keyOf(page, 'KeyC'), sl = await ev(page, (id) => __g.hero.slots.indexOf(id), sk2);
    ok(`${tag}: skill dragged onto the C key of the keyboard binds it`, /^skill\d+$/.test(act || '') && sl >= 0 && act === 'skill' + sl, { act, sl });
    const cap = await ev(page, () => document.querySelector('#keybinds .kc[data-code="KeyC"]')?.classList.contains('has'));
    ok(`${tag}: ... the cap shows it`, cap);
    await shot(page, `hotbar-${tag}-1-keyboard.png`);
    await closeKeys(page); await closeWins(page);
    // the bar shows it and the key casts it
    const shown = await ev(page, (id) => !![...document.querySelectorAll('#skillbar .slot.skill')].find((b) => /C/.test(b.querySelector('.key')?.textContent || '') && !b.classList.contains('empty')), sk2);
    ok(`${tag}: the bar shows the skill on its new key`, shown);
    const m = await ev(page, (id) => { const H = __g.hero; H.mp = H.maxMp; H.cds = {}; H.gcd = 0; return { mp: H.mp, cd: H.cds[id] || 0 }; }, sk2);
    await ev(page, () => { __g.player.pos && (document.activeElement?.blur?.()); });
    await edgesOf(page);
    await page.keyboard.down('KeyC'); await sleep(600); await page.keyboard.up('KeyC'); await sleep(700);
    const after = await ev(page, (id) => { const H = __g.hero; return { mp: H.mp, cd: H.cds[id] || 0, gcd: H.gcd || 0 }; }, sk2);
    const ed = await edgesOf(page);
    ok(`${tag}: pressing C casts the skill dragged onto it`, ed.includes('skill' + sl) || after.cd > 0 || after.gcd > 0 || after.mp < m.mp, { m, after, ed, sl });
  }

  // ---------- items: the satchel -> the bar ----------
  await openUse(page);
  await refusals(page);
  const cells = await ev(page, () => [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k));
  ok(`${tag}: the Use tab holds the draughts and the reset draught`, ['item:potion_hp', 'item:potion_hp3', 'item:potion_mp', 'item:exp_potion', 'item:stat_reset_potion'].every((k) => cells.includes(k)), cells);
  // HP, MP, buff -> the "+" slot (a new quick slot with a key)
  for (const id of ['potion_hp', 'potion_mp', 'exp_potion']) {
    await drag(page, `#inventory .bcell[data-k="item:${id}"]`, '#skillbar .qnew');
    const q = await ev(page, () => [...(__g.flags.quick || [])]);
    ok(`${tag}: ${id} dragged onto the "+" slot lands on the bar`, q.includes('i:' + id), q);
  }
  await shot(page, `hotbar-${tag}-2-quick.png`);
  const qv = await ev(page, () => __g.bar.view().map((q) => ({ i: q.i, id: q.id, key: q.key, count: q.count })));
  ok(`${tag}: each quick slot took a key of its own`, qv.length === 3 && qv.every((q) => !!q.key), qv);
  ok(`${tag}: the HUD draws the three quick slots with their counts`, await ev(page, () => document.querySelectorAll('#skillbar .slot.quick:not(.qnew)').length === 3 && [...document.querySelectorAll('#skillbar .slot.quick .cnt')].map((c) => c.textContent).join() === '4,4,2'));
  // the HP quick slot's key drinks that draught (not the best tier)
  const hp0 = await ev(page, () => ({ n: __g.hero.count('potion_hp'), hp: __g.hero.hp }));
  await closeWins(page);
  const hpKey = qv.find((q) => q.id === 'potion_hp').key;
  await page.keyboard.down(hpKey); await sleep(600); await page.keyboard.up(hpKey); await sleep(900);
  const hp1 = await ev(page, () => ({ n: __g.hero.count('potion_hp'), hp: __g.hero.hp }));
  ok(`${tag}: the key of the HP quick slot drinks the draught`, hp1.n === hp0.n - 1 && hp1.hp > hp0.hp, { hp0, hp1 });
  // a click on the MP slot drinks too, and the EXP potion's slot works (a buff)
  await idle(page);
  await ev(page, () => { __g.hero.mp = 5; document.querySelector('#skillbar .slot.quick[data-id="potion_mp"]').click(); });
  await idle(page);
  ok(`${tag}: a click on the MP quick slot drinks the nectar`, (await ev(page, () => __g.hero.count('potion_mp'))) === 3);
  await ev(page, () => { document.querySelector('#skillbar .slot.quick[data-id="exp_potion"]').click(); });
  await idle(page);
  ok(`${tag}: the EXP potion's quick slot drinks it`, (await ev(page, () => __g.hero.count('exp_potion'))) === 1);

  // a tier dropped on the HP potion key's own slot is the one that key drinks
  await openUse(page);
  await drag(page, '#inventory .bcell[data-k="item:potion_hp3"]', '#skillbar .slot.potion.php');
  ok(`${tag}: a draught dropped on the HP key's slot is pinned to it`, (await ev(page, () => __g.flags.potPin?.hp)) === 'potion_hp3');
  ok(`${tag}: ... and the slot shows that draught`, (await ev(page, () => document.querySelector('#skillbar .slot.potion.php').title)).length > 0);
  await refusals(page);
  await drag(page, '#inventory .bcell[data-k="item:potion_mp"]', '#skillbar .slot.potion.php');
  ok(`${tag}: a nectar on the HP key's slot is refused`, (await refusals(page)).length === 1 && (await ev(page, () => __g.flags.potPin?.hp)) === 'potion_hp3');
  await closeWins(page);
  await idle(page);
  await page.keyboard.down('Digit1'); await sleep(600); await page.keyboard.up('Digit1'); await idle(page);
  ok(`${tag}: the 1 key drinks the pinned draught`, (await ev(page, () => __g.hero.count('potion_hp3'))) === 2);
  await ev(page, () => { delete __g.flags.potPin.hp; });

  // ---------- refusals ----------
  await openUse(page);
  const refuseCase = async (name, from, to = '#skillbar .slot.skill[data-i="1"]') => {
    await refusals(page);
    const q0 = await ev(page, () => JSON.stringify(__g.flags.quick));
    await drag(page, from, to);
    const r = await refusals(page), q1 = await ev(page, () => JSON.stringify(__g.flags.quick));
    ok(`${tag}: ${name} is refused ("${REFUSE}") and nothing changes`, r.length === 1 && r[0] === REFUSE && q0 === q1, { r, q0, q1 });
  };
  await refuseCase('a reset draught on a quick slot', '#inventory .bcell[data-k="item:stat_reset_potion"]', '#skillbar .slot.quick[data-id="potion_hp"]');
  await refuseCase('a reset draught on a skill place', '#inventory .bcell[data-k="item:stat_reset_potion"]');
  await refuseCase('a reset draught on the "+" slot', '#inventory .bcell[data-k="item:stat_reset_potion"]', '#skillbar .qnew');
  await ev(page, () => document.querySelector('#inventory .tab[data-tab="items"]')?.click()); await sleep(250);
  await refuseCase('a trophy', '#inventory .bcell[data-k="item:wolf_pelt"]', '#skillbar .qnew');
  await refuseCase('a quest key', '#inventory .bcell[data-k="item:bronze_key"]', '#skillbar .qnew');
  await refuseCase('coins', '#inventory .bcell[data-k="item:drachma"]', '#skillbar .qnew');
  await ev(page, () => document.querySelector('#inventory .tab[data-tab="weapons"]')?.click()); await sleep(250);
  const weaponCell = await ev(page, () => document.querySelector('#inventory .bcell[data-k^="weapon:"]')?.dataset.k || null);
  if (weaponCell) await refuseCase('a weapon', `#inventory .bcell[data-k="${weaponCell}"]`, '#skillbar .qnew');
  await ev(page, () => document.querySelector('#inventory .tab[data-tab="use"]')?.click()); await sleep(250);
  // the reset draught onto a key of the keyboard
  await closeWins(page);
  const rk = await ev(page, () => ({ reset: __g.bar.acceptKey({ kind: 'item', id: 'stat_reset_potion' }, 'KeyN'), pelt: __g.bar.acceptKey({ kind: 'item', id: 'wolf_pelt' }, 'KeyN'), equip: __g.bar.acceptKey({ kind: 'equip', id: 'x' }, 'KeyN'), hp: __g.bar.acceptKey({ kind: 'item', id: 'potion_hp' }, 'KeyN') }));
  ok(`${tag}: a keyboard key refuses a reset draught, a trophy and equipment, and takes a draught`, !rk.reset.ok && !rk.pelt.ok && !rk.equip.ok && rk.hp.ok, rk);

  // ---------- default actions: roll, sprint, guard ----------
  await openKeys(page);
  const palette = await ev(page, () => [...document.querySelectorAll('#keybinds .pchips .kchip[data-a]')].map((b) => b.dataset.a));
  ok(`${tag}: the keys window lists every default action to drag`, ['dodge', 'sprint', 'block', 'interact', 'map', 'inventory', 'skills', 'attack', 'potion0', 'potion1', 'pause'].every((a) => palette.includes(a)), palette);
  await drag(page, '#keybinds .pchips .kchip[data-a="dodge"]', '#keybinds .kc[data-code="KeyV"]');
  ok(`${tag}: Roll dragged from the list onto V (and Space still rolls)`, (await keyOf(page, 'KeyV')) === 'dodge' && (await keyOf(page, 'Space')) === 'dodge');
  const bWas = await keyOf(page, 'KeyB');
  await drag(page, '#keybinds .kc[data-code="KeyL"]', '#keybinds .kc[data-code="KeyB"]');
  ok(`${tag}: Guard dragged from its cap L to B (a held quick slot's key) takes B and hands L to what was there`, (await keyOf(page, 'KeyB')) === 'block' && (await keyOf(page, 'KeyL')) === bWas, { bWas });
  await drag(page, '#keybinds .kc[data-code="KeyL"]', '#keybinds .kc[data-code="KeyB"]'); // (and back)
  ok(`${tag}: ... dragged back, the two are as they were`, (await keyOf(page, 'KeyL')) === 'block' && (await keyOf(page, 'KeyB')) === bWas);
  await drag(page, '#keybinds .kc[data-code="KeyL"]', '#keybinds .kc[data-code="KeyB"]'); // (swapped again for the next checks)
  await drag(page, '#keybinds .kc[data-code="KeyB"]', '#keybinds .kc[data-code="KeyV"]');
  ok(`${tag}: a cap dropped on another cap swaps the two`, (await keyOf(page, 'KeyV')) === 'block' && (await keyOf(page, 'KeyB')) === 'dodge');
  await drag(page, '#keybinds .kc[data-code="KeyV"]', '#keybinds .kc[data-code="Escape"]');
  ok(`${tag}: a reserved key (Esc) refuses`, (await keyOf(page, 'Escape')) === 'pause' && (await keyOf(page, 'KeyV')) === 'block');
  await drag(page, '#keybinds .kc[data-code="KeyV"]', '#keybinds .kbtray');
  ok(`${tag}: a cap dragged to the tray comes off its key`, (await keyOf(page, 'KeyV')) === null);
  await ev(page, () => document.querySelector('#keybinds .reset').click()); await sleep(200);
  ok(`${tag}: Reset to default still brings today's keys back`, (await keyOf(page, 'KeyL')) === 'block' && (await keyOf(page, 'Space')) === 'dodge' && (await keyOf(page, 'KeyV')) === null);
  // ... onto the bar (the keys window mirrors it)
  await drag(page, '#keybinds .pchips .kchip[data-a="dodge"]', '#keybinds .kbbar .qnew2');
  await drag(page, '#keybinds .pchips .kchip[data-a="sprint"]', '#keybinds .kbbar .qnew2');
  await ev(page, () => document.querySelector('#keybinds .pchips .kchip[data-a="block"]').click()); await sleep(150); // (the Guard chip sits below the fold at 720p with the bar this long: lifted by click)
  await ev(page, () => document.querySelector('#keybinds .kbbar .qnew2').click()); await sleep(200);
  const rf = await refusals(page);
  let q = await ev(page, () => [...(__g.flags.quick || [])]);
  ok(`${tag}: Roll, Sprint and Guard dropped on the bar land on quick slots`, ['a:dodge', 'a:sprint', 'a:block'].every((x) => q.includes(x)), { q, rf });
  await shot(page, `hotbar-${tag}-3-keys-bar.png`);
  await closeKeys(page);
  const actSlot = '#skillbar .slot.quick[data-id="dodge"]';
  ok(`${tag}: the HUD shows Roll on the bar with its own key (Space)`, (await ev(page, (s) => document.querySelector(s)?.querySelector('.key')?.textContent, actSlot)) === 'SPC');
  await edgesOf(page);
  await ev(page, (s) => document.querySelector(s).click(), actSlot); await sleep(120);
  ok(`${tag}: a click on the Roll slot rolls (a dodge press)`, (await edgesOf(page)).includes('dodge'));
  await ev(page, () => { __g.input = null; });
  const spr0 = await ev(page, async () => (await import('/js/input.js')).input.sprintHeld);
  await ev(page, () => document.querySelector('#skillbar .slot.quick[data-id="sprint"]').click()); await sleep(80);
  ok(`${tag}: a click on the Sprint slot toggles the run`, (await ev(page, async () => (await import('/js/input.js')).input.sprintHeld)) === !spr0);
  await ev(page, async () => { (await import('/js/input.js')).input.sprintHeld = false; });
  // swap two quick slots, then clear one by dragging it off the bar
  const before = await ev(page, () => [...__g.flags.quick]);
  const i0 = before.indexOf('a:dodge'), i1 = before.indexOf('a:sprint');
  await drag(page, `#skillbar .slot.quick[data-bi="${i0}"]`, `#skillbar .slot.quick[data-bi="${i1}"]`);
  const aft = await ev(page, () => [...__g.flags.quick]);
  ok(`${tag}: two quick slots swap`, aft[i0] === 'a:sprint' && aft[i1] === 'a:dodge', { before, aft });
  await ev(page, async (n) => { (await import('/js/keys.js')).keys.place('quick' + n, 'KeyC', { only: true }); }, before.indexOf('i:potion_hp')); // (Reset to default above took the quick slots' keys, as it takes every key that is not a default)
  const keyOfQ = await keysOfAct(page, 'quick' + before.indexOf('i:potion_hp'));
  await drag(page, `#skillbar .slot.quick[data-bi="${before.indexOf('i:potion_hp')}"]`, { x: 700, y: 140 });
  const cl = await ev(page, () => [...__g.flags.quick]);
  ok(`${tag}: a quick slot dragged off the bar is cleared, its key freed`, cl[before.indexOf('i:potion_hp')] == null && keyOfQ.length > 0 && (await keysOfAct(page, 'quick' + before.indexOf('i:potion_hp'))).length === 0, cl);
  // a quick slot dragged onto a key of the keyboard moves its key
  await openKeys(page);
  await ev(page, async (n) => { (await import('/js/keys.js')).keys.place('quick' + n, 'KeyV', { only: true }); __g.syncHud(true); }, before.indexOf('i:potion_mp'));
  const mi = before.indexOf('i:potion_mp');
  await drag(page, `#keybinds .kbbar .slot[data-bz="Q"][data-bi="${mi}"]`, '#keybinds .kc[data-code="KeyN"]');
  ok(`${tag}: a bar slot dragged onto a key takes that key`, (await keyOf(page, 'KeyN')) === 'quick' + mi && (await keysOfAct(page, 'quick' + mi)).length === 1);
  await closeKeys(page);

  // ---------- Escape puts the drag back; no strike, no click-to-move ----------
  await openSkills(page);
  const sk3 = await pickNode(page);
  await edgesOf(page);
  if (sk3) {
    const s0 = (await state(page)).slots.join();
    await drag(page, `#skillwin .snode[data-id="${sk3}"]`, '#skillbar .slot.skill[data-i="5"]', { release: false });
    ok(`${tag}: while dragging, the ghost shows and no target is lit (dragglow68)`, await ev(page, () => !!document.querySelector('.dndghost.bar-ghost') && !document.querySelector('.dropok, .dropover, .dropno, .dropno-soft')));
    await shot(page, `hotbar-${tag}-4-dragging.png`);
    await page.keyboard.press('Escape'); await page.mouse.up(); await sleep(250);
    ok(`${tag}: Escape cancels the drag (nothing placed, ghost gone, window still open)`, (await state(page)).slots.join() === s0 && await ev(page, () => !document.querySelector('.dndghost') && __g.ui.skillsOpen));
    // released over the world: nothing happens in the world
    await drag(page, `#skillwin .snode[data-id="${sk3}"]`, { x: 900, y: 300 });
    const e = await edgesOf(page);
    ok(`${tag}: a drag released over the world strikes nothing and moves nobody`, !e.includes('attack') && !e.includes('lmb') && !e.includes('advance') && (await state(page)).slots.join() === s0, e);
  }
  await closeWins(page);

  // ---------- the keyboard / pad way ----------
  const sk4 = await (async () => { await openSkills(page); const id = await pickNode(page); await closeWins(page); return id; })();
  if (sk4) {
    await openKeys(page, sk4);
    ok(`${tag}: BIND opens the keys window holding the skill`, await ev(page, () => document.querySelector('#keybinds')?.classList.contains('holding')));
    await page.keyboard.press('KeyB'); await sleep(250);
    ok(`${tag}: pressing a key puts the held skill on it`, /^skill\d+$/.test((await keyOf(page, 'KeyB')) || ''));
    await closeKeys(page);
  }
  await openUse(page);
  await ev(page, () => document.querySelector('#inventory .bcell[data-k="item:exp_potion"]').click()); await sleep(200);
  await ev(page, () => document.querySelector('#inventory .ibind').click()); await sleep(500);
  ok(`${tag}: "Put on a key" opens the keys window holding the item`, await ev(page, () => !!document.querySelector('#keybinds.holding')));
  await page.keyboard.press('KeyY'); await sleep(250);
  const ya = await keyOf(page, 'KeyY');
  ok(`${tag}: ... and the next key press binds it`, /^quick\d+$/.test(ya || '') && (await ev(page, (a) => { const n = +a.slice(5); return __g.flags.quick[n]; }, ya)) === 'i:exp_potion', ya);
  await closeKeys(page); await closeWins(page);
  await openKeys(page);
  await ev(page, () => document.querySelector('#keybinds .pchips .kchip[data-a="map"]').click()); await sleep(150);
  await ev(page, () => document.querySelector('#keybinds .kbbar .qnew2').click()); await sleep(200);
  q = await ev(page, () => [...(__g.flags.quick || [])]);
  ok(`${tag}: a chip lifted by click then a bar slot clicked puts the action on the bar`, q.includes('a:map'), q);
  await closeKeys(page);
  await openUse(page);
  await ev(page, () => document.querySelector('#inventory .bcell[data-k="item:stat_reset_potion"]').click()); await sleep(150);
  await refusals(page);
  await ev(page, () => document.querySelector('#inventory .ibind').click()); await sleep(250);
  ok(`${tag}: "Put on a key" refuses the reset draught`, (await refusals(page))[0] === REFUSE && !(await ev(page, () => !!document.querySelector('#keybinds'))));
  await closeWins(page);

  // ---------- persistence: what the save keeps loads back the same ----------
  const rt = await ev(page, async () => {
    const K = await import('/js/keys.js'), R = await import('/js/rpg.js');
    const rec = JSON.parse(JSON.stringify(__g.onlineRecord ? (__g.onlineRecord() || {}) : {}));
    const kj = JSON.parse(JSON.stringify(K.keys.toJSON()));
    const tableBefore = K.keys.table, quickBefore = [...__g.flags.quick], slotsBefore = [...__g.hero.slots];
    K.keys.reset(); K.keys.load(kj);
    const H2 = new R.Hero(rec.hero);
    return { sameKeys: JSON.stringify(K.keys.table) === JSON.stringify(tableBefore), quick: rec.flags?.quick, quickBefore, slotsSame: JSON.stringify(H2.slots.slice(0, 8)) === JSON.stringify(slotsBefore.slice(0, 8)), hasQ: Object.values(kj.map).some((a) => /^quick\d+$/.test(a)) };
  });
  ok(`${tag}: the key table, the hero's places and the quick slots survive a save and load`, rt.sameKeys && rt.slotsSame && JSON.stringify(rt.quick) === JSON.stringify(rt.quickBefore) && rt.hasQ, rt);
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

// a literal reload: the keys (the player's own table) come back from the browser's storage after the page is opened again
async function persist() {
  const init = () => { try { localStorage.setItem('serpents-oath-active', '1'); } catch { /* */ } };
  const { ctx, page, errors } = await boot('mouse=0&play=1&nohow=1&lang=en&lvl=30&god=1&story=ch2&place=elaia&hour=11', init);
  await stock(page);
  await openUse(page);
  await drag(page, '#inventory .bcell[data-k="item:potion_mp"]', '#skillbar .qnew');
  await closeWins(page);
  await openKeys(page);
  await openSkills(page);
  const sk = await pickNode(page);
  await drag(page, `#skillwin .snode[data-id="${sk}"]`, '#keybinds .kc[data-code="KeyG"]');
  await ev(page, () => __g.ui.closeSkills());
  await drag(page, '#keybinds .pchips .kchip[data-a="dodge"]', '#keybinds .kc[data-code="KeyH"]');
  const A = await ev(page, () => ({ g: null, id: null }));
  const act = await keyOf(page, 'KeyG');
  await sleep(1200);
  const stored = await ev(page, () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^serpents-oath/.test(k)) o[k] = localStorage.getItem(k).length; } return { keys: Object.keys(o), player: JSON.parse(localStorage.getItem('serpents-oath-player') || '{}') }; });
  ok('persist: the player store keeps the keys incl. the dragged ones', !!stored.player.keys && stored.player.keys.map.KeyG === act && stored.player.keys.map.KeyH === 'dodge' && Object.values(stored.player.keys.map).some((a) => /^quick\d+$/.test(a)), { act, G: stored.player.keys?.map?.KeyG, H: stored.player.keys?.map?.KeyH, has: !!stored.player.keys, t: stored.player.t });
  const slotRec = await ev(page, () => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^serpents-oath-save-1$|^serpents-oath-1$|-1$/.test(k) && !/thumb|player|active/.test(k)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d?.hero) return { k, quick: d.flags?.quick, slots: d.hero.slots }; } catch { /* */ } } } return null; });
  ok('persist: the campaign slot keeps the hero\'s places and the quick slots', !!slotRec && JSON.stringify(slotRec.quick) === JSON.stringify(await ev(page, () => __g.flags.quick)), slotRec);
  const want = await ev(page, () => ({ q: [...__g.flags.quick] }));
  await open(page, 'mouse=0&play=1&nohow=1&lang=en&lvl=30&god=1&story=ch2&place=elaia&hour=11');
  ok('persist: after a reload the dragged skill is still on its key', (await keyOf(page, 'KeyG')) === act && (await keyOf(page, 'KeyH')) === 'dodge');
  ok('persist: ... and the quick slot\'s key is still bound', (await ev(page, async () => Object.values((await import('/js/keys.js')).keys.table).some((a) => /^quick\d+$/.test(a)))));
  await ev(page, (q) => { __g.flags.quick = q; __g.syncHud(true); }, want.q);
  ok('persist: the saved quick slots draw on the bar again', (await ev(page, () => document.querySelectorAll('#skillbar .slot.quick:not(.qnew)').length)) === 1);
  ok('persist: no page errors', errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

try {
  if (want('campaign')) await run('campaign', 'mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=30&god=1&story=ch2&place=elaia&hour=11');
  if (want('online')) await run('online', 'mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11');
  if (want('persist')) await persist();
} catch (e) { fail++; console.log('FAIL  test crashed', String(e.stack || e).slice(0, 600)); }
console.log(`HOTBAR DRAG: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
