// Quest glints: a soft ground disc and a crossed light shaft on the spots a followed quest points to, fading in between
// GLINT.far and GLINT.near (online/jobquests.js)
import * as THREE from '../three.module.min.js';

const GLINT = { near: 30, far: 55, disc: .95, shaft: 2.6, hue: '#ffe9a8' };
let discGeo = null, shaftGeo = null;
function buildGeo() {
  if (discGeo) return;
  discGeo = new THREE.CircleGeometry(GLINT.disc, 20), discGeo.rotateX(-Math.PI / 2);
  let t = new THREE.PlaneGeometry(0.34, GLINT.shaft), e = t.clone();
  e.rotateY(Math.PI / 2);
  let a = new Float32Array([...t.attributes.position.array, ...e.attributes.position.array]), o = new Float32Array([...t.attributes.uv.array, ...e.attributes.uv.array]), s = [...t.index.array, ...Array.from(e.index.array, (n) => n + 4)];
  shaftGeo = new THREE.BufferGeometry(), shaftGeo.setAttribute("position", new THREE.BufferAttribute(a, 3)), shaftGeo.setAttribute("uv", new THREE.BufferAttribute(o, 2)), shaftGeo.setIndex(s), shaftGeo.translate(0, GLINT.shaft / 2, 0);
}
const glintMat = (t) => new THREE.MeshBasicMaterial({ color: GLINT.hue, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, ...t });
export class QuestGlints {
  constructor(e) {
    this.g = e, this.items = [], this.root = null;
  }
  set(e) {
    let a = this.g;
    if (!(!e.length && !this.items.length)) {
      for (buildGeo(), this.root || (this.root = new THREE.Group(), this.root.name = "questglints", this.root.userData.fx = true), e.length && this.root.parent !== a.scene && a.scene?.add(this.root); this.items.length < e.length; ) {
        let o = new THREE.Group(), s = new THREE.Mesh(discGeo, glintMat()), n = new THREE.Mesh(shaftGeo, glintMat());
        for (let r of [s, n]) r.userData.fx = true, r.castShadow = r.receiveShadow = false, r.raycast = () => {
        }, r.renderOrder = 6;
        s.position.y = 0.06, o.add(s, n), this.root.add(o), this.items.push({ grp: o, disc: s, shaft: n, x: 0, z: 0, k: 0, ph: this.items.length * 1.7 });
      }
      for (let o = 0; o < this.items.length; o++) {
        let s = this.items[o], n = e[o];
        s.on = !!n, s.grp.visible = !!n, n && (s.x !== n.x || s.z !== n.z) && (s.x = n.x, s.z = n.z, s.grp.position.set(n.x, a.world?.ground?.(n.x, n.z) ?? 0, n.z));
      }
      e.length || this.root.removeFromParent();
    }
  }
  update(e) {
    let a = this.g.player?.pos;
    if (!(!a || !this.root?.parent)) for (let o of this.items) {
      if (!o.on) continue;
      let s = Math.hypot(o.x - a.x, o.z - a.z), n = Math.max(0, Math.min(1, (GLINT.far - s) / (GLINT.far - GLINT.near)));
      if (o.k = n, o.grp.visible = n > 0, !n) continue;
      let r = 0.5 + 0.5 * Math.sin(e * 1.6 + o.ph);
      o.disc.material.opacity = n * (0.16 + 0.1 * r), o.shaft.material.opacity = n * (0.1 + 0.12 * r), o.shaft.scale.set(1, 0.85 + 0.15 * r, 1);
    }
  }
  state() {
    return this.items.filter((e) => e.on).map((e) => ({ x: e.x, z: e.z, k: e.k, visible: e.grp.visible && !!this.root?.parent }));
  }
}
