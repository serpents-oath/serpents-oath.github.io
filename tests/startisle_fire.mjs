// BETA ONLINE, the starting island: the watch-fire can be reached on foot (Roy 07.11, version 38: "in the quest where you
// have to light the fire, it's impossible: it is exactly inside a blocked stone circle"). The brazier stands in the middle
// of the old tower's stump (online/startisle/build.js buildRuins): a ring of 16 stones at 3.2 m, each a .7 m collider, so
// the ring was closed and the interaction (r 3.2 from the middle) could never be reached. Now the ring has a doorway on
// its low west side (toward the road), two stones wide.
//   1. path    a grid search (her own radius, the world's colliders) from 9 m west of the ruins reaches a spot within the
//              interaction's radius of the brazier; the ring's stones still block (the ring is there)
//   2. walk    she really walks in with Player.moveBy along that path; the game's "nearest interaction" pick (main.js: d <
//              it.r and cond()) is the watch-fire; using it lights the fire and the quest step moves on to Lykon
//   PORT=9613 node tests/startisle_fire.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9613);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

// a level-9 character on the letter quest's first step (the fire), set down 9 m west of the ruins, facing them
await page.evaluate(() => {
  const g = __g; g.godmode = true; g.hero.level = 9; g.flags.si ||= {};
  g.quests.act.q_si_letter = { s: 0, n: 0, giver: null };
  const r = g.startIsle.ruins; g.teleport(r.x - 9, r.z); g.player.facing = Math.PI / 2;
});
await sleep(5000); // (the ruins' feature builds once she is near)

const res = await page.evaluate(async () => {
  const g = __g, p = g.player, W = g.world, r = g.startIsle.ruins, R = p.radius || .45;
  const blocked = (x, z) => !!W.collide?.blocked?.(x, z, R);
  const fire = g.interactables.find((i) => /watch-fire/i.test(typeof i.label === 'function' ? i.label() : ''));
  const stones = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2; return blocked(r.x + Math.sin(a) * 3.2, r.z + Math.cos(a) * 3.2); });
  // 1. the grid search: .25 m cells over a 20 m square round the ruins, from her spot to within fire.r of the middle
  const S = .25, N = 80, x0 = r.x - N / 2 * S, z0 = r.z - N / 2 * S, key = (i, j) => i * 1000 + j;
  const si = Math.round((p.pos.x - x0) / S), sj = Math.round((p.pos.z - z0) / S);
  const prev = new Map([[key(si, sj), -1]]); let q = [[si, sj]], goal = null;
  while (q.length && !goal) {
    const nq = [];
    for (const [i, j] of q) {
      const x = x0 + i * S, z = z0 + j * S;
      if (fire && Math.hypot(x - r.x, z - r.z) < fire.r - .1) { goal = [i, j]; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj, k = key(ni, nj);
        if (ni < 0 || nj < 0 || ni >= N || nj >= N || prev.has(k)) continue;
        if (blocked(x0 + ni * S, z0 + nj * S)) continue;
        prev.set(k, key(i, j)); nq.push([ni, nj]);
      }
    }
    q = nq;
  }
  const path = [];
  if (goal) { let k = key(goal[0], goal[1]); while (k !== -1 && k != null) { path.unshift([x0 + Math.floor(k / 1000) * S, z0 + (k % 1000) * S]); k = prev.get(k); } }
  // 2. the walk: along the path with moveBy (short steps, as the engine walks her)
  let walked = 0, stuck = 0;
  for (const [x, z] of path) {
    for (let n = 0; n < 12 && Math.hypot(p.pos.x - x, p.pos.z - z) > .08; n++) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz), s = Math.min(d, .12);
      const ox = p.pos.x, oz = p.pos.z; p.moveBy(dx / d * s, dz / d * s);
      if (Math.hypot(p.pos.x - ox, p.pos.z - oz) < .01) { stuck++; break; }
      walked += s;
    }
  }
  // the game's pick of the nearest interaction (main.js)
  let shown = null, sd = Infinity;
  for (const it of g.interactables) { if (it.hidden || (it.cond && !it.cond())) continue; const d = Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z); if (d < it.r && d < sd) { shown = it; sd = d; } }
  const picked = shown === fire;
  if (picked) shown.onUse?.(shown);
  return { fireFound: !!fire, fireR: fire?.r, stonesBlocked: stones.filter(Boolean).length, pathLen: path.length, walked: Math.round(walked * 10) / 10, stuck, dEnd: Math.round(Math.hypot(p.pos.x - r.x, p.pos.z - r.z) * 100) / 100, picked,
    step: g.quests.extStep('q_si_letter'), lit: !!g.flags.si.fire };
});
ok('the watch-fire interaction exists at the ruins (the letter quest, step "fire")', res.fireFound && res.fireR >= 3, res);
ok('the tower stump still stands: most of its 16 stones block (14: the two of the doorway are gone)', res.stonesBlocked >= 13 && res.stonesBlocked <= 15, res.stonesBlocked);
ok('a path on foot from 9 m west reaches the interaction radius of the brazier', res.pathLen > 0, res.pathLen);
ok('she really walks in (moveBy along the path, never stuck) and ends within the radius', res.pathLen > 0 && res.stuck === 0 && res.dEnd < res.fireR, { walked: res.walked, stuck: res.stuck, dEnd: res.dEnd });
ok('the game offers the watch-fire as the nearest interaction there; using it lights the fire and moves the quest to Lykon', res.picked && res.lit && res.step === 'lykon', { picked: res.picked, lit: res.lit, step: res.step });
ok('no page errors', errors.length === 0, errors.slice(0, 2));

await browser.close();
console.log(`STARTING ISLAND FIRE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
