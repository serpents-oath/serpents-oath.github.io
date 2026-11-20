// SKILLS V4, batch 3: archer jobs 1-3. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-040 SKL-041 SKL-042 SKL-043 SKL-044 SKL-045 SKL-046 SKL-047 SKL-048 SKL-049 SKL-050 SKL-051 SKL-052 SKL-053 SKL-054 SKL-055 SKL-056 SKL-057 SKL-058 SKL-059 SKL-060 SKL-061 SKL-062 SKL-063
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11: "pay attention to the small details, everything is super critical ... it has to speak the game's language and be
// impressive and precise. Remember the optimisation." Each skill below has its own pose and timing, its own pieces and sounds:
//   job 1 Arcadian Hunter (10-39)   040 Split Fletching   047 Falcon Shot   042 Steady Hand   045 Hunter's Eye   043 Fox Mark
//                                   041 Briar Tip         044 Barbed Line   046 Oak Trap
//   job 2 Moon Sniper (40-79)       048 Windstep          052 Ricochet Shaft 054 Crescent Shot 050 Hawk Focus    049 Lunar Pin
//                                   051 Falling Arrows    053 Rain Needle   055 Moonfall Barrage (ultimate II)
//   job 3 Forest Stalker (80-149)   059 Sunbeam Bolt      057 Thorn Constellation 058 Eagle Oath 061 Quiver Storm 056 Viper Arrow
//                                   060 Bloom Trap        062 Warden's Seal 063 Arcadian Judgment (ultimate III)
// The review's near-duplicates (skills-v4-review.md 4) inside this batch, made apart:
//   Falling Arrows / Rain Needle   a ground circle hit from the sky in four waves (arrows fall point down, stick and fade) /
//                                  a PIERCING LINE: a level storm of thin silver needles straight out of the bow (no circle)
//   Steady Hand / Hawk Focus       +15% power (her blows land harder), a reticle closing on her hands /
//                                  +4 m bow reach and +10% crit, a hawk wheeling over her and a sight line thrown ahead
//   Hunter's Eye                   +15% critical chance: a green hunter's eye opening over her head (no creature, no reticle)
//
// Performance (Roy 14.11): looks only from c.kit and cached pieces. The voxel models here (arrows, the falcon, the fox, the
// moon, the spirits...) come from a small POOL (pv, now in the shared kit ../vfx.js with fl, tr, fly, overFoe, foeAhead and the state installer; re-exported here): built once each (cached geometry, one material set each, never
// disposed), handed back out when the kit drops them, so no cast makes a material or a geometry of its own; they draw with no
// ink hull (one draw each) unless they are big. Per-frame updates allocate nothing (module temporaries).
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity, SMOOTH } from '../../skillkit.js';
import { pxify, pxSmooth, PX } from '../../pxfx.js';
import { audio } from '../../audio.js';
import { trap } from '../prims.js';
import { pv, fade, fl as vfl, tr as vtr, fly as vfly, overFoe, foeAhead, B03_STATE, installB03State as install, lightProp, glowArc, glowBurst, glowSparks, glowDot, glowRing, glowSmoke, groundLight, tierOf, ramp, emit, palColor } from '../vfx.js';
import { glowStreak } from '../glow.js';
export { glowArc, glowBurst, glowSparks, glowDot, glowRing, glowSmoke, groundLight, tierOf };
const fl = flG, fly = flyG, tr = trG; // (this batch and b04: the glowing ones; b08 imports fl / fly / tr as vfx.js's own, unchanged)
export { vfl as fl, vfly as fly, vtr as tr, pv, fade, overFoe, foeAhead, B03_STATE, install }; // (moved to ../vfx.js, the shared kit; b04 imports them from here)

const PI = Math.PI, TAU = PI * 2;
// fl(c, pos, o): vfx.js fl (the kit's flash, over the foes), and with SMOOTH on (Phase C) a soft flare and a spray of sparks
// with trails in its colour round it, sized by o.r and richer by tier (particles only: the one shared draw)
export function flG(c, pos, o = {}) {
  const e = SMOOTH.on && o.glowOnly ? null : vfl(c, pos, o); // (glowOnly: the glow flare alone, no kit flash draw)
  glowFl(c, pos, o);
  return e;
}
// the glow's colour: the one asked, but a near-white or missing one takes the skill's element colour (white light on bright ground
// reads as a smear; Phase C wants coloured light)
const EL_COL = { light: '#ffc83a', poison: '#7aff4a', wind: '#5affc8', celestial: '#7a8aff', shadow: '#b060ff', physical: '#ffc870', fire: '#ff8a3a', water: '#5ab8ff', ice: '#5ab8ff' };
const isWhite = (h) => { if (!h || h[0] !== '#' || h.length < 7) return !h; const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16); return Math.min(r, g, b) >= 0xc0 && Math.max(r, g, b) - Math.min(r, g, b) < 0x50; };
const glowCol = (c, h) => (isWhite(h) ? EL_COL[c.e?.el] || '#ffd890' : h);
// vivid(c, hex): a dark or grey colour lifted to the skill's element colour (a dim additive arc is lost on bright ground)
export const vivid = (c, h) => { if (!h || h[0] !== '#' || h.length < 7) return EL_COL[c.e?.el] || '#ffd890'; const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx < 0xc8 || mx - mn < 0x50 ? EL_COL[c.e?.el] || h : h; };
// arcGate(c, n): how many of n glow arcs (a draw each) may start now in this cast: one live at a time, three for an ultimate
// (the draw budget with the shared glow draw); the rest fall back to particle streaks (arcSpark)
export function arcGate(c, n, life = .5) { const now = c.t ?? 0, L = c._arcs || (c._arcs = []), A = c.e?.ult ? 3 : 1;
  for (let i = L.length - 1; i >= 0; i--) if (L[i] <= now) L.splice(i, 1);
  const k = Math.max(0, Math.min(n, A - L.length)); for (let i = 0; i < k; i++) L.push(now + life); return k; }
export function arcSpark(c, P, yaw, col, r = 1.8, delay = 0) { glowStreak(c, P, yaw + PI / 2, { len: r * .9, count: 3, fan: .45, size: .16, life: .16, color: col, delay });
  glowStreak(c, P, yaw - PI / 2, { len: r * .9, count: 2, fan: .45, size: .12, life: .16, color: col, delay: delay + .03 }); glowDot(c, P, { color: col, size: 1.4, life: .2, flare: true, delay }); }
// the glow of a hit or a flash (Phase C at the column-2 bar, Roy 19.11: big and bright): a hot flare, a wide soft halo, sparks
// with trails and its light on the ground, richer by tier. Particles only (the one shared draw)
const TK = (c) => { const t = c.e ? tierOf(c) : 'mid'; return [t, t === 'ult' ? 1.5 : t === 'high' ? 1.25 : t === 'mid' ? 1.1 : 1]; };
function glowFl(c, pos, o) { if (!SMOOTH.on || o?.glow === false) return; const col = o?.gc || glowCol(c, o?.color), r = o?.r ?? 1.2, [t, k] = TK(c), life = Math.max(.26, (o?.life ?? .2) * 1.6);
  glowDot(c, pos, { color: col, size: Math.min(2.6, .6 + r * 1.2) * k, life, flare: true, tier: t, e: 1.1 });
  glowHalo(c, pos, col, Math.min(3.2, 1 + r * 1.4) * k, life * 1.5);
  glowSparks(c, pos, { color: col, n: Math.round(8 + Math.min(r, 3) * 6), speed: 3 + r * 2.2, up: 2.4, life: .45, tier: t });
  groundLight(c, pos, { color: col, r: 1.4 + r * 1.2, life: life * 1.8, tier: t, lamp: false, e: .45 }); }
// a wide soft halo in the colour itself (its mid to its deep tone: not white on bright ground)
const HS = { p: [0, 0, 0], life: .3, size: 1, shape: 1, c0: null, c1: null, e: .3 };
function glowHalo(c, P, col, size, life) { const R = ramp(col); HS.p[0] = P.x; HS.p[1] = P.y; HS.p[2] = P.z; HS.size = size; HS.life = life; HS.c0 = R.mid; HS.c1 = R.deep; emit(c.g, HS); }
export const kflash = (c, pos, o = {}) => { const e = SMOOTH.on ? null : c.kit.flash(pos, o); glowFl(c, pos, o); return e; }; // (Phase C: the glow alone, no kit flash draw)
export const kflashR = (c, pos, o = {}) => { const e = SMOOTH.on ? null : c.kit.raw.flash(pos, o); glowFl(c, pos, o); return e; };
// aura(c, col, o): a buff's light at her feet (Phase C, the column-2 bar: buffs clearly seen too): two thick glowing rings opening,
// a pool of light on the ground, a rising column of sparks and a flare at her chest; o.r (2.6) its size. Particles only
export function aura(c, col, o = {}) { if (!SMOOTH.on) return; const p = c.p, P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, r = o.r ?? 2.6, [t, k] = TK(c), d = o.delay || 0;
  for (let i = 0; i < 6; i++) { const j = i >> 1, R0 = r * k * (.62 - j * .16); glowRing(c, P, { color: col, r0: R0, r: R0 * 1.12, w: j ? .2 : .32, life: 1.1 - j * .15, e: 2.4 - j * .5, delay: d + j * .12 }); } // (each ring laid twice: the light adds, and it reads on bright ground) // (the toolkit's ring: thick, it reads from the far camera)
  groundLight(c, P, { color: col, r: r * 1.2 * k, life: 1, tier: t, e: .7, delay: d });
  glowSparks(c, { x: P.x, y: P.y + .2, z: P.z }, { color: col, n: 20, speed: 1.4, up: 6, life: .8, tier: t, delay: d });
  glowDot(c, { x: P.x, y: P.y + 1.2, z: P.z }, { color: col, size: 1.2 * k, life: .35, flare: true, delay: d, e: .9 }); }
// withAura(skills): every buff (tags 'buff') gets aura() in its element's colour as its buff lands (Phase C, the column-2 bar)
const AURA_COL = { light: '#ffc83a', poison: '#7aff4a', wind: '#5affc8', celestial: '#7a9aff', shadow: '#b060ff', physical: '#ffc870', fire: '#ff8a3a', water: '#5ab8ff' };
export function withAura(S) { for (const sk of Object.values(S)) if (sk?.e?.tags?.includes('buff') && sk.run) { const run = sk.run, col = AURA_COL[sk.e.el] || '#ffd890';
  sk.run = function (c) { const r = run.call(this, c); c.at(Math.min(.4, (sk.e.dur ?? .5) * .6), null, () => aura(c, col)); return r; }; } return S; }
// trG(c, getPos, o): vfx.js tr (the kit's trail) and with SMOOTH on (Phase C) a line of light laid where the shot is every o.gap
// (.025 s) while it flies: a hot core, a wide soft halo every other step and light on the ground under it every sixth, fading
// behind it. Reused specs (no allocation a frame), the one shared draw
const TRS = { p: [0, 0, 0], life: .22, size: .4, shape: 1, c0: null, c1: null, e: 1.25 }, TRH = { p: [0, 0, 0], life: .3, size: 1, shape: 1, c0: null, c1: null, e: .3 }, TRV = { p: [0, 0, 0], v: [0, 0, 0], life: .14, size: .26, shape: 2, c0: null, c1: null, e: 1.8, trail: .13 };
export function trG(c, getPos, o = {}) {
  const e = o.glowOnly ? null : vtr(c, getPos, o);
  if (SMOOTH.on && o.glow !== false) { const g = c.g, col = o.gc || glowCol(c, o.color), R = ramp(col), [t, k] = TK(c);
    const size = Math.max(.5, (o.size ?? .05) * 9) * k * (o.gs ?? 1), life = .3 * k, step = size * .4; let lx = NaN, ly = 0, lz = 0, n = 0, gl = 0;
    c.kit.add(null, (o.dur ?? .6) + .05, (en, kk, dt) => { const P = getPos(); if (!P) return false;
      if (lx !== lx) { lx = P.x; ly = P.y; lz = P.z; return; }
      const dx = P.x - lx, dy = P.y - ly, dz = P.z - lz, d = Math.hypot(dx, dy, dz), m = Math.min(10, Math.ceil(d / step)); // (laid along the whole way it went this frame: one unbroken line)
      for (let i = 1; i <= m; i++) { const q = i / m; TRS.p[0] = lx + dx * q; TRS.p[1] = ly + dy * q; TRS.p[2] = lz + dz * q; TRS.life = life; TRS.size = size; TRS.c0 = R.hot; TRS.c1 = R.mid; emit(g, TRS);
        if ((n++ & 3) === 0) { TRH.p[0] = TRS.p[0]; TRH.p[1] = TRS.p[1]; TRH.p[2] = TRS.p[2]; TRH.life = life * 1.3; TRH.size = size * 2.4; TRH.c0 = R.mid; TRH.c1 = R.deep; emit(g, TRH); } }
      if (d > .01 && dt > 0) { TRV.v[0] = dx / dt; TRV.v[1] = dy / dt; TRV.v[2] = dz / dt; TRV.p[0] = P.x; TRV.p[1] = P.y; TRV.p[2] = P.z; TRV.size = .26 * k * (o.gs ?? 1); TRV.c0 = R.hot; TRV.c1 = R.mid; emit(g, TRV); }
      if ((gl += d) > 2.5) { gl = 0; groundLight(c, P, { color: col, r: 1.8 * k, life: life * 2, tier: t, lamp: false, e: .45 }); }
      lx = P.x; ly = P.y; lz = P.z; }); }
  return e;
}
// fly(c, obj, a, b, T, o): vfx.js fly, and with SMOOTH on (Phase C, Roy 18.11 option 2) the shot's line of light: soft glows laid
// along its path as it passes (fading behind it like a trail) and a bright spark at its head, in the shot's colour (o.gc, else the
// colour voxelTwin gave the model, else warm gold); higher tiers a longer, brighter trail. Particles only (the one shared draw)
export function flyG(c, obj, a, b, T, o = {}) {
  const ent = vfly(c, obj, a, b, T, o);
  if (SMOOTH.on && o.glow !== false) {
    const g = c.g, R = ramp(o.gc || glowCol(c, obj?.userData?.gcol)), t = c.e ? tierOf(c) : 'mid', k = t === 'ult' ? 1.5 : t === 'high' ? 1.25 : t === 'mid' ? 1.1 : 1, h = o.h ?? 0;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz), n = Math.max(6, Math.min(48, Math.round(L / (.6 * Math.min(k, 1.3) * (o.gs ?? 1) * .45)))); // (dense: one unbroken line of light)
    for (let i = 0; i <= n; i++) { const q = i / n;
      emit(g, { p: [a.x + dx * q, a.y + dy * q + Math.sin(q * PI) * h, a.z + dz * q], delay: T * q, life: .36 * k, size: .6 * Math.min(k, 1.3) * (o.gs ?? 1), shape: 1, c0: R.hot, c1: R.mid, e: 1.2 });
      if (i % 4 === 0) emit(g, { p: [a.x + dx * q, a.y + dy * q + Math.sin(q * PI) * h, a.z + dz * q], delay: T * q, life: .45 * k, size: 1.5 * Math.min(k, 1.3) * (o.gs ?? 1), shape: 1, c0: R.mid, c1: R.deep, e: .3 }); }
    if (h < .6 && T > .02) emit(g, { p: [a.x, a.y, a.z], v: [dx / T, dy / T, dz / T], life: T, size: .3 * k * (o.gs ?? 1), shape: 2, c0: R.hot, c1: R.mid, e: 1.8, trail: Math.min(.18, T * .8) });
  }
  return ent;
}
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const chest = (e) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .55, z: e.pos.z });
const bow = (p) => at(p, p.facing, .6, 1.25);
const gy = (c, x, z, y0) => c.kit.raw.ground(x, z, y0);
const now = (g) => g.time || 0;

const ST = B03_STATE;

// ------------------------------------------------------------------------------------------------ smooth shapes (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): the signature props of these skills were voxel masks (moons, suns,
// discs, eyes, birds); they are drawn here as smooth vector shapes in the old effects' language: soft round outlines, stepped
// tones (each shape built from bands of its own ramp, white-hot at the heart, deep at the rim), pxify's dithered fade.
// vgeo(key, build): a cached geometry of flat triangles (position, uv, normal, vertex colours), built once by build(B) with
//   B.disc / ring / poly / star / ray / seg / tri (unit size: 1 = the shape's radius), B.plane('xz') to draw in another plane.
// vs(key, build, o): a pooled model of it, in the SAME material settings as the pooled voxels (vertex colours, pxify, double
//   sided, single pass), so it shares their one program (warmed by warm.js's voxel sample) and fxrun.js batches them together.
//   o.r its radius (m), o.z its +x turned to +z (lookAt aims it), o.flat laid on the ground, o.lift its tone, o.opacity, o.order.
//   Same pool rules as pv: built once per free slot, never disposed, handed out again when the kit drops it. fade(grp, k) works.
// CANDIDATES FOR THE KIT (vfx.js): vgeo / vs / steps / fx2dMotif / swing.
const VG = new Map(), _vc = new THREE.Color(), _vw = new THREE.Color('#ffffff');
// a colour's stepped ramp, n tones from deep (0) to white-hot (n-1)
export function steps(hex, n = 4, hot = '#fffbea') {
  const out = []; for (let i = 0; i < n; i++) { const k = i / Math.max(1, n - 1); _vc.set(hex); if (k < .34) _vc.multiplyScalar(.55 + k * 1.3); else _vc.lerp(_vw.set(hot), (k - .34) * 1.1); out.push('#' + _vc.getHexString()); }
  return out;
}
export function vgeo(key, build) {
  let G = VG.get(key); if (G) return G;
  const pos = [], col = [], uv = [], nor = []; let pl = 'xy';
  const V = (x, y, hex) => { if (pl === 'xz') pos.push(x, 0, -y); else if (pl === 'yz') pos.push(0, y, x); else pos.push(x, y, 0); _vc.set(hex); col.push(_vc.r, _vc.g, _vc.b); uv.push(x * .5 + .5, y * .5 + .5); nor.push(0, 0, 1); };
  const B = {
    plane(p) { pl = p; return B; },
    tri(x0, y0, h0, x1, y1, h1, x2, y2, h2) { V(x0, y0, h0); V(x1, y1, h1); V(x2, y2, h2); return B; },
    quad(x0, y0, x1, y1, x2, y2, x3, y3, h0, h1 = h0) { B.tri(x0, y0, h0, x1, y1, h0, x2, y2, h1); B.tri(x0, y0, h0, x2, y2, h1, x3, y3, h1); return B; },
    // a band of an annulus from radius r0 to r1 between angles a0 and a1 (0 = +x, counter-clockwise); w(t) scales the thickness
    // along it (a crescent's taper); h0 inner colour, h1 outer
    ring(cx, cy, r0, r1, h0, h1 = h0, a0 = 0, a1 = TAU, n = 32, w = null, sy = 1) {
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, b0 = a0 + (a1 - a0) * t0, b1 = a0 + (a1 - a0) * t1, k0 = w ? w(t0) : 1, k1 = w ? w(t1) : 1;
        const m0 = (r0 + r1) / 2, d = (r1 - r0) / 2, i0 = m0 - d * k0, o0 = m0 + d * k0, i1 = m0 - d * k1, o1 = m0 + d * k1;
        const c0 = Math.cos(b0), s0 = Math.sin(b0) * sy, c1 = Math.cos(b1), s1 = Math.sin(b1) * sy;
        B.tri(cx + c0 * i0, cy + s0 * i0, h0, cx + c0 * o0, cy + s0 * o0, h1, cx + c1 * o1, cy + s1 * o1, h1);
        B.tri(cx + c0 * i0, cy + s0 * i0, h0, cx + c1 * o1, cy + s1 * o1, h1, cx + c1 * i1, cy + s1 * i1, h0);
      }
      return B;
    },
    // a disc in stepped tones: tones[0] at the rim ... tones[last] at the heart (concentric bands), sy squashes it (an almond)
    disc(cx, cy, r, tones, n = 32, sy = 1) {
      const k = tones.length;
      for (let j = 0; j < k; j++) { const ro = r * (1 - j / k), ri = r * (1 - (j + 1) / k), h = tones[j]; if (ri <= 1e-4) { for (let i = 0; i < n; i++) { const b0 = i / n * TAU, b1 = (i + 1) / n * TAU; B.tri(cx, cy, h, cx + Math.cos(b0) * ro, cy + Math.sin(b0) * ro * sy, h, cx + Math.cos(b1) * ro, cy + Math.sin(b1) * ro * sy, h); } } else B.ring(cx, cy, ri, ro, h, h, 0, TAU, n, null, sy); }
      return B;
    },
    // a star of n points (outer ro, inner ri), centre colour hc, tips he
    star(cx, cy, n, ro, ri, hc, he = hc, rot = 0) {
      for (let i = 0; i < n * 2; i++) { const b0 = rot + i / (n * 2) * TAU, b1 = rot + (i + 1) / (n * 2) * TAU, r0 = i % 2 ? ri : ro, r1 = i % 2 ? ro : ri;
        B.tri(cx, cy, hc, cx + Math.cos(b0) * r0, cy + Math.sin(b0) * r0, r0 === ro ? he : hc, cx + Math.cos(b1) * r1, cy + Math.sin(b1) * r1, r1 === ro ? he : hc); }
      return B;
    },
    // a pointed ray at angle a from r0 (base width w) to its tip at r1
    ray(cx, cy, a, r0, r1, w, h0, h1 = h0) { const c = Math.cos(a), s = Math.sin(a), px = -s * w / 2, py = c * w / 2; B.tri(cx + c * r0 + px, cy + s * r0 + py, h0, cx + c * r1, cy + s * r1, h1, cx + c * r0 - px, cy + s * r0 - py, h0); return B; },
    // a polygon fanned from its first point (convex or star-shaped from it)
    poly(pts, hex) { for (let i = 1; i + 1 < pts.length; i++) B.tri(pts[0][0], pts[0][1], hex, pts[i][0], pts[i][1], hex, pts[i + 1][0], pts[i + 1][1], hex); return B; },
    // a thick segment, its width w0 at the start and w1 at the end (a taper), colours along it
    seg(x0, y0, x1, y1, w0, w1, h0, h1 = h0) { const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L; return B.quad(x0 + nx * w0 / 2, y0 + ny * w0 / 2, x0 - nx * w0 / 2, y0 - ny * w0 / 2, x1 - nx * w1 / 2, y1 - ny * w1 / 2, x1 + nx * w1 / 2, y1 + ny * w1 / 2, h0, h1); },
  };
  build(B);
  G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  G.computeBoundingSphere(); G.userData.cached = true; VG.set(key, G); return G;
}
const POOLV = new Map();
export function vs(key, build, o = {}) {
  const k = key + '|' + (o.lift ?? .14) + (o.flat ? 'f' : '') + (o.z ? 'z' : '');
  let list = POOLV.get(k); if (!list) POOLV.set(k, (list = []));
  let grp = null;
  for (let i = 0; i < list.length; i++) if (!list[i].parent) { grp = list[i]; break; }
  if (!grp) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
    m.userData.own = false; pxify(m, PX.flat, 0, o.lift ?? .14); if (SMOOTH.on) pxSmooth(m); // (Phase C: smooth light, no steps, no dither)
    const mesh = new THREE.Mesh(vgeo(key, build), m); mesh.renderOrder = o.order ?? 8; mesh.frustumCulled = false;
    grp = new THREE.Group(); grp.add(mesh); grp.userData.mats = [m]; grp.userData.inner = mesh; grp.rotation.order = 'YXZ';
    if (o.z) mesh.rotation.y = -PI / 2;
    if (o.flat) mesh.rotation.x = -PI / 2;
    if (list.length < 16) list.push(grp);
  }
  grp.userData.op = o.opacity ?? 1; grp.userData.inner.scale.setScalar(o.r ?? 1);
  grp.position.set(0, 0, 0); grp.rotation.set(0, 0, 0); grp.scale.set(1, 1, 1); grp.visible = true; grp.quaternion.identity();
  setOpacity(grp, grp.userData.op);
  return grp;
}
// burst(c, P, o): a ray starburst (the old ultimates' moment: twelve rays round a white-hot heart) that snaps open and fades;
// camera-facing, or o.flat on the ground; o.col, o.r (m), o.life, o.spin
const BURST_V = (col) => (B) => { const T = steps(col, 4); for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .1, i % 2 ? .6 : 1, i % 2 ? .13 : .22, T[i % 2 ? 1 : 2], T[3]); B.disc(0, 0, .28, [T[2], T[3], '#ffffff'], 18); };
// Phase C (Roy 18.11, option 2: soft glow): with SMOOTH on, glow.js's glowBurst in the same colour and reach: a camera burst a flare
// with ray sparks (more rays the bigger it is: an ultimate's gold ray burst), a flat one its ring and ground light
export function burst(c, P, o = {}) {
  if (SMOOTH.on) { const r = o.r ?? 3, col = o.col || '#ffd24a', tier = o.tier || (c.e ? tierOf(c) : 'mid');
    return o.flat ? glowBurst(c, { x: P.x, y: P.y + .3, z: P.z }, { color: col, size: Math.min(2.6, .6 + r * .25), r, rays: r >= 5 ? 10 : 0, n: Math.round(6 + r * 2), tier })
      : glowBurst(c, P, { color: col, size: Math.min(3.4, r * .7), r: r * .7, rays: Math.round(Math.min(16, r * 3)), n: Math.round(8 + r * 2), tier }); }
  const col = o.col || '#ffd24a', m = vs('burst' + col, BURST_V(col), { lift: .1, order: o.order ?? 9 }), inner = m.userData.inner, r = o.r ?? 3, life = o.life ?? .35, spin = o.spin ?? .7;
  m.position.set(P.x, P.y, P.z); if (o.flat) m.rotation.set(-PI / 2, 0, 0);
  return c.kit.add(m, life, (e, k, dt, cam) => { if (cam && !o.flat) m.quaternion.copy(cam.quaternion); inner.scale.setScalar(r * (.3 + .7 * (1 - (1 - Math.min(1, k * 2.4)) ** 2))); inner.rotation.z = spin * e.t; fade(m, k < .5 ? 1 : (1 - k) / .5); });
}
// a sight reticle: a ring with four ticks pointing in (Steady Hand's, Mythic Precision's)
// Arcadian Judgment's edge: a thin bright ring with 24 leaf ticks pointing in (smooth; the area's edge at the scale given)
const GROVE_V = (B) => { const T = steps('#6ad88a', 4, '#f0ffd0'); B.ring(0, 0, .975, 1, T[2], T[3], 0, TAU, 96); B.ring(0, 0, .93, .95, T[1], T[2], 0, TAU, 96);
  for (let i = 0; i < 24; i++) B.ray(0, 0, i / 24 * TAU, .97, .89, .035, T[2], T[3]); };
export const RETICLE_V = (col, hot = '#fffbe8') => (B) => { const T = steps(col, 4, hot); B.ring(0, 0, .78, 1, T[1], T[3], 0, TAU, 40); for (let i = 0; i < 4; i++) B.ray(0, 0, i * PI / 2 + PI / 4, 1.12, .5, .2, T[2], T[3]); };
// a few of fx2d.js's hand-drawn motifs in a palette of the skill's own ({ W light, H colour, E dark }): q where, d outward
// direction ({x, z}), s size, w delay in beats; kinds: fx2d.js motif() (star, rays, spark, ember, twinkle, streak, shard, puff, rune...)
const MOTIF_COL = { star: '#fff0b0', rays: '#ffd060', twinkle: '#e8f0ff', spark: '#ffd890', ember: '#ff9a40', shard: '#d8e0f0', drop: '#8af07a', leaf: '#8ad86a', rune: '#c8a8ff', puff: '#c8c0b8' };
export function fx2dMotif(c, kind, q, d, s = 1, w = 0, pal = null) {
  if (SMOOTH.on) { // (Phase C: the 2D layer draws nothing for a v4 cast: its motifs as glow, in the palette's colour)
    const color = pal ? (pal.H || pal.W || pal.S || Object.values(pal)[0]) : MOTIF_COL[kind] || '#ffd890', delay = (w || 0) / 12, dir = d && (d.x || d.z) ? d : null;
    if (kind === 'star' || kind === 'rays' || kind === 'twinkle' || kind === 'rune') return glowDot(c, q, { color, size: .55 * s, life: .3, delay, flare: true });
    if (kind === 'puff' || kind === 'dust') return glowSmoke(c, q, { n: 2, force: true, delay, size: .35 * s });
    return glowSparks(c, q, { color, n: 4, dir, spread: dir ? 1.2 : PI * 2, speed: 4 * s, up: kind === 'drop' ? 3.5 : 2, delay, life: .4 }); }
  const X = c.g?.fx2d; if (!X?.on) return null; X.build();
  const cur = X.cur, tok = X.tok; if (pal) X.cur = X.palRow(pal); X.tok = null;
  let e = null; try { e = X.motif(kind, q, d || { x: 0, z: 0 }, s, w); } finally { X.cur = cur; X.tok = tok; }
  return e;
}
// swing(c, P, yaw, o): a smooth swept blade arc (the old weapon arcs: a crescent band, white-hot at its edge, tapering at both
// ends) round P in the swing's own plane: o.r its radius (m), o.arc its sweep (rad), o.th its thickness (of r), o.col its colour,
// o.tilt the plane laid back from level (0 = a level sweep, PI/2 = upright), o.roll the plane turned about the facing (a diagonal
// cut), o.dir +1 / -1 the way it sweeps, o.life, o.y0 a lift. One pooled model, one draw (batched with the pooled voxels).
export function swing(c, P, yaw, o = {}) {
  if (SMOOTH.on) { const r = o.r ?? 1.8, tilt = o.tilt ?? 0, col = vivid(c, o.col || '#c8a8ff'); // (Phase C: glow.js's glowArc, the same reach, sweep, plane and colour)
    if (!arcGate(c, 1)) { arcSpark(c, P, yaw, col, r, o.delay || 0); return null; }
    return glowArc(c, P, yaw, { r0: r * (1 - (o.th ?? .32)) * .55, r1: r, span: o.arc ?? 2.2, dir: (o.dir ?? 1) < 0 ? -1 : 1, roll: (o.roll ?? 0) + (tilt > .8 ? PI / 2 : 0), lift: .25,
      color: col, thick: Math.max(.9, (o.th ?? .32) * 3.6), head: Math.min(.2, (o.life ?? .22) * .6), life: Math.max(.35, (o.life ?? .22) * 1.8), delay: o.delay, n: o.n }); }
  const arc = o.arc ?? 2.2, th = o.th ?? .32, col = o.col || '#c8a8ff', T = steps(col, 4, o.hot), key = 'sw' + arc.toFixed(2) + th + col + (o.hot || '');
  const m = vs(key, (B) => { B.plane('xz'); const a0 = -PI / 2 - arc / 2, a1 = -PI / 2 + arc / 2, w = (t) => Math.pow(Math.sin(PI * Math.min(1, t * 1.08)), .55);
    B.ring(0, 0, 1 - th, 1 - th * .55, T[0], T[1], a0, a1, 28, w); B.ring(0, 0, 1 - th * .55, 1 - th * .18, T[1], T[2], a0, a1, 28, w); B.ring(0, 0, 1 - th * .18, 1, T[3], T[3], a0, a1, 28, w); }, { lift: o.lift ?? .1, order: o.order ?? 9 });
  const inner = m.userData.inner, r = o.r ?? 1.8, dir = o.dir ?? 1, life = o.life ?? .22, s0 = o.s0 ?? .8;
  m.position.set(P.x, P.y + (o.y0 || 0), P.z); m.rotation.set(o.tilt ?? 0, yaw, o.roll ?? 0);
  return c.kit.add(m, life, (e, k) => { const q = 1 - (1 - Math.min(1, k * 1.6)) ** 2; inner.rotation.y = dir * (q - .55) * (o.sweep ?? 1.1); inner.scale.setScalar(r * (s0 + (1 - s0) * q)); fade(m, k < .45 ? 1 : (1 - k) / .55); });
}

// ------------------------------------------------------------------------------------------------ voxel masks
// an arrow, nose to +x: F fletching, S shaft, H head (palettes per skill)
const ARROW = ['FF.......H.', '.FSSSSSSSHH', 'FF.......H.'];
const NEEDLE = ['SSSSSSSSSSW'];
const THORN_ARROW = ['FF.t...t...H.', '.FSSSSSSSSSHH', 'FF...t...t.H.'];
const VIPER = ['..........GGG...', 'FF.......GGGYG...', '.FSSSSSSSGGGGGGRR', 'FF.......GGGGGG..', '..........GGG...'];
// a falcon stooping, seen from above (laid flat), its beak on the bottom row (so it flies nose first: flat turns the top to -z)
const FALCON = ['.....T.T.....', '....TTTTT....', '.....BBB.....', 'W...BBBBB...W', 'WW.WBBBBBW.WW', '.WWWWBBBWWWW.', '..WWWBKBWWW..', '.....BBB.....', '......Y......'];
const FALCON_PAL = { W: '#e8c070', B: '#fff0c0', T: '#a87838', Y: '#ffb020', K: '#14100c' };
// a fox's mask, seen from the front (Fox Mark)
const FOX = ['O.......O', 'OO.....OO', 'OOOOOOOOO', 'OWOOOOOWO', 'OKWOOOWKO', '.OOWWWOO.', '..OWWWO..', '...WKW...'];
const FOX_PAL = { O: '#ff7a1a', W: '#fff2d8', K: '#1a0c06' };
// the hunter's eye
const EYE = ['....GGGGG....', '..GGWWWWWGG..', '.GWWWIIIWWWG.', 'GWWWIIKIIWWWG', '.GWWWIIIWWWG.', '..GGWWWWWGG..', '....GGGGG....'];
const EYE_PAL = { G: '#2a5a1a', W: '#e8f4d0', I: '#5ad83a', K: '#0a1406' };
// a hawk seen from above, head to the top (laid flat)
const HAWK = ['......Y......', '.....BBB.....', 'WWW..BBB..WWW', '.WWWWBBBWWWW.', '..WWWBBBWWW..', '.....BBB.....', '....TTTTT....', '.....T.T.....'];
const HAWK_PAL = { W: '#a87a48', B: '#6a4a2a', Y: '#ffd040', T: '#e8dcc0' };
// golden eagle wings, from behind (Eagle Oath)
const WINGS = ['GG...............GG', 'GGG.............GGG', '.GGGG.........GGGG.', '.GGGGG.......GGGGG.', '..GGGGGG...GGGGGG..', '..YYGGGGG.GGGGGYY..', '...YYGGG...GGGYY...', '....YY.......YY....'];
const WINGS_PAL = { G: '#ffcf4a', Y: '#fff2b0' };
// a crescent blade laid flat (Crescent Shot), its horns to +x
const CRESCENT = ['...WWWW...', '.WWBB.....', 'WWB.......', 'WB........', 'WB........', 'WWB.......', '.WWBB.....', '...WWWW...'];
const CRESCENT_PAL = { W: '#f0f8ff', B: '#8ac8ff' };
// the moon (Moonfall Barrage)
const MOON = ['....MMMMM....', '..MMMMMMMMM..', '.MMMCCMMMMMM.', '.MMMCCMMMCMM.', 'MMMMMMMMMMMMM', 'MMCMMMMMMMMMM', 'MMMMMMMCCMMMM', '.MMMMMMCCMMM.', '.MMMMMMMMMMM.', '..MMMMMMMMM..', '....MMMMM....'];
const MOON_PAL = { M: '#e8f0ff', C: '#a8b8d8' };
// a spirit archer of Arcadia, side view facing +x, bow raised
const SPIRIT = ['...HHH.....', '...HHH..B..', '....T...BB.', '..TTTTTSSB.', '..TTTTT..B.', '...TTT..BB.', '...TTT..B..', '...T.T.....', '..TT.TT....', '..T...T....'];
const SPIRIT_PAL = { H: '#c8ffd0', T: '#6ad88a', B: '#e8ffb0', S: '#ffffff' };
const ACORN = ['..BB..', '.CCCC.', 'CCCCCC', '.AAAA.', '.AAAA.', '..AA..'];
const ACORN_PAL = { B: '#4a3018', C: '#7a5228', A: '#c8903a' };
const ROOT = ['..R..', '..R..', '.RR..', '.RRR.', 'RRRR.', 'RRRRR'];
const ROOT_PAL = { R: '#6a4a24' };
const BUD = ['..P..', '.PPP.', 'PPWPP', '.PPP.', '..G..', '.GGG.'];
const BUD_PAL = { P: '#ff7ab8', W: '#fff0a0', G: '#3a9a3a' };
const THORN = ['GG...', 'GGGGT', 'GG...'];
const THORN_PAL = { G: '#3a8a2a', T: '#e8ffb0' };
const BEAM = ['YYYYYYYYYYYYYYYY'];

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Each voxel mask above has a smooth twin here (vgeo builders, unit size: x from -1 to 1 along the mask's width): voxelTwin(key, MASK,
// pal, o) is pv's drop-in (same o.z / o.flat / o.opacity, the same size as the mask at o.px), so the pieces keep their flight,
// timing and animation and only their look changes. A mask with no twin falls back to pv.
const both = (B, f) => { for (const pl of ['xy', 'xz']) { B.plane(pl); f(); } B.plane('xy'); }; // (a thin piece drawn in two crossed planes: it reads from any side)
const ARROW_V = (P) => (B) => both(B, () => {
  B.seg(-.95, 0, .6, 0, .075, .06, P.S, P.S); B.tri(.5, .22, P.H, 1.02, 0, '#ffffff', .5, -.22, P.H); B.tri(.5, .11, P.H, 1.02, 0, '#ffffff', .5, -.11, '#ffffff');
  B.poly([[-.72, 0], [-.98, .24], [-1.08, .24], [-.92, 0]], P.F); B.poly([[-.72, 0], [-.92, 0], [-1.08, -.24], [-.98, -.24]], P.F);
});
const NEEDLE_V = (P) => (B) => both(B, () => { B.seg(-1, 0, .7, 0, .05, .09, P.S, P.S); B.tri(.7, .07, P.S, 1.04, 0, P.W, .7, -.07, P.S); B.seg(.1, 0, .8, 0, .03, .05, P.W, P.W); });
const THORN_ARROW_V = (P) => (B) => { ARROW_V(P)(B); both(B, () => { for (const x of [-.45, -.1, .25]) { B.tri(x - .07, .03, P.t, x + .02, .2, '#e8ffb0', x + .07, .03, P.t); B.tri(x + .1, -.03, P.t, x + .2, -.2, '#e8ffb0', x + .25, -.03, P.t); } }); };
const VIPER_V = (P) => (B) => both(B, () => {
  B.seg(-.95, 0, .3, 0, .08, .08, P.S, P.S); B.poly([[-.72, 0], [-.98, .26], [-1.08, .26], [-.92, 0]], P.F); B.poly([[-.72, 0], [-.92, 0], [-1.08, -.26], [-.98, -.26]], P.F);
  B.disc(.62, 0, .34, [P.F, P.G, P.G], 16, .62); B.disc(.86, 0, .12, [P.G], 10, .9); B.disc(.66, .1, .06, [P.Y], 8); B.disc(.66, -.1, .06, [P.Y], 8);
  B.tri(.96, .02, P.R, 1.12, .1, P.R, 1.06, 0, P.R); B.tri(.96, -.02, P.R, 1.06, 0, P.R, 1.12, -.1, P.R);
});
// a bird seen from above, its beak at -y (laid flat it flies nose first): W wings, B body, T tail, Y beak, K eye
const BIRD_V = (P) => (B) => {
  const W = steps(P.W, 3);
  for (const s of [1, -1]) { B.poly([[.12 * s, .18], [.55 * s, .32], [1 * s, .12], [.82 * s, -.02], [.5 * s, -.06], [.12 * s, -.16]], W[1]); B.poly([[.5 * s, .26], [1 * s, .12], [.82 * s, -.02], [.55 * s, .06]], W[2]); B.seg(.15 * s, .14, .9 * s, .1, .05, .02, W[0], W[0]); }
  B.poly([[0, .58], [-.2, .34], [-.12, .3], [.12, .3], [.2, .34]], P.T); B.disc(0, .02, .24, [P.T, P.B, P.B], 14, 1.9); B.disc(0, -.36, .13, [P.B], 10); B.tri(-.06, -.44, P.Y, 0, -.6, P.Y, .06, -.44, P.Y);
};
// a fox's mask from the front (O fur, W cheeks, K eyes and nose)
const FOX_V = (P) => (B) => {
  const O = steps(P.O, 3);
  B.poly([[0, -.95], [-.72, .05], [-.9, .62], [-.62, .4], [0, .52], [.62, .4], [.9, .62], [.72, .05]], O[1]);
  B.tri(-.9, .62, O[0], -.78, 1.02, O[2], -.5, .45, O[1]); B.tri(.9, .62, O[0], .5, .45, O[1], .78, 1.02, O[2]);
  B.tri(-.78, .9, P.K, -.68, .62, P.K, -.6, .6, P.K); B.tri(.78, .9, P.K, .6, .6, P.K, .68, .62, P.K);
  B.poly([[0, -.95], [-.42, -.2], [-.66, .02], [-.2, -.05], [0, .05], [.2, -.05], [.66, .02], [.42, -.2]], P.W);
  B.poly([[-.52, .2], [-.22, .14], [-.3, .28]], P.K); B.poly([[.52, .2], [.3, .28], [.22, .14]], P.K); B.disc(0, -.82, .1, [P.K], 8);
};
// an eye (G lid, W white, I iris, K pupil)
const EYE_V = (P) => (B) => { B.disc(0, 0, 1, [P.G, P.W, P.W], 28, .5); B.disc(0, 0, .44, steps(P.I, 3), 20, .95); B.disc(0, 0, .17, [P.K], 12, 1.3); B.disc(-.12, .14, .07, ['#ffffff'], 8); };
// golden wings from behind (G feathers, Y tips): five feathers a side fanned up and out
const WINGS_V = (P) => (B) => { for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const a = (s > 0 ? 0 : PI) + s * (.18 + i * .2), L = .62 + i * .1; B.ray(.08 * s, -.5, a, .05, L + .3, .26 - i * .02, P.G, i > 2 ? P.Y : '#fff8d8'); } B.disc(0, -.5, .16, [P.G, P.Y], 10); };
// a crescent blade laid flat, its horns to +x (W edge, B face)
const CRESC_V = (P) => (B) => { const w = (t) => Math.pow(Math.sin(PI * t), .7); B.ring(.2, 0, .45, 1, P.B, P.W, PI / 2 + .05, 3 * PI / 2 - .05, 24, w); B.ring(.2, 0, .8, 1, P.W, '#ffffff', PI / 2 + .05, 3 * PI / 2 - .05, 24, w); };
// the moon: pale stepped tones to a white heart, a few soft maria (M face, C maria)
const MOON_V = (P) => (B) => { B.disc(0, 0, 1, [P.C, ...steps(P.M, 4).slice(1)], 40); B.disc(-.28, .3, .2, [P.C, P.C], 14); B.disc(.34, .12, .14, [P.C], 12); B.disc(.1, -.38, .18, [P.C, P.C], 14); B.ring(0, 0, .93, 1, '#ffffff', P.M, 0, TAU, 40); };
// a spirit hunter, side view facing +x, bow raised (H head, T body, B bow, S string)
const SPIRIT_V = (P) => (B) => {
  B.disc(-.3, .74, .17, [P.T, P.H], 12); B.poly([[-.3, .54], [-.56, .3], [-.5, -.3], [-.1, -.3], [-.04, .3]], P.T);
  B.seg(-.4, -.3, -.6, -1, .12, .08, P.T, P.T); B.seg(-.22, -.3, -.05, -1, .12, .08, P.T, P.T); B.seg(-.1, .4, .42, .36, .1, .08, P.T, P.H);
  B.ring(.18, .36, .5, .6, P.B, '#ffffff', -1.05, 1.05, 14); B.seg(.45, -.1, .45, .82, .03, .03, P.S, P.S);
};
const ACORN_V = (P) => (B) => { B.disc(0, -.15, .62, steps(P.A, 3), 18, 1.25); B.disc(0, .36, .66, [P.B, P.C, P.C], 18, .55); B.seg(0, .6, .05, 1, .12, .08, P.B, P.B); };
const ROOT_V = (P) => (B) => { const R = steps(P.R, 3); B.seg(.1, -1, -.05, -.1, .5, .3, R[0], R[1]); B.seg(-.05, -.1, .12, .55, .3, .16, R[1], R[2]); B.seg(.12, .55, -.05, 1, .16, .02, R[2], R[2]); B.seg(0, -.45, .5, -.15, .16, .03, R[1], R[2]); };
const BUD_V = (P) => (B) => { B.seg(0, -1, 0, -.1, .14, .1, P.G, P.G); B.poly([[0, -.55], [.45, -.75], [.2, -.45]], P.G); for (let i = 0; i < 5; i++) { const a = PI / 2 + (i - 2) * .55; B.ray(0, .05, a, 0, .85 - Math.abs(i - 2) * .1, .5, P.P, '#ffd0e8'); } B.disc(0, .12, .2, [P.W], 10); };
const THORN_V = (P) => (B) => both(B, () => { B.tri(-1, .3, P.G, 1, 0, P.T, -1, -.3, P.G); B.tri(-1, .14, P.T, .4, 0, P.T, -1, -.14, P.T); });
const BEAM_V = (P) => (B) => both(B, () => { const Y = P.Y; B.seg(-1, 0, 1, 0, .15, .15, steps(Y, 3)[0], Y); B.seg(-1, 0, 1, 0, .07, .07, '#ffffff', '#ffffff'); });
// Sunbeam Bolt's beam (wider than the mask's one row: a shaft of sunlight, gold round a white-hot core)
const SUNBEAM_V = (B) => both(B, () => { B.seg(-1, 0, 1, 0, .5, .5, '#e8901a', '#ffc040'); B.seg(-1, 0, 1, 0, .3, .3, '#ffe070', '#fff2a0'); B.seg(-1, 0, 1, 0, .12, .12, '#ffffff', '#ffffff'); });
// mask -> [its twin, its size over the mask's (1: the twin's -1..1 spans the mask's longer side; the arrows a third longer, to read from
// the far default camera)]
export const TWIN = new Map([[ARROW, [ARROW_V, 1.3]], [NEEDLE, [NEEDLE_V, 1.2]], [THORN_ARROW, [THORN_ARROW_V, 1.3]], [VIPER, [VIPER_V, 1.3]], [FALCON, [BIRD_V, 1]], [HAWK, [BIRD_V, 1]],
  [FOX, [FOX_V, 1]], [EYE, [EYE_V, 1]], [WINGS, [WINGS_V, 1]], [CRESCENT, [CRESC_V, 1]], [MOON, [MOON_V, 1]], [SPIRIT, [SPIRIT_V, .9]], [ACORN, [ACORN_V, 1]],
  [ROOT, [ROOT_V, .8]], [BUD, [BUD_V, .85]], [THORN, [THORN_V, 1]], [BEAM, [BEAM_V, 1]]]);
const _pk = new WeakMap();
// a mask's main colour (its most used cell's palette colour), for vfx.js lightProp: a mask with no smooth twin of its own is
// drawn as one smooth lit shape of its outline (v4look B, coordinator's shared helper), never as voxels; cast time, cached
const _mainCol = new Map();
export function mainCol(rows, pal) {
  let m = _mainCol.get(rows); if (!m) _mainCol.set(rows, (m = new Map()));
  let c = m.get(pal); if (c) return c;
  const n = {}; for (const r of rows) for (const ch of r) if (pal[ch]) n[ch] = (n[ch] || 0) + 1;
  let best = null; for (const k in n) if (!best || n[k] > n[best]) best = k;
  m.set(pal, (c = best ? pal[best] : '#ffd890')); return c;
}
export function voxelTwin(key, rows, pal, o = {}) {
  const T = TWIN.get(rows); if (!T) { const m = lightProp(key, rows, mainCol(rows, pal), o); m.userData.gcol = palColor(pal); return m; }
  let pk = _pk.get(pal); if (!pk) _pk.set(pal, (pk = Object.values(pal).join('')));
  const r = Math.max(rows[0].length, rows.length) * (o.px ?? .06) / 2 * T[1];
  const m = vs('v' + key + pk, T[0](pal), { z: o.z, flat: o.flat, opacity: o.opacity ?? 1, r, order: o.order, lift: o.lift }); m.userData.gcol = palColor(pal); return m;
}

// ------------------------------------------------------------------------------------------------ shared archer sounds
const TWANG = (f0, v = .3) => (A, t) => { A.tone(t, { w: 'triangle', fc: [[0, f0], [.12, f0 * .7]], a: .002, d: .14, v: v * .5 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2400], [.1, 900]], a: .001, d: .08, v }); };
const THUD = (v = .5) => (A, t) => { A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v }); A.tone(t, { fc: [[0, 220], [.06, 110]], d: .07, v: v * .5 }); };

// ------------------------------------------------------------------------------------------------ the skills
export default withAura({
  // ================================================================ job 1 · Arcadian Hunter
  // ---- Split Fletching (STRIKE, 10): two ash arrows loosed together at a narrow angle, their split green fletching fanning
  'SKL-040': {
    e: { tgt: 'proj', range: 18, speed: 40, cap: 1, los: true, anim: 'bowshot', dur: .5, el: 'physical', tags: ['physical', 'arrow', 'projectile', 'single'],
      hits: [{ at: .26, beu: .75, n: 2, every: 0, travel: true }], cost: 11, cd: 3,
      desc: L('שני חצים נורים יחד בזווית צרה. מול אויב קרוב שניהם פוגעים בו.', 'Two arrows loosed together at a narrow angle. At a near foe both strike it.', 'Dos flechas disparadas a la vez en un ángulo estrecho. A un enemigo cercano lo alcanzan las dos.') },
    run(c) {
      play('sv4_040_draw', .7);
      const pal = { F: '#7ad86a', S: '#d8c49a', H: '#e8ecf0' };
      runStd(c, {
        launch(c, from, dir, i) {
          if (!i) { play('sv4_040_loose'); fl(c, from, { color: '#b8f0a8', r: .55, life: .12 }); }
          const m = voxelTwin('a040', ARROW, pal, { z: true, px: .08 }); m.position.set(from.x, from.y + (i ? .07 : -.07), from.z);
          const ent = c.kit.add(m, 1);
          tr(c, () => (ent.dead ? null : m.position), { color: i ? '#a8f098' : '#ffffff', size: .045, life: .2, dur: .7, every: .014, gc: '#c8f08a', glowOnly: true });
          return ent;
        },
        contact(c, P, foe, wall, i) {
          fl(c, P, { color: '#c8f0b8', r: foe ? .75 : .5, life: .14 });
          if (foe && !i) { c.kit.debris(P, { n: 4, colors: ['#7ad86a', '#e8e0c8'], size: .05, speed: 2.2, up: 2, life: .45 }); play('sv4_040_hit'); }
        },
      });
    },
    sfx: {
      sv4_040_draw: { rv: .1, f(A, t) { A.crinkle(t, .16, .18, 1400, 1.4); } },
      sv4_040_loose: { rv: .15, f(A, t) { TWANG(420)(A, t); TWANG(520, .24)(A, t + .03); } },
      sv4_040_hit: { rv: .15, f: THUD(.45) },
    },
  },

  // ---- Falcon Shot (STRIKE, 13): the arrow becomes a falcon that climbs, wheels and stoops on her MARKED quarry (any foe if
  // none is marked): it never misses the one it chose
  'SKL-047': {
    e: { tgt: 'mark', range: 22, cap: 1, los: true, anim: 'bowshot', dur: .62, el: 'wind', tags: ['physical', 'arrow', 'single', 'homing'],
      hits: [{ at: .62, beu: 1.6 }], cost: 14, cd: 4,
      desc: L('החץ הופך לבז שמתרומם ועט על הטרף המסומן (או על האויב שמולך). הוא לא מחטיא את מי שבחר.', 'The arrow turns into a falcon that climbs and stoops on your marked prey (or the foe ahead). It never misses the one it chose.', 'La flecha se convierte en un halcón que asciende y cae en picado sobre tu presa marcada (o el enemigo de delante). Nunca falla a quien elige.') },
    run(c) {
      const g = c.g, p = c.p;
      const tg = foeAhead(c, 22, (f) => f.marked > now(g)); if (tg) c.tgt = tg;
      play('sv4_040_draw', .6);
      c.at(.24, null, () => {
        const a = bow(p), t = alive(c.tgt) ? c.tgt : null, b = t ? chest(t) : at(p, p.facing, 14, 1);
        play('sv4_047_cry', .8); play('sv4_040_loose', .6);
        const m = voxelTwin('falcon', FALCON, FALCON_PAL, { flat: true, px: .16 });
        const mid = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + 3.2, z: (a.z + b.z) / 2 };
        // two legs: the climb (to the side, wheeling) then the stoop, steep and fast
        fly(c, m, a, mid, .22, { h: .6 });
        c.at(.47, null, () => { const m2 = voxelTwin('falcon', FALCON, FALCON_PAL, { flat: true, px: .16 }); const tt = alive(c.tgt) ? chest(c.tgt) : b; fly(c, m2, mid, tt, .15, {}); tr(c, () => (m2.parent ? m2.position : null), { color: '#ffd890', size: .07, life: .25, dur: .2, every: .01 }); });
        tr(c, () => (m.parent ? m.position : null), { color: '#e8c890', size: .06, life: .3, dur: .25, every: .015 });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? chest(f) : ctr;
          fl(c, P, { color: '#ffe0a0', r: 1.1, life: .18 });
          c.kit.debris(P, { n: 6, colors: ['#c89858', '#8a6a3a', '#fff2d8'], size: .07, speed: 2.4, up: 3, life: .7, gravity: 6 });
          if (f) { play('sv4_047_hit'); g.hitstop?.(.03); }
        },
      });
    },
    sfx: {
      sv4_047_cry: { rv: .3, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 2600], [.08, 3400], [.22, 2200]], a: .01, d: .24, v: .05, filt: ['bandpass', 3000, 4] }); } },
      sv4_047_hit: { rv: .2, f(A, t) { THUD(.5)(A, t); A.crinkle(t, .2, .2, 2600, 1.2); } },
    },
  },

  // ---- Steady Hand (BUFF, 17): she breathes out and her hands go still: a reticle closes on her; her blows land 15% harder for 10 s
  'SKL-042': {
    e: { tgt: 'self', anim: 'fate', dur: .55, el: 'light', tags: ['buff'], buff: { power: .15, dur: 10, group: 'arc_steady', rank: 1 }, cost: 18, cd: 20,
      desc: L('נשיפה ארוכה, והידיים מתייצבות: כוח ההתקפה עולה ב-15% למשך 10 שניות.', 'A long breath out and your hands go still: your attack power rises by 15% for 10 s.', 'Una larga exhalación y tus manos se quedan quietas: tu poder de ataque sube un 15 % durante 10 s.') },
    run(c) {
      const p = c.p;
      play('sv4_042_breath', .8);
      const rt = vs('ret042', RETICLE_V('#e8b048'), { lift: .1 }), ri = rt.userData.inner; // (the reticle closing, at her hands: v4look B, smooth, was a ring decal)
      c.kit.add(rt, .5, (e, k, dt, cam) => { rt.position.set(p.pos.x, p.pos.y + 1.2, p.pos.z); if (cam) rt.quaternion.copy(cam.quaternion); ri.scale.setScalar(2.4 - 1.95 * (1 - (1 - k) ** 2)); ri.rotation.z = k * 1.4; fade(rt, k > .8 ? (1 - k) / .2 : 1); });
      // (v4look B: the closing shock ring went: the reticle above closes the same way, in budget in a crowd)
      runStd(c, { buffAt: .4, buff(c) {
        const h = at(p, p.facing, .45, 1.2);
        fl(c, h, { color: '#fff0c0', r: .9, life: .22, glowOnly: true }); // (Phase C: the glow flare alone, three draws with glowp)
        c.kit.groundMark(p.pos, { kind: 'sigil', r: .9, color: '#e8c070', life: .9, grow: .2 });
        play('sv4_042_lock', .8);
      } });
    },
    sfx: {
      sv4_042_breath: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 900], [.4, 400]], a: .08, d: .3, v: .2 }); } },
      sv4_042_lock: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', f: 660, a: .004, d: .4, v: .07 }); A.tone(t, { w: 'sine', f: 990, a: .004, d: .3, v: .03 }); A.crk(t, .03, 400, .2, 3000); } },
    },
  },

  // ---- Hunter's Eye (BUFF, 22): a green hunter's eye opens over her head and looks out: +15% critical chance for 10 s
  'SKL-045': {
    e: { tgt: 'self', anim: 'gaze', dur: .5, el: 'poison', tags: ['buff', 'crit'], buff: { crit: .15, dur: 10, group: 'arc_eye', rank: 1 }, cost: 20, cd: 22,
      desc: L('עין צייד ירוקה נפתחת מעל הראש: סיכוי הפגיעה הקריטית עולה ב-15% למשך 10 שניות.', 'A green hunter\'s eye opens over your head: your critical chance rises by 15% for 10 s.', 'Un ojo verde de cazador se abre sobre tu cabeza: tu probabilidad de crítico sube un 15 % durante 10 s.') },
    run(c) {
      const p = c.p;
      play('sv4_045_open', .8);
      const eye = voxelTwin('eye', EYE, EYE_PAL, { px: .13 });
      c.kit.add(eye, 1.1, (e, k, dt, cam) => {
        const o = Math.min(1, e.t / .18); eye.position.set(p.pos.x, p.pos.y + 2.75 + e.t * .25, p.pos.z);
        if (cam) eye.quaternion.copy(cam.quaternion);
        eye.scale.set(1 + (1 - o) * .3, Math.max(.05, o * (e.t > .55 && e.t < .63 ? .2 : 1)), 1); // (it opens, blinks once)
        fade(eye, k > .7 ? (1 - k) / .3 : 1);
      });
      runStd(c, { buffAt: .2, buff(c) {
        c.kit.shock(p.pos, { color: '#3a9a2a', r0: .4, r1: 1.5, life: .35, opacity: .8 });
      } });
    },
    sfx: {
      sv4_045_open: { rv: .35, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.3, 495]], a: .05, d: .35, v: .07 }); A.nz(t + .18, { type: 'highpass', f: 5000, a: .002, d: .1, v: .1 }); } },
    },
  },

  // ---- Fox Mark (DEBUFF, 27): a fox-fire wisp runs weaving to the foe; a fox's mask burns over its head: it takes +25% damage
  // from everyone for 10 s
  'SKL-043': {
    e: { tgt: 'mark', range: 22, cap: 1, los: true, anim: 'throw', dur: .5, el: 'fire', tags: ['physical', 'single', 'mark'],
      hits: [{ at: .45, beu: .5 }], cc: [{ k: 'mark', dur: 10 }], cost: 18, cd: 3,
      desc: L('להבת שועל רצה בזיגזג אל הטרף ומסמנת אותו: הוא מקבל 25% יותר נזק מכל מקור למשך 10 שניות.', 'A fox-fire wisp runs weaving to the prey and marks it: it takes 25% more damage from every source for 10 s.', 'Un fuego fatuo de zorro corre zigzagueando hasta la presa y la marca: recibe un 25 % más de daño de toda fuente durante 10 s.') },
    run(c) {
      const p = c.p, g = c.g;
      const tg = foeAhead(c, 22); if (tg) c.tgt = tg;
      play('sv4_043_yip', .7);
      c.at(.16, null, () => {
        const a = at(p, p.facing, .7, 1.1), t = alive(c.tgt) ? c.tgt : null, b = t ? chest(t) : at(p, p.facing, 10, 1);
        const wisp = c.kit.core(a, { color: '#ff8a2a', r: .16, life: .3 });
        const perp = { x: Math.cos(p.facing), z: -Math.sin(p.facing) };
        c.kit.add(null, .29, (e) => { const q = Math.min(1, e.t / .29), w = Math.sin(q * PI * 3) * .9 * (1 - q); wisp.obj.position.set(a.x + (b.x - a.x) * q + perp.x * w, a.y + (b.y - a.y) * q + Math.sin(q * PI) * .5, a.z + (b.z - a.z) * q + perp.z * w); });
        tr(c, () => (wisp.dead ? null : wisp.obj.position), { color: '#ffb04a', size: .1, life: .3, dur: .32, every: .012, rise: .6 });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) return;
          fl(c, chest(f), { color: '#ff9a3a', r: 1.2, life: .2 });
          overFoe(c, f, voxelTwin('fox', FOX, FOX_PAL, { px: .12 }), 10, { still: () => f.marked > now(g) });
          play('sv4_043_mark');
        },
      });
    },
    sfx: {
      sv4_043_yip: { rv: .2, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 900], [.06, 1400], [.12, 1000]], a: .005, d: .12, v: .04, filt: ['bandpass', 1200, 3] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 800], [.3, 2000]], a: .03, d: .25, v: .1 }); } },
      sv4_043_mark: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.3, 600]], a: .002, d: .3, v: .3 }); A.tone(t, { w: 'triangle', fc: [[0, 520], [.3, 700]], a: .01, d: .35, v: .06 }); } },
    },
  },

  // ---- Briar Tip (DEBUFF, 31): a briar-wrapped arrow; its thorns tear: the foe bleeds for 3 s
  'SKL-041': {
    e: { tgt: 'proj', range: 18, speed: 36, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'earth', tags: ['physical', 'arrow', 'projectile', 'single', 'bleed'],
      hits: [{ at: .28, beu: 1.0, travel: true }], dot: { kind: 'bleed', n: 3, every: 1, beu: .25, rule: 'refresh' }, cost: 20, cd: 4,
      desc: L('חץ עטוף קוצים: הקוצים קורעים והאויב מדמם במשך 3 שניות.', 'An arrow wrapped in briars: the thorns tear and the foe bleeds for 3 s.', 'Una flecha envuelta en zarzas: las espinas desgarran y el enemigo sangra durante 3 s.') },
    run(c) {
      play('sv4_040_draw', .7);
      const pal = { F: '#5a7a2a', S: '#3a5a1a', H: '#c82a2a', t: '#8ac04a' };
      runStd(c, {
        launch(c, from) {
          play('sv4_041_loose');
          const m = voxelTwin('a041', THORN_ARROW, pal, { z: true, px: .07 }); m.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(m, 1.2, (e) => { m.rotateZ(.25); });
          tr(c, () => (ent.dead ? null : m.position), { color: '#8a1a1a', size: .05, life: .35, dur: 1, every: .03, rise: -1.2, gc: '#ff4a3a' });
          return ent;
        },
        contact(c, P, foe) {
          fl(c, P, { color: '#ff6a5a', r: .8, life: .15 });
          if (!foe) return;
          c.kit.groundMark(foe.pos, { kind: 'venom', r: .75, color: '#9a1a1a', life: 3, fade: .3 });
          for (const st of c.core.statusOn(foe, 'bleed')) st.color = '#e8202a'; // (its ticks' puffs: blood, not the element's colour)
          play('sv4_041_tear');
        },
      });
    },
    sfx: {
      sv4_041_loose: { rv: .15, f(A, t) { TWANG(380)(A, t); A.crinkle(t, .2, .15, 2000, 1); } },
      sv4_041_tear: { rv: .2, f(A, t) { THUD(.45)(A, t); A.nz(t + .02, { type: 'bandpass', q: 1.5, fc: [[0, 1800], [.15, 600]], a: .004, d: .16, v: .3 }); } },
    },
  },

  // ---- Barbed Line (DEBUFF, 35): an iron arrow trailing a barbed cord; it bites and the cord coils round the foe: slowed 40% for 3 s
  'SKL-044': {
    e: { tgt: 'proj', range: 18, speed: 30, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'physical', tags: ['physical', 'arrow', 'projectile', 'single', 'slow'],
      hits: [{ at: .3, beu: 1.4, travel: true }], cc: [{ k: 'slow', amt: .4, dur: 3, elite: .6, boss: .5 }], cost: 22, cd: 5,
      desc: L('חץ ברזל שגורר חוט דוקרני: החוט מתלפף סביב האויב והוא מואט ב-40% למשך 3 שניות.', 'An iron arrow trailing a barbed cord: the cord coils round the foe and slows it by 40% for 3 s.', 'Una flecha de hierro que arrastra un cordel de púas: el cordel se enrolla en el enemigo y lo ralentiza un 40 % durante 3 s.') },
    run(c) {
      const g = c.g;
      play('sv4_040_draw', .9);
      const pal = { F: '#5a5a62', S: '#3a3a42', H: '#a8b0c0' };
      runStd(c, {
        launch(c, from) {
          play('sv4_044_loose');
          const m = voxelTwin('a044', ARROW, pal, { z: true, px: .085 }); m.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(m, 1.2);
          tr(c, () => (ent.dead ? null : m.position), { color: '#4a4a52', size: .045, life: .55, dur: 1.2, every: .02, jitter: .1, gc: '#a8b8e0' });
          return ent;
        },
        contact(c, P, foe) {
          fl(c, P, { color: '#d8e0f0', r: .7, life: .14 });
          if (!foe) return;
          play('sv4_044_coil');
          const until = now(g) + 3;
          c.kit.raw.groundMark(foe.pos, { kind: 'sigil', r: .85, color: '#8a90a0', life: 3, fade: .2, grow: .05, upd: (e) => { if (alive(foe) && now(g) < until) e.obj.position.set(foe.pos.x, gy(c, foe.pos.x, foe.pos.z, foe.pos.y) + .05, foe.pos.z); e.obj.rotation.z += .03; } });
        },
      });
    },
    sfx: {
      sv4_044_loose: { rv: .15, f(A, t) { TWANG(300, .35)(A, t); A.metal(t + .02, 1900, [1, 2.6], [.1, .05], [.2, .1], .05); } },
      sv4_044_coil: { rv: .2, f(A, t) { A.metal(t, 1300, [1, 2.2, 3.1], [.25, .15, .1], [.15, .1, .08], .12); A.crinkle(t, .35, .2, 3000, 2); } },
    },
  },

  // ---- Oak Trap (CONTROL, 39): she plants an acorn of the sacred oak ahead; the first foe that steps near it is gripped by roots
  // bursting from the earth (held 2.5 s, up to 4 foes). The trap lies 12 s.
  'SKL-046': {
    e: { tgt: 'point', range: 7, radius: 1.9, cap: 4, anim: 'slam', dur: .6, el: 'earth', tags: ['control', 'trap', 'root'], hits: [],
      cc: [{ k: 'root', dur: 2.5, elite: .5, boss: 0 }], cost: 24, cd: 14,
      desc: L('בלוט של אלון קדוש נטמן לפניך. האויב הראשון שמתקרב אליו נלפת בשורשים שפורצים מהאדמה ונעצר ל-2.5 שניות (עד 4 אויבים). המלכודת נשארת 12 שניות.', 'An acorn of the sacred oak is planted ahead of you. The first foe that comes near it is gripped by roots bursting from the earth and held for 2.5 s (up to 4 foes). The trap lies for 12 s.', 'Plantas ante ti una bellota del roble sagrado. El primer enemigo que se acerca queda atrapado por raíces que brotan de la tierra durante 2,5 s (hasta 4 enemigos). La trampa dura 12 s.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius;
      play('sv4_046_plant', .8);
      const pt = c.aimPoint(c.e.range); pt.y = gy(c, pt.x, pt.z, p.pos.y);
      c.at(.3, null, () => {
        const ac = voxelTwin('acorn', ACORN, ACORN_PAL, { px: .11 });
        const ent = fly(c, ac, at(p, p.facing, .5, 1.1), { x: pt.x, y: pt.y + .15, z: pt.z }, .22, { h: .8, stick: 11.8, launched: true });
        void ent;
        trap(c, pt, { life: 12, r: R, arm: .4, look(q, life) {
          const m = c.kit.groundMark(q, { kind: 'sigil', r: R, color: '#7a9a3a', life, grow: .05, fade: .05, opacity: .55 }); m.launched = true;
        }, fire(foes) {
          const fs = foes.slice(0, 4);
          for (const f of fs) {
            c.core.cc(c, f, c.e.cc[0], pt);
            for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4, r = voxelTwin('root', ROOT, ROOT_PAL, { px: .13 }), X = f.pos.x + Math.sin(a) * .55, Z = f.pos.z + Math.cos(a) * .55, Y = gy(c, X, Z, f.pos.y);
              r.rotation.set(Math.cos(a) * -.35, 0, Math.sin(a) * .35);
              c.kit.raw.add(r, 2.5, (e, k) => { r.position.set(X, Y - .6 + Math.min(1, e.t / .12) * .65, Z); fade(r, k > .85 ? (1 - k) / .15 : 1); }); }
          }
          play('sv4_046_grip'); g.shake?.(.12);
        } });
      });
    },
    sfx: {
      sv4_046_plant: { rv: .1, f(A, t) { A.nz(t + .3, { buf: 'brown', type: 'lowpass', f: 500, d: .12, v: .5 }); A.crinkle(t + .3, .15, .2, 900, 1.5); } },
      sv4_046_grip: { rv: .3, f(A, t) { A.crk(t, .4, [80, 20], .4, 700, 'bandpass'); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 120]], a: .01, d: .4, v: .8 }); A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.35, 60]], a: .02, d: .35, v: .06, filt: ['lowpass', 400] }); } },
    },
  },

  // ================================================================ job 2 · Moon Sniper
  // ---- Windstep (MOBILITY, 40, pure: no shot): she glides 6 m on the wind, light off the ground, feathers in her wake
  'SKL-048': {
    e: { tgt: 'dash', move: 6, width: 1.2, anim: 'dash', dur: .45, el: 'wind', tags: ['movement', 'mobility'], iframes: .25, hits: [], cost: 18, cd: 4,
      desc: L('גלישה קלה של 6 מטרים על הרוח, בלי ירי. לרגע קצר אי אפשר לפגוע בך.', 'A light 6 m glide on the wind, without a shot. For a short moment you cannot be hit.', 'Un ligero planeo de 6 m sobre el viento, sin disparar. Por un instante no te pueden golpear.') },
    run(c) {
      const p = c.p; c.liftOwner = true;
      play('sv4_048_gust', .8);
      let d0 = null;
      runStd(c, {
        dashStart(c) {
          d0 = { x: p.pos.x, z: p.pos.z };
          c.kit.shock(p.pos, { color: '#d8fff0', r0: .3, r1: 1.6, life: .3 });
          tr(c, () => p.pos, { color: '#d8fff0', size: .09, life: .4, dur: .3, every: .02, rise: .4, jitter: .3 });
        },
        dashStep(c, pos) { if (d0) p.lift = Math.sin(Math.min(1, Math.hypot(pos.x - d0.x, pos.z - d0.z) / 6) * PI) * .45; },
        dashEnd(c, pos) {
          p.lift = 0;
          c.kit.debris(pos, { n: 5, colors: ['#ffffff', '#c8f8e8', '#a8c8a0'], size: .08, speed: 1.6, up: 2.5, life: .9, gravity: 3 });
          c.kit.shock(pos, { color: '#c8f8e8', r0: .2, r1: 1.2, life: .25 });
          play('sv4_048_land', .6);
        },
      });
    },
    sfx: {
      sv4_048_gust: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: .8, fc: [[0, 600], [.2, 2400], [.4, 1200]], a: .03, d: .35, v: .35 }); } },
      sv4_048_land: { rv: .1, f(A, t) { A.nz(t, { type: 'highpass', f: 2500, a: .005, d: .12, v: .1 }); } },
    },
  },

  // ---- Ricochet Shaft (STRIKE, 44): a copper shaft strikes the foe she aims at and glances off, pinging, to ONE more within 6 m
  'SKL-052': {
    e: { tgt: 'mark', range: 18, radius: 6, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'fire', tags: ['physical', 'arrow', 'multi', 'ricochet'],
      hits: [{ at: .3, beu: 1.7 }, { at: .44, beu: 1.1, cond: 'others', cap: 1 }], cost: 26, cd: 5,
      desc: L('חץ נחושת פוגע באויב שבחרת וניתז ממנו, בצלצול, לעוד אויב אחד במרחק עד 6 מטרים.', 'A copper shaft strikes the foe you aim at and glances off it, ringing, to one more foe within 6 m.', 'Un astil de cobre golpea al enemigo al que apuntas y rebota, tintineando, hacia un enemigo más a 6 m.') },
    run(c) {
      const p = c.p, pal = { F: '#ff9a3a', S: '#c86a2a', H: '#ffd0a0' };
      play('sv4_040_draw', 1);
      c.at(.2, null, () => { const t = alive(c.markTgt) ? c.markTgt : null, b = t ? chest(t) : at(p, p.facing, 12, 1.1); play('sv4_052_loose'); fly(c, voxelTwin('a052', ARROW, pal, { z: true, px: .08 }), bow(p), b, .1, {}); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const second = h.cond === 'others';
          for (const f of foes) {
            const b = chest(f);
            if (second && c.primary) { const a = chest(c.primary), m = voxelTwin('a052', ARROW, pal, { z: true, px: .08 }); fly(c, m, a, b, .12, { h: 1.1 }); tr(c, () => (m.parent ? m.position : null), { color: '#ffb060', size: .06, life: .3, dur: .14, every: .008 }); }
            fl(c, b, { color: second ? '#ffd0a0' : '#ff9a3a', r: second ? .9 : 1.1, life: .16 });
          }
          if (foes.length) play(second ? 'sv4_052_ping' : 'sv4_040_hit', .9);
          else if (!second) { const b = at(p, p.facing, 12, .2); fl(c, b, { color: '#ff9a3a', r: .6, life: .14 }); }
        },
      });
    },
    sfx: {
      sv4_052_loose: { rv: .15, f: TWANG(460, .32) },
      sv4_052_ping: { rv: .35, f(A, t) { A.metal(t, 2100, [1, 2.76, 5.4], [.4, .2, .1], [.4, .25, .12], .1); } },
    },
  },

  // ---- Crescent Shot (STRIKE, 49): a spinning silver crescent instead of an arrow; on the first foe it splits in two and the
  // halves curve out into up to two more foes within 3.5 m
  'SKL-054': {
    e: { tgt: 'proj', range: 18, speed: 26, cap: 1, radius: 3.5, los: true, anim: 'throw', dur: .55, el: 'ice', tags: ['physical', 'projectile', 'split'],
      hits: [{ at: .3, beu: 1.8, travel: true }, { at: .3, beu: .9, travel: true, cond: 'others', cap: 2 }], cost: 28, cd: 5,
      desc: L('סהר כסוף מסתובב נורה במקום חץ. באויב הראשון הוא מתפצל לשניים, והחצאים מתעקלים לעוד עד שני אויבים במרחק 3.5 מטרים.', 'A spinning silver crescent flies instead of an arrow. On the first foe it splits in two and the halves curve into up to two more foes within 3.5 m.', 'Una media luna plateada y giratoria vuela en lugar de una flecha. En el primer enemigo se parte en dos y las mitades se curvan hacia hasta dos enemigos más a 3,5 m.') },
    run(c) {
      play('sv4_054_hum', .8);
      runStd(c, {
        launch(c, from) {
          const m = voxelTwin('crescent', CRESCENT, CRESCENT_PAL, { px: .13, flat: true }); m.position.set(from.x, from.y, from.z);
          const inner = m.userData.inner, ent = c.kit.add(m, 1.4, (e) => { inner.rotation.z = e.t * 18; });
          tr(c, () => (ent.dead ? null : m.position), { color: '#bfe8ff', size: .08, life: .25, dur: 1.4, every: .015, gc: '#4ab0ff', gs: .6 });
          return ent;
        },
        contact(c, P, foe) {
          fl(c, P, { color: '#e0f4ff', r: 1, life: .16 });
          if (!foe) return;
          play('sv4_054_split');
          const f = c.p.facing;
          for (const s of [-1, 1]) {
            const m = voxelTwin('crescent_s', CRESCENT, CRESCENT_PAL, { px: .08, flat: true }), b = { x: P.x + Math.sin(f + s * 1.1) * 3.2, y: P.y, z: P.z + Math.cos(f + s * 1.1) * 3.2 };
            fly(c, m, P, b, .22, { h: .3, step: (pos, q) => { m.rotation.set(0, 0, 0); m.userData.inner.rotation.z = q * 20 * s; } });
          }
        },
      });
    },
    sfx: {
      sv4_054_hum: { rv: .25, f(A, t) { A.tone(t + .25, { w: 'sine', fc: [[0, 880], [.4, 700]], a: .02, d: .4, v: .05, am: [24, .6] }); A.nz(t + .25, { type: 'bandpass', q: 6, f: 3200, a: .02, d: .35, v: .08 }); } },
      sv4_054_split: { rv: .35, f(A, t) { A.metal(t, 1600, [1, 1.5, 2.9], [.3, .25, .1], [.35, .3, .15], .1); A.nz(t, { type: 'highpass', f: 3000, d: .08, v: .2 }); } },
    },
  },

  // ---- Hawk Focus (BUFF, 54): a hawk wheels over her, then folds into her eyes; a sight line flies out ahead: +4 m reach for
  // her bow and +10% critical chance for 12 s
  'SKL-050': {
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'wind', tags: ['buff', 'range', 'crit'], buff: { crit: .1, dur: 12, group: 'arc_hawk', rank: 1 }, cost: 30, cd: 24,
      desc: L('נץ חג מעליך ונכנס אל העיניים: הקשת יורה 4 מטרים רחוק יותר, וסיכוי הפגיעה הקריטית עולה ב-10%, למשך 12 שניות.', 'A hawk wheels over you and folds into your eyes: your bow reaches 4 m further and your critical chance rises by 10%, for 12 s.', 'Un halcón gira sobre ti y se funde en tus ojos: tu arco alcanza 4 m más y tu probabilidad de crítico sube un 10 %, durante 12 s.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_047_cry', .9);
      const hk = voxelTwin('hawk', HAWK, HAWK_PAL, { px: .15, flat: true });
      c.kit.add(hk, .55, (e, k) => {
        const a = e.t * 9, r = 1.6 * (1 - k * .8), y = p.pos.y + 3.1 - k * k * 1.4;
        hk.position.set(p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r); hk.rotation.set(0, a + PI, Math.sin(a) * .3);
        fade(hk, k > .8 ? (1 - k) / .2 : 1);
      });
      runStd(c, { buffAt: .5, buff(c) {
        if (!c.remote) { install(g); ST.reachAdd = 4; ST.reachUntil = now(g) + 12; } // (c.remote: another player's cast replayed here, net.js)
        const eye = at(p, p.facing, .2, 1.7);
        fl(c, eye, { color: '#ffe8a0', r: 1, life: .2 });
        let d = 0; const f = p.facing;
        const tip = { x: eye.x, y: eye.y - .4, z: eye.z };
        c.kit.add(null, .3, (e, k) => { d = k * 21; tip.x = p.pos.x + Math.sin(f) * d; tip.z = p.pos.z + Math.cos(f) * d; });
        tr(c, () => tip, { color: '#fff0c0', size: .06, life: .35, dur: .3, every: .008 });
        play('sv4_050_focus', .8);
      } });
    },
    sfx: {
      sv4_050_focus: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 440], [.3, 880]], a: .02, d: .3, v: .06 }); A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 1500], [.3, 5000]], a: .02, d: .25, v: .08 }); } },
    },
  },

  // ---- Lunar Pin (CONTROL, 59): a moonlit arrow strikes; a great spectral arrow drops from the sky and nails the foe to the
  // ground: held 1.6 s (a boss is slowed instead)
  'SKL-049': {
    e: { tgt: 'proj', range: 20, speed: 38, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'ice', tags: ['physical', 'arrow', 'projectile', 'single', 'root'],
      hits: [{ at: .3, beu: 2.2, travel: true }], cc: [{ k: 'root', dur: 1.6, elite: .5, boss: 0 }], cost: 30, cd: 6,
      desc: L('חץ אור ירח פוגע, ומיד חץ רפאים ענק נופל מהשמיים ונועץ את האויב בקרקע ל-1.6 שניות. בוס רק מואט.', 'A moonlit arrow strikes, and at once a giant spectral arrow falls from the sky and nails the foe to the ground for 1.6 s. A boss is only slowed.', 'Una flecha de luz de luna impacta y al instante una flecha espectral gigante cae del cielo y clava al enemigo al suelo durante 1,6 s. A un jefe solo lo ralentiza.') },
    run(c) {
      play('sv4_040_draw', .8);
      const pal = { F: '#bfe0ff', S: '#e8f0ff', H: '#ffffff' };
      runStd(c, {
        launch(c, from) {
          play('sv4_049_loose');
          const m = voxelTwin('a049', ARROW, pal, { z: true, px: .08 }); m.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(m, 1.2);
          tr(c, () => (ent.dead ? null : m.position), { color: '#bfe0ff', size: .06, life: .3, dur: 1.2, every: .012 });
          return ent;
        },
        contact(c, P, foe) {
          fl(c, P, { color: '#d8ecff', r: .8, life: .14 });
          if (!foe) return;
          const X = foe.pos.x, Z = foe.pos.z, Y = gy(c, X, Z, foe.pos.y);
          const big = voxelTwin('pin', ARROW, { F: '#6a98ff', S: '#b8d4ff', H: '#ffffff' }, { px: .2, z: true, opacity: .85 });
          fly(c, big, { x: X - .3, y: Y + 6, z: Z }, { x: X, y: Y + .9, z: Z }, .14, { stick: 1.5, raw: true, onLand() {
            c.kit.raw.groundMark({ x: X, y: Y, z: Z }, { kind: 'sigil', r: 1.1, color: '#9ac8ff', life: 1.6, fade: .3 });
            burst(c, { x: X, y: Y + .15, z: Z }, { col: '#9ac8ff', r: 1.7, life: .35, flat: true }); play('sv4_049_pin'); c.g.shake?.(.1); // (v4look B)
          } });
        },
      });
    },
    sfx: {
      sv4_049_loose: { rv: .25, f(A, t) { TWANG(500, .3)(A, t); A.tone(t, { w: 'sine', f: 1320, a: .01, d: .3, v: .03 }); } },
      sv4_049_pin: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 180], [.15, 70]], a: .002, d: .2, v: .5 }); A.metal(t, 990, [1, 2.01, 3], [.3, .2, .1], [.6, .4, .2], .1); } },
    },
  },

  // ---- Falling Arrows (AOE, 65): she looses one arrow straight up; over the circle she picked arrows fall point down in four
  // waves, sticking in the earth (a blow on every foe inside per wave, up to 8)
  'SKL-051': {
    e: { tgt: 'point', range: 14, radius: 3.5, cap: 8, los: true, tele: true, anim: 'thunder', dur: .9, el: 'physical', tags: ['physical', 'arrow', 'aoe'],
      hits: [{ at: .75, beu: .7, n: 4, every: .2 }], cost: 38, cd: 6, fx2d: false,
      desc: L('חץ אחד נורה ישר למעלה, ומעל המעגל שבחרת חצים נופלים בארבעה גלים. כל גל פוגע בכל אויב בתוך המעגל (עד 8).', 'One arrow is loosed straight up, and over the circle you choose arrows fall in four waves. Each wave strikes every foe inside (up to 8).', 'Disparas una flecha hacia arriba y sobre el círculo que eliges caen flechas en cuatro oleadas. Cada oleada golpea a cada enemigo dentro (hasta 8).') },
    run(c) {
      const p = c.p, pal = { F: '#e8dcc0', S: '#a88858', H: '#d8e0e8' };
      play('sv4_040_draw', .9);
      c.at(.25, null, () => { play('sv4_051_up'); const a = at(p, p.facing, .3, 1.6); fly(c, voxelTwin('a051', ARROW, pal, { z: true, px: .085 }), a, { x: a.x, y: a.y + 9, z: a.z }, .3, { gc: '#ffb040', gs: .5 }); fl(c, a, { color: '#fff0d0', r: .6, life: .12 }); });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.5, life, color: '#e8d0a0' }); },
        impact(c, h, ctr, foes, i) {
          const R = 3.3;
          for (let j = 0; j < 5; j++) {
            const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R, X = ctr.x + Math.sin(a) * r, Z = ctr.z + Math.cos(a) * r, Y = gy(c, X, Z, ctr.y);
            fly(c, voxelTwin('a051', ARROW, pal, { z: true, px: .085 }), { x: X + .4, y: Y + 7, z: Z + .2 }, { x: X, y: Y + .3, z: Z }, .12, { stick: .5 + i * .1, gc: '#ffb040', gs: .3 });
          }
          if (!i) { if (SMOOTH.on) glowSmoke(c, ctr, { color: '#c8b088', r: 1.5, n: 6, life: .7, force: true }); else c.kit.debris(ctr, { n: 4, colors: ['#a88858', '#6a5a40'], size: .09, speed: 2.5, up: 2.5, life: .5, r0: 1.5 }); }
          for (const f of foes) fl(c, chest(f), { color: '#fff0d0', r: .7, life: .12, glowOnly: true });
          play('sv4_051_rain', .6 + i * .1);
        },
      });
    },
    sfx: {
      sv4_051_up: { rv: .2, f(A, t) { TWANG(360, .3)(A, t); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1200], [.4, 3500]], a: .01, d: .4, v: .08 }); } },
      sv4_051_rain: { rv: .25, f(A, t) { for (let i = 0; i < 4; i++) A.nz(t + i * .03, { buf: 'brown', type: 'lowpass', f: 1000, d: .05, v: .3 }); A.nz(t, { type: 'highpass', f: 4000, a: .002, d: .1, v: .08 }); } },
    },
  },

  // ---- Rain Needle (AOE, 72; the review: not a second rain): a LEVEL storm of thin silver needles out of the bow, piercing
  // everything along a 14 m line, three bursts (Roy 19.11: a job-2 skill at most 4 ticks, skillsv4/ticks.js: was six of .42, the
  // same 2.52 in all)
  'SKL-053': {
    e: { tgt: 'line', range: 14, width: 2, cap: 8, los: true, anim: 'bowshot', dur: .8, el: 'water', tags: ['physical', 'arrow', 'aoe', 'line', 'pierce'],
      hits: [{ at: .3, beu: .84, n: 3, every: .175 }], cost: 40, cd: 6,
      desc: L('סערה שטוחה של מחטי כסף דקות יוצאת מהקשת וחודרת כל אויב לאורך קו של 14 מטרים, בשלושה פרצים.', 'A level storm of thin silver needles leaves your bow and pierces every foe along a 14 m line, in three bursts.', 'Una tormenta rasante de finas agujas de plata sale de tu arco y atraviesa a cada enemigo a lo largo de una línea de 14 m, en tres ráfagas.') },
    run(c) {
      const p = c.p, pal = { S: '#c8d8e8', W: '#ffffff' };
      play('sv4_040_draw', 1.1);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const o = c.origin, f = o.f, a = { x: o.x + Math.sin(f) * .6, y: p.pos.y + 1.25, z: o.z + Math.cos(f) * .6 };
          for (let j = 0; j < 4; j++) { // (four a burst, a third of a second down the line: a stream of them is in the air at once)
            const sd = (Math.random() - .5) * 1.6, up = (Math.random() - .5) * .5, b = { x: o.x + Math.sin(f) * 14 + Math.cos(f) * sd, y: a.y + up, z: o.z + Math.cos(f) * 14 - Math.sin(f) * sd };
            fly(c, voxelTwin('needle', NEEDLE, pal, { z: true, px: .06 }), { x: a.x + Math.cos(f) * sd * .1, y: a.y + up * .2, z: a.z - Math.sin(f) * sd * .1 }, b, .3 + j * .03, { gc: '#2a90ff', gs: .32 });
          }
          if (!i) fl(c, a, { color: '#bfefff', r: .9, life: .2 });
          for (const e of foes) fl(c, chest(e), { color: '#9ae8ff', r: .5, life: .1 });
          if (i === 2) c.kit.debris({ x: o.x + Math.sin(f) * 13, y: a.y - .6, z: o.z + Math.cos(f) * 13 }, { n: 6, colors: ['#9ae8ff', '#ffffff'], size: .06, speed: 3, up: 2, life: .5 });
          play('sv4_053_hiss', .5 + (i % 2) * .2);
        },
      });
    },
    sfx: {
      sv4_053_hiss: { rv: .15, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 6000], [.07, 3500]], a: .001, d: .07, v: .18 }); A.tone(t, { w: 'triangle', f: 2400 + Math.random() * 600, a: .001, d: .05, v: .02 }); } },
    },
  },

  // ---- Moonfall Barrage (ULTIMATE II, 79): the moon rises over the foe she chose, swells, then empties a quiver of moonlight on
  // the ring round it (two waves) and falls apart in a last silver blow that slows what is left (Roy 19.11: a job-2 skill at
  // most 4 ticks, skillsv4/ticks.js: was five waves of .32, the same 1.6 in the waves)
  'SKL-055': {
    e: { tgt: 'point', range: 18, radius: 4.5, cap: 10, los: true, tele: true, anim: 'ult', dur: 2.3, el: 'ice', tags: ['physical', 'arrow', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: 1.0, beu: .8, n: 2, every: .5 }, { at: 1.9, beu: 1.4, heavy: true }], cc: [{ k: 'slow', amt: .35, dur: 3, elite: .6, boss: .4 }], cost: 250, cd: 90, fx2d: false,
      desc: L('הירח עולה מעל האויב שבחרת, מתנפח ומרוקן אשפת אור ירח על המעגל סביבו בשני גלים, ואז מתנפץ במכה כסופה אחרונה שמאטה את מי שנשאר.', 'The moon rises over the foe you chose, swells and empties a quiver of moonlight on the ring round it in two waves, then breaks in a last silver blow that slows whoever is left.', 'La luna se alza sobre el enemigo elegido, crece y vacía un carcaj de luz lunar sobre el círculo a su alrededor en dos oleadas, y luego estalla en un último golpe plateado que ralentiza a los que quedan.') },
    run(c) {
      const g = c.g, pal = { F: '#bfe0ff', S: '#e8f0ff', H: '#ffffff' };
      let ctr0 = null, moon = null;
      play('sv4_055_rise', 1);
      runStd(c, {
        telegraph(c, pt, life) {
          ctr0 = pt; const Y = gy(c, pt.x, pt.z, pt.y);
          c.kit.telegraph(pt, { r: 4.5, life, color: '#9ac8ff' });
          moon = voxelTwin('moon', MOON, MOON_PAL, { px: .3, opacity: .95 });
          c.kit.add(moon, 2.25, (e, k, dt, cam) => {
            const t = e.t, rise = Math.min(1, t / .8), s = .5 + rise * .5 + (t > 1.7 && t < 1.9 ? (t - 1.7) * 2.5 : 0);
            moon.position.set(pt.x, Y + 2 + rise * 5.5, pt.z); moon.scale.setScalar(s);
            if (cam) moon.quaternion.copy(cam.quaternion);
            fade(moon, t < 1.9 ? Math.min(1, t / .3) : Math.max(0, 1 - (t - 1.9) / .2));
          });
          c.kit.runes(pt, { n: 8, r: 4.3, color: '#bfe0ff', life: 1, rise: .4, spin: .5 });
        },
        impact(c, h, ctr, foes, i) {
          const Y = gy(c, ctr.x, ctr.z, ctr.y), top = { x: ctr.x, y: Y + 7.5, z: ctr.z };
          if (!h.heavy) {
            for (let j = 0; j < 5; j++) { const a = (j / 5 + i * .13) * TAU, r = 1 + (j % 3) * 1.3, X = ctr.x + Math.sin(a) * r, Z = ctr.z + Math.cos(a) * r; fly(c, voxelTwin('a055', ARROW, pal, { z: true, px: .085 }), top, { x: X, y: gy(c, X, Z, Y) + .25, z: Z }, .14, { stick: .35, gc: '#4a78ff', gs: .28 }); }
            for (const f of foes) fl(c, chest(f), { color: '#d8ecff', r: .7, life: .12 });
            play('sv4_051_rain', .7); return;
          }
          c.kit.wall(ctr, { color: '#bfe0ff', r0: .8, r1: 5.5, h: 1.2, layers: 2, life: .5 });
          c.kit.groundMark(ctr, { kind: 'sigil', r: 4.5, color: '#9ac8ff', life: 1.8 });
          fl(c, { x: ctr.x, y: Y + 1.5, z: ctr.z }, { color: '#f0f8ff', r: 4.5, life: .3 });
          burst(c, { x: ctr.x, y: Y + 7.5, z: ctr.z }, { col: '#bfe0ff', r: 4.6, life: .5 }); burst(c, { x: ctr.x, y: Y + .2, z: ctr.z }, { col: '#9ac8ff', r: 5, life: .45, flat: true, spin: -.5 }); // (v4look B: the moon breaks in a starburst)
          for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; fx2dMotif(c, 'shard', { x: ctr.x, y: Y + 7, z: ctr.z }, { x: Math.sin(a), z: Math.cos(a) }, 1.5, j % 2, { W: '#ffffff', H: '#bfe0ff', E: '#2a3a6a' }); }
          g.flash?.(.1, '#d8ecff'); g.shake?.(.45); g.hitstop?.(.07); play('sv4_055_break');
          void ctr0;
        },
      });
    },
    sfx: {
      sv4_055_rise: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 220], [1, 330]], a: .3, d: .7, v: .08 }); A.tone(t + .1, { w: 'sine', fc: [[0, 330], [1, 495]], a: .3, d: .7, v: .05 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2000], [1, 6000]], a: .4, d: .6, v: .05 }); } },
      sv4_055_break: { rv: .6, f(A, t) { A.metal(t, 880, [1, 1.5, 2.01, 3.03], [.5, .35, .25, .15], [1, .8, .6, .4], .14); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1500], [.5, 5000]], a: .003, d: .45, v: .4 }); A.tone(t, { fc: [[0, 120], [.3, 50]], d: .3, v: .5 }); } },
    },
  },

  // ================================================================ job 3 · Forest Stalker
  // ---- Sunbeam Bolt (STRIKE, 80): she draws sunlight into the arrow; it leaves as a beam of light that pierces every foe on an
  // 18 m line (up to 5)
  'SKL-059': {
    e: { tgt: 'line', range: 18, width: 1.3, cap: 5, los: true, anim: 'bowshot', dur: .6, el: 'light', tags: ['physical', 'arrow', 'line', 'pierce'],
      hits: [{ at: .4, beu: 2.2 }], cost: 22, cd: 4,
      desc: L('אור שמש נאסף בחץ, והוא יוצא כקרן אור שחודרת כל אויב בקו של 18 מטרים (עד 5).', 'Sunlight gathers in the arrow and it leaves as a beam that pierces every foe on an 18 m line (up to 5).', 'La luz del sol se reúne en la flecha y sale como un rayo que atraviesa a cada enemigo en una línea de 18 m (hasta 5).') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_059_charge', .8);
      c.at(.06, null, () => c.kit.core(bow(p), { color: '#ffe060', r: .2, life: .34, upd: (e) => { const b = bow(p); e.obj.position.set(b.x, b.y, b.z); e.obj.scale.setScalar(.5 + e.t * 2); } }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const o = c.origin, f = o.f, a = { x: o.x + Math.sin(f) * .7, y: p.pos.y + 1.25, z: o.z + Math.cos(f) * .7 };
          const beam = vs('sunbeam', SUNBEAM_V, { z: true, r: .96, opacity: .92 }); // (v4look B: a smooth shaft of sunlight, was a voxel bar)
          beam.position.set(a.x + Math.sin(f) * 9, a.y, a.z + Math.cos(f) * 9); beam.rotation.y = f;
          c.kit.add(beam, .35, (e, k) => { beam.scale.set(1 - k * .7, 1 - k * .7, 18 / 1.92); fade(beam, 1 - k); });
          fl(c, a, { color: '#ffe060', r: 1.6, life: .2 }); burst(c, a, { col: '#ffd24a', r: 1.3, life: .25 }); // (v4look B)
          fl(c, { x: o.x + Math.sin(f) * 18, y: a.y, z: o.z + Math.cos(f) * 18 }, { color: '#ffe060', r: 1.2, life: .22 });
          for (const e of foes) fl(c, chest(e), { color: '#fff6c0', r: 1, life: .18 });
          play('sv4_059_beam'); if (foes.length) g.hitstop?.(.03);
        },
      });
    },
    sfx: {
      sv4_059_charge: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 440], [.38, 1320]], a: .05, d: .35, v: .05 }); A.nz(t, { type: 'bandpass', q: 5, fc: [[0, 1000], [.38, 5000]], a: .1, d: .3, v: .06 }); } },
      sv4_059_beam: { rv: .45, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 1760], [.3, 880]], a: .002, d: .3, v: .04, filt: ['lowpass', 4000] }); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 2000], [.3, 6000]], a: .002, d: .3, v: .3 }); } },
    },
  },

  // ---- Thorn Constellation (STRIKE, 88): five arrows planted round the foe in a star; lines of green light join them; the star
  // bursts (one blow on every foe inside, up to 8)
  'SKL-057': {
    e: { tgt: 'point', range: 12, radius: 3, cap: 8, los: true, anim: 'bowshot', dur: 1.05, el: 'poison', tags: ['physical', 'arrow', 'aoe', 'delayed'],
      hits: [{ at: 1.0, beu: 2.4, heavy: true }], cost: 30, cd: 5,
      desc: L('חמישה חצים ננעצים סביב האויב בצורת כוכב, קווי אור ירוק מחברים ביניהם, והכוכב מתפוצץ ופוגע בכל אויב בתוכו (עד 8).', 'Five arrows are planted round the foe in a star, lines of green light join them, and the star bursts, striking every foe inside (up to 8).', 'Cinco flechas se clavan alrededor del enemigo en forma de estrella, líneas de luz verde las unen y la estrella estalla golpeando a cada enemigo dentro (hasta 8).') },
    run(c) {
      const p = c.p, g = c.g, pal = { F: '#3a8a2a', S: '#5a4a24', H: '#c8ff8a' };
      play('sv4_040_draw', 1.2);
      const ptsFor = (ctr) => { const out = []; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + c.origin.f, X = ctr.x + Math.sin(a) * 2.3, Z = ctr.z + Math.cos(a) * 2.3; out.push({ x: X, y: gy(c, X, Z, ctr.y), z: Z }); } return out; };
      let P5 = null;
      runStd(c, {
        windup(c) {
          for (let i = 0; i < 5; i++) c.at(.16 + i * .07, null, () => {
            P5 = P5 || ptsFor(c.point); const q = P5[i];
            if (!i) play('sv4_057_volley');
            fly(c, voxelTwin('a057', ARROW, pal, { z: true, px: .085 }), bow(p), { x: q.x, y: q.y + .35, z: q.z }, .2, { h: 1.6, stick: .95 - i * .07, gc: '#5ad030', gs: .42, onLand: (pos) => fl(c, pos, { color: '#8aff6a', r: .5, life: .12 }) });
          });
          c.at(.62, null, () => { // the constellation: a spark walks the star's lines (0 2 4 1 3 0)
            const ord = [0, 2, 4, 1, 3, 0], q = { x: 0, y: 0, z: 0 };
            c.kit.add(null, .34, (e, k) => { const s = Math.min(4.999, k * 5), j = Math.floor(s), u = s - j, A = P5[ord[j]], B = P5[ord[j + 1]]; q.x = A.x + (B.x - A.x) * u; q.y = A.y + .45 + (B.y - A.y) * u; q.z = A.z + (B.z - A.z) * u; });
            tr(c, () => q, { color: '#a8ff7a', size: .1, life: .22, dur: .33, every: .006 });
            play('sv4_057_link', .7);
          });
        },
        impact(c, h, ctr, foes) {
          fl(c, { x: ctr.x, y: ctr.y + .6, z: ctr.z }, { color: '#a8ff7a', r: 3.2, life: .25 });
          { const st = vs('star057', (B) => { B.star(0, 0, 5, 1, .42, '#f0ffc8', '#5ad83a', c.origin.f); B.star(0, 0, 5, .6, .25, '#ffffff', '#c8ff8a', c.origin.f); }, { lift: .1, flat: true }), si = st.userData.inner, Y = gy(c, ctr.x, ctr.z, ctr.y) + .12; // (v4look B: the constellation's star, smooth)
            st.position.set(ctr.x, Y, ctr.z); c.kit.add(st, .45, (e, k) => { si.scale.setScalar(2.4 * (.75 + .3 * Math.min(1, k * 3))); fade(st, k < .5 ? 1 : (1 - k) / .5); }); }
          for (const q of P5 || []) fl(c, { x: q.x, y: q.y + .5, z: q.z }, { color: '#c8ff8a', r: 1, life: .2 });
          for (const f of foes) fl(c, chest(f), { color: '#e8ffc0', r: .9, life: .16 });
          play('sv4_057_burst'); g.shake?.(.2); g.hitstop?.(.04);
        },
      });
    },
    sfx: {
      sv4_057_volley: { rv: .2, f(A, t) { for (let i = 0; i < 5; i++) TWANG(380 + i * 30, .18)(A, t + i * .07); } },
      sv4_057_link: { rv: .5, f(A, t) { for (const [i, f] of [784, 988, 1175, 1568, 1319].entries()) A.tone(t + i * .065, { w: 'sine', f, a: .003, d: .25, v: .035 }); } },
      sv4_057_burst: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1400, d: .25, v: .8 }); A.crk(t, .25, [200, 40], .3, 2500); A.tone(t, { fc: [[0, 160], [.2, 60]], d: .22, v: .4 }); } },
    },
  },

  // ---- Eagle Oath (BUFF, 97): golden eagle wings open at her back: for 12 s her blows on a MARKED foe (Fox Mark, Warden's Seal,
  // anyone's mark) weigh 30% more
  'SKL-058': {
    e: { tgt: 'self', anim: 'summon', dur: .7, el: 'light', tags: ['buff', 'mark'], buff: { dur: 12, group: 'arc_eagle', rank: 1 }, cost: 34, cd: 26,
      desc: L('כנפי נשר מוזהבות נפתחות מאחוריך: במשך 12 שניות המכות שלך באויב מסומן חזקות ב-30%.', 'Golden eagle wings open at your back: for 12 s your blows on a marked foe are 30% stronger.', 'Unas alas doradas de águila se abren a tu espalda: durante 12 s tus golpes a un enemigo marcado son un 30 % más fuertes.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_058_wings', .9);
      const w = voxelTwin('wings', WINGS, WINGS_PAL, { px: .21, opacity: .95 });
      c.kit.add(w, 1.1, (e, k, dt, cam) => { // (v4look B: facing the camera, so the wings open wide at the default view)
        const o = Math.min(1, e.t / .3), f = p.facing;
        w.position.set(p.pos.x - Math.sin(f) * .35, p.pos.y + 1.45 + e.t * .5, p.pos.z - Math.cos(f) * .35); if (cam) w.quaternion.copy(cam.quaternion); else w.rotation.set(0, f, 0);
        w.scale.set(.15 + o * .85, .6 + o * .4 + Math.sin(e.t * 12) * .05 * o, 1);
        fade(w, k > .65 ? (1 - k) / .35 : 1);
      });
      runStd(c, { buffAt: .3, buff(c) {
        if (!c.remote) { install(g); ST.oathAdd = .3; ST.oathUntil = now(g) + 12; } // (c.remote: net.js)
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 1.6, color: '#ffcf4a', life: 1.4, grow: .3 });
        for (const f of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 20, cap: 6 })) if (f.marked > now(g)) fl(c, chest(f), { color: '#ffcf4a', r: .9, life: .3 });
        play('sv4_047_cry', .9);
      } });
    },
    sfx: {
      sv4_058_wings: { rv: .3, f(A, t) { for (let i = 0; i < 2; i++) A.nz(t + i * .18, { buf: 'pink', type: 'lowpass', fc: [[0, 400], [.12, 1400], [.2, 500]], a: .03, d: .18, v: .45 }); A.tone(t + .3, { w: 'triangle', fc: [[0, 392], [.4, 523]], a: .02, d: .5, v: .06 }); } },
    },
  },

  // ---- Quiver Storm (STRIKE, 107): she empties her quiver at one foe: six bronze arrows a beat apart, feathers bursting off
  // the string, the last one heavier (Roy 19.11: a job-3 skill at most 6 ticks, skillsv4/ticks.js: was seven of .48, the same 3.36)
  'SKL-061': {
    e: { tgt: 'proj', range: 18, speed: 46, cap: 1, los: true, anim: 'flurry', dur: 1.0, el: 'physical', tags: ['physical', 'arrow', 'projectile', 'single', 'rapid'],
      hits: [{ at: .2, beu: .56, n: 6, every: .102, travel: true }], cost: 30, cd: 4,
      desc: L('ריקון האשפה על אויב אחד: שישה חצי ארד בזה אחר זה, נוצות מתפזרות מהמיתר.', 'You empty your quiver at one foe: six bronze arrows one after another, feathers bursting off the string.', 'Vacías el carcaj sobre un enemigo: seis flechas de bronce una tras otra, con plumas saltando de la cuerda.') },
    run(c) {
      const pal = { F: '#e8d0a0', S: '#a86a2a', H: '#ffb84a' };
      play('sv4_040_draw', 1.3);
      runStd(c, {
        launch(c, from, dir, i) {
          play('sv4_061_shot', .7 + (i === 5 ? .3 : 0));
          const m = voxelTwin('a061', ARROW, pal, { z: true, px: i === 5 ? .1 : .075 }); m.position.set(from.x, from.y + (i % 2 ? .1 : -.06), from.z);
          const ent = c.kit.add(m, 1);
          if (i === 5) tr(c, () => (ent.dead ? null : m.position), { color: '#ffb84a', size: .07, life: .25, dur: 1, every: .012 });
          else if (SMOOTH.on) trG(c, () => (ent.dead ? null : m.position), { color: '#e8a050', size: .05, dur: .6, glowOnly: true }); // (Phase C: each arrow its line of light)
          return ent;
        },
        contact(c, P, foe, wall, i) {
          fl(c, P, { color: i === 5 ? '#ffd890' : '#ffe0b0', r: i === 5 ? 1.1 : .55, life: .12 });
          if (foe && i === 5) { c.kit.debris(P, { n: 4, colors: ['#a86a2a', '#ffb84a'], size: .06, speed: 2.5, up: 2, life: .4 }); c.g.hitstop?.(.03); play('sv4_040_hit', 1); }
        },
      });
    },
    sfx: {
      sv4_061_shot: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2600], [.06, 1100]], a: .001, d: .06, v: .25 }); A.tone(t, { w: 'triangle', fc: [[0, 520], [.05, 380]], d: .06, v: .08 }); } },
    },
  },

  // ---- Viper Arrow (DEBUFF, 119): an arrow with a viper's head writhing on it; its bite poisons, and the poison STACKS (three
  // bites at most): each stack 4 s of venom
  'SKL-056': {
    e: { tgt: 'proj', range: 18, speed: 32, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'poison', tags: ['physical', 'arrow', 'projectile', 'single', 'poison'],
      hits: [{ at: .28, beu: 1.2, travel: true }], dot: { kind: 'poison', n: 4, every: 1, beu: .3, rule: 'stack', max: 3 }, cost: 28, cd: 4,
      desc: L('חץ שראש צפע מתפתל עליו. הנשיכה מרעילה והרעל מצטבר (עד שלוש נשיכות), כל אחת 4 שניות של ארס.', 'An arrow with a viper\'s head writhing on it. Its bite poisons and the poison stacks (three bites at most), each one 4 s of venom.', 'Una flecha con una cabeza de víbora que se retuerce. Su mordisco envenena y el veneno se acumula (tres mordiscos como máximo), cada uno 4 s de ponzoña.') },
    run(c) {
      const pal = { F: '#2a5a1a', S: '#4a7a2a', G: '#5aa83a', Y: '#ffe040', R: '#ff3a3a' };
      play('sv4_040_draw', .9);
      runStd(c, {
        launch(c, from) {
          play('sv4_056_hiss', .8);
          const m = voxelTwin('a056', VIPER, pal, { z: true, px: .075 }); m.position.set(from.x, from.y, from.z);
          const inner = m.userData.inner, ent = c.kit.add(m, 1.2, (e) => { inner.rotation.x = Math.sin(e.t * 30) * .35; });
          tr(c, () => (ent.dead ? null : m.position), { color: '#7ae04a', size: .07, life: .3, dur: 1.2, every: .02, rise: -.5 });
          return ent;
        },
        contact(c, P, foe) {
          fl(c, P, { color: '#8fe05a', r: .9, life: .15 });
          if (!foe) return;
          c.kit.groundMark(foe.pos, { kind: 'venom', r: 1, color: '#5ac83a', life: 2.2, fade: .3 });
          play('sv4_056_bite');
        },
      });
    },
    sfx: {
      sv4_056_hiss: { rv: .2, f(A, t) { A.nz(t + .2, { type: 'highpass', fc: [[0, 4000], [.3, 7000]], a: .02, d: .3, v: .12, am: [30, .5] }); } },
      sv4_056_bite: { rv: .2, f(A, t) { THUD(.4)(A, t); A.nz(t + .02, { type: 'bandpass', q: 2, fc: [[0, 1200], [.2, 300]], a: .01, d: .25, v: .25 }); } },
    },
  },

  // ---- Bloom Trap (CONTROL, 131): a rose-briar bud planted ahead; when a foe comes near it bursts open into a ring of thorns:
  // a blow on every foe within 2.6 m (up to 6) and they are held for 1 s. It lies 12 s.
  'SKL-060': {
    e: { tgt: 'point', range: 8, radius: 2.6, cap: 6, anim: 'slam', dur: .6, el: 'poison', tags: ['physical', 'trap', 'aoe', 'root'],
      hits: [{ at: .4, beu: 2.8 }], cc: [{ k: 'root', dur: 1, elite: .5, boss: 0 }], cost: 40, cd: 12,
      desc: L('ניצן של שושנת קוצים נטמן לפניך. כשאויב מתקרב הוא מתפרץ לטבעת קוצים: מכה בכל אויב ב-2.6 מטרים (עד 6), והם נעצרים לשנייה. המלכודת נשארת 12 שניות.', 'A briar-rose bud is planted ahead of you. When a foe comes near it bursts open into a ring of thorns: a blow on every foe within 2.6 m (up to 6), held for 1 s. The trap lies for 12 s.', 'Plantas ante ti un capullo de rosal espinoso. Cuando se acerca un enemigo estalla en un anillo de espinas: un golpe a cada enemigo a 2,6 m (hasta 6), que quedan sujetos 1 s. La trampa dura 12 s.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius, h = c.e.hits[0];
      play('sv4_046_plant', .8);
      const pt = c.aimPoint(c.e.range); pt.y = gy(c, pt.x, pt.z, p.pos.y);
      c.at(.3, null, () => {
        const bud = voxelTwin('bud', BUD, BUD_PAL, { px: .13 });
        fly(c, bud, at(p, p.facing, .5, 1.1), { x: pt.x, y: pt.y + .3, z: pt.z }, .22, { h: .7, stick: 11.8, launched: true });
        trap(c, pt, { life: 12, r: 1.9, arm: .4, look(q, life) { const m = c.kit.groundMark(q, { kind: 'sigil', r: 1.9, color: '#d86a9a', life, grow: .05, fade: .05, opacity: .5 }); m.launched = true; }, fire() {
          const fs = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: R, cap: c.e.cap });
          const set = c.set('bloom');
          for (const f of fs) { if (c.core.strike(c, f, h.beu, { set, from: pt })) c.core.cc(c, f, c.e.cc[0], pt); }
          for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; fly(c, voxelTwin('thorn', THORN, THORN_PAL, { z: true, px: .09 }), { x: pt.x, y: pt.y + .4, z: pt.z }, { x: pt.x + Math.sin(a) * R, y: pt.y + .3, z: pt.z + Math.cos(a) * R }, .14, { stick: .5, raw: true }); }
          for (const f of fs) { const e = c.kit.raw.flash(chest(f), { color: '#ffc0e0', r: .9, life: .16 }); if (e?.obj) e.obj.renderOrder = 19; }
          play('sv4_060_burst'); g.shake?.(.15);
        } });
      });
    },
    sfx: {
      sv4_060_burst: { rv: .35, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 600], [.15, 2600]], a: .002, d: .2, v: .6 }); A.crinkle(t, .3, .3, 3400, 1.2); A.tone(t + .02, { w: 'triangle', fc: [[0, 660], [.25, 990]], a: .01, d: .3, v: .05 }); } },
    },
  },

  // ---- Warden's Seal (DEBUFF, 141): the forest warden's seal is stamped on the ground she chose: every foe inside is struck once
  // and MARKED for 8 s (+25% damage taken from everyone), up to 8; the seal glows there while the marks last
  'SKL-062': {
    e: { tgt: 'point', range: 12, radius: 4, cap: 8, los: true, tele: true, anim: 'prophecy', dur: .8, el: 'earth', tags: ['physical', 'aoe', 'mark', 'seal'],
      hits: [{ at: .6, beu: 1.0 }], cc: [{ k: 'mark', dur: 8 }], cost: 44, cd: 6, fx2d: false,
      desc: L('חותם שומר היער מוטבע בקרקע במקום שבחרת: כל אויב בתוכו מקבל מכה ומסומן ל-8 שניות (מקבל 25% יותר נזק מכל מקור), עד 8 אויבים.', 'The forest warden\'s seal is stamped on the ground you choose: every foe inside takes a blow and is marked for 8 s (25% more damage taken from every source), up to 8.', 'El sello del guardián del bosque se estampa en el suelo que eliges: cada enemigo dentro recibe un golpe y queda marcado 8 s (recibe un 25 % más de daño de toda fuente), hasta 8.') },
    run(c) {
      const g = c.g;
      play('sv4_062_chant', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 4, life, color: '#c8e070' }); c.kit.runes(pt, { n: 6, r: 3.6, color: '#d8f080', life: life - .05, rise: .3, spin: -.8, y: .2 }); },
        impact(c, h, ctr, foes) {
          const s = c.kit.groundMark(ctr, { kind: 'shield', r: 4, color: '#b8d860', life: 8, grow: .06, fade: .12, opacity: .85, upd: (e) => { e.obj.rotation.z += .004; } }); s.launched = true;
          c.kit.shock(ctr, { color: '#d8f080', r0: 1, r1: 4.6, life: .4 });
          fl(c, { x: ctr.x, y: ctr.y + .6, z: ctr.z }, { color: '#f0ffc0', r: 2.6, life: .25 });
          for (const f of foes) { fl(c, chest(f), { color: '#e0ff90', r: 1, life: .2 }); }
          play('sv4_062_stamp'); g.shake?.(.25); g.hitstop?.(.04);
        },
      });
    },
    sfx: {
      sv4_062_chant: { rv: .5, f(A, t) { A.tone(t, { w: 'triangle', f: 196, a: .1, d: .5, v: .06 }); A.tone(t + .05, { w: 'triangle', f: 294, a: .1, d: .45, v: .04 }); } },
      sv4_062_stamp: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 110], [.3, 45]], a: .002, d: .35, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .3, v: .8 }); A.metal(t + .02, 392, [1, 2, 3.01], [.3, .2, .1], [.8, .5, .3], .08); } },
    },
  },

  // ---- Arcadian Judgment (ULTIMATE III, 149): the spirits of Arcadia's hunters rise round her in a ring; three volleys from all
  // of them at once at every foe within 9 m (up to 12), the last a judgment that staggers
  'SKL-063': {
    e: { tgt: 'around', radius: 9, cap: 12, los: true, tele: true, anim: 'ult', dur: 2.6, el: 'poison', tags: ['physical', 'arrow', 'aoe', 'ultimate', 'summon'], ult: true,
      hits: [{ at: 1.2, beu: .9 }, { at: 1.65, beu: .9 }, { at: 2.15, beu: 1.65, heavy: true }], cc: [{ k: 'stagger', dur: .6, elite: .5, boss: 0 }], cost: 250, cd: 100, fx2d: false,
      desc: L('רוחות הציידים של ארקדיה עולות סביבך במעגל ויורות יחד שלושה מטחים בכל אויב ב-9 מטרים (עד 12). המטח האחרון הוא משפט שמטלטל אותם.', 'The spirits of Arcadia\'s hunters rise round you in a ring and loose three volleys together at every foe within 9 m (up to 12). The last volley is a judgment that sends them reeling.', 'Los espíritus de los cazadores de Arcadia se alzan a tu alrededor en un círculo y disparan juntos tres andanadas a cada enemigo a 9 m (hasta 12). La última es un juicio que los hace tambalearse.') },
    run(c) {
      const p = c.p, g = c.g, N = 6, sp = [], pal = { F: '#c8ff8a', S: '#8ad86a', H: '#ffffff' };
      play('sv4_063_horn', 1);
      runStd(c, {
        telegraph(c, pt, life) {
          // (v4look B: the rune ring at 9 m drew its runes as big squares; her own rune ring at her feet and the 9 m edge as a smooth
          // ring of leaf ticks closing in by the first volley, the area exactly as before)
          c.kit.runeRing(p.pos, { r: 4.2, life, color: '#8ad86a' });
          const gr = vs('grove063', GROVE_V, { flat: true, lift: .12, order: 5 }), gi = gr.userData.inner;
          gr.position.set(p.pos.x, gy(c, p.pos.x, p.pos.z, p.pos.y) + .08, p.pos.z);
          c.kit.add(gr, life, (e, k) => { gi.scale.setScalar(9 * (.75 + .25 * (1 - (1 - Math.min(1, k * 1.2)) ** 2))); gi.rotation.z = -e.t * .3; fade(gr, Math.min(1, e.t * 6) * (k > .9 ? (1 - k) / .1 : 1)); });
          for (let i = 0; i < N; i++) c.at(.1 + i * .08, null, () => {
            const a = i / N * TAU + c.origin.f, X = p.pos.x + Math.sin(a) * 3.6, Z = p.pos.z + Math.cos(a) * 3.6, Y = gy(c, X, Z, p.pos.y);
            const s = voxelTwin('spirit', SPIRIT, SPIRIT_PAL, { px: .17, opacity: .7 }); s.rotation.y = a - PI / 2; sp[i] = { s, x: X, y: Y, z: Z, a };
            c.kit.add(s, 2.5 - i * .08, (e, k) => { s.position.set(X, Y - 1.7 + Math.min(1, e.t / .35) * 1.7 + Math.sin(e.t * 3 + i) * .06, Z); fade(s, (k > .9 ? (1 - k) / .1 : 1) * Math.min(1, e.t / .25)); });
            c.kit.shock({ x: X, y: Y, z: Z }, { color: '#8af0a0', r0: .2, r1: 1, life: .3 });
          });
        },
        impact(c, h, ctr, foes, i) {
          for (let j = 0; j < N; j++) {
            const q = sp[j]; if (!q) continue;
            const f = foes.length ? foes[j % foes.length] : null, a = { x: q.x, y: q.y + 1.1, z: q.z };
            const b = f ? chest(f) : { x: q.x + Math.sin(q.a) * 5, y: q.y + (h.heavy ? 6 : .4), z: q.z + Math.cos(q.a) * 5 };
            fly(c, voxelTwin('a063', ARROW, pal, { z: true, px: h.heavy ? .11 : .08 }), a, b, .12, { gc: h.heavy ? '#c8ff8a' : '#6ad88a', gs: h.heavy ? .42 : .28 });
            q.s.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) - PI / 2;
          }
          for (const f of foes) fl(c, chest(f), { color: h.heavy ? '#f0ffd0' : '#a8ffb0', r: h.heavy ? 1.3 : .8, life: .16 });
          if (!h.heavy) { play('sv4_057_volley', .8); return; }
          burst(c, { x: p.pos.x, y: p.pos.y + .15, z: p.pos.z }, { col: '#8af0a0', r: 6.5, life: .55, flat: true }); burst(c, { x: p.pos.x, y: p.pos.y + 2.2, z: p.pos.z }, { col: '#e8ffb0', r: 3, life: .4 }); // (v4look B)
          { const gr = vs('grove063', GROVE_V, { flat: true, lift: .12, order: 5 }), gi = gr.userData.inner; gr.position.set(p.pos.x, gy(c, p.pos.x, p.pos.z, p.pos.y) + .08, p.pos.z); // (v4look B: the judgment's ring
            c.kit.add(gr, .9, (e, k) => { gi.scale.setScalar(2.5 + 7 * (1 - (1 - k) ** 3)); fade(gr, 1 - k * k); }); } // running out to her 9 m, smooth; was a sigil decal of big squares)
          g.flash?.(.12, '#c8ffd0'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_063_judge');
          void ctr; void i;
        },
      });
    },
    sfx: {
      sv4_063_horn: { rv: .7, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 146], [.8, 196]], a: .25, d: .8, v: .07, filt: ['lowpass', 1200] }); A.tone(t + .4, { w: 'sawtooth', fc: [[0, 220], [.6, 294]], a: .2, d: .6, v: .05, filt: ['lowpass', 1500] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 400], [1, 1600]], a: .5, d: .6, v: .08 }); } },
      sv4_063_judge: { rv: .7, f(A, t) { for (let i = 0; i < 6; i++) TWANG(330 + i * 40, .2)(A, t + i * .012); A.nz(t + .05, { buf: 'brown', type: 'lowpass', f: 1200, d: .4, v: .9 }); A.metal(t + .05, 523, [1, 1.5, 2, 3], [.4, .3, .2, .1], [1, .8, .5, .3], .12); } },
    },
  },
});

// the helpers above, for the archer's next batch (b04.js imports them; CANDIDATES FOR THE KIT, to move there keeping these names)
export { play, alive, flat, at, chest, bow, gy, now, TWANG, THUD, ARROW, NEEDLE, BEAM, BIRD_V, ARROW_V, NEEDLE_V, BEAM_V }; // (pv, fade, fl, tr, fly, overFoe, foeAhead, install: re-exported from ../vfx.js at the top)
