// WEAPONS 200 (Roy 16.11; ship it): the switch, ON for everyone online. ?weapons200=0 (or =off) turns it off for that one page
// (testers: the old weapons, exactly as before); nothing is remembered, and any choice an older build remembered on this browser
// (localStorage 'so.weapons200') is dropped, so no player can get stuck on the old content. Online only (main.js asks isOnline()
// first): the 200 items are class items, the campaign has no classes and is untouched.
export const KEY = 'so.weapons200';

export function weapons200On(loc = typeof location !== 'undefined' ? location : null, store = safeStore()) {
  try { store?.removeItem(KEY); } catch { /* private window */ }
  let q = null;
  try { q = loc ? new URLSearchParams(loc.search || '').get('weapons200') : null; } catch { q = null; }
  return !(q === '0' || q === 'off');
}
function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
