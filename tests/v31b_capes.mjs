// v31b capes (Roy: "in the wings' slot, add capes, for the lower levels"). Runs the real game in headless Chromium:
//   1. the catalog (capes2, Roy: "capes up to level 30, small wings 30-70 that don't fly, flight from 70, bigger with level"):
//      seven capes in the wings' category up to level 29, each window ending where the next begins; small wings 30-69 marked
//      flight: false, wings from 70 (Harpy, the winged sets, Nike) flight: true
//   2. wearing one: it goes into the back (wings) slot, the rig carries the cloth and no wings; a cape and wings replace each
//      other, never both
//   3. it renders and moves (idle, walking, a run, blows) with no page errors and only finite cloth; a slung blade lies over it
//   4. the satchel drawer: the worn slot reads Wings / Cape with the cape's name, its card's hover names it a Cape with the
//      cape's note, and a double-click on another cape swaps it in
//   5. where they come from: the Elaia shepherd's quest gives the chlamys, the Corinth smith's an Epic hoplite cloak, Dodona's
//      wolves the wolf pelt, Athena's priestesses the saffron, the Pella stash an Epic royal purple, Zeus a Legendary fleece;
//      the armourer sells them, the drops roll them under level 30 only
//   6. small and flight wings on her: small wings do not lift her (no hover), flight wings do, and grow with the item's level;
//      the hover card says Small wings / Flight
//   7. a save and a reload: the cape (an Epic one) is still owned and worn, and on her back, after Continue from the home screen;
//      an old save's wings worn at a level outside their new window are kept, owned and worn, with no error
//   PORT=8996 node tests/v31b_capes.mjs     (a static server serving this folder on PORT)
// Prints one line per check and "V31B CAPES: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8996);
const URL = `http://localhost:${PORT}/index.html`;
const SHOTS = process.env.SHOTS || ''; // a folder: the drawer and an icon are saved there for a look
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// game time, not the wall clock: on a loaded machine a software-rendered page draws a frame or two a second, and a fixed real
// wait can hold no frame at all (the cloth then cannot have moved, whatever it does)
const gameWait = (s) => page.evaluate((s) => new Promise((res) => { const t0 = __g.time; const f = () => (__g.time - t0 >= s ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), s);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const CAPES = ['sa_shepherd_chlamys', 'sa_hunter_cloak', 'sa_hoplite_cloak', 'sa_wolf_cloak', 'sa_saffron_himation', 'sa_royal_chlamys', 'sa_fleece_mantle'];

const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.addInitScript(() => { try { localStorage.removeItem('so_winpos_v1'); localStorage.removeItem('so_winpos_v2'); localStorage.removeItem('so_pv_open'); } catch { /* */ } });
await page.goto(`${URL}?play=1&nohow=1&nosave=1&lvl=80&story=ch2&god=1&lang=en`);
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
  ok('seven capes in the catalog', c.list.join() === CAPES.join(), c.list.join());
  ok('every cape is in the wings category, a cape, and of no set', c.capes.every((x) => x.cat === 'wings' && x.kind === 'cape' && x.cape && !x.set), JSON.stringify(c.capes.map((x) => [x.cat, x.kind, x.cape, x.set])));
  ok('capes come before the first wings, rising in level', c.capes.every((x, i) => x.max < c.first && (!i || x.lvl > c.capes[i - 1].lvl)), `${c.capes.map((x) => `${x.lvl}-${x.max}`).join(', ')}; wings from ${c.first}`);
  ok('each cape\'s window ends where the next begins (no gap, no overlap)', c.capes.every((x, i) => !i || x.lvl === c.capes[i - 1].max + 1) && c.capes[c.capes.length - 1].max === c.first - 1);
  ok('a later cape guards more', c.capes.every((x, i) => !i || x.def > c.capes[i - 1].def), c.capes.map((x) => x.def?.toFixed(5)).join(' < '));
  ok('names in Hebrew, English and Spanish', c.capes.every((x) => x.he && x.en && x.es), c.capes.map((x) => x.en).join(', '));
  ok('isCapeId tells a cape from wings', c.isCape);
  ok('the 48 standalone pieces are untouched', c.solo === 48, String(c.solo));
  ok('capes run to level 29, the first wings at 30', c.capes[c.capes.length - 1].max === 29 && c.first === 30, `${c.capes[c.capes.length - 1].max} / ${c.first}`);
  const w = await page.evaluate(() => {
    const C = __CAT, B = C.BASES, all = C.BASE_IDS.map((b) => B[b]).filter((d) => d.cat === 'wings' && !d.cape);
    const one = (k) => { const d = B[k]; return d && { lvl: d.lvl, max: d.max, flight: d.flight }; };
    return { FL: C.FLIGHT_LEVEL, pin: one('sa_stymphalian_pinions'), ica: one('sa_icarus_folly'), har: one('sa_harpy_mantle'), nike: one('sa_nike_triumph'),
      sets: all.filter((d) => d.kind === 'set').map((d) => [d.id, d.lvl, d.flight]), allMarked: all.every((d) => d.flight === (d.lvl >= 70)),
      capesUnmarked: C.CAPES.every((x) => B[x.id].flight === undefined), isF: [C.isFlightId('sa_harpy_mantle@90'), C.isFlightId('sa_icarus_folly'), C.isFlightId('sa_hunter_cloak')],
      info: [C.itemInfo(C.makeId('sa_stymphalian_pinions', 30, 0))?.flight, C.itemInfo(C.makeId('sa_harpy_mantle', 70, 0))?.flight, C.itemInfo(C.makeId('sa_hunter_cloak', 3, 0))?.flight] };
  });
  ok('flight from level 70 (FLIGHT_LEVEL)', w.FL === 70, String(w.FL));
  ok('small wings: Stymphalian Pinions 30-49, Icarus\' Folly 50-69, neither flies', w.pin.lvl === 30 && w.pin.max === 49 && w.ica.lvl === 50 && w.ica.max === 69 && !w.pin.flight && !w.ica.flight, JSON.stringify([w.pin, w.ica]));
  ok('flight wings: Harpy\'s Mantle from 70, Nike\'s Triumph from 200, both fly', w.har.lvl === 70 && w.har.flight && w.nike.lvl === 200 && w.nike.flight, JSON.stringify([w.har, w.nike]));
  ok('the winged sets (150 and up) all fly', w.sets.length > 0 && w.sets.every(([, l, f]) => l >= 150 && f), JSON.stringify(w.sets));
  ok('every wings base is marked flight exactly when it starts at 70 or later; capes carry no mark', w.allMarked && w.capesUnmarked);
  ok('isFlightId and itemInfo().flight say the same', w.isF.join() === 'true,false,false' && w.info.join() === 'false,true,', JSON.stringify([w.isF, w.info]));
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
  const wid = 'sa_stymphalian_pinions'; // (level 30: she is 80 here)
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
  await sleep(400); await gameWait(.3); const idle2 = await cloth();
  ok('at rest: the cloth hangs down her back (under 30 degrees off plumb)', idle.fin && idle.ang < .52, `${(idle.ang * 57.3).toFixed(0)} deg`);
  ok('at rest it still breathes (the cloth moves a little)', idle.s !== idle2.s);
  let maxRun = 0;
  await page.keyboard.down('KeyD'); await page.keyboard.down('ShiftLeft');
  for (let i = 0; i < 6; i++) { await sleep(250); const c = await cloth(); maxRun = Math.max(maxRun, c.ang); if (!c.fin) maxRun = 99; }
  await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyD');
  ok('running: it trails behind her, never flat out (between 20 and 80 degrees)', maxRun > .35 && maxRun < 1.4, `${(maxRun * 57.3).toFixed(0)} deg`);
  await page.evaluate(() => { __g.fightAt = 1e9; });
  // three blows a beat apart in game time, the cape's swell read every frame drawn (its peak, not a moment the wall clock picks)
  await page.evaluate(() => { window.__atk = 0; const f = () => { if (window.__atk == null) return; __atk = Math.max(__atk, __g.player.rig.cape?.atk || 0); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  for (let k = 0; k < 3; k++) { await page.keyboard.down('KeyJ'); await sleep(40); await page.keyboard.up('KeyJ'); await gameWait(.24); }
  await gameWait(.3);
  const atk = await page.evaluate(() => { const a = window.__atk; window.__atk = null; return a; });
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
    const its = (id) => (q(id)?.reward?.items || []).map((x) => x.join(':'));
    const boars = its('q_boars'), cor = its('q_corhelm'), more = { oak: its('q_oak'), owl: its('q_owl'), stash: its('q_stash'), zeus: its('q_zeus') };
    // the drops: what can roll at a level (the catalog's own roll), capes counted
    const rolled = {}; for (const L of [1, 4, 7, 12, 16, 22, 27, 30, 35, 60, 75]) for (const d of C.basesAt(L, 'wings')) (rolled[L] ||= []).push(d.id);
    return { boars, cor, more, rolled };
  });
  ok('the Elaia shepherd\'s quest gives the shepherd\'s chlamys', s.boars.some((x) => x.startsWith('sa_shepherd_chlamys')), s.boars.join(', '));
  ok('the Corinth smith\'s quest gives the hoplite cloak, Epic at least', s.cor.some((x) => /^sa_hoplite_cloak:1:1$/.test(x)), s.cor.join(', '));
  const m = s.more;
  ok('Dodona\'s wolf hunt gives the wolf-pelt cloak, Athena\'s priestesses the saffron himation', m.oak.some((x) => /^sa_wolf_cloak:1$/.test(x)) && m.owl.some((x) => /^sa_saffron_himation:1$/.test(x)), JSON.stringify([m.oak, m.owl]));
  ok('the Pella stash gives an Epic royal chlamys, Zeus\' wrath a Legendary Golden Fleece', m.stash.some((x) => x === 'sa_royal_chlamys:1:1') && m.zeus.some((x) => x === 'sa_fleece_mantle:1:2'), JSON.stringify([m.stash, m.zeus]));
  const at = (L) => s.rolled[L] || [];
  const capeAt = (L) => at(L).filter((id) => CAPES.includes(id));
  ok('the drops roll the right cape for her level', capeAt(1).join() === 'sa_shepherd_chlamys' && capeAt(4).join() === 'sa_hunter_cloak' && capeAt(7).join() === 'sa_hoplite_cloak' && capeAt(12).join() === 'sa_wolf_cloak'
    && capeAt(16).join() === 'sa_saffron_himation' && capeAt(22).join() === 'sa_royal_chlamys' && capeAt(27).join() === 'sa_fleece_mantle', JSON.stringify([1, 4, 7, 12, 16, 22, 27].map(capeAt)));
  ok('no wings under level 30; no cape from 30 on', [1, 4, 7, 12, 16, 22, 27].every((L) => at(L).every((id) => CAPES.includes(id))) && [30, 35, 60, 75].every((L) => at(L).length && at(L).every((id) => !CAPES.includes(id))), JSON.stringify({ 30: at(30), 60: at(60), 75: at(75) }));
  const shop = (lv) => page.evaluate((lv) => { // a town of that level's armourer
    const S = __g.shops, o = Object.assign(Object.create(Object.getPrototypeOf(S)), S, { townLevel: () => lv });
    return o.stock({ role: 'armourer', place: 'elaia' }).map((x) => x.id);
  }, lv);
  const sh3 = await shop(3), sh22 = await shop(22);
  ok('the armourer of a low-level town sells the capes (and no wings yet)', sh3.some((id) => id.startsWith('sa_shepherd_chlamys')) && sh3.some((id) => id.startsWith('sa_hunter_cloak')) && !sh3.some((id) => /pinions|icarus/.test(id)), sh3.filter((id) => /cloak|chlamys|pinion/.test(id)).join(', '));
  ok('a level-22 town\'s armourer sells the later capes', sh22.some((id) => /^sa_(royal_chlamys|saffron_himation|wolf_cloak)/.test(id)) && !sh22.some((id) => /pinions|icarus|harpy/.test(id)), sh22.filter((id) => /cloak|chlamys|himation|mantle|pinion/.test(id)).join(', '));
}
// ================================================================== 6. small and flight wings on her
{
  await page.evaluate(() => { __g.fightAt = -99; });
  const on = (id) => page.evaluate(async (id) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), H = __g.hero; __CAT.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.wear(id); __g.player.wearGear();
    const r = __g.player.rig; let hover = false; for (let i = 0; i < 28 && !hover; i++) { await sleep(250); hover = !!r.hovering; } // (it lifts over a moment: up to 7 s on a slow machine)
    return { back: H.gear.back, wings: r.wings?.length || 0, flight: r.wingFlight, hover };
  }, id);
  const pin = await on('sa_stymphalian_pinions'), ica = await on('sa_icarus_folly@69'), har = await on('sa_harpy_mantle'), har2 = await on('sa_harpy_mantle@80');
  ok('small wings on her: worn, seen, and she stays on the ground', pin.wings > 0 && pin.flight === false && !pin.hover && ica.wings > 0 && ica.flight === false && !ica.hover, JSON.stringify([pin, ica]));
  ok('flight wings on her: she hovers', har.back === 'sa_harpy_mantle' && har.wings > 0 && har.flight === true && har.hover && har2.hover, JSON.stringify([har, har2]));
  // the size each level gives a pair (the models as built for the drawer and for her, weapons.js wingTier)
  const span = await page.evaluate(async () => { const W = await import('/js/weapons.js'); return ['sa_stymphalian_pinions', 'sa_icarus_folly@69', 'sa_harpy_mantle', 'sa_harpy_mantle@199', 'set_helios_wings', 'set_chaos_wings@300'].map((id) => { __CAT.resolve(id); return W.makeGearModel(id).userData.span || 0; }); });
  ok('wings grow with level: Pinions 30 < Icarus 69 < Harpy 70 < Harpy 199 < Chaos 300; Helios 150 between Harpy 70 and 199', span[0] > 0 && span[0] < span[1] && span[1] < span[2] && span[2] < span[3] && span[3] < span[5] && span[4] > span[2] && span[4] < span[3], span.map((x) => x.toFixed(2)).join(', '));
  // the hover cards
  const tip = await page.evaluate(async () => {
    const U = await import('/js/ui.js'); const out = {};
    for (const id of ['sa_stymphalian_pinions', 'sa_harpy_mantle']) out[id] = __CAT.itemInfo(id)?.flight;
    return out;
  });
  ok('the catalog tells the drawer which is which', tip.sa_stymphalian_pinions === false && tip.sa_harpy_mantle === true, JSON.stringify(tip));
  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(300); }
    for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
    document.querySelector('#inventory .tab[data-tab="gear"]').click(); await sleep(400);
  });
  const hoverTip = async (id, re) => {
    const k = await page.evaluate((id) => { const c = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((b) => b.dataset.k.split(':').pop().split('@')[0] === id); c?.scrollIntoView({ block: 'center' }); return c ? c.dataset.k : null; }, id);
    if (!k) return 'no cell';
    const loc = page.locator(`#inventory .bcell[data-k="${k}"]`); let t = '';
    for (let i = 0; i < 3 && !re.test(t); i++) {
      await page.mouse.move(5, 5); await sleep(200); await loc.hover();
      for (let j = 0; j < 10 && !re.test(t); j++) { await sleep(300); t = await page.evaluate(() => document.getElementById('itemtip')?.innerText || ''); }
    }
    return t;
  };
  await on('sa_hunter_cloak'); await sleep(600);
  const tSmall = await hoverTip('sa_stymphalian_pinions', /do not lift/), tFly = await hoverTip('sa_harpy_mantle', /carry you/);
  ok('small wings\' hover card: Small wings, and that they do not lift her', /Small wings/.test(tSmall) && /do not lift/.test(tSmall) && !/carry you/.test(tSmall), tSmall.replace(/\n/g, ' | ').slice(0, 500));
  ok('flight wings\' hover card: Flight', /Flight/.test(tFly) && /carry you/.test(tFly), tFly.replace(/\n/g, ' | ').slice(0, 220));
  await page.evaluate(() => { if (__g.ui.invOpen) __g.ui.invBtn.click(); });
}
ok('the first page ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
await page.close();

// ================================================================== 7. a save and a reload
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
  // an old save: wings bought before capes2 at a level now outside their window (Pinions were 10+, Icarus 60+), one of them worn
  const old = await p1.evaluate(async () => {
    const R = await import('/js/rpg.js'), C = await import('/js/catalog.js'), errs = [];
    let h = null; try {
      h = new R.Hero({ level: 20, gearOwned: ['sa_stymphalian_pinions@25', 'sa_icarus_folly@100', 'sa_harpy_mantle@150^e'], gear: { back: 'sa_stymphalian_pinions@25' } });
    } catch (e) { errs.push(String(e)); }
    const info = ['sa_stymphalian_pinions@25', 'sa_icarus_folly@100'].map((id) => { const I = C.itemInfo(id); return I && [I.reqLevel, I.flight]; });
    return { errs, owned: h?.gearOwned || [], back: h?.gear?.back, info };
  });
  ok('an old save\'s wings outside their new window: still owned and worn, no error', !old.errs.length && old.owned.length === 3 && old.back === 'sa_stymphalian_pinions@25', JSON.stringify(old));
  ok('...and read at their new window\'s nearest level (Pinions 30, Icarus 69, both small)', JSON.stringify(old.info) === '[[30,false],[69,false]]', JSON.stringify(old.info));
  await p1.close();
}

await browser.close();
console.log(`V31B CAPES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
