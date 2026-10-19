import * as THREE from './three.module.min.js';

// Sword trails and hit splashes. Short-lived meshes, pooled by kind.
function starTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d');
  const star = (r1, r2, col) => {
    x.fillStyle = col; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? r2 : r1; x.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); }
    x.closePath(); x.fill();
  };
  star(15, 4, '#ffffff'); star(9, 3, '#fff3b0');
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

export class CombatFx {
  constructor(scene) {
    this.scene = scene; this.live = [];
    const arc = 2.6, start = -Math.PI / 2 - arc / 2;
    this.wide = new THREE.RingGeometry(.5, 1.5, 16, 1, start, arc);
    this.edge = new THREE.RingGeometry(1.36, 1.6, 16, 1, start, arc);
    this.star = starTexture();
  }
  slash(pos, facing, combo, span = 1.5) { // span: how far the arc must reach (the blade's tip), the ring is 1.5 m as drawn
    const grp = new THREE.Group(); grp.rotation.order = 'YXZ';
    grp.position.set(pos.x, pos.y + (combo === 2 ? 1.05 : .95), pos.z); grp.rotation.y = facing; // at her own height: it used to sit at sea level, metres off the blade on any hill
    const tilt = new THREE.Group(); grp.add(tilt);
    tilt.rotation.z = combo === 2 ? Math.PI / 2 : combo === 0 ? .22 : -.22;
    tilt.scale.x = combo === 1 ? 1 : -1; // sweep follows the blade
    const mk = (geo, color, op) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.rotation.x = -Math.PI / 2; m.geometry.setDrawRange(0, 0); tilt.add(m); return m;
    };
    // own geometry copies so draw ranges don't interfere between swings
    const wide = mk(this.wide.clone(), combo === 2 ? '#bff8ff' : '#7ff0e2', .45);
    const edge = mk(this.edge.clone(), '#ffffff', .95);
    this.scene.add(grp);
    this.live.push({ kind: 'slash', grp, parts: [wide, edge], t: 0, life: .2, scale: combo === 2 ? 1.15 : 1 }); // round 22 (Roy): back to the size it was drawn at, the reach of her arm and blade; round 20 grew it out to the hit reach (x1.7 to x2.6), a ring metres off the weapon
  }
  impact(pos, colors, heavy) {
    const mat = new THREE.SpriteMaterial({ map: this.star, transparent: true, depthTest: false, fog: false, color: '#ffffff' });
    mat.rotation = Math.random() * Math.PI;
    const s = new THREE.Sprite(mat); s.position.copy(pos); s.renderOrder = 10; this.scene.add(s);
    this.live.push({ kind: 'spark', s, t: 0, life: heavy ? .16 : .12, size: heavy ? 1.9 : 1.3 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 16), new THREE.MeshBasicMaterial({ color: colors[1] || '#ffffff', transparent: true, depthTest: false, fog: false }));
    ring.position.copy(pos); ring.renderOrder = 9; this.scene.add(ring);
    this.live.push({ kind: 'ring', s: ring, t: 0, life: .2, size: heavy ? 3 : 2.2 });
  }
  update(dt, camera) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i]; e.t += dt; const k = e.t / e.life;
      if (k >= 1) {
        if (e.kind === 'slash') { this.scene.remove(e.grp); for (const p of e.parts) { p.geometry.dispose(); p.material.dispose(); } }
        else { this.scene.remove(e.s); e.s.material.dispose(); if (e.s.geometry && e.kind === 'ring') e.s.geometry.dispose(); }
        this.live.splice(i, 1); continue;
      }
      if (e.kind === 'slash') {
        const sweep = Math.min(1, k / .45), segs = Math.ceil(16 * sweep);
        const fade = k < .45 ? 1 : 1 - (k - .45) / .55;
        for (const p of e.parts) { p.geometry.setDrawRange(0, segs * 6); p.material.opacity = (p === e.parts[1] ? .95 : .45) * fade; }
        e.grp.scale.setScalar(e.scale * (.92 + k * .15));
      } else if (e.kind === 'spark') {
        const sc = e.size * (k < .35 ? k / .35 : 1 - (k - .35) * .5); e.s.scale.set(sc, sc, 1); e.s.material.opacity = 1 - Math.max(0, k - .5) * 2;
      } else {
        e.s.quaternion.copy(camera.quaternion); e.s.scale.setScalar(.6 + k * e.size); e.s.material.opacity = 1 - k;
      }
    }
  }
  clear() { for (const e of this.live) this.scene.remove(e.grp || e.s); this.live = []; }
}
