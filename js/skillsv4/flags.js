// SKILLS V4: the switch (batch 0, 15.11; Roy 16.11: ship it). ON for everyone online. ?skillsv4=0 (or =off) turns it off for that
// one page (testers: the old kit, exactly as before v4); nothing is remembered, and any choice an older build remembered on this
// browser (localStorage 'so.skillsv4') is dropped, so no player can get stuck on the old content. It only ever applies ONLINE
// (main.js asks isOnline() first): the campaign has no v4 skills and is untouched.
export const KEY = 'so.skillsv4';

export function skillsV4On(loc = typeof location !== 'undefined' ? location : null, store = safeStore()) {
  try { store?.removeItem(KEY); } catch { /* private window */ }
  let q = null;
  try { q = loc ? new URLSearchParams(loc.search || '').get('skillsv4') : null; } catch { q = null; }
  return !(q === '0' || q === 'off');
}
function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
