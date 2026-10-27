// BETA ONLINE: a cave she has cleared rests before it fills again (Roy 27.10: "you finish a CAVE, go outside and enter again,
// and all the monsters are there again. It needs to be on a timer, and I don't mind if we even show it in some cute way").
// Online only (the campaign's caves fill on every visit, as before). Real time, kept in the world save so it survives a reload:
//   g.flags.caveRest[id]  the moment (Date.now ms) its monsters come back; set when every one that lived there is down
//   g.flags['cave_' + id] online: the moment its chest fills again (a number; the campaign keeps `true`, emptied for good).
//                         A chest emptied while the cave rests fills with it; an older save's `true` fills on the next sweep.
// General to every cave in g.caves (interiors.js buildCave, the boss caves too): the sign's hourglass (species/signs.js) reads it.
import { isOnline } from './mode.js';

export const REST_MS = 20 * 60e3; // 20 minutes
const now = () => Date.now();
// how long until cave `id` fills again (ms; 0: it is not resting)
export function restLeft(g, id) { if (!isOnline()) return 0; const u = g?.flags?.caveRest?.[id]; return u ? Math.max(0, u - now()) : 0; }
// how full the hourglass's top is (1: just cleared .. 0: it fills again)
export function restFrac(g, id) { const l = restLeft(g, id); return l > 0 ? Math.min(1, l / REST_MS) : 0; }
// every one that lived in it is down: it rests (and a chest emptied this visit fills with it)
export function startRest(g, id, ms = REST_MS) {
  if (!isOnline() || !g?.flags) return;
  const until = now() + ms; (g.flags.caveRest ||= {})[id] = until;
  if (g.flags['cave_' + id]) g.flags['cave_' + id] = until;
  g.autosave?.();
}
// its chest is emptied now: it fills when the cave's rest ends (or a full rest from now, while monsters still walk in there)
export function chestTaken(g, id) { if (!isOnline()) return; const r = restLeft(g, id); g.flags['cave_' + id] = r > 0 ? now() + r : now() + REST_MS; }
// the rests that are over end, the chests that are due fill (not the cave she is standing in: its chest stays as she left it)
export function sweep(g, inside = null) {
  if (!isOnline() || !g?.flags) return;
  const F = g.flags, T = now();
  for (const [id, u] of Object.entries(F.caveRest || {})) if (!(u > T)) delete F.caveRest[id];
  for (const k of Object.keys(F)) {
    if (!k.startsWith('cave_') || k.slice(5) === inside) continue;
    const v = F[k]; if (typeof v === 'number' && v > T) continue;
    delete F[k];
    const c = (g.caves || []).find((q) => q.id === k.slice(5)); if (c && c.kind === 'treasure' && F.tmap !== c.id) c.kind = 'tunnel'; // (the map's rich chest was once)
  }
}
// "12 min", "40 s": the time left, short
export function restText(ms, L) {
  const s = Math.ceil(ms / 1000);
  return s >= 60 ? L(`${Math.ceil(s / 60)} דק'`, `${Math.ceil(s / 60)} min`) : L(`${s} שנ'`, `${s} s`);
}
