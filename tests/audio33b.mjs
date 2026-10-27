// Round 33b (Roy approved the side conversation's audio package, 27.10 07:38; campaign + online): the score of songs33.js
// and the crowd recording of crowdrec.js, merged into our own sound director (sound.js) behind one switch
// (audiodata.js MUSIC_SET 'songs33' | 'r33'). Runs the real game in headless Chromium and reads the director's state
// (g.sound.mus) and the engine's (g.audio):
//   basics    the switch, every songs33 song prepared, g.audio, the realm names mapped for both scores, and the echo:
//             a songs33 channel (echo a number) repeats each note exactly once and builds no delay; one of our chip
//             channels (echo [steps, fb, wet]) builds exactly one delay and never repeats a note
//   elaia     town_elaia plays; a normal boar fight brings town_elaia_combat (never a battle theme), and the town's
//             theme comes back after the grace; an elite boar brings its full battle theme (b_boar)
//   athens    town_market plays; the crowd is the recording (decoded, one looping source), loudest at the heart, a third
//             zoomed out, softer at the edge, half while someone speaks to V; no per-villager chatter; the wind in town
//             is .45 of what our own score's air asks for there; with 'r33' our own tw_athenai and the chatter return
//   landmark  the Temple of Athena's ground plays lm_temple
//   realms    a cave plays rl_cave (rx_cave with 'r33'), a town's temple rl_temple
//   online    the same in BETA ONLINE (mode=online): Elaia, its fight, the elite, Athens' crowd
//   PORT=9471 node tests/audio33b.mjs [basics|elaia|athens|landmark|realms|online ...]   (a static server serving this folder on PORT)
// Prints one line per check and "AUDIO33B: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9471);
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort()); // (no internet in a test)
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'warning' && /sound\.js/.test(m.text())) { errors.push(m.text()); console.log('WARN', m.text().slice(0, 300)); } }); // (the director falling back is a failure too)
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1000);
  await page.evaluate(() => { __g.audio.init(); __g.godmode = true; });
  return { page, errors, ctx };
}
// the director's track (and the engine's), waited for on the game's own clock
const track = (page) => page.evaluate(() => ({ track: __g.sound?.mus?.track, why: __g.sound?.mus?.why, cur: __g.audio.current, inTown: __g.inTown, realm: __g.world.realm?.id || null, t: +__g.time.toFixed(1) }));
async function waitTrack(page, id, secs = 30) {
  const t0 = await page.evaluate(() => __g.time);
  try { await page.waitForFunction(([id, end]) => (__g.sound?.mus?.track === id && __g.audio.current === id) || __g.time > end, [id, t0 + secs], { timeout: 900000, polling: 150 }); } catch (e) { /* reported below */ }
  return track(page);
}
const gameWait = async (page, s) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((x) => __g.time >= x, t0 + s, { timeout: 900000, polling: 100 }); };
// a foe beside her that keeps fighting (its own AI may not chase inside a town: the test holds it in 'chase')
const foe = (page, elite) => page.evaluate((elite) => {
  const g = __g, p = g.player, e = g.spawnEnemy('boar', p.pos.x + 3, p.pos.z + 1, { level: g.hero.level, spawnFx: false, elite });
  const u = e.update; e.update = function (...a) { const r = u.apply(this, a); if (!this.dead) this.state = 'chase'; return r; };
  e.state = 'chase'; window.__foe = e;
  return { elite: !!e.elite };
}, elite);
const dropFoe = (page) => page.evaluate(() => { const g = __g, e = window.__foe; if (!e) return; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); window.__foe = null; });
async function goTo(page, x, z) { await page.evaluate(([x, z]) => __g.teleport(x, z), [x, z]); await gameWait(page, 1); }

async function basics(page, tag) {
  const R = await page.evaluate(async () => {
    const A = await import('./js/audio.js'), AD = await import('./js/audiodata.js'), S = await import('./js/songs33.js');
    const keys = Object.keys(S.SONGS33), missing = keys.filter((k) => !A.SONGS[k] || !A.SONGS[k].ch || !A.SONGS[k].len);
    // the echo, both forms: count the delay lines and the repeated notes while each song plays for 6 s (offline)
    const echo = async (name) => {
      const ctx = new OfflineAudioContext(2, 22050 * 6, 22050), e = new A.AudioEngine(); e.init({ ctx, offline: true });
      let delays = 0; const cd = ctx.createDelay.bind(ctx); ctx.createDelay = (...a) => { delays++; return cd(...a); };
      let first = 0, rep = 0, deep = 0; const n0 = e.note.bind(e); e.note = (bus, c, f, t, dur, ec) => { if (ec) { rep++; if (ec && !c.echo) deep++; } else if (c.echo) first++; return n0(bus, c, f, t, dur, ec); };
      e.play(name, { fade: .1 }); e.tick(6);
      const chans = A.SONGS[name].ch, arr = chans.filter((c) => Array.isArray(c.echo)).length, num = chans.filter((c) => typeof c.echo === 'number').length;
      const b = await ctx.startRendering(), d = b.getChannelData(0); let s = 0, nan = false; for (const x of d) { if (!Number.isFinite(x)) nan = true; s += x * x; }
      return { delays, first, rep, deep, arr, num, db: +(10 * Math.log10(s / d.length + 1e-12)).toFixed(1), nan };
    };
    const chipSong = Object.keys(A.SONGS).find((k) => A.SONGS[k].ch.some((c) => Array.isArray(c.echo)) && /^rn_/.test(k));
    return { set: AD.MUSIC_SET, n: keys.length, missing, gAudio: __g.audio === A.audio, sound: !!__g.sound, ok: __g.sound?.ok,
      areas: { tart: AD.REALM_AREAS.underworld.rl_tartarus, ruin: AD.REALM_AREAS.isle.rl_isle_ruin, deep: AD.REALM_AREAS.isle.rl_isle_deep, old: AD.REALM_AREAS.isle.temple },
      themes: ['rl_underworld', 'rl_tartarus', 'rl_cave', 'rl_temple', 'rl_isle', 'rl_isle_ruin', 'rl_isle_deep', 'lm_temple', 'town_elaia', 'reg_meadow'].every((k) => A.hasTheme(k) && A.SONGS[k] && A.SONGS[k + '_combat']),
      s33: await echo('town_elaia'), chip: chipSong && { name: chipSong, ...(await echo(chipSong)) }, crowd: !!(await A.audio._crowdP) };
  });
  ok(`${tag}: MUSIC_SET is 'songs33' by default, g.audio is the engine, the director runs`, R.set === 'songs33' && R.gAudio && R.sound && R.ok, R);
  ok(`${tag}: all 180 songs33 songs are prepared in our engine`, R.n === 180 && !R.missing.length, R.missing.slice(0, 5));
  ok(`${tag}: every realm, landmark and town name has its theme and its combat arrangement`, R.themes);
  ok(`${tag}: the realms' new names map to our own score too (r33)`, R.areas.tart === 'rx_underworld_deep' && R.areas.ruin === 'rx_isle_temple' && R.areas.deep === 'rx_isle_cave' && R.areas.old === 'rx_isle_temple', R.areas);
  ok(`${tag}: a songs33 song (echo a number): each note repeats exactly once, no delay line, not silent`, R.s33.num > 0 && R.s33.first > 0 && R.s33.rep === R.s33.first && R.s33.deep === 0 && R.s33.delays === 0 && R.s33.db > -70 && !R.s33.nan, R.s33);
  ok(`${tag}: one of our chip songs (echo [steps, fb, wet]): one delay line per echo channel, no repeated notes`, R.chip && R.chip.arr > 0 && R.chip.delays === R.chip.arr && R.chip.rep === 0 && !R.chip.nan, R.chip);
  ok(`${tag}: the crowd recording decodes`, R.crowd);
}

async function elaia(page, tag) {
  let T = await waitTrack(page, 'town_elaia', 20);
  ok(`${tag}: in Elaia (day) town_elaia plays`, T.track === 'town_elaia' && T.cur === 'town_elaia' && T.inTown === 'elaia', T);
  await foe(page, false);
  T = await waitTrack(page, 'town_elaia_combat', 15);
  ok(`${tag}: a normal boar fight in Elaia plays town_elaia_combat`, T.track === 'town_elaia_combat' && T.cur === 'town_elaia_combat' && T.why === 'combat', T);
  await gameWait(page, 2);
  T = await track(page);
  ok(`${tag}: ... and holds it (no battle theme for a normal foe)`, T.track === 'town_elaia_combat', T);
  await dropFoe(page);
  T = await waitTrack(page, 'town_elaia', 25);
  ok(`${tag}: after the grace the town's theme comes back`, T.track === 'town_elaia', T);
  await foe(page, true);
  const bs = await page.evaluate(async () => { const A = await import('./js/audio.js'); return A.battleSong([window.__foe], __g.player.pos, __g.time); });
  T = await waitTrack(page, bs, 15);
  ok(`${tag}: an elite boar brings its full battle theme (b_boar)`, bs === 'b_boar' && T.track === 'b_boar' && T.cur === 'b_boar' && T.why === 'boss', { bs, ...T });
  await dropFoe(page);
  await waitTrack(page, 'town_elaia', 25);
}

async function athens(page, tag) {
  const S = await page.evaluate(() => { const S = __g.poiTowns.find((s) => s.id === 'athenai'); return { cx: S.cx, cz: S.cz, rr: S.vR ?? S.r * .85, r: S.r }; });
  await goTo(page, S.cx + 1.5, S.cz + 1.5);
  let T = await waitTrack(page, 'town_market', 25);
  ok(`${tag}: in Athens town_market plays`, T.track === 'town_market' && T.inTown === 'athenai', T);
  // the loops main asks for: record them, and count the chatter
  await page.evaluate(() => {
    const A = __g.audio; window.__lp = {}; window.__chat = 0;
    if (!A._sl0) { A._sl0 = A.setLoop; A.setLoop = function (n, v) { window.__lp[n] = v; return A._sl0.call(this, n, v); }; }
    if (!A._sp0) { A._sp0 = A.sfxPlay; A.sfxPlay = function (n, o) { if (n === 'chat') window.__chat++; return A._sp0.call(this, n, o); }; }
  });
  const at = async (zoom) => { await page.evaluate((z) => { __g.cam.zoom = z; }, zoom); await gameWait(page, 1.2); return page.evaluate(() => ({ lvl: __g.sound.crowdLvl, loop: window.__lp.crowd, wind: window.__lp.wind, chat: window.__chat, inTown: __g.inTown })); };
  const near = await at(.6), far = await at(.87);
  const L = await page.evaluate(() => { const L = __g.audio.loops.crowd; return L && { target: L.target, srcs: L.keep.filter((n) => n.buffer && n.loop).length, buf: n0(L), len: __g.audio.crowdBuf?.duration }; function n0(L) { const s = L.keep.find((n) => n.buffer && n.loop); return s ? +(s.loopEnd - s.loopStart).toFixed(2) : null; } });
  ok(`${tag}: Athens' square: the crowd is the recording, one looping source of 23 s`, L && L.srcs === 1 && Math.abs(L.buf - 23) < .01 && L.target > 0, L);
  ok(`${tag}: at the heart, zoomed in, the crowd is loud (.15+)`, near.lvl > .15 && Math.abs(near.loop - near.lvl) < 1e-6, near);
  ok(`${tag}: zooming out takes it to a third`, Math.abs(far.lvl / near.lvl - .33) < .02, { near: near.lvl, far: far.lvl });
  await page.evaluate(() => { __g.ui.talking = true; }); const talk = await at(.6); await page.evaluate(() => { __g.ui.talking = false; });
  ok(`${tag}: while someone speaks to V the crowd steps back to half`, Math.abs(talk.lvl / near.lvl - .5) < .02, { talk: talk.lvl, near: near.lvl });
  await page.evaluate(() => { window.__chat = 0; }); await gameWait(page, 4); const chat = await page.evaluate(() => window.__chat);
  ok(`${tag}: no per-villager chatter murmur with the recording`, chat === 0, { chat });
  await goTo(page, S.cx + S.rr * .8, S.cz); const edge = await at(.6);
  ok(`${tag}: toward the town's edge the crowd is softer`, edge.inTown === 'athenai' && edge.lvl < near.lvl * .6 && edge.lvl > 0, { edge: edge.lvl, near: near.lvl });
  await goTo(page, S.cx + 1.5, S.cz + 1.5); const s33 = await at(.6);
  // our own score: the wind there, the chatter back, the city's own theme
  await page.evaluate(async () => { (await import('./js/audiodata.js')).setMusicSet('r33'); window.__chat = 0; });
  const r33 = await at(.6); T = await waitTrack(page, 'tw_athenai', 20); await gameWait(page, 3); const chat2 = await page.evaluate(() => window.__chat);
  ok(`${tag}: the wind in town is .45 of our own score's`, r33.wind > 0 && Math.abs(s33.wind / r33.wind - .45) < .02, { s33: s33.wind, r33: r33.wind });
  ok(`${tag}: MUSIC_SET 'r33': our own tw_athenai and our crowd bed again`, T.track === 'tw_athenai' && r33.loop > .3, { ...T, crowd: r33.loop });
  // the chatter itself, both ways, from a pair talking beside her (a stand-in villager: few stand chatting at any moment)
  const ch = await page.evaluate(async () => {
    const g = __g, AD = await import('./js/audiodata.js'), p = g.player.pos, id = '__test_talker', S = g.sound;
    g.villagers.set(id, { id, mode: 'chat', hidden: false, anim: { talk: true }, pos: { x: p.x + 2, y: p.y, z: p.z + 1 } });
    const n = (set) => { AD.setMusicSet(set); S.chatT.delete(id); window.__chat = 0; S.chatter(); return window.__chat; };
    const r = { r33: n('r33'), s33: n('songs33') }; AD.setMusicSet('r33'); g.villagers.delete(id); return r;
  });
  ok(`${tag}: the per-villager chatter: one murmur with 'r33', none with 'songs33'`, ch.r33 === 1 && ch.s33 === 0, { ...ch, natural: chat2 });
  await page.evaluate(async () => { (await import('./js/audiodata.js')).setMusicSet('songs33'); __g.cam.zoom = .87; });
  T = await waitTrack(page, 'town_market', 20);
  ok(`${tag}: back to 'songs33': town_market again`, T.track === 'town_market', T);
}

async function landmark(page, tag) {
  const P = await page.evaluate(async () => { const T = await import('./js/terrain.js'); const q = T.PLACES.temple; return { x: q.x, z: q.z }; });
  await goTo(page, P.x + 3, P.z + 3);
  const T = await waitTrack(page, 'lm_temple', 25);
  ok(`${tag}: on the Temple of Athena's ground lm_temple plays`, T.track === 'lm_temple' && !T.inTown, T);
}

async function realms(page, tag) {
  // a cave: the nearest one, entered as its door would
  await page.evaluate(async () => { const g = __g, p = g.player.pos, c = [...g.caves].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; c.level = c.level || g.hero.level; await g.interiors.enterCave(c); });
  let T = await waitTrack(page, 'rl_cave', 20);
  ok(`${tag}: a cave plays rl_cave`, T.track === 'rl_cave' && /cave/.test(T.realm || ''), T);
  await page.evaluate(async () => { (await import('./js/audiodata.js')).setMusicSet('r33'); });
  T = await waitTrack(page, 'rx_cave', 20);
  ok(`${tag}: ... and with 'r33' our own rx_cave (the old resolution still works)`, T.track === 'rx_cave', T);
  await page.evaluate(async () => { (await import('./js/audiodata.js')).setMusicSet('songs33'); await __g.interiors.leave(); });
  await gameWait(page, 1.5);
  // a town's temple (Athens has one)
  const ok0 = await page.evaluate(async () => {
    const g = __g, i = g.interactables.find((x) => /Enter the temple/.test(x.label?.en || '')); if (!i) return false;
    await g.teleport(i.pos.x, i.pos.z + 2); await i.onUse(); return true;
  });
  T = await waitTrack(page, 'rl_temple', 20);
  ok(`${tag}: a temple plays rl_temple`, ok0 && T.track === 'rl_temple' && /temple/.test(T.realm || ''), T);
  await page.evaluate(async () => { await __g.interiors.leave(); });
  await gameWait(page, 1.5);
}

try {
  if (want('basics') || want('elaia') || want('athens') || want('landmark') || want('realms')) {
    const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&hour=11&lang=en');
    if (want('basics')) await basics(page, 'campaign');
    if (want('elaia')) await elaia(page, 'campaign');
    if (want('athens')) await athens(page, 'campaign');
    if (want('landmark')) await landmark(page, 'campaign');
    if (want('realms')) await realms(page, 'campaign');
    ok('campaign: no page errors, the director never fell back', !errors.length, errors[0]?.slice(0, 300));
    await ctx.close();
  }
  if (want('online')) {
    const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&hour=11');
    const mode = await page.evaluate(async () => (await import('./js/mode.js')).gameMode());
    ok('online: the page is BETA ONLINE', mode === 'online', mode);
    await elaia(page, 'online');
    await athens(page, 'online');
    ok('online: no page errors, the director never fell back', !errors.length, errors[0]?.slice(0, 300));
    await ctx.close();
  }
} catch (e) { fail++; console.log('FAIL  (crashed) ' + (e.stack || e)); }
await browser.close();
console.log(`AUDIO33B: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
