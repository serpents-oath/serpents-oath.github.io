// FX2D: a hand-drawn 2D effect layer on top of the 3D/pixel effects (Roy 06.11, after a frame from Arcane: "make an attempt
// and show me one skill of our main character, any one, but add 2D elements in the air around the skill that relate to it
// and look good with it. If it looks good we'll add it to all skills"). Off by default: the game plays exactly as on master.
// On for one page with ?fx2d=1 (remembered in this browser as localStorage 'so.fx2d' = '1'; ?fx2d=0 turns it off again).
//
// The look (Arcane's 2D effects over 3D characters, in this game's pixel language):
//  - flat, camera-facing shapes drawn pixel by pixel on one small canvas atlas (no smooth gradients, alpha only 0 or 1),
//    a bold limited palette per skill and a thin dark ink outline where it helps the shape read
//  - stepped animation: positions and frames only move on a 12 fps beat ("on twos" at 24), never blurred in between;
//    between beats the sprites hold still and only keep facing the camera
//  - drawn after the 3D effects (renderOrder), still hidden by the land in front of them (depth test, no depth write)
// Cost: one InstancedMesh (one draw call for every 2D sprite on screen), a fixed pool of MAX sprites, no allocation per frame.
//
// First skill: Prometheus' Arc (bluearc, skillbook.js): a half-circle sweep of blue fire (its 3D arc is already the smear).
// Its 2D layer: broken speed lines of the swing in the air just outside the 3D arc (4 frames), flat flame licks with a
// white heart rising along the arc, tapered spark streaks flung outward (1 in 4 an amber ember: the fire he stole), ink-dark
// smoke puffs where the stroke starts and dies, and on every foe struck a sharp impact star that breaks into four tips.
// Measured with ?fx2d=1 (one cast, three foes hit): 54 sprites at most, one draw call.
import * as THREE from './three.module.min.js';

export const KEY = 'so.fx2d';
export function fx2dOn(loc = typeof location !== 'undefined' ? location : null) {
  let q = null, st = null;
  try { st = typeof localStorage !== 'undefined' ? localStorage : null; } catch { st = null; }
  try { q = loc ? new URLSearchParams(loc.search || '').get('fx2d') : null; } catch { q = null; }
  if (q === '1' || q === 'on') { try { st?.setItem(KEY, '1'); } catch { /* private window */ } return true; }
  if (q === '0' || q === 'off') { try { st?.removeItem(KEY); } catch { /* private window */ } return false; }
  try { return st?.getItem(KEY) === '1'; } catch { return false; }
}

const STEP = 1 / 12, MAX = 160, AW = 512, AH = 128;
// palette (Prometheus' blue fire, the skill's own colours '#5ab8ff' / '#0c1e3a' from skillbook.js)
const PAL = [null, '#0c1e3a', '#2a6aff', '#5ab8ff', '#b4ecff', '#ffffff', '#ff8a2a', '#ffd27a', '#7a2a08', '#22305e', '#3a5aa8', '#1a3a8a'];
const INK = 1, DEEP = 2, MID = 3, LIGHT = 4, WHITE = 5, AMB = 6, AMBL = 7, AMBINK = 8, SMOKE = 9, SMOKEL = 10, DEEPINK = 11;
const RGB = PAL.map((h) => h && [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

// ---- the atlas: every frame drawn pixel by pixel (fn(x, y) -> palette index, 0 = empty), then an outline ring of `ol`
function cell(img, X, Y, w, h, fn, ol = INK) {
  const idx = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) idx[y * w + x] = fn(x + .5, y + .5) | 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : idx[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = idx[y * w + x];
    if (!c && ol && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) c = ol;
    if (!c) continue;
    const o = ((Y + y) * AW + X + x) * 4, rgb = RGB[c]; img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
  }
  return [X / AW, 1 - (Y + h) / AH, w / AW, h / AH]; // uv rect (the canvas is flipped onto the texture)
}
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// the smear: a crescent bowing up (+y), its head (thick, pointed) at hp along the arc, the tail tapering off to the left
function smearFn(hp, Wm, gaps, chop, from = 0, ph = 0) {
  return (x, y) => {
    const u = (x - 64) / 61, v = (y - 61) / 57, r = Math.hypot(u, v), th = Math.atan2(v, u);
    const t = (th - (-Math.PI + .12)) / (Math.PI - .24); if (t < from || t > hp || t < 0) return 0;
    const s = t / hp, W = Wm * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, 2.4))), .6) + .015 * (s > .97 ? 0 : 1);
    const d = (1 - r) / W; if (d < 0 || d > 1) return 0;
    const bi = Math.floor(d * 5); // dry-brush strips at the tail: each strip ends at its own point
    if (gaps && s < .55 + .4 * hash(bi + gaps) * gaps * .3 && hash(bi * 3 + 7) < .5) return 0;
    if (chop && (((s * chop + d * 1.7 + ph) % 1) + 1) % 1 < .42) return 0;
    return d < .2 ? WHITE : d < .42 ? LIGHT : d < .7 ? MID : DEEP;
  };
}
const astroid = (x, y, R, sx = 1) => Math.pow(Math.abs(x / sx), 2 / 3) + Math.pow(Math.abs(y), 2 / 3) <= Math.pow(R, 2 / 3);
function starFn(k) {
  return (x, y) => {
    const dx = x - 16, dy = y - 16, r = Math.hypot(dx, dy), rx = (dx - dy) * Math.SQRT1_2, ry = (dx + dy) * Math.SQRT1_2;
    if (k === 0) return astroid(dx, dy, 6.5, 1.1) ? WHITE : astroid(dx, dy, 10, 1.1) ? LIGHT : astroid(dx, dy, 13.5, 1.1) ? MID : 0;
    if (k === 1) { if (r < 3.5) return 0; return astroid(dx, dy, 7, 1.1) || astroid(rx, ry, 4.5) ? WHITE : astroid(dx, dy, 14, 1.05) ? MID : astroid(rx, ry, 11) ? DEEP : 0; }
    if (r < 9) return 0; return astroid(dx, dy, 14, 1.05) ? (r < 11.5 ? WHITE : MID) : 0; // the four tips fly apart
  };
}
function sparkFn(len, amber) {
  return (x, y) => {
    const s = (x - (31 - len)) / len; if (s < 0 || s > 1) return 0;
    const h = 2.1 * Math.pow(s, 1.6) * Math.min(1, (1 - s) * 4.5), dy = Math.abs(y - 16); if (dy > h) return 0;
    if (amber) return dy < h * .5 && s > .45 ? WHITE : s > .3 ? AMBL : AMB;
    return dy < h * .5 && s > .4 ? WHITE : s > .3 ? LIGHT : MID;
  };
}
// a shape filled in nested bands by how deep inside it a pixel is (the classic pixel-art flame: dark rim, white heart)
function nested(mask, tones, w = 32, h = 32) {
  const D = new Float32Array(w * h).fill(0), m = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask(x + .5, y + .5);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m(x, y)) continue; let d = 1;
    for (; d < 9; d++) { let edge = false; for (let k = 0; k < 16 && !edge; k++) { const a = k / 16 * 6.283; if (!m(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d))) edge = true; } if (edge) break; }
    D[y * w + x] = d;
  }
  return (x, y) => { const d = D[Math.floor(y) * w + Math.floor(x)]; return d ? tones[Math.min(tones.length - 1, d - 1)] : 0; };
}
function flameFn(hgt, ph, cut, lift = 0) {
  const lick = (x, y, cx, W, hh, p2) => {
    const s = (30.5 - y) / 28 / hh; if (s < 0 || s > 1) return false;
    const c = cx + 4.5 * Math.sin(s * 5 + p2) * s, b = s < .22 ? Math.sqrt(1 - Math.pow((.22 - s) / .22, 2)) : 1, hw = W * Math.pow(1 - s, .7) * b; // a round belly, a tip whipping over
    return Math.abs(x - c) < hw;
  };
  const mask = (x, y) => {
    const s = (30.5 - y) / 28; if (cut && s > cut[0] * hgt && s < cut[1] * hgt) return false; if (s < lift * hgt) return false;
    return lick(x, y, 16, 9, hgt, ph) || lick(x, y, 23, 4.5, hgt * .6, ph + 2.2) || lick(x, y, 9, 4, hgt * .48, ph + 4.1);
  };
  return nested(mask, [DEEP, DEEP, MID, MID, LIGHT, WHITE]);
}
const PUFF = [[12, 18, 7.5], [19, 14, 8.5], [18, 22, 6.5], [24, 20, 5.5]];
function puffFn(sc, spread) {
  const inP = (x, y) => PUFF.some(([cx, cy, r]) => Math.hypot(x - (16 + (cx - 16) * spread), y - (17 + (cy - 17) * spread)) < r * sc);
  return (x, y) => (!inP(x, y) ? 0 : !inP(x - 2, y - 2) ? SMOKEL : SMOKE);
}
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const cx = cv.getContext('2d'), img = cx.createImageData(AW, AH), F = {};
  // speed lines: thin broken strokes of the swing in the air above and outside the 3D arc (it is the smear already)
  F.smear = [smearFn(.55, .13, 0, 7, .1, 0), smearFn(1, .15, 0, 7, .05, .3), smearFn(1, .11, 0, 9, .3, .6), smearFn(1, .07, 0, 11, .55, .1)].map((f, i) => cell(img, i * 128, 0, 128, 64, f, DEEPINK));
  F.star = [0, 1, 2].map((k) => cell(img, k * 32, 64, 32, 32, starFn(k)));
  F.spark = [cell(img, 96, 64, 32, 32, sparkFn(28, false), 0), cell(img, 128, 64, 32, 32, sparkFn(14, false), 0)];
  F.ember = [cell(img, 160, 64, 32, 32, sparkFn(24, true), 0), cell(img, 192, 64, 32, 32, sparkFn(11, true), 0)];
  F.flame = [flameFn(.5, 0, null), flameFn(1, .5, null), flameFn(1, 1.2, [.5, .6]), flameFn(.85, 2.4, null, .3)].map((f, i) => cell(img, 224 + i * 32, 64, 32, 32, f, INK));
  F.puff = [[.55, 1], [1, 1], [.78, 1.45], [.42, 1.9]].map(([sc, sp], i) => cell(img, 352 + i * 32, 64, 32, 32, puffFn(sc, sp)));
  cx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return (ATLAS = { tex, F });
}

const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _d = new THREE.Vector3();
export class Fx2D {
  constructor(g) {
    this.g = g; const A = atlas(); this.F = A.F;
    const geo = new THREE.PlaneGeometry(1, 1), fr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    fr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFrame', fr); this.fr = fr;
    const mat = new THREE.MeshBasicMaterial({ map: A.tex, transparent: true, alphaTest: .5, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec4 aFrame;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aFrame.xy + uv * aFrame.zw;'); };
    mat.customProgramCacheKey = () => 'fx2d';
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, MAX); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.frustumCulled = false; m.renderOrder = 20; m.name = 'fx2d';
    g.scene.add(m);
    this.pool = Array.from({ length: MAX }, () => ({ on: false })); this.acc = 0; this.n = 0;
  }
  // one sprite: frames (uv rects), hold = beats per frame, delay = beats before it shows; motion in m per beat-second
  emit(o) {
    const P = this.pool.find((q) => !q.on); if (!P) return null;
    Object.assign(P, { on: true, age: -(o.delay || 0), fi: 0, hold: 1, vx: 0, vy: 0, vz: 0, grav: 0, drag: 1, rot: 0, spin: 0, velRot: false, flip: 1, sy: null, shrink: 1 }, o);
    P.sy ??= P.sx; return P;
  }
  beat() {
    for (const P of this.pool) {
      if (!P.on) continue;
      P.age++; if (P.age <= 0) continue;
      if (P.age > 1) { P.x += P.vx * STEP; P.y += P.vy * STEP; P.z += P.vz * STEP; P.vy -= P.grav * STEP; P.vx *= P.drag; P.vy *= P.drag; P.vz *= P.drag; P.rot += P.spin; P.sx *= P.shrink; P.sy *= P.shrink; }
      P.fi = Math.floor((P.age - 1) / P.hold); if (P.fi >= P.frames.length) P.on = false;
    }
  }
  update(dt, cam) {
    if (!cam) return;
    this.acc += Math.min(dt, .25);
    while (this.acc >= STEP) { this.acc -= STEP; this.beat(); }
    cam.updateMatrixWorld(); const e = cam.matrixWorld.elements;
    _r.set(e[0], e[1], e[2]); _u.set(e[4], e[5], e[6]); _f.set(e[8], e[9], e[10]);
    const M = this.mesh.instanceMatrix.array, FR = this.fr.array; let n = 0;
    for (const P of this.pool) {
      if (!P.on || P.age <= 0) continue;
      let a = P.rot;
      if (P.velRot) a = Math.atan2(P.vx * _u.x + P.vy * _u.y + P.vz * _u.z, P.vx * _r.x + P.vy * _r.y + P.vz * _r.z);
      else if (P.dir) a = Math.atan2(-(P.dir.x * _r.x + P.dir.z * _r.z), P.dir.x * _u.x + P.dir.z * _u.z); // its +y (the bow) along a world direction on screen
      const c = Math.cos(a), s = Math.sin(a);
      if (P.swing) P.flip = c * (P.swing.x * _r.x + P.swing.z * _r.z) + s * (P.swing.x * _u.x + P.swing.z * _u.z) < 0 ? -1 : 1; // the head where the blade ends
      const X = P.sx * P.flip, Y = P.sy, o = n * 16;
      M[o] = (_r.x * c + _u.x * s) * X; M[o + 1] = (_r.y * c + _u.y * s) * X; M[o + 2] = (_r.z * c + _u.z * s) * X; M[o + 3] = 0;
      M[o + 4] = (_u.x * c - _r.x * s) * Y; M[o + 5] = (_u.y * c - _r.y * s) * Y; M[o + 6] = (_u.z * c - _r.z * s) * Y; M[o + 7] = 0;
      M[o + 8] = _f.x; M[o + 9] = _f.y; M[o + 10] = _f.z; M[o + 11] = 0;
      M[o + 12] = P.x; M[o + 13] = P.y; M[o + 14] = P.z; M[o + 15] = 1;
      FR.set(P.frames[P.fi], n * 4); n++;
    }
    this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.fr.needsUpdate = true; }
  }
  clear() { for (const P of this.pool) P.on = false; this.mesh.count = 0; }

  // ---- Prometheus' Arc: p = the player, R = the arc's reach, arc = its angle, f0 = her facing at the swing
  bluearc(p, R, arc, f0) {
    const F = this.F, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, fx = Math.sin(f0), fz = Math.cos(f0), rnd = Math.random;
    // the smear: bowing along her facing; the swing runs from her left to her right (skillbook.js sweepArc, flip), so its head
    // is drawn on the right side of the sprite when her right is on screen-right, mirrored otherwise
    const dir = { x: fx, z: fz }, sy = R * 1.25, sm = this.emit({ frames: F.smear, hold: 1, x: x0 + fx * sy * .45, y: y0 + 1.5, z: z0 + fz * sy * .45, sx: R * 2.5, sy, dir });
    if (sm) { sm.flip = 1; sm.swing = { x: -Math.cos(f0), z: Math.sin(f0) }; } // her right in the world (the head's side)
    const at = (a, r, y) => ({ x: x0 + Math.sin(a) * r, y: y0 + y, z: z0 + Math.cos(a) * r });
    for (let i = 0; i < 5; i++) { // flame tongues along the arc, lit in the order the blade passes
      const u = (i + .5) / 5, a = f0 + arc / 2 - arc * u, q = at(a, R * (.7 + rnd() * .25), .25 + rnd() * .3);
      this.emit({ frames: F.flame, hold: 1, delay: Math.floor(u * 2.5), ...q, sx: 1.25 + rnd() * .45, vy: 1.8 });
    }
    for (let i = 0; i < 22; i++) { // spark streaks flung outward off the edge (1 in 4 an ember)
      const u = rnd(), a = f0 + arc / 2 - arc * u, q = at(a, R * (.85 + rnd() * .2), .7 + rnd() * .7), sp = 7 + rnd() * 6, am = i % 4 === 3;
      this.emit({ frames: am ? F.ember : F.spark, hold: 2 + (rnd() < .4 ? 1 : 0), delay: Math.floor(u * 2), ...q, sx: 1.3 + rnd() * .7, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 1.5 + rnd() * 3.5, grav: 9, drag: .82, velRot: true });
    }
    for (const side of [1, -1]) { // ink smoke where the stroke starts and dies
      const a = f0 + side * arc / 2 * .92, q = at(a, R * .85, .7);
      this.emit({ frames: F.puff, hold: 2, delay: side > 0 ? 1 : 3, ...q, sx: .75 + rnd() * .25, vy: .6, rot: rnd() * 6, spin: .12 * side, drag: .9 });
    }
  }
  // a foe struck: a sharp star at the contact, a few short streaks, a small puff of ink
  impact(at, size = 1) {
    const F = this.F, rnd = Math.random;
    this.emit({ frames: F.star, hold: 1, x: at.x, y: at.y, z: at.z, sx: 2.4 * size, rot: (rnd() - .5) * .5 });
    for (let i = 0; i < 6; i++) { const a = rnd() * 6.283, sp = 6 + rnd() * 5; this.emit({ frames: i % 3 ? F.spark : F.ember, hold: 2, x: at.x, y: at.y, z: at.z, sx: 1.1 + rnd() * .5, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2 + rnd() * 4, grav: 10, drag: .8, velRot: true }); }
    this.emit({ frames: F.puff, hold: 2, delay: 2, x: at.x, y: at.y + .2, z: at.z, sx: .6 * size, vy: .8, rot: rnd() * 6 });
  }
}
export function installFx2d(g) { const X = new Fx2D(g); g.fx2d = X; return X; }
