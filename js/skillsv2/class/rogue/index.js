// SKILLS V2, package G: the rogue's pack. install.js loads it behind the class switch (?skillsv2=1&sv2cls=rogue, or
// sv2cls=all, or remembered as localStorage 'so.sv2cls'; MIGRATION.md step 3) once the runtime is ready; with the switch off nothing of it is even loaded.
//   installRogue(g, api)  her sounds (sfx.js) and poses (poses.js) registered, her state (mech.js), and each of the 49 rogue
//                         records given its own cast through runtime.js overrideSkill (skills.js)
//   saves                 MIGRATION.md 3: on a rogue's page each learnt old id (a record's legacy_ids) is also learnt as its
//                         v2 id, and each bar slot (and the ultimate) holding an old id gets the v2 id in the same slot. The
//                         old ids stay learnt next to the new ones (switching the class off gives the old kit back).
//                         mapSave(kit, fromLegacy) does the same on a saved job kit ({ skills, slots, ult }) for tools / tests
// g.skillsV2.rogue = { S (her state), specs, mapSave, mapHero, stats } for tests.
import { registerRogueSounds, CUES, EXTRA, cueName } from './sfx.js';
import { registerRoguePoses, ROGUE_POSES, poseKey } from './poses.js';
import { createRogueState } from './mech.js';
import { createRogueSkills } from './skills.js';

export const classOn = (loc = typeof location !== 'undefined' ? location : null) => {
  let v = null; try { v = new URLSearchParams(loc?.search || '').get('sv2cls'); if (!v) v = globalThis.localStorage?.getItem('so.sv2cls'); } catch { /* private window */ } // (the warrior's switch remembers the list)
  return String(v || '').split(',').some((x) => ['rogue', 'all'].includes(x.trim()));
};

// a saved kit -> the same kit with every rogue legacy id carried to its v2 id (pure; old ids kept in skills)
export function mapSave(kit, fromLegacy) {
  if (!kit || typeof kit !== 'object') return kit;
  const to = (id) => { const r = typeof id === 'string' ? fromLegacy(id) : null; return r && r.class === 'rogue' ? r.skill_id : null; };
  const out = { ...kit };
  if (Array.isArray(kit.skills)) { const s = [...kit.skills]; for (const id of kit.skills) { const n = to(id); if (n && !s.includes(n)) s.push(n); } out.skills = s; }
  if (Array.isArray(kit.slots)) out.slots = kit.slots.map((id) => to(id) || id);
  if (kit.ult) out.ult = to(kit.ult) || kit.ult;
  return out;
}

export async function installRogue(g, api = g.skillsV2) {
  if (!api) return null;
  if (api.rogue) return api.rogue;
  const R = await api.runtimeReady; if (!R || api.rogue) return api.rogue || null;
  const C = api.catalog;
  registerRogueSounds(); registerRoguePoses();
  const S = createRogueState(g, api);
  const { specs } = createRogueSkills(g, api, S);
  for (const rec of C.SKILLS.filter((r) => r.class === 'rogue')) { const o = specs.get(rec.skill_id); if (o) R.overrideSkill(rec.skill_id, o); }

  // ---- the hero's learnt skills and bar: on a rogue's page, carried to the v2 ids (idempotent; looked at once a second)
  const fromLegacy = (id) => C.fromLegacy?.(id) || null;
  const stats = { mapped: 0, slots: 0 };
  function mapHero() {
    const H = g.hero; if (!H || g.jobs?.active !== 'rogue') return 0;
    let n = 0;
    for (const id of [...(H.skills || [])]) {
      const r = fromLegacy(id); if (!r || r.class !== 'rogue') continue;
      if (!H.skills.includes(r.skill_id) && R.ensure(r.skill_id)) { H.skills.push(r.skill_id); n++; }
    }
    if (Array.isArray(H.slots)) H.slots = H.slots.map((id) => { const r = id ? fromLegacy(id) : null; if (r && r.class === 'rogue' && R.ensure(r.skill_id) && H.skills.includes(r.skill_id)) { stats.slots++; return r.skill_id; } return id; });
    if (H.ult) { const r = fromLegacy(H.ult); if (r && r.class === 'rogue' && R.ensure(r.skill_id) && H.skills.includes(r.skill_id)) { H.ult = r.skill_id; if (Array.isArray(H.slots)) H.slots[3] = H.ult; } }
    if (n) { stats.mapped += n; g.syncHud?.(true); }
    return n;
  }
  let acc = 0;
  g.updaters?.push({ rogue: true, fn: (dt) => { if ((acc -= dt) > 0) return; acc = 1; try { mapHero(); } catch (err) { console.warn('skillsv2 rogue saves', err); } } });
  mapHero();

  api.rogue = { S, specs, mapSave: (kit) => mapSave(kit, fromLegacy), mapHero, stats, cues: { CUES, EXTRA, cueName }, poses: { ROGUE_POSES, poseKey } };
  return api.rogue;
}
