// Stone guard (round 27): the faceless marble hoplite, the mimic's model (Roy chose option A of three). Row 1: 3/4 front,
// side, back with r.weak shown (the 'exposed' look), and the game camera (pitch .98, yaw pi/4, the game's pixel size) with
// one facing the camera and one turned away, exposed. Row 2: animateStoneGuard's poses (the thrust, the charge, the
// crouch, the landing, exposed). ?cw=240&ch=360&px=2 &pose=0 (the rig's own idle, no shield carry)
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as M from '../js/models.js';

const P = new URLSearchParams(location.search);
const MAKE = { A: M.makeStoneGuardA };
const NAMES = { A: 'Faceless hoplite: marble, Corinthian helm, gorgon aspis, spear' };
const list = ['A'];
const cw = +(P.get('cw') || 330), ch = +(P.get('ch') || 480), px = +(P.get('px') || 2);
const YAW = Math.PI / 4, PITCH = .98, posed = P.get('pose') !== '0';

function rig(k, exposed, st) {
  const r = MAKE[k]();
  for (let i = 0; i < 60; i++) { if (posed) M.animateStoneGuard(r, 1 / 60, st || { moving: false }); else M.animateRig(r, 1 / 60, { moving: false }); }
  r.weak.visible = !!exposed;
  return r;
}
const ACTS = [['wind', { mode: 'windup' }], ['thrust', { mode: 'attack', attackT: .5 }], ['charge wind', { mode: 'sgChargeWind' }], ['charge', { mode: 'sgCharge', moving: true, speed: 1.9 }], ['crouch', { mode: 'sgCrouch' }], ['landing', { mode: 'sgLand', land: .9 }], ['exposed', { mode: 'exposed' }, true]];

// ---- close views: a turntable portrait per angle, keyed from the camera's upper left
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05));
const sun = new THREE.DirectionalLight('#fff0d0', 1.35); scene.add(sun); scene.add(sun.target);
const pc = document.getElementById('pc');
const R = createRenderer(pc, { fixed: [Math.round(cw / px), Math.round(ch / px)], alpha: true, shadows: false, fov: 20 });
const box3 = new THREE.Box3(), ctr = new THREE.Vector3(), sz = new THREE.Vector3();
function portrait(r, yaw, pitch = .2) {
  scene.add(r.root); r.root.updateMatrixWorld(true);
  box3.setFromObject(r.root); box3.getCenter(ctr); box3.getSize(sz);
  const h = Math.max(sz.y, Math.max(sz.x, sz.z) * ch / cw * .95) * 1.05, dist = h / 2 / Math.tan(THREE.MathUtils.degToRad(10));
  R.camera.position.set(ctr.x + Math.sin(yaw) * Math.cos(pitch) * dist, ctr.y + Math.sin(pitch) * dist, ctr.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  R.camera.far = dist * 3; R.camera.near = dist * .3; R.camera.updateProjectionMatrix();
  R.post.uniforms.cNear.value = R.camera.near; R.post.uniforms.cFar.value = R.camera.far;
  R.camera.lookAt(ctr);
  sun.position.set(ctr.x + Math.sin(yaw - .9) * 6, ctr.y + 7, ctr.z + Math.cos(yaw - .9) * 6); sun.target.position.copy(ctr);
  R.render(scene); scene.remove(r.root);
  return copy(pc, cw, ch);
}
function copy(src, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, w, h); return c; }

// ---- the game camera: the play view's distance, pitch and yaw, and its pixel size (a 16:9 screen, 360 rows for 15.66 m)
const gs = new THREE.Scene(); gs.background = new THREE.Color('#b9a982');
gs.add(new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05));
const gsun = new THREE.DirectionalLight('#fff0d0', 1.25); gsun.castShadow = true; gsun.shadow.mapSize.set(1024, 1024);
Object.assign(gsun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 60 }); gsun.shadow.bias = -.002;
gsun.position.set(-10, 18, 6); gs.add(gsun); gs.add(gsun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.mat('#b9a982')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; gs.add(ground);
const GW = 150, GH = 110, GPX = 2, GDIST = 15.66 / 2 / Math.tan(THREE.MathUtils.degToRad(15));
const gc = document.getElementById('gc');
const RG = createRenderer(gc, { fixed: [GW, GH], fov: 2 * THREE.MathUtils.radToDeg(Math.atan(GH / 360 * 15.66 / 2 / GDIST)) });
const right = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW));
function gameView(k) {
  const a = rig(k, false), b = rig(k, true);
  a.root.position.copy(right).multiplyScalar(-1.3); a.root.rotation.y = YAW;
  b.root.position.copy(right).multiplyScalar(1.3); b.root.rotation.y = YAW + Math.PI;
  gs.add(a.root, b.root);
  const look = new THREE.Vector3(0, .8, 0);
  RG.camera.position.set(Math.sin(YAW) * Math.cos(PITCH) * GDIST, Math.sin(PITCH) * GDIST, Math.cos(YAW) * Math.cos(PITCH) * GDIST).add(look);
  RG.camera.lookAt(look);
  RG.render(gs); gs.remove(a.root, b.root);
  return copy(gc, GW * GPX, GH * GPX);
}

const sheet = document.getElementById('sheet');
const fig = (c, t) => { const f = document.createElement('figure'); f.append(c, Object.assign(document.createElement('figcaption'), { textContent: t })); return f; };
for (const k of list) {
  const row = document.createElement('div'); row.className = 'row'; row.id = 'opt' + k;
  row.append(Object.assign(document.createElement('h2'), { textContent: NAMES[k] || k }));
  row.append(fig(portrait(rig(k), .55), '3/4 front'), fig(portrait(rig(k), Math.PI / 2 * 1.0), 'side (shield arm)'), fig(portrait(rig(k, true), Math.PI + .5), 'back, exposed'), fig(gameView(k), 'game camera (1:1 game px x2)'));
  sheet.append(row);
  const row2 = document.createElement('div'); row2.className = 'row';
  row2.append(Object.assign(document.createElement('h2'), { textContent: 'actions' }));
  const ay = P.get('ay') != null ? +P.get('ay') : null; // ?ay=: one yaw for every action portrait
  for (const [n, st, ex] of ACTS) row2.append(fig(portrait(rig(k, ex, st), ay ?? (ex ? Math.PI + .9 : 1.0)), n));
  sheet.append(row2);
}
window.done = true;
