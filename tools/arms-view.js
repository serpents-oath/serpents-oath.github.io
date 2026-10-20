// Arms viewer: icon grids for weapons, items and skills + a 3D lineup of V holding every weapon.
// Query: ?sec=icons|items|lineup|all (default all)  &pose=idle|attack|block  &t=0.45 (attack phase)
//        &dist=<camera distance, default game ~29>  &rows=3  &only=<weapon id,...>  &yaw=<radians>
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import * as models from '../js/models.js';
import { WEAPONS, WEAPON_ORDER, ITEMS, SKILLS, GEAR, RARITY, STYLE_NAMES, ELEMENTS, makeWeapon, makeGearModel, iconFor, specialText } from '../js/weapons.js';

const Q = new URLSearchParams(location.search);
const sec = Q.get('sec') || 'all';
const root = document.getElementById('root');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

async function weaponGrid() {
  root.append(el('h2', null, `Weapons (${WEAPON_ORDER.length})`));
  const grid = el('div', 'grid'); root.append(grid);
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    const c = el('div', 'card'); c.style.borderColor = RARITY[w.rarity];
    const img = el('img'); img.src = await iconFor(id); c.append(img);
    const sp = w.specials.map((s) => specialText(s).en).join('<br>');
    c.append(el('div', null,
      `<div class="t">${w.name.en}</div><div class="he">${w.name.he}</div>` +
      `<div class="s">${id}<br>T${w.tier} ${w.rarity} · ${STYLE_NAMES[w.style].en} · L${w.minLevel}<br>` +
      `dmg ${w.dmg} spd ${w.speed} dps ${w.dps}<br>reach ${w.reach} crit ${Math.round(w.crit * 100)}%` +
      (w.element ? ` · <b style="color:${ELEMENTS[w.element].color};text-shadow:0 0 2px #000">${w.element}</b>` : '') + `</div>` +
      (sp ? `<div class="sp">${sp}</div>` : '')));
    grid.append(c);
  }
}
async function itemGrid() {
  root.append(el('h2', null, `Items (${Object.keys(ITEMS).length})`));
  const grid = el('div', 'grid'); root.append(grid);
  for (const it of Object.values(ITEMS)) {
    const c = el('div', 'card');
    const img = el('img'); img.src = await iconFor(it.id); c.append(img);
    c.append(el('div', null, `<div class="t">${it.name.en}</div><div class="he">${it.name.he}</div><div class="s">${it.id} · ${it.kind}</div><div class="sp" style="color:#3a2a1c">${it.desc.en}</div>`));
    grid.append(c);
  }
}
async function skillGrid() {
  root.append(el('h2', null, 'Skills'));
  const grid = el('div', 'grid'); root.append(grid);
  for (const s of Object.values(SKILLS)) {
    const c = el('div', 'card');
    const img = el('img'); img.src = await iconFor(s.id); c.append(img);
    c.append(el('div', null, `<div class="t" style="color:${s.color};text-shadow:0 0 2px #000">${s.name.en}</div><div class="he">${s.name.he}</div><div class="s">${s.id} · mana ${s.mana} · cd ${s.cd}s · unlock L${s.unlock}</div><div class="sp" style="color:#3a2a1c">${s.desc.en}</div>`));
    grid.append(c);
  }
}

function lineup() {
  root.append(el('h2', null, 'V lineup (game camera)'));
  const wrap = el('div', 'lineup'); root.append(wrap);
  const canvas = el('canvas'); wrap.append(canvas);
  const R = createRenderer(canvas, { fixed: [640, 360] });
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e8b98a');
  scene.add(new THREE.HemisphereLight('#ffd9b0', '#6a5a48', 1.0));
  const sun = new THREE.DirectionalLight('#fff0d0', 1.25); sun.position.set(-10, 18, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 }); sun.shadow.bias = -.002;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), models.mat('#c9a978')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  for (let i = 0; i < 40; i++) { const t = models.box(scene, .5 + Math.random(), .02, .5 + Math.random(), '#b8986a', (Math.random() - .5) * 30, .01, (Math.random() - .5) * 20); t.receiveShadow = true; }

  const ids = Q.get('only') ? Q.get('only').split(',') : WEAPON_ORDER;
  const SIDE = !!Q.get('side'); // side=1: side view, one row (camera on her right; use yaw=0&pitch=.1&pose=idle|walk|run)
  const rows = +(Q.get('rows') || (ids.length > 7 ? 3 : 1)), perRow = Math.ceil(ids.length / rows);
  const pose = Q.get('pose') || 'idle', at = +(Q.get('t') || .45);
  const rigs = [];
  const yaw0 = +(Q.get('yaw') || Math.PI / 4);
  ids.forEach((id, i) => {
    const r = models.makeV();
    const row = Math.floor(i / perRow), col = i % perRow;
    // rows run along the screen: right = (cos yaw, 0, -sin yaw), toward camera = (sin yaw, 0, cos yaw)
    const cx = (col - (perRow - 1) / 2) * 2.2, cz = (row - (rows - 1) / 2) * 3.1;
    r.root.position.set(Math.cos(yaw0) * cx + Math.sin(yaw0) * cz, 0, -Math.sin(yaw0) * cx + Math.cos(yaw0) * cz);
    r.root.rotation.y = yaw0 + +(Q.get('face') || -.7);
    if (SIDE) { r.root.position.set((col - (perRow - 1) / 2) * 2.4, 0, 0); r.root.rotation.y = Math.PI / 2; }
    scene.add(r.root);
    const w = WEAPONS[id], wg = makeWeapon(id);
    if (models.equipWeapon) models.equipWeapon(r, wg, w.style);
    else { r.sword?.parent?.remove(r.sword); r.handR.add(wg.right); r.sword = wg.right; if (wg.left) r.handL.add(wg.left); if (r.shield) r.shield.visible = w.style === 'blade'; r.style = w.style; }
    r.root.traverse((o) => { if (o.isMesh && !o.userData.outline) o.castShadow = o.castShadow; });
    rigs.push({ r, w, id, combo: i % 3 });
  });
  const labels = rigs.map(({ w }) => { const l = el('div', 'lbl', w.name.en); wrap.append(l); return l; });
  const yaw = +(Q.get('yaw') || Math.PI / 4), pitch = +(Q.get('pitch') || .98);
  const dist = +(Q.get('dist') || 15.5 / 2 / Math.tan(THREE.MathUtils.degToRad(15)));
  const look = new THREE.Vector3(+(Q.get('lx') || 0), .8, +(Q.get('lz') || 0));
  R.camera.position.copy(look).add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist));
  R.camera.lookAt(look);
  const v = new THREE.Vector3();
  let last = performance.now(), T = 0;
  const stepAll = (dt) => {
    for (const { r, w, combo } of rigs) {
      const st = { moving: false, style: w.style };
      if (pose === 'attack') { st.attackT = Q.get('t') ? at : (T * .8) % 1; st.combo = combo; }
      if (pose === 'block') st.block = true;
      if (pose === 'walk' || pose === 'run') { st.moving = true; st.run = pose === 'run'; st.speed = st.run ? 1.55 : 1; }
      models.animateRig(r, dt, st);
    }
  };
  if (SIDE) for (let i = 0; i < +(Q.get('steps') || 100); i++) { T += 1 / 30; stepAll(1 / 30); } // settle the pose, then hold it still
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!SIDE) { T += dt; stepAll(dt); }
    R.render(scene);
    rigs.forEach(({ r }, i) => {
      v.setFromMatrixPosition(r.root.matrixWorld).project(R.camera);
      labels[i].style.left = ((v.x + 1) / 2 * 1280) + 'px'; labels[i].style.top = ((1 - v.y) / 2 * 720 + 8) + 'px';
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__lineup = { R, scene, rigs };
}

(async () => {
  if (sec === 'all' || sec === 'lineup') lineup();
  if (sec === 'all' || sec === 'icons') await weaponGrid();
  if (sec === 'all' || sec === 'items') { await itemGrid(); await skillGrid(); }
  if (sec === 'sheet') { // compact icon sheet
    for (const ids of [WEAPON_ORDER, Object.keys(ITEMS), [...Object.keys(GEAR), 'shield_round', 'shield_crescent', 'shield_shell'], Object.keys(SKILLS)]) {
      const row = el('div', 'icons-row'); root.append(row);
      for (const id of ids) { const i = el('img'); i.title = id; i.src = await iconFor(id); row.append(i); }
    }
  }
  window.__ready = true;
})();
