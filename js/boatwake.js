// v31 (Roy: "the boat should animate in the sea, not just white squares round it"): the water a rowing boat stirs, painted
// on the sea in the game's pixel art. One mesh of little flat quads (one draw call), each a 16 px painted sprite from a
// small atlas (two foam clots, a ripple ring, a bow-wave curl), laid on the swell (the water's own wave, water.js VS):
//   - the wake: foam shed at the stern that spreads out to both sides as it falls behind, so the boat draws a widening V;
//     a narrower churn straight behind her
//   - the bow wave: a curl of white thrown off both sides of the stem, with the speed
//   - the oars: a ring where each blade bites (and a few drops), a swirling puddle where it leaves the water: the
//     rower's "puddles", left in pairs behind her, one pair a stroke
//   - at rest: a slow ring round the hull as it rises and settles on the swell
// Driven from Vehicles.sail (vehicles.js) for the boat she is in; nothing here is solid or saved.
import * as THREE from './three.module.min.js';

const N = 160, PX = 16, AW = 128, AH = 64; // quads; small sprite size (px); the atlas
// atlas cells [x, y, w, h] (px) by kind: 0, 1 foam clots, 2 ripple ring, 3 bow curl (16 px), 4 the wide ring round a hull at rest (64 px, so its line
// stays as fine as the small ones' over 5 m)
const CELL = [[0, 0, 16, 16], [16, 0, 16, 16], [32, 0, 16, 16], [48, 0, 16, 16], [64, 0, 64, 64]];
const UVS = CELL.map(([x, y, w, h]) => [x / AW, (x + w) / AW, 1 - (y + h) / AH, 1 - y / AH]);
const FOAM = ['#ffffff', '#eef8fb', '#cfeaf2', '#9fd6e4']; // white .. the pale aqua edge of the foam
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const c = cv.getContext('2d'), P = (x, y, col) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // two foam clots: a ragged blob, white at the heart and aqua at its broken edge, with holes and a few loose bubbles
  for (let k = 0; k < 2; k++) {
    const ox = k * PX;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const dx = (x + .5 - 8) / 8, dy = (y + .5 - 8) / 8, a = Math.atan2(dy, dx), rim = .62 + .2 * Math.sin(a * (3 + k) + k * 2) + .1 * Math.sin(a * 7 + 1), d = Math.hypot(dx, dy) / rim;
      if (d < .55 && R() > .1) P(ox + x, y, d < .3 ? FOAM[0] : FOAM[R() < .6 ? 1 : 0]);
      else if (d < .85 && R() > .35) P(ox + x, y, FOAM[R() < .5 ? 2 : 1]);
      else if (d < 1.05 && R() > .7) P(ox + x, y, FOAM[3]);
      else if (d < 1.4 && R() > .93) P(ox + x, y, FOAM[2]);
    }
  }
  // a ripple: a broken ring, two pixels thick, white where it is newest
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const d = Math.hypot(x + .5 - 8, y + .5 - 8), a = Math.atan2(y - 8, x - 8);
    if (d > 5.6 && d < 7.6 && Math.sin(a * 5) > -.55) P(2 * PX + x, y, d < 6.6 ? FOAM[1] : FOAM[2]);
  }
  // the bow curl: a crescent along the sprite's length (u), thick in the middle, tapering to both ends
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const u = (x + .5) / PX, v = (y + .5) / PX, mid = .5 + .22 * Math.sin(Math.PI * u), th = .2 * Math.sin(Math.PI * u) + .03;
    const dv = Math.abs(v - mid);
    if (dv < th) P(3 * PX + x, y, dv < th * .45 ? FOAM[0] : FOAM[1]);
    else if (dv < th + .1 && (x + y) % 2) P(3 * PX + x, y, FOAM[3]);
  }
  // the wide ring: a fine broken line, a hull's breadth and more across
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const d = Math.hypot(x + .5 - 32, y + .5 - 32), a = Math.atan2(y - 32, x - 32);
    if (d > 28.6 && d < 30.4 && Math.sin(a * 9 + 1) > -.5) P(64 + x, y, d < 29.5 ? FOAM[1] : FOAM[2]);
  }
  ATLAS = new THREE.CanvasTexture(cv);
  ATLAS.magFilter = THREE.NearestFilter; ATLAS.minFilter = THREE.NearestFilter; ATLAS.generateMipmaps = false;
  ATLAS.colorSpace = THREE.SRGBColorSpace;
  return ATLAS;
}

const _v = new THREE.Vector3(), _o = new THREE.Vector3();
export class BoatWake {
  constructor(g) {
    this.g = g; this.ps = []; this.mesh = null; this.shedT = 0; this.bowT = 0; this.ringT = 1; this.wet = new Map();
  }
  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 4 * 2), 2).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4 * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint16Array(N * 6); for (let i = 0; i < N; i++) idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6);
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: atlas(), vertexColors: true, transparent: true, depthWrite: false, alphaTest: .02 }));
    m.frustumCulled = false; m.renderOrder = 3; m.name = 'boatWake';
    this.mesh = m;
  }
  // a quad on the water: kind (atlas column), at x, z, moving vx, vz (m/s), size s0 -> s1 (m) over life (s), peak alpha a,
  // turned rot (rad), stretched along its turn by len (the bow curl)
  add(kind, x, z, o) {
    if (this.ps.length >= N) { let oi = 0; for (let i = 1; i < this.ps.length; i++) if (this.ps[i].t / this.ps[i].life > this.ps[oi].t / this.ps[oi].life) oi = i; this.ps.splice(oi, 1); }
    this.ps.push({ kind, x, z, vx: o.vx || 0, vz: o.vz || 0, s0: o.s0 ?? .5, s1: o.s1 ?? 1.5, life: o.life ?? 1.5, a: o.a ?? .8, rot: o.rot ?? Math.random() * Math.PI * 2, len: o.len || 1, t: 0, drag: o.drag ?? 1.4, fadeIn: o.fadeIn ?? .1 });
  }
  // the swell's height at x, z (the water's vertex wave, water.js VS), open water only
  swell(x, z, open) {
    const T = this.g.world.water?.uniforms?.uTime?.value || 0;
    return (Math.sin(x * .21 + T * 1.3) + Math.sin(z * .17 - T * 1.1)) * .045 * open;
  }
  // per frame, for the boat she is in: b (vehicles.js boat), m its model (props.js makeBoat, animated by animateBoat)
  update(dt, b, m) {
    const g = this.g; if (!this.mesh) this.build();
    if (this.mesh.parent !== g.scene) g.scene.add(this.mesh);
    const w = g.world, wl = this.wl = b ? b.pos.y : this.wl ?? 0;
    if (b && m) {
      const spd = b.spd, fx = Math.sin(b.heading), fz = Math.cos(b.heading), rx = fz, rz = -fx, k = Math.min(1, spd / 7);
      // the wake: a pair shed from the stern quarters, spreading out sideways (the V); a churn behind her
      if (spd > .5 && (this.shedT -= dt) <= 0) {
        this.shedT = .07 + .05 * (1 - k);
        m.sternW.getWorldPosition(_v);
        for (const s of [-1, 1]) {
          const out = .45 + spd * .07;
          this.add(Math.random() < .5 ? 0 : 1, _v.x + rx * s * .35 + (Math.random() - .5) * .2, _v.z + rz * s * .35, { vx: rx * s * out - fx * .2, vz: rz * s * out - fz * .2, s0: .45 + .2 * k, s1: 1.5 + .9 * k, life: 1.8 + 1.4 * k, a: .55 + .35 * k, drag: .5 });
        }
        if (Math.random() < .7) this.add(Math.random() < .5 ? 0 : 1, _v.x - fx * .3, _v.z - fz * .3, { s0: .6, s1: .95 + .5 * k, life: 1 + k, a: .5 + .3 * k });
      }
      // the bow wave: curls thrown off both sides of the stem
      if (spd > 1.4 && (this.bowT -= dt) <= 0) {
        this.bowT = .1 - .04 * k;
        m.bow.getWorldPosition(_v);
        for (const s of [-1, 1]) {
          const out = .9 + spd * .12, a = b.heading + s * .55;
          this.add(3, _v.x + rx * s * .3 - fx * .3, _v.z + rz * s * .3 - fz * .3, { vx: rx * s * out, vz: rz * s * out, s0: .35 + .15 * k, s1: .7 + .4 * k, life: .45 + .3 * k, a: .45 + .35 * k, rot: Math.PI / 2 - a, len: 1.5, drag: 2.5 });
        }
        if (spd > 7 && Math.random() < .35 && g.fx) { // a little spray off the stem, fine drops, not squares
          const s = Math.random() < .5 ? -1 : 1;
          g.fx.spawn(_v.set(_v.x + rx * s * .3, wl + .25, _v.z + rz * s * .3), 1, { colors: ['#ffffff', '#dff1f8'], vel: _o.set(rx * s * 2 + fx * spd * .25, 1.6, rz * s * 2 + fz * spd * .25), speed: .5, up: .3, life: .45, gravity: 7, size: .045, spread: .15 });
        }
      }
      // the oars: a bite and a puddle each stroke
      for (const oar of m.oars || []) {
        const S = m.stroke, wet = S && (m.rowK || 0) > .5 ? S.wet : 0, was = this.wet.get(oar) || 0; this.wet.set(oar, wet);
        if ((wet > .5) === (was > .5)) continue;
        oar.updateMatrixWorld(true); oar.localToWorld(_v.copy(oar.userData.blade));
        if (wet > .5) { // the catch
          this.add(2, _v.x, _v.z, { s0: .35, s1: 1.7, life: .9, a: .75, drag: 0 });
          if (g.fx) for (let i = 0; i < 3; i++) g.fx.spawn(_o.set(_v.x, wl + .1, _v.z), 1, { colors: ['#ffffff', '#cfe8f5'], speed: 1.2, up: 1.4, life: .4, gravity: 8, size: .04 + Math.random() * .02, spread: .2 });
        } else { // the release: the swirl left behind
          this.add(Math.random() < .5 ? 0 : 1, _v.x, _v.z, { s0: .55, s1: 1.1, life: 1.7, a: .7, drag: 0, fadeIn: .05 });
          this.add(2, _v.x, _v.z, { s0: .5, s1: 1.4, life: 1.2, a: .4, drag: 0 });
        }
      }
      // at rest on the swell: now and then a slow ring round the hull
      if (spd < .8 && (this.ringT -= dt) <= 0) { this.ringT = 2.2 + Math.random(); this.add(4, b.pos.x, b.pos.z, { s0: 2.8, s1: 5, life: 2.6, a: .35, drag: 0, rot: Math.PI / 2 - b.heading, len: 1.5 }); } // (long like the hull)
    }
    // integrate and draw
    const G = this.mesh.geometry, P = G.attributes.position.array, U = G.attributes.uv.array, C = G.attributes.color.array;
    const open = b ? Math.min(1, Math.max(0, (w.depthAt(b.pos.x, b.pos.z) - 1) / 4)) : 0;
    let n = 0;
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i]; p.t += dt;
      if (p.t >= p.life) { this.ps.splice(i, 1); continue; }
      const q = p.t / p.life, e = 1 - (1 - q) * (1 - q), dr = Math.exp(-p.drag * dt);
      p.x += p.vx * dt; p.z += p.vz * dt; p.vx *= dr; p.vz *= dr;
      const s = (p.s0 + (p.s1 - p.s0) * e) / 2, al = p.a * Math.min(1, p.t / p.fadeIn) * (1 - q) ** 1.3;
      const c = Math.cos(p.rot), sn = Math.sin(p.rot), hx = s * p.len, hz = s, y = wl + .05 + this.swell(p.x, p.z, open);
      // stepped fade, as the game's pixel effects fade (pxfx.js): four tones
      const a4 = Math.ceil(al * 4) / 4;
      const o = n * 12, ou = n * 8, oc = n * 16;
      for (let v = 0; v < 4; v++) {
        const lx = (v & 1 ? 1 : -1) * hx, lz = (v & 2 ? 1 : -1) * hz;
        P[o + v * 3] = p.x + lx * c + lz * sn; P[o + v * 3 + 1] = y; P[o + v * 3 + 2] = p.z - lx * sn + lz * c;
        const uv = UVS[p.kind]; U[ou + v * 2] = v & 1 ? uv[1] : uv[0]; U[ou + v * 2 + 1] = v & 2 ? uv[3] : uv[2];
        C[oc + v * 4] = 1; C[oc + v * 4 + 1] = 1; C[oc + v * 4 + 2] = 1; C[oc + v * 4 + 3] = a4;
      }
      n++;
    }
    G.setDrawRange(0, n * 6);
    G.attributes.position.needsUpdate = G.attributes.uv.needsUpdate = G.attributes.color.needsUpdate = true;
    this.mesh.visible = n > 0;
  }
  clear() { this.ps.length = 0; this.wet.clear(); if (this.mesh) { this.mesh.geometry.setDrawRange(0, 0); this.mesh.visible = false; } }
}
