// v31b (Roy 27.10): the hit effect on a monster, delicate and at the contact point, five styles to choose from (js/hitfx.js).
// Runs the real game in headless Chromium:
//   sheet   for each of the 5 styles: a sword hit on a boar and on a stone soldier, close side camera, daylight, three frames
//           (impact, +50 ms, +120 ms); one sheet per style and an overview of all five (/mnt/project-files/serpents-oath/v31b/hitfx/)
//   colour  Roy picked 5 (28.10): the first version beside its red-and-blue variants (hitfx-5-colour.png)
//   contact the contact point lies between her and the monster, on its body (its radius +-0.3 m) and at body height, for blows
//           from every side, a swing, a skill from her, an ally, a shot; on several kinds of monster
//   cubes   a blow on a monster throws no cube particle (entities.js Particles) in any style; the guard and shield glances neither
//   leaks   each style: 200 hits, everything cleaned up after (no live part, every sprite back in the pool, the pool bounded)
//   switch  the default style, ?hitfx=N, the low tier throwing fewer parts
//   online  the same on the BETA ONLINE page (mode=online; no sign-in: the effect made there against a stand-in monster)
//   PORT=9471 node tests/hitfx.mjs [sheet|colour|contact|cubes|leaks|switch|online ...]   (a static server serving this folder on PORT)
// Prints one line per check and "HITFX: n passed, m failed"; exits 1 on any failure.
import fs from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9471);
const OUT = process.env.SHOTS || '/mnt/project-files/serpents-oath/v31b/hitfx';
const CELLS = OUT + '/cells';
fs.mkdirSync(CELLS, { recursive: true });
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
async function boot(q, play = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort()); // (no internet in a test)
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { const m = String(e.stack || e); if (!(/reading 'isReady'/.test(m) && /three\.module/.test(m))) errors.push(m); console.log('PAGEERROR', m.slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  if (!play) { await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 600000 }); return { page, errors, ctx }; }
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && __g.hitFx, null, { timeout: 600000 });
  await sleep(1500);
  return { page, errors, ctx };
}
const raf = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// ---- the preview sheets
const MONS = [['boar', 'Boar'], ['stoneSoldier', 'Stone soldier']];
const FRAMES = [[0, 'impact'], [.05, '+50 ms'], [.12, '+120 ms']];
const NAMES = { 1: 'Slash streak', 2: 'Needle sparks', 3: 'Impact star + ring', 4: 'Crescent + material puff', 5: 'Anime rays' };
// colour: Roy picked 5 (28.10): the first version beside the red-and-blue variants (hitfx.js RAYS5), to hitfx-5-colour.png
async function sheet(page, colour = false) {
  const H5 = await page.evaluate(async () => { const HF = await import('./js/hitfx.js'); return { def: HF.RAYS5_DEFAULT, keys: Object.keys(HF.RAYS5) }; });
  const ROWS = colour ? [{ id: '5before', s: 5, rays: 'classic', name: '5 before (27.10)' }, ...H5.keys.filter((v) => v !== 'classic').map((v) => ({ id: '5' + v, s: 5, rays: v, name: `5${v}${v === H5.def ? ' (default)' : ''}` }))]
    : [1, 2, 3, 4, 5].map((s) => ({ id: String(s), s, rays: null }));
  // a sword in her hand, the world held still, the UI and the numbers off
  await page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player, W = await import('./js/weapons.js'), RD = await import('./js/render.js');
    window.__tier0 = RD.GFX.tier; RD.GFX.tier = 'high'; // (the sheets show the full effect: a headless browser picks the low tier)
    const id = Object.keys(W.WEAPONS).find((k) => W.WEAPONS[k].style === 'blade' && /sword|xiphos|kopis/i.test(k + ' ' + (W.WEAPONS[k].name?.en || W.WEAPONS[k].name || ''))) || Object.keys(W.WEAPONS).find((k) => W.WEAPONS[k].style === 'blade');
    if (!H.weapons.includes(id)) H.weapons.push(id); p.equip(id); p.wearGear();
    g.godmode = true; g.paused = true; for (const e of g.enemies) e.dispose(); g.enemies = [];
    g.floatAt = () => {}; document.querySelector('#ui')?.style.setProperty('visibility', 'hidden');
    window.__wid = id;
  });
  const cells = [];
  for (const { id, s, rays } of ROWS) for (const [type] of MONS) {
    const box = await page.evaluate(async ([s, type, rays]) => {
      const g = __g, p = g.player, THREE = await import('./js/three.module.min.js'), M = await import('./js/models.js');
      for (const e of g.enemies) e.dispose(); g.enemies = []; g.hitFx.clear(); g.cfx.clear(); g.fx.clear();
      g.hitFx.style = s; window.__rays0 ??= g.hitFx.rays; g.hitFx.rays = rays || window.__rays0;
      // she faces +x, the monster a pace in front of her, side-on to the camera
      const e = g.spawnEnemy(type, p.pos.x + 1.25 + 0, p.pos.z, { level: g.hero.level, spawnFx: false }); window.__e = e;
      const gap = (e.radius || .5) + 1.05; e.pos.x = p.pos.x + gap; e.pos.z = p.pos.z; e.snapGround(); e.state = 'idle'; e.home?.copy(e.pos);
      e.facing = -Math.PI / 2; // (facing her: side-on to the camera)
      for (let i = 0; i < 20; i++) { e.update(1 / 60); e.pos.x = p.pos.x + gap; e.pos.z = p.pos.z; e.facing = -Math.PI / 2; e.state = 'idle'; e.sync(); }
      e.bar.visible = false;
      p.facing = Math.PI / 2; p.sync();
      // her first sword cut, up to the moment it lands (the rig animated, the blade's edge tracked as the game does)
      const st = p.style, Mv = st.steps[0], at = Mv.h[0][0];
      p.atk = 0; p.move = Mv; p.combo = 0;
      for (let k = 0; k <= at + 1e-6; k += at / 14) { p.anim.attackT = k; p.anim.combo = Mv.pose ?? 0; p.anim.move = null; p.anim.style = p.W.style; p.anim.moving = false; M.animateRig(p.rig, 1 / 60, p.anim); p.sync(); g.cfx.update(1 / 60, g.R.camera); }
      // the camera: side-on, a little above and in front, close (the game camera's near plane is 4 m)
      const h = e.T.height || 1.8, mid = new THREE.Vector3((p.pos.x + e.pos.x) / 2, p.pos.y + Math.max(1, h * .5), p.pos.z), cam = g.R.camera, d = type === 'boar' ? 4.6 : 5.2;
      cam.position.set(mid.x - .9, mid.y + 1.1, mid.z + d); cam.lookAt(mid); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      // the blow, through the game's own damage (a plain cut, under 10% of its life)
      e.hp = e.maxHp; e.damage(Math.max(1, e.maxHp * .06), p.pos, { noLevel: true, style: p.W.style });
      e.restoreMats?.(); e.flashT = 0; // (its one-frame white flash off, so the effect itself shows)
      g.hitFx.update(1 / 120);
      const v = (g.hitFx.last || mid).clone().lerp(mid, .35).project(cam), cx = (v.x + 1) / 2 * innerWidth, cy = (1 - v.y) / 2 * innerHeight, S = 420;
      return { x: Math.round(Math.max(0, Math.min(1280 - S, cx - S / 2))), y: Math.round(Math.max(0, Math.min(720 - S, cy - S / 2))), width: S, height: S };
    }, [s, type, rays]);
    const shots = [];
    let tNow = 1 / 120;
    for (const [tt, label] of FRAMES) {
      if (tt > tNow) { await page.evaluate((dt) => { const g = __g; let left = dt; while (left > 1e-6) { const s = Math.min(1 / 60, left); g.hitFx.update(s); left -= s; } }, tt - tNow); tNow = tt; }
      await raf(page); await raf(page);
      const f = `${CELLS}/s${id}-${type}-${label.replace(/[^a-z0-9]/gi, '')}.png`;
      await page.screenshot({ path: f, clip: { x: box.x, y: box.y, width: box.width, height: box.height }, timeout: 240000 });
      shots.push({ f, label });
    }
    const live = await page.evaluate(() => { const r = __g.hitFx.count(); __e.dispose(); __g.enemies = []; __g.hitFx.clear(); return r; });
    cells.push({ id, s, type, shots, live });
  }
  await page.evaluate(async () => { const g = __g; g.paused = false; document.querySelector('#ui')?.style.removeProperty('visibility'); (await import('./js/render.js')).GFX.tier = window.__tier0; });
  const img = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const sp = await browser.newPage({ viewport: { width: 1400, height: 600 } });
  const shoot = async (html, path) => { await sp.setContent(html); await sleep(300); const h = await sp.evaluate(() => Math.ceil(document.body.getBoundingClientRect().bottom) + 4); const w = await sp.evaluate(() => Math.ceil(document.body.scrollWidth)); await sp.setViewportSize({ width: w, height: h }); await sp.screenshot({ path }); };
  const css = 'margin:0;background:#1a1612;font:14px sans-serif;color:#efe2c4;display:inline-block';
  if (colour) { // style 5: before, and the colour variants, one row each
    await page.evaluate(() => { __g.hitFx.rays = window.__rays0; });
    await shoot(`<html><body style="${css}"><div style="padding:10px 14px;font-size:20px">Hit effect 5 (anime rays): before, and with red and blue, denser (sword cut; impact, +50 ms, +120 ms; boar | stone soldier)</div>
      ${ROWS.map((r) => `<div style="display:flex;gap:4px;padding:0 10px 8px;align-items:center"><div style="width:150px"><b style="font-size:30px;color:#ffd77a">${r.name.split(' ')[0]}</b><br>${r.name.split(' ').slice(1).join(' ')}<br><span style="color:#b8a888;font-size:12px">?hitfx=5${r.rays === 'classic' ? '&hitfx5=classic' : '&hitfx5=' + r.rays}</span></div>${cells.filter((c) => c.id === r.id).map((c, j) => c.shots.map((x) => `<img src="${img(x.f)}" style="width:220px;height:220px;${j && x === c.shots[0] ? 'margin-left:10px;' : ''}">`).join('')).join('')}</div>`).join('')}</body></html>`, `${OUT}/hitfx-5-colour.png`);
    await sp.close();
    ok(`colour sheet: ${ROWS.length} versions of 5 x 2 monsters x 3 frames shot`, cells.length === ROWS.length * 2 && cells.every((c) => c.shots.length === 3));
    return;
  }
  // one sheet per style: two rows (boar, stone soldier), three frames each
  for (const s of [1, 2, 3, 4, 5]) {
    const rows = cells.filter((c) => c.s === s);
    await shoot(`<html><body style="${css}"><div style="padding:10px 14px;font-size:20px"><b style="font-size:28px;color:#ffd77a">${s}</b> &nbsp;${NAMES[s]} <span style="color:#b8a888;font-size:14px">(?hitfx=${s}) sword cut, close side camera, daylight</span></div>
      ${rows.map((c) => `<div style="display:flex;gap:6px;padding:0 10px 8px;align-items:center"><div style="width:110px">${MONS.find((m) => m[0] === c.type)[1]}</div>${c.shots.map((x) => `<div><img src="${img(x.f)}" style="width:330px;height:330px;display:block"><div style="text-align:center;color:#b8a888">${x.label}</div></div>`).join('')}</div>`).join('')}</body></html>`, `${OUT}/hitfx-${s}.png`);
  }
  // the overview: one row per style, numbered; boar then stone soldier, three frames each
  await shoot(`<html><body style="${css}"><div style="padding:10px 14px;font-size:20px">Hit effect: five options (sword cut; impact, +50 ms, +120 ms; boar | stone soldier)</div>
    ${[1, 2, 3, 4, 5].map((s) => `<div style="display:flex;gap:4px;padding:0 10px 8px;align-items:center"><div style="width:120px"><b style="font-size:40px;color:#ffd77a">${s}</b><br>${NAMES[s]}</div>${cells.filter((c) => c.s === s).map((c, j) => c.shots.map((x) => `<img src="${img(x.f)}" style="width:196px;height:196px;${j && x === c.shots[0] ? 'margin-left:10px;' : ''}">`).join('')).join('')}</div>`).join('')}</body></html>`, `${OUT}/hitfx-options.png`);
  await sp.close();
  ok(`sheet: 5 styles x 2 monsters x 3 frames shot`, cells.length === 10 && cells.every((c) => c.shots.length === 3), cells.map((c) => `${c.s}/${c.type}:${c.live.live}`).join(' '));
}

// ---- the contact point: between her (or what struck) and the monster, on its body, at body height
async function contact(page) {
  const R = await page.evaluate(async () => {
    const g = __g, p = g.player, THREE = await import('./js/three.module.min.js'), HF = await import('./js/hitfx.js');
    g.godmode = true; g.paused = true; for (const e of g.enemies) e.dispose(); g.enemies = [];
    const out = [];
    const kinds = ['boar', 'stoneSoldier', 'wolf', 'skeleton', 'centaur', 'lion', 'scorpion', 'harpy'];
    for (const type of kinds) {
      for (let k = 0; k < 8; k++) {
        const e = g.spawnEnemy(type, p.pos.x + 30, p.pos.z + 30, { level: g.hero.level, spawnFx: false });
        e.state = 'idle'; e.facing = k * .7; e.update(1 / 60); e.facing = k * .7; e.sync();
        const r = e.radius ?? .5, a = k * Math.PI / 4, dist = r + 1.1;
        // who strikes: k 0-3 her (moved there: a swing, then a skill from her), 4-5 an ally / a shot from that side, 6-7 her again
        const from = new THREE.Vector3(e.pos.x + Math.sin(a) * dist, e.pos.y, e.pos.z + Math.cos(a) * dist);
        const viaHer = k < 4 || k > 5;
        if (viaHer) { p.pos.copy(from); p.sync(); p.rig.root.updateMatrixWorld(true); }
        g.hitFx.last = null; const fx0 = g.fx.live.length;
        e.hp = e.maxHp; const res = e.damage(Math.max(1, e.maxHp * .05), viaHer ? p.pos : from, { noLevel: true, skill: k === 2 || k === 3, ranged: k === 5, style: 'blade' });
        const C = g.hitFx.last, T = e.T, h = (T.height || 1.8) * (e.elite ? 1.25 : 1), base = e.pos.y + (e.hop || 0);
        const row = { type, k, res, has: !!C };
        if (C) {
          const dx = C.x - e.pos.x, dz = C.z - e.pos.z, dc = Math.hypot(dx, dz), fx = from.x - e.pos.x, fz = from.z - e.pos.z, df = Math.hypot(fx, fz);
          row.dc = +dc.toFixed(3); row.r = r; row.cos = +((dx * fx + dz * fz) / Math.max(1e-6, dc * df)).toFixed(3);
          row.toFrom = +Math.hypot(C.x - from.x, C.z - from.z).toFixed(3); row.df = +df.toFixed(3);
          row.y = +(C.y - base).toFixed(3); row.h = h;
        }
        row.cubes = g.fx.live.length - fx0;
        out.push(row);
        g.hitFx.clear(); e.dispose(); g.enemies = g.enemies.filter((x) => x !== e);
      }
    }
    // the helper alone: struck from inside its radius (short of the striker), from its own centre (its facing)
    const e = g.spawnEnemy('boar', p.pos.x + 30, p.pos.z + 30, { level: g.hero.level, spawnFx: false });
    const inside = HF.contactPoint(e, { x: e.pos.x + .3, y: e.pos.y, z: e.pos.z }, new THREE.Vector3(), null, false);
    const centre = HF.contactPoint(e, e.pos, new THREE.Vector3(), null, false);
    const helper = { inside: +Math.hypot(inside.x - e.pos.x, inside.z - e.pos.z).toFixed(3), centre: +Math.hypot(centre.x - e.pos.x, centre.z - e.pos.z).toFixed(3), r: e.radius };
    e.dispose(); g.enemies = []; g.paused = false;
    return { out, helper };
  });
  const bad = (f) => R.out.filter((r) => !f(r));
  ok('contact: every blow made its effect', bad((r) => r.res === true && r.has).length === 0, bad((r) => r.res === true && r.has).slice(0, 3));
  ok('contact: on its body: within its radius +-0.3 m of its centre', bad((r) => r.dc >= r.r - .3 - 1e-6 && r.dc <= r.r + .3 + 1e-6).length === 0, bad((r) => r.dc >= r.r - .3 - 1e-6 && r.dc <= r.r + .3 + 1e-6).slice(0, 3));
  ok('contact: on the side it was struck from (toward the striker)', bad((r) => r.cos > .99).length === 0, bad((r) => r.cos > .99).slice(0, 3));
  ok('contact: between the striker and the monster', bad((r) => r.toFrom < r.df).length === 0, bad((r) => r.toFrom < r.df).slice(0, 3));
  ok('contact: at body height (20-90% of its height), never above it', bad((r) => r.y >= r.h * .2 - 1e-6 && r.y <= r.h * .9 + 1e-6).length === 0, bad((r) => r.y >= r.h * .2 - 1e-6 && r.y <= r.h * .9 + 1e-6).slice(0, 3));
  ok('contact: no cube particle thrown by any of these blows', bad((r) => r.cubes === 0).length === 0, bad((r) => r.cubes === 0).slice(0, 3));
  ok('contact: the helper keeps short of a striker inside its radius, and uses its facing when struck from its centre', R.helper.inside <= .3 * .9 + 1e-6 && Math.abs(R.helper.centre - R.helper.r) < 1e-6, R.helper);
  console.log(`      ${R.out.length} blows on ${new Set(R.out.map((r) => r.type)).size} kinds; distance from centre ${Math.min(...R.out.map((r) => r.dc - r.r)).toFixed(2)}..${Math.max(...R.out.map((r) => r.dc - r.r)).toFixed(2)} m off the radius`);
}

// ---- no cubes from a blow in any style, a big hit, a crit, a stone body's big hit (hitreact's dust), a shield and a guard glance
async function cubes(page) {
  const R = await page.evaluate(async () => {
    const g = __g, p = g.player; g.godmode = true; g.paused = true; for (const e of g.enemies) e.dispose(); g.enemies = [];
    const res = [];
    const one = (type, s, amt, o = {}, prep) => {
      g.hitFx.style = s; const e = g.spawnEnemy(type, p.pos.x + 2, p.pos.z, { level: g.hero.level, spawnFx: false }); e.state = 'idle'; if (prep) prep(e);
      if (e._hr) e._hr.at = -99;
      const fx0 = g.fx.live.length, c0 = g.cfx.live.filter((x) => x.kind === 'spark' || x.kind === 'ring').length, h0 = g.hitFx.live.length;
      const r = e.damage(e.maxHp * amt, p.pos, { noLevel: true, style: 'blade', ...o });
      const row = { type, s, amt, r, cubes: g.fx.live.length - fx0, old: g.cfx.live.filter((x) => x.kind === 'spark' || x.kind === 'ring').length - c0, parts: g.hitFx.live.length - h0 };
      g.hitFx.clear(); e.dispose(); g.enemies = g.enemies.filter((x) => x !== e); return row;
    };
    for (const s of [1, 2, 3, 4, 5]) {
      res.push(one('boar', s, .05)); res.push(one('boar', s, .2, { heavy: true })); res.push(one('boar', s, .05, { crit: true })); res.push(one('stoneSoldier', s, .2));
    }
    // a shield (the faceless hoplite's aspis, from in front) and a guard (a guarded kind, a light blow from in front)
    const sh = one('mimic', 2, .05, {}, (e) => { e.exposed = 0; e.facing = Math.PI / 2; });
    const gk = Object.entries((await import('./js/entities.js')).ETYPES).find(([, T]) => T.guard)?.[0];
    const gd = gk ? one(gk, 2, .05, {}, (e) => { e.facing = Math.PI / 2; e.state = 'chase'; e.stunT = 0; }) : null;
    g.paused = false;
    return { res, sh, gd, gk };
  });
  const bad = R.res.filter((r) => r.r !== true || r.cubes !== 0 || r.old !== 0 || r.parts < 2);
  ok('cubes: no cube particle and no old painted burst from a blow, in all 5 styles (small, big, crit, a stone body\'s big hit)', !bad.length, bad.slice(0, 3));
  ok('cubes: a blow off the faceless hoplite\'s shield throws none', R.sh.r === 'blocked' && R.sh.cubes === 0 && R.sh.parts > 0, R.sh);
  ok(`cubes: a glancing blow off a guard (${R.gk}) throws none`, R.gd && R.gd.cubes === 0 && R.gd.parts > 0, R.gd);
}

// ---- each style: 200 hits, all cleaned up; the pool bounded; the cost of a hit
async function leaks(page) {
  const R = await page.evaluate(async () => {
    const g = __g, p = g.player; g.godmode = true; g.paused = true; for (const e of g.enemies) e.dispose(); g.enemies = [];
    const out = [];
    const e = g.spawnEnemy('boar', p.pos.x + 2, p.pos.z, { level: g.hero.level, spawnFx: false }); e.state = 'idle';
    const kids0 = g.scene.children.length;
    for (const s of [1, 2, 3, 4, 5]) {
      g.hitFx.style = s; g.hitFx.clear();
      let peak = 0, t0 = performance.now();
      for (let i = 0; i < 200; i++) { e.hp = e.maxHp; e.damage(e.maxHp * (i % 3 ? .04 : .15), p.pos, { noLevel: true, style: 'blade', crit: i % 7 === 0 }); for (let f = 0; f < 3; f++) g.hitFx.update(1 / 60); peak = Math.max(peak, g.hitFx.live.length); }
      const ms = (performance.now() - t0) / 200;
      for (let f = 0; f < 90; f++) g.hitFx.update(1 / 60); // (1.5 s: everything has run its course)
      const C = g.hitFx.count(), inScene = g.scene.children.filter((o) => o.userData?.hitfx).length;
      out.push({ s, live: C.live, made: C.made, pool: C.pool, inScene, peak, ms: +ms.toFixed(3) });
    }
    // the raycast alone (a blow's contact point), timed
    const HF = await import('./js/hitfx.js'), THREE = await import('./js/three.module.min.js'), v = new THREE.Vector3();
    let t0 = performance.now(); for (let i = 0; i < 500; i++) HF.contactPoint(e, p.pos, v, p.pos.y + 1); const rayMs = (performance.now() - t0) / 500;
    const kids1 = g.scene.children.length;
    e.dispose(); g.enemies = []; g.paused = false;
    return { out, kids0, kids1, rayMs: +rayMs.toFixed(3) };
  });
  for (const r of R.out) ok(`leaks: style ${r.s}: 200 hits, then nothing left on screen, every sprite back in the pool (${r.made} made, peak ${r.peak} live, ${r.ms} ms a hit incl. the damage)`, r.live === 0 && r.inScene === 0 && r.pool === r.made && r.made <= 128, r);
  ok('leaks: the scene holds no more objects than before', R.kids1 <= R.kids0, R);
  console.log(`      the contact point's raycast: ${R.rayMs} ms (swiftshader, shared machine)`);
}

// ---- the switch: the default, ?hitfx=N, the low tier
async function switches(page, tag) {
  const R = await page.evaluate(async () => {
    const g = __g, p = g.player, HF = await import('./js/hitfx.js'), RD = await import('./js/render.js');
    g.godmode = true; g.paused = true; for (const e of g.enemies) e.dispose(); g.enemies = [];
    const e = g.spawnEnemy('boar', p.pos.x + 2, p.pos.z, { level: g.hero.level, spawnFx: false }); e.state = 'idle';
    const count = (tier, s) => { const t0 = RD.GFX.tier; RD.GFX.tier = tier; g.hitFx.style = s; g.hitFx.clear(); e.hp = e.maxHp; e.damage(e.maxHp * .04, p.pos, { noLevel: true, style: 'blade' }); const n = g.hitFx.live.length; g.hitFx.clear(); RD.GFX.tier = t0; return n; };
    const parts = {}; for (const s of [1, 2, 3, 4, 5]) parts[s] = { high: count('high', s), low: count('low', s) };
    // style 5's colours: every variant's hit holds its red and its blue (the parts' material colours)
    const tier0 = RD.GFX.tier; RD.GFX.tier = 'high'; // (the full effect: a headless browser picks the low tier)
    const cols = {}; for (const v of Object.keys(HF.RAYS5)) { if (HF.RAYS5[v].classic) continue; g.hitFx.style = 5; g.hitFx.rays = v; g.hitFx.clear(); e.hp = e.maxHp; e.damage(e.maxHp * .04, p.pos, { noLevel: true, style: 'blade' }); cols[v] = { hex: g.hitFx.live.map((P) => '#' + P.s.material.color.getHexString()), n: g.hitFx.live.length, main: HF.RAYS5[v].main, glint: HF.RAYS5[v].glint }; g.hitFx.clear(); }
    RD.GFX.tier = tier0; g.hitFx.rays = HF.hitFxRays(); const rays = { def: HF.RAYS5_DEFAULT, live: g.hitFx.rays };
    e.dispose(); g.enemies = []; g.paused = false;
    return { def: HF.HITFX_STYLE, styles: HF.HITFX_STYLES, url: HF.hitFxStyle(), parts, cols, rays, q: location.search };
  });
  return R;
}

try {
  if (want('sheet') || want('colour') || want('contact') || want('cubes') || want('leaks') || want('switch')) {
    const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en');
    if (want('sheet')) await sheet(page);
    if (want('colour')) await sheet(page, true);
    if (want('contact')) await contact(page);
    if (want('cubes')) await cubes(page);
    if (want('leaks')) await leaks(page);
    if (want('switch')) {
      const R = await switches(page, 'campaign');
      ok(`switch: one table of 5 styles, default ${R.def} (${R.styles[R.def]})`, Object.keys(R.styles).length === 5 && R.styles[R.def] && R.url === R.def, R);
      ok(`switch: the default is style 5 (rays), variant ${R.rays.def}`, R.def === 5 && R.url === 5 && R.rays.live === R.rays.def, R.rays);
      const c3 = (h) => new Set(h).size;
      ok('switch: style 5 holds red and blue in every variant (its main rays and the glints between them), denser than before (over 13 parts on the high tier)', Object.values(R.cols).every((c) => c.hex.includes(c.main.toLowerCase()) && c.hex.includes(c.glint.toLowerCase()) && c.n > 13 && c3(c.hex) >= 4), Object.fromEntries(Object.entries(R.cols).map(([k, c]) => [k, { n: c.n, main: c.main, glint: c.glint }])));
      ok('switch: the low tier throws fewer parts (or as many) in every style, and every style throws some', Object.values(R.parts).every((x) => x.low >= 1 && x.low <= x.high), R.parts);
    }
    ok('campaign: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
  if (want('switch')) { // ?hitfx=4 picks the style for a preview
    const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en&hitfx=4');
    const R = await page.evaluate(async () => ({ live: __g.hitFx.style, url: (await import('./js/hitfx.js')).hitFxStyle() }));
    ok('switch: ?hitfx=4 sets the style for the page', R.live === 4 && R.url === 4, R);
    ok('switch page: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
  if (want('online')) {
    // (online play needs a signed-in session against the backend, which this test has none of: the BETA ONLINE page itself, its
    //  mode, and the effect made there, in the page's own scene machinery, against a stand-in monster: every style, the contact
    //  point, no cubes, cleaned up)
    const { page, errors, ctx } = await boot('mode=online&nohow=1&lang=en', false);
    const R = await page.evaluate(async () => {
      const M = await import('./js/mode.js'), HF = await import('./js/hitfx.js'), THREE = await import('./js/three.module.min.js');
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 16 / 9, .1, 200); camera.position.set(0, 2, 8); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
      const rig = { root: new THREE.Group() }; const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, .8, .9), new THREE.MeshBasicMaterial()); body.position.y = .7; rig.root.add(body); scene.add(rig.root);
      const g = { scene, R: { camera }, fx: { live: [] } }, H = HF.installHitFx(g);
      const e = { type: 'boar', T: { height: 1.2, hy: .7 }, pos: new THREE.Vector3(0, 0, 0), radius: .65, maxHp: 100, hp: 100, facing: 0, rig };
      const from = new THREE.Vector3(-2, 0, 0), res = {};
      for (const s of [1, 2, 3, 4, 5]) {
        H.style = s; const C = H.hit(e, from, { wy: 1.1, amount: 5 }); const n = H.live.length;
        for (let i = 0; i < 60; i++) H.update(1 / 60);
        res[s] = { x: +C.x.toFixed(3), y: +C.y.toFixed(3), z: +C.z.toFixed(3), n, after: H.live.length, scene: scene.children.filter((o) => o.userData.hitfx).length };
      }
      return { mode: M.gameMode(), res, def: HF.hitFxStyle(), want: HF.HITFX_STYLE };
    });
    ok('online: the page is BETA ONLINE and the effect has its default there', R.mode === 'online' && R.def === R.want, R);
    ok('online: every style is made there at the body\'s surface (the box\'s face toward her, x = -0.6) and cleaned up', Object.values(R.res).every((r) => Math.abs(r.x + .6) < .02 && Math.abs(r.z) < 1e-6 && r.y > .2 && r.y < 1.1 && r.n > 0 && r.after === 0 && r.scene === 0), R.res);
    ok('online: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
} catch (e) { fail++; console.log('FAIL  (crashed) ' + (e.stack || e)); }
await browser.close();
console.log(`HITFX: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
