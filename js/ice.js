// Ice on the high snowfields (Roy, round 20): glazed sheets where the snow lies on flat ground, and a few frozen
// hollows. Each sheet is its own glossy mesh laid over the ground, built near her and dropped far away; the sheets are
// placed from the terrain alone (one chance per 56 m cell), so they lie in the same places every game.
// iceAt(x, z) -> 0..1. Without ice boots (GEAR ice_boots, bonus.ice) V slides on them (entities.js).
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';

const CELL = 56, CHANCE = .42, BUILD_R = 190, DROP_R = 240;
const QS = new URLSearchParams(location.search), DBG = QS.get('ice'); // ?ice=1: a sheet in every snowy cell
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// the snow caps of chunks.js (groundColor): high flats of the great mountains, and the snow biome above 112
const snowAt = (x, z, h) => (h > 112 ? 1 : smooth(60, 72, h + T.perlin(x / 37, z / 37) * 12));
const slopeAt = (x, z) => Math.hypot(T.heightAt(x + 3, z) - T.heightAt(x - 3, z), T.heightAt(x, z + 3) - T.heightAt(x, z - 3)) / 6;

// a sheet's edge: a lumpy round, wider one way than the other
const rad = (p, a) => p.R * (1 + p.k1 * Math.sin(2 * a + p.a1) + p.k2 * Math.sin(3 * a + p.a2) + p.k3 * Math.sin(5 * a + p.a3));
const cache = new Map();
function sheetIn(i, j) {
  const key = i * 4096 + j;
  if (cache.has(key)) return cache.get(key);
  let s = null;
  const R = T.mulberry((i * 73856093) ^ (j * 19349663) ^ 0x1ce5eed);
  if (R() < (DBG ? 1 : CHANCE)) {
    const x = (i + .2 + R() * .6) * CELL, z = (j + .2 + R() * .6) * CELL, h = T.heightAt(x, z);
    if (h > 56 && snowAt(x, z, h) > .85 && slopeAt(x, z) < .2 && T.roadAt(x, z) > 9 && T.inWorld(x, z)) {
      s = { x, z, h, R: 5 + R() * 8, k1: .1 + R() * .14, k2: .05 + R() * .08, k3: .03 + R() * .05, a1: R() * 6.28, a2: R() * 6.28, a3: R() * 6.28, mesh: null };
      s.maxR = s.R * (1 + s.k1 + s.k2 + s.k3) + 1;
      // the whole sheet on snow and on the flat, close to its middle's height (no ice down a slope or over a crag)
      for (let k = 0; k < 10 && s; k++) {
        const a = k / 10 * Math.PI * 2, r = rad(s, a), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, ph = T.heightAt(px, pz);
        if (snowAt(px, pz, ph) < .6 || slopeAt(px, pz) > .3 || Math.abs(ph - h) > s.R * .22 || T.roadAt(px, pz) < 6) s = null;
      }
      if (s) for (const p of T.placeList) if (Math.hypot(x - p.x, z - p.z) < (p.r || 40) + 30) { s = null; break; }
    }
  }
  cache.set(key, s);
  return s;
}

// ------------------------------------------------------------------ the look: pale blue glaze, white cracks and
// trapped bubbles, frost round the rim, a sky reflected in it
let MAT = null;
function iceMaterial() {
  if (MAT) return MAT;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), R = T.mulberry(9091);
  x.fillStyle = '#8fbcd8'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 140; i++) { // cloudy depth in the glaze, wrapped so the tile repeats without seams
    const px = R() * S, py = R() * S, r = 8 + R() * 30, col = R() < .55 ? 'rgba(92,140,178,.22)' : 'rgba(214,236,250,.2)';
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.fillStyle = col; x.beginPath(); x.ellipse(px + ox, py + oy, r, r * (.4 + R() * .5), R() * 3, 0, 7); x.fill(); }
  }
  const crack = (w, col, n) => { // a branching crack, a random walk drawn as a line
    x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      let px = R() * S, py = R() * S, a = R() * 6.28; x.beginPath(); x.moveTo(px, py);
      for (let s = 0, L = 6 + R() * 10; s < L; s++) { a += (R() - .5) * 1.1; px += Math.cos(a) * 9; py += Math.sin(a) * 9; x.lineTo(px, py); }
      x.stroke();
    }
  };
  crack(2, 'rgba(70,112,148,.55)', 10); crack(1.3, 'rgba(255,255,255,.9)', 16); crack(.8, 'rgba(240,250,255,.7)', 24);
  for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(R() * S, R() * S, .6 + R() * 1.6, 0, 7); x.fill(); } // bubbles
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  // a little sky to reflect: blue overhead, bright at the horizon, the snow below
  const e = document.createElement('canvas'); e.width = 64; e.height = 32;
  const ex = e.getContext('2d'), gr = ex.createLinearGradient(0, 0, 0, 32);
  gr.addColorStop(0, '#7fb2dc'); gr.addColorStop(.46, '#e8f3fb'); gr.addColorStop(.5, '#ffffff'); gr.addColorStop(.56, '#dfe9f0'); gr.addColorStop(1, '#c8d6e0');
  ex.fillStyle = gr; ex.fillRect(0, 0, 64, 32);
  const env = new THREE.CanvasTexture(e); env.mapping = THREE.EquirectangularReflectionMapping;
  MAT = new THREE.MeshStandardMaterial({ map: tex, envMap: env, envMapIntensity: .55, roughness: .12, metalness: .1, vertexColors: true, transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  return MAT;
}
// the rings of a sheet (fractions of its edge) and the colour / opacity of each: clear glaze inside, frosted white at
// the rim, fading into the snow
const RINGS = [0, .22, .42, .6, .74, .85, .93, 1], NS = 40;
const RING_C = [[.82, .9, 1, .96], [.82, .9, 1, .96], [.84, .91, 1, .96], [.87, .93, 1, .95], [.92, .96, 1, .93], [1, 1, 1, .85], [1.25, 1.25, 1.25, .6], [1.3, 1.3, 1.3, 0]];
function buildSheet(s, world) {
  const nv = 1 + (RINGS.length - 1) * NS, pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), idx = [];
  const put = (k, px, pz, ring) => {
    pos[k * 3] = px - s.x; pos[k * 3 + 1] = world.ground(px, pz) + (ring < RINGS.length - 1 ? .07 : .04) - s.h; pos[k * 3 + 2] = pz - s.z;
    col.set(RING_C[ring], k * 4); uv[k * 2] = px / 7; uv[k * 2 + 1] = pz / 7;
  };
  put(0, s.x, s.z, 0);
  for (let r = 1; r < RINGS.length; r++) for (let k = 0; k < NS; k++) {
    const a = k / NS * Math.PI * 2, d = rad(s, a) * RINGS[r];
    put(1 + (r - 1) * NS + k, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, r);
  }
  for (let k = 0; k < NS; k++) idx.push(0, 1 + k, 1 + (k + 1) % NS);
  for (let r = 1; r < RINGS.length - 1; r++) for (let k = 0; k < NS; k++) {
    const a = 1 + (r - 1) * NS + k, b = 1 + (r - 1) * NS + (k + 1) % NS, c = a + NS, d = b + NS;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, iceMaterial()); m.position.set(s.x, s.h, s.z); m.receiveShadow = true; m.renderOrder = 1; m.name = 'ice';
  return m;
}

export class Ice {
  constructor(scene, world) { this.scene = scene; this.world = world; this.live = new Set(); this.acc = 1; this.root = new THREE.Group(); this.root.name = 'ice'; scene.add(this.root); }
  // 1 on the glaze, falling to 0 over the last metre of the rim
  at(x, z) {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL); let best = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const s = sheetIn(i, j); if (!s) continue;
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d > s.maxR) continue;
      best = Math.max(best, clamp((rad(s, Math.atan2(dx, dz)) - d) / 1.1 + .15, 0, 1));
    }
    return best;
  }
  // the sheets near a point (for the tests and the map)
  near(x, z, r) {
    const out = [], n = Math.ceil(r / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const s = sheetIn(i, j); if (s && Math.hypot(s.x - x, s.z - z) < r) out.push(s); }
    return out;
  }
  update(dt, focus, on = true) {
    this.root.visible = on;
    if ((this.acc += dt) < .5 || !on) return;
    this.acc = 0;
    for (const s of this.live) if (Math.hypot(s.x - focus.x, s.z - focus.z) > DROP_R) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); s.mesh = null; this.live.delete(s); }
    // quick reject: nothing to build below the snow line
    if (T.heightAt(focus.x, focus.z) < 20 && !this.live.size) return;
    let built = 0;
    for (const s of this.near(focus.x, focus.z, BUILD_R)) {
      if (s.mesh || built > 2) continue;
      s.mesh = buildSheet(s, this.world); this.root.add(s.mesh); this.live.add(s); built++;
    }
  }
  clear() { for (const s of this.live) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); s.mesh = null; } this.live.clear(); }
}
