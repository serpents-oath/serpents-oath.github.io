// Preview of the skill VFX look (Roy 07.11 "reference look"): a headless run that casts representative skills of each class at the
// gameplay camera distance, on a pinned wolf, under the virtual clock (one frame = 1/30 s, so the slow machine does not matter),
// and writes a contact sheet (png) and a short clip (webm). Run it once on the tree before the change and once after:
//   node tests/skillvfx_preview.mjs --tag before --root <unpacked pre-change tree> --out /mnt/project-files/serpents-oath/previews
//   node tests/skillvfx_preview.mjs --tag after  --out /mnt/project-files/serpents-oath/previews
//   --port N (default random 9700-9899)  --hour 18  --clip 0 (skip the webm)  --frames <dir> (keep the frames)
// The sheet: four columns of classes (warrior, archer, rogue, wizard), four skills each, two moments a skill (0.2 s and 0.4 s
// after the press), a 200 x 150 crop round the hero, nearest-neighbour doubled by the sheet's own encoder (python PIL, optional).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { args, serve, browser, newPage, openGame, FFMPEG } from '../tools/site/common.mjs';

const A = args(), ROOT = path.resolve(A.root || path.join(path.dirname(new URL(import.meta.url).pathname), '..'));
const PORT = +(A.port || 9700 + Math.floor(Math.random() * 200)), TAG = A.tag || 'after', OUT = path.resolve(A.out || os.tmpdir()), HOUR = A.hour || 18;
const FRAMES = path.resolve(A.frames || fs.mkdtempSync(path.join(os.tmpdir(), 'svp-')));
const W = 960, H = 540, FPS = 30, NAME = A.name || 'skillvfx'; // (--name: the files' prefix; --close 1: the camera a bit closer and lower, no damage numbers, no plates)
const SETS = {
  warrior: ['bluearc', 'cleave', 'quake', 'warcry'],
  archer: ['spearrain', 'chain', 'storm', 'zephyr'],
  rogue: ['fangs', 'flurry', 'thousand', 'dash'],
  wizard: ['fireball', 'blizzard', 'meteor', 'thunder'],
};
const CLIP = { warrior: 'bluearc', archer: 'storm', rogue: 'flurry', wizard: 'meteor' }; // one a class in the webm
const srv = await serve(ROOT, PORT), b = await browser();
try {
  const { page, cdp, errors } = await newPage(b, W, H);
  await openGame(page, PORT, `play=1&nohow=1&nosave=1&lang=en&mode=campaign&lvl=300&story=ch2&place=elaia&hour=${HOUR}&gfx=high&god=1`);
  await page.evaluate(() => window.__vclock.start());
  if (A.close) await page.evaluate(() => { window.__close = true; });
  const step = (draw) => page.evaluate(async ([dt, draw]) => { window.__vclock.skipDraw = !draw; await window.__vclock.step(dt); }, [1 / FPS, !!draw]);
  const png = async (file, clip) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png', clip: clip ? { ...clip, scale: 1 } : undefined }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); };
  // a quiet bench, her in an open spot; a pinned wolf 3.2 m in front of the camera
  await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; g.godmode = true; g.hero.mp = g.hero.maxMp = 9999; });
  await page.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; }' }); // (only the world: no bars, numbers or banners)
  if (A.close) await page.evaluate(async () => { const P = await import('/js/prefs.js'); P.setPref('dmgNums', false); __g.cam.zoom = .62; });
  for (let i = 0; i < 330; i++) await step(false);
  const setup = (id) => page.evaluate((id) => {
    const g = __g, p = g.player, H = g.hero, cam = g.R.camera;
    if (!H.skills.includes(id)) H.skills.push(id);
    H.cds = {}; H.gcd = 0; H.mp = H.maxMp = 9999; p.skillT = -1; p.atk = -1; p.inv = 0; p.hitT = 0; p.lift = 0;
    window.__home ||= { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    const hm = window.__home; p.pos.set(hm.x, hm.y, hm.z);
    const f = cam.getWorldDirection(new cam.position.constructor()); const L = Math.hypot(f.x, f.z) || 1, dx = f.x / L, dz = f.z / L;
    p.facing = Math.atan2(dx, dz);
    for (const e of g.enemies.slice()) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0;
    const x = hm.x + dx * 3.2, z = hm.z + dz * 3.2, e = g.spawnEnemy('wolf', x, z, { level: 1 });
    if (window.__close) Object.defineProperty(e.bar, 'visible', { get: () => false, set() {} });
    e.maxHp = e.hp = e.baseMaxHp = 1e9; e.noNight = true; e.featCd = e.lcd = 1e9; e.state = 'idle'; e.stunT = 0; e.pos.y = g.world.ground(x, z);
    return true;
  }, id);
  const heroXY = () => page.evaluate(() => { const g = __g, p = g.player, v = p.pos.clone(); v.y += 1; v.project(g.R.camera); return { x: (v.x * .5 + .5) * innerWidth, y: (1 - (v.y * .5 + .5)) * innerHeight }; });
  const cast = (id) => page.evaluate((id) => { __g.fx2d && (__g.fx2d.clear?.()); return __g.castSkillId(id); }, id);
  const frameDirs = {}, sheet = [];
  for (const [cls, ids] of Object.entries(SETS)) for (const id of ids) {
    await setup(id); for (let i = 0; i < 3; i++) await step(false);
    const hp = await heroXY(), crop = { x: Math.max(0, Math.round(hp.x - 180)), y: Math.max(0, Math.round(hp.y - 150)), width: 360, height: 240 };
    const casted = await cast(id);
    const shots = [];
    const dir = path.join(FRAMES, id); fs.mkdirSync(dir, { recursive: true });
    const wantClip = A.clip !== '0' && CLIP[cls] === id, N = Math.round((wantClip ? 1.7 : .45) * FPS);
    for (let i = 1; i <= N; i++) {
      const t = i / FPS, mom = (Math.abs(t - .2) < .5 / FPS) ? 0 : (Math.abs(t - .4) < .5 / FPS) ? 1 : -1, draw = mom >= 0 || wantClip;
      await step(draw);
      if (draw) { const f = path.join(dir, `f${String(i).padStart(5, '0')}.png`); await png(f); if (mom >= 0) shots[mom] = f; }
    }
    sheet.push({ cls, id, casted, shots, crop });
    console.log(`  ${cls} ${id} cast=${casted}`);
    if (wantClip) frameDirs[id] = dir;
    for (let i = 0; i < 40; i++) await step(false);
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(FRAMES, 'sheet.json'), JSON.stringify(sheet));
  // the contact sheet (PIL)
  const py = `
import json,sys
from PIL import Image
sh=json.load(open(sys.argv[1])); out=sys.argv[2]
cw,ch=360,240; cols=8; rows=4
S=Image.new('RGB',(cw*cols,ch*rows),(16,12,20))
cl={'warrior':0,'archer':1,'rogue':2,'wizard':3}
cnt={}
for e in sh:
    c=cl[e['cls']]; r=cnt.get(c,0); cnt[c]=r+1
    for m in (0,1):
        f=e['shots'][m] if len(e['shots'])>m and e['shots'][m] else None
        if not f: continue
        im=Image.open(f).convert('RGB').crop((e['crop']['x'],e['crop']['y'],e['crop']['x']+cw,e['crop']['y']+ch))
        S.paste(im,((c*2+m)*cw,r*ch))
S.save(out)
`;
  const sheetPng = path.join(OUT, `${NAME}-${TAG}.png`);
  fs.writeFileSync(path.join(FRAMES, 'sheet.py'), py);
  execFileSync('python3', ['-I', path.join(FRAMES, 'sheet.py'), path.join(FRAMES, 'sheet.json'), sheetPng], { stdio: 'inherit' });
  console.log('wrote', sheetPng);
  // the clip: the four skills one after another, cropped round the hero, doubled
  if (A.clip !== '0') {
    const list = path.join(FRAMES, 'clip.txt'); let txt = '';
    for (const e of sheet) if (frameDirs[e.id]) txt += `file '${path.join(frameDirs[e.id], 'f%05d.png')}'\n`;
    const parts = [];
    for (const e of sheet) if (frameDirs[e.id]) {
      const part = path.join(FRAMES, `part-${e.id}.mp4`), c = e.crop;
      execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(frameDirs[e.id], 'f%05d.png'), '-vf', `crop=${c.width}:${c.height}:${c.x}:${c.y},scale=900:-2:flags=neighbor,format=yuv420p`, '-c:v', 'libx264', '-crf', '14', part]);
      parts.push(part);
    }
    fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
    const webm = path.join(OUT, `${NAME}${A.clipname || '-' + TAG}.webm`);
    execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-pix_fmt', 'yuv420p', webm]);
    console.log('wrote', webm, fs.statSync(webm).size);
  }
  console.log('page errors:', errors.length);
  process.exitCode = errors.length ? 1 : 0;
} finally { await b.close(); srv.close(); }
