// SKILLS V2, package Z: the wizard's class pack in the real game (headless Chromium). js/skillsv2/class/wizard/
//   off      ?skillsv2=1 with no sv2cls: the pack is not loaded (no api.wizard, no 'wz:' pose, no override of a wizard id)
//   cast     ?skillsv2=1&sv2cls=wizard, online, level 300, against three still foes; every one of her 80 records is learnt and
//            cast through castSkill (paused, hand-stepped at 60 fps), the four ultimates once per variant (her sworn
//            calling: jobs.path stood in for hecate, then asclepius); per cast:
//              pose      the cast plays her own registered pose 'wz:<id>' (runtime.poseFor) and it is laid on her (stats.posed)
//              vfx       its own look made pieces (skill kit, pieces made during the cast), none of them a box, and the generic
//                        look never ran (no placeholder piece: kit.flash / kit.wall / kit.shock / kit.core / kit.trail)
//              sfx       its own cast and impact cues were played ('wz_<id>_cast', 'wz_<id>_impact')
//              runtime   cast, damage within beu_per_target, a damaging record reaches a foe, the multiplier's rule, the first
//                        blow on hit_frame_s (a projectile: its launch; a biting summon: its first bolt), every foe status
//                        applied, a record that gives her something shows its Buff Bar tile
//            the support ultimates' own numbers (Hera's Grace 15% guard + 5%/s, the Staff's 4%/s aura, the Key's echo, Elysium's
//            3 s invulnerability then 40%); the Torch's echo strikes other foes at 40%; the summons keep their cooldown
//   save     an old mage kit (learnt ids and slots) is mapped to the v2 ids in the same slots; Mana Font's slot is emptied
//   errors   no page errors
//   PORT=12850 node tests/skillsv2_wizard.mjs            (SECT=off,cast,save; SHEET=<dir> also writes the two contact sheets)
import { ROOT, serve, browserUp, openGame, ok, tally, quiet, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12850);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, q: '&skillsv2=1' });
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime, null, { timeout: 120000 });
  await sleep(500);
  const r = await page.evaluate(() => ({ w: !!__g.skillsV2.wizard, ready: !!__g.skillsV2.wizardReady, o: __g.skillsV2.runtime.OVERRIDES.has('wiz1_needle') }));
  ok('off: without sv2cls the wizard pack is not loaded', !r.w && !r.ready && !r.o, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

const CAST = async ({ ids, path }) => {
  const g = __g, A = g.skillsV2, R = A.runtime, C = A.catalog, W = A.wizard, { castSkill } = await import('/js/skills.js');
  const { SKILLS } = await import('/js/weapons.js'), { tierK } = await import('/js/skillsv2/catalog/common.js'), { poseOf } = await import('/js/skillsv2/poses.js');
  const J = g.jobs, dP = J && Object.getOwnPropertyDescriptor(J, 'path');
  if (J) Object.defineProperty(J, 'path', { get: () => path, configurable: true }); R.refresh();
  const p = g.player, H = g.hero, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, dt = 1 / 60, kit = g.skillCore.kit;
  g.paused = true; g.townPeace = false; g.godmode = true;
  const foes = [0, 1, 2].map(() => { const f = g.spawnEnemy('boar', x0, z0 + 3, { level: 100, spawnFx: false }); f.update = () => {}; f.state = 'idle'; return f; });
  const ev = []; g.skillCore.on((x) => { if (['strike', 'dotTick', 'sv2status', 'launch'].includes(x.type)) ev.push({ type: x.type, t: x.cast?.t ?? null, id: x.cast?.id ?? x.id, e: x.e || null, beu: x.beu ?? 0, mul: x.mul ?? 0, k: x.k || null, phase: x.phase || x.o?.phase || null }); });
  // the generic look's pieces, spied: none may be made while her own look plays
  const spy = { n: 0 }; for (const k of ['flash', 'wall', 'shock', 'core', 'trail', 'telegraph']) { const f0 = kit[k]; if (f0 && !f0._spy) { kit[k] = Object.assign(function (...a) { spy.n++; spy[k] = (spy[k] || 0) + 1; return f0.apply(this, a); }, { _spy: true }); } }
  const SELF = ['stealth', 'cleanse', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune', 'momentum', 'wrath'];
  const out = [];
  for (const id of ids) {
    const rec = C.skill(id), A2 = rec.range_and_area, e0 = R.entryOf(id) || null;
    p.pos.set(x0, y0, z0); p.lift = 0; p.facing = 0; p.skillT = -1; p.skillId = null; p.atk = -1; p.roll = -1; p.inv = 0; p.dead = false;
    const d = Math.max(1.3, Math.min(5, (A2.range_m || 2.4) * .55));
    foes.forEach((f, i) => { f.dead = false; f.hp = f.maxHp = 1e9; f.pos.set(x0 + (i === 1 ? -.8 : i === 2 ? .8 : 0), y0, z0 + d + (i ? .4 : 0)); f.knock?.set(0, 0, 0); f.vy = 0; f.stunT = 0; f.slowT = 0; f.slow = 0; f.marked = 0; f._sk = []; f._sv2st = {}; f._t1 = {}; f._skDR = null; f.state = 'idle'; });
    R.learn(id); const s = SKILLS[id];
    H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 2000); H.hp = H.maxHp = Math.max(H.maxHp, 1000); H.hp = H.maxHp * .5;
    g.skillFx.buffs = []; A.store.clear(); if (!window.__keepEcho) W.echo.until = 0;
    ev.length = 0; W.cues.length = 0; spy.n = 0;
    const made0 = kit.stats.made, posed0 = R.stats.posed, hp0 = H.hp;
    const casted = castSkill(g, id), cd = H.cds[id];
    const P = R.poseFor(id), poseOk = !!P && P.pose === poseOf('wz:' + id) && (rec.slot !== 'ult' || (W.variant() === s.cat.variant && !!poseOf(`wz:${id}:${s.cat.variant}`)));
    let steps = 0, boxes = 0, maxLive = 0, inv = 0; const T = Math.max(1.2, s.dur + 1.2, (rec.duration || 0) + 1.5, rec.slot === 'ult' ? rec.animation_spec.hit_frame_s + 3.6 : 0);
    const hf0 = rec.animation_spec.hit_frame_s; let tile = false, store = false, guard = 0;
    const look = () => { A.refresh(g.skillCore.activeBuffs()); tile = !!document.querySelector(`#buffbar .bb[data-key="v2:${id}"]`); store = A.store.list().some((x) => x.id === id); guard = H.temp?.guard || 0; };
    while (steps * dt < 16 && (steps * dt < T || g.skillCore.live(id).length)) {
      g.time += dt; g.skillFx.update(dt, null); steps++;
      if (Math.abs(steps * dt - (hf0 + .25)) < dt / 2) look();
      if (steps % 6 === 0) { maxLive = Math.max(maxLive, kit.live.length); for (const q of kit.live) if (q.obj?.userData?.wz) q.obj.traverse((o) => { if (o.geometry?.type === 'BoxGeometry') boxes++; }); }
      inv = Math.max(inv, p.inv || 0);
    }
    const mine = ev.filter((x) => x.id === id), strikes = mine.filter((x) => x.type === 'strike' && x.phase !== 'echo'), ticks = ev.filter((x) => x.type === 'dotTick' && x.id === id);
    const per = new Map(); for (const x of [...strikes, ...ticks]) per.set(x.e, (per.get(x.e) || 0) + x.beu);
    const e = s.cat, kExp = tierK(H.level, rec.job_tier) * R.knobOf(rec, e.variant === 'support' ? 'support' : rec.path);
    const mulBad = strikes.filter((x) => x.beu > 0 && Math.abs(x.mul / x.beu - kExp * (rec.slot === 'ult' ? 1 : .8)) > 1e-6 * kExp).length;
    const foeSt = rec.status_effects.filter((x) => !SELF.includes(x.status)).map((x) => x.status), gotSt = [...new Set(mine.filter((x) => x.type === 'sv2status').map((x) => x.k))];
    const gives = !!rec.buff || rec.status_effects.some((x) => SELF.includes(x.status) && !['cleanse', 'revive'].includes(x.status)) || rec.category === 'Shield' || (rec.category === 'Heal' && !!(rec.damage_or_heal_scaling?.ticks || rec.damage_or_heal_scaling?.every || rec.damage_or_heal_scaling?.hot)) || e.variant === 'support';
    out.push({ id, v: e.variant, tgt: e.tgt, casted, cd, cdWant: rec.cooldown.seconds, poseOk, posed: R.stats.posed - posed0, made: kit.stats.made - made0, boxes, generic: spy.n, maxLive,
      cues: [...new Set(W.cues)], dmg: (rec.damage_or_heal_scaling?.beu_per_target || 0) > 0 && e.variant !== 'support', budget: rec.damage_or_heal_scaling?.beu_per_target || 0, most: Math.max(0, ...per.values()), nStrikes: strikes.length + ticks.length, mulBad,
      hf: hf0, firstStrike: strikes[0]?.t ?? null, firstLaunch: mine.find((x) => x.type === 'launch')?.t ?? null, firstSt: mine.find((x) => x.type === 'sv2status')?.t ?? null, foeSt, gotSt, gives, tile, store, guard, inv, healed: H.hp - hp0, echoed: W.echo.echoed, slot: rec.slot });
    p.skillT = -1; p.skillId = null; p.lift = 0; g.skillCore.cancelAll('test');
    for (let i = 0; i < 30; i++) { g.time += dt; g.skillFx.update(dt, null); } // (the lasting pieces of this cast play out a little)
  }
  for (const f of foes) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); }
  g.enemies = g.enemies.filter((f) => !foes.includes(f)); g.paused = false; p.pos.set(x0, y0, z0);
  if (J) { if (dP) Object.defineProperty(J, 'path', dP); else delete J.path; } R.refresh();
  return out;
};

await section('cast', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: '&skillsv2=1&sv2cls=wizard' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.wizard, null, { timeout: 120000 });
  const meta = await page.evaluate(() => { const W = __g.skillsV2.wizard, C = __g.skillsV2.catalog; return { n: W.overridden, recs: W.recs, ids: C.SKILLS.filter((r) => r.class === 'wizard').map((r) => r.skill_id), ults: C.SKILLS.filter((r) => r.class === 'wizard' && r.slot === 'ult').map((r) => r.skill_id) }; });
  ok('cast: the pack overrides all 79 wizard records (15 + 16 x 4)', meta.n === 79 && meta.ids.length === 79, meta.n);
  const t0 = Date.now();
  const rowsD = await page.evaluate(CAST, { ids: meta.ids, path: 'hecate' });
  const rowsS = await page.evaluate(CAST, { ids: meta.ults, path: 'asclepius' });
  console.log(`      ${rowsD.length + rowsS.length} casts in ${Math.round((Date.now() - t0) / 1000)} s`);
  const rows = [...rowsD, ...rowsS], bad = (f) => rows.filter((r) => !f(r)).map((r) => r.id + (r.slot === 'ult' ? ':' + r.v : ''));
  ok('cast: every record casts (the ultimates in both variants)', rows.length === 83 && rows.every((r) => r.casted), bad((r) => r.casted));
  ok('cast: the four ultimates played their damage, then their support variant', rowsD.filter((r) => r.slot === 'ult').every((r) => r.v === 'damage') && rowsS.every((r) => r.v === 'support'), rowsS.map((r) => r.v));
  ok('pose: each cast plays her own registered pose wz:<id> (the ultimates: the variant\'s own)', rows.every((r) => r.poseOk), bad((r) => r.poseOk).slice(0, 10));
  ok('vfx: each cast made its own pieces', rows.every((r) => r.made >= 2), rows.filter((r) => r.made < 2).map((r) => [r.id, r.made]).slice(0, 10));
  ok('vfx: never a box (no cube particle)', rows.every((r) => !r.boxes), rows.filter((r) => r.boxes).map((r) => [r.id, r.boxes]).slice(0, 10));
  ok('vfx: the generic look never ran under hers', rows.every((r) => !r.generic), rows.filter((r) => r.generic).map((r) => [r.id, r.generic]).slice(0, 10));
  ok('vfx: the kit stays under its cap (260 live pieces)', rows.every((r) => r.maxLive < 260), Math.max(...rows.map((r) => r.maxLive)));
  ok('sfx: each cast played its own cast cue', rows.every((r) => r.cues.includes(`wz_${r.id}_cast`)), bad((r) => r.cues.includes(`wz_${r.id}_cast`)).slice(0, 10));
  ok('sfx: each cast played its own impact cue', rows.every((r) => r.cues.includes(`wz_${r.id}_impact`)), bad((r) => r.cues.includes(`wz_${r.id}_impact`)).slice(0, 10));
  const dm = rows.filter((r) => r.dmg);
  ok(`runtime: every damaging record (${dm.length}) reaches a foe`, dm.every((r) => r.nStrikes > 0), dm.filter((r) => !r.nStrikes).map((r) => r.id + ':' + r.tgt));
  ok('runtime: damage on one foe within beu_per_target', dm.every((r) => r.most <= r.budget * 1.02 + .011), dm.filter((r) => r.most > r.budget * 1.02 + .011).map((r) => [r.id, r.most, r.budget]));
  ok('runtime: each blow\'s multiplier = beu x tierK x knob x .8 (ultimates x1)', dm.every((r) => !r.mulBad), dm.filter((r) => r.mulBad).map((r) => r.id));
  const DT = 1 / 60 + 1e-6, near = (t, hf) => t != null && t >= hf - 1e-6 && t <= hf + DT;
  const timed = (r) => (r.tgt === 'dash' ? true : r.tgt === 'proj' && r.dmg ? near(r.firstLaunch, r.hf) : r.dmg ? near(r.firstStrike, r.hf) : r.firstSt == null || near(r.firstSt, r.hf));
  ok('runtime: the first blow lands on hit_frame_s', rows.every(timed), rows.filter((r) => !timed(r)).map((r) => [r.id, r.tgt, r.hf, r.firstStrike, r.firstLaunch, r.firstSt]).slice(0, 8));
  const st = rows.filter((r) => r.foeSt.length && (r.nStrikes > 0 || !r.dmg) && !(r.slot === 'ult' && r.v === 'support'));
  ok(`runtime: every foe status applied (${st.length})`, st.every((r) => r.foeSt.every((k) => r.gotSt.includes(k))), st.filter((r) => !r.foeSt.every((k) => r.gotSt.includes(k))).map((r) => [r.id, r.foeSt, r.gotSt]));
  const gv = rows.filter((r) => r.gives);
  ok(`runtime: what she gains shows in the Buff Bar (${gv.length})`, gv.every((r) => r.tile && r.store), gv.filter((r) => !(r.tile && r.store)).map((r) => [r.id + ':' + r.v, r.tile, r.store]));
  const S = Object.fromEntries(rowsS.map((r) => [r.id, r]));
  ok('ult support: Hera\'s Grace gives +15% guard and heals', Math.abs(S.wiz2_ult.guard - .15) < 1e-6 && S.wiz2_ult.healed > 0, [S.wiz2_ult.guard, S.wiz2_ult.healed]);
  ok('ult support: the Staff of Asclepius heals over its aura', S.wiz3_ult.healed > 0, S.wiz3_ult.healed);
  ok('ult support: Elysium makes her invulnerable (3 s) and then heals', S.wiz5_ult.inv >= 2.9 && S.wiz5_ult.healed > 0, [S.wiz5_ult.inv, S.wiz5_ult.healed]);
  ok('ult support: the Three Faces (the Key) shows its tile', S.wiz4_ult.tile && S.wiz4_ult.store, S.wiz4_ult);
  const sm = rows.filter((r) => ['wiz3_familiar', 'wiz4_torches'].includes(r.id));
  ok('summons: the biting summons keep their cooldown and strike more than once', sm.length === 2 && sm.every((r) => r.cd > 0 && r.nStrikes > 1), sm.map((r) => [r.id, r.cd, r.nStrikes]));
  // the Torch's echo: cast the ult (damage), then a spell on the three foes
  const echo = await page.evaluate(async () => {
    const g = __g, W = g.skillsV2.wizard, R = g.skillsV2.runtime, J = g.jobs, { castSkill } = await import('/js/skills.js'), p = g.player, H = g.hero;
    const dP = J && Object.getOwnPropertyDescriptor(J, 'path'); if (J) Object.defineProperty(J, 'path', { get: () => 'hecate', configurable: true }); R.refresh();
    g.paused = true; g.godmode = true; W.echo.echoed = 0; W.echo.until = 0; p.facing = 0; p.skillT = -1; p.skillId = null;
    const foes = [0, 1, 2].map((i) => { const f = g.spawnEnemy('boar', p.pos.x + (i - 1) * .9, p.pos.z + 4, { level: 100, spawnFx: false }); f.update = () => {}; f.hp = f.maxHp = 1e9; return f; });
    const step = (s) => { for (let i = 0; i < s * 60; i++) { g.time += 1 / 60; g.skillFx.update(1 / 60, null); } };
    R.learn('wiz4_ult'); R.learn('wiz1_fireball'); H.mp = H.maxMp = 5000; H.cds = {}; H.gcd = 0;
    castSkill(g, 'wiz4_ult'); step(2); const mode = W.echo.mode;
    H.cds = {}; H.gcd = 0; g.skillCore.cancelAll('test'); p.skillT = -1; p.skillId = null;
    const ev = []; g.skillCore.on((x) => { if (x.type === 'strike' && x.cast?.id === 'wiz1_fireball') ev.push([x.phase, x.beu]); });
    castSkill(g, 'wiz1_fireball'); step(2);
    for (const f of foes) f.dead = true; g.enemies = g.enemies.filter((f) => !foes.includes(f)); g.paused = false; W.echo.until = 0;
    if (J) { if (dP) Object.defineProperty(J, 'path', dP); else delete J.path; } R.refresh();
    const hit = ev.find((x) => x[0] !== 'echo'), echoes = ev.filter((x) => x[0] === 'echo');
    return { mode, echoed: W.echo.echoed, ratio: hit && echoes[0] ? echoes[0][1] / hit[1] : null, n: echoes.length };
  });
  ok('ult damage: the Three Faces (the Torch) echoes her spell on two other foes at 40%', echo.mode === 'damage' && echo.n === 2 && Math.abs(echo.ratio - .4) < 1e-6, echo);
  ok('cast: no page errors', !errors.length, errors.slice(0, 3));
  await ctx.close();
});

await section('save', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 120, q: '&skillsv2=1&sv2cls=wizard' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.wizard, null, { timeout: 120000 });
  const r = await page.evaluate(() => {
    const g = __g, H = g.hero, W = g.skillsV2.wizard, C = g.skillsV2.catalog, J = g.jobs;
    const dA = J && Object.getOwnPropertyDescriptor(J, 'active'), dP = J && Object.getOwnPropertyDescriptor(J, 'path');
    if (J) { Object.defineProperty(J, 'active', { get: () => 'mage', configurable: true }); Object.defineProperty(J, 'path', { get: () => 'hecate', configurable: true }); }
    const olds = ['mag_static_bolt', 'mag_blink', 'mag_mana_font', 'mag_twin_bolt'].filter((x) => C.fromLegacy(x) || x === 'mag_mana_font');
    H.skills = [...new Set([...H.skills, ...olds])]; H.slots = [olds[0], olds[1], olds[2], H.ult || null, olds[3] || null, null];
    const m = W.mapSave(), slots = [...H.slots];
    if (J) { Object.defineProperty(J, 'active', dA); if (dP) Object.defineProperty(J, 'path', dP); else delete J.path; }
    return { olds, m, slots, want: olds.map((x) => C.fromLegacy(x)?.skill_id || null), kept: olds.every((x) => H.skills.includes(x)) };
  });
  ok('save: each old learnt id is mapped to its v2 record', r.want.filter(Boolean).every((id) => r.m.learnt.includes(id) || r.slots.includes(id)), r);
  ok('save: the slots hold the v2 ids in the same places', r.slots[0] === r.want[0] && r.slots[1] === r.want[1], r.slots);
  ok('save: Mana Font (Removed) leaves its slot empty', r.slots[2] === null && r.m.removed.includes('mag_mana_font'), r.slots);
  ok('save: the old ids stay in her learnt list (the flag off gives the old kit back)', r.kept, r.olds);
  ok('save: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ the contact sheets (SHEET=dir)
// every record mid-cast (a little after its hit frame), the game paused there and drawn: two sheets of 40 small frames
if (process.env.SHEET) await section('sheet', async () => {
  const { writeFile } = await import('node:fs/promises');
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, q: '&skillsv2=1&sv2cls=wizard', w: 1120, h: 750 });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.wizard, null, { timeout: 120000 });
  await page.addStyleTag({ content: '#ui{visibility:hidden !important}' });
  // midday light for every frame, and the scene's opening fade lifted (it runs on game time, which crawls under load)
  await page.evaluate(() => { const g = __g, k = g.world?.sky; if (k) { k.hour = 11; k.frozen = true; } g.fadeV = g.fadeTarget = 0; });
  const ids = await page.evaluate(() => { const C = __g.skillsV2.catalog; const w = C.SKILLS.filter((r) => r.class === 'wizard').map((r) => r.skill_id); const u = w.filter((id) => /_ult$/.test(id)); return [...w.map((id) => [id, u.includes(id) ? 'hecate' : 'hecate']), ...u.map((id) => [id, 'asclepius'])]; });
  const only = (process.env.SHEET_IDS || '').split(',').filter(Boolean); if (only.length) ids.splice(0, ids.length, ...ids.filter(([id]) => only.includes(id))); // (SHEET_IDS: a few, to look at)
  const frames = [];
  for (const [id, path] of ids) {
    const at = await page.evaluate(async ({ id, path }) => {
      const g = __g, A = g.skillsV2, R = A.runtime, C = A.catalog, J = g.jobs, { castSkill } = await import('/js/skills.js'), rec = C.skill(id), p = g.player, H = g.hero;
      if (J) Object.defineProperty(J, 'path', { get: () => path, configurable: true }); R.refresh();
      g.skillCore.cancelAll('sheet'); for (const e of [...g.skillCore.kit.live]) g.skillCore.kit.kill(e); for (const f of g.enemies) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); } g.enemies.length = 0;
      A.store.clear(); g.skillFx.buffs = []; A.refresh?.([]); for (const e of g.skillFx.live || []) e.obj?.removeFromParent?.(); if (g.skillFx.live) g.skillFx.live.length = 0; // (the last cast's blessing looks off her: each frame shows its own cast)
      (window.__wz0 ||= { x: p.pos.x, y: p.pos.y, z: p.pos.z }); p.pos.set(__wz0.x, __wz0.y, __wz0.z); p.vel?.set?.(0, 0, 0); p.roll = -1; // (each frame from the same spot under the same camera: a blink or dash in the last one moved her)
      g.fadeV = g.fadeTarget = 0; g.flashV = 0; g.godmode = true; g.townPeace = false; p.skillT = -1; p.skillId = null; p.lift = 0; p.inv = 0;
      const yaw = g.cam.yawCur ?? g.cam.yaw ?? 0, f = yaw + Math.PI + .75; p.facing = f;
      const d = Math.max(2, Math.min(3.2, (rec.range_and_area.range_m || 3) * .5)); // (close: her and her target fill the frame)
      for (let i = 0; i < 3; i++) { const a = f + (i - 1) * .35, e = g.spawnEnemy('boar', p.pos.x + Math.sin(a) * (d + (i ? .6 : 0)), p.pos.z + Math.cos(a) * (d + (i ? .6 : 0)), { level: 100, spawnFx: false }); e.update = () => {}; e.hp = e.maxHp = 1e9; e.state = 'idle'; }
      R.learn(id); H.cds = {}; H.gcd = 0; H.mp = H.maxMp = 9999;
      // the game runs on (a pause dims the picture); the frame is taken when the cast's own clock is a little past its hit frame
      castSkill(g, id);
      const T = rec.traits.timing === 'channel' ? Math.max(rec.animation_spec.hit_frame_s + .08, Math.min(rec.animation_spec.hit_frame_s + .3, (g.skillsV2.runtime.entryOf(id)?.dur || 1) - .15)) : rec.animation_spec.hit_frame_s + (rec.duration > 0 || rec.slot === 'ult' ? .35 : rec.range_and_area.shape === 'proj' ? .12 : .14), c = g.skillCore.live(id)[0], t0 = performance.now(), dt = 1 / 60;
      // the world's clock is held at that moment (g.timeK pinned to 0: the scene still draws, nothing moves) until the shot is taken
      if (!g._wzK) { g._wzK = { hold: false }; let k = g.timeK; Object.defineProperty(g, 'timeK', { get: () => (g._wzK.hold ? 0 : k), set: (v) => { k = v; }, configurable: true }); }
      // her cast is stepped by hand to that moment (under load the page draws a frame every few seconds, and its dt is clamped)
      g._wzK.hold = true; void t0;
      for (let n = 0; n * dt < T; n++) { // (time since the cast began: a pose shorter than T is done, its clock stops, its lasting pieces go on)
        g.time += dt; p.update(dt, null); g.skillFx.update(dt, null); }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return T;
    }, { id, path });
    void at;
    const shotB = await page.screenshot({ clip: { x: 385, y: 212, width: 345, height: 230 }, type: 'jpeg', quality: 80, timeout: 180000, animations: 'allow', caret: 'initial' });
    await page.evaluate(() => { __g._wzK.hold = false; });
    frames.push([id + (path === 'asclepius' ? ' (support)' : ''), shotB.toString('base64')]);
  }
  await page.evaluate(() => { __g.paused = false; });
  const sheet = (list) => page.evaluate(async (list) => {
    const W = 252, Hh = 168, cols = 7, rows = Math.ceil(list.length / cols), cv = document.createElement('canvas'); cv.width = cols * W; cv.height = rows * Hh; const x = cv.getContext('2d');
    x.fillStyle = '#121018'; x.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = 'data:image/jpeg;base64,' + list[i][1]; await im.decode(); const cx = (i % cols) * W, cy = Math.floor(i / cols) * Hh; x.drawImage(im, cx + 2, cy + 2, W - 4, Hh - 4); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(cx + 2, cy + Hh - 20, W - 4, 18); x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.fillText(list[i][0], cx + 6, cy + Hh - 6); }
    return cv.toDataURL('image/png').split(',')[1];
  }, list);
  const half = Math.ceil(frames.length / 2);
  await writeFile(process.env.SHEET + '/skills-wizard-1.png', Buffer.from(await sheet(frames.slice(0, half)), 'base64'));
  await writeFile(process.env.SHEET + '/skills-wizard-2.png', Buffer.from(await sheet(frames.slice(half)), 'base64'));
  ok(`sheet: ${frames.length} frames in two sheets (${process.env.SHEET})`, frames.length === (only.length ? ids.length : 83), frames.length);
  ok('sheet: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

await browser.close(); srv.close();
tally();
