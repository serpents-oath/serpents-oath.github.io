// Round 33 (Roy's spec §18, §19, §21, §23): the skill trees, the one weapon-adaptation layer every skill goes through, the
// weapon-dependent skill icons and each skill's damage profile. Data and pure logic only (the skill window that draws the
// trees lives in ui.js; castSkill in skills.js asks adaptFor() here).
//
//  * BRANCHES / NODES: every skill of SKILLS sits on exactly one node of one branch: Physical Combat, Mobility, Area Damage,
//    and Divine Gifts (the blessings, heals and wards that are neither a blow, a move nor an area: rather than orphan them or
//    force them into a combat branch, they get a fourth, small branch of their own). The skills V starts with (Charge, bought in
//    the village; Skin of Stone, Athena's gift; Cyclone of Ares, Philon's; Atropos' Edge) are roots. Ultimates close a branch.
//    `req` are the tree's prerequisites: the path drawn between the nodes. The game's own unlock model is unchanged: a skill is
//    learnt from its teacher (a temple priest, a quest, the story) once V has its level; the tree shows the path and the level.
//  * WEAPON_ADAPT: one table, one entry per weapon category. A skill no longer names a weapon it needs (the old `needs` field
//    becomes `affinity`, a hint shown in the tree); the weapon in hand decides the pose style, reach, trail and icon.
//  * skillIconFor(id, cat): a skill whose icon shows a weapon is redrawn around the weapon in her hand (cached per skill and
//    category); its own painted icon stays for its native weapon. A skill with no weapon in its icon keeps its icon.
//  * damageProfile(s): hitCount, damagePerHit, tickInterval, duration, totalDamage (in units of the weapon's skill base,
//    rpg.js skillBase), so a multi-hit skill's budget is explicit and testable.
import { SKILLS, skillTile, Px as FinePx, SKILL_PX, buffBadge } from './weapons.js';
import { CATALOG, CAT, PATH_BRANCH, validateCatalog, catDual } from './skillcat.js';

const L = (he, en) => ({ he, en });

// ------------------------------------------------------------------------------------------------ branches and nodes
export const BRANCHES = [
  { id: 'physical', name: L('לחימה פיזית', 'Physical Combat'), color: '#e8a050', icon: 'sword', blurb: L('מכות ישירות בנשק: דקירות, מכות כבדות, צירופים ומכות גמר.', 'Direct weapon combat: thrusts, heavy blows, combos and finishers.') },
  { id: 'mobility', name: L('תנועה', 'Mobility'), color: '#7fd8ff', icon: 'chevrons', blurb: L('זינוקים, התחמקויות, הסתערויות וקפיצות: להיות במקום הנכון.', 'Dashes, evasions, charges and leaps: be where you need to be.') },
  { id: 'area', name: L('נזק אזורי', 'Area Damage'), color: '#ff7a4a', icon: 'bolt', blurb: L('מכות שפוגעות בהרבה אויבים או שולטות בשטח.', 'Attacks that hit many foes or control the ground.') },
  { id: 'support', name: L('מתנות האלים', 'Divine Gifts'), color: '#8ee08a', icon: 'star', blurb: L('ברכות, ריפוי והגנות: כל מה שאינו מכה, צעד או אזור.', 'Blessings, healing and wards: everything that is not a blow, a move or an area.') },
  PATH_BRANCH, // v31: the Path of Ascent, 96 skills in twelve segments, each closed by an ultimate (skillcat.js)
];
// [id, branch, col, row, req[]]: col/row place the node on its branch's grid (row 0 at the top); ultimates go on the branch's last row
const N = (id, branch, col, row, req = [], o = {}) => ({ id, branch, col, row, req, ...o });
export const NODES = [
  // ---- Physical Combat: three lanes out of Charge (reach, heavy, combo) and Hera's Blessing at the end
  N('charge', 'physical', 1, 0, [], { start: true }),
  N('pierce', 'physical', 0, 1, ['charge']), N('riposte', 'physical', 0, 2, ['pierce']), N('crescent', 'physical', 0, 3, ['riposte']),
  N('phalanx', 'physical', 0, 4, ['crescent']), N('titanedge', 'physical', 0, 5, ['phalanx']),
  N('quake', 'physical', 1, 2, ['charge']), N('athena', 'physical', 1, 4, ['quake']), N('colossus', 'physical', 1, 5, ['athena']),
  N('fangs', 'physical', 2, 1, ['charge']), N('flurry', 'physical', 2, 2, ['fangs']), N('chain', 'physical', 2, 3, ['flurry']), N('thousand', 'physical', 2, 4, ['chain']),
  N('hera', 'physical', 1, 6, ['athena']),
  // ---- Mobility: out of Hermes' Stride; the Serpent's Oath (a leap to the sky and a crash back) at the end
  N('dash', 'mobility', 1, 0, [], { start: true }),
  N('shuttle', 'mobility', 0, 1, ['dash']), N('impale', 'mobility', 0, 2, ['shuttle']), N('myrmidons', 'mobility', 0, 4, ['impale']),
  N('leap', 'mobility', 1, 2, ['dash']), N('blink', 'mobility', 1, 3, ['leap']), N('bound', 'mobility', 2, 4, ['blink']),
  N('zephyr', 'mobility', 2, 1, ['dash']), N('veil', 'mobility', 2, 2, ['zephyr']),
  N('oath', 'mobility', 1, 6, ['blink']),
  // ---- Area Damage: sweeps, poison, fire, sea and storm, ice; the four great ultimates chain at the end
  N('bluearc', 'area', 0, 0, [], { start: true }), N('cleave', 'area', 0, 1, ['bluearc']), N('earthsplit', 'area', 0, 2, ['cleave']),
  N('harvest', 'area', 0, 3, ['earthsplit']), N('storm', 'area', 0, 4, ['harvest']),
  N('whirl', 'area', 2, 0, [], { start: true }),
  N('fog', 'area', 1, 1, ['whirl']), N('venom', 'area', 1, 2, ['fog']), N('gaze', 'area', 1, 3, ['venom']), N('venomtrail', 'area', 1, 4, ['gaze']), N('hydra', 'area', 1, 5, ['venomtrail']),
  N('fireball', 'area', 2, 1, ['whirl']), N('meteor', 'area', 2, 2, ['fireball']), N('chimaera', 'area', 2, 3, ['meteor']),
  N('wave', 'area', 3, 2, ['fireball']), N('spearrain', 'area', 3, 3, ['wave']), N('thunder', 'area', 3, 4, ['spearrain']),
  N('hellfire', 'area', 4, 1, ['whirl']), N('blizzard', 'area', 4, 2, ['hellfire']), N('iceprison', 'area', 4, 3, ['blizzard']), N('kronos', 'area', 4, 4, ['iceprison']),
  N('zeus', 'area', 1, 6, ['thunder']), N('inferno', 'area', 2, 6, ['zeus']), N('gaia', 'area', 3, 6, ['inferno']), N('void', 'area', 4, 6, ['gaia']),
  // ---- Divine Gifts: blessings out of Atropos' Edge and Skin of Stone; RISE (the dead fight for her) at the end
  N('fate', 'support', 0, 0, [], { start: true }), N('warcry', 'support', 0, 1, ['fate']), N('keres', 'support', 0, 2, ['warcry']), N('phoenix', 'support', 0, 3, ['keres']),
  N('stoneskin', 'support', 2, 0, [], { start: true }), N('heal', 'support', 2, 1, ['stoneskin']), N('sunshield', 'support', 2, 2, ['heal']), N('prophecy', 'support', 1, 2, ['heal']),
  N('call_mount', 'support', 3, 0, [], { start: true }),
  N('rise', 'support', 1, 4, ['prophecy']),
];
// the level an ultimate is first offered at (its quest's level, quests.js; RISE: the story, after the Underworld; Hera: the temples)
export const ULT_LEVEL = { oath: 14, rise: 18, hera: 24, zeus: 25, inferno: 32, gaia: 45, void: 60 };

// a skill that came after this tree was drawn still gets a node (never orphaned): placed by what it does
function guessBranch(s) {
  if (s.buff || s.heal || s.guard || s.mount || s.switchMain) return 'support';
  if (/dash|charge|throw|slam/.test(s.anim || '') || s.lunge || s.range > 6 && !s.radius) return 'mobility';
  if (s.radius || s.targets || s.cone || s.arc) return 'area';
  return 'physical';
}
let NODE_BY_ID = null, NODE_N = -1;
export function treeNodes() {
  const n0 = Object.keys(SKILLS).length; // a module that adds a skill later (mounts.js: the mount's call) is picked up
  if (NODE_BY_ID && n0 === NODE_N) return NODE_BY_ID;
  NODE_BY_ID = {}; NODE_N = n0;
  for (const n of NODES) if (SKILLS[n.id]) NODE_BY_ID[n.id] = { ...n, ult: !!SKILLS[n.id].ult };
  for (const e of CATALOG) NODE_BY_ID[e.id] = { ...e.node, soon: !SKILLS[e.id] }; // v31: every catalog node, ready or locked ("soon")
  const extraRow = {};
  for (const s of Object.values(SKILLS)) {
    if (NODE_BY_ID[s.id]) continue;
    const b = guessBranch(s), row = (extraRow[b] = (extraRow[b] ?? 7) + 1);
    NODE_BY_ID[s.id] = { id: s.id, branch: b, col: 0, row, req: [], ult: !!s.ult, late: true };
  }
  for (const s of Object.values(SKILLS)) if (!s.dualPattern) s.dualPattern = dualPattern(s); // (a skill added later says it too)
  return NODE_BY_ID;
}
export const nodeOf = (id) => treeNodes()[id] || null;
export const branchNodes = (b) => Object.values(treeNodes()).filter((n) => n.branch === b);
// the player level a skill can first be learnt at
export const skillLevel = (id) => { if (CAT[id]) return CAT[id].lvl; const s = SKILLS[id]; return !s ? 1 : s.ult ? ULT_LEVEL[id] ?? (s.unlock || 1) : s.unlock || 1; };
// every skill on exactly one node; every prerequisite a real node of the same branch, learnt no later than the skill itself
export function validateTree() {
  const bad = [], seen = new Map();
  for (const n of NODES) { if (seen.has(n.id)) bad.push('twice: ' + n.id); seen.set(n.id, n); if (!SKILLS[n.id]) bad.push('no such skill: ' + n.id); }
  for (const id of Object.keys(SKILLS)) if (!seen.has(id) && !CAT[id]) bad.push('orphan: ' + id);
  bad.push(...validateCatalog(Object.keys(SKILLS))); // v31: the Path of Ascent checks itself (ids, levels, prerequisites, no cycle, a path to each ultimate)
  for (const n of NODES) for (const r of n.req) {
    const m = seen.get(r); if (!m) { bad.push(`${n.id} needs unknown ${r}`); continue; }
    if (m.branch !== n.branch) bad.push(`${n.id} needs ${r} from another branch`);
    if (skillLevel(r) > skillLevel(n.id)) bad.push(`${n.id} (lv ${skillLevel(n.id)}) after ${r} (lv ${skillLevel(r)})`);
  }
  for (const b of BRANCHES) { if (b.id === PATH_BRANCH.id) continue; const ns = NODES.filter((n) => n.branch === b.id); if (!ns.some((n) => SKILLS[n.id]?.ult)) bad.push('no ultimate in ' + b.id); }
  return bad;
}
// what a node needs before it can be learnt / used, as the window reports it: 'learned' | 'ready' (level and path reached:
// find its teacher) | 'path' (level reached, a prerequisite not learnt yet) | 'level' (below its level)
export function nodeState(id, hero) {
  const H = hero || {}, known = (H.skills || []).includes(id);
  if (known) return 'learned';
  if (CAT[id] && !SKILLS[id]) return 'soon'; // v31: a catalog skill whose behaviour is still a placeholder: shown, never taught
  if ((H.level || 1) < skillLevel(id)) return 'level';
  const n = nodeOf(id);
  if (n && n.req.some((r) => !(H.skills || []).includes(r))) return 'path';
  return 'ready';
}

// ------------------------------------------------------------------------------------------------ weapon adaptation
// One entry per weapon category (catalog.js WEAPON_TYPES, plus 'bare' for the opening and the towns' sheathed weapons).
//   style: the rig's attack / guard pose family (models.js animateRig st.style)   hands: 1 | 2   dual: a matched pair
//   reach: multiplier on how far she looks for a target when the cast starts (a spear finds a foe further off)
//   timing: the cast's pace relative to a sword (1 = as authored; the multi-hit ticks are spread over the same fraction of the cast)
//   trail / impact: the presentation family the weapon's swings and skill blows use   glyph: the icon drawn in weapon skills
export const WEAPON_ADAPT = {
  sword1: { cat: 'sword1', style: 'blade', hands: 1, reach: 1, timing: 1, trail: 'slash', impact: 'cut', glyph: 'sword', origin: 'handR', name: L('חרב ביד אחת', 'One-handed sword') },
  axe1: { cat: 'axe1', style: 'blade', hands: 1, reach: .95, timing: 1, trail: 'chop', impact: 'cleave', glyph: 'axe', origin: 'handR', name: L('גרזן ביד אחת', 'One-handed axe') },
  sword2: { cat: 'sword2', style: 'twohand', hands: 2, reach: 1.15, timing: 1, trail: 'heavy', impact: 'cut', glyph: 'sword', origin: 'handR', name: L('חרב דו־ידנית', 'Two-handed sword') },
  axe2: { cat: 'axe2', style: 'twohand', hands: 2, reach: 1.1, timing: 1, trail: 'heavy', impact: 'crush', glyph: 'axe', origin: 'handR', name: L('גרזן דו־ידני', 'Two-handed axe') },
  spear2: { cat: 'spear2', style: 'polearm', hands: 2, reach: 1.3, timing: 1, trail: 'thrust', impact: 'pierce', glyph: 'spear', origin: 'handR', name: L('חנית דו־ידנית', 'Two-handed spear') },
  dualSword: { cat: 'dualSword', style: 'dual', hands: 2, dual: true, reach: .95, timing: 1, trail: 'twin', impact: 'cut', glyph: 'dsword', origin: 'both', name: L('זוג חרבות', 'Dual swords') },
  dualAxe: { cat: 'dualAxe', style: 'dual', hands: 2, dual: true, reach: .95, timing: 1, trail: 'twin', impact: 'cleave', glyph: 'daxe', origin: 'both', name: L('זוג גרזנים', 'Dual axes') },
  bare: { cat: 'bare', style: 'bare', hands: 0, reach: .9, timing: 1, trail: 'none', impact: 'blunt', glyph: null, origin: 'handR', name: L('בלי נשק', 'Unarmed') },
};
const AXEY = /axe|labrys|maul|club|hammer|scythe|warbringer|sickle/;
// the category of the weapon in her hand: the catalog's weaponType when the catalog knows it, else read off the weapon's style
export function weaponCat(hero, info) {
  const w = hero?.W; if (!w) return 'bare';
  const wt = info?.(hero.weapon)?.weaponType;
  if (wt && WEAPON_ADAPT[wt] && wt !== 'shield') return wt;
  const k = String(w.baseId || w.base || w.model || w.id || ''), axe = AXEY.test(k);
  if (w.style === 'dual') return axe ? 'dualAxe' : 'dualSword';
  if (w.style === 'twohand') return axe ? 'axe2' : 'sword2';
  if (w.style === 'polearm' || w.style === 'spear') return 'spear2';
  return axe ? 'axe1' : 'sword1';
}
// the old weapon requirement of a skill, kept as an affinity (shown in the tree; it no longer refuses a cast)
const AFFINITY = { shield: ['sword1', 'axe1'], twohand: ['sword2', 'axe2', 'spear2'], dual: ['dualSword', 'dualAxe'], light: ['sword1', 'axe1', 'spear2', 'dualSword', 'dualAxe'], sword: ['sword1'], reach: ['spear2'] };
export const AFFINITY_TEXT = {
  shield: L('נבנה למגן', 'Built for a shield'), twohand: L('נבנה לנשק דו־ידני', 'Built for two-handed weapons'), dual: L('נבנה לזוג להבים', 'Built for a pair of blades'),
  light: L('נבנה לנשק קל', 'Built for light weapons'), sword: L('נבנה לחרב ומגן', 'Built for sword and shield'), reach: L('נבנה לחנית', 'Built for a spear'),
};
export const affinityFits = (s, cat) => !s?.affinity || (AFFINITY[s.affinity] || []).includes(cat);
// strip the "Needs ..." sentence the old descriptions end with (the skill works with any weapon now)
const NEEDS_EN = /\s*(?:Needs|Requires) (?:a |an )?(?:shield|two-handed weapon|pair of blades|light weapon|sword and shield|spear or (?:a )?polearm)[^.]*\.\s*/gi;
const NEEDS_HE = /\s*דורש [^.]*\.\s*/g;
let ADAPTED = false;
// once, at load (skills.js): every skill works with every weapon. The weapon requirement moves to `affinity`.
export function adaptAllSkills() {
  if (ADAPTED) return; ADAPTED = true;
  for (const s of Object.values(SKILLS)) {
    s.dualPattern = dualPattern(s); // (dual-wield addendum §6: every skill says how a pair strikes it)
    if (!s.needs) continue;
    s.affinity = s.needs; s.needs = null;
    if (s.desc) s.desc = { ...s.desc, en: String(s.desc.en || '').replace(NEEDS_EN, ' ').trim(), he: String(s.desc.he || '').replace(NEEDS_HE, ' ').trim() };
  }
}
// what castSkill reads for the weapon in hand
export function adaptFor(hero, info) { return WEAPON_ADAPT[weaponCat(hero, info)] || WEAPON_ADAPT.sword1; }

// ------------------------------------------------------------------------------------------------ a pair of blades (addendum §6)
// How a matched pair strikes each skill, explicitly, so two visible blades never mean two hits:
//   'one'   one registered hit (one blade leads; the other follows through for the look only)
//   'alt'   the skill's own hits, dealt right and left in turn (same count, same per-hit and total damage)
//   'multi' the skill's own registered hits (ticks, waves), exactly as with any weapon
//   'none'  not a weapon blow (a spell, a buff, a move): the pair changes nothing
// The cast code deals the skill's hits once each whatever is in hand; this only names which hand shows each one.
const DUAL_OVERRIDE = { fangs: 'alt', flurry: 'alt', thousand: 'alt', whirl: 'alt', harvest: 'alt', riposte: 'one', crescent: 'one' };
export function dualPattern(s) {
  if (!s) return 'none';
  if (DUAL_OVERRIDE[s.id]) return DUAL_OVERRIDE[s.id];
  if (s.catalog) return catDual(s.cat);
  const P = damageProfile(s), n = nodeOf(s.id), weaponBound = !!WEAPON_ICONS[s.id] || n?.branch === 'physical' || n?.branch === 'mobility';
  if (!P || P.kind === 'utility' || !weaponBound) return 'none';
  if (P.kind === 'multi') return 'alt';
  if (P.kind === 'ticks' || P.kind === 'waves') return 'multi';
  return 'one';
}
// which hand shows hit number i of a skill with a pair ('R' | 'L'), for the rig and the trails; null when the pair changes nothing
export function dualHand(s, i = 0) { const p = s?.dualPattern || dualPattern(s); return p === 'alt' ? (i % 2 ? 'L' : 'R') : p === 'one' ? 'R' : null; }

// ------------------------------------------------------------------------------------------------ damage profile (§23)
// Every number in units of the weapon's skill base (rpg.js skillBase x level power); `perTarget` is what one foe in the area takes.
// The cast code is the authority (skills.js / skillbook.js); this is its declared budget, checked by the r33 skill test.
const LAST_HIT = { whirl: 1.3, flurry: 1.5 }; // the closing blow of a combo (skills.js: whirl x1.3, flurry x1.5)
export function damageProfile(s) {
  if (!s) return null;
  if (s.prof) return s.prof; // v31: a catalog skill declares its own (skillcat.js catProfile: kind 'phased' or 'utility')
  const P = +s.power || 0;
  if (s.hits) { const last = LAST_HIT[s.id] || 1; return { kind: 'multi', hitCount: s.hits, damagePerHit: P, maxHit: +(P * last).toFixed(3), tickInterval: +(s.dur / (s.hits + 1)).toFixed(3), duration: s.dur, totalDamage: +(P * (s.hits - 1 + last)).toFixed(3) }; }
  if (s.tick && s.time && P) { const n = Math.round(s.time / s.tick); return { kind: 'ticks', hitCount: n, damagePerHit: P, maxHit: P, tickInterval: s.tick, duration: s.time, totalDamage: +(P * n).toFixed(3) }; }
  if (s.waves) return { kind: 'waves', hitCount: s.waves + (s.final ? 1 : 0), damagePerHit: P, maxHit: Math.max(P, s.final || 0), tickInterval: null, duration: s.dur, totalDamage: +(P * s.waves + (s.final || 0)).toFixed(3) };
  if (s.burn || s.poison) return { kind: 'dot', hitCount: 1, damagePerHit: P, dot: s.burn || s.poison, duration: s.time || null, totalDamage: P || null };
  if (P) return { kind: 'single', hitCount: 1, damagePerHit: P, tickInterval: null, duration: s.dur, totalDamage: P };
  return { kind: 'utility', hitCount: 0, damagePerHit: 0, totalDamage: 0, duration: s.time || s.dur };
}

// ------------------------------------------------------------------------------------------------ weapon-dependent icons (§19)
// skills whose painted icon shows a weapon: [native glyph, motif, weapon pose]. Any other skill keeps its own icon everywhere.
export const WEAPON_ICONS = {
  whirl: ['sword', 'spin', 'diag'], fate: ['sword', 'thread', 'up'], quake: ['axe', 'slam', 'down'], pierce: ['spear', 'thrust', 'horiz'],
  fangs: ['dsword', 'venom', 'cross'], cleave: ['axe', 'arc', 'diag'], shuttle: ['spear', 'thread2', 'horiz'], riposte: ['sword', 'parry', 'diag'],
  leap: ['sword', 'leap', 'down'], blink: ['sword', 'smoke', 'diag'], crescent: ['sword', 'moon', 'diag'], harvest: ['axe', 'spin', 'diag'],
  spearrain: ['spear', 'rain', 'rain'], myrmidons: ['spear', 'charge', 'horiz'], flurry: ['dsword', 'stabs', 'stabs'],
};
export const iconGlyph = (cat) => (WEAPON_ADAPT[cat] || WEAPON_ADAPT.sword1).glyph;
// does this skill's icon change with the weapon in hand (and with this one, is it not its own painted icon)?
export const iconAdapts = (id, cat) => { const w = WEAPON_ICONS[id], gl = iconGlyph(cat); return !!(w && gl && gl !== w[0]); };

class Px { // a 24 px pixel canvas (as weapons.js draws its skill icons)
  constructor(n = 24) { this.n = n; this.c = document.createElement('canvas'); this.c.width = this.c.height = n; this.x = this.c.getContext('2d', { willReadFrequently: true }); }
  p(x, y, col) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.n || y >= this.n) return; this.x.fillStyle = col; this.x.fillRect(x, y, 1, 1); }
  rect(x, y, w, h, col) { this.x.fillStyle = col; this.x.fillRect(x, y, w, h); }
  line(x0, y0, x1, y1, col, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 + 1; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (w > 1) this.disk(x, y, w / 2 - .01, col); else this.p(x, y, col); } }
  disk(cx, cy, r, col) { for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + .3) this.p(x, y, col); }
  ring(cx, cy, r, col, a0 = 0, a1 = Math.PI * 2, w = 1) { const n = Math.ceil(r * 8 * Math.abs(a1 - a0) / Math.PI) + 2; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; if (w > 1) this.disk(cx + Math.cos(a) * r, cy + Math.sin(a) * r, w / 2 - .01, col); else this.p(cx + Math.cos(a) * r, cy + Math.sin(a) * r, col); } }
  poly(pts, col) { this.x.fillStyle = col; this.x.beginPath(); this.x.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) this.x.lineTo(q[0], q[1]); this.x.closePath(); this.x.fill(); this.hard(); }
  hard() { const img = this.x.getImageData(0, 0, this.n, this.n); for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0; this.x.putImageData(img, 0, 0); }
  outline(rgb = [20, 12, 10]) { // a 1 px dark ink edge round every drawn pixel
    const n = this.n, img = this.x.getImageData(0, 0, n, n), d = img.data, a = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : d[(y * n + x) * 4 + 3]);
    const out = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) out.push([x, y]);
    for (const [x, y] of out) { const i = (y * n + x) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255; }
    this.x.putImageData(img, 0, 0);
  }
}
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); const n = m ? parseInt(m[1], 16) : 0x888888; return [n >> 16, (n >> 8) & 255, n & 255]; };
const shade = (c, k) => '#' + hex(c).map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');
// 4-tone materials, cool shadow / warm light (the r33 look)
const STEEL = ['#4e5368', '#9aa3b8', '#d8dce8', '#ffffff'], WOOD = ['#3a2416', '#6e4428', '#a8703c'], GOLD = ['#7a4e14', '#d9a441', '#ffe08a'];
// a weapon from grip end (x0,y0) to tip (x1,y1)
function weapon(d, kind, x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, px = -uy, py = ux;
  const at = (k, o = 0) => [x0 + ux * len * k + px * o, y0 + uy * len * k + py * o];
  if (kind === 'sword') {
    d.line(...at(0), ...at(.2), WOOD[1], 2); d.disk(...at(0), 1.2, GOLD[1]);
    d.line(...at(.22, -3), ...at(.22, 3), GOLD[1], 2); d.p(...at(.22, -3), GOLD[2]);
    d.poly([at(.26, -1.6), at(.26, 1.6), at(.86, 1.3), at(1, 0), at(.86, -1.3)], STEEL[1]);
    d.line(...at(.28, -.4), ...at(.92, -.2), STEEL[3]); d.line(...at(.28, .9), ...at(.86, .8), STEEL[0]);
  } else if (kind === 'axe') {
    d.line(...at(0), ...at(.95), WOOD[1], 2); d.line(...at(.05, -.5), ...at(.9, -.5), WOOD[2]);
    d.poly([at(.62, 0), at(.56, 4.6), at(.72, 6), at(.9, 5.2), at(.92, 0)], STEEL[1]);
    d.line(...at(.6, 4.8), ...at(.9, 5.4), STEEL[3]); d.line(...at(.64, 1), ...at(.88, 1), STEEL[0]);
    d.poly([at(.7, 0), at(.74, -2.6), at(.82, 0)], STEEL[0]); d.disk(...at(.77, 0), .9, GOLD[1]);
  } else if (kind === 'spear') {
    d.line(...at(0), ...at(.74), WOOD[1], 2); d.line(...at(0, -.5), ...at(.72, -.5), WOOD[2]);
    d.line(...at(.72, -1.2), ...at(.72, 1.2), GOLD[1], 2);
    d.poly([at(.75, 0), at(.84, -2), at(1, 0), at(.84, 2)], STEEL[1]); d.line(...at(.77, 0), ...at(.98, 0), STEEL[3]);
    d.p(...at(0), GOLD[0]);
  }
}
function weaponGlyph(d, glyph, pose, c) {
  const single = glyph === 'dsword' ? 'sword' : glyph === 'daxe' ? 'axe' : glyph;
  const pair = glyph === 'dsword' || glyph === 'daxe';
  const W = (x0, y0, x1, y1) => weapon(d, single, x0, y0, x1, y1);
  if (pose === 'rain') { for (const [x, y, k] of [[6, 2, .7], [12, 0, .85], [18, 3, .7]]) W(x, y, x, y + 16 * k); return; }
  if (pose === 'stabs' || pose === 'cross' || pair) {
    if (pose === 'horiz') { W(3, 10, 21, 10); W(5, 15, 22, 15); return; }
    if (pose === 'down') { W(5, 4, 11, 21); W(19, 4, 13, 21); return; }
    W(4, 20, 20, 4); W(20, 20, 4, 4); return;
  }
  if (pose === 'down') W(16, 2, 9, 21);
  else if (pose === 'up') W(8, 21, 15, 2);
  else if (pose === 'horiz') W(2, 13, 22, 11);
  else W(4, 20, 20, 4);
}
// the effect around the weapon, in the skill's colour
const MOTIF = {
  spin(d, c) { d.ring(12, 12, 9, shade(c, .8), .3, 2.2, 2); d.ring(12, 12, 9, c, 3.4, 5.4, 2); d.ring(12, 12, 6, shade(c, 1.25), 1, 2.6); d.ring(12, 12, 6, shade(c, 1.25), 4.2, 5.8); },
  thread(d, c) { for (let i = 0; i < 6; i++) { const y = 5 + i * 3; d.line(6, y, 18, y - 2, i % 2 ? '#1c1d22' : '#34405e', 1); } for (const [x, y] of [[5, 4], [19, 8], [6, 17]]) { d.p(x, y, '#ffe14a'); d.p(x + 1, y, '#fff6c0'); } },
  slam(d, c) { d.rect(1, 20, 22, 3, '#4a3626'); d.line(11, 20, 7, 23, '#1a120c'); d.line(12, 20, 17, 23, '#1a120c'); d.line(10, 21, 4, 21, '#1a120c'); for (const [x, y] of [[4, 16], [19, 15], [6, 13], [17, 12]]) d.disk(x, y, 1, shade(c, 1)); d.ring(11, 20, 6, c, Math.PI, Math.PI * 2); },
  thrust(d, c) { for (const [y, x0, x1] of [[6, 1, 9], [18, 2, 8], [9, 1, 5], [16, 1, 4]]) d.line(x0, y, x1, y, shade(c, 1.1)); d.disk(21, 12, 2, shade(c, 1.4)); },
  venom(d, c) { for (const [x, y] of [[12, 15], [8, 19], [16, 19], [12, 21]]) { d.disk(x, y, 1.3, '#4fc84a'); d.p(x, y - 1, '#c8ff9a'); } d.ring(12, 12, 10, shade(c, .7), 0, Math.PI * 2); },
  arc(d, c) { d.ring(12, 14, 10, shade(c, .8), Math.PI * 1.05, Math.PI * 1.95, 3); d.ring(12, 14, 10, shade(c, 1.3), Math.PI * 1.15, Math.PI * 1.85); },
  thread2(d, c) { d.line(1, 18, 23, 18, '#ffd24a'); d.line(1, 19, 23, 19, '#a87a2a'); d.poly([[1, 18.5], [4, 16], [4, 21]], '#ffd24a'); d.poly([[23, 18.5], [20, 16], [20, 21]], '#ffd24a'); },
  parry(d, c) { d.disk(9, 13, 7, '#7a5226'); d.disk(9, 13, 5.6, '#c8923a'); d.ring(9, 13, 4, '#7a5226'); d.disk(9, 13, 1.6, '#ffe08a'); for (const [x, y] of [[18, 6], [20, 9], [17, 3]]) d.p(x, y, '#ffffff'); },
  leap(d, c) { for (let i = 0; i <= 7; i++) { const t = i / 7; d.p(2 + t * 9, 18 - Math.sin(t * Math.PI) * 15, shade(c, 1.2)); } d.rect(2, 21, 20, 2, '#4a3626'); for (const x of [5, 9, 15, 19]) d.disk(x, 20, 1.3, '#a89874'); },
  smoke(d, c) { for (const [x, y, r] of [[7, 15, 4], [11, 18, 3.5], [5, 10, 2.8], [15, 17, 2.4]]) d.disk(x, y, r, shade(c, .8)); for (const [x, y, r] of [[7, 14, 2.2], [11, 17, 1.8]]) d.disk(x, y, r, shade(c, 1.2)); },
  moon(d, c) { d.disk(15, 9, 7, '#e8eef8'); const x = d.x; x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(18.5, 6.5, 6, 0, Math.PI * 2); x.fill(); x.restore(); d.hard(); },
  rain(d, c) { d.rect(1, 21, 22, 2, '#3a2a1e'); for (const x of [6, 12, 18]) { d.p(x - 1, 21, shade(c, 1.3)); d.p(x + 1, 21, shade(c, 1.3)); } for (const [x, y] of [[3, 3], [21, 2], [9, 1]]) d.p(x, y, shade(c, 1.4)); },
  charge(d, c) { for (const [x, y] of [[3, 7], [3, 17]]) { d.line(x, y - 3, x + 3, y, shade(c, 1.1)); d.line(x + 3, y, x, y + 3, shade(c, 1.1)); } d.line(1, 4, 6, 4, shade(c, .8)); d.line(1, 20, 6, 20, shade(c, .8)); },
  stabs(d, c) { for (let i = 0; i < 4; i++) { const y = 4 + i * 5; d.line(2, y, 9, y, i % 2 ? '#ffffff' : shade(c, .9)); } },
};
const ICON_PX = 48;
const ICON_CACHE = new Map();
function frame(bg, c, bg0) {
  bg.rect(0, 0, 24, 24, '#0e0a08'); bg.rect(1, 1, 22, 22, '#4a3626');
  bg.rect(1, 1, 22, 1, '#7a5a3e'); bg.rect(1, 1, 1, 22, '#6a4c34'); bg.rect(1, 22, 22, 1, '#2a1c12'); bg.rect(22, 1, 1, 22, '#2a1c12');
  bg.rect(2, 2, 20, 20, '#120c0a'); bg.rect(3, 3, 18, 18, bg0);
  for (let y = 3; y < 21; y++) for (let x = 3; x < 21; x++) {
    const r = Math.hypot(x - 11.5, y - 11.5) / 9, v = (1 - r) * 1.5 + ((x + y * 2) % 4) * .1;
    if (v > 1.05) bg.p(x, y, shade(bg0, 1.25)); else if (v > .6) bg.p(x, y, shade(bg0, 1.1)); else if (r > 1.05) bg.p(x, y, shade(bg0, .7));
  }
}
// the icon of skill `id` for the weapon category `cat` as a data URL, or null when the skill's own icon is the right one
export function skillIconFor(id, cat) {
  if (!iconAdapts(id, cat) || typeof document === 'undefined') return null;
  const glyph = iconGlyph(cat), key = id + '|' + glyph;
  if (ICON_CACHE.has(key)) return ICON_CACHE.get(key);
  let url = null;
  try {
    const s = SKILLS[id], c = s.color || '#d29a3a', bg0 = s.bg || shade(c, .3), [, motif, pose] = WEAPON_ICONS[id];
    const fx = SKILL_PX > 1 ? new FinePx(24, SKILL_PX) : new Px(), fg = SKILL_PX > 1 ? new FinePx(24, SKILL_PX) : new Px(); // (Roy 30.10's icon options: drawn fine, weapons.js Px)
    MOTIF[motif]?.(fx, c);
    weaponGlyph(fg, glyph, pose, c); fg.hard();
    url = buffBadge(skillTile(bg0, [fx.c], fg.c), id).toDataURL('image/png'); // (round 33 GEAR: the same 48 px tile as every skill icon, weapons.js skillTile)
  } catch (e) { console.warn('skillIconFor', id, cat, e); }
  ICON_CACHE.set(key, url);
  return url;
}
// a weapon category's own little picture (the satchel's category chips and slots, the skills window's "in hand"): 24 px, outlined
const GLYPH_CACHE = new Map();
export function catGlyph(cat) {
  if (GLYPH_CACHE.has(cat) || typeof document === 'undefined') return GLYPH_CACHE.get(cat) || null;
  let url = null;
  try {
    const d = new Px();
    if (cat === 'shield') { d.disk(12, 12, 9, '#6a4418'); d.disk(12, 12, 7.6, '#c8923a'); d.ring(12, 12, 5, '#7a5226'); d.disk(12, 12, 2, '#ffe08a'); d.p(9, 8, '#fff6c0'); }
    else { const gl = (WEAPON_ADAPT[cat] || {}).glyph; if (!gl) { GLYPH_CACHE.set(cat, null); return null; } weaponGlyph(d, gl, gl === 'dsword' || gl === 'daxe' ? 'cross' : 'diag'); }
    d.outline(); url = d.c.toDataURL('image/png');
  } catch (e) { console.warn('catGlyph', cat, e); }
  GLYPH_CACHE.set(cat, url);
  return url;
}
