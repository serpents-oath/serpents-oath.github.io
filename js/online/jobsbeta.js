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
//   * "the job quests open at once up to the tier of her level, done in order": the masters offer each tier's quest as soon as
//     the one before is done and her level allows it (in order). The spec's shortcut over 40 ("only the last step of each quest
//     whose level she has already passed") is GONE (Roy 29.10: "a character who has passed a job quest's level does NOT skip to
//     the last step; the full quest stays available and can always be taken, whatever her level"): every job quest is walked
//     whole, at any level.
import { t } from '../i18n.js';
import { L } from '../text.js';
import { SKILLS } from '../weapons.js';
import { JOB_SKILLS } from './jobskills.js';

export const BX = {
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

  // ---------------------------------------------------------------- the next login
  // a character that swore before the server paid refunds, or whose call failed: once, after the world is up
  const attach = J.attach;
  J.attach = (hero, d) => { const r = attach(hero, d); setTimeout(() => { if (J.active && !g.flags?.jobRefundSrv) B.refund(); }, 4000); return r; };

  g.jobsBeta = B;
  return B;
}
