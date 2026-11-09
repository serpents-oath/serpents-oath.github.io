// Skill rework (v31): screenshots of path skills mid-effect, for looking at them (the batch agents' review loop).
//   PORT=8971 OUT=<folder> node tests/skills_shots.mjs skill_001 skill_085 ...     (times from PLAN below)
//   PORT=8971 OUT=<folder> node tests/skills_shots.mjs skill_012:.2,.4,.7            (your own cast times, seconds)
// Takes V to an open field, pins three to five unkillable wolves in front of her (a ring for 'around' skills), casts the
// skill and pauses the game (g.paused keeps rendering) at each time; writes OUT/<id>_<n>.png. Add ?skilldev=1 via DEV=1
// to shoot skills that are not ready yet. Game frames step about .1-.15 s under swiftshader: times are approximate.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const OUT = process.env.OUT || '/mnt/project-files/serpents-oath/v31/skills';
const PORT = +(process.env.PORT || 8971);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PLAN = {
  skill_001: [.13, .24, .34], skill_002: [.2, .36, .5], skill_003: [.2, .37, .5], skill_004: [.3, .45, .56], skill_005: [.16, .24, .4],
  skill_006: [.25, .6, 2.5], skill_085: [.8, 1.35, 1.6, 1.75, 2.1],
};
const args = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PLAN);
for (const a of args) if (a.includes(':')) { const [id, ts] = a.split(':'); PLAN[id] = ts.split(',').map(Number); }
const ids = args.map((a) => a.split(':')[0]);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 400)));
page.on('console', (m) => { const x = m.text(); if (m.type() === 'warning' && /skill/.test(x)) console.log('WARN', x.slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&story=ch2&god=1${process.env.DEV ? '&skilldev=1' : ''}`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
await sleep(2500);
// an open field near the start: nothing blocked within 11 m, flat, dry, out of town
const spot = await page.evaluate(async () => {
  const g = __g, p = g.player, W = g.world, C = await import('/js/skillcore.js');
  for (let r = 30; r < 400; r += 15) for (let a = 0; a < 6.28; a += .35) {
    const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r, y0 = W.ground(x, z); let ok = !g.townAt?.(x, z, 14);
    for (let k = 0; ok && k < 24; k++) { const b = k / 24 * 6.28, d = 3 + (k % 3) * 4; const X = x + Math.sin(b) * d, Z = z + Math.cos(b) * d; if (C.blockedAt(g, X, Z) || Math.abs(W.ground(X, Z) - y0) > .8 || (W.depthAt?.(X, Z) || 0) > .05) ok = false; }
    if (ok) { await g.teleport(x, z); return { x, z, r }; }
  }
  return null;
});
console.log('spot', JSON.stringify(spot));
await sleep(3000);
await page.evaluate((ids) => { const g = __g; g.cam.zoom = +(new URLSearchParams(location.search).get('z') || .72); g.storyFight = true; for (const id of ids) g.hero.learn(id); document.querySelectorAll('.toast, #toasts > *').forEach((x) => x.remove()); }, ids);
for (const id of ids) {
  // fresh foes in front of her, pinned in place
  await page.evaluate(async (id) => {
    const g = __g, p = g.player, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const e of g.enemies) { e.hp = 0; e.dead = true; } g.enemies = g.enemies.filter((e) => !e.dead);
    g.updaters = g.updaters.filter((u) => !u.pin);
    const C = await import('/js/skillcat.js'), tg = C.CAT[id]?.tgt;
    const f = p.facing || 0, ring = ['around', 'ground', 'self'].includes(tg) || C.CAT[id]?.slot === 'ult';
    const spots = ring ? [[0, 3.2], [1.2, 4.5], [-1.3, 2.4], [2.2, 2.2], [-2.6, 4.8]] : tg === 'dash' ? [[0, 2], [.3, 3.6], [-.2, 5.2]] : [[0, 3.4], [1.2, 5], [-1.1, 4.4]];
    for (const [a, d] of spots) {
      const x = p.pos.x + Math.sin(f + a) * d, z = p.pos.z + Math.cos(f + a) * d, e = g.spawnEnemy('wolf', x, z, { level: 1 });
      e.maxHp = e.hp = 1e9; e.state = 'idle'; e.frozen = false;
      g.updaters.push({ pin: true, fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.knock?.set?.(0, 0, 0); e.facing = Math.atan2(p.pos.x - x, p.pos.z - z); return true; } });
    }
    await sleep(1200);
    for (const e of g.enemies) e.state = 'idle';
  }, id);
  const times = PLAN[id] || [.25, .5, 1];
  await page.evaluate((id) => { const g = __g, H = g.hero; H.cds[id] = 0; H.mp = H.maxMp; g.player.skillT = -1; g.player.roll = -1; window.__c0 = g.time; window.__ok = g.castSkillId(id); }, id);
  for (let i = 0; i < times.length; i++) {
    const T = times[i];
    await page.waitForFunction((T) => __g.time - window.__c0 >= T, T, { timeout: 60000, polling: 16 });
    await page.evaluate(() => { __g.paused = true; });
    await sleep(350);
    const t = await page.evaluate(() => (__g.time - window.__c0).toFixed(2));
    await page.screenshot({ path: `${OUT}/${id}_${i + 1}.png` });
    console.log(id, 'shot', i + 1, 'at', t, 'cast ok', await page.evaluate(() => window.__ok));
    await page.evaluate(() => { __g.paused = false; });
  }
  await sleep(1500);
}
await browser.close();
