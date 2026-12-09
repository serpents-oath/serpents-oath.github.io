// Roy 07.12 (CAMPAIGN ONLY, DIVINE PATHS: "the skills don't look, in animation, like the ONLINE ones ... more realistic"): the campaign's
// casts are drawn with the ONLINE skills' own effect machinery (skillsv4/glow.js: the soft glowing look of the warrior's skills), not
// with a parallel abstract one. This file is only the campaign's way of CALLING it under the campaign's rules (PERFORMANCE_RULES:
// pools only, nothing allocated per cast or per frame, nothing compiled in play):
//   particles   every spark, ember, drop, dust puff, flare, ground light and ground ring goes into glow.js's ONE shared instanced draw
//               (GLOWP: emit), through one scratch record: sparks fly on a velocity under gravity with a motion trail and stop on the
//               ground, smoke rises and spreads, light lies on the ground under the effect. No draw of a cast's own.
//   pieces      glow.js's three mesh looks, each ONE draw: the crescent that SWEEPS (arc: head runs, tail follows, kick and settle),
//               the beam that shoots out and thins (beam), the ring wall that rises and widens (wall). Online makes a mesh and a
//               material per cast; here ARCS + BEAMS + WALLS of them are made once at install from glow.js's own samples
//               (glowSamples: the same shaders, the same programs) and reused; the animation of each is glow.js's, line for line
//               (glowArc / glowBeam / glowWall's update), plus a hold and a spin for the pieces that stay (a field, a ward).
//   light       glow.js lamp: the sky's own lamp pool (sky.js fx lamps: no new light, no recompile), one flash for a strong moment.
//   blade       a ribbon of light on the REAL path of her blade's edge (models.js edgeAt, read each frame of the strike): particles of
//               the shared draw, so the weapon trail costs no draw (fx.js's trail was 6 a cast).
// ONLINE is untouched: glow.js is only imported and called (emit, ramp, lamp, glowSamples, glowMesh).
import * as THREE from '../three.module.min.js';
import { emit, ramp, lamp, glowSamples, glowMesh } from '../skillsv4/glow.js';
import { edgeAt } from '../models.js';
import { fxLow } from '../pxfx.js';

const PI = Math.PI, rnd = Math.random, rr = (a, b) => a + (b - a) * rnd();
const clamp01 = (x) => Math.max(0, Math.min(1, x)), ease = (q) => 1 - (1 - q) * (1 - q);
export const SIZES = { arc: 6, beam: 6, wall: 4 };
let G = null, arcs = [], beams = [], walls = [], live = [], hooked = null, home = null;
const now = () => G?.time || 0;
const gy = (x, z, y0) => { const y = G?.world?.ground?.(x, z); return Number.isFinite(y) ? y : y0; };

// ---------------------------------------------------------------- the pooled pieces (made once)
function build() {
  if (arcs.length) return;
  const n = Math.max(SIZES.arc, SIZES.beam, SIZES.wall);
  for (let i = 0; i < n; i++) {
    const [a, b, w] = glowSamples(G);
    for (const [m, list, max, kind] of [[a, arcs, SIZES.arc, 'arc'], [b, beams, SIZES.beam, 'beam'], [w, walls, SIZES.wall, 'wall']]) {
      if (list.length >= max) { m.material.dispose(); continue; }
      m.frustumCulled = false; m.renderOrder = 18; m.visible = false; m.name = 'cpglow'; m.castShadow = false; m.receiveShadow = false;
      m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.rotation.order = 'YZX';
      list.push({ kind, m, U: m.material.uniforms, busy: false, fresh: false, t: 0, d: 0, life: 1, hold: 0, born: 0, fol: null, ox: 0, oy: 0, oz: 0, x: 0, y: 0, z: 0, yaw: 0, roll: 0, dir: 1, spin: 0,
        head: .16, tail: .8, w: 1, reach: .05, r0: .5, r1: 3, h: 1.4 });
    }
  }
}
function place() { // the pieces live in the scene (hidden while idle: a hidden piece draws nothing); a new game's new scene takes them over
  if (home === G.scene) return; home = G.scene;
  for (const x of live) { x.busy = false; x.m.visible = false; } live.length = 0;
  for (const P of [arcs, beams, walls]) for (const x of P) G.scene.add(x.m);
  const gm = glowMesh(G); if (gm.parent !== G.scene) G.scene.add(gm);
}
function hook() { if (hooked && hooked === G.updaters) return; hooked = (G.updaters ||= []); hooked.push({ fn: (dt) => { step(dt); return true; } }); }
function take(P) {
  build(); place();
  let best = null; for (const x of P) { if (!x.busy) { best = x; break; } if (!best || x.born < best.born) best = x; } // (all busy: the oldest)
  if (best.busy) { const i = live.indexOf(best); if (i >= 0) live.splice(i, 1); }
  best.busy = true; best.fresh = true; best.t = 0; best.d = 0; best.hold = 0; best.born = now(); best.fol = null; best.ox = best.oy = best.oz = 0; best.spin = 0; best.roll = 0; best.dir = 1; best.m.visible = false;
  live.push(best); hook(); return best;
}
const setCols = (U, hex) => { const R = ramp(hex); U.cD.value.setRGB(R.deep[0], R.deep[1], R.deep[2]); U.cM.value.setRGB(R.mid[0], R.mid[1], R.mid[2]); U.cH.value.setRGB(R.hot[0], R.hot[1], R.hot[2]); };
const mtx = (m) => { m.updateMatrix(); m.matrixWorld.copy(m.matrix); };
// one pass over the live pieces: glow.js's own animation of each (glowArc / glowBeam / glowWall), nothing allocated
function step(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const x = live[i], m = x.m, U = x.U;
    if (x.fresh) x.fresh = false; else x.t += dt;
    const tt = x.t - x.d;
    if (tt >= x.life + x.hold || home !== G.scene) { x.busy = false; m.visible = false; x.fol = null; live.splice(i, 1); continue; }
    if (tt < 0) { m.visible = false; continue; }
    m.visible = true;
    if (x.kind === 'arc') {
      const head = x.head, p = clamp01(tt / head), q = clamp01((tt - head - x.hold) / Math.max(.05, x.life - head));
      U.uHead.value = 1 - (1 - p) ** 4;
      const k = 1 + .045 * (tt > head ? Math.sin(PI * clamp01((tt - head) / .09)) : 0);
      U.uTail.value = Math.max(.02, x.tail * (1 - q) ** 1.6); U.uFade.value = 1 - clamp01((q - .6) / .4);
      if (x.spin) x.yaw += x.spin * dt;
      if (x.fol) m.position.set(x.fol.x + x.ox, x.fol.y + x.oy, x.fol.z + x.oz); else m.position.set(x.x, x.y, x.z);
      m.rotation.set(0, x.yaw, x.roll); m.scale.set((x.dir === -1 ? 1 : -1) * k, k, k); mtx(m);
    } else if (x.kind === 'beam') {
      const k = clamp01((tt - x.hold) / x.life);
      U.uHead.value = clamp01(tt / x.reach); U.uI.value = (1 - k) * (1 - k) * (1 + (tt < .05 ? .4 : 0)); U.uW.value = x.w * (1 - k * .55);
    } else {
      const k = clamp01(tt < x.life * .3 ? tt / x.life : tt < x.life * .3 + x.hold ? .3 : (tt - x.hold) / x.life), q = ease(clamp01(k / .7));
      U.uK.value = k; U.uT.value = x.t; U.uR.value = x.r0 + (x.r1 - x.r0) * q; U.uH.value = x.h * (k < .25 ? .4 + 2.4 * k : 1 - (k - .25) * .6);
      if (x.fol) { m.position.set(x.fol.x, x.fol.y + .02, x.fol.z); mtx(m); }
    }
  }
}
// a crescent that sweeps: (x, y, z) the sweep's centre, yaw its middle; r0..r1 its band, span its angle (rad), head the seconds the
// sweep takes, life its whole life. The record returned may be tuned before its first frame: roll (tilts the plane round her facing:
// PI / 2 = a vertical cut), dir (1: right to left as she sees it; -1 the other way), d (delay), hold (s the arc stays lit), tail,
// fol + ox / oy / oz (a position it rides), spin (rad / s round the vertical)
export function arc(x, y, z, yaw, color, r0, r1, span = 2.4, head = .16, life = .45, thick = 1, lift = .3) {
  if (!G?.scene) return null;
  const a = take(arcs), U = a.U; a.x = x; a.y = y; a.z = z; a.yaw = yaw; a.head = head; a.life = life; a.tail = .8;
  U.uR0.value = r0; U.uR1.value = r1; U.uSpan.value = span; U.uLift.value = lift; U.uThick.value = thick; U.uHalo.value = 1; U.uHead.value = 0; U.uFade.value = 1; setCols(U, color);
  return a;
}
// a beam a -> b that shoots out (reach s) and thins over life; hold: s it stays at full before that; flat: laid on the ground
export function beam(ax, ay, az, bx, by, bz, color, w = .9, life = .35, reach = .05, flat = false) {
  if (!G?.scene) return null;
  const b = take(beams), U = b.U; b.life = life; b.w = w; b.reach = Math.max(.01, reach);
  U.uA.value.set(ax, ay, az); U.uB.value.set(bx, by, bz); U.uW.value = w; U.uFlat.value = flat ? 1 : 0; U.uI.value = 0; U.uHead.value = 0; setCols(U, color);
  b.m.position.set(0, 0, 0); b.m.rotation.set(0, 0, 0); b.m.scale.set(1, 1, 1); mtx(b.m);
  return b;
}
// a ring wall rising on a circle that widens r0 -> r1 (or closes: r0 > r1), h tall; hold: s it stands at its height (a cage, a ward)
export function wall(x, y, z, color, r0 = .5, r1 = 3, h = 1.4, life = .36, hot = 0) {
  if (!G?.scene) return null;
  const w = take(walls), U = w.U; w.life = life; w.r0 = r0; w.r1 = r1; w.h = h;
  U.uR.value = r0; U.uH.value = 0; U.uK.value = 0; U.uT.value = 0; U.uHot.value = hot; setCols(U, color);
  w.m.position.set(x, y + .02, z); w.m.rotation.set(0, 0, 0); w.m.scale.set(1, 1, 1); mtx(w.m);
  return w;
}

// ---------------------------------------------------------------- particles (glow.js's one shared draw; one scratch record)
let puts = 0; // (particles emitted since load: tests)
const S = { p: [0, 0, 0], v: [0, 0, 0], delay: 0, life: .5, size: .1, shape: 1, gmul: 0, grow: 0, c0: null, c1: null, e: 1, solid: 0, floor: -1e4, trail: .06 };
function put(x, y, z, vx, vy, vz, delay, life, size, shape, gmul, grow, c0, c1, e, solid, floor, trail) {
  S.p[0] = x; S.p[1] = y; S.p[2] = z; S.v[0] = vx; S.v[1] = vy; S.v[2] = vz; S.delay = delay; S.life = life; S.size = size; S.shape = shape; S.gmul = gmul; S.grow = grow;
  S.c0 = c0; S.c1 = c1; S.e = e; S.solid = solid; S.floor = floor; S.trail = trail; emit(G, S); puts++;
}
const N = (n) => (fxLow() ? Math.ceil(n * .5) : n);
// sparks with motion trails, thrown round yaw within spread (2 PI: all round), falling under gravity and stopping on the ground
export function sparks(x, y, z, color, n = 12, speed = 5, up = 2.5, yaw = 0, spread = PI * 2, life = .45, size = .03, grav = 1, delay = 0, e = 1.3) {
  if (!G?.scene) return; const R = ramp(color), fl = gy(x, z, y - 1) + .03; n = N(n);
  for (let i = 0; i < n; i++) { const a = yaw + (rnd() - .5) * spread, s = speed * rr(.45, 1.1);
    put(x + rr(-.1, .1), y + rr(-.1, .1), z + rr(-.1, .1), Math.sin(a) * s, up * rr(.2, 1.2), Math.cos(a) * s, delay + rr(0, .04), life * rr(.6, 1.2), size * rr(.7, 1.2), 2, grav, 0, R.hot, R.mid, e, 0, fl, .06); }
}
// soft glows that rise and drift (embers, motes of light, feathers when grav > 0)
export function rise(x, y, z, color, n = 8, r = .8, up = 1.2, life = .9, size = .1, grav = -.05, delay = 0, e = 1) {
  if (!G?.scene) return; const R = ramp(color); n = N(n);
  for (let i = 0; i < n; i++) { const a = rnd() * PI * 2, d = r * Math.sqrt(rnd());
    put(x + Math.sin(a) * d, y + rr(0, .4), z + Math.cos(a) * d, Math.sin(a) * rr(.1, .5), up * rr(.5, 1.3), Math.cos(a) * rr(.1, .5), delay + rr(0, .2), life * rr(.7, 1.2), size * rr(.6, 1.2), 1, grav, 0, R.hot, R.mid, e, 0, -1e4, .06); }
}
// particles drawn inward to a point from a ring of radius r in T seconds (a gather, a pull)
export function gather(x, y, z, color, n = 10, r = 1.6, T = .3, size = .035, e = 1.2) {
  if (!G?.scene) return; const R = ramp(color); n = N(n);
  for (let i = 0; i < n; i++) { const a = rnd() * PI * 2, d = r * rr(.7, 1.1), dly = rr(0, T * .4), v = d / (T - dly) * 1.45, h = rr(-.5, .6);
    put(x + Math.sin(a) * d, y + h, z + Math.cos(a) * d, -Math.sin(a) * v, -h / T, -Math.cos(a) * v, dly, (T - dly) * rr(.85, 1), size * rr(.7, 1.2), 2, 0, 0, R.mid, R.hot, e, 0, -1e4, .08); }
}
// smoke / dust: lit puffs that rise and spread (cover, not light): c0 its lit side, c1 its shade ([r, g, b])
export function smoke(x, y, z, c0, c1, n = 4, r = .8, size = .45, life = 1.1, rise_ = .9, delay = 0, solid = .45) {
  if (!G?.scene) return; n = N(n);
  for (let i = 0; i < n; i++) { const a = rr(0, PI * 2), d = rr(0, r);
    put(x + Math.sin(a) * d, y + rr(0, .3), z + Math.cos(a) * d, Math.sin(a) * rr(.2, .7), rise_ * rr(.6, 1.3), Math.cos(a) * rr(.2, .7), delay + rr(0, .15), life * rr(.8, 1.3), size * rr(.7, 1.2), 3, -.04, 1.6, c0, c1, 1, solid, -1e4, .06); }
}
// one tongue of flame / plume of light: a soft glow that rises (up m/s, speeding a little), shrinks and cools from the colour's
// heart to its rim. Many of these, small, make a fire the size of a field in the one shared draw
export function tongue(x, y, z, color, size = .4, up = 2.4, life = .55, delay = 0, e = 1.1, vx = 0, vz = 0) {
  if (!G?.scene) return; const R = ramp(color); put(x, y, z, vx, up, vz, delay, life, size, 1, -.12, -.75, R.hot, R.deep, e, 0, -1e4, .06);
}
// one spark thrown with its own velocity (falls, lands on floorY); one puff of smoke
export function spark(x, y, z, vx, vy, vz, color, life = .45, size = .03, grav = 1, delay = 0, e = 1.3, floorY = -1e4) {
  if (!G?.scene) return; const R = ramp(color); put(x, y, z, vx, vy, vz, delay, life, size, 2, grav, 0, R.hot, R.mid, e, 0, floorY, .06);
}
export function puff(x, y, z, c0, c1, size = .5, life = 1.1, up = .8, delay = 0, solid = .45, vx = 0, vz = 0) {
  if (!G?.scene) return; put(x, y, z, vx, up, vz, delay, life, size, 3, -.04, 1.6, c0, c1, 1, solid, -1e4, .06);
}
// the emitter itself, for an effect that streams particles every frame with tones it looked up once (vfxshapes.js The Last Fire):
// (x, y, z, vx, vy, vz, delay, life, size, shape, gravity share, grow, c0, c1, brightness, solid, floor y, streak trail s); nothing made
export const raw = put;
export const tones = ramp;
// one soft glow / a four-ray flare at a point
export function glow(x, y, z, color, size = .6, life = .3, e = 1.1, grow = 0, delay = 0) { if (!G?.scene) return; const R = ramp(color); put(x, y, z, 0, 0, 0, delay, life, size, 1, 0, grow, R.hot, R.mid, e, 0, -1e4, .06); }
export function flare(x, y, z, color, size = 1.3, life = .24, e = 1.2, delay = 0) { if (!G?.scene) return; const R = ramp(color); put(x, y, z, 0, 0, 0, delay, life, size, 4, 0, .3, R.hot, R.mid, e, 0, -1e4, .06); }
// warm light on the ground under an effect, and a ring of light on the ground widening r0 -> r1 (w: its band, a share of its radius)
export function light(x, y, z, color, r = 2.5, life = .5, e = .3, delay = 0) { if (!G?.scene) return; const R = ramp(color); put(x, gy(x, z, y), z, 0, 0, 0, delay, life, r, 7, 0, 0, R.mid, R.deep, e, 0, -1e4, .06); }
export function ring(x, y, z, color, r0 = .3, r1 = 3, life = .4, w = .1, e = 1, delay = 0) { if (!G?.scene) return; const R = ramp(color); r0 = Math.max(.05, r0); put(x, gy(x, z, y), z, 0, 0, 0, delay, life, r0 / .72, 8, 0, (r1 - r0) / r0, R.hot, R.mid, e, 0, -1e4, w); }
// a bright streak shooting from a point along (dx, dy, dz) (unit), len m in life s, and the soft glow at its start
export function streak(x, y, z, dx, dy, dz, color, len = 2, life = .14, size = .12, delay = 0, e = 1.4) {
  if (!G?.scene) return; const R = ramp(color), s = len / life * 1.6;
  put(x, y, z, dx * s, dy * s, dz * s, delay, life, size, 2, 0, 0, R.hot, R.mid, e, 0, -1e4, life * .7);
}
// a struck foe: a soft flare at its chest and sparks in the cast's colour (glow.js hitGlow, as an online skill's blow)
export function hit(e, color, big = 1) {
  if (!G?.scene || !e?.pos) return; const h = Math.min(1.6, (e.T?.height || 1.8) * .6), x = e.pos.x, y = e.pos.y + h, z = e.pos.z, R = ramp(color);
  put(x, y, z, 0, 0, 0, 0, .2, .8 * big, 4, 0, .3, R.hot, R.mid, 1.1, 0, -1e4, .06);
  for (let i = 0, n = N(6); i < n; i++) { const a = rr(0, PI * 2), s = rr(2.5, 5) * big; put(x, y, z, Math.sin(a) * s, rr(.5, 3), Math.cos(a) * s, 0, rr(.2, .38), .028, 2, 1, 0, R.hot, R.mid, 1.3, 0, e.pos.y + .03, .05); }
}
// a flash of real light (the sky's lamp pool; glow.js caps the sum): one record reused
const FLASH = .28; // (the campaign's ground is pale sand in places: a lamp at the online strength whites the view out)
const LP = { x: 0, y: 0, z: 0 }, LO = { color: '#ffffff', i: 30, life: .5, delay: 0, r: 14, dy: 1.2 };
export function flash(x, y, z, color, i = 26, life = .4, r = 14, delay = 0) {
  if (!G?.scene || fxLow()) return; LP.x = x; LP.y = y; LP.z = z; LO.color = color; LO.i = i * FLASH; LO.life = life; LO.r = r; LO.delay = delay; try { lamp(G, LP, LO); } catch { /* no lamp pool here */ }
}

// ---------------------------------------------------------------- the blade's ribbon
// called every frame of a strike: glows laid from where the blade's tip was last frame to where it is now (and one along the edge), so
// the swing leaves a band of light on its real path. bl: 0 ends the ribbon (the next call starts a new one)
const _B = new THREE.Vector3(), _A = new THREE.Vector3(), LAST = { x: 0, y: 0, z: 0, mx: 0, my: 0, mz: 0, t: -9 };
const TRAIL = !(typeof location !== 'undefined' && /[?&]cptrail=0\b/.test(location.search)); // (?cptrail=0: no ribbon on the blade)
export function blade(p, color, size = .24, e = 1) {
  if (!TRAIL || !G?.scene || !p?.rig || !edgeAt(p.rig, 'R', _B, _A)) return false;
  const R = ramp(color), t = now(), mx = _B.x + (_A.x - _B.x) * .45, my = _B.y + (_A.y - _B.y) * .45, mz = _B.z + (_A.z - _B.z) * .45; // (tip, and a point down the edge)
  const d = Math.hypot(_B.x - LAST.x, _B.y - LAST.y, _B.z - LAST.z), fresh = d > 1.3 || t - LAST.t > .09; // (a pose change moved the tip in one frame: no ribbon across the jump)
  const n = fresh ? 1 : Math.min(9, Math.max(1, Math.ceil(d / .08)));
  for (let i = 1; i <= n; i++) { const k = fresh ? 1 : i / n;
    put(LAST.x + (_B.x - LAST.x) * k, LAST.y + (_B.y - LAST.y) * k, LAST.z + (_B.z - LAST.z) * k, 0, 0, 0, 0, .17, size, 1, 0, -.5, R.hot, R.mid, e, 0, -1e4, .06);
    put(LAST.mx + (mx - LAST.mx) * k, LAST.my + (my - LAST.my) * k, LAST.mz + (mz - LAST.mz) * k, 0, 0, 0, 0, .12, size * .8, 1, 0, -.5, R.mid, R.deep, e * .7, 0, -1e4, .06); }
  LAST.x = _B.x; LAST.y = _B.y; LAST.z = _B.z; LAST.mx = mx; LAST.my = my; LAST.mz = mz; LAST.t = t; return true;
}
// her blade's tip now (out: any { x, y, z }), false with no weapon in hand
export function tip(p, out) { if (!p?.rig || !edgeAt(p.rig, 'R', _T, _A)) return false; out.x = _T.x; out.y = _T.y; out.z = _T.z; return true; }
const _T = new THREE.Vector3();

// ---------------------------------------------------------------- install, warm, tests
export function installGlow(g) { G = g; build(); place(); hook(); }
// PERFORMANCE_RULES 6: the three piece programs and the particle draw's are linked at install (one a frame, three's compileAsync,
// as skillsv4/warm.js does online), so a first cast compiles nothing
export async function warm() {
  const R = G?.R, ren = R?.renderer, cam = R?.camera; if (!ren?.compileAsync || !cam || !G.scene) return 0;
  const frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));
  let made = 0;
  for (const o of [arcs[0].m, beams[0].m, walls[0].m, glowMesh(G)]) { await frame(); const v = o.visible; if (o.name === 'cpglow') { if (v) continue; o.scale.setScalar(1e-4); mtx(o); } o.visible = true; try { await ren.compileAsync(o, cam, G.scene); made++; } catch { /* drawn as before */ } o.visible = v && o.name !== 'cpglow'; }
  return made;
}
export const stats = () => ({ live: live.length, made: arcs.length + beams.length + walls.length, puts, cap: SIZES.arc + SIZES.beam + SIZES.wall });
export function clear() { for (const x of live) { x.busy = false; x.m.visible = false; x.fol = null; } live.length = 0; }
export const tierK = (tier) => 1 + Math.min(4, tier || 0) * .07;
export const _test = { arcs, beams, walls, live };
