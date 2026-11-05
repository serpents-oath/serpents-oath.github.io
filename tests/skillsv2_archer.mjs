// SKILLS V2, package A: the archer's skills (all 49 records) in the real game (headless Chromium), js/skillsv2/class/archer/. Roy 31.10:
// every archer skill is an arrow; Roy 05.11: the bow drawn toward her body, the arrow straight, an instant charge with a crouch.
// Online, level 300, her own bow and arrows, ?skillsv2=1&sv2cls=archer: each archer record learnt and cast through
// castSkill (paused, hand-stepped at 60 fps) against three still foes ahead of her; per record:
//   pose      her own pose plays (rig._sv2At.lang 'arc:<id>'), the bow is drawn to her cheek before the first shot, loosed on
//             every shot of the plan (the string's shots counted), and nothing is left drawn after the cast
//   vfx       the pack's own particles are made, the cast's live particles never pass its budget (vfx_spec.particles.max),
//             no box mesh is added to the scene, the generic look's bolt (skillkit core) is not used
//   arrow     a real arrow (userData.arc 'arrow') flies or falls for every record
//   sfx       its four cues exist and build on a stand-in engine (draw, loose, hit, end); draw, loose and end are played (and
//             hit for a record that strikes a foe)
//   mechanics unchanged by the pack (runtime.js): damage within beu_per_target, the first blow / launch on hit_frame_s, every
//             foe status applied, a record that gives her something shows its Buff Bar tile
//   saves     old archer skills (legacy_ids) map to their v2 records on the bar (slots and ultimate), and the save writes the old
//             ids back in those slots
//   off       without sv2cls the pack is not installed (the runtime's generic look)
//   no page errors
// SHEET=1 also writes the contact sheet of every archer skill mid-cast (OUT, default the scratchpad).
//   PORT=12840 node tests/skillsv2_archer.mjs
import { writeFile } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12840), SHEET = !!process.env.SHEET, ONLY = (process.env.ONLY || '').split(',').filter(Boolean); // (ONLY: a few ids, for the sheet's look)
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/skills-archer.png';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

const EQUIP = async () => {
  const g = __g, C = await import('/js/catalog.js'), H = g.hero, p = g.player, bow = 'sa_arc_shepherd_bow@40', arrows = g.jobArms?.namedId('arc_bronze_arrows');
  for (const id of [bow, arrows]) if (id) C.resolve(id);
  if (!H.weapons.includes(bow)) H.weapons.push(bow); H.gear.shield = null; p.equip(bow);
  if (arrows) { if (!H.gearOwned.includes(arrows)) H.gearOwned.push(arrows); H.wear(arrows); p.wearGear(); }
  return { bow: !!p.rig?._bowS };
};

const CAST_ARCHER = async ([sheet, only, FACE, TIMES = []]) => {
  const g = __g, A = g.skillsV2, R = A.runtime, C = A.catalog, P = A.archer, { castSkill } = await import('/js/skills.js');
  const { SKILLS } = await import('/js/weapons.js');
  const p = g.player, H = g.hero, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, dt = 1 / 60, r = p.rig;
  g.paused = true; g.townPeace = false; g.godmode = true;
  // (paused, the game's loop no longer takes her bow off her back once out of the town's peace (main.js stowWeapons): whether
  // Elaia's frames had slung it before the pause was a race, and a slung bow is never drawn (bow.js driveBow). In her hands, as out of town)
  (await import('/js/models.js')).stowWeapons(r, false);
  const spawn = () => [0, 1, 2].map(() => { const f = g.spawnEnemy('boar', x0, z0 + 3, { level: 100, spawnFx: false }); f.update = () => {}; f.state = 'idle'; return f; });
  let foes = spawn();
  const ev = []; g.skillCore.on((x) => { if (['strike', 'dotTick', 'sv2status', 'launch'].includes(x.type)) ev.push({ type: x.type, t: x.cast?.t ?? null, id: x.cast?.id ?? x.id, e: x.e || null, beu: x.beu ?? 0, k: x.k || null }); });
  const mineBoxes = (c) => { let n = 0; const look = (o) => o?.traverse?.((q) => { if (q.isMesh && q.geometry?.type === 'BoxGeometry' && q.visible) n++; }); for (const o of c?.owned || []) look(o.obj || o); for (const e of P.W.ents) look(e.obj); for (const m of [P.W.add.mesh, P.W.norm.mesh]) look(m); return n; }; // (her pack's own objects and the cast's kit pieces; the buffs' looks are package B's)
  const arrowsNow = () => { let n = 0; g.scene.traverse((o) => { if (o.userData?.arc === 'arrow' && o.visible) n++; }); return n; };
  const undo = () => { if (r._undo) { for (const [o, q, ps] of r._undo) { o.quaternion.copy(q); o.position.copy(ps); } r._undo = null; } };
  const out = [], frames = [];
  for (const rec of C.SKILLS.filter((x) => x.class === 'archer' && (!only.length || only.includes(x.skill_id)))) {
    const id = rec.skill_id, A2 = rec.range_and_area, dmg = (rec.damage_or_heal_scaling?.beu_per_target || 0) > 0, plan = P.plans[id];
    p.pos.set(x0, y0, z0); p.lift = 0; p.fxLift = 0; p.facing = FACE; p.skillT = -1; p.skillId = null; p.atk = -1; p.roll = -1; p.inv = 0; p.dead = false;
    if (sheet) { for (const f of foes) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); } g.enemies = g.enemies.filter((e) => !foes.includes(e)); foes = spawn(); } // (the sheet: fresh foes, no flash or status look left from the skill before)
    const d = sheet ? 4.2 : Math.max(3, Math.min(7, (A2.range_m || 2.4) * .5)); // (the sheet: close, for the frame)
    const area = ['ground', 'zone', 'trap', 'circle', 'cone', 'summon'].includes(rec.vfx_spec.shape) || rec.slot === 'ult';
    foes.forEach((f, i) => { if (sheet && i && !area) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); g.enemies = g.enemies.filter((q) => q !== f); return; } f.dead = false; f.hp = f.maxHp = 1e9; { const sd = i === 1 ? -1.1 : i === 2 ? 1.1 : 0, fw = d + (i ? .4 : 0); f.pos.set(x0 + Math.sin(FACE) * fw + Math.cos(FACE) * sd, y0, z0 + Math.cos(FACE) * fw - Math.sin(FACE) * sd); } f.knock?.set(0, 0, 0); f.vy = 0; if (!g.enemies.includes(f)) g.enemies.push(f); if (f.rig?.root) { f.rig.root.position.copy(f.pos); f.facing = FACE + Math.PI; f.rig.root.rotation.y = f.facing; } }); // (their update is off: the body is put where they stand, facing her)
    R.learn(id); const s = SKILLS[id];
    H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 2000); H.hp = H.maxHp;
    g.skillFx.buffs = []; A.store?.clear();
    ev.length = 0; const log0 = P.LOG.length, sp0 = P.STATS.spawned, rel0 = P.BOWSTATS.released;
    r._arcBow = null; const casted = castSkill(g, id), c = g.skillCore.casts.find((x) => x.id === id && !x.done);
    let steps = 0, langOk = false, drawn = 0, maxI = 0, peak = 0, max = c?._arc?.B?.max || 0, arrows = 0, boxMore = 0, tile = false, generic = 0, shotT = null;
    const T = Math.max(1.2, s.dur + 1.2, (rec.duration || 0) + 1.5), hf = rec.animation_spec.hit_frame_s;
    const sp = P.specs[id], e0 = R.entryOf(id), shape = rec.vfx_spec.shape, spd = e0.speed || 40;
    const capT = !sheet ? -1 : sp.peak != null ? (typeof sp.peak === 'function' ? sp.peak(rec, e0, plan) : sp.peak) // (the skill's peak: its own, else by kind)
      : rec.slot === 'mob' ? plan.first + Math.max(.1, (s.dur - plan.first) * .4)
      : ['ground', 'zone', 'trap', 'summon', 'aura', 'self'].includes(shape) ? hf + .45
      : e0.tgt === 'proj' ? plan.first + (d - .8) / spd + .03 : hf + .15;
    const start = { x: x0, z: z0 }, near = (a, b, m) => { const L = Math.hypot(a.x - b.x, a.z - b.z); return L <= m ? a : { x: b.x + (a.x - b.x) * m / L, z: b.z + (a.z - b.z) * m / L }; }; // (a move: framed on her and the last 4.5 m of her path)
    while (steps * dt < 16 && (steps * dt < T || g.skillCore.live(id).length)) {
      undo(); r._fn = (r._fn || 0) + 1; if (p.skillT >= 0) { p.skillT += dt / (p.skillDur || .5); if (p.skillT >= 1) { p.skillT = -1; p.anim.skill = null; } } g.time += dt; g.skillFx.update(dt, null); steps++; if (sheet) for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(dt) === false) g.updaters.splice(i, 1); if (sheet && p.rig?.root) { p.rig.root.position.set(p.pos.x, p.pos.y + (p.lift || 0) + (p.fxLift || 0), p.pos.z); p.rig.root.rotation.y = p.facing + (p.fxSpin || 0); } // (her body where the move put her: the entity's own sync is paused) // (the sheet: the game's updaters too, so a foe's hit flash fades) // (the game's own frame stood in for: its pose put back, a new frame number, so the v2 pose lays over it)
      const tt = steps * dt, B = r._arcBow;
      if (r._sv2At?.lang === 'arc:' + id) langOk = true;
      if (B && B.i === 0) drawn = Math.max(drawn, B.p);
      if (B) maxI = Math.max(maxI, B.i);
      if (c?._arc?.B) peak = Math.max(peak, c._arc.B.peak);
      if (steps % 3 === 0 || Math.abs(tt - hf - .05) < dt / 2) arrows = Math.max(arrows, arrowsNow());
      if (Math.abs(tt - hf - .03) < dt / 2) { boxMore = mineBoxes(c); generic = (c?.owned || []).filter((o) => o.kind === 'core' || o.obj?.userData?.kitCore).length; }
      if (Math.abs(tt - (hf + .25)) < dt / 2) { A.refresh?.(g.skillCore.activeBuffs()); tile = !!document.querySelector(`#buffbar .bb[data-key="v2:${id}"]`); }
      if (sheet && TIMES.length) { for (const q of TIMES) if (tt >= q && tt - dt < q) { frames.push({ id, name: id + ' @' + q }); const T0 = c?.point || (foes[0] && { x: foes[0].pos.x, z: foes[0].pos.z }); await window.__snap?.(id, p.pos, rec.slot === 'mob' ? near(start, p.pos, 4.5) : T0); } } // (TIMES: a strip of moments of each ONLY skill, to choose its peak)
      else if (sheet && shotT == null && tt >= capT) { shotT = tt; frames.push({ id, name: rec.name?.en || rec.name || id }); const T0 = c?.point || (foes[0] && { x: foes[0].pos.x, z: foes[0].pos.z }); await window.__snap?.(id, p.pos, rec.slot === 'mob' ? near(start, p.pos, 4.5) : T0); }
    }
    const left = !!(r._arcBow && r._arcBow.p > .1 && r._arcBow.w > .3);
    const mine = ev.filter((x) => x.id === id), strikes = mine.filter((x) => x.type === 'strike'), ticks = mine.filter((x) => x.type === 'dotTick');
    const per = new Map(); for (const x of [...strikes, ...ticks]) per.set(x.e, (per.get(x.e) || 0) + x.beu);
    const foeSt = rec.status_effects.filter((x) => !['stealth', 'cleanse', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune', 'momentum', 'wrath'].includes(x.status)).map((x) => x.status);
    const gives = !!rec.buff || rec.status_effects.some((x) => ['haste', 'regen', 'shield', 'guard', 'power', 'crit', 'stealth', 'evade', 'reflect', 'immune', 'tenacity', 'lifesteal', 'maxhp', 'momentum', 'wrath', 'mana'].includes(x.status));
    const cues = P.LOG.slice(log0).filter((x) => x.id === id).map((x) => x.part);
    const dry = ['draw', 'loose', 'hit', 'end'].map((k) => { try { return Array.isArray(P.dryRun(`arc.${id}.${k}`)); } catch { return false; } });
    out.push({ id, tgt: R.entryOf(id).tgt, casted, langOk, drawn: +drawn.toFixed(2), shots: plan.shots.length, first: plan.first, maxI, released: P.BOWSTATS.released - rel0, left,
      made: P.STATS.spawned - sp0, peak, max, boxMore, generic, arrows, cues: [...new Set(cues)], dry, dmg, budget: rec.damage_or_heal_scaling?.beu_per_target || 0,
      most: Math.max(0, ...per.values()), nStrikes: strikes.length + ticks.length, hf, firstStrike: strikes[0]?.t ?? null, firstLaunch: mine.find((x) => x.type === 'launch')?.t ?? null,
      firstSt: mine.find((x) => x.type === 'sv2status')?.t ?? null, foeSt, gotSt: [...new Set(mine.filter((x) => x.type === 'sv2status').map((x) => x.k))], gives, tile });
    p.skillT = -1; p.skillId = null; p.lift = 0; p.fxLift = 0; g.skillCore.cancelAll('test'); P.W.clear();
    for (let i = 0; i < 3; i++) { g.time += dt; g.skillFx.update(dt, null); }
  }
  for (const f of foes) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); }
  g.enemies = g.enemies.filter((f) => !foes.includes(f)); p.pos.set(x0, y0, z0);
  return { out, frames };
};

let N_ARC = 0;
function judge(rows, errors, warns) {
  const DT = 1 / 60 + 1e-6, bad = (f) => rows.filter((r) => !f(r)).map((r) => r.id);
  ok(`all ${rows.length} archer records cast through castSkill`, (rows.length === N_ARC || ONLY.length > 0) && rows.every((r) => r.casted), bad((r) => r.casted));
  ok('pose: each plays its own archer pose (arc:<id>)', rows.every((r) => r.langOk), bad((r) => r.langOk));
  ok('pose: the bow is drawn to her cheek before the first shot (a snap shot in its first .1 s: most of the way)', rows.every((r) => r.drawn >= (r.first < .1 ? .8 : .95)), rows.filter((r) => r.drawn < (r.first < .1 ? .8 : .95)).map((r) => [r.id, r.drawn]));
  ok('pose: every shot of the plan is loosed (the string released on each)', rows.every((r) => r.released === r.shots && r.maxI === r.shots), rows.filter((r) => !(r.released === r.shots && r.maxI === r.shots)).map((r) => [r.id, r.shots, r.released, r.maxI]));
  ok('pose: nothing is left drawn after the cast', rows.every((r) => !r.left), bad((r) => !r.left));
  ok('vfx: the pack\'s own particles are made for every record', rows.every((r) => r.made > 0), bad((r) => r.made > 0));
  ok('vfx: a cast\'s live particles stay within its budget (vfx_spec.particles.max)', rows.every((r) => r.max > 0 && r.peak <= r.max), rows.filter((r) => !(r.max > 0 && r.peak <= r.max)).map((r) => [r.id, r.peak, r.max]));
  ok('vfx: no box mesh added, no generic glowing bolt', rows.every((r) => r.boxMore <= 0 && !r.generic), rows.filter((r) => r.boxMore > 0 || r.generic).map((r) => [r.id, r.boxMore, r.generic]));
  ok('arrow: a real arrow flies or falls in every record', rows.every((r) => r.arrows > 0), bad((r) => r.arrows > 0));
  ok('sfx: its four cues build on a stand-in engine', rows.every((r) => r.dry.every(Boolean)), bad((r) => r.dry.every(Boolean)));
  ok('sfx: draw, loose and end are played (hit when a foe is struck)', rows.every((r) => ['draw', 'loose', 'end'].every((k) => r.cues.includes(k)) && (!r.nStrikes || r.cues.includes('hit'))), rows.filter((r) => !(['draw', 'loose', 'end'].every((k) => r.cues.includes(k)) && (!r.nStrikes || r.cues.includes('hit')))).map((r) => [r.id, r.cues.join('/')]));
  const dm = rows.filter((r) => r.dmg);
  ok(`mechanics: every damaging record (${dm.length}) reaches a foe`, dm.every((r) => r.nStrikes > 0), dm.filter((r) => !r.nStrikes).map((r) => r.id + ':' + r.tgt));
  ok('mechanics: damage on one foe within beu_per_target', dm.every((r) => r.most <= r.budget * 1.02 + .011), dm.filter((r) => r.most > r.budget * 1.02 + .011).map((r) => [r.id, r.most, r.budget]));
  const near = (t, hf) => t != null && t >= hf - 1e-6 && t <= hf + DT;
  const timed = (r) => (r.tgt === 'dash' ? r.firstStrike == null || r.firstStrike <= r.hf + .6 : r.tgt === 'proj' && r.dmg ? near(r.firstLaunch, r.hf) : r.dmg ? near(r.firstStrike, r.hf) : r.firstSt == null || near(r.firstSt, r.hf));
  ok('mechanics: the hit lands on hit_frame_s', rows.every(timed), rows.filter((r) => !timed(r)).map((r) => [r.id, r.tgt, r.hf, r.firstStrike, r.firstLaunch, r.firstSt]));
  const st = rows.filter((r) => r.foeSt.length && (r.nStrikes > 0 || !r.dmg));
  ok(`mechanics: every foe status applied (${st.length} records)`, st.every((r) => r.foeSt.every((k) => r.gotSt.includes(k))), st.filter((r) => !r.foeSt.every((k) => r.gotSt.includes(k))).map((r) => [r.id, r.foeSt, r.gotSt]));
  const gv = rows.filter((r) => r.gives);
  ok(`mechanics: every record that gives her something shows its Buff Bar tile (${gv.length})`, gv.every((r) => r.tile), gv.filter((r) => !r.tile).map((r) => r.id));
  ok('no warnings from the pack or the skill core (a hook that threw)', !warns.length, warns.slice(0, 3));
  ok('no page errors', !errors.length, errors.slice(0, 2));
}

// ------------------------------------------------------------------------------------------------ off: no pack
{
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 300, q: '&skillsv2=1', label: 'off' });
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime, null, { timeout: 120000 });
  const r = await page.evaluate(async () => { await __g.skillsV2.archerReady; return { pack: !!__g.skillsV2.archer, over: __g.skillsV2.runtime.OVERRIDES.has('arc1_double') }; });
  ok('off: without sv2cls the archer pack is not installed', !r.pack && !r.over, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ on
{
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 300, q: '&skillsv2=1&sv2cls=archer' + (SHEET ? '&gfx=high' + (process.env.AT ?? '&dx=130') : ''), label: 'on', w: SHEET ? 960 : 1280, h: SHEET ? 640 : 720 });
  const warns = []; page.on('console', (m) => { if (m.type() === 'warning' && /archer|^skill /.test(m.text())) warns.push(m.text().slice(0, 300)); });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.archer, null, { timeout: 120000 });
  N_ARC = await page.evaluate(() => __g.skillsV2.catalog.SKILLS.filter((r) => r.class === 'archer').length);
  const eq = await page.evaluate(EQUIP);
  ok('her bow is in her hand', eq.bow, eq);
  // saves: old archer skills on her bar -> the v2 records; the save writes the old ids back
  const sv = await page.evaluate(() => {
    const g = __g, H = g.hero, P = g.skillsV2.archer, C = g.skillsV2.catalog, keep = { skills: [...H.skills], slots: [...H.slots], ult: H.ult };
    try {
      const old = ['arc_double_shot', 'arc_power_shot'], ult = 'arc_moonvolley';
      for (const l of [...old, ult]) if (!H.skills.includes(l)) H.skills.push(l);
      H.slots[0] = old[0]; H.slots[1] = old[1]; H.ult = ult; H.slots[3] = ult;
      P.mapSave(H);
      const now = { s0: H.slots[0], s1: H.slots[1], s3: H.slots[3], ult: H.ult, has: ['arc1_double', 'arc2_power', 'arc2_ult'].every((v) => H.skills.includes(v)) };
      const j = H.toJSON();
      return { now, back: { s0: j.slots[0], s1: j.slots[1], s3: j.slots[3], ult: j.ult }, live: H.slots[0], want: old.map((l) => C.fromLegacy(l)?.skill_id) };
    } finally { H.skills = keep.skills; H.slots = keep.slots; H.ult = keep.ult; }
  });
  ok('saves: old archer skills on the bar become their v2 records (slots and ultimate)', sv.now.s0 === 'arc1_double' && sv.now.s1 === 'arc2_power' && sv.now.s3 === 'arc2_ult' && sv.now.ult === 'arc2_ult' && sv.now.has, sv);
  ok('saves: the save writes the old ids back in those slots (a page without v2 loads it as before)', sv.back.s0 === 'arc_double_shot' && sv.back.s1 === 'arc_power_shot' && sv.back.s3 === 'arc_moonvolley' && sv.back.ult === 'arc_moonvolley' && sv.live === 'arc1_double', sv);
  if (SHEET) await sheetSetup(page);
  const t0 = Date.now(), res = await page.evaluate(CAST_ARCHER, [SHEET, ONLY, +(process.env.FACE || 0), (process.env.TIMES || '').split(',').filter(Boolean).map(Number)]);
  console.log(`      ${res.out.length} casts in ${Math.round((Date.now() - t0) / 1000)} s`);
  judge(res.out, errors, warns);
  if (process.env.DUMP) console.log(JSON.stringify(res.out.map((r) => [r.id, r.made, r.peak, r.max, r.arrows, r.drawn, r.released, r.shots]), null, 0));
  if (SHEET) await sheetSave(page);
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ the contact sheet
// each skill mid-cast: the camera set beside her (three-quarter, from her bow side), the frame rendered and cropped round her
// and her foes into an 8 x 5 grid with the skill's name
async function sheetSetup(page) {
  await page.evaluate(() => {
    const g = __g, cells = window.__cells = [], cw = 200, ch = 150;
    window.__snap = async (id, A, Bp) => { // (A: her place, Bp: what the skill is aimed at; the shot frames both, close)
      const p = g.player, R = g.R, cam = R.camera;
      let dx = Bp.x - A.x, dz = Bp.z - A.z; const sep = Math.max(1.5, Math.hypot(dx, dz)); dx /= sep; dz /= sep;
      const rx = -dz, rz = dx, mx = (A.x + Bp.x) / 2, mz = (A.z + Bp.z) / 2, ty = p.pos.y + 1.0 + (p.fxLift || 0) * 1.1, D = 3.4 + sep * 1.05 + (p.fxLift || 0) * .8; // (from her right, a little behind)
      cam.position.set(mx + rx * D + dx * D * .1, ty + D * .55, mz + rz * D + dz * D * .1); cam.up.set(0, 1, 0);
      cam.lookAt(mx, ty, mz); cam.updateMatrixWorld(); cam.updateProjectionMatrix?.();
      g.skillsV2.archer?.W?.update(1e-4); // (the ribbons face this camera, not the game's: rebuilt once for the shot)
      const U = R.post.uniforms, keep = [U.fade.value, U.flash.value]; U.fade.value = 0; U.flash.value = 0; // (the paused page's own fade is not the skill's)
      R.render(g.scene); U.fade.value = keep[0]; U.flash.value = keep[1];
      const src = R.renderer?.domElement || document.querySelector('canvas'), W = src.width, H = src.height, h = H, w = Math.min(W, Math.round(h * cw / ch));
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      cv.getContext('2d').drawImage(src, (W - w) / 2, (H - h) / 2, w, h, 0, 0, cw, ch);
      cells.push({ id, cv });
    };
  });
}
async function sheetSave(page) {
  const b64 = await page.evaluate(() => {
    const cells = window.__cells, C = __g.skillsV2.catalog, cw = 200, ch = 150, cols = 7, rows = Math.ceil(cells.length / cols);
    const out = document.createElement('canvas'); out.width = cols * cw; out.height = rows * ch; const x = out.getContext('2d');
    x.fillStyle = '#101418'; x.fillRect(0, 0, out.width, out.height);
    cells.forEach((c, i) => {
      const X = (i % cols) * cw, Y = Math.floor(i / cols) * ch; x.drawImage(c.cv, X, Y);
      const r = C.skill(c.id), nm = (r?.name?.en || r?.name || c.id);
      x.fillStyle = 'rgba(8,10,14,.62)'; x.fillRect(X, Y + ch - 17, cw, 17); x.fillStyle = '#f4ecd8'; x.font = 'bold 11px sans-serif'; x.fillText(`${nm}`.slice(0, 32), X + 5, Y + ch - 5);
      x.strokeStyle = '#000'; x.strokeRect(X + .5, Y + .5, cw - 1, ch - 1);
    });
    return out.toDataURL('image/png').split(',')[1];
  });
  await writeFile(OUT, Buffer.from(b64, 'base64'));
  try { (await import('node:child_process')).execFileSync('python3', ['-c', 'import sys; from PIL import Image; im = Image.open(sys.argv[1]).convert("RGB"); im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(sys.argv[1], optimize=True)', OUT]); } catch (e) { console.log('      (sheet left unquantized:', String(e.message).slice(0, 80) + ')'); } // (a small file: 256 colours)
  console.log('      sheet', OUT);
}

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close?.();
process.exit(fail ? 1 : 0);
