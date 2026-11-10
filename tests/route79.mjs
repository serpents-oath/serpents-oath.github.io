// BETA ONLINE, the starting island's way across (Roy 10.11, route79): "the quests on the first island make no sense
// location-wise, all kinds of NPCs make you go back and forth. Put the start at one edge, then slowly on to the other side,
// never back", and "it can be a bit smaller, at least 20%". A new character's whole chain on Prote, in order, in the game:
//   spawn -> Kleon (the village) -> the four masters (the Circle) -> Phaedra (Skala) -> the nets -> Phaedra -> the crows and the
//   geese -> Phaedra -> the billies -> Lykon -> the boars -> Lykon -> Old Tusk -> Lykon (level 8) -> the watch-fire -> Lykon ->
//   Nausithous' boat -> Elaia's quay
// She is put where each step is done (a person: 1.5 m from them; a hunt: half-way into its grounds from where she stands, where
// its kills count; the fire: by the brazier) and the steps are done by the game's own calls (the talks answered by script, a
// kill through quests.onKill). Checked:
//   * every new place on the way (a person met the first time, a hunt, the Circle, the fire, the boat) is further along the
//     island's axis (village -> ruins) than the one before; each way back to a person who gave the quest is short (<= 120 m),
//     and the boat is the end of the way
//   * the land's level rises along the way: nets 1-2 < crows 3 < billies 4 < boars 5 < Old Tusk 6
//   * every person and goal stands on dry land, outside any building; every leg crosses no water and no cliff
//   * the whole walk and its ways back to a giver are shorter than before (BEFORE_M, BEFORE_RET_M, measured on master with
//     this file: ROOT=<master checkout> MEASURE=1)
//   * the island is at least 20% smaller (dry land within its waters, BEFORE_KM2)
// MEASURE=1: only print the route as JSON (ROUTE_JSON=<file> writes it), no layout checks (to measure master's route).
//   PORT=9655 node tests/route79.mjs            (starts its own static server on PORT, serving ROOT, default this checkout)
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9655), ROOT = process.env.ROOT || new URL('..', import.meta.url).pathname, MEASURE = process.env.MEASURE === '1';
// master (f70677a) as measured by this file with MEASURE=1: the walk, its ways back to a quest's giver, the island's dry land
const BEFORE_M = 2943, BEFORE_RET_M = 928, BEFORE_KM2 = 0.492;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await sleep(1200);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const done = async (code) => { try { await browser.close(); } catch { /* closed */ } srv.kill(); process.exit(code); };
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  page.on('console', (m) => { if (/\[startisle\]/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000, polling: 500 });

  // ---- a new character, the talks answered by script
  await page.evaluate(async () => {
    const g = __g; g.godmode = true;
    g.hero.level = 1; g.hero.exp = 0; g.flags = {}; g.quests.act = {}; g.quests.done = new Set();
    window.__said = [];
    g.S.say = async (who, l) => { __said.push([who, l?.en]); };
    g.S.talk = async (lines) => { for (const [w, l] of lines) __said.push([w, l?.en]); };
    g.S.choose = async () => 0;
    window.__stops = [];
    const T = await import('/js/terrain.js');
    // where she stands for a step: a point (and how she got there: 'new' a place she had not been to, 'back' a return)
    window.__go = async (label, x, z, kind) => { __g.teleport(x, z); __stops.push({ label, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, kind, lv: __g.hero.level }); await new Promise((r) => setTimeout(r, 900)); };
    window.__dry = (x, z) => { const h = T.heightAt(x, z); return T.waterAt(x, z, h, T.coastDist(x, z)) == null; };
  });
  const run = (fn, arg) => page.evaluate(fn, arg);
  const at = (key) => run((key) => { const p = __g.startIsle.folk.list.find((q) => q.key === key); return { x: p.x, z: p.z }; }, key);
  const goPerson = async (key, label, kind) => { const p = await at(key); await run(([l, x, z, k]) => __go(l, x, z, k), [label, p.x + 1.5, p.z, kind]); };
  const talk = (who) => run((who) => __g.startIsle.talk[who](), who);
  const state = () => run(() => ({ lvl: __g.hero.level, act: Object.fromEntries(Object.entries(__g.quests.act).map(([k, v]) => [k, v.s])), done: [...__g.quests.done].filter((q) => q.startsWith('q_si')) }));
  // a hunt: she walks from where she is toward its grounds until half-way in (where the hunt's own quarry comes to her), and
  // the kills are counted there
  const hunt = async (qid, step, kills, label) => run(async ([qid, step, kills, label]) => {
    const g = __g, { QUESTS } = await import('/js/quests.js'), { killExp } = await import('/js/pacing.js'), B = await import('/js/online/bestiary.js'), T = await import('/js/terrain.js');
    const s = QUESTS.find((q) => q.id === qid).steps[step], c = { x: s.uv[0] * T.HALF, z: s.uv[1] * T.HALF }, p = g.player.pos;
    const d = Math.hypot(p.x - c.x, p.z - c.z), k = Math.min(1, (s.r * .5) / (d || 1));
    let x = c.x + (p.x - c.x) * k, z = c.z + (p.z - c.z) * k;
    for (let i = 0; i < 40 && !__dry(x, z); i++) { x += (c.x - x) * .1; z += (c.z - z) * .1; } // (a beach cut short by the sea: on in toward the middle)
    await __go(label, x, z, 'new');
    for (const [type, n] of kills) { const L = B.ROWS.find((r) => r.id === type)?.lv || 1; for (let i = 0; i < n; i++) { g.quests.onKill({ type, pos: { x: x + (i % 3), z }, level: L }); g.giveExp(killExp(L), null); } }
    return { c, r: s.r };
  }, [qid, step, kills, label]);

  // ---- the way across
  const s0 = await run(async () => {
    const g = __g, { onlineSpawn } = await import('/js/online/play.js'), T = await import('/js/terrain.js');
    const sp = onlineSpawn(g, T); await __go('spawn', sp.x, sp.z, 'new');
    const H = g.poiHamlets.find((h) => h.start); await __go('Kleon (the lessons)', H.cx + 3, H.cz, 'new');
    g.flags.tutDone = 1; g.startIsle.afterTutorial();
    const c = g.startIsle.circle; await __go('the Circle (four masters)', c.x, c.z, 'new');
    const F = (g.flags.si ||= {}); F.met = {}; for (const k of ['kallimachos', 'atalanta', 'autolycus', 'circe']) { F.met[k] = 1; F.met[k + '_shown'] = 1; }
    g.quests.advanceExt('q_si_masters', 'masters');
    return g.quests.extStep('q_si_masters');
  });
  ok('the lessons and the four masters done: "Four Paths" sends her to Phaedra', s0 === 'phaedra', s0);
  await goPerson('si_phaedra', 'Phaedra', 'new'); await talk('phaedra');
  let s = await state(); ok('Phaedra: "Nets and Coops"', s.act.q_si_nets === 0, s);
  await hunt('q_si_nets', 0, [['obFieldRat', 4], ['obGrainBeetle', 2], ['obHenThief', 3]], 'the nets (rats, beetles, hen thieves)');
  await goPerson('si_phaedra', 'Phaedra', 'back'); await talk('phaedra');
  s = await state(); ok('the nets handed in; "The Last Harvest"', s.done.includes('q_si_nets') && s.act.q_si_crows === 0, s);
  await hunt('q_si_crows', 0, [['obOliveCrow', 5], ['obGoose', 3]], 'the crows and the geese');
  await goPerson('si_phaedra', 'Phaedra', 'back'); await talk('phaedra');
  s = await state(); ok('the harvest handed in; "The Stone Walls"', s.done.includes('q_si_crows') && s.act.q_si_billy === 0, s);
  await hunt('q_si_billy', 0, [['obBilly', 6]], 'the slope billies');
  await goPerson('si_lykon', 'Lykon', 'new'); await talk('lykon');
  s = await state(); ok('Lykon: the walls handed in; "The Road to the Tower"', s.done.includes('q_si_billy') && s.act.q_si_boars === 0, s);
  await hunt('q_si_boars', 0, [['obOliveBoar', 6]], 'the olive-grove boars');
  await goPerson('si_lykon', 'Lykon', 'back'); await talk('lykon');
  s = await state(); ok('the road handed in; "Old Tusk"', s.done.includes('q_si_boars') && s.act.q_si_tusk === 0, s);
  await hunt('q_si_tusk', 0, [['obOldTusk', 1], ['obOliveBoar', 3]], 'Old Tusk and his boars');
  for (let n = 0; n < 400 && (await state()).lvl < 8; n += 5) await run(async () => { const g = __g, { killExp } = await import('/js/pacing.js'); for (let i = 0; i < 5; i++) g.giveExp(killExp(5), null); }); // (to level 8 where she stands)
  await goPerson('si_lykon', 'Lykon', 'back'); await talk('lykon');
  s = await state(); if (s.act.q_si_letter == null) { await talk('lykon'); s = await state(); }
  ok('Old Tusk handed in; "A Letter for Chiron" at level 8', s.done.includes('q_si_tusk') && s.act.q_si_letter === 0, s);
  const fire = await run(async () => {
    const r = __g.startIsle.ruins; await __go('the watch-fire (the old tower)', r.x - 2.2, r.z - 1, 'new'); await new Promise((q) => setTimeout(q, 1500));
    const it = __g.interactables.find((i) => /watch-fire/i.test(typeof i.label === 'function' ? i.label() : '')); if (!it || !it.cond()) return { it: !!it };
    it.onUse(); return { step: __g.quests.extStep('q_si_letter') };
  });
  ok('the watch-fire lit', fire.step === 'lykon', fire);
  await goPerson('si_lykon', 'Lykon', 'back'); await talk('lykon');
  s = await state(); ok("Lykon's letter: on to the boat", s.act.q_si_letter === 2, s);
  await goPerson('si_boatman', 'Nausithous (the boat)', 'new');
  await sleep(2500);
  const boat = await run(async () => { await __g.startIsle.talk.boatman(); return { left: __g.flags.si?.left, step: __g.quests.extStep('q_si_letter'), here: __g.startIsle.here() }; });
  ok('the boat sails: she is across, the quest at Chiron', boat.left === 1 && boat.step === 'chiron' && !boat.here, boat);

  // ---- the measures
  const R = await run(async () => {
    const SI = await import('/js/startisle.js'), T = await import('/js/terrain.js'), g = __g, c = SI.isleCentre();
    const V = SI.siteOf('village'), RU = SI.siteOf('ruins'), L = Math.hypot(RU.x - V.x, RU.z - V.z), ux = (RU.x - V.x) / L, uz = (RU.z - V.z) / L;
    const prog = (p) => (p.x - V.x) * ux + (p.z - V.z) * uz;
    const stops = __stops.map((p) => ({ ...p, prog: Math.round(prog(p)), dx: Math.round(p.x - c.x), dz: Math.round(p.z - c.z) }));
    const legs = [];
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1], b = stops[i], d = Math.hypot(b.x - a.x, b.z - a.z); let wet = 0, slope = 0, ph = null;
      const piers = [SI.pierOf()].concat(SI.boatPier ? [SI.boatPier()] : []);
      for (let t = 0; t <= d; t += 2) {
        const x = a.x + (b.x - a.x) * t / (d || 1), z = a.z + (b.z - a.z) * t / (d || 1), h = T.heightAt(x, z);
        if (!__dry(x, z) && !piers.some((P) => Math.hypot(x - P.shore.x, z - P.shore.z) < 6)) wet++;
        if (ph != null && Math.hypot(x - g.startIsle.circle.x, z - g.startIsle.circle.z) > 31) slope = Math.max(slope, Math.abs(h - ph) / 2); ph = h; // (the Circle's stepped plaza: walkable from every side, masters61)
      }
      legs.push({ from: a.label, to: b.label, m: Math.round(d), kind: b.kind, back: Math.round(Math.max(0, prog(a) - prog(b))), wet, slope: Math.round(slope * 100) / 100 });
    }
    // the island's dry land within its waters (8 m grid)
    let n = 0; for (let x = -ISLE_R(); x <= ISLE_R(); x += 8) for (let z = -ISLE_R(); z <= ISLE_R(); z += 8) if (__dry(c.x + x, c.z + z)) n++;
    function ISLE_R() { return SI.ISLE.R; }
    // the land's level over each hunt's grounds (its middle)
    const { QUESTS } = await import('/js/quests.js'), lv = {};
    for (const id of ['q_si_nets', 'q_si_crows', 'q_si_billy', 'q_si_boars', 'q_si_tusk']) { const st = QUESTS.find((q) => q.id === id).steps[0]; lv[id] = SI.isleLevelAt(st.uv[0] * T.HALF, st.uv[1] * T.HALF); }
    // the people and the goals: dry, and outside any building (the world's colliders, built round each as she stood there)
    return { stops, legs, km2: Math.round(n * 64 / 1e3) / 1e3, lv, axis: { x: V.x, z: V.z, ux, uz, len: Math.round(L) }, centre: c, roads: SI.roadsOf ? SI.roadsOf() : [] };
  });
  const total = R.legs.reduce((a, l) => a + l.m, 0), back = R.legs.reduce((a, l) => a + l.back, 0), ret = R.legs.reduce((a, l) => a + (l.kind === 'back' ? l.m : 0), 0);
  console.log('ROUTE', JSON.stringify(R.legs));
  console.log(`WALK ${total} m, ways back to a giver ${ret} m, back-tracked along the axis ${back} m, dry land ${R.km2} km2, levels ${JSON.stringify(R.lv)}`);
  if (process.env.ROUTE_JSON) writeFileSync(process.env.ROUTE_JSON, JSON.stringify({ ...R, total, back, ret }));
  if (!MEASURE) {
    // (from Kleon on: the spawn stands a few steps out of the village gate facing the houses, and her first steps are into the
    // village, to Kleon; a hunt counts where its grounds begin, by its giver: up to 10 m either way)
    const firsts = R.stops.filter((p) => p.kind === 'new'), sp = firsts[0], kl = firsts[1];
    ok('the spawn is on the west edge by the village, a few steps from Kleon', Math.hypot(sp.x - kl.x, sp.z - kl.z) < 40 && kl.prog <= 5, { sp, kl });
    const nonMono = firsts.filter((p, i) => i > 1 && p.prog < firsts[i - 1].prog - 10).map((p) => p.label);
    ok('every new place on the way after that lies further along the island than the one before', nonMono.length === 0, firsts.map((p) => `${p.label}: ${p.prog}`));
    const backs = R.legs.filter((l) => l.kind === 'back');
    ok('each way back to the one who gave the quest is short (<= 120 m)', backs.every((l) => l.m <= 120), backs.map((l) => `${l.from} -> ${l.to}: ${l.m}`));
    ok('the boat is the end of the way (the furthest along)', R.stops[R.stops.length - 1].prog >= Math.max(...R.stops.map((p) => p.prog)) - 1, R.stops.slice(-1));
    const L = R.lv; ok('the land rises along the way: nets <= 2 < crows 3 < billies 4 < boars 5 < Old Tusk 6', L.q_si_nets <= 2 && L.q_si_crows === 3 && L.q_si_billy === 4 && L.q_si_boars === 5 && L.q_si_tusk === 6, L);
    ok('every leg crosses no water and no cliff', R.legs.every((l) => l.wet === 0 && l.slope < .6), R.legs.filter((l) => l.wet || l.slope >= .6));
    ok(`the whole walk is shorter than before (${BEFORE_M} m)`, total < BEFORE_M * .8, { total, before: BEFORE_M });
    ok(`and its ways back to a giver are far shorter (${BEFORE_RET_M} m before)`, ret < BEFORE_RET_M * .5, { ret, before: BEFORE_RET_M });
    ok(`the island is at least 20% smaller (dry land ${BEFORE_KM2} km2 before)`, R.km2 <= BEFORE_KM2 * .8, { km2: R.km2, before: BEFORE_KM2 });
  }
  // the people and the goal on dry land, out of any building (Phaedra, Lykon, the boatman, the fire; the masters stand on their
  // daises in the Circle, tests/startisle_flow.mjs): each checked where it stands, the land built round it
  const spots = await run(async () => {
    const g = __g, SI = await import('/js/startisle.js'), out = [];
    const P = [...g.startIsle.folk.list.filter((p) => /phaedra|lykon|boatman/.test(p.key)).map((p) => [p.key, p.x, p.z]), ['fire', g.startIsle.ruins.x - 2.2, g.startIsle.ruins.z - 1]];
    for (const [k, x, z] of P) {
      g.teleport(x + 30, z + 30); await new Promise((r) => setTimeout(r, 1500));
      const q = { x, y: 0, z }; g.world.resolve(q, .35); out.push({ k, dry: __dry(x, z) || [SI.pierOf()].concat(SI.boatPier ? [SI.boatPier()] : []).some((B) => Math.hypot(x - B.shore.x, z - B.shore.z) < 4), pushed: Math.round(Math.hypot(q.x - x, q.z - z) * 100) / 100 });
    }
    return out;
  });
  ok('every person and the watch-fire stand on dry land, outside any building', spots.every((p) => p.dry && p.pushed < .3), spots.filter((p) => !p.dry || p.pushed >= .3));
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (e) { console.log('ERROR', e?.stack || e); fail++; }
console.log(`ROUTE79: ${pass} passed, ${fail} failed`);
await done(fail ? 1 : 0);
