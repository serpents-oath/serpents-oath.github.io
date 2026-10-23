// Character lineup: one framed full-body (or ?head=1 portrait) render per character, for comparing against the reference sheet.
// ?set=a,b,c (CAST keys, old maker keys, v<seed>, or exported cast.js maker names without "make", e.g. Apollo) &cw=118&ch=230&px=2&pitch=.3&yaw=.5&talk=1&walk=1
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as M from '../js/models.js';
import * as C from '../js/cast.js';
import { makeWeapon, WEAPONS, makeGearModel } from '../js/weapons.js';
import '../js/gear_armor.js'; import '../js/gear_solo.js';

const P = new URLSearchParams(location.search);
const OLD = { V: M.makeV, rain: M.makeRain, philon: M.makePhilon, priestess: M.makePriestess, rider: M.makeRider, shade: M.makeShade, mimic: M.makeMimic, statue: () => M.makeStatue(), statueF: () => M.makeStatue('#d7d2c6', false), raven: M.makeRaven, hound: M.makeHound, horse: () => M.makeHorse() };
function make(name) {
  if (OLD[name]) return OLD[name]();
  if (C.CAST[name]) return C.CAST[name]();
  if (/^v\d+$/.test(name)) return C.makeVillager(+name.slice(1));
  if (/^v\d+@\w+$/.test(name)) { const [a, b] = name.slice(1).split('@'); return C.makeVillager(+a, b); } // round 33 (NPC): v<seed>@<region>
  const f = C['make' + name[0].toUpperCase() + name.slice(1)];
  if (f) return f();
  throw new Error('unknown ' + name);
}
const SETS = {
  town: Array.from({ length: 16 }, (_, i) => 'v' + (i + 1)).concat(['blacksmith', 'fisherman', 'shepherd', 'elder']),
  story: ['medusa', 'namelessKing', 'hades', 'cerberus', 'charon', 'poseidon', 'tiresias', 'minotaur', 'hesperid0', 'hesperid1', 'hesperid2', 'zeus', 'athena', 'lostSoul'],
  gods: ['zeus', 'poseidon', 'hades', 'ares', 'apollo', 'athena', 'artemis', 'hephaestus', 'hermes', 'aphrodite', 'hestia', 'demeter', 'hera', 'dionysus', 'medusa', 'heracles', 'achilles', 'odysseus', 'perseus', 'hecate', 'atlas', 'prometheus', 'circe', 'pan', 'eros', 'persephone', 'hebe', 'morpheus', 'thanatos', 'oracle', 'typhon', 'scylla', 'charybdis', 'helios', 'selene', 'gaia', 'kronos', 'ouranos'],
  isles: Array.from({ length: 12 }, (_, i) => 'v' + (i + 1) + '@isles'), crete: Array.from({ length: 12 }, (_, i) => 'v' + (i + 1) + '@crete'),
  north: Array.from({ length: 12 }, (_, i) => 'v' + (i + 1) + '@north'), sparta: Array.from({ length: 12 }, (_, i) => 'v' + (i + 1) + '@sparta'),
  old: ['V', 'rain', 'philon', 'priestess', 'rider', 'shade', 'statue', 'statueF', 'raven'],
};
const list = (P.get('set') || 'town').split(',').flatMap((s) => SETS[s] || [s]);
const cw = +(P.get('cw') || 118), ch = +(P.get('ch') || 200), px = +(P.get('px') || 2);
const pitch = +(P.get('pitch') || .28), yaws = (P.get('yaw') || '.45').split(':').map(Number), head = !!P.get('head'); // &yaw=a:b one view per figure

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05));
const sun = new THREE.DirectionalLight('#fff0d0', 1.35); sun.position.set(-4, 8, 6); scene.add(sun);
const pc = document.getElementById('pc');
const R = createRenderer(pc, { fixed: [Math.round(cw / px), Math.round(ch / px)], alpha: true, shadows: false, fov: 20 });
const grid = document.getElementById('grid');
const box3 = new THREE.Box3(), ctr = new THREE.Vector3(), sz = new THREE.Vector3();
let idx = 0;
for (const name of list) {
  let rig; try { rig = make(name); } catch (e) { console.error(name, e); continue; }
  scene.add(rig.root);
  const run = !!P.get('run'), st = { moving: !!P.get('walk') || run, talk: !!P.get('talk'), run, speed: run ? 1.55 : 1 };
  if (P.get('drink')) { const d = P.get('drink').split(':').map(Number); st.drink = d[Math.min(idx, d.length - 1)]; st.drinkColor = '#d42a36'; } // &drink=.1:.4:.6:.9 one pose per figure
  if (P.get('wpn')) { const ids = P.get('wpn').split(':'), id = ids[Math.min(idx, ids.length - 1)]; M.equipWeapon(rig, makeWeapon(id), WEAPONS[id].style); if (P.get('stow')) M.stowWeapons(rig, true); } // &wpn=a:b&stow=1
  if (P.get('skill')) { const d = (P.get('st') || '.5').split(':').map(Number); st.skill = { id: P.get('skill'), t: d[Math.min(idx, d.length - 1)] }; st.style = P.get('style') || 'blade'; } // &skill=whirl&st=.05:.3:.6
  if (P.get('back')) { const ids = P.get('back').split(':'), id = ids[Math.min(idx, ids.length - 1)]; if (id !== 'none') M.equipGear(rig, 'back', makeGearModel(id)); } // &back=set_zeus_wings:none (wings)
  if (P.get('ride')) { st.ride = true; st.rideBob = 0; } // &ride=1 (in the saddle: the wings fold)
  const roll = P.get('roll') ? +P.get('roll') : null; // &roll=.4 (that far into a roll)
  const yaw = yaws[Math.min(idx, yaws.length - 1)];
  const frames = +(P.get('frames') || 40) + idx++ * (+P.get('fstep') || 0); // &fstep=N: each figure a few frames further into the cycle
  const vz = +(P.get('vz') || 0); // &vz=m/s: the root carried along +z (her flight, her ride)
  for (let i = 0; i < frames; i++) if (rig.armL || rig.quad) {
    if (P.get('land')) { st.ride = i < +P.get('land'); st.rideBob = 0; } // &land=N: in the saddle for N frames, then up into the air (the wings open)
    if (vz) rig.root.position.z += vz / 60; if (st.ride) st.rideBob = (i / 60 * 2.2) % 1;
    if (roll !== null) st.roll = roll * Math.min(1, (i + 1) / frames);
    M.animateRig(rig, 1 / 60, st);
  }
  rig.root.updateMatrixWorld(true);
  box3.setFromObject(rig.root); box3.getCenter(ctr); box3.getSize(sz);
  let h = Math.max(sz.y, sz.x * ch / cw * .9) * 1.06;
  if (head && rig.head) { rig.head.getWorldPosition(ctr); ctr.y += .22 * rig.root.scale.y; h = .9 * rig.root.scale.y; }
  const dist = h / 2 / Math.tan(THREE.MathUtils.degToRad(10));
  R.camera.position.set(ctr.x + Math.sin(yaw) * Math.cos(pitch) * dist, ctr.y + Math.sin(pitch) * dist, ctr.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  R.camera.far = dist * 3; R.camera.near = dist * .3; R.camera.updateProjectionMatrix();
  R.post.uniforms.cNear.value = R.camera.near; R.post.uniforms.cFar.value = R.camera.far;
  R.camera.lookAt(ctr);
  R.render(scene);
  scene.remove(rig.root);
  const fig = document.createElement('figure'), c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const cx = c.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(pc, 0, 0, cw, ch);
  fig.append(c, Object.assign(document.createElement('figcaption'), { textContent: name }));
  grid.append(fig);
}
window.done = true;
