// Deterministic virtual clock for recording the game (tools/site/record.mjs injects this as an init script; it is never
// loaded by the game itself). Until window.__vclock.start() is called, everything runs on real time. After start():
// performance.now / Date.now / requestAnimationFrame / setTimeout / setInterval run on a virtual clock that only moves
// when __vclock.step(dt) is called, and CSS / Web Animations are held and advanced by the same dt. One step = one frame
// of the game's main loop with exactly dt seconds, however slow the machine (headless swiftshader runs ~1/3 real speed).
// Math.random is seeded (?seed= in the page URL, default 1) so a run repeats.
(() => {
  if (window.__vclock) return;
  const seed0 = +(new URLSearchParams(location.search).get('seed') || 1);
  let s = seed0 >>> 0 || 1;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const P = performance, realNow = P.now.bind(P), realDate = Date.now, rRaf = window.requestAnimationFrame.bind(window), rCaf = window.cancelAnimationFrame.bind(window);
  const rST = window.setTimeout.bind(window), rCT = window.clearTimeout.bind(window), rSI = window.setInterval.bind(window), rCI = window.clearInterval.bind(window);
  const V = window.__vclock = { on: false, now: 0, dateBase: 0, raf: [], timers: new Map(), seq: 1e7, anims: new WeakMap(), frames: 0 };
  P.now = () => (V.on ? V.now : realNow());
  Date.now = () => (V.on ? Math.round(V.dateBase + V.now) : realDate());
  window.requestAnimationFrame = (cb) => { if (!V.on) return rRaf(cb); const id = ++V.seq; V.raf.push({ id, cb }); return id; };
  window.cancelAnimationFrame = (id) => { if (id > 1e7) V.raf = V.raf.filter((r) => r.id !== id); else rCaf(id); };
  const addT = (cb, ms, args, every) => { const id = ++V.seq; V.timers.set(id, { at: V.now + Math.max(0, +ms || 0), cb, args, every: every ? Math.max(1, +ms || 0) : 0 }); return id; };
  window.setTimeout = (cb, ms, ...a) => (V.on && typeof cb === 'function' ? addT(cb, ms, a, false) : rST(cb, ms, ...a));
  window.setInterval = (cb, ms, ...a) => (V.on && typeof cb === 'function' ? addT(cb, ms, a, true) : rSI(cb, ms, ...a));
  window.clearTimeout = (id) => { if (V.timers.has(id)) V.timers.delete(id); else rCT(id); };
  window.clearInterval = (id) => { if (V.timers.has(id)) V.timers.delete(id); else rCI(id); };
  // skipDraw: frames still run (game logic, streaming) but WebGL draws nothing, for fast driving between captured shots
  V.skipDraw = false;
  for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) {
    if (!proto) continue;
    for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear']) {
      const f = proto[k]; if (f) proto[k] = function (...a) { return V.skipDraw ? undefined : f.apply(this, a); };
    }
  }
  V.start = () => { if (V.on) return; V.now = realNow(); V.dateBase = realDate() - V.now; V.on = true; };
  // hold every running CSS / Web Animation and move it on by hand
  const tickAnims = (ms) => {
    for (const a of document.getAnimations()) {
      let t = V.anims.get(a);
      if (t == null) { t = +(a.currentTime || 0); try { a.pause(); } catch (e) { /* */ } }
      else t += ms;
      V.anims.set(a, t);
      try { a.currentTime = t; } catch (e) { /* */ }
    }
  };
  // one frame: the clock moves dt seconds, due timers fire (in time order), then the frame's rAF callbacks run
  V.step = async (dt = 1 / 30) => {
    const end = V.now + dt * 1000;
    for (let guard = 0; guard < 10000; guard++) {
      let next = null;
      for (const [id, tm] of V.timers) if (tm.at <= end && (!next || tm.at < next[1].at)) next = [id, tm];
      if (!next) break;
      const [id, tm] = next; V.now = Math.max(V.now, tm.at);
      if (tm.every) tm.at += tm.every; else V.timers.delete(id);
      try { tm.cb(...tm.args); } catch (e) { console.error(e); }
      await Promise.resolve(); // let promise chains the timer resolved move on, as they would between tasks
    }
    V.now = end;
    tickAnims(dt * 1000);
    const q = V.raf; V.raf = [];
    for (const r of q) { try { r.cb(V.now); } catch (e) { console.error(e); } }
    for (let i = 0; i < 4; i++) await Promise.resolve();
    V.frames++;
  };
  // n frames with no capture (time passes, e.g. to let a scene settle)
  V.run = async (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) await V.step(dt); };
})();
