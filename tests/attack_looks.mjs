// Attack looks (Roy 30.10: "no attack should look like, or be in the style of, another one"). Runs the online offline-play
// start in headless Chromium, casts each skill of the groups that were made distinct, and records what the cast puts in the
// world for its first second and a half: every new mesh (its geometry kind and colour) and every particle colour (g.fx.spawn).
// That set is the skill's effect signature. Checks:
//   cast     each skill casts (refused is a fail), and two skills of one group never share their cast function
//   distinct within a group, no two skills' signatures overlap by more than MAX_SIM (Jaccard)
//   basics   the mage's seven basic spells each fly their own projectile (mage_bolts.js), none the old shared orb
//   numbers  the skills' numbers are as on master (power, cd, mana, dur, range, hits: the look changed, not the play)
//   node tests/attack_looks.mjs [job ...]         Env: PORT (9781; a static server serving this folder), MAX_SIM (.5)
// Prints one line per check and "ATTACK LOOKS: n passed, m failed"; exits 1 on any failure.
import { ok, tally, browserUp, openGame, freshServer } from './jobs_testkit.mjs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = +(process.env.PORT || 9781), MAX_SIM = +(process.env.MAX_SIM || .5);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2), want = (j) => !only.length || only.includes(j);
// the groups that were made distinct (the audit's table: /mnt/project-files/serpents-oath/fixes-3010/attacks/attack-duplicates.md), by job
export const GROUPS = {
  mage: [['mag_twin_bolt', 'mag_triad_bolt', 'mag_moonfire_bolt', 'mag_chaos_shard', 'heal_serpent_dart', 'heal_laurel_dart', 'heal_elysian_dart'], ['heal_sun_dart', 'heal_light_of_judgment']],
  archer: [['skill_044', 'skill_068'], ['arc_double_shot', 'arc_piercing_arrow', 'arc_scatter_shot']],
  warrior: [['bluearc', 'cleave', 'crescent', 'titanedge']],
};
const BASICS = GROUPS.mage[0];
const WEAPON = { archer: 'bow', rogue: 'dagger', mage: 'wand', warrior: 'sword1' };

const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; for (const x of A) if (B.has(x)) i++; return A.size + B.size - i ? i / (A.size + B.size - i) : 1; };
const browser = await browserUp();
try {
  for (const job of Object.keys(GROUPS).filter(want)) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, w: 800, h: 450, label: job });
    await page.evaluate(async ([job, cat]) => {
      const g = __g, H = g.hero, p = g.player; if (g.spawner) g.spawner.update = () => {};
      const { devServer } = await import('/js/online/jobsdev.js');
      const dv = devServer(g, { level: 300, exp: 0, lethe: 1, active: job, jobs: { [job]: { level: 300, exp: 0, tier: 5, path: job === 'mage' ? 'hecate' : null, alloc: {}, frac: 0 } } });
      g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); H.clamp?.(); g.jobs.refresh();
      const C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel(cat, 280), w = C.makeId(b, 280, 0); C.resolve(w); if (!H.weapons.includes(w)) H.weapons.push(w); H.gear.shield = null; p.equip(w);
      if (job === 'archer') { const a = g.jobArms.namedId('arc_bronze_arrows'); C.resolve(a); H.gearOwned.push(a); H.wear(a); }
      p.wearGear(); g.jobs.refresh?.(); g.godmode = true; g.townPeace = false;
      const T = await import('/js/terrain.js'), q = T.roads[0].pts[Math.floor(T.roads[0].pts.length / 2)]; await g.teleport(q[0], q[1]);
      window.__pins = new Set(); g.updaters.push({ fn: () => { for (const e of window.__pins) { if (e.dead) continue; e.pos.x = e.__home.x; e.pos.z = e.__home.z; e.hp = e.maxHp; } } });
      // the signature recorder: particles' colours as they are spawned, new meshes found in the scene
      const sp = g.fx.spawn.bind(g.fx); window.__rec = null; g.fx.spawn = (at, n, o) => { if (window.__rec && o?.colors) for (const c of o.colors) window.__rec.add('p:' + String(c).toLowerCase()); return sp(at, n, o); };
    }, [job, WEAPON[job]]);
    const sig = async (id) => page.evaluate(async (id) => {
      const g = __g, H = g.hero, p = g.player, { castSkill, castOf } = await import('/js/skills.js'), { PACKS } = await import('/js/skillpacks/index.js');
      g.skillFx.clear(); p.skillT = -1; p.lift = 0;
      for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; window.__pins.clear();
      p.facing = 0;
      for (const [dx, dz] of [[0, 4.5], [-1.6, 6.5], [1.8, 7.5]]) { const e = g.spawnEnemy('skeleton', p.pos.x + dx, p.pos.z + dz, { level: 200 }); if (!e) continue; e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.__home = { x: e.pos.x, z: e.pos.z }; e.facing = Math.PI; window.__pins.add(e); }
      await new Promise((r) => { const t = g.time + .2; const f = () => (g.time >= t ? r() : setTimeout(f, 30)); f(); });
      if (!H.skills.includes(id)) H.skills.push(id); H.cds = {}; H.mp = H.maxMp = 99999; H.hp = H.maxHp;
      const seen = new Set(); g.scene.traverse((o) => seen.add(o));
      const rec = window.__rec = new Set();
      const look = (o) => { if (seen.has(o)) return; seen.add(o); if (o.isMesh || o.isSprite || o.isLine || o.isPoints) { const m = Array.isArray(o.material) ? o.material[0] : o.material; rec.add('m:' + (o.geometry?.type || o.type) + ':' + (m?.color ? m.color.getHexString() : '-')); } };
      const basic = !!g.mage?.MT?.[id]?.basic, ok = basic ? g.mage.fireBasic(id, g.enemies[0], true) : castSkill(g, id);
      const t0 = g.time;
      await new Promise((r) => { const f = () => { g.scene.traverse(look); if (g.time >= t0 + 1.5) r(); else setTimeout(f, 25); }; f(); });
      window.__rec = null;
      const cf = castOf(id), run = PACKS[id]?.run;
      return { ok: !!ok, sig: [...rec].sort(), cast: cf ? String(cf).replace(/\s+/g, ' ') : '', run: run ? String(run).replace(/\s+/g, ' ') : '' };
    }, id);
    const R = {};
    for (const grp of GROUPS[job]) for (const id of grp) { R[id] = await sig(id); ok(`cast ${job}: ${id} casts and leaves a look (${R[id].sig.length} pieces)`, R[id].ok && R[id].sig.length > 0, R[id].sig.slice(0, 8).join(' ')); }
    for (const grp of GROUPS[job]) {
      for (let i = 0; i < grp.length; i++) for (let j = i + 1; j < grp.length; j++) {
        const a = R[grp[i]], b = R[grp[j]], s = jac(a.sig, b.sig);
        ok(`distinct ${job}: ${grp[i]} vs ${grp[j]}: effect signatures overlap ${(s * 100).toFixed(0)}% (<= ${MAX_SIM * 100}%)`, s <= MAX_SIM, { shared: a.sig.filter((x) => b.sig.includes(x)) });
        // the cast function a skill plays: the old ones' own entry in skills.js CAST, a catalog one's pack run (mage.js wraps the
        // basics' in one dispatcher, whose look is told by the signature above)
        const fa = a.run || a.cast, fb = b.run || b.cast, wrapped = /RUN\[d\.id\]/.test(fa);
        ok(`distinct ${job}: ${grp[i]} and ${grp[j]} do not share a cast function`, wrapped || fa !== fb);
      }
    }
    if (job === 'mage') {
      const shapes = BASICS.map((id) => R[id].sig.filter((x) => x.startsWith('m:')).join(' '));
      ok('basics: the seven basic spells fly seven different projectiles', new Set(shapes).size === BASICS.length, shapes);
      const L = await page.evaluate(async (ids) => { const M = await import('/js/online/jobs/mage_bolts.js'); return ids.map((id) => M.SHAPE_OF[id] || null); }, BASICS);
      ok('basics: mage_bolts.js names a look for each single-look spell (the twin and the triad take their element\'s)', L.filter(Boolean).length === 5, L);
    }
    ok(`${job}: no page errors`, errors.length === 0, errors.slice(0, 3));
    await page.context().close();
  }
  // numbers: the skills changed here carry the same numbers as on master (only their look moved)
  if (!only.length || only.includes('numbers')) {
    const base = execSync(`git -C "${ROOT}" merge-base HEAD master`, { encoding: 'utf8' }).trim();
    const LOOK_CALL = /\b(sweepArc|furrow|giantBlade|fx\.\w+|kit\.\w+|spawn|flyArrow|homing|ray|launch|lightColumn|serpentCoil|healGlow|mesh|missile)\(/; // (a look's own call, such as sweepArc({ arc: ... }), is not a gameplay number)
    const files = ['js/skillbook.js', 'js/online/jobs/mage_skills.js', 'js/online/jobs/archer_data.js', 'js/online/jobs/magedata.js', 'js/online/jobt1data.js', 'js/skilldata/seg09.js', 'js/skilldata/seg06.js'];
    const changed = files.filter((f) => { try { return execSync(`git -C "${ROOT}" diff ${base} -- ${f}`, { encoding: 'utf8' }).split('\n').some((l) => /^[+-][^+-]/.test(l) && /\b(power|beu|cd|mana|dur|range|radius|arc|hits|at|every|speed|width)\s*:/.test(l) && !/^[+-]\s*\/\//.test(l) && !LOOK_CALL.test(l)); } catch { return false; } });
    ok('numbers: no gameplay number (power, beu, cd, mana, dur, range, radius, arc, hits, at, every, speed, width) changed in the skills\' data since master', changed.length === 0, changed);
  }
} finally { await browser.close(); }
const { pass, fail } = tally();
console.log(`ATTACK LOOKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
