// BETA ONLINE ONLY: a stand-in for the server's job and stat functions, in the page, for a dev start with no character
// (?mode=online&play=1: no sign-in, no row) and for the tests. The same rules as the migration
// server/supabase/migrations/20261101120000_jobs_core.sql (allocate_stats with p_job, reset_stats, job_advance, switch_job;
// tests/jobs_core.mjs runs the SQL on a real Postgres and checks the two agree), on one row kept here. Nothing is saved: a
// reload starts over (dev starts are ?nosave=1 anyway). The row's level and EXP are the hero's own (no report_progress here).
import { STAT_KEYS, JOB_IDS, JOB_STATS, TIER_LEVEL, ADVANCE_PRIMARY, cleanAlloc, allocProblem } from './balance.js';

const err = (code) => Object.assign(new Error(code), { code });
const empty = () => Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
const clone = (o) => JSON.parse(JSON.stringify(o));

export function devServer(g, { level = 1, exp = 0, alloc = null, lethe = 1, jobs = {}, active = null } = {}) {
  const row = { id: 'local', level, exp, alloc: cleanAlloc(alloc), rev: 0, jobs: clone(jobs), active_job: active, lethe, switchedAt: -1e9 };
  const view = () => ({ level: row.level, exp: row.exp, alloc: { ...row.alloc }, rev: row.rev, jobs: clone(row.jobs), active_job: row.active_job, lethe: row.lethe });
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  const C = {
    isLocal: true, row,
    // the row's level is the hero's (in a dev start she levels in the page; nothing reports it)
    syncHero() { if (g.hero) { row.level = g.hero.level; row.exp = g.hero.exp; } },
    setJob(id, o) { if (row.jobs[id]) Object.assign(row.jobs[id], o); },
    async select() { C.syncHero(); return [{ id: row.id, ...view() }]; },
    async rpc(name, a = {}) {
      C.syncHero();
      if (a.p_rev !== undefined && a.p_rev !== row.rev) throw err('STALE_REV');
      if (name === 'allocate_stats') {
        if (a.p_job != null && a.p_job !== row.active_job) throw err('JOB_NOT_ACTIVE');
        const bad = allocProblem(row.level, a.p_alloc, row.alloc); if (bad) throw err(bad);
        row.alloc = cleanAlloc(a.p_alloc); return { ...view(), job: row.active_job };
      }
      if (name === 'reset_stats') { if (row.lethe < 1) throw err('NO_LETHE'); row.lethe--; row.alloc = empty(); return view(); }
      if (name === 'job_advance') {
        const j = a.p_job, p = a.p_path ?? null;
        if (!JOB_IDS.includes(j)) throw err('JOB_INVALID');
        if (!row.active_job) {
          if (row.level < TIER_LEVEL[1]) throw err('LEVEL_LOW');
          row.jobs[j] = { level: row.level, exp: row.exp, tier: 1, path: null, alloc: empty(), frac: 0 };
          row.active_job = j; row.alloc = empty();
        } else if (j === row.active_job) {
          const t = (row.jobs[j]?.tier || 1) + 1;
          if (t > 5) throw err('TIER_MAX');
          if (row.level < TIER_LEVEL[t]) throw err('LEVEL_LOW');
          if ((row.alloc[JOB_STATS[j].primary] | 0) < ADVANCE_PRIMARY[t]) throw err('STAT_LOW');
          if (j === 'mage' && t === 2 ? !['hecate', 'asclepius'].includes(p) : p != null) throw err('PATH_INVALID');
          Object.assign(row.jobs[j], { tier: t, level: row.level, exp: row.exp, alloc: { ...row.alloc } }, j === 'mage' && t === 2 ? { path: p } : {});
        } else {
          if (row.jobs[j]) throw err('JOB_TAKEN');
          if (Object.values(row.jobs).filter((x) => !x.archived).length >= 2) throw err('JOBS_FULL');
          if (Math.max(row.level, ...Object.values(row.jobs).map((x) => x.level)) < 30) throw err('LEVEL_LOW');
          if (p != null) throw err('PATH_INVALID');
          row.jobs[j] = { level: 30, exp: 0, tier: 1, path: null, alloc: empty(), frac: 0 };
        }
        return view();
      }
      if (name === 'switch_job') {
        const a0 = row.active_job; if (!a0) throw err('NO_JOB');
        const nx = JOB_IDS.slice().sort().find((k) => k !== a0 && row.jobs[k] && !row.jobs[k].archived); if (!nx) throw err('NO_SECOND_JOB');
        if (now() - row.switchedAt < 10) throw err('SWITCH_COOLDOWN');
        Object.assign(row.jobs[a0], { level: row.level, exp: row.exp, alloc: { ...row.alloc } });
        const n = row.jobs[nx]; row.active_job = nx; row.level = n.level; row.exp = n.exp; row.alloc = { ...n.alloc }; row.switchedAt = now();
        if (g.hero) { g.hero.level = row.level; g.hero.exp = row.exp; } // (so the next syncHero keeps them)
        return view();
      }
      throw err('UNEXPECTED');
    },
  };
  return C;
}
