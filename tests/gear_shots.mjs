// Round 33 GEAR: V in the real game wearing catalog loadouts, seen from the game camera (crops round her, scaled up).
//   PORT=8979 node tests/gear_shots.mjs <outdir> [prefix] [gfx]
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8979), OUT = process.argv[2] || '.', PRE = process.argv[3] || 'shot', GFX = process.argv[4] || '';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&god=1&story=ch2&hour=11${GFX ? '&gfx=' + GFX : ''}`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000, polling: 1000 });
await page.evaluate(async () => { window.__C = await import('/js/catalog.js'); });
const sets = (process.env.SETS || 'hunt,cyclops,argive,sparta,dawn,delphi,olympian,tide,artemis,helios,styx,titans,athena,zeus,nemesis,tartarus,chaos').split(',');
const LO = (process.env.LOADOUTS || '').split(';').filter(Boolean);
// a loadout: "weapon,shield,helmet,body,boots,wings" (catalog base ids; empty = none)
const loadouts = LO.length ? LO : null;
await page.evaluate(() => { const g = __g; g.paused = false; for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } });
const wear = (ids) => page.evaluate((ids) => {
  const g = __g, H = g.hero, p = g.player, C = __C;
  for (const id of ids.filter(Boolean)) C.resolve(id);
  for (const k of Object.keys(H.gear)) H.gear[k] = null; H.stowedShield = null;
  const [w, ...rest] = ids; if (w) { if (!H.weapons.includes(w)) H.weapons.push(w); p.equip(w); }
  for (const id of rest.filter(Boolean)) { if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.wear(id); }
  p.wearGear(); p.facing = (g.cam?.yawCur || 0) + .55; p.sync?.(); // three-quarter, towards the camera
}, ids);
const list = loadouts ? loadouts.map((s) => s.split(',')) : null;
const all = list || await page.evaluate((sets) => sets.map((s) => {
  const pick = (cat) => (__C.BASES[`set_${s}_${cat}`] ? `set_${s}_${cat}` : '');
  const i = sets.indexOf(s), wpn = ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe'][i % 7];
  return [pick(wpn) || pick('sword1'), wpn === 'sword1' || wpn === 'axe1' ? pick('shield') : '', pick('helmet'), pick('body'), pick('boots'), pick('wings')];
}), sets);
let i = 0;
for (const ids of all) {
  await wear(ids);
  await page.waitForTimeout(2500);
  let box = await page.evaluate(() => { const g = __g, p = g.player.pos, v = p.clone ? p.clone() : null; if (!v) return null; v.y += .9; v.project(g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }).catch((e) => { console.log('proj', String(e)); return null; });
  if (!box || !isFinite(box[0]) || !isFinite(box[1])) { console.log('box', box); box = [640, 360]; }
  box = [Math.min(1170, Math.max(110, box[0])), Math.min(600, Math.max(120, box[1]))];
  const [cx, cy] = box;
  await page.screenshot({ path: `${OUT}/${PRE}_${String(i).padStart(2, '0')}.png`, clip: { x: Math.max(0, cx - 110), y: Math.max(0, cy - 120), width: 220, height: 220 } });
  console.log('shot', i, ids.join(' '));
  i++;
}
await browser.close();
