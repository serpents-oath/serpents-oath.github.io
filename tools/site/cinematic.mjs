// Records the launcher's cinematic from the real game (Roy 31.10, the third cut: "the whole launcher is Val's video: wide,
// beautiful regions, Val fighting monsters in the lower right, a word with the villagers, then the bosses"). The shots are
// tools/site/cine.js; the virtual clock (vclock.js) makes every frame exactly 1/fps of game time, so the film is smooth
// however slow the machine.
//
//   node tools/site/cinematic.mjs --out <dir> [--port 9201] [--fps 30] [--shots snow_walk,boar] [--keep] [--frames <dir>]
//        [--poster <frame>] [--kbps 1300] [--encode: no filming, the cuts from the frames already in --frames]
//        [--draft]  a quick look: 10 fps (--small: at half size too), an mp4 and a contact sheet in the frames folder, nothing in --out
//
// It films one 1280x720 master (16:9, the launcher's whole window; the game's own 2x pixel grid) and writes it as
// val-cinematic.webm (VP9), val-cinematic.mp4 (H.264, yuv420p, faststart) and val-cinematic.jpg (the poster), plus a
// smaller val-cinematic-960.mp4 for previews. The film starts and ends in black, so it loops without a jump. No audio.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { args, gameServer, browser, newPage, openGame, grab, kb, FFMPEG } from './common.mjs';

const A = args();
const PORT = +(A.port || 9201);
const DRAFT = !!A.draft;
const OUT = A.out && path.resolve(A.out);
if (!OUT && !DRAFT) { console.error('usage: node tools/site/cinematic.mjs --out <dir> [--port 9201] [--draft] [--shots a,b]'); process.exit(1); }
const FPS = DRAFT ? 10 : +(A.fps || 30);
const W = DRAFT && A.small ? 640 : 1280, H = DRAFT && A.small ? 360 : 720;
const FRAMES = path.resolve(A.frames || path.join(os.tmpdir(), 'so-cine'));
const Q = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&lvl=60&story=ch1&done=c1_card&x=-1126&z=-4034&hour=9.6';
const SET = { set: 'dawn', rarity: 'l', weapon: 'sword1', armour: false }; // the Dawn sword in her hand; her own clothes, so her braids and face show

const ff = (argv) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...argv], { stdio: 'inherit' });

const ENCODE = !!A.encode; // --encode: no filming; the cuts from the frames already in --frames (with their shots.json)
if (!ENCODE) { fs.rmSync(FRAMES, { recursive: true, force: true }); fs.mkdirSync(FRAMES, { recursive: true }); }
const srv = ENCODE ? null : await gameServer(PORT);
const t0 = Date.now();
let total = 0;
const marks = [];
if (ENCODE) {
  const j = JSON.parse(fs.readFileSync(path.join(FRAMES, 'shots.json'), 'utf8'));
  marks.push(...j.marks); total = fs.readdirSync(FRAMES).filter((f) => /^f\d{5}\.jpg$/.test(f)).length;
  console.log(`encoding ${total} frames from ${FRAMES}`);
}
const b = ENCODE ? null : await browser();
if (b) try {
  const { page, cdp, errors } = await newPage(b, W, H, { log: true });
  await openGame(page, PORT, Q);
  console.log(`loaded in ${((Date.now() - t0) / 1000) | 0}s`);
  await page.evaluate(() => window.__vclock.start());
  const list = await page.evaluate(async ([o]) => { const D = await import('/tools/site/cine.js'); window.__D = D; return D.setup(o); }, [{ ...SET, fps: FPS }]);
  const want = A.shots ? String(A.shots).split(',') : null;
  for (let j = 0; j < list.length; j++) {
    if (want && !want.includes(list[j].id)) continue;
    const t1 = Date.now();
    const n = await page.evaluate(async (j) => window.__D.shot(j), j);
    console.log(`== ${list[j].id}: ${n} frames (ready in ${((Date.now() - t1) / 1000) | 0}s)`);
    marks.push([list[j].id, total]);
    for (let i = 0; i < n; i++) {
      await page.evaluate(async ([i, n]) => { await window.__tick?.(i, n); }, [i, n]);
      await page.evaluate((dt) => window.__vclock.step(dt), 1 / FPS);
      await grab(cdp, path.join(FRAMES, `f${String(total++).padStart(5, '0')}.jpg`), 95);
      if (i % 60 === 59) console.log(`  ${i + 1}/${n}, ${((Date.now() - t1) / 1000 / (i + 1)).toFixed(2)} s/frame`);
    }
  }
  if (errors.length) console.log(`page errors: ${errors.length}`);
} finally { await b.close(); srv?.close(); }
if (!ENCODE) {
  console.log(`filmed ${total} frames in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  fs.writeFileSync(path.join(FRAMES, 'shots.json'), JSON.stringify({ fps: FPS, marks }, null, 1));
}

const inp = ['-framerate', String(FPS), '-i', path.join(FRAMES, 'f%05d.jpg')];
if (DRAFT) {
  ff([...inp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', path.join(FRAMES, 'draft.mp4')]);
  ff([...inp, '-vf', `select='not(mod(n\\,${Math.max(1, Math.round(total / 24))}))',scale=426:-2,tile=4x6`, '-frames:v', '1', '-q:v', '4', path.join(FRAMES, 'sheet.jpg')]);
  console.log('draft:', path.join(FRAMES, 'draft.mp4'), path.join(FRAMES, 'sheet.jpg'));
  process.exit(0);
}

// ---------------------------------------------------------------- the cuts, straight from the frames (no lossless master: it runs
// to gigabytes at this size). The launcher downloads these, so the bit rate is capped (--kbps): about 10 MB a minute.
fs.mkdirSync(OUT, { recursive: true });
const KBPS = +(A.kbps || 1300);
const CUTS = [
  { out: 'val-cinematic', vf: 'format=yuv420p', kbps: KBPS, webm: true, poster: true },
  { out: 'val-cinematic-960', vf: 'scale=960:540:flags=area,format=yuv420p', kbps: Math.round(KBPS * .55) },
];
const poster = +(A.poster ?? (marks.length ? marks[marks.length - 1][1] + Math.round(1.4 * FPS) : 0)); // (Polyphemus against the setting sun, unless told)
const res = [];
for (const C of CUTS) {
  const o = path.join(OUT, C.out);
  ff([...inp, '-vf', C.vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-maxrate', C.kbps + 'k', '-bufsize', 2 * C.kbps + 'k', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', '-r', String(FPS), o + '.mp4']);
  res.push([C.out + '.mp4', fs.statSync(o + '.mp4').size]);
  if (C.webm) {
    ff([...inp, '-vf', C.vf, '-c:v', 'libvpx-vp9', '-b:v', Math.round(C.kbps * .85) + 'k', '-maxrate', Math.round(C.kbps * 1.3) + 'k', '-crf', '33', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p', '-an', '-r', String(FPS), o + '.webm']);
    res.push([C.out + '.webm', fs.statSync(o + '.webm').size]);
  }
  if (C.poster) {
    ff(['-i', path.join(FRAMES, `f${String(poster).padStart(5, '0')}.jpg`), '-q:v', '3', o + '.jpg']);
    res.push([C.out + '.jpg', fs.statSync(o + '.jpg').size]);
  }
}
for (const [f, s] of res) console.log(`  ${f}  ${kb(s)}`);
if (!A.keep) fs.rmSync(FRAMES, { recursive: true, force: true });
