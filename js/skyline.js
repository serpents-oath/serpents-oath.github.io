// The skyline (round 33, LANDSCAPE): the real islands and mountains on the horizon, in layers of haze.
// The haze lets V see about a hundred metres, and the world's mesh ends a few hundred metres out, so from a beach or a
// cliff (the talk shots, the cutscenes, any low camera) the sea ran out to an empty horizon, and inland the hills just
// faded away. Now the land beyond the streamed world shows there as silhouettes, measured from the real terrain
// (terrain.js heightAt), not drawn by hand: for each of BEAR bearings round V the highest angle the land rises to is found
// in a near band (NEAR_A..NEAR_B m) and a far band (to FAR_B m), and each band is drawn as a strip on a ring just inside
// the end of the haze, its foot on the haze line, its crest that land's true height over its distance (a little
// exaggerated, as painters do), so Naxos looks like Naxos from Paros and Olympus stands over Thessaly. The near band
// is a darker haze, the far band paler, both mixed from the fog's own colour, so dusk and night and rain carry them
// along. The survey runs a few milliseconds a frame, again whenever she has moved RESURVEY m; the ring follows the
// camera like a sky. One mesh, 960 triangles. Hidden in the realms.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';

const BEAR = 240, NEAR_A = 340, NEAR_B = 1100, FAR_B = 3400, EXAG_N = 1, EXAG_F = 2.6, CAP_N = .2, CAP_F = .12, RESURVEY = 140;
const DIST = []; for (let d = NEAR_A; d < FAR_B; d *= 1.055) DIST.push(d);

const VS = `attribute vec3 aS; uniform float uE; uniform float uR; uniform float uF; varying float vL; varying float vT;
void main(){
  // aS = (bearing, crest height (rad), layer); position.y: 0 foot, 1 crest
  float r = uR - aS.z * 2.5, top = position.y;
  float y = -uE * r / uF + (top > .5 ? aS.y * r : 0.);          // standing on the line where the sea is lost in the haze
  vec3 p = vec3(sin(aS.x) * r, y, cos(aS.x) * r);
  vL = aS.z; vT = top * aS.y * r;                              // metres over the foot, on the ring
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const FS = `uniform vec3 uFog; varying float vL; varying float vT;
void main(){
  // near band (vL = 1) a deeper haze than the far one; both from the fog's colour, cooler and a touch violet
  vec3 deep = uFog * vec3(.66, .7, .82);
  float k = (vL > .5 ? .5 : .27) * smoothstep(0., 2.2, vT); // (a little mist right at the foot)
  vec3 c = mix(uFog, deep, k);
  gl_FragColor = vec4(c, 1.);
}`;

export class Skyline {
  constructor(scene) {
    this.scene = scene;
    const n = BEAR + 1, pos = new Float32Array(n * 2 * 2 * 3), aS = new Float32Array(n * 2 * 2 * 3), idx = [];
    // two layers (far 0, near 1), each a strip of BEAR + 1 columns, foot and crest
    for (let L = 0; L < 2; L++) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
      const v = (L * n + i) * 2 + k; pos[v * 3 + 1] = k; aS[v * 3] = i / BEAR * Math.PI * 2; aS[v * 3 + 2] = L;
    }
    for (let L = 0; L < 2; L++) for (let i = 0; i < BEAR; i++) { const a = (L * n + i) * 2, b = a + 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.aS = new THREE.BufferAttribute(aS, 3); g.setAttribute('aS', this.aS); g.setIndex(idx);
    this.u = { uE: { value: 30 }, uR: { value: 255 }, uF: { value: 120 }, uFog: { value: new THREE.Color('#9cc8e0') } };
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -3; this.mesh.visible = false; this.mesh.userData.skyline = true;
    scene.add(this.mesh);
    this.at = null; this.job = null; this.n = n;
  }
  // survey from (x, z): the crest angle of each band at each bearing, a few bearings a frame
  survey(budgetMs) {
    const J = this.job, t0 = performance.now();
    while (J.i < BEAR && performance.now() - t0 < budgetMs) {
      const a = J.i / BEAR * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
      let near = 0, far = 0;
      for (const d of DIST) {
        const x = J.x + sx * d, z = J.z + sz * d; if (Math.abs(x) > T.HALF || Math.abs(z) > T.HALF) break;
        const h = T.heightAt(x, z); if (h <= .4) continue;
        // (a low shore still shows as a sliver of land)
        if (h <= J.g + .4) continue;
        if (d < NEAR_B) near = Math.max(near, (h - J.g) / d * EXAG_N + .004); else far = Math.max(far, (h - J.g) / d * EXAG_F + .003);
      }
      near /= 1 + near / CAP_N; far /= 1 + far / CAP_F; // (a giant close by is held to a few degrees: it reads as a mountain, not a wall)
      J.near[J.i] = near; J.far[J.i] = Math.max(far, near * .7); J.i++;
    }
    if (J.i < BEAR) return;
    // soften each crest line (1-2-1, twice): an island's end slopes down over a bearing or two, not a sheer cut
    for (const src of [J.near, J.far]) for (let p = 0; p < 2; p++) { const c = src.slice(); for (let i = 0; i < BEAR; i++) src[i] = (c[(i + BEAR - 1) % BEAR] + 2 * c[i] + c[(i + 1) % BEAR]) / 4; }
    const A = this.aS.array, n = this.n;
    for (let L = 0; L < 2; L++) for (let i = 0; i < n; i++) { const v = ((L * n + i) * 2 + 1) * 3, src = L ? J.near : J.far; A[v + 1] = src[i % BEAR]; }
    this.aS.needsUpdate = true; this.mesh.visible = this.want; this.at = { x: J.x, z: J.z, g: J.g }; this.job = null;
  }
  update(focus, camera, fog, on = true) {
    this.want = on; if (!on) { this.mesh.visible = false; return; }
    if (!T.terrainReady()) return;
    if (this.job) this.survey(2);
    else if (!this.at || Math.hypot(focus.x - this.at.x, focus.z - this.at.z) > RESURVEY) this.job = { x: focus.x, z: focus.z, g: Math.max(0, T.heightAt(focus.x, focus.z)), i: 0, near: new Float32Array(BEAR), far: new Float32Array(BEAR) };
    if (this.at) this.mesh.visible = true;
    // (heights are over the ground she stood on at the survey: the sea, or the plain inland, whose haze line the land rises from)
    const gy = this.at?.g ?? 0; this.mesh.position.set(camera.position.x, gy, camera.position.z);
    // the ring stands just inside the end of the haze: what lies beyond it is lost in the fog anyway, and a hill there
    // (fog-coloured, but solid) would otherwise cut a pale hole in the mountains behind it
    const ff = fog ? Math.max(40, fog.far) : camera.far;
    this.u.uR.value = Math.min(camera.far * .982, ff * .96); this.u.uF.value = this.u.uR.value;
    this.u.uE.value = Math.max(0, camera.position.y - gy);
    if (fog) this.u.uFog.value.copy(fog.color);
  }
}
