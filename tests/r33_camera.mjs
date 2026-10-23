// Round 33 CAMERA: how smoothly the camera moves into, through and out of every kind of conversation, and the zoom a game starts at.
// Runs the real game in headless Chromium on a virtual clock (every drawn frame is exactly 1/60 s of game time, however slow
// the machine draws), records the rendered camera every frame and reports, per case, the largest per-frame jump:
//   step  m/frame   how far the camera moved in one frame
//   turn  deg/frame how far the view turned in one frame
//   jerkP m/frame^2 the largest change of that step from one frame to the next (a snap or a cut shows as a spike here)
//   jerkA deg/frame^2 the same for the turn
//   fov   deg/frame
//   off   where the one speaking stands on screen, a second into each line: |x| from the centre (0 centre, 1 edge), worst line
// Frames under a black screen (a deliberate cut under a fade) are left out.
//   PORT=8984 node tests/r33_camera.mjs [case ...]          cases: zoom town talk priest ferry merchant quest opening
//   BEFORE_PORT=8985   also run the same cases on that server (the old build) and print before / after side by side
//   RESULTS=<file.json> keep the numbers there and, with RESUME=1, skip the cases it already has (a long run picked up again)
//   STRIPS=<dir>       frame strips (talk start, speaker switch, end) for each case, as PNG;  VIEW=1280x720 (default 960x540)
// Prints a table and "R33 CAMERA: n passed, m failed" (the thresholds are checked on PORT only); exits 1 on any failure.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8984), BEFORE = process.env.BEFORE_PORT ? +process.env.BEFORE_PORT : null, STRIPS = process.env.STRIPS || null;
const ALL = ['zoom', 'town', 'talk', 'priest', 'ferry', 'merchant', 'quest', 'opening'];
const CASES = process.argv.slice(2).filter((a) => ALL.includes(a)); if (!CASES.length) CASES.push(...ALL);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => { if (process.env.VERBOSE) console.log('  ..', ...a); };
// smooth enough (60 fps): an eased move of 10 m over a second peaks near .01 m/frame^2; an exponential start or a snap is
// tenths of a metre or more in one frame
const LIMIT = { step: .6, turn: 2.5, jerkP: .06, jerkA: .4, fov: .2, off: .38 };
// (the prologue opens with a fly-in from the sky down to the yard, an eased glide at up to ~46 m/s with no talk on screen:
// its smoothness is held by the jerk limits, its speed by this one)
const LIMIT_CASE = { opening: { step: 1 } };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// the virtual clock: one step of 1/60 s per drawn frame (performance.now is the game's clock); __fastT: bigger steps while
// nothing is being measured; __skip: draw nothing (a long scene played through quickly)
const CLOCK = () => {
  const raf = window.requestAnimationFrame.bind(window), pn = performance.now.bind(performance);
  let vt = pn(), lastT = -1; window.__step = 1000 / 60; window.__log = null;
  performance.now = () => vt;
  const P = WebGL2RenderingContext.prototype;
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = P[k]; P[k] = function (...a) { return window.__skip ? undefined : f.apply(this, a); }; }
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (t !== lastT) { lastT = t; vt += window.__step; }
    cb(vt);
    if (cb.name === 'loop' && window.__log && window.__g?.R) window.__rec();
  });
  const V = (x, y, z) => ({ x, y, z });
  window.__rec = () => {
    const g = window.__g, c = g.R.camera, e = c.matrixWorld.elements, ui = g.ui, who = ui.speaker && ui.speaker !== 'none' ? ui.speaker : null;
    if (g.time === window.__lastT) return; window.__lastT = g.time; // (once a game frame)
    let off = null;
    if (who && !document.getElementById('dialog').classList.contains('hidden')) { // where the one talking stands on screen (their chest)
      const r = who === 'V' ? g.player.rig : g.speakers[who];
      if (r?.root?.parent) { const p = r.root.getWorldPosition(new c.position.constructor()); p.y += 1.25 * (r.root.scale.y || 1); p.project(c); off = [p.x, p.y]; }
      // now and then: is anything solid between the camera and them (a roof, an awning, a wall)?
      if (g.shotClear && (window.__vn = (window.__vn || 0) + 1) % 15 === 0 && r?.root?.parent) window.__vis = g.shotClear([r], c.position) === Infinity; else if (!g.shotClear) window.__vis = null;
    }
    const tl = (document.querySelector('#dialog .text')?.textContent || '').length; // (a new line: another speaker, or the text starting over)
    if (who !== window.__lw || tl < (window.__ll || 0)) window.__ln = (window.__ln || 0) + 1; window.__lw = who; window.__ll = tl;
    const line = who ? who + '|' + window.__ln : null, vis = who && off ? window.__vis : null; if (!who) window.__vis = null;
    const tpNow = window.__tp; window.__tp = false;
    // every third frame: did the camera go through anything solid (a roof, a wall) on its way here?
    let clip = null; const q = window.__cq;
    if ((window.__cn = (window.__cn || 0) + 1) % 3 === 0) {
      if (g.camPathHit && q && !tpNow && !g.cam.shake && Math.hypot(c.position.x - q.x, c.position.y - q.y, c.position.z - q.z) < 3) clip = g.camPathHit(q, c.position);
      window.__cq = c.position.clone();
    }
    if (tpNow) window.__cq = null;
    window.__log.push({ t: g.time, p: [c.position.x, c.position.y, c.position.z], f: [-e[8], -e[9], -e[10]], fov: c.fov, who, line, off, vis, shake: g.cam.shake > 0 || !!g.cam.imp, tp: !!tpNow, fade: g.fadeV, cut: !!g.cutscene, zoom: g.cam.zoom, clip });
  };
};

const PAGES = new Map(); // (one page per town and build, shared by the cases that talk there)
async function boot(port, q) {
  const key = port + '?' + q;
  if (PAGES.has(key)) { const P = PAGES.get(key); P.reused = true; return P; }
  await closePages(); // (one game at a time: another town's page would slow this one's loading)
  const [VW, VH] = (process.env.VIEW || '960x540').split('x').map(Number), page = await browser.newPage({ viewport: { width: VW, height: VH } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.addInitScript(CLOCK);
  await page.goto(`http://localhost:${port}/index.html?${q}`, { timeout: 240000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 });
  await page.evaluate(() => { const g = __g, tp = g.teleport; g.teleport = (...a) => { window.__tp = true; return tp(...a); }; }); // (a teleport is a cut: marked)
  const P = { page, errors }; if (/place=/.test(q)) PAGES.set(key, P);
  return P;
}
async function closePages() { for (const P of PAGES.values()) await P.page.close().catch(() => {}); PAGES.clear(); }
const gtime = (page) => page.evaluate(() => __g.time);
async function waitG(page, sec, fast) { // game seconds
  const t0 = await gtime(page);
  if (fast) await page.evaluate(() => { window.__step = 50; window.__skip = true; });
  for (let i = 0; i < 4000; i++) { if (await gtime(page) - t0 >= sec) break; await sleep(60); }
  if (fast) await page.evaluate(() => { window.__step = 1000 / 60; window.__skip = false; });
}
const untilG = async (page, fn, arg, maxReal = 600e3) => { const t0 = Date.now(); while (Date.now() - t0 < maxReal) { if (await page.evaluate(fn, arg)) return true; await sleep(120); } return false; };
const startRec = (page) => page.evaluate(() => { window.__log = []; });
const stopRec = (page) => page.evaluate(() => { const l = window.__log; window.__log = null; return l; });
// advance the line on screen (as a click does: the first finishes the typing, the second closes it)
const adv = (page) => page.evaluate(() => { const ui = __g.ui; if (ui._adv) { ui._adv(); if (ui._adv) ui._adv(); return true; } const b = document.querySelector('#dialog.choice button'); if (b) { b.click(); return true; } return false; });
const lineUp = (page) => page.evaluate(() => !document.getElementById('dialog').classList.contains('hidden'));
// strips: screenshots at moments the case names (frames drawn normally there)
async function snap(page, tag, name) {
  if (!STRIPS) return;
  const dir = `${STRIPS}/_raw`; mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${tag}__${name}.png` });
}
function strip(tag, names, label) {
  if (!STRIPS) return;
  const ok = names.filter((n) => existsSync(`${STRIPS}/_raw/${tag}__${n}.png`)); names = ok; if (!ok.length) return;
  const files = names.map((n) => `${STRIPS}/_raw/${tag}__${n}.png`);
  try { execFileSync('montage', [...files.flatMap((f, i) => ['-label', names[i], f]), '-tile', `${files.length}x1`, '-geometry', '480x270+3+3', '-pointsize', '14', '-title', label, `${STRIPS}/${tag}.png`]); } catch (e) { console.log('strip failed', tag, String(e).slice(0, 200)); }
}

// ---------------------------------------------------------------- the numbers
function measure(log) {
  const r = { frames: log.length, cuts: 0, hidden: 0, visN: 0, clip: 0, clipN: 0, step: 0, turn: 0, jerkP: 0, jerkA: 0, fov: 0, off: 0, offN: 0, at: {} };
  const ang = (a, b) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], la = Math.hypot(...a), lb = Math.hypot(...b); return Math.acos(Math.max(-1, Math.min(1, d / (la * lb)))) * 180 / Math.PI; };
  let pv = null, pa = null;
  for (let i = 1; i < log.length; i++) {
    const A = log[i - 1], B = log[i];
    if (B.clip != null) { r.clipN++; if (B.clip) { r.clip++; r.at.clip ??= B.t; } }
    if (A.fade > .97 || B.fade > .97 || B.t - A.t > .05 || B.t <= A.t || B.shake) { pv = pa = null; continue; } // (a cut under black, a frame the game skipped, a scene's own shake)
    const v = [B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]], s = Math.hypot(...v), a = ang(A.f, B.f), fv = Math.abs(B.fov - A.fov);
    if (s > 3 || B.tp) { r.cuts++; pv = pa = null; continue; } // (a cut: put somewhere new in one frame, a teleport; counted, not measured)
    if (s > r.step) { r.step = s; r.at.step = B.t; } if (a > r.turn) { r.turn = a; r.at.turn = B.t; } if (fv > r.fov) r.fov = fv;
    if (pv) { const j = Math.hypot(v[0] - pv[0], v[1] - pv[1], v[2] - pv[2]); if (j > r.jerkP) { r.jerkP = j; r.at.jerkP = B.t; } }
    if (pa != null) { const j = Math.abs(a - pa); if (j > r.jerkA) { r.jerkA = j; r.at.jerkA = B.t; } }
    pv = v; pa = a;
  }
  // the speaker's place on screen, 1.2 s into each line (the move toward them has had time); and whether anything solid hides
  // them once the shot has arrived (on the way in over a roof they are out of sight a moment, as they were in the play view)
  let cur = null, t0 = 0, done = false, there = false, pf = null;
  for (const f of log) {
    const k = f.who && f.off ? f.line || f.who : null;
    if (k !== cur) { cur = k; t0 = f.t; done = false; there = false; }
    if (cur && !done && f.t - t0 >= 1.2) { done = true; r.offN++; r.off = Math.max(r.off, Math.abs(f.off[0])); }
    if (cur && !there && f.t - t0 >= 1.2 && pf && Math.hypot(f.p[0] - pf.p[0], f.p[1] - pf.p[1], f.p[2] - pf.p[2]) < .03) there = true;
    if (there && f.vis != null) { r.visN++; if (!f.vis) { r.hidden++; r.at.hidden ??= f.t; } }
    pf = f;
  }
  return r;
}
const fmt = (r) => r ? `step ${r.step.toFixed(3)}  turn ${r.turn.toFixed(2)}  jerkP ${r.jerkP.toFixed(3)}  jerkA ${r.jerkA.toFixed(2)}  fov ${r.fov.toFixed(2)}  off ${r.offN ? r.off.toFixed(2) : '-'}  hidden ${r.visN ? r.hidden + '/' + r.visN : '-'}  clip ${r.clipN ? r.clip + '/' + r.clipN : '-'}  cuts ${r.cuts} (${r.offN} lines, ${r.frames} f)` : '-';

// ---------------------------------------------------------------- the cases
// put V a couple of metres in front of an NPC (on their side facing her), and let the camera settle
async function standBy(page, npcSel, arg, d = 2.1) {
  for (let i = 0; i < 8; i++) { const r = await standBy1(page, npcSel, arg, d); if (r) return r; await waitG(page, 3, true); } // (at home a while, or out of sight: wait for them)
  return null;
}
async function standBy1(page, npcSel, arg, d) {
  return page.evaluate(async ({ npcSel, arg, d }) => {
    const g = __g, npc = eval(npcSel)(g, arg); if (!npc) return null;
    const a = npc.facing ?? npc.rig.root.rotation.y, x = npc.pos.x + Math.sin(a) * d, z = npc.pos.z + Math.cos(a) * d;
    await g.teleport(x, z); g.player.facing = Math.atan2(npc.pos.x - x, npc.pos.z - z);
    npc.mode = 'idle'; npc.t = 99; npc.target = null; // (holds still while she talks)
    return { key: npc.key, role: npc.role, name: npc.name?.en };
  }, { npcSel: String(npcSel), arg, d });
}
const talkTo = (page, key) => page.evaluate((key) => { const n = [...__g.villagers.values()].find((v) => v.key === key); n.interact.onUse(); }, key);
// read every line that comes up, holding each for `hold` game seconds; snaps at the first line and the first change of speaker
async function readLines(page, tag, o = {}) {
  const hold = o.hold || 2.4; let n = 0, last = null, switched = false;
  for (let i = 0; i < (o.max || 12); i++) {
    if (!await untilG(page, () => !document.getElementById('dialog').classList.contains('hidden') || !!document.querySelector('#questoffer, #shop'), null, 60e3)) break;
    if (await page.evaluate(() => !!document.querySelector('#questoffer, #shop'))) return n;
    const who = await page.evaluate(() => __g.ui.speaker);
    say('line', n, who);
    if (n === 0) { await snap(page, tag, 'a0_start'); await waitG(page, .35); await snap(page, tag, 'a1_+0.35s'); await waitG(page, .5); await snap(page, tag, 'a2_+0.85s'); await waitG(page, hold - .85); }
    else if (who !== last && !switched) { switched = true; await snap(page, tag, 'b0_switch'); await waitG(page, .4); await snap(page, tag, 'b1_+0.4s'); await waitG(page, .6); await snap(page, tag, 'b2_+1s'); await waitG(page, hold - 1); }
    else await waitG(page, hold);
    last = who; n++;
    if (o.choice != null && await page.evaluate(() => !!document.querySelector('#dialog.choice'))) await page.evaluate((k) => { const b = [...document.querySelectorAll('#dialog.choice button')]; (b[k < 0 ? b.length + k : k] || b[0]).click(); }, o.choice);
    else await adv(page);
    await waitG(page, .05);
  }
  return n;
}
async function ending(page, tag) { // the way back to the game's own camera
  await snap(page, tag, 'c0_end'); await waitG(page, .4); await snap(page, tag, 'c1_+0.4s'); await waitG(page, .8); await snap(page, tag, 'c2_+1.2s'); await waitG(page, 1.8); await snap(page, tag, 'c3_+3s');
}
const STRIP_NAMES = ['a0_start', 'a1_+0.35s', 'a2_+0.85s', 'b0_switch', 'b1_+0.4s', 'b2_+1s', 'c0_end', 'c1_+0.4s', 'c2_+1.2s', 'c3_+3s'];
const findRole = (g, a) => { const P = g.player.pos; return [...g.villagers.values()].filter((n) => (!a.place || n.place === a.place) && a.roles.includes(n.role) && !n.hidden && !n.inside && (a.quest == null || !!n.questMark === a.quest)).sort((x, y) => Math.hypot(x.pos.x - P.x, x.pos.z - P.z) - Math.hypot(y.pos.x - P.x, y.pos.z - P.z))[0]; };
const townQ = (place, extra = '') => `play=1&nohow=1&nosave=1&lvl=20&god=1&story=ch2&hour=11&place=${place}${extra}`;
async function settleTown(page, place) { // every villager spawned, the camera at rest
  const back = await page.evaluate(async (id) => { const g = __g, T = g.poiTowns?.find((q) => q.id === id), P = g.player.pos; // (a case before went to the ferry's port)
    if (T && Math.hypot(P.x - T.cx, P.z - T.cz) > T.r + 40) { await g.teleport(T.cx + 3, T.cz + 3); return true; } return false; }, place);
  if (back) await untilG(page, (p) => [...__g.villagers.values()].filter((n) => n.place === p).length >= 6, place, 300e3);
  if (await page.evaluate(() => window.__settled)) { await waitG(page, back ? 4 : 1, back); return; }
  await page.evaluate(() => { window.__settled = true; });
  say('settle', place);
  await untilG(page, (p) => { const g = __g; return [...g.villagers.values()].filter((n) => n.place === p).length >= 6 && !g.cutscene; }, place, 300e3);
  await waitG(page, 4, true); say('settled');
}

const RUN = {
  // the zoom a game starts at: a new game (prologue), a story save, and after a talk; and the farthest the wheel goes
  async zoom(port) {
    const out = {};
    let { page } = await boot(port, 'play=1&nohow=1&nosave=1&story=ch2&lvl=10&god=1&place=korinthos');
    await waitG(page, 2, true);
    const z0 = await page.evaluate(() => __g.cam.zoom);
    await page.mouse.move(300, 200); for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, 120); await waitG(page, .05); }
    const zmax = await page.evaluate(() => __g.cam.zoom);
    out.save = z0; out.max = zmax; await page.close();
    ({ page } = await boot(port, 'play=1&nohow=1&nosave=1'));
    out.newGame = await page.evaluate(() => __g.cam.zoom); await page.close();
    return out;
  },
  // a plain townsperson's line, in the follow camera (nothing quest or trade about them)
  async town(port, tag) {
    const { page, errors } = await boot(port, townQ('korinthos')); await settleTown(page, 'korinthos');
    const who = await standBy(page, findRole, { roles: ['villager', 'elder', 'fisher', 'shepherd', 'farmer', 'scholar', 'guard'], quest: false });
    await waitG(page, 3, true); await waitG(page, 1);
    await startRec(page); await waitG(page, .3);
    await talkTo(page, who.key); const n = await readLines(page, tag); await ending(page, tag);
    return { log: await stopRec(page), who, n, errors, page };
  },
  // a story-style exchange with a townsperson: NPC, V, NPC, V (the speaker changes every line)
  async talk(port, tag) {
    const { page, errors } = await boot(port, townQ('korinthos')); await settleTown(page, 'korinthos');
    const who = await standBy(page, findRole, { roles: ['villager', 'elder', 'fisher', 'shepherd', 'farmer', 'scholar', 'guard'], quest: false }, 2.4);
    await waitG(page, 3, true); await waitG(page, 1);
    await startRec(page); await waitG(page, .3);
    await page.evaluate((k) => { const g = __g, n = [...g.villagers.values()].find((v) => v.key === k); n.talking = true; // (held, as a real talk holds them)
      g.S.talk([[k, 'Fair winds, traveller. The road to the isthmus is clear today.'], ['V', 'Good. I am looking for the harbour.'], [k, 'Down the hill, past the fountain, then left at the market.'], ['V', 'Thank you.']]).then(() => { n.talking = false; }); }, who.key);
    const n = await readLines(page, tag); await ending(page, tag);
    return { log: await stopRec(page), who, n, errors, page };
  },
  // a quest giver: the offer (accepted), then talked to again for the reminder
  async quest(port, tag) {
    const { page, errors } = await boot(port, townQ('argos')); await settleTown(page, 'argos');
    const who = await standBy(page, findRole, { place: 'argos', roles: ['elder'] });
    await waitG(page, 3, true); await waitG(page, 1);
    await startRec(page); await waitG(page, .3);
    await talkTo(page, who.key);
    await untilG(page, () => !!document.querySelector('#questoffer'), null, 30e3); await waitG(page, .8);
    await page.evaluate(() => document.querySelector('#questoffer .accept')?.click()); await waitG(page, 1.5);
    await talkTo(page, who.key); const n = await readLines(page, tag); await ending(page, tag);
    return { log: await stopRec(page), who, n, errors, page };
  },
  // a temple keeper (a priest who is not a shop): her line and quest
  async priest(port, tag) {
    const { page, errors } = await boot(port, townQ('korinthos')); await settleTown(page, 'korinthos');
    await untilG(page, () => [...__g.villagers.values()].some((n) => n.role === 'acolyte'), null, 60e3);
    const who = await standBy(page, findRole, { roles: ['acolyte'] });
    await waitG(page, 3, true); await waitG(page, 1);
    await startRec(page); await waitG(page, .3);
    await talkTo(page, who.key);
    if (await untilG(page, () => !!document.querySelector('#questoffer') || !document.getElementById('dialog').classList.contains('hidden'), null, 30e3) && await page.evaluate(() => !!document.querySelector('#questoffer'))) {
      await waitG(page, .8); await page.evaluate(() => document.querySelector('#questoffer .decline')?.click()); await waitG(page, 1);
      await page.evaluate(() => { const n = [...__g.villagers.values()].find((v) => v.role === 'acolyte'); n.onTalk = null; }); await talkTo(page, who.key);
    }
    const n = await readLines(page, tag); await ending(page, tag);
    return { log: await stopRec(page), who, n, errors, page };
  },
  // the ferry's captain on the quay: his greeting, the list of ports (Not now), his goodbye
  async ferry(port, tag) {
    const { page, errors } = await boot(port, townQ('korinthos')); await settleTown(page, 'korinthos');
    const F = await page.evaluate(async () => {
      const g = __g, P = g.player.pos, F = g.ferry.list.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
      const c = F.use.pos; await g.teleport(c.x + 1.6, c.z + 1.6); return { place: F.place, x: c.x, z: c.z };
    });
    await untilG(page, () => { const g = __g, P = g.player.pos; return g.ferry.list.some((F) => F.rig && Math.hypot(F.use.pos.x - P.x, F.use.pos.z - P.z) < 5); }, null, 120e3);
    await page.evaluate(async () => { const g = __g, P = g.player.pos, F = g.ferry.list.find((F) => Math.hypot(F.use.pos.x - P.x, F.use.pos.z - P.z) < 5); const r = F.rig.root.getWorldPosition(F.rig.root.position.clone()), a = F.rig.root.rotation.y; await g.teleport(r.x + Math.sin(a) * 2.2, r.z + Math.cos(a) * 2.2); g.player.facing = a + Math.PI; });
    await waitG(page, 3, true); await waitG(page, 1);
    await startRec(page); await waitG(page, .3);
    await page.evaluate(() => { const g = __g, P = g.player.pos, F = g.ferry.list.find((F) => Math.hypot(F.use.pos.x - P.x, F.use.pos.z - P.z) < 6); F.use.onUse(); });
    const n = await readLines(page, tag, { choice: -1 }); await ending(page, tag);
    return { log: await stopRec(page), who: F, n, errors, page };
  },
  // a merchant at the market: her quest offer (accepted) and then her reminder line; then the armourer's shop
  async merchant(port, tag) {
    const { page, errors } = await boot(port, townQ('korinthos')); await settleTown(page, 'korinthos');
    const who = await standBy(page, findRole, { place: 'korinthos', roles: ['merchant'] });
    await waitG(page, 3, true); await waitG(page, 1);
    await startRec(page); await waitG(page, .3);
    await talkTo(page, who.key);
    await untilG(page, () => !!document.querySelector('#questoffer') || !document.getElementById('dialog').classList.contains('hidden'), null, 30e3);
    if (await page.evaluate(() => !!document.querySelector('#questoffer'))) { await waitG(page, .8); await page.evaluate(() => document.querySelector('#questoffer .accept')?.click()); await waitG(page, 1.2); await talkTo(page, who.key); }
    const n = await readLines(page, tag); await ending(page, tag);
    // the armourer's shop, opened and closed (the walk over is a teleport: not recorded)
    const log = await stopRec(page);
    const arm = await standBy(page, findRole, { place: 'korinthos', roles: ['armourer'] });
    if (arm) { await waitG(page, 3, true); await waitG(page, 1); await startRec(page); await talkTo(page, arm.key); await waitG(page, 1.5); await snap(page, tag, 'd0_shop'); await page.evaluate(() => __g.ui.closeShop?.()); await waitG(page, 1.5); log.push(...await stopRec(page)); }
    return { log, who, n, errors, page };
  },
  // the prologue's evening: the glide down to the yard, Val and Roye's first talk, the washing, the second talk, the night
  async opening(port, tag) {
    const { page, errors } = await boot(port, 'play=1&nohow=1&nosave=1');
    // the Olympus opening, played through fast (its own captions advanced)
    await page.evaluate(() => { window.__step = 50; }); // (drawn: the town streams in on drawn frames)
    for (let i = 0; i < 3000; i++) {
      const s = await page.evaluate(() => ({ rain: !!__g.npcs.rain, narr: !!document.querySelector('#narr:not(.hidden)'), dlg: !!__g.ui._adv }));
      if (s.rain) break;
      if (s.dlg) await page.evaluate(() => __g.ui._adv?.());
      await sleep(150);
    }
    await page.evaluate(() => { window.__step = 1000 / 60; });
    await startRec(page);
    let n = 0, switched = 0, last = null, phase = 'talk1', t0 = Date.now(), lastAdvT = -9;
    const seen = new Set();
    while (Date.now() - t0 < 50 * 60e3) {
      const s = await page.evaluate(() => { const g = __g, d = document.querySelector('#dialog:not(.hidden)'), nr = document.querySelector('#narr:not(.hidden)');
        return { t: g.time, who: d ? g.ui.speaker : null, txt: (d?.querySelector('.text')?.textContent || '').slice(0, 60), narr: !!nr, adv: !!g.ui._adv, obj: document.querySelector('#objective')?.textContent?.trim() || '', cut: g.cutscene,
          inter: g.interactables.filter((i) => i.kind === 'story' && (!i.cond || i.cond())).length }; });
      if (/Follow Roye/.test(s.obj)) { await waitG(page, 1); break; }
      if (s.who && !seen.has(s.txt)) {
        seen.add(s.txt);
        if (n === 0) await snap(page, tag, 'a0_start');
        if (n === 1) { await snap(page, tag, 'b0_switch'); await waitG(page, .4); await snap(page, tag, 'b1_+0.4s'); await waitG(page, .6); await snap(page, tag, 'b2_+1s'); }
        if (n === 0) { await waitG(page, .35); await snap(page, tag, 'a1_+0.35s'); await waitG(page, .5); await snap(page, tag, 'a2_+0.85s'); }
        n++; await waitG(page, 2.2); await adv(page); lastAdvT = s.t; if (n === 6) { await waitG(page, .05); await snap(page, tag, 'c0_end'); await waitG(page, .4); await snap(page, tag, 'c1_+0.4s'); await waitG(page, .8); await snap(page, tag, 'c2_+1.2s'); await waitG(page, 1.8); await snap(page, tag, 'c3_+3s'); }
        continue;
      }
      if (s.narr && s.adv) { await waitG(page, 1); await page.evaluate(() => __g.ui._adv?.()); continue; }
      if (s.who && s.t - lastAdvT > 4) { await adv(page); lastAdvT = s.t; continue; }
      if (!s.cut && s.inter) { await page.evaluate(async () => { const it = __g.interactables.find((i) => i.kind === 'story' && (!i.cond || i.cond())); const P = it.pos; await __g.teleport(P.x + .5, P.z + .5); it.onUse(); }); await waitG(page, .3); continue; }
      await sleep(100);
    }
    return { log: await stopRec(page), who: { name: 'Val & Roye' }, n, errors, page };
  },
};

// ---------------------------------------------------------------- run
let pass = 0, fail = 0; const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const RES = process.env.RESULTS, results = RES && process.env.RESUME && existsSync(RES) ? JSON.parse(readFileSync(RES, 'utf8')) : {};
const keep = () => { if (RES) writeFileSync(RES, JSON.stringify(results)); };
for (const [lab, port] of [['before', BEFORE], ['after', PORT]]) {
  if (!port) continue;
  for (const c of CASES) {
    const t0 = Date.now(), tag = `${c}_${lab}`;
    if (results[tag]) continue;
    try {
      if (c === 'zoom') { results[tag] = await RUN.zoom(port); keep(); console.log(`${c.padEnd(9)} ${lab.padEnd(6)} start zoom (story save) ${results[tag].save}  new game ${results[tag].newGame}  wheel max ${results[tag].max}`); continue; }
      const r = await RUN[c](port, tag);
      const m = measure(r.log); m.n = r.n; m.who = r.who; m.errors = r.errors.length; results[tag] = m; keep();
      console.log(`${c.padEnd(9)} ${lab.padEnd(6)} ${fmt(m)}  [${r.who?.role || ''} ${r.who?.name || r.who?.place || ''}] ${((Date.now() - t0) / 1000) | 0}s  worst at t=${JSON.stringify(Object.fromEntries(Object.entries(m.at).map(([k, v]) => [k, +v.toFixed(2)])))}`);
      if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/${tag}.json`, JSON.stringify(r.log));
      strip(tag, c === 'merchant' ? [...STRIP_NAMES, 'd0_shop'] : STRIP_NAMES, `${c} (${lab})`);
      r.errors.length = 0; // (a shared page: the next case counts its own)
      if (!PAGES.size || ![...PAGES.values()].some((P) => P.page === r.page)) await r.page.close();
    } catch (e) { console.log(`${c} ${lab} ERROR`, String(e.stack || e).slice(0, 500)); results[tag] = null; }
  }
  await closePages();
}
console.log('\n== before / after (largest per-frame jump at 60 fps; off: the speaker from the screen centre)');
for (const c of CASES) {
  const b = results[`${c}_before`], a = results[`${c}_after`];
  if (c === 'zoom') { console.log(`zoom      before: story save ${b?.save ?? '-'}, new game ${b?.newGame ?? '-'}, max ${b?.max ?? '-'}   after: story save ${a?.save ?? '-'}, new game ${a?.newGame ?? '-'}, max ${a?.max ?? '-'}`); continue; }
  console.log(`${c.padEnd(9)} before  ${fmt(b)}\n${''.padEnd(9)} after   ${fmt(a)}`);
}
for (const c of CASES) {
  const a = results[`${c}_after`];
  if (c === 'zoom') { if (a) { ok('zoom: a story save starts at the farthest zoom', Math.abs(a.save - a.max) < .005, `${a.save} vs ${a.max}`); ok('zoom: a new game starts at the farthest zoom', Math.abs(a.newGame - a.max) < .005, `${a.newGame}`); } else ok('zoom ran', false); continue; }
  if (!a) { ok(`${c}: ran`, false); continue; }
  ok(`${c}: no page errors`, a.errors === 0);
  ok(`${c}: lines read`, a.n > 0, `${a.n}`);
  for (const k of ['step', 'turn', 'jerkP', 'jerkA', 'fov']) { const L = LIMIT_CASE[c]?.[k] ?? LIMIT[k]; ok(`${c}: ${k} <= ${L}`, a[k] <= L, a[k].toFixed(3)); }
  if (c !== 'opening') ok(`${c}: no cut`, a.cuts === 0, `${a.cuts}`); // (the opening's are the test's own teleports to the washing line)
  if (a.visN) ok(`${c}: the one talking never hidden behind a wall or roof once the shot is there`, a.hidden === 0, `${a.hidden}/${a.visN}`);
  ok(`${c}: the camera never goes through a roof or wall`, a.clipN > 0 && a.clip === 0, `${a.clip}/${a.clipN}`);
  if (c !== 'merchant' && a.offN) ok(`${c}: the one talking near the middle (|x| <= ${LIMIT.off})`, a.off <= LIMIT.off, a.off.toFixed(2));
}
if (STRIPS) rmSync(`${STRIPS}/_raw`, { recursive: true, force: true });
await browser.close();
console.log(`R33 CAMERA: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
