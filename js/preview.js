// Round 33 (Roy's spec §16): the 3D character preview. It draws V's own gameplay rig (g.player.rig: the same models, gear,
// wings and weapons, attached by the same code as in play) from a camera of its own, through the same pixel/outline pipeline
// as the game (render.js createRenderer), into the preview window's canvas. Nothing is copied or rebuilt: the rig's objects
// are only put on render layer 2 as well, which this camera alone sees (the speaker portrait uses layer 1, the world 0).
// Rotating the view turns the camera round her, never the rig, so viewing can't change anything in play.
// The renderer, its canvas and its two lights are made once, on the first open, and kept: hiding the window stops the
// drawing (render() is only called while it shows) and reopening it reuses them.
import * as THREE from './three.module.min.js';
import { createRenderer, LOOK } from './render.js';

const LAYER = 2;
const HD_PX = 13e5; // hd: the most pixels the canvas is drawn at
// v31b (Roy's satchel, option 4 "Side Satchel"): the preview is a small figure inside the satchel drawer now; `size` is the
// canvas's drawn size in css px (3:4), rendered at half that (shown 2x: hard pixels like the game), or at it with LOOK.native.
// hd: drawn at the screen's own pixels (up to 2x them, within HD_PX), smooth, with a lit-from-the-side look
// steady (invpreview, the satchel's figure): her frame from a fixed column of her body, drawn 0.8 of it (REF below)
export function createPreview(canvas, { size: css = [198, 264], hd = false, steady = false } = {}) {
  let scale = 1;
  const size = (css) => {
    if (!hd) return LOOK.native ? css.map(Math.round) : css.map((v) => Math.round(v / 2));
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), px = Math.max(1, css[0] * css[1]);
    scale = px * (dpr * 2) ** 2 <= HD_PX ? dpr * 2 : px * dpr * dpr <= HD_PX ? dpr : Math.sqrt(HD_PX / px);
    return css.map((v) => Math.max(8, Math.round(v * scale)));
  };
  const opts = { fixed: size(css), alpha: true, shadows: false, fov: 20 }, R = createRenderer(canvas, opts);
  R.camera.layers.set(LAYER); R.camera.near = 1; R.camera.far = 60; R.camera.updateProjectionMatrix(); R.post.uniforms.cNear.value = 1; R.post.uniforms.cFar.value = 60;
  const hdLook = () => {
    const U = R.post.uniforms;
    U.levels.value = 255; U.dither.value = 0; U.vig.value = .35; U.olw.value = Math.max(1, scale * .9); U.sat.value = 1.16;
    const samples = scale < 1.5 * Math.min(2, Math.max(1, window.devicePixelRatio || 1)) ? 4 : 0;
    if (R.rt.samples !== samples) { R.rt.samples = samples; R.rt.dispose(); }
  };
  if (hd) hdLook();
  let key = null, fill = null, hemi = null, rim = null, rim2 = null, scene = null, rig = null;
  const P = { yaw: hd ? -.55 : 0, yaw0: hd ? -.55 : 0, auto: false, zoom: 1, foot: -.84 };
  const tgt = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), off = new THREE.Vector3(), sc = new THREE.Vector3();
  // round 33 INV (Roy: "she's too tall, her head is cut off"): the camera is fitted to her actual shape, read in her own frame
  // (so it turns with her) every few tenths of a second and kept for a couple of seconds (wings beat, braids swing: the frame
  // doesn't pump), and at once when her gear changes (refit). Round 33 INV2 (Roy: "she should be right in the middle of the
  // window"): the frame is centred on HER BODY: her hips sideways, her head-to-feet column (helmet included) up and down.
  // Wings, weapons and shields widen the frame only up to EXTRA x what her body needs; past that they are cut at the edge.
  const FIT = { box: null, pts: [], body: [], samples: [], t: 0, d: 0, sx: 0, sy: 0, snap: true, tC: null, tBody: [], tPts: [], ref: null };
  const M = { top: .92, bot: .86, side: .92 }; // the share of the canvas she may fill (the bottom keeps room for the hint line)
  const EXTRA = 1.3; // (invpreview: not in the satchel's figure any more, see REF below)
  // pose170c (Roy 15.11: the spear's point up): a spear, staff or polearm stands upright beside her, its head well above her
  // own; the frame may widen further for it, so the head is not cut off at the top of the window
  const EXTRA_SHAFT = 1.6, SHAFTED = new Set(['spear', 'polearm', 'staff']);
  const TURN = { on: !/[?&]pvturn=0\b/.test(location.search), n: 36 }; // (pose170: the frame the same from every side, turnSets)
  // invpreview (Roy 19.11: "every time you put a garment on her, her size changes a little"; "make her 20% smaller"): her
  // body's frame came from the boxes of the meshes she wore, so a dress, a cuirass or a helmet changed the distance. Now the
  // frame is solved for a fixed column of her own body, read from her skeleton (never from what she wears): round the line
  // up through her hips, REF.rad wide, from her soles (her root, raised with her when flight wings lift her) to REF.top above
  // the middle of her head. Then she is drawn SMALL (0.8) of that fit. Her gear never moves the camera; only a spear, staff or
  // polearm may still widen the frame for its head (pose170c), placed by the weapon's own length, up to EXTRA_SHAFT x her
  // body's fit. The wheel only comes closer than this (ui.js). Only with `steady` (the satchel's figure); without it
  // (online/inspect.js) the frame is as before.
  const REF = { rad: .46, top: .34 }, SMALL = steady ? .8 : 1, headC = new THREE.Vector3();
  function refRing(r) {
    const hip = r.hip || r.torso; r.root.updateMatrixWorld(true); invM.copy(r.root.matrixWorld).invert();
    let hx = 0, hz = 0, top = 1.85;
    const lift = r.wings?.length && r._hov ? r._hov.y || 0 : 0; // (flight wings lift her body .4 m: the column rises with her, the same height)
    if (hip) { hip.getWorldPosition(V3).applyMatrix4(invM); hx = V3.x; hz = V3.z; }
    if (r.head) { r.head.localToWorld(headC.set(0, .19, 0)).applyMatrix4(invM); top = headC.y + REF.top; }
    const out = new Float32Array(TURN.n * 6);
    for (let j = 0; j < TURN.n; j++) { const a = j / TURN.n * Math.PI * 2, x = hx + Math.sin(a) * REF.rad, z = hz + Math.cos(a) * REF.rad; out.set([x, lift, z, x, top, z], j * 6); }
    // a shafted weapon's head, by the weapon's own length (stood upright on its butt beside her), never by how it hangs in
    // her hand now (that leans with what she wears)
    const W = r.weaponR, u = W?.userData; let shaft = [];
    if (u && Number.isFinite(u.tip)) { W.getWorldScale(V3); const ws = V3.z; r.root.getWorldScale(V3); shaft = [new Float32Array([hx, lift + (u.tip - (u.butt || 0)) * ws / (V3.y || 1) + .08, hz])]; }
    return { sets: [out], c: new THREE.Vector3(hx, (lift + top) / 2, hz), shaft };
  }
  const tmpM = new THREE.Matrix4(), invM = new THREE.Matrix4(), V3 = new THREE.Vector3();
  // what is not her body: wings (the back socket), the weapons in or on her, the shield on her arm or back
  const extrasOf = (r) => new Set([r.backSock, r.weaponR, r.weaponL, r.shieldL, r.shieldBase, r.shieldBack, r.sword, r.shield].filter(Boolean));
  // her shape in her root's frame, as drawn now: the corners of every visible mesh's own box (tight even when she is seen
  // turned, unlike one box round all of her), clipped to sane limits (a stray effect never shrinks her to a dot)
  function measure(r) {
    r.root.updateMatrixWorld(true);
    invM.copy(r.root.matrixWorld).invert();
    const out = [], body = [], b = new THREE.Box3(), xs = extrasOf(r);
    const isExtra = (o) => { for (let p = o; p && p !== r.root; p = p.parent) if (xs.has(p)) return true; return false; };
    r.root.traverseVisible((o) => {
      if (!(o.isMesh || o.isSkinnedMesh) || !o.geometry) return;
      const gm = o.geometry; if (!gm.boundingBox) gm.computeBoundingBox(); if (!gm.boundingBox || gm.boundingBox.isEmpty()) return;
      tmpM.multiplyMatrices(invM, o.matrixWorld);
      const { min, max } = gm.boundingBox, ex = isExtra(o);
      for (let i = 0; i < 8; i++) {
        V3.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(tmpM);
        if (!Number.isFinite(V3.x + V3.y + V3.z)) return;
        V3.x = Math.max(-3, Math.min(3, V3.x)); V3.y = Math.max(-.3, Math.min(4.5, V3.y)); V3.z = Math.max(-3, Math.min(3, V3.z));
        out.push(V3.x, V3.y, V3.z); if (!ex) { body.push(V3.x, V3.y, V3.z); b.expandByPoint(V3); }
      }
    });
    return body.length ? { pts: new Float32Array(out), body: new Float32Array(body), box: b } : null;
  }
  function bounds(r, dt) {
    FIT.t -= dt;
    if (FIT.t > 0 && FIT.box) return FIT.box;
    FIT.t = .35;
    const m = measure(r); if (!m) return FIT.box;
    FIT.samples.push(m); if (FIT.samples.length > 6) FIT.samples.shift(); // ~2 s of her poses (wings beat, braids swing)
    FIT.box = FIT.samples.reduce((u, x) => u.union(x.box), new THREE.Box3()); FIT.pts = FIT.samples.map((x) => x.pts); FIT.body = FIT.samples.map((x) => x.body);
    if (steady) FIT.ref = refRing(r); // (invpreview: her body's fixed column, from her skeleton)
    if (TURN.on) turnSets(r);
    return FIT.box;
  }
  // pose170 (Roy 14.11: "when you ROTATE it she seems to jump ZOOM IN / ZOOM OUT"): the frame was solved for the camera's
  // direction of the moment from her shape as seen from there, so her width (a weapon, wings, the arms) seen side-on or
  // face-on changed the distance and the centring at every step of a turn. Now her shape is taken round her standing
  // column: for her body and for everything she carries, the furthest any of it reaches from the line up through her hips
  // (a radius) and its lowest and highest points, laid out as rings of points round that line (TURN.n of them at the
  // bottom and at the top). The frame fitted to those rings is the same from every side (to within cos(pi / n)), so a turn
  // only turns her. Made only when her shape is measured again (every .35 s, or on a refit), never per frame.
  // ?pvturn=0: the frame of the moment's direction, as before.
  function turnSets(r) {
    const hip = r.hip || r.torso; let hx = 0, hz = 0;
    if (hip) { r.root.updateMatrixWorld(true); hip.getWorldPosition(V3).applyMatrix4(invM.copy(r.root.matrixWorld).invert()); hx = V3.x; hz = V3.z; }
    const ring = (sets) => {
      let rad = 0, y0 = Infinity, y1 = -Infinity;
      for (const P of sets) for (let i = 0; i < P.length; i += 3) { rad = Math.max(rad, Math.hypot(P[i] - hx, P[i + 2] - hz)); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
      if (!(y1 >= y0)) return [];
      const out = new Float32Array(TURN.n * 6);
      for (let j = 0; j < TURN.n; j++) { const a = j / TURN.n * Math.PI * 2, x = hx + Math.sin(a) * rad, z = hz + Math.cos(a) * rad; out.set([x, y0, z, x, y1, z], j * 6); }
      return [out];
    };
    FIT.tBody = ring(FIT.body); FIT.tPts = ring(FIT.pts);
    FIT.tC = new THREE.Vector3(hx, (FIT.box.min.y + FIT.box.max.y) / 2, hz);
  }
  // camera distance and centring for the camera's direction now. The sums run in her own frame: the camera's axes are turned
  // into it once (her root may be turned and scaled in the world)
  const qi = new THREE.Quaternion(), wsc = new THREE.Vector3(), hipL = new THREE.Vector3();
  function fit(r, a, dt) {
    const box = bounds(r, dt), cam = R.camera;
    if (!box) return null;
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), tanH = tanV * cam.aspect;
    const dir = new THREE.Vector3(Math.sin(a), .2, Math.cos(a)).normalize(); // from the target towards the camera
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right).normalize();
    const turn = TURN.on && FIT.tC, ALL = turn ? FIT.tPts : FIT.pts; // (pose170: the rings round her column)
    const BODY = steady ? FIT.ref.sets : turn ? FIT.tBody : FIT.body; // (invpreview: her body's fixed column, whatever she wears)
    const cl = steady ? FIT.ref.c.clone() : turn ? FIT.tC.clone() : box.getCenter(new THREE.Vector3()), c = cl.clone().applyMatrix4(r.root.matrixWorld);
    r.root.getWorldQuaternion(qi).invert(); r.root.getWorldScale(wsc); const s = wsc.y || 1;
    const R0 = right.clone().applyQuaternion(qi).multiplyScalar(s), U0 = up.clone().applyQuaternion(qi).multiplyScalar(s), D0 = dir.clone().applyQuaternion(qi).multiplyScalar(s);
    const fzA = turn ? 0 : 1; // (the rings: their silhouette, width and height, without the depth a ring has and her shape has not)
    const fz = steady ? 0 : fzA; // (invpreview: her fixed column is a ring too)
    const each = (sets, fn) => { const k = sets === BODY ? fz : fzA; for (const P of sets) for (let i = 0; i < P.length; i += 3) { const x = P[i] - cl.x, y = P[i + 1] - cl.y, z = P[i + 2] - cl.z; fn(x * R0.x + y * R0.y + z * R0.z, x * U0.x + y * U0.y + z * U0.z, k * (x * D0.x + y * D0.y + z * D0.z)); } };
    const solve = (sets, cx, cy) => { // the nearest distance at which every point fits, the target shifted (cx, cy) along right / up
      let d = 0;
      each(sets, (px, py, pz) => { const x = px - cx, y = py - cy; d = Math.max(d, pz + Math.abs(x) / (M.side * tanH), pz + (y > 0 ? y / (M.top * tanV) : -y / (M.bot * tanV))); });
      return d;
    };
    // sideways: her hips (the torso's pivot) on the window's centre line
    const hip = r.hip || r.torso;
    if (hip) { r.root.updateMatrixWorld(); hip.getWorldPosition(hipL).applyMatrix4(invM.copy(r.root.matrixWorld).invert()).sub(cl); } else hipL.set(0, 0, 0);
    const cx = hipL.x * R0.x + hipL.y * R0.y + hipL.z * R0.z;
    // up and down: her head-to-feet column in the middle (between the top and bottom margins)
    let cy = 0, d = solve(BODY, cx, 0);
    for (let k = 0; k < 2; k++) {
      let y0 = Infinity, y1 = -Infinity;
      each(BODY, (px, py, pz) => { const ny = (py - cy) / ((d - pz) * tanV), ty = ny < 0 ? ny / M.bot : ny / M.top; if (ty < y0) y0 = ty; if (ty > y1) y1 = ty; });
      cy += (y0 + y1) / 2 * d * tanV * (M.top + M.bot) / 2;
      d = solve(BODY, cx, cy);
    }
    // her gear may widen the frame, up to EXTRA x her body's own fit (then the edge cuts it). invpreview (steady): no more
    // (it changed her size with every garment); a shafted weapon's head still may, up to EXTRA_SHAFT x her body's own fit
    // (pose170c). Then the whole is drawn 0.8 of the fit (Roy: 20% smaller)
    const shaft = SHAFTED.has(r.weaponR?.userData?.style);
    if (!steady || shaft) d = Math.max(d, Math.min(solve(steady ? FIT.ref.shaft : ALL, cx, cy), d * (shaft ? EXTRA_SHAFT : EXTRA))); // (steady: her weapon's head, by its length)
    d /= SMALL;
    // smoothed (a turn or a new piece eases the frame rather than jumping it); the first frame and a refit snap
    const k = FIT.snap ? 1 : Math.min(1, dt * 6);
    FIT.d += (d - FIT.d) * k; FIT.sx += (cx - FIT.sx) * k; FIT.sy += (cy - FIT.sy) * k; FIT.snap = false;
    return { c, dir, right, up };
  }
  function lights(s) {
    if (scene === s) return;
    for (const l of [key, fill, hemi, rim, rim2]) l?.parent?.remove(l);
    key = new THREE.DirectionalLight('#fff1dc', 1.5); fill = new THREE.DirectionalLight('#b8c4ff', .55); hemi = new THREE.HemisphereLight('#fff4e0', '#4a3a5a', 1.1); // warm key, cool violet fill (the r33 look)
    if (hd) { key.intensity = 1.2; fill.intensity = .35; hemi.intensity = .62; rim = new THREE.DirectionalLight('#ffd9a8', 1.25); rim2 = new THREE.DirectionalLight('#a9c6ff', .9); } // (hd: two rims from behind)
    else rim = rim2 = null;
    for (const l of [key, fill, hemi, rim, rim2]) if (l) { l.layers.set(LAYER); s.add(l); if (l.target) s.add(l.target); }
    scene = s;
  }
  // inv156 (Roy 14.11: "the window itself stutters a bit"): her rig is drawn in a scene of the preview's own, lent to it for
  // the one draw and handed straight back to where it hangs (the same place among its parent's children, nothing else
  // touched): three no longer walks and re-matrixes the whole world (thousands of objects) for every preview frame only to
  // find her on layer 2. A holder carries her parent's world matrix, so she stands exactly as she stands in the world; the
  // lights are the same five; the scene has no fog or background (they were taken off for the draw before too): the
  // picture is the same, pixel for pixel
  const own = new THREE.Scene(), hold = new THREE.Group(); hold.matrixAutoUpdate = false; own.add(hold);
  function drawLent(root) {
    const par = root.parent, at = par ? par.children.indexOf(root) : -1;
    if (par) { hold.matrix.copy(par.matrixWorld); par.children.splice(at, 1); } else hold.matrix.identity();
    hold.matrixWorldNeedsUpdate = true; hold.children.push(root); root.parent = hold;
    R.only = root; // (rigbatch.js: only her batch is swapped in for this draw; the world's rigs are left alone)
    try { R.render(own); } finally {
      R.only = null; hold.children.length = 0; root.parent = par;
      if (par) par.children.splice(at, 0, root);
    }
  }
  function tag(r) { // every object of her rig on layer 2 too (new gear and weapons are added to the rig as she changes them)
    r.root.traverse((o) => { if (!o.layers.isEnabled(LAYER)) o.layers.enable(LAYER); });
  }
  return {
    canvas, state: P,
    // draw one frame of the rig `r` in scene `s`; dt turns the camera when auto-rotate is on and eases the fit
    render(s, r, dt = 0) {
      if (!s || !r?.root) return false;
      lights(own);
      if (rig !== r) { if (rig) rig.root.traverse((o) => o.layers.disable(LAYER)); rig = r; this.refit(); }
      tag(r);
      if (P.auto) P.yaw += dt * .6;
      r.root.getWorldPosition(tgt); r.root.getWorldQuaternion(q); r.root.getWorldScale(sc);
      e.setFromQuaternion(q, 'YXZ');
      const a = e.y + P.yaw, F = fit(r, a, dt);
      if (F) {
        const d = FIT.d / P.zoom;
        tgt.copy(F.c).addScaledVector(F.right, FIT.sx).addScaledVector(F.up, FIT.sy);
        R.camera.position.copy(tgt).addScaledVector(F.dir, d); R.camera.lookAt(tgt);
      } else { // (nothing measurable: the old fixed framing)
        const h = 1.85 * (sc.y || 1), d = 8.4 * h / 1.85 / P.zoom;
        tgt.y += h * .5; off.set(Math.sin(a) * d, d * .2, Math.cos(a) * d);
        R.camera.position.copy(tgt).add(off); R.camera.lookAt(tgt.x, tgt.y - h * .02, tgt.z);
      }
      if (hd && F) { // (hd: the lights turn with the camera's frame)
        const put = (l, x, y, z) => { l.position.copy(tgt).addScaledVector(F.right, x).addScaledVector(F.up, y).addScaledVector(F.dir, z); l.target.position.copy(tgt); };
        put(key, -3, 4, 4); put(fill, 4, 1, 2); put(rim, 3.2, 2.2, -4); put(rim2, -3.4, 1.2, -4);
      } else {
        key.position.copy(R.camera.position).add(off.set(-2.5, 4, 1.5)); key.target.position.copy(tgt);
        fill.position.copy(tgt).add(off.set(Math.sin(a + 2.4) * 4, 1, Math.cos(a + 2.4) * 4)); fill.target.position.copy(tgt);
        if (rim) { rim.position.copy(tgt).add(off.set(-Math.sin(a) * 4, 2, -Math.cos(a) * 4)); rim.target.position.copy(tgt); rim2.position.copy(rim.position); rim2.target.position.copy(tgt); }
      }
      R.camera.updateMatrixWorld(); P.foot = V3.set(0, 0, 0).applyMatrix4(r.root.matrixWorld).project(R.camera).y; // (where her feet stand: the window's ground shadow goes there)
      drawLent(r.root);
      return true;
    },
    // the canvas's drawn size changed (css px): false when its pixels stay the same
    setSize(css) {
      const px = size(css);
      if (px[0] === opts.fixed[0] && px[1] === opts.fixed[1]) return false;
      opts.fixed = px; R.resize(); if (hd) hdLook(); this.refit();
      return true;
    },
    size: () => [...opts.fixed],
    scale: () => scale,
    // her gear changed: measure her again now and snap the frame to it
    refit() { FIT.samples.length = 0; FIT.box = null; FIT.pts = []; FIT.body = []; FIT.tC = null; FIT.t = 0; FIT.snap = true; },
    // where her bounds fall in the canvas now, in NDC (-1..1), for the tests: {x0, x1, y0, y1} or null
    frameNdc() {
      if (!rig || !FIT.box) return null;
      const cam = R.camera; cam.updateMatrixWorld();
      const m = measure(rig); if (!m) return null;
      const ext = (P) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let i = 0; i < P.length; i += 3) { const p = V3.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(rig.root.matrixWorld).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
        return { x0, x1, y0, y1 }; };
      const hip = rig.hip || rig.torso, hx = hip ? hip.getWorldPosition(V3).project(cam).x : null;
      return { ...ext(m.pts), body: ext(m.body), hipX: hx, camD: cam.position.distanceTo(tgt) };
    },
    // let go of the rig (its objects leave layer 2)
    release() { if (rig) rig.root.traverse((o) => o.layers.disable(LAYER)); rig = null; },
  };
}
