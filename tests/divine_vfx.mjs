// Roy 06.12 (CAMPAIGN ONLY): the look of the 60 Divine Paths skills (js/divine/vfx.js the pooled pieces, js/divine/vfxshapes.js
//   the recipes per shape, Documentation/CAMPAIGN_SKILLS.md section 8). Roy 07.12: the casts are drawn with the online skills'
//   glow machinery (js/divine/glowfx.js: 16 pooled glow pieces + the shared particle draw) and vfx.js keeps the ground pieces
//   (51), so the pieces counted here are both pools' and the cap is 67. One campaign page, the high graphics tier (all layers on),
//   one target that cannot die; each of the 60 skills is cast once:
//     - no page error, every skill really casts;
//     - no pool leak: the pieces made stay within the cap, and after each cast the live pieces return to 0;
//     - every cast is wired: it shows pooled pieces or emits particles into the shared draw, and its body plays the shape's own
//       pose sequence (js/divine/choreo.js: the pose ids seen on her over the cast; a buff: on her upper body);
//     - the draw-call ceiling: the peak of renderer.info.render.calls of the world view (render.js renderHooks.post, the perf
//       HUD's own counter) over the whole cast stays <= 100, and no cast adds more than CAST_MAX draws to the idle scene.
//   PORT=9894 node tests/divine_vfx.mjs      (serves this folder itself; one Chromium; run under flock /tmp/chrome.lock; a small
//                                             480x300 view: the draw count does not depend on the size; ~15 min here)
//   ONLY=CP-021,CP-059 limits the sweep; TRAIL=0 runs it without the cast's blade trail (?cptrail=0).
const { serve, ROOT, browserUp } = await import('./jobs_testkit.mjs');
const R = await import('../js/divine/registry.js');
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info === undefined ? '' : '  ' + JSON.stringify(info).slice(0, 600)}`); };
const PORT = +(process.env.PORT || 9894), CEIL = 100, CAST_MAX = +(process.env.CAST_MAX || 20), CAP = 67;
const ids = (process.env.ONLY ? process.env.ONLY.split(',') : R.SKILLS_CP.map((s) => s.id));
const srv = await serve(ROOT, PORT), browser = await browserUp();
const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 300)));
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&god=1&gfx=high&diff=hero&hour=11&lang=en&story=ch2&place=elaia&dx=45&dz=10&dpseed=T7${process.env.TRAIL === '0' ? '&cptrail=0' : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.divine, null, { timeout: 600000 });

// the stage: dry, flat land outside the town's peace, no spawns, one hound that cannot die, the draw counter
const stage = await page.evaluate(async () => {
  const g = __g, W = g.world, p = g.player, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500);
  { const x0 = p.pos.x, z0 = p.pos.z; let done = false;
    for (let r = 90; r <= 260 && !done; r += 30) for (let k = 0; k < 12 && !done; k++) { const x = x0 + Math.cos(k * .524) * r, z = z0 + Math.sin(k * .524) * r; let dry = true;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (W.depthAt(x + i * 9, z + j * 9) > 0) dry = false; if (!dry) continue;
      const ys = [W.ground(x, z), W.ground(x + 8, z), W.ground(x, z + 8), W.ground(x - 8, z), W.ground(x, z - 8)]; if (Math.max(...ys) - Math.min(...ys) > .8) continue;
      await g.teleport(x, z); await wait(2500); if (!g.townPeace && !p.swimming) done = true; } }
  for (let i = 0; i < 240 && g.cutscene; i++) { const b = document.querySelector('.choices button'); if (b && b.offsetParent) b.click(); else g.ui._adv?.(); await wait(300); }
  if (g.spawner) g.spawner.update = () => {};
  for (const e of g.enemies) { e.dead = true; if (e.rig?.root) e.rig.root.visible = false; }
  const C = window.__dv = { calls: 0, max: 0 };
  (await import('/js/render.js')).renderHooks.post.push((Rr) => { if (Rr === g.R) { C.calls = Rr.renderer.info.render.calls; if (C.calls > C.max) C.max = C.calls; } });
  const e = C.foe = g.spawnEnemy('hound', p.pos.x + 3, p.pos.z + 3, { level: 60, spawnFx: false }); e.stunT = 1e6; e.hp = e.hpMax = 1e9;
  // the scene at rest: under the ceiling and the same draw count for a second (a new rig draws piece by piece until its batch
  // is built), at most 60 s
  let last = -1, same = 0; for (let i = 0; i < 600 && same < 10; i++) { await wait(100); if (C.calls < 100 && Math.abs(C.calls - last) <= 1) same++; else { same = 0; last = C.calls; } }
  return { idle: C.calls, town: !!g.townPeace, swim: !!p.swimming, tier: (await import('/js/divine/vfx.js')).stats(), glow: (await import('/js/divine/glowfx.js')).stats() };
});
console.log('      stage', JSON.stringify(stage));
ok('the stage: outside the town, on dry land, the scene at rest under the ceiling', !stage.town && !stage.swim && stage.idle > 0 && stage.idle < CEIL, stage);

const rows = [];
for (let n = 0; n < ids.length; n++) {
  const r = await page.evaluate(async ({ id, n }) => {
    const g = __g, p = g.player, H = g.hero, C = window.__dv, e = C.foe, VX0 = await import('/js/divine/vfx.js'), GL = await import('/js/divine/glowfx.js'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const s = g.divine.BY.get(id);
    const VX = { stats: () => { const a = VX0.stats(), b = GL.stats(); return { live: a.live + b.live, made: a.made + b.made, cap: a.cap + b.cap, puts: b.puts }; } };
    p.skillT = -1; p.roll = -1; p.atk = -1; p.facing = n % 2 ? 0.6 + Math.PI : 0.6; // (every second cast faces back: the dashes stay on the flat patch)
    const fx = Math.sin(p.facing), fz = Math.cos(p.facing); e.pos.x = p.pos.x + fx * 3; e.pos.z = p.pos.z + fz * 3; e.hp = e.hpMax = 1e9; e.dead = false; e.stunT = 1e6;
    await wait(250);
    if (!H.skills.includes(id)) H.skills.push(id); p.st = p.stMax; H.gcd = 0; H.cds[id] = 0;
    const idle = C.calls, live0 = VX.stats().live, puts0 = VX.stats().puts, poses = new Set(); C.max = 0;
    const t0 = g.time, cast = g.castSkillId(id); let liveMax = 0;
    // the cast and its afterglow: until the hero is free and no piece lives (a buff / a field holds pieces for its duration)
    const tMax = 6 + (s.dur || 0) + (s.ticks || 0) * .4;
    for (;;) { await wait(50); const st = VX.stats(); if (p.anim?.skill?.id) poses.add(p.anim.skill.id); if (st.live > liveMax) liveMax = st.live; const t = g.time - t0; if (t > tMax || (t > .6 && st.live === 0 && !(p.skillT >= 0))) break; }
    const st = VX.stats();
    return { id, shape: s.shape, role: s.role, cast, idle, peak: C.max, live0, liveMax, liveEnd: st.live, made: st.made, cap: st.cap, puts: st.puts - puts0, poses: [...poses], t: +(g.time - t0).toFixed(1) };
  }, { id: ids[n], n });
  rows.push(r);
  console.log(`      ${r.id} ${(r.role + '/' + r.shape).padEnd(20)} cast ${r.cast}  draws idle ${r.idle} peak ${r.peak} (+${r.peak - r.idle})  pieces peak ${r.liveMax} end ${r.liveEnd} particles ${r.puts}  poses ${r.poses.join('>')}  ${r.t}s`);
}
const noCast = rows.filter((r) => r.cast === false).map((r) => r.id), leak = rows.filter((r) => r.liveEnd !== 0).map((r) => [r.id, r.liveEnd]);
const over = rows.filter((r) => r.peak > CEIL).map((r) => [r.id, r.peak]), heavy = rows.filter((r) => r.peak - r.idle > CAST_MAX).map((r) => [r.id, r.peak - r.idle]);
const top = rows.slice().sort((a, b) => (b.peak - b.idle) - (a.peak - a.idle))[0], busiest = rows.slice().sort((a, b) => b.liveMax - a.liveMax)[0];
ok(`all ${ids.length} skills cast`, !noCast.length, noCast);
ok('every cast shows pooled pieces or particles of the shared draw (the look is wired for every shape)', rows.every((r) => r.liveMax > 0 || r.puts > 0), rows.filter((r) => !r.liveMax && !r.puts).map((r) => r.id));
ok('every cast poses her body (choreo.js: a pose seen on her during each cast, a buff on her upper body)', rows.every((r) => r.poses.length > 0), rows.filter((r) => !r.poses.length).map((r) => r.id));
ok('no pool leak: after each cast the live pieces return to 0', !leak.length, leak);
ok(`the pools never grow: pieces made <= the cap (${CAP})`, rows.every((r) => r.made <= r.cap && r.cap === CAP), rows.at(-1) && [rows.at(-1).made, rows.at(-1).cap]);
ok(`the draw-call ceiling: every cast's peak <= ${CEIL} draws in the world view`, !over.length, over);
ok(`no cast adds more than ${CAST_MAX} draws to the scene at rest`, !heavy.length, heavy);
console.log(`      heaviest cast: ${top.id} ${top.shape} idle ${top.idle} peak ${top.peak} (+${top.peak - top.idle}); most pieces at once: ${busiest.id} ${busiest.shape} ${busiest.liveMax} of ${busiest.cap}`);
ok('no page error', !errors.length, errors);
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close?.(); process.exit(fail ? 1 : 0);
