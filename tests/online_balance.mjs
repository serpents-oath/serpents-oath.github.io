// BETA ONLINE balance (Roy 27.10, translated): "make all the monsters in the game x1.5 HP"; "spread a bit more monsters, but
// not make the packs bigger"; "the monster that appears at night and attacks if you look at it must not be near cities";
// "quests should give a bit more EXP, and it's way too easy to get items: at least 10x harder, even more".
// Online only: the campaign must behave exactly as on master (MASTER_REF, served next to the branch with the same checks).
//   1. hp      every monster's max HP online / master online (regular, elite, leader, giant, the Mormo, a story boss): x1.5;
//              campaign: the same as master
//   2. spots   spots per km² of land (big and small), packs and monsters round her along a route, monsters per pack (master
//              vs branch), the wild cap held
//   3. stalker the night stalker (the Mormo, roamers.js) forced to try at points round the settlements: online none within
//              STALKER_CLEAR of a settlement's edge (master: many), it melts away when she walks it within STALKER_KEEP; the
//              campaign spawns at exactly the same points as master
//   4. quests  every quest's EXP online / master: x1.5; campaign the same; the server's EXP bucket still takes an honest
//              hand-in (the richest quests, 10 levels over her, two at once) with the new cap (20261031140000), not the old
//   5. drops   many simulated kills, boss kills and chests with one seeded random: items per 1000 online vs master (at least
//              10x fewer), potions and coins unchanged; campaign: the same items, draw for draw, as master
//   node tests/online_balance.mjs [section...]     sections: hp spots stalker quests drops
// Env: PORT (default 9661; master on PORT+1), MASTER_REF (default 88163bb, the commit this branch started from), OUT.
// Prints one line per check and "ONLINE BALANCE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9661);
const MASTER_REF = process.env.MASTER_REF || '88163bb';
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_balance';
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const log = (...a) => console.log('     ', ...a);
await mkdir(OUT, { recursive: true });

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
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(which, mode) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', which, mode, String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${which === 'master' ? PORT + 1 : PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&god=1&lvl=40&story=ch4&mode=${mode}&place=korinthos&dx=260&hour=12`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.spawner && !__g.cutscene, null, { timeout: 400000 });
  await page.waitForTimeout(1500);
  // a quiet bench: the loop only renders, nothing spawns by itself
  await page.evaluate(() => {
    const g = __g; g.paused = true; g.cutscene = null; g.storyFight = false; if (g.encounters) g.encounters.update = () => {};
    for (const e of g.enemies) e.dispose(); g.enemies = []; g.hero.kills = 0;
    window.__T = { clear() { for (const e of g.enemies) e.dispose(); g.enemies = []; } };
  });
  return { page, errors, close: () => ctx.close() };
}

// everything one page measures (the same code on master and the branch)
async function measure(G, mode) {
  const out = {};
  if (want('hp')) out.hp = await G.page.evaluate(() => {
    const g = __g, p = g.player.pos, r = {};
    const one = (k, type, o) => { const e = g.spawnEnemy(type, p.x + 30, p.z, { spawnFx: false, level: 20, ...o }); r[k] = e.maxHp; __T.clear(); };
    one('hound', 'hound', {}); one('boar', 'boar', {}); one('wolf L60', 'wolf', { level: 60 }); one('elite hound', 'hound', { elite: true }); one('leader wolf', 'wolf', { leader: true });
    one('giant (Erymanthian Boar)', 'giant_erymanthos', { mgr: g.roamers }); one('Mormo', 'mormo', {}); one('story boss (Kampe)', 'kampe', { story: true, night: false });
    return r;
  });
  if (want('spots') && mode === 'online') out.spots = await G.page.evaluate(async () => {
    const g = __g, T = await import('./js/terrain.js'), MS = await import('./js/online/mobspots.js'), M = await import('./js/online/mobs.js'), S = g.spawner, p = g.player;
    // land and spots inside one box of the mainland round Korinthos-Thebai-Argos (12 x 12 km would take long in swiftshader)
    const kp = T.PLACES.korinthos, X0 = kp.x - 3000, X1 = kp.x + 3000, Z0 = kp.z - 3000, Z1 = kp.z + 3000;
    let land = 0; for (let x = X0; x < X1; x += 50) for (let z = Z0; z < Z1; z += 50) if (T.inWorld(x, z) && T.heightAt(x, z) >= 1.2) land++;
    const km2 = land * 2500 / 1e6, inBox = (q) => q.x >= X0 && q.x < X1 && q.z >= Z0 && q.z < Z1;
    let big = 0; for (let i = Math.floor(X0 / MS.CELL); i <= Math.floor(X1 / MS.CELL); i++) for (let j = Math.floor(Z0 / MS.CELL); j <= Math.floor(Z1 / MS.CELL); j++) { const q = MS.spotAt(i, j); if (q && inBox(q)) big++; }
    let small = 0; const C = MS.MINOR.cell; for (let i = Math.floor(X0 / C); i <= Math.floor(X1 / C); i++) for (let j = Math.floor(Z0 / C); j <= Math.floor(Z1 / C); j++) { const q = MS.minorAt(i, j); if (q && inBox(q)) small++; }
    // along a route: she walks in (the last 150 m in steps), as in play; what stands within 90 m when she arrives
    const ROUTE = [['korinthos', 260, 0], ['thebai', 0, 300], ['argos', 220, 0], ['larisa', -300, 0], ['sparta', 0, -320], ['delphoi', 280, 120], ['athenai', 0, 380], ['olympia', 300, 0]];
    const route = [];
    for (const night of [false, true]) {
      Object.defineProperty(g.world.sky, 'isNight', { get: () => night, configurable: true });
      for (const [id, dx, dz] of ROUTE) {
        const pl = T.PLACES[id]; if (!pl) continue; __T.clear(); S.spots?.state.clear(); S.safe = null;
        for (let k = 5; k >= 0; k--) { p.pos.set(pl.x + dx + k * 30, 0, pl.z + dz); p.snapGround?.(); for (let i = 0; i < (k ? 20 : 400); i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); } }
        const wild = g.enemies.filter((e) => e.wild && !e.dead), live = wild.filter((e) => Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 90);
        const packs = new Map(); for (const e of wild) if (e.spot) packs.set(e.spot, (packs.get(e.spot) || 0) + 1);
        route.push({ at: id + (night ? '(n)' : ''), packs: new Set(live.map((e) => e.pack)).size, monsters: live.length, wild: wild.length, sizes: [...packs.values()] });
      }
      delete g.world.sky.isNight;
    }
    __T.clear();
    return { km2, big, small, route, cap: M.WILD_CAP, CELL: MS.CELL, MINOR: MS.MINOR.cell };
  });
  if (want('stalker')) out.stalker = await G.page.evaluate(async () => {
    const g = __g, T = await import('./js/terrain.js'), R = g.roamers, p = g.player;
    // the gap to a settlement's edge, measured here the same way on master (the branch's own rule is online/mobs.js settlementGap)
    const SET = new Set(['city', 'town', 'village', 'home']);
    const gap = (x, z) => { let d = Infinity; for (const q of T.placeList) if (q.x != null && SET.has(q.kind)) d = Math.min(d, Math.hypot(x - q.x, z - q.z) - (q.r || 40)); for (const h of g.poiHamlets || []) d = Math.min(d, Math.hypot(x - h.cx, z - h.cz) - (h.r || 24)); return d; };
    Object.defineProperty(g.world.sky, 'isNight', { get: () => true, configurable: true });
    // points round every settlement, 0-700 m from its edge, on dry land (seeded: the same on every page)
    let s = 12345; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const pts = [], setl = [...T.placeList.filter((q) => q.x != null && SET.has(q.kind)).map((q) => ({ x: q.x, z: q.z, r: q.r || 40 })), ...(g.poiHamlets || []).map((h) => ({ x: h.cx, z: h.cz, r: h.r || 24 }))];
    for (const c of setl) for (let k = 0; k < 8; k++) { const a = rnd() * Math.PI * 2, d = c.r + 20 + rnd() * 680, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (T.inWorld(x, z) && T.heightAt(x, z) >= 1.5) pts.push([x, z]); }
    const mr = Math.random, spawns = [];
    Math.random = () => .7; // (past the 45% skip; every other draw the same on every page)
    try {
      for (const [x, z] of pts) {
        __T.clear(); p.pos.set(x, 0, z); p.snapGround?.(); p.facing = 0; g.inTown = g.townAt?.(x, z) || null; R.mormoT = 0;
        R.mormoTick(.5);
        const e = g.enemies.find((q) => q.mormo || q.type === 'mormo'); if (e) spawns.push({ x, z, gap: Math.round(gap(x, z)) });
      }
      // one out far away, then she walks it towards a village: online it melts away within STALKER_KEEP of the edge
      const far = spawns.find((q) => q.gap > 400); let walk = null;
      if (far) {
        __T.clear(); p.pos.set(far.x, 0, far.z); p.snapGround?.(); g.inTown = null; R.mormoT = 0; R.mormoTick(.5);
        const e = g.enemies.find((q) => q.type === 'mormo'), c = setl.reduce((b, q) => (Math.hypot(q.x - far.x, q.z - far.z) - q.r < Math.hypot(b.x - far.x, b.z - far.z) - b.r ? q : b));
        walk = { from: far.gap, goneAt: null };
        for (let d = far.gap; d > 60 && e; d -= 10) {
          const k = (c.r + d) / Math.hypot(far.x - c.x, far.z - c.z); p.pos.set(c.x + (far.x - c.x) * k, 0, c.z + (far.z - c.z) * k); p.snapGround?.(); g.inTown = null;
          e.life = 999; e.update(1 / 30);
          if (e.dead || !g.enemies.includes(e) || e.disposed || !e.rig?.root?.parent) { walk.goneAt = Math.round(gap(p.pos.x, p.pos.z)); break; }
        }
      }
      __T.clear();
      return { tried: pts.length, spawns, walk, land: pts.length };
    } finally { Math.random = mr; delete g.world.sky.isNight; }
  });
  if (want('quests')) out.quests = await G.page.evaluate(async () => { const Q = await import('./js/quests.js'); return Q.QUESTS.map((q) => [q.id, q.lvl, q.reward.exp, q.jobs || /^q_(job|ult)_/.test(q.id) ? 1 : 0, q.expMul || .45, q.lvlCampaign ?? null]); });
  if (want('drops')) out.drops = await G.page.evaluate(async () => {
    const RP = await import('./js/rpg.js'), D = await import('./js/drops.js');
    let s = 777; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
    const isItem = (id) => !!(RP.WEAPONS[id] || RP.GEAR[id]);
    const K = 200000, r = { kills: K, items: 0, epic: 0, potions: 0, coins: 0, seq: [] };
    for (let i = 0; i < K; i++) {
      const lvl = 1 + (i % 100);
      for (const [id, n] of RP.lootFor('wolf', lvl, rnd, false, lvl)) { if (isItem(id)) { r.items++; if (/(^|~)g1|epic/i.test(id) || (RP.WEAPONS[id] || RP.GEAR[id])?.rarity === 'epic') r.epic++; if (r.seq.length < 40) r.seq.push(id); } else if (/^potion/.test(id)) r.potions += n; else if (id === 'drachma') r.coins += n; }
    }
    const E = 20000; r.elite = 0; for (let i = 0; i < E; i++) for (const [id] of RP.lootFor('wolf', 1 + (i % 100), rnd, true, 1 + (i % 100))) if (isItem(id)) r.elite++;
    r.boss = {}; for (const kind of ['story', 'giant', 'knight', 'boss']) { let n = 0; for (let i = 0; i < E; i++) n += D.bossDrops(kind, 20 + (i % 80), rnd, 20 + (i % 80)).length; r.boss[kind] = n; }
    let ch = 0; for (let i = 0; i < E; i++) if (D.chestWeapon(1 + (i % 100), rnd, 1 + (i % 100))) ch++; r.chest = ch;
    r.relic = (__g.dropRate ?? .001) * (D.itemMul ? D.itemMul() : 1);
    r.itemMul = D.itemMul ? D.itemMul() : 1;
    return r;
  });
  return out;
}

const res = {};
for (const [which, mode] of [['branch', 'online'], ['master', 'online'], ['branch', 'campaign'], ['master', 'campaign']]) {
  const t0 = Date.now(); const G = await open(which, mode);
  res[which + ':' + mode] = await measure(G, mode);
  ok(`${which} ${mode}: no page errors`, !G.errors.length, G.errors[0]?.slice(0, 200));
  console.log(`      (${which} ${mode} measured in ${Math.round((Date.now() - t0) / 1000)} s)`);
  await G.close();
}
const bo = res['branch:online'], mo = res['master:online'], bc = res['branch:campaign'], mc = res['master:campaign'];

// 1. hp
if (want('hp')) {
  const rows = Object.keys(bo.hp).map((k) => `${k} ${mo.hp[k]} -> ${bo.hp[k]} (x${(bo.hp[k] / mo.hp[k]).toFixed(3)})`);
  log('max HP online, master -> branch:', rows.join('; '));
  ok('hp: every monster online has x1.5 its master HP (rounding only)', Object.keys(bo.hp).every((k) => Math.abs(bo.hp[k] - mo.hp[k] * 1.5) <= 1.5), bo.hp);
  ok('hp: the campaign has exactly master\'s HP for every one', Object.keys(bc.hp).every((k) => bc.hp[k] === mc.hp[k]), { branch: bc.hp, master: mc.hp });
}
// 2. spots
if (want('spots')) {
  const b = bo.spots, m = mo.spots, sum = (r, k) => r.route.reduce((a, x) => a + x[k], 0);
  const per = (r) => ({ big: +(r.big / r.km2).toFixed(2), small: +(r.small / r.km2).toFixed(2), all: +((r.big + r.small) / r.km2).toFixed(2) });
  const sizes = (r) => { const a = r.route.flatMap((x) => x.sizes); return +(a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)).toFixed(2); };
  log(`spots per km² of land (box of ${b.km2.toFixed(1)} km² round Korinthos): master ${JSON.stringify(per(m))} (cells ${m.CELL}/${m.MINOR} m) -> branch ${JSON.stringify(per(b))} (cells ${b.CELL}/${b.MINOR} m)`);
  log('within 90 m along the route, packs/monsters (master | branch):', m.route.map((x, i) => `${x.at} ${x.packs}/${x.monsters} | ${b.route[i].packs}/${b.route[i].monsters}`).join(', '));
  log(`totals: packs ${sum(m, 'packs')} -> ${sum(b, 'packs')}, monsters ${sum(m, 'monsters')} -> ${sum(b, 'monsters')}; monsters per spot pack ${sizes(m)} -> ${sizes(b)}; most wild at once ${Math.max(...m.route.map((x) => x.wild))} -> ${Math.max(...b.route.map((x) => x.wild))} (cap ${b.cap})`);
  ok('spots: more spots per km² online (about a third more, big and small)', per(b).all > per(m).all * 1.2 && per(b).big > per(m).big * 1.15 && per(b).small > per(m).small * 1.15, { master: per(m), branch: per(b) });
  ok('spots: more packs round her along the route', sum(b, 'packs') > sum(m, 'packs') * 1.1, { master: sum(m, 'packs'), branch: sum(b, 'packs') });
  ok('spots: the packs are no bigger (monsters per spot pack within 10% of master)', Math.abs(sizes(b) - sizes(m)) <= sizes(m) * .1, { master: sizes(m), branch: sizes(b) });
  ok('spots: never past the wild cap', b.route.every((x) => x.wild <= b.cap), b.route.map((x) => x.wild));
}
// 3. stalker
if (want('stalker')) {
  const near = (r, d) => r.stalker.spawns.filter((q) => q.gap < d).length;
  log(`night stalker: ${bo.stalker.tried} points 0-700 m from a settlement's edge; spawns online master ${mo.stalker.spawns.length} (${near(mo, 300)} within 300 m, nearest ${Math.min(...mo.stalker.spawns.map((q) => q.gap))} m) -> branch ${bo.stalker.spawns.length} (${near(bo, 300)} within 300 m, nearest ${Math.min(...bo.stalker.spawns.map((q) => q.gap))} m)`);
  ok('stalker: master online came near towns (the thing to fix)', near(mo, 300) > 10, near(mo, 300));
  ok('stalker: online it never comes within 300 m of a city, town, village or hamlet edge, and still comes far from them', near(bo, 300) === 0 && bo.stalker.spawns.length > 5, { spawns: bo.stalker.spawns.length, nearest: Math.min(...bo.stalker.spawns.map((q) => q.gap)) });
  ok('stalker: online, walked towards a village it melts away at about 250 m from the edge', bo.stalker.walk && bo.stalker.walk.goneAt != null && bo.stalker.walk.goneAt < 252 && bo.stalker.walk.goneAt > 230, bo.stalker.walk);
  ok('stalker: the campaign spawns at exactly the same points as master (and still near towns)', JSON.stringify(bc.stalker.spawns) === JSON.stringify(mc.stalker.spawns) && near(bc, 300) > 10, { branch: bc.stalker.spawns.length, master: mc.stalker.spawns.length });
  ok('stalker: in the campaign it is not sent away near a village (as master)', JSON.stringify(bc.stalker.walk) === JSON.stringify(mc.stalker.walk), { branch: bc.stalker.walk, master: mc.stalker.walk });
}
// 4. quests (and the server's EXP bucket: report_progress refuses a gain over what the bucket holds)
if (want('quests')) {
  const P = await import(path.join(ROOT, 'js/pacing.js'));
  // (quests are matched by id: ones added since MASTER_REF are not on it to compare against (the jobs' quests on 88163bb
  // made it crash reading master's row at the same index); they are named and still go through the EXP bucket check below)
  const mq = new Map(mo.quests.map((q) => [q[0], q])), mcq = new Map(mc.quests.map((q) => [q[0], q]));
  const both = bo.quests.filter(([id]) => mq.has(id)), added = bo.quests.filter(([id]) => !mq.has(id)).map(([id]) => id);
  const ratio = both.map(([id, , e]) => e / mq.get(id)[2]);
  log(`quest EXP online x${Math.min(...ratio).toFixed(3)}..x${Math.max(...ratio).toFixed(3)} (${both.length} quests also on ${MASTER_REF}; ${added.length} new since: ${added.slice(0, 8).join(', ')}${added.length > 8 ? ', ...' : ''}); e.g. ${both.slice(0, 3).map(([id, l, e]) => `${id} (lvl ${l}) ${mq.get(id)[2]} -> ${e}`).join(', ')}`);
  // (Roy 2.11: quest EXP in proportion, pacing.js questExp, the same in both modes: so online is x1.5 the branch's own campaign,
  // and both pay at least what master did)
  const bcq = new Map(bc.quests.map((q) => [q[0], q])), onC = bo.quests.filter(([id]) => bcq.has(id));
  // (Roy 2.11 "change the quests so they fit ONLINE": online, a side quest is levelled by its giver's area, online/questlevels.js;
  // its campaign level kept as lvlCampaign. A quest of the same level in both pays x1.5 online; every online quest pays
  // questExp at its online level x1.5)
  const P2 = P;
  ok('quests: online every quest pays questExp(its online level, its effort) x1.5', bo.quests.every(([, l, e, , m]) => e === Math.round(P2.questExp(l, m) * 1.5)));
  ok('quests: a side quest\'s campaign level is kept aside online (lvlCampaign = the campaign\'s level), the rest keep theirs', onC.length > 0 && onC.every(([id, l, , , , lc]) => (lc ?? l) === bcq.get(id)[1]));
  ok('quests: a quest of the same level in both modes gives x1.5 EXP online (rounding only)', onC.filter(([id, l]) => l === bcq.get(id)[1]).every(([id, , e]) => Math.abs(e - bcq.get(id)[2] * 1.5) <= 1));
  log(`online side quests re-levelled by their giver's area: ${onC.filter(([id, l]) => l !== bcq.get(id)[1]).length} of ${onC.length}; e.g. ${['q_boars', 'q_smith', 'q_sun', 'q_zeus'].map((id) => { const o = onC.find((q) => q[0] === id), c = bcq.get(id); return o && c ? `${id} lvl ${c[1]} -> ${o[1]}, EXP ${Math.round(c[2] * 1.5)} -> ${o[2]}` : id; }).join('; ')}`);
  const bcBoth = bc.quests.filter(([id]) => mcq.has(id));
  ok('quests: the campaign has master\'s quests, each paying at least master\'s EXP (Roy 2.11: questExp)', bcBoth.length === mc.quests.length && bcBoth.every((q) => q[1] === mcq.get(q[0])[1] && q[2] >= mcq.get(q[0])[2]));
  // what she gets (main.js giveExp: x EXP_RATE .7, + up to 20% from gear), at a level 10 under the quest's, two of the richest at once
  const gain = (e) => Math.round(e * P.EXP_RATE * 1.2), capOld = (L) => 3 * P.expFor(Math.min(299, L + 20)), capNew = (L) => 5.25 * P.expFor(Math.min(299, L + 20)); // (4.5 -> 5: 20261120140000_quest_exp_low_boost.sql; -> 5.25: 20261121120000_online_quest_levels.sql)
  // (a job's road and its ultimate's trial open only at their level (the job's tier), and she walks one job's road on one path
  // at a time: never 10 under one, never two of them at once. Such a quest is paired with the richest other quest she may hold
  // there (a plain quest up to 10 levels over her); a plain quest, as before, with itself)
  const atL = (l, j) => (j ? l : Math.max(1, l - 10));
  const plain = bo.quests.filter((q) => !q[3]);
  const two = ([, l, e, j]) => (j ? gain(e) + Math.max(0, ...plain.filter((q) => atL(q[1], 0) <= l).map((q) => gain(q[2]))) : 2 * gain(e));
  const worst = bo.quests.map((q) => { const L = atL(q[1], q[3]); return { id: q[0], L, two: two(q), capOld: capOld(L), capNew: capNew(L) }; }).sort((a, b) => b.two / b.capNew - a.two / a.capNew)[0];
  const overOld = bo.quests.filter((q) => two(q) > capOld(atL(q[1], q[3]))).length, overNew = bo.quests.filter((q) => two(q) > capNew(atL(q[1], q[3])));
  if (overNew.length) log(`over the new cap: ${overNew.map((q) => `${q[0]} (lvl ${q[1]}, at ${atL(q[1], q[3])}: ${two(q)} > ${Math.round(capNew(atL(q[1], q[3])))})`).join(', ')}`);
  const overMaster = mo.quests.filter(([, l, e]) => 2 * gain(e) > capOld(Math.max(1, l - 10))).length;
  log(`EXP bucket: two quests handed in together, 10 levels over her: master's quests over the old cap ${overMaster}; x1.5 quests over the old cap ${overOld}, over the new cap (5.25 x need(L + 20)) ${overNew.length}; tightest ${JSON.stringify(worst)}`);
  ok('quests: with the new cap (migrations 20261031140000, 20261120140000, 20261121120000) an honest double hand-in always fits the bucket', overNew.length === 0, { overOld, overNew: overNew.length, overMaster });
  ok('quests: the online-levels migration sets CAP 5.25', /select 5\.25 \* need::numeric \* \(case when private\.exp_boosted\(\)/.test(await readFile(path.join(ROOT, 'server/supabase/migrations/20261121120000_online_quest_levels.sql'), 'utf8')));
  ok('quests: the migration sets the new cap', /select 4\.5 \* need::numeric from private\.exp_curve/.test(await readFile(path.join(ROOT, 'server/supabase/migrations/20261031140000_online_quest_exp_x15.sql'), 'utf8')));
}
// 5. drops
if (want('drops')) {
  const b = bo.drops, m = mo.drops, k = (r, n) => +(n * 1000 / r.kills).toFixed(3);
  log(`per 1000 kills (online master -> branch): weapons and gear ${k(m, m.items)} -> ${k(b, b.items)}; potions ${k(m, m.potions)} -> ${k(b, b.potions)}; drachmas ${k(m, m.coins)} -> ${k(b, b.coins)}`);
  log(`elites (20000): items ${m.elite} -> ${b.elite}; bosses (20000 each) graded items ${JSON.stringify(m.boss)} -> ${JSON.stringify(b.boss)}; chests with a weapon ${m.chest} -> ${b.chest} of 20000; relic a kill ${m.relic} -> ${b.relic} (multiplier ${b.itemMul})`);
  const r = (x, y) => x / Math.max(1, y);
  ok('drops: weapons and gear from kills at least 10x rarer online', r(b.items, m.items) <= .1 && b.items > 0, { master: m.items, branch: b.items });
  ok('drops: from elites, bosses (every kind) and chests at least 10x rarer online', r(b.elite, m.elite) <= .1 && Object.keys(m.boss).every((q) => r(b.boss[q], m.boss[q]) <= .1) && r(b.chest, m.chest) <= .1, { elite: [m.elite, b.elite], boss: [m.boss, b.boss], chest: [m.chest, b.chest] });
  ok('drops: the rare relic of a kill at least 10x rarer online', b.relic <= m.relic / 10, [m.relic, b.relic]);
  ok('drops: potions and coins online as before (within 3%)', Math.abs(b.potions / m.potions - 1) < .03 && Math.abs(b.coins / m.coins - 1) < .03, { potions: [m.potions, b.potions], coins: [m.coins, b.coins] });
  ok('drops: the campaign drops exactly what master does, draw for draw', JSON.stringify(bc.drops) === JSON.stringify(mc.drops), { branch: [bc.drops.items, bc.drops.elite, bc.drops.boss, bc.drops.chest], master: [mc.drops.items, mc.drops.elite, mc.drops.boss, mc.drops.chest] });
}

console.log(`\nONLINE BALANCE: ${pass} passed, ${fail} failed`);
await browser.close(); for (const s of servers) s.close();
process.exit(fail ? 1 : 0);
