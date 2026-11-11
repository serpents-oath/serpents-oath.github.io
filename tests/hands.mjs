// Hands with fingers (Roy 29.10: "real fingers and everything, proportional to the body / the rest of the arm"; js/hands.js,
// ?hands=a|b|c, b1|b2|b3: B with a wrist in place of the ball, and final: B1 toward Roy's reference, the default). For each option, in the hands viewer page (tools/hands-view.html, no game boot):
//   1. the hand: a palm, 4 fingers and a thumb on each hand bone of Val, a man (online hero) and townsfolk; faceless rigs keep
//      the ball; ?hands=old (the ball, as before) gives no one hands; the default is final
//   2. proportion: the hand (wrist to the middle fingertip, open) is 0.55-0.75 of the forearm, about as wide as the wrist
//   3. the grip: round a handle of every radius the weapons have (1.6-4.5 cm) no finger vertex is inside the handle (no
//      clipping) and the fingers reach round its far side (they wrap it)
//   4. the poses follow what the rig does: a sword, a bow, a dagger, a staff gripped (sized to the handle); the left hand on a
//      great weapon's or spear's haft; a townsman's staff (it stands along the bone: gripped turned); open in a skill;
//      a fist running empty-handed and behind a shield; relaxed otherwise
//   5. cost: triangles a hand, and the hand is one part on the hand bone in the skin's own material (rigbatch merges it)
//   6. b1-b3: no ball; the wrist starts on the forearm's own rim, the forearm open there; weights forearm -> hand; batched,
//      the hand bends with the forearm bone; b3's cuff only over a bracer
//   PORT=9806 node tests/hands.mjs   (the default is now final; ?hands=old the ball)
// Prints one line per check and "HANDS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9806);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const CHECK = async (opt) => {
  const THREE = await import('/js/three.module.min.js'), M = await import('/js/models.js'), C = await import('/js/cast.js'), W = await import('/js/weapons.js'), J = await import('/js/online/jobmodels.js'), R = await import('/js/render.js'), Hn = await import('/js/hands.js'), HE = await import('/js/online/heroes.js');
  const out = { opt: Hn.HANDS };
  const man = () => HE.makeHero({ body: 'm', hair: 'm_crop', hair_color: 'black', skin: 'skin_1', outfit: 'm_battle_kit', weapon: 'sword' }, { weapon: false });
  const rigs = { V: M.makeV(), man: man(), v3: C.makeVillager(3), v8: C.makeVillager(8), elder: C.CAST.elder(), shade: C.CAST.lostSoul ? C.CAST.lostSoul() : null };
  out.has = {}; for (const [k, r] of Object.entries(rigs)) if (r) out.has[k] = !!(r.hands && [r.handL, r.elbowL].includes(r.hands.L.skin.parent) && [r.handR, r.elbowR].includes(r.hands.R.skin.parent));
  // proportion (Val): wrist (forearm's end) to the middle fingertip, open; the forearm elbow to wrist
  if (opt !== 'old') {
    const hs = Hn.handSize(opt); out.len = hs.len; out.forearm = .28; out.width = hs.palm; out.wrist = .096;
    // the grip, round handles of every size: no vertex inside the handle (12 cm along it, round the grip), and the fingers reach its far side
    // (b1-b3: not the wrist's rim, at y .04 on the forearm's end, which a 4.4 cm haft reaches anyway)
    out.grip = [];
    for (const rh of [.016, .024, .032, .04, .044]) {
      const s = Hn.handGeo(opt, 'grip:' + rh, 'R', 1).skin, p = s.attributes.position; let inside = 0, far = 0;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(z) < .06 && y < .0395 && Math.hypot(x, y) < rh * .97) inside++; if (x < -rh * .5 && Math.hypot(x, y) < rh * 1.9) far++; }
      out.grip.push({ rh, inside, far, n: p.count });
    }
    out.tris = { relaxed: Hn.handTris(opt, 'relaxed'), grip: Hn.handTris(opt, 'grip:0.028'), open: Hn.handTris(opt, 'open'), fist: Hn.handTris(opt, 'fist') };
  }
  // poses: step a rig in a state and read both hands' poses
  const jobW = (id) => { const g = new THREE.Group(); J.LOOKS[id](g); R.addOutline(g); return g; };
  const pose = (r, st = {}, n = 20) => { for (let i = 0; i < n; i++) M.animateRig(r, 1 / 60, st); return r.hands ? [r.hands.R.pose, r.hands.L.pose] : null; };
  const V = (eq) => { const r = M.makeV(); eq?.(r); return r; };
  out.poses = {
    sword: pose(V((r) => M.equipWeapon(r, W.makeWeapon('village_blade'), 'blade'))),
    bow: pose(V((r) => M.equipWeapon(r, { right: jobW('arc_cretan_bow') }, 'blade'))),
    dagger: pose(V((r) => M.equipWeapon(r, { right: jobW('rog_harbor_shiv') }, 'blade'))),
    staff: pose(V((r) => M.equipWeapon(r, { right: jobW('mag_crook_staff') }, 'twohand'))),
    spear: pose(V((r) => M.equipWeapon(r, W.makeWeapon('village_spear'), 'polearm'))),
    great: pose(V((r) => M.equipWeapon(r, W.makeWeapon('set_argive_sword2'), 'twohand'))),
    dual: pose(V((r) => M.equipWeapon(r, W.makeWeapon('set_sparta_dualSword'), 'dual'))),
    cast: pose(V((r) => { r.unarmed = true; for (const k of ['sword', 'shield']) if (r[k]) r[k].visible = false; }), { skill: { id: 'gaze', t: .5 } }),
    run: pose(V((r) => { r.unarmed = true; for (const k of ['sword', 'shield']) if (r[k]) r[k].visible = false; }), { moving: true, run: true, speed: 1.55 }),
    rest: pose(V((r) => { r.unarmed = true; for (const k of ['sword', 'shield']) if (r[k]) r[k].visible = false; })),
    shield: pose(V()),
    elder: pose(C.CAST.elder()),
  };
  // the hand part: one mesh in the old ball's (skin) material on the bone, outlined, castShadow, no new materials but the nails' and wraps'
  const r = rigs.V; if (r.hands) { const h = r.hands.R; out.line = h.line ? { hull: h.line.children.some((c) => c.userData.outline), shadow: h.line.castShadow, bend: !!h.line.geometry.attributes.bend } : null; out.part = { mat: h.skin.material === h.ball.material, hull: h.skin.children.some((c) => c.userData.outline && c.geometry === h.skin.geometry), shadow: h.skin.castShadow }; }
  // b1-b3 (Roy 29.10, second round: "a ball isn't necessary to connect the hand and the wrist"): no ball; the wrist starts on
  // the forearm's own rim (no step, no gap), the forearm is open there (no cap to outline); the wrist's weights run from the
  // forearm (1) to the hand (0); batched, the hand's part bends with the forearm bone as its second bone; b3's cuff on a bracer
  if (/^b\d|final/.test(opt)) {
    out.wr = {};
    for (const k of ['V', 'man', 'v3', 'elder']) {
      const r = rigs[k]; if (!r?.hands) { out.wr[k] = null; continue; }
      const h = r.hands.R, g = h.skin.geometry, p = g.attributes.position, b = g.attributes.bend, rim = r.hands.fa?.rim || [];
      const fore = r.elbowR.children.find((m) => m.isMesh && m.geometry.userData?.capless);
      let miss = 0; for (const q of rim) { let best = 1; for (let i = 0; i < p.count; i++) best = Math.min(best, Math.hypot(p.getX(i) - q.x, p.getY(i) - q.y, p.getZ(i) - q.z)); if (best > .001) miss++; }
      let wTop = 1, wTip = 0, ymin = 1, ymax = -1; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y >= rim[0]?.y - 1e-4) wTop = Math.min(wTop, b.getX(i)); if (y < ymin) { ymin = y; wTip = b.getX(i); } ymax = Math.max(ymax, y); }
      out.wr[k] = { ball: h.ball.visible, rim: rim.length, miss, capless: !!fore && fore.geometry.index.count < fore.geometry.attributes.position.count * 6, wTop: +wTop.toFixed(2), wTip: +wTip.toFixed(2), bendTo: h.skin.userData.bend === r.elbowR || !!r.hands.park,
        cuff: r.elbowR.children.filter((c) => c.userData.cuff).length };
    }
    // batched as the game draws it: Val with a sword (her hand bent ~1.5 rad at rest), a few frames to learn which bones move
    const scene = window.__scene, Rr = window.__R, Vs = rigs.V; M.equipWeapon(Vs, W.makeWeapon('village_blade'), 'blade'); scene.add(Vs.root);
    for (let i = 0; i < 20; i++) { await new Promise(requestAnimationFrame); M.animateRig(Vs, 1 / 60, {}); Rr.render(scene); }
    const rb = Vs.root.userData.rb, rec = rb && [...rb.cache.values()].find((x) => x.sources.has(Vs.hands.R.skin)); // (hands82: a gripping hand turns about its handle on the hand bone, so its part may be a bone of its own)
    out.batch = { ready: !!rb?.ready, bend: rec?.bend?.to === Vs.elbowR, twice: rb?.skeleton ? rb.skeleton.bones.filter((x) => x === Vs.elbowR).length : 0 };
    scene.remove(Vs.root);
  }
  return out;
};

for (const opt of ['old', 'a', 'b', 'c', 'b1', 'b2', 'b3', 'final']) {
  const ctx = await browser.newContext(); await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/tools/hands-view.html?hands=${opt}&cells=who=solo,opt=${opt === 'old' ? 'b' : opt}&w=64&h=64`);
  await page.waitForFunction(() => window.done, null, { timeout: 180000 });
  const o = await page.evaluate(`(${CHECK})(${JSON.stringify(opt)})`);
  const T = `[${opt}]`;
  ok(`${T} the page reads the option`, o.opt === opt, o.opt);
  if (opt === 'old') { ok(`${T} no one gets hands (as before)`, Object.values(o.has).every((v) => !v), o.has); ok(`${T} poses untouched`, Object.values(o.poses).every((p) => p === null)); await ctx.close(); continue; }
  ok(`${T} Val, a man, townsfolk and an elder have both hands`, o.has.V && o.has.man && o.has.v3 && o.has.v8 && o.has.elder, o.has);
  if ('shade' in o.has) ok(`${T} a faceless shade keeps the ball`, !o.has.shade);
  ok(`${T} hand length 0.55-0.75 of the forearm`, o.len / o.forearm > .55 && o.len / o.forearm < .75, { len: +o.len.toFixed(3), ratio: +(o.len / o.forearm).toFixed(2) });
  ok(`${T} palm about as wide as the wrist (0.8-1.25)`, o.width / o.wrist > .8 && o.width / o.wrist < 1.25, +(o.width / o.wrist).toFixed(2));
  ok(`${T} no finger inside a handle of 1.6-4.4 cm`, o.grip.every((g) => g.inside === 0), o.grip.map((g) => g.inside));
  ok(`${T} the fingers reach round the handle's far side`, o.grip.every((g) => g.far > 8), o.grip.map((g) => g.far));
  const tb = /^b\d/.test(opt) ? 1200 : opt === 'final' ? 1300 : 1100; // (b1-b3: B and its wrist; final: and its creases)
  ok(`${T} triangles a hand under ${tb}`, Math.max(...Object.values(o.tris)) < tb, o.tris);
  const P = o.poses, g = (p) => /^grip/.test(p || '');
  ok(`${T} a sword gripped (right), the left hand a fist behind the shield`, g(P.sword[0]) && P.sword[1] === 'fist', P.sword);
  ok(`${T} a bow, a dagger, a staff gripped`, g(P.bow[0]) && g(P.dagger[0]) && g(P.staff[0]), [P.bow[0], P.dagger[0], P.staff[0]]);
  ok(`${T} grips sized to the handle (bow riser thicker than the dagger)`, +P.bow[0].split(':')[1] > +P.dagger[0].split(':')[1], [P.bow[0], P.dagger[0]]);
  ok(`${T} the left hand on a spear's and a great sword's haft`, g(P.spear[1]) && g(P.great[1]), [P.spear, P.great]);
  ok(`${T} a pair: a blade in each fist`, g(P.dual[0]) && g(P.dual[1]), P.dual);
  ok(`${T} open hands casting, fists running, relaxed at rest`, P.cast.join() === 'open,open' && P.run.join() === 'fist,fist' && P.rest.join() === 'relaxed,relaxed', [P.cast, P.run, P.rest]);
  ok(`${T} an elder's upright staff gripped round its pole`, /^gripy/.test(P.elder[0]), P.elder);
  ok(`${T} the hand is one outlined, shadowed part in the skin's material`, o.part && o.part.mat && o.part.hull && o.part.shadow, o.part);
  if (o.wr) {
    const W = Object.entries(o.wr).filter(([, w]) => w);
    ok(`${T} no ball at the wrist (Val, a man, townsfolk, an elder)`, W.length === 4 && W.every(([, w]) => !w.ball), o.wr);
    ok(`${T} the wrist starts on the forearm's own rim (no step, no gap)`, W.every(([, w]) => w.rim >= 6 && w.miss === 0), W.map(([k, w]) => [k, w.rim, w.miss]));
    ok(`${T} the forearm is open at the wrist (no cap outlined at the joint)`, W.every(([, w]) => w.capless), W.map(([k, w]) => [k, w.capless]));
    ok(`${T} the wrist's weights: the forearm's at its end, the hand's at the fingertips`, W.every(([, w]) => w.wTop > .99 && w.wTip < .01 && w.bendTo), W.map(([k, w]) => [k, w.wTop, w.wTip, w.bendTo]));
    ok(`${T} batched, the hand bends with the forearm as its second bone (no part drawn alone)`, o.batch.ready && o.batch.bend && o.batch.twice === 2, o.batch);
    if (opt === 'final') ok(`${T} creases (the wrist, each knuckle): a part a shade darker, no outline, no shadow, bending with the wrist`, o.line && !o.line.hull && !o.line.shadow && o.line.bend, o.line);
    if (opt === 'b3') ok(`${T} a cuff over Val's and the man's bracers, none on a bare villager's arm`, o.wr.V.cuff === 1 && o.wr.man.cuff === 1 && o.wr.v3.cuff === 0, W.map(([k, w]) => [k, w.cuff]));
    else ok(`${T} no cuff`, W.every(([, w]) => !w.cuff), W.map(([k, w]) => [k, w.cuff]));
  }
  ok(`${T} no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
}
await browser.close(); srv.close();
console.log(`HANDS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
