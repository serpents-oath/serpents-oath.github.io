// Records the website's videos from the real game, deterministically: the banner (hero.*) and the four "About the game"
// clips (clip-ride, clip-fight, clip-story, clip-inventory), each a seamless loop as .mp4 (H.264) + .webm (VP9) + .jpg poster.
//
//   node tools/site/record.mjs --site /path/to/serpents-oath.github.io [--port 8976] [banner ride fight story inventory]
//        [--keep]  keep the captured frames (in --frames, default <tmp>/so-rec/<clip>/)
//        [--draft] quick look: a third of the frames (--small: at half size too), nothing written to the site (frames + an mp4 in --frames)
//
// The game runs headless (swiftshader, ~1/3 real speed), so time is virtual (vclock.js): every captured frame is one step
// of the game's main loop with exactly 1/fps seconds, and nothing depends on how slow the machine is. Math.random is
// seeded, so a run repeats. The scenes themselves are set up by tools/site/directors.js inside the page.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { args, gameServer, browser, newPage, openGame, grab, encodeLoop, kb } from './common.mjs';

const A = args();
const PORT = +(A.port || 8976);
const SITE = A.site && path.resolve(A.site);
const DRAFT = !!A.draft;
const FRAMES = path.resolve(A.frames || path.join(os.tmpdir(), 'so-rec'));
if (!SITE && !DRAFT) { console.error('usage: node tools/site/record.mjs --site <site repo> [--port 8976] [clips...]'); process.exit(1); }

const BASE = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en';
const CH3 = 'c3_crossed,c3_souls,c3_fight,c3_hound,c3_gate,c3_hades,c3_descent,c3_ambush,c3_bridge,c3_chains';
// out: file name in assets/; w x h: the captured (and encoded) size; sec: the loop's length; xfade: seconds recorded past the
// loop's end that dissolve into its start; q: the game's dev URL; o: the director's options
export const CLIPS = {
  banner: { out: 'hero', w: 1920, h: 864, fps: 24, sec: 12, xfade: 1.25, crf264: 26, crfVp9: 37, kbps: 3000, posterQ: 7,
    q: `${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&hour=16.2`, o: { town: 'athenai', r: 62, h: 48, yaw0: Math.PI * .2, sweep: .42 } },
  ride: { out: 'clip-ride', w: 1280, h: 720, fps: 30, sec: 8, xfade: .6,
    q: `${BASE}&lvl=30&story=ch1&done=c1_card&place=athenai&hour=16.8`, o: { road: 2, at: 2, zoom: .6, drift: .12 } },
  fight: { out: 'clip-fight', w: 1280, h: 720, fps: 30, sec: 8, xfade: .5,
    q: `${BASE}&lvl=60&story=ch1&done=c1_card&place=athenai&hour=15.5`, o: { road: 1, at: 45, off: 16, set: 'sparta', rarity: 'l', weapon: 'sword1', zoom: .6, foes: ['satyr', 'wolf', 'wolf', 'centaur', 'satyr', 'boar'], casts: 4, tough: 6 } },
  story: { out: 'clip-story', w: 1280, h: 720, fps: 30, sec: 8, xfade: .5,
    q: `${BASE}&lvl=30&story=ch3&done=${CH3}`, poster: 195, o: { lines: [5, 6.8] } }, // poster: 6.5 s in, Val answering Kampe
  inventory: { out: 'clip-inventory', w: 1280, h: 720, fps: 30, sec: 8, xfade: .4,
    q: `${BASE}&lvl=60&story=ch1&done=c1_card&place=athenai&hour=11`,
    o: { start: 'set_hunt_sword1',
      weapons: ['set_hunt_sword1', 'set_cyclops_axe1', 'set_argive_sword1^e', 'set_argive_spear2', 'set_sparta_sword2^e', 'set_sparta_axe2', 'set_dawn_sword1^l', 'sa_last_argive', 'set_dawn_dualSword^e', 'set_sparta_dualAxe', 'set_argive_axe1', 'set_cyclops_sword2'],
      gear: ['set_dawn_helmet^l', 'set_dawn_body^l', 'set_hunt_helmet', 'set_argive_helmet', 'set_argive_body^e', 'set_dawn_boots^l', 'set_sparta_boots^e', 'sa_boar_cap', 'sa_myrmidon_crest^e', 'set_dawn_shield^l', 'set_argive_shield', 'sa_goatherd_sandals'] } },
};
// the fight and the inventory may name a road point; the director gets the place (directors.js reads o.x / o.z)
const pick = A._.length ? A._ : Object.keys(CLIPS);

const srv = await gameServer(PORT);
const results = [];
for (const name of pick) {
  const C = CLIPS[name]; if (!C) { console.error('no clip', name); continue; }
  const t0 = Date.now();
  const scale = DRAFT && A.small ? .5 : 1, w = Math.round(C.w * scale / 2) * 2, h = Math.round(C.h * scale / 2) * 2;
  const fps = DRAFT ? Math.round(C.fps / 3) : C.fps;
  const n = Math.round(C.sec * fps), x = Math.round(C.xfade * fps), total = n + x;
  const dir = path.join(FRAMES, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  console.log(`\n== ${name}: ${w}x${h} ${fps} fps, ${n} frames + ${x} crossfade`);
  const b = await browser();
  try {
    const { page, cdp, errors } = await newPage(b, w, h, { log: true });
    await openGame(page, PORT, C.q);
    console.log(`  loaded in ${((Date.now() - t0) / 1000) | 0}s`);
    await page.evaluate(() => window.__vclock.start());
    // a road point for clips that ask for one ({road, at, off}: off metres to the side of the road)
    const o = { ...C.o, frames: total, fps };
    await page.evaluate(async ([name, o]) => {
      const T = await import('/js/terrain.js');
      if (o.road != null && o.x == null && name !== 'ride') {
        const P = T.roads?.[o.road]?.pts; if (P) { const i = Math.min(P.length - 2, o.at || 0), a = Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) + Math.PI / 2; o.x = P[i][0] + Math.sin(a) * (o.off || 0); o.z = P[i][1] + Math.cos(a) * (o.off || 0); }
      }
      const D = await import('/tools/site/directors.js');
      window.__tick = await D.CLIPS[name](o);
    }, [name, o]);
    console.log(`  scene ready in ${((Date.now() - t0) / 1000) | 0}s`);
    const t1 = Date.now();
    for (let i = 0; i < total; i++) {
      const act = await page.evaluate(async ([i, n]) => (await window.__tick?.(i, n)) || null, [i, total]);
      if (act?.mouse) {
        const { x: mx, y: my } = act.mouse;
        await page.mouse.move(mx, my);
        if (act.mouse.click) await page.mouse.click(mx, my);
        if (act.mouse.dbl) { await page.mouse.click(mx, my); await page.mouse.click(mx, my); }
      }
      await page.evaluate((dt) => window.__vclock.step(dt), 1 / fps);
      await grab(cdp, path.join(dir, `f${String(i).padStart(5, '0')}.jpg`));
      if (i % 30 === 29) { const s = (Date.now() - t1) / 1000; console.log(`  ${i + 1}/${total} frames, ${(s / (i + 1)).toFixed(1)} s/frame, ~${Math.round(s / (i + 1) * (total - i - 1) / 60)} min left`); }
    }
    if (errors.length) console.log(`  page errors: ${errors.length}`);
  } finally { await b.close(); }
  const outDir = DRAFT ? dir : path.join(SITE, 'assets');
  fs.mkdirSync(outDir, { recursive: true });
  const files = encodeLoop(dir, path.join(outDir, C.out), { fps, n, x, w, h, crf264: C.crf264 || 27, crfVp9: C.crfVp9 || 38, kbps: C.kbps || 1800, posterQ: C.posterQ || 4, poster: x + (C.poster || 0) });
  for (const [f, s] of files) console.log(`  ${f}  ${kb(s)}`);
  results.push([name, files]);
  if (!A.keep && !DRAFT) fs.rmSync(dir, { recursive: true, force: true });
  console.log(`  done in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
}
srv?.close();
console.log('\n' + results.map(([n, f]) => `${n}: ${f.map(([a, s]) => `${a} ${kb(s)}`).join(', ')}`).join('\n'));
