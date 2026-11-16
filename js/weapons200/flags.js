// WEAPONS 200 (Roy 16.11): the switch, OFF by default. With it off the game is exactly as on master (main.js does not even load
// js/weapons200/online.js). On for one page with ?weapons200=1 (and off again with ?weapons200=0, which also clears the remembered
// choice), or remembered on this browser for testers (localStorage 'so.weapons200' = '1', written by ?weapons200=1). Online only
// (main.js asks isOnline() first): the 200 items are class items, the campaign has no classes.
export const KEY = 'so.weapons200';

export function weapons200On(loc = typeof location !== 'undefined' ? location : null, store = safeStore()) {
  let q = null;
  try { q = loc ? new URLSearchParams(loc.search || '').get('weapons200') : null; } catch { q = null; }
  if (q === '1' || q === 'on') { try { store?.setItem(KEY, '1'); } catch { /* private window */ } return true; }
  if (q === '0' || q === 'off') { try { store?.removeItem(KEY); } catch { /* private window */ } return false; }
  try { return store?.getItem(KEY) === '1'; } catch { return false; }
}
function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
