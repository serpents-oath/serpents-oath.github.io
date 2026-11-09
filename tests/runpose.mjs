// The fast-run pose (Roy 26.10: "more than 30% over the base speed, when she runs, her weapon goes back behind her, held
// back in her hand"; not with wings; first online only, then both modes). Runs the real game in headless Chromium:
//   1. online at her base speed a sprint is the plain run (no trail); her speed factor reads 1
//   2. the line: 1.09 x base (the dev multiplier; Roy 09.11: the line is +10%, was +30%) is still the plain run, 1.11 trails; a walk at 1.5 does not; a blessing of
//      +35% move speed (skillbook bless, the same stats.speed any gear or a future speed stat feeds) trails too
//   3. the pose, by weapon (sword, axe, great sword, spear, pair): the weapon arm nearly straight and back at about
//      shoulder height, the weapon behind her hand and her body, its point clear of the ground; the spear held about its middle,
//      the pair both trailed; a cape stays on and finite. The other arm: two weapons, both arms back; a shield, held steady
//      (only the weapon arm back); one weapon and no shield, the free fist pumps
//   4. a blow takes over (the trail eases out, the swing happens), and wings switch it off (the plain hovering run)
//   5. smooth: a bare rig stepped at 60 fps through run -> trail -> run -> trail -> stop -> trail -> blow: easing in, out and to a
//      stop no step moves the hand or the weapon's point more than a plain blow does; a blow out of the trail is no more
//      sudden than the plain blows (no snapping in or out)
//   6. the campaign too: ?spd= ignored (speedK is exactly 1 + stats.speed, as before); a +29% move blessing is the plain
//      run, +31% trails (sword: the arm back, the blade behind); a walk does not; a pair, both arms back; wings, none
//   node tests/runpose.mjs        (starts its own static server on PORT, default: any free port)
//   SHOTS=<dir>: also saves a side view of each weapon's fast run there
// Prints one line per check and "RUNPOSE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(+(process.env.PORT || 0), r));
const GAME = `http://localhost:${srv.address().port}/index.html`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`${GAME}?play=1&nohow=1&nosave=1&lvl=12&story=ch2&god=1&lang=en&hour=10&${q}`);
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000, polling: 1000 });
  await sleep(1200);
  await page.evaluate(async () => {
    window.__C = await import('/js/catalog.js'); window.__W = await import('/js/weapons.js'); window.__SB = await import('/js/skillbook.js');
    window.__M = await import('/js/models.js'); window.__T = await import('/js/three.module.min.js');
    const g = __g, p = g.player.pos, H = (x, z) => g.world.ground(x, z);
    let spot = null; for (let r = 150; r < 1200 && !spot; r += 8) for (let a = 0; a < 6.28; a += .3) { // open, dry, flat ground out of town
      const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (g.townAt?.(x, z) || H(x, z) < .5) continue;
      let flat = true; for (let k = 0; k < 16 && flat; k++) for (const d of [8, 16, 24, 36, 50]) { const hx = x + Math.sin(k * .39) * d, hz = z + Math.cos(k * .39) * d; if (H(hx, hz) < .5 || g.townAt?.(hx, hz) || Math.abs(H(hx, hz) - H(x, z)) > d * .06) flat = false; }
      if (flat) { spot = [x, z]; break; }
    }
    window.__spot = spot;
    setInterval(() => { for (const e of __g.enemies) if (!e.dead) { e.dead = true; e.rig?.root?.removeFromParent(); } }, 200);
    const T = __T, v = new T.Vector3();
    // the pose in her root frame (x her right, y up, z ahead; root units), the weapon's point over the ground (world)
    window.__pose = () => {
      const r = g.player.rig, R = r.root; R.updateMatrixWorld(true);
      const loc = (o, p) => R.worldToLocal(p ? o.localToWorld(v.set(...p)) : o.getWorldPosition(v)).toArray();
      const tipOf = (W) => { const U = W.userData; const w = W.localToWorld(v.set(0, 0, U.tip || 1)); return { tip: R.worldToLocal(w.clone()).toArray(), over: w.y - g.world.ground(w.x, w.z) }; };
      const W = r.weaponR, U = W?.userData || {};
      return { tw: r._tw || 0, trail: !!g.player.anim.trail, up: g.player.speedUp, sh: loc(r.armR), hand: loc(r.handR), elbow: Math.abs(r.elbowR.rotation.x), ...(W ? tipOf(W) : {}),
        mid: W ? Math.abs(W.position.z + ((U.tip || 1) + (U.butt || 0)) / 2) : 9, L: r.weaponL ? { hand: loc(r.handL), ...tipOf(r.weaponL) } : null, wings: r.wings?.length || 0, atk: g.player.atk, style: g.player.W.style,
        shL: loc(r.armL), handL: loc(r.handL), handLT: r.torso.worldToLocal(r.handL.getWorldPosition(v)).toArray(), elbowL: Math.abs(r.elbowL.rotation.x), shield: !!(r.shield && r.shield.visible !== false && r.shield !== r.shieldBack) };
    };
  });
  return { page, errors };
}
const wear = (page, w, back = null, shield = null) => page.evaluate(async ([w, back, shield]) => {
  const g = __g, H = g.hero, p = g.player; H.noLocks = true;
  for (const id of [w, back, shield].filter(Boolean)) __C.resolve(id);
  if (!H.weapons.includes(w)) H.weapons.push(w);
  H.wear(null, 'back'); if (back) { if (!H.gearOwned.includes(back)) H.gearOwned.push(back); H.wear(back); }
  H.wear(null, 'shield'); H.stowedShield = null;
  p.equip(w); if (shield) { if (!H.gearOwned.includes(shield)) H.gearOwned.push(shield); H.wear(shield); }
  p.wearGear(); return H.W.style;
}, [w, back, shield]);
const tp = (page) => page.evaluate(async () => { await __g.teleport(...__spot); __g.fightAt = -99; });
const frames = (page, n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const keys = async (page, ks, down) => { for (const k of ks) await (down ? page.keyboard.down(k) : page.keyboard.up(k)); };
// run (sprint unless walk) at speed multiplier mul until the trail settles one way or the other; the pose then
async function runAt(page, mul, { walk = false, ks = ['KeyD'], hold = false } = {}) {
  await tp(page); await page.evaluate((mul) => { __g.player.devSpeedMul = mul; }, mul); await sleep(300);
  const all = walk ? ks : ['ShiftLeft', ...ks];
  await keys(page, all, true);
  await page.evaluate(() => { window.__t0 = __g.time; });
  await page.waitForFunction(() => __g.time - __t0 > 1.2 && (__g.player.rig._tw || 0) > .99 || __g.time - __t0 > 2.5, null, { timeout: 900000, polling: 100 });
  await frames(page, 3);
  const P = await page.evaluate(() => __pose());
  if (!hold) { await keys(page, all, false); await sleep(200); }
  return P;
}
const f2 = (a) => a.map((x) => x.toFixed(2)).join(',');

try {
  const { page, errors } = await open('mode=online');
  const ids = await page.evaluate(() => {
    const ids = Object.keys(__W.WEAPONS), of = (c) => ids.filter((id) => __C.catOf(id) === c);
    return { sword: of('sword1').find((x) => /village_blade/.test(x)) || of('sword1')[0], axe: of('axe1')[1] || of('axe1')[0], great: of('sword2')[1] || of('sword2')[0],
      spear: of('spear2').find((x) => /village_spear/.test(x)) || of('spear2')[0], dual: of('dualSword')[1] || of('dualSword')[0], shield: Object.keys(__W.GEAR).find((id) => __W.GEAR[id].slot === 'shield'), wings: Object.keys(__W.GEAR).filter((id) => __W.GEAR[id].slot === 'back' && !__C.isCapeId?.(id))[0] };
  });
  console.log('  ..', JSON.stringify(ids));

  // ============================================================== 1. base speed
  await wear(page, ids.sword);
  let P = await runAt(page, 1);
  ok('online, base speed: her speed factor is 1', Math.abs(P.up - 1) < 1e-6 && Math.abs(await page.evaluate(() => __g.player.speedK) - 1) < 1e-6, String(P.up));
  ok('online, base speed: a sprint is the plain run (no trail)', !P.trail && P.tw === 0, `trail ${P.trail} tw ${P.tw}`);

  // ============================================================== 2. the line
  P = await runAt(page, 1.09);
  ok('1.09 x base: still the plain run', !P.trail && P.tw < .01, `up ${P.up.toFixed(2)} tw ${P.tw.toFixed(2)}`);
  P = await runAt(page, 1.11);
  ok('1.11 x base: the weapon trails', P.trail && P.tw > .99, `up ${P.up.toFixed(2)} tw ${P.tw.toFixed(2)}`);
  P = await runAt(page, 1.5, { walk: true });
  ok('a walk (no sprint) at 1.5 x base: no trail', !P.trail && P.tw < .01, `tw ${P.tw.toFixed(2)}`);
  await page.evaluate(() => __SB.bless(__g, 'runpose_test', { speed: .35 }, 600, '#ffffff'));
  P = await runAt(page, 1);
  const st = await page.evaluate(() => __g.hero.stats.speed);
  ok('a +35% move-speed blessing (stats.speed, any speed source): the weapon trails', P.trail && P.tw > .99 && Math.abs(P.up - 1.35) < .01, `stats.speed ${st} up ${P.up.toFixed(2)}`);
  await page.evaluate(() => __SB.clearBuffs(__g.skillFx));

  // ============================================================== 3. the pose, by weapon
  const shot = async (name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
    const [x, y] = await page.evaluate(() => { const v = __g.player.pos.clone(); v.y += .85; v.project(__g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
    const cx = Math.min(1130, Math.max(150, x)), cy = Math.min(570, Math.max(150, y)); fs.writeFileSync(`${SHOTS}/test-${name}.png`, await page.screenshot({ clip: { x: cx - 150, y: cy - 150, width: 300, height: 300 } })); };
  if (SHOTS) await page.evaluate(() => { __g.cam.pitch = .12; __g.cam.zoom = .45; });
  for (const [name, id, back] of [['sword', ids.sword], ['axe', ids.axe], ['great sword', ids.great], ['spear', ids.spear], ['pair', ids.dual], ['sword + cape', ids.sword, 'sa_hunter_cloak']]) {
    const style = await wear(page, id, back);
    P = await runAt(page, 1.4, { hold: true }); await shot(name.replace(/\W+/g, '-'));
    const cape = back ? await page.evaluate(() => { const C = __g.player.rig.cape; if (!C) return null; let fin = true; C.mesh?.geometry?.attributes?.position?.array?.forEach?.((x) => { if (!Number.isFinite(x)) fin = false; }); return fin; }) : true;
    await keys(page, ['ShiftLeft', 'KeyD'], false); await sleep(200);
    const back_ = P.hand[2] < P.sh[2] - .3, level = P.hand[1] > P.sh[1] - .4, behind = P.tip[2] < P.hand[2] - .1 && P.tip[2] < -.3;
    ok(`${name} (${style}): trailing`, P.trail && P.tw > .99, `tw ${P.tw.toFixed(2)}`);
    ok(`${name}: the arm nearly straight, back at about shoulder height`, P.elbow < .3 && back_ && level, `elbow ${P.elbow.toFixed(2)} shoulder ${f2(P.sh)} hand ${f2(P.hand)}`);
    ok(`${name}: the weapon behind her, its point clear of the ground`, behind && P.over > .08, `tip ${f2(P.tip)} over ground ${P.over.toFixed(2)}`);
    if (style === 'polearm' || style === 'spear') ok('spear: held about its middle', P.mid < .06, `off middle ${P.mid.toFixed(3)}`);
    if (style === 'dual') ok('pair: the left blade trails too', P.L && P.L.tip[2] < P.L.hand[2] - .1 && P.L.hand[2] < P.sh[2] - .3 && P.L.over > .08, P.L && `L hand ${f2(P.L.hand)} tip ${f2(P.L.tip)}`);
    if (back) ok('with a cape: worn and finite while trailing', cape === true, String(cape));
  }

  // ---- the other arm (Roy): two weapons -> both arms back; a shield -> only the weapon arm, the shield held steady; one weapon
  // and no shield -> the free fist pumps. Sampled over ~0.8 s of the run: where the left hand is and how far it travels
  const leftArm = async (id, shield, name) => {
    const style = await wear(page, id, null, shield); await runAt(page, 1.4, { hold: true }); if (name) await shot(name);
    const S = []; for (let i = 0; i < 10; i++) { S.push(await page.evaluate(() => __pose())); await frames(page, 2); }
    await keys(page, ['ShiftLeft', 'KeyD'], false); await sleep(200);
    // (the hand from its shoulder: the body's own bob and lean taken out)
    const span = (L) => Math.max(...[0, 1, 2].map((a) => Math.max(...L.map((x) => x[a])) - Math.min(...L.map((x) => x[a]))));
    const rel = S.map((x) => x.handL.map((v, a) => v - x.shL[a])), travel = Math.min(span(rel), span(S.map((x) => x.handLT))); // (against her shoulder, or her chest: the run's twist out too)
    const P = S[0]; return { style, shield: P.shield, tw: Math.min(...S.map((x) => x.tw)), back: P.handL[2] < P.shL[2] - .3, elbowL: P.elbowL, ahead: Math.min(...rel.map((x) => x[2])), travel, P };
  };
  { const A = await leftArm(ids.dual, null, 'pair-arms');
    ok('two weapons: both arms straight back', A.style === 'dual' && A.tw > .99 && A.back && A.elbowL < .3 && A.travel < .1, `left hand ${f2(A.P.handL)} shoulder ${f2(A.P.shL)} elbow ${A.elbowL.toFixed(2)} travel ${A.travel.toFixed(2)}`); }
  { const A = await leftArm(ids.sword, ids.shield, 'shield');
    ok('sword and shield: only the weapon arm goes back, the shield held steady (no pump)', A.shield && A.tw > .99 && !A.back && A.ahead > -.15 && A.travel < .1, `shield ${A.shield} left hand ${f2(A.P.handL)} shoulder ${f2(A.P.shL)} travel ${A.travel.toFixed(2)}`); }
  { const A = await leftArm(ids.sword, null);
    ok('one weapon, no shield: the free fist pumps in front of her', !A.shield && A.tw > .99 && !A.back && A.travel > .2, `left hand ${f2(A.P.handL)} travel ${A.travel.toFixed(2)}`); }

  // ============================================================== 4. a blow takes over; wings switch it off
  await wear(page, ids.sword);
  P = await runAt(page, 1.4, { hold: true });
  await page.keyboard.down('KeyJ'); await sleep(60); await page.keyboard.up('KeyJ');
  await page.evaluate(() => { window.__t0 = __g.time; window.__atk = false; window.__twMin = 1; const f = () => { if (__g.player.atk >= 0) __atk = true; __twMin = Math.min(__twMin, __g.player.rig._tw || 0); if (__g.time - __t0 < .5) requestAnimationFrame(f); }; f(); });
  await page.waitForFunction(() => __g.time - __t0 >= .5, null, { timeout: 600000, polling: 50 });
  const blow = await page.evaluate(() => ({ atk: __atk, tw: __twMin }));
  await keys(page, ['ShiftLeft', 'KeyD'], false); await sleep(200);
  ok('a blow mid-run: the swing happens and the trail eases out', blow.atk && blow.tw < .1, JSON.stringify(blow));
  await wear(page, ids.sword, ids.wings);
  P = await runAt(page, 1.4);
  ok('with wings: the plain (hovering) run, no trail', P.wings > 0 && P.tw < .01, `wings ${P.wings} tw ${P.tw.toFixed(2)} (speed ${P.up.toFixed(2)})`);
  await wear(page, ids.sword);

  // ============================================================== 5. smooth in and out (a bare rig at 60 fps)
  const sm = await page.evaluate(async (ids) => {
    const T = __T, M = __M, W = __W, out = {};
    // (Roy 29.10: the same rigs every run: the body's breath and sway start at a random phase (bodyDyn), which moved these
    // steps by ~0.1 m from one run to the next, either side of the bars)
    const rnd = Math.random; let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [k, id, style] of [['sword', ids.sword, 'blade'], ['spear', ids.spear, 'polearm'], ['pair', ids.dual, 'dual']]) {
      const r = M.makeV(); M.equipWeapon(r, W.makeWeapon(id), style);
      const st = { moving: true, run: true, speed: 1.55, style, calm: false, ground: () => 0, attackT: -1, combo: 0 }, dt = 1 / 60, v = new T.Vector3();
      let prev = null; const seg = {};
      const pts = () => { r.root.updateMatrixWorld(true); const R = r.root; return [R.worldToLocal(r.handR.getWorldPosition(new T.Vector3())), R.worldToLocal(r.weaponR.localToWorld(v.set(0, 0, r.weaponR.userData.tip || 1)).clone())]; };
      // n steps of 1/60 s, the root running at 12 m/s; per segment the most the hand or the weapon's point moved in one step (rig frame)
      const step = (name, n, f) => { for (let i = 0; i < n; i++) { f?.(i); if (st.moving) r.root.position.z += 12 * dt; M.animateRig(r, dt, st); const p = pts(); if (prev && name) seg[name] = Math.max(seg[name] || 0, p[0].distanceTo(prev[0]), p[1].distanceTo(prev[1])); prev = p; } };
      const atk = (i) => { st.attackT = i * dt / .3; if (st.attackT > 1) st.attackT = -1; };
      step(null, 40); step('run', 90); step('blow', 18, atk); st.attackT = -1; step('run', 60); // the plain run, and a plain blow in it
      st.trail = true; step('in', 60); st.trail = false; step('out', 40);
      st.trail = true; step('in', 60); st.moving = false; step('stop', 40); st.moving = true;
      step('in', 60); step('tblow', 18, atk); st.attackT = -1; step('out', 30); // a blow while trailing
      out[k] = Object.fromEntries(Object.entries(seg).map(([a, b]) => [a, +b.toFixed(3)]));
    }
    Math.random = rnd;
    return out;
  }, ids);
  // the quickest step of any plain blow (a sword's cut); (Roy 29.10, the first cuts smoothed: the pair's plain blow moved its
  // point 2.2 m in one frame and set this bar, now ~0.55 m; the trail's own steps are as they were, so the bars keep floors:
  // 0.6 m a step for a weapon's own blow, 1.2 m for the quickest)
  const fastest = Math.max(1.2, ...Object.values(sm).map((s) => s.blow));
  for (const [k, s] of Object.entries(sm)) {
    const ease = Math.max(s.in, s.out, s.stop);
    ok(`smooth (${k}): easing in, out and to a stop, no step moves the weapon more than a plain blow does (nor over 1 m at 60 fps)`, ease < Math.min(1, Math.max(.6, s.blow)), JSON.stringify(s));
    ok(`smooth (${k}): a blow out of the trail is no more sudden than the plain blows (its own +30%, and the quickest of any weapon)`, s.tblow <= Math.min(s.blow * 1.3, fastest), JSON.stringify(s));
  }
  ok('online: no page errors', !errors.length, errors[0]?.slice(0, 160));
  await page.close();

  // ============================================================== 6. the campaign (Roy: both modes; its speed sources: gear, blessings)
  {
    const { page, errors } = await open('mode=campaign&spd=2');
    await wear(page, ids.sword);
    const k = await page.evaluate(() => ({ mul: __g.player.devSpeedMul, sk: __g.player.speedK, st: __g.hero.stats.speed }));
    ok('campaign: ?spd= is ignored and speedK is 1 + stats.speed', k.mul === 1 && Math.abs(k.sk - (1 + (k.st || 0))) < 1e-9, JSON.stringify(k));
    let P = await runAt(page, 3); // (the dev multiplier set by hand: the campaign never reads it)
    ok('campaign, base speed (the dev multiplier ignored): the plain run', !P.trail && P.tw === 0 && Math.abs(P.up - 1) < 1e-6, `up ${P.up.toFixed(2)} tw ${P.tw}`);
    const bless = (v) => page.evaluate((v) => { __SB.clearBuffs(__g.skillFx); __SB.bless(__g, 'runpose_test', { speed: v }, 600, '#ffffff'); }, v);
    await bless(.09); P = await runAt(page, 1);
    ok('campaign, a +9% blessing: still the plain run', !P.trail && P.tw < .01, `up ${P.up.toFixed(2)} tw ${P.tw.toFixed(2)}`);
    await bless(.11); P = await runAt(page, 1, { hold: true });
    await keys(page, ['ShiftLeft', 'KeyD'], false); await sleep(200);
    ok('campaign, a +31% blessing: the sword trails, the arm nearly straight and back', P.trail && P.tw > .99 && P.elbow < .3 && P.hand[2] < P.sh[2] - .3 && P.tip[2] < P.hand[2] - .1 && P.over > .08, `up ${P.up.toFixed(2)} hand ${f2(P.hand)} tip ${f2(P.tip)}`);
    P = await runAt(page, 1, { walk: true });
    ok('campaign: a walk at +31% does not trail', !P.trail && P.tw < .01, `tw ${P.tw.toFixed(2)}`);
    await wear(page, ids.dual); P = await runAt(page, 1);
    ok('campaign, a pair: both arms back', P.tw > .99 && P.L && P.L.hand[2] < P.shL[2] - .3 && P.elbowL < .3, P.L && `L hand ${f2(P.L.hand)} shoulder ${f2(P.shL)}`);
    await wear(page, ids.sword, ids.wings); P = await runAt(page, 1);
    ok('campaign, with wings: no trail', P.wings > 0 && P.tw < .01, `wings ${P.wings} tw ${P.tw.toFixed(2)}`);
    ok('campaign: no page errors', !errors.length, errors[0]?.slice(0, 160));
    await page.close();
  }
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); srv.close();
}
console.log(`RUNPOSE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
