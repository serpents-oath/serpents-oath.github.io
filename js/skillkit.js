// Skill rework (v31): the modular pixel-art VFX kit every Path of Ascent skill builds its look from (docs/skills-rework.md
// "VFX kit"). Each piece is a small, owned, timed object; a cast's view of the kit (cast.kit, Kit.bind) hands each piece to
// that cast, so a cancelled or finished cast leaves nothing behind. Pieces:
//
//   voxel(rows, pal, o)     a solid voxel model from an ASCII pixel mask (one char = one cube; '.' empty), vertex-coloured,
//                           lit top / shaded bottom like the game's pixel models, an optional ink outline (inverted hull)
//   core(pos, o)            a glowing voxel core / orb (stepped colours) that can be moved (returns the entry; entry.obj)
//   trail(getPos, o)        a trail: soft dots (softfx.js) dropped along a moving thing, shrinking and fading (Roy 05.11: no cubes)
//   impact(pos, o)          a hit: a pixel starburst sprite, a ring, a few chips
//   flash(pos, o)           a pixel starburst sprite (billboard)
//   shock(pos, o)           a flat expanding pixel ring (a shockwave), optional height (a wall of light)
//   groundMark(pos, o)      a decal laid on the ground: 'crack' | 'sigil' | 'scorch' | 'shield' | 'venom' | 'burn' (light,
//                           v4look B) | 'gcrack' (the cracks glowing in their colour, v4look B), fading out
//   telegraph(pos, o)       a readable warning: the boundary ring plus a fill that grows to it by the moment of impact
//                           (o.rune: her own area as a rune ring instead, runeRing, v4look A4)
//   debris(pos, o)          flying chips with gravity, bouncing once on the ground, then fading: since Roy 05.11 ("no squares")
//                           soft dots of dust in the chips' colours, fewer and smaller, not tumbling cubes
//   runes(pos, o)           Greek-letter pixel sprites in a circle, rising and flickering
//   afterimage(rig, o)      a flat-coloured copy of a rig (a dash's echo)
//   follow(obj, getPos)     keep an object on a moving point
//   dotPuff(e, st)          the small puff a damage-over-time tick shows on its foe (core)
//   frost(e, dur)           an ice shell on a frozen foe
// Budgets: at most MAX_LIVE kit objects (the oldest unowned piece goes first); chip counts pass through pxfx.js fxCount
// (graphics tier). Every texture is a NearestFilter canvas cached by key; geometries of voxel models are cached per mask.
// SMOOTH (skills v4 Phase C, Roy 18.11: option 2, "no more designs with unclear squares"): set on by skillsv4/online.js for the
// v4 skills (online only; the campaign and ?skillsv4=0 never set it, ?v4glow=0 keeps it off for a comparison). Then every texture
// here is its smooth twin (LinearFilter, painted with gradients and soft glow at 2-4x the size: a soft flare, a soft ring band,
// a smooth rune ring, a soft fill, smooth decals, glowing Greek letters), voxel() builds its mask as rounded shapes of light
// (SMOOTH.geo, skillsv4/vfx.js: no cubes) and frost is a smooth shell. Same calls, same materials and programs, same draws.
import * as THREE from './three.module.min.js';
import { pxGlow, pxTag, pxSmooth, fxCount } from './pxfx.js';
import { softSprite, softMaterial } from './softfx.js';

export const MAX_LIVE = 260;
// the smooth switch (header): on, geo (rows, pal, px, depth) -> a cached smooth geometry (vfx.js), hit (g, e, o) a v4 blow's glow
export const SMOOTH = { on: false, geo: null, hit: null };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GEO = new Map(), TEX = new Map();
const box = () => GEO.get('box') || (GEO.set('box', new THREE.BoxGeometry(1, 1, 1)), GEO.get('box'));
const plane = () => GEO.get('plane') || (GEO.set('plane', new THREE.PlaneGeometry(1, 1)), GEO.get('plane'));
const shellG = () => GEO.get('shell') || (GEO.set('shell', new THREE.SphereGeometry(.5, 16, 12)), GEO.get('shell')); // (frost, SMOOTH: a round shell, not a box)
const ringG = () => GEO.get('ring') || (GEO.set('ring', new THREE.RingGeometry(.86, 1, 48)), GEO.get('ring'));
const col = (c) => new THREE.Color(c);
export const shadeHex = (hex, k) => { const c = col(hex); if (k > 1) c.lerp(col('#fff4d8'), Math.min(1, k - 1)); else c.multiplyScalar(k); return '#' + c.getHexString(); };

// ------------------------------------------------------------------------------------------------ pixel textures
export function pixTex(key, w, h, draw) {
  if (TEX.has(key)) return TEX.get(key);
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (!cv) return null;
  cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  draw(x, w, h);
  const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  TEX.set(key, t); return t;
}
const P = (x, X, Y, c) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), 1, 1); };
// ---- the smooth twins (SMOOTH.on): painted with canvas gradients, soft strokes and shadow glow, LinearFilter with mips
function softTex(key, n, draw) {
  key = 's:' + key; if (TEX.has(key)) return TEX.get(key);
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (!cv) return null;
  cv.width = cv.height = n; const x = cv.getContext('2d'); draw(x, n, n / 2);
  const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  TEX.set(key, t); return t;
}
const rgba = (hex, a) => { const c = col(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };
const radial = (x, C, r0, r1, stops) => { const g = x.createRadialGradient(C, C, r0, C, C, r1); for (const [k, c] of stops) g.addColorStop(k, c); return g; };
const ringBand = (x, C, R, w, color, a = 1) => { x.save(); x.globalAlpha = a; x.strokeStyle = color; x.lineWidth = w; x.shadowColor = color; x.shadowBlur = w * 2.5; x.beginPath(); x.arc(C, C, R, 0, Math.PI * 2); x.stroke(); x.restore(); };
// a soft flare: a hot round heart, its colour's glow, four long soft rays and four short ones
function softBurst(c) {
  return softTex('burst' + c, 128, (x, n, C) => {
    const cg = '#' + col(c).lerp(col('#ffb43a'), .45).getHexString();
    x.fillStyle = radial(x, C, 0, C, [[0, 'rgba(255,250,232,1)'], [.12, rgba('#fff2c8', .95)], [.3, rgba(cg, .55)], [.62, rgba(cg, .14)], [1, rgba(cg, 0)]]); x.fillRect(0, 0, n, n);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) { const L = i % 2 ? C * .55 : C * .98, w = i % 2 ? 3 : 5; x.save(); x.translate(C, C); x.rotate(i * Math.PI / 4);
      const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(255,248,224,.9)'); g.addColorStop(.4, rgba(cg, .55)); g.addColorStop(1, rgba(cg, 0));
      x.fillStyle = g; x.beginPath(); x.moveTo(0, -w); x.quadraticCurveTo(L * .4, -w * .35, L, 0); x.quadraticCurveTo(L * .4, w * .35, 0, w); x.closePath(); x.fill(); x.restore(); }
  });
}
// a soft ring band: a bright line on the rim fading inward to its colour, a soft glow both sides (ticks: a faint inner band)
function softRing(c, ticks) {
  return softTex('ring' + (ticks ? 'k' : '') + c, 128, (x, n, C) => {
    x.fillStyle = radial(x, C, C * .62, C, [[0, rgba(c, 0)], [.55, rgba(shadeHex(c, .9), .35)], [.8, rgba(shadeHex(c, 1.2), .85)], [.88, 'rgba(255,250,232,1)'], [.94, rgba(shadeHex(c, 1.1), .6)], [1, rgba(c, 0)]]);
    x.fillRect(0, 0, n, n);
    if (ticks) ringBand(x, C, C * .7, 1.6, rgba(shadeHex(c, 1.15), .7));
  });
}
// the rune ring smooth (256 px): a glowing rim, a Greek-key meander band, a thin inner ring, a laurel of soft leaves, a soft fill
function softRuneRing(c) {
  return softTex('rune' + c, 256, (x, n, C) => {
    const hot = '#fff6d0', lt = shadeHex(c, 1.3), dk = shadeHex(c, .62), S = n / 64;
    x.fillStyle = radial(x, C, 0, C, [[0, rgba(c, .1)], [.6, rgba(c, .06)], [.9, rgba(c, .18)], [1, rgba(c, 0)]]); x.fillRect(0, 0, n, n);
    ringBand(x, C, 30.4 * S, 1.6 * S, rgba(hot, .95)); ringBand(x, C, 31.3 * S, .8 * S, rgba(dk, .8)); ringBand(x, C, 19.9 * S, 1 * S, rgba(lt, .85));
    // the meander: per sector a hook of three strokes between r 22.6 and 27.6, rounded joins, glowing
    x.save(); x.translate(C, C); x.strokeStyle = rgba(lt, .95); x.lineWidth = 1.1 * S; x.lineJoin = x.lineCap = 'round'; x.shadowColor = rgba(c, .9); x.shadowBlur = 3 * S;
    const pt = (r, a) => [Math.cos(a) * r * S, Math.sin(a) * r * S];
    for (let i = 0; i < 24; i++) { const a0 = i / 24 * Math.PI * 2, da = Math.PI * 2 / 24; x.beginPath();
      x.moveTo(...pt(22.6, a0)); x.lineTo(...pt(27.4, a0)); x.arc(0, 0, 27.4 * S, a0, a0 + da * .68); x.lineTo(...pt(24.2, a0 + da * .68)); x.arc(0, 0, 24.2 * S, a0 + da * .68, a0 + da * .5, true); x.stroke(); }
    // the laurel: soft leaves both sides of r 13.2
    x.shadowBlur = 2 * S;
    for (let i = 0; i < 16; i++) { const a = (i + .45) / 16 * Math.PI * 2, side = i % 2 ? 1 : -1, r = 13.2 + side * 1.4; x.save(); x.rotate(a); x.translate(r * S, 0); x.rotate(Math.PI / 2 + side * .5);
      x.fillStyle = rgba(side > 0 ? lt : c, .9); x.beginPath(); x.ellipse(0, 0, 3.2 * S, 1.3 * S, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
    x.restore();
  });
}
// the telegraph's fill smooth: a soft wash brightening toward a glowing rim (the closing front)
function softFill(c) {
  return softTex('fill2' + c, 128, (x, n, C) => {
    x.fillStyle = radial(x, C, 0, C, [[0, rgba(c, .12)], [.6, rgba(c, .2)], [.86, rgba(shadeHex(c, .9), .45)], [.93, rgba(shadeHex(c, 1.2), .95)], [.97, rgba(shadeHex(c, 1.1), .5)], [1, rgba(c, 0)]]);
    x.fillRect(0, 0, n, n);
  });
}
// the decals smooth (192 px): soft glowing cracks, a stroked sigil / crest, a soft scorch, a glowing burn, soft venom blobs
function softDecal(kind, c) {
  return softTex('decal' + kind + c, 192, (x, n, C) => {
    let s = kind.length * 977 + 13; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), S = n / 96;
    const mid = shadeHex(c, .55), hi = shadeHex(c, 1.15);
    const cracks = (cnt, len0, len1, colA, colB, w) => { x.save(); x.lineCap = x.lineJoin = 'round'; x.shadowBlur = 4 * S;
      for (let i = 0; i < cnt; i++) { let a = i / cnt * Math.PI * 2 + rnd() * .5, X = C, Y = C; const len = (len0 + rnd() * len1) * S, step = 2 * S;
        const g = x.createRadialGradient(C, C, 0, C, C, len); g.addColorStop(0, colA); g.addColorStop(1, colB); x.strokeStyle = g; x.shadowColor = colA; x.lineWidth = w * S;
        x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < len / step; k++) { a += (rnd() - .5) * .5; X += Math.cos(a) * step; Y += Math.sin(a) * step; x.lineTo(X, Y); } x.stroke(); }
      x.restore(); };
    if (kind === 'crack' || kind === 'scorch') {
      if (kind === 'scorch') { x.fillStyle = radial(x, C, 0, C * .9, [[0, 'rgba(40,24,16,.75)'], [.4, 'rgba(56,36,24,.5)'], [1, 'rgba(60,40,28,0)']]); x.fillRect(0, 0, n, n); }
      cracks(kind === 'crack' ? 9 : 6, 22, 24, rgba(hi, .95), rgba(mid, .2), 1.3);
      x.fillStyle = radial(x, C, 0, 6 * S, [[0, rgba(hi, 1)], [1, rgba(mid, 0)]]); x.fillRect(0, 0, n, n);
    } else if (kind === 'sigil' || kind === 'shield') {
      ringBand(x, C, 45.5 * S, 1.6 * S, rgba(hi, .95)); ringBand(x, C, 41 * S, 1 * S, rgba(mid, .8)); ringBand(x, C, 29.5 * S, 1.4 * S, rgba(hi, .9));
      x.save(); x.strokeStyle = rgba(hi, .9); x.lineWidth = 1.1 * S; x.lineCap = 'round'; x.shadowColor = rgba(c, .9); x.shadowBlur = 3 * S;
      for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(C + Math.cos(t) * 33 * S, C + Math.sin(t) * 33 * S); x.lineTo(C + Math.cos(t) * 39 * S, C + Math.sin(t) * 39 * S); x.arc(C, C, 39 * S, t, t + .13); x.stroke(); }
      if (kind === 'shield') { for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; x.lineWidth = (i % 2 ? 1.4 : 2.2) * S; x.beginPath(); x.moveTo(C + Math.cos(t) * 9 * S, C + Math.sin(t) * 9 * S); x.lineTo(C + Math.cos(t) * (i % 2 ? 18 : 24) * S, C + Math.sin(t) * (i % 2 ? 18 : 24) * S); x.stroke(); }
        x.fillStyle = radial(x, C, 0, 8 * S, [[0, rgba('#fff6d0', 1)], [.6, rgba(hi, .9)], [1, rgba(mid, 0)]]); x.fillRect(0, 0, n, n); }
      else for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; x.beginPath(); x.moveTo(C, C); x.lineTo(C + Math.cos(t) * 28 * S, C + Math.sin(t) * 28 * S); x.stroke(); }
      x.restore();
    } else if (kind === 'burn') {
      x.fillStyle = radial(x, C, 0, C * .95, [[0, 'rgba(255,240,192,1)'], [.1, rgba(shadeHex(c, 1.35), .95)], [.3, rgba(hi, .6)], [.6, rgba(c, .28)], [1, rgba(shadeHex(c, .8), 0)]]); x.fillRect(0, 0, n, n);
      x.globalCompositeOperation = 'lighter'; cracks(7, 16, 18, 'rgba(255,240,192,.9)', rgba(hi, .1), 1.2);
    } else if (kind === 'venom') {
      for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r = rnd() * 36 * S, R = (2 + rnd() * 5) * S, X = C + Math.cos(a) * r, Y = C + Math.sin(a) * r;
        const g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, rgba(hi, .95)); g.addColorStop(.6, rgba(mid, .7)); g.addColorStop(1, rgba(mid, 0)); x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2); }
    }
  });
}
// a Greek letter smooth: the letter itself, glowing in its colour round a white heart, a soft dark shadow under it
const GREEK = { A: 'Α', D: 'Δ', TH: 'Θ', LA: 'Λ', XI: 'Ξ', PI: 'Π', SI: 'Σ', PH: 'Φ', PS: 'Ψ', OM: 'Ω' };
function softRune(k, c) {
  return softTex('rune' + k + c, 64, (x, n, C) => {
    x.font = `bold ${n * .66}px Georgia, 'Times New Roman', serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const ch = GREEK[k] || GREEK.OM;
    x.shadowColor = 'rgba(26,14,6,.7)'; x.shadowBlur = 4; x.shadowOffsetY = 2; x.fillStyle = rgba(shadeHex(c, .7), .9); x.fillText(ch, C, C + 2);
    x.shadowOffsetY = 0; x.shadowColor = rgba(c, 1); x.shadowBlur = 10; x.fillStyle = rgba(c, 1); x.fillText(ch, C, C);
    x.shadowBlur = 3; x.shadowColor = '#ffffff'; x.fillStyle = rgba(shadeHex(c, 1.6), 1); x.fillText(ch, C, C);
  });
}
// a pixel starburst (impact / flash): 32 px, four long rays, four short, a hot core
function burstTex(c) {
  if (SMOOTH.on) return softBurst(c);
  return pixTex('burst' + c, 32, 32, (x) => {
    const cg = '#' + col(c).lerp(col('#ffb43a'), .45).getHexString(), hot = '#fff6d0', mid = shadeHex(cg, 1.25), dk = shadeHex(cg, .7); // (gold in it too) // (reference look: a white-yellow core)
    for (let i = 0; i < 16; i++) { P(x, 16 + i, 16, i < 6 ? hot : i < 11 ? mid : dk); P(x, 16 - i, 16, i < 6 ? hot : i < 11 ? mid : dk); P(x, 16, 16 + i, i < 6 ? hot : i < 11 ? mid : dk); P(x, 16, 16 - i, i < 6 ? hot : i < 11 ? mid : dk); }
    for (let i = 0; i < 9; i++) { const k = i < 4 ? mid : dk; P(x, 16 + i, 16 + i, k); P(x, 16 - i, 16 + i, k); P(x, 16 + i, 16 - i, k); P(x, 16 - i, 16 - i, k); }
    for (let y = -3; y <= 3; y++) for (let X = -3; X <= 3; X++) if (X * X + y * y <= 10) P(x, 16 + X, 16 + y, X * X + y * y <= 3 ? hot : mid);
      // ember shards flung round it (fixed spots, stepped: the reference look's sparks)
    for (const [ex, ey, k] of [[-11, -5, 1], [10, -9, 1], [12, 6, 0], [-8, 10, 0], [3, -13, 0], [-13, 3, 0], [6, 12, 1], [-5, -12, 1]]) { P(x, 16 + ex, 16 + ey, k ? mid : dk); if (k) P(x, 16 + ex + 1, 16 + ey - 1, dk); }
  });
}
// a pixel ring band (for shockwaves and the telegraph's boundary): stepped bright edge, dark inner rim
function ringTex(c, ticks) {
  if (SMOOTH.on) return softRing(c, ticks);
  return pixTex('ring' + (ticks ? 'k' : '') + c, 64, 64, (x) => {
    for (let y = 0; y < 64; y++) for (let X = 0; X < 64; X++) {
      const r = Math.hypot(X - 31.5, y - 31.5) / 32;
      if (ticks && r > .66 && r < .74 && Math.floor(Math.atan2(y - 31.5, X - 31.5) / (Math.PI * 2) * 32 + 32) % 2 === 0) { P(x, X, y, shadeHex(c, 1.1)); continue; } // (shockwave rings: a dashed rune band inside the rim)
      if (r > .97 || r < .78) continue;
      P(x, X, y, r > .93 ? shadeHex(c, .55) : r > .88 ? '#ffffff' : r > .83 ? shadeHex(c, 1.2) : shadeHex(c, .8));
    }
  });
}
// the rune ring (Roy 17.11, v4look A4: the ground ring the skills before v4 opened with, fx2d.js ringFn, here as one kit texture
// in a colour): an outer rim, a Greek-key meander band, a thin inner ring, a laurel wreath; white-gold light, its colour, its deep
function runeRingTex(c) {
  if (SMOOTH.on) return softRuneRing(c);
  return pixTex('rune' + c, 64, 64, (x) => {
    const hot = '#fff6d0', lt = shadeHex(c, 1.3), mid = c, dk = shadeHex(c, .62);
    for (let y = 0; y < 64; y++) for (let X = 0; X < 64; X++) {
      const dx = X - 31.5, dy = y - 31.5, r = Math.hypot(dx, dy), u = (((Math.atan2(dy, dx) / (Math.PI * 2)) % 1) + 1) % 1, sec = u * 24, su = sec - Math.floor(sec);
      if (r > 29.6 && r < 31.6) { P(x, X, y, r > 30.8 ? dk : hot); continue; }
      if (r > 19.2 && r < 20.6) { P(x, X, y, lt); continue; }
      if (r > 22.2 && r < 28) { if (su < .2 || (r > 25.6 && su < .68) || (su > .5 && su < .68 && r > 23.6)) P(x, X, y, r > 26.6 ? lt : mid); continue; }
      if (r > 9.5 && r < 17) { const lu = u * 16, lf = lu - Math.floor(lu), side = Math.floor(lu) % 2 ? 1 : -1;
        if (lf > .1 && lf < .82 && Math.abs(r - (13.2 + side * 1.4)) < 1.9 * Math.sin(Math.PI * (lf - .1) / .72)) P(x, X, y, side > 0 ? lt : mid); }
    }
  });
}
// the telegraph's fill: a sparse pixel lattice inside (the ground stays readable through it) and a solid band at its rim,
// which is the warning's closing front as the fill grows toward the boundary
function fillTex(c) {
  if (SMOOTH.on) return softFill(c);
  return pixTex('fill2' + c, 64, 64, (x) => {
    for (let y = 0; y < 64; y++) for (let X = 0; X < 64; X++) {
      const r = Math.hypot(X - 31.5, y - 31.5) / 32; if (r > .99) continue;
      if (r > .9) P(x, X, y, r > .955 ? shadeHex(c, 1.15) : shadeHex(c, .7));
      else if ((X & 3) === 0 && (y & 3) === ((X >> 2) & 1) * 2) P(x, X, y, shadeHex(c, r > .6 ? .95 : .8));
    }
  });
}
// ground decals: radial cracks, a sigil, a scorch, a shield crest, a venom splash; 96 px, seeded so each kind has its own face
function decalTex(kind, c) {
  if (SMOOTH.on) return softDecal(kind, c);
  return pixTex('decal' + kind + c, 96, 96, (x) => {
    let s = kind.length * 977 + 13; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const G = kind === 'gcrack', C = 47.5, dk = G ? shadeHex(c, .62) : '#1a120c', mid = G ? shadeHex(c, 1.1) : shadeHex(c, .55), hi = G ? '#fff4d0' : shadeHex(c, 1.15); // (gcrack, v4look B: the cracks glowing in their colour, no near-black)
    if (kind === 'crack' || kind === 'scorch' || G) {
      if (kind === 'scorch') for (let y = 0; y < 96; y++) for (let X = 0; X < 96; X++) { const r = Math.hypot(X - C, y - C) / 48; if (r < .9 && rnd() < (1 - r) * 1.1) P(x, X, y, r < .35 ? '#120a08' : '#2a1a12'); }
      const n = kind === 'scorch' ? 6 : 9;
      for (let i = 0; i < n; i++) {
        let a = i / n * Math.PI * 2 + rnd() * .5, X = C, Y = C; const len = 22 + rnd() * 24;
        for (let k = 0; k < len; k++) {
          a += (rnd() - .5) * .5; X += Math.cos(a); Y += Math.sin(a);
          P(x, X, Y, dk); P(x, X + 1, Y, k < len * .5 ? hi : mid); if (k < len * .3) P(x, X, Y + 1, dk);
          if (rnd() < .07) { let b = a + (rnd() < .5 ? .9 : -.9), bx = X, by = Y; for (let j = 0; j < 7; j++) { bx += Math.cos(b); by += Math.sin(b); P(x, bx, by, dk); } }
        }
      }
      for (let y = -4; y <= 4; y++) for (let X = -4; X <= 4; X++) if (X * X + y * y < 17) P(x, C + X, C + y, X * X + y * y < 6 ? hi : dk);
    } else if (kind === 'sigil' || kind === 'shield') {
      const ring = (r, k) => { for (let a = 0; a < 720; a++) { const t = a / 720 * Math.PI * 2; P(x, C + Math.cos(t) * r, C + Math.sin(t) * r, k); } };
      ring(46, mid); ring(45, hi); ring(41, mid); ring(30, hi); ring(29, mid);
      // a Greek key band between the rings
      for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2, r0 = 33, r1 = 39; for (let r = r0; r <= r1; r++) P(x, C + Math.cos(t) * r, C + Math.sin(t) * r, hi); const t2 = t + .13; P(x, C + Math.cos(t2) * r1, C + Math.sin(t2) * r1, hi); P(x, C + Math.cos(t2) * r0, C + Math.sin(t2) * r0, hi); }
      if (kind === 'shield') { // a hoplon crest: a sun in the centre
        for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; for (let r = 9; r < (i % 2 ? 18 : 24); r++) P(x, C + Math.cos(t) * r, C + Math.sin(t) * r, i % 2 ? mid : hi); }
        for (let y = -8; y <= 8; y++) for (let X = -8; X <= 8; X++) if (X * X + y * y < 64) P(x, C + X, C + y, X * X + y * y < 30 ? hi : mid);
      } else for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; for (let r = 0; r < 28; r++) P(x, C + Math.cos(t) * r, C + Math.sin(t) * r, hi); }
    } else if (kind === 'burn') { // (v4look B: the light burn, vfx.js burn: a glowing heart, a warm stain dithered out, bright cracks; no near-black)
      const hot = '#fff0c0', lt = shadeHex(c, 1.35), stain = shadeHex(c, .8), B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      for (let y = 0; y < 96; y++) for (let X = 0; X < 96; X++) {
        const r = Math.hypot(X - C, y - C) / 48 * (1 + .12 * Math.sin(Math.atan2(y - C, X - C) * 5 + 1)), th = (B4[(y & 3) * 4 + (X & 3)] + .5) / 16;
        if (r < .16) P(x, X, y, r < .08 ? hot : lt);
        else if (r < .42) { if (th < 1.15 - r * 1.4) P(x, X, y, r < .26 ? lt : hi); }
        else if (r < .92 && th < (.92 - r) * 1.1) P(x, X, y, r < .6 ? mid : stain);
      }
      for (let i = 0; i < 7; i++) { let a = i / 7 * Math.PI * 2 + rnd() * .6, X = C, Y = C; const len = 16 + rnd() * 18;
        for (let k = 0; k < len; k++) { a += (rnd() - .5) * .45; X += Math.cos(a); Y += Math.sin(a); P(x, X, Y, k < len * .4 ? hot : k < len * .75 ? lt : hi); } }
    } else if (kind === 'venom') {
      for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r = rnd() * 36, R = 2 + rnd() * 5; for (let y = -R; y <= R; y++) for (let X = -R; X <= R; X++) if (X * X + y * y <= R * R) P(x, C + Math.cos(a) * r + X, C + Math.sin(a) * r + y, X * X + y * y < R * R * .4 ? hi : mid); }
    }
  });
}
// Greek letters on a 7x7 grid (rune sprites)
const RUNES = {
  A: ['...#...', '..#.#..', '.#...#.', '.#####.', '#.....#', '#.....#', '#.....#'],
  D: ['...#...', '..#.#..', '..#.#..', '.#...#.', '.#...#.', '#.....#', '#######'],
  TH: ['.#####.', '#.....#', '#.....#', '#.###.#', '#.....#', '#.....#', '.#####.'],
  LA: ['...#...', '..#.#..', '..#.#..', '.#...#.', '.#...#.', '#.....#', '#.....#'],
  XI: ['#######', '.......', '.......', '.#####.', '.......', '.......', '#######'],
  PI: ['#######', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.'],
  SI: ['#######', '.#.....', '..#....', '...#...', '..#....', '.#.....', '#######'],
  PH: ['...#...', '.#####.', '#..#..#', '#..#..#', '.#####.', '...#...', '...#...'],
  PS: ['#..#..#', '#..#..#', '#..#..#', '.#####.', '...#...', '...#...', '...#...'],
  OM: ['.#####.', '#.....#', '#.....#', '#.....#', '.#...#.', '..#.#..', '###.###'],
};
export const RUNE_KEYS = Object.keys(RUNES);
function runeTex(k, c) {
  if (SMOOTH.on) return softRune(k, c);
  return pixTex('rune' + k + c, 9, 9, (x) => {
    const g = RUNES[k] || RUNES.OM;
    for (let y = 0; y < 7; y++) for (let X = 0; X < 7; X++) if (g[y][X] === '#') { P(x, X + 1, y + 2, '#1a0e06'); P(x, X + 2, y + 1, '#1a0e06'); }
    for (let y = 0; y < 7; y++) for (let X = 0; X < 7; X++) if (g[y][X] === '#') P(x, X + 1, y + 1, y < 2 ? '#ffffff' : c);
  });
}

// a rune as a sprite of its own (a pack moves it itself)
export function runeSprite(k, c, size = .55) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: runeTex(k, c), transparent: true, depthWrite: false, fog: false }));
  s.material.userData.own = true; s.renderOrder = 21; s.scale.setScalar(size); return s;
}
export { burstTex, ringTex, decalTex };

// ------------------------------------------------------------------------------------------------ voxel models
// rows: strings, top row first; pal: { char: '#hex' }; o: { px (cube size, m), depth (cubes deep), outline (ink colour | false) }
export function voxelGeometry(rows, pal, px = .12, depth = 1) {
  const key = (SMOOTH.on && SMOOTH.geo ? 's:' : '') + rows.join('|') + JSON.stringify(pal) + px + ':' + depth;
  if (GEO.has(key)) return GEO.get(key);
  if (SMOOTH.on && SMOOTH.geo) { const sg = SMOOTH.geo(rows, pal, px, depth); sg.userData.cached = true; GEO.set(key, sg); return sg; } // (rounded shapes of light: vfx.js smoothGeometry)
  const H = rows.length, W = Math.max(...rows.map((r) => r.length)), at = (x, y) => (y >= 0 && y < H && x >= 0 && x < W ? rows[y][x] : '.');
  const filled = (x, y) => { const ch = at(x, y); return ch !== '.' && ch !== ' ' && pal[ch] != null; };
  const pos = [], colr = [], c = new THREE.Color();
  const face = (v, shade, hex) => { c.set(hex); const k = shade; for (const p of v) { pos.push(...p); colr.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)); } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!filled(x, y)) continue;
    const hex = pal[rows[y][x]], X0 = (x - W / 2) * px, X1 = X0 + px, Y1 = (H - y - H / 2) * px, Y0 = Y1 - px, Z1 = depth * px / 2, Z0 = -Z1;
    const q = (a, b, cc, d) => [a, b, cc, a, cc, d];
    face(q([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1]), 1, hex); // front
    face(q([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0]), .7, hex); // back
    if (!filled(x, y - 1)) face(q([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0]), 1.28, hex); // top: lit
    if (!filled(x, y + 1)) face(q([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1]), .55, hex); // bottom: shade
    if (!filled(x - 1, y)) face(q([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0]), .8, hex);
    if (!filled(x + 1, y)) face(q([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1]), .9, hex);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.computeBoundingSphere(); g.userData.cached = true; GEO.set(key, g); return g;
}
export function voxel(rows, pal, o = {}) {
  const px = o.px ?? .12, depth = o.depth ?? 1, g = voxelGeometry(rows, pal, px, depth), grp = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: o.opacity ?? 1, depthWrite: o.depthWrite ?? (o.opacity ?? 1) >= 1, fog: false, side: THREE.DoubleSide , forceSinglePass: true }); // (both faces in one draw, not three.js's two passes for a transparent double side: coordinator 16.11, from b08)
  m.userData.own = true; const body = new THREE.Mesh(g, m); body.renderOrder = o.order ?? 3; grp.add(body); grp.userData.body = body;
  if (o.outline !== false) { // the ink: the same model a little larger, its back faces only, dark
    const om = new THREE.MeshBasicMaterial({ color: o.outline || '#160f24', side: THREE.BackSide, transparent: true, opacity: o.opacity ?? 1, depthWrite: false, fog: false }); om.userData.own = true;
    const ink = new THREE.Mesh(g, om); ink.scale.set(1 + px * 1.2 / Math.max(.3, rows[0].length * px), 1 + px * 1.2 / Math.max(.3, rows.length * px), 1.35); ink.renderOrder = (o.order ?? 3) - 1; grp.add(ink); grp.userData.ink = ink;
  }
  grp.userData.mats = grp.children.map((c) => c.material);
  return grp;
}
export const setOpacity = (grp, k) => { for (const m of grp.userData.mats || []) { m.opacity = k; m.transparent = true; } };

// ------------------------------------------------------------------------------------------------ the kit
// A piece's own material is disposed when the piece ends, and three frees a shader program that no live material uses: the next
// cast compiled and linked it again (the v4 ultimates' 1-3 frame hitch on every cast, coordinator 17.11: 4.8 s of compiling in
// SKL-031's profile). So the first material of each program the renderer built for a kit piece is kept, never disposed (out of
// the scene, nothing else holds it), and three keeps that program linked. One material per program, so this is bounded.
const KEEP = new Map(); // program cache key -> the material kept for it
export const keptPrograms = () => KEEP.size;
export function release(m, ren) {
  let k = null; try { k = ren?.properties?.get(m)?.currentProgram?.cacheKey || null; } catch { k = null; }
  if (k && !KEEP.has(k)) { KEEP.set(k, m); return; }
  m.dispose();
}
export class Kit {
  constructor(g, core) { this.g = g; this.sc = core; this.live = []; this.owner = null; this.stats = { made: 0, peak: 0 }; }
  get scene() { return this.g.scene; }
  // a cast's view: every piece it makes is owned by that cast (ended with it)
  bind(cast) {
    const k = this, view = {};
    for (const n of KIT_API) view[n] = (...a) => { const was = k.owner; k.owner = cast; try { return k[n](...a); } finally { k.owner = was; } };
    view.raw = k; return view;
  }
  // add an object for `life` seconds; upd(entry, k 0..1, dt) returns false to end early
  add(obj, life, upd) {
    if (this.live.length >= MAX_LIVE) { const i = this.live.findIndex((e) => !e.owner); this.kill(this.live[i >= 0 ? i : 0]); }
    if (obj) { obj.userData.skillKit = true; this.scene?.add(obj); } // (tagged: a test can find any piece left in the scene)
    const e = { obj, life, upd, t: 0, owner: this.owner, kill: () => this.kill(e) };
    this.live.push(e); this.owner?.own?.(e); this.stats.made++; this.stats.peak = Math.max(this.stats.peak, this.live.length);
    return e;
  }
  kill(e) { if (!e || e.dead) return; e.dead = true; this.drop(e.obj); const i = this.live.indexOf(e); if (i >= 0) this.live.splice(i, 1); }
  drop(o) {
    if (!o) return; o.removeFromParent?.();
    const ren = this.g.R?.renderer;
    o.traverse?.((c) => { const m = c.material; if (m?.userData?.own) release(m, ren); if (c.geometry && !c.geometry.userData?.cached && c.geometry !== box() && c.geometry !== plane() && c.geometry !== ringG() && c.geometry !== shellG() && c.geometry.userData?.own) c.geometry.dispose(); });
  }
  clear() { for (const e of [...this.live]) this.kill(e); this.live = []; }
  update(dt) {
    const cam = this.g.skillFx?.camera;
    for (const e of this.live.slice()) {
      if (!e || e.dead) continue;
      e.t += dt; const k = Math.min(1, e.t / e.life); let keep = k < 1;
      if (keep && e.upd) { try { keep = e.upd(e, k, dt, cam) !== false; } catch (err) { console.warn('skillkit', err); keep = false; } }
      if (!keep) this.kill(e);
    }
  }
  ground(x, z, y0) { const gy = this.g.world?.ground?.(x, z); return Number.isFinite(gy) ? gy : (y0 ?? 0); }

  // -------------------------------------------------------------- pieces
  voxelAt(rows, pal, pos, o = {}, life = 1, upd) { const m = voxel(rows, pal, o); m.position.set(pos.x, pos.y, pos.z); return this.add(m, life, upd); }
  core(pos, o = {}) { // (Roy 05.11: a soft glowing orb, its colour round a white heart, no longer two spinning cubes)
    const c = o.color || '#ffd24a', grp = new THREE.Group(), r = o.r ?? .25;
    const shell = softSprite(shadeHex(c, 1.05), .9), hot = softSprite('#ffffff', 1);
    shell.scale.setScalar(r * 3.4); hot.scale.setScalar(r * 1.5); grp.add(shell, hot); grp.position.set(pos.x, pos.y, pos.z);
    return this.add(grp, o.life ?? 1, (e, k, dt) => { const w = 1 + Math.sin(e.t * 18) * .06; shell.scale.setScalar(r * 3.4 * w); o.upd?.(e, k, dt); });
  }
  flash(pos, o = {}) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: burstTex(o.color || '#ffd24a'), transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, fog: false }));
    s.material.userData.own = true; s.position.set(pos.x, pos.y, pos.z); s.renderOrder = 20; const r = o.r ?? 1.2; s.scale.setScalar(r * .4);
    s.material.rotation = o.rot ?? Math.random() * .8;
    return this.add(s, o.life ?? .22, (e, k) => { const q = k < .3 ? k / .3 : 1; s.scale.setScalar(r * (.4 + .6 * q) * (1 + k * .2)); s.material.opacity = k < .5 ? 1 : (1 - k) * 2; });
  }
  shock(pos, o = {}) {
    const c = o.color || '#ffd8a0', m = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: ringTex(c, true), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true })); // (one draw)
    m.material.userData.own = true; m.rotation.x = -Math.PI / 2; m.position.set(pos.x, (o.y ?? this.ground(pos.x, pos.z, pos.y)) + .07, pos.z); m.renderOrder = 6;
    const r0 = o.r0 ?? .4, r1 = o.r1 ?? 3;
    return this.add(m, o.life ?? .45, (e, k) => { const q = 1 - (1 - k) ** 2, r = r0 + (r1 - r0) * q; m.scale.set(r * 2, r * 2, 1); m.material.opacity = (o.opacity ?? 1) * (k < .7 ? 1 : (1 - k) / .3); o.upd?.(e, k, r); });
  }
  // a wall of light on a ring (a shockwave front): stacked thin rings rising, for height
  wall(pos, o = {}) {
    const c = o.color || '#ffd8a0', grp = new THREE.Group(), n = o.layers ?? 3, mats = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(ringG(), pxGlow(i ? shadeHex(c, 1 - i * .12) : '#ffffff', .8)); pxTag(m); if (SMOOTH.on) pxSmooth(m.material); m.rotation.x = -Math.PI / 2; m.position.y = i * (o.h ?? .5) / n; grp.add(m); mats.push(m.material); }
    grp.position.set(pos.x, (o.y ?? this.ground(pos.x, pos.z, pos.y)) + .05, pos.z);
    const r0 = o.r0 ?? .5, r1 = o.r1 ?? 4;
    return this.add(grp, o.life ?? .5, (e, k) => { const r = r0 + (r1 - r0) * (1 - (1 - k) ** 2); grp.scale.set(r, 1, r); mats.forEach((m, i) => { m.opacity = .85 * (1 - k) * (1 - i * .2); }); });
  }
  groundMark(pos, o = {}) {
    const m = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: decalTex(o.kind || 'crack', o.color || '#e0b070'), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.material.userData.own = true; m.rotation.x = -Math.PI / 2; m.rotation.z = o.rot ?? Math.random() * Math.PI * 2;
    m.position.set(pos.x, (o.y ?? this.ground(pos.x, pos.z, pos.y)) + (o.lift ?? .045), pos.z); m.renderOrder = 4;
    const r = o.r ?? 2, grow = o.grow ?? .12, fade = o.fade ?? .35, op = o.opacity ?? 1;
    m.scale.set(r * 2, r * 2, 1);
    return this.add(m, o.life ?? 2.5, (e, k) => { const g0 = Math.min(1, k / grow); m.scale.set(r * 2 * (.6 + .4 * g0), r * 2 * (.6 + .4 * g0), 1); m.material.opacity = op * (k > 1 - fade ? (1 - k) / fade : 1); o.upd?.(e, k); });
  }
  telegraph(pos, o = {}) {
    if (o.rune) return this.runeRing(pos, o);
    const c = o.color || '#ff6a3a', grp = new THREE.Group(), r = o.r ?? 3;
    const ring = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: ringTex(c), transparent: true, depthWrite: false, fog: false }));
    const fill = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: fillTex(c), transparent: true, depthWrite: false, fog: false, opacity: .6 }));
    for (const m of [ring, fill]) { m.material.userData.own = true; m.rotation.x = -Math.PI / 2; grp.add(m); }
    ring.scale.set(r * 2, r * 2, 1); ring.renderOrder = 5; fill.renderOrder = 4; fill.position.y = -.005;
    grp.position.set(pos.x, (o.y ?? this.ground(pos.x, pos.z, pos.y)) + .06, pos.z);
    return this.add(grp, o.life ?? 1, (e, k) => { const q = Math.max(.02, k); fill.scale.set(r * 2 * q, r * 2 * q, 1); ring.material.opacity = .75 + .25 * Math.sin(e.t * 18); fill.material.opacity = .55 + .35 * k; });
  }
  // her own area marked as the skills before v4 marked it (v4look A4, o.rune on telegraph): one rune ring (one draw, was ring +
  // fill), closing in from .6 of the radius to the radius by the moment of impact and turning slowly, a soft pulse
  runeRing(pos, o = {}) {
    const c = o.color || '#f2a83a', r = o.r ?? 3, m = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: runeRingTex(c), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }));
    m.material.userData.own = true; m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.renderOrder = 5;
    m.position.set(pos.x, (o.y ?? this.ground(pos.x, pos.z, pos.y)) + .06, pos.z);
    const spin = o.spin ?? .5;
    return this.add(m, o.life ?? 1, (e, k) => { const q = .6 + .4 * (1 - (1 - Math.min(1, k * 1.15)) ** 2); m.scale.set(r * 2 * q, r * 2 * q, 1); m.rotation.y = e.t * spin;
      m.material.opacity = Math.min(1, e.t * 8) * (.8 + .2 * Math.sin(e.t * 14)) * (k > .9 ? (1 - k) / .1 : 1); });
  }
  debris(pos, o = {}) {
    const n = fxCount(Math.max(1, Math.round((o.n ?? 6) * .6))), out = [], colors = o.colors || ['#8a7058', '#c8a878', '#5a4a3a'];
    for (let i = 0; i < n; i++) {
      const s = (o.size ?? .16) * (.6 + Math.random() * .8) * (o.slab ? 1.2 : 1) * 1.4, cc = colors[i % colors.length], op = .8;
      const m = softSprite(cc, 0); m.scale.setScalar(s);
      const a = (o.a0 ?? 0) + (o.spread ?? Math.PI * 2) * (i + Math.random() * .7) / n, sp = (o.speed ?? 4) * (.6 + Math.random() * .7);
      const v = V3(Math.sin(a) * sp, (o.up ?? 5) * (.7 + Math.random() * .6), Math.cos(a) * sp);
      const r0 = o.r0 ?? 0; m.position.set(pos.x + Math.sin(a) * r0, pos.y + (o.y0 ?? .2), pos.z + Math.cos(a) * r0); m.renderOrder = 3;
      let bounced = false;
      out.push(this.add(m, (o.life ?? 1.1) * .8 * (.8 + Math.random() * .4), (e, k, dt) => {
        v.y -= (o.gravity ?? 16) * dt; m.position.addScaledVector(v, dt);
        const gy = this.ground(m.position.x, m.position.z, pos.y);
        if (m.position.y < gy + s * .3) { m.position.y = gy + s * .3; if (!bounced) { bounced = true; v.y = Math.abs(v.y) * .3; v.x *= .4; v.z *= .4; } else v.set(0, 0, 0); }
        m.material.opacity = op * Math.min(1, k * 12) * (1 - k * k); m.scale.setScalar(s * (1 - k * .45));
      }));
    }
    return out;
  }
  runes(pos, o = {}) {
    const n = o.n ?? 6, c = o.color || '#ffd24a', out = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: runeTex(RUNE_KEYS[(i * 3 + (o.seed || 0)) % RUNE_KEYS.length], c), transparent: true, depthWrite: false, fog: false }));
      s.material.userData.own = true; s.renderOrder = 21; const sz = o.size ?? .55; s.scale.setScalar(sz);
      const a = i / n * Math.PI * 2 + (o.a0 || 0), r = o.r ?? 1.6, y0 = pos.y + (o.y ?? .4), d = (o.delay ?? 0) * i;
      s.position.set(pos.x + Math.sin(a) * r, y0, pos.z + Math.cos(a) * r); s.visible = d <= 0;
      out.push(this.add(s, (o.life ?? 1) + d, (e, k) => {
        const t = e.t - d; s.visible = t >= 0; if (t < 0) return;
        const q = Math.min(1, t / (o.life ?? 1)), aa = a + q * (o.spin ?? .6);
        s.position.set(pos.x + Math.sin(aa) * r * (o.out ? 1 + q * o.out : 1), y0 + q * (o.rise ?? .8), pos.z + Math.cos(aa) * r * (o.out ? 1 + q * o.out : 1));
        s.material.opacity = (q < .15 ? q / .15 : q > .7 ? (1 - q) / .3 : 1) * (Math.random() < .08 ? .4 : 1);
      }));
    }
    return out;
  }
  trail(getPos, o = {}) {
    const c = o.color || '#ffb050', every = (o.every ?? .025) * 1.5, size = (o.size ?? .16) * 1.4, life = (o.life ?? .35) * .85, mat = softMaterial(shadeHex(c, 1.2), .8);
    let acc = 0; const grp = new THREE.Group(), bits = [];
    grp.userData.soft = true; grp.material = mat; // (the shared material of its dots, freed with the trail)
    return this.add(grp, o.dur ?? 1, (e, k, dt) => {
      const p = getPos(); acc = p ? acc + dt : 0;
      while (p && acc >= every && bits.length < 28 && k < (o.stopAt ?? 1)) { acc -= every; const m = new THREE.Sprite(mat); m.position.set(p.x + (Math.random() - .5) * (o.jitter ?? .06), p.y + (Math.random() - .5) * (o.jitter ?? .06), p.z + (Math.random() - .5) * (o.jitter ?? .06)); m.scale.setScalar(size); grp.add(m); bits.push({ m, t: 0 }); }
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; const q = b.t / life; if (q >= 1) { grp.remove(b.m); bits.splice(i, 1); continue; } b.m.scale.setScalar(size * (1 - q * .75)); b.m.position.y += (o.rise ?? 0) * dt; }
      if (k >= 1 - 1e-6) return false;
    });
  }
  impact(pos, o = {}) {
    const c = o.color || '#ffd24a';
    this.flash({ x: pos.x, y: pos.y + (o.h ?? 1), z: pos.z }, { color: c, r: o.r ?? 1.4, life: o.life ?? .2 });
    if (o.ring !== false) this.shock(pos, { color: c, r0: .2, r1: o.ringR ?? 1.4, life: .3 });
    if (o.chips) this.debris({ x: pos.x, y: pos.y + (o.h ?? 1) * .6, z: pos.z }, { n: o.chips, colors: o.chipColors || [c, shadeHex(c, .6)], size: .1, speed: 3, up: 3, life: .6 });
  }
  afterimage(rig, o = {}) {
    if (!rig?.root) return null;
    const m = new THREE.MeshBasicMaterial({ color: o.color || '#9fe8ff', transparent: true, opacity: o.op ?? .55, depthWrite: false, fog: false }); m.userData.own = true;
    // (Roy 27.10, the dashes stuttered: a clone of the whole rig, ~820 nodes and ~19 ms, several in one dash; now her posed
    // meshes baked into one geometry in her root's space, one mesh and one draw, placed where her root stands)
    const bake = this.g.skillFx?.bakeLocal, c = new THREE.Mesh(bake ? this.g.skillFx.bakeLocal(rig) : new THREE.BufferGeometry(), m);
    c.castShadow = false; c.frustumCulled = false;
    rig.root.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    return this.add(c, o.life ?? .35, (e, k) => { m.opacity = (o.op ?? .55) * (1 - k); if (o.drift) c.position.addScaledVector(o.drift, .016); });
  }
  follow(obj, getPos, life = 1, upd) { return this.add(obj, life, (e, k, dt) => { const p = getPos(); if (p) obj.position.set(p.x, p.y, p.z); return upd ? upd(e, k, dt) : undefined; }); }
  dotPuff(e, st) {
    const c = st.kind === 'poison' ? '#8fe05a' : st.kind === 'burn' ? '#ff8a3a' : st.color || '#d8c8ff', h = (e.T?.height || 1.8) * .7;
    this.g.fx?.spawn?.(V3(e.pos.x, e.pos.y + h, e.pos.z), 3, { colors: [c, shadeHex(c, .6), '#ffffff'], speed: 1.2, gravity: -2, life: .45, size: .1 });
  }
  frost(e, dur) {
    const m = new THREE.Mesh(SMOOTH.on ? shellG() : box(), pxGlow('#bff0ff', .45)); if (SMOOTH.on) pxSmooth(m.material); const h = e.T?.height || 1.8, r = (e.radius || .5) * 2.2; m.scale.set(r, h, r);
    return this.add(m, dur, () => { if (e.dead) return false; m.position.set(e.pos.x, e.pos.y + h / 2, e.pos.z); });
  }
}
const KIT_API = ['add', 'voxelAt', 'core', 'flash', 'shock', 'wall', 'groundMark', 'telegraph', 'runeRing', 'debris', 'runes', 'trail', 'impact', 'afterimage', 'follow', 'dotPuff', 'frost'];
