// shops95 (Roy: "shrink all shops by about 20%, it looks really dumb; the shop logos flicker, fix that; shops should have defined places
// so you don't have to search for them, and it's clear where each one is; maybe change the shop's look so it's clearer which shop sells
// what"). The real game in headless Chromium:
//   1. row      (campaign) every town and village keeps its trades (weaponsmith, armourer, trader, alchemist: each it has) in one row of
//               booths (lots 'shopBooth') on its square: one facing for the row, booths 5 m apart on one line (a gap left where a street
//               crosses it), in the fixed order left to
//               right as she faces them, the fronts toward the square's middle, the row across the square from the waystone; each
//               trade's seat (S.tradeAt) is its booth's keeper spot; the map marks (g.tradeSpots) stand there and say "shop row"
//   2. reach    for every walled town and four villages, once the town is built round her: the click-to-move planner takes her from the
//               waystone to the front of every booth; each keeper stands in her booth (within .6 m of her spot), clear of every solid
//   3. scale    the shop front (the priest's, by the temple door or the shrine) is 20% smaller than city53's (SHOP_SCALE .8: post 4.3 m
//               over the old 5.4); a booth stands under 4.7 m (its pennant) and 5 m wide with its wares; every kind has its own wares
//   4. signs    no z-fighting: in every booth and the shop front, each painted icon plane stands at least SIGN_GAP (4 cm) clear of every
//               parallel face of the board behind it (no other face within 1 cm of its plane where they overlap), drawn with a polygon
//               offset, one face per plane (not double sided); the booths' boards are fixed (no swinging board)
//   5. looks    each trade's booth has its own awning colour; the booths bake into a few merged meshes (draw calls per booth <= 6)
//   6. online   (online dev start) the artificer joins the row (last; on at most 3 cramped squares she keeps her old place), the order holds
//   7. shots    SHOTS95=<dir>: one city's shop row, and one booth of each trade (default none)
// No page errors in either mode.
//   PORT=9900 node tests/shops95.mjs [row|reach|scale|signs|looks|online|shots]
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ok, tally, serve, browserUp, openGame, sleep, ROOT, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9900);
const SHOTS = process.env.SHOTS95 || '';
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const ev = (page, fn, arg) => page.evaluate(fn, arg);

// in the page: the row of a town, as the test reads it
const KIT = `
  window.__k95 = {
    rows() {
      const g = __g, out = [];
      for (const S of g.poiTowns) {
        if (!S.folk || !S.big) continue; // (a landmark's own keeper: big 0)
        const booths = S.lots.filter((l) => l.type === 'shopBooth'), roles = ['weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter'].filter((r) => S.folk.some((f) => f.role === r));
        const ws = g.waystones?.find?.((w) => w.id === S.id) || null;
        out.push({ id: S.id, walled: !!S.walled, ago: !!S.ago, cx: S.cx, cz: S.cz, roles, booths: booths.map((l) => ({ role: l.args[0], x: l.x, z: l.z, ry: l.ry, rad: l.rad })),
          seats: Object.fromEntries(roles.map((r) => [r, S.tradeAt?.[r] ? { x: S.tradeAt[r].x, z: S.tradeAt[r].z, row: !!S.tradeAt[r].row } : null])),
          marks: (g.tradeSpots?.(S) || []).map((m) => ({ role: m.role, x: m.x, z: m.z, text: m.text?.en || '' })), row: S.shopRow ? Object.keys(S.shopRow) : null,
          ws: S.lots.filter((l) => l.type === 'waystone').map((l) => ({ x: l.x, z: l.z }))[0] || null });
      }
      return out;
    },
  };`;
async function open(mode) {
  const o = await openGame(browser, PORT, { mode, lvl: 40, q: '&hour=11&god=1' });
  await o.page.evaluate(KIT + ';1'); await quiet(o.page);
  return o;
}
const ORDER = ['weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter'];
// the row's own checks (pure, in node): one facing, one line, 5 m apart, the order left to right as she faces the fronts
function rowShape(T) {
  const B = T.booths, bad = [];
  if (B.length !== T.roles.length) bad.push('count ' + B.length + '/' + T.roles.length);
  if (B.map((b) => b.role).join() !== T.roles.join()) bad.push('roles ' + B.map((b) => b.role).join());
  if (!B.length) return bad;
  let gaps = 0; const ry = B[0].ry, fx = Math.sin(ry), fz = Math.cos(ry), rx = fz, rz = -fx; // her right as she faces the fronts
  for (let i = 0; i < B.length; i++) {
    if (Math.abs(B[i].ry - ry) > 1e-6) bad.push('facing ' + i);
    if (i) {
      const dx = B[i].x - B[i - 1].x, dz = B[i].z - B[i - 1].z, along = dx * rx + dz * rz, off = dx * fx + dz * fz;
      const k = Math.round(along / 5); if (k < 1 || k > 4 || Math.abs(along - k * 5) > .01 || Math.abs(off) > .01) bad.push(`step ${i}: ${along.toFixed(2)} / ${off.toFixed(2)}`);
      gaps += k - 1;
    }
  }
  if (gaps > 3) bad.push('gaps ' + gaps);
  const mx = B.reduce((s, b) => s + b.x, 0) / B.length, mz = B.reduce((s, b) => s + b.z, 0) / B.length;
  const toMid = (T.cx - mx) * fx + (T.cz - mz) * fz; if (toMid <= 0) bad.push('fronts away from the square ' + toMid.toFixed(1));
  return bad;
}

if (want('row') || want('reach') || want('scale') || want('signs') || want('looks') || want('shots')) {
  const { page, errors } = await open('campaign');

  let rows = [];
  if (want('row') || want('reach')) {
    rows = await ev(page, () => window.__k95.rows());
    const towns = rows.filter((T) => T.roles.length);
    ok('row: towns and villages found (>= 20, walled >= 10)', towns.length >= 20 && towns.filter((T) => T.walled).length >= 10, { n: towns.length, walled: towns.filter((T) => T.walled).length });
    const noRow = towns.filter((T) => !T.booths.length).map((T) => T.id);
    ok('row: every town and village has its shop row', noRow.length === 0, noRow);
    const shape = towns.map((T) => ({ id: T.id, bad: rowShape(T) })).filter((x) => x.bad.length);
    ok('row: one line, one facing, 5 m apart (a street crossing it: a gap of up to 3 booths), fronts to the square, in the fixed order (weaponsmith, armourer, trader, alchemist)', shape.length === 0, shape.slice(0, 6));
    ok('row: the walled towns have all four trades in the row, the villages the weaponsmith and the alchemist', towns.every((T) => T.booths.map((b) => b.role).join() === (T.walled ? 'weaponsmith,armourer,trader,alchemist' : 'weaponsmith,alchemist') || !T.booths.length), towns.map((T) => T.id + ':' + T.booths.map((b) => b.role[0]).join('')).join(' '));
    const opp = towns.filter((T) => T.booths.length && T.ws).map((T) => {
      const mx = T.booths.reduce((s, b) => s + b.x, 0) / T.booths.length, mz = T.booths.reduce((s, b) => s + b.z, 0) / T.booths.length;
      return { id: T.id, dot: (mx - T.cx) * (T.ws.x - T.cx) + (mz - T.cz) * (T.ws.z - T.cz) };
    });
    const across = opp.filter((o) => o.dot < 0).length;
    ok('row: the row stands across the square from the waystone (>= 70% of towns: where a well, a fountain or a street takes that side, the other side or a turn)', across >= opp.length * .7, { across, of: opp.length, not: opp.filter((o) => o.dot >= 0).map((o) => o.id) });
    const seatBad = [];
    for (const T of towns) for (const b of T.booths) {
      const s = T.seats[b.role], fx = Math.sin(b.ry), fz = Math.cos(b.ry);
      const want0 = { x: b.x - fx * .05, z: b.z - fz * .05 };
      if (!s || !s.row || Math.hypot(s.x - want0.x, s.z - want0.z) > .02) seatBad.push(T.id + ':' + b.role);
    }
    ok('row: every trade of the row keeps shop in her own booth (S.tradeAt)', seatBad.length === 0, seatBad.slice(0, 8));
    const markBad = [];
    for (const T of towns) for (const b of T.booths) { const m = T.marks.find((q) => q.role === b.role), s = T.seats[b.role]; if (!m || Math.hypot(m.x - s.x, m.z - s.z) > .01 || !/shop row/.test(m.text)) markBad.push(T.id + ':' + b.role); }
    ok('row: the map marks of the row stand at the booths and say "shop row"', markBad.length === 0, markBad.slice(0, 8));
  }

  if (want('reach')) {
    const pick = rows.filter((T) => T.booths.length && (T.walled || ['dion', 'hephaistia', 'mykonos', 'tiryns'].includes(T.id)));
    const vill = rows.filter((T) => T.booths.length && !T.walled).slice(0, 4).map((T) => T.id);
    const ids = [...new Set([...pick.filter((T) => T.walled).map((T) => T.id), ...vill])];
    const res = [];
    for (const id of ids) {
      const r = await ev(page, async (id) => {
        const g = __g, P = g.player, S = g.poiTowns.find((s) => s.id === id), W = g.world;
        const B = S.lots.filter((l) => l.type === 'shopBooth'), mx = B.reduce((s, b) => s + b.x, 0) / B.length, mz = B.reduce((s, b) => s + b.z, 0) / B.length;
        P.pos.set(mx + Math.sin(B[0].ry) * 4, 0, mz + Math.cos(B[0].ry) * 4); P.snapGround(); W.preload(mx, mz);
        let t0 = Date.now(); while (Date.now() - t0 < 25000 && !B.every((b) => b.root)) await new Promise((r) => setTimeout(r, 200));
        t0 = Date.now(); while (Date.now() - t0 < 40000 && !B.every((b) => [...g.villagers.values()].some((n) => n.place === id && n.role === b.args[0]))) await new Promise((r) => setTimeout(r, 250));
        await new Promise((r) => setTimeout(r, 1500));
        const built = B.every((b) => b.root);
        const CP = await import('/js/clickpath.js'), CM = await import('/js/clickmove.js'), probe = CM.worldProbe(g, P);
        const ws = S.lots.find((l) => l.type === 'waystone'), sx = ws.x + Math.sin(ws.ry) * 2.6, sz = ws.z + Math.cos(ws.ry) * 2.6;
        const reach = [];
        for (const b of B) {
          const fx = Math.sin(b.ry), fz = Math.cos(b.ry), tx = b.x + fx * 2.3, tz = b.z + fz * 2.3, v = CP.validateDest(probe, tx, tz, 1.2);
          let okk = false, why = 'dest'; if (v) { P.pos.set(sx, 0, sz); P.snapGround(); const pl = CP.planPath(probe, sx, sz, v.x, v.z, { MAX_MS: 200, MAX_EXPAND: 30000 }); okk = pl.ok; why = pl.why; }
          reach.push({ role: b.args[0], ok: okk, why, front: v ? +Math.hypot(v.x - tx, v.z - tz).toFixed(2) : null });
        }
        const keep = [];
        for (const b of B) {
          const n = [...g.villagers.values()].find((q) => q.place === id && q.role === b.args[0]), s = S.tradeAt[b.args[0]];
          keep.push({ role: b.args[0], here: !!n, d: n ? +Math.hypot(n.pos.x - s.x, n.pos.z - s.z).toFixed(2) : null, solid: n ? W.collide.blocked(n.pos.x, n.pos.z, .15) : null, sign: n ? !!n.sign : null });
        }
        return { id, built, reach, keep };
      }, id);
      res.push(r);
    }
    ok('reach: the booths were built round her', res.every((r) => r.built), res.filter((r) => !r.built).map((r) => r.id));
    const nr = res.flatMap((r) => r.reach.filter((q) => !q.ok).map((q) => r.id + ':' + q.role + ':' + q.why));
    ok(`reach: from the waystone the planner reaches the front of every booth (${res.length} towns)`, nr.length === 0, nr);
    const kb = res.flatMap((r) => r.keep.filter((q) => !q.here || q.d > .6 || q.solid).map((q) => r.id + ':' + q.role + ':' + JSON.stringify(q)));
    ok('reach: every keeper stands in her booth (within .6 m of her spot), clear of every solid', kb.length === 0, kb.slice(0, 6));
    ok('reach: the row keepers carry no separate swinging shop front (the booth wears the board)', res.every((r) => r.keep.every((q) => q.sign === false)), res.flatMap((r) => r.keep.filter((q) => q.sign).map((q) => r.id + ':' + q.role)));
  }

  if (want('scale') || want('signs') || want('looks')) {
    const r = await ev(page, async () => {
      const THREE = await import('/js/three.module.min.js'), CK = await import('/js/citykit.js');
      const tex = new THREE.CanvasTexture(document.createElement('canvas'));
      const out = { kinds: {}, front: null };
      // the faces of a built object, in its own space: [normal, plane d, bounds] per triangle; icon planes apart
      const faces = (root) => {
        root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), icons = [], rest = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
        let draws = 0, iconMats = [];
        root.traverse((m) => {
          if (!m.isMesh) return; draws++;
          const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), G = m.geometry, P = G.attributes.position, I = G.index, cnt = I ? I.count : P.count;
          const isIcon = !!m.material.map; if (isIcon) iconMats.push({ off: m.material.polygonOffset && m.material.polygonOffsetFactor < 0, side: m.material.side });
          for (let i = 0; i < cnt; i += 3) {
            const ia = I ? I.getX(i) : i, ib = I ? I.getX(i + 1) : i + 1, ic = I ? I.getX(i + 2) : i + 2;
            a.fromBufferAttribute(P, ia).applyMatrix4(M); b.fromBufferAttribute(P, ib).applyMatrix4(M); c.fromBufferAttribute(P, ic).applyMatrix4(M);
            n.subVectors(b, a).cross(c.clone().sub(a)); const L = n.length(); if (L < 1e-9) continue; n.divideScalar(L);
            const box = new THREE.Box3().setFromPoints([a, b, c]);
            (isIcon ? icons : rest).push({ n: n.clone(), d: n.dot(a), box, pts: [a.clone(), b.clone(), c.clone()] });
          }
        });
        return { icons, rest, draws, iconMats };
      };
      // the nearest parallel face behind/in front of an icon that overlaps it seen along its normal
      const gap = (F) => {
        let min = Infinity;
        for (const ic of F.icons) for (const f of F.rest) {
          if (Math.abs(ic.n.dot(f.n)) < .999) continue;
          const dist = Math.abs(ic.d - Math.sign(ic.n.dot(f.n)) * f.d);
          // overlap along the plane: the boxes grown a little meet
          const bi = ic.box.clone().expandByScalar(.02), bf = f.box.clone().expandByScalar(.02);
          if (!bi.intersectsBox(bf)) continue;
          min = Math.min(min, dist);
        }
        return min;
      };
      for (const role of ['weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter']) {
        CK.setBoothSign && 0;
        const p = CK.KIT.shopBooth(role), bb = new THREE.Box3().setFromObject(p.root), F = faces(p.root);
        const cols = new Set(); p.root.traverse((m) => { if (m.isMesh && m.geometry.attributes.color && !m.material.map) { const c = m.geometry.attributes.color; for (let i = 0; i < c.count; i += 7) cols.add(c.getX(i).toFixed(3) + c.getY(i).toFixed(3) + c.getZ(i).toFixed(3)); } });
        out.kinds[role] = { h: +(bb.max.y - bb.min.y).toFixed(2), w: +(bb.max.x - bb.min.x).toFixed(2), d: +(bb.max.z - bb.min.z).toFixed(2), icons: F.icons.length, gap: +gap(F).toFixed(3), draws: F.draws, mats: F.iconMats, cols: [...cols].sort().join('|'), colliders: p.colliders.length };
      }
      const g0 = CK.makeShopFront(tex, '#b42a2a', 1), bb = new THREE.Box3().setFromObject(g0), F = faces(g0);
      out.front = { scale: g0.scale.x, h: +(bb.max.y - bb.min.y).toFixed(2), icons: F.icons.length, gap: +gap(F).toFixed(3), mats: F.iconMats };
      out.SIGN_GAP = CK.SIGN_GAP; out.SHOP_SCALE = CK.SHOP_SCALE;
      // the awnings' own colours (the first stripe of each booth's roof)
      out.awn = {}; for (const role of Object.keys(out.kinds)) out.awn[role] = CK.KIT.shopBooth(role).root.children.length;
      return out;
    });
    if (want('scale')) {
      ok('scale: the shop front is built at 80% (SHOP_SCALE .8)', r.SHOP_SCALE === .8 && r.front.scale === .8, r.front);
      ok('scale: the shop front stands 20% lower than city53\'s (post + pennant 5.6 m -> about 4.5 m)', r.front.h > 4.2 && r.front.h < 4.8, r.front.h);
      ok('scale: every booth under 4.7 m high and 5 m wide with its wares', Object.values(r.kinds).every((k) => k.h < 4.7 && k.w <= 4.85), r.kinds);
      ok('scale: every booth has its colliders (posts, counter, wares)', Object.values(r.kinds).every((k) => k.colliders >= 7), Object.fromEntries(Object.entries(r.kinds).map(([k, v]) => [k, v.colliders])));
    }
    if (want('signs')) {
      ok('signs: every booth has its icon on both faces of its board', Object.values(r.kinds).every((k) => k.icons === 4), Object.fromEntries(Object.entries(r.kinds).map(([k, v]) => [k, v.icons])));
      ok(`signs: no z-fighting: every booth's icon stands >= ${r.SIGN_GAP} m clear of every parallel face it overlaps`, Object.values(r.kinds).every((k) => k.gap >= r.SIGN_GAP - 1e-3), Object.fromEntries(Object.entries(r.kinds).map(([k, v]) => [k, v.gap])));
      ok('signs: the shop front\'s icon too (city53 painted it right on the board: 0 m)', r.front.gap >= r.SIGN_GAP * r.SHOP_SCALE - 1e-3, r.front);
      ok('signs: the icons draw with a polygon offset, one face per plane', [...Object.values(r.kinds).flatMap((k) => k.mats), ...r.front.mats].every((m) => m.off && m.side === 0), r.front.mats);
    }
    if (want('looks')) {
      ok('looks: each trade\'s booth has its own wares (a different set of colours)', new Set(Object.values(r.kinds).map((k) => k.cols)).size === 5, Object.fromEntries(Object.entries(r.kinds).map(([k, v]) => [k, v.cols.split('|').length])));
      ok('looks: a booth bakes into a few merged meshes (<= 6 draws)', Object.values(r.kinds).every((k) => k.draws <= 6), Object.fromEntries(Object.entries(r.kinds).map(([k, v]) => [k, v.draws])));
    }
  }

  if (want('shots') && SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    const snap = async (name) => { await page.screenshot({ path: path.join(SHOTS, name) }); console.log('      shot', name); };
    const look = (o) => ev(page, async (o) => {
      const g = __g, P = g.player, S = g.poiTowns.find((s) => s.id === o.id), B = S.lots.filter((l) => l.type === 'shopBooth');
      const b = o.role ? B.find((l) => l.args[0] === o.role) : null, mx = b ? b.x : B.reduce((s, q) => s + q.x, 0) / B.length, mz = b ? b.z : B.reduce((s, q) => s + q.z, 0) / B.length, ry = B[0].ry;
      const fx = Math.sin(ry), fz = Math.cos(ry);
      P.pos.set(mx + fx * (o.d || 5) + fz * 3.2, 0, mz + fz * (o.d || 5) - fx * 3.2); P.snapGround(); P.facing = ry + Math.PI; g.world.preload(mx, mz);
      let t0 = Date.now(); while (Date.now() - t0 < 25000 && !B.every((q) => q.root)) await new Promise((r) => setTimeout(r, 200));
      g.cam.yaw = g.cam.yawCur = ry + (o.yaw || 0); g.cam.pitch = o.pitch ?? .62; g.cam.zoom = o.zoom ?? .55; g.world.sky.hour = 11;
      await new Promise((r) => setTimeout(r, 6500)); // (the town's name card fades)
    }, o);
    for (const role of ['weaponsmith', 'armourer', 'trader', 'alchemist']) { await look({ id: 'korinthos', role, zoom: .5, d: 3, yaw: -.45 }); await snap('booth_' + role + '.png'); }
    await look({ id: 'korinthos', zoom: .8, d: 7, pitch: .62 }); await snap('row_korinthos.png');
  }
  ok('page: no errors (campaign)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}

if (want('online') || (want('shots') && SHOTS)) {
  const { page, errors } = await open('online');
  await page.evaluate(KIT + ';1');
  const rows = await ev(page, () => window.__k95.rows());
  const towns = rows.filter((T) => T.roles.length);
  const noArt = towns.filter((T) => T.booths.length && T.booths[T.booths.length - 1].role !== 'crafter');
  ok('online: every town and village has its row, the artificer last', towns.every((T) => T.booths.length) && noArt.length <= 3, { none: towns.filter((T) => !T.booths.length).map((T) => T.id), noArt: noArt.map((T) => T.id) });
  ok('online: where a cramped square has no room for her booth, the artificer keeps her old place (seated, not in the row)', noArt.every((T) => T.seats.crafter && !T.seats.crafter.row), noArt.map((T) => [T.id, T.seats.crafter]));
  for (const T of noArt) T.roles = T.roles.filter((r) => r !== 'crafter');
  const shape = towns.map((T) => ({ id: T.id, bad: rowShape(T) })).filter((x) => x.bad.length);
  ok('online: the rows keep their shape and order', shape.length === 0, shape.slice(0, 6));
  if (want('shots') && SHOTS) {
    await ev(page, async () => {
      const g = __g, P = g.player, S = g.poiTowns.find((s) => s.id === 'korinthos'), b = S.lots.find((l) => l.type === 'shopBooth' && l.args[0] === 'crafter'), fx = Math.sin(b.ry), fz = Math.cos(b.ry);
      P.pos.set(b.x + fx * 3 + fz * 3.2, 0, b.z + fz * 3 - fx * 3.2); P.snapGround(); g.world.preload(b.x, b.z);
      let t0 = Date.now(); while (Date.now() - t0 < 25000 && !b.root) await new Promise((r) => setTimeout(r, 200));
      g.cam.yaw = g.cam.yawCur = b.ry - .45; g.cam.pitch = .62; g.cam.zoom = .5; await new Promise((r) => setTimeout(r, 6500));
    });
    await page.screenshot({ path: path.join(SHOTS, 'booth_crafter.png') }); console.log('      shot booth_crafter.png');
  }
  ok('page: no errors (online)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close?.();
process.exit(fail ? 1 : 0);
