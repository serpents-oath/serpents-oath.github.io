// BETA ONLINE ONLY: JOBS, phase 9a (Roy's jobs spec, SerpentsOath_Jobs.md 17.4 "existing beta characters", 3.10; 18.1 step 9).
// What happens to the characters that were made before jobs. jobs.js installs it (installJobs, only online: main.js); the
// campaign never runs it. What 17.4 asks, and where it is:
//   * "the Water of Lethe free for everyone (3.10)": the server, 20261101120000_jobs_core.sql (jobs_v, one water each)
//   * "the character's level becomes the level of the first job": the server, job_advance (same migration)
//   * "a learnt skill that does not belong to the chosen job locks (grey), and the priest pays back its price in drachmas; if
//     that job is chosen as the second job, the skill comes back to it": the lock is jobs.js skillLock; the refund is HERE
//     now, paid by the server (rpc/job_refund, 20261104130000_jobs_beta.sql) and no longer added to the purse by the page
//     (report_progress's drachma bucket held a large refund back, and the page could name any sum); the skills that come
//     back are `returning` (jobs.js advance / chiron.replace ask for them: every tier of the job, not only tier 1)
//   * "the gear worn now becomes Set 1": jobs.js (the sets open with the second job as a copy of what she wears; until then
//     Set 1 is simply what she wears)
//   * "a character over 10 with no job: Chiron comes at once on the next login": jobplaces.js (his arrival does not wait for 8)
//   * "the job quests open at once up to the tier of her level, done in order; a shortcut over 40: only the last step of
//     each quest whose level she has already passed": the masters offer each tier's quest as soon as the one before is done
//     and her level allows it (in order); the shortcut is HERE: a job quest she takes while her level is above 40 and past
//     the quest's tier (her level reached the NEXT tier's level) starts at its last step (the step before "go back to the
//     master"). Every job's quests are named q_job_<war|arc|rog|mag>_<tier>[_path] (jobquests.js, js/online/jobs/*), so
//     the warrior's tiers 2-5 get it too without a word here.
import { t } from '../i18n.js';
import { L } from '../text.js';
import { SKILLS } from '../weapons.js';
import { TIER_LEVEL } from './balance.js';
import { JOB_SKILLS } from './jobskills.js';

const JOBK = { war: 'warrior', arc: 'archer', rog: 'rogue', mag: 'mage' };
export const QUEST_RE = /^q_job_(war|arc|rog|mag)_(\d)(?:_|$)/;
export const SHORTCUT_OVER = 40; // spec 17.4: "over level 40"
export const BX = {
  short: L('את כבר מעבר לשלב הזה של הדרך: רק השלב האחרון של "{q}".', 'You are already past this part of the road: only the last step of "{q}".'),
  refundNone: L('הכוהן בדק: אין כישורים לשלם עליהם.', 'The priest checked: there are no skills to pay back.'),
};
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));

// May the priest pay this skill back (spec 17.4)? The server's rule (private.job_refundable), in the page: a job skill of
// the campaign she bought (price > 0), not above her level, of a job she never took (archived counts as taken: she could
// have bought it), or a mage path skill while her mage has no path yet. jobs: the row's jobs ({job: {level, path, ...}}).
export function refundable(id, jobs, level, price) {
  const ov = JOB_SKILLS[id], s = SKILLS[id]; if (!ov || !s || !(price > 0)) return false;
  if ((s.unlock || 1) > level) return false;
  const held = jobs?.[ov.job]; if (!held) return true;
  return !!ov.path && !held.path;
}

export function installJobsBeta(g, { ui, J, S, paidPrice, JX }) {
  const toast = (x, ms = 4000) => ui?.toast?.(typeof x === 'string' ? x : t(x), ms);
  const H = () => g.hero;
  const B = { price: paidPrice, refundable }; // (jobsdev.js's job_refund reads both)
  const levelTop = () => Math.max(H()?.level | 0, ...Object.values(S?.jobs || {}).map((x) => x?.level | 0));
  // every skill she knows in any job's kit (the page's own list: jobs.js keeps a kit a job)
  const allKnown = () => { const k = J.kit, out = new Set(H()?.skills || []); for (const v of Object.values(k)) for (const s of v?.skills || []) out.add(s); return [...out]; };

  // ---------------------------------------------------------------- the refund (17.4)
  // What she may be paid for now: refundable by the server's rule, not paid already by the page before phase 9a
  // (g.flags.jobRefund, jobs.js's own refund until now: the server cannot know those)
  B.candidates = (list = allKnown()) => {
    const paid = g.flags?.jobRefund || [], jobs = S?.jobs || {}, lv = levelTop();
    return list.filter((s) => !paid.includes(s) && refundable(s, jobs, lv, paidPrice(s)));
  };
  let busy = null;
  // locked: the skills that just locked (for the count in the message); once a character (g.flags.jobRefundSrv, and the
  // server's job_refund_at): a call that fails (no server, an older server without the migration) is tried again at the
  // next login
  B.refund = (locked = null) => { if (!busy) { busy = run(locked); busy.finally(() => { busy = null; }).catch(() => {}); } return busy; };
  // (the guard is cleared after the promise is stored: a call that returns at once must not leave it set)
  async function run(locked) {
    if (!J.active || g.flags.jobRefundSrv) return null;
    const ids = B.candidates();
    if (!ids.length) { g.flags.jobRefundSrv = 1; return { ok: true, d: 0 }; }
    // the server checks each skill against the world she saved (hero.jobKit): save it first
    if (!S.local && g.online?.save && g.onlineRecord) { const rec = g.onlineRecord(); if (rec) await g.online.save(rec, { now: true }); }
    const r = await S.call('job_refund', { p_skills: ids });
    if (!r.ok) { if (r.code === 'REFUND_DONE') g.flags.jobRefundSrv = 1; else console.warn('job_refund', r.code); return r; }
    const d = Math.max(0, Math.round(+r.r?.refund || 0)), got = Array.isArray(r.r?.skills) ? r.r.skills : [];
    g.flags.jobRefundSrv = 1; (g.flags.jobRefund ||= []).push(...got.filter((s) => !g.flags.jobRefund.includes(s)));
    // the server put the drachmas in the purse: the page follows through a sync (never added here as well); a dev start
    // with no character adds them here
    if (d) { if (!S.local && g.onlineChar?.id && g.onlineProgress?.sync) await g.onlineProgress.sync(); else H().addItem('drachma', d); }
    if (d) toast(fmt(t(JX.refund), { n: (locked || got).length, job: J.jobName(), d }), 6000);
    J.refresh?.(); g.autosave?.();
    return { ...r, d };
  }

  // ---------------------------------------------------------------- the skills that come back (17.4)
  // a job taken as the second job (or in place of one, 5.7) gets back what she learnt of it before: every tier (the tier
  // lock keeps a higher one grey until she gets there) and both mage paths (the path lock does the same)
  B.returning = (jobId) => allKnown().filter((s) => JOB_SKILLS[s]?.job === jobId && SKILLS[s]);

  // ---------------------------------------------------------------- the quest shortcut (17.4)
  // the step a job quest starts at for her now, or -1 (the whole quest)
  B.shortcutStep = (q) => {
    const m = QUEST_RE.exec(q?.id || ''); if (!m || !q.steps?.length) return -1;
    const job = JOBK[m[1]], tier = +m[2], J0 = S?.jobs || {};
    const lv = job === J.active || !J0[job] ? H()?.level | 0 : J0[job].level | 0; // (the first oath's trial: her level)
    if (lv <= SHORTCUT_OVER || tier >= 5 || lv < TIER_LEVEL[tier + 1]) return -1;
    let i = q.steps.length - 1;
    const isBack = (s) => s.k === 'return' || (s.id === 'back' && (s.k === 'ext' || !s.k));
    while (i > 0 && isBack(q.steps[i])) i--;
    return i > 0 ? i : -1;
  };
  const wrap = (Q) => {
    if (!Q || Q.__jobsBeta) return; Q.__jobsBeta = true;
    const accept = Q.accept.bind(Q);
    Q.accept = (q, npc) => {
      accept(q, npc);
      const i = B.shortcutStep(q), st = Q.act?.[q.id];
      if (i <= 0 || !st || st.s >= i) return;
      Q.leaveStep(q); st.s = i; st.n = 0; st.short = 1;
      Q.enterStep(q); Q.checkCollect?.(q); Q.refreshMarks?.();
      toast(fmt(t(BX.short), { q: t(q.title) }), 5000);
      g.autosave?.();
    };
  };
  // (g.quests is made after the hero, main.js startGame: wrapped once it is there)
  g.updaters?.push({ fn: () => { if (g.quests && !g.quests.__jobsBeta) wrap(g.quests); } });

  // ---------------------------------------------------------------- the next login
  // a character that swore before the server paid refunds, or whose call failed: once, after the world is up
  const attach = J.attach;
  J.attach = (hero, d) => { const r = attach(hero, d); setTimeout(() => { if (J.active && !g.flags?.jobRefundSrv) B.refund(); }, 4000); return r; };

  g.jobsBeta = B;
  return B;
}
