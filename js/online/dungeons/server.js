// BETA ONLINE: PARTY DUNGEONS, the server's half as the page reaches it.
//   devDungeonServer(o)   the page's stand-in: the migration's rules (server/supabase/migrations/20261124120000_party_dungeons.sql)
//                         on Maps, for a dev start with no account (?mode=online&play=1), the tests, and a server that does not
//                         have the functions yet. Pure (no DOM): tests/dungeons_rules.mjs plays it in node.
//   dungeonServer(g, rt)  what the game calls: the real RPCs while connected (and the functions are there), else the stand-in.
//                         Every call answers {ok, ...} or throws an Error with .code (the SQL's codes, rules.js CODES).
// The server is the source of truth for the instance, the boss's hit points (the sum of the reports, each capped), the
// completion and the reward. The stand-in keeps the same numbers (rules.js DG, data.js) so a dev run plays like the real one.
import { DG, refDpsOf, entryCheck, rollReward, bossHpFor } from './rules.js';
import { byId } from './data.js';

const err = (code) => Object.assign(new Error(code), { code });
const uuidish = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/[x]/g, () => ((Math.random() * 16) | 0).toString(16));
const LIVE = new Set(['open', 'run', 'boss']);

// o.now: seconds (the tests move it); o.who: { me: () => characterId, char(id) -> {id, name, level, online, near}, party(id) ->
// {id, leader, members: [ids]} | null }; o.rnd: the reward's chance (tests)
export function devDungeonServer({ now = () => Date.now() / 1000, who, rnd = Math.random } = {}) {
  const inst = new Map(), mem = new Map(), rewards = new Map(), log = [];
  const key = (i, c) => i + '|' + c;
  const L = (i, c, e, d = {}) => { log.push({ i, c, e, d, at: now() }); if (log.length > 400) log.shift(); };
  const view = (I) => ({
    ok: true, instance: I.id, dungeon: I.dungeon, state: I.state, stage: I.stage, leader: I.leader, party: I.party,
    boss_hp: I.hp, hp_left: Math.max(0, I.hp - I.dmg), attempt: I.attempt, wipes: I.wipes,
    boss_s: I.bossAt == null ? null : Math.round(((I.doneAt ?? now()) - I.bossAt) * 10) / 10,
    members: [...mem.values()].filter((m) => m.i === I.id).map((m) => ({ id: m.c, name: who?.char?.(m.c)?.name || m.c, level: m.level, in: m.joined != null && m.left == null, eligible: m.eligible })),
  });
  const sweep = () => {
    for (const I of inst.values()) {
      if (!['open', 'run', 'boss', 'done', 'failed'].includes(I.state)) continue;
      if (now() - I.touched > DG.idleFailS || now() - I.created > DG.maxLifeS) {
        const was = I.state; I.state = 'closed'; I.ended = now(); I.why ||= was === 'done' ? 'done' : 'idle';
        for (const m of mem.values()) if (m.i === I.id && m.left == null) m.left = now();
        L(I.id, null, 'closed', { was, why: 'sweep' });
      }
    }
  };
  const member = (c, i) => {
    if (!c || c !== who?.me?.()) throw err('NOT_FOUND');
    sweep();
    const I = inst.get(i); if (!I) throw err('INSTANCE_GONE');
    const M = mem.get(key(i, c)); if (!M) throw err('NOT_MEMBER');
    I.touched = now();
    return { I, M };
  };
  const fns = {
    dungeon_open({ p_char: c, p_dungeon: id, p_near = null }) {
      if (!c || c !== who?.me?.()) throw err('NOT_FOUND');
      sweep();
      const d = byId(id); if (!d) throw err('DUNGEON_UNKNOWN');
      if (!d.built) return { ok: false, code: 'DUNGEON_CLOSED' };
      const P = who.party?.(c) || null;
      const live = [...inst.values()].find((I) => LIVE.has(I.state) && (P ? I.party === P.id : !I.party && I.leader === c));
      if (live) return { ...view(live), existing: true };
      if (P && P.leader !== c) return { ok: false, code: 'NOT_LEADER' };
      const roster = P ? P.members : [c];
      const people = roster.map((m) => ({ ...(who.char?.(m) || { id: m, name: m, level: 0 }), id: m }));
      for (const p of people) if (p.id !== c) { p.near = Array.isArray(p_near) ? p_near.includes(p.id) : false; }
      // (the same rules as the SQL, in its order: the cap, the levels, online, at the gathering place)
      const r = entryCheck(d, people.find((p) => p.id === c), people, null, { isLeader: true });
      if (!r.ok) return { ok: false, code: r.code, who: r.who, level: r.level, n: r.n, cap: DG.cap };
      for (const p of people) if (p.id !== c && p.online === false) return { ok: false, code: 'MEMBER_OFFLINE', who: p.name };
      for (const p of people) if (p.id !== c && !p.near) return { ok: false, code: 'MEMBER_AWAY', who: p.name };
      for (const p of people) if ([...mem.values()].some((m) => m.c === p.id && m.left == null && LIVE.has(inst.get(m.i)?.state))) return { ok: false, code: 'MEMBER_BUSY', who: p.name };
      const I = { id: uuidish(), dungeon: id, party: P?.id || null, leader: c, state: 'open', stage: 0, hp: bossHpFor(d, people.length), full: d.hp, dmg: 0, attempt: 1, wipes: 0, created: now(), touched: now(), bossAt: null, doneAt: null, why: null };
      inst.set(I.id, I);
      for (const p of people) mem.set(key(I.id, p.id), { i: I.id, c: p.id, level: p.level, joined: null, left: null, beat: null, dmg: 0, total: 0, credit: 0, creditAt: null, refused: 0, eligible: false });
      L(I.id, c, 'open', { dungeon: id, n: people.length, hp: I.hp, hp_full: d.hp, levels: people.map((p) => p.level) });
      return { ...view(I), existing: false };
    },
    dungeon_enter({ p_char: c, p_inst: i }) {
      const { I, M } = member(c, i);
      if (!LIVE.has(I.state)) throw err('INSTANCE_OVER');
      L(i, c, M.joined == null ? 'enter' : 'reenter');
      M.joined ??= now(); M.left = null; M.beat = now();
      if (I.state === 'open') { I.state = 'run'; I.started = now(); }
      return view(I);
    },
    dungeon_beat({ p_char: c, p_inst: i, p_stage = null, p_event = null }) {
      const { I, M } = member(c, i);
      if (M.joined == null) throw err('NOT_MEMBER');
      M.beat = now(); M.left = null;
      if (p_stage != null && (I.state === 'run' || I.state === 'boss')) {
        const mx = (byId(I.dungeon)?.route.length || 7) - 1;
        if (!Number.isInteger(p_stage) || p_stage < 0 || p_stage > mx || p_stage > I.stage + 1) throw err('STAGE_INVALID');
        if (p_stage > I.stage) { I.stage = p_stage; L(i, c, 'stage', { stage: p_stage }); }
      }
      if (p_event && typeof p_event === 'object' && typeof p_event.e === 'string' && JSON.stringify(p_event).length <= 2048) { const { e, ...rest } = p_event; L(i, c, e.slice(0, 32), rest); }
      return view(I);
    },
    dungeon_boss({ p_char: c, p_inst: i, p_what: w }) {
      const { I, M } = member(c, i);
      if (M.joined == null) throw err('NOT_MEMBER');
      if (w === 'start') { if (I.state === 'run') { I.state = 'boss'; I.bossAt = now(); I.dmg = 0; for (const m of mem.values()) if (m.i === i) { m.dmg = 0; m.credit = 0; m.creditAt = now(); } L(i, c, 'boss_start', { attempt: I.attempt }); } }
      else if (w === 'wipe') { if (I.state === 'boss') { L(i, c, 'wipe', { attempt: I.attempt, dmg: I.dmg }); I.state = 'run'; I.bossAt = null; I.dmg = 0; I.attempt++; I.wipes++; } }
      else throw err('STAGE_INVALID');
      return view(I);
    },
    dungeon_leave({ p_char: c, p_inst: i }) {
      const { I, M } = member(c, i);
      M.left ??= now(); L(i, c, 'leave', { state: I.state });
      const inside = [...mem.values()].filter((m) => m.i === i && m.joined != null && m.left == null).length;
      if (!inside && I.state !== 'closed') { const was = I.state; I.state = 'closed'; I.ended = now(); I.why = was === 'done' ? 'done' : 'abandoned'; L(i, null, 'closed', { was, why: 'all_left' }); }
      return view(I);
    },
    dungeon_hit({ p_char: c, p_inst: i, p_dmg: dmg }) {
      const { I, M } = member(c, i);
      if (M.joined == null || M.left != null) throw err('NOT_MEMBER');
      if (!Number.isFinite(dmg) || dmg < 0 || dmg > DG.hitMax) throw err('HIT_INVALID');
      if (I.state !== 'boss') return { ...view(I), took: 0 };
      const rate = refDpsOf({ hp: I.full ?? I.hp }) * DG.capMul, burst = rate * DG.burstS;
      const cr = Math.min(burst, M.credit + rate * Math.min(60, Math.max(0, now() - (M.creditAt ?? I.bossAt ?? now()))));
      const took = Math.min(Math.round(dmg), Math.floor(cr));
      M.credit = cr - took; M.creditAt = now(); M.dmg += took; M.total += took; M.refused += Math.round(dmg) - took; M.beat = now();
      I.dmg = Math.min(I.hp, I.dmg + took);
      if (I.dmg >= I.hp) {
        const n = [...mem.values()].filter((m) => m.i === i && m.joined != null).length, minS = I.hp / (Math.max(1, n) * rate), fs = now() - I.bossAt;
        if (fs < minS) { I.dmg = I.hp - 1; L(i, c, 'too_fast', { s: fs, min_s: minS }); }
        else {
          I.state = 'done'; I.doneAt = now();
          for (const m of mem.values()) if (m.i === i && m.joined != null && (m.left == null || m.left > now() - DG.graceS) && m.beat > now() - DG.graceS) m.eligible = true;
          L(i, null, 'done', { s: fs, attempt: I.attempt, wipes: I.wipes });
        }
      }
      return { ...view(I), took };
    },
    dungeon_claim({ p_char: c, p_inst: i }) {
      const { I, M } = member(c, i);
      if (!['done', 'closed'].includes(I.state) || I.doneAt == null) throw err('NOT_DONE');
      if (!M.eligible) throw err('NOT_ELIGIBLE');
      let R = rewards.get(key(i, c)), fresh = false;
      if (!R) { const d = byId(I.dungeon); R = { reward: rollReward(d, rnd), acked: null, gear: null }; rewards.set(key(i, c), R); fresh = true; L(i, c, 'reward', R.reward); }
      return { ok: true, instance: i, reward: R.reward, fresh, acked: R.acked != null, dungeon: I.dungeon };
    },
    dungeon_ack({ p_char: c, p_inst: i, p_gear: gid }) {
      if (!c || c !== who?.me?.()) throw err('NOT_FOUND');
      const R = rewards.get(key(i, c)); if (!R) throw err('NOT_ELIGIBLE');
      if (R.acked != null) return { ok: true, acked: true, again: true };
      if (!R.reward.gear) { if (gid != null && gid !== 'none') throw err('GEAR_INVALID'); R.acked = now(); R.gear = null; L(i, c, 'ack', { gear: null }); return { ok: true, acked: true, again: false }; }
      const want = R.reward.gear.lv, m = /@(\d{1,4})(\^[el])?$/.exec(String(gid || '')), lv = m ? +m[1] : null;
      if (!gid || String(gid).length > 120 || (lv != null && (lv < want - 8 || lv > want + 2))) throw err('GEAR_INVALID');
      R.acked = now(); R.gear = gid; L(i, c, 'ack', { gear: gid });
      return { ok: true, acked: true, again: false };
    },
    dungeon_pending({ p_char: c }) {
      if (!c || c !== who?.me?.()) throw err('NOT_FOUND');
      return [...rewards.entries()].filter(([k, R]) => k.endsWith('|' + c) && R.acked == null).map(([k, R]) => ({ instance: k.split('|')[0], dungeon: inst.get(k.split('|')[0])?.dungeon, reward: R.reward }));
    },
  };
  return {
    isLocal: true, inst, mem, rewards, log,
    async rpc(name, a = {}) { const f = fns[name]; if (!f) throw err('UNKNOWN'); return f(a); },
    // (tests) one call without the promise
    call(name, a = {}) { const f = fns[name]; if (!f) throw err('UNKNOWN'); return f(a); },
  };
}

// ------------------------------------------------------------------ the page's side
// the real server while connected; the stand-in otherwise, or for a while after the real one did not know a function
// (the migration not pasted yet): its rule refusals (a known code) are answers, not a missing function
const RULE = new Set(['NOT_SIGNED_IN', 'NOT_FOUND', 'DUNGEON_UNKNOWN', 'NOT_MEMBER', 'INSTANCE_GONE', 'INSTANCE_OVER', 'NOT_DONE', 'NOT_ELIGIBLE', 'HIT_INVALID', 'STAGE_INVALID', 'GEAR_INVALID', 'REWARD_CAP']);
export const SERVER = { backoffS: 300 };
export function dungeonServer(g, rt, { client = null, dev = null } = {}) {
  let local = dev, offT = 0, lastMode = null;
  const stats = { calls: 0, local: 0, failed: 0, byName: {} };
  const me = () => g.onlineChar?.id || rt?.meId?.() || 'dev-hero';
  const live = () => !!client && rt?.status === 'on' && !!g.onlineChar?.id && Date.now() > offT;
  const stand = () => (local ||= devDungeonServer({
    now: () => Date.now() / 1000,
    who: {
      me,
      char: (id) => (id === me() ? { id, name: g.onlineChar?.name || g.hero?.name || 'Hero', level: g.hero?.level || 1, online: true } : null),
      party: () => null, // (a dev start has no party: solo)
    },
  }));
  const api = {
    stats, me,
    get mode() { return live() ? 'server' : 'local'; },
    get local() { return local; },
    async call(name, args = {}) {
      stats.calls++; stats.byName[name] = (stats.byName[name] || 0) + 1;
      const a = { p_char: me(), ...args };
      if (live()) {
        try { const r = await client.rpc(name, a); lastMode = 'server'; return r; }
        catch (e) {
          if (RULE.has(e?.code)) throw e;
          stats.failed++; offT = Date.now() + SERVER.backoffS * 1000; // (no function there, or no way through: the stand-in for a while)
          console.warn('[dungeons] server', name, e?.code || e?.message);
          if (lastMode === 'server' && name !== 'dungeon_open') throw Object.assign(new Error('SERVICE'), { code: 'SERVICE' }); // (an instance the server holds is not the stand-in's)
        }
      }
      stats.local++; lastMode = 'local';
      return stand().rpc(name, a);
    },
    reset() { offT = 0; },
  };
  return api;
}
export { refDpsOf };
