// Roy 3.11: "if you need to kill a specific monster, up to level 20 at least, it should really mark the monster, not only
// the area". Every monster that counts toward an open kill or hunt objective of a quest of level 20 and under (quests.js
// Quests.markGoals / markHit: the same rule the kill count uses) wears a small red pixel arrow over its head, bobbing
// gently, over its HP plate and name. Campaign and BETA ONLINE alike.
// Cheap by design (Roy's frame rate): every arrow is one instance of ONE InstancedMesh (one draw call for all of them, none
// when no monster is marked: the mesh is then hidden); a flat card turned to the camera with a 12 x 13 texel canvas, nearest
// filtered like the HP plates. The goals are read four times a second, not every frame; the pass walks g.enemies once.
// It runs from the name-tag pass (entities.js tagPass, the scene's onBeforeRender: after the camera moved for the frame).
import * as THREE from './three.module.min.js';

export const MOBMARK = { far: 60, max: 24, every: .25, size: .9, gap: .62, bob: .07 };
// the arrow, point down ('k' ink rim, 'h' lit edge, 'r' red, 'd' shade, 'g' gold glint)
const ART = [
  '..kkkkkkkk..',
  '..khrrrrdk..',
  '..khgrrrdk..',
  '..khrrrrdk..',
  'kkkhrrrrdkkk',
  'khhhrrrrrddk',
  '.khrrrrrrdk.',
  '..khrrrrdk..',
  '...khrrdk...',
  '....khdk....',
  '.....kk.....',
];
const PAL = { k: '#1a0e0a', h: '#ff9a6a', r: '#e0392a', d: '#8e1a1a', g: '#ffe08a' };

const MM = { scene: null, mesh: null, goals: [], at: -1e9, list: [], marked: [] };
const m4 = new THREE.Matrix4(), vp = new THREE.Vector3(), vs = new THREE.Vector3();

function build() {
  const W = ART[0].length, H = ART.length, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const ch = ART[j][i]; if (PAL[ch]) { x.fillStyle = PAL[ch]; x.fillRect(i, j, 1, 1); } }
  const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: .5, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const geo = new THREE.PlaneGeometry(MOBMARK.size, MOBMARK.size * H / W); geo.translate(0, MOBMARK.size * H / W / 2, 0); // (its point at the origin)
  const mesh = new THREE.InstancedMesh(geo, mat, MOBMARK.max);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 21; mesh.name = 'mobmarks';
  mesh.userData.fx = true; mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {};
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

// where the arrow's point sits: over the HP plate (entities.js updateBar's height + PLATE), and over the name above it
export const markY = (e, plateTop) => e.pos.y + (e.hop || 0) + ((e.T.height || 2) + (e.rig?.lift || 0)) * (e.elite ? 1.25 : 1) * (e.boss ? 1.2 : 1) + plateTop + MOBMARK.gap;

// on: the name tags' own "the world is in view" (no map, menu, dialogue or cutscene over it)
export function markPass(g, cam, on, plateTop) {
  if (!MM.mesh) MM.mesh = build();
  const mesh = MM.mesh;
  if (MM.scene !== g.scene) { mesh.removeFromParent(); g.scene?.add(mesh); MM.scene = g.scene; MM.at = -1e9; }
  const Q = g.quests, p = g.player, now = performance.now() / 1000;
  if (Q?.markGoals && now - MM.at >= MOBMARK.every) { MM.at = now; MM.goals = Q.markGoals(); }
  const list = MM.list; list.length = 0;
  if (on && p && MM.goals.length) {
    const night = !!g.world?.sky?.isNight;
    for (const e of g.enemies) {
      if (e.dead || e.hidden || e.state === 'lurk' || e.state === 'spawn' || !e.rig?.root?.visible || (e.T.mimic && e.state === 'idle')) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d > MOBMARK.far) continue;
      if (Q.markHit(MM.goals, e, night)) list.push(e);
    }
    if (list.length > MOBMARK.max) { for (const e of list) e._mmD = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); list.sort((a, b) => a._mmD - b._mmD); list.length = MOBMARK.max; }
  }
  MM.marked = list.slice();
  if (!list.length) { if (mesh.visible) { mesh.visible = false; mesh.count = 0; } return; }
  const t = g.time ?? now;
  vs.set(1, 1, 1);
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    vp.set(e.pos.x, markY(e, plateTop) + Math.round(Math.sin(t * 3.2 + (e._mmPh ??= Math.random() * 6.28)) * 2) / 2 * MOBMARK.bob, e.pos.z); // (the bob in three steps, pixel-art)
    m4.compose(vp, cam.quaternion, vs); mesh.setMatrixAt(i, m4);
  }
  mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.visible = true;
}
// for the tests: the monsters marked on the last frame, and the goals in force
export const mobMarkState = () => ({ marked: MM.marked, goals: MM.goals, mesh: MM.mesh });
