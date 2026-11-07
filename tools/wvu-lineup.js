// World visual upgrade gallery (Roy 06.11 brief, section 3.6 "a small asset-browser gallery"): every registered asset of
// js/wvu/registry.js side by side with V for scale, the M28 cobble tile as a 5 x 5 repeat, and the M01/M02/M08 water on
// a sloping shore, through the game's own renderer (render.js: low-res target, outlines, toon ramp).
//   ?view=lineup (default) | tile (the 5 x 5 repeat, from straight above, tile edges marked with ?edges=1) | water
//   &dist=34 (lineup; tile 62, water 30) &yaw=.785 &pitch=.98 (the game camera's angles) &t=<seconds of water time>
// window.__wvu: per asset { id, tris, draws, colliders, anchors, height, footprint } for tests/wvu_poc.mjs.
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import { makeV } from '../js/models.js';
import { Water } from '../js/water.js';
import { REGISTRY } from '../js/wvu/registry.js';
import { COBBLE_TILE_M } from '../js/wvu/ground.js';
import { upgradedWaterMaterial } from '../js/wvu/water.js';
import { UNITS } from '../js/wvu/flag.js';
import { vegKit } from '../js/chunks.js';
import { TREE_IDS, treeGeometry, treeStats, KIND_MAP } from '../js/wvu/trees.js';
import { BUILDING_IDS, buildingAsset } from '../js/wvu/buildings.js';

const qs = new URLSearchParams(location.search), view = qs.get('view') || 'lineup';
const R = createRenderer(document.getElementById('view'));
const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9cbe6'); scene.fog = new THREE.Fog('#a9cbe6', 80, 200);
scene.add(new THREE.HemisphereLight('#fff4e0', '#7a6a50', 1.45));
const sun = new THREE.DirectionalLight('#fff3dc', 1.8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); sun.shadow.bias = -.002; scene.add(sun, sun.target);
const groundMat = new THREE.MeshToonMaterial({ color: '#7d9a4c' });
const out = []; window.__wvu = out;
const target = new THREE.Vector3(0, 1.2, 0);

if (view === 'lineup') {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), groundMat); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  // left to right along the screen: V, the young olive, the column, the house, the ancient olive, then a cobble apron
  const row = [['V', null, 0], ['T01', 'T01', 2.4], ['kit_column_doric', 'kit_column_doric', 3.6], ['B01', 'B01', 8.6], ['T02', 'T02', 9.2]];
  let s = -14.2; const yaw = +(qs.get('yaw') || Math.PI / 4), ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  for (const [id, key, w] of row) {
    const a = key ? REGISTRY[key].build() : { id: 'V', root: makeV().root, colliders: [], anchors: {}, meta: { height: UNITS.PLAYER_HEIGHT_UNITS } };
    s += w / 2; a.root.position.copy(ax).multiplyScalar(s); if (key === 'B01') a.root.rotation.y = .25; scene.add(a.root); s += w / 2 + 1.2;
    out.push({ id, tris: a.meta.tris, draws: a.meta.draws, colliders: a.colliders.length, anchors: Object.keys(a.anchors || {}), snaps: Object.keys(a.snaps || {}), height: a.meta.height, footprint: a.meta.footprint, doorHeight: a.meta.doorHeight });
  }
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(30, 4, 1, 1), REGISTRY.M28.build().material); patch.rotation.x = -Math.PI / 2; patch.position.set(0, .02, 0);
  // world-space uvs, as the in-game patch has them (4 m a tile)
  { const p = patch.geometry.attributes.position, uv = patch.geometry.attributes.uv; patch.updateMatrixWorld(); const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(patch.matrixWorld); uv.setXY(i, v.x / COBBLE_TILE_M, -v.z / COBBLE_TILE_M); } }
  patch.rotation.z = yaw; patch.position.addScaledVector(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), 6.5); patch.receiveShadow = true; scene.add(patch);
  { const p = patch.geometry.attributes.position, uv = patch.geometry.attributes.uv; patch.updateMatrixWorld(); const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(patch.matrixWorld); uv.setXY(i, v.x / COBBLE_TILE_M, -v.z / COBBLE_TILE_M); } uv.needsUpdate = true; }
  target.set(0, 1.6, 0);
} else if (view === 'trees') {
  // the trees: ?ids=T01,T02,k:olive (k: the world's old shape of a kind) &cols=10 &gap=7 (metres); V at the left of each row
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMat); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const ids = (qs.get('ids') || TREE_IDS.join(',')).split(','), cols = +(qs.get('cols') || 10), gap = +(qs.get('gap') || 7), K = vegKit();
  const yaw = +(qs.get('yaw') || Math.PI / 4), ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), dn = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), rows = Math.ceil(ids.length / cols);
  ids.forEach((id, i) => {
    const c = i % cols, r = Math.floor(i / cols), old = id.startsWith('k:'), kind = old ? id.slice(2) : (Object.entries(KIND_MAP).find(([, q]) => q[0] === id)?.[0] || 'olive');
    const geo = old ? K.veg[kind] : treeGeometry(id, +(qs.get('v') || 0)), mat = K.tall(kind) ? K.tallMat : K.treeMat, im = new THREE.InstancedMesh(geo, mat, 1);
    im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.customDepthMaterial = mat.userData.depth; im.castShadow = im.receiveShadow = true;
    im.position.copy(ax).multiplyScalar((c - (cols - 1) / 2) * gap).addScaledVector(dn, (r - (rows - 1) / 2) * gap * 1.6); im.computeBoundingSphere(); scene.add(im);
    if (c === 0 && qs.get('v0') !== '0') { const v = makeV().root; v.position.copy(im.position).addScaledVector(ax, -gap * .45); scene.add(v); }
    geo.computeBoundingBox(); out.push({ id, ...(old ? { tris: geo.attributes.position.count / 3, height: +geo.boundingBox.max.y.toFixed(2) } : treeStats(id)) });
  });
  target.set(0, 2, 0);
} else if (view === 'buildings') {
  // the buildings: ?ids=B01,B02 &cols=5 &gap=16 (metres); V beside the first of each row
  const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), groundMat); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const ids = (qs.get('ids') || BUILDING_IDS.join(',')).split(','), cols = +(qs.get('cols') || 5), gap = +(qs.get('gap') || 16);
  const yaw = +(qs.get('yaw') || Math.PI / 4), ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), dn = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), rows = Math.ceil(ids.length / cols);
  ids.forEach((id, i) => {
    const c = i % cols, r = Math.floor(i / cols); let a;
    try { a = id.startsWith('kit_') ? REGISTRY[id].build() : buildingAsset(id); } catch (e) { out.push({ id, error: String(e && e.stack || e) }); return; }
    a.root.position.copy(ax).multiplyScalar((c - (cols - 1) / 2) * gap).addScaledVector(dn, (r - (rows - 1) / 2) * gap * 1.1); a.root.rotation.y = +(qs.get('ry') || 0); scene.add(a.root);
    if (c === 0) { const v = makeV().root; v.position.copy(a.root.position).addScaledVector(ax, -gap * .45); scene.add(v); }
    out.push({ id, tris: a.meta.tris, draws: a.meta.draws, colliders: a.colliders.length, anchors: Object.keys(a.anchors || {}), height: a.meta.height, footprint: a.meta.footprint });
  });
  target.set(0, 3, 0);
} else if (view === 'tile') {
  // the 5 x 5 repeat: one plane of 5 x 5 tiles, seen from straight above (no perspective, no light falloff)
  const n = 5, L = n * COBBLE_TILE_M, m = REGISTRY.M28.build().material;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(L, L), new THREE.MeshBasicMaterial({ map: m.map })); p.rotation.x = -Math.PI / 2;
  const uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * n, uv.getY(i) * n); scene.add(p);
  if (qs.get('edges') === '1') for (let k = 0; k <= n; k++) for (const vert of [0, 1]) { const a = -L / 2 + k * COBBLE_TILE_M, pts = vert ? [new THREE.Vector3(a, .05, -L / 2), new THREE.Vector3(a, .05, L / 2)] : [new THREE.Vector3(-L / 2, .05, a), new THREE.Vector3(L / 2, .05, a)]; scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ff2040' }))); }
  out.push({ id: 'M28', tile: [COBBLE_TILE_M, COBBLE_TILE_M], px: [m.map.image.width, m.map.image.height] });
  target.set(0, 0, 0);
} else if (view === 'water') {
  // a shore: sand sloping under the sea, the water surface carrying depth like a chunk's (water.js attributes)
  const W = new Water(scene); W.far.visible = false;
  const N = 60, S = 40, geo = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), pos = geo.attributes.position, dep = new Float32Array(pos.count);
  const sandG = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), sp = sandG.attributes.position;
  const bed = (x, z) => { const u = x + z * .25 + 8; return 1.2 - u * (u > 0 ? .3 : .12) + Math.sin(z * .4) * .15; };
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), b = bed(x, z); dep[i] = Math.max(-.6, -b); sp.setY(i, b); }
  geo.setAttribute('depth', new THREE.BufferAttribute(dep, 1)); geo.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2)); geo.setAttribute('rq', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  sandG.computeVertexNormals();
  scene.add(new THREE.Mesh(sandG, new THREE.MeshToonMaterial({ color: '#e2cf9c' })));
  const m = upgradedWaterMaterial(W.mat, { x: 0, z: 0 }, 500, 600) || W.mat;
  const sea = new THREE.Mesh(geo, qs.get('old') === '1' ? W.mat : m); sea.renderOrder = 2; scene.add(sea);
  W.uniforms.uTime.value = +(qs.get('t') || 3);
  window.__waterStep = (dt) => { W.uniforms.uTime.value += dt; };
  out.push({ id: 'M01+M02+M08', upgraded: m !== W.mat });
  target.set(2, 0, 0);
}
const yaw = +(qs.get('yaw') || (view === 'tile' ? 0 : Math.PI / 4)), pitch = view === 'tile' ? Math.PI / 2 - 1e-3 : +(qs.get('pitch') || .98), dist = +(qs.get('dist') || (view === 'tile' ? 62 : view === 'water' ? 30 : 34));
R.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
R.camera.lookAt(target);
sun.position.copy(target).add(new THREE.Vector3(-10, 22, 8)); sun.target.position.copy(target);
let last = performance.now();
function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; if (qs.get('anim') === '1') window.__waterStep?.(dt); R.render(scene); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
window.__ready = true;
