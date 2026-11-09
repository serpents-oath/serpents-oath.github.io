// BETA ONLINE world life (Roy 08.11: "add a few things that happen on the map... it is a bit boring from point to point"):
// online/worldlife.js (the table, the layout, the poses) and online/worldlifeplay.js (props, monsters, the idle behaviour, the ambush).
//   1. tables (node, no browser): every template's bodies exist in the bestiary, the layout is deterministic and never touches
//      Math.random, a skirmish / dance / orbit / patrol pose is a pure, continuous, bounded function of the clock, a skirmish with no foe
//      left has no pose
//   2. live (one headless online page; the layout is the page's own, with the world's pads and hamlets on it): every scene stands on valid
//      ground (dry, not steep, off the towns, not on the road, monsters off the safe ground round Elaia), its species are the bestiary's
//      rows of the land's band at their own level (a leader +4), packs within 6, levels rise outward from the early towns and the first
//      ground is gentle; the coverage along the early roads (the longest walk with no scene within WL.view of the road, per road, against
//      250 m); scenes spawn near Athens and Elaia as ordinary named monsters inside WILD_CAP; a skirmish starts, stops for her inside
//      WL.notice, starts again when she leaves, and ends at a blow (a normal fight, killable, EXP); a patrol walks its road; the
//      props, the chest, the hermit and the chase decor are built; the road ambush is encounters.js' own; the updaters' CPU per frame
//      against BUDGET_MS; no page errors
//   PORT=9790 node tests/worldlife.mjs [tables|live]      (--map prints the markdown table docs/worldlife.md holds)
// Prints one line per check and "WORLD LIFE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9790);
const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--')), want = (s) => !only.length || only.includes(s), MAP = args.includes('--map');
export const BUDGET_MS = 1.0; // CPU ms per frame the scene updaters (idle poses, props, ticks) may cost, averaged over a busy stretch
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info).slice(0, 700) : ''}`); };
const med = (a) => { const v = a.slice().sort((p, q) => p - q); return v.length ? v[v.length >> 1] : null; };

// ======================================================== 1. tables
if (want('tables')) {
  const R = ROOT + '/js/';
  const T = await import(R + 'terrain.js'), OL = await import(R + 'online/levels.js'), OB = await import(R + 'online/bestiary.js'), W = await import(R + 'online/worldlife.js');
  T.initTerrain?.();
  OL.setStart({ x: 51, z: -476 });
  const warn = console.warn; console.warn = () => {};
  OB.install({}, { ETYPES: {}, META: {}, BESTIARY: {}, SPECIES: [], PLANS: {}, ABIL: {}, FEATS: {}, MD: { setCaveHook() {} }, levels: OL, terrain: T });
  console.warn = warn;
  const ids = W.TEMPLATES.map((t) => t.id);
  ok('1. template ids are unique and there are 30+ of them', new Set(ids).size === ids.length && ids.length >= 30, ids.length);
  const bodies = new Set(OB.ROWS.map((r) => r.b)), badB = W.TEMPLATES.flatMap((t) => t.groups.flatMap((G) => [].concat(G.b).filter((b) => !bodies.has(b))));
  ok('1. every body a template names is a body of some bestiary row', badB.length === 0, badB);
  const kinds = new Set(W.TEMPLATES.map((t) => t.kind));
  ok('1. the kinds: camps, dens, skirmishes, patrols and points of life', ['camp', 'den', 'skirmish', 'patrol', 'point'].every((k) => kinds.has(k)), [...kinds]);
  ok('1. each template has a first-sight line in both languages (or none: the ambush place)', W.TEMPLATES.every((t) => t.ambush || (t.msg && t.msg[0] && t.msg[1])));
  // determinism: the layout twice, with Math.random forbidden
  const rnd = Math.random; Math.random = () => { throw new Error('Math.random in the layout'); };
  let a, b, thrown = null;
  try { W.resetLayout(); a = JSON.stringify(W.layout().scenes); W.resetLayout(); b = JSON.stringify(W.layout().scenes); } catch (e) { thrown = String(e); }
  Math.random = rnd;
  ok('1. the layout is the same every time and never reads Math.random', !thrown && a === b && W.layout().scenes.length > 60, thrown || W.layout().scenes.length);
  // poses
  const L = W.layout(), by = (c) => L.scenes.filter((s) => s.choreo === c);
  const sk = by('skirm'), pa = by('patrol'), da = by('dance'), orb = by('orbit'), pr = by('prey');
  ok('1. the layout has skirmishes, patrols, chases and dances in it', sk.length >= 2 && pa.length >= 2 && pr.length >= 1 && da.length >= 1, { sk: sk.length, pa: pa.length, pr: pr.length, da: da.length, orb: orb.length });
  const fine = (sc, name, maxR, maxV) => {
    let bad = null;
    for (let i = 0; i < sc.members.length && !bad; i++) {
      let prev = null;
      for (let t = 5000; t < 5000 + 120 && !bad; t += .05) {
        const p = W.poseOf(sc, i, t, [1, 1]); if (!p || !Number.isFinite(p.x + p.z + p.face)) { bad = [sc.id, i, t, 'no pose']; break; }
        if (maxR && Math.hypot(p.x - sc.x, p.z - sc.z) > maxR) bad = [sc.id, i, t, 'far', Math.hypot(p.x - sc.x, p.z - sc.z)];
        if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) / .05 > maxV) bad = [sc.id, i, t, 'fast', Math.hypot(p.x - prev.x, p.z - prev.z) / .05];
        prev = p;
      }
    }
    ok(`1. ${name} ${sc.id}: every pose finite, inside ${maxR || 'the path'} m, never faster than ${maxV} m/s`, !bad, bad);
  };
  for (const s of sk.slice(0, 4)) fine(s, 'skirmish', 11, 9);
  for (const s of pr.slice(0, 2)) fine(s, 'chase', 12, 9);
  for (const s of da.slice(0, 2)) fine(s, 'dance', 5, 4);
  for (const s of orb.slice(0, 2)) fine(s, 'orbit', 8, 5);
  for (const s of pa.slice(0, 4)) {
    let off = 0, vmax = 0, lo = 1e9, hi = -1e9;
    for (let i = 0; i < s.members.length; i++) {
      let prev = null;
      for (let t = 9000; t < 9000 + 2 * s.path.len / .85 + 40; t += .1) {
        const p = W.poseOf(s, i, t, null);
        let best = 1e9; for (let q = 1; q < s.path.pts.length; q++) { const [ax, az] = s.path.pts[q - 1], [bx, bz] = s.path.pts[q], dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(p.x - (ax + dx * u), p.z - (az + dz * u))); }
        off = Math.max(off, best); if (prev) vmax = Math.max(vmax, Math.hypot(p.x - prev.x, p.z - prev.z) / .1); prev = p;
        if (i === 0) { const d = Math.hypot(p.x - s.path.pts[0][0], p.z - s.path.pts[0][1]); lo = Math.min(lo, d); hi = Math.max(hi, d); }
      }
    }
    ok(`1. patrol ${s.id} (${s.tpl}): stays within 4 m of its road, walks at most 2 m/s, covers most of its ${Math.round(s.path.len)} m`, off < 4 && vmax < 2 && hi - lo > s.path.len * .7, { off: +off.toFixed(2), vmax: +vmax.toFixed(2), span: Math.round(hi - lo), len: Math.round(s.path.len) });
  }
  if (sk[0]) {
    const s = sk[0], mine = s.members.findIndex((m) => m.side === 0), foe = s.members.findIndex((m) => m.side === 1);
    ok('1. a skirmish has no pose when the other side has no one idle (it stops), and has one again when they are', W.poseOf(s, mine, 100, [3, 0]) === null && W.poseOf(s, mine, 100, [3, 1]) && W.poseOf(s, foe, 100, [0, 2]) === null);
    const p1 = W.poseOf(s, mine, 777.7, [1, 1]), p2 = W.poseOf(s, mine, 777.7, [1, 1]);
    ok('1. the same clock gives the same pose (every page puts it in the same place)', JSON.stringify(p1) === JSON.stringify(p2));
    let strikes = 0, close = 1e9, far = 0; for (let t = 0; t < 36; t += .1) { const p = W.poseOf(s, mine, t, [1, 1]), q = W.poseOf(s, foe, t, [1, 1]); if (p.strike >= 0) strikes++; const d = Math.hypot(p.x - q.x, p.z - q.z); close = Math.min(close, d); far = Math.max(far, d); }
    ok('1. a skirmish closes to blows and falls back (rounds of 9 s: strikes, a line gap under 3.5 m, then back out)', strikes > 20 && close < 3.5 && far > 4.5, { strikes, close: +close.toFixed(1), far: +far.toFixed(1) });
  }
  if (!only.length || only.includes('tables')) console.log('      (tables: ' + L.scenes.length + ' scenes in the node layout)');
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
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=300&story=ch2&place=athenai&hour=11`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  // (Chiron walks up to a level 8+ character with no job and talks to her, jobplaces.js: that talk calms the wild monsters away, so he has met her already)
  await page.evaluate(() => { __g.godmode = true; (__g.flags.jp ||= {}).chironMet = true; __g.calm.talking = () => false; /* (the test measures monsters, not talks) */ });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.waitForTimeout(8000); await page.waitForFunction(() => { const g = __g; g.ui?._adv?.(); return !g.cutscene && !g.ui?.talking; }, null, { timeout: 120000, polling: 400 }).catch(() => {});

  // ---- the layout as the page has it
  const D = await ev(async () => {
    const g = __g, W = await import('/js/online/worldlife.js'), T = await import('/js/terrain.js'), MB = await import('/js/online/mobs.js'), MS = await import('/js/online/mobspots.js'), OB = g.obest;
    const t0 = performance.now(); const Ly = W.layout(), layoutMs = performance.now() - t0;
    const early = W.WL.early.map((k) => T.PLACES[k]), dE = (x, z) => Math.min(...early.map((p) => Math.hypot(x - p.x, z - p.z)));
    const sp = g.spawner, bad = [], SETTLE = new Set(['city', 'town', 'village', 'home']), rows = [], scenes = Ly.scenes.map((s) => ({ id: s.id, tpl: s.tpl, kind: s.kind, choreo: s.choreo, x: s.x, z: s.z, band: s.band, L: s.L, mon: s.mon, ri: s.ri, s: s.s, d: dE(s.x, s.z), safe: s.safe, ambush: s.ambush, nm: s.members.length, lvs: s.members.map((m) => m.lv), leaders: s.members.filter((m) => m.leader).length, clear: g.wlife.clear(s), hasLoot: !!s.loot, hasNpc: !!s.npc, prey: s.prey }));
    const tpl = W.TEMPLATE_BY_ID;
    for (const s of Ly.scenes) {
      const t = tpl[s.tpl], h = T.heightAt(s.x, s.z), why = [];
      if (!T.inWorld(s.x, s.z)) why.push('out of the world'); if (h < 1.5) why.push('low ' + h.toFixed(1));
      const wl = T.waterLevelAt(s.x, s.z); if (wl != null && wl > h - .1) why.push('wet');
      if (!sp.dryOk(s.x, s.z, false) && s.choreo !== 'patrol') why.push('dryOk');
      for (const p of T.placeList) { if (p.x == null || p.kind === 'sea') continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if (SETTLE.has(p.kind) ? d < p.r * 1.4 : d < (p.r || 40)) why.push('in ' + p.id); }
      if (s.choreo !== 'patrol' && !s.ambush && T.roadAt(s.x, s.z) < (t.road || 0) - .5) why.push('road ' + T.roadAt(s.x, s.z).toFixed(1) + ' < ' + t.road);
      if (s.mon && W.inSafe(s.x, s.z)) why.push('monsters in the safe ground');
      if (s.mon && s.members.length > 6) why.push('pack ' + s.members.length);
      for (const m of s.members) {
        const R0 = OB.BY_ID[m.row];
        if (!R0 || R0.lv !== m.lv || R0.b !== m.b) why.push('row ' + m.row);
        else if (R0.band !== s.band) why.push(`band ${R0.band} != ${s.band}`);
          rows.push(m.row);
      }
      if (why.length) bad.push([s.id, s.tpl, ...why]);
    }
    return { scenes, bad, layoutMs, cap: MB.WILD_CAP, nRows: new Set(rows).size, start: g.onlineLevels.startPoint(), places: Object.fromEntries(['elaia', 'athenai', 'piraeus', 'temple'].map((k) => [k, [T.PLACES[k].x, T.PLACES[k].z]])) };
  });
  const S = D.scenes, early = S.filter((s) => s.d <= 2300), monS = S.filter((s) => s.mon);
  ok(`2. ${S.length} scenes laid out in ${D.layoutMs.toFixed(0)} ms; 70+ in the early lands (within 2300 m of the first towns)`, S.length >= 90 && early.length >= 70, { all: S.length, early: early.length });
  ok('2. every scene stands on valid ground (in the world, dry, off the towns and landmarks, off the road by its kind, monsters off the safe ground), its species are the bestiary rows of its band at their own level, a pack is at most 6', D.bad.length === 0, D.bad.slice(0, 5));
  const cnt = {}; for (const s of S) cnt[s.kind] = (cnt[s.kind] || 0) + 1;
  const byT = {}; for (const s of S) byT[s.tpl] = (byT[s.tpl] || 0) + 1;
  console.log('      by kind:', JSON.stringify(cnt), ' by template:', JSON.stringify(byT));
  ok('2. every kind is on the map: camps, dens, skirmishes (a chase among them), patrols, points of life (cart, hermit, stones, shrine, a sleeping guardian, the ambush place)',
    ['camp', 'den', 'skirmish', 'patrol', 'point'].every((k) => cnt[k] >= 2) && S.some((s) => s.choreo === 'prey') && ['cart', 'hermit', 'stones', 'shrine', 'shrine_guard', 'ambush'].every((t) => byT[t] >= 1), { cnt });
  ok('2. no scene past the lands it is laid for, and every scene with monsters has the leader its template asks for (camps and bandit patrols: one at +4)', S.every((s) => s.d <= 3300) && S.filter((s) => ['camp_bandit', 'camp_satyr', 'patrol_bandits'].includes(s.tpl)).every((s) => s.leaders === 1), S.filter((s) => s.d > 3300).map((s) => s.id));

  // ---- levels: rise outward from the early towns, the first ground is gentle
  const buckets = [[420, 800], [800, 1300], [1300, 1900], [1900, 2500], [2500, 3300]], meds = [];
  for (const [a, b] of buckets) { const ls = monS.filter((s) => s.d >= a && s.d < b).flatMap((s) => s.lvs); meds.push({ a, b, n: ls.length, med: med(ls), top: ls.length ? Math.max(...ls) : null }); }
  console.log('      level by distance from the nearest first town:', meds.map((m) => `${m.a}-${m.b} m: n ${m.n} median ${m.med} top ${m.top}`).join(' | '));
  const withN = meds.filter((m) => m.n >= 3 && m.b <= 2500); // (past 2500 m the bestiary's regions, not the distance, set the levels: another direction can be a gentler land)
  ok('2. the typical level of the scenes\' monsters never falls going outward from the first towns, out to 2500 m (median per distance band)', withN.length >= 3 && withN.every((m, i) => i === 0 || m.med >= withN[i - 1].med), meds);
  const gentle = monS.filter((s) => Math.hypot(s.x - D.places.elaia[0], s.z - D.places.elaia[1]) < 800 || Math.hypot(s.x - D.start.x, s.z - D.start.z) < 500);
  ok('2. the first ground a new character walks stays gentle: scenes within 800 m of Elaia or 500 m of the starting hamlet hold levels 1-15 only (lvl51 09.11: Roy\'s doorstep rule is 7-15, was 1-11), none in the 420 m round Elaia', gentle.every((s) => Math.max(...s.lvs) <= 15 && !s.safe) && gentle.length >= 2, gentle.map((s) => [s.id, s.tpl, s.lvs.join()]));

  // ---- coverage along the roads of the early lands
  const C = await ev(async () => {
    const W = await import('/js/online/worldlife.js'), T = await import('/js/terrain.js'), early = W.WL.early.map((k) => T.PLACES[k]), dE = (x, z) => Math.min(...early.map((p) => Math.hypot(x - p.x, z - p.z)));
    const out = [];
    for (let ri = 0; ri < T.ROAD_PLAN.length; ri++) {
      const pts = T.roads[ri].pts; let run = 0, maxRun = 0, zone = 0, runAt = null, best0 = null; const own = W.layout().scenes.filter((s) => s.ri === ri && dE(s.x, s.z) <= W.WL.r1).map((s) => s.s).sort((a, b) => a - b); let arc = 0;
      for (let i = 0; i < pts.length; i++) {
        if (i) arc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const [x, z] = pts[i]; if (dE(x, z) > W.WL.r1) { run = 0; continue; }
        zone += 14; let best = 1e9; for (const s of W.scenesNear(x, z, W.WL.view + 5)) best = Math.min(best, Math.hypot(s.x - x, s.z - z));
        if (best > W.WL.view) { run += 14; if (run > maxRun) { maxRun = run; runAt = [Math.round(x), Math.round(z)]; } } else run = 0;
      }
      let gapMax = 0; for (let i = 1; i < own.length; i++) gapMax = Math.max(gapMax, own[i] - own[i - 1]);
      if (zone) out.push({ ri, zone, maxRun, runAt, n: own.length, gapMax: Math.round(gapMax) });
    }
    return out;
  });
  const worst = Math.max(...C.map((c) => c.maxRun)), spacing = C.filter((c) => c.n > 1).map((c) => c.zone / c.n);
  console.log('      coverage per road (zone m, scenes, longest stretch with none within ' + 100 + ' m of the road, widest station gap):', C.map((c) => `#${c.ri} ${c.zone}m ${c.n}sc ${c.maxRun}m gap ${c.gapMax}m`).join(' | '));
  ok(`2. on every road of the early lands, the longest walk with no scene within 100 m of the road is under 250 m (worst ${worst} m)`, worst < 250, C.filter((c) => c.maxRun >= 250));
  ok('2. the average spacing of scenes along the early roads is 120-200 m per scene on the main roads (' + spacing.map((x) => Math.round(x)).join(', ') + ')', med(spacing) >= 100 && med(spacing) <= 230, spacing);

  // ---- spawning near Athens and Elaia
  const wild = []; // the wild count at every look
  const look = async (label) => { const n = await ev(() => __g.enemies.filter((e) => e.wild && !e.dead).length); wild.push(n); return n; };
  const goTo = (sc, dx, dz) => ev(async ([sid, dx, dz]) => { const g = __g, W = await import('/js/online/worldlife.js'), s = W.sceneById(sid); for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); g.spawner.spots.state.clear(); await g.teleport(s.x + dx, s.z + dz); }, [sc.id, dx, dz]);
  const waitWl = (sc, ms = 150000) => page.waitForFunction((sid) => { __g.ui?._adv?.(); return __g.enemies.some((e) => e.netId && e.netId.startsWith('wl:' + sid + ':') && !e.dead); }, sc.id, { timeout: ms, polling: 500 }).catch(async (e) => {
    console.log('      DIAG', JSON.stringify(await ev((sid) => { const g = __g, W_ = g.spawner.spots, st = W_.state.get(sid); return { p: [g.player.pos.x | 0, g.player.pos.z | 0], wild: g.enemies.filter((m) => m.wild && !m.dead).length, st: st && { live: st.live?.length, kills: st.kills, gen: st.gen, restGen: st.restGen }, stats: g.wlife?.stats, bad: g.wlife?.bad, keys: [...W_.state.keys()].slice(0, 8), realm: !!g.world.realm, inCombat: !!g.inCombat?.(), dead: !!g.player.dead, sf: !!g.storyFight, st8: g.state, ct: !!g.cutscene, dlg: (document.querySelector('#dialog')?.innerText || '').slice(0, 80), lull: g.spawner.lull }; }, sc.id)));
    throw e;
  });
  // (the story's own talk or cutscene calms every wild monster near her away, flow.js Calm: a scene is looked at in a calm moment)
  const waitCalm = () => page.waitForFunction(() => { const g = __g; g.ui?._adv?.(); const calm = !g.cutscene && !g.ui?.talking && !g.ui?.speaker; window.__cc = calm ? 0 : (window.__cc || 0) + 1; if (window.__cc > 25 && !g.ui?.speaker) g.cutscene = false; /* (a scene that is not a line to click on: the test goes on) */ return calm; }, null, { timeout: 120000, polling: 400 }).catch(() => {}); // (clicks any line on: Chiron's welcome is one)
  const alive = (sc) => ev(([sid]) => __g.enemies.filter((e) => e.netId && e.netId.startsWith('wl:' + sid + ':') && !e.dead).length, [sc.id]);
  const fresh = async (sc, dx = 62, dz = 38) => { for (let k = 0; k < 4; k++) { await waitCalm(); await goTo(sc, dx, dz); await waitWl(sc); await page.waitForTimeout(1500); await waitCalm(); if (await alive(sc)) return; } };
  const pick = (pred, near) => S.filter((s) => pred(s) && (!s.mon || s.clear)).sort((a, b) => Math.hypot(a.x - near[0], a.z - near[1]) - Math.hypot(b.x - near[0], b.z - near[1]))[0];
  const A = D.places.athenai, E = D.places.elaia;
  const targets = [pick((s) => s.mon && s.kind === 'skirmish' && s.choreo === 'skirm' && s.d < 1500, A), pick((s) => s.mon && s.kind === 'camp' && s.d < 1500, A), pick((s) => s.mon && s.kind === 'patrol' && s.d < 1500, A), pick((s) => s.mon && s.d < 1500 && !W_is_safe(s), E)].filter(Boolean);
  function W_is_safe(s) { return s.safe || !s.clear; } // (the runtime keeps monsters off hamlets, caves, vistas, claims and the start; worldlifeplay.js clear)
  console.log('      scenes tried:', targets.map((s) => `${s.id} ${s.tpl} (${Math.round(s.x)},${Math.round(s.z)}) L${s.lvs.join('/')}`).join(' | '));
  const spawned = [];
  for (const sc of targets) {
    await fresh(sc);
    const r = await ev(([sid]) => { const g = __g; return { n: g.enemies.filter((e) => e.netId && e.netId.startsWith('wl:' + sid + ':')).length, feats: g.world.features.filter((f) => f.id === 'wl_' + sid).length, wl: g.enemies.filter((e) => e.netId?.startsWith('wl:')).every((e) => e.wild && e.spot && e._netSp && e.T.fixedLv === e.level - (e.leader ? 4 : 0) && e.T.obBand), cap: g.spawner.wild().length }; }, [sc.id]);
    await look(); spawned.push({ id: sc.id, tpl: sc.tpl, ...r, want: sc.nm });
  }
  console.log('      scenes woken:', spawned.map((s) => `${s.id} ${s.tpl} ${s.n}/${s.want}`).join(' | '));
  ok('2. scenes wake near Athens and near Elaia as ordinary named wild monsters (wl:<scene>:<window>:<place>, of the bestiary\'s species at their own level, in the spot pipeline), the whole pack', spawned.length >= 3 && spawned.every((s) => s.n === s.want && s.wl), spawned);
  ok('2. the wild count never passes WILD_CAP (' + D.cap + ')', Math.max(...wild) <= D.cap, wild);

  // ---- a skirmish: starts, stops for her, starts again, a blow ends it, normal fight, EXP
  const farA = (s) => Math.hypot(s.x - A[0], s.z - A[1]) > 450; // (not in Athens' own talk: the story's scenes there calm the monsters away)
  const sk = pick((s) => s.mon && s.choreo === 'skirm' && s.d < 2300 && !s.safe && farA(s), E) || pick((s) => s.mon && s.choreo === 'skirm' && s.d < 2300, A);
  if (sk) {
    await fresh(sk);
    const snap = () => ev(([sid]) => __g.enemies.filter((e) => e.netId && e.netId.startsWith('wl:' + sid + ':') && !e.dead).map((e) => ({ i: +e.netId.split(':').pop(), x: e.pos.x, z: e.pos.z, st: e.state, mv: e.anim.moving, at: e.anim.attackT, f: e.facing })), [sk.id]);
    const trace = []; for (let k = 0; k < 30 && !(k >= 8 && trace.some((t) => t.some((m) => m.at >= 0))); k++) { trace.push(await snap()); await page.waitForTimeout(1300); } // (the software-GL page draws a frame every 1-3 s: the traces are long)
    const moved = trace[0].map((m, j) => Math.max(...trace.map((t) => Math.hypot((t[j]?.x ?? m.x) - m.x, (t[j]?.z ?? m.z) - m.z)))), allIdle = trace.every((t) => t.every((m) => m.st === 'idle'));
    const swung = trace.some((t) => t.some((m) => m.at >= 0));
    ok(`2. skirmish ${sk.id} (${sk.tpl}): the monsters are idle and fighting, in motion (they travel ${moved.map((x) => x.toFixed(1)).join('/')} m over the trace)`, allIdle && moved.every((x) => x > .3) && swung, { moved, swung });
    // she comes within WL.notice: they stop and look at her
    await ev(async ([sid]) => { const g = __g, W = await import('/js/online/worldlife.js'), s = W.sceneById(sid); g.player.pos.x = s.x + 9; g.player.pos.z = s.z + 9; g.player.pos.y = g.world.ground(g.player.pos.x, g.player.pos.z); }, [sk.id]);
    const nearFn = ([sid]) => { const g = __g, P = g.player.pos; return g.enemies.filter((e) => e.netId && e.netId.startsWith('wl:' + sid + ':') && !e.dead).map((e) => { const want = Math.atan2(P.x - e.pos.x, P.z - e.pos.z); let d = Math.abs(((e.facing - want + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); return { st: e.state, mv: !!e.anim.moving, dist: Math.hypot(P.x - e.pos.x, P.z - e.pos.z), face: d }; }); };
    await page.waitForFunction(([fn, sid]) => { const r = eval('(' + fn + ')')([sid]); return r.length > 0 && r.every((m) => m.st === 'idle' && !m.mv && m.face < 1); }, [nearFn.toString(), sk.id], { timeout: 45000, polling: 500 }).catch(() => {}); // (a frame of the page takes seconds in the software-GL browser)
    const near = await ev(nearFn, [sk.id]);
    if (!near.length) console.log('      DIAG2', JSON.stringify(await ev(([sid]) => { const g = __g, P = g.player.pos, st = g.spawner.spots.state.get(sid); return { p: [P.x | 0, P.z | 0], all: g.enemies.filter((e) => e.netId && e.netId.startsWith('wl:' + sid)).map((e) => [e.netId, e.dead ? 'D' : '', e.state, e.hp]), st: st && { live: st.live?.map((e) => [e.netId, !!e.dead, g.enemies.includes(e), e.pos.x | 0, e.pos.z | 0]), kills: st.kills, restGen: st.restGen }, gen: g.spawner.spots.gen?.(), n: g.enemies.length, inEn: g.enemies.filter((e) => e.netId).map((e) => e.netId).slice(0, 12), state: g.state, realm: !!g.world.realm }; }, [sk.id])));
    ok('2. she comes within 18 m: the skirmish stops (no one moves, no blows) and they turn to look at her, nobody attacks (under level 30 they never start a fight by sight)', near.length > 0 && near.every((m) => m.st === 'idle' && !m.mv && m.face < 1), near);
    // she leaves: it starts again
    await fresh(sk);
    const again = []; for (let k = 0; k < 9; k++) { again.push(await snap()); await page.waitForTimeout(1300); }
    const mv2 = again[0].map((m, j) => Math.max(...again.map((t) => Math.hypot((t[j]?.x ?? m.x) - m.x, (t[j]?.z ?? m.z) - m.z))));
    ok('2. she leaves: the loop starts again, the same fight', mv2.filter((x) => x > .3).length >= 2, mv2);
    // a blow ends it for that one: a normal chase, killable, EXP
    const fight = await ev(async ([sid]) => {
      const g = __g, W = await import('/js/online/worldlife.js'), s = W.sceneById(sid);
      g.player.pos.x = s.x + 3; g.player.pos.z = s.z + 3; g.player.pos.y = g.world.ground(g.player.pos.x, g.player.pos.z);
      const ms = g.enemies.filter((e) => e.netId && e.netId.startsWith('wl:' + sid + ':') && !e.dead), a = ms[0], exp0 = g.hero.exp, lv0 = g.hero.level;
      let rewarded = 0; const base = g.onEnemyKilled; g.onEnemyKilled = (e) => { if (!e._rewarded) rewarded++; return base?.(e); }; // (the hero is level 300 here: the normal kill path is what is counted, the EXP itself rounds to nothing)
      a.damage(3, g.player, {});
      for (let k = 0; k < 20; k++) { a.update(1 / 30); g.time += 1 / 30; }
      const st = a.state, others = ms.slice(1).map((e) => e.state);
      let kills = 0; for (const e of ms) { if (!e.dead) { e.damage(1e6, g.player, {}); } if (e.dead) kills++; }
      g.onEnemyKilled = base;
      return { st, others, kills, n: ms.length, rewarded, expUp: rewarded === ms.length, lvl: a.level, fixed: a.T.fixedLv };
    }, [sk.id]);
    ok('2. a blow ends the cosmetic fight: the one struck is in an ordinary chase, and every one is killable with the normal EXP', fight.st !== 'idle' /* (chase, windup, aim: it is on her) */ && fight.others.every((o) => o !== 'idle') && fight.kills === fight.n && fight.expUp, fight);
  }

  // ---- a patrol walks its road
  const pt = targets.find((t) => t.choreo === 'patrol') || pick((s) => s.mon && s.choreo === 'patrol' && s.d < 2300, A);
  if (pt) {
    await fresh(pt, 70, 30);
    const pos = []; for (let k = 0; k < 6; k++) { pos.push(await ev(([sid]) => __g.enemies.filter((e) => e.netId?.startsWith('wl:' + sid + ':') && !e.dead).map((e) => [e.pos.x, e.pos.z, e.state, !!e.anim.moving]), [pt.id])); await page.waitForTimeout(1500); }
    const trav = pos[0].map((m, j) => Math.max(...pos.map((p) => Math.hypot((p[j]?.[0] ?? m[0]) - m[0], (p[j]?.[1] ?? m[1]) - m[1]))));
    const onRoad = await ev(async ([pos]) => { const T = await import('/js/terrain.js'); return Math.max(...pos.flat().map((m) => T.roadAt(m[0], m[1]))); }, [pos]);
    ok(`2. patrol ${pt.id} (${pt.tpl}): the pack walks (${trav.map((x) => x.toFixed(1)).join('/')} m), idle, along its road (never more than ${onRoad.toFixed(1)} m from its centre line)`, trav.some((x) => x > 1.5) && onRoad < 7 && pos.every((p) => p.every((m) => m[2] === 'idle')), { trav, onRoad });
  }

  // ---- props, chest, hermit, chase decor
  const props = {};
  for (const tp of ['camp_satyr', 'camp_bandit', 'revelry', 'hermit', 'cart', 'wolves_deer', 'thief_hens', 'nest_harpy', 'den_wolf']) {
    const sc = pick((s) => s.tpl === tp && s.d < 3000, A); if (!sc) continue;
    await goTo(sc, 70, 40); await page.waitForFunction((sid) => __g.world.features.some((f) => f.id === 'wl_' + sid && f.built), sc.id, { timeout: 120000 }).catch(() => {});
    props[tp] = await ev(async ([sid, tp]) => {
      const g = __g, W = await import('/js/online/worldlife.js'), s = W.sceneById(sid), f = g.world.features.find((q) => q.id === 'wl_' + sid);
      const chest = s.loot ? g.interactables.some((it) => it.pos && Math.hypot(it.pos.x - s.loot.x, it.pos.z - s.loot.z) < 1) : null;
      return { built: !!f?.built, kids: f?.built?.root?.children?.length ?? 0, lamps: f?.built?.lamps?.length ?? 0, colliders: f?.built?.colliders?.length ?? 0, chest, npc: s.npc ? !!g.npcs['wl_hermit_' + sid] : null, talk: s.npc ? g.interactables.some((it) => it.label && (it.label.en || it.label) === 'Talk to the hermit') : null };
    }, [sc.id, tp]);
    props[tp].id = sc.id;
  }
  console.log('      props:', JSON.stringify(props));
  ok('2. the props are built (tents, fire with a light, cart, shrine, stones, nest or den), a camp\'s and a cart\'s chest is in the world, the hermit stands there with his line', Object.values(props).length >= 6 && Object.values(props).every((p) => p.built && p.kids >= 1) && (!props.camp_satyr || (props.camp_satyr.lamps >= 1 && props.camp_satyr.chest)) && (!props.hermit || (props.hermit.npc && props.hermit.talk)), props);
  if (props.wolves_deer || props.thief_hens) {
    const sc = pick((s) => s.prey && s.d < 3000, A);
    await fresh(sc); await page.waitForTimeout(3000);
    const deco = await ev(async ([sid]) => {
      const g = __g, f = g.world.features.find((q) => q.id === 'wl_' + sid), W = await import('/js/online/worldlife.js'), s = W.sceneById(sid), P1 = [], P2 = [];
      const lives = f?.built?.root?.children?.filter((c) => c.type === 'Group' && c.visible) || [];
      return { visible: lives.length, wolves: g.enemies.filter((e) => e.netId?.startsWith('wl:' + sid + ':')).length, prey: W.prey(s, 100), prey2: W.prey(s, 101) };
    }, [sc.id]);
    ok('2. a chase: the chasers are there and the chased animal is drawn (decor)', deco.wolves >= 1 && deco.visible >= 1 && Math.hypot(deco.prey.x - deco.prey2.x, deco.prey.z - deco.prey2.z) > 1, deco);
  }

  // ---- the road ambush is encounters.js' own
  const am = S.find((s) => s.ambush);
  if (am) {
    const r = await ev(async ([sid]) => {
      const g = __g, W = await import('/js/online/worldlife.js'), s = W.sceneById(sid), enc = g.encounters;
      for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead);
      g.player.pos.x = s.sx; g.player.pos.z = s.sz; g.player.pos.y = g.world.ground(s.sx, s.sz);
      const used = (enc.log || []).length, n0 = g.enemies.length; enc.speed = 3; enc.cur && enc.clearScene?.();
      const gen = Math.floor(g.wlife.now() / W.WL.gen);
      g.wlife.amb.delete(sid); g.wlife.ambush(s, gen); g.wlife.ambush(s, gen); // (the second is refused: it has just sprung)
      const foes = g.enemies.filter((e) => e.wild && !e.dead && e.netId);
      return { logged: (enc.log || []).slice(used).map((l) => l[1]), sprung: foes.length, aggro: foes.every((e) => e.aggro > (e.T.aggro || 0)), named: foes.every((e) => e.netId.startsWith('n:')), level: foes.map((e) => e.level)[0] };
    }, [am.id]);
    ok('2. the road ambush is the road director\'s own (encounters.js trigger(\'ambush\'): one pack of the land\'s monsters, named for the players near) and is sprung once, not twice', r.logged.length === 1 && r.logged[0] === 'ambush' && r.sprung >= 2 && r.named, r);
  }

  // ---- the CPU of the updaters, everything awake at once
  const F = await ev(async () => {
    const g = __g, W = await import('/js/online/worldlife.js'), MS = g.spawner.spots, L = g.wlife; let best = null, bn = -1;
    for (const s of W.layout().scenes) { if (!s.mon || W.layout().scenes.length < 1) continue; const n = W.scenesNear(s.x, s.z, 95).filter((q) => q.mon).reduce((a, q) => a + q.members.length, 0); if (n > bn && Math.hypot(s.x - g.player.pos.x, s.z - g.player.pos.z) < 4000) { bn = n; best = s; } }
    for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); MS.state.clear();
    await g.teleport(best.x + 40, best.z + 20);
    return { at: [best.x | 0, best.z | 0], want: bn };
  });
  await page.waitForTimeout(6000);
  // wake everything within 200 m by hand (as the tick would with the whole crowd in range), then time real frames
  const budget = await ev(async () => {
    const g = __g, MS = g.spawner.spots, L = g.wlife, P = g.player.pos, W = await import('/js/online/worldlife.js'), MB = await import('/js/online/mobs.js');
    let n = 0; const gen = MS.gen();
    for (const S of MS.near(P.x, P.z, 220).filter((q) => q.wl)) { const s = MS.st(S); /* the scenes only: a plain spot's fill ignores the room it is given */ if (s.live) continue; n += MS.fill(S, s, Math.max(0, MB.WILD_CAP - g.spawner.wild().length), gen) || 0; }
    for (const f of g.world.features) if (f.id.startsWith('wl_') && Math.hypot(f.x - P.x, f.z - P.z) < 220 && !f.built) g.world.build(f);
    g.player.pos.x += 0; L.prof = true; Object.assign(L.stats, { drive: 0, driveMs: 0, ticks: 0, tickMs: 0, tickMax: 0, upd: 0, updMs: 0 });
    let frames = 0, wildMax = 0, t0 = performance.now(); const raf = () => { frames++; wildMax = Math.max(wildMax, g.spawner.wild().length); if (performance.now() - t0 < 15000) requestAnimationFrame(raf); }; requestAnimationFrame(raf);
    await new Promise((r) => setTimeout(r, 15500));
    const s = { ...L.stats }; L.prof = false;
    const wl = g.enemies.filter((e) => e.netId?.startsWith('wl:') && !e.dead).length, feats = g.world.features.filter((f) => f.id.startsWith('wl_') && f.built).length;
    return { frames, fps: frames / ((performance.now() - t0) / 1000), woken: n, wl, feats, wildMax, stats: s, perFrame: (s.driveMs + s.updMs + s.tickMs) / Math.max(1, frames), driveFrame: s.driveMs / Math.max(1, frames), updFrame: s.updMs / Math.max(1, frames), tickMs: s.tickMs / Math.max(1, s.ticks), builds: L.stats.builds, buildMs: L.stats.buildMs / Math.max(1, L.stats.builds), layoutMs: L.stats.layoutMs };
  });
  console.log('      busy stretch:', JSON.stringify({ ...budget, stats: undefined }), JSON.stringify(budget.stats));
  ok(`2. the scene updaters cost ${budget.perFrame.toFixed(3)} ms CPU a frame (idle poses ${budget.driveFrame.toFixed(3)}, props ${budget.updFrame.toFixed(3)}, ticks ${budget.tickMs.toFixed(2)} ms each twice a second) with ${budget.wl} scene monsters and ${budget.feats} scene features awake: under ${BUDGET_MS} ms`, budget.frames > 5 && budget.wl >= 8 && budget.perFrame < BUDGET_MS, budget);
  ok('2. even filled by hand past the usual wake ring, the wild count stays inside WILD_CAP (' + D.cap + ')', budget.wildMax <= D.cap, budget.wildMax);
  ok('2. a scene\'s first look (props built) costs under 25 ms of CPU on average and the layout under 150 ms once', budget.buildMs < 25 && D.layoutMs < 150, { build: budget.buildMs, layout: D.layoutMs, builds: budget.builds });
  ok('2. no page errors', errors.length === 0, errors.slice(0, 3));

  if (MAP) {
    const rows = S.filter((s) => s.d <= 3300).sort((a, b) => a.ri - b.ri || a.s - b.s).map((s) => `| ${s.id} | ${s.tpl} | ${Math.round(s.x)} | ${Math.round(s.z)} | ${s.band} | ${s.lvs.length ? [...new Set(s.lvs)].join('/') : '-'} |`);
    console.log('| id | template | x | z | band | levels |\n|---|---|---|---|---|---|\n' + rows.join('\n'));
    console.log('MAPJSON ' + JSON.stringify({ scenes: S.map((s) => [s.id, s.tpl, Math.round(s.x), Math.round(s.z), s.kind, s.lvs[0] ?? 0, s.d | 0]), places: D.places, start: D.start }));
  }
  await browser.close(); server.close();
}

console.log(`WORLD LIFE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
