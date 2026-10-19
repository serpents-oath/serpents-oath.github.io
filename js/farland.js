// Far land: one coarse mesh of the whole overworld, sunk a few metres under the real ground, so wherever the streamed
// chunks haven't arrived yet (a teleport, the horse at a gallop, the speed cheat, a wide camera) the camera sees the
// shape of the hills instead of the open-sea plane through them (round 22, Roy: "through a mountain I see the sea").
// Built a few rows a frame after the terrain is ready; hidden in the realms like the far sea.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';

const N = 200; // cells a side (about 56 m each)
// (the average vertex colour of each biome in the real chunks, measured round 22)
const PAL = {
  [T.B.SEA]: '#c4b284', [T.B.BEACH]: '#c4b284', [T.B.MEADOW]: '#759554', [T.B.OLIVE]: '#8e965b', [T.B.FOREST]: '#506336',
  [T.B.PINE]: '#8a9385', [T.B.SCRUB]: '#9e9362', [T.B.ROCK]: '#b9b6ae', [T.B.SNOW]: '#eceff1', [T.B.MARSH]: '#6a8a4a',
  [T.B.DARK]: '#4a4650', [T.B.GARDEN]: '#759554', [T.B.VOLCANIC]: '#4a3a34', [T.B.HEROES]: '#9c8a66', [T.B.FARM]: '#979058', [T.B.ROAD]: '#b89e76',
};
const SUNK = 3, SEA_Y = -12; // under every real surface; under the far sea (-9) where the sea is

export class FarLand {
  constructor(scene) {
    this.scene = scene; this.row = 0; this.mesh = null;
    const V = N + 1;
    this.pos = new Float32Array(V * V * 3); this.col = new Float32Array(V * V * 3);
  }
  get done() { return this.row > N; }
  // a few rows at a time (each vertex is the lowest of five samples, so it stays under river beds and road cuts)
  update(budgetMs = 3) {
    if (this.done) return;
    const V = N + 1, cell = T.SIZE / N, h2 = cell / 2, t0 = performance.now(), c = new THREE.Color();
    while (this.row <= N && performance.now() - t0 < budgetMs) {
      const j = this.row, z = -T.HALF + j * cell;
      for (let i = 0; i <= N; i++) {
        const x = -T.HALF + i * cell, k = j * V + i;
        let lo = Infinity;
        for (const [dx, dz] of [[0, 0], [-h2, -h2], [h2, -h2], [-h2, h2], [h2, h2]]) lo = Math.min(lo, T.heightAt(x + dx, z + dz));
        const y = lo < .5 ? SEA_Y : lo - SUNK;
        this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
        const h = T.heightAt(x, z), b = h < .3 ? T.B.SEA : T.biomeAt(x, z, h);
        c.set(PAL[b] || PAL[T.B.MEADOW]);
        this.col[k * 3] = c.r; this.col[k * 3 + 1] = c.g; this.col[k * 3 + 2] = c.b;
      }
      this.row++;
    }
    if (this.done) this.finish();
  }
  finish() {
    const V = N + 1, idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -2; this.mesh.userData.farland = true;
    this.scene.add(this.mesh);
  }
  set visible(v) { if (this.mesh) this.mesh.visible = v; }
}
