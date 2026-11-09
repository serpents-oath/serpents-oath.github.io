// Movement V2 test kit (tests/movement_v2.mjs, tests/movement_baseline.mjs): a static server for the branch, a headless game on a
// flat, empty test zone with the loop paused, and an in-page harness (window.__M) that steps the player by hand at any fixed
// frame time, so every number is deterministic and independent of the machine's speed (same idea as tests/r33_physics.mjs).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
export const serve = (port, root = ROOT) => new Promise((r) => {
  const s = http.createServer(async (req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  s.listen(port, () => r(s));
});

let pass = 0, fail = 0;
export const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
export const tally = () => ({ pass, fail });

export async function launch(port, query = '') {
  const { chromium } = await import(PW);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errors.push(m.text()); console.log('console.error', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${port}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&god=1&story=ch1&rain=0${query}`);
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
  await page.waitForTimeout(2500);
  return { browser, page, errors };
}

// the in-page harness: a flat, clear test zone, the loop paused (the tests step her by hand)
export async function harness(page) {
  await page.evaluate(async () => {
    const g = __g, W = g.world;
    window.__MV = await import('./js/movement.js');
    g.updaters.push({ fn: () => { g.cutscene = null; } });
    const p = g.player;
    let best = null;
    for (let r = 0; r < 220 && !best; r += 12) for (let a = 0; a < 16; a++) {
      const x = p.pos.x + Math.sin(a / 16 * 6.283) * r, z = p.pos.z + Math.cos(a / 16 * 6.283) * r;
      let okp = true;
      for (let k = 0; k < 12 && okp; k++) { const b = k / 12 * 6.283, xx = x + Math.sin(b) * 40, zz = z + Math.cos(b) * 40; if (W.waterLevel(xx, zz) != null || W.depthAt(xx, zz) > 0) okp = false; }
      if (okp && W.waterLevel(x, z) == null && !g.townAt?.(x, z, 30)) { best = { x, z }; break; }
    }
    best ||= { x: p.pos.x, z: p.pos.z };
    await g.teleport(best.x, best.z);
    const base = W.ground(best.x, best.z), orig = W.ground.bind(W), Z = { x: best.x, z: best.z, base, R: 45 };
    W.ground = (x, z) => { const dx = x - Z.x, dz = z - Z.z; return dx * dx + dz * dz < Z.R * Z.R ? Z.base : orig(x, z); }; // flat
    const off = [];
    for (const a of W.collide.map.values()) for (const c of a) if (!c.off && Math.hypot(c.x - Z.x, c.z - Z.z) < Z.R + (c.R || 0)) { c.off = true; off.push(c); }
    for (const e of g.enemies) e.pos.x += 500;
    const M = window.__M = {
      Z, off,
      ctl: (mx, my, o = {}) => Object.assign({ move: { x: mx, y: my }, attack: false, dodge: false, block: false, aim: null, sprint: false, attackHeld: false, attackCancel: false }, o),
      mv: (on) => { __MV.MV.on = !!on; },
      place(x = Z.x, z = Z.z, facing = 0) { const q = g.player; q.pos.set(x, 0, z); q.snapGround(); q.facing = facing; q.iceV = null; q.knock.set(0, 0, 0); q._vert = null; q._mv2 = null; g.time += .5; q.update(1 / 60, M.ctl(0, 0)); g.time += 1 / 60; q.iceV = null; q._mv2 = null; },
      // n frames of dt; f(i) -> [mx, my, opts]; returns per-frame records
      run(n, dt, f) {
        const q = g.player, rec = [];
        for (let i = 0; i < n; i++) {
          const [a, b, oo] = f(i); const c = M.ctl(a, b, oo || {});
          const x0 = q.pos.x, z0 = q.pos.z;
          q.update(dt, c); g.time += dt;
          const gait = q.rig._gait;
          rec.push({ t: (i + 1) * dt, x: q.pos.x, z: q.pos.z, v: Math.hypot(q.pos.x - x0, q.pos.z - z0) / dt, vx: (q.pos.x - x0) / dt, vz: (q.pos.z - z0) / dt, f: q.facing, mov: !!q.anim.moving, run: !!q.anim.run, ph: q.rig.phase, G: gait ? { v: gait.v, X: gait.X, D: gait.D, w: gait.w } : null, lean: q.anim.lean ? { x: q.anim.lean.x, z: q.anim.lean.z } : null });
        }
        return rec;
      },
    };
    M.place();
    g.paused = true;
  });
}
