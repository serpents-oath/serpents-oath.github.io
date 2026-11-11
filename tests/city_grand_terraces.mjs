// Roy 11.11 (terraces88): "In all the cities (not the small ones) make levels (terraces). I don't mind them being higher, with beautiful
// stairs, so you can climb where you need if you want, even if it's just for beauty." (js/citykit.js grandGeo / makeGrandTerrace, js/poi.js
// planGrandTerrace / grandDecks / layTerraces)
//   1. found     every city and town (Athens, Elaia, Corinth, Thebes, Delphi, Larisa, Sparta, Knossos, Rhodes, Pella) has a grand terrace,
//                at least 7.2 m high everywhere but Delphi; no village has one; the garden terraces left are still there (>= 5)
//   2. climb     each is climbed flight by flight to its crown with her own movement (each level at its height, no step above .5 m), and
//                walked back down the same way to the ground
//   3. pockets   no stuck spots: from every spot on and round it where she can stand (a .7 m grid) she walks off in at least 3 of 8
//                directions (her own movement: decks, treads, balustrades); no gap between the decks (every level's floor whole)
//   4. wander    a long random walk from the crown (turned back when it strays 8 m off): she never sinks under a deck or the ground and is
//                never held in one spot
//   5. people    no townsfolk's spot (doors, square, seats, stalls, the well, the board, the shrine, the forge, the temple keeper) lies on the
//                terrace's footprint; the townsfolk standing within 50 m of it are reached by the planner from the square (a keeper of
//                the shop row at the front of her booth, where she is talked to); so is every shop-row booth within 50 m
//   6. online    (online page) the same towns have the same grand terraces (same sizes, places)
//   7. errors    no page errors
//   PORT=9702 node tests/city_grand_terraces.mjs [found|climb|pockets|wander|people|online]
// Prints one line per check and the totals; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9702);
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const TOWNS = ['athenai', 'elaia', 'korinthos', 'thebai', 'delphoi', 'larisa', 'sparta', 'knossos', 'rhodos', 'pella'];

const KIT = `
  window.__gk = {
    walk(P, pts, o = {}) {
      const ys = []; let okk = true, maxStep = 0;
      for (const [px, pz] of pts) {
        let k = 0;
        for (; k < (o.cap || 260); k++) {
          const dx = px - P.pos.x, dz = pz - P.pos.z, d = Math.hypot(dx, dz); if (d < (o.tol || .5)) break;
          const y0 = P.pos.y; P.moveBy(dx / d * .3, dz / d * .3); maxStep = Math.max(maxStep, Math.abs(P.pos.y - y0));
        }
        if (k >= (o.cap || 260)) okk = false;
        ys.push(P.pos.y);
      }
      return { ok: okk, ys, maxStep };
    },
    async geo(t) { const CK = await import('/js/citykit.js'); return CK.grandGeo(t.n, t.w, t.d); },
    at(t, u, v) { const c = Math.cos(t.ry), s = Math.sin(t.ry); return [t.x + u * c + v * s, t.z - u * s + v * c]; },
    // the way up: the foot of each flight (out from it), its head (on the level), then round to the next flight's foot
    route(t, G) {
      const pts = [], lv = G.lv, out = (F, m) => { const mx = (F.x0 + F.x1) / 2, mz = (F.z0 + F.z1) / 2; return F.dx > 0 ? [F.x0 - m, mz] : F.dx < 0 ? [F.x1 + m, mz] : F.dz > 0 ? [mx, F.z0 - m] : [mx, F.z1 + m]; };
      const head = (F) => { const mx = (F.x0 + F.x1) / 2, mz = (F.z0 + F.z1) / 2; return F.dx > 0 ? [F.x1 + 1, mz] : F.dx < 0 ? [F.x0 - 1, mz] : F.dz > 0 ? [mx, F.z1 + 1] : [mx, F.z0 - 1]; };
      const marks = [];
      for (let k = 0; k < G.n; k++) {
        const F = G.fl[k], B = k ? lv[k - 1] : null;
        if (B) { // walk round the level below: through its corners, outside the level above, to the foot of this flight
          const [hx, hz] = pts[pts.length - 1], [fx, fz] = out(F, 1.1), L = lv[k], m = .8;
          const c = [[L.x0 - m, L.z1 + m], [L.x0 - m, L.z0 - m], [L.x1 + m, L.z0 - m], [L.x1 + m, L.z1 + m]];
          const side = (x, z) => (z > L.z1 ? 0 : x < L.x0 ? 1 : z < L.z0 ? 2 : 3), s0 = side(hx, hz), s1 = side(fx, fz);
          // the shorter way round
          const cw = []; for (let s = s0; s !== s1; s = (s + 1) % 4) cw.push(c[s]);
          const ccw = []; for (let s = s0; s !== s1; s = (s + 3) % 4) ccw.push(c[(s + 3) % 4]);
          for (const q of (cw.length <= ccw.length ? cw : ccw)) pts.push(q);
          // round the end of the flight's stringer on the side she comes from, then to its foot
          const lq = pts[pts.length - 1], sh = G.SW / 2 + 1.3;
          pts.push(F.dx ? [fx, (F.z0 + F.z1) / 2 + Math.sign(lq[1] - (F.z0 + F.z1) / 2 || 1) * sh] : [(F.x0 + F.x1) / 2 + Math.sign(lq[0] - (F.x0 + F.x1) / 2 || 1) * sh, fz]);
          pts.push([fx, fz]);
        } else { pts.push(out(F, 4)); pts.push(out(F, 1.1)); }
        pts.push(head(F)); marks.push(pts.length - 1);
      }
      return { pts, marks };
    },
  };`;
const open = async (mode) => { const o = await openGame(browser, PORT, { mode, lvl: 40, q: '&hour=11' }); await o.page.evaluate(KIT + ';1'); await o.page.evaluate(() => { __g.godmode = true; }); return o; };
const list = (page) => page.evaluate(() => __g.poiTowns.filter((S) => S.grandTerrace).map((S) => { const t = S.grandTerrace; return { id: S.id, x: +t.x.toFixed(2), z: +t.z.toFixed(2), ry: +t.ry.toFixed(3), y: +t.y.toFixed(2), n: t.n, w: t.w, d: t.d, h: +(t.top - t.y).toFixed(2), style: t.style, raised: !!t.raised }; }));

const { page, errors } = await open('campaign');
const found = await list(page);
if (want('found')) {
  const ids = found.map((t) => t.id);
  ok('found: every city and town has a grand terrace', TOWNS.every((id) => ids.includes(id)), found.map((t) => `${t.id}:${t.n}x${t.w}x${t.d}${t.raised ? '(raised)' : ''}:${t.style}`));
  ok('found: no village has one', found.every((t) => TOWNS.includes(t.id)), ids);
  ok('found: 7.2 m or higher everywhere but Delphi (Delphi 4.8 m)', found.every((t) => t.h >= (t.id === 'delphoi' ? 4.79 : 7.19)), found.map((t) => t.id + ':' + t.h));
  const old = await page.evaluate(() => __g.poiTowns.reduce((a, S) => a + (S.terraces || []).length, 0));
  ok('found: the garden terraces left are still there (>= 5)', old >= 5, old);
}

if (want('climb') || want('pockets') || want('wander')) {
  const r = await page.evaluate(async (todo) => {
    const g = __g, K = window.__gk, P = g.player, W = g.world, out = [];
    for (const S of g.poiTowns) {
      const t = S.grandTerrace; if (!t) continue;
      W.preload(t.x, t.z);
      const G = await K.geo(t), R = K.route(t, G), at = (u, v) => K.at(t, u, v), pts = R.pts.map(([u, v]) => at(u, v)), o = { id: S.id, n: t.n };
      const start = pts[0];
      if (todo.climb) {
        P.pos.set(start[0], 0, start[1]); P.snapGround();
        const up = K.walk(P, pts.slice(1));
        o.up = up.ok; o.levels = R.marks.map((i, k) => +(up.ys[i - 1] - t.y - G.lv[k].y).toFixed(2)); o.stepUp = +up.maxStep.toFixed(2);
        const down = K.walk(P, pts.slice(0, -1).reverse());
        o.down = down.ok; o.stepDown = +down.maxStep.toFixed(2); o.end = +(P.pos.y - W.ground(start[0], start[1])).toFixed(2);
        o.endD = +Math.hypot(P.pos.x - start[0], P.pos.z - start[1]).toFixed(2);
      }
      const T = G.lv[G.n - 1], top = at((T.x0 + T.x1) / 2, (T.z0 + T.z1) / 2 + 1.5);
      if (todo.pockets) { // every spot on and round it where she can stand lets her walk off in most directions (a .7 m grid)
        const pk = [], C = W.collide; let n = 0;
        for (let v = -t.d / 2 - 2; v <= t.d / 2 + G.run + 2; v += .7) for (let u = -t.w / 2 - 2; u <= t.w / 2 + 2; u += .7) {
          const [x, z] = at(u, v); if (C.blocked(x, z, .45)) continue;
          P.pos.set(x, 0, z); P.snapGround(); const y = P.pos.y; n++;
          let free = 0;
          for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; P.pos.set(x, y, z); P.moveBy(Math.cos(a) * .3, Math.sin(a) * .3); if (Math.hypot(P.pos.x - x, P.pos.z - z) > .2) free++; }
          if (free < 3) pk.push([+u.toFixed(1), +v.toFixed(1), +(y - t.y).toFixed(1), free]);
        }
        o.spots = n; o.pockets = pk.slice(0, 8); o.np = pk.length;
        // no sliver between the decks: inside every level's rectangle the floor is at that level or higher (a .1 m grid)
        const holes = [];
        // (2-3 cm in from its edge: under its wall's face the floor below is let run on 1 cm)
        for (const L of G.lv) for (let u = L.x0 + .03; u < L.x1 - .02; u += .1) for (let v = L.z0 + .03; v < L.z1 - .02; v += .1) { const [x, z] = at(u, v); if (W.ground(x, z) < t.y + L.y - .01) { if (holes.length < 6) holes.push([+u.toFixed(2), +v.toFixed(2)]); else holes.n = (holes.n || 6) + 1; } }
        o.holes = holes;
      }
      if (todo.wander) {
        P.pos.set(top[0], 0, top[1]); P.snapGround(); const y0 = P.pos.y;
        let seed = 777 + S.id.length, rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, a = rnd() * 6.28, sink = 0, still = 0, maxStill = 0;
        for (let i = 0; i < 1500; i++) {
          a += (rnd() - .5) * 1.3; const px = P.pos.x, pz = P.pos.z; P.moveBy(Math.cos(a) * .35, Math.sin(a) * .35);
          if (Math.hypot(P.pos.x - t.x, P.pos.z - t.z) > Math.hypot(t.w, t.d) / 2 + 8) a += Math.PI; // (she stays round the terrace)
          still = Math.hypot(P.pos.x - px, P.pos.z - pz) < .02 ? still + 1 : 0; if (still > 3) a += 2; maxStill = Math.max(maxStill, still);
          const gy = W.ground(P.pos.x, P.pos.z); sink = Math.max(sink, gy - P.pos.y);
        }
        o.wy0 = +(y0 - t.top).toFixed(2); o.sink = +sink.toFixed(2); o.maxStill = maxStill;
      }
      out.push(o);
    }
    return out;
  }, { climb: want('climb'), pockets: want('pockets'), wander: want('wander') });
  for (const x of r) {
    if (want('climb')) {
      ok(`climb: ${x.id}: up flight by flight, each level at its height`, x.up && x.levels.every((d) => Math.abs(d) < .06), x);
      ok(`climb: ${x.id}: no step above .5 m (up and down)`, x.stepUp <= .5 && x.stepDown <= .5, x);
      ok(`climb: ${x.id}: back down the same way to the ground`, x.down && Math.abs(x.end) < .06 && x.endD < .8, x);
    }
    if (want('pockets')) ok(`pockets: ${x.id}: no gap between the decks (each level's floor whole, a .1 m grid)`, x.holes.length === 0, x.holes);
    if (want('pockets')) ok(`pockets: ${x.id}: no spot on or round it (${x.spots} on a .7 m grid) where she can walk off in fewer than 3 of 8 directions`, x.np === 0, x);
    if (want('wander')) ok(`wander: ${x.id}: a long random walk from the crown never sinks her under a deck or the ground, never held in one spot`, Math.abs(x.wy0) < .06 && x.sink < .05 && x.maxStill < 12, x);
  }
}

if (want('people')) {
  const r = await page.evaluate(async () => {
    const g = __g, K = window.__gk, P = g.player, W = g.world, out = [];
    const CP = await import('/js/clickpath.js'), CM = await import('/js/clickmove.js');
    for (const S of g.poiTowns) {
      const t = S.grandTerrace; if (!t) continue;
      const G = await K.geo(t), c = Math.cos(t.ry), s = Math.sin(t.ry);
      const inFoot = (q) => { const dx = q.x - t.x, dz = q.z - t.z, u = dx * c - dz * s, v = dx * s + dz * c; return u > -t.w / 2 - .4 && u < t.w / 2 + .4 && v > -t.d / 2 - .4 && v < t.d / 2 + G.run + .4; };
      const sp = S.spots, all = [...sp.doors, ...sp.plaza, ...sp.seats, ...sp.out, ...sp.stalls.flatMap((q) => [q.back, q.front]), sp.well, sp.board, sp.shrine, sp.forge, S.templeKeeper, S.templeDoor].filter(Boolean);
      const bad = all.filter(inFoot).map((q) => [+q.x.toFixed(1), +q.z.toFixed(1)]);
      // the townsfolk near it, reached from the square
      W.preload(t.x, t.z); W.preload(S.cx, S.cz);
      const near = [...g.villagers.values()].filter((n) => n.place === S.id && Math.hypot(n.pos.x - t.x, n.pos.z - t.z) < 50);
      const miss = [];
      // (rhodes98: a keeper of the shop row (shops95) stands behind her counter, in a strip no walk goes into; she is reached at the
      // front of her booth, where she is talked to, as tests/shops95.mjs checks it: 2.3 m out from the booth, snapped up to 1.2 m)
      const booth = (role) => S.shopRow?.[role] && S.lots.find((l) => l.type === 'shopBooth' && l.args[0] === role);
      const front = (b) => [b.x + Math.sin(b.ry) * 2.3, b.z + Math.cos(b.ry) * 2.3];
      const reach = (x, z, snap) => {
        P.pos.set(S.cx, 0, S.cz); P.snapGround();
        const probe = CM.worldProbe(g, P), v = CP.validateDest(probe, x, z, snap);
        const pl = v && CP.planPath(probe, S.cx, S.cz, v.x, v.z, { MAX_MS: 200, MAX_EXPAND: 30000 });
        return pl && pl.ok ? null : pl ? pl.why : 'dest';
      };
      for (const n of near.slice(0, 8)) {
        const b = booth(n.role), why = b && Math.hypot(n.pos.x - S.shopRow[n.role].x, n.pos.z - S.shopRow[n.role].z) < 1 ? reach(...front(b), 1.2) : reach(n.pos.x, n.pos.z, 2.5);
        if (why) miss.push(n.role + ':' + why);
        if (inFoot(n.pos)) miss.push(n.role + ':on the terrace');
      }
      // every booth of the row within 50 m, whether or not its keeper has been spawned yet
      const booths = S.lots.filter((l) => l.type === 'shopBooth' && Math.hypot(l.x - t.x, l.z - t.z) < 50), bmiss = [];
      for (const b of booths) { const why = reach(...front(b), 1.2); if (why) bmiss.push(b.args[0] + ':' + why); }
      out.push({ id: S.id, spots: all.length, bad, near: near.length, miss, booths: booths.length, bmiss });
    }
    return out;
  });
  for (const x of r) {
    ok(`people: ${x.id}: no townsfolk's spot on the terrace (${x.spots} spots)`, x.bad.length === 0, x.bad);
    ok(`people: ${x.id}: the ${x.near} townsfolk within 50 m are reached from the square`, x.miss.length === 0, x.miss);
    ok(`people: ${x.id}: the ${x.booths} shop-row booths within 50 m are reached at their counters from the square`, x.bmiss.length === 0, x.bmiss);
  }
}
ok('errors: no page errors (campaign)', errors.length === 0, errors.slice(0, 3));
await page.context().close();

if (want('online')) {
  const o = await open('online');
  const on = await list(o.page);
  const key = (t) => `${t.id}:${t.x}:${t.z}:${t.ry}:${t.n}x${t.w}x${t.d}`;
  ok('online: the same grand terraces as the campaign', JSON.stringify(on.map(key)) === JSON.stringify(found.map(key)), { on: on.map(key), camp: found.map(key) });
  ok('errors: no page errors (online)', o.errors.length === 0, o.errors.slice(0, 3));
  await o.ctx.close();
}

const { pass, fail } = tally();
console.log(`CITY GRAND TERRACES: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
