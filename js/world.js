import * as THREE from './three.module.min.js';
import { box, cyl, tcyl, ball, cone, mat, makeStatue } from './models.js';
import { toonRamp } from './render.js';

export const TILE = 2;
const BLOCK = new Set(['#', 'w', 'v', 'T', 'C', 'S', 'H', 'r', 'A', 'F', 'L', 'Y']);
const FLOORS = new Set([',', '.', '~', 's', 'm', 'd', '=']);
const DECOR = new Set(['x', 'o', 'u']);
const SUB = 3;
const PAD = 12; // terrain drawn beyond the playable map so the camera never sees the void

function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * .55 + vnoise(x * 2.1, z * 2.1) * .3 + vnoise(x * 4.3, z * 4.3) * .15;
const col = (c) => new THREE.Color(c);
const pick = (v, R) => (Array.isArray(v) ? v[Math.floor(R() * v.length)] : v);

export function toonMat(opts) { return new THREE.MeshToonMaterial(Object.assign({ gradientMap: toonRamp() }, opts)); }

export function buildWorld(scene, level) {
  const rows = level.map.slice();
  const W = Math.max(...rows.map((r) => r.length));
  const grid = rows.map((r) => (r + '#'.repeat(W - r.length)).split(''));
  const H = grid.length;
  const th = level.theme;
  const R = rnd(level.seed || 7);
  const group = new THREE.Group(); scene.add(group);
  const points = {};
  const dyn = { lamps: [], fires: [], water: null };
  const decor = [];

  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = grid[r][c];
    if (!FLOORS.has(ch) && ch !== '#' && ch !== 'w' && ch !== 'v') (points[ch] ||= []).push(new THREE.Vector3(c * TILE, 0, r * TILE));
    if (DECOR.has(ch)) { decor.push([r, c, ch]); grid[r][c] = level.markerFloor || ','; }
    else if (!BLOCK.has(ch) && !FLOORS.has(ch)) {
      const left = c > 0 ? rows[r][c - 1] : null;
      grid[r][c] = left && (FLOORS.has(left) || left === 'w') ? left : (level.markerFloor || ',');
    }
  }
  for (const k in points) points[k] = points[k].length === 1 ? points[k][0] : points[k];

  // ---------------- terrain heightfield ----------------
  const cat = (ch) => (ch === '#' ? 'cliff' : ch === 'w' ? 'water' : ch === 'v' || ch === '=' ? 'void' : 'ground');
  // outside the map: the sea and chasms carry on past the edge, everything else rises into hills
  const cellCh = (r, c) => {
    if (r >= 0 && r < H && c >= 0 && c < W) return grid[r][c];
    const e = grid[Math.min(H - 1, Math.max(0, r))][Math.min(W - 1, Math.max(0, c))];
    return e === 'w' || e === 'v' ? e : '#';
  };
  const floorOf = (ch) => (FLOORS.has(ch) && ch !== '=' ? ch : level.markerFloor || ',');
  const groundCol = (ch, x, z) => {
    const n = fbm(x * .18, z * .18);
    const pal = { ',': th.grass, '.': th.grass2 || th.grass, '~': th.path, s: th.sand, m: th.marble, d: th.dirt || th.path }[ch] || th.grass;
    const arr = Array.isArray(pal) ? pal : [pal];
    const a = col(arr[0]), b = col(arr[Math.min(arr.length - 1, 1)]), cc = col(arr[arr.length - 1]);
    return n < .45 ? a.lerp(b, n / .45) : b.lerp(cc, (n - .45) / .55);
  };
  const NX = (W + PAD * 2) * SUB + 1, NZ = (H + PAD * 2) * SUB + 1;
  const ridge = [];
  const pos = new Float32Array(NX * NZ * 3), colors = new Float32Array(NX * NZ * 3);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let x = -1 + (i - PAD * SUB) * TILE / SUB, z = -1 + (j - PAD * SUB) * TILE / SUB;
    const fx = (x + 1) / TILE, fz = (z + 1) / TILE;
    const cs = [Math.floor(fx)], rs = [Math.floor(fz)];
    if (i % SUB === 0) cs.push(Math.floor(fx) - 1);
    if (j % SUB === 0) rs.push(Math.floor(fz) - 1);
    const touch = [];
    for (const r of rs) for (const c of cs) touch.push(cellCh(r, c));
    const cats = touch.map(cat);
    let h, color;
    if (cats.includes('ground')) {
      h = (fbm(x * .5, z * .5) - .5) * .08;
      const gs = touch.filter((t, k) => cats[k] === 'ground').map(floorOf);
      color = new THREE.Color(0, 0, 0);
      for (const g of gs) color.add(groundCol(g, x, z));
      color.multiplyScalar(1 / gs.length);
      if (cats.includes('cliff')) color.lerp(col(pick(th.cliff, R)), .25);
    } else if (cats.includes('cliff')) {
      const all = cats.every((c) => c === 'cliff');
      const base = th.cliffH || 2.2;
      const ox = Math.max(0, -x / TILE - .5, x / TILE - (W - .5)), oz = Math.max(0, -z / TILE - .5, z / TILE - (H - .5));
      h = all ? base + fbm(x * .25, z * .25) * 2.4 + Math.min(Math.hypot(ox, oz), 7) * .45 : 1;
      if (all && i % SUB === 1 && j % SUB === 1) ridge.push([x, h, z, Math.hypot(ox, oz)]);
      color = col(pick(th.cliff, R)).multiplyScalar(.85 + hash(i, j) * .25);
      if (h > base + .9 && fbm(x * .3 + 9, z * .3) > .42) color = col(th.cliffTop || pick(th.cliff, R)).multiplyScalar(.9 + hash(j, i) * .2);
    } else if (cats.includes('water')) {
      h = -.75; color = col(th.waterBed || '#3a3a42');
    } else { h = -14; color = col(th.abyss || '#05060c'); }
    if (new Set(cats).size === 1 && cats[0] !== 'void') { x += (hash(i * 3.1, j) - .5) * .35; z += (hash(i, j * 2.7) - .5) * .35; }
    const k = j * NX + i;
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    colors[k * 3] = color.r; colors[k * 3 + 1] = color.g; colors[k * 3 + 2] = color.b;
  }
  const idx = [];
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
    if ((i + j) % 2) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tg.setIndex(idx); tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, toonMat({ vertexColors: true }));
  terrain.receiveShadow = true; terrain.castShadow = true; group.add(terrain);

  // ---------------- water ----------------
  const wq = [];
  for (let r = -PAD; r < H + PAD; r++) for (let c = -PAD; c < W + PAD; c++) if (cellCh(r, c) === 'w') wq.push([c * TILE, r * TILE]);
  if (wq.length) {
    const wp = new Float32Array(wq.length * 18);
    wq.forEach(([x, z], n) => {
      const e = 1.02, q = [[x - e, z - e], [x - e, z + e], [x + e, z + e], [x - e, z - e], [x + e, z + e], [x + e, z - e]];
      q.forEach(([px, pz], m) => { wp[n * 18 + m * 3] = px; wp[n * 18 + m * 3 + 1] = -.3; wp[n * 18 + m * 3 + 2] = pz; });
    });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    const wm = new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        time: { value: 0 }, c1: { value: col(th.water2 || th.water) }, c2: { value: col(th.water) }, c3: { value: col(th.foam || '#cfe6ff') },
      }]),
      vertexShader: [
        'varying vec3 wp;', '#include <fog_pars_vertex>',
        'void main(){ vec4 w = modelMatrix * vec4(position,1.); wp = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;',
        '#include <fog_vertex>', '}'].join('\n'),
      fragmentShader: [
        'uniform float time; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; varying vec3 wp;', '#include <fog_pars_fragment>',
        'void main(){',
        '  float w = sin(wp.x*.7 + time*1.1 + sin(wp.z*.5)) * .5 + sin(wp.z*1.1 - time*.8 + wp.x*.3) * .5;',
        '  float b = w * .5 + .5;',
        '  vec3 c = b < .55 ? c1 : (b < .93 ? c2 : mix(c2, c3, .7));',
        '  float sp = step(.992, fract(sin(dot(floor(wp.xz*2.5), vec2(12.9898,78.233))) * 43758.5453 + time*.07));',
        '  c = mix(c, c3, sp);',
        '  gl_FragColor = vec4(c, 1.);',
        '#include <fog_fragment>', '}'].join('\n'),
    });
    group.add(new THREE.Mesh(wg, wm));
    dyn.water = wm;
  }

  // ---------------- ground cover ----------------
  const tuftGeo = new THREE.ConeGeometry(.05, .32, 3); tuftGeo.translate(0, .14, 0);
  const tufts = [], flowers = [], pebbles = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = grid[r][c];
    if (BLOCK.has(ch) && ch !== 'T' && ch !== 'S' && ch !== 'L') continue;
    const x = c * TILE, z = r * TILE;
    const grassy = ch === ',' || ch === '.' || ch === 'T' || ch === 'S' || ch === 'L';
    const n = grassy ? (th.tufts ?? 9) : ch === 'm' ? 0 : 2;
    for (let i = 0; i < n; i++) {
      const px = x + (R() - .5) * 2, pz = z + (R() - .5) * 2;
      if (grassy || R() < .3) tufts.push([px, pz, grassy ? pick(th.tuft || '#5f7a3a', R) : pick(th.pathTuft || th.tuft || '#6a6a40', R)]);
    }
    if (grassy && R() < (th.flowers ?? .25)) flowers.push([x + (R() - .5) * 1.8, z + (R() - .5) * 1.8, pick(th.flowerCols || ['#e04848', '#f2e6c4', '#c9a0e8'], R)]);
    if ((ch === '~' || ch === 's' || ch === 'd') && R() < .6) pebbles.push([x + (R() - .5) * 1.8, z + (R() - .5) * 1.8]);
  }
  const dummy = new THREE.Object3D();
  if (tufts.length) {
    const tm = new THREE.InstancedMesh(tuftGeo, toonMat({}), tufts.length * 3);
    let n = 0;
    for (const [x, z, cc] of tufts) for (let k = 0; k < 3; k++) {
      dummy.position.set(x + (R() - .5) * .18, 0, z + (R() - .5) * .18); dummy.rotation.set((R() - .5) * .6, R() * 6, (R() - .5) * .6);
      const s = .7 + R() * .7; dummy.scale.set(s, s * (.8 + R() * .6), s); dummy.updateMatrix();
      tm.setMatrixAt(n, dummy.matrix); tm.setColorAt(n++, col(cc).multiplyScalar(.85 + R() * .3));
    }
    tm.receiveShadow = true; group.add(tm);
  }
  if (flowers.length) {
    const fm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.07, 0), new THREE.MeshBasicMaterial(), flowers.length);
    flowers.forEach(([x, z, cc], n) => { dummy.position.set(x, .22, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); fm.setMatrixAt(n, dummy.matrix); fm.setColorAt(n, col(cc)); });
    group.add(fm);
  }
  if (pebbles.length) {
    const pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.09, 0), toonMat({}), pebbles.length);
    pebbles.forEach(([x, z], n) => { dummy.position.set(x, .02, z); dummy.rotation.set(R(), R(), R()); dummy.scale.set(1 + R(), .6, 1 + R()); dummy.updateMatrix(); pm.setMatrixAt(n, dummy.matrix); pm.setColorAt(n, col(pick(th.pebble || '#8a7b62', R)).multiplyScalar(.8 + R() * .4)); });
    pm.receiveShadow = true; group.add(pm);
  }

  // ---------------- hill-top trees (instanced: one draw call) ----------------
  const hillTrees = ridge.filter(([x, , z, d]) => d < 7 && R() < (th.hillTrees ?? .16) * (d > 0 ? 1 : .6));
  if (hillTrees.length) {
    const cg = new THREE.ConeGeometry(.6, 1, 6); cg.translate(0, .5, 0);
    const tm = new THREE.InstancedMesh(cg, toonMat({}), hillTrees.length * 2);
    let n = 0;
    for (const [x, h, z] of hillTrees) {
      const tall = 2.6 + R() * 2.2, jx = (R() - .5) * .6, jz = (R() - .5) * .6;
      for (let k = 0; k < 2; k++) {
        dummy.position.set(x + jx + k * .08, h - .25 + k * .35, z + jz); dummy.rotation.set(0, R() * 6, 0);
        dummy.scale.set(k ? .75 : 1, tall * (k ? .75 : 1), k ? .75 : 1); dummy.updateMatrix();
        tm.setMatrixAt(n, dummy.matrix); tm.setColorAt(n++, col(k ? th.cypressCol2 || '#4a6a44' : th.cypressCol || '#3c5a3a').multiplyScalar(.85 + R() * .25));
      }
    }
    tm.castShadow = true; tm.receiveShadow = true; group.add(tm);
  }

  // ---------------- props ----------------
  const seenH = new Set();
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = grid[r][c], x = c * TILE, z = r * TILE;
    if (ch === 'T') (R() < (th.cypress ?? .3) ? cypress : olive)(group, x, z, th, R);
    else if (ch === 'C') column(group, x, z, th, R);
    else if (ch === 'S') {
      const s = makeStatue(th.statue || '#cfc8b8'); s.root.position.set(x, .45, z);
      s.root.rotation.y = (R() - .5) * 1.2 + (level.statueFace ?? 0); s.armR.rotation.x = -R() * 1.5; s.legL.rotation.x = .3; group.add(s.root);
      tcyl(group, .55, .62, .45, th.plinth || '#9d9585', x, .22, z, 8);
    }
    else if (ch === 'H' && !seenH.has(r * W + c)) house(group, grid, r, c, W, H, seenH, th);
    else if (ch === 'r') rock(group, x, z, th, R);
    else if (ch === 'A') { box(group, 1.6, 1, 1.1, th.marble2 || '#d8d0bf', x, .5, z); box(group, 1.8, .16, 1.3, '#c99a3f', x, 1.08, z); ball(group, .18, '#ffb84a', x, 1.3, z, 0, { basic: true }); }
    else if (ch === 'L') {
      tcyl(group, .06, .08, 1.8, '#3a2c22', x, .9, z, 5); box(group, .34, .06, .34, '#2a2018', x, 1.82, z);
      const f = ball(group, .13, '#ffc65a', x, 1.98, z, 0, { basic: true }); box(group, .34, .06, .34, '#2a2018', x, 2.16, z);
      const pl = new THREE.PointLight('#ffb060', 7, 10, 1.6); pl.position.set(x, 2.2, z); group.add(pl); dyn.lamps.push({ f, pl, base: 7 });
    }
    else if (ch === 'F') {
      for (let i = 0; i < 4; i++) { const l = tcyl(group, .08, .08, 1, '#4a3020', x, .1, z, 5); l.rotation.z = Math.PI / 2; l.rotation.y = i * .8; }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ball(group, .14, '#6a6872', x + Math.cos(a) * .55, .06, z + Math.sin(a) * .55, 0); }
      const f = cone(group, .28, .7, '#ff8a2a', x, .45, z, 5, { basic: true }); const f2 = cone(group, .16, .5, '#ffd04a', x, .5, z, 4, { basic: true });
      const pl = new THREE.PointLight('#ff9a4a', 12, 13, 1.4); pl.position.set(x, 1.4, z); group.add(pl); dyn.fires.push({ f, f2, pl });
    }
    else if (ch === '=') {
      for (let i = 0; i < 5; i++) { const p = box(group, TILE * .9, .1, .3, i % 2 ? '#6b4e2e' : '#5a3f24', x + (R() - .5) * .1, -.06, z - .8 + i * .4); p.rotation.y = (R() - .5) * .06; }
      for (const sx of [-1, 1]) {
        if (grid[r][c + sx] === '=') continue;
        tcyl(group, .06, .07, .9, '#3a2a1a', x + sx * .95, .3, z, 5);
        box(group, .04, .04, TILE, '#a08a60', x + sx * .95, .62, z, { noShadow: true });
      }
    }
  }
  for (const [r, c, ch] of decor) {
    const x = c * TILE + (R() - .5), z = r * TILE + (R() - .5);
    if (ch === 'x') { const s = box(group, .08, .9, .04, '#7a4e32', x, .35, z); s.rotation.z = (R() - .5) * .6; box(group, .3, .05, .07, '#5a3a26', x, .72, z).rotation.z = s.rotation.z; }
    else if (ch === 'o') { const s = cyl(group, .4, .06, '#4f5a3a', x, .04, z, 10); s.rotation.x = (R() - .5) * .3; ball(group, .1, '#6e7d4a', x, .08, z, 0); }
  }

  // ---------------- collision ----------------
  const isBlocked = (x, z) => {
    const c = Math.round(x / TILE), r = Math.round(z / TILE);
    if (r < 0 || r >= H || c < 0 || c >= W) return true;
    return BLOCK.has(grid[r][c]);
  };
  const cellAt = (x, z) => { const c = Math.round(x / TILE), r = Math.round(z / TILE); return grid[r]?.[c]; };
  const shrink = { T: .45, C: .55, S: .4, L: .7, Y: .3, A: .1, F: .35, r: .2 }; // props are smaller than their tile
  const resolve = (p, rad) => {
    const c0 = Math.round(p.x / TILE), r0 = Math.round(p.z / TILE);
    for (let it = 0; it < 2; it++)
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
        const ch = r < 0 || r >= H || c < 0 || c >= W ? '#' : grid[r][c];
        if (!BLOCK.has(ch)) continue;
        const cx = c * TILE, cz = r * TILE, h = TILE / 2 - (shrink[ch] || 0);
        const nx = Math.max(cx - h, Math.min(p.x, cx + h)), nz = Math.max(cz - h, Math.min(p.z, cz + h));
        const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
        if (d2 < rad * rad) {
          if (d2 < 1e-6) {
            const ox = p.x - cx, oz = p.z - cz;
            if (Math.abs(ox) > Math.abs(oz)) p.x = cx + Math.sign(ox || 1) * (h + rad); else p.z = cz + Math.sign(oz || 1) * (h + rad);
          } else { const d = Math.sqrt(d2); p.x = nx + dx / d * rad; p.z = nz + dz / d * rad; }
        }
      }
  };
  return { group, grid, W, H, points, dyn, isBlocked, resolve, cellAt, center: new THREE.Vector3(W * TILE / 2, 0, H * TILE / 2) };
}

// ---------------- prop builders ----------------
function olive(g, x, z, th, R) {
  const t = new THREE.Group(); t.position.set(x + (R() - .5) * .5, 0, z + (R() - .5) * .5); t.rotation.y = R() * 6; g.add(t);
  const bark = th.bark || '#6a5440';
  tcyl(t, .12, .2, 1.3, bark, 0, .6, 0, 5).rotation.z = .2;
  tcyl(t, .08, .12, .9, bark, .25, 1.35, 0, 5).rotation.z = -.5;
  tcyl(t, .07, .1, .8, bark, -.2, 1.3, .1, 5).rotation.z = .6;
  const leaves = th.leaves || ['#7d9160', '#8fa070', '#6c8052'];
  for (let i = 0; i < 6; i++) {
    const s = .55 + R() * .4;
    ball(t, s, leaves[i % leaves.length], (R() - .5) * 1.5, 1.8 + R() * .9, (R() - .5) * 1.5, 0).scale.y = .7;
  }
}
function cypress(g, x, z, th, R) {
  const t = new THREE.Group(); t.position.set(x + (R() - .5) * .4, 0, z + (R() - .5) * .4); g.add(t);
  tcyl(t, .08, .12, .6, th.bark || '#5b4632', 0, .3, 0, 5);
  const h = 3.2 + R() * 1.4;
  cone(t, .55, h, th.cypressCol || '#3c5a3a', 0, .5 + h / 2, 0, 6);
  cone(t, .42, h * .7, th.cypressCol2 || '#4a6a44', .08, .7 + h * .4, .05, 6);
}
function rock(g, x, z, th, R) {
  const n = 2 + Math.floor(R() * 2);
  for (let i = 0; i < n; i++) {
    const s = .45 + R() * .5; const b = ball(g, s, pick(th.rock || '#6d6a72', R), x + (R() - .5) * .9, s * .5, z + (R() - .5) * .9, 0);
    b.scale.set(1 + R() * .5, .7 + R() * .4, 1 + R() * .4); b.rotation.set(R(), R() * 6, R());
  }
}
function column(g, x, z, th, R) {
  const m = th.marble2 || '#e2dccd';
  box(g, 1.2, .28, 1.2, m, x, .14, z);
  tcyl(g, .48, .5, .2, m, x, .38, z, 10);
  const broken = th.ruined && R() < .4;
  const h = broken ? 1.2 + R() * 1.5 : 3.8;
  tcyl(g, .4, .44, h, m, x, .48 + h / 2, z, 10);
  if (!broken) { tcyl(g, .55, .42, .22, m, x, .48 + h + .1, z, 10); box(g, 1.25, .26, 1.25, m, x, .48 + h + .33, z); }
}
function house(g, grid, r0, c0, W, H, seen, th) {
  let c1 = c0, r1 = r0;
  while (c1 + 1 < W && grid[r0][c1 + 1] === 'H') c1++;
  while (r1 + 1 < H && grid[r1 + 1][c0] === 'H') r1++;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) seen.add(r * W + c);
  const x0 = c0 * TILE - 1, x1 = c1 * TILE + 1, z0 = r0 * TILE - 1, z1 = r1 * TILE + 1;
  const wall = th.houseWall || '#e9e3d4', trim = th.houseTrim || '#3a6ea5', base = th.houseBase || '#8f8a80';
  // a Cycladic cottage: tall main block, a lower annex with a roof terrace, blue trim
  const split = x0 + (x1 - x0) * .58;
  const block = (bx0, bx1, bz0, bz1, hgt) => {
    const w = bx1 - bx0, d = bz1 - bz0, cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
    box(g, w, hgt, d, wall, cx, hgt / 2, cz);
    box(g, w + .08, .3, d + .08, base, cx, .15, cz);
    for (const s of [-1, 1]) { box(g, w + .16, .32, .16, wall, cx, hgt + .16, cz + s * (d / 2)); box(g, .16, .32, d + .16, wall, cx + s * (w / 2), hgt + .16, cz); }
    return { w, d, cx, cz };
  };
  const m = block(x0 + .15, split, z0 + .15, z1 - .15, 2.7);
  const a = block(split - .05, x1 - .15, z0 + .6, z1 - .15, 1.8);
  ball(g, .75, trim, m.cx + .3, 2.8, m.cz - .5, 1).scale.set(1, .8, 1);
  tcyl(g, .03, .03, .5, '#e8e4da', m.cx + .3, 3.6, m.cz - .5, 4, { noShadow: true });
  box(g, .45, .7, .45, wall, m.cx - m.w / 2 + .6, 3.05, m.cz + .5);
  box(g, .55, .08, .55, base, m.cx - m.w / 2 + .6, 3.42, m.cz + .5);
  // door + windows facing south, shutters on the side
  box(g, .9, 1.65, .1, trim, m.cx - m.w * .2, .83, z1 - .12);
  box(g, 1.1, .12, .14, wall, m.cx - m.w * .2, 1.72, z1 - .08);
  box(g, 1.3, .14, .6, '#cfc6b2', m.cx - m.w * .2, .07, z1 + .2);
  const win = (x, y, z, side) => { // side: false = south wall, true = west wall
    const along = (v) => (side ? [x, y, z + v] : [x + v, y, z]);
    const pane = box(g, side ? .08 : .5, .58, side ? .5 : .08, '#ffcf7a', ...along(0), { basic: true });
    for (const v of [-.4, .4]) box(g, side ? .06 : .26, .62, side ? .26 : .06, trim, ...along(v));
    box(g, side ? .12 : .66, .07, side ? .66 : .12, trim, x, y + .34, z);
    return pane;
  };
  win(m.cx + m.w * .22, 1.6, z1 - .12, false);
  win(a.cx, 1.1, z1 - .12, false);
  win(x0 + .1, 1.6, m.cz, true);
  // terrace: pots, a bench, a little stair up the annex
  for (let i = 0; i < 3; i++) { const p = tcyl(g, .16, .12, .3, '#b05a3a', a.cx - .6 + i * .55, 1.95, a.cz - .4, 6); ball(g, .2, '#5e8a46', p.position.x, 2.2, p.position.z, 0); }
  for (let i = 0; i < 4; i++) box(g, .5, .2, .4, wall, x1 + .05, .1 + i * .42, a.cz + .6 - i * .4);
  for (let i = 0; i < 3; i++) { const p = tcyl(g, .2, .15, .32, '#b05a3a', x0 + .5 + i * .55, .16, z1 + .35, 6); ball(g, .22, i === 1 ? '#c8486a' : '#5e8a46', p.position.x, .42, p.position.z, 0); }
}
