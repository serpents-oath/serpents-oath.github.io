// SKILLS V2, package G: the rogue's pack in the real game (headless Chromium). js/skillsv2/class/rogue/*
//   off      ?skillsv2=1 without sv2cls: the pack is not loaded (no g.skillsV2.rogue, no rogue override, no sv2rog sound)
//   cast     ?skillsv2=1&sv2cls=rogue, level 300 (paused, hand-stepped at 60 fps), against three still foes ahead of her;
//            each of the 49 rogue records cast through castSkill:
//              pose      the runtime plays the pack's own pose ('sv2rog:<id>', registered in poses.js) and posed her rig
//              vfx       the cast drew its own pieces (the kit made some), none of them a box (no cube or square particle),
//                        within the record's particle budget (vfx_spec.particles)
//              sfx       its three cues (sv2rog_<id>_cast / _impact / _end) are registered and were played
//              runtime   the same gates as tests/skillsv2_runtime.mjs: every blow within beu_per_target, its multiplier
//                        the record's (tierK x knob x .8), the first blow on hit_frame_s (a projectile's launch, a dash
//                        within .6 s), every foe status applied, a record that gives her something shows one Buff Bar tile
//   mech     her mechanics: Venom stacks (Brand) spent by Rupture (and its x(1 + .08n) / 1.4), Coated Blades on a basic blow,
//            the veil's ambush (a sure crit, the veil off), Erebus Strike's shade and its echo 1 s later, Mirror Double's
//            decoy (the foes' target), Nightshade Snare, Nyx's Seal's burst, Chimera's burn, Legion's echoes, Shadow Hop's
//            second hop and Courier's Recall's return (fx.recasts), Backstab's Expose only from behind
//   saves    mapSave carries a saved rogue kit's legacy ids to the v2 ids (old ids kept); on a rogue's page the hero's
//            learnt skills, bar and ultimate are carried (idempotent)
//   no page errors and no warning from the pack, the runtime or the kit
//   PORT=12850 node tests/skillsv2_rogue.mjs      (SECT=off,cast,mech,saves; SHEET=<png> also writes the contact sheet)
import { ROOT, serve, browserUp, openGame, ok, tally, quiet } from './jobs_testkit.mjs';
import { writeFile } from 'node:fs/promises';

const PORT = +(process.env.PORT || 12850);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
const watchWarn = (page) => { const w = []; page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') { const t = m.text(); if (/rogue|skillsv2|skillkit|^skill |pack/i.test(t)) w.push(t.slice(0, 300)); } }); return w; };
const Q = '&skillsv2=1&sv2cls=rogue';

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: '&skillsv2=1' });
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime, null, { timeout: 120000 });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
  const r = await page.evaluate(async () => {
    const { SFX_NAMES } = await import('/js/audio.js'), R = __g.skillsV2.runtime;
    return { pack: !!__g.skillsV2.rogue, over: [...R.OVERRIDES.keys()].filter((k) => k.startsWith('rog')).length, snd: SFX_NAMES.filter((n) => n.startsWith('sv2rog_')).length };
  });
  ok('off: without sv2cls=rogue the pack is not loaded (no state, no override, no rogue sound)', !r.pack && r.over === 0 && r.snd === 0, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ every rogue record, cast
const CAST_ROGUE = async ({ sheet }) => {
  const g = __g, A = g.skillsV2, R = A.runtime, C = A.catalog, RG = A.rogue, S = RG.S, { castSkill } = await import('/js/skills.js');
  const { SKILLS } = await import('/js/weapons.js'), { tierK } = await import('/js/skillsv2/catalog/common.js'), { SFX_NAMES } = await import('/js/audio.js');
  const p = g.player, H = g.hero, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, lvl = H.level, dt = 1 / 60, kit = g.skillCore.kit;
  g.paused = true; g.townPeace = false; g.godmode = true;
  const foes = [0, 1, 2].map(() => { const f = g.spawnEnemy('boar', x0, z0 + 3, { level: Math.min(lvl, 100), spawnFx: false }); f.update = () => {}; f.state = 'idle'; return f; });
  const ev = []; g.skillCore.on((x) => { if (['strike', 'dotTick', 'sv2status', 'launch'].includes(x.type)) ev.push({ type: x.type, t: x.cast?.t ?? null, id: x.cast?.id ?? x.id, e: x.e || null, beu: x.beu ?? 0, mul: x.mul ?? 0, k: x.k || null }); });
  const SELF = ['stealth', 'cleanse', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune', 'momentum', 'wrath'];
  const GIVES = ['haste', 'regen', 'shield', 'guard', 'power', 'crit', 'stealth', 'evade', 'reflect', 'immune', 'tenacity', 'lifesteal', 'maxhp', 'momentum', 'wrath', 'mana'];
  const out = [], shots = [];
  // her cast / impact cues are sound names (net.js replays only names): heard through audio.sfxPlay
  const sp0 = g.audio?.sfxPlay; if (g.audio && !g.audio._rogSpy) { g.audio._rogSpy = true; g.audio.sfxPlay = function (n, ...a) { if (typeof n === 'string' && n.startsWith('sv2rog_')) S.stats.sounds.push(n); return sp0.call(this, n, ...a); }; }
  // the game's next frame for her body (paused, the Player does not animate): the pose overlay's bones put back (poses.js
  // r._undo), a new animation frame (r._fn), and her pose's clock (skillT) moved on
  const frame = () => {
    const r = p.rig; if (r?._undo) { for (const [o, q, pp] of r._undo) { o.quaternion.copy(q); o.position.copy(pp); } r._undo = null; }
    if (r) r._fn = (r._fn || 0) + 1;
    if (p.skillT >= 0 && p.skillId) { p.skillT += dt / Math.max(.1, p.skillDur || .5); if (p.skillT >= 1) { p.skillT = -1; p.skillId = null; } }
  };
  const boxes = () => { let n = 0; for (const e of kit.live) e.obj?.traverse?.((o) => { if (o.geometry?.type === 'BoxGeometry' || o.geometry?.parameters?.depth != null) n++; }); return n; };
  for (const rec of C.SKILLS.filter((r) => r.class === 'rogue')) {
    const id = rec.skill_id, A2 = rec.range_and_area, dmg = (rec.damage_or_heal_scaling?.beu_per_target || 0) > 0;
    p.pos.set(x0, y0, z0); p.lift = 0; p.facing = 0; p.skillT = -1; p.skillId = null; p.atk = -1; p.roll = -1; p.inv = 0; p.dead = false; if (p.rig?.root) p.rig.root.visible = true;
    const d = Math.max(1.3, Math.min(5, (A2.range_m || 2.4) * .55));
    foes.forEach((f, i) => { f.dead = false; f.hp = f.maxHp = 1e9; f.facing = 0; f.pos.set(x0, y0, z0 + d + (i ? .4 : 0)); if (i === 1) f.pos.x = x0 - .8; if (i === 2) f.pos.x = x0 + .8; f.knock?.set(0, 0, 0); f.vy = 0; f.stunT = 0; f.slowT = 0; f.slow = 0; f.marked = 0; f._sk = []; f._sv2st = {}; f._t1 = {}; f._skDR = null; f.state = 'idle'; delete f.target; });
    R.learn(id); const s = SKILLS[id];
    H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 2000); H.hp = H.maxHp;
    g.skillFx.buffs = []; A.store.clear(); if (g.skillFx.recasts) g.skillFx.recasts = {}; if (g.skillFx.veil) g.skillFx.veil.until = 0;
    ev.length = 0; S.stats.sounds.length = 0;
    const made0 = kit.stats.made, posed0 = R.stats.posed;
    const casted = castSkill(g, id);
    let steps = 0, box = 0, peak = 0, shot = false; const hf0 = rec.animation_spec.hit_frame_s;
    const T = Math.max(1.2, s.dur + 1.2, Math.min(6, (rec.duration || 0) + 1.5), id === 'rog3_seal' ? 4.8 : 0);
    let tile = false, tiles = 0, store = false;
    const look = () => { A.refresh(g.skillCore.activeBuffs()); tile = !!document.querySelector(`#buffbar .bb[data-key="v2:${id}"]`); tiles = document.querySelectorAll('#buffbar .bb').length; store = A.store.list().some((x) => x.id === id); };
    const lasting = ['zone', 'ground', 'aura', 'summon', 'trap', 'self', 'orbit', 'wall'].includes(rec.vfx_spec.shape) || /mob|veil|coat|ult/.test(id);
    const sheetAt = hf0 + (lasting ? .42 : .1); // (a field or a body grows in: caught a little later than a blow)
    if (sheet && H.weapon !== 'moirai_shears') p.equip?.('moirai_shears');
    while (steps * dt < 16 && (steps * dt < T || g.skillCore.live(id).length)) {
      frame(); g.time += dt; g.skillFx.update(dt, null); for (const u of g.updaters || []) if (u.rogue) u.fn(dt); steps++;
      if (Math.abs(steps * dt - (hf0 + .25)) < dt / 2) look();
      if (steps * dt < hf0 + .6) { box = Math.max(box, boxes()); peak = Math.max(peak, kit.live.length); }
      if (sheet && !shot && steps * dt >= sheetAt) { shot = true; for (const f of foes) if (f.flashT > 0) { f.flashT = 0; f.restoreMats?.(); } shots.push(window.__rogShot(id, rec.name.en, { x: x0, y: y0, z: z0 }, d, A2.radius_m || 0)); }
    }
    const e = s.cat, mine = ev.filter((x) => x.id === id), strikes = mine.filter((x) => x.type === 'strike'), ticks = mine.filter((x) => x.type === 'dotTick');
    const per = new Map(); for (const x of [...strikes, ...ticks]) per.set(x.e, (per.get(x.e) || 0) + x.beu);
    const kExp = tierK(lvl, rec.job_tier) * R.knobOf(rec, rec.path);
    const foeSt = rec.status_effects.filter((x) => !SELF.includes(x.status)).map((x) => x.status);
    const gives = !!rec.buff || rec.status_effects.some((x) => GIVES.includes(x.status));
    const cues = ['cast', 'impact', 'end'].map((k) => `sv2rog_${id}_${k}`);
    out.push({ id, casted, dmg, budget: rec.damage_or_heal_scaling?.beu_per_target || 0, most: Math.max(0, ...per.values()), n: strikes.length + ticks.length,
      mulBad: strikes.filter((x) => x.beu > 0 && Math.abs(x.mul / x.beu - kExp * (rec.slot === 'ult' ? 1 : .8)) > 1e-6 * kExp).length,
      tgt: e.tgt, hf: hf0, firstStrike: strikes[0]?.t ?? null, firstLaunch: mine.find((x) => x.type === 'launch')?.t ?? null, firstSt: mine.find((x) => x.type === 'sv2status')?.t ?? null,
      foeSt, gotSt: [...new Set(mine.filter((x) => x.type === 'sv2status').map((x) => x.k))], gives, tile, tiles, store,
      pose: R.poseFor(id)?.pose?.lang, posed: R.stats.posed - posed0, made: kit.stats.made - made0, box, peak,
      cuesReg: cues.every((n) => SFX_NAMES.includes(n)), cuesPlayed: cues.filter((n) => S.stats.sounds.includes(n)).map((n) => n.split('_').pop()), budgetMax: rec.vfx_spec.particles?.max || 0 });
    p.skillT = -1; p.skillId = null; p.lift = 0; g.skillCore.cancelAll('test'); if (p.rig?.root) p.rig.root.visible = true;
    if (g.skillFx.veil) g.skillFx.veil.until = 0; S.coat = null; S.legion = null;
  }
  for (const f of foes) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); }
  g.enemies = g.enemies.filter((f) => !foes.includes(f)); g.paused = false; p.pos.set(x0, y0, z0);
  return { rows: out, shots };
};

await section('cast', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: Q, w: 960, h: 720 });
  const warns = watchWarn(page);
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.rogue, null, { timeout: 120000 });
  const pr = await page.evaluate(async () => {
    const P = await import('/js/skillsv2/poses.js'), THREE = await import('/js/three.module.min.js'), C = __g.skillsV2.catalog, rig = __g.player.rig;
    const BONES = ['torso', 'head', 'body', 'hip', 'legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR'];
    const snap = () => BONES.map((n) => (rig[n] ? [rig[n].quaternion.clone(), rig[n].position.clone()] : null));
    const diff = (a, b) => Math.max(0, ...BONES.map((n, i) => (!a[i] || !b[i] ? 0 : Math.max(a[i][0].angleTo(b[i][0]), a[i][1].distanceTo(b[i][1])))));
    const undo = () => { if (rig._undo) { for (const [o, q, p] of rig._undo) { o.quaternion.copy(q); o.position.copy(p); } rig._undo = null; } };
    undo(); const s0 = snap(), still = [], back = [], keys = [];
    for (const rec of C.SKILLS.filter((r) => r.class === 'rogue')) {
      const p = P.poseOf('sv2rog:' + rec.skill_id), t = P.phaseTimes(rec.animation_spec);
      if (!p?.custom || p.keys.length !== 4) keys.push(rec.skill_id);
      P.applyPose(rig, { style: 'dual' }, p, t, t.hit, { THREE, style: 'dual' }); if (diff(s0, snap()) < .05) still.push(rec.skill_id);
      undo(); if (diff(s0, snap()) > 1e-6) back.push(rec.skill_id);
    }
    return { still, back, keys };
  });
  ok('cast: each of the 49 rogue poses is registered with its four keys and moves her body at its impact key; the next frame puts her back', !pr.still.length && !pr.back.length && !pr.keys.length, pr);
  const SHEET = process.env.SHEET || '';
  if (SHEET) { // the contact sheet: her own daggers, the screen's fade-in done; each tile rendered in the page (no HUD)
    await page.evaluate(() => { __g.player.equip?.('moirai_shears'); __g.paused = false; });
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      window.__rogShot = (id, name, P, d, R = 0) => {
        const g = __g, cam = g.R.camera, U = g.R.post.uniforms, pos = cam.position.clone(), q = cam.quaternion.clone(), f0 = U.fade.value;
        const sk = g.world?.sky; if (sk) { sk.hour = 11.5; sk.frozen = true; try { sk.update(0, P, cam); } catch { /* */ } } // (noon: online the hour follows the real clock)
        const k = Math.min(1.9, Math.max(1, R / 2.6)); cam.position.set(P.x - 2.6 * k, P.y + 5 * k, P.z - 3 * k + d * .2); cam.lookAt(P.x, P.y + .75, P.z + d * .45); // (close: her and the foe fill the tile; an area backs off to its edge)
        U.fade.value = 0;
        g.R.render(g.scene);
        const src = g.R.renderer.domElement, cv = document.createElement('canvas'); cv.width = 320; cv.height = 240; cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
        U.fade.value = f0; cam.position.copy(pos); cam.quaternion.copy(q);
        return { id, name, url: cv.toDataURL('image/png') };
      };
    });
  }
  const t0 = Date.now(), { rows, shots } = await page.evaluate(CAST_ROGUE, { sheet: !!SHEET });
  console.log(`      cast: ${rows.length} rogue casts in ${Math.round((Date.now() - t0) / 1000)} s`);
  const DT = 1 / 60 + 1e-6, bad = (f) => rows.filter((r) => !f(r)).map((r) => r.id);
  ok('cast: all 49 rogue records cast through castSkill', rows.length === 49 && rows.every((r) => r.casted), bad((r) => r.casted));
  ok('cast: every record plays its own pose (sv2rog:<id>) and her rig was posed', rows.every((r) => r.pose === 'sv2rog:' + r.id && r.posed > 0), rows.filter((r) => !(r.pose === 'sv2rog:' + r.id && r.posed > 0)).map((r) => [r.id, r.pose, r.posed]));
  ok('cast: every record draws its own pieces (the kit made some)', rows.every((r) => r.made >= 2), rows.filter((r) => r.made < 2).map((r) => [r.id, r.made]));
  ok('cast: no box geometry among the live pieces (no cube or square particles)', rows.every((r) => r.box === 0), rows.filter((r) => r.box).map((r) => [r.id, r.box]));
  ok('cast: its three cues are registered on audio.js and were played (cast, impact, end)', rows.every((r) => r.cuesReg && r.cuesPlayed.length === 3), rows.filter((r) => !(r.cuesReg && r.cuesPlayed.length === 3)).map((r) => [r.id, r.cuesReg, r.cuesPlayed]));
  const dm = rows.filter((r) => r.dmg);
  ok(`cast: every damaging record (${dm.length}) reaches a foe`, dm.every((r) => r.n > 0), dm.filter((r) => !r.n).map((r) => r.id));
  ok('cast: damage on one foe stays within beu_per_target', dm.every((r) => r.most <= r.budget * 1.02 + .011), dm.filter((r) => r.most > r.budget * 1.02 + .011).map((r) => [r.id, r.most, r.budget]));
  ok('cast: each blow\'s multiplier = beu x tierK x knob x .8 (ultimates x1)', dm.every((r) => !r.mulBad), dm.filter((r) => r.mulBad).map((r) => r.id));
  const near = (t, hf) => t != null && t >= hf - 1e-6 && t <= hf + DT;
  const timed = (r) => (r.tgt === 'dash' ? r.firstStrike == null || r.firstStrike <= r.hf + .6 : r.tgt === 'proj' && r.dmg ? near(r.firstLaunch, r.hf) : r.dmg ? near(r.firstStrike, r.hf) : r.firstSt == null || near(r.firstSt, r.hf));
  ok('cast: the hit lands on hit_frame_s', rows.every(timed), rows.filter((r) => !timed(r)).map((r) => [r.id, r.tgt, r.hf, r.firstStrike, r.firstLaunch, r.firstSt]));
  const st = rows.filter((r) => r.foeSt.length && (r.n > 0 || !r.dmg));
  ok(`cast: every foe status is applied (${st.length} records)`, st.every((r) => r.foeSt.every((k) => r.gotSt.includes(k))), st.filter((r) => !r.foeSt.every((k) => r.gotSt.includes(k))).map((r) => [r.id, r.foeSt, r.gotSt]));
  const gv = rows.filter((r) => r.gives);
  ok(`cast: every record that gives her something shows one Buff Bar tile (${gv.length})`, gv.every((r) => r.tile && r.store && r.tiles === 1), gv.filter((r) => !(r.tile && r.store && r.tiles === 1)).map((r) => [r.id, r.tile, r.store, r.tiles]));
  ok('cast: no page errors', !errors.length, errors.slice(0, 2));
  ok('cast: no warning from the pack, the runtime or the kit', !warns.length, warns.slice(0, 4));
  if (SHEET && shots.length) {
    const png = await page.evaluate(async (shots) => {
      const W = 240, Hh = 180, cols = 7, rows = Math.ceil(shots.length / cols), cv = document.createElement('canvas'); cv.width = cols * W; cv.height = rows * Hh; const x = cv.getContext('2d');
      x.fillStyle = '#0c0a12'; x.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < shots.length; i++) {
        const im = new Image(); im.src = shots[i].url; await im.decode();
        const cx = (i % cols) * W, cy = Math.floor(i / cols) * Hh; x.drawImage(im, cx + 1, cy + 1, W - 2, Hh - 2);
        x.fillStyle = 'rgba(8,6,14,.72)'; x.fillRect(cx + 1, cy + Hh - 19, W - 2, 18); x.fillStyle = '#e8e4f4'; x.font = '11px sans-serif'; x.fillText(`${shots[i].id}  ${shots[i].name}`, cx + 6, cy + Hh - 6);
      }
      return cv.toDataURL('image/png').split(',')[1];
    }, shots);
    await writeFile(SHEET, Buffer.from(png, 'base64'));
    console.log('      sheet', SHEET, shots.length, 'tiles');
  }
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ her mechanics
await section('mech', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: Q });
  const warns = watchWarn(page);
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.rogue, null, { timeout: 120000 });
  const r = await page.evaluate(async () => {
    const g = __g, A = g.skillsV2, R = A.runtime, S = A.rogue.S, { castSkill } = await import('/js/skills.js');
    const p = g.player, H = g.hero, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, dt = 1 / 60;
    g.paused = true; g.townPeace = false; g.godmode = true;
    const f = g.spawnEnemy('boar', x0, z0 + 1.6, { level: 100, spawnFx: false }); f.update = () => {}; f.state = 'idle'; f.hp = f.maxHp = 1e9;
    const tick = (s) => { for (let i = 0; i < Math.round(s / dt); i++) { g.time += dt; g.skillFx.update(dt, null); for (const u of g.updaters || []) if (u.rogue) u.fn(dt); } }; // (the pack's own beat: decoys, seals, traps, the Legion)
    const ev = []; g.skillCore.on((x) => { if (x.type === 'strike') ev.push({ id: x.cast?.id, beu: x.beu, e: x.e, t: g.time, phase: x.phase }); });
    const reset = (fz = 1.6, facing = 0) => { p.pos.set(x0, y0, z0); p.facing = 0; p.skillT = -1; p.skillId = null; p.inv = 0; f.dead = false; f.hp = f.maxHp = 1e9; f.facing = facing; f.pos.set(x0, y0, z0 + fz); f._sk = []; f._sv2st = {}; f.stunT = 0; delete f.target; H.cds = {}; H.gcd = 0; H.mp = 5000; g.skillCore.cancelAll('test'); ev.length = 0; };
    const cast = (id) => { R.learn(id); H.cds = {}; H.gcd = 0; H.mp = 5000; p.skillT = -1; return castSkill(g, id); };
    const o = {};
    // Venom: Brand x2 -> 2 stacks; Rupture spends them, its blow x(1 + .08 x 2) / 1.4 of the budget
    reset(); cast('rog2_brand'); tick(.8); cast('rog2_brand'); tick(.8); o.venom2 = S.venom(f);
    ev.length = 0; cast('rog2_rupture'); tick(1); const rb = ev.find((x) => x.id === 'rog2_rupture'); o.ruptK = rb ? rb.beu / A.catalog.skill('rog2_rupture').damage_or_heal_scaling.beu_per_target : null; o.venomAfter = S.venom(f);
    // Coated Blades: a basic blow (g.hitEnemy) flicks a Venom stack
    reset(); cast('rog2_coat'); tick(.6); const v0 = S.venom(f); g.hitEnemy(f, 1, false, p.pos.clone(), {}); o.coat = S.venom(f) - v0; o.coatLeft = S.coat?.left;
    S.coat = null;
    // the veil: Hades' Veil, then Backstab -> an ambush (crit), the veil off
    reset(); cast('rog2_veil'); tick(.5); o.veiled = !!g.playerVeiled; const am0 = S.stats.ambush; cast('rog1_backstab'); tick(.6); o.ambush = S.stats.ambush - am0; o.veilAfter = !!(g.skillFx.veil && g.skillFx.veil.until > g.skillFx.now()); tick(.3);
    // Backstab: Expose only from behind (the foe faced away = behind; turned to her = front, and x1/1.4)
    reset(1.6, 0); cast('rog1_backstab'); tick(.6); o.bsBehind = { expose: !!f._sv2st.expose, beu: ev.find((x) => x.id === 'rog1_backstab')?.beu };
    reset(1.6, Math.PI); cast('rog1_backstab'); tick(.6); o.bsFront = { expose: !!f._sv2st.expose, beu: ev.find((x) => x.id === 'rog1_backstab')?.beu };
    // Erebus Strike: a shade stays; its echo strikes ~1 s after the first blow, at half the first
    reset(); S.shades = []; cast('rog4_strike'); tick(1.6); const es = ev.filter((x) => x.id === 'rog4_strike'); o.shade = { shades: S.liveShades().length, n: es.length, gap: es.length > 1 ? +(es[1].t - es[0].t).toFixed(2) : null, ratio: es.length > 1 ? +(es[1].beu / es[0].beu).toFixed(3) : null };
    // Soul Sever spends them
    o.severShades = S.liveShades().length; ev.length = 0; cast('rog4_sever'); tick(1.2); o.severAfter = S.liveShades().length; o.severBeu = ev.find((x) => x.id === 'rog4_sever')?.beu;
    // Mirror Double: the foe nearby turns on the double, and back after it shatters
    reset(); cast('rog4_double'); tick(.6); o.decoy = Object.prototype.hasOwnProperty.call(f, 'target') && f.target() !== p; tick(5.2); o.decoyAfter = Object.prototype.hasOwnProperty.call(f, 'target');
    // Nightshade Snare: a foe on it is rooted (the trap fires)
    reset(3); const tr0 = S.stats.traps; cast('rog3_snare'); tick(.8); o.snare = S.stats.traps - tr0;
    // Nyx's Seal: what the foe takes in 4 s comes back as a burst
    reset(); const sb0 = S.stats.sealBursts; cast('rog3_seal'); tick(.6); f.hp -= 1000; tick(4.2); o.seal = S.stats.sealBursts - sb0;
    // Chimera's Venom: a burn and a poison on the foe
    reset(); cast('rog3_chimera'); tick(1.2); o.chimera = [...new Set((f._sk || []).map((s) => s.kind))].sort();
    // Legion: her next skill's blow is echoed by the shades
    reset(); const e0 = S.stats.echoes; cast('rog4_ult'); tick(1.6); o.legion = !!S.legion; cast('rog1_bite'); tick(1); o.echoes = S.stats.echoes - e0; tick(10); o.legionAfter = !!S.legion;
    // Shadow Hop: a hop, and a second within 2 s through the recast (free)
    reset(); cast('rog2_mob'); tick(.4); const d1 = Math.hypot(p.pos.x - x0, p.pos.z - z0); const rc = !!g.skillFx.recasts?.rog2_mob; p.facing = Math.PI; const again = castSkill(g, 'rog2_mob'); tick(.2); const d2 = Math.hypot(p.pos.x - x0, p.pos.z - z0);
    o.hop = { d1: +d1.toFixed(1), rc, again, d2: +d2.toFixed(1) }; tick(2.5); o.hopGone = !g.skillFx.recasts?.rog2_mob;
    // Courier's Recall: blink, then back to the sigil
    reset(); f.pos.set(x0 + 30, y0, z0); cast('rog5_mob'); tick(.4); const c1 = Math.hypot(p.pos.x - x0, p.pos.z - z0); castSkill(g, 'rog5_mob'); tick(.2); o.recall = { out: +c1.toFixed(1), back: +Math.hypot(p.pos.x - x0, p.pos.z - z0).toFixed(1) };
    reset(); f.dead = true; g.enemies = g.enemies.filter((x) => x !== f); f.rig?.root && (f.rig.root.visible = false); g.paused = false;
    return o;
  });
  ok('mech: Brand adds a Venom stack a cast (2 after two)', r.venom2 === 2, r);
  ok('mech: Rupture spends every stack, its blow x(1 + .08 x 2) / 1.4 of the budget', r.venomAfter === 0 && Math.abs(r.ruptK - (1 + .16) / 1.4) < .01, [r.venomAfter, r.ruptK]);
  ok('mech: Coated Blades: a basic blow flicks one Venom stack (3 drops left)', r.coat === 1 && r.coatLeft === 3, [r.coat, r.coatLeft]);
  ok('mech: Hades\' Veil hides her; the next rogue blow is an ambush and lifts it', r.veiled && r.ambush === 1 && !r.veilAfter, [r.veiled, r.ambush, r.veilAfter]);
  ok('mech: Backstab exposes only from behind (x1), from the front no Expose and x1/1.4', r.bsBehind.expose && !r.bsFront.expose && Math.abs(r.bsFront.beu / r.bsBehind.beu - 1 / 1.4) < .01, [r.bsBehind, r.bsFront]);
  ok('mech: Erebus Strike leaves a shade; its echo lands ~1 s later at half the first blow', r.shade.shades === 1 && r.shade.n === 2 && Math.abs(r.shade.gap - 1) < .05 && Math.abs(r.shade.ratio - .5) < .01, r.shade);
  ok('mech: Soul Sever spends the shades', r.severShades >= 1 && r.severAfter === 0 && r.severBeu > 0, [r.severShades, r.severAfter, r.severBeu]);
  ok('mech: Mirror Double: the foe turns on the double, then back to her', r.decoy && !r.decoyAfter, [r.decoy, r.decoyAfter]);
  ok('mech: Nightshade Snare fires on a foe standing on it', r.snare === 1, r.snare);
  ok('mech: Nyx\'s Seal bursts after 4 s', r.seal === 1, r.seal);
  ok('mech: Chimera\'s Venom leaves a burn and a poison', JSON.stringify(r.chimera) === '["burn","poison"]', r.chimera);
  ok('mech: Legion of Erebus: shades echo her next skill, and go after 10 s', r.legion && r.echoes >= 1 && !r.legionAfter, [r.legion, r.echoes, r.legionAfter]);
  ok('mech: Shadow Hop: a 5 m hop, a free second within 2 s (turned back: home), the window closes', r.hop.d1 > 4 && r.hop.rc && r.hop.again && r.hop.d2 < 1 && r.hopGone, [r.hop, r.hopGone]);
  ok('mech: Courier\'s Recall: a blink out, the recast brings her back to the sigil', r.recall.out > 4 && r.recall.back < .6, r.recall);
  ok('mech: no page errors', !errors.length, errors.slice(0, 2));
  ok('mech: no warning from the pack', !warns.length, warns.slice(0, 4));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ saves
await section('saves', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: Q });
  await page.waitForFunction(() => window.__g?.skillsV2?.rogue, null, { timeout: 120000 });
  const r = await page.evaluate(() => {
    const g = __g, RG = g.skillsV2.rogue, C = g.skillsV2.catalog, H = g.hero, J = g.jobs;
    const legacy = C.SKILLS.filter((x) => x.class === 'rogue' && x.legacy_ids?.length);
    const kit = { skills: ['fangs', 'veil', 'rog_hermes_heist', 'pierce'], slots: ['fangs', 'veil', null, 'rog_hermes_heist', 'pierce', null], ult: 'rog_hermes_heist' };
    const m = RG.mapSave(kit);
    const all = legacy.every((x) => x.legacy_ids.every((l) => { const r = C.fromLegacy(l); return !r || r.class !== 'rogue' || RG.mapSave({ skills: [l] }).skills.includes(r.skill_id); }));
    // on a rogue's page: the hero's own (jobs.js getters stood in for, put back after)
    const dA = J && Object.getOwnPropertyDescriptor(J, 'active'); let live = null;
    const s0 = H.skills.slice(), sl0 = H.slots.slice(), u0 = H.ult;
    try {
      if (J) Object.defineProperty(J, 'active', { get: () => 'rogue', configurable: true });
      H.skills = [...new Set([...H.skills, 'fangs', 'veil'])]; H.slots = ['fangs', 'veil', null, H.slots[3] || null, null, null];
      const n1 = RG.mapHero(), n2 = RG.mapHero();
      live = { n1, n2, skills: ['rog1_bite', 'rog2_veil', 'fangs', 'veil'].map((x) => H.skills.includes(x)), slots: H.slots.slice(0, 2) };
    } finally { if (J && dA) Object.defineProperty(J, 'active', dA); H.skills = s0; H.slots = sl0; H.ult = u0; }
    return { m, all, live, n: legacy.length };
  });
  ok('saves: a saved kit\'s legacy ids carry to v2 ids (old kept, slots and ultimate in place, other classes untouched)', JSON.stringify(r.m.slots) === JSON.stringify(['rog1_bite', 'rog2_veil', null, 'rog2_ult', 'pierce', null]) && r.m.ult === 'rog2_ult' && ['fangs', 'veil', 'rog1_bite', 'rog2_veil', 'rog2_ult'].every((x) => r.m.skills.includes(x)), r.m);
  ok(`saves: every rogue record's legacy ids map (${r.n} records)`, r.all, r.all);
  ok('saves: on a rogue\'s page her learnt skills and bar are carried, once (idempotent)', r.live && r.live.n1 >= 2 && r.live.n2 === 0 && r.live.skills.every(Boolean) && r.live.slots.join() === 'rog1_bite,rog2_veil', r.live);
  ok('saves: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ another player's cast
// net.js (package N) replays a remote rogue cast with her pack's look (a run's remote twin, or the hooks / look) on its
// sandboxed core: every record is drawn by the pack (not the generic look), none breaks, and nothing of this page's hero or
// her rogue state moves
await section('remote', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: Q });
  await page.waitForFunction(() => window.__g?.skillsV2?.rogue && window.__g.skillsV2.net, null, { timeout: 120000 });
  // (alone on the page there are no avatars, so no remotefx.js: one made here, its caps lifted as skillsv2_net.mjs does)
  await page.evaluate(async () => { const M = await import('/js/online/remotefx.js'); M.RFX.perSecond = 1e9; M.RFX.perPlayerGap = 0; if (!__g.remoteFx) __g.remoteFx = M.createRemoteFx(__g, null, null); });
  // (net.js wraps it on its next beat: that beat, the updater that takes the sender, ticked here)
  const st = await page.evaluate(() => { const u = __g.updaters.find((x) => String(x.fn).includes('takeSender')); let err = null; try { u?.fn(1); } catch (e) { err = String(e.stack || e).slice(0, 400); } return { u: !!u, err, wrapped: !!__g.remoteFx._sv2net }; });
  ok('remote: net.js takes this page\'s remotefx.js on its beat', st.u && st.wrapped, st);
  const r = await page.evaluate(async () => {
    const g = __g, A = g.skillsV2, N = A.net, S = A.rogue.S, H = g.hero, p = g.player;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const snap = () => JSON.stringify({ hp: H.hp, mp: H.mp, cds: H.cds, pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(3)), venom: S.stats.venomAdded, shades: S.stats.shadesMade, traps: S.stats.traps, decoy: S.stats.decoyTurns, seal: S.stats.sealBursts, veiled: !!S.veiled?.(), recasts: Object.keys(g.skillFx?.recasts || {}).length, buffs: A.store.list?.().length ?? null });
    const ids = A.catalog.SKILLS.filter((x) => x.class === 'rogue').map((x) => x.skill_id);
    const before = snap(), s0 = { ...N.stats }, res = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      while (N.replays() >= N.MAX_REPLAYS) await wait(100);
      const a = { x: p.pos.x + 2, y: p.pos.y, z: p.pos.z + 1, ry: 0, shown: true, rig: null };
      const fromPack = !!N.lookOf(A.catalog.skill(id));
      let did = null; try { did = g.remoteFx.skill('00000000-0000-4000-8000-0000000' + String(500 + i).padStart(5, '0'), a, id, 0, 2.5); } catch (e) { did = 'throw ' + e.message; }
      res.push([id, fromPack, did]);
    }
    const gt0 = g.time;
    for (let k = 0; k < 900 && N.replays() && g.time - gt0 < 13; k++) await wait(100); // (each cut at net.js REPLAY_MAX_S of its own time; a loaded page runs slow)
    return { res, before, after: snap(), broken: [...N.broken], d: Object.fromEntries(Object.entries(N.stats).map(([k, v]) => [k, typeof v === 'number' ? v - (s0[k] || 0) : v])), left: N.replays(), gameT: +(g.time - gt0).toFixed(2) };
  });
  const bad = r.res.filter(([, fp, did]) => !fp || typeof did === 'string'); // (the outer remotefx return is the runtime's: net's own count says)
  ok(`remote: every rogue record (${r.res.length}) is replayed with her pack's look, not the generic one`, r.res.length === 49 && !bad.length && r.d.replays === 49 && r.d.generic === 0, { bad, d: r.d });
  ok('remote: no replay broke, and they all end (or, on a crawling page, those left are not yet due net.js\'s 12 s cut)', !r.broken.length && (r.left === 0 || r.gameT < 12.5), { broken: r.broken, left: r.left, gameT: r.gameT });
  ok('remote: visual only (this hero, her body, her venom, shades, traps, veil, recasts and buffs untouched)', r.before === r.after, [r.before, r.after]);
  ok('remote: no page errors', !errors.length, errors.slice(0, 3));
  await ctx.close();
});

const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
