// Foes lineup (round 33, FOES): one framed render per monster, for before/after sheets.
// ?set=base,horde1,horde2,horde3,under,isle,giants,sea,cast  (or ids)  &mode=fit|game  &pose=idle|walk|windup|attack
// &cw=150&ch=150&px=2&pitch=.5&yaw=.6  (game: &ppm=pixels per metre at the game camera)
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as M from '../js/models.js';

const P = new URLSearchParams(location.search);
const R0 = {}; // id -> { make, animate }
const add = (id, make, animate) => { if (make) R0[id] = { make, animate }; };
const tryImp = async (p) => { try { return await import(p); } catch (e) { console.warn('import', p, e); return {}; } };
const B = await tryImp('../js/bestiary.js'), H = await tryImp('../js/horde.js'), U = await tryImp('../js/underfoes.js'), I = await tryImp('../js/isle_foes.js');
const BO = await tryImp('../js/boss.js'), RO = await tryImp('../js/roamers.js'), S = await tryImp('../js/sea.js'), C = await tryImp('../js/cast.js');
const base = ['wolf', 'boar', 'harpy', 'skeleton', 'satyr', 'cyclops', 'crab', 'serpent', 'scorpion', 'stoneSoldier', 'centaur'];
for (const id of base) add(id, B.MONSTERS?.[id]?.make, B.MONSTERS?.[id]?.animate);
add('heifer', B.makeHeifer, B.MONSTERS?.heifer?.animate || B.animateBiped);
add('hound', M.makeHound, M.animateRig); add('shade', M.makeShade, M.animateRig);
add('mimic', M.makeStoneGuardA, M.animateStoneGuard);
const hordeIds = Object.keys(H.HORDE || {});
for (const id of hordeIds) add(id, H.HORDE[id].make, H.HORDE[id].animate);
const underIds = Object.keys(U.UNDERFOES || {});
for (const id of underIds) add(id, U.UNDERFOES[id].make, U.UNDERFOES[id].animate);
add('kampe', BO.makeKampe, BO.animateKampe);
for (const [id, F] of Object.entries(I.FOES || {})) add(id, F.make, F.animate || M.animateRig);
add('echo', I.makeEcho, I.animateEcho); add('helmsman', I.makeHelmsman, M.animateRig);
add('mormo', RO.makeMormo, M.animateRig);
add('shark', S.makeShark); add('whale', S.makeWhale); add('dolphin', S.makeDolphin);
for (const k of ['cerberus', 'minotaur', 'typhon', 'scylla', 'charybdis']) add(k, C.CAST?.[k], M.animateRig);
const seaH = hordeIds.filter((id) => ['triton', 'scyllaPup', 'polypus', 'karkinos', 'telchine', 'hippocamp', 'seaNettle', 'cetusWhelp'].includes(id));
const h = hordeIds.filter((id) => !seaH.includes(id)), n3 = Math.ceil(h.length / 3);
const SETS = { base: base.concat(['heifer', 'hound', 'shade', 'mimic']), horde1: h.slice(0, n3), horde2: h.slice(n3, 2 * n3), horde3: h.slice(2 * n3),
  under: underIds.concat(['kampe', 'mormo']), isle: Object.keys(I.FOES || {}).concat(['echo', 'helmsman']), sea: ['shark', 'whale', 'dolphin'].concat(seaH), cast: ['cerberus', 'minotaur', 'typhon', 'scylla', 'charybdis'] };
const list = (P.get('set') || 'base').split(',').flatMap((s) => SETS[s] || [s]);
const mode = P.get('mode') || 'fit', cw = +(P.get('cw') || 150), ch = +(P.get('ch') || 150), px = +(P.get('px') || 2);
const pitch = +(P.get('pitch') || (mode === 'game' ? .98 : .45)), yaw = +(P.get('yaw') || Math.PI / 4), ppm = +(P.get('ppm') || 20), pose = P.get('pose') || 'idle';

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#ffe6c4', '#6a5a48', 1.05));
const sun = new THREE.DirectionalLight('#fff0d0', 1.35); sun.position.set(-4, 8, 6); scene.add(sun);
const pc = document.getElementById('pc');
const fov = 20, R = createRenderer(pc, { fixed: [Math.round(cw / px), Math.round(ch / px)], alpha: true, shadows: false, fov });
const grid = document.getElementById('grid');
const box3 = new THREE.Box3(), ctr = new THREE.Vector3(), sz = new THREE.Vector3();
function stAt(f, fps) {
  const t = f / fps, st = { moving: pose === 'walk' || pose === 'run', speed: pose === 'run' ? 1 : .6, windup: -1, attackT: -1, flinch: 0, stagger: 0, fly: false };
  if (pose === 'windup' && t > .5) st.windup = Math.max(0, .6 - (t - .5));
  if (pose === 'attack') { if (t > .5 && t < 1.1) st.windup = .6 - (t - .5); if (t >= 1.1) st.attackT = Math.min(1, (t - 1.1) / .28); }
  return st;
}
const nF = { idle: 50, walk: 50, run: 50, windup: 60, attack: Math.round((1.1 + .28 * .45) * 60) }[pose] || 50;
for (const name of list) {
  const E = R0[name]; if (!E) { console.warn('unknown', name); continue; }
  let rig; try { rig = E.make(); } catch (e) { console.error(name, e); continue; }
  if (!rig?.root) continue;
  scene.add(rig.root);
  try { for (let f = 0; f < nF; f++) E.animate?.(rig, 1 / 60, stAt(f, 60)); } catch (e) { console.warn('anim', name, e); }
  rig.root.updateMatrixWorld(true);
  box3.makeEmpty(); rig.root.traverse((o) => { if (o.isMesh && o.visible && !o.userData.outline && !o.userData.fx && !o.isSprite) box3.expandByObject(o); });
  box3.getCenter(ctr); box3.getSize(sz);
  let dist;
  if (mode === 'game') { dist = (ch / px) / ppm / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)); ctr.y = Math.max(ctr.y, sz.y * .45); }
  else { const hh = Math.max(sz.y * (.6 + .4 * Math.cos(pitch)) + Math.max(sz.x, sz.z) * Math.sin(pitch) * .7, Math.max(sz.x, sz.z) * .8 * ch / cw) * 1.08; dist = hh / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)); }
  R.camera.position.set(ctr.x + Math.sin(yaw) * Math.cos(pitch) * dist, ctr.y + Math.sin(pitch) * dist, ctr.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  R.camera.far = dist * 3; R.camera.near = dist * .2; R.camera.updateProjectionMatrix();
  R.post.uniforms.cNear.value = R.camera.near; R.post.uniforms.cFar.value = R.camera.far;
  R.camera.lookAt(ctr);
  R.render(scene);
  scene.remove(rig.root);
  const fig = document.createElement('figure'), c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const cx = c.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(pc, 0, 0, cw, ch);
  let tris = 0, draws = 0; rig.root.traverse((o) => { if (o.isMesh && o.visible) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; draws++; } });
  (window.__tris ||= {})[name] = [Math.round(tris), draws];
  fig.append(c, Object.assign(document.createElement('figcaption'), { textContent: P.get('tris') ? `${name} ${Math.round(tris / 100) / 10}k/${draws}` : name, style: `width:${cw}px` }));
  grid.append(fig);
}
window.done = true;
// ?audit=1: the flat (untextured) parts left on each rig, by colour
if (P.get('audit')) {
  const out = {};
  for (const name of list) {
    const E = R0[name]; if (!E) continue; let rig; try { rig = E.make(); } catch (e) { continue; }
    const cols = {}; rig.root.traverse((o) => { const m = o.material; if (o.isMesh && !o.userData.outline && !o.userData.fx && m && !Array.isArray(m) && !m.map && !m.isMeshBasicMaterial && !m.transparent) { const k = '#' + m.color.getHexString(); cols[k] = (cols[k] || 0) + 1; } });
    out[name] = cols;
  }
  window.__audit = out;
}
