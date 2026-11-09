// Round 33 (Roy's carry rules): V outside town with each weapon type. Columns: out of a fight on foot, idle and walking
// (game camera), then side on (a low, close camera) idle and walking, hovering on wings, and in a fight standing ready
// (side, then game camera). Prints per weapon and state the weapon's pitch (degrees below horizontal, + = down), its lowest
// point over the ground, for axes and swords how far the edge faces down (1 = straight down, 0 = sideways; a sword counts
// either edge) and, over a few blows, how well the edge leads the swing (mean cos between the edge and the tip's motion
// while it moves fast; a sword: either edge, so 0 = flat first, 1 = edge first).
//   PORT=8983 node tests/carry2_shots.mjs <out.png>
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8983), OUT = process.argv[2] || 'carry2.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let errs = 0; page.on('pageerror', (e) => { errs++; console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&god=1&story=ch2&hour=11`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000, polling: 1000 });
const L = await page.evaluate(async () => {
  window.__C = await import('/js/catalog.js'); window.__T = await import('/js/three.module.min.js'); const W = await import('/js/weapons.js');
  const g = __g, p = g.player.pos, H = (x, z) => g.world.ground(x, z);
  let spot = null; for (let r = 30; r < 600 && !spot; r += 8) for (let a = 0; a < 6.28; a += .3) {
    const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (g.townAt?.(x, z) || H(x, z) < .5) continue;
    let dry = true; for (let k = 0; k < 8; k++) if (H(x + Math.sin(k * .785) * 5, z + Math.cos(k * .785) * 5) < .5) dry = false; if (!dry) continue;
    if (Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6 < .04) { spot = [x, z]; break; }
  }
  window.__spot = spot;
  const T = __T, v = new T.Vector3(), o = new T.Vector3(), q = new T.Vector3();
  // the edge's axis in the weapon's own frame (as models.js edgeAxis, kept here so the old build can be measured too): an
  // axe's sharp point off the haft (one edge), or a sword's blade width (two edges); none for spears
  const axisOf = (w) => {
    const U = w.userData; if (U._tAx) return U._tAx; const e = U.edge, st = U.style;
    if (!e || !(st === 'blade' || st === 'twohand' || st === 'dual')) return (U._tAx = null);
    if (Math.hypot(e.b[0], e.b[1]) >= .12) return (U._tAx = { ang: Math.atan2(e.b[1], e.b[0]), sym: false });
    w.updateWorldMatrix(true, true); const inv = w.matrixWorld.clone().invert(); let sx = 0, sy = 0; const z0 = (U.tip || 1) * .45;
    w.traverse((m) => { if (!m.isMesh || m.userData.outline) return; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += Math.max(1, Math.floor(P.count / 300))) { const p = new T.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (p.z > z0) { sx = Math.max(sx, Math.abs(p.x)); sy = Math.max(sy, Math.abs(p.y)); } } });
    return (U._tAx = { ang: sx >= sy ? 0 : Math.PI / 2, sym: true });
  };
  // the edge's direction in the world (unit), of a weapon whose axis is X; the weapon's own roll included
  const edgeDir = (w, X) => { const M = w.matrixWorld; return new T.Vector3(Math.cos(X.ang), Math.sin(X.ang), 0).transformDirection(M); };
  // pitch, lowest point and (axes, swords) the edge's facing, of the right-hand weapon
  window.__probe = () => {
    const r = g.player.rig, w = r.weaponR; if (!w || !w.visible) return null; w.updateWorldMatrix(true, false);
    const M = w.matrixWorld, d = new T.Vector3(0, 0, 1).transformDirection(M), U = w.userData; let low = 9;
    for (let i = 0; i <= 16; i++) { v.set(0, 0, U.butt + (U.tip - U.butt) * i / 16).applyMatrix4(M); low = Math.min(low, v.y - g.world.ground(v.x, v.z)); }
    let edge = null; const X = axisOf(w); if (X) { const ed = edgeDir(w, X); edge = X.sym ? Math.abs(ed.y) : -ed.y; }
    return { pitch: Math.asin(-d.y) * 180 / Math.PI, low, edge, cw: r._cw ?? -1, sw: r._sw ?? -1 };
  };
  window.__swing = { n: 0, c: 0, prev: null };
  window.__swingSample = (dt) => {
    const r = g.player.rig, w = r.weaponR, U = w.userData, X = axisOf(w); if (!X) return;
    w.updateWorldMatrix(true, false); const M = w.matrixWorld, tip = new T.Vector3(0, 0, U.tip).applyMatrix4(M), S = __swing;
    if (S.prev && dt > 0) { const z = new T.Vector3(0, 0, 1).transformDirection(M), vel = tip.clone().sub(S.prev).divideScalar(dt); vel.addScaledVector(z, -vel.dot(z));
      if (vel.length() > 4) { const c = edgeDir(w, X).dot(vel.normalize()); S.c += X.sym ? Math.abs(c) : c; S.n++; } }
    S.prev = tip;
  };
  const ids = Object.keys(W.WEAPONS), of = (c) => ids.filter((id) => __C.catOf(id) === c), pick = (c) => of(c)[3] || of(c)[0];
  const sh = 'shield_crescent', wings = Object.keys(W.GEAR).filter((id) => W.GEAR[id].slot === 'back')[5];
  window.__wings = wings;
  return [[pick('sword1'), sh], [pick('axe1'), sh], [pick('sword2'), ''], [pick('axe2'), ''], [pick('spear2'), ''], [pick('sword2'), sh], [pick('axe2'), sh], [pick('dualSword'), ''], [pick('dualAxe'), '']];
});
console.log('loadouts', JSON.stringify(L));
const wear = (ids, wings) => page.evaluate(async ([ids, wings]) => {
  const g = __g, H = g.hero, p = g.player;
  for (const id of ids.concat(wings ? [__wings] : []).filter(Boolean)) __C.resolve(id);
  for (const k of Object.keys(H.gear)) H.gear[k] = null; H.stowedShield = null;
  const [w, sh] = ids; if (!H.weapons.includes(w)) H.weapons.push(w);
  if (sh) { if (!H.gearOwned.includes(sh)) H.gearOwned.push(sh); H.wear(sh); }
  if (wings) { if (!H.gearOwned.includes(__wings)) H.gearOwned.push(__wings); H.wear(__wings); }
  p.equip(w); p.wearGear();
  return [H.W.style, H.equip?.stance].join('/');
}, [ids, wings]);
// no monster comes near (a roaming one would put her in a fight); a fight is made by her having just struck (main.js fightAt)
await page.evaluate(() => setInterval(() => { for (const e of __g.enemies) if (!e.dead) { e.dead = true; e.rig?.root?.removeFromParent(); } }, 200));
const fight = async (on) => { await page.evaluate((on) => { __g.fightAt = on ? 1e9 : -99; }, on);
  await page.waitForFunction((on) => __g.player.anim.calm === !on, on, { timeout: 20000, polling: 100 }).catch(() => console.log('calm did not settle', on)); };
const tp = () => page.evaluate(async () => { await __g.teleport(...__spot); for (const e of __g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } });
const face = (a) => page.evaluate((a) => { __g.player.facing = (__g.cam?.yawCur || 0) + a; }, a);
const side = (on) => page.evaluate(async (on) => { const c = __g.cam; if (on) { window.__cam0 ||= { p: c.pitch, z: c.zoom }; c.pitch = .1; c.zoom = .42; } else if (window.__cam0) { c.pitch = __cam0.p; c.zoom = __cam0.z; } await new Promise((r) => setTimeout(r, 900)); }, on);
const at = () => page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += .8; v.project(g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
const crop = async () => { let [x, y] = await at(); if (!isFinite(x) || !isFinite(y)) [x, y] = [640, 360]; x = Math.min(1150, Math.max(130, x)); y = Math.min(580, Math.max(140, y)); return page.screenshot({ clip: { x: x - 120, y: y - 130, width: 240, height: 240 } }); };
const probe = async (ms) => { const a = []; const t = Date.now(); while (Date.now() - t < ms) { const p = await page.evaluate(() => __probe()); if (p) a.push(p); await sleep(40); } if (!a.length) return '-';
  const avg = (k) => a.reduce((n, x) => n + x[k], 0) / a.length, mn = Math.min(...a.map((x) => x.low)); const ed = a[0].edge == null ? '' : ' edge' + avg('edge').toFixed(2); return `${avg('pitch').toFixed(0)}deg low${mn.toFixed(2)}${ed}` + (process.env.DBG ? ` [cw${avg('cw').toFixed(2)} sw${avg('sw').toFixed(2)} n${a.length} p${a.map((x) => x.pitch.toFixed(0)).join(',')}]` : ''); };
// the software renderer runs a few frames a second: wait for the pose to settle (frames, not milliseconds). calm: the carry
// eased in (r._cw, absent on builds without it); fight: the strain eased in and the carry out; fly: the hover in
const settle = async (kind) => {
  await page.waitForFunction((kind) => {
    const r = __g.player.rig, cw = r._cw, sw = r._sw;
    return kind === 'calm' ? (cw === undefined || cw > .99) : kind === 'fight' ? ((cw || 0) < .01 && (sw === undefined || sw > .99)) : (r._hw || 0) > .99;
  }, kind, { timeout: 30000, polling: 200 }).catch(() => console.log('did not settle', kind));
  await page.evaluate(() => new Promise((res) => { let n = 0; const f = () => (++n >= 8 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); })); // and 8 frames more
};
const rows = [];
for (const ids of L.slice(0, +(process.env.LIMIT || 99))) {
  const row = [], m = {};
  const st = await wear(ids, false); await fight(false); await tp(); await face(.55); await sleep(1200); await settle('calm');
  m.idle = await probe(600); row.push(await crop());
  await page.keyboard.down('KeyD'); await sleep(500); row.push(await crop()); m.walk = await probe(600); await page.keyboard.up('KeyD'); await sleep(500);
  await tp(); await side(true); await face(Math.PI / 2); await sleep(900); row.push(await crop());
  await page.keyboard.down('KeyD'); await sleep(450); row.push(await crop()); await page.keyboard.up('KeyD'); await sleep(400);
  await tp(); await wear(ids, true); await face(Math.PI / 2); await sleep(1000); await settle('fly'); await settle('calm'); m.fly = await probe(600); row.push(await crop());
  await tp(); await wear(ids, false); await fight(true); await face(Math.PI / 2); await sleep(1000); await settle('fight'); m.fight = await probe(600); row.push(await crop());
  await side(false); await face(.55); await sleep(900); row.push(await crop());
  // a few blows: does the edge lead?
  await page.evaluate(() => { __swing.n = 0; __swing.c = 0; __swing.prev = null; });
  for (let k = 0; k < 3; k++) { await page.keyboard.down('KeyJ'); await sleep(50); await page.keyboard.up('KeyJ'); const t = Date.now(); let last = Date.now(); while (Date.now() - t < 550) { const now = Date.now(); await page.evaluate((dt) => __swingSample(dt), (now - last) / 1000); last = now; await sleep(15); } }
  const sw = await page.evaluate(() => __swing.n ? (__swing.c / __swing.n).toFixed(2) + ' n' + __swing.n : '-');
  await fight(false);
  rows.push(row.map((b) => b.toString('base64')));
  console.log(ids[0], ids[1] || '-', st, '| idle', m.idle, '| walk', m.walk, '| hover', m.fly, '| fight', m.fight, '| swing-edge', sw);
}
const url = await page.evaluate(async (rows) => {
  const S = 240, U = 2, n = rows[0].length, c = document.createElement('canvas'); c.width = n * S * U; c.height = rows.length * S * U;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  for (let r = 0; r < rows.length; r++) for (let i = 0; i < n; i++) { const im = new Image(); await new Promise((ok) => { im.onload = ok; im.src = 'data:image/png;base64,' + rows[r][i]; }); x.drawImage(im, i * S * U, r * S * U, S * U, S * U); }
  return c.toDataURL('image/png');
}, rows);
fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
console.log('wrote', OUT, 'errors', errs);
await browser.close();
