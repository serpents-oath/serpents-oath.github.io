// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 7.1-7.3, 10 "the rogue, jobs 2-5", 6.6, 12.1-12.2, 15.4, 15.7, 16.2-16.3, 18.2;
// Roy 28.10: "every skill of tiers 2-5, fully playable"): the rogue's later tiers, online.
//   sim       tools/jobsim_all.mjs (balance-all.md): as the game plays it, every tier on its 13.3 target (+-5%) at its representative level
//   cast      every skill of tiers 2-5 casts at 300 and does its damage (the table's BEU x tierK x the tier's knob x her unit,
//             within the blow's spread) or its effect; its mana and its cooldown; the weapon each needs (short / pair)
//   effects   stealth and the ambush (+80% and a sure critical, it breaks), Nyx's dome (hidden in it, the foes blinded),
//             control (+30%, sure critical), Hamstring's slow and Expose, Erebus' execute, Coup de Grace on the poisons, Lethe's
//             forgetting, Theft's heal and stolen blessing, the Heist's stealth, Talaria's three charges, the Shadows' echoes,
//             the masteries (Viper's Bite -1 s, x1.15 on tiers 1-2 at 5)
//   tiers     the advancements one by one (the tier's quest gates Autolycus' button): the free skills and the starter piece
//   shop      Agamede sells the ultimates at x1.5 only after their trial; Sinon has the Night Thief's pieces; the set counts
//   quests    every quest of 15.4 / 15.7 is in the list, its steps have places, and the special steps run (Charon, the hound,
//             the matriarch's alarm, Argus' eyes, the elites); a whole tier quest ends at Autolycus and advances her
//   shots     each tier's ultimate, he and en (SHOTS)
//   campaign  branch vs master (git archive of BASE_REF on PORT+1): the same skills and numbers, no rogue module, no quests
//   IDS=a,b (cast: only these skills)
//   node tests/jobs_rogue.mjs [sim|cast|shots|effects|tiers|shop|quests|campaign ...]   Env: PORT (default 9841), BASE_REF (4689dcf), SHOTS
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, masterTree, tierGrowthBad, ROOT, SHOTS } from './jobs_testkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9841), BASE_REF = process.env.BASE_REF || '4689dcf';
const OUT = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 600000, polling: 100 }).catch(() => {}); };

// ------------------------------------------------------------------------------------------------ sim
if (want('sim')) {
  // balance-all.md (28.10): one convention for the four jobs: as the game plays it (casts, mana and damage by the skill's tier window, 29.10), on 13.3's target at the representative level
  const all = JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/jobsim_all.mjs'), '--json'], { encoding: 'utf8' })), at = (L) => all.rows.find((r) => r.L === L);
  const offs = [60, 115, 175, 250].map((L) => +((at(L).rogue.one / at(L).rogue.target - 1) * 100).toFixed(1));
  ok(`sim 13.1: as the game plays it, the rogue's single target within 5% of 13.3's target at 60 / 115 / 175 / 250: ${offs.join(', ')}%`, offs.length === 4 && offs.every((x) => Math.abs(x) <= 5), offs);
  const gb = await tierGrowthBad(); ok('sim 7.1 / 7.2 by the skill\'s tier: mana grows 30 levels from its tier\'s start, damage until the next tier (jobt1data.js)', gb.length === 0, gb);
}

// ------------------------------------------------------------------------------------------------ the bench (in the page)
const BENCH = `window.__B = (() => {
  const g = __g;
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent?.(); } g.enemies.length = 0; };
  const item = async (cat, lv) => { const C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel(cat, lv); const id = C.makeId(b, lv, 0); C.resolve(id); return id; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return { style: H.W.style, off: H.gear.shield }; };
  const foe = (type = 'skeleton', dist = 3.2, o = {}) => { const p = g.player, a = p.facing;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level, elite: !!o.elite }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9; e.petT = 0;
    e.facing = o.back ? a : a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push({ a: op.crit ? amt / 1.75 : amt, crit: !!op.crit, raw: amt }); log.raw = (log.raw || 0) + amt; return od(amt, from, op); }; e.__log = log;
    let hpv = e.hp, lost = 0; Object.defineProperty(e, 'hp', { get: () => hpv, set: (v) => { if (v < hpv && hpv - v < 1e8) lost += hpv - v; hpv = v; }, configurable: true }); e.__lost = () => lost;
    e.__slows = []; const os = e.slowBy.bind(e); e.slowBy = (k, d) => { e.__slows.push([k, d]); return os(k, d); }; return e; };
  let home = null; const setHome = () => { const p = g.player; home = { x: p.pos.x, z: p.pos.z, f: p.facing }; };
  const reset = () => { const H = g.hero, p = g.player, R = g.jobRogue.RS; clear(); if (home && Math.hypot(p.pos.x - home.x, p.pos.z - home.z) > .3) { p.pos.x = home.x; p.pos.z = home.z; p.pos.y = g.groundAt ? g.groundAt(home.x, home.z) : p.pos.y; } if (home) { p.facing = home.f; if (p.rig?.root) p.rig.root.rotation.y = home.f; } p.vel?.set?.(0, 0, 0); H.cds = {}; H.mp = H.maxMp = Math.max(H.maxMp, 5000); p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp; R.until = -1; R.nyx = null; R.echo = null; R.luck = -1; R.pend = null; p.veiled = false; g.playerVeiled = false; };
  return { clear, wear, foe, item, reset, setHome };
})();`;
// to a tier: luck enough on the stand-in server, then advance (the oath first)
const toTier = (page, n) => page.evaluate(async (n) => {
  const g = __g, J = g.jobs, out = [];
  if (!J.active) out.push((await J.advance('rogue'))?.code || 'ok');
  while ((J.tier || 1) < n) { window.__dv.row.alloc.luk = 600; const r = await J.advance('rogue'); out.push(r?.code || 'ok'); if (!r?.ok) break; }
  return { tier: J.tier, active: J.active, out };
}, n);
const away = (page) => page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon') || T.roads[0], q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); window.__B?.setHome?.(); }); // (out of a town's peace; the bench's spot)
// a picture with no window over the scene (the Second Oath's notice comes at 30 with a job)
const snap = async (page, name) => { await page.evaluate(() => { try { document.getElementById('secondoath')?.remove(); } catch { /* none */ } }); await gwaitShort(page);
  try { // (the testkit's shot, with a longer wait: the box is busy and the fonts come late)
    await mkdir(SHOTS, { recursive: true }); const b = await page.screenshot({ timeout: 240000, animations: 'allow', caret: 'initial' }), f = path.join(SHOTS, name);
    await writeFile(f, b, { flag: SHOTS.startsWith('/mnt/') ? 'wx' : 'w' }).catch(async (e) => { if (e.code === 'EEXIST') await writeFile(f.replace(/\.png$/, `-${Date.now()}.png`), b, { flag: 'wx' }); else throw e; }); console.log('      shot', name);
  } catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); }
};
const gwaitShort = (page) => gwait(page, .15);
const WAIT = { rog_hermes_heist: 3, rog_night_of_nyx: 7, skill_092: 6, skill_095: 7, skill_004: 7, skill_024: 7, hydra: 9, skill_047: 7, skill_058: 7, rog_lethe_poison: 7, rog_storm_of_blades: 2.4, skill_064: 6, skill_082: 5, skill_042: 3, skill_034: 4.5 };

if (want('cast') || want('effects') || want('tiers') || want('shop') || want('quests') || want('shots')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    // ---------------------------------------------------------------------------------------------- tiers
    if (want('tiers')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 200, w: 800, h: 450, label: 'tiers' });
      await quiet(page); await freshServer(page, { level: 200 });
      await page.evaluate(() => { const H = __g.hero; H.skills = H.skills.filter((id) => !__g.jobRogue.R[id]); __g.hero.slots = __g.hero.slots.map((s) => (s && __g.jobRogue.R[s] ? null : s)); });
      ok('tiers: the oath', (await toTier(page, 1)).active === 'rogue');
      await page.evaluate(() => { const G = __g.rogueGear, f = G.tierStarter; window.__gifts = []; G.tierStarter = (tr) => { const r = f(tr); window.__gifts.push([tr, r]); return r; }; });
      for (const tr of [2, 3, 4, 5]) {
        const gate = await page.evaluate(async (tr) => { const g = __g, x = g.jobExt.rogue, { TIER_QUEST } = await import('/js/online/jobs/rogue_quests.js'); const before = x.tierGate(tr); g.quests.done.add(TIER_QUEST[tr]); return { before, after: x.tierGate(tr) }; }, tr);
        ok(`tiers 15.4: job ${tr} waits for its quest (Autolycus' button), then opens`, gate.before === false && gate.after === true, gate);
        const r = await toTier(page, tr); await gwait(page, 1.2);
        const got = await page.evaluate(async (tr) => { const g = __g, { FREE_T } = await import('/js/online/jobs/rogue_data.js'); const own = [...g.hero.gearOwned, ...g.hero.weapons]; return { free: FREE_T[tr].filter((id) => g.hero.skills.includes(id)), want: FREE_T[tr], gifts: window.__gifts.filter(([t, id]) => t === tr && id && own.includes(id)).map(([, id]) => id) }; }, tr);
        ok(`tiers 7.3: job ${tr} gives its two free skills (${got.want.join(', ')})`, r.tier === tr && got.free.length === 2, { r, got });
        ok(`tiers 18.2: job ${tr} gives the tier's starter piece${tr === 2 ? ' (the Night Thief\'s hood)' : tr === 4 ? ' (a charm)' : ' (a pair of blades)'}`, got.gifts.some((x) => (tr === 2 ? /set_nightthief_helmet/.test(x) : tr === 4 ? /charm|gyges/.test(x) : /pair|keres|twin|blades|rog/.test(x))), got.gifts);
      }
      const m = await page.evaluate(async () => { const { T1, JOB_MUL } = await import('/js/online/jobt1data.js'); __g.jobRogue.refresh(true); return { fangs: T1.fangs.cd, mul: JOB_MUL.rogue, s057: (await import('/js/weapons.js')).SKILLS.skill_057.cd }; });
      ok('tiers 10: the masteries at job 5: Viper\'s Bite -1 s, the first tiers x1.15 (the job knob), Triple Shadowstep -2 s', m.fangs > 0 && m.s057 === 16 && m.mul > 1, m);
      ok('tiers: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- cast
    if (want('cast')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 300, w: 800, h: 450, label: 'cast' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      await freshServer(page, { level: 300 });
      await page.evaluate(async () => { const { TIER_QUEST } = await import('/js/online/jobs/rogue_quests.js'); for (const q of Object.values(TIER_QUEST)) __g.quests.done.add(q); });
      ok('cast: a rogue of job 5 at 300', (await toTier(page, 5)).tier === 5);
      await gwait(page, .8); await away(page);
      const results = {};
      for (const cat of ['dagger', 'rogPair']) {
        await page.evaluate(async (cat) => { const B = window.__B; await B.wear(await B.item(cat, 300)); }, cat); await gwait(page, .8);
        const ids = await page.evaluate(async () => { const g = __g, H = g.hero; for (const id of Object.keys(g.jobRogue.R)) if (!H.skills.includes(id)) H.skills.push(id); g.jobRogue.refresh(true); return Object.keys(g.jobRogue.R).filter((id) => !g.jobs.skillLock(id)); });
        for (const id of ids) {
          if (results[id]?.ok || (process.env.IDS && !process.env.IDS.split(',').includes(id))) continue;
          const r = await page.evaluate(async (id) => {
            const g = __g, H = g.hero, p = g.player, B = window.__B, Rg = g.jobRogue, T = Rg.R[id], { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { tierK } = await import('/js/online/jobt1data.js'), { ROG_MUL } = await import('/js/online/jobs/rogue_data.js');
            B.reset(); const e = B.foe(SKILLS[id].cat?.tgt === 'proj' ? 'cyclops' : 'skeleton', id === 'rog_lethe_poison' ? 6 : id === 'rog_talaria_dash' ? 3 : 2.4);
            const mp0 = H.mp, unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
            const K = tierK(H.level, T.tier) * ROG_MUL[5] * (T.tier <= 2 ? 1.15 : 1); // (the knob of the tier she holds, on every skill: balance-all.md)
            const want = T.beu * K * unit, ev = { beu: 0, mul: 0, n: 0 };
            const off = g.skillCore?.on?.((x) => { if (x.e !== e || x.id !== id || (x.type !== 'strike' && x.type !== 'dotTick')) return; ev.beu += x.beu; ev.mul += x.mul; ev.n++; });
            const cast = g.castSkillId(id);
            window.__probe = { id, e, want, mp0, ev, off, unit, K, cat: !!SKILLS[id].cat };
            return { cast, want: Math.round(want), mana: SKILLS[id].mana, spent: Math.round(mp0 - H.mp), cd: H.cds[id] || 0, cdWant: SKILLS[id].cd, beu: T.beu, cat: !!SKILLS[id].cat, K: +K.toFixed(3) };
          }, id);
          await gwait(page, WAIT[id] || 2.6);
          const after = await page.evaluate(() => {
            const g = __g, P = window.__probe, e = P.e; P.off?.();
            const got = e.__log.reduce((a, x) => a + x.a, 0) + Math.max(0, e.__lost() - (e.__log.raw || 0)), raw = (e.__log.raw || 0) + Math.max(0, e.__lost() - (e.__log.raw || 0));
            // a catalog skill: what landed (its blows' and ticks' BEU, the core's own count) at the tier's factor, per BEU landed
            const per = P.ev.beu ? got / (P.ev.mul * P.unit) : null, kSeen = P.ev.beu ? P.ev.mul / P.ev.beu : null;
            return { got: Math.round(got), raw: Math.round(raw), n: e.__log.length, ratio: P.want ? +(got / P.want).toFixed(2) : null, rawRatio: P.want ? +(raw / P.want).toFixed(2) : null, landed: P.ev.beu ? +(P.ev.beu).toFixed(2) : null, per: per && +per.toFixed(2), kSeen: kSeen && +kSeen.toFixed(3) };
          });
          // the ways a skill's damage is checked: a sure critical (Shadow Step) counts whole; Nyx's dome strikes are ambushes (x1.8);
          // a catalog skill: every landed BEU at the tier's factor (K seen = K), within the spread, and most of the table landed
          const AMB = { rog_night_of_nyx: 1.8 }, RAW = new Set(['blink']), KMOD = new Set(['rog_erebus_strike', 'rog_coup_de_grace']);
          let okDmg = true, how = '';
          if (r.beu && r.cat && after.landed != null) {
            const k = (AMB[id] || 1);
            okDmg = after.per / k >= .8 && after.per / k <= 1.3 && (KMOD.has(id) || Math.abs(after.kSeen / r.K - 1) < .03) && after.landed >= r.beu * .5;
            how = `${after.landed} of ${r.beu} BEU landed at K ${after.kSeen} (want ${r.K}), x${(after.per / k).toFixed(2)} a BEU${AMB[id] ? ' (ambushes x1.8 counted out)' : ''}`;
          } else if (r.beu) {
            const x = RAW.has(id) ? after.rawRatio : after.ratio; okDmg = x >= .8 && x <= 1.3; how = `${RAW.has(id) ? after.raw : after.got} vs ${r.want} (x${x}${RAW.has(id) ? ', its sure criticals in' : ''}, ${after.n} blows)`;
          }
          const okMana = r.spent === r.mana && (r.mana === 250) === !!(await page.evaluate((id) => __g.jobRogue.R[id].ult, id));
          const okCd = r.cd > 0 || id === 'rog_talaria_dash';
          const pass = r.cast && okDmg && okMana && okCd;
          results[id] = { ok: pass, ...r, ...after };
          ok(`cast ${id}: casts${how ? `, ${how}` : ''}, ${r.spent} mana${r.mana === 250 ? ' (the ultimate\'s 250)' : ''}, cooldown ${r.cdWant} s`, pass, pass ? '' : { r, after });
        }
      }
      const missing = await page.evaluate((done) => Object.keys(__g.jobRogue.R).filter((id) => !done.includes(id)), Object.keys(results));
      if (!process.env.IDS) ok('cast: every skill of tiers 2-5 tried (36)', !missing.length && Object.keys(results).length === 36, missing);
      // the weapon each needs (7.3)
      const needs = await page.evaluate(async () => {
        const g = __g, B = window.__B, J = g.jobs; await B.wear(await B.item('dagger', 300)); const dag = { hydra: J.skillLock('hydra'), storm: J.skillLock('rog_storm_of_blades') };
        await B.wear('sa_grove_kopis@39'); const swd = { hamstring: J.skillLock('rog_hamstring'), smoke: J.skillLock('rog_smoke_screen') };
        await B.wear(await B.item('rogPair', 300)); const pair = { hydra: J.skillLock('hydra'), storm: J.skillLock('rog_storm_of_blades') };
        return { dag, swd, pair };
      });
      ok('cast 7.3: Heads of the Hydra needs a pair (a dagger: locked); the short-blade skills take a dagger or a pair; another weapon locks them', needs.dag.hydra && !needs.dag.storm && needs.swd.hamstring && !needs.pair.hydra && !needs.pair.storm, needs);
      ok('cast: no page errors', errors.length === 0, errors.slice(0, 3));
      console.log('      failed', Object.entries(results).filter(([, v]) => !v.ok).map(([k]) => k));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- shots (each tier's ultimate)
    if (want('shots')) {
      for (const lang of ['en', 'he']) {
        const { page, errors } = await openGame(browser, PORT, { lvl: 300, w: 1280, h: 720, label: 'shots-' + lang, lang });
        await quiet(page); await page.addScriptTag({ content: BENCH }); await freshServer(page, { level: 300 });
        await page.evaluate(async () => { const { TIER_QUEST } = await import('/js/online/jobs/rogue_quests.js'); for (const q of Object.values(TIER_QUEST)) __g.quests.done.add(q); });
        await toTier(page, 5); await gwait(page, .8); await away(page);
        await page.evaluate(async () => { const g = __g, B = window.__B, H = g.hero; await B.wear(await B.item('rogPair', 300)); for (const id of Object.keys(g.jobRogue.R)) if (!H.skills.includes(id)) H.skills.push(id); });
        for (const u of ['rog_hermes_heist', 'rog_night_of_nyx', 'skill_092', 'skill_095']) {
          await page.evaluate((u) => { const g = __g, B = window.__B, p = g.player; B.reset(); for (let i = 0; i < 4; i++) { const a = p.facing + (i - 1.5) * .5, d = 3.5 + (i % 2) * 2; const e = g.spawnEnemy(['satyr', 'wolf', 'satyr', 'boar'][i], p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, { level: 300 }); if (e) { e.maxHp = e.hp = 1e9; e.keepOut = () => {}; } } }, u); // (real monsters, rising as they do: the bench's still ones skip their models' entrance)
          await page.waitForFunction(() => __g.enemies.filter((e) => !e.dead).every((e) => e.rig?.root?.parent && e.state !== 'spawn' && !e.hidden), null, { timeout: 120000, polling: 250 }).catch(() => {}); await gwait(page, .5); // (their models in first)
          await page.evaluate((u) => { __g.hero.cds = {}; __g.castSkillId(u); }, u);
          await gwait(page, u === 'rog_night_of_nyx' ? 1.8 : u === 'rog_hermes_heist' ? .75 : 1.3);
          await snap(page, `rogue-ult${{ rog_hermes_heist: 2, rog_night_of_nyx: 3, skill_092: 4, skill_095: 5 }[u]}-${u}-${lang}.png`);
          await gwait(page, u === 'rog_night_of_nyx' ? 6 : 5);
        }
        ok(`shots (${lang}): no page errors`, errors.length === 0, errors.slice(0, 3));
        await page.context().close();
      }
    }

    // ---------------------------------------------------------------------------------------------- effects
    if (want('effects')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 300, w: 800, h: 450, label: 'effects' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      await freshServer(page, { level: 300 });
      await page.evaluate(async () => { const { TIER_QUEST } = await import('/js/online/jobs/rogue_quests.js'); for (const q of Object.values(TIER_QUEST)) __g.quests.done.add(q); });
      await toTier(page, 5); await gwait(page, .8); await away(page);
      await page.evaluate(async () => { const g = __g, B = window.__B, H = g.hero; await B.wear(await B.item('rogPair', 300)); for (const id of Object.keys(g.jobRogue.R)) if (!H.skills.includes(id)) H.skills.push(id); g.jobRogue.refresh(true); });
      await gwait(page, .6);
      // a plain blow and an ambush (Night Cloak), the blow's own spread averaged
      const blow = (hidden) => page.evaluate(async (hidden) => {
        const g = __g, B = window.__B, RS = g.jobRogue.RS; const out = [];
        for (let i = 0; i < 6; i++) { B.reset(); const e = B.foe('skeleton', 2.4); if (hidden) RS.stealth(3); g.hitEnemy(e, 1, false, g.player.pos, {}); out.push({ a: e.__log[0]?.a || 0, hiddenAfter: RS.hidden() }); }
        B.reset(); const e = B.foe('skeleton', 2.4), c0 = g.items.critAdd(e); RS.pend = null; if (hidden) RS.stealth(3); const c1 = g.items.critAdd(e); RS.pend = null; out.sure = c1 - c0; // (the bench keeps chance criticals off: the sure one is +1 to the roll)
        return { list: out, sure: out.sure };
      }, hidden);
      const plain = await blow(false), amb = await blow(true), avg = (l) => (l.list || l).reduce((a, x) => a + x.a, 0) / (l.list || l).length;
      const k = avg(amb) / Math.max(1, avg(plain));
      await page.evaluate((v) => { window.__plain = v; }, avg(plain));
      ok(`effects 12.1: an ambush is a sure critical and +80% (job 3+): x${k.toFixed(2)}, and the stealth breaks`, k > 1.6 && k < 2.0 && amb.list.every((x) => !x.hiddenAfter) && amb.sure >= 1 && plain.sure === 0, { k, sure: amb.sure, amb: amb.list[0], plain: plain.list[0] });
      const cl = await page.evaluate(async () => { const g = __g, B = window.__B, RS = g.jobRogue.RS; B.reset(); const e = g.spawnEnemy('skeleton', g.player.pos.x + 5, g.player.pos.z + 5, { level: 300 }); e.state = 'chase'; g.castSkillId('rog_night_cloak'); return { hid: RS.hidden(), until: +(RS.until - g.time).toFixed(1) }; });
      await gwait(page, .5);
      const cl2 = await page.evaluate(() => { const g = __g, e = g.enemies[0]; return { veiled: !!g.playerVeiled, tgt: e ? e.target?.() === g.player : null, state: e?.state }; });
      ok('effects 12.1: Night Cloak: 3 s of stealth, monsters lose her (no target, no chase)', cl.hid && cl.until >= 2.9 && cl2.veiled && cl2.tgt === false, { cl, cl2 });
      await snap(page, 'rogue-stealth-en.png');
      await gwait(page, 3.5);
      ok('effects 12.1: the stealth runs out', !(await page.evaluate(() => __g.jobRogue.RS.hidden() || __g.playerVeiled)));
      // Nyx's dome: hidden in it, blows are ambushes that do not break it, foes inside miss
      const nyx = await page.evaluate(async () => {
        const g = __g, B = window.__B, RS = g.jobRogue.RS; B.reset(); const e = B.foe('skeleton', 3); g.castSkillId('rog_night_of_nyx'); return true;
      });
      await gwait(page, .8);
      const nyx2 = await page.evaluate(() => {
        const g = __g, RS = g.jobRogue.RS, e = g.enemies.find((x) => !x.dead); g.critBonus = -5; const n0 = e.__log.length; g.hitEnemy(e, 1, false, g.player.pos, {}); const hit = e.__log[n0], c = g.items.critAdd(e); g.jobRogue.RS.pend = null;
        let miss = 0; for (let i = 0; i < 400; i++) if (g.jobs.evade(e.pos, { src: e })) miss++;
        return { inNyx: RS.inNyx(), hidden: RS.hidden(), k: hit ? hit.a / window.__plain : 0, sure: c, stillHidden: RS.hidden(), blind: (e._rog?.blind || 0) > g.time, miss: miss / 400 };
      });
      ok(`effects 10: Night of Nyx: in the dome she is hidden, every blow an ambush that keeps it, foes inside blinded (miss ${Math.round(nyx2.miss * 100)}%)`, nyx && nyx2.inNyx && nyx2.k > 1.6 && nyx2.k < 2 && nyx2.sure >= 1 && nyx2.stillHidden && nyx2.blind && nyx2.miss >= .22, nyx2);
      await gwait(page, 6.5);
      // control (12.2)
      const ctl = await page.evaluate(() => { const g = __g, B = window.__B, out = []; for (let i = 0; i < 6; i++) { B.reset(); const e = B.foe('skeleton', 2.4); e.stunT = 5; g.hitEnemy(e, 1, false, g.player.pos, {}); out.push(e.__log[0]); } B.reset(); const e = B.foe('skeleton', 2.4), c0 = g.items.critAdd(e); g.jobRogue.RS.pend = null; e.stunT = 5; const sure = g.items.critAdd(e) - c0; g.jobRogue.RS.pend = null; return { list: out, sure }; });
      const kc = avg(ctl) / Math.max(1, avg(plain));
      ok(`effects 12.2: a stunned foe takes a sure critical and +30% from her: x${kc.toFixed(2)}`, kc > 1.15 && kc < 1.45 && ctl.sure >= 1, { kc, sure: ctl.sure });
      // the single skills' effects
      const fx = async (id, setup, check, secs = 1.6) => {
        await page.evaluate(async ([id, setup]) => { const g = __g, B = window.__B; B.reset(); const e = B.foe('skeleton', 2.6); window.__e = e; window.__h0 = g.hero.hp; if (setup) await (0, eval)(setup)(g, e, B); g.castSkillId(id); }, [id, setup]);
        await gwait(page, secs);
        return page.evaluate(([check]) => (0, eval)(check)(__g, window.__e), [check]);
      };
      const ham = await fx('rog_hamstring', null, '(g, e) => ({ slow: e.__slows[0] || null, expose: !!e._t1?.expose && e._t1.expose.until > g.time })');
      ok('effects 10: Hamstring: a 40% slow for 4 s and Expose', ham.slow && Math.abs(ham.slow[0] - .4) < .01 && ham.expose, ham);
      const lo = await page.evaluate(() => { const g = __g, B = window.__B; B.reset(); const e = B.foe('skeleton', 2.6); window.__e = e; g.castSkillId('rog_erebus_strike'); return true; });
      await gwait(page, 1.2);
      const ex1 = await page.evaluate(() => { const e = window.__e; return e.__log.reduce((a, x) => a + x.a, 0); });
      await page.evaluate(() => { const g = __g, B = window.__B; B.reset(); const e = B.foe('skeleton', 2.6); e.maxHp = 1e10; window.__e = e; g.castSkillId('rog_erebus_strike'); });
      await gwait(page, 1.2);
      const ex2 = await page.evaluate(() => { const e = window.__e; return e.__log.reduce((a, x) => a + x.a, 0); });
      ok(`effects 10: Erebus Strike under 30% health: x${(ex2 / Math.max(1, ex1)).toFixed(2)} (+150%)`, lo && ex2 / ex1 > 2.1 && ex2 / ex1 < 2.9, { ex1, ex2 });
      const coup0 = await fx('rog_coup_de_grace', null, '(g, e) => e.__log.reduce((a, x) => a + x.a, 0)', 1.2);
      const coup = await fx('rog_coup_de_grace', '(g, e) => { const c = g.skillCore; for (let i = 0; i < 3; i++) e.addDot("poison", 500, 6); }', '(g, e) => ({ got: e.__log.reduce((a, x) => a + x.a, 0), left: (e.dots || []).filter((d) => d.kind === "poison").length + (e._sk || []).filter((d) => d.kind === "poison").length })', 1.2);
      ok(`effects 10: Coup de Grace eats the poison layers (none left) and is stronger for them (x${(coup.got / Math.max(1, coup0)).toFixed(2)})`, coup.left === 0 && coup.got > coup0 * 1.15, { coup0, coup });
      const le = await fx('rog_lethe_poison', null, '(g, e) => ({ forget: (e._rog?.forget || 0) > g.time, target: e.target?.() || null })', 1);
      ok('effects 10: Lethe Poison: an ordinary foe forgets everyone (3 s)', le.forget && !le.target, le);
      const th = await fx('rog_theft_from_gods', '(g, e) => { g.hero.hp = g.hero.maxHp * .5; g.player.hp = g.hero.hp; }', '(g, e) => ({ hp: g.hero.hp / g.hero.maxHp })', 1.4);
      ok(`effects 10: Theft from the Gods on an ordinary foe: 10% of her health back (${Math.round(th.hp * 100)}%)`, th.hp >= .58, th);
      const th2 = await page.evaluate(() => { const g = __g, B = window.__B; B.reset(); const e = B.foe('skeleton', 2.6, { elite: true }); e.elite = true; e.buffUntil = g.time + 30; e.buffK = 1.3; window.__e = e; g.castSkillId('rog_theft_from_gods'); return true; });
      await gwait(page, 1.4);
      const th3 = await page.evaluate(() => { const g = __g, e = window.__e; return { stolen: !((e.buffUntil || 0) > g.time), buff: (g.skillCore?.buffs || g.skillCore?.active || []).length ?? null, power: g.hero.stats.power }; });
      ok('effects 10: Theft from the Gods on an elite: its rage is gone (and hers for 8 s)', th2 && th3.stolen, th3);
      const hs = await page.evaluate(() => { const g = __g, B = window.__B; B.reset(); for (let i = 0; i < 3; i++) { const e = B.foe('skeleton', 3 + i * 2); e.buffUntil = g.time + 30; e.buffK = 1.3; } g.castSkillId('rog_hermes_heist'); return true; });
      await gwait(page, 2.2);
      const hs2 = await page.evaluate(() => { const g = __g; return { hidden: g.jobRogue.RS.hidden(), stolen: g.enemies.filter((e) => !e.dead && !((e.buffUntil || 0) > g.time)).length, hit: g.enemies.filter((e) => e.__log.length >= 3).length }; });
      ok('effects 10: Hermes\' Heist: three blows on each foe, their blessings stolen, 2 s of stealth after', hs && hs2.hidden && hs2.stolen === 3 && hs2.hit === 3, hs2);
      const sm = await fx('rog_smoke_screen', null, '(g) => ({ hidden: g.jobRogue.RS.hidden() })', .8);
      ok('effects 10: Smoke Screen: 2 s of stealth for her in the cloud', sm.hidden, sm);
      await gwait(page, 3);
      // Talaria's three charges
      const tal = await page.evaluate(async () => { const g = __g, B = window.__B; B.reset(); const out = []; for (let i = 0; i < 4; i++) { out.push(g.castSkillId('rog_talaria_dash')); await new Promise((r) => { const t0 = g.time; const f = () => (g.time - t0 > .45 ? r() : setTimeout(f, 30)); f(); }); g.player.skillT = -1; } return out; });
      ok('effects 10: Talaria Dash: three charges, a fourth waits', tal.slice(0, 3).every(Boolean) && !tal[3], tal);
      // the Shadows of Hermes: the next skills echo twice at 30%
      await page.evaluate(() => { const g = __g, B = window.__B; B.reset(); g.castSkillId('rog_shadows_of_hermes'); });
      await gwait(page, .8);
      await page.evaluate(() => { const g = __g, B = window.__B; const e = B.foe('skeleton', 2.6); window.__e = e; g.hero.cds = {}; g.player.skillT = -1; g.castSkillId('rog_hamstring'); });
      await gwait(page, 1.4);
      const sh = await page.evaluate(() => { const g = __g, e = window.__e; return { n: e.__log.length, echo: g.jobRogue.RS.echo?.n ?? 0, k: e.__log.length > 1 ? +(e.__log[1].a / e.__log[0].a).toFixed(2) : 0 }; });
      ok(`effects 10: Shadows of Hermes: a skill's blow echoes twice at 30% (x${sh.k}), one of the 5 used`, sh.n === 3 && sh.k > .2 && sh.k < .42 && sh.echo === 4, sh);
      ok('effects: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- shop
    if (want('shop')) {
      const { page, errors } = await openGame(browser, PORT, { lvl: 230, w: 800, h: 450, label: 'shop' });
      await quiet(page); await page.addScriptTag({ content: BENCH });
      await freshServer(page, { level: 230 });
      await page.evaluate(async () => { const { TIER_QUEST } = await import('/js/online/jobs/rogue_quests.js'); for (const q of Object.values(TIER_QUEST)) __g.quests.done.add(q); });
      await toTier(page, 5);
      const st = await page.evaluate(async () => {
        const g = __g, P = g.shops, H = g.hero, { TEMPLE_PRICE } = await import('/js/skillcat.js'), { R } = await import('/js/online/jobs/rogue_data.js');
        H.skills = H.skills.filter((id) => !['rog_hermes_heist', 'skill_095'].includes(id)); H.addItem?.('drachma', 1e7);
        const L0 = g.jobPlaces.people.list, npc = (role) => L0.find((p) => p.shop?.role === role && p.shop.job === 'rogue').shop;
        const tr = P.stock(npc('job_trainer')), u = tr.find((o) => o.id === 'rog_hermes_heist');
        const r0 = { price: u?.price?.[0]?.n, want: Math.round(TEMPLE_PRICE(R.rog_hermes_heist.lvl) * 1.5 / 50) * 50, can: u?.can, note: u?.note && u.note.en };
        g.quests.done.add('q_ult_rog_2'); const u2 = P.stock(npc('job_trainer')).find((o) => o.id === 'rog_hermes_heist');
        const lv0 = H.level; H.level = 100; const ou = P.stock(npc('job_outfitter')).filter((o) => /set_nightthief/.test(o.id)).map((o) => o.id); H.level = lv0; // (the set's window is 40-149)
        return { r0, can2: u2?.can, ou, all: tr.filter((o) => R[o.id]).length };
      });
      ok(`shop 7.3: Agamede's ultimate costs x1.5 (${st.r0.price} = ${st.r0.want}) and waits for Autolycus' trial`, st.r0.price === st.r0.want && st.r0.can === false && st.can2 === true, st.r0);
      ok(`shop 16.2: the trainer has every skill of the rogue's tiers (${st.all})`, st.all === 36, st.all);
      ok(`shop 16.3: Sinon sells the Night Thief's pieces at her level (100: ${st.ou.length})`, st.ou.length === 6, st.ou);
      const set = await page.evaluate(async () => {
        const g = __g, C = await import('/js/catalog.js'), H = g.hero, RS = g.jobRogue.RS, { nightthiefStage } = await import('/js/online/jobs/rogue_gear.js');
        const s0 = nightthiefStage(H), luk0 = g.jobs.gearStat('luk');
        for (const cat of ['helmet', 'body', 'boots']) { const id = C.makeId('set_nightthief_' + cat, 140, 0); C.resolve(id); if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.wear(id); }
        g.player.wearGear?.(); const s1 = nightthiefStage(H); RS.until = -1; RS.stealth(2); const dur = +(RS.until - g.time).toFixed(2);
        return { s0, s1, dur, luk: g.jobs.gearStat('luk') - luk0, set: !!C.SET_BY.nightthief, bases: C.BASE_IDS.filter((b) => /^set_nightthief_/.test(b)).length };
      });
      ok('shop 6.6: the Night Thief\'s set: 6 pieces; 3 worn = stage 2: stealth +1 s, LUK +10', set.set && set.bases === 6 && set.s0 === 0 && set.s1 === 2 && Math.abs(set.dur - 3) < .05 && set.luk === 10, set);
      await snap(page, 'rogue-set-en.png');
      ok('shop: no page errors', errors.length === 0, errors.slice(0, 3));
      await page.context().close();
    }

    // ---------------------------------------------------------------------------------------------- quests
    if (want('quests')) {
      for (const lang of ['en', 'he']) {
        const { page, errors } = await openGame(browser, PORT, { lvl: 230, w: 1280, h: 720, label: 'quests-' + lang, lang });
        await quiet(page); await page.addScriptTag({ content: BENCH });
        await freshServer(page, { level: 230 }); await toTier(page, 1);
        const list = await page.evaluate(async () => { const { JQ_BY } = await import('/js/online/jobquests.js'), { QUESTS } = await import('/js/online/jobs/rogue_quests.js'); return QUESTS.map((q) => ({ id: q.id, in: JQ_BY[q.id] === q, steps: q.steps.length })); });
        if (lang === 'en') ok('quests 15.4 / 15.7: q_job_rog_2..5 and q_ult_rog_2..5 are in the list', list.length === 8 && list.every((x) => x.in), list);
        // every step has a place on the map
        // (17.4, jobsbeta.js: a beta character past a tier's level starts its quest at the last step; at 230 that would skip
        // the steps played below, so the section plays each quest from its start and checks the shortcut on its own at the end)
        await page.evaluate(() => { const B = __g.jobsBeta; window.__short = B.shortcutStep; B.shortcutStep = () => -1; });
        await page.evaluate(async () => { const { JQ_BY } = await import('/js/online/jobquests.js'); window.__toStep = (qid, i) => { const Q = __g.quests, q = JQ_BY[qid]; if (!Q.act[qid]) Q.begin(qid, 'Autolycus'); let n = 0; while (Q.act[qid] && Q.act[qid].s < i && n++ < 12) Q.advance(q); return Q.act[qid]?.s; }; });
        const spots = await page.evaluate(async () => {
          const g = __g, Qs = g.quests, { QUESTS } = await import('/js/online/jobs/rogue_quests.js'), out = [];
          await new Promise((r) => setTimeout(r, 300)); // (the module's updater hooks the arrows in)
          for (const q of QUESTS) { Qs.begin(q.id, 'x'); q.steps.forEach((s, i) => { Qs.act[q.id].s = i; const at = Qs.targetOf(q); out.push([q.id, s.id || s.k, !!at]); }); delete Qs.act[q.id]; }
          return out.filter((x) => !x[2]);
        });
        if (lang === 'en') ok('quests: every step of every quest has a place', !spots.length, spots);
        const one = async (qid, tier, prep, shotName, check, secs = 2) => {
          await page.evaluate(async ([qid, prep]) => { const g = __g, Qs = g.quests; for (const q of Object.keys(Qs.act)) if (/rog_/.test(q) && q !== qid) delete Qs.act[q]; if (!Qs.act[qid]) Qs.begin(qid, 'Autolycus'); Qs.track(qid); await (0, eval)(prep)(g, Qs); }, [qid, prep]);
          await gwait(page, secs); await snap(page, shotName);
          return page.evaluate(([check]) => (0, eval)(check)(__g, __g.quests), [check]);
        };
        // tier 2: the pens by Pylos
        const pens = await one('q_job_rog_2', 2, `async (g, Qs) => { window.__toStep('q_job_rog_2', 2); const q = (await import('/js/online/jobquests.js')).JQ_BY.q_job_rog_2, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 4, at.z + 4); }`, `rogue-q2-pens-${lang}.png`, '(g, Qs) => ({ step: Qs.act.q_job_rog_2?.s, pens: g.jobRogueQ?.state?.().pens })', 2.5);
        if (lang === 'en') ok('quests 15.4 job 2: by the pens of Pylos the pens stand to be opened', pens.step === 2 && pens.pens > 0, pens);
        // tier 3: the matriarch's alarm
        const mom = await one('q_job_rog_3', 3, `async (g, Qs) => { window.__toStep('q_job_rog_3', 3); const q = (await import('/js/online/jobquests.js')).JQ_BY.q_job_rog_3, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 6, at.z + 6); }`, `rogue-q3-matriarch-${lang}.png`, '(g, Qs) => ({ step: Qs.extStep("q_job_rog_3"), st: g.jobRogueQ?.state?.().mother })', 3);
        if (lang === 'en') ok('quests 15.4 job 3: the matriarch of the minotaur-kin waits in the Labyrinth\'s heart', mom.step === 'assassin' && mom.st?.e, mom);
        // tier 4: Charon, then Cerberus
        const ch = await one('q_job_rog_4', 4, `async (g, Qs) => { const q = (await import('/js/online/jobquests.js')).JQ_BY.q_job_rog_4, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 3, at.z + 3); }`, `rogue-q4-charon-${lang}.png`, '(g, Qs) => ({ step: Qs.extStep("q_job_rog_4"), charon: g.jobRogueQ?.state?.().charon })', 2.5);
        if (lang === 'en') ok('quests 15.4 job 4: Charon stands by the Acheron for his obol', ch.step === 'charon' && ch.charon, ch);
        const hd = await one('q_job_rog_4', 4, `async (g, Qs) => { window.__toStep('q_job_rog_4', 2); }`, `rogue-q4-cerberus-${lang}.png`, '(g, Qs) => ({ step: Qs.extStep("q_job_rog_4"), hound: g.jobRogueQ?.state?.().hound })', 2.5);
        if (lang === 'en') ok('quests 15.4 job 4: Cerberus gives chase from the cap\'s chest', hd.step === 'flee' && hd.hound, hd);
        if (lang === 'en') {
          // 17.4: with the shortcut back on, at 230 the roads of tiers 2 and 4 start at their last step, and that step is playable
          await page.evaluate(() => { __g.jobsBeta.shortcutStep = window.__short; for (const q of ['q_job_rog_2', 'q_job_rog_4']) delete __g.quests.act[q]; });
          const p2 = await one('q_job_rog_2', 2, `async (g, Qs) => { const q = (await import('/js/online/jobquests.js')).JQ_BY.q_job_rog_2, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 4, at.z + 4); }`, `rogue-q2-short-${lang}.png`, '(g, Qs) => ({ step: Qs.act.q_job_rog_2?.s, short: Qs.act.q_job_rog_2?.short, pens: g.jobRogueQ?.state?.().pens })', 2.5);
          const p4 = await one('q_job_rog_4', 4, `async (g, Qs) => { const q = (await import('/js/online/jobquests.js')).JQ_BY.q_job_rog_4, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 3, at.z + 3); }`, `rogue-q4-short-${lang}.png`, '(g, Qs) => ({ step: Qs.extStep("q_job_rog_4"), short: Qs.act.q_job_rog_4?.short, hound: !!g.jobRogueQ?.state?.().hound, charon: g.jobRogueQ?.state?.().charon })', 2.5);
          ok('quests 17.4: at 230 job 2 starts at the third pen and job 4 at the flight from Cerberus (the pens by Pylos, the hound and Charon are there)', p2.step === 4 && p2.short && p2.pens > 0 && p4.step === 'flee' && p4.short && p4.hound && p4.charon, { p2, p4 });
          await page.evaluate(() => { __g.jobsBeta.shortcutStep = () => -1; });
        }
        // tier 5: Argus' eyes
        const ar = await one('q_job_rog_5', 5, `async (g, Qs) => { window.__toStep('q_job_rog_5', 2); const q = (await import('/js/online/jobquests.js')).JQ_BY.q_job_rog_5, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 8, at.z + 8); }`, `rogue-q5-argus-${lang}.png`, '(g, Qs) => ({ step: Qs.extStep("q_job_rog_5"), argus: g.jobRogueQ?.state?.().argus && { open: g.jobRogueQ.state().argus.open, sleep: g.jobRogueQ.state().argus.sleep } })', 3);
        if (lang === 'en') {
          ok('quests 15.4 job 5: Argus with his 24 eyes', ar.step === 'argus' && ar.argus?.open === 24, ar);
          const sl = await page.evaluate(() => { const Q = __g.jobRogueQ; Q.shut(24); const a = Q.state().argus; return a && { open: a.open, sleep: a.sleep }; });
          await gwait(page, .6);
          const sl2 = await page.evaluate(() => { const a = __g.jobRogueQ.state().argus; return { a: a && { open: a.open, sleep: a.sleep }, hidden: __g.jobRogue.RS.hidden() }; });
          ok('quests 15.4 job 5: every eye shut: Argus sleeps and she is hidden', sl && sl2.a && sl2.a.sleep > 0 && sl2.hidden, { sl, sl2 });
          // the ultimate's trial: its elite; a whole tier quest: Autolycus takes her back and up
          const ul = await one('q_ult_rog_2', 2, `async (g, Qs) => { const q = (await import('/js/online/jobquests.js')).JQ_BY.q_ult_rog_2, at = Qs.targetOf(q); if (at) await g.teleport(at.x + 6, at.z + 6); }`, 'rogue-ult2-trial-en.png', '(g) => g.jobRogueQ?.state?.().elites', 3);
          ok('quests 15.7: the ultimate\'s trial raises its elite', Array.isArray(ul) && ul.length >= 1, ul);
          const up = await page.evaluate(async () => {
            const g = __g, Qs = g.quests, x = g.jobExt.rogue; window.__dv.row.alloc.luk = 600; await g.onlineStats.bind('local'); g.jobs.refresh(); const ready = g.jobs.nextTier();
            window.__toStep('q_job_rog_2', 5);
            const S0 = g.S; const opts = []; g.S = { ...S0, say: async () => {}, talk: async () => {} };
            x.masterOptions({ add: (l, fn) => opts.push([l, fn]), say: async () => {}, key: 'autolycus' });
            const o = opts.find(([l]) => /I'm back/.test(l.en)); if (o) await o[1]();
            g.S = S0; return { done: Qs.done.has('q_job_rog_2'), tier: g.jobs.tier, opt: !!o, ready };
          });
          ok('quests 15.4: back at Autolycus the tier quest ends and he takes her up to job 2', up.opt && up.done && up.tier === 2, up);
        }
        ok(`quests (${lang}): no page errors`, errors.length === 0, errors.slice(0, 3));
        await page.context().close();
      }
    }
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ campaign
if (want('campaign')) {
  const mdir = await masterTree(BASE_REF, path.join(OUT, 'master-' + BASE_REF));
  const sB = await serve(ROOT, PORT), sM = await serve(mdir, PORT + 1), browser = await browserUp();
  try {
    const grab = async (port) => {
      const { page, errors, ctx } = await openGame(browser, port, { mode: 'campaign', lvl: 120, w: 800, h: 450, label: 'campaign' + port });
      const r = await page.evaluate(async () => {
        const g = __g, { SKILLS } = await import('/js/weapons.js'), C = await import('/js/catalog.js');
        const ids = ['blink', 'skill_004', 'shuttle', 'skill_024', 'thousand', 'veil', 'skill_010', 'hydra', 'skill_047', 'skill_034', 'skill_027', 'skill_079', 'skill_042', 'skill_022', 'skill_046', 'skill_058', 'skill_092', 'skill_057', 'skill_064', 'skill_078', 'skill_082', 'skill_095', 'skill_045', 'backstab', 'dash'];
        return { rogue: !!g.jobRogue, ext: !!g.jobExt, newSkills: Object.keys(SKILLS).filter((id) => /^rog_(hermes_heist|night_of_nyx|erebus|talaria|lethe|theft)/.test(id)).length,
          nums: ids.map((id) => { const s = SKILLS[id]; return s ? [id, s.name?.en, s.mana, s.cd, s.power, s.needs, s.poison ?? null] : [id, null]; }), set: !!C.SET_BY.nightthief, bases: C.BASE_IDS.length, veiled: !!g.playerVeiled };
      });
      await ctx.close(); return { r, errors };
    };
    const b = await grab(PORT), m = await grab(PORT + 1);
    ok('campaign: no rogue module, no jobs hooks, no new skills, no set (branch)', !b.r.rogue && !b.r.ext && b.r.newSkills === 0 && !b.r.set, b.r);
    ok('campaign: the old rogue skills keep their names and numbers as on master', JSON.stringify(b.r.nums) === JSON.stringify(m.r.nums), b.r.nums.filter((x, i) => JSON.stringify(x) !== JSON.stringify(m.r.nums[i])));
    ok('campaign: the catalog\'s bases are the same as on master', b.r.bases === m.r.bases, { b: b.r.bases, m: m.r.bases });
    ok('campaign: no page errors', !b.errors.length && !m.errors.length, [...b.errors, ...m.errors].slice(0, 3));
  } finally { await browser.close(); sB.close(); sM.close(); }
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
