// BETA ONLINE ONLY: a stand-in for the server's job and stat functions, in the page, for a dev start with no character
// (?mode=online&play=1: no sign-in, no row) and for the tests. The same rules as the migration
// server/supabase/migrations/20261101120000_jobs_core.sql (allocate_stats with p_job, reset_stats, job_advance, switch_job;
// tests/jobs_core.mjs runs the SQL on a real Postgres and checks the two agree), on one row kept here. Nothing is saved: a
// reload starts over (dev starts are ?nosave=1 anyway). The row's level and EXP are the hero's own (no report_progress here).
import { STAT_KEYS, JOB_IDS, JOB_STATS, TIER_LEVEL, ADVANCE_PRIMARY, cleanAlloc, allocProblem, joblessStrAdd } from './balance.js';

const err = (code) => Object.assign(new Error(code), { code });
const empty = () => Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
const clone = (o) => JSON.parse(JSON.stringify(o));
// more stand-in functions from the job modules (phase 7: js/online/jobs/mage_quests.js pushes switch_mage_path): f(name, args,
// {row, view, err, g}) answers, or gives undefined to pass (the coordinator 28.10: "shared files: small additive hooks")
export const DEV_RPC = [];

export function devServer(g, { level = 1, exp = 0, alloc = null, lethe = 1, jobs = {}, active = null } = {}) {
  const row = { id: 'local', level, exp, alloc: cleanAlloc(alloc), rev: 0, jobs: clone(jobs), active_job: active, lethe, switchedAt: -1e9 };
  if (!active) { const add = joblessStrAdd(level, row.alloc); if (add) row.alloc.str += add.str; } // (as the server's row: private.jobless_str)
  const view = () => ({ level: row.level, exp: row.exp, alloc: { ...row.alloc }, rev: row.rev, jobs: clone(row.jobs), active_job: row.active_job, lethe: row.lethe });
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  const C = {
    isLocal: true, row,
    // the row's level is the hero's (in a dev start she levels in the page; nothing reports it)
    syncHero() { if (g.hero) { if (row.level !== g.hero.level) { row.level = g.hero.level; C.joblessStr(); } row.exp = g.hero.exp; } },
    // Roy 11.11 (20261202184000_jobs_no_stat_req.sql private.jobless_str): a jobless character's points up to level 10 go into STR
    joblessStr() { if (row.active_job) return; const add = joblessStrAdd(row.level, row.alloc); if (add) row.alloc.str += add.str; },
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
      // 20261102130000_jobs_places.sql: replace_job (spec 5.7, the old job archived) and claim_quest_lethe (spec 15.1) (Roy 28.10)
      if (name === 'replace_job') {
        const o = a.p_old, n = a.p_new;
        if (!JOB_IDS.includes(o) || !JOB_IDS.includes(n) || o === n) throw err('JOB_INVALID');
        if (!row.jobs[o] || row.jobs[o].archived) throw err('NOT_HELD');
        if (row.jobs[n] && !row.jobs[n].archived) throw err('JOB_TAKEN');
        if (row.lethe < 1) throw err('NO_LETHE');
        // 20261102140000_jobs_t1.sql: the server charges 500 + 20 a level of the job that leaves (the page takes it on a dev start)
        const fee = 500 + 20 * Math.max(1, Math.min(300, (row.active_job === o ? row.level : row.jobs[o].level) | 0 || 1));
        if ((g.hero?.count?.('drachma') ?? fee) < fee) throw err('NO_DRACHMA');
        const was = row.active_job === o, jo = row.jobs[o];
        if (was) Object.assign(jo, { level: row.level, exp: row.exp, alloc: { ...row.alloc } });
        Object.assign(jo, { archived: true, frac: 0 });
        const lv = Math.max(1, Math.min(300, jo.level | 0 || 1));
        const jn = row.jobs[n] ? Object.assign(row.jobs[n], { archived: false, frac: 0 }) : (row.jobs[n] = { level: Math.min(30, lv), exp: 0, tier: 1, path: null, alloc: empty(), frac: 0, archived: false });
        if (was) { row.active_job = n; row.level = jn.level; row.exp = jn.exp; row.alloc = { ...cleanAlloc(jn.alloc) }; if (g.hero) { g.hero.level = row.level; g.hero.exp = row.exp; } }
        row.lethe--; return { ...view(), fee, drachma: Math.max(0, (g.hero?.count?.('drachma') || 0) - fee) };
      }
      if (name === 'claim_quest_lethe') {
        if (!['q_four_paths'].includes(a.p_quest)) throw err('QUEST_INVALID');
        if (!row.active_job) throw err('NO_JOB');
        row.lethe_claims ||= []; if (row.lethe_claims.includes(a.p_quest)) throw err('QUEST_CLAIMED');
        row.lethe = Math.min(1000, row.lethe + 1); row.lethe_claims.push(a.p_quest); return view();
      }
      // the normal split was placed for a jobless character every 2 s (Roy 28.10); Roy r36: the points are the player's alone,
      // so the server refuses the call (20261120120000_stats_gear_skills.sql), and so does the stand-in
      if (name === 'auto_allocate_stats') throw err('AUTO_ALLOC_OFF');
      for (const f of DEV_RPC) { const r = f(name, a, { row, view, err, g }); if (r !== undefined) return r; } // (DEV_RPC, phase 7)
      throw err('UNEXPECTED');
    },
  };
  return C;
}

// Phase 9a (spec 17.4, the beta characters): 20261104130000_jobs_beta.sql's job_refund, the same rules on the stand-in row:
// once a character (REFUND_DONE), with a job (NO_JOB); each skill named is paid when the server's price table has it
// (paidPrice: what it cost at a temple), it is not above her level, she knows it (the server: her saved world's hero.jobKit,
// here the page's kits), and it belongs to a job she never took or is a mage path skill while her mage has no path
// (jobsbeta.js refundable). The answer: the job view, refund (the sum), skills (those paid), drachma (her purse after).
// (The price and the rule come through g.jobsBeta, not an import: node's tests load this file, and jobs.js needs a browser)
DEV_RPC.push((name, a, { row, view, err, g }) => {
  if (name !== 'job_refund') return undefined;
  const paidPrice = g.jobsBeta?.price, refundable = g.jobsBeta?.refundable; if (!paidPrice) throw err('UNEXPECTED');
  if (!row.active_job) throw err('NO_JOB');
  if (row.job_refund_at) throw err('REFUND_DONE');
  if (!Array.isArray(a.p_skills) || a.p_skills.length > 300) throw err('SKILLS_INVALID');
  const lv = Math.max(row.level, ...Object.values(row.jobs).map((x) => x.level | 0));
  const known = new Set([...(g.hero?.skills || []), ...Object.values(g.jobs?.kit || {}).flatMap((k) => k?.skills || [])]);
  const paid = [...new Set(a.p_skills)].filter((s) => typeof s === 'string' && known.has(s) && refundable(s, row.jobs, lv, paidPrice(s)));
  const refund = paid.reduce((n, s) => n + paidPrice(s), 0);
  row.job_refund_at = Date.now(); row.job_refunded = paid;
  return { ...view(), refund, skills: paid, drachma: (g.hero?.count?.('drachma') || 0) + refund };
});
