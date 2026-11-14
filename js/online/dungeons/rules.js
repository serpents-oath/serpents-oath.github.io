// BETA ONLINE: PARTY DUNGEONS, the rules as pure functions (node imports this: tests/dungeons_rules.mjs; the SQL in
// server/supabase/migrations/20261124120000_party_dungeons.sql keeps the same rules and numbers, tests/dungeons_sql.mjs checks
// both answer alike). No DOM, no three.js.
//   DG          the numbers (party cap, grace, timeouts, the damage plausibility cap)
//   entryCheck  who may go in: the party (or her alone) against the dungeon's level range, the cap, the gathering place
//   LIFE        the instance's lifecycle: Create -> Enter -> Start -> Complete | Fail -> Cleanup, and the moves allowed
//   dpsCap      the most damage a character may report in a window (server tally of the boss's hit points)
//   eligible    who gets the reward of a completed instance (personal loot, once each)
import { PARTY_MAX } from '../social/rules.js';
import { TARGET_S, REF_PARTY } from './data.js';

export const DG = {
  // Roy 05.11: six inside a dungeon (the social party stays at PARTY_MAX = 8: a full party of 8 sends at most 6 in)
  cap: Math.min(6, PARTY_MAX),
  lobbyR: 22,          // m: the gathering place round the NPC: everyone going in must stand within it
  graceS: 120,         // s: a member who dropped may come back into the instance this long after their last word
  idleFailS: 1800,     // s: an instance where nothing moved for this long fails (and is cleaned up)
  maxLifeS: 10800,      // s: no instance lives longer than this
  beatS: 10,           // s between a member's heartbeats (dungeon_beat)
  hitS: 1.5,           // s between a member's damage reports while the boss is fought
  hitMax: 1e8,         // the most damage one report may carry (the server refuses more: HIT_INVALID)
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

// ------------------------------------------------------------------ the boss's hit points by party size (docs/dungeons/boss_hp_scaling.md)
// The boss an instance gets = the dungeon's hp x hpFactor(d, n), n = the party's size when the instance OPENS (1 .. DG.cap).
// factor(n) = hpSolo ^ (1 - (n - 1) / (cap - 1)): geometric between the dungeon's own solo share (data.js hpSolo: the part of the full
// boss a LONE player at the floor of the range kills in ~15 min of fighting) and 1.0 for a full party. Every member then adds
// to the HP what the member adds to the damage (per-player time at the floor stays near the solo time for two to four; the full party
// is the calibrated reference). Mirrored in SQL (private.dg_hp_factor, migration 20261201120000). The anti-cheat's plausibility rate stays
// that of the FULL boss (refDpsOf(d) from the dungeon's own hp), so a lone player may report what a party member may; only the HP to
// chew through is smaller. Rewards do not depend on n (a solo clear pays in full: it is harder in uptime).
export const hpFactor = (d, n) => {
  const s = d?.hpSolo > 0 && d.hpSolo < 1 ? d.hpSolo : 1, k = Math.max(1, Math.min(DG.cap, Math.floor(+n || 1)));
  return Math.pow(s, 1 - (k - 1) / (DG.cap - 1));
};
export const bossHpFor = (d, n) => Math.max(1, Math.round((d?.hp || 0) * (d?.hpX > 0 ? d.hpX : 1) * hpFactor(d, n)));

// ------------------------------------------------------------------ the boss's hit points on the server
// the most damage one report may carry: what capMul x refDps could deal since the last report (at most 60 s), plus the
// bucket's burst. refDps: the dungeon's calibrated reference (hp / (REF_PARTY x TARGET_S) = hp / (6 x 420)).
export const refDpsOf = (d, target = TARGET_S, party = REF_PARTY) => (d?.hp > 0 ? d.hp / (party * target) : 0);
export function dpsCap(d, secs, { capMul = DG.capMul, burstS = DG.burstS } = {}) {
  const r = refDpsOf(d); return Math.round(r * capMul * (Math.min(60, Math.max(0, secs)) + burstS));
}
// the shortest a kill can honestly take with n members reporting (the server refuses a completion faster than this)
// (the boss's HP is the party-size one: bossHpFor(d, size), size = the roster at open, by default the n reporting; the rate is the full boss's)
export const minKillS = (d, n, { capMul = DG.capMul, size = n } = {}) => (d?.hp > 0 ? bossHpFor(d, size) / (Math.max(1, n) * refDpsOf(d) * capMul) : 0);

// ------------------------------------------------------------------ who is rewarded
// members: [{id, joined, left (s or null), lastBeat (s)}]; at: the completion's time (s). Personal loot (DESIGN.md): every
// member who entered and was there at the kill or within the grace (a dropped connection), dead or alive, gets one reward.
export function eligible(members, at, { graceS = DG.graceS } = {}) {
  return (members || []).filter((m) => m && m.joined != null && m.joined <= at && (m.left == null || m.left >= at) && (m.lastBeat == null || at - m.lastBeat <= graceS)).map((m) => m.id);
}

// ------------------------------------------------------------------ the reward (the server rolls it; this is its mirror for the dev server)
// d: data.js dungeon; rnd: () => [0, 1). Returns {exp, drachma, items: [[id, n]], gear: {grade 0|1|2, rarity, lv, seed} | null}.
// With d.loot (Roy 05.11: something for everyone on every clear): the loot table's own roll (rollLoot); without it, the
// first round's fixed reward (potions + relics + one gear piece of reward.gearLv). EXP and drachmas: d.reward either way.
export function rollReward(d, rnd = Math.random, potionId = d?.reward?.potion || 'potion_hp') {
  const R = d.reward, exp = R.exp, drachma = Math.round(R.drachma * (.9 + rnd() * .2));
  if (d.loot) return { exp, drachma, ...rollLoot(d.loot, rnd) };
  const u = rnd(), grade = u < R.legendary ? 2 : u < R.legendary + R.epic ? 1 : 0;
  return { exp, drachma, items: [[potionId, R.potions], ['relic', R.relics]], gear: { grade, lv: R.gearLv, seed: Math.floor(rnd() * 2147483647) } };
}
// the loot table (data.js loot; DESIGN.md "Loot"; the SQL dungeon_claim rolls the same table the same way):
//   etc / potions: [[itemId, chance, qtyMin, qtyMax]]: each row its own roll; if nothing at all came, the first potions row
//     at its qtyMin (every clearer gets at least one item);
//   gear: {lvl: [min, max], chance, rarity: {common, rare, epic, legendary}}: one roll of chance; then the rarity by weight:
//     common = a Normal piece of a level in [min, max]; rare = a Normal piece of level max (the band's best); epic / legendary
//     = that grade at level max. The piece itself: drops.js dropItem (the item catalog by level and grade, any class) from
//     the roll's seed, so every try makes the same item.
export const RARITY = ['common', 'rare', 'epic', 'legendary'];
export const gradeOfRarity = (k) => (k === 'legendary' ? 2 : k === 'epic' ? 1 : 0);
export function rollLoot(L, rnd = Math.random) {
  const items = [], qty = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  for (const rows of [L.etc, L.potions]) for (const [id, ch, a, b] of rows || []) if (rnd() < ch) items.push([id, qty(a, b)]);
  if (!items.length && L.potions?.[0]) items.push([L.potions[0][0], L.potions[0][2]]);
  let gear = null; const G = L.gear;
  if (G && rnd() < G.chance) {
    const W = G.rarity || { common: 1 }, sum = RARITY.reduce((a, k) => a + (W[k] || 0), 0);
    let u = rnd() * sum, rarity = 'common';
    for (const k of ['legendary', 'epic', 'rare', 'common']) { if (u < (W[k] || 0)) { rarity = k; break; } u -= W[k] || 0; }
    const lv = rarity === 'common' ? qty(G.lvl[0], G.lvl[1]) : G.lvl[1];
    gear = { grade: gradeOfRarity(rarity), rarity, lv, seed: Math.floor(rnd() * 2147483647) };
  }
  return { items, gear };
}
// what a loot table gives on average per clear (the tests and DESIGN.md read it): items, gear chance, P(epic), P(legendary)
export function lootOdds(L) {
  const G = L.gear, W = G?.rarity || {}, sum = RARITY.reduce((a, k) => a + (W[k] || 0), 0) || 1, ch = G?.chance || 0;
  return { gear: ch, epic: ch * (W.epic || 0) / sum, legendary: ch * (W.legendary || 0) / sum, items: [...(L.etc || []), ...(L.potions || [])].reduce((a, r) => a + r[1] * (r[2] + r[3]) / 2, 0) };
}
// the gear id the page makes of a reward's gear (drops.js dropItem with the reward's own seed): the same on every try
export function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// the error codes the RPCs raise, for ui.js's texts (and the tests)
export const CODES = ['NOT_SIGNED_IN', 'NOT_FOUND', 'DUNGEON_UNKNOWN', 'DUNGEON_CLOSED', 'DUNGEON_OFF', 'NOT_LEADER', 'PARTY_TOO_BIG', 'MEMBER_LOW', 'MEMBER_HIGH',
  'MEMBER_OFFLINE', 'MEMBER_AWAY', 'MEMBER_BUSY', 'NOT_MEMBER', 'INSTANCE_GONE', 'INSTANCE_OVER', 'NOT_DONE', 'NOT_ELIGIBLE', 'HIT_INVALID', 'STAGE_INVALID', 'GEAR_INVALID', 'REWARD_CAP'];
