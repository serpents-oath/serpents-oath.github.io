// Hide all UI (Roy 05.12: "in Settings > Display an option to HIDE the whole UI: the map, the quests at the side, the HUD at the
// bottom... everything, so the screen is completely clean"). Settings > Display > "Hide all UI" (prefs.js hideUI, kept in this
// browser like the other display settings; campaign and BETA ONLINE share it).
// One root class decides the page's part: `hideui` on <html>, set only while a game is in play (so the home screen and its
// Settings are never touched). style.css then hides every child of #ui that is not something the player opens or something the
// story says (a WHITELIST, so a HUD piece added later is hidden too): the HUD (bars, skill bar, hotbar, minimap, quest tracker,
// objective, buttons), toasts, floating numbers, prompts, banners, name tags, level plates, the online layers (party frame, chat,
// buffs, over-head tags, invites) and the few page-level overlays (anti-cheat badge, controller hint bar, event HUD).
// What still shows: the Settings / pause menu (Esc, the controller's menu) so it can be turned off again, dialogues, the cutscene
// subtitles and title card, and every window the player opens (satchel, shop, skills, map, quest log, trade, ...), the death /
// respawn screen, touch controls. While one is open nothing else returns.
// The parts drawn in the 3D scene read HIDE.on (a plain boolean, no per-frame work of their own): the monsters' HP plates
// (entities.js updateBar), the quest arrow over a marked monster (markPass), the ground glints of quest spots
// (online/questglints.js) and the minimap's canvas redraw (ui.js updateMinimap).
import { pref, onPref } from './prefs.js';

export const HIDE = { on: false };
let playing = false;
// the game is in play (true) or not (false); with no argument: re-read the setting. Called by main.js on a state change and
// from the pref listener below.
export function syncHideUi(inPlay) {
  if (inPlay != null) playing = !!inPlay;
  const on = playing && !!pref('hideUI');
  if (on === HIDE.on) return on;
  HIDE.on = on;
  try { document.documentElement.classList.toggle('hideui', on); } catch (e) { /* no document */ }
  return on;
}
onPref((k) => { if (k === 'hideUI') syncHideUi(); });
