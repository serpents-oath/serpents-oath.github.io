// The four masters' villages and their own maps in the real online game (no dev flag; js/online/mastervil.js, masterarea.js,
// main.js; Roy 07.11, branch integ2), and the job-4 duel (jobs/masterboss.js) fought inside the master's own map:
//   * an online start builds all four villages (warrior B, archer C, rogue B, mage A) on the halls' own sites
//   * the master stands in no village (the hall NPC hidden), and "where is the master" (People.posOf, the quests' arrow) is the
//     village's entrance; three villagers there talk (he/en/es), their Hebrew by the master's gender (Hippolyta she,
//     Damnameneus he), and say the short name
//   * the entrance (its interact, as the player uses it) takes V into that master's map (realm id = masterArena(key).map), the
//     master's rig stands there, and the way out returns her to the village
//   * the duel (g.masterBoss.start, the quest on its last step): it runs inside that master's map, the arena centre and radius
//     masterArena's, V and the boss inside it, the map's own master hidden while it lasts and back after; the archer's starts in
//     the village (Iphigenia asks there) and goes in by the entrance; the healer's path (Iaso) stays on open ground (no map)
//   * the hall's DPS training dummy stands in each village
//   * the campaign builds none of it
//   PORT=9796 node tests/mastervil_live.mjs        (serves the folder itself)
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9796);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const KEY = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus', mage: 'circe' };
const frames = () => { window.__fr = (n) => new Promise((r) => { const t0 = __g.tick || 0; const f = () => ((__g.tick || 0) - t0 >= n ? r() : requestAnimationFrame(f)); f(); }); window.__until = async (fn, n = 900) => { for (let i = 0; i < n; i++) { if (fn()) return true; await __fr(1); } return !!fn(); }; };

try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 155, w: 480, h: 270, label: 'mastervil', lang: 'he' });
  await page.evaluate(frames);
  const v = await page.evaluate(() => { const g = __g, V = g.masterVils || {}; return { jobs: Object.keys(V), letters: Object.values(V).map((x) => x.letter).join(''), hook: typeof g.masterBossArena, areas: !!g.masterAreas }; });
  ok('online start (no flag): the four villages are built, the duel hook and the maps are in', v.jobs.join() === 'warrior,archer,rogue,mage' && v.letters === 'BCBA' && v.hook === 'function' && v.areas, v);

  for (const [job, key] of Object.entries(KEY)) {
    // ---- the village: master hidden, posOf = entrance, three villagers with their lines (Hebrew by the master's gender)
    const a = await page.evaluate(async ([job, key]) => {
      const g = __g, VL = g.masterVils[job], P = g.jobPlaces.people, m = P.list.find((p) => p.key === key && p.hall === VL.hall), out = {};
      out.hidden = !m.on(); const at = P.posOf(key); out.posAtDoor = !!at && Math.hypot(at.x - VL.inside.door.x, at.z - VL.inside.door.z) < .01;
      await g.teleport(VL.inside.door.x + 6, VL.inside.door.z + 6); await __until(() => VL.inside.folk.every((F) => F.rig), 900);
      out.folk = VL.inside.folk.filter((F) => F.rig).length;
      const said = []; const s0 = g.S.say; g.S.say = async (k, l) => { said.push(l); };
      try { for (const F of VL.inside.folk) { const it = F.it; if (it.cond()) await it.onUse(); } } finally { g.S.say = s0; }
      out.lines = said.map((l) => ({ he: l.he, en: l.en, es: l.es }));
      out.goal = g.markTarget && Math.hypot(g.markTarget.x - VL.inside.door.x, g.markTarget.z - VL.inside.door.z) < .01;
      const D = (g.dummies || []).find((d) => Math.hypot(d.pos.x - VL.hall.x, d.pos.z - VL.hall.z) < 25); // (the hall's DPS dummy, kept in the village)
      if (D) { D.damage(100, null, {}); out.dps = D.dps() > 0; }
      return out;
    }, [job, key]);
    const fem = job === 'warrior' || job === 'archer', he = a.lines.map((l) => l.he).join(' | '), en = a.lines.map((l) => l.en).join(' | ');
    const heOk = fem ? /היא /.test(he) && !/הוא /.test(he) : /הוא /.test(he) && !/היא /.test(he);
    const enOk = fem ? /\bShe\b/.test(en) && !/\bHe\b/.test(en) : /\bHe\b/.test(en) && !/\bShe\b/.test(en);
    const nameOk = !/Kallimachos|Circe|קלימכוס|קירקה|Queen of the Amazons|מלכת האמזונות/.test(he + en + a.lines.map((l) => l.es).join(''));
    ok(`${job}: the master is not in the village, the quests' "where" is its entrance, three villagers point there`, a.hidden && a.posAtDoor && a.folk === 3 && a.lines.length === 3 && a.goal, { ...a, lines: undefined });
    ok(`${job}: the hall's training dummy (DPS meter) stands in the village`, a.dps === true, a.dps);
    ok(`${job}: the villagers' lines name the master shortly and by gender (he/en/es)`, heOk && enOk && nameOk && a.lines.every((l) => l.he && l.en && l.es), { he, en });

    // ---- the entrance takes V into the master's own map, the master stands there; out again to the village
    const b = await page.evaluate(async ([job, key]) => {
      const g = __g, VL = g.masterVils[job], A = g.masterAreas.arena(key), out = { map: A.map };
      await g.teleport(VL.inside.door.x, VL.inside.door.z); await __fr(3);
      const it = g.interactables.find((i) => i.kind === 'quiet' && i.pos.x === VL.inside.door.x && i.pos.z === VL.inside.door.z);
      out.it = !!it && it.cond(); if (it) await it.onUse(); await __until(() => g.world.realm && !g.interiors.busy, 900);
      out.realm = g.world.realm?.id; const R = g.world.realm; out.rig = !!(R?.masterRig || R?.priest)?.root;
      out.talk = g.interactables.some((i) => i.kind === 'social' && i.cond?.());
      await g.interiors.leave(); await __until(() => !g.world.realm && !g.interiors.busy, 600);
      out.back = !g.world.realm && Math.hypot(g.player.pos.x - VL.inside.door.x, g.player.pos.z - VL.inside.door.z) < 4;
      return out;
    }, [job, key]);
    ok(`${job}: the entrance takes V into the master's own map (the master there, her talk), and out again`, b.it && b.realm === b.map && b.rig && b.talk && b.back, b);
  }

  // ---- the duels, each inside its master's map (the archer goes in from the village), Iaso's on open ground
  for (const [job, path] of [['warrior'], ['archer'], ['rogue'], ['mage', 'hecate'], ['mage', 'asclepius']]) {
    const tag = job + (path ? '-' + path : '');
    const d = await page.evaluate(async ([job, path]) => {
      const g = __g, mb = g.masterBoss, out = {};
      await mb.prep(job, { path, lvl: 155 });
      if (g.world.realm) { await g.interiors.leave(); await __until(() => !g.world.realm && !g.interiors.busy, 600); }
      const VL = g.masterVils[job]; await g.teleport(VL.hall.x + 4, VL.hall.z + 4); await __fr(3);
      const key = mb.keyOf(job, path), A = g.masterAreas.arena(key);
      mb.start(job, { path }); out.started = await __until(() => mb.state()?.state === 'fight', 1500);
      const s = mb.state() || {}, B = mb.fight?.boss, R = g.world.realm;
      out.realm = R?.id || null; out.map = path === 'asclepius' ? null : A.map;
      out.arena = s.arena && { x: s.arena.x, z: s.arena.z, r: s.arena.r };
      out.arenaOk = path === 'asclepius' ? !R && s.arena?.r === 17 : !!s.arena && s.arena.x === A.centre.x && s.arena.z === A.centre.z && s.arena.r === A.radius;
      out.vIn = !!s.arena && Math.hypot(g.player.pos.x - s.arena.x, g.player.pos.z - s.arena.z) < s.arena.r;
      out.bIn = !!B && Math.hypot(B.pos.x - s.arena.x, B.pos.z - s.arena.z) < s.arena.r;
      const mr = R?.masterRig || R?.priest; out.mHidden = path === 'asclepius' ? true : !!mr && mr.root.visible === false;
      mb.end('test'); await __fr(2); out.mBack = path === 'asclepius' ? true : mr?.root.visible === true; out.ended = !mb.fight;
      return out;
    }, [job, path]);
    ok(`${tag}: the duel runs ${path === 'asclepius' ? 'on open ground (Iaso has no map)' : "inside the master's own map, masterArena's centre and radius"}, V and the boss in it, the map's master hidden and back after`,
      d.started && d.realm === d.map && d.arenaOk && d.vIn && d.bIn && d.mHidden && d.mBack && d.ended, d);
  }
  ok('mastervil (online): no page errors', errors.length === 0, errors.slice(0, 3));
  await page.context().close();

  // ---- the campaign: none of it
  const c = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 320, h: 180, label: 'campaign' });
  const cv = await c.page.evaluate(() => ({ vils: !!__g.masterVils, hook: !!__g.masterBossArena, areas: !!__g.masterAreas, jp: !!__g.jobPlaces }));
  ok('campaign: no villages, no master maps, no duel hook', !cv.vils && !cv.hook && !cv.areas && !cv.jp, cv);
  ok('campaign: no page errors', c.errors.length === 0, c.errors.slice(0, 3));
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
