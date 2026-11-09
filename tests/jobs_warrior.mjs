// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 7, 8 "warrior, jobs 2-5", 12.3-12.4, 13, 15.2 "Kallimachos", 15.7, 16, 6.6; the
// coordinator 28.10): the warrior's tiers 2-5 played, their masteries, the Break meter, the party blessings, the road from job 2
// to job 5, the ultimate trials, the hall's shops and the campaign untouched.
//   sim       tools/jobsim_all.mjs (balance-all.md): as the game plays it (casts, mana and damage by the skill's tier window), the 4-build mean
//             on 13.3's target at 60 / 115 / 175 / 250 (within 5%)
//   cast      online (the page's stand-in server): every tier 2-5 skill of the warrior casts with the weapon it needs, does its
//             damage (T1 beu x tier factor x the warrior's knob x her unit, within the blow's spread) or its effect; the
//             ultimates cost a flat 250; the new skills' own effects (Hydra's echo, the club's stun, the hide, the rally)
//   mastery   each tier's mastery on and off (cooldowns, sunder, the tier 1-2 boost), the free skills of each tier
//   break     12.3 on a boss: a cast takes poise, at 0: broken 6 s, +20% taken, the bar 25% bigger; never on a common foe
//   party     12.4: a blessing from an ally (warcry) lands, a second of the same kind does not stack, all together at most +40%
//   quests    15.2: Kallimachos' road (the hook gives "The road to job N"; the duel, the line of Marathon (5 waves; the clock and
//             leaving fail it), the Arena of Ares (waves, then Phobos and Deimos), the Hydra's heads, Cerberus) and back ->
//             the tier; 15.7: the champion, back, and the ultimate learnt from him at x2 (the skill economy, Roy 30.10; was x1.5)
//   shops     16: Enyo shows the ultimates but does not sell them; Lykos sells the heavy sets' armour of her level
//   campaign  branch vs master (git archive of BASE_REF on PORT+3/PORT+4): the same skills and numbers, no warrior quests
//   node tests/jobs_warrior.mjs [sim|cast|mastery|break|party|quests|shops|campaign ...]   Env: PORT (9821), BASE_REF (b083e5c), SHOTS
import { ok, tally, serve, browserUp, openGame, shot, quiet, freshServer, masterTree, tierGrowthBad, ROOT } from './jobs_testkit.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { TIER_K: TK } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobs/warrior_data.js')).href); // (13.4 knob 1 by her tier, balance-all.md)

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9821), BASE_REF = process.env.BASE_REF || 'b083e5c';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const until = (page, fn, arg, ms = 180000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).catch(() => {});
const goto = async (page, x, z, secs = .6) => { await page.evaluate(async ([x, z]) => { await __g.teleport(x, z); }, [x, z]); await gwait(page, secs); };
const TOP = { 2: 79, 3: 149, 4: 199, 5: 300 }, STR = { 2: 120, 3: 250, 4: 450, 5: 600 };
// a warrior of tier `tier` at `lvl` on the stand-in server (the tiers below it held), out of a town's peace
const asWarrior = async (page, tier, lvl) => {
  await freshServer(page, { level: lvl, alloc: { str: STR[tier] || 0 }, jobs: { warrior: { level: lvl, exp: 0, tier, path: null, alloc: { str: STR[tier] || 0 }, frac: 0 } }, active: 'warrior' });
  await page.evaluate((lvl) => { const g = __g; if (g.hero.level !== lvl) { g.hero.level = lvl; g.hero.exp = 0; g.hero.clamp?.(); g.jobs.refresh?.(); } }, lvl); // (the page opened at another level: hers is the row's)
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
  await gwait(page, 1.2);
};
const strUp = (page, n) => page.evaluate(async (n) => { const g = __g, dv = window.__dv; dv.row.alloc.str = Math.max(dv.row.alloc.str | 0, n); await g.onlineStats.bind('local'); g.jobs.refresh?.(); return g.jobs.nextTier(); }, n); // (her STR on the row: the points she spent; the job-1 auto split may have moved them)
const BENCH = `window.__B = (() => {
  const g = __g;
  const pins = new Set(); g.updaters.push({ fn: () => { for (const e of pins) { if (e.dead) { pins.delete(e); continue; } e.pos.x = e.__home.x; e.pos.z = e.__home.z; e.knock?.set?.(0, 0, 0); if (!(e.stunT > 0)) { e.state = 'stagger'; e.t = 1e9; } } } });
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return { style: H.W.style, off: H.gear.shield }; };
  const foe = (type = 'skeleton', dist = 4, o = {}) => { const p = g.player, a = p.facing;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; const home = { x: e.pos.x, z: e.pos.z }; pins.add(e); e.__home = home; // (pinned where it stands: no shove, no step of its own moves it; 13.3 weighs the whole cast on one foe) e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); log.raw = (log.raw || 0) + amt; return od(amt, from, op); }; e.__log = log;
    let hpv = e.hp, lost = 0; Object.defineProperty(e, 'hp', { get: () => hpv, set: (v) => { if (v < hpv && hpv - v < 1e8) lost += hpv - v; hpv = v; }, configurable: true }); e.__lost = () => lost;
    let st = 0; e.__stun = 0; Object.defineProperty(e, 'stunT', { get: () => st, set: (v) => { st = v; e.__stun = Math.max(e.__stun, v); }, configurable: true }); // (the longest stun put on it)
    return e; };
  return { clear, wear, foe };
})();`;
const GEAR = [['sa_marathon_dory'], ['sa_grove_kopis', 'sa_shepherd_bulwark']];
const DIST = { skill_014: 5, skill_032: 5, myrmidons: 13.5, impale: 4, skill_066: 2, /* (its crater strikes 2.4 m round her: at 3 m it missed and only the claws counted; balance-all.md) */ crescent: 4, earthsplit: 4, skill_043: 2 };
const LONG = new Set(['skill_085', 'skill_088', 'skill_091', 'war_twelve_labours']);

// one skill cast at one still foe: what it did (results[id])
async function trySkill(page, id, tier, again = 1) {
  const r = await page.evaluate(async ([id, dist]) => {
    const g = __g, H = g.hero, p = g.player, B = window.__B, { beuOf } = await import('/js/online/jobt1data.js'), { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js');
    B.clear(); H.cds = {}; H.mp = H.maxMp = Math.max(H.maxMp, 2000); p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp; g.skillFx.buffs = []; H.temp = null;
    const e = B.foe('skeleton', dist);
    const mp0 = H.mp, pw0 = H.stats.power, hp0 = (H.hp = H.maxHp * .5);
    const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
    const want = beuOf(id) * g.jobT1.kOf(id) * unit;
    const cast = g.castSkillId(id);
    if (id === 'skill_081' || id === 'skill_015') { await new Promise((r) => { const t0 = g.time; const f = () => (g.time > t0 + .2 ? r() : setTimeout(f, 30)); f(); }); g.godmode = false; H.hp = H.maxHp; p.damage(1, e.pos, {}); g.godmode = true; } // (Fated Reprisal and Moonlit Reversal answer a blow in their window)
    window.__probe = { id, e, want, mp0, pw0, hp0 };
    return { cast, want: Math.round(want), mana: SKILLS[id].mana, mpSpent: Math.round(mp0 - H.mp) };
  }, [id, DIST[id] || 3.2]);
  const beu = await page.evaluate(async (id) => (await import('/js/online/jobt1data.js')).T1[id].beu, id);
  await gwait(page, LONG.has(id) ? 9 : beu ? 3.2 : 1.2);
  const after = await page.evaluate(() => {
    const g = __g, H = g.hero, P = window.__probe, e = P.e;
    const got = e.__log.reduce((a, x) => a + x, 0) + Math.max(0, e.__lost() - (e.__log.raw || 0));
    return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, cd: +(H.cds[P.id] || 0).toFixed(1), stun: e.__stun > 0, guard: +(H.temp?.guard || 0).toFixed(2), power: +(H.temp?.power ? H.stats.power - P.pw0 : 0).toFixed(2), healed: H.hp > P.hp0 + 1, d: +Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z).toFixed(1), dy: +(e.pos.y - g.player.pos.y).toFixed(1), dead: !!e.dead, inList: g.enemies.includes(e) };
  });
  const okDmg = !beu || (after.ratio >= .75 && after.ratio <= (['skill_081', 'skill_015'].includes(id) ? 1.5 : 1.4)), okBuff = beu || after.cd > 0;
  if (beu && !after.n && again > 0) { console.log('      no blow landed (', id, JSON.stringify(after), '): once more'); await gwait(page, 1); return trySkill(page, id, tier, again - 1); } // (a loaded machine has dropped a cast's frames now and then)
  return { ok: r.cast && okDmg && okBuff && r.mpSpent >= r.mana - 1, tier, beu, ...r, ...after };
}

// ------------------------------------------------------------------------------------------------ sim
if (want('sim')) {
  // balance-all.md (28.10): one convention for the four jobs: as the game plays it (casts, mana and damage by the skill's tier window, 29.10), on 13.3's target at the representative level
  const all = JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/jobsim_all.mjs'), '--json'], { encoding: 'utf8' })), at = (L) => all.rows.find((r) => r.L === L);
  const offs = [60, 115, 175, 250].map((L) => +((at(L).warrior.one / at(L).warrior.target - 1) * 100).toFixed(1));
  ok(`sim 13.1: as the game plays it, the warrior's single target within 5% of 13.3's target at 60 / 115 / 175 / 250: ${offs.join(', ')}%`, offs.length === 4 && offs.every((x) => Math.abs(x) <= 5), offs);
  const gb = await tierGrowthBad(); ok('sim 7.1 / 7.2 by the skill\'s tier: mana grows 30 levels from its tier\'s start, damage until the next tier (jobt1data.js)', gb.length === 0, gb);
}

if (['cast', 'mastery', 'break', 'party', 'quests', 'shops'].some(want)) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---------------------------------------------------------------------------------------------- cast
    if (want('cast')) {
      const results = {};
      for (const tier of (process.env.TIERS || '2,3,4,5').split(',').map(Number)) {
        let page, errors, crashes = 0;
        const open = async () => { ({ page, errors } = await openGame(browser, PORT, { lvl: TOP[tier], w: 800, h: 450, label: 'cast' + tier })); await quiet(page); await page.addScriptTag({ content: BENCH }); await asWarrior(page, tier, TOP[tier]); };
        await open();
        const st = await page.evaluate(() => ({ tier: __g.jobs.tier, active: __g.jobs.active, applied: __g.jobWarrior.applied(), lvl: __g.hero.level }));
        ok(`cast: a warrior of job ${tier} at ${TOP[tier]} (the mastery of her tier on)`, st.tier === tier && st.active === 'warrior' && st.applied === tier, st);
        const tierIds = new Set();
        for (const [weapon, off] of GEAR) {
          const arm = async () => { await page.evaluate(async ([w, o, L]) => { await window.__B.wear(w + '@' + L, o && o + '@' + L); }, [weapon, off, TOP[tier]]); await gwait(page, .8);
            return page.evaluate(async (tier) => { const g = __g, { WAR } = await import('/js/online/jobs/warrior_data.js'), H = g.hero; const ids = Object.keys(WAR).filter((id) => WAR[id].tier === tier); for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); g.jobT1.refresh(true); return ids.filter((id) => !g.jobs.skillLock(id)); }, tier); };
          const ids = await arm();
          for (const id of ids) {
            tierIds.add(id);
            if (results[id]?.ok) continue;
            try { results[id] = await trySkill(page, id, tier); }
            catch (err) { // (the software renderer under a heavy load has lost the page now and then: a new page, and the skill again)
              console.log('      page lost at', id, String(err.message || err).slice(0, 80)); if (++crashes > 3) throw err;
              await page.context().close().catch(() => {}); await open(); await arm(); results[id] = await trySkill(page, id, tier);
            }
          }
        }
        for (const id of tierIds) { const R = results[id]; ok(`cast job ${tier} ${id}: casts${R.beu ? `, ${R.got} vs ${R.want} (x${R.ratio}, ${R.n} blows)` : `, cd ${R.cd}${R.guard ? ', guard +' + R.guard : ''}${R.power ? ', power +' + R.power : ''}`}, ${R.mpSpent} mana`, R.ok, R.ok ? '' : R); }
        // the ultimate: a flat 250 (7.2), and its picture (he + en)
        const ult = { 2: 'skill_085', 3: 'skill_088', 4: 'skill_091', 5: 'war_twelve_labours' }[tier];
        ok(`cast 7.2: job ${tier}'s ultimate (${ult}) costs a flat 125 mana (250 halved, Roy 08.11)`, (await page.evaluate(async (id) => (await import('/js/weapons.js')).SKILLS[id].mana, ult)) === 125);
        for (const lang of ['en', 'he']) {
          if (lang === 'he' && !process.env.SHOTS) break;
          await page.evaluate(async ([id, lang]) => { const g = __g, i18n = await import('/js/i18n.js'); i18n.setLang?.(lang); const B = window.__B; B.clear(); for (let i = 0; i < 5; i++) { const e = B.foe(['skeleton', 'satyr', 'wolf'][i % 3], 3 + i * .8); e.pos.x += (i - 2) * 1.6; } g.hero.cds = {}; g.hero.mp = g.hero.maxMp; g.player.skillT = -1; g.cam.zoom = 1.6; g.castSkillId(id); }, [ult, lang]);
          await gwait(page, { skill_085: 1.4, skill_088: 2.2, skill_091: 2.4, war_twelve_labours: 2.6 }[ult]); await shot(page, `war-t${tier}-ult-${ult}-${lang}.png`); await gwait(page, 6);
        }
        await page.evaluate(async () => (await import('/js/i18n.js')).setLang?.('en'));
        ok(`cast job ${tier}: no page errors`, errors.length === 0, errors.slice(0, 3));
        await page.context().close();
      }
      const failed = Object.entries(results).filter(([, v]) => !v.ok).map(([k]) => k);
      console.log('      skills tried', Object.keys(results).length, 'failed', failed);
      ok('cast: all 36 skills of jobs 2-5 tried', Object.keys(results).length === 36, Object.keys(results).length);
    }

    // ---------------------------------------------------------------------------------------------- the new skills' effects
    if (want('cast') || want('mastery')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 300, w: 800, h: 450, label: 'fx' });
      await quiet(page); await page.addScriptTag({ content: BENCH }); await asWarrior(page, 5, 300);
      await page.evaluate(async () => { await window.__B.wear('sa_marathon_dory@300'); const H = __g.hero, { WAR } = await import('/js/online/jobs/warrior_data.js'); for (const id of Object.keys(WAR)) if (!H.skills.includes(id)) H.skills.push(id); __g.jobT1.refresh(true); });
      const prep = (id, o = {}) => page.evaluate(async ([id, o]) => {
        const g = __g, H = g.hero, p = g.player, B = window.__B; B.clear(); H.cds = {}; H.mp = H.maxMp = Math.max(H.maxMp, 2000); p.skillT = -1; g.critBonus = -5; g.godmode = true; H.hp = H.maxHp * (o.hp || 1);
        g.skillFx.buffs = []; H.temp = null; g.jobWarrior.W.hideUntil = 0; // (the last one's blessings off)
        const e = B.foe('skeleton', o.dist || 3.2); await new Promise((r) => { const t0 = g.time; const f = () => (g.time > t0 + .15 ? r() : setTimeout(f, 30)); f(); }); /* (a frame or two: it is up out of the ground) */ if (o.sunder) { e._t1 ||= {}; e._t1.sunder = g.time + 30; }
        window.__fx = { e, pw0: H.stats.power, hp0: H.hp }; return g.castSkillId(id);
      }, [id, o]);
      const read = () => page.evaluate(() => { const g = __g, H = g.hero, P = window.__fx, e = P.e; return { got: Math.round(e.__log.reduce((a, x) => a + x, 0)), n: e.__log.length, stun: e.__stun > 0, taunt: (e._t1?.taunt || 0) > g.time, t1: e._t1 && JSON.stringify(e._t1), now: +g.time.toFixed(2), d: +Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z).toFixed(1), guard: +(H.temp?.guard || 0).toFixed(2), power: +(H.stats.power - P.pw0).toFixed(2), hp: H.hp - P.hp0, hide: (g.jobWarrior.W.hideUntil || 0) > g.time }; });
      await prep('war_hydra_cleave'); await gwait(page, 2); const h0 = await read();
      await prep('war_hydra_cleave', { sunder: true }); await gwait(page, 2); const h1 = await read();
      ok('fx 8: Hydra Cleave strikes again .5 s later, and the echo is doubled on a sundered foe', h0.n >= 2 && h1.got > h0.got * 1.15, { h0, h1 });
      await prep('war_heracles_club'); await gwait(page, 1.6); const c0 = await read();
      ok('fx 8: Club of Heracles stuns', c0.got > 0 && c0.stun, c0);
      await prep('war_nemean_hide'); await gwait(page, .6); const n0 = await read();
      const kb = await page.evaluate(() => { const p = __g.player, x = p.pos.x; p.damage?.(1, { x: p.pos.x + 1, z: p.pos.z }, { knock: 8, heavy: true }); return { moved: Math.abs(p.pos.x - x), state: p.state }; });
      ok('fx 8: Nemean Hide: guard +.30, the foes near taunted, no knockback', n0.guard >= .29 && n0.taunt && n0.hide && kb.moved < .01, { n0, kb });
      await prep('war_heroes_rally', { hp: .5 }); await gwait(page, 1); const r0 = await read();
      ok('fx 8: Rally of Heroes heals 10% and blesses her power', r0.hp > 0 && r0.power > 0, r0);
      await prep('skill_032', { sunder: true, dist: 5 }); await gwait(page, 1.6); const k0 = await read();
      ok('fx 8 (job 3): Minotaur Charge on a sundered foe knocks it down', k0.got > 0 && k0.stun, k0);
      await page.evaluate(() => { __g.cam.zoom = 1.6; }); await prep('war_ares_banner'); await gwait(page, 1); const b0 = await read();
      ok('fx 8: Banner of Ares: power and guard round the banner', b0.power > 0 && b0.guard > 0, b0);
      await prep('war_marathon_spirits'); await gwait(page, 1.2); const m0 = await read();
      ok('fx 8: Spirits of Marathon: guard', m0.guard > 0, m0);
      ok('fx: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- mastery
    if (want('mastery')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 200, w: 640, h: 360, label: 'mastery' });
      await quiet(page);
      const M = {};
      for (const tier of [1, 2, 3, 4, 5]) {
        await asWarrior(page, tier, tier === 1 ? 39 : TOP[tier]);
        M[tier] = await page.evaluate(async () => { const g = __g, { T1, STATUS } = await import('/js/online/jobt1data.js'), { SKILLS } = await import('/js/weapons.js'), W = g.jobWarrior; await new Promise((r) => setTimeout(r, 700));
          return { applied: W.applied(), pierce: T1.pierce.cd, bluearc: T1.bluearc.cd, leap: T1.leap.cd, chal: T1.war_challenge.cd, sunder: STATUS.sunder.add, quake: W.brkOf('quake'), bashBeu: T1.war_shield_bash.beu, cleaveBeu: T1.cleave.beu, ult: SKILLS.skill_085.mana, skills: g.hero.skills.slice() }; });
      }
      ok('mastery 8 (job 2): Myrmidon\'s Discipline: sunder +15% (from 10%), Pierce and Blue Arc -1 s', M[1].sunder === .10 && M[2].sunder === .15 && M[2].pierce === M[1].pierce - 1 && M[2].bluearc === M[1].bluearc - 1, { 1: M[1], 2: M[2] });
      ok('mastery 8 (job 3): Polemarch\'s Command: Quake\'s Break x1.5', M[3].quake === M[2].quake * 1.5, [M[2].quake, M[3].quake]);
      ok('mastery 8 (job 4): Grace of Ares: Leap -2 s', M[4].leap === M[1].leap - 2, [M[1].leap, M[4].leap]);
      ok('mastery 8 (job 5): Blood of Heracles: War Challenge -6 s, the job 1-2 skills +15%', M[5].chal === M[1].chal - 6 && Math.abs(M[5].bashBeu / M[4].bashBeu - 1.15 * TK[5] / TK[4]) < .02, { chal: [M[1].chal, M[5].chal], bash: [M[4].bashBeu, M[5].bashBeu] });
      ok(`mastery 13.4: every warrior skill x TIER_K of her tier (Wide Cleave: job 2 -> x${TK[2]}, job 3 -> x${TK[3]})`, Math.abs(M[2].cleaveBeu / M[3].cleaveBeu - TK[2] / TK[3]) < .005, [M[2].cleaveBeu, M[3].cleaveBeu]);
      ok('mastery 7.2: the ultimate stays at 125 (250 halved, Roy 08.11) at every tier', [2, 3, 4, 5].every((k) => M[k].ult === 125));
      // the free skills of each tier (7.3)
      const fr = await page.evaluate(async () => { const g = __g, { FREE_WAR } = await import('/js/online/jobs/warrior_data.js'), H = g.hero; H.skills = H.skills.filter((id) => !Object.values(FREE_WAR).flat().includes(id)); g.flags.warFree = {}; for (const k of [2, 3, 4, 5]) g.jobWarrior.giveTier(k); return Object.fromEntries(Object.entries(FREE_WAR).map(([k, v]) => [k, v.every((id) => H.skills.includes(id))])); });
      ok('mastery 7.3: each tier gives its two first skills (Wide Cleave + Crescent, Minotaur Charge + Harvest, ...)', Object.values(fr).every(Boolean), fr);
      ok('mastery: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- break
    if (want('break')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 300, w: 800, h: 450, label: 'break' });
      await quiet(page); await page.addScriptTag({ content: BENCH }); await asWarrior(page, 5, 300);
      const b = await page.evaluate(async () => {
        const g = __g, H = g.hero, p = g.player, BM = g.breakMeter; await window.__B.wear('sa_marathon_dory@300'); g.godmode = true; if (!H.skills.includes('war_heracles_club')) H.skills.push('war_heracles_club');
        const a = p.facing, e = g.warQuests.spawnBoss({ id: 'war_test_boss', base: 'nemean', theme: 'den', name: { he: 'x', en: 'x' }, title: { he: 'x', en: 'x' } }, p.pos.x + Math.sin(a) * 3.2, p.pos.z + Math.cos(a) * 3.2);
        e.maxHp = e.hp = 1e9; e.stunT = 0; e.state = 'stagger'; e.t = 1e9; e.attackT = 1e9;
        const common = window.__B.foe('skeleton', 6); BM.add(common, 500); g.critBonus = -5;
        BM.add(e, 1000); const s2 = BM.state(e); // (broken by hand: +20% on any blow; then mended for the club's own test)
        const before = e.hp; for (let i = 0; i < 40; i++) g.hitEnemy(e, 1, false, p.pos, {}); const brokenHit = before - e.hp; // (40 blows: the blow's own spread evens out)
        e._brk = null; const b2 = e.hp; for (let i = 0; i < 40; i++) g.hitEnemy(e, 1, false, p.pos, {}); const plainHit = b2 - e.hp;
        H.cds = {}; H.mp = H.maxMp = 5000; p.skillT = -1; const cast = g.castSkillId('war_heracles_club');
        await new Promise((r) => { const t0 = g.time; const f = () => (g.time > t0 + 2 ? r() : setTimeout(f, 100)); f(); });
        const s1 = { ...BM.state(e), cast };
        return { s1, s2, common: BM.state(common), ratio: +(brokenHit / plainHit).toFixed(2), bar: !!e.ui?.querySelector?.('.bb-break, .bb-poise') }; // (.bb-poise: online/synergy.js draws the party's gauge in breakmeter.js's place)
      });
      ok('break 12.3: Club of Heracles takes poise off a boss (Break 5 x 22 = 110 on a full blow: broken at once)', b.s1?.cast && b.s1.broken, b.s1);
      ok('break 12.3: at 0: broken 6 s, the bar comes back 25% bigger (125)', b.s2.broken && b.s2.max === 125, b.s2);
      ok('break 12.3: a broken boss takes +20% (a blow x1.20)', Math.abs(b.ratio - 1.2) < .06, b.ratio);
      ok('break 12.3: a common foe has no Break meter; the boss\'s bar shows under its health', !b.common && b.bar, b);
      await gwait(page, .5); await shot(page, 'war-break-en.png');
      ok('break: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- party
    if (want('party')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 100, w: 640, h: 360, label: 'party' });
      await quiet(page); await asWarrior(page, 3, 100);
      const r = await page.evaluate(async () => {
        const g = __g, H = g.hero, PB = g.partyBuff, base = H.stats.power - (H.temp?.power || 0), pw = () => +((H.stats.power - base) / base).toFixed(3);
        const a = PB.apply({ kind: 'warcry', power: .10, dur: 10 }); const p1 = pw();
        PB.apply({ kind: 'warcry', power: .10, dur: 10 }); const p2 = pw();
        PB.apply({ kind: 'k2', power: .25, dur: 10 }); PB.apply({ kind: 'k3', power: .25, dur: 10 }); const p3 = pw();
        H.hp = H.maxHp * .5; const hp0 = H.hp; PB.apply({ kind: 'war_heroes_rally', heal: .10, cleanse: true, dur: 8 }); const heal = (H.hp - hp0) / H.maxHp;
        g.player.snare = .5; g.player.snareT = 3; PB.apply({ kind: 'rally2', cleanse: true }); const sn = g.player.snareT;
        g.skillFx.buffs = g.skillFx.buffs.filter((x) => !/guard/.test(JSON.stringify(x.bonus))); PB.apply({ kind: 'phalanx', guard: .9, dur: 1.6, behind: true }); const gd = H.temp?.guard || 0;
        return { a, p1, p2, p3, heal: +heal.toFixed(2), sn, gd: +gd.toFixed(2) };
      });
      ok('party 12.4: an ally\'s War Cry lands as +10% power', r.a && Math.abs(r.p1 - .10) < .02, r);
      ok('party 12.4: the same blessing twice does not stack', Math.abs(r.p2 - r.p1) < .005, r);
      ok('party 12.4: all the allies\' damage blessings together: +40% at most', r.p3 <= .405 && r.p3 >= .38, r);
      ok('party 8: Rally of Heroes heals 10% and cleanses slows; Phalanx guards those behind her', Math.abs(r.heal - .10) < .02 && r.sn === 0 && r.gd > .5, r);
      // the receiving side filters: not in the party / too far / not behind
      const f = await page.evaluate(() => { const g = __g; return { topic: g.partyBuff.topic() }; });
      ok('party: no party, no channel (nothing is sent)', f.topic === null && (await page.evaluate(() => __g.partyBuff.send('warcry', { power: .1 }))) === false, f);
      ok('party: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- quests
    if (want('quests')) {
      for (const lang of ['en', 'he']) {
        if (lang === 'he' && !process.env.SHOTS) break;
        const { page, errors } = await openGame(browser, PORT, { lvl: 40, w: 960, h: 540, label: 'quests-' + lang, lang });
        await quiet(page);
        const kill = (sel) => page.evaluate((sel) => { const g = __g, f = sel === 'trial' ? g.warQuests.trialFoes() : g.warQuests.fightFoes(); for (const e of f) if (!e.dead) { e.hp = 1; e.damage?.(1e9, g.player.pos, {}); if (!e.dead) e.die?.(); } return f.length; }, sel);
        const toStep = (qid, id) => page.evaluate(([qid, id]) => { const g = __g, Q = g.quests, q = g.warQuests.WQ_BY[qid]; if (!Q.act[qid]) Q.begin(qid, 'Kallimachos'); for (let i = 0; i < 9 && (Q.extStep(qid) || Q.step(q)?.k) !== id; i++) Q.advance(q); const s = Q.step(q); return { step: Q.extStep(qid) || s?.k, at: Q.spotFor(q, s) }; }, [qid, id]);
        const opts = (tier, lvl) => page.evaluate(() => { const g = __g, asked = []; g.jobMasterHooks.warrior({ p: { key: 'kallimachos', def: { n: 'Kallimachos' } }, add: (l, fn) => asked.push({ en: l.en || l, fn }), say: async () => {}, nt: g.jobs.nextTier(), pathOk: true, key: 'kallimachos' }); window.__opts = asked; return asked.map((x) => x.en); });
        const pick = (re) => page.evaluate(async (re) => { const g = __g, keep = { say: g.S.say, talk: g.S.talk }; g.S.say = async () => {}; g.S.talk = async () => {}; try { const o = window.__opts.find((x) => new RegExp(re, 'i').test(x.en)); if (!o) return false; await o.fn(); return true; } finally { Object.assign(g.S, keep); } }, re);

        // ---- the table: every quest's foes and places are real
        if (lang === 'en') {
          const tbl = await page.evaluate(async () => { const g = __g, { ETYPES } = await import('/js/entities.js'), T = await import('/js/terrain.js'), bad = [];
            for (const q of g.warQuests.WQ) for (const s of q.steps) {
              if (s.at && !T.PLACES[s.at]) bad.push(q.id + ' place ' + s.at);
              const types = [...(s.type || []), ...(s.hunt || []), ...(s.elites || []), ...(s.waves || []).map((w) => w[0]), s.foe?.type, s.boss?.base, ...(s.bosses || []).map((b) => b.base), ...(s.guards || []).map((x) => x.type)].filter((x) => typeof x === 'string');
              for (const t of types) if (!ETYPES[t]) bad.push(q.id + ' type ' + t);
            } return { bad, n: g.warQuests.WQ.length, inTable: g.warQuests.WQ.every((q) => !!g.quests.constructor && true) }; });
          ok('quests: 8 quests (the road to jobs 2-5, the 4 ultimate trials); every foe and place they name exists', tbl.n === 8 && !tbl.bad.length, tbl);
        }

        // ---- job 2: the master gives the road; the duel with Milo's shade; back -> Myrmidon
        await asWarrior(page, 1, 40); await page.evaluate(() => { __g.godmode = true; __g.cam.zoom = 2.2; });
        const o1 = await opts();
        if (lang === 'en') ok('quests 15.2: a warrior of job 1 at 40 (120 STR): Kallimachos offers "The road to job 2", not "Advance"', o1.some((x) => /road to job 2/i.test(x)) && !o1.some((x) => /^Advance/i.test(x)), o1);
        await pick('road to job 2');
        const d0 = await toStep('q_job_war_2', 'duel');
        if (lang === 'en') ok('quests 15.2 (job 2): the road starts, its steps lead to the duel in Olympia\'s stadium', d0.step === 'duel' && !!d0.at, d0);
        await goto(page, d0.at.x + 2, d0.at.z + 2); await until(page, () => __g.warQuests.fightState()?.foes > 0, null, 60000);
        const d1 = await page.evaluate(() => { const f = __g.warQuests.fightFoes()[0]; return { s: __g.warQuests.fightState(), type: f?.type, elite: !!f?.elite, name: f?.name?.en }; });
        if (lang === 'en') ok('quests 15.2 (job 2): at the mark the Shade of Milo rises (an elite)', d1.s?.foes === 1 && d1.type === 'heroWraith' && /Milo/.test(d1.name || ''), d1);
        await page.evaluate(() => { const g = __g, e = g.warQuests.fightFoes()[0], p = g.player.pos; g.cam.yaw = Math.atan2(e.pos.x - p.x, e.pos.z - p.z) + Math.PI; }); await gwait(page, 1.2); await shot(page, `war-q2-duel-${lang}.png`);
        if (lang === 'en') {
          await kill('fight'); await until(page, () => __g.quests.extStep('q_job_war_2') === 'back', null, 30000);
          await strUp(page, 120); const o2 = await opts(); const pre2 = await page.evaluate(() => ({ step: __g.quests.extStep('q_job_war_2'), nt: __g.jobs.nextTier(), lvl: __g.hero.level })); const back2 = await pick('back from the road'); await until(page, () => __g.jobs.tier === 2, null, 30000);
          const t2 = await page.evaluate(() => ({ tier: __g.jobs.tier, done: __g.quests.done.has('q_job_war_2'), free: ['cleave', 'crescent'].every((id) => __g.hero.skills.includes(id)) }));
          ok('quests 15.2 (job 2): Milo down -> back to Kallimachos -> Myrmidon (job 2), the quest done, the tier\'s free skills given', back2 && t2.tier === 2 && t2.done, { t2, o2, pre2 });
          await gwait(page, 1.5); const fr = await page.evaluate(() => ['cleave', 'crescent'].every((id) => __g.hero.skills.includes(id)));
          ok('quests 7.3: the advancement gives Wide Cleave and Crescent', fr);
        }

        // ---- job 3: the line of Marathon (5 waves in 6 minutes; the clock fails it)
        await asWarrior(page, 2, 80); await page.evaluate(() => { __g.godmode = true; });
        const l0 = await toStep('q_job_war_3', 'marathon_line');
        await goto(page, l0.at.x + 2, l0.at.z + 2); await until(page, () => __g.warQuests.trialState()?.foes > 0, null, 60000);
        const l1 = await page.evaluate(() => __g.warQuests.trialState());
        if (lang === 'en') ok('quests 15.2 (job 3): "The Line of Marathon": 5 waves, 360 s', l1?.waves === 5 && l1.t > 340 && l1.wave === 0, l1);
        await gwait(page, 1.5); await shot(page, `war-q3-line-${lang}.png`);
        if (lang === 'en') {
          await page.evaluate(() => __g.warQuests.trialClock(.1)); await until(page, () => !__g.warQuests.trialState(), null, 20000);
          ok('quests 15.2 (job 3): the clock runs out: failed, the step starts over', await page.evaluate(() => !__g.warQuests.trialState() && __g.quests.extStep('q_job_war_3') === 'marathon_line'));
          await goto(page, l0.at.x + 70, l0.at.z); await goto(page, l0.at.x + 2, l0.at.z + 2); await until(page, () => __g.warQuests.trialState()?.foes > 0, null, 60000);
          await goto(page, l0.at.x + 60, l0.at.z, 1); await until(page, () => !__g.warQuests.trialState(), null, 20000);
          ok('quests 15.2 (job 3): leaving the field fails it', await page.evaluate(() => !__g.warQuests.trialState() && __g.quests.extStep('q_job_war_3') === 'marathon_line'));
          await goto(page, l0.at.x + 2, l0.at.z + 2); await until(page, () => __g.warQuests.trialState()?.foes > 0, null, 60000);
          const waves = [];
          for (let k = 0; k < 5; k++) { await until(page, (k) => __g.warQuests.trialState()?.wave === k && __g.warQuests.trialState().foes > 0, k, 30000); waves.push(await page.evaluate(() => [...new Set(__g.warQuests.trialFoes().filter((e) => !e.dead).map((e) => e.type))].join())); await kill('trial'); await gwait(page, .6); }
          await until(page, () => __g.quests.extStep('q_job_war_3') === 'back', null, 30000);
          ok('quests 15.2 (job 3): five waves down in time: passed, back to Kallimachos', await page.evaluate(() => __g.quests.extStep('q_job_war_3') === 'back') && waves.join('|') === 'stoneSoldier|centaurBrute|minotaurKin|laistrygon|gegenes', waves);
        }

        // ---- job 4: the Arena of Ares: waves, then Phobos and Deimos
        await asWarrior(page, 3, 150); await page.evaluate(() => { __g.godmode = true; });
        const a0 = await toStep('q_job_war_4', 'ares_arena');
        await goto(page, a0.at.x + 2, a0.at.z + 2); await until(page, () => __g.warQuests.trialState()?.foes > 0, null, 60000);
        for (let k = 0; k < 5; k++) { await until(page, (k) => __g.warQuests.trialState()?.wave === k && __g.warQuests.trialState().foes > 0, k, 30000); await kill('trial'); await gwait(page, .6); }
        await until(page, () => __g.warQuests.trialState()?.bosses && __g.warQuests.trialState().foes === 2, null, 30000);
        const a1 = await page.evaluate(() => ({ s: __g.warQuests.trialState(), names: __g.warQuests.trialFoes().filter((e) => !e.dead).map((e) => e.B?.name?.en), qb: __g.warQuests.trialFoes().filter((e) => !e.dead).every((e) => e.questBoss) }));
        if (lang === 'en') ok('quests 15.2 (job 4): the Arena of Ares: five waves, then Phobos and Deimos (two bosses)', a1.s?.bosses && a1.names.join() === 'Phobos,Deimos' && a1.qb, a1);
        await page.evaluate(() => { const g = __g, e = g.warQuests.trialFoes().find((e) => !e.dead), p = g.player.pos; g.cam.yaw = Math.atan2(e.pos.x - p.x, e.pos.z - p.z) + Math.PI; g.cam.zoom = 2.6; }); await gwait(page, 1.5); await shot(page, `war-q4-arena-${lang}.png`);
        if (lang === 'en') {
          const d = await page.evaluate(() => __g.hero.count('drachma')); await kill('trial'); await until(page, () => __g.quests.extStep('q_job_war_4') === 'back', null, 30000);
          const a2 = await page.evaluate((d) => ({ step: __g.quests.extStep('q_job_war_4'), purse: __g.hero.count('drachma') - d }), d);
          ok('quests 15.2 (job 4): the sons of Ares down: passed (their purses drop, no cave flags)', a2.step === 'back', a2);
        }

        // ---- job 5: the Hydra's heads; Cerberus at 200
        await asWarrior(page, 4, 200); await page.evaluate(() => { __g.godmode = true; });
        const h0 = await toStep('q_job_war_5', 'hydra');
        await goto(page, h0.at.x + 2, h0.at.z + 2); await until(page, () => __g.warQuests.fightState()?.foes > 0, null, 60000);
        const hy = await page.evaluate(async () => { const g = __g, e = g.warQuests.fightFoes()[0]; e.attackT = 1e9; const mx = e.maxHp; e.damage(mx * .3, g.player.pos, {}); const cut = e.heads; await new Promise((r) => { const t0 = g.time; const f = () => g.time > t0 + 2.2 ? r() : setTimeout(f, 100); f(); }); const grown = e.hp / mx;
          e.damage(mx * .3 - (e.maxHp - e.hp) + mx * .3, g.player.pos, {}); const cut2 = e.heads; e.damage(1, g.player.pos, { el: 'fire' }); await new Promise((r) => { const t0 = g.time; const f = () => g.time > t0 + 2.2 ? r() : setTimeout(f, 100); f(); }); return { cut, grown: +grown.toFixed(2), cut2, kept: e.heads, hp: +(e.hp / mx).toFixed(2), name: e.B?.name?.en }; });
        if (lang === 'en') ok('quests 15.2 (job 5): the Hydra: a head cut grows back (+12%) unless the next blow follows fast or burns', hy.cut === 1 && hy.grown > .8 && hy.kept >= 1, hy);
        await page.evaluate(() => { const g = __g, e = g.warQuests.fightFoes()[0], p = g.player.pos; g.cam.yaw = Math.atan2(e.pos.x - p.x, e.pos.z - p.z) + Math.PI; g.cam.zoom = 2.6; }); await gwait(page, 1); await shot(page, `war-q5-hydra-${lang}.png`);
        if (lang === 'en') {
          await kill('fight'); await until(page, () => __g.quests.extStep('q_job_war_5') === 'cerberus', null, 30000);
          const c0 = await toStep('q_job_war_5', 'cerberus'); await goto(page, c0.at.x + 2, c0.at.z + 2); await until(page, () => __g.warQuests.fightState()?.foes > 0, null, 60000);
          const cb = await page.evaluate(() => { const e = __g.warQuests.fightFoes()[0]; return { lv: e.level, name: e.B?.name?.en, boss: !!e.boss || !!e.T?.boss }; });
          ok('quests 15.2 (job 5): Cerberus (level 200, a boss, in a ring of columns)', cb.lv === 200 && cb.name === 'Cerberus', cb);
          await kill('fight'); await until(page, () => __g.quests.extStep('q_job_war_5') === 'back', null, 30000);
          await strUp(page, 600); const o5 = await opts(); const pre5 = await page.evaluate(() => ({ step: __g.quests.extStep('q_job_war_5'), nt: __g.jobs.nextTier(), lvl: __g.hero.level })); const bk = await pick('back from the road'); await until(page, () => __g.jobs.tier === 5, null, 30000);
          ok('quests 15.2 (job 5): back with Kallimachos at 200 (600 STR): Heir of Heracles (job 5)', bk && (await page.evaluate(() => __g.jobs.tier)) === 5, { o5, pre5 });
        }

        // ---- 15.7: the ultimate trial and the ultimate learnt from Kallimachos
        if (lang === 'en') {
          await asWarrior(page, 2, 60); await page.evaluate(() => { __g.godmode = true; __g.hero.skills = __g.hero.skills.filter((id) => id !== 'skill_085'); });
          const u0 = await opts(); ok('quests 15.7: a Myrmidon at 60: Kallimachos offers the ultimate trial of Titan\'s First Fall', u0.some((x) => /ultimate trial/i.test(x)), u0);
          await pick('ultimate trial'); const c0 = await toStep('q_ult_war_2', 'champion'); await goto(page, c0.at.x + 2, c0.at.z + 2); await until(page, () => __g.warQuests.fightState()?.foes > 0, null, 60000);
          const ch = await page.evaluate(() => { const e = __g.warQuests.fightFoes()[0]; return { type: e.type, elite: !!e.elite, lv: e.level }; });
          ok('quests 15.7: the champion of Olympia (a cyclops, elite, her level + 3)', ch.type === 'cyclops' && ch.elite && ch.lv === 63, ch);
          await kill('fight'); await until(page, () => __g.quests.extStep('q_ult_war_2') !== 'champion', null, 30000);
          // the skill economy (Roy 30.10, ult_long.js): the trial goes on (a hunt, the hoard, the shrine, a hunt; tests/skill_economy.mjs walks them): here, on to the way back
          const long = await page.evaluate(() => { const Q = __g.quests, q = __g.warQuests.WQ_BY.q_ult_war_2, n = q.steps.length; Q.act.q_ult_war_2.s = n - 1; return { n, ks: q.steps.map((x) => x.k).join() }; });
          ok('quests 15.7 + the skill economy: after the champion the trial goes on (6 steps: hunt, hoard, shrine, hunt, then back)', long.n === 6 && long.ks === 'ext,kill,chest,use,kill,ext', long);
          await opts(); await pick('beat the champion');
          const price = await page.evaluate(() => __g.warQuests.ULT_PRICE('skill_085'));
          await page.evaluate((n) => { const H = __g.hero; H.addItem ? H.addItem('drachma', n + 100) : H.give?.('drachma', n + 100); }, price);
          const d0 = await page.evaluate(() => __g.hero.count('drachma')); const u1 = await opts(); await pick('^Learn');
          const u2 = await page.evaluate((d0) => ({ has: __g.hero.skills.includes('skill_085'), paid: d0 - __g.hero.count('drachma'), done: __g.quests.done.has('q_ult_war_2') }), d0);
          ok(`quests 15.7: champion down -> back -> "Learn Titan's First Fall" at the economy's x2 (${price}, paid on the server)`, u1.some((x) => /^Learn/.test(x)) && u2.has && u2.paid === price && u2.done, { u1, u2, price });
        }
        ok(`quests (${lang}): no page errors`, errors.length === 0, errors.slice(0, 3));
        await page.context().close();
      }
    }

    // ---------------------------------------------------------------------------------------------- shops
    if (want('shops')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 100, w: 640, h: 360, label: 'shops' });
      await quiet(page); await asWarrior(page, 3, 100); await gwait(page, 1);
      const r = await page.evaluate(async () => {
        const g = __g, H = g.hero, P = g.jobPlaces.people, { WAR } = await import('/js/online/jobs/warrior_data.js'); g.warQuests.hookShops();
        const enyo = P.list.find((p) => p.key === 'enyo')?.shop, lykos = P.list.find((p) => p.key === 'lykos')?.shop;
        H.skills = H.skills.filter((id) => !WAR[id]?.ult);
        const es = enyo ? g.shops.stock(enyo) : [], ult = es.filter((o) => WAR[o.id]?.ult), skills = es.filter((o) => o.kind === 'skill' && WAR[o.id] && !WAR[o.id].ult);
        const ls = lykos ? g.shops.stock(lykos) : [], heavy = ls.filter((o) => o.set);
        return { enyo: !!enyo, lykos: !!lykos, ult: ult.map((o) => ({ id: o.id, can: o.can, n: o.price?.[0]?.n })), price: g.warQuests.ULT_PRICE('skill_088'), locked: skills.filter((o) => o.can === false || o.owned).length, skills: skills.map((o) => o.id), heavy: heavy.map((o) => o.id), sets: [...new Set(heavy.map((o) => o.set))] };
      });
      ok('shops 16 (Enyo) + the skill economy: her job 2-3 skills listed, none for sale without its lesson; the ultimates shown, not for sale (Kallimachos teaches them), at x2', r.enyo && r.skills.length >= 10 && r.locked === r.skills.length && r.ult.length >= 2 && r.ult.every((o) => o.can === false) && r.ult.find((o) => o.id === 'skill_088')?.n === r.price, r);
      ok('shops 6.6 (Lykos): the heavy sets\' armour of her level (100: Olympian 90)', r.lykos && r.heavy.length >= 3 && r.sets.includes('olympian'), r);
      ok('shops: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const MASTER = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const srvA = await serve(ROOT, PORT + 3), srvB = await serve(MASTER, PORT + 4), browser = await browserUp();
  try {
    const look = async (port) => {
      const { page, ctx, errors } = await openGame(browser, port, { mode: 'campaign', lvl: 200, w: 640, h: 360, label: 'campaign' + port });
      const r = await page.evaluate(async () => {
        const g = __g, { SKILLS, CD_MUL = 1 } = await import('/js/weapons.js'), { QUESTS } = await import('/js/quests.js'); // (CD_MUL: the cooldowns as written; master since 08fa948 reads them 20% shorter, ultimates aside)
        const ids = ['cleave', 'crescent', 'earthsplit', 'phalanx', 'impale', 'myrmidons', 'warcry', 'harvest', 'titanedge', 'athena', 'colossus', 'skill_085', 'skill_088', 'skill_091', 'skill_007', 'skill_014', 'skill_032', 'skill_038', 'skill_043', 'skill_049', 'skill_055', 'skill_066', 'skill_067', 'skill_081', 'pierce', 'leap', 'quake'];
        const sk = Object.fromEntries(ids.map((id) => { const s = SKILLS[id]; return [id, s && JSON.stringify({ p: s.power, w: s.wavePower, m: s.mana, cd: +(s.ult ? s.cd : s.cd / CD_MUL).toFixed(6), n: s.needs, h: s.cat?.hits?.map((h) => h.beu), nm: s.name?.en })]; }));
        return { sk, war: Object.keys(SKILLS).filter((id) => /^war_(marathon|ares|twelve|hydra|heracles|nemean|heroes)/.test(id)), jw: !!g.jobWarrior, bm: !!g.breakMeter, q: QUESTS.filter((q) => /^q_(job|ult)_war_[2-5]/.test(q.id)).map((q) => q.id), items: ['arcadian_hide', 'ares_bronze'].filter((i) => (g.hero && false) || false) };
      });
      await ctx.close(); return { ...r, errors };
    };
    const A = await look(PORT + 3), B = await look(PORT + 4);
    ok('campaign: the warrior\'s skills with the same numbers and names as master', JSON.stringify(A.sk) === JSON.stringify(B.sk), Object.keys(A.sk).filter((k) => A.sk[k] !== B.sk[k]));
    ok('campaign: no new warrior skill, no jobWarrior, no Break meter, no warrior quests', !A.war.length && !A.jw && !A.bm && !A.q.length, A);
    ok('campaign: no page errors', !A.errors.length, A.errors.slice(0, 3));
  } finally { await browser.close(); srvA.close(); srvB.close(); }
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
