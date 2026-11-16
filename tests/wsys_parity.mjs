// WEAPONS 200, basic-attack parity (Roy 16.11, wsys item 4; js/weapons200/rules.js WEAPON_MUL / BASIC_SPELL, tools/weapons200_sim.mjs table D).
// Part 1 (node, seconds): the numbers. Part 2 (headless Chromium, the online dev start with ?weapons200=1): the game plays them.
//   PW_CORE=<.../playwright-core/index.mjs> PORT=<free port> node tests/wsys_parity.mjs        (NODE_ONLY=1: part 1 only)
//   node     data.js is what the manifest + rules give (the bows' blow x WEAPON_MUL); at 10 30 50 70 110 180 250 280 every job's simple
//            loadout (warrior two-hander, rogue dagger + charm, archer bow / crossbow) within +-5% of the warrior's two-hander, the
//            wizard's basic spell (damage path) up to 1.00 of it and her solo boss DPS at most .90 of the rogue's (Roy: the rogue ahead), her support path 50-65% of the damage path's, her wand's swing under .5;
//            Roy 16.11 18:27: the archer's solo boss DPS within +-5% of the rogue's, the warrior and the wizard under both (skills v4's
//            level curve owns it: tools/skillsv4_roles.mjs; rules.js ARCHER_BOSS 1), the crossbow .9-1 of the bow;
//            the trade-offs kept (sword + shield < two-hander, the heavy shield < it, two one-handers / two daggers / two two-handers
//            above); the spell's mana: a full pool lasts over a minute of casting at 10, regen covers it from 50
//   game     a WPN bow's blow = its catalog blow x 1.06; a basic spell (g.hitEnemy with basicMg) while holding a WPN wand lands x
//            BASIC_SPELL[tier], a skill's or a basic blow's as before; with today's wand: as before; a WPN bow's basic blow and a skill's
//            on a boss / an elite x ARCHER_BOSS (1 now: skills v4 owns the archer's boss strength), on a plain foe as before; a wand's at a boss as before
import { execFileSync } from 'node:child_process';
import { serve, browserUp, openGame, ROOT, ok, tally } from './jobs_testkit.mjs';
import * as R from '../js/weapons200/rules.js';
import { ROWS } from '../js/weapons200/data.js';
const S = await import('../tools/weapons200_sim.mjs');
const R4 = await import('../tools/skillsv4_roles.mjs');

let fresh = true; try { execFileSync('node', [ROOT + '/tools/weapons200_gen.mjs', '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
ok('node: data.js is current (manifest + rules.js with WEAPON_MUL)', fresh);
const D = S.tableD();
for (const r of D) {
  const ref = r.na['warrior two_hand'].after, simple = ['rogue dagger_charm', 'archer bow', 'archer crossbow'].map((k) => [k, r.na[k].after / ref]);
  ok(`node ${r.L}: the simple loadouts within +-5% of the warrior's two-hander`, simple.every(([, v]) => v >= .95 && v <= 1.05), simple.map(([k, v]) => `${k} ${v.toFixed(3)}`));
  const wz = r.na['wizard damage'] || r.na['wizard free'];
  ok(`node ${r.L}: the wizard's basic spell at most 1.00 of it and not under today's, her swing under .5`, wz.after / ref <= 1 && wz.after >= wz.before && r.swing < .5, { spell: +(wz.after / ref).toFixed(3), before: +(wz.before / ref).toFixed(3), swing: +r.swing.toFixed(3) });
  const bz = r.boss.hecate.after / r.boss.rogue.after, rg = r.boss.rogue.after, ab = r.boss.archer.after / rg, ax = r.boss.crossbow.after / rg, wr = r.boss.warrior.after;
  ok(`node ${r.L}: the damage wizard's solo boss DPS at most .90 of the rogue's (her spell at its real cadence)`, bz <= .905, { wizard: +r.boss.hecate.after.toFixed(2), rogue: +rg.toFixed(2), ratio: +bz.toFixed(3) });
  // Roy 16.11 18:27: the archer and the rogue the strongest at bosses, the warrior under them. One owner (the coordinator 16.11):
  // the order lives in skills v4's level curve (js/skillsv4/curve.js; tools/skillsv4_roles.mjs, every level in
  // tests/skillsv4_roles.mjs), ARCHER_BOSS stays 1; here: the v4 sim at the table's level, and the crossbow's trade-off on the bow
  const v4 = Object.fromEntries(['warrior', 'archer', 'rogue', 'mage'].map((j) => [j, R4.boss(j, r.L)])), vr = (j) => v4[j] / v4.rogue;
  ok(`node ${r.L}: the archer's solo boss DPS within +-5% of the rogue's (skills v4), the crossbow .9-1 of the bow`, vr('archer') >= .95 && vr('archer') <= 1.05 && ax < ab && ax / ab >= .9, { archer: +vr('archer').toFixed(3), crossbowOfBow: +(ax / ab).toFixed(3) });
  ok(`node ${r.L}: the warrior's solo boss DPS under the archer's and the rogue's; the wizard under both (skills v4)`, v4.warrior < Math.min(v4.archer, v4.rogue) && v4.mage < Math.min(v4.archer, v4.rogue),
    { warrior: +vr('warrior').toFixed(3), archer: +vr('archer').toFixed(3), wizard: +vr('mage').toFixed(3), today: { warrior: +(wr / rg).toFixed(3), bow: +ab.toFixed(3), wizard: +bz.toFixed(3) } });
  if (r.na['wizard support']) { const s = r.na['wizard support'].after / r.na['wizard damage'].after; ok(`node ${r.L}: the support path's basic spell 50-65% of the damage path's`, s >= .5 && s <= .65, +s.toFixed(3)); }
  const n = (k) => r.na[k]?.after;
  ok(`node ${r.L}: the trade-offs stay`, n('warrior sword_shield') < n('warrior two_hand') && (n('warrior dual_1h') == null || n('warrior dual_1h') > n('warrior sword_shield')) && (n('rogue dual_dagger') == null || n('rogue dual_dagger') > n('rogue dagger_charm'))
    && (n('warrior heavy_shield') == null || n('warrior heavy_shield') < n('warrior two_hand')) && (n('warrior dual_2h') == null || n('warrior dual_2h') > n('warrior two_hand')));
}
ok('node: the spell\'s mana: over a minute of casting from a full pool at 10, regen covers it from 50', D[0].mana.lasts > 60 && D.filter((r) => r.L >= 50).every((r) => r.mana.lasts == null), D.map((r) => [r.L, r.mana.lasts]));
const bow = ROWS.find((r) => r.cat === 'bow');
ok('node: rules: WEAPON_MUL 1 for every melee kind and the wand / staff; bow 1.06, crossbow 1.07; BASIC_SPELL by tier', ['sword1', 'axe1', 'sword2', 'axe2', 'dagger', 'wand', 'staff'].every((c) => R.weaponMul(c) === 1) && R.weaponMul('bow') === 1.06 && R.weaponMul('crossbow') === 1.07 && R.basicSpellK(5) === R.BASIC_SPELL[5] && R.basicSpellK(0) === R.BASIC_SPELL[1]);

if (!process.env.NODE_ONLY) {
  const PORT = +(process.env.PORT || 9000 + Math.floor(Math.random() * 900));
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 120, label: 'wsys-parity', q: '&weapons200=1' });
    await page.waitForFunction(() => !!__g.weapons200?.sources, null, { timeout: 120000 });
    const G = await page.evaluate(async ([bowBase, bowLvl, bowWpn]) => {
      const g = __g, C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), H = g.hero;
      const id = C.makeId(bowBase, bowLvl); C.resolve(id);
      const plain = C.itemStats({ cat: C.BASES[bowBase].cat }, bowLvl, 'normal').power;
      // a foe that only records what reaches it (no crit: Math.random high; no edge: its level hers)
      const foe = () => ({ level: H.level, hp: 1e12, maxHp: 1e12, pos: g.player.pos.clone(), dead: false, T: {}, got: [], damage(a) { this.got.push(a); return false; } });
      const rnd = Math.random; Math.random = () => .999;
      const run = (extra) => { const e = foe(); g.hitEnemy(e, 1, false, g.player.pos, { ...extra }); return e.got[0] || 0; };
      const hold = (w) => { C.resolve(w); if (!H.weapons.includes(w)) H.weapons.push(w); H.noLocks = true; g.player.equip(w); return H.weapon; };
      const wpnWand = g.weapons200.grant('WPN-0156', 120), tier = g.jobs?.tier || 1;
      const out = { bowDmg: W.WEAPONS[id]?.dmg, plain, tier, k: (await import('/js/weapons200/rules.js')).basicSpellK(tier) };
      out.held = hold(wpnWand);
      out.wpn = { basic: run({ magic: true, basicMg: 'mag_hecate_spark' }), skill: run({ magic: true }), blow: (() => { const e = foe(); g.basicHit(e, 1, false, g.player.pos, {}); return e.got[0] || 0; })() };
      const today = C.BASE_IDS.find((b) => C.BASES[b].cat === 'wand' && !C.BASES[b].w200 && C.BASES[b].lvl <= 120 && C.BASES[b].max >= 120);
      out.todayWand = today ? hold(C.makeId(today, 120)) : null;
      out.today = { basic: run({ magic: true, basicMg: 'mag_hecate_spark' }), skill: run({ magic: true }) };
      // the archer at a boss (rules.js ARCHER_BOSS): a 200 bow's basic blow and a skill's blow on a boss / an elite x archerBossK(her
      // level), on a plain foe as before; a wand's at a boss as before
      const RL = await import('/js/weapons200/rules.js'), boss = (k) => Object.assign(foe(), { [k]: true });
      const hitBy = (e, skill) => { if (skill) g.hitEnemy(e, 1, false, g.player.pos, {}); else g.basicHit(e, 1, false, g.player.pos, {}); return e.got[0] || 0; };
      out.bowHeld = hold(g.weapons200.grant(bowWpn, 120));
      out.archer = { k: RL.archerBossK(H.level), plain: hitBy(foe()), boss: hitBy(boss('boss')), elite: hitBy(boss('elite')), skillPlain: hitBy(foe(), true), skillBoss: hitBy(boss('boss'), true) };
      hold(wpnWand); out.wandBoss = { plain: hitBy(foe()), boss: hitBy(boss('boss')) };
      Math.random = rnd;
      return out;
    }, [bow.base, bow.lvl, ROWS.filter((r) => r.cat === 'bow' && r.lvl <= 120).sort((a, b) => b.lvl - a.lvl)[0].id]);
    ok('game: a WPN bow\'s blow is its catalog blow x 1.06', Math.abs(G.bowDmg / G.plain - 1.06) < .01, { dmg: G.bowDmg, plain: G.plain });
    ok('game: with a WPN wand a basic spell lands x BASIC_SPELL[tier], a skill as before', G.wpn.skill > 0 && Math.abs(G.wpn.basic / G.wpn.skill - G.k) < .02, { held: G.held, tier: G.tier, k: G.k, ...G.wpn });
    ok('game: with today\'s wand a basic spell lands as a skill (unchanged)', !G.todayWand || (G.today.skill > 0 && Math.abs(G.today.basic / G.today.skill - 1) < .02), { held: G.todayWand, ...G.today });
    const A = G.archer, near = (a, b) => Math.abs(a / b - 1) < .02;
    ok(`game: a 200 bow at a boss / an elite: her basic blow and a skill's x ARCHER_BOSS (${A.k.toFixed(3)} at her level), on a plain foe as before`, A.plain > 0 && near(A.boss / A.plain, A.k) && near(A.elite / A.plain, A.k) && A.skillPlain > 0 && near(A.skillBoss / A.skillPlain, A.k), { held: G.bowHeld, ...A });
    ok('game: a wand at a boss: as on a plain foe', G.wandBoss.plain > 0 && near(G.wandBoss.boss, G.wandBoss.plain), G.wandBoss);
    ok('game: no page error', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close?.(); }
}
const t = tally(); console.log(`WSYS PARITY: ${t.pass} passed, ${t.fail} failed`);
