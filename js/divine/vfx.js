// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the CP skills' effects, pooled (PERFORMANCE_RULES: pooled effects, no per-frame
// allocation, <= 100 draw calls a view). Every piece is made ONCE, on first use, and reused. Each piece is one mesh with its own
// stepped glow material (pxfx.js pxGlow, the look every skill effect shares), kept in the scene, hidden while idle (a hidden
// piece draws nothing). When a pool is busy the oldest piece is taken over, so the cap on pieces is the pools' size (SIZES). No
// mesh, geometry or material is made or disposed per cast or per frame; one updater (g.updaters) moves and fades the live pieces.
// Roy 06.12 (CAMPAIGN: "improve how the skills actually look, really the animation ... at a high level"): this file is the
// ENGINE only; what each of the 31 shapes draws is vfxshapes.js.
// Roy 07.12 ("the skills don't look, in animation, like the ONLINE ones"): the strokes, rings, columns and wards of a cast are now
// the online skills' own glow pieces (glowfx.js); what stays here is what sits ON the ground or is solid matter, 5 kinds of geometry
// (made once, all small):
//   disc (a scorch, a pool) / crack (a jagged ground break) / zig (a forked lightning bolt, three variants it flickers between) /
//   spike (a five-sided cone: a rock, a root, a fang) / shard (an octahedron: debris)
// and one generic animation (step): a delay, a life, a place (fixed, moving under gravity, following her or the foe), a size from s0 to s1 on an ease (out, back = a pop with an overshoot, in = a gather), a turn (spin, or facing the
// camera with a roll), a colour that cools from c to c2, the tone lift (pxfx.js: a hot crack cooling to ink) and an opacity
// envelope (in, hold, out, flicker). Everything is numbers on the piece's own record: nothing allocated per frame.
// Look: every material is pxGlow (the stepped five-tone ramp and the dithered fade on the game's pixel grid), the custom shapes
// in its band layout (PX.band: tone across the shape, the ends dissolving). No new shader program: the same 'pxfx1' basic program
// the combat effects warm at load (fx.js probes), so a first cast compiles nothing.
// Draw calls: the pieces are plain transparent basic meshes with one render-order band of their own (RO), so three sorts them next
// to each other and fxrun.js draws up to 16-32 of them as ONE call; a whole cast is 1-3 draws (measured: CHANGE_LEDGER).
// Matrices: a piece is outside three's per-frame matrix work (matrixAutoUpdate / matrixWorldAutoUpdate off); step writes the
// matrix of each live piece itself.
import * as THREE from '../three.module.min.js';
import { pxGlow, pxTag, PX } from '../pxfx.js';

export const SIZES = { disc: 10, crack: 5, zig: 6, spike: 16, shard: 14 }; // (Roy 07.12: the flat rings, waves, fans, crescents, swirls, rays, columns, streaks and domes are gone: glowfx.js)
const PI = Math.PI, RO = 5; // (the pieces' render-order band: 5 ground, 6 bodies, 7 cores; hit sparks 8-10, the 2D layer 20)
export const EASE = { lin: 0, out: 1, back: 2, in: 3, out3: 4 };
let G = null, pools = null, geos = null, live = [], hooked = null, home = null, zigN = 0;

// ---------------------------------------------------------------- geometry (once)
function flatGeo(pos, uv, idx) {
  const g = new THREE.BufferGeometry(), n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g;
}
const TONE = (t, ux) => (t + .2 - .45 * ux) / .8; // (the uv.y that gives tone t in pxfx.js's band layout, whatever the fade along uv.x)
const rnd = (s) => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// a jagged break in the ground: six branches from the middle, each thinning to a point, some forked (dark by the band layout)
function crackGeo(seed) {
  const R = rnd(seed), pos = [], uv = [], idx = []; let v = 0;
  const branch = (x, z, a, L, w0, n) => {
    for (let i = 0; i <= n; i++) { const t = i / n, w = w0 * (1 - t), nx = Math.cos(a), nz = -Math.sin(a);
      pos.push(x - nx * w, 0, z - nz * w, x + nx * w, 0, z + nz * w); uv.push(1 - t * .8, -.3, 1 - t * .8, .05);
      if (i < n) { const b = v + i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); a += (R() - .5) * 1.1; x += Math.sin(a) * L / n; z += Math.cos(a) * L / n; if (i === 1 && R() < .7) fork.push([x, z, a + (R() < .5 ? .8 : -.8), L * .45, w * .6]); } }
    v += (n + 1) * 2;
  };
  const fork = [];
  for (let k = 0; k < 6; k++) branch(0, 0, k * PI / 3 + (R() - .5) * .6, .62 + R() * .38, .13, 4);
  for (const f of fork.splice(0)) branch(f[0], f[1], f[2], f[3], f[4], 2);
  return flatGeo(pos, uv, idx);
}
// a lightning bolt standing on the origin, 1 tall: a jagged line as two crossed strips (seen from any side), one fork
function zigGeo(seed) {
  const R = rnd(seed), pos = [], uv = [], idx = [], nrm = []; let v = 0;
  const line = (pts, w) => { for (const ax of [0, 1]) { for (let i = 0; i < pts.length; i++) { const p = pts[i], ww = w * (i === 0 ? .4 : 1);
    pos.push(p[0] - (ax ? 0 : ww), p[1], p[2] - (ax ? ww : 0), p[0] + (ax ? 0 : ww), p[1], p[2] + (ax ? ww : 0)); uv.push(1, .55, 1, 1); nrm.push(ax ? 1 : 0, 0, ax ? 0 : 1, ax ? 1 : 0, 0, ax ? 0 : 1);
    if (i < pts.length - 1) { const b = v + i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } v += pts.length * 2; } };
  const main = [[0, 0, 0]]; for (let i = 1; i <= 7; i++) main.push([(R() - .5) * (i === 7 ? .2 : .42), i / 7, (R() - .5) * (i === 7 ? .2 : .42)]);
  line(main, .045);
  const k = 2 + Math.floor(R() * 3), b0 = main[k], dx = R() < .5 ? -1 : 1; line([[b0[0] + dx * .34, b0[1] - .2, b0[2] + (R() - .5) * .3], [b0[0] + dx * .16, b0[1] - .07, b0[2]], b0], .028);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g;
}
function geometries() {
  return geos ||= {
    disc: new THREE.CircleGeometry(1, 28).rotateX(PI / 2), crack: [crackGeo(11), crackGeo(29)], zig: [zigGeo(3), zigGeo(17), zigGeo(41)],
    spike: new THREE.ConeGeometry(.5, 1, 5, 1).translate(0, .5, 0), shard: new THREE.OctahedronGeometry(.5, 0),
  };
}
const FIRST = (g) => (Array.isArray(g) ? g[0] : g);
const BAND = { crack: 1, zig: 1 }; // (their tones and dissolving ends are laid out in their uv: pxfx.js PX.band)
function makePool(kind, n) {
  const Gs = geometries(), out = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(FIRST(Gs[kind]), pxGlow('#ffffff', 1)); m.frustumCulled = false; m.visible = false; m.castShadow = false; m.receiveShadow = false;
    m.name = 'cpfx'; pxTag(m); if (BAND[kind]) m.material.userData.pxU.mode.value = PX.band;
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.rotation.order = 'YXZ'; m.renderOrder = RO; G.scene.add(m);
    out.push({ kind, m, u: m.material.userData.pxU, busy: false, fresh: false, t: 0, life: 1, born: 0, c: new THREE.Color(), c2: new THREE.Color(),
      o: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, floor: -1e9, fol: null, blade: 0, sx0: 1, sy0: 1, sz0: 1, sx1: 1, sy1: 1, sz1: 1, ease: 1, rx: 0, ry: 0, rz: 0, spin: 0, bill: 0, quat: 0,
        op: 1, fi: 0, fo: 0, flick: 0, lerp: 0, l0: 0, l1: 0, zig: 0, zt: 0, wake: null, wt: 0, p: null, side: 0 } });
  }
  return out;
}
// take a piece of a kind (its record reset): the caller writes its numbers; it shows from its first step
function take(kind) {
  if (home !== G.scene) { // a new game built a new scene: the old pieces went with it (their materials freed once, not per cast)
    if (pools) for (const k in pools) for (const x of pools[k]) x.m.material.dispose();
    pools = null; live.length = 0; home = G.scene;
  }
  pools ||= {}; const P = (pools[kind] ||= makePool(kind, SIZES[kind]));
  let best = null;
  for (const x of P) { if (!x.busy) { best = x; break; } if (!best || x.born < best.born) best = x; } // (all busy: the oldest)
  if (best.busy) { const i = live.indexOf(best); if (i >= 0) live.splice(i, 1); }
  const o = best.o, m = best.m;
  best.busy = true; best.fresh = true; best.t = 0; best.life = 1; best.born = G.time || 0; m.visible = false; m.renderOrder = RO + 1; m.quaternion.identity(); m.rotation.order = 'YXZ';
  o.x = o.y = o.z = o.vx = o.vy = o.vz = o.g = o.drag = 0; o.floor = -1e9; o.fol = null; o.blade = 0; o.sx0 = o.sy0 = o.sz0 = o.sx1 = o.sy1 = o.sz1 = 1; o.ease = 1; o.rx = o.ry = o.rz = o.spin = 0; o.bill = 0; o.quat = 0;
  o.op = 1; o.fi = 0; o.fo = 0; o.flick = 0; o.lerp = 0; o.l0 = o.l1 = 0; o.zig = 0; o.zt = 0; o.wake = null; o.wt = 0; o.p = null; o.side = 0; best.u.lift.value = 0; best.m.geometry = FIRST(geos[kind]);
  live.push(best); hook(); return best;
}
function free(x) { x.busy = false; x.m.visible = false; x.o.fol = null; x.o.p = null; x.o.wake = null; }
function hook() {
  if (hooked && hooked === G.updaters) return; hooked = (G.updaters ||= []);
  hooked.push({ fn: (dt) => { step(dt); return true; } });
}
const cam = () => G.R?.camera;
const _qb = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -PI / 2), _qz = new THREE.Quaternion(), _az = new THREE.Vector3(0, 0, 1);
const ease = (e, k) => (e === 1 ? 1 - (1 - k) * (1 - k) : e === 2 ? 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2) : e === 3 ? k * k : e === 4 ? 1 - Math.pow(1 - k, 3) : k);
// one pass over the live pieces; nothing allocated
function step(dt) {
  const c = cam();
  for (let i = live.length - 1; i >= 0; i--) {
    const x = live[i], o = x.o, m = x.m;
    if (x.fresh) x.fresh = false; else x.t += dt;
    if (x.t < 0) continue; // (waiting for its beat)
    const k = x.t / x.life;
    if (k >= 1) { free(x); live.splice(i, 1); continue; }
    // place
    if (o.g || o.vx || o.vy || o.vz) {
      o.vy -= o.g * dt; if (o.drag) { const d = Math.max(0, 1 - o.drag * dt); o.vx *= d; o.vy *= d; o.vz *= d; }
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < o.floor) { o.y = o.floor; o.vx = o.vy = o.vz = 0; o.g = 0; o.spin = 0; }
    }
    if (o.fol) m.position.set(o.fol.x + o.x, o.fol.y + o.y, o.fol.z + o.z); else m.position.set(o.x, o.y, o.z);
    // size
    const e = ease(o.ease, k); m.scale.set(o.sx0 + (o.sx1 - o.sx0) * e, o.sy0 + (o.sy1 - o.sy0) * e, o.sz0 + (o.sz1 - o.sz0) * e);
    // turn
    if (o.spin) o.ry += o.spin * dt;
    if (o.bill) { if (c) { m.quaternion.copy(c.quaternion); if (o.ry) m.quaternion.multiply(_qz.setFromAxisAngle(_az, o.ry)); m.quaternion.multiply(_qb); } }
    else if (!o.quat) m.rotation.set(o.rx, o.ry, o.rz);
    // tone and fade
    if (o.lerp) m.material.color.copy(x.c).lerp(x.c2, k);
    if (o.l0 !== o.l1) x.u.lift.value = o.l0 + (o.l1 - o.l0) * k;
    let a = o.op; if (o.fi > 0 && k < o.fi) a *= k / o.fi; if (k > o.fo) a *= (1 - k) / (1 - o.fo);
    if (o.flick && Math.random() < .3) a *= .35;
    if (o.zig && (o.zt -= dt) <= 0) { o.zt = .05; m.geometry = geos.zig[zigN = (zigN + 1) % 3]; } // a bolt never holds one shape
    m.material.opacity = a; m.visible = a > .01;
    m.updateMatrix(); m.matrixWorld.copy(m.matrix);
  }
}

export function installVfx(g) { G = g; }
export const game = () => G;
// ---------------------------------------------------------------- the pieces (each returns its record: the caller may write more of x.o)
// the general one: a piece of a kind at a place, a life, a colour, a size from s0 to s1, an opacity
export function put(kind, px, py, pz, life, color, s0, s1, op = 1) {
  const x = take(kind), o = x.o; o.x = px; o.y = py; o.z = pz; x.life = life; x.m.material.color.set(color); x.c.copy(x.m.material.color);
  o.sx0 = o.sy0 = o.sz0 = s0; o.sx1 = o.sy1 = o.sz1 = s1; o.op = op; o.fo = .55; return x;
}
export const variant = (x, name) => { x.m.geometry = geos[x.kind][name]; return x; };
export const delay = (x, s) => { x.t = -s; return x; };
export const cool = (x, color) => { x.c2.set(color); x.o.lerp = 1; return x; };
export const order = (x, n) => { x.m.renderOrder = RO + n; return x; };
export const lift = (x, a, b = a) => { x.o.l0 = a; x.o.l1 = b; x.u.lift.value = a; return x; };
export const billboard = (x, roll = 0, spin = 0) => { x.o.bill = 1; x.o.ry = roll; x.o.spin = spin; return x; };
export const follow = (x, pos) => { x.o.fol = pos; x.o.x = x.o.z = 0; return x; };
export const fly = (x, vx, vy, vz, g = 0, drag = 0, floor = -1e9) => { const o = x.o; o.vx = vx; o.vy = vy; o.vz = vz; o.g = g; o.drag = drag; o.floor = floor; return x; };
// a flat piece laid on sloping ground: tilted by the ground's slope (gx, gz: rise per metre along x and z); its spin stays in its own plane
export const tilt = (x, gx, gz) => { x.m.rotation.order = 'XZY'; x.o.rx = -Math.atan(gz); x.o.rz = Math.atan(gx); return x; };
export const sizes = (x, sx0, sy0, sz0, sx1, sy1, sz1) => { const o = x.o; o.sx0 = sx0; o.sy0 = sy0; o.sz0 = sz0; o.sx1 = sx1; o.sy1 = sy1; o.sz1 = sz1; return x; };
// a forked bolt standing on a point, h tall, flickering between its three shapes
export function zig(px, py, pz, h, w, color, life, op = 1) {
  if (!G?.scene) return null;
  const x = put('zig', px, py, pz, life, color, w, w, op); x.o.sy0 = x.o.sy1 = h; x.o.zig = 1; x.o.flick = 1; x.o.fo = .55; x.o.ry = Math.random() * 6.28; x.m.renderOrder = RO + 2; return x;
}
// pieces in use / made (tests and the perf note)
export const stats = () => ({ live: live.length, made: pools ? Object.values(pools).reduce((n, P) => n + P.length, 0) : 0, cap: Object.values(SIZES).reduce((a, b) => a + b, 0) });
export function clear() { for (const x of live) free(x); live.length = 0; }
// every pool made now (runtime.js warmFx at install: no piece is built in the frame of a first cast), and one piece of every
// geometry shown for 2.5 s far under the ground, all but see-through: fxrun.js draws a geometry by itself the first time it
// sees it (its vertices go to the run's atlas then), so without this the first cast of each kind was not one run but a draw
// per piece for a frame (measured: +30 draws on the first arc of a session)
export function warm() {
  if (!G?.scene) return; const px = G.player?.pos?.x || 0, pz = G.player?.pos?.z || 0;
  const Gs = geometries();
  for (const k in SIZES) { const gs = Gs[k];
    for (const g of gs.isBufferGeometry ? [gs] : gs) { const x = put(k, px, -500, pz, 2.5, '#ffffff', .05, .05, .02); x.m.geometry = g; x.o.fo = 0; } }
}
