// Cast viewer: lineups at the game camera, dialogue-portrait close-ups, pose sheets, horse riding.
// ?mode=game|close|pose|horse  &set=story|gods|town|<comma list>  &zoom=1  &pose=<sheet>  &t=frames
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as M from '../js/models.js';
import * as C from '../js/cast.js';
import * as MR from '../js/online/masterrigs.js'; // (the online job masters: set=masters)

const P = new URLSearchParams(location.search);
const mode = P.get('mode') || 'game', zoom = +(P.get('zoom') || 1), frames = +(P.get('t') || 90);
const YAW = Math.PI / 4, PITCH = .98;
const SETS = {
  story: ['V', 'medusa', 'namelessKing', 'hades', 'cerberus', 'charon', 'poseidon', 'tiresias', 'minotaur'],
  gods: ['zeus', 'athena', 'hesperid0', 'hesperid1', 'hesperid2', 'lostSoul', 'guardStone', 'guardFire', 'guardWater'],
  town: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'blacksmith', 'fisherman', 'shepherd', 'elder'],
  masters: ['mWarrior', 'mArcher', 'mRogue', 'mMage'],
  old: ['V', 'rain', 'philon', 'priestess', 'rider', 'shade', 'mimic', 'hound', 'statue'],
};
const OLD = { V: M.makeV, rain: M.makeRain, philon: M.makePhilon, priestess: M.makePriestess, rider: M.makeRider, shade: M.makeShade, mimic: M.makeMimic, hound: M.makeHound, statue: () => M.makeStatue() };
function make(name) {
  if (OLD[name]) return OLD[name]();
  const MS = { mWarrior: MR.makeAmazon, mArcher: MR.makeHuntress, mRogue: MR.makeFatRogue, mMage: MR.makeDactyl }; if (MS[name]) return MS[name]();
  if (C.CAST[name]) return C.CAST[name]();
  if (/^v\d+$/.test(name)) return C.makeVillager(+name.slice(1));
  throw new Error('unknown ' + name);
}
const list = (P.get('set') || 'story').split(',').flatMap((s) => SETS[s] || [s]);

// ---------- placeholder weapons ----------
function placeholder(style) {
  const g = new THREE.Group();
  if (style === 'twohand') { M.box(g, .05, .05, .34, '#3a2a20', 0, 0, -.1); M.box(g, .3, .05, .06, '#80858f', 0, 0, .1); M.box(g, .1, .03, 1.1, '#c3c8d2', 0, 0, .68); }
  else if (style === 'spear') { M.box(g, .04, .04, 1.9, '#6b4e2e', 0, 0, .3); M.cone(g, .06, .26, '#c9963c', 0, 0, 1.36, 4).rotation.x = Math.PI / 2; }
  else if (style === 'polearm') { M.box(g, .045, .045, 2.3, '#6b4e2e', 0, 0, .35); M.cone(g, .07, .3, '#c3c8d2', 0, 0, 1.6, 4).rotation.x = Math.PI / 2; }
  else { M.box(g, .04, .04, .14, '#3a2a20', 0, 0, 0); M.box(g, .14, .03, .04, '#80858f', 0, 0, .08); M.box(g, .06, .02, .42, '#c3c8d2', 0, 0, .3); }
  return g;
}
async function weapons(style) {
  if (P.get('real')) { const W = await import('../js/weapons.js'); const id = Object.values(W.WEAPONS).find((w) => w.style === style)?.id; if (id) return W.makeWeapon(id); }
  return { right: placeholder(style), left: style === 'dual' ? placeholder('dual') : null };
}

// ---------- scene ----------
const scene = new THREE.Scene(); scene.background = new THREE.Color('#cdbf9c');
const hemi = new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05); hemi.layers.enable(1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d0', 1.25); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 }); sun.shadow.bias = -.002; sun.layers.enable(1);
sun.position.set(-10, 18, 6); scene.add(sun); scene.add(sun.target);
const key = new THREE.DirectionalLight('#fff1dc', 1.3); key.layers.set(1); scene.add(key); scene.add(key.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), M.mat('#e7ddc4')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const actors = []; // {rig, st, kind, steed?}
const right = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), toCam = new THREE.Vector3(Math.sin(YAW), 0, Math.cos(YAW));
function place(rig, i, n, sp = 2, row = 0, face = 0) {
  const x = (i - (n - 1) / 2) * sp;
  rig.root.position.copy(right).multiplyScalar(x).addScaledVector(toCam, -row * 3);
  rig.root.rotation.y = YAW + face; scene.add(rig.root);
}
function step(dt) {
  for (const a of actors) {
    if (a.steed) {
      M.animateSteed(a.steed, dt, a.hst);
      if (a.rig) {
        a.steed.root.updateMatrixWorld(true);
        a.steed.seat.getWorldPosition(a.rig.root.position); a.steed.seat.getWorldQuaternion(a.rig.root.quaternion);
        a.st.rideBob = a.steed.cycle; M.animateRig(a.rig, dt, a.st);
      }
    } else if (a.rig.armL || a.rig.quad) M.animateRig(a.rig, dt, a.st);
    if (a.fix) a.fix(a, dt);
  }
}

// pose sheets for V: [label, state]
const PS = {
  blade: [['idle', {}], ['block', { block: true }], ['c0 .3', { attackT: .3, combo: 0 }], ['c1 .4', { attackT: .4, combo: 1 }], ['c2 .2', { attackT: .2, combo: 2 }], ['c2 .5', { attackT: .5, combo: 2 }]],
  twohand: [['idle', {}], ['block', { block: true }], ['c0 .25', { attackT: .25, combo: 0 }], ['c0 .6', { attackT: .6, combo: 0 }], ['c1 .1', { attackT: .1, combo: 1 }], ['c1 .6', { attackT: .6, combo: 1 }], ['c2 .3', { attackT: .3, combo: 2 }], ['c2 .7', { attackT: .7, combo: 2 }]],
  polearm: [['idle', {}], ['block', { block: true }], ['c0 0', { attackT: 0, combo: 0 }], ['c0 .45', { attackT: .45, combo: 0 }], ['c1 .45', { attackT: .45, combo: 1 }], ['c2 0', { attackT: 0, combo: 2 }], ['c2 .5', { attackT: .5, combo: 2 }], ['c2 .8', { attackT: .8, combo: 2 }]],
  dual: [['idle', {}], ['block', { block: true }], ['c0 .1', { attackT: .1, combo: 0 }], ['c0 .6', { attackT: .6, combo: 0 }], ['c1 .6', { attackT: .6, combo: 1 }], ['c2 .5', { attackT: .5, combo: 2 }], ['c3 .2', { attackT: .2, combo: 3 }], ['c3 .6', { attackT: .6, combo: 3 }]],
  skills: [['aegis', { skill: { id: 'aegis', t: .5 } }], ['whirl', { skill: { id: 'whirl', t: .35 } }], ['dash', { skill: { id: 'dash', t: .4 } }], ['cast', { skill: { id: 'cast', t: .5 } }], ['slam up', { skill: { id: 'slam', t: .22 } }], ['slam hit', { skill: { id: 'slam', t: .6 } }], ['gaze', { skill: { id: 'gaze', t: .5 } }]],
  skills2: [['charge', { skill: { id: 'charge', t: .4 } }], ['smash up', { skill: { id: 'smash', t: .38 } }], ['smash hit', { skill: { id: 'smash', t: .6 } }], ['fireball wind', { skill: { id: 'fireball', t: .28 } }], ['fireball', { skill: { id: 'fireball', t: .55 } }],
    ['flurry', { skill: { id: 'flurry', t: .22 } }], ['fog', { skill: { id: 'fog', t: .6 } }], ['wave', { skill: { id: 'wave', t: .62 } }], ['prophecy', { skill: { id: 'prophecy', t: .5 } }]],
  spear: [['idle', {}], ['block', { block: true }], ['c0 0', { attackT: 0, combo: 0 }], ['c0 .45', { attackT: .45, combo: 0 }], ['c1 .45', { attackT: .45, combo: 1 }], ['c2 .3', { attackT: .3, combo: 2 }], ['c2 .6', { attackT: .6, combo: 2 }], ['walk', { moving: true }]],
  gear: [['helm', {}], ['helm+talk', { talk: true }], ['amulet', {}], ['both', { cheer: .5 }]],
  misc: [['sit', { sit: true }], ['sit talk', { sit: true, talk: true }], ['drink', { drink: .6 }], ['cheer', { cheer: .5 }], ['walk', { moving: true }], ['kneel', { kneel: true }]],
};

async function setup() {
  if (mode === 'pose') {
    const sheet = P.get('pose') || 'twohand', style = P.get('style') || (PS[sheet] && ['twohand', 'polearm', 'dual', 'spear'].includes(sheet) ? sheet : 'blade');
    const poses = PS[sheet];
    for (let i = 0; i < poses.length; i++) {
      const rig = make(P.get('who') || 'V');
      if (style !== 'blade' || P.get('real')) M.equipWeapon(rig, await weapons(style), style);
      if (sheet === 'gear') {
        if (i !== 2) { const h = new THREE.Group(); const b = M.ball(h, .235, '#c9963c', 0, .03, -.01, 1); b.scale.set(1, 1.05, 1.08); M.box(h, .05, .1, .5, '#b42a2a', 0, .27, -.02); M.box(h, .04, .14, .03, '#2a1c10', 0, -.02, .2); M.equipGear(rig, 'helm', h); }
        if (i >= 2) { const a = new THREE.Group(); M.ball(a, .045, '#e0b040', 0, 0, .02, 0); M.ball(a, .025, '#c8283a', 0, 0, .05, 0, { basic: true }); M.equipGear(rig, 'neck', a); }
      }
      place(rig, i, poses.length, 2.1, 0, +(P.get('face') || .5));
      actors.push({ rig, st: Object.assign({ moving: false, style }, poses[i][1]), label: poses[i][0] });
    }
    return;
  }
  if (mode === 'horse') {
    const coats = (P.get('coats') || 'bay,black,white,chestnut,grey,dapple').split(',');
    const rows = (P.get('rows') || 'ride').split(',');
    let n = 0;
    const specs = rows[0] === 'coats' ? coats.map((c) => [c, { speed: 0 }, false]) :
      [['bay', { speed: .35, mounted: true }, true], ['black', { speed: .65, mounted: true }, true], ['white', { speed: 1, mounted: true }, true], ['chestnut', { speed: 0, rear: 1, mounted: true }, true], ['dapple', { speed: 0, graze: true }, false], ['grey', { speed: 0, mounted: true }, true]];
    for (const [coat, hst, ride] of specs) {
      const steed = M.makeSteed(coat);
      place(steed, n++, specs.length, 2.6, 0, +(P.get('face') || 1.57));
      let rig = null;
      if (ride) { rig = M.makeV(); scene.add(rig.root); }
      actors.push({ steed, hst, rig, st: { ride: true } });
    }
    const ph = +(P.get('phase') || 0);
    for (const a of actors) a.steed.cycle = ph;
    return;
  }
  list.forEach((name, i) => {
    const rig = make(name);
    place(rig, i, list.length, +(P.get('sp') || 2), 0, +(P.get('face') || 0));
    actors.push({ rig, st: { moving: false, talk: false }, name });
  });
}

await setup();
const dt = 1 / 60;
for (let i = 0; i < frames; i++) step(dt);
// freeze the horse gait phase for the sheet
if (mode === 'horse' && P.get('phase')) for (let i = 0; i < 3; i++) step(1e-4);

if (mode === 'close') {
  document.getElementById('view').style.display = 'none';
  const pc = document.getElementById('pc'), RP = createRenderer(pc, { fixed: [56, 56], alpha: true, shadows: false, fov: 7.5, outlinePx: 1 });
  RP.camera.layers.set(1);
  const grid = document.getElementById('grid');
  const pv = new THREE.Vector3(), pq = new THREE.Quaternion(), pd = new THREE.Vector3(), ps = new THREE.Vector3();
  for (const a of actors) {
    const rig = a.rig; rig.root.traverse((o) => o.layers.enable(1));
    scene.updateMatrixWorld(true);
    const anchor = rig.head || rig.root; anchor.getWorldPosition(pv); anchor.getWorldScale(ps);
    const sc = rig.head ? ps.y : .75; pv.y += (rig.head ? .2 : .4) * sc;
    rig.root.getWorldQuaternion(pq);
    pd.set(-.45, .1, 1).normalize().applyQuaternion(pq);
    RP.camera.position.copy(pv).addScaledVector(pd, 7 * sc); RP.camera.lookAt(pv.x, pv.y - .06 * sc, pv.z);
    key.position.copy(RP.camera.position).add(pd.set(-2, 3, 0).applyQuaternion(pq)); key.target.position.copy(pv);
    const bg = scene.background; scene.background = null; ground.visible = false;
    RP.render(scene);
    scene.background = bg; ground.visible = true;
    rig.root.traverse((o) => o.layers.disable(1));
    const fig = document.createElement('figure'), c = document.createElement('canvas'); c.width = c.height = 224;
    const cx = c.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(pc, 0, 0, 224, 224);
    fig.append(c, Object.assign(document.createElement('figcaption'), { textContent: a.name }));
    grid.append(fig);
  }
} else {
  const W = +(P.get('w') || 640), H = +(P.get('h') || 360), S = +(P.get('px') || 2);
  const canvas = document.getElementById('view');
  const R = createRenderer(canvas, { fixed: [W, H] });
  canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
  const hv = Math.max(15.5 * zoom, 9.5 * zoom / R.aspect), dist = hv / 2 / Math.tan(THREE.MathUtils.degToRad(15));
  const look = new THREE.Vector3(+(P.get('lx') || 0), +(P.get('ly') || .8), +(P.get('lz') || 0));
  R.camera.position.set(Math.sin(YAW) * Math.cos(PITCH) * dist, Math.sin(PITCH) * dist, Math.cos(YAW) * Math.cos(PITCH) * dist).add(look);
  if (P.get('side')) R.camera.position.set(look.x + Math.sin(YAW) * dist, look.y + 1, look.z + Math.cos(YAW) * dist);
  R.camera.lookAt(look);
  R.render(scene);
  window.anim = (n = 1, d = dt) => { for (let i = 0; i < n; i++) step(d); R.render(scene); return actors.map((a) => a.steed ? a.steed.gait : a.label || a.name); };
}
window.actors = actors; window.done = true;
