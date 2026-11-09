// Roy 09.11: the fast (nice) run starts at +10% move speed, was +30% (js/runblend.js). Pure line + local player + a remote figure.
//   PORT=<n> node tests/run_gait.mjs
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
  await page.goto(`${GAME}?mouse=0&play=1&nohow=1&nosave=1&lvl=12&story=ch2&god=1&lang=en&hour=10&${q}`);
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


const { fastRun, speedPct, FAST_RUN } = await import(path.join(ROOT, 'js/runblend.js'));
try {
  // ===== 1. the pure line: the speed number the player reads is the move-speed bonus in percent (x1.1 = "+10%")
  ok('the line is +10% (was +30%)', Math.abs(FAST_RUN - 1.1) < 1e-9, String(FAST_RUN));
  const row = [0, 5, 9, 10, 15, 20].map((p) => [p, fastRun(1 + p / 100, false)]);
  console.log('  ..', JSON.stringify(row));
  for (const [p, want] of [[0, false], [5, false], [9, false], [10, true], [15, true], [20, true]]) ok(`pure: +${p}% move speed -> ${want ? 'run pose' : 'walk/plain run'}`, fastRun(1 + p / 100, false) === want);
  ok('pure: 1.1 reached through float math (5.94 / 5.4) still counts', fastRun(5.94 / 5.4, false));
  ok('pure: once on it holds a hair under the line (no flicker), drops at +5%', fastRun(1.085, true) && !fastRun(1.085, false) && !fastRun(1.05, true));
  ok('pure: speedPct reads 9 / 10 / 20', speedPct(1.09) === 9 && speedPct(1.1) === 10 && speedPct(1.2) === 20);

  // ===== 2. live, local player (online mode, the dev multiplier): sprint at +10% trails, at +4% does not, a walk never
  const { page, errors } = await open('mode=online');
  const sword = await page.evaluate(() => { const ids = Object.keys(__W.WEAPONS); return ids.filter((id) => __C.catOf(id) === 'sword1').find((x) => /village_blade/.test(x)) || ids.find((id) => __C.catOf(id) === 'sword1'); });
  await wear(page, sword);
  let P = await runAt(page, 1.04);
  ok('local: sprint at +4%: the plain run (no trail)', !P.trail && P.tw < .01, `up ${P.up.toFixed(3)} tw ${P.tw.toFixed(2)}`);
  P = await runAt(page, 1.09);
  ok('local: sprint at +9%: still the plain run', !P.trail && P.tw < .01, `up ${P.up.toFixed(3)} tw ${P.tw.toFixed(2)}`);
  P = await runAt(page, 1.1);
  ok('local (online): Shift at +10%: no run on foot online any more (combat57), so no run pose', !P.trail && P.tw < .01, `up ${P.up.toFixed(3)} tw ${P.tw.toFixed(2)}`);
  P = await runAt(page, 1.2);
  ok('local (online): Shift at +20%: still no run pose', !P.trail && P.tw < .01, `up ${P.up.toFixed(3)} tw ${P.tw.toFixed(2)}`);
  P = await runAt(page, 1.5, { walk: true });
  ok('local: a walk (no sprint) at +50%: no run pose', !P.trail && P.tw < .01, `tw ${P.tw.toFixed(2)}`);
  const base = await page.evaluate(() => __g.player.speed);
  ok('local: the base move speed is 5.94 (combat57, Roy 09.11: +10%, was 5.4)', Math.abs(base - 5.94) < 1e-9, String(base));

  // ===== 3. live, a remote player's figure (online/avatars.js, a fed position track), same line, speed read from the real motion
  const R = await page.evaluate(async () => {
    const { createAvatars } = await import('/js/online/avatars.js');
    const g = __g, hooks = {}; let id = '', vt = 1e6, pushed = 0, vt0 = 0;
    const players = new Map();
    const rt = { players: () => { for (const p of players.values()) p.seenAt = performance.now(); return players; }, serverNow: () => vt, zonesNear: () => ['z'], RT: { stale: 1e9 }, hooks };
    const AVs = createAvatars(g, rt);
    const out = {};
    for (const [name, mul, an] of [['+4%', 1.04, 'run'], ['+9%', 1.09, 'run'], ['+10%', 1.10, 'run'], ['+20%', 1.2, 'run'], ['+50% walking', 1.5, 'walk']]) {
      players.clear(); id = 'rg-' + name; vt0 = vt; pushed = vt; players.set(id, { character_id: id, seenAt: performance.now(), zone: 'z', name: 'Rem', appearance: null });
      const mps = 5.4 * (an === 'run' ? 1.65 : 1) * mul, x0 = g.player.pos.x - 20 - mps * 6, z0 = g.player.pos.z + 6;
      let k = 0, trail = false, tw = 0, vs = [];
      // (a virtual clock at 30 fps, stepped synchronously: the headless GPU renders a real frame in seconds)
      for (let f = 0; f < 150; f++) {
        vt += 33;
        while (pushed < vt + 300) { hooks.onState(id, { t: pushed, x: x0 + ((pushed - vt0) / 1000) * mps, y: null, z: z0, ry: Math.PI / 2, anim: an, stow: false, block: false }); pushed += 50; }
        AVs.update(.033);
        const a = AVs.get(id); if (a?.shown && f > 100) { trail = !!a.anim.trail; tw = a.rig._tw || 0; vs.push(+(a.vUp || 0).toFixed(3)); }
      }
      out[name] = { trail, tw: +tw.toFixed(2), vs: vs.slice(-2).join(' ') };
    }
    return out;
  });
  console.log('  ..', JSON.stringify(R));
  ok('remote: sprint at +4%: no run pose', R['+4%'].trail === false);
  ok('remote: sprint at +9%: no run pose', R['+9%'].trail === false);
  ok('remote: an old client\'s run at +10%: no run pose online any more (combat57: no run online)', R['+10%'].trail === false);
  ok('remote: an old client\'s run at +20%: no run pose online either', R['+20%'].trail === false);
  ok('remote: a walk at +50%: no run pose', R['+50% walking'].trail === false);
  ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) { console.log('FAIL  crashed', e.stack || e); fail++; }
console.log(`RUN_GAIT: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
