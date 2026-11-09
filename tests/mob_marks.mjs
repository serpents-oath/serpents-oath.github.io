// Roy 3.11: (1) "if you need to kill a specific monster, up to level 20 at least, it should really mark the monster, not only
// the area" (js/mobmarks.js, js/quests.js Quests.markGoals / markHit); (2) "enlarge the HP bar by 50% so it looks nice, and
// make the name read a bit better" (js/entities.js plate / tagPass, style.css .rt-hp / .rt-name).
// Runs the real game in headless Chromium, campaign and BETA ONLINE:
//   rule    every monster of a kill quest is marked exactly when the quest's own kill count (Quests.onKill) would count it:
//           the asked kinds (isKind: online the land's boars by T.obBody too), inside the quest's grounds, never another
//           player's own quarry; others (a wolf, a boar far outside) are not; a hunt (collect) quest marks its quarry until
//           she has what it asks; a quest over level 20 marks nothing; a finished step's marks go
//   draw    all the arrows are one InstancedMesh: one draw call for any number of marks, none with none marked
//   look    the monsters' HP plate stays 1.6 x .4 m (the +50% was for a party member's bar) drawn at 72 x 18 texels; the name tag is bold, 20 px at 720 lines
//           and 30 at 1080 (names60); online the bar over a player is 72 x 9 (party) / 54 x 6 (others), the name 700 weight
//   PORT=10810 node tests/mob_marks.mjs [campaign] [online]      (a static server serving this folder on PORT)
// Prints one line per check and "MOB_MARKS: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 10810);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q, W = 1280, H = 720) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await page.waitForTimeout(3000);
  return { page, ctx, errors };
}
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

async function run(tag, q, online) {
  const { page, ctx, errors } = await boot(q);
  // the scene: the Elaia boar quest taken; boars by her, a wolf, a boar far outside the quest's grounds, another player's own boar
  const setup = await page.evaluate(async () => {
    const g = __g, P = g.player.pos;
    for (const e of [...g.enemies]) { e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent(); } g.enemies.length = 0;
    g.quests.begin('q_boars', 'x');
    const still = (e) => { e.update = ((u) => function () { this.state = 'idle'; return u.call(this, 0); })(e.update); return e; };
    const mk = (t, dx, dz) => still(g.spawnEnemy(t, P.x + dx, P.z + dz, { level: 3, spawnFx: false }));
    const S = { boars: [mk('boar', 4, -5), mk('boar', -4, -6), mk('boar', 7, -9)], wolf: mk('wolf', 0, -9), priv: mk('boar', -6, -3) };
    S.priv.netPriv = true; S.priv._netSpawned = true;
    window.__mm = S;
    return { lvl: g.quests.levelOf('q_boars'), goals: g.quests.markGoals().length };
  });
  ok(`${tag}: the boar quest is level 20 or under and gives one goal`, setup.lvl <= 20 && setup.goals === 1, setup);
  await page.waitForTimeout(400); await frames(page, 4);
  // the marks against the kill count itself: onKill on a copy of the quest state
  const r = await page.evaluate(async () => {
    const g = __g, S = window.__mm, M = await import('/js/mobmarks.js'), st = M.mobMarkState();
    const counts = (e) => { const a = g.quests.act.q_boars, n0 = a.n, adv = g.quests.advance; let c = false; g.quests.advance = () => { c = true; }; try { a.n = 0; g.quests.onKill(e); c = c || a.n > 0; } finally { a.n = n0; g.quests.advance = adv; } return c; };
    const all = g.enemies.filter((e) => !e.dead);
    const rows = all.map((e) => ({ type: e.type, priv: !!e.netPriv, marked: st.marked.includes(e), counts: e.netPriv ? false : counts(e) }));
    return { rows, n: st.marked.length, count: st.mesh.count, vis: st.mesh.visible, inScene: g.scene.children.filter((o) => o.name === 'mobmarks').length, inst: !!st.mesh.isInstancedMesh };
  });
  ok(`${tag}: every boar she may count is marked, and only those`, r.rows.every((x) => x.marked === x.counts) && r.n === 3, r.rows);
  ok(`${tag}: the wolf is not marked; another player's own boar is not`, r.rows.filter((x) => x.type === 'wolf' || x.priv).every((x) => !x.marked));
  ok(`${tag}: the marks are one InstancedMesh in the scene (${r.count} instances)`, r.inst && r.inScene === 1 && r.vis && r.count === 3, r);
  // a boar far outside the grounds: the kill count ignores it, so does the mark
  const far = await page.evaluate(async () => {
    const g = __g, M = await import('/js/mobmarks.js'), goals = g.quests.markGoals(), G = goals[0], e = window.__mm.boars[0], x0 = e.pos.x, z0 = e.pos.z;
    e.pos.x = G.c.x + G.r + 30; e.pos.z = G.c.z; const hit = g.quests.markHit(goals, e); e.pos.x = x0; e.pos.z = z0;
    return { hit, inside: g.quests.markHit(goals, e) };
  });
  ok(`${tag}: a boar outside the quest's grounds is not marked, inside it is`, !far.hit && far.inside, far);
  // the draw calls: the marks on, then off (the quest's level pushed over 20 for a moment)
  const dc = await page.evaluate(async () => {
    const g = __g, R = g.R, info = R.renderer.info, M = await import('/js/mobmarks.js'), Q = (await import('/js/quests.js')).QUESTS.find((q) => q.id === 'q_boars');
    // the draw calls the marks make in a frame: every renderBufferDirect for the marks' mesh (the rest of the frame's calls,
    // streaming chunks and new rigs, wander by dozens between frames and say nothing about the marks)
    const ren = R.renderer, rbd = ren.renderBufferDirect; let mine = 0, all = 0;
    ren.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { all++; if (obj?.name === 'mobmarks') mine++; return rbd.apply(this, arguments); };
    const calls = async () => { const v = []; for (let i = 0; i < 4; i++) { await new Promise((r) => requestAnimationFrame(r)); mine = 0; R.render(g.scene); v.push(mine); } return Math.max(...v); };
    // (first every rig past its first frames, rigbatch.js WATCH: until then a new monster draws part by part, hundreds of calls)
    const rb = await import('/js/rigbatch.js'), t0 = performance.now(); while (rb.rigBatchStats().watching && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 500));
    const on = await calls(), onN = M.mobMarkState().marked.length;
    const lv = Q.lvl; Q.lvl = 21; await new Promise((r) => setTimeout(r, 400)); const off = await calls(), offN = M.mobMarkState().marked.length, offGoals = g.quests.markGoals().length; Q.lvl = lv;
    await new Promise((r) => setTimeout(r, 400)); const on2 = await calls();
    ren.renderBufferDirect = rbd;
    return { on, off, on2, onN, offN, offGoals, back: M.mobMarkState().marked.length };
  });
  ok(`${tag}: a quest over level 20 marks nothing; back at its level the marks return`, dc.offGoals === 0 && dc.offN === 0 && dc.back === 3, dc);
  ok(`${tag}: ${dc.onN} marks are one draw call (none marked: none)`, dc.on === 1 && dc.on2 === 1 && dc.off === 0, dc);
  // the step finished: the marks go
  const done = await page.evaluate(async () => {
    const g = __g, M = await import('/js/mobmarks.js'), a = g.quests.act.q_boars; a.n = 4; const e = window.__mm.boars[0];
    e.dead = true; g.quests.onKill(e);
    await new Promise((r) => setTimeout(r, 500)); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { goals: g.quests.markGoals().length, marked: M.mobMarkState().marked.length, vis: M.mobMarkState().mesh.visible };
  });
  ok(`${tag}: once the five are down the marks go (and the mesh hides)`, done.goals === 0 && done.marked === 0 && !done.vis, done);
  // a hunt: the smith's wolf pelts; wolves marked until she carries three
  const hunt = await page.evaluate(async () => {
    const g = __g, M = await import('/js/mobmarks.js');
    g.quests.begin('q_smith', 'x'); const goals = g.quests.markGoals(), w = window.__mm.wolf, b = window.__mm.boars[1];
    const a = { goal: goals.some((G) => G.types.includes('wolf')), wolf: g.quests.markHit(goals, w), boar: g.quests.markHit(goals, b) };
    g.give('wolf_pelt', 3); a.after = g.quests.markGoals().filter((G) => G.types.includes('wolf')).length;
    return a;
  });
  ok(`${tag}: a hunt quest marks its quarry (wolves, not boars) until she has what it asks`, hunt.goal && hunt.wolf && !hunt.boar && hunt.after === 0, hunt);
  // the look: the plate, the name
  const look = await page.evaluate(async () => {
    const g = __g, E = await import('/js/entities.js'), e = window.__mm.boars[2];
    e.hp = e.maxHp * .5; e.updateBar?.();
    await new Promise((r) => setTimeout(r, 300));
    const tag = [...document.querySelectorAll('#nametags span')].find((s) => s.style.display !== 'none' && s.textContent && !/^\d+$/.test(s.textContent));
    const cs = tag ? getComputedStyle(tag) : null;
    return { sx: e.bar.scale.x, sy: e.bar.scale.y, tw: e.bar.material.map.image.width, th: e.bar.material.map.image.height, font: E.tagFont(720), font1080: E.tagFont(1080), weight: cs?.fontWeight, size: cs?.fontSize, op: tag?.style.opacity };
  });
  ok(`${tag}: the monsters' HP plate is 1.6 x .4 m, 72 x 18 texels`, look.sx === 1.6 && Math.abs(look.sy - .4) < 1e-9 && look.tw === 72 && look.th === 18, look);
  ok(`${tag}: the name is bold, 20 px at 720 lines and 30 at 1080 (names60; was 15 / 17)`, look.font === 20 && look.font1080 === 30 && (!look.weight || +look.weight >= 700) && (!look.size || look.size === '20px'), look);
  if (online) {
    const css = await page.evaluate(() => {
      const d = document.createElement('div'); d.innerHTML = '<div class="rt-tag party"><b class="rt-name">X</b></div>';
      (document.getElementById('rt-over') || document.body).appendChild(d); // (#rt-over carries --nm-fs: overhead.js, entities.js playerFont)
      const n = d.querySelector('.rt-name'), cs = getComputedStyle(n);
      const out = { weight: cs.fontWeight, size: cs.fontSize, stroke: cs.webkitTextStrokeWidth, hpRules: !!document.querySelector('.rt-hp'), hpEl: !!window.__g && !!document.querySelector('#rt-over .rt-hp') }; d.remove(); return out;
    });
    ok(`${tag}: the name over a player is heavy (800) and 20-32 px (names60: 23 at 720 lines; was 18-20) with a dark stroke; no HP bar element over players`, +css.weight >= 800 && parseFloat(css.size) >= 20 && parseFloat(css.size) <= 32 && parseFloat(css.stroke) >= 2 && !css.hpEl, css);
  }
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

const BASE = 'play=1&nohow=1&nosave=1&god=1&lang=en&place=elaia&hour=15&lvl=6';
if (want('campaign')) await run('campaign', `${BASE}&story=ch1&done=c1_card`, false);
if (want('online')) await run('online', `${BASE}&mode=online&story=ch2`, true);
await browser.close();
console.log(`MOB_MARKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
