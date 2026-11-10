// feel62 (Roy 09.11): a frame sheet of a basic 3-hit combo seen from the GAME camera (campaign, a sword or another weapon, a
// training dummy of a monster in front of her). The page's clock is pinned (THREE.Clock.getDelta) and advanced by hand, FRAMES
// game frames of 1/60 s at a time, and a crop round her is shot after each advance; the crops are laid out in one sheet (PIL).
// It asserts nothing: it is for LOOKING at the motion (before / after a change).
//   PORT=9662 OUT=/path/sheet.png WPN=village_blade [FRAMES=4] [N=30] [MODE=campaign|online] node tests/feel62_sheet.mjs
import { serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const PORT = +(process.env.PORT || 9662), OUT = process.env.OUT || '/tmp/feel62_sheet.png', WPN = process.env.WPN || 'village_blade';
const FR = +(process.env.FRAMES || 4), N = +(process.env.N || 30), MODE = process.env.MODE || 'campaign', FOE = process.env.FOE || 'skeleton';
const srv = await serve(ROOT, PORT), b = await browserUp();
const { page, errors } = await openGame(b, PORT, { mode: MODE, lvl: 40, q: '&god=1', w: 960, h: 540 });
await quiet(page);
await page.evaluate(async ({ WPN, FOE }) => {
  const T = await import('/js/three.module.min.js');
  window.__budget = 0;
  T.Clock.prototype.getDelta = function () { this.oldTime = performance.now(); if (window.__budget > 0) { window.__budget--; return 1 / 60; } return 0; };
  const g = __g, p = g.player;
  try { p.hero.bare = false; p.equip(WPN); } catch (e) { console.warn(e); }
  const e = g.spawnEnemy(FOE, p.pos.x + Math.sin(p.facing) * 2.6, p.pos.z + Math.cos(p.facing) * 2.6, {});
  e.maxHp = e.hp = 1e7; e.T = { ...e.T, speed: 0, aggro: 0, dmg: 0 };
  window.__foe = e;
}, { WPN, FOE });
const adv = async (n) => { await page.evaluate((n) => { window.__budget = n; }, n); await page.waitForFunction(() => window.__budget === 0, null, { timeout: 120000, polling: 30 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
await adv(150); // settle into the fight stance (and the foe up out of its spawn)
const tmp = path.join(path.dirname(OUT), 'feel62_frames_' + process.pid); await mkdir(tmp, { recursive: true });
const files = [];
const crop = async () => page.evaluate(() => { const g = __g, p = g.player, v = { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }; const T = g.R?.camera || g.camera; const q = new (T.position.constructor)(v.x, v.y, v.z).project(T); return { x: (q.x * .5 + .5) * innerWidth, y: (-q.y * .5 + .5) * innerHeight }; });
// three presses, each a few frames apart (as quick clicks would be): the buffer chains the combo
const press = () => page.evaluate(async () => { const { input } = await import('/js/input.js'); input.edges.add('attack'); });
for (let i = 0; i < N; i++) {
  if (i === 0 || i === 2 || i === 4) await press();
  await adv(FR);
  const c = await crop(), w = 230, h = 200;
  const clip = { x: Math.max(0, Math.min(960 - w, c.x - w / 2)), y: Math.max(0, Math.min(540 - h, c.y - h * .55)), width: w, height: h };
  const f = path.join(tmp, `f${String(i).padStart(3, '0')}.png`); await writeFile(f, await page.screenshot({ clip })); files.push(f);
  const s = await page.evaluate(() => { const p = __g.player; return `${(__g.time).toFixed(2)} atk ${p.atk.toFixed(2)} c${p.combo}`; });
  execFileSync('convert', [f, '-scale', '200%', '-gravity', 'NorthWest', '-fill', 'yellow', '-pointsize', '14', '-annotate', '+4+4', `#${i} ${s}`, f]);
}
execFileSync('montage', [...files, '-tile', '5x', '-geometry', '+2+2', '-background', '#222', OUT]);
for (const f of files) await rm(f); await rm(tmp, { recursive: true });
console.log('sheet', OUT, 'errors', errors.length, errors[0]?.slice(0, 200) || '');
await b.close(); srv.close();
