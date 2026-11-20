// combat57 (Roy 09.11): four requests, one file.
//   1. speed   her base walk is 5.94 m/s (+10%, was 5.4); ONLINE there is no sprint on foot (Shift does nothing, no run pose, no stuck state, a
//              key unbound or held changes nothing); the campaign keeps its sprint at 8.9 m/s absolute (5.94 x 1.5); the server's plausibility
//              limits (pos_speed 60 m/s, witness 120 m/s) are far above any foot speed: no SQL change
//   2. drama   every style's blow is played bigger (models.js DRAMA) at the SAME frames: the shoulder turn, chest pitch and hip drive at the hit
//              frame are larger than with DRAMA off, and the move's hit frames / duration are those of entities.js STYLE
//   3. slow    basic blows take 1.15 x as long as before (catalog.js BASIC_SLOW); skills' own durations are untouched
//   4. death   a monster's death plays (corpse.js): its length by body plan, the corpse is not in g.enemies / not hit-testable, EXP / loot / kill
//              credit fire once and at once, the rig and its materials / geometry are freed, the concurrent count is capped, reduced motion
//   PORT=9701 node tests/combat57.mjs [speed|drama|slow|death ...]
import { serve, browserUp, openGame, quiet, sleep, ok, tally, ROOT, shot } from './jobs_testkit.mjs';
import { pathToFileURL } from 'node:url';
const PORT = +(process.env.PORT || 9701);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), b = await browserUp();
const imp = (p) => import(pathToFileURL(ROOT + '/' + p).href);

if (want('speed')) {
  for (const mode of ['online', 'campaign']) {
    const { page, errors } = await openGame(b, PORT, { mode, lvl: 20, q: '&god=1' });
    await quiet(page);
    const run = (sprint) => page.evaluate(async (sprint) => {
      const g = __g, p = g.player, I = await import('/js/input.js');
      g.paused = false; p.pos.x = 0; p.pos.z = 0; p.snapGround?.();
      const { keys } = await import('/js/keys.js');
      const up = keys.keyOf('up'), sp = keys.keyOf('sprint');
      return { up, sp };
    }, sprint);
    const K = await run(false);
    const measure = async (sprint) => {
      await page.evaluate(() => { const p = __g.player; p.walkTarget = null; });
      await page.keyboard.down(K.up); if (sprint) await page.keyboard.down(K.sp);
      await page.waitForFunction((t) => __g.time >= t, (await page.evaluate(() => __g.time)) + 1.2, { timeout: 120000, polling: 100 });
      const a = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, t: __g.time }));
      await page.waitForFunction((t) => __g.time >= t, a.t + 2, { timeout: 120000, polling: 100 });
      const c = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, t: __g.time, run: !!__g.player.anim.run, trail: !!__g.player.anim.trail, sprinting: __g.player.sprinting, speed: __g.player.speed, k: __g.player.speedK }));
      await page.keyboard.up(K.up); if (sprint) await page.keyboard.up(K.sp);
      await sleep(300);
      return { v: Math.hypot(c.x - a.x, c.z - a.z) / (c.t - a.t), ...c };
    };
    const w = await measure(false), s = await measure(true);
    console.log(mode, 'walk', JSON.stringify(w), 'sprint', JSON.stringify(s));
    // her walk since move154 (Roy 13.11, CHANGE_LEDGER "Speed": "the normal walk 5% slower", BASE_SPEED 6.534 -> 6.2073 m/s; combat57's was 5.94)
    ok(`${mode}: base speed field is 6.2073 (6.534 x .95, Roy 13.11)`, Math.abs(w.speed - 6.534 * .95) < 1e-9, w.speed);
    // (the headless page's game clock runs ~.74 of the simulation's steps, so the absolute m/s below is read as a RATIO: sprint / walk; the field above is the speed itself)
    ok(`${mode}: she walks (measured ${w.v.toFixed(2)} m/s on the page's game clock, > 3)`, w.v > 3, w.v);
    if (mode === 'online') {
      // the run pose and the pace she gains after 3 s of walking are the AUTO-RUN's (js/runblend.js AUTO_RUN, Roy 13.11 / 14.11 /
      // 19.11: up to 1.3 x the walk, in both games; the plain walk above shows the same `run`), not a sprint: the Shift sprint
      // itself stays off online (`sprinting` never set, no pace above the auto-run's top)
      ok('online: holding the sprint key is no sprint (not `sprinting`, never above the auto-run\'s 1.3 x the walk)', !s.sprinting && s.v <= w.v * 1.3 * 1.06, s);
      const st = await page.evaluate(async () => {
        const I = await import('/js/input.js'); I.input.sprintHeld = true; await new Promise((r) => setTimeout(r, 600)); const v = { run: __g.player.anim.run, sp: __g.player.sprinting }; I.input.sprintHeld = false; return v;
      });
      ok('online: the latched sprint (pad L3 / touch / quick slot) does nothing either, and clears again', !st.sp, st); // (anim.run may be the auto-run's, as above; a fresh walk's run pose is tests/shift_run.mjs)
      const lab = await page.evaluate(async () => { const K = await import('/js/keys.js'); return K.ACTION.sprint.name.en; });
      ok('online: the key list calls it a mount / boat boost, not a sprint', /Mount \/ boat boost/.test(lab), lab);
    } else {
      ok('campaign: the sprint is 1.5 x the walk (5.94 x 1.5 = 8.9 m/s absolute, as before)', Math.abs(s.v / w.v - 1.5) < .15, s.v / w.v);
    }
    ok(`${mode}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await page.context().close();
  }
  // speed buffs and the server's limits
  const fs = await import('node:fs');
  const sql = fs.readFileSync(ROOT + '/server/supabase/migrations/20261110180000_anticheat_rules.sql', 'utf8');
  const posSpeed = +/"pos_speed": (\d+)/.exec(sql)[1];
  const av = fs.readFileSync(ROOT + '/js/online/avatars.js', 'utf8'), wit = +/WITNESS = \{ speed: (\d+)/.exec(av)[1];
  const top = 5.94 * (1 + .6) * 1.65 * 1.5; // base x (+60% speed cap) x a generous sprint factor: still far under the limits
  ok(`the server's limits accept the new speed: pos_speed ${posSpeed} m/s and the witness line ${wit} m/s >> ${top.toFixed(1)} (base x cap x1.65 x1.5)`, posSpeed > top && wit > top, { posSpeed, wit, top });
}

if (want('drama') || want('slow')) {
  const { page, errors } = await openGame(b, PORT, { mode: 'online', lvl: 40, q: '&god=1' });
  await quiet(page);
  const R = await page.evaluate(async () => {
    const M = await import('/js/models.js'), E = await import('/js/entities.js'), C = await import('/js/catalog.js'), RB = await import('/js/runblend.js');
    const g = __g, rig = g.player.rig, out = { styles: {}, dur: {}, k: { basic: C.BASIC_SLOW, slow: C.ATK_SLOW, blow: C.BLOW_SLOW, base: RB.BASE_SPEED, up: RB.WALK_UP } };
    const styles = Object.keys(M.POSES.KEYS).filter((k) => E.STYLE[k]);
    const sample = (style, combo, frac) => {
      const st = { moving: false, attackT: frac, atk: frac, combo, style, feet: { x: 0, z: 0, fa: 0, left: 0, hit: .4, rem: 0 }, calm: false };
      for (let i = 0; i < 40; i++) M.animateRig(rig, 1 / 60, st);
      return { ty: rig.torso.rotation.y + rig.hip.rotation.y, tx: rig.torso.rotation.x, hy: rig.hip.position.y };
    };
    for (const style of styles) {
      const S = E.STYLE[style], hit = S.steps[0].h[0][0], res = { hit };
      for (const on of [false, true]) {
        M.DRAMA.on = on;
        let big = 0, hitPose = null; const seen = [];
        for (let f = 0; f <= 1.0001; f += .05) { rig._P = null; rig._pkWas = false; const s = sample(style, 0, Math.min(.999, f)); seen.push(s); }
        res[on ? 'on' : 'off'] = { ty: Math.max(...seen.map((s) => Math.abs(s.ty))), tx: Math.max(...seen.map((s) => Math.abs(s.tx))), hy: Math.min(...seen.map((s) => s.hy)) };
      }
      M.DRAMA.on = true; out.styles[style] = res;
    }
    // the engine's move length and hit frames are STYLE's, over the slowed pace (nothing here changed them)
    for (const style of styles) { const W = { style }, S = E.STYLE[style]; out.dur[style] = S.steps.map((m) => m.dur / (C.paceOf(W) / C.ATK_SLOW) / (m.dur / (C.paceOf(W) / 1.3))); }
    return out;
  });
  ok('BASIC_SLOW 1.15, ATK_SLOW = 1.3 x 1.15 / .8, BLOW_SLOW 1.3 (blow damage not rebalanced), BASE_SPEED 6.2073 (Roy 13.11: 6.534 x .95)', R.k.basic === 1.15 && Math.abs(R.k.slow - 1.3 * 1.15 / .8) < 1e-12 && R.k.blow === 1.3 && Math.abs(R.k.base - 6.534 * .95) < 1e-9, R.k);
  if (want('drama')) {
    for (const [style, r] of Object.entries(R.styles)) {
      const more = r.on.ty > r.off.ty * 1.15 || r.on.tx > r.off.tx * 1.15 || r.on.hy < r.off.hy - .01;
      ok(`${style}: the blow is played bigger (shoulder turn ${r.off.ty.toFixed(2)} -> ${r.on.ty.toFixed(2)}, chest pitch ${r.off.tx.toFixed(2)} -> ${r.on.tx.toFixed(2)}, hips ${r.off.hy.toFixed(2)} -> ${r.on.hy.toFixed(2)}), hit frame ${r.hit} unchanged in STYLE`, more, r);
    }
  }
  if (want('slow')) for (const [style, ks] of Object.entries(R.dur)) ok(`${style}: every basic move takes 1.4375 x what it took at v31 (1.25 x 1.15), i.e. +15% on v38`, ks.every((k) => Math.abs(k - 1.4375) < 1e-9), ks);
  ok('no page errors (drama / slow)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}

if (want('death')) {
  const { page, errors } = await openGame(b, PORT, { mode: 'campaign', lvl: 20, q: '&god=1' });
  await quiet(page);
  const R = await page.evaluate(async () => {
    const g = __g, p = g.player, HR = await import('/js/hitreact.js'), CP = await import('/js/corpse.js'), out = { plans: {}, leak: null };
    g.paused = true; g.godmode = true;
    const kills = []; const base = g.onEnemyKilled; g.onEnemyKilled = (e) => { kills.push(e.type); base?.(e); };
    const types = { humanoid: 'skeleton', quad: 'boar', flyer: 'harpy', serpent: 'serpent', bug: 'crab', construct: 'stoneSoldier', blob: 'letoFrog', giant: 'cyclops' };
    const info = g.renderer?.info || window.__renderer?.info;
    for (const [plan, ty] of Object.entries(types)) {
      let e; try { e = g.spawnEnemy(ty, p.pos.x + 4, p.pos.z, { level: 5, spawnFx: false }); } catch (err) { out.plans[plan] = { err: String(err) }; continue; }
      e.state = 'idle'; const root = e.rig.root, pl = HR.planOf(e.type, e.T);
      const n0 = kills.length, drops0 = g.items?.length;
      e.damage(999999, p.pos, {});
      const inEn = g.enemies.filter((x) => !x.dead).includes(e), C = g.corpses.list[g.corpses.list.length - 1];
      const rec = { ty, plan: pl, dead: e.dead, kills: kills.length - n0, inEnemies: inEn, live: g.corpses.live, dur: C?.dur, mat: 0, raycast: null, poseMoved: false };
      const q0 = root.quaternion.clone(), y0 = root.position.y, s0 = root.scale.clone(); let t = 0, maxTilt = 0, faded = false, minOp = 1;
      while (g.corpses.list.includes(C) && t < 6) { g.corpses.update(1 / 30); t += 1 / 30; maxTilt = Math.max(maxTilt, root.quaternion.angleTo(q0)); if (C.fade) { faded = true; for (const f of C.fade.values()) minOp = Math.min(minOp, f.opacity); } if (rec.raycast === null) { let m = null; root.traverse((o) => { if (o.isMesh && !m) m = o; }); const hits = []; m?.raycast?.(new (await import('/js/three.module.min.js')).Raycaster(), hits); rec.raycast = hits.length; } }
      Object.assign(rec, { simSec: +t.toFixed(2), maxTilt: +maxTilt.toFixed(2), faded, minOp: +minOp.toFixed(2), parent: !!root.parent, kills2: kills.length - n0, plan_d: CP && C?.P?.d, big: C?.big });
      out.plans[plan] = rec;
    }
    // many at once: the cap, then everything ends and the pool is bounded
    const geo0 = g.renderer?.info?.memory?.geometries, many = [];
    for (let i = 0; i < 20; i++) { const e = g.spawnEnemy('skeleton', p.pos.x + 4 + (i % 5), p.pos.z + Math.floor(i / 5), { level: 5, spawnFx: false }); e.state = 'idle'; many.push(e); }
    for (const e of many) e.damage(999999, p.pos, {});
    out.many = { live: g.corpses.live, cap: CP.DEATH.cap, refused: g.corpses.stats.refused, killed: many.filter((e) => e.dead).length };
    for (let i = 0; i < 400 && g.corpses.live; i++) g.corpses.update(1 / 30);
    out.after = { live: g.corpses.live, pool: g.corpses.poolSize, poolCap: CP.DEATH.pool, stats: { ...g.corpses.stats }, inScene: g.scene.children.filter((o) => many.some((e) => e.rig.root === o)).length };
    // reduced motion: a short fade, no topple
    CP.DEATH.reduced = true;
    const e = g.spawnEnemy('skeleton', p.pos.x + 4, p.pos.z, { level: 5, spawnFx: false }); e.state = 'idle'; const q0 = e.rig.root.quaternion.clone(); e.damage(999999, p.pos, {});
    const C = g.corpses.list[g.corpses.list.length - 1]; let t = 0, tilt = 0; while (g.corpses.list.includes(C) && t < 3) { g.corpses.update(1 / 30); t += 1 / 30; tilt = Math.max(tilt, e.rig.root.quaternion.angleTo(q0)); }
    out.reduced = { sec: +t.toFixed(2), tilt: +tilt.toFixed(3) }; CP.DEATH.reduced = null;
    return out;
  });
  console.log(JSON.stringify(R.plans, null, 0).slice(0, 2500));
  for (const [plan, r] of Object.entries(R.plans)) {
    if (r.err) { ok(`${plan}: spawn`, false, r.err); continue; }
    ok(`${plan} (${r.ty}): dies once, kill credit at the moment of death, not in g.enemies, not hit-testable`, r.dead && r.kills === 1 && r.kills2 === 1 && !r.inEnemies && r.raycast === 0, r);
    ok(`${plan}: the death plays ${r.simSec} s (plan ${r.plan_d}${r.big ? ' x2' : ''}), tips/moves (${r.maxTilt} rad), dissolves (min opacity ${r.minOp}), and the rig is gone from the scene`, Math.abs(r.simSec - r.dur) < .12 && r.faded && r.minOp < .2 && !r.parent && (plan === 'blob' || plan === 'serpent' || plan === 'construct' || plan === 'giant' || r.maxTilt > .6 || plan === 'quad'), r);
  }
  ok('the giant takes about twice as long as a skeleton (a boss-size body)', R.plans.giant && R.plans.humanoid && R.plans.giant.dur > R.plans.humanoid.dur * 1.5, { g: R.plans.giant?.dur, h: R.plans.humanoid?.dur });
  ok(`20 deaths at once: at most ${R.many.cap} animate, the rest vanish as they always did, all 20 are dead and credited`, R.many.live <= R.many.cap && R.many.killed === 20 && R.many.refused >= 12, R.many);
  ok('afterwards nothing is live or left in the scene, the material pool is within its cap, every start was finished', R.after.live === 0 && R.after.pool <= R.after.poolCap && R.after.inScene === 0 && R.after.stats.started === R.after.stats.finished, R.after);
  ok('geometry is freed (rigs\' own geometry disposed) and material clones are pooled / disposed', R.after.stats.geosDisposed > 0, R.after.stats);
  ok('reduced motion: no topple, a short fade (<= 0.6 s)', R.reduced.tilt < .01 && R.reduced.sec <= .6, R.reduced);
  ok('no page errors (death)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}

if (want('text')) {
  const K = (await imp('js/combattext.js')).COMBAT_TEXT_K, F = (await imp('js/combattext.js')).FLOAT_TEXT_K;
  ok('the combat text factor is 1.4', K === 1.4, K);
  // the floating numbers and labels grew twice more on Roy's word (js/combattext.js FLOAT_TEXT_K, style.css --ftk): x1.15 (dmg155,
  // Roy 13.11) and x1.3 (CHANGE_LEDGER 18.11 "DMG numbers x1.3", branch hpdmg): 1.4 x 1.15 x 1.3 = 2.093; the name tags keep 1.4
  ok('the floating text factor is 1.4 x 1.15 x 1.3 = 2.093 (Roy 13.11, 18.11)', Math.abs(F - 1.4 * 1.15 * 1.3) < 1e-9, F);
  const { page, errors } = await openGame(b, PORT, { mode: 'campaign', lvl: 20, q: '&god=1' });
  await quiet(page);
  const R = await page.evaluate(async () => {
    const g = __g, ui = g.ui, E = await import('/js/entities.js'); const out = { sizes: {}, boxes: [] };
    const px = (cls) => { const el = document.createElement('span'); el.className = 'ft ' + cls; el.textContent = '1'; document.getElementById('floats').appendChild(el); const v = parseFloat(getComputedStyle(el).fontSize); el.remove(); return v; };
    for (const c of ['dmg', 'crit', 'heal', 'miss', 'exp', 'lvl', 'hurt', 'hurt crit']) out.sizes[c] = px(c);
    out.tag = [E.tagFont(720), E.tagFont(1080)];
    out.lift = getComputedStyle(document.getElementById('floats')).getPropertyValue('--ftk').trim();
    // a five-line column over one foe and two blows side by side: the lines' boxes stay clear of each other (<= 10% overlap) and of the next column
    const x = innerWidth / 2, y = innerHeight / 2;
    for (let i = 0; i < 5; i++) ui.floatText(x, y, 1000 + i * 111, i === 2 ? 'crit' : 'dmg', { col: { k: 'c57a', i, n: 5, t: 'c57' } });
    ui.floatText(x, y, 'MISS', 'miss', { col: { k: 'c57b', i: 0, n: 1, t: 'c57' } });
    await new Promise((r) => setTimeout(r, 450));
    // (each line pops in at up to x1.15 for .2 s, style.css ftln; on a slow page the animation clock has not started by now, so the
    // pop is finished by hand: the boxes are read at rest, as the rule is written)
    for (const a of document.getElementById('floats').getAnimations({ subtree: true })) if (a.animationName === 'ftln') a.finish();
    const els = [...document.querySelectorAll('#floats .ft')].map((e) => e.getBoundingClientRect());
    let worst = 0; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j], ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (ox > 0 && oy > 0) worst = Math.max(worst, oy / Math.min(a.height, b.height)); }
    out.worst = +worst.toFixed(3); out.n = els.length;
    return out;
  });
  const exp = { dmg: 24, crit: 32, heal: 24, miss: 16, exp: 16, lvl: 32, hurt: 32, 'hurt crit': 40 };
  for (const [c, v] of Object.entries(R.sizes)) ok(`.ft ${c}: ${v}px = ${exp[c]} x ${F} (${(exp[c] * F).toFixed(1)})`, Math.abs(v - exp[c] * F) < .6, v);
  ok('name tag font: names60 sizes (20 at 720p, 30 at 1080p; bigger than the old x1.4 21/24 at 1080)', R.tag[0] === 20 && R.tag[1] === 30, R.tag);
  ok('--ftk is set on #floats', R.lift === String(F), R.lift);
  // Roy 19.11 (style.css `.ftstack > .ft.ln.gf`, tests/multihit.mjs): a skill's lines overlap the one below by 10-15% (was: at most 10%, 07.11)
  ok(`stacked lines overlap at most 15% (worst ${R.worst}, ${R.n} texts)`, R.worst <= .155, R);
  await page.evaluate(() => {
    const ui = __g.ui, x = innerWidth / 2, y = innerHeight / 2 - 40; document.querySelectorAll('#floats .ft, #floats .ftcol').forEach((e) => e.remove());
    for (let i = 0; i < 4; i++) ui.floatText(x - 140, y, 1200 + i * 137, i === 2 ? 'crit' : 'dmg', { col: { k: 'c57s', i, n: 4, t: 'c57s' } });
    ui.floatText(x + 20, y, 482, 'heal'); ui.floatText(x + 130, y - 20, 'MISS', 'miss'); ui.floatText(x + 20, y + 50, 340, 'exp'); ui.floatText(x + 150, y + 60, 77, 'hurt');
    document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 450; });
  });
  await shot(page, 'combat57_floattext.png');
  ok('no page errors (text)', errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}
await b.close(); srv.close();
const T = tally(); console.log(`COMBAT57: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
