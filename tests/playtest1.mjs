// Roy's playtest of 05.11 (a fresh campaign; and the online dev start, ?mode=online&play=1, which plays the same prologue):
//   1. the black battle dress bought at the armourer is hers at once: in the satchel's body slot (worn), on her, in the preview
//   2. no square of light round her: what her rig adds to the frame is her own silhouette, nothing wider (home clothes and armed)
//   3. a new journey's V owns no weapon (nothing in the hand slot or the satchel, no fighting) until the morning's sword; the
//      dev start with a later chapter keeps its spear
//   4. Charge is learnt and on the bar from the start (the temple is off the morning's list), and castable once she is armed.
//      Campaign (Roy 06.12, Divine Paths): no skill at the start of the morning (Charge comes with chapter 2), the temple is off the list,
//      and the start pick (the draft window: 1 of 3 base AOE cards) shows once the list is done, before chapter 1; online keeps the temple
//   5. Settings > Display: "Unlimited" or a limit of her own (30-360, slider and number field), stored (so_prefs) and used by the
//      main loop's gate; the V-Sync note (browser / launcher, on / off); he, en, es; the same layout in every language
//   6. no square of light round the artificer (online's crafter) beside Elaia's weaponsmith: every flame on a villager keeps
//      its built size (cast.js goldFlicker), and what she adds to the frame is her own silhouette
//   PORT=12841 node tests/playtest1.mjs   (serves this folder itself; ~15 min in software GL)
import { ROOT, serve, browserUp, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12841);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const section = async (name, fn) => { try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
async function open(q, { w = 960, h = 540, init } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(180000);
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&${q}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 900000 });
  return { page, ctx, errors };
}
// the morning's talk: lines answered by script, then free play
const toPlay = async (page) => {
  await page.evaluate(() => { const S = __g.S; S.say = async () => {}; S.talk = async () => {}; });
  await page.waitForFunction(() => !__g.cutscene && __g.flags.tutShop?.want, null, { timeout: 600000 });
};
const frames = (page, n = 4) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const hero = (page) => page.evaluate(() => { const g = __g, H = g.hero, D = g.invData(), r = g.player.rig;
  return { bare: !!H.bare, weapon: H.weapon, weapons: H.weapons.slice(), equipped: D.equipped, invWeapons: D.weapons.map((w) => w.id), skills: H.skills.slice(), slots: H.slots.slice(),
    body: H.gear.body, gearOwned: H.gearOwned.slice(), bodyEntry: D.gear.find((x) => x.id === 'battle_dress')?.equipped || false, unarmed: !!r.unarmed, dressKind: r.dressKind,
    warShown: r.warParts.filter((o) => !/^gearSock/.test(o.name || '')).every((o) => o.visible), homeShown: r.homeParts.some((o) => o.visible), want: g.flags.tutShop?.want, purse: H.count('drachma'),
    saved: JSON.parse(JSON.stringify(H)) }; });
const buy = (page, k) => page.evaluate((k) => { const g = __g, role = { sword: 'weaponsmith', shield: 'weaponsmith', dress: 'armourer', charge: 'priest' }[k];
  const npc = [...g.villagers.values()].find((n) => n.place === 'elaia' && n.role === role); return !!npc && !!g.shops.buy(npc, 't:' + k); }, k);
// the pixels a rig adds to a still frame: rendered with and without it (the game paused, the HUD hidden); hers, or a villager's (id)
async function heroFootprint(page, id = null) {
  await page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; __g.world.sky.frozen = true; __g.paused = true; });
  await sleep(1500);
  const a = await page.screenshot();
  const rig = `(${JSON.stringify(id)} ? __g.villagers.get(${JSON.stringify(id)}).rig : __g.player.rig)`;
  await page.evaluate(`${rig}.root.visible = false`); await sleep(1500);
  const b = await page.screenshot();
  await page.evaluate(`${rig}.root.visible = true; __g.paused = false; document.getElementById('ui').style.visibility = '';`);
  return page.evaluate(async ([a, b, id]) => {
    const img = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
    const [A, B] = await Promise.all([img(a), img(b)]), c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d');
    x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
    const v = (id ? __g.villagers.get(id).pos : __g.player.pos).clone(); v.y += 1; v.project(__g.R.camera); const cx = (v.x + 1) / 2 * c.width, cy = (1 - v.y) / 2 * c.height;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
    for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) { if (Math.hypot(X - cx, y - cy) > 160) continue; const i = (y * c.width + X) * 4; if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 18) { n++; x0 = Math.min(x0, X); y0 = Math.min(y0, y); x1 = Math.max(x1, X); y1 = Math.max(y1, y); } }
    return { w: x1 - x0 + 1, h: y1 - y0 + 1, n, fill: n / Math.max(1, (x1 - x0 + 1) * (y1 - y0 + 1)) };
  }, [a.toString('base64'), b.toString('base64'), id]);
}

// Roy 05.11 ("an NPC next to the weaponsmith stands inside a square of light"): a rig's flickering flames (r.flames, cast.js
// goldFlicker) keep the size they were built at. The artificer's glowing ingot is a box() part (unit geometry, its size in its
// scale), and the flicker used to set its scale outright: a metre cube of unlit light round her. The biggest flame part of
// every villager in a place, in metres
const flameSizes = (page, place) => page.evaluate(async (place) => { const THREE = await import('/js/three.module.min.js'), out = {}, s = new THREE.Vector3(), B = new THREE.Box3();
  for (const n of __g.villagers.values()) if (n.place === place) for (const f of n.rig.flames || []) { f.updateWorldMatrix(true, true); B.setFromObject(f); B.getSize(s); out[n.id] = Math.max(out[n.id] || 0, +Math.max(s.x, s.y, s.z).toFixed(3)); }
  return out; }, place);

// ---------------------------------------------------------------- the campaign, a new journey's morning (the reload point after the night)
await section('campaign', async () => {
  const { page, ctx, errors } = await open('lang=en&story=prologue&done=p_night');
  await toPlay(page);
  let h = await hero(page);
  ok('3. a new journey: no weapon (bare), nothing in the hand slot or the satchel', h.bare && h.weapons.length === 0 && h.equipped === null && h.invWeapons.length === 0, h);
  ok('3. her save keeps it: bare, no weapons', h.saved.bare === true && h.saved.weapons.length === 0, { bare: h.saved.bare, weapons: h.saved.weapons });
  ok('3. no fighting before the sword (rig unarmed: no swing, no guard, no skill)', h.unarmed);
  ok('4. campaign: no skill yet in the morning (Roy 06.12: the start pick comes when she is ready)', !h.skills.some((id) => /^CP-/.test(id)), { skills: h.skills, slots: h.slots });
  ok('4. campaign: the morning list is sword, shield, dress; no skill from the temple (Roy 06.12)', ['sword','shield','dress'].every((k) => h.want.includes(k)) && !h.want.includes('charge') && h.purse === 340, { want: h.want, purse: h.purse });
  const f0 = await heroFootprint(page);
  ok('2. home clothes: what she adds to the frame is her own silhouette (no square of light round her)', f0.w > 8 && f0.w < 60 && f0.h < 110 && f0.fill > .25, f0);

  ok('1. the dress bought', await buy(page, 'dress'));
  await frames(page, 3);
  h = await hero(page);
  ok('1. the black dress is in her satchel and worn in the body slot at once', h.gearOwned.includes('battle_dress') && h.body === 'battle_dress' && h.bodyEntry, { body: h.body, owned: h.gearOwned, entry: h.bodyEntry });
  ok('1. both her dresses are hers (the white one too, as ever)', h.gearOwned.includes('val_dress'));
  ok('1. on her: the battle dress drawn, the home chiton gone (the preview draws this same rig)', h.warShown && !h.homeShown && h.dressKind === 'war', { war: h.warShown, home: h.homeShown, kind: h.dressKind });
  ok('3. still no weapon after the dress', h.bare && h.unarmed);
  // the satchel opens with the dress in the body slot and the preview drawing her
  await page.evaluate(() => __g.ui.invBtn.click()); await sleep(2500);
  const inv = await page.evaluate(() => { const el = document.querySelector('#inventory'); const cv = el?.querySelector('canvas'); return { open: __g.ui.invOpen, canvas: !!cv && cv.width > 0, body: !!el?.querySelector('[data-slot=body] img, [data-slot=body] .icon, .eqslot[data-slot=body] img') }; });
  ok('1. the satchel shows the preview', inv.open && inv.canvas, inv);
  await page.evaluate(() => __g.ui.invBtn.click()); await sleep(500);

  ok('3. the sword bought', await buy(page, 'sword'));
  await frames(page, 2);
  h = await hero(page);
  ok('3. the sword is her first weapon: in her hand, in the hand slot', !h.bare && h.weapon === 'set_hunt_sword1' && h.weapons.join() === 'set_hunt_sword1' && h.equipped === 'set_hunt_sword1', { bare: h.bare, w: h.weapon, ws: h.weapons });
  ok('1. the dress stays on', h.body === 'battle_dress');
  ok('3. the shield bought', await buy(page, 'shield'));
  await page.waitForFunction(() => __g.flags.tutShop.done, null, { timeout: 300000 });
  await page.waitForSelector('#dpdraft .dpcard', { timeout: 300000 });
  const card = await page.evaluate(() => ({ ids: [...document.querySelectorAll('#dpdraft .dpcard')].map((c) => c.dataset.id), sub: document.querySelector('#dpdraft .dpsub')?.textContent, saved: __g.divine.state.gates[1]?.ids?.join() }));
  const R0 = await page.evaluate(async (ids) => { const R = await import('/js/divine/registry.js'); return ids.map((id) => [R.BY.get(id).role, R.BY.get(id).el]); }, card.ids);
  ok('4. campaign: the start pick shows once the list is done: 3 base AOE cards of 3 elements, "Your first skill", saved before it shows', card.ids.length === 3 && R0.every(([r]) => r === 'AOE') && new Set(R0.map(([, e]) => e)).size === 3 && /first skill/i.test(card.sub) && card.saved === card.ids.join(), { card, R0 });
  await page.evaluate(() => { document.querySelectorAll('#dpdraft .dpcard')[1].click(); document.querySelector('#dpdraft .go').click(); });
  await page.waitForFunction(() => !document.querySelector('#dpdraft'), null, { timeout: 60000 });
  const after = await page.evaluate(() => ({ pick: __g.divine.state.gates[1]?.pick, owned: __g.divine.state.owned.slice(), bar0: __g.divine.state.load.bar[0], paused: __g.paused, pend: __g.divine.pending() }));
  ok('4. campaign: the picked card is hers, on the bar, saved; nothing else granted; the game runs on', after.pick === card.ids[1] && after.owned.join() === card.ids[1] && after.bar0 === card.ids[1] && !after.paused && !after.pend.length, after);
  await page.evaluate(() => { __g.godmode = true; __g.townPeace = false; }); await frames(page, 2);
  const cast = await page.evaluate(() => { const g = __g, p = g.player; g.hero.mp = g.hero.maxMp; p.rig.unarmed = false; const T = g.townAt; g.townAt = () => null; g.townPeace = false; const r = g.castSkillId(g.divine.state.owned[0]); g.townAt = T; return { r: !!r, armed: !p.rig.unarmed }; });
  ok('4. her first skill casts once she is armed', cast.r, cast);
  const f1 = await heroFootprint(page);
  ok('2. armed and dressed: still only her silhouette', f1.w > 8 && f1.w < 70 && f1.h < 120 && f1.fill > .2, f1);
  const flc = await flameSizes(page, 'elaia');
  ok('6. campaign: every flame on Elaia\'s people keeps its built size', Object.values(flc).every((v) => v < .35), flc);
  ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

// ---------------------------------------------------------------- the online dev start plays the same prologue
await section('online dev start', async () => {
  const { page, ctx, errors } = await open('lang=en&mode=online&story=prologue&done=p_night');
  await toPlay(page);
  const h = await hero(page);
  ok('3. online dev start: no weapon', h.bare && h.weapons.length === 0 && h.equipped === null, { bare: h.bare, ws: h.weapons });
  ok('1. online dev start: the dress bought is worn', (await buy(page, 'dress')) && (await (async () => { await frames(page, 3); return (await hero(page)).body; })()) === 'battle_dress');
  // the artificer (online only) works beside Elaia's weaponsmith: her ingot is a small glow in the tongs, not a cube of light
  // (V walks up to her first: only the people near V are animated, and so flickered)
  await page.evaluate(() => { const c = __g.villagers.get('elaia_crafter0'); c.mode = 'idle'; c.t = 1e3; __g.player.pos.set(c.pos.x + 3, __g.player.pos.y, c.pos.z + 3); });
  // (4 s of the game's own time, and the follow camera caught up with V: under load software GL runs a frame a second or
  // slower, and a fixed wait measured her from a camera still ~9 m back, shadow and all, at the screen's edge)
  const t0 = await page.evaluate(() => __g.time);
  await page.waitForFunction((t0) => __g.time - t0 > 4 && __g.cam.pos.distanceTo(__g.cam.tPos) < .05, t0, { timeout: 600000, polling: 250 });
  const fl = await flameSizes(page, 'elaia');
  ok('6. online dev start: the artificer by the weaponsmith is there, with her glowing ingot', fl.elaia_crafter0 > 0, fl);
  ok('6. every flame on Elaia\'s people keeps its built size (the ingot ~.1 m, no metre cube of light)', Object.values(fl).every((v) => v < .35), fl);
  const fc = await heroFootprint(page, 'elaia_crafter0');
  ok('6. what the artificer adds to the frame is her own silhouette (no square of light round her)', fc.w > 8 && fc.w < 60 && fc.h < 110 && fc.fill > .25, fc);
  ok('online dev start: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

// ---------------------------------------------------------------- a dev start in a later chapter keeps today's spear (tests, the lvl start)
await section('later chapter', async () => {
  const { page, ctx } = await open('lang=en&mode=online&story=ch2&place=elaia&hour=11');
  const h = await page.evaluate(() => ({ bare: !!__g.hero.bare, w: __g.hero.weapon, ws: __g.hero.weapons }));
  ok('3. a dev start past the prologue keeps the spear (not a new journey)', !h.bare && h.w === 'village_spear' && h.ws.includes('village_spear'), h);
  // ---- 5. the FPS options, in the browser (V-Sync always on)
  await page.evaluate(() => { localStorage.removeItem('so_prefs'); });
  const P = await page.evaluate(async () => { const m = await import('/js/prefs.js'); const out = {};
    for (const v of [0, 29, 30, 144, 360, 999, 59.6, 'x']) out[v] = m.setPref('fpsCap', v);
    const st = { last: 0 }; let n = 0; for (let t = 0; t < 1000; t += 1000 / 240) if (m.frameDue(st, t, 144)) n++; out.due144 = n;
    m.setPref('fpsCap', 0); return out; });
  ok('5. the limit takes any whole number 30-360, 0 is Unlimited', P[0] === 0 && P[29] === 30 && P[30] === 30 && P[144] === 144 && P[360] === 360 && P[999] === 360 && P['59.6'] === 60 && P.x === 0, P);
  ok('5. a 144 limit on a 240 Hz pace draws ~144 a second', P.due144 >= 140 && P.due144 <= 146, P.due144);
  await page.keyboard.press('Escape'); await page.waitForSelector('#pause .fpsbox', { state: 'attached' });
  await page.evaluate(() => document.querySelector('#pause [data-tab=display]')?.click()); await sleep(300);
  const read = () => page.evaluate(async () => { const b = document.querySelector('#pause .fpsbox'), $ = (a) => b.querySelector(`[data-a=${a}]`), m = await import('/js/prefs.js'), n = $('fpsnote'), R = (e) => e.getBoundingClientRect();
    return { unl: $('fpsunl').getAttribute('aria-pressed'), cus: $('fpscustom').getAttribute('aria-pressed'), dis: $('fpscap').disabled, val: $('fpscap').value, num: $('fpsnum').value, cap: m.pref('fpsCap'), custom: m.pref('fpsCustom'),
      note: n.hidden ? '' : n.textContent, legend: b.querySelector('legend').textContent, xU: R($('fpsunl')).x, xC: R($('fpscustom')).x, xS: R($('fpscap')).x, xN: R($('fpsnum')).x,
      stored: JSON.parse(localStorage.getItem('so_prefs') || '{}').fpsCap }; });
  let s = await read();
  ok('5. Display pane: Unlimited chosen, the number disabled, the browser\'s V-Sync note', s.unl === 'true' && s.cus === 'false' && s.dis && s.cap === 0 && /V-Sync is always on/.test(s.note), s);
  await page.evaluate(() => document.querySelector('#pause [data-a=fpscustom]').click()); await sleep(150);
  s = await read();
  ok('5. Custom limit: the last number (60) comes back and applies', s.cus === 'true' && !s.dis && s.cap === 60 && s.num === '60', s);
  await page.evaluate(() => { const n = document.querySelector('#pause [data-a=fpsnum]'); n.focus(); n.value = '165'; n.dispatchEvent(new Event('change')); n.blur(); }); await sleep(150);
  s = await read();
  ok('5. a typed 165: the limit is 165, the slider follows, stored', s.cap === 165 && s.custom === 165 && s.val === '165' && s.stored === 165, s);
  await page.evaluate(() => { const sl = document.querySelector('#pause [data-a=fpscap]'); sl.value = '240'; sl.dispatchEvent(new Event('input')); }); await sleep(150);
  s = await read();
  ok('5. the slider to 240: the limit and the field follow', s.cap === 240 && s.num === '240', s);
  await page.evaluate(() => { const n = document.querySelector('#pause [data-a=fpsnum]'); n.focus(); n.value = '5000'; n.dispatchEvent(new Event('change')); n.blur(); }); await sleep(150);
  ok('5. out of range typed (5000): held at 360', (await read()).cap === 360);
  await page.evaluate(() => document.querySelector('#pause [data-a=fpsunl]').click()); await sleep(150);
  s = await read();
  ok('5. Unlimited again: 0, the own number kept for next time', s.cap === 0 && s.custom === 360 && s.unl === 'true', s);
  const en = s;
  await page.evaluate(() => document.querySelector('#pause [data-a=resume]')?.click());
  await page.waitForFunction(() => !__g.paused && !document.getElementById('pause'), null, { timeout: 30000 }).catch(() => {});
  const run = await page.evaluate(async () => { const m = await import('/js/prefs.js'); m.setPref('fpsCap', 30); const t0 = __g.time; let n = 0; const u = { fn: () => { n++; return true; } }; __g.updaters.push(u); await new Promise((r) => setTimeout(r, 5000)); u.fn = () => false; m.setPref('fpsCap', 0); return { n, ok: __g.time > t0, paused: __g.paused, pause: !!document.getElementById('pause'), cut: __g.cutscene }; });
  ok('5. the main loop keeps running under a custom limit', run.ok && run.n >= 1, run);
  await ctx.close();
  // Hebrew and Spanish: the text, the same layout (the two buttons and the slider in the same order, left to right)
  for (const lang of ['he', 'es']) {
    const o = await open(`lang=${lang}&mode=online&story=ch2&place=elaia&hour=11`);
    await o.page.keyboard.press('Escape'); await o.page.waitForSelector('#pause .fpsbox', { state: 'attached' });
    await o.page.evaluate(() => document.querySelector('#pause [data-tab=display]')?.click()); await sleep(300);
    const t = await o.page.evaluate(() => { const b = document.querySelector('#pause .fpsbox'), $ = (a) => b.querySelector(`[data-a=${a}]`), R = (e) => e.getBoundingClientRect();
      return { legend: b.querySelector('legend').textContent, unl: $('fpsunl').textContent, cus: $('fpscustom').textContent, note: $('fpsnote').textContent, xU: R($('fpsunl')).x, xC: R($('fpscustom')).x, xS: R($('fpscap')).x, xN: R($('fpsnum')).x }; });
    const want = lang === 'he' ? /הגבלת FPS/.test(t.legend) && t.unl === 'ללא הגבלה' && /V-Sync/.test(t.note) && /[א-ת]/.test(t.note) : t.legend === 'Límite de FPS' && t.unl === 'Sin límite' && /V-Sync/.test(t.note);
    ok(`5. ${lang}: the FPS box in ${lang}`, want, t);
    ok(`5. ${lang}: not mirrored (Unlimited left of Custom, slider left of the number, as in English)`, t.xU < t.xC && t.xS < t.xN && Math.abs(t.xU - en.xU) < 4 && Math.abs(t.xC - en.xC) < 4, { t, en: { xU: en.xU, xC: en.xC } });
    await o.ctx.close();
  }
});

// ---------------------------------------------------------------- 5. in the launcher (its soShell stood in): V-Sync on, then off
for (const on of [true, false]) await section(`launcher vsync ${on}`, async () => {
  const { page, ctx } = await open('lang=en&mode=online&story=ch2&place=elaia&hour=11', { init: `window.soShell = { launcher: true, lang: 'en', mode: 'campaign', version: 'test', session: null, storeSession: () => {}, setFullScreen: async () => {}, isFullScreen: async () => false, onFullScreen: () => {}, displayHz: async () => 144, vsync: { on: ${on}, want: ${on} }, setVsync: async (v) => ({ on: ${on}, want: !!v }) };` });
  await page.keyboard.press('Escape'); await page.waitForSelector('#pause .fpsbox', { state: 'attached' });
  await sleep(500);
  const n = await page.evaluate(() => { const n = document.querySelector('#pause [data-a=fpsnote]'); return { note: n.hidden ? '' : n.textContent, next: document.querySelector('#pause .fpsbox').nextElementSibling?.dataset.a }; });
  ok(`5. launcher, V-Sync ${on ? 'on' : 'off'}: the note says what holds the rate`, on ? /V-Sync is on: at most your screen's refresh rate \(144 Hz\)/.test(n.note) : /V-Sync is off/.test(n.note), n);
  ok(`5. launcher: the V-Sync button follows the FPS box`, n.next === 'vsync', n);
  await ctx.close();
});

await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`PLAYTEST1: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
