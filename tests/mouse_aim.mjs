// Roy 03.11: "skills too must aim toward the mouse, in the keyboard + mouse option" (js/mouseaim.js, skills.js castSkill,
// skillcore.js Cast.aim / aimPoint, skillstd.js, online/jobarms.js, jobt1.js). Real game in headless Chromium, the real mouse:
//   point    mouseAim(): the cursor's ground point at several screen places, with the camera turned and zoomed, projects back onto
//            the cursor; the foe under the cursor (not one merely near her) is the target
//   cast     a projectile skill flies along the cursor's way (a foe on the line is hit, one off it is not), a melee / cone blow
//            turns her to the cursor, a line skill and a ground skill (point) land where the cursor is, clamped to the skill's
//            range, a leap lands on the point
//   fallback the cursor over a window: she keeps her facing and the nearest foe is the target as before
//   schemes  Keyboard only and Controller: nothing aims at the cursor (mouseAim null), the cast is as it always was
//   mark     the aim mark shows with a skill key held (aim78: past MARK_HOLD), hides with the setting off
//   PORT=12000 node tests/mouse_aim.mjs   (a static server serving this folder on PORT)
import fs from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 12000);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { const m = String(e.stack || e); if (!/reading 'isReady'/.test(m)) { errors.push(m); console.log('PAGEERROR', m.slice(0, 300)); } });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await new Promise((r) => setTimeout(r, 1500));

// the page's helpers: everything below runs in the game's own page
await page.evaluate(async () => {
  const C = await import('./js/controls.js'), CAT = (await import('./js/skillcat.js')).CAT, M = await import('./js/mouseaim.js'), P = await import('./js/prefs.js');
  const g = __g, T = { C, CAT, M, P };
  window.T = T;
  g.godmode = true;
  T.clear = () => { for (const e of [...g.enemies]) { e.dead = true; e.hp = 0; } g.enemies = []; };
  T.foe = (x, z, hp = 9999) => { const e = g.spawnEnemy('skeleton', x, z, { level: 1, spawnFx: false }); e.hp = e.maxHp = hp; e.state = 'idle'; e.hidden = false; e.aggro = 0; e.update = () => {}; e.ai = () => {}; return e; }; // (stands still: it only takes what the skill deals)
  T.give = (id) => { const H = g.hero; if (!H.skills.includes(id)) H.skills.push(id); H.mp = H.maxMp = 9999; H.cds[id] = 0; H.gcd = 0; if ((H.level | 0) < 10) H.level = 10; // (Roy 05.11: the cast gate and the level-10 lock, skillrules.js)
  g.player.cancelAttack?.(); g.player.skillT = -1; g.player.roll = -1; g.player.atk = -1; };
  // the ground point the screen place (sx, sy) shows, on the plane at her height, found with the camera's own matrices (independent of mouseaim.js)
  T.groundOf = (sx, sy) => {
    const cam = g.R.camera, p = g.player.pos; cam.updateMatrixWorld(); const w = innerWidth, h = innerHeight;
    const o = cam.position.clone(), q = new cam.position.constructor(sx / w * 2 - 1, -(sy / h) * 2 + 1, .5).unproject(cam).sub(o).normalize();
    const t = (p.y - o.y) / q.y; return { x: o.x + q.x * t, z: o.z + q.z * t };
  };
  T.toScreen = (x, y, z) => { const cam = g.R.camera; cam.updateMatrixWorld(); const v = new cam.position.constructor(x, y, z).project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };
  // a screen place that shows the ground `d` metres from her toward world direction angle a
  T.place = (a, d) => { const p = g.player.pos; return T.toScreen(p.x + Math.sin(a) * d, p.y, p.z + Math.cos(a) * d); };
  T.angTo = (pt) => Math.atan2(pt.x - g.player.pos.x, pt.z - g.player.pos.z);
  T.wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  T.cast = (id) => { T.give(id); return import('./js/skills.js').then((S) => S.castSkill(g, id)); };
  T.stop = () => { g.skillCore.cancelAll?.('test'); g.player.skillT = -1; g.player.skillId = null; g.player.skillTick = null; if (g.player.anim) g.player.anim.skill = null; };
  C.setCtlMode('mouse', { store: false });
});
const gameWait = async (s) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((x) => __g.time >= x, t0 + s, { timeout: 600000, polling: 50 }); };
// a patch of open ground (no wall or building within 20 m), so no blow is stopped by the town's walls
const spot = await page.evaluate(() => {
  const g = __g, p = g.player, W = g.world, bl = (x, z) => { try { return W.realm?.blocked ? !!W.realm.blocked(x, z) : !!W.collide?.blocked?.(x, z, .05); } catch { return true; } };
  for (let r = 0; r < 600; r += 10) for (let a = 0; a < 6.28; a += .45) {
    const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r; let clear = W.ground(x, z) > .5;
    for (let i = 0; i < 16 && clear; i++) for (let d = 2; d <= 22 && clear; d += 2) if (bl(x + Math.sin(i / 16 * 6.28) * d, z + Math.cos(i / 16 * 6.28) * d) || W.ground(x + Math.sin(i / 16 * 6.28) * d, z + Math.cos(i / 16 * 6.28) * d) < .2) clear = false;
    if (clear) { p.pos.set(x, W.ground(x, z), z); p.snapGround?.(); g.snapCam?.(); return [Math.round(x), Math.round(z), r]; }
  }
  return null;
});
ok('setup: an open patch of ground found', !!spot, spot);
await gameWait(1.5); // (the chunks around the new spot stream in)
const mouseTo = async (x, y) => { await page.mouse.move(x, y); await page.mouse.move(x + 1, y + 1); await page.mouse.move(x, y); };
const raf = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// ------------------------------------------------------------------ point: the ground point under the cursor
{
  await page.evaluate(() => { T.clear(); __g.cam.yaw = 0; });
  const spots = [[640, 360], [900, 250], [300, 500], [640, 540], [1000, 420]];
  let worst = 0, bad = [];
  for (const [x, y] of spots) {
    await mouseTo(x, y);
    const r = await page.evaluate(() => { const am = __g.mouseAim(60), s = am && T.toScreen(am.pt.x, am.pt.y, am.pt.z); return am && { pt: am.pt, s, mx: innerWidth }; });
    const e = r ? Math.hypot(r.s.x - x, r.s.y - y) : 999; worst = Math.max(worst, e); if (!r || e > 1.5) bad.push([x, y]);
  }
  ok('point: the ground point under the cursor projects back onto it (5 places)', !bad.length, { worst: +worst.toFixed(2), bad });
  // another camera angle and zoom (the follow camera's yaw and zoom, what a player can change)
  await page.evaluate(() => { __g.cam.yaw = 1.1; __g.cam.yawCur = 1.1; __g.cam.zoom = .7; }); await raf(); await raf();
  bad = [];
  for (const [x, y] of spots) {
    await mouseTo(x, y);
    const r = await page.evaluate(() => { const am = __g.mouseAim(60), s = am && T.toScreen(am.pt.x, am.pt.y, am.pt.z); return am && { s }; });
    if (!r || Math.hypot(r.s.x - x, r.s.y - y) > 1.5) bad.push([x, y]);
  }
  ok('point: the same with the camera turned (yaw 1.1) and zoomed in', !bad.length, bad);
  const gd = await page.evaluate(() => { const am = __g.mouseAim(60), q = T.groundOf(1000, 420); return { a: am.pt, q }; });
  await mouseTo(1000, 420);
  const gd2 = await page.evaluate(() => { const am = __g.mouseAim(60), q = T.groundOf(1000, 420); return Math.hypot(am.pt.x - q.x, am.pt.z - q.z); });
  ok('point: equals an independent unproject through the camera', gd2 < .05, gd2);
  await page.evaluate(() => { __g.cam.yaw = 0; __g.cam.yawCur = 0; __g.cam.zoom = 1; }); await raf(); await raf();
}

// ------------------------------------------------------------------ the foe under the cursor, not the one nearest her
{
  const r = await page.evaluate(() => {
    T.clear(); const p = __g.player.pos;
    const near = T.foe(p.x + 2, p.z - 1.5); let far = null, s = null;
    for (let a = 0; a < 6.28 && !far; a += .5) { const q = T.toScreen(p.x + Math.sin(a) * 7, p.y, p.z + Math.cos(a) * 7); if (q.x > 250 && q.x < 1030 && q.y > 120 && q.y < 500) { far = T.foe(p.x + Math.sin(a) * 7, p.z + Math.cos(a) * 7); s = q; } }
    return { s, near: near.pos.x, far: far?.pos.x };
  });
  await raf(); await mouseTo(r.s.x, r.s.y);
  const t = await page.evaluate(() => { const am = __g.mouseAim(20), same = am?.foe === __g.enemies[1]; return { hasFoe: !!am?.foe, same }; });
  ok('foe: the cursor on a far monster picks it, not the nearer one', t.hasFoe && t.same, t);
  await mouseTo(640, 40);
  const t2 = await page.evaluate(() => { const am = __g.mouseAim(20); return { foe: !!am?.foe }; });
  ok('foe: the cursor on empty ground picks no monster (nothing auto-locked)', t2.foe === false, t2);
}

// ------------------------------------------------------------------ cast: a projectile flies the cursor's way
{
  // skill_002 (proj, range 16): a foe on the cursor's line takes it, one 90 degrees off does not; the nearest foe is NOT homed on
  for (const ang of [.9, -2.2]) {
    const out = await page.evaluate(async (ang) => {
      T.clear(); T.stop(); const g = __g, p = g.player; p.facing = 0;
      const on = T.foe(p.pos.x + Math.sin(ang) * 9, p.pos.z + Math.cos(ang) * 9), off = T.foe(p.pos.x + Math.sin(ang + 1.5) * 4, p.pos.z + Math.cos(ang + 1.5) * 4);
      window.__on = on; window.__off = off; return T.place(ang, 7);
    }, ang);
    await raf(); await mouseTo(out.x, out.y);
    const before = await page.evaluate(() => { const am = __g.mouseAim(16); return { f0: __g.player.facing, cursorA: T.angTo(am.pt), foe: !!am.foe }; });
    await page.evaluate(async () => { const ok = await T.cast('skill_002'); window.__castOk = ok; });
    const f1 = await page.evaluate(() => ({ f: __g.player.facing, ok: window.__castOk }));
    ok(`proj: she turns to the cursor at once (angle ${ang})`, f1.ok !== false && Math.abs(await page.evaluate((a) => T.wrap(__g.player.facing - T.angTo(__g.mouseAim(16).pt)), 0)) < .03, { facing: +f1.f.toFixed(3), cursor: +before.cursorA.toFixed(3) });
    await gameWait(1.6);
    const hp = await page.evaluate(() => ({ on: __on.hp < __on.maxHp, off: __off.hp < __off.maxHp }));
    ok(`proj: the foe on the cursor's line is hit, the one beside her is not (angle ${ang})`, hp.on && !hp.off, hp);
    await page.evaluate(() => T.stop());
  }
}

// ------------------------------------------------------------------ cast: a melee blow and a cone turn her and hit the cursor's side
{
  for (const id of ['skill_001', 'skill_021']) {
    const ang = 2.4;
    const out = await page.evaluate((ang) => { T.clear(); T.stop(); const p = __g.player; p.facing = 0; window.__on = T.foe(p.pos.x + Math.sin(ang) * 2.2, p.pos.z + Math.cos(ang) * 2.2); window.__off = T.foe(p.pos.x + Math.sin(ang + Math.PI) * 2.2, p.pos.z + Math.cos(ang + Math.PI) * 2.2); window.__off2 = T.foe(p.pos.x + 1.2, p.pos.z + 1.0); return T.place(ang, 3); }, ang);
    await raf(); await mouseTo(out.x, out.y);
    await page.evaluate(async (id) => { window.__castOk = await T.cast(id); }, id);
    const d = await page.evaluate(() => T.wrap(__g.player.facing - T.angTo(__g.mouseAim(8).pt)));
    ok(`cone: ${id} turns her to the cursor`, Math.abs(d) < .35, +d.toFixed(3)); // (a foe under / at the cursor turns her to its body, a little off the cursor's own point)
    await gameWait(1.2);
    const hp = await page.evaluate(() => ({ on: __on.hp < __on.maxHp, off: __off.hp < __off.maxHp }));
    ok(`cone: ${id} hits the foe at the cursor's side, not the one behind her`, hp.on && !hp.off, hp);
    await page.evaluate(() => T.stop());
  }
}

// ------------------------------------------------------------------ cast: a line skill goes along the cursor's way
{
  const ang = -1.2;
  const out = await page.evaluate((ang) => { T.clear(); T.stop(); const p = __g.player; p.facing = 0; window.__on = T.foe(p.pos.x + Math.sin(ang) * 6, p.pos.z + Math.cos(ang) * 6); window.__off = T.foe(p.pos.x + Math.sin(ang + 2.4) * 6, p.pos.z + Math.cos(ang + 2.4) * 6); return T.place(ang, 8); }, ang);
  await raf(); await mouseTo(out.x, out.y);
  await page.evaluate(async () => { window.__castOk = await T.cast('skill_013'); });
  await gameWait(1.6);
  const hp = await page.evaluate(() => ({ on: __on.hp < __on.maxHp, off: __off.hp < __off.maxHp, ok: window.__castOk }));
  ok('line: skill_013 strikes along the cursor\'s way only', hp.on && !hp.off, hp);
  await page.evaluate(() => T.stop());
}

// ------------------------------------------------------------------ cast: ground skills land at the cursor, within range
{
  const ids = (await page.evaluate(() => Object.values(T.CAT).filter((e) => e.tgt === 'point' && e.ready).map((e) => e.id).slice(0, 8)));
  let done = 0; const bad = [];
  for (const id of ids) {
    for (const [d, label] of [[5, 'inside'], [40, 'beyond']]) {
      const ang = .7 + done * .35;
      const out = d < 10 ? await page.evaluate(([ang, d]) => { T.clear(); T.stop(); __g.player.facing = 0; return T.place(ang, d); }, [ang, d]) : (await page.evaluate(() => { T.clear(); T.stop(); __g.player.facing = 0; }), { x: 300 + done * 90, y: 25 });
      await raf(); await mouseTo(out.x, out.y);
      const r = await page.evaluate(async (id) => {
        const g = __g, p = g.player, am = g.mouseAim(30); if (!am) return null;
        const ok = await T.cast(id); const c = g.skillCore.live(id)[0]; const pt = c?.point || null, range = T.CAT[id].range;
        const dist = pt ? Math.hypot(pt.x - p.pos.x, pt.z - p.pos.z) : -1;
        return { ok, hasCast: !!c, dist, range, dAng: pt ? T.wrap(Math.atan2(pt.x - p.pos.x, pt.z - p.pos.z) - T.angTo(am.pt)) : 9, cur: am.dist };
      }, id);
      if (!r || !r.hasCast) { bad.push([id, label, 'no cast', r]); continue; }
      const want = Math.min(r.range, r.cur);
      if (Math.abs(r.dAng) > .06 || Math.abs(r.dist - want) > 1.2 || r.dist > r.range + .01) bad.push([id, label, r, +want.toFixed(2)]);
      await page.evaluate(() => T.stop());
    }
    done++;
  }
  ok(`ground: ${ids.length} point skills land on the cursor's point (inside range) or at their range toward it (beyond)`, !bad.length && ids.length > 4, bad.slice(0, 3));
}

// ------------------------------------------------------------------ cast: a leap lands on the point (within its move)
{
  const out = await page.evaluate(() => { T.clear(); T.stop(); __g.player.facing = 0; return T.place(-.8, 4); });
  await raf(); await mouseTo(out.x, out.y);
  const r = await page.evaluate(async () => {
    const g = __g, p = g.player, am = g.mouseAim(30); await T.cast('skill_011'); const c = g.skillCore.live('skill_011')[0];
    return c?.point ? { d: Math.hypot(c.point.x - am.pt.x, c.point.z - am.pt.z), move: T.CAT.skill_011.move, cur: am.dist } : null;
  });
  ok('leap: skill_011 aims its landing at the cursor point', !!r && r.d < 1.0, r);
  await page.evaluate(() => T.stop());
}

// ------------------------------------------------------------------ the cursor over a window: no aim, facing kept
{
  const out = await page.evaluate(() => { T.clear(); T.stop(); const p = __g.player; p.facing = 1.0; return T.place(-2, 6); });
  await raf(); await mouseTo(out.x, out.y);
  const before = await page.evaluate(() => !!__g.mouseAim(10));
  await page.evaluate(([x, y]) => { const d = document.createElement('div'); d.id = 'testwin'; d.className = 'win'; d.style.cssText = `position:fixed;left:${x - 60}px;top:${y - 60}px;width:120px;height:120px;z-index:99999;background:#222`; document.body.appendChild(d); }, [out.x, out.y]);
  const r = await page.evaluate(async () => { const am = __g.mouseAim(10); __g.player.facing = 1.0; await T.cast('skill_002'); return { am: am === null, f: __g.player.facing }; }); // (aim78: facing set again here: standing, she had turned to the cursor before the window came)
  ok('window: the cursor over a window gives no aim (mouseAim null) while over the canvas it did', before && r.am, { before, r });
  ok('window: the cast keeps her facing (no turn to the cursor)', Math.abs(r.f - 1.0) < .01, r.f);
  await page.evaluate(() => { document.getElementById('testwin').remove(); T.stop(); });
}

// ------------------------------------------------------------------ the other schemes are unchanged
for (const mode of ['keyboard', 'pad']) {
  const out = await page.evaluate((mode) => { T.clear(); T.stop(); T.C.setCtlMode(mode, { store: false }); __g.player.facing = 1.0; return T.place(-2, 6); }, mode);
  await raf(); await mouseTo(out.x, out.y);
  const r = await page.evaluate(async () => { const am = __g.mouseAim(10); await T.cast('skill_002'); return { am: am === null, f: __g.player.facing, live: __g.skillCore.live('skill_002')[0]?.aim ?? null }; });
  ok(`scheme ${mode}: no cursor aim, the cast keeps her facing`, r.am && Math.abs(r.f - 1.0) < .01 && r.live === null, r);
  await page.evaluate(() => { T.stop(); T.C.setCtlMode('mouse', { store: false }); });
}
{
  // the old auto-target (nearest foe) still works outside the mouse scheme: keyboard mode turns her to the nearest foe
  const r = await page.evaluate(async () => {
    T.clear(); T.stop(); T.C.setCtlMode('keyboard', { store: false }); const p = __g.player; p.facing = 0; const f = T.foe(p.pos.x - 3, p.pos.z + 2);
    await T.cast('skill_002'); const a = T.wrap(p.facing - Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z)); T.stop(); T.C.setCtlMode('mouse', { store: false }); return a;
  });
  ok('scheme keyboard: the nearest foe is still auto-targeted', Math.abs(r) < .02, r);
}

// ------------------------------------------------------------------ the mouse scheme, cursor in the window's corner: range respected
{
  const out = await page.evaluate(() => { T.clear(); T.stop(); __g.player.facing = 0; return { x: 4, y: 4 }; });
  await mouseTo(out.x, out.y);
  const r = await page.evaluate(async () => { const g = __g, am = g.mouseAim(30); await T.cast('skill_016'); const c = g.skillCore.live('skill_016')[0]; const p = g.player.pos; return { am: !!am, d: c?.point ? Math.hypot(c.point.x - p.x, c.point.z - p.z) : -1, range: T.CAT.skill_016.range }; });
  ok('range: a cursor far away (window corner) puts a ground skill at its range, never past', r.am && r.d > 0 && r.d <= r.range + .01, r);
  await page.evaluate(() => T.stop());
}

// ------------------------------------------------------------------ the aim mark
{
  const out = await page.evaluate(() => { T.clear(); T.stop(); T.C.setCtlMode('mouse', { store: false }); return T.place(.5, 5); });
  await raf(); await mouseTo(out.x, out.y);
  const idle = await page.evaluate(async () => { await new Promise((r) => requestAnimationFrame(r)); return __g.scene.getObjectByName('aimMark')?.visible; });
  ok('mark: hidden with nothing held (a melee weapon, no skill key)', idle === false || idle === undefined, idle);
  const held = await page.evaluate(async () => {
    const g = __g, H = g.hero; T.give('skill_002'); H.slots[0] = 'skill_002';
    const code = (await import('./js/keys.js')).keys.keyOf('skill0'); window.__code = code; (await import('./js/input.js')).input.keys.add(code);
    const t0 = g.time; await new Promise((r) => { const f = () => (g.time - t0 > .45 ? requestAnimationFrame(() => requestAnimationFrame(r)) : requestAnimationFrame(f)); f(); }); /* (aim78: a key held past MARK_HOLD) */ const m = g.scene.getObjectByName('aimMark'); const I = await import('./js/input.js'); return { vis: m?.visible, pos: m && [m.position.x, m.position.z], code, held: [...I.input.keys], slot0: H.slots[0], am: !!g.mouseAim(16), pref: T.P.pref('aimHint'), mode: T.C.ctlMode(), state: g.state };
  });
  ok('mark: visible with a skill key held, at the aim point', held.vis === true, held);
  const hidden = await page.evaluate(async () => { T.P.setPref('aimHint', false); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); return __g.scene.getObjectByName('aimMark')?.visible; });
  ok('mark: hidden by the setting (Aim mark off)', hidden === false, hidden);
  await page.evaluate(async () => { T.P.setPref('aimHint', true); (await import('./js/input.js')).input.keys.delete(window.__code); });
}

ok('no page errors', errors.length === 0, errors.slice(0, 2).map((e) => e.slice(0, 200)));
console.log(`MOUSE_AIM: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
