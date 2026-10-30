// Hands viewer (Roy 29.10: "the characters' hands better and more detailed, 3 options, real fingers"): close-ups of a
// rig's hands in the poses the game gives them, and full bodies, rendered with the game's own renderer and outline.
// Cells: ?cells=<cell>;<cell>... each cell a comma list of key=value:
//   who=V|man|v<seed>|<cast key>  wpn=<weapon id>|job:<jobmodels LOOKS id>  side=R|L  view=hand|body|upper
//   hx=<rad> hz=<rad>: both wrists held bent so far (to look at the joint)
//   (&batch=1: drawn through the game's rig batching, as the game draws it, so a b1-b3 wrist bends: slower)
// window.__bends: each cell's largest wrist bend (rad) over its frames; window.__rigs: the rigs drawn.
//   skill=<id>@<t>  run=1  talk=1  yaw=<rad, 0 = her front>  pitch=<rad>  dist=<m>  frames=<n>  pose=<forced hand pose>  stow=1
// The hands option is the page's own ?hands=old|a|b|c|b1|b2|b3 (js/hands.js reads it). &w=&h= the cell size.
import * as THREE from '../js/three.module.min.js';
import { createRenderer, addOutline } from '../js/render.js';
import * as M from '../js/models.js';
import * as C from '../js/cast.js';
import { makeWeapon, WEAPONS } from '../js/weapons.js';
import { LOOKS } from '../js/online/jobmodels.js';
import { makeHero } from '../js/online/heroes.js';
import '../js/gear_armor.js'; import '../js/gear_solo.js';

const P = new URLSearchParams(location.search);
const BATCH = P.get('batch') === '1';
const cw = +(P.get('w') || 360), ch = +(P.get('h') || 360);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05));
const sun = new THREE.DirectionalLight('#fff0d0', 1.35); sun.position.set(-4, 8, 6); scene.add(sun);
const pc = document.getElementById('pc');
const R = createRenderer(pc, { fixed: [cw, ch], alpha: true, shadows: false, fov: 20 });
const grid = document.getElementById('grid'); window.__R = R; window.__scene = scene;
import * as HN from '../js/hands.js';
const { handGeo } = HN; window.__HN = HN;
function solo(c) { // a lone right hand (with a forearm stub and the handle it grips), seen from the side: who=solo,pose=...,opt=a|b|c
  const root = new THREE.Group(), flip = new THREE.Group(); root.add(flip); const H = new THREE.Group(); flip.add(H); H.position.y = 1;
  const pose = c.pose || 'relaxed', g = handGeo(c.opt || 'b', pose, 'R', 1), skin = M.mat('#f0cbb4');
  for (const [k, mt] of [['skin', skin], ['nail', M.mat('#f8ddd2')], ['wrap', M.mat('#6a4a30')]]) if (g[k]) H.add(new THREE.Mesh(g[k], mt));
  { const f = M.tcyl(H, .058, .048, .28, '#f0cbb4', 0, .18, -.02, /^b\d/.test(c.opt || '') ? 6 : 10); if (/^b\d/.test(c.opt || '')) f.geometry = new THREE.CylinderGeometry(.058, .048, .28, 6, 1, true); } if (!/^b\d/.test(c.opt || '')) M.ball(H, .055, '#f0cbb4', 0, .02, -.02, 1).scale.set(.7, .56, .66);
  if (pose.startsWith('grip')) M.cyl(H, +pose.split(':')[1], .3, '#5a3a22', 0, 0, .0, 10).rotation.x = Math.PI / 2;
  addOutline(root); root.rotation.y = +(c.ry || 0); return { root, handR: H, torso: H, isSolo: true };
}
function make(who, c) {
  if (who === 'solo') return solo(c);
  if (who === 'V') return M.makeV();
  if (who === 'man') return makeHero({ body: 'm', hair: 'm_crop', hair_color: 'black', skin: 'skin_1', outfit: 'm_battle_kit', weapon: 'sword' }, { weapon: false });
  if (who === 'woman') return makeHero({ body: 'f' });
  if (/^v\d+$/.test(who)) return C.makeVillager(+who.slice(1));
  if (C.CAST[who]) return C.CAST[who]();
  const f = C['make' + who[0].toUpperCase() + who.slice(1)]; if (f) return f();
  throw new Error('unknown ' + who);
}
function jobWeapon(id) { const g = new THREE.Group(); LOOKS[id](g); addOutline(g, (m) => !m.castShadow || m.material.isMeshBasicMaterial || m.material.transparent); return g; }
const STYLE = { bow: 'blade', dagger: 'blade', staff: 'twohand', wand: 'blade' };
window.weaponIds = () => Object.values(WEAPONS).map((w) => w.id + ':' + w.style);
window.jobIds = () => Object.keys(LOOKS);
const cells = (P.get('cells') || 'who=V,view=hand').split(';').map((s) => Object.fromEntries(s.split(',').map((kv) => kv.split('='))));
const bends = {}; const v = new THREE.Vector3(), box3 = new THREE.Box3(), ctr = new THREE.Vector3(), sz = new THREE.Vector3();
for (const c of cells) {
  let rig; try { rig = make(c.who || 'V', c); } catch (e) { console.error(e); continue; }
  scene.add(rig.root);
  if (c.wpn) {
    if (c.wpn.startsWith('job:')) { const id = c.wpn.slice(4), g = jobWeapon(id), kind = /bow/.test(id) ? 'bow' : /staff|rod/.test(id) ? 'staff' : /wand/.test(id) ? 'wand' : 'dagger'; M.equipWeapon(rig, { right: g }, c.style || STYLE[kind]); }
    else M.equipWeapon(rig, makeWeapon(c.wpn), c.style || WEAPONS[c.wpn].style);
    if (c.stow) M.stowWeapons(rig, true);
  }
  if (c.unarmed) { rig.unarmed = true; for (const k of ['weaponR', 'weaponL', 'shieldL', 'shield', 'sword']) if (rig[k]) rig[k].visible = false; }
  if (c.pose) rig.handPose = { L: c.pose, R: c.pose };
  const st = { moving: !!c.run || !!c.walk, run: !!c.run, speed: c.run ? 1.55 : 1, talk: !!c.talk, calm: !!c.calm };
  const frames = +(c.frames || 50);
  const [sk, skt] = (c.skill || '').split('@');
  for (let i = 0; i < frames; i++) {
    if (sk) st.skill = { id: sk, t: Math.min(+skt, (i + 1) / frames * +skt * 1.0 + 0) };
    if (!rig.isSolo) M.animateRig(rig, 1 / 60, st);
    if (c.hx || c.hz) for (const H of [rig.handL, rig.handR]) H.rotation.set(+(c.hx || 0) + i * 1e-5, 0, +(c.hz || 0));
    if (BATCH && i >= frames - 18) { await new Promise((f) => requestAnimationFrame(f)); R.render(scene); } // (&batch=1: drawn as the game draws it, merged per bone: rigbatch.js needs frames to learn which bones move)
    if (rig.handR?.parent === rig.elbowR) for (const sd of ['L', 'R']) { const q = rig['hand' + sd].quaternion, a = Math.acos(Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(q).y)); const k = (c.label || c.who) + sd; bends[k] = Math.max(bends[k] || 0, +a.toFixed(2)); }
  }
  rig.root.updateMatrixWorld(true);
  const yaw = +(c.yaw ?? .5), pitch = +(c.pitch ?? .25);
  let dist, tgt = new THREE.Vector3();
  if ((c.view || 'hand') === 'body') { box3.setFromObject(rig.root); box3.getCenter(tgt); box3.getSize(sz); dist = Math.max(sz.y, sz.x) * 1.08 / 2 / Math.tan(THREE.MathUtils.degToRad(10)); }
  else if (c.view === 'upper') { rig.torso.getWorldPosition(tgt); tgt.y += .25; dist = +(c.dist || 3.4); }
  else { const H = rig['hand' + (c.side || 'R')]; H.localToWorld(tgt.set(0, .01, 0)); dist = +(c.dist || 1.15); }
  // yaw is about her own facing: 0 looks at her front
  const fy = rig.root.rotation.y;
  R.camera.position.set(tgt.x + Math.sin(yaw + fy) * Math.cos(pitch) * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(yaw + fy) * Math.cos(pitch) * dist);
  if (c.cam) { // in the hand's own frame: axis (along the grip, from the pommel), back (+x), palm (-x), front (+z, from the blade), under (-y)
    const H = rig['hand' + (c.side || 'R')], d = { axis: [0, .15, -1], back: [1, .2, .25], palm: [-1, .2, .25], front: [.2, .2, 1], under: [.25, -1, .3], top: [.2, 1, .3] }[c.cam];
    H.localToWorld(tgt.set(0, .0, 0)); const p = H.localToWorld(new THREE.Vector3(...d).normalize().multiplyScalar(.5)); R.camera.position.copy(tgt).add(p.sub(tgt).normalize().multiplyScalar(dist));
  }
  R.camera.near = dist * .3; R.camera.far = dist * 3; R.camera.updateProjectionMatrix();
  R.post.uniforms.cNear.value = R.camera.near; R.post.uniforms.cFar.value = R.camera.far;
  R.camera.lookAt(tgt);
  R.render(scene);
  scene.remove(rig.root); (window.__rigs ||= []).push(rig);
  const fig = document.createElement('figure'), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  cv.getContext('2d').drawImage(pc, 0, 0, cw, ch);
  fig.append(cv, Object.assign(document.createElement('figcaption'), { textContent: c.label || Object.entries(c).map((e) => e.join('=')).join(' ') }));
  grid.append(fig);
}
window.__bends = bends; window.done = true;
