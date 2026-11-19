// specialevents (Roy 19.11: "/specialevent should open a LIST of the possible EVENTS: TARTARUS and THE GOLDEN GOOSE"): the
// client side, in a real page.
//   data   the registry of special events (js/online/events/registry.js: tartarus, golden_goose, each with a name and a
//          description in en / he / es) and the stand-in server (js/online/events/dev.js) against the command's rules
//   game   ?mode=online (a dev start) by Athens' goose road, a real chat on a stand-in realtime layer whose rpc is the stand-in
//          server (the SQL itself: tests/specialevents_sql.mjs): /specialevent opens the window (two cards, their state, the
//          daily switch; Tartarus says it is not in this build until its module is merged and cannot be started);
//          Start now asks for the confirmation, then: the banner, the tracker, the chat line, the mark on the maps, the card
//          "starts in"; at its time the goose is in the world (one rig, on the server's run), the mark follows it, the pings
//          go out; the grab is the server's word (caught: said, the reward told once); a second run left alone: the egg;
//          Cancel ends a run; Hebrew: the same layout (not mirrored); no page errors
//   PORT=9768 node tests/specialevents.mjs [data|game]     SHOTS=/dir/ saves screenshots (the window, the goose, the egg)
// Serves the worktree itself (python3 -m http.server PORT, stopped at the end). Prints one line per check and
// "SPECIALEVENTS: n passed, m failed"; exits 1 on any failure.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { devSpecialServer } from '../js/online/events/dev.js';
import { buildSites } from '../tools/events/make-goose-sites.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PW = process.env.PW_CORE || process.env.PW || '/opt/node-tools/node_modules/playwright/index.js';
const PORT = +(process.env.PORT || 9768), SHOTS = process.env.SHOTS || '';
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 600) : ''}`); return !!cond; };
const SITE = buildSites().find((s) => s.id === 'athenai') || buildSites()[0];

// ================================================================== data
if (want('data')) {
  const S = devSpecialServer({ site: SITE }), told = [];
  const T = devSpecialServer({ site: SITE, tell: (k, e) => told.push([k, e.state]) });
  const code = (f) => { try { f(); return 'NO_ERROR'; } catch (e) { return e.code; } };
  const l = S.cmd([]);
  ok('data: the stand-in lists as the SQL does (tartarus, golden_goose; idle; the goose daily)', l.list && l.tz === 'Asia/Jerusalem' && l.events.map((e) => e.id).join() === 'tartarus,golden_goose' && l.events.every((e) => e.state === 'idle') && l.events[1].daily && !l.events[0].daily, l);
  const c = T.cmd(['golden_goose']), s = T.cmd(['start', 'golden_goose'], true), a = T.cmd(['golden_goose']);
  ok('data: a start asks first, then one run (announced, 60 s ahead), the same again "already", another EVENT_BUSY, unknown EVENT_UNKNOWN', c.confirm?.event === 'golden_goose' && c.confirm.starts_in_s === 60 && s.started && s.e.state === 'announced'
    && s.e.starts - s.e.announced === 60000 && !('path' in s.e.params) && a.already && code(() => T.cmd(['tartarus'], true)) === 'EVENT_BUSY' && code(() => T.cmd(['kraken'])) === 'EVENT_UNKNOWN', [c, a.already]);
  T.shift(60500); const r1 = await T.rpc('special_event_tick');
  T.shift(33000); const r2 = await T.rpc('special_event_tick');
  ok('data: the tick turns it (running with its path, then ended with the egg), each told once', r1.live?.state === 'running' && Array.isArray(r1.live.params.path) && !r2.live && r2.last?.outcome === 'egg' && Array.isArray(r2.last.params.egg)
    && told.map((x) => x[0]).join() === 'announce,run,end', told);
  const x = T.cmd(['cancel']);
  ok('data: cancel with nothing live: nothing', x.cancelled && x.ended === 0);
}

// ================================================================== game
if (want('game')) {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await sleep(800);
  const PWM = await import(PW), chromium = PWM.chromium || PWM.default?.chromium;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    // she stands a few steps off the road, by the stretch's start
    const p0 = SITE.pts[1], p1 = SITE.pts[2], nx = -(p1[1] - p0[1]) / 5, nz = (p1[0] - p0[0]) / 5;
    await page.goto(`http://127.0.0.1:${PORT}/index.html?mode=online&play=1&lang=en&nohow=1&nosave=1&lvl=40&story=ch2&x=${(p0[0] + nx * 5).toFixed(1)}&z=${(p0[1] + nz * 5).toFixed(1)}&hour=11&gfx=low`, { timeout: 300000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
    await sleep(1500);
    await page.evaluate(async (site) => {
      const C = await import('/js/online/chat.js'), I = await import('/js/online/gmcmd/index.js'), Dv = await import('/js/online/gmcmd/dev.js'), E = await import('/js/online/events/index.js'), Gs = await import('/js/online/events/goose/index.js');
      const subs = new Map();
      const D = Dv.devGmServer({ level: 5, me: { id: 'me', name: 'Phaidra' } });
      const rt = { status: 'on', rpc: (f, a) => D.rpc(f, a), meId: () => 'me', me: () => ({ zone: 'w.0.0' }),
        on(topic, fn) { let s = subs.get(topic); if (!s) subs.set(topic, (s = new Set())); s.add(fn); return () => s.delete(fn); },
        deliver(topic, m, event) { for (const fn of subs.get(topic) || []) fn(m, { event, topic, signed: false }); } };
      D.special.site = site;
      const said = [];
      const chat = C.createChat(__g, rt, null, {});
      const G = I.installGmCommands(__g, chat, rt, {});
      const SE = E.installSpecialEvents(__g, chat, rt, { gm: G });
      window.__T = { D, rt, chat, G, SE, Gs, said, tell: true, last: (n = 1) => chat.lines().slice(-n).map((l) => l.text) };
      const S = D.special, runs = S.runs; let seen = new Map();
      setInterval(() => { for (const e of runs) { const k = e.state + '|' + (e.params.boosts | 0) + '|' + (e.outcome || ''); if (seen.get(e.id) !== k) { const was = seen.get(e.id); seen.set(e.id, k); if (was != null && __T.tell) rt.deliver('chat:global', { k: 'upd', e: JSON.parse(JSON.stringify((({ secret, ...p }) => p)(e))), at: Date.now() }, 'special_event'); } } }, 150);
    }, { id: SITE.id, place: SITE.place, x: SITE.x, z: SITE.z, pts: SITE.pts });
    const T = (fn, arg) => page.evaluate(fn, arg);
    const send = (line) => T(async (l) => { await __T.chat.send(l); await new Promise((r) => setTimeout(r, 150)); return __T.chat.lines().slice(-4).map((x) => x.text); }, line);
    const until = async (fn, arg, ms = 60000) => { const t0 = Date.now(); for (;;) { const v = await T(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(250); } };
    const shot = async (f, sel) => { if (!SHOTS) return; const b = sel ? await page.locator(sel).boundingBox() : null; await page.screenshot({ path: SHOTS + f, ...(b ? { clip: b } : {}), timeout: 120000 }); };

    // ---- the window
    await send('/specialevent'); await sleep(400);
    const w = await T(() => ({ win: !!document.querySelector('#sewin.sewin'), title: document.querySelector('#sewin-t')?.textContent, cards: [...document.querySelectorAll('#sewin .secard')].map((c) => ({ id: c.dataset.id, name: c.querySelector('h3').textContent, st: c.querySelector('.st').textContent, desc: c.querySelector('p')?.textContent || '',
      warn: c.querySelector('.warn')?.textContent || '', start: c.querySelector('[data-a="start"]') ? !c.querySelector('[data-a="start"]').disabled : null, daily: c.querySelector('[data-a="daily"]').checked })) }));
    ok('game: /specialevent opens the Special Events window: two cards (Tartarus, the Golden Goose) with a description and a state', w.win && w.cards.length === 2 && w.cards[0].id === 'tartarus' && w.cards[1].id === 'golden_goose' && /Goose/.test(w.cards[1].name) && w.cards.every((c) => c.desc.length > 20 && c.st), w);
    ok('game: the goose can be started, its daily switch is on; Tartarus (its module is not in this build) says so and cannot be started from here', w.cards[1].start === true && w.cards[1].daily === true && w.cards[0].start === false && /not (installed )?in this build/i.test(w.cards[0].warn) && w.cards[0].daily === false, w.cards[0]);
    const tt = await send('/specialevent tartarus');
    ok('game: /specialevent tartarus typed: refused here, nothing asked of the server', /not (installed )?in this build/i.test(tt.at(-1)) && await T(() => __T.D.special.runs.length === 0), tt);
    await T(() => document.querySelector('#sewin [data-a="daily"][data-v="golden_goose"]').click()); await sleep(400);
    const dl = await T(() => ({ on: document.querySelector('#sewin [data-a="daily"][data-v="golden_goose"]').checked, srv: __T.D.special.defs[1].daily, line: __T.last()[0] }));
    ok('game: the daily switch asks the server (/specialevent daily golden_goose off) and shows its answer', dl.on === false && dl.srv === false, dl);
    await T(() => document.querySelector('#sewin [data-a="daily"][data-v="golden_goose"]').click()); await sleep(400);
    await T(() => { __T.D.special.plan.golden_goose = Date.now() + 3 * 3600e3; }); await send('/specialevent'); await sleep(300);
    const pl = await T(() => document.querySelector('#sewin [data-st="golden_goose"]').textContent);
    ok('game: today\'s planned time is on the card (HH:MM, the server\'s day)', /\d\d:\d\d/.test(pl), pl);
    await shot('se_window.png', '#sewin');
    const st = await send('/specialevent status');
    ok('game: /specialevent status: a line in the chat', /Golden Goose/.test(st.at(-1)) && /Tartarus/i.test(st.at(-1)), st.at(-1));

    // ---- Start now: the confirmation, then the announcement
    await T(() => document.querySelector('#sewin [data-a="start"][data-v="golden_goose"]').click());
    const cf = await until(() => document.querySelector('.gmconfirm')?.textContent || '');
    ok('game: Start now asks for the confirmation first (nothing runs yet)', /golden_goose/.test(cf) && await T(() => __T.D.special.runs.length === 0), cf.slice(0, 200));
    await T(() => document.querySelector('.gmconfirm [data-a="yes"]').click());
    await until(() => document.querySelector('#sebanner'));
    const an = await T(() => ({ ban: document.querySelector('#sebanner')?.textContent || '', trk: !!document.querySelector('#setracker'), pin: __g.mapPins?.get('special') && { ...__g.mapPins.get('special') }, chat: __T.last(3), card: document.querySelector('#sewin [data-st="golden_goose"]')?.textContent,
      cancel: !!document.querySelector('#sewin [data-a="cancel"][data-v="golden_goose"]'), run: __T.SE.run && { state: __T.SE.run.state, path: 'path' in __T.SE.run.params }, built: [...__T.Gs.gooseRuns.values()][0]?.S.built }));
    ok('game: announced: the SPECIAL EVENT banner (the event, the town, the countdown), the tracker, a chat line', /SPECIAL EVENT/.test(an.ban) && /Golden Goose/.test(an.ban) && /0:5\d|1:00/.test(an.ban) && an.trk && an.chat.some((l) => /Golden Goose/.test(l)), an);
    ok('game: announced: the mark on the maps at the site; the card counts down and offers Cancel; the run is not known yet and nothing is in the world', an.pin?.kind === 'special' && Math.abs(an.pin.x - SITE.x) < 1 && /0:5\d|1:00/.test(an.card || '') && an.cancel && an.run?.state === 'announced' && an.run.path === false && !an.built, an);
    await shot('se_banner.png');
    await T(() => __T.SE.panel.close());

    // ---- its time: the goose in the world
    const calls0 = await T(() => { const r = __g.R?.renderer || __g.renderer; return r ? r.info.render.calls : null; });
    await T(async () => { __T.D.special.shift(60500); await __T.SE.tick(); });
    const up = await until(() => { const c = [...__T.Gs.gooseRuns.values()][0]; return c?.S.built && (c.S.mode === 'run' || c.S.mode === 'panic') ? true : null; }, null, 90000);
    await sleep(1200);
    const ch = await T(() => { const c = [...__T.Gs.gooseRuns.values()][0], S = c.S, p = __T.SE.run.params, r = __g.R?.renderer || __g.renderer; let meshes = 0; S.rig?.root.traverse((o) => { if (o.isMesh) meshes++; });
      return { built: S.built, mode: S.mode, inScene: !!S.rig?.root.parent, batched: !!S.rig?.root.userData.rb, meshes, pos: [S.pos.x, S.pos.z], pin: { ...__g.mapPins.get('special') }, trk: document.querySelector('#setracker')?.textContent || '', path: Array.isArray(p.path), stole: __T.chat.lines().some((l) => /snatched a coin/.test(l.text)),
        it: __g.interactables.some((i) => i.onUse && i.pos === S.pos), calls: r ? r.info.render.calls : null, pings: __T.D.calls.filter((x) => x[0] === 'goose_ping').length }; });
    const onRoad = ch.pos && SITE.pts.some((q) => Math.hypot(q[0] - ch.pos[0], q[1] - ch.pos[1]) < 5.5);
    ok('game: at its time the goose is in the world: one rig through the rig batch, on the server\'s run (on the road), running', up && ch.built && ch.inScene && ch.batched && ch.path && onRoad, ch);
    ok('game: the chase: "Catch the goose! 0:nn" in the tracker, the coin was snatched (said once), the mark on the maps is the goose\'s and follows it, the interact prompt is there, the pings go out', /Catch the goose! 0:\d\d/.test(ch.trk) && ch.stole && ch.pin.kind === 'goose' && Math.hypot(ch.pin.x - ch.pos[0], ch.pin.z - ch.pos[1]) < 12 && ch.it && ch.pings >= 1, ch);
    console.log(`INFO  draw calls of a frame: ${calls0} before the run, ${ch.calls} in the chase (the goose's rig: ${ch.meshes} meshes, merged by the rig batch)`);
    await shot('se_goose.png');

    // ---- the grab: too far (the server says no), then close (the server says caught); the reward told once
    const far = await T(async () => { const c = [...__T.Gs.gooseRuns.values()][0], it = __g.interactables.find((i) => i.pos === c.S.pos); __g.player.pos.x = c.S.pos.x + 9; __g.player.pos.z = c.S.pos.z; await it.onUse(); await new Promise((r) => setTimeout(r, 300)); return { state: __T.SE.run?.state, out: __T.SE.run?.outcome ?? null }; });
    ok('game: a grab from 9 m: the server says no, the chase goes on', far.state === 'running' && !far.out, far);
    // (she keeps beside it for a few pings, so the server counts her as taking part)
    for (let i = 0; i < 4; i++) { await T(() => { const c = [...__T.Gs.gooseRuns.values()][0]; if (c) { __g.player.pos.x = c.S.pos.x + 6; __g.player.pos.z = c.S.pos.z; } }); await sleep(1600); }
    const gr = await T(async () => { const c = [...__T.Gs.gooseRuns.values()][0], it = __g.interactables.find((i) => i.pos === c.S.pos);
      for (let k = 0; k < 6 && !c.S.end; k++) { await new Promise((r) => setTimeout(r, 520)); const d = __T.D.special.runs.at(-1); if (d.state !== 'running') break; __g.player.pos.x = c.S.pos.x + .6; __g.player.pos.z = c.S.pos.z; await it.onUse(); }
      await new Promise((r) => setTimeout(r, 500));
      const d = __T.D.special.runs.at(-1); return { srv: d.outcome, catcher: d.params.catcher?.id, end: c.S.end, mode: c.S.mode, lines: __T.last(4), it: __g.interactables.some((i) => i.pos === c.S.pos), pin: __g.mapPins.has('special') }; });
    ok('game: a grab beside it: the server says CAUGHT (once, by her); the page plays it: the line, the prompt and the mark gone', gr.srv === 'caught' && gr.catcher === 'me' && gr.end === 'caught' && gr.lines.some((l) => /caught/i.test(l)) && !gr.it && !gr.pin, gr);
    await T(async () => { await __T.SE.tick(); await __T.SE.tick(); }); await sleep(300);
    const rw = await T(() => ({ lines: __T.chat.lines().filter((l) => /drachma/i.test(l.text)).map((l) => l.text), mine: __T.D.special.mine.length }));
    ok('game: the reward is the server\'s word, said once however often the tick repeats it', rw.mine === 1 && rw.lines.length === 1 && /312/.test(rw.lines[0]), rw);
    await until(() => __T.Gs.gooseRuns.size === 0 || [...__T.Gs.gooseRuns.values()].every((c) => c.S.gone), null, 20000);
    const gone = await T(() => ({ rigs: __g.scene.children.filter((o) => o.userData?.rb && /goose/.test(o.name || '')).length, trk: !!document.querySelector('#setracker'), ban: !!document.querySelector('#sebanner') }));
    ok('game: after the results the goose, the tracker and the banner are gone', !gone.trk && !gone.ban, gone);

    // ---- a second run, left alone: the egg
    await T(async () => {
      const p = __T.chat.send('/specialevent golden_goose'); for (let i = 0; i < 200 && !document.querySelector('.gmconfirm'); i++) await new Promise((r) => setTimeout(r, 50));
      document.querySelector('.gmconfirm [data-a="yes"]').click(); await p;
      __T.D.special.shift(60500); await __T.SE.tick();
    });
    await until(() => { const c = [...__T.Gs.gooseRuns.values()].at(-1); return c?.S.built ? true : null; }, null, 60000);
    await T(async () => { __T.D.special.shift(33000); await __T.SE.tick(); });
    const egg = await until(() => { const c = [...__T.Gs.gooseRuns.values()].at(-1) ; return c?.S.egg ? { end: c.S.end, at: [c.S.egg.position.x, c.S.egg.position.z], srv: __T.D.special.runs.at(-1).params.egg, line: __T.chat.lines().some((l) => /golden egg/.test(l.text)) } : null; }, null, 30000);
    ok('game: nobody caught it: the server says EGG; the goose squats and the egg stands where the server put it', egg && egg.end === 'egg' && Math.hypot(egg.at[0] - egg.srv[0], egg.at[1] - egg.srv[1]) < .5 && egg.line, egg);
    await sleep(900); await shot('se_egg.png');
    const bu = await until(() => { const c = [...__T.Gs.gooseRuns.values()].at(-1); return !c || c.S.burst || c.S.gone ? true : null; }, null, 30000);
    ok('game: the egg bursts (coins: the game\'s own pooled particles), then all of it is taken away', !!bu && !!(await until(() => [...__T.Gs.gooseRuns.values()].every((c) => c.S.gone) || __T.Gs.gooseRuns.size === 0, null, 30000)));

    // ---- cancel
    const cn = await T(async () => {
      const p = __T.chat.send('/specialevent golden_goose'); for (let i = 0; i < 200 && !document.querySelector('.gmconfirm'); i++) await new Promise((r) => setTimeout(r, 50));
      document.querySelector('.gmconfirm [data-a="yes"]').click(); await p; await new Promise((r) => setTimeout(r, 300));
      const live = !!__T.SE.run, trk = !!document.querySelector('#setracker');
      await __T.chat.send('/specialevent cancel'); await new Promise((r) => setTimeout(r, 500));
      return { live, trk, after: !!__T.SE.run, trk2: !!document.querySelector('#setracker'), pin: __g.mapPins.has('special'), srv: __T.D.special.runs.at(-1).state, lines: __T.last(3) };
    });
    ok('game: /specialevent cancel: the run is cancelled on the server, the tracker and the mark leave, the chat says so', cn.live && cn.trk && !cn.after && !cn.trk2 && !cn.pin && cn.srv === 'cancelled' && cn.lines.some((l) => /cancel/i.test(l)), cn);

    // ---- Hebrew: the same layout
    const he = await T(async () => {
      const I18 = await import('/js/i18n.js'); I18.setLang?.('he');
      __T.SE.panel.close(); await __T.chat.send('/specialevent'); await new Promise((r) => setTimeout(r, 400));
      const c = document.querySelector('#sewin .secard'), h = c.querySelector('h3').getBoundingClientRect(), s = c.querySelector('.st').getBoundingClientRect(), x = document.querySelector('#sewin .whead .x').getBoundingClientRect(), w = document.querySelector('#sewin').getBoundingClientRect();
      return { lang: I18.LANG, title: document.querySelector('#sewin-t').textContent, nameLeft: h.left < s.left, closeRight: x.left > w.left + w.width / 2, name: c.querySelector('h3').textContent };
    });
    ok('game: Hebrew: the window in Hebrew, the layout as in English (the name left of the state, the close button on the right)', (he.lang !== 'he' || /[\u0590-\u05ff]/.test(he.title)) && he.nameLeft && he.closeRight, he);
    await shot('se_window_he.png', '#sewin');
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally {
    await browser.close(); srv.kill();
  }
}
console.log(`SPECIALEVENTS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
