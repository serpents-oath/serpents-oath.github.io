// Roy 03.11: nothing may hide the hero or a cave sign (js/seethru.js). A bright occluder (a toon box, a basic box, an
// instanced box) is put between the camera and her: her screen spot must show her (not the occluder), the occluder must
// still be drawn elsewhere on screen, the same for a sign group (userData.seeThru), and the shadow pass must keep the full
// geometry (the depth material is untouched); take the occluder away and nothing is cut.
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
await page.goto(`http://127.0.0.1:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&gfx=high&god=1&lvl=5&story=ch1&place=elaia&hour=12&fullres`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
await page.waitForTimeout(4000);
const res = await page.evaluate(async () => {
  const THREE = await import('/js/three.module.min.js'), g = __g, R = g.R, P = g.player, out = {};
  g.cutscene = null; await new Promise((r) => setTimeout(r, 500));
  const cv = R.renderer.domElement, c2 = document.createElement('canvas'), x2 = c2.getContext('2d', { willReadFrequently: true });
  const shot = () => { g.seeThruTick(); R.render(g.scene); c2.width = cv.width; c2.height = cv.height; x2.drawImage(cv, 0, 0); };
  const px = (sx, sy) => { const d = x2.getImageData(Math.round(sx * cv.width), Math.round(sy * cv.height), 1, 1).data; return [d[0], d[1], d[2]]; };
  const mag = (c) => c[0] > 110 && c[2] > 110 && c[1] < 90; // the occluder's magenta
  const yel = (c) => c[0] > 150 && c[1] > 150 && c[2] < 110;
  const scr = (v) => { const q = v.clone().project(R.camera); return [q.x * .5 + .5, -q.y * .5 + .5]; };
  const mk = (kind, color) => {
    const geo = new THREE.BoxGeometry(14, 14, .5);
    if (kind === 'toon') return new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color }));
    if (kind === 'basic') return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), 2); im.setMatrixAt(0, new THREE.Matrix4()); im.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -300)); im.frustumCulled = false; return im;
  };
  const place = (o, from, to, t, up) => { // a wall across the view, a fraction t of the way from the camera to `to`
    o.position.lerpVectors(from, to, t); o.lookAt(from); o.updateMatrixWorld(true); g.scene.add(o); return o;
  };
  const cam = () => R.camera.position.clone();
  const hero = () => new THREE.Vector3(P.pos.x, P.pos.y + 1, P.pos.z);
  shot(); // the camera is settled
  const h0 = hero(), s0 = scr(h0);
  out.count0 = g.seeThruCount(); out.bare = px(...s0);
  for (const kind of ['toon', 'basic', 'instanced']) {
    const o = place(mk(kind, '#ff00ff'), cam(), hero(), .5);
    shot();
    out.hero = out.hero || {};
    const atHero = px(...s0), far = px(s0[0] + (s0[0] > .5 ? -.25 : .25), s0[1]);
    out.hero[kind] = { same: Math.abs(atHero[0] - out.bare[0]) + Math.abs(atHero[1] - out.bare[1]) + Math.abs(atHero[2] - out.bare[2]) < 60, atHero, far, heroCovered: mag(atHero), occluderStillDrawn: mag(far) };
    if (kind === 'toon') { // her own render without the cutout (count 0): the box covers her
      const u = await import('/js/seethru.js'); // (the same module instance main.js uses)
      u.setSeeThru(R, []); R.render(g.scene); c2.width = cv.width; c2.height = cv.height; x2.drawImage(cv, 0, 0); out.hero.offCovered = mag(px(...s0));
    }
    g.scene.remove(o); o.geometry.dispose();
  }
  // the shadow pass keeps the whole geometry: a depth material compiled on the same occluder has no cutout code
  out.depthHasCut = THREE.ShaderLib.depth.fragmentShader.includes('seeThruCut') || THREE.ShaderLib.distanceRGBA.fragmentShader.includes('seeThruCut');
  // restored: nothing in the way, the ground right under her is not cut
  shot(); out.groundKept = !mag(px(...scr(new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z)))) ;
  // a sign: a yellow board far from the hero, a magenta wall in front of it
  const sg = new THREE.Group(); { const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(R.camera.quaternion); rt.y = 0; rt.normalize(); sg.position.set(P.pos.x + rt.x * 3.5, P.pos.y, P.pos.z + rt.z * 3.5); }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .8), new THREE.MeshBasicMaterial({ color: '#ffee00', side: THREE.DoubleSide })); board.position.y = 1.2; sg.add(board);
  sg.userData.seeThru = { y: 1.2, rx: 1, ry: .9 }; g.scene.add(sg); sg.updateMatrixWorld(true);
  g.caveSigns = g.caveSigns || { list: new Map(), update() {} }; g.caveSigns.list.set('__t', { g: sg });
  const sp = new THREE.Vector3(sg.position.x, sg.position.y + 1.2, sg.position.z), ss = scr(sp);
  shot(); out.signBare = yel(px(...ss));
  const w = place(mk('toon', '#ff00ff'), cam(), sp, .5); w.scale.setScalar(.7); w.updateMatrixWorld(true);
  shot(); out.signThrough = yel(px(...ss)); out.signWallDrawn = mag(px(ss[0] + (ss[0] > .5 ? -.2 : .2), ss[1]));
  g.caveSigns.list.delete('__t'); shot(); out.signCovered = !yel(px(...ss)) && mag(px(...ss)); // (not a target any more: the wall hides the board)
  out.count1 = g.seeThruCount();
  return out;
});
console.log(JSON.stringify(res));
for (const k of ['toon', 'basic', 'instanced']) {
  ok(`hero visible through a ${k} occluder, as without it`, !res.hero[k].heroCovered && res.hero[k].same, [res.hero[k].atHero, res.bare]);
  ok(`the ${k} occluder is still drawn beside the cutout`, res.hero[k].occluderStillDrawn, res.hero[k].far);
}
ok('without the cutout the same occluder hides her (the test sees the difference)', res.hero.offCovered === true);
ok('the depth (shadow) shader carries no cutout', res.depthHasCut === false);
ok('nothing in the way: the ground at her feet is not cut', res.groundKept);
ok('the sign is visible with nothing in front', res.signBare);
ok('the sign is visible through a wall in front of it', res.signThrough);
ok('the wall is still drawn beside the sign', res.signWallDrawn);
ok('a sign that is not a target is covered (control)', res.signCovered);
ok('the hero is always a target', res.count0 >= 1 && res.count1 >= 1, [res.count0, res.count1]);
await browser.close();
console.log(`SEE_THROUGH: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
