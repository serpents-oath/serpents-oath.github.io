// SKILLS V4: the role rule (Roy 16.11 18:27; js/skillsv4/curve.js ROLE). Per class and level, the AUTHORED v4 kit as an efficient
// player plays it, with mana, x the class's best weapon factor of the level (tools/weapons200_sim.mjs tableB 'after'), so the
// four classes compare on one scale:
//   boss   120 s on one boss: blessings kept up, the ultimate on its cooldown (a boss takes 80% of it), then the attack giving the
//          most damage a second (mana to spare) or per mana (short of it) over a basic blow for the same time; basic blows
//          otherwise (+2 mana each). The wizard's damage calling (wand), and her support calling (staff) for the check below it
//   aoe    60 s on ROLE.foes foes: the same, each skill's blows times the foes it reaches (its cap; around 6, point 5, cone 4, line 4)
// A skill's k is curve.js's own (tierK x JOB_MUL x v4K), its damage on every foe after the first x crowdK (curve.js AOE_K).
//   node tools/skillsv4_roles.mjs            the table (tiers' levels and 280) against ROLE
//   node tools/skillsv4_roles.mjs --tune [--write]   retune V4_K (single target; the rogue on today's rogue), AOE_K and CALLING_K
//                                                    at every level; --write puts them in js/skillsv4/curvedata.js
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const [W200, ALL, C, T1, S4, I4, V, WP, CV, WR, SC] = await Promise.all(['tools/weapons200_sim.mjs', 'tools/jobsim_all.mjs', 'js/catalog.js', 'js/online/jobt1data.js',
  'js/skillsv4/skills/index.js', 'js/skillsv4/index.js', 'js/vitals.js', 'js/weapons.js', 'js/skillsv4/curve.js', 'js/weapons200/rules.js', 'js/skillcat.js'].map(imp));

export const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
export const REP = { 1: 25, 2: 60, 3: 115, 4: 175, 5: 250 };
export const tierAt = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
const CLS = { warrior: 'warrior', archer: 'archer', rogue: 'rogue', mage: 'wizard' };
const GATE = { warrior: 'blade', archer: 'bow', rogue: 'dagger', mage: 'wand' };
const REACH = { around: 6, point: 5, cone: 4, line: 4 };
const EXTRA = { 'SKL-034': { boss: 1.6 } };
// Roy 21.11: a skill's k as the game plays it, held under the damage cap (curve.js pctK; registry.js entryOf); CAP false
// (SKILLS_V4_NOCAP=1) reads the curve's k alone, as before 21.11
export let CAP = process.env.SKILLS_V4_NOCAP !== '1';
export const setCap = (v) => { CAP = !!v; };
const k0 = (job, L, r, support) => T1.tierK(L, r.tier) * T1.JOB_MUL[job] * CV.v4K(job, L, r.tier, r.path, job === 'mage' ? (support ? 'asclepius' : 'hecate') : null); // (run-only effects the entry does not say: Titan's Sentence x1.6 on a boss / elite)
const TB = W200.tableB(), LV = [...new Set(TB.map((r) => r.L))].sort((a, b) => a - b);
// the class's best weapon factor at L (support: the wizard's staff loadout), straight lines between the table's levels
export function factor(job, L, support = false) {
  const cls = CLS[job], at = (l) => Math.max(...TB.filter((r) => r.L === l && r.cls === cls && r.after != null && (support ? r.lo === 'support' : r.lo !== 'support')).map((r) => r.after));
  const i = LV.findIndex((l) => l >= L); if (i < 0) return at(LV.at(-1)); if (i === 0) return at(LV[0]);
  const a = LV[i - 1], b = LV[i], fa = at(a), fb = at(b); return Number.isFinite(fa) ? fa + (fb - fa) * (L - a) / (b - a) : fb;
}
function kit(job, T, L, support) {
  return Object.entries(S4.AUTHORED).map(([id, a]) => ({ id, e: a.e, r: I4.BY_ID.get(id) }))
    .filter((x) => x.e && x.r && x.r.job === job && x.r.tier <= T && x.r.lvl <= L && (x.r.path == null || x.r.path === (support ? 'support' : 'damage')));
}
export const hasTier = (job, T) => kit(job, T, REP[T], false).some((x) => x.r.tier === T);
function classOf(e, ult) { const tags = e.tags || []; if (ult) return 'ult'; const dmg = (e.hits || []).some((h) => h.beu > 0) || e.dot?.beu > 0;
  if (!dmg && (e.heal || tags.includes('heal'))) return 'support'; if (tags.includes('buff') || (e.tgt === 'self' && e.buff)) return 'buff'; return dmg ? 'attack' : 'buff'; }
// one fight: { beu (a second, before the weapon), dps (x the weapon factor), used }
export function sim(job, L, { secs = 120, foes = 1, support = false } = {}) {
  const T = tierAt(L), f = factor(job, L, support && job === 'mage' && L >= 40), gcd = C.blowGap(GATE[job], C.TEMPO_FIT[GATE[job]], C.ATK_SLOW);
  const crowd = CV.crowdK(job, L), maxMp = V.maxMpFor(L, job), regen = .5 * (1.1 + .05 * L) + maxMp * V.MP_REGEN_PCT, basic = T1.BASIC_BEU[job] * (job === 'mage' ? WR.basicSpellK(T) : 1); // (her basic spell with a 200 wand: rules.js BASIC_SPELL, wsys)
  const sk = kit(job, T, L, support).map(({ id, e, r }) => {
    const ult = r.cat === 'ULTIMATE', c = classOf(e, ult), k = (CAP ? CV.pctK(k0(job, L, r, support), e.budget ?? SC.budgetOf(e), CV.v4DmgMul(r, e), job, L, r, job === 'mage' ? (support ? 'asclepius' : 'hecate') : null) : k0(job, L, r, support)) * (c === 'attack' ? .8 : 1);
    const hitBeu = (e.hits || []).filter((h) => h.cond !== 'others').reduce((a, h) => a + h.beu * (h.n || 1), 0) + (e.dot ? e.dot.beu * e.dot.n : 0);
    const reach = foes > 1 ? Math.min(e.cap ?? REACH[e.tgt] ?? 1, REACH[e.tgt] ?? 1, foes) : 1;
    const mana = Math.max(1, Math.round((ult ? 250 : T1.manaFor(e.cost || 0, L, r.tier)) * .5));
    const mark = (e.cc || []).find((x) => x.k === 'mark');
    return { id, ult, dmg: hitBeu * k * (ult && foes === 1 ? .8 : 1) * (foes === 1 ? EXTRA[id]?.boss || 1 : 1) * (1 + (reach - 1) * crowd), mana, cd: ult ? (e.cd || 90) : c === 'attack' ? 0 : (e.cd || 0) * .8,
      cast: Math.max(.45, e.dur || .5, gcd), buff: e.buff || null, mark: mark ? (mark.dur || 6) : 0 };
  });
  let t = 0, mp = maxMp, dmg = 0, markU = -1; const ready = {}, until = {}, used = {};
  const bonus = () => { let p = 0, cr = 0, as = 0; for (const s of sk) if (s.buff && (until[s.id] || -1) > t) { p += s.buff.power || 0; cr += s.buff.crit || 0; as += s.buff.atkSpeed || 0; } return { p, cr, as }; };
  const step = (dt, d, blows = 0) => { const b = bonus(); dmg += d * (1 + b.p) * (1 + .75 * (WP.CRIT_BASE + b.cr)) / (1 + .75 * WP.CRIT_BASE) * (foes === 1 && markU > t ? 1.25 : 1);
    t += dt; mp = Math.min(maxMp, mp + dt * regen + 2 * blows); };
  while (t < secs) {
    const b = bonus(), g2 = gcd / (1 + b.as * .5), rate = basic / g2; let pick = null, best = 0;
    for (const s of sk) {
      if ((ready[s.id] || 0) > t || s.mana > mp) continue;
      if (s.buff && !s.dmg) { if ((until[s.id] || -1) > t + .5) continue; pick = s; break; } // (a blessing: kept up)
      if (s.ult) { pick = s; break; }
      const v = (s.dmg - rate * s.cast) / (mp > .5 * maxMp ? s.cast * 20 : s.mana); if (v > best) { best = v; pick = s; }
    }
    if (!pick) { step(g2, basic, 1); continue; }
    ready[pick.id] = t + Math.max(pick.cd, pick.cast); used[pick.id] = (used[pick.id] || 0) + 1;
    if (pick.buff) until[pick.id] = t + (pick.buff.dur || 5);
    if (pick.mark) markU = t + pick.mark;
    mp -= pick.mana; step(pick.cast, pick.dmg);
  }
  return { L, f, beu: dmg / t, dps: dmg / t * f, used };
}
export const boss = (job, L, support = false) => sim(job, L, { support }).dps;
export const aoe = (job, L) => sim(job, L, { secs: 60, foes: CV.ROLE.foes }).dps;
// the table: per level, each class's boss DPS / the top's (archer, rogue) and its clear / the top's (wizard, warrior)
export function table(levels = [...Object.values(REP), 280]) {
  return levels.map((L) => {
    const T = tierAt(L), have = JOBS.filter((j) => hasTier(j, T)), b = {}, a = {};
    for (const j of have) { b[j] = boss(j, L); a[j] = aoe(j, L); }
    if (have.includes('mage')) b.support = boss('mage', L, true);
    const bTop = Math.max(b.archer || 0, b.rogue || 0), aTop = Math.min(...['mage', 'warrior'].filter((j) => a[j]).map((j) => a[j]));
    return { L, T, boss: b, aoe: a, bRel: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v / bTop])), aRel: Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v / aTop])) };
  });
}
// (ends on the low side, rounded down: a rotation's choices can jump with the knob, and the low side is the one measured under the target)
const bisect = (set, get, want, lo, hi) => { for (let n = 0; n < 26; n++) { const m = Math.sqrt(lo * hi); set(m); if (get() > want) hi = m; else lo = m; } let m = Math.floor(lo * 1000) / 1000 || lo; set(m);
  for (let n = 0; n < 40 && get() > want * 1.005 && m > .002; n++) { m = Math.floor(m * 980) / 1000; set(m); } return m; }; // (and steps down past a jump)
// At every level (curvedata.js, one knob a level): V4_K, the rogue on today's rogue (tools/jobsim_all.mjs play, BEU before the
// weapon), the others on the rogue's boss DPS x ROLE.boss; AOE_K (from 20: below it a class has one or two skills, and takes
// 20's), the archer's and the rogue's lowered (never raised: the rule only takes from them) until their clear is ROLE.aoe of the
// lower of the wizard's and the warrior's (whose AOE_K is 1 unless that is not enough); CALLING_K (from 40, the callings' start):
// the support wizard on ROLE.boss.support. Eight rounds (the boss rotations use area spells too), the boss knobs last
const FLOOR = .2, CEIL = 2.5; // (an area skill of the archer or the rogue keeps at least a fifth of its strength)
export function tuneAreas(A = CV.AOE_K) {
  const N = CV.KNOT.length, i20 = CV.KNOT.indexOf(20), short = [];
  for (let i = i20; i < N; i++) { const L = CV.KNOT[i], T = tierAt(L);
    const tops = ['mage', 'warrior'].filter((j) => hasTier(j, T)), lows = ['archer', 'rogue'].filter((j) => hasTier(j, T)), ref = () => Math.min(...tops.map((j) => aoe(j, L)));
    for (const j of tops) A[j][i] = 1;
    for (const j of lows) { const want = ref() * CV.ROLE.aoe[j]; A[j][i] = 1; if (aoe(j, L) > want) bisect((m) => { A[j][i] = m; }, () => aoe(j, L), want, FLOOR, 1); }
    // the archer's and the rogue's crowd damage without their area skills (lines of 2, basic blows) can still be over the rule:
    // then the wizard's and the warrior's area skills rise (to CEIL) until both clear 1 / ROLE.aoe of the higher of the two
    const need = Math.max(...lows.map((j) => aoe(j, L) / CV.ROLE.aoe[j]));
    for (const j of tops) if (aoe(j, L) < need * .995) bisect((m) => { A[j][i] = m; }, () => aoe(j, L), need, 1, CEIL);
    for (const j of lows) if (aoe(j, L) > ref() * CV.ROLE.aoe[j] * 1.01) short.push({ j, L, at: +(aoe(j, L) / ref()).toFixed(2) });
  } for (const j of JOBS) for (let i = 0; i < i20; i++) A[j][i] = A[j][i20];
  return short;
}
export function tune() {
  const K = CV.V4_K, A = CV.AOE_K, S = CV.CALLING_K, short = [], N = CV.KNOT.length;
  const knots = () => { for (let i = 0; i < N; i++) { const L = CV.KNOT[i], T = tierAt(L);
    if (hasTier('rogue', T)) bisect((m) => { K.rogue[i] = m; }, () => sim('rogue', L).beu, ALL.play('rogue', L), .02, 4);
    const top = boss('rogue', L);
    for (const j of ['archer', 'mage', 'warrior']) if (hasTier(j, T)) bisect((m) => { K[j][i] = m; }, () => boss(j, L), top * CV.ROLE.boss[j], .02, 4);
  } };
  const areas = () => { short.length = 0; short.push(...tuneAreas(A)); };
  const support = () => { for (let i = 0; i < N; i++) { const L = CV.KNOT[i]; if (L < 40) { S[i] = 1; continue; }
    bisect((m) => { S[i] = m; }, () => boss('mage', L, true), boss('rogue', L) * CV.ROLE.boss.support, .05, 3); } };
  for (let r = 0; r < 8; r++) { knots(); areas(); support(); }
  knots(); support();
  return { V4_K: K, AOE_K: A, CALLING_K: S, short };
}
// curvedata.js (generated)
export const writeCurveData = (knobs, file = path.join(ROOT, 'js/skillsv4/curvedata.js')) => writeFileSync(file, curveDataText(knobs));
export function curveDataText({ V4_K, AOE_K, CALLING_K }) {
  const num = (v) => String(+(+v).toFixed(3)).replace(/^0\./, '.');
  const arr = (a, ind) => { let s = '['; for (let i = 0; i < a.length; i += 20) s += `\n${ind}  ${a.slice(i, i + 20).map(num).join(', ')},`; return s + `\n${ind}]`; };
  const obj = (o) => `{\n${Object.entries(o).map(([j, a]) => `  ${j}: ${arr(a, '  ')},`).join('\n')}\n}`;
  return `// SKILLS V4: the level curve's knobs, one a level from FIRST (10) to 300 (her level; GENERATED by tools/skillsv4_roles.mjs
// --tune --write: do not edit by hand; AOE_K also by tools/skill_pct.mjs --write, retuned on the damage cap's SCALE, Roy 22.11). V4_K: the single-target knob; AOE_K: a cast's damage on every foe after the first it strikes;
// CALLING_K: the wizard's support calling. What they hold and why: curve.js and decisions.js ROLE.
export const FIRST = ${CV.KNOT[0]};
export const V4_K = ${obj(V4_K)};
export const AOE_K = ${obj(AOE_K)};
export const CALLING_K = ${arr(CALLING_K, '')};
`;
}
const f2 = (x) => (x == null ? '-' : x.toFixed(2));
export function print(rows, say = console.log) {
  say(`| L (tier) | boss: warrior | archer | rogue | wizard | support wizard | clear ${CV.ROLE.foes}: warrior | archer | rogue | wizard |`); say('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) say(`| ${r.L} (${r.T}) | ${['warrior', 'archer', 'rogue', 'mage', 'support'].map((j) => (r.boss[j] ? `${f2(r.boss[j])} (${f2(r.bRel[j])})` : '-')).join(' | ')} | ${JOBS.map((j) => (r.aoe[j] ? `${f2(r.aoe[j])} (${f2(r.aRel[j])})` : '-')).join(' | ')} |`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  if (args.includes('--tune')) {
    console.log('before:'); print(table());
    const t = tune();
    console.log('after:'); print(table());
    if (t.short.length) console.log('AOE_K at its floor, the clear still over the rule:', JSON.stringify(t.short));
    if (args.includes('--write')) { writeCurveData(t); console.log('written: js/skillsv4/curvedata.js'); }
  } else print(table(args.length ? args.map(Number) : undefined));
}
