// BETA ONLINE monsters (Roy 26.10, spec-2610.md): more monster spots, sub-30 monsters passive, density x players in the zone.
// Online only: the campaign must behave exactly as on master (the commit this branch started from, MASTER_REF), which this
// test serves next to the branch and runs the same checks on.
//   1. aggro, online: a sub-30 monster ignores her walking past at a normal distance, fights when struck, when burnt (a DoT),
//      and when she practically touches it; struck, its pack comes with it; 30-39 sees her at a narrowed radius, 40+ at the
//      whole one; a story monster and a staged ambush keep their old sight
//   2. aggro, campaign: the same distance probes give the same answers on master and on this branch
//   2b. ambush: online, the road director stages no ambush where the monsters are under 30 (from 30 it does); campaign as on master
//   3. spawn scale: the factor from a faked player count (1 + .2 (n - 1), capped), the ring's count and the spots' packs grow
//      with it, and nothing passes the wild cap
//   4. spots: how many on the map (master has none), packs round her along a route (master vs branch), the rules they keep
//      (no spot in a town, by a road, in the starting town's safe ground), the overview map (PNG)
//   5. FPS in a busy place (the Lerna marsh by Argos at night, everything spawned to saturation): master, branch, branch at the cap
//   node tests/online_mobs.mjs [section...]     sections: aggro campaign ambush scale spots fps
// Env: PORT (default 8996; master on PORT+1), MASTER_REF (default: the master branch's commit), OUT (where the map and the screenshots go).
// Prints one line per check and "ONLINE MOBS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8996);
const MASTER_REF = process.env.MASTER_REF || execSync(`git -C "${path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')}" rev-parse --short master`).toString().trim(); // (master as it is now)
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_mobs';
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
await mkdir(OUT, { recursive: true });

// master as it was: a clean export of MASTER_REF next to the branch
const MASTER = path.join(OUT, 'master-' + MASTER_REF);
try { await readFile(path.join(MASTER, 'index.html')); } catch { await mkdir(MASTER, { recursive: true }); execSync(`git -C "${ROOT}" archive ${MASTER_REF} | tar -x -C "${MASTER}"`); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const serve = (root, port) => new Promise((r) => {
  const s = http.createServer(async (req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  s.listen(port, () => r(s));
});
const servers = [await serve(ROOT, PORT), await serve(MASTER, PORT + 1)];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// a game in play: which = 'branch' | 'master', mode = 'online' | 'campaign'
async function open(which, mode, q = '', vp = { width: 960, height: 540 }) {
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', which, String(e.stack || e).slice(0, 300)); });
  const port = which === 'master' ? PORT + 1 : PORT;
  await page.goto(`http://localhost:${port}/index.html?play=1&nohow=1&nosave=1&lang=en&god=1&story=ch4&mode=${mode}&${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.spawner, null, { timeout: 300000 });
  await page.waitForTimeout(1500);
  return { page, ctx, errors, close: () => ctx.close() };
}
// a quiet test bench: the loop only renders, nothing spawns by itself, no monster about
const bench = (page) => page.evaluate(() => {
  const g = __g; g.paused = true; g.cutscene = null; g.storyFight = false;
  if (g.encounters) g.encounters.update = () => {};
  for (const e of g.enemies) e.dispose(); g.enemies = [];
  window.__T = {
    step(e, n = 30) { for (let i = 0; i < n; i++) { e.update(1 / 30); g.time += 1 / 30; } },
    foe(type, dx, dz, o = {}) { const p = g.player.pos; const e = g.spawnEnemy(type, p.x + dx, p.z + dz, { spawnFx: false, ...o }); e.wanderT = 1e9; e.wanderTo = null; e.wild = true; return e; },
    clear() { for (const e of g.enemies) e.dispose(); g.enemies = []; },
    fighting: (e) => !['idle', 'lurk', 'return', 'spawn'].includes(e.state),
  };
});

// the distance probes: a fresh monster d metres from her, 1 s to make up its mind (the same on master and the branch)
const PROBE = async (page, type, level, ds, o = {}) => page.evaluate(({ type, level, ds, o }) => {
  const out = {};
  for (const d of ds) { __T.clear(); const e = __T.foe(type, d, 0, { level, ...o }); __T.step(e, 30); out[d] = __T.fighting(e); }
  __T.clear(); return out;
}, { type, level, ds, o });
const DS = [1.2, 3, 6, 10, 14, 22];

try {
  // ===================================================================== 1. aggro, online
  if (want('aggro')) {
    const G = await open('branch', 'online', 'place=korinthos&dx=260&hour=12');
    await bench(G.page);
    const r = await G.page.evaluate(async () => {
      const g = __g, p = g.player, M = await import('./js/online/mobs.js'), out = { rules: M.MOB_RULES };
      // walking past a level-12 wolf at 5 m (its usual sight: 15 m x 1.12 for a pack hunter), from 14 m before it to 14 m after
      let e = __T.foe('wolf', 0, 0, { level: 12 }); const hx = e.pos.x, hz = e.pos.z; out.wolfK = e.sightK; out.touchR = +e.touchR.toFixed(2); out.aggro = e.aggro;
      let near = 99;
      for (let s = -14; s <= 14; s += .25) { p.pos.set(hx + s, 0, hz + 5); p.snapGround?.(); near = Math.min(near, Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z)); __T.step(e, 2); }
      out.walkPast = { state: e.state, nearest: +near.toFixed(2) };
      // struck: it turns on her, and its pack (same pack, 16 m) with it
      __T.clear(); p.pos.set(hx, 0, hz + 9); p.snapGround?.();
      const pk = [__T.foe('wolf', 0, -9, { level: 12 }), __T.foe('wolf', 2.5, -10, { level: 12 }), __T.foe('wolf', -2.5, -10.5, { level: 12 })];
      for (const w of pk) w.pack = 777;
      __T.step(pk[0], 15); out.packIdleBefore = pk.every((w) => w.state === 'idle');
      pk[0].damage(3, p.pos);
      for (const w of pk) __T.step(w, 15);
      out.struck = pk[0].state; out.packJoined = pk.slice(1).map((w) => w.state);
      // after a while it comes at her: a swing (windup / attack) or at least closing in
      const d0 = Math.hypot(p.pos.x - pk[0].pos.x, p.pos.z - pk[0].pos.z); __T.step(pk[0], 45); out.closedIn = +(d0 - Math.hypot(p.pos.x - pk[0].pos.x, p.pos.z - pk[0].pos.z)).toFixed(2);
      // burnt by an area skill's fire (a DoT, no blow)
      __T.clear(); e = __T.foe('boar', 7, 0, { level: 8 }); e.addDot('burn', 2, 3); __T.step(e, 10); out.burnt = e.state;
      // touched: she walks right up to it
      __T.clear(); e = __T.foe('satyr', 6, 0, { level: 20 }); __T.step(e, 15); const idle6 = e.state;
      p.pos.set(e.pos.x - (e.radius + .6), 0, e.pos.z); p.snapGround?.(); __T.step(e, 10); out.touch = { at6: idle6, touched: e.state };
      // a lurker (ambush kind) under 30: not at its old 6 m either
      __T.clear(); return out;
    });
    ok('online: the rules are on (MOB_RULES)', r.rules === true);
    ok('online: a level-12 wolf has no sight radius (k 0) and a body-contact radius under 2 m', r.wolfK === 0 && r.touchR > 1 && r.touchR < 2, { k: r.wolfK, touchR: r.touchR, aggro: r.aggro });
    ok('online: she walks past a level-12 wolf at 5 m: it stays calm', r.walkPast.state === 'idle' && r.walkPast.nearest >= 4.5 && r.walkPast.nearest < 6, r.walkPast);
    ok('online: struck, it fights back', r.packIdleBefore && !['idle', 'return'].includes(r.struck), { before: r.packIdleBefore, state: r.struck });
    ok('online: struck, its pack (the same group, close by) comes with it', r.packJoined.every((s) => !['idle', 'return'].includes(s)), r.packJoined);
    ok('online: once provoked it comes for her as before', r.closedIn > 1, { closedIn: r.closedIn });
    ok('online: burnt (an area skill\'s DoT, no blow), it fights', !['idle', 'return'].includes(r.burnt), r.burnt);
    ok('online: at 6 m it stays calm, touched it fights', r.touch.at6 === 'idle' && !['idle', 'return'].includes(r.touch.touched), r.touch);

    const p12 = await PROBE(G.page, 'wolf', 12, DS), p29 = await PROBE(G.page, 'wolf', 29, DS);
    const p32 = await PROBE(G.page, 'wolf', 32, DS), p35 = await PROBE(G.page, 'wolf', 35, DS), p45 = await PROBE(G.page, 'wolf', 45, DS);
    const story = await PROBE(G.page, 'wolf', 12, DS, { story: true }), staged = await PROBE(G.page, 'wolf', 12, DS, { aggroBonus: 22 });
    console.log('      online probes (distance -> fights):', JSON.stringify({ L12: p12, L29: p29, L32: p32, L35: p35, L45: p45, story: story, staged: staged }));
    ok('online: level 12 and 29 fight only at body contact (1.2 m)', p12[1.2] && p29[1.2] && DS.slice(1).every((d) => !p12[d] && !p29[d]), { p12, p29 });
    ok('online: level 32 sees her at a narrowed radius (6 m yes, 14 m no)', p32[6] && !p32[14] && !p32[22], p32);
    ok('online: level 35 a little farther (10 m yes, 22 m no)', p35[10] && !p35[22], p35);
    ok('online: level 45 sees her at the whole radius (14 m yes, 22 m no)', p45[14] && !p45[22], p45);
    ok('online: a story monster under 30 is untouched (story spawns come straight at her, as always)', DS.every((d) => story[d]), story);
    ok('online: a staged ambush (aggroBonus) under 30 keeps its old sight', staged[22], staged);
    G.aggroOnline = p12;
    ok('online aggro: no page errors', !G.errors.length, G.errors[0]?.slice(0, 160));
    await G.close();
  }

  // ===================================================================== 2. aggro, campaign: as on master
  if (want('campaign')) {
    const res = {};
    for (const which of ['master', 'branch']) {
      const G = await open(which, 'campaign', 'place=korinthos&dx=260&hour=12');
      await bench(G.page);
      res[which] = { L12: await PROBE(G.page, 'wolf', 12, DS), L35: await PROBE(G.page, 'wolf', 35, DS), boar: await PROBE(G.page, 'boar', 6, DS), satyr: await PROBE(G.page, 'satyr', 18, DS), crab: await PROBE(G.page, 'crab', 4, DS) };
      res[which].walk = await G.page.evaluate(() => {
        const g = __g, p = g.player; const e = __T.foe('wolf', 0, 0, { level: 12 }); const hx = e.pos.x, hz = e.pos.z;
        for (let s = -14; s <= 14; s += .25) { p.pos.set(hx + s, 0, hz + 5); p.snapGround?.(); __T.step(e, 2); if (__T.fighting(e)) break; }
        return { state: e.state, k: e.sightK ?? null, touch: e.touchR ?? null };
      });
      ok(`campaign (${which}): no page errors`, !G.errors.length, G.errors[0]?.slice(0, 160));
      await G.close();
    }
    console.log('      campaign probes:', JSON.stringify(res));
    const strip = (o) => JSON.stringify({ ...o, walk: o.walk.state });
    ok('campaign: every distance probe gives the same answer as on master (wolf 12 and 35, boar, satyr, crab)', strip(res.master) === strip(res.branch));
    ok('campaign: walking past a level-12 wolf at 5 m pulls it, as on master', __mf(res.master.walk.state) && __mf(res.branch.walk.state), { master: res.master.walk.state, branch: res.branch.walk.state });
    ok('campaign: the branch\'s monsters keep k 1 and no touch radius', res.branch.walk.k === 1 && res.branch.walk.touch === 0, res.branch.walk);
  }

  // ===================================================================== 2b. the road director's ambushes
  if (want('ambush')) {
    const draw = async (which, mode, q) => {
      const G = await open(which, mode, q);
      await bench(G.page);
      const r = await G.page.evaluate(async () => {
        const g = __g, E = g.encounters, RP = await import('./js/rpg.js'), p = g.player.pos, seen = {};
        const make0 = E.make; E.make = (k) => { seen[k] = (seen[k] || 0) + 1; return true; };
        for (let i = 0; i < 200; i++) { E.last = null; E.trigger(); }
        E.make = make0;
        return { level: RP.monsterLevel(p.x, p.z, g.stage), ambush: seen.ambush || 0, kinds: seen, ok: E.ambushOk ? E.ambushOk() : null };
      });
      ok(`ambush (${which} ${mode} ${q.split('&').find((x) => x.startsWith('stage') || x.startsWith('place'))}): no page errors`, !G.errors.length, G.errors[0]?.slice(0, 160));
      await G.close(); return r;
    };
    const Q = 'place=korinthos&dx=260&hour=12';
    const low = await draw('branch', 'online', Q), camp = await draw('branch', 'campaign', Q), campM = await draw('master', 'campaign', Q);
    console.log('      director draws (200):', JSON.stringify({ online: low, campaign: camp, master: campM }));
    ok('ambush: online, where the monsters are under 30, the road director stages no ambush', low.level < 30 && low.ambush === 0 && low.ok === false, { level: low.level, ambush: low.ambush });
    ok('ambush: online, the other road scenes still come (merchant, shrine, wounded, cart, herd...)', Object.keys(low.kinds).length >= 3, low.kinds);
    ok('ambush: campaign, the same place still has its ambushes (about half the draws, as on master)', camp.ambush > 60 && campM.ambush > 60 && camp.ok === true, { branch: camp.ambush, master: campM.ambush });
    const hi = await draw('branch', 'online', process.env.HIGH_Q || 'place=korinthos&dx=260&hour=12&stage=6');
    ok('ambush: online, where the monsters are 30 and up, ambushes come again', hi.level >= 30 && hi.ambush > 60, { level: hi.level, ambush: hi.ambush });
  }

  // ===================================================================== 3. spawn scale
  if (want('scale')) {
    const G = await open('branch', 'online', 'place=korinthos&dx=260&hour=12');
    await bench(G.page);
    const r = await G.page.evaluate(async () => {
      const g = __g, M = await import('./js/online/mobs.js'), Z = await import('./js/online/zonecount.js'), out = {};
      out.noRealtime = Z.playersInZone();
      out.k = {}; for (const n of [1, 2, 3, 6, 7, 20]) { Z.fakePlayers(n); out.k[n] = +M.spawnScale().toFixed(2); }
      // a realtime stand-in: 4 players here (her among them), 2 elsewhere
      Z.fakePlayers(null);
      const ps = new Map([['a', { character_id: 'a', zone: 'z1' }], ['b', { character_id: 'b', zone: 'z1' }], ['c', { character_id: 'c', zone: 'z2' }], ['d', { character_id: 'd', zone: 'z1' }], ['e', { character_id: 'e', zone: 'z2' }]]);
      Z.attachRealtime({ players: () => ps, me: () => ({ character_id: 'me', zone: 'z1' }), onPlayers: () => {} });
      out.rt = { here: Z.playersInZone(), z2: Z.playersInZone('z2'), k: +M.spawnScale().toFixed(2) };
      Z.attachRealtime(null);
      // fill the ring and the spots to saturation, for n players
      const S = g.spawner, P = g.player.pos, MS = await import('./js/online/mobspots.js');
      // stand where several spots are in waking range (42-85 m)
      { let best = null, bn = -1; for (const q of MS.allSpots().filter((q) => Math.hypot(q.x - P.x, q.z - P.z) < 1500)) for (const [ox, oz] of [[55, 0], [0, 55], [-40, 40]]) {
          const x = q.x + ox, z = q.z + oz, n = S.spots.near(x, z, MS.WAKE).filter((o) => Math.hypot(o.x - x, o.z - z) > MS.NEAR).length; if (n > bn) { bn = n; best = [x, z]; } }
        g.player.pos.set(best[0], 0, best[1]); g.player.snapGround?.(); out.spotsInRange = bn; }
      // (ringOnly: the spots held off, so the ring's own scaling shows without the shared cap in the way)
      const tick0 = S.spots.tick;
      const fill = (n, ringOnly = false) => {
        Z.fakePlayers(n); __T.clear(); S.spots.state.clear(); S.safe = null; S.spots.tick = ringOnly ? () => {} : tick0;
        for (let i = 0; i < 400; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
        S.spots.tick = tick0;
        const live = g.enemies.filter((e) => e.wild && !e.dead), near = (e) => Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < 90;
        const spotPacks = [...S.spots.state.values()].filter((s) => s.live?.length);
        return { k: M.spawnScale(), ring: live.filter((e) => !e.spot && near(e)).length, spot: live.filter((e) => e.spot).length, spots: spotPacks.length, all: live.length,
          perSpot: +(spotPacks.reduce((a, s) => a + s.live.length, 0) / Math.max(1, spotPacks.length)).toFixed(2) };
      };
      out.fill = { 1: fill(1), 3: fill(3), 6: fill(6), 20: fill(20) };
      out.ring = { 1: fill(1, true).ring, 3: fill(3, true).ring, 6: fill(6, true).ring };
      out.cap = M.WILD_CAP; out.scaleCap = M.SCALE_CAP;
      M.setSpawnScale(1.4); out.forced = M.spawnScale(); M.setSpawnScale(9); out.forcedCapped = M.spawnScale(); M.setSpawnScale(null);
      Z.fakePlayers(null); __T.clear();
      return out;
    });
    console.log('      scale:', JSON.stringify(r));
    ok('scale: without realtime the count is 1 (x1)', r.noRealtime === 1 && r.k[1] === 1);
    ok('scale: + 20% a player (2: x1.2, 3: x1.4, 6: x2)', r.k[2] === 1.2 && r.k[3] === 1.4 && r.k[6] === 2, r.k);
    ok('scale: capped at x2 (7 and 20 players)', r.k[7] === 2 && r.k[20] === 2 && r.scaleCap === 2, r.k);
    ok('scale: the realtime adapter counts the players in her zone, herself included', r.rt.here === 4 && r.rt.z2 === 2 && r.rt.k === 1.6, r.rt);
    ok('scale: setSpawnScale drives it and keeps to the cap', r.forced === 1.4 && r.forcedCapped === 2, { forced: r.forced, capped: r.forcedCapped });
    const f = r.fill;
    ok('scale: the ring (spots held off) holds more with more players (1 -> 3 -> 6)', r.ring[3] > r.ring[1] * 1.2 && r.ring[6] > r.ring[3], r.ring);
    ok('scale: ring and spots together hold more with more players, up to the cap', f[3].all > f[1].all && f[6].all >= f[3].all, [1, 3, 6].map((n) => f[n].all));
    ok('scale: the spots\' packs grow with players (x2 at 6)', f[6].perSpot > f[1].perSpot * 1.5, { 1: f[1].perSpot, 3: f[3].perSpot, 6: f[6].perSpot });
    ok('scale: nothing passes the wild cap, even at 20 players', [1, 3, 6, 20].every((n) => f[n].all <= r.cap) && f[20].all <= f[6].all + 2, { cap: r.cap, all: [1, 3, 6, 20].map((n) => f[n].all) });
    ok('scale: no page errors', !G.errors.length, G.errors[0]?.slice(0, 160));
    await G.close();
  }

  // ===================================================================== 4. spots
  if (want('spots')) {
    const ROUTE = [['korinthos', 260, 0], ['thebai', 0, 300], ['argos', 220, 0], ['larisa', -300, 0], ['sparta', 0, -320], ['delphoi', 280, 120]];
    const packsAlong = async (which) => {
      const G = await open(which, 'online', 'place=korinthos&dx=260&hour=12');
      await bench(G.page);
      const r = await G.page.evaluate(async (ROUTE) => {
        const g = __g, T = await import('./js/terrain.js'), S = g.spawner, p = g.player, out = [];
        for (const [id, dx, dz] of ROUTE) {
          const pl = T.PLACES[id]; __T.clear(); S.spots?.state.clear(); S.safe = null;
          // she walks in (the last 150 m in steps), as in play: the ring and the spots fill as she comes
          for (let k = 5; k >= 0; k--) { p.pos.set(pl.x + dx + k * 30, 0, pl.z + dz); p.snapGround?.(); for (let i = 0; i < (k ? 20 : 400); i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); } }
          const live = g.enemies.filter((e) => e.wild && !e.dead && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 90);
          out.push({ at: id, packs: new Set(live.map((e) => e.pack)).size, monsters: live.length });
        }
        __T.clear();
        let spots = 0; try { const MS = await import('./js/online/mobspots.js'); spots = MS.allSpots().length; } catch { spots = 0; }
        return { route: out, spots };
      }, ROUTE);
      ok(`spots (${which}): no page errors`, !G.errors.length, G.errors[0]?.slice(0, 160));
      await G.close(); return r;
    };
    const m = await packsAlong('master'), b = await packsAlong('branch');
    const sum = (r, k) => r.route.reduce((a, x) => a + x[k], 0);
    console.log('      packs within 90 m along the route (master | branch):', m.route.map((x, i) => `${x.at} ${x.packs}/${x.monsters} | ${b.route[i].packs}/${b.route[i].monsters}`).join(', '));
    ok('spots: master has no fixed monster spots, the branch has many', m.spots === 0 && b.spots > 800, { master: m.spots, branch: b.spots });
    ok('spots: more monster packs round her along the route than on master', sum(b, 'packs') > sum(m, 'packs') * 1.15, { master: sum(m, 'packs'), branch: sum(b, 'packs') });
    ok('spots: more monsters round her along the route than on master', sum(b, 'monsters') > sum(m, 'monsters') * 1.15, { master: sum(m, 'monsters'), branch: sum(b, 'monsters') });

    // the rules, and the overview map
    const G = await open('branch', 'online', 'place=korinthos&dx=260&hour=12', { width: 1280, height: 720 });
    const r = await G.page.evaluate(async () => {
      const T = await import('./js/terrain.js'), MS = await import('./js/online/mobspots.js'), MD = await import('./js/monsterdb.js');
      const all = MS.allSpots(), SETTLE = new Set(['city', 'town', 'village', 'home']), E = T.PLACES.elaia;
      let inTown = 0, byRoad = 0, inSafe = 0, wet = 0;
      for (const s of all) {
        for (const p of T.placeList) if (p.x != null && SETTLE.has(p.kind) && Math.hypot(s.x - p.x, s.z - p.z) < p.r * 1.2) inTown++;
        if (T.roadAt(s.x, s.z) < 20) byRoad++;
        if (Math.hypot(s.x - E.x, s.z - E.z) < MS.SAFE.r) inSafe++;
        if (T.heightAt(s.x, s.z) < 1) wet++;
      }
      // level by distance from Elaia (rings of 1 km): the curve rises outward
      const lv = all.map((s) => ({ d: Math.hypot(s.x - E.x, s.z - E.z), L: MD.baseLevelAt(s.x, s.z, 0) }));
      const rings = []; for (let k = 0; k < 9; k++) { const a = lv.filter((q) => q.d >= k * 1000 && q.d < (k + 1) * 1000); if (a.length) rings.push({ km: k, n: a.length, L: +(a.reduce((s, q) => s + q.L, 0) / a.length).toFixed(1) }); }
      // the map: land, roads, places, spots by level
      const N = 1100, H = T.HALF, cv = document.createElement('canvas'); cv.width = N; cv.height = N + 60; const c = cv.getContext('2d');
      const px = (x) => (x + H) / (2 * H) * N, pz = (z) => (z + H) / (2 * H) * N;
      c.fillStyle = '#16304a'; c.fillRect(0, 0, N, N + 60);
      const G = 275, cs = N / G;
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
        const x = (i + .5) / G * 2 * H - H, z = (j + .5) / G * 2 * H - H, h = T.heightAt(x, z);
        if (h < 0) continue; const t = Math.min(1, h / 90);
        c.fillStyle = `rgb(${Math.round(70 + 90 * t)},${Math.round(100 + 50 * t)},${Math.round(60 + 60 * t)})`; c.fillRect(i * cs, j * cs, cs + .6, cs + .6);
      }
      c.strokeStyle = '#d8c08a'; c.lineWidth = 1.4;
      for (const rd of T.roads) { const P = rd.pts || []; c.beginPath(); P.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z)))); c.stroke(); }
      const col = (L) => { const t = Math.max(0, Math.min(1, (L - 1) / 23)); return `hsl(${Math.round(120 - 120 * t)},90%,${Math.round(55 - 10 * t)}%)`; };
      for (const q of all) { c.fillStyle = col(MD.baseLevelAt(q.x, q.z, 0)); c.fillRect(px(q.x) - 1.6, pz(q.z) - 1.6, 3.2, 3.2); }
      c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
      for (const p of T.placeList) { if (p.x == null || p.kind === 'sea') continue; const big = SETTLE.has(p.kind);
        c.strokeStyle = big ? '#ffffff' : '#c0c0ff'; c.lineWidth = 1.5; c.beginPath(); c.arc(px(p.x), pz(p.z), Math.max(3, (big ? p.r * 1.4 + 45 : p.r + 35) / (2 * H) * N), 0, 7); c.stroke();
        if (big) { c.fillStyle = '#000'; c.fillText(p.name?.en || p.id, px(p.x) + 1, pz(p.z) - 7); c.fillStyle = '#fff'; c.fillText(p.name?.en || p.id, px(p.x), pz(p.z) - 8); } }
      c.strokeStyle = '#ffe06a'; c.setLineDash([5, 4]); c.beginPath(); c.arc(px(E.x), pz(E.z), MS.SAFE.r / (2 * H) * N, 0, 7); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '14px sans-serif';
      c.fillText(`BETA ONLINE monster spots: ${all.length} (one candidate per ${MS.CELL} m; colour = area level, green 1 -> red 24). Dashed: the starting town's safe ground.`, 10, N + 22);
      for (let k = 0; k <= 23; k++) { c.fillStyle = col(1 + k); c.fillRect(10 + k * 18, N + 34, 18, 14); }
      c.fillStyle = '#fff'; c.fillText('1', 10, N + 58); c.fillText('24', 10 + 23 * 18, N + 58);
      return { n: all.length, inTown, byRoad, inSafe, wet, rings, png: cv.toDataURL('image/png') };
    });
    await writeFile(path.join(OUT, 'mobspots_map.png'), Buffer.from(r.png.split(',')[1], 'base64'));
    console.log('      area level by distance from Elaia:', JSON.stringify(r.rings));
    ok('spots: none inside a town or village, none by a road (20 m), none in the starting town\'s safe ground, none in water', !r.inTown && !r.byRoad && !r.inSafe && !r.wet, { inTown: r.inTown, byRoad: r.byRoad, inSafe: r.inSafe, wet: r.wet });
    const rs = r.rings; ok('spots: their area level rises from the starting town outward', rs.length >= 5 && rs[rs.length - 1].L > rs[0].L + 8 && rs.slice(0, 4).every((x, i) => !i || x.L >= rs[i - 1].L - .5), rs.map((x) => x.L));
    // in the game: walk to a spot, it fills (seen), the screenshot
    const s = await G.page.evaluate(async () => {
      const g = __g, MS = await import('./js/online/mobspots.js'), T = await import('./js/terrain.js'), p = g.player, S = g.spawner;
      for (const e of g.enemies) e.dispose(); g.enemies = []; if (g.encounters) g.encounters.update = () => {};
      const K = T.PLACES.korinthos; const cand = MS.allSpots().filter((q) => Math.hypot(q.x - K.x, q.z - K.z) < 900).sort((a, b) => Math.hypot(a.x - K.x - 300, a.z - K.z) - Math.hypot(b.x - K.x - 300, b.z - K.z));
      for (const q of cand) {
        p.pos.set(q.x + 60, 0, q.z + 30); p.snapGround?.(); S.safe = null;
        for (let i = 0; i < 6; i++) { S.lull = 9; S.tickMonsters(); } // (the ring held off: only the spot)
        const st = S.spots.state.get(q.id);
        if (st?.live?.length) { p.pos.set(q.x + 7, 0, q.z + 7); p.snapGround?.(); g.player.facing = Math.atan2(-1, -1); g.snapCam?.(); return { id: q.id, n: st.live.length, types: [...new Set(st.live.map((e) => e.type))], levels: st.live.map((e) => e.level) }; }
      }
      return null;
    });
    await G.page.waitForTimeout(8000); await G.page.evaluate(() => __g.snapCam?.()); await G.page.waitForTimeout(1500);
    try { await G.page.screenshot({ path: path.join(OUT, 'mobspot_ingame.png'), timeout: 120000 }); } catch (e) { console.log('      (no in-game screenshot: ' + String(e).slice(0, 80) + ')'); }
    ok('spots: walking up to one, it fills with a pack of the land\'s kind at the area\'s level', !!s && s.n >= 2, s);
    ok('spots map: no page errors', !G.errors.length, G.errors[0]?.slice(0, 160));
    await G.close();
  }

  // ===================================================================== 5. FPS in a busy place
  if (want('fps')) {
    const ROUNDS = +(process.env.FPS_ROUNDS || 2);
    const fps = async (which, k) => {
      const G = await open(which, 'online', 'place=argos&dx=220&hour=23', { width: 960, height: 540 });
      const r = await G.page.evaluate(async (k) => {
        const g = __g, S = g.spawner, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        if (g.encounters) g.encounters.update = () => {}; g.cutscene = null;
        if (k != null) { const M = await import('./js/online/mobs.js'); M.setSpawnScale(k); }
        for (let i = 0; i < 400; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
        await sleep(4000); // (shaders of the new kinds link)
        // (1) the real frame rate, rAF to rAF (on a shared, loaded machine this mostly measures the machine)
        const gap = []; let last = performance.now(); const until = last + 8000;
        await new Promise((res) => { const f = () => { const n = performance.now(); gap.push(n - last); last = n; if (n < until) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        // (2) the cost of one frame of what this work changes, timed alone: every monster's update plus a full render (gl.finish
        // waits for the drawing), 40 times with the loop paused; the fastest frames are the ones the other processes did not cut into
        g.paused = true; await sleep(300);
        const gl = g.R.renderer?.getContext?.(), cost = [], upd = [];
        for (let i = 0; i < 40; i++) {
          const a = performance.now(); for (const e of g.enemies) if (!e.dead) e.update(1 / 60); const b = performance.now();
          g.R.render(g.scene); gl?.finish?.(); const c = performance.now(); cost.push(c - a); upd.push(b - a);
        }
        g.paused = false;
        const q = (a, f) => { const b = [...a].sort((x, y) => x - y); return +b[Math.floor((b.length - 1) * f)].toFixed(1); }, mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
        return { wild: g.enemies.filter((e) => e.wild && !e.dead).length, fps: +(1000 / mean(gap)).toFixed(2), frameP10: q(cost, .1), frameMed: q(cost, .5), updP10: q(upd, .1), updMed: q(upd, .5) };
      }, k);
      try { await G.page.screenshot({ path: path.join(OUT, `fps_${which}${k ? '_k' + k : ''}.png`), timeout: 120000 }); } catch { /* a loaded machine: the numbers matter, not the picture */ }
      console.log('      fps run', which, k ?? '', JSON.stringify(r));
      await G.close(); return r;
    };
    const runs = { master: [], branch: [], cap: [] };
    for (let i = 0; i < ROUNDS; i++) { runs.master.push(await fps('master', null)); runs.branch.push(await fps('branch', null)); runs.cap.push(await fps('branch', 2)); }
    const avg = (a, k) => +(a.reduce((s, x) => s + x[k], 0) / a.length).toFixed(1);
    const row = (n) => ({ wild: avg(runs[n], 'wild'), fps: avg(runs[n], 'fps'), frameP10: avg(runs[n], 'frameP10'), frameMed: avg(runs[n], 'frameMed'), updP10: avg(runs[n], 'updP10'), fpsEq: +(1000 / avg(runs[n], 'frameP10')).toFixed(1) });
    const R = { master: row('master'), branch: row('branch'), cap: row('cap') };
    console.log('      FPS (Lerna marsh by Argos, night, spawned to saturation; headless SwiftShader on a shared machine: frameP10 = ms for one timed frame, fpsEq = 1000/frameP10):', JSON.stringify(R));
    await writeFile(path.join(OUT, 'fps.json'), JSON.stringify({ runs, avg: R }, null, 1));
    ok('fps: a frame at x1 costs at most 1.35x master\'s (fastest 10% of 40 timed frames)', R.branch.frameP10 <= R.master.frameP10 * 1.35, R);
    ok('fps: a frame at the cap (x2) costs at most 1.8x master\'s', R.cap.frameP10 <= R.master.frameP10 * 1.8, R);
  }
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); for (const s of servers) s.close();
}
function __mf(s) { return !['idle', 'lurk', 'return', 'spawn'].includes(s); }
console.log(`ONLINE MOBS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
