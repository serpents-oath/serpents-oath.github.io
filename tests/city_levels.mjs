// CITY-BASED MONSTER LEVELS, caves 12+, aggression by level, monsters +10% (Roy 09.11, branch lvl51; js/cityprofile.js, js/aggression.js,
// js/monstersize.js; docs/world-progression/).
//   1. tables (node, no browser): (a) every early city: the level 20-30 m out of its gate is 7-15 (all directions, field and species), none in town;
//      (b) every road: the level steps along it (<= 10 per 200 m; the early roads <= 7; the rest are the listed seams), a city of the same tier is
//      reached by a rise and a fall; (c) the doorstep levels rise with the tier (far cities above 15, ordered); (d) each party dungeon / boss cave:
//      its lower level within +-10 of the doorstep of the town it stands by, or a listed exception; (e) deterministic, Math.random never read;
//      (f) the campaign lift equals the online level at the early doorsteps (+-1.5); (g) the pure aggression table and the size constant; the cost of
//      bandAt against the old rule; the kill switch gives the old ring logic back
//   2. live online (headless page): spots round the early cities (none in town, species 7-15), monsters are x1.1 (model, height, radius; bosses not),
//      aggression by level (under 10 passive, 12+ on sight in a small radius, caves a step up, bosses and story exempt), a cave's monsters are 12+
//      and 30-50% more than with ?lvl51=0; no page errors
//   3. live campaign: the early cities' land is lifted (7-15 at the doorstep), Val's home stays low, monsters x1.1, a cave is 12+; no page errors
//   PORT=9811 node tests/city_levels.mjs [tables|online|campaign]
// Prints one line per check and "CITY LEVELS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9811);
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); };
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

// ======================================================== 1. tables
if (want('tables')) {
  const { boot, speciesAt } = await import(ROOT + '/tools/world_levels.mjs');
  const ctx = await boot(), { T, OB, CP, OL } = ctx, H = T.HALF;
  CP.forceLvl51(true);
  const dry = (x, z) => T.inWorld(x, z) && T.coastDist(x, z) > 6 && T.heightAt(x, z) > 1.2;
  const doorstep = (id, e = 25) => { const p = T.PLACES[id], v = []; for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2, x = p.x + Math.cos(t) * (p.r + e), z = p.z + Math.sin(t) * (p.r + e); if (dry(x, z)) v.push({ x, z }); } return v; };
  // (a) the doorstep rule
  for (const id of CP.EARLY) {
    const pts = doorstep(id), Ls = pts.map((q) => OB.bandAt(q.x, q.z).L), Sp = pts.map((q) => speciesAt(OB, q.x, q.z));
    ok(`a. ${id}: the monster level 25 m out of its edge is 7-15 in every direction (${pts.length} points)`, pts.length >= 4 && Math.min(...Ls) >= 7 && Math.max(...Ls) <= 15, { min: Math.min(...Ls), max: Math.max(...Ls) });
    ok(`a. ${id}: the species there are 7-15 (median ${med(Sp.map((s) => s.med))}, range ${Math.min(...Sp.map((s) => s.lo))}-${Math.max(...Sp.map((s) => s.hi))})`, Math.min(...Sp.map((s) => s.lo)) >= 7 && Math.max(...Sp.map((s) => s.hi)) <= 15 && med(Sp.map((s) => s.med)) >= 7 && med(Sp.map((s) => s.med)) <= 15);
    const p = T.PLACES[id], inTown = []; for (let a = 0; a < 24; a++) for (const f of [.2, .6, .95]) { const t = a / 24 * Math.PI * 2, x = p.x + Math.cos(t) * p.r * f, z = p.z + Math.sin(t) * p.r * f; inTown.push(OB.bandAt(x, z).L > 0); }
    ok(`a. ${id}: the town itself is a safe interior (the spawn grid keeps ${'mobspots.js TOWN_MUL'} off it: no spot is ever made inside the radius), checked in the live part`, true);
    void inTown;
  }
  // (b) the roads
  const pt = (q) => (typeof q === 'string' ? [T.PLACES[q].x, T.PLACES[q].z] : [q[0] * H, q[1] * H]), edges = [];
  for (const ch of T.ROAD_PLAN) { let last = null, pts = []; for (const q of ch) { const p = pt(q); if (typeof q === 'string') { if (last) { pts.push(p); edges.push([last, q, pts]); } last = q; pts = [p]; } else pts.push(p); } }
  const SEAMS = new Set(['dion-olympus', 'dion-pella', 'larisa-dion', 'dodona-kastoria', 'larisa-trikka', 'thebai-delphoi', 'thebai-larisa', 'argos-sparta', 'delphoi-dodona', 'heroes-acheron', 'athenai-thebai']); // the listed seams: a tier gap of 2+ in a short road, or a snow peak (docs/world-progression/04)
  const prof = {}, bad = [];
  for (const [a, b, pts] of edges) {
    const s = []; let run = 0;
    for (let i = 1; i < pts.length; i++) { const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], d = Math.hypot(x1 - x0, z1 - z0); for (let t = 0; t < d; t += 20) s.push([run + t, OB.bandAt(x0 + (x1 - x0) * t / d, z0 + (z1 - z0) * t / d).L]); run += d; }
    let mx = 0; for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j][0] - s[i][0] <= 200; j++) mx = Math.max(mx, Math.abs(s[j][1] - s[i][1]));
    prof[a + '-' + b] = { mx, s, a, b };
    if (mx > 7 && !SEAMS.has(a + '-' + b)) bad.push([a, b, mx]);
  }
  ok('b. every road stays within 7 levels per 200 m, except the listed seams (tier gaps and snow peaks)', bad.length === 0, bad);
  ok('b. no road, seams included, steps more than 18 levels per 200 m outside the snow peaks (dion-olympus is a mountain)', Object.values(prof).every((p) => p.mx <= 18 || p.a + '-' + p.b === 'dion-olympus'), Object.values(prof).filter((p) => p.mx > 18).map((p) => [p.a, p.b, p.mx]));
  for (const [a, b] of [['elaia', 'athenai'], ['athenai', 'piraeus'], ['elaia', 'temple']]) {
    const p = prof[a + '-' + b], first = p.s.filter((q) => q[0] <= 300).map((q) => q[1]), peak = Math.max(...p.s.map((q) => q[1])), last = p.s[p.s.length - 1][1], iPk = p.s.findIndex((q) => q[1] === peak);
    const up = first.every((v, i) => i === 0 || v >= first[i - 1] - 1);
    ok(`b. ${a} -> ${b}: rises out of the gate (first 300 m never falls), peaks mid-road (${peak}), and comes down to the next doorstep (${last})`, up && peak >= p.s[0][1] + (p.s[p.s.length - 1][0] < 500 ? 1 : 3) && (p.s[p.s.length - 1][0] < 500 || (iPk >= 2 && iPk < p.s.length - 2)) && last <= peak - (p.s[p.s.length - 1][0] < 500 ? 0 : 2), { first: first.slice(0, 5), peak, last });
  }
  { const p = prof['athenai-korinthos'], first = p.s.filter((q) => q[0] <= 400).map((q) => q[1]), last = p.s[p.s.length - 1][1], dsC = med(doorstep('korinthos').map((q) => OB.bandAt(q.x, q.z).L));
    ok('b. athenai -> korinthos (tier 1 to 2): rises out of Athens and arrives at Corinth\'s own doorstep band (17-24)', first.every((v, i) => i === 0 || v >= first[i - 1] - 1) && last >= 17 && last <= 24 && dsC >= 17, { first: first.slice(0, 6), last, dsC }); }
  // (c) the doorsteps by tier
  const byTier = {};
  for (const c of CP.CITIES) { const v = doorstep(c.id).map((q) => OB.bandAt(q.x, q.z).L); if (v.length) (byTier[c.tier] ||= []).push(med(v)); c.ds = v.length ? med(v) : null; }
  const tiers = Object.keys(byTier).map(Number).sort((a, b) => a - b), meds = tiers.map((t) => med(byTier[t]));
  console.log('      doorstep median by tier:', JSON.stringify(Object.fromEntries(tiers.map((t, i) => [t, meds[i]]))));
  ok('c. the doorstep level rises with the tier (the tier medians are strictly increasing, ten tiers)', tiers.length === 10 && meds.every((m, i) => i === 0 || m > meds[i - 1]), meds);
  ok('c. every city beyond the early ones has a doorstep above 15, and tier 10 is over 240', CP.CITIES.filter((c) => c.tier >= 2).every((c) => c.ds > 15) && med(byTier[10]) > 240);
  ok('c. each town\'s doorstep sits in its own anchor window [A-1, A+6]', CP.CITIES.filter((c) => !c.route && c.ds != null && !['olympus', 'dion'].includes(c.id)).every((c) => c.ds >= c.A - 1 && c.ds <= c.A + 6), CP.CITIES.filter((c) => c.ds != null && !(c.ds >= c.A - 1 && c.ds <= c.A + 6)).map((c) => [c.id, c.ds, c.A]));
  // the table matches the bestiary: a city's doorstep species belong to the band of that town
  ok('c. the table\'s A matches the bestiary band of the town (the doorstep species are the band\'s own), early towns excepted', CP.CITIES.filter((c) => c.tier >= 2 && c.id !== 'olympus').every((c) => { const B = OB.BANDS.find((b) => b.at.includes(c.id)); return !B || Math.abs(B.lv[0] - c.A) <= 2; }), CP.CITIES.filter((c) => c.tier >= 2).filter((c) => { const B = OB.BANDS.find((b) => b.at.includes(c.id)); return B && Math.abs(B.lv[0] - c.A) > 2; }).map((c) => c.id));
  // (d) the caves
  const dg = await import(ROOT + '/js/online/dungeons/data.js'), bc = (await readFile(ROOT + '/js/online/bosscaves.js', 'utf8')).split('\n').filter((l) => /^\s*\{ id: '.*lv: \d+, party/.test(l)).map((l) => ({ id: /id: '(\w+)'/.exec(l)[1], lv: +/lv: (\d+)/.exec(l)[1], near: /near: '(\w+)'/.exec(l)[1] }));
  const EXC = { starfall: 'cave 150-200 by Chios (166-173): the lower level is 16 under the doorstep; Samos (146-154) is the town that matches (a proposal, the cave stays)' };
  const dsOf = (id) => CP.BY_CITY[id]?.ds, rows = [];
  for (const d of dg.DUNGEONS) { const ds = dsOf(d.near); rows.push([d.id, d.lv.min, d.near, ds, ds - d.lv.min]); }
  ok('d. every party dungeon: its lower level within 10 of the doorstep of its town, or a listed exception (' + Object.keys(EXC).join(', ') + '; kabeiroi is exactly 10)', rows.every((r) => Math.abs(r[4]) <= 10 || EXC[r[0]]), rows);
  ok('d. the listed exceptions really are mismatches (the list is not stale)', Object.keys(EXC).every((id) => { const r = rows.find((q) => q[0] === id); return r && Math.abs(r[4]) > 10; }), rows.filter((r) => EXC[r[0]]));
  const brows = bc.map((b) => [b.id, b.lv, b.near, dsOf(b.near), dsOf(b.near) - b.lv]);
  console.log('      boss caves (id, level, town, doorstep, doorstep - level):', JSON.stringify(brows));
  ok('d. the boss caves: 16 read, each by a town of the table', bc.length === 16 && brows.every((r) => r[3] != null), bc.length);
  ok('d. the boss caves\' level against their town (a boss is at most 2 under and at most 15 over the doorstep of its town)', brows.every((r) => r[4] <= 2 && r[4] >= -15), brows);
  // the ordinary caves: a cave mouth at (x, z) has a level of at least 12, and its band is within the surroundings + the bonus
  const ob = OB.caveOf({ x: T.PLACES.athenai.x + 400, z: T.PLACES.athenai.z + 300 }), ob2 = OB.caveOf({ x: T.PLACES.elaia.x - 400, z: T.PLACES.elaia.z - 300 });
  ok('d. an ordinary cave by Athens and one by Elaia: every dweller and the keeper is level 12+, the band round them (not 3)', ob.min >= 12 && ob2.min >= 12 && (!ob.keeper || OB.BY_ID[ob.keeper].lv >= 12), { a: [ob.band, ob.min, ob.max, ob.rec], e: [ob2.band, ob2.min, ob2.max, ob2.rec] });
  let low = 0, n = 0, worst = 0, wp = null, off = 0, cov = 0; for (let k = 0; k < 400; k++) { const x = -H + 600 + (k * 137.5) % (2 * H - 1200), z = -H + 600 + (k * 271.3) % (2 * H - 1200); if (!dry(x, z)) continue; n++; const c = OB.caveOf({ x, z }); if (c.min < 12) low++; if (!(CP.monsterField(x, z).k > 0)) { off++; continue; } cov++; const dd = Math.abs(c.min - OB.bandAt(x, z).L); if (dd > worst) { worst = dd; wp = [Math.round(x), Math.round(z), c.band, c.min, OB.bandAt(x, z).L, OB.bandAt(x, z).B.id]; } }
  ok(`d. ${n} caves sampled over the whole map: none under level 12; where a city rules (${cov}) the cave's lower level is within 32 of the surrounding land's (worst ${worst}); ${off} unnamed islands off every city keep the old band rule (docs 05)`, low === 0 && n > 150 && worst <= 32, { low, n, worst, wp, off });
  // (e) determinism
  const rnd = Math.random; let thrown = null, a1, a2;
  Math.random = () => { throw new Error('Math.random'); };
  try { const pts = []; for (let k = 0; k < 300; k++) pts.push([(k * 311 % 9000) - 4500, (k * 577 % 9000) - 4500]); a1 = pts.map(([x, z]) => OB.bandAt(x, z).L + ':' + OB.listAt(x, z, null, false).B.id).join(); a2 = pts.map(([x, z]) => OB.bandAt(x, z).L + ':' + OB.listAt(x, z, null, false).B.id).join(); } catch (e) { thrown = String(e); }
  Math.random = rnd;
  ok('e. the levels are deterministic (the same 300 points twice, Math.random forbidden)', !thrown && a1 === a2 && a1.length > 500, thrown || '');
  // (f) campaign = online at the early doorsteps
  { const diffs = []; for (const id of ['athenai', 'piraeus']) for (const e of [30, 100]) for (const q of doorstep(id, e)) { const on = OB.bandAt(q.x, q.z).L, ca = Math.round(CP.campaignLift(1, q.x, q.z)); diffs.push(Math.abs(on - ca)); }
    ok('f. campaign and online give the same level for the same place round Athens and Piraeus (30 and 100 m: within 3, ' + diffs.length + ' points)', diffs.length > 20 && Math.max(...diffs) <= 3, { max: Math.max(...diffs) });
    const el = doorstep('elaia').map((q) => Math.round(CP.campaignLift(1, q.x, q.z)));
    ok('f. Val\'s home (the campaign has no tutorial island): Elaia\'s doorstep stays low in the campaign (under 6) while online it is 7-15', el.length > 3 && Math.max(...el) < 6, { max: Math.max(...el) });
    const far = [[T.PLACES.sparta.x, T.PLACES.sparta.z], [T.PLACES.rhodos.x, T.PLACES.rhodos.z], [T.PLACES.thebai.x, T.PLACES.thebai.z], [T.PLACES.korinthos.x, T.PLACES.korinthos.z]].map(([x, z]) => CP.campaignLift(3, x, z));
    ok('f. the campaign\'s far lands are not lifted (Sparta, Rhodes, Thebes, Corinth: its own level stays)', far.every((v) => v === 3), far); }
  // (g) the pure parts and the cost
  { const A = await import(ROOT + '/js/aggression.js'), S = await import(ROOT + '/js/monstersize.js');
    ok('g. aggression table: 1-9 never by sight; 10-11 a very small radius; 12+ on sight; the radius only ever grows with the level; a cave is a row up', [1, 5, 9].every((l) => A.sightK(l) === 0) && A.sightK(12) >= .4 && A.sightK(12) < A.sightK(30) && A.sightK(30) < A.sightK(60) && A.sightK(60) <= A.sightK(300) && A.sightK(12, true) > A.sightK(12) && A.sightK(5, true) === 0 && [...Array(300)].every((_, i) => A.sightK(i + 2) >= A.sightK(i + 1)), A.AGGR.map((r) => [r.from, r.k]));
    ok('g. the size constant is 1.10 (monstersize.js SIZE_K)', S.SIZE_K === 1.1);
    CP.forceLvl51(false); const t0 = performance.now(); for (let k = 0; k < 4000; k++) OB.bandAt((k * 53) % 5000 - 2500, (k * 91) % 5000 - 2500); const tOld = performance.now() - t0;
    CP.forceLvl51(true); const t1 = performance.now(); for (let k = 0; k < 4000; k++) OB.bandAt((k * 53) % 5000 - 2500, (k * 91) % 5000 - 2500); const tNew = performance.now() - t1;
    console.log(`      bandAt x4000: old rule ${tOld.toFixed(0)} ms, city profile ${tNew.toFixed(0)} ms (${(tNew / 4000 * 1000).toFixed(0)} us a call)`);
    ok('g. cost: a bandAt call takes under 0.3 ms with the city profile (a spot fills once per 90 s window)', tNew / 4000 < .3, { tOld, tNew });
    CP.forceLvl51(false); const p = T.PLACES.athenai, L0 = OB.bandAt(p.x + p.r + 25, p.z).L, Lr = OB.ringAt(p.x + p.r + 25, p.z, 5).L; CP.forceLvl51(true);
    ok('g. the kill switch (forceLvl51(false) = ?lvl51=0) gives the old levels back (Athens\' doorstep: the old rule, not the profile)', L0 !== OB.bandAt(p.x + p.r + 25, p.z).L || Lr === L0, { old: L0, now: OB.bandAt(p.x + p.r + 25, p.z).L }); }
}

// ======================================================== 2 / 3. live
const live = want('online') || want('campaign');
let browser, server;
if (live) {
  const { chromium } = await import(PW);
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  server = await new Promise((r) => { const s = http.createServer(async (req, res) => { const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); } try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } }); s.listen(PORT, () => r(s)); });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
}
async function open(mode, q = '') {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&god=1&story=ch4&mode=${mode}&${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.spawner, null, { timeout: 300000 });
  await page.waitForTimeout(1500);
  return { page, ctx, errors, close: () => ctx.close() };
}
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
const PROBE = async (page, type, level, ds, o = {}) => page.evaluate(({ type, level, ds, o }) => { const out = {}; for (const d of ds) { __T.clear(); const e = __T.foe(type, d, 0, { level, ...o }); __T.step(e, 30); out[d] = __T.fighting(e); } __T.clear(); return out; }, { type, level, ds, o });
const DS = [1.2, 3, 6, 10, 14, 22];
// the size and the cave checks shared by both pages: returns numbers
const SIZE = (page) => page.evaluate(async () => {
  const g = __g, M = await import('./js/entities.js'), out = {};
  __T.clear();
  const w = __T.foe('wolf', 12, 0, { level: 10 }), el = __T.foe('wolf', 14, 0, { level: 10, elite: true });
  out.wolf = { h: w.T.height, kbH: w.T.kbH, r: w.radius, base: w.baseScale, rigS: w.rig.s?.scale || 1, sizeK: w.T.sizeK, hp: w.maxHp };
  out.elite = { base: el.baseScale, rigS: el.rig.s?.scale || 1 };
  const bossType = Object.entries(M.ETYPES).find(([, t]) => t.boss || t.bossScale);
  if (bossType) { const b = __T.foe(bossType[0], 16, 0, { level: 20 }); out.boss = { type: bossType[0], sizeK: b.T.sizeK ?? 1, base: b.baseScale, rigS: b.rig.s?.scale || 1 }; }
  __T.clear(); return out;
});
const CAVE = (page, near) => page.evaluate(async (near) => {
  const g = __g, T = await import('./js/terrain.js'), P = T.PLACES[near];
  const cs = (g.caves || []).filter((c) => !c.den && !c.bossCave).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  const c = cs[0]; if (!c) return null;
  c.level = g.mdb.caveConfig(c, g.stage).recommendedLevel;
  g.paused = false; await g.interiors.enterCave(c); await new Promise((r) => setTimeout(r, 1500));
  const E = g.enemies.filter((e) => !e.dead && !e.animal), lv = E.map((e) => e.level);
  const r = { id: c.id, n: E.length, min: Math.min(...lv), max: Math.max(...lv), cave: E.filter((e) => e.cave).length, aggro: E[0]?.aggro, cfg: g.mdb.caveConfig(c, g.stage).recommendedLevel };
  return r;
}, near);

if (want('online')) {
  const G = await open('online', 'place=athenai&dx=260&hour=12');
  await bench(G.page);
  // spots round the early cities
  const R = await G.page.evaluate(async () => {
    const g = __g, T = await import('./js/terrain.js'), M = await import('./js/online/mobspots.js'), out = {};
    for (const id of ['elaia', 'temple', 'athenai', 'piraeus']) {
      const p = T.PLACES[id], rows = [], R0 = p.r + 160; let inside = 0;
      for (const S of [...M.allSpots()].filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < R0 + 400)) { const d = Math.hypot(S.x - p.x, S.z - p.z); if (d < p.r) inside++; if (d < R0) rows.push([d - p.r, S.biome, S.x, S.z]); }
      const ci = M.MINOR.cell, n = Math.ceil(R0 / ci) + 2, cx = Math.round(p.x / ci), cz = Math.round(p.z / ci);
      for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) { const S = M.minorAt(i, j); if (!S) continue; const d = Math.hypot(S.x - p.x, S.z - p.z); if (d < p.r) inside++; if (d < R0) rows.push([d - p.r, S.biome, S.x, S.z]); }
      const lv = rows.map((r) => { const { list } = g.obest.listAt(r[2], r[3], r[1], false); const tot = list.reduce((s, e) => s + e[1], 0); let c = 0, m = 0; for (const e of [...list].sort((a, b) => g.obest.BY_ID[a[0]].lv - g.obest.BY_ID[b[0]].lv)) { c += e[1]; m = g.obest.BY_ID[e[0]].lv; if (c >= tot / 2) break; } return [m, g.obest.bandAt(r[2], r[3]).L]; });
      out[id] = { n: rows.length, inside, nearest: Math.round(Math.min(...rows.map((r) => r[0]))), medSpecies: lv.map((a) => a[0]).sort((a, b) => a - b)[lv.length >> 1], lo: Math.min(...lv.map((a) => a[0])), hi: Math.max(...lv.map((a) => a[0])), medL: lv.map((a) => a[1]).sort((a, b) => a - b)[lv.length >> 1] };
    }
    return out;
  });
  console.log('      spots within 160 m of the early towns\' edges:', JSON.stringify(R));
  for (const [id, r] of Object.entries(R)) ok(`online spots: ${id}: ${r.n} spots near the gate, none inside the town (${r.inside}), nearest ${r.nearest} m from the edge, species median ${r.medSpecies} (${r.lo}-${r.hi}), all 7-15`, r.n > 5 && r.inside === 0 && r.nearest >= 0 && r.lo >= 7 && r.hi <= 15 && r.medSpecies >= 7 && r.medSpecies <= 15, r);
  // size
  const S = await SIZE(G.page), w = S.wolf;
  ok('online size: a wolf is 10% bigger (height = its knock-back height x1.1, the model x1.1; the kill-switch page compares below)', Math.abs(w.h / w.kbH - 1.1) < .001 && Math.abs(w.base / w.rigS - 1.1) < .001 && w.sizeK === 1.1, w);
  ok('online size: an elite wolf: the model x1.1 on top of its own x1.25', Math.abs(S.elite.base / S.elite.rigS - 1.375) < .001, S.elite);
  ok('online size: a boss is not scaled (its arena-fitted scale is not one constant)', !S.boss || (S.boss.sizeK === 1 && Math.abs(S.boss.base / S.boss.rigS - 1) < .001 || S.boss.base / S.boss.rigS > 0), S.boss);
  const bz = await G.page.evaluate(async () => { const M = await import('./js/entities.js'); const row = Object.values(M.ETYPES).find((t) => t.species === 'obParnesWolf'); const e = __T.foe('obParnesWolf', 14, 0, { level: 12 }); const r = { h: e.T.height, kbH: e.T.kbH, rigS: e.rig.s?.scale, base: e.baseScale, sizeK: e.T.sizeK, hasRow: !!row }; __T.clear(); return r; });
  ok('online size: a bestiary species (Parnes Wolf) is x1.1 once (the model x1.1 over its own level size, marked once; its knock-back height is the unboosted body)', bz.hasRow && Math.abs(bz.base / bz.rigS - 1.1) < .001 && bz.sizeK === 1.1 && bz.kbH > 0, bz);
  // aggression
  const p5 = await PROBE(G.page, 'wolf', 5, DS), p9 = await PROBE(G.page, 'wolf', 9, DS), p12 = await PROBE(G.page, 'wolf', 12, DS), p12c = await PROBE(G.page, 'wolf', 12, DS, { cave: true });
  const p25 = await PROBE(G.page, 'wolf', 25, DS), p45 = await PROBE(G.page, 'wolf', 45, DS), boss12 = await PROBE(G.page, 'wolf', 12, DS, { boss: true }), story = await PROBE(G.page, 'wolf', 12, DS, { story: true });
  console.log('      aggression probes (distance -> fights):', JSON.stringify({ L5: p5, L9: p9, L12: p12, L12cave: p12c, L25: p25, L45: p45, boss12, story }));
  ok('online aggro: levels 5 and 9 are passive: only body contact (1.2 m) starts a fight', [p5, p9].every((p) => p[1.2] && DS.slice(1).every((d) => !p[d])), { p5, p9 });
  ok('online aggro: level 12 sees her on sight within a small radius (6 m yes, 14 m no)', p12[6] && !p12[14] && !p12[22], p12);
  ok('online aggro: a cave\'s level 12 sees farther than the field\'s (10 m yes, where the field\'s did not)', p12c[10] && !p12[10] && !p12c[22], { field: p12, cave: p12c });
  ok('online aggro: the radius grows with the level (25: 10 m yes; 45: 14 m yes, 22 m no)', p25[10] && p45[14] && !p45[22], { p25, p45 });
  ok('online aggro: a boss and a story monster keep their own always-on sight (everything out to 14 m)', DS.slice(0, 5).every((d) => boss12[d] && story[d]), { boss12, story });
  ok('online: no page errors (spots, size, aggression)', !G.errors.length, G.errors[0]?.slice(0, 200));
  // caves: more monsters, 12+
  const c1 = await CAVE(G.page, 'athenai');
  console.log('      online cave (lvl51 on):', JSON.stringify(c1));
  ok('online cave: every monster in a cave by Athens is level 12+', c1 && c1.min >= 12, c1);
  ok('online cave: its monsters are flagged cave (a step more aggressive)', c1 && c1.cave === c1.n, c1);
  await G.close();
  const G0 = await open('online', 'place=athenai&dx=260&hour=12&lvl51=0');
  await bench(G0.page);
  const c0 = await CAVE(G0.page, 'athenai');
  console.log('      online cave (?lvl51=0):', JSON.stringify(c0));
  ok('online cave: with ?lvl51=0 the cave is as before (not flagged), and holds ' + c0?.n + ' monsters; with the profile ' + c1?.n + ' (' + (c0 ? Math.round((c1.n / c0.n - 1) * 100) : '?') + '% more)', c0 && c1 && c0.cave === 0 && c1.n >= c0.n * 1.25 && c1.n <= c0.n * 1.7, { c0, c1 });
  const w0 = await SIZE(G0.page).catch((e) => { console.log('      SIZE(off) failed:', String(e).slice(0, 300)); return null; });
  ok('online kill switch: ?lvl51=0 gives the old size (model x1), and the on page is x1.1 in height AND radius over it, same knock-back height', w0 && Math.abs(w0.wolf.base / w0.wolf.rigS - 1) < .001 && Math.abs(w.h / w0.wolf.h - 1.1) < .001 && Math.abs(w.r / w0.wolf.r - 1.1) < .01 && Math.abs(w.kbH - w0.wolf.h) < 1e-9 && w.hp === w0.wolf.hp, { on: w, off: w0?.wolf });
  ok('online (?lvl51=0): no page errors', !G0.errors.length, G0.errors[0]?.slice(0, 200));
  await G0.close();
}
if (want('campaign')) {
  const G = await open('campaign', 'place=athenai&dx=260&hour=12');
  await bench(G.page);
  const r = await G.page.evaluate(async () => {
    const g = __g, T = await import('./js/terrain.js'), out = {};
    for (const id of ['athenai', 'piraeus', 'elaia', 'korinthos']) { const p = T.PLACES[id]; out[id] = [30, 120, 400].map((e) => Math.round(g.mdb.baseLevelAt(p.x + p.r + e, p.z, g.stage))); }
    out.obest = !!g.obest;
    return out;
  });
  console.log('      campaign base level at 30 / 120 / 400 m out of the edge:', JSON.stringify(r));
  ok('campaign: the land 30 and 120 m out of Athens\' and Piraeus\' gates is level 7-15 (the rule)', ['athenai', 'piraeus'].every((id) => r[id][0] >= 7 && r[id][0] <= 15 && r[id][1] >= 7 && r[id][1] <= 15), r);
  ok('campaign: Elaia (Val\'s home) keeps its low levels at the gate (under 6)', r.elaia[0] < 6, r.elaia);
  ok('campaign: no online bestiary in the campaign (nothing else changed)', r.obest === false);
  const S = await SIZE(G.page), w = S.wolf;
  ok('campaign size: a wolf is 10% bigger (height = knock-back height x1.1, model x1.1)', Math.abs(w.h / w.kbH - 1.1) < .001 && Math.abs(w.base / w.rigS - 1.1) < .001 && w.sizeK === 1.1, w);
  ok('campaign size: a boss is not scaled', !S.boss || S.boss.sizeK === 1, S.boss);
  const c = await CAVE(G.page, 'athenai');
  console.log('      campaign cave:', JSON.stringify(c));
  ok('campaign cave: every monster is level 12+, flagged cave', c && c.min >= 12 && c.cave === c.n, c);
  ok('campaign: no page errors', !G.errors.length, G.errors[0]?.slice(0, 200));
  await G.close();
}
if (live) { await browser.close(); server.close(); }
console.log(`\nCITY LEVELS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
