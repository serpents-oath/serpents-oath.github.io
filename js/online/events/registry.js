// BETA ONLINE: THE SPECIAL EVENTS' REGISTRY (specialevents, Roy 19.11: "When you run /specialevent it should open a LIST of
// the possible EVENTS. For now there will be only 2: the special boss TARTARUS and THE GOLDEN GOOSE").
// One entry per special event the game knows how to play. The SERVER decides everything about a run (which event, when,
// where, who started it, how it ends: server/supabase/migrations/20261225100000_special_events.sql); an entry is what a
// page DOES when the server says a run of that event is live. Nothing here starts an event or grants anything.
//
//   registerSpecialEvent({ id, name: {en, he, es}, desc: {en, he, es}, start(ctx), cancel(ctx), status() })  -> off()
//     id       the server's id of the event (private.special_event_defs.id): 'tartarus', 'golden_goose'
//     name     shown in the list window, in the SPECIAL EVENT banner and on the map
//     desc     one or two lines for the list window
//     start(ctx)   called ONCE per run on every page in the world when that run is live there: at the server's announcement,
//                  or when the page comes in later (ctx.late). May be async. The run goes on through ctx.run (the same
//                  object, kept up to date) and, if the entry has one, update(ctx) (called on every later word of the
//                  server about this run: it runs now, its params changed).
//     cancel(ctx)  called ONCE when that run is over on this page, whatever the reason (ctx.reason: 'ended' | 'cancelled' |
//                  'dispose': the page leaves the world). Everything start() made is taken away here.
//     status()     what this page can say about the entry, for the list window: { installed: boolean, note?: string }
//     update(ctx)  optional (see start)
//   ctx = { id, run, late, reason, g, rt, chat, now(), rpc(fn, args), say(text, bad), toast(text, ms), sfx(name, opts), pin(o | null) }
//     run    the server's run: { id, event, state: 'announced' | 'running' | 'ended' | 'cancelled', source, announced, starts,
//            ends, ended (ms, the server's clock), outcome, site: {id, place, x, z}, params: {...the event's own} }
//     now()  the server's clock, ms (compare with run.starts / run.ends)
//     pin(o) the run's mark on the world map and the minimap: { x, z, kind?, name?, sub? }; null takes it off
//
//   specialEvents() -> the entries, in the order registered · specialEvent(id) -> one, or null
// An event registered again under the same id replaces the entry before it (the later module wins).
// TARTARUS: its encounter is another module (js/online/events/tartarus/index.js: startTartarus(ctx), cancelTartarus(ctx)).
// The entry here hands start / cancel to it when it is in this build, and says "not installed in this build" when it is not
// (tartarus_link.js is the one line that names the module).
import { L } from '../../text.js';
import { loadTartarus } from './tartarus_link.js';

const EVENTS = new Map();
const TEXT3 = (o) => o && typeof o === 'object' && typeof o.en === 'string';
export function registerSpecialEvent(def) {
  if (!def || typeof def.id !== 'string' || !/^[a-z][a-z0-9_]{1,31}$/.test(def.id)) throw new Error('registerSpecialEvent: id');
  if (!TEXT3(def.name) || !TEXT3(def.desc)) throw new Error('registerSpecialEvent: name and desc are {en, he, es}');
  for (const k of ['start', 'cancel', 'status']) if (typeof def[k] !== 'function') throw new Error('registerSpecialEvent: ' + k + '()');
  EVENTS.set(def.id, def);
  return () => { if (EVENTS.get(def.id) === def) EVENTS.delete(def.id); };
}
export const specialEvents = () => [...EVENTS.values()];
export const specialEvent = (id) => EVENTS.get(id) || null;

// ---------------------------------------------------------------- TARTARUS (the encounter is js/online/events/tartarus/)
let tartarus; // undefined: not asked yet; null: not in this build; else the module
export async function tartarusModule() {
  if (tartarus !== undefined) return tartarus;
  try { const M = await loadTartarus(); tartarus = M && typeof M.startTartarus === 'function' ? M : null; } catch { tartarus = null; }
  return tartarus;
}
export const TARTARUS_NOT_INSTALLED = L('המפגש עם טרטרוס עוד לא מותקן בגרסה הזאת.', 'The Tartarus encounter is not installed in this build.', 'El encuentro de Tártaro no está instalado en esta versión.');
registerSpecialEvent({
  id: 'tartarus',
  name: L('טרטרוס', 'Tartarus', 'Tártaro'),
  desc: L('הבוס המיוחד: טרטרוס עולה מהתהום במקום אקראי בעולם, וכל השרת נקרא להילחם בו.', 'The special boss: Tartarus rises from the pit at a random place in the world, and the whole server is called to fight it.',
    'El jefe especial: Tártaro surge del abismo en un lugar al azar del mundo, y todo el servidor es llamado a combatirlo.'),
  async start(ctx) { const M = await tartarusModule(); if (!M) return { installed: false }; return M.startTartarus(ctx); },
  async cancel(ctx) { const M = await tartarusModule(); if (!M?.cancelTartarus) return { installed: false }; return M.cancelTartarus(ctx); },
  status() { return tartarus ? { installed: true } : { installed: false, note: TARTARUS_NOT_INSTALLED, pending: tartarus === undefined }; },
});
