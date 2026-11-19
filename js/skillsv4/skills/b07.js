// SKILLS V4, batch 7: wizard job 1 (shared) + damage jobs 2-3. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-120 SKL-121 SKL-122 SKL-123 SKL-124 SKL-125 SKL-127 SKL-128 SKL-129 SKL-130 SKL-131 SKL-132 SKL-133 SKL-134 SKL-135 SKL-136 SKL-137 SKL-138 SKL-139 SKL-140 SKL-141 SKL-142 SKL-143
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11 (the master's Hebrew line is each skill's brief; "every skill its own animation, speaking the game's language,
// impressive and exact; mind the optimisation"). Roy on the wizard: job 1 is common to both callings (damage and support), then
// they split, so the job-1 kit serves a future healer as well as a future damage mage:
//   job 1 Arcana Apprentice  arcane violet, each element modest       120 Ember Bolt, 123 Icy Shard, 125 Spell Focus, 121 Mana Veil
//        (shared)            (Mana Bloom 126 is ref.js's)             (a shell on her AND the party near her), 127 Novice Convergence,
//                                                                     124 Cinder Mark (a mark the whole party profits from),
//                                                                     122 Runic Circle (a blow on the foes inside, a small mend on the
//                                                                     allies inside)
//   job 2 Prometheus' Flame  the stolen fire: white-gold heart, orange 128 Flame Blink, 129 Heat Engine, 133 Ember Shield, 130 Ash
//                            flame, crimson, charcoal and ash          Prison, 131 Inferno Ribbon, 132 Scorch Field, 134 Furnace Pulse,
//                                                                     135 Prometheus' Wrath (ultimate II, telegraphed)
//   job 3 Storm Caller       Zeus' lightning: white-blue bolts, storm  136 Volt Spear, 139 Lightning Loom, 137 Static Crown, 138 Storm
//                            violet clouds, Olympian gold              Drum, 140 Charge Reservoir, 141 Cloudbreaker, 142 Stormheart,
//                                                                     143 Wrath of Zeus (ultimate III, telegraphed)
// The near-duplicates (skills-v4-review.md 4) inside this batch, made different in behaviour AND look:
//   Static Crown vs Stormheart   a STAT blessing (crit +12%, cast speed +10%, 12 s) shown as a crackling gold-and-blue crown
//                                hovering over her head, nothing round her body / an OFFENSIVE AURA (8 s): a dark storm-cloud ring
//                                wheels round her waist and every second throws a bolt at the nearest foe within 5 m (guard +10%).
//                                Neither is orbs (Celestial Engine, b08, keeps the orbiting orbs)
//   Cloudbreaker (DEBUFF)        a storm cloud gathers over one foe and a bolt splits it in two: every shield it holds (shell, shield
//                                wall, rage) is stripped BEFORE the blow lands, its action is cut and it is marked (more damage taken)
//   Lightning Loom vs Storm Drum lines woven between up to 5 foes (a loom: a loop and spokes) / four vertical drum-beat bolts on one
// Pose: each skill its own variant of its pose (e.pv 67-89: posevar.js, the registry sets POSE_VAR; numbers no wizard skill uses).
// Performance (Roy 14.11): every look is a kit piece (skillkit.js) owned by the cast; the voxel models come from the shared pool
// (../vfx.js pooled / vox: no material or geometry made per cast after the first casts; geometries are skillkit.js's cached
// ones, generated masks are made once at load); nothing allocates in the per-frame updates (scratch scalars only); sparks go
// through the game's pooled particles (g.fx.spawn). No ink outlines on pooled voxels (each mask carries its own dark rim).
// Local helpers that could move to the shared kit: the smooth shapes below (steps / vgeo / pv / burst / link / pillar), voxZ (a
// pooled model whose nose is turned to +z for lookAt; b10.js), hurtMods (b01's, the same shape: g.sv4Hurt is shared by both).
// v4look B (Roy 17.11, "keep the line of the skills before v4"): every prop that was a voxel mask (the bolts, the fireball, the
// shard, the brand, the prism, the grate, the bars, the bird, the spear, the crown, the drum, the clouds) is a smooth stepped shape
// (pv), the fire skills' dark scorch is vfx.js burn, the ultimates burst in rays; timing, sizes and mechanics as they were.
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity, SMOOTH } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { tickBuffs } from '../../skillbook.js';
import { shield, partyHeal } from '../prims.js';
import { pxify, pxSmooth, PX } from '../../pxfx.js';
import { pooled, bill, fl, burn, emit, ramp, glowSparks, glowRing, glowBurst, groundLight, tierOf } from '../vfx.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const ease = (k) => 1 - (1 - k) * (1 - k);
const V = new THREE.Vector3(); // (a scratch point for g.fx.spawn: no allocation in a frame)
// (Phase C: soft sparks with trails in the shared glow draw, not the old square pixels)
export const sparks = (g, P, n, o = {}) => (SMOOTH.on ? glowSparks(g, P, { color: o.colors?.[1] || o.colors?.[0] || '#ffd24a', n, speed: (o.speed ?? 3) * 1.4, up: 2, life: (o.life ?? .45) * 1.1, size: (o.size ?? .09) * .38, gravity: Math.min(1, (o.gravity ?? 4) / 6), tier: 'mid' }) : g.fx?.spawn?.(V.set(P.x, P.y, P.z), n, o));
// a piece that lives on when a skill cuts into the cast (Cast.interrupt keeps `launched` pieces), the cast open for its life
export const lasting = (c, ent, life) => { if (ent) ent.launched = true; c.finish(c.t + life + .1); return ent; };

// ------------------------------------------------------------------------------------------------ Phase C: option 2 (Roy 18.11)
// "No more designs with unclear squares": while skillkit SMOOTH is on (online, v4), every cast of the wizard's four batches gets a
// kit view (glowKit, by glowPack round each run) whose sprite pieces are soft glow in the ONE shared particle draw (glow.js
// GLOWP) instead of a draw each: flash -> a soft flare and halo, shock -> a ring of light on the ground, trail -> a stream of
// soft glows (and a spark now and then), impact -> both and chips, debris -> soft lit chips falling. Every one lights the ground
// under it (groundLight by the cast's tier: a decal, a lamp from tier 2). Same calls, same times, same sizes: look only.
const _sp = { p: [0, 0, 0], v: [0, 0, 0], delay: 0, life: .3, size: .3, shape: 1, gmul: 0, grow: 0, c0: null, c1: null, e: 1, solid: 0, floor: -1e4, trail: .06 };
function puff(g, x, y, z, R, size, life, e, shape = 1, vx = 0, vy = 0, vz = 0, gmul = 0, floor = -1e4, solid = 0) { // (one particle, no allocation)
  const s = _sp; s.p[0] = x; s.p[1] = y; s.p[2] = z; s.v[0] = vx; s.v[1] = vy; s.v[2] = vz; s.life = life; s.size = size; s.shape = shape; s.gmul = gmul;
  s.c0 = R.hot; s.c1 = shape === 3 ? R.deep : R.mid; s.e = e; s.solid = solid; s.floor = floor; emit(g, s);
}
export function glowKit(c) {
  const K = c?.kit; if (!SMOOTH.on || !K || K.glowView) return c; K.glowView = true;
  const g = c.g, gy = (P) => K.raw.ground(P.x, P.z, P.y - 1);
  K.flash = (pos, o = {}) => { const R = ramp(o.color || '#ffd24a'), r = o.r ?? 1.2, life = o.life ?? .22;
    puff(g, pos.x, pos.y, pos.z, R, Math.max(.8, Math.min(2.4, r * .8)), life * 1.4, r > 3 ? 1 : 1.3, 4); puff(g, pos.x, pos.y, pos.z, R, Math.max(1, Math.min(3.2, r * 1.2)), life * 1.8, r > 3 ? .5 : .7, 1); // (big ones capped: a soft flare, never a white sheet)
    if (r >= 1) groundLight(c, pos, { color: o.color, r: Math.min(4, r * 1.3), life: life * 2.2, e: .32, lamp: r >= 2 });
    return K.add(null, life); };
  K.shock = (pos, o = {}) => { const life = o.life ?? .45, Q = { x: pos.x, y: o.y ?? gy(pos), z: pos.z }, r0 = o.r0 ?? .4, r1 = o.r1 ?? 3, op = o.opacity ?? 1; // (a thick bright ring: a hot one, a wider soft one, its light on the ground)
    glowRing(c, Q, { color: o.color || '#ffd8a0', r0, r: r1, life, e: 1.35 * op, w: .16 }); glowRing(c, Q, { color: o.color || '#ffd8a0', r0: r0 * .9, r: r1 * .93, life: life * 1.1, e: .9 * op, delay: .02 });
    groundLight(c, Q, { color: o.color || '#ffd8a0', r: Math.max(r0, r1) * .85, life: life * 1.4, e: .3 * op, lamp: false });
    if (o.upd) { const r0 = o.r0 ?? .4, r1 = o.r1 ?? 3; return K.add(null, life, (e, k) => o.upd(e, k, r0 + (r1 - r0) * (1 - (1 - k) ** 2))); } return K.add(null, life); };
  K.trail = (getPos, o = {}) => { const R = ramp(o.color || '#ffb050'), every = Math.max(.022, (o.every ?? .025) * 1.3), size = Math.max(.3, (o.size ?? .16) * 3.4), life = (o.life ?? .35) * 1.1, rise = o.rise ?? 0, stop = o.stopAt ?? 1, j = o.jitter ?? .06; let acc = 0, n = 0;
    return K.add(null, o.dur ?? 1, (e, k, dt) => { const p = k < stop ? getPos() : null; if (!p) { acc = 0; return k >= 1 - 1e-6 ? false : undefined; } acc += dt;
      while (acc >= every) { acc -= every; n++; puff(g, p.x + (Math.random() - .5) * j, p.y + (Math.random() - .5) * j, p.z + (Math.random() - .5) * j, R, size, life, 1, 1, 0, rise, 0);
        if (n % 3 === 0) puff(g, p.x, p.y, p.z, R, .028, life * 1.2, 1.3, 2, (Math.random() - .5) * 2.4, .6 + Math.random() * 1.6, (Math.random() - .5) * 2.4, 1, gy(p) + .03); }
      if (k >= 1 - 1e-6) return false; }); };
  K.debris = (pos, o = {}) => { const n = Math.max(2, Math.round((o.n ?? 6) * .8)), cols = o.colors || ['#8a7058', '#c8a878', '#5a4a3a'], fl = gy(pos) + .05;
    for (let i = 0; i < n; i++) { const a = (o.a0 ?? 0) + (o.spread ?? TAU) * (i + Math.random() * .7) / n, sp = (o.speed ?? 4) * (.6 + Math.random() * .7), r0 = o.r0 ?? 0;
      puff(g, pos.x + Math.sin(a) * r0, pos.y + (o.y0 ?? .2), pos.z + Math.cos(a) * r0, ramp(cols[i % cols.length]), (o.size ?? .16) * 1.5 * (.7 + Math.random() * .6), (o.life ?? 1.1) * .7, .9, 3, Math.sin(a) * sp, (o.up ?? 5) * (.7 + Math.random() * .6), Math.cos(a) * sp, 1, fl, .8); }
    return []; };
  K.runes = (pos, o = {}) => { // (no glyph sprites: soft motes of light circling up as the runes did, each its own little wake)
    const n = o.n ?? 6, R = ramp(o.color || '#ffd24a'), r = o.r ?? 1.6, life = o.life ?? 1, y0 = pos.y + (o.y ?? .4), sz = (o.size ?? .55) * .55, x0 = pos.x, z0 = pos.z; let acc = 0;
    return [K.add(null, life + (o.delay ?? 0) * n, (e, k, dt) => { acc += dt; if (acc < .03) return; acc = 0;
      for (let i = 0; i < n; i++) { const t = e.t - (o.delay ?? 0) * i; if (t < 0 || t > life) continue; const q = t / life, a = i / n * TAU + (o.a0 || 0) + q * (o.spin ?? .6), rr0 = r * (o.out ? 1 + q * o.out : 1), f = q < .15 ? q / .15 : q > .7 ? (1 - q) / .3 : 1;
        puff(g, x0 + Math.sin(a) * rr0, y0 + q * (o.rise ?? .8), z0 + Math.cos(a) * rr0, R, sz * (.6 + .4 * f), .2, .9 * f); } })]; };
  K.impact = (pos, o = {}) => { const col = o.color || '#ffd24a'; K.flash({ x: pos.x, y: pos.y + (o.h ?? 1), z: pos.z }, { color: col, r: o.r ?? 1.4, life: o.life ?? .2 });
    if (o.ring !== false) K.shock(pos, { color: col, r0: .2, r1: o.ringR ?? 1.4, life: .3 });
    if (o.chips) K.debris({ x: pos.x, y: pos.y + (o.h ?? 1) * .6, z: pos.z }, { n: o.chips, colors: o.chipColors || [col], size: .1, speed: 3, up: 3, life: .6 }); };
  return c;
}
// a column of light standing on P (a pillar, a beam from the sky) in the shared glow draw: soft glows stacked up to h, a flare at its
// foot, sparks rising along it. o.color, w (its width, .6), life (.45), n (stacked glows, 9), up (sparks, 8), delay
export function column(c, P, h, o = {}) {
  const g = c.g || c, R = ramp(o.color || '#ffd24a'), w = o.w ?? .6, life = o.life ?? .45, n = o.n ?? 9, d = o.delay || 0;
  for (let i = 0; i < n; i++) { const q = (i + .5) / n; _sp.delay = d + q * .05; puff(g, P.x, P.y + q * h, P.z, R, w * (1.25 - q * .5), life * (1 - q * .3), .8, 1, 0, 1.2, 0); }
  _sp.delay = d; puff(g, P.x, P.y + .2, P.z, R, w * 2.2, life * .8, 1.1, 4);
  for (let i = 0, m = o.up ?? 8; i < m; i++) { const a = Math.random() * TAU; _sp.delay = d + Math.random() * life * .5; puff(g, P.x + Math.sin(a) * w * .4, P.y + Math.random() * h * .6, P.z + Math.cos(a) * w * .4, R, .03, life, 1.3, 2, 0, h * 1.6, 0, -.2); }
  _sp.delay = 0; groundLight(c, P, { color: o.color, r: w * 2.6, life: life * 1.3, delay: d, e: .4 });
}
// a blessing's aura round a figure standing at P (a buff, a shield, a heal: what column 2's ring is to a nova): a thick ring of light
// on the ground at r, its light, a soft halo at the chest, motes rising round it. o.color, r (1.2), life (.7), h (rise, 1.8), delay
// Phase C: a halo of soft light held round a moving prop (getPos(): its centre, null when it is gone): its own colour through and
// through (no white-hot heart, the prop is the bright thing), few overlapping puffs, so it reads as a glow round the shape, not a fog
// over it. o.color, o.size (m), o.dur, o.every; no draw of its own (the shared glow draw)
export function halo(c, getPos, o = {}) {
  const R = blueOf(ramp(o.color || '#9a6aff')), size = o.size ?? 1, every = o.every ?? .09, life = o.life ?? .3, j = o.jitter ?? .15; let acc = every;
  return c.kit.add(null, o.dur ?? 1, (e, k, dt) => { const p = getPos(); if (!p) return k >= 1 - 1e-6 ? false : undefined; acc += dt;
    while (acc >= every) { acc -= every; puff(c.g, p.x + (Math.random() - .5) * j, p.y + (Math.random() - .5) * j, p.z + (Math.random() - .5) * j, R, size * (.85 + Math.random() * .3), life, o.e ?? .7, 1); }
    if (k >= 1 - 1e-6) return false; });
}
export function aura(c, P, o = {}) {
  const g = c.g || c, R = ramp(o.color || '#ffd24a'), r = o.r ?? 1.2, life = o.life ?? .7, d = o.delay || 0, Q = { x: P.x, y: (P.y ?? 0), z: P.z }, gy0 = c.kit?.raw?.ground?.(Q.x, Q.z, Q.y) ?? Q.y;
  const G = { x: Q.x, y: gy0, z: Q.z }; // (three rings over each other: one thick bright band, as column 2's)
  glowRing(c, G, { color: o.color, r0: r * .55, r, life: life * .8, e: 1.8, delay: d, w: .22 }); glowRing(c, G, { color: o.color, r0: r * .8, r: r * 1.05, life, e: 1.4, delay: d + .04 }); glowRing(c, G, { color: o.color, r0: r * .9, r: r * 1.12, life: life * 1.1, e: 1, delay: d + .09 });
  groundLight(c, { x: Q.x, y: gy0, z: Q.z }, { color: o.color, r: r * 1.8, life: life * 1.3, e: .5, delay: d });
  _sp.delay = d; puff(g, Q.x, gy0 + 1.1, Q.z, R, r * 1.3, life * .6, .6, 1);
  for (let i = 0, n = o.n ?? 10; i < n; i++) { const a = i / n * TAU + Math.random() * .4; _sp.delay = d + Math.random() * life * .4; puff(g, Q.x + Math.sin(a) * r * .8, gy0 + .1, Q.z + Math.cos(a) * r * .8, R, .045, life, 1.4, 2, 0, (o.h ?? 1.8) * 1.6, 0, -.15); }
  _sp.delay = 0;
}
// each skill's run behind glowKit (its source still what warm.js reads: String(run))
// AURA (optional): { id: [at, colour, r] }: a blessing's aura round her at that moment of the cast (buffs read as clearly as a nova),
// bigger and longer by the skill's tier
const AURA_K = { low: 1, mid: 1.25, high: 1.5, ult: 1.8 };
export function glowPack(P, AURA = null) {
  for (const id in P) { const s = P[id], run = s?.run; if (typeof run !== 'function') continue; const A = AURA?.[id];
    s.run = function (c) { glowKit(c); if (A && SMOOTH.on && c?.at) c.at(A[0], null, () => { const k = AURA_K[tierOf(c)] || 1; aura(c, c.p.pos, { color: A[1], r: A[2] * k, life: .7 + .25 * k, h: 1.4 + .6 * k, n: Math.round(8 * k) }); }); return run.call(this, c); };
    s.run.toString = () => String(run); }
  return P;
}

// ------------------------------------------------------------------------------------------------ smooth shapes (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): this batch's signature props were voxel masks (bolts, discs, crowns,
// clouds, a bird, a grate); they are drawn here as smooth vector shapes in the old effects' language: soft outlines in stepped
// tones (white-hot heart, its colour, a deep rim), pxify's dithered fade. b08 / b09 / b10 (the rest of the wizard) use them too.
//   steps(hex, n, hot)      a colour's ramp of n tones, deep (0) to white-hot (n-1)
//   vgeo(key, build)        a cached geometry of flat vertex-coloured triangles, built once by build(B) in unit size with
//                           B.disc / ring / star / ray / poly / seg / tri / quad / bolt, B.plane('xy' | 'xz' | 'yz') to draw in another
//                           plane, B.both(f) (f drawn in the upright and the flat plane: reads from the high camera and from the side)
//   pv(key, build, o)       a pooled model of it (vfx.js pooled: built once per free slot, handed out again when the kit drops it),
//                           in the pooled voxels' material settings (vertex colours, pxify, double sided, single pass), so it shares
//                           their one program (warm.js's voxel sample: run code calling pv( / vox( ) and fxrun.js draws them as
//                           one run. o.r its radius (m), o.flat laid on the ground, o.z its +x turned to +z (lookAt aims it),
//                           o.lift its tone, o.order its render order (8: one run with the others). fade(grp, k) its opacity
//   burst(c, P, o)          a ray starburst (the old ultimates' moment), camera-facing or o.flat
//   link(c, A, B, o)        a lightning bolt between two points; pillar(c, P, h, o) a vertical one facing the camera
// The fire skills' ground mark is vfx.js burn (the shared light burn, was the kit's dark 'scorch').
// CANDIDATES FOR THE KIT (vfx.js): steps / vgeo / pv / burst / link / pillar.
const VG = new Map(), _vc = new THREE.Color(), _vw = new THREE.Color();
export function steps(hex, n = 4, hot = '#fffbea') {
  const out = []; for (let i = 0; i < n; i++) { const k = i / Math.max(1, n - 1); _vc.set(hex); if (k < .34) _vc.multiplyScalar(.6 + k * 1.2); else _vc.lerp(_vw.set(hot), (k - .34) * 1.05); out.push('#' + _vc.getHexString()); }
  return out;
}
export function vgeo(key, build) {
  let G = VG.get(key); if (G) return G;
  const pos = [], col = [], uv = [], nor = []; let pl = 'xy';
  const V = (x, y, hex) => { if (pl === 'xz') pos.push(x, 0, -y); else if (pl === 'yz') pos.push(0, y, x); else pos.push(x, y, 0); _vc.set(hex); col.push(_vc.r, _vc.g, _vc.b); uv.push(x * .5 + .5, y * .5 + .5); nor.push(0, 0, 1); };
  const B = {
    plane(p) { pl = p; return B; },
    both(f) { for (const p of ['xy', 'xz']) { pl = p; f(B); } pl = 'xy'; return B; },
    tri(x0, y0, h0, x1, y1, h1, x2, y2, h2) { V(x0, y0, h0); V(x1, y1, h1); V(x2, y2, h2); return B; },
    quad(x0, y0, x1, y1, x2, y2, x3, y3, h0, h1 = h0) { B.tri(x0, y0, h0, x1, y1, h0, x2, y2, h1); B.tri(x0, y0, h0, x2, y2, h1, x3, y3, h1); return B; },
    // a band of an annulus, r0 to r1, between angles a0 and a1 (0 = +x); w(t) scales its thickness along it (a crescent's taper)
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
    // a disc in stepped tones: tones[0] at the rim ... the last at the heart; sy squashes it (an almond)
    disc(cx, cy, r, tones, n = 28, sy = 1) {
      const k = tones.length;
      for (let j = 0; j < k; j++) {
        const ro = r * (1 - j / k), ri = r * (1 - (j + 1) / k), h = tones[j];
        if (ri <= 1e-4) for (let i = 0; i < n; i++) { const b0 = i / n * TAU, b1 = (i + 1) / n * TAU; B.tri(cx, cy, h, cx + Math.cos(b0) * ro, cy + Math.sin(b0) * ro * sy, h, cx + Math.cos(b1) * ro, cy + Math.sin(b1) * ro * sy, h); }
        else B.ring(cx, cy, ri, ro, tones[j + 1] ?? h, h, 0, TAU, n, null, sy); // (its inner edge the next tone in: a smooth gradient, Phase C)
      }
      return B;
    },
    star(cx, cy, n, ro, ri, hc, he = hc, rot = 0) {
      for (let i = 0; i < n * 2; i++) { const b0 = rot + i / (n * 2) * TAU, b1 = rot + (i + 1) / (n * 2) * TAU, r0 = i % 2 ? ri : ro, r1 = i % 2 ? ro : ri;
        B.tri(cx, cy, hc, cx + Math.cos(b0) * r0, cy + Math.sin(b0) * r0, r0 === ro ? he : hc, cx + Math.cos(b1) * r1, cy + Math.sin(b1) * r1, r1 === ro ? he : hc); }
      return B;
    },
    ray(cx, cy, a, r0, r1, w, h0, h1 = h0) { const c = Math.cos(a), s = Math.sin(a), px = -s * w / 2, py = c * w / 2; B.tri(cx + c * r0 + px, cy + s * r0 + py, h0, cx + c * r1, cy + s * r1, h1, cx + c * r0 - px, cy + s * r0 - py, h0); return B; },
    poly(pts, hex) { for (let i = 1; i + 1 < pts.length; i++) B.tri(pts[0][0], pts[0][1], hex, pts[i][0], pts[i][1], hex, pts[i + 1][0], pts[i + 1][1], hex); return B; },
    seg(x0, y0, x1, y1, w0, w1, h0, h1 = h0) { const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L; return B.quad(x0 + nx * w0 / 2, y0 + ny * w0 / 2, x0 - nx * w0 / 2, y0 - ny * w0 / 2, x1 - nx * w1 / 2, y1 - ny * w1 / 2, x1 + nx * w1 / 2, y1 + ny * w1 / 2, h0, h1); },
    // a jagged bolt through the points (a glow band in `glow`, a white-hot core), tapering to its ends; forks as [i, len, side]
    bolt(pts, w, glow, core, forks = []) {
      const n = pts.length - 1, tp = (i) => .45 + .55 * Math.sin(PI * Math.min(1, Math.max(0, i / n)));
      for (let i = 0; i < n; i++) B.seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w * tp(i), w * tp(i + 1), glow);
      for (const [i, len, s] of forks) { const [x, y] = pts[i], [x1, y1] = pts[Math.min(n, i + 1)], a = Math.atan2(y1 - y, x1 - x) + s * .7; B.seg(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, w * .55, w * .1, glow); }
      for (let i = 0; i < n; i++) B.seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w * .38 * tp(i), w * .38 * tp(i + 1), core);
      return B;
    },
  };
  build(B);
  G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  G.computeBoundingSphere(); G.userData.cached = true; VG.set(key, G); return G;
}
export function pv(key, build, o = {}) {
  const k = key + '|' + (o.lift ?? .1) + (o.flat ? 'f' : '') + (o.z ? 'z' : '') + (o.order ?? 8);
  const grp = pooled(k, () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
    pxify(m, PX.flat, 0, o.lift ?? .1); if (SMOOTH.on) pxSmooth(m); m.userData.own = true; // (Phase C: smooth light, no steps, no dither)
    const mesh = new THREE.Mesh(vgeo(key, build), m); mesh.renderOrder = o.order ?? 8; mesh.frustumCulled = false;
    if (o.z) mesh.rotation.y = -PI / 2;
    if (o.flat) mesh.rotation.x = -PI / 2;
    const g0 = new THREE.Group(); g0.add(mesh); g0.userData.mats = [m]; g0.userData.inner = mesh; return g0;
  });
  grp.userData.op = o.opacity ?? 1; grp.userData.inner.scale.setScalar(o.r ?? 1); grp.userData.inner.rotation.z = 0; grp.quaternion.identity(); grp.rotation.set(0, 0, 0);
  setOpacity(grp, grp.userData.op);
  return grp;
}
export const fade = (grp, k) => setOpacity(grp, grp.userData.op * k);
const BURST_V = (col, n) => (B) => { const T = steps(col, 4); for (let i = 0; i < n; i++) B.ray(0, 0, i / n * TAU, .1, i % 2 ? .62 : 1, i % 2 ? .12 : .2, T[i % 2 ? 1 : 2], T[3]); B.disc(0, 0, .28, [T[2], T[3], '#ffffff'], 18); };
export function burst(c, P, o = {}) {
  if (SMOOTH.on) { // (Phase C: the ultimates' moment a soft gold-white flare, rays with trails, ground light, smoke by tier)
    const col = o.col || '#ffd24a', r = o.r ?? 3; if (o.flat) { glowRing(c, P, { color: col, r0: r * .2, r, life: (o.life ?? .35) * 1.2, e: (o.opacity ?? 1) * .9 }); return c.kit.add(null, o.life ?? .35); }
    glowBurst(c, P, { color: col, size: Math.min(2.2, r * .45) * (o.opacity ?? 1), rays: o.n ?? 12, n: 12, r: r * .7, speed: 6 + r }); return c.kit.add(null, o.life ?? .35);
  }
  const col = o.col || '#ffd24a', n = o.n ?? 12, m = pv('burst' + col + n, BURST_V(col, n), { order: o.order, opacity: o.opacity }), inner = m.userData.inner, r = o.r ?? 3, life = o.life ?? .35, spin = o.spin ?? .7;
  m.position.set(P.x, P.y, P.z); if (o.flat) m.rotation.set(-PI / 2, 0, 0);
  return c.kit.add(m, life, (e, k, dt, cam) => { if (cam && !o.flat) m.quaternion.copy(cam.quaternion); inner.scale.setScalar(r * (.3 + .7 * (1 - (1 - Math.min(1, k * 2.4)) ** 2))); inner.rotation.z = spin * e.t; fade(m, k < .5 ? 1 : (1 - k) / .5); });
}
// jagged bolts, seeded (three of each, picked per strike): along x from -1 to 1
const jag = (seed, n, amp) => { let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const out = []; for (let i = 0; i <= n; i++) out.push([-1 + 2 * i / n, i === 0 || i === n ? 0 : (r() - .5) * amp * 2]); return out; };
const BOLT_V = (seed, glow, core) => (B) => B.both(() => B.bolt(jag(seed, 9, .2), .16, glow, core, [[3, .3, 1], [6, .25, -1]]));
const PILLAR_V = (seed, glow, core) => (B) => { const P = jag(seed, 11, .09).map(([x, y]) => [y, x]); B.bolt(P, .1, glow, core, [[4, .22, 1], [8, .18, -1]]); };
// a lightning bolt from A to B (roll leans it back toward the camera); o.pal { W, B } as the masks' palettes were
export function link(c, A, B, o = {}) {
  const v = o.v ?? ((Math.random() * 3) | 0), w = o.w ?? 1, life = o.life ?? .16, P = o.pal || BOLT_PAL;
  const m = pv('bolt' + v + P.B, BOLT_V(7 + v * 16, P.B, P.W)); m.rotation.order = 'YZX';
  const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, h = Math.hypot(dx, dz), d = Math.max(.2, Math.hypot(h, dy));
  m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); m.rotation.set(o.roll ?? -.6, Math.atan2(dx, dz) - PI / 2, Math.atan2(dy, h)); m.scale.set(d / 2, 1.4 * w, 1.4 * w);
  if (SMOOTH.on) boltGlow(c, A, B, jagOf(7 + v * 16, 9, .2), P.B, w, life, 0);
  return c.kit.add(m, life, (e, k) => { const j = .8 + (((e.t * 60) | 0) % 3) * .15; m.scale.y = 1.4 * w * j; m.scale.z = 1.4 * w * j; fade(m, k < .5 ? 1 : (1 - k) * 2); });
}
// Phase C: a bolt's glow in the shared draw: soft light along its jagged line (thick, it reads from the far camera), two branches
// flung off it, a flare and light where it strikes. J its jag points (x -1..1 along, y across), side 0: the offsets go up, 1: sideways
const JAG = new Map(), jagOf = (seed, n, amp) => { const k = seed + ':' + n; let J = JAG.get(k); if (!J) JAG.set(k, (J = jag(seed, n, amp))); return J; };
const BLUE = new Map(), blueOf = (R) => { let b = BLUE.get(R); if (!b) BLUE.set(R, (b = { hot: R.mid, mid: R.mid, deep: R.deep })); return b; }; // (its glow its own colour all through: the white is the bolt's core)
const BOLT_GLOW = { '#7ac8ff': '#2a7aff', '#ffd24a': '#ff9a10' }; // (the glow deeper than the bolt's own pale tone: blue round white, not a white fog)
function boltGlow(c, A, B, J, col0, w, life, side) {
  const col = BOLT_GLOW[col0] || col0, g = c.g, R = ramp(col), RB = blueOf(R), dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, L = Math.max(.2, Math.hypot(dx, dy, dz)), h = Math.hypot(dx, dz), sx = side ? (h > .01 ? dz / h : .7) : 0, sz = side ? (h > .01 ? -dx / h : -.7) : 0;
  for (let i = 0; i < J.length; i++) { const q = (J[i][0] + 1) / 2, o = J[i][1] * L * .5, x = A.x + dx * q + sx * o, y = A.y + dy * q + (side ? 0 : o), z = A.z + dz * q + sz * o;
    puff(g, x, y, z, RB, .44 * w, life * 1.6, 1.4, 1);
    if (i === 3 || i === 6) for (let b = 0; b < 2; b++) { const a = Math.random() * TAU, sp = 4 + Math.random() * 3; puff(g, x, y, z, R, .05 * w, life * 1.6, 1.5, 2, Math.sin(a) * sp, (Math.random() - .3) * sp, Math.cos(a) * sp); } }
  puff(g, B.x, B.y, B.z, R, .55 * w, life * 1.8, 1.2, 4); puff(g, B.x, B.y, B.z, RB, 1.3 * w, life * 2.2, .8, 1);
  groundLight(c, B, { color: col, r: 1.6 * w, life: life * 3, e: .4, lamp: w >= 1.2 });
}
const _ptA = { x: 0, y: 0, z: 0 }, _ptB = { x: 0, y: 0, z: 0 };
// a vertical bolt standing at P, hgt tall, always facing the camera; o.drop: it strikes down from its top over that time
export function pillar(c, P, hgt, o = {}) {
  const v = o.v ?? ((Math.random() * 3) | 0), w = o.w ?? 1, life = o.life ?? .22, y0 = P.y, Q = o.pal || BOLT_PAL;
  const m = pv('pillar' + v + Q.B, PILLAR_V(5 + v * 12, Q.B, Q.W)), sx = 2.6 * w;
  m.position.set(P.x, y0 + hgt / 2, P.z); m.scale.set(sx, hgt / 2, 1);
  if (SMOOTH.on) { _ptA.x = _ptB.x = P.x; _ptA.z = _ptB.z = P.z; _ptA.y = y0 + hgt; _ptB.y = y0; boltGlow(c, _ptA, _ptB, jagOf(5 + v * 12, 11, .2), Q.B, w, life, 1); } // (Phase C: its glow, struck to the ground)
  return c.kit.add(m, life, (e, k, dt, cam) => {
    if (cam) m.rotation.y = Math.atan2(cam.position.x - m.position.x, cam.position.z - m.position.z);
    const q = o.drop ? Math.min(1, e.t / o.drop) : 1; m.scale.y = hgt / 2 * q; m.position.y = y0 + hgt - hgt * q / 2;
    m.scale.x = sx * (.8 + (((e.t * 50) | 0) % 3) * .2); fade(m, k < .55 ? 1 : (1 - k) / .45);
  });
}

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// (were voxel masks; unit size, x and y from -1 to 1 unless said; each skill's own shape and palette)
// a flat disc / ring from above (N x N), each cell's char from its radius r and angle a (b10.js's masks still use it)
export function disc(N, cell) {
  const C = (N - 1) / 2, rows = [];
  for (let y = 0; y < N; y++) { let s = ''; for (let x = 0; x < N; x++) { const dx = x - C, dy = y - C; s += cell(Math.hypot(dx, dy), Math.atan2(dy, dx), dx, dy); } rows.push(s); }
  return rows;
}
const ALL3 = (B, f) => { for (const p of ['xy', 'xz', 'yz']) { B.plane(p); f(); } B.plane('xy'); }; // (three crossed planes: round from any side)
const CROSS = (B, f) => { for (const p of ['xy', 'yz']) { B.plane(p); f(); } B.plane('xy'); }; // (two upright planes: a column)
// a flame tongue, upright: a round base, a pointed licking tip, nested in stepped tones (rim deep, heart white-hot)
const tongue = (B, cx, cy, s, tones, lean = .15) => {
  const n = tones.length;
  for (let j = 0; j < n; j++) {
    const k = 1 - j / n * .78, h = tones[j], by = cy - .55 * s * k + j * .05 * s;
    B.disc(cx, by, .42 * s * k, [h], 16);
    B.poly([[cx - .42 * s * k, by], [cx + lean * s * k, cy + .95 * s * k], [cx + .42 * s * k, by]], h);
    B.poly([[cx - .3 * s * k, by + .2 * s * k], [cx - .05 * s * k + lean * .6 * s, cy + .55 * s * k], [cx - .05 * s * k, by]], h);
  }
};
const FIRE = ['#a8280c', '#ff6a1a', '#ffb43a', '#fff0c0'];
// Ember Bolt: a small fireball, nose to +x: a white-gold head, flame streaming back (crossed planes)
const COMET_V = (B) => B.both(() => {
  B.seg(.35, 0, -1, 0, .62, .04, FIRE[0], FIRE[0]); B.seg(.35, .1, -.75, .2, .32, .02, FIRE[1], FIRE[0]); B.seg(.35, -.1, -.7, -.22, .3, .02, FIRE[1], FIRE[0]);
  B.seg(.35, 0, -.55, 0, .36, .03, FIRE[2], FIRE[1]); B.disc(.48, 0, .46, FIRE, 20);
});
// Icy Shard: a long crystal, nose to +x, a bright ridge along it
const SHARD_V = (B) => B.both(() => {
  B.poly([[1, 0], [.5, .2], [-.95, .07], [-1, 0], [-.95, -.07], [.5, -.2]], '#3a7ab8');
  B.poly([[.96, 0], [.5, .14], [-.9, .04], [-.9, -.04], [.5, -.14]], '#8ad8ff');
  B.poly([[.96, 0], [.5, .08], [-.6, .02], [.5, 0]], '#d8f6ff'); B.seg(-.7, 0, .92, 0, .02, .05, '#ffffff', '#ffffff');
});
// Cinder Mark's brand over the foe: a burning ring round a flame, a white-gold heart
const CINDER_V = (B) => { B.ring(0, 0, .74, 1, '#c83a10', '#ff9a3a', 0, TAU, 36); B.ring(0, 0, .86, .94, '#ffd88a', '#ffd88a', 0, TAU, 36); tongue(B, 0, -.05, .66, FIRE, .05); };
// Spell Focus: an arcane prism, front view: four facets, light from the top left
const FOCUS_V = (B) => {
  B.poly([[0, 1], [-.62, 0], [0, 0]], '#d8c8ff'); B.poly([[0, 1], [0, 0], [.62, 0]], '#9a7aff'); B.poly([[-.62, 0], [0, -1], [0, 0]], '#7a5ae8'); B.poly([[0, 0], [0, -1], [.62, 0]], '#4e34b0');
  B.poly([[0, .5], [-.22, 0], [0, -.3], [.22, 0]], '#ffffff'); B.ring(0, 0, .9, 1, '#c8b8ff', '#ffffff', 0, TAU, 32, (t) => (t % .25 < .12 ? 1 : 0));
};
// Flame Blink: a burning footprint (flat, toes to +x) and the column of fire she goes up in (upright)
const FOOT_V = (B) => { B.plane('xz'); B.disc(-.1, 0, .62, ['#c83a10', '#ff8a2a', '#ffd06a', '#fff0c0'], 18, .62); for (let i = 0; i < 3; i++) B.disc(.62, (i - 1) * .3, .16, ['#ff8a2a', '#ffd06a'], 10); B.ray(-.1, 0, PI, .5, 1, .3, '#ff6a1a', '#c83a10'); };
const FIRECOL_V = (B) => CROSS(B, () => { tongue(B, 0, -.2, 1.05, ['#c83a10', '#ff6a1a', '#ffb43a', '#ffe8a0', '#ffffff'], .1); });
// Heat Engine's furnace grate, from above: an iron-red ring with eight teeth, glowing bars inside, a white-gold heart
const GRATE_V = (B) => {
  B.plane('xz'); B.disc(0, 0, .78, ['#ff7a1a', '#ff9a2a'], 30);
  for (let i = -3; i <= 3; i++) B.seg(i * .2, -Math.sqrt(Math.max(0, .6 - (i * .2) ** 2)), i * .2, Math.sqrt(Math.max(0, .6 - (i * .2) ** 2)), .07, .07, '#a83a14', '#a83a14');
  B.ring(0, 0, .74, .92, '#8a3418', '#d0602a', 0, TAU, 40); for (let i = 0; i < 8; i++) B.ray(0, 0, i / 8 * TAU, .88, 1, .26, '#d0602a', '#ffb060');
  B.disc(0, 0, .3, ['#ffc84a', '#fff0c0', '#ffffff'], 18);
};
// Ash Prison's bar: a charcoal column (lifted to warm grey) with ember seams, crumbling at the top (two crossed planes)
const BAR_V = (B) => CROSS(B, () => {
  B.seg(0, -1, 0, .86, .34, .26, '#4a3a34', '#6a5a50'); B.seg(-.06, -1, -.06, .8, .12, .08, '#2e2420', '#4a3a34');
  for (const [y0, y1, x] of [[-.8, -.42, .07], [-.25, .12, -.06], [.3, .62, .06]]) { B.seg(x, y0, -x, y1, .09, .07, '#c83a10', '#ff7a1a'); B.seg(x, y0, -x, y1, .04, .03, '#ffc84a', '#fff0c0'); }
  B.tri(-.1, .86, '#8a7a70', 0, 1, '#c8b8a8', .08, .86, '#8a7a70');
});
// Scorch Field's flame tongue (upright, turned to the camera)
const FLAME_V = (B) => tongue(B, 0, -.1, .9, FIRE, .18);
// Inferno Ribbon's ember (a link of the ribbon: round from any side)
const BLOB_V = (B) => ALL3(B, () => B.disc(0, 0, 1, ['#c83a10', '#ff7a1a', '#ffc84a', '#fff0c0'], 14));
// Prometheus' fire bird, from above, head to +x: swept wings in flame tones, a fanned tail of tongues
const BIRD_V = (B) => {
  B.plane('xz'); const T = ['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc84a', '#fff0c0'];
  for (const s of [1, -1]) {
    B.poly([[.35, .1 * s], [-.05, 1 * s], [-.35, .95 * s], [-.25, .55 * s], [-.4, .3 * s], [-.25, .08 * s]], T[1]);
    B.poly([[.3, .1 * s], [0, .82 * s], [-.22, .72 * s], [-.12, .4 * s], [-.2, .1 * s]], T[2]);
    for (let i = 0; i < 4; i++) B.ray(-.15 - i * .05, (.35 + i * .18) * s, PI + .25 * s, 0, .4 - i * .04, .14, T[2], T[0]);
    B.seg(.3, .12 * s, -.05, .9 * s, .06, .02, T[4], T[3]);
  }
  for (let i = -2; i <= 2; i++) B.ray(-.35, 0, PI + i * .22, 0, .65 - Math.abs(i) * .08, .2, T[2], i ? T[0] : T[1]);
  B.disc(.1, 0, .3, [T[2], T[3], T[4]], 16, .6); B.disc(.55, 0, .16, [T[3], T[4]], 12); B.tri(.68, .06, T[3], .9, 0, '#ffffff', .68, -.06, T[3]);
};
// Volt Spear: a javelin of lightning, a gold head, nose to +x
const VSPEAR_V = (B) => B.both(() => {
  B.bolt([[-1, 0], [-.7, .05], [-.4, -.04], [-.1, .04], [.3, -.03], [.56, 0]], .2, '#6ab8ff', '#f0f8ff');
  B.poly([[1, 0], [.56, .16], [.5, 0], [.56, -.16]], '#ffd24a'); B.poly([[.96, 0], [.6, .07], [.6, -.07]], '#fff2b0');
});
// Static Crown: a gold band with five crackling spikes, front view
const CROWN_V = (B) => {
  B.quad(-1, -.62, 1, -.62, 1, -.28, -1, -.28, '#a87a20', '#ffd24a'); B.seg(-1, -.36, 1, -.36, .07, .07, '#fff2b0', '#fff2b0');
  for (let i = 0; i < 5; i++) { const x = -.8 + i * .4, h = i % 2 ? .55 : .85; B.tri(x - .17, -.3, '#5a9ae8', x, h, '#ffffff', x + .17, -.3, '#5a9ae8'); B.tri(x - .07, -.3, '#bfe4ff', x, h * .85, '#ffffff', x + .07, -.3, '#bfe4ff'); B.disc(x, -.45, .08, ['#8ad0ff', '#ffffff'], 10); }
};
// Storm Drum's skin from above: storm-violet skin, a lightning streak across it, a gold rim with eight cords
const DRUM_V = (B) => {
  B.plane('xz'); B.disc(0, 0, .84, ['#4a4a80', '#5a5a98', '#6e6eb0'], 30);
  B.bolt([[-.7, -.2], [-.35, .08], [-.05, -.12], [.3, .14], [.68, -.05]], .14, '#8ad0ff', '#ffffff');
  B.ring(0, 0, .82, 1, '#c8901e', '#ffe08a', 0, TAU, 40); for (let i = 0; i < 8; i++) B.ray(0, 0, i / 8 * TAU + .2, .8, 1.06, .1, '#8a5a20', '#ffd24a');
};
// Cloudbreaker's storm cloud, side view, its left half (the right is drawn mirrored): puffs, lit tops, a dark belly
const CLOUD_V = (s) => (B) => {
  const P = [[.15, .1, .5], [-.35, .05, .45], [-.75, -.15, .3], [.55, -.1, .38], [-.1, .4, .38]];
  for (const [x, y, r] of P) B.disc(x * s, y - .06, r, ['#2e2e50', '#3e3e66'], 16);
  for (const [x, y, r] of P) B.disc(x * s, y + .04, r * .82, ['#5a5a8a', '#8a8ab8', '#b8b8e0'], 16, .85);
  B.quad(-1 * s, -.45, 1 * s, -.45, .9 * s, -.2, -.9 * s, -.2, '#262644', '#3a3a5c');
};
// Stormheart's ring of storm cloud, from above: billowing puffs round her, a lit rim, sparks caught in it
const STORMRING_V = (B) => {
  B.plane('xz');
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = .78 + (i % 2) * .06; B.disc(Math.cos(a) * r, Math.sin(a) * r, .2 + (i % 3) * .03, ['#3e3e66', '#6a6aa0', '#9a9ad0'], 12); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; B.ray(Math.cos(a) * .8, Math.sin(a) * .8, a + PI / 2, -.18, .18, .07, '#bfe4ff', '#ffffff'); }
};
// Wrath of Zeus's storm over the circle, from above: a lumpy disc, dark inside, its edge lit gold-white
const ZEUSCLOUD_V = (B) => {
  B.plane('xz');
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; B.disc(Math.cos(a) * .72, Math.sin(a) * .72, .32, ['#6a6aa0', '#9a9ad0', '#d8d0f0'], 14); }
  B.disc(0, 0, .8, ['#3a3a5c', '#2a2a48', '#3a3a5c'], 28);
};
// Icy Shard's frost on the ground (flat): a six-point star of ice
const FROST_V = (B) => { B.plane('xz'); B.star(0, 0, 6, 1, .3, '#9ae0ff', '#e8faff'); B.star(0, 0, 6, .55, .18, '#ffffff', '#bff4ff', PI / 6); };
// Ash Prison's ring of ash and embers (flat), where the bars stand
const ASH_V = (B) => { B.plane('xz'); B.ring(0, 0, .86, 1, '#6a5a50', '#a89888', 0, TAU, 40); for (let i = 0; i < 16; i++) B.ray(0, 0, i / 16 * TAU, .7, .9, .08, '#ff7a1a', '#ffc84a'); };

// palettes (the bolts')
const BOLT_PAL = { W: '#ffffff', B: '#7ac8ff' };
const BOLT_GOLD = { W: '#fffbe8', B: '#ffd24a' };
const BOLT_FIRE = { W: '#fff0c0', B: '#ff7a1a' };

// a pooled model whose nose (+x) is turned to +z, so lookAt (the projectile stepper's) aims it (b10.js uses it)
export const voxZ = (key, rows, pal, o) => pooled(key, () => { const g = new THREE.Group(), m = voxel(rows, pal, o); m.rotation.y = -PI / 2; g.add(m); g.userData.mats = m.userData.mats; return g; });
// the blows that reach her go through every live change { until, fn(amount, from) -> amount, ent } (b01.js hurtMods' shape:
// both batches share the one g.sv4Hurt, whichever installs it first)
function hurtMods(g) {
  if (g.sv4Hurt) return g.sv4Hurt;
  const M = { list: [] }; let wrapped = null;
  const hook = () => {
    const it = g.items; if (!it || wrapped === it) return; wrapped = it;
    const hurt0 = it.hurt.bind(it);
    it.hurt = (amount, from) => {
      if (M.list.length && amount > 0) {
        const t = g.time || 0;
        for (let i = M.list.length - 1; i >= 0; i--) { const m = M.list[i]; if (m.until < t || m.ent?.dead) { M.list.splice(i, 1); continue; } amount = m.fn(amount, from); }
      }
      return hurt0(amount, from);
    };
  };
  hook();
  g.updaters?.push({ fn: hook }); // (g.items may be replaced: a check a frame, no allocation)
  g.sv4Hurt = M;
  return M;
}
// Heat Engine's numbers: +6% power, +4% for each of her skills that lands while it holds, 3 at most (+18%)
export const HEAT = { p0: .06, step: .04, max: 3 };
function heatTo(g, c, n) {
  const fx = g.skillFx, b = (fx?.buffs || []).find((x) => x.id === 'grp:heat' && x.skill === c.id && x.until > fx.now()); if (!b) return false;
  if (b.base == null) b.base = (b.bonus.power || 0) / HEAT.p0;
  b.bonus.power = b.base * (HEAT.p0 + HEAT.step * n); tickBuffs(fx); return true;
}
export const B07 = { HEAT }; // (the test reads it)

// ------------------------------------------------------------------------------------------------ the skills
export default glowPack({
  // ================================================================================== job 1: Arcana Apprentice (shared by both callings)
  // ---- Ember Bolt (STRIKE): a small fireball from her palm at one foe, embers falling from it; a pop of flame where it lands
  'SKL-120': {
    e: { tgt: 'proj', range: 9, speed: 18, cap: 1, los: true, anim: 'fireball', pv: 67, dur: .5, el: 'fire', tags: ['magic', 'fire', 'projectile', 'single'],
      hits: [{ at: .24, beu: 1.4, travel: true }], cost: 13,
      desc: L('כדור אש קטן נורה מכף היד אל אויב אחד, עד 9 מטרים.', 'A small fireball shot from your palm at one foe, up to 9 m away.', 'Una pequeña bola de fuego lanzada desde tu palma a un enemigo, hasta 9 m.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_120_kindle', .8);
      c.at(.08, null, () => c.kit.flash(at(p, p.facing + .35, .55, 1.25), { color: '#ffb43a', r: .55, life: .18 }));
      runStd(c, {
        launch(c, from) {
          const m = pv('comet', COMET_V, { z: true, r: .62 }); m.position.set(from.x, from.y, from.z);
          return c.kit.add(m, 1.2, (e) => { const s = 1 + Math.sin(e.t * 40) * .08; m.scale.set(s, s, s); });
        },
        fly(c, pos) { if (Math.random() < .45) sparks(g, pos, 1, { colors: ['#ffb43a', '#ff6a1a', '#fff0c0'], speed: .5, gravity: 3, life: .35, size: .07 }); },
        contact(c, P, foe) {
          const Y = foe ? foe.pos.y + 1 : P.y;
          c.kit.flash({ x: P.x, y: Y, z: P.z }, { color: '#ff8a3a', r: 1.1, life: .2 });
          burn(c, P, { r: .75, life: 1.2, color: '#ff6a1a' });
          sparks(g, { x: P.x, y: Y, z: P.z }, 7, { colors: ['#ffc84a', '#ff6a1a', '#c83a10'], speed: 2.4, gravity: 5, life: .5, size: .08 });
          play(foe ? 'sv4_120_pop' : 'sv4_120_fizz', .9);
        },
      });
    },
    sfx: {
      sv4_120_kindle: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 500], [.2, 1800]], a: .02, d: .18, v: .28 }); A.crk(t + .05, .18, 40, .14, 2600); } },
      sv4_120_pop: { rv: .25, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 2600], [.18, 500]], a: .003, d: .2, v: .7 }); A.tone(t, { fc: [[0, 180], [.12, 70]], a: .002, d: .14, v: .35 }); A.crk(t + .02, .2, 60, .2, 3000); } },
      sv4_120_fizz: { rv: .15, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.15, 1500]], d: .15, v: .15 }); } },
    },
  },

  // ---- Mana Veil (BUFF, for both callings): a veil of mana falls round her like a dome and is passed to the allies near her: a
  // shell that takes blows worth 10% of health, on her and on her party within 10 m, for 8 s; she takes 10% less meanwhile
  'SKL-121': {
    e: { tgt: 'self', anim: 'cast', pv: 68, dur: .55, el: 'void', tags: ['buff', 'shield', 'party', 'magic'], buff: { guard: .1, dur: 8, group: 'veil', rank: 1 }, cost: 24, cd: 22,
      desc: L('צעיף של מאנה יורד ככיפה: מגן קסם בולע נזק של 10% מהבריאות, עליך ועל החברים בחבורה עד 10 מטרים, למשך 8 שניות. בזמן הזה הנזק שנספג קטן ב-10%.', 'A veil of mana falls like a dome: a magic shell absorbs damage worth 10% of health, on you and on your party within 10 m, for 8 s. Meanwhile you take 10% less damage.', 'Un velo de maná cae como una cúpula: un escudo mágico absorbe daño por el 10 % de la salud, en ti y en tu grupo a 10 m, durante 8 s. Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_121_weave', .8);
      c.kit.runes(p.pos, { n: 6, r: 1.3, color: '#c8b8ff', life: .5, rise: 1.6, spin: 1.4, y: .2 });
      runStd(c, { buffAt: .28, buff(c) {
        shield(g, { pct: .1, time: 8, party: true, r: 10 });
        c.kit.wall(p.pos, { color: '#b08aff', r0: 1.7, r1: .8, h: 2.3, layers: 3, life: .42 });
        c.kit.groundMark(p.pos, { kind: 'shield', r: 1.3, color: '#b08aff', life: 1.1, grow: .25, rot: p.facing });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#d8c8ff', r: 1.3, life: .2 });
        // the veil passes to each ally near her: a violet spark over each
        const A = g.mageAllies; for (const h of A ? A.list({ r: 10, self: false }) : []) if (h.pos) c.kit.flash({ x: h.pos.x, y: (h.pos.y || p.pos.y) + 1.2, z: h.pos.z }, { color: '#c8b8ff', r: 1, life: .25 });
        play('sv4_121_veil', .8);
      } });
    },
    sfx: {
      sv4_121_weave: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 1200], [.28, 3200]], a: .1, d: .2, v: .12 }); A.tone(t, { w: 'sine', fc: [[0, 660], [.28, 990]], a: .05, d: .25, v: .04, vib: [7, 12, .05] }); } },
      sv4_121_veil: { rv: .5, f(A, t) { for (const [i, f] of [784, 988, 1175].entries()) A.tone(t + i * .04, { w: 'triangle', f, a: .01, d: .55, v: .045 }); A.nz(t, { type: 'highpass', fc: [[0, 5000], [.5, 2500]], a: .02, d: .45, v: .05 }); } },
    },
  },

  // ---- Runic Circle (AOE, the job's 8th): a ring of runes is drawn round her one by one, then the circle flares once: every foe
  // inside (6 at most) is struck and held a moment, and every ally standing inside is mended a little (both callings use it)
  'SKL-122': {
    e: { tgt: 'around', radius: 3.2, cap: 6, los: true, anim: 'summon', pv: 69, dur: .85, el: 'void', tags: ['magic', 'aoe', 'heal', 'party'],
      hits: [{ at: .55, beu: 1.7, heavy: true }], cc: [{ k: 'root', dur: .5, elite: .5, boss: 0 }], cost: 30,
      desc: L('מעגל רונות נחרט סביבך ומתפרץ: כל אויב בתוכו (עד 6) נפגע ונעצר לרגע, וכל חבר בחבורה שעומד בתוכו מתרפא ב-5% מהבריאות.', 'A circle of runes is carved round you and flares: every foe inside (6 at most) is struck and held a moment, and every party member standing inside heals 5% of health.', 'Un círculo de runas se graba a tu alrededor y estalla: cada enemigo dentro (6 como máximo) recibe un golpe y queda sujeto un instante, y cada miembro del grupo que esté dentro se cura un 5 % de la salud.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_122_carve', .8);
      c.kit.groundMark(p.pos, { kind: 'sigil', r: 3.2, color: '#9a7aff', life: 1.15, grow: .45, fade: .25 });
      c.kit.runes(p.pos, { n: 8, r: 3, color: '#c8b8ff', life: .3, rise: .15, spin: .35, delay: .03, y: .15, size: .5 }); // (all gone by the flare: fewer draws there)
      runStd(c, {
        impact(c, h, ctr, foes) {
          partyHeal(g, { pct: .05, time: 2, every: 1, r: 3.2 });
          c.kit.wall(p.pos, { color: '#b08aff', r0: .6, r1: 3.5, h: .9, layers: 1, life: .4 }); // (one layer: the sigil and the foes' own hit stars carry the rest, 3 draws)
          g.shake?.(.1); play('sv4_122_flare', .9);
        },
      });
    },
    sfx: {
      sv4_122_carve: { rv: .3, f(A, t) { for (let i = 0; i < 8; i++) A.tone(t + .05 + i * .05, { w: 'triangle', f: 523 * Math.pow(2, i / 12 * 2), a: .004, d: .12, v: .035 }); A.crinkle(t, .45, .1, 2400, 1.4); } },
      sv4_122_flare: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 150], [.25, 60]], a: .002, d: .25, v: .45 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 3000], [.35, 900]], a: .003, d: .35, v: .35 }); A.tone(t + .02, { w: 'triangle', f: 1047, a: .005, d: .4, v: .05 }); } },
    },
  },

  // ---- Icy Shard (STRIKE): a long ice crystal shot along a line; it pierces up to 3 foes and chills them (slowed 25% for 2 s)
  'SKL-123': {
    e: { tgt: 'line', range: 8, width: 1, cap: 3, los: true, anim: 'wave', pv: 70, dur: .5, el: 'ice', tags: ['magic', 'ice', 'pierce', 'line'],
      hits: [{ at: .28, beu: 1.5 }], cc: [{ k: 'slow', amt: .25, dur: 2 }], cost: 16,
      desc: L('רסיס קרח ארוך נורה בקו וחודר עד 3 אויבים, עד 8 מטרים. הקור מאט אותם ב-25% למשך 2 שניות.', 'A long ice shard shot along a line pierces up to 3 foes, up to 8 m away. The cold slows them by 25% for 2 s.', 'Una larga esquirla de hielo disparada en línea atraviesa a hasta 3 enemigos, hasta 8 m. El frío los ralentiza un 25 % durante 2 s.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_123_form', .8);
      c.at(.12, null, () => {
        const f = c.origin.f, x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y + 1.15, sx = Math.sin(f), sz = Math.cos(f);
        const m = pv('shard', SHARD_V, { r: .85 }); m.rotation.set(-.35, f - PI / 2, 0);
        c.kit.add(m, .3, (e, k) => { const d = .6 + 8 * Math.min(1, e.t / .17); m.position.set(x0 + sx * d, y0 - .15 * k, z0 + sz * d); fade(m, k < .6 ? 1 : (1 - k) / .4); });
        c.kit.trail(() => m.position, { color: '#9ae4ff', size: .13, life: .22, dur: .2, every: .012 }); // (Phase C: a cold streak behind it)
        play('sv4_123_shoot', .8);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const e of foes) { const P = topOf(e, .55); c.kit.flash(P, { color: '#bff4ff', r: .9, life: .16 }); sparks(g, P, 5, { colors: ['#ffffff', '#bff4ff', '#7ad8ff'], speed: 2, gravity: 6, life: .45, size: .07 }); }
          if (foes[0]) { const P = foes[0].pos, m = pv('frost', FROST_V, { lift: 0, order: 4, opacity: .85 }), r = m.userData.inner; m.position.set(P.x, c.kit.raw.ground(P.x, P.z, P.y) + .07, P.z); r.rotation.z = Math.random() * TAU; c.kit.add(m, 1.2, (e, k) => { r.scale.setScalar(1.05 * Math.min(1, .5 + k * 6)); fade(m, k < .6 ? 1 : (1 - k) / .4); }); }
          if (foes.length) play('sv4_123_crack', .9);
        },
      });
    },
    sfx: {
      sv4_123_form: { rv: .2, f(A, t) { for (let i = 0; i < 3; i++) A.tone(t + i * .03, { f: 2600 + i * 700, a: .002, d: .08, v: .03 }); A.crk(t, .1, 80, .1, 5000); } },
      sv4_123_shoot: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 4000], [.15, 1800]], a: .005, d: .15, v: .25 }); } },
      sv4_123_crack: { rv: .25, f(A, t) { A.crk(t, .15, [300, 40], .35, 5200); A.tone(t, { w: 'triangle', fc: [[0, 1900], [.1, 1200]], a: .001, d: .1, v: .07 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v: .4 }); } },
    },
  },

  // ---- Cinder Mark (DEBUFF): an ember flicked from her fingertip brands one foe: it burns 4 s, and a burning brand hangs over it
  // for 6 s while it takes more damage from every source (her party's blows too: a mark both callings set up)
  'SKL-124': {
    e: { tgt: 'mark', range: 9, cap: 1, los: true, anim: 'gaze', pv: 71, dur: .55, el: 'fire', tags: ['magic', 'fire', 'single', 'mark', 'burn'],
      hits: [{ at: .32, beu: .6 }], dot: { kind: 'burn', n: 4, every: 1, beu: .2, rule: 'refresh' }, cc: [{ k: 'mark', dur: 6 }], cost: 22,
      desc: L('גחלת נשלחת מקצה האצבע וצורבת סימן על אויב אחד עד 9 מטרים: הוא בוער 4 שניות, ולמשך 6 שניות מקבל יותר נזק מכל מקור, גם מהחברים בחבורה.', 'An ember flicked from your fingertip brands one foe up to 9 m away: it burns for 4 s, and for 6 s takes more damage from every source, your party\'s blows too.', 'Una brasa lanzada desde la punta del dedo marca a un enemigo a hasta 9 m: arde 4 s y durante 6 s recibe más daño de toda fuente, también de tu grupo.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_124_flick', .8);
      // the ember: from her fingertip to the foe she marks (or straight ahead)
      c.at(.12, null, () => {
        const x0 = p.pos.x + Math.sin(p.facing) * .5, z0 = p.pos.z + Math.cos(p.facing) * .5, y0 = p.pos.y + 1.4, T = c.markTgt, f = p.facing;
        c.kit.core({ x: x0, y: y0, z: z0 }, { color: '#ff8a3a', r: .1, life: .2, upd(e, k) {
          const tx = T ? T.pos.x : x0 + Math.sin(f) * 8, tz = T ? T.pos.z : z0 + Math.cos(f) * 8, ty = T ? T.pos.y + 1.2 : y0;
          e.obj.position.set(x0 + (tx - x0) * k, y0 + (ty - y0) * k + Math.sin(k * PI) * .5, z0 + (tz - z0) * k);
        } });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) return;
          c.kit.flash(topOf(f, .6), { color: '#ff8a3a', r: 1.1, life: .18 });
          // the brand over it while the mark lasts (it outlives the cast; gone with the foe or the mark)
          const m = pv('cinder', CINDER_V, { r: .6 }), until = (g.time || 0) + 6;
          c.kit.raw.add(m, 6, (e, k, dt, cam) => {
            if (!alive(f) || (g.time || 0) > until) return false;
            m.position.set(f.pos.x, f.pos.y + (f.T?.height || 1.8) + 1.25 + Math.sin(e.t * 3) * .06, f.pos.z); bill(m, cam);
            const s = e.t < .2 ? .3 + e.t * 3.5 : 1 + Math.sin(e.t * 9) * .05; m.scale.set(s, s, s); fade(m, k > .93 ? (1 - k) / .07 : .95);
          });
          play('sv4_124_brand', .8);
        },
      });
    },
    sfx: {
      sv4_124_flick: { rv: .1, f(A, t) { A.crk(t, .1, 60, .14, 3000); A.tone(t, { w: 'triangle', fc: [[0, 900], [.12, 1400]], a: .005, d: .12, v: .04 }); } },
      sv4_124_brand: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.4, 1500]], a: .005, d: .4, v: .16 }); A.crk(t, .4, 50, .18, 2400); A.tone(t, { fc: [[0, 120], [.15, 70]], d: .15, v: .3 }); } },
    },
  },

  // ---- Spell Focus (BUFF): a violet ring closes in on her and an arcane prism forms before her chest, spins, and sinks into her:
  // her spells' power +15% for 10 s, their healing too (coordinator 16.11: buff.heal, read by prims.js partyHeal)
  'SKL-125': {
    e: { tgt: 'self', anim: 'fate', pv: 72, dur: .55, el: 'void', tags: ['buff', 'magic', 'power'], buff: { power: .15, heal: .15, dur: 10, group: 'focus', rank: 1 }, cost: 18, cd: 20,
      desc: L('ריכוז עמוק: פריזמה של קסם נבלעת בחזה, ועוצמת הכישופים והריפוי עולה ב-15% למשך 10 שניות.', 'Deep focus: an arcane prism sinks into your chest, and your spells\' power and healing rise by 15% for 10 s.', 'Concentración profunda: un prisma arcano se hunde en tu pecho y el poder y la curación de tus hechizos suben un 15 % durante 10 s.') },
    run(c) {
      const p = c.p;
      play('sv4_125_hum', .8);
      c.kit.shock(p.pos, { color: '#9a7aff', r0: 2.4, r1: .3, life: .38 });
      const m = pv('focus', FOCUS_V, { r: .7 });
      c.kit.add(m, .5, (e, k) => {
        const P = at(p, p.facing, .55 - k * .4, 1.2 + Math.sin(k * PI) * .15); m.position.set(P.x, P.y, P.z); m.rotation.set(0, p.facing + e.t * 9, 0);
        const s = k < .25 ? k / .25 : k < .7 ? 1 : 1 - (k - .7) / .3 * .8; m.scale.set(s, s, s); fade(m, k < .8 ? 1 : (1 - k) / .2);
      });
      c.kit.trail(() => m.position, { color: '#8a5aff', size: .34, life: .32, dur: .42, every: .02 }); // (Phase C: the focus leaves a violet glow)
      runStd(c, { buffAt: .36, buff(c) {
        if (SMOOTH.on) groundLight(c, p.pos, { color: '#9a7aff', r: 1.6, life: .6, e: .4 });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.15, z: p.pos.z }, { color: '#c8b8ff', r: 1.3, life: .2 });
        c.kit.runes(p.pos, { n: 4, r: .7, color: '#9a7aff', life: .7, rise: 1, out: .8, y: .9, size: .4 });
        play('sv4_125_lock', .8);
      } });
    },
    sfx: {
      sv4_125_hum: { rv: .3, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.35, 330]], a: .08, d: .3, v: .04, filt: ['lowpass', 900] }); A.tone(t, { w: 'sine', fc: [[0, 440], [.35, 660]], a: .08, d: .3, v: .04 }); } },
      sv4_125_lock: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', f: 1320, a: .003, d: .35, v: .06 }); A.tone(t + .05, { w: 'triangle', f: 1760, a: .003, d: .3, v: .04 }); A.nz(t, { type: 'highpass', f: 5000, d: .08, v: .1 }); } },
    },
  },

  // ---- Novice Convergence (STRIKE): three small spheres (fire, ice, lightning) rise round her and curve in to meet on one foe
  // at the same instant: one heavy three-coloured blow, and the foe is slowed a moment
  'SKL-127': {
    e: { tgt: 'mark', range: 8, cap: 1, los: true, anim: 'prophecy', pv: 73, dur: .7, el: 'void', tags: ['magic', 'fire', 'ice', 'lightning', 'single'],
      hits: [{ at: .5, beu: 1.9, heavy: true }], cc: [{ k: 'slow', amt: .3, dur: 1.5 }], cost: 26,
      desc: L('שלושה כדורים קטנים, אש, קרח וברק, עולים סביבך ונפגשים יחד באויב אחד עד 8 מטרים. הפגיעה מאטה אותו ב-30% לרגע.', 'Three small spheres, fire, ice and lightning, rise round you and meet together on one foe up to 8 m away. The blow slows it by 30% for a moment.', 'Tres pequeñas esferas, fuego, hielo y rayo, se alzan a tu alrededor y se juntan sobre un enemigo a hasta 8 m. El golpe lo ralentiza un 30 % un instante.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_127_rise', .8);
      const COLS = ['#ff7a1a', '#7ad8ff', '#fff2a0'], SIDE = [-1.2, 0, 1.2];
      c.at(.08, null, () => {
        const f = p.facing, T = c.markTgt, aim = T ? null : c.aimPoint(8);
        for (let i = 0; i < 3; i++) {
          const s0 = at(p, f + SIDE[i], .9, i === 1 ? 2.1 : 1.4), x0 = s0.x, y0 = s0.y, z0 = s0.z;
          const ce = c.kit.core(s0, { color: COLS[i], r: .2, life: .42, upd(e, k) {
            const tx = T ? T.pos.x : aim.x, tz = T ? T.pos.z : aim.z, ty = T ? T.pos.y + 1.1 : p.pos.y + 1.1, q = k < .25 ? 0 : (k - .25) / .75, qq = q * q;
            const bow = Math.sin(q * PI) * .9 * (i - 1); // (the outer two curve wide, the middle one arcs over)
            e.obj.position.set(x0 + (tx - x0) * qq + Math.cos(f) * bow, y0 + (ty - y0) * qq + (i === 1 ? Math.sin(q * PI) * .6 : 0) + (k < .25 ? k * .6 : .15), z0 + (tz - z0) * qq - Math.sin(f) * bow);
          } });
          c.kit.trail(() => (ce.dead ? null : ce.obj.position), { color: COLS[i], size: .12, life: .26, dur: .42 }); // (Phase C: each its coloured wake)
        }
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? topOf(f, .55) : { x: ctr.x, y: ctr.y + 1, z: ctr.z };
          c.kit.flash(P, { color: '#ffffff', r: 1.5, life: .2 });
          for (let i = 0; i < 3; i++) c.kit.flash({ x: P.x + Math.sin(i * 2.1) * .35, y: P.y + Math.cos(i * 2.1) * .3, z: P.z }, { color: COLS[i], r: .8, life: .2 });
          sparks(g, P, 9, { colors: COLS, speed: 2.6, gravity: 4, life: .5, size: .08 });
          if (f) g.hitstop?.(.04); play(f ? 'sv4_127_meet' : 'sv4_120_fizz', .9);
        },
      });
    },
    sfx: {
      sv4_127_rise: { rv: .3, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 392], [.4, 784]], a: .02, d: .4, v: .04 }); A.tone(t + .02, { w: 'triangle', fc: [[0, 494], [.4, 988]], a: .02, d: .38, v: .035 }); A.tone(t + .04, { w: 'triangle', fc: [[0, 587], [.4, 1175]], a: .02, d: .36, v: .03 }); } },
      sv4_127_meet: { rv: .35, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.2, 600]], a: .002, d: .22, v: .6 }); A.crk(t, .12, 200, .25, 4000); A.tone(t, { fc: [[0, 220], [.2, 80]], a: .002, d: .2, v: .35 }); A.tone(t + .01, { w: 'triangle', f: 1568, a: .003, d: .3, v: .04 }); } },
    },
  },

  // ================================================================================== job 2: Prometheus' Flame (the stolen fire)
  // ---- Flame Blink (MOBILITY, pure: decisions.js PURE_MOBILITY, cd 4): she goes up in a column of fire and steps out of another
  // 7 m ahead; burning footprints are left along the way. No blow; for a moment none lands on her (i-frames)
  'SKL-128': {
    e: { tgt: 'dash', move: 7, width: 1.2, cap: 1, anim: 'dash', pv: 74, dur: .4, el: 'fire', tags: ['movement', 'mobility', 'fire'], iframes: .3, hits: [], cost: 22, cd: 4,
      desc: L('הבזק של להבה: היעלמות בעמוד אש והופעה 7 מטרים קדימה, ועקבות בוערים נשארים מאחור. בלי נזק; לרגע קצר שום מכה לא פוגעת.', 'A flash of flame: you vanish in a column of fire and step out 7 m ahead, leaving burning footprints. No damage; for a brief moment no blow lands on you.', 'Un destello de llama: desapareces en una columna de fuego y reapareces 7 m más adelante, dejando huellas ardientes. Sin daño; por un instante ningún golpe te alcanza.') },
    run(c) {
      const g = c.g, p = c.p; let went = 0, lx = 0, lz = 0, step = 0;
      play('sv4_128_ignite', .9);
      runStd(c, {
        dashStart(c) {
          lx = p.pos.x; lz = p.pos.z;
          c.kit.afterimage(p.rig, { color: '#ff6a1a', op: .7, life: .3 });
          c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#ff9a3a', r: 1.8, life: .22 });
          sparks(g, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, 10, { colors: ['#ffc84a', '#ff6a1a', '#fff0c0'], speed: 1.6, gravity: -3, life: .6, size: .09 });
        },
        dashStep(c, pos) {
          went += Math.hypot(pos.x - lx, pos.z - lz); lx = pos.x; lz = pos.z;
          if (went < .85) return; went = 0; step++;
          const f = p.facing, side = step % 2 ? .16 : -.16, x = pos.x + Math.cos(f) * side, z = pos.z - Math.sin(f) * side, gy = c.kit.raw.ground(x, z, pos.y);
          if (SMOOTH.on) { groundLight(c, { x, y: gy, z }, { color: '#ff7a1a', r: .42, life: 1.3, e: 1.1, lamp: false }); puff(g, x, gy + .1, z, ramp('#ffb43a'), .16, .5, 1, 1, 0, .5, 0); return; } // (Phase C: burning steps of light)
          const m = pv('foot', FOOT_V, { r: .3, lift: 0 }); m.position.set(x, gy + .06, z); m.rotation.set(0, f - PI / 2, 0);
          lasting(c, c.kit.add(m, 1.3, (e, k) => fade(m, k < .5 ? 1 : (1 - k) / .5)), 1.3);
        },
        dashEnd(c, pos) {
          c.kit.flash({ x: pos.x, y: pos.y + 1.1, z: pos.z }, { color: '#ffb43a', r: 1.4, life: .2 });
          c.kit.shock(pos, { color: '#ff7a1a', r0: .3, r1: 1.6, life: .3 });
          sparks(g, { x: pos.x, y: pos.y + .6, z: pos.z }, 8, { colors: ['#ffc84a', '#ff6a1a'], speed: 2.2, gravity: 2, life: .5, size: .08 });
          play('sv4_128_step', .8);
        },
      });
    },
    sfx: {
      sv4_128_ignite: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 600], [.1, 3200], [.3, 700]], a: .01, d: .3, v: .45 }); A.crk(t + .02, .25, 50, .2, 2600); } },
      sv4_128_step: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 500], [.15, 1800]], a: .005, d: .15, v: .3 }); A.tone(t, { fc: [[0, 160], [.1, 90]], d: .1, v: .2 }); } },
    },
  },

  // ---- Heat Engine (BUFF, accumulating): a furnace grate kindles under her feet and turns with her: her spells' power +6% for
  // 12 s, and each other skill of hers that lands while it burns stokes it +4% more (3 times at most: +18%); the grate glows
  // hotter and a ring of fire leaps up at each stoke
  'SKL-129': {
    e: { tgt: 'self', anim: 'rise', pv: 75, dur: .6, el: 'fire', tags: ['buff', 'fire', 'power'], buff: { power: .06, dur: 12, group: 'heat', rank: 1 }, cost: 26, cd: 24,
      desc: L('מנוע החום ניצת מתחת לרגליים: עוצמת הכישופים עולה ב-6% למשך 12 שניות, ועוד 4% על כל כישור שפוגע בזמן הזה (עד 18%).', 'The heat engine kindles under your feet: your spells\' power rises by 6% for 12 s, and 4% more for every skill that lands meanwhile (up to 18%).', 'El motor de calor se enciende bajo tus pies: el poder de tus hechizos sube un 6 % durante 12 s, y un 4 % más por cada habilidad que acierte mientras tanto (hasta un 18 %).') },
    run(c) {
      const g = c.g, p = c.p, core = c.core; let n = 0, glow = 0; const seen = new Set();
      play('sv4_129_kindle', .9);
      runStd(c, { buffAt: .3, buff(c) {
        c.kit.wall(p.pos, { color: '#ff7a1a', r0: .4, r1: 1.5, h: 1.6, layers: 3, life: .45 });
        sparks(g, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, 10, { colors: ['#ffc84a', '#ff6a1a', '#fff0c0'], speed: 1.2, gravity: -4, life: .8, size: .08 });
        const m = pv('grate', GRATE_V, { r: 1.05 });
        const ent = lasting(c, c.kit.add(m, 12, (e, k) => {
          const gy = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y); m.position.set(p.pos.x, gy + .07, p.pos.z); m.rotation.set(0, e.t * (.6 + n * .5), 0);
          glow = Math.max(0, glow - .02); const s = (e.t < .25 ? e.t / .25 : 1) * (1 + n * .1 + glow * .15); m.scale.set(s, 1, s);
          fade(m, (.5 + n * .14 + glow * .2) * (k > .96 ? (1 - k) / .04 : 1));
        }), 12);
        const off = core.on((ev) => {
          if (ev.type === 'cleanup' && ev.cast === c) { off(); return; }
          if (ev.type !== 'strike' || !ev.cast || ev.cast === c || ev.cast.id === c.id || ent.dead || n >= HEAT.max || seen.has(ev.cast.serial)) return;
          seen.add(ev.cast.serial);
          if (!heatTo(g, c, n + 1)) return;
          n++; glow = 1;
          c.kit.wall(p.pos, { color: n === HEAT.max ? '#fff0c0' : '#ff9a3a', r0: .4, r1: 1.4 + n * .2, h: 1 + n * .3, layers: 2, life: .35 });
          play('sv4_129_stoke', .6 + n * .1);
        });
        play('sv4_129_roar', .8);
      } });
    },
    sfx: {
      sv4_129_kindle: { rv: .2, f(A, t) { A.crk(t, .3, [20, 80], .18, 2200); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.3, 700]], a: .1, d: .2, v: .4 }); } },
      sv4_129_roar: { rv: .35, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 500], [.15, 2600], [.5, 400]], a: .02, d: .45, v: .4 }); A.tone(t, { w: 'sawtooth', fc: [[0, 70], [.4, 95]], a: .05, d: .4, v: .1, filt: ['lowpass', 500] }); } },
      sv4_129_stoke: { rv: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 800], [.08, 3000], [.25, 600]], a: .005, d: .22, v: .4 }); A.metal(t, 330, [1, 2.1], [.25, .1], [.3, .2], .08); } },
    },
  },

  // ---- Ash Prison (CONTROL): eight charcoal bars split with ember seams rise round the spot she chooses: up to 4 foes inside are
  // held fast 1.5 s, then the bars crumble to ash and they wade on slowed 40% for 4 s. No damage; it keeps its cooldown
  'SKL-130': {
    e: { tgt: 'point', range: 8, radius: 2.2, cap: 4, los: true, anim: 'summon', pv: 76, dur: .7, el: 'fire', tags: ['magic', 'control', 'root', 'slow'], hits: [], cost: 28, cd: 14,
      desc: L('כלא של עמודי פחם צומח סביב המקום שנבחר: עד 4 אויבים בתוכו נתקעים למשך 1.5 שניות, ואז העמודים מתפוררים לאפר והם מואטים ב-40% למשך 4 שניות.', 'A prison of charcoal bars rises round the spot you choose: up to 4 foes inside are held for 1.5 s, then the bars crumble to ash and they are slowed by 40% for 4 s.', 'Una prisión de barras de carbón surge alrededor del punto que eliges: hasta 4 enemigos dentro quedan sujetos 1,5 s; luego las barras se deshacen en ceniza y quedan ralentizados un 40 % durante 4 s.') },
    run(c) {
      const g = c.g, core = c.core; let held = [];
      play('sv4_130_grind', .8);
      runStd(c, {});
      c.finish(2.2);
      c.at(.3, 'launch', () => {
        const P = c.point; if (!P) return;
        { const m = pv('ash', ASH_V, { lift: 0, order: 4, opacity: .8 }); m.position.set(P.x, c.kit.raw.ground(P.x, P.z, P.y) + .07, P.z); c.kit.add(m, 2.1, (e, k) => { m.userData.inner.scale.setScalar(2.4 * Math.min(1, .6 + k * 3)); fade(m, k < .8 ? 1 : (1 - k) / .2); }); }
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8, x = P.x + Math.sin(a) * 2.2, z = P.z + Math.cos(a) * 2.2, gy = c.kit.raw.ground(x, z, P.y);
          const b = pv('bar', BAR_V, { r: 1.05, lift: -.12 }); b.rotation.set(0, a, (i % 2 ? .06 : -.06));
          c.kit.add(b, 1.85, (e) => {
            const t = e.t, up = t < .15 ? ease(t / .15) : 1, sink = t > 1.6 ? (t - 1.6) / .25 : 0;
            b.position.set(x, gy - 1.2 + up * 2.25 - sink * 1.6, z); fade(b, 1 - sink);
          });
        }
        sparks(g, { x: P.x, y: P.y + .2, z: P.z }, 10, { colors: ['#ff6a1a', '#3a2e26', '#8a7a70'], speed: 2.4, gravity: 3, life: .6, size: .1 });
      });
      c.at(.45, 'impact', () => {
        const P = c.point; if (!P) return;
        held = core.targets({ kind: 'circle', x: P.x, z: P.z, r: 2.2, cap: 4, los: { x: P.x, z: P.z } });
        for (const f of held) { core.cc(c, f, { k: 'root', dur: 1.5, elite: .5, boss: 0 }, P); c.kit.flash(topOf(f, .5), { color: '#ff8a3a', r: .8, life: .15 }); }
        g.shake?.(.12); play('sv4_130_shut', .9);
      });
      c.at(1.95, 'impact', () => {
        const P = c.point; if (!P) return;
        for (const f of held) { if (!alive(f) || (f.slow >= 1 && f.slowT > .12)) continue; if (f.slow >= 1) { f.slow = 0; f.slowT = 0; } core.cc(c, f, { k: 'slow', amt: .4, dur: 4 }, P); } // (the root's own hold ends first: slowBy keeps the larger)
        c.kit.debris({ x: P.x, y: P.y + .8, z: P.z }, { n: 12, colors: ['#8a7a70', '#4a3e36', '#c8b8a8'], size: .14, speed: 2.6, up: 1.5, gravity: 4, life: 1.1, r0: 2 });
        play('sv4_130_crumble', .8);
      });
    },
    sfx: {
      sv4_130_grind: { rv: .25, f(A, t) { A.nz(t + .25, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.2, 900]], a: .02, d: .2, v: .5 }); A.crk(t + .25, .2, [40, 120], .22, 1600, 'bandpass'); } },
      sv4_130_shut: { rv: .35, f(A, t) { A.tone(t, { fc: [[0, 130], [.2, 55]], a: .002, d: .22, v: .5 }); A.crk(t, .15, 160, .3, 2000); A.metal(t, 260, [1, 2.3], [.3, .1], [.25, .15], .06); } },
      sv4_130_crumble: { rv: .3, f(A, t) { A.crk(t, .45, [200, 20], .25, 1400); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 1500], [.4, 300]], a: .01, d: .4, v: .3 }); } },
    },
  },

  // ---- Inferno Ribbon (AOE): a ribbon of fire leaves her hand, reaches the foe she points at and coils round it, rising and
  // tightening: four turns, each a blow on it and on every foe close to it (5 at most)
  'SKL-131': {
    e: { tgt: 'mark', range: 9, radius: 2.4, cap: 5, los: true, anim: 'wave', pv: 77, dur: 1, el: 'fire', tags: ['magic', 'fire', 'aoe'],
      hits: [{ at: .38, beu: .6, n: 4, every: .14, r: 2.4 }], cost: 20,
      desc: L('סרט של אש יוצא מהיד, מגיע לאויב שנבחר עד 9 מטרים ומתפתל סביבו ארבע פעמים: כל פיתול פוגע בו ובכל אויב קרוב אליו (עד 5).', 'A ribbon of fire leaves your hand, reaches the foe you choose up to 9 m away and coils round it four times: each coil strikes it and every foe close to it (5 at most).', 'Una cinta de fuego sale de tu mano, alcanza al enemigo elegido a hasta 9 m y se enrosca a su alrededor cuatro veces: cada vuelta lo golpea a él y a cada enemigo cercano (5 como máximo).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_131_unfurl', .85);
      c.at(.1, null, () => {
        const T = c.markTgt, aim = T ? null : c.aimPoint(9), x0 = p.pos.x + Math.sin(p.facing) * .5, z0 = p.pos.z + Math.cos(p.facing) * .5, y0 = p.pos.y + 1.3;
        // the ribbon: fourteen pooled embers along the head's last positions (a ring of numbers, shifted in place: no allocation)
        const N = 14, H = new Float32Array(N * 3), segs = [];
        for (let j = 0; j < N; j++) { H[j * 3] = x0; H[j * 3 + 1] = y0; H[j * 3 + 2] = z0; const m = pv('rib', BLOB_V, { r: .2 }); m.position.set(x0, y0, z0); m.scale.setScalar(.01); segs.push(m); c.kit.add(m, .9); }
        // the head: out to the foe (.1-.3), then four turns round it, rising and tightening (.3-.95)
        c.kit.add(null, .9, (e, k) => {
          const t = e.t, cx = T ? T.pos.x : aim.x, cz = T ? T.pos.z : aim.z, cy = (T ? T.pos.y : aim.y) + .4; let hx, hy, hz;
          if (t < .2) { const q = t / .2; hx = x0 + (cx - x0) * q; hy = y0 + (cy + .2 - y0) * q; hz = z0 + (cz - z0) * q; }
          else { const q = Math.min(1, (t - .2) / .65), a = q * TAU * 4, r = 1.6 - q; hx = cx + Math.sin(a) * r; hy = cy + q * 1.6; hz = cz + Math.cos(a) * r; }
          H.copyWithin(3, 0, (N - 1) * 3); H[0] = hx; H[1] = hy; H[2] = hz;
          const fade = k > .85 ? (1 - k) / .15 : 1;
          for (let j = 0; j < N; j++) { segs[j].position.set(H[j * 3], H[j * 3 + 1], H[j * 3 + 2]); segs[j].scale.setScalar((1.5 - j * .075) * fade); }
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          for (const f of foes) c.kit.flash(topOf(f, .5), { color: i % 2 ? '#ffc84a' : '#ff6a1a', r: .7, life: .12 });
          if (i === 3) { c.kit.shock(ctr, { color: '#ff7a1a', r0: .4, r1: 2.6, life: .3 }); sparks(g, { x: ctr.x, y: ctr.y + 2, z: ctr.z }, 8, { colors: ['#ffc84a', '#ff6a1a'], speed: 2, gravity: 4, life: .5, size: .08 }); }
          if (foes.length) play('sv4_131_lash', .6 + i * .1);
        },
      });
    },
    sfx: {
      sv4_131_unfurl: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [.3, 2000], [.9, 900]], a: .05, d: .8, v: .22, am: [14, .4] }); A.crk(t, .9, 40, .12, 2600); } },
      sv4_131_lash: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.1, 700]], a: .003, d: .1, v: .4 }); A.crk(t, .08, 80, .15, 3000); } },
    },
  },

  // ---- Scorch Field (AOE): a carpet of fire spreads over the circle she chooses (telegraphed): flame tongues lick up all over it
  // for 3 s and every foe on it (8 at most) is burnt three times (Roy 19.11: a job-2 skill at most 4 ticks, skillsv4/ticks.js:
  // was six burns of .4 half a second apart, the same 2.4 in all)
  'SKL-132': {
    e: { tgt: 'point', range: 9, radius: 3.4, cap: 8, los: true, tele: true, anim: 'quake', pv: 78, dur: .7, el: 'fire', tags: ['magic', 'fire', 'aoe', 'zone'],
      hits: [{ at: .5, beu: .8, n: 3, every: 1 }], cost: 34,
      desc: L('שטיח של אש נפרש על השטח שנבחר: לשונות אש מתרוממות ממנו 3 שניות, וכל אויב עליו (עד 8) נשרף שלוש פעמים.', 'A carpet of fire spreads over the ground you choose: flame tongues lick up from it for 3 s, and every foe on it (8 at most) is burnt three times.', 'Una alfombra de fuego se extiende sobre el terreno que eliges: lenguas de llama brotan de ella durante 3 s y cada enemigo encima (8 como máximo) arde tres veces.') },
    run(c) {
      const g = c.g;
      const SPOT = [[0, 0], [.4, .55], [1.5, .7], [2.6, .62], [3.7, .75], [4.8, .58], [5.8, .7], [2.1, .3], [4.3, .32]];
      play('sv4_132_draw', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.4, life, color: '#ff6a1a' }); },
        impact(c, h, ctr, foes, i) {
          if (i === 0) {
            burn(c, ctr, { r: 3.6, life: 3, color: '#ff6a1a', grow: .08, fade: .15, opacity: .85 });
            c.kit.wall(ctr, { color: '#ff7a1a', r0: .5, r1: 3.6, h: .5, layers: 2, life: .35 });
            for (let j = 0; j < SPOT.length; j++) {
              const [a, r] = SPOT[j], x = ctr.x + Math.sin(a) * r * 3.2, z = ctr.z + Math.cos(a) * r * 3.2, gy = c.kit.raw.ground(x, z, ctr.y), ph = j * 1.7;
              const m = pv('flame', FLAME_V, { r: .5 });
              c.kit.add(m, 2.85, (e, k, dt, cam) => {
                if (cam) m.rotation.y = Math.atan2(cam.position.x - x, cam.position.z - z);
                const fl = .75 + Math.abs(Math.sin(e.t * 7 + ph)) * .55, s = e.t < .15 ? e.t / .15 : k > .9 ? (1 - k) / .1 : 1;
                m.scale.set(s, s * fl, s); m.position.set(x, gy + .36 * s * fl, z);
              });
            }
            play('sv4_132_whoomp', .9);
          }
          if (foes.length) { for (const f of foes) c.kit.flash(topOf(f, .4), { color: '#ff8a3a', r: .6, life: .12 }); play('sv4_132_burn', .5); }
          sparks(g, { x: ctr.x, y: ctr.y + .4, z: ctr.z }, 4, { colors: ['#ffc84a', '#ff6a1a'], speed: 1.6, gravity: -2, life: .7, size: .08 });
        },
      });
    },
    sfx: {
      sv4_132_draw: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 300], [.45, 1200]], a: .2, d: .25, v: .25 }); } },
      sv4_132_whoomp: { rv: .35, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 400], [.1, 2600], [.5, 500]], a: .01, d: .5, v: .55 }); A.tone(t, { fc: [[0, 110], [.3, 50]], a: .005, d: .3, v: .4 }); A.crk(t + .05, .6, 60, .18, 2400); } },
      sv4_132_burn: { rv: .15, f(A, t) { A.crk(t, .2, 50, .14, 2600); A.nz(t, { type: 'lowpass', f: 1500, a: .01, d: .15, v: .15 }); } },
    },
  },

  // ---- Ember Shield (BUFF): a wall of fire closes round her into a ring of embers at her feet: a fire shell takes blows worth
  // 12% of her health for 8 s, and a foe that strikes her from close by is lashed back with an ember whip (at most every .6 s)
  'SKL-133': {
    e: { tgt: 'self', anim: 'aegis', pv: 79, dur: .55, el: 'fire', tags: ['buff', 'shield', 'fire', 'thorns'], buff: { guard: .1, dur: 8, group: 'ember', rank: 1 }, cost: 30, cd: 22,
      desc: L('שריון של גחלים: מגן אש בולע נזק של 12% מהבריאות למשך 8 שניות, וכל אויב שמכה מקרוב חוטף הצלפת גחל בחזרה. בזמן הזה הנזק שנספג קטן ב-10%.', 'An armour of embers: a fire shell absorbs damage worth 12% of your health for 8 s, and any foe that strikes you from close by is lashed back by an ember whip. Meanwhile you take 10% less damage.', 'Una armadura de brasas: un escudo de fuego absorbe daño por el 12 % de tu salud durante 8 s, y cada enemigo que te golpee de cerca recibe un latigazo de brasa. Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core;
      play('sv4_133_rise', .9);
      runStd(c, { buffAt: .25, buff(c) {
        shield(g, { pct: .12, time: 8 });
        c.kit.wall(p.pos, { color: '#ff6a1a', r0: 1.8, r1: .9, h: 2.1, layers: 3, life: .4 });
        sparks(g, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, 10, { colors: ['#ffc84a', '#ff6a1a', '#c83a10'], speed: 1.8, gravity: 2, life: .6, size: .08 });
        const ring = lasting(c, c.kit.groundMark(p.pos, { kind: 'shield', r: 1.15, color: '#ff7a1a', life: 8, grow: .05, fade: .06, opacity: .85, upd(e) {
          const o = e.obj; o.position.x = p.pos.x; o.position.z = p.pos.z; o.position.y = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .05; o.rotation.z += .01;
        } }), 8);
        let next = 0;
        hurtMods(g).list.push({ until: (g.time || 0) + 8, ent: ring, fn: (a, from) => {
          const t = g.time || 0; if (t < next || !from || !Number.isFinite(from.x)) return a;
          let foe = null, bd = 3.5;
          for (const e of g.enemies || []) { if (!alive(e)) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 4.5) { bd = d; foe = e; } }
          if (!foe || c.done) return a;
          next = t + .6;
          core.strike(c, foe, .6, { from: p.pos });
          link(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, topOf(foe, .55), { pal: BOLT_FIRE, pk: 'f', life: .2, w: 1.2 });
          c.kit.flash(topOf(foe, .55), { color: '#ffb43a', r: .9, life: .15 });
          play('sv4_133_lash', .8);
          return a;
        } });
        play('sv4_133_seal', .8);
      } });
    },
    sfx: {
      sv4_133_rise: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 500], [.25, 2200]], a: .05, d: .25, v: .35 }); A.crk(t, .25, 40, .15, 2400); } },
      sv4_133_seal: { rv: .4, f(A, t) { A.metal(t, 392, [1, 2.02, 3.1], [.3, .18, .08], [.6, .4, .25], .09); A.nz(t, { type: 'lowpass', fc: [[0, 1800], [.4, 500]], a: .005, d: .35, v: .25 }); } },
      sv4_133_lash: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 1200], [.08, 3800]], a: .002, d: .08, v: .3 }); A.crk(t + .02, .12, 120, .2, 3000); } },
    },
  },

  // ---- Furnace Pulse (AOE): she stamps and the furnace in her breathes out three times: three widening heat waves round her,
  // each a blow on every foe near (8 at most); the third, white-hot, throws them back
  'SKL-134': {
    e: { tgt: 'around', radius: 4, cap: 8, los: true, anim: 'slam', pv: 80, dur: .95, el: 'fire', tags: ['magic', 'fire', 'aoe'],
      hits: [{ at: .28, beu: .7, n: 3, every: .24 }], cc: [{ k: 'push', amt: 2.2, every: 3, elite: .5, boss: 0 }], cost: 38,
      desc: L('הכבשן נושם שלוש פעמים: שלושה גלי חום מתרחבים סביבך פוגעים בכל אויב קרוב (עד 8), והגל השלישי, הלוהט מכולם, הודף אותם.', 'The furnace breathes three times: three widening heat waves round you strike every foe near (8 at most), and the third, the hottest, throws them back.', 'El horno respira tres veces: tres olas de calor cada vez más amplias golpean a cada enemigo cercano (8 como máximo), y la tercera, la más ardiente, los repele.') },
    run(c) {
      const g = c.g, p = c.p;
      const COL = ['#c83a10', '#ff7a1a', '#fff0c0'], R = [2.6, 3.4, 4.3];
      play('sv4_134_draw', .8);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          c.kit.wall(p.pos, { color: COL[i], r0: .5, r1: R[i], h: .6 + i * .35, layers: 1, life: .3 + i * .06 });
          if (i === 0) { if (SMOOTH.on) groundLight(c, p.pos, { color: '#ff8a2a', r: 2.6, life: 1.4, e: .5 }); else burn(c, p.pos, { r: 2.1, life: 1.4, color: '#ff8a2a' }); } // (Phase C: the furnace's floor glows, no decal draw)
          if (i === 2) { g.shake?.(.2); g.hitstop?.(.04); }
          sparks(g, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, 4 + i * 3, { colors: ['#ffc84a', '#ff6a1a'], speed: 3 + i, gravity: 3, life: .45, size: .08 });
          play('sv4_134_wave', .6 + i * .2);
        },
      });
    },
    sfx: {
      sv4_134_draw: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.25, 600]], a: .15, d: .1, v: .4 }); } },
      sv4_134_wave: { rv: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.2, 500]], a: .005, d: .2, v: .45 }); A.tone(t, { fc: [[0, 95], [.2, 45]], a: .002, d: .2, v: .45 }); } },
    },
  },

  // ---- Prometheus' Wrath (ULTIMATE II): a circle of warning on the ground (the telegraph); high over it a bird of the stolen fire
  // spreads its wings and wheels once, then dives and bursts: every foe within 5 m (10 at most) is struck hard, burns 4 s, and
  // the light ones are thrown up; burning feathers drift down
  'SKL-135': {
    e: { tgt: 'point', range: 10, radius: 5, cap: 10, los: true, tele: true, anim: 'ult', pv: 81, dur: 2.2, el: 'fire', tags: ['magic', 'fire', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: 1.35, beu: 2.6, heavy: true }], dot: { kind: 'burn', n: 4, every: 1, beu: .15, rule: 'refresh' }, cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 250, cd: 90,
      desc: L('עוף האש של פרומתאוס מופיע גבוה מעל המקום שנבחר, מסתובב, צולל ומתפוצץ: כל אויב ברדיוס 5 מטרים (עד 10) נפגע קשות ובוער 4 שניות, והקלים עפים באוויר.', 'Prometheus\' fire bird appears high above the spot you choose, wheels, dives and bursts: every foe within 5 m (10 at most) is struck hard and burns for 4 s, and the light ones are thrown up.', 'El ave de fuego de Prometeo aparece muy alto sobre el punto que eliges, gira, se lanza en picado y estalla: cada enemigo a 5 m (10 como máximo) recibe un golpe fuerte y arde 4 s, y los ligeros salen despedidos.') },
    run(c) {
      const g = c.g; let P = null;
      play('sv4_135_call', 1);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 5, life, color: '#ff5a1a' }); },
        impact(c, h, ctr, foes) {
          c.kit.wall(ctr, { color: '#ff7a1a', r0: .8, r1: 5.6, h: 1.8, layers: 3, life: .55 });
          c.kit.flash({ x: ctr.x, y: ctr.y + 1.4, z: ctr.z }, { color: '#fff0c0', r: 5, life: .3 });
          burn(c, ctr, { r: 4.8, life: 2.4, color: '#ff5a1a' });
          burst(c, { x: ctr.x, y: ctr.y + 2.2, z: ctr.z }, { col: '#ffb43a', r: 5.2, life: .5, n: 16 });
          c.kit.debris({ x: ctr.x, y: ctr.y + 2.5, z: ctr.z }, { n: 14, colors: ['#ffc84a', '#ff6a1a', '#c83a10'], size: .16, speed: 3, up: 3, gravity: 3, life: 1.6, r0: 1 });
          for (const f of foes) fl(c, topOf(f, .5), { color: '#ffb43a', r: 1, life: .2 }); // (under the HP plates: one draw for all, vfx.js fl)
          g.flash?.(.12, '#ffd8a0'); g.shake?.(.55); g.hitstop?.(.08); play('sv4_135_burst', 1);
        },
      });
      // the bird: appears over the point at .15, wheels once 9 m up (.15-.8), dives onto it (.8-1.35)
      c.at(.15, null, () => {
        P = c.point; if (!P) return;
        const b = pv('bird', BIRD_V, { r: 2 }); b.rotation.order = 'YZX';
        const pos = { x: P.x, y: P.y + 9, z: P.z };
        c.kit.add(b, 1.2, (e) => {
          const t = e.t; let yaw, pitch;
          if (t < .65) { const a = t / .65 * TAU + PI; pos.x = P.x + Math.sin(a) * 3; pos.z = P.z + Math.cos(a) * 3; pos.y = P.y + 9 + Math.sin(t * 6) * .2; yaw = a + PI / 2; pitch = 0; }
          else { const q = Math.min(1, (t - .65) / .55), qq = q * q, sx = P.x + Math.sin(PI) * 3, sz = P.z + Math.cos(PI) * 3; pos.x = sx + (P.x - sx) * qq; pos.z = sz + (P.z - sz) * qq; pos.y = P.y + 9 - 8.5 * qq; yaw = Math.atan2(P.x - sx, P.z - sz); pitch = -1.2 * Math.min(1, q * 2); }
          b.position.set(pos.x, pos.y, pos.z); b.rotation.set(0, yaw - PI / 2, pitch);
          const flap = t < .65 ? .8 + Math.abs(Math.sin(t * 12)) * .25 : .7; b.scale.set(1, 1, flap);
          fade(b, t < .1 ? t / .1 : t > 1.15 ? 0 : 1);
        });
        c.kit.trail(() => pos, { color: '#ff6a1a', size: .35, life: .35, dur: 1.2, every: .02, jitter: .25 });
        play('sv4_135_screech', .8);
      });
    },
    sfx: {
      sv4_135_call: { rv: .5, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 300], [1.2, 1600]], a: .6, d: .6, v: .35 }); A.tone(t, { w: 'sawtooth', fc: [[0, 55], [1.2, 80]], a: .4, d: .8, v: .1, filt: ['lowpass', 400] }); } },
      sv4_135_screech: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 1400], [.25, 2200], [.6, 900]], a: .02, d: .55, v: .05, filt: ['bandpass', 1800, 3], vib: [12, 60, .05] }); A.tone(t + .65, { w: 'sawtooth', fc: [[0, 2400], [.5, 700]], a: .02, d: .5, v: .06, filt: ['bandpass', 1600, 2] }); } },
      sv4_135_burst: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 100], [.5, 32]], a: .002, d: .55, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .6, v: 1 }); A.nz(t, { type: 'lowpass', fc: [[0, 4000], [.8, 600]], a: .005, d: .8, v: .5 }); A.crk(t + .05, .9, [120, 20], .3, 2600); } },
    },
  },

  // ================================================================================== job 3: Storm Caller (Zeus' lightning)
  // ---- Volt Spear (STRIKE): a javelin of lightning with a gold head, thrown flat and fast at one foe up to 12 m; where it bites,
  // a bolt answers from the sky and an ordinary foe reels
  'SKL-136': {
    e: { tgt: 'proj', range: 12, speed: 34, cap: 1, los: true, anim: 'throw', pv: 82, dur: .5, el: 'lightning', tags: ['magic', 'lightning', 'projectile', 'single'],
      hits: [{ at: .26, beu: 2.6, travel: true }], cc: [{ k: 'stagger', dur: .35, elite: .5, boss: 0 }], cost: 20,
      desc: L('חנית ברק מדויקת נזרקת אל אויב אחד עד 12 מטרים, וברק עונה לה מהשמיים. אויב רגיל מתנודד.', 'A precise spear of lightning thrown at one foe up to 12 m away, and a bolt answers it from the sky. An ordinary foe reels.', 'Una lanza de rayo precisa lanzada a un enemigo a hasta 12 m, y un rayo le responde desde el cielo. Un enemigo normal se tambalea.') },
    run(c) {
      const g = c.g;
      play('sv4_136_charge', .8);
      runStd(c, {
        launch(c, from) {
          const m = pv('vspear', VSPEAR_V, { z: true, r: .8 }); m.position.set(from.x, from.y, from.z);
          play('sv4_136_throw', .8);
          const ent = c.kit.add(m, 1, (e) => { const j = (((e.t * 40) | 0) % 2) * .15; m.scale.set(1, 1 + j, 1 + j); });
          c.kit.trail(() => (ent.dead ? null : m.position), { color: '#7ac8ff', size: .2, life: .22, dur: 1, every: .014 }); // (Phase C: a crackling blue wake)
          return ent;
        },
        fly(c, pos) { if (Math.random() < .5) sparks(g, pos, 1, { colors: ['#e8f4ff', '#7ac8ff'], speed: 1.4, gravity: 0, life: .18, size: .06 }); },
        contact(c, P, foe) {
          const B = foe ? { x: foe.pos.x, y: foe.pos.y, z: foe.pos.z } : { x: P.x, y: c.kit.raw.ground(P.x, P.z, P.y - 1), z: P.z };
          pillar(c, B, 4.5, { life: .22, drop: .05, w: 1.1 });
          c.kit.shock(B, { color: '#7ac8ff', r0: .3, r1: 1.6, life: .28 });
          sparks(g, { x: B.x, y: B.y + 1, z: B.z }, 8, { colors: ['#ffffff', '#7ac8ff', '#ffd24a'], speed: 3, gravity: 4, life: .4, size: .07 });
          if (foe) g.hitstop?.(.05);
          play(foe ? 'sv4_136_hit' : 'sv4_136_crack', .9);
        },
      });
    },
    sfx: {
      sv4_136_charge: { rv: .15, f(A, t) { const z = A.tone(t, { w: 'sawtooth', fc: [[0, 120], [.25, 240]], a: .02, d: .25, v: .06, filt: ['bandpass', 2000, 1] }); A.lfo(t, .25, 30, 40, z.osc.frequency, 'square'); } },
      sv4_136_throw: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2600], [.12, 1200]], a: .003, d: .12, v: .3 }); A.crk(t, .12, 200, .2, 4500); } },
      sv4_136_hit: { rv: .4, f(A, t) { A.crk(t, .2, [400, 60], .45, 5000); A.tone(t, { fc: [[0, 160], [.3, 50]], a: .002, d: .3, v: .55 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .35, v: .7 }); } },
      sv4_136_crack: { rv: .3, f(A, t) { A.crk(t, .2, [300, 40], .3, 5000); A.nz(t, { type: 'lowpass', f: 1500, d: .2, v: .3 }); } },
    },
  },

  // ---- Static Crown (BUFF): a bolt drops onto her head and leaves a crown of static there, a gold band with five crackling
  // spikes that hovers over her for 12 s: critical chance +12% and casting speed +10%. A blessing of her own hand, nothing round
  // her body (Stormheart's storm is the aura)
  'SKL-137': {
    e: { tgt: 'self', anim: 'thunder', pv: 83, dur: .55, el: 'lightning', tags: ['buff', 'lightning', 'crit'], buff: { crit: .12, atkSpeed: .1, dur: 12, group: 'crown', rank: 1 }, cost: 40, cd: 26,
      desc: L('ברק נוחת על הראש ומשאיר כתר של חשמל סטטי: למשך 12 שניות הסיכוי לפגיעה קריטית עולה ב-12% ומהירות ההטלה ב-10%.', 'A bolt lands on your head and leaves a crown of static: for 12 s your critical chance rises by 12% and your casting speed by 10%.', 'Un rayo cae sobre tu cabeza y deja una corona de estática: durante 12 s tu probabilidad de crítico sube un 12 % y tu velocidad de lanzamiento un 10 %.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_137_build', .8);
      runStd(c, { buffAt: .22, buff(c) {
        pillar(c, { x: p.pos.x, y: p.pos.y + 2, z: p.pos.z }, 5, { life: .2, drop: .04, w: .9 });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 2.1, z: p.pos.z }, { color: '#e8f4ff', r: 1.4, life: .2 });
        c.kit.shock(p.pos, { color: '#7ac8ff', r0: .3, r1: 1.4, life: .25 });
        const m = pv('crown', CROWN_V, { r: .78 });
        lasting(c, c.kit.add(m, 12, (e, k, dt, cam) => {
          m.position.set(p.pos.x, p.pos.y + 2.35 + Math.sin(e.t * 2.5) * .04, p.pos.z); bill(m, cam);
          const j = (((e.t * 24) | 0) % 5 === 0) ? 1.15 : 1, s = e.t < .2 ? e.t / .2 : 1; m.scale.set(s, s * j, s);
          fade(m, k > .97 ? (1 - k) / .03 : 1);
          if (Math.random() < .04) sparks(g, { x: p.pos.x + (Math.random() - .5) * .9, y: p.pos.y + 2.55, z: p.pos.z }, 1, { colors: ['#ffffff', '#8ad0ff'], speed: .8, gravity: 0, life: .15, size: .05 });
        }), 12);
        play('sv4_137_crown', .8);
      } });
    },
    sfx: {
      sv4_137_build: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 2000], [.2, 6000]], a: .1, d: .1, v: .1, am: [40, .7] }); } },
      sv4_137_crown: { rv: .45, f(A, t) { A.crk(t, .15, [300, 60], .35, 5000); A.metal(t + .03, 1568, [1, 1.5, 2.01], [.25, .15, .1], [.6, .4, .3], .06); A.tone(t + .03, { w: 'triangle', f: 2093, a: .005, d: .5, v: .03 }); } },
    },
  },

  // ---- Storm Drum (STRIKE): a drum of storm cloud with a gold rim appears over one foe up to 9 m; she beats it four times, boom,
  // boom, ba-BOOM: each beat a bolt straight down onto the foe, the last the heaviest (an ordinary foe reels from it)
  'SKL-138': {
    e: { tgt: 'mark', range: 9, cap: 1, los: true, anim: 'flurry', pv: 84, dur: .95, el: 'lightning', tags: ['magic', 'lightning', 'single', 'combo'],
      hits: [{ at: .22, beu: .7 }, { at: .44, beu: .7 }, { at: .62, beu: .6 }, { at: .74, beu: 1.2, heavy: true }], cost: 44,
      desc: L('תוף של סערה מופיע מעל אויב אחד עד 9 מטרים: ארבע פעימות ברק בקצב, בום, בום, בה-בום, והאחרונה כבדה מכולן ומטלטלת אויב רגיל.', 'A storm drum appears over one foe up to 9 m away: four lightning beats in rhythm, boom, boom, ba-boom, the last the heaviest; an ordinary foe reels from it.', 'Un tambor de tormenta aparece sobre un enemigo a hasta 9 m: cuatro latidos de rayo con ritmo, bum, bum, ba-bum, el último el más fuerte; un enemigo normal se tambalea.') },
    run(c) {
      const g = c.g, core = c.core; let beat = 0;
      const drumAt = () => { const T = c.markTgt, A = T || c.aimPoint(9); return { x: A.pos ? A.pos.x : A.x, y: (A.pos ? A.pos.y : A.y) + 3.4, z: A.pos ? A.pos.z : A.z }; };
      c.at(.06, null, () => {
        const m = pv('drum', DRUM_V, { r: 1 });
        c.kit.add(m, .92, (e, k) => {
          const P = drumAt(); m.position.set(P.x, P.y, P.z); m.rotation.set(0, e.t * .8, 0);
          beat = Math.max(0, beat - .08); const s = (e.t < .12 ? e.t / .12 : 1) * (1 - beat * .25); m.scale.set(s, 1 + beat, s); fade(m, k > .85 ? (1 - k) / .15 : 1);
        });
        play('sv4_138_appear', .7);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const last = h.heavy, f = foes[0], D = drumAt(), B = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : { x: D.x, y: D.y - 3.4, z: D.z };
          beat = 1; if (SMOOTH.on) { const R = ramp(last ? '#ff9a10' : '#2a7aff'); puff(g, D.x, D.y, D.z, R, last ? 1.6 : 1.1, .35, .8, 1); } // (Phase C: the drum lights on each beat)
          pillar(c, B, 3.3, { life: last ? .25 : .14, drop: .03, w: last ? 1.6 : .9, pal: last ? BOLT_GOLD : BOLT_PAL, pk: last ? 'g' : 'b' });
          c.kit.shock(B, { color: last ? '#ffd24a' : '#7ac8ff', r0: .3, r1: last ? 2 : 1.1, life: .25 });
          if (f) c.kit.flash(topOf(f, .55), { color: last ? '#fff2c0' : '#bfe4ff', r: last ? 1.4 : .8, life: .14 });
          if (last && f) { core.cc(c, f, { k: 'stagger', dur: .4, elite: .5, boss: 0 }); g.hitstop?.(.05); g.shake?.(.15); }
          play(last ? 'sv4_138_boom' : 'sv4_138_beat', .8 + i * .05);
        },
      });
    },
    sfx: {
      sv4_138_appear: { rv: .3, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 150], [.2, 400]], a: .08, d: .15, v: .35 }); } },
      sv4_138_beat: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 140], [.12, 60]], a: .002, d: .14, v: .7 }); A.crk(t, .08, 300, .25, 5000); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .1, v: .5 }); } },
      sv4_138_boom: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 120], [.3, 40]], a: .002, d: .35, v: .9 }); A.crk(t, .25, [500, 50], .45, 5000); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .35, v: .9 }); A.metal(t, 880, [1, 1.5], [.2, .1], [.4, .3], .05); } },
    },
  },

  // ---- Lightning Loom (STRIKE): she sweeps her hand and threads of lightning stretch between the foe she points at and every foe
  // round it (5 at most), woven like a loom: a loop through them all and a spoke from each to the first. Three pulses run through
  // the weave, each a blow on all of them
  'SKL-139': {
    e: { tgt: 'mark', range: 9, radius: 4.5, cap: 5, los: true, anim: 'sweep', pv: 85, dur: .9, el: 'lightning', tags: ['magic', 'lightning', 'aoe', 'chain'],
      hits: [{ at: .3, beu: .8, n: 3, every: .2, r: 4.5 }], cost: 42,
      desc: L('חוטי ברק נמתחים בין האויב שנבחר (עד 9 מטרים) לבין כל האויבים סביבו (עד 5), שזורים כמו נול: שלוש פעימות עוברות בחוטים ופוגעות בכולם.', 'Threads of lightning stretch between the foe you choose (up to 9 m away) and every foe round it (5 at most), woven like a loom: three pulses run through them and strike them all.', 'Hilos de rayo se tienden entre el enemigo que eliges (a hasta 9 m) y cada enemigo a su alrededor (5 como máximo), tejidos como un telar: tres pulsos los recorren y golpean a todos.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_139_spin', .8);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          if (!foes.length) { if (i === 0) play('sv4_136_crack', .5); return; }
          const first = foes[0], hand = at(p, p.facing + .4, .5, 1.3), life = .19, pal = i === 2 ? BOLT_GOLD : BOLT_PAL, pk = i === 2 ? 'g' : 'b';
          if (i === 0) link(c, hand, topOf(first, .55), { life, pal, pk, w: 1.1 });
          // the loop: the foes in order of their angle round the first, each to the next; the spokes: each to the first
          const rest = foes.slice(1).sort((a, b) => Math.atan2(a.pos.x - first.pos.x, a.pos.z - first.pos.z) - Math.atan2(b.pos.x - first.pos.x, b.pos.z - first.pos.z));
          for (let j = 0; j < rest.length; j++) {
            link(c, topOf(first, .55), topOf(rest[j], .55), { life, pal, pk, v: (i + j) % 3 });
            if (rest.length > 1 && (j < rest.length - 1 || rest.length > 2)) link(c, topOf(rest[j], .5), topOf(rest[(j + 1) % rest.length], .5), { life, pal, pk, v: (i + j + 1) % 3, w: .8 });
          }
          play('sv4_139_pulse', .7 + i * .1);
        },
      });
    },
    sfx: {
      sv4_139_spin: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1000], [.3, 3000]], a: .05, d: .25, v: .16, am: [35, .6] }); } },
      sv4_139_pulse: { rv: .3, f(A, t) { const z = A.tone(t, { w: 'sawtooth', f: 180, a: .002, d: .16, v: .14, filt: ['bandpass', 2600, 1] }); A.lfo(t, .16, 50, 120, z.osc.frequency, 'square'); A.crk(t, .15, 250, .3, 4500); } },
    },
  },

  // ---- Charge Reservoir (BUFF): she gathers a ball of crackling charge in her raised hand and holds it up to 10 s; her next
  // skill blow that lands sets it free: a heavy bolt leaps from her to the foe it struck
  'SKL-140': {
    e: { tgt: 'self', anim: 'heal', pv: 86, dur: .55, el: 'lightning', tags: ['buff', 'lightning', 'charge'], buff: { dur: 10, group: 'reservoir', rank: 1 }, cost: 46, cd: 18,
      desc: L('כדור של מטען חשמלי נאסף ביד ונשמר עד 10 שניות: מכת הכישור הבאה שפוגעת משחררת אותו כברק כבד אל האויב שנפגע.', 'A ball of electric charge gathers in your hand and is held for up to 10 s: your next skill blow that lands sets it free as a heavy bolt at the foe it struck.', 'Una bola de carga eléctrica se reúne en tu mano y se mantiene hasta 10 s: tu siguiente golpe de habilidad que acierte la libera como un rayo pesado contra el enemigo golpeado.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core; let state = 'gather', grow = 0;
      play('sv4_140_gather', .85);
      const hand = { x: 0, y: 0, z: 0 }, place = () => { const f = p.facing + .55; hand.x = p.pos.x + Math.sin(f) * .45; hand.y = p.pos.y + 1.55; hand.z = p.pos.z + Math.cos(f) * .45; return hand; };
      const orb = lasting(c, c.kit.core(place(), { color: '#8ad0ff', r: .2, life: 10.3, upd(e) {
        if (state === 'spent') return false;
        grow = Math.min(1, e.t / .45); const P = place(), j = 1 + (((e.t * 30) | 0) % 3) * .08; e.obj.position.set(P.x, P.y, P.z); e.obj.scale.setScalar(Math.max(.05, grow) * j);
        if (Math.random() < .06) sparks(g, P, 1, { colors: ['#ffffff', '#8ad0ff'], speed: 1.2, gravity: 0, life: .14, size: .05 });
      } }), 10.3);
      lasting(c, c.kit.trail(() => (state === 'spent' || orb.dead ? null : hand), { color: '#4aa8ff', size: .36, life: .26, dur: 10.3, every: .06, jitter: .14 }), 10.3); // (Phase C: the held charge breathes light)
      runStd(c, { buffAt: .4, buff(c) {
        state = 'held'; c.kit.flash(place(), { color: '#e8f4ff', r: .9, life: .16 }); play('sv4_140_hold', .7);
        const off = core.on((ev) => {
          if (ev.type === 'cleanup' && ev.cast === c) { off(); return; }
          if (state !== 'held' || ev.type !== 'strike' || !ev.cast || ev.cast === c || ev.cast.id === c.id || orb.dead || !alive(ev.e) || c.done) return;
          const fx = g.skillFx, b = (fx?.buffs || []).find((x) => x.id === 'grp:reservoir' && x.skill === c.id && x.until > fx.now()); if (!b) return;
          state = 'spent'; b.until = fx.now(); tickBuffs(fx); off();
          const e = ev.e, A = { x: hand.x, y: hand.y, z: hand.z }, T = topOf(e, .55);
          core.strike(c, e, 2.4, { heavy: true, from: p.pos });
          for (let i = 0; i < 3; i++) link(c, A, T, { life: .22, w: 1.6 - i * .4, v: i, pal: i ? BOLT_PAL : BOLT_GOLD, pk: i ? 'b' : 'g' });
          c.kit.flash(T, { color: '#ffffff', r: 1.6, life: .2 }); c.kit.shock(e.pos, { color: '#7ac8ff', r0: .3, r1: 1.8, life: .3 });
          g.hitstop?.(.05); g.shake?.(.15); play('sv4_140_release', 1);
        });
      } });
    },
    sfx: {
      sv4_140_gather: { rv: .25, f(A, t) { const z = A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.45, 260]], a: .05, d: .4, v: .07, filt: ['bandpass', 1800, 1] }); A.lfo(t, .45, 25, 60, z.osc.frequency, 'square'); A.crinkle(t, .45, .1, 4000, 1.5); } },
      sv4_140_hold: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', f: 1175, a: .005, d: .25, v: .04, vib: [14, 20, .02] }); } },
      sv4_140_release: { rv: .5, f(A, t) { A.crk(t, .25, [600, 60], .5, 5500); A.tone(t, { fc: [[0, 200], [.35, 45]], a: .002, d: .35, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1400, d: .3, v: .7 }); } },
    },
  },

  // ---- Cloudbreaker (DEBUFF): a black storm cloud gathers over one foe up to 10 m; a bolt splits it in two and strikes: every
  // shield the foe holds (a shell, a shield wall, a rage) is stripped before the blow lands, what it was doing is cut short, and
  // for 6 s it takes more damage from every source
  'SKL-141': {
    e: { tgt: 'mark', range: 10, cap: 1, los: true, anim: 'smash', pv: 87, dur: .8, el: 'lightning', tags: ['magic', 'lightning', 'single', 'dispel', 'mark'],
      hits: [{ at: .55, beu: 2.2, heavy: true }], cc: [{ k: 'mark', dur: 6 }, { k: 'interrupt', dur: .5 }], cost: 44,
      desc: L('ענן סערה שחור נאסף מעל אויב אחד עד 10 מטרים, וברק מפצל אותו ופוגע: כל מגן של האויב נשבר לפני המכה, מה שהוא עושה נקטע, ולמשך 6 שניות הוא מקבל יותר נזק מכל מקור.', 'A black storm cloud gathers over one foe up to 10 m away, and a bolt splits it and strikes: every shield the foe holds breaks before the blow, what it was doing is cut short, and for 6 s it takes more damage from every source.', 'Una negra nube de tormenta se forma sobre un enemigo a hasta 10 m, y un rayo la parte y golpea: cada escudo del enemigo se rompe antes del golpe, lo que hacía se interrumpe y durante 6 s recibe más daño de toda fuente.') },
    run(c) {
      const g = c.g; let stripped = 0;
      const over = () => { const T = c.markTgt, A = T ? T.pos : c.aimPoint(10); return { x: A.x, y: A.y + (T?.T?.height || 1.8) + 2.2, z: A.z }; };
      play('sv4_141_gather', .85);
      c.at(.05, null, () => {
        for (const side of [-1, 1]) {
          const m = side < 0 ? pv('cloudL', CLOUD_V(1), { r: .8, lift: -.15 }) : pv('cloudR', CLOUD_V(-1), { r: .8, lift: -.15 });
          c.kit.add(m, .85, (e, k, dt, cam) => {
            const t = e.t, O = over(), gap = t < .45 ? .9 * (1 - ease(t / .45)) : t < .5 ? 0 : 1.6 * ease(Math.min(1, (t - .5) / .3));
            const r = cam ? Math.atan2(cam.position.x - O.x, cam.position.z - O.z) : 0, ox = Math.cos(r) * side * (.6 + gap), oz = -Math.sin(r) * side * (.6 + gap);
            m.position.set(O.x + ox, O.y - (t > .5 ? (t - .5) * .8 : 0), O.z + oz); m.rotation.set(0, r, side * (t > .5 ? (t - .5) * .9 : 0));
            fade(m, (t < .15 ? t / .15 : t > .55 ? Math.max(0, 1 - (t - .55) / .3) : 1) * .95);
          });
        }
        c.kit.trail(() => (c.t < .5 ? over() : null), { color: '#5a5a8a', size: .3, life: .5, dur: .5, every: .04, jitter: .8 });
      });
      // the shields go first, a hair before the bolt (a shell would turn the blow aside)
      c.at(.54, null, () => {
        const T = c.markTgt; if (!alive(T)) return; const t0 = g.time || 0;
        if (T.shellUntil > t0) { T.shellUntil = 0; stripped++; }
        if (T.wallUntil > t0) { T.wallUntil = 0; stripped++; }
        if (T.buffUntil > t0) { T.buffUntil = 0; T.buffK = 1; if (T.slow < 0) T.slow = 0; stripped++; }
        if (stripped) g.floatAt?.(T.pos, L('המגן נשבר!', 'Shield broken!', '¡Escudo roto!'), 'crit', (T.T?.height || 2) + .4);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], O = over(), B = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : { x: O.x, y: c.kit.raw.ground(O.x, O.z, O.y - 4), z: O.z };
          pillar(c, B, Math.max(2, O.y - B.y), { life: .28, drop: .04, w: 1.8 });
          c.kit.shock(B, { color: '#8ad0ff', r0: .3, r1: 2, life: .3 });
          c.kit.debris({ x: B.x, y: B.y + 1.1, z: B.z }, { n: stripped ? 12 : 5, colors: stripped ? ['#ffffff', '#bfe4ff', '#e0d8b0'] : ['#bfe4ff', '#5a5a8a'], size: .12, speed: stripped ? 4 : 2.5, up: 3, life: .7 });
          if (f) { g.hitstop?.(.06); g.shake?.(.2); }
          play(stripped ? 'sv4_141_shatter' : 'sv4_141_split', 1);
        },
      });
    },
    sfx: {
      sv4_141_gather: { rv: .45, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 120], [.5, 400]], a: .3, d: .25, v: .5 }); A.crk(t + .2, .3, 30, .12, 3000); } },
      sv4_141_split: { rv: .6, f(A, t) { A.crk(t, .3, [700, 40], .55, 5500); A.tone(t, { fc: [[0, 140], [.5, 35]], a: .002, d: .5, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1000, d: .5, v: .9 }); } },
      sv4_141_shatter: { rv: .6, f(A, t) { A.crk(t, .3, [700, 40], .55, 5500); A.tone(t, { fc: [[0, 140], [.5, 35]], a: .002, d: .5, v: .8 }); A.metal(t + .02, 2100, [1, 1.37, 2.13, 2.9], [.3, .22, .15, .1], [.4, .3, .25, .2], .08); A.crinkle(t + .03, .3, .3, 4000, 1.2); } },
    },
  },

  // ---- Stormheart (BUFF, an aura): a ring of storm cloud spins up round her waist and stays 8 s; every second it throws a bolt
  // at the nearest foe within 5 m, and she takes 10% less damage meanwhile
  'SKL-142': {
    e: { tgt: 'self', anim: 'whirl', pv: 88, dur: .7, el: 'lightning', tags: ['buff', 'lightning', 'aura', 'defense'], buff: { guard: .1, dur: 8, group: 'stormheart', rank: 1 }, cost: 54, cd: 30,
      desc: L('לב הסערה: טבעת של ענני סערה מסתחררת סביבך 8 שניות, ובכל שנייה ברק יוצא ממנה אל האויב הקרוב ביותר עד 5 מטרים. בזמן הזה הנזק שנספג קטן ב-10%.', 'Stormheart: a ring of storm clouds whirls round you for 8 s, and every second a bolt leaps from it at the nearest foe within 5 m. Meanwhile you take 10% less damage.', 'Corazón de tormenta: un anillo de nubes de tormenta gira a tu alrededor durante 8 s, y cada segundo un rayo salta de él al enemigo más cercano a 5 m. Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core;
      play('sv4_142_whirl', .9);
      runStd(c, { buffAt: .35, buff(c) {
        c.kit.wall(p.pos, { color: '#6a6aa8', r0: 2.4, r1: 1.4, h: 1.4, layers: 2, life: .4 });
        const m = pv('stormring', STORMRING_V, { r: 1.3, lift: -.1 });
        let acc = .4;
        lasting(c, c.kit.add(m, 8, (e, k, dt) => {
          m.position.set(p.pos.x, p.pos.y + .95 + Math.sin(e.t * 3) * .05, p.pos.z); m.rotation.set(0, -e.t * 2.4, 0);
          const s = e.t < .3 ? ease(e.t / .3) : 1; m.scale.set(s, 1, s * (1 + Math.sin(e.t * 11) * .04)); fade(m, (k > .95 ? (1 - k) / .05 : 1) * .92);
          if ((acc += dt) < 1 || c.done) return; acc = 0;
          const f = core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 5, cap: 1 })[0]; if (!f) return;
          const a = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z), A = { x: p.pos.x + Math.sin(a) * 1.15, y: p.pos.y + 1, z: p.pos.z + Math.cos(a) * 1.15 };
          core.strike(c, f, .45, { from: p.pos });
          link(c, A, topOf(f, .55), { life: .18, w: 1.1 });
          play('sv4_142_zap', .7);
        }), 8);
      } });
    },
    sfx: {
      sv4_142_whirl: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 300], [.5, 1200]], a: .15, d: .4, v: .35, am: [9, .5] }); A.tone(t, { fc: [[0, 60], [.5, 45]], a: .1, d: .4, v: .25 }); } },
      sv4_142_zap: { rv: .3, f(A, t) { A.crk(t, .1, [400, 80], .3, 5000); const z = A.tone(t, { w: 'sawtooth', f: 200, a: .002, d: .1, v: .08, filt: ['bandpass', 3000, 1] }); A.lfo(t, .1, 60, 120, z.osc.frequency, 'square'); } },
    },
  },

  // ---- Wrath of Zeus (ULTIMATE III): she raises her arm and calls the father of the gods: a ring of gold light marks the ground
  // (the telegraph) while a storm gathers overhead; five Olympian pillars of lightning fall one after another on the foes inside
  // (5.5 m), then a last, enormous pillar strikes the centre and stuns them all (10 at most)
  'SKL-143': {
    e: { tgt: 'point', range: 10, radius: 5.5, cap: 10, los: true, tele: true, anim: 'ult', pv: 89, dur: 2.6, el: 'lightning', tags: ['magic', 'lightning', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: 1.0, beu: .4, n: 5, every: .2 }, { at: 2.05, beu: 1.6, heavy: true }], cost: 250, cd: 100,
      desc: L('זאוס עונה לקריאה: סערה מתכנסת מעל המקום שנבחר, חמישה עמודי ברק אולימפיים נופלים בזה אחר זה על האויבים ברדיוס 5.5 מטרים, ועמוד אחרון וענק במרכז מהמם את כולם (עד 10).', 'Zeus answers the call: a storm gathers over the spot you choose, five Olympian pillars of lightning fall one after another on the foes within 5.5 m, and a last, enormous pillar in the centre stuns them all (10 at most).', 'Zeus responde a la llamada: una tormenta se forma sobre el punto que eliges, cinco pilares olímpicos de rayo caen uno tras otro sobre los enemigos a 5,5 m, y un último pilar enorme en el centro los aturde a todos (10 como máximo).') },
    run(c) {
      const g = c.g, core = c.core;
      const RING = [[0, 3.2], [2.5, 2.6], [5, 3.6], [1.2, 4.4], [3.8, 1.8]];
      play('sv4_143_gather', 1);
      c.at(.1, null, () => {
        const P = c.point; if (!P) return;
        const m = pv('zcloud', ZEUSCLOUD_V, { r: 3.8, lift: -.08 });
        c.kit.add(m, 2.4, (e, k) => {
          m.position.set(P.x, P.y + 8.5, P.z); m.rotation.set(0, e.t * .35, 0);
          const s = e.t < .5 ? .5 + ease(e.t / .5) * .5 : 1; m.scale.set(s, 1, s); fade(m, (e.t < .5 ? e.t / .5 : k > .85 ? (1 - k) / .15 : 1) * .58);
        });
      });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 5.5, life, color: '#ffd24a' }); },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) {
            const f = foes[i % Math.max(1, foes.length)], [a, r] = RING[i], B = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : { x: ctr.x + Math.sin(a) * r, y: c.kit.raw.ground(ctr.x + Math.sin(a) * r, ctr.z + Math.cos(a) * r, ctr.y), z: ctr.z + Math.cos(a) * r };
            pillar(c, B, 8.5, { life: .3, drop: .05, w: 1.5, pal: BOLT_GOLD, pk: 'g', v: i % 3 });
            c.kit.shock(B, { color: '#ffd24a', r0: .3, r1: 1.6, life: .3 });
            g.shake?.(.12); play('sv4_143_pillar', .7 + i * .06);
            return;
          }
          pillar(c, ctr, 8.5, { life: .45, drop: .06, w: 4.2, pal: BOLT_GOLD, pk: 'g' });
          pillar(c, ctr, 8.5, { life: .35, drop: .04, w: 2.2, v: 1 });
          c.kit.wall(ctr, { color: '#ffd24a', r0: 1, r1: 6.4, h: 1.6, layers: 1, life: .55 });
          burst(c, { x: ctr.x, y: ctr.y + 3, z: ctr.z }, { col: '#ffe070', r: 6, life: .55, n: 16 });
          burst(c, { x: ctr.x, y: c.kit.raw.ground(ctr.x, ctr.z, ctr.y) + .1, z: ctr.z }, { col: '#ffd24a', r: 4.6, life: 1.6, n: 12, flat: true, spin: .15, order: 4 });
          for (const f of foes) { core.cc(c, f, { k: 'stun', dur: 1, elite: .5, boss: 0 }, ctr); }
          g.flash?.(.15, '#fff6d8'); g.shake?.(.6); g.hitstop?.(.09); play('sv4_143_wrath', 1);
        },
      });
    },
    sfx: {
      sv4_143_gather: { rv: .6, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 80], [.9, 350]], a: .5, d: .5, v: .7 }); A.crk(t + .3, .7, [10, 60], .15, 2500, 'bandpass'); A.tone(t, { w: 'sawtooth', fc: [[0, 41], [.9, 55]], a: .4, d: .6, v: .1, filt: ['lowpass', 300] }); } },
      sv4_143_pillar: { rv: .5, f(A, t) { A.crk(t, .25, [600, 50], .5, 5500); A.tone(t, { fc: [[0, 150], [.35, 40]], a: .002, d: .35, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .35, v: .8 }); } },
      sv4_143_wrath: { rv: .8, f(A, t) { A.crk(t, .4, [900, 30], .6, 6000); A.tone(t, { fc: [[0, 110], [.8, 28]], a: .002, d: .85, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .9, v: 1 }); A.metal(t + .02, 523, [1, 1.5, 2.25, 3.4], [.4, .3, .2, .12], [1.2, .9, .6, .4], .12); } },
    },
  },
}, { 'SKL-121': [.24, '#b08aff', 1.4], 'SKL-125': [.3, '#8a5aff', 1.1], 'SKL-129': [.26, '#ff8a2a', 1.3], 'SKL-133': [.22, '#ff6a1a', 1.2], 'SKL-137': [.2, '#7ad8ff', 1.2],
  'SKL-140': [.36, '#4aa8ff', 1.1], 'SKL-142': [.3, '#8ab8ff', 1.4] });
