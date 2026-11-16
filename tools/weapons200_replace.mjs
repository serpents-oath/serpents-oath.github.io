// WEAPONS 200, the system side, item 1 (Roy 16.11: "replace all the weapons except the 3 of the start"): the server's copy of the
// mapping (server/supabase/migrations/20261220100000_weapons200_replace.sql), from the game itself (an online dev start with the
// switch on, so every job's catalog is registered):
//   private.w200_items   the 200 (data.js): base, class, category, level window
//   private.w200_old     every weapon / off hand of today that is replaced (js/weapons200/sources.js oldInfo): base, category, window
//   vectors              old ids (every base at its first, a middle and its last level, x 3 grades; forged ids; the starting weapons)
//                        -> the game's own answer (sources.js swapOf), replayed against the SQL by tests/wsys_replace_sql.mjs
//   PW_CORE=... PORT=9861 node tools/weapons200_replace.mjs [vectors.json] [--sql]     (--sql rewrites the migration's two VALUES blocks)
import { serve, browserUp, openGame, ROOT } from '../tests/jobs_testkit.mjs';
import { writeFile, readFile } from 'node:fs/promises';
const PORT = +(process.env.PORT || 9861), ARGS = process.argv.slice(2).filter((a) => a !== '--sql'), SQL = process.argv.includes('--sql');
const OUT = ARGS[0] || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/wsys/w200_replace.json';
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page } = await openGame(browser, PORT, { mode: 'online', lvl: 80, label: 'w200map', q: '&weapons200=1' });
  await page.waitForFunction(() => !!__g.weapons200?.sources, null, { timeout: 120000 });
  const out = await page.evaluate(async () => {
    const C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), D = await import('/js/weapons200/data.js'), R = await import('/js/weapons200/replace.js');
    const S = __g.weapons200.sources; S.sweep();
    const items = D.ROWS.map((r) => ({ base: r.base, n: r.n, cls: r.cls, cat: r.cat, lvl: r.lvl, mx: r.max }));
    const old = [];
    for (const b of C.BASE_IDS) { const d = C.BASES[b]; if (d.w200 || d.staffOnly || !R.KINDS[d.cat] || d.cat === 'arrows' || R.isKept(b)) continue; old.push({ base: b, cat: d.cat, lvl: d.lvl, mx: d.max }); }
    for (const id of [...Object.keys(W.WEAPONS), ...Object.keys(W.GEAR)]) { if (C.parseId(id) || /\^[el]$/.test(id)) continue; const i = S.oldInfo(id); if (i) old.push({ base: id, cat: i.cat, lvl: i.lvl, mx: 300 }); }
    const vec = [];
    for (const o of old) {
      const lv = [...new Set([o.lvl, Math.min(o.mx, o.lvl + 7), o.mx])];
      for (const L of lv) for (const g of [0, 1, 2]) {
        const id = C.parseId(o.base) ? C.makeId(o.base, L, g) : g ? o.base + ['', '^e', '^l'][g] : o.base;
        const m = S.swapOf(id); vec.push([id, m ? m.id : null, m ? m.n : 0]);
      }
    }
    for (const id of ['f~keres_scythe~37~4~h', 'f~tide_trident~120~0~ab', 'f~tide_trident~250~5~q', 'village_blade', 'village_spear^e', 'village_axe', 'sa_wpn_0001', 'sa_wpn_0050@60^l', 'battle_dress']) { const m = S.swapOf(id); vec.push([id, m ? m.id : null, m ? m.n : 0]); }
    return { items, old, vec };
  });
  await writeFile(OUT, JSON.stringify(out));
  if (SQL) {
    const f = ROOT + '/server/supabase/migrations/20261220100000_weapons200_replace.sql';
    let src = await readFile(f, 'utf8');
    const q = (v) => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
    const put = (tag, rows) => { const re = new RegExp(`(-- ${tag} begin[^\\n]*\\n)[\\s\\S]*?(-- ${tag} end\\n)`); if (!re.test(src)) throw new Error('markers ' + tag); src = src.replace(re, (_, a, b) => a + rows + '\n' + b); };
    put('w200 items', out.items.map((r) => `(${[r.base, r.n, r.cls, r.cat, r.lvl, r.mx].map(q).join(', ')})`).join(',\n'));
    put('w200 old', out.old.map((r) => `(${[r.base, r.cat, r.lvl, r.mx].map(q).join(', ')})`).join(',\n'));
    await writeFile(f, src); console.log('wrote', out.items.length, 'items and', out.old.length, 'old bases into', f);
  }
  console.log('items', out.items.length, 'old', out.old.length, 'vectors', out.vec.length, '->', OUT);
} finally { await browser.close(); srv.close?.(); }
