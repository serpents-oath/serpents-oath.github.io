// BETA ONLINE: an in-page stand-in for the special events' server functions (specialevents, Roy 19.11), for the browser test
// (tests/specialevents.mjs) and the console, as gmcmd/dev.js is for the GM commands. The same answers as
// server/supabase/migrations/20261225100000_special_events.sql for what a page sees: special_event_tick, goose_ping and the
// /specialevent command (gmcmd/dev.js hands it over). It decides nothing in the game: the game never installs it, and it
// gives nobody a coin (its "reward" is a number in an answer). tests/specialevents_sql.mjs checks the real SQL on Postgres.
//   const S = devSpecialServer({ site: { id, place, x, z, pts: [[x, z], ...] }, tell(k, e), goose: { chase_ms } })
//   S.cmd(pos, confirmed, by)   the answer of /specialevent <pos...>     S.rpc(fn, args)   special_event_tick, goose_ping
//   S.defs, S.runs, S.plan (today's planned times, ms), S.goose (the chase's numbers), S.shift(ms) (the clock, for a test)
const err = (code) => Object.assign(new Error(code), { code });
const GOOSE0 = { reveal_ms: 2000, chase_ms: 30000, speed: 5.4, boost: 1.12, boost_max: 1.38, boosts: 3, boost_cd_ms: 4500, panic_r: 4, catch_r: 2, lag_r: 1.5, near_r: 16, min_ms: 4000 };

export function devSpecialServer({ site = null, tell = null, coins = 312, goose = null } = {}) {
  const GOOSE = { ...GOOSE0, ...goose }; // (a test may ask for a longer chase: a busy machine's 30 s are short)
  const S = { defs: [{ id: 'tartarus', daily: false, lead_s: 300, run_s: 1800 }, { id: 'golden_goose', daily: true, lead_s: 60, run_s: 32 + (goose?.chase_ms ? Math.round((goose.chase_ms - 30000) / 1000) : 0) }], runs: [], plan: {}, part: new Map(), mine: [], off: 0, n: 0, site };
  S.goose = GOOSE; // (a test may change the chase's numbers of the runs to come)
  const now = () => Date.now() + S.off;
  S.shift = (ms) => { S.off += ms; };
  const pub = (e) => e && { id: e.id, event: e.event, state: e.state, source: e.source, announced: e.announced, starts: e.starts, ends: e.ends, ended: e.ended ?? null, outcome: e.outcome ?? null, site: e.site, params: e.params };
  const say = (k, e) => { try { tell?.(k, pub(e)); } catch { /* a listener's own trouble */ } };
  const live = () => S.runs.find((e) => e.state === 'announced' || e.state === 'running') || null;
  // the goose's run: the stretch walked at its speed, there and back, [[x, z, t_ms], ...]
  function path(pts, speed, ms) {
    const out = [[pts[0][0], pts[0][1], 0]]; let i = 0, dir = 1, t = 0;
    while (t < ms) { let j = i + dir; if (j < 0 || j >= pts.length) { dir = -dir; j = i + dir; } t += Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) / speed * 1000; out.push([pts[j][0], pts[j][1], Math.round(t)]); i = j; }
    return out;
  }
  const posAt = (p, t) => { let k = 1; while (k < p.length - 1 && p[k][2] < t) k++; const a = p[k - 1], b = p[k], f = Math.max(0, Math.min(1, (t - a[2]) / Math.max(1, b[2] - a[2]))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  function finish(e, state, outcome) {
    if (e.state !== 'announced' && e.state !== 'running') return e;
    if (state === 'ended' && e.event === 'golden_goose') {
      if (!e.outcome) { e.outcome = 'egg'; e.params.egg = posAt(e.params.path, e.params.chase_ms).map((v) => +v.toFixed(2)); }
      for (const [k, p] of S.part) if (k.startsWith(e.id + ':') && p.ms >= GOOSE.min_ms) S.mine.push({ instance: e.id, event: e.event, bundle: 'part', drachma: coins, outcome: e.outcome });
    }
    e.state = state; e.ended = now(); e.outcome = e.outcome || outcome || null;
    say(state === 'cancelled' ? 'cancel' : 'end', e);
    return e;
  }
  function advance() {
    const e = live(); if (!e) return;
    if (e.state === 'announced' && e.starts <= now()) { e.state = 'running'; if (e.secret) e.params.path = e.secret; say('run', e); }
    if (e.state === 'running' && e.ends <= now()) finish(e, 'ended', null);
  }
  function begin(id, source) {
    const d = S.defs.find((x) => x.id === id), t = now(), e = { id: ++S.n, event: id, state: 'announced', source, announced: t, starts: t + d.lead_s * 1000, ends: t + (d.lead_s + d.run_s) * 1000, site: null, params: {} };
    if (id === 'golden_goose') {
      if (!S.site) throw err('NO_SITE');
      e.secret = path(S.site.pts, GOOSE.speed, GOOSE.chase_ms * GOOSE.boost_max + 4000);
      e.site = { id: S.site.id, place: S.site.place, x: S.site.x, z: S.site.z };
      e.params = { reveal_ms: GOOSE.reveal_ms, chase_ms: GOOSE.chase_ms, catch_r: GOOSE.catch_r, panic_r: GOOSE.panic_r, near_r: GOOSE.near_r, boosts: 0, mult: 1, from: e.secret[0] };
    }
    S.runs.push(e); say('announce', e);
    return e;
  }
  const admin = () => { const l = live(); return { now: now(), tz: 'Asia/Jerusalem', events: S.defs.map((d) => { const mine = l && l.event === d.id ? l : null, pl = d.daily && S.plan[d.id]; const last = [...S.runs].reverse().find((x) => x.event === d.id && (x.state === 'ended' || x.state === 'cancelled'));
    return { id: d.id, daily: d.daily, lead_s: d.lead_s, run_s: d.run_s, state: mine ? mine.state : pl ? 'scheduled' : 'idle', instance: mine?.id ?? null, starts: mine?.starts ?? null, ends: mine?.ends ?? null, planned: pl || null, plan: pl ? 'planned' : null,
      last: last ? { at: last.ended, outcome: last.outcome, source: last.source } : null }; }) }; };

  S.cmd = (pos = [], confirmed = false) => {
    let [a0, a1, a2] = pos.map((s) => String(s).toLowerCase());
    advance();
    if (!a0 || ['list', 'open', 'window'].includes(a0)) return { ...admin(), list: true };
    if (a0 === 'status' || a0 === '?') return { ...admin(), status: true };
    if (['cancel', 'stop', 'off', 'end'].includes(a0)) {
      const e = live(); if (!e || (a1 && e.event !== a1)) return { ...admin(), cancelled: true, ended: 0, event: a1 ?? null };
      finish(e, 'cancelled', 'cancelled'); return { ...admin(), cancelled: true, ended: 1, event: e.event, instance: e.id };
    }
    if (a0 === 'daily') {
      const d = S.defs.find((x) => x.id === a1); if (!d) throw err('EVENT_UNKNOWN');
      if (['on', 'yes', '1', 'true'].includes(a2)) d.daily = true; else if (['off', 'no', '0', 'false'].includes(a2)) d.daily = false; else throw err('USAGE');
      return { ...admin(), daily: true, event: d.id, on: d.daily };
    }
    if (['start', 'run', 'now'].includes(a0)) a0 = a1;
    const d = S.defs.find((x) => x.id === a0); if (!d) throw err('EVENT_UNKNOWN');
    const l = live();
    if (l) { if (l.event !== d.id) throw err('EVENT_BUSY'); return { ...admin(), started: true, already: true, event: d.id, instance: l.id, e: pub(l) }; }
    if (!confirmed) return { confirm: { event: d.id, starts_in_s: d.lead_s } };
    const e = begin(d.id, 'gm');
    return { ...admin(), started: true, event: d.id, instance: e.id, e: pub(e) };
  };

  function ping({ p_instance, p_x, p_z, p_catch = false }, who = 'me') {
    advance();
    const e = S.runs.find((x) => x.id === p_instance && x.event === 'golden_goose'); if (!e) return { ok: false, error: 'NO_EVENT' };
    if (e.state !== 'running') return { ok: false, error: 'NOT_ACTIVE', e: pub(e) };
    const t = now() - e.starts - e.params.reveal_ms; if (t < 0) return { ok: false, error: 'NOT_YET' };
    const g = posAt(e.params.path, t), d = Math.hypot(p_x - g[0], p_z - g[1]);
    if (d > GOOSE.near_r) return { ok: true, near: false, d: +d.toFixed(1) };
    const k = e.id + ':' + who, p = S.part.get(k) || { ms: 0, last: null }; S.part.set(k, p);
    if (p.last != null && now() - p.last <= 4000) p.ms += Math.min(2500, now() - p.last);
    p.last = now();
    if (p_catch && d <= GOOSE.catch_r + GOOSE.lag_r) {
      if (!e.outcome && now() < e.ends) { e.outcome = 'caught'; e.params = { ...e.params, catcher: { id: who, name: who }, at: g.map((v) => +v.toFixed(2)), caught_ms: Math.round(t) }; finish(e, 'ended', 'caught'); return { ok: true, near: true, caught: true, e: pub(e) }; }
      return { ok: true, near: true, caught: false, late: true, e: pub(e) };
    }
    let boosted = false;
    if (d <= GOOSE.panic_r && e.params.boosts < GOOSE.boosts && t - (e.params.boost_ms ?? -1e9) >= GOOSE.boost_cd_ms) {
      const mult = Math.min(GOOSE.boost_max, e.params.mult * GOOSE.boost), f = mult / e.params.mult;
      e.params = { ...e.params, path: e.params.path.map((q) => (q[2] <= t ? q : [q[0], q[1], Math.round(t + (q[2] - t) / f)])), boosts: e.params.boosts + 1, mult: +mult.toFixed(4), boost_ms: Math.round(t) };
      // (the point where it stands now starts the faster part, as private.goose_retime)
      const i = e.params.path.findIndex((q) => q[2] > t); if (i > 0) e.params.path.splice(i, 0, [g[0], g[1], Math.round(t)]);
      say('upd', e); boosted = true;
    }
    return { ok: true, near: true, d: +d.toFixed(1), ms: p.ms, eligible: p.ms >= GOOSE.min_ms, boosted, caught: p_catch ? false : null };
  }
  S.rpc = async (fn, a = {}) => {
    if (fn === 'special_event_tick') { advance(); const last = [...S.runs].reverse().find((x) => (x.state === 'ended' || x.state === 'cancelled') && now() - x.ended < 60000); return { now: now(), live: pub(live()), last: pub(last) || null, mine: S.mine.slice() }; }
    if (fn === 'goose_ping') return ping(a);
    return null;
  };
  return S;
}
