// The Cowardly Mimic (Roy 19.11, js/mimic.js): a variant of the game's own chests that runs away.
//   roll      10,000 instance ids: ~30% Mimic; the same id always gives the same answer (one fixed roll per chest)
//   rope      campaign cave1, cleared, rope down: the chest runs to the REAL rope, climbs it (the rope stays usable), she
//             follows with the rope's own "Climb out", it is outside by the cave's mouth, caught: the cave chest's own loot
//             is paid once (cave_ flag, one payout; another catch / open pays nothing)
//   recover   an open-world chest (poi.js g.addChest): it runs, times out, gives up and sits as the same chest; she walks
//             away: the original chest stands at its spot again (flag 'r'), opens the ordinary way and pays once
//   catch     an open-world chest caught in a ground chase: paid once
//   off       the feature turned off mid-chase: the chest is back, nothing lost; with it off a chest opens normally
//   cost      draw calls of a frame with and without a chase on (printed)
//   PORT=9655 node tests/mimic.mjs [roll|rope|recover|catch|off]     (starts its own static server on PORT)
import { serve, browserUp, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9655), only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const server = await serve(ROOT, PORT), browser = await browserUp();
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };

const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&mouse=0&lvl=40&story=ch2&place=elaia&hour=11&lang=en&mimic=1`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
await sleep(1500);
// a ledger of what the loot code pays (g.give), the quiet bench, god mode
await page.evaluate(() => {
  const g = __g; g.godmode = true; if (g.spawner) g.spawner.update = () => {};
  window.__paid = []; const give0 = g.give; g.give = function (id, n, ...r) { __paid.push([id, n]); return give0.call(this, id, n, ...r); };
  window.__lab = (q) => (typeof q.label === 'function' ? q.label() : q.label)?.en;
  window.__it = (en) => g.interactables.find((q) => __lab(q) === en && (!q.cond || q.cond()));
});
const drachmas = () => page.evaluate(() => __paid.filter(([id]) => id === 'drachma').length);
// draws of one frame (every renderBufferDirect between two frames: main pass, shadow pass, post), and how many are the Mimic's
const draws = () => page.evaluate(async () => {
  const ren = __g.R.renderer, orig = ren.renderBufferDirect, A = __g.mimic.A, mine = new Set(); A?.a.root.traverse((o) => mine.add(o));
  const raf = () => new Promise((q) => requestAnimationFrame(q)); const out = [];
  for (let i = 0; i < 3; i++) {
    let n = 0, m = 0; await raf();
    ren.renderBufferDirect = function (cam, sc, geo, mat, obj) { n++; if (mine.has(obj)) m++; return orig.apply(this, arguments); };
    await raf(); ren.renderBufferDirect = orig; out.push([n, m]);
  }
  out.sort((a, b) => a[0] - b[0]); return { all: out[1][0], mimic: out[1][1] };
});

// up to her and the interact key, until it is caught (it keeps running while the page is slow)
const catchIt = () => page.evaluate(async () => {
  for (let i = 0; i < 20; i++) {
    const A = __g.mimic.A; if (!A || A.state === 'captured' || A.state === 'claimed') return true;
    __g.player.pos.x = A.pos.x + .4; __g.player.pos.z = A.pos.z + .3;
    __g.interactables.find((q) => __lab(q) === 'Catch the Mimic!')?.onUse();
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
});

if (want('roll')) {
  const r = await page.evaluate(() => {
    const M = __g.mimic; let n = 0; for (let i = 0; i < 10000; i++) n += M.roll('cave:test' + i + ':' + (i * 7 % 13)) ? 1 : 0;
    const same = Array.from({ length: 200 }, (_, i) => M.roll('chest:x' + i) === M.roll('chest:x' + i)).every(Boolean);
    return { frac: n / 10000, same, chance: M.CFG.chance, on: M.on() };
  });
  ok('roll: 30% of 10,000 eligible chests (one roll each)', r.chance === .3 && Math.abs(r.frac - .3) < .015, r);
  ok('roll: fixed per chest (the same id, the same answer)', r.same, r);
  ok('roll: ?mimic=1 turns the feature on', r.on);
}

if (want('rope')) {
  await page.evaluate(() => { __g.mimic.CFG.chance = 1; const c = __g.caves.find((q) => q.id === 'cave1'); window.__cave = c; return __g.interiors.enterCave(c); });
  ok('rope: in cave1', await until(page, () => __g.world.realm?.id === 'interior:cave:cave1' && !__g.interiors.busy, null, 180));
  await sleep(1500);
  await page.evaluate(() => { for (let k = 0; k < 4; k++) for (const e of [...__g.enemies]) if (!e.dead && !e.animal) e.damage(999999, __g.player, {}); });
  ok('rope: cleared, the real rope is down', await until(page, () => __g.world.realm?.ropeDown && __g.world.realm.rope.visible, null, 90));
  const d0 = await draws();
  await page.evaluate(async () => { const c = __g.world.realm.chest.root.position; await __g.teleport(c.x + 2.2, c.z + 1.2); __g.snapCam?.(); });
  await sleep(1200);
  const p0 = await drachmas();
  await page.evaluate(() => { const c = __g.world.realm.chest.root.position; __g.interactables.find((q) => __lab(q) === 'Open' && q.cond?.() && Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < .5).onUse(); });
  let s = await page.evaluate(() => ({ st: __g.mimic.state, flag: __g.flags['mimic_cave:cave1'], shut: !__g.world.realm.chest.opened, hidden: !__g.world.realm.chest.root.visible }));
  ok('rope: the chest rolled the Mimic: reveal, the original chest hidden, nothing paid, its flag kept', s.st === 'reveal' && s.flag === 'r' && s.shut && s.hidden, s);
  ok('rope: ...it runs to the real exit rope', await until(page, () => __g.mimic.state === 'approach_exit_rope', null, 240));
  const d1 = await draws();
  ok('rope: ...grabs it and climbs', await until(page, () => __g.mimic.state === 'climb_exit_rope', null, 240));
  const hi = await page.evaluate(async () => { let m = 0; for (let i = 0; i < 4000 && __g.mimic.state === 'climb_exit_rope'; i++) { await new Promise((r) => setTimeout(r, 30)); m = Math.max(m, __g.mimic.A?.a.root.userData.dy || 0); } return m; });
  ok('rope: ...visibly up the rope (metres)', hi > 3, hi);
  ok('rope: ...and waits up there for her to follow', await until(page, () => __g.mimic.state === 'wait_for_player_follow', null, 240));
  s = await page.evaluate(() => { const R = __g.world.realm, rp = R.rope.position, it = __it('Climb out of the cave'); return { live: !!it, at: it && Math.hypot(it.pos.x - rp.x, it.pos.z - rp.z) < .01, rope: R.rope.visible, paid: __paid.length }; });
  ok('rope: the rope is still there and usable (the same rope, its own Climb out)', s.live && s.at && s.rope, s);
  ok('rope: nothing paid so far', (await drachmas()) === p0);
  await page.evaluate(() => __it('Climb out of the cave').onUse());
  ok('rope: she climbs out by the real rope; it is out by the cave mouth', await until(page, () => !__g.world.realm && __g.mimic.state === 'outside_flee', null, 60));
  s = await page.evaluate(() => { const A = __g.mimic.A, c = __cave; return { d: Math.hypot(A.pos.x - c.x, A.pos.z - c.z), id: A.id }; });
  ok('rope: ...near the real outside exit, the same chest id', s.d < 12 && s.id === 'cave:cave1', s);
  await sleep(900);
  await catchIt();
  ok('rope: caught outside', await until(page, () => __g.mimic.state === 'claimed' || (!__g.mimic.A && __g.flags.cave_cave1), null, 240), await page.evaluate(() => __g.mimic.state));
  await sleep(500);
  s = await page.evaluate(() => ({ flag: __g.flags.cave_cave1, mflag: __g.flags['mimic_cave:cave1'], claims: __g.mimic.stats.claims }));
  ok('rope: the cave chest\'s own loot paid once (its flag, the Mimic\'s flag gone)', s.flag === true && s.mflag === undefined && s.claims === 1 && (await drachmas()) === p0 + 1, s);
  await page.evaluate(async () => { __it('Catch the Mimic!')?.onUse(); await __g.interiors.enterCave(__cave); });
  await until(page, () => __g.world.realm?.id === 'interior:cave:cave1' && !__g.interiors.busy, null, 120);
  await page.evaluate(() => { const R = __g.world.realm, c = R.chest.root.position; __g.interactables.find((q) => __lab(q) === 'Open' && Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < .5)?.onUse(); });
  await sleep(1500);
  ok('rope: a second catch / open of the cave chest pays nothing', (await drachmas()) === p0 + 1 && await page.evaluate(() => __g.world.realm.chest.opened && __g.world.realm.chest.root.visible));
  await page.evaluate(() => __g.interiors.leave()); await until(page, () => !__g.world.realm && !__g.interiors.busy, null, 60);
  ok('rope: draw calls (cave, before / during the chase)', true, { before: d0, chase: d1 });
  await until(page, () => !__g.mimic.A, null, 240);
}

// a test chest by the real API (poi.js g.addChest), next to her
const addChest = (id, items) => page.evaluate(([id, items]) => { const p = __g.player.pos; const c = __g.addChest({ id, x: p.x + 2.5, z: p.z + 1, rarity: 'rare', items, guards: [] }); window.__c = c; return true; }, [id, items]);
const openIt = () => page.evaluate(() => __c.interact.onUse());

if (want('recover') || want('catch') || want('off')) {
  await page.evaluate(async () => { if (__g.world.realm) await __g.interiors.leave(); __g.mimic.CFG.chance = 1; const P = __g.player.pos; await __g.teleport(P.x + 40, P.z + 10); });
  await sleep(4000);
}
if (want('recover')) {
  await addChest('mimtest_rec', [['drachma', 5]]); await sleep(2500);
  const p0 = await drachmas();
  await openIt();
  ok('recover: an open-world chest runs (ground chase)', await until(page, () => __g.mimic.state === 'flee', null, 240), await page.evaluate(() => __g.mimic.state));
  const d1 = await draws();
  await page.evaluate(() => { __g.mimic.A.left = 0; });
  ok('recover: it times out and gives up, sitting as the same chest', await until(page, () => __g.mimic.state === 'recoverable', null, 240));
  ok('recover: nothing paid by giving up', (await drachmas()) === p0);
  await page.evaluate(async () => { const P = __g.player.pos; await __g.teleport(P.x + 120, P.z); });
  ok('recover: she goes far: the original chest is back at its spot (one claim only)', await until(page, () => !__g.mimic.A, null, 240));
  let s = await page.evaluate(() => ({ away: !!__c.mimicAway, flag: __g.flags['mimic_chest:mimtest_rec'], live: __c.interact.cond(), rec: __g.mimic.stats.recovers }));
  ok('recover: ...shut, full and openable, its flag says recoverable', !s.away && s.flag === 'r' && s.live && s.rec >= 1, s);
  await page.evaluate(async () => { await __g.teleport(__c.x + 1.5, __c.z + 1); });
  await sleep(2500);
  await openIt();
  await sleep(300);
  ok('recover: the next open is the ordinary one (no new roll)', !(await page.evaluate(() => __g.mimic.A)));
  ok('recover: ...and pays the original loot once', await until(page, () => __c.opened, null, 240) && (await drachmas()) === p0 + 1);
  await openIt(); await sleep(1500);
  ok('recover: opening again pays nothing', (await drachmas()) === p0 + 1);
  ok('recover: draw calls during a ground chase (open world)', true, { chase: d1 });
}
if (want('catch')) {
  await addChest('mimtest_catch', [['drachma', 7]]); await sleep(2500);
  const d0 = await draws(), p0 = await drachmas();
  await openIt();
  ok('catch: it runs', await until(page, () => __g.mimic.state === 'flee', null, 240));
  await sleep(1500);
  const d1 = await draws();
  const far = await page.evaluate(() => { const A = __g.mimic.A, p = __g.player.pos; return Math.hypot(A.pos.x - p.x, A.pos.z - p.z); });
  ok('catch: it flees from her', far > 2.5, far);
  await catchIt();
  ok('catch: caught, paid once', await until(page, () => __c.opened, null, 240) && (await drachmas()) === p0 + 1);
  await page.evaluate(() => { __it('Catch the Mimic!')?.onUse(); __c.interact.onUse(); }); await sleep(1500);
  ok('catch: nothing more', (await drachmas()) === p0 + 1);
  await until(page, () => !__g.mimic.A, null, 240);
  await sleep(1000);
  const d2 = await draws();
  ok('catch: draw calls before / during / after (open world)', d2 <= d0 + 2, { before: d0, chase: d1, after: d2 });
}
if (want('off')) {
  ok('off: no chase left over', await until(page, () => !__g.mimic.A, null, 240), await page.evaluate(() => __g.mimic.log.slice(-6)));
  await addChest('mimtest_off', [['drachma', 3]]); await sleep(2500);
  const p0 = await drachmas();
  await openIt();
  ok('off: it runs', await until(page, () => __g.mimic.state === 'flee', null, 240), await page.evaluate(() => __g.mimic.log.slice(-6)));
  await page.evaluate(() => __g.mimic.setEnabled(false));
  ok('off: turned off mid-chase: the chest is back, shut and full', await until(page, () => !__g.mimic.A && !__c.mimicAway && !__c.opened, null, 240));
  await page.evaluate(async () => { await __g.teleport(__c.x + 1.5, __c.z + 1); });
  await sleep(2000);
  await addChest('mimtest_off2', [['drachma', 4]]); await sleep(2500);
  await openIt(); await sleep(300);
  ok('off: with it off a chest opens the ordinary way', !(await page.evaluate(() => __g.mimic.A)) && await until(page, () => __c.opened, null, 240) && (await drachmas()) === p0 + 1);
}
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); server.close();
console.log(`\nMIMIC: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
