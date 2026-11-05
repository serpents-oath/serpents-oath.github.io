// SKILLS V2, package W: the warrior's class pack (js/skillsv2/class/warrior/) in the real game (headless Chromium).
//   off     switch off: no warrior pack (no g.skillsV2, no 'sv2w.' sound); the game is master's
//   pack    ?skillsv2=1: the pack is installed over the runtime: an override (look, pose, sounds) for each of the 49 warrior
//           records, three cues per record from its sfx_spec (each record's own: no two share a cue), one pose per record
//           registered by its id (none the same as another), every multi-blow record's blows inside its pose
//   cast    ?skillsv2=1, level 300, hand-stepped at 60 fps, three still foes ahead: each of the 49 records cast through
//           castSkill; per record:
//             look     the pack's look ran (not the runtime's generic one), it made pieces of its own (ribbons, rings, dust,
//                      decals ...) and its live soft dots never passed the record's particle budget (vfx_spec.particles)
//             no cube  no piece in the scene the skill kit owns is a box or a voxel model, at any time of the cast
//             pose     its pose is its own (registered under its id) and lays itself on her rig at the impact
//             sound    its cast cue, its impact cue (if it has a blow or lands statuses) and its end cue played
//             status   every foe status of the record was applied to a foe it reached (stun, root, sunder, taunt, mark ...)
//             buff     a record that gives her something shows its Buff Bar tile
//           and no page errors, no console warnings from the pack
//   live    the real loop (not hand-stepped): three casts pose her rig with the skill's own pose (r._sv2At.lang)
//   saves   the save mapping from legacy_ids (pure, and live on her Hero with ?sv2cls=warrior): old ids join their v2
//           successors, bar slots move, Banner of Ares (Removed) leaves its slot empty, the written save is master's shape
//   sheet   (SHEET=<png path>) a contact sheet of the 49 skills mid-cast for Roy
//   PORT=12850 node tests/skillsv2_warrior.mjs     (serves this folder itself on PORT; SECT=off,pack,cast,live,saves,sheet)
import { ROOT, serve, browserUp, openGame, ok, tally, quiet, sleep } from './jobs_testkit.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const PORT = +(process.env.PORT || 12850);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const SHEET = process.env.SHEET || '';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const want = (n) => (ONLY.length ? ONLY.includes(n) : n !== 'sheet' || !!SHEET);
const section = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
const ready = (page) => page.waitForFunction(() => window.__g?.skillsV2?.warrior, null, { timeout: 120000 });

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40 });
  const r = await page.evaluate(async () => { const A = await import('/js/audio.js'); return { v2: !!__g.skillsV2, cues: A.audio.has('sv2w.war1_thrust.cast') ? 1 : 0 }; });
  ok('off: no skills v2, no warrior cue registered', !r.v2 && r.cues === 0, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

if (['pack', 'cast', 'live'].some(want)) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 300, q: '&skillsv2=1&gfx=high', w: 480, h: 300 });
  const warns = []; page.on('console', (m) => { if (m.type() === 'warning' && /war|skillsv2|skillkit/i.test(m.text())) warns.push(m.text().slice(0, 300)); });
  await quiet(page); await ready(page);

  await section('pack', async () => {
    const r = await page.evaluate(async () => {
      const A = __g.skillsV2, W = A.warrior, R = A.runtime, C = A.catalog, P = await import('/js/skillsv2/poses.js'), audio = await import('/js/audio.js');
      const recs = C.SKILLS.filter((x) => x.class === 'warrior'), ids = recs.map((x) => x.skill_id);
      const over = ids.filter((id) => { const O = R.OVERRIDES.get(id); return O && typeof O.look === 'function' && O.pose === id && typeof O.sfx?.cast === 'function'; });
      const cueSets = recs.map((x) => ['cast', 'impact', 'end'].map((k) => W.cues[x.skill_id][k])), have = cueSets.flat().filter(Boolean);
      const missing = recs.filter((x, i) => ['cast', 'impact', 'end'].some((k, j) => !!x.sfx_spec[k] && x.sfx_spec[k] !== 'none' && !cueSets[i][j])).map((x) => x.skill_id);
      const plans = new Map(); for (const n of have) { const f = JSON.stringify(W.cueNames.get(n)); plans.set(f, (plans.get(f) || 0) + 1); }
      const sameCue = recs.filter((x) => { const f = ['cast', 'impact', 'end'].map((k) => JSON.stringify(W.cueNames.get(W.cues[x.skill_id][k])?.plan || null)).join('|'); return recs.some((y) => y !== x && ['cast', 'impact', 'end'].map((k) => JSON.stringify(W.cueNames.get(W.cues[y.skill_id][k])?.plan || null)).join('|') === f); }).map((x) => x.skill_id);
      const reg = P.registered().custom, poses = ids.filter((id) => reg.includes(id));
      const fp = new Map(); for (const id of ids) { const p = P.poseOf(id), times = P.phaseTimes(recs.find((x) => x.skill_id === id).animation_spec); const keys = p.apply ? 'multi:' + id : JSON.stringify(p.keys.map((k) => Object.values(k).map((v) => (Array.isArray(v) ? v.map((q) => q.toFixed(3)) : typeof v === 'number' ? v.toFixed(3) : v)))); (fp.get(keys) || fp.set(keys, []).get(keys)).push(id); }
      const dupPose = [...fp.values()].filter((v) => v.length > 1);
      const multi = Object.entries(W.timing).map(([id, T]) => ({ id, ok: T.beats.every((b) => b.at <= T.dur + 1e-6) && T.beats.length > 1 && T.dur >= recs.find((x) => x.skill_id === id).cast_time }));
      return { n: recs.length, over: over.length, have: have.length, missing, sameCue, poses: poses.length, dupPose, multi, inAudio: have.filter((n) => audio.audio.has(n)).length };
    });
    ok(`pack: 49 warrior records, each with the pack's look, pose and sounds (${r.over})`, r.n === 49 && r.over === 49, r);
    ok(`pack: every sound the sfx_spec names is a registered cue (${r.have} cues in audio.js)`, !r.missing.length && r.inAudio === r.have, r.missing);
    ok('pack: no two records share their cues', !r.sameCue.length, r.sameCue);
    ok('pack: one pose per record, registered under its id, none the same as another', r.poses === 49 && !r.dupPose.length, r.dupPose);
    ok(`pack: the multi-blow records' blows fall inside their pose (${r.multi.length})`, r.multi.length >= 6 && r.multi.every((x) => x.ok), r.multi);
  });

  await section('cast', async () => {
    const rows = await page.evaluate(async () => {
      const g = __g, A = g.skillsV2, R = A.runtime, C = A.catalog, W = A.warrior, THREE = await import('/js/three.module.min.js');
      const { castSkill } = await import('/js/skills.js'), { SKILLS } = await import('/js/weapons.js'), P = await import('/js/skillsv2/poses.js');
      const p = g.player, H = g.hero, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, dt = 1 / 60;
      g.paused = true; g.townPeace = false; g.godmode = true;
      const foes = [0, 1, 2].map(() => { const f = g.spawnEnemy('boar', x0, z0 + 3, { level: 100, spawnFx: false }); f.update = () => {}; f.state = 'idle'; return f; });
      const ev = []; g.skillCore.on((x) => { if (x.type === 'sv2status') ev.push({ id: x.cast?.id, k: x.k }); });
      const SELF = ['stealth', 'cleanse', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune', 'momentum', 'wrath'];
      const out = [];
      const cubes = () => { let n = 0; g.scene.traverse((o) => { if (!o.userData?.skillKit && !o.parent?.userData?.skillKit) return; o.traverse((q) => { if (q.geometry?.type === 'BoxGeometry' || q.userData?.voxel) n++; }); }); return n; };
      for (const rec of C.SKILLS.filter((x) => x.class === 'warrior')) {
        const id = rec.skill_id, A2 = rec.range_and_area;
        p.pos.set(x0, y0, z0); p.lift = 0; p.facing = 0; p.skillT = -1; p.skillId = null; p.inv = 0; p.dead = false;
        const d = Math.max(1.3, Math.min(5, (A2.range_m || 2.4) * .55));
        foes.forEach((f, i) => { f.dead = false; f.hp = f.maxHp = 1e9; f.pos.set(x0 + (i === 1 ? -.8 : i === 2 ? .8 : 0), y0, z0 + d + (i ? .4 : 0)); f.knock?.set(0, 0, 0); f.vy = 0; f.stunT = 0; f.slowT = 0; f.marked = 0; f._sk = []; f._sv2st = {}; f._skDR = null; f.state = 'idle'; });
        R.learn(id); const s = SKILLS[id];
        H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 2000); H.hp = H.maxHp; g.skillFx.buffs = []; A.store.clear();
        ev.length = 0; W.played.length = 0; const casts0 = W.casts[id] || 0; delete W.stats.peak[id]; delete W.stats.pieces[id];
        const casted = castSkill(g, id);
        let steps = 0, cube = 0, tile = false; const T = Math.max(1.4, s.dur + 1.2, Math.min(6, rec.duration || 0) + .8), hf = rec.animation_spec.hit_frame_s;
        while (steps * dt < 14 && (steps * dt < T || g.skillCore.live(id).length)) {
          g.time += dt; g.skillFx.update(dt, null); steps++;
          if (steps % 6 === 0) cube = Math.max(cube, cubes());
          if (Math.abs(steps * dt - (hf + .25)) < dt / 2) { A.refresh(g.skillCore.activeBuffs()); tile = !!document.querySelector(`#buffbar .bb[data-key="v2:${id}"]`); }
        }
        // the pose at the impact, laid on her rig (and put back)
        const PF = R.poseFor(id), r = p.rig, hitT = Math.min(.999, (hf + .01) / s.dur);
        const sm = P.applyPose(r, p.anim, PF.pose, PF.times, hitT, { THREE }), lang = r._sv2At?.lang || null;
        for (const [b, q, pp] of r._undo || []) { b.quaternion.copy(q); b.position.copy(pp); } if (r._undo) r._undo.length = 0;
        const foeSt = rec.status_effects.map((x) => x.status).filter((k) => !SELF.includes(k)), got = new Set(ev.filter((x) => x.id === id).map((x) => x.k));
        const parts = W.played.filter((x) => x.id === id).map((x) => x.part);
        const gives = !!rec.buff || rec.status_effects.some((x) => SELF.includes(x.status) && x.status !== 'cleanse' && x.status !== 'momentum' && x.status !== 'wrath') || rec.category === 'Shield';
        out.push({ id, casted, look: (W.casts[id] || 0) > casts0, pieces: W.stats.pieces[id] || {}, peak: W.stats.peak[id] || 0, max: W.stats.max[id] || rec.vfx_spec.particles.max, cube,
          pose: PF.pose === P.poseOf(id) && PF.pose.custom && PF.pose.lang === rec.animation_spec.pose, posed: !!sm && lang === rec.animation_spec.pose, parts, cues: W.cues[id], foeSt, got: [...got], gives, tile });
        p.skillT = -1; p.skillId = null; p.lift = 0; g.skillCore.cancelAll('test'); for (let i = 0; i < 30; i++) { g.time += dt; g.skillFx.update(dt, null); }
      }
      for (const f of foes) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); }
      g.enemies = g.enemies.filter((f) => !foes.includes(f)); g.paused = false; p.pos.set(x0, y0, z0);
      return out;
    });
    const bad = (f) => rows.filter((r) => !f(r)).map((r) => r.id);
    ok(`cast: all 49 warrior records cast through castSkill`, rows.length === 49 && rows.every((r) => r.casted), bad((r) => r.casted));
    ok('cast: every record ran the pack\'s own look and it made pieces of its own', rows.every((r) => r.look && Object.keys(r.pieces).length > 0), bad((r) => r.look && Object.keys(r.pieces).length > 0));
    ok('cast: no record passed its particle budget (live soft dots <= vfx_spec.particles)', rows.every((r) => r.peak <= r.max), rows.filter((r) => r.peak > r.max).map((r) => [r.id, r.peak, r.max]));
    ok('cast: no cube or voxel piece in the scene during any cast', rows.every((r) => r.cube === 0), rows.filter((r) => r.cube).map((r) => [r.id, r.cube]));
    ok('cast: every record plays its own pose (by its id) and it lays on her rig at the impact', rows.every((r) => r.pose && r.posed), bad((r) => r.pose && r.posed));
    const snd = (r) => (!r.cues.cast || r.parts.includes('cast')) && (!r.cues.impact || r.parts.includes('impact')) && (!r.cues.end || r.parts.includes('end'));
    ok('cast: every record played its own cast, impact and end cues', rows.every(snd), rows.filter((r) => !snd(r)).map((r) => [r.id, r.parts]));
    const st = rows.filter((r) => r.foeSt.length);
    ok(`cast: every foe status lands (${st.length} records: stun, root, sunder, taunt, mark, bleed, break ...)`, st.every((r) => r.foeSt.every((k) => r.got.includes(k))), st.filter((r) => !r.foeSt.every((k) => r.got.includes(k))).map((r) => [r.id, r.foeSt, r.got]));
    const gv = rows.filter((r) => r.gives);
    ok(`cast: every record that gives her something shows its Buff Bar tile (${gv.length})`, gv.every((r) => r.tile), gv.filter((r) => !r.tile).map((r) => r.id));
    ok('cast: no page errors', !errors.length, errors.slice(0, 2));
    ok('cast: no warnings from the pack', !warns.length, warns.slice(0, 3));
    const tot = rows.reduce((a, r) => { for (const [k, v] of Object.entries(r.pieces)) a[k] = (a[k] || 0) + v; return a; }, {});
    console.log('      pieces:', JSON.stringify(tot));
  });

  await section('live', async () => {
    const r = await page.evaluate(async () => {
      const g = __g, R = g.skillsV2.runtime, C = g.skillsV2.catalog, P = await import('/js/skillsv2/poses.js'), { castSkill } = await import('/js/skills.js'), p = g.player, H = g.hero, ids = ['war1_thrust', 'war2_combo', 'war4_guard'], seen = {};
      g.townPeace = false; g.paused = false;
      for (const id of ids) {
        R.learn(id); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1;
        { const t1 = performance.now(); while ((p.skillT >= 0 || g.skillCore.live().length) && performance.now() - t1 < 20000) await new Promise((res) => requestAnimationFrame(res)); }
        H.cds = {}; H.gcd = 0; const okc = castSkill(g, id); const t0 = performance.now(); // (headless frames are slow: a few a second)
        while (performance.now() - t0 < 30000) { await new Promise((res) => requestAnimationFrame(res)); if (p.rig?._sv2At?.lang === C.skill(id).animation_spec.pose && R.poseFor(id).pose === P.poseOf(id)) { seen[id] = true; } if (p.skillT < 0 && performance.now() - t0 > 400) break; }
        seen[id] = !!seen[id] && okc !== false;
      }
      return seen;
    });
    ok('live: the real loop poses her rig with each skill\'s own pose', Object.values(r).every(Boolean), r);
    ok('live: no page errors', !errors.length, errors.slice(0, 2));
  });
  await ctx.close();
}

await section('saves', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 120, q: '&skillsv2=1&sv2cls=warrior' });
  await quiet(page); await ready(page);
  const r = await page.evaluate(async () => {
    const g = __g, W = g.skillsV2.warrior, R = g.skillsV2.runtime;
    const d = { skills: ['pierce', 'cleave', 'war_ares_banner', 'skill_085', 'heal'], slots: ['pierce', 'war_ares_banner', 'cleave', 'skill_085', 'heal', null], ult: 'skill_085',
      jobKit: { warrior: { skills: ['pierce', 'skill_032'], slots: ['skill_032', null, null, null, null, null], ult: null } }, loadouts: [{ job: 'warrior', slots: ['pierce', 'cleave'] }, null] };
    const m = W.mapSave(d), back = W.legacySave(JSON.parse(JSON.stringify(m.save)));
    // live: her Hero with two old warrior skills on her bar
    const { SKILLS } = await import('/js/weapons.js'), H = g.hero;
    const olds = ['pierce', 'cleave'].filter((x) => SKILLS[x]);
    H._sv2war = false; for (const x of olds) if (!H.skills.includes(x)) H.skills.push(x); H.slots[0] = olds[0]; H.slots[1] = olds[1] || null;
    const ap = (await import('/js/skillsv2/class/warrior/saves.js')).applyHero(g, R, g.skillsV2.catalog, {});
    const js = H.toJSON();
    return { live: W.live, m, back, olds, slotsNow: H.slots.slice(0, 2), skillsHas: ['war1_thrust', 'war2_cleave'].map((x) => H.skills.includes(x)), savedSlots: js.slots.slice(0, 2), savedSkills: js.skills.filter((x) => /^war\d_/.test(x)), ap };
  });
  const S = r.m.save;
  ok('saves: ?sv2cls=warrior turns the warrior live', r.live === true, r.live);
  ok('saves: old ids join their v2 successors (pierce -> war1_thrust, cleave -> war2_cleave, skill_085 -> war2_ult) and stay', ['pierce', 'war1_thrust', 'cleave', 'war2_cleave', 'skill_085', 'war2_ult', 'heal'].every((x) => S.skills.includes(x)), S.skills);
  ok('saves: bar slots move to the successor in the same place; Banner of Ares (Removed) leaves its slot empty; other skills stay', JSON.stringify(S.slots) === JSON.stringify(['war1_thrust', null, 'war2_cleave', 'war2_ult', 'heal', null]) && S.ult === 'war2_ult' && r.m.removed.includes('war_ares_banner'), [S.slots, S.ult, r.m.removed]);
  ok('saves: the job kit and the loadouts map too', S.jobKit.warrior.slots[0] === 'war3_minotaur' && S.jobKit.warrior.skills.includes('war3_minotaur') && S.loadouts[0].slots[0] === 'war1_thrust' && S.loadouts[0].job === 'warrior', [S.jobKit, S.loadouts]);
  ok('saves: written back, bar slots and the ultimate are master\'s ids again', r.back.slots[0] === 'pierce' && r.back.slots[2] === 'cleave' && r.back.ult === 'skill_085' && r.back.loadouts[0].slots[0] === 'pierce', [r.back.slots, r.back.ult]);
  ok('saves: live on her Hero: the successors are learnt and on her bar; her save writes the old ids in the slots', r.skillsHas.every(Boolean) && r.slotsNow[0] === 'war1_thrust' && r.savedSlots[0] === 'pierce' && r.savedSkills.includes('war1_thrust'), r);
  ok('saves: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ the contact sheet for Roy
await section('sheet', async () => {
  const W0 = 320, H0 = 214, COLS = 7;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 300, q: '&skillsv2=1&gfx=high', w: W0, h: H0 });
  await quiet(page); await ready(page);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'); T.initTerrain?.(); window.__T = T; });
  const ids = (await page.evaluate(() => {
    const g = __g, p = g.player; g.townPeace = false; g.godmode = true;
    document.body.classList.add('shot'); for (const el of document.querySelectorAll('#hud, #ui, .hud, #buffbar, #skillbar, #minimap, .toast, #toast')) el.style.visibility = 'hidden';
    // a quiet field out of town (the Road of Dead Heroes), the camera close, a 3/4 view from her left: she strikes to the right
    const P = window.__T?.PLACES?.heroes; if (P && isFinite(P.x)) { p.pos.x = P.x + 6; p.pos.z = P.z + 6; p.pos.y = g.world.ground?.(p.pos.x, p.pos.z) ?? p.pos.y; }
    for (const n of Object.values(g.npcs || {})) if (n.rig?.root) n.rig.root.visible = false;
    g.cam.pitch = .74; g.snapCam?.();
    let freeze = false; Object.defineProperty(g, 'timeK', { configurable: true, get: () => (freeze ? 0 : window.__K ?? 2), set() {} }); window.__freeze = (v) => { freeze = v; g.paused = v; }; // (paused: the frame is only drawn again, no pose laid twice on her rig) // (headless frames are slow: twice the game time a frame, each step still .1 s)
    return g.skillsV2.catalog.SKILLS.filter((x) => x.class === 'warrior').map((x) => ({ id: x.skill_id, name: x.name.en, hf: x.animation_spec.hit_frame_s, shape: x.vfx_spec.shape, tier: x.job_tier, slot: x.slot, ct: x.cast_time }));
  })).filter((it) => !process.env.SHEETIDS || process.env.SHEETIDS.split(',').includes(it.id));
  await sleep(2500); // the field's ground and props stream in
  if (process.env.SHEETIDS) console.log('      cam', await page.evaluate(() => [__g.camDist(), __g.cam.zoom, __g.cam.autoZoom, __g.cam.kick, __g.cam.pos.distanceTo(__g.cam.look), __g.player.pos.x, __g.player.pos.z]));
  const tiles = [];
  for (const it of ids) {
    await page.evaluate(async (it) => {
      const g = __g, R = g.skillsV2.runtime, p = g.player, H = g.hero; window.__freeze(false);
      g.skillCore.reset('shot'); g.skillFx.buffs = []; g.skillsV2.store?.clear?.(); for (const k of Object.keys(p.buffs || {})) delete p.buffs[k];
      for (const e of g.enemies) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0;
      const x0 = window.__x0 ??= p.pos.x, z0 = window.__z0 ??= p.pos.z; p.pos.x = x0; p.pos.z = z0; p.lift = 0; p.skillT = -1;
      const f0 = p.facing = g.cam.yaw + Math.PI / 2 + .45, fx = Math.sin(f0), fz = Math.cos(f0), rx = -fz, rz = fx;
      const d = it.shape === 'proj' ? 6 : it.shape === 'line' || it.shape === 'tether' ? 4.5 : it.shape === 'leap' ? 4 : 2.2;
      g.cam.zoom = it.slot === 'ult' ? .5 : it.shape === 'proj' || it.shape === 'line' || it.shape === 'tether' ? .44 : it.shape === 'leap' || it.shape === 'ring' || it.shape === 'zone' || it.shape === 'aura' ? .4 : .32; // (close: she and her mark fill the cell)
      g.cam.focus = it.slot === 'mob' || it.shape === 'dash' || it.shape === 'leap' ? null : { x: x0 + fx * d * .45, y: p.pos.y + .9, z: z0 + fz * d * .45, k: 1 }; // (one that moves her: the camera follows her)
      window.__foes = [-1, 0, 1].map((i) => { const f = g.spawnEnemy(i ? 'boar' : 'wolf', x0 + fx * (d + Math.abs(i) * .6) + rx * i * 1.3, z0 + fz * (d + Math.abs(i) * .6) + rz * i * 1.3, { level: 100, spawnFx: false }); f.update = () => {}; f.state = 'idle'; f.hp = f.maxHp = 1e9; return f; });
      for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(r));
      R.learn(it.id); H.cds = {}; H.gcd = 0; H.mp = H.maxMp = 9999;
      const { castSkill } = await import('/js/skills.js'); castSkill(g, it.id);
      // freeze the world mid-cast: a moment after the impact (the effect's best frame), in the real loop
      const want = it.id === 'war5_ult' ? it.hf + 1.1 : it.id === 'war2_ult' || it.id === 'war3_ult' ? it.hf + .45 : it.slot === 'mob' || it.shape === 'dash' ? Math.max(.2, it.hf * .75) : it.id === 'war3_colossus' || it.id === 'war4_reprisal' || it.id === 'war5_club' ? it.hf - .08 : it.shape === 'proj' ? it.hf + .05 : it.id === 'war2_earthsplit' ? it.hf + .3 : (() => { const T = g.skillsV2.warrior.timing[it.id]; return T ? T.beats[Math.min(T.beats.length - 1, 2)].at + .045 : it.hf + .045; })(); // (a blow's flash lives a quarter second: just after it lands)
      const t0 = performance.now();
      let frames = 0; const gt0 = g.time;
      while (performance.now() - t0 < 150000) { const c = g.skillCore.live(it.id)[0]; if (!c || c.t >= want - .004) break; window.__K = Math.max(.15, Math.min(it.slot === 'mob' || it.shape === 'dash' || it.shape === 'leap' ? 1 : 2, (want - c.t) / .05)); frames++; /* (her hair's own physics wants small steps while she flies) */ await new Promise((r) => requestAnimationFrame(r)); }
      const c1 = g.skillCore.live(it.id)[0]; window.__K = 2;
      g.snapCam?.(); // (the follow camera's lag: she sits where it means her to)
      window.__freeze(true);
      for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
      return { t: c1?.t ?? null, pieces: g.skillsV2.warrior.stats.pieces[it.id] || {}, frames, ms: Math.round(performance.now() - t0), tilt: (() => { const T = p.rig?.torso; if (!T) return null; const u = T.up.clone().set(0, 1, 0).applyQuaternion(T.getWorldQuaternion(T.quaternion.clone())); return +Math.acos(Math.max(-1, Math.min(1, u.y))).toFixed(2); })(), gt: g.time - gt0, paused: g.paused, cut: !!g.cutscene, timeK: g.timeK };
    }, it).then((d) => { if (process.env.SHEETIDS) console.log('     ', it.id, JSON.stringify(d)); });
    const buf = await page.screenshot({ type: 'png' });
    tiles.push({ ...it, b64: buf.toString('base64') });
  }
  await page.evaluate(() => window.__freeze(false));
  // compose: a grid of tiles, each labelled with its job and name
  const sheet = await page.evaluate(async ({ tiles, W0, H0, COLS }) => {
    const rows = Math.ceil(tiles.length / COLS), pad = 4, lab = 18, cv = document.createElement('canvas');
    cv.width = COLS * (W0 + pad) + pad; cv.height = rows * (H0 + lab + pad) + pad + 28; const x = cv.getContext('2d');
    x.fillStyle = '#17110d'; x.fillRect(0, 0, cv.width, cv.height);
    x.fillStyle = '#e8c890'; x.font = 'bold 16px sans-serif'; x.fillText("Serpent's Oath · Skills v2 · Warrior (49 skills mid-cast)", 8, 20);
    const JOB = ['', 'Hoplite', 'Myrmidon', 'Polemarch', 'Champion of Ares', 'Heir of Heracles'];
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i], cx = pad + (i % COLS) * (W0 + pad), cy = 28 + pad + Math.floor(i / COLS) * (H0 + lab + pad);
      const img = new Image(); img.src = 'data:image/png;base64,' + t.b64; await img.decode();
      x.drawImage(img, cx, cy + lab, W0, H0);
      x.fillStyle = t.slot === 'ult' ? '#5a2a10' : t.slot === 'mob' ? '#2a3a4a' : '#2a2018'; x.fillRect(cx, cy, W0, lab);
      x.fillStyle = '#f4e4c0'; x.font = '12px sans-serif'; x.fillText(`${JOB[t.tier]} · ${t.name}${t.slot === 'ult' ? ' (ultimate)' : t.slot === 'mob' ? ' (mobility)' : ''}`, cx + 4, cy + 13);
    }
    return cv.toDataURL('image/png').split(',')[1];
  }, { tiles, W0, H0, COLS });
  await mkdir(path.dirname(SHEET), { recursive: true });
  await writeFile(SHEET, Buffer.from(sheet, 'base64'));
  console.log('      sheet', SHEET, Math.round(Buffer.from(sheet, 'base64').length / 1024), 'KB');
  ok('sheet: 49 tiles, no page errors', tiles.length === 49 && !errors.length, errors.slice(0, 2));
  await ctx.close();
});

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
