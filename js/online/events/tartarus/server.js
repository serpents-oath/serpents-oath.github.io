// BETA ONLINE, SPECIAL EVENT "TARTARUS": the server's half as the page reaches it.
//   devTartarusServer(o)   the page's stand-in: the migration's rules (server/supabase/migrations/20261227100000_tartarus_event.sql)
//                          on Maps, for a dev start with no account (?mode=online&play=1&tartarus=...), the tests, and the
//                          fight on paper (tests/tartarus_rules.mjs). Pure: no DOM. tests/tartarus_sql.mjs plays the same
//                          script against the SQL and this and compares the answers.
//   tartarusServer(g, rt)  what the game calls: the real RPCs while connected, else the stand-in. Every call answers the
//                          event's view ({ok, state, ...}) or throws an Error with .code (the SQL's codes, core.js CODES).
// The server is the source of truth for the site, the clock, the chosen (up to 20), the hit points, the hands, the phases, the shield, the
// seal, the completion and the rewards (core.js header). The stand-in keeps the same numbers (core.js TT).
import { TT, SITES, SITE_RECENT, REWARD, bossHpFor, handHpFor, capRate, handsFor, sealHandsFor, activeHands, shieldAt, expFor, gearBand, premiumCount } from './core.js';
import { rollLoot } from '../../dungeons/rules.js';

const err = (code) => Object.assign(new Error(code), { code });
const uuidish = (rnd) => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/[x]/g, () => ((rnd() * 16) | 0).toString(16));

// o.now: seconds (the tests move it); o.who: { me: () => characterId, char(id) -> {id, name, level, account} }; o.rnd; o.cfg: TT overrides
export function devTartarusServer({ now = () => Date.now() / 1000, who = null, rnd = Math.random, cfg = {}, tell = null } = {}) {
  const C = { ...TT, ...cfg, shield: { ...TT.shield, ...(cfg.shield || {}) }, seal: { ...TT.seal, ...(cfg.seal || {}) } };
  const events = [], att = new Map(), rewards = new Map(), premium = new Map(), log = [];
  const key = (e, c) => e + '|' + c;
  const note = (e, c, what, d = {}) => { log.push({ e, c, what, d, at: now() }); if (log.length > 2000) log.shift(); };
  const me = () => who?.me?.() || null;
  const mine = (c) => { if (!me()) throw err('NOT_SIGNED_IN'); if (!c || c !== me()) throw err('NOT_FOUND'); };
  const members = (E) => [...att.values()].filter((a) => a.e === E.id);
  const chosen = (E) => members(E).filter((a) => a.selected).sort((a, b) => a.slot - b.slot);
  const ms = (s) => (s == null ? null : Math.round(s * 1000));
  const shieldNow = (E) => {
    const p3 = E.phaseAt[2]; if (E.state !== 'active' || p3 == null || E.sealAt != null) return { up: false, idx: -1, a: E.shield.a, mx: E.shield.mx };
    const S = shieldAt(now() - p3, C.shield); if (S.idx < 0) return { up: false, idx: -1, a: E.shield.a, mx: E.shield.mx };
    const a = E.shield.idx === S.idx ? E.shield.a : [E.shield.mx, E.shield.mx];
    return { idx: S.idx, mx: E.shield.mx, a, up: S.up && !(E.shield.idx === S.idx && a[0] <= 0 && a[1] <= 0), until: ms(p3 + C.shield.firstS + S.idx * C.shield.everyS + C.shield.maxS) };
  };
  const view = (E, c = null) => {
    if (!E) return { ok: true, event: null, now: ms(now()) };
    const a = c ? att.get(key(E.id, c)) : null, t = now();
    const act = E.state === 'active' && t >= E.fightAt && !(E.gateUntil > t) ? activeHands(E.hands, E.phase, E.n, t, E.sealAt != null) : [];
    return {
      ok: true, now: ms(t), id: E.id, state: E.state, site: E.site, x: E.x, z: E.z, seed: E.seed, test: E.test, announced_at: ms(E.announcedAt), lock_at: ms(E.lockAt),
      fight_at: ms(E.fightAt), done_at: ms(E.doneAt), end_reason: E.why, n: E.n, boss_hp: E.hp, hp_left: Math.max(0, E.hp - E.dmg), phase: E.phase, phase_at: [...E.phaseAt],
      gate_until: ms(E.gateUntil), hands: E.hands.map((h) => ({ ...h })), active: act, shield: shieldNow(E),
      seal: E.sealAt == null ? null : { at: ms(E.sealAt), n: E.sealN, fails: E.sealFails },
      attendees: members(E).filter((m) => m.inZone && m.seen > t - C.attendFreshS).length,
      roster: chosen(E).map((m) => ({ id: m.c, name: who?.char?.(m.c)?.name || m.c, level: m.level, slot: m.slot, alive: m.alive, here: m.left == null && m.beat > t - 20, eligible: m.eligible })),
      premium: E.state === 'defeated' ? [...premium.values()].filter((p) => p.e === E.id).sort((x, y) => x.slot - y.slot).map((p) => ({ slot: p.slot, item: p.item, n: p.n, taken: p.by != null, by: p.by ? who?.char?.(p.by)?.name || p.by : null })) : [],
      me: a ? { attending: a.inZone, selected: a.selected, slot: a.slot, eligible: a.eligible, dmg: a.dmg, premium: [...premium.values()].find((p) => p.e === E.id && p.by === c)?.slot ?? null, rewarded: rewards.has(key(E.id, c)) } : null,
    };
  };
  const say = (E, k) => { try { tell?.({ ...view(E), k }); } catch { /* */ } };
  // the state machine's clock (the SQL's private.tartarus_tick)
  const tick = (E) => {
    if (!E) return E; const t = now();
    if (E.state === 'announced' && t >= E.lockAt) {
      const seen = new Map(); // one per account, the freshest
      for (const m of members(E).filter((m) => m.inZone && m.alive && m.seen >= E.lockAt - C.attendFreshS).sort((a, b) => b.seen - a.seen)) if (!seen.has(m.account)) seen.set(m.account, m);
      const pool = [...seen.values()].map((m) => [rnd(), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, C.maxPlayers);
      E.lockedAt = t;
      if (pool.length < C.minPlayers) { E.state = 'cancelled'; E.doneAt = t; E.why = 'no_attendees'; note(E.id, null, 'cancelled', { why: 'no_attendees' }); say(E, 'cancel'); return E; }
      pool.forEach((m, i) => { m.selected = true; m.slot = i; m.beat = t; m.left = null; });
      E.n = pool.length; E.hp = bossHpFor(pool.map((m) => m.level), { bossHp: C.bossHp }); // (Roy 20.11: 43,200 for any party)
      const hmx = handHpFor(E.hp, E.n, { handHpFrac: C.handHpFrac, handExp: C.handExp, refN: C.refN });
      E.hands = Array.from({ length: C.hands }, () => ({ hp: hmx, mx: hmx, dn: 0 }));
      E.shield = { idx: -1, a: [0, 0], mx: Math.max(1, Math.round(E.hp * C.shield.anchorHpFrac)) };
      E.state = 'active'; E.dmg = 0; E.phase = 0; E.phaseAt = [E.fightAt, null, null, null];
      note(E.id, null, 'lock', { n: E.n, boss_hp: E.hp, chosen: pool.map((m) => ({ c: m.c, slot: m.slot, level: m.level })) }); say(E, 'lock');
    }
    if (E.state === 'active') {
      if (E.sealAt != null) {
        const k = Math.floor((t - E.sealAt) / C.seal.windowS);
        if (k > E.sealFails) { let sum = 0; for (const h of E.hands) if (h.dn === 0 && h.hp > 0) { h.hp = h.mx; sum += h.mx; } E.dmg = E.hp - sum; E.sealFails = k; note(E.id, null, 'seal_fail', { k, left: sum }); }
      }
      if (t > E.fightAt + C.fightMaxS) { E.state = 'failed'; E.doneAt = t; E.why = 'timeout'; note(E.id, null, 'failed', { why: 'timeout' }); say(E, 'failed'); }
      else if (t > E.fightAt + 30 && !chosen(E).some((m) => m.beat > t - C.graceS)) { E.state = 'failed'; E.doneAt = t; E.why = 'abandoned'; note(E.id, null, 'failed', { why: 'abandoned' }); say(E, 'failed'); }
    }
    return E;
  };
  const current = () => {
    const live = events.find((E) => E.state === 'announced' || E.state === 'active'); if (live) return tick(live);
    const t = now(); return events.filter((E) => E.doneAt != null && E.doneAt > t - (C.lootWindowS + C.restoreS + 5)).sort((a, b) => b.doneAt - a.doneAt)[0] || null;
  };
  const byId = (id) => events.find((E) => E.id === id) || null;

  const fns = {
    // (the framework's / the GM's side: private.tartarus_start / tartarus_cancel)
    start(opts = {}, by = null) {
      const cur = current(); if (cur && (cur.state === 'announced' || cur.state === 'active')) return { ...view(cur), existing: true };
      const t = now();
      if (!opts.force) { const last = events.filter((E) => E.doneAt != null && E.state !== 'cancelled').sort((a, b) => b.doneAt - a.doneAt)[0]; if (last && last.doneAt + C.cooldownS > t) return { ok: false, code: 'COOLDOWN', left_s: Math.ceil(last.doneAt + C.cooldownS - t) }; }
      const sites = C.sites || SITES; if (!sites.length) return { ok: false, code: 'NO_SITE' };
      let S;
      if (opts.site) { S = sites.find((s) => s.id === opts.site); if (!S) return { ok: false, code: 'NO_SITE' }; }
      else { const rec = Math.min(C.siteRecent ?? SITE_RECENT, sites.length - 1), used = events.slice(-rec || events.length).map((E) => E.site), pool = rec > 0 ? sites.filter((s) => !used.includes(s.id)) : sites; const P = pool.length ? pool : sites; S = P[Math.floor(rnd() * P.length)]; }
      const notice = opts.notice_s != null ? Math.max(10, Math.min(3600, +opts.notice_s)) : C.noticeS;
      const E = { id: uuidish(rnd), state: 'announced', site: S.id, x: S.x, z: S.z, seed: Math.floor(rnd() * 2147483647), test: opts.notice_s != null, by, announcedAt: t, lockAt: t + notice, fightAt: t + notice + C.eruptS,
        lockedAt: null, doneAt: null, why: null, n: 0, hp: 0, dmg: 0, phase: 0, phaseAt: [null, null, null, null], gateUntil: null, hands: [], shield: { idx: -1, a: [0, 0], mx: 0 }, sealAt: null, sealN: null, sealFails: 0 };
      events.push(E); note(E.id, by, 'start', { site: S.id, notice_s: notice }); say(E, 'announce');
      return { ...view(E), existing: false };
    },
    cancel(why = 'gm', by = null) {
      const E = events.find((x) => x.state === 'announced' || x.state === 'active'); if (!E) return { ok: true, event: null, cancelled: false };
      note(E.id, by, 'cancelled', { why, was: E.state }); E.state = 'cancelled'; E.doneAt = now(); E.why = String(why).slice(0, 40); say(E, 'cancel');
      return { ...view(E), cancelled: true };
    },
    tartarus_admin_start({ p_char: c, p_opts = {} }) { mine(c); if (!who?.admin?.(c)) throw err('NOT_ADMIN'); const o = { ...p_opts }; if (!C.allowTest) delete o.notice_s; return fns.start(o, c); },
    tartarus_admin_cancel({ p_char: c }) { mine(c); if (!who?.admin?.(c)) throw err('NOT_ADMIN'); return fns.cancel('gm', c); },
    tartarus_state({ p_char: c = null } = {}) { if (!me()) throw err('NOT_SIGNED_IN'); if (c) mine(c); return view(current(), c); },
    tartarus_attend({ p_char: c, p_x: x, p_z: z, p_alive: alive = true }) {
      mine(c); if (!Number.isFinite(x) || !Number.isFinite(z)) throw err('HIT_INVALID');
      const E = current(); if (!E) return view(null);
      const t = now(), W = who?.char?.(c) || {};
      if (E.state === 'announced') {
        const inZone = Math.hypot(x - E.x, z - E.z) <= (C.stagingR ?? C.arenaR);
        const a = att.get(key(E.id, c)) || { e: E.id, c, account: W.account || c, first: t, selected: false, slot: null, beat: null, left: null, dmg: 0, refused: 0, credit: 0, creditAt: null, eligible: false };
        Object.assign(a, { level: W.level || 1, x, z, inZone, alive: alive !== false, seen: t }); att.set(key(E.id, c), a);
      } else if (E.state === 'active') { const a = att.get(key(E.id, c)); if (a?.selected) Object.assign(a, { beat: t, left: null, alive: alive !== false, x, z, seen: t }); }
      return view(E, c);
    },
    tartarus_leave({ p_char: c, p_event: id }) { mine(c); const a = att.get(key(id, c)); if (a) { a.left ??= now(); a.inZone = false; } note(id, c, 'leave'); return view(byId(id), c); },
    tartarus_hit({ p_char: c, p_event: id, p_hand: hand, p_dmg: dmg }) {
      mine(c);
      if (!Number.isFinite(dmg) || dmg < 0 || dmg > C.hitMax || !Number.isInteger(hand) || hand < 0 || hand > 7) throw err('HIT_INVALID');
      const E = tick(byId(id)); if (!E) throw err('NO_EVENT');
      const m = att.get(key(id, c)); if (!m?.selected) throw err('NOT_CHOSEN');
      const t = now();
      if (E.state !== 'active' || t < E.fightAt) return { ...view(E, c), took: 0, why: 'not_active' };
      const rate = capRate(m.level, { dps: C.dps, strikeK: C.strikeK, capMul: C.capMul }), burst = rate * C.burstS; // (capMul x dps x strikeK a second, any level)
      const cr = Math.min(burst, m.credit + rate * Math.min(60, Math.max(0, t - (m.creditAt ?? E.fightAt))));
      const want = Math.min(Math.round(dmg), Math.floor(cr)), seal = E.sealAt != null;
      let took = 0, why = null;
      const S = shieldNow(E); if (S.idx >= 0 && E.shield.idx !== S.idx) E.shield = { idx: S.idx, a: [E.shield.mx, E.shield.mx], mx: E.shield.mx };
      const up = S.idx >= 0 && S.up && !(E.shield.a[0] <= 0 && E.shield.a[1] <= 0);
      if (E.gateUntil > t) why = 'gate';
      else if (hand >= 6) {
        if (!up) why = 'no_shield';
        else { took = Math.min(want, Math.max(0, E.shield.a[hand - 6])); E.shield.a[hand - 6] -= took; if (E.shield.a[0] <= 0 && E.shield.a[1] <= 0) note(id, c, 'shield_break', { idx: S.idx }); }
      } else if (up) why = 'shield';
      else if (!activeHands(E.hands, E.phase, E.n, t, seal).includes(hand)) why = 'hand_down';
      else {
        const h = E.hands[hand];
        const nxt = E.phase < 3 ? C.phases[E.phase + 1] : C.seal.frac;
        const room = seal ? h.hp : Math.min(h.hp, Math.max(0, Math.ceil(E.hp * (1 - nxt)) - E.dmg));
        took = Math.min(want, Math.max(0, room)); h.hp -= took; E.dmg += took;
        if (seal) { if (h.hp <= 0) { h.hp = 0; h.dn = -1; note(id, c, 'seal_break', { hand }); } }
        else if (h.hp <= 0) { h.hp = h.mx; h.dn = Math.round((t + C.handRespawnS) * 100) / 100; note(id, c, 'hand_break', { hand, phase: E.phase }); }
        if (!seal && E.phase < 3 && E.dmg >= Math.ceil(E.hp * (1 - C.phases[E.phase + 1]))) {
          E.phase++; E.gateUntil = t + C.phaseHoldS; E.phaseAt[E.phase] = Math.round(t * 100) / 100;
          for (const x of E.hands) { x.hp = x.mx; x.dn = 0; }
          if (E.phase === 2) E.shield = { idx: -1, a: [0, 0], mx: E.shield.mx };
          note(id, c, 'phase', { phase: E.phase, s: Math.round((t - E.fightAt) * 10) / 10 });
        } else if (!seal && E.phase === 3 && E.dmg >= Math.ceil(E.hp * (1 - C.seal.frac))) {
          const sn = sealHandsFor(E.n), each = Math.max(1, Math.ceil((E.hp - E.dmg) / sn));
          E.hands = E.hands.map((_, i) => (i < sn ? { hp: each, mx: each, dn: 0 } : { hp: 0, mx: each, dn: -1 }));
          E.sealAt = t; E.sealN = sn; E.sealFails = 0; E.dmg = E.hp - each * sn;
          note(id, c, 'seal', { n: sn, each, s: Math.round((t - E.fightAt) * 10) / 10 });
        } else if (seal) E.dmg = E.hp - E.hands.reduce((a, x) => a + (x.dn === 0 ? Math.max(0, x.hp) : 0), 0);
      }
      Object.assign(m, { credit: cr - took, creditAt: t, dmg: m.dmg + took, refused: m.refused + (Math.round(dmg) - took), beat: t, left: null });
      if (E.sealAt != null && E.dmg >= E.hp) {
        const minS = E.hp / Math.max(1, chosen(E).reduce((a, x) => a + capRate(x.level, { dps: C.dps, strikeK: C.strikeK, capMul: C.capMul }), 0)), fs = t - E.fightAt;
        if (fs < minS) { E.hands[hand].hp = 1; E.hands[hand].dn = 0; E.dmg = E.hp - 1; note(id, c, 'too_fast', { s: fs, min_s: minS }); }
        else {
          E.state = 'defeated'; E.doneAt = t; E.why = 'sealed';
          for (const x of chosen(E)) x.eligible = x.beat > t - C.graceS;
          const P = (C.reward || REWARD).premium, total = P.reduce((a, r) => a + r[2], 0), nP = Math.max(1, Math.ceil(E.n * C.premiumShare));
          for (let k = 0; k < nP; k++) { let u = rnd() * total, row = P[P.length - 1]; for (const r of P) { u -= r[2]; if (u < 0) { row = r; break; } } premium.set(key(E.id, k), { e: E.id, slot: k, item: row[0], n: row[1], by: null, at: null, acked: null }); }
          note(id, null, 'defeated', { s: Math.round(fs * 10) / 10, n: E.n, boss_hp: E.hp }); say(E, 'defeated');
        }
      }
      return { ...view(E, c), took, why };
    },
    tartarus_claim({ p_char: c, p_event: id }) {
      mine(c); const E = byId(id); if (!E) throw err('NO_EVENT'); if (E.state !== 'defeated') throw err('NOT_DONE');
      const m = att.get(key(id, c)); if (!m?.selected || !m.eligible) throw err('NOT_ELIGIBLE');
      let row = rewards.get(key(id, c)), fresh = false;
      if (!row) {
        const R = C.reward || REWARD, L = { ...R.loot, gear: { ...R.loot.gear, lvl: gearBand(m.level) } };
        row = { reward: { exp: expFor(m.level, R), drachma: Math.round(R.drachma * (.9 + rnd() * .2)), ...rollLoot(L, rnd) }, at: now(), acked: null, gear: null };
        rewards.set(key(id, c), row); fresh = true; note(id, c, 'reward', row.reward);
      }
      return { ok: true, event: id, reward: row.reward, fresh, acked: row.acked != null };
    },
    tartarus_ack({ p_char: c, p_event: id, p_gear: gid }) {
      mine(c); const row = rewards.get(key(id, c)); if (!row) throw err('NOT_ELIGIBLE');
      if (row.acked != null) return { ok: true, acked: true, again: true };
      if (!row.reward.gear ? gid != null && gid !== 'none' : typeof gid !== 'string' || !gid || gid.length > 120) throw err('GEAR_INVALID');
      row.acked = now(); row.gear = row.reward.gear ? gid : null; note(id, c, 'ack', { gear: row.gear });
      return { ok: true, acked: true, again: false };
    },
    tartarus_grab({ p_char: c, p_event: id, p_slot: slot }) {
      mine(c); const E = byId(id); if (!E) throw err('NO_EVENT'); if (E.state !== 'defeated') throw err('NOT_DONE');
      const m = att.get(key(id, c)); if (!m?.selected || !m.eligible) throw err('NOT_ELIGIBLE');
      const p = premium.get(key(id, slot)); if (!p) throw err('NOT_FOUND');
      if (p.by === c) return { ok: true, slot, item: p.item, n: p.n, again: true, acked: p.acked != null };
      if (p.by != null) return { ok: false, code: 'SLOT_TAKEN' };
      if (now() > E.doneAt + C.lootWindowS) return { ok: false, code: 'WINDOW_OVER' };
      if ([...premium.values()].some((q) => q.e === id && q.by === c)) return { ok: false, code: 'ALREADY_HAVE' };
      p.by = c; p.at = now(); note(id, c, 'premium', { slot, item: p.item, n: p.n }); say(E, 'premium');
      return { ok: true, slot, item: p.item, n: p.n, again: false, acked: false };
    },
    tartarus_ack_premium({ p_char: c, p_event: id }) { mine(c); let any = false; for (const p of premium.values()) if (p.e === id && p.by === c) { p.acked ??= now(); any = true; } return { ok: true, acked: any }; },
    tartarus_pending({ p_char: c }) {
      mine(c);
      return { rewards: [...rewards.entries()].filter(([k, r]) => k.endsWith('|' + c) && r.acked == null).map(([k, r]) => ({ event: k.split('|')[0], reward: r.reward })),
        premium: [...premium.values()].filter((p) => p.by === c && p.acked == null).map((p) => ({ event: p.e, slot: p.slot, item: p.item, n: p.n })) };
    },
  };
  return {
    isLocal: true, C, events, att, rewards, premium, log, view, current,
    async rpc(name, a = {}) { const f = fns[name]; if (!f || name === 'start' || name === 'cancel') throw err('UNKNOWN'); return f(a); },
    call(name, a = {}) { const f = fns[name]; if (!f) throw err('UNKNOWN'); return f(a); },
    start: (o, by) => fns.start(o, by), cancel: (why, by) => fns.cancel(why, by),
  };
}

// ------------------------------------------------------------------ the page's side
// the real server while connected and signed in as a character; the stand-in for a dev start (no account). Unlike the party
// dungeons there is no falling back to the stand-in in the middle of a real event: the event is the server's alone.
export function tartarusServer(g, rt, { client = null, dev = null } = {}) {
  let local = dev;
  const me = () => g.onlineChar?.id || rt?.meId?.() || 'dev-hero';
  const live = () => !!client && rt?.status === 'on' && !!g.onlineChar?.id;
  const stand = () => (local ||= devTartarusServer({
    now: () => Date.now() / 1000,
    who: { me, admin: () => true, char: (id) => ({ id, name: id === me() ? g.onlineChar?.name || g.hero?.name || 'Hero' : id, level: id === me() ? g.hero?.level || 1 : 200, account: id }) },
    tell: (m) => api.onTell?.(m),
  }));
  const api = {
    me, onTell: null,
    get mode() { return live() ? 'server' : 'local'; },
    get local() { return live() ? null : stand(); },
    now: () => (live() && rt?.serverNow ? rt.serverNow() : Date.now()),
    async call(name, args = {}) { const a = { p_char: me(), ...args }; return live() ? client.rpc(name, a) : stand().rpc(name, a); },
  };
  return api;
}
