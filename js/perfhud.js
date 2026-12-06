// Perf (Roy 31.10: "70-90 FPS in the city ... we need to understand why"; 02.11: a friend's RTX 5070 Ti gets ~70: is it
// the screen, the CPU or the GPU?): the performance overlay. F3 (or ?perf in the address) shows it in the top-left corner
// under her portrait frame, F3 again hides it (kept on this computer; off unless turned on). Shift+F3, or its Copy
// button, copies a one-line summary for a bug report. Four times a second it shows, over the last second:
//   FPS and frame time (mean / 1% low, the worst frames), the screen's refresh rate (the launcher's screen when in the
//   launcher, else measured in a worker whose frames the game's own work cannot hold back) and the frame rate limit;
//   CPU per frame: the game's update (logic, AI, network) and the render submit (R.render: three walking the scene and
//   sending the draw calls); GPU per frame (EXT_disjoint_timer_query_webgl2 round R.render; n/a without it);
//   one word for the bottleneck (verdict below); renderer.info (draw calls and triangles of the main view with its shadow
//   pass, geometries, textures, programs); meshes in view, live monsters, players in sight; the GPU and ANGLE's backend.
// Costs nothing while hidden but one flag test a frame (perfFrame, the R.render wrapper). "Report a bug" arms it for a
// minute (perfArm) so the report carries a fresh snapshot (perfContext) even with the overlay off.
// The layout is the same in every language (left to right, numbers); only the verdict and the button are translated.
import * as THREE from './three.module.min.js';
import { renderHooks, GFX } from './render.js';
import { LANG } from './i18n.js';
import { pref } from './prefs.js';
import { chromiumVsync, screenHeld, vsyncWord } from './vsync.js'; // vsync169: Chromium's V-Sync, or the game's own (launcher 1.7.7+)
import { PING } from './netping.js'; // Roy 07.11: the PING next to the FPS (online play; measured by js/online/realtime.js)
import { gpuqStats, gpuqMode, gpuqToggle } from './gpuq.js'; // Roy 06.12 (stutter): frames still on the GPU when a frame starts

const KEY = 'so_perfhud';
const X = (he, en, es) => ({ he, en, es });
const tr = (o) => o[LANG] ?? o.en;
const TXT = {
  copy: X('העתקה', 'Copy', 'Copiar'), copied: X('הועתק', 'Copied', 'Copiado'),
  v: {
    display: X('מוגבל ע״י המסך', 'Display-limited', 'Limitado por pantalla'),
    cap: X('מוגבל ע״י ההגדרה', 'Cap-limited', 'Limitado por ajuste'),
    cpu: X('צוואר בקבוק: CPU', 'CPU-bound', 'Limitado por CPU'),
    gpu: X('צוואר בקבוק: GPU', 'GPU-bound', 'Limitado por GPU'),
    'cpu?': X('CPU? (שליחת ציור)', 'CPU-bound? (submit)', '¿CPU? (envío)'),
    unclear: X('לא ברור', 'Unclear', 'No está claro'),
    wait: X('מודדים…', 'Measuring…', 'Midiendo…'),
  },
};
const VWORD = { display: 'Display-limited', cap: 'Cap-limited', cpu: 'CPU-bound', gpu: 'GPU-bound', 'cpu?': 'CPU-bound?', unclear: 'Unclear', wait: 'Measuring' };

// The bottleneck in one word, from the last second's means (ms): ft frame time, cpu = upd + rnd (the main loop's own work),
// gpu (null: no timer), hz the screen (null: unknown), cap the frame rate limit (0: none).
//   at the limit or at the screen's rate: the game could do more, the limit / the screen holds it (Display-limited);
//   otherwise the frame has to fit the screen's interval (1000/hz; vsync rounds a frame that just misses it up to two
//   intervals, so 144 Hz shows 72): whichever of CPU and GPU takes most of that interval is the bottleneck; when neither
//   does and the GPU timer is low, the time goes to submitting the draw calls in the browser's GPU process (ANGLE), which
//   JS cannot time ("CPU-bound?"); without a GPU timer and without a refresh rate it stays "Unclear".
export function verdict({ fps, ft, cpu, gpu = null, hz = null, cap = 0, vsync = true }) {
  if (!(fps > 0) || !(ft > 0)) return 'wait';
  if (!vsync) hz = null; // (V-Sync off: the screen holds nothing back)
  if (cap && fps >= cap * .93 && !(hz && cap >= hz * .97)) return 'cap';
  if (hz && fps >= hz * .93) return 'display';
  const ref = hz ? 1000 / hz : ft; // the time a frame may take
  const hiG = gpu != null && gpu >= ref * .85, hiC = cpu >= ref * .85;
  if (hiG || hiC) return hiG && (!hiC || gpu >= cpu) ? 'gpu' : 'cpu';
  if (!hz) { if (gpu != null && gpu >= ft * .7) return 'gpu'; if (cpu >= ft * .7) return 'cpu'; }
  return gpu != null && gpu < ref * .6 ? 'cpu?' : 'unclear';
}

// "ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Ti (0x00002C05) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> name and backend
export function gpuInfo(s) {
  s = String(s || '');
  const m = /^ANGLE \((.*)\)$/.exec(s), api = /D3D11|Direct3D11/.test(s) ? 'D3D11' : /D3D9|Direct3D9/.test(s) ? 'D3D9' : /Metal/.test(s) ? 'Metal' : /Vulkan/.test(s) ? 'Vulkan' : /OpenGL/.test(s) ? 'OpenGL' : '';
  let name = s;
  if (m) { const p = m[1].split(', '); name = (p.length > 2 ? p.slice(1, -1).join(', ') : p[1] || p[0]); }
  name = name.replace(/\s*\(0x[0-9a-f]+\)/gi, '').replace(/\s+(Direct3D|vs_\d).*$/i, '').replace(/^ANGLE Metal Renderer:\s*/, '').trim();
  const soft = /SwiftShader|llvmpipe|Software|Basic Render/i.test(s);
  const igpu = /Intel|Iris|UHD Graphics|AMD Radeon(\(TM\))? Graphics|Radeon\(TM\) [0-9]+M|Vega \d+ Graphics|Apple M\d/i.test(name);
  return { raw: s, name: name || '?', api, angle: !!m, d3d11: api === 'D3D11', soft, igpu };
}

// ---------------------------------------------------------------- state
let on = false, armedTill = 0, el = null, g = null, nextUi = 0, nextSlow = 0, prevStart = 0;
const measuring = (now) => on || now < armedTill;
// the last second's frames: when it ended, frame time (start to start of drawn frames), CPU (start to perfFrame), render
const N = 1024, fT = new Float64Array(N), fFt = new Float32Array(N), fCpu = new Float32Array(N), fRnd = new Float32Array(N);
// perf145/perf158: the pixels each frame shades (the view target and the post pass at the drawn size, the sun's shadow map on the
// frames it is drawn: render.js HIRES / SHADOW_EVERY) and its passes
const fView = new Float32Array(N), fSh = new Float32Array(N), fPass = new Uint8Array(N); let cView = 0, cSh = 0, cPass = 0, lastShN = 0;
let fi = 0, fn = 0;
// this frame's R.render calls (start, duration): those that began before the frame's start were the title's / loading's
const rS = new Float64Array(8), rD = new Float32Array(8); let rN = 0;
let calls = 0, tris = 0, slow = { meshes: 0, mobs: 0, players: '', grid: '', quality: '' };
let lastSnap = null, lastPlay = null;

// ---------------------------------------------------------------- GPU timer (EXT_disjoint_timer_query_webgl2)
let gl = null, tq = null, qOpen = null; const qFree = [], qPend = [], gT = new Float64Array(256), gMs = new Float32Array(256); let gi = 0, gn = 0, gpuName = null;
function glSetup() {
  const R = g?.R; if (!R) return;
  try {
    gl = R.renderer.getContext();
    tq = gl.getExtension('EXT_disjoint_timer_query_webgl2') || null;
    if (!gpuName) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpuName = gpuInfo(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    }
  } catch { tq = null; }
  qFree.length = qPend.length = 0; qOpen = null;
}
function gpuBegin() {
  if (!tq || qOpen) return;
  try { const q = qFree.pop() || (qPend.length < 8 ? gl.createQuery() : null); if (!q) return; gl.beginQuery(tq.TIME_ELAPSED_EXT, q); qOpen = q; } catch { tq = null; }
}
function gpuEnd() { if (!qOpen) return; try { gl.endQuery(tq.TIME_ELAPSED_EXT); qPend.push(qOpen); } catch { tq = null; } qOpen = null; }
function gpuPoll(now) {
  if (!tq || !qPend.length) return;
  try {
    if (!gl.getQueryParameter(qPend[0], gl.QUERY_RESULT_AVAILABLE)) return;
    const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT); // (a clock jump: the results so far mean nothing)
    while (qPend.length && gl.getQueryParameter(qPend[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = qPend.shift();
      if (!disjoint) { gT[gi] = now; gMs[gi] = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (TAP.g) TAP.g(gMs[gi]); gi = (gi + 1) % 256; if (gn < 256) gn++; } else if (TAP.d) TAP.d();
      qFree.push(q);
    }
  } catch { tq = null; }
}

// ---------------------------------------------------------------- the screen's refresh rate
// in the launcher, its screen's own rate (game-preload.js soShell.displayHz); and measured: a worker's frames keep the
// screen's pace whatever the page's main thread is doing (Chromium drives them from the same vsync), so a game drawing 70
// on a 144 Hz screen still reads 144 there; the median interval of the last second
let wk = null, measHz = null, screenHz = null, hzAsk = 0;
const WORKER = `let last=0,iv=[],t0=0;function f(t){requestAnimationFrame(f);if(last){const d=t-last;if(d>2&&d<200)iv.push(d);}last=t;if(!t0)t0=t;if(t-t0>=1000){t0=t;if(iv.length>8){iv.sort((a,b)=>a-b);postMessage(iv[iv.length>>1]);}iv=[];}}requestAnimationFrame(f);`;
function hzStart() {
  if (wk || typeof Worker !== 'function') return;
  try { wk = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }))); wk.onmessage = (e) => { measHz = 1000 / e.data; }; wk.onerror = () => { hzStop(); wk = false; }; } catch { wk = false; }
}
function hzStop() { if (wk) wk.terminate(); if (wk !== false) wk = null; }
function askScreenHz(now) {
  if (now < hzAsk) return; hzAsk = now + 3000; // (the window may have moved to another screen)
  const f = globalThis.soShell?.displayHz; if (typeof f !== 'function') return;
  try { Promise.resolve(f()).then((v) => { screenHz = v > 0 ? +v : null; }, () => {}); } catch { /* an older launcher */ }
}
// the rate the verdict uses: the launcher's screen, else the measured one rounded to a common rate when close
// V-Sync (the launcher's "Unlimited (no V-Sync)", js/vsync.js): off only in a launcher run started with it off; vsync169:
// in launcher 1.7.7+ Chromium never syncs (a worker's frames then say nothing about the screen: no measured rate) and V-Sync
// is the game's own cap at the screen's rate (vsyncOn: something holds the frames to the screen)
const vsyncOn = screenHeld;
const COMMON = [60, 75, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 300, 360];
function hzNow() {
  if (screenHz) return { hz: screenHz, src: 'screen' };
  if (measHz && chromiumVsync()) { const c = COMMON.find((h) => Math.abs(h - measHz) / h < .03); return { hz: c || Math.round(measHz), src: 'meas' }; }
  return { hz: null, src: '' };
}

// ---------------------------------------------------------------- install
export function installPerfHud(game) {
  g = game;
  addEventListener('keydown', (e) => {
    if (e.code === 'F8' && e.ctrlKey && e.shiftKey && !e.altKey && !e.repeat) { e.preventDefault(); gpuqToggle(); if (on) draw(lastSnap = snapshot(performance.now())); return; } // gpuq (Roy 06.12): the GPU queue limit on/off
    if (e.code !== 'F3' || e.repeat) return;
    e.preventDefault();
    if (e.shiftKey) { if (on) copyLine(); return; }
    toggle();
  });
  // the main view's draw calls (the shadow pass included): read right after its render, before the post pass resets them
  renderHooks.post.push((R) => {
    if (R !== g.R || !measuring(performance.now())) return;
    const i = R.renderer.info.render; calls = i.calls; tris = i.triangles;
    cView += 2 * R.w * R.h; cPass += 2; if (R.shadowDrawn !== lastShN) { lastShN = R.shadowDrawn; cSh += R.shadowPx || 0; cPass++; }
  });
  // the render submit (CPU) and the GPU time of the main view, around R.render: one flag test while off
  const R = g.R, render = R.render;
  R.render = (scene) => {
    if (!on && !armedTill) return render(scene);
    const t = performance.now(); if (!measuring(t)) return render(scene);
    gpuBegin();
    try { return render(scene); } finally {
      gpuEnd();
      if (rN < 8) { rS[rN] = t; rD[rN] = performance.now() - t; rN++; }
    }
  };
  R.renderer.domElement.addEventListener('webglcontextrestored', () => { if (gl) glSetup(); });
  R.renderer.domElement.addEventListener('webglcontextlost', () => { tq = null; qOpen = null; qFree.length = qPend.length = 0; });
  try { if (/[?&]perf\b/.test(location.search) || localStorage.getItem(KEY) === '1') toggle(true); } catch { /* storage off */ }
  return { toggle, get on() { return on; } };
}

function begin() {
  if (!gl) glSetup();
  hzStart(); fn = 0; gn = 0; prevStart = 0; rN = 0;
}
function end() { hzStop(); qOpen = null; }
export function toggle(v = !on) {
  const was = measuring(performance.now());
  on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage off */ }
  if (on && !el) build();
  if (el) el.hidden = !on;
  if (on && !was) begin();
  if (!measuring(performance.now())) end();
  nextUi = 0; nextSlow = 0;
}
// "Report a bug" opens: measure (unseen) for a while, so the report's snapshot is fresh
export function perfArm(ms = 60000) {
  const was = measuring(performance.now());
  armedTill = Math.max(armedTill, performance.now() + ms);
  if (!was) begin();
}

// main.js loop: called at the end of every drawn frame with the time the frame started
export function perfFrame(start) {
  if (!on && !armedTill) return;
  const now = performance.now();
  if (!measuring(now)) { armedTill = 0; end(); return; }
  let rnd = 0; for (let i = 0; i < rN; i++) if (rS[i] >= start) rnd += rD[i];
  rN = 0;
  const ft = prevStart ? start - prevStart : 0; prevStart = start;
  if (ft > 0 && ft < 10000 && TAP.f) TAP.f(ft, now - start, rnd, calls, tris);
  if (ft > 0 && ft < 10000) { fT[fi] = now; fFt[fi] = ft; fCpu[fi] = now - start; fRnd[fi] = rnd; fView[fi] = cView; fSh[fi] = cSh; fPass[fi] = cPass; fi = (fi + 1) % N; if (fn < N) fn++; }
  cView = cSh = cPass = 0;
  gpuPoll(now);
  if (now >= nextSlow) { nextSlow = now + 1000; slowCounts(); askScreenHz(now); }
  if (now >= nextUi) { nextUi = now + 250; lastSnap = snapshot(now); if (g.state === 'play' && !g.paused) lastPlay = lastSnap; if (on) draw(lastSnap); }
}

// once a second: meshes in view (a walk of the scene against the camera), monsters, players, the grid
const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
function slowCounts() {
  const R = g.R, cam = R?.camera; let meshes = 0;
  if (g.scene && cam) {
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    g.scene.traverseVisible((o) => { if ((o.isMesh || o.isLine || o.isPoints) && o.layers.test(cam.layers) && (!o.frustumCulled || frustum.intersectsObject(o))) meshes++; });
  }
  const A = globalThis.__rt?.layer?.avatars, shown = A ? A.shown() : null;
  slow = {
    meshes, mobs: (g.enemies || []).filter((e) => !e.dead).length,
    players: shown ? `${shown.length}${shown.some((a) => a.lod > 0) ? ' (' + shown.filter((a) => a.lod > 0).length + ' far)' : ''}/${globalThis.__rt.players?.().size ?? '?'}` : '',
    grid: R ? `${R.w}x${R.h}` : '', screen: R?.screen ? `${R.screen[0]}x${R.screen[1]} dpr ${+(R.dpr || 1).toFixed(2)} hires ${R.cell !== 1 || R.samples ? 'on' : 'off'}${R.samples ? ' AA' + R.samples : ''}` : '', quality: GFX.setting === 'auto' ? `auto/${GFX.tier} ${Math.round((GFX.load ?? 1) * 100)}%` : GFX.setting,
  };
}

const mean = (a, from, n) => { let s = 0; for (let k = 0; k < n; k++) s += a[(from + k) % a.length]; return n ? s / n : 0; };
function snapshot(now) {
  // the frames of the last second
  let n = 0; while (n < fn && (fT[(fi - 1 - n + N) % N] > now - 1000 || (n < 3 && fT[(fi - 1 - n + N) % N] > now - 15000))) n++; // (the last second; at least 3 frames on a very slow machine)
  const from = (fi - n + N) % N, ft = mean(fFt, from, n), cpu = mean(fCpu, from, n), rnd = mean(fRnd, from, n);
  const fts = []; for (let k = 0; k < n; k++) fts.push(fFt[(from + k) % N]); fts.sort((a, b) => a - b);
  const low = n ? fts[Math.min(n - 1, Math.floor(n * .99))] : 0, worst = n ? fts[n - 1] : 0;
  const scr = g.R?.screen ? g.R.screen[0] * g.R.screen[1] : 0, view = mean(fView, from, n), sh = mean(fSh, from, n), pass = mean(fPass, from, n);
  let m = 0, gs = 0; while (m < gn && (gT[(gi - 1 - m + 256) % 256] > now - 1500 || (m < 3 && gT[(gi - 1 - m + 256) % 256] > now - 15000))) { gs += gMs[(gi - 1 - m + 256) % 256]; m++; }
  const gpu = tq && m ? gs / m : null, { hz, src } = hzNow(), cap = pref('fpsCap') || 0, info = g.R?.renderer.info;
  const s = {
    fps: n > 1 ? 1000 / ft : 0, ft, low, worst, cpu, shadedMP: (view + sh) / 1e6, viewX: scr ? view / scr : 0, shadowMP: sh / 1e6, pass, rnd, upd: Math.max(0, cpu - rnd), gpu, gpuOk: !!tq, hz, hzSrc: src, measHz: chromiumVsync() ? measHz : null, screenHz, cap, vsync: vsyncOn(), vsyncW: vsyncWord(),
    calls, tris, geo: info?.memory.geometries ?? 0, tex: info?.memory.textures ?? 0, prog: info?.programs?.length ?? 0, ...slow,
    gpuName: gpuName || gpuInfo(''), paused: !!g.paused, state: g.state, t: now,
    gq: gpuqStats(), gqMode: gpuqMode(), // (gpuq.js: queue = frames the GPU had not finished at a frame's start, held = frames that waited for it)
    ping: PING.ms, pingP95: PING.p95, // (null in the campaign and while offline: nothing shown)
  };
  s.v = verdict(s);
  return s;
}

// ---------------------------------------------------------------- text
const fpsT = (x) => (x > 0 && x < 9.95 ? x.toFixed(1) : String(Math.round(x))); // (a very slow machine: 0.4, not 0)
const f1 = (x) => (x == null ? 'n/a' : x.toFixed(1));
const kfmt = (x) => (x >= 1e6 ? (x / 1e6).toFixed(2) + 'M' : x >= 1e3 ? (x / 1e3).toFixed(0) + 'k' : String(x));
const hzText = (s) => (s.hz ? `${Math.round(s.hz)} Hz ${s.hzSrc === 'screen' ? 'screen' : 'meas.'}${s.hzSrc === 'screen' && s.measHz && Math.abs(s.measHz - s.hz) / s.hz > .08 ? ` (meas. ${Math.round(s.measHz)})` : ''}` : '? Hz');
const gpuText = (G) => `${G.name}${G.api ? ` · ${G.angle ? 'ANGLE ' : ''}${G.api}` : ''}${G.igpu ? ' (integrated?)' : ''}${G.soft ? ' (software!)' : ''}`;
// Roy 07.11: the ping, in the line and the panel, only when there is one (online play, connected)
// perf145: what the GPU shades a frame (megapixels), the view's passes against the screen's pixels, the shadow map's share
const shadeText = (s) => `shaded ${s.shadedMP.toFixed(2)} MP, view ${s.viewX.toFixed(2)}x, shadow ${s.shadowMP.toFixed(2)} MP, pass ${s.pass.toFixed(1)}`;
// gpuq (Roy 06.12): how deep the GPU queue runs (mean frames unfinished at a frame's start), how many frames waited for it, and
// how long a frame took from its last draw to the GPU being done (an upper bound: seen at the next frame's start)
const gqText = (s) => (!s.gq ? `queue n/a (limit ${s.gqMode === 'hold' ? 'on' : 'off'})` : `queue ${s.gq.queue.toFixed(2)}, gpu lag ${s.gq.lat == null ? 'n/a' : s.gq.lat.toFixed(1) + ' ms'}, limit ${s.gqMode === 'hold' ? `on, held ${Math.round(s.gq.held * 100)}%${s.gq.held ? ` ${s.gq.heldMs.toFixed(1)} ms` : ''}` : 'off'}`);
const pingLine = (s) => (s.ping == null ? '' : `ping ${s.ping} ms (p95 ${s.pingP95}) | `);
// one line for a bug report (Copy, Shift+F3), English whatever the language (the reader is the developer)
export function perfLine(s = lastSnap || (g && snapshot(performance.now()))) {
  if (!s) return '';
  return `SO perf: ${fpsT(s.fps)} fps | ${pingLine(s)}ft ${f1(s.ft)} ms, 1% ${f1(s.low)} | worst ${f1(s.worst)} | ${hzText(s)} | vsync ${s.vsyncW || (s.vsync ? 'on' : 'OFF')} | cap ${s.cap || 'off'} | CPU ${f1(s.cpu)} (update ${f1(s.upd)}, render ${f1(s.rnd)}) | GPU ${s.gpuOk ? f1(s.gpu) : 'n/a'} | ${VWORD[s.v]} | ${gqText(s)}` +
    ` | draws ${s.calls}, tris ${kfmt(s.tris)}, meshes ${s.meshes}, geo ${s.geo}, tex ${s.tex}, prog ${s.prog} | mobs ${s.mobs}${s.players ? ', players ' + s.players : ''}` +
    ` | grid ${s.grid}, ${s.quality} | screen ${s.screen} | ${shadeText(s)}${s.paused ? ' | paused' : ''} | ${gpuText(s.gpuName)} | ${glDiag()} | ${navigator.userAgent.match(/(Electron|Chrome|Firefox|Version)\/[\d.]+/g)?.join(' ') || ''}`;
}
// gpufix (Roy 19.11: monsters and NPCs unseen, the hero all black, on his PC only): the shader programs the graphics card
// would not link and the times it took the picture back, for the Copy line and the bug report. Read only when asked (Copy,
// Shift+F3, "Report a bug"): never in a frame; a program the driver is still linking in the background is left for the next
// time (KHR_parallel_shader_compile's COMPLETION_STATUS: no wait). "gl ok 98p" or "gl FAIL 2/98p: <program> <its log>"
const GLBAD = new Map(), GLOK = new WeakSet(); // (the failed programs by name; the ones read and linked)
export function glDiag() {
  const ren = g?.R?.renderer; if (!ren) return '';
  let n = 0, wait = 0;
  try {
    const c = ren.getContext(), par = ren.extensions?.get?.('KHR_parallel_shader_compile');
    for (const P of ren.info.programs || []) {
      const p = P?.program; if (!p) continue; n++;
      if (GLOK.has(p) || GLBAD.has(P.name + '#' + P.id)) continue;
      if (par && !c.getProgramParameter(p, 0x91B1)) { wait++; continue; } // (COMPLETION_STATUS_KHR: still linking)
      if (c.getProgramParameter(p, c.LINK_STATUS)) { GLOK.add(p); continue; }
      let log = c.getProgramInfoLog(p) || '';
      for (const sh of [P.vertexShader, P.fragmentShader]) if (sh && !c.getShaderParameter(sh, c.COMPILE_STATUS)) log = (c.getShaderInfoLog(sh) || '') + ' ' + log;
      GLBAD.set(P.name + '#' + P.id, log.replace(/\s+/g, ' ').trim());
      console.error('[gl] program failed to link:', P.name, log);
    }
  } catch (e) { return 'gl ? ' + String(e?.message || e).slice(0, 40); }
  const lost = g.glLost ? ` lost${g.glLost}` : '';
  if (!GLBAD.size) return `gl ok ${n}p${wait ? ` (${wait} linking)` : ''}${lost}`;
  const [k, log] = GLBAD.entries().next().value;
  return `gl FAIL ${GLBAD.size}/${n}p${lost}: ${k.replace(/#\d+$/, '') || 'custom'} ${log}`;
}
// what "Report a bug" sends along (main.js bugReport context): a short line (the server keeps 120 characters a value)
// and the GPU; the frames of play when there are recent ones (the campaign's report opens over the paused game)
export function perfContext() {
  if (!g) return {};
  if (!gl) glSetup();
  const now = performance.now(), s = lastPlay && lastPlay.v !== 'wait' && now - lastPlay.t < 60000 ? lastPlay : lastSnap || snapshot(now);
  if (!s) return { gl: glDiag().slice(0, 120) };
  const perf = `${fpsT(s.fps)}fps ft${f1(s.ft)}/${f1(s.low)} cpu${f1(s.cpu)}(u${f1(s.upd)} r${f1(s.rnd)}) gpu${s.gpuOk ? f1(s.gpu) : '-'} ${s.hz ? Math.round(s.hz) + 'Hz' + (s.hzSrc === 'screen' ? 's' : 'm') : '?Hz'}${s.vsync ? (s.vsyncW && s.vsyncW !== 'on' ? ' gvsync' : '') : ' novsync'} cap${s.cap} dc${s.calls} tri${kfmt(s.tris)} ${VWORD[s.v]}${s.paused ? ' paused' : ''}`;
  const G = s.gpuName; return { perf: perf.slice(0, 120), gpuName: `${G.name}${G.api ? ', ' + (G.angle ? 'ANGLE ' : '') + G.api : ''}`.slice(0, 120), gl: glDiag().slice(0, 120) }; // (gl: gpufix, glDiag above)
}
async function copyLine() {
  const text = perfLine(); if (!text) return;
  let done = false;
  try { await navigator.clipboard.writeText(text); done = true; } catch { /* no clipboard permission: the old way */ }
  if (!done) { try { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); done = document.execCommand('copy'); ta.remove(); } catch { /* */ } }
  const b = el?.querySelector('.ph-copy'); if (b) { b.textContent = tr(done ? TXT.copied : TXT.copy); setTimeout(() => { b.textContent = tr(TXT.copy); }, 1500); }
}

// ---------------------------------------------------------------- the panel
const CSS = `#perfhud{position:fixed;z-index:9998;left:calc(8px + var(--saL,0px));top:max(110px,min(calc(50% - 40px),calc(100% - 340px)));min-width:236px;max-width:340px;padding:6px 9px 7px;
border-radius:7px;background:rgba(20,13,20,.84);box-shadow:0 0 0 1px rgba(0,0,0,.7),inset 0 0 0 1px rgba(201,162,106,.4),0 3px 0 rgba(20,8,30,.5);
color:#e9dcc0;font:11px/1.38 ui-monospace,Consolas,Menlo,monospace;direction:ltr;text-align:left;unicode-bidi:isolate;pointer-events:none;
text-shadow:0 1px 0 #000;font-variant-numeric:tabular-nums;white-space:nowrap}
#perfhud[hidden]{display:none}
#perfhud .ph-top{display:flex;align-items:baseline;gap:6px;margin-bottom:2px}
#perfhud .ph-fps{font:400 16px/1 var(--font-num,monospace);color:#8fe39a;min-width:3ch;text-align:right}
#perfhud .ph-fps[data-lvl=mid]{color:#f2cf63}#perfhud .ph-fps[data-lvl=low]{color:#ff7a6b}
#perfhud .ph-u{font:400 9px/1 var(--font-num,monospace);opacity:.75}
#perfhud .ph-ping{font:400 13px/1 var(--font-num,monospace);color:#8fe39a;margin-left:6px}#perfhud .ph-ping[data-lvl=mid]{color:#f2cf63}#perfhud .ph-ping[data-lvl=low]{color:#ff7a6b}#perfhud .ph-ping[hidden]{display:none}
#perfhud .ph-copy{margin-left:auto;pointer-events:auto;cursor:pointer;font:400 9px/1 var(--font-num,monospace);color:#f6d67a;background:rgba(0,0,0,.35);
border:0;border-radius:4px;padding:4px 6px;box-shadow:inset 0 0 0 1px rgba(226,173,72,.55)}
#perfhud .ph-copy:hover{background:rgba(226,173,72,.2)}#perfhud .ph-copy:focus-visible{outline:2px solid #ffd36b;outline-offset:1px}
#perfhud .ph-v{font:400 10px/1.5 var(--font-num,monospace);letter-spacing:.02em;color:#f6d67a;margin:1px 0 2px}
#perfhud .ph-v[data-v=gpu],#perfhud .ph-v[data-v=cpu]{color:#ff9d6b}#perfhud .ph-v[data-v=display],#perfhud .ph-v[data-v=cap]{color:#8fe39a}
#perfhud i{font-style:normal;opacity:.6}#perfhud .ph-gpu{opacity:.75;overflow:hidden;text-overflow:ellipsis}
#perfhud hr{border:0;border-top:1px solid rgba(201,162,106,.25);margin:3px 0}`;
const ROWS = ['ft', 'hz', 'cpu', 'gpu', '-', 'dc', 'mem', 'ents', 'grid', 'shade', 'gpun'];
function build() {
  if (!document.getElementById('perfhud-css')) { const st = document.createElement('style'); st.id = 'perfhud-css'; st.textContent = CSS; document.head.appendChild(st); }
  el = document.createElement('div'); el.id = 'perfhud'; el.setAttribute('dir', 'ltr'); el.setAttribute('translate', 'no');
  el.innerHTML = `<div class="ph-top"><b class="ph-fps" data-k="fps">--</b><span class="ph-u">FPS</span><b class="ph-ping" data-k="ping" hidden></b><button type="button" class="ph-copy" title="Shift+F3" aria-label="Copy performance summary"></button></div>` +
    `<div class="ph-v" data-k="v" role="status"></div>` + ROWS.map((k) => (k === '-' ? '<hr>' : `<div data-k="${k}"${k === 'gpun' ? ' class="ph-gpu"' : ''}></div>`)).join('');
  const b = el.querySelector('.ph-copy'); b.textContent = tr(TXT.copy);
  for (const ev of ['pointerdown', 'mousedown', 'mouseup', 'click', 'contextmenu']) b.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'click') { e.preventDefault(); copyLine(); b.blur(); } });
  (document.getElementById('ui') || document.body).appendChild(el);
}
function draw(s) {
  const $ = (k) => el.querySelector(`[data-k="${k}"]`), fps = Math.round(s.fps);
  const F = $('fps'); F.textContent = s.fps ? fpsT(s.fps) : '--'; F.dataset.lvl = !s.fps ? '' : s.hz && fps >= s.hz * .93 ? 'ok' : fps >= 55 ? 'ok' : fps >= 30 ? 'mid' : 'low';
  const V = $('v'); V.textContent = tr(TXT.v[s.v]); V.dataset.v = s.v.replace('?', '');
  const P = $('ping'), pt = s.ping == null ? '' : `ping ${s.ping} ms`; // (Roy 07.11: next to the FPS, online only)
  if (P.textContent !== pt) { P.textContent = pt; P.hidden = !pt; P.dataset.lvl = !pt ? '' : s.ping < 90 ? 'ok' : s.ping < 180 ? 'mid' : 'low'; }
  $('ft').innerHTML = `<i>frame</i> ${f1(s.ft)} ms <i>1% low</i> ${f1(s.low)} <i>worst</i> ${f1(s.worst)}`;
  $('hz').innerHTML = `<i>refresh</i> ${hzText(s)} <i>vsync</i> ${s.vsyncW || (s.vsync ? 'on' : 'OFF')} <i>cap</i> ${s.cap || 'off'}`;
  $('cpu').innerHTML = `<i>CPU</i> ${f1(s.cpu)} <i>update</i> ${f1(s.upd)} <i>render</i> ${f1(s.rnd)}`;
  $('gpu').innerHTML = `<i>GPU</i> ${s.gpuOk ? (s.gpu == null ? '…' : f1(s.gpu) + ' ms') : 'n/a'}${s.screen ? ` <i>screen</i> ${s.screen}` : ''}${s.gq ? ` <i>queue</i> ${s.gq.queue.toFixed(1)}${s.gqMode === 'hold' ? ' <i>limit</i>' : ''}` : ''}`;
  $('dc').innerHTML = `<i>draws</i> ${s.calls} <i>tris</i> ${kfmt(s.tris)} <i>meshes</i> ${s.meshes}`;
  $('mem').innerHTML = `<i>geo</i> ${s.geo} <i>tex</i> ${s.tex} <i>prog</i> ${s.prog}`;
  $('ents').innerHTML = `<i>mobs</i> ${s.mobs}${s.players ? ` <i>players</i> ${s.players}` : ''}`;
  $('grid').innerHTML = `<i>grid</i> ${s.grid} <i>gfx</i> ${s.quality}`;
  $('shade').innerHTML = `<i>shaded</i> ${s.shadedMP.toFixed(2)} MP <i>view</i> ${s.viewX.toFixed(2)}x <i>shadow</i> ${s.shadowMP.toFixed(2)} MP <i>pass</i> ${s.pass.toFixed(1)}`;
  const G = $('gpun'); G.textContent = gpuText(s.gpuName); G.title = s.gpuName.raw;
}
// perfmd166: the owner benchmark (perfbench.js) reads every measured frame (f: frame time, CPU, render submit, draw calls,
// triangles) and every GPU timer result (g; d: a result thrown away as disjoint) while it runs; null otherwise
export const TAP = { f: null, g: null, d: null };
// (the benchmark: the screen's refresh asked for and measured while it runs, as the F3 overlay does; stopped after unless F3 is on)
export const perfHz = (run) => { if (run) { hzStart(); askScreenHz(performance.now()); } else if (!on) hzStop(); };
export const perfEnv = () => { if (!gl) glSetup(); return { gpuOk: !!tq, gpuName, ...hzNow(), measHz: chromiumVsync() ? measHz : null, vsync: vsyncOn(), vsyncW: vsyncWord() }; };
export const perfState = () => ({ on, armed: armedTill > performance.now(), snap: lastSnap, frames: fn }); // (tests)
