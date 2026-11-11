// Roy 11.11 (stuck87): "There are areas in cities, e.g. near bridges and such, that make the character get stuck. Not forever,
// but stuck-like, you can't pass ... the openings (gates) that face a river ... currently it's blocked". A sweep that WALKS her
// (Player.update with a held stick, frame by frame at 60 fps: the real walk, Movement V2, World.step, the colliders, the
// decks, the slope rule and the water) through every walled town, the same map in the campaign and in BETA ONLINE:
//   streets   every paved street, ring, lane and road through town, end to end, both ways (the stick steered at a point
//             1.2 m ahead on the street, as a player steers); a street is cut 3 m short of water and of a bridge deck it
//             crosses at a slant (the bridge is walked on its own axis below)
//   gates     every gatehouse (road gates, the gates80 exits) from 14 m inside to 30 m out and back (sea gates 16 m), on
//             its axis and 1.2 m to either side; a water gate with landings (args[2] === 2) from the dry bank to its
//             inner landing, through, to its outer landing and back to the bank; a grated water gate is skipped
//   bridges   every stone bridge in town (over the canals) and every road bridge within 500 m of a town, end to end, both
//             ways, on the deck's middle and 1 m in from either parapet, from 6 m before to 6 m past it
// A HOLD-UP is any half second in which she, pushed forward, gains under a third of her walking pace along the way. She
// then side-steps as a player would (short and longer steps to either side, then on along the way); if that gets her
// 1.5 m on it is a DETOUR, else she is "stuck" (or "jitter") and is put 1.5 m on. "pushed off" is a walk that left the
// way by more than its half width + 2.5 m, "water" one that ended up swimming. A SNAG (a failure) is every hold-up but a
// detour round a visible collider (a lamp post, planter, statue, fountain); detours are listed. Each one is diagnosed
// where it happened: the colliders touching her (box/circle, size, the lot they belong to), the ground and deck heights
// at her and 0.3 m ahead (a step > 0.45 m off a deck, a slope over the climb rule, a seam), the water ahead.
//   PORT=9660 [TOWNS=athenai,elaia] node tests/stuck87.mjs [campaign|online] [--report] [--nobridges] [--json=<file>]
// Prints one line per snag and per check, "STUCK87: n passed, m failed"; exits 1 on a failure.
import { writeFile } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9660);
const args = process.argv.slice(2), report = args.includes('--report'), noBridges = args.includes('--nobridges');
const jsonOut = (args.find((a) => a.startsWith('--json=')) || '').slice(7) || null;
const modes = args.filter((a) => !a.startsWith('--'));
const want = (k) => !modes.length || modes.includes(k);
const only = (process.env.TOWNS || '').split(',').filter(Boolean);

// the in-page walker (window.__SK)
async function harness(page) {
  await page.evaluate(async () => {
    const g = __g, W = g.world, P = g.player, T = await import('/js/terrain.js');
    if (g.spawner) g.spawner.update = () => {};
    for (const e of g.enemies || []) { e.dead = true; if (e.rig?.root) e.rig.root.visible = false; } g.enemies.length = 0;
    g.godmode = true; g.paused = true; g.cutscene = null;
    const ctl = (x, y) => ({ move: { x, y }, attack: false, dodge: false, block: false, aim: null, sprint: false, attackHeld: false, attackCancel: false });
    const lots = () => { const a = []; for (const S of g.poiTowns) for (const l of S.lots) a.push(l); for (const S of g.poiTowns) for (const l of S.high || []) a.push(l); return a; };
    let LOTS = null;
    const ownerOf = (x, z) => { LOTS ||= lots(); let best = null, bd = 14; for (const l of LOTS) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l; } } return best ? `${best.type}@${Math.round(best.x)},${Math.round(best.z)}` : '-'; };
    // the colliders within m of her rim
    const touching = (x, z, r, m = .2) => {
      const out = [], seen = new Set();
      for (let i = Math.floor((x - 3) / 8); i <= Math.floor((x + 3) / 8); i++) for (let j = Math.floor((z - 3) / 8); j <= Math.floor((z + 3) / 8); j++) {
        for (const c of W.collide.map.get((i + 4096) * 8192 + (j + 4096)) || []) {
          if (c.off || seen.has(c)) continue; seen.add(c);
          let d;
          if (c.type === 'box') { const dx = x - c.x, dz = z - c.z, lx = dx * c.c + dz * c.s, lz = -dx * c.s + dz * c.c; d = Math.hypot(Math.max(0, Math.abs(lx) - c.hw), Math.max(0, Math.abs(lz) - c.hd)); }
          else d = Math.max(0, Math.hypot(x - c.x, z - c.z) - c.r);
          if (d < r + m) out.push(c.type === 'box' ? `box ${(c.hw * 2).toFixed(1)}x${(c.hd * 2).toFixed(1)} ${ownerOf(c.x, c.z)}` : `circle r${c.r.toFixed(2)} ${ownerOf(c.x, c.z)}`);
        }
      }
      return out;
    };
    const r2 = (v) => Math.round(v * 100) / 100;
    const diag = (x, z, ux, uz) => {
      const h0 = W.ground(x, z), D0 = T.deckAt(x, z), s0 = T.deckAt.step, out = { at: [Math.round(x * 10) / 10, Math.round(z * 10) / 10], col: touching(x, z, P.radius) };
      out.ahead = [.15, .3, .6].map((d) => { const ax = x + ux * d, az = z + uz * d, h = W.ground(ax, az), dk = T.deckAt(ax, az), st = T.deckAt.step; return { d, dh: r2(h - h0), deck: dk == null ? null : r2(dk), step: st, ter: r2(W.chunks.ground(ax, az)), wet: r2(W.depthAt(ax, az)), walk: W.walkable(P, x, z, ax, az) }; });
      out.here = { h: r2(h0), deck: D0 == null ? null : r2(D0), step: s0, ter: r2(W.chunks.ground(x, z)), wet: r2(W.depthAt(x, z)) };
      const A = out.ahead[1];
      out.cause = !A.walk ? (A.wet > .95 ? 'water ahead' : (A.deck != null || out.here.deck != null) ? `deck/ramp height step ${A.dh} m` : `terrain step/slope ${A.dh} m over .3 m`)
        : out.col.length ? 'collider: ' + out.col[0] : 'no collider, walkable ahead: ' + (out.ahead.some((a) => !a.walk) ? 'step further on' : 'unknown (jitter?)');
      return out;
    };
    // walk the polyline pts (and w: its half width allowance); returns {len, snags:[...], res}
    const walk = (pts, o = {}) => {
      const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const tot = L.at(-1); if (tot < 1) return { len: 0, snags: [], res: 'short' };
      const at = (s) => { s = Math.max(0, Math.min(tot, s)); let i = 1; while (i < L.length - 1 && L[i] < s) i++; const t = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, (pts[i][0] - pts[i - 1][0]) / ((L[i] - L[i - 1]) || 1), (pts[i][1] - pts[i - 1][1]) / ((L[i] - L[i - 1]) || 1)]; };
      // (her progress: the nearest point of the line within 6 m of the last)
      const proj = (x, z, s0) => { let best = s0, bd = Infinity; for (let s = Math.max(0, s0 - 3); s <= Math.min(tot, s0 + 6); s += .1) { const [px, pz] = at(s); const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = s; } } return [best, Math.sqrt(bd)]; };
      const place = (s) => { const [x, z] = at(s); P.pos.set(x, 0, z); W.resolve(P.pos, P.radius); P.snapGround(); P.iceV = null; P._mv2 = null; P.knock?.set(0, 0, 0); P.vel?.set(0, 0, 0); };
      const dt = 1 / 60, sp = P.speed * (P.speedK || 1), win = 30, need = sp * win * dt / 3;
      const snags = []; let s = 0, res = 'ok', hist = [], frames = 0, hops = 0;
      place(o.from || 0); s = proj(P.pos.x, P.pos.z, o.from || 0)[0];
      while (s < tot - .8 && frames < (tot / sp) * 60 * 3 + 600) {
        const [tx, tz] = at(s + 1.2), dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz) || 1;
        const x0 = P.pos.x, z0 = P.pos.z;
        P.update(dt, ctl(dx / d, dz / d)); g.time += dt; frames++;
        let off; [s, off] = proj(P.pos.x, P.pos.z, s);
        hist.push([s, Math.hypot(P.pos.x - x0, P.pos.z - z0)]); if (hist.length > win) hist.shift();
        if (W.depthAt(P.pos.x, P.pos.z) > 1.05 && !o.swim) { const [, , ux, uz] = at(s); snags.push({ kind: 'water', s: r2(s), ...diag(P.pos.x, P.pos.z, ux, uz) }); res = 'water'; break; }
        if (off > (o.w || 2) / 2 + 2.5) { const [, , ux, uz] = at(s); snags.push({ kind: 'pushed off', s: r2(s), off: r2(off), ...diag(P.pos.x, P.pos.z, ux, uz) }); if (++hops > 6) { res = 'gave up'; break; } s += 1.5; place(s); hist = []; continue; }
        if (hist.length === win && hist.at(-1)[0] - hist[0][0] < need) {
          // held up: first as a player would, steering round it (35 and 70 degrees either way, a third of a second each, then
          // back on the way, then longer ones for a big thing such as a fountain), for up to 7 s. Past it that way it is a DETOUR (something in the way she walks round: logged with
          // the time it cost); still held up after that it is a SNAG, and she is put on past it
          const moved = hist.reduce((a, h) => a + h[1], 0), [, , ux, uz] = at(s), d0 = diag(P.pos.x, P.pos.z, ux, uz), s0 = s, f0 = frames;
          let past = false;
          for (const [an, nf] of [[.6, 20], [-.6, 20], [1.2, 20], [-1.2, 20], [1.2, 45], [-1.2, 45], [1.5, 70], [-1.5, 70]]) {
            const c = Math.cos(an), sn = Math.sin(an);
            for (let k = 0; k < nf; k++) { const [, , vx, vz] = at(s); P.update(dt, ctl(vx * c - vz * sn, vz * c + vx * sn)); g.time += dt; frames++; s = proj(P.pos.x, P.pos.z, s)[0]; }
            for (let k = 0; k < 20; k++) { const [qx, qz] = at(s + 1.2), ex = qx - P.pos.x, ez = qz - P.pos.z, el = Math.hypot(ex, ez) || 1; P.update(dt, ctl(ex / el, ez / el)); g.time += dt; frames++; s = proj(P.pos.x, P.pos.z, s)[0]; }
            if (s > s0 + 1.5) { past = true; break; }
          }
          const n = { kind: past ? 'detour' : moved > need * 2 ? 'jitter' : 'stuck', s: r2(s0), lost: r2((frames - f0) * dt + .5), gain: r2(hist.at(-1)[0] - hist[0][0]), moved: r2(moved), ...d0 };
          if (!snags.some((q) => Math.abs(q.s - n.s) < 2.5)) snags.push(n);
          hist = [];
          if (!past) { if (++hops > 6) { res = 'gave up'; break; } let k = 1; do { place(s0 + 1.5 * k); s = proj(P.pos.x, P.pos.z, s0 + 1.5 * k)[0]; } while (s < s0 + 1 && ++k < 6); }
        }
      }
      return { len: r2(tot), snags, res };
    };
    window.__SK = { walk, diag, touching, T };
  });
}

// one town: its streets, gates and bridges
async function sweepTown(page, id) {
  return page.evaluate(async (id) => {
    const g = __g, W = g.world, S = g.poiTowns.find((s) => s.id === id), { walk, T } = window.__SK;
    W.preload(S.cx, S.cz);
    const out = { id, walks: 0, metres: 0, snags: [] };
    const add = (what, r, extra = {}) => { out.walks++; out.metres += r.len; for (const n of r.snags) out.snags.push({ what, ...extra, ...n }); };
    // streets: the paved runs
    for (const [si, st] of (S.streets || []).entries()) {
      const runs = []; let run = null;
      for (let i = 0; i < st.pts.length - 1; i++) { if (st.ok[i]) { (run ||= [st.pts[i]]).push(st.pts[i + 1]); } else if (run) { runs.push(run); run = null; } }
      if (run) runs.push(run);
      const kind = st.road ? 'road' : st.ring ? 'ring street' : st.wallLane ? 'wall lane' : st.lane ? 'lane' : 'street';
      // (a street that crosses a canal where another street's bridge, within 9 m, carries the crossing (poi.js planCanalWorks) is
      // walked up to the water on either side, and one that runs over a bridge up to 3 m from its deck: the bridges are walked on their
      // own below, along their axis, from 6 m before them, as she lines up to cross; a curved street crosses a straight bridge)
      const dry = [];
      for (const r of runs) {
        const D = []; for (let i = 0; i < r.length - 1; i++) { const L = Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]), n = Math.max(1, Math.ceil(L / .5)); for (let k = 0; k < n; k++) D.push([r[i][0] + (r[i + 1][0] - r[i][0]) * k / n, r[i][1] + (r[i + 1][1] - r[i][1]) * k / n]); } D.push(r.at(-1));
        const onBridge = (x, z) => S.lots.some((b) => b.type === 'stoneBridge' && Math.hypot(b.x - x, b.z - z) < b.args[0] / 2 + 4 && T.deckAt(x, z, true) != null);
        const wet = D.map(([x, z]) => (W.waterLevel(x, z) != null && W.depthAt(x, z) > .3) || onBridge(x, z)), bad = D.map((_, i) => wet.slice(Math.max(0, i - 6), i + 7).some(Boolean));
        let cur = []; for (let i = 0; i < D.length; i++) { if (!bad[i]) cur.push(D[i]); else { if (cur.length > 6) dry.push(cur); cur = []; } } if (cur.length > 6) dry.push(cur);
      }
      for (const r of dry) for (const pts of [r, r.slice().reverse()]) add(`${kind} #${si}`, walk(pts, { w: st.w }));
    }
    // gatehouses
    for (const l of S.lots) {
      if (l.type !== 'cityGate') continue;
      const ux = Math.sin(l.ry), uz = Math.cos(l.ry), sg = ((l.x - S.cx) * ux + (l.z - S.cz) * uz) > 0 ? 1 : -1, ox = ux * sg, oz = uz * sg, lx = -oz, lz = ox;
      const wet = W.depthAt(l.x, l.z) > .5, sea = S.gates.some((q) => q.sea && Math.hypot(q.x - l.x, q.z - l.z) < 3), kind = wet ? 'water gate' : l.exit ? 'new gate' : sea ? 'sea gate' : S.gates.some((q) => Math.hypot(q.x - l.x, q.z - l.z) < 3) ? 'road gate' : 'gate', far = sea ? 16 : 30; // (a sea gate opens on the harbour's quay: 16 m to its edge)
      if (wet) continue; // (a water gate with its portcullis down into the canal: shut by design, props.js waterGrate)
      if (l.args[2] === 2) { // a bridged water gate (stuck87): from the bank inside onto its inner landing, through, onto the outer landing and off to the bank outside
        const P = (lat, d) => [l.x + ox * d + lx * lat, l.z + oz * d + lz * lat];
        const bank = (d) => { let best = null; for (const sgn of [1, -1]) for (let lat = 5.5; lat <= 9; lat += .5) { const [x, z] = P(sgn * lat, d); if (W.depthAt(x, z) < .05 && Math.abs(W.ground(x, z) - l.y) < 1.2) { if (!best || lat < best[1]) best = [sgn, lat]; break; } } return best ? best[0] * (best[1] + 1.5) : null; };
        const bi = bank(-5), bo = bank(5);
        if (bi == null || bo == null) { out.snags.push({ what: 'bridged water gate', gate: [Math.round(l.x), Math.round(l.z)], kind: 'no bank beside a landing', at: [Math.round(l.x), Math.round(l.z)], cause: 'inside ' + bi + ', outside ' + bo }); continue; }
        const way = [P(bi, -5), P(0, -5), P(0, 5), P(bo, 5)];
        add('bridged water gate', walk(way, { w: 3 }), { gate: [Math.round(l.x), Math.round(l.z)], lat: 0, dir: 'out' });
        add('bridged water gate', walk(way.slice().reverse(), { w: 3 }), { gate: [Math.round(l.x), Math.round(l.z)], lat: 0, dir: 'in' });
        continue;
      }
      for (const lat of [0, -1.2, 1.2]) {
        // (stuck96: a walk in that ends on a planter or a lamp post never arrives; it ends at the thing's near side instead.
        // Elaia's E exit had a planter 14 m in on its axis, in the open, walked round 1.2 m to either side)
        let din = 14; while (din > 8 && window.__SK.touching(l.x - ox * din + lx * lat, l.z - oz * din + lz * lat, g.player.radius, .3).length) din -= .5;
        const a = [l.x - ox * din + lx * lat, l.z - oz * din + lz * lat], b = [l.x + ox * far + lx * lat, l.z + oz * far + lz * lat];
        add(kind, walk([a, b], { w: 3 }), { gate: [Math.round(l.x), Math.round(l.z)], lat, dir: 'out' });
        add(kind, walk([b, a], { w: 3 }), { gate: [Math.round(l.x), Math.round(l.z)], lat, dir: 'in' });
      }
    }
    // canal bridges
    for (const b of S.lots) {
      if (b.type !== 'stoneBridge') continue;
      const L = b.args[0], w = b.args[1], ux = Math.sin(b.ry), uz = Math.cos(b.ry), lx = -uz, lz = ux;
      for (const lat of [0, -(w / 2 - 1), w / 2 - 1]) {
        const a = [b.x - ux * (L / 2 + 6) + lx * lat, b.z - uz * (L / 2 + 6) + lz * lat], c = [b.x + ux * (L / 2 + 6) + lx * lat, b.z + uz * (L / 2 + 6) + lz * lat];
        add('canal bridge', walk([a, c], { w: 2 }), { bridge: [Math.round(b.x), Math.round(b.z)], lat: Math.round(lat * 10) / 10 });
        add('canal bridge', walk([c, a], { w: 2 }), { bridge: [Math.round(b.x), Math.round(b.z)], lat: Math.round(lat * 10) / 10 });
      }
    }
    out.metres = Math.round(out.metres);
    return out;
  }, id);
}
// the road bridges over the rivers (poi.js planRoadBridges) within 500 m of a town
async function sweepRoadBridges(page) {
  return page.evaluate(async () => {
    const g = __g, W = g.world, { walk } = window.__SK, out = { walks: 0, metres: 0, snags: [], n: 0 };
    // (the road bridges are features of their own, 'bridge_<n>', one stone bridge lot each)
    const seen = [];
    for (const f of W.features || []) {
      if (!/^bridge_/.test(f.id)) continue;
      const lot = (f.lots || []).find((l) => l.type === 'stoneBridge') || null; if (!lot) continue;
      if (!g.poiTowns.some((S) => Math.hypot(S.cx - lot.x, S.cz - lot.z) < 500)) continue;
      seen.push(lot);
    }
    for (const b of seen) {
      W.preload(b.x, b.z); out.n++;
      const L = b.args[0], w = b.args[1], ux = Math.sin(b.ry), uz = Math.cos(b.ry), lx = -uz, lz = ux;
      for (const lat of [0, -(w / 2 - 1), w / 2 - 1]) {
        const a = [b.x - ux * (L / 2 + 6) + lx * lat, b.z - uz * (L / 2 + 6) + lz * lat], c = [b.x + ux * (L / 2 + 6) + lx * lat, b.z + uz * (L / 2 + 6) + lz * lat];
        for (const [p, q] of [[a, c], [c, a]]) { const r = walk([p, q], { w: 2 }); out.walks++; out.metres += r.len; for (const n of r.snags) out.snags.push({ what: 'road bridge', bridge: [Math.round(b.x), Math.round(b.z)], lat: Math.round(lat * 10) / 10, ...n }); }
      }
    }
    out.metres = Math.round(out.metres);
    return out;
  });
}

// a SNAG fails the check: stuck, jittering, swimming or pushed off the way, or held up by anything but a collider she can see and walk
// round (a DETOUR round a lamp post, a planter, a fountain: listed, not failed)
const isSnag = (n) => n.kind !== 'detour' || !/^collider: /.test(n.cause);
const line = (tag, n) => `  ${tag} ${n.what}${n.gate ? ' gate ' + n.gate + ' ' + n.dir + ' lat ' + n.lat : ''}${n.bridge ? ' bridge ' + n.bridge + ' lat ' + n.lat : ''}  ${n.kind}${n.lost ? " (" + n.lost + " s)" : ""} at ${n.at}  ${n.cause}${report ? '  ' + JSON.stringify({ here: n.here, ahead: n.ahead, col: n.col }) : ''}`;
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const all = {};
for (const mode of ['campaign', 'online']) {
  if (!want(mode)) continue;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, label: mode });
  await harness(page);
  const ids = (await page.evaluate(() => __g.poiTowns.filter((S) => S.Rw).map((S) => S.id))).filter((id) => !only.length || only.includes(id));
  const res = all[mode] = {};
  let tot = 0;
  for (const id of ids) {
    const t0 = Date.now(), r = await sweepTown(page, id); res[id] = r; tot += r.snags.length;
    console.log(`${mode} ${id}: ${r.walks} walks, ${r.metres} m, ${r.snags.length} snags (${Math.round((Date.now() - t0) / 1000)} s)`);
    for (const n of r.snags) console.log(line(`${mode} ${id}`, n));
    const hard = r.snags.filter(isSnag);
    ok(`${mode}: ${id}: no snag on its streets, gates and bridges (${r.snags.length - hard.length} detours round things in the way)`, !hard.length, hard.length ? hard.length + ' snags' : '');
  }
  if (!noBridges) {
    const r = res.__roadBridges = await sweepRoadBridges(page); tot += r.snags.length;
    console.log(`${mode} road bridges near towns: ${r.n} bridges, ${r.walks} walks, ${r.metres} m, ${r.snags.length} snags`);
    for (const n of r.snags) console.log(line(`${mode}`, n));
    ok(`${mode}: no snag on the road bridges near the towns`, !r.snags.filter(isSnag).length, r.snags.length ? r.snags.length + ' snags' : '');
  }
  console.log(`${mode}: ${tot} held up in all, ${Object.values(res).reduce((a, r) => a + r.snags.filter(isSnag).length, 0)} of them snags`);
  ok(`${mode}: no page errors`, !errors.length, errors.slice(0, 3));
  await ctx.close();
}
if (jsonOut) await writeFile(jsonOut, JSON.stringify(all, null, 1));
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`STUCK87: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
