// BETA ONLINE: THE SPECIAL EVENTS on this page (gmcmds, Roy 19.11: "SPECIAL EVENT - NOT BUILT YET??? build it"). The server
// keeps them (private.gm_events, migration 20261224100000_gm_admin_events.sql: /specialevent, /exprate, /startmapevent ...) and
// its own EXP and drachma limits follow them; this page learns them from gm_registry().events and from the server's 'gm_event'
// message on chat:global (only the server writes it) and multiplies what a kill gives her while one runs:
//   exp      every EXP she gets (main.js giveExp asks g.expMult(): x the event, after the EXP potion's x2)
//   drop     each item a monster leaves (not the coin, not a boss's spoils): copied once more with the chance x - 1
//   drachma  the coins a monster leaves x the event
//   boss     each piece of a boss's spoils (main.js onEnemyKilled special drops): copied once more with the chance x - 1
// A zone's event counts only while she stands in that zone (rt.me().zone). Never stacked: the highest of a kind counts (as on
// the server). An event ends by itself at its time (the server's clock: the skew of gm_registry().now is applied).
import { t } from '../../i18n.js';
import { GX, fmt } from './strings.js';

export const KINDS = ['exp', 'drop', 'drachma', 'boss'];
export function installEvents(g, { say = () => {}, zone = () => null, toast = null } = {}) {
  let list = [], skew = 0;
  const live = () => { const now = Date.now() - skew; return list.filter((e) => +e.ends > now && (!e.zone || e.zone === zone())); };
  const mult = (k) => { let m = 1; for (const e of live()) if (e.kind === k && +e.x > m) m = +e.x; return m; };
  const set = (events, serverNow = null) => { if (Array.isArray(events)) list = events.filter((e) => e && KINDS.includes(e.kind) && Number.isFinite(+e.x) && Number.isFinite(+e.ends)); if (serverNow) skew = Date.now() - serverNow; };
  const kindName = (k) => t(GX.evKind[k] || GX.evKind.exp);
  const left = (e) => Math.max(1, Math.round((+e.ends - (Date.now() - skew)) / 60000));
  const line = (e) => fmt(t(e.zone ? GX.evLineZone : GX.evLine), { k: kindName(e.kind), x: +e.x, m: left(e), zone: e.zone || '', by: e.by || 'GM' }) + (e.label ? ` · ${e.label}` : '');
  const describe = () => { const l = live(); return l.length ? l.map(line).join(' | ') : t(GX.evNone); };

  // EXP: x the event on top of what g.expMult already gave (the EXP potion)
  const exp0 = g.expMult;
  g.expMult = () => (exp0 ? exp0() || 1 : 1) * mult('exp');
  // drops, coins and boss spoils of a kill this page rewards (main.js onEnemyKilled): g.dropLoot is wrapped for that call only
  const kill0 = g.onEnemyKilled;
  // copies on top of the one: x 2 -> one more, x 2.5 -> one more and a second half the time
  const extra = (m) => Math.floor(m) - 1 + (Math.random() < m - Math.floor(m) ? 1 : 0);
  const kill = function (e, ...rest) {
    const md = mult('drop'), mc = mult('drachma'), mb = mult('boss'), dl = g.dropLoot;
    if (!e || e._rewarded || (md === 1 && mc === 1 && mb === 1) || typeof dl !== 'function') return kill0.call(this, e, ...rest);
    g.dropLoot = Object.assign((id, n, x, z, special, ...more) => { // (keeps dl's marks: interiors.js reads dropLoot.safe)
      if (id === 'drachma') return dl(id, Math.max(1, Math.round((+n || 1) * mc)), x, z, special, ...more);
      const r = dl(id, n, x, z, special, ...more);
      for (let i = 0, k = extra(special ? mb : md); i < k; i++) dl(id, n, x, z, special, ...more);
      return r;
    }, dl);
    try { return kill0.call(this, e, ...rest); } finally { g.dropLoot = dl; }
  };
  if (typeof kill0 === 'function') g.onEnemyKilled = kill;

  // the server's word: {k: 'start' | 'end', events, kinds, x, minutes, zone, label, n}
  function heard(m) {
    set(m?.events);
    if (m?.k === 'start') {
      const kinds = (m.kinds || []).map(kindName).join(', ');
      const s = fmt(t(m.zone ? GX.evStartZone : GX.evStart), { k: kinds, x: +m.x, m: m.minutes, zone: m.zone || '', by: m.n || 'GM' }) + (m.label ? ` · ${m.label}` : '');
      say(s); toast?.(s, 7000);
    } else if (m?.k === 'end') say(fmt(t(GX.evEnd), { k: (m.kinds || []).map(kindName).join(', '), by: m.n || 'GM' }));
  }
  let told = false;
  // once, when she enters: what runs now
  const greet = () => { if (told) return; told = true; if (live().length) say(fmt(t(GX.evRunning), { list: describe() })); };
  const dispose = () => { if (exp0 !== undefined) g.expMult = exp0; else delete g.expMult; if (g.onEnemyKilled === kill) g.onEnemyKilled = kill0; };
  return { set, mult, live, heard, greet, describe, line, dispose, get list() { return list; } };
}
