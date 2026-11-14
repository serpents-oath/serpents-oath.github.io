// pqlook165 (Roy 14.11: "its graphics are at level 0.. the whole game should shout 'take a SCREENSHOT'.. The whole area of
// the entrance to the PQ also looks awful, it must be improved significantly"): the third art pass (pqart3.js). For each of
// the five party quests (online dev start, the page's stand-in server):
//   * the entrance: the plaza is laid of irregular stones (no grid): many stones, of 4 sides and more in several counts, their
//     sizes spread wide; the plaza is in the lobby's group (taken down with it);
//   * the realm: the third pass's landmarks are built (forge: lit furnaces and fields of unlit molten bronze; labyrinth: bull
//     reliefs; grove: silhouette trees beyond the walls; court: tall far columns and the caustic light on the floor, which
//     moves; loom: the starfield in the void, out of the fog, and gold threads into the void);
//   * no additive floor decor of the pass draws over the telegraphs (render order under 5);
//   * Roy 14.11 on the grove ("what are all these squares? ... invest more in the trees, in the OBJECTS that need to be
//     clicked, in the water. Fix the positions of the monsters"): no drift or mote is drawn as a square dot; every task prop
//     is dressed (its look, a glow and a hovering gem over it) and its static parts baked; a monster's spot (settleSpot) is
//     never in a doorway, on a task prop or off the floor; the grove has the game's own trees, instanced, and a flowing stream;
//   * no page errors.
//   PORT=9796 node tests/pqlook165_look.mjs        ONLY=kabeiroi,helike (env) runs only those
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9796);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const LIST = ['rootbound', 'kabeiroi', 'anemoi', 'helike', 'starfall'].filter((d) => !ONLY || ONLY.includes(d));
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const LOOK = { // what the pass must have built in each realm (counts from its stats)
  rootbound: (s) => s.silTrees >= 10,
  kabeiroi: (s) => s.furnaces >= 4 && s.lavaCells >= 100,
  anemoi: (s) => s.farCols >= 10 && s.caustic,
  helike: (s) => s.reliefs >= 4,
  starfall: (s) => s.stars && s.threads >= 6,
};
try {
  for (const did of LIST) {
    const lv = { rootbound: 27, kabeiroi: 45, anemoi: 85, helike: 125, starfall: 155 }[did];
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: lv, w: 640, h: 400, label: did });
    try {
      await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
      await page.evaluate(async (did) => { const { DUNGEONS } = await import('/js/online/dungeons/data.js'), { PLACES } = await import('/js/terrain.js'); const P = PLACES[DUNGEONS.find((x) => x.id === did).near]; await __g.teleport(P.x + 30, P.z + 30); }, did);
      await until(page, (did) => !!__g.dungeons.lobbies.list.find((L) => L.d.id === did)?.rig, did, 90);
      // the entrance's plaza
      const P = await page.evaluate((did) => {
        const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did); let m = null;
        L.props.grp.traverse((o) => { if (o.userData?.pqPlaza) m = o; });
        if (!m) return { plaza: false };
        const st = m.userData.pqPlaza, A = st.areas, mean = A.reduce((a, b) => a + b, 0) / A.length, sd = Math.sqrt(A.reduce((a, b) => a + (b - mean) ** 2, 0) / A.length);
        const counts = Object.entries(st.sides).filter(([n, c]) => c >= 5).map(([n]) => +n);
        let inScene = false; for (let o = m; o; o = o.parent) if (o === __g.scene) inScene = true;
        return { plaza: true, inScene, stones: st.stones, counts, cv: +(sd / mean).toFixed(2), big: +(Math.max(...A) / Math.min(...A)).toFixed(1) };
      }, did);
      ok(`${did}: the lobby's plaza is laid of irregular stones, in the scene`, P.plaza && P.inScene && P.stones >= 120, P);
      ok(`${did}: its stones have 4, 5, 6.. sides (no grid of squares)`, P.counts && P.counts.length >= 3 && P.counts.some((n) => n >= 6), P.counts);
      ok(`${did}: its stones' sizes spread wide`, P.cv > .25 && P.big > 3, P);
      await page.evaluate(async (did) => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did), C = __g.dungeons.lobbies.circleOf(L); await __g.teleport(C.x, C.z); }, did);
      await sleep(1500);
      await page.evaluate((did) => __g.dungeons.lobbies.list.find((L) => L.d.id === did).it.onUse(), did);
      await sleep(500); await page.click('#dg-info [data-a=enter]');
      ok(`${did}: in the party quest`, await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene, null, 90));
      const R = await page.evaluate((did) => {
        const R = __g.dungeons.run.R; let art = null; R.root.traverse((o) => { if (o.userData?.pqArt === did) art = o; });
        if (!art) return { art: false };
        const s = art.userData.pq3 || {}, out = { art: true, stats: s, over: [] };
        art.traverse((o) => { const m = o.material; if (o.isMesh && m && m.transparent && m.blending === 2 && o.renderOrder >= 5) out.over.push(o.renderOrder); });
        let cs = null, st = null; art.traverse((o) => { if (o.userData?.pqCaustic) cs = o; if (o.userData?.pqStars) st = o; });
        if (cs) out.caustic = { off0: cs.material.map.offset.x };
        if (st) out.stars = { fog: st.material.fog, n: st.geometry.attributes.position.count };
        window.__cs = cs; return out;
      }, did);
      ok(`${did}: the third pass built its landmarks`, R.art && LOOK[did](R.stats), R.stats);
      ok(`${did}: no additive decor of the pass draws over the telegraphs`, R.art && R.over.length === 0, R.over);
      if (did === 'anemoi') {
        await sleep(2500);
        const off1 = await page.evaluate(() => window.__cs.material.map.offset.x);
        ok(`${did}: the caustic light on the floor moves`, R.caustic && off1 !== R.caustic.off0, [R.caustic?.off0, off1]);
      }
      if (did === 'starfall') ok(`${did}: the starfield in the void is out of the fog`, R.stars && R.stars.fog === false && R.stars.n > 1000, R.stars);
      // Roy 14.11 ("what are all these squares?"): no point cloud of the realm's dressing draws square dots
      const sq = await page.evaluate(() => { const R = __g.dungeons.run.R, out = []; R.root.traverse((o) => { if (o.isPoints && !o.material.map) out.push(o.parent?.userData && Object.keys(o.parent.userData).join(',')); }); return out; });
      ok(`${did}: every drift / mote is a round or leaf sprite, no square dots`, sq.length === 0, sq);
      // the things to click: each dressed (a look of its own, the cue over it), its parts baked
      const PR = await page.evaluate(() => { const pq = __g.dungeons.run.pq; return pq.props.map((p) => { let baked = 0, loose = 0; for (const c of p.grp.children) { if (c.userData?.baked) baked++; else if (c.isMesh && !c.userData?.fx) loose++; } return { look: p.look, dz: !!p.dz, baked, loose }; }); });
      ok(`${did}: every task prop has its look dressed and its cue (glow, hovering gem)`, PR.length > 0 && PR.every((p) => p.dz), PR.filter((p) => !p.dz));
      ok(`${did}: every task prop's static parts are baked (a few baked meshes, not its loose boxes)`, PR.every((p) => p.baked >= 1 && p.baked <= 4 && p.loose === 0), PR.filter((p) => !(p.baked >= 1 && p.baked <= 4 && p.loose === 0)).slice(0, 4));
      // the monsters' spots: off the task props, out of the doorways, on open floor
      const S = await page.evaluate(() => {
        const run = __g.dungeons.run, R = run.R, bad = [];
        for (const Rm of R.layout.rooms) { if (Rm.shape === 'c') continue; for (let x = Rm.x0 + .5; x < Rm.x1; x += 1.5) for (let z = Rm.z1 + .5; z < Rm.z0; z += 1.5) {
          const q = R.floorSpot(x, z, 1), s = run.settleSpot(q.x, q.z), f = s ? R.floorSpot(s.x, s.z, 1) : q;
          const near = run.pq.props.find((p) => { const P = p.home || p.grp.position; return Math.hypot(f.x - P.x, f.z - P.z) < 2.3 && !s; });
          const door = Math.abs(f.x - Rm.cx) < 3.4 && (f.z > Rm.z0 - 3.2 || f.z < Rm.z1 + 2.4) && f.x > Rm.x0 && f.x < Rm.x1 && f.z > Rm.z1 && f.z < Rm.z0;
          if (near || door || R.blocked(f.x, f.z)) bad.push([Rm.id, +f.x.toFixed(1), +f.z.toFixed(1), near ? 'prop' : door ? 'door' : 'blocked']);
        } }
        return bad;
      });
      ok(`${did}: a monster's spot is never in a doorway, on a task prop or off the floor`, S.length === 0, S.slice(0, 6));
      if (did === 'rootbound') {
        const T = await page.evaluate(() => { const R = __g.dungeons.run.R, k = []; let w = null; R.root.traverse((o) => { if (o.userData?.pqTrees) k.push([o.userData.pqTrees, o.count]); if (o.userData?.pqWater) w = o; }); window.__w = w; return { k, off0: w?.material.map.offset.x }; });
        ok(`${did}: the game's own trees stand round the rooms, instanced (a draw a kind)`, T.k.length >= 3 && T.k.reduce((a, b) => a + b[1], 0) >= 60, T.k);
        await sleep(2000);
        const off1 = await page.evaluate(() => window.__w?.material.map.offset.x);
        ok(`${did}: the stream flows (its ripples move downstream)`, T.off0 != null && off1 !== T.off0, [T.off0, off1]);
      }
      ok(`${did}: no page errors`, errors.length === 0, errors.slice(0, 3));
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
