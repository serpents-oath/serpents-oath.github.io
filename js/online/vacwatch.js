// BETA ONLINE: ANTICHEAT, the mob vacuum as the other pages see it (Roy 31.10: "If you see someone pulling all the monsters
// to them, they should get a ban"; server/supabase/migrations/20261110180000_anticheat_rules.sql, ac_witness 'vacuum').
// The server never sees a monster: one page RUNS each shared monster and sends its states ('ms', signed, online/authority.js);
// every other page follows them. A cheating runner can move the monsters it runs anywhere, and everyone sees that, so the
// watching pages judge. Only the RUNNER is ever accused (`from` of the states): a page cannot move another player's monsters
// for anyone but itself, so nobody can be framed by monsters moving round them.
//   a pull: a monster run by R lands within VAC.near of R's position (its signed position, rt.players()), having either
//           jumped VAC.jump m or more in one state at VAC.speed m/s or more (the fastest monster runs 13 m/s; a skill's pull
//           moves one a metre or two), or being VAC.far m or more from where this page first heard of it (twice the longest
//           leash, 45 m, and some: a page that first heard of one mid-chase sees at most ~90 m of honest chase)
//   a vacuum: within VAC.window ms, VAC.mobs or more different monsters of VAC.spots or more different spots pulled to R;
//           VAC.events of them within VAC.within ms => reported once (ac_witness(R, 'vacuum', {mobs, spots, jump, v})), then
//           not again for VAC.gap ms. The server bans only with several independent witnesses and the runner's own EXP.
// Time: the later of this page's receive time and the runner's own clock between two states (a runner that lies about its
// clock to look slow only hides; it cannot make an honest one look fast), never under VAC.minDt.
export const VAC = { jump: 15, speed: 30, near: 6, far: 100, mobs: 8, spots: 3, window: 5000, events: 2, within: 60000, gap: 300000, minDt: 80, keep: 120000 };

// a monster's spot from its name: wild spots 'spot:gen:i' (online/mobspots.js), others 'kind:...:n'
export function spotOf(id) {
  const p = String(id).split(':');
  return p.length >= 3 ? p.slice(0, -2).join(':') : p.length === 2 ? p[0] : String(id);
}

// the judging alone (no game, no network): onMs(payload, from) with each 'ms'; posOf(cid) -> {x, z} | null;
// report(cid, detail) when a vacuum is seen; now() in ms
export function createVacWatch({ posOf, report, now = () => performance.now(), opts = {} } = {}) {
  const V = { ...VAC, ...opts };
  const mobs = new Map();  // monster name -> { hx, hz, x, z, at, t }
  const pulls = new Map(); // runner -> [{ id, spot, at, d, v }]
  const events = new Map(); // runner -> [at]
  const said = new Map();  // runner -> when reported
  const stats = { states: 0, pulls: 0, events: 0, reports: 0 };
  function onMs(p, from) {
    if (!p || typeof from !== 'string' || !Array.isArray(p.m)) return;
    const tn = now(), R = posOf(from), ts = Number.isFinite(p.t) ? p.t : null;
    let list = pulls.get(from);
    for (const o of p.m.slice(0, 80)) {
      if (!o || typeof o.i !== 'string' || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
      stats.states++;
      const M = mobs.get(o.i);
      if (!M) { mobs.set(o.i, { hx: o.x, hz: o.z, x: o.x, z: o.z, at: tn, t: ts }); continue; }
      const d = Math.hypot(o.x - M.x, o.z - M.z);
      const dt = Math.max(V.minDt, tn - M.at, ts != null && M.t != null ? ts - M.t : 0) / 1000;
      const v = d / dt, far = Math.hypot(o.x - M.hx, o.z - M.hz);
      M.x = o.x; M.z = o.z; M.at = tn; M.t = ts;
      if (!R || !Number.isFinite(R.x) || !Number.isFinite(R.z) || Math.hypot(o.x - R.x, o.z - R.z) > V.near) continue;
      if (!((d >= V.jump && v >= V.speed) || far >= V.far)) continue;
      if (!list) pulls.set(from, (list = []));
      list.push({ id: o.i, spot: spotOf(o.i), at: tn, d: Math.max(d, far), v });
      stats.pulls++;
    }
    if (!list) return;
    while (list.length && tn - list[0].at > V.window) list.shift();
    const ids = new Set(list.map((x) => x.id)), spots = new Set(list.map((x) => x.spot));
    if (ids.size < V.mobs || spots.size < V.spots) return;
    let ev = events.get(from); if (!ev) events.set(from, (ev = []));
    if (!ev.length || tn - ev[ev.length - 1] >= V.window) { ev.push(tn); stats.events++; } // (one event per window)
    while (ev.length && tn - ev[0] > V.within) ev.shift();
    if (ev.length < V.events || tn - (said.get(from) ?? -Infinity) < V.gap) return;
    said.set(from, tn); stats.reports++;
    const top = list.reduce((a, x) => ({ d: Math.max(a.d, x.d), v: Math.max(a.v, x.v) }), { d: 0, v: 0 });
    report(from, { mobs: ids.size, spots: spots.size, jump: Math.round(top.d * 10) / 10, v: Math.round(Math.min(top.v, 99999) * 10) / 10 });
    list.length = 0;
  }
  // forget monsters not heard for a while (a page that walks the world for hours)
  function sweep() { const tn = now(); for (const [id, M] of mobs) if (tn - M.at > V.keep) mobs.delete(id); }
  return { onMs, sweep, stats, _mobs: mobs };
}

// online: listen to the monsters' states on my zone channel and tell the server (online/layer.js)
export function installVacWatch(rt) {
  const W = createVacWatch({
    posOf: (cid) => { const p = rt.players?.()?.get?.(cid); return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : null; },
    report: (cid, detail) => { try { rt.rpc?.('ac_witness', { p_target: cid, p_kind: 'vacuum', p_detail: detail })?.catch?.(() => {}); } catch { /* no server: nothing to tell */ } },
  });
  const off = rt.onZone('ms', (p, from) => { if (from !== rt.meId?.()) W.onMs(p, from); });
  const iv = setInterval(() => W.sweep(), 30000);
  return { ...W, dispose: () => { off?.(); clearInterval(iv); } };
}
