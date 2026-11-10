// charge65 (Roy 10.11): "Remove the strong (charged) attack online; keep it ONLY for the archer, who cannot move doing it: he
// kneels, draws, looses and stands up. Before a job there is none either. Tell it in the archer's job quest." Checks (entities.js
// Player.canCharge / the kneel, models.js kneelWeight / kneelShot, js/online/kneelshot.js, avatars.js atkDur):
//   gate      online, a held press never winds up a charge for no job (sword), a warrior (sword), a rogue (sword), a mage, nor an
//             archer with a bow who has not learnt the Kneeling Shot; the held press keeps striking instead (more than one blow);
//             g.chargeGate exists online only
//   kneel     an archer who has learnt it: the held press winds up the charge; with the movement keys held she does not move a
//             centimetre (charge and shot), may turn; the rig kneels (hip down to ~.53, r._kneel 1); letting go looses the charged
//             arrow (heavy, x the charge); she rises over the last ~.3 s of the shot and walks again after it
//   roll      a roll breaks the kneel off (charge -1, rolling, moved)
//   remote    the same pose from the synced state alone (a bare rig: st.skill chargeHold; the shot as act 'a' pose 3 with its length)
//   lesson    an archer without it: Atalanta's afterOath starts q_kneel_shot (step 'kneel'), the gate opens for the step; a charged
//             arrow into a training dummy ends the quest and she has it; non-archers get no lesson
//   migrate   a save that already holds the archer job when first bound learns it at once and gets the one-time tip; a jobless
//             save does not
//   campaign  the campaign's charged strike is as before (no gate, a held press charges with a sword)
//   sheet     a frame sheet of the kneel (charge -> shot -> rise) to SHOTS/kneel65_sheet.png
//   errors    no page errors
//   PORT=9705 node tests/kneel65.mjs [online|lesson|migrate|campaign|sheet]
import { serve, browserUp, openGame, quiet, freshServer, ok, tally, ROOT, SHOTS, sleep } from './jobs_testkit.mjs';
import { mkdir } from 'node:fs/promises';
const PORT = +(process.env.PORT || 9705);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), b = await browserUp();
const allErr = [];
const JOB = (j, lvl = 40) => ({ level: lvl, active: j, jobs: { [j]: { level: lvl, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } } });

// the bench on the page: a manual stepper (bow_draw.mjs's), weapons, a dummy
const bench = (page) => page.evaluate(async () => {
  const g = __g, p = g.player, C = await import('/js/catalog.js'), T = await import('/js/three.module.min.js');
  g.paused = true; g.godmode = true; g.storyFight = true;
  const cc = p.cancelCharge; p.cancelCharge = function () { if (window.__hold) return; return cc.call(this); };
  window.__step = (ctl = {}, first = {}) => { g.time = (g.time || 0) + 1 / 60; p.update(1 / 60, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false, dodge: false, ...ctl, ...first }); for (let j = g.updaters.length - 1; j >= 0; j--) if (g.updaters[j].fn(1 / 60) === false) g.updaters.splice(j, 1); };
  window.__arm = (kind) => {
    const H = g.hero;
    if (kind === 'bow') {
      const bow = 'sa_arc_shepherd_bow@40', arrows = g.jobArms.namedId('arc_bronze_arrows'); for (const id of [bow, arrows]) C.resolve(id);
      if (!H.weapons.includes(bow)) H.weapons.push(bow); H.gear.shield = null; p.equip(bow);
      if (!H.gearOwned.includes(arrows)) H.gearOwned.push(arrows); H.wear(arrows); p.wearGear();
    } else { H.bare = false; p.equip('village_blade'); }
    p.cancelAttack(); p.atkCd = 0; p.charge = -1; p.holdT = 0; p.facing = 0;
  };
  // a training dummy 8 m ahead (like jobplaces.js dummyOf: struck -> g.basicHit)
  window.__dummy = () => {
    g.dummies = (g.dummies || []).filter((d) => !d.__t);
    const D = { __t: true, dummy: true, pos: new T.Vector3(p.pos.x, p.pos.y, p.pos.z + 8), radius: .45, T: { height: 2.1, noStagger: true, heavy: true }, level: 1, hp: 1e9, maxHp: 1e9, story: true, mats: [], state: 'idle', facing: 0, knock: new T.Vector3(), addDot() {}, slowBy() {}, alert() {}, hits: [],
      struck(s, extra) { g.basicHit?.(D, s.mul, s.heavy, s.from, extra); }, damage(a, f, o = {}) { D.hits.push({ a, charged: !!o.charged }); return true; } };
    g.dummies.push(D); return true;
  };
  // hold the press n frames (with ctl, e.g. a movement key), then let go and run m frames; what happened
  window.__hold = false;
  window.__press = (n, m, ctl = {}) => {
    const r = { maxCharge: -1, starts: 0, x0: p.pos.x, z0: p.pos.z, moved: 0, kneel: 0, hipMin: 9, hip0: p.rig.hip.position.y, f0: p.facing, rel: null };
    let lastAtk = -1; window.__hold = true;
    __step({ attackHeld: true, ...ctl }, { attack: true });
    for (let i = 0; i < n; i++) {
      __step({ attackHeld: true, ...ctl });
      if (p.atk >= 0 && (lastAtk < 0 || p.atk < lastAtk)) r.starts++; lastAtk = p.atk;
      r.maxCharge = Math.max(r.maxCharge, p.charge);
      if (p.charge >= 0) { if (r.cx == null) { r.cx = p.pos.x; r.cz = p.pos.z; } r.moved = Math.max(r.moved, Math.hypot(p.pos.x - r.cx, p.pos.z - r.cz)); (r.tr ||= []).push([+p.pos.x.toFixed(2), +p.pos.z.toFixed(2), +p.charge.toFixed(2)]); r.kneel = Math.max(r.kneel, p.rig._kneel || 0); r.hipMin = Math.min(r.hipMin, p.rig.hip.position.y); }
    }
    window.__hold = false;
    const charging = p.charge >= 0, rx = p.pos.x, rz = p.pos.z; r.chargeAtRelease = p.charge; r.turned = Math.abs(p.facing - r.f0);
    const seq = [];
    for (let i = 0; i < m; i++) { __step(ctl); seq.push({ atk: +p.atk.toFixed(3), charged: !!p.charged, kneel: +(p.rig._kneel || 0).toFixed(3), hip: +p.rig.hip.position.y.toFixed(3), d: +Math.hypot(p.pos.x - rx, p.pos.z - rz).toFixed(4), moving: !!p.anim.moving }); }
    r.rel = { charging, seq, atkDur: p.atkDur };
    return r;
  };
});

async function gatePage(job, kind, label) {
  const { page, errors } = await openGame(b, PORT, { mode: 'online', lvl: 40, w: 640, h: 360, label }); allErr.push(...errors.map((e) => label + ': ' + e));
  await quiet(page); await freshServer(page, job ? JOB(job) : {}); await bench(page);
  await page.evaluate((k) => __arm(k), kind);
  for (let i = 0; i < 5; i++) await page.evaluate(() => { for (let i = 0; i < 70; i++) __step(); }); // (the updaters: kneelshot's migration runs once bound)
  return page;
}

if (want('online')) {
  for (const [job, kind] of [[null, 'sword'], ['warrior', 'sword'], ['rogue', 'sword'], ['mage', 'sword'], [null, 'bow'], ['warrior', 'bow']]) {
    const page = await gatePage(job, kind, `${job || 'jobless'}-${kind}`);
    const r = await page.evaluate(() => ({ gate: typeof __g.chargeGate, ...__press(150, 30) }));
    ok(`gate: ${job || 'no job'} with a ${kind}: a held press never charges online, it keeps striking`, r.gate === 'function' && r.maxCharge < 0 && r.starts >= 2, { gate: r.gate, charge: r.maxCharge, starts: r.starts });
    await page.context().close();
  }
  // an archer who has not learnt it (the lesson not begun): no charge
  {
    const page = await gatePage('archer', 'bow', 'archer-unlearnt');
    const r = await page.evaluate(() => { const F = __g.kneelShot.F(); F.ok = 0; return { learnt: __g.kneelShot.learnt(), ...__press(150, 30) }; });
    ok('gate: an archer with a bow who has not learnt the Kneeling Shot: no charge, she keeps shooting', !r.learnt && r.maxCharge < 0 && r.starts >= 2, { charge: r.maxCharge, starts: r.starts });
    // learnt: the kneel
    const k = await page.evaluate(() => { __g.kneelShot.F().ok = 1; __dummy(); for (let i = 0; i < 40; i++) __step(); return __press(110, 70, { move: { x: 0, y: -1 } }); });
    ok('kneel: an archer who has learnt it winds up the charge with a held press', k.maxCharge > .9, k.maxCharge);
    ok('kneel: with the movement keys held she does not move while charging (turning to face them is allowed)', k.moved < .005 && k.turned > .5, { moved: k.moved, turned: k.turned, tr: (k.tr || []).filter((_, i) => i % 8 === 0) });
    ok('kneel: the rig kneels (r._kneel 1, the hip down near .53)', k.kneel > .99 && k.hipMin < .62 && k.hip0 > .8, { kneel: k.kneel, hip: [k.hip0, k.hipMin] });
    const S = k.rel.seq, shotEnd = S.findIndex((s) => s.atk < 0), firstMove = S.findIndex((s) => s.d > .01);
    ok('kneel: letting go looses the charged shot at once (a charged move)', S[0].charged && S[0].atk >= 0, S.slice(0, 2));
    ok('kneel: she does not move through the shot, keys held', shotEnd > 0 && S.slice(0, shotEnd).every((s) => s.d < .005), { shotEnd, d: S.slice(0, shotEnd).map((s) => s.d).slice(-3) });
    const riseFrom = S.findIndex((s) => s.kneel < .98), rise = (shotEnd - riseFrom) / 60;
    ok('kneel: she stays down after the loose and rises over ~.25-.35 s at the end of the shot, standing when it ends', riseFrom > 2 && rise >= .2 && rise <= .4 && S[shotEnd].kneel === 0 && S[shotEnd].hip > .8, { riseFrom, shotEnd, rise, atkDur: k.rel.atkDur, end: S[shotEnd] });
    ok('kneel: after she stands, she walks again', firstMove >= shotEnd && firstMove < shotEnd + 20, { firstMove, shotEnd });
    const hit = await page.evaluate(() => { for (let i = 0; i < 60; i++) __step(); const D = __g.dummies.find((d) => d.__t); return D.hits; });
    ok('kneel: the charged arrow lands (on the dummy, heavy x the charge, marked charged)', hit.some((h) => h.charged), hit);
    // roll out of it
    const rl = await page.evaluate(() => { const p = __g.player; p.rollCd = 0; p.st = 100; window.__hold = true; __step({ attackHeld: true }, { attack: true }); for (let i = 0; i < 60; i++) __step({ attackHeld: true }); const c0 = p.charge, x0 = p.pos.x, z0 = p.pos.z; window.__hold = false; __step({ attackHeld: true, move: { x: 1, y: 0 } }, { dodge: true }); const c1 = p.charge, roll = p.roll; for (let i = 0; i < 20; i++) __step({ move: { x: 1, y: 0 } }); window.__hold = false; return { c0, c1, roll, moved: Math.hypot(p.pos.x - x0, p.pos.z - z0) }; });
    ok('roll: a roll breaks the kneel off (charge dropped, rolling, away)', rl.c0 > .4 && rl.c1 < 0 && rl.roll >= 0 && rl.moved > 1.5, rl);
    // remote: the pose from the synced state alone
    const rm = await page.evaluate(async () => {
      const g = __g, M = await import('/js/models.js'), W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), Hr = await import('/js/online/heroes.js');
      const id = 'sa_arc_shepherd_bow@40'; C.resolve(id); const w = W.forgedWeapon(id) || W.WEAPONS[id];
      const r = Hr.makeHero({ body: 'm' }, { weapon: false }); M.equipWeapon(r, W.makeWeapon(id), w.style); r.style = w.style; g.scene.add(r.root); r.root.position.set(0, -50, 0);
      const st = { moving: false, speed: 1, style: w.style, attackT: -1, combo: 0, roll: -1, feet: { x: 0, z: 0, fa: 0, left: 0, hit: 1, rem: 0 } };
      const run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); M.animateRig(r, 1 / 60, st); } };
      run(20); const h0 = r.hip.position.y;
      st.skill = { id: 'chargeHold', t: 0 }; run(60, (i) => { st.skill.t = Math.min(1, (i + 1) / 66); }); const hc = r.hip.position.y, kc = r._kneel;
      st.skill = null; st.combo = 3; st.atkDur = .5; const out = [];
      run(30, (i) => { st.attackT = (i + 1) / 30; out.push(+(r._kneel || 0).toFixed(3)); }); st.attackT = -1; run(20); const he = r.hip.position.y;
      r.root.removeFromParent(); return { h0, hc, kc, out, he, w: M.kneelWeight ? 1 : 0 };
    });
    ok('remote: a bare rig kneels from the synced charge (st.skill chargeHold) and rises at the end of the shot act', rm.kc > .99 && rm.hc < rm.h0 - .25 && rm.out[5] === 1 && rm.out[rm.out.length - 1] < .05 && rm.he > rm.h0 - .05, rm);
    await page.context().close();
  }
}

if (want('lesson')) {
  // a jobless save: no migration grant; then she becomes an archer (the oath) and Atalanta teaches it
  const { page, errors } = await openGame(b, PORT, { mode: 'online', lvl: 40, w: 640, h: 360, label: 'lesson' }); allErr.push(...errors);
  await quiet(page); await freshServer(page); await bench(page); await page.evaluate(() => __arm('bow'));
  await page.evaluate(() => { for (let i = 0; i < 200; i++) __step(); });
  const m0 = await page.evaluate(() => ({ F: { ...__g.kneelShot.F() }, learnt: __g.kneelShot.learnt() }));
  ok('migrate: a jobless save is marked seen and does not get the Kneeling Shot', m0.F.mig === 1 && !m0.learnt, m0);
  const nw = await page.evaluate(async () => { const said = []; await __g.kneelShot.afterOath('warrior', async (l) => said.push(l)); return { said: said.length, act: !!__g.quests.act.q_kneel_shot }; });
  ok('lesson: no lesson after a warrior\'s oath', nw.said === 0 && !nw.act, nw);
  await freshServer(page, JOB('archer')); await page.evaluate(() => __arm('bow'));
  const L0 = await page.evaluate(async () => { const g = __g, said = []; const r0 = __press(100, 10).maxCharge; await g.kneelShot.afterOath('archer', async (l) => said.push(l), { def: { n: { he: 'אטלנטה', en: 'Atalanta' } } }); return { before: r0, said: said.map((l) => l.en), step: g.quests.extStep('q_kneel_shot'), gate: g.chargeGate(g.player), tracked: g.quests.tracked, where: g.quests.targetOf(g.kneelShot.quest) }; });
  ok('lesson: before it, the new archer cannot charge', L0.before < 0, L0.before);
  ok('lesson: after the archer\'s oath Atalanta teaches it and q_kneel_shot starts on its step (tracked), the gate open for it', L0.said.length >= 3 && L0.said.some((l) => /Kneeling Shot/.test(l)) && L0.step === 'kneel' && L0.gate && L0.tracked === 'q_kneel_shot', L0);
  const opts = await page.evaluate(() => { const o = []; __g.kneelShot.masterOptions({ p: {}, add: (l) => o.push(l.en || l), say: async () => {}, key: 'atalanta' }); const o2 = []; __g.kneelShot.masterOptions({ p: {}, add: (l) => o2.push(l), say: async () => {}, key: 'teucer' }); return { o, o2 }; });
  ok('lesson: Atalanta offers "About the Kneeling Shot" while it is on; nobody else does', opts.o.length === 1 && /Kneeling/.test(opts.o[0]) && opts.o2.length === 0, opts);
  // a normal arrow into the dummy does not count; a charged one does
  const L1 = await page.evaluate(() => { const g = __g; __dummy(); for (let i = 0; i < 20; i++) __step(); __step({}, { attack: true }); for (let i = 0; i < 80; i++) __step(); const mid = g.quests.extStep('q_kneel_shot'); const r = __press(100, 100); return { mid, charged: r.maxCharge, done: g.quests.done.has('q_kneel_shot'), learnt: g.kneelShot.learnt(), F: { ...g.kneelShot.F() } }; });
  ok('lesson: a plain arrow into the dummy does not end the step', L1.mid === 'kneel', L1.mid);
  ok('lesson: a Kneeling Shot into the dummy ends q_kneel_shot and she has it', L1.charged > .5 && L1.done && L1.learnt && L1.F.ok === 1, L1);
  const after = await page.evaluate(() => __press(100, 10).maxCharge);
  ok('lesson: from then on she can kneel', after > .5, after);
  await page.context().close();
}

if (want('migrate')) {
  const { page, errors } = await openGame(b, PORT, { mode: 'online', lvl: 40, w: 640, h: 360, label: 'migrate' }); allErr.push(...errors);
  await quiet(page); await page.evaluate(() => { window.__toasts = []; const u = __g.ui, t0 = u.toast; u.toast = (x, ms) => { window.__toasts.push(String(x)); return t0.call(u, x, ms); }; });
  await freshServer(page, JOB('archer', 60)); await bench(page);
  await page.evaluate(() => { for (let i = 0; i < 60 * 7; i++) __step(); });
  const m = await page.evaluate(() => ({ F: { ...__g.kneelShot.F() }, learnt: __g.kneelShot.learnt(), tip: __toasts.filter((x) => /Kneeling Shot|הירייה המכריעה/.test(x)) }));
  ok('migrate: a save already holding the archer job learns the Kneeling Shot at once', m.learnt && m.F.mig === 1 && m.F.ok === 1, m.F);
  ok('migrate: with a one-time tip (once)', m.tip.length === 1 && m.F.tip === 1, m.tip);
  await page.evaluate(() => { for (let i = 0; i < 60 * 6; i++) __step(); });
  const m2 = await page.evaluate(() => __toasts.filter((x) => /Kneeling Shot|הירייה המכריעה/.test(x)).length);
  ok('migrate: the tip is not repeated', m2 === 1, m2);
  const kb = await page.evaluate(async () => { const K = await import('/js/keys.js'); return K.ACTIONS.find((a) => a.id === 'attack').name.en; });
  ok('ui: online the strike key reads archer-only for the hold', /archers with a bow/.test(kb) && !/charged/.test(kb), kb);
  await page.context().close();
}

if (want('campaign')) {
  const { page, errors } = await openGame(b, PORT, { mode: 'campaign', lvl: 40, w: 640, h: 360, label: 'campaign', q: '&god=1' }); allErr.push(...errors);
  await quiet(page); await bench(page); await page.evaluate(() => __arm('sword'));
  const r = await page.evaluate(() => ({ gate: typeof __g.chargeGate, kq: !!__g.quests && 'q_kneel_shot' in (__g.quests.act || {}), ...__press(120, 60) }));
  ok('campaign: no gate; a held press with a sword still winds up the charged strike, and letting go strikes', r.gate === 'undefined' && r.maxCharge > 1 && r.rel.seq[0].charged, { gate: r.gate, charge: r.maxCharge });
  const kb = await page.evaluate(async () => { const K = await import('/js/keys.js'); return K.ACTIONS.find((a) => a.id === 'attack').name.en; });
  ok('campaign: the strike key keeps its text', kb === 'Strike (hold: charged blow)', kb);
  await page.context().close();
}

if (want('sheet')) {
  // a frame sheet (for looking, asserts nothing): a man (side view) and a woman (front-left) with a bow: standing, the charge going
  // down (.1, .3, full), the loose, still down, rising, up; drawn by a renderer of its own (no HUD, no game camera)
  const { page, errors } = await openGame(b, PORT, { mode: 'online', lvl: 40, w: 1280, h: 560, label: 'sheet' }); allErr.push(...errors);
  await quiet(page);
  await page.evaluate(async () => {
    const g = __g, M = await import('/js/models.js'), W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), Hr = await import('/js/online/heroes.js'), T = await import('/js/three.module.min.js');
    g.paused = true; const id = 'sa_arc_shepherd_bow@40'; C.resolve(id); const w = W.forgedWeapon(id) || W.WEAPONS[id];
    const frames = [null, { skill: .1 }, { skill: .3 }, { skill: 1 }, { atk: .15 }, { atk: .35 }, { atk: .7 }, { atk: .99 }];
    const sc = new T.Scene(); sc.background = new T.Color('#9fb8c8'); sc.add(new T.HemisphereLight('#ffffff', '#806040', 1.6)); const dl = new T.DirectionalLight('#ffffff', 1.6); dl.position.set(3, 6, -4); sc.add(dl);
    const floor = new T.Mesh(new T.PlaneGeometry(40, 20), new T.MeshLambertMaterial({ color: '#8a7a5a' })); floor.rotation.x = -Math.PI / 2; sc.add(floor);
    const A = await import('/js/online/appearance.js'), rows = [[], [], []];
    for (const [row, body, ry] of [[0, 'm', -Math.PI / 2], [1, 'f', -Math.PI / 2], [2, 'm', Math.PI * .8]]) frames.forEach((f, i) => {
      const look = { ...A.withBody(A.safeAppearance({}), body) }; look.outfit = body === 'm' ? 'm_leather_chiton' : 'f_leather_dress';
      const r = Hr.makeHero(look, { weapon: false }); rows[row].push(r); M.equipWeapon(r, W.makeWeapon(id), w.style); r.style = w.style; sc.add(r.root);
      const x = (3.5 - i) * 1.9, z = 0; r.root.position.set(x, 0, z); r.root.rotation.y = ry; // (the camera looks down +z: +x is on the left, so frame 0 goes at +x)
      const st = { moving: false, speed: 1, style: w.style, attackT: -1, combo: 0, roll: -1, ground: () => 0, feet: { x, z, fa: ry, left: 0, hit: 1, rem: 0 } };
      for (let k = 0; k < 50; k++) { if (f?.skill != null) st.skill = { id: 'chargeHold', t: f.skill }; if (f?.atk != null) { st.skill = null; st.combo = 3; st.atkDur = .5; st.attackT = f.atk; } M.animateRig(r, 1 / 60, st); }
    });
    const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(1280, 186);
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#000'; document.body.appendChild(box);
    const cam = new T.PerspectiveCamera(5.2, 1280 / 186, .1, 200); cam.position.set(0, 1.6, -26); cam.lookAt(0, .8, 0);
    for (let k = 0; k < 3; k++) { rows.forEach((L, j) => L.forEach((r) => { r.root.visible = j === k; })); R.render(sc, cam); const im = new Image(); im.src = R.domElement.toDataURL(); im.style.display = 'block'; box.appendChild(im); }
  });
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: SHOTS + '/kneel65_sheet.png' });
  console.log('      sheet', SHOTS + '/kneel65_sheet.png');
  await page.context().close();
}

ok('errors: no page errors', allErr.length === 0, allErr.slice(0, 3));
await b.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
