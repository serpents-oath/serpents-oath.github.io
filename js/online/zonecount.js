// BETA ONLINE: how many players share her zone, for the monster density (online/mobs.js spawnScale). The count comes from
// js/online/realtime.js (presence over Supabase Realtime, built on its own branch): rt.players() is a Map of
// { character_id, zone, ... }, rt.me() is her own record, rt.onPlayers(fn) tells of changes. This adapter is the only file that
// knows that API. Until realtime.js is there (or while it is not connected) the count is 1: a world of one.
//   playersInZone(zone?)   players in that zone (default: hers), herself included, never less than 1
//   attachRealtime(rt)     hand it a realtime object (main.js, or a test); it also finds ./realtime.js by itself in online mode
//   fakePlayers(n)         tests: pretend n players are here (null: back to the real count)
import { isOnline } from '../mode.js';

let rt = null, fake = null;
export function attachRealtime(r) { rt = r || null; }
export function fakePlayers(n) { fake = n == null ? null : Math.max(1, n | 0); }

// online only: pick up realtime.js when it exists (a missing file is simply no realtime: the count stays 1)
if (isOnline()) {
  import('./realtime.js').then((m) => {
    const r = m.rt || m.default || (typeof m.players === 'function' ? m : null);
    if (r && !rt) rt = r;
  }).catch(() => { /* not built yet, or not served: a world of one */ });
}

export function myZone() { try { return rt?.me?.()?.zone ?? null; } catch { return null; } }

export function playersInZone(zone = myZone()) {
  if (fake != null) return fake;
  if (!rt) return 1;
  try {
    const all = rt.players?.(); if (!all) return 1;
    const me = rt.me?.(), seen = new Set();
    for (const p of typeof all.values === 'function' ? all.values() : all) {
      if (!p || (zone != null && p.zone !== zone)) continue;
      seen.add(p.character_id ?? p.id ?? p);
    }
    if (me && (zone == null || me.zone == null || me.zone === zone)) seen.add(me.character_id ?? me.id ?? me); // (whether or not players() lists her too)
    return Math.max(1, seen.size);
  } catch { return 1; }
}
