// Progress: kept in this browser, and in the player's Claude account when the page runs on claude.ai,
// so a game started on one device continues on another.
// v31b (Roy 24.10, item 6): three save slots. Each slot is one record (local 'serpents-oath-save-<n>', cloud
// data/users/<uid>/save-<n>) with a small summary (sum: chapter, area, level) and its play time (pt, seconds) and last
// saved time (t). What belongs to the player rather than to one journey (key bindings, the cards already read, music
// and sound, the tracker's fold) is kept once for all slots ('serpents-oath-player', cloud data/users/<uid>/player).
// Which slot is being played is the active-slot pointer ('serpents-oath-active'). The slot picture (a ~192x108 JPEG of
// the game view) is local only ('serpents-oath-thumb-<n>'), never in the cloud record.
// The language: its own key ('serpents-oath-lang'), and also still written into the old single save's lang field
// ('serpents-oath-save'), which the launcher reads (launcher/app/ui/launcher.js pickLang). That old key is otherwise
// left as it was: on first run its progress is copied into slot 1 (the newer of local and cloud) and it stays as a
// backup for a release.
// BETA ONLINE (js/mode.js isOnline): online play never touches the campaign's records. No slot, no active slot, no
// pictures, no cloud copy; the player's settings (keys, music, sound, ...) are kept under their own key 'so-online-player'
// (read over the campaign's as a starting point). js/online/guard.js also blocks any write to the campaign's keys.
import { isOnline } from './mode.js';
import { stateOf, validRecord, isTierId, makeRecord } from './campdiff.js';
const ONLINE = isOnline();
const LEGACY = 'serpents-oath-save';
export const SLOT_COUNT = 3;
const SLOT_KEY = (n) => LEGACY + '-' + n;
const THUMB_KEY = (n) => 'serpents-oath-thumb-' + n;
// Roy 03.12 (campaign difficulty, campdiff.js): beside a slot, under the guard's campaign pattern (js/online/guard.js 'save-.+'):
// the slot's record as it was before its difficulty was chosen (a legacy save's one backup), and a mirror of the chosen difficulty
// (the reliable metadata a damaged field is restored from)
const BAK_KEY = (n) => LEGACY + '-' + n + '-prediff';
const MIR_KEY = (n) => LEGACY + '-' + n + '-diff';
const CAMPAIGN_PLAYER_KEY = 'serpents-oath-player';
const PLAYER_KEY = ONLINE ? 'so-online-player' : CAMPAIGN_PLAYER_KEY;
const ACTIVE_KEY = 'serpents-oath-active';
const LANG_KEY = 'serpents-oath-lang';
const MIGRATED_KEY = 'serpents-oath-slots'; // '1' once the old single save has been looked at
// what the player keeps across every slot
export const PLAYER_FIELDS = ['keys', 'howSeen', 'skillHowSeen', 'music', 'sfx', 'tips', 'tkOpen'];

let db = null, uid = null;
const ready = (async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!d || !u) return;
    const id = await u.id();
    if (!id) return;
    db = d; uid = id;
  } catch { /* no cloud this visit */ }
})();
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
// (a doc path has an even number of segments: data/users/<uid>/save-1, not .../saves/1)
const ref = (name) => db.doc('data/users/' + uid + '/' + name);
const cloudName = (n) => 'save-' + n;

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const okSlot = (n) => !ONLINE && Number.isInteger(n) && n >= 1 && n <= SLOT_COUNT;
export const hasGame = (d) => !!(d && d.v === 2 && d.hero && !d.del);

// ---- player-wide settings ----
export function player() { return read(PLAYER_KEY) || (ONLINE ? { ...(read(CAMPAIGN_PLAYER_KEY) || {}) } : {}); }
let pTimer = null;
export function savePlayer(patch) {
  const next = Object.assign(player(), patch, { t: Date.now() });
  write(PLAYER_KEY, next);
  clearTimeout(pTimer);
  pTimer = setTimeout(async () => { if (!db || ONLINE) return; try { await ref('player').set(player()); } catch { /* read-only or offline */ } }, 800);
}

// ---- the active slot ----
export function activeSlot() { try { const n = +localStorage.getItem(ACTIVE_KEY); return okSlot(n) ? n : 0; } catch { return 0; } }
export function setActiveSlot(n) { if (ONLINE) return; try { if (okSlot(n)) localStorage.setItem(ACTIVE_KEY, String(n)); else localStorage.removeItem(ACTIVE_KEY); } catch { /* */ } }
export function slotLocal(n) { return okSlot(n) ? read(SLOT_KEY(n)) : null; }

// what older code reads: the active journey with the player's settings over it (ui.js tips, the dev start's keys)
export function localLoad() { return { ...(slotLocal(activeSlot()) || {}), ...player() }; }
export async function cloudReady() { await withTimeout(ready, 6000); return !!db; }

// ---- the language (chosen in the launcher; v31b-lang) ----
export function storedLang() { try { const v = localStorage.getItem(LANG_KEY); if (v === 'he' || v === 'en') return v; } catch { /* */ } const o = read(LEGACY); return o && (o.lang === 'he' || o.lang === 'en') ? o.lang : null; }
export function storeLang(l) {
  if (l !== 'he' && l !== 'en') return;
  try { localStorage.setItem(LANG_KEY, l); } catch { /* */ }
  const old = read(LEGACY) || {}; // the launcher still reads it here (its other fields stay as they were: the backup)
  if (old.lang !== l) { old.lang = l; write(LEGACY, old); }
}

// ---- saving: the player's fields to the player record, the rest to the active slot ----
const pending = {}; let timer = null;
export function save(patch) {
  const mine = {}, rest = {};
  for (const [k, v] of Object.entries(patch || {})) (PLAYER_FIELDS.includes(k) ? mine : rest)[k] = v;
  if (Object.keys(mine).length) savePlayer(mine);
  if ('lang' in rest) storeLang(rest.lang);
  // Roy 03.12: the slot's difficulty is set only by chooseDifficulty below; an ordinary update never carries or changes it (the record keeps its own)
  if ('campaignDifficulty' in rest) { delete rest.campaignDifficulty; diffStats.rejected++; }
  const n = activeSlot();
  if (!n || !Object.keys(rest).length) return;
  const next = Object.assign(slotLocal(n) || {}, rest, { t: Date.now() });
  delete next.del;
  write(SLOT_KEY(n), next);
  pending[n] = next;
  clearTimeout(timer);
  timer = setTimeout(flush, 800);
}
async function flush() {
  if (!db || ONLINE) return;
  for (const n of Object.keys(pending)) { const data = pending[n]; delete pending[n]; try { await ref(cloudName(n)).set(data); } catch { /* read-only viewer or offline */ } }
}

// ---- the slot picture (local only) ----
export function slotThumb(n) { try { return localStorage.getItem(THUMB_KEY(n)) || null; } catch { return null; } }
export function saveThumb(n, url) { if (!okSlot(n) || !url) return; try { localStorage.setItem(THUMB_KEY(n), url); } catch { /* full: no picture */ } }

// ---- deleting a slot: a dated tombstone, so an older copy in the cloud cannot bring it back ----
export async function deleteSlot(n) {
  if (!okSlot(n)) return;
  const stone = { del: 1, t: Date.now() };
  write(SLOT_KEY(n), stone); delete pending[n];
  try { localStorage.removeItem(THUMB_KEY(n)); localStorage.removeItem(BAK_KEY(n)); localStorage.removeItem(MIR_KEY(n)); } catch { /* */ } // (the deleted journey's difficulty goes with it)
  if (activeSlot() === n) setActiveSlot(0);
  if (await cloudReady()) { try { await withTimeout(ref(cloudName(n)).set(stone), 5000); } catch { /* offline */ } }
}

// ---- Roy 03.12 (campaign difficulty, campdiff.js): the permanent choice, set in exactly two ways ----
// chooseDifficulty(n, id, 'new'): a journey that is being begun (the slot holds no game); the record is written as a stub the first
// autosave fills in. chooseDifficulty(n, id, 'legacy'): a game saved before this feature, with no field yet; its record is kept
// whole (only the field is added), after its one backup. Anything else is refused: a locked choice is never changed (no settings
// path, no retry, no ordinary save, no copy: save() ignores the field). The write is one setItem and is read back before it counts.
// -> { ok: true, rec, data } or { ok: false, err: 'slot' | 'tier' | 'kind' | 'locked' | 'corrupt' | 'nosave' | 'write' | 'verify' }
export const diffStats = { rejected: 0 }; // (tests: refused attempts)
export function chooseDifficulty(n, id, kind) {
  if (!okSlot(n)) return { ok: false, err: 'slot' };
  if (!isTierId(id)) return { ok: false, err: 'tier' };
  const cur = read(SLOT_KEY(n)), rec = makeRecord(id);
  let next, prev = null;
  if (kind === 'new') {
    if (cur && hasGame(cur)) { diffStats.rejected++; return { ok: false, err: 'locked' }; } // (a living save is never started over this way)
    next = { campaignDifficulty: rec, t: Date.now() };
  } else if (kind === 'legacy') {
    if (!cur || !hasGame(cur)) return { ok: false, err: 'nosave' };
    const st = stateOf(cur); if (st.state !== 'legacy') { diffStats.rejected++; return { ok: false, err: st.state === 'ok' ? 'locked' : 'corrupt' }; }
    prev = cur; next = { ...cur, campaignDifficulty: rec }; // (t, the save's date, stays)
  } else return { ok: false, err: 'kind' };
  try { if (prev && localStorage.getItem(BAK_KEY(n)) == null) write(BAK_KEY(n), prev); } catch { /* the backup is where the browser allows it */ }
  if (!write(SLOT_KEY(n), next)) return { ok: false, err: 'write' };
  const back = read(SLOT_KEY(n));
  if (!back || !validRecord(back.campaignDifficulty) || back.campaignDifficulty.id !== id) { if (prev) write(SLOT_KEY(n), prev); else { try { localStorage.removeItem(SLOT_KEY(n)); } catch { /* */ } } return { ok: false, err: 'verify' }; }
  write(MIR_KEY(n), rec);
  pending[n] = next; clearTimeout(timer); timer = setTimeout(flush, 800);
  return { ok: true, rec, data: next };
}
// a record that has lost its field (a cloud copy from an older build) or whose field is damaged: the mirror, else another copy of the
// same slot that carries a valid one. A record with a valid field is trusted as it is. A damaged field with nothing to restore it from
// stays damaged (the home screen reports it and does not start the game); it is never treated as a legacy save that may choose again.
function restoreDifficulty(n, best, loc, rem) {
  if (!best || !hasGame(best)) return best;
  const st = stateOf(best); if (st.state === 'ok') return best;
  const mir = read(MIR_KEY(n)), good = [mir?.id ? mir : null, loc?.campaignDifficulty, rem?.campaignDifficulty].find((r) => validRecord(r));
  if (!good) return best;
  const fixed = { ...best, campaignDifficulty: good };
  write(SLOT_KEY(n), fixed); if (!validRecord(mir)) write(MIR_KEY(n), good);
  return fixed;
}
export { stateOf as difficultyState };

// ---- reading every slot (newer of local and cloud), migrating the old single save on first run ----
const getCloud = async (name) => { try { const s = await withTimeout(ref(name).get(), 5000); return s && s.exists ? s.data() : null; } catch { return null; } };
const newer = (a, b) => ((b?.t || 0) > (a?.t || 0) ? b : a);
export async function loadSlots() {
  if (ONLINE) return [...Array(SLOT_COUNT)].map((_, i) => ({ n: i + 1, data: null })); // (online has no campaign slots)
  const cloud = await cloudReady();
  const remote = cloud ? await Promise.all([...Array(SLOT_COUNT)].map((_, i) => getCloud(cloudName(i + 1)))) : [];
  const out = [];
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const loc = slotLocal(n), rem = remote[n - 1] || null, best = newer(loc, rem);
    if (best && best === rem && rem !== loc) write(SLOT_KEY(n), rem); // the cloud's is newer: keep it here too
    else if (best && best === loc && cloud && (rem?.t || 0) < (loc.t || 0)) { try { ref(cloudName(n)).set(loc).catch(() => {}); } catch { /* */ } } // made offline: send it up
    out.push(restoreDifficulty(n, best, loc, rem) || null); // Roy 03.12: a save whose difficulty field was lost or damaged gets its own back from the reliable copies (never a new choice)
  }
  // player settings: the newer of the two
  if (cloud) { const pr = await getCloud('player'), pl = read(PLAYER_KEY); if (pr && (pr.t || 0) > (pl?.t || 0)) write(PLAYER_KEY, pr); }
  // first run with slots: the old single save (newer of local and cloud) goes into slot 1; the old key stays as a backup
  let migrated = false;
  try { migrated = localStorage.getItem(MIGRATED_KEY) === '1'; } catch { /* */ }
  if (!migrated) {
    const used = out.some((d) => d && (hasGame(d) || d.del)); // slots already in use (here or from another device): never overwrite them
    const oldLoc = read(LEGACY), oldRem = cloud ? await getCloud('save') : null;
    const newest = [oldLoc, oldRem].filter(Boolean).sort((a, b) => (b.t || 0) - (a.t || 0))[0];
    const split = (o) => { const mine = {}, rest = {}; for (const [k, v] of Object.entries(o)) (PLAYER_FIELDS.includes(k) ? mine : rest)[k] = v; return { mine, rest }; };
    if (newest && !read(PLAYER_KEY)) { const { mine } = split(newest); if (Object.keys(mine).length) write(PLAYER_KEY, { ...mine, t: newest.t || Date.now() }); } // the keys and cards read move to the player
    if (!used) {
      const old = [oldLoc, oldRem].filter(hasGame).sort((a, b) => (b.t || 0) - (a.t || 0))[0];
      if (old) {
        const { rest } = split(old);
        const rec = { ...rest, t: old.t || Date.now(), migrated: 1 };
        write(SLOT_KEY(1), rec); out[0] = rec;
        if (cloud) { try { await withTimeout(ref(cloudName(1)).set(rec), 5000); } catch { /* */ } }
        if (!activeSlot()) setActiveSlot(1);
      }
    }
    try { localStorage.setItem(MIGRATED_KEY, '1'); } catch { /* */ }
  }
  return out.map((d, i) => ({ n: i + 1, data: hasGame(d) ? d : null }));
}
