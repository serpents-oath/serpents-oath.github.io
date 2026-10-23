// Round 33 (SHIP): after riding a mount and getting off, V must still attack toward the mouse, and be DRAWN facing it.
// usage: PORT=8978 node tools/ship-dismount.mjs [mountId]   (playwright-core path as in the round brief)
// Prints RESULT PASS / FAIL and ERRORS n. The visual yaw is read off the rig's world matrix (not p.facing), because the bug
// was in the drawing: a yaw past 90 degrees left x = z = PI on the rig after the hop down, so she was drawn at PI - facing.
import { chromium } from '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = +(process.env.PORT || 8978), kind = process.argv[2] || 'mount_aegean_drake';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 300)); });
await page.goto(`http://localhost:${port}/index.html?play=1&nohow=1&nosave=1&story=ch2&lvl=260&god=1&hour=11`, { timeout: 240000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
await page.evaluate(() => { const g = __g; g.vehicles.giveAllMounts(); g.flags.mountHelp = 1; g.vehicles.helpDue = false; document.querySelectorAll('.overlay').forEach((o) => o.remove()); });
await page.evaluate(async () => { const g = __g, p = g.player; const sp = g.vehicles.openSpot?.(p.pos.x + 40, p.pos.z + 40) || { x: p.pos.x + 40, z: p.pos.z }; await g.teleport(sp.x, sp.z); });
await sleep(2000);
const until = async (fn, arg, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn, arg)) return true; await sleep(250); } return false; };
const probe = () => page.evaluate(() => {
  const p = __g.player, r = p.rig.root; r.updateMatrixWorld(true); const e = r.matrixWorld.elements; // the rig's +z axis in the world
  return { facing: p.facing, vis: Math.atan2(e[8], e[10]), rx: r.rotation.x, rz: r.rotation.z, atk: p.atk };
});
const diff = (a, b) => { let d = Math.abs((a - b) % (2 * Math.PI)); return d > Math.PI ? 2 * Math.PI - d : d; };
async function aimTest(tag) {
  const out = [];
  for (const [mx, my] of [[900, 300], [380, 300], [640, 170], [520, 500], [920, 470]]) {
    await until(() => __g.player.atk < 0 && !__g.player.busy?.() && !__g.vehicles.hopOff);
    await sleep(900); // (the combo window closes)
    await page.mouse.move(mx - 3, my); await page.mouse.move(mx, my); await sleep(200);
    const exp = await page.evaluate(([mx, my]) => { const g = __g, p = g.player, cam = g.R.camera; const o = cam.position.clone(), d = o.clone().set(mx / innerWidth * 2 - 1, -(my / innerHeight) * 2 + 1, .5).unproject(cam).sub(o).normalize(); const t = (p.pos.y - o.y) / d.y; return Math.atan2(o.x + d.x * t - p.pos.x, o.z + d.z * t - p.pos.z); }, [mx, my]);
    await page.mouse.down(); await sleep(40); await page.mouse.up();
    const started = await until(() => __g.player.atk >= 0, null, 20000); if (!started) console.log('no attack started at', mx, my, JSON.stringify(await page.evaluate(([mx, my]) => ({ cut: __g.cutscene, peace: __g.townPeace, busy: __g.player.busy?.(), m: !!__g.player.mounted, el: (() => { const e = document.elementFromPoint(mx, my); return e ? e.tagName + '#' + e.id + '.' + e.className : null; })() }), [mx, my])));
    const r = await probe();
    out.push({ mx, my, exp: +exp.toFixed(2), facing: +r.facing.toFixed(2), vis: +r.vis.toFixed(2), rx: +r.rx.toFixed(2), rz: +r.rz.toFixed(2), errFacing: +diff(r.facing, exp).toFixed(2), errVis: +diff(r.vis, exp).toFixed(2) });
  }
  console.log(tag, JSON.stringify(out));
  return out.every((o) => o.errFacing < .3 && o.errVis < .3 && Math.abs(o.rx) < .02 && Math.abs(o.rz) < .02); // (and drawn upright)
}
await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.up(); await sleep(3000); // (a first click to wake the page's input)
const before = await aimTest('BEFORE-MOUNT');
await page.evaluate((k) => __g.vehicles.equipMount(k), kind);
// three rides, each sent away at a heading past 90 degrees (the case that broke); after each hop down she must stand upright
// (rotation x = z = 0) and be drawn facing p.facing
let upright = true;
for (const H of [2.6, -2.2, 1.85]) {
  // (the Call mount skill is refused while a blow is still playing: try until she is up)
  const okM = await until(() => { const v = __g.vehicles, p = __g.player; if (!p.mounted) v.callMount(); return !!p.mounted && v.mountT >= 1 && !(v.mountWait > 0); }, null, 180000);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '_mounted.png' });
  await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW');
  await page.evaluate((H) => { const hs = __g.player.mounted; if (hs) { hs.heading = H; hs.yawRate = 0; } }, H); await sleep(2000);
  const hd = await page.evaluate(() => +__g.player.mounted?.heading.toFixed(2));
  await until(() => { const p = __g.player, v = __g.vehicles; if (p.mounted && v.mountT >= 1) v.callMount(); return !p.mounted; }, null, 60000);
  await until(() => !__g.player.mounted && !__g.vehicles.hopOff);
  await sleep(600);
  const r = await probe(); const ok = Math.abs(r.rx) < .02 && Math.abs(r.rz) < .02 && diff(r.vis, r.facing) < .05;
  console.log('RIDE', JSON.stringify({ mounted: okM, heading: hd, facing: +r.facing.toFixed(2), vis: +r.vis.toFixed(2), rx: +r.rx.toFixed(3), rz: +r.rz.toFixed(3), ok }));
  upright &&= ok;
  await sleep(2500);
}
const after = await aimTest('AFTER-DISMOUNT');
console.log('RESULT', before && after && upright ? 'PASS' : 'FAIL', 'ERRORS', errors.length);
await browser.close();
