// v31 trees test (headless): the tall and very tall trees, and the Hamadryad Oak (hamadryad.js).
// The game loop is paused while the monster is stepped by hand at a fixed frame time (swiftshader draws about one frame a
// second), so the timings checked here do not depend on the machine's speed.
//   PORT=8973 node tests/trees.mjs [section...]   sections: tall place collide monster lash settle death data
import { chromium } from '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';

const PORT = +(process.env.PORT || 8973), only = process.argv.slice(2);
const want = (s) => !only.length || only.includes(s);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('console.error', m.text().slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&god=1&story=ch1&rain=0&hour=11`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
await page.waitForTimeout(3000);

const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== undefined ? '  ' + JSON.stringify(info) : ''}`); };
const ev = (fn, arg) => page.evaluate(fn, arg);

// ---- in-page harness ----
await ev(async () => {
  const g = __g;
  window.__T = await import('./js/terrain.js'); window.__HDM = await import('./js/hamadryad.js'); window.__E = await import('./js/entities.js');
  g.updaters.push({ fn: () => { if (!window.__keepScene) { g.cutscene = null; g.freeze = false; } return true; } });
  const hits = window.__hits = [];
  const p = g.player, d0 = p.damage.bind(p);
  p.damage = (amt, from, o) => { const e = window.__H.hd(); hits.push({ t: g.time, amt, ph: e?.act ? e.act.kind + '/' + e.act.ph : null, k: e?.act?.k ?? null }); return d0(amt, from, o); };
  window.__H = {
    TALL: /^(grandoak|blackpine|titan|titanfir)2?$/,
    // go somewhere and let the land there load (the loop runs while it loads)
    async go(x, z, ms = 9000) { // (then until the land round her has stopped loading: swiftshader is slow and the machine shared)
      g.paused = false; p.pos.x = x; p.pos.z = z; p.snapGround?.(); await new Promise((r) => setTimeout(r, ms));
      let last = -1, same = 0; for (let i = 0; i < 40 && same < 3; i++) { const n = __H.tall().length + g.world.chunks.chunks.size * 1000; same = n === last ? same + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 1500)); }
    },
    tall() { const out = []; for (const ch of g.world.chunks.chunks.values()) ch.group.traverse((m) => { if (m.isInstancedMesh && __H.TALL.test(m.userData.kind || '')) { const M = new m.matrixWorld.constructor(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); if (M.elements[0] === 0 && M.elements[5] === 0) continue; out.push({ k: m.userData.kind, x: M.elements[12], y: M.elements[13], z: M.elements[14], sy: Math.hypot(M.elements[4], M.elements[5], M.elements[6]), h: (m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox)).max.y }); } } }); return out; },
    hd: () => { let best = null; for (const L of g.hamadryads.live.values()) if (L.o === __H.oak) best = L.e; return best; },
    oak: null,
    // the grand oak nearest V made one of hers, ahead of time (Hamadryads.near)
    force() { __H.oak = g.hamadryads.near(); return __H.oak; },
    put(d, a) { const o = __H.oak; p.pos.x = o.x + Math.sin(a) * d; p.pos.z = o.z + Math.cos(a) * d; p.snapGround?.(); p.hp = p.maxHp; },
    dist() { const o = __H.oak; return Math.hypot(p.pos.x - o.x, p.pos.z - o.z); },
    // fixed-step: the manager and every live Hamadryad (the loop is paused)
    step(sec, h = 1 / 60, until) { g.paused = true; for (let t = 0; t < sec; t += h) { g.time += h; g.hamadryads.update(h); for (const L of [...g.hamadryads.live.values()]) if (!L.e.dead) L.e.update(h); g.proj?.update?.(h); if (until && until(__H.hd())) return true; } return false; },
    st() { const e = __H.hd(); return e ? { state: e.state, asleep: e.asleep, wake: +(e.anim.wake || 0).toFixed(2), level: e.level, hp: Math.round(e.hp), maxHp: Math.round(e.maxHp), bar: e.bar.visible, face: e.rig.face.visible, act: e.act ? e.act.kind + '/' + e.act.ph : null } : null; },
  };
});

// ---- the tall trees: there, tall, and in their biomes ----
if (want('tall')) {
  const spots = [['oak wood', -3470, -3011], ['titan wood', -718, -3218], ['pine wood', -218, -2218]];
  const all = {};
  for (const [name, x, z] of spots) {
    await ev(([x, z]) => __H.go(x, z), [x, z]);
    const r = await ev(() => { const L = __H.tall(), c = {}; for (const q of L) c[q.k.replace(/2$/, '')] = (c[q.k.replace(/2$/, '')] || 0) + 1; return c; });
    for (const [k, n] of Object.entries(r)) all[k] = (all[k] || 0) + n;
    console.log('   ', name, JSON.stringify(r));
  }
  check('tall: grand oaks stand in the oak woods', all.grandoak > 3, all);
  check('tall: very tall titans stand in the old woods', all.titan > 0, all);
  check('tall: black pines and giant firs stand in the pine woods', all.blackpine > 0 && all.titanfir > 0, all);
  const h = await ev(() => { const L = __H.tall(), by = {}; for (const q of L) { const k = q.k.replace(/2$/, ''); by[k] = Math.max(by[k] || 0, q.h * q.sy); } let oak = 0; for (const ch of __g.world.chunks.chunks.values()) ch.group.traverse((m) => { if (m.isInstancedMesh && /^(oak|plane|pine)2?$/.test(m.userData.kind || '')) { m.geometry.computeBoundingBox(); oak = Math.max(oak, m.geometry.boundingBox.max.y); } }); return { ...by, oldTallest: oak }; });
  check('tall: the tall trees clearly top the old trees (x1.5), the very tall ones by far (x2.5)', (h.grandoak || h.blackpine) > h.oldTallest * 1.5 && (h.titan || h.titanfir) > h.oldTallest * 2.5, h);
}

// ---- where they may not stand: towns, roads, water, settlements ----
if (want('place')) {
  const r = await ev(() => {
    const T = __T, bad = [], L = __H.tall();
    for (const q of L) {
      const why = T.roadAt(q.x, q.z) < 4 ? 'road' : T.townGroundAt(q.x, q.z) > 0 ? 'town' : T.paveAt(q.x, q.z) > -2 ? 'pave' : null;
      const ph = T.heightAt(q.x, q.z), wl = T.waterAt(q.x, q.z, ph, T.lastCoast);
      if (why || (wl !== null && ph < wl)) bad.push([q.k, Math.round(q.x), Math.round(q.z), why || 'water']);
      for (const p of Object.values(T.PLACES)) if (p.x != null && /town|city|village|port|polis|sanct|temple/.test(p.kind || '') && Math.hypot(q.x - p.x, q.z - p.z) < (p.r || 40)) bad.push([q.k, Math.round(q.x), Math.round(q.z), 'in ' + p.kind]);
    }
    return { n: L.length, bad: bad.slice(0, 6), nbad: bad.length };
  });
  check('place: no tall tree on a road, paving, town ground, water or in a settlement', r.n > 0 && r.nbad === 0, r);
  await ev(() => __H.go(__g.player.pos.x, __g.player.pos.z, 100));
  const home = await ev(async () => { const P = __T.PLACES.elaia; await __H.go(P.x + 60, P.z + 60, 9000); return { spots: __g.hamadryads.spots().length, lv: Math.round(__g.mdb.regionLevelAt(P.x, P.z)), min: __HDM.HD.minRegion }; });
  check('place: no Hamadryad near the starting village (region level under 14)', home.spots === 0 && home.lv < home.min, home);
}

// ---- trunks are solid ----
if (want('collide')) {
  const r = await ev(async () => {
    const g = __g, p = g.player, T = __T;
    await __H.go(-3470, -3011);
    g.paused = true;
    const ctl = (mx, my) => ({ move: { x: mx, y: my }, attack: false, dodge: false, block: false, aim: null, sprint: false, attackHeld: false, attackCancel: false });
    // which way the stick moves her (calibrated in the open)
    const L = __H.tall().filter((q) => /grandoak|titan/.test(q.k)).sort((a, b) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z));
    const out = [];
    for (const q of L.slice(0, 3)) {
      const solid = g.world.chunks.chunks.size && [...g.world.chunks.chunks.values()].flatMap((ch) => ch.colliders || []).find((c) => c.kind && /grandoak|titan/.test(c.kind) && Math.hypot(c.x - q.x, c.z - q.z) < .01);
      // walk at the trunk from 5 m out, straight in, for three seconds
      const a = 2.2; p.pos.set(q.x + Math.sin(a) * 5, 0, q.z + Math.cos(a) * 5); p.snapGround(); p.knock.set(0, 0, 0);
      let best = 99;
      for (let i = 0; i < 180; i++) { const dx = q.x - p.pos.x, dz = q.z - p.pos.z, d = Math.hypot(dx, dz) || 1; p.update(1 / 60, ctl(dx / d, dz / d)); g.time += 1 / 60; best = Math.min(best, Math.hypot(p.pos.x - q.x, p.pos.z - q.z)); }
      out.push({ k: q.k, r: solid ? +solid.r.toFixed(2) : null, closest: +best.toFixed(2) });
    }
    g.paused = false;
    return out;
  });
  check('collide: every tall tree has a trunk collider', r.length && r.every((q) => q.r > .5), r);
  check('collide: walking straight at a trunk stops at its bark', r.length && r.every((q) => q.closest >= q.r * .85), r);
}

// ---- the Hamadryad: asleep, a tall oak; wakes inside its radius; not in a scene ----
if (want('monster') || want('lash') || want('settle') || want('death')) {
  const o = await ev(async () => { await __H.go(-747, -3276, 10000); const o = __H.force(); __H.put(30, 0); __H.step(1); return { x: o.x, z: o.z, s: o.s, live: __g.hamadryads.live.size }; });
  console.log('    oak', JSON.stringify(o));
}
if (want('monster')) {
  const HD = await ev(() => ({ ...__HDM.HD, name: undefined, info: undefined }));
  await ev(() => { __H.put(15, .5); __H.step(2); });
  let s = await ev(() => ({ ...__H.st(), inst: (() => { const o = __H.oak, M = new __g.R.camera.matrix.constructor(); o.im.getMatrixAt(o.i, M); return M.elements[0] !== 0; })(), rig: __H.hd()?.rig.root.visible }));
  check('monster: at 15 m it is a tall oak of the wood (asleep, no face, no bar, the wood\'s own tree drawn)', s && s.asleep && s.state === 'lurk' && !s.face && !s.bar && s.inst && !s.rig, s);
  await ev((r) => { __H.put(r, .5); __H.step(2); }, HD.wakeR + .6);
  s = await ev(() => ({ ...__H.st(), rig: __H.hd()?.rig.root.visible }));
  check(`monster: just outside its radius (${HD.wakeR + .6} m) it still sleeps (the rig, the same tree, has taken the oak's place)`, s && s.asleep && s.rig, s);
  await ev(() => { window.__keepScene = true; __g.cutscene = true; __H.put(5, .5); __H.step(2, 1 / 60); });
  s = await ev(() => __H.st());
  check('monster: never wakes during a scene', s && s.asleep, s);
  await ev(() => { __g.cutscene = null; window.__keepScene = false; __g.townPeace = true; __H.step(1.5); });
  s = await ev(() => __H.st());
  check('monster: never wakes in a town\'s peace', s && s.asleep, s);
  await ev(() => { __g.townPeace = false; });
  await ev((r) => { __H.put(r, .5); __H.step(.5); }, HD.wakeR - 1.2);
  s = await ev(() => __H.st());
  check('monster: inside its radius it wakes (the face opens, the bar shows)', s && !s.asleep && (s.state === 'wake' || s.state === 'chase' || s.state === 'windup') && s.bar, s);
  await ev(() => __H.step(1.6));
  s = await ev(() => __H.st());
  check('monster: awake: face open, glowing eyes, limbs bare', s && s.wake > .95 && s.face && (await ev(() => __H.hd().rig.arms.every((R) => R.leaves.every((m) => !m.visible)))), s);
  check('monster: level 32 (the game\'s own scaling)', s && s.level === 32 && s.maxHp > 1000, s);
  const rooted = await ev(() => { const e = __H.hd(); __H.step(4); return Math.hypot(e.pos.x - __H.oak.x, e.pos.z - __H.oak.z); });
  check('monster: rooted (never walks)', rooted < .01, rooted);
}

// ---- the lash: painted first, it hurts only when the limb comes down ----
if (want('lash')) {
  const r = await ev(() => {
    const g = __g; __hits.length = 0;
    __H.put(6.4, .5); if (__H.hd().asleep) __H.step(2.2);
    const out = { lashes: [], dodged: null };
    // three blows taken standing in the lane
    // (the sweep is picked 40% of the time at this range, so a lash can take a few rounds to come: wait up to 30 s for one)
    for (let n = 0; n < 12 && out.lashes.length < 3; n++) {
      const ok = __H.step(30, 1 / 60, (e) => e?.act?.kind === 'lash' && e.act.ph === 'wind');
      if (!ok) break;
      const h0 = __hits.length, tele = !!__H.hd().act.tele;
      __H.step(3, 1 / 60, (e) => !e.act);
      const hs = __hits.slice(h0);
      out.lashes.push({ tele, hits: hs.map((q) => [q.ph, q.k == null ? null : +q.k.toFixed(2), Math.round(q.amt)]) });
      __H.put(6.4, .5);
    }
    // one dodged: she steps out of the lane during the wind-up
    for (let n = 0; n < 12; n++) {
      if (!__H.step(30, 1 / 60, (e) => e?.act?.kind === 'lash' && e.act.ph === 'wind' && e.act.k > .6)) break;
      const e = __H.hd(), a = e.act.a + Math.PI / 2, h0 = __hits.length;
      g.player.pos.x = e.pos.x + Math.sin(e.act.a) * 4 + Math.sin(a) * 4; g.player.pos.z = e.pos.z + Math.cos(e.act.a) * 4 + Math.cos(a) * 4; g.player.snapGround();
      __H.step(3, 1 / 60, (e) => !e.act);
      out.dodged = __hits.slice(h0).length; break;
    }
    return out;
  });
  const L = r.lashes, landed = L.filter((q) => q.hits.length);
  check('lash: every lash is painted on the ground before it falls', L.length >= 2 && L.every((q) => q.tele), L);
  check('lash: standing in the lane, the blow lands (once per lash)', landed.length >= 2 && landed.every((q) => q.hits.length === 1), L);
  check('lash: it lands only when the limb comes down (strike, k >= .62), never in the wind-up', landed.every((q) => q.hits.every((h) => h[0] === 'lash/strike' && h[1] >= .62)), L);
  check('lash: stepping out of the lane in time takes no blow', r.dodged === 0, r.dodged);
}

// ---- it settles back when she leaves ----
if (want('settle')) {
  const r = await ev(() => {
    __H.put(6, .5); if (__H.hd().asleep) __H.step(2.5);
    const e = __H.hd(); e.hp = e.maxHp * .5;
    const awake = !e.asleep;
    __H.put(25, .5); __H.step(10);
    return { awake, ...__H.st() };
  });
  check('settle: she walks away, it settles back into a tree (asleep, wounds closed, face shut)', r.awake && r.asleep && r.state === 'lurk' && r.hp === r.maxHp && !r.face && !r.bar, r);
}

// ---- killed: a dead grey oak until it wakes again ----
if (want('death')) {
  const r = await ev(() => {
    const g = __g, HD = __HDM.HD;
    __H.put(6, .5); if (__H.hd().asleep) __H.step(2.5);
    const e = __H.hd(), k = e.hdKey, exp0 = g.hero.exp, lv0 = g.hero.level, n0 = g.loot?.length || 0;
    for (let i = 0; i < 20 && !e.dead; i++) e.damage(1e8, g.player.pos.clone(), {});
    __H.step(1);
    const out = { died: e.dead, deadTree: g.hamadryads.dead.has(k), until: Math.round((g.flags[k] || 0) - g.time), live: !!__H.hd() };
    __H.step(30); __H.put(5, .5); __H.step(3);
    out.stillDead = g.hamadryads.dead.has(k) && !__H.hd();
    // time passes; she is far off; it stands up again (asleep) when she comes back
    __H.put(60, .5); g.time += HD.respawn + 5; __H.step(1);
    out.cleared = !g.hamadryads.dead.has(k);
    __H.put(30, .5); __H.step(1);
    const e2 = __H.hd(); out.back = !!e2 && e2 !== e && e2.asleep && e2.hp === e2.maxHp;
    return out;
  });
  check('death: killed, it becomes a dead grey oak (not removed)', r.died && r.deadTree && !r.live, r);
  check('death: it stays dead (even with her beside it) until its respawn time', r.stillDead && r.until > 800, r);
  check('death: after the respawn time it is a living oak again, asleep', r.cleared && r.back, r);
}

// ---- its records: monster catalog, drops, trophy, codex ----
if (want('data')) {
  const r = await ev(async () => {
    const g = __g, B = await import('./js/bestiary.js'), W = await import('./js/weapons.js'), M = g.mdb.META?.hamadryad || null, T = __E.ETYPES.hamadryad;
    return { meta: !!M, drops: M ? M.drops.map((d) => d[0] || d.id || d) : null, sig: !!W.ITEMS.sig_hamadryad, best: !!B.BESTIARY.hamadryad, name: B.BESTIARY.hamadryad?.name, make: typeof T?.make === 'function', range: M?.levelRange, he: T?.name?.he, en: T?.name?.en };
  });
  check('data: in the monster catalog (META) with drops, a trophy and a codex entry with a portrait model', r.meta && r.drops?.length >= 3 && r.sig && r.best && r.make, r);
  check('data: named in Hebrew and English, level 32', r.he && r.en && r.range?.[0] === 32, r);
}

await ev(() => { __g.paused = false; });
const pass = results.filter((q) => q.ok).length;
console.log(`TREES ${pass}/${results.length} PASS`);
console.log('ERRORS', errors.length);
await browser.close();
process.exit(pass === results.length && !errors.length ? 0 : 1);
