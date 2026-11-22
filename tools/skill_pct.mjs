// Roy 21.11 ("the skills feel too strong: a level-30 character with a level-30 set should take about 95% of the HP of a level-30
// monster with a regular skill; a unique skill that is meant to be especially strong may take 110%, but not more; every job"):
// ONE cast of a damaging skill, single target, against an on-level monster, in % of its max HP. Pure node, a few seconds.
// The reference (stated, not measured in play):
//   her     level L, her job's recommended stats (balance.js recommendedAdd: 75% primary, 17% secondary: StatPower), the job's main
//           weapon of Weapons 200 at item level L (warrior two-handed sword, archer bow (crossbow before 15), rogue dagger, wizard
//           wand; Normal grade, no Fateforge, no off hand) and the armour set of her level (catalog.js SETS: the last set at or under
//           L, its helmet, body, boots and, from 150, wings, at item level L, Normal; the set package of 3-4 pieces counts); no
//           blessing up (her set's plain passive on every blow counts: Argive Bronze's), the roll's middle (x1), no crit, no mark, no conditional arm (armored / bonusDebuffed / a second burst)
//   the foe a normal monster of level L (not elite, not a leader, not a boss), by day, kills 0, a body of REF_HP base hit points
//           (the median spawnable species, js/species/list.js: a medium skirmisher, 26), online x1.5 (online/mobs.js HP_MUL)
//   a cast  the skill's damage budget on one foe (skillcat.js budgetOf: every blow and its damage over time, the arms for other
//           foes left out) x its k (skillsv4/registry.js entryOf) x the attack rule's .8 (skillrules.js dmgMulOf)
// Skills v4 (online, js/skillsv4): the cap (curve.js pctK) holds a regular skill at <= 95% and a signature one (the manifest's
// power 'signature' or 'ultimate', or an ULTIMATE) at <= 110%, after one factor a job and level (SCALE) has put her regular skill
// (the median of her own tier's regular skills) on 95%. It reads js/skillsv4/capdata.js, generated here: UNIT_HP (what one unit,
// k x budget 1, takes off that foe, per job and level) and SCALE. The campaign (js/skillcat.js Path of Ascent, weapons.js / skillbook.js skills): the same reference with
// a set sword (catalog set_<set>_sword1 at L), the level's own power, campaign monsters (x1).
//   node tools/skill_pct.mjs                     the table: per job and level, regular skill % (best, median) and the strongest
//   node tools/skill_pct.mjs --before            the same without the cap (what the game did before 21.11)
//   node tools/skill_pct.mjs --campaign          the campaign's skills against the same target
//   node tools/skill_pct.mjs --write             regenerate js/skillsv4/capdata.js (after a change to the kits, the weapons, the
//                                                sets, the monsters or V4_K); --check fails when it is stale
//   node tools/skill_pct.mjs --md FILE [--levels 10,30,...]   the before / after table as Markdown
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const [W2, D, C, RPG, B, P, I4, S4, CV, T1, SC, SR, WP, ST, SK] = await Promise.all(['js/weapons200/online.js', 'js/weapons200/data.js', 'js/catalog.js', 'js/rpg.js',
  'js/online/balance.js', 'js/pacing.js', 'js/skillsv4/index.js', 'js/skillsv4/skills/index.js', 'js/skillsv4/curve.js', 'js/online/jobt1data.js', 'js/skillcat.js',
  'js/skillrules.js', 'js/weapons.js', 'js/skilltree.js', 'js/skillcap.js'].map(imp));
const RO = await import('./skillsv4_roles.mjs'); // (the role rule's rotation sim: capData brings SCALE down to it)
W2.registerWeapons200();

export const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
export const REF_HP = 26, ONLINE_HP = 1.5;
export const FIRST = 10, LAST = 300;
export const LEVELS = [10, 20, 30, 45, 60, 80, 100, 120, 150, 175, 200, 225, 250, 275, 300];
const MAIN = { warrior: ['two_hand_sword'], archer: ['bow', 'crossbow'], rogue: ['dagger'], mage: ['wand'] };
const CLS = { warrior: 'warrior', archer: 'archer', rogue: 'rogue', mage: 'wizard' };
export const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);

// ---- her: the reference character's gear and one unit of skill damage (rpg.js skillBase x her power)
export function weaponAt(job, L) {
  for (const pc of MAIN[job]) { const r = D.ROWS.find((x) => x.cls === CLS[job] && x.pcat === pc && x.lvl <= L && x.max >= L); if (r) return C.makeId(r.base, L); }
  return null;
}
export const setAt = (L) => C.SETS.filter((s) => s.lvl <= L).at(-1);
export function armourAt(L) {
  const s = setAt(L), gear = {};
  for (const [cat, slot] of [['helmet', 'head'], ['body', 'body'], ['boots', 'feet'], ['wings', 'back']]) { const base = `set_${s.id}_${cat}`; if (C.BASES[base]) gear[slot] = C.makeId(base, L); }
  return gear;
}
export function recommendedAlloc(job, L) { const tot = B.pointsTotal(L), J = B.JOB_STATS[job]; return { [J.primary]: Math.round(tot * .75), [J.secondary]: Math.round(tot * .17) }; }
// job null: the campaign (no stat layer: the level's own power) with a set sword
export function heroAt(job, L) {
  const w = job ? weaponAt(job, L) : C.makeId(`set_${setAt(L).id}_sword1`, L), gear = armourAt(L);
  for (const id of [w, ...Object.values(gear)]) C.resolve(id);
  const alloc = job ? recommendedAlloc(job, L) : null;
  RPG.setStatLayer(job ? () => ({ hp: 0, mp: 0, guard: 0, crit: 0, atkSpeed: 0, speed: 0, power: B.statPower(alloc, job), job }) : null);
  try {
    const H = new RPG.Hero({ level: L, weapon: w, weapons: [w], gear, gearOwned: Object.values(gear) });
    // the set's passive where it is a plain share on every blow (passives.js: Argive Bronze's 'balance'; the others ask for a
    // condition a fresh cast on a full-health foe does not meet: stacks, heavy blows, low health, procs)
    const bal = H.equip.passives.find((x) => C.SET_PASSIVES[x.setId]?.kind === 'balance'), pas = bal ? 1 + C.SET_PASSIVES[bal.setId].v.dmg[bal.stage - 1] : 1;
    return { H, w, gear, alloc, unit: RPG.skillBase(H.W) * H.stats.power * pas, power: H.stats.power, base: RPG.skillBase(H.W), pas };
  }
  finally { RPG.setStatLayer(null); }
}
// ---- the foe: a normal monster of level L (online x1.5)
export const monsterHp = (L, online = true) => Math.round(P.monsterStats({ hp: REF_HP, dmg: 7 }, L).hp) * (online ? ONLINE_HP : 1);
// what one unit (k 1, budget 1, no attack rule) takes off that foe, as a share of its max HP
export const unitHp = (job, L) => heroAt(job, L).unit / monsterHp(L, !!job);

// ---- skills v4: her kit at level L (mage: her calling, 'hecate' the damage one, 'asclepius' the support one)
export function kit(job, L, calling = null) {
  const T = tierAt(L), out = [];
  for (const r of I4.SKILLS_V4) {
    const a = S4.AUTHORED[r.id]; if (!a || r.job !== job || r.tier > T || r.lvl > L) continue;
    if (job === 'mage' && r.path && r.path !== (calling === 'asclepius' ? 'support' : 'damage')) continue;
    const e = a.e, budget = e.budget ?? +SC.budgetOf(e).toFixed(3); if (!(budget > 0)) continue;
    out.push({ id: r.id, name: r.name.en, cat: r.cat, power: r.power, tier: r.tier, budget, sig: CV.isSignature(r), mul: CV.v4DmgMul(r, e), r, e });
  }
  return out;
}
// one cast's % of the foe's HP: raw (k as before 21.11) and capped (curve.js pctK, as the game now plays it)
export function kitPct(job, L, calling = null, { cap = true, u = null } = {}) {
  const uh = u ?? unitHp(job, L);
  return kit(job, L, calling).map((x) => {
    const k0 = T1.tierK(Math.max(L, x.r.lvl), x.r.tier) * (T1.JOB_MUL[job] || 1) * CV.v4K(job, Math.max(L, x.r.lvl), x.r.tier, x.r.path, calling);
    const k = cap ? CV.pctK(k0, x.budget, x.mul, job, L, x.r, calling) : k0;
    return { ...x, k0, k, pct: x.budget * x.mul * k * uh };
  });
}
// the kit's scale at level L: her job's REGULAR skill (the median of the regular skills of her own tier, the ones she plays at that
// level; the whole kit's while her tier has none open yet), the damage calling's for the wizard, onto the target. One factor on the
// whole kit, so every skill keeps its strength against the others (an older tier's skills weaker, the support calling's weaker),
// and the support wizard takes the damage calling's factor
export function scaleAt(job, L, uh = unitHp(job, L)) {
  const k = kitPct(job, L, job === 'mage' ? 'hecate' : null, { cap: false, u: uh }).filter((x) => !x.sig);
  const mine = k.filter((x) => x.tier === tierAt(L)), use = (mine.length ? mine : k).map((x) => x.pct).sort((a, b) => a - b);
  return use.length ? CV.pctCapOf(job, false) / use[Math.floor((use.length - 1) / 2)] : 1;
}

// ---- the campaign: every damaging skill the hero can own (weapons.js SKILLS: the core, the book, the Path of Ascent), its
// damage profile (skilltree.js damageProfile: totalDamage in units of skillBase x power, the .8 attack rule inside)
export function campaignPct(L, { cap = true } = {}) {
  const uh = unitHp(null, L), out = []; SK.pinCapLevel(L); // (the factor is read at the hero's level: here, L)
  try {
    for (const [id, s] of Object.entries(WP.SKILLS)) {
      if (s.v4 || s.job || s.online) continue;
      const keep = Object.getOwnPropertyDescriptor(s, 'dmgCap'), f = SR.capOf(s); if (keep) delete s.dmgCap; // (read as written,
      let p; try { p = ST.damageProfile(s); } finally { if (keep) Object.defineProperty(s, 'dmgCap', keep); } // the factor put on after:
      if (!p || !(p.totalDamage > 0)) continue; // a profile rounds the numbers it reads, the game's blow does not)
      const unlock = s.lockLvl || s.unlock || 1; if (unlock > L) continue;
      // (an old skill's profile reads its numbers through skillrules.js's getters, the .8 inside; a catalog skill's own profile is
      // budget x k: the rule's share is put on here)
      const total = (s.prof ? p.totalDamage * SR.dmgMulOf(s) / f : p.totalDamage) * (cap ? f : 1);
      out.push({ id, name: s.name?.en || id, sig: !!s.ult, unlock, total, pct: total * uh });
    }
  } finally { SK.pinCapLevel(null); }
  return out;
}
// js/skillcap.js (generated), level-aware (Roy 21.11 follow-up: a capped skill lands on its cap at every level): a campaign skill's
// one cast is its total (level-free: damageProfile) x the share of the foe one unit takes at the hero's level (unitHp(null, L)).
// So the file holds that share a level (CAMPAIGN_UNIT, 10 ... 300) and, for each skill that went over its cap (95%; an ultimate
// 110%) at some level, its cap / total; skillcap.js capAt = min(1, that / the level's share): on its cap wherever it was over,
// never raised (the campaign is only brought down)
export const CAMPAIGN_LEVELS = Array.from({ length: 30 }, (_, i) => 10 + 10 * i);
export function campaignCaps() {
  const unit = [], top = {}, tot = {}, sig = {};
  for (let L = FIRST; L <= LAST; L++) { const u = +unitHp(null, L).toPrecision(7); unit.push(u);
    for (const x of campaignPct(L, { cap: false })) { tot[x.id] = x.total; sig[x.id] = x.sig; top[x.id] = Math.max(top[x.id] || 0, x.total * u); } }
  const skills = {};
  for (const id of Object.keys(top).sort()) { const c = sig[id] ? CV.PCT_CAP.signature : CV.PCT_CAP.regular; if (top[id] > c) skills[id] = Math.floor(c / tot[id] * 1e6) / 1e6; }
  return { unit, skills };
}
const fnum = (v) => String(v).replace(/^0\./, '.');
export const campaignFile = ({ unit, skills }) => `// Roy 21.11, the skill damage cap in the CAMPAIGN: GENERATED by tools/skill_pct.mjs --write, do not edit by hand. At the reference
// tools/skill_pct.mjs states (the hero's level, a set sword and her level's armour set at item level L, Normal; a normal monster of
// her level), CAMPAIGN_UNIT is the share of the foe's HP one unit of skill damage takes, a level from CAP_FIRST; CAMPAIGN_CAP holds,
// for each campaign skill whose one cast went over its cap (95%; an ultimate 110%) at some level 10-300, its cap / its total.
// capAt: the factor at the hero's level (follow-up: so it lands on its cap at every level), never above 1. weapons.js puts it on
// the skill (dmgCap) in the campaign only; skillrules.js dmgMulOf reads it with the attack rule's .8. Skills not listed: untouched.
export const CAP_FIRST = ${FIRST};
export const CAMPAIGN_UNIT = [${unit.map(fnum).join(', ')}];
export const CAMPAIGN_CAP = {\n${Object.entries(skills).map(([k, v]) => `  ${/^[a-z_][a-z0-9_]*$/i.test(k) ? k : JSON.stringify(k)}: ${fnum(v)},`).join('\n')}\n};
// the hero's level (main.js window.__g) unless a level is pinned (tools/skill_pct.mjs)
let pinned = null;
export const pinCapLevel = (L) => { pinned = L; };
export const capLevel = () => pinned ?? (globalThis.__g?.hero?.level || CAP_FIRST);
export const capAt = (c, L = capLevel()) => Math.min(1, c / CAMPAIGN_UNIT[Math.min(CAMPAIGN_UNIT.length - 1, Math.max(0, Math.round(L) - CAP_FIRST))]);
`;

// ---- capdata.js (generated)
// Roy 22.11 ("keep roles"): SCALE starts at the target (her regular skill on pctCapOf: 95% for the archer and the rogue, the
// damage wizard .90 of it, the warrior .80) and is then brought DOWN, a level at a time, until the role rule's rotation sim
// (tools/skillsv4_roles.mjs, decisions.js ROLE) holds: archer = rogue (5%) on top against a boss, the damage wizard <= .90 and the
// warrior <= .80 of them, the support wizard (her own row) <= .75 and under the damage wizard. Never raised past the target: the
// cap stays the ceiling. The clear (the archer's and the rogue's <= .75 of the wizard's and the warrior's) is the crowd knob's
// (curvedata.js AOE_K, a cast's damage on every foe after the first: no single target moves), retuned after it on these SCALE rows
const MARGIN = .995;
function roleFit(L, R, i) {
  // (a floor: a third of where the row started. Some rotations are mostly basic blows, which SCALE does not move: the support
  // wizard's at 80, for one; there the row stops at its floor and the rest of the gap is the basic blows', not the skills')
  const R0 = Object.fromEntries(Object.keys(R).map((j) => [j, R[j][i]]));
  const set = (j, f) => { const v = Math.max(R0[j] / 10, R[j][i] * f); if (v >= R[j][i]) return false; R[j][i] = v; CV.SCALE[j][i] = v; return true; };
  const T = RO.tierAt(L), have = ['warrior', 'archer', 'rogue', 'mage'].filter((j) => RO.hasTier(j, T));
  for (let n = 0; n < 200; n++) {
    const b = {}; for (const j of have) b[j] = RO.boss(j, L);
    const top = Math.max(b.archer, b.rogue); let moved = false;
    const down = (j, have_, want) => { if (have_ > want && set(j, Math.max(.5, Math.min(.995, (want / have_) ** 1.1)))) moved = true; };
    if (b.archer > b.rogue * 1.03) down("archer", b.archer, b.rogue * 1.01); else if (b.rogue > b.archer * 1.03) down("rogue", b.rogue, b.archer * 1.01);
    if (have.includes('mage')) down('mage', b.mage, top * CV.ROLE.boss.mage * MARGIN);
    if (have.includes('warrior')) down('warrior', b.warrior, top * CV.ROLE.boss.warrior * MARGIN);
    if (L >= 40) { const s = RO.boss('mage', L, true); down('support', s, Math.min(top * CV.ROLE.boss.support, b.mage) * MARGIN); }
    if (process.env.FITDBG && L === +process.env.FITDBG && n < 25) console.log(L, n, JSON.stringify(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, +(v / top).toFixed(3)]))), JSON.stringify(Object.fromEntries(Object.keys(R).map((k) => [k, +R[k][i].toFixed(3)]))));
    if (!moved) return;
  }
  throw new Error(`role fit did not settle at ${L}`);
}
export function capData() {
  const U = {}, R = {};
  for (const j of JOBS) { U[j] = []; R[j] = []; for (let L = FIRST; L <= LAST; L++) { const u = unitHp(j, L); U[j].push(u); R[j].push(scaleAt(j, L, u)); } }
  R.support = R.mage.slice();
  const keep = Object.fromEntries(Object.entries(CV.SCALE).map(([k, v]) => [k, v.slice()]));
  for (const k of Object.keys(R)) CV.SCALE[k] = R[k].slice();
  let A;
  try { for (let L = FIRST; L <= LAST; L++) roleFit(L, R, L - FIRST); RO.tuneAreas(CV.AOE_K); A = CV.AOE_K; }
  finally { for (const k of Object.keys(CV.SCALE)) if (!keep[k]) delete CV.SCALE[k]; Object.assign(CV.SCALE, keep); }
  return { U, R, A };
}
const num = (v, d) => String(+(+v).toPrecision(d)).replace(/^0\./, '.');
const arr = (a, d) => { let s = '['; for (let i = 0; i < a.length; i += 15) s += `\n    ${a.slice(i, i + 15).map((v) => num(v, d)).join(', ')},`; return s + '\n  ]'; };
export function capFile({ U, R }) {
  return `// Roy 21.11, the skill damage cap (curve.js pctK): GENERATED by tools/skill_pct.mjs --write, do not edit by hand. One number a
// level from FIRST (10) to 300, per job, at the reference character and foe tools/skill_pct.mjs states (her level's recommended
// stats, her job's Weapons 200 main weapon and her level's armour set at item level L, Normal; a normal monster of level L).
// UNIT_HP: the share of that monster's max HP one unit of skill damage (k x budget = 1, before the .8 attack rule) takes off;
// SCALE: the one factor on her kit's k that puts her regular skill (the median of her own tier's) on her job's cap (pctCapOf),
// brought down where the role rule (decisions.js ROLE, Roy 16.11; kept 22.11) needs it; support: the support wizard's own row.
export const FIRST = ${FIRST};
export const UNIT_HP = {\n${JOBS.map((j) => `  ${j}: ${arr(U[j], 5)},`).join('\n')}\n};
export const SCALE = {\n${[...JOBS, 'support'].map((j) => `  ${j}: ${arr(R[j], 4)},`).join('\n')}\n};
`;
}

// ---- the table
const pc = (v) => (v == null ? '-' : `${Math.round(v * 100)}%`);
export function summary(L, job, calling = null, opt = {}) {
  const k = kitPct(job, L, calling, opt), regAll = k.filter((x) => !x.sig), mine = regAll.filter((x) => x.tier === tierAt(L)), all = k.map((x) => x.pct);
  const reg = (mine.length ? mine : regAll).map((x) => x.pct).sort((a, b) => a - b);
  const top = k.reduce((m, x) => (x.pct > (m?.pct ?? -1) ? x : m), null);
  return { L, job: job + (calling === 'asclepius' ? ' (support)' : ''), n: k.length, regBest: regAll.length ? Math.max(...regAll.map((x) => x.pct)) : null, regMed: reg.length ? reg[Math.floor((reg.length - 1) / 2)] : null, top: all.length ? Math.max(...all) : null, topId: top ? `${top.name}${top.sig ? '*' : ''}` : null };
}
const ROWS = [['warrior'], ['archer'], ['rogue'], ['mage', 'hecate'], ['mage', 'asclepius']];
export function markdown(levels = LEVELS) {
  const out = ['| L | job | best regular skill | regular skill (median of her tier) | strongest skill (* signature / ultimate) |', '|---|---|---|---|---|'];
  for (const L of levels) for (const [j, c] of ROWS) {
    if (j === 'mage' && c === 'asclepius' && L < 40) continue;
    const a = summary(L, j, c, { cap: false }), b = summary(L, j, c);
    out.push(`| ${L} | ${a.job} | ${pc(a.regBest)} -> ${pc(b.regBest)} | ${pc(a.regMed)} -> ${pc(b.regMed)} | ${pc(a.top)} -> ${pc(b.top)} (${a.topId}${a.topId !== b.topId ? ` -> ${b.topId}` : ''}) |`);
  }
  return out.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const levels = opt('--levels') ? opt('--levels').split(',').map(Number) : LEVELS, file = path.join(ROOT, 'js/skillsv4/capdata.js');
  if (args.includes('--write') || args.includes('--check')) {
    const cd = capData(), curve = path.join(ROOT, 'js/skillsv4/curvedata.js');
    const files = [[file, capFile(cd)], [path.join(ROOT, 'js/skillcap.js'), campaignFile(campaignCaps())], [curve, RO.curveDataText({ V4_K: CV.V4_K, AOE_K: cd.A, CALLING_K: CV.CALLING_K })]];
    if (args.includes('--check')) { const stale = files.filter(([f, t]) => { try { return readFileSync(f, 'utf8') !== t; } catch { return true; } }).map(([f]) => path.relative(ROOT, f));
      console.log(stale.length ? `STALE: ${stale.join(', ')} (node tools/skill_pct.mjs --write)` : 'capdata.js, skillcap.js and curvedata.js are current'); process.exit(stale.length ? 1 : 0); }
    for (const [f, t] of files) { writeFileSync(f, t); console.log('written:', path.relative(ROOT, f)); }
  } else if (args.includes('--campaign')) {
    const before = args.includes('--before');
    for (const L of levels) { const k = campaignPct(L, { cap: !before }).sort((a, b) => b.pct - a.pct); const reg = k.filter((x) => !x.sig), ult = k.filter((x) => x.sig);
      console.log(`L${L}: ${k.length} skills; regular best ${pc(reg[0]?.pct)} (${reg[0]?.name}), median ${pc(reg[Math.floor((reg.length - 1) / 2)]?.pct)}; ultimate best ${pc(ult[0]?.pct)} (${ult[0]?.name ?? '-'})`); }
  } else if (opt('--md')) { writeFileSync(opt('--md'), markdown(levels) + '\n'); console.log('written:', opt('--md')); }
  else {
    const before = args.includes('--before');
    for (const L of levels) for (const [j, c] of ROWS) { if (j === 'mage' && c === 'asclepius' && L < 40) continue; const s = summary(L, j, c, { cap: !before });
      console.log(`L${String(L).padEnd(4)} ${s.job.padEnd(16)} skills ${String(s.n).padStart(2)}  regular best ${pc(s.regBest).padStart(6)}  median ${pc(s.regMed).padStart(6)}  strongest ${pc(s.top).padStart(6)} (${s.topId})`); }
  }
}
