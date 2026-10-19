// A composed walled-city street for comparing the city styles: ?citystyle=0..5 (read by props.js) &shot=wide|close|kit
// &dist= &yaw= &pitch= &tx= &ty= &tz= &info=0. A stretch of wall with the gate and two towers, five houses on a street
// behind it, the square with a fountain and banners, the temple; shot=kit lines up the citadel, bridge, quay and towers.
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as PR from '../js/props.js';

const qs = new URLSearchParams(location.search), shot = qs.get('shot') || 'wide';
const R = createRenderer(document.getElementById('view'));
const scene = new THREE.Scene(), BG = '#a9cbe6';
scene.background = new THREE.Color(BG); scene.fog = new THREE.Fog(BG, 90, 190);
scene.add(new THREE.HemisphereLight('#fff4e0', '#7a6a50', 1.45));
const sun = new THREE.DirectionalLight('#fff3dc', 1.8); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 200 }); sun.shadow.bias = -0.002;
scene.add(sun, sun.target);
const toon = (c) => new THREE.MeshToonMaterial({ color: c });
const plane = (w, d, c, x, y, z, par = scene) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), toon(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; par.add(m); return m; };
plane(400, 400, '#7f9a4a', 0, 0, 0);
const S = PR.CITY_STYLE, pave = ['#cfc6b0', '#dcdad4', '#bfb196', '#d6cbb2', '#c9b48e', '#c4baa4'][S];
const stats = [], world = new THREE.Group(); scene.add(world);
// the street is laid out in local coordinates (wall along x, outer face +z) and turned to face the game camera squarely
world.rotation.y = +(qs.get('turn') ?? Math.PI / 4);
const put = (type, args, x, z, ry = 0, y = 0) => {
  const p = PR.PROPS[type](...args); p.root.position.set(x, y, z); p.root.rotation.y = ry; world.add(p.root);
  stats.push({ type, args: args.join(':'), tris: PR.triCount(p.root), cols: p.colliders.length, door: !!p.door, light: !!p.light });
  return p;
};
const tint = '#b42a2a';
if (shot !== 'kit') {
  plane(64, 44, '#b9ab8c', 0, .01, -21, world);
  plane(6, 40, pave, 0, .03, -18, world); plane(52, 5, pave, 0, .035, -6.5, world);
  const sq = new THREE.Mesh(new THREE.CircleGeometry(8, 24), toon(pave)); sq.rotation.x = -Math.PI / 2; sq.position.set(0, .04, -22); sq.receiveShadow = true; world.add(sq);
  // wall, gate, towers (outer face +z)
  put('cityGate', [1, tint], 0, 0);
  put('cityWall', [12, 1, 4], -14, 0); put('cityWall', [12, 2, 4], 14, 0);
  put('wallTower', [1, 1, tint], -23.2, 0); put('wallTower', [2, 0, tint], 23.2, 0);
  // houses on the street behind the wall, the square, the temple
  put('townhouse', [0, 3, tint], -16, -13.5); put('townhouse', [1, 2, tint], -8.2, -13.5); put('townhouse', [3, 4, tint], 8.6, -13.5);
  put('townhouse', [4, 5, tint], 16.6, -13.5); put('townhouse', [2, 6, tint], -10.5, -24, Math.PI / 2);
  put('fountain', [1], 0, -22); put('banner', [tint, 1], 4.2, -17.5); put('banner', [tint, 2], -4.2, -17.5);
  put('townTemple', [1, tint], 15, -31);
  put('townhouse', [4, 2, tint], -18.5, -24, Math.PI / 2);
} else {
  put('citadel', [1, tint], -14, -8);
  plane(12, 40, '#2f6f9a', 16, .02, -8, world);
  const b = put('stoneBridge', [14, 5, 0, 0, 1.2, 5], 16, -8, 0);
  stats[stats.length - 1].deckY0 = +b.deckY(0).toFixed(2);
  put('quay', [10, 3], 10, -20, -Math.PI / 2); put('quay', [10, 3], 22, -20, Math.PI / 2);
  put('wallTower', [1, 1, tint], 8, 8); put('wallTower', [1, 0, tint], 18, 8);
  put('fountain', [2], -24, 8); put('banner', [tint, 3], -18, 8);
  for (let v = 0; v < 5; v++) put('townhouse', [v, 7 + v, tint], -24 + v * 11, 19);
}
const tgt = shot === 'close' ? [1, 1, -5.5] : shot === 'kit' ? [-2, 1, 2] : [0, 1, -10.5];
const target = new THREE.Vector3(+(qs.get('tx') ?? tgt[0]), +(qs.get('ty') ?? tgt[1]), +(qs.get('tz') ?? tgt[2])).applyAxisAngle(new THREE.Vector3(0, 1, 0), world.rotation.y);
const yaw = +(qs.get('yaw') || Math.PI / 4), pitch = +(qs.get('pitch') || .98), dist = +(qs.get('dist') || (shot === 'close' ? 38 : shot === 'kit' ? 82 : 66));
R.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
R.camera.far = 400; R.camera.updateProjectionMatrix(); R.camera.lookAt(target);
sun.position.copy(target).add(new THREE.Vector3(8, 46, 34)); // from the camera side, as the game's midday sun sun.target.position.copy(target);
const info = document.getElementById('info');
if (qs.get('info') === '1') info.textContent = `style ${S} ${PR.CITY_STYLES[S].en}\n` + stats.map((s) => `${s.type}:${s.args} ${s.tris} tris ${s.cols} col`).join('\n');
window.__stats = stats; window.__ready = true;
let t = 0, last = performance.now();
function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; R.render(scene); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
