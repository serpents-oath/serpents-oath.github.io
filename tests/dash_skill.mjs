// Hermes' Stride (`dash`, the first skill) after Roy 07.11 (v38): "the DASH must be shorter in distance, and must not be able
// to hit several monsters together". weapons.js SKILLS.dash range 4.5 (was 7); skills.js dash strikes only the first monster
// passed (the one nearest the start along the line), once a cast. The real engine in headless Chromium (campaign, an open
// field, her update stepped at 60 fps as tests/attack_speed.mjs), pinned unkillable wolves, g.hitEnemy counted per wolf:
//   1. data     range 4.5, width 1.5 as it was, the power untouched; the description says 4.5 m and one monster (he/en/es)
//   2. distance a cast carries her about 4.5 m on flat ground (not 7)
//   3. one foe  three wolves on the line at 1.5, 3 and 4.2 m: exactly one hit, the one at 1.5 m; two at 3 and 4.2 m: the one
//               at 3 m; one wolf at 7.5 m (past the dash and its width): none
//   4. remote   the shape other players see (online/remotefx.js) and the 2D layer (fx2d.js) read the same 4.5 m
//   PORT=9797 node tests/dash_skill.mjs            (serves this folder on PORT)
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9797);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, label: 'dash', w: 480, h: 300 });
  await quiet(page);
  const spot = await page.evaluate(async () => {
    const g = __g, p = g.player, W = g.world, C = await import('/js/skillcore.js');
    for (let r = 60; r < 600; r += 20) for (let a = 0; a < 6.28; a += .4) {
      const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r, y0 = W.ground(x, z); let ok = !g.townAt?.(x, z, 30) && y0 > .5;
      for (let k = 0; ok && k < 30; k++) { const b = k / 30 * 6.28, d = 3 + (k % 3) * 4, X = x + Math.sin(b) * d, Z = z + Math.cos(b) * d; if (C.blockedAt(g, X, Z) || Math.abs(W.ground(X, Z) - y0) > .5 || (W.depthAt?.(X, Z) || 0) > .05) ok = false; }
      if (ok) { await g.teleport(x, z); return { x: Math.round(x), z: Math.round(z) }; }
    }
    return null;
  });
  await sleep(2500);
  ok('an open, flat field out of town', !!spot, spot);
  const data = await page.evaluate(async () => {
    const { SKILLS } = await import('/js/weapons.js'), F = await import('/js/fx2d.js'), R = await import('/js/online/remotefx.js'), s = SKILLS.dash;
    return { range: s.range, width: s.width, power: s.power, he: s.desc.he, en: s.desc.en, es: s.desc.es, shape: R.shapeOf(s), fx2dRange: F.recipeOf?.('dash')?.range ?? null };
  });
  ok('data: SKILLS.dash range 4.5 (was 7), width 1.5 as it was, a power (read through skillrules\' x.8 getter, untouched)', data.range === 4.5 && data.width === 1.5 && data.power > 1 && data.power < 1.5, { range: data.range, width: data.width, power: data.power });
  ok('data: the description says 4.5 m and the first monster (he / en / es)', /4\.5/.test(data.he) && /הראשונה/.test(data.he) && /4\.5 m/.test(data.en) && /first monster/.test(data.en) && /4,5 m/.test(data.es) && /primer monstruo/.test(data.es), { he: data.he, en: data.en, es: data.es });
  ok('remote: other players see it as a dash streak; the 2D layer reads its 4.5 m', data.shape === 'dash' && (data.fx2dRange == null || data.fx2dRange === 4.5), { shape: data.shape, fx2dRange: data.fx2dRange });

  // a cast with wolves at these [side, ahead] spots; returns her distance and the hits per wolf
  const CAST = async (spots) => {
    const g = __g, p = g.player, H = g.hero; g.godmode = true; g.storyFight = true; g.townPeace = false;
    if (!H.skills?.includes?.('dash') && H.learn) H.learn('dash');
    H.mp = H.maxMp; H.cds.dash = 0; H.gcd = 0; p.cancelAttack(); p.skillT = -1; p.facing = 0; p.inv = 0;
    const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z;
    for (const e of g.enemies) { e.hp = 0; e.dead = true; e.rig?.root?.removeFromParent?.(); } g.enemies.length = 0; g.updaters = g.updaters.filter((u) => !u.pin);
    const wolves = spots.map(([side, ahead], i) => { const e = g.spawnEnemy('wolf', x0 + side, z0 + ahead, { level: 1 }); e.maxHp = e.hp = e.baseMaxHp = 1e9; e.noNight = true; e.featCd = e.lcd = 1e9; e.state = 'idle'; e._tid = i; e._hits = 0; e.stunT = 0; e._x = x0 + side; e._z = z0 + ahead; return e; });
    const h0 = g.hitEnemy; g.hitEnemy = (e, ...a) => { if (e._hits != null) e._hits++; return h0(e, ...a); };
    let cast = false, far = 0;
    try {
      cast = g.castSkillId('dash');
      for (let f = 0; f < 150; f++) {
        for (const e of wolves) { e.pos.x = e._x; e.pos.z = e._z; e.state = 'idle'; e.stunT = 0; e.knock?.set?.(0, 0, 0); }
        g.time += 1 / 60; p.update(1 / 60, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false });
        for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(1 / 60) === false) g.updaters.splice(i, 1);
        far = Math.max(far, Math.hypot(p.pos.x - x0, p.pos.z - z0));
      }
    } finally { g.hitEnemy = h0; }
    const hits = wolves.map((e) => e._hits);
    for (const e of wolves) { e.hp = 0; e.dead = true; e.rig?.root?.removeFromParent?.(); } g.enemies = g.enemies.filter((e) => !e.dead);
    p.pos.set(x0, y0, z0); p.snapGround(); p.skillT = -1; p.cancelAttack();
    return { cast, far: Math.round(far * 100) / 100, hits, total: hits.reduce((a, b) => a + b, 0) };
  };
  const none = await page.evaluate(CAST, []);
  ok(`distance: a cast on an open field carries her about 4.5 m (${none.far} m), not 7`, none.cast && none.far >= 4.1 && none.far <= 4.9, none);
  const three = await page.evaluate(CAST, [[0, 1.5], [0, 3], [.3, 4.2]]);
  ok('one foe: wolves at 1.5, 3 and 4.2 m on the line: exactly one hit, the first passed (1.5 m)', three.cast && three.total === 1 && three.hits[0] === 1, three);
  const two = await page.evaluate(CAST, [[0, 3], [.3, 4.2]]);
  ok('one foe: wolves at 3 and 4.2 m: the one at 3 m only', two.cast && two.total === 1 && two.hits[0] === 1, two);
  const beyond = await page.evaluate(CAST, [[0, 7.5]]);
  ok('a wolf at 7.5 m (past the 4.5 m dash and its 1.5 m width): not struck (at 7 m it was)', beyond.cast && beyond.total === 0, beyond);
  const twice = await page.evaluate(CAST, [[0, 2], [0, 2.6]]);
  ok('two wolves side by side at 2 and 2.6 m: still one hit', twice.cast && twice.total === 1 && twice.hits[0] === 1, twice);
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`DASH SKILL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
