// Skill rework (v31): the twelve segment packs in one table, and the one entry point castSkill uses for a catalog skill.
//  * PACKS[id] = { run, icon, sfx } from js/skillpacks/segNN.js (one file per segment: parallel work never touches the same file)
//  * castCatalog(g, id, tgt, pose): starts a SkillCore cast and runs the skill's pack, or the data runner with the generic
//    PLACEHOLDER look when the pack has no entry yet. Returns the cast.
//  * every pack's sounds are registered with audio.js addSfx at load; every catalog id's icon with EXTRA_ICONS (skillicons.js).
import P01 from './seg01.js';
import P02 from './seg02.js';
import P03 from './seg03.js';
import P04 from './seg04.js';
import P05 from './seg05.js';
import P06 from './seg06.js';
import P07 from './seg07.js';
import P08 from './seg08.js';
import P09 from './seg09.js';
import P10 from './seg10.js';
import P11 from './seg11.js';
import P12 from './seg12.js';
import { addSfx, SFX_NAMES } from '../audio.js';
import { runStd, genericHooks } from '../skillstd.js';
import { registerCatalogIcons } from '../skillicons.js';

export const PACKS = Object.assign({}, P01, P02, P03, P04, P05, P06, P07, P08, P09, P10, P11, P12);
// sounds
for (const pk of Object.values(PACKS)) for (const [n, def] of Object.entries(pk.sfx || {})) { addSfx(n, def); if (!SFX_NAMES.includes(n)) SFX_NAMES.push(n); }
// icons (a pack's own figure, else the placeholder composition)
registerCatalogIcons(Object.fromEntries(Object.entries(PACKS).filter(([, pk]) => pk.icon).map(([id, pk]) => [id, pk.icon])));

export const isAuthored = (id) => !!PACKS[id]?.run;
export function castCatalog(g, id, tgt, pose = true) {
  const c = g.skillCore.start(id, { tgt, pose });
  const pk = PACKS[id];
  if (pk?.run) pk.run(c); else runStd(c, genericHooks()); // PLACEHOLDER look for a skill whose pack is not authored yet
  return c;
}
