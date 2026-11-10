// Roy 10.11 (fade77): (1) "in the masters' area everything suddenly turns transparent, for no reason". The Sanctuary of the Four
// Paths (online/startisle/build.js buildCircle) is baked into one mesh per material, each spanning the whole sanctuary (bounds
// ~26 m), all under one prop node: any ray camera -> hero that clipped any piece of it (a column, a step) faded the WHOLE
// sanctuary, floors included (js/seethru.js). This walks the hero round the sanctuary (8 directions x 8 rings, then each
// master's station) with the game camera and records every faded mesh of the sanctuary:
//   unjustified   faded as a whole (opacity < .95, no local fade) but no ray camera -> her hits that mesh
//   huge/floor    a mesh over 12 m across, or a flat floor piece, faded as a whole
//   local         a big merged mesh is faded only round the line of sight (the twin carries ST_FRAG): far from her on
//                 screen the picture is the same as with no see-through at all
//   real          a solid box put between the camera and her in the sanctuary still fades (as a whole, ~30%)
//   tree          (2) "in the big trees it makes a circle you see her through, instead of making the tree transparent":
//                 a tall-tree instance in the way covers her when the see-through is off (no window) and fades as a whole
//   PORT=<free port> node tests/fade77.mjs   (starts its own static server)
import { spawn } from 'node:child_process';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9777);
const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => { errs.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=high`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && __g.startIsle?.circle, null, { timeout: 900000 });
  await page.evaluate(async () => { const g = __g, { onlineSpawn } = await import('/js/online/play.js'), T = await import('/js/terrain.js'); g.godmode = true; g.flags = { tutDone: 1 }; const at = onlineSpawn(g, T); g.teleport(at.x, at.z); g.startIsle.afterTutorial(); g.ui.toast = () => {}; });
  await page.waitForTimeout(3000);
  const res = await page.evaluate(async () => {
    const THREE = await import('/js/three.module.min.js'), U = await import('/js/seethru.js'), { DAIS, CIRCLE } = await import('/js/online/startisle/build.js');
    const g = __g, R = g.R, P = g.player, c = g.startIsle.circle, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const inCircle = (o) => { for (let a = o; a; a = a.parent) if (a.name === 'si_circle') return true; return false; };
    const rc = new THREE.Raycaster(), cam = () => R.camera.position;
    const rayHit = (o) => { // the hero's own lines of sight: feet, chest, head, both sides
      const pts = [[0, .25], [0, .55], [0, 1], [0, 1.68], [.45, 1], [-.45, 1]], rt = new THREE.Vector3(1, 0, 0).applyQuaternion(R.camera.quaternion).setY(0).normalize();
      for (const [s, dy] of pts) {
        const v = new THREE.Vector3(P.pos.x, P.pos.y + dy, P.pos.z).addScaledVector(rt, s), d = v.clone().sub(cam()), L = d.length();
        rc.set(cam().clone(), d.normalize()); rc.near = 0; rc.far = L - .12; if (rc.intersectObject(o, false).length) return true;
      }
      return false;
    };
    const geoR = (o) => { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); return o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); };
    const flat = (o) => { const b = new THREE.Box3().setFromObject(o); return b.max.y - b.min.y < .45 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 2; };
    const st = { spots: 0, faded: 0, unjust: 0, huge: 0, floor: 0, local: 0, ex: [] };
    const look = () => {
      for (const r of U.seeThruList()) {
        if (!inCircle(r.o)) continue; st.faded++;
        const tw = [].concat(r.o.material)[0], loc = tw?.defines && 'ST_FRAG' in tw.defines;
        if (loc) { st.local++; continue; }
        if (r.op > .95) continue;
        const big = geoR(r.o) > 6, fl = flat(r.o), hit = rayHit(r.o);
        if (big) st.huge++; if (fl) st.floor++; if (!hit) st.unjust++;
        if ((big || fl || !hit) && st.ex.length < 6) st.ex.push({ x: +(P.pos.x - c.x).toFixed(1), z: +(P.pos.z - c.z).toFixed(1), r: +geoR(r.o).toFixed(1), fl, hit, op: +r.op.toFixed(2), k: +r.k.toFixed(2), path: (() => { const a = []; for (let x = r.o; x && x !== g.scene; x = x.parent) a.push(x.name || x.type); return a.join('<'); })(), mat: [].concat(r.o.material)[0]?.type });
      }
    };
    const visit = async (x, z) => {
      g.teleport(x, z); st.spots++;
      for (let i = 0; i < 4; i++) { g.seeThruTick(true); await sleep(150); }
      g.seeThruSettle(); g.seeThruTick(true); look();
    };
    // a warm-up lap (the twins' programs compile in the background), then the measured walk
    const spots = [];
    for (const rr of [0, 5, 10, 13.5, 15.5, 17, 20, 24]) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .2; spots.push([c.x + Math.sin(a) * rr, c.z + Math.cos(a) * rr]); }
    for (const deg of Object.values(DAIS)) for (const rr of [CIRCLE.ring + 1.5, CIRCLE.ring + 3.5, CIRCLE.base - .2]) { const a = deg * Math.PI / 180 + (c.ry || 0); spots.push([c.x + Math.sin(a) * rr, c.z + Math.cos(a) * rr]); }
    for (const [x, z] of spots.filter((_, i) => i % 3 === 0)) { g.teleport(x, z); for (let i = 0; i < 3; i++) { g.seeThruTick(true); await sleep(120); } }
    for (const [x, z] of spots) await visit(x, z);
    // locality: where a big merged mesh is faded round her, the picture far from her on screen is what it is with no fade
    const out = { st };
    const cv = R.renderer.domElement, c2 = document.createElement('canvas'), x2 = c2.getContext('2d', { willReadFrequently: true });
    const grab = () => { R.render(g.scene); c2.width = cv.width; c2.height = cv.height; x2.drawImage(cv, 0, 0); return x2.getImageData(0, 0, c2.width, c2.height).data; };
    for (const [x, z] of spots) {
      g.teleport(x, z); for (let i = 0; i < 4; i++) { g.seeThruTick(true); await sleep(150); } g.seeThruSettle(); g.seeThruTick(true);
      const L = U.seeThruList().filter((r) => inCircle(r.o) && 'ST_FRAG' in ([].concat(r.o.material)[0].defines || {}));
      if (!L.length) continue;
      const proj = () => new THREE.Vector3(P.pos.x, P.pos.y + 1, P.pos.z).project(R.camera); // (the follow camera catches up after the jump)
      for (let i = 0; i < 40 && (Math.abs(proj().x) > .3 || Math.abs(proj().y) > .4); i++) { g.seeThruTick(true); await sleep(150); }
      g.seeThruSettle(); g.seeThruTick(true);
      const q = proj(), hx = (q.x * .5 + .5), hy = (-q.y * .5 + .5);
      const a = grab(); U.setSeeThru(R, [], g.scene, true); const b = grab(), b2 = grab(); // (b2: what changes between two renders anyway)
      let far = 0, farD = 0, near = 0, nearD = 0; const W = c2.width, H = c2.height;
      for (let yy = 0; yy < H; yy += 2) for (let xx = 0; xx < W; xx += 2) {
        const i = (yy * W + xx) * 4, df = (u, v) => Math.abs(u[i] - v[i]) + Math.abs(u[i + 1] - v[i + 1]) + Math.abs(u[i + 2] - v[i + 2]) > 30, d = df(a, b) && !df(b, b2) && Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30;
        const dist = Math.hypot((xx / W - hx) * W / H, yy / H - hy);
        if (dist > .45) { far++; if (d) farD++; } else if (dist < .2) { near++; if (d) nearD++; }
      }
      out.loc = { hx: +hx.toFixed(2), hy: +hy.toFixed(2), nearN: near, at: [+(x - c.x).toFixed(1), +(z - c.z).toFixed(1)], far: farD / far, near: nearD / near, n: L.length };
      break;
    }
    // a real occluder in the sanctuary: a solid box between the camera and her fades as before
    g.teleport(c.x + 4, c.z + 4); for (let i = 0; i < 3; i++) { g.seeThruTick(true); await sleep(150); }
    const box = new THREE.Mesh(new THREE.BoxGeometry(6, 6, .5), new THREE.MeshToonMaterial({ color: '#ff00ff' }));
    const h = new THREE.Vector3(P.pos.x, P.pos.y + 1, P.pos.z); box.position.lerpVectors(cam(), h, .5); box.lookAt(cam()); box.updateMatrixWorld(true); g.scene.add(box);
    for (let i = 0; i < 60 && !U.seeThruList().some((r) => r.o === box); i++) { g.seeThruTick(true); await sleep(200); }
    g.seeThruSettle(); g.seeThruTick(true);
    out.real = { faded: box.material.stv === true, op: box.material.opacity, local: 'ST_FRAG' in (box.material.defines || {}) };
    g.scene.remove(box);
    // Roy 10.11: a big (tall) tree in the way turned a round window, not translucent. A tall-tree instance (chunks.js
    // tallMaterial) between the camera and her: with the see-through off it covers her spot (no window cut any more); with it
    // on the tree is swapped to the instanced ghost twin and the WHOLE tree is lighter (her spot and a spot of the tree well
    // away from her both change), not a hole round her
    {
      const { tallMaterial, tallU } = await import('/js/chunks.js');
      g.teleport(c.x + 30, c.z + 30); g.snapCam?.();
      const pj = () => new THREE.Vector3(P.pos.x, P.pos.y + 1, P.pos.z).project(R.camera);
      for (let i = 0; i < 60 && (i < 6 || Math.abs(pj().x) > .2 || Math.abs(pj().y) > .3); i++) { g.seeThruTick(true); await sleep(150); }
      const geo = new THREE.BoxGeometry(4, 9, 4), n = geo.attributes.position.count;
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1).map((v, i) => (i % 3 === 1 ? 0 : 1)), 3));
      geo.setAttribute('aY', new THREE.BufferAttribute(new Float32Array(n), 1)); geo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n), 1));
      const tm = tallMaterial(), im = new THREE.InstancedMesh(geo, tm, 1), h2 = new THREE.Vector3(P.pos.x, P.pos.y + 1, P.pos.z), at = new THREE.Vector3().lerpVectors(cam(), h2, .72);
      im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(at.x, at.y, at.z)); im.frustumCulled = false; im.computeBoundingSphere();
      const q = h2.clone().project(R.camera), sx = Math.round((q.x * .5 + .5) * cv.width), sy = Math.round((-q.y * .5 + .5) * cv.height);
      const qa = at.clone().add(new THREE.Vector3(0, 3.6, 0)).project(R.camera), ax = Math.round((qa.x * .5 + .5) * cv.width), ay = Math.round((-qa.y * .5 + .5) * cv.height);
      const pix = (d, x, y) => { const i = (y * cv.width + x) * 4; return [d[i], d[i + 1], d[i + 2]]; }, D = (u, v) => Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) + Math.abs(u[2] - v[2]);
      tallU.uSee.value.set(P.pos.x, P.pos.y + 1.2, P.pos.z, 1);
      U.setSeeThru(R, [], g.scene, true); const none = grab();
      g.scene.add(im); tallU.uSee.value.set(P.pos.x, P.pos.y + 1.2, P.pos.z, 1); const solid = grab();
      for (let i = 0; i < 60 && !U.seeThruList().some((r) => r.o === im); i++) { g.seeThruTick(true); await sleep(200); }
      g.seeThruSettle(); g.seeThruTick(true); tallU.uSee.value.set(P.pos.x, P.pos.y + 1.2, P.pos.z, 1); const ghost = grab();
      const mt = im.material;
      out.tree = { covers: D(pix(none, sx, sy), pix(solid, sx, sy)), twin: !!mt.stv && 'ST_INST' in (mt.defines || {}), heroSpot: D(pix(solid, sx, sy), pix(ghost, sx, sy)), farSpot: D(pix(solid, ax, ay), pix(ghost, ax, ay)), farIsTree: D(pix(none, ax, ay), pix(solid, ax, ay)), spots: [sx, sy, ax, ay] };
      g.scene.remove(im); geo.dispose();
    }
    return out;
  });
  const s = res.st;
  console.log('walk', JSON.stringify(s));
  ok('the walk covered the sanctuary and the stations', s.spots >= 70, s.spots);
  ok('no sanctuary mesh faded as a whole without a line of sight through it', s.unjust === 0, s.ex);
  ok('no big merged sanctuary mesh (radius > 6 m) faded as a whole', s.huge === 0, s.huge);
  ok('no floor / paving piece faded', s.floor === 0, s.floor);
  ok('where the colonnade / stations hide her, the big mesh fades locally (seen at least once)', s.local > 0, s.local);
  ok('local: far from her on screen the picture is unchanged, near her it shows through', res.loc && res.loc.far < .01 && res.loc.near > 0, res.loc);
  ok('a real occluder (a solid box in the sanctuary) still fades as a whole to ~30%', res.real.faded && res.real.op > .2 && res.real.op < .4 && !res.real.local, res.real);
  ok('tall tree: with the see-through off it covers her (no round window cut through it)', res.tree.covers > 40, res.tree);
  ok('tall tree: in the way it is the instanced ghost twin, and the WHOLE tree turns translucent (her spot and a spot far up the tree both lighten)', res.tree.twin && res.tree.heroSpot > 30 && res.tree.farIsTree > 40 && res.tree.farSpot > 30, res.tree);
  ok('no page errors', !errs.length, errs.slice(0, 2));
} finally { await browser.close(); srv.kill(); }
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
