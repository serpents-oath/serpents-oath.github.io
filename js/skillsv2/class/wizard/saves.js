// SKILLS V2, package Z: the wizard's saves (MIGRATION.md 3). When her class goes live (?skillsv2=1&sv2cls=wizard) the old
// mage kit is carried over before jobs.js drops what it does not know:
//   * each learnt old id becomes its v2 record (catalog fromLegacy), learnt through the runtime (so it is castable at once);
//   * each hotbar slot holding an old id gets the new id, in the same slot (the ultimate's too);
//   * a Removed skill (mag_mana_font, inventory.csv) leaves its slot empty, with one toast (its drachmas are not given back:
//     skill points replaced drachmas, TREE.md §5, and the points are counted from her level);
//   * a v2 core record of the calling she did not swear (job 2+, the split) is not mapped: its old id stays as it was.
// The old ids stay in her learnt list next to the new ones for one release, so switching the flag off gives the old kit back
// (its slots come back empty: the old pages do not know the new ids that hold them).
import { t } from '../../../i18n.js';

export const REMOVED = ['mag_mana_font'];
const L = (he, en, es) => ({ he, en, es });
const TOAST = L('הכישור "מעיין המאנה" יצא מספר הלחשים החדש, והמשבצת שלו התפנתה.', 'Mana Font has left the new spellbook; its slot is free.', 'Fuente de maná ha salido del nuevo grimorio; su casilla queda libre.');

// map the hero's kit; returns { learnt: [v2 ids], slotted: [[i, old, new]], removed: [old ids] }
export function mapSave(g, api, R) {
  const H = g.hero, C = api.catalog, out = { learnt: [], slotted: [], removed: [] };
  if (!H || !C || !R) return out;
  if (g.jobs?.active && g.jobs.active !== 'mage') return out; // (another job's character keeps her kit: the shared old ids stay hers)
  const major = majorOf(g);
  const v2Of = (id) => { const r = C.fromLegacy(id); return r && r.class === 'wizard' && C.pathOpen(r, major) ? r : null; };
  for (const id of [...(H.skills || [])]) {
    const r = v2Of(id); if (!r) continue;
    if (!H.skills.includes(r.skill_id) && R.learn(r.skill_id)) out.learnt.push(r.skill_id);
  }
  const slots = H.slots || [];
  slots.forEach((id, i) => {
    if (!id) return;
    if (REMOVED.includes(id)) { slots[i] = null; out.removed.push(id); return; }
    const r = v2Of(id); if (!r || !H.skills.includes(r.skill_id)) return;
    if (i === 3 || r.slot === 'ult') return; // (the ultimate's slot is H.ult's, below)
    if (!slots.includes(r.skill_id)) { slots[i] = r.skill_id; out.slotted.push([i, id, r.skill_id]); }
  });
  if (H.ult) { const r = v2Of(H.ult); if (r && r.slot === 'ult' && H.skills.includes(r.skill_id)) { out.slotted.push([3, H.ult, r.skill_id]); H.ult = r.skill_id; slots[3] = r.skill_id; } }
  if (out.removed.length && !mapSave.told) { mapSave.told = true; try { if (g.ui?.toast) g.ui.toast(t(TOAST), 4200); else if (g.player) g.floatAt?.(g.player.pos, t(TOAST), 'exp', 3.2); } catch { /* no HUD yet */ } }
  if (out.learnt.length || out.slotted.length || out.removed.length) g.syncHud?.(true);
  return out;
}
// her sworn calling (the wizard's split, TREE.md §4): jobs.mage.path hecate -> damage, asclepius -> support, else none
export function majorOf(g) {
  const p = String(g.jobs?.path ?? g.onlineStats?.jobs?.mage?.path ?? '');
  return /ascl|support/.test(p) ? 'support' : /hecate|damage/.test(p) ? 'damage' : null;
}
