// SKILLS V2 package P: the five-phase poses (js/skillsv2/poses.js), registered on models.js POSES as POSES.SV2 at runtime.
//   off       no POSES.SV2 with the switch off (master's game)
//   registry  POSES.SV2 is poses.js REGISTRY; every pose language in the catalog builds (one pose each, none the same as
//             another), every one of the 14 families is used, each record's hit_frame_s falls in its pose's impact phase
//   rig       every language moves her body at its impact key, and the game's next frame puts every bone back (r._undo);
//             seated (a mount, a seat) the legs stay the game's, the arms still pose
//   hero      a real cast (the game's own loop, not hand-stepped): her rig is posed through the five phases, in order
//   bodies    online bodies (female and male, sword, spear, axe) get the v2 pose of a cast that comes with a v2 id
//   PORT=12832 node tests/skillsv2_poses.mjs        (serves this folder itself on PORT; SECT=off,registry,rig,hero,bodies)
import { ROOT, serve, browserUp, openGame, ok, tally, quiet, sleep } from './jobs_testkit.mjs';

const PORT = +process.env.PORT || 12832, ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const want = (n) => !ONLY.length || ONLY.includes(n);

if (want('off')) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40 });
  const r = await page.evaluate(async () => { const { POSES } = await import('/js/models.js'); return { sv2: !!POSES.SV2, keys: Object.keys(POSES).length }; });
  ok('off: no POSES.SV2 with the switch off', !r.sv2, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

if (['registry', 'rig', 'hero'].some(want)) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 300, q: '&skillsv2=1' });
  await quiet(page); await page.setViewportSize({ width: 320, height: 200 }); // (a small view: headless draws in software)
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime, null, { timeout: 120000 });

  if (want('registry')) {
    const r = await page.evaluate(async () => {
      const { POSES } = await import('/js/models.js'), P = await import('/js/skillsv2/poses.js'), C = __g.skillsV2.catalog;
      const langs = [...new Set(C.SKILLS.map((x) => x.animation_spec.pose))];
      const fp = new Map(), fams = new Set(), bad = [];
      for (const l of langs) {
        const p = P.poseOf(l); if (!p || p.keys.length !== 4) { bad.push(l); continue; }
        fams.add(p.family);
        const f = p.base + '|' + JSON.stringify(p.keys.map((k) => Object.keys(k).sort().map((n) => (Array.isArray(k[n]) ? k[n].map((v) => v.toFixed(3)) : (+k[n]).toFixed(3)))));
        (fp.get(f) || fp.set(f, []).get(f)).push(l);
      }
      const dup = [...fp.values()].filter((v) => v.length > 1);
      const phase = C.SKILLS.filter((x) => { const t = P.phaseTimes(x.animation_spec); return P.phaseAt(t, t.hit) !== 'impact'; }).map((x) => x.skill_id);
      const hitKey = C.SKILLS.filter((x) => { const t = P.phaseTimes(x.animation_spec), p = P.poseOf(x.animation_spec.pose), s = P.sample(p, t, t.hit), I = p.keys[2]; return ['c', 'p', 'y', 'r', 'b', 'j', 'f', 'k', 'hd'].some((n) => Math.abs(s[n] - I[n]) > 1e-6); }).map((x) => x.skill_id);
      return { registered: POSES.SV2 === P.REGISTRY, n: langs.length, bad, dup, fams: [...fams], famN: Object.keys(P.FAMILIES).length, phase, hitKey };
    });
    ok('registry: POSES.SV2 is poses.js REGISTRY (registered at runtime, models.js untouched)', r.registered, r.registered);
    ok(`registry: every pose language in the catalog builds a pose of four keys (${r.n})`, r.n >= 190 && !r.bad.length, r.bad.slice(0, 8));
    ok('registry: no two languages share one pose', !r.dup.length, r.dup.slice(0, 4));
    ok(`registry: all ${r.famN} families are used`, r.fams.length === r.famN, r.fams);
    ok('registry: each record\'s hit_frame_s is in its pose\'s impact phase', !r.phase.length, r.phase.slice(0, 8));
    ok('registry: at hit_frame_s the body is at the impact key', !r.hitKey.length, r.hitKey.slice(0, 8));
  }

  if (want('rig')) {
    const r = await page.evaluate(async () => {
      const g = __g, P = await import('/js/skillsv2/poses.js'), THREE = await import('/js/three.module.min.js'), C = __g.skillsV2.catalog;
      g.paused = true;
      const rig = g.player.rig, BONES = ['torso', 'head', 'body', 'hip', 'legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR'];
      const undo = () => { if (rig._undo) { for (const [o, q, p] of rig._undo) { o.quaternion.copy(q); o.position.copy(p); } rig._undo = null; } };
      const snap = () => BONES.map((n) => rig[n] ? [rig[n].quaternion.clone(), rig[n].position.clone()] : null);
      const diff = (a, b, names) => Math.max(0, ...BONES.map((n, i) => (!names.includes(n) || !a[i] || !b[i]) ? 0 : Math.max(a[i][0].angleTo(b[i][0]), a[i][1].distanceTo(b[i][1]))));
      undo(); const s0 = snap();
      const still = [], notBack = [], seatLegs = [], seatArms = [];
      const langs = [...new Set(C.SKILLS.map((x) => x.animation_spec.pose))];
      for (const l of langs) {
        const p = P.poseOf(l), t = P.phaseTimes(C.SKILLS.find((x) => x.animation_spec.pose === l).animation_spec);
        P.applyPose(rig, { style: 'blade' }, p, t, t.hit, { THREE, style: 'blade' });
        const s1 = snap(); if (diff(s0, s1, BONES) < .05) still.push(l);
        undo(); if (diff(s0, snap(), BONES) > 1e-6) notBack.push(l);
        P.applyPose(rig, { style: 'blade', ride: true }, p, t, t.hit, { THREE, style: 'blade' });
        const s2 = snap(); if (diff(s0, s2, ['legL', 'legR', 'kneeL', 'kneeR', 'hip']) > 1e-6) seatLegs.push(l);
        if (diff(s0, s2, ['torso', 'armR', 'armL', 'elbowR', 'elbowL']) < .02) seatArms.push(l);
        undo();
      }
      g.paused = false;
      return { n: langs.length, still, notBack, seatLegs, seatArms };
    });
    ok(`rig: every language moves her body at its impact key (${r.n})`, !r.still.length, r.still.slice(0, 8));
    ok('rig: the game\'s next frame puts every bone back (r._undo)', !r.notBack.length, r.notBack.slice(0, 8));
    ok('rig: seated (mounted), the legs stay the game\'s', !r.seatLegs.length, r.seatLegs.slice(0, 8));
    ok('rig: seated, the torso and arms still pose', !r.seatArms.length, r.seatArms.slice(0, 8));
  }

  // a cast's own pose: its language's (animation_spec.pose), or the one its class pack registered for this very skill, whose key
  // names the skill ('sv2rog:<id>', 'arc:<id>', 'wz:<id>[:variant]'; with ?sv2cls=rogue|archer|wizard|all). Another skill's is not.
  const ownPose = (lang, want, id) => lang === want || (typeof lang === 'string' && lang.split(':').includes(id));
  if (want('hero')) {
    const r = await page.evaluate(async () => {
      const g = __g, R = g.skillsV2.runtime, { castSkill } = await import('/js/skills.js'), C = g.skillsV2.catalog;
      const out = [];
      // a slow one of each class, cast in the game's own loop
      for (const cls of ['warrior', 'rogue', 'archer', 'wizard']) {
        const rec = C.SKILLS.filter((x) => x.class === cls && x.slot === 'ult').sort((a, b) => b.cast_time - a.cast_time)[0], id = rec.skill_id;
        R.learn(id); const H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1;
        const posed0 = R.stats.posed, rig = p.rig; rig._sv2At = null;
        const casted = castSkill(g, id), seen = []; // (headless: a few frames a second, each at most .05 s of her time: an ultimate's few seconds give every phase its frames)
        await new Promise((res) => { const t0 = performance.now(); const f = () => { const a = rig._sv2At; if (a && seen[seen.length - 1] !== a.phase) seen.push(a.phase); if ((p.skillT < 0 || p.skillId !== id) && performance.now() - t0 > 200 || performance.now() - t0 > 40000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
        out.push({ id, casted, lang: rig._sv2At?.lang || null, want: rec.animation_spec.pose, seen, posed: R.stats.posed - posed0 });
        await new Promise((res) => setTimeout(res, 300));
      }
      return out;
    });
    const order = ['anticipation', 'execution', 'impact', 'follow_through', 'recovery'];
    const inOrder = (s) => s.every((x, i) => !i || order.indexOf(x) > order.indexOf(s[i - 1]));
    ok('hero: a real cast poses her rig with its own language (game loop)', r.every((x) => x.casted && ownPose(x.lang, x.want, x.id) && x.posed > 5), r.map((x) => [x.id, x.casted, x.lang, x.want, x.posed]));
    ok('hero: the five phases go by in order', r.every((x) => inOrder(x.seen) && x.seen.length === 5), r.map((x) => [x.id, x.seen]));
  }
  ok('campaign page: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

if (want('bodies')) {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: '&skillsv2=1' });
  await quiet(page); await page.setViewportSize({ width: 320, height: 200 }); // (a small view: headless draws in software)
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime && window.__rt?._test && window.__rt?.layer?.avatars, null, { timeout: 120000 });
  const BODIES = [['f', 'sword'], ['m', 'spear'], ['f', 'axe'], ['m', 'sword']];
  const r = await page.evaluate(async (BODIES) => {
    const g = __g, rt = __rt, p = g.player, out = [];
    const own = (lang, want, id) => lang === want || (typeof lang === 'string' && lang.split(':').includes(id)); // (as ownPose above)
    const ids = BODIES.map((b, i) => `00000000-0000-4000-8000-0000000001${i}0`);
    BODIES.forEach(([body, weapon], i) => rt._test.add({ character_id: ids[i], name: 'Fake' + i, level: 60, appearance: { body, weapon }, x: p.pos.x + (i - 1.5) * 1.6, z: p.pos.z + 3, hp: 100, maxHp: 100 }));
    await new Promise((res) => setTimeout(res, 2500)); // (their rigs are built)
    const recs = ['war1_thrust', 'rog2_ult', 'arc1_volley', 'wiz3_meteor'].map((id) => g.skillsV2.catalog.skill(id) || g.skillsV2.catalog.SKILLS.find((x) => x.skill_id.startsWith(id.slice(0, 4)) && x.cast_time >= .6));
    for (let i = 0; i < ids.length; i++) {
      const cid = ids[i], rec = recs[i], a = rt.layer.avatars.get(cid);
      if (!a) { out.push({ cid, none: true }); continue; }
      if (a.rig) a.rig._sv2At = null;
      const t = Date.now() + 5000 + i, base = g.skillsV2.runtime.poseFor(rec.skill_id) ? (await import('/js/skillsv2/poses.js')).poseOf(rec.animation_spec.pose).base : 'cast';
      // (stretched, as for her: a few frames a second headless. Stretched the moment the act is made, and so that its shortest phase
      // lasts 1.5 s: a frame of a loaded page passed the whole impact of a short cast (war1_thrust: .05 s of .51) otherwise)
      const PT = (await import('/js/skillsv2/poses.js')).phaseTimes(rec.animation_spec), share = Math.min(...PT.b.slice(1).map((x, k) => x - PT.b[k]).filter((x) => x > 0));
      const DUR = Math.max(8, Math.min(30, 1.5 / share));
      let actV = a.act; Object.defineProperty(a, 'act', { configurable: true, enumerable: true, get: () => actV, set(v) { if (v && v.k === 's') v.dur = DUR; actV = v; } });
      rt._test.state(cid, { c: cid, q: 1e6 + i, t, x: p.pos.x + (i - 1.5) * 1.6, z: p.pos.z + 3, r: 0, a: 'idle', h: 100, m: 100, e: [7 + i, 'k', 'pierce', 0, 0, base, Math.max(.6, rec.cast_time), rec.skill_id] });
      const seen = [];
      await new Promise((res) => { const t0 = performance.now(); const f = () => (a.act?.k === 's' || performance.now() - t0 > 3000 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await new Promise((res) => { const t0 = performance.now(); const f = () => { const s = a.rig?._sv2At; if (s && own(s.lang, rec.animation_spec.pose, rec.skill_id) && seen[seen.length - 1] !== s.phase) seen.push(s.phase); if (!a.act || performance.now() - t0 > DUR * 1000 + 4000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      out.push({ cid, body: BODIES[i].join('/'), id: rec.skill_id, rig: !!a.rig && !a.rig.stub, seen });
    }
    for (const id of ids) rt._test.remove(id);
    return out;
  }, BODIES);
  ok('bodies: every online body (female and male; sword, spear, axe) plays the v2 pose of a cast with a v2 id', r.every((x) => x.rig && x.seen.length === 5), r);
  ok('bodies: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

await sleep(50);
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\nskillsv2_poses: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
