// v31b (Roy): "every monster needs a being-hit animation, triggered when a blow or a skill takes more than 10% of its life,
// (Roy 30.10: now more than 30%, and then 70% of the time)
// and every monster that is struck needs a sound of its own" (js/hitreact.js).
// Runs the real game in headless Chromium:
//   types  every monster type in the game (ETYPES, the isle's too): a hit of 10% or less never starts the reaction, more than
//          10% does (through Enemy.damage, and exactly at the line through the director); a second big hit inside REACT_GAP is
//          held; the reaction moves the rig and leaves it exactly as it was; the reaction never changes state, wind-up or move;
//          a boss / noStagger kind in its wind-up keeps it through a big hit; each hit plays its family's hit cry, a big one its
//          knock cry (Roy 06.11, deathvoice.js; the Kraken's arm its own per-type sound); every type has its own plan, sound id and a unique sound signature
//   sound  every type's hurt sound rendered offline, small and big: not silent, no NaN, the big one stronger
//   time   the rate limit on the game's own clock (a many-hit skill), and the switch (HITREACT_IN) for both games
//   sheet  a contact sheet of 12 monsters at rest and mid-flinch (/mnt/project-files/serpents-oath/v31b/hitreact-sheet.png)
//   fps    a busy fight (16 monsters, big hits all the time) with the reactions on and off
//   online the same in BETA ONLINE (mode=online)
//   PORT=9361 node tests/hitreact.mjs [types|sound|time|sheet|fps|online ...]   (a static server serving this folder on PORT)
// Prints one line per check and "HITREACT: n passed, m failed"; exits 1 on any failure.
import fs from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9361);
const OUT = process.env.SHOTS || '/mnt/project-files/serpents-oath/v31b';
const CELLS = OUT + '/hitreact';
fs.mkdirSync(CELLS, { recursive: true });
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
async function boot(q, play = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort()); // (no internet in a test)
  const page = await ctx.newPage();
  const errors = [];
  // (known, not ours: three.js's compileAsync poll trips on a material disposed before it compiled ("reading 'isReady'"), which
  //  only the type sweep's spawn-and-dispose of 200 kinds in a row sets off; reproduced on master without hitreact.js. Logged, not counted)
  page.on('pageerror', (e) => { const m = String(e.stack || e); if (!(/reading 'isReady'/.test(m) && /three\.module/.test(m))) errors.push(m); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  if (!/mode=online/.test(q)) q += '&camphit=0'; // (Roy 06.12: the campaign's own hit layer, camphit.js, starts a reaction on smaller blows; these are hitreact.js's own rules)
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  if (!play) { await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 600000 }); return { page, errors, ctx }; }
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(async () => { const I = await import('./js/isle_foes.js'); I.registerIsleFoes(__g); }); // (the isle's foes join ETYPES when its chapter starts)
  return { page, errors, ctx };
}
const raf = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // (a frame drawn since)
const gameWait = async (page, s) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((x) => __g.time >= x, t0 + s, { timeout: 600000, polling: 100 }); };

// ---- every type, one at a time, everything inside the page (no frame runs in between)
async function typeChecks(page, tag) {
  const RR = await page.evaluate(async () => {
    const E = await import('./js/entities.js'), HR = await import('./js/hitreact.js'), A = await import('./js/audio.js');
    const g = __g, p = g.player, H = g.hitReact, out = [];
    g.godmode = true; g.paused = true; // (the game loop stands still: nothing but these calls moves them)
    const calls = []; const sp0 = A.audio.sfxPlay; A.audio.sfxPlay = function (name, o) { if (name === 'mon_hurt') calls.push({ id: o?.p?.id, big: !!o?.big }); else if (/^dv_(hit|knock)_/.test(name)) calls.push({ dv: name, big: name.startsWith('dv_knock_') }); return sp0.call(this, name, o); };
    const snap = (e) => JSON.stringify([e.state, e.t, e.feat?.kind || null, e.feat?.ph || null, e.mabS?.id || null, e.act?.kind || e.act?.id || e.act?.name || null, e.st?.act || null, e.cd]);
    const rootOf = (e) => { const r = e.rig.root; return [r.position.x, r.position.y, r.position.z, r.rotation.x, r.rotation.y, r.rotation.z, r.scale.x, r.scale.y, r.scale.z]; };
    const prep = (e) => { e.hidden = false; e.wardHp = 0; e.wardDown = 9999; e.shellUntil = 0; e.wallUntil = 0; e.marked = 0; e.vuln = 0; e.exposed = 1; e.asleep = false; if (e.type === 'krakenArm') e.mode = 'lie'; }; // (the Kraken's arm can be struck while it lies across the deck)
    const rnd0 = Math.random; Math.random = () => 0; // (Roy 30.10: a big hit flinches 70% of the time; here every big hit does, the odds are checked apart)
    const BIG = HR.BIG_HIT;
    const types = Object.keys(E.ETYPES);
    for (const type of types) {
      const T = E.ETYPES[type], r = { type, plan: HR.planOf(type, T) };
      let e = null;
      try {
        e = g.spawnEnemy(type, p.pos.x + 30, p.pos.z + 30, { level: g.hero.level, spawnFx: false, mgr: { warned: new Set() }, kraken: { drawBar() {} } }); // (a roaming giant's manager, the Kraken's body: what their own spawners hand them)
        if (type === 'krakenArm') { e.base = { x: e.pos.x, z: e.pos.z }; e.yaw = 0; e.sweepA = 0; e.rig.root.visible = true; }
        prep(e);
        const cols = () => e.mats.map(([o]) => o.material?.color?.getHexString?.() || '-').join(' '); r.col0 = cols(); // (its own colours, a tint laid on after Enemy's constructor too: the roaming giants)
        const P = HR.hurtProfile(type, T); r.id = P.id; r.sig = P.sig; r.voice = P.voice; r.body = P.body;
        // 1. through the game's own damage: just under the line (small) then well over it (big)
        calls.length = 0;
        e.hp = e.maxHp; let hp0 = e.hp; e.damage(e.maxHp * (BIG - .1), p.pos, { noLevel: true, magic: true }); r.fracS = (hp0 - e.hp) / e.maxHp; r.reactS = (e._hr?.n || 0) > 0; r.sndS = calls.slice();
        prep(e); calls.length = 0;
        e.hp = e.maxHp; hp0 = e.hp; e.damage(e.maxHp * (BIG + .1), p.pos, { noLevel: true, magic: true }); r.fracB = (hp0 - e.hp) / e.maxHp; r.reactB = (e._hr?.n || 0) === 1 && e._hr.on; r.sndB = calls.slice();
        // 2. the rate limit: a second big hit at once is held
        prep(e); e.hp = e.maxHp; e.damage(e.maxHp * (BIG + .1), p.pos, { noLevel: true, magic: true }); r.held = e._hr.n === 1;
        // 3. the reaction plays out: the rig moves, then is left exactly as the animation had it
        e.hp = e.maxHp; H.pre([e]); const base = rootOf(e); let fl = 0;
        for (let i = 0; i < 40; i++) { H.pre([e]); fl = Math.max(fl, e.flinch || 0, e.st?.flinch || 0); H.post([e], 1 / 60); }
        H.pre([e]); const after = rootOf(e);
        r.peak = +(e._hr.peak || 0).toFixed(3); r.flinch = +fl.toFixed(3); r.done = !e._hr.on;
        r.restored = after.every((v, i) => Math.abs(v - base[i]) < 1e-9);
        // 4. exactly at the line: BIG_HIT is not a big hit, a hair over it is (the director's own rule)
        e.hp = e.maxHp; const line = Math.floor(e.maxHp * BIG); e._hr.at = -99; r.atLine = H.hit(e, line, p.pos, {}); e._hr.at = -99; r.overLine = H.hit(e, line + 1, p.pos, {}); // (blows are whole numbers: Enemy.damage rounds them) r.lineDbg = [e.hp, e.maxHp, e.dead];
        // 5. the reaction never touches what it is doing; a boss / noStagger kind keeps its wind-up through a big blow
        e._hr.at = -99; e._hr.on = false; let s0 = snap(e); H.hit(e, e.maxHp * (BIG + .1), p.pos, {}); r.untouched = snap(e) === s0; H.pre([e]);
        r.boss = !!(T.boss || T.bossScale || T.noStagger);
        if (r.boss) { e.hp = e.maxHp; prep(e); e.state = 'windup'; e.t = .5; e._hr.at = -99; s0 = snap(e); e.damage(e.maxHp * (BIG + .1), p.pos, { noLevel: true, magic: true }); r.bossKept = snap(e) === s0 && e._hr.on; H.pre([e]); }
        // 6. the white hit flash (Enemy.damage) ends and puts back its own materials (entities.js restoreMats, as its update does)
        r.flashed = e.flashT > 0 || e.petT > 0; e.flashT = 0; e.restoreMats(); r.col1 = cols();
      } catch (err) { r.err = String(err.stack || err).slice(0, 300); }
      try { if (e) { H.pre([e]); e.dispose(); g.enemies = g.enemies.filter((x) => x !== e); } } catch (err) { r.err2 = String(err).slice(0, 200); }
      out.push(r);
    }
    A.audio.sfxPlay = sp0; Math.random = rnd0;
    // the odds: 2000 big hits on one monster, each past the gap
    { const e = g.spawnEnemy('wolf', p.pos.x + 30, p.pos.z + 30, { level: g.hero.level, spawnFx: false }); let n = 0; for (let i = 0; i < 2000; i++) { e.hp = e.maxHp; e._hr && (e._hr.at = -99); if (H.hit(e, e.maxHp * (BIG + .1), p.pos, {})) n++; } var odds = n / 2000; H.pre([e]); e.dispose(); g.enemies = g.enemies.filter((x) => x !== e); }
    g.paused = false;
    return { rows: out, odds };
  });
  const R = RR.rows; R.odds = RR.odds;
  ok(`${tag}: all types checked (${R.length})`, R.length >= 195, R.length);
  const bad = (f) => R.filter((r) => !f(r)).map((r) => r.type + (r.err ? ':' + r.err.slice(0, 120) : ''));
  ok(`${tag}: no type throws`, bad((r) => !r.err && !r.err2).length === 0, bad((r) => !r.err && !r.err2).slice(0, 6));
  ok(`${tag}: every type has a body plan`, bad((r) => !!r.plan).length === 0);
  ok(`${tag}: a hit at or under the line never starts the reaction (all types)`, bad((r) => r.fracS > 0 && r.fracS <= .3 && !r.reactS).length === 0, bad((r) => r.fracS > 0 && r.fracS <= .3 && !r.reactS).slice(0, 8));
  ok(`${tag}: a hit over the line starts it (all types)`, bad((r) => r.fracB > .3 && r.reactB).length === 0, bad((r) => r.fracB > .3 && r.reactB).slice(0, 8));
  ok(`${tag}: exactly 30% is not big, just over is (all types)`, bad((r) => r.atLine === false && r.overLine === true).length === 0, R.filter((r) => !(r.atLine === false && r.overLine === true)).slice(0, 4).map((r) => [r.type, r.atLine, r.overLine, r.lineDbg]));
  ok(`${tag}: (Roy 30.10) a big hit starts it about 70% of the time`, R.odds > .65 && R.odds < .75, R.odds);
  ok(`${tag}: a second big hit inside the gap is held (all types)`, bad((r) => r.held).length === 0, bad((r) => r.held).slice(0, 8));
  ok(`${tag}: the reaction visibly moves every rig`, bad((r) => r.peak > .02).length === 0, bad((r) => r.peak > .02).slice(0, 8));
  ok(`${tag}: and drives the animators' own flinch`, bad((r) => r.flinch > .1).length === 0, bad((r) => r.flinch > .1).slice(0, 8));
  ok(`${tag}: it ends inside half a second and leaves the rig exactly as it was`, bad((r) => r.done && r.restored).length === 0, bad((r) => r.done && r.restored).slice(0, 8));
  ok(`${tag}: the reaction never changes state, wind-up or move (all types)`, bad((r) => r.untouched).length === 0, bad((r) => r.untouched).slice(0, 8));
  ok(`${tag}: after the hit flash every type has its own colours back (all types)`, bad((r) => r.col1 === r.col0).length === 0, R.filter((r) => r.col1 !== r.col0).slice(0, 4).map((r) => [r.type, r.col0?.slice(0, 60), r.col1?.slice(0, 60)]));
  { const ta = R.find((r) => r.type === 'giant_talos'), so = R.find((r) => r.type === 'stoneSoldier');
    ok(`${tag}: the Talos, struck, stays bronze (not the stone soldier's grey it is built from)`, !!ta && !!so && ta.flashed && ta.col1 === ta.col0 && ta.col1 !== so.col0, { talos: [ta?.col0?.slice(0, 40), ta?.col1?.slice(0, 40)], stone: so?.col0?.slice(0, 40) }); }
  const bosses = R.filter((r) => r.boss);
  ok(`${tag}: bosses / noStagger kinds keep their wind-up through a big hit and still flinch (${bosses.length})`, bosses.length > 20 && bosses.every((r) => r.bossKept), bosses.filter((r) => !r.bossKept).map((r) => r.type).slice(0, 8));
  // Roy 06.11 (deathvoice.js): the cry is the family's 'hit' (no knockback) or 'knock' (a big hit's flinch knocks it back); the
  // Kraken's arm (its own set, _noVoice) keeps the old per-type sound
  const cry = (s, r, big) => s?.length === 1 && (s[0].dv ? s[0].big === big : s[0].id === r.id && s[0].big === big && r.type === 'krakenArm');
  ok(`${tag}: a small hit plays its family's hit cry`, bad((r) => cry(r.sndS, r, false)).length === 0, bad((r) => cry(r.sndS, r, false)).slice(0, 8));
  ok(`${tag}: a big hit (it flinches back) plays its family's knock cry`, bad((r) => cry(r.sndB, r, true)).length === 0, bad((r) => cry(r.sndB, r, true)).slice(0, 8));
  const ids = new Set(R.map((r) => r.id)), sigs = new Set(R.map((r) => r.sig));
  ok(`${tag}: every type has its own hurt sound id (${ids.size}/${R.length})`, ids.size === R.length);
  ok(`${tag}: and its own sound signature (voice/body/pitch/length) (${sigs.size}/${R.length})`, sigs.size === R.length);
  const plans = {}; for (const r of R) plans[r.plan] = (plans[r.plan] || 0) + 1;
  const voices = new Set(R.map((r) => r.voice)), bodies = new Set(R.map((r) => r.body));
  console.log(`      plans ${JSON.stringify(plans)}; ${voices.size} cries, ${bodies.size} bodies`);
  return R;
}

// ---- every type's hurt sound, rendered offline
async function soundChecks(page) {
  const R = await page.evaluate(async () => {
    const E = await import('./js/entities.js'), HR = await import('./js/hitreact.js'), m = await import('./js/audio.js');
    const out = [], all = Object.entries(E.ETYPES), SLOT = 1.1, sr = 22050;
    // one offline context per 20 types, each sound in its own 1.1 s slot (the engine's live-play limits cleared between calls: tests only)
    for (let c = 0; c < all.length; c += 20) {
      const part = all.slice(c, c + 20), ctx = new OfflineAudioContext(2, Math.ceil(sr * SLOT * part.length * 2), sr), A = new m.AudioEngine(); A.init({ ctx, offline: true });
      part.forEach(([type, T], i) => { const P = HR.hurtProfile(type, T); for (const big of [false, true]) { A.lastSfx = {}; A.active = []; A.grp = {}; A.sfxPlay('mon_hurt', { p: P, big, vol: HR.SND_VOL[big ? 'big' : 'small'], delay: (i * 2 + (big ? 1 : 0)) * SLOT }); } });
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), Rr = buf.getChannelData(1), n = Math.floor(SLOT * sr);
      const seg = (k) => { let pk = 0, sum = 0, nan = false, last = 0; for (let i = 0; i < n; i++) for (const d of [L, Rr]) { const v = d[k * n + i]; if (v !== v) nan = true; const q = Math.abs(v); if (q > pk) pk = q; sum += v * v; } for (let i = 0; i < n; i++) if (Math.abs(L[k * n + i]) > pk * .05) last = i; return { pk, rms: Math.sqrt(sum / (2 * n)), len: last / sr, nan }; }; // (len: to 5% of its peak, the reverb's tail aside)
      part.forEach(([type], i) => out.push({ type, s: seg(i * 2), b: seg(i * 2 + 1) }));
    }
    { // the game's own sounds of a blow, for scale: a sword on flesh, the old family hurt voice
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * SLOT * 2), sr), A = new m.AudioEngine(); A.init({ ctx, offline: true });
      A.sfxPlay('hit_blade', { mat: 'flesh', vol: 1.4 }); A.lastSfx = {}; A.active = []; A.grp = {}; A.sfxPlay('mon_voice', { voice: 'growl', f0: 190, w: 1, kind: 'hurt', vol: .75, delay: SLOT });
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), Rr = buf.getChannelData(1), n = Math.floor(SLOT * sr);
      const rms = (k) => { let sum = 0; for (let i = 0; i < n; i++) sum += L[k * n + i] ** 2 + Rr[k * n + i] ** 2; return Math.sqrt(sum / (2 * n)); };
      out.ref = { blade: rms(0), voice: rms(1) };
    }
    return { out, ref: out.ref };
  }).then((x) => Object.assign(x.out, { ref: x.ref }));
  const bad = (f) => R.filter((r) => !f(r)).map((r) => r.type);
  ok(`sound: every type's hurt sound renders, small and big (${R.length})`, bad((r) => !r.err && !r.s.nan && !r.b.nan).length === 0, bad((r) => !r.err && !r.s.nan && !r.b.nan).slice(0, 8));
  ok('sound: none is silent', bad((r) => r.s.pk > .01 && r.b.pk > .01).length === 0, bad((r) => r.s.pk > .01 && r.b.pk > .01).slice(0, 8));
  ok('sound: the big hit\'s is stronger than the small one\'s (every type)', bad((r) => r.b.rms > r.s.rms * 1.1).length === 0, bad((r) => r.b.rms > r.s.rms * 1.1).slice(0, 8));
  ok('sound: short (under a second)', bad((r) => r.b.len < 1).length === 0, bad((r) => r.b.len < 1).slice(0, 8));
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], sm = med(R.map((r) => r.s.rms)), bm = med(R.map((r) => r.b.rms));
  console.log(`      rms median: small ${sm.toFixed(4)}, big ${bm.toFixed(4)}; for scale: a sword on flesh ${R.ref.blade.toFixed(4)}, the old hurt growl ${R.ref.voice.toFixed(4)}`);
  ok('sound: a small hit\'s cry sits well under the weapon\'s own impact, a big one about as loud as it (median)', sm < R.ref.blade * .6 && bm > R.ref.blade * .7 && bm < R.ref.blade * 1.4, { sm: sm / R.ref.blade, bm: bm / R.ref.blade });
  const pk = R.map((r) => r.b.pk).sort((a, b) => a - b);
  console.log(`      peaks (big): min ${pk[0].toFixed(3)} median ${pk[pk.length >> 1].toFixed(3)} max ${pk.at(-1).toFixed(3)}`);
}

// ---- on the game's clock: a many-hit skill (8 big ticks in 1.2 s) makes at most three reactions; the switch
async function timeChecks(page, tag) {
  const r = await page.evaluate(async () => {
    const g = __g, p = g.player; g.godmode = true;
    const e = g.spawnEnemy('lion', p.pos.x + 5, p.pos.z + 3, { level: g.hero.level, spawnFx: false });
    const ticks = []; const t0 = g.time;
    for (let i = 0; i < 8; i++) { e.hp = e.maxHp; const r0 = Math.random; Math.random = () => 0; e.damage(e.maxHp * .4, p.pos, { noLevel: true, magic: true, tick: true, skill: true }); Math.random = r0; ticks.push(+(g.time - t0).toFixed(2)); const t1 = g.time; while (g.time - t1 < .15) await new Promise((r) => setTimeout(r, 20)); }
    const n = e._hr.n; e.dispose(); g.enemies = g.enemies.filter((x) => x !== e);
    const HR = await import('./js/hitreact.js');
    return { n, span: +(g.time - t0).toFixed(2), on: g.hitReact.on, mode: g.hitReact.mode, sw: HR.HITREACT_IN, camp: HR.hitReactOn('campaign'), onl: HR.hitReactOn('online') };
  });
  const most = Math.ceil(r.span / .6) + 1;
  ok(`${tag}: 8 big ticks over ${r.span}s of game time make ${r.n} reactions (no jitter: at most one per 0.6s)`, r.n >= 2 && r.n <= most, r);
  ok(`${tag}: the switch is one table, both games on`, r.on === true && r.camp && r.onl, r.sw);
  return r;
}

// ---- the contact sheet: 12 monsters, at rest and mid-flinch (side-on, struck from the front)
const SHEET = ['boar', 'wolf', 'centaur', 'harpy', 'skeleton', 'maenad', 'serpent', 'scorpion', 'stoneSoldier', 'caveOoze', 'frostShade', 'brambleLash'];
async function sheet(page) {
  await page.evaluate(() => { const g = __g; g.godmode = true; g.playerVeiled = true; for (const e of g.enemies) { e.dispose(); } g.enemies = []; g.paused = true; document.querySelector('#ui')?.style.setProperty('visibility', 'hidden'); });
  const cells = [];
  for (const type of SHEET) {
    const box = await page.evaluate(async (type) => {
      const g = __g, p = g.player, THREE = await import('./js/three.module.min.js');
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      const x = p.pos.x, z = p.pos.z; // (where she stands, she hidden: on dry ground, inside the sun's shadow map)
      const e = g.spawnEnemy(type, x, z, { level: g.hero.level, spawnFx: false }); window.__e = e;
      e.facing = 0; e.state = 'idle'; e.home.copy(e.pos);
      for (let i = 0; i < 30; i++) { g.hitReact.pre([e]); e.update(1 / 60); e.facing = 0; e.sync(); g.hitReact.post([e], 1 / 60); }
      g.cfx?.clear(); g.fx.clear?.();
      const h = (e.T.height || 2) * (e.elite ? 1.25 : 1), cam = g.R.camera, d = Math.max(8, h * 3.4), fly = !!e.T.flying, vbox = (o) => { const B = new THREE.Box3(); o.updateMatrixWorld(true); o.traverseVisible((m) => { if (!m.isMesh || !m.geometry) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); B.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }); return B; }, c0 = fly ? vbox(e.rig.root).getCenter(new THREE.Vector3()) : e.rig.body ? e.rig.body.getWorldPosition(new THREE.Vector3()) : new THREE.Box3().setFromObject(e.rig.root).getCenter(new THREE.Vector3()); if (c0.y < e.pos.y + h * .3) c0.y = e.pos.y + h * .45; // (the game camera's near plane is 4 m, its field 30 degrees; aimed at the body's middle: a flyer's body is up in the air)
      // side-on (its right side), a little from in front
      const a = Math.PI / 2 - .35; cam.position.set(c0.x + Math.sin(a) * d, c0.y + h * .1 + .5, c0.z + Math.cos(a) * d); cam.lookAt(c0.x, c0.y, c0.z); cam.updateMatrixWorld();
      e.bar.visible = false; p.rig.root.visible = false; for (const k of ['wpn', 'weapon', 'cape']) if (p.rig[k]) p.rig[k].visible = false;
      const b = fly ? vbox(e.rig.root) : new THREE.Box3().setFromObject(e.rig.root), pts = []; // (a flyer: the box of what is drawn; hidden parts of its rig lie far off)
      for (const X of [b.min.x, b.max.x]) for (const Y of [b.min.y, b.max.y]) for (const Z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(X, Y, Z).project(cam); pts.push([(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]); }
      const x0 = Math.min(...pts.map((q) => q[0])), x1 = Math.max(...pts.map((q) => q[0])), y0 = Math.min(...pts.map((q) => q[1])), y1 = Math.max(...pts.map((q) => q[1]));
      const cv = c0.clone().project(cam), cx = (cv.x + 1) / 2 * innerWidth, cy = (1 - cv.y) / 2 * innerHeight, s = Math.min(700, Math.max(x1 - x0, y1 - y0, 160) * 1.7 + 40); // (centred on the body)
      return { x: Math.max(0, Math.round(cx - s / 2)), y: Math.max(0, Math.round(cy - s / 2)), width: Math.round(s), height: Math.round(s) };
    }, type);
    box.width = Math.min(box.width, 1280 - box.x); box.height = Math.min(box.height, 720 - box.y);
    await raf(page); await raf(page); await page.screenshot({ path: `${CELLS}/${type}-rest.png`, clip: box, timeout: 240000 });
    const st = await page.evaluate(() => {
      const g = __g, e = window.__e, H = g.hitReact, from = { x: e.pos.x, y: e.pos.y, z: e.pos.z + 2.5 }; // struck from in front
      const r0 = Math.random; Math.random = () => 0; e.damage(e.maxHp * .4, from, { noLevel: true, magic: true }); Math.random = r0;
      const dur = e._hr.dur;
      while (e._hr.on && e._hr.t / dur < .3) { H.pre([e]); e.update(1 / 60); e.facing = 0; e.sync(); H.post([e], 1 / 60); g.fx.update(1 / 60); }
      e.restoreMats(); e.flashT = 0; e.bar.visible = false; g.cfx?.clear(); // (the blow's star burst off: it hides the pose; the dust of a stone body stays)
      return { u: +(e._hr.t / dur).toFixed(2), plan: e._hr.plan, peak: +(e._hr.peak || 0).toFixed(3) };
    });
    await raf(page); await raf(page); await page.screenshot({ path: `${CELLS}/${type}-hit.png`, clip: box, timeout: 240000 });
    await page.evaluate(() => { const g = __g, e = window.__e; g.hitReact.pre([e]); e.dispose(); g.enemies = []; });
    cells.push({ type, ...st });
  }
  await page.evaluate(() => { const g = __g; g.paused = false; g.playerVeiled = false; g.player.rig.root.visible = true; document.querySelector('#ui')?.style.removeProperty('visibility'); });
  // the sheet: rest | mid-flinch, four pairs a row
  const sp = await browser.newPage({ viewport: { width: 1660, height: 600 } });
  const img = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const html = `<html><body style="margin:0;background:#1a1612;font:14px sans-serif;color:#efe2c4"><div style="padding:10px 14px;font-size:18px">Hit reactions (v31b): at rest | mid-flinch, struck from the front (u = point in the reaction; brightened 1.35x for viewing)</div>
  <div style="display:grid;grid-template-columns:repeat(4,400px);gap:10px;padding:0 10px 10px">${cells.map((c) => `<div style="background:#2a241c;border-radius:6px;padding:4px"><div style="display:flex;gap:2px"><img src="${img(`${CELLS}/${c.type}-rest.png`)}" style="width:197px;height:197px;object-fit:cover;filter:brightness(1.35)"><img src="${img(`${CELLS}/${c.type}-hit.png`)}" style="width:197px;height:197px;object-fit:cover;filter:brightness(1.35)"></div><div style="padding:3px 4px">${c.type} <span style="color:#b8a888">${c.plan}, u ${c.u}</span></div></div>`).join('')}</div></body></html>`;
  await sp.setContent(html); await sleep(300);
  const h = await sp.evaluate(() => Math.ceil(document.body.lastElementChild.getBoundingClientRect().bottom)); await sp.setViewportSize({ width: 1660, height: h });
  await sp.screenshot({ path: `${OUT}/hitreact-sheet.png` }); await sp.close();
  ok(`sheet: ${cells.length} monsters shot at rest and mid-flinch`, cells.length === 12 && cells.every((c) => c.peak > .02), cells.map((c) => c.type + ':' + c.peak).join(' '));
}

// ---- a busy fight: 16 monsters round her, big and small hits all the time.
// (1) the reactions' own cost per frame, measured against the monsters' own update in the same frames (CPU time inside the page:
//     it holds on a loaded machine, where frame rates do not); (2) the frame rate with the reactions on, off, on (reported)
async function fps(page, tag) {
  const r = await page.evaluate(async () => {
    const g = __g, p = g.player, H = g.hitReact; g.godmode = true;
    for (const e of g.enemies) e.dispose(); g.enemies = [];
    const kinds = ['boar', 'wolf', 'skeleton', 'harpy', 'serpent', 'scorpion', 'stoneSoldier', 'satyr', 'lion', 'maenad', 'caveOoze', 'frostShade', 'marshCroc', 'templeGoose', 'brambleLash', 'centaur'];
    const foes = kinds.map((k, i) => { const a = i / kinds.length * Math.PI * 2; return g.spawnEnemy(k, p.pos.x + Math.sin(a) * 5, p.pos.z + Math.cos(a) * 5, { level: g.hero.level, spawnFx: false }); });
    // (1) the worst case: all 16 held mid-reaction; the layer's own cost timed over many passes in one stretch (a single frame's
    //     slice is below the page clock's 0.1 ms grain), against the monsters' own update timed the same way
    const was = g.paused; g.paused = true;
    for (let f = 0; f < 120; f++) { H.pre(foes); for (const e of foes) e.update(1 / 60); H.post(foes, 1 / 60); } // (past their rising; warm)
    { const r0 = Math.random; Math.random = () => 0; for (const e of foes) { e.hp = e.maxHp; e._hr && (e._hr.at = -99); H.hit(e, e.maxHp * .4, p.pos, {}); } Math.random = r0; } // (all 16 react: the 70% odds off for the cost check)
    H.freeze = .3; const N = 3000, M = 150;
    let t0 = performance.now(); for (let f = 0; f < N; f++) { H.pre(foes); H.post(foes, 1 / 60); } const tR = (performance.now() - t0) / N * 300;
    t0 = performance.now(); for (let f = 0; f < M; f++) for (const e of foes) e.update(1 / 60); const tU = (performance.now() - t0) / M * 300;
    const active = foes.filter((e) => e._hr?.on).length;
    H.freeze = null; H.pre(foes); g.paused = was;
    for (const e of foes) if (e._hr) { e._hr.on = false; e._hr.at = -99; } // (the clock barely moved while paused: start the fight fresh)
    const cost = { reactMs: +(tR / 300).toFixed(4), updateMs: +(tU / 300).toFixed(3), share: +(tR / tU * 100).toFixed(2), active };
    // (2) frames, on / off / on, while the hits come
    const run = async (on, ms) => {
      H.on = on; const r0 = H.stats.reacts;
      let frames = 0, worst = 0, last = performance.now(); const t0 = last; let hitT = 0;
      await new Promise((res) => { const step = (now) => { frames++; worst = Math.max(worst, now - last); last = now;
        if (now - hitT > 120) { hitT = now; for (let j = 0; j < 3; j++) { const e = foes[(Math.random() * foes.length) | 0]; if (e.dead) continue; if (e.hp < e.maxHp * .5) e.hp = e.maxHp; e.damage(e.maxHp * (Math.random() < .6 ? .35 : .04), p.pos, { noLevel: true, magic: true }); } }
        if (now - t0 < ms) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
      return { fps: +(frames / (performance.now() - t0) * 1000).toFixed(1), frames, worst: Math.round(worst), reacts: H.stats.reacts - r0 };
    };
    await run(true, 3000); // (warm-up: every model's shaders)
    const on1 = await run(true, 10000), off = await run(false, 10000), on2 = await run(true, 10000);
    H.on = true; H.pre(foes); for (const e of foes) e.dispose(); g.enemies = [];
    return { cost, on1, off, on2 };
  });
  console.log(`      ${tag} busy fight, 16 foes: the reactions cost ${r.cost.reactMs} ms a frame with all 16 reacting at once (${r.cost.share}% of the monsters' own update, ${r.cost.updateMs} ms); frames (swiftshader, shared machine): on ${r.on1.fps} / off ${r.off.fps} / on ${r.on2.fps} fps, worst frame ${r.on1.worst} / ${r.off.worst} / ${r.on2.worst} ms`);
  ok(`${tag}: busy fight: reactions played while it ran`, r.on1.reacts + r.on2.reacts > 0, r);
  // (the share, not the milliseconds: on a starved shared machine both run many times slower than on a player's; the ratio holds)
  ok(`${tag}: busy fight: 16 reactions at once cost under 5% of the monsters' own update`, r.cost.active === 16 && r.cost.share < 5, r.cost);
  return r;
}

try {
  if (want('types') || want('sound') || want('time') || want('sheet') || want('fps')) {
    const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en');
    if (want('types')) await typeChecks(page, 'campaign');
    if (want('sound')) await soundChecks(page);
    if (want('time')) await timeChecks(page, 'campaign');
    if (want('sheet')) await sheet(page);
    if (want('fps')) await fps(page, 'campaign');
    ok('campaign: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
  if (want('online')) {
    // (online play needs a signed-in session against the backend, which this test has none of: the BETA ONLINE page itself, its
    //  mode, the switch as that page reads it, and the director made there deciding a 25% and a 40% hit on a monster)
    const { page, errors, ctx } = await boot('mode=online&nohow=1&lang=en', false);
    const R = await page.evaluate(async () => {
      const M = await import('./js/mode.js'), HR = await import('./js/hitreact.js');
      const g = { time: 10 }, H = new HR.HitReact(g), e = { type: 'boar', T: { height: 1.2 }, maxHp: 1000, hp: 1000, pos: { x: 0, y: 0, z: 0 }, facing: 0 };
      const r0 = Math.random; Math.random = () => 0; // (the 70% odds: every big hit reacts here)
      e.hp = 1000; e.hp -= 250; const s = H.hit(e, 250, { x: 0, z: 2 }, {}); e.hp = 1000; e.hp -= 400; const b = H.hit(e, 400, { x: 0, z: 2 }, {});
      g.time += .2; e.hp = 1000; e.hp -= 400; const held = H.hit(e, 400, { x: 0, z: 2 }, {}); g.time += .7; e.hp = 1000; e.hp -= 400; const again = H.hit(e, 400, { x: 0, z: 2 }, {}); Math.random = r0;
      return { mode: M.gameMode(), on: HR.hitReactOn(), hmode: H.mode, hon: H.on, s, b, held, again, snd: H.lastSound };
    });
    ok('online: the page is BETA ONLINE and the switch is on there', R.mode === 'online' && R.on === true && R.hmode === 'online' && R.hon === true, R);
    ok('online: a 25% hit does not react, a 40% hit does, one 0.2s later is held, one 0.9s later reacts', R.s === false && R.b === true && R.held === false && R.again === true, R);
    ok('online: the hit plays the type\'s own hurt sound', R.snd?.id === 'hurt.boar' && R.snd.big === true, R.snd);
    ok('online: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }
} catch (e) { fail++; console.log('FAIL  (crashed) ' + (e.stack || e)); }
await browser.close();
console.log(`HITREACT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
