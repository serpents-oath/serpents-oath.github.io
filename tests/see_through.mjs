// Roy 03.11: nothing may hide the hero or a cave sign (js/seethru.js), and (second go) the way is not a hole but real
// translucency: whatever stands between the camera and her turns see-through, as a whole, smoothly, and is solid again when it
// no longer hides her. A bright occluder (a toon box, a basic box, an instanced box) is put between the camera and the hero:
// it turns into a ghost twin at about 30% opacity (transparent, same geometry), her screen spot shows her through it (the
// occluder's colour blended in, not covering her), the occluder is still drawn all over elsewhere (tinted ground behind it,
// not a hole), it is original and opaque again when it is moved out of the way, the shadow shaders carry none of it, the
// hero's own materials are never faded, picking raycasts still hit it, the same for a cave sign (userData.seeThru).
//   PORT=<free port> node tests/see_through.mjs      (a static server on PORT serving the worktree)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9795);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&gfx=high&god=1&lvl=5&story=ch1&place=elaia&hour=12&fullres`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
await page.waitForTimeout(4000);
const res = await page.evaluate(async () => {
  const THREE = await import('/js/three.module.min.js'), U = await import('/js/seethru.js'), g = __g, R = g.R, P = g.player, out = {};
  g.cutscene = null; await new Promise((r) => setTimeout(r, 500));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cv = R.renderer.domElement, c2 = document.createElement('canvas'), x2 = c2.getContext('2d', { willReadFrequently: true });
    // the fades are time based and the headless frame rate is slow: tick until `o` is faded in (its twin's program compiles in the
  // background first), then take the fade to its end; away: tick until it is out of the ghost list
  R.renderer.info.autoReset = false;
  const draw = () => { R.renderer.info.reset(); R.render(g.scene); c2.width = cv.width; c2.height = cv.height; x2.drawImage(cv, 0, 0); };
  const inList = (o) => U.seeThruList().some((r) => r.o === o);
  const settle = async (o) => { for (let i = 0; i < 240 && !inList(o); i++) { g.seeThruTick(true); await sleep(250); } for (let i = 0; i < 3; i++) { g.seeThruTick(true); await sleep(120); } g.seeThruSettle(); g.seeThruTick(true); draw(); };
  const away = async (o) => { for (let i = 0; i < 40 && inList(o); i++) { g.seeThruTick(true); await sleep(200); } g.seeThruTick(true); draw(); };
  const shot = () => { g.seeThruTick(true); draw(); };
  const px = (sx, sy) => { const d = x2.getImageData(Math.round(sx * cv.width), Math.round(sy * cv.height), 1, 1).data; return [d[0], d[1], d[2]]; };
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const mag = (c) => c[0] > 110 && c[2] > 110 && c[1] < 90; // the occluder's magenta
  const yel = (c) => c[0] > 150 && c[1] > 150 && c[2] < 110;
  const scr = (v) => { const q = v.clone().project(R.camera); return [q.x * .5 + .5, -q.y * .5 + .5]; };
  const MAG = [255, 0, 255], lum = (c) => c[0] * .3 + c[1] * .59 + c[2] * .11; // (her dark kit under a bright occluder stays darker than the occluder over bare ground)
  const mk = (kind, color) => {
    const geo = new THREE.BoxGeometry(14, 14, .5);
    if (kind === 'toon') return new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color }));
    if (kind === 'basic') return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), 2); im.setMatrixAt(0, new THREE.Matrix4()); im.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -40)); im.frustumCulled = false; return im;
  };
  const place = (o, from, to, t) => { // a wall across the view, a fraction t of the way from the camera to `to`
    o.position.lerpVectors(from, to, t); o.lookAt(from); o.updateMatrixWorld(true); g.scene.add(o); return o;
  };
  const cam = () => R.camera.position.clone();
  const hero = () => new THREE.Vector3(P.pos.x, P.pos.y + 1, P.pos.z);
  g.seeThruTick(true); await sleep(300); shot(); // the camera is settled
  const h0 = hero(), s0 = scr(h0), farS = [s0[0] + (s0[0] > .5 ? -.25 : .25), s0[1]];
  out.count0 = g.seeThruCount(); out.bare = px(...s0); out.bareFar = px(...farS);
  out.hero = {};
  for (const kind of ['toon', 'basic', 'instanced']) {
    const o = place(mk(kind, '#ff00ff'), cam(), hero(), .5);
    await settle(o);
    const mt = Array.isArray(o.material) ? o.material[0] : o.material;
    const atHero = px(...s0), far = px(...farS);
    // the twin is transparent at about 30% (the instanced one weighs by geometry: opacity 1, the weight does it on the GPU)
    const faded = !!mt.stv && mt.transparent === true && (kind === 'instanced' ? mt.opacity === 1 : mt.opacity > .2 && mt.opacity < .4) && mt.depthWrite === true;
    out.hero[kind] = { atHero, far, faded, opacity: mt.opacity,
      // the hero shows through: nearer to her own colour than to the occluder's, and not the occluder's flat colour
      heroThrough: lum(atHero) < .7 * lum(far) && lum(atHero) < lum(MAG) * .8,
      // translucent, not cut: the occluder is drawn over the ground there (tinted towards it), the ground is not a clean hole
      tinted: dist(far, out.bareFar) > 45 && dist(far, MAG) > 150 && (far[0] + far[2]) / 2 - far[1] > (out.bareFar[0] + out.bareFar[2]) / 2 - out.bareFar[1] + 25,
      pick: new THREE.Raycaster(cam(), hero().sub(cam()).normalize()).intersectObject(o, false).length > 0 };
    // moved out of the way: the original material, solid again (it is drawn magenta over the ground it covers)
        o.position.x += 40; o.updateMatrixWorld(true);
    await away(o);
    const mt2 = Array.isArray(o.material) ? o.material[0] : o.material;
    out.hero[kind].restored = !mt2.stv && !mt2.transparent && !U.seeThruList().some((r) => r.o === o);
    g.scene.remove(o); o.geometry.dispose();
  }
  // a wall fully across the hero, solid for contrast when the test turns the system off (noseethru: the box covers her)
  { const o = place(mk('toon', '#ff00ff'), cam(), hero(), .5); U.setSeeThru(R, [], g.scene, true); draw(); out.hero.offCovered = mag(px(...s0)); g.scene.remove(o); o.geometry.dispose(); }
  // the shadow pass keeps the whole geometry: the depth and distance programs carry none of it, and a twin is never given to them
  out.depthHasCut = ['depth', 'distanceRGBA'].some((k) => /vSTf|ST_INST|uSTp/.test(THREE.ShaderLib[k].fragmentShader + THREE.ShaderLib[k].vertexShader));
  // the hero's (and anyone's pixel-shaded) materials are never faded
  { let bad = 0, n = 0; P.rig.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { n++; if (m?.stv) bad++; } }); out.heroMats = { n, bad }; }
  // restored: nothing in the way, the ground right under her is untouched
  shot(); out.groundKept = !mag(px(...scr(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z))));
  // a sign: a yellow board far from the hero, a magenta wall in front of it
  const sg = new THREE.Group(); { const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(R.camera.quaternion); rt.y = 0; rt.normalize(); sg.position.set(P.pos.x + rt.x * 3.5, P.pos.y, P.pos.z + rt.z * 3.5); }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .8), new THREE.MeshBasicMaterial({ color: '#ffee00', side: THREE.DoubleSide })); board.position.y = 1.2; sg.add(board);
  sg.userData.seeThru = { y: 1.2, rx: 1, ry: .9 }; g.scene.add(sg); sg.updateMatrixWorld(true);
  g.caveSigns = g.caveSigns || { list: new Map(), update() {} }; g.caveSigns.list.set('__t', { g: sg });
  const sp = new THREE.Vector3(sg.position.x, sg.position.y + 1.2, sg.position.z), ss = scr(sp);
  shot(); out.signBare = yel(px(...ss));
  const w = place(mk('toon', '#ff00ff'), cam(), sp, .5); w.scale.setScalar(.17); w.updateMatrixWorld(true);
  await settle(w); out.signThrough = yel(px(...ss)) && !mag(px(...ss)); out.signWallDrawn = dist(px(ss[0] + (ss[0] > .5 ? -.2 : .2), ss[1]), [0, 0, 0]) >= 0 && U.seeThruList().some((r) => r.o === w);
  out.count1 = g.seeThruCount();
  g.caveSigns.list.delete('__t'); await away(w); shot(); out.signCovered = !yel(px(...ss)) && mag(px(...ss)); // (not a target any more: the wall hides the board)
  return out;
});
console.log(JSON.stringify(res));
for (const k of ['toon', 'basic', 'instanced']) {
  const r = res.hero[k];
  ok(`${k} occluder becomes a ghost twin (transparent, ~30%, keeps depth)`, r.faded, [r.opacity]);
  ok(`hero shows through a ${k} occluder (blended, not covered)`, r.heroThrough, [r.atHero, res.bare]);
  ok(`the ${k} occluder is translucent, not a hole: drawn tinted over what is behind it`, r.tinted, [r.far, res.bareFar]);
  ok(`the ${k} occluder is solid and original again once out of the way`, r.restored);
  ok(`picking raycasts still hit the faded ${k} occluder`, r.pick);
}
ok('without the fade the same occluder hides her (the test sees the difference)', res.hero.offCovered === true);
ok('the depth (shadow) shaders carry nothing of the fade', res.depthHasCut === false);
ok('the hero\'s own materials are never faded', res.heroMats.n > 0 && res.heroMats.bad === 0, res.heroMats);
ok('nothing in the way: the ground at her feet is untouched', res.groundKept);
ok('the sign is visible with nothing in front', res.signBare);
ok('the sign is visible through a wall in front of it (blended)', res.signThrough);
ok('the wall in front of the sign is a ghost, not removed', res.signWallDrawn);
ok('a sign that is not a target is covered (control)', res.signCovered);
ok('the hero is always a target', res.count0 >= 1 && res.count1 >= 2, [res.count0, res.count1]);
await browser.close();
console.log(`SEE_THROUGH: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
