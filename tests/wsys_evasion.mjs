// wsys item 3, EVASION BY THE LEVEL GAP (Roy 16.11: "a level-50 rogue with level-50 LUCK: a level-50 monster misses maybe 1 in
// 10 blows, a level-7 monster 9 in 10; that logic at every level"). js/online/balance.js evadeChance (live game, not behind a switch).
//   math   Roy's two anchors, monotonic in the gap and in LUK, under 10% above her and 0 from 20 above (as before), the same law
//          at every level, elite / boss / blind as before, the before -> after table printed
//   game   an online dev start at level 80: the unspent points into LUK, then 1000 blows a gap through Player.damage (the real
//          path: entities.js -> g.jobs.evade -> evadeChance): the measured rate is the formula's
//   node tests/wsys_evasion.mjs [math|game]      Env: PORT (default 9851), PW_CORE, CHROMIUM
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9851);
const B = await import(path.join(ROOT, 'js/online/balance.js'));
const { evadeChance } = B;
// the formula before this change (spec 3.6), for the table only
const before = (luk, L, m) => { const pts = 8 * (L - 1), r = pts > 0 ? Math.min(1, luk / pts) : 0, D = L - m; return D <= -20 || r <= 0 ? 0 : Math.min(.99, 1 - Math.pow(.1, r * (D + 20) / 45)); };
const on = (L) => .75 * 8 * (L - 1);

if (want('math')) {
  ok(`math: level 50, on-level LUK, a level-50 monster misses ${(100 * evadeChance(on(50), 50, 50)).toFixed(1)}% (Roy: ~1 in 10)`, Math.abs(evadeChance(on(50), 50, 50) - .1) < .01);
  ok(`math: level 50, on-level LUK, a level-7 monster misses ${(100 * evadeChance(on(50), 50, 7)).toFixed(1)}% (Roy: ~9 in 10)`, Math.abs(evadeChance(on(50), 50, 7) - .9) < .01);
  let bad = [];
  for (const L of [10, 30, 50, 110, 180, 280]) {
    for (let m = 1; m < L + 25; m++) if (evadeChance(on(L), L, m) + 1e-12 < evadeChance(on(L), L, m + 1)) bad.push(`L${L} m${m}`);
    if (Math.abs(evadeChance(on(L), L, L) - .1) > .01) bad.push(`L${L} same`);
    for (const d of [1, 10, 19]) { const v = evadeChance(on(L), L, L + d); if (!(v > 0 && v < .1)) bad.push(`L${L} +${d}: ${v}`); }
    if (evadeChance(on(L), L, L + 20) !== 0) bad.push(`L${L} +20`);
  }
  ok('math: at 10 30 50 110 180 280: monotonic in the gap, ~10% at the same level, 0-10% up to 19 above, 0 from 20 above', !bad.length, bad.slice(0, 8).join('; '));
  bad = [];
  for (const d of [-10, 0, 10, 25, 43]) { const a = [0, .25, .5, .75, 1, 1.33].map((k) => evadeChance(k * on(50), 50, 50 - d)); if (a.some((v, i) => i && v + 1e-12 < a[i - 1])) bad.push(d); if (a[0] !== 0) bad.push('zero'); }
  ok('math: more LUK more evasion at every gap, none with no LUK', !bad.length, bad.join(' '));
  ok('math: boss x.5, elite x.75 (as before)', Math.abs(evadeChance(on(50), 50, 50, { boss: true }) - .5 * evadeChance(on(50), 50, 50)) < 1e-12 && Math.abs(evadeChance(on(50), 50, 50, { elite: true }) - .75 * evadeChance(on(50), 50, 50)) < 1e-12);
  ok('math: a mage (17% of her points in LUK, her secondary) gets a little: 1-4% near her level', evadeChance(.17 * 8 * 49, 50, 50) > .01 && evadeChance(.17 * 8 * 49, 50, 45) < .05);
  console.log('\n| gap (her level - the monster\'s) | before | after |\n|---|---|---|');
  for (const d of [-20, -10, -5, 0, 5, 10, 20, 30, 43, 60]) console.log(`| ${d} | ${(100 * before(on(50), 50, 50 - d)).toFixed(0)}% | ${(100 * evadeChance(on(50), 50, 50 - d)).toFixed(0)}% |`);
  console.log();
}

if (want('game')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 80, label: 'wsys-evasion' });
    await quiet(page); await freshServer(page);
    const r = await page.evaluate(async () => {
      const g = __g, p = g.player, H = g.hero, S = g.onlineStats, A = S.alloc || {};
      const left = S.unspent | 0; const res = await S.spend({ luk: left });
      const run = (lvl, o = {}, n = 1000) => {
        const e = g.spawnEnemy('wolf', p.pos.x + 3, p.pos.z, { level: lvl }); if (o.boss) e.boss = true;
        let miss = 0;
        for (let i = 0; i < n; i++) { p.inv = 0; p.hurtUntil = -1; p.block = false; p.riposte = null; H.hp = H.maxHp; p.dead = false; if (p.damage(1, e.pos, { src: e }) === false) miss++; }
        e.dead = true; g.enemies.splice(g.enemies.indexOf(e), 1); p.knock?.set?.(0, 0, 0);
        return miss / n;
      };
      const L = H.level, gaps = [-25, -10, 0, 10, 25, 43], out = { spent: res, luk: S.alloc?.luk, L, rows: [] };
      for (const d of gaps) out.rows.push({ d, got: run(L - d), want: S.evade(L - d) });
      out.boss = { got: run(L, { boss: true }), want: S.evade(L, { boss: true }) };
      return out;
    });
    ok(`game: the unspent points went into LUK (${r.luk} at level ${r.L})`, r.luk > 0, r.spent);
    for (const x of r.rows) ok(`game: gap ${x.d}: ${(100 * x.got).toFixed(1)}% evaded, formula ${(100 * x.want).toFixed(1)}%`, Math.abs(x.got - x.want) < .035);
    ok(`game: a boss of her level: ${(100 * r.boss.got).toFixed(1)}%, formula ${(100 * r.boss.want).toFixed(1)}%`, Math.abs(r.boss.got - r.boss.want) < .03);
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}
const { pass, fail } = tally(); console.log(`WSYS EVASION: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
