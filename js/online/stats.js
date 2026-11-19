// BETA ONLINE, Phase E: the character's stat points in the game (ONLINE ONLY: main.js calls installOnlineStats only when
// js/mode.js says online; the campaign never runs any of this).
//   * the numbers and the rules: balance.js (STR DEX INT LUK VIT HP MP SPD, 8 points a level, StatPower, evasion, the jobs)
//   * the hero's real numbers: rpg.js setStatLayer (max HP / Mana, guard, crit, move speed, and JOBS' StatPower in place of
//     the level's power) and g.statDamage (jobs.js hitMul: a mage's basic blow, a weapon of another job, a weak weapon)
//   * the server is the truth: the allocation, the level the points come from, the rev, and (JOBS, migration
//     20261101120000_jobs_core.sql) the active job, every job's page and the Water of Lethe count are read from the
//     character's row, and spending goes through rpc/allocate_stats, which checks every rule again. What is shown before the
//     server says yes is only a preview; nothing is applied until it answers.
//   * the window: statswin.js (O, the 'stats' action in keys.js)
// The character: g.onlineChar.id (set when an online character enters the world, main.js startOnline), or bind(id) (tests).
// Its rev is the one the world saves use: allocate_stats checks it (and leaves it as it is), so the rev sent is the world-save
// session's latest (play.js g.online.rev); a STALE_REV re-reads the row and tries once more.
// JOBS (Roy's jobs spec 3, 5.6): the row's level / exp / alloc are always the ACTIVE build's (the active job's, or the jobless
// page before the first job); `jobs` holds every job's own {level, exp, tier, path, alloc} (the active one's copy is refreshed
// by switch_job). A server without the jobs migration still works: the row is read without those columns (no jobs, no LUK
// saved: allocate_stats there refuses the key, and the window says so).
import { setStatLayer } from '../rpg.js';
import { STAT_KEYS, NO_BONUS, cleanAlloc, statBonus, pointsTotal, spent, allocProblem, statPower, evadeChance, JOB_IDS, JOBLESS_STR_LEVEL } from './balance.js';
import { openStatsWindow } from './statswin.js';

const ROW_JOBS = 'id,level,exp,alloc,rev,jobs,active_job,lethe', ROW_OLD = 'id,level,alloc,rev';
const cleanJobs = (j) => {
  const o = {}; if (!j || typeof j !== 'object') return o;
  for (const k of JOB_IDS) { const x = j[k]; if (!x || typeof x !== 'object') continue; o[k] = { level: Math.max(1, x.level | 0), exp: Math.max(0, +x.exp || 0), tier: Math.max(1, Math.min(5, x.tier | 0 || 1)), path: x.path || null, alloc: cleanAlloc(x.alloc), frac: +x.frac || 0, archived: !!x.archived }; }
  return o;
};

export function installOnlineStats(g, { client, ui } = {}) {
  const realClient = client;
  const st = { id: null, alloc: cleanAlloc(null), rev: 0, level: null, exp: null, bonus: { ...NO_BONUS }, loading: null, err: null, jobs: {}, active: null, lethe: 0, hasJobs: false };
  let override = null; // a preview allocation (only while preview() reads the hero's numbers)
  const allocNow = () => override || st.alloc;
  const bonusNow = () => (override ? statBonus(override) : st.bonus);
  // the stat layer (rpg.js Hero.stats): the side effects, and StatPower in place of the level's power (spec 3.4)
  // the Fateforge (Roy 19.11, js/fateforge.js): a STATS upgrade on a worn piece adds flat points to one stat (catalog.js heroEquip
  // ffStats), counted with her own points for StatPower and LUK's evasion; her allocation itself (the server's) is untouched
  const withFF = (A) => { const x = g.hero?.equip?.ffStats; if (!x) return A; let o = A; for (const k of ['str', 'dex', 'int', 'luk']) if (x[k]) { if (o === A) o = { ...A }; o[k] = (o[k] | 0) + x[k]; } return o; };
  setStatLayer(() => ({ ...bonusNow(), power: statPower(withFF(allocNow()), st.active), job: st.active || undefined })); // (job: vitals.js, the health and mana a level gives)
  // a hit's correction by job (jobs.js; 1 before it is installed)
  g.statDamage = (x) => (g.jobs?.hitMul ? g.jobs.hitMul(x) : 1);

  const setRow = (row) => {
    st.id = row.id; st.alloc = cleanAlloc(row.alloc); st.rev = row.rev | 0; st.level = Math.max(1, row.level | 0); st.exp = row.exp ?? st.exp;
    st.bonus = statBonus(st.alloc); st.err = null;
    if ('jobs' in row || 'active_job' in row) { st.hasJobs = true; st.jobs = cleanJobs(row.jobs); st.active = JOB_IDS.includes(row.active_job) ? row.active_job : null; st.lethe = Math.max(0, row.lethe | 0); }
    g.jobs?.onRow?.(S.view());
    g.hero?.clamp?.(); // (a job with a smaller pool: current health and mana never exceed the new maximum, vitals.js)
  };
  async function selectRow(id) {
    const q = encodeURIComponent(id);
    try { return await client.select(`characters?select=${ROW_JOBS}&id=eq.${q}`); }
    catch (e) { if (e?.code !== 'UNEXPECTED' || e?.status !== 400) throw e; return client.select(`characters?select=${ROW_OLD}&id=eq.${q}`); } // (400: no jobs migration on this server yet, the columns are unknown)
  }
  async function load(id = st.id || g.onlineChar?.id) {
    if (!id || !client?.select) return null;
    const rows = await selectRow(id);
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) { const e = new Error('NOT_FOUND'); e.code = 'NOT_FOUND'; throw e; }
    setRow(row);
    g.hero?.clamp?.(); g.syncHud?.(true);
    return S.view();
  }
  // an RPC's answer that carries the row's job fields (allocate_stats, reset_stats, job_advance, switch_job)
  const take = (r) => {
    if (!r || typeof r !== 'object') return;
    if (r.alloc) { st.alloc = cleanAlloc(r.alloc); st.bonus = statBonus(st.alloc); }
    if (r.rev != null) st.rev = r.rev | 0;
    if (r.level) st.level = r.level | 0;
    if (r.exp != null) st.exp = +r.exp;
    if ('jobs' in r) { st.hasJobs = true; st.jobs = cleanJobs(r.jobs); }
    if ('active_job' in r) st.active = JOB_IDS.includes(r.active_job) ? r.active_job : null;
    if (r.lethe != null) st.lethe = Math.max(0, r.lethe | 0);
  };
  const rpc = async (name, args) => {
    const send = (rev) => client.rpc(name, { ...args, p_id: st.id, p_rev: rev });
    try { return await send(g.online?.rev ?? st.rev); }
    catch (e) {
      if (e?.code !== 'STALE_REV') throw e;
      await load(st.id); return send(st.rev); // a world save moved the rev since we read it: once more with the row's
    }
  };
  const S = {
    get bound() { return !!st.id; },
    get id() { return st.id; },
    get alloc() { return { ...st.alloc }; },
    get rev() { return st.rev; },
    // JOBS: the active job (null: none yet), every job's page, the Waters of Lethe the server counts, and whether the server
    // has the jobs columns at all
    get job() { return st.active; },
    get jobs() { return JSON.parse(JSON.stringify(st.jobs)); },
    get lethe() { return st.lethe; },
    get hasJobs() { return st.hasJobs; },
    // the level the points come from: the server's (a level gained in play counts once report_progress has recorded it:
    // progress.js calls serverLevel right after); unbound (a dev start with no character): the hero's own, for the preview only
    get level() { return st.level ?? g.hero?.level ?? 1; },
    // the level the server recorded for this character (progress.js, after an accepted report): the points follow at once
    serverLevel(level, r) {
      if (r?.jobs) { st.jobs = cleanJobs(r.jobs); g.jobs?.onServerJobs?.(S.jobs); } // (JOBS: the second job's 30%, computed by the server)
      const L = level | 0; if (!st.id || L < 1 || L === st.level) return;
      const was = st.level; st.level = L; g.statsWin?.render?.();
      // Roy 11.11: a jobless character's points up to level 10 go into STR on the server (private.jobless_str): read them back
      if (st.hasJobs && !st.active && Math.min(was ?? 1, JOBLESS_STR_LEVEL) < JOBLESS_STR_LEVEL) S.load().catch((e) => console.warn('stats', e?.code || e));
    },
    get total() { return pointsTotal(S.level); },
    get unspent() { return S.total - spent(st.alloc); },
    bonus: () => ({ ...bonusNow() }),
    power: (alloc = st.alloc, job = st.active) => statPower(alloc, job),
    evade: (monLevel, o) => evadeChance(withFF(allocNow()).luk, g.hero?.level ?? S.level, monLevel ?? (g.hero?.level ?? S.level), o),
    // her speed over her base from the stats (gear, blessings, SPD), for the online fast-run pose: > 1.3 runs with the weapon back
    speedRatio: () => g.hero?.speedRatio ?? 1 + bonusNow().speed,
    view: () => ({ id: st.id, alloc: { ...st.alloc }, rev: st.rev, level: S.level, exp: st.exp, total: S.total, unspent: S.unspent, job: st.active, jobs: S.jobs, lethe: st.lethe, hasJobs: st.hasJobs }),
    // read the character's row (alloc, level, rev, jobs); bind(id) also chooses it
    load: () => (st.loading ||= load().finally(() => { st.loading = null; })),
    async bind(idOrRow) {
      if (idOrRow && typeof idOrRow === 'object') { setRow(idOrRow); g.hero?.clamp?.(); g.syncHud?.(true); return S.view(); }
      if (client !== realClient && idOrRow !== 'local') client = realClient; // (a real character: the real server again)
      st.id = idOrRow || null; return S.load();
    },
    // (tests, and a dev start with no character: talk to a stand-in server, jobsdev.js)
    useClient(c) { client = c; },
    get local() { return !!client?.isLocal; },
    // the stand-in only: the level she reached in play counts at once (on a real server, report_progress does it: serverLevel)
    localLevel(level) { if (!client?.isLocal) return; client.syncHero?.(); st.level = level | 0; st.exp = g.hero?.exp ?? st.exp; if (client.row?.alloc) { st.alloc = cleanAlloc(client.row.alloc); st.bonus = statBonus(st.alloc); } g.statsWin?.render?.(); },
    localJob(id, o) { if (client?.isLocal) client.setJob?.(id, o); },
    // JOBS: the active build changed in the game (jobs.js: a switch, a first job), with the server's answer already taken
    setActive({ job, level, alloc, exp } = {}) {
      if (job !== undefined) st.active = job; if (level) st.level = level | 0; if (exp != null) st.exp = exp;
      if (alloc) { st.alloc = cleanAlloc(alloc); st.bonus = statBonus(st.alloc); }
      g.hero?.clamp?.(); g.syncHud?.(true); g.statsWin?.render?.();
    },
    // the hero's numbers as they would be with this allocation (the window's preview line), without touching anything
    preview(alloc) {
      const H = g.hero; if (!H) return null;
      override = cleanAlloc(alloc);
      try { const s = H.stats; return { maxHp: s.maxHp, maxMp: s.maxMp, guard: s.guard, crit: s.crit, atkSpeed: s.atkSpeed, speed: s.speed, power: s.power, evade: evadeChance(override.luk, H.level, H.level), speedRatio: 1 + (s.speed || 0) }; }
      finally { override = null; }
    },
    // spend points: `add` is what to add to each stat ({str: 3, spd: 1}). Resolves {ok, view} or {ok: false, code}.
    async spend(add) {
      if (!st.id) return { ok: false, code: 'NO_CHARACTER' };
      const next = { ...st.alloc };
      for (const k of STAT_KEYS) next[k] += Math.max(0, (add?.[k] | 0));
      const bad = allocProblem(S.level, next, st.alloc); if (bad) return { ok: false, code: bad };
      // (a server without the jobs migration knows no LUK: the key is left out unless points go there, and then it says so)
      const sendAlloc = st.hasJobs || next.luk ? next : Object.fromEntries(Object.entries(next).filter(([k]) => k !== 'luk'));
      const args = { p_alloc: sendAlloc }; if (st.hasJobs) args.p_job = st.active;
      let r;
      try { r = await rpc('allocate_stats', args); }
      catch (e) { return { ok: false, code: e?.code || 'UNEXPECTED' }; }
      take(r);
      g.hero?.clamp?.(); g.syncHud?.(true); // spending never heals: the current HP and Mana stay (clamped to the new maximum)
      return { ok: true, view: S.view() };
    },
    // the Water of Lethe (spec 3.10): every point of the ACTIVE page back, one water used (rpc/reset_stats checks and takes it)
    async reset() {
      if (!st.id) return { ok: false, code: 'NO_CHARACTER' };
      if (!st.hasJobs) return { ok: false, code: 'NO_JOBS_SERVER' };
      if (st.lethe < 1) return { ok: false, code: 'NO_LETHE' };
      let r; try { r = await rpc('reset_stats', {}); } catch (e) { return { ok: false, code: e?.code || 'UNEXPECTED' }; }
      take(r); g.hero?.clamp?.(); g.syncHud?.(true); g.jobs?.onLethe?.(st.lethe);
      return { ok: true, view: S.view() };
    },
    // JOBS RPCs (jobs.js): job_advance (a first job, a tier, a second job) and switch_job; each answers with the row's job fields
    async call(name, args = {}) {
      if (!st.id) return { ok: false, code: 'NO_CHARACTER' };
      if (!st.hasJobs) return { ok: false, code: 'NO_JOBS_SERVER' };
      let r; try { r = await rpc(name, args); } catch (e) { return { ok: false, code: e?.code || 'UNEXPECTED' }; }
      take(r); return { ok: true, r, view: S.view() };
    },
  };
  g.onlineStats = S;
  // the window (O): opened and closed by main.js's loop (the 'stats' action), never pausing the game
  const W = openStatsWindow(g, S, { ui });
  g.statsWin = W;
  // an online character entering the world: its points are read before the hero is made (main.js startGame), so its HP and
  // Mana start against the right maximum
  // A dev start with no character (?mode=online&play=1): the page's own stand-in server (jobsdev.js), so the points, the Water
  // of Lethe and the jobs work there too (nothing reaches a server, nothing is kept after a reload)
  S.beforeHero = async (sv) => {
    if (g.onlineChar?.id && g.onlineChar.id !== st.id) { try { await S.bind(g.onlineChar.id); } catch (e) { st.err = e?.code || 'NETWORK'; console.warn('stats', st.err); } return; }
    if (!g.onlineChar?.id && !st.id) {
      const { devServer } = await import('./jobsdev.js'), h = sv?.hero || {};
      client = devServer(g, { level: Math.max(1, h.level | 0 || 1), exp: h.exp || 0, lethe: 1 }); await S.bind('local');
    }
  };
  return S;
}
