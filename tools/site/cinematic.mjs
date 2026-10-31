// Records the launcher's cinematic from the real game (Roy 31.10: "a battle scene of Val, as cinematic as possible: her
// walking in the snow, then the desert, then the forests, fighting bosses"). The shots are tools/site/cine.js; the
// virtual clock (vclock.js) makes every frame exactly 1/fps of game time, so the film is smooth however slow the machine.
//
//   node tools/site/cinematic.mjs --out <dir> [--port 9201] [--fps 30] [--shots snow_a,boar] [--keep] [--frames <dir>]
//        [--draft]  a quick look: 10 fps at half size, an mp4 and a contact sheet in the frames folder, nothing in --out
//
// It films one 1280x960 master (the game's own 2x pixel grid) and cuts it three ways, each as .webm (VP9), .mp4 (H.264,
// yuv420p, faststart) and a .jpg poster:
//   val-cinematic.*          720x960 (3:4), the launcher's panel (the centre of the master)
//   val-cinematic-540x720.*  the same, smaller
//   val-cinematic-1280x720.* 16:9 for the site (the master's middle band)
// The film starts and ends in black, so it loops gently. No audio.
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
const W = DRAFT ? 640 : 1280, H = DRAFT ? 480 : 960; // (the draft: half the master, the same framing)
const FRAMES = path.resolve(A.frames || path.join(os.tmpdir(), 'so-cine'));
const Q = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&lvl=60&story=ch1&done=c1_card&x=-1126&z=-4034&hour=9.6';
const SET = { set: 'dawn', rarity: 'l', weapon: 'sword1', armour: false }; // the Dawn sword in her hand; her own clothes, so her braids and face show

const ff = (argv) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...argv], { stdio: 'inherit' });

fs.rmSync(FRAMES, { recursive: true, force: true }); fs.mkdirSync(FRAMES, { recursive: true });
const srv = await gameServer(PORT);
const t0 = Date.now();
let total = 0;
const marks = [];
const b = await browser();
try {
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
console.log(`filmed ${total} frames in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
fs.writeFileSync(path.join(FRAMES, 'shots.json'), JSON.stringify({ fps: FPS, marks }, null, 1));

const inp = ['-framerate', String(FPS), '-i', path.join(FRAMES, 'f%05d.jpg')];
if (DRAFT) {
  ff([...inp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', path.join(FRAMES, 'draft.mp4')]);
  ff([...inp, '-vf', `select='not(mod(n\\,${Math.max(1, Math.round(total / 24))}))',scale=320:-2,tile=6x4`, '-frames:v', '1', '-q:v', '4', path.join(FRAMES, 'sheet.jpg')]);
  console.log('draft:', path.join(FRAMES, 'draft.mp4'), path.join(FRAMES, 'sheet.jpg'));
  process.exit(0);
}

// ---------------------------------------------------------------- the three cuts, straight from the frames (no lossless master: it
// runs to gigabytes at this size)
fs.mkdirSync(OUT, { recursive: true });
const CUTS = [
  { out: 'val-cinematic', vf: `crop=720:960:${(W - 720) / 2}:0`, kbps: 1250 },
  { out: 'val-cinematic-540x720', vf: `crop=720:960:${(W - 720) / 2}:0,scale=540:720:flags=area`, kbps: 900 },
  { out: 'val-cinematic-1280x720', vf: `crop=1280:720:0:${(H - 720) / 2}`, kbps: 1400 },
];
const poster = +(A.poster ?? (marks.length ? marks[marks.length - 1][1] + Math.round(1.4 * FPS) : 0)); // (Polyphemus against the setting sun, unless told)
const res = [];
for (const C of CUTS) {
  const o = path.join(OUT, C.out), vf = `${C.vf},format=yuv420p`;
  ff([...inp, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-maxrate', C.kbps + 'k', '-bufsize', 2 * C.kbps + 'k', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', '-r', String(FPS), o + '.mp4']);
  ff([...inp, '-vf', vf, '-c:v', 'libvpx-vp9', '-b:v', C.kbps + 'k', '-maxrate', Math.round(C.kbps * 1.5) + 'k', '-crf', '32', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p', '-an', '-r', String(FPS), o + '.webm']);
  ff(['-i', path.join(FRAMES, `f${String(poster).padStart(5, '0')}.jpg`), '-vf', C.vf.replace('flags=area', 'flags=lanczos'), '-q:v', '3', o + '.jpg']);
  for (const e of ['.webm', '.mp4', '.jpg']) res.push([C.out + e, fs.statSync(o + e).size]);
}
for (const [f, s] of res) console.log(`  ${f}  ${kb(s)}`);
if (!A.keep) fs.rmSync(FRAMES, { recursive: true, force: true });
