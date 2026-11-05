// Soft particles (Roy 05.11, the bow charge preview: "you see all the squares around the character? ... in general in the
// game, take this out, make it into something much more subtle"). The real engine in headless Chromium (online):
//   batch    the particle batch (entities.js Particles, fxbatch.js) is one instanced mesh of camera-facing quads (no box
//            geometry), one shared soft texture (softfx.js), and still draws: particles thrown change the picture, the batch
//            holds them all in one instanced draw; they fade out smoothly and are tinted by their colour (not grey)
//   charge   the bow's charge (held press) and its charged release throw no cube: nothing in the scene with a box geometry
//            (but the loosed arrow) comes or goes, the motes are soft dots, few of them (at most 10 alive while it builds)
//   kit      the skill kit's debris, trail, core and impact chips, seg10's cube() motes and seg01's SK.box motes are soft
//            sprites: no Mesh with a box geometry among them
//   nofxinst with ?nofxinst the particles are sprites wearing the same texture
//   errors   no page errors
//   PORT=9875 node tests/soft_fx.mjs        (serves this folder on PORT)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9875);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const errors = [];
try {
  const o = await openGame(browser, PORT, { lvl: 40, w: 640, h: 360, label: 'soft', q: '&gfx=high' }); errors.push(...o.errors);
  const page = o.page;
  await quiet(page); await freshServer(page);
  await page.evaluate(() => { for (const e of document.body.children) if (e.id !== 'view') e.style.visibility = 'hidden'; __g.cam.zoom = .35; });
  await sleep(1200);
  // ------------------------------------------------------------------------------------------------ the batch
  const B = await page.evaluate(async () => {
    const g = __g, p = g.player, S = await import('/js/softfx.js'), b = g.fx.batch, R = g.R;
    g.paused = true; g.fx.clear(); R.post.uniforms.fade.value = 0;
    const px = () => { R.render(g.scene); const gl = R.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const before = px();
    g.fx.spawn({ x: p.pos.x + .8, y: p.pos.y + 1.2, z: p.pos.z }, 40, { colors: ['#ff3030', '#ff8080'], speed: .3, life: 3, gravity: 0, size: .25 });
    g.fx.update(.05);
    const after = px(); let diff = 0, reddish = 0;
    for (let i = 0; i < before.length; i += 4) { const d = Math.abs(after[i] - before[i]) + Math.abs(after[i + 1] - before[i + 1]) + Math.abs(after[i + 2] - before[i + 2]); if (d > 24) { diff++; if (after[i] - before[i] > after[i + 2] - before[i + 2]) reddish++; } }
    const m = b?.mesh, live = g.fx.live.length;
    const c0 = g.fx.live[0]?.material.color.clone(), op0 = g.fx.live[0]?.material.opacity;
    const ops = []; for (let i = 0; i < 6; i++) { g.fx.update(.4); ops.push(+(g.fx.live[0]?.material.opacity ?? 0).toFixed(3)); }
    return { geo: g.fx.geo.type, mgeo: m?.geometry.type, inst: !!m?.isInstancedMesh, count: m?.count, live, inScene: m?.parent === g.scene,
      map: m?.material.uniforms?.map?.value === S.softTexture(), diff, reddish, grey: c0 ? Math.abs(c0.r - c0.g) < .05 && Math.abs(c0.g - c0.b) < .05 : null, op0, ops,
      boxes: g.scene.children.filter((c) => c.userData?.fx && c.geometry?.type === 'BoxGeometry').length };
  });
  ok('batch: the particles are camera-facing quads, no box geometry', B.geo === 'PlaneGeometry' && B.mgeo === 'PlaneGeometry' && B.boxes === 0, B);
  ok('batch: one instanced mesh in the scene, wearing the one shared soft texture', B.inst && B.inScene && B.map, B);
  ok('batch: it still draws (the thrown particles change the picture, tinted red)', B.diff > 40 && B.reddish > B.diff * .5 && B.count === B.live && B.live > 0, { diff: B.diff, reddish: B.reddish, count: B.count, live: B.live });
  ok('batch: a particle keeps its own colour (not grey) and fades out smoothly', B.grey === false && B.ops.every((v, i) => i === 0 || v <= B.ops[i - 1] + 1e-6) && B.ops.filter((v, i) => i && v < B.ops[i - 1]).length >= 3, { op0: B.op0, ops: B.ops });
  // ------------------------------------------------------------------------------------------------ the bow's charge
  const C = await page.evaluate(async () => {
    const g = __g, Cat = await import('/js/catalog.js'), H = g.hero, p = g.player, bow = 'sa_arc_shepherd_bow@40', arrows = g.jobArms.namedId('arc_bronze_arrows');
    for (const id of [bow, arrows]) Cat.resolve(id);
    if (!H.weapons.includes(bow)) H.weapons.push(bow); H.gear.shield = null; p.equip(bow);
    if (!H.gearOwned.includes(arrows)) H.gearOwned.push(arrows); H.wear(arrows); p.wearGear();
    g.godmode = true; g.fx.clear();
    const cc = p.cancelCharge; p.cancelCharge = function () { if (window.__hold) return; return cc.call(this); };
    const cam = g.R.camera;
    const step = (ctl = {}, first = {}) => { const dt = 1 / 60; g.time = (g.time || 0) + dt; p.update(dt, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false, ...ctl, ...first }); for (let j = g.updaters.length - 1; j >= 0; j--) if (g.updaters[j].fn(dt) === false) g.updaters.splice(j, 1); g.fx.update(dt); g.cfx.update(dt, cam); g.skillFx.update(dt, cam); g.skillCore.kit.update(dt); };
    const arrowOf = (c) => { for (let q = c; q; q = q.parent) if (q.userData?.kind === 'arrow') return true; return false; }; // (the loosed arrow is a model, not an effect)
    const seen = new Set(); let first = true, extra = [];
    const boxes = () => { let n = 0; g.scene.traverse((c) => { if (c.isMesh && c.geometry?.type === 'BoxGeometry' && c.visible && !arrowOf(c)) { n++; if (first) seen.add(c); else if (!seen.has(c) && extra.length < 3) { seen.add(c); let q = c, path = []; while (q && path.length < 6) { path.push((q.name || q.type) + (q.userData?.kind ? ':' + q.userData.kind : '')); q = q.parent; } extra.push(path.join('<')); } } }); first = false; return n; };
    p.cancelAttack(); p.charge = -1; p.holdT = 0; p.atkCd = 0; for (let i = 0; i < 30; i++) step();
    const b0 = boxes(); let peak = 0, build = 0, charged = false, maxBoxes = b0, minBoxes = b0; window.__hold = true;
    step({ attackHeld: true }, { attack: true });
    for (let i = 0; i < 110; i++) { step({ attackHeld: true }); if (p.charge >= 0) charged = true; if (i > 30) peak = Math.max(peak, g.fx.live.length); if (i > 30 && !p.chargeFull) build = Math.max(build, g.fx.live.length); const n = boxes(); maxBoxes = Math.max(maxBoxes, n); minBoxes = Math.min(minBoxes, n); }
    const full = p.chargeFull; step(); const rel = []; for (let i = 0; i < 12; i++) { step(); rel.push(g.fx.live.length); const n = boxes(); maxBoxes = Math.max(maxBoxes, n); minBoxes = Math.min(minBoxes, n); }
    window.__hold = false;
    return { charged, full, peak, build, b0, maxBoxes, minBoxes, rel: Math.max(...rel), extra, sprites: g.fx.live.every((q) => !q.geometry || q.geometry.type !== 'BoxGeometry') };
  });
  ok('charge: the held press charges (to full) and throws motes', C.charged && C.full && C.peak > 0, C);
  ok('charge: through the charge and its release no box comes or goes in the scene', C.maxBoxes === C.b0 && C.minBoxes === C.b0, C);
  ok('charge: few soft motes, not a cloud (at most 10 alive while it builds, 22 with the full-charge flare, 24 after the release)', C.build <= 10 && C.peak <= 22 && C.rel <= 24 && C.sprites, C);
  // ------------------------------------------------------------------------------------------------ the skill kit
  const K = await page.evaluate(async () => {
    const g = __g, p = g.player, k = g.skillCore.kit, s10 = await import('/js/skillpacks/seg10.js'), s01 = await import('/js/skillpacks/seg01.js');
    for (const e of [...k.live]) k.kill(e);
    const P = { x: p.pos.x + 1, y: p.pos.y, z: p.pos.z };
    k.debris(P, { n: 12, size: .2 }); k.debris(P, { n: 6, slab: true });
    const orb = k.core({ x: P.x, y: P.y + 1, z: P.z }, { color: '#ff8a3a', r: .15, life: .6 });
    k.trail(() => orb.obj.position, { color: '#ff8a3a', size: .14, life: .3, dur: .5, every: .01 });
    k.impact({ x: P.x, y: P.y, z: P.z }, { color: '#ffd24a', chips: 6 });
    const c = { g, kit: k }; s10.cube(c, { x: P.x, y: P.y + 1.5, z: P.z }, '#ffcf5a', .12, .5, (en, kk, m) => { m.scale.setScalar(.12 * (1 - kk * .5)); m.material.opacity = 1 - kk; });
    const sb = s01.SK.box('#7ad8f0', .1, null, null, true), shaped = s01.SK.box('#6a5438', .3, .22, .75);
    for (let i = 0; i < 12; i++) k.update(1 / 60);
    let boxMesh = 0, sprites = 0; for (const e of k.live) e.obj?.traverse?.((o) => { if (o.isMesh && o.geometry?.type === 'BoxGeometry') boxMesh++; if (o.isSprite) sprites++; });
    const r = { pieces: k.live.length, boxMesh, sprites, skBoxSoft: !sb.isMesh && !!sb.material && sb.children[0]?.isSprite, shapedStays: shaped.isMesh && shaped.geometry.type === 'BoxGeometry' };
    for (const e of [...k.live]) k.kill(e);
    return r;
  });
  ok('kit: debris, trail, core, impact chips and cube() motes are soft sprites (no box mesh among them)', K.pieces > 5 && K.boxMesh === 0 && K.sprites > 5, K);
  ok('kit: SK.box of one size is a soft dot, a shaped SK.box stays a box', K.skBoxSoft && K.shapedStays, K);
  await o.ctx.close();
  // ------------------------------------------------------------------------------------------------ ?nofxinst
  const o2 = await openGame(browser, PORT, { lvl: 40, w: 480, h: 270, label: 'nofxinst', q: '&nofxinst' }); errors.push(...o2.errors);
  const N = await o2.page.evaluate(async () => { const g = __g, p = g.player, S = await import('/js/softfx.js'); g.fx.spawn({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, 10, { colors: ['#ffd24a'] }); g.fx.update(.05); await new Promise((r) => setTimeout(r, 200));
    return { batch: !!g.fx.batch, n: g.fx.live.length, extra, sprites: g.fx.live.every((q) => q.isSprite && q.material.map === S.softTexture() && q.parent === g.scene) }; });
  ok('nofxinst: the particles are sprites wearing the shared soft texture', !N.batch && N.n > 0 && N.sprites, N);
  await o2.ctx.close();
} finally {
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await browser.close(); srv.close?.();
  const t = tally(); console.log(`SOFT FX: ${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
}
