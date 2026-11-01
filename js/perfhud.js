// Perf (Roy 31.10: "70-90 FPS in the city ... we need to understand why"): the performance overlay. F3 (or ?perf in the
// address) shows it in the top corner, F3 again hides it; the choice is kept on this computer. Twice a second it shows:
//   FPS and frame time (the time between frames), the game's own work per frame (main.js loop, mean / worst),
//   draw calls and triangles of the last frame (the main view and the shadow pass), the render grid and quality tier,
//   other players in sight (full figures / baked figures), shader programs, geometries, textures, JS memory.
// Costs nothing while hidden but two performance.now() calls a frame.
import { renderHooks, GFX } from './render.js';

const KEY = 'so_perfhud';
let on = false, el = null, g = null;
let t0 = 0, frames = 0, work = 0, worst = 0, gap = 0, lastT = 0, calls = 0, tris = 0;
const want = () => { try { return /[?&]perf\b/.test(location.search) || localStorage.getItem(KEY) === '1'; } catch { return false; } };

export function installPerfHud(game) {
  g = game;
  addEventListener('keydown', (e) => { if (e.code === 'F3' && !e.repeat) { e.preventDefault(); toggle(); } });
  // the main view's draw calls (the shadow pass included): read right after its render, before the post pass resets them
  renderHooks.post.push((R) => { if (on && R === g.R) { const i = R.renderer.info.render; calls = i.calls; tris = i.triangles; } });
  if (want()) toggle(true);
  return { toggle, get on() { return on; } };
}
export function toggle(v = !on) {
  on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage off */ }
  if (on && !el) {
    el = document.createElement('div'); el.id = 'perfhud'; el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:99999;pointer-events:none;font:12px/1.35 ui-monospace,Consolas,monospace;color:#e8f0d8;background:rgba(10,12,16,.72);padding:5px 9px;border-radius:5px;white-space:pre;direction:ltr;text-align:left';
    document.body.appendChild(el);
  }
  if (el) el.hidden = !on;
  t0 = performance.now(); frames = work = worst = gap = 0;
}
// main.js loop: called at the end of every frame with the time the frame started
export function perfFrame(start) {
  if (!on) return;
  const now = performance.now(), w = now - start;
  frames++; work += w; if (w > worst) worst = w; if (lastT) gap = Math.max(gap, now - lastT); lastT = now;
  if (now - t0 < 500) return;
  const dt = (now - t0) / frames, R = g.R, info = R?.renderer.info, mem = performance.memory;
  const L = globalThis.__rt?.layer, A = L?.avatars, shown = A ? A.shown() : [], lod = shown.filter((a) => a.lod > 0).length;
  el.textContent =
    `${(1000 / dt).toFixed(0).padStart(3)} FPS  ${dt.toFixed(1)} ms/frame  (worst gap ${gap.toFixed(0)} ms)\n` +
    `game work ${(work / frames).toFixed(1)} ms  (worst ${worst.toFixed(1)})\n` +
    `draw calls ${calls}  triangles ${(tris / 1000).toFixed(0)}k\n` +
    `grid ${R?.w}x${R?.h}  quality ${GFX.setting}${GFX.setting === 'auto' ? '/' + GFX.tier + ' ' + Math.round((GFX.load ?? 1) * 100) + '%' : ''}\n` +
    (A ? `players in sight ${shown.length}  (full ${shown.length - lod}, far ${lod})  listed ${globalThis.__rt.players().size}\n` : '') +
    `programs ${info?.programs?.length ?? '?'}  geometries ${info?.memory.geometries}  textures ${info?.memory.textures}` +
    (mem ? `\nJS memory ${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : '');
  t0 = now; frames = work = worst = gap = 0;
}
