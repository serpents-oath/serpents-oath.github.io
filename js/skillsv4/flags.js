// SKILLS V4: the switch (batch 0, 15.11). OFF by default: with it off the game plays exactly as on master (main.js does not even
// load js/skillsv4/online.js). On for one page with ?skillsv4=1 (and off again with ?skillsv4=0, which also clears the
// remembered choice), or remembered on this browser for testers (localStorage 'so.skillsv4' = '1', written by ?skillsv4=1).
// It only ever applies ONLINE (main.js asks isOnline() first): the campaign has no v4 skills. The v4 set ships when all 193
// skills are authored; until then the switch is the testers' alone.
export const KEY = 'so.skillsv4';

export function skillsV4On(loc = typeof location !== 'undefined' ? location : null, store = safeStore()) {
  let q = null;
  try { q = loc ? new URLSearchParams(loc.search || '').get('skillsv4') : null; } catch { q = null; }
  if (q === '1' || q === 'on') { try { store?.setItem(KEY, '1'); } catch { /* private window */ } return true; }
  if (q === '0' || q === 'off') { try { store?.removeItem(KEY); } catch { /* private window */ } return false; }
  try { return store?.getItem(KEY) === '1'; } catch { return false; }
}
function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
