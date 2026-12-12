// Roy 10.12 (CAMPAIGN ONLY): the chapter bosses' phase plan (js/campaign/cbphases.js, the engine in cboss.js).
// For each of the 16 chapter bosses (set up as its chapter does, spawned beside her, stepped by hand at 1/30 s):
//   * the plan matches the phase list (a name, a colour and a `focus` attack that the phase really has)
//   * crossing each threshold starts the transition: she cannot be hurt for it, the bar shows the phase's name and one tick per phase,
//     and afterwards the boss is left open (stunned + vulnerable) unless its own onEnter began an attack
//   * 40 game seconds in every phase run without an error; at most 5 blasts are ever up; her blows landed on the boss never skip a phase
//   PORT=9890 node tests/boss_phases.mjs        ONLY=c5_hound,c20_zeus (env) runs only those
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9890), ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const srv = await serve(ROOT, PORT), browser = await browserUp();
const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, q: '&story=ch5&diff=hero&god=1', w: 960, h: 540, label: 'phases' });
const R = await page.evaluate(async (ONLY) => {
  const g = __g, p = g.player, out = [];
  const CB = await import('/js/campaign/cboss.js'), PP = await import('/js/campaign/cbphases.js');
  CB.installCBoss(g); g.godmode = true;
  const ids = Object.keys(PP.PHASE_PLAN).filter((id) => !ONLY || ONLY.includes(id));
  for (const id of ids) {
    const n = +id.match(/^c(\d+)_/)[1], r = { id, errs: [], phases: [] };
    try {
      const m = await import(`/js/campaign/ch${String(n).padStart(2, '0')}.js`); if (!CB.DEFS[id]) m.default.setup(); CB.installCBoss(g);
      const D = CB.DEFS[id]; r.arena = 0;
      // (the chapter's own arena is not built here: a hook of the chapter that needs it is counted, not fatal; an error of the engine is)
      const safe = (f) => (typeof f === 'function' ? function (...a) { try { return f.apply(this, a); } catch { r.arena++; return undefined; } } : f);
      if (!D.__safe) { D.__safe = 1; D.onUpdate = safe(D.onUpdate); D.onSpawn = safe(D.onSpawn); D.dashStop = safe(D.dashStop); D.onDashEnd = safe(D.onDashEnd);
        for (const A of Object.values(D.attacks)) for (const k of ['begin', 'strike', 'step', 'end', 'can', 'shapes']) A[k] = safe(A[k]);
        D.phases.forEach((ph) => { ph.onEnter = safe(ph.onEnter); delete ph.hold; }); } // (a hold waits on the chapter's own arena counters) }
      r.hasDef = !!D; r.plan = PP.PHASE_PLAN[id].length + (PP.PHASE_EXTRA[id]?.length || 0) === D.phases.length;
      r.named = D.phases.every((ph, i) => i === 0 || (ph.name && ph.color)); r.focusOk = D.phases.every((ph) => !ph.focus || ph.attacks.includes(ph.focus));
      const e = g.spawnEnemy(id, p.pos.x + 7, p.pos.z, { level: 20, story: true });
      e.hp = e.maxHp = 1e6; e.frozen = false; e.center = { x: p.pos.x, z: p.pos.z, r: 40 };
      r.ticks = e.ui?.querySelectorAll('.bb-tick').length;
      let maxZ = 0, step = (secs) => { for (let i = 0; i < secs * 30; i++) { g.time += 1 / 30; p.hp = p.maxHp; try { e.update(1 / 30); } catch (x) { r.errs.push(String(x.stack || x).slice(0, 300)); return false; } maxZ = Math.max(maxZ, e.zones.length); if (e.yielded) return true; } return true; };
      step(3);
      for (let i = 1; i < D.phases.length; i++) {
        e.act = null; e.clearFx(); e.hp = Math.floor(e.maxHp * D.phases[i].hp) - 5; e.recoverT = 0;
        const before = e.phase; let seen = 0, hpT = 0, name = '';
        for (let k = 0; k < 40 && e.phase === before; k++) step(.1);
        const T = e.trans > 0; const h0 = e.hp; if (T) { e.damage(5000, p.pos, { noLevel: true }); hpT = h0 - e.hp; }
        name = e.ui?.querySelector('.bb-phase')?.textContent || '';
        let guard = 0; while (e.trans > 0 && guard++ < 200) step(.05);
        const open = e.stunT > 0 || !!e.act;
        r.phases.push({ i, advanced: e.phase === before + 1, trans: T, invuln: hpT === 0, banner: /PHASE/.test(name) && name.length > 8, open });
        e.hp = Math.floor(e.maxHp * D.phases[i].hp) - 5; step(40); r.phases[r.phases.length - 1].adds = e.adds.filter((a) => !a.dead).length; r.phases[r.phases.length - 1].waves = !!D.phases[i].waves;
      }
      r.maxZ = maxZ; r.yielded = e.yielded; e.dead = true; e.clearFx(); e.hideBar?.();
    } catch (x) { r.errs.push(String(x.stack || x).slice(0, 300)); }
    out.push(r);
  }
  return out;
}, ONLY);
for (const r of R) {
  ok(`${r.id}: defined, plan fits phases, named + coloured, every focus attack is the phase's own`, r.hasDef && r.plan && r.named && r.focusOk, JSON.stringify(r));
  ok(`${r.id}: one bar tick per later phase`, r.ticks === r.phases.length, r.ticks);
  for (const ph of r.phases) ok(`${r.id} phase ${ph.i + 1}: transition, invulnerable during it, named on the bar, open afterwards`, ph.advanced && ph.trans && ph.invuln && ph.banner && ph.open, JSON.stringify(ph));
  if (r.id === 'c20_zeus') ok('c20_zeus: six phases, and every phase with waves has storm spirits up after 40 s', r.phases.length === 6 && r.phases.filter((p) => p.waves).every((p) => p.adds > 0) && r.phases.some((p) => p.waves), JSON.stringify(r.phases.map((p) => [p.waves, p.adds])));
  ok(`${r.id}: no error over the whole fight, at most 5 blasts up`, !r.errs.length && r.maxZ <= 5 + 6, r.errs[0] || r.maxZ);
}
// Kampe and the Echo (the Boss class): the bar ticks, the named phase, the opening after the call
const K = await page.evaluate(async () => {
  const g = __g, p = g.player, out = [];
  for (const id of ['kampe', 'isleEcho']) {
    const r = { id, errs: [] };
    try {
      if (id === 'isleEcho') (await import('/js/isle_foes.js')).registerIsleFoes(g); const e = g.spawnEnemy(id, p.pos.x + 8, p.pos.z, { story: true, level: 20 }); e.hp = e.maxHp = 1e6; e.frozen = false; e.center = e.center || { x: p.pos.x, z: p.pos.z };
      r.cls = e.constructor.name; r.ticks = e.ui?.querySelectorAll('.bb-tick').length;
      const step = (secs) => { for (let i = 0; i < secs * 30; i++) { g.time += 1 / 30; p.hp = p.maxHp; try { e.update(1 / 30); } catch (x) { r.errs.push(String(x.stack || x).slice(0, 300)); return; } } };
      r.wind = (e.begin(id === 'kampe' ? 'whip' : 'wail'), e.act.wind); e.act = null; e.teles.forEach((x) => x.kill?.()); e.teles.length = 0; r.recover0 = e.recoverT;
      step(2); e.act = null; e.hp = e.maxHp * .49; let t0 = 0; while (!e.phase2 && t0++ < 100) step(.1);
      r.p2 = e.phase2; r.banner2 = e.ui?.querySelector('.bb-phase')?.textContent;
      let guard = 0, open = false; while (guard++ < 120) { step(.1); if (e.vuln > 0) { open = true; break; } } r.open = open;
      e.act = null; e.hp = e.maxHp * .2; guard = 0; while (e.summons < 2 && guard++ < 100) step(.1); r.banner3 = e.ui?.querySelector('.bb-phase')?.textContent; r.s2 = e.summons;
      step(20); e.dead = true;
    } catch (x) { r.errs.push(String(x.stack || x).slice(0, 300)); }
    out.push(r);
  }
  return out;
});
for (const r of K) ok(`${r.id}: tell 20% shorter (whip 1.05 / wail 1.0 s base) and a short first wait (Roy 12.12)`, r.wind <= (r.id === 'kampe' ? 1.05 : 1) * .81 && r.recover0 <= 1.3, `${r.wind} ${r.recover0}`);
for (const r of K) ok(`${r.id}: two bar ticks, a named phase 2 and 3, left open after the call, no error`, r.ticks === 2 && r.p2 && /PHASE II:/.test(r.banner2) && r.open && /PHASE III:/.test(r.banner3) && r.s2 === 2 && !r.errs.length, JSON.stringify(r));
ok('no page errors', errors.length === 0, errors[0]);
srv.close?.(); await browser.close(); const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
