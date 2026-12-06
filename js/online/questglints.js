// Quest glints (recovered from the v1.121126 bundle): a soft light on the ground over each quest find still lying there (a
// disc and a crossed shaft, additive), fading in from GLINT.far to GLINT.near metres and breathing. jobquests.js feeds it the
// spots every frame (set) and ticks it (update); state() is for the tests.
import * as THREE from '../three.module.min.js';
import { HIDE } from '../hideui.js'; // Roy 05.12: Hide all UI

const GLINT = { near: 30, far: 55, disc: .95, shaft: 2.6, hue: '#ffe9a8' };
let discGeo = null, shaftGeo = null;
function makeGeos() {
  if (discGeo) return;
  discGeo = new THREE.CircleGeometry(GLINT.disc, 20); discGeo.rotateX(-Math.PI / 2);
  const a = new THREE.PlaneGeometry(.34, GLINT.shaft), b = a.clone();
  b.rotateY(Math.PI / 2);
  const pos = new Float32Array([...a.attributes.position.array, ...b.attributes.position.array]), uv = new Float32Array([...a.attributes.uv.array, ...b.attributes.uv.array]), index = [...a.index.array, ...Array.from(b.index.array, (i) => i + 4)];
  shaftGeo = new THREE.BufferGeometry(); shaftGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); shaftGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); shaftGeo.setIndex(index); shaftGeo.translate(0, GLINT.shaft / 2, 0);
}
const glintMat = (o) => new THREE.MeshBasicMaterial({ color: GLINT.hue, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, ...o });

export class QuestGlints {
  constructor(g) { this.g = g; this.items = []; this.root = null; }
  // spots: [{x, z}]
  set(spots) {
    const g = this.g;
    if (!spots.length && !this.items.length) return;
    makeGeos();
    if (!this.root) { this.root = new THREE.Group(); this.root.name = 'questglints'; this.root.userData.fx = true; }
    if (spots.length && this.root.parent !== g.scene) g.scene?.add(this.root);
    while (this.items.length < spots.length) {
      const grp = new THREE.Group(), disc = new THREE.Mesh(discGeo, glintMat()), shaft = new THREE.Mesh(shaftGeo, glintMat());
      for (const m of [disc, shaft]) { m.userData.fx = true; m.castShadow = m.receiveShadow = false; m.raycast = () => {}; m.renderOrder = 6; }
      disc.position.y = .06; grp.add(disc, shaft); this.root.add(grp);
      this.items.push({ grp, disc, shaft, x: 0, z: 0, k: 0, ph: this.items.length * 1.7 });
    }
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], s = spots[i];
      it.on = !!s; it.grp.visible = !!s;
      if (s && (it.x !== s.x || it.z !== s.z)) { it.x = s.x; it.z = s.z; it.grp.position.set(s.x, g.world?.ground?.(s.x, s.z) ?? 0, s.z); }
    }
    if (!spots.length) this.root.removeFromParent();
  }
  update(t) {
    const p = this.g.player?.pos;
    if (!p || !this.root?.parent) return;
    if (HIDE.on) { if (this.root.visible) this.root.visible = false; return; } // (Roy 05.12: Hide all UI, hideui.js)
    if (!this.root.visible) this.root.visible = true;
    for (const it of this.items) {
      if (!it.on) continue;
      const d = Math.hypot(it.x - p.x, it.z - p.z), k = Math.max(0, Math.min(1, (GLINT.far - d) / (GLINT.far - GLINT.near)));
      it.k = k; it.grp.visible = k > 0;
      if (!k) continue;
      const w = .5 + .5 * Math.sin(t * 1.6 + it.ph);
      it.disc.material.opacity = k * (.16 + .1 * w); it.shaft.material.opacity = k * (.1 + .12 * w); it.shaft.scale.set(1, .85 + .15 * w, 1);
    }
  }
  state() { return this.items.filter((it) => it.on).map((it) => ({ x: it.x, z: it.z, k: it.k, visible: it.grp.visible && !!this.root?.parent })); }
}
