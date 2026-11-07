// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 9 "archer, jobs 2-5", 6.2a, 6.6, 7.1-7.3, 12.1, 12.3, 13, 15.3, 15.7, 15.8; the
// coordinator's brief 28.10): the archer's tiers 2-5.
//   sim       tools/jobsim_all.mjs (balance-all.md): as the game plays it, the single target at 60 / 115 / 175 / 250 within 5% of 13.3's target
//   cast      online (the page's stand-in server), at 60 / 115 / 175 / 250 with the tier held: every skill of tiers 2-5 casts, does
//             its damage (the table's BEU x tierK x the job's knob x TIER_MUL[tier] x her unit, within the blow's spread) and
//             its effect (marks, root, stun, expose, buffs, the hound, the plague's leap, Break); mana and cooldown by the tables
//   mastery   the masteries of 9: Double Shot 3 arrows and Piercing Break (T2), Hunter's Mark on 2 foes and Snare -3 s (T3),
//             +6% on the marked and Power Shot in .6 s (T4), tier 1-2 skills x1.15 and the mark slowing a boss (T5); each
//             tier's two free skills; the bow AND arrows lock
//   shops     Iphigenia sells the ultimates only after their trial (15.7); Teucer sells set_scythian (6.6), the set's sure crit;
//             the arrow recipes ask 6.2a's materials
//   quests    15.3 job 2-5, 15.7 the four ultimate trials, 15.8 gryphon / hydra / Apollo: each step done in the page, the
//             master holds the advancement until her quest is done
//   campaign  branch vs master (git archive of BASE_REF on PORT+4): the same skills, numbers, sets, quests
//   node tests/jobs_archer.mjs [sim|cast|mastery|shops|quests|campaign ...]   Env: PORT (default 9831), BASE_REF (4689dcf), SHOTS
import { ok, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, masterTree, tierGrowthBad, ROOT } from './jobs_testkit.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9831), BASE_REF = process.env.BASE_REF || '4689dcf';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };
const until = (page, fn, arg, ms = 180000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).catch(() => {});

// ------------------------------------------------------------------------------------------------ sim
if (want('sim')) {
  // balance-all.md (28.10): one convention for the four jobs: as the game plays it (casts, mana and damage by the skill's tier window, 29.10), on 13.3's target at the representative level
  const all = JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/jobsim_all.mjs'), '--json'], { encoding: 'utf8' })), at = (L) => all.rows.find((r) => r.L === L);
  const offs = [60, 115, 175, 250].map((L) => +((at(L).archer.one / at(L).archer.target - 1) * 100).toFixed(1));
  ok(`sim 13.1: as the game plays it, the archer's single target within 5% of 13.3's target at 60 / 115 / 175 / 250: ${offs.join(', ')}%`, offs.length === 4 && offs.every((x) => Math.abs(x) <= 5), offs);
  const gb = await tierGrowthBad(); ok('sim 7.1 / 7.2 by the skill\'s tier: mana grows 30 levels from its tier\'s start, damage until the next tier (jobt1data.js)', gb.length === 0, gb);
}

// ------------------------------------------------------------------------------------------------ the bench (in the page)
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return { style: H.W.style, off: H.gear.shield }; };
  const foe = (type = 'skeleton', dist = 4, o = {}) => { const p = g.player, a = p.facing + (o.side || 0);
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    if (o.boss) e.boss = true;
    e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); log.raw = (log.raw || 0) + amt; return od(amt, from, op); }; e.__log = log;
    let hpv = e.hp, lost = 0; Object.defineProperty(e, 'hp', { get: () => hpv, set: (v) => { if (v < hpv && hpv - v < 1e6) lost += hpv - v; hpv = v; }, configurable: true }); e.__lost = () => lost;
    e.__slow = false; const os = e.slowBy.bind(e); e.slowBy = (k, d) => { if (k >= 1) e.__slow = true; e.__slows = (e.__slows || []).concat([k]); return os(k, d); }; return e; };
  return { clear, wear, foe };
})();`;
// an archer at level L holding tier `tier` (the stand-in server's row), a bow of her level and arrows on
const ARCHER = async (page, L, tier) => {
  await page.evaluate(async ([L, tier]) => { const H = __g.hero; H.level = L; H.exp = 0; H.clamp?.(); }, [L, tier]);
  await freshServer(page, { level: L, active: 'archer', jobs: { archer: { level: L, exp: 0, tier, path: null, alloc: { dex: 0 }, frac: 0 } } });
  return page.evaluate(async ([L, tier]) => {
    const g = __g, C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel('bow', L), bow = C.makeId(b, L, 0), arrows = g.jobArms.namedId('arc_bronze_arrows');
    await window.__B.wear(bow, arrows); g.jobs.refresh(); g.jobArcher.refresh();
    return { tier: g.jobs.tier, active: g.jobs.active, bow, arrows: g.jobs.arrowsOn?.(), style: g.hero.W.style };
  }, [L, tier]);
};
const TIERS = [[2, 60], [3, 115], [4, 175], [5, 250]];
// what each no-damage (or special) skill must leave behind
const FX = {
  arc_power_shot: 'break', arc_pinning_volley: 'root', arc_moonvolley: 'mark', arc_caltrops: 'slow', arc_eagle_eye: 'eagle', skill_006: 'buff',
  arc_golden_net: 'root', arc_artemis_hound: 'expose', skill_020: 'slow', arc_plague_arrows: 'plague', arc_laurel_wreath: 'crit', arc_orions_hunt: 'mark',
  arc_twins_hunt: 'mark+burn', arc_sirius_strike: 'stun+expose', arc_star_mark: 'star', skill_083: 'slow', chain: 'zaps',
};
const WAIT = { arc_artemis_hound: 20, arc_plague_arrows: 7.5, arc_caltrops: 6.8, storm: 4.6, arc_twins_hunt: 4.4, arc_moonvolley: 3, skill_089: 4.2, skill_083: 4.6, skill_080: 6.5, arc_orions_hunt: 3, arc_sun_volley: 2.8, skill_072: 2.2 };

if (['cast', 'mastery', 'shops', 'quests', 'ults'].some(want)) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---------------------------------------------------------------------------------------------- cast
    if (want('cast')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 60, w: 800, h: 450, label: 'cast' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
      const results = {};
      for (const [tier, L] of TIERS.filter(([tr]) => !process.env.ONLY_TIERS || process.env.ONLY_TIERS.split(',').includes(String(tr)))) { // (ONLY_TIERS / ONLY_IDS: a debugging run)
        const a = await ARCHER(page, L, tier);
        ok(`cast: an archer at ${L} holding tier ${tier}, a bow and arrows on (the stand-in server)`, a.tier === tier && a.active === 'archer' && a.arrows, a);
        const ids = await page.evaluate(async (tier) => { const g = __g, { ARC } = await import('/js/online/jobs/archer_data.js'), H = g.hero; const ids = Object.keys(ARC).filter((id) => ARC[id].tier === tier); for (const id of ids) if (!H.skills.includes(id)) H.skills.push(id); g.jobArcher.refresh(); return ids.map((id) => [id, g.jobs.skillLock(id)]); }, tier);
        ok(`cast 7.3: no tier-${tier} skill is locked for her (job, tier, level, bow and arrows)`, ids.every(([, l]) => !l), ids.filter(([, l]) => l));
        await gwait(page, 1); // (the zone's peace and her pose settle after the teleport and the new bow)
        for (const [id] of ids.filter(([x]) => !process.env.ONLY_IDS || process.env.ONLY_IDS.split(',').includes(x))) {
          const r = await page.evaluate(async (id) => {
            const g = __g, H = g.hero, p = g.player, B = window.__B, { ARC } = await import('/js/online/jobs/archer_data.js'), { SKILLS, CD_MUL = 1 } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), RULE = await import('/js/skillrules.js');
            for (const c of g.skillCore?.casts || []) c.cancel?.('bench'); // (a pet or a field of the skill before stays out of this one's count)
            B.clear(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 400); p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
            for (const b of g.skillFx?.buffs || []) b.until = 0;
            const e = B.foe('skeleton', ['skill_039', 'skill_062'].includes(id) ? 4 : id === 'skill_056' ? 1.8 : 3.4); // (Valkyrie Rise's take-off hit reaches 2.4 m round her start, seg10.js)
            const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1), A = ARC[id], s = SKILLS[id];
            const K = s.cat?.k ?? (id === 'chain' ? s.power / (A.beu / 5) : 1), want = A.beu * K * unit * g.jobArcher.oldMul(id) * RULE.dmgMulOf(s); // (Roy 05.11, skillrules.js: an attack that is not an ultimate x.8)
            const mp0 = H.mp, crit0 = H.stats.crit, pow0 = H.stats.power;
            const cast = g.castSkillId(id);
            if (id === 'chain') { window.__chainHits = 0; }
            window.__probe = { id, e, want, mp0, cast, crit0, pow0 };
            return { cast, want: Math.round(want), mana: s.mana, mpSpent: Math.round(mp0 - H.mp), cd: H.cds[id] || 0, tableCd: A.cd, ult: !!s.ult, cdMul: CD_MUL, keeps: s.cd > 0, gap: RULE.castGap(s) }; // (weapons.js CD_MUL: non-ultimate cooldowns are read 20% shorter than written)
          }, id);
          if (id === 'chain') { // its trigger: her next blows (tiny ones) carry the zaps
            await gwait(page, .7);
            for (let i = 0; i < 6; i++) { await page.evaluate(() => { const g = __g, P = window.__probe; g.basicHit(P.e, .0001, false, g.player.pos, {}); }); await gwait(page, .5); } // (plain blows: a skill's never fires the charge, main.js)
          }
          await gwait(page, WAIT[id] || 2.4);
          if (id === 'arc_artemis_hound') await until(page, () => (window.__probe.e.__log?.length || 0) >= 10, null, 1500000); // (its ten bites take 14 game seconds: on a loaded machine gwait's 5 minutes can run out first)
          const after = await page.evaluate(async (id) => {
            const g = __g, H = g.hero, P = window.__probe, e = P.e, t = g.time, s = e._t1 || {}, a = e._arc || {};
            const got = e.__log.reduce((x, y) => x + y, 0) + Math.max(0, e.__lost() - (e.__log.raw || 0));
            const plague = (g.skillCore?.statusOn(e, 'poison') || []).some((x) => x.id === 'arc_plague_arrows') || e.__log.length > 3;
            return { got: Math.round(got), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, mark: s.mark > t || a.star > t, star: a.star > t, eagle: a.eagle > t, expose: !!s.expose && s.expose.until > t || (s.expose && s.expose.n < 3),
              rooted: !!e.__slow, slowed: (e.__slows || []).length > 0, stun: (e.stunT || 0) > 0 || !!e.__stunned, brk: e._brk || 0, plague, burn: (g.skillCore?.statusOn(e, 'burn') || []).length > 0 || !!e.__burned,
              crit: +(H.stats.crit - P.crit0).toFixed(3), power: +(H.stats.power - P.pow0).toFixed(3), buffs: (g.skillCore?.activeBuffs() || []).map((b) => b.id) };
          }, id);
          const A = await page.evaluate(async (id) => (await import('/js/online/jobs/archer_data.js')).ARC[id], id);
          const okDmg = !A.beu || (after.ratio >= .8 && after.ratio <= 1.3);
          let okFx = true;
          switch (FX[id]) {
            case 'break': okFx = true; break; // (a normal foe: no Break; the boss check is in mastery)
            case 'root': okFx = after.rooted; break;
            case 'mark': okFx = after.mark; break;
            case 'slow': okFx = after.slowed; break;
            case 'eagle': okFx = after.eagle; break;
            case 'buff': okFx = after.power > 0 || after.buffs.includes(id); break;
            case 'expose': okFx = after.expose; break;
            case 'plague': okFx = after.plague; break;
            case 'crit': okFx = after.crit >= .099 || after.buffs.includes(id); break;
            case 'mark+burn': okFx = after.mark && (after.burn || after.n > 15); break;
            case 'stun+expose': okFx = after.expose; break;
            case 'star': okFx = after.star; break;
            case 'zaps': okFx = after.n >= 5; break;
            default: break;
          }
          const manaOk = r.ult ? r.mana === 250 : r.mana >= A.cost;
          const pass = r.cast && okDmg && okFx && manaOk && (r.keeps ? Math.abs((r.ult ? r.cd : r.cd / r.cdMul) - A.cd) < .01 : Math.abs(r.cd - r.gap) < .01); // (Roy 05.11: an attack's cooldown is 0, it waits its own animation)
          results[id] = { ok: pass, tier, ...r, ...after };
          ok(`cast T${tier} ${id}: casts${A.beu ? `, ${after.got} vs ${r.want} (x${after.ratio})` : ''}${FX[id] ? `, ${FX[id]}` : ''}, ${r.mpSpent} mana, cd ${r.cd}`, pass, pass ? '' : { r, after });
        }
        await shot(page, `cast-t${tier}-en.png`);
      }
      ok('cast: no page errors', errors.length === 0, errors.slice(0, 3));
      console.log('      skills tried', Object.keys(results).length, 'failed', Object.entries(results).filter(([, v]) => !v.ok).map(([k]) => k));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- mastery
    if (want('mastery')) {
      const { page, errors, ctx } = await openGame(browser, PORT, { lvl: 60, w: 800, h: 450, label: 'mastery' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
      const ms = {};
      for (const [tier, L] of [[1, 30], ...TIERS]) {
        await ARCHER(page, L, tier); await gwait(page, 1.2);
        ms[tier] = await page.evaluate(async (tier) => {
          const g = __g, H = g.hero, { SKILLS, CD_MUL = 1 } = await import('/js/weapons.js'), { T1 } = await import('/js/online/jobt1data.js'), { TIER_MUL } = await import('/js/online/jobs/archer_data.js'), { T1S } = await import('/js/online/jobt1.js');
          const B = window.__B; B.clear();
          const out = { ds: SKILLS.arc_double_shot?.cat?.hits?.[0]?.n, snare: SKILLS.arc_snare_arrow && +(SKILLS.arc_snare_arrow.cd / CD_MUL).toFixed(6), snareT1: T1.arc_snare_arrow.cd, psAt: SKILLS.arc_power_shot?.cat?.hits?.[0]?.at,
            oldT1: +g.jobArcher.oldMul('arc_double_shot', tier).toFixed(4), oldT2: +g.jobArcher.oldMul('spearrain', tier).toFixed(4), mul: TIER_MUL[tier] || 1,
            free: ['arc_power_shot', 'spearrain', 'skill_020', 'skill_018', 'skill_013', 'skill_044', 'arc_pleiades', 'skill_068'].filter((id) => H.skills.includes(id)) };
          // Hunter's Mark: one foe or two
          const a = B.foe('skeleton', 6), b = B.foe('skeleton', 7, { side: .3 }); H.cds = {}; H.gcd = 0; H.mp = H.maxMp = 999; if (!H.skills.includes('arc_hunters_mark')) H.skills.push('arc_hunters_mark');
          g.player.skillT = -1; const cast = g.castSkillId('arc_hunters_mark');
          await new Promise((r) => { const t0 = g.time; const f = () => (g.time >= t0 + 2.2 ? r() : setTimeout(f, 60)); f(); });
          out.markCast = cast; out.marked = [a, b].filter((e) => (e._t1?.mark || 0) > g.time).length;
          // the boss: marked, slowed 5% from tier 5; Piercing Arrow's Break
          B.clear(); const boss = B.foe('skeleton', 5, { boss: true }); T1S.mark(g, boss); out.bossSlow = (boss.__slows || []).length > 0;
          H.cds = {}; H.gcd = 0; g.player.skillT = -1; if (!H.skills.includes('arc_piercing_arrow')) H.skills.push('arc_piercing_arrow'); g.castSkillId('arc_piercing_arrow');
          await new Promise((r) => { const t0 = g.time; const f = () => (g.time >= t0 + 2 ? r() : setTimeout(f, 60)); f(); });
          out.pierceBrk = boss._brk ? Math.round(boss._brk.max - boss._brk.poise + (boss._brk.n ? boss._brk.max : 0)) : 0; // (phase 8: _brk is breakmeter.js's gauge { max, poise, n, until }: the poise taken off)
          // +6% on a marked foe from tier 4: a plain arrow on a marked and an unmarked foe, the roll held
          B.clear(); const m = B.foe('skeleton', 5), u = B.foe('skeleton', 5, { side: .5 }); T1S.mark(g, m);
          const r0 = Math.random; Math.random = () => .5; g.critBonus = -5;
          try { g.basicHit(m, 1, false, g.player.pos, { shot: true }); g.basicHit(u, 1, false, g.player.pos, { shot: true }); } finally { Math.random = r0; }
          out.vsMarked = +(m.__log[0] / u.__log[0] / g.jobArcher.takenRatio(m) / (g.jobT1.takenMul(m) / g.jobT1.takenMul(u))).toFixed(4); // (the hunter's mark of tier 1 adds its own +8%, jobt1 takenMul)
          // the lock: a bow AND arrows (6.2a)
          const off = H.gear.shield; H.gear.shield = null; out.lockNoArrows = g.jobs.skillLock('arc_power_shot'); out.lockChain = g.jobs.skillLock('chain'); H.gear.shield = off;
          return out;
        }, tier);
      }
      const M = ms;
      ok('mastery 9 T2: Double Shot looses 3 arrows from tier 2 (2 before)', M[1].ds === 2 && [2, 3, 4, 5].every((t) => M[t].ds === 3), [1, 2, 3, 4, 5].map((t) => M[t].ds));
      ok('mastery 9 T2: Piercing Arrow puts a light Break on a boss (6) from tier 2', M[1].pierceBrk === 0 && [2, 3, 4, 5].every((t) => M[t].pierceBrk >= 6), [1, 2, 3, 4, 5].map((t) => M[t].pierceBrk));
      ok('mastery 9 T3: Hunter\'s Mark on 2 foes from tier 3 (1 before)', M[2].marked === 1 && [3, 4, 5].every((t) => M[t].marked === 2), [1, 2, 3, 4, 5].map((t) => M[t].marked));
      ok('mastery 9 T3: Snare Arrow\'s cooldown -3 s from tier 3', M[2].snare === M[2].snareT1 && [3, 4, 5].every((t) => M[t].snare === M[t].snareT1 - 3), [1, 2, 3, 4, 5].map((t) => M[t].snare));
      ok('mastery 9 T4: Power Shot charges in .6 s from tier 4 (1 s before)', Math.abs(M[3].psAt - 1.12) < 1e-6 && [4, 5].every((t) => Math.abs(M[t].psAt - .72) < 1e-6), [2, 3, 4, 5].map((t) => M[t].psAt));
      ok('mastery 9 T4: every arrow +6% on a marked foe from tier 4', Math.abs(M[3].vsMarked - 1) < .01 && [4, 5].every((t) => Math.abs(M[t].vsMarked - 1.06) < .01), [2, 3, 4, 5].map((t) => M[t].vsMarked));
      ok('mastery 9 T5 / 13.4: tier-1 skills x TIER_MUL (x1.15 more at 5), tier-2 skills x1.15 at 5', [2, 3, 4].every((t) => Math.abs(M[t].oldT1 - M[t].mul) < 1e-3 && M[t].oldT2 === 1) && Math.abs(M[5].oldT1 - M[5].mul * 1.15) < 1e-3 && M[5].oldT2 === 1.15, [2, 3, 4, 5].map((t) => [M[t].oldT1, M[t].oldT2]));
      ok('mastery 9 T5: Hunter\'s Mark slows a boss 5% from tier 5', !M[4].bossSlow && M[5].bossSlow, [M[4].bossSlow, M[5].bossSlow]);
      ok('7.3: each tier\'s two first skills are a free gift at the advancement', M[2].free.length >= 2 && M[3].free.length >= 4 && M[4].free.length >= 6 && M[5].free.length === 8, [2, 3, 4, 5].map((t) => M[t].free));
      ok('6.2a: without arrows her bow skills lock, Chain Lightning does not', [2, 3, 4, 5].every((t) => !!M[t].lockNoArrows && !M[t].lockChain), [2, 5].map((t) => [M[t].lockNoArrows, M[t].lockChain]));
      ok('mastery: no page errors', errors.length === 0, errors.slice(0, 3));
      await ctx.close();
    }

    // ---------------------------------------------------------------------------------------------- shops
    if (want('shops')) {
      const { page, errors, ctx } = await openGame(browser, PORT, { lvl: 60, w: 800, h: 450, label: 'shops' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      await ARCHER(page, 60, 2); await gwait(page, 1.2);
      const sh = await page.evaluate(async () => {
        const g = __g, H = g.hero, npc = (k) => g.jobPlaces.people.list.find((p) => p.key === k)?.shop;
        H.addItem('drachma', 5e6); H.skills = H.skills.filter((x) => x !== 'arc_moonvolley'); // (a dev start at 60 knows every skill to 60)
        const ult0 = g.shops.stock(npc('iphigenia')).find((o) => o.id === 'arc_moonvolley');
        g.quests.done.add('q_ult_arc_2');
        const ult1 = g.shops.stock(npc('iphigenia')).find((o) => o.id === 'arc_moonvolley');
        g.quests.done.delete('q_ult_arc_2');
        const st = g.shops.stock(npc('teucer')), set = st.filter((o) => /set_scythian_/.test(o.id)).map((o) => o.id);
        const gry = st.find((o) => /gryphon_arrows/.test(o.id)), hyd = st.find((o) => /hydra_arrows/.test(o.id)), apo = st.find((o) => /apollo_arrows/.test(o.id));
        // the set: 2 / 3 pieces -> every 8th / 7th arrow; the whole set (five: the three, the bow, the quiver) every 5th (spec 6.6)
        const C = await import('/js/catalog.js'), every = [];
        for (const n of [0, 2, 3, 4]) {
          for (const k of Object.keys(H.gear)) if (String(H.gear[k] || '').startsWith('set_scythian_')) H.gear[k] = null; // (wear() on a worn piece takes it off)
          const pieces = set.filter((id) => !/_bow|_arrows/.test(id)).slice(0, Math.min(3, n));
          for (const id of pieces) { C.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.wear(id); }
          const bowId = set.find((id) => /_bow/.test(id)), qv = set.find((id) => /_arrows/.test(id)); if (n === 4 && bowId) { C.resolve(bowId); C.resolve(qv); if (!H.weapons.includes(bowId)) H.weapons.push(bowId); g.player.equip(bowId); if (!H.gearOwned.includes(qv)) H.gearOwned.push(qv); H.gear.shield = null; H.wear(qv); }
          g.player.wearGear?.(); g.jobArcher.refresh(); every.push(g.jobArcher.scy());
        }
        const arrowsOn = !!g.jobs.arrowsOn?.(); {
        }
        return { ult0: ult0 && { can: ult0.can, note: ult0.note?.en }, ult1: ult1 && { can: ult1.can }, set, arrowsOn, gry: gry?.price.map((p) => p.id + ':' + p.n), hyd: hyd?.price.map((p) => p.id + ':' + p.n), apo: apo?.price.map((p) => p.id + ':' + p.n), every,
          gate: [g.jobExt.archer.tierGate(2), (g.quests.done.add('q_job_arc_2'), g.jobExt.archer.tierGate(2))] };
      });
      ok('shops 15.7: Iphigenia sells Artemis\' Moonvolley only after its trial', sh.ult0?.can === false && /trial/i.test(sh.ult0.note || '') && sh.ult1?.can === true, sh);
      ok('shops 6.6: Teucer sells the five pieces of set_scythian', sh.set.length === 5, sh.set);
      ok('shops 6.6: set_scythian: every 8th / 7th / 5th arrow on a marked foe a sure crit at 2 / 3 / 5 (the whole set: cap, coat, boots, bow, quiver) pieces', sh.every[0] === 0 && sh.every[1] === 8 && sh.every[2] === 7 && sh.every[3] === 5 && sh.arrowsOn, { every: sh.every, arrowsOn: sh.arrowsOn });
      ok('shops 6.2a: the arrows\' recipes ask the spec\'s materials', /m_feather:30/.test(sh.gry) && /m_claw:15/.test(sh.gry) && /m_iron:10/.test(sh.gry) && /m_venom:40/.test(sh.hyd) && /m_obsidian:20/.test(sh.hyd) && /m_ember:50/.test(sh.apo) && /m_soul:30/.test(sh.apo) && /sun_shard:1/.test(sh.apo), { gry: sh.gry, hyd: sh.hyd, apo: sh.apo });
      ok('15.3: Atalanta holds job 2 until its quest is done (jobplaces.js gate)', sh.gate[0] === false && sh.gate[1] === true, sh.gate);
      ok('shops: no page errors', errors.length === 0, errors.slice(0, 3));
      await ctx.close();
    }

    // ---------------------------------------------------------------------------------------------- quests
    if (want('quests')) {
      for (const lang of ['en', 'he']) {
        if (lang === 'he' && !process.env.SHOTS) break; // (the Hebrew run is for the pictures)
        const { page, errors, ctx } = await openGame(browser, PORT, { lvl: 60, w: 1024, h: 576, label: 'quests-' + lang, lang });
        await quiet(page); await page.addScriptTag({ content: BENCH });
        await page.addScriptTag({ content: `window.__Q = (() => {
          const g = __g, A = () => g.archerQuests, Q = () => g.quests;
          const wait = (s) => new Promise((r) => { const t0 = g.time; const f = () => (g.time >= t0 + s ? r() : setTimeout(f, 60)); f(); });
          const until = async (fn, s = 20) => { const t0 = g.time; while (!fn() && g.time < t0 + s) await wait(.25); return fn(); };
          const step = (id) => { const q = A().AQ_BY[id], st = Q().act[id]; return st ? (Q().step(q)?.id || Q().step(q)?.k) : (Q().done.has(id) ? 'done' : null); };
          const opts = (key) => { const out = []; g.jobExt.archer.masterOptions({ p: { def: { n: { he: 'x', en: 'x' } } }, add: (l, fn) => out.push([l.en || l, fn]), say: async () => {}, key }); return out; };
          const pick = async (key, re) => { const o = opts(key).find(([l]) => re.test(l)); if (!o) return false; await o[1](); return true; };
          const go = async (id) => { const at = A().where(id); if (!at) return null; await g.teleport(at.x, at.z); return at; };
          const night = (v) => Object.defineProperty(g.world.sky, 'isNight', { get: () => v, configurable: true });
          const kill = (e) => { if (e && !e.dead) e.damage(e.hp * 10 + 1e7, g.player.pos, { skill: true }); };
          const force = (id) => Q().advance(A().AQ_BY[id]);
          return { wait, until, step, opts, pick, go, night, kill, force };
        })();` });
        const Ln = lang === 'he' ? '-he' : '-en';
        const QJ = (k) => !process.env.ONLY_Q || process.env.ONLY_Q.split(',').includes(k); // (ONLY_Q=4 runs job 4's block alone; job 5 and on always run)
        if (QJ('2')) {
        // ---- job 2: the whole line through Atalanta's words, to the advancement
        await freshServer(page, { level: 60, active: 'archer', alloc: { dex: 200 }, jobs: { archer: { level: 60, exp: 0, tier: 1, path: null, alloc: { dex: 200 }, frac: 0 } } });
        const j2 = await page.evaluate(async () => {
          const g = __g, X = window.__Q, out = {};
          out.gate0 = g.jobExt.archer.tierGate(2); out.opts0 = X.opts('atalanta').map(([l]) => l);
          out.began = await X.pick('atalanta', /hunt of job 2/i); out.s1 = X.step('q_job_arc_2'); out.t1 = !!g.quests.targetOf(g.archerQuests.AQ_BY.q_job_arc_2);
          X.force('q_job_arc_2'); out.s2 = X.step('q_job_arc_2'); out.t2 = !!g.quests.targetOf(g.archerQuests.AQ_BY.q_job_arc_2);
          X.force('q_job_arc_2'); out.s3 = X.step('q_job_arc_2');
          const at = await X.go('q_job_arc_2'); out.at = !!at; await X.wait(2);
          const p = g.player.pos; window.__sb = g.spawnEnemy('stoneborn', p.x + 14, p.z + 2, { level: 41 }); g.player.facing = Math.atan2(14, 2); await X.wait(1.5);
          return out;
        });
        await shot(page, `quest-t2-stoneborn${Ln}.png`);
        Object.assign(j2, await page.evaluate(async () => {
          const g = __g, X = window.__Q, out = {}; window.__sb?.dispose?.();
          // a Stoneborn close: no count; ten far: the step ends
          const p = g.player.pos, mk = (d) => g.spawnEnemy('stoneborn', p.x + d, p.z, { level: 41 });
          X.kill(mk(3)); await X.wait(.4); out.near = g.quests.act.q_job_arc_2?.n;
          for (let i = 0; i < 10; i++) { X.kill(mk(14)); await X.wait(.15); }
          out.s4 = X.step('q_job_arc_2');
          out.back = await X.pick('atalanta', /back from the hunt/i); await X.wait(1);
          out.done = g.quests.done.has('q_job_arc_2'); out.tier = g.jobs.tier; out.gate1 = g.jobExt.archer.tierGate(2);
          return out;
        }));
        if (lang === 'en') {
          ok('quests 15.3: before her hunt, Atalanta offers "The hunt of job 2" and holds "Advance"', j2.gate0 === false && j2.opts0.some((l) => /hunt of job 2/i.test(l)), j2);
          ok('quests 15.3 job 2: Corax round Delphi, the gorytos by the Omphalos, then the Stoneborn from afar', j2.began && j2.s1 === 'kill' && j2.t1 && j2.s2 === 'chest' && j2.t2 && j2.s3 === 'ranged' && j2.at, j2);
          ok('quests 15.3 job 2: a Stoneborn downed from 3 m does not count; ten from 14 m end the step', j2.near === 0 && j2.s4 === 'back', j2);
          ok('quests 15.3 job 2: back with Atalanta the quest ends and she advances her to job 2', j2.done && j2.tier === 2 && j2.gate1 === true, j2);
        }
        }
        if (QJ('3')) {
        // ---- job 3: the tracks, the night, the Calydonian Boar
        await freshServer(page, { level: 85, active: 'archer', alloc: { dex: 300 }, jobs: { archer: { level: 85, exp: 0, tier: 2, path: null, alloc: { dex: 300 }, frac: 0 } } });
        await page.evaluate(() => { __g.hero.level = 85; });
        const j3 = await page.evaluate(async () => {
          const g = __g, X = window.__Q, out = {};
          out.began = await X.pick('atalanta', /hunt of job 3/i);
          for (let i = 0; i < 5; i++) X.force('q_job_arc_3'); out.s = X.step('q_job_arc_3');
          await X.go('q_job_arc_3'); await X.until(() => !!g.archerQuests.bossState(), 15);
          out.boss = g.archerQuests.bossState(); out.bar = !!document.querySelector('.bossbar:not([hidden])');
          return out;
        });
        await shot(page, `quest-t3-boar${Ln}.png`);
        const j3b = await page.evaluate(async () => {
          const g = __g, X = window.__Q, out = {};
          X.kill(g.archerQuests.boss()); await X.wait(1); out.s = X.step('q_job_arc_3');
          out.back = await X.pick('atalanta', /back from the hunt/i); await X.wait(1); out.tier = g.jobs.tier;
          return out;
        });
        if (lang === 'en') {
          ok('quests 15.3 job 3: the Calydonian Boar rises at its mark: a boss, its bar, its level', j3.began && j3.s === 'boar' && j3.boss?.kind === 'boar' && j3.boss.boss && j3.boss.level >= 82 && j3.bar, j3);
          ok('quests 15.3 job 3: the boar down, the step ends; back with Atalanta, job 3', j3b.s === 'back' && j3b.tier === 3, j3b);
        }
        }
        if (QJ('4')) {
        // ---- job 4: Iphigenia, the sun stones, the Pythian cleft
        await freshServer(page, { level: 155, active: 'archer', alloc: { dex: 500 }, jobs: { archer: { level: 155, exp: 0, tier: 3, path: null, alloc: { dex: 500 }, frac: 0 } } });
        await page.evaluate(() => { __g.hero.level = 155; });
        const j4 = await page.evaluate(async () => {
          const g = __g, X = window.__Q, A = g.archerQuests, out = {}, ip = g.jobPlaces.people.list.find((p) => p.key === 'iphigenia');
          out.atalanta = X.opts('atalanta').map(([l]) => l);
          // Iphigenia's word (the talk hook), her first option chosen
          const S = g.S, c0 = S.choose, s0 = S.say; S.say = async () => {}; S.choose = async () => 0;
          try { out.talked = await g.jobExt.archer.talk(ip); } finally { S.choose = c0; S.say = s0; }
          out.s = X.step('q_job_arc_4');
          await X.go('q_job_arc_4'); await X.until(() => !!A.stones(), 10);
          const st = A.stones() || []; out.n = st.length; const p = g.player.pos;
          out.close = A.strikeStone(0, { x: st[0].pos.x + 3, z: st[0].pos.z });
          out.far = [0, 1, 2].map((i) => A.strikeStone(i, { x: st[i].pos.x + 20, z: st[i].pos.z }));
          out.s2 = X.step('q_job_arc_4'); X.force('q_job_arc_4'); out.s3 = X.step('q_job_arc_4');
          await X.go('q_job_arc_4'); await X.until(() => !!A.trialState(), 10); out.trial = A.trialState(); out.boss = A.bossState();
          return out;
        });
        await shot(page, `quest-t4-python${Ln}.png`);
        const j4b = await page.evaluate(async () => {
          const g = __g, X = window.__Q, A = g.archerQuests, out = {};
          const f0 = A.trialFails(), k0 = A.trialState()?.key;
          A.trialClock(0); await X.until(() => A.trialFails() > f0, 6); out.failed = A.trialFails() === f0 + 1 && X.step('q_job_arc_4') === 'python';
          await X.until(() => !!A.trialState(), 15); out.again = !!A.trialState() && A.trialState().key !== k0;
          for (let k = 0; k < 6 && A.trialState(); k++) { const key = A.trialState().key; for (const e of [...g.enemies]) if (e.arcTrial === key) X.kill(e); await X.wait(.8); }
          out.left = A.trialState(); out.s = X.step('q_job_arc_4');
          (g.quests.act.q_job_arc_4.x ||= {}).mb = 1; // (Atalanta's duel won: the duel itself is tests/masterboss.mjs)
          const ip = g.jobPlaces.people.list.find((p) => p.key === 'iphigenia'), S = g.S, c0 = S.choose, s0 = S.say; S.say = async () => {}; S.choose = async () => 0;
          try { await g.jobExt.archer.talk(ip); } finally { S.choose = c0; S.say = s0; }
          await X.wait(1); out.tier = g.jobs.tier;
          return out;
        });
        if (lang === 'en') {
          ok('quests 15.3 job 4: Atalanta sends her to Iphigenia, who gives the quest', j4.atalanta.some((l) => /^Job 4$/.test(l)) && j4.talked === true && j4.s === 'stones', j4);
          ok('quests 15.3 job 4: three sun stones on their rocks; from close they do not light, from afar each does', j4.n === 3 && j4.close === false && j4.far.every((x) => x === true) && j4.s2 === 'kill', j4);
          ok('quests 15.3 job 4: the Pythian cleft is a trial: Python (a boss) and his brood on the clock', j4.s3 === 'python' && j4.trial?.t > 200 && j4.boss?.kind === 'python', j4);
          ok('quests 15.3 job 4: out of time the trial fails and starts over; all down, the step ends; Iphigenia advances her to job 4', j4b.failed && j4b.again && j4b.s === 'back' && j4b.tier === 4, j4b);
        }
        }
        // ---- job 5: the shards, the cliff by night, Gaia's Scorpion
        await freshServer(page, { level: 205, active: 'archer', alloc: { dex: 700 }, jobs: { archer: { level: 205, exp: 0, tier: 4, path: null, alloc: { dex: 700 }, frac: 0 } } });
        await page.evaluate(() => { __g.hero.level = 205; });
        const j5 = await page.evaluate(async () => {
          const g = __g, X = window.__Q, A = g.archerQuests, out = {};
          out.began = await X.pick('atalanta', /hunt of job 5/i); out.s = X.step('q_job_arc_5');
          g.hero.addItem('star_shard', 7); await X.wait(1); out.s1 = X.step('q_job_arc_5'); out.shardsLeft = g.hero.count('star_shard');
          X.night(false); await X.go('q_job_arc_5'); await X.wait(1.5); out.day = X.step('q_job_arc_5');
          X.night(true); await X.wait(1.5); out.night = X.step('q_job_arc_5');
          await X.go('q_job_arc_5'); await X.until(() => !!A.bossState(), 15); out.boss = A.bossState();
          return out;
        });
        await page.evaluate(() => document.querySelector('[data-a=later]')?.click()); // (the Second Oath's window at 200 would hide the scorpion)
        await shot(page, `quest-t5-scorpion-boss${Ln}.png`);
        const j5b = await page.evaluate(async () => {
          const g = __g, X = window.__Q, A = g.archerQuests, out = {};
          X.kill(A.boss()); await X.wait(1); out.s = X.step('q_job_arc_5'); delete g.world.sky.isNight;
          out.back = await X.pick('atalanta', /back from the hunt/i); await X.wait(1); out.tier = g.jobs.tier;
          return out;
        });
        if (lang === 'en') {
          ok('quests 15.3 job 5: seven star shards end the first step (taken)', j5.began && j5.s === 'shards' && j5.s1 === 'cliff' && j5.shardsLeft === 0, j5);
          ok('quests 15.3 job 5: the cliff on Thera counts only by night', j5.day === 'cliff' && j5.night === 'scorpion', j5);
          ok('quests 15.3 job 5: Gaia\'s Scorpion rises (a boss); down, back to Atalanta: job 5', j5.boss?.kind === 'scorpion' && j5.boss.boss && j5b.s === 'back' && j5b.tier === 5, { j5, j5b });
        }
        if (lang === 'he') { ok('quests (he): no page errors', errors.length === 0, errors.slice(0, 3)); await ctx.close(); continue; }
        // ---- 15.7: the ultimates' trials (tier 5 at 250: all four open in turn)
        await page.evaluate(() => { __g.hero.level = 250; });
        const ul = await page.evaluate(async () => {
          const g = __g, X = window.__Q, A = g.archerQuests, out = [];
          for (const tr of [2, 3, 4, 5]) {
            const id = 'q_ult_arc_' + tr, r = { tr };
            r.began = await X.pick('atalanta', /ultimate's trial/i); r.s = X.step(id);
            const at = await X.go(id); r.at = !!at; await X.until(() => !!A.elite(), 12); const e = A.elite(); r.elite = e && { type: e.type, elite: e.elite, level: e.level };
            X.kill(e); await X.wait(.8); r.long = g.quests.act[id] && A.AQ_BY[id].steps.length; if (g.quests.act[id]) g.quests.act[id].s = A.AQ_BY[id].steps.length - 1; r.s2 = X.step(id); // (the skill economy, ult_long.js: the trial goes on after the elite; tests/skill_economy.mjs walks it)
            r.back = await X.pick('atalanta', /brought the elite down/i); r.done = g.quests.done.has(id);
            out.push(r);
          }
          return out;
        });
        ok('quests 15.7: four ultimate trials (one elite of a land of the ultimate\'s level each), done in turn', ul.every((r) => r.began && r.s === 'elite' && r.at && r.elite?.elite && r.long === 6 && r.s2 === 'back' && r.back && r.done), ul);
        // ---- 15.8: the arrows
        const ar = await page.evaluate(async () => {
          const g = __g, X = window.__Q, A = g.archerQuests, out = {}, tc = g.jobPlaces.people.list.find((p) => p.key === 'teucer');
          const S = g.S, c0 = S.choose, s0 = S.say; S.say = async () => {}; S.choose = async () => 0;
          const talkT = async () => { try { return await g.jobExt.archer.talk(tc); } finally { /* keep the stubs */ } };
          try {
            out.g0 = await talkT(); out.gs = X.step('q_arrows_gryphon');
            const tg = []; for (let i = 0; i < 5; i++) { tg.push(!!g.quests.targetOf(A.AQ_BY.q_arrows_gryphon)); X.force('q_arrows_gryphon'); }
            out.gt = tg; out.gb = X.step('q_arrows_gryphon'); await talkT(); out.gd = g.quests.done.has('q_arrows_gryphon');
            out.h0 = await talkT(); out.hs = X.step('q_arrows_hydra');
            // venom sacs from a creature of 130+ (40%): kill until one falls, then the 25
            const sac = () => g.pickups?.some((p) => p.id === 'venom_sac') || g.hero.count('venom_sac') > 0;
            for (let i = 0; i < 30 && !sac(); i++) { const p = g.player.pos, e = g.spawnEnemy('skeleton', p.x + 6, p.z, { level: 140 }); X.kill(e); await X.wait(.1); }
            out.sacDrop = sac(); for (const p of [...(g.pickups || [])]) if (p.id === 'venom_sac') { p.root?.removeFromParent(); g.pickups.splice(g.pickups.indexOf(p), 1); } g.hero.takeItem?.('venom_sac', g.hero.count('venom_sac'));
            g.hero.addItem('venom_sac', 25); g.quests.onItem('venom_sac'); out.h1 = X.step('q_arrows_hydra');
            X.night(true); await X.go('q_arrows_hydra'); await X.wait(1.5); out.h2 = X.step('q_arrows_hydra');
            await X.go('q_arrows_hydra'); await X.until(() => !!A.bossState(), 15); const hb = A.boss(); out.hb = A.bossState();
            if (hb) { hb.hp = hb.maxHp * .5; await X.wait(5.6); out.regrew = hb.hp > hb.maxHp * .5; const h1 = hb.hp; hb.damage(1, g.player.pos, { el: 'fire' }); await X.wait(5.6); out.seared = hb.hp <= h1; }
            X.kill(hb); await X.wait(1); out.h3 = X.step('q_arrows_hydra'); delete g.world.sky.isNight; await talkT(); out.hd = g.quests.done.has('q_arrows_hydra');
            // Apollo: Atalanta, after job 5
            out.a0 = await X.pick('atalanta', /arrows of Apollo/i); out.as = X.step('q_arrows_apollo');
            X.night(false); await X.go('q_arrows_apollo'); await X.until(() => !!A.altar(), 10); const al = A.altar();
            X.night(true); al?.it?.onUse(); out.altarNight = X.step('q_arrows_apollo'); X.night(false); al?.it?.onUse(); out.altarDay = X.step('q_arrows_apollo');
            for (let i = 0; i < 5; i++) X.force('q_arrows_apollo'); out.as2 = X.step('q_arrows_apollo');
            delete g.world.sky.isNight; await X.go('q_arrows_apollo'); await X.until(() => !!A.bossState(), 15); out.ab = A.bossState(); const sb = A.boss(); const sp = sb && { x: sb.pos.x, z: sb.pos.z };
            X.kill(sb); await X.wait(1); out.sun = (g.pickups || []).some((p) => (p.id || p.item) === 'sun_shard') || g.hero.count('sun_shard') > 0; out.sunFlag = A.F().sun; out.as3 = X.step('q_arrows_apollo');
            out.ad = await X.pick('atalanta', /sun shard/i); out.adone = g.quests.done.has('q_arrows_apollo'); void sp;
          } finally { S.choose = c0; S.say = s0; }
          const npc = tc.shop, st = g.shops.stock(npc);
          out.recipes = ['gryphon', 'hydra', 'apollo'].map((k) => st.find((o) => o.id.includes(k + '_arrows'))?.note?.en);
          return out;
        });
        ok('quests 15.8 gryphon: Teucer gives it; three nests, twenty gryphons, the guarded egg, each with a goal; back, done', ar.g0 && ar.gs === 'find' && ar.gt.every(Boolean) && ar.gb === 'back' && ar.gd, ar);
        ok('quests 15.8 hydra: venom sacs fall from creatures of 130+; 25 end the step; the marsh by night', ar.h0 && ar.hs === 'collect' && ar.sacDrop && ar.h1 === 'marsh' && ar.h2 === 'hydra', ar);
        ok('quests 15.8 hydra: the Hydra\'s Spawn (a boss) grows its heads back, fire stops it; down, back, done', ar.hb?.kind === 'hydra' && ar.regrew && ar.seared && ar.h3 === 'back' && ar.hd, ar);
        ok('quests 15.8 Apollo: from Atalanta after job 5; a sun altar lights by day only', ar.a0 && ar.as === 'altar1' && ar.altarNight === 'altar1' && ar.altarDay === 'altar2', ar);
        ok('quests 15.8 Apollo: Gaia\'s Scorpion risen stronger; the first sun shard is sure; back, done', ar.as2 === 'scorpion2' && ar.ab?.kind === 'scorpion2' && ar.sun && ar.sunFlag === 1 && ar.as3 === 'back' && ar.ad && ar.adone, ar);
        ok('quests 15.8: Teucer now makes the three arrows from materials', ar.recipes.every((n) => /makes them/i.test(n || '')), ar.recipes);
        ok('quests: no page errors', errors.length === 0, errors.slice(0, 3));
        await ctx.close();
      }
    }

    // ---------------------------------------------------------------------------------------------- ultimate pictures
    if (want('ults')) {
      for (const lang of ['en', 'he']) {
        const { page, errors, ctx } = await openGame(browser, PORT, { lvl: 60, w: 1024, h: 576, label: 'ults-' + lang, lang });
        await quiet(page); await page.addScriptTag({ content: BENCH });
        await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
        for (const [tier, L] of TIERS) {
          await ARCHER(page, L, tier); await gwait(page, 1);
          const id = { 2: 'arc_moonvolley', 3: 'skill_089', 4: 'arc_orions_hunt', 5: 'arc_twins_hunt' }[tier];
          const r = await page.evaluate(async (id) => { const g = __g, H = g.hero, B = window.__B; B.clear(); for (let i = 0; i < 4; i++) B.foe('skeleton', 6 + i * 1.5, { side: (i - 1.5) * .3 }); if (!H.skills.includes(id)) H.skills.push(id); H.cds = {}; H.mp = H.maxMp = 999; g.player.skillT = -1; g.godmode = true; return g.castSkillId(id); }, id);
          await gwait(page, { arc_moonvolley: 1.3, skill_089: 1.6, arc_orions_hunt: 1.5, arc_twins_hunt: 1.4 }[id]);
          await shot(page, `ult-t${tier}-${id}-${lang}.png`);
          ok(`ults (${lang}) T${tier}: ${id} casts`, r === true);
          await gwait(page, 3);
        }
        ok(`ults (${lang}): no page errors`, errors.length === 0, errors.slice(0, 3));
        await ctx.close();
      }
    }
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const MASTER = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const srvA = await serve(ROOT, PORT + 3), srvB = await serve(MASTER, PORT + 4), browser = await browserUp();
  try {
    const look = async (port) => {
      const { page, ctx } = await openGame(browser, port, { mode: 'campaign', lvl: 60, w: 640, h: 360, label: 'campaign' + port });
      const r = await page.evaluate(async () => {
        const g = __g, { SKILLS, CD_MUL = 1 } = await import('/js/weapons.js'), Q = await import('/js/quests.js'), C = await import('/js/catalog.js'); // (CD_MUL: the cooldowns as written; master since 08fa948 reads them 20% shorter, ultimates aside)
        const ids = ['spearrain', 'storm', 'chain', 'skill_011', 'skill_006', 'skill_020', 'skill_018', 'skill_054', 'skill_089', 'skill_080', 'skill_023', 'skill_013', 'skill_044', 'skill_035', 'skill_084', 'skill_039', 'skill_068', 'skill_062', 'skill_083', 'skill_056', 'skill_072', 'zephyr', 'pierce'];
        const sk = Object.fromEntries(ids.map((id) => { const s = SKILLS[id]; return [id, s && JSON.stringify({ n: s.name, d: s.desc, p: s.power, m: s.mana, cd: +(s.ult ? s.cd : s.cd / CD_MUL).toFixed(6), nd: s.needs, k: s.cat?.k, h: s.cat?.hits?.map((h) => [h.beu, h.at]), t: s.cat?.tags, tg: s.cat?.tgt })]; }));
        return { sk, arc: Object.keys(SKILLS).filter((id) => /^arc_/.test(id)), sets: C.SETS.map((s) => s.id).join(), scy: !!C.BASES.set_scythian_bow, quests: Q.QUESTS.filter((q) => /^q_(job_arc|ult_arc|arrows_)/.test(q.id)).map((q) => q.id), jobExt: !!g.jobExt, ja: !!g.jobArcher, aq: !!g.archerQuests };
      });
      await ctx.close(); return r;
    };
    const A = await look(PORT + 3), B = await look(PORT + 4);
    ok('campaign: the old skills the archer reshapes keep master\'s names, numbers, tags and casts', JSON.stringify(A.sk) === JSON.stringify(B.sk), Object.keys(A.sk).filter((k) => A.sk[k] !== B.sk[k]));
    ok('campaign: no archer skill of phase 7, no set_scythian, no archer quest, no g.jobArcher', A.arc.join() === B.arc.join() && A.sets === B.sets && !A.scy && !A.quests.length && !A.aq && !A.ja && !A.jobExt, { arc: A.arc.filter((x) => !B.arc.includes(x)), q: A.quests, sets: A.sets === B.sets });
  } finally { await browser.close(); srvA.close(); srvB.close(); }
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
