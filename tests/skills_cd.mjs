// Roy 05.11 (js/skillrules.js): the skill rules, campaign and BETA ONLINE.
//   1. only Charge before level 10 (both modes): every other skill asks for 10+; one owned below it (an older save) is locked;
//      online, a skill of no job (the shared path) is locked and off the bar, Charge stays
//   2. the archer's two starting skills (jobt1data.js FREE.archer) differ: Double Shot (one foe) and Ricochet Arrow (bounces)
//   3. every attack skill that is not an ultimate: cooldown 0 and 80% of its damage on master; ultimates, buffs, heals and
//      summons keep cooldown and damage (compared with the branch's start, unpacked next to it: jobs_testkit.js masterTree)
//   4. a skill never goes faster than its animation, nor faster than one basic blow (the shared gate); attack speed shortens
//      the gate; ultimates and buffs keep their own cooldowns
//   5. a skill's own blows give no mana back (with no cooldowns, multi-hit skills in a pack would cast for free); no page errors
// Usage: PORT=<free port> node tests/skills_cd.mjs   (serves the branch on PORT and its start commit on PORT+1; ~4 minutes)
import { execSync } from 'node:child_process';
import { ROOT, serve, masterTree, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +process.env.PORT || 8941;
const base = process.env.BASE || 'eef0dd3'; // the commit before the skills-cd change
const MDIR = process.env.MDIR || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/skills_cd_master';
const R = await import('../js/skillrules.js');
const CS = await import('../js/campsta.js'); // (Roy 06.12: campaign cooldowns x .7, rounded: campsta.js campCd)
const servers = [await serve(ROOT, PORT), await serve(await masterTree(base, MDIR), PORT + 1)];
const browser = await browserUp();
const allErrors = [];

// what each skill is (read in the page, after the online jobs' refresh at that level)
const snap = (page) => page.evaluate(async () => {
  const { SKILLS } = await import('/js/weapons.js'); let R = null; try { R = await import('/js/skillrules.js'); } catch { /* master */ }
  const g = __g; for (let i = 0; i < 2; i++) { g.jobs?.refresh?.(true); g.jobT1?.refresh?.(true); g.mage?.refresh?.(true); g.jobArcher?.refresh?.(); g.jobRogue?.refresh?.(true); await new Promise((r) => setTimeout(r, 600)); }
  const out = {};
  for (const [id, s] of Object.entries(SKILLS)) out[id] = { cd: s.cd, power: s.power, wave: s.wavePower, burn: s.burn, poison: s.poison, ult: !!s.ult, cls: R ? R.skillClass(s) : null, unlock: s.unlock, lvl: s.cat?.lvl, beu: (s.cat?.hits || []).map((h) => h.beu), mana: s.mana, cap: R?.capOf ? R.capOf(s) : 1 }; // (cap: Roy 21.11, the campaign's damage cap, skillcap.js; 1 elsewhere)
  return out;
});

// her own damage unit (weapon x power x the stat layer, as js/online/jobt1.js refresh reads it): ONLINE a job skill's burn / poison is
// a share of the skill's budget in HER numbers (jobt1.js: B x K x share x unit / time), so it moves with the weapon and the stats the
// dev start gives her (WEAPONS 200 16.11, the jobless 72 STR of jobs84 11.11), not with the skill rules; compared per unit below
const unitOf = (page) => page.evaluate(async () => { const { skillBase } = await import('/js/rpg.js'), g = __g, H = g.hero, W = H.W; return W ? skillBase(W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1) : 1; });

for (const mode of ['campaign', 'online']) {
  const lvl = 40;
  const A = await openGame(browser, PORT, { mode, lvl, label: 'branch ' + mode });
  const B = await openGame(browser, PORT + 1, { mode, lvl, label: 'master ' + mode });
  const now = await snap(A.page), was = await snap(B.page);
  const uK = mode === 'online' ? (await unitOf(A.page)) / (await unitOf(B.page)) : 1; // (her unit now / on master)
  await B.ctx.close(); allErrors.push(...B.errors.map((e) => 'master: ' + e));

  // ---- 1. levels
  const lvInfo = await A.page.evaluate(async () => {
    const { SKILLS } = await import('/js/weapons.js'), ST = await import('/js/skilltree.js'), J = (await import('/js/online/jobskills.js')).JOB_SKILLS;
    const low = Object.values(SKILLS).filter((s) => !s.ult && !s.mount && !s.switchMain && Math.min(ST.skillLevel(s.id), J[s.id]?.lvl ?? 999, s.unlock || 1) < 10).map((s) => s.id);
    return { low, charge: ST.skillLevel('charge') };
  });
  // online, Skills v4 (shipped ON 16.11, CHANGE_LEDGER "Skills v4 and Weapons 200 shipped ON online"; js/skillsv4/kit.js): Salmon
  // Toss (SKL-000) is everyone's from the start, in Charge's place (legacy.js: it replaces the tutorial's first skill)
  const first = mode === 'online' ? ['SKL-000', 'charge'] : ['charge'];
  ok(`${mode}: only Charge${mode === 'online' ? ' and Salmon Toss, the v4 skill in its place,' : ''} opens under level 10`, JSON.stringify([...lvInfo.low].sort()) === JSON.stringify(first) && lvInfo.charge === 1, lvInfo.low);
  const lock = await A.page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player; Object.defineProperty(g, 'townPeace', { get: () => false, set() {}, configurable: true }); const lv0 = H.level; H.level = 5; H.mp = H.maxMp; H.cds = {}; H.gcd = 0; p.skillT = -1;
    for (const id of ['charge', 'whirl', 'skill_001']) if (!H.skills.includes(id)) H.skills.push(id);
    const whirl = g.castSkillId('whirl'); H.cds = {}; H.gcd = 0; p.skillT = -1;
    const path = g.castSkillId('skill_001'); H.cds = {}; H.gcd = 0; p.skillT = -1;
    const charge = g.castSkillId('charge');
    const inv = g.invData().skills.find((s) => s.id === 'whirl');
    H.level = lv0; H.cds = {}; H.gcd = 0;
    return { whirl, path, charge, invLearned: inv.learned, note: inv.note?.en || '' };
  });
  if (mode === 'campaign') ok('campaign: level 5, an owned Whirl / Titan Knuckle are locked ("opens at level 10"), Charge casts', !lock.whirl && !lock.path && lock.charge && !lock.invLearned && /level 10/.test(lock.note), lock);
  else {
    ok('online: level 5, a shared skill is locked (no shared path online), Charge casts', !lock.whirl && !lock.path && lock.charge && !lock.invLearned, lock);
    const gen = await A.page.evaluate(() => { const g = __g, H = g.hero; H.slots[0] = 'whirl'; g.jobs.refresh(); const L = g.jobs.skillLock; return { bar: H.slots.includes('whirl'), w: L('whirl'), p: L('skill_001'), c: L('charge'), j: L('arc_double_shot') !== 'general' }; });
    ok('online: whirl / skill_001 locked "general" and off the bar; Charge and job skills are not "general"', !gen.bar && gen.w === 'general' && gen.p === 'general' && gen.c !== 'general' && gen.j, gen);
    const shop = await A.page.evaluate(async () => {
      const g = __g, T = await import('/js/terrain.js'), out = [];
      for (const [place, P] of Object.entries(T.PLACES)) { if (!['town', 'village', 'city', 'home'].includes(P.kind)) continue;
        for (const role of ['priest', 'trader']) { const npc = { role, place, key: place + role, S: { cx: P.x, cz: P.z, id: place } }; try { for (const o of g.shops.stock(npc)) if (o.kind === 'skill') out.push(o.id); } catch (e) { out.push('ERR ' + e.message); } } }
      return [...new Set(out)];
    });
    const J = (await import('../js/online/jobskills.js')).JOB_SKILLS;
    ok('online: no priest or trader sells a skill of no job', shop.every((id) => J[id]), shop.filter((id) => !J[id]));
  }

  // ---- 2. the archer's starting pair
  if (mode === 'online') {
    const arc = await A.page.evaluate(async () => {
      const { SKILLS } = await import('/js/weapons.js'), { FREE } = await import('/js/online/jobt1data.js');
      return FREE.archer.map((id) => { const s = SKILLS[id], e = s?.cat; return { id, tgt: e?.tgt, n: e?.hits?.length, others: !!e?.hits?.some((h) => h.cond === 'others'), cap: e?.cap, name: s?.name, desc: s?.desc, lvl: s?.unlock }; });
    });
    const [a, b] = arc;
    ok('online: the archer\'s two starting skills differ (shape, targets, names), both level 10, words in he/en/es', a && b && a.tgt !== b.tgt && a.others !== b.others && a.name.en !== b.name.en && a.lvl === 10 && b.lvl === 10 && b.name.es && b.desc.es && b.name.he && b.desc.he, arc);
  }

  // ---- 3. cooldowns and damage against master
  const bad = [], counts = {};
  for (const [id, s] of Object.entries(now)) {
    const m = was[id]; counts[s.cls] = (counts[s.cls] || 0) + 1; if (!m) continue;
    const near = (x, y) => (x == null && y == null) || Math.abs((+x || 0) - (+y || 0)) <= 1e-6 + Math.abs(+y || 0) * 1e-3;
    if (s.cls === 'attack') {
      if (s.cd !== 0) bad.push(id + ' cd ' + s.cd);
      for (const f of ['power', 'wave', 'burn', 'poison']) if (m[f] && !near(s[f], m[f] * R.ATTACK_DMG_MUL * s.cap) && !((f === 'burn' || f === 'poison') && uK !== 1 && Math.abs(s[f] / (m[f] * R.ATTACK_DMG_MUL * s.cap * uK) - 1) < .005)) bad.push(`${id} ${f} ${s[f]} vs master ${m[f]}${uK !== 1 ? ' (her unit x' + uK.toFixed(4) + ')' : ''}`);
      if (JSON.stringify(s.beu) !== JSON.stringify(m.beu) && id !== 'arc_piercing_arrow') bad.push(id + ' hits changed');
    } else if (s.cls === 'mobility') { if (s.cd !== 0) bad.push(id + ' (move) cd ' + s.cd); }
    else {
      const wantCd = mode === 'campaign' && m.cd > 0 && s.cls !== 'system' ? CS.campCd(m.cd) : m.cd; // (Roy 06.12: the campaign reads a kept cooldown x .7, rounded)
      if (!near(s.cd, wantCd)) bad.push(`${id} (${s.cls}) cd ${s.cd} vs ${wantCd}`);
      // (online `dash` is the rogue's Hermes' Stride, a speed blessing with no damage since Roy 09.11, CHANGE_LEDGER "Rogue job 1:
      // the winged-boot skill (Hermes' Stride) gives speed only": its power is gone on purpose)
      for (const f of ['power', 'wave', 'burn', 'poison']) if (m[f] && !near(s[f], m[f] * s.cap) && !(mode === 'online' && id === 'dash' && f === 'power' && s[f] == null)) bad.push(`${id} (${s.cls}) ${f} ${s[f]} vs ${m[f]}`);
    }
  }
  ok(`${mode}: attack skills cooldown 0 and damage x0.8 of master (x the campaign's damage cap, Roy 21.11, where a skill has one); moves cooldown 0; ultimates, buffs, heals, summons as on master`, !bad.length, bad.slice(0, 12));
  console.log('      classes', JSON.stringify(counts));
  // the blows a catalog attack lands, live: 80% of beu x k through skillcore.strike, an ultimate's 100%
  const live = await A.page.evaluate(async () => {
    const g = __g, { SKILLS } = await import('/js/weapons.js'); const core = g.skillCore; const seen = [];
    const h0 = g.hitEnemy; g.hitEnemy = (e, mul) => { seen.push(mul); return true; };
    const fake = { pos: g.player.pos.clone(), dead: false, state: 'idle', hidden: false, hp: 1e9, maxHp: 1e9, level: 1, T: {}, damage() { return true; } };
    const one = (id) => { seen.length = 0; const s = SKILLS[id]; const c = { s, id, k: 1.5, e: s.cat, done: false, hitsOn: new Map() }; try { core.strike(c, fake, 1, {}); } catch (err) { return 'err ' + err.message; } return seen[0]; };
    const { capOf } = await import('/js/skillrules.js'); const r = { attack: one('skill_003') / capOf(SKILLS.skill_003), ult: one('skill_085') / capOf(SKILLS.skill_085) }; g.hitEnemy = h0; return r; // (Roy 21.11: the campaign's damage cap taken out)
  });
  ok(`${mode}: live strike: an attack skill lands 0.8 x beu x k, an ultimate 1 x (x its damage cap)`, Math.abs(live.attack - 1.2) < 1e-9 && Math.abs(live.ult - 1.5) < 1e-9, live);

  // with no cooldowns, a skill's own blows give no mana back (basic blows still +2): nothing casts for free
  const mana = await A.page.evaluate(() => {
    const g = __g, H = g.hero; const fake = { pos: g.player.pos.clone(), dead: false, state: 'idle', hidden: false, hp: 1e9, maxHp: 1e9, level: 1, T: {}, damage() { return true; }, slowBy() {}, addDot() {} };
    H.mp = 10; g.hitEnemy(fake, 1, false, g.player.pos, {}); const afterSkill = H.mp; g.basicHit(fake, 1, false, g.player.pos, {}); return { afterSkill, afterBasic: H.mp };
  });
  ok(`${mode}: a skill's blow gives no mana back, a basic blow +2`, mana.afterSkill === 10 && mana.afterBasic === 12, mana);

  // ---- 4. the animation and the shared gate
  const gate = await A.page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player, { SKILLS } = await import('/js/weapons.js'), SK = await import('/js/skills.js');
    g.enemies.length = 0; Object.defineProperty(g, 'townPeace', { get: () => false, set() {}, configurable: true });
    const want = ['charge', 'whirl', 'fate'];
    const ult = H.skills.find((s) => SKILLS[s]?.ult) || 'oath'; if (!H.skills.includes(ult)) H.skills.push(ult);
    for (const id of want) if (!H.skills.includes(id)) H.skills.push(id);
    const lock = g.jobs?.skillLock; if (g.jobs) g.jobs.skillLock = () => null; // (online: the test reaches past the job lock; the rules are the same)
    const reset = () => { H.cds = {}; H.gcd = 0; H.mp = 1e6; H.maxMp = Math.max(H.maxMp, 1e6); if (p.skillT >= 0) SK.interruptSkill(g, 'test'); p.skillT = -1; p.atk = -1; p.roll = -1; };
    const out = {};
    reset(); const gap = SK.skillGate(H);
    out.gap = gap; out.first = g.castSkillId('charge'); out.gcd = H.gcd; out.otherAtOnce = g.castSkillId('whirl');
    H.gcd = 0; out.sameBeforeAnim = g.castSkillId('charge'); // (the gate open, its own animation still running)
    H.cds.charge = 0; H.gcd = 0; out.otherAfterGate = g.castSkillId('whirl'); out.whirlWait = H.cds.whirl; out.whirlDur = SKILLS.whirl.dur;
    reset(); out.buff = g.castSkillId('fate'); out.buffCd = H.cds.fate; out.buffCdRule = SKILLS.fate.cd;
    reset(); out.ult = g.castSkillId(ult); out.ultCd = H.cds[ult]; out.ultRule = SKILLS[ult].cd;
    // attack speed shortens the gate
    reset(); const t0 = H.temp; H.temp = { ...(H.temp || {}), atkSpeed: ((H.temp || {}).atkSpeed || 0) + .5 }; out.gapFast = SK.skillGate(H); H.temp = t0; out.gapBack = SK.skillGate(H);
    // the game clock: after the gate's time the other skill goes
    reset(); g.castSkillId('charge'); const tA = g.time; while (H.gcd > 0 && g.time - tA < 3) await new Promise((r) => setTimeout(r, 30)); out.waited = g.time - tA;
    // online, Skills v4 (ON since 16.11, js/skillsv4/online.js: her skills are her kit's v4 skills plus the system ones) takes the
    // hand-pushed old Whirl out of H.skills within a frame or two; the gate is what is tested here, so she is handed it again
    if (!H.skills.includes('whirl')) H.skills.push('whirl');
    out.afterReal = g.castSkillId('whirl');
    reset(); if (g.jobs) g.jobs.skillLock = lock;
    return out;
  });
  ok(`${mode}: a cast closes the shared gate for one basic blow (${gate.gap?.toFixed?.(3)} s); another skill at once is refused`, gate.first && Math.abs(gate.gcd - gate.gap) < 1e-9 && !gate.otherAtOnce && gate.gap > .1 && gate.gap < 1.5, gate);
  ok(`${mode}: the same skill cannot cut its own animation; another one can once the gate is open, and waits its own animation (${gate.whirlDur} s)`, !gate.sameBeforeAnim && gate.otherAfterGate && Math.abs(gate.whirlWait - Math.max(R.CAST_GAP_MIN, gate.whirlDur)) < 1e-9, gate);
  ok(`${mode}: +50% attack speed shortens the gate (${gate.gapBack?.toFixed?.(3)} -> ${gate.gapFast?.toFixed?.(3)} s)`, gate.gapFast < gate.gapBack - .01, gate);
  ok(`${mode}: a buff and an ultimate keep their own cooldowns`, gate.buff && gate.buffCd > 1 && Math.abs(gate.buffCd - gate.buffCdRule) < 1e-9 && gate.ult && gate.ultCd >= 60 && gate.ultCd === gate.ultRule, gate);
  ok(`${mode}: on the game clock the gate opens after about one basic blow`, gate.afterReal && gate.waited >= gate.gap * .8 && gate.waited < gate.gap + .6, gate);

  // ---- 5. the HUD: no cooldown line for a skill without one
  const tip = await A.page.evaluate(() => { const g = __g, H = g.hero; H.slots[0] = 'charge'; H.cds = {}; g.syncHud(true); const el = document.querySelector('.slot.skill[data-i="0"]'); el?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true })); el?.dispatchEvent(new MouseEvent('pointerenter', { bubbles: true })); const t = document.getElementById('sktip'); return t ? t.innerHTML : ''; });
  ok(`${mode}: the bar's tooltip shows no cooldown line for Charge`, !tip || !/Cooldown/.test(tip), tip.slice(0, 200));
  await sleep(300);
  allErrors.push(...A.errors);
  await A.ctx.close();
}
ok('no page errors', !allErrors.length, allErrors.slice(0, 3));
await browser.close(); for (const s of servers) s.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
