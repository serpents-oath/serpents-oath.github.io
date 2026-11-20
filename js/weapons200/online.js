// WEAPONS 200, phases 1-2 (Roy 16.11): the foundation in the game, ONLY with ?weapons200=1 and online (main.js; flags.js). With the
// switch off nothing here is loaded and the game is exactly as on master.
// Phase 2 (the coordinator's decisions 16.11): the hand rules of its items (hands.js, through catalog.js setHands), how they play
// (play.js: dual 2H, the crossbow, counted arrows, the shield's passive block, the orb's orbit, the book's pages), their item-card
// lines (ui.js UI_HANDS), the recipe's models (models/<batch>.js) and baked icons (icons/<batch>.js).
// What it does with the switch on:
//   * registers the 200 identities (data.js, generated from Roy's manifest with the corrected stats) as catalog bases
//     'sa_wpn_NNNN' with their level windows, so every catalog function (makeId, resolve, itemInfo, tooltips, icons, hero.W, the
//     stats pipeline) treats them like any item. Each plays as its game category (registry.js PLAYS_AS: a crossbow as the greatbow
//     with its own moves; an orb and a book are their own off-hand categories, hands.js addHandCats)
//   * NEVER rolled, sold or picked as a fallback (noRoll + signature: drops.js, shops, the halls, the outfitters skip them): in
//     phase 1 they reach a hero only through g.weapons200.grant() in a dev start (no character on a server), for testing.
//     wsys (Roy 16.11, item 4): each weapon type's multiplier (rules.js WEAPON_MUL, the base's quality) and the wizard's basic
//     spell x BASIC_SPELL[tier] while she holds one of them (basic-attack parity). Items 1-2: sources.js makes them the game's weapons: rolled (noRoll off, arrows aside), today's weapons retired
//     from every source, the shops' level bands (places.js); what a player owns is mapped by the server once (replace.js, the SQL)
//     Roy 16.11 18:27: the archer's 200 bow / crossbow x rules.js ARCHER_BOSS against a boss or an elite (the archer and the rogue
//     the strongest at bosses; trash as before)
//   * models: the recipe of its batch (models/index.js RECIPES) or the PLACEHOLDER of its kind (registry.js placeholderBase: an
//     existing builder; an orb / a book: kit.js orbOff / bookOff), registered like online/jobmodels.js does; so a held one draws
//     exactly like today's held weapon
//   * g.weapons200: { rows, byId, baseOf(id), idOf(base), grant(id, lvl, grade), rules, atlas, batches }
import { BASES, BASE_IDS, makeId, resolve, parseId } from '../catalog.js';
import { KIT, EXTRA_ICONS } from '../weapons.js';
import { OFF_MOUNTS } from '../models.js';
import { addJobCatalog } from '../online/jobarms.js';
import { MOUNT } from '../online/jobmodels.js';
import { ROWS, BY_ID, BY_BASE } from './data.js';
import * as RULES from './rules.js';
import { ATLAS, playsAs, placeholderBase, batches } from './registry.js';
import { RECIPES, NAMES } from './models/index.js';
import { ICONS } from './icons/index.js';
import { ACC, orbOff, bookOff } from './kit.js';
import { addHandCats, installHands, handsLines, isW } from './hands.js';
import { installPlay } from './play.js';
import { installSources } from './sources.js'; // (wsys items 1-2: the 200 replace today's weapons in every source; the sources by level band)
import { UI_HANDS } from '../ui.js';
import { catOf } from '../catalog.js';
import { ItemRuntime } from '../passives.js';

const { BUILD, SHIELD_BUILD } = KIT;
const WEAPONISH = new Set(['sword1', 'axe1', 'sword2', 'axe2', 'bow', 'greatbow', 'dagger', 'wand', 'staff']);
let done = false;

export function registerWeapons200() {
  if (done) return BASE_IDS.filter((b) => BY_BASE.has(b)).length;
  done = true; addJobCatalog(); addHandCats(); // (installJobArms has run it already online; idempotent; then the orb / book kinds)
  let n = 0;
  for (const r of ROWS) {
    const id = r.base, cat = playsAs(r.cat); if (BASES[id]) continue;
    const weapon = WEAPONISH.has(cat);
    const has = (b) => (weapon ? !!BUILD[b] : true);
    const ph = placeholderBase(r, BASES, BASE_IDS, has);
    BASES[id] = { id, kind: 'standalone', setId: null, cat, lvl: r.lvl, max: r.max, family: null, name: { he: NAMES[r.id]?.he || r.name.en, en: r.name.en, es: NAMES[r.id]?.es || r.name.en },
      desc: { he: '', en: '' }, perk: null, geo: null, quality: RULES.weaponMul(r.cat), tilt: {}, noRoll: true, signature: true, job: RULES.CLASS_JOB[r.cls], grade: 0, spec: r.id, w200: true };
    BASE_IDS.push(id);
    if (weapon) { const f = RECIPES[r.id] || (ph && BUILD[ph]); if (f) BUILD[id] = f; }
    else if (r.cat === 'orb' || r.cat === 'book') { const o = { color: ACC[r.look?.acc] || '#9ff0ff' }; SHIELD_BUILD[id] = RECIPES[r.id] || (r.cat === 'orb' ? (F) => orbOff(F, o) : (F) => bookOff(F, o)); OFF_MOUNTS[id] = MOUNT.focus; }
    else { const f = RECIPES[r.id] || (ph && SHIELD_BUILD[ph]); if (f) SHIELD_BUILD[id] = f; if (ph && OFF_MOUNTS[ph]) OFF_MOUNTS[id] = OFF_MOUNTS[ph]; }
    if (ICONS[r.id]) EXTRA_ICONS[id] = Object.assign(() => ICONS[r.id], { baked: true }); // (the baked icon of the Normal grade: icons/<batch>.js, rendered from this same model; baked: weapons.js iconFor gives it at once, oldicons 19.11)
    resolve(id); n++;
  }
  return n;
}

export function installWeapons200(g, { ui } = {}) {
  const n = registerWeapons200();
  const hands = installHands(g), play = installPlay(g, { ui, hands }), sources = installSources(g);
  // the item card's hands lines (ui.js UI_HANDS): its own rule, met or not, and a quiver's count
  UI_HANDS.lines = (e, level) => {
    if (!isW(e?.id)) return null;
    const out = handsLines(e, level, g.jobs?.active || '', g.jobs?.path || null) || [];
    if (catOf(e.id) === 'arrows') { const n = play.count(g.hero, e.id); out.push({ t: { he: `חצים: ${n} מתוך ${RULES.ARROW.stack}. חץ לכל ירייה.`, en: `Arrows: ${n} of ${RULES.ARROW.stack}. One a shot.`, es: `Flechas: ${n} de ${RULES.ARROW.stack}. Una por disparo.` }, cls: n > 0 ? 'ok' : 'warn' }); }
    return out.length ? out : null;
  };
  const api = {
    rows: ROWS, byId: BY_ID, rules: RULES, atlas: ATLAS, batches: batches(ROWS), registered: n, hands, play, sources,
    baseOf: (wpn) => BY_ID.get(wpn)?.base || null,
    idOf: (catalogId) => BY_BASE.get(parseId(catalogId)?.base)?.id || null,
    // a dev start only (no character on a server: the server would not know these items): put one in her satchel
    grant(wpn, lvl, grade = 0) {
      if (g.onlineChar?.id) return null;
      const r = BY_ID.get(wpn), H = g.hero; if (!r || !H) return null;
      const id = makeId(r.base, lvl ?? r.lvl, grade); resolve(id);
      if (r.cat === 'arrows') { play.seat(H); H.w200arrows[r.base] = RULES.ARROW.stack; } // (a dev stack: the real sources are Roy's call)
      return (RULES.OFF_CATS.has(r.cat) ? H.addGear(id) : H.addWeapon(id)) ? id : null;
    },
  };
  // wsys item 4 (rules.js BASIC_SPELL): the wizard's basic spell (online/jobs/mage.js fireBasic -> g.hitEnemy with basicMg), her
  // "normal attack", x its tier's factor while she holds one of the 200 (a wand or a staff); every other blow as it was
  const hit0 = g.hitEnemy;
  if (hit0 && !hit0.w200) g.hitEnemy = Object.assign(function (e, mul, heavy, from, extra = {}) {
    if (extra?.basicMg && isW(g.hero?.weapon)) mul *= RULES.basicSpellK(g.jobs?.tier || 1);
    return hit0.call(this, e, mul, heavy, from, extra);
  }, { w200: true });
  // Roy 16.11 18:27 (rules.js ARCHER_BOSS): the archer's 200 bow / crossbow against a boss or an elite: every blow of hers (basic or
  // skill) x the factor of her level, through the items' per-target step (passives.js pre: every blow, every line); trash as before
  const pre0 = ItemRuntime.prototype.pre;
  if (!pre0.w200) ItemRuntime.prototype.pre = Object.assign(function (e, info) {
    const P = pre0.call(this, e, info), H = this.g?.hero, cat = H && isW(H.weapon) ? BY_BASE.get(parseId(H.weapon)?.base)?.cat : null;
    return (cat === 'bow' || cat === 'crossbow') && RULES.isBossFoe(e) ? { ...P, mul: P.mul * RULES.archerBossK(H.level) } : P;
  }, { w200: true });
  g.weapons200 = api;
  return api;
}
