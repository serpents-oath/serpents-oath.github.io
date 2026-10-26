// v31b capes (Roy: "in the wings' slot, add capes, for the lower levels"). Runs the real game in headless Chromium:
//   1. the catalog: three capes in the wings' category below the first wings, each level window ending where the next begins
//   2. wearing one: it goes into the back (wings) slot, the rig carries the cloth and no wings; a cape and wings replace each
//      other, never both
//   3. it renders and moves (idle, walking, a run, blows) with no page errors and only finite cloth; a slung blade lies over it
//   4. the satchel drawer: the worn slot reads Wings / Cape with the cape's name, its card's hover names it a Cape with the
//      cape's note, and a double-click on another cape swaps it in
//   5. where they come from: the Elaia shepherd's quest gives the chlamys, the Corinth smith's an Epic hoplite cloak, the
//      armourer sells them at low levels, the drops roll them under level 10 only
//   6. a save and a reload: the cape (an Epic one) is still owned and worn, and on her back, after Continue from the home screen
//   PORT=8996 node tests/v31b_capes.mjs     (a static server serving this folder on PORT)
// Prints one line per check and "V31B CAPES: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8996);
const URL = `http://localhost:${PORT}/index.html`;
const SHOTS = process.env.SHOTS || ''; // a folder: the drawer and an icon are saved there for a look
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const CAPES = ['sa_shepherd_chlamys', 'sa_hunter_cloak', 'sa_hoplite_cloak'];

const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.addInitScript(() => { try { localStorage.removeItem('so_winpos_v1'); localStorage.removeItem('so_winpos_v2'); localStorage.removeItem('so_pv_open'); } catch { /* */ } });
await page.goto(`${URL}?play=1&nohow=1&nosave=1&lvl=12&story=ch2&god=1&lang=en`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 240000 });
await sleep(1500);
await page.evaluate(async () => {
  window.__CAT = await import('/js/catalog.js'); window.__M = await import('/js/models.js');
  // a flat, dry spot out of town (in a town at peace her weapons are on her back and she does not fight), no foes about
  const g = __g, p = g.player.pos, H = (x, z) => g.world.ground(x, z);
  let spot = null; for (let r = 30; r < 600 && !spot; r += 8) for (let a = 0; a < 6.28; a += .3) {
    const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (g.townAt?.(x, z) || H(x, z) < .5) continue;
    let dry = true; for (let k = 0; k < 8; k++) if (H(x + Math.sin(k * .785) * 5, z + Math.cos(k * .785) * 5) < .5) dry = false; if (!dry) continue;
    if (Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6 < .04) { spot = [x, z]; break; }
  }
  window.__spot = spot;
  setInterval(() => { for (const e of __g.enemies) if (!e.dead) { e.dead = true; e.rig?.root?.removeFromParent(); } }, 200);
});

// ================================================================== 1. the catalog
{
  const c = await page.evaluate((ids) => {
    const C = __CAT, wings = C.BASE_IDS.map((b) => C.BASES[b]).filter((d) => d.cat === 'wings' && !d.cape);
    return { first: Math.min(...wings.map((d) => d.lvl)), capes: ids.map((id) => { const d = C.BASES[id], I = C.itemInfo(C.makeId(id, d.lvl, 0)); return { id, lvl: d.lvl, max: d.max, cat: d.cat, kind: d.kind, cape: !!I?.cape, slot: I?.slot, set: d.setId, def: I?.stats?.defense, en: I?.name?.en, he: I?.name?.he, es: I?.name?.es }; }),
      list: C.CAPES.map((x) => x.id), solo: C.BASE_IDS.filter((b) => C.BASES[b].kind === 'standalone').length, isCape: ids.every(C.isCapeId) && !C.isCapeId('sa_stymphalian_pinions') };
  }, CAPES);
  ok('three capes in the catalog', c.list.join() === CAPES.join(), c.list.join());
  ok('every cape is in the wings category, a cape, and of no set', c.capes.every((x) => x.cat === 'wings' && x.kind === 'cape' && x.cape && !x.set), JSON.stringify(c.capes.map((x) => [x.cat, x.kind, x.cape, x.set])));
  ok('capes come before the first wings, rising in level', c.capes.every((x, i) => x.max < c.first && (!i || x.lvl > c.capes[i - 1].lvl)), `${c.capes.map((x) => `${x.lvl}-${x.max}`).join(', ')}; wings from ${c.first}`);
  ok('each cape\'s window ends where the next begins (no gap, no overlap)', c.capes.every((x, i) => !i || x.lvl === c.capes[i - 1].max + 1) && c.capes[c.capes.length - 1].max === c.first - 1);
  ok('a later cape guards more', c.capes.every((x, i) => !i || x.def > c.capes[i - 1].def), c.capes.map((x) => x.def?.toFixed(5)).join(' < '));
  ok('names in Hebrew, English and Spanish', c.capes.every((x) => x.he && x.en && x.es), c.capes.map((x) => x.en).join(', '));
  ok('isCapeId tells a cape from wings', c.isCape);
  ok('the 48 standalone pieces are untouched', c.solo === 48, String(c.solo));
}

// ================================================================== 2. wearing one, and the wings' exclusion
const worn = () => page.evaluate(() => { const r = __g.player.rig; return { back: __g.hero.gear.back, cape: !!r.cape, wings: r.wings?.length || 0, cloth: !!r.cape?.mesh?.parent, flaps: !!r.backFlaps, rope: !!r.cape?.rope && r.ropes.includes(r.cape.rope), ropes: r.ropes?.length || 0 }; });
const wear = (id) => page.evaluate((id) => { const H = __g.hero; __CAT.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); const k = H.wear(id); __g.player.wearGear(); return k; }, id);
{
  const ropes0 = (await worn()).ropes;
  const k = await wear('sa_hunter_cloak');
  let w = await worn();
  ok('wearing a cape: it takes the back (wings) slot', k === 'back' && w.back === 'sa_hunter_cloak', `${k} ${w.back}`);
  ok('on her: the cloth, its hinge and its rope; no wings', w.cape && w.cloth && w.flaps && w.rope && w.wings === 0 && w.ropes === ropes0 + 1, JSON.stringify(w));
  const wid = await page.evaluate(() => __CAT.BASE_IDS.find((b) => __CAT.BASES[b].cat === 'wings' && !__CAT.BASES[b].cape && __CAT.BASES[b].kind === 'standalone'));
  await wear(wid); w = await worn();
  ok('wings over a cape: the wings are worn, the cape is gone (rope and all)', w.back === wid && !w.cape && w.wings > 0 && !w.flaps && w.ropes === ropes0, JSON.stringify(w));
  await wear('sa_hoplite_cloak'); w = await worn();
  ok('a cape over wings: the cape is worn, the wings are gone', w.back === 'sa_hoplite_cloak' && w.cape && w.wings === 0, JSON.stringify(w));
  const both = await page.evaluate(() => Object.values(__g.hero.gear).filter((id) => id && __CAT.itemInfo(id)?.slot === 'wings').length);
  ok('never a cape and wings together', both === 1, String(both));
  await wear('sa_shepherd_chlamys'); w = await worn();
  ok('a cape over a cape: one at a time', w.back === 'sa_shepherd_chlamys' && w.cape && w.ropes === ropes0 + 1, JSON.stringify(w));
  await page.evaluate(() => { __g.hero.wear(null, 'back'); __g.player.wearGear(); }); w = await worn();
  ok('taken off: nothing on her back', !w.back && !w.cape && !w.flaps && w.ropes === ropes0, JSON.stringify(w));
}

// ================================================================== 3. it renders and moves
{
  await wear('sa_hoplite_cloak');
  await page.evaluate(async () => { if (__spot) await __g.teleport(...__spot); });
  const e0 = errors.length;
  const cloth = () => page.evaluate(() => { const C = __g.player.rig.cape, a = C.geo.attributes.position.array; let fin = true, s = 0; for (const v of a) { if (!Number.isFinite(v)) fin = false; s += v; } const col = C.cols[C.nc >> 1]; const t = col[0].getWorldPosition(col[0].position.clone()), b = col[col.length - 1].localToWorld(col[0].position.clone().set(0, -C.seg, 0)); return { fin, s, ang: Math.atan2(Math.hypot(b.x - t.x, b.z - t.z), t.y - b.y) }; });
  let idle = null; for (let i = 0; i < 24; i++) { await sleep(500); idle = await cloth(); if (i >= 5 && idle.ang < .45) break; } // (it settles after the teleport's landing: up to 12 s on a slow machine)
  await sleep(400); const idle2 = await cloth();
  ok('at rest: the cloth hangs down her back (under 30 degrees off plumb)', idle.fin && idle.ang < .52, `${(idle.ang * 57.3).toFixed(0)} deg`);
  ok('at rest it still breathes (the cloth moves a little)', idle.s !== idle2.s);
  let maxRun = 0;
  await page.keyboard.down('KeyD'); await page.keyboard.down('ShiftLeft');
  for (let i = 0; i < 6; i++) { await sleep(250); const c = await cloth(); maxRun = Math.max(maxRun, c.ang); if (!c.fin) maxRun = 99; }
  await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyD');
  ok('running: it trails behind her, never flat out (between 20 and 80 degrees)', maxRun > .35 && maxRun < 1.4, `${(maxRun * 57.3).toFixed(0)} deg`);
  await page.evaluate(() => { __g.fightAt = 1e9; });
  let atk = 0;
  for (let k = 0; k < 3; k++) { await page.keyboard.down('KeyJ'); await sleep(40); await page.keyboard.up('KeyJ'); await sleep(200); atk = Math.max(atk, await page.evaluate(() => __g.player.rig.cape.atk)); }
  await page.evaluate(() => { __g.fightAt = -99; });
  ok('a blow makes it billow (the cape feels the swing)', atk > .3, atk.toFixed(2));
  const fin = await cloth();
  ok('the cloth stays finite through it all', fin.fin);
  // slung over it: a blade stowed on her back lies on the cape, and the cape is held under it
  const st = await page.evaluate(() => {
    const r = __g.player.rig; __M.stowWeapons(r, true); r.root.updateMatrixWorld(true);
    const w = r._stowed?.[0]?.o, inv = r.torso.matrixWorld.clone().invert(), z = w ? w.getWorldPosition(w.position.clone()).applyMatrix4(inv).z : null;
    const lid = r.capeLid?.length || 0; __M.stowWeapons(r, false); r.root.updateMatrixWorld(true);
    const lid2 = r.capeLid?.length || 0; return { stowed: !!w, z, lid, lid2 };
  });
  ok('a blade stowed on her back holds the cape under it (and lets go when drawn)', st.stowed && st.lid > 0 && st.lid2 === 0, JSON.stringify(st));
  await page.evaluate(() => { const r = __g.player.rig; for (let i = 0; i < 10; i++) __M.animateRig(r, 1 / 60, { moving: false }); });
  ok('rendered and moved with no page errors', errors.length === e0, errors[e0]?.slice(0, 200));
}

// ================================================================== 4. the satchel drawer
{
  await wear('sa_hunter_cloak');
  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(300); }
    for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
    document.querySelector('#inventory .tab[data-tab="gear"]').click(); await sleep(200);
  });
  await sleep(1200);
  const slot = await page.evaluate(() => { const b = document.querySelector('#previewwin .pdslot[data-slot="back"], #inventory .pdslot[data-slot="back"]'); return b ? { lab: b.getAttribute('aria-label'), cls: b.className, k: b.dataset.k || '', ic: b.querySelector('.tic')?.getAttribute('style') || '' } : null; });
  ok('the drawer\'s back slot reads Wings / Cape with the worn cape', !!slot && /Wings \/ Cape/.test(slot.lab) && /Hunter's Cloak/.test(slot.lab) && /filled/.test(slot.cls) && slot.k.endsWith('sa_hunter_cloak'), slot && slot.lab);
  // its icon: drawn from the model (a data url), once it arrives
  const icon = await page.evaluate(async () => { const W = await import('/js/weapons.js'); const u = await W.iconFor('sa_hunter_cloak'); return typeof u === 'string' ? u : ''; });
  ok('the cape has an icon drawn from its model', icon.startsWith('data:image'), icon.slice(0, 30));
  // the bag: another cape's card, its hover card, then a double-click to wear it
  const cardK = await page.evaluate((id) => { const c = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((b) => b.dataset.k.endsWith(':' + id)); c?.scrollIntoView({ block: 'center' }); return c ? c.dataset.k : null; }, 'sa_hoplite_cloak');
  ok('another cape is in the bag\'s armour section', !!cardK, String(cardK));
  if (cardK) {
    const loc = page.locator(`#inventory .bcell[data-k="${cardK}"]`);
    let tip = '';
    for (let i = 0; i < 3 && !/Cape/.test(tip); i++) { // (the card opens after a short hover delay: moved onto the cell again if it has not)
      await page.mouse.move(5, 5); await sleep(200); await loc.hover();
      for (let k = 0; k < 10 && !/Cape/.test(tip); k++) { await sleep(300); tip = await page.evaluate(() => { const t = document.getElementById('itemtip'); return t ? t.innerText : ''; }); }
    }
    ok('its hover card names it a Cape, with its level and the cape\'s note', /Cape/.test(tip) && /Hoplite/.test(tip) && /in place of wings/.test(tip) && !/Standalone item/.test(tip), tip.replace(/\n/g, ' | ').slice(0, 220));
    const search = await page.evaluate(() => { const C = __CAT; return [...document.querySelectorAll('#inventory .bcell[data-k]')].length; });
    ok('the bag lists its cells', search > 0);
    await loc.dblclick(); await sleep(900);
    const w = await worn();
    ok('a double-click on it in the bag wears it in the back slot', w.back === 'sa_hoplite_cloak' && w.cape && w.wings === 0, JSON.stringify(w));
    const slot2 = await page.evaluate(() => document.querySelector('.pdslot[data-slot="back"]')?.getAttribute('aria-label') || '');
    ok('the drawer slot follows it', /Hoplite/.test(slot2), slot2);
  }
  if (SHOTS) {
    const fs = await import('node:fs');
    await page.mouse.move(5, 5); await sleep(1500);
    await page.screenshot({ path: SHOTS + '/drawer.png' });
    if (icon) fs.writeFileSync(SHOTS + '/icon_hunter.png', Buffer.from(icon.split(',')[1], 'base64'));
  }
  await page.evaluate(() => { if (__g.ui.invOpen) __g.ui.invBtn.click(); });
}

// ================================================================== 5. where they come from
{
  const s = await page.evaluate(async () => {
    const Q = await import('/js/quests.js'), C = __CAT;
    const q = (id) => Q.QUESTS.find((x) => x.id === id);
    const boars = (q('q_boars')?.reward?.items || []).map((x) => x.join(':')), cor = (q('q_corhelm')?.reward?.items || []).map((x) => x.join(':'));
    // the drops: what can roll at levels 1 to 15 (the catalog's own roll), capes counted
    const rolled = {}; for (let L = 1; L <= 15; L++) for (const d of C.basesAt(L, 'wings')) (rolled[L] ||= []).push(d.id);
    return { boars, cor, rolled };
  });
  ok('the Elaia shepherd\'s quest gives the shepherd\'s chlamys', s.boars.some((x) => x.startsWith('sa_shepherd_chlamys')), s.boars.join(', '));
  ok('the Corinth smith\'s quest gives the hoplite cloak, Epic at least', s.cor.some((x) => /^sa_hoplite_cloak:1:1$/.test(x)), s.cor.join(', '));
  const at = (L) => s.rolled[L] || [];
  ok('the drops roll the right cape for her level, and only wings from level 10', at(1).includes('sa_shepherd_chlamys') && at(4).includes('sa_hunter_cloak') && at(7).includes('sa_hoplite_cloak') && at(12).every((id) => !/^sa_(shepherd|hunter_cloak|hoplite_cloak)/.test(id)), JSON.stringify({ 1: at(1), 4: at(4), 7: at(7), 12: at(12) }));
  const shop = await page.evaluate(() => { // a town of level 3's armourer (her own level as it is)
    const S = __g.shops, at3 = Object.assign(Object.create(Object.getPrototypeOf(S)), S, { townLevel: () => 3 });
    return at3.stock({ role: 'armourer', place: 'elaia' }).map((x) => x.id);
  });
  ok('the armourer of a low-level town sells the capes (and no wings yet)', shop.some((id) => id.startsWith('sa_shepherd_chlamys')) && shop.some((id) => id.startsWith('sa_hunter_cloak')) && !shop.some((id) => /pinions|icarus/.test(id)), shop.filter((id) => /cloak|chlamys|pinion/.test(id)).join(', '));
}
ok('the first page ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
await page.close();

// ================================================================== 6. a save and a reload
{
  const p1 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const e1 = []; p1.on('pageerror', (e) => { e1.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await p1.goto(URL); await p1.evaluate(() => { localStorage.clear(); localStorage.setItem('serpents-oath-lang', 'en'); });
  await p1.goto(`${URL}?play=1&nohow=1&nosave=1&lvl=8&story=ch2&god=1&lang=en`);
  await p1.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 240000 });
  await sleep(1000);
  const id = 'sa_hunter_cloak^e';
  const saved = await p1.evaluate(async (id) => {
    const C = await import('/js/catalog.js'), S = await import('/js/save.js'), g = __g, H = g.hero;
    C.resolve(id); H.gearOwned = H.gearOwned.filter((x) => !C.isCapeId(x)); H.gearOwned.push(id); H.wear(id); g.player.wearGear();
    S.setActiveSlot(1); g.noSave = false; g.autosave();
    const s = JSON.parse(localStorage.getItem('serpents-oath-save-1') || 'null');
    return { back: s?.hero?.gear?.back, owned: (s?.hero?.gearOwned || []).filter((x) => C.isCapeId(x)) };
  }, id);
  ok('saved: the Epic cape is written worn and owned', saved.back === id && saved.owned.includes(id), JSON.stringify(saved));
  await p1.goto(URL); // the home screen: Continue, then the one save
  await p1.waitForSelector('#title.home .rail .li', { timeout: 60000 }); await sleep(600);
  await p1.keyboard.press('Enter'); await sleep(400); await p1.keyboard.press('Enter');
  await p1.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 });
  await sleep(2500);
  const back = await p1.evaluate(() => { const r = __g.player.rig, H = __g.hero; return { gear: H.gear.back, owned: H.gearOwned.includes('sa_hunter_cloak^e'), cape: !!r.cape, cloth: !!r.cape?.mesh?.parent, rarity: r.gear?.back ? 'model' : 'none' }; });
  ok('reloaded: the Epic cape is still owned and worn', back.gear === id && back.owned, JSON.stringify(back));
  ok('reloaded: and on her back, as cloth', back.cape && back.cloth, JSON.stringify(back));
  ok('the save and reload ran without page errors', e1.length === 0, e1[0]?.slice(0, 200));
  await p1.close();
}

await browser.close();
console.log(`V31B CAPES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
