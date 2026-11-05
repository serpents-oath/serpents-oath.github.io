// BETA ONLINE: PARTY DUNGEONS, the rules as pure functions (node imports this: tests/dungeons_rules.mjs; the SQL in
// server/supabase/migrations/20261124120000_party_dungeons.sql keeps the same rules and numbers, tests/dungeons_sql.mjs checks
// both answer alike). No DOM, no three.js.
//   DG          the numbers (party cap, grace, timeouts, the damage plausibility cap)
//   entryCheck  who may go in: the party (or her alone) against the dungeon's level range, the cap, the gathering place
//   LIFE        the instance's lifecycle: Create -> Enter -> Start -> Complete | Fail -> Cleanup, and the moves allowed
//   dpsCap      the most damage a character may report in a window (server tally of the boss's hit points)
//   eligible    who gets the reward of a completed instance (personal loot, once each)
import { PARTY_MAX } from '../social/rules.js';

export const DG = {
  // the spec: "use the project's party cap; else 6". The project's is 8 (social/rules.js PARTY_MAX, Roy 26.10). DESIGN.md: a
  // decision for Roy (8 keeps one party = one instance; 6 would split a full party)
  cap: PARTY_MAX,
  lobbyR: 22,          // m: the gathering place round the NPC: everyone going in must stand within it
  graceS: 120,         // s: a member who dropped may come back into the instance this long after their last word
  idleFailS: 1800,     // s: an instance where nothing moved for this long fails (and is cleaned up)
  maxLifeS: 7200,      // s: no instance lives longer than this
  beatS: 10,           // s between a member's heartbeats (dungeon_beat)
  hitS: 1.5,           // s between a member's damage reports while the boss is fought
  // the plausibility cap of a damage report (the server's tally of the boss's hit points): a character may report at most
  // capMul x the calibrated reference DPS of the dungeon's top level, plus a burst of burstS seconds' worth (ultimates, crits)
  capMul: 4, burstS: 25,
  wipeLimit: 0,        // wipes before the instance fails (0: never; a wipe resets the boss and the party tries again)
  reviveS: 8,          // s a fallen member waits before rising at the boss gate's antechamber
};

// ------------------------------------------------------------------ entry
// d: the dungeon (data.js); leader: {id, level, x, z}; members: [{id, name, level, online, x, z, near}] (the party, herself
// included; [] or her alone: solo); at: the lobby {x, z}. Returns {ok, code, who, n}: code is the first rule that fails
// (messages: ui.js ENTRY_TEXT), who the member's name, n how many go in.
export function entryCheck(d, leader, members, at, { cap = DG.cap, lobbyR = DG.lobbyR, isLeader = true } = {}) {
  if (!d) return { ok: false, code: 'DUNGEON_UNKNOWN' };
  if (!d.built) return { ok: false, code: 'DUNGEON_CLOSED' };
  const list = members?.length ? members : [leader];
  if (list.length > 1 && !isLeader) return { ok: false, code: 'NOT_LEADER' };
  if (list.length > cap) return { ok: false, code: 'PARTY_TOO_BIG', n: list.length };
  for (const m of list) {
    if (!(m.level >= d.lv.min && m.level <= d.lv.max)) return { ok: false, code: m.level < d.lv.min ? 'MEMBER_LOW' : 'MEMBER_HIGH', who: m.name, level: m.level };
  }
  for (const m of list) if (m.online === false) return { ok: false, code: 'MEMBER_OFFLINE', who: m.name };
  if (at) for (const m of list) {
    const far = m.near === false || (Number.isFinite(m.x) && Number.isFinite(m.z) && Math.hypot(m.x - at.x, m.z - at.z) > lobbyR);
    if (far || m.near === null) return { ok: false, code: 'MEMBER_AWAY', who: m.name };
  }
  return { ok: true, code: 'OK', n: list.length };
}

// ------------------------------------------------------------------ the lifecycle
// state -> the states it may move to. 'open' = Created (the server row exists, members may Enter); 'run' = Started (the first
// member inside); 'boss' (the arena's fight under way: its own state so a wipe can reset it); 'done' = Completed; 'failed';
// 'closed' = Cleaned up (rows kept for the log, nothing alive).
export const LIFE = {
  open: ['run', 'failed', 'closed'],
  run: ['boss', 'failed', 'closed'],
  boss: ['run', 'done', 'failed'], // (run: a wipe resets the fight)
  done: ['closed'],
  failed: ['closed'],
  closed: [],
};
export const canMove = (from, to) => !!LIFE[from]?.includes(to);
// a small state machine for the page (instance.js) and the dev server: throws on a move the lifecycle does not allow
export function lifecycle(onMove = null) {
  let st = 'open'; const log = [{ st, t: 0 }];
  return {
    get state() { return st; }, log,
    move(to, t = 0) { if (to === st) return false; if (!canMove(st, to)) throw Object.assign(new Error('LIFECYCLE ' + st + ' -> ' + to), { code: 'BAD_MOVE' }); const was = st; st = to; log.push({ st, t }); onMove?.(was, to); return true; },
  };
}

// ------------------------------------------------------------------ the boss's hit points on the server
// the most damage one report may carry: what capMul x refDps could deal since the last report (at most 60 s), plus the
// bucket's burst. refDps: the dungeon's calibrated reference (hp / (4 x 420)).
export const refDpsOf = (d, target = 420, party = 4) => (d?.hp > 0 ? d.hp / (party * target) : 0);
export function dpsCap(d, secs, { capMul = DG.capMul, burstS = DG.burstS } = {}) {
  const r = refDpsOf(d); return Math.round(r * capMul * (Math.min(60, Math.max(0, secs)) + burstS));
}
// the shortest a kill can honestly take with n members reporting (the server refuses a completion faster than this)
export const minKillS = (d, n, { capMul = DG.capMul } = {}) => (d?.hp > 0 ? d.hp / (Math.max(1, n) * refDpsOf(d) * capMul) : 0);

// ------------------------------------------------------------------ who is rewarded
// members: [{id, joined, left (s or null), lastBeat (s)}]; at: the completion's time (s). Personal loot (DESIGN.md): every
// member who entered and was there at the kill or within the grace (a dropped connection), dead or alive, gets one reward.
export function eligible(members, at, { graceS = DG.graceS } = {}) {
  return (members || []).filter((m) => m && m.joined != null && m.joined <= at && (m.left == null || m.left >= at) && (m.lastBeat == null || at - m.lastBeat <= graceS)).map((m) => m.id);
}

// ------------------------------------------------------------------ the reward (the server rolls it; this is its mirror for the dev server)
// r: data.js reward; rnd: () => [0, 1). Returns {exp, drachma, items: [[id, n]], gear: {grade 0|1|2, lv, seed}}
export function rollReward(d, rnd = Math.random, potionId = 'potion_hp') {
  const R = d.reward, u = rnd(), grade = u < R.legendary ? 2 : u < R.legendary + R.epic ? 1 : 0;
  return {
    exp: R.exp, drachma: Math.round(R.drachma * (.9 + rnd() * .2)),
    items: [[potionId, R.potions], ['relic', R.relics]],
    gear: { grade, lv: R.gearLv, seed: Math.floor(rnd() * 2147483647) },
  };
}
// the gear id the page makes of a reward's gear (drops.js dropItem with the reward's own seed): the same on every try
export function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// the error codes the RPCs raise, for ui.js's texts (and the tests)
export const CODES = ['NOT_SIGNED_IN', 'NOT_FOUND', 'DUNGEON_UNKNOWN', 'DUNGEON_CLOSED', 'DUNGEON_OFF', 'NOT_LEADER', 'PARTY_TOO_BIG', 'MEMBER_LOW', 'MEMBER_HIGH',
  'MEMBER_OFFLINE', 'MEMBER_AWAY', 'MEMBER_BUSY', 'NOT_MEMBER', 'INSTANCE_GONE', 'INSTANCE_OVER', 'NOT_DONE', 'NOT_ELIGIBLE', 'HIT_INVALID', 'STAGE_INVALID', 'GEAR_INVALID'];
