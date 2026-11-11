// Roy (city53): shops you can see, temples square to the town, a climbable acropolis and podiums, terraces, and fewer idle citizens online.
//   1. orient    (campaign page) every temple, podium, citadel, theatre, stoa, forge, acropolis rock and terrace of every walled town stands a
//                quarter turn of the town's grid (the agora's axis); the temple's front looks towards the square (within 60 degrees) and its door
//                is reached by the click-to-move planner from the middle of the square
//   2. rocks     every acropolis / citadel rock is climbed from the foot of its stair to the crown, tread by tread (no step above .45 m, her
//                height following the treads), the crown's whole wall keeps her on it (a long random walk never drops her), the click-to-move
//                planner + follower take her up the stair
//   3. terraces  at least 8 towns have a terrace (or the grand one it was raised into, Roy 11.11); each garden terrace is climbed ring by ring to its top (y = n x 1.6 m over its pad); the planner takes her up
//   4. podiums   a podium's stair is climbed to its platform (3.2 m), the planner takes her there
//   5. shops     (campaign) every shop front (Roy shops95: 20% smaller, only the priests' now; the square's trades keep booths, shops95.mjs) has
//                a post over 4 m, a board over 1.6 m, a pennant, a lantern; the map still carries a mark for every trade of a town
//   6. npcs      (campaign page, then online page) the campaign keeps every citizen (the same villager counts as master's, crowd idlers
//                untouched: citykit thinIdle is the identity); online keeps 40% of the plain villagers (the first stays) and 40% of the crowd's
//                idlers, every other role (trades, keepers, guards, quest givers, merchants) exactly as in the campaign
//   PORT=9851 node tests/city_terraces.mjs [orient|rocks|terraces|podiums|shops|npcs]
// Prints one line per check and the totals; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import { execSync } from 'node:child_process';

const PORT = +(process.env.PORT || 9851);
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

// ---------------------------------------------------------------- in the page: a walker that uses her own movement (Player.moveBy)
const KIT = `
  window.__kit = {
    walk(P, pts, o = {}) { // each leg steered at the next point; returns { ok, ys (her height at each point), maxStep }
      const ys = []; let okk = true, maxStep = 0;
      for (const [px, pz] of pts) {
        let k = 0;
        for (; k < (o.cap || 220); k++) {
          const dx = px - P.pos.x, dz = pz - P.pos.z, d = Math.hypot(dx, dz); if (d < (o.tol || .55)) break;
          const y0 = P.pos.y; P.moveBy(dx / d * .35, dz / d * .35); maxStep = Math.max(maxStep, Math.abs(P.pos.y - y0));
        }
        if (k >= (o.cap || 220)) okk = false;
        ys.push(P.pos.y);
      }
      return { ok: okk, ys, maxStep };
    },
    frame(l) { const c = Math.cos(l.ry), s = Math.sin(l.ry); return { at: (u, v) => [l.x + s * v + c * u, l.z + c * v - s * u], dir: [s, c] }; },
    async follow(g, P, gx, gz, top) { // the click-to-move planner and follower, as the game runs them (a generous planning budget: the headless page is slow)
      const CP = await import('/js/clickpath.js'), CM = await import('/js/clickmove.js'), probe = CM.worldProbe(g, P);
      const v = CP.validateDest(probe, gx, gz); if (!v) return { ok: false, why: 'dest' };
      const plan = CP.planPath(probe, P.pos.x, P.pos.z, v.x, v.z, { MAX_MS: 120 }); if (!plan.ok) return { ok: false, why: plan.why };
      const nav = new CP.Nav(), out = { x: 0, z: 0, mag: 0 }; nav.set(plan.path, v);
      let st = 'go', n = 0; const dt = 1 / 30;
      while (st === 'go' && n++ < 3000) { st = nav.step(P.pos.x, P.pos.z, dt, true, out); if (st === 'go') P.moveBy(out.x * out.mag * 5.2 * dt, out.z * out.mag * 5.2 * dt); }
      return { ok: st === 'arrived', st, n, how: plan.how, y: P.pos.y, d: Math.hypot(P.pos.x - v.x, P.pos.z - v.z) };
    },
  };`;
const open = async (mode) => {
  const o = await openGame(browser, PORT, { mode, lvl: 40, q: '&hour=11' });
  await o.page.evaluate(KIT + ';1');
  return o;
};
const ev = (page, fn, arg) => page.evaluate(fn, arg);

// ================================================================ campaign page
if (want('orient') || want('rocks') || want('terraces') || want('podiums') || want('shops') || want('npcs')) {
  const { page, errors } = await open('campaign');
  await page.evaluate(() => { __g.godmode = true; });

  if (want('orient')) {
    const r = await ev(page, async () => {
      const g = __g, HP = Math.PI / 2, W = g.world, P = g.player, bad = [], seen = {}, door = [];
      const CP = await import('/js/clickpath.js'), CM = await import('/js/clickmove.js');
      for (const S of g.poiTowns) {
        if (!S.ago) continue; const a = S.ago.a;
        for (const l of [...S.lots, ...S.high]) {
          if (!['townTemple', 'podium', 'citadel', 'theatre', 'stoa', 'forge', 'acroRock', 'acropolis', 'terrace', 'grandTerrace'].includes(l.type)) continue;
          seen[l.type] = (seen[l.type] || 0) + 1;
          let d = (((l.ry + a) % HP) + HP) % HP; if (d > HP / 2) d -= HP;
          if (Math.abs(d) > .026) bad.push(S.id + ':' + l.type + ':' + Math.round(d * 57.3));
        }
        if (S.temple) { // its front towards the square, its door reached from the middle of the square
          const t = S.temple, fx = Math.sin(t.ry), fz = Math.cos(t.ry), cx = S.cx - t.x, cz = S.cz - t.z, L = Math.hypot(cx, cz) || 1, dot = (fx * cx + fz * cz) / L;
          W.preload(S.cx, S.cz); W.preload(t.x, t.z);
          const probe = CM.worldProbe(g, P), dd = S.templeDoor, v = CP.validateDest(probe, dd.x, dd.z, 2.5);
          let reach = false; if (v) { P.pos.set(S.cx, 0, S.cz); P.snapGround(); const pl = CP.planPath(probe, S.cx, S.cz, v.x, v.z, { MAX_MS: 150, MAX_EXPAND: 20000 }); reach = pl.ok; }
          door.push({ id: S.id, dot: +dot.toFixed(2), reach });
        }
      }
      return { bad, seen, door };
    });
    ok('orient: every temple, podium, citadel, theatre, stoa, forge, rock and terrace is a quarter turn of its town grid', r.bad.length === 0, r.bad);
    ok('orient: the kinds were found (temples >= 10, citadels >= 8, rocks >= 3, stoas, forges)', (r.seen.townTemple || 0) >= 10 && (r.seen.citadel || 0) >= 8 && (r.seen.acroRock || 0) >= 3 && r.seen.stoa > 0 && r.seen.forge > 0, r.seen);
    ok('orient: every temple faces the square (within 60 degrees)', r.door.every((d) => d.dot > .5), r.door.filter((d) => d.dot <= .5));
    ok('orient: every temple door is reached by the planner from the square', r.door.every((d) => d.reach), r.door.filter((d) => !d.reach));
  }

  if (want('rocks')) {
    const r = await ev(page, async () => {
      const g = __g, K = window.__kit, P = g.player, W = g.world, out = [];
      for (const S of g.poiTowns) for (const l of S.high || []) {
        if (l.type !== 'acroRock') continue;
        W.preload(l.x, l.z);
        const rr = l.args[0], h = l.args[1], { at } = K.frame(l), top = l.y + h, L = h / .62, z0 = rr * 1.02;
        P.pos.set(...[at(0, z0 + L + 6)[0], 0, at(0, z0 + L + 6)[1]]); P.snapGround();
        const w = K.walk(P, [at(0, z0 + L + 2), at(0, z0 + L / 2), at(0, z0 + 1), at(0, rr * .86), at(0, rr * .75)]);
        const climbed = Math.abs(P.pos.y - top) < .06;
        // a long random walk on the crown: she never drops off it
        // (the stair is the one way down: once she is in its corridor she may leave by it)
        let seed = 12345, rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, a = rnd() * 6.28, minY = 0, far = 0;
        const F = K.frame(l);
        for (let i = 0; i < 2500; i++) {
          a += (rnd() - .5) * 1.4; P.moveBy(Math.cos(a) * .4, Math.sin(a) * .4);
          const dx = P.pos.x - l.x, dz = P.pos.z - l.z, u = dx * Math.cos(l.ry) - dz * Math.sin(l.ry), v = dx * F.dir[0] + dz * F.dir[1];
          if (Math.abs(u) < 6 && v > rr * .8) { if (P.pos.y < top - .5) break; continue; } // (in the stair's corridor)
          minY = Math.min(minY, P.pos.y - top); far = Math.max(far, Math.hypot(dx, dz));
        }
        // the planner takes her from the foot of the stair to a point on the crown
        P.pos.set(...[at(0, z0 + L + 6)[0], 0, at(0, z0 + L + 6)[1]]); P.snapGround();
        const tg = at(0, rr * .86), f = await K.follow(g, P, tg[0], tg[1], top); // (the gateway's middle, between its rows of columns)
        out.push({ id: S.id, walk: w.ok, climbed, maxStep: +w.maxStep.toFixed(2), minY: +minY.toFixed(2), far: +far.toFixed(1), rr, follow: f.ok, fy: +(f.y - top).toFixed(2), how: f.how, why: f.why, st: f.st, d: f.d });
      }
      return out;
    });
    ok('rocks: found at least 3 rocks (Athens, Thebes, Corinth)', r.length >= 3, r.map((x) => x.id));
    for (const x of r) {
      ok(`rocks: ${x.id}: climbed from the foot of the stair to the crown`, x.walk && x.climbed, x);
      ok(`rocks: ${x.id}: no step above .5 m (her height follows the treads)`, x.maxStep <= .5, x.maxStep);
      ok(`rocks: ${x.id}: a long walk on the crown never drops her off it`, x.minY >= -.06 && x.far <= x.rr * 1.1, x);
      ok(`rocks: ${x.id}: the click-to-move planner takes her up the stair`, x.follow && Math.abs(x.fy) < .08, x);
    }
  }

  if (want('terraces')) {
    const r = await ev(page, async () => {
      const g = __g, K = window.__kit, P = g.player, W = g.world, out = [];
      for (const S of g.poiTowns) for (const t of S.terraces || []) {
        W.preload(t.x, t.z);
        const { at } = K.frame(t), hd = t.d / 2, run = 2.2, inset = 3.7, lv = [...Array(t.n)].map((_, k) => ({ hd: hd - k * inset, y: (k + 1) * 1.6 }));
        const pts = [at(0, hd + run + 3)]; for (let k = 0; k < t.n; k++) { pts.push(at(0, lv[k].hd + .5)); pts.push(k < t.n - 1 ? at(0, lv[k].hd - 1.6) : at(3, lv[k].hd - 1.2)); } // (the crown's brazier and columns fill its middle: she stands beside them)
        P.pos.set(pts[0][0], 0, pts[0][1]); P.snapGround();
        const w = K.walk(P, pts.slice(1)), top = t.y + t.n * 1.6;
        const rings = w.ys.filter((_, i) => i % 2 === 1).map((y, k) => +(y - t.y - (k + 1) * 1.6).toFixed(2));
        P.pos.set(pts[0][0], 0, pts[0][1]); P.snapGround();
        const tg = at(0, lv[t.n - 1].hd - 1.2), f = await K.follow(g, P, tg[0], tg[1], top);
        out.push({ id: S.id, n: t.n, ok: w.ok, rings, maxStep: +w.maxStep.toFixed(2), follow: f.ok, fy: +(f.y - top).toFixed(2), why: f.why, st: f.st, how: f.how, d: f.d && +f.d.toFixed(1) });
      }
      return out;
    });
    // (Roy 11.11, terraces88: where a town had no room for a grand terrace of its own, its first garden terrace was raised into it on the same
    // site: those are climbed by tests/city_grand_terraces.mjs)
    const raised = await ev(page, () => __g.poiTowns.filter((S) => S.grandTerrace?.raised).map((S) => S.id));
    ok('terraces: at least 8 towns have a terrace (a garden terrace, or the grand terrace one was raised into)', r.length + raised.length >= 8 && new Set([...r.map((x) => x.id), ...raised]).size >= 8, { garden: r.map((x) => x.id), raised });
    for (const [i, x] of r.entries()) {
      ok(`terraces: ${x.id} #${i}: climbed ring by ring (each ring at its height)`, x.ok && x.rings.every((d) => Math.abs(d) < .06), x);
      ok(`terraces: ${x.id} #${i}: no step above .5 m`, x.maxStep <= .5, x.maxStep);
      ok(`terraces: ${x.id} #${i}: the click-to-move planner takes her to the top`, x.follow && Math.abs(x.fy) < .08, x);
    }
  }

  if (want('podiums')) {
    const r = await ev(page, async () => {
      const g = __g, K = window.__kit, P = g.player, W = g.world, out = [];
      for (const S of g.poiTowns) if (S.podium) {
        const t = S.podium; W.preload(t.x, t.z);
        const { at } = K.frame(t);
        P.pos.set(at(0, 15 + 4.4 + 3)[0], 0, at(0, 15 + 4.4 + 3)[1]); P.snapGround();
        const base = P.pos.y, w = K.walk(P, [at(0, 15 + 4.4 + 1), at(0, 14)]), rise = P.pos.y - base;
        P.pos.set(at(0, 15 + 4.4 + 3)[0], 0, at(0, 15 + 4.4 + 3)[1]); P.snapGround();
        const f = await K.follow(g, P, at(6.2, 14.2)[0], at(6.2, 14.2)[1], 0);
        out.push({ id: S.id, ok: w.ok, rise: +rise.toFixed(2), maxStep: +w.maxStep.toFixed(2), follow: f.ok, fy: +(P.pos.y - base).toFixed(2) });
      }
      return out;
    });
    ok('podiums: at least one podium temple', r.length >= 1, r.map((x) => x.id));
    for (const x of r) {
      ok(`podiums: ${x.id}: the stair is climbed to the platform (3.2 m)`, x.ok && Math.abs(x.rise - 3.2) < .1, x);
      ok(`podiums: ${x.id}: no step above .5 m`, x.maxStep <= .5, x.maxStep);
      ok(`podiums: ${x.id}: the click-to-move planner takes her onto the platform`, x.follow && Math.abs(x.fy - 3.2) < .1, x);
    }
  }

  if (want('shops')) {
    const r = await ev(page, async () => {
      const g = __g, THREE = await import('/js/three.module.min.js'), P = g.player, out = [], maps = [];
      for (const id of ['athenai', 'korinthos', 'piraeus', 'dion']) {
        const S = g.poiTowns.find((s) => s.id === id); if (!S) continue;
        const q = S.tradeAt?.weaponsmith || S.tradeAt?.priest || { x: S.cx, z: S.cz };
        P.pos.set(q.x, 0, q.z); P.snapGround(); g.world.preload(q.x, q.z);
        for (let i = 0; i < 60; i++) await new Promise((r2) => setTimeout(r2, 100)); // (the townsfolk stream in)
        for (const n of g.villagers.values()) {
          if (n.place !== id || !n.sign) continue;
          const bb = new THREE.Box3().setFromObject(n.sign), bd = n.sign.userData.board, plane = []; bd.traverse((o) => { if (o.geometry?.type === 'PlaneGeometry') plane.push(o.geometry.parameters.width * n.sign.scale.x); }); // (shops95: the front is built at SHOP_SCALE)
          let lantern = false, pennant = false; n.sign.traverse((o) => { if (o.geometry?.type === 'IcosahedronGeometry') lantern = true; if (o.geometry?.type === 'ShapeGeometry') pennant = true; });
          const wide = bb.max.x - bb.min.x;
          out.push({ town: id, role: n.role, h: +(bb.max.y - bb.min.y).toFixed(1), board: Math.max(0, ...plane), lantern, pennant, canopy: wide > 3.5 });
        }
      }
      for (const S of g.poiTowns.filter((s) => ['athenai', 'korinthos', 'dion'].includes(s.id))) maps.push({ id: S.id, marks: (g.tradeSpots?.(S) || []).length, folk: S.folk.filter((f) => ['priest', 'weaponsmith', 'armourer', 'trader'].includes(f.role)).length });
      return { out, maps };
    });
    // Roy (shops95): the fronts are 20% smaller (SHOP_SCALE .8) and the trades of the square keep shop in their booths (tests/shops95.mjs):
    // the shop fronts left are the priests' (by the temple door or the shrine)
    ok('shops: shop keepers were built to look at', r.out.length >= 3, r.out.length);
    ok('shops: every shop front has a post over 4 m (5.4 m at 80%), a board over 1.6 m, a pennant and a lantern', r.out.every((x) => x.h > 4 && x.board > 1.6 && x.lantern && x.pennant), r.out.filter((x) => !(x.h > 4 && x.board > 1.6 && x.lantern && x.pennant)));
    ok('shops: the trades of the square have no shop front of their own (their booth carries the board)', r.out.every((x) => x.role === 'priest'), r.out.filter((x) => x.role !== 'priest'));
    ok('shops: the map has a mark for every trade of a town', r.maps.every((m) => m.marks >= m.folk && m.marks > 0), r.maps);
  }

  if (want('npcs')) {
    const camp = await ev(page, async () => {
      const g = __g, CK = await import('/js/citykit.js'), arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const towns = {}; for (const S of g.poiTowns) { const roles = {}; for (const f of S.folk) roles[f.role] = (roles[f.role] || 0) + 1; towns[S.id] = roles; }
      const idle = {}; for (const T of g.poiCrowds.towns) idle[T.id] = T.idle.length;
      return { towns, idle, identity: CK.thinIdle(arr) === arr, mode: new URL(location.href).searchParams.get('mode') };
    });
    ok('npcs: campaign: the crowd thinning is the identity', camp.identity);
    globalThis.__camp = camp;
  }
  ok('page: no errors (campaign)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}

if (want('npcs') && globalThis.__camp) {
  const camp = globalThis.__camp;
  // master's villagers per town (the campaign is exactly as it was): a static copy of the commit this branch started from
  try {
    const base = execSync(`git -C "${ROOT}" merge-base HEAD master`).toString().trim(), dir = await masterTree(base, `/tmp/city53_master_${base.slice(0, 8)}`);
    const msrv = await serve(dir, PORT + 1), mo = await openGame(browser, PORT + 1, { mode: 'campaign', lvl: 40, q: '&hour=11' });
    const mt = await mo.page.evaluate(() => { const o = {}; for (const S of __g.poiTowns) { const roles = {}; for (const f of S.folk) roles[f.role] = (roles[f.role] || 0) + 1; o[S.id] = roles; } return o; });
    await mo.ctx.close(); msrv.close();
    const diff = Object.keys(mt).filter((id) => JSON.stringify(mt[id]) !== JSON.stringify(camp.towns[id]));
    ok('npcs: campaign: every town has exactly master\'s citizens (roles and counts)', diff.length === 0 && Object.keys(mt).length === Object.keys(camp.towns).length, diff);
  } catch (e) { ok('npcs: master comparison ran', false, String(e).slice(0, 200)); }

  const { page, errors } = await open('online');
  const on = await page.evaluate(async () => {
    const g = __g, towns = {}; for (const S of g.poiTowns) { const roles = {}; for (const f of S.folk) roles[f.role] = (roles[f.role] || 0) + 1; towns[S.id] = roles; }
    const idle = {}; for (const T of g.poiCrowds.towns) idle[T.id] = T.idle.length;
    return { towns, idle, mode: new URL(location.href).searchParams.get('mode') };
  });
  ok('npcs: the online page is online', on.mode === 'online', on.mode);
  const vill = [], other = [];
  for (const id of Object.keys(camp.towns)) {
    const c = camp.towns[id], o = on.towns[id]; if (!o) { other.push(id + ': missing'); continue; }
    const m = c.villager || 0, keep = m ? Math.max(1, Math.round(m * .4)) : 0;
    if ((o.villager || 0) !== keep) vill.push([id, m, o.villager || 0, keep]);
    for (const role of new Set([...Object.keys(c), ...Object.keys(o)])) if (role !== 'villager' && role !== 'crafter' && (c[role] || 0) !== (o[role] || 0)) other.push([id, role, c[role] || 0, o[role] || 0]);
  }
  ok('npcs: online keeps 40% of the plain villagers of every town (and the first)', vill.length === 0, vill);
  ok('npcs: online: every other role (trades, keepers, guards, merchants, quest givers) is exactly the campaign\'s', other.length === 0, other.slice(0, 8));
  const tc = Object.values(camp.towns).reduce((a, c) => a + (c.villager || 0), 0), to = Object.values(on.towns).reduce((a, c) => a + (c.villager || 0), 0);
  ok('npcs: online villagers are 55-65% fewer overall', to <= tc * .45 && to >= tc * .35, { campaign: tc, online: to });
  // the crowd's idlers: the same towns, 40% of them (two of every five)
  // (a farm's idlers are placed by chance round the other online lots, so the same town can plan a few more or fewer: the count is
  // compared over the whole world, and the rule itself is checked on a list)
  let ci = 0, oi = 0;
  for (const id of Object.keys(camp.idle)) if (id in on.idle) { ci += camp.idle[id]; oi += on.idle[id]; }
  ok('npcs: online crowd idlers are 55-65% fewer overall', ci > 100 && oi <= ci * .45 && oi >= ci * .35, { campaign: ci, online: oi });
  const rule = await page.evaluate(async () => { const CK = await import('/js/citykit.js'), a = [...Array(20).keys()]; return CK.thinIdle(a); });
  ok('npcs: online: thinIdle keeps two of every five (1, 3, 6, 8, ...)', JSON.stringify(rule) === JSON.stringify([1, 3, 6, 8, 11, 13, 16, 18]), rule);
  ok('page: no errors (online)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}

await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`CITY TERRACES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
