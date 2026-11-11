// combat93: the catalog's one-handed / dagger / pair bases as the game builds them (campaign + BETA ONLINE jobs), for the server's copy of
// the level-70 grips and the pair retirement (server/supabase/migrations/20261203120000_combat93_grips.sql: its c93_bases VALUES).
//   PORT=9803 node tests/combat93_bases.mjs [out.json] [--sql]   writes { bases, vectors } (vectors: pair id -> catalog.js halfOf, and
//   whole heroes through splitPairsSave), which tests/combat93_sql.mjs replays against the SQL; --sql also rewrites the migration's VALUES
import { serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { writeFile, readFile } from 'node:fs/promises';
const PORT = +(process.env.PORT || 9803), ARGS = process.argv.slice(2).filter((a) => a !== '--sql'), SQL = process.argv.includes('--sql'), OUT = ARGS[0] || '/dev/stdout';
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page } = await openGame(browser, PORT, { mode: 'online', lvl: 80, label: 'bases' });
  const out = await page.evaluate(async () => {
    const C = await import('/js/catalog.js');
    const CATS = new Set(['sword1', 'axe1', 'dagger', 'dualSword', 'dualAxe', 'rogPair']);
    const bases = C.BASE_IDS.map((b) => C.BASES[b]).filter((d) => CATS.has(d.cat)).map((d) => ({ id: d.id, cat: d.cat, lvl: d.lvl, max: d.max, kind: d.kind, set: d.setId || null, job: d.job || null, sig: !!d.signature, retired: !!d.retired }));
    const pairs = bases.filter((d) => d.retired), vectors = { half: [], hero: [] };
    for (const d of pairs) for (const L of [d.lvl, Math.min(d.max, d.lvl + 7), d.max]) for (const g of [0, 1, 2]) { const id = C.makeId(d.id, L, g); vectors.half.push([id, C.halfOf(id)]); }
    const P = pairs.map((d) => C.makeId(d.id, d.lvl, 0)), S = bases.find((d) => d.cat === 'sword1' && d.kind === 'set');
    const sword = C.makeId(S.id, S.lvl, 0);
    const heroes = [
      { weapon: P[0], weapons: [P[0], sword], spare: { [P[0]]: 2 }, gear: { shield: null, head: null }, newWeapons: [P[0]] },
      { weapon: sword, weapons: [sword, P[1], P[2]], spare: { [sword]: 1 }, gear: { shield: null }, newWeapons: [] },
      { weapon: P[P.length - 1], weapons: [P[P.length - 1]], gear: { shield: 'x_shield' } },
      { weapon: sword, weapons: [sword], spare: {}, gear: {} },
    ];
    for (const h of heroes) { const r = C.splitPairsSave(h); vectors.hero.push([h, { weapon: r.weapon, weapons: r.weapons, spare: r.spare, gear: r.gear, newWeapons: r.newWeapons || h.newWeapons }]); }
    const cad = {}; for (const st of ['blade', 'twohand', 'polearm', 'spear', 'dual', 'dagger', 'dagger2', 'staff', 'wand', 'bow', 'greatbow']) { const sp = C.TEMPO_FIT[st]; if (sp) cad[st] = { tempo: sp, combo: +C.comboTime(st, sp).toFixed(3), weight: +C.styleRate(st, sp).toFixed(3), hits: +C.hitsPerSec(st, sp).toFixed(3) }; }
    return { bases, vectors, GRIP_LEVEL: C.GRIP_LEVEL, DUAL_GRIP: C.DUAL_GRIP, cad };
  });
  await writeFile(OUT, JSON.stringify(out, null, 1));
  if (SQL) {
    const f = ROOT + '/server/supabase/migrations/20261203120000_combat93_grips.sql', src = await readFile(f, 'utf8');
    const q = (v) => (v == null ? 'null' : typeof v === 'boolean' || typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
    const rows = out.bases.map((d, i) => `(${[d.id, i, d.cat, d.lvl, d.max, d.kind, d.set, d.job, d.sig, d.retired].map(q).join(', ')})`).join(',\n');
    const re = /(-- c93 bases begin[^\n]*\n)[\s\S]*?(-- c93 bases end\n)/;
    if (!re.test(src)) throw new Error('markers not found');
    await writeFile(f, src.replace(re, (_, a, b) => a + rows + '\n' + b));
    console.log('wrote', out.bases.length, 'rows into', f);
  }
  console.log('cadence', JSON.stringify(out.cad), 'DUAL_GRIP', JSON.stringify(out.DUAL_GRIP)); console.log('bases', out.bases.length, 'pairs', out.bases.filter((d) => d.retired).length, 'half vectors', out.vectors.half.length);
} finally { await browser.close(); srv.close?.(); }
