// ETC (Roy 19.11, the "monster drops v1" files; he chose "new names on the existing: the existing items get the names and
// the look from the files, and only what is missing is added. Quests, recipes and players' bags are not harmed").
// js/etc.js, js/monsterdb.js registerItems / LATE, js/species/kit.js matIcon, 20261225100000_etc_trophies.sql.
// In node, no browser (tests/etc_kit.mjs boots the tables once per mode), against tests/etc_baseline.json: the same report
// taken from master before this round (node tests/etc_names.mjs --baseline <a checkout of that master>).
//   ids      no item id of before is gone or changed kind, rarity or price; the only new ids are the five late trophies
//   rates    every species' drop table is the same, row for row; js/drops.js DROPS is the same; seeded rolls of lootFor,
//            killDrops and bossDrops give the same loot (no gear, potion or coin rate changed)
//   quests   every collect step of before is still there with the same item and amount; its item is a real item with the
//            same names as before; it has a source (the quest's own quarry, pickups or elites, or a species table)
//   names    every material and trophy has Hebrew, English and Spanish names; the files' names are on the 14 shared
//            materials and on every listed species' signature trophy ("<species> <word>"), none with a generator tag
//   icons    every material and trophy builds a model (no broken part); each family of the files has its own silhouette;
//            a signature trophy carries gold (richer than a common), a high-level one a lit part
//   late     Mormo and the four of the Isle of No Return leave their rows' materials and their trophy, and are still not
//            species (no META entry: no AI profile, no leader)
//   server   every id a kill can leave online is on private.ac_items in the repo's migrations
//   node tests/etc_names.mjs [ids|rates|quests|names|icons|late|server]
// Prints one line per check and "ETC NAMES: n passed, m failed"; exits 1 on any failure.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..'), BASE = path.join(HERE, 'etc_baseline.json');
const args = process.argv.slice(2);
const table = (mode, root = ROOT) => JSON.parse(execFileSync('node', [path.join(HERE, 'etc_kit.mjs'), mode, root], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const slim = (T) => ({ items: Object.fromEntries(Object.entries(T.items).map(([id, I]) => [id, [I.kind, I.rarity, I.price, I.name?.en ?? null, I.name?.he ?? null]])),
  meta: Object.fromEntries(Object.entries(T.meta).map(([id, M]) => [id, M.drops.map((d) => d.join(':')).join(' ')])), drops: T.drops, rolls: T.rolls, collect: T.collect.map((c) => [c.q, c.i, c.item, c.n]), quests: T.quests });
if (args[0] === '--baseline') { // (taken once, from the master this round started on)
  const root = path.resolve(args[1] || ROOT); writeFileSync(BASE, JSON.stringify({ campaign: slim(table('campaign', root)), online: slim(table('online', root)) }) + '\n');
  console.log('wrote', BASE); process.exit(0);
}
const want = (s) => !args.length || args.includes(s);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info).slice(0, 700) : ''}`); };

const B0 = JSON.parse(readFileSync(BASE, 'utf8'));
const NOW = { campaign: table('campaign'), online: table('online') };
const ETC = await import(pathToFileURL(path.join(ROOT, 'js/etc.js')).href);
const LATE = ['mormo', 'isleDrowned', 'isleSquall', 'isleCyclops', 'isleEcholing'];
const OLD10 = ['wolf_pelt', 'harpy_feather', 'golden_apple', 'boar_tusk', 'serpent_scale', 'minotaur_horn', 'wool', 'goat_horn', 'deer_hide', 'raw_meat'];

for (const mode of ['campaign', 'online']) {
  const T = NOW[mode], B = B0[mode], S = slim(T), trophies = Object.entries(T.items).filter(([, I]) => I.kind === 'trophy');
  if (want('ids')) {
    const gone = Object.keys(B.items).filter((id) => !S.items[id]), changed = Object.keys(B.items).filter((id) => S.items[id] && B.items[id].slice(0, 3).join() !== S.items[id].slice(0, 3).join());
    ok(`${mode} ids: none of the ${Object.keys(B.items).length} item ids of before is gone`, gone.length === 0, gone.slice(0, 10));
    ok(`${mode} ids: none changed its kind, rarity or price at the smiths`, changed.length === 0, changed.slice(0, 10));
    const added = Object.keys(S.items).filter((id) => !B.items[id]).sort();
    ok(`${mode} ids: the only new ids are the five late trophies`, JSON.stringify(added) === JSON.stringify(LATE.map((id) => 'sig_' + id).sort()), added);
    const renamed = Object.keys(B.items).filter((id) => S.items[id] && B.items[id][3] !== S.items[id][3]);
    ok(`${mode} ids: what was renamed is a material of js/etc.js COMMON or a signature trophy, nothing else (${renamed.length} renamed)`, renamed.every((id) => ETC.COMMON[id] || id.startsWith('sig_')) && renamed.length === (mode === 'online' ? 538 : 199), renamed.filter((id) => !ETC.COMMON[id] && !id.startsWith('sig_')).slice(0, 10));
  }
  if (want('rates')) {
    const diff = Object.keys({ ...B.meta, ...S.meta }).filter((id) => B.meta[id] !== S.meta[id]);
    ok(`${mode} rates: the ${Object.keys(B.meta).length} species' drop tables are the same, row for row`, diff.length === 0, diff.slice(0, 10));
    ok(`${mode} rates: js/drops.js DROPS (weapons, gear, grades, the online divisor) is unchanged`, JSON.stringify(B.drops) === JSON.stringify(S.drops));
    const rd = Object.keys(B.rolls).filter((k) => B.rolls[k] !== S.rolls[k]);
    ok(`${mode} rates: seeded rolls of lootFor, killDrops and bossDrops give the same loot (${Object.keys(B.rolls).length} sets of 920 rolls)`, rd.length === 0 && Object.keys(S.rolls).length === Object.keys(B.rolls).length, rd);
  }
  if (want('quests')) {
    ok(`${mode} quests: the same ${B.quests} quests and ${B.collect.length} collect steps, each with its item and amount`, T.quests === B.quests && JSON.stringify(B.collect) === JSON.stringify(S.collect));
    const dropped = new Set(Object.values(T.meta).flatMap((M) => M.drops.map((d) => d[0])));
    const bad = T.collect.filter((c) => { const I = T.items[c.item]; return !I || !(c.hunt?.length || c.own || dropped.has(c.item) || (I.kind === 'quest' && (c.at || c.text))); });
    ok(`${mode} quests: every collect item is a real item and has a source (the quest's quarry, pickups or elites, or a species table)`, bad.length === 0, bad.map((c) => c.q + ':' + c.item));
    const ren = [...new Set(T.collect.map((c) => c.item))].filter((id) => B.items[id] && (B.items[id][3] !== S.items[id][3] || B.items[id][4] !== S.items[id][4]));
    ok(`${mode} quests: no item a quest asks for changed its name (the quests' own lines still read true)`, ren.length === 0, ren);
    ok(`${mode} quests: a collect step with no quarry of its own asks for something a species table leaves`, T.collect.filter((c) => !c.hunt && !c.own && T.items[c.item].kind === 'trophy').every((c) => dropped.has(c.item)));
  }
  if (want('names')) {
    const noName = trophies.filter(([, I]) => !['he', 'en', 'es'].every((l) => typeof I.name?.[l] === 'string' && I.name[l].trim().length > 1)).map(([id]) => id);
    ok(`${mode} names: all ${trophies.length} materials and trophies have Hebrew, English and Spanish names`, noName.length === 0, noName.slice(0, 10));
    ok(`${mode} names: the 14 shared materials carry the files' family names`, Object.entries(ETC.COMMON).every(([id, N]) => T.items[id].name.he === N[0] && T.items[id].name.en === N[1] && T.items[id].name.es === N[2]) && Object.keys(ETC.COMMON).length === 14);
    const sig = Object.entries(T.meta).map(([id, M]) => [id, M, T.items['sig_' + id]]);
    const off = sig.filter(([id, M, I]) => { const R = ETC.RARE[ETC.RARE_OF[id]]; return !R || !I || I.name.en !== M.name.en + ' ' + R[1] || I.name.he !== R[0] + ' של ' + M.name.he || I.name.es !== R[2] + ' de ' + M.name.en; }).map(([id]) => id);
    ok(`${mode} names: every one of the ${sig.length} species' signature trophies reads "<species> <the files' word>" in the three languages`, off.length === 0, off.slice(0, 10));
    ok(`${mode} names: no name keeps a generator tag ("Variant", brackets) or the old "Trophy"`, trophies.every(([id, I]) => !/Variant|\(|\)|\d\.\d/.test(I.name.en) && (!id.startsWith('sig_') || !/ Trophy$/.test(I.name.en))));
    ok(`${mode} names: the older hunting spoils the quests ask for keep their names`, OLD10.every((id) => !T.items[id] || (B.items[id][3] === T.items[id].name.en && B.items[id][4] === T.items[id].name.he)));
    const dup = Object.entries(trophies.filter(([id]) => !id.startsWith('sig_')).reduce((a, [, I]) => { a[I.name.en] = (a[I.name.en] || 0) + 1; return a; }, {})).filter(([, n]) => n > 1).map(([k]) => k);
    ok(`${mode} names: no two materials share an English name`, dup.length === 0, dup);
  }
  if (want('icons')) {
    const broken = trophies.filter(([, I]) => !I.model || I.model.bad || I.model.n < 2).map(([id, I]) => id + ':' + (I.model?.err || I.model?.n));
    ok(`${mode} icons: every material and trophy builds a model of two parts or more, none broken`, broken.length === 0, broken.slice(0, 10));
    const heavy = trophies.filter(([, I]) => I.monster && I.model.n > 14).map(([id, I]) => id + ':' + I.model.n);
    ok(`${mode} icons: no model of js/species/kit.js matIcon is more than 14 small parts (the same model lies on the ground as loot)`, heavy.length === 0, heavy.slice(0, 10));
    // one silhouette per family: the parts' list (shapes and sizes, not colours) of one trophy per RARE shape and of each renamed material
    const shapeSig = {}; for (const [id] of Object.entries(T.meta)) { const R = ETC.RARE[ETC.RARE_OF[id]], I = T.items['sig_' + id]; if (R && I && (T.meta[id].lv || 0) < ETC.GLOW_LV) shapeSig['rare ' + R[3]] ??= I.model.sig; }
    for (const [id, N] of Object.entries(ETC.COMMON)) if (N[3]) shapeSig['common ' + N[3]] = T.items[id].model.sig;
    for (const id of ['m_hide', 'm_feather', 'm_scale', 'm_bone', 'm_horn', 'm_chitin', 'm_fang', 'm_claw']) shapeSig['kept ' + id] = T.items[id].model.sig;
    const keys = Object.keys(shapeSig), same = keys.filter((a, i) => keys.some((b, j) => j > i && shapeSig[a] === shapeSig[b] && a.split(' ')[1] !== b.split(' ')[1]));
    ok(`${mode} icons: the families of the files are ${new Set(Object.values(shapeSig)).size} different silhouettes (${keys.length} looked at: shell is not carapace, metal is not stone, a vial is not an orb ...)`, same.length === 0 && new Set(Object.values(shapeSig)).size >= 22, same);
    const plain = Object.keys(T.meta).filter((id) => !(T.items['sig_' + id].model.gold > 0));
    ok(`${mode} icons: every species' signature trophy carries gold (drawn richer than a common material)`, plain.length === 0, plain.slice(0, 10));
    ok(`${mode} icons: no common material carries the trophies' gold`, Object.keys(T.items).filter((id) => id.startsWith('m_')).every((id) => T.items[id].model.gold === 0));
    if (mode === 'online') {
      const hi = Object.keys(T.meta).filter((id) => (T.meta[id].lv || 0) >= ETC.GLOW_LV), dark = hi.filter((id) => !(T.items['sig_' + id].model.glow > 0));
      const lowLit = Object.keys(T.meta).filter((id) => (T.meta[id].lv || 0) < ETC.GLOW_LV && !['essence', 'core'].includes(ETC.RARE[ETC.RARE_OF[id]][3]) && T.items['sig_' + id].model.glow > 0);
      ok(`online icons: the trophies of the ${hi.length} species of level ${ETC.GLOW_LV} and up have a lit part; below that only an essence or a core glows`, hi.length > 100 && dark.length === 0 && lowLit.length === 0, { dark: dark.slice(0, 8), lowLit: lowLit.slice(0, 8) });
    }
  }
  if (want('late')) {
    for (const id of LATE) { const L = T.late[id], I = T.items['sig_' + id];
      ok(`${mode} late: ${id} leaves materials and its trophy "${I?.name.en}", and is still not a species (no META entry)`, !L.meta && !T.meta[id] && Object.keys(L.got).length >= 2 && L.got['sig_' + id] > 300 && L.got['sig_' + id] < 500 && Object.keys(L.got).every((d) => T.items[d]) && !!I?.model && !I.model.bad, L.got); }
  }
}
if (want('server')) {
  const dir = path.join(ROOT, 'server/supabase/migrations'), listed = new Map();
  for (const f of readdirSync(dir)) { const s = readFileSync(path.join(dir, f), 'utf8'); for (const m of s.matchAll(/-- (ac_\w+):begin([\s\S]*?)-- \1:end/g)) for (const x of m[2].matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g)) listed.set(x[1], x[2]); }
  const T = NOW.online, can = new Set();
  for (const [id, M] of Object.entries(T.meta)) { for (const d of M.drops) can.add(d[0]); can.add('sig_' + id); can.add('lt_' + M.family); }
  for (const id of LATE) { can.add('sig_' + id); for (const d of Object.keys(T.late[id].got)) can.add(d); }
  can.delete('drachma'); // (the purse, not an item of the list)
  const miss = [...can].filter((id) => listed.get(id) !== 'trophy');
  ok(`server: all ${can.size} ids a kill can leave online are on private.ac_items as trophies (the repo's migrations)`, miss.length === 0 && can.size > 580, miss.slice(0, 20));
  const game = Object.entries(T.items).filter(([id, I]) => I.kind === 'trophy').map(([id]) => id), m2 = game.filter((id) => !listed.has(id));
  ok(`server: every material and trophy of the online game (${game.length}) is listed`, m2.length === 0, m2.slice(0, 20));
  ok('server: setup.sql is up to date', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
}
console.log(`ETC NAMES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
