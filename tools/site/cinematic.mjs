// Records the launcher's cinematic from the real game (Roy 31.10, the fourth cut: "the video in the launcher is lacking in
// quality... it feels very low-level, and the fights are also low-level"). The shots are tools/site/cine.js; the virtual
// clock (vclock.js) makes every frame exactly 1/fps of game time, so the film is smooth however slow the machine.
//
//   node tools/site/cinematic.mjs --out <dir> [--port 9201] [--fps 60] [--ss 1] [--msaa 4] [--nofxaa] [--shots snow,boar]
//        [--work <dir>] [--encode: no filming, the cuts from the shot files already in --work] [--poster <seconds>] [--kbps 3600]
//        [--draft [--small] [--fps 12]]  a quick look: 960x540 (640x360), draft.mp4 and sheet.jpg in --work (with --shots: a
//        sheet per shot), nothing in --out
//
// Picture: the page is 1920x1080 with the game's finest grid (one game pixel per screen pixel, ?lk=px:1; the game's own
// default is 2, which put the third cut on a 640x360 grid), its highest tier (gfx=high: the full grass, the full draw
// distance, small things casting shadows), a 4096 shadow map with filtered edges, 16x anisotropy, the post pass's colour
// bands three times finer (levels 120: no stepped sky), 4x MSAA on the world and an FXAA pass after the outlines
// (cine.js antialias). --ss 2 draws it at 3840x2160 and takes it down with lanczos instead (a true supersample: about four
// times the time, ~10 s a frame on the shared software renderer, so not the default). Each frame is grabbed from the
// compositor and piped straight into ffmpeg, which keeps each shot near-lossless (x264 crf 9, 4:4:4) in --work: no stills
// on disk. Cuts: val-cinematic.webm (VP9, two passes, constrained quality), val-cinematic.mp4 (H.264 High, two passes,
// faststart) and val-cinematic.jpg (the poster), all 1920x1080 at 60 fps. A whisper of temporal grain goes in before the
// encode so the soft gradients (sky, snow, dusk) dither instead of banding into blocks. The film starts and ends in black,
// so it loops without a jump. No audio.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, execFileSync } from 'child_process';
import { args, gameServer, browser, openGame, kb, FFMPEG, HERE } from './common.mjs';

const A = args();
const PORT = +(A.port || 9201);
const DRAFT = !!A.draft;
const OUT = A.out && path.resolve(A.out);
if (!OUT && !DRAFT) { console.error('usage: node tools/site/cinematic.mjs --out <dir> [--fps 60] [--ss 2] [--draft] [--shots a,b]'); process.exit(1); }
const FPS = DRAFT ? +(A.fps || 15) : +(A.fps || 60);
const SS = DRAFT ? 1 : +(A.ss || 1);
const W = DRAFT ? (A.small ? 640 : 960) : 1920, H = DRAFT ? (A.small ? 360 : 540) : 1080;
const WORK = path.resolve(A.work || path.join(os.tmpdir(), 'so-cine'));
// the look for the film: one game px per device px, the outlines as wide (in output px) as the game's own at 1080p (1 game px
// at 2 device px), the post pass's colour bands three times finer, a 4096 filtered shadow map
const LK = A.lk || `px:1,olw:${(2 * SS * (DRAFT ? .5 : 1)).toFixed(2)},outlinePx:${(1.6 * SS * (DRAFT ? .5 : 1)).toFixed(2)},levels:120,shadow:4096,pcf:1`;
const Q = `play=1&nohow=1&nosave=1&gfx=high&fullres&god=1&lang=en&lvl=60&story=ch1&done=c1_card&x=-1126&z=-4034&hour=9.6&lk=${LK}`;
const SET = { set: 'dawn', rarity: 'l', weapon: 'sword1', armour: false }; // the Dawn sword in her hand; her own clothes, so her braids and face show

const ff = (argv) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...argv], { stdio: 'inherit' });
const FROM = +(A.from || 0); // --from N (with one shot in --shots): run its first N frames undrawn and film the rest into shot-<id>-from<N>.mkv
const shotFile = (id, from = 0) => path.join(WORK, from ? `shot-${id}-from${from}.mkv` : `shot-${id}.mkv`);

// one shot's frames, piped as JPEG (q 96) into ffmpeg, which scales them down and keeps them near-lossless
function shotSink(id) {
  const vf = `scale=${W}:${H}:flags=lanczos+accurate_rnd+full_chroma_int`;
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-vf', vf, '-c:v', 'libx264', '-preset', DRAFT ? 'ultrafast' : 'fast', '-crf', DRAFT ? '18' : '9', '-rc-lookahead', '10', '-threads', '2',
    '-pix_fmt', DRAFT ? 'yuv420p' : 'yuv444p', '-r', String(FPS), shotFile(id, FROM)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
  return {
    write: (buf) => new Promise((res) => { if (p.stdin.write(buf)) res(); else p.stdin.once('drain', res); }),
    end: async () => { p.stdin.end(); await done; },
  };
}

const ENCODE = !!A.encode;
fs.mkdirSync(WORK, { recursive: true });
const t0 = Date.now();
let list = null;
if (!ENCODE) {
  const srv = await gameServer(PORT);
  const b = await browser();
  try {
    const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SS });
    const errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('  PAGEERROR', String(e.stack || e).slice(0, 300)); });
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('  console.error', m.text().slice(0, 240)); else if (m.text().startsWith('[site]')) console.log(' ', m.text()); });
    await page.addInitScript({ path: path.join(HERE, 'vclock.js') });
    const cdp = await page.context().newCDPSession(page);
    await openGame(page, PORT, Q);
    console.log(`loaded in ${((Date.now() - t0) / 1000) | 0}s`);
    await page.evaluate(() => window.__vclock.start());
    list = await page.evaluate(async ([o]) => { const D = await import('/tools/site/cine.js'); window.__D = D; return D.setup(o); }, [{ ...SET, fps: FPS, msaa: A.msaa != null ? +A.msaa : 4, fxaa: !A.nofxaa }]);
    fs.writeFileSync(path.join(WORK, 'shots.json'), JSON.stringify({ fps: FPS, list }, null, 1));
    const want = A.shots ? String(A.shots).split(',') : null;
    for (let j = 0; j < list.length; j++) {
      if (want && !want.includes(list[j].id)) continue;
      const t1 = Date.now();
      const n = await page.evaluate(async (j) => window.__D.shot(j), j);
      console.log(`== ${list[j].id}: ${n} frames (ready in ${((Date.now() - t1) / 1000) | 0}s)`);
      const sink = shotSink(list[j].id);
      const t2 = Date.now();
      for (let i = 0; i < n; i++) {
        if (i < FROM) { // the same game frames, nothing drawn or grabbed: the film picks up exactly where a crashed run left off
          await page.evaluate(async ([i, n, dt]) => { window.__vclock.skipDraw = true; await window.__tick?.(i, n); await window.__vclock.step(dt); }, [i, n, 1 / FPS]);
          continue;
        }
        await page.evaluate(async ([i, n, dt]) => { window.__vclock.skipDraw = false; await window.__tick?.(i, n); await window.__vclock.step(dt); }, [i, n, 1 / FPS]);
        const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: DRAFT ? 85 : 96, optimizeForSpeed: false });
        await sink.write(Buffer.from(r.data, 'base64'));
        if (i % 60 === 59) console.log(`  ${list[j].id} ${i + 1}/${n}, ${((Date.now() - t2) / 1000 / (i + 1 - FROM)).toFixed(2)} s/frame`);
      }
      await sink.end();
    }
    if (errors.length) console.log(`page errors: ${errors.length}`);
  } finally { await b.close(); srv?.close(); }
  console.log(`filmed in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
}
list = list || JSON.parse(fs.readFileSync(path.join(WORK, 'shots.json'), 'utf8')).list;
if (A.shots && !ENCODE) { // only some shots filmed: a contact sheet of each, no master
  for (const id of String(A.shots).split(',')) ff(['-i', shotFile(id, FROM), '-vf', `fps=3,scale=320:-2,tile=4x6`, '-frames:v', '1', '-q:v', '3', path.join(WORK, `sheet-${id}.jpg`)]);
  console.log('sheets done'); process.exit(0);
}

// ---------------------------------------------------------------- the shots joined into one master (still near-lossless)
const files = list.map((s) => shotFile(s.id));
for (const f of files) if (!fs.existsSync(f)) { console.error('missing', f); process.exit(1); }
const cat = path.join(WORK, 'concat.txt');
fs.writeFileSync(cat, files.map((f) => `file '${f}'`).join('\n'));
const master = path.join(WORK, 'master.mkv');
ff(['-f', 'concat', '-safe', '0', '-i', cat, '-c', 'copy', master]);
const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', master]).toString().trim();
console.log(`master ${dur.toFixed(2)} s`);

if (DRAFT) {
  ff(['-i', master, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', path.join(WORK, 'draft.mp4')]);
  ff(['-i', master, '-vf', `fps=${16 / dur},scale=480:-2,tile=4x4`, '-frames:v', '1', '-q:v', '3', path.join(WORK, 'sheet.jpg')]);
  console.log('draft:', path.join(WORK, 'draft.mp4'), path.join(WORK, 'sheet.jpg'));
  process.exit(0);
}

// ---------------------------------------------------------------- the cuts
fs.mkdirSync(OUT, { recursive: true });
const o = path.join(OUT, 'val-cinematic');
const KBPS = +(A.kbps || 3600); // VP9's average: ~27 MB a minute at 1080p60
const GRAIN = 'noise=c0s=2:c1s=1:c2s=1:allf=t'; // a whisper of moving grain: gradients dither instead of banding
const vf = `${GRAIN},format=yuv420p`;
const pass = path.join(WORK, 'pass');
ff(['-i', master, '-vf', vf, '-c:v', 'libvpx-vp9', '-b:v', KBPS + 'k', '-minrate', Math.round(KBPS * .5) + 'k', '-maxrate', Math.round(KBPS * 1.6) + 'k', '-crf', '24', '-row-mt', '1', '-tile-columns', '2', '-g', String(FPS * 4),
  '-pass', '1', '-passlogfile', pass, '-deadline', 'good', '-cpu-used', '4', '-an', '-f', 'null', '-']);
ff(['-i', master, '-vf', vf, '-c:v', 'libvpx-vp9', '-b:v', KBPS + 'k', '-minrate', Math.round(KBPS * .5) + 'k', '-maxrate', Math.round(KBPS * 1.6) + 'k', '-crf', '24', '-row-mt', '1', '-tile-columns', '2', '-g', String(FPS * 4),
  '-pass', '2', '-passlogfile', pass, '-deadline', 'good', '-cpu-used', '1', '-auto-alt-ref', '1', '-lag-in-frames', '25', '-aq-mode', '2', '-an', o + '.webm']);
const K264 = +(A.kbps264 || Math.round(KBPS * 1.15));
for (const p of [1, 2]) {
  ff(['-i', master, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-b:v', K264 + 'k', '-maxrate', Math.round(K264 * 1.8) + 'k', '-bufsize', Math.round(K264 * 3) + 'k',
    '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p', '-g', String(FPS * 4), '-aq-mode', '3', '-pass', String(p), '-passlogfile', pass + '264',
    '-movflags', '+faststart', '-an', ...(p === 1 ? ['-f', 'null', '-'] : [o + '.mp4'])]);
}
const posterT = +(A.poster ?? (dur - 7.2)); // (Polyphemus against the setting sun, unless told)
ff(['-ss', String(posterT), '-i', master, '-frames:v', '1', '-vf', 'format=yuvj444p', '-q:v', '2', o + '.jpg']);
for (const f of ['.webm', '.mp4', '.jpg']) console.log(`  val-cinematic${f}  ${kb(fs.statSync(o + f).size)}`);
for (const f of fs.readdirSync(WORK)) if (f.startsWith('pass')) fs.rmSync(path.join(WORK, f));
