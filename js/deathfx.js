// v31b (Roy, item 4): when V falls, a grave and her ghost.
// "When she dies I want an animation of a ghost with VAL's face, and even a grave. Until the player clicks continue on
// the you-died message it stays like that. The ghost itself should be animated, as if hovering in place... waiting for
// something to happen."
//
// The moment, from the blow that kills her (main.js onPlayerDeath calls start(), the card's button calls stop()):
//   0.0 - 0.5 s  on foot she sinks to one knee (p.anim.kneel)
//   0.5 - 1.4 s  the grave rises out of the ground where she fell (a low mound of fresh earth, a marble stele with her
//                sun-and-moon shield's emblem and a teal ribbon like her braids, a laurel wreath, flowers), with dust
//   0.6 - 1.6 s  her body sinks into it and is gone
//   0.9 - 2.1 s  her ghost rises out of the grave and comes up to its height
//   then         it hovers there: a slow bob, a small drift, its tail and braids swaying, the head looking about
//                and back toward the camera, motes rising off it, until continue.
// In water (swimming, or in a boat) there is no ground to dig: a laurel wreath with a little lamp floats on the water
// beside her instead, bobbing with it, and the ghost rises from where she was (over the boat, which it follows).
// The ghost is her own rig (makeV: her face, her teal hair, her physical braids) in see-through pale cyan, the legs given
// up for a wispy tail like the lost souls'. Built once and kept: each death puts the same ghost and grave back in the
// scene, so nothing piles up however often she falls. The camera (main.js g.cam.focus) comes in close and low over
// them and keeps them above the card. Nothing hunts a dead V (Enemy.target), so nothing strikes at the ghost.
import * as THREE from './three.module.min.js';
import { makeV, animateRig, setOutfit, setDress, liveV, box, tcyl, ball, cone, cyl, pivot, mat } from './models.js';
import { PAL, texturize, bakeDeep } from './props.js';

const PI = Math.PI;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeBack = (x) => { x = clamp01(x); const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const GHOST_OP = .62, HOVER = 1.05; // how see-through, and how high her feet's place floats over the grave (m)
const RO_DEPTH = 30, RO_COLOR = 31; // drawn after the water and the other see-through things: a depth pass, then the colour

export function DeathFx(g) {
  let ghost = null, grave = null, wreath = null, glow = null;
  const S = { hidden: [], on: false, t: 0, T: 0, at: new THREE.Vector3(), base: 0, yaw: 0, sea: false, boat: null, boatOff: new THREE.Vector3(), gOff: new THREE.Vector3(), turn: 0, sinkOk: false, rigHidden: false, moteT: 0, dust: false, sunk: 0, look: 0, lookT: 0, lookTo: 0 };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  // ---------------- the ghost: her rig in pale see-through cyan, a tail for legs ----------------
  function buildGhost() {
    const r = g.heroRig?.() || makeV(); // (BETA ONLINE: an online character's own body)
    const PALE = new THREE.Color('#c4f7ff'), mats = [], conv = new Map();
    const DEPTH = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true }); // (the nearest surface only: no inside showing through)
    const ghostMat = (m) => {
      if (conv.has(m)) return conv.get(m);
      const n = m.clone(); n.transparent = true; n.opacity = 0; n.depthWrite = false; n.depthFunc = THREE.LessEqualDepth;
      n.color.lerp(PALE, m.map ? .5 : .62);
      if (n.emissive) { n.emissive.set('#2fa6b8'); n.emissiveIntensity = .55; }
      mats.push(n); conv.set(m, n); return n;
    };
    const list = [];
    r.root.traverse((o) => { if (o.isMesh) list.push(o); });
    for (const o of list) {
      if (o.userData.outline) { o.visible = false; o.userData.ghostOutline = true; continue; }
      o.material = Array.isArray(o.material) ? o.material.map(ghostMat) : ghostMat(o.material);
      o.castShadow = false; o.receiveShadow = false; o.renderOrder = RO_COLOR;
      const d = new THREE.Mesh(o.geometry, DEPTH); d.renderOrder = RO_DEPTH; d.castShadow = false; d.userData.outline = true; d.raycast = () => {}; o.add(d);
    }
    // no legs, no arms in hand: a spirit
    r.legL.visible = r.legR.visible = false;
    // the tail: tapering wisps from under the skirt, curling back (lost souls' tail, models.js makeLostSoul)
    const TC = '#a6ece6', TC2 = '#7fd2cc';
    const tailMat = (c) => { const m = new THREE.MeshToonMaterial({ color: c, emissive: '#2a8a96', emissiveIntensity: .6, transparent: true, opacity: 0, depthWrite: false, depthFunc: THREE.LessEqualDepth }); mats.push(m); return m; };
    const tm = [tailMat(TC), tailMat(TC2)];
    const tail = []; let p = pivot(r.torso, 0, -.12, -.02);
    for (let i = 0; i < 6; i++) {
      const rt = .23 - i * .034, rb = Math.max(.025, .2 - i * .036);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, .24, 10), tm[i % 2]); m.position.y = -.12; m.scale.z = .82; m.renderOrder = RO_COLOR; p.add(m);
      const d = new THREE.Mesh(m.geometry, DEPTH); d.renderOrder = RO_DEPTH; m.add(d);
      tail.push(p); p = pivot(p, 0, -.22, 0);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.03, .2, 6), tm[0]); tip.rotation.x = PI; tip.position.y = -.08; tip.renderOrder = RO_COLOR; p.add(tip);
    r.ghostTail = tail; r.ghostMats = mats;
    r.root.userData.ghost = true;
    r.root.traverse((o) => { o.raycast = () => {}; }); // (never picked: the roof finder, the mouse aim)
    return r;
  }
  // a soft halo behind her (it carries the night)
  function buildGlow() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(190,250,255,0.9)'); gr.addColorStop(.35, 'rgba(120,225,235,0.35)'); gr.addColorStop(1, 'rgba(80,200,220,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.renderOrder = RO_DEPTH - 1; s.scale.set(2.6, 3.2, 1); s.raycast = () => {};
    return s;
  }

  // ---------------- the grave: fresh earth, a marble stele, her emblem, a teal ribbon, a laurel wreath ----------------
  function buildGrave() {
    const root = new THREE.Group(); root.name = 'vGrave';
    const p = { root, colliders: [] };
    const EA = '#7a5a40', EA2 = '#8e6c4c', EA3 = '#5e4430', GR = PAL.leaf, GR2 = PAL.leaf2;
    // the mound: stepped blocks of turned earth, longest along her (local z: from the stele toward the camera)
    box(root, 1.05, .5, 1.9, EA, 0, -.08, .55);
    box(root, .86, .2, 1.62, EA2, 0, .24, .55);
    box(root, .6, .12, 1.2, EA, 0, .38, .58);
    for (const [x, z, s] of [[-.5, -.2, .2], [.52, .1, .16], [-.46, 1.35, .18], [.5, 1.2, .22], [.1, 1.5, .15]]) box(root, s, s * .7, s, EA3, x, .1, z).rotation.y = x * 2;
    // grass round its foot
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, rx = .62 + (i % 3) * .05, rz = 1.05; const t = box(root, .14, .1 + (i % 2) * .06, .14, i % 2 ? GR : GR2, Math.cos(a) * rx, .08, .55 + Math.sin(a) * rz); t.rotation.y = a; }
    // the stele at her head
    box(root, 1.0, .2, .46, PAL.stone2, 0, .1, -.42);
    box(root, .84, .14, .36, PAL.stone, 0, .26, -.42);
    const st = pivot(root, 0, .33, -.42); st.rotation.x = -.05; st.rotation.z = .03;
    box(st, .7, 1.05, .17, PAL.marble2, 0, .52, 0);
    const top = tcyl(st, .35, .35, .16, PAL.marble2, 0, 1.04, 0, 14); top.rotation.x = PI / 2; top.scale.set(1, 1, .72); // a rounded crown
    box(st, .76, .06, .2, PAL.marble3, 0, .07, 0);
    box(st, .74, .05, .19, PAL.marble, 0, .96, 0); // a moulding under the crown
    // her emblem, from her round shield: a sun-and-moon disc with rays, in bronze, set in the stone
    const em = pivot(st, 0, .68, .09);
    cyl(em, .17, .03, '#3a3a46', 0, 0, 0, 14).rotation.x = PI / 2;
    cyl(em, .1, .045, PAL.gold, 0, 0, .005, 10, { noShadow: true }).rotation.x = PI / 2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, c = cone(em, .028, .08, PAL.gold2, Math.sin(a) * .135, Math.cos(a) * .135, .01, 4, { noShadow: true }); c.rotation.z = -a; }
    ball(em, .045, '#3a3a46', -.025, .02, .03, 0, { noShadow: true }); // the moon's bite
    // the inscription lines under it
    for (let k = 0; k < 3; k++) box(st, .44 - k * .08, .025, .02, '#7c7462', 0, .4 - k * .085, .09, { noShadow: true });
    // a teal ribbon tied round the stele (her braids' colour), its ends hanging
    box(st, .74, .07, .2, PAL.teal, 0, .86, 0, { noShadow: true });
    for (const sx of [-1, 1]) { const e = box(st, .07, .34, .025, sx < 0 ? PAL.teal : PAL.teal2, sx * .28, .7, .11, { noShadow: true }); e.rotation.z = sx * .18; }
    ball(st, .06, PAL.teal2, .24, .86, .1, 0, { noShadow: true }).scale.set(1.2, .9, .6);
    // a laurel wreath leaning at its foot, and flowers on the mound
    const wr = pivot(root, 0, .42, -.22); wr.rotation.x = -1.1;
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; const l = ball(wr, .06, i % 2 ? PAL.leaf : PAL.ivy, Math.cos(a) * .2, Math.sin(a) * .2, 0, 0, { noShadow: true }); l.scale.set(1.4, .7, .6); l.rotation.z = a; }
    for (const [x, z, c] of [[-.18, .4, '#e04848'], [.2, .62, '#f2e6c4'], [-.05, .95, '#e8a33a'], [.24, 1.2, '#c25ad8'], [-.26, 1.05, '#f2e6c4']]) {
      ball(root, .06, c, x, .47, z, 0, { basic: true, noShadow: true }); ball(root, .09, '#4a7a36', x, .43, z, 0, { noShadow: true }).scale.y = .45;
    }
    texturize(p, { [PAL.stone]: 'rub', [PAL.stone2]: 'rub', [PAL.marble2]: ['marb', 1, 'marb'] }, { min: .4 });
    bakeDeep(root);
    root.traverse((o) => { o.raycast = () => {}; if (o.isMesh) o.receiveShadow = true; });
    return root;
  }
  // at sea: a laurel wreath with a little clay lamp, floating
  function buildWreath() {
    const root = new THREE.Group(); root.name = 'vSeaGrave';
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; const l = ball(root, .1, i % 2 ? PAL.leaf : PAL.ivy, Math.cos(a) * .42, .04, Math.sin(a) * .42, 0); l.scale.set(1.5, .6, .8); l.rotation.y = -a; }
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; ball(root, .07, ['#e04848', '#f2e6c4', '#e8a33a', '#c25ad8', '#f2e6c4'][i], Math.cos(a) * .42, .1, Math.sin(a) * .42, 0, { basic: true, noShadow: true }); }
    box(root, .5, .06, .08, PAL.teal, 0, .06, .36).rotation.y = .2; // her ribbon, tied on
    tcyl(root, .12, .09, .08, PAL.terra, 0, .03, 0, 8); // the lamp
    cone(root, .05, .14, '#ffd36a', 0, .15, 0, 5, { basic: true, noShadow: true });
    ball(root, .04, '#fff4c0', 0, .12, 0, 0, { basic: true, noShadow: true });
    root.traverse((o) => { o.raycast = () => {}; });
    return root;
  }

  function camYaw() { return g.cam?.yawCur ?? g.cam?.yaw ?? 0; }
  function setOpacity(k) {
    for (const m of ghost.ghostMats) m.opacity = GHOST_OP * k;
    glow.material.opacity = .55 * k;
  }

  function start() {
    const p = g.player; if (!p) return;
    if (S.on) stop(true);
    ghost ||= buildGhost(); glow ||= buildGlow();
    const W = g.world;
    // where she fell, and what lies under her
    const boat = p.boat || null, at = boat ? boat.pos : p.mounted ? p.mounted.pos : p.pos;
    const wl = W.waterLevel?.(at.x, at.z);
    S.sea = !!boat || !!p.swimming || (wl != null && W.depthAt(at.x, at.z) > .7);
    S.boat = boat; S.at.set(at.x, 0, at.z);
    S.yaw = camYaw();
    const gy = W.ground(at.x, at.z);
    S.base = S.sea ? (wl ?? gy) + .15 : gy;
    S.t = 0; S.T = 0; S.moteT = 0; S.dust = false; S.sunk = 0; S.look = 0; S.lookT = 1.2; S.lookTo = 0; S.rigHidden = false;
    S.on = true;
    // her outfit on the ghost (the cream chiton in the prologue, the black dress after), then the outlines off again
    const pr = p.rig;
    if (pr?.unarmed) setOutfit(ghost, 'home'); else { setOutfit(ghost, 'war'); setDress(ghost, pr?.dressKind || 'war'); }
    for (const k of ['sword', 'shield', 'weaponR', 'weaponL', 'shieldL', 'shieldBack']) if (ghost[k]) ghost[k].visible = false;
    ghost.root.traverse((o) => { if (o.userData.ghostOutline) o.visible = false; });
    ghost.legL.visible = ghost.legR.visible = false;
    ghost.root.scale.copy(pr?.root.scale || tmp.set(1, 1, 1));
    setOpacity(0);
    g.scene.add(ghost.root); g.scene.add(glow);
    // the grave: on land the mound and stele, the stele on the far side from the camera so the mound lies toward it
    S.gOff.set(0, 0, 0); S.turn = 0; S.sinkOk = false; // (set below) S.near = null; S.hidden = [];
    if (S.sea) {
      wreath ||= buildWreath();
      // beside the boat, off its beam on the camera's right (clear of the hull, the mast and the sail), or beside her in the
      // water; her ghost waits over it
      const rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
      if (boat) { const h = boat.heading || 0, bx = Math.cos(h), bz = -Math.sin(h), sg = bx * rx + bz * rz >= 0 ? 1 : -1; S.boatOff.set(bx * sg * 2.1, 0, bz * sg * 2.1); }
      else S.boatOff.set(rx * .9, 0, rz * .9);
      S.gOff.copy(S.boatOff);
      wreath.position.set(S.at.x + S.boatOff.x, (wl ?? S.base) + .02, S.at.z + S.boatOff.z);
      wreath.scale.setScalar(.01); g.scene.add(wreath);
      if (grave) grave.removeFromParent();
    } else {
      grave ||= buildGrave();
      // the stele goes away from the camera, with the mound toward it and her ghost beside it (screen right). The spot is
      // where she fell when the ground there is free (no wall, tree or rock where the stele, the mound or the ghost go, no
      // steep step) and open to the sky (no roof, eave or canopy over it); else the nearest such spot within 4 m, the
      // ones toward the camera first (out to 6 m); else a quarter turn where she fell; else where she fell as it is
      const near = nearMeshes(S.at);
      const free = (x, z) => !(W.collide?.blocked?.(x, z, .3) || W.realm?.blocked?.(x, z) || Math.abs(W.ground(x, z) - gy) > .8);
      const right = (a) => [Math.cos(a), -Math.sin(a)];
      const ok = (a, cx, cz) => {
        for (const d of [-.5, .05, .5, .95, 1.3]) if (!free(cx - Math.sin(a) * d, cz - Math.cos(a) * d)) return false;
        const [rx, rz] = right(a); if (!free(cx + rx * .95, cz + rz * .95)) return false;
        return skyOpen(near, cx, cz, gy) && skyOpen(near, cx + rx * .95, cz + rz * .95, gy) && skyOpen(near, cx - Math.sin(a) * .9, cz - Math.cos(a) * .9, gy);
      };
      const cands = [[0, 0]];
      for (const r of [.8, 1.6, 2.4, 3.2, 4, 5, 6]) for (let i = 0; i < 8; i++) { const a = S.yaw + [0, 1, -1, 2, -2, 3, -3, 4][i] * PI / 4; cands.push([Math.sin(a) * r, Math.cos(a) * r]); }
      let ga = S.yaw, off = null;
      for (const [ox, oz] of cands) if (ok(S.yaw, S.at.x + ox, S.at.z + oz)) { off = [ox, oz]; break; }
      if (!off) for (const a of [PI / 2, -PI / 2]) if (ok(S.yaw + a, S.at.x, S.at.z)) { ga = S.yaw + a; break; }
      off ||= [0, 0];
      S.at.x += off[0]; S.at.z += off[1]; S.base = W.ground(S.at.x, S.at.z); // (her ghost waits over it)
      S.graveC = { x: S.at.x, z: S.at.z };
      S.sinkOk = Math.hypot(off[0], off[1]) < .5 && ga === S.yaw; // (the grave lies under her: her body goes down into it; else a breath of mist)
      const [rx, rz] = right(ga); S.gOff.set(rx * .95, 0, rz * .95); S.turn = -.3; // her ghost beside it, glancing at it
      grave.position.set(S.graveC.x - Math.sin(ga) * .5, S.base - 1.1, S.graveC.z - Math.cos(ga) * .5); grave.rotation.y = ga; // (the mound's middle on that spot)
      g.scene.add(grave);
      if (wreath) wreath.removeFromParent();
    }
    if (!p.mounted && !boat && !p.swimming) p.anim.kneel = true;
    place(0);
    camFocus(true);
  }

  // the ghost's place this frame (k: how far it has risen, 0..1)
  function anchor() {
    if (S.boat) { S.at.x = S.boat.pos.x; S.at.z = S.boat.pos.z; }
    return S.at;
  }
  function place(k) {
    const A = anchor(), T = S.T;
    const bob = Math.sin(T * 1.7) * .11 + Math.sin(T * .63) * .04;
    const dx = Math.sin(T * .53) * .2 + Math.sin(T * 1.21) * .05, dz = Math.sin(T * .71 + 1) * .15;
    const y = S.base + .1 + (HOVER - .1) * easeBack(k) + bob * k;
    ghost.root.position.set(A.x + S.gOff.x * easeBack(k) + dx * k, y, A.z + S.gOff.z * easeBack(k) + dz * k); // (it rises out of the grave and drifts aside)
    // she faces the camera, looking slowly about (and now and then turns her head away, waiting)
    ghost.root.rotation.y = S.yaw + S.turn * k + Math.sin(T * .37) * .3;
    ghost.root.rotation.z = Math.sin(T * 1.1) * .045;
    glow.position.set(ghost.root.position.x, y + 1.0, ghost.root.position.z);
  }
  // the camera's pitch for the shot: the lowest of a few that sees both the ghost and the grave past every roof, wall,
  // tree and hill (in a town she often falls in a lane between houses); one look along each line, when it starts
  const rc = new THREE.Raycaster(), PITCHES = [.88, 1.0, 1.12, 1.26, 1.4];
  // what could stand between the camera and the grave: every solid mesh within 30 m (gathered once, at the start)
  function nearMeshes(at) {
    const own = new Set(); for (const o of [ghost?.root, grave, wreath, glow, g.player?.rig?.root]) o?.traverse((q) => own.add(q));
    const near = [], sph = new THREE.Sphere(), c = new THREE.Vector3(at.x, g.world.ground(at.x, at.z), at.z);
    g.scene.traverseVisible((o) => {
      if (!o.isMesh || own.has(o) || o.userData.outline || o.isSprite || (o.material?.transparent && o.material.opacity < .6) || o.material?.colorWrite === false) return;
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sph.copy(o.boundingSphere); }
      else { if (!o.geometry?.boundingSphere) o.geometry?.computeBoundingSphere(); if (!o.geometry?.boundingSphere) return; sph.copy(o.geometry.boundingSphere); }
      sph.applyMatrix4(o.matrixWorld); if (sph.center.distanceTo(c) < sph.radius + 30) near.push(o);
    });
    S.near = near; return near;
  }
  const UPV = new THREE.Vector3(0, 1, 0);
  function skyOpen(near, x, z, gy) { // (round it too: an eave a hand's breadth off still hides her from the camera)
    for (const [ox, oz] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) { rc.set(tmp.set(x + ox, gy + .5, z + oz), UPV); rc.near = 0; rc.far = 7; if (rc.intersectObjects(near, false).length) return false; }
    return true;
  }
  function clearPitch(F) {
    const near = S.near || nearMeshes(anchor());
    const d = (g.camDist?.() || 30) * F.k, A = anchor(), yaw = S.yaw;
    const targets = [[A.x + S.gOff.x, S.base + 2.3, A.z + S.gOff.z], [A.x, S.base + .6, A.z], [A.x - Math.sin(yaw) * .9, S.base + 1.2, A.z - Math.cos(yaw) * .9]].map((t) => new THREE.Vector3(...t));
    const camAt = (p) => new THREE.Vector3(F.x + Math.sin(yaw) * Math.cos(p) * d, F.y + Math.sin(p) * d, F.z + Math.cos(yaw) * Math.cos(p) * d);
    const firstHit = (cam, list) => {
      for (const to of targets) { const dir = to.clone().sub(cam), len = dir.length(); rc.set(cam, dir.normalize()); rc.near = 0; rc.far = len - .4; const h = rc.intersectObjects(list, false); if (h.length) return h[0].object; }
      return null;
    };
    for (const p of PITCHES) if (!firstHit(camAt(p), near)) return p;
    // nowhere to see them from (she fell under a roof, a portico, a thick canopy): what stands in the way is put away
    // while the card is up (stop() brings it back), seen from a little higher than the usual shot
    const p = 1.12, cam = camAt(p), list = near.slice();
    for (let i = 0; i < 8; i++) { const o = firstHit(cam, list); if (!o) break; list.splice(list.indexOf(o), 1); if (o.visible) { o.visible = false; S.hidden.push(o); } }
    return p;
  }
  function camFocus(on) {
    if (!g.cam) return;
    if (!on) { g.cam.focus = null; return; }
    const A = anchor(), d = 1.35, o = S.sea ? S.boatOff : S.gOff; // (the look point a little toward the camera: they sit above the card; and between the grave and the ghost)
    const F = g.cam.focus || (g.cam.focus = { x: 0, y: 0, z: 0, k: .42, pitch: .88 });
    F.x = A.x + Math.sin(S.yaw) * d + o.x * .5; F.y = S.base + 1.0; F.z = A.z + Math.cos(S.yaw) * d + o.z * .5;
    if (on === true) { try { F.pitch = clearPitch(F); } catch (e) { console.warn('death cam', e); } S.pitch = F.pitch; }
    if (on === true) { g.cam.locked = false; g.cam.kT = g.time; g.cam.k = 2.2; if (g.cam.mode !== 'follow') g.cam.mode = 'follow'; }
  }

  // every frame, after V's own update (main.js loop)
  function update(dt) {
    if (!S.on) return;
    const p = g.player;
    if (!p || !p.dead) { stop(); return; } // (anything that brings her back ends it: the card's button, a story, a cheat)
    S.t += dt; S.T += dt;
    const t = S.t;
    // the grave rises
    if (!S.sea) {
      const k = easeBack((t - .5) / .9);
      grave.position.y = S.base - 1.1 + 1.1 * k;
      if (t > .5 && !S.dust) { S.dust = true; g.fx?.spawn(tmp.set(S.at.x, S.base + .2, S.at.z), 26, { colors: ['#6e523b', '#8a6a4a', '#b89a72'], speed: 3.2, up: .8, life: .9, gravity: 7, size: .14, spread: 1.4 }); g.shake?.(.15); }
    } else {
      const A = anchor(), wl = g.world.waterLevel?.(A.x + S.boatOff.x, A.z + S.boatOff.z);
      wreath.scale.setScalar(Math.max(.01, ease((t - .4) / .8)));
      wreath.position.set(A.x + S.boatOff.x, (wl ?? S.base) + .02 + Math.sin(S.T * 1.4) * .04, A.z + S.boatOff.z);
      wreath.rotation.set(Math.sin(S.T * 1.1) * .05, S.T * .12, Math.sin(S.T * .9 + 1) * .05);
    }
    // her body: kneels, sinks into the grave, gone (in the saddle, the water or the boat: a breath of mist and gone)
    const pr = p.rig;
    if (pr && !S.rigHidden) {
      if (S.sinkOk && !p.mounted) {
        S.sunk = 1.5 * Math.pow(clamp01((t - .6) / 1.0), 1.6);
        pr.root.position.y -= S.sunk;
        if (t >= 1.6) { pr.root.visible = false; S.rigHidden = true; }
      } else if (t >= .9) {
        g.fx?.spawn(tmp.set(pr.root.position.x, pr.root.position.y + 1, pr.root.position.z), 18, { colors: ['#c4f7ff', '#7fd2cc', '#ffffff'], speed: 1.6, up: 1, life: 1, gravity: -1.5, size: .12, spread: .8 });
        pr.root.visible = false; S.rigHidden = true;
      }
    }
    // the ghost rises, then waits
    const k = ease((t - .9) / 1.2);
    setOpacity(k * (.92 + .08 * Math.sin(S.T * 2.3)));
    ghost.root.visible = k > 0;
    place(k);
    const st = ghost.anim ||= { moving: false, speed: 0, attackT: -1 };
    animateRig(ghost, dt, st); liveV().delete(ghost); // (not a V that swings: fx.js looks for those)
    // her waiting pose: arms loose and a little forward, swaying; the head turning about and back
    const T = S.T;
    ghost.armL.rotation.set(-.35 + Math.sin(T * 1.3) * .1, 0, .22 + Math.sin(T * .9) * .05);
    ghost.armR.rotation.set(-.3 + Math.sin(T * 1.3 + 1.2) * .1, 0, -.22 - Math.sin(T * .9 + .5) * .05);
    if (ghost.elbowL) ghost.elbowL.rotation.x = -.55 + Math.sin(T * 1.6) * .08;
    if (ghost.elbowR) ghost.elbowR.rotation.x = -.5 + Math.sin(T * 1.6 + .8) * .08;
    S.lookT -= dt;
    if (S.lookT <= 0) { S.lookT = 1.6 + Math.random() * 1.6; S.lookTo = S.lookTo !== 0 && Math.random() < .6 ? 0 : (S.lookTo > 0 ? -1 : 1) * (.45 + Math.random() * .4); } // (away to one side, back to the camera, away to the other...)
    S.look += (S.lookTo - S.look) * (1 - Math.exp(-2.2 * dt));
    ghost.head.rotation.y = S.look; ghost.head.rotation.x = -.22 + Math.sin(T * .8) * .06; // (her face up toward the camera, as if listening)
    ghost.body.rotation.x = -.16 + Math.sin(T * .9) * .03;
    ghost.ghostTail.forEach((s, i) => { s.rotation.x = (i ? .2 : .35) + Math.sin(T * 2.1 - i * .8) * .14; s.rotation.z = Math.sin(T * 1.5 - i * .9) * .13; });
    // motes rising off her
    S.moteT -= dt;
    if (k > .5 && S.moteT <= 0) { S.moteT = .14; const q = ghost.root.position; g.fx?.spawn(tmp2.set(q.x + (Math.random() - .5) * .5, q.y + .3 + Math.random() * .6, q.z + (Math.random() - .5) * .5), 1, { colors: ['#c4f7ff', '#7fd2cc'], speed: .35, up: 1, life: 1.3, gravity: -.9, size: .08, spread: .3 }); }
    camFocus('keep');
  }

  // put it all away (the card's button, under the fade)
  function stop() {
    if (!S.on) return;
    S.on = false;
    ghost?.root.removeFromParent(); glow?.removeFromParent(); grave?.removeFromParent(); wreath?.removeFromParent();
    for (const o of S.hidden) o.visible = true; S.hidden = [];
    const p = g.player;
    if (p?.rig) { p.rig.root.visible = true; }
    if (p?.anim) p.anim.kneel = false;
    camFocus(false);
  }

  return {
    start, update, stop,
    get active() { return S.on; },
    // (tests) what is up, where, and how far along
    info() {
      return { on: S.on, t: S.t, sea: S.sea, ghost: !!ghost?.root.parent, grave: !!grave?.parent, wreath: !!wreath?.parent,
        ghostPos: ghost ? ghost.root.position.toArray() : null, gravePos: (S.sea ? wreath : grave)?.position.toArray() || null, head: ghost ? ghost.head.rotation.y : 0,
        opacity: ghost?.ghostMats[0]?.opacity ?? 0, rigVisible: !!g.player?.rig?.root.visible, focus: !!g.cam?.focus, cutaway: S.hidden.length, pitch: g.cam?.focus?.pitch ?? null };
    },
    parts: () => ({ ghost: ghost?.root, grave, wreath, glow }),
  };
}
