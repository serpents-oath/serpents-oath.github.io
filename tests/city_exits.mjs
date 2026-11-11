// Roy 28.10: "There are areas in cities that are a bit weird, e.g. in Elaia, the lower part of the city: it looks like
// there's an exit from the city, but in practice you fall into the river and swim under the bridge." An audit of every
// walled town's ways out, walked with her own movement (Player.moveBy: World.step, the colliders, the ground and the
// water), the same map in the campaign and in BETA ONLINE:
//   gates      from 12 m inside every road gate (and sea gate) out along the road for 35 m: never into water, off a drop
//              or stuck against something; and back in from outside
//   water gates  a gatehouse where the wall crosses a canal: never an open arch she swims out through under its floor; a bridged one
//              (stuck87: paved over the canal, a landing before each face) is walked through from landing to landing
//   gaps       every opening in the wall ring (no wall, tower or gate there) walked out from the lane inside the wall:
//              never into water or off a drop
//   streets    no paved street that goes on across a canal (paved on both sides) lacks its bridge there
//   bridges    every stone bridge (the roads' over rivers, the streets' over canals) walked end to end: dry all the way
//   PORT=9861 [TOWNS=elaia,larisa] node tests/city_exits.mjs [campaign|online] [--report]   (a static server serving this folder on PORT)
// Prints one line per check and "CITY EXITS: n passed, m failed"; --report also prints every walk; exits 1 on a failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9861);
const args = process.argv.slice(2), report = args.includes('--report'), modes = args.filter((a) => !a.startsWith('--'));
const want = (k) => !modes.length || modes.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&hour=11&lvl=40&story=ch2&place=elaia${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1000);
  return page;
}

// the audit, in the page: one town at a time (World.preload builds its walls, gates and houses with their colliders)
async function audit(page, id) {
  return page.evaluate(async (id) => {
    const T = await import('/js/terrain.js'), g = __g, W = g.world, P = g.player;
    g.godmode = true;
    const S = g.poiTowns.find((s) => s.id === id), r1 = (v) => Math.round(v * 10) / 10;
    const out = { id, kind: S.p.kind, flags: [], walks: [] };
    const flag = (k, at, info = {}) => out.flags.push({ k, at: at.map(Math.round), ...info });
    W.preload(S.cx, S.cz);
    // walk her from (x0, z0) along (ux, uz) for len metres, her own steps; what became of her
    // along a polyline instead (a road out of a gate): each leg steered at the next point
    const follow = (pts, len) => {
      P.pos.set(pts[0][0], 0, pts[0][1]); W.resolve(P.pos, P.radius); P.snapGround();
      let y0 = P.pos.y, went = 0, res = 'ok', at = null;
      for (let i = 1; i < pts.length && res === 'ok' && went < len; i++) for (let k = 0; k < 120; k++) {
        const dx = pts[i][0] - P.pos.x, dz = pts[i][1] - P.pos.z, d = Math.hypot(dx, dz); if (d < .6) break;
        const ox = P.pos.x, oz = P.pos.z; P.moveBy(dx / d * .4, dz / d * .4);
        const m = Math.hypot(P.pos.x - ox, P.pos.z - oz); went += m;
        const x = P.pos.x, z = P.pos.z, y = W.ground(x, z);
        if (W.depthAt(x, z) > 1.05) { res = 'water'; at = [x, z]; break; }
        if (y0 - y > 2.4) { res = 'fall'; at = [x, z]; break; }
        y0 = y;
        if (k === 119 || m < .05) { res = 'stuck'; at = [x, z]; break; }
      }
      return { res, at: at && at.map(r1), got: r1(went) };
    };
    // the road through gate q: the points from 12 m inside it to len metres out
    const roadOut = (q, len) => {
      let bi = null, bd = 9;
      for (const road of T.roads) road.pts.forEach((p, i) => { const d = Math.hypot(p[0] - q.x, p[1] - q.z); if (d < bd) { bd = d; bi = [road, i]; } });
      if (!bi) return null;
      const [road, i] = bi, P0 = road.pts, dir = Math.hypot(P0[Math.min(P0.length - 1, i + 3)][0] - S.cx, P0[Math.min(P0.length - 1, i + 3)][1] - S.cz) > Math.hypot(P0[Math.max(0, i - 3)][0] - S.cx, P0[Math.max(0, i - 3)][1] - S.cz) ? 1 : -1;
      const pts = []; let j = i, back = 0; while (j - dir >= 0 && j - dir < P0.length && back < 12) { back += Math.hypot(P0[j][0] - P0[j - dir][0], P0[j][1] - P0[j - dir][1]); j -= dir; }
      for (let fwd = -back; j >= 0 && j < P0.length && fwd < len; j += dir) { pts.push(P0[j]); if (j + dir >= 0 && j + dir < P0.length) fwd += Math.hypot(P0[j + dir][0] - P0[j][0], P0[j + dir][1] - P0[j][1]); }
      return pts.length > 1 ? pts : null;
    };
    const walk = (x0, z0, ux, uz, len, o = {}) => {
      P.pos.set(x0, 0, z0); W.resolve(P.pos, P.radius); P.snapGround();
      const sx = P.pos.x, sz = P.pos.z, st = .4, n = Math.ceil(len / st); let y0 = P.pos.y, best = 0, since = 0, res = 'ok', at = null, maxD = 0, under = false;
      for (let i = 0; i < n; i++) {
        P.moveBy(ux * st, uz * st);
        const x = P.pos.x, z = P.pos.z, y = W.ground(x, z), d = W.depthAt(x, z), along = (x - sx) * ux + (z - sz) * uz;
        maxD = Math.max(maxD, d);
        if (d > 1.05 && !o.swim) { const dk = T.deckAt(x, z, true); under = dk != null; res = 'water'; at = [x, z]; break; }
        if (y0 - y > 2.4) { res = 'fall'; at = [x, z]; break; }
        y0 = y;
        if (along > best + .3) { best = along; since = 0; } else if (++since > 14) { res = 'stuck'; at = [x, z]; break; }
        if (Math.abs((x - sx) * -uz + (z - sz) * ux) > (o.side ?? 7)) { res = 'deflected'; at = [x, z]; break; }
      }
      return { res, at: at && at.map(r1), got: r1(best), maxD: r1(maxD), under, from: [r1(sx), r1(sz)] };
    };
    // --- the wall ring's pieces: walls (segments along their local x), towers, gates
    const walls = [], towers = [], gl = [];
    for (const l of S.lots) {
      if (l.type === 'cityWall') { const h = l.args[0] / 2, c = Math.cos(l.ry), s = -Math.sin(l.ry); walls.push([l.x - c * h, l.z - s * h, l.x + c * h, l.z + s * h]); }
      else if (l.type === 'wallTower') towers.push(l);
      else if (l.type === 'cityGate') gl.push(l);
    }
    const segD = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
    const walled = (x, z) => walls.some((w) => segD(x, z, w) < 3.2) || towers.some((q) => Math.hypot(q.x - x, q.z - z) < 4.5) || gl.some((q) => Math.hypot(q.x - x, q.z - z) < 9);
    // --- road gates and the sea gate: out along the road, and back in
    for (const q of S.gates) {
      const rp = !q.sea && roadOut(q, 40);
      if (rp) {
        const a = follow(rp, 52), b = follow(rp.slice().reverse(), 52);
        out.walks.push({ k: 'road out', ...a }, { k: 'road in', ...b });
        if (a.res !== 'ok') flag('the road out of the gate: ' + a.res, a.at || [q.x, q.z], { gate: [Math.round(q.x), Math.round(q.z)] });
        if (b.res !== 'ok') flag('the road in through the gate: ' + b.res, b.at || [q.x, q.z], { gate: [Math.round(q.x), Math.round(q.z)] });
        continue;
      }
      const a = walk(q.x - q.ux * 12, q.z - q.uz * 12, q.ux, q.uz, q.sea ? 30 : 47, { side: 8 });
      out.walks.push({ k: q.sea ? 'sea gate out' : 'gate out', ...a });
      if (a.res !== 'ok') flag('gate out: ' + a.res + (a.under ? ' (under a deck)' : ''), a.at || [q.x, q.z], { gate: [Math.round(q.x), Math.round(q.z)] });
      const b = walk(q.x + q.ux * 24, q.z + q.uz * 24, -q.ux, -q.uz, 36, { side: 8 });
      out.walks.push({ k: q.sea ? 'sea gate in' : 'gate in', ...b });
      if (b.res !== 'ok') flag('gate in: ' + b.res, b.at || [q.x, q.z], { gate: [Math.round(q.x), Math.round(q.z)] });
    }
    // --- gatehouses not on a road: over a canal (a water gate)? open, it looks like a way out and leads into the water
    for (const l of gl) {
      if (S.gates.some((q) => Math.hypot(q.x - l.x, q.z - l.z) < 2)) continue;
      const ux = Math.sin(l.ry), uz = Math.cos(l.ry), sg = ((l.x - S.cx) * ux + (l.z - S.cz) * uz) > 0 ? 1 : -1; // the passage runs along the prop's z
      if (l.args[2] === 2) { // stuck87: a bridged water gate, paved over the canal with a landing before each face: through it from landing to landing
        const a = walk(l.x - ux * sg * 5, l.z - uz * sg * 5, ux * sg, uz * sg, 10, { side: 3 });
        out.walks.push({ k: 'bridged water gate', ...a });
        if (a.res !== 'ok') flag('bridged water gate: ' + a.res, a.at || [l.x, l.z]);
        continue;
      }
      const wet = W.depthAt(l.x, l.z) > .5;
      const a = walk(l.x - ux * sg * 10, l.z - uz * sg * 10, ux * sg, uz * sg, 22, { side: 6, swim: wet });
      const through = a.got > 13.5; // past the gate's outer face (3 m out from its centre)
      out.walks.push({ k: wet ? 'water gate' : 'off-road gate', ...a, wet });
      if (wet && through) flag('water gate: swims out through the arch', [l.x, l.z], { walk: a.res, under: a.under });
      else if (!wet && a.res !== 'ok') flag('off-road gate: ' + a.res, a.at || [l.x, l.z]);
    }
    // --- openings in the wall ring
    let gaps = 0, run = null; const spans = [];
    const N = Math.max(90, Math.round(Math.PI * 2 * S.Rw / 2.5));
    for (let i = 0; i <= N + 1; i++) {
      const a = (i % N) / N * Math.PI * 2, r = S.rwA(a), x = S.cx + Math.cos(a) * r, z = S.cz + Math.sin(a) * r, open = !walled(x, z);
      if (open && i <= N) { (run ||= []).push(a); } else if (run) { spans.push(run); run = null; }
    }
    if (spans.length > 1 && spans[0][0] === 0 && spans[spans.length - 1].at(-1) > Math.PI * 2 - 4 / N * Math.PI) spans[0] = spans.pop().concat(spans[0]); // across angle 0
    for (const sp of spans) {
      const a = sp[Math.floor(sp.length / 2)], r = S.rwA(a), ca = Math.cos(a), sa = Math.sin(a), wide = sp.length * Math.PI * 2 / N * r;
      if (wide < 2.5) continue;
      gaps++;
      const x = S.cx + ca * r, z = S.cz + sa * r, w = walk(S.cx + ca * (r - 6.5), S.cz + sa * (r - 6.5), ca, sa, 32, { side: 8 });
      out.walks.push({ k: 'gap', wide: Math.round(wide), mid: [Math.round(x), Math.round(z)], ...w });
      if (w.res === 'water' || w.res === 'fall') flag('wall gap: ' + w.res + (w.under ? ' (under a deck)' : ''), w.at, { gap: [Math.round(x), Math.round(z)], wide: Math.round(wide) });
    }
    out.gaps = gaps;
    // --- streets that run into a canal with no bridge over it
    if (S.canal) {
      const C = S.canal, bridges = S.lots.filter((l) => l.type === 'stoneBridge');
      for (const st of S.streets || []) {
        if (st.road) continue;
        for (let k = 0; k < st.pts.length - 1; k++) {
          const [ax, az] = st.pts[k], [bx, bz] = st.pts[k + 1];
          let hit = null; for (let i = 0; i < C.pts.length - 1 && !hit; i++) { const A = C.pts[i], B = C.pts[i + 1], rx = bx - ax, rz = bz - az, sx = B[0] - A[0], sz = B[1] - A[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue; const t = ((A[0] - ax) * sz - (A[1] - az) * sx) / den, u = ((A[0] - ax) * rz - (A[1] - az) * rx) / den; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) hit = [ax + rx * t, az + rz * t]; }
          if (!hit || Math.hypot(hit[0] - S.cx, hit[1] - S.cz) > S.Rw - 3) continue;
          const n = st.ok.length, paved = (j) => (st.ring || st.wallLane ? st.ok[((j % n) + n) % n] : j >= 0 && j < n && st.ok[j]); // (a ring closes on itself)
          // a street paved on both sides of the water within two stretches goes on across it; one paved on one side only
          // meets the quay along the canal there (a T-junction, as in any canal town: listed with --report)
          const before = paved(k) || paved(k - 1) || paved(k - 2), after = paved(k) || paved(k + 1) || paved(k + 2);
          if (!before || !after) { if (before || after) out.walks.push({ k: 'street meets the quay', at: hit.map(Math.round) }); continue; }
          if (!bridges.some((b) => Math.hypot(b.x - hit[0], b.z - hit[1]) < 9)) flag('street ends at the canal, no bridge', hit, { street: st.ring ? 'ring' : st.wallLane ? 'wall lane' : st.lane ? 'lane' : 'grid', paved: [-2, -1, 0, 1, 2].map((d) => (paved(k + d) ? 1 : 0)).join(''), bridge: Math.round(Math.min(99, ...bridges.map((b) => Math.hypot(b.x - hit[0], b.z - hit[1])))) });
        }
      }
      // the canal's bridges, end to end
      for (const b of bridges) {
        const L = b.args[0], ux = Math.sin(b.ry), uz = Math.cos(b.ry), w = walk(b.x - ux * (L / 2 + 5), b.z - uz * (L / 2 + 5), ux, uz, L + 10, { side: 3 }); // (and on off its ends: no house across them)
        out.walks.push({ k: 'canal bridge', at0: [Math.round(b.x), Math.round(b.z)], ...w });
        if (w.res !== 'ok') flag('canal bridge: ' + w.res, w.at || [b.x, b.z]);
      }
    }
    return out;
  }, id);
}
// the stone bridges where the roads cross rivers (poi.js planRoadBridges), walked along the road over each
async function roadBridges(page) {
  return page.evaluate(async () => {
    const T = await import('/js/terrain.js'), g = __g, W = g.world, P = g.player, res = [];
    for (const road of T.roads) for (const sp of road.spans || []) {
      const A = road.pts[Math.max(0, sp.a - 1)], B = road.pts[Math.min(road.pts.length - 1, sp.b + 1)];
      W.preload((A[0] + B[0]) / 2, (A[1] + B[1]) / 2);
      // along the road's own points (a span is a few points of the fine road line)
      const pts = road.pts.slice(Math.max(0, sp.a - 1), Math.min(road.pts.length, sp.b + 2));
      P.pos.set(pts[0][0], 0, pts[0][1]); P.snapGround();
      let r = 'ok', at = null;
      for (let i = 1; i < pts.length && r === 'ok'; i++) {
        const [tx, tz] = pts[i];
        for (let k = 0; k < 200; k++) {
          const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz); if (d < .5) break;
          if (!P.moveBy(dx / d * .4, dz / d * .4)) { r = 'stuck'; at = [P.pos.x, P.pos.z]; break; }
          if (W.depthAt(P.pos.x, P.pos.z) > 1.05) { r = 'water'; at = [P.pos.x, P.pos.z]; break; }
        }
      }
      res.push({ at: [Math.round((A[0] + B[0]) / 2), Math.round((A[1] + B[1]) / 2)], res: r, where: at && at.map(Math.round) });
    }
    return res;
  });
}

async function run(tag, q) {
  const page = await boot(q);
  const only = (process.env.TOWNS || '').split(',').filter(Boolean);
  const ids = (await page.evaluate(() => __g.poiTowns.filter((S) => S.Rw).map((S) => S.id))).filter((id) => !only.length || only.includes(id));
  const all = [];
  for (const id of ids) {
    const r = await audit(page, id); all.push(r);
    if (report) { console.log(`--- ${tag} ${id} (${r.kind}) gaps ${r.gaps}`); for (const w of r.walks) console.log('   ', JSON.stringify(w)); }
    ok(`${tag}: ${id}: every way out of the walls leads out on dry ground`, !r.flags.length, r.flags.length ? r.flags : '');
  }
  const br = await roadBridges(page), bad = br.filter((b) => b.res !== 'ok');
  if (report) for (const b of br) console.log('    road bridge', JSON.stringify(b));
  ok(`${tag}: the roads' ${br.length} river bridges are walked across dry`, br.length > 0 && !bad.length, bad.length ? bad : '');
  ok(`${tag}: no page errors`, !page.errors.length, page.errors.slice(0, 3));
  await page.context().close();
  return all;
}

if (want('campaign')) await run('campaign', '');
if (want('online')) await run('online', '&mode=online');
await browser.close();
console.log(`CITY EXITS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
