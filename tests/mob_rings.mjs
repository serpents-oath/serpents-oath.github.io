// (lvl51, 09.11: this suite now pins the ?lvl51=0 path: the rings were replaced by the city profile, tests/city_levels.mjs.)
// BETA ONLINE outer monster rings round the early towns (Roy 07.11, branch mobs41: "monsters only up to level 10-12 round the first
// towns, and you already arrive at 16+"). js/online/bestiary.js RING + the bands attica_out (12-16) and attica_far (17-22).
//   1. tables (node, no browser): the two ring bands and their species (types, levels inside the band, 4-8 day species, one elite,
//      every body exists), the table validates, the ring's level never falls under the land's own and never rises under 450 m
//      of a town, the typical level rises with distance from each early town (monotone), reaches 20+ at the ring's outer edge,
//      and the rest of the game's map (outside every ring) is picked exactly as before
//   2. live (headless online page): spots filled inside the rings hold only the rings' species at their own levels (12-22), the
//      pack sizes and the number of wild monsters stay inside the caps (online/mobs.js WILD_CAP, 10 a pack), no page errors
//   PORT=9786 node tests/mob_rings.mjs [tables|live] [--table]   (--table prints the table docs/monsters/early-ring-levels.md holds)
// Prints one line per check and "MOB RINGS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9786);
const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--')), want = (s) => !only.length || only.includes(s), PRINT = args.includes('--table');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info).slice(0, 700) : ''}`); };

// ======================================================== 1. tables
if (want('tables')) {
  const R = ROOT + '/js/';
  const T = await import(R + 'terrain.js'), OL = await import(R + 'online/levels.js'), OB = await import(R + 'online/bestiary.js');
  T.initTerrain?.();
  (await import(R + 'cityprofile.js')).forceLvl51(false); // lvl51 (09.11): the outer rings are the ?lvl51=0 path now; the city profile that replaces them is tests/city_levels.mjs
  OL.setStart({ x: 51, z: -476 }); // (the start hamlet's place, as the live page reports it: the default START)
  OB.install({}, { ETYPES: {}, META: {}, BESTIARY: {}, SPECIES: [], PLANS: {}, ABIL: {}, FEATS: {}, MD: { setCaveHook() {} }, levels: OL, terrain: T });
  const bad = OB.validate();
  ok('1. the bestiary table validates (levels inside bands, 4-8 day species, one elite a band, no skills under 60)', bad.length === 0, bad.slice(0, 5));
  const bands = ['attica_out', 'attica_far'].map((id) => OB.BAND_BY_ID[id]);
  ok('1. the two ring bands exist, 12-16 and 17-22, not tied to an anchor', bands.every(Boolean) && bands[0].lv.join() === '12,16' && bands[1].lv.join() === '17,22' && bands.every((B) => B.ring && !B.at.length));
  const types = new Set(bands.flatMap((B) => B.rows.map((r) => r.b)));
  ok('1. the rings hold 10+ kinds of body (satyr, wolf, harpy, boar, bandit, centaur, werewolf, centipede, lamia, stymphalian, trapdoor spider, gryphon)', types.size >= 10, [...types]);
  for (const B of bands) {
    const day = B.rows.filter((r) => !r.elite && !r.night && r.hab !== 'cave');
    ok(`1. ${B.id}: ${day.length} day species, ${B.rows.length} rows, one elite, a cave dweller, a night kind, every level in ${B.lv}`, day.length >= 5 && B.rows.length <= 10 && B.rows.filter((r) => r.elite).length === 1 && B.rows.some((r) => r.hab === 'cave') && B.rows.some((r) => r.night) && B.rows.every((r) => r.lv >= B.lv[0] && r.lv <= B.lv[1]));
  }
  const tops = bands.map((B) => B.rows.map((r) => r.lv));
  ok('1. the ring species cover 12 to 22 (a species at both ends)', Math.min(...tops[0]) === 12 && Math.max(...tops[1]) === 22);
  const ids = OB.ROWS.map((r) => r.id); ok('1. no duplicate species id', new Set(ids).size === ids.length);

  // the field: rays from each early town
  const CITIES = Object.keys(OB.RING.cities), land = (x, z) => T.inWorld(x, z) && T.heightAt(x, z) > 1.2;
  const exc = (x, z) => Math.min(...CITIES.map((c) => Math.hypot(x - T.PLACES[c].x, z - T.PLACES[c].z) - OB.RING.cities[c])); // m past the nearest ring's start (<= 0: inside it)
  const ES = [-250, 50, 200, 350, 500, 650, 800, 950, 1100, 1250, 1400, 1550]; // m past each town's ring start
  let under = 0, nearRaised = 0, samples = 0, outsidePicks = 0, outsideSame = 0;
  const med = (a) => { const v = a.slice().sort((p, q) => p - q); return v.length ? v[v.length >> 1] : null; };
  const table = {};
  for (const c of CITIES) {
    const p = T.PLACES[c]; table[c] = [];
    for (const e of ES) {
      const d = OB.RING.cities[c] + e; if (d < 120) continue;
      const raw = [], ring = [], top = [], onL = [], onTop = [], bandIds = new Set(); let on = 0, n = 0;
      for (let k = 0; k < 72; k++) {
        const a = k / 72 * Math.PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!land(x, z)) continue;
        if (exc(x, z) < e - 1) continue; // (this town's ring is the nearest one)
        const b0 = OB.bandAt(x, z, undefined, true), b1 = OB.bandAt(x, z), r = OB.ringAt(x, z, b0.L); n++; samples++;
        if (b1.L < b0.L) under++; if (exc(x, z) <= 0 && (b1.L !== b0.L || b1.B !== b0.B)) nearRaised++;
        raw.push(b0.L); ring.push(b1.L); if (r.on) { on++; onL.push(b1.L); } bandIds.add(b1.B.id);
        const sp = b1.B.rows.filter((q) => !q.elite && !q.night && q.hab !== 'cave'), tp = Math.max(...sp.map((q) => q.lv)); top.push(tp); if (r.on) onTop.push(tp);
        if (!r.on) { outsidePicks++; if (b1.B === b0.B && b1.L === b0.L) outsideSame++; }
      }
      table[c].push({ e, d, n, rawL: med(raw), ringL: med(ring), top: med(top), on, onL: med(onL), onTop: med(onTop), bands: [...bandIds] });
    }
  }
  ok('1. the ring never lowers a level (all samples)', under === 0 && samples > 500, { under, samples });
  ok('1. nothing changes inside a ring\'s start (450 m Athens and Piraeus, 700 the Temple, 800 Elaia: the towns\' own ground is as it was)', nearRaised === 0, { nearRaised });
  ok('1. outside the rings the band and level are exactly as before', outsidePicks > 100 && outsideSame === outsidePicks, { outsidePicks, outsideSame });
  // monotone typical level with distance, per town, over the ring's own land (the points the ring covers), 450..1500 m
  for (const c of CITIES) {
    const col = table[c].filter((r) => r.e > 0 && r.e <= 1250 && r.on >= 3 && r.onL != null);
    if (col.length < 2) { ok(`1. ${c}: little dry land in its ring (${col.length} radii with 3+ samples): the ring is checked on the other towns`, true); continue; }
    const mono = col.every((r, i) => i === 0 || r.onL >= col[i - 1].onL - 1), tmono = col.every((r, i) => i === 0 || r.onTop >= col[i - 1].onTop);
    ok(`1. ${c}: the typical level in its ring never falls outward (${col.map((r) => r.onL).join(' ')}), nor does its species' top (${col.map((r) => r.onTop).join(' ')})`, mono && tmono, col.map((r) => [r.d, r.onL, r.onTop]));
  }
  // analytic ramp: on a flat low field the ring's own level is 11 at 450 m and rises to its cap, never beyond
  OL.setStart({ x: 5000, z: 5000 }); // (far: the start's own ceiling out of the way)
  { const A = [{ id: 'athenai', x: 0, z: 0, lv: 8 }], ramp = [], F0 = OB.RING.cities.athenai; let mono = true, last = -1;
    for (let d = 300; d <= 2100; d += 50) { const r = OB.ringAt(d, 0, 1, A); ramp.push([d, r.L, r.on]); if (d - F0 <= OB.RING.end - OB.RING.endFade) { if (r.L < last) mono = false; last = r.L; } }
    const inside = ramp.filter((q) => q[2]);
    ok('1. the ring\'s own ramp (flat field, one town): off inside its start (450 m), never falls to 1600 m out, 20+ by 1350 m out, at most the cap ' + OB.RING.cap + ', off past ' + (F0 + OB.RING.end) + ' m',
      mono && ramp.filter((q) => q[0] <= F0).every((q) => !q[2] && q[1] === 1) && inside.length > 20 && ramp.find((q) => q[0] === 1350)[1] >= 20 && Math.max(...ramp.map((q) => q[1])) === OB.RING.cap && ramp.filter((q) => q[0] >= F0 + OB.RING.end).every((q) => q[1] === 1), ramp.filter((_, i) => i % 3 === 0).map((q) => q.slice(0, 2).join(':')).join(' '));
    // a level the land already has above the ring is kept; an anchor of level 10+ within 350 m takes the ring off
    ok('1. a land level over the ring\'s is kept', OB.ringAt(900, 0, 40, A).L === 40);
    ok('1. within 350 m of a level 10+ anchor (the Road of Dead Heroes, Corinth) the ring is off', !OB.ringAt(900, 0, 1, [...A, { id: 'heroes', x: 900, z: 300, lv: 12 }]).on && OB.ringAt(900, 0, 1, [...A, { id: 'heroes', x: 900, z: 300, lv: 12 }]).L === 1);
  }
  OL.setStart({ x: 51, z: -476 });
  if (PRINT) { for (const c of CITIES) { console.log('## ' + c); for (const r of table[c]) console.log(`  d${r.d} (+${r.e}) n${r.n} raw L ${r.rawL} -> ${r.ringL}  top day species ${r.top}  in ring ${r.on} (typical ring L ${r.onL}, top ${r.onTop})  bands ${r.bands.join('/')}`); } }
  // the sea is read as it was (no ring in its level)
  { const p = T.PLACES.piraeus; let same = true, n = 0; for (let k = 0; k < 200; k++) { const x = p.x + (k % 20 - 10) * 140, z = p.z + (Math.floor(k / 20) - 5) * 140; if (!T.inWorld(x, z)) continue; n++; if (OB.seaBandAt(x, z).L !== OB.bandAt(x, z, undefined, true).L) same = false; } ok('1. the sea\'s band is read from the land\'s own level (no ring)', same && n > 100); }
}

// ======================================================== 2. live
if (want('live')) {
  const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
  const { chromium } = await import(PW);
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  const server = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=300&story=ch2&place=elaia&hour=11&lvl51=0`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  await page.evaluate(() => { __g.godmode = true; });
  const L = await page.evaluate(async () => {
    const g = __g, OB = g.obest, T = await import('/js/terrain.js'), MB = await import('/js/online/mobs.js'), SP = g.spawner.spots, out = { places: {}, ringSpots: 0, startPoint: g.onlineLevels.startPoint(), cap: MB.WILD_CAP, maxWild: 0 };
    for (const place of ['athenai', 'piraeus', 'elaia', 'temple']) {
      const P = T.PLACES[place], rows = [], found = [];
      // ring points: along rays out of the town, where the spot's band is a ring band
      for (let d = 600; d <= 1700 && found.length < 4; d += 100) for (let k = 0; k < 36 && found.length < 4; k++) {
        const a = k / 36 * 6.283, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
        if (!T.inWorld(x, z) || T.heightAt(x, z) < 1.5) continue;
        const b = OB.bandAt(x, z); if (b.B.ring && !found.some((f) => Math.hypot(f.x - x, f.z - z) < 500)) found.push({ x, z, band: b.B.id, L: b.L });
      }
      for (const f of found) {
        for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); SP.state.clear();
        await g.teleport(f.x, f.z);
        const gen = SP.gen(); let nSpot = 0, wild = 0;
        for (const S of SP.near(f.x, f.z, 170)) {
          if (wild >= out.cap) break; // (as the spots' tick: nothing wakes past WILD_CAP, online/mobspots.js tick)
          if (!SP.clear(S)) continue; const want = OB.bandAt(S.x, S.z);
          const n = SP.fill(S, SP.st(S), out.cap - wild, gen); nSpot++; wild += n;
          if (n > 10) out.bigPack = n;
          for (const e of SP.st(S).live || []) if (!OB.BY_ID[e.type]?.sea) rows.push({ id: e.type, lv: e.level, fixed: e.T.fixedLv, band: e.T.obBand, want: want.B.id, leader: !!e.leader, elite: !!e.elite, ring: !!want.B.ring });
        }
        out.maxWild = Math.max(out.maxWild, wild, g.spawner.wild().length); out.ringSpots += nSpot;
      }
      for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead);
      out.places[place] = { found: found.map((f) => `${f.band} L${f.L}`), rows };
    }
    return out;
  });
  console.log('      start point:', JSON.stringify(L.startPoint));
  const all = Object.values(L.places).flatMap((p) => p.rows);
  for (const [place, v] of Object.entries(L.places)) {
    const ring = v.rows.filter((r) => r.ring), badR = ring.filter((r) => r.band !== r.want || r.lv !== (r.leader ? r.fixed + 4 : r.fixed) || r.fixed < 12 || r.fixed > 22);
    console.log(`      ${place}: ring points ${v.found.join(', ') || 'none'}; ${ring.length} monsters in ring bands; kinds ${[...new Set(ring.map((r) => r.id))].join(',')}; levels ${[...new Set(ring.map((r) => r.lv))].sort((a, b) => a - b).join(',')}`);
    ok(`2. live spots in the ring round ${place}: only the ring bands' species at their own levels (12-22; a leader +4)`, v.found.length >= 1 && ring.length >= 4 && badR.length === 0, { found: v.found, n: ring.length, bad: badR.slice(0, 3) });
  }
  const ringAll = all.filter((r) => r.ring);
  ok('2. both ring bands appear live (12-16 and 17-22)', new Set(ringAll.map((r) => r.band)).size === 2, [...new Set(ringAll.map((r) => r.band))]);
  ok('2. 8+ ring species met live in total', new Set(ringAll.map((r) => r.id)).size >= 8, [...new Set(ringAll.map((r) => r.id))]);
  ok('2. every pack within 10 and the wild count within WILD_CAP (' + L.cap + ')', !L.bigPack && L.maxWild <= L.cap, { big: L.bigPack, maxWild: L.maxWild, cap: L.cap });
  ok('2. no page errors', errors.length === 0, errors.slice(0, 3));
  await browser.close(); server.close();
}

console.log(`MOB RINGS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
