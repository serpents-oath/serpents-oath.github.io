// Props gallery: ?show=name[:arg],... &theme=day|dusk|night &dist=30 &yaw=.785 &pitch=.98 &focus=i &water=1 &col=1
// &state=sealed (portals) &active=1 (waystones) &open=1 (chests/gates) &speed=.8 (boats) &gap=2 &info=0
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as PR from '../js/props.js';

const qs = new URLSearchParams(location.search);
const R = createRenderer(document.getElementById('view'));
const THEMES = {
  day: { bg: '#a9cbe6', hemi: ['#fff4e0', '#7a6a50', 1.45], sun: ['#fff3dc', 1.8], ground: '#7aa842' },
  dusk: { bg: '#e8b98a', hemi: ['#ffd9b0', '#6a5a48', 1.0], sun: ['#fff0d0', 1.25], ground: '#8a9a52' },
  night: { bg: '#141a40', hemi: ['#8aa0ff', '#2a2440', 1.7], sun: ['#b8c8ff', 1.1], ground: '#3d6a50' },
  under: { bg: '#1a1622', hemi: ['#8a90b0', '#2a2030', 1.4], sun: ['#c8d0ff', .9], ground: '#4d4552' },
};
const th = THEMES[qs.get('theme') || 'day'];
const scene = new THREE.Scene();
scene.background = new THREE.Color(th.bg);
scene.fog = new THREE.Fog(th.bg, 60, 140);
scene.add(new THREE.HemisphereLight(...th.hemi));
const sun = new THREE.DirectionalLight(...th.sun); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 120 }); sun.shadow.bias = -0.002;
scene.add(sun, sun.target);
const toon = (c) => new THREE.MeshToonMaterial({ color: c });
const water = qs.get('water') === '1';
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), toon(qs.get('ground') || th.ground));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
if (water) {
  ground.position.y = -1.6;
  const w = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshToonMaterial({ color: '#2f6f9a', transparent: true, opacity: .85 }));
  w.rotation.x = -Math.PI / 2; w.position.y = -.02; scene.add(w);
  const sand = new THREE.Mesh(new THREE.BoxGeometry(60, 1.6, 30), toon('#d8c79a')); sand.position.set(-30, -.8, -45); sand.receiveShadow = true; scene.add(sand);
}

const YAW = +(qs.get('yaw') || Math.PI / 4);
const list = (qs.get('show') || 'well,windmill,campfire').split(',').filter(Boolean);
if (qs.get('style')) PR.setCityStyle(+qs.get('style')); // the town style the kit's g* props build in (0 ath .. 4 rus)
const props = [], gap = +(qs.get('gap') || 2);
let x = 0;
for (const item of list) {
  const [name, ...as] = item.split(':');
  const args = as.map((a) => (a === '' || isNaN(+a) ? a : +a)); // a colour arg needs its '#' escaped as %23
  const t0 = performance.now();
  const p = PR.PROPS[name](...args);
  const ms = performance.now() - t0;
  const bb = new THREE.Box3().setFromObject(p.root), c = bb.getCenter(new THREE.Vector3());
  const w = (bb.max.x - bb.min.x) * Math.abs(Math.cos(YAW)) + (bb.max.z - bb.min.z) * Math.abs(Math.sin(YAW));
  const d = x + w / 2; p.root.position.set(d * Math.cos(YAW) - c.x, 0, -d * Math.sin(YAW) - c.z); x += w + gap;
  scene.add(p.root);
  let meshes = 0; p.root.traverse((o) => { if (o.isMesh) meshes++; });
  props.push({ name: item, p, tris: PR.triCount(p.root), meshes, ms: +ms.toFixed(1), cols: p.colliders.length });
  if (qs.get('state')) PR.setPortalState?.(p, qs.get('state'), true);
}
for (const o of props) { const sh = x / 2 - gap / 2; o.p.root.position.x -= sh * Math.cos(YAW); o.p.root.position.z += sh * Math.sin(YAW); if (o.p.kind && o.p.swirl && qs.get('state')) PR.setPortalState(o.p, qs.get('state'), true); }
if (qs.get('active') === '1') for (const o of props) if (o.p.crystal) PR.setWaystoneActive(o.p, true);
if (qs.get('col') === '1') for (const o of props) {
  for (const c of PR.collidersToWorld(o.p)) {
    const pts = [];
    if (c.type === 'circle') for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(new THREE.Vector3(c.x + Math.cos(a) * c.r, .15, c.z + Math.sin(a) * c.r)); }
    else { const cs = Math.cos(c.rot), sn = Math.sin(c.rot); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { const lx = u * c.hw, lz = v * c.hd; pts.push(new THREE.Vector3(c.x + lx * cs - lz * sn, .15, c.z + lx * sn + lz * cs)); } }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ff2040', depthTest: false })));
  }
}
// camera at the game's angle
const focus = qs.get('focus');
const target = new THREE.Vector3(+(qs.get('tx') || 0), +(qs.get('ty') || 1), +(qs.get('tz') || 0));
if (focus !== null) { const b = new THREE.Box3().setFromObject(props[+focus].p.root); b.getCenter(target); target.y = Math.min(target.y, 3); }
const yaw = YAW, pitch = +(qs.get('pitch') || .98), dist = +(qs.get('dist') || 32);
R.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
R.camera.lookAt(target);
sun.position.copy(target).add(new THREE.Vector3(-10, 20, 8)); sun.target.position.copy(target);
const lights = [];
if (qs.get('theme') === 'night' || qs.get('theme') === 'under') for (const o of props) if (o.p.light) { const pl = new THREE.PointLight(o.p.lightColor || '#ffb060', 10, 14, 1.4); o.p.light.getWorldPosition(pl.position); scene.add(pl); lights.push([pl, o.p]); }

const info = document.getElementById('info');
if (qs.get('info') !== '0') info.textContent = props.map((o) => `${o.name}: ${o.tris} tris, ${o.meshes} meshes, ${o.cols} col, ${o.ms}ms`).join('\n');
window.__stats = props.map(({ name, tris, meshes, cols, ms }) => ({ name, tris, meshes, cols, ms }));
window.__props = props.map((o) => o.p);
window.__PR = PR;
let t = +(qs.get('t') || 0), last = performance.now();
const speed = +(qs.get('speed') || 0);
const step = (dt) => {
  t += dt;
  for (const o of props) { const p = o.p; if (p.sail) PR.animateBoat(p, dt, { speed, turn: +(qs.get('turn') || 0) }); else p.update?.(dt, t); }
  for (const [pl, p] of lights) pl.intensity = 10 * (p.flicker || 1);
};
for (let i = 0; i < +(qs.get('pre') || 0); i++) step(1 / 30);
if (qs.get('open') === '1') setTimeout(() => { for (const o of props) { if (o.p.lid) PR.openChest(o.p); if (o.p.doors) PR.openGate(o.p); } }, 300);
function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; step(dt); R.render(scene); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
