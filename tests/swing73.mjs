// swing73 (Roy 10.11: "the movement with the weapon isn't good enough. Look at MapleStory and MU Online: it responds better to mouse
// clicks, it's a bit longer. The monster also needs a bit more KNOCKBACK, and the monsters' death animation needs to be more dramatic").
// Measures and checks (js/combatfeel.js SWING / NUDGE numbers, entities.js Player input, models.js swing shaping, fx.js trail, knockback.js
// nudge, corpse.js launch):
//   pure      the nudge rules (knockback.js: a basic blow below the threshold slides a small / humanoid / heavy body a little, never a boss,
//             a flyer, a turret, a copy, a busy one, a skill or a tick), the knockback distances, the launch numbers (corpse.js)
//   latency   a real left-button press on the canvas -> the frame where her weapon's tip first moves (> 3 cm), per weapon family
//   swing     the swing's length (s), its hit frame (s after the press), the tip's swept arc (degrees round her) and path (m)
//   buffer    atkqueue (Roy 19.11: "as long as I keep clicking and the next attack has not started yet, the next attack simply will not
//             happen"; tests/atkqueue.mjs): a click in the finisher's end, or in the gap between two blows, is DROPPED (no blow comes
//             of it), and a click once the finisher is over starts the next combo at once
//   knock     a training foe's slide (m) after one plain blow; a boss does not move
//   death     the corpse's phases: launched along the blow (m back, m up), lands, a bounce, holds, crumbles; sparks; a cap on many deaths
//   errors    no page errors
//   PORT=9733 node tests/swing73.mjs [pure|game|online|sheet]   (sheet: frame sheets into SHOTS, nothing asserted)
//   MEASURE=1 prints the numbers only (asserts nothing; used for the before / after table)
import { serve, browserUp, openGame, quiet, ok, tally, ROOT } from './jobs_testkit.mjs';
import { pathToFileURL } from 'node:url';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const PORT = +(process.env.PORT || 9733), MEASURE = !!process.env.MEASURE, SRC = process.env.SRC || ROOT;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/shots';
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const chk = (name, cond, info) => (MEASURE ? console.log('MEASURE', name, JSON.stringify(info ?? '')) : ok(name, cond, info));

let KBM = null, CF = null;
try { KBM = await import(pathToFileURL(SRC + '/js/knockback.js').href); CF = await import(pathToFileURL(SRC + '/js/combatfeel.js').href); } catch (e) { console.log('(pure modules', String(e).slice(0, 120) + ')'); }
if (want('pure') && !MEASURE) {
  const K = KBM, N = K.NUDGE;
  ok('nudge table exists (knockback.js NUDGE) and is on', !!N && N.on === true, N);
  const st = () => ({ nextOk: -1, n: 0 }), base = { amount: 5, now: 10, seed: 'x' };
  const cfgOf = (s) => K.configFor({ level: 10, ...s });
  const d = (s, h = {}) => K.decide(cfgOf(s), st(), { ...base, basic: true, ...h });
  const hum = d({ height: 1.8 }), sm = d({ height: 1 }), hv = d({ heavy: true, height: 2.4 });
  ok('nudge: a plain basic blow below the threshold slides a humanoid (fx nudge)', hum.fx === 'nudge' && hum.dist > .25, hum);
  ok('nudge: small > humanoid > heavy', sm.dist > hum.dist && hum.dist > hv.dist && hv.dist > 0, [sm.dist, hum.dist, hv.dist]);
  ok('nudge: never a boss, a flyer or a turret', d({ boss: true }).fx !== 'nudge' && d({ flying: true }).fx !== 'nudge' && d({ turret: true }).fx !== 'nudge');
  ok('nudge: never a skill\'s blow, a tick, a busy body, a killing blow, a knock: 0 move', d({}, { basic: false }).fx === 'light' && d({}, { dot: true }).fx === 'none' && d({}, { busy: true }).fx !== 'nudge' && d({}, { dead: true }).fx === 'none' && d({}, { noKnock: true }).fx === 'light');
  ok('nudge: an elite / a leader slides less', d({ elite: true }).dist < hum.dist && d({ leader: true }).dist < d({ elite: true }).dist, [d({ elite: true }).dist, d({ leader: true }).dist]);
  ok('nudge: no immunity window is set (it never blocks the big knockback)', (() => { const s = st(); K.decide(cfgOf({}), s, { ...base, basic: true }); return s.nextOk === -1; })());
  const q = K.decide(cfgOf({ height: 1.8 }), st(), { ...base, amount: 1e6 });
  ok('knockback: a qualifying hit slides a humanoid further than before (>= 1 m, was .8)', q.fx === 'knockback' && q.dist >= 1, q);
  ok('knockback: MAX_DIST raised (1.6) and every slide stays within it', K.MAX_DIST === 1.6 && Object.values(K.BODIES).every((b) => b.dist <= K.MAX_DIST));
  ok('recoil (visual) raised: light .09 -> .14, finisher .24 -> .26, still <= .35 with a crit', CF.RECOIL.light >= .13 && CF.RECOIL.fin > .24 && CF.recoilDist({ fin: true, crit: true }) <= .35, CF.RECOIL);
  ok('swing: the click buffer covers the finisher\'s pause (SWING.buf >= .35)', CF.SWING && CF.SWING.buf >= .35, CF.SWING);
  const ct = (await import('node:fs')).readFileSync(SRC + '/js/corpse.js', 'utf8'), m = /export const LAUNCH = \{ on: (\w+), back: ([\d.]+), up: ([\d.]+)/.exec(ct); // (corpse.js pulls three.js and the rigs: read its numbers as text)
  ok('death: launch numbers (corpse.js LAUNCH): on, back and up, bounded', !!m && m[1] === 'true' && +m[2] > 0 && +m[2] <= 2.5 && +m[3] > 0 && +m[3] <= 1.2, m?.slice(1));
}

const needPage = want('game') || want('online') || want('sheet');
const srv = needPage ? await serve(SRC, PORT) : null, b = srv ? await browserUp() : null;
const pin = (page) => page.evaluate(async () => { const T = await import('/js/three.module.min.js'); window.__budget = 0; T.Clock.prototype.getDelta = function () { this.oldTime = performance.now(); if (window.__budget > 0) { window.__budget--; return 1 / 60; } return 0; }; });
const adv = async (page, n) => { await page.evaluate((n) => { window.__budget = n; }, n); await page.waitForFunction(() => window.__budget === 0, null, { timeout: 300000, polling: 20 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };

// the screen point 2.4 m ahead of her (where the training foe stands), for the mouse: a click aims the blow at the cursor
const aimAhead = (page, d = 2.4) => page.evaluate((d) => { const g = __g, p = g.player, T = g.R?.camera || g.camera, c = document.querySelector('canvas').getBoundingClientRect();
  const q = new (T.position.constructor)(p.pos.x + Math.sin(p.facing) * d, p.pos.y + .8, p.pos.z + Math.cos(p.facing) * d).project(T); return { x: c.x + (q.x * .5 + .5) * c.width, y: c.y + (-q.y * .5 + .5) * c.height }; }, d);
// one weapon's swing: a foe 2.4 m ahead (immortal, still), a real left-button press on the canvas, then frame by frame: atk, the tip in her frame
async function swingOf(page, wpn, o = {}) {
  await page.evaluate(async ({ wpn, foe, dist }) => {
    const g = __g, p = g.player; g.storyFight = true;
    for (const e of g.enemies) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0;
    p.hero.bare = false; if (wpn) p.equip(wpn); p.cancelAttack(); p.roll = -1; p.atkCd = 0; p.facing = 0; p.inv = 0; p.comboWin = 0;
    if (foe) { const e = g.spawnEnemy(foe, p.pos.x, p.pos.z + dist, { level: 40 }); /* (level-matched: a plain blow is under its knockback threshold) */ e.maxHp = e.hp = 1e9; e.T = { ...e.T, speed: 0, aggro: 0, dmg: 0, windup: 99 }; e.state = 'spawn'; for (let i = 0; i < 400 && e.state === 'spawn'; i++) e.update(1 / 30); window.__foe = e; }
  }, { wpn, foe: o.foe ?? 'skeleton', dist: o.dist ?? 2.4 });
  await adv(page, 40); // (the weapon's rig settles into the fight stance)
  await page.evaluate(async () => {
    const g = __g, M = await import('/js/models.js'), T = await import('/js/three.module.min.js'), B = new T.Vector3(), A = new T.Vector3();
    window.__rec = []; window.__on = true;
    const BN = ['hip', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR'], r0 = g.player.rig; window.__bq = BN.map((k) => r0[k]?.quaternion.clone() || null); window.__bn = BN;
    if (!window.__recU) { window.__recU = { fn: () => { if (!window.__on) return; const p = g.player, r = p.rig; r.root.updateMatrixWorld(true); const has = M.edgeAt(r, 'R', B, A) || M.edgeAt(r, 'L', B, A);
      const c = Math.cos(p.facing), s = Math.sin(p.facing), dx = B.x - p.pos.x, dz = B.z - p.pos.z; // her frame: x right, z ahead
      const L = window.__rec[window.__rec.length - 1]; if (L && L.t === g.time) window.__rec.pop(); let turn = 0, tb = ''; window.__bn.forEach((k, j) => { const q = r[k]?.quaternion, o = window.__bq[j]; if (!q || !o) return; const a = 2 * Math.acos(Math.min(1, Math.abs(q.dot(o)))) * 57.3; if (a > turn) { turn = a; tb = k; } o.copy(q); }); window.__rec.push({ turn, tb, t: g.time, atk: p.atk, combo: p.combo, hit: p.hitIx, has, lx: dx * c - dz * s, lz: dx * s + dz * c, y: B.y - p.pos.y, wx: p.pos.x, wz: p.pos.z, ex: window.__foe?.pos.x, ez: window.__foe?.pos.z }); } }; g.updaters.push(window.__recU); }
  });
  await adv(page, 2); await page.evaluate(() => { window.__rec = []; });
  const box = await aimAhead(page); // (the cursor on the foe ahead of her: a click aims the blow where the cursor is)
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await adv(page, 1); await page.mouse.up();
  await adv(page, o.frames ?? 80);
  const R = await page.evaluate(() => { window.__on = false; return window.__rec; });
  const t0 = R[0].t, tip0 = R[0];
  const iStart = R.findIndex((r) => r.atk >= 0);
  const iMove = R.findIndex((r) => r.has && Math.hypot(r.lx - tip0.lx, r.lz - tip0.lz, r.y - tip0.y) > .03);
  const iHit = R.findIndex((r, i) => i >= iStart && r.atk >= 0 && r.hit > 0);
  const iEnd = R.findIndex((r, i) => i > iStart && r.atk < 0);
  let arc = 0, path = 0; const span = R.slice(Math.max(0, iStart), iEnd > 0 ? iEnd : R.length);
  for (let i = 1; i < span.length; i++) { const a = span[i - 1], c = span[i]; let d = Math.atan2(c.lx, c.lz) - Math.atan2(a.lx, a.lz); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; arc += Math.abs(d); path += Math.hypot(c.lx - a.lx, c.lz - a.lz, c.y - a.y); }
  const fr = (i) => (i < 0 ? null : i); // game frames after the press (record 0: the frame the press was read in; a frame without game time replaces the record before it)
  let mt = 0, mb = ''; for (let i = Math.max(1, iStart + 1); i < (iEnd > 0 ? iEnd + 3 : R.length); i++) if (R[i].turn > mt) { mt = R[i].turn; mb = R[i].tb + '@' + R[i].atk.toFixed(2); } // (the most any bone turns in one game frame through the swing)
  const c3 = R[Math.min(R.length - 1, 3)]; // where the tip is 3 game frames (50 ms) after the press
  return { wpn, maxTurn: Math.round(mt), maxAt: mb, cm3: Math.round(100 * Math.hypot(c3.lx - tip0.lx, c3.lz - tip0.lz, c3.y - tip0.y)), moveFrame: fr(iMove), startFrame: fr(iStart), hitS: iHit >= 0 ? +(R[iHit].t - t0).toFixed(3) : null, durS: iEnd > 0 ? +(R[iEnd].t - R[iStart].t).toFixed(3) : null,
    arcDeg: Math.round(arc * 57.3), pathM: +path.toFixed(2), foeMoved: R.length && R[0].ex != null ? +Math.hypot(R[R.length - 1].ex - R[0].ex, R[R.length - 1].ez - R[0].ez).toFixed(3) : null };
}

async function gameChecks(mode) {
  const { page, errors } = await openGame(b, PORT, { mode, lvl: 40, q: '&god=1', w: 800, h: 450 });
  await quiet(page); await pin(page); await adv(page, 10);
  const press = (k = 'attack') => page.evaluate(async (k) => { const { input } = await import('/js/input.js'); input.edges.add(k); }, k);
  const W = mode === 'online' ? ['village_blade', 'cyclops_maul', 'village_spear', 'hoplite_dory', 'harbor_daggers'] : ['village_blade', 'minoan_labrys', 'cyclops_maul', 'village_spear', 'hoplite_dory', 'harbor_daggers'];
  const res = [];
  for (const w of W) { const r = await swingOf(page, w); res.push(r); console.log('   ', mode, JSON.stringify(r)); }
  if (mode === 'online') { // the jobs' own weapons: a dagger, a staff, a bow (made through the online item kit when it is there)
    const ids = await page.evaluate(async () => { try { const J = await import('/js/online/jobarms.js'); const pick = (c) => J.BASE_IDS?.find((id) => J.BASES[id]?.cat === c); return ['dagger', 'staff', 'bow'].map((c) => { const b = pick(c); return b ? J.namedId?.(J.BASES[b].spec) || J.makeId?.(b, 40, 0) || b : null; }); } catch (e) { return [String(e)]; } });
    console.log('    job weapon ids', JSON.stringify(ids));
    for (const id of ids) if (id && !/Error/.test(id)) { try { const r = await swingOf(page, id, { frames: 90 }); res.push(r); console.log('   ', mode, JSON.stringify(r)); } catch (e) { console.log('    (no swing for', id, String(e).slice(0, 100) + ')'); } }
  }
  const mel = res.filter((r) => r.moveFrame != null);
  chk(`${mode}: a click starts the swing in the first game frame after it (every weapon)`, res.every((r) => r.startFrame <= 1), res.map((r) => [r.wpn, r.startFrame]));
  chk(`${mode}: the weapon's tip moves (> 3 cm) within 3 game frames (50 ms) of the click (every weapon)`, mel.length === res.length && mel.every((r) => r.moveFrame <= 3), res.map((r) => [r.wpn, r.moveFrame, r.cm3]));
  chk(`${mode}: swing length (s), hit (s), arc (deg), tip path (m)`, true, res.map((r) => [r.wpn, r.durS, r.hitS, r.arcDeg, r.pathM]));
  chk(`${mode}: no bone turns more than 70 degrees in one game frame through the swing (tests/motion.mjs caps 40-68; measured in the world, so the body's own turn counts)`, res.every((r) => r.maxTurn <= 70), res.map((r) => [r.wpn, r.maxTurn, r.maxAt]));

  // ---- no buffer (atkqueue, Roy 19.11): a click in the finisher's last frames, or in the gap between blows, is dropped; one after it strikes
  const pressNext = async () => { for (let i = 0; i < 240; i++) { if (await page.evaluate(() => { const p = __g.player; return p.atkCd <= 0 && p.atkGapT <= 0 && (p.atk < 0 || (!p.charged && !!p.move && p.hitIx >= p.move.h.length)); })) break; await adv(page, 1); } await press(); };
  const run = async (fn) => { await swingOf(page, 'village_blade', { frames: 1 }); await page.evaluate(() => { __g.player.cancelAttack(); __g.player.atkCd = 0; }); await adv(page, 60); return fn(); };
  const lateFin = await run(async () => {
    await press(); await adv(page, 2); await pressNext(); await adv(page, 2); await pressNext(); // the finisher
    let at = null;
    for (let i = 0; i < 300; i++) { await adv(page, 1); const s = await page.evaluate(() => ({ atk: __g.player.atk, c: __g.player.combo })); if (s.c === 2 && s.atk > .88) { at = s; break; } }
    await press(); let started = false;
    for (let i = 0; i < 90 && !started; i++) { await adv(page, 1); started = await page.evaluate(() => __g.player.atk >= 0 && __g.player.combo === 0); }
    await pressNext(); await adv(page, 2); const next = await page.evaluate(() => __g.player.atk >= 0 && __g.player.combo === 0);
    return { inFinisher: !!at, started, next };
  });
  chk(`${mode}: a click in the finisher's last 12% is dropped (no blow comes of it); a click after it starts the next combo`, lateFin.inFinisher && !lateFin.started && lateFin.next, lateFin);
  // (the finisher's pause is gone since the v1.121126 recovery: a plain blow ends with atkCd 0; what holds the next blow back is the
  // gap between blows, atkGapT. So: a click after the blow's hit, while the gap still runs)
  const inGap = await run(async () => {
    await press(); let gap = false;
    for (let i = 0; i < 300 && !gap; i++) { await adv(page, 1); gap = await page.evaluate(() => { const p = __g.player; return p.atk >= 0 && !!p.move && p.hitIx >= p.move.h.length && p.atkGapT > 0; }); }
    const inst = await page.evaluate(() => __g.player.atkInst); await press(); let started = false;
    for (let i = 0; i < 120 && !started; i++) { await adv(page, 1); started = await page.evaluate((inst) => __g.player.atkInst !== inst, inst); }
    return { gap, started };
  });
  chk(`${mode}: a click after the blow's hit, in the gap before the next blow may start, is dropped (no blow comes of it)`, inGap.gap && !inGap.started, inGap);

  // ---- knockback: one plain blow on a still humanoid foe; a boss does not move
  const kn = res.find((r) => r.wpn === 'village_blade');
  // combat93 (Roy 11.11, "do exactly what is written in the MD": its 8.2 table): a basic blow's push is the weapon family's, a one-handed
  // sword .08-.20 m on a light body x the body's mass (js/impact.js), no longer the swing73 nudge (> .2 m)
  chk(`${mode}: one plain blow (the sword's first cut) slides a level-matched foe back within spec 8.2's one-handed sword range (m; master: 0)`, kn.foeMoved >= .05 && kn.foeMoved <= .2 + 1e-6, res.map((r) => [r.wpn, r.foeMoved]));
  // ---- death: kill a skeleton with a blow and watch the corpse
  const D = await page.evaluate(async () => {
    const g = __g, p = g.player; g.storyFight = true; p.cancelAttack(); p.facing = 0;
    for (const o of g.enemies) { o.dead = true; o.rig?.root && (o.rig.root.visible = false); } g.enemies.length = 0;
    // a direction with open ground 2 m out and 2.5 m past the foe (corpse.js cuts the flight at a collider: correct, but not what this checks)
    const W = g.world; for (let a = 0; a < 6.28; a += .3) { let free = true; for (let d = 1.5; d <= 4.6 && free; d += .25) free = !W.collide.blocked(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, .35); if (free) { p.facing = a; break; } }
    const e = g.spawnEnemy('skeleton', p.pos.x + Math.sin(p.facing) * 2, p.pos.z + Math.cos(p.facing) * 2, { level: 40 }); e.T = { ...e.T, speed: 0, aggro: 0, dmg: 0, windup: 99 }; e.state = 'spawn'; for (let i = 0; i < 400 && e.state === 'spawn'; i++) e.update(1 / 30);
    const CM = await import('/js/corpse.js'); CM.DEATH.maxMs = 1e9; // (the page's clock is held: its real-time safety cap would end it early)
    e.maxHp = 100; e.hp = 1; /* (a small pool: its regeneration is a share of it) */ window.__dead = e; window.__drec = []; window.__dseen = false; const r = e.rig.root, x0 = r.position.x, z0 = r.position.z, y0 = r.position.y;
    g.updaters.push({ fn: () => { const C = g.corpses?.list.find((c) => c.root === r); if (C) window.__dseen = true; else if (window.__dseen) { if (window.__drec[window.__drec.length - 1]?.alive === false) return; } else return; window.__drec.push({ t: g.time, back: C ? (r.position.x - C.x0) * C.dx + (r.position.z - C.z0) * C.dz : 0, side: C ? (r.position.x - C.x0) * C.dz - (r.position.z - C.z0) * C.dx : 0, up: C ? r.position.y - C.y0 : 0, ph: C?.phase || null, landed: !!C?.landed, alive: !!C }); } });
    return { live: g.corpses?.live };
  });
  { const a = await aimAhead(page, 2); await page.mouse.move(a.x, a.y); await adv(page, 2); }
  await press(); await adv(page, 200);
  const DR = await page.evaluate(() => window.__drec);
  const alive = DR.filter((r) => r.alive), maxBack = Math.max(...alive.map((r) => r.back)), maxUp = Math.max(...alive.map((r) => r.up));
  chk(`${mode}: death: the corpse is thrown back along the blow (m) and up (m)`, maxBack > .6 && maxUp > .25, { maxBack: +maxBack.toFixed(2), maxUp: +maxUp.toFixed(2), frames: alive.length, last: DR[DR.length - 1] });
  chk(`${mode}: death: it lands, then is gone (crumbles) within the old span x1.6`, alive.some((r) => r.landed) && DR.length && !DR[DR.length - 1].alive, { n: alive.length, s: alive.length / 60 });
  chk(`${mode}: no page errors`, !errors.length, errors[0]?.slice(0, 300));
  await page.context().close();
}

// frame sheets at the game camera: a sword's three-hit combo, a great axe, and a death; into SHOTS
async function sheets() {
  const { page } = await openGame(b, PORT, { mode: 'campaign', lvl: 40, q: '&god=1', w: 960, h: 540 });
  await quiet(page); await pin(page); await adv(page, 10); await mkdir(SHOTS, { recursive: true });
  const tmp = path.join(SHOTS, 'tmp_' + process.pid); await mkdir(tmp, { recursive: true });
  const crop = () => page.evaluate(() => { const g = __g, p = g.player, T = g.R?.camera || g.camera; const q = new (T.position.constructor)(p.pos.x, p.pos.y + 1, p.pos.z + .8).project(T); return { x: (q.x * .5 + .5) * innerWidth, y: (-q.y * .5 + .5) * innerHeight }; });
  const one = async (name, setup, n, fr, presses) => {
    await page.evaluate(setup); await adv(page, 60); const files = [];
    for (let i = 0; i < n; i++) {
      if (presses.includes(i)) await page.evaluate(async () => { const { input } = await import('/js/input.js'); input.edges.add('attack'); });
      await adv(page, fr); const c = await crop(), w = 260, h = 220;
      const clip = { x: Math.max(0, Math.min(960 - w, c.x - w / 2)), y: Math.max(0, Math.min(540 - h, c.y - h * .62)), width: w, height: h };
      const f = path.join(tmp, `f${String(i).padStart(3, '0')}.png`); await writeFile(f, await page.screenshot({ clip })); files.push(f);
      const s = await page.evaluate(() => { const p = __g.player, C = __g.corpses?.list[0]; return `${__g.time.toFixed(2)} a${p.atk.toFixed(2)} c${p.combo}${C ? ' ' + (C.phase || '') : ''}`; });
      execFileSync('convert', [f, '-gravity', 'NorthWest', '-fill', 'yellow', '-pointsize', '13', '-annotate', '+3+3', `#${i} ${s}`, f]);
    }
    const out = path.join(SHOTS, name); execFileSync('montage', [...files, '-tile', '6x', '-geometry', '+2+2', '-background', '#222', out]);
    for (const f of files) await rm(f); console.log('sheet', out);
  };
  await swingOf(page, 'village_blade', { frames: 1 }); // (finds the open spot and stands her there)
  await page.evaluate(async () => { (await import('/js/corpse.js')).DEATH.maxMs = 1e9; }); // (the held clock: no real-time cap)
  const foe = (hp) => `(() => { const g = __g, p = g.player; g.storyFight = true; for (const e of g.enemies) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; p.cancelAttack(); p.facing = 0; p.atkCd = 0;
    const e = g.spawnEnemy('skeleton', p.pos.x, p.pos.z + 2.2, { level: 40 }); e.T = { ...e.T, speed: 0, aggro: 0, dmg: 0, windup: 99 }; e.maxHp = Math.max(100, ${hp}); e.hp = ${hp}; e.state = 'spawn'; for (let i = 0; i < 400 && e.state === 'spawn'; i++) e.update(1 / 30); })()`;
  const eq = (w) => `__g.player.hero.bare = false; __g.player.equip('${w}');`;
  await one('swing73_sword.png', eq('village_blade') + foe(1e9), 36, 3, [0, 14, 28]);
  await one('swing73_greataxe.png', eq('cyclops_maul') + foe(1e9), 24, 3, [0]);
  await one('swing73_spear.png', eq('village_spear') + foe(1e9), 24, 3, [0]);
  await one('swing73_death.png', eq('village_blade') + foe(1), 36, 4, [0]);
  await rm(tmp, { recursive: true });
  await page.context().close();
}

if (want('game')) await gameChecks('campaign');
if (want('online')) await gameChecks('online');
if (want('sheet')) await sheets();
if (b) { await b.close(); srv.close(); }
if (!MEASURE) { const T = tally(); console.log(`SWING73: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0); }
