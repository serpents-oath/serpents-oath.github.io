// Attack looks (Roy 30.10: "no attack should look like, or be in the style of, another one"). Runs the online offline-play
// start in headless Chromium, casts each skill of the groups that were made distinct, and records what the cast puts in the
// world for its first second and a half: every new mesh (its geometry kind and colour) and every particle colour (g.fx.spawn).
// That set is the skill's effect signature. Checks:
//   cast     each skill casts (refused is a fail), and two skills of one group never share their cast function
//   distinct within a group, no two skills' signatures overlap by more than MAX_SIM (Jaccard)
//   basics   the mage's seven basic spells each fly their own projectile (mage_bolts.js), none the old shared orb
//   numbers  the skills' numbers are as on master (power, cd, mana, dur, range, hits: the look changed, not the play)
//   poses    no two skills of one job play the same pose the same way (js/posevar.js): each (pose, variant) once per job,
//            and played on her rig mid-cast, every two skills that share a pose differ by more than POSE_MIN rad in a joint
//   node tests/attack_looks.mjs [job ...]         Env: PORT (9781; the test serves this folder there), MAX_SIM (.5), POSE_MIN (.15)
// Prints one line per check and "ATTACK LOOKS: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame } from './jobs_testkit.mjs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = +(process.env.PORT || 9781), MAX_SIM = +(process.env.MAX_SIM || .5), POSE_MIN = +(process.env.POSE_MIN || .15);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2), want = (j) => !only.length || only.includes(j);
// the groups that were made distinct (the audit's table: /mnt/project-files/serpents-oath/fixes-3010/attacks/attack-duplicates.md), by job
// (round 2: Sun Volley / the Pleiades, the Moonvolley / the Twins' Hunt, the two Aegises; and each job's new move against its
// old ones, js/online/jobs/mobility.js)
export const GROUPS = {
  mage: [['mag_twin_bolt', 'mag_triad_bolt', 'mag_moonfire_bolt', 'mag_chaos_shard', 'heal_serpent_dart', 'heal_laurel_dart', 'heal_elysian_dart'], ['heal_sun_dart', 'heal_light_of_judgment'], ['heal_aegis', 'heal_eternal_aegis'], ['mag_iris_bridge', 'mag_blink']],
  archer: [['skill_044', 'skill_068'], ['arc_double_shot', 'arc_piercing_arrow', 'arc_scatter_shot'], ['arc_sun_volley', 'arc_pleiades'], ['arc_moonvolley', 'arc_twins_hunt'], ['arc_hind_tether', 'arc_backstep_shot', 'skill_011']],
  warrior: [['bluearc', 'cleave', 'crescent', 'titanedge'], ['war_ajax_rush', 'leap', 'charge']],
  rogue: [['rog_echidna_slide', 'dash', 'blink', 'rog_talaria_dash']],
};
const CANON = { heal: 'cast', thunder: 'cast', quake: 'slam' }; // (models.js plays these poses with one case)
const BASICS = GROUPS.mage[0];
const WEAPON = { archer: 'bow', rogue: 'dagger', mage: 'wand', warrior: 'sword1' };

const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; for (const x of A) if (B.has(x)) i++; return A.size + B.size - i ? i / (A.size + B.size - i) : 1; };
const srv = await serve(ROOT, PORT), browser = await browserUp();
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
    // poses (Roy 30.10, G0): her job's skills that share a pose each play it their own way
    const P = await page.evaluate(async (job) => {
      const { JOB_SKILLS } = await import('/js/online/jobskills.js'), { SKILLS } = await import('/js/weapons.js'), { POSE_VAR } = await import('/js/posevar.js');
      return Object.keys(JOB_SKILLS).filter((id) => JOB_SKILLS[id].job === job && SKILLS[id]?.anim).map((id) => [id, SKILLS[id].anim, POSE_VAR[id] || 0]);
    }, job);
    const byKey = {}; for (const [id, anim, v] of P) (byKey[(CANON[anim] || anim) + '#' + v] ||= []).push(id);
    const twins = Object.entries(byKey).filter(([, ids]) => ids.length > 1);
    ok(`poses ${job}: no two of the job's ${P.length} skills play the same pose the same way`, twins.length === 0, twins);
    const groups = {}; for (const [id, anim, v] of P) (groups[CANON[anim] || anim] ||= []).push([id, anim, v]);
    const read = async (anim, v, nf = 2) => page.evaluate(async ([anim, v, nf]) => {
      const g = __g, p = g.player, r = p.rig; p.skillId = null; p.skillTick = null; p.skillMove = 0; p.skillAnim = anim; p.skillPV = v; p.skillDur = 1e6; p.skillT = .5; p.lift = 0;
      const f0 = g.R.renderer.info.render.frame; await new Promise((res) => { const f = () => (g.R.renderer.info.render.frame >= f0 + nf ? res() : setTimeout(f, 20)); f(); });
      const J = [r.torso.rotation.x, r.torso.rotation.y, r.torso.rotation.z, r.body.rotation.y, r.hip.position.y * 3, r.legL.rotation.x, r.legR.rotation.x, r.legL.rotation.z, r.legR.rotation.z, r.kneeL?.rotation.x || 0, r.kneeR?.rotation.x || 0, r.armL.rotation.x, r.armL.rotation.y, r.armL.rotation.z, r.armR.rotation.x, r.armR.rotation.y, r.armR.rotation.z, r.elbowL.rotation.x, r.elbowR.rotation.x];
      p.skillT = -1; p.anim.skill = null; p.skillPV = 0; return J.map((x) => +x.toFixed(3));
    }, [anim, v, nf]);
    let pairs = 0; const same = [];
    for (const [base, L] of Object.entries(groups)) {
      if (L.length < 2) continue;
      const J = []; for (const [id, anim, v] of L) J.push([id, await read(anim, v, 4)]); // (4 frames: past the crossfade into a skill, models.js xfApply)
      for (let i = 0; i < J.length; i++) for (let j = i + 1; j < J.length; j++) { pairs++; const d = Math.max(...J[i][1].map((x, k) => Math.abs(x - J[j][1][k]))); if (d <= POSE_MIN) same.push(`${base}: ${J[i][0]} ~ ${J[j][0]} (${d.toFixed(2)})`); }
    }
    // held for many frames, a variant stays where it is (its overlay rides on the rig's undo list: nothing builds up frame to frame;
    // 20 frames in, bodyDyn's springs on the knees have settled)
    const big = Object.values(groups).sort((a, b) => b.length - a.length)[0], last = big[big.length - 1], h2 = await read(last[1], last[2], 20), h12 = await read(last[1], last[2], 40);
    const drift = Math.max(...h2.map((x, k) => Math.abs(x - h12[k])));
    ok(`poses ${job}: ${last[0]} (${last[1]} #${last[2]}) held 40 frames against 20 drifts ${drift.toFixed(3)} rad (< .03)`, drift < .03, { h2, h12 });
    ok(`poses ${job}: played mid-cast on her rig, all ${pairs} pairs of skills sharing a pose differ by more than ${POSE_MIN} rad in some joint`, same.length === 0, same.slice(0, 8));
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
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`ATTACK LOOKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
