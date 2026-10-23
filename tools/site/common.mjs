// Shared helpers for the site generators (record.mjs, wiki-gen.mjs): a static server for the game, a headless
// Chromium (swiftshader) with the virtual clock (vclock.js), and ffmpeg encoding of seamless loops.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { execFileSync } from 'child_process';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const GAME = path.resolve(HERE, '..', '..'); // the game repo (this file is tools/site/common.mjs)

// ---------------------------------------------------------------- arguments: --key value | --flag
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1]; if (v == null || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; } }
    else o._.push(a);
  }
  return o;
}

// ---------------------------------------------------------------- playwright-core, wherever it is
export async function playwright() {
  const tries = [process.env.PLAYWRIGHT_CORE, 'playwright-core', '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs'].filter(Boolean);
  for (const t of tries) {
    try { return await import(t.startsWith('/') ? pathToFileURL(t).href : t); } catch (e) { /* next */ }
  }
  throw new Error('playwright-core not found: set PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs');
}

// ---------------------------------------------------------------- a static server for the game folder
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.txt': 'text/plain' };
export function serve(root, port) {
  return new Promise((res, rej) => {
    const srv = http.createServer((req, out) => {
      try {
        const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        let f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
        if (!f.startsWith(root)) { out.statusCode = 403; return out.end(); }
        if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { out.statusCode = 404; return out.end('not found'); }
        out.setHeader('Content-Type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream');
        out.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(f).pipe(out);
      } catch (e) { out.statusCode = 500; out.end(String(e)); }
    });
    srv.on('error', rej);
    srv.listen(port, () => res(srv));
  });
}
// serve the game on `port`, or use a server already there (e.g. python3 -m http.server)
export async function gameServer(port) {
  try { return await serve(GAME, port); } catch (e) {
    if (e.code === 'EADDRINUSE') { console.log(`port ${port} is taken: using the server already there (it must serve ${GAME})`); return null; }
    throw e;
  }
}

// ---------------------------------------------------------------- the browser
export async function browser() {
  const { chromium } = await playwright();
  return chromium.launch({
    executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars'],
  });
}
export async function newPage(b, w, h, { vclock = true, log = false } = {}) {
  const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('  PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('  console.error', m.text().slice(0, 240)); else if (log && m.text().startsWith('[site]')) console.log(' ', m.text()); });
  if (vclock) await page.addInitScript({ path: path.join(HERE, 'vclock.js') });
  const cdp = await page.context().newCDPSession(page);
  return { page, cdp, errors };
}
// open the game with dev params and wait until V is in the world
export async function openGame(page, port, query, timeout = 600000) {
  await page.goto(`http://localhost:${port}/index.html?${query}`, { waitUntil: 'commit', timeout: 0 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout, polling: 500 });
}
// one jpeg of the page as it is now (CDP: playwright's own screenshot waits on requestAnimationFrame, which the virtual clock holds)
export async function grab(cdp, file, quality = 94) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- ffmpeg
export const FFMPEG = process.env.FFMPEG || '/usr/bin/ffmpeg';
function ff(argv) { execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...argv], { stdio: 'inherit' }); }
// frames dir (f00000.jpg ...): `n` frames of loop plus `x` more that crossfade into the loop's start, so it repeats seamlessly.
// Writes <out>.mp4 (H.264), <out>.webm (VP9) and <out>.jpg (poster), scaled to w x h. Quality is constant (crf) but
// capped at kbps on average, so a busy scene (all that grass) can't blow the file up.
export function encodeLoop(dir, out, { fps, n, x = 0, w, h, crf264 = 27, crfVp9 = 38, kbps = 2000, poster = 0, posterQ = 4 }) {
  const inp = ['-framerate', String(fps), '-i', path.join(dir, 'f%05d.jpg')];
  const sc = `scale=${w}:${h}:flags=lanczos,format=yuv420p`;
  const fc = x > 0
    ? `[0]split=3[a][b][c];[a]trim=start_frame=0:end_frame=${x},setpts=PTS-STARTPTS,format=yuv444p[head];` +
      `[b]trim=start_frame=${n}:end_frame=${n + x},setpts=PTS-STARTPTS,format=yuv444p[tail];` +
      `[c]trim=start_frame=${x}:end_frame=${n},setpts=PTS-STARTPTS,format=yuv444p[mid];` +
      `[tail][head]blend=all_expr='A*(1-(N+0.5)/${x})+B*((N+0.5)/${x})'[mix];[mix][mid]concat=n=2:v=1,${sc}[v]`
    : `[0]trim=start_frame=0:end_frame=${n},setpts=PTS-STARTPTS,${sc}[v]`;
  const master = out + '.master.mkv'; // lossless, then the two web encodes from it
  ff([...inp, '-filter_complex', fc, '-map', '[v]', '-r', String(fps), '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '0', '-pix_fmt', 'yuv420p', master]);
  ff(['-i', master, '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', String(crf264), '-maxrate', kbps + 'k', '-bufsize', 2 * kbps + 'k', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out + '.mp4']);
  ff(['-i', master, '-c:v', 'libvpx-vp9', '-b:v', kbps + 'k', '-crf', String(crfVp9), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p', '-an', out + '.webm']);
  fs.unlinkSync(master);
  const pf = Math.max(0, Math.min(n - 1, poster | 0));
  ff(['-i', path.join(dir, `f${String(pf).padStart(5, '0')}.jpg`), '-vf', `scale=${w}:${h}:flags=lanczos`, '-q:v', String(posterQ), out + '.jpg']);
  return ['.mp4', '.webm', '.jpg'].map((e) => [path.basename(out + e), fs.statSync(out + e).size]);
}
export const kb = (n) => (n / 1024).toFixed(0) + ' KB';
