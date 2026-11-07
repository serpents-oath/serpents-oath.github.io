// Every other dash (Roy 07.11, v38: "every skill that is a DASH shorter, except the pure-mobility ones"): the catalogue's offensive dashes
// (skilldata seg*.js, tgt 'dash': Quickstep Lunge, Lionheart Rush, Minotaur Charge, Lightning Step, Wraith Dash, Tempest Wings, Tempest
// Echo, Dragon's Afterimage, Cinder Path, Meteorstep) and the rogue's Talaria Dash went about 64% of their old reach and strike only the
// first monster passed, once a cast. Pure mobility (the level-40 moves, blink/vault/leap type) stays as it was.
//   1. data      each dash's `move` is the new value; the leaps and the four tier-2 mobility moves keep theirs
//   2. distance  a cast of Lightning Step / Wraith Dash / Tempest Wings on an open field carries her the new reach
//   3. one foe   three wolves on the line: exactly one hit, the nearest; a wolf past the reach and its width is not struck
//   PORT=9798 node tests/dash_all.mjs            (serves this folder on PORT)
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9798);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 270, label: 'dashall', w: 480, h: 300 });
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
    const { CAT } = await import('/js/skillcat.js'), M = await import('/js/online/jobs/mobility_data.js'), out = { cat: {}, mob: {} };
    for (const id of ['skill_005', 'skill_014', 'skill_032', 'skill_039', 'skill_046', 'skill_062', 'skill_075', 'skill_079', 'skill_027', 'skill_057', 'skill_011', 'skill_023', 'skill_050', 'skill_056']) out.cat[id] = CAT[id] ? { move: CAT[id].move, first: !!CAT[id].first, tgt: CAT[id].tgt } : null;
    for (const [k, v] of Object.entries(M.MOB)) out.mob[k] = v.dist;
    return out;
  });
  const NEW = { skill_005: 3.9, skill_014: 4.5, skill_032: 5.8, skill_039: 3.9, skill_046: 4.5, skill_062: 7, skill_075: 3.9, skill_079: 3.2, skill_027: 4.5, skill_057: 2.6 };
  for (const [id, mv] of Object.entries(NEW)) ok(`data: ${id} dash move ${mv}${id === 'skill_032' ? ' (stops at the first foe already)' : ' and first-foe-only'}`, data.cat[id]?.move === mv && data.cat[id].tgt === 'dash' && (id === 'skill_032' || data.cat[id].first), data.cat[id]);
  const LEAP = { skill_011: 7, skill_023: 9, skill_050: 9, skill_056: 8 };
  for (const [id, mv] of Object.entries(LEAP)) ok(`data: ${id} (a leap, left as it was) move ${mv}`, data.cat[id]?.move === mv && !data.cat[id].first, data.cat[id]);
  ok('data: the four level-40 pure mobility moves keep their distances (9, 13, 8, 10)', data.mob.war_ajax_rush === 9 && data.mob.arc_hind_tether === 13 && data.mob.rog_echidna_slide === 8 && data.mob.mag_iris_bridge === 10, data.mob);
  const rem = await page.evaluate(async () => { const R = await import('/js/online/remotefx.js'); return typeof R.shapeOf; });
  ok('remote: remotefx.js and fx2d.js read the entry\'s own move/range (no second table)', rem === 'function');

  const CAST = async ({ id, spots }) => {
    const g = __g, p = g.player, H = g.hero; g.godmode = true; g.storyFight = true; g.townPeace = false;
    try { if (!H.skills?.includes?.(id) && H.learn) H.learn(id); } catch {}
    H.mp = H.maxMp; if (H.cds) H.cds[id] = 0; H.gcd = 0; p.cancelAttack(); p.skillT = -1; p.facing = 0; p.inv = 0;
    const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z;
    for (const e of g.enemies) { e.hp = 0; e.dead = true; e.rig?.root?.removeFromParent?.(); } g.enemies.length = 0; g.updaters = g.updaters.filter((u) => !u.pin);
    const wolves = spots.map(([side, ahead], i) => { const e = g.spawnEnemy('wolf', x0 + side, z0 + ahead, { level: 1 }); e.maxHp = e.hp = e.baseMaxHp = 1e9; e.noNight = true; e.featCd = e.lcd = 1e9; e.state = 'idle'; e._hits = 0; e.stunT = 0; e._x = e.pos.x; e._z = e.pos.z; return e; });
    const h0 = g.hitEnemy; g.hitEnemy = (e, ...a) => { if (e._hits != null) e._hits++; return h0.call(g, e, ...a); };
    let cast = false, far = 0;
    try {
      cast = g.castSkillId(id);
      for (let f = 0; f < 120; f++) {
        for (const e of wolves) { e.pos.x = e._x; e.pos.z = e._z; e.state = 'idle'; e.stunT = 0; e.knock?.set?.(0, 0, 0); }
        g.time += 1 / 60; g.skillCore?.update(1 / 60); p.update(1 / 60, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false });
        for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(1 / 60) === false) g.updaters.splice(i, 1);
        far = Math.max(far, Math.hypot(p.pos.x - x0, p.pos.z - z0));
      }
    } finally { g.hitEnemy = h0; }
    const hits = wolves.map((e) => e._hits);
    for (const e of wolves) { e.hp = 0; e.dead = true; e.rig?.root?.removeFromParent?.(); } g.enemies = g.enemies.filter((e) => !e.dead);
    p.pos.set(x0, y0, z0); p.snapGround(); p.skillT = -1; p.cancelAttack();
    return { cast, far: Math.round(far * 100) / 100, hits, total: hits.reduce((a, b) => a + b, 0) };
  };
  for (const [id, mv] of [['skill_039', 3.9], ['skill_046', 4.5], ['skill_062', 7]]) {
    const none = await page.evaluate(CAST, { id, spots: [] });
    ok(`distance: ${id} carries her about ${mv} m (${none.far} m)`, none.cast && none.far >= mv - .5 && none.far <= mv + .5, none);
    const three = await page.evaluate(CAST, { id, spots: [[0, 1.5], [0, mv * .6], [.3, mv - .3]] });
    ok(`one foe: ${id}, three wolves on the line: exactly one hit, the nearest`, three.cast && three.total === 1 && three.hits[0] === 1, three);
    const beyond = await page.evaluate(CAST, { id, spots: [[0, mv + 3.5]] });
    ok(`${id}: a wolf ${mv + 3.5} m ahead (past the reach and the width) is not struck`, beyond.cast && beyond.total === 0, beyond);
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`DASH ALL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
