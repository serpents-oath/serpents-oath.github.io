// THE FATEFORGE (Roy 19.11): the server's family table (private.ff_bases in server/supabase/migrations/20261228100000_fateforge.sql),
// printed as SQL rows from the game's own registry: every catalog base the ONLINE game knows (js/catalog.js BASES, plus what
// online/jobarms.js, weapons200, the halls' wares, the staff's pieces and the jobs' own sets add), each with the family the rules
// give it (js/fateforge_rules.js familyOfBase: bases with no family are left out, so the server refuses them), whether the piece
// has a Defense of its own (DEF needs one), and its job (STATS: the job's primary stat). tests/fateforge_sql.mjs checks the
// migration's rows against these.
//   node tools/fateforge_bases.mjs              (the rows)        node tools/fateforge_bases.mjs --audit   (every base, mapped or not)
const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;

// a stand-in game object for the install functions that only register data (every property a no-op; jobArcher absent so it installs)
const mk = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' || k === 'jobArcher' || k === 'jobRogue' || k === 'jobMage' ? undefined : mk()), apply: () => mk(), construct: () => mk() });

export async function ffBaseRegistry() {
  const C = await import('../js/catalog.js'), W = await import('../js/weapons.js'), R = await import('../js/fateforge_rules.js');
  (await import('../js/online/jobarms.js')).addJobCatalog();
  const quiet = async (f) => { const w = console.warn, l = console.log; console.warn = console.log = () => {}; try { await f(); } catch { /* a module that needs the page: its bases are not here */ } finally { console.warn = w; console.log = l; } };
  await quiet(async () => (await import('../js/weapons200/online.js')).registerWeapons200());
  await quiet(async () => (await import('../js/online/hallwares.js')).registerHallSets());
  await quiet(async () => (await import('../js/online/staffitems.js')).registerStaffItems());
  await quiet(async () => (await import('../js/online/jobs/rogue_gear.js')).installRogueGear(mk(), mk()));
  await quiet(async () => (await import('../js/online/jobs/mage_items.js')).installMageItems(mk(), mk()));
  await quiet(async () => (await import('../js/online/jobs/archer.js')).installJobArcher(mk(), { ui: mk() }));
  const all = Object.keys(C.BASES).sort().map((id) => {
    const d = C.BASES[id], family = R.familyOfBase(d), it = W.itemOf(id) || C.resolve(id);
    const defOk = !!family && !C.isWeaponType(d.cat) && (it?.bonus?.guard || 0) > 0;
    return { id, cat: d.cat, family, defOk, job: d.job && R.JOB_PRIMARY[d.job] ? d.job : null, retired: !!d.retired };
  });
  return all;
}
export async function ffBaseRows() { return (await ffBaseRegistry()).filter((r) => r.family && /^(set|sa)_[A-Za-z0-9_]+$/.test(r.id)); }
export const ffBaseSql = (rows) => rows.map((r) => `  ('${r.id}', '${r.family}', ${r.defOk}, ${r.job ? `'${r.job}'` : 'null'})`).join(',\n');

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--audit')) { for (const r of await ffBaseRegistry()) console.log([r.id, r.cat, r.family || 'NONE', r.defOk, r.job || '-', r.retired ? 'retired' : ''].join(',')); }
  else console.log(ffBaseSql(await ffBaseRows()) + ';');
  process.exit(0); // (the jobs' installs queue icon renders that need a page: not waited for)
}
