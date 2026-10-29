// Far land: one coarse mesh of the whole overworld, sunk a few metres under the real ground, so wherever the streamed
// chunks haven't arrived yet (a teleport, the horse at a gallop, the speed cheat, a wide camera) the camera sees the
// shape of the hills instead of the open-sea plane through them (round 22, Roy: "through a mountain I see the sea").
// Built a few rows a frame after the terrain is ready; hidden in the realms like the far sea.
//
// Round 23 (Roy: "after meeting the old man the whole part of the map on the path is completely green, you can't see
// anything and the characters drown", and "it happens in more places"). Round 22 set each vertex to the lowest of five
// samples round it, minus 3 m. A triangle between those vertices is a straight plane, so wherever the real ground dips
// between them (a valley floor at the foot of a crag, a road cut, a stream bed, a town pad) the plane passed OVER the
// real ground: 100 m up the road from Philon's camp it stood 3.4 m above it, a flat green sheet with V under it, and a
// map-wide sweep found 887 such points in 150 places. Two fixes, either one enough on its own:
// 1. the mesh is never drawn where a real chunk stands: the fragment shader looks the chunk up in a small occupancy
//    texture (chunks.js live) and discards it, so near V there is only ever the real ground;
// 2. it is built conservatively: the ground is sampled every 14 m, each cell keeps its lowest sample, and each vertex
//    takes the lowest of the four cells round it, so every triangle (a blend of its corners) stays under every sample
//    of its own cell, minus 3 m (tests/world/sweep.mjs checks the whole map against T.heightAt).
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { live, CS } from './chunks.js';

const N = 200, SUB = 4, M = N * SUB + 1; // cells a side (about 56 m each); samples per cell side (14 m apart: 7 m found nothing more and took 5x longer); samples a side
// (the average vertex colour of each biome in the real chunks, measured round 22)
const PAL = {
  [T.B.SEA]: '#c4b284', [T.B.BEACH]: '#c4b284', [T.B.MEADOW]: '#759554', [T.B.OLIVE]: '#8e965b', [T.B.FOREST]: '#506336',
  [T.B.PINE]: '#8a9385', [T.B.SCRUB]: '#9e9362', [T.B.ROCK]: '#b9b6ae', [T.B.SNOW]: '#eceff1', [T.B.MARSH]: '#6a8a4a',
  [T.B.DARK]: '#4a4650', [T.B.GARDEN]: '#759554', [T.B.VOLCANIC]: '#4a3a34', [T.B.HEROES]: '#9c8a66', [T.B.FARM]: '#979058', [T.B.ROAD]: '#b89e76',
};
const GREEN = new Set([T.B.MEADOW, T.B.OLIVE, T.B.FOREST, T.B.PINE, T.B.MARSH, T.B.GARDEN, T.B.FARM, T.B.SCRUB, T.B.HEROES]);
const SUNK = 3, SEA_Y = -12; // under every real surface; under the far sea (-9) where the sea is
const MW = 32; // the chunk occupancy window, in chunks a side (2 km: the streamed ring is about 9 chunks across)

export class FarLand {
  constructor(scene) {
    this.scene = scene; this.srow = 0; this.row = 0; this.mesh = null;
    const V = N + 1;
    this.lo = new Float32Array(N * N).fill(Infinity);
    this.pos = new Float32Array(V * V * 3); this.col = new Float32Array(V * V * 3);
    this.maskData = new Uint8Array(MW * MW); this.maskVer = -1;
    this.mask = new THREE.DataTexture(this.maskData, MW, MW, THREE.RedFormat, THREE.UnsignedByteType);
    this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter; this.mask.needsUpdate = true;
    this.uMaskO = { value: new THREE.Vector2(1e9, 1e9) };
  }
  get done() { return this.row > N; }
  // first the 14 m sample rows (each sample lowers the cells it borders), then the vertex rows; a few ms a frame
  update(budgetMs = 3) {
    this.updateMask();
    if (this.done) return;
    // cores (Roy 29.10, "too heavy"): the chunk worker (chunkpool.js) samples the whole far land at once (its 650 000
    // height samples were 5 ms of every frame here, and megabytes of garbage a frame, for the first minute or so of play)
    // and sends it back; only if it can't, it is sampled here a few ms a frame as before
    const P = live.mgr?.pool;
    if (P?.ok && !this.srow && !this.row) { if (!this.asked) this.asked = P.far((m) => { if (this.done || this.srow || this.row) return; this.pos = m.pos; this.col = m.col; this.row = N + 1; this.finish(); }); if (this.asked) return; }
    this.compute(budgetMs);
    if (this.done) this.finish();
  }
  compute(budgetMs) { // (the worker runs this whole: chunkworker.js)
    const cell = T.SIZE / N, ds = cell / SUB, t0 = performance.now(), lo = this.lo;
    while (this.srow < M && performance.now() - t0 < budgetMs) {
      const r = this.srow, z = -T.HALF + r * ds, j1 = Math.floor(r / SUB), j0 = r % SUB === 0 ? j1 - 1 : j1;
      for (let c = 0; c < M; c++) {
        const h = T.heightAt(-T.HALF + c * ds, z), i1 = Math.floor(c / SUB), i0 = c % SUB === 0 ? i1 - 1 : i1;
        for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) { const k = j * N + i; if (h < lo[k]) lo[k] = h; }
      }
      this.srow++;
    }
    if (this.srow < M) return;
    const V = N + 1, c = new THREE.Color();
    while (this.row <= N && performance.now() - t0 < budgetMs) {
      const j = this.row, z = -T.HALF + j * cell;
      for (let i = 0; i <= N; i++) {
        const x = -T.HALF + i * cell, k = j * V + i;
        let m = Infinity;
        for (let jj = Math.max(0, j - 1); jj <= Math.min(N - 1, j); jj++) for (let ii = Math.max(0, i - 1); ii <= Math.min(N - 1, i); ii++) m = Math.min(m, lo[jj * N + ii]);
        const y = m < .5 ? SEA_Y : m - SUNK;
        this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
        const h = T.heightAt(x, z), b = h < .3 ? T.B.SEA : T.biomeAt(x, z, h);
        c.set(PAL[b] || PAL[T.B.MEADOW]);
        if (GREEN.has(b)) { const l = c.r * .3 + c.g * .59 + c.b * .11; c.r += (l - c.r) * .11; c.g += (l - c.g) * .11; c.b += (l - c.b) * .11; } // round 33: as the chunks' grass (chunks.js GRASS_DESAT)
        this.col[k * 3] = c.r; this.col[k * 3 + 1] = c.g; this.col[k * 3 + 2] = c.b;
      }
      this.row++;
    }
  }
  // the chunks standing now, as a texture round them: one texel per chunk, 255 where the real ground is
  updateMask() {
    const mgr = live.mgr; if (!mgr || live.ver === this.maskVer) return;
    this.maskVer = live.ver; this.maskData.fill(0);
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const ch of mgr.chunks.values()) { i0 = Math.min(i0, ch.ci); i1 = Math.max(i1, ch.ci); j0 = Math.min(j0, ch.cj); j1 = Math.max(j1, ch.cj); }
    if (i0 > i1) { this.uMaskO.value.set(1e9, 1e9); this.mask.needsUpdate = true; return; }
    const oi = Math.floor((i0 + i1) / 2) - MW / 2, oj = Math.floor((j0 + j1) / 2) - MW / 2;
    for (const ch of mgr.chunks.values()) { const a = ch.ci - oi, b = ch.cj - oj; if (a >= 0 && b >= 0 && a < MW && b < MW && ch.mesh) this.maskData[b * MW + a] = 255; }
    this.uMaskO.value.set(oi * CS, oj * CS); this.mask.needsUpdate = true;
  }
  finish() {
    const V = N + 1, idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMask = { value: this.mask }; sh.uniforms.uMaskO = this.uMaskO;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFarXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarXZ = (modelMatrix * vec4(transformed, 1.)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFarXZ; uniform sampler2D uMask; uniform vec2 uMaskO;`)
        .replace('void main() {', `void main() {\n  ivec2 mc = ivec2(floor((vFarXZ - uMaskO) / ${CS.toFixed(1)}));\n  if (mc.x >= 0 && mc.y >= 0 && mc.x < ${MW} && mc.y < ${MW} && texelFetch(uMask, mc, 0).r > .5) discard; // a real chunk stands here`);
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -2; this.mesh.userData.farland = true;
    this.lo = null;
    const wp = this.scene.userData.warm?.(this.mesh); if (wp) wp.then(() => this.scene.add(this.mesh)); else this.scene.add(this.mesh); // its shader links in the background first (main.js)
  }
  // the far land's surface at a point (the same two triangles a cell as finish builds), for the tests
  heightAt(x, z) {
    const V = N + 1, cell = T.SIZE / N, fx = (x + T.HALF) / cell, fz = (z + T.HALF) / cell;
    const i = Math.max(0, Math.min(N - 1, Math.floor(fx))), j = Math.max(0, Math.min(N - 1, Math.floor(fz))), u = fx - i, v = fz - j, P = this.pos;
    const y = (ii, jj) => P[(jj * V + ii) * 3 + 1], a = y(i, j), b = y(i + 1, j), c = y(i, j + 1), d = y(i + 1, j + 1);
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  // is the far land drawn at this point (no real chunk stands there)? for the tests
  drawnAt(x, z) { const o = this.uMaskO.value, a = Math.floor((x - o.x) / CS), b = Math.floor((z - o.y) / CS); return !(a >= 0 && b >= 0 && a < MW && b < MW && this.maskData[b * MW + a]); }
  set visible(v) { if (this.mesh) this.mesh.visible = v; }
}
