// Roy 11.11 (branch jobs84), in the online dev game:
//   houses   the warrior's, the archer's and the rogue's master each in a house in their village (js/online/masterhouse.js,
//            mastervil.js masterGuide, masterarea.js): the house blocks the walk (its body is a collider), the master stands in no
//            village, "where is the master" is the house's door, its interact says "Enter <name>'s house"; using it takes V into
//            the house's own map (realm masterhouse:<hall>) with the master's rig there and nothing more (only the talk and the way
//            out to use); walking out of the door brings her back in front of the house. The mage keeps Hecate's temple.
//   duel     masterArena(key) is the house's floor (centre, a radius that fits between its columns, inside its walls)
//   deer     q_job_arc_1's deer step: a herd of 4 grazes just outside Atalanta's village while the step is open, slower than her
//            (run 4.6 < her 5.94 m/s), and a kill of one counts for the step
//   stats    a jobless dev character levelling to 5 gets her points in STR by themselves (jobsdev.js, the server's twin)
//   SHOTS=1  pictures of one house outside and inside (scratchpad sh84/)
//   PORT=9790 node tests/master_houses.mjs
import { ok, tally, serve, browserUp, openGame, ROOT, freshServer } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9790), OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/sh84/';
const srv = await serve(ROOT, PORT), browser = await browserUp();
const KEY = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus' };
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 40, w: 960, h: 540 });
  await page.evaluate(() => { window.__fr = (n) => new Promise((r) => { const t0 = __g.tick || 0; const f = () => ((__g.tick || 0) - t0 >= n ? r() : requestAnimationFrame(f)); f(); }); window.__until = async (fn, n = 900) => { for (let i = 0; i < n; i++) { if (fn()) return true; await __fr(1); } return !!fn(); }; });

  for (const [job, key] of Object.entries(KEY)) {
    const r = await page.evaluate(async ([job, key]) => {
      const g = __g, VL = g.masterVils[job], P = g.jobPlaces.people, m = P.list.find((p) => p.key === key && p.hall === VL.hall), d = VL.inside.door, out = {};
      out.hidden = !m.on(); const at = P.posOf(key); out.posAtDoor = !!at && Math.hypot(at.x - d.x, at.z - d.z) < .01;
      await g.teleport(d.x, d.z); await __fr(30);
      const A = g.masterAreas.arena(key);
      const it = g.interactables.find((i) => i.kind === 'quiet' && i.pos.x === d.x && i.pos.z === d.z);
      out.label = it && (typeof it.label === 'function' ? it.label() : it.label?.en || it.label);
      if (it) await it.onUse(); await __until(() => g.world.realm && !g.interiors.busy, 900);
      const R = g.world.realm; out.realm = R?.id; out.map = A.map; out.rig = !!R?.masterRig?.root;
      out.its = (g.interiors.cur?.its || []).filter((i) => i.cond?.()).map((i) => i.kind); // (the hall's own; the HUD's global ones aside)
      out.others = g.interactables.filter((i) => i.cond?.() && i.pos && Math.hypot(i.pos.x, i.pos.z) < 40 && !(g.interiors.cur?.its || []).includes(i)).length;
      // nothing more: the hall holds one person (the master): count the rigs (roots with an animated skeleton) in the realm
      out.oneRig = !!R?.masterRig && R.root.children.filter((o) => o === R.masterRig.root).length === 1;
      out.inBounds = A.centre.x - A.radius > A.bounds.minX && A.centre.x + A.radius < A.bounds.maxX && A.centre.z - A.radius > A.bounds.minZ && A.centre.z + A.radius < A.bounds.maxZ;
      out.colsInArena = R.colliders.filter((q) => q.type === 'circle' && Math.hypot(q.x - A.centre.x, q.z - A.centre.z) < A.radius + q.r && !(q.x === A.master.x && q.z === A.master.z)).length;
      // walk out of the door
      g.player.pos.set(0, 0, 16.3); await __fr(2); await __until(() => !g.world.realm && !g.interiors.busy, 900);
      out.back = !g.world.realm && Math.hypot(g.player.pos.x - d.x, g.player.pos.z - d.z) < 6;
      return out;
    }, [job, key]);
    ok(`${job}: the master is not in the village, "where" is the house's door`, r.hidden && r.posAtDoor, r);
    ok(`${job}: the door says "Enter ... house" and takes V into the house's own map, the master there`, /house/i.test(String(r.label)) && r.realm === r.map && /^masterhouse:/.test(r.map) && r.rig, r);
    ok(`${job}: nothing more inside: only the master's talk and the way out`, r.oneRig && r.its.length === 2 && r.its.includes('social') && r.its.includes('quiet') && r.others === 0, { its: r.its, others: r.others });
    ok(`${job}: the duel's floor fits inside the hall, no column on it`, r.inBounds && r.colsInArena === 0, r);
    ok(`${job}: out of the door, back in front of the house`, r.back, r);
  }
  ok('mage: keeps Hecate\'s temple (its door, the temple interior)', await page.evaluate(() => __g.masterAreas.arena('circe').kind === 'temple' && !!__g.masterVils.mage.inside.door));

  if (process.env.SHOTS) {
    await page.evaluate(async () => { const g = __g, d = g.masterVils.warrior.inside.door, V = Math.PI / 4; for (const e of document.querySelectorAll('#hud, .hud')) e.style.visibility = 'hidden'; await g.teleport(d.x + Math.sin(V) * 5, d.z + Math.cos(V) * 5); await __fr(120); const P = g.cam.pos.constructor, look = new P(d.x, g.world.ground(d.x, d.z) + 2, d.z); g.S.camTo(look.clone().add(new P(Math.sin(V) * 24, 20, Math.cos(V) * 24)), look, 30); await __fr(60); });
    await page.screenshot({ path: OUT + 'house-warrior-outside.jpg', type: 'jpeg', quality: 80 });
    await page.evaluate(async () => { const g = __g, d = g.masterVils.warrior.inside.door; await g.teleport(d.x, d.z); await __fr(10); const it = g.interactables.find((i) => i.kind === 'quiet' && i.pos.x === d.x && i.pos.z === d.z); await it.onUse(); await __until(() => g.world.realm && !g.interiors.busy, 900); await g.teleport?.(0, 4); await __fr(120); g.S.camFollow?.(); await __fr(30); });
    await page.screenshot({ path: OUT + 'house-warrior-inside.jpg', type: 'jpeg', quality: 80 });
    await page.evaluate(async () => { await __g.interiors.leave(); await __until(() => !__g.world.realm && !__g.interiors.busy, 900); });
  }

  // ---- the archer's deer
  const deer = await page.evaluate(async () => {
    const g = __g, Q = g.quests, q = g.jobQuests.JQ_BY.q_job_arc_1, h = g.jobPlaces.HALLS.grove, out = {};
    Q.begin('q_job_arc_1', 'Atalanta'); await g.teleport(h.x + 20, h.z + 20); await __until(() => (g.critters || []).filter((c) => c.questHerd && !c.dead).length >= 4, 900);
    const herd = g.critters.filter((c) => c.questHerd && !c.dead); out.n = herd.length;
    out.near = herd.every((c) => Math.hypot(c.pos.x - h.x, c.pos.z - h.z) < 90); out.run = Math.max(...herd.map((c) => c.A.run)); out.her = g.player.speed;
    const n0 = Q.countOf(q, 0); g.player.pos.set(herd[0].pos.x + 2, herd[0].pos.y, herd[0].pos.z); await __fr(2);
    for (let i = 0; i < 5 && !herd[0].dead; i++) { g.quests.onKill({ type: 'deer', pos: herd[0].pos, animal: true }); herd[0].dispose(); }
    out.counted = Q.countOf(q, 0) > n0;
    await __until(() => (g.critters || []).filter((c) => c.questHerd && !c.dead).length >= 4, 900); out.refill = g.critters.filter((c) => c.questHerd && !c.dead).length;
    return out;
  });
  ok('deer: a herd of 4 just outside Artemis\' Grove while the step is open, refilled', deer.n === 4 && deer.near && deer.refill === 4, deer);
  ok('deer: slower than her (run < her speed)', deer.run < deer.her, deer);
  ok('deer: a kill counts for the step', deer.counted, deer);

  // ---- a jobless dev character's points go to STR up to level 10
  await page.evaluate(() => { __g.hero.level = 1; __g.hero.exp = 0; }); // (before the stand-in server: its sync reads the hero's level)
  await freshServer(page, { level: 1, exp: 0 });
  const st = await page.evaluate(async () => { const g = __g, S = g.onlineStats; g.hero.level = 1; g.hero.exp = 0; await S.bind('local'); const was = S.alloc; for (let i = 0; i < 4; i++) { g.hero.level++; S.localLevel(g.hero.level); } return { was, now: S.alloc, unspent: S.unspent, job: S.job }; });
  ok('stats: a jobless character at level 5 has her 32 points in STR, none left to place', st.job === null && st.now.str === 32 && st.unspent === 0, st);
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`MASTER HOUSES: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
