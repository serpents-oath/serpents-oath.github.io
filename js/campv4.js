// Roy 27.11 (item 10, CAMPAIGN ONLY): the campaign's skills are the v4 skills of campv4data.js (mainly the warrior's, a few of the
// wizard's damage calling). main.js imports this file only in the campaign (never online) and calls installCampV4(g) before the
// hero is made from her save, so her old skills turn into their successors as she loads (rpg.js, campv4data.js campOld).
// What it does, once:
//   SKILLS        each roster skill as a campaign record: the v4 skill's own cast (skillsv4/skills/wa_war.js, wiz.js: its look,
//                 sounds and pose), its numbers by the CAMPAIGN's rule for the Path of Ascent (skillcat.js tierK / manaFor at its
//                 campaign level), its icon from the v4 sheets. Roy 05.12: no level lock; it belongs to a CHAPTER (campv4data.js
//                 ch, s.campCh): a gift is hers to use the moment the story or a quest gives it, a lesson the temples sell from its
//                 chapter on (s.unlock = campttk.js chGate(ch): "Unlocks after chapter N"); an old save's skills stay usable
//   the cast      skills.js addCast -> skillpacks castCatalog -> the v4 entry's run (as skillsv4/registry.js does online)
//   the quests    a quest that gave an old skill or ultimate gives its successor (QUESTS rewards, this page only)
//   Athena's gift the first gift is Bronze Aegis (story.js FIRST_GIFT reads firstGift)
//   installWA     the warrior's runtime (its persistent effects, Brothers of the Phalanx's warriors); it has no server here, so its
//                 server state stays empty (it asks only when g.S().call exists, which the campaign never has)
// Online is untouched: online.js / registry.js do their own install; nothing here runs there.
import { SKILLS, EXTRA_ICONS } from './weapons.js';
import { toSkill, tierK, manaFor, budgetOf } from './skillcat.js';
import { PACKS, castCatalog } from './skillpacks/index.js';
import { addCast } from './skills.js';
import { POSE_VAR } from './posevar.js';
import { addSfx, SFX_NAMES } from './audio.js';
import { QUESTS } from './quests.js';
import { chGate } from './campttk.js'; // Roy 05.12: the campaign's skills open by chapter (no levels in the campaign)
import { BY_ID } from './skillsv4/index.js';
import WA_WAR from './skillsv4/skills/wa_war.js';
import WIZ from './skillsv4/skills/wiz.js';
import { dress } from './skillsv4/vfx.js';
import { loadSheet, drawIcon } from './skillsv4/icons.js';
import { SHEET } from './skillsv4/atlasmeta.js';
import { fixedCd } from './skillsv4/registry.js';
import { RW } from './skillsv4/rework.js';
import { WRW } from './skillsv4/rework_wiz.js';
import { installWA } from './skillsv4/wa/runtime.js';
import { ROSTER, campOld } from './campv4data.js';

const SRC_GIFT = { he: 'מתנה בסיפור או במשימה', en: 'A gift of the story or a quest', es: 'Un regalo de la historia o de una misión' };
const SRC_TEMPLE = { he: 'נלמד במקדש', en: 'Taught at a temple', es: 'Se enseña en un templo' };
const AUTH = { ...WA_WAR, ...WIZ };

let done = false;
export async function installCampV4(g) {
  if (done) return; done = true;
  try { await loadSheet(); } catch { /* the icons fall back to the game's placeholder */ }
  const iconCanvas = (id) => { const c = document.createElement('canvas'); c.width = c.height = SHEET.cell; drawIcon(c.getContext('2d'), id, 0, 0, SHEET.cell); return c; };
  for (const R0 of ROSTER) {
    const id = R0.id, r = BY_ID.get(id), a = AUTH[id]; if (!r || !a?.run) { console.warn('campv4: no v4 skill', id); continue; }
    const d = a.e, ult = r.cat === 'ULTIMATE';
    // the entry as the campaign's Path of Ascent writes one (skillcat.js): k and mana by its campaign level, a v4 ultimate's own cooldown
    const e = { ...d, id, lvl: R0.lvl, name: r.name, desc: d.desc, budget: d.budget ?? +budgetOf(d).toFixed(3), slot: ult ? 'ult' : 'job', seg: 0, crowdK: 1,
      ready: true, node: { req: [] }, vfx: 'vfx_' + id, sfx: 'sfx_' + id, icon: 'icon_' + id }; // (Roy 05.12: no lockLvl: a campaign skill she owns is never level-locked; its numbers stay by R0.lvl)
    e.k = tierK(R0.lvl); e.mana = r.passive ? 0 : manaFor(e); e.cdS = fixedCd(id) ?? (d.cd || .01);
    if (ult) e.ult = Math.max(1, r.tier);
    const s = toSkill(e);
    Object.assign(s, { anim: d.anim || s.anim, source: R0.gift ? SRC_GIFT : SRC_TEMPLE, unlock: chGate(R0.ch), campCh: R0.ch, priceLvl: R0.lvl, tags: d.tags || [], v4: r, campV4: true, gift: R0.gift }); // (catalog stays true, as registry.js leaves it online: the core's lock and interrupt rules, skills.js)
    delete s.unlockWas;
    if (ult) { s.ult = true; s.ultTier = r.tier; s.rank = +(R0.lvl / 10).toFixed(1); }
    if (d.fx2d !== undefined) s.fx2d = d.fx2d;
    if (d.heal) s.heal = true;
    if (r.cat === 'MOBILITY' && !(d.hits || []).length) s.mobility = true;
    if (r.rework) s.wa = RW.get(id); // (as registry.js: the icon's frame class reads it)
    if (r.rework && r.job === 'mage') s.wiz = WRW.get(id);
    const cd = fixedCd(id);
    if (cd != null) Object.defineProperty(s, 'cd', { get: () => cd, set() { /* fixed */ }, enumerable: true, configurable: true });
    else s.cd = d.cd || 0;
    SKILLS[id] = s;
    EXTRA_ICONS[id] = () => iconCanvas(id);
    PACKS[id] = { run: (c) => a.run(dress(c)) };
    if (d.pv) POSE_VAR[id] = d.pv;
    addCast(id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    for (const [n, def] of Object.entries(a.sfx || {})) { addSfx(n, def); if (!SFX_NAMES.includes(n)) SFX_NAMES.push(n); }
  }
  // the quests' rewards: the successor of the old skill / ultimate (this page's copy of the table only)
  for (const q of QUESTS) { const R = q.reward; if (!R) continue; if (R.skill) R.skill = campOld(R.skill); if (R.ult) R.ult = campOld(R.ult); }
  // Athena's first gift (story.js FIRST_GIFT): Bronze Aegis in Skin of Stone's place
  for (const s of Object.values(SKILLS)) if (s.firstGift && !s.campV4) s.firstGift = false;
  if (SKILLS['SKL-005']) SKILLS['SKL-005'].firstGift = true;
  installWA(g, {});
}
