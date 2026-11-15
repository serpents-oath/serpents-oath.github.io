// perfmd166 (Roy 14.11: "What about doing another optimisation for the whole game? Please take this MD and implement it";
// the MD's 3.1 / 3.3 / section 4): the OWNER BENCHMARK. Ctrl+Shift+F9 in play, standing where the game is slow, runs it once:
//   1. the environment: GPU (WEBGL_debug_renderer_info), WebGL2, antialias, the canvas's CSS size, the drawing buffer, the
//      device pixel ratio, the renderer's pixel ratio, every target the main view draws into (view target + MSAA, post pass,
//      the sun's shadow map), the refresh rate (the launcher's screen or measured), V-Sync, the frame cap, quality, place
//   2. a baseline: frame time median / P95 / P99, average FPS, 1% low (= 1000 / the P99 frame time), frames over 33 / 50 ms,
//      main-thread CPU (update / render submit), GPU time (EXT_disjoint_timer_query_webgl2 through perfhud.js; NOT MEASURED
//      without it), draw calls and triangles per frame
//   3. the isolation matrix of the MD's section 4, each test a few seconds at the same spot, a baseline A after every test
//      (A/B/A): render scale .75 / .5 (H), the sun's shadow pass skipped (E), shadow map halved (N), post pass off (F1),
//      MSAA off (F2), see-through effects and particles hidden (G), poses held (C), HUD and minimap writes off (L), a minimal
//      scene through the same renderer and loop (I); in the campaign only: the world held still while it is drawn (B = J)
//      and monsters' thinking off (D); last, the far land and grass at the auto governor's floor (K)
//   4. everything put back exactly as it was, and one compact text: shown in a box to select, Copy and Save (a .txt file)
//   5. SPLIT (coordinator 14.11, after Roy's first run: CPU-bound at 60 Hz, 9 ms of it render submit): during the baseline
//      only, where a frame's main-thread time goes: the main loop's phases (main.js marks them while BENCH.sec is set) and,
//      inside render, the rig batching hooks, three's scene matrix walk, the sun's shadow pass and the rest (three's scene
//      walk, culling, sorting, draw calls, the post pass); the audio sequencer's timer apart (it runs outside the frame)
// Visual-only: online it never stops the shared world (B and D are skipped there); nothing it does is sent anywhere.
// Does nothing until the chord is pressed (one key listener). Esc stops it early (everything is put back the same way).
import * as THREE from './three.module.min.js';
import { GFX, HIRES, SHADOW_EVERY, LOOK, renderHooks } from './render.js';
import { ANIM_HOLD } from './models.js';
import { TAP, perfArm, perfEnv, perfHz } from './perfhud.js';
import { LANG } from './i18n.js';
import { pref } from './prefs.js';
import { isOnline } from './mode.js';
import { BUILD_ROUND, BUILD_VERSION } from './update.js';
import { STILL } from './stillgroups.js';
import { POOL } from './shadowmerge.js';

// main.js reads noUi (test L): the HUD's and the minimap's writes are skipped while it is set
// sec (the split, BASE only): main.js calls begin() at a frame's start and mark(label) after each phase; null = nothing timed
export const BENCH = { noUi: false, running: false, last: '', sec: null, t: 0, n: 0, census: null,
  begin(t) { this.t = t; this.n++; }, mark(l) { const t = performance.now(), S = this.sec; S[l] = (S[l] || 0) + t - this.t; this.t = t; } };
// the render internals and the audio timer, timed by wrapping them on their own objects while the split runs; put back after
export function splitOn(g) { // (exported: tools and tests time the same way)
  const R = g.R, ren = R.renderer, sm = ren.shadowMap, scene = g.scene, S = BENCH.sec, undo = [];
  const add = (l, ms) => { S[l] = (S[l] || 0) + ms; };
  const wrap = (o, k, l) => { if (!o || typeof o[k] !== 'function') return; const own = Object.prototype.hasOwnProperty.call(o, k), f = o[k];
    o[k] = function (...a) { const t0 = performance.now(); try { return f.apply(this, a); } finally { add(l, performance.now() - t0); } };
    undo.push(() => { if (own) o[k] = f; else delete o[k]; }); };
  wrap(scene, 'updateMatrixWorld', '~three matrices'); wrap(sm, 'render', '~shadow pass'); wrap(g.audio, 'tick', '(audio timer)');
  let t0 = 0; const a = () => { t0 = performance.now(); }, b = () => add('~rig/fx pre-hooks', performance.now() - t0), c = () => { t0 = performance.now(); }, d = () => add('~post hooks', performance.now() - t0);
  renderHooks.pre.unshift(a); renderHooks.pre.push(b); renderHooks.post.unshift(c); renderHooks.post.push(d);
  undo.push(() => { for (const [L, f] of [[renderHooks.pre, a], [renderHooks.pre, b], [renderHooks.post, c], [renderHooks.post, d]]) { const i = L.indexOf(f); if (i >= 0) L.splice(i, 1); } });
  return () => { for (const u of undo.reverse()) u(); };
}

const X = (he, en, es) => ({ he, en, es });
const tr = (o) => o[LANG] ?? o.en;
const TXT = {
  title: X('בדיקת ביצועים', 'Performance test', 'Prueba de rendimiento'),
  run: X('נא לא לגעת במשחק · Esc לעצירה', "Please don't touch anything · Esc stops", 'No toques nada · Esc para detener'),
  done: X('הסתיים. יש לשלוח את הטקסט הזה', 'Done. Please send this text', 'Listo. Envía este texto'),
  stopped: X('נעצר', 'Stopped', 'Detenido'),
  copy: X('העתקה', 'Copy', 'Copiar'), copied: X('הועתק', 'Copied', 'Copiado'),
  save: X('שמירה לקובץ', 'Save file', 'Guardar archivo'), close: X('סגירה', 'Close', 'Cerrar'),
};

// ---------------------------------------------------------------- the frames of one segment
const seg = () => ({ ft: [], cpu: [], rnd: [], calls: [], tris: [], gpu: [], disj: 0 });
let cur = null;
const tapOn = () => { TAP.f = (ft, cpu, rnd, calls, tris) => { if (cur) { cur.ft.push(ft); cur.cpu.push(cpu); cur.rnd.push(rnd); cur.calls.push(calls); cur.tris.push(tris); } }; TAP.g = (ms) => { if (cur) cur.gpu.push(ms); }; TAP.d = () => { if (cur) cur.disj++; }; };
const tapOff = () => { TAP.f = TAP.g = TAP.d = null; cur = null; };
const q = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
export function stats(S) {
  const n = S.ft.length, sum = S.ft.reduce((x, y) => x + y, 0);
  return { n, med: q(S.ft, .5), p95: q(S.ft, .95), p99: q(S.ft, .99), fps: n ? 1000 * n / sum : NaN, low1: 1000 / q(S.ft, .99),
    o33: S.ft.filter((x) => x > 33.3).length, o50: S.ft.filter((x) => x > 50).length, cpu: q(S.cpu, .5), rnd: q(S.rnd, .5),
    gpu: S.gpu.length ? q(S.gpu, .5) : null, gn: S.gpu.length, disj: S.disj, calls: Math.round(avg(S.calls)), tris: Math.round(avg(S.tris)) };
}

// ---------------------------------------------------------------- the environment (MD 3.1)
function env(g) {
  const R = g.R, ren = R.renderer, gl = ren.getContext(), attrs = gl.getContextAttributes?.() || {}, cv = ren.domElement, db = new THREE.Vector2();
  ren.getDrawingBufferSize(db);
  const E = perfEnv(), sh = [];
  g.scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow && o.visible) sh.push(`${o.type.replace('Light', '')} ${o.shadow.mapSize.x}x${o.shadow.mapSize.y}${o.isPointLight ? 'x6' : ''}`); });
  const W = (typeof WebGL2RenderingContext !== 'undefined') && gl instanceof WebGL2RenderingContext;
  const ua = navigator.userAgent, os = navigator.userAgentData?.platform || (/Windows NT [\d.]+/.exec(ua) || /Mac OS X [\d_]+/.exec(ua) || /Linux|Android [\d.]+/.exec(ua) || [navigator.platform])[0];
  return {
    gpu: E.gpuName?.raw || '?', webgl2: W, antialias: !!attrs.antialias, preserve: !!attrs.preserveDrawingBuffer, cssW: cv.clientWidth, cssH: cv.clientHeight, canvasW: cv.width, canvasH: cv.height,
    dbW: db.x, dbH: db.y, dpr: window.devicePixelRatio || 1, rpr: ren.getPixelRatio(), viewW: R.w, viewH: R.h, samples: R.samples || 0, screen: R.screen ? R.screen.join('x') : '?',
    shadows: sh.length ? sh.join(', ') : 'none', shadowEvery: SHADOW_EVERY, shadowType: ren.shadowMap.type === THREE.BasicShadowMap ? 'basic' : ren.shadowMap.type === THREE.PCFShadowMap ? 'pcf' : String(ren.shadowMap.type),
    hz: E.hz, hzSrc: E.src, measHz: E.measHz, vsync: E.vsync, vsyncW: E.vsyncW, cap: pref('fpsCap') || 0, gpuTimer: E.gpuOk,
    full: document.fullscreenElement || document.webkitFullscreenElement ? 'fullscreen' : screen.width === window.innerWidth && screen.height === window.innerHeight ? 'window = screen size' : 'windowed', win: `${window.innerWidth}x${window.innerHeight}`, scr: `${screen.width}x${screen.height}`,
    gfx: GFX.setting === 'auto' ? `auto/${GFX.tier} ${Math.round((GFX.load ?? 1) * 100)}%` : GFX.setting, hires: HIRES.on && GFX.tier !== 'low', look: LOOK.px ? `px${LOOK.px}` : 'old',
    browser: (ua.match(/(Electron|Chrome|Firefox|Version)\/[\d.]+/g) || []).join(' '), os, cores: navigator.hardwareConcurrency || '?', mem: navigator.deviceMemory || '?',
    launcher: globalThis.soShell?.version || '', mode: isOnline() ? 'online' : 'campaign', programs: ren.info.programs?.length ?? 0, geo: ren.info.memory.geometries, tex: ren.info.memory.textures,
  };
}

// ---------------------------------------------------------------- one frame's draws by owner, and the scene graph three walks
// (the coordinator 14.11: Roy's field drew 273 a frame; which things they are decides what to merge). One extra frame is drawn
// with the sun's pass in it; every hook is put back after.
const DRAWN = (o) => o.isMesh || o.isSprite || o.isPoints || o.isLine;
export function census(g, players = []) { // (players: the other online players' rig roots, perfbench reads them from the online layer)
  const R = g.R, sm = R.renderer.shadowMap, scene = g.scene, all = [], rows = [];
  let nodes = 0, walked = 0; const vis = (o, h) => { nodes++; const hh = h || !o.visible; if (!hh) walked++; for (const c of o.children) vis(c, hh); }; vis(scene, false);
  scene.traverse((o) => { if (DRAWN(o)) all.push(o); });
  const own = (o) => Object.prototype.hasOwnProperty.call(o, 'onBeforeRender') ? o.onBeforeRender : undefined, ownS = (o) => Object.prototype.hasOwnProperty.call(o, 'onBeforeShadow') ? o.onBeforeShadow : undefined;
  const saved = all.map((o) => [o, own(o), ownS(o), o.onBeforeRender, o.onBeforeShadow]);
  for (const [o, , , br, bs] of saved) { o.onBeforeRender = function (...a) { rows.push([0, this]); return br.apply(this, a); }; o.onBeforeShadow = function (...a) { rows.push([1, this]); return bs.apply(this, a); }; }
  const au = sm.autoUpdate, nu = sm.needsUpdate; sm.autoUpdate = true;
  try { R.render(scene); } finally { sm.autoUpdate = au; sm.needsUpdate = nu; for (const [o, a, b] of saved) { if (a === undefined) delete o.onBeforeRender; else o.onBeforeRender = a; if (b === undefined) delete o.onBeforeShadow; else o.onBeforeShadow = b; } }
  const roots = new Map(), alive = { monsters: 0, animals: 0, players: 0, npcs: 0 };
  for (const e of g.enemies || []) if (e.rig?.root && !e.dead) { roots.set(e.rig.root, 'monsters'); alive.monsters++; }
  for (const c of g.critters || []) if (c.rig?.root && !c.dead) { roots.set(c.rig.root, 'animals'); alive.animals++; }
  for (const r of players) if (r) { roots.set(r, 'players'); alive.players++; }
  for (const n of Object.values(g.npcs || {})) if (n?.rig?.root && n.rig.root.parent) { roots.set(n.rig.root, 'npcs'); alive.npcs++; }
  if (g.player?.rig?.root) roots.set(g.player.rig.root, 'hero');
  const key = (o) => { if (o.userData?.fx) return 'effects'; for (let p = o; p; p = p.parent) { if (roots.has(p)) return roots.get(p); if (p.userData?.rb && p.parent === scene) return 'other rigs (people)'; if (p.parent === scene || !p.parent) return (p.name || (p.isGroup ? 'group' : p.type)).replace(/_\d+$/, '').slice(0, 24); } return '?'; };
  const by = new Map(); let v = 0, sh = 0;
  const seen = new Set(), inView = { monsters: 0, animals: 0, players: 0, npcs: 0 };
  for (const [s, o] of rows) { if (s) sh++; else v++; const k = key(o), r = by.get(k) || by.set(k, [0, 0]).get(k); r[s]++;
    if (!s) for (let p = o; p; p = p.parent) { const l = roots.get(p); if (l) { if (l in inView && !seen.has(p)) { seen.add(p); inView[l]++; } break; } } }
  return { view: v, shadow: sh, nodes, walked, drawables: all.length, alive, inView, by: [...by].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]) };
}

// ---------------------------------------------------------------- the tests (each: on() then off(), off() puts back exactly what on() changed)
function makeTests(g) {
  const R = g.R, ren = R.renderer, sm = ren.shadowMap, online = isOnline(), T = [];
  const resize = () => R.resize();
  const scaled = (k) => { let s0; return { settle: 1500, on() { s0 = R.benchScale; R.benchScale = (s0 || 1) * k; resize(); }, off() { if (s0 === undefined) delete R.benchScale; else R.benchScale = s0; resize(); } }; };
  T.push({ id: 'H75', what: 'render scale 0.75 (view+post)', ...scaled(.75) });
  T.push({ id: 'H50', what: 'render scale 0.50 (view+post)', ...scaled(.5) });
  { let au; T.push({ id: 'E', what: 'sun shadow pass skipped (map kept)', on() { au = sm.autoUpdate; sm.autoUpdate = false; R.benchNoShadow = true; }, off() { delete R.benchNoShadow; sm.autoUpdate = au; sm.needsUpdate = true; } }); }
  { let L = []; T.push({ id: 'N', what: 'shadow maps half size', settle: 1200, on() { L = []; g.scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow) L.push([o, o.shadow.mapSize.x, o.shadow.mapSize.y]); }); for (const [o, x, y] of L) { o.shadow.mapSize.set(Math.max(64, x >> 1), Math.max(64, y >> 1)); o.shadow.map?.dispose(); o.shadow.map = null; } },
    off() { for (const [o, x, y] of L) { o.shadow.mapSize.set(x, y); o.shadow.map?.dispose(); o.shadow.map = null; } L = []; } }); }
  { let copy = null, m0 = null; T.push({ id: 'F1', what: 'post pass replaced by a plain copy', settle: 1000, on() {
    copy = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.); }', uniforms: { t: { value: R.rt.texture } }, depthTest: false, depthWrite: false });
    m0 = R.quad.material; R.quad.material = copy; }, off() { R.quad.material = m0; copy.dispose(); copy = null; } }); }
  if (R.samples) T.push({ id: 'F2', what: `MSAA ${R.samples}x off`, settle: 1500, on() { R.benchSamples = 0; resize(); }, off() { delete R.benchSamples; resize(); } });
  { let M = null; T.push({ id: 'G', what: 'see-through effects/particles hidden', on() {
    M = new Map(); g.scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m && (m.transparent || o.isPoints || o.isSprite) && !M.has(m)) M.set(m, m.visible); });
    for (const m of M.keys()) m.visible = false; }, off() { for (const [m, v] of M) m.visible = v; M = null; } }); }
  { let Ts = null; T.push({ id: 'C', what: 'poses held (people+monsters, visual)', on() {
    ANIM_HOLD.on = true; Ts = new Map(); for (const e of g.enemies || []) { const t = e.T; if (t && typeof t.animate === 'function' && !Ts.has(t)) { Ts.set(t, Object.prototype.hasOwnProperty.call(t, 'animate') ? t.animate : undefined); t.animate = () => {}; } } },
    off() { ANIM_HOLD.on = false; for (const [t, f] of Ts) { if (f === undefined) delete t.animate; else t.animate = f; } Ts = null; } }); }
  T.push({ id: 'L', what: 'HUD + minimap writes off', on() { BENCH.noUi = true; }, off() { BENCH.noUi = false; } });
  { let mini = null, r0 = null; T.push({ id: 'I', what: 'minimal scene (floor+light), same renderer', settle: 1000, on() {
    mini = new THREE.Scene(); mini.background = g.scene.background?.isColor ? g.scene.background.clone() : new THREE.Color('#9ccae2');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: '#7a8a55' })); floor.rotation.x = -Math.PI / 2; const p = g.player?.pos; if (p) floor.position.set(p.x, p.y || 0, p.z);
    mini.add(floor, new THREE.HemisphereLight('#ffffff', '#555555', 2));
    r0 = g.R.render; g.R.render = (s) => r0(s === g.scene ? mini : s); },
    off() { g.R.render = r0; mini.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); mini = null; } }); }
  if (!online) {
    { let p0; T.push({ id: 'B', what: 'world held still, still drawn (=J)', on() { p0 = g.paused; g.paused = true; }, off() { g.paused = p0; } }); }
    { let E = null; T.push({ id: 'D', what: 'monsters do not think/move (campaign)', on() { E = []; for (const e of g.enemies || []) { E.push([e, Object.prototype.hasOwnProperty.call(e, 'update') ? e.update : undefined]); e.update = () => {}; } },
      off() { for (const [e, f] of E) { if (f === undefined) delete e.update; else e.update = f; } E = null; } }); }
  }
  // perfmd166 items 2/3 and 7 off one at a time (the row's "CPU vs A" is what each saves on this PC)
  T.push({ id: 'XS', what: 'still groups walked + drawn as before (items 2/3 off)', on() { STILL.bypass = true; }, off() { STILL.bypass = false; } });
  { let p0; T.push({ id: 'XW', what: 'town shadow casters not pooled (item 7 off)', settle: 800, on() { p0 = POOL.on; POOL.on = false; }, off() { POOL.on = p0; } }); }
  { let l0; T.push({ id: 'K', what: 'far land+grass at governor floor (load .5)', settle: 2500, rest: 3000, on() { l0 = GFX.load; GFX.load = .5; }, off() { GFX.load = l0; } }); }
  return T;
}

// ---------------------------------------------------------------- the run
const wait = (ms, done) => new Promise((res) => { const t0 = performance.now(); const f = () => (done(performance.now() - t0 >= ms) ? res() : setTimeout(f, 50)); f(); });
export async function runBench(g, o = {}) {
  if (BENCH.running || !g?.R) return null;
  const K = o.k ?? (+(/[?&]benchk=([\d.]+)/.exec(location.search) || [])[1] || 1); // (tests: shorter segments)
  BENCH.running = true; BENCH.census = null; let stopped = false; const stop = () => stopped;
  const box = panel(); const onKey = (e) => { if (e.code === 'Escape' && BENCH.running) { stopped = true; e.preventDefault(); e.stopPropagation(); } };
  addEventListener('keydown', onKey, true);
  const R = g.R, hold0 = R.benchHold; R.benchHold = true; const load0 = GFX.load;
  const tests = makeTests(g), rows = []; let A0 = null, info = null;
  // (at least 12 frames a segment on a very slow machine, up to four times the time)
  const measure = async (ms, settle = 700) => { await wait(settle * K, (t) => t || stop()); const S = seg(); cur = S; if (BENCH.sec) { for (const k in BENCH.sec) delete BENCH.sec[k]; BENCH.n = 0; } perfArm(Math.max(15000, ms * K * 4 + 10000)); const t0 = performance.now(); await wait(ms * K, (t) => stop() || (t && S.ft.length >= 12) || performance.now() - t0 >= ms * K * 4); cur = null; const st = stats(S); if (BENCH.sec) { st.split = { ...BENCH.sec }; st.splitN = BENCH.n; } return st; };
  tapOn(); perfArm(20000); perfHz(true);
  try {
    status(box, `A 0/${tests.length}`);
    { BENCH.sec = {}; BENCH.n = 0; const off = splitOn(g); try { A0 = await measure(6000, 1500); } finally { off(); BENCH.sec = null; } }
    try { let pl = []; if (isOnline() && g.rtStarted) { try { const L = await import('./online/layer.js'), av = L.startOnlineLayer(g)?.avatars?.avatars; if (av) pl = [...av.values()].filter((a) => a.shown).map((a) => a.rig?.root); } catch { /* no online layer */ } }
      BENCH.census = census(g, pl); } catch (e) { BENCH.census = { err: String(e?.message || e).slice(0, 60) }; }
    info = env(g); // (after the baseline: the refresh rate asked of the launcher / measured meanwhile; nothing is changed yet)
    let prevA = A0;
    for (let i = 0; i < tests.length && !stopped; i++) {
      const t = tests[i]; status(box, `${t.id} ${i + 1}/${tests.length}`);
      let s = null;
      try { t.on(); s = await measure(2500, t.settle ?? 700); } catch (e) { s = { err: String(e?.message || e).slice(0, 60) }; } finally { try { t.off(); } catch (e) { s = { ...s, err: 'restore: ' + String(e?.message || e).slice(0, 50) }; } }
      const a = await measure(2000, t.rest ?? 900);
      rows.push({ t, s, a, prevA }); prevA = a;
    }
  } finally {
    tapOff(); perfHz(false); BENCH.sec = null; R.benchHold = hold0; GFX.load = load0; BENCH.noUi = false; ANIM_HOLD.on = false;
    removeEventListener('keydown', onKey, true); BENCH.running = false;
  }
  const text = report(g, info || env(g), A0, rows, stopped);
  BENCH.last = text; show(box, text, stopped);
  return text;
}

// ---------------------------------------------------------------- the text
const f1 = (x) => (x == null || !Number.isFinite(x) ? '-' : x.toFixed(1));
const pad = (s, n) => String(s).padEnd(n), lp = (s, n) => String(s).padStart(n);
export function report(g, E, A, rows, stopped) {
  const p = g.player?.pos, L = [];
  L.push(`SO PERF BENCH 1 | ${new Date().toISOString().slice(0, 19)}Z | build ${BUILD_ROUND} v${BUILD_VERSION}${E.launcher ? ' | launcher ' + E.launcher : ''} | QUALITY ${String(E.gfx).toUpperCase()} | ${E.mode} | at ${p ? `${Math.round(p.x)},${Math.round(p.z)}` : '?'} hour ${f1(g.world?.sky?.hour)}${stopped ? ' | STOPPED EARLY' : ''}`);
  L.push(`GPU ${E.gpu} | webgl2 ${E.webgl2 ? 'yes' : 'NO'} | ctx antialias ${E.antialias ? 'yes' : 'no'} | ${E.browser} | ${E.os} | cores ${E.cores} mem ${E.mem}GB`);
  L.push(`DISPLAY screen ${E.scr} window ${E.win} ${E.full} | dpr ${E.dpr} | css canvas ${E.cssW}x${E.cssH} | canvas ${E.canvasW}x${E.canvasH} | drawing buffer ${E.dbW}x${E.dbH} | renderer pixelRatio ${E.rpr} | refresh ${E.hz ? Math.round(E.hz) + ' Hz (' + (E.hzSrc === 'screen' ? 'launcher screen' : 'measured') + ')' : 'unknown'}${E.measHz ? ' meas ' + Math.round(E.measHz) : ''} | vsync ${E.vsyncW || (E.vsync ? 'on' : 'OFF')} | cap ${E.cap || 'off'}`); // (vsync169: 'on' Chromium's, 'game N Hz' the game's own cap at the screen's rate in launcher 1.7.7+, 'OFF')
  L.push(`TARGETS view ${E.viewW}x${E.viewH} MSAA ${E.samples || 'none'} +depth tex | post ${E.viewW}x${E.viewH} -> canvas | shadow ${E.shadows} (${E.shadowType}, drawn every ${E.shadowEvery === 1 ? '' : E.shadowEvery + 'nd '}frame) | gfx ${E.gfx} | hires ${E.hires ? 'on' : 'off'} | progs ${E.programs} geo ${E.geo} tex ${E.tex}`);
  const gpuS = (s) => (s.gpu == null ? (E.gpuTimer ? `n/a (${s.gn} samples)` : 'NOT MEASURED (no timer ext)') : `${f1(s.gpu)} ms (n ${s.gn}${s.disj ? ', ' + s.disj + ' disjoint dropped' : ''})`);
  const C = BENCH.census;
  if (C && !C.err) {
    L.push(`DRAWS one frame: view ${C.view} + sun shadow ${C.shadow} (on a shadow frame) | by owner (view/shadow): ${C.by.slice(0, 12).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', ')}`);
    L.push(`NODES scene ${C.nodes}, walked by three (visible chain) ${C.walked}, drawables ${C.drawables}` + (STILL.on ? ` | still groups ${STILL.still} (${STILL.nodes} nodes unwalked, ${STILL.movers} moving parts walked), hidden unseen ${STILL.culled} (${STILL.culledNodes} nodes)` : ' | still groups OFF'));
    L.push(`ACTORS alive / in view: monsters ${C.alive.monsters}/${C.inView.monsters} | animals ${C.alive.animals}/${C.inView.animals} | other players ${C.alive.players}/${C.inView.players} | npcs ${C.alive.npcs}/${C.inView.npcs}`);
  } else if (C?.err) L.push(`DRAWS census failed: ${C.err}`);
  if (A) L.push(`BASE ${A.n} frames: frame ms median ${f1(A.med)} p95 ${f1(A.p95)} p99 ${f1(A.p99)} | fps avg ${f1(A.fps)} 1%low ${f1(A.low1)} | >33ms ${A.o33} >50ms ${A.o50} | CPU main ${f1(A.cpu)} (render submit ${f1(A.rnd)}) | GPU ${gpuS(A)} | draws ${A.calls} tris ${A.tris}`);
  if (A) {
    const ft = A.med, cpu = A.cpu, gpu = A.gpu, per = [60, 75, 90, 100, 120, 144, 165, 240].find((h) => Math.abs(ft - 1000 / h) < .35), hz = E.vsync ? E.hz || per : null; // (refresh unknown: a median on a common refresh period, with V-Sync on, is that refresh)
    const cls = hz && A.fps >= hz * .93 ? 'display-capped' : E.cap && A.fps >= E.cap * .93 ? 'cap-limited' : gpu != null && gpu >= ft * .8 ? 'GPU-limited' : cpu >= ft * .8 ? 'CPU-limited' : gpu != null && gpu < ft * .6 && cpu < ft * .6 ? 'neither near the frame (waits: driver/compositor?)' : gpu == null ? 'undetermined (no GPU timer; see H rows)' : 'CPU+GPU';
    L.push(`VERDICT ${cls} (median frame ${f1(ft)} ms, CPU ${f1(cpu)}, GPU ${gpu == null ? '-' : f1(gpu)})${cls === 'display-capped' ? ` | at the ${Math.round(hz)} Hz cap the frame-time column cannot move: read CPU / rndr / GPU and "CPU vs A"; headroom CPU ${f1(1000 / hz - cpu)} ms, GPU ${gpu == null ? '-' : f1(1000 / hz - gpu)} ms` : ''}`);
    if (A.split && A.splitN) { // the split: ms per frame, biggest first; ~ = inside render
      const n = A.splitN, sp = A.split, r = sp.render || 0, inner = ['~rig/fx pre-hooks', '~three matrices', '~shadow pass', '~post hooks'].reduce((x, k) => x + (sp[k] || 0), 0);
      const rows = Object.entries(sp).filter(([k]) => k[0] !== '~' && k !== '(audio timer)').sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${f1(v / n)}`);
      const rin = ['~rig/fx pre-hooks', '~three matrices', '~shadow pass', '~post hooks'].filter((k) => sp[k]).map((k) => `${k.slice(1)} ${f1(sp[k] / n)}`).concat(`walk+cull+sort+draws+post ${f1((r - inner) / n)}`);
      L.push(`SPLIT ms/frame over ${n} frames (main loop, wall) | ${rows.join(' | ')}`);
      L.push(`SPLIT render ${f1(r / n)} = ${rin.join(' + ')} | audio timer ${f1((sp['(audio timer)'] || 0) / n)} (outside the frame)`);
    }
  }
  L.push(`${pad('TEST (each against the A before and after it)', 48)}${lp('frame', 7)}${lp('p95', 7)}${lp('fps', 6)}${lp('CPU', 7)}${lp('rndr', 7)}${lp('GPU', 7)}${lp('draws', 6)}${lp('vs A', 6)}${lp('CPU vs A', 9)}  (ms, medians)`);
  for (const { t, s, a, prevA } of rows) {
    if (!s || s.err) { L.push(`${pad(t.id, 4)}${pad(t.what, 44)} ERROR ${s?.err || ''}`); continue; }
    const bs = [prevA.med, a.med].filter(Number.isFinite), base = bs.length ? bs.reduce((x, y) => x + y, 0) / bs.length : NaN, d = ((s.med - base) / base) * 100;
    const row = (x) => `${lp(f1(x.med), 7)}${lp(f1(x.p95), 7)}${lp(f1(x.fps), 6)}${lp(f1(x.cpu), 7)}${lp(f1(x.rnd), 7)}${lp(x.gpu == null ? '-' : f1(x.gpu), 7)}${lp(Number.isFinite(x.calls) ? x.calls : '-', 6)}`;
    const cb = [prevA.cpu, a.cpu].filter(Number.isFinite), cd = cb.length ? s.cpu - cb.reduce((x, y) => x + y, 0) / cb.length : NaN;
    L.push(`${pad(t.id, 4)}${pad(t.what, 44)}${row(s)}${lp(Number.isFinite(d) ? (d >= 0 ? '+' : '') + d.toFixed(0) + '%' : '-', 6)}${lp(Number.isFinite(cd) ? (cd >= 0 ? '+' : '') + cd.toFixed(1) : '-', 9)}`);
    L.push(`${pad('  A', 48)}${row(a)}`);
  }
  if (E.mode === 'online') L.push('B/D (world still, monsters off) not run online: the world is shared');
  if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(E.gpu)) L.push('WARNING software GL: the browser is not using the graphics card; every number here is the CPU drawing.');
  L.push('M (network playback off): not available. GPU ms = EXT_disjoint_timer_query_webgl2 round the main view + post.');
  return L.join('\n');
}

// ---------------------------------------------------------------- the box
const CSS = `#perfbench{position:fixed;z-index:9999;left:50%;top:12px;transform:translateX(-50%);max-width:min(860px,calc(100vw - 24px));padding:8px 10px;border-radius:7px;
background:rgba(20,13,20,.92);box-shadow:0 0 0 1px rgba(0,0,0,.7),inset 0 0 0 1px rgba(201,162,106,.45);color:#e9dcc0;font:12px/1.4 ui-monospace,Consolas,Menlo,monospace}
#perfbench .pb-h{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}#perfbench b{color:#f6d67a}
#perfbench textarea{display:block;width:min(840px,calc(100vw - 44px));height:min(52vh,420px);margin:6px 0;background:#0d0a10;color:#e9dcc0;border:1px solid rgba(201,162,106,.4);font:11px/1.35 ui-monospace,Consolas,Menlo,monospace;white-space:pre;direction:ltr;text-align:left}
#perfbench button{pointer-events:auto;cursor:pointer;margin-inline-end:6px;font:12px/1 inherit;color:#f6d67a;background:rgba(0,0,0,.35);border:0;border-radius:4px;padding:6px 9px;box-shadow:inset 0 0 0 1px rgba(226,173,72,.55)}`;
function panel() {
  if (!document.getElementById('perfbench-css')) { const st = document.createElement('style'); st.id = 'perfbench-css'; st.textContent = CSS; document.head.appendChild(st); }
  document.getElementById('perfbench')?.remove();
  const el = document.createElement('div'); el.id = 'perfbench'; el.setAttribute('translate', 'no');
  el.innerHTML = `<div class="pb-h"><b dir="auto"></b><span class="pb-s" dir="auto"></span><span class="pb-n" dir="ltr"></span></div>`;
  el.querySelector('b').textContent = tr(TXT.title); el.querySelector('.pb-s').textContent = tr(TXT.run);
  (document.getElementById('ui') || document.body).appendChild(el); return el;
}
const status = (el, s) => { const n = el.querySelector('.pb-n'); if (n) n.textContent = s; };
function show(el, text, stopped) {
  el.querySelector('.pb-s').textContent = tr(stopped ? TXT.stopped : TXT.done); status(el, '');
  const ta = document.createElement('textarea'); ta.readOnly = true; ta.value = text; ta.setAttribute('dir', 'ltr'); ta.spellcheck = false;
  const bar = document.createElement('div'), btn = (k, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = tr(TXT[k]); b.dataset.a = k; b.addEventListener('click', (e) => { e.stopPropagation(); f(b); }); bar.appendChild(b); };
  btn('copy', async (b) => { let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { ta.select(); try { ok = document.execCommand('copy'); } catch { /* */ } } if (ok) { b.textContent = tr(TXT.copied); setTimeout(() => { b.textContent = tr(TXT.copy); }, 1500); } });
  btn('save', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain' })); a.download = `serpents-oath-perf-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); });
  btn('close', () => el.remove());
  for (const ev of ['pointerdown', 'mousedown', 'mouseup', 'contextmenu', 'keydown']) el.addEventListener(ev, (e) => e.stopPropagation());
  el.append(ta, bar); ta.focus(); ta.select();
}

// ---------------------------------------------------------------- the chord
export function installPerfBench(g) {
  addEventListener('keydown', (e) => {
    if (e.code !== 'F9' || !e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey || e.repeat) return; // (a chord nothing in the game or the launcher uses)
    e.preventDefault(); e.stopImmediatePropagation();
    if (g.state !== 'play' || BENCH.running) return;
    runBench(g).catch((err) => console.warn('[perfbench]', err));
  }, true);
}
