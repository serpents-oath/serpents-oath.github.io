// v31b (Roy, 27.10): "the coloured squares that fly in the air when you strike must be much, much, much more delicate. They
// are far too square, and should look like what you'd expect a weapon hitting a monster to look like in a game. And it has
// to sit BETWEEN the weapon and the monster, not out in the air." The campaign and BETA ONLINE share it.
//
// What a blow on a monster used to throw (Enemy.damage -> main.js g.impactFx): a 16-texel painted burst sprite a metre
// across (fx.js impact, pxfx.js sparkTexture), a ring, and 11-16 flying cubes (entities.js Particles), all put 0.35 m in
// front of the monster's centre at a fixed height. It replaces that, for every blow on a monster (a swing, a skill, an
// arrow, an ally's), with:
//
// 1. THE CONTACT POINT (contactPoint): on the monster's body, where the line from what struck it (the blade, else the
//    attacker or the shot) to its centre crosses its radius, at the height the weapon met it (the blade's height, kept on
//    its body), so the effect sits between the weapon and the monster. The effect then rides on the monster (a knock-back
//    carries it along), for its tenth of a second.
// 2. FIVE STYLES, one chosen by HITFX_STYLE (the one switch) or ?hitfx=1..5 for previews. All small, short, soft-edged
//    (smooth textures painted once on a canvas, never cubes), drawn over the body at the contact point:
//      1 slash   a thin white-gold streak across the contact point along the swing, gone in ~0.1 s
//      2 sparks  a small bright flash and a few needle-thin sparks stretched along their flight
//      3 star    a soft four-point impact star that pops, and a thin shock ring
//      4 crescent a crescent flash along the swing and a tiny puff tinted by what the body is made of (hitreact.js's
//               hurtProfile body: blood-red for flesh, grey dust for stone, blue-white for metal and crystal...)
//      5 rays    an anime hit spark: tapered rays and a one-frame white flash (THE DEFAULT, Roy 27.10: red and blue in it,
//               denser: RAYS5 / rays5)
//    A big hit (more than hitreact.js BIG_HIT, 30% of its life) or a crit draws a little bigger. The low tier (phones) throws
//    fewer sparks, rays and puff (pxfx.js fxCount) and skips the second layers.
// 3. Everything pooled: a fixed set of sprites (one material each), reused; nothing is made or freed per blow.
import * as THREE from './three.module.min.js';
import { fxCount, fxLow } from './pxfx.js';
import { hurtProfile, BIG_HIT } from './hitreact.js';

// ---------------------------------------------------------------- the switch
export const HITFX_STYLES = { 1: 'slash', 2: 'sparks', 3: 'star', 4: 'crescent', 5: 'rays' };
export const HITFX_STYLE = 5; // Roy (27.10) picked 5, the anime rays, with red and blue in it
// style 5's colour variants (?hitfx5=a|b|c|classic): main rays (with the dark rim under them), the glints between them, the hot core
export const RAYS5 = {
  a: { main: '#ff4a3a', under: '#6a0c18', glint: '#5ab8ff', core: '#ff6a4a' }, // red rays, blue glints
  b: { main: '#ffcf5a', under: '#a0181e', glint: '#5ab8ff', core: '#ff4030' }, // gold rays on a red rim, a red-hot core, blue glints
  c: { main: '#5ab8ff', under: '#16306e', glint: '#ff4a3a', core: '#ff5a40' }, // blue rays, red glints, a red-hot core
  classic: { classic: true }, // the first version (27.10): gold, no red or blue
};
export const RAYS5_DEFAULT = 'b'; // Roy 27.10 07:31 picked 5b: gold rays on a red rim, blue glints
export const hitFxRays = () => { try { const v = new URLSearchParams(location.search).get('hitfx5'); if (RAYS5[v]) return v; } catch { /* no location */ } return RAYS5_DEFAULT; };
export const hitFxStyle = () => { try { const n = +new URLSearchParams(location.search).get('hitfx'); if (HITFX_STYLES[n]) return n; } catch { /* no location */ } return HITFX_STYLE; };

// what a body is made of -> the colour its puff and its spark's tint take (hitreact.js hurtProfile().body)
export const HIT_TINT = {
  meat: { puff: '#9e1f2a', tint: '#ffd2b0' }, scale: { puff: '#9e1f2a', tint: '#ffd2b0' }, feather: { puff: '#e8e0d0', tint: '#fff0d0' },
  chitin: { puff: '#8a7a3a', tint: '#fff0b0' }, bone: { puff: '#e6dcc0', tint: '#fff4d8' }, wood: { puff: '#7a5a38', tint: '#ffe6b0' },
  slime: { puff: '#6cc04a', tint: '#e0ffc0' }, ether: { puff: '#8fe0ff', tint: '#d8f6ff' }, stone: { puff: '#b4aea2', tint: '#fff6e0' },
  metal: { puff: '#cfe4ff', tint: '#d8ecff' }, crystal: { puff: '#bfe6ff', tint: '#d8f2ff' },
};
const tintOf = (e) => { try { return HIT_TINT[e.petT > 0 ? 'stone' : hurtProfile(e.type, e.T || {}).body] || HIT_TINT.meat; } catch { return HIT_TINT.meat; } };

// ---------------------------------------------------------------- the contact point
const _d = new THREE.Vector3(), _o = new THREE.Vector3(), _dir = new THREE.Vector3(), _ray = new THREE.Raycaster(), _hits = [], _meshes = [];
// the first point of its drawn body on a level line from (ox, y, oz) toward its centre, as a distance from the centre (or -1)
function bodyAt(e, ux, uz, y, R0) {
  const root = e.rig?.root; if (!root) return -1;
  _meshes.length = 0;
  root.traverseVisible((o) => { if (o.isMesh && !o.userData.fx && !o.isInstancedMesh) _meshes.push(o); });
  if (!_meshes.length) return -1;
  root.updateMatrixWorld(true);
  _o.set(e.pos.x + ux * R0, y, e.pos.z + uz * R0); _dir.set(-ux, 0, -uz);
  _ray.set(_o, _dir); _ray.near = 0; _ray.far = R0 + .01; _hits.length = 0;
  try { _ray.intersectObjects(_meshes, false, _hits); } catch { return -1; }
  _meshes.length = 0;
  return _hits.length ? R0 - _hits[0].distance : -1;
}
// e: the monster; from: what struck it (a position: the attacker, the shot); wy: the weapon's height (world y) when known.
// Returns out: where the line from `from` to its centre meets its drawn body (a ray against its meshes, kept within its
// radius +-0.3 m and never past `from`), at the height the blow met it: its own hit height, drawn a little toward the
// weapon's. A body the ray misses at that height (a gap between legs): its hit height, then its radius
export function contactPoint(e, from, out = new THREE.Vector3(), wy = null, ray = true) {
  const cx = e.pos.x, cz = e.pos.z, T = e.T || {};
  let dx = (from?.x ?? cx) - cx, dz = (from?.z ?? cz) - cz, d = Math.hypot(dx, dz);
  if (d < 1e-4) { dx = Math.sin(e.facing || 0); dz = Math.cos(e.facing || 0); d = 0; } else { dx /= d; dz /= d; }
  const r = e.radius ?? .5, h = (T.height || 1.8) * (e.elite ? 1.25 : 1), base = e.pos.y + (e.hop || 0), hy = Math.min(T.hy ?? h * .6, h * .85);
  let y = hy;
  if (wy != null && isFinite(wy)) y = Math.min(h * .85, Math.max(h * .2, hy + Math.max(-.3 * h, Math.min(.3 * h, wy - base - hy)) * .4));
  const lo = Math.max(.05, r - .3), hi = r + .3;
  let rr = -1;
  if (ray) { const R0 = hi + 1.5; rr = bodyAt(e, dx, dz, base + y, R0); if (rr < 0 && y !== hy) { rr = bodyAt(e, dx, dz, base + hy, R0); if (rr >= 0) y = hy; } }
  rr = rr < 0 ? r : Math.min(hi, Math.max(lo, rr));
  if (d > 0) rr = Math.min(rr, d * .9); // (struck from inside its reach: short of the striker)
  return out.set(cx + dx * rr, base + y, cz + dz * rr);
}

// ---------------------------------------------------------------- textures (painted once, smooth: soft edges, no texels)
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); paint(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}
const alphaMap = (x, w, h, f) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = Math.max(0, Math.min(1, f((i + .5) / w, (j + .5) / h))), k = (j * w + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = Math.round(a * 255); } x.putImageData(im, 0, 0); };
let TEX = null;
function textures() {
  if (TEX) return TEX;
  TEX = {
    // a soft round glow (flash, puff)
    glow: canvasTex(64, 64, (x, w, h) => alphaMap(x, w, h, (u, v) => { const r = Math.hypot(u - .5, v - .5) * 2; return Math.pow(Math.max(0, 1 - r), 2.2); })),
    // a lens: thick in the middle, needle-pointed at both ends, soft across (a streak, a needle spark)
    streak: canvasTex(128, 32, (x, w, h) => alphaMap(x, w, h, (u, v) => { const along = Math.pow(Math.sin(Math.PI * u), 1.6), half = .5 * along + .02, q = Math.abs(v - .5) / Math.max(.02, half); return q >= 1 ? 0 : Math.pow(1 - q * q, 1.5) * Math.min(1, along * 1.6); })),
    // a ray: its base on the left (the sprite anchored there), tapering to a point on the right
    ray: canvasTex(128, 32, (x, w, h) => alphaMap(x, w, h, (u, v) => { const half = .5 * Math.pow(1 - u, .9) * Math.min(1, u * 8 + .35), q = Math.abs(v - .5) / Math.max(.01, half); return q >= 1 ? 0 : Math.pow(1 - q * q, 1.2); })),
    // a four-point star with a soft heart
    star: canvasTex(64, 64, (x, w, h) => alphaMap(x, w, h, (u, v) => { const X = Math.abs(u - .5) * 2, Y = Math.abs(v - .5) * 2, r = Math.hypot(X, Y); const arm = (a, b) => Math.max(0, 1 - a) * Math.max(0, 1 - b / Math.max(.01, .16 * (1 - a))); return Math.min(1, Math.max(arm(X, Y), arm(Y, X)) + Math.pow(Math.max(0, 1 - r * 2.2), 2)); })),
    // a thin soft ring
    ring: canvasTex(64, 64, (x, w, h) => alphaMap(x, w, h, (u, v) => { const r = Math.hypot(u - .5, v - .5) * 2; return Math.exp(-Math.pow((r - .8) / .1, 2)); })),
    // a crescent: the outer rim of a disc, thickest in the middle of the arc, pointed at its horns (the arc bulges up)
    crescent: canvasTex(128, 64, (x, w, h) => alphaMap(x, w, h, (u, v) => {
      const X = (u - .5) * 2, Y = (1 - v) * 2 - .25, r = Math.hypot(X, Y), a = Math.atan2(X, Y); // a: 0 at the top of the arc
      if (Math.abs(a) > 1.45 || Y < -.2) return 0;
      const along = Math.cos(a / 1.45 * Math.PI / 2), th = .2 * along + .01, q = Math.abs(r - .95 + th * .3) / Math.max(.01, th);
      return q >= 1 ? 0 : Math.pow(1 - q * q, 1.4) * Math.min(1, along * 2);
    })),
  };
  return TEX;
}

// ---------------------------------------------------------------- the effect
const POOL = 128;
const SPARK = ['#fff6dc', '#ffc040', '#ff8a2a']; // a needle spark: white-hot, gold, orange
const EMBER = '#b8501c'; // the warm dark under each bright stroke, so it reads on pale stone and sand as well as on a dark hide // sprites at most on screen at once (a blow uses 2-9); past it the oldest part goes first
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
// the screen angle of a world direction at a point (a sprite's rotation turns it in screen space)
function screenAngle(cam, at, dir) {
  _a.copy(at).project(cam); _b.copy(at).add(dir).project(cam);
  return Math.atan2(_b.y - _a.y, (_b.x - _a.x) * (cam.aspect || 1));
}
const ease = (k) => 1 - (1 - k) * (1 - k);

export class HitFx {
  constructor(g) {
    this.g = g; this.live = []; this.pool = []; this.style = hitFxStyle(); this.rays = hitFxRays(); this.stats = { hits: 0, parts: 0 };
    this.made = 0;
  }
  sprite() {
    let s = this.pool.pop();
    if (!s && this.made < POOL) { this.made++; s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, color: '#ffffff' })); s.renderOrder = 12; s.userData.hitfx = true; s.frustumCulled = false; }
    if (!s) { const old = this.live.shift(); if (!old) return null; s = old.s; } // (the pool is full: the oldest part makes way)
    return s;
  }
  // one part. o: {tex, color, add, at (offset from the anchor), vel, g, life, delay, w:[from,to], h:[from,to], a (peak alpha),
  //   fin (share of life to fade in), pow (its fade's curve), ang (screen angle), velAng (turned along its flight), stretch
  //   (length by speed), minH / minW (at least this many game pixels), anchor ({x,y,z} it rides on; at: offset from where the
  //   anchor was at the blow), cx (the sprite's anchor across: 0 its left end, a ray's base)}
  part(o) {
    const s = this.sprite(); if (!s) return;
    const m = s.material, T = textures();
    m.map = T[o.tex]; m.color.set(o.color || '#ffffff'); m.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending; m.opacity = 0; m.rotation = o.ang || 0;
    s.center.set(o.cx ?? .5, .5); s.renderOrder = o.ro ?? 12; s.visible = true; s.scale.set(1e-4, 1e-4, 1);
    const scene = this.g.scene; if (s.parent !== scene) scene.add(s);
    const P = { s, t: -(o.delay || 0), life: o.life, off: o.at, vel: o.vel ? o.vel.clone() : null, g: o.g || 0, w: o.w, h: o.h, a: o.a ?? 1, fin: o.fin ?? .15,
      ang: o.ang || 0, velAng: !!o.velAng, stretch: o.stretch || 0, anchor: o.anchor, pow: o.pow ?? 1, minH: o.minH || 0, minW: o.minW || 0 };
    this.live.push(P); this.stats.parts++;
  }
  // a blow on monster e from `from`; o: {heavy, crit, amount, wy (the weapon's height), swing (a world direction the blade
  // moved in), style}. Returns the contact point (a fresh vector) or null
  hit(e, from, o = {}) {
    if (!e?.pos) return null;
    const C = contactPoint(e, from, new THREE.Vector3(), o.wy);
    const big = !!(o.heavy || o.crit || (o.amount && e.maxHp && o.amount / e.maxHp > BIG_HIT));
    _d.set((from?.x ?? C.x) - e.pos.x, 0, (from?.z ?? C.z) - e.pos.z); if (_d.lengthSq() < 1e-6) _d.set(Math.sin(e.facing || 0), 0, Math.cos(e.facing || 0)); _d.normalize();
    this.burst(C, _d, { big, tint: tintOf(e), anchor: e.pos, swing: o.swing, style: o.style });
    this.last = C; this.lastE = e; return C;
  }
  // the effect itself at point C, facing out along d (toward the attacker), o: {big, tint, anchor, swing, style}
  burst(C, d = null, o = {}) {
    const st = o.style || this.style, k = o.big ? 1.3 : 1, low = fxLow(), tint = o.tint || HIT_TINT.meat, cam = this.g.R?.camera || this.g.camera;
    const anchor = o.anchor || null, base = anchor ? new THREE.Vector3(anchor.x, anchor.y, anchor.z) : new THREE.Vector3();
    const at = (x = 0, y = 0, z = 0) => new THREE.Vector3(C.x + x - base.x, C.y + y - base.y, C.z + z - base.z);
    const D = d ? d.clone().normalize() : new THREE.Vector3(0, 0, 1);
    // on screen: the line of the blow (toward the attacker), and the cut across it, tilted the way the blade moved
    const hitAng = cam ? screenAngle(cam, C, D) : 0;
    let side = Math.random() < .5 ? 1 : -1;
    if (o.swing && cam) { const sa = screenAngle(cam, C, o.swing); side = Math.sin(sa - hitAng) >= 0 ? 1 : -1; }
    const cutAng = hitAng + side * (Math.PI / 2 - .55); // (a diagonal cut, about 30 degrees off the upright)
    this.stats.hits++;
    const c = { anchor, base };
    if (st === 1) { // slash: a thin streak across the contact point along the cut, a white core inside it, a pin of light
      this.part({ ...c, tex: 'streak', color: EMBER, at: at(), life: .15, w: [.56 * k, 1.25 * k], h: [.2 * k, .05], a: .6, fin: .03, ang: cutAng, pow: 1.3, minH: 3, ro: 11 });
      this.part({ ...c, tex: 'streak', color: '#ffcf5a', at: at(), life: .15, w: [.5 * k, 1.15 * k], h: [.13 * k, .03], a: 1, fin: .03, ang: cutAng, pow: 1.3, minH: 2.2 });
      this.part({ ...c, tex: 'streak', color: '#ffffff', at: at(), life: .12, w: [.4 * k, .95 * k], h: [.06 * k, .015], a: 1, fin: .03, ang: cutAng, pow: 1.3, minH: 1.2, ro: 13 });
      if (!low) this.part({ ...c, tex: 'glow', color: '#fff2c8', add: true, at: at(), life: .09, w: [.45 * k, .2], h: [.45 * k, .2], a: .9, fin: .03 });
    } else if (st === 2) { // sparks: a pinpoint flash, needles flying out toward the attacker's side and away, stretched by speed
      this.part({ ...c, tex: 'glow', color: '#fff3d6', add: true, at: at(), life: .08, w: [.55 * k, .25], h: [.55 * k, .25], a: 1, fin: .03 });
      this.part({ ...c, tex: 'star', color: '#ffffff', at: at(), life: .07, w: [.38 * k, .14], h: [.38 * k, .14], a: 1, fin: .03, ang: Math.random() * 1.57 });
      const n = fxCount(o.big ? 9 : 7);
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(Math.random() - .5, Math.random() * 1.1 - .2, Math.random() - .5).normalize().multiplyScalar(.9).addScaledVector(D, .8).normalize().multiplyScalar((4 + Math.random() * 4) * (o.big ? 1.15 : 1));
        this.part({ ...c, tex: 'streak', color: SPARK[i % 3], at: at(), vel: v, g: 8, life: .14 + Math.random() * .1, w: [.3 * k, .12], h: [.06, .03], a: 1, fin: .03, velAng: true, stretch: .05 * k, pow: 1.4, minH: 2, minW: 5 });
      }
    } else if (st === 3) { // star: a soft four-point star that pops, a warm glow, and a thin ring running out
      const r0 = Math.random() * .5 - .25;
      this.part({ ...c, tex: 'star', color: EMBER, at: at(), life: .16, w: [.45 * k, .95 * k], h: [.45 * k, .95 * k], a: .55, fin: .03, ang: r0, pow: 1.4, ro: 11 });
      this.part({ ...c, tex: 'star', color: '#fffaf0', at: at(), life: .16, w: [.4 * k, .85 * k], h: [.4 * k, .85 * k], a: 1, fin: .03, ang: r0, pow: 1.4, ro: 13 });
      this.part({ ...c, tex: 'glow', color: tint.tint, add: true, at: at(), life: .12, w: [.6 * k, .35], h: [.6 * k, .35], a: .8, fin: .03 });
      if (!low) { this.part({ ...c, tex: 'ring', color: EMBER, at: at(), life: .18, w: [.3 * k, .85 * k], h: [.3 * k, .85 * k], a: .7, fin: .03, pow: 1.2, ro: 11 }); this.part({ ...c, tex: 'ring', color: '#fff0c0', at: at(), life: .18, w: [.28 * k, .8 * k], h: [.28 * k, .8 * k], a: 1, minH: 0, fin: .03, pow: 1.2 }); }
    } else if (st === 4) { // crescent: an arc flash along the cut (its bulge into the body), its white heart, a small puff of what the body is made of
      const ang = cutAng + (Math.sin(hitAng - cutAng) > 0 ? Math.PI : 0); // (the texture's bulge points along +90 degrees of its length)
      this.part({ ...c, tex: 'crescent', color: EMBER, at: at(), life: .16, w: [.66 * k, 1.12 * k], h: [.36 * k, .56 * k], a: .6, fin: .03, ang, pow: 1.3, ro: 11 });
      this.part({ ...c, tex: 'crescent', color: '#ffd77a', at: at(), life: .16, w: [.6 * k, 1.05 * k], h: [.3 * k, .48 * k], a: 1, fin: .03, ang, pow: 1.3 });
      this.part({ ...c, tex: 'crescent', color: '#ffffff', at: at(), life: .12, w: [.5 * k, .9 * k], h: [.18 * k, .28 * k], a: 1, fin: .03, ang, pow: 1.3, ro: 13 });
      const n = fxCount(4);
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(Math.random() - .5, Math.random() * .7, Math.random() - .5).multiplyScalar(1.1).addScaledVector(D, 1);
        this.part({ ...c, tex: 'glow', color: tint.puff, at: at((Math.random() - .5) * .1, (Math.random() - .5) * .1, (Math.random() - .5) * .1), vel: v, g: -.3, life: .28 + Math.random() * .12, delay: .015, w: [.12 * k, .4 * k], h: [.12 * k, .4 * k], a: .85, fin: .12, pow: 1.2 });
      }
    } else this.rays5(c, at, hitAng, k, low, o.rays || this.rays);
    return C;
  }
  // style 5, rays. v31b (Roy 27.10, picked 5: "add a bit of colour, red and blue, so it's more interesting, and a little
  // denser"): a one-frame white flash round a hot core, five short main rays (her colour: RAYS5[v].main, under a dark rim and
  // over a white heart) and between them four thinner, shorter glints in the other colour (RAYS5[v].glint). 'classic' is
  // the first version (gold, 3-4 longer rays), kept for comparison
  rays5(c, at, hitAng, k, low, v) {
    const R = RAYS5[v] || RAYS5[RAYS5_DEFAULT];
    if (R.classic) {
      this.part({ ...c, tex: 'glow', color: '#ffffff', add: true, at: at(), life: .04, w: [.8 * k, .8 * k], h: [.8 * k, .8 * k], a: 1, fin: .03 });
      const n = Math.max(3, fxCount(4)), a0 = hitAng + (Math.random() - .5) * .6;
      for (let i = 0; i < n; i++) {
        const ang = a0 + i * Math.PI * 2 / n + (Math.random() - .5) * .6, len = (.4 + Math.random() * .2) * k;
        this.part({ ...c, tex: 'ray', color: EMBER, cx: 0, at: at(), life: .14, w: [len * .55, len * 1.08], h: [.24 * k, .06], a: .55, fin: .03, ang, pow: 1.3, minH: 3, ro: 11 });
        this.part({ ...c, tex: 'ray', color: '#ffcf5a', cx: 0, at: at(), life: .14, w: [len * .5, len], h: [.16 * k, .04], a: 1, fin: .03, ang, pow: 1.3, minH: 2 });
        if (!low) this.part({ ...c, tex: 'ray', color: '#ffffff', cx: 0, at: at(), life: .11, w: [len * .4, len * .85], h: [.07 * k, .015], a: 1, fin: .03, ang, pow: 1.3, minH: 1, ro: 13 });
      }
      return;
    }
    this.part({ ...c, tex: 'glow', color: '#ffffff', add: true, at: at(), life: .035, w: [.55 * k, .55 * k], h: [.55 * k, .55 * k], a: 1, fin: .03 });
    this.part({ ...c, tex: 'glow', color: R.core, add: true, at: at(), life: .08, w: [.38 * k, .2 * k], h: [.38 * k, .2 * k], a: .95, fin: .03, ro: 12 });
    const n = Math.max(3, fxCount(5)), a0 = hitAng + (Math.random() - .5) * .5, step = Math.PI * 2 / n;
    for (let i = 0; i < n; i++) { // the main rays: short, tight
      const ang = a0 + i * step + (Math.random() - .5) * .35, len = (.28 + Math.random() * .12) * k;
      this.part({ ...c, tex: 'ray', color: R.under, cx: 0, at: at(), life: .13, w: [len * .55, len * 1.08], h: [.2 * k, .05], a: .7, fin: .03, ang, pow: 1.3, minH: 3, ro: 11 });
      this.part({ ...c, tex: 'ray', color: R.main, cx: 0, at: at(), life: .13, w: [len * .5, len], h: [.14 * k, .035], a: 1, fin: .03, ang, pow: 1.3, minH: 2 });
      if (!low) this.part({ ...c, tex: 'ray', color: '#ffffff', cx: 0, at: at(), life: .1, w: [len * .4, len * .8], h: [.06 * k, .012], a: 1, fin: .03, ang, pow: 1.3, minH: 1, ro: 13 });
    }
    const m = low ? 2 : 4;
    for (let i = 0; i < m; i++) { // the glints between them, in the other colour: thinner, shorter, a breath later
      const ang = a0 + (i * n / m + .5) * step + (Math.random() - .5) * .3, len = (.2 + Math.random() * .08) * k;
      this.part({ ...c, tex: 'ray', color: R.glint, cx: 0, at: at(), life: .13, delay: .01, w: [len * .55, len], h: [.12 * k, .03], a: 1, fin: .03, ang, pow: 1.1, minH: 2.5, ro: 12 });
    }
  }
  // a stone, bronze or crystal body's big hit (hitreact.js jolt): a soft puff of its dust where it was struck (the last
  // contact point on it), a few sparks off bronze. cols: the dust's colours
  dust(e, cols, sparks = false) {
    const C = this.last && e === this.lastE ? this.last : contactPoint(e, null);
    const base = new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z), n = fxCount(4);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - .5, Math.random() * .5 + .1, Math.random() - .5).multiplyScalar(1.2);
      this.part({ anchor: e.pos, tex: 'glow', color: cols[i % cols.length], at: new THREE.Vector3(C.x - base.x + (Math.random() - .5) * .15, C.y - base.y + (Math.random() - .5) * .15, C.z - base.z + (Math.random() - .5) * .15), vel: v, g: -.4, life: .4 + Math.random() * .15, w: [.15, .5], h: [.15, .5], a: .6, fin: .15, pow: 1.2, ro: 10 });
    }
    if (sparks) for (let i = 0, m = fxCount(4); i < m; i++) {
      const v = new THREE.Vector3(Math.random() - .5, Math.random() * .9, Math.random() - .5).normalize().multiplyScalar(4 + Math.random() * 3);
      this.part({ anchor: e.pos, tex: 'streak', color: SPARK[i % 3], at: new THREE.Vector3(C.x - base.x, C.y - base.y, C.z - base.z), vel: v, g: 8, life: .16 + Math.random() * .08, w: [.25, .1], h: [.05, .03], a: 1, fin: .03, velAng: true, stretch: .045, pow: 1.4, minH: 2, minW: 5 });
    }
  }
  // Maple-style knockback (entities.js kbFx): a soft scuff of dust at the feet, thrown back along the slide (a = the push's heading). Same
  // soft glow sprites as dust(), no cubes; fxCount thins it on the low tiers
  scuff(e, cols, a) {
    const n = fxCount(5), bx = Math.sin(a + Math.PI), bz = Math.cos(a + Math.PI), r = Math.min(.7, (e.radius || .5) * .8);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(bx * (.5 + Math.random() * .7) + (Math.random() - .5) * .6, .35 + Math.random() * .5, bz * (.5 + Math.random() * .7) + (Math.random() - .5) * .6);
      this.part({ anchor: e.pos, tex: 'glow', color: cols[i % cols.length], at: new THREE.Vector3((Math.random() - .5) * r, .08, (Math.random() - .5) * r), vel: v, g: -.5, life: .35 + Math.random() * .15, w: [.18, .55], h: [.14, .42], a: .55, fin: .12, pow: 1.2 });
    }
  }
  update(dt) {
    const cam = this.g.R?.camera || this.g.camera, tanF = cam ? Math.tan((cam.fov || 30) * Math.PI / 360) : 0, rows = Math.max(90, (globalThis.innerHeight || 720) / 2); // (2 device px a game pixel: render.js LOOK.px)
    for (let i = this.live.length - 1; i >= 0; i--) {
      const P = this.live[i], s = P.s; P.t += dt;
      if (P.t >= P.life) { this.free(P); this.live.splice(i, 1); continue; }
      if (P.t < 0) continue; // (waiting its moment)
      const k = P.t / P.life, e = ease(k), m = s.material;
      if (P.vel) { P.vel.y -= P.g * dt; P.off.addScaledVector(P.vel, dt); }
      s.position.copy(P.off); if (P.anchor) s.position.add(_a.set(P.anchor.x, P.anchor.y, P.anchor.z));
      let w = P.w[0] + (P.w[1] - P.w[0]) * e, h = P.h[0] + (P.h[1] - P.h[0]) * e;
      if (P.velAng && P.vel && cam) { m.rotation = screenAngle(cam, s.position, P.vel); w = Math.max(w, P.vel.length() * P.stretch); }
      if (cam && (P.minH || P.minW)) { const px = 2 * tanF * s.position.distanceTo(cam.position) / rows; h = Math.max(h, (P.minH || 0) * px); w = Math.max(w, (P.minW || 0) * px); } // (never thinner than a game pixel or two: it would flicker out)
      s.scale.set(Math.max(1e-4, w), Math.max(1e-4, h), 1);
      m.opacity = P.a * (k < P.fin ? k / P.fin : Math.pow(1 - (k - P.fin) / (1 - P.fin), P.pow));
    }
  }
  free(P) { const s = P.s; s.visible = false; s.removeFromParent(); this.pool.push(s); }
  clear() { for (const P of this.live) this.free(P); this.live = []; }
  // what tests read: parts on screen, sprites ever made, in the pool
  count() { return { live: this.live.length, made: this.made, pool: this.pool.length }; }
}

// the player's blade at a blow from her (from: her position): its height and the way it was moving (fx.js track keeps the
// last .15 s of its edge on the rig). Anything else (an ally, a shot, a skill's centre away from her): null
const _m = new THREE.Vector3();
export function bladeAt(g, from) {
  const p = g?.player; if (!p?.pos || !from || Math.hypot(from.x - p.pos.x, from.z - p.pos.z) > .05) return null;
  const H = p.rig?._edgeH; if (!H?.length) return { wy: p.pos.y + 1.05, swing: null };
  const a = H[H.length - 1], b = H[Math.max(0, H.length - 3)];
  _m.copy(a.B).add(a.A).multiplyScalar(.5);
  const sw = a !== b ? new THREE.Vector3().subVectors(a.B, b.B) : null;
  return { wy: _m.y, swing: sw && sw.lengthSq() > 1e-6 ? sw : null };
}

export function installHitFx(g) { const H = new HitFx(g); g.hitFx = H; return H; }
