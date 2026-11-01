// The guard (Roy 31.10: "if you press the right button (defence), the character should look like she's really defending herself;
// now the sword's movement is almost invisible"): models.js GUARD_POSE, entities.js / fx.js block feedback. In the real game
// (online dev start, so the job weapons are there too), headless Chromium:
//   1. every weapon kind (sword and axe with and without a shield, great sword, great axe, spear, scythe, a pair of swords and of
//      axes, dagger, bow, great bow, bow with no arrows, wand, staff, empty hands): a bare rig stepped at 60 fps, idle in a fight
//      vs guarding. The weapon's point (the right hand, empty-handed) moves a clearly visible amount: more than GUARD_TIP metres
//      in her own frame and more than GUARD_PX pixels on a 1920x1080 screen from the game camera (~29 m, 56 degrees); a shield,
//      when worn, comes up by more than 0.25 m; she sinks into her knees (hips > 10 cm below standing)
//   2. easing: two thirds of the way there in 0.1 s, all but 15% by 0.16 s (no snap: never all the way in the first frame);
//      let go, back to within 25% of the idle hold by 0.45 s
//   3. walking while guarding (sword and shield, spear, pair): the legs keep their stride, the weapon stays up in the guard
//   4. the player in the game: holding the guard (input.blockHeld) raises it; a blow from the front on it is 'blocked' and fires
//      the feedback (g.guardFx, a ward flash (cfx.wardN), the recoil: anim.guardHit, the guard hand knocked back toward her);
//      a blow from behind is not blocked and fires none of it; an online avatar shows the guard from the broadcast flag
//   node tests/guard_pose.mjs        (PORT default 9781; SHOTS=<dir>: idle | guard close-ups of every kind there)
// Prints one line per check and "GUARD POSE: n passed, m failed"; exits 1 on any failure.
import fs from 'node:fs';
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9781), SHOTS = process.env.SHOTS || '';
const GUARD_TIP = .45, GUARD_PX = 14;
const srv = await serve(ROOT, PORT), browser = await browserUp();
let code = 0;
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 120, label: 'guard' });
  await quiet(page);
  // ---- 1-3: bare rigs
  const R = await page.evaluate(async ([GUARD_TIP]) => {
    const T = await import('/js/three.module.min.js'), M = await import('/js/models.js'), W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), A = __g.jobArms;
    const all = Object.keys(W.WEAPONS), of = (c) => all.filter((id) => C.catOf(id) === c);
    const named = (k) => { const x = A.NAMED.filter((n) => n.cat === k && !n.reward).sort((a, b) => a.lvl - b.lvl)[0]; return 'sa_' + x.id + '@40'; };
    const shield = Object.keys(W.GEAR).find((id) => W.GEAR[id].slot === 'shield' && /sparta/.test(id)) || 'shield_crescent';
    const KINDS = [
      ['sword + shield', of('sword1').find((x) => /village_blade/.test(x)) || of('sword1')[0], shield], ['sword', of('sword1')[0], null],
      ['axe + shield', of('axe1')[0], shield], ['axe', of('axe1')[0], null], ['great sword', of('sword2')[0], null], ['great axe', of('axe2')[0], null],
      ['spear', of('spear2').find((x) => /village_spear/.test(x)) || of('spear2')[0], null], ['scythe', all.find((x) => /scythe/.test(x) && C.catOf(x) === 'spear2'), null],
      ['dual swords', of('dualSword')[0], null], ['dual axes', of('dualAxe')[0], null],
      ['dagger', named('dagger'), named('charm')], ['bow', named('bow'), named('arrows')], ['great bow', named('greatbow'), named('arrows')],
      ['bow, no arrows', named('bow'), null, 'bowmelee'], ['wand', named('wand'), named('focus')], ['staff', named('staff'), null], ['empty hands', null, null, 'blade'],
    ].filter((k) => k[0] === 'empty hands' || k[1]);
    // the game camera: 29 m from her, 56 degrees down, the game's lens, a 1920x1080 frame
    const cam = new T.PerspectiveCamera(__g.R.camera.fov, 16 / 9, .1, 200), pitch = .98, yaw = Math.PI / 4, D = 29;
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * D, .9 + Math.sin(pitch) * D, Math.cos(yaw) * Math.cos(pitch) * D); cam.lookAt(0, .9, 0); cam.updateMatrixWorld(true);
    const px = (a, b) => { const p = a.clone().project(cam), q = b.clone().project(cam); return Math.hypot((p.x - q.x) * 960, (p.y - q.y) * 540); };
    const rnd = Math.random; let seed = 11; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out = [];
    for (const [name, id, off, sty] of KINDS) {
      if (id) C.resolve(id); if (off) C.resolve(off);
      const style = sty || W.WEAPONS[id]?.style || 'blade';
      const r = M.makeV(); __g.scene.add(r.root); r.root.position.set(0, 0, 0); r.root.rotation.y = .7; // (3/4 to that camera)
      if (id) M.equipWeapon(r, W.makeWeapon(id), style); else M.equipWeapon(r, {}, 'blade');
      M.equipGear(r, 'shield', off ? W.makeGearModel(off) : null);
      const st = { moving: false, style, calm: false, ground: () => 0, attackT: -1, combo: 0, block: false, feet: null };
      const dt = 1 / 60, step = (n) => { for (let i = 0; i < n; i++) M.animateRig(r, dt, st); r.root.updateMatrixWorld(true); };
      const tipW = () => { const Wp = r.weaponR; return Wp ? Wp.localToWorld(new T.Vector3(0, 0, Wp.userData.tip || 1)) : r.handR.getWorldPosition(new T.Vector3()); };
      const loc = (v) => r.root.worldToLocal(v.clone());
      const shW = () => (r.shield && r.shield.visible !== false && r.shield !== r.shieldBack ? r.shield.getWorldPosition(new T.Vector3()) : null);
      step(90); const t0 = tipW(), s0 = shW(), hip0 = r.hip.position.y;
      st.block = true; step(6); const t4 = tipW(); step(4); const t10 = tipW(); step(80); const t1 = tipW(), s1 = shW(), hip1 = r.hip.position.y;
      const first = (() => { st.block = false; step(60); st.block = true; M.animateRig(r, dt, st); r.root.updateMatrixWorld(true); return tipW(); })(); step(80);
      st.block = false; step(27); const tOut = tipW(); step(60);
      // walking while guarding: legs stride, the weapon stays up
      st.moving = true; st.speed = .5; st.block = false; step(60); const tw0 = tipW();
      st.block = true; step(40); let legMin = 9, legMax = -9, tipDev = 0; const tw1 = loc(tipW());
      for (let i = 0; i < 60; i++) { step(1); const lx = r.legL.rotation.x; legMin = Math.min(legMin, lx); legMax = Math.max(legMax, lx); tipDev = Math.max(tipDev, loc(tipW()).distanceTo(tw1)); }
      const total = t1.distanceTo(t0);
      out.push({ name, style, total: +total.toFixed(2), px: Math.round(px(t0, t1)), shieldUp: s0 && s1 ? +(s1.y - s0.y).toFixed(2) : null, crouch: +(hip0 - hip1).toFixed(3), low: +(.9 - hip1).toFixed(3),
        at4: +(t4.distanceTo(t1) / total).toFixed(2), at10: +(t10.distanceTo(t1) / total).toFixed(2), firstFrame: +(first.distanceTo(t1) / total).toFixed(2), out: +(tOut.distanceTo(t0) / total).toFixed(2),
        walkLeg: +(legMax - legMin).toFixed(2), walkTip: +loc(tw0).distanceTo(tw1).toFixed(2), walkDev: +tipDev.toFixed(2), tip: loc(t1).toArray().map((x) => +x.toFixed(2)) });
      __g.scene.remove(r.root);
    }
    Math.random = rnd;
    return out;
  }, [GUARD_TIP]);
  for (const k of R) {
    ok(`${k.name} (${k.style}): the weapon moves clearly into the guard`, k.total > GUARD_TIP && k.px > GUARD_PX, `point moved ${k.total} m, ${k.px} px at 1920x1080 from the game camera`);
    if (k.shieldUp !== null) ok(`${k.name}: the shield comes up`, k.shieldUp > .25, `+${k.shieldUp} m`);
    ok(`${k.name}: she sinks into her knees`, k.low > .1, `hips ${k.low} m below standing (${k.crouch} m below her idle hold)`);
    ok(`${k.name}: eases in quickly (2/3 by 0.1 s, 85% by 0.16 s), not in one frame`, k.at4 < .34 && k.at10 < .15 && k.firstFrame > .2, `left at 0.1 s ${k.at4}, at 0.16 s ${k.at10}, after the first frame ${k.firstFrame}`);
    ok(`${k.name}: eases back out on release`, k.out < .25, `left of the way back at 0.45 s: ${k.out}`);
  }
  for (const k of R.filter((x) => ['sword + shield', 'spear', 'dual swords', 'bow'].includes(x.name)))
    ok(`${k.name}: walking in the guard, the legs keep their stride and the weapon stays up`, k.walkLeg > .3 && k.walkTip > GUARD_TIP * .8 && k.walkDev < .2, `leg swing ${k.walkLeg} rad, point from the walking hold ${k.walkTip} m, sway ${k.walkDev} m`);

  // ---- 4: the player in the game (sword and shield)
  const F = await page.evaluate(async () => {
    const g = __g, C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), I = (await import('/js/input.js')).input, T = await import('/js/three.module.min.js');
    const H = g.hero, p = g.player, shield = Object.keys(W.GEAR).find((id) => W.GEAR[id].slot === 'shield' && /sparta/.test(id)) || 'shield_crescent'; H.noLocks = true;
    const sw = Object.keys(W.WEAPONS).find((x) => C.catOf(x) === 'sword1'); C.resolve(sw);
    if (!H.weapons.includes(sw)) H.weapons.push(sw); H.wear(null, 'shield'); p.equip(sw); if (!H.gearOwned.includes(shield)) H.gearOwned.push(shield); H.wear(shield); p.wearGear();
    // out of town (no guard in a town's peace, main.js): open, dry, flat ground (as tests/runpose.mjs)
    const P0 = p.pos, Hg = (x, z) => g.world.ground(x, z); let spot = null;
    for (let r = 150; r < 1200 && !spot; r += 8) for (let a = 0; a < 6.28; a += .3) {
      const x = P0.x + Math.sin(a) * r, z = P0.z + Math.cos(a) * r; if (g.townAt?.(x, z) || Hg(x, z) < .5) continue;
      let flat = true; for (let k = 0; k < 16 && flat; k++) for (const d of [8, 16, 24]) { const hx = x + Math.sin(k * .39) * d, hz = z + Math.cos(k * .39) * d; if (Hg(hx, hz) < .5 || g.townAt?.(hx, hz) || Math.abs(Hg(hx, hz) - Hg(x, z)) > d * .06) flat = false; }
      if (flat) { spot = [x, z]; break; }
    }
    if (spot) await g.teleport(...spot);
    setInterval(() => { for (const e of g.enemies) if (!e.dead) { e.dead = true; e.rig?.root?.removeFromParent(); } }, 200);
    g.inCombat = () => true; g.godmode = false; p.inv = 0; p.hurtUntil = -1;
    const wait = (s) => new Promise((res) => { const t0 = g.time; const f = () => (g.time - t0 >= s ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const handZ = () => { p.rig.root.updateMatrixWorld(true); return p.rig.root.worldToLocal(p.rig.handR.getWorldPosition(new T.Vector3())).z; };
    const tipY = () => { const Wp = p.rig.weaponR; p.rig.root.updateMatrixWorld(true); return Wp.localToWorld(new T.Vector3(0, 0, Wp.userData.tip || 1)).y - p.pos.y; };
    await wait(1); const y0 = tipY(), peace = g.townPeace;
    I.blockHeld = true; await wait(.5); const up = p.block, y1 = tipY(), z1 = handZ();
    const n0 = g.guardFx || 0, w0 = g.cfx.wardN || 0, hp0 = p.hp;
    const front = p.pos.clone().add(new T.Vector3(Math.sin(p.facing) * 2, 0, Math.cos(p.facing) * 2));
    const r1 = p.damage(30, front, {}); const hit = p.guardHit, n1 = g.guardFx || 0, w1 = g.cfx.wardN || 0;
    let zMin = z1, jolt = 0; for (let i = 0; i < 12; i++) { await wait(1 / 60); zMin = Math.min(zMin, handZ()); jolt = Math.max(jolt, p.anim.guardHit || 0); }
    await wait(.6); const settled = p.guardHit;
    p.hurtUntil = -1; p.inv = 0;
    const back = p.pos.clone().add(new T.Vector3(-Math.sin(p.facing) * 2, 0, -Math.cos(p.facing) * 2));
    const r2 = p.damage(5, back, {}); const n2 = g.guardFx || 0;
    I.blockHeld = false; await wait(.6); const y2 = tipY();
    p.hp = p.maxHp; g.godmode = true;
    return { peace, up, y0: +y0.toFixed(2), y1: +y1.toFixed(2), y2: +y2.toFixed(2), r1, r2, fx: n1 - n0, ward: w1 - w0, fxBack: n2 - n1, hit, jolt: +jolt.toFixed(2), knock: +(z1 - zMin).toFixed(3), settled: +settled.toFixed(2), took: +(hp0 - p.hp).toFixed(1) };
  });
  ok('in the game: holding the guard raises the sword (sword and shield)', F.up && F.y1 - F.y0 > .35, `point ${F.y0} -> ${F.y1} m over her feet (town peace ${F.peace})`);
  ok('a blow from the front on the guard is blocked and fires the feedback (sparks and clang, ward flash, recoil)', F.r1 === 'blocked' && F.fx === 1 && F.ward === 1 && F.hit === 1 && F.jolt > .5, JSON.stringify({ r: F.r1, fx: F.fx, ward: F.ward, hit: F.hit, jolt: F.jolt }));
  ok('the recoil knocks the guard hand back toward her, then settles', F.knock > .04 && F.settled === 0, `hand back ${F.knock} m, guardHit after 0.6 s ${F.settled}`);
  ok('a blow from behind is not blocked and fires no guard feedback', F.r2 !== 'blocked' && F.fxBack === 0, JSON.stringify({ r: F.r2, fx: F.fxBack }));
  ok('letting go lowers the guard again', F.y2 < F.y1 - .3, `point ${F.y1} -> ${F.y2} m`);
  // an online avatar (online/avatars.js: A.block from the broadcast flag, the same animateRig) takes the same guard
  const AV = await page.evaluate(async () => {
    const M = await import('/js/models.js'), W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), T = await import('/js/three.module.min.js');
    const sp = Object.keys(W.WEAPONS).find((x) => C.catOf(x) === 'spear2'); C.resolve(sp);
    const r = M.makeV(); M.equipWeapon(r, W.makeWeapon(sp), 'polearm'); r.style = 'polearm';
    const A = { moving: false, run: false, speed: 1, style: 'polearm', feet: {}, calm: false };
    const tip = () => { r.root.updateMatrixWorld(true); return r.weaponR.localToWorld(new T.Vector3(0, 0, r.weaponR.userData.tip || 1)); };
    for (let i = 0; i < 60; i++) M.animateRig(r, 1 / 60, A); const a = tip();
    A.block = true; A.speed = .5; for (let i = 0; i < 60; i++) M.animateRig(r, 1 / 60, A); const b = tip();
    const rt = await import('/js/online/realtime.js').catch(() => null);
    return { moved: +a.distanceTo(b).toFixed(2), sent: !!rt };
  });
  ok('an online avatar shows the guard from the broadcast block flag', AV.moved > GUARD_TIP, `spear point moved ${AV.moved} m`);
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.evaluate(() => { __g.cam.pitch = .35; __g.cam.zoom = .3; });
    await sleep(800); fs.writeFileSync(`${SHOTS}/test-player-guard.png`, await page.screenshot());
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) { console.log('FAIL  crashed', e.stack || e); code = 1; }
const { pass, fail } = tally();
console.log(`GUARD POSE: ${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail || code ? 1 : 0);
