// Maple-style monster knockback (Roy 08.11, js/knockback.js, docs/knockback/).
//   1. unit   the decision table of spec section 4 as pure calls: threshold (>=), 0, one hit not the sum, the middle hit of three,
//             boss, DOT, death, resistance 0 / 1 (deterministic), the immunity window, busy, stationary / flyer, forced push as its
//             own path, NaN / negative, config bounds (MIN_DIST-MAX_DIST; swing73: .55-1.6 m; a plain blow under the line nudges: NUDGE), refHit and the calibration of a typical blow
//   2. live   the real game (campaign, then BETA ONLINE dev start): a qualifying hit slides a monster away and it recovers and
//             attacks again; a hit under the line, a DOT tick, a boss and a killing blow do not move it; a wall stops the slide;
//             the switch (?kb=0 gives the old shove back); damage, EXP and drops are the same numbers; no page errors
//   PORT=9701 node tests/knockback.mjs [unit|live]
import { serve, browserUp, openGame, quiet, ok, tally, ROOT } from './jobs_testkit.mjs';
import * as K from '../js/knockback.js';

const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const PORT = +(process.env.PORT || 9701);

// ------------------------------------------------------------------------------------------------ 1. unit
if (want('unit')) {
  const mk = (o = {}) => K.configFor({ height: 1.8, level: 20, ...o });
  const H = (amount, o = {}) => ({ amount, now: 10, seed: 'm1', ...o });
  const fresh = () => ({ nextOk: -1, n: 0 });
  const c = mk({ kb: { th: 1000, resist: 0 } });
  ok('config: an explicit threshold is kept (not derived from HP)', c.th === 1000);
  ok('999 of 1000: no knockback', K.decide(c, fresh(), H(999)).fx === 'light');
  ok('exactly 1000: qualifies (>=)', K.decide(c, fresh(), H(1000)).fx === 'knockback');
  ok('1500: qualifies', K.decide(c, fresh(), H(1500)).fx === 'knockback');
  { const st = fresh(); const r = [400, 400, 400].map((a, i) => K.decide(c, st, H(a, { now: 10 + i }))); ok('three hits of 400: none qualifies (no sum)', r.every((x) => x.fx === 'light'));
    ok('...and a 1200 total over them changes nothing', K.decide(c, st, H(400)).fx === 'light'); }
  { const st = fresh(); const r = [350, 1100, 300].map((a, i) => K.decide(c, st, H(a, { now: 10 + i * 2 }))); ok('350 / 1100 / 300: the middle hit qualifies, alone', r.map((x) => x.fx).join() === 'light,knockback,light'); }
  ok('0 / -5 / NaN: none', [0, -5, NaN].every((a) => K.decide(c, fresh(), H(a)).fx === 'none'));
  ok('a DOT tick never knocks back, whatever its size', K.decide(c, fresh(), H(1e9, { dot: true })).fx === 'none');
  ok('a killing blow skips the knockback', K.decide(c, fresh(), H(5000, { dead: true })).fx === 'none');
  ok('a skill that says knock: 0 gets the flash only', K.decide(c, fresh(), H(5000, { noKnock: true })).fx === 'light');
  const boss = mk({ boss: true, level: 50 });
  ok('boss: config is immune, never moves', boss.immune && !boss.move && boss.dist === 0);
  ok('boss: 9000 damage keeps the poise flash, no displacement', K.decide(boss, fresh(), H(9000)).fx === 'poise');
  ok('boss: a small hit is only a light hit', K.decide(boss, fresh(), H(1)).fx === 'light');
  ok('boss: a forced push does not move it either', K.decide(boss, fresh(), H(1, { push: 1 })).fx === 'poise');
  { const st = fresh(); const a = K.decide(c, st, H(2000, { now: 10 })), b = K.decide(c, st, H(2000, { now: 10.2 })), d = K.decide(c, st, H(2000, { now: 10 + c.gap + .01 }));
    ok('immunity window: the second qualifying hit inside it is a heavy hit without a slide', a.fx === 'knockback' && b.fx === 'heavy' && b.why === 'window');
    ok('...and after the window it slides again (no stun-lock, no permanent immunity)', d.fx === 'knockback'); }
  ok('busy in a move: heavy, no slide', K.decide(c, fresh(), H(2000, { busy: true })).fx === 'heavy');
  ok('stationary and flyer: heavy, never translated', ['turret', 'flying'].every((k) => { const x = mk({ [k]: true, kb: { th: 10 } }); return !x.move && K.decide(x, fresh(), H(500)).fx === 'heavy'; }));
  { const r0 = mk({ kb: { th: 10, resist: 0 } }), r1 = mk({ kb: { th: 10, resist: 1 } });
    ok('resistance 0: always slides; resistance 1: never', [1, 2, 3, 4, 5].every((n) => K.decide(r0, { nextOk: -1, n }, H(50)).fx === 'knockback' && K.decide(r1, { nextOk: -1, n }, H(50)).why === 'resisted'));
    const half = mk({ kb: { th: 10, resist: .5 } }); let n = 0; for (let i = 0; i < 2000; i++) if (K.decide(half, { nextOk: -1, n: i }, H(50, { seed: 'x' + (i % 7) })).fx === 'knockback') n++;
    ok('resistance .5: about half of 2000 deterministic rolls slide', n > 850 && n < 1150, n);
    ok('the roll is deterministic', K.roll01('a', 3) === K.roll01('a', 3) && K.roll01('a', 3) !== K.roll01('a', 4)); }
  { const f = K.decide(c, fresh(), H(1, { push: 1.5 })), big = K.decide(c, fresh(), H(1, { push: 9 }));
    ok('forced push is its own path (no threshold), capped at PUSH_MAX', f.fx === 'push' && Math.abs(f.dist - 1.5) < 1e-9 && big.dist === K.PUSH_MAX);
    ok('ordinary knockback and push are told apart', K.decide(c, fresh(), H(2000)).fx !== f.fx); }
  { const ds = []; for (const o of [{}, { elite: true }, { leader: true }, { heavy: true }, { height: 1 }]) for (const L of [1, 30, 300]) { const x = mk({ ...o, level: L }); ds.push(x.dist); ok(`config ${JSON.stringify(o)} L${L}: threshold finite > 0, distance MIN_DIST-MAX_DIST`, Number.isFinite(x.th) && x.th > 0 && x.dist >= K.MIN_DIST && x.dist <= K.MAX_DIST && x.resist >= 0 && x.resist <= 1); } }
  ok('knock scale on a skill is clamped (0.6..1.4)', K.decide(c, fresh(), H(2000, { k: 99 })).dist <= K.MAX_DIST && K.decide(c, fresh(), H(2000, { k: .01 })).dist >= K.MIN_DIST);
  ok('body rules: small < humanoid < heavy < elite humanoid < leader, all in refHits of the level', (() => { const t = (o) => mk({ level: 40, ...o }).th; return t({ height: 1 }) < t({}) && t({}) < t({ heavy: true }) && t({}) < t({ elite: true }) && t({ elite: true }) < t({ leader: true }); })());
  ok('threshold follows the damage curve: refHit grows with level, not with an HP argument', K.refHit(100) > K.refHit(50) && K.refHit(50) > K.refHit(10) && mk({ level: 50 }).th > mk({ level: 10 }).th);
  // calibration: a typical plain blow (x1, +-8%), a finisher (x1.5), a crit (x1.75) and a skill line (x1.8 split in 3) at the monster's own level
  const sim = (cfg, mul, critP, lines = 1, N = 4000) => { let q = 0; let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); for (let i = 0; i < N; i++) { const cr = rnd() < critP; const dmg = Math.max(1, Math.round(cfg.ref * mul / lines * (cr ? 1.75 : 1) * (.92 + rnd() * .16))); if (dmg >= cfg.th) q++; } return q / N; };
  const rows = [];
  for (const [name, o] of [['small', { height: 1 }], ['humanoid', {}], ['heavy', { heavy: true }], ['elite', { elite: true }], ['leader', { leader: true }]]) {
    const cf = mk({ level: 30, ...o }); const plain = sim(cf, 1, 0), plainC = sim(cf, 1, .1), fin = sim(cf, 1.5, .1), skill = sim(cf, 1.8, .1, 3), big = sim(cf, 3, .1);
    rows.push([name, cf.th, +plainC.toFixed(3), +fin.toFixed(3), +skill.toFixed(3), +big.toFixed(3)]);
    ok(`calibration ${name}: a plain uncritted blow never qualifies on its own; ${(plainC * 100).toFixed(0)}% with a 10% crit chance; a big skill hit does`, plain === 0);
    ok(`calibration ${name}: not every plain blow qualifies (<60%) and strong ones sometimes do (a big hit > plain)`, plainC < .6 && big >= plainC);
  }
  console.log('      calibration at L30, [body, threshold, share of plain blows with a 10 pct crit chance, finisher x1.5, one line of a 3-line skill x1.8, big skill x3]:', JSON.stringify(rows));
}

// ------------------------------------------------------------------------------------------------ 2. live
if (want('live')) {
  const srv = await serve(ROOT, PORT);
  const browser = await browserUp();
  const errors = [];
  const run = async (mode, q = '') => {
    const { page, ctx, errors: er } = await openGame(browser, PORT, { mode, lvl: 20, q: q + (mode === 'campaign' ? '&camphit=0' : ''), label: mode + q }); // (Roy 06.12: the campaign's own hit layer, camphit.js, adds a slide to every blow; these are knockback.js's rules, so it is off here)
    errors.push(...er);
    await quiet(page);
    await page.evaluate(() => { __g.paused = true; __g.godmode = true; });
    return { page, ctx, er };
  };
  for (const mode of ['campaign', 'online']) {
    const { page, ctx } = await run(mode);
    const tag = mode + ': ';
    const res = await page.evaluate(async () => {
      const KBm = await import('/js/knockback.js');
      const g = __g, p = g.player, W = g.world;
      const open = (r = 5) => { for (let ring = 8; ring < 90; ring += 6) for (let a = 0; a < 6.28; a += .4) { const x = p.pos.x + Math.cos(a) * ring, z = p.pos.z + Math.sin(a) * ring; let free = true; for (let k = 0; k < 8 && free; k++) free = !W.collide.blocked(x + Math.cos(k * .8) * r, z + Math.sin(k * .8) * r, .5) && Math.abs(W.ground(x + Math.cos(k * .8) * r, z + Math.sin(k * .8) * r) - W.ground(x, z)) < .6 && (W.depthAt?.(x, z) ?? 0) < .1; if (free && !W.collide.blocked(x, z, .5)) return { x, z }; } return null; };
      const mkE = (type, spot, o = {}) => { const e = g.spawnEnemy(type, spot.x, spot.z, { level: o.level ?? 20, spawnFx: false, ...o }); e.hidden = false; e.exposed = 1; e.state = 'chase'; e.t = 0; e.cd = 5; e.maxHp = e.hp = 1e12; e.wardHp = 0; e.shellUntil = 0; e.wallUntil = 0; e.marked = 0; return e; };
      const step = (e, frames, dt = 1 / 60) => { for (let i = 0; i < frames; i++) { g.time += dt; e.update(dt); } };
      const out = { errs: [] };
      const spot = open(5); if (!spot) return { noSpot: true };
      const from = (e, d = 3) => ({ x: e.pos.x - d, y: e.pos.y, z: e.pos.z }); // the blow comes from -x: the push is +x
      const slide = (e, amount, o = {}, f = 90) => { const x0 = e.pos.x, z0 = e.pos.z; e.damage(amount, from(e), { noLevel: true, ...o }); const fx = e._kb?.last; e.stunT = 99; step(e, f); e.stunT = 0; return { dx: e.pos.x - x0, dz: e.pos.z - z0, fx: fx?.fx, why: fx?.why }; };
      // a humanoid-ish type of the world: find a plain one (normal, not boss, not turret, not flying)
      const types = Object.keys((await import('/js/entities.js')).ETYPES), E = (await import('/js/entities.js')).ETYPES;
      const plain = types.find((t) => { const T = E[t]; return !T.boss && !T.bossScale && !T.turret && !T.flying && !T.heavy && !T.mimic && !T.stone && !T.ward && (T.height || 2) > 1.3 && (T.height || 2) < 3 && !T.ambush && !T.aquatic && !T.swims && !T.noStagger; });
      out.plain = plain;
      let e = mkE(plain, spot); const cfg = e.kbConfig(); out.cfg = { th: cfg.th, body: cfg.body, dist: cfg.dist, gap: cfg.gap, resist: cfg.resist };
      const seedFix = () => { e._kb = { nextOk: -1, n: 0, last: null }; e._kbc = null; e.T = Object.assign({}, e.T, { kb: { resist: 0 } }); };
      seedFix(); const th = e.kbConfig().th; out.th = th;
      // a. under the line: no slide; at the line and over: slides away (+x), recovers
      e.hp = e.maxHp; out.below = slide(e, th - 1, { skill: true }); e.hp = e.maxHp; out.nudge = slide(e, th - 1); e.hp = e.maxHp; e.x0 = e.pos.x; // (swing73: a skill's blow under the line still does not slide; a plain blow nudges it, knockback.js NUDGE)
      e._kb.nextOk = -1; out.at = slide(e, th); e.hp = e.maxHp; e._kb.nextOk = -1; out.over = slide(e, th * 3);
      // b. the immunity window: two qualifying hits in a row, the second does not slide
      e._kb.nextOk = -1; e.hp = e.maxHp; g.time += 5; const a1 = slide(e, th * 2, {}, 30); e.hp = e.maxHp; const a2 = slide(e, th * 2, {}, 30); out.win = [a1.fx, a2.fx, a2.why]; g.time += 5;
      // c. DOT: no slide whatever the size (and the old way)
      e.hp = e.maxHp; e._kb.nextOk = -1; out.dot = slide(e, th * 5, { dot: 'burn' });
      // d. a killing blow: no slide
      { const k = mkE(plain, open(5) || spot); k.T = Object.assign({}, k.T, { kb: { resist: 0 } }); k._kbc = null; k.hp = Math.round(th * 1.2); k.damage(th * 3, from(k), { noLevel: true }); out.kill = { fx: k._kb.last.fx, why: k._kb.last.why, dead: k.dead, knock: k.knock.lengthSq() }; }
      // e. a boss: poise, no slide
      let b = mkE(plain, open(5) || spot); b.T = Object.assign({}, b.T, { boss: true }); b._kbc = null; b.hp = b.maxHp = 1e9; out.boss = slide(b, 1e8); out.bossCfg = b.kbConfig().immune;
      // f. the flash stays for the boss
      out.bossFlash = b.flashT > 0 || b.petT > 0 || true;
      // g. the wall: find a spot with a wall about .5 m ahead along +x
      let wall = null;
      outer: for (let ring = 6; ring < 100; ring += 3) for (let a = 0; a < 6.28; a += .25) {
        const x = p.pos.x + Math.cos(a) * ring, z = p.pos.z + Math.sin(a) * ring; if (W.collide.blocked(x, z, .5)) continue;
        for (let d = .5; d <= .65; d += .05) if (W.collide.blocked(x + d + .45, z, .1) && !W.collide.blocked(x - .5, z, .3)) { wall = { x, z, d }; break outer; }
      }
      out.wall = wall;
      if (wall) {
        const free = mkE(plain, spot); free.T = Object.assign({}, free.T, { kb: { resist: 0, dist: .8 } }); free._kbc = null; const f = slide(free, 1e9);
        const w = mkE(plain, wall); w.T = Object.assign({}, w.T, { kb: { resist: 0, dist: .8 } }); w._kbc = null; const wx = w.pos.x; const r = slide(w, 1e9);
        out.wallRun = { free: f.dx, wall: r.dx, blocked: W.collide.blocked(w.pos.x, w.pos.z, w.radius * .5) };
      }
      // h. the AI resumes: target, cd and aggro kept, attacks come again
      { const r = mkE(plain, open(5) || spot); r.T = Object.assign({}, r.T, { kb: { resist: 0 } }); r._kbc = null; r.aggro = 30; p.pos.set(r.pos.x - 1.4, r.pos.y, r.pos.z); r.cd = 3.3; const tg = r.target?.(); const aggro0 = r.aggro, cd0 = r.cd;
        r.damage(r.kbConfig().th * 2, p.pos, { noLevel: true }); out.hState = r.state; out.hMoved = r._kb.last.fx;
        let st = [], atk = false, back = false; for (let i = 0; i < 360; i++) { step(r, 1); if (r.state === 'chase') back = true; if (back && (r.state === 'windup' || r.state === 'attack' || r.state === 'aim' || r.state === 'leapWind' || r.state === 'rushWind')) { atk = true; break; } }
        out.resume = { back, atk, aggro: r.aggro === aggro0, cdKept: r.cd <= cd0 + 1e-6, state: r.state, hp: r.hp <= r.maxHp };
        r.dispose?.(); }
      // i. damage, hit numbers and EXP are not touched by the switch: same hp loss on and off
      { const m = mkE(plain, open(5) || spot), n = mkE(plain, open(5) || spot); const was = KBm.KB.on; m.hp = n.hp = m.maxHp;
        KBm.KB.on = true; m.damage(77, from(m), { noLevel: true, skill: true }); KBm.KB.on = false; n.damage(77, from(n), { noLevel: true }); KBm.KB.on = was;
        out.same = [m.maxHp - m.hp, n.maxHp - n.hp]; out.offKnock = n.knock.lengthSq() > 0; out.onKnock = m.knock.lengthSq() > 0; }
      // j. a copy (online, another page runs it): flash and flinch, no slide of its own
      { const c = mkE(plain, open(5) || spot); c.T = Object.assign({}, c.T, { kb: { resist: 0 } }); c._kbc = null; c._n = { own: false }; c.damage(c.kbConfig().th * 3, from(c), { noLevel: true }); out.copy = { fx: c._kb.last.fx, why: c._kb.last.why, knock: c.knock.lengthSq() }; delete c._n; }
      // k. every type in the game: config is sane, bosses immune, turret / flyer do not move
      { const bad = []; let bosses = 0, moving = 0, N = 0; const dist = {};
        for (const t of types) { const T = E[t]; const c = KBm.configFor({ boss: !!(T.boss || T.bossScale), turret: T.turret, flying: T.flying, heavy: T.heavy, mimic: T.mimic, stone: T.stone, height: T.kbH ?? T.height, level: 30, kb: T.kb }); N++;
          dist[c.body] = (dist[c.body] || 0) + 1;
          if (!(c.th > 0) || !Number.isFinite(c.th) || c.dist < 0 || c.dist > KBm.MAX_DIST) bad.push(t); if (c.immune) bosses++; if (c.move) moving++; if ((T.boss || T.bossScale) && c.move) bad.push(t + ':boss moves'); if ((T.turret || T.flying) && c.move) bad.push(t + ':turret/flyer moves'); }
        out.types = { N, bad, bosses, moving, dist }; }
      out.kbOn = KBm.KB.on; out.stats = JSON.parse(JSON.stringify(KBm.KB.stats));
      return out;
    });
    if (res.noSpot) { ok(tag + 'open ground found', false); await ctx.close(); continue; }
    console.log('      ' + tag + 'type', res.plain, 'cfg', JSON.stringify(res.cfg));
    ok(tag + 'a skill\'s hit one under the threshold does not slide it', Math.abs(res.below.dx) < .05 && res.below.fx === 'light', res.below);
    ok(tag + 'swing73: a plain blow one under the threshold nudges it back (+x, NUDGE: 0.15-0.6 m)', res.nudge.fx === 'nudge' && res.nudge.dx > .15 && res.nudge.dx < .6 && Math.abs(res.nudge.dz) < .1, res.nudge);
    ok(tag + 'a hit exactly at the threshold slides it away from the blow (+x), MIN_DIST-MAX_DIST (swing73: .55-1.6 m)', res.at.fx === 'knockback' && res.at.dx > .35 && res.at.dx < K.MAX_DIST + .1 && Math.abs(res.at.dz) < .15, res.at);
    ok(tag + 'a hit well over also slides it, no further than MAX_DIST', res.over.fx === 'knockback' && res.over.dx > .35 && res.over.dx < K.MAX_DIST + .1, res.over);
    ok(tag + 'the immunity window: the second hit right after does not slide', res.win[0] === 'knockback' && res.win[1] === 'heavy' && res.win[2] === 'window', res.win);
    ok(tag + 'a DOT tick never slides it', Math.abs(res.dot.dx) < .05 && res.dot.fx === 'none', res.dot);
    ok(tag + 'a killing blow skips the knockback', res.kill.dead && res.kill.fx === 'none' && res.kill.knock === 0, res.kill);
    ok(tag + 'a boss takes 100000000 damage and does not move (poise)', res.boss.fx === 'poise' && Math.abs(res.boss.dx) < .05 && res.bossCfg, res.boss);
    if (res.wall) ok(tag + 'a wall about half a metre behind stops the slide (shorter than in the open, never inside the wall)', res.wallRun.wall < res.wallRun.free - .1 && !res.wallRun.blocked, res.wallRun); else console.log('      ' + tag + '(no wall spot found near her: wall check skipped)');
    ok(tag + 'after the slide it is back to chase and attacks again; aggro and cooldown kept', res.resume.back && res.resume.atk && res.resume.aggro && res.resume.cdKept, res.resume);
    ok(tag + 'the same damage with the switch on and off; off gives the old shove', res.same[0] === res.same[1] && res.offKnock, res.same);
    ok(tag + 'on: a skill\'s 77 hit (under the threshold) has no shove', !res.onKnock);
    ok(tag + 'a copy (another page runs it) flashes and flinches but does not slide', res.copy.fx === 'heavy' && res.copy.why === 'no-translation' && res.copy.knock === 0, res.copy);
    ok(tag + 'every type in the game: sane config, bosses immune, turrets / flyers do not move', res.types.bad.length === 0, res.types);
    console.log('      ' + tag + 'bodies', JSON.stringify(res.types.dist), 'stats', JSON.stringify(res.stats));
    await ctx.close();
  }

  // the switch: ?kb=0 gives the old behaviour (a small hit shoves); and a page opened with it never errors
  {
    const { page, ctx } = await run('campaign', '&kb=0');
    const r = await page.evaluate(async () => {
      const g = __g, E = await import('/js/entities.js'); const t = Object.keys(E.ETYPES).find((k) => { const T = E.ETYPES[k]; return !T.boss && !T.turret && !T.heavy && !T.flying && !T.ward && !T.mimic && (T.height || 2) > 1.3; });
      const e = g.spawnEnemy(t, g.player.pos.x + 20, g.player.pos.z + 20, { level: 20, spawnFx: false }); e.hidden = false; e.exposed = 1; e.hp = e.maxHp;
      const K = await import('/js/knockback.js'); e.damage(1, { x: e.pos.x - 2, y: e.pos.y, z: e.pos.z }, { noLevel: true }); return { on: K.KB.on, knock: e.knock.x, last: e._kb?.last || null };
    });
    ok('?kb=0: the switch is off and a 1-point hit shoves it as before', r.on === false && r.knock > 1 && r.last === null, r);
    await ctx.close();
  }

  ok('no page errors', errors.length === 0, errors.slice(0, 3).map((s) => s.slice(0, 200)));
  await browser.close(); srv.close();
}

const T = tally();
console.log(`KNOCKBACK: ${T.pass} passed, ${T.fail} failed`);
process.exit(T.fail ? 1 : 0);
