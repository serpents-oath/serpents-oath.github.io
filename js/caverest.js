// BETA ONLINE: the caves' shared cycle (Roy 28.10: "caves run on a shared cycle of 15 minutes (world clock), the same for
// everyone: everyone in the cave during a cycle sees the same monsters, kills are shared and stay dead for the rest of the
// cycle even for someone entering later. The cave refills at the start of the next cycle; the sign's hourglass shows time to
// the next cycle." and "If a player dies inside a cave, they cannot re-enter that cave until the next cycle").
// It replaced the per-player 20-minute rest of 27.10 ("you finish a CAVE, go outside and enter again, and all the monsters
// are there again. It needs to be on a timer"). Online only: the campaign's caves fill on every visit, as before.
// The cycle: the world clock (online/worldclock.js: the server's seconds) cut into CYCLE_S windows; its number is the
// caves' epoch (online/authority.js caveEpoch: the monsters' names cv:cave:cycle:n and their seeded draw, interiors.js).
// Kept in the world save (g.flags), so a reload keeps them:
//   g.flags.caveKills[id]  {c: cycle, k: [n...], n: how many lived there}  the ones of this cycle I know are down (my kills,
//                          ones I saw fall, the server's list, online/cavecycle.js); another cycle's is dropped
//   g.flags.caveLock[id]   the cycle in which she fell in there: no way in until it is over (boss caves too)
//   g.flags['cave_' + id]  online: {c: the cycle she opened its chest in}: it fills again with the next (the campaign keeps
//                          `true`, emptied for good). An older save's number (the moment a 20-minute rest ended) still works.
// General to every cave in g.caves and the boss caves (interiors.js buildCave): the sign's hourglass (species/signs.js) and
// the boss cave's stele (online/bosscaves.js) read it.
import { isOnline } from './mode.js';
import { L } from './text.js';

export const CYCLE_S = 15 * 60; // 15 minutes
export const CYCLE_MS = CYCLE_S * 1000;
export const REST_MS = CYCLE_MS; // (the old name)
// the world clock's seconds (the server's, online; the computer's until it has answered)
export function worldSec(g) { try { const s = g?.online?.clock?.seconds?.(); if (Number.isFinite(s)) return s; } catch { /* */ } return Date.now() / 1000; }
// the cycle now (online/authority.js caveEpoch when it is up: the tests may move it)
export function cycleOf(g) { const f = g?.netAuth?.caveEpoch; return typeof f === 'function' ? f() : Math.floor(worldSec(g) / CYCLE_S); }
// ms until the next cycle begins, and how full the hourglass's top is (1: it just began .. 0: the next one is here)
export function cycleLeft(g) { const s = worldSec(g); return Math.max(0, (Math.floor(s / CYCLE_S) + 1) * CYCLE_S - s) * 1000; }
export function cycleFrac(g) { return Math.min(1, cycleLeft(g) / CYCLE_MS); }

// ---------------------------------------------------------------- the kills of this cycle
export function killsOf(g, id, c = cycleOf(g)) { const K = g?.flags?.caveKills?.[id]; return K && K.c === c ? new Set(K.k) : new Set(); }
// these are down (n: how many the cave had this cycle, when known); true when one is new
export function noteKills(g, id, list, c = cycleOf(g), n = 0) {
  if (!isOnline() || !g?.flags) return false;
  const F = (g.flags.caveKills ||= {}); let K = F[id]; if (!K || K.c !== c) K = F[id] = { c, k: [], n: 0 };
  if (n > 0) K.n = n;
  let fresh = false; for (const i of list) if (Number.isInteger(i) && i >= 0 && i < 400 && !K.k.includes(i)) { K.k.push(i); fresh = true; }
  return fresh;
}
// every one that lived in it this cycle is down (as far as I know)
export function clearedNow(g, id) { const K = g?.flags?.caveKills?.[id]; return !!K && K.c === cycleOf(g) && K.n > 0 && K.k.length >= K.n; }

// ---------------------------------------------------------------- she fell in there
export function lockLeft(g, id) { if (!isOnline()) return 0; const c = g?.flags?.caveLock?.[id]; return c != null && c === cycleOf(g) ? Math.max(1000, cycleLeft(g)) : 0; }
export function lockCave(g, id) { if (!isOnline() || !g?.flags) return; (g.flags.caveLock ||= {})[id] = cycleOf(g); g.autosave?.(); }
// the door's own word while she is locked out: its "Enter the cave" prompt reads the lock and the time (a getter on the
// entrance's interaction, made once per cave by the sign beside it: species/signs.js, online/bosscaves.js)
export function lockEntrance(g, c) {
  if (!isOnline() || !c || c._lockLbl) return;
  const it = (g.interactables || []).find((q) => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < 14 && /^Enter the/.test(q.label?.en || ''));
  if (!it) return; c._lockLbl = true;
  const L0 = it.label;
  Object.defineProperty(it, 'label', { configurable: true, get: () => { const ms = lockLeft(g, c.id); if (!(ms > 0)) return L0; const r = restText(ms, L); return Object.assign(L(`נעולה בשבילך (נפלת בה) · עוד ${r.he}`, `Locked for you (you fell in here) · ${r.en}`), { locked: true }); } });
}
export const lockText = (ms, L) => L(`נפלת במערה הזאת. אפשר להיכנס שוב במחזור הבא, בעוד ${restText(ms, L).he}.`, `You fell in this cave. You can enter again when the next cycle begins, in ${restText(ms, L).en}.`);

// ---------------------------------------------------------------- the chest
export function chestTaken(g, id) { if (!isOnline()) return; g.flags['cave_' + id] = { c: cycleOf(g) }; }
const chestDue = (g, v) => (typeof v === 'number' ? v <= Date.now() : v && typeof v === 'object' ? v.c !== cycleOf(g) : !!v); // (an older online save's `true`: due)
export function chestLooted(g, id) { const v = g?.flags?.['cave_' + id]; if (!v) return false; if (!isOnline()) return true; return !chestDue(g, v); }

// ---------------------------------------------------------------- the old names (signs.js and older callers)
// how long until cave `id` fills again (0: not cleared this cycle, as far as she knows)
export function restLeft(g, id) { return isOnline() && clearedNow(g, id) ? cycleLeft(g) : 0; }
export function restFrac(g, id) { return restLeft(g, id) > 0 ? cycleFrac(g) : 0; }
export function startRest() {} // (the 20-minute rest is gone: the cycle refills it)
// what a sign shows (online): the time to the next cycle always; cleared, and her lock, when they are so
export function signState(g, id) { if (!isOnline()) return null; return { left: cycleLeft(g), frac: cycleFrac(g), cleared: clearedNow(g, id), lock: lockLeft(g, id) }; }

// the cycles that are over end: kills, locks and chests of an older cycle go (not the cave she is standing in: its chest
// stays as she left it until the realm refills it, interiors.js)
export function sweep(g, inside = null) {
  if (!isOnline() || !g?.flags) return;
  const F = g.flags, c = cycleOf(g);
  delete F.caveRest; // (27.10's per-player rest)
  for (const [id, K] of Object.entries(F.caveKills || {})) if (!K || K.c !== c) delete F.caveKills[id];
  for (const [id, v] of Object.entries(F.caveLock || {})) if (v !== c) delete F.caveLock[id];
  for (const k of Object.keys(F)) {
    if (!k.startsWith('cave_') || k.slice(5) === inside) continue;
    const v = F[k]; if (!chestDue(g, v)) continue;
    delete F[k];
    const cv = (g.caves || []).find((q) => q.id === k.slice(5)); if (cv && cv.kind === 'treasure' && F.tmap !== cv.id) cv.kind = 'tunnel'; // (the map's rich chest was once)
  }
}
// "12 min", "40 s": the time left, short
export function restText(ms, L) {
  const s = Math.ceil(ms / 1000);
  return s >= 60 ? L(`${Math.ceil(s / 60)} דק'`, `${Math.ceil(s / 60)} min`) : L(`${s} שנ'`, `${s} s`);
}
