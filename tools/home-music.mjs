// The launcher's music (Roy 19.11: "it must also be the song in the LAUNCHER"): the game's own home-screen song
// (js/audio.js HOME_MUSIC, 'home_a': F major, 66 bpm, lyre / kithara / aulos / choir / frame drum) rendered offline with
// the game's own AudioEngine (as heard in the game: its master compressor, limiter and reverb) through an
// OfflineAudioContext in the pre-installed Chromium, and encoded with ffmpeg to Vorbis as a seamless loop:
//   node tools/home-music.mjs [--out launcher/app/ui/assets/home.ogg] [--q 3] [--wav <file.wav>]
// The loop is the song's whole cycle as the game plays it: the 26-bar song (416 steps) comes round four times, each time
// in its next shape (audio.js SHAPES: as written, the quiet verse, up a fourth, as written), so 104 bars, 378.2 s.
// Seamless: the song is started two bars before the cycle's end (its fourth shape), so the kept window (the next four
// passes) begins with the previous pass's tails ringing, exactly as when the loop comes round; the first 50 ms (before the first note, only
// tails) cross-fade from the render's own continuation past the window's end, so the end flows into the start.
// Mastering as tools/trailer-music.mjs: peaks normalised to -1 dBFS (a lookahead limiter only if something sticks out).
// Needs playwright-core (PW_CORE) and Chromium (CHROMIUM), as tests/jobs_testkit.mjs; ffmpeg with libvorbis.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const CHROMIUM = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = path.resolve(opt('--out', path.join(ROOT, 'launcher', 'app', 'ui', 'assets', 'home.ogg')));
const WAV = opt('--wav', null);
const Q = opt('--q', '3');
const SR = 48000, PASSES = 4, PRE = .06, XF = .05; // window starts 60 ms before the downbeat; 50 ms seam cross-fade
const LEAD = 32; // steps rendered before the window (the cycle's last two bars, 7.3 s): their tails ring into its start

// a tiny static server for the repo (ES modules do not load over file://)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// runs in the page: renders the song from two bars before the kept window to just past its end; leaves the channels on
// window.__home and returns where the window starts and how long it is (samples)
async function homeRender(SR, PASSES, PRE, XF, LEAD) {
  const A = await import('/js/audio.js');
  const name = A.HOME_MUSIC, def = A.SONGS[name], dt = 60 / def.bpm / 4, pass = def.len * dt;
  const T0 = .08; // play(): the song's first step sits 80 ms after the clock it was started at
  const W0 = T0 + LEAD * dt - PRE, LEN = PASSES * pass, total = W0 + LEN + XF + .2;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * SR), SR), e = new A.AudioEngine();
  e.init({ ctx, offline: true });
  e.play(name, { fade: .05, from: 'top' });
  e.song.step = PASSES * def.len - LEAD; // the cycle's last bars first (its fourth shape): the window then opens on the first
  // scheduled as the live engine does, a little ahead at a time (ctx.suspend), so the page never holds the whole song's nodes
  const STEP = 2;
  for (let t = STEP; t < total; t += STEP) ctx.suspend(t).then(() => { e.tick(STEP + .5); ctx.resume(); });
  e.tick(STEP + .5);
  const buf = await ctx.startRendering();
  window.__home = { L: buf.getChannelData(0), R: buf.getChannelData(1) };
  return { name, bpm: def.bpm, steps: def.len, bars: def.len / 16 * PASSES, w0: Math.round(W0 * SR), len: Math.round(LEN * SR), xf: Math.round(XF * SR), total: buf.length };
}

function limit(L, R, ceil, sr) { // as tools/trailer-music.mjs: lookahead brickwall, 4 ms lookahead, 60 ms release
  const la = Math.round(.004 * sr), rel = Math.exp(-1 / (.06 * sr)), n = L.length, g = new Float32Array(n);
  let env = 1;
  for (let i = 0; i < n; i++) {
    let peak = 0; for (let j = i; j < Math.min(n, i + la); j++) { const p = Math.max(Math.abs(L[j]), Math.abs(R[j])); if (p > peak) peak = p; }
    const want = peak > ceil ? ceil / peak : 1;
    env = want < env ? want : env + (want - env) * (1 - rel);
    g[i] = env;
  }
  for (let i = 0; i < n; i++) { L[i] *= g[i]; R[i] *= g[i]; }
}
function wav(file, L, R, sr) {
  const n = L.length, data = Buffer.alloc(n * 8), h = Buffer.alloc(44);
  for (let i = 0; i < n; i++) { data.writeFloatLE(L[i], i * 8); data.writeFloatLE(R[i], i * 8 + 4); }
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (err) => console.error('page error', err.message));
  await page.goto(BASE + '/tools/audio-render.html');
  console.log('rendering...');
  const t0 = Date.now();
  const info = await page.evaluate(`(${homeRender.toString()})(${SR}, ${PASSES}, ${PRE}, ${XF}, ${LEAD})`);
  console.log(`${info.name}: ${info.bpm} bpm, ${info.steps / 16} bars a pass, loop ${info.bars} bars = ${(info.len / SR).toFixed(3)} s; rendered ${(info.total / SR).toFixed(1)} s in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const fetch = async (ch, from, n) => { // in 15 s slices as base64 float32
    const out = new Float32Array(n), step = SR * 15;
    for (let at = 0; at < n; at += step) {
      const b64 = await page.evaluate(([c, a, s]) => { const v = window.__home[c].subarray(a, a + s); const u = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let str = ''; for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(str); }, [ch, from + at, Math.min(step, n - at)]);
      const buf = Buffer.from(b64, 'base64'); out.set(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), at);
    }
    return out;
  };
  const chans = [];
  for (const c of ['L', 'R']) {
    const w = await fetch(c, info.w0, info.len), past = await fetch(c, info.w0 + info.len, info.xf);
    for (let i = 0; i < info.xf; i++) { const k = i / info.xf; w[i] = past[i] * (1 - k) + w[i] * k; } // the seam
    chans.push(w);
  }
  const [L, R] = chans;
  let peak = 0; for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const ceil = Math.pow(10, -1 / 20), pre = ceil / peak;
  for (let i = 0; i < L.length; i++) { L[i] *= pre; R[i] *= pre; }
  limit(L, R, ceil, SR); // (a no-op after the normalisation; kept as the guard)
  let p2 = 0, sq = 0; for (let i = 0; i < L.length; i++) { p2 = Math.max(p2, Math.abs(L[i]), Math.abs(R[i])); sq += (L[i] * L[i] + R[i] * R[i]) / 2; }
  const db = (x) => (20 * Math.log10(Math.max(1e-9, x))).toFixed(1);
  const seam = Math.max(Math.abs(L[0] - L[L.length - 1]), Math.abs(R[0] - R[R.length - 1]));
  console.log(`raw peak ${db(peak)} dBFS; mastered peak ${db(p2)} dBFS rms ${db(Math.sqrt(sq / L.length))} (gain x${pre.toFixed(2)}); seam step ${seam.toFixed(4)}`);
  const tmp = WAV ? path.resolve(WAV) : path.join(process.env.TMPDIR || '/tmp', 'home-music.wav');
  wav(tmp, L, R, SR);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', Q, OUT]);
  console.log(`wrote ${OUT} (${(fs.statSync(OUT).size / 1048576).toFixed(2)} MB)`);
  if (!WAV) fs.rmSync(tmp, { force: true });
} finally { await browser.close(); server.close(); }
