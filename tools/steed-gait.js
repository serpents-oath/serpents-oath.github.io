// Steed gait contact sheets: one stride of each gait seen side-on, n frames, with footfalls marked and hoof skating measured.
// ?mps=1.6,4.5,8.5,14&n=12&cw=150&ch=110&coat=bay&yaw=1.5708&pitch=0&rider=0&zoom=1.3
// ?pose=graze,rear,rest,turn&n=8&every=.4 instead: the standing behaviours, a frame every `every` seconds
// Each frame's caption: stride phase, and which hooves are down (L R fore, l r hind). window.__steed holds the
// measured skate (max slide of a planted sole, m) and stride rate per speed.
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as M from '../js/models.js';

const P = new URLSearchParams(location.search);
const speeds = (P.get('mps') || '1.6,4.5,8.5,14').split(',').map(Number), n = +(P.get('n') || 12);
const cw = +(P.get('cw') || 150), ch = +(P.get('ch') || 110), yaw = +(P.get('yaw') || Math.PI / 2), pitch = +(P.get('pitch') || 0);
const WALK = 2.2, TROT = 5, GALLOP = 14;
const spdParam = (m) => (m <= WALK ? m / WALK * .35 : m <= TROT ? .35 + (m - WALK) / (TROT - WALK) * .3 : Math.min(1, .65 + (m - TROT) / (GALLOP - TROT) * .35));
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05));
const sun = new THREE.DirectionalLight('#fff0d0', 1.35); sun.position.set(-4, 8, 6); scene.add(sun);
const ground = new THREE.Mesh(new THREE.BoxGeometry(400, .02, 3), new THREE.MeshBasicMaterial({ color: '#8a7a5a' })); ground.position.y = -.01; scene.add(ground);
for (let i = -200; i < 200; i += 1) { const t = new THREE.Mesh(new THREE.BoxGeometry(.03, .06, .02), new THREE.MeshBasicMaterial({ color: '#5a4a32' })); t.position.set(1.6, .03, i); scene.add(t); } // a metre ruler beside the track
const pc = document.getElementById('pc');
const R = createRenderer(pc, { fixed: [cw, ch], alpha: true, shadows: false, fov: 8 });
const out = document.getElementById('out'), res = window.__steed = [];
const sole = new THREE.Vector3(), solesOf = (h) => h.joints.map((J) => J.hoof.localToWorld(sole.set(0, -.0675, .005)).clone());
const poses = P.get('pose') ? P.get('pose').split(',') : null;
for (const mps of poses || speeds) {
  const h = M.makeSteed(P.get('coat') || 'bay'); scene.add(h.root);
  let rider = null;
  if (P.get('rider') === '1' && M.makeV) { rider = M.makeV(); scene.add(rider.root); }
  const st = poses ? { speed: mps === 'turn' ? .3 : 0, mps: 0, turn: mps === 'turn' ? 1 : 0, graze: mps === 'graze', rear: mps === 'rear' ? 1 : 0, mounted: !!rider } : { speed: spdParam(mps), mps, mounted: !!rider, graze: false };
  if (mps === 'rest') { h.restOn = true; h.restT = 99; }
  const dt0 = 1 / 120; let z = 0;
  const step = (dt) => {
    z += (+mps || 0) * dt; h.root.position.z = z; M.animateSteed(h, dt, st); h.root.updateMatrixWorld(true);
    if (rider) { h.seat.getWorldPosition(rider.root.position); h.seat.getWorldQuaternion(rider.root.quaternion); M.animateRig(rider, dt, { ride: true, rideBob: h.cycle, moving: false }); }
  };
  for (let i = 0; i < 480; i++) step(dt0); // settle
  // measure: skating of planted soles over 2 s, and the stride rate
  const c0 = h.cycle; let turns = 0, prev = c0, skate = 0, minY = 9; const down = [null, null, null, null], miss = [0, 0, 0, 0], missW = [0, 0, 0, 0];
  for (let i = 0; i < 240; i++) {
    step(dt0); if (h.cycle < prev) turns++; prev = h.cycle;
    h.joints.forEach((J, k) => { if (J._stn) miss[k] = Math.max(miss[k], J._miss || 0); else missW[k] = Math.max(missW[k], J._miss || 0); });
    solesOf(h).forEach((p, k) => { minY = Math.min(minY, p.y); if (h.joints[k]._stn && p.y < .01) { if (!down[k]) down[k] = p; else skate = Math.max(skate, Math.abs(p.z - down[k].z)); } else down[k] = null; });
  }
  const f = (turns + h.cycle - c0) / 2;
  res.push({ mps, gait: h.gait, f: +f.toFixed(2), skate: +skate.toFixed(3), minY: +minY.toFixed(3), miss: miss.map((m) => +m.toFixed(3)), missSwing: missW.map((m) => +m.toFixed(3)) });
  // advance to the stride's start (right hind down), then n frames across one stride
  for (let i = 0; i < 400 && !(h.cycle < prev); i++) { prev = h.cycle; step(dt0); }
  const row = document.createElement('div'); row.className = 'row';
  row.append(Object.assign(document.createElement('h3'), { textContent: `${mps} m/s  ${h.gait}  ${f.toFixed(2)} strides/s  stride ${(mps / f).toFixed(2)} m  skate ${skate.toFixed(3)} m  lowest sole ${minY.toFixed(3)}` }));
  for (let i = 0; i < n; i++) {
    if (i) { if (poses) for (let k = 0; k < 24; k++) step((+P.get('every') || .4) / 24); else step(1 / (f * n)); }
    const ctr = new THREE.Vector3(0, .98, h.root.position.z + .25);
    const dist = (+P.get("zoom") || 1.3) / Math.tan(THREE.MathUtils.degToRad(4));
    R.camera.position.set(ctr.x + Math.sin(yaw) * Math.cos(pitch) * dist, ctr.y + Math.sin(pitch) * dist, ctr.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    R.camera.near = dist * .5; R.camera.far = dist * 2; R.camera.updateProjectionMatrix();
    R.post.uniforms.cNear.value = R.camera.near; R.post.uniforms.cFar.value = R.camera.far;
    R.camera.lookAt(ctr); R.render(scene);
    const downs = solesOf(h).map((p, k) => (p.y < .03 ? ['L', 'R', 'l', 'r'][k] : '·')).join(''); // upper case fore, lower case hind
    const fig = document.createElement('figure'), c = document.createElement('canvas'); c.className = 'f'; c.width = cw; c.height = ch;
    const cx = c.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(pc, 0, 0, cw, ch);
    fig.append(c, Object.assign(document.createElement('figcaption'), { textContent: `${(i / n).toFixed(2)} ${downs}` }));
    row.append(fig);
  }
  out.append(row);
  scene.remove(h.root); if (rider) scene.remove(rider.root);
}
document.title = 'Steed gaits (done)';
