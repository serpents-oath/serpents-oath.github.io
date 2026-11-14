// pqlook163 (Roy 14.11: "I just went through the first PQ.. its graphics are at level 0.. The whole area of the entrance to
// the PQ also looks awful, it must be improved significantly"). For each of the five party quests (online dev start, the
// page's stand-in server):
//   * the entrance: the monumental gate of pqart.js stands in the lobby (its beam of light rises 20 m+ over the gate, a
//     landmark from afar); walked far away, the lobby is taken down and the gate with it (out of the scene);
//   * the realm: the second pass (pqart.js) is in the realm's root; dressing the same realm once more adds no collider and
//     changes no open/blocked cell of the floor (decor never blocks the way), and its dispose takes its group off the realm and
//     its lamps (the boss's light) out of the realm's lamps;
//   * the boss's light follows the phase (R.onPhase, read only): its colour changes with the phase;
//   * rootbound: the heart tree's crown steps aside while the hero is north of the arena (it hid the shrine and its hoard);
//   * leaving the quest takes the art group off with the realm; no page errors.
//   PORT=9792 node tests/pqlook163_look.mjs        ONLY=rootbound,helike (env) runs only those
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9792);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const LIST = ['rootbound', 'kabeiroi', 'anemoi', 'helike', 'starfall'].filter((d) => !ONLY || ONLY.includes(d));
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
try {
  for (const did of LIST) {
    const lv = { rootbound: 27, kabeiroi: 45, anemoi: 85, helike: 125, starfall: 155 }[did];
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: lv, w: 640, h: 400, label: did });
    try {
      await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
      await page.evaluate(async (did) => { const { DUNGEONS } = await import('/js/online/dungeons/data.js'), { PLACES } = await import('/js/terrain.js'); const P = PLACES[DUNGEONS.find((x) => x.id === did).near]; await __g.teleport(P.x + 30, P.z + 30); }, did);
      await until(page, (did) => !!__g.dungeons.lobbies.list.find((L) => L.d.id === did)?.rig, did, 90);
      // the entrance
      const gate = await page.evaluate((did) => {
        const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did); let beam = null;
        L.props.grp.traverse((o) => { if (o.userData?.pqArtGate === did) beam = o; });
        if (!beam) return { beam: false };
        beam.geometry.computeBoundingBox(); window.__beam = beam;
        let inScene = false; for (let o = beam; o; o = o.parent) if (o === __g.scene) inScene = true;
        return { beam: true, top: beam.geometry.boundingBox.max.y, inScene };
      }, did);
      ok(`${did}: the lobby has its monumental gate, in the scene`, gate.beam && gate.inScene, gate);
      ok(`${did}: its beam of light rises 20 m+ (a landmark from afar)`, gate.top > 20, gate.top);
      await page.evaluate(async (did) => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did); await __g.teleport(L.at.x + 320, L.at.z + 320); }, did);
      const gone = await until(page, () => { for (let o = window.__beam; o; o = o.parent) if (o === __g.scene) return false; return true; }, null, 30);
      ok(`${did}: walked away, the lobby goes and the gate with it`, gone);
      await page.evaluate(async (did) => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did); await __g.teleport(L.at.x + 30, L.at.z + 30); }, did);
      await until(page, (did) => !!__g.dungeons.lobbies.list.find((L) => L.d.id === did)?.rig, did, 90);
      await page.evaluate(async (did) => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did), C = __g.dungeons.lobbies.circleOf(L); await __g.teleport(C.x, C.z); }, did);
      await sleep(1500);
      await page.evaluate((did) => __g.dungeons.lobbies.list.find((L) => L.d.id === did).it.onUse(), did);
      await sleep(500); await page.click('#dg-info [data-a=enter]');
      ok(`${did}: in the party quest`, await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene, null, 90));
      const R = await page.evaluate(async (did) => {
        const g = __g, run = g.dungeons.run, R = run.R, LY = R.layout, out = {};
        let art = null; R.root.traverse((o) => { if (o.userData?.pqArt === did) art = o; }); out.art = !!art; window.__art = art;
        // the floor's open/blocked cells over the whole layout, every 0.5 m, and the colliders
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (const Rm of LY.rooms) { if (Rm.shape === 'c') { x0 = Math.min(x0, Rm.cx - Rm.r); x1 = Math.max(x1, Rm.cx + Rm.r); z0 = Math.min(z0, Rm.cz - Rm.r); z1 = Math.max(z1, Rm.cz + Rm.r); } else { x0 = Math.min(x0, Rm.x0); x1 = Math.max(x1, Rm.x1); z0 = Math.min(z0, Rm.z1); z1 = Math.max(z1, Rm.z0); } }
        const grid = () => { let s = ''; for (let z = z0 - 2; z <= z1 + 2; z += .5) for (let x = x0 - 2; x <= x1 + 2; x += .5) s += R.blocked(x, z) ? 1 : 0; return s; };
        const cols = () => JSON.stringify(R.colliders, (k, v) => (v && typeof v === 'object' && v.isObject3D ? v.uuid : v));
        const g0 = grid(), c0 = cols(), l0 = R.lamps.length, op = R.onPhase;
        const { dressRealm } = await import('/js/online/dungeons/pqlook.js');
        R.onPhase = () => {}; const L2 = dressRealm(g, run.d, R); // (the realm's own phase hook is left out of this second dressing)
        out.sameFloor = grid() === g0; out.sameCols = cols() === c0; out.cells = g0.length; out.open = g0.split('').filter((c) => c === '0').length;
        const art2 = R.root.children.filter((o) => o.userData?.pqArt === did).find((o) => o !== art) || null;
        out.lampsAdded = R.lamps.length - l0;
        // the boss's light follows the phase
        const lampsOf = () => R.lamps.slice(l0).map((l) => l.color).join(',');
        R.onPhase(0); L2.update(1 / 30, g.player.pos); const c0p = lampsOf();
        R.onPhase(2); L2.update(1 / 30, g.player.pos); const c2p = lampsOf();
        out.phaseLight = c0p !== c2p; out.ph = [c0p, c2p];
        // the heart tree's crown (rootbound): hidden while she is north of the arena, back once she is in it
        const A = LY.rooms.find((r) => r.shape === 'c');
        if (A.heartCrown || did === 'rootbound') {
          const H = A.heartCrown; out.crown = !!H;
          if (H) { L2.update(1 / 30, { x: A.cx, y: 0, z: A.z1 - 6 }); out.crownNorth = H.visible; L2.update(1 / 30, { x: A.cx, y: 0, z: A.cz }); out.crownIn = H.visible; }
        }
        L2.dispose(); R.onPhase = op;
        out.art2Gone = !!art2 && !art2.parent; out.lampsBack = R.lamps.length === l0;
        return out;
      }, did);
      ok(`${did}: the second pass is in the realm`, R.art);
      ok(`${did}: the dressing changes no open/blocked cell of the floor`, R.sameFloor, `${R.open} open of ${R.cells}`);
      ok(`${did}: the dressing adds or moves no collider`, R.sameCols);
      ok(`${did}: the boss's light is a lamp of the realm and its colour follows the phase`, R.lampsAdded > 0 && R.phaseLight, R.ph);
      if (did === 'rootbound') ok(`${did}: the heart tree's crown steps aside north of the arena, back in it`, R.crown && R.crownNorth === false && R.crownIn === true, R);
      ok(`${did}: dispose takes the art group off and its lamps out`, R.art2Gone && R.lampsBack, R);
      await page.evaluate(() => __g.dungeons.run.leave());
      const left = await until(page, () => !!window.__art && !window.__art.parent && __g.world.realm?.kind !== 'dungeon' && !__g.cutscene, null, 60);
      ok(`${did}: leaving the quest takes the art off with the realm`, left);
      ok(`${did}: no page errors`, errors.length === 0, errors.slice(0, 3));
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
