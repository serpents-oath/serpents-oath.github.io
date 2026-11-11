// BETA ONLINE, Phase E: the character's level, EXP, time played and drachmas reach the server (ONLINE ONLY: main.js calls
// installOnlineProgress only when js/mode.js says online; the campaign never runs any of this).
//   * rpc/report_progress (server/supabase/migrations/20261030120000_phase_e_progress.sql) records them on the character's
//     row, after its own checks (levels never go down, EXP fits the level, no more EXP than the time since the last report
//     allows). The row's level is what the stat points come from (allocate_stats) and what the Hall of Fame shows.
//   * when: at once on a level-up (main.js giveExp), with the world saves (main.js autosave), every minute while she plays
//     (EXP from kills alone, for the Hall of Fame's order), before Back to title (flush), and as the window closes (keepalive).
//   * one report at a time; asks made while one is on its way are folded into one more report after it.
//   * a refusal (or no network) is logged and the game plays on: the next report tries again with the numbers of then.
//   * an accepted report gives the stats its level at once (stats.js serverLevel): the new points show without a reload.
//   * drachmas: the purse now and the purse the server last answered (the row's when the character was loaded) go with
//     every report, with one id for this page load; the server adds the difference to characters.drachma (its bucket may
//     hold part of a gain back for later: drachma_held). The answer carries the server's purse, so what the server itself
//     took or gave meanwhile (guild_create's 500) reaches the hero's purse here.
//   * Roy 11.11 (20261211140000_reward_budgets.sql): the server also keeps an hour's and a day's budget of EXP and drachmas per
//     character, far above any honest pace; past it the answer's level / EXP / purse are what it kept (exp_rejected,
//     drachma_rejected say how much it refused) and the purse here follows it as above.
// g.onlineProgress: { report(), levelUp(), flush(), sync(), last, refused, sent }.
const EVERY = 60000;    // ms: a report while she plays, even with no save or level-up
const MIN_GAP = 10000;  // ms: reports that come with saves at most this often (a level-up never waits)

export function installOnlineProgress(g, { client } = {}) {
  let busy = null, again = false, id = null, ptSent = 0, lastAt = 0, timer = null;
  let sentLevel = 0, sentExp = -1, base = 0;
  const session = globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
  const purse = () => Math.max(0, Math.floor(g.hero?.count?.('drachma') || 0));
  const P = { last: null, refused: null, sent: 0 };
  // what to send now (null when there is no online character in the world)
  function snapshot() {
    const H = g.hero, cid = g.onlineChar?.id;
    if (!H || !cid || !client?.rpc) return null;
    if (cid !== id) { // (main.js startOnline sets g.playTime = 0 and g.onlineChar.drachma = the row's purse)
      id = cid; ptSent = 0; sentLevel = 0; sentExp = -1;
      base = Number.isFinite(+g.onlineChar.drachma) ? Math.max(0, Math.floor(+g.onlineChar.drachma)) : purse();
    }
    const pt = Math.max(0, Math.floor(g.playTime || 0));
    return { pt, args: { p_id: cid, p_level: H.level | 0, p_exp: Math.max(0, Math.floor(H.exp || 0)), p_play_seconds: Math.max(0, pt - ptSent),
      p_drachma: purse(), p_drachma_base: base, p_session: session } };
  }
  let force = false;
  async function send() {
    const s = snapshot(); if (!s) return;
    const a = s.args;
    if (!force && a.p_level === sentLevel && a.p_exp === sentExp && a.p_play_seconds < 5 && a.p_drachma === base) return; // nothing new to tell
    force = false;
    lastAt = Date.now();
    try {
      const r = await client.rpc('report_progress', a);
      ptSent = s.pt; sentLevel = r?.level ?? a.p_level; sentExp = r?.exp ?? a.p_exp;
      P.last = r; P.refused = r?.refused || null; P.sent++; // (ANTICHEAT: a gain far past any bucket is answered {refused}, not an error: the server's level stands)
      if (r?.refused) console.warn('online progress', r.refused);
      if (r?.level) g.onlineStats?.serverLevel?.(r.level, r); // (r.jobs: JOBS, the second job's 30% as the server counted it)
      if (r && Number.isFinite(r.drachma)) {
        // the server's purse is the truth: what it changed itself (or held back for later) is the difference
        const adj = r.drachma + (r.drachma_held || 0) - a.p_drachma, H = g.hero;
        if (adj && H?.items) { const n = Math.max(0, H.count('drachma') + adj); if (n) H.items.drachma = n; else delete H.items.drachma; g.syncHud?.(true); }
        base = r.drachma;
      }
    } catch (e) {
      // the server said no (LEVEL_DOWN, EXP_INVALID, PROGRESS_TOO_FAST, ...) or the network failed: keep playing
      P.refused = e?.code || String(e?.message || e);
      console.warn('online progress', P.refused);
    }
  }
  function run() {
    if (busy) { again = true; return busy; }
    busy = (async () => { do { again = false; await send(); } while (again); })().finally(() => { busy = null; });
    return busy;
  }
  // report now (a level-up, the flush) or soon (a save: at most one every MIN_GAP)
  P.report = ({ now = false } = {}) => {
    clearTimeout(timer); timer = null;
    const wait = now ? 0 : Math.max(0, MIN_GAP - (Date.now() - lastAt));
    if (!wait) return run();
    return new Promise((res) => { timer = setTimeout(() => { timer = null; run().then(res); }, wait); });
  };
  P.levelUp = () => P.report({ now: true });
  P.flush = async () => { if (busy) await busy; return P.report({ now: true }); };
  // the server changed the purse itself (social/index.js after guild_create): report now, even with nothing new, and the
  // answer brings the hero's purse in line (never take it locally as well: the difference would be counted twice)
  P.sync = async () => { if (busy) await busy; force = true; return P.report({ now: true }); };
  setInterval(() => { if (g.state === 'play' && !document.hidden) P.report(); }, EVERY);
  // as the window closes: one last report that outlives the page
  addEventListener('pagehide', () => {
    const s = snapshot(); if (!s) return;
    try { client.rpc('report_progress', s.args, { keepalive: true }).catch(() => {}); } catch { /* */ }
  });
  g.onlineProgress = P;
  return P;
}
