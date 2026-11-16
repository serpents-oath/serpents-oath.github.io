// WEAPONS 200, phase 1: the balance verdict (Roy 16.11: "make sure the STATS are realistic and not overpowered for any reason;
// every job balanced: the warrior maybe weaker than the rogue against bosses, but very tanky"). Puts the package's proposed stats
// and the corrected rule (js/weapons200/rules.js, data.js) through the LIVE formulas, per class and loadout, at 10 40 70 110 180 250 280:
//   A  absolute: the package's attack / magic power of the item one holds at L (its latest item <= L) against today's on-level
//      weapon of the same kind, through the same cadence and crit (1 = as strong as today's; the monsters are built on today's)
//   B  the loadout's weapon factor: sustained damage of the hands relative to an on-level NORMAL one-handed sword (the unit the
//      jobs' skill tables count in, BEU). before = the package's numbers (relative to its own sword, so the scale problem of A is
//      taken out and only the class / loadout balance is left), after = the corrected rule
//   C  per class: boss DPS = the job's single-target rotation as the game plays it (tools/jobsim_all.mjs play: today's skills,
//      mana, cooldowns; BEU a second) x the loadout's weapon factor; AoE = its crowd of 8 x the factor; effective HP (hp / (1 -
//      guard), with an on-level Normal armour set and the off hand), the rogue's LUK evasion; and, where skills v4 are authored
//      (warrior / archer / rogue, jobs 1-3), the v4 rotation (best attack spammed at its cast gate + blessings' uptime, no mana cap)
//   D  basic-attack parity (wsys item 4, Roy 16.11; rules.js WEAPON_MUL / BASIC_SPELL), at 10 30 50 70 110 180 250 280: each job's
//      normal-attack DPS per loadout with on-level Normal 200 gear and on-level stats (75% primary, 17% secondary: DEX crit; the
//      off hand's power), relative to the warrior's two-hander before; the wizard's normal attack = her tier's basic spell at the
//      wand's real cadence (one a combo blow) with the job's knob by tier; boss DPS solo (the jobs' own simulators, game mode, x the
//      weapon factor; the wizard's with her basic spells x BASIC_SPELL); EHP vs a boss (unchanged by item 4)
//   node tools/weapons200_sim.mjs [--json] [--md file]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };

const [C, J, R, D, P, V, B, W, T1, ALL, S4, I4, MD] = await Promise.all(['js/catalog.js', 'js/online/jobarms.js', 'js/weapons200/rules.js', 'js/weapons200/data.js',
  'js/progress.js', 'js/vitals.js', 'js/online/balance.js', 'js/weapons.js', 'js/online/jobt1data.js', 'tools/jobsim_all.mjs', 'js/skillsv4/skills/index.js', 'js/skillsv4/index.js',
  'js/online/jobs/magedata.js'].map(imp));
J.addJobCatalog();
for (const [k, v] of Object.entries(R.NEW_CATS)) if (!C.CATS[k]) C.CATS[k] = { ...v, tempo: v.tempoOf ? C.TEMPO_FIT[v.tempoOf] : undefined };

export const LEVELS = [10, 40, 70, 110, 180, 250, 280];
const CR0 = W.CRIT_BASE, critExp = (cr) => 1 + .75 * Math.min(.85, cr), heroPower = (L) => 1 + .06 * (L - 1);
// today's sustained damage of a kind's NORMAL on-level blow (catalog.js sustained, absolute: x weaponDmgRef)
const live = (cat, L, stance) => C.sustained(cat, L, stance) * P.weaponDmgRef(L);
const yard = (L) => live('sword1', L);
// a kind's sustained damage from an attack / magic power and the package's speed (%) and crit (points), in the live cadence
const STYLE = { sword1: 'blade', axe1: 'blade', sword2: 'twohand', axe2: 'twohand', dagger: 'dagger', bow: 'bow', crossbow: 'greatbow' };
function pkgSustained(cat, ap, asPct = 0, critPts = 0) {
  if (cat === 'wand' || cat === 'staff') return ap * critExp(CR0 + critPts / 100); // (magic power: what the skills ride, no blow cadence)
  const Cc = C.CATS[cat], st = STYLE[cat];
  return ap * C.styleRate(st, C.TEMPO_FIT[st] * (1 + asPct / 100), C.ATK_SLOW) * critExp(CR0 + critPts / 100);
}
const liveMagic = (cat, L) => P.weaponDmgRef(L) * C.CATS[cat].dps * (C.CATS[cat].skillK || 1) * C.styleRate(C.CATS.sword1.style, C.TEMPO_FIT.blade * (1 + C.CATS.sword1.as), C.ATK_SLOW) * critExp(CR0 + C.CATS[cat].cr) / C.styleRate('blade', C.TEMPO_FIT.blade, C.BLOW_SLOW) * C.styleRate('blade', C.TEMPO_FIT.blade, C.BLOW_SLOW) / C.styleRate('blade', C.TEMPO_FIT.blade * (1 + C.CATS.sword1.as), C.ATK_SLOW) * (yard(1) / P.weaponDmgRef(1)) / critExp(CR0 + C.CATS.sword1.cr) * 1;
// (liveMagic: a wizard's unit is her weapon's sword-equal skill blow (catalog.js w.skill = weaponDmgRef x dps x skillK), so a wand
// counts as a sword of its level and a staff as 1.05 of one; its crit is its own)
const held = (cls, pcat, L) => D.ROWS.filter((r) => r.cls === cls && r.pcat === pcat && r.lvl <= L).sort((a, b) => b.lvl - a.lvl)[0] || null;

// ---------------------------------------------------------------- A: the package's absolute numbers vs today's
export function tableA() {
  const kinds = [['warrior', 'one_hand_sword'], ['warrior', 'two_hand_sword'], ['archer', 'bow'], ['archer', 'crossbow'], ['rogue', 'dagger'], ['wizard', 'wand']];
  return LEVELS.map((L) => ({ L, ...Object.fromEntries(kinds.map(([cls, pc]) => {
    const it = held(cls, pc, L); if (!it) return [pc, null];
    const cat = R.CAT_OF[pc], p = it.pkg, ap = p.attack_power ?? p.magic_power;
    const mine = pkgSustained(cat, ap, p.attack_speed_modifier_pct || 0, p.critical_chance_pct_points || 0);
    const today = cat === 'wand' || cat === 'staff' ? liveMagic(cat, L) : cat === 'crossbow' ? live('greatbow', L) : live(cat, L);
    return [pc, mine / today];
  })) }));
}

// ---------------------------------------------------------------- B: the loadouts' weapon factor, before and after
const pk = (cls, pc, L) => held(cls, pc, L)?.pkg || null;
function before(cls, lo, L) {
  const sw = pk('warrior', 'one_hand_sword', L), yardP = pkgSustained('sword1', sw.attack_power, sw.attack_speed_modifier_pct, sw.critical_chance_pct_points);
  const one = (c, pc) => { const p = pk(c, pc, L); return p ? pkgSustained(R.CAT_OF[pc], p.attack_power ?? p.magic_power, p.attack_speed_modifier_pct || 0, p.critical_chance_pct_points || 0) : null; };
  const two = Math.max(one('warrior', 'two_hand_sword') || 0, one('warrior', 'two_hand_axe') || 0); // (the better 2H one holds)
  const PKG_T = { sword_shield: .87, two_hand: 1, dual_1h: 1.11, heavy_shield: .98, dual_2h: 1.185 }; // the package's own targets x its 2H (4.1, mid-points)
  let v = null;
  if (cls === 'warrior') v = lo === 'sword_shield' ? one('warrior', 'one_hand_sword') : PKG_T[lo] * two;
  if (cls === 'rogue') { const d = one('rogue', 'dagger'), ch = pk('rogue', 'charm', L); v = lo === 'dagger_charm' ? d * critExp(CR0 + .03 + (ch?.critical_chance_pct_points || 0) / 100) / critExp(CR0 + .03) : d * 1.11; } // (dual: the package gives no number; its warrior dual 1H +11% assumed)
  if (cls === 'archer') { const pc = lo === 'bow' ? 'bow' : 'crossbow', p = pk('archer', pc, L), a = pk('archer', 'arrow_stack', L); if (p) v = pkgSustained(pc, p.attack_power + (a?.flat_arrow_attack_power || 0), p.attack_speed_modifier_pct, p.critical_chance_pct_points); }
  if (cls === 'wizard') {
    const m = lo === 'support' ? pk('wizard', 'staff', L) : pk('wizard', 'wand', L), o = L >= 40 ? (lo === 'support' ? pk('wizard', 'levitating_book', L) : lo === 'damage' ? pk('wizard', 'energy_orb', L) : null) : null;
    if (m) v = (m.magic_power + (o?.magic_power || 0)) * critExp(CR0 + ((m.critical_chance_pct_points || 0) + (o?.critical_chance_pct_points || 0)) / 100);
  }
  return v == null ? null : v / yardP;
}
export function after(cls, lo, L) {
  const x = R.LOADOUTS[cls][lo]; if (!x || L < (x.from || 1) || (x.to && L > x.to)) return null;
  const y = yard(L), offP = (cat) => { const s = C.itemStats({ cat }, L, 'normal'); return 1 + (s.power || 0) / heroPower(L); }; // (an off hand's power fraction, on her power)
  if (cls === 'warrior') {
    if (lo === 'sword_shield') return live('sword1', L) / y;
    if (lo === 'two_hand') return live('sword2', L) / y;
    if (lo === 'dual_1h') return x.edge * live('sword1', L) / y;
    if (lo === 'heavy_shield') return x.edge * live('sword2', L) / y; // (today: live('sword2', L, 'mastery'), .79)
    if (lo === 'dual_2h') return x.edge * live('sword2', L) / y;
  }
  if (cls === 'rogue') return (lo === 'dagger_charm' ? live('dagger', L) * offP('charm') : x.edge * live('dagger', L)) / y;
  if (cls === 'archer') return live(lo === 'bow' ? 'bow' : 'crossbow', L) * R.weaponMul(lo === 'bow' ? 'bow' : 'crossbow') / y; // (x rules.js WEAPON_MUL, wsys item 4)
  if (cls === 'wizard') { const cat = lo === 'support' ? 'staff' : 'wand', mag = P.weaponDmgRef(L) * C.CATS[cat].dps * C.CATS[cat].skillK * critExp(CR0 + C.CATS[cat].cr * C.LEVEL_SCALE.crit(L)); const sw = P.weaponDmgRef(L) * critExp(CR0 + C.CATS.sword1.cr * C.LEVEL_SCALE.crit(L)); return mag / sw * (live('sword1', L) / y) * (lo === 'free' ? 1 : offP(lo === 'support' ? 'book' : 'orb')); }
  return null;
}
export const LOS = Object.fromEntries(Object.entries(R.LOADOUTS).map(([c, v]) => [c, Object.keys(v)]));
export function tableB() { const out = []; for (const L of LEVELS) for (const [cls, los] of Object.entries(LOS)) for (const lo of los) out.push({ L, cls, lo, before: before(cls, lo, L), after: after(cls, lo, L) }); return out; }

// ---------------------------------------------------------------- C: per class (skills x weapon), AoE, effective HP
const ROW = { warrior: 'warrior', archer: 'archer', rogue: 'rogue', wizard: 'hecate' };
const GB = W.GEAR_BAL;
export function ehp(cls, lo, L, today = false) {
  const job = R.CLASS_JOB[cls], hp0 = V.maxHpFor(L, job), off = R.LOADOUTS[cls][lo]?.off?.[0];
  const offCat = off && R.OFF_CATS.has(off) ? off : null, sh = offCat ? R.OFF_SHARE[offCat] : null, tank = offCat === 'shield' && !today;
  const hp = hp0 * (1 + GB.hpShare(L) * (.2 + .3 + .14 + (tank ? R.SHIELD.hp : sh?.hp || 0)));
  const guard = Math.min(tank ? R.SHIELD.guardCap : .6, Math.min(.45, (L - 1) * .016) + GB.guardSet(L) * (.22 + .36 + .14 + (sh?.def || 0)));
  const e = hp / (1 - guard) / (tank ? 1 - R.SHIELD.blockChance(L) * R.SHIELD.stop : 1);
  const ev = cls === 'rogue' ? B.evadeChance(.75 * B.pointsTotal(L), L, L) : 0, evB = cls === 'rogue' ? B.evadeChance(.75 * B.pointsTotal(L), L, L, { boss: true }) : 0;
  const block = offCat === 'shield' ? Math.min(.95, .85 + (.01 + .0008 * L)) : null;
  return { hp: Math.round(hp), guard, ehp: Math.round(e), vsMob: Math.round(e / (1 - ev)), vsBoss: Math.round(e / (1 - evB)), block };
}
// skills v4 (authored ones): best attack spammed at its gate + the blessings' average uptime; null where none is authored
const GATE = { warrior: 'blade', archer: 'bow', rogue: 'dagger', mage: 'wand' };
export function v4Rotation(cls, L) {
  const job = R.CLASS_JOB[cls], tier = L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1;
  const mine = Object.entries(S4.AUTHORED).map(([id, s]) => ({ id, s, r: I4.BY_ID.get(id) })).filter((x) => x.r && x.r.job === job && x.r.lvl <= L && x.r.tier <= tier);
  if (!mine.some((x) => x.r.tier === tier)) return null; // (her own tier has nothing authored yet)
  const gate = C.blowGap(GATE[job], C.TEMPO_FIT[GATE[job]], C.ATK_SLOW);
  let best = 0, bestId = null, pw = 0, cr = 0, as = 0;
  for (const { id, s, r } of mine) {
    const e = s.e, hits = (e.hits || []).reduce((a, h) => a + h.beu * (h.n || 1), 0);
    if (hits > 0 && r.category !== 'ULTIMATE') { const v = hits * T1.tierK(L, r.tier) * T1.JOB_MUL[job] * .8 / Math.max(e.dur || .5, gate); if (v > best) { best = v; bestId = id; } }
    if (e.buff && e.cd) { const up = Math.min(1, (e.buff.dur || 0) / e.cd); pw += (e.buff.power || 0) * up; cr += (e.buff.crit || 0) * up; as += (e.buff.atkSpeed || 0) * up; }
  }
  return { beu: best * (1 + pw) * (1 + .75 * cr / 1.2) * (1 + as * .5), skill: bestId };
}
export function tableC() {
  const out = [];
  for (const L of LEVELS) for (const [cls, los] of Object.entries(LOS)) {
    const row = ROW[cls], one = ALL.play(row, L), crowd = ALL.play(row, L, { secs: 60, foes: 8 }), sup = cls === 'wizard' ? ALL.play('asclepius', L) : null, supCrowd = cls === 'wizard' ? ALL.play('asclepius', L, { secs: 60, foes: 8 }) : null;
    const v4 = v4Rotation(cls, L);
    for (const lo of los) {
      const f = after(cls, lo, L); if (f == null) continue;
      const fb = before(cls, lo, L), s1 = lo === 'support' ? sup : one, sc = lo === 'support' ? supCrowd : crowd;
      out.push({ L, cls, lo, factor: f, factorBefore: fb, boss: s1 * f * (cls === 'archer' ? R.archerBossK(L) : 1), bossBefore: fb == null ? null : s1 * fb, aoe: sc * f, v4: v4 && lo !== 'support' ? v4.beu * f : null, v4skill: v4?.skill || null, ehpToday: ehp(cls, lo, L, true).vsBoss, ...ehp(cls, lo, L) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- D: basic-attack parity (wsys item 4)
export const PARITY_LEVELS = [10, 30, 50, 70, 110, 180, 250, 280];
const tierOf = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
const BASIC = { hecate: { 1: 'mag_hecate_spark', 2: 'mag_twin_bolt', 3: 'mag_triad_bolt', 4: 'mag_moonfire_bolt', 5: 'mag_chaos_shard' }, asclepius: { 1: 'mag_hecate_spark', 2: 'heal_serpent_dart', 3: 'heal_dawn_ray', 4: 'heal_laurel_dart', 5: 'heal_elysian_dart' } };
// a loadout's normal-attack DPS (x her power, which is the same for every job on its on-level stats; catalog.js sustained with her
// crit: the weapon's, the on-level armour's helmet + wings, DEX .0001 a point, the charm's) or the wizard's basic spell
export function normalAttack(cls, lo, L, after = true) {
  const crF = C.LEVEL_SCALE.crit(L), pts = B.pointsTotal(L), armCr = (C.CATS.helmet.crit + C.CATS.wings.crit) * crF, hp = 1 + .06 * (L - 1);
  const raw = (cat) => C.sustained(cat, L) / C.critExp(C.CATS[cat].cr * crF);
  const ce = (cat, dex, extra = 0) => 1 + .75 * Math.min(.85, CR0 + C.CATS[cat].cr * crF + armCr + dex * 1e-4 + extra);
  const offP = (k) => 1 + (.03 + .0011 * L) * k / hp, mul = (cat) => (after ? R.weaponMul(cat) : 1), dex2 = .17 * pts, dex1 = .75 * pts;
  const x = R.LOADOUTS[cls]?.[lo]; if (x && (L < (x.from || 1) || (x.to && L > x.to))) return null;
  if (cls === 'warrior') {
    const s1 = raw('sword1') * ce('sword1', dex2) * mul('sword1'), s2 = raw('sword2') * ce('sword2', dex2) * mul('sword2');
    return { sword_shield: s1, two_hand: s2, dual_1h: C.DUAL_EDGE_1H * s1, heavy_shield: x.edge * s2, dual_2h: x.edge * s2 }[lo] ?? null;
  }
  if (cls === 'rogue') { const d = raw('dagger') * ce('dagger', dex2, C.CATS.charm.crit * crF) * offP(C.CATS.charm.power) * mul('dagger'); return lo === 'dagger_charm' ? d : C.DUAL_EDGE_DAGGER * d; } // (the game's two daggers: catalog.js DUAL_EDGE_DAGGER)
  if (cls === 'archer') { const cat = lo === 'bow' ? 'bow' : 'greatbow'; return raw(cat) * ce(cat, dex1) * offP(C.CATS.arrows.power) * mul(lo === 'bow' ? 'bow' : 'crossbow'); } // (a crossbow plays as the greatbow: registry.js PLAYS_AS)
  if (cls === 'wizard') {
    const tier = tierOf(L), path = lo === 'support' ? 'asclepius' : tier >= 2 ? 'hecate' : null, id = BASIC[path || 'hecate'][tier], cat = lo === 'support' ? 'staff' : 'wand';
    const T = id === 'mag_hecate_spark' ? T1.T1[id] : MD.MT[id], M = MD.masteryOf(path, tier), K = T1.JOB_MUL.mage * (path ? MD.TIER_MUL[path][tier] : 1) * (M.beu[id] || 1);
    const gap = C.blowGap(cat, C.TEMPO_FIT[cat] * (1 + C.CATS[cat].as * C.LEVEL_SCALE.atkSpeed(L))); // (one cast a combo blow: mage.js playerHit)
    const unit = C.CATS[cat].dps * C.CATS[cat].skillK; // (the sword-equal blow the spell rides: a wand 1, a staff 1.05)
    return T.beu * K / Math.max(.75, gap) * unit * ce(cat, 0) * (L >= R.UNLOCK.wizardOff ? offP(.35) : 1) * (after ? R.basicSpellK(tier) : 1);
  }
  return null;
}
export const wandSwing = (L) => { const crF = C.LEVEL_SCALE.crit(L); return C.sustained('wand', L) / C.critExp(C.CATS.wand.cr * crF) * (1 + .75 * (CR0 + C.CATS.wand.cr * crF + (C.CATS.helmet.crit + C.CATS.wings.crit) * crF)); };
// the wizard's mana for her basic spell: a cast's cost, her regen (entities.js .5 (1.1 + .05 L) + vitals.js MP_REGEN_PCT x max) and how
// long a full pool lasts casting it without a pause (INT .0006 a point x 75% of the points)
export function spellMana(L) {
  const tier = tierOf(L), id = BASIC.hecate[tier], T = id === 'mag_hecate_spark' ? T1.T1[id] : MD.MT[id], cost = T.cost;
  const mp = V.maxMpFor(L, 'mage') * (1 + .0006 * .75 * B.pointsTotal(L)), gap = C.blowGap('wand', C.TEMPO_FIT.wand * (1 + C.CATS.wand.as * C.LEVEL_SCALE.atkSpeed(L)));
  const use = cost / gap, regen = .5 * (1.1 + .05 * L) + V.MP_REGEN_PCT * mp;
  return { id, cost, use, regen, pool: Math.round(mp), lasts: use > regen ? Math.round(mp / (use - regen)) : null };
}
// boss DPS solo (jobsim_all play, game mode) x the loadout's weapon factor. The mage's simulators count a basic spell a .75 s cast; in
// the game it fires once a combo blow of her wand / staff (~.99 s: mage.js playerHit), so its weight is scaled to that real cadence,
// before and after (the coordinator 16.11). After: x BASIC_SPELL (k: another factor to try, the tuning below). The sims read the
// tables at each call: scaled here for the call, then put back
const castGap = (cat, L) => Math.max(.75, C.blowGap(cat, C.TEMPO_FIT[cat] * (1 + C.CATS[cat].as * C.LEVEL_SCALE.atkSpeed(L))));
export function bossSolo(row, L, after, k = R.basicSpellK(tierOf(L))) {
  if (row !== 'hecate' && row !== 'asclepius') return ALL.play(row, L);
  const f = (after ? k : 1) * .75 / castGap(row === 'asclepius' && L >= 40 ? 'staff' : 'wand', L);
  const ids = [...new Set([...Object.values(BASIC.hecate), ...Object.values(BASIC.asclepius)])], keep = ids.map((id) => (id === 'mag_hecate_spark' ? T1.T1 : MD.MT)[id]);
  for (const t of keep) t.beu *= f;
  try { return ALL.play(row, L); } finally { for (const t of keep) t.beu /= f; }
}
export function tableD() {
  const out = [];
  for (const L of PARITY_LEVELS) {
    const ref = normalAttack('warrior', 'two_hand', L, false), r = { L, na: {}, boss: {}, ehp: {}, mana: spellMana(L), swing: wandSwing(L) / ref };
    for (const [cls, los] of Object.entries(LOS)) for (const lo of los) {
      const b = normalAttack(cls, lo, L, false), a = normalAttack(cls, lo, L, true); if (a == null) continue;
      if (cls === 'wizard' && lo === 'free' && L >= R.UNLOCK.wizardOff) continue;
      r.na[cls + ' ' + lo] = { before: b / ref, after: a / ref };
    }
    for (const [cls, row] of [['warrior', 'warrior'], ['archer', 'archer'], ['rogue', 'rogue'], ['wizard', 'hecate'], ['wizard', 'asclepius']]) {
      const lo = cls === 'warrior' ? 'two_hand' : cls === 'rogue' ? 'dagger_charm' : cls === 'archer' ? 'bow' : row === 'asclepius' ? (L >= 40 ? 'support' : null) : L >= 40 ? 'damage' : 'free';
      if (!lo) continue;
      const fA = after(cls, lo, L), fB = cls === 'archer' ? fA / R.weaponMul('bow') : fA;
      r.boss[row] = { lo, before: bossSolo(row, L, false) * fB, after: bossSolo(row, L, true) * fA * (cls === 'archer' ? R.archerBossK(L) : 1) }; // (the archer's bow at a boss: rules.js ARCHER_BOSS)
      if (cls === 'archer') r.boss.crossbow = { lo: 'crossbow', before: bossSolo(row, L, false) * after(cls, 'crossbow', L) / R.weaponMul('crossbow'), after: bossSolo(row, L, true) * after(cls, 'crossbow', L) * R.archerBossK(L) };
      r.ehp[row] = ehp(cls, lo, L).vsBoss;
    }
    out.push(r);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const A = tableA(), Bt = tableB(), Ct = tableC(), lines = [], say = (s = '') => lines.push(s);
  const f2 = (x) => (x == null ? '-' : x.toFixed(2)), f3 = (x) => (x == null ? '-' : x >= 100 ? x.toFixed(0) : x >= 1 ? x.toFixed(2) : x.toFixed(3));
  say('### A. The package\'s numbers against today\'s on-level weapon (1.00 = as strong as today; monsters are built on today\'s)'); say();
  say('| level | 1H sword | 2H sword | bow | crossbow (vs greatbow) | dagger | wand |'); say('|---|---|---|---|---|---|---|');
  for (const r of A) say(`| ${r.L} | ${f3(r.one_hand_sword)} | ${f3(r.two_hand_sword)} | ${f3(r.bow)} | ${f3(r.crossbow)} | ${f3(r.dagger)} | ${f3(r.wand)} |`);
  say(); say('### B. Loadout weapon factor (sustained damage of the hands; 1.00 = an on-level Normal 1H sword). before = package (vs its own sword) -> after = corrected'); say();
  const los = Object.entries(LOS).flatMap(([c, l]) => l.map((lo) => [c, lo]));
  say('| level | ' + los.map(([c, lo]) => `${c} ${lo}`).join(' | ') + ' |'); say('|---|' + los.map(() => '---').join('|') + '|');
  for (const L of LEVELS) say(`| ${L} | ` + los.map(([c, lo]) => { const r = Bt.find((x) => x.L === L && x.cls === c && x.lo === lo); return r.after == null && r.before == null ? '-' : `${f2(r.before)} -> ${f2(r.after)}`; }).join(' | ') + ' |');
  say(); say('### C. Per class (after): boss DPS and AoE (BEU/s x weapon factor; today\'s skills as the game plays them), v4 where authored, effective HP'); say();
  say('| level | class | loadout | boss DPS (before) | boss DPS | AoE 8 foes | v4 boss | HP | guard | EHP (today\'s shield) | EHP | EHP vs on-level mob (evasion) | vs boss | block when guarding |'); say('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of Ct) say(`| ${r.L} | ${r.cls} | ${r.lo} | ${f2(r.bossBefore)} | ${f2(r.boss)} | ${f2(r.aoe)} | ${f2(r.v4)} | ${r.hp} | ${(r.guard * 100).toFixed(1)}% | ${r.ehpToday} | ${r.ehp} | ${r.vsMob} | ${r.vsBoss} | ${r.block == null ? '-' : (r.block * 100).toFixed(1) + '%'} |`);
  say(); say('### Roles (after, best loadout of each class at the level): boss DPS and EHP relative to the rogue'); say();
  say('| level | warrior boss / rogue | archer / rogue | wizard dmg / rogue | wizard support / rogue | warrior EHP / rogue EHP vs boss (today shield -> proposed) | warrior EHP / wizard EHP |'); say('|---|---|---|---|---|---|---|');
  for (const L of LEVELS) {
    const at = (c, lo) => Ct.find((x) => x.L === L && x.cls === c && (!lo || x.lo === lo)), best = (c, k = 'boss') => Math.max(...Ct.filter((x) => x.L === L && x.cls === c && x.lo !== 'support').map((x) => x[k]));
    const rg = best('rogue'), wsh = at('warrior', 'sword_shield'), rgE = Math.max(...Ct.filter((x) => x.L === L && x.cls === 'rogue').map((x) => x.vsBoss));
    say(`| ${L} | ${f2(best('warrior') / rg)} (shield ${f2(wsh.boss / rg)}) | ${f2(best('archer') / rg)} | ${f2(best('wizard') / rg)} | ${at('wizard', 'support') ? f2(at('wizard', 'support').boss / rg) : '-'} | ${f2(wsh.ehpToday / rgE)} -> ${f2(wsh.vsBoss / rgE)} | ${f2(wsh.ehp / at('wizard').ehp)} |`);
  }
  const Dt = tableD();
  say(); say('### D. Basic-attack parity (wsys item 4): normal-attack DPS with on-level Normal 200 gear, 1.00 = the warrior\'s two-hander before (before -> after)'); say();
  const keys = [...new Set(Dt.flatMap((r) => Object.keys(r.na)))];
  say('| level | ' + keys.join(' | ') + ' | wand swing | band of the simple loadouts (after) |'); say('|---|' + keys.map(() => '---').join('|') + '|---|---|');
  for (const r of Dt) { const simple = ['warrior two_hand', 'rogue dagger_charm', 'archer bow', 'archer crossbow'].map((k) => r.na[k]?.after).filter((v) => v != null);
    say(`| ${r.L} | ` + keys.map((k) => (r.na[k] ? `${f2(r.na[k].before)} -> ${f2(r.na[k].after)}` : '-')).join(' | ') + ` | ${f2(r.swing)} | ${f2(Math.min(...simple))}-${f2(Math.max(...simple))} |`); }
  say(); say('Boss DPS solo (BEU/s, game mode, x the weapon factor, the archer x ARCHER_BOSS after; before -> after) and EHP vs a boss (unchanged by item 4); the wizard\'s basic spell mana'); say();
  say('| level | warrior 2H | archer bow | archer crossbow | rogue dagger+charm | wizard damage | wizard support | EHP warrior / archer / rogue / wizard | spell: mana a cast, a second, regen, a full pool lasts |'); say('|---|---|---|---|---|---|---|---|---|');
  for (const r of Dt) { const b = (k) => (r.boss[k] ? `${f2(r.boss[k].before)} -> ${f2(r.boss[k].after)}` : '-'), m = r.mana;
    say(`| ${r.L} | ${b('warrior')} | ${b('archer')} | ${b('crossbow')} | ${b('rogue')} | ${b('hecate')} | ${b('asclepius')} | ${['warrior', 'archer', 'rogue', 'hecate'].map((k) => r.ehp[k]).join(' / ')} | ${m.id} ${m.cost}, ${m.use.toFixed(1)}/s, ${m.regen.toFixed(1)}/s, ${m.lasts == null ? 'always' : m.lasts + ' s'} |`); }
  const text = lines.join('\n') + '\n';
  if (args.includes('--json')) console.log(JSON.stringify({ A, B: Bt, C: Ct, D: Dt })); else console.log(text);
  if (opt('--md')) writeFileSync(opt('--md'), text);
}
