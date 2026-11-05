// SKILLS V2: the switch (Documentation/skills-v2/MIGRATION.md "The flag"). OFF by default: the game plays exactly as on master.
// On for one page with ?skillsv2=1 (and off again with ?skillsv2=0, which also clears the remembered choice), or remembered on
// this browser (localStorage 'so.skillsv2' = '1', written by ?skillsv2=1). What it turns on today is only the shared
// foundation: the Buff Bar at the top of the screen (buffbar.js) and the buffs' looks on the characters (buffvfx.js). The old
// skills keep running until each class package wires its v2 skills behind the same switch (OLD_SKILLS stays true until then).
export const KEY = 'so.skillsv2';
export const OLD_SKILLS = true; // the old job skills stay live; a class package flips its own class (MIGRATION.md step 3)

export function skillsV2On(loc = typeof location !== 'undefined' ? location : null, store = safeStore()) {
  let q = null;
  try { q = loc ? new URLSearchParams(loc.search || '').get('skillsv2') : null; } catch { q = null; }
  if (q === '1' || q === 'on') { try { store?.setItem(KEY, '1'); } catch { /* private window */ } return true; }
  if (q === '0' || q === 'off') { try { store?.removeItem(KEY); } catch { /* private window */ } return false; }
  try { return store?.getItem(KEY) === '1'; } catch { return false; }
}
function safeStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
