// Guard viewer (Roy 31.10, models.js GUARD_POSE): V idle in a fight beside V guarding, with any weapon, at the game's pixel
// grid (960x540 on a 1920x1080 screen) from the game camera (~29 m, 56 degrees) or close up.
// Query: ?w=<weapon id>&off=<shield / off-hand id>&style=<style override>&cam=far|close&face=<radians, her turn from the camera>
// &walk=1&hit=1 (the guard knocked back by a blow, with the block's flash: fx.js CombatFx impact + guard). Driven by scripts through window.__guard.show({ w, off, style, label }, cam) too; window.__ready once it is up.
// The online jobs' weapons (bow, dagger, wand, staff...) are installed here as online does (js/online/jobarms.js).
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as models from '../js/models.js';
import { WEAPONS, GEAR, makeWeapon, makeGearModel } from '../js/weapons.js';
import { resolve } from '../js/catalog.js';
import { installJobArms } from '../js/online/jobarms.js';
import { CombatFx } from '../js/fx.js';

const Q = new URLSearchParams(location.search);
try { installJobArms({ updaters: [] }); } catch (e) { console.warn('job arms', e); }
const canvas = document.querySelector('canvas'), wrap = document.getElementById('wrap');
const R = createRenderer(canvas, { fixed: [960, 540] });
const scene = new THREE.Scene(); scene.background = new THREE.Color('#c9a978');
scene.add(new THREE.HemisphereLight('#ffd9b0', '#6a5a48', 1.0));
const sun = new THREE.DirectionalLight('#fff0d0', 1.25); sun.position.set(-10, 18, 6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sun.shadow.bias = -.002;
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), models.mat('#c9a978')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 60; i++) { const t = models.box(scene, .5 + rnd(), .02, .5 + rnd(), '#b8986a', (rnd() - .5) * 30, .01, (rnd() - .5) * 20); t.receiveShadow = true; }
const YAW = Math.PI / 4, labels = [];
let rigs = [];
const cfx = new CombatFx(scene);
function show(spec, cam = 'far', face = null) {
  for (const { r } of rigs) scene.remove(r.root);
  for (const l of labels.splice(0)) l.remove();
  rigs = [];
  if (spec.w) resolve(spec.w); if (spec.off) resolve(spec.off);
  const style = spec.style || WEAPONS[spec.w]?.style || 'blade';
  const right = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), gap = cam === 'far' ? 1.3 : .95;
  [['idle', false], ['guard', true]].forEach(([name, block], i) => {
    const r = models.makeV(); scene.add(r.root);
    r.root.position.copy(right).multiplyScalar((i - .5) * 2 * gap); r.root.rotation.y = YAW + (face ?? (cam === 'far' ? -.75 : -.6));
    if (spec.w) models.equipWeapon(r, makeWeapon(spec.w), style); else models.equipWeapon(r, {}, 'blade');
    models.equipGear(r, 'shield', spec.off ? makeGearModel(spec.off) : null);
    const st = { moving: !!spec.walk, speed: .5, style, calm: false, ground: () => 0, attackT: -1, combo: 0, block, feet: null };
    rigs.push({ r, st });
    const l = document.createElement('div'); l.className = 'lbl'; l.textContent = name.toUpperCase(); wrap.append(l); labels.push(l);
  });
  document.getElementById('title').textContent = spec.label || spec.w || 'empty hands';
  const pitch = cam === 'far' ? .98 : .3, dist = cam === 'far' ? 29 : 7.2, look = new THREE.Vector3(0, cam === 'far' ? .8 : .95, 0);
  R.camera.position.copy(look).add(new THREE.Vector3(Math.sin(YAW) * Math.cos(pitch), Math.sin(pitch), Math.cos(YAW) * Math.cos(pitch)).multiplyScalar(dist));
  R.camera.lookAt(look); R.camera.updateMatrixWorld(true);
  settle(90);
  cfx.clear();
  if (spec.hit) { // a blow on the guard: the recoil (st.guardHit, decaying as entities.js does) and the block's flash, 0.06 s in
    const { r, st } = rigs[1], fa = r.root.rotation.y, at = r.root.position.clone().add(new THREE.Vector3(Math.sin(fa) * .6, 1.1, Math.cos(fa) * .6));
    cfx.impact(at, ['#fff6c0', '#ffd04a'], false); cfx.guard(at, fa, false);
    for (let i = 0; i < 4; i++) { st.guardHit = 1 - i / 60 * 4.5; settle(1); cfx.update(1 / 60, R.camera); }
  }
  draw();
}
const v = new THREE.Vector3();
function settle(n) { for (let i = 0; i < n; i++) for (const { r, st } of rigs) { if (st.moving) r.root.position.addScaledVector(new THREE.Vector3(Math.sin(r.root.rotation.y), 0, Math.cos(r.root.rotation.y)), .5 * 2.6 / 60 * 0); models.animateRig(r, 1 / 60, st); } }
function draw() {
  R.render(scene);
  rigs.forEach(({ r }, i) => { v.setFromMatrixPosition(r.root.matrixWorld).project(R.camera); labels[i].style.left = ((v.x + 1) / 2 * 1920) + 'px'; labels[i].style.top = ((1 - v.y) / 2 * 1080 + 14) + 'px'; });
}
window.__guard = { show, settle, draw, rigs: () => rigs, WEAPONS, GEAR };
const spec = { w: Q.get('w') || Object.keys(WEAPONS).find((id) => /village_blade/.test(id)), off: Q.get('off') || null, style: Q.get('style') || null, walk: !!Q.get('walk'), hit: !!Q.get('hit') };
show(spec, Q.get('cam') || 'far', Q.get('face') ? +Q.get('face') : null);
window.__ready = true;
