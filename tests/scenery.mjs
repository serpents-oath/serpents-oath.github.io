// Early-area scenery (js/sceneryland.js the land, js/scenery.js the look; docs/scenery.md): waterfalls, a gorge with a rope bridge,
// an olive hill, an aqueduct on a ridge, a sea stack and arch, the lone giant tree, a glowing grotto, a hot spring.
// Run: PORT=<free port 9700-9899> node tests/scenery.mjs      (starts its own static server and a headless Chromium)
// Checks, in the campaign and in BETA ONLINE (the dev start, no sign-in):
//  - the features exist, at the same positions with the same ground (a hash of what the scenery adds to the ground) in both modes, and in the chunk worker
//  - nothing already placed is touched: every place, story site, waystone, dock, cave, vista, landmark, villager, lot, claim, chest and
//    interaction point (the whole of g, scanned) is outside every footprint and its ground changed by under 2 cm; the 25 roads' ground is
//    identical to the land without the scenery, and so is the ground at the spawn
//  - the ground round each waterfall's pool is continuous and she can walk out of the pool; the olive hill can be climbed by its ramps; the
//    rope bridge is a deck she can cross; water is where it should be (pools, streams, brook, spring) and nowhere else
//  - the animated parts are cheap (ms per frame measured) and hide far off; the low tier drops the droplets; no page errors
import { serve, browserUp, openGame, ok, tally, ROOT, sleep } from './jobs_testkit.mjs';

const port = +process.env.PORT || 9741;
const srv = await serve(ROOT, port), browser = await browserUp();

async function run(mode) {
  const { page, errors } = await openGame(browser, port, { mode, lvl: 5, label: mode });
  const R = await page.evaluate(async () => {
    const T = await import('/js/terrain.js'), S = await import('/js/sceneryland.js'), ST = await import('/js/story.js'), g = __g, out = {};
    const hold = (f) => (S.sceneryCtl.off = true, (() => { const v = f(); S.sceneryCtl.off = false; return v; })());
    const H = (x, z) => T.heightAt(x, z), H0 = (x, z) => hold(() => T.heightAt(x, z));
    out.list = T.SCENERY.map((f) => ({ id: f.id, kind: f.kind, x: f.x, z: f.z, R: f.R, foot: f.foot.length }));
    // a hash of what the scenery adds, over the inner half of each footprint disc (the same on every client; the online spur roads are laid later and may bend the verge outside it)
    let hs = 0; out.hf = {}; for (const f of T.SCENERY) { const h0 = hs; hs = 0; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const x = f.x + i * f.R / 8, z = f.z + j * f.R / 8; if (!f.foot.some((q) => Math.hypot(x - q.x, z - q.z) < q.r * .5)) continue; hs = (hs * 31 + Math.round((H(x, z) - H0(x, z)) * 100)) | 0; } out.hf[f.id] = hs; }
    out.hash = JSON.stringify(out.hf);
    // every placed thing: scan g
    const pts = [];
    const add = (kind, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) pts.push({ kind, x, z }); };
    const grab = (kind, o) => { if (!o || typeof o !== 'object') return; if (Number.isFinite(o.x) && Number.isFinite(o.z)) add(kind, o.x, o.z); else if (o.pos && Number.isFinite(o.pos.x)) add(kind, o.pos.x, o.pos.z); else if (Number.isFinite(o.cx)) add(kind, o.cx, o.cz); };
    for (const p of T.placeList) add('place:' + p.id, p.x, p.z);
    const walk = (kind, o, d = 0) => { if (!o || typeof o !== 'object' || d > 3) return; grab(kind, o); for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !v.isObject3D) walk(kind + '.' + k, v, d + 1); };
    walk('story', ST.storySites());
    const SKIP = new Set(['enemies', 'allies', 'projectiles', 'particles', 'updaters', 'scenery', 'world', 'scene', 'cam', 'player', 'hero', 'ui', 'S', 'story', 'poi', 'netAuth', 'audio', 'spawner', 'render', 'R']);
    for (const [k, v] of Object.entries(g)) {
      if (SKIP.has(k) || !v || typeof v !== 'object') continue;
      try {
        const items = v instanceof Map ? [...v.values()] : Array.isArray(v) ? v : v instanceof Set ? [...v] : k === 'landmarks' || k === 'flags' ? Object.values(v) : [];
        for (const o of items.slice(0, 4000)) { if (o && o.scenery) continue; grab('g.' + k, o); if (o && typeof o === 'object' && Array.isArray(o.lots)) for (const l of o.lots) grab('g.' + k + '.lot', l); }
      } catch (e) { /* a getter that throws is not a placed thing */ }
    }
    for (const S2 of g.poiTowns || []) { grab('town:' + S2.id, S2); for (const l of S2.lots || []) grab('lot:' + S2.id, l); for (const f of S2.folk || []) grab('folk:' + S2.id, f); }
    for (const S2 of g.poiHamlets || []) { grab('hamlet', S2); for (const l of S2.lots || []) grab('hlot', l); }
    for (const c of g.claims || []) if (!c.scenery) grab('claim', c);
    let worst = 0, inside = [], maxd = 0, near = [];
    for (const p of pts) {
      const d = Math.abs(H(p.x, p.z) - H0(p.x, p.z)); if (d > worst) worst = d;
      const f = S.sceneryNear(p.x, p.z, 0); if (f) inside.push(p.kind + '@' + Math.round(p.x) + ',' + Math.round(p.z) + ' in ' + f.id);
      if (d > .02) near.push(p.kind);
    }
    out.placed = pts.length; out.worstPlaced = worst; out.inside = inside.slice(0, 8); out.moved = near.slice(0, 8);
    // roads: the ground along all 25 roads, 3 m apart, identical to the land without the scenery
    let rw = 0, rn = 0;
    for (const r of T.roads) for (let i = 0; i < r.pts.length - 1; i++) { const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3); for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; const dd = Math.abs(H(x, z) - H0(x, z)); if (dd > rw) { rw = dd; out.roadAt = [Math.round(x), Math.round(z), r.id || r.name]; } rn++; } }
    out.roads = T.roads.length; out.roadSamples = rn; out.roadWorst = rw;
    // the places' rings (r + 40) and the spawn
    let pw = 0; for (const p of T.placeList) if (p.kind !== 'sea') for (let a = 0; a < 16; a++) for (const rr of [0, p.r * .5, p.r, p.r + 40]) { const x = p.x + Math.cos(a * .39) * rr, z = p.z + Math.sin(a * .39) * rr; { const dd = Math.abs(H(x, z) - H0(x, z)); if (dd > pw) { pw = dd; out.ringAt = [p.id, Math.round(x), Math.round(z)]; } } }
    out.placeRingsWorst = pw;
    return out;
  });
  return { page, errors, R };
}

for (const mode of ['campaign', 'online']) {
  const { page, errors, R } = await run(mode);
  console.log(`--- ${mode}`);
  ok(`${mode}: nine features exist`, R.list.length === 9 && ['templefalls', 'athenscascade', 'kallithea', 'olivehill', 'aqueduct', 'seastack', 'giantplane', 'grotto', 'hotspring'].every((id) => R.list.some((f) => f.id === id)), R.list.map((f) => f.id + '@' + f.x + ',' + f.z).join(' '));
  ok(`${mode}: every feature has a footprint`, R.list.every((f) => f.foot >= 1));
  ok(`${mode}: ${R.placed} placed spots, none inside a footprint`, R.placed > 500 && R.inside.length === 0, R.inside);
  ok(`${mode}: no placed spot's ground moved over 2 cm`, R.worstPlaced < .02, { worst: R.worstPlaced, moved: R.moved });
  ok(`${mode}: all ${R.roads} roads (${R.roadSamples} samples) have exactly the ground they had`, R.roads >= 25 && R.roadWorst < 1e-6, [R.roadWorst, R.roadAt]);
  ok(`${mode}: places' rings (centre, r/2, r, r+40) have exactly their ground`, R.placeRingsWorst < 1e-6, [R.placeRingsWorst, R.ringAt]);
  globalThis['hash_' + mode] = R.hash; globalThis['list_' + mode] = JSON.stringify(R.list);

  // ---- geometry, walking, water
  const G = await page.evaluate(async () => {
    const T = await import('/js/terrain.js'), S = await import('/js/sceneryland.js'), g = __g, W = g.world, out = {}, F = (id) => T.SCENERY.find((f) => f.id === id);
    const body = { climb: 1.35, wade: .95 };
    const walk = (pts) => { let bad = 0; for (let i = 1; i < pts.length; i++) if (!W.walkable(body, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])) bad++; return bad; };
    // pools: from the middle out in every direction away from the cliff: the bed never falls, never jumps, and the walk out is open
    out.pools = [];
    for (const id of ['templefalls', 'athenscascade']) {
      const f = F(id);
      for (const p of f.pools) {
        let mono = 0, jump = 0, blocked = 0, rays = 0;
        for (let a = 0; a < 24; a++) {
          const ang = a / 24 * Math.PI * 2, du = Math.cos(ang) * f.c + Math.sin(ang) * f.s; if (du < -.2) continue; // (away from the cliff side)
          rays++; let prev = T.heightAt(p.x, p.z); const path = [];
          for (let d = 1; d <= p.R * 1.05; d += 1) { const x = p.x + Math.cos(ang) * d, z = p.z + Math.sin(ang) * d, h = T.heightAt(x, z); if (h < prev - .15) mono++; if (Math.abs(h - prev) > .75) jump++; prev = h; if (d >= 3) path.push([x, z]); }
          for (let d = p.R * 1.05; d <= p.R * 2.6; d += 1) { const x = p.x + Math.cos(ang) * d, z = p.z + Math.sin(ang) * d, h = T.heightAt(x, z); if (Math.abs(h - prev) > .75) jump++; prev = h; path.push([x, z]); }
          blocked += walk(path);
        }
        out.pools.push({ id, k: p.k, rays, mono, jump, blocked, level: p.level, depth: p.level - T.heightAt(p.x, p.z), water: T.waterAt(p.x, p.z, T.heightAt(p.x, p.z), T.coastDist(p.x, p.z)), wl: T.waterLevelAt(p.x, p.z) });
      }
      // downstream from the last pool to 80 m on: continuous, walkable
      const last = f.pools[f.pools.length - 1], pts = []; let jump = 0, prev = null;
      for (let u = last.u; u <= last.u + 80; u += 1) { const [x, z] = S.sceneryWorld(f, u, 0), h = T.heightAt(x, z); if (prev != null && Math.abs(h - prev) > .8) jump++; prev = h; pts.push([x, z]); }
      out[id + 'Downstream'] = { jump, blocked: walk(pts) };
      // the cliff itself is steep (nobody climbs the face)
      const s0 = f.steps[0], [cx, cz] = S.sceneryWorld(f, s0.u, 0), [dx, dz] = S.sceneryWorld(f, s0.u + 2.2, 0);
      out[id + 'Face'] = { rise: (T.heightAt(cx, cz) - T.heightAt(dx, dz)) / Math.hypot(dx - cx, dz - cz), blockedUp: !W.walkable(body, dx, dz, cx, cz) };
      // wings: she can walk round the cliff to the top (a path along v = 40, from the pool side to the shelf)
      const wing = []; for (let u = last.u; u >= f.uStart - 20; u -= 1) wing.push(S.sceneryWorld(f, u, 40)); out[id + 'Wing'] = walk(wing);
      // water: shelf stream yes, 60 m off no
      const [sx, sz] = S.sceneryWorld(f, -12, 0), [ox, oz] = S.sceneryWorld(f, -12, 40);
      out[id + 'Stream'] = [T.waterAt(sx, sz, T.heightAt(sx, sz), 99) != null, T.waterAt(ox, oz, T.heightAt(ox, oz), 99) == null];
    }
    // the olive hill: up each ramp from the foot to the summit
    const oh = F('olivehill'); out.hill = [];
    for (const a of oh.ramps) { const pts = []; for (let d = oh.RR * 1.1; d >= 0; d -= 1) pts.push([oh.x + Math.cos(a) * d, oh.z + Math.sin(a) * d]); out.hill.push({ bad: walk(pts), top: T.heightAt(oh.x, oh.z) - oh.H0 }); }
    // the terraces are real (a straight climb in a non-ramp direction is blocked somewhere)
    { let blocks = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, pts = []; for (let d = oh.RR * 1.1; d >= 0; d -= 1) pts.push([oh.x + Math.cos(a) * d, oh.z + Math.sin(a) * d]); blocks += walk(pts) > 0 ? 1 : 0; } out.hillTerraced = blocks; }
    // the gorge: the deck is a deck, and she can cross by it; the chasm is deep
    const gg = F('kallithea'), Lb = gg.hw + gg.wall + 2.4; out.gorge = { deep: 0, deck: [], cross: 0 };
    { const [cx, cz] = S.sceneryWorld(gg, 0, 0); out.gorge.deep = T.heightAt(gg.x + gg.f1 || cx, cz) ; out.gorge.floor = T.heightAt(cx, cz); out.gorge.rim = gg.rim(0); out.gorge.water = T.waterAt(cx, cz, T.heightAt(cx, cz), 99) != null; }
    { const pts = []; for (let v = -Lb - 4; v <= Lb + 4; v += .5) { const [x, z] = S.sceneryWorld(gg, 0, v); pts.push([x, z]); out.gorge.deck.push(T.deckAt(x, z) != null); } out.gorge.cross = walk(pts); out.gorge.deckN = out.gorge.deck.filter(Boolean).length; out.gorge.ground = W.ground(...S.sceneryWorld(gg, 0, 0)); }
    // water that should not be: none on the hill, none in the dry spots
    out.dry = [['olivehill', 0, 0], ['aqueduct', 0, 0], ['giantplane', 0, 0], ['grotto', 0, 0]].map(([id]) => { const f = F(id); return T.waterAt(f.x, f.z, T.heightAt(f.x, f.z), T.coastDist(f.x, f.z)) == null; });
    const hs = F('hotspring'); out.spring = { wet: T.waterAt(hs.x, hs.z, T.heightAt(hs.x, hs.z), 99) === hs.level, dryOutside: T.waterAt(hs.x + 30, hs.z, T.heightAt(hs.x + 30, hs.z), 99) == null };
    const ss = F('seastack'); out.stack = { top: T.heightAt(ss.x, ss.z), shallow: T.heightAt(ss.x + 14, ss.z) < 0, archLand: T.heightAt(ss.arch.x, ss.arch.z) > 0 && T.coastDist(ss.arch.x, ss.arch.z) > 0 };
    return out;
  });
  for (const p of G.pools) {
    ok(`${mode}: ${p.id} pool ${p.k}: bed rises to the rim in every direction (${p.rays} rays), no jumps`, p.mono === 0 && p.jump === 0, p);
    ok(`${mode}: ${p.id} pool ${p.k}: she can walk out in every direction (${p.rays} rays)`, p.blocked === 0, p.blocked);
    ok(`${mode}: ${p.id} pool ${p.k}: holds water (waterAt = waterLevelAt = its level), ${p.depth.toFixed(2)} m deep`, p.water === p.level && Math.abs(p.wl - p.level) < 1e-6 && p.depth > .9 && p.depth < 3.2);
  }
  for (const id of ['templefalls', 'athenscascade']) {
    ok(`${mode}: ${id}: ground below the last pool continuous and walkable`, G[id + 'Downstream'].jump === 0 && G[id + 'Downstream'].blocked === 0, G[id + 'Downstream']);
    ok(`${mode}: ${id}: the cliff face is steeper than anyone climbs (${G[id + 'Face'].rise.toFixed(2)})`, G[id + 'Face'].rise > 1.4 && G[id + 'Face'].blockedUp, G[id + 'Face']);
    ok(`${mode}: ${id}: she can walk round the cliff (wing at 40 m) to the top`, G[id + 'Wing'] === 0, G[id + 'Wing']);
    ok(`${mode}: ${id}: the shelf stream is water, 40 m beside it is not`, G[id + 'Stream'][0] && G[id + 'Stream'][1]);
  }
  ok(`${mode}: olive hill: both ramps climb to the summit (${G.hill.map((h) => h.top.toFixed(1)).join(', ')} m up)`, G.hill.every((h) => h.bad === 0 && h.top > 12), G.hill);
  ok(`${mode}: olive hill: terraces block a straight climb in most directions (${G.hillTerraced}/16)`, G.hillTerraced >= 8);
  ok(`${mode}: gorge: floor ${G.gorge.floor.toFixed(1)} m under a ${G.gorge.rim.toFixed(1)} m rim, a brook in it`, G.gorge.rim - G.gorge.floor > 5 && G.gorge.water);
  ok(`${mode}: gorge: rope bridge is a deck (${G.gorge.deckN} samples) she walks across in one go`, G.gorge.deckN >= 40 && G.gorge.cross === 0 && G.gorge.ground > G.gorge.floor + 4, { n: G.gorge.deckN, cross: G.gorge.cross, ground: G.gorge.ground });
  ok(`${mode}: dry spots hold no water; hot spring holds its own, beside it is dry`, G.dry.every(Boolean) && G.spring.wet && G.spring.dryOutside, [G.dry, G.spring]);
  ok(`${mode}: sea stack stands in the shallows (${G.stack.top.toFixed(1)} m), its arch is on land`, G.stack.top > 8 && G.stack.shallow && G.stack.archLand, G.stack);

  // ---- the chunk worker holds the same land (a chunk's heights vs heightAt), and the features build near and animate cheaply
  const B = await page.evaluate(async () => {
    const T = await import('/js/terrain.js'), g = __g, W = g.world, out = { chunk: [], built: [], cost: {} };
    for (const id of ['templefalls', 'kallithea', 'olivehill']) {
      const f = T.SCENERY.find((q) => q.id === id); await g.teleport(f.x + 8, f.z + 8); await new Promise((r) => setTimeout(r, 1800));
      const ch = W.chunks.chunkAt(f.x, f.z); let worst = 0, n = 0;
      if (ch && ch.H) { const V = 33; for (let k = 0; k < V * V; k += 7) { const i = k % V, j = (k - i) / V, x = ch.x0 + i * 2, z = ch.z0 + j * 2; worst = Math.max(worst, Math.abs(ch.H[k] - T.heightAt(x, z))); n++; } }
      out.chunk.push({ id, n, worst, worker: !!W.chunks.pool?.ok });
    }
    // heightAt costs: 200k calls over the scenery (a falls' ground) against the same without it
    { const { sceneryCtl } = await import('/js/sceneryland.js'), f = T.SCENERY[0], N = 200000; let s = 0;
      const t = (off) => { sceneryCtl.off = off; const t0 = performance.now(); for (let i = 0; i < N; i++) s += T.heightAt(f.x + (i % 400) * .3 - 60, f.z + Math.floor(i / 400) * .2 - 40); sceneryCtl.off = false; return (performance.now() - t0) / N * 1000; };
      t(true); t(false); out.hOn = t(false); out.hOff = t(true); out.sink = s; }
    // the falls near her: built, animated; the cost of a frame's update
    const f = T.SCENERY[0]; await g.teleport(f.x + 14, f.z + 14); await new Promise((r) => setTimeout(r, 2500));
    const wf = g.scenery.features.find((q) => q.id === 'scenery_templefalls'); out.builtFalls = !!wf.built;
    if (wf.built) {
      const b = wf.built, anim = b.root.children[0]; let sprites = 0, meshes = 0; anim.traverse((o) => { if (o.isSprite) sprites++; if (o.isMesh) meshes++; });
      out.parts = { sprites, meshes, tris: (() => { let n = 0; b.root.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); })() };
      for (let i = 0; i < 400; i++) b.update(1 / 60, i / 60); const t0 = performance.now(); for (let i = 0; i < 4000; i++) b.update(1 / 60, i / 60); out.cost.fallsMs = (performance.now() - t0) / 4000;
      const t1 = performance.now(); for (let i = 0; i < 400; i++) { b.update(1 / 60, i / 60); } out.cost.fallsMs2 = (performance.now() - t1) / 400;
      out.visibleNear = anim.visible;
      // far off: she is 600 m away; after the half-second check the animated group hides and update is a no-op
      const p = g.player.pos, keep = [p.x, p.z]; p.x += 600; for (let i = 0; i < 40; i++) b.update(1 / 60, i); out.visibleFar = anim.visible; const t2 = performance.now(); for (let i = 0; i < 4000; i++) b.update(1 / 60, i); out.cost.farMs = (performance.now() - t2) / 4000; p.x = keep[0]; for (let i = 0; i < 40; i++) b.update(1 / 60, i); out.visibleBack = anim.visible;
      // the low tier: no droplets, no second sheet
      const { GFX } = await import('/js/render.js'), tier = GFX.tier; const cnt = () => { let n = 0; wf.built.root.children[0].traverse((o) => { if (o.isSprite) n++; }); return n; }; GFX.tier = 'high'; W.unbuild(wf); W.build(wf); out.highSprites = cnt(); GFX.tier = 'low'; W.unbuild(wf); W.build(wf); out.lowSprites = cnt(); GFX.tier = tier; W.unbuild(wf); W.build(wf);
    }
    // all nine: each is built when she stands at it
    for (const q of T.SCENERY) { await g.teleport(q.x, q.z); W.updateFeatures(q.x, q.z, true); const w = g.scenery.features.find((x) => x.id === 'scenery_' + q.id); out.built.push([q.id, !!w.built, !!w.built?.root?.children.length]); }
    return out;
  });
  ok(`${mode}: the chunks (worker: ${B.chunk[0]?.worker}) carry the same ground as heightAt`, B.chunk.every((c) => c.n > 50 && c.worst < 1e-3), B.chunk);
  ok(`${mode}: heightAt costs ${B.hOn.toFixed(2)} us with the scenery, ${B.hOff.toFixed(2)} us without (over a falls)`, B.hOn < B.hOff * 1.6 + .5, [B.hOn, B.hOff]);
  ok(`${mode}: all nine are built when she stands at them`, B.built.every((b) => b[1] && b[2]), B.built);
  ok(`${mode}: the falls' update costs ${B.cost.fallsMs?.toFixed(4)} ms a frame (${JSON.stringify(B.parts)}), under 0.15`, B.builtFalls && B.cost.fallsMs < .15, B.cost);
  ok(`${mode}: far off the animated group hides (${B.visibleNear} -> ${B.visibleFar} -> ${B.visibleBack}) and idles at ${B.cost.farMs?.toFixed(5)} ms`, B.visibleNear === true && B.visibleFar === false && B.visibleBack === true && B.cost.farMs < .01);
  ok(`${mode}: the low tier has no droplets (${B.lowSprites} sprites against ${B.highSprites} on high)`, B.lowSprites < B.highSprites);
  ok(`${mode}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}
ok('campaign and online: the same features at the same positions', globalThis.list_campaign === globalThis.list_online);
ok('campaign and online: the same ground (hash of what the scenery adds, 9 features)', globalThis.hash_campaign === globalThis.hash_online, [globalThis.hash_campaign, globalThis.hash_online]);
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
