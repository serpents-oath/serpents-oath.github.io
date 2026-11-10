// The archer's bow (Roy 05.11): "the character draws the bow toward herself and shoots toward herself, the arrow comes out
// sideways" and "charging a strong attack with the bow first shoots an arrow and only then charges". The real engine in
// headless Chromium (online, so the bows exist):
//   rigs     Val, a woman and a man of the online creator (heroes.js makeHero), each with a bow, a recurve and two greatbows,
//            standing and in the saddle (st.ride), posed mid-draw by models.js animateRig (a combo move at full draw, the
//            archer's bowshot skill, the charge): the bow's belly faces where she faces and stands upright (a little canted),
//            the string's nocking point lies between the bow and her (behind the limb line, nearer her head than the grip is),
//            the nocked arrow points where she faces; through the charge her hips sink and the string comes further back;
//            the string is straight again and the arrow gone once the shot is loosed
//   player   her own bow in the game, stepped by hand: a tapped shot's nocked arrow and the flying arrow point at the foe (ahead,
//            and one at her side), and at a mouse-aim point (no foe there) and a foe under the cursor; the arrow keeps its line
//            in flight; a held press never looses an arrow before the charge (none in the world through the whole hold), the
//            charge crouches her lower and draws the string further the longer it is held, and letting go looses the charged
//            arrow at once (heavy, times the charge); no page errors
//   PORT=9851 node tests/bow_draw.mjs        (serves this folder on PORT)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9851), DEG = 4;
const srv = await serve((await import('./jobs_testkit.mjs')).ROOT, PORT), browser = await browserUp();
let errors = [];
try {
  const o = await openGame(browser, PORT, { lvl: 40, w: 800, h: 450, label: 'bow' }); errors = o.errors;
  const page = o.page;
  await quiet(page); await freshServer(page, { active: 'archer', jobs: { archer: { level: 40, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } } }); // (charge65: online the held charge is an archer's who has learnt the Kneeling Shot, js/online/kneelshot.js)
  await page.evaluate(() => { (__g.flags.kneel ||= {}).ok = 1; __g.flags.kneel.mig = 1; });
  // ---------------------------------------------------------------------------------------------------------- rigs
  const rigs = await page.evaluate(async () => {
    const g = __g, M = await import('/js/models.js'), W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), Hr = await import('/js/online/heroes.js');
    const T = await import('/js/three.module.min.js'), V = (x, y, z) => new T.Vector3(x, y, z);
    const bows = ['sa_arc_shepherd_bow@40', 'sa_arc_scythian_recurve@40', 'sa_arc_war_greatbow@40', 'sa_arc_titan_greatbow@180'];
    const makers = { val: () => M.makeV(), woman: () => Hr.makeHero({ body: 'f' }, { weapon: false }), man: () => Hr.makeHero({ body: 'm' }, { weapon: false }) };
    const out = [];
    for (const [who, mk] of Object.entries(makers)) for (const id of bows) for (const ride of [false, true]) {
      C.resolve(id); const w = W.forgedWeapon(id) || W.WEAPONS[id], style = w.style;
      const r = mk(); M.equipWeapon(r, W.makeWeapon(id), style); r.style = style; g.scene.add(r.root); r.root.position.set(0, -50, 0);
      const st = { moving: false, speed: 1, style, attackT: -1, combo: 0, roll: -1, ride, feet: { x: 0, z: 0, fa: 0, left: 0, hit: 1, rem: 0 } };
      const B = r._bowS, wpn = r.weaponR, fwd = V(0, 0, 1);
      if (!B) { r.root.removeFromParent(); out.push({ who, id, ride, missing: true }); continue; } // (no string that draws: master)
      const meas = () => {
        r.root.updateMatrixWorld(true);
        const grip = wpn.localToWorld(V(0, 0, 0)), bx = wpn.localToWorld(V(1, 0, 0)).sub(grip), bz = wpn.localToWorld(V(0, 0, 1)).sub(grip);
        const S = wpn.getObjectByName('bowString'), nock = S.children[0].getWorldPosition(V(0, 0, 0)), head = r.head.getWorldPosition(V(0, 0, 0));
        const A = B.arrow, af = A.visible ? A.localToWorld(V(0, 0, 1)).sub(A.getWorldPosition(V(0, 0, 0))).normalize() : null;
        const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b) / a.length() / b.length()))) * 57.3;
        return { belly: ang(V(bx.x, 0, bx.z), fwd), up: +bz.normalize().y.toFixed(3), behind: +(grip.z - nock.z).toFixed(3), nearer: nock.distanceTo(head) < grip.distanceTo(head),
          arrow: af ? +ang(af, fwd).toFixed(1) : null, hip: r.hip.position.y, nockY: nock.y - (r.root.position.y) };
      };
      const run = (n, f) => { for (let i = 0; i < n; i++) { f(i); M.animateRig(r, 1 / 60, st); } };
      run(60, () => {});
      const h = M.POSES.DRAW[style][0], n = Math.round(60 * .6);
      run(n, (i) => { st.attackT = Math.min(h - .02, (i + 1) / n * (h - .02)); });
      const drawn = meas();
      run(8, (i) => { st.attackT = h + .02 + i * .01; }); const loosed = meas();
      st.attackT = -1; run(40, () => {});
      st.skill = { id: 'bowshot', t: 0 }; run(24, (i) => { st.skill.t = .1 + i * .012; }); const skill = meas(); st.skill = null; run(30, () => {});
      st.skill = { id: 'chargeHold', t: 0 }; run(20, () => {}); const c0 = meas(); run(60, (i) => { st.skill.t = (i + 1) / 60; }); const c1 = meas(); st.skill = null;
      run(20, () => {}); r.root.removeFromParent();
      out.push({ who, id, ride, drawn, loosed, skill, c0, c1 });
    }
    return out;
  });
  for (const R of rigs) {
    const tag = `${R.who} ${R.id.replace(/^sa_arc_|@.*$/g, '')}${R.ride ? ' riding' : ''}`, D = R.drawn;
    if (R.missing) { ok(`rig ${tag}: the bow has a string that draws and an arrow to nock`, false); continue; }
    ok(`rig ${tag}: at full draw the bow's belly faces the foe (string toward her), upright`, D.belly < 8 && D.up > .9, D);
    ok(`rig ${tag}: the string's nocking point is between the bow and her (behind the limb line, nearer her head)`, D.behind > .3 && D.nearer, D);
    ok(`rig ${tag}: the nocked arrow points at the foe (within ${DEG} degrees)`, D.arrow !== null && D.arrow < DEG, D);
    ok(`rig ${tag}: loosed: the string straight again, no arrow on it`, R.loosed.arrow === null && R.loosed.behind < .25 && R.loosed.behind < D.behind - .2, R.loosed);
    ok(`rig ${tag}: the bowshot skill draws the same way`, R.skill.belly < 8 && R.skill.behind > .2 && R.skill.arrow !== null && R.skill.arrow < DEG, R.skill);
    if (!R.ride) ok(`rig ${tag}: the charge sinks her hips and draws the string further`, R.c1.hip < R.c0.hip - .08 && R.c1.behind > R.c0.behind + .05 && R.c1.arrow < DEG, { hip: [R.c0.hip, R.c1.hip], pull: [R.c0.behind, R.c1.behind] });
  }

  // ---------------------------------------------------------------------------------------------------------- her own bow
  await page.evaluate(async () => {
    const g = __g, C = await import('/js/catalog.js'), H = g.hero, p = g.player, bow = 'sa_arc_shepherd_bow@40', arrows = g.jobArms.namedId('arc_bronze_arrows');
    for (const id of [bow, arrows]) C.resolve(id);
    if (!H.weapons.includes(bow)) H.weapons.push(bow); H.gear.shield = null; p.equip(bow);
    if (!H.gearOwned.includes(arrows)) H.gearOwned.push(arrows); H.wear(arrows); p.wearGear();
    g.paused = true; g.godmode = true;
    const cc = p.cancelCharge; p.cancelCharge = function () { if (window.__hold) return; return cc.call(this); }; // (the paused loop drops a wind-up between our steps)
    const T = await import('/js/three.module.min.js');
    const hits = []; const bh = g.basicHit; g.basicHit = (e, mul, heavy, from, x) => { hits.push({ mul, heavy, shot: !!x?.shot }); return bh(e, mul, heavy, from, x); };
    let foe = null;
    const place = (ang, dist = 7) => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; p.facing = 0; p.cancelAttack(); p.atkCd = 0; p.charge = -1; p.holdT = 0;
      if (ang === null) { foe = null; return; }
      foe = g.spawnEnemy('skeleton', p.pos.x + Math.sin(ang) * dist, p.pos.z + Math.cos(ang) * dist, { level: 40 }); foe.maxHp = foe.hp = 1e9; foe.state = 'stagger'; foe.t = 1e9; foe.keepOut = () => {}; };
    const flying = () => g.scene.children.filter((o) => o.userData?.kind === 'arrow');
    const ang = (d, tx, tz, ty = 0) => { const l = Math.hypot(tx, ty, tz); return Math.acos(Math.max(-1, Math.min(1, (d.x * tx + d.y * ty + d.z * tz) / l / d.length()))) * 57.3; };
    const fwdOf = (o) => new T.Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()));
    const step = (ctl = {}, first = {}) => { g.time = (g.time || 0) + 1 / 60; p.update(1 / 60, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false, ...ctl, ...first }); for (let j = g.updaters.length - 1; j >= 0; j--) if (g.updaters[j].fn(1 / 60) === false) g.updaters.splice(j, 1); };
    const pullOf = () => { const w = p.rig.weaponR; p.rig.root.updateMatrixWorld(true); const gp = w.getWorldPosition(new T.Vector3()), S = w.getObjectByName('bowString'), f = new T.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing)); if (!S) return NaN; const n = S.children[0].getWorldPosition(new T.Vector3()); return gp.sub(n).dot(f); };
    // one tapped shot at what is placed; aim: a mouse-aim point (ctl.aim) and what the cursor is over
    window.__shot = (a, aim = null) => {
      place(a.foe ?? null); for (let i = 0; i < 30; i++) step();
      const om = g.mouseAim; if (aim) g.mouseAim = () => ({ foe: aim.foe ? foe : null, point: aim.point });
      const tgt = () => aim && !aim.foe ? { x: aim.dx, z: aim.dz, y: 0 } : { x: foe.pos.x - p.pos.x, z: foe.pos.z - p.pos.z, y: 0 };
      const ctlAim = aim ? { aim: new T.Vector3(p.pos.x + aim.dx, p.pos.y, p.pos.z + aim.dz) } : {};
      if (aim) aim.point = ctlAim.aim;
      const r = { nocked: null, fly: [], early: 0 };
      step(ctlAim, { attack: true });
      for (let i = 0; i < 90; i++) {
        const A = p.rig._bowS?.arrow;
        if (A?.visible && p.atk > .3 && r.nocked === null) { const t = tgt(); r.nocked = +ang(fwdOf(A), t.x, t.z).toFixed(1); }
        const F = flying(); if (F.length) { const t = tgt(); const f = F[F.length - 1]; r.fly.push(+ang(fwdOf(f), t.x, t.z, 0).toFixed(1)); }
        step(ctlAim);
      }
      g.mouseAim = om; return r;
    };
    // a held press: no arrow before the charge; the charge's crouch and pull; the release
    window.__heavy = () => {
      place(0); for (let i = 0; i < 30; i++) step(); hits.length = 0; window.__hold = true;
      const r = { arrowsHeld: 0, chargedAt: -1, hip: [], pull: [], fired: -1, hits: null };
      step({ attackHeld: true }, { attack: true });
      for (let i = 0; i < 150; i++) {
        step({ attackHeld: true }); r.arrowsHeld = Math.max(r.arrowsHeld, flying().length);
        if (p.charge >= 0 && r.chargedAt < 0) r.chargedAt = i;
        if (p.charge >= .15 && r.hip.length === 0) { r.hip.push(p.rig.hip.position.y); r.pull.push(pullOf()); }
        if (p.charge >= 1.2 && r.hip.length === 1) { r.hip.push(p.rig.hip.position.y); r.pull.push(pullOf()); }
      }
      window.__hold = false;
      for (let i = 0; i < 60; i++) { step(); if (r.fired < 0 && flying().length) r.fired = i; }
      r.hits = hits.slice(); r.charge = p.charge; return r;
    };
  });
  const tap = await page.evaluate(() => window.__shot({ foe: 0 }));
  ok(`player: a tapped shot's nocked arrow points at the foe ahead (within ${DEG} degrees)`, tap.nocked !== null && tap.nocked < DEG, tap.nocked);
  ok(`player: the flying arrow's head leads along its flight at the foe (every frame within ${DEG + 2} degrees)`, tap.fly.length > 2 && tap.fly.every((a) => a < DEG + 2), tap.fly.slice(0, 8));
  const side = await page.evaluate(() => window.__shot({ foe: Math.PI / 2 }));
  ok('player: a foe at her side: she turns, the nocked arrow and the flying arrow point at it', side.nocked !== null && side.nocked < DEG && side.fly.length > 2 && side.fly.every((a) => a < DEG + 2), side);
  const ma = await page.evaluate(() => window.__shot({ foe: null }, { dx: -5, dz: 5 }));
  ok('player: mouse aim at a point with no foe: the nocked arrow and the flight point at the cursor', ma.nocked !== null && ma.nocked < DEG && ma.fly.length > 2 && ma.fly.every((a) => a < DEG), ma);
  const mf = await page.evaluate(() => window.__shot({ foe: -2.2 }, { foe: true, dx: Math.sin(-2.2) * 7, dz: Math.cos(-2.2) * 7 }));
  ok('player: mouse aim at a foe under the cursor (behind her shoulder): the arrow points at it', mf.nocked !== null && mf.nocked < DEG && mf.fly.length > 2 && mf.fly.every((a) => a < DEG + 2), mf);
  const hv = await page.evaluate(() => window.__heavy());
  ok('player: a held press goes into the charge with no arrow loosed first', hv.chargedAt >= 0 && hv.arrowsHeld === 0, hv);
  ok('player: the charge crouches her lower and draws the string further as it builds', hv.hip.length === 2 && hv.hip[1] < hv.hip[0] - .05 && hv.pull[1] > hv.pull[0] + .04, { hip: hv.hip, pull: hv.pull });
  ok('player: letting go looses the charged arrow at once (heavy, times the charge)', hv.fired >= 0 && hv.fired <= 6 && hv.hits.length >= 1 && hv.hits[0].heavy && hv.hits[0].mul > 1.5, { fired: hv.fired, hits: hv.hits });
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (e) {
  ok('the test ran to the end', false, String(e?.message || e).slice(0, 300));
} finally {
  const { pass, fail } = tally();
  console.log(`BOW DRAW: ${pass} passed, ${fail} failed`);
  await browser.close(); srv.close();
  process.exit(fail ? 1 : 0);
}
