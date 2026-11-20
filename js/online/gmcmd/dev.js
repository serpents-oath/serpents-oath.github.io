// BETA ONLINE: an in-page stand-in for the GM command system's server functions (gm144, rebuilt in gm157), for the browser test
// (tests/gm157.mjs) and the console. The same rules as server/supabase/migrations/20261214100000_gm_commands.sql for what the
// page sees: gm_registry's role filter, gm_exec's parse, resolve (aliases), permission first, availability, the hand-offs
// (chat / panel / client), the confirmation nonce (once, bound to the line) and the idempotency key (once); a few server
// commands answer as the server does (ignore, unignore, ignored, heal, notice, timerall, eventstatus, ban, level, givedrachma,
// item, commandstatus; gmcmds: the rate events, job, skills, servermessage; specialevents: /specialevent, by events/dev.js as D.special); the others answer NOT_BUILT. tests/gm157_sql.mjs checks the real SQL on Postgres.
// It decides nothing in the game: it is never installed by the game itself (only a test or the console passes it as rt.rpc).
//   const D = devGmServer({ level: 0 | 3 | 5, me: {id, name}, players: [{id, name}], installed: true })
//   D.rpc(fn, args)  -> what the server would answer (throws { status: 404 } for a missing function when installed is false)
//   D.calls          every call made, D.flagOff(name)   the owner's switch
import { COMMANDS, resolve } from './registry.js';
import { devSpecialServer } from '../events/dev.js';

const err = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const state = (c, flags) => (c.avail === 'na' ? 'na' : c.avail === 'off' ? 'off' : flags.has(c.name) ? 'flag' : c.env === 'staging' ? 'env' : null);

export function devGmServer({ level = 0, me = { id: 'me', name: 'Phaidra' }, players = [], installed = true } = {}) {
  const D = { level, me, players, installed, calls: [], flags: new Set(), ignored: new Map(), nonces: new Map(), idem: new Map(), drachma: 0, levelNow: 1, grants: 0, bans: [], events: [], evId: 0, special: devSpecialServer() };
  const role = () => (D.level >= 5 ? 'admin' : D.level >= 3 ? 'gm' : 'player');
  const byName = (n) => [D.me, ...D.players].find((p) => p.name.toLowerCase() === String(n || '').toLowerCase()) || null;
  const target = (n) => { const p = byName(n); if (!p) throw err('NO_SUCH_PLAYER'); return p; };
  D.flagOff = (name, off = true) => { if (off) D.flags.add(name); else D.flags.delete(name); };

  // the rate events (20261224100000_gm_admin_events.sql gm_event_cmd; /startevent since specialevents, Roy 19.11): the same words and answers, kept in the page
  const KINDS = { exp: ['exp'], xp: ['exp'], drop: ['drop'], loot: ['drop'], drachma: ['drachma'], coin: ['drachma'], meso: ['drachma'], boss: ['boss'], all: ['exp', 'drop', 'drachma', 'boss'] };
  const RATE = { exprate: 'exp', droprate: 'drop', mesorate: 'drachma', bossdroprate: 'boss' };
  const live = () => D.events.filter((e) => e.ends > Date.now());
  const kindsOf = (w) => { const k = KINDS[String(w || '').toLowerCase()]; if (!k) throw err('EVENT_KIND'); return k; };
  const xOf = (w) => { const m = /^x?(\d{1,2}(?:\.\d{1,2})?)x?$/i.exec(String(w || '')); const v = m ? +m[1] : NaN; if (!(v >= 1.1 && v <= 5)) throw err('MULT_INVALID'); return v; };
  function event(c, a, confirmed) {
    const [a0, a1, a2] = a.pos, zone = /map/.test(c.name) ? D.me.zone || 'z0' : null;
    let ks, x, mins = 60, stop = false;
    if (RATE[c.name]) { ks = [RATE[c.name]]; if (!a0) return { status: true, events: live() }; if (/^(1|off|stop|end|normal)$/i.test(a0)) stop = true; else { x = xOf(a0); mins = +(a1 || 60); } }
    else if (c.name === 'endevent' || c.name === 'stopmapevent') { stop = true; ks = kindsOf(a0 || 'all'); }
    else { if (!a0 || /^(status|\?|list)$/i.test(a0)) return { status: true, events: live() }; if (/^(off|stop|end|cancel)$/i.test(a0)) { stop = true; ks = kindsOf(a1 || 'all'); } else { ks = kindsOf(a0); if (!a1) throw err('USAGE'); x = xOf(a1); mins = +(a2 || 60); } }
    if (!(mins >= 1 && mins <= 10080)) throw err('MINUTES_INVALID');
    const same = (e) => e.ends > Date.now() && ks.includes(e.kind) && e.zone === zone;
    if (stop) { const n = D.events.filter(same).length; D.events = D.events.filter((e) => !same(e)); return { stopped: true, kinds: ks, zone, ended: n, events: live() }; }
    if (!confirmed) return { confirm: { kinds: ks, x, minutes: mins, zone, label: null } };
    D.events = D.events.filter((e) => !same(e));
    for (const k of ks) D.events.push({ id: ++D.evId, kind: k, x, zone, label: null, ends: Date.now() + mins * 60000, by: D.me.name });
    return { started: true, kinds: ks, x, minutes: mins, zone, label: null, events: live() };
  }

  function registry() {
    const list = [];
    for (const c of COMMANDS) {
      const k = resolve(c.name); if (!k) continue;
      const st = state(k, D.flags);
      if (D.level === 0 ? !(k.min === 0 && st == null) : D.level >= 5 ? false : k.min > D.level) continue;
      list.push({ name: c.name, aliases: c.aliases, alias_of: c.aliasOf, cat: c.cat, min: c.min, need: k.min, disp: c.disp, state: st || 'on', handler: k.handler, usage: c.usage, ex: c.ex,
        sum: c.sum, why: c.why || k.why, warn: c.warn || k.warn, confirm: k.confirm, cd: k.cd, target: k.target });
    }
    return { level: D.level, role: role(), env: 'production', commands: list, ignored: [...D.ignored.keys()], timer: null, events: live(), now: Date.now() };
  }
  function parse(rest) {
    const pos = [], flags = {}; let flag = null;
    for (const m of rest.matchAll(/"([^"]*)"|(\S+)/g)) {
      if (flag) { flags[flag] = m[1] ?? m[2]; flag = null; } else if (m[1] == null && /^--[a-z]{1,12}$/.test(m[2])) flag = m[2].slice(2); else if (pos.length < 24) pos.push(m[1] ?? m[2]);
    }
    if (flag) flags[flag] = true;
    return { pos, flags, text: rest };
  }
  function run(c, a, confirmed) {
    const [a0, a1] = a.pos;
    switch (c.name) {
      case 'ignore': case 'unignore': { const p = target(a0); if (p.id === D.me.id) throw err('SELF'); if (c.name === 'ignore') D.ignored.set(p.id, p.name); else D.ignored.delete(p.id); return { name: p.name, id: p.id, on: c.name === 'ignore' }; }
      case 'ignored': return { list: [...D.ignored].map(([id, name]) => ({ id, name })) };
      case 'heal': if (!a0) return { self: true }; { const p = target(a0); return p.id === D.me.id ? { self: true } : { name: p.name, target: p.id }; }
      case 'notice': return { text: a.text };
      case 'timerall': { const n = +a0; if (!(n === 0 || (n >= 5 && n <= 3600))) throw err('SECONDS_INVALID'); return { ends: n ? Date.now() + n * 1000 : 0, secs: n, label: a.text.replace(/^\S+\s*/, '') || null, n: D.me.name }; }
      case 'eventstatus': return { events: live(), dungeons: [], timer: null, special: (D.special.runs.find((e) => e.state === 'announced' || e.state === 'running') || null) };
      case 'specialevent': return D.special.cmd(a.pos, confirmed);
      case 'startevent': case 'endevent': case 'startmapevent': case 'stopmapevent': case 'exprate': case 'droprate': case 'mesorate': case 'bossdroprate': return event(c, a, confirmed);
      case 'servermessage': return { text: a.text };
      case 'job': {
        const J = { warrior: 'warrior', archer: 'archer', bowman: 'archer', rogue: 'rogue', thief: 'rogue', mage: 'mage', wizard: 'mage' }[String(a0 || '').toLowerCase()];
        if (!J) throw err('JOB_INVALID');
        const p = a.flags.to ? target(a.flags.to) : D.me, other = p.id !== D.me.id, tier = a1 && /^\d+$/.test(a1) ? +a1 : 1; if (!(tier >= 1 && tier <= 5)) throw err('TIER_INVALID');
        if (other && !confirmed) return { confirm: { name: p.name, from: null, job: J, tier, path: null }, target: p.id };
        return { target: p.id, name: p.name, job: J, tier, path: null, level: D.levelNow, exp: 0, self: !other };
      }
      case 'skills': {
        const p = a.flags.to ? target(a.flags.to) : D.me, other = p.id !== D.me.id; if (other && D.level < 5) throw err('FORBIDDEN_TARGET');
        if (other && !confirmed) return { confirm: { name: p.name, job: a0 || 'all' }, target: p.id };
        return { target: p.id, name: p.name, job: a0 || 'all', n: 0, ids: [], owned: [], self: !other };
      }
      case 'ban': {
        const p = target(a0); if (p.id === D.me.id) throw err('SELF'); if (p.staff) throw err('STAFF_TARGET');
        const perm = /^(perm|permanent|forever)$/i.test(a1 || ''), n = perm ? null : +a1; if (!perm && !(n >= 1 && n <= 525600)) throw err('MINUTES_INVALID');
        const reason = a.text.replace(/^("[^"]*"|\S+)\s+\S+\s*/, '').trim(); if (reason.length < 3) throw err('REASON_REQUIRED');
        if (!confirmed) return { confirm: { name: p.name, level: p.level ?? 1, minutes: n, reason }, target: p.id };
        D.bans.push({ id: p.id, minutes: n, reason }); return { target: p.id, name: p.name, minutes: n, reason };
      }
      case 'level': case 'givedrachma': case 'item': {
        const p = a.flags.to ? target(a.flags.to) : D.me, other = p.id !== D.me.id;
        if (c.name === 'level') { const n = +a0; if (!(n >= 1 && n <= 300) || !/^\d+$/.test(a0 || '')) throw err('LEVEL_INVALID'); if (other && !confirmed) return { confirm: { name: p.name, from: 1, level: n }, target: p.id }; const from = D.levelNow; if (!other) D.levelNow = n; return { target: p.id, name: p.name, from, level: n, self: !other }; }
        if (c.name === 'givedrachma') { const n = +a0; if (!(n >= 1 && n <= 1e6) || !/^\d+$/.test(a0 || '')) throw err('AMOUNT_INVALID'); if (other && !confirmed) return { confirm: { name: p.name, amount: n }, target: p.id }; if (!other) D.drachma += n; return { target: p.id, name: p.name, amount: n, self: !other, drachma: D.drachma }; }
        if (!a0 || a0 === 'drachma' || !/^[A-Za-z0-9_~@^.-]{1,120}$/.test(a0)) throw err('ITEM_UNKNOWN');
        const n = +(a1 || 1); if (!(n >= 1 && n <= 999)) throw err('QUANTITY_INVALID');
        if (other && !confirmed) return { confirm: { name: p.name, item: a0, n }, target: p.id };
        return { target: p.id, name: p.name, item: a0, n, kind: 'item', grant: ++D.grants, self: !other };
      }
      case 'commandstatus': return { env: 'production', burst: 10, per_s: 0.5, commands: COMMANDS.length, on: COMMANDS.filter((x) => !state(x, D.flags) && x.handler !== 'alias').length, aliases: COMMANDS.filter((x) => x.handler === 'alias').length + COMMANDS.reduce((s, x) => s + x.aliases.length, 0),
        off: COMMANDS.filter((x) => x.avail === 'off').length, na: COMMANDS.filter((x) => x.avail === 'na').length, switched_off: [...D.flags], day: {}, chain_broken: 0 };
    }
    throw err('NOT_BUILT');
  }
  function exec({ p_line, p_nonce = null, p_idem = null }) {
    const line = String(p_line || '').trim().slice(0, 400);
    if (!/^\/[^\s/]/.test(line)) return { ok: false, error: 'UNKNOWN' };
    const typed = /^\/(\S+)/.exec(line)[1].toLowerCase(), rest = line.replace(/^\/\S+\s*/, '').trim(), c = resolve(typed);
    if (!c) return { ok: false, error: 'UNKNOWN' };
    const args = parse(rest), st = state(c, D.flags);
    if (D.level < c.min && !(D.level >= 5 && st)) return { ok: false, error: 'FORBIDDEN', name: c.name };
    if (st) return { ok: false, error: 'UNAVAILABLE', name: c.name, state: st, why: c.why };
    if (c.handler === 'chat' || c.handler === 'panel') return { ok: true, name: c.name, typed, run: c.handler, args };
    if (c.handler === 'client') return { ok: true, name: c.name, typed, run: 'client', args, audit: D.calls.length };
    if (p_idem != null) { if (!/^[A-Za-z0-9_-]{8,80}$/.test(p_idem)) return { ok: false, error: 'IDEM_INVALID', name: c.name }; if (D.idem.has(p_idem)) return { ...D.idem.get(p_idem), replay: true }; }
    const key = JSON.stringify([c.name, args.pos, args.flags]);
    let confirmed = false;
    if (p_nonce) { if (D.nonces.get(p_nonce) !== key) return { ok: false, error: 'CONFIRM_INVALID', name: c.name }; D.nonces.delete(p_nonce); confirmed = true; }
    let res;
    try { res = run(c, args, confirmed); } catch (e) { return { ok: false, error: e.code || 'ERROR', name: c.name }; }
    if (res.confirm) { const nonce = 'n' + Math.random().toString(36).slice(2); D.nonces.set(nonce, key); return { ok: false, error: 'CONFIRM', name: c.name, nonce, preview: res.confirm, expires_s: 60, warn: c.warn }; }
    const { target: _t, ...data } = res; void _t;
    const out = { ok: true, name: c.name, typed, run: 'server', args, data, audit: D.calls.length };
    if (p_idem != null) D.idem.set(p_idem, out);
    return out;
  }
  D.rpc = async (fn, a = {}) => {
    D.calls.push([fn, a]);
    if (fn === 'gm_registry' || fn === 'gm_exec') {
      if (!D.installed) throw Object.assign(new Error('UNEXPECTED: 404 PGRST202 Could not find the function'), { code: 'UNEXPECTED', status: 404, detail: '404 PGRST202 Could not find the function public.' + fn });
      return fn === 'gm_registry' ? registry() : exec(a);
    }
    if (fn === 'special_event_tick' || fn === 'goose_ping') return D.special.rpc(fn, a);
    if (fn === 'staff_command') { const p = target(a.p_target); return { ok: true, name: p.name, target: p.id, x: p.x ?? 0, z: p.z ?? 0 }; }
    return null;
  };
  return D;
}
