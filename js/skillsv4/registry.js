// SKILLS V4, batch 0: the authored v4 skills made real in the game's own tables (ONLINE ONLY, only with the switch on: online.js
// calls installRegistry once). For each authored entry (skills/index.js AUTHORED), as jobt1.js does for its new skills:
//   SKILLS[id]      a catalog-style record (skillcat.js toSkill): name from the manifest (he / en / es), the pose, mana and
//                   cooldown by the rules (skillrules.js), `v4` = the manifest record. A cooldown decisions.js fixes (Salmon Toss
//                   4 s, the pure moves 4 s) is read as it is: an own getter, so skillrules.js's attack / move rule leaves it
//   the cast table  skills.js addCast -> skillpacks castCatalog -> the entry's run(c) (PACKS[id])
//   the sounds      audio.js addSfx
//   the pose's way  posevar.js POSE_VAR[id] = e.pv (a skill sharing a pose with another plays it its own way)
//   the icon        EXTRA_ICONS[id] for ALL 193 (the authored and the "soon" ones alike): its cell cut from the one sheet
//                   (icons.js), so the bar, the skill window, the shop and the tooltips all show the sheet (weapons.js iconFor)
// refresh(g): the numbers by her level and job (jobt1data.js, the job tables' rule): k = tierK(level, tier) x JOB_MUL[job] x
// curve.js v4K(job, level, tier, path, calling) (the level curve, coordinator 16.11), held under curve.js pctK (Roy 21.11: one cast
// <= 95% of an on-level monster's HP, a signature / ultimate <= 110%), and crowdK (the role rule: a cast's damage on
// every foe after the first it strikes, skillcore.js),
// mana = manaFor(cost, level, tier) (an ultimate: a flat 250); Salmon Toss (no job) counts as job 1 of her active job.
import { SKILLS, EXTRA_ICONS } from '../weapons.js';
import { toSkill } from '../skillcat.js';
import { budgetOf } from '../skillcat.js';
import { PACKS, castCatalog } from '../skillpacks/index.js';
import { addCast } from '../skills.js';
import { POSE_VAR } from '../posevar.js';
import { addSfx, SFX_NAMES } from '../audio.js';
import { tierK, manaFor, JOB_MUL_BASE as JOB_MUL } from '../online/jobt1data.js'; // (the written values: mage.js turns JOB_MUL.mage for the old tables)
import { v4K, crowdK, pctK, v4DmgMul } from './curve.js';
import { SKILLS_V4, BY_ID } from './index.js';
import { FIXED_CD, PURE_MOBILITY, MOBILITY_CD } from './decisions.js';
import { AUTHORED } from './skills/index.js';
import { RW, REWORK_ON, CD_FIXED } from './rework.js';
import { RRW, ROG_ON, ROG_CD_FIXED } from './rework_rog.js';
import { WRW, WIZ_ON, WIZ_CD_FIXED } from './rework_wiz.js';
import { castPct } from './curve.js';
import { loadSheet, drawIcon } from './icons.js';
import { SHEET } from './atlasmeta.js';
import { dress } from './vfx.js';

const SRC = { he: 'נלמד אצל מאמן המקצוע', en: "Taught by the job's trainer", es: 'Lo enseña el instructor de la clase' };
export const fixedCd = (id) => FIXED_CD[id] ?? (REWORK_ON ? CD_FIXED[id] : undefined) ?? (ROG_ON ? ROG_CD_FIXED[id] : undefined) ?? (WIZ_ON ? WIZ_CD_FIXED[id] : undefined) ?? (PURE_MOBILITY.includes(id) ? MOBILITY_CD : null); // (CD_FIXED: Roy 25.11's own cooldowns, rework.js)

// the entry as the combat core reads it (skillcat.js's fields) at level L of job `job` (calling: her wizard calling, curve.js CALLING_K)
export function entryOf(id, L = 1, job = null, calling = null) {
  const r = BY_ID.get(id), a = AUTHORED[id]; if (!r || !a) return null;
  const tier = Math.max(1, r.tier), d = a.e, j = r.job || job;
  const e = { ...d, id, lvl: r.lvl, name: r.name, desc: d.desc, budget: d.budget ?? +budgetOf(d).toFixed(3), slot: r.cat === 'ULTIMATE' ? 'ult' : 'job', seg: 0,
    k: 0, crowdK: crowdK(j, Math.max(L, r.lvl)), ready: true, node: { req: [] }, vfx: 'vfx_' + id, sfx: 'sfx_' + id, icon: 'icon_' + id };
  // Roy 21.11: the curve's k, put on the damage target and cap (curve.js pctK: one factor a job and level puts her regular skill
  // on 95% of an on-level foe's HP; no regular skill above 95%, no signature / ultimate one above 110%)
  e.k = pctK(tierK(Math.max(L, r.lvl), tier) * (JOB_MUL[j] || 1) * v4K(j, Math.max(L, r.lvl), tier, r.path, calling), e.budget, v4DmgMul(r, d), j, L, r, calling);
  // Roy 25.11 (rework.js pct, Dominion of Flying Blades): one cast takes that share of an on-level standard monster's HP at the
  // reference, by the same scaling (never more than its cap above)
  { const w = REWORK_ON ? RW.get(id) : null; if (w?.pct) { const one = castPct(1, e.budget, v4DmgMul(r, d), j, Math.max(L, r.lvl)); if (one > 0) e.k = Math.min(e.k, w.pct / one); } }
  e.mana = r.cat === 'ULTIMATE' ? 250 : r.passive ? 0 : manaFor(d.cost || 0, Math.max(L, r.lvl), tier);
  e.cdS = fixedCd(id) ?? (d.cd || .01);
  if (r.cat === 'ULTIMATE') e.ult = tier;
  return e;
}

let done = null;
export function installRegistry(g) {
  if (done) return done;
  // ---- the icons of all 193, from the decoded sheet (a canvas; weapons.js encodes it once, off the main thread)
  const iconCanvas = (id) => { const c = document.createElement('canvas'); c.width = c.height = SHEET.cell; drawIcon(c.getContext('2d'), id, 0, 0, SHEET.cell); return c; };
  for (const r of SKILLS_V4) EXTRA_ICONS[r.id] = () => iconCanvas(r.id);
  // ---- the authored skills
  for (const id of Object.keys(AUTHORED)) {
    const r = BY_ID.get(id), a = AUTHORED[id]; if (!r || !a.run) continue;
    const e = entryOf(id, g.hero?.level || 1, g.jobs?.active || null, g.jobs?.path || null), s = toSkill(e);
    Object.assign(s, { anim: a.e.anim || s.anim, source: SRC, unlock: r.lvl, tags: a.e.tags || [], v4: r });
    if (r.cat === 'ULTIMATE') { s.ult = true; s.ultTier = r.tier; }
    if (a.e.fx2d !== undefined) s.fx2d = a.e.fx2d; // (fx2d.js's 2D layer on her cast: 'full' by default, 'flare', false)
    if (a.e.heal) s.heal = true; // (skillrules.js: a heal with no damage keeps its cooldown, a blessing's rule)
    if (r.cat === 'MOBILITY' && !(a.e.hits || []).length) s.mobility = true; // (a move that also strikes is an attack: Recoil Strike)
    if (r.passive) { s.passive = true; s.noBar = true; } // (Roy 25.11: a passive is never cast and never sits on the bar: online.js)
    if (r.rework) s.wa = RW.get(id);
    if (r.rework && r.job === 'rogue') s.rog = RRW.get(id); // (Roy 26.11, rework_rog.js)
    if (r.rework && r.job === 'mage') s.wiz = WRW.get(id); // (Roy 27.11, rework_wiz.js)
    const cd = fixedCd(id);
    if (cd != null) Object.defineProperty(s, 'cd', { get: () => cd, set() { /* fixed by decisions.js */ }, enumerable: true, configurable: true });
    else s.cd = a.e.cd || 0;
    SKILLS[id] = s; // (weapons.js's table applies skillrules.js: mana x.5, an attack's cooldown 0 and damage x.8, a blessing's cd x.8)
    PACKS[id] = { run: (c) => a.run(dress(c)) }; // (dress: the old skills' language on its kit view, vfx.js, v4look A4 / A5)
    if (a.e.pv) POSE_VAR[id] = a.e.pv; // (e.pv: its own way of playing a shared pose, posevar.js / models.js poseVar; sent to the others as 'pose~pv')
    if (r.passive) { addCast(id, () => null); continue; }
    addCast(id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    for (const [n, def] of Object.entries(a.sfx || {})) { addSfx(n, def); if (!SFX_NAMES.includes(n)) SFX_NAMES.push(n); }
  }
  // ---- the numbers by her level and job, as she plays (a cheap key: only a change recomputes)
  let key = '';
  const refresh = (force = false) => {
    const H = g.hero; if (!H) return;
    const L0 = H.level || 1, job = g.jobs?.active || null, calling = g.jobs?.path || null, k2 = L0 + '|' + job + '|' + calling;
    if (k2 === key && !force) return; key = k2;
    for (const id of Object.keys(AUTHORED)) {
      const s = SKILLS[id]; if (!s?.v4) continue;
      const e = entryOf(id, L0, job, calling), c = s.cat;
      c.k = e.k; c.crowdK = e.crowdK; c.mana = e.mana; s.mana = e.mana; s.tier = e.k; s.power = +((c.hits?.[0]?.beu || 0) * e.k).toFixed(3);
    }
  };
  refresh(true);
  done = { refresh, authored: Object.keys(AUTHORED), ready: loadSheet() };
  return done;
}
