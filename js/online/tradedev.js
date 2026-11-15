// BETA ONLINE: the trade's server functions (server/supabase/migrations/20261105120000_trade.sql, and trade_norm's
// TRADE_UNTRADEABLE of 20261106120000_server_checks.sql) in plain JavaScript, for the
// tests: tests/online_trade.mjs runs it in node as the server between two game pages, and tests/trade_sql.mjs runs the same
// calls on the SQL on a real Postgres and checks the two agree. The game never loads it (no DOM; nothing here is used live).
//   const S = tradeServer({ now: () => Date.now(), send: (topic, payload) => ... })
//   S.addCharacter(id, { account, rev, drachma, world })     S.chars.get(id)
//   S.rpc(account, name, args)   trade_confirm / trade_withdraw / trade_cancel / trade_state, and (the tests' stand-ins)
//                                save_character_world and report_progress (the purse only: no bucket)
export const NEVER = ['drachma', 'lethe_water']; // TRADE_INVALID
// TRADE_UNTRADEABLE (20261106120000_server_checks.sql private.trade_untradeable, Roy 29.10: "quest items and keys refused by the
// SERVER too"): every quest item and key of the game, and the creation outfits (the old battle_dress among them; Roy 29.10 the
// two new ones, 20261107150000_creator_looks.sql; tests/server_checks.mjs checks the list). dress181 (Roy 15.11): the three
// creation outfits trade like any clothes again (20261217100000_dress181_outfits.sql); the old battle_dress stays
export const UNTRADEABLE = ['achilles_spear', 'arcadian_hide', 'ares_bronze', 'ariadne_thread', 'battle_dress', 'boar_track', 'broken_statuette',
  'bronze_key', 'canned_meat', 'charon_obol', 'den_key', 'fate_thread', 'fishing_net', 'fleece_thread', 'garum_jar',
  'gaze_stone', 'gorgon_blood', 'great_feather', 'gryphon_egg', 'gryphon_nest', 'hades_cap', 'hecate_key', 'honey_jar',
  'hoplon_shard', 'key_memory', 'key_tide', 'key_wind', 'kirrha_herb', 'lost_amphora', 'lost_scroll', 'lyre_string',
  'mastic_resin', 'moly', 'moly_herb', 'muse_note', 'olive_branch', 'rain_ring', 'riddle_scroll', 'rose_oil',
  'sacred_lamp', 'sacred_snakeskin', 'scythian_gorytos', 'sealed_letter', 'shepherd_flute', 'spring_water',
  'venom_sac', 'wine_skin'];
const err = (code) => Object.assign(new Error(code), { code });
const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const ID_RE = /^[A-Za-z0-9_@.:~^-]{1,80}$/; // (Roy r37: an Epic / Legendary piece ends in ^e / ^l, a forged weapon is f~...: tradeable too; 20261122120000_cross_job_skills.sql)

// an offer, checked and in its one shape (as private.trade_norm)
export function tradeNorm(o) {
  if (o == null) o = {};
  if (!isObj(o)) throw err('TRADE_INVALID');
  if ('d' in o && typeof o.d !== 'number') throw err('TRADE_INVALID');
  const d = o.d ?? 0;
  if (!Number.isFinite(d) || d < 0 || d > 1e12 || d !== Math.floor(d)) throw err('TRADE_INVALID');
  if ('i' in o && !Array.isArray(o.i)) throw err('TRADE_INVALID');
  const L = o.i || [];
  if (L.length > 12) throw err('TRADE_TOO_MANY');
  const sum = new Map();
  for (const e of L) {
    if (!Array.isArray(e) || e.length !== 3 || typeof e[0] !== 'string' || typeof e[1] !== 'string' || typeof e[2] !== 'number'
      || !['i', 'w', 'g'].includes(e[0]) || !ID_RE.test(e[1]) || e[2] !== Math.floor(e[2]) || e[2] < 1 || e[2] > 9999 || NEVER.includes(e[1])) throw err('TRADE_INVALID');
    if (UNTRADEABLE.includes(e[1]) || e[1].startsWith('qi_')) throw err('TRADE_UNTRADEABLE'); // (qi_: a quest's own item, 20261108120000_quest_items.sql)
    const k = e[0] + '\u0000' + e[1]; sum.set(k, (sum.get(k) || 0) + e[2]);
  }
  // (sorted as Postgres sorts text under the C collation the tests use: by code point)
  const i = [...sum].map(([k, n]) => [...k.split('\u0000'), n]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  if (i.some((x) => x[2] > 9999)) throw err('TRADE_INVALID');
  return { d, i };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// the hero record without what the offer gives away, or null (as private.trade_take)
export function tradeTake(h0, o) {
  const h = isObj(h0) ? clone(h0) : {};
  if (!isObj(h.items)) h.items = {};
  if (!isObj(h.spare)) h.spare = {};
  for (const [k, id, n] of o.i) {
    if (k === 'i') {
      const have = typeof h.items[id] === 'number' ? h.items[id] : 0;
      if (have < n) return null;
      if (have === n) delete h.items[id]; else h.items[id] = have - n;
    } else {
      const lst = k === 'w' ? 'weapons' : 'gearOwned';
      if (!Array.isArray(h[lst]) || !h[lst].includes(id)) return null;
      const sp = typeof h.spare[id] === 'number' ? Math.max(0, h.spare[id] | 0) : 0;
      const worn = (h.weapon || '') === id || (h.stowedShield || '') === id || (isObj(h.gear) && Object.values(h.gear).includes(id));
      if (1 + sp - (worn ? 1 : 0) < n) return null;
      if (n <= sp) { if (sp - n > 0) h.spare[id] = sp - n; else delete h.spare[id]; }
      else {
        delete h.spare[id];
        h[lst] = h[lst].filter((x) => x !== id);
        if (k === 'w' && Array.isArray(h.newWeapons)) h.newWeapons = h.newWeapons.filter((x) => x !== id);
        if (k === 'g' && Array.isArray(h.newGear)) h.newGear = h.newGear.filter((x) => x !== id);
      }
    }
  }
  return h;
}
// the hero record with what the offer brings (as private.trade_give)
export function tradeGive(h0, o) {
  const h = isObj(h0) ? clone(h0) : {};
  if (!isObj(h.items)) h.items = {};
  if (!isObj(h.spare)) h.spare = {};
  for (const [k, id, n] of o.i) {
    if (k === 'i') { h.items[id] = (typeof h.items[id] === 'number' ? h.items[id] : 0) + n; continue; }
    const lst = k === 'w' ? 'weapons' : 'gearOwned', nw = k === 'w' ? 'newWeapons' : 'newGear';
    if (!Array.isArray(h[lst])) h[lst] = [];
    const sp = typeof h.spare[id] === 'number' ? Math.max(0, h.spare[id] | 0) : 0;
    if (h[lst].includes(id)) h.spare[id] = sp + n;
    else {
      h[lst].push(id);
      if (!Array.isArray(h[nw])) h[nw] = [];
      h[nw].push(id);
      if (n > 1) h.spare[id] = sp + n - 1;
    }
  }
  return h;
}

export function tradeServer({ now = () => Date.now(), send = () => {} } = {}) {
  const chars = new Map(), trades = new Map();
  const S = { chars, trades, calls: [] };
  S.addCharacter = (id, { account = id, rev = 0, drachma = 0, world = {} } = {}) => { chars.set(id, { id, account, rev, drachma, world: clone(world) }); return chars.get(id); };
  const mine = (account, cid) => { if (!account) throw err('NOT_SIGNED_IN'); const c = chars.get(cid); if (!c || c.account !== account) throw err('NOT_FOUND'); return c; };
  const view = (t, me) => {
    const c = chars.get(me), A = me === t.a;
    return { id: t.id, state: t.state, reason: t.reason ?? null, waiting: t.state === 'open' && (A ? t.a_conf : t.b_conf) != null,
      gave: t.state === 'done' ? clone(t.result[A ? 'a' : 'b']) : null, got: t.state === 'done' ? clone(t.result[A ? 'b' : 'a']) : null, rev: c.rev, drachma: c.drachma };
  };
  const fns = {
    trade_confirm(acc, { p_char, p_trade, p_with, p_mine, p_theirs, p_rev }) {
      mine(acc, p_char);
      if (!p_trade) throw err('TRADE_INVALID');
      if (!p_with || p_with === p_char) throw err('TRADE_SELF');
      if (!chars.has(p_with)) throw err('NO_SUCH_PLAYER');
      const m = tradeNorm(p_mine), th = tradeNorm(p_theirs);
      const fresh = !trades.has(p_trade);
      const t = trades.get(p_trade) || { id: p_trade, a: p_char, b: p_with, a_conf: null, b_conf: null, state: 'open', reason: null, result: null };
      if (!((t.a === p_char && t.b === p_with) || (t.b === p_char && t.a === p_with))) throw err('TRADE_MISMATCH');
      if (t.state !== 'open') return view(t, p_char);
      const ca = chars.get(t.a), cb = chars.get(t.b), me = p_char === t.a ? ca : cb;
      if (me.rev !== p_rev) throw err('STALE_REV'); // (nothing kept: the SQL's insert is rolled back with the error)
      if (fresh) trades.set(p_trade, t);
      const oc = { mine: m, theirs: th, rev: p_rev, at: now() };
      if (p_char === t.a) t.a_conf = oc; else t.b_conf = oc;
      const other = p_char === t.a ? t.b : t.a, o = p_char === t.a ? t.b_conf : t.a_conf;
      if (!o || o.at < now() - 120000 || !same(o.mine, th) || !same(o.theirs, m)) { send('player:' + other, { type: 'trade', id: t.id, state: 'waiting' }); return view(t, p_char); }
      const oa = p_char === t.a ? m : th, ob = p_char === t.a ? th : m;
      let why = null, ha = null, hb = null;
      if (o.rev !== (p_char === t.a ? cb.rev : ca.rev)) why = 'STALE';
      else if (ca.drachma < oa.d || cb.drachma < ob.d) why = 'NO_DRACHMA';
      else { ha = tradeTake(ca.world?.hero, oa); hb = tradeTake(cb.world?.hero, ob); if (!ha || !hb) why = 'ITEMS_MISSING'; }
      if (why) { Object.assign(t, { state: 'cancelled', reason: why }); send('player:' + other, { type: 'trade', id: t.id, state: 'cancelled' }); return view(t, p_char); }
      ha = tradeGive(ha, ob); hb = tradeGive(hb, oa);
      ca.world = { ...(isObj(ca.world) ? ca.world : {}), hero: ha }; ca.drachma += ob.d - oa.d; ca.rev++;
      cb.world = { ...(isObj(cb.world) ? cb.world : {}), hero: hb }; cb.drachma += oa.d - ob.d; cb.rev++;
      Object.assign(t, { state: 'done', result: { a: oa, b: ob } });
      send('player:' + other, { type: 'trade', id: t.id, state: 'done' });
      return view(t, p_char);
    },
    trade_withdraw(acc, { p_char, p_trade }) {
      mine(acc, p_char);
      const t = trades.get(p_trade); if (!t || (t.a !== p_char && t.b !== p_char)) return { id: p_trade, state: 'none' };
      if (t.state === 'open') { if (p_char === t.a) t.a_conf = null; else t.b_conf = null; }
      return view(t, p_char);
    },
    trade_cancel(acc, { p_char, p_trade }) {
      mine(acc, p_char);
      const t = trades.get(p_trade); if (!t || (t.a !== p_char && t.b !== p_char)) return { id: p_trade, state: 'none' };
      if (t.state === 'open') { Object.assign(t, { state: 'cancelled', reason: 'CANCELLED' }); send('player:' + (p_char === t.a ? t.b : t.a), { type: 'trade', id: t.id, state: 'cancelled' }); }
      return view(t, p_char);
    },
    trade_state(acc, { p_char, p_trade }) {
      mine(acc, p_char);
      const t = trades.get(p_trade); if (!t || (t.a !== p_char && t.b !== p_char)) return { id: p_trade, state: 'none' };
      return view(t, p_char);
    },
    // the tests' stand-ins for the world save and the purse (the real ones: 20261026120000_phase_b.sql, 20261101120000_jobs_core.sql)
    save_character_world(acc, { p_id, p_world, p_rev }) {
      const c = mine(acc, p_id);
      if (p_rev !== c.rev) throw err('STALE_REV');
      const w = clone(p_world); for (const k of ['level', 'exp', 'drachma', 'skills', 'alloc', 'hp', 'mp', 'jobs', 'active_job', 'lethe']) delete w[k];
      if (isObj(w.hero)) { for (const k of ['level', 'exp', 'skills', 'ranks', 'alloc', 'hp', 'mp', 'jobs', 'activeJob', 'lethe']) delete w.hero[k]; if (isObj(w.hero.items)) { delete w.hero.items.drachma; delete w.hero.items.lethe_water; } }
      c.world = w; c.rev++; return c.rev;
    },
    report_progress(acc, a) {
      const c = mine(acc, a.p_id);
      if (a.p_drachma != null) c.drachma = Math.max(0, c.drachma + (a.p_drachma - a.p_drachma_base));
      return { level: a.p_level, exp: a.p_exp, drachma: c.drachma, drachma_held: 0 };
    },
  };
  S.rpc = (account, name, args = {}) => {
    const f = fns[name]; if (!f) return undefined;
    S.calls.push(name);
    return clone(f(account, clone(args)));
  };
  return S;
}
