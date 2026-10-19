// Bestiary viewer: ?mode=game|close|critters|crittersClose  &id=<monster>  &night=1  &live=1
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import { MONSTERS, CRITTERS, animateCritter, makeFlock, animateFlock } from '../js/bestiary.js';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'game', night = q.get('night') === '1', live = q.get('live') === '1';
const R = createRenderer(document.getElementById('view'));
const scene = new THREE.Scene();
const bg = night ? '#141a40' : '#9fc4d8';
scene.background = new THREE.Color(bg);
scene.fog = new THREE.Fog(bg, 60, 120);
const hemi = night ? new THREE.HemisphereLight('#8aa0ff', '#2a2440', 1.5) : new THREE.HemisphereLight('#ffe9c8', '#6a5a48', 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(night ? '#b8c8ff' : '#fff0d0', night ? 1.1 : 1.3);
sun.position.set(-8, 20, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80 }); sun.shadow.bias = -.002;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshToonMaterial({ color: q.get('ground') || (night ? '#3a4a3a' : '#6f8f45') }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const items = []; // {rig, anim, pose, label, pos, crit}
const tris = {};
function countTris(root) {
  let a = 0, b = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (o.userData.outline) b += n; else a += n;
  });
  return { model: Math.round(a), outlines: Math.round(b) };
}
function addMonster(id, pose, x, z, label, face = 0) {
  const M = MONSTERS[id], rig = M.make();
  rig.root.position.set(x, 0, z); rig.root.rotation.y = face; scene.add(rig.root);
  if (night) rig.setNight(true);
  tris[id] ??= countTris(rig.root);
  items.push({ rig, anim: M.animate, pose, id, label: label ?? id, M });
  return rig;
}
function addCritter(id, pose, x, z, label, face = 0) {
  const C = CRITTERS[id], rig = C.make();
  rig.root.position.set(x, 0, z); rig.root.rotation.y = face; scene.add(rig.root);
  tris[id] ??= countTris(rig.root);
  items.push({ rig, crit: true, pose, id, label: label ?? id });
  return rig;
}
// drive a rig into a pose by simulating frames
function stateAt(it, f, fps) {
  const st = { moving: false, speed: 1, windup: -1, attackT: -1, flinch: 0, stagger: 0, fly: !!it.M?.flying };
  const p = it.pose, t = f / fps;
  if (p === 'walk') { st.moving = true; st.speed = it.id === 'boar' || it.id === 'wolf' ? 1 : .6; }
  if (p === 'run') { st.moving = true; st.speed = 1; }
  if (p === 'ground') st.fly = false;
  if (p === 'windup' && t > .8) st.windup = Math.max(0, .6 - (t - .8));
  if (p === 'attack' || p === 'attack2') {
    if (t > .8 && t < 1.4) st.windup = .6 - (t - .8);
    if (t >= 1.4) st.attackT = (t - 1.4) / .28;
  }
  if (p === 'flinch' && t > .8) st.flinch = Math.max(0, .32 - (t - .8) * 1.4);
  if (p === 'graze') st.graze = true;
  if (p === 'fly') { st.fly = true; st.moving = true; }
  return st;
}
const endT = { sit: 4, idle: 1.5, walk: 1.2, run: 1.2, ground: 1.5, windup: 1.12, attack: 1.4 + .28 * .42, attack2: 1.4 + .28 * .75, flinch: .85, graze: 2.4, fly: 1.3 };
function settle(it) {
  const fps = 60, n = Math.round((endT[it.pose] ?? 1.5) * fps);
  for (let f = 0; f < n; f++) step(it, f, 1 / fps, fps);
}
function step(it, f, dt, fps) {
  const st = stateAt(it, f, fps);
  if (it.crit) animateCritter(it.rig, dt, st); else it.anim(it.rig, dt, st);
}

const cam = R.camera;
let camDist = 29, look = new THREE.Vector3(0, .8, 0), yaw = Math.PI / 4, pitch = .98;
const POSES = ['idle', 'windup', 'attack', 'flinch'];
if (mode === 'game') {
  const ids = Object.keys(MONSTERS);
  ids.forEach((id, i) => { const row = i < 6 ? 0 : 1, col = row ? i - 6 : i; addMonster(id, q.get('pose') || 'idle', (col - (row ? 2 : 2.5)) * 3.6, row * 5 - 2.5); });
  look.set(0, .8, 0);
} else if (mode === 'close') {
  const id = q.get('id') || 'wolf', poses = (q.get('poses') || POSES.join(',')).split(',');
  const sp = +(q.get('sp') || (MONSTERS[id].radius * 2 + 2.2));
  yaw = +(q.get('yaw') || Math.PI / 4);
  const face = q.get('face') != null ? +q.get('face') : yaw - 1.15;
  poses.forEach((p, i) => { const o = (i - (poses.length - 1) / 2) * sp; addMonster(id, p, Math.cos(yaw) * o, -Math.sin(yaw) * o, `${id} ${p}`, face); });
  camDist = +(q.get('dist') || 13); look.set(0, +(q.get('ly') || MONSTERS[id].height * .35), 0);
} else if (mode === 'critters' || mode === 'crittersClose') {
  const ids = q.get('only') ? q.get('only').split(',') : Object.keys(CRITTERS);
  const close = mode === 'crittersClose';
  const rx = Math.cos(yaw), rz = -Math.sin(yaw), dx = Math.sin(yaw), dz = Math.cos(yaw), k = close ? 1 : 1.4;
  ids.forEach((id, i) => {
    const poses = id === 'gull' ? ['idle', 'graze', 'fly'] : id === 'fish' ? ['idle', 'idle', 'idle'] : id === 'dog' ? ['sit', 'graze', 'run'] : id === 'chicken' ? ['idle', 'graze', 'walk'] : ['idle', 'graze', 'run'];
    poses.forEach((p, j) => {
      const a = (j - 1) * 2.6 * k, b = (i - (ids.length - 1) / 2) * 1.45 * k;
      const rig = addCritter(id, p, rx * a + dx * b, rz * a + dz * b, `${id} ${p}`, yaw - 1.15);
      if (id === 'fish') { rig.jumpT = 0; items[items.length - 1].fishT = .2 + j * .25; }
    });
  });
  if (!close) { const fl = makeFlock(6, 4, 6); fl.root.position.set(4, 0, -4); scene.add(fl.root); items.push({ flock: fl }); }
  camDist = close ? 13 : 24;
}
for (const it of items) {
  if (it.flock) { for (let i = 0; i < 30; i++) animateFlock(it.flock, 1 / 60); continue; }
  if (it.fishT != null) { for (let i = 0; i < Math.round(it.fishT * 60); i++) animateCritter(it.rig, 1 / 60, {}); continue; }
  settle(it);
}
function placeCam() {
  cam.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * camDist, look.y + Math.sin(pitch) * camDist, look.z + Math.cos(yaw) * Math.cos(pitch) * camDist);
  cam.lookAt(look);
}
placeCam();
const info = document.getElementById('info');
info.textContent = Object.entries(tris).map(([k, v]) => `${k.padEnd(13)} ${String(v.model).padStart(5)} tris (+${v.outlines} outline)`).join('\n');
window.__tris = tris;
const labels = document.getElementById('labels');
function drawLabels() {
  if (q.get('labels') === '0') return;
  labels.innerHTML = '';
  for (const it of items) {
    if (!it.rig) continue;
    const p = it.rig.root.position.clone(); p.y -= .2; p.project(cam);
    const d = document.createElement('div'); d.textContent = it.label;
    d.style.left = ((p.x + 1) / 2 * innerWidth) + 'px'; d.style.top = ((1 - p.y) / 2 * innerHeight + 4) + 'px';
    labels.appendChild(d);
  }
}
R.render(scene); drawLabels();
window.__ready = true;
if (live) {
  let last = performance.now(), T = 0;
  const loop = (now) => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
    for (const it of items) {
      if (it.flock) { animateFlock(it.flock, dt); continue; }
      const cyc = 3.2, t = T % cyc;
      const st = { moving: false, speed: 1, windup: t > 1 && t < 1.6 ? 1.6 - t : -1, attackT: t >= 1.6 && t < 1.88 ? (t - 1.6) / .28 : -1, flinch: t > 2.6 ? Math.max(0, .32 - (t - 2.6) * 1.4) : 0, fly: !!it.M?.flying };
      if (it.crit) animateCritter(it.rig, dt, { moving: it.pose === 'run', graze: it.pose === 'graze', fly: it.pose === 'fly', speed: 1 }); else it.anim(it.rig, dt, st);
    }
    R.render(scene); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
