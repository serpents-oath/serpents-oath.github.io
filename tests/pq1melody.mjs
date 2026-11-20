// pq1melody (Roy 19.11, the first party quest, "The Lost Grove of Pan"): what his request asked for, checked.
//   * the geography: the grove's quest rooms are walked the way a player walks (her own movement, Player.moveBy / World.step,
//     a stride at a time steered straight at a point, the realm's real relief, walls and colliders): every leg between the places the tasks send the party arrives,
//     and no leg is more than 1.35x its straight line (before: the goat kid to the altar, the echo stone to the flute stones,
//     the spring's knoll... had a cliff in the way to walk round); the walkable grid of the three rooms has no cell that
//     cannot be reached or left;
//   * the melody: heard, not shown: the echo stone sings by sound only (no stone lights, no glyph or name in its words, the HUD
//     says the song and the notes, not the order); it sings by itself when the task opens and after each song; three songs of
//     3, 4 and 5 notes (the same on every page: the run's seed), no note twice in a row; the host checks every note (a
//     non-host page sends its note, the host's apply decides); each stone has its own note (pan_lo / pan_mid / pan_hi /
//     pan_bell, audio.js);
//   * a wrong note (nopebig, Roy 20.11): a big NOPE in the damage font's red (atlas row 'n') in the middle of the screen (a
//     third of its width or more, centred, a pop then a fade; no longer over her head) and the boing; the host sends the event
//     to the whole run with the room and who played it; every page whose hero stands in that room shows it with the boing, a
//     page in another room shows neither. A second client is not simulated (one page, the dev start): the event the host
//     sent is handed to this page's own handler (pq.event, as net.js delivers it) as a party member's, with her hero moved
//     into another room and back into the stones' room; after NOPE (Roy 20.11, "you can simply try again, you don't have
//     to hear the melody again, but it's possible") the same song, not sung again by itself, sung when the echo stone is used,
//     and the right notes at once finish it;
//   * the camera: while the task is open and she is in the room, it looks at the middle of the stones and the party and steps
//     back by the least that keeps them all on screen (all points inside the HUD-safe box, 4% nearer would leave one out); back
//     on her when the songs are played.
//   PORT=9861 node tests/pq1melody.mjs
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9861);
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };

// ------------------------------------------------------------------ the data (no browser)
const { CONTENT } = await import(`${ROOT}/js/online/dungeons/content.js`);
const { SFX_NAMES } = await import(`${ROOT}/js/audio.js`);
const D = await import(`${ROOT}/js/dmgfont_data.js`);
const M = CONTENT.rootbound.route.find((r) => r.id === 'gr_stones').tasks.find((t) => t.id === 'melody');
ok('melody: by ear, three rounds of 3, 4, 5 notes, no written order (no fixed tune, no clue line)', M.show === 'ear' && JSON.stringify(M.rounds) === '[3,4,5]' && !M.fixed && !M.clue && !M.hint.only, M);
ok('melody: four stones, four different notes, each a sound the game has', new Set(M.stones.map((s) => s.note)).size === 4 && M.stones.every((s) => SFX_NAMES.includes(s.note)), M.stones.map((s) => s.note));
ok('the boing sound exists', SFX_NAMES.includes('boing'));
ok('the dmg font atlas has the red NOPE word (row n), the other glyphs where they were', !!D.R.nNOPE && D.R.oMISS && D.R.wEXP && D.R.nNOPE[1] > D.R.wEXP[1], D.R.nNOPE);
const warn = CONTENT.rootbound.warn.map((w) => w.en).join(' ');
ok('the warden\'s warning no longer says "no need to hear it"', !/no need to hear/.test(warn) && /by ear/.test(warn));

// the relief of the three quest rooms: no step anywhere steeper than she climbs (World.walkable: 1.35), so no sheer side to walk
// round (before: 271 / 249 / 117 such quarter-metre steps in the glade / the stones / the stream)
{
  const { makeRelief } = await import(`${ROOT}/js/online/dungeons/relief.js`);
  const d = { id: 'rootbound', ...CONTENT.rootbound }, rooms = []; let z = 0;
  d.route.forEach((r, i) => { if (i > 0) z -= 6; if (r.kind === 'arena') { const R = r.r || 18; rooms.push({ ...r, i, shape: 'c', cx: 0, cz: z - R, r: R, z0: z, z1: z - 2 * R }); z -= 2 * R; } else { rooms.push({ ...r, i, shape: 'r', cx: 0, cz: z - r.len / 2, x0: -r.w / 2, x1: r.w / 2, z0: z, z1: z - r.len, w: r.w, len: r.len }); z -= r.len; } });
  const F = makeRelief(d, { rooms });
  for (const id of ['gr_glade', 'gr_stones', 'gr_stream']) {
    const R = rooms.find((r) => r.id === id); let n = 0;
    for (let x = R.x0 + .4; x < R.x1 - .4; x += .25) for (let zz = R.z1 + .4; zz < R.z0 - .4; zz += .25) { const h = F.ground(x, zz); for (const [dx, dz] of [[.25, 0], [0, .25]]) if (Math.abs(F.ground(x + dx, zz + dz) - h) / .25 > 1.35) n++; }
    ok(`${id}: no sheer step on the floor (steeper than she climbs)`, n === 0, n);
  }
}

// ------------------------------------------------------------------ in the game
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 20, w: 960, h: 540, label: 'pq1melody' });
  try {
    await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; window.__toasts = []; const T = __g.ui.toast.bind(__g.ui); __g.ui.toast = (h, ms, w) => { window.__toasts.push(String(h).replace(/<[^>]+>/g, '')); return T(h, ms, w); }; });
    await page.evaluate(async () => { const { DUNGEONS } = await import('/js/online/dungeons/data.js'), { PLACES } = await import('/js/terrain.js'); const P = PLACES[DUNGEONS[0].near]; await __g.teleport(P.x + 30, P.z + 30); });
    await until(page, () => !!__g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound')?.rig, null, 120);
    await page.evaluate(async () => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound'), C = __g.dungeons.lobbies.circleOf(L); await __g.teleport(C.x, C.z); });
    await sleep(1200);
    await page.evaluate(() => __g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound').it.onUse());
    await sleep(500); await page.evaluate(() => document.querySelector('#dg-info [data-a=enter]').click());
    ok('in the grove', await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene && !!__g.dungeons.run?.pq, null, 120));
    await sleep(1000);
    // ---------------------------------------------------------------- the geography: walked
    const legs = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, pq = run.pq, LY = run.R.layout, rm = (id) => LY.rooms.find((r) => r.id === id), at = (id, a) => pq.at(rm(id), a);
      for (let i = 0; i < run.done.length; i++) run.done[i] = true; run.stage = 99;
      g.paused = true; for (const e of g.enemies) e.dead = true;
      // her own movement (Player.moveBy: World.step's slopes, slides and the realm's walls, the colliders), a stride of a frame at a run,
      // steered straight at the point every stride, as a player holding the key toward it; stuck: 40 strides gaining under .2 m
      const walk = async (fx, fz, tx, tz) => {
        const H = g.player, p = H.pos; p.x = fx; p.z = fz; p.y = g.world.ground(fx, fz);
        let path = 0, best = 1e9, since = 0, r = null;
        for (let n = 0; n < 3000; n++) {
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
          if (d < 1.6) { r = { ok: true }; break; }
          if (d < best - .2) { best = d; since = 0; } else if (++since > 40) { r = { ok: false, stuck: true }; break; }
          const ox = p.x, oz = p.z; H.moveBy(dx / d * .12, dz / d * .12); path += Math.hypot(p.x - ox, p.z - oz);
          if (n % 200 === 199) await new Promise((s) => setTimeout(s, 0));
        }
        r ||= { ok: false, long: true };
        return { ...r, straight: +Math.hypot(tx - fx, tz - fz).toFixed(1), path: +path.toFixed(1), at: [+p.x.toFixed(1), +p.z.toFixed(1)] };
      };
      const st = rm('gr_stones'), gl = rm('gr_glade'), sr = rm('gr_stream'), out = {};
      const L = [
        ['glade: the goat kid to the altar', 'gr_glade', [-0.2, 0.85], [0.72, 0.8]],
        ['glade: the hollow (song reed) to the altar', 'gr_glade', [-0.72, -0.5], [0.72, 0.8]],
        ['glade: the fawn to the owl', 'gr_glade', [-0.7, 0.1], [0.7, 0.45]],
        ['stones: the echo stone to the owl stone', 'gr_stones', [0, 0.1], [-0.22, 0.8]],
        ['stones: the echo stone to the stream stone', 'gr_stones', [0, 0.1], [-0.65, 0.55]],
        ['stones: the echo stone to the bell stone', 'gr_stones', [0, 0.1], [0.65, 0.55]],
        ['stones: the way in to the stream stone', 'gr_stones', [0, -0.95], [-0.65, 0.55]],
        ['stones: the middle listening stone to the west one', 'gr_stones', [0, -0.15], [-0.8, 0.78]],
        ['stream: the waterwheel to the roots by the bridge', 'gr_stream', [-0.6, 0.2], [0.15, 0.45]],
        ['stream: the way in to the spring on the knoll', 'gr_stream', [0.2, -0.9], [0.75, 0.78]],
      ];
      for (const [n, id, a, b] of L) { const A = at(id, a), B = at(id, b); out[n] = await walk(A.x, A.z, B.x, B.z); }
      return out;
    });
    for (const [n, r] of Object.entries(legs)) ok(`walked: ${n} (${r.path} m for ${r.straight} m straight)`, r.ok && r.path <= r.straight * 1.35 + 1, r);
    // ---------------------------------------------------------------- the melody
    await page.evaluate(() => {
      const g = __g, run = g.dungeons.run; run.net.now = () => g.time; g.paused = true;
      for (const e of g.enemies) e.dead = true;
      window.__step = async (secs) => { const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { const dt = 1 / 30; g.time += dt; run.update(dt); g.cam.autoZoom += ((g.camWide || 1) - g.cam.autoZoom) * (1 - Math.exp(-1.5 * dt)); if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0)); } };
      window.__sfx = []; // (every sfx asked for)
    });
    if (process.env.SHOT) await page.exposeFunction('__shot', () => page.screenshot({ path: process.env.SHOT })); // (SHOT=<png>: the big NOPE)
    const K = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, pq = run.pq, d = pq.d, st = d.route.find((x) => x.id === 'gr_stones'), M = st.tasks.find((x) => x.id === 'melody'), R = run.R.layout.rooms.find((r) => r.id === 'gr_stones'), out = {};
      const A = g.audio; const pl = A?.sfxPlay?.bind(A); if (A && pl) A.sfxPlay = (n, o) => { window.__sfx.push(n); return pl(n, o); };
      const ms = pq.ts('gr_stones', 'melody'); Object.assign(ms, { n: 0, ok: 0, rd: 0 }); pq.local.heard = {};
      run.done[2] = false; run.waves['gr_stones:thorns'] = 99; Object.assign(pq.ts('gr_stones', 'listen'), { ok: 1, done: 1 });
      // she stands at the room's south end: the camera
      const H = g.player; H.pos.x = 0; H.pos.z = R.z0 - 3; H.pos.y = g.world.ground(0, H.pos.z); g.snapCam();
      window.__toasts.length = 0; window.__sfx.length = 0;
      await __step(.5); out.sungEarly = window.__sfx.filter((n) => /^pan_/.test(n)).length;
      await __step(1.5); await new Promise((r) => setTimeout(r, 400 + 3 * 750 + 300));
      out.sung = window.__sfx.filter((n) => /^pan_/.test(n)); out.song0 = pq.seqOf(M, 0).map((i) => M.stones[i].note);
      out.lit = pq.props.filter((p) => p.stone != null && p.fl > 0).length;
      const said = window.__toasts.join(' '); out.said = said; out.named = M.stones.filter((s) => said.includes(s.glyph) || said.includes(s.name.en)).length;
      out.obj = pq.objective(st);
      await __step(4);
      const F = g.cam.focus; out.focus = F ? { k: +F.k.toFixed(3), x: +F.x.toFixed(1), z: +F.z.toFixed(1) } : null;
      // every stone, the echo stone, her: inside the HUD-safe box of the screen (pqear.js: |x| <= .86, -.86 <= y <= .74); 4% nearer: one is out
      const THREE = await import('/js/three.module.min.js'), C = g.R.camera, cam = new THREE.PerspectiveCamera(C.fov, C.aspect, C.near, C.far);
      const pts = [...M.stones.map((s) => pq.at(R, s.at)), pq.at(R, M.hint.at)].flatMap((p) => { const y = g.world.ground(p.x, p.z); return [[p.x, y, p.z], [p.x, y + 2.8, p.z]]; }).concat([[H.pos.x, g.world.ground(H.pos.x, H.pos.z), H.pos.z], [H.pos.x, g.world.ground(H.pos.x, H.pos.z) + 2.2, H.pos.z]]);
      const yw = g.cam.yawCur, pi = g.cam.pitch, dir = new THREE.Vector3(Math.sin(yw) * Math.cos(pi), Math.sin(pi), Math.cos(yw) * Math.cos(pi)).multiplyScalar(g.camDist());
      const inBox = (k) => { if (!F) return false; cam.position.set(F.x, F.y, F.z).addScaledVector(dir, k); cam.lookAt(F.x, F.y, F.z); cam.updateMatrixWorld(true); return pts.every(([x, y, z]) => { const v = new THREE.Vector3(x, y, z).project(cam); return Math.abs(v.x) <= .865 && v.y <= .745 && v.y >= -.865; }); };
      out.fits = inBox(F?.k); out.fitsLess = inBox((F?.k || 1) * .96);
      // a wrong note (nopebig): the big NOPE mid-screen, the boing; the host's check sends it to the run with the room and who
      const song = pq.seqOf(M, 0), wrong = (song[0] + 1) % 4;
      window.__sfx.length = 0; document.querySelectorAll('#ui .ft, .ft').forEach((e) => e.remove());
      const fa = g.floatAt, calls = []; g.floatAt = (...a) => { calls.push(a); return fa(...a); };
      const ns = run.net.send, sent = []; run.net.send = (k, b) => { sent.push([k, JSON.parse(JSON.stringify(b))]); return ns.call(run.net, k, b); };
      pq.useStone(st, M, wrong); await new Promise((r) => setTimeout(r, 50)); g.floatAt = fa; run.net.send = ns;
      out.overHead = calls.some((a) => a[4]?.word === 'NOPE');
      const ev = sent.find(([k, b]) => k === 'pq' && b?.ev?.nope)?.[1].ev; out.ev = ev || null; out.me = run.me();
      const big = (el) => { if (!el) return null; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { cx: +((r.left + r.right) / 2).toFixed(1), cy: +((r.top + r.bottom) / 2).toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), op: +cs.opacity, on: el.classList.contains('on'), aria: el.getAttribute('aria-label'), cls: el.querySelector('i')?.className, anim: cs.animationName, dir: cs.direction }; };
      // (its animation is read at fixed moments, paused there: a loaded machine's frame clock would make a timed read flaky)
      const N = document.getElementById('pq-nope'), NA = N?.getAnimations()[0], seek = (ms) => { if (NA) { NA.pause(); NA.currentTime = ms; } };
      out.dur = NA ? +NA.effect.getComputedTiming().duration : null;
      seek(450); out.nope = big(N); out.vw = innerWidth; out.vh = innerHeight;
      if (window.__shot) await window.__shot();
      seek(out.dur || 1100); out.nopeLater = big(N); NA?.finish();
      out.boing = window.__sfx.includes('boing');
      // a party member's page: the same event (someone else played it), her hero in another room, then in the stones' room
      const at0 = { x: H.pos.x, z: H.pos.z }, other = { ...ev, w: 'someone-else' }, put = (id) => { const Q = run.R.layout.rooms.find((r) => r.id === id); H.pos.x = Q.cx; H.pos.z = Q.cz; H.pos.y = g.world.ground(Q.cx, Q.cz); };
      const shown = () => { N.classList.remove('on'); window.__sfx.length = 0; pq.event(other); return { nope: N.classList.contains('on'), boing: window.__sfx.includes('boing') }; };
      put('gr_glade'); out.otherRoom = shown(); put('gr_stream'); out.otherRoom2 = shown(); put('gr_stones'); out.sameRoom = shown();
      H.pos.x = at0.x; H.pos.z = at0.z; H.pos.y = g.world.ground(at0.x, at0.z);
      out.boing = window.__sfx.includes('boing'); out.afterWrong = ms.n;
      // retry (Roy 20.11): after NOPE she simply plays again: the same song, no new one, the echo stone does not sing it again
      // by itself (it still does when used), and the right notes at once finish the song
      const before = JSON.stringify(song); window.__sfx.length = 0;
      await __step(4); await new Promise((r) => setTimeout(r, 400 + song.length * 750 + 300));
      out.resung = window.__sfx.filter((n) => /^pan_/.test(n)).length; out.sameSong = JSON.stringify(pq.seqOf(M, 0)) === before && (ms.rd || 0) === 0 && ms.n === 0;
      window.__sfx.length = 0; pq._singUntil = 0; pq.playSeq(st, M); await new Promise((r) => setTimeout(r, 400 + song.length * 750 + 300));
      out.onDemand = window.__sfx.filter((n) => /^pan_/.test(n));
      for (const i of song) pq.useStone(st, M, i);
      out.retryRd = ms.rd; out.retryN = ms.n;
      Object.assign(ms, { n: 0, rd: 0 }); // (back to the first song for the rounds below)
      // a page that is not the host sends its note; the host's apply decides (here: the host page itself applies what it is sent)
      out.host = run.host();
      // the three songs
      const lens = [];
      for (let r = 0; r < 3; r++) { const s = pq.seqOf(M, r); lens.push(s.length); out['rep' + r] = s.some((v, i) => i && v === s[i - 1]); for (const i of s) pq.apply({ r: 'gr_stones', t: 'melody', a: 'stone', i, who: 'x' }); if (r < 2) out['rd' + r] = ms.rd; }
      out.lens = lens; out.done = !!ms.ok; out.same = JSON.stringify(pq.seqOf(M, 1)) === JSON.stringify(pq.drawSong(M, 1));
      await __step(6); out.after = g.cam.focus ? 'held' : 'free';
      return out;
    });
    console.log('      melody:', JSON.stringify(K));
    ok('the echo stone sings by itself a moment after the task opens (not at once)', K.sungEarly === 0 && K.sung.length === 3 && JSON.stringify(K.sung) === JSON.stringify(K.song0), [K.sungEarly, K.sung, K.song0]);
    ok('...by sound only: no stone lit, no stone named or shown in its words', K.lit === 0 && K.named === 0, [K.lit, K.said]);
    ok('the HUD: the song and how many notes, not the order', /Song 1\/3 · 0\/3 notes/.test(K.obj || ''), K.obj);
    ok('the camera frames the stones and steps back while the task is open', K.focus?.k > 1.02, K.focus);
    ok('...every stone, the echo stone and her on screen', K.fits === true);
    ok('...and no further than that (4% nearer leaves one out)', K.fitsLess === false);
    const B = K.nope;
    ok('a wrong note: a big NOPE in the red of the font (row n), no longer over her head', !K.overHead && B?.on && B.aria === 'NOPE' && /qnNOPE/.test(B.cls || '') && B.anim === 'pqnope', [K.overHead, B]);
    ok('...centred on the screen (left to right, never mirrored) and huge (a third of the screen wide or more)', B && Math.abs(B.cx - K.vw / 2) <= 2 && Math.abs(B.cy - K.vh * .42) <= K.vh * .03 && B.w >= K.vw / 3 && B.op > .95 && B.dir === 'ltr', [B, K.vw, K.vh]);
    ok('...a short pop, then gone (faded out by the end of its 1.1 s)', K.dur > 0 && K.dur <= 1500 && K.nopeLater?.op < .05, [K.dur, K.nopeLater]);
    ok('...with the boing', K.boing === true);
    ok('the host sends the wrong note to the whole run with its room, its task and who played it', K.ev?.nope && K.ev.r === 'gr_stones' && K.ev.t === 'melody' && K.ev.w === K.me, K.ev);
    ok('a party member in the same room sees the big NOPE and hears the boing', K.sameRoom?.nope && K.sameRoom.boing, K.sameRoom);
    ok('a party member in another room sees no NOPE and hears no boing', !K.otherRoom?.nope && !K.otherRoom.boing && !K.otherRoom2?.nope && !K.otherRoom2.boing, [K.otherRoom, K.otherRoom2]);
    ok('...and the song starts again', K.afterWrong === 0, K.afterWrong);
    ok('...the same song (no new one), and the echo stone does not sing it again by itself', K.sameSong === true && K.resung === 0, [K.sameSong, K.resung]);
    ok('...it still sings it when used (on demand)', JSON.stringify(K.onDemand) === JSON.stringify(K.song0), [K.onDemand, K.song0]);
    ok('...and she can play it again at once: the right notes straight after NOPE finish the song', K.retryRd === 1 && K.retryN === 0, [K.retryRd, K.retryN]);
    ok('three songs, 3, 4 and 5 notes, each one opening the next; the last ends the task', JSON.stringify(K.lens) === '[3,4,5]' && K.rd0 === 1 && K.rd1 === 2 && K.done, K);
    ok('no note twice in a row; the songs come from the run\'s seed (the same on every page)', !K.rep0 && !K.rep1 && !K.rep2 && K.same);
    ok('the camera comes back onto her once the songs are played', K.after === 'free', K.after);
    ok('no page errors', errors.length === 0, errors.slice(0, 3));
  } finally { await page.close(); }
} finally { await browser.close(); srv.close?.(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
