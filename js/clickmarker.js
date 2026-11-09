// The destination marker of click-to-move (Roy 08.11): "an icon that needs to change a little to fit our game, for where you click on the
// map to go". The reference (skillrefs/Golden_Amber_Destination_Marker.png: a golden double chevron over broken concentric rings, glow
// and a few square sparks) is NOT used as a picture. It is redrawn here in the game's own pixel-art look: the chevron is a small
// hand-built pixel sprite in marks.js's gold palette with the quest arrow's ink rim, and the rings are a 16 x 16 pixel texture on a
// patch that follows the terrain (every vertex sits on world.ground + 4 cm: not floating, not buried). One pooled instance.
//   timeline: spawn pulse 130 ms (grows past size and settles) -> linger 420 ms (full) -> then the chevron eases out and a dim "on the way" ring
//   stays under the spot while she is still walking (TIMES.enRoute eases it; the ring dims to 45%) -> fade 180 ms the moment she arrives or it is cancelled
//   size: the ring is 0.86 m across, smaller than her 0.9 m footprint; the chevron 0.5 m wide, hovering about 0.3 m over the spot
//   reduced motion (prefers-reduced-motion): no pulse and no bob, the same fades
// A second tiny pooled mark (cue) is the restrained "no, not there" for a refused click: a muted ring that fades in 160 ms.
import * as THREE from './three.module.min.js';

export const TIMES = Object.freeze({ spawn: .13, linger: .42, fade: .18, cue: .16, enRoute: .38 });
export const SIZE = Object.freeze({ ring: 1.07, chevron: .8, hover: .42, lift: .04 });

const GOLD = { k: '#ffae28', h: '#fffbe0', y: '#ffee90', o: '#ffe266', d: '#ffcc40', u: '#ffc040', w: '#ffffff' }; // bright gold, white-gold core, only a thin amber rim (reads gold on dark and light ground)
// the double chevron, generated cell by cell (so the art stays one small readable rule): two stacked V's, the upper wide and the
// lower narrow with its tip running down to the spot; lit on the left arm, shaded on the right, an ink rim round all of it
function chevronRows() {
  const W = 17, H = 20, M = 8, g = Array.from({ length: H }, () => Array(W).fill('.'));
  // a V `half` cells from the middle to its outer edge on its first row, arms `arm` cells thick, top row y0; it closes to a point
  const V = (y0, half, arm) => {
    for (let r = 0; r <= half; r++) for (let dx = -half + r; dx <= half - r; dx++) {
      if (Math.abs(dx) <= half - r - arm) continue;
      const lit = dx < 0 || (dx === 0 && r % 2 === 0), top = r === 0 || (Math.abs(dx) === half - r - arm + 1 && r < half - arm);
      g[y0 + r][M + dx] = top ? (lit ? 'h' : 'o') : lit ? 'y' : (dx === half - r ? 'd' : 'o');
    }
  };
  V(1, 7, 4); V(10, 5, 3);
  const rows = g.map((r) => r.slice());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // ink rim: an empty cell touching a filled one
    if (g[y][x] !== '.') continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (dx && dy) continue; const v = g[y + dy]?.[x + dx]; if (v && v !== '.') rows[y][x] = 'k'; }
  }
  return rows.map((r) => r.join('')).filter((r) => /[^.]/.test(r)); // (the empty rows top and bottom cut: the sprite's foot is the tip's ink)
}
export const CHEVRON_ART = chevronRows();

// the rings, 24 x 24 texels: an outer ring of eight dashes, an inner solid ring, a four-point glint in the middle
export function ringCanvas(doc = globalThis.document) {
  const S = 16, c = doc.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), h = S / 2;
  const put = (i, j, col, a = 1) => { x.fillStyle = col; x.globalAlpha = a; x.fillRect(i, j, 1, 1); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i + .5 - h, dz = j + .5 - h, d = Math.hypot(dx, dz), an = (Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2), dash = ((an / (Math.PI / 4)) % 1) < .7;
    if (d > 6.2 && d <= 7.7) put(i, j, dash ? GOLD.h : GOLD.u, dash ? 1 : .7);       // outer ring: eight dashes, dim studs between
    else if (d > 3.4 && d <= 4.6) put(i, j, GOLD.o);                                    // inner ring
    else if (d <= 3.4) put(i, j, GOLD.y, .35);
    else if (d > 4.6 && d <= 6.2) put(i, j, GOLD.o, .12);                                  // a soft glow between the rings
    else if (d > 7.7 && d <= 8.2) put(i, j, GOLD.y, .3);                                   // and a halo round the outer one                                              // a warm amber floor
  }
  for (const [i, j, col] of [[7, 7, GOLD.h], [8, 7, GOLD.h], [7, 8, GOLD.h], [8, 8, GOLD.h], [6, 7, GOLD.y], [9, 8, GOLD.y], [7, 6, GOLD.y], [8, 9, GOLD.y]]) put(i, j, col); // the glint
  for (const [i, j] of [[2, 2], [13, 3], [12, 13], [3, 12], [8, 1], [7, 14]]) put(i, j, GOLD.w); // a few sparks
  x.globalAlpha = 1; return c;
}
export function chevronCanvas(doc = globalThis.document) {
  const H = CHEVRON_ART.length, W = CHEVRON_ART[0].length, c = doc.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = GOLD[CHEVRON_ART[j][i]]; if (k) { x.fillStyle = k; x.fillRect(i, j, 1, 1); } }
  return c;
}
const pixTex = (c) => { const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; };

const GRID = 8; // the ring patch is GRID x GRID quads, every vertex lifted onto the ground under it
function patch(size) {
  const g = new THREE.PlaneGeometry(size, size, GRID, GRID); g.rotateX(-Math.PI / 2); return g;
}
// lay the patch on the terrain around (cx, cz): local y = ground(vertex) - ground(centre) + lift
function conform(mesh, world, cx, cz, gy, lift = SIZE.lift) {
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, world.ground(cx + pos.getX(i), cz + pos.getZ(i)) - gy + lift);
  pos.needsUpdate = true; mesh.geometry.computeBoundingSphere();
}

export class DestMarker {
  constructor() { this.U = null; this.t = 99; this.phase = 'off'; this.cueT = 99; this.spawns = 0; this.fromRoute = false; this.endAfter = false; this.reduced = false; }
  build() {
    const root = new THREE.Group(); root.userData.mark = true; root.visible = false;
    const ringMat = new THREE.MeshBasicMaterial({ map: pixTex(ringCanvas()), transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const ring = new THREE.Mesh(patch(SIZE.ring * 1.04), ringMat); ring.raycast = () => {}; ring.renderOrder = 2;
    const cm = new THREE.SpriteMaterial({ map: pixTex(chevronCanvas()), transparent: true, alphaTest: .05, fog: false, toneMapped: false, depthWrite: false });
    const chev = new THREE.Sprite(cm); chev.center.set(.5, 0); chev.raycast = () => {}; chev.renderOrder = 3;
    const k = CHEVRON_ART.length / CHEVRON_ART[0].length; chev.scale.set(SIZE.chevron, SIZE.chevron * k, 1);
    root.add(ring, chev);
    // the refused-click cue: a small muted ring (the same patch, one tint), its own pooled mesh
    const cueMat = new THREE.MeshBasicMaterial({ map: ringMat.map, color: '#b6a79a', transparent: true, depthWrite: false, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const cue = new THREE.Mesh(patch(SIZE.ring * .7), cueMat); cue.raycast = () => {}; cue.visible = false; cue.renderOrder = 2;
    this.U = { root, ring, chev, ringMat, cm, cue, cueMat }; this.reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return this.U;
  }
  // a valid destination: (x, z) on the terrain of `world`; the pooled marker moves there and restarts
  show(scene, world, x, z) {
    const U = this.U || this.build(); if (U.root.parent !== scene) scene.add(U.root);
    const gy = world.ground(x, z); U.root.position.set(x, gy, z); conform(U.ring, world, x, z, gy);
    U.root.visible = true; this.t = 0; this.phase = 'spawn'; this.fromRoute = false; this.endAfter = false; this.spawns++; this.at = { x, z, y: gy };
    this.apply();
  }
  // the walk ended (arrived or cancelled): fade out
  end() { if (this.phase === 'off' || this.phase === 'fade') return; if (this.phase === 'spawn' || this.phase === 'linger') { this.endAfter = true; return; } this.fromRoute = true; this.phase = 'fade'; this.t = 0; }
  // a refused click
  refuse(scene, world, x, z) {
    const U = this.U || this.build(); if (U.cue.parent !== scene) scene.add(U.cue);
    const gy = world.ground(x, z); U.cue.position.set(x, gy, z); conform(U.cue, world, x, z, gy); U.cue.visible = true; this.cueT = 0; U.cueMat.opacity = .7;
  }
  hide() { const U = this.U; if (!U) return; U.root.visible = false; U.cue.visible = false; this.phase = 'off'; this.endAfter = false; this.cueT = 99; }
  update(dt) {
    const U = this.U; if (!U) return;
    if (this.cueT < TIMES.cue) { this.cueT += dt; const k = Math.max(0, 1 - this.cueT / TIMES.cue); U.cueMat.opacity = .7 * k; if (k <= 0) U.cue.visible = false; }
    if (this.phase === 'off') return;
    this.t += dt;
    if (this.phase === 'spawn' && this.t >= TIMES.spawn) { this.phase = 'linger'; this.t -= TIMES.spawn; }
    if (this.phase === 'linger' && this.t >= TIMES.linger) { this.t -= TIMES.linger; if (this.endAfter) { this.phase = 'fade'; this.endAfter = false; } else this.phase = 'route'; }
    if (this.phase === 'fade' && this.t >= TIMES.fade) { this.phase = 'off'; U.root.visible = false; return; }
    this.apply();
  }
  // the look at this instant of the timeline
  apply() {
    const U = this.U, R = this.reduced; let sc = 1, ca = 1, ra = 1, bob = 0;
    if (this.phase === 'spawn') { const u = Math.min(1, this.t / TIMES.spawn); sc = R ? 1 : .6 + .4 * u + .25 * Math.sin(u * Math.PI); ca = u; ra = u; } // grows a little past its size and settles (ends at 1)
    else if (this.phase === 'linger') { bob = R ? 0 : Math.sin(this.t * 14) * .02; }
    else if (this.phase === 'route') { const u = Math.min(1, this.t / TIMES.enRoute); ca = Math.max(0, 1 - u); ra = 1 - u * .55; }
    else if (this.phase === 'fade') { const u = Math.min(1, this.t / TIMES.fade); ca = (this.fromRoute ? .45 : 1) * (1 - u); ra = (this.fromRoute ? .45 : 1) * (1 - u); sc = R ? 1 : 1 - .15 * u; }
    U.root.scale.setScalar(sc);
    U.cm.opacity = ca; U.chev.visible = ca > .02; U.ringMat.opacity = ra;
    U.chev.position.y = SIZE.hover + bob + (this.phase === 'spawn' ? (1 - Math.min(1, this.t / TIMES.spawn)) * .12 : 0);
  }
  // for the tests
  state() { const U = this.U; return U ? { phase: this.phase, visible: U.root.visible, x: U.root.position.x, y: U.root.position.y, z: U.root.position.z, spawns: this.spawns, ringOp: U.ringMat.opacity, chevOp: U.cm.opacity, children: U.root.children.length, cue: U.cue.visible } : null; }
}
