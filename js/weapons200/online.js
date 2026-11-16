// WEAPONS 200, phase 1 (Roy 16.11): the foundation in the game, ONLY with ?weapons200=1 and online (main.js; flags.js). With the
// switch off nothing here is loaded and the game is exactly as on master.
// What it does with the switch on:
//   * registers the 200 identities (data.js, generated from Roy's manifest with the corrected stats) as catalog bases
//     'sa_wpn_NNNN' with their level windows, so every catalog function (makeId, resolve, itemInfo, tooltips, icons, hero.W, the
//     stats pipeline) treats them like any item. Each plays as its game category (registry.js PLAYS_AS: a crossbow as the greatbow,
//     an orb and a book as the focus, until Roy approves their own rules and moves)
//   * NEVER rolled, sold or picked as a fallback (noRoll + signature: drops.js, shops, the halls, the outfitters skip them): in
//     phase 1 they reach a hero only through g.weapons200.grant() in a dev start (no character on a server), for testing
//   * models: the recipe of the models phase (registry.js RECIPES) or the PLACEHOLDER of its kind (registry.js placeholderBase:
//     an existing builder), registered like online/jobmodels.js does; so a held one draws exactly like today's held weapon
//   * g.weapons200: { rows, byId, baseOf(id), idOf(base), grant(id, lvl, grade), rules, atlas, batches }
import { BASES, BASE_IDS, makeId, resolve, parseId } from '../catalog.js';
import { KIT } from '../weapons.js';
import { OFF_MOUNTS } from '../models.js';
import { addJobCatalog } from '../online/jobarms.js';
import { ROWS, BY_ID, BY_BASE } from './data.js';
import * as RULES from './rules.js';
import { ATLAS, RECIPES, playsAs, placeholderBase, batches } from './registry.js';

const { BUILD, SHIELD_BUILD } = KIT;
const WEAPONISH = new Set(['sword1', 'axe1', 'sword2', 'axe2', 'bow', 'greatbow', 'dagger', 'wand', 'staff']);
let done = false;

export function registerWeapons200() {
  if (done) return BASE_IDS.filter((b) => BY_BASE.has(b)).length;
  done = true; addJobCatalog(); // (installJobArms has run it already online; idempotent)
  let n = 0;
  for (const r of ROWS) {
    const id = r.base, cat = playsAs(r.cat); if (BASES[id]) continue;
    const weapon = WEAPONISH.has(cat);
    const has = (b) => (weapon ? !!BUILD[b] : true);
    const ph = placeholderBase(r, BASES, BASE_IDS, has);
    BASES[id] = { id, kind: 'standalone', setId: null, cat, lvl: r.lvl, max: r.max, family: null, name: { he: r.name.he || r.name.en, en: r.name.en },
      desc: { he: '', en: '' }, perk: null, geo: null, quality: 1, tilt: {}, noRoll: true, signature: true, job: RULES.CLASS_JOB[r.cls], grade: 0, spec: r.id, w200: true };
    BASE_IDS.push(id);
    if (weapon) { const f = RECIPES[r.id] || (ph && BUILD[ph]); if (f) BUILD[id] = f; }
    else { const f = RECIPES[r.id] || (ph && SHIELD_BUILD[ph]); if (f) SHIELD_BUILD[id] = f; if (ph && OFF_MOUNTS[ph]) OFF_MOUNTS[id] = OFF_MOUNTS[ph]; }
    resolve(id); n++;
  }
  return n;
}

export function installWeapons200(g) {
  const n = registerWeapons200();
  const api = {
    rows: ROWS, byId: BY_ID, rules: RULES, atlas: ATLAS, batches: batches(ROWS), registered: n,
    baseOf: (wpn) => BY_ID.get(wpn)?.base || null,
    idOf: (catalogId) => BY_BASE.get(parseId(catalogId)?.base)?.id || null,
    // a dev start only (no character on a server: the server would not know these items): put one in her satchel
    grant(wpn, lvl, grade = 0) {
      if (g.onlineChar?.id) return null;
      const r = BY_ID.get(wpn), H = g.hero; if (!r || !H) return null;
      const id = makeId(r.base, lvl ?? r.lvl, grade); resolve(id);
      return (RULES.OFF_CATS.has(r.cat) ? H.addGear(id) : H.addWeapon(id)) ? id : null;
    },
  };
  g.weapons200 = api;
  return api;
}
