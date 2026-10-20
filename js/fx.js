import * as THREE from './three.module.min.js';
import { liveV, edgeAt } from './models.js';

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

// the trail's band: (round 23) as deep as the old ring's, along the line of the blade from its edge back toward the hand
const TRAIL_MAX = 64, TRAIL_SUB = 3, _tc = new THREE.Vector3(), _tu = new THREE.Vector3(), _tb = new THREE.Vector3();
const cr = (p0, p1, p2, p3, t, out) => { const t2 = t * t, t3 = t2 * t; return out.set(0, 0, 0).addScaledVector(p0, -.5 * t3 + t2 - .5 * t).addScaledVector(p1, 1.5 * t3 - 2.5 * t2 + 1).addScaledVector(p2, -1.5 * t3 + 2 * t2 + .5 * t).addScaledVector(p3, .5 * t3 - .5 * t2); };
function trailDraw(e, k) {
  if (k < .45 && e.rig._edgeH?.length) { // still following the blade (the old ring's sweep)
    for (const h of e.rig._edgeH) if (h.t > e.last) { e.last = h.t; const B = e.side === 'R' ? h.B : h.BL, A = e.side === 'R' ? h.A : h.AL; if (B) e.pts.push({ B: B.clone(), A: A.clone() }); }
  }
  const P = e.pts, n = P.length; if (n < 2) return;
  const fade = k < .45 ? 1 : 1 - (k - .45) / .55, s = e.scale * (.92 + k * .15);
  const [wide, edge] = e.parts, W = wide.geometry.attributes.position, E = edge.geometry.attributes.position;
  let v = 0;
  const put = (B, A) => {
    if (v >= TRAIL_MAX) return;
    _tu.subVectors(B, A).normalize();
    W.setXYZ(v * 2, ...(_tb.copy(B).addScaledVector(_tu, -1.0 * s)).toArray()); W.setXYZ(v * 2 + 1, B.x, B.y, B.z); // the glow: 1 m deep (the ring's .5 to 1.5)
    E.setXYZ(v * 2, ...(_tb.copy(B).addScaledVector(_tu, -.14 * s)).toArray()); E.setXYZ(v * 2 + 1, ...(_tb.copy(B).addScaledVector(_tu, .1 * s)).toArray()); // the edge: 1.36 to 1.6
    v++;
  };
  const step = Math.max(1, Math.ceil((n - 1) * TRAIL_SUB / (TRAIL_MAX - 1)));
  for (let i = 0; i < n - 1; i += step) { // a smooth curve through the sampled frames
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[Math.min(n - 1, i + step)], p3 = P[Math.min(n - 1, i + 2 * step)];
    for (let j = 0; j < TRAIL_SUB; j++) { const t = j / TRAIL_SUB; put(cr(p0.B, p1.B, p2.B, p3.B, t, new THREE.Vector3()), cr(p0.A, p1.A, p2.A, p3.A, t, _tc)); }
  }
  put(P[n - 1].B, P[n - 1].A);
  W.needsUpdate = E.needsUpdate = true;
  for (const m of e.parts) { m.geometry.setDrawRange(0, Math.max(0, v - 1) * 6); m.material.opacity = (m === edge ? .95 : .45) * fade; }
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
    if (this.trail(pos, combo)) return; // round 23: on the weapon itself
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
  // Round 23 (Roy: "the weapons' effect is still not right. It must be exactly the size it is now, that's great, but always
  // where the sharp part of the weapon is"). The swing's effect is the same band as the ring was (the wide glow 1 m deep, the
  // bright edge .24 m, the same colours, opacity and .2 s), but laid along the path the weapon's sharp part really takes:
  // its outer edge runs on the blade's tip (or the axe's bit, the spearhead), 1 m of glow inside it along the line of the
  // blade, back toward the hand. The weapon is followed every frame: the trail starts with the last .1 s of the swing,
  // grows with the blade for .09 s (the ring's sweep), then fades. V's rig is found by where the swing is (models.js liveV);
  // a second ring for the same swing (a spin's three, a charged strike's echo) adds nothing; no weapon, the old ring.
  trail(pos, combo) {
    let rig = null, bd = 2.5;
    for (const r of liveV()) { const q = r.root.position, d = Math.hypot(q.x - pos.x, q.z - pos.z); if (d < bd && r._edgeH?.length > 1) { bd = d; rig = r; } }
    if (!rig) return false;
    if (this.live.some((e) => e.kind === 'trail' && e.rig === rig && e.t < .06)) return true;
    const H = rig._edgeH, now = H[H.length - 1].t;
    let side = 'R';
    if (rig.weaponL && H.length > 2) { const sp = (k) => { const a = H[H.length - 1][k], b = H[Math.max(0, H.length - 4)][k]; return a.distanceToSquared(b); }; if (sp('BL') > sp('B')) side = 'L'; } // the blade that is moving
    const pts = H.filter((h, i) => (now - h.t <= .1 || i >= H.length - 2) && (side === 'R' || h.BL)).map((h) => side === 'R' ? { B: h.B.clone(), A: h.A.clone() } : { B: h.BL.clone(), A: h.AL.clone() });
    const grp = new THREE.Group(), mk = (color, op) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
      const idx = []; for (let i = 0; i < TRAIL_MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx); g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; grp.add(m); return m;
    };
    const wide = mk(combo === 2 ? '#bff8ff' : '#7ff0e2', .45), edge = mk('#ffffff', .95);
    this.scene.add(grp);
    this.live.push({ kind: 'trail', rig, side, grp, parts: [wide, edge], pts, last: now, t: 0, life: .2, scale: combo === 2 ? 1.15 : 1 });
    return true;
  }
  // every frame: where each V's weapon edges are (the last .15 s), for a trail to start from and follow
  track() {
    const t = this.clock; // game time (update's dt): a slowed or stalled frame keeps the same swing in the history
    for (const r of liveV()) {
      const H = (r._edgeH ||= []);
      while (H.length > 3 && t - H[0].t > .15) H.shift(); // the last .15 s, and never fewer than three frames (a slow machine still gets a curve)
      r.root.updateMatrixWorld(true);
      const h = { t, B: new THREE.Vector3(), A: new THREE.Vector3(), BL: null, AL: null };
      if (!edgeAt(r, 'R', h.B, h.A)) { H.length = 0; continue; }
      if (r.weaponL) { h.BL = new THREE.Vector3(); h.AL = new THREE.Vector3(); if (!edgeAt(r, 'L', h.BL, h.AL)) h.BL = h.AL = null; }
      H.push(h);
    }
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
    this.clock = (this.clock || 0) + dt; this.track();
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i]; e.t += dt; const k = e.t / e.life;
      if (k >= 1) {
        if (e.kind === 'slash' || e.kind === 'trail') { this.scene.remove(e.grp); for (const p of e.parts) { p.geometry.dispose(); p.material.dispose(); } }
        else { this.scene.remove(e.s); e.s.material.dispose(); if (e.s.geometry && e.kind === 'ring') e.s.geometry.dispose(); }
        this.live.splice(i, 1); continue;
      }
      if (e.kind === 'trail') { trailDraw(e, k); continue; }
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
