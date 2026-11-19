// SKILLS V4: the shared look helpers every batch can use (moved here from batch 5's b05.js, under the same names; b05.js
// re-exports them, so a file importing them from b05.js keeps working). ONLINE ONLY, like the packs that call them.
//   pooled(key, make) / vox(key, rows, pal, o)   pooled voxel models: no material or geometry made per cast after the first casts
//   bill(obj, cam)                               keep an object facing the camera (no allocation)
//   slash(c, P, yaw, o)                          a slash crescent in fx2d.js's 2D layer (o.pal, roll, life, px x s1 or o.size: its
//                                                size; the variety knobs below)
//   thrust(c, P, yaw, o)                         a thrust streak shooting forward along yaw (the 2D layer's streak, lance or bolt)
//   burn(c, pos, o)                              a light burn decal (in place of the dark 'scorch')
//   lightProp(key, rows, color, o)               a mask as one smooth shape of light (in place of vox / pv: no cubes)
//   rays(c, P, o)                                a ray starburst and embers (fx2d burst): a strong moment
//   evadeOn(g, p, time) / EVADE                  an evasion chance p for time s (g.jobs.evade asked first)
//   weakenOn(g)                                  her side of core.cc 'weaken': a blow from a weakened foe is softened
//   CRESCENT, NEEDLE, P_SHADOW, N_STEEL          the masks and default palettes slash / thrust use
// From batch 1 (b01.js re-exports them): sparks (the game's pooled particles), stick (a piece kept on a moving point), lasting
// (a piece that outlives a cut cast and holds the cast open), upright (a flat ring stood up), hurtMods (timed changes to the
// blows that reach her), inFront (a point in front of her).
// From batch 3 (b03.js re-exports them): pv (a pooled voxel model, o.z / o.flat / o.ink), fade, fl (a flash under the HP
// plates), tr (a trail with its own order), fly (a look-only arc flight that sticks), overFoe (a status look over a foe),
// foeAhead, B03_STATE + installB03State (Hawk Focus's bow reach and Eagle Oath's marked bonus; b03 calls it install).
// The old skills' line (Roy 17.11, v4look): litPal / glowVox (every pooled model lit like the old pxGlow effects, A3),
// dress(c) (her area as a rune ring, flashes x FLASH_K: A4 / A5, applied to every v4 cast by registry.js and net.js);
// slash / thrust draw in fx2d.js's 2D layer (A2). Phase B: their variety knobs (o.kind 'cut' | 'cleave' | 'flick', thick,
// span, ground, mirror, count, gap, step, alt, lead, motif, mn, warm; thrust: kind 'streak' | 'lance' | 'bolt', width, count, fan;
// fx2d.js arc / thrust say what each does), burn (a light burn decal, kit groundMark 'burn'), and a cast's own rune ring takes
// the place of the 2D layer's flare ring (dress, fx2d ringed).
// Phase C (Roy 18.11: option 2 for every skill, "no more designs with unclear squares"; style guide docs/skills-rework.md §9):
// with skillkit.js SMOOTH on (online.js; ?v4glow=0 off for a comparison) the same calls draw the soft glowing look of glow.js:
// slash -> glowArc (a crescent that sweeps, its knobs mapped: kind, span, thick, ground, mirror, count, gap, step, alt, lead,
// motif, warm, delay, roll, size), thrust -> glowStreak (lance: + a short glowBeam), rays -> glowBurst, burn -> the smooth burn
// decal + groundLight, the cast's wall -> glowWall and impact + glow sparks and ground light (dress), every pooled model and
// voxel() mask as rounded shapes of light (smoothGeometry, SMOOTH.geo) in pxify's smooth light (pxSmooth: no steps, no
// dither), lightProp smooth too, and a v4 blow's hit hitGlow (SMOOTH.hit, fx2d.js). The glow helpers are re-exported here.
// Performance (Roy 14.11): every piece is owned by the cast (c.kit), nothing allocates in the per-frame updates. No ink outlines
// on pooled voxels (each mask carries its own dark rim).
import * as THREE from '../three.module.min.js';
import { voxel, setOpacity, SMOOTH } from '../skillkit.js';
import { pxify, pxSmooth, PX } from '../pxfx.js';
import { glowArc, glowStreak, glowBeam, glowBurst, glowWall, glowSparks, groundLight, glowRing, hitGlow, palColor, liftCol } from './glow.js';
import { warmLean } from '../fx2d.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';
import { L } from '../text.js';

const PI = Math.PI;
const ease = (k) => 1 - (1 - k) * (1 - k);
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const now = (g) => g.time || 0;

// a slash crescent: a "smile", the outer (lower) rim bright, the inner rim dark; tips at the top corners
export const CRESCENT = [
  'H...............H',
  'HE.............EH',
  '.HE...........EH.',
  '.WHE.........EHW.',
  '..WHHE.....EHHW..',
  '...WWHHHHHHHHW...',
  '.....WWWWWWWW....',
];
// a needle thrust's streak, the bright point to +x
export const NEEDLE = ['..HHHHSSSSSSWWW', 'HHHHSSSSSSSWWWW'];
export const P_SHADOW = { W: '#f4f0ff', H: '#9a8ad0', E: '#2a1a44' };
export const N_STEEL = { H: '#6a6a8a', S: '#d8e0ec', W: '#ffffff' };

// the look of every pooled voxel model (Roy 17.11, v4look A3: "keep the line of the previous skills", whose effects were
// luminous pxGlow bands, never matte blocks with dark rims): (1) its palette's dark colours (the masks' own dark rims) lifted
// toward its brightest, so a rim reads as deep colour, not ink; (2) its material in pxfx.js's stepped light (pxify, the old
// effects' shader: tones lifted toward the warm light, and a fade that dissolves in ordered-dither steps on the pixel grid
// instead of a smooth wash). Same meshes, same draws; one program for all of them (pxify's), so fxrun.js still batches them.
const LIT = new WeakMap(), _lc = new THREE.Color(), _lb = new THREE.Color();
const lum = (c) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
export function litPal(pal) {
  let o = LIT.get(pal); if (o) return o;
  let best = null, bl = -1; for (const k in pal) { _lc.set(pal[k]); const l = lum(_lc); if (l > bl) { bl = l; best = pal[k]; } }
  o = {}; for (const k in pal) { _lc.set(pal[k]); if (lum(_lc) < .12 && best) { _lb.set(best); _lc.lerp(_lb, .4); o[k] = '#' + _lc.getHexString(); } else o[k] = pal[k]; }
  LIT.set(pal, o); return o;
}
export const VOX_LIFT = .24;
export function glowVox(o) { for (const m of o.userData.mats || []) if (m.side !== THREE.BackSide) { pxify(m, PX.flat, 0, VOX_LIFT); if (SMOOTH.on) pxSmooth(m); } return o; } // (the ink hull, BackSide, stays ink)
// pooled voxel models: a model whose last use has left the scene (the kit dropped it) is taken again, so after the first few
// casts no material or geometry is made. The pool's own materials are never disposed by the kit (userData.own = false).
const POOL = new Map(), POOL_MAX = 14;
export function pooled(key, make) {
  let a = POOL.get(key); if (!a) POOL.set(key, (a = []));
  for (const o of a) if (!o.parent) { o.position.set(0, 0, 0); o.rotation.order = 'YXZ'; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.visible = true; setOpacity(o, 1); return o; }
  const o = glowVox(make()); o.rotation.order = 'YXZ';
  if (a.length < POOL_MAX) { a.push(o); for (const m of o.userData.mats || []) m.userData.own = false; }
  return o;
}
export const vox = (key, rows, pal, o = {}) => pooled(key, () => voxel(rows, litPal(pal), o));
// keep an object facing the camera (a billboard), no allocation
export const bill = (obj, cam) => { if (cam) obj.quaternion.copy(cam.quaternion); };
// the knobs slash / thrust pass on to fx2d.js arc / thrust (v4look B: each skill its own cut; their meaning there): one record
// reused, nothing made a cut
const CUT = {}, CUT_KEYS = ['kind', 'thick', 'span', 'ground', 'mirror', 'count', 'gap', 'step', 'alt', 'lead', 'motif', 'mn', 'warm', 'delay'];
const THR_KEYS = ['kind', 'width', 'count', 'fan', 'gap', 'motif', 'mn', 'warm', 'delay'];
// a slash crescent at P, across the facing yaw (Roy 17.11, v4look A2: "keep the line of the previous skills"): drawn in fx2d.js's
// 2D layer, the hand-drawn crescent the skills before v4 cut with (camera-facing, ink rim, stepped frames, a dithered end), in
// the cut's own palette, about twice the old voxel crescent's width; one sprite of the layer's one draw. Only with the 2D layer
// off (Settings, ?fx2d=0) the voxel crescent as before: roll turns it in its own plane, tilt lays it back, it swells and fades
export function slash(c, P, yaw, o = {}) {
  if (SMOOTH.on) return glowSlash(c, P, yaw, o);
  const X = c.g?.fx2d, px = o.px ?? .07, s1 = o.s1 ?? 1.1;
  if (X?.on) { CUT.size = o.size ?? Math.min(6.5, Math.max(2.4, 17 * px * s1 * 1.9)); CUT.roll = o.roll || 0; CUT.life = o.life ?? .2; for (const k of CUT_KEYS) CUT[k] = o[k];
    return X.arc(P, yaw, o.pal || P_SHADOW, CUT); }
  const g = vox('cr' + (o.pk || 'sh') + px, CRESCENT, o.pal || P_SHADOW, { px, depth: 1, outline: false });
  g.position.set(P.x, P.y, P.z); g.rotation.set(o.tilt ?? -.7, yaw, o.roll || 0);
  const life = o.life ?? .2, s0 = o.s0 ?? .55, roll = o.roll || 0, spin = o.spin || 0;
  return c.kit.add(g, life, (e, k) => { const s = s0 + (s1 - s0) * ease(k); g.scale.set(s, s, s); if (spin) g.rotation.z = roll + spin * k; setOpacity(g, k < .45 ? 1 : (1 - k) / .55); });
}
// a thrust streak from P along yaw (Twin Prick, Razor Waltz, Silent Edge's shine): it shoots `len` m forward and fades (A2: the
// 2D layer's streak, as the old skills' lines; the voxel needle only with the layer off)
export function thrust(c, P, yaw, o = {}) {
  if (SMOOTH.on) return glowThrust(c, P, yaw, o);
  const X = c.g?.fx2d;
  if (X?.on) { CUT.len = (o.len ?? .7) * 1.3; CUT.life = o.life ?? .14; for (const k of THR_KEYS) CUT[k] = o[k]; return X.thrust(P, yaw, o.pal || N_STEEL, CUT); }
  const px = o.px ?? .045, g = vox('nd' + (o.pk || 'st') + px, NEEDLE, o.pal || N_STEEL, { px, depth: 1, outline: false });
  g.rotation.set(o.tilt ?? -1.2, yaw - PI / 2, 0);
  const sx = Math.sin(yaw), sz = Math.cos(yaw), len = o.len ?? .7, life = o.life ?? .14;
  return c.kit.add(g, life, (e, k) => { const d = len * ease(k); g.position.set(P.x + sx * d, P.y, P.z + sz * d); g.scale.set(1 + k * .4, 1, 1); setOpacity(g, k < .6 ? 1 : (1 - k) / .4); });
}

// Phase C: the same calls in the soft glowing look (glow.js). A cut is a glowArc whose sweep's middle lies at P: its chord the
// 2D crescent's width (size x span), its kind its span and thickness, beats (delay, gap) 1/12 s as in the 2D layer.
// v4polish (column-2 bar): the arc SLASH_GAIN brighter with a wider rim, its colour lifted (liftCol: a shadow violet reads on
// sand), and it stays lit longer (SLASH_LIFE x the cut's life, at least SLASH_MIN s, plus a short hold) so the shot moments catch it
const BEAT = 1 / 12, KIND = { cut: [2.4, 1], cleave: [2.8, 1.35], flick: [1.4, .7] }, SLASH_GAIN = 1.45, SLASH_LIFE = 2.3, SLASH_MIN = .44;
function glowSlash(c, P, yaw, o) {
  const px = o.px ?? .07, s1 = o.s1 ?? 1.1, n = Math.max(1, Math.min(3, o.count | 0 || 1)), [span, thick] = KIND[o.kind] || KIND.cut;
  const color = liftCol(o.warm ? warmOf(palColor(o.pal || P_SHADOW)) : palColor(o.pal || P_SHADOW), .6, .5), life = o.life ?? .2;
  let size = o.size ?? Math.min(6.5, Math.max(2.4, 17 * px * s1 * 1.9)), roll = o.roll || 0, dir = o.mirror ? -1 : 1, first = null;
  for (let i = 0; i < n; i++) {
    const W = size * (o.span ?? 1) * (o.kind === 'flick' ? .6 : 1), sp = span * Math.min(1.25, Math.max(.75, o.span ?? 1)), r1 = W / (2 * Math.sin(sp / 2)), L = (o.lead ?? .25) * i;
    const cx = P.x + Math.sin(yaw) * (L - r1 * .78), cz = P.z + Math.cos(yaw) * (L - r1 * .78), cy = o.ground != null ? o.ground + .06 : P.y;
    const e = glowArc(c, { x: cx, y: cy, z: cz }, yaw, { r0: r1 * .15, r1, span: sp, thick: thick * (o.thick ?? 1), dir, roll: o.ground != null ? 0 : roll * .6, lift: o.ground != null ? .08 : .3,
      color, gain: SLASH_GAIN, halo: 1.35, hold: .04, head: Math.min(.24, Math.max(.1, life * .75)), life: Math.max(SLASH_MIN, life * SLASH_LIFE), delay: ((o.delay || 0) + i * (o.gap ?? 1)) * BEAT, light: i === 0 });
    first ??= e; size *= o.step ?? .85; if (o.alt !== false) { dir = -dir; roll = -roll; }
  }
  if (o.motif) glowSparks(c, { x: P.x, y: P.y, z: P.z }, { color, n: (o.mn ?? 3) * 3, dir: { x: Math.sin(yaw), z: Math.cos(yaw) }, spread: 1.8, delay: (o.delay || 0) * BEAT + .08 });
  return first;
}
function glowThrust(c, P, yaw, o) {
  const color = o.warm ? warmOf(palColor(o.pal || N_STEEL)) : palColor(o.pal || N_STEEL), len = (o.len ?? .7) * 1.3 + 1, w = (o.width ?? 1) * (o.kind === 'lance' ? 1.8 : o.kind === 'bolt' ? .8 : 1), d = (o.delay || 0) * BEAT;
  glowStreak(c, P, yaw, { len, life: o.life ?? .14, size: .1 * w, count: o.count, fan: o.fan ?? .22, gap: (o.gap ?? 0) * BEAT, delay: d, color });
  if (o.kind === 'lance') glowBeam(c, P, { x: P.x + Math.sin(yaw) * len, y: P.y, z: P.z + Math.cos(yaw) * len }, { w: .3 * (o.width ?? 1), life: .2, delay: d, color, light: false });
  if (o.motif) glowSparks(c, { x: P.x + Math.sin(yaw) * len, y: P.y, z: P.z + Math.cos(yaw) * len }, { color, n: (o.mn ?? 3) * 2, dir: { x: Math.sin(yaw), z: Math.cos(yaw) }, spread: 1.4, delay: d + .1 });
  return null;
}

// ================================================================================================ the cast's dress (v4look A4 / A5)
// dress(c): a v4 cast's kit view (its own: Kit.bind makes one a cast) told to speak the old skills' language before run(c) runs
// (registry.js PACKS, net.js's replay). A4: her own area is marked by a rune ring in the skill's colour leaning gold (kit
// telegraph o.rune: one draw, was two), not the warning ring the monsters' telegraphs share. A5: the flashes and impact bursts
// FLASH_K larger, so they read from the default far camera as the old ones did (look only: no reach or radius is touched).
// Cast-time only: three small closures a cast, nothing a frame.
export const FLASH_K = 1.35;
const WARM = new Map();
export const warmOf = (hex = '#ff6a3a') => { let w = WARM.get(hex); if (!w) WARM.set(hex, (w = '#' + warmLean(hex, .35).getHexString())); return w; }; // (a violet stays violet: fx2d.js warmLean)
export function dress(c) {
  const k = c?.kit; if (!k || k.v4dress) return c;
  const tg = k.telegraph, rr = k.runeRing, fl = k.flash, im = k.impact, X = c.g?.fx2d;
  k.telegraph = (pos, o = {}) => { X?.ringed?.(c.id); return tg(pos, { ...o, rune: true, color: warmOf(o.color) }); };
  k.runeRing = (pos, o = {}) => { X?.ringed?.(c.id); return rr(pos, o); }; // (v4look B: her own ring, so the 2D layer's flare ring of this cast goes)
  k.flash = (pos, o = {}) => fl(pos, { ...o, r: (o.r ?? 1.2) * FLASH_K });
  k.impact = (pos, o = {}) => im(pos, { ...o, r: (o.r ?? 1.4) * FLASH_K });
  if (SMOOTH.on) { // (Phase C: the wall a soft ring wall, an impact its sparks and light too)
    k.wall = (pos, o = {}) => glowWall(c, pos, { ...o, r0: o.r0 ?? .5, r1: o.r1 ?? 4, h: (o.h ?? .5) * 2.4, life: o.life ?? .5, color: o.color || '#ffd8a0' });
    k.impact = (pos, o = {}) => { const r = im(pos, { ...o, r: (o.r ?? 1.4) * FLASH_K }), col = o.color || '#ffd24a';
      glowSparks(c, { x: pos.x, y: pos.y + (o.h ?? 1), z: pos.z }, { color: col, n: 8 + (o.chips | 0) }); groundLight(c, pos, { color: col, r: (o.ringR ?? 1.4) * 1.4, life: .35, e: .35 }); return r; };
    // (v4polish: a shock ring doubled by a soft glow ring in its colour, lifted to read on sand, and a sigil decal lit from below,
    // so the small self casts and buffs read at the column-2 bar; particles only, the one shared draw, no lamp)
    const sh = k.shock, gm = k.groundMark;
    k.shock = (pos, o = {}) => { const r = sh(pos, o); glowRing(c, pos, { color: liftCol(o.color || '#ffd8a0', .55, .5), r0: o.r0 ?? .4, r: o.r1 ?? 3, life: (o.life ?? .45) * 1.4, e: (o.opacity ?? 1), y: o.y != null ? o.y + .07 : undefined }); return r; };
    k.groundMark = (pos, o = {}) => { const r = gm(pos, o); if (o.kind === 'sigil') groundLight(c, pos, { color: liftCol(o.color || '#ffd890', .55, .5), r: (o.r ?? 1) * 1.8, life: Math.min(.8, (o.life ?? 1) * .6), e: .3, lamp: false }); return r; };
  }
  k.v4dress = true; return c;
}

// rays(c, P, o): a ray starburst in the 2D layer (fx2d burst): o.pal (default the reference gold), size (2 m), n embers (8), motif,
// delay (beats), warm. An ultimate's or a heavy blow's strong moment in the reference language; one sprite each, no draw
export const P_GOLD = { W: '#fff4d0', H: '#f2a83a', E: '#3a1a08' };
export const rays = (c, P, o = {}) => (SMOOTH.on ? glowBurst(c, P, { color: palColor(o.pal || P_GOLD), size: o.size ?? 2, rays: o.n ?? 8, n: 10, delay: (o.delay || 0) * BEAT, r: (o.size ?? 2) * 1.1 }) : c.g?.fx2d?.burst?.(P, o.pal || P_GOLD, o)) || null; // (Phase C: glowBurst)
// burn(c, pos, o): the lighter burn the old fire skills left (v4look B, to replace kit groundMark 'scorch', a dark noise of near
// black pixels): kit groundMark kind 'burn', a glowing ember heart in the skill's colour, a warm stain dithered out to its rim,
// a few bright cracks; o as groundMark's (r, life, color, rot...). Same material and program as every decal: no new program
export const burn = (c, pos, o = {}) => { const e = c.kit.groundMark(pos, { ...o, kind: 'burn', color: o.color || '#ff8a3a' });
  if (SMOOTH.on) groundLight(c, pos, { color: o.color || '#ff8a3a', r: (o.r ?? 2) * 1.2, life: Math.min(1.2, (o.life ?? 2.5) * .45), e: .35 }); return e; }; // (Phase C: the smooth burn decal glows on the ground)

// Nightglass's evasion (her side of a blessing the core does not carry): g.jobs.evade (entities.js Player.damage asks it before
// her guard, never for a blow that must land, a sting or a marked ground attack) is asked this first while it lasts
export const EVADE = { until: -1, p: 0, g: null };
const EV_TEXT = L('התחמקות', 'Evade', 'Esquiva');
export function evadeOn(g, p, time) {
  if (g.sv4Remote) return; // (another player's cast replayed here: net.js)
  EVADE.g = g; EVADE.p = p; EVADE.until = (g.time || 0) + time;
  const J = g.jobs; if (!J || J._b05Ev === J.evade) return;
  const ev0 = J.evade;
  J.evade = (from, o) => {
    if (EVADE.until > (g.time || 0) && Math.random() < EVADE.p) {
      const pl = g.player; play('sv4_100_dodge', .6);
      if (pl && g.skillCore) g.skillCore.kit.flash({ x: pl.pos.x, y: pl.pos.y + 1.1, z: pl.pos.z }, { color: '#8ab8ff', r: .9, life: .16 });
      return t(EV_TEXT);
    }
    return ev0 ? ev0(from, o) : null;
  };
  J._b05Ev = J.evade;
}
// Soul Nick's 'weaken' (core.cc stores e._skWeak; nothing in v4 read it): her side, a blow from a weakened foe (the nearest
// living foe within 3.5 m of where the blow came from) is softened by its share before anything else (wrapped once per Player)
export function weakenOn(g) {
  if (g.sv4Remote) return; // (another player's cast replayed here: net.js)
  const p = g.player; if (!p || p._b05Weak === p.damage) return;
  const d0 = p.damage;
  p.damage = function (amount, from, o = {}) {
    if (from && !o.tick && amount > 0) {
      let src = null, bd = 3.5;
      for (const e of g.enemies || []) { if (!alive(e)) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd) { bd = d; src = e; } }
      const w = src?._skWeak; if (w && w.until > (g.time || 0)) amount *= 1 - Math.min(.5, w.amt);
    }
    return d0.call(this, amount, from, o);
  };
  p._b05Weak = p.damage;
}

// ================================================================================================ from batch 1 (b01.js)
const TMP = new THREE.Vector3();
// chips and sparks through the game's pooled particles (one draw for all of them), not kit pieces of their own
export const sparks = (g, P, n, o) => g.fx?.spawn?.(TMP.set(P.x, P.y, P.z), n, o);

// ------------------------------------------------------------------------------------------------ local helpers
// keep a kit piece on a moving point (her feet, by default): its own update runs after
export function stick(ent, p, dy = null) {
  if (!ent?.obj) return ent;
  const u = ent.upd, o = ent.obj, y0 = o.position.y - p.pos.y;
  ent.upd = (e, k, dt, cam) => { o.position.x = p.pos.x; o.position.z = p.pos.z; o.position.y = p.pos.y + (dy ?? y0); return u ? u(e, k, dt, cam) : undefined; };
  return ent;
}
// a piece that lives on when a skill cuts into the cast (skillcore.js Cast.interrupt keeps `launched` pieces), and the cast
// open for its life (the cast cleans up what it owns when it ends)
export function lasting(c, ent, life) { if (ent) ent.launched = true; c.finish(c.t + life + .1); return ent; }
// a flat kit ring (shock) stood up, facing f, its centre at height y
export function upright(ent, f) { if (ent?.obj) ent.obj.rotation.set(0, f, 0); return ent; }
// the blows that reach her (Player.damage: after her guard, before the allies' shield and the debt, g.items.hurt) go through
// every live change: { until, fn(amount, from) -> amount, ent } (the change ends with its time or its kit piece)
export function hurtMods(g) {
  if (g.sv4Hurt) return g.sv4Hurt;
  const M = { list: [] };
  let wrapped = null;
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
// is `from` (a point) in front of her, within half-angle `arc`?
export function inFront(p, from, arc) {
  if (!from || !Number.isFinite(from.x)) return false;
  const a = Math.atan2(from.x - p.pos.x, from.z - p.pos.z); let d = Math.abs(a - p.facing) % (PI * 2); if (d > PI) d = PI * 2 - d;
  return d < arc;
}

// ================================================================================================ from batch 3 (b03.js)
// ------------------------------------------------------------------------------------------------ the pool (local helper)
// pv(key, rows, pal, o): a voxel model from the pool. o.z: the model's +x (its nose) turned to +z, so lookAt aims it; o.flat:
// laid flat (seen from above); o.ink: an outline hull (two draws). Built once per free slot; the kit's drop() takes it out of
// the scene (its materials are not marked own, so they live on) and the next pv() hands the same object out again.
// CANDIDATE FOR THE KIT (skillkit.js): a pooled voxelAt.
const POOL3 = new Map(); // (b03's pool, apart from b05's POOL above)
export function pv(key, rows, pal, o = {}) {
  key += '|' + (o.px ?? .06) + (o.ink ? 'i' : '');
  let list = POOL3.get(key); if (!list) POOL3.set(key, (list = []));
  let grp = null;
  for (let i = 0; i < list.length; i++) if (!list[i].parent) { grp = list[i]; break; }
  if (!grp) {
    const m = glowVox(voxel(rows, litPal(pal), { px: o.px ?? .06, depth: o.depth ?? 1, outline: o.ink ? o.ink : false, opacity: o.opacity ?? 1, order: o.order ?? 8 })); // (A3: the lit look)
    for (const mt of m.userData.mats) { mt.userData.own = false; mt.depthWrite = false; }
    grp = new THREE.Group(); grp.add(m); grp.userData.mats = m.userData.mats; grp.userData.inner = m; grp.userData.op = o.opacity ?? 1;
    if (o.z) m.rotation.y = -PI / 2;
    if (o.flat) m.rotation.x = -PI / 2;
    list.push(grp);
  }
  grp.position.set(0, 0, 0); grp.rotation.set(0, 0, 0); grp.scale.set(1, 1, 1); grp.visible = true;
  setOpacity(grp, grp.userData.op);
  return grp;
}
export const fade = (grp, k) => setOpacity(grp, grp.userData.op * k);

// ================================================================================================ light constructs (v4look B)
// lightProp(key, rows, color, o): the old skills' language for a v4 prop (Roy 17.11: "keep the line of the skills before v4"):
// the same mask a voxel model is drawn from (so an anvil stays an anvil, a drum a drum), but as ONE smooth shape of light: its
// outline traced round the mask's cells and rounded (no steps, no cubes), its holes kept, pressed out with a soft bevel, in
// one colour family (a pale face, its colour on the bevel, a deep back) under pxify's stepped light and dithered fade, the
// same program as every lit pool model (glowVox), so it batches with them and warm.js already links it. Same size, pivot and
// axes as voxel(rows, pal, o) (and pv: o.z, o.flat, the group's userData.inner and op), so a call site swaps vox / pv for it
// and keeps its own animation. o.px (.12), o.depth (1, in px), o.opacity (1), o.hi (the face's light, default warm white), o.lift (-.32: its tones' shift, pxify: a face to the eye one step under white),
// o.order (8), o.ro (the group's rotation order, 'YXZ' as vox; 'XYZ' as pv). Pooled like pv: built once per free model, never per frame.
const LPOOL = new Map(), _lp = new THREE.Color(), _lq = new THREE.Color();
function trace(rows) { // the mask's outlines: loops of grid corners, filled on the left; holes run the other way
  const H = rows.length, W = Math.max(...rows.map((r) => r.length)), f = (x, y) => y >= 0 && y < H && x >= 0 && x < W && rows[y][x] && rows[y][x] !== '.' && rows[y][x] !== ' ';
  const out = new Map(), key = (x, y) => x * 4096 + y, edges = [];
  const add = (x0, y0, x1, y1) => { const e = { x0, y0, x1, y1, used: false }; edges.push(e); const k = key(x0, y0); (out.get(k) || out.set(k, []).get(k)).push(e); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!f(x, y)) continue; // (y grows down: clockwise on screen keeps the cell on the right... traced as in image space)
    if (!f(x, y - 1)) add(x, y, x + 1, y); if (!f(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!f(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!f(x - 1, y)) add(x, y + 1, x, y); }
  const loops = [];
  for (const e0 of edges) {
    if (e0.used) continue; const L = []; let e = e0;
    while (e && !e.used) {
      e.used = true; L.push([e.x0, e.y0]);
      const nx = out.get(key(e.x1, e.y1)) || [], dx = e.x1 - e.x0, dy = e.y1 - e.y0; let pick = null;
      for (const n of nx) if (!n.used) { const tx = n.x1 - n.x0, ty = n.y1 - n.y0; if (tx === dy * -1 && ty === dx) { pick = n; break; } } // (a pinch: turn the same way every time)
      e = pick || nx.find((n) => !n.used) || null;
    }
    if (L.length > 2) loops.push(L);
  }
  return { loops, W, H };
}
function simplify(L) { const o = []; for (let i = 0; i < L.length; i++) { const a = L[(i + L.length - 1) % L.length], b = L[i], c = L[(i + 1) % L.length]; if ((b[0] - a[0]) * (c[1] - b[1]) !== (b[1] - a[1]) * (c[0] - b[0])) o.push(b); } return o; }
function vis(L, eps) { // Visvalingam: drop the corner whose triangle with its neighbours is smallest while under eps (a staircase becomes its slope)
  L = L.slice(); const tri = (i) => { const a = L[(i + L.length - 1) % L.length], b = L[i], c = L[(i + 1) % L.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; };
  while (L.length > 4) { let bi = -1, bv = eps; for (let i = 0; i < L.length; i++) { const v = tri(i); if (v < bv) { bv = v; bi = i; } } if (bi < 0) break; L.splice(bi, 1); }
  return L;
}
function chaikin(L, n) { for (let k = 0; k < n; k++) { const o = []; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } L = o; } return L; }
const area = (L) => { let s = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (P, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a.y > P.y) !== (b.y > P.y) && P.x < (b.x - a.x) * (P.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
export function lightGeometry(rows, px = .12, depth = 1, color = '#ffd890', hi = '#fff4d8') {
  const { loops, W, H } = trace(rows), pts = loops.map((L) => chaikin(vis(simplify(L), .55), 1).map(([x, y]) => new THREE.Vector2((x - W / 2) * px, (H / 2 - y) * px)));
  const outer = [], holes = [];
  for (const L of pts) (area(L.map((v) => [v.x, v.y])) < 0 ? outer : holes).push(L); // (traced with the cells on the right in image space: once y is flipped an outline turns clockwise, a hole the other way)
  const shapes = outer.map((L) => new THREE.Shape(L));
  for (const h of holes) { const s = shapes.find((S, i) => inside(h[0], outer[i])); if (s) s.holes.push(new THREE.Path(h)); }
  const bev = Math.min(px * .4, depth * px * .45), d = Math.max(.001, depth * px - bev * 2);
  const g = new THREE.ExtrudeGeometry(shapes, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: px * .32, bevelSegments: 1, curveSegments: 1, steps: 1 });
  g.translate(0, 0, -d / 2); g.deleteAttribute('uv'); g.computeVertexNormals();
  const N = g.attributes.normal, col = new Float32Array(N.count * 3); _lp.set(color); _lq.set(hi);
  for (let i = 0; i < N.count; i++) { // (the face its colour lit toward the light, the bevel its colour, the back deep)
    const z = N.getZ(i), k = 0, sh = z > .55 ? 1 : z < -.55 ? .5 : .8;
    col[i * 3] = (_lp.r + (_lq.r - _lp.r) * k) * sh; col[i * 3 + 1] = (_lp.g + (_lq.g - _lp.g) * k) * sh; col[i * 3 + 2] = (_lp.b + (_lq.b - _lp.b) * k) * sh; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere();
  return g;
}
// smoothGeometry(rows, pal, px, depth) (Phase C, skillkit.js SMOOTH.geo: every voxel() mask while SMOOTH is on): the mask as rounded
// shapes of light, one per colour of its palette (traced, simplified and rounded as lightGeometry, holes kept, a soft bevel),
// darkest at the back, each next colour a hair in front, its colour lit by facing (face 1, bevel .8, back .56). Vertex colours,
// no map: the same material and program as the cubes, so it batches as they did. Same size, pivot and axes as the cubes.
function shapesOf(rows, px, eps = .55) {
  const { loops, W, H } = trace(rows), pts = loops.map((L) => chaikin(vis(simplify(L), eps), 1).map(([x, y]) => new THREE.Vector2((x - W / 2) * px, (H / 2 - y) * px)));
  const outer = [], holes = [];
  for (const L of pts) (area(L.map((v) => [v.x, v.y])) < 0 ? outer : holes).push(L);
  const shapes = outer.map((L) => new THREE.Shape(L));
  for (const h of holes) { const s = shapes.find((S, i) => inside(h[0], outer[i])); if (s) s.holes.push(new THREE.Path(h)); }
  return shapes;
}
export function smoothGeometry(rows, pal, px = .12, depth = 1, lean = 0) {
  const H = rows.length, W = Math.max(...rows.map((r) => r.length)), groups = new Map();
  for (const r of rows) for (const ch of r) { if (ch === '.' || ch === ' ' || pal[ch] == null) continue; const hx = String(pal[ch]).toLowerCase(); let gch = groups.get(hx); if (!gch) groups.set(hx, (gch = new Set())); gch.add(ch); }
  const list = [...groups.entries()].map(([hx, set]) => { _lp.set(hx); return { hx, set, l: lum(_lp) }; }).sort((a, b) => a.l - b.l);
  const pos = [], nrm = [], colr = [], bev = Math.min(px * .4, depth * px * .45), d = Math.max(.001, depth * px - bev * 2);
  list.forEach(({ hx, set }, i) => {
    const mask = rows.map((r) => { let o = ''; for (let x = 0; x < W; x++) o += set.has(r[x]) ? '#' : '.'; return o; });
    const shapes = shapesOf(mask, px, lean ? 1.2 : .55); if (!shapes.length) return;
    const g = new THREE.ExtrudeGeometry(shapes, { depth: d, bevelEnabled: lean < 2, bevelThickness: bev, bevelSize: px * .3, bevelSegments: 1, curveSegments: 1, steps: 1 });
    g.translate(0, 0, -d / 2 + i * px * .04); g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal; _lp.set(hx);
    for (let v = 0; v < P.count; v++) { const z = N.getZ(v), sh = z > .55 ? 1 : z < -.55 ? .56 : .8; pos.push(P.getX(v), P.getY(v), P.getZ(v)); nrm.push(N.getX(v), N.getY(v), z); colr.push(_lp.r * sh, _lp.g * sh, _lp.b * sh); }
    g.dispose();
  });
  if (pos.length / 3 > 4000 && lean < 2) return smoothGeometry(rows, pal, px, depth, lean + 1); // (fxrun.js batches up to 4096 vertices: a big mask is simplified more, then unbevelled)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.computeBoundingSphere(); return g;
}
SMOOTH.geo = smoothGeometry; SMOOTH.hit = hitGlow; // (used only while SMOOTH.on: online.js)
export function lightProp(key, rows, color = '#ffd890', o = {}) {
  key += '|' + color + (o.px ?? .12) + ':' + (o.depth ?? 1) + (o.z ? 'z' : '') + (o.flat ? 'f' : '');
  let list = LPOOL.get(key); if (!list) LPOOL.set(key, (list = []));
  let grp = null; for (const x of list) if (!x.parent) { grp = x; break; }
  if (!grp) {
    const m = pxify(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }), PX.solid, 0, o.lift ?? -.32); if (SMOOTH.on) pxSmooth(m); // (Phase C: its light smooth) // (glowVox's own material, one program: its mode and lift are uniforms; solid: stepped by facing, a lit face, a shaded bevel)
    m.userData.own = false;
    const mesh = new THREE.Mesh(lightGeometry(rows, o.px ?? .12, o.depth ?? 1, color, o.hi), m); mesh.renderOrder = o.order ?? 8;
    if (o.z) mesh.rotation.y = -PI / 2; if (o.flat) mesh.rotation.x = -PI / 2;
    grp = new THREE.Group(); grp.add(mesh); grp.userData.mats = [m]; grp.userData.inner = mesh; grp.userData.body = mesh; grp.userData.op = o.opacity ?? 1;
    if (list.length < POOL_MAX) list.push(grp);
  }
  grp.position.set(0, 0, 0); grp.rotation.order = o.ro || 'YXZ'; grp.rotation.set(0, 0, 0); grp.scale.set(1, 1, 1); grp.visible = true; setOpacity(grp, grp.userData.op);
  return grp;
}
// fl(c, pos, o): c.kit.flash drawn one step under the foes' HP plates (renderOrder 19, the plates' 20): a flash at a foe's
// chest otherwise lands between two plates in the depth sort and splits their batched run (measured: two extra draws a foe).
// CANDIDATE FOR THE KIT: the flash's own order.
export const fl = (c, pos, o) => { const e = c.kit.flash(pos, o); if (e?.obj) e.obj.renderOrder = 19; return e; };
// tr(c, getPos, o): c.kit.trail with its group given an order of its own (three's group order: its dots sort as one block),
// since the kit's dots draw at order 0 among the world's own transparent pieces and split their batched runs (measured: a trail
// cost 2-4 draws over open ground, 1 this way). CANDIDATE FOR THE KIT: the trail group's order.
export const tr = (c, getPos, o) => { const e = c.kit.trail(getPos, o); if (e?.obj) e.obj.renderOrder = 7; return e; };

// a look-only arrow (or any pooled model) from a to b in T s on an arc of height h; it sticks where it lands for `stick` s
// (fading), onLand(pos) once. The damage is never its business (the runner's or the cast's own blow).
export function fly(c, obj, a, b, T, o = {}) {
  const h = o.h ?? 0, stick = o.stick ?? 0, kit = o.raw ? c.kit.raw : c.kit; let landed = false;
  obj.position.set(a.x, a.y, a.z);
  const ent = kit.add(obj, T + stick + .01, (e) => {
    const q = Math.min(1, e.t / T);
    if (q < 1) {
      const q2 = q + .02, y = a.y + (b.y - a.y) * q + Math.sin(q * PI) * h, y2 = a.y + (b.y - a.y) * q2 + Math.sin(q2 * PI) * h;
      obj.position.set(a.x + (b.x - a.x) * q, y, a.z + (b.z - a.z) * q);
      obj.lookAt(a.x + (b.x - a.x) * q2, y2, a.z + (b.z - a.z) * q2);
      if (o.spin) obj.rotateZ(e.t * o.spin);
      o.step?.(obj.position, q);
    } else {
      if (!landed) { landed = true; obj.position.set(b.x, b.y, b.z); o.onLand?.(obj.position); if (!stick) return false; }
      fade(obj, Math.max(0, 1 - (e.t - T) / stick));
    }
  });
  if (o.launched) ent.launched = true;
  return ent;
}
// a status's look over a foe for as long as it lasts (the kit itself, not the cast: a status outlives the cast, as a burn does)
export function overFoe(c, e, obj, dur, o = {}) {
  const until = now(c.g) + dur, H = (e.T?.height || 1.8) + (o.y ?? .7);
  return c.kit.raw.add(obj, dur, (en, k, dt, cam) => {
    if (!alive(e) || now(c.g) > until || (o.still && !o.still())) return false;
    obj.position.set(e.pos.x, e.pos.y + H + Math.sin(en.t * 3) * .07, e.pos.z);
    if (cam && o.face !== false) obj.quaternion.copy(cam.quaternion);
    fade(obj, Math.min(1, en.t / .15) * (k > .85 ? (1 - k) / .15 : 1));
  });
}
// the foe she means: the target if alive and in range and sight, else the nearest in a cone ahead; prefer(f) picks first
export function foeAhead(c, R, prefer) {
  const p = c.p, o = c.origin;
  if (prefer) { const fs = c.core.targets({ kind: 'circle', x: o.x, z: o.z, r: R, cap: 12 }).filter(prefer); if (fs.length) return fs[0]; }
  if (alive(c.tgt) && flat(o, c.tgt.pos) <= R + 1) return c.tgt;
  return c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: R, arc: 1.6, cap: 1 })[0] || null;
}

// ------------------------------------------------------------------------------------------------ two buffs the core has no field for
// (local helpers; CANDIDATES FOR THE CORE): Hawk Focus's bow reach and Eagle Oath's damage on marked foes. Time-based state
// read by one updater (installed on the first cast), so a cut or cancelled cast can never leave a weapon stretched.
export const B03_STATE = { reachUntil: 0, reachAdd: 0, W: null, base: 0, oathUntil: 0, oathAdd: 0, inst: null };
const ST = B03_STATE;
export function installB03State(g) {
  if (g.sv4Remote) return; // (another player's cast replayed here: net.js)
  if (ST.inst === g) return; ST.inst = g;
  g.updaters?.push({ fn: () => {
    const H = g.hero, W = H?.W, on = now(g) < ST.reachUntil && W?.ranged;
    if (ST.W && (!on || ST.W !== W)) { ST.W.reach = ST.base; ST.W = null; }
    if (on && !ST.W) { ST.W = W; ST.base = W.reach; W.reach = W.reach + ST.reachAdd; }
  } });
  // Eagle Oath: her blows (skills: g.hitEnemy; her arrows: g.basicHit) on a marked foe weigh oathAdd more while it holds
  const wrap = (k) => { const f0 = g[k]; if (typeof f0 !== 'function') return; g[k] = (e, mul, ...r) => f0(e, now(g) < ST.oathUntil && e && e.marked > now(g) ? mul * (1 + ST.oathAdd) : mul, ...r); };
  wrap('hitEnemy'); wrap('basicHit');
}

// ================================================================================================ the glow toolkit (Phase C)
export { TIER, tierOf, ramp, palColor, emit, lamp, glowArc, glowBeam, glowWall, glowBurst, glowSparks, glowSmoke, groundLight, glowRing, glowDot, glowStreak, hitGlow, mote, beat, liftCol } from './glow.js';
