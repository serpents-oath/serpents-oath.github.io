// Round 28 pacing sim (node ESM):  node tests/pacing_sim.mjs   (round 30: levels to 300; R28_JS=<js dir> reads another tree)
// Prints the 1-300 balance table, the exp curve, the story-pace table, the stage-5/6 wall numbers and the past-100 ladder.
// Reads the real formulas (js/pacing.js, js/progress.js) and the real quest levels (js/quests.js).
import fs from 'node:fs';
const ROOT = process.env.R28_JS || new URL('../js', import.meta.url).pathname;
const P = await import(ROOT + '/pacing.js'), PR = await import(ROOT + '/progress.js');
const { heroStats, monsterStats, monsterHpLevel, underLevelMul, expFor, killExp, EXP_RATE } = P;
const { weaponDmgRef, GRADES, CHAPTER_LEVEL, MAX_LEVEL, ladderGap } = PR;
const f0 = (x) => Math.round(x).toLocaleString('en'), f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
// ---- assumptions (stated, not measured): one effective weapon hit per second (swing rate x uptime, skills ~ crits), a bare
// hero, and gear survivability of an on-level set (normal +25%, epic +50%, legendary +80%)
const HITS_PER_S = 1, SURV = [1.25, 1.5, 1.8], BLOW_S = 2.4, KILLS_PER_H = 300, AVG_EXPMUL = 1.3;
const REG = { hp: 40, dmg: 11 }, ELITE = { hp: 150, dmg: 20 }; // a skeleton and a cyclops: the middle of the bestiary
const BOSS = { hades: { hp: +(process.env.HADES_HP || 850), dmg: +(process.env.HADES_DMG || 22) }, kampe: { hp: 714 * 1.1, dmg: 22 * 1.1 }, echo: { hp: 700, dmg: 21 } };
const hit = (L, g = 0) => weaponDmgRef(L) * heroStats(L).power * GRADES[g].mul;
const dieHits = (L, mon, g = 0, heroL = L) => 100 * (heroStats(L).maxHp / 100) * SURV[g] / (mon.dmg * underLevelMul(L, heroL)) * 1; // blows to fall (guard already inside monster dmg)
const row = (...c) => c.map((x, i) => String(x).padStart(i ? 11 : 5)).join('');
const LV = [1, 5, 10, 20, 30, 50, 75, 100, 125, 150, 200, 250, 300];

console.log('=== 1. per-level table (regular = base 40hp/11dmg, elite = 150/20, day, kills=0) ===');
console.log(row('L', 'heroHP', 'heroMP', 'power', 'hitN', 'hitE', 'hitL', 'regHP', 'regDmg', 'eliHP', 'eliDmg', 'bossHP*', 'hkN', 'hkE', 'hkL', 'hkElN', 'dieN', 'dieE', 'dieL', 'elDieN', 'exp/k', 'kills/Lv'));
for (const L of LV) {
  const s = heroStats(L), r = monsterStats(REG, L), e = monsterStats(ELITE, L), b = monsterStats({ hp: 700, dmg: 22 }, L, { boss: true });
  const hk = (m, g) => m.hp / hit(L, g);
  const die = (m, g) => heroStats(L).maxHp * SURV[g] / (m.dmg * (1 - s.guard));
  const ek = Math.round(killExp(L, AVG_EXPMUL) * EXP_RATE);
  console.log(row(L, s.maxHp, s.maxMp, f1(s.power), f0(hit(L, 0)), f0(hit(L, 1)), f0(hit(L, 2)), f0(r.hp), f0(r.dmg), f0(e.hp), f0(e.dmg), f0(b.hp), f1(hk(r, 0)), f1(hk(r, 1)), f1(hk(r, 2)), f1(hk(e, 0)), f1(die(r, 0)), f1(die(r, 1)), f1(die(r, 2)), f1(die(e, 0)), ek, f0(expFor(L) / ek)));
}
console.log(' (hkN/E/L = hits to kill a regular with a level-matched Normal/Epic/Legendary weapon; hkElN = elite w/ Normal; dieN/E/L = regular blows to fall with a matching Normal/Epic/Legendary set, elDieN = elite blows w/ Normal; bossHP* = a base-700 boss; exp/k includes EXP_RATE .7 and avg expMul 1.3)');

console.log('\n=== 2. exp curve ===');
let cum = 0, hrs = 0; const marks = new Set([2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 100, 101, 110, 125, 150, 175, 200, 250, 300]); const cumAt = {};
for (let L = 1; L < MAX_LEVEL; L++) {
  const ek = killExp(L, AVG_EXPMUL) * EXP_RATE, kills = expFor(L) / ek; cum += expFor(L); hrs += kills / KILLS_PER_H; cumAt[L + 1] = { cum, hrs, kills };
}
for (const L of [...marks]) { const c = cumAt[L]; if (c) console.log(`  reach L${String(L).padEnd(3)} needs ${f0(expFor(L - 1)).padStart(10)} cumExp ${f0(c.cum).padStart(13)}  kills for the last level ${f0(c.kills).padStart(5)}  grind-only hours ${f1(c.hrs).padStart(6)}`); }
console.log(`  (grind-only = kills at ${KILLS_PER_H}/h at on-level monsters, no quests; quests/bosses/pickups only shorten it)`);

console.log('\n=== 3. bosses (expected hero level, level-matched Normal weapon, 1 effective hit/s) ===');
const bossRows = [['hadesLord', BOSS.hades, 9, 8], ['kampe', BOSS.kampe, 8, 7], ['isleEcho', BOSS.echo, 12, 11]];
for (const [n, b, bl, hl] of bossRows) {
  const m = monsterStats(b, bl, { boss: true }), hp = m.hp, ttk = hp / (hit(hl, 0) * HITS_PER_S);
  const eff = heroStats(hl).maxHp * SURV[0] / (m.dmg * underLevelMul(bl, hl) * (1 - heroStats(hl).guard)), eff2 = heroStats(hl).maxHp / (m.dmg * underLevelMul(bl, hl) * (1 - heroStats(hl).guard));
  const under = heroStats(hl - 4).maxHp / (m.dmg * underLevelMul(bl, hl - 4) * (1 - heroStats(hl - 4).guard));
  console.log(`  ${n.padEnd(10)} lvl ${bl} vs hero ${hl}: hp ${f0(hp)}  TTK ${f0(ttk)} s (Epic ${f0(hp / hit(hl, 1))}, Legendary ${f0(hp / hit(hl, 2))})  blow ${f0(m.dmg)}  hero falls in ${f1(eff2)} blows bare / ${f1(eff)} geared = ${f0(eff2 * BLOW_S)}-${f0(eff * BLOW_S)} s of blows; hero 4 levels short: ${f1(under)} blows, TTK ${f0(hp / (hit(hl - 4, 0) * HITS_PER_S))} s`);
}
for (const [n, lv, base, o] of [['giant heifer (quest L50, elite)', 50, { hp: 300, dmg: 24, expMul: 10 }, { boss: true, elite: true }], ['giant knight (L70)', 70, { hp: +(process.env.KNIGHT_HP || 960), dmg: 100, expMul: 50 }, { boss: true }], ['roamer erymanthos (boar, L~10)', 10, { hp: 700, dmg: 30, expMul: 14 }, { boss: true }]]) {
  const m = monsterStats(base, lv, o);
  console.log(`  ${n.padEnd(34)} hp ${f0(m.hp)}  TTK ${f0(m.hp / (hit(lv, 0) * HITS_PER_S))} s at hero L${lv} Normal / ${f0(m.hp / (hit(lv, 2) * HITS_PER_S))} s Legendary  blow ${f0(m.dmg)} = ${f1(heroStats(lv).maxHp * SURV[0] / (m.dmg * (1 - heroStats(lv).guard)))} blows to fall  exp ${f0(m.exp * EXP_RATE)}`);
}

console.log('\n=== 4. story pace ===');
// the story's fights, per chapter: [count, level, avg expMul]; bosses: [level, expMul]. g.stage during prologue/ch1 = 0, ch2 = 1, ch3 = 2, ch4 = 3
const CH = [
  { n: 'prologue', stage: 0, fights: [], boss: [] },
  { n: 'ch1', stage: 0, fights: [[7, 1, 1]], boss: [] },
  { n: 'ch2', stage: 1, fights: [[9, 3, 1], [3, 3, 2]], boss: [] },
  { n: 'ch3', stage: 2, fights: [[5, +(process.env.C3 || 7), 1], [7, 8, 1], [6, 8, 1], [5, 8, 1]], boss: [[9, 12], [8, 15]] },
  { n: 'ch4', stage: 3, fights: [[7, 11, 1], [5, 11, 1.8]], boss: [[12, 15]] },
];
const quests = [...fs.readFileSync(ROOT + '/quests.js', 'utf8').matchAll(/\blvl: *(\d+)/g)].map((m) => +m[1]).filter((l) => l <= 30);
const INCID_BY = [8, 30, 30, 30, 30], INCID = +(process.env.INCID || 30); // wild kills along the way per chapter (the road is lined with them), at the chapter's floor +1
function runStory(sideShare) {
  let L = 1, exp = 0; const out = []; const done = new Set();
  const give = (n) => { exp += n * (P.expBoost ? P.expBoost(L) : 1); while (L < MAX_LEVEL && exp >= expFor(L)) { exp -= expFor(L); L++; } }; // (Roy 2.11: x1.5 up to level 10)
  CH.forEach((c, ci) => {
    for (const [cnt, lv, mul] of c.fights) for (let i = 0; i < cnt; i++) give(killExp(lv, mul) * EXP_RATE);
    for (const [lv, mul] of c.boss) give(killExp(lv, mul) * EXP_RATE);
    for (let i = 0; i < (process.env.INCID ? INCID : INCID_BY[ci]); i++) give(killExp(CHAPTER_LEVEL[c.stage] + 1, AVG_EXPMUL) * EXP_RATE);
    if (sideShare) { // side quests: a share of those the hero is already level enough for (re-checked a few times as levels come)
      for (let pass = 0; pass < (sideShare >= 1 ? 2 : 1); pass++) quests.forEach((ql, qi) => { if (!done.has(qi) && ql <= L && (qi % 100) / 100 < sideShare) { done.add(qi); give((P.questExp ? P.questExp(ql) : expFor(ql) * .45) * EXP_RATE); } });
    }
    out.push({ ch: c.n, L, exp });
  });
  return out;
}
const story = runStory(0), side = runStory(.5), allq = runStory(1);
console.log('  chapter   wildFloor  fightLv | hero lvl after: story-only | +50% side quests | +all quests');
CH.forEach((c, i) => console.log(`  ${c.n.padEnd(9)} ${String(CHAPTER_LEVEL[c.stage]).padStart(8)} ${String(c.fights.length ? Math.max(...c.fights.map((x) => x[1])) : '-').padStart(8)}   |  ${String(story[i].L).padStart(14)} | ${String(side[i].L).padStart(17)} | ${String(allq[i].L).padStart(11)}`));
const Ls = story[story.length - 1].L, Lq = side[side.length - 1].L, La = allq[allq.length - 1].L;
console.log(`  L_story = ${Ls} (story only + ${INCID} incidental kills/chapter), ${Lq} with half the side quests, ${La} with all quests (quests top out at L${Math.max(...quests)}: ${quests.length} of them)`);

console.log('\n=== 5. the wall (chapters past ch4) ===');
console.log('  CHAPTER_LEVEL =', JSON.stringify(CHAPTER_LEVEL));
// grinding at the floor: every wild monster is at least the floor level (caves keep their own), a kill takes 6 s + 1.3 s per hit it needs
// (Normal on-level weapon of the hero's level), stretched by the extra blows it lands; exp per kill is that of the floor's level
function grindHours(from, floor, g = 0) {
  let h = 0;
  for (let l = from; l < floor; l++) {
    const m = monsterStats(REG, Math.max(l, floor)), hk = m.hp / hit(l, g), secs = (6 + 1.3 * hk) * underLevelMul(Math.max(l, floor), l);
    h += expFor(l) / (killExp(Math.max(l, floor), AVG_EXPMUL) * EXP_RATE) * secs / 3600;
  }
  return h;
}
for (const st of [4, 5, 6]) {
  const fl = CHAPTER_LEVEL[st]; if (fl == null) continue;
  const gapS = fl - Ls, gapQ = fl - La, m = monsterStats(REG, fl), at = (l) => `hk ${f1(m.hp / hit(l, 0))}, falls in ${f1(heroStats(l).maxHp * SURV[0] / (m.dmg * underLevelMul(fl, l) * (1 - heroStats(l).guard)))} blows`;
  console.log(`  stage ${st}: floor L${fl} = L_story ${gapS >= 0 ? '+' : ''}${gapS} = all-quests ${gapQ >= 0 ? '+' : ''}${gapQ}`);
  console.log(`      regular at floor vs hero at L_story (${Ls}): ${at(Ls)}, blows x${f1(underLevelMul(fl, Ls))};  vs hero at all-quests level (${La}): ${at(La)}`);
  console.log(`      grind to reach the floor: ${f1(grindHours(La, fl))} h with a Normal weapon / ${f1(grindHours(La, fl, 2))} h Legendary, after every quest; ${f1(grindHours(Ls, fl))} h from story-only (assumes grinding AT the floor: no easier ground)`);
}

console.log('\n=== 6. past level 100: the level-150 legendary set (weapon edge = rpg.js weaponEdge on the ladder\'s own slope) ===');
const edge = (il, ml) => { const from = il + 3; if (ml <= from) return 1; const gp = ladderGap(from, ml); return gp > 0 ? Math.max(.25, 1 - gp * .07) : 1; };
console.log(row('monL', 'w150N', 'w150L', 'w150L+edge', 'onLvlN', 'regHP', 'hk150L', 'hkOnN', 'dieBare', 'dieL150'));
for (const ml of [100, 130, 150, 160, 175, 190, 200, 225, 250, 300]) {
  const hL = Math.max(ml, 150), r = monsterStats(REG, ml), hit150L = weaponDmgRef(150) * heroStats(hL).power * GRADES[2].mul * edge(150, ml), hitOn = weaponDmgRef(ml) * heroStats(hL).power;
  const s = heroStats(hL), die = (surv) => s.maxHp * surv / (r.dmg * (1 - s.guard));
  console.log(row(ml, f0(weaponDmgRef(150)), f0(weaponDmgRef(150) * GRADES[2].mul), f1(edge(150, ml)), f0(weaponDmgRef(ml)), f0(r.hp), f1(r.hp / hit150L), f1(r.hp / hitOn), f1(die(1)), f1(die(ml <= 175 ? SURV[2] : 1 + (SURV[2] - 1) * Math.max(0, 1 - (ml - 150) / 150)))));
}
console.log('  (hero at max(monL,150); w150N/L = level-150 Normal / Legendary weapon hit before power; hk150L = hits to kill a regular with the');
console.log('   level-150 Legendary incl. its edge, hkOnN = with an on-level Normal; dieL150 ~ blows to fall in the level-150 Legendary set, its share fading past 175)');
console.log('  ladder: a level is worth x' + (weaponDmgRef(101) / weaponDmgRef(100)).toFixed(3) + ' past 100 (x' + (weaponDmgRef(100) / weaponDmgRef(99)).toFixed(3) + ' below); a 150 Legendary = an on-level Normal at L' + (() => { let l = 150; while (weaponDmgRef(l + 1) <= weaponDmgRef(150) * GRADES[2].mul) l++; return l; })());

// ---- 7. BETA ONLINE: the online world's own area levels (js/online/levels.js) against the online pacing (js/online/pacing.js)
// Skipped when the tree has no online level map. ONLINE=0 skips it (it builds the terrain: a few seconds).
if (process.env.ONLINE !== '0' && fs.existsSync(ROOT + '/online/levels.js')) {
  const T = await import(ROOT + '/terrain.js'), OL = await import(ROOT + '/online/levels.js'), OP = await import(ROOT + '/online/pacing.js');
  T.initTerrain();
  let bad = 0; const check = (name, cond, info = '') => { if (!cond) bad++; console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
  console.log('\n=== 7. online world: area levels (online/levels.js) ===');
  // each shop town: the level of the land round it (a ring 250 m out), against what its shops sell
  const ring = (p, r = 250) => { const a = []; for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, x = p.x + Math.cos(t) * r, z = p.z + Math.sin(t) * r; if (T.heightAt(x, z) > 1) a.push(OL.onlineLevelAt(x, z)); } return a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN; };
  let prev = 0, order = true;
  console.log('  town          area  shop tier   (area = mean level of the land 250 m round it)');
  for (const S of OP.SHOP_TIERS) {
    const p = T.PLACES[S.town], L = ring(p);
    console.log(`  ${S.town.padEnd(12)} ${f1(L).padStart(5)}   ${S.levels[0]}-${S.levels[1]}`);
    if (L < prev - 1) order = false; prev = L;
    if (S.town !== 'elaia' && S.town !== 'athenai') check(`${S.town}: the land round it (${f1(L)}) sits in its shop's band or just under it`, L >= S.levels[0] - 6 && L <= S.levels[1], `${S.levels[0]}-${S.levels[1]}`);
  }
  check('the shop towns rise in the audit\'s order', order);
  const st = OL.startPoint(); let maxStart = 0; for (let r = 0; r <= 500; r += 50) for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; maxStart = Math.max(maxStart, OL.onlineLevelAt(st.x + Math.cos(t) * r, st.z + Math.sin(t) * r)); }
  check('levels 1-5 round the starting hamlet (500 m)', maxStart <= 5, 'max ' + maxStart);
  // the whole land: how much of it carries each band (100 m samples)
  const H = T.HALF, bands = [[1, 9], [10, 29], [30, 59], [60, 99], [100, 149], [150, 199], [200, 249], [250, 300]], cnt = bands.map(() => 0); let n = 0, home100 = 0, homeN = 0, isl = 0, islN = 0, top = 0;
  const AN = Object.entries(OL.ANCHORS).map(([id, L]) => ({ id, L, x: T.PLACES[id].x, z: T.PLACES[id].z })), strayHi = [], strayLo = [];
  const nearA = (x, z) => AN.reduce((b, a) => Math.hypot(x - a.x, z - a.z) < Math.hypot(x - b.x, z - b.z) ? a : b);
  for (let x = -H; x < H; x += 100) for (let z = -H; z < H; z += 100) {
    if (T.heightAt(x, z) <= 1) continue; const L = OL.onlineLevelAt(x, z); n++; top = Math.max(top, L);
    cnt[bands.findIndex(([a, b]) => L >= a && L <= b)]++;
    if (OL.isHomeLand(x, z)) {
      homeN++; if (L <= 100) { home100++; continue; }
      // past 100 on the mainland: only in its far regions (nearest place 100+), on the Olympus massif, a peak, the map's edge,
      // or a border where it blends (up to 115)
      const a = nearA(x, z), olym = Math.hypot(x - T.PLACES.olympus.x, z - T.PLACES.olympus.z) < 1300;
      if (!(a.L >= 100 || olym || T.heightAt(x, z) > OL.PEAK_H0 || Math.max(Math.abs(x), Math.abs(z)) / H > OL.EDGE0 || L <= 115)) strayHi.push(`${x},${z} L${L} by ${a.id}`);
    } else if (Math.hypot(x - st.x, z - st.z) > OL.ISLAND_NEAR) { islN++; if (L >= 100) isl++; else strayLo.push(`${x},${z} L${L}`); }
  }
  console.log('  share of the land by level: ' + bands.map(([a, b], i) => `${a}-${b} ${(cnt[i] / n * 100).toFixed(0)}%`).join(', '));
  check('the mainland (with Crete and Rhodes) is mostly 1-100', home100 / homeN > .7, (home100 / homeN * 100).toFixed(0) + '%');
  check('where the mainland passes 100 it is a far region (Epirus, past Pindus), Olympus, a peak or the edge', !strayHi.length, strayHi.slice(0, 6).join(' | '));
  check(`the other islands are all 100 and up (beyond the start's own waters, ${OL.ISLAND_NEAR} m)`, isl === islN, `${isl}/${islN} ` + strayLo.slice(0, 6).join(' | '));
  check('the hardest places reach 250-300 (and nothing passes 300)', cnt[7] > 0 && top <= 300, `${cnt[7]} samples, top ${top}`);
  // monsters at those levels: the fight stays the same length (hits to kill, blows to fall) at every level, from the formulas
  console.log('  monster (regular, day) by area level: HP, blow, EXP a kill, hits to kill with an on-level Normal weapon, blows to fall (bare)');
  const hk = [], dh = [];
  for (const L of [1, 5, 10, 20, 30, 50, 75, 100, 150, 200, 250, 300]) {
    const r = monsterStats(REG, L), s = heroStats(L), k = r.hp / hit(L, 0), d = s.maxHp / (r.dmg * (1 - s.guard)); hk.push(k); dh.push(d);
    console.log(`    L${String(L).padEnd(4)} hp ${f0(r.hp).padStart(9)}  blow ${f0(r.dmg).padStart(6)}  exp ${f0(r.exp).padStart(5)}  hits ${f1(k)}  falls in ${f1(d)}`);
  }
  check('hits to kill stay within a band at every level (1-300)', Math.max(...hk) / Math.min(...hk) < 2.2, hk.map(f1).join(' '));
  check('blows to fall stay within a band at every level (1-300)', Math.max(...dh) / Math.min(...dh) < 1.6, dh.map(f1).join(' '));
  // the online pacing's hours per band, against the campaign's EXP curve (the online game still uses it: its own is Phase E)
  console.log('  hours to climb each online band: online target (online/pacing.js) vs the campaign EXP curve at ' + KILLS_PER_H + ' on-level kills/h');
  for (const b of OP.BANDS) {
    let h = 0; for (let L = b.from; L < b.to; L++) h += expFor(L) / (killExp(L, AVG_EXPMUL) * EXP_RATE) / KILLS_PER_H;
    console.log(`    ${String(b.from).padStart(3)}-${String(b.to).padEnd(3)} target ${String(b.hours).padStart(4)} h   campaign curve ${f1(h).padStart(6)} h   x${f1(b.hours / h)} slower wanted`);
  }
  console.log('  (the online EXP curve that meets the targets is a later phase; the area levels above do not depend on it)');
  console.log(`  ONLINE LEVELS: ${bad ? bad + ' check(s) failed' : 'all checks ok'}`);
  if (bad) process.exitCode = 1;
}
