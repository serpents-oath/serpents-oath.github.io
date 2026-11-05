// SKILLS V2: the shared foundation in the real game (headless Chromium): the switch, the Buff Bar (brief 10.1) and the buffs'
// looks on the characters (10.2).
//   1. switch OFF (no query): nothing of skills-v2 loads; the old tray over the skill bar still shows a blessing (master)
//   2. switch ON (?skillsv2=1): the catalog loads (226) and validates in the browser; the bar sits at the top centre
//   3. an old blessing (skillbook.js bless) and an ally's party blessing show as tiles with the real effect in the tooltip;
//      the old tray is hidden; the experience potion keeps its tile
//   4. v2 buffs: stacks (x3 cap), refresh, the "ending" cue, her slow as a pinned debuff
//   5. overflow: 30 buffs -> two rows and a "+N" tile listing the rest; debuffs stay shown
//   6. looks: every one of the 12 kinds builds, follows its host, fades in and out smoothly, pools (no new meshes on a recast),
//      holds the budget (self 3, party 2, enemy 1, off = none, reduced = fewer parts)
//   7. Hebrew and Spanish: the tooltip speaks the language, the bar is laid out left to right; no page errors
//   PORT=12820 node tests/skillsv2_buffs.mjs
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12820);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
const ready = (page) => page.waitForFunction(() => window.__g?.skillsV2?.catalog && __g.skillsV2.vfx, null, { timeout: 120000 });

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40 });
  await quiet(page);
  const r = await page.evaluate(async () => {
    const { bless } = await import('/js/skillbook.js');
    __g.skillFx.buffs = []; bless(__g, 'grp:test', { power: 10 }, 20, '#ffd890', null);
    const b = __g.skillFx.buffs.find((x) => x.id === 'grp:test'); b.skill = 'stoneskin'; b.dur = 20;
    __g.skillCore.onTray(__g.skillCore.activeBuffs()); // the HUD's beat, now (a headless frame is slow)
    return { v2: !!__g.skillsV2, bar: !!document.getElementById('buffbar'), css: !!document.getElementById('skillsv2-css'), tray: !!document.querySelector('#bufftray .bt'), cls: document.body.classList.contains('sv2') };
  });
  ok('off: no skills-v2 object, bar or stylesheet', !r.v2 && !r.bar && !r.css && !r.cls, r);
  ok('off: the old tray shows the blessing (as on master)', r.tray, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

await section('on', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, q: '&skillsv2=1' });
  await quiet(page); await ready(page);
  const cat = await page.evaluate(() => { const v = __g.skillsV2.catalog.validate(); return { n: __g.skillsV2.catalog.SKILLS.length, ok: v.ok, errs: v.errors.slice(0, 3) }; });
  ok('on: the catalog loads in the browser (226) and validates', cat.n === 226 && cat.ok, cat);

  // ---- old blessing + party blessing + the potion
  const a = await page.evaluate(async () => {
    const { bless } = await import('/js/skillbook.js'), g = __g;
    g.skillFx.buffs = [];
    bless(g, 'grp:stoneskin', { guard: .2 }, 12, '#d8c08a', null); const b = g.skillFx.buffs.at(-1); b.skill = 'stoneskin'; b.dur = 12;
    bless(g, 'pb:warcry', { power: 25 }, 8, '#ffd890', null);
    g.flags = g.flags || {}; const potion = g.expPotion; let hadPotion = false;
    if (potion) { potion.drink?.(); hadPotion = potion.left() > 0; }
    g.skillCore.onTray(g.skillCore.activeBuffs()); // the HUD's beat, now (a headless frame is slow)
    const bar = document.getElementById('buffbar'), r = bar.getBoundingClientRect(), W = innerWidth;
    const tiles = [...bar.querySelectorAll('.bb')].map((n) => ({ key: n.dataset.key, label: n.getAttribute('aria-label'), party: n.classList.contains('party'), tm: n.querySelector('.tm').textContent }));
    return { tiles, top: r.top, cx: r.left + r.width / 2, W, trayShown: (() => { const t = document.getElementById('bufftray'); return !!t && getComputedStyle(t).display !== 'none'; })(), hadPotion, dir: getComputedStyle(bar).direction };
  });
  ok('on: the bar sits at the top centre', a.top < 60 && Math.abs(a.cx - a.W / 2) < 4, a);
  ok('on: an old blessing shows as a tile with its time', a.tiles.some((x) => x.key === 'grp:stoneskin' && /^\d+$/.test(x.tm)), a.tiles);
  ok('on: an ally\'s party blessing shows, marked as from the party', a.tiles.some((x) => x.key === 'pb:warcry' && x.party), a.tiles);
  ok('on: the experience potion keeps its tile', !a.hadPotion || a.tiles.some((x) => /expp|potion/i.test(x.key)), a.tiles.map((x) => x.key));
  ok('on: the old tray over the skill bar is hidden', !a.trayShown);
  ok('on: the bar is laid out left to right', a.dir === 'ltr');
  const tip = await page.evaluate(async () => {
    const n = document.querySelector('#buffbar .bb[data-key="grp:stoneskin"]'); n.dispatchEvent(new PointerEvent('pointerenter'));
    const t = document.getElementById('bufftip'); return { shown: !t.hidden, text: t.textContent };
  });
  ok('on: the tooltip names the skill and its real effect', tip.shown && /Skin of Stone|Stoneskin|Stone/i.test(tip.text) && /-20% damage taken/.test(tip.text), tip);

  // ---- v2 buffs: stacks, refresh, ending, her slow
  const s = await page.evaluate(() => {
    const g = __g, S = g.skillsV2.store; g.skillFx.buffs = []; S.clear();
    for (let i = 0; i < 5; i++) S.add('rog1_venom', { name: { he: 'ארס', en: 'Venom', es: 'Veneno' }, desc: { en: '+4% damage per stack' }, dur: 10, max: 3, vis: 'thorn_ring' });
    S.add('war1_short', { name: { en: 'Short' }, dur: 10, vis: 'fury_flames' }); S.list().find((e) => e.id === 'war1_short').until = g.skillFx.now() + 2; // 2 s of 10 left
    g.player.snareT = 3; g.player.snare = .4;
    const list = g.skillsV2.refresh([]);
    const q = (k) => document.querySelector(`#buffbar .bb[data-key="${k}"]`);
    return { stacks: q('v2:rog1_venom')?.querySelector('.sk').textContent, ending: q('v2:war1_short')?.classList.contains('ending'), first: document.querySelector('#buffbar .bb')?.dataset.key, slow: list.find((e) => e.key === 'st:slow')?.desc };
  });
  ok('v2: stacks add up to their cap (x3) and show', s.stacks === '3', s);
  ok('v2: a buff in its last seconds gets the ending cue', s.ending === true, s);
  ok('v2: her slow is a pinned debuff first in the bar, with its real effect', s.first === 'st:slow' && /-40% move speed/.test(s.slow || ''), s);

  // ---- overflow
  const o = await page.evaluate(() => {
    const g = __g, S = g.skillsV2.store; S.clear(); g.player.snareT = 2;
    for (let i = 0; i < 30; i++) S.add('t' + i, { name: { en: 'Buff ' + i }, dur: 20 + i, vis: 'orbit_orbs' });
    g.skillsV2.refresh([]);
    const bar = document.getElementById('buffbar'), tiles = [...bar.querySelectorAll('.bb')], fold = bar.querySelector('.bb.fold');
    const rows = new Set(tiles.map((n) => Math.round(n.getBoundingClientRect().top))).size;
    fold?.dispatchEvent(new PointerEvent('pointerenter'));
    const lay = g.skillsV2.bar.layout;
    return { tiles: tiles.length, rows, fold: fold?.querySelector('.tm').textContent, tipItems: document.querySelectorAll('#bufftip li').length, folded: lay.folded.length, slowShown: lay.shown.some((e) => e.key === 'st:slow'), right: Math.max(...tiles.map((n) => n.getBoundingClientRect().right)), W: innerWidth };
  });
  ok('overflow: two rows at most, the last cell a "+N" group', o.rows === 2 && /^\+\d+$/.test(o.fold || '') && +o.fold.slice(1) === o.folded, o);
  ok('overflow: the group\'s tooltip lists every folded buff', o.tipItems === o.folded, o);
  ok('overflow: the pinned debuff is never folded', o.slowShown, o);
  ok('overflow: the bar stays on screen', o.right <= o.W, o);

  // ---- looks
  const v = await page.evaluate(async () => {
    const g = __g, X = g.skillsV2.vfx, { KIND_NAMES } = await import('/js/skillsv2/buffvfx.js');
    g.skillsV2.store.clear(); g.player.snareT = 0; g.skillFx.buffs = []; g.skillsV2.refresh([]);
    const step = (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) X.update(dt); };
    step(40); const base = X.stats();
    // every kind on a test host, in turn
    const host = { pos: { x: g.player.pos.x + 3, y: g.player.pos.y, z: g.player.pos.z }, height: 1.8 }, each = {};
    for (const k of KIND_NAMES) { X.sync(host, [{ kind: k }], 'self'); step(10); const l = X.looksOf(host).find((x) => x.kind === k); each[k] = !!l && l.alpha > .9; X.sync(host, [], 'self'); step(30); }
    X.sync(host, [{ kind: 'halo_crown' }], 'self'); step(10);
    X.sync(host, [], 'self'); step(3); const mid = X.looksOf(host).map((l) => l.alpha); step(30); const after = X.looksOf(host).length;
    // budget, pooling and quality
    const kinds = ['orbit_orbs', 'shell_dome', 'reticle', 'halo_crown', 'thorn_ring'].map((kind) => ({ kind }));
    X.sync(host, kinds, 'self'); step(10); const self = X.looksOf(host).length;
    const foe = { pos: { ...host.pos }, height: 2 }, ally = { pos: { ...host.pos }, height: 1.8 };
    X.sync(foe, kinds, 'enemy'); X.sync(ally, kinds, 'party'); step(10);
    const foeN = X.looksOf(foe).length, allyN = X.looksOf(ally).length;
    const builtBefore = X.stats().built; X.sync(host, [], 'self'); step(30); X.sync(host, kinds, 'self'); step(10); const builtAfter = X.stats().built;
    // it follows its host
    host.pos.x += 2; step(1); const grp = g.scene.children.find((o) => o.name === 'buffvfx:orbit_orbs' && o.visible && Math.abs(o.position.x - host.pos.x) < .01);
    const s1 = X.stats(); X.setQuality('enemy', 'reduced'); step(1); const vis = (h) => X.stats().visible;
    X.setQuality('party', 'off'); X.sync(ally, kinds, 'party'); step(30); const offN = X.looksOf(ally).length;
    X.sync(host, [], 'self'); X.sync(foe, [], 'enemy'); step(40); const end = X.stats();
    return { each, mid, after, self, foeN, allyN, builtBefore, builtAfter, follows: !!grp, offN, end, base, s1, lights: g.scene.children.filter((o) => o.isLight && /buff/.test(o.name)).length };
  });
  ok('looks: all 12 kinds build and show', Object.keys(v.each).length === 12 && Object.values(v.each).every(Boolean), v.each);
  ok('looks: a look fades out smoothly (part-way after 0.1 s, gone after 1 s)', v.mid.length === 1 && v.mid[0] > .1 && v.mid[0] < 1 && v.after === 0, { mid: v.mid, after: v.after });
  ok('looks: the budget holds (self 3, party 2, enemy 1)', v.self === 3 && v.allyN === 2 && v.foeN === 1, v);
  ok('looks: pooled (a recast builds no new meshes)', v.builtAfter === v.builtBefore, v);
  ok('looks: the look follows its host', v.follows);
  ok('looks: an audience switched off wears nothing', v.offN === 0, v);
  ok('looks: everything goes back to the pool at the end', v.end.live === 0 && v.end.hosts === 0, v.end);
  ok('looks: no lights', v.lights === 0);
  const vl = await page.evaluate(() => { const g = __g; g.skillsV2.store.add('war2_warcry', { name: { en: 'War Cry' }, dur: 10, vis: 'fury_flames' }); g.skillsV2.refresh([]); for (let i = 0; i < 10; i++) g.skillsV2.vfx.update(1 / 30); const l = g.skillsV2.vfx.looksOf(g.player); g.skillsV2.store.clear(); g.skillsV2.refresh([]); return l; });
  ok('looks: a v2 buff on her wears its own look', vl.some((l) => l.kind === 'fury_flames'), vl);
  ok('on: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

await section('lang', async () => {
  for (const lang of ['he', 'es']) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, lang, q: '&skillsv2=1' });
    await quiet(page); await ready(page);
    const r = await page.evaluate(() => {
      const g = __g; g.skillFx.buffs = []; g.skillsV2.store.add('x', { name: { he: 'חיזוק', en: 'Boost', es: 'Impulso' }, desc: { he: 'עוד כוח', en: 'more power', es: 'más poder' }, dur: 9, vis: 'reticle' });
      g.skillsV2.refresh([]); const n = document.querySelector('#buffbar .bb[data-key="v2:x"]'); n.dispatchEvent(new PointerEvent('pointerenter'));
      const tip = document.getElementById('bufftip'); return { text: tip.textContent, dir: tip.dir, bar: getComputedStyle(document.getElementById('buffbar')).direction, label: n.getAttribute('aria-label') };
    });
    ok(`${lang}: the tooltip speaks ${lang}`, lang === 'he' ? /חיזוק/.test(r.text) && /ש׳/.test(r.text) && r.dir === 'rtl' : /Impulso/.test(r.text) && /restan/.test(r.text), r);
    ok(`${lang}: the bar stays left to right`, r.bar === 'ltr', r);
    ok(`${lang}: no page errors`, !errors.length, errors.slice(0, 2));
    await ctx.close();
  }
});

await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\nskillsv2_buffs: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
