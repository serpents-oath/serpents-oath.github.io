// Bestiary: open-world monsters and ambient critters.
// Every monster rig faces +z with its root at the feet. MONSTERS[id].animate(rig, dt, st) reads
// {moving, speed, windup (>=0 while winding up), attackT (0..1), flinch, stagger, fly}.
// Poses are layered: locomotion/idle base, then a windup (telegraph) pose, then the strike pose.
import * as THREE from './three.module.min.js';
import { mat, box, tcyl, ball, cone, pivot, finish as finish0 } from './models.js';
import { VFOES, vround, vskin, vEyeMat, tailRope, jiggle, tickRopes, hairLocks, autoTail } from './foestyle.js'; // round 33: the new V look for the foes
import { pxRig } from './render.js';
import { TELE_ALPHA } from './projectiles.js'; // round 43: telegraphs at 80% (the windup glint is one)
import { HORDE } from './horde.js'; // round 22 (Roy): 65 more kinds, built from this file's kit (exported at the end)
import { L } from './text.js';
import { PXART, PAL, ramp, paTex, pxMat, paOnce, paTile, paScallops, paFur, paGrit, paStrands, paWood, paMetal, paLeather, rivet, stud, skin, tileMat, pxEye, NEU } from './pxart.js';

// ------------------------------------------------------------------ helpers
const TAU = Math.PI * 2;
const cl = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => 1 - Math.pow(1 - cl(t), 3);
const easeIn = (t) => cl(t) * cl(t);
const sstep = (t) => { t = cl(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (dt, r) => 1 - Math.pow(r, dt);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

// tapered cylinder from point a to point b (radius r1 at a, r2 at b)
function seg(parent, a, b, r1, r2, color, sides = 6, opts) {
  _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = Math.round(_v.length() * 1000) / 1000;
  const m = tcyl(parent, r2, r1, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, sides, opts);
  m.quaternion.setFromUnitVectors(UP, _v.normalize());
  return m;
}
// a box rotated, returned for chaining
function rbox(parent, w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0, opts) { const m = box(parent, w, h, d, color, x, y, z, opts); m.rotation.set(rx, ry, rz); return m; }
const torusCache = new Map();
function ring(parent, R, tube, color, y, sz = .72) {
  const k = R + ',' + tube;
  if (!torusCache.has(k)) torusCache.set(k, new THREE.TorusGeometry(R, tube, 4, 12));
  const m = new THREE.Mesh(torusCache.get(k), mat(color)); m.castShadow = true;
  m.rotation.x = Math.PI / 2; m.position.y = y; m.scale.y = sz; parent.add(m); return m;
}

function rigBase(bodyH = 0) {
  const root = new THREE.Group();
  const body = pivot(root, 0, bodyH, 0);
  const r = {
    root, body, bodyH, dayEyes: [], nightBits: [], night: false, phase: Math.random() * TAU, t: Math.random() * 10,
    gw: 0, gr: 0, wW: 0, aW: 0, lastAt: 1, lastWu: 1, lookY: 0, lookTo: 0, lookT: 1, nt: 0, lift: 0,
  };
  r.setNight = (on) => setNight(r, on);
  return r;
}

// windup progress (0..1) from the countdown the engine passes, attack time 0..1
function phases(r, st) {
  let wu = -1, at = -1;
  if (st.windup != null && st.windup >= 0) {
    if (!r._wu) { r._wu = true; r._wuMax = Math.max(.05, st.windup); }
    r._wuMax = Math.max(r._wuMax, st.windup);
    wu = cl(1 - st.windup / r._wuMax);
  } else r._wu = false;
  if (st.attackT != null && st.attackT >= 0) at = Math.min(1, st.attackT);
  return { wu, at };
}
function weights(r, dt, ph) {
  if (ph.at >= 0) { r.aW = 1; r.lastAt = ph.at; r.wW = 0; } else r.aW = Math.max(0, r.aW - dt * 4);
  if (ph.wu >= 0) { r.wW += (1 - r.wW) * damp(dt, 1e-6); r.lastWu = ph.wu; } else r.wW = Math.max(0, r.wW - dt * 5);
}
// blend pose b into a with weight w (numbers and arrays)
function mix(a, b, w) {
  if (w <= 0) return a;
  for (const k in b) {
    const v = b[k];
    if (Array.isArray(v)) { const av = a[k]; for (let i = 0; i < v.length; i++) av[i] += (v[i] - av[i]) * w; }
    else { const o = a[k] ?? 0; a[k] = o + (v - o) * w; }
  }
  return a;
}
// copy of W with the keys of S blended in by c
function toward(W, S, c) {
  const o = {};
  for (const k in W) o[k] = Array.isArray(W[k]) ? W[k].slice() : W[k];
  return mix(o, S, c);
}
function layer(r, P, ph, windup, attack) {
  if (r.wW > 0) mix(P, windup(r, r.lastWu), sstep(r.wW));
  if (r.aW > 0) mix(P, attack(r, r.lastAt, windup(r, 1, true)), sstep(r.aW));
  return P;
}
// random head glances while idle
function glance(r, dt, range = .7) {
  r.lookT -= dt;
  if (r.lookT < 0) { r.lookT = 1.2 + Math.random() * 2.6; r.lookTo = Math.random() < .35 ? 0 : (Math.random() * 2 - 1) * range; }
  r.lookY += (r.lookTo - r.lookY) * damp(dt, .02);
  return r.lookY;
}

// ------------------------------------------------------------------ night look + telegraph glint
let _radial = null, _star = null;
function canvasTex(draw, n) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
const radialTex = () => _radial ??= canvasTex((g, n) => {
  const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
}, 64);
const starTex = () => {
  if (_star) return _star;
  _star = canvasTex((g, n) => {
    const h = n / 2; g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(h, 0); g.lineTo(h + 3, h - 3); g.lineTo(n, h); g.lineTo(h + 3, h + 3); g.lineTo(h, n); g.lineTo(h - 3, h + 3); g.lineTo(0, h); g.lineTo(h - 3, h - 3); g.closePath(); g.fill();
    g.fillRect(h - 4, h - 4, 8, 8);
  }, 32);
  if (_star) { _star.magFilter = THREE.NearestFilter; _star.minFilter = THREE.NearestFilter; _star.generateMipmaps = false; }
  return _star;
};
const auraMats = new Map();
function auraMat(color) {
  if (!auraMats.has(color)) auraMats.set(color, new THREE.MeshBasicMaterial({ color, map: radialTex(), transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  return auraMats.get(color);
}
let _disc = null;
const discGeo = () => _disc ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
// meshes flagged like outline hulls so neither addOutline nor the hit flash touch them
function fx(m) { m.userData.outline = true; m.userData.fx = true; m.castShadow = false; m.receiveShadow = false; return m; }

// paired eyes: normal by day, a larger glowing block at night
function eyes(r, parent, xs, y, z, w, h, day, glow, rz = 0, kind = 'round', o = {}) {
  if (VFOES && PXART) { w *= o.white ? 1.5 : 1.18; h *= o.white ? 1.55 : 1.22; } // round 33: V-style eyes: bigger, a lid line, the iris lit from below, a catchlight (o.white: a human eye's white)
  for (const x of xs) {
    const e = box(parent, w, h, .02, day, x, y, z, { noShadow: true, material: PXART ? (VFOES ? vEyeMat(day, kind, o) : pxEye(day, kind)) : null }); e.rotation.z = rz * Math.sign(x || 1); r.dayEyes.push(e);
    if (VFOES && o.brow) box(parent, w * 1.0, h * .22, .018, o.brow, x + Math.sign(x || 1) * w * .08, y + h * .9, z + .001, { noShadow: true }).rotation.z = (o.browTilt ?? -.18) * Math.sign(x || 1); // a thin brow
    const g = box(parent, w * 1.4, h * 1.5, .026, glow, x, y, z + .006, { basic: true, noShadow: true }); g.rotation.z = e.rotation.z; g.visible = false; r.nightBits.push(g);
  }
}
function nightKit(r, color, radius, moteParent, moteY, n = 4) {
  const a = fx(new THREE.Mesh(discGeo(), auraMat(color)));
  a.scale.set(radius * 2.8, 1, radius * 2.8); a.position.y = .05; a.visible = false; a.renderOrder = 2;
  r.root.add(a); r.aura = a; r.auraR = radius; r.motes = []; r.moteY = moteY;
  for (let i = 0; i < n; i++) {
    const m = fx(ball(moteParent, .035, color, 0, 0, 0, 0, { basic: true, noShadow: true }));
    m.visible = false; m.userData.seed = i / n; r.motes.push(m);
  }
}
function setNight(r, on) {
  r.night = !!on;
  for (const e of r.dayEyes) e.visible = !on;
  for (const g of r.nightBits) g.visible = !!on;
  if (r.aura) r.aura.visible = !!on;
  for (const m of r.motes || []) m.visible = !!on;
}
function tickNight(r, dt) {
  if (!r.night || !r.aura) return;
  r.nt += dt;
  const s = r.auraR * 2.8 * (1 + .1 * Math.sin(r.nt * 3.1));
  r.aura.scale.set(s, 1, s);
  for (const m of r.motes) {
    const sd = m.userData.seed, u = (r.nt * .4 + sd) % 1, a = sd * TAU + r.nt * 1.3;
    m.position.set(Math.cos(a) * r.auraR * .9, r.moteY * (.15 + u * 1.1), Math.sin(a) * r.auraR * .9);
    m.scale.setScalar(Math.max(.05, 1.4 * Math.sin(u * Math.PI)));
  }
}
function glint(r, parent, x, y, z, size = .75, color = '#fff3b0') {
  const tex = starTex();
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: TELE_ALPHA, depthTest: false, depthWrite: false, fog: false })); // (round 43: the windup warning at 80%)
  sp.position.set(x, y, z); sp.visible = false; sp.renderOrder = 20; sp.userData.size = size;
  parent.add(sp); (r.glints ||= []).push(sp); return sp;
}
// the glint pops at the start of a windup (max warning time) and flickers again just before the strike
function tickGlint(r, ph) {
  if (!r.glints) return;
  for (const s of r.glints) {
    if (ph.wu < 0) { s.visible = false; continue; }
    const a = Math.sin(cl(ph.wu / .55) * Math.PI), b = ph.wu > .82 ? Math.abs(Math.sin(ph.wu * 40)) * .55 : 0;
    const k = Math.max(a, b);
    s.visible = k > .02;
    s.scale.setScalar(s.userData.size * 1.3 * (.25 + k));
    s.material.rotation = ph.wu * 2.4;
  }
}
function tick(r, dt, ph) { tickNight(r, dt); tickGlint(r, ph); tickRopes(r, dt); }
// round 33 (FOES): every foe maker ends in finish(): the new V's rounder shapes (vround), then the physical tail: the tail
// joint and its segments (r.tail, r.tailSeg) become a rope that lags, swings and settles (tickRopes, from tick() above)
const autoRopes = autoTail; // (foestyle.js)
// a biped's chest (a truncated cone, flat on top) gets a rounded top over the shoulders, and the shoulder joints a fuller
// ball: the round, soft shoulders of the new V instead of a drum with a lid
function vBody(r) {
  if (!VFOES || !r.torso || !r.armL || r.noCap) return;
  const chest = r.torso.children.find((m) => m.isMesh && m.geometry.type === 'CylinderGeometry' && m.geometry.parameters.height >= .38 && m.position.y > .2 && m.position.y < .5);
  if (!chest) return;
  const p = chest.geometry.parameters, top = chest.position.y + p.height / 2;
  const cap = ball(r.torso, p.radiusTop, '#000000', chest.position.x, top - p.radiusTop * .12, chest.position.z, 1, { material: chest.material });
  cap.scale.set(chest.scale.x * 1.02, .36, chest.scale.z * 1.02);
  for (const A of [r.armL, r.armR]) { const sh = A.children.find((m) => m.isMesh && m.geometry.type === 'IcosahedronGeometry'); if (sh) sh.scale.multiplyScalar(1.14); }
}
const finish = (r) => { vBody(r); vround(r.root, { skip: (m) => m === r.skull }); vskin(r.root); autoRopes(r); return finish0(r); };

// ------------------------------------------------------------------ pixel-art skins (PXART; ?art=off keeps the flat colours)
// Each maker builds in flat colours as before, then skin() (pxart.js) dresses every part built in a mapped colour with a
// seamless tile painted on ramp(that colour): fur tufts, feathers, scales, chitin, stone, bone... sized to one texel size
// across the rig. Same meshes, rig and colours (hit flash, petrify and night swap materials or add parts, as before).
const sts = (h) => Math.max(2, Math.round(h * .55));
// ramp() with tamer ends for hide and hair: a shade keeps the colour's own chroma (creams and ivories shade to warm greys,
// not orange) and the lights rise at most .14 / .26 over the base (a dark coat gets a sheen, not snow)
const _q = new THREE.Color(), _hs = {};
const rampC = (hex) => paOnce('rC' + hex, () => {
  _q.set(hex).getHSL(_hs); const c0 = _hs.s * (1 - Math.abs(2 * _hs.l - 1)) * 1.2, l0 = _hs.l;
  const Q = ramp(hex, 6).map((q, i) => { _q.set(q).getHSL(_hs); const l = i > 3 ? Math.min(_hs.l, l0 + (i === 4 ? .14 : .26)) : _hs.l, k = 1 - Math.abs(2 * l - 1); return '#' + _q.setHSL(_hs.h, Math.min(_hs.s, k > .01 ? c0 / k : 0), l).getHexString(); });
  return VFOES ? vtones(Q) : Q;
});
// round 33: the new V's palette on every hide and coat: the deep shades lean to a cool violet, the lights to a warm cream
const VCOOL = ['#2a1f45', '#3a2d5c', '#4a3d6c'], VWARM = ['#ffe2b0', '#fff2d2'], _q2 = new THREE.Color();
const vtones = (Q) => Q.map((c, i) => '#' + (i < 3 ? _q.set(c).lerp(_q2.set(VCOOL[i]), [.26, .16, .07][i]) : i > 3 ? _q.set(c).lerp(_q2.set(VWARM[i - 4]), i === 4 ? .08 : .18) : _q.set(c)).getHexString());
const FUR = (hex, cw = 6, ch = 5, L = 3) => paTile(`furC${hex}${cw}.${ch}.${L}`, cw * 4, ch * 4, (c) => paFur(c, rampC(hex), { cw, ch, long: L }));
const SCALE = (hex, w = 6, h = 6) => paTile(`sca${hex}${w}.${h}`, w * 4, Math.max(2, h >> 1) * 4, (c) => { // scales: staggered rows of plates,
  const { R, P, W, H, rnd } = c, Q = rampC(hex), rh = Math.max(2, h >> 1), Pw = (x, y, col) => P(x, ((y % H) + H) % H, col); R(0, 0, W, H, Q[3]); // each edged
  for (let y = 0, row = 0; y < H; y += rh, row++) for (let x = (row & 1) * (w >> 1); x < W + w; x += w) { // below by a shaded U, lit along its top
    for (let i = 1; i < w - 1; i++) Pw(x + i, y + rh - 1, i === w >> 1 ? Q[1] : Q[2]);
    if (rh > 2) { Pw(x, y + rh - 2, Q[2]); Pw(x + w - 1, y + rh - 2, Q[2]); Pw(x + w - 2, y + 1, Q[2]); }
    for (let i = 1; i < w - 2; i++) Pw(x + i, y, Q[4]); if (rnd() < .3) Pw(x + 1, y, Q[5]);
  }
});
const FEATHER = (hex, w = 5, h = 10, neu) => paTile(`fth${hex}${w}.${h}${neu ? 'n' : ''}`, w * 4, sts(h) * 4, (c) => paScallops(c, neu ? NEU : rampC(hex), { w, h, quill: 1, rim: 2 }), neu);
const GRIT = (hex, o, W = 24, H = 24) => paTile(`gritC${hex}${Object.entries(o).join()}`, W, H, (c) => paGrit(c, rampC(hex), o));
const HIDE = (hex) => GRIT(hex, { fleck: 7, pit: .6 });
const SKINT = (hex) => GRIT(hex, { fleck: 1 }, 32, 32); // bare skin: a few faint freckles (no pores: they read as sores on a face)
const BONE = (hex) => GRIT(hex, { fleck: 4, pit: 1.2, crack: .12 }, 32, 32); // old bone: pores and hairline cracks
const STONE = (hex) => GRIT(hex, { fleck: 9, pit: 1.5, crack: .25, bump: .4 }, 32, 32); // weathered marble: grit, chips, cracks
const CHITIN = (hex) => GRIT(hex, { fleck: 1, bump: .7, pit: .35 }, 24, 24); // a glossy shell: mostly smooth, a few domed lumps and pits
const STRANDS = (hex, gap = 3, wave = 1) => paTile(`strC${hex}${gap}.${wave}`, gap * 9, 24, (c) => paStrands(c, rampC(hex), { gap, wave }));
const WOOD = (hex) => paTile('wood' + hex, 16, 32, (c) => paWood(c, ramp(hex, 6)));
const LEATHER = (hex) => paTile('lea' + hex, 24, 12, (c) => paLeather(c, ramp(hex, 6)));
const BRONZE = (hex) => paTile('brz' + hex, 24, 12, (c) => paMetal(c, ramp(hex, 6), { glint: 8 }));
const LEOPARD = paTile('leopard', 24, 24, (c) => { // a leopard skin: tawny with dark rosettes round a warmer heart, offset rows
  const { R, P } = c, Q = ramp('#d29a48', 6), K = '#3a2416'; R(0, 0, 24, 24, Q[3]);
  for (const [x, y] of [[3, 3], [15, 4], [9, 11], [21, 12], [3, 18], [15, 19]]) {
    for (const [i, j] of [[-1, -2], [0, -2], [1, -1], [2, 0], [1, 1], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1]]) P(x + i, (y + j + 24) % 24, K);
    P(x, y, Q[2]); P(x - 1, y, Q[2]); P(x, y - 1, Q[2]); P(x + 3, y - 2, Q[4]);
  }
});
const LEAF = (hex) => paTile('leaf' + hex, 12, 12, (c) => { // ivy or laurel: overlapping pointed leaves, a lit edge, a dark midrib
  const { R, P } = c, Q = rampC(hex); R(0, 0, 12, 12, Q[1]);
  for (const [x, y] of [[0, 0], [6, 3], [0, 6], [6, 9], [3, 3], [9, 6]]) for (let j = 0; j < 5; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) <= (j < 3 ? j : 4 - j) * .9 + .2)
    P(x + 2 + i, (y + j) % 12, i === 0 && j > 0 && j < 4 ? Q[2] : i < 0 ? Q[4] : Q[3]);
});
const NOSE = (hex) => (c) => { const { R, P } = c, Q = rampC(hex); R(0, 0, 8, 8, Q[2]); R(0, 0, 8, 2, Q[3]); P(2, 1, Q[5]); P(3, 1, '#e8e4f0'); P(4, 1, Q[5]); R(1, 5, 2, 2, Q[0]); R(5, 5, 2, 2, Q[0]); R(3, 6, 2, 2, Q[1]); }; // a wet nose: a glint along the top, two nostrils
const bead = (hex) => (c) => { const { R, P } = c, Q = rampC(hex); R(0, 0, 16, 8, Q[2]); R(0, 6, 16, 2, Q[1]); R(10, 1, 4, 3, Q[4]); P(11, 2, '#ffffff'); P(12, 2, '#ffffff'); P(11, 3, '#ffffff'); }; // a glossy eye bead (front at u .75), its glint up left
const WOOL = paTile('woolN', 24, 16, (c) => { // fleece (neutral, tinted per sheep): staggered curls, a lit cap over a cool shaded underside
  const { R, P } = c, Q = NEU; R(0, 0, 24, 16, Q[3]);
  for (let y = 0; y < 16; y += 4) for (let x = (y & 4) ? 3 : 0; x < 24; x += 6) {
    P(x + 1, y, Q[4]); P(x + 2, y, Q[5]); P(x + 3, y, Q[4]); P(x, y + 1, Q[4]); P(x + 4, y + 1, Q[2]);
    for (let i = 0; i < 5; i++) P(x + i, y + 2, Q[2]); P(x + 2, y + 3, Q[1]);
  }
}, true);
// birds' feathers: one neutral feather tile tinted with each colour of the bird (so brown and white hens share it); beak and feet scaly
const PLUME = paTile('plumeN', 24, 16, (c) => { // a small bird's plumage (neutral, tinted per bird): the base colour, each feather's tip a
  const { R, P } = c, Q = NEU; R(0, 0, 24, 16, Q[3]); // shaded U under a lit top, staggered rows (sparse, so a hen stays a brown hen)
  for (let y = 0; y < 16; y += 4) for (let x = (y & 4) ? 3 : 0; x < 24; x += 6) { P(x + 1, y, Q[4]); P(x + 2, y, Q[4]); P(x, y + 1, Q[2]); P(x + 4, y + 1, Q[2]); P(x + 1, y + 2, Q[2]); P(x + 2, y + 2, Q[1]); P(x + 3, y + 2, Q[2]); }
}, true);
const SCUTE = (hex) => paTile('sct' + hex, 8, 12, (c) => { const { R, P } = c, Q = rampC(hex); R(0, 0, 8, 12, Q[3]); for (let y = 0; y < 12; y += 3) { R(0, y, 8, 1, Q[2]); P((y / 3 & 1) * 4 + 1, y + 1, Q[4]); } }); // a bird's leg: thin scute lines
const birdSkin = (c, cols) => skin(c.root, Object.fromEntries(cols.map((h) => [h, /e8b030|f0c030/.test(h) ? GRIT(h, { fleck: 3 }) : /e0a030|e89a7a/.test(h) ? SCUTE(h) : h === '#d42a2a' ? CHITIN(h) : [PLUME, h]])));
const RINGS = (hex, p = 4) => paTile(`rng${hex}${p}`, 12, p * 4, (c) => { // ridges round a horn, tusk or banded leg: a lit lip, a dark groove
  const { R, P, W, H } = c, Q = rampC(hex); R(0, 0, W, H, Q[3]);
  for (let y = 0; y < H; y += p) { R(0, y, W, 1, Q[1]); R(0, y + 1, W, 1, Q[4]); for (let x = 0; x < W; x += 4) P(x + (y / p & 1) * 2, y + 2, Q[2]); }
});
// ------------------------------------------------------------------ quadruped locomotion
const TROT = [0, Math.PI, Math.PI, 0], GALLOP = [0, .5, Math.PI + .15, Math.PI + .65]; // FL FR BL BR
// leg hanging from (x,y,z) of parent; total length reaches the ground (y is the hip height above ground in root space minus parent offset)
function leg(parent, x, y, z, reach, o) {
  const hip = pivot(parent, x, y, z);
  const l1 = o.l1, fh = o.fh ?? .05, l2 = reach - l1 - fh + .01;
  tcyl(hip, o.r1, o.r1 * .78, l1, o.c1, 0, -l1 / 2, 0, o.sides ?? 6);
  const knee = pivot(hip, 0, -l1, 0);
  if (o.joint) ball(knee, o.r2 * 1.1, o.c1, 0, 0, 0, 0, { noShadow: true });
  tcyl(knee, o.r2, o.r2 * .8, l2, o.c2 || o.c1, 0, -l2 / 2, 0, o.sides2 ?? 5);
  const fw = o.fw ?? o.r2 * 2.3, fl = o.fl ?? o.r2 * 3, fz = o.fz ?? .025, fy = -l2 - fh / 2 + .01;
  if (VFOES && !o.flat) { // round 33: a rounded haunch or shoulder over the leg, a domed paw or a hoof drum instead of a slab
    ball(hip, o.r1 * 1.18, o.c1, -Math.sign(x) * o.r1 * .3, -l1 * .2, -o.r1 * .08, 1).scale.set(.72, 1.5, 1.08);
    // (one part per foot, as before, so a crowd costs no more draw calls; toes only on big clawless paws)
    if (o.cleft) tcyl(knee, fw * .4, fw * .52, fh * 1.15, o.cf || o.c2 || o.c1, 0, fy + fh * .02, fz * .6, 10).scale.z = fl / fw * .85;
    else { ball(knee, .5, o.cf || o.c2 || o.c1, 0, fy + fh * .12, fz, 1).scale.set(fw * 1.04, fh * 1.75, fl * 1.08); if (!o.claw && fw >= .14) for (const t of [-1, 0, 1]) ball(knee, fw * .17, o.cf || o.c2 || o.c1, t * fw * .26, fy - fh * .12, fz + fl * .4, 0).scale.set(1, .75, 1.1); }
  } else box(knee, fw, fh, fl, o.cf || o.c2 || o.c1, 0, fy, fz);
  if (PXART && o.claw) for (const s of [-1, 0, 1]) cone(knee, fw * .13, fl * .32, o.claw, s * fw * .3, fy - fh * .2, fz + fl * .5, 3, { noShadow: true }).rotation.x = 2.1; // claws over the toes
  if (PXART && o.cleft) box(knee, fw * .1, fh * 1.02, fl * .55, o.cleft, 0, fy, fz + fl * .24, { noShadow: true }); // a cloven hoof
  return { hip, knee };
}
function quadBase(r, dt, st, o) {
  const moving = !!st.moving, spd = st.speed ?? 1;
  r.t += dt;
  r.gw += ((moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.gr += ((moving && spd >= .75 ? 1 : 0) - r.gr) * damp(dt, .02);
  r.phase += dt * lerp(o.walk, o.run, r.gr) * (moving ? Math.max(.6, Math.min(1.5, spd)) : .5);
  const P = { bY: 0, bX: 0, bZ: 0, nX: 0, hX: 0, hY: 0, jaw: 0, tX: 0, tY: 0, ear: 0, lh: [0, 0, 0, 0], lk: [0, 0, 0, 0] };
  const amp = lerp(o.amp, o.ampRun ?? o.amp * 1.35, r.gr) * r.gw;
  for (let i = 0; i < 4; i++) {
    const q = r.phase + lerp(TROT[i], GALLOP[i], r.gr);
    P.lh[i] = -Math.sin(q) * amp;
    P.lk[i] = Math.max(0, Math.cos(q)) * o.knee * r.gw * (i < 2 ? 1 : .8);
  }
  P.bY = (Math.abs(Math.cos(r.phase)) * (1 - r.gr) * .03 + Math.sin(r.phase) * r.gr * .07) * r.gw;
  P.bX = Math.cos(r.phase) * .07 * r.gr * r.gw;
  const idle = 1 - r.gw;
  P.bY += Math.sin(r.t * 1.8) * .006 * idle;
  P.hX = Math.sin(r.phase * 2) * .04 * r.gw;
  P.hY = glance(r, dt) * idle;
  P.tY = Math.sin(r.t * 2.1) * .3 * idle + Math.sin(r.phase) * .25 * r.gw;
  return P;
}
function applyQuad(r, P) {
  r.body.position.y = r.bodyH + P.bY; r.body.rotation.x = P.bX; r.body.rotation.z = P.bZ;
  r.head.rotation.x = (r.headX0 || 0) + P.hX; r.head.rotation.y = P.hY;
  if (r.neck) r.neck.rotation.x = P.nX;
  if (r.jaw) r.jaw.rotation.x = P.jaw;
  if (r.tail) { r.tail.rotation.x = (r.tailX0 || 0) + P.tX; r.tail.rotation.y = P.tY; }
  if (r.ears) for (const e of r.ears) e.rotation.x = P.ear;
  for (let i = 0; i < 4; i++) { r.legs[i].hip.rotation.x = P.lh[i]; r.legs[i].knee.rotation.x = P.lk[i]; }
}
function hurt(r, P, st) {
  if (st.flinch) { P.bX -= st.flinch * 1.1; P.bY += st.flinch * .3; }
  if (st.stagger) P.bZ += Math.sin(st.stagger * 30) * .14;
}

// ================================================================== WOLF
export function makeWolf() {
  const r = rigBase(.66);
  const { body } = r;
  const C = '#7f838d', D = '#4b4e59', L = '#d2cdbf', N = '#17161b';
  ball(body, .28, C, 0, .04, .2, 1).scale.set(.84, 1, 1.05);
  ball(body, .25, C, 0, 0, -.12, 1).scale.set(.74, .82, 1.15);
  ball(body, .235, C, 0, .03, -.38, 1).scale.set(.86, .95, 1);
  ball(body, .21, D, 0, .16, -.12, 1).scale.set(.84, .48, 1.95); // dark saddle
  ball(body, .245, L, 0, .03, .42, 1).scale.set(.98, 1, .72); // chest ruff
  for (const [x, y, z, rx, rz] of [[0, .27, .3, -.9, 0], [-.12, .22, .32, -.8, .5], [.12, .22, .32, -.8, -.5], [0, .25, .08, -1.1, 0]]) {
    const t = cone(body, .07, .2, D, x, y, z, 4); t.rotation.set(rx, 0, rz);
  }
  ball(body, .16, C, 0, .17, .45, 1);
  const head = pivot(body, 0, .25, .56); r.head = head;
  ball(head, .155, C, 0, .02, .01, 1).scale.set(1, .88, 1.1);
  ball(head, .12, D, 0, .08, -.01, 0).scale.set(1, .6, 1.2);
  box(head, .12, .09, .25, C, 0, -.03, .2);
  box(head, .1, .04, .2, L, 0, -.07, .2);
  box(head, .065, .05, .05, N, 0, -.005, .33, { material: PXART ? pxMat('nose' + N, 8, 8, NOSE(N)) : null });
  for (const s of [-1, 1]) ball(head, .09, L, s * .09, -.05, .02, 0).scale.set(1, .9, 1.25);
  r.ears = [];
  for (const s of [-1, 1]) { const e = pivot(head, s * .075, .11, -.03); const c = cone(e, .05, .16, D, 0, .07, 0, 4); c.rotation.z = -s * .2; r.ears.push(e); }
  const ez = PXART ? .152 : .125; // pixel art: the eyes sit on the skull's surface, where their glint shows
  const sl = PXART ? -1 : 1; // and slant up at the outer corners, fierce, under a scowl
  eyes(r, head, [-.068, .068], .035, ez, .045, .028, '#e3b540', '#ffe65a', -.25 * sl);
  box(head, .05, .018, .02, N, -.068, .058, ez, { noShadow: true }).rotation.z = .35 * sl;
  box(head, .05, .018, .02, N, .068, .058, ez, { noShadow: true }).rotation.z = -.35 * sl;
  for (const s of [-1, 1]) cone(head, .016, .06, '#f4efe2', s * .035, -.1, .3, 3, { noShadow: true }).rotation.x = Math.PI;
  const jaw = pivot(head, 0, -.085, .09); r.jaw = jaw;
  box(jaw, .1, .035, .21, L, 0, -.01, .1);
  box(jaw, .08, .02, .17, '#7a2228', 0, .012, .1, { noShadow: true });
  for (const s of [-1, 1]) cone(jaw, .014, .05, '#f4efe2', s * .033, .03, .17, 3, { noShadow: true });
  r.legs = [
    leg(body, -.13, -.04, .3, .62, { l1: .3, r1: .062, r2: .043, c1: C, c2: L, cf: L, joint: true, claw: '#2a2428' }),
    leg(body, .13, -.04, .3, .62, { l1: .3, r1: .062, r2: .043, c1: C, c2: L, cf: L, joint: true, claw: '#2a2428' }),
    leg(body, -.14, -.02, -.4, .64, { l1: .3, r1: .085, r2: .045, c1: C, c2: L, cf: L, joint: true, claw: '#2a2428' }),
    leg(body, .14, -.02, -.4, .64, { l1: .3, r1: .085, r2: .045, c1: C, c2: L, cf: L, joint: true, claw: '#2a2428' }),
  ];
  const tail = pivot(body, 0, .1, -.56); r.tail = tail; r.tailX0 = -.65;
  ball(tail, .1, C, 0, 0, -.2, 1).scale.set(.9, .9, 2.4);
  ball(tail, .075, D, 0, .01, -.43, 0).scale.set(1, 1, 1.5);
  if (PXART) { // cheek ruffs and the ears' dark insides, then the fur tufts
    for (const s of [-1, 1]) {
      seg(head, [s * .11, -.04, .01], [s * .2, -.11, -.09], .045, .004, L, 4); // a cheek tuft
      cone(r.ears[(s + 1) / 2], .028, .1, '#5a3440', 0, .055, .022, 3, { noShadow: true }).rotation.z = -s * .2;
    }
    skin(r.root, { [C]: FUR(C, 6, 6, 4), [D]: FUR(D, 6, 6, 4), [L]: FUR(L, 5, 5, 3), [N]: HIDE(N) });
  }
  glint(r, head, 0, -.02, .4, .6);
  nightKit(r, '#ffcf3a', .55, body, .5);
  return finish(r);
}
const wolfWind = (r, wu, pure) => {
  const n = pure ? 0 : Math.sin(r.t * 47) * .03 * wu;
  return { bY: -.15, bX: .2, bZ: n, hX: .12, hY: 0, jaw: .5 + n * 3, ear: -.9, tX: .55, tY: 0,
    lh: [-.75, -.75, -.25, -.25], lk: [.95, .95, .95, .95] };
};
const wolfAtk = (r, at, W) => {
  const c1 = ease(at / .3), c2 = ease((at - .45) / .4);
  let P = toward(W, { bY: .3, bX: -.3, hX: -.25, jaw: .75, tX: .8, lh: [-1.35, -1.25, 1.0, 1.05], lk: [.25, .3, .15, .15] }, c1);
  P = toward(P, { bY: 0, bX: .12, hX: .25, jaw: 0, tX: .4, lh: [-.3, -.4, .3, .3], lk: [.2, .2, .4, .4] }, c2);
  return P;
};
export function animateWolf(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = quadBase(r, dt, st, { walk: 8, run: 13, amp: .55, knee: .9 });
  P.tX += -.15 * r.gw; P.ear = Math.sin(r.t * .7) > .95 ? -.4 : 0;
  layer(r, P, ph, wolfWind, wolfAtk); hurt(r, P, st); applyQuad(r, P); tick(r, dt, ph);
}

// ================================================================== BOAR
export function makeBoar() {
  const r = rigBase(.62);
  const { body } = r;
  const C = '#5b3f2e', D = '#33231a', B = '#241812', S = '#b77d6c', T = '#efe5c8', H = '#1d1410';
  ball(body, .44, C, 0, 0, -.08, 1).scale.set(.86, .8, 1.32);
  ball(body, .35, C, 0, .14, .2, 1).scale.set(.95, .9, .95);
  ball(body, .3, D, 0, .2, .02, 1).scale.set(.75, .55, 1.5);
  for (let i = 0; i < 7; i++) { // bristle crest
    const t = cone(body, .08 - i * .004, .34 - i * .025, i % 2 ? B : '#4a362a', 0, .45 - i * .05, .38 - i * .13, 4); t.rotation.x = -.5;
  }
  const head = pivot(body, 0, .02, .56); r.head = head; r.headX0 = .15;
  ball(head, .22, C, 0, 0, .04, 1).scale.set(.9, .95, 1.2);
  ball(head, .17, D, 0, .1, -.02, 0).scale.set(1, .6, 1.2);
  const sn = tcyl(head, .085, .11, .26, C, 0, -.06, .27, 7); sn.rotation.x = Math.PI / 2;
  const disc = tcyl(head, .095, .095, .04, S, 0, -.06, .41, 8); disc.rotation.x = Math.PI / 2;
  box(head, .025, .03, .02, B, -.035, -.06, .43, { noShadow: true }); box(head, .025, .03, .02, B, .035, -.06, .43, { noShadow: true });
  for (const s of [-1, 1]) {
    seg(head, [s * .09, -.1, .3], [s * .16, -.02, .37], .042, .03, T, 5);
    seg(head, [s * .16, -.02, .37], [s * .17, .14, .33], .03, .004, T, 5);
    const e = cone(head, .06, .14, D, s * .14, .17, -.06, 4); e.rotation.set(-.4, 0, -s * .5);
  }
  eyes(r, head, [-.13, .13], .07, PXART ? .212 : .17, .035, .03, PXART ? '#8a3a1c' : '#2a1410', '#ff3a22', PXART ? .3 : 0); // pixel art: on the skull, a mean red-brown slant
  r.legs = [
    leg(body, -.2, -.18, .32, .44, { l1: .2, r1: .085, r2: .055, c1: C, c2: D, cf: H, fh: .07, cleft: '#0c0806' }),
    leg(body, .2, -.18, .32, .44, { l1: .2, r1: .085, r2: .055, c1: C, c2: D, cf: H, fh: .07, cleft: '#0c0806' }),
    leg(body, -.2, -.18, -.4, .44, { l1: .2, r1: .1, r2: .055, c1: C, c2: D, cf: H, fh: .07, cleft: '#0c0806' }),
    leg(body, .2, -.18, -.4, .44, { l1: .2, r1: .1, r2: .055, c1: C, c2: D, cf: H, fh: .07, cleft: '#0c0806' }),
  ];
  const tail = pivot(body, 0, .1, -.62); r.tail = tail; r.tailX0 = -.9;
  seg(tail, [0, 0, 0], [0, 0, -.2], .025, .015, D, 4); ball(tail, .045, B, 0, 0, -.22, 0);
  if (PXART) { // bristly cheek tufts and a heavy brow, then the coarse coat
    for (const s of [-1, 1]) {
      for (const [y, z] of [[.0, .1], [-.08, .06]]) seg(head, [s * .15, y, z], [s * .26, y - .07, z - .1], .045, .004, D, 4);
      box(head, .09, .03, .04, D, s * .12, .11, .2, { noShadow: true }).rotation.z = -s * .35;
    }
    skin(r.root, { [C]: FUR(C, 5, 5, 4), [D]: FUR(D, 5, 5, 4), [B]: STRANDS(B, 2, 0), '#4a362a': STRANDS('#4a362a', 2, 0), [S]: SKINT(S), [T]: RINGS(T, 3), [H]: HIDE(H) });
  }
  glint(r, head, 0, .08, .4, .65);
  nightKit(r, '#ff4a2a', .7, body, .4);
  return finish(r);
}
const boarWind = (r, wu, pure) => {
  const paw = pure ? 0 : Math.sin(r.t * 17), lift = pure ? 0 : Math.max(0, Math.cos(r.t * 17));
  return { bY: -.05, bX: .14, bZ: pure ? 0 : Math.sin(r.t * 17) * .03, hX: .45, hY: 0, jaw: 0, tX: 1.3, tY: pure ? 0 : Math.sin(r.t * 30) * .3,
    lh: [-.25, .25 + paw * .55, .3, .3], lk: [.1, .4 + lift * .6, .2, .2], ear: 0 };
};
const boarAtk = (r, at, W) => {
  const g = r.t * 26, c1 = ease(at / .15), c2 = ease((at - .35) / .2), c3 = ease((at - .7) / .3);
  let P = toward(W, { bX: .2, bY: .04 + Math.abs(Math.sin(g)) * .08, hX: .55, lh: [-Math.sin(g) * .9, -Math.sin(g + .5) * .9, Math.sin(g) * .8, Math.sin(g + .5) * .8], lk: [.5, .5, .4, .4] }, c1);
  P = toward(P, { hX: -.6, bX: -.15 }, c2);
  return toward(P, { hX: .1, bX: 0, bY: 0, lh: [0, 0, 0, 0], lk: [0, 0, 0, 0], tX: .6 }, c3);
};
export function animateBoar(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = quadBase(r, dt, st, { walk: 9, run: 15, amp: .5, knee: .8 });
  P.tY = Math.sin(r.t * 9) * .35;
  layer(r, P, ph, boarWind, boarAtk); hurt(r, P, st); applyQuad(r, P); tick(r, dt, ph);
}

// ================================================================== HARPY
export function makeHarpy() {
  const r = rigBase(0);
  const SK = '#c7a597', F = '#5b3452', F2 = '#a6403a', F3 = '#e8d09c', HR = '#26162c', LEG = '#d89a34', TAL = '#221a1c';
  const hip = pivot(r.body, 0, .95, 0), torso = pivot(hip, 0, 0, 0); Object.assign(r, { hip, torso });
  tcyl(torso, .16, .27, .32, F, 0, -.1, 0, 8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, f = box(torso, .1, .26, .03, i % 2 ? F2 : F, Math.sin(a) * .23, -.25, Math.cos(a) * .23); f.rotation.set(.25 * Math.cos(a), a, 0);
  }
  for (const s of [-1, 0, 1]) rbox(torso, .1, .03, .42, s ? F : F2, s * .09, -.15, -.32, .5, s * .25, 0); // tail feathers
  tcyl(torso, .14, .17, .16, SK, 0, .1, 0, 7);
  tcyl(torso, .2, .15, .3, SK, 0, .3, 0, 8).scale.z = .75;
  ball(torso, .19, F, 0, .3, .015, 1).scale.set(1.08, .62, .82);
  tcyl(torso, .17, .23, .07, F3, 0, .44, -.01, 9);
  tcyl(torso, .055, .065, .1, SK, 0, .52, 0, 6);
  const head = pivot(torso, 0, .57, 0); r.head = head;
  ball(head, .155, SK, 0, .15, 0, 1).scale.set(1, 1.08, 1);
  ball(head, .17, HR, 0, .21, -.04, 1).scale.set(1.06, 1, 1.1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 5 - .5) * 2.4, c = cone(head, .07, .3, HR, Math.sin(a) * .13, .22 + Math.cos(a) * .04, -.1, 4);
    c.rotation.set(-1.9 + Math.abs(a) * .2, 0, -a * .6);
  }
  eyes(r, head, [-.058, .058], .16, .148, .05, .028, '#f2c22e', '#ff3a3a', -.2, 'slit');
  if (VFOES) hairLocks(r, head, { color: HR, color2: '#3a2040', n: 3, k: 4, len: .38, r: .05, at: [0, .2, -.14], spread: .09, tip: F2 }); // round 33: locks that fly as she does
  for (const s of [-1, 1]) box(head, .07, .02, .02, HR, s * .06, .195, .148, { noShadow: true }).rotation.z = s * .4;
  box(head, .03, .05, .03, SK, 0, .12, .158, { noShadow: true });
  r.mouth = box(head, .065, .016, .02, '#5a1420', 0, .075, .146, { noShadow: true });
  r.wings = [];
  for (const s of [-1, 1]) {
    const w = pivot(torso, s * .19, .42, -.05);
    rbox(w, .52, .05, .14, F, s * .26, 0, .02);
    for (let i = 0; i < 3; i++) rbox(w, .15, .03, .3, F2, s * (.1 + i * .15), -.01, -.15);
    for (let i = 0; i < 3; i++) rbox(w, .14, .025, .46, F, s * (.08 + i * .15), -.025, -.3);
    const o = pivot(w, s * .52, 0, 0);
    rbox(o, .3, .045, .14, F, s * .15, 0, .01);
    for (let i = 0; i < 4; i++) {
      const len = .62 - i * .06, a = s * (1.95 - i * .2), px = s * (.08 + i * .07), pz = -.05;
      const dx = Math.sin(a), dz = Math.cos(a);
      rbox(o, .1, .026, len * .62, i % 2 ? F2 : F, px + dx * len * .31, -.01, pz + dz * len * .31, 0, a, 0);
      rbox(o, .095, .024, len * .4, F3, px + dx * len * .8, -.012, pz + dz * len * .8, 0, a, 0);
    }
    if (PXART) cone(o, .022, .08, TAL, s * .03, .03, .08, 3, { noShadow: true }).rotation.x = 1.9; // a hooked claw at the wrist
    r.wings.push({ w, o, s });
  }
  r.legsH = [];
  for (const s of [-1, 1]) {
    const L = pivot(hip, s * .09, -.18, 0);
    ball(L, .1, F, 0, -.06, 0, 1).scale.set(1, 1.45, 1.1);
    const k = pivot(L, 0, -.28, .06);
    seg(k, [0, 0, 0], [0, -.3, -.08], .035, .03, LEG, 5);
    seg(k, [0, -.3, -.08], [0, -.47, -.02], .03, .028, LEG, 5);
    const ft = pivot(k, 0, -.47, 0);
    for (const tx of [-.05, 0, .05]) seg(ft, [0, 0, 0], [tx, -.025, .15], .024, .004, TAL, 4);
    seg(ft, [0, 0, 0], [0, -.02, -.1], .02, .004, TAL, 4);
    r.legsH.push({ L, k, ft });
  }
  if (PXART) skin(r.root, { [F]: FEATHER(F, 5, 9), [F2]: FEATHER(F2, 5, 9), [F3]: FEATHER(F3, 5, 9), [SK]: SKINT(SK), [HR]: STRANDS(HR, 3, 1), [LEG]: SCUTE(LEG), [TAL]: HIDE(TAL) });
  for (const f of r.legsH) glint(r, f.ft, 0, 0, .12, .5);
  nightKit(r, '#ff3a5a', .7, r.body, 1.6);
  return finish(r);
}
const harpyWind = (r, wu, pure) => {
  const fl = pure ? 0 : Math.sin(r.t * 38) * .12 * wu;
  return { lift: r.fw * 2.15 + .75 * r.fw, bX: lerp(.25, -.45, r.fw), wZ: 1.15 + fl, wY: .45, oZ: .55, oY: .25, lL: lerp(.4, -1.15, r.fw), lR: lerp(.4, -1.05, r.fw), kn: lerp(-.8, .2, r.fw), foot: -.6, nX: -.35, mouth: 3.2, tX: -.1 };
};
const harpyAtk = (r, at, W) => {
  const base = r.fw * 2.15, c1 = easeIn(at / .45), c2 = ease((at - .42) / .2), c3 = ease((at - .65) / .35);
  let P = toward(W, { lift: lerp(.55, .35, r.fw), bX: .75, wZ: .25, wY: 1.35, oZ: .1, oY: 1.0, lL: -1.4, lR: -1.35, kn: .1, foot: -.7, nX: .15, mouth: 2.5 }, c1);
  P = toward(P, { lift: lerp(.15, .55, r.fw), bX: -.35, wZ: .95, wY: -.05, oY: 0, lL: -.4, lR: -.55, foot: .45, mouth: 1 }, c2);
  return toward(P, { lift: base, bX: 0, wZ: .3, wY: .2, oZ: .2, lL: .2, lR: .2, kn: .3, foot: .1, nX: 0 }, c3);
};
export function animateHarpy(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  r.t += dt;
  const flyT = st.fly ? (typeof st.fly === 'number' ? cl(st.fly) : 1) : 0;
  r.fw = (r.fw ?? flyT) + (flyT - (r.fw ?? flyT)) * damp(dt, .05);
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase += dt * (r.fw > .3 ? 8.5 : st.moving ? 9 : 1.5);
  const fp = r.phase, f = r.fw, g = 1 - f;
  const hop = Math.abs(Math.sin(fp)) * r.gw * g;
  const P = {
    lift: f * (2.15 + Math.sin(fp - 1) * .13) + hop * .1,
    bX: f * (.12 + r.gw * .25) + g * r.gw * .1,
    wZ: f * (Math.sin(fp) * .75 + .15) + g * (-.45 + Math.sin(r.t * 1.3) * .03),
    wY: f * .05 + g * 1.25, oZ: f * Math.sin(fp - .9) * .5 + g * -.1, oY: f * .1 + g * 1.55,
    lL: f * .55 + g * Math.sin(fp) * .45 * r.gw, lR: f * .5 - g * Math.sin(fp) * .45 * r.gw,
    kn: f * .7, foot: f * .5, nX: g * Math.sin(r.t * 1.1) * .05 - f * .1, mouth: 1, tX: 0,
  };
  layer(r, P, ph, harpyWind, harpyAtk);
  if (st.flinch) { P.bX -= st.flinch * 1.2; P.wZ += st.flinch * 2; }
  r.lift = P.lift;
  r.body.position.y = P.lift; r.body.rotation.x = P.bX; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  r.head.rotation.x = P.nX; r.torso.rotation.x = P.tX;
  for (const { w, o, s } of r.wings) { w.rotation.set(0, s * P.wY, s * P.wZ); o.rotation.set(0, s * P.oY, s * P.oZ); }
  r.legsH[0].L.rotation.x = P.lL; r.legsH[1].L.rotation.x = P.lR;
  for (const l of r.legsH) { l.k.rotation.x = P.kn; l.ft.rotation.x = P.foot; }
  r.mouth.scale.y = .016 * P.mouth;
  tick(r, dt, ph);
}

// ================================================================== BIPED FRAME (humanoid layout, own meshes)
// Same pivot names and proportions as models.js humanoid() (hip .9, arms at shoulder height .56 above the hip),
// so weapons and code written for humanoids find handR/handL/head where they expect them.
function biped(scale = 1) {
  const r = rigBase(0);
  const hip = pivot(r.body, 0, .9, 0);
  const legL = pivot(hip, -.11, -.02, 0), legR = pivot(hip, .11, -.02, 0);
  const kneeL = pivot(legL, 0, -.44, 0), kneeR = pivot(legR, 0, -.44, 0);
  const torso = pivot(hip, 0, 0, 0), head = pivot(torso, 0, .68, 0);
  const armL = pivot(torso, -.29, .56, 0), armR = pivot(torso, .29, .56, 0);
  const elbowL = pivot(armL, 0, -.3, 0), elbowR = pivot(armR, 0, -.3, 0);
  const handL = pivot(elbowL, 0, -.32, .02), handR = pivot(elbowR, 0, -.32, .02);
  r.root.scale.setScalar(scale);
  return Object.assign(r, { hip, legL, legR, kneeL, kneeR, torso, head, armL, armR, elbowL, elbowR, handL, handR, eyes: [], mouth: null, s: { scale }, blink: 2 });
}
function bipedBase(r, dt, st) {
  const moving = !!st.moving, spd = st.speed ?? 1;
  r.t += dt;
  r.gw += ((moving ? 1 : 0) - r.gw) * damp(dt, .003);
  r.phase += dt * (moving ? r.gait * Math.max(.5, Math.min(1.4, spd)) : 1.2);
  const sw = Math.sin(r.phase) * r.gw, A = r.stride, br = Math.sin(r.t * 1.8) * (1 - r.gw), G = r.guard;
  const cR = Math.max(0, Math.cos(r.phase)) * r.gw, cL = Math.max(0, -Math.cos(r.phase)) * r.gw;
  return {
    hipY: .9 + Math.abs(Math.cos(r.phase)) * .045 * r.gw - Math.abs(sw) * .03 + br * .006,
    lL: sw * A - cL * .25, lR: -sw * A - cR * .25, kL: cL * A * 1.6, kR: cR * A * 1.6, lLz: 0, lRz: 0,
    aLx: G.aLx - sw * A * .5 * G.swing + br * .03, aLz: G.aLz, eL: G.eL, aRx: G.aRx + sw * A * .5 * G.swing - br * .03, aRz: G.aRz, eR: G.eR,
    hRx: G.hRx, hLx: G.hLx ?? 0, tX: G.tX + r.gw * .08 + br * .012, tY: -sw * .12, tZ: 0,
    nX: G.nX ?? 0, nY: glance(r, dt, .5) * (1 - r.gw), bX: 0, bZ: 0, jaw: 0,
  };
}
function applyBiped(r, P, st, dt) {
  if (st.flinch) { P.bX -= st.flinch * 1.3; P.nX -= st.flinch; }
  if (st.stagger) P.bZ += Math.sin(st.stagger * 30) * .15;
  r.hip.position.y = P.hipY;
  // round 23 (Roy: "clipping for the clothes ... so the legs don't pass through"): in a robe or ragged tunic (r.robeLim, or
  // a horde kind dressed 'robe'/'rags', whose hem falls to mid-thigh) the thigh may swing only as far as the cloth allows
  // (~.4 rad off the torso's own line, softly, so a stride eases into the limit instead of stopping dead); the full stride
  // walked both thighs straight out through the front and back of the robe
  const RL = r.robeLim ?? (r.o && (r.o.body === 'robe' || r.o.body === 'rags') ? .4 : 0);
  if (RL) { const lim = (v) => P.tX + Math.sign(v - P.tX) * RL * Math.tanh(Math.abs(v - P.tX) / RL); P.lL = lim(P.lL); P.lR = lim(P.lR); }
  r.legL.rotation.set(P.lL, 0, P.lLz); r.legR.rotation.set(P.lR, 0, P.lRz);
  r.kneeL.rotation.x = P.kL; r.kneeR.rotation.x = P.kR;
  r.armL.rotation.set(P.aLx, 0, P.aLz); r.armR.rotation.set(P.aRx, 0, P.aRz);
  r.elbowL.rotation.x = P.eL; r.elbowR.rotation.x = P.eR;
  r.handR.rotation.x = P.hRx; r.handL.rotation.x = P.hLx;
  r.torso.rotation.set(P.tX, P.tY, P.tZ);
  r.head.rotation.set(P.nX, P.nY, 0);
  r.body.rotation.set(P.bX, 0, P.bZ);
  if (r.jaw) r.jaw.rotation.x = P.jaw;
  if (r.cape) r.cape.rotation.x = .15 + r.gw * .35 + Math.sin(r.t * 2.3) * .04;
  // round 23: an apron or a front skirt panel hung from a hinge at the waist (r.aprons) swings out ahead of whichever thigh
  // is further forward (in the torso's own frame, so a forward lean takes it out too): out at once, back slowly
  if (r.aprons) for (const A of r.aprons) {
    const f = Math.max(0, P.tX - P.lL, P.tX - P.lR) * (A.k ?? 1.15);
    A.th = f >= A.th ? f : A.th + (f - A.th) * Math.min(1, dt * 7); A.pv.rotation.x = A.tilt - A.th;
  }
  // blink for faces with eye pivots
  if (r.eyes.length) { r.blink -= dt; const shut = r.blink < .1; for (const e of r.eyes) e.scale.y = shut ? .15 : 1; if (r.blink < 0) r.blink = 2 + Math.random() * 3; }
}
export function animateBiped(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = bipedBase(r, dt, st);
  if (r.idle) r.idle(r, P, dt);
  layer(r, P, ph, r.windupPose, r.attackPose);
  applyBiped(r, P, st, dt);
  tick(r, dt, ph);
}

// ---- weapons held by bipeds (blade along +z of the hand, like models.js sword())
function xiphos(hand) {
  const g = pivot(hand, 0, 0, 0);
  box(g, .045, .045, .18, '#3a2618', 0, 0, .02);
  box(g, .2, .04, .05, '#c99a3c', 0, 0, .12);
  box(g, .075, .022, .34, '#d8d3c6', 0, 0, .31);
  box(g, .095, .022, .2, '#d8d3c6', 0, 0, .52);
  cone(g, .05, .14, '#d8d3c6', 0, 0, .69, 4, { noShadow: true }).rotation.x = Math.PI / 2;
  return g;
}
function club(hand, len, rHead, wood = '#7a5232', dark = '#4e331f', studs = null) {
  const g = pivot(hand, 0, 0, 0);
  const h = tcyl(g, rHead * .38, rHead * .32, len * .38, dark, 0, 0, len * .1, 6); h.rotation.x = Math.PI / 2;
  const b = tcyl(g, rHead, rHead * .45, len * .7, wood, 0, 0, len * .62, 7); b.rotation.x = Math.PI / 2;
  ball(g, rHead * 1.02, wood, 0, 0, len * .95, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, z = len * (.55 + i * .08), rr = rHead * (.75 + i * .05);
    if (studs) { const c = cone(g, rHead * .22, rHead * .7, studs, Math.cos(a) * rr, Math.sin(a) * rr, z, 4); c.rotation.z = a - Math.PI / 2; }
    else ball(g, rHead * .32, dark, Math.cos(a) * rr * .9, Math.sin(a) * rr * .9, z, 0);
  }
  return g;
}

// the Spartoi aspis (pixel art): a bronze face lit upper left with a hammered ring and a ring of rivets, and the red field with
// a ring of bone-white dragon's teeth pointing in at the boss (both on cylinder caps: the square maps onto the disc)
const disc = (c, f) => { for (let j = 0; j < c.H; j++) for (let i = 0; i < c.W; i++) { const x = (i + .5) / c.W * 2 - 1, y = (j + .5) / c.H * 2 - 1; c.P(i, j, f(x, y, Math.hypot(x, y), Math.atan2(y, x))); } };
const aspisFace = (c) => { const Q = ramp('#b4822e', 6); disc(c, (x, y, r, a) => {
  const rv = Math.hypot(r * Math.cos(a) - .88 * Math.cos(Math.round(a / Math.PI * 8) * Math.PI / 8), r * Math.sin(a) - .88 * Math.sin(Math.round(a / Math.PI * 8) * Math.PI / 8));
  return r > .97 ? Q[1] : rv < .045 ? (x + y < -.0 ? Q[5] : Q[4]) : rv < .07 ? Q[1] : Math.abs(r - .74) < .025 ? Q[2] : Math.abs(r - .77) < .02 ? Q[5] : x + y < -.25 ? Q[4] : x + y > .6 ? Q[2] : Q[3]; }); };
const aspisField = (c) => { const Q = ramp('#6c1519', 6), B = ramp('#e6dec8', 6); disc(c, (x, y, r, a) => {
  const saw = ((a / Math.PI / 2 * 10) % 1 + 1) % 1, k = (r - .5) / .38, e = Math.abs(saw - .5) * 2;
  if (r > .5 && r < .88 && e < k) return e > k - .14 || r > .84 ? B[1] : x + y < 0 ? B[4] : B[3];
  return r > .95 ? Q[1] : Math.abs(r - .44) < .035 ? B[2] : x + y < -.3 ? Q[4] : Q[3]; }); };
// ================================================================== SKELETON (Spartoi warrior)
export function makeSkeleton() {
  const r = biped(1);
  const B = '#e6dec8', Bd = '#b8ad90', Z = '#b4822e', Zl = '#e3b457', RED = '#ad262b', REDd = '#6c1519', DK = '#231c20';
  const { torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR } = r;
  box(torso, .26, .09, .13, B, 0, .01, 0);
  for (const s of [-1, 1]) ball(torso, .06, B, s * .11, -.01, 0, 0);
  tcyl(torso, .03, .04, .6, Bd, 0, .32, -.04, 5);
  ball(torso, .15, DK, 0, .38, -.01, 1).scale.set(1.12, 1.25, .78);
  for (let i = 0; i < 4; i++) ring(torso, .17 - Math.abs(i - 1.5) * .018, .021, B, .25 + i * .075);
  box(torso, .045, .27, .03, B, 0, .37, .125);
  box(torso, .52, .045, .05, B, 0, .575, .02);
  for (let i = 0; i < 9; i++) { // leather pteruges
    const a = (i / 9 - .5) * 4.4, st = box(torso, .085, .22, .03, i % 2 ? '#5b3a22' : '#3c2716', Math.sin(a) * .17, -.12, Math.cos(a) * .15);
    st.rotation.set(.2 * Math.cos(a), a, 0);
  }
  box(torso, .32, .05, .2, Z, 0, -.02, 0);
  // cape
  const cape = pivot(torso, 0, .57, -.12); r.cape = cape;
  rbox(cape, .14, .5, .025, RED, -.1, -.25, 0, 0, 0, .05); rbox(cape, .14, .6, .025, REDd, .03, -.3, -.01); rbox(cape, .13, .44, .025, RED, .14, -.22, 0, 0, 0, -.06);
  // skull + jaw
  tcyl(torso, .03, .035, .12, Bd, 0, .63, 0, 5);
  ball(head, .145, B, 0, .16, .01, 1).scale.set(1, 1.05, 1.05);
  for (const s of [-1, 1]) box(head, .055, .045, .02, DK, s * .055, .17, .148, { noShadow: true });
  box(head, .02, .035, .02, DK, 0, .115, .155, { noShadow: true });
  eyes(r, head, [-.055, .055], .17, .156, .022, .022, '#d45a24', '#7dffd8', 0, 'gem'); // embers in the sockets
  const jaw = pivot(head, 0, .075, .03); r.jaw = jaw;
  box(jaw, .14, .045, .11, B, 0, -.02, .05);
  box(jaw, .11, .022, .02, '#fffaf0', 0, .012, .1, { noShadow: true });
  // bronze Corinthian helmet with a tall horsehair crest
  ball(head, .18, Z, 0, .24, -.03, 1).scale.set(1.02, .82, 1.1);
  for (const s of [-1, 1]) box(head, .04, .14, .13, Z, s * .125, .13, .06);
  box(head, .3, .045, .06, Zl, 0, .265, .14);
  box(head, .03, .085, .03, Zl, 0, .215, .165, { noShadow: true });
  box(head, .05, .07, .05, Zl, 0, .405, -.02);
  for (let i = 0; i < 7; i++) {
    const a = -1.25 + i * .43, rr = .2;
    rbox(head, .065, .14 + (i > 4 ? .06 : 0), .11, i % 2 ? REDd : RED, 0, .34 + Math.cos(a) * rr - (i > 4 ? .04 : 0), -.04 + Math.sin(a) * rr * 1.1, a, 0, 0);
  }
  // arms
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) {
    ball(A, .055, B, 0, 0, 0, 0);
    tcyl(A, .032, .027, .3, B, 0, -.15, 0, 5);
    ball(E, .038, B, 0, 0, 0, 0, { noShadow: true });
    tcyl(E, .027, .022, .3, B, 0, -.15, 0, 5);
    tcyl(E, .048, .042, .12, Z, 0, -.21, 0, 6);
    box(E, .06, .08, .05, B, 0, -.32, .01);
  }
  ball(armR, .1, Z, .02, .03, 0, 1).scale.set(1.15, .65, 1.1);
  // legs
  for (const [L, K] of [[legL, kneeL], [legR, kneeR]]) {
    tcyl(L, .036, .03, .44, B, 0, -.22, 0, 5);
    ball(K, .047, B, 0, 0, 0, 0, { noShadow: true });
    tcyl(K, .03, .026, .4, B, 0, -.2, 0, 5);
    tcyl(K, .062, .048, .25, Z, 0, -.2, .01, 7);
    box(K, .08, .05, .17, B, 0, -.415, .04);
  }
  // round bronze aspis on the forearm, sword in hand
  const sh = pivot(elbowL, -.06, -.14, .1); r.shield = sh; sh.rotation.set(.3, 0, 0);
  const d = tcyl(sh, .36, .36, .05, Z, 0, 0, 0, 12); d.rotation.x = Math.PI / 2;
  const rim = tcyl(sh, .38, .38, .035, Zl, 0, 0, -.01, 12); rim.rotation.x = Math.PI / 2;
  const fld = tcyl(sh, .24, .24, .02, REDd, 0, 0, .03, 10); fld.rotation.x = Math.PI / 2;
  ball(sh, .075, Zl, 0, 0, .04, 0);
  for (let i = 0; i < 3; i++) { const t = cone(sh, .035, .13, B, Math.cos(i * 2.1) * .14, Math.sin(i * 2.1) * .14, .045, 4, { noShadow: true }); t.rotation.set(Math.PI / 2, 0, i * 2.1 + Math.PI / 2); }
  if (PXART) { // the aspis painted: a ring of dragon's teeth on the red field, a riveted bronze face; then bone, bronze, leather, horsehair
    d.material = [tileMat(BRONZE(Z), 9, 1), pxMat('spAspis', 64, 64, aspisFace), mat(Z)]; fld.material = [mat(REDd), pxMat('spField', 48, 48, aspisField), mat(REDd)];
    skin(r.root, { [B]: BONE(B), [Bd]: BONE(Bd), [Z]: BRONZE(Z), [Zl]: BRONZE(Zl), [RED]: STRANDS(RED, 2, 1), [REDd]: STRANDS(REDd, 2, 1), '#5b3a22': LEATHER('#5b3a22'), '#3c2716': LEATHER('#3c2716'),
      '#d8d3c6': GRIT('#d8d3c6', { fleck: 4, pit: .5 }), '#c99a3c': BRONZE('#c99a3c'), '#3a2618': LEATHER('#3a2618') }); // the old xiphos: a pitted blade
  }
  r.sword = xiphos(handR);
  glint(r, r.sword, 0, 0, .74, .7);
  nightKit(r, '#55ffd0', .55, r.body, 1.5);
  r.gait = 9.5; r.stride = .55;
  r.guard = { aLx: -.5, aLz: .32, eL: -.9, aRx: -.15, aRz: .12, eR: -.35, hRx: 1.0, tX: .04, swing: .3 };
  r.idle = (r, P) => { P.jaw = Math.max(0, Math.sin(r.t * 3.3)) > .97 ? .35 : Math.sin(r.t * 1.1) * .04 + .04; P.nX += Math.sin(r.t * .9) * .05; };
  r.windupPose = (r, wu, pure) => {
    const n = pure ? 0 : Math.sin(r.t * 52) * .05 * wu;
    return { hipY: .84, lL: -.4, lR: .3, kL: .25, kR: .35, aLx: -1.05, aLz: .55, eL: -1.0, aRx: -2.75 + n, aRz: .38, eR: -.55, hRx: .5,
      tX: -.12, tY: .5, nX: -.12, nY: -.35, jaw: .35 };
  };
  r.attackPose = (r, at, W) => {
    const c = ease((at - .02) / .3), c2 = ease((at - .55) / .45);
    const P = toward(W, { hipY: .78, lL: -.65, lR: .5, kL: .5, kR: .3, aLx: -.65, aRx: -.35, aRz: -.25, eR: -.1, hRx: 1.35, tX: .38, tY: -.45, nX: .15, nY: .3, jaw: .1 }, c);
    return toward(P, { hipY: .86, tX: .15, tY: -.2, aRx: -.4 }, c2 * .5);
  };
  return finish(r);
}

// ================================================================== SATYR
export function makeSatyr() {
  const r = biped(1);
  const SK = '#c98a5a', SKd = '#a86c44', FU = '#5d3f2c', FUd = '#3b281c', HO = '#e6d6aa', HOd = '#6b5a3c', HR = '#2b1a12', HF = '#1c1310';
  const { torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR } = r;
  tcyl(torso, .19, .23, .2, FU, 0, 0, 0, 8);
  tcyl(torso, .22, .29, .2, FU, 0, -.13, 0, 9);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = cone(torso, .06, .16, FUd, Math.sin(a) * .25, -.24, Math.cos(a) * .25, 4); c.rotation.set(Math.PI + .3 * Math.cos(a), 0, -.3 * Math.sin(a)); }
  tcyl(torso, .25, .18, .5, SK, 0, .34, 0, 8).scale.z = .74;
  for (const s of [-1, 1]) ball(torso, .11, SK, s * .1, .44, .1, 0).scale.set(1, .75, .6);
  tcyl(torso, .065, .075, .1, SK, 0, .63, 0, 6);
  // leopard pelt across the chest
  const pelt = pivot(torso, 0, .36, 0); pelt.rotation.z = .75;
  box(pelt, .15, .7, .06, '#d29a48', 0, 0, .15); box(pelt, .15, .7, .06, '#d29a48', 0, 0, -.15);
  for (let i = 0; i < 5; i++) box(pelt, .05, .04, .02, '#3a2416', (i % 2 - .5) * .06, -.26 + i * .13, .185, { noShadow: true });
  tcyl(torso, .215, .225, .06, '#4a7a2c', 0, .1, 0, 9).scale.z = .8;
  for (let i = 0; i < 6; i++) { const a = (i / 6 - .5) * 3; ball(torso, .045, i % 2 ? '#5f9a34' : '#3f6a24', Math.sin(a) * .2, .1, Math.cos(a) * .17, 0, { noShadow: true }); }
  // tail tuft
  cone(torso, .06, .2, FUd, 0, -.04, -.27, 4).rotation.x = -2.1;
  // head
  ball(head, .185, SK, 0, .18, 0, 1).scale.set(1, 1.08, .98);
  ball(head, .19, HR, 0, .27, -.05, 1).scale.set(1.05, .72, 1.05);
  for (let i = 0; i < 5; i++) ball(head, .065, HR, Math.sin(i * 1.3 - 2.6) * .17, .24 + (i % 2) * .05, -.1 + Math.cos(i * 1.3 - 2.6) * .05, 0);
  for (const s of [-1, 1]) {
    seg(head, [s * .08, .33, .06], [s * .14, .48, -.03], .045, .032, HO, 5);
    seg(head, [s * .14, .48, -.03], [s * .2, .53, -.18], .032, .005, HOd, 5);
    const ear = cone(head, .045, .17, SK, s * .2, .2, -.02, 4); ear.rotation.z = -s * 1.25;
    const e = pivot(head, s * .068, .2, .175); r.eyes.push(e);
    box(e, .058, .036, .016, '#f2e6c8', 0, 0, 0, { noShadow: true, material: PXART ? (VFOES ? vEyeMat('#d8a830', 'bar', { white: '#f2e6c8' }) : pxEye('#d8a830', 'bar')) : null }); // pixel art: a goat's barred gold eye
    if (!PXART) box(e, .028, .036, .012, '#3a1c0c', -s * .006, 0, .01, { noShadow: true });
    const g = box(e, .07, .045, .02, '#ffd23a', 0, 0, .016, { basic: true, noShadow: true }); g.visible = false; r.nightBits.push(g);
    box(head, .08, .024, .02, HR, s * .07, .245, .175, { noShadow: true }).rotation.z = s * .3;
  }
  box(head, .04, .06, .05, SKd, 0, .15, .185, { noShadow: true });
  r.mouth = box(head, .08, .018, .02, '#6a2a1c', 0, .09, .178, { noShadow: true });
  cone(head, .065, .2, HR, 0, -.02, .12, 5).rotation.x = Math.PI + .3;
  // arms
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) {
    ball(A, .09, SK, 0, 0, 0, 0);
    tcyl(A, .072, .06, .3, SK, 0, -.15, 0, 6);
    ball(E, .056, SK, 0, 0, 0, 0, { noShadow: true });
    tcyl(E, .06, .05, .28, SK, 0, -.14, 0, 6);
    tcyl(E, .065, .065, .06, '#c99a3c', 0, -.22, 0, 6);
    ball(E, .06, SK, 0, -.31, 0, 0);
  }
  // goat legs: haunch, forward thigh, backward shin, hoof
  for (const [L, K] of [[legL, kneeL], [legR, kneeR]]) {
    ball(L, .15, FU, 0, -.1, -.02, 1).scale.set(1, 1.3, 1.15);
    seg(L, [0, -.05, 0], [0, -.36, .12], .1, .075, FU, 6);
    K.position.set(0, -.36, .12);
    ball(K, .075, FU, 0, 0, 0, 0, { noShadow: true });
    seg(K, [0, 0, 0], [0, -.3, -.19], .065, .045, FU, 6);
    ball(K, .055, FUd, 0, -.3, -.19, 0, { noShadow: true });
    seg(K, [0, -.3, -.19], [0, -.47, -.13], .038, .032, FUd, 5);
    box(K, .1, .07, .13, HF, 0, -.485, -.1);
    if (PXART) box(K, .012, .072, .07, '#0c0806', 0, -.485, -.06, { noShadow: true }); // cloven
  }
  r.club = club(handR, .95, .1);
  if (PXART) skin(r.root, { [SK]: SKINT(SK), [SKd]: SKINT(SKd), [FU]: FUR(FU, 5, 6, 5), [FUd]: FUR(FUd, 5, 6, 5), [HO]: RINGS(HO, 3), [HOd]: RINGS(HOd, 3), [HR]: FUR(HR, 4, 4, 2), [HF]: HIDE(HF),
    '#d29a48': LEOPARD, '#4a7a2c': LEAF('#4a7a2c'), '#5f9a34': LEAF('#5f9a34'), '#3f6a24': LEAF('#3f6a24'), '#7a5232': WOOD('#7a5232'), '#4e331f': WOOD('#4e331f'), '#c99a3c': BRONZE('#c99a3c') });
  glint(r, r.club, 0, 0, .95, .7);
  nightKit(r, '#ffb02e', .55, r.body, 1.4);
  r.gait = 10; r.stride = .6;
  r.guard = { aLx: -.15, aLz: -.18, eL: -.3, aRx: -.3, aRz: .42, eR: -2.1, hRx: .1, tX: .05, swing: .5, nX: 0 };
  r.idle = (r, P) => { const hp = Math.max(0, Math.sin(r.t * 2.2)) * (1 - r.gw); P.hipY += hp * .03; P.kL += hp * .2; P.tZ = Math.sin(r.t * 1.1) * .04 * (1 - r.gw); };
  r.windupPose = (r, wu, pure) => {
    const hop = pure ? 0 : Math.abs(Math.sin(r.t * 13)) * .05 * wu;
    return { hipY: .82 + hop, lL: -.45, lR: .35, kL: .35, kR: .45, aLx: -2.75, aLz: .35, eL: -.7, aRx: -2.75, aRz: -.3, eR: -.75, hRx: -.25, tX: -.32, tY: .12, nX: -.3, nY: 0 };
  };
  r.attackPose = (r, at, W) => {
    const c = ease((at - .03) / .28);
    return toward(W, { hipY: .74, lL: -.7, lR: .55, kL: .6, kR: .4, aLx: -.75, aLz: .35, eL: -.2, aRx: -.75, aRz: -.3, eR: -.2, hRx: .9, tX: .55, tY: 0, nX: .25 }, c);
  };
  return finish(r);
}

// the cyclops' eye (pixel art): an amber iris disc, rays out from the pupil, a dark limbal ring, a white glint; the white bloodshot
const cyIris = (c) => { const Q = ramp('#d8521c', 6); disc(c, (x, y, r, a) => r > .9 ? Q[0] : r > .8 ? Q[1] : Math.abs(((a * 16 / Math.PI) % 2 + 2) % 2 - 1) < .3 && r > .35 ? Q[4] : y > .25 ? Q[2] : Q[3]); };
const EYEWHITE = paTile('cyWhite', 32, 16, (c) => { const { R, P } = c, Q = ramp('#f4ecd8', 6), V = ['#a8242a', '#c84a48']; R(0, 0, 32, 16, Q[3]); R(0, 0, 32, 2, Q[2]); R(0, 13, 32, 3, Q[2]);
  for (const [x0, y0, dx] of [[2, 6, 1], [11, 9, -1], [18, 5, 1], [27, 10, -1]]) { let x = x0, y = y0; for (let k = 0; k < 6; k++) { P(x, y, V[k > 3 ? 1 : 0]); x += dx; y += k % 2 ? 1 : 0; } } });
// ---- the giants' coat (round 20). giants.js grows this rig x8.5 into Brontes and Steropes; makeCyclops({ giant: true }) paints
// them with bigger, busier tiles at 2.6 times the texel density, so a texel stays a few screen pixels across at their size rather
// than a hand's breadth: skin with a fine grain, sunlit patches, veins and coarse hairs, a worn stitched hide kilt, a shaggy pelt and beard,
// furrowed bark on the club; and adds what only shows that big: a studded belt, wrist and shin wraps, a necklace of teeth, chest
// hair and bronze bands on the club. The ordinary cyclops is untouched.
const wP = (c) => (x, y, col) => c.P(x, ((Math.round(y) % c.H) + c.H) % c.H, col); // P wrapping in y too (seamless tiles)
const GSKIN = (hex) => paTile('gSkin' + hex, 64, 64, (c) => {
  const { R, W, H, rnd } = c, P = wP(c), Q = rampC(hex);
  R(0, 0, W, H, Q[3]);
  for (let k = 0; k < 10; k++) { // faint sunlit patches: a sparse dither a shade lighter
    const cx = rnd() * W, cy = rnd() * H, rr = 4 + rnd() * 7;
    for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) { const X = Math.round(cx + x), Y = Math.round(cy + y); if (Math.hypot(x, y) < rr && (X + Y * 2) % 4 === 0) P(X, Y, Q[4]); }
  }
  for (let i = 0; i < W * H / 22; i++) P(rnd() * W | 0, rnd() * H | 0, rnd() < .6 ? Q[2] : Q[4]); // the grain of the skin
  for (let k = 0; k < 26; k++) { const x = rnd() * W | 0, y = rnd() * H | 0; P(x, y, Q[2]); P(x + 1, y + 1, Q[2]); } // coarse hairs
  for (let k = 0; k < 3; k++) { let x = rnd() * W, y = rnd() * H; for (let s = 0; s < 12; s++) { if (s % 3) P(x, y, Q[2]); if (rnd() < .4) x += rnd() < .5 ? 1 : -1; y++; } } // faint veins
});
const GHIDE = (hex) => paTile('gHide' + hex, 48, 32, (c) => {
  const { R, W, H, rnd } = c, P = wP(c), Q = ramp(hex, 6);
  R(0, 0, W, H, Q[3]);
  for (let i = 0; i < W * H / 9; i++) P(rnd() * W | 0, rnd() * H | 0, rnd() < .65 ? Q[2] : Q[4]); // the grain of the hide
  for (let k = 0; k < 4; k++) { // darker worn, greasy patches
    const cx = rnd() * W, cy = rnd() * H, rr = 3 + rnd() * 4;
    for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) { const X = Math.round(cx + x), Y = Math.round(cy + y); if (Math.hypot(x, y) < rr && (X + Y) & 1) P(X, Y, Q[2]); }
  }
  R(0, H - 2, W, 1, Q[1]); R(0, H - 1, W, 1, Q[4]); for (let x = 1; x < W; x += 3) P(x, H - 4, Q[5]); // one seam, stitched
  for (let k = 0; k < 8; k++) { const x = rnd() * W | 0, y = rnd() * (H - 6) | 0, l = 3 + rnd() * 5 | 0; for (let i = 0; i < l; i++) P(x + i, y + (i >> 1), Q[4]); } // scuffs
});
const GFUR = (hex) => paTile('gFur' + hex, 48, 48, (c) => paFur(c, rampC(hex), { cw: 8, ch: 6, long: 6, glint: .3 }));
const GBARK = (hex) => paTile('gBark' + hex, 32, 64, (c) => {
  const { W, H, rnd } = c, P = wP(c), Q = ramp(hex, 6);
  paWood(c, Q);
  for (let k = 0; k < 8; k++) { let x = rnd() * W; const y0 = rnd() * H, l = 10 + rnd() * 30; for (let s = 0; s < l; s++) { P(x, y0 + s, Q[0]); P(x - 1, y0 + s, Q[4]); if (rnd() < .15) x += rnd() < .5 ? 1 : -1; } } // furrows
  for (let k = 0; k < 3; k++) { const x = rnd() * W | 0, y = rnd() * H | 0; for (const [i, j, q] of [[0, 0, 0], [1, 0, 1], [-1, 0, 1], [0, -1, 4], [0, 1, 1], [0, -2, 2], [0, 2, 2], [1, 1, 2], [-1, -1, 4]]) P(x + i, y + j, Q[q]); } // knots
});
// ================================================================== CYCLOPS (elite, ~3.2 tall)
export function makeCyclops(o = {}) {
  const r = biped(1.72), big = !!o.giant;
  const SK = '#b98a66', SKd = '#94684a', HI = '#6a4a32', HId = '#4a3322', BZ = '#c39a3c', BR = '#3a2418', BELT = '#5a3a24', WRAP = '#8a6a44', TOOTH = '#e8dcc0';
  const { torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR } = r;
  tcyl(torso, .24, .3, .3, HI, 0, -.08, 0, 9);
  box(torso, .22, .32, .05, HId, 0, -.22, .2).rotation.x = -.12;
  box(torso, .22, .26, .05, HId, 0, -.2, -.2).rotation.x = .12;
  tcyl(torso, .265, .265, .07, BR, 0, .06, 0, 9);
  ball(torso, .05, BZ, 0, .06, .26, 0);
  ball(torso, .28, SK, 0, .22, .06, 1).scale.set(1.08, 1, .98);
  tcyl(torso, .32, .22, .38, SK, 0, .44, -.02, 8).scale.z = .78;
  for (const s of [-1, 1]) ball(torso, .14, SK, s * .12, .47, .1, 0).scale.set(1, .8, .65);
  ball(torso, .2, '#5a3c26', -.2, .58, -.02, 1).scale.set(1.15, .7, 1.1); // pelt on the shoulder
  rbox(torso, .08, .7, .04, BR, .02, .38, .17, 0, 0, -.62);
  tcyl(torso, .11, .13, .12, SK, 0, .62, 0, 6);
  head.scale.setScalar(1.25); head.position.y = .64;
  ball(head, .2, SK, 0, .17, 0, 1).scale.set(1.05, 1, 1);
  for (const s of [-1, 1]) { ball(head, .06, SK, s * .2, .17, -.01, 0); ball(head, .09, BR, s * .15, .2, -.1, 0).scale.set(.7, 1, 1); }
  // the eye
  const ew = ball(head, .085, '#f4ecd8', 0, .22, .155, 1); ew.scale.set(1.25, 1, .6);
  const iris = PXART ? tcyl(head, .05, .05, .012, '#d8521c', 0, .22, .193, 10, { material: [mat('#d8521c'), pxMat('cyIris', 24, 24, cyIris), mat('#d8521c')] }) : ball(head, .046, '#d8521c', 0, .22, .192, 0);
  if (PXART) { iris.rotation.x = Math.PI / 2; ew.material = tileMat(EYEWHITE, 2, 1); } else iris.scale.z = .5; r.dayEyes.push(iris); // pixel art: a painted iris disc on a bloodshot white
  box(head, .022, .045, .012, '#120c0a', 0, .22, .212, { noShadow: true });
  const gl = ball(head, .06, '#ffb02e', 0, .22, .2, 0, { basic: true, noShadow: true }); gl.scale.z = .5; gl.visible = false; r.nightBits.push(gl);
  r.lid = box(head, .22, .1, .05, SK, 0, .3, .17, { noShadow: true });
  for (const s of [-1, 1]) box(head, .14, .045, .06, BR, s * .065, .3, .18).rotation.z = s * .32;
  cone(head, .04, .15, '#e2d2ae', 0, .38, .09, 5).rotation.x = .35;
  box(head, .08, .07, .06, SKd, 0, .13, .19);
  box(head, .15, .035, .03, '#2a120c', 0, .06, .185, { noShadow: true });
  for (const s of [-1, 1]) cone(head, .015, .05, '#f4ecd8', s * .045, .085, .19, 3, { noShadow: true });
  ball(head, .13, BR, 0, -.02, .09, 1).scale.set(1.15, 1.1, .7);
  for (const s of [-1, 0, 1]) cone(head, .05, .16, BR, s * .07, -.13, .1, 4).rotation.x = Math.PI;
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) {
    ball(A, .13, SK, 0, 0, 0, 1);
    tcyl(A, .105, .088, .3, SK, 0, -.15, 0, 7);
    tcyl(A, .108, .108, .06, BZ, 0, -.2, 0, 7);
    ball(E, .085, SK, 0, 0, 0, 0, { noShadow: true });
    tcyl(E, .092, .08, .28, SK, 0, -.14, 0, 7);
    ball(E, .095, SK, 0, -.31, 0, 1);
  }
  for (const [L, K] of [[legL, kneeL], [legR, kneeR]]) {
    tcyl(L, .14, .1, .44, SK, 0, -.22, 0, 7);
    ball(K, .095, SK, 0, 0, 0, 0, { noShadow: true });
    tcyl(K, .1, .085, .36, SK, 0, -.18, 0, 7);
    box(K, .17, .09, .28, SKd, 0, -.395, .05);
    if (PXART) for (const x of [-.055, 0, .055]) box(K, .04, .03, .03, '#d8c2a0', x, -.37, .19, { noShadow: true }); // thick yellow toenails
  }
  r.club = club(handR, 1.35, .17, '#6c4a2c', '#46301c', '#9a978e');
  if (big) { // the giants' extras (see GSKIN)
    tcyl(torso, .278, .278, .09, BELT, 0, .06, 0, 12);
    for (let i = 0; i < 6; i++) { const a = Math.PI * (.32 + i * .27); ball(torso, .022, BZ, Math.sin(a) * .282, .06, Math.cos(a) * .282, 0, { noShadow: true }); }
    for (const E of [elbowL, elbowR]) tcyl(E, .094, .09, .11, WRAP, 0, -.22, 0, 8);
    for (const K of [kneeL, kneeR]) tcyl(K, .104, .096, .1, WRAP, 0, -.12, 0, 8);
    const cord = new THREE.Mesh(new THREE.TorusGeometry(.19, .009, 4, 20), mat(BR)); cord.position.set(0, .6, .075); cord.rotation.x = .55 - Math.PI / 2; torso.add(cord); // dips onto the chest in front
    for (let i = -2; i <= 2; i++) { const a = i * .38, t = cone(torso, .017, .075, TOOTH, Math.sin(a) * .17, .49 + Math.abs(i) * .02, .245 - Math.abs(i) * .012, 4, { noShadow: true }); t.rotation.set(Math.PI - .3, 0, -a * .4); }
    ball(torso, .1, BR, 0, .44, .2, 0, { noShadow: true }).scale.set(1.25, 1.05, .32); // chest hair
    for (const t of [.33, .5]) { const z = 1.35 * t, rr = .17 * (.45 + .55 * (z - .27 * 1.35) / (.7 * 1.35)) + .01; tcyl(r.club, rr, rr, .05, BZ, 0, 0, z, 10).rotation.x = Math.PI / 2; }
  }
  if (PXART) {
    for (const [x, y, z, l, a] of [[.08, .3, .305, .16, .7], [-.13, .4, .23, .12, -.5]]) rbox(torso, l, .016, .012, '#7a3e30', x, y, z, 0, -x * 2.5, a, { noShadow: true }); // old scars
    if (big) skin(r.root, { [SK]: GSKIN(SK), [SKd]: GSKIN(SKd), [HI]: GHIDE(HI), [HId]: GHIDE(HId), [BELT]: LEATHER(BELT), [WRAP]: RINGS(WRAP, 3), [TOOTH]: BONE(TOOTH), [BZ]: BRONZE(BZ),
      [BR]: GFUR(BR), '#5a3c26': GFUR('#5a3c26'), '#e2d2ae': RINGS('#e2d2ae', 3), '#6c4a2c': GBARK('#6c4a2c'), '#46301c': GBARK('#46301c'), '#9a978e': BRONZE('#9a978e') }, 260);
    else skin(r.root, { [SK]: SKINT(SK), [SKd]: SKINT(SKd), [HI]: LEATHER(HI), [HId]: LEATHER(HId), [BZ]: BRONZE(BZ), [BR]: FUR(BR, 5, 6, 5), '#5a3c26': FUR('#5a3c26', 6, 6, 5),
      '#e2d2ae': RINGS('#e2d2ae', 3), '#6c4a2c': WOOD('#6c4a2c'), '#46301c': WOOD('#46301c'), '#9a978e': BRONZE('#9a978e') });
  }
  glint(r, r.club, 0, 0, 1.3, .65);
  nightKit(r, '#ff8a2a', 1.0, r.body, 1.6, 5);
  r.gait = 6.5; r.stride = .45;
  r.guard = { aLx: -.1, aLz: -.25, eL: -.25, aRx: -.3, aRz: .4, eR: -2.05, hRx: .05, tX: .14, swing: .4, nX: .1 };
  r.idle = (r, P) => {
    const b = (r.t % 4.3) < .14; r.lid.scale.y = b ? .2 : .03; r.lid.position.y = b ? .24 : .3;
    P.tX += Math.sin(r.t * 1.4) * .02;
  };
  r.windupPose = (r, wu, pure) => {
    const n = pure ? 0 : Math.sin(r.t * 40) * .04 * wu;
    return { hipY: .82, lL: -.3, lR: .25, kL: .3, kR: .3, lLz: -.14, lRz: .14, aLx: -2.95 + n, aLz: .38, eL: -.55, aRx: -2.95 - n, aRz: -.38, eR: -.55, hRx: -.45, tX: -.38, tY: 0, nX: -.35, nY: 0 };
  };
  r.attackPose = (r, at, W) => {
    const c = ease((at - .06) / .3), c2 = ease((at - .7) / .3);
    const P = toward(W, { hipY: .6, lL: -.85, lR: .2, kL: 1.15, kR: .9, lLz: -.2, lRz: .2, aLx: -.85, aRx: -.85, eL: -.1, eR: -.1, hRx: 1.25, tX: .75, nX: .05 }, c);
    return toward(P, { hipY: .7, tX: .55 }, c2);
  };
  return finish(r);
}

// ================================================================== DAMALIS (round 19: the giants' quest boss, giants.js)
// Half heifer, half woman, all temper: a Holstein head with curling horns and a gold nose ring, braids, a cowbell on a
// leather collar, a butcher's apron, a kilt, hooves, a switch of a tail, and a cleaver the size of a door. ~3.7 m in play.
// rig.mode (set by its class each frame): 'charge' head down horns first, 'stomp' a hoof raised and slammed down.
const HOLSTEIN = paTile('holstein', 32, 32, (c) => { // white hide, black map-shaped patches with ragged edges, a short hair grain
  const { R, P, rnd } = c, Wq = rampC('#ece6da'), Bq = rampC('#2a2624'), Pw = (x, y, col) => P(((x % 32) + 32) % 32, ((y % 32) + 32) % 32, col);
  R(0, 0, 32, 32, Wq[3]);
  for (let i = 0; i < 46; i++) Pw(rnd() * 32 | 0, rnd() * 32 | 0, Wq[rnd() < .6 ? 2 : 4]);
  const blob = (cx, cy, rx, ry) => {
    for (let y = -ry - 2; y <= ry + 2; y++) for (let x = -rx - 2; x <= rx + 2; x++) {
      const n = Math.sin((x + cx) * 1.3 + y * .7) * .22 + Math.cos((y + cy) * 1.7 - x * .5) * .2;
      const q = (x / rx) ** 2 + (y / ry) ** 2;
      if (q < 1 + n) Pw(cx + x, cy + y, q > .7 + n ? Bq[2] : (x * 3 + y * 5) % 7 ? Bq[3] : Bq[4]);
    }
  };
  blob(8, 8, 6, 4); blob(23, 21, 6, 5); blob(27, 4, 3, 2); blob(6, 25, 4, 3); blob(17, 13, 2, 2);
});
export function makeHeifer() {
  const r = biped(1.55);
  const HW = '#ece6da', HB = '#2a2624', MZ = '#e8a6a0', MZd = '#c47e78', HO = '#e8dcc0', HOd = '#6b5a3c', HR = '#3a2a20',
    AP = '#8a6a4a', KL = '#5a3a2a', BZ = '#c39a3c', ST = '#4a2e1c', HF = '#1c1310', IR = '#a8adb4', WD = '#5a3a22', BL = '#7a1c1c';
  const { torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR } = r;
  // hips, kilt, a broad hide chest
  tcyl(torso, .24, .27, .22, KL, 0, -.08, 0, 9).scale.z = .82;
  tcyl(torso, .27, .36, .26, KL, 0, -.3, 0, 10).scale.z = .82;
  for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * TAU; box(torso, .025, .25, .012, ST, Math.sin(a) * .315, -.3, Math.cos(a) * .26, { noShadow: true }).rotation.y = a; } // stitched seams
  tcyl(torso, .26, .26, .06, ST, 0, .04, 0, 9).scale.z = .84;
  box(torso, .1, .08, .03, BZ, 0, .04, .225);
  tcyl(torso, .34, .26, .5, HW, 0, .32, -.01, 9).scale.z = .78;
  ball(torso, .3, HW, 0, .22, .02, 1).scale.set(1.05, 1, .82);
  for (const s of [-1, 1]) ball(torso, .13, HW, s * .12, .42, .13, 0).scale.set(1, .85, .7);
  ball(torso, .24, HW, 0, .6, -.08, 1).scale.set(1.45, .7, 1.05); // the hump of shoulder a draught animal has
  // a butcher's apron: bib and skirt, ties over the shoulders, old stains
  box(torso, .36, .52, .035, AP, 0, .28, .255).rotation.x = -.06;
  // round 23 (Roy: clothes must not let the legs pass through): the apron's skirt hangs from a hinge at the waist and
  // swings out with her leading thigh (r.aprons, applyBiped); it was fixed to her and every stride walked a knee through it
  const apv = pivot(torso, 0, .01, .3); apv.rotation.x = -.04; r.aprons = [{ pv: apv, tilt: -.04, th: 0 }];
  box(apv, .46, .5, .035, AP, 0, -.25, 0);
  for (const s of [-1, 1]) box(torso, .045, .03, .5, ST, s * .17, .55, .02).rotation.x = -.15;
  for (const [x, y, w, h] of [[.08, .34, .1, .07], [-.1, .12, .07, .1], [.12, -.18, .12, .08], [-.06, -.35, .08, .06]]) box(y < 0 ? apv : torso, w, h, .01, BL, x, y < 0 ? y - .01 : y, y < 0 ? .03 : .28, { noShadow: true });
  // collar and bell
  ring(torso, .17, .035, ST, .64, .9);
  const bell = pivot(torso, 0, .6, .19); r.bell = bell;
  tcyl(bell, .045, .085, .13, BZ, 0, -.08, 0, 8);
  ball(bell, .03, HB, 0, -.15, 0, 0, { noShadow: true });
  box(bell, .03, .04, .03, BZ, 0, .0, 0, { noShadow: true });
  tcyl(torso, .14, .17, .14, HW, 0, .66, -.02, 8);
  // tail: a switch with a dark tuft
  const tail = pivot(torso, 0, -.14, -.25); r.tail = tail; tail.rotation.x = .35;
  tcyl(tail, .025, .035, .55, HW, 0, -.27, 0, 5);
  ball(tail, .07, HR, 0, -.58, 0, 1).scale.set(.8, 1.5, .8);
  // head: a heifer's, set on a woman's neck
  head.scale.setScalar(1.18); head.position.y = .66;
  ball(head, .17, HW, 0, .2, -.02, 1).scale.set(1, 1.02, 1.12);
  const mz = tcyl(head, .1, .13, .24, MZ, 0, .1, .15, 8); mz.rotation.x = Math.PI / 2 + .3; mz.scale.x = 1.08;
  box(head, .21, .12, .08, MZd, 0, .03, .27).rotation.x = .3;
  for (const s of [-1, 1]) box(head, .045, .035, .02, '#3a1414', s * .05, .045, .315, { noShadow: true }).rotation.x = .3;
  const nr = new THREE.Mesh(new THREE.TorusGeometry(.05, .013, 4, 10), mat('#e2b23c')); nr.position.set(0, -.015, .3); nr.rotation.x = .3; nr.castShadow = true; head.add(nr);
  box(head, .15, .02, .02, '#4a1a1a', 0, -.02, .245, { noShadow: true }).rotation.x = .3;
  ball(head, .1, HB, -.07, .25, .11, 0).scale.set(1.1, .9, .6); // a black patch over one eye
  eyes(r, head, [-.1, .1], .23, .14, .055, .036, '#ff4a2a', '#ff6a3a', .4, 'round');
  for (const s of [-1, 1]) {
    box(head, .11, .035, .04, HB, s * .1, .29, .145, { noShadow: true }).rotation.z = s * .5; // the brows, knitted in a temper
    const ear = cone(head, .075, .22, HB, s * .25, .22, -.04, 4); ear.rotation.z = s * 1.95; ear.scale.z = .45;
    const ein = cone(head, .045, .14, MZ, s * .255, .215, -.02, 4); ein.rotation.z = s * 1.95; ein.scale.z = .3;
    let p = pivot(head, s * .14, .33, -.02); p.rotation.set(.15, 0, -s * 1.15);
    for (let i = 0; i < 4; i++) { tcyl(p, .052 - i * .012, .066 - i * .012, .13, i > 2 ? HOd : HO, 0, .06, 0, 6); p = pivot(p, 0, .12, 0); p.rotation.set(.2, 0, s * (.45 + i * .12)); }
    seg(head, [s * .13, .25, -.1], [s * .19, -.08, -.1], .05, .035, HR, 5); // braids
    ball(head, .04, BZ, s * .19, -.1, -.1, 0, { noShadow: true });
  }
  ball(head, .09, HR, 0, .36, .05, 1).scale.set(1.25, .7, 1);
  for (const s of [-1, 0, 1]) cone(head, .04, .12, HR, s * .05, .32, .12, 4).rotation.x = 2.2;
  // arms: a strong woman's, hide to the wrist, leather bracers, dark knuckles
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) {
    ball(A, .14, HW, 0, 0, 0, 1);
    tcyl(A, .108, .09, .3, HW, 0, -.15, 0, 7);
    ball(E, .088, HW, 0, 0, 0, 0, { noShadow: true });
    tcyl(E, .095, .08, .28, HW, 0, -.14, 0, 7);
    tcyl(E, .1, .1, .12, ST, 0, -.2, 0, 7);
    ball(E, .088, HB, 0, -.31, 0, 1);
  }
  // legs, ending in hooves
  for (const [L, K] of [[legL, kneeL], [legR, kneeR]]) {
    tcyl(L, .15, .11, .44, HW, 0, -.22, 0, 7);
    ball(K, .1, HW, 0, 0, 0, 0, { noShadow: true });
    tcyl(K, .105, .075, .34, HW, 0, -.17, 0, 7);
    ball(K, .085, HR, 0, -.3, -.03, 0, { noShadow: true });
    box(K, .17, .1, .22, HF, 0, -.4, .04);
    if (PXART) box(K, .014, .102, .12, '#0c0806', 0, -.4, .1, { noShadow: true }); // cloven
  }
  // the cleaver: a slab of iron on a short haft, the edge bright, a hole to hang it by
  const cv = r.cleaver = pivot(handR, 0, 0, 0);
  box(cv, .06, .06, .34, WD, 0, 0, .08);
  ball(cv, .045, BZ, 0, 0, -.1, 0, { noShadow: true });
  box(cv, .035, .4, .62, IR, 0, -.12, .52);
  box(cv, .038, .045, .62, '#e8ecf0', 0, -.31, .52, { noShadow: true });
  box(cv, .04, .07, .07, '#151214', 0, .02, .74, { noShadow: true });
  box(cv, .037, .4, .025, '#6a7078', 0, -.12, .22, { noShadow: true });
  if (PXART) skin(r.root, { [HW]: HOLSTEIN, [HB]: FUR(HB, 4, 4, 2), [MZ]: SKINT(MZ), [MZd]: SKINT(MZd), [HO]: RINGS(HO, 3), [HOd]: RINGS(HOd, 3), [HR]: FUR(HR, 4, 5, 4),
    [AP]: LEATHER(AP), [KL]: LEATHER(KL), [ST]: LEATHER(ST), [BZ]: BRONZE(BZ), [HF]: HIDE(HF), [IR]: BRONZE(IR), [WD]: WOOD(WD) });
  glint(r, r.cleaver, 0, -.12, .8, .8, '#ffb0a0');
  nightKit(r, '#ff5a3a', 1.1, r.body, 1.8, 5);
  r.gait = 6.2; r.stride = .48;
  r.guard = { aLx: -.15, aLz: -.3, eL: -.4, aRx: -.35, aRz: .35, eR: -1.6, hRx: .2, tX: .16, swing: .45, nX: .12 };
  r.idle = (r, P, dt) => {
    P.tX += Math.sin(r.t * 1.6) * .025; // heavy breathing
    r.tail.rotation.z = Math.sin(r.t * 2.3) * .35 * (1 - r.gw * .5); r.tail.rotation.x = .35 + r.gw * .4;
    r.bell.rotation.x = Math.sin(r.phase * 2) * .35 * r.gw + Math.sin(r.t * 3) * .05;
    if (r.mode === 'charge') { P.tX += .55; P.nX += .45; P.aLx += .5; P.aRx += .35; P.eR += .6; } // horns first
    if (r.rage) P.nY += Math.sin(r.t * 17) * .05;
  };
  r.windupPose = (r, wu, pure) => {
    const n = pure ? 0 : Math.sin(r.t * 40) * .04 * wu;
    if (r.mode === 'charge') return { hipY: .78, lL: -.5, lR: .45, kL: .55, kR: .3, aLx: .45, aLz: -.3, eL: -.6, aRx: .4, aRz: .3, eR: -1.3, hRx: .2, tX: .75 + n, tY: 0, nX: .5, nY: 0 }; // pawing, head down
    if (r.mode === 'stomp') return { hipY: .86, lL: .1, lR: -1.35 - n * 3, kL: .15, kR: 1.5, lLz: -.08, lRz: .1, aLx: -1.6, aLz: -.9, eL: -.3, aRx: -1.4, aRz: .9, eR: -.6, hRx: 0, tX: -.25, tY: .1, nX: -.3, nY: 0 };
    return { hipY: .82, lL: -.3, lR: .25, kL: .3, kR: .3, lLz: -.14, lRz: .14, aLx: -2.6 + n, aLz: .3, eL: -.7, aRx: -3 - n, aRz: -.3, eR: -.5, hRx: -.5, tX: -.38, tY: .2, nX: -.35, nY: 0 };
  };
  r.attackPose = (r, at, W) => {
    const c = ease((at - .06) / .3), c2 = ease((at - .7) / .3);
    if (r.mode === 'stomp') return toward(toward(W, { hipY: .62, lR: -.15, kR: .25, lL: .25, kL: .55, aLx: -.6, aRx: -.6, tX: .45, nX: .2 }, ease(at / .2)), { hipY: .78, tX: .25 }, c2);
    const P = toward(W, { hipY: .62, lL: -.8, lR: .25, kL: 1.05, kR: .85, lLz: -.2, lRz: .2, aLx: -.6, aRx: -.95, eL: -.4, eR: -.1, hRx: 1.35, tX: .7, tY: -.25, nX: .1 }, c);
    return toward(P, { hipY: .72, tX: .5 }, c2);
  };
  return finish(r);
}

// ================================================================== STONE SOLDIER (gorgon-cursed hoplite, extra)
export function makeStoneSoldier() {
  const r = biped(1.06);
  const S = '#9a958b', Sd = '#77726a', Sl = '#b9b4a8', MO = '#5d7d3a', CR = '#3e3a36';
  const { torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR } = r;
  tcyl(torso, .2, .23, .2, Sd, 0, 0, 0, 8);
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = box(torso, .085, .26, .03, i % 2 ? S : Sd, Math.sin(a) * .24, -.18, Math.cos(a) * .24); b.rotation.set(.15 * Math.cos(a), a, 0); }
  tcyl(torso, .27, .2, .5, S, 0, .34, 0, 8).scale.z = .76;
  box(torso, .3, .2, .05, Sl, 0, .42, .15);
  for (const [x, y, z, h, rz] of [[.06, .4, .18, .2, .5], [-.1, .28, .17, .16, -.4], [.12, .2, .16, .12, .9]]) rbox(torso, .016, h, .015, CR, x, y, z, 0, 0, rz, { noShadow: true });
  ball(torso, .1, MO, -.16, .52, .06, 0).scale.set(1, .5, 1);
  tcyl(torso, .06, .07, .1, S, 0, .63, 0, 6);
  ball(head, .19, S, 0, .18, 0, 1).scale.set(1, 1.08, .98);
  ball(head, .2, Sd, 0, .25, -.02, 1).scale.set(1.02, .8, 1.08);
  for (const s of [-1, 1]) box(head, .04, .14, .12, Sd, s * .14, .14, .07);
  eyes(r, head, [-.055, .055], .19, .18, .045, .03, PXART ? '#4a4640' : '#2e2a26', '#9dff7a', 0, 'bead');
  rbox(head, .02, .12, .015, CR, .06, .1, .19, 0, 0, .3, { noShadow: true });
  for (let i = 0; i < 6; i++) { const a = -1.2 + i * .48; rbox(head, .06, .12, .1, i % 2 ? Sd : Sl, 0, .32 + Math.cos(a) * .2, -.03 + Math.sin(a) * .22, a, 0, 0); }
  ball(head, .07, MO, .1, .36, -.08, 0).scale.set(1, .5, 1);
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) {
    ball(A, .1, Sl, 0, 0, 0, 0);
    tcyl(A, .07, .06, .3, S, 0, -.15, 0, 6);
    ball(E, .055, S, 0, 0, 0, 0, { noShadow: true });
    tcyl(E, .062, .052, .28, Sd, 0, -.14, 0, 6);
    ball(E, .058, S, 0, -.31, 0, 0);
  }
  for (const [L, K] of [[legL, kneeL], [legR, kneeR]]) {
    tcyl(L, .095, .075, .44, S, 0, -.22, 0, 6);
    ball(K, .07, S, 0, 0, 0, 0, { noShadow: true });
    tcyl(K, .08, .066, .36, Sd, 0, -.18, 0, 6);
    box(K, .13, .08, .24, Sd, 0, -.4, .04);
  }
  const sh = pivot(elbowL, -.06, -.14, .1); sh.rotation.set(.3, 0, 0);
  const d = tcyl(sh, .38, .38, .06, S, 0, 0, 0, 12); d.rotation.x = Math.PI / 2;
  const rm = tcyl(sh, .4, .4, .04, Sd, 0, 0, -.01, 12); rm.rotation.x = Math.PI / 2;
  ball(sh, .12, Sl, 0, 0, .04, 0).scale.z = .5;
  ball(sh, .09, MO, .18, -.15, .03, 0).scale.z = .4;
  rbox(sh, .02, .3, .015, CR, -.1, .05, .04, 0, 0, .4, { noShadow: true });
  const sp = pivot(handR, 0, 0, 0); r.spear = sp;
  const shaft = tcyl(sp, .03, .03, 2.3, Sd, 0, 0, .55, 5); shaft.rotation.x = Math.PI / 2;
  const tip = cone(sp, .07, .32, Sl, 0, 0, 1.85, 4); tip.rotation.x = Math.PI / 2;
  if (PXART) skin(r.root, { [S]: STONE(S), [Sd]: STONE(Sd), [Sl]: STONE(Sl), [MO]: FUR(MO, 4, 4, 2) }); // weathered marble, mossy (Talos' tint colours it bronze)
  glint(r, sp, 0, 0, 1.95, .7);
  nightKit(r, '#8dff6a', .55, r.body, 1.5);
  r.gait = 7; r.stride = .4;
  r.guard = { aLx: -.5, aLz: .3, eL: -.9, aRx: -.3, aRz: .1, eR: -.9, hRx: -.25, tX: 0, swing: .15 };
  // stiff, grinding motion: quantise the walk cycle a little
  r.idle = (r, P) => { P.lL = Math.round(P.lL * 6) / 6; P.lR = Math.round(P.lR * 6) / 6; P.nY = Math.round(P.nY * 4) / 4; };
  r.windupPose = (r, wu, pure) => {
    const n = pure ? 0 : (Math.sin(r.t * 60) > 0 ? .02 : -.02) * wu;
    return { hipY: .84, lL: -.45, lR: .38, kL: .35, kR: .3, aLx: -1.15, aLz: .5, eL: -.9, aRx: .65 + n, aRz: .3, eR: -1.1, hRx: .45, tX: -.05, tY: .55, nX: 0, nY: -.4 };
  };
  r.attackPose = (r, at, W) => {
    const c = ease((at - .04) / .26);
    return toward(W, { hipY: .78, lL: -.75, lR: .55, kL: .55, kR: .2, aRx: -1.35, aRz: .05, eR: -.15, hRx: 1.5, tX: .25, tY: -.35, nY: .3 }, c);
  };
  return finish(r);
}

// ================================================================== CRAB
function claw(parent, s, k, C, D) {
  const g = pivot(parent, 0, 0, 0);
  ball(g, .15 * k, C, 0, 0, .1 * k, 1).scale.set(.85, .75, 1.35);
  seg(g, [s * -.01 * k, -.04 * k, .2 * k], [s * -.03 * k, -.06 * k, .46 * k], .065 * k, .01 * k, D, 5);
  const f = pivot(g, 0, .05 * k, .18 * k);
  seg(f, [0, 0, 0], [0, .02 * k, .28 * k], .055 * k, .01 * k, D, 5);
  if (PXART) for (let i = 0; i < 3; i++) cone(g, .013 * k, .045 * k, '#f2dcc0', s * -.015 * k, .005 * k - i * .006 * k, (.25 + i * .065) * k, 3, { noShadow: true }); // a serrated jaw
  return { g, f };
}
function arthroLegs(r, body, n, zs, y, up, out, down, C, D, fwd) {
  r.legsA = [];
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const hip = pivot(body, s * up[0], y, zs[i]);
    hip.rotation.y = -s * fwd[i];
    seg(hip, [0, 0, 0], [s * out[0], out[1], 0], up[1], up[1] * .8, C, 5);
    const knee = pivot(hip, s * out[0], out[1], 0);
    ball(knee, up[1] * .9, C, 0, 0, 0, 0, { noShadow: true });
    seg(knee, [0, 0, 0], [s * down[0], down[1], 0], up[1] * .8, .01, D, 5);
    r.legsA.push({ hip, knee, s, i, yaw0: -s * fwd[i] });
  }
}
function arthroWalk(r, dt, st, rate, lift = .28, swing = .32) {
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .002);
  r.phase += dt * (st.moving ? rate * Math.max(.6, st.speed ?? 1) : 0);
  for (const L of r.legsA) {
    const q = r.phase + ((L.i + (L.s > 0 ? 1 : 0)) % 2) * Math.PI;
    L.hip.rotation.y = L.yaw0 + Math.sin(q) * swing * r.gw;
    L.hip.rotation.z = L.s * Math.max(0, Math.cos(q)) * lift * r.gw;
  }
}
export function makeCrab() {
  const r = rigBase(.5);
  const { body } = r;
  const C = '#cc472b', D = '#8c2a1a', L = '#ee8e5a', BE = '#eecb9c', T = '#2a1614';
  ball(body, .5, C, 0, .08, 0, 1).scale.set(1.38, .42, 1);
  ball(body, .36, D, 0, .16, -.06, 1).scale.set(1.3, .36, .95);
  for (const [x, z] of [[-.25, .1], [.22, .05], [0, -.15], [-.1, .25], [.3, -.2]]) ball(body, .06, L, x, .27, z, 0, { noShadow: true }).scale.y = .4;
  ball(body, .42, BE, 0, -.05, 0, 1).scale.set(1.25, .35, .9);
  for (let i = 0; i < 5; i++) { const a = (i - 2) * .38, c = cone(body, .045, .14, D, Math.sin(a) * .66, .08, Math.cos(a) * .48, 4); c.rotation.set(Math.PI / 2 * Math.cos(a), 0, -a); }
  for (const s of [-1, 1]) for (const z of [-.15, .15]) { const c = cone(body, .05, .18, D, s * .68, .08, z, 4); c.rotation.z = -s * Math.PI / 2; }
  box(body, .18, .07, .05, '#7a2a1a', 0, -.02, .48);
  r.stalks = [];
  for (const s of [-1, 1]) {
    const p = pivot(body, s * .13, .18, .38); r.stalks.push(p);
    tcyl(p, .022, .028, .2, C, 0, .1, 0, 5);
    ball(p, .05, T, 0, .22, 0, 0, PXART ? { material: pxMat('bead' + T, 16, 8, bead(T)) } : undefined);
    const g = ball(p, .07, '#ffe36a', 0, .22, .02, 0, { basic: true, noShadow: true }); g.visible = false; r.nightBits.push(g);
  }
  arthroLegs(r, body, 3, [.12, -.1, -.3], 0, [.5, .055], [.38, .28], [.24, -.78], C, D, [.35, 0, -.4]);
  r.claws = [];
  for (const s of [-1, 1]) {
    const k = s > 0 ? 1.3 : 1;
    const arm = pivot(body, s * .42, .02, .36);
    seg(arm, [0, 0, 0], [s * .22, .08, .26], .07, .06, C, 6);
    const el = pivot(arm, s * .22, .08, .26);
    ball(el, .07, C, 0, 0, 0, 0, { noShadow: true });
    seg(el, [0, 0, 0], [s * .06, .04, .26], .075, .07, C, 6);
    const cp = pivot(el, s * .06, .04, .26);
    const c = claw(cp, s, k, C, D);
    r.claws.push({ arm, el, cp, f: c.f, s });
    if (s > 0) glint(r, cp, 0, .05, .5, .6);
  }
  if (PXART) skin(r.root, { [C]: CHITIN(C), [D]: CHITIN(D), [L]: CHITIN(L), [BE]: GRIT(BE, { fleck: 4, pit: .8 }) });
  nightKit(r, '#ffd85a', .8, body, .5);
  return finish(r);
}
const crabWind = (r, wu, pure) => {
  const n = pure ? 0 : Math.sin(r.t * 45) * .06 * wu;
  return { bY: .14, bX: -.12, arm: -1.05 + n, armY: .55, el: -.5, cp: -.3, fing: -1.0, stalk: -.25 };
};
const crabAtk = (r, at, W) => {
  const c = ease((at - .03) / .3), c2 = ease((at - .6) / .4);
  const P = toward(W, { bY: -.06, bX: .12, arm: .22, armY: -.12, el: .1, cp: .25, fing: .05, stalk: .2 }, c);
  return toward(P, { bY: 0, bX: 0, arm: 0, armY: .1, el: 0, cp: 0 }, c2);
};
export function animateCrab(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  r.t += dt; arthroWalk(r, dt, st, 13);
  const idle = 1 - r.gw;
  const P = {
    bY: Math.abs(Math.sin(r.phase)) * .03 * r.gw + Math.sin(r.t * 1.7) * .008, bX: 0,
    arm: -.15 + Math.sin(r.t * 1.3) * .05, armY: .1, el: 0, cp: 0,
    fing: -(Math.max(0, Math.sin(r.t * 2.4)) * .45) * idle - .1, stalk: Math.sin(r.t * .8) * .15,
  };
  layer(r, P, ph, crabWind, crabAtk);
  if (st.flinch) { P.bX -= st.flinch * .8; P.bY += st.flinch * .2; }
  r.body.position.y = r.bodyH + P.bY; r.body.rotation.set(P.bX, 0, st.stagger ? Math.sin(st.stagger * 30) * .12 : 0);
  for (const c of r.claws) {
    c.arm.rotation.set(P.arm, c.s * P.armY, 0); c.el.rotation.x = P.el; c.cp.rotation.x = P.cp; c.f.rotation.x = P.fing;
  }
  r.stalks[0].rotation.x = r.stalks[1].rotation.x = P.stalk;
  tick(r, dt, ph);
}

// ================================================================== SCORPION
export function makeScorpion() {
  const r = rigBase(.42);
  const { body } = r;
  const C = '#3b2c25', C2 = '#523e31', AM = '#d78c2c', D = '#1c1412';
  ball(body, .3, C2, 0, 0, .25, 1).scale.set(1.08, .42, 1.12);
  box(body, .3, .05, .12, C, 0, .1, .38);
  eyes(r, body, [-.05, .05], .13, .42, .04, .03, '#c42a1a', '#ff3a1e', 0, 'gem');
  for (let i = 0; i < 4; i++) {
    const s = ball(body, .27 - i * .015, i % 2 ? C : C2, 0, .02 + i * .015, -.02 - i * .17, 1); s.scale.set(1.12, .42, .62);
    box(body, .42 - i * .03, .025, .04, AM, 0, .13 + i * .015, -.09 - i * .17, { noShadow: true });
  }
  r.tail = [];
  let p = pivot(body, 0, .08, -.66);
  for (let i = 0; i < 5; i++) {
    r.tail.push(p);
    ball(p, .13 - i * .01, i % 2 ? C : C2, 0, .13, 0, 1).scale.set(1, 1.35, 1);
    ball(p, .08 - i * .006, AM, 0, .24, 0, 0, { noShadow: true });
    p = pivot(p, 0, .26, 0);
  }
  r.telson = p;
  ball(p, .13, AM, 0, .1, 0, 1).scale.set(1, 1.4, 1.15);
  seg(p, [0, .2, 0], [0, .4, .15], .055, .004, D, 5);
  const g = ball(p, .04, '#ff6a1e', 0, .4, .15, 0, { basic: true, noShadow: true }); g.visible = false; r.nightBits.push(g);
  glint(r, p, 0, .38, .14, .7);
  r.claws = [];
  for (const s of [-1, 1]) {
    const arm = pivot(body, s * .2, -.02, .45);
    seg(arm, [0, 0, 0], [s * .2, .03, .22], .055, .05, C, 5);
    const el = pivot(arm, s * .2, .03, .22);
    ball(el, .055, AM, 0, 0, 0, 0, { noShadow: true });
    seg(el, [0, 0, 0], [s * .04, .02, .22], .06, .055, C2, 5);
    const cp = pivot(el, s * .04, .02, .22);
    const c = claw(cp, s, .85, C2, D);
    r.claws.push({ arm, el, cp, f: c.f, s });
  }
  arthroLegs(r, body, 4, [.3, .16, .02, -.12], -.02, [.2, .045], [.3, .24], [.22, -.64], C, D, [.55, .2, -.15, -.5]);
  if (PXART) skin(r.root, { [C]: CHITIN(C), [C2]: CHITIN(C2), [AM]: CHITIN(AM), [D]: HIDE(D) });
  nightKit(r, '#ff5a1e', .8, body, .6);
  return finish(r);
}
const scorpWind = (r, wu, pure) => {
  const n = pure ? 0 : Math.sin(r.t * 50) * .05 * wu;
  return { bY: .06, bX: .08, t0: -.25, tc: .62, tel: .9 + n * 2, arm: -.4, armY: .5, fing: -.9, cp: -.3 };
};
const scorpAtk = (r, at, W) => {
  const c = ease((at - .02) / .25), c2 = ease((at - .6) / .4);
  const P = toward(W, { bY: -.02, bX: .2, t0: .55, tc: .28, tel: .7, arm: -.1, armY: .2, fing: -.3, cp: 0 }, c);
  return toward(P, { bY: 0, bX: 0, t0: -.45, tc: .52, tel: .55 }, c2);
};
export function animateScorpion(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  r.t += dt; arthroWalk(r, dt, st, 14, .25, .28);
  const idle = 1 - r.gw;
  const P = {
    bY: Math.abs(Math.sin(r.phase * 2)) * .015 * r.gw + Math.sin(r.t * 1.6) * .006, bX: 0,
    t0: -.55 + Math.sin(r.t * 1.2) * .06 * idle, tc: .5 + Math.sin(r.t * 1.7) * .04, tel: .5,
    arm: -.15 + Math.sin(r.t * 1.4) * .05, armY: .15, fing: -Math.max(0, Math.sin(r.t * 2)) * .4 * idle - .1, cp: 0,
  };
  layer(r, P, ph, scorpWind, scorpAtk);
  if (st.flinch) { P.bX -= st.flinch * .7; P.t0 -= st.flinch; }
  r.body.position.y = r.bodyH + P.bY; r.body.rotation.set(P.bX, 0, st.stagger ? Math.sin(st.stagger * 30) * .12 : 0);
  r.tail[0].rotation.x = P.t0;
  for (let i = 1; i < r.tail.length; i++) { r.tail[i].rotation.x = P.tc; r.tail[i].rotation.z = Math.sin(r.t * 2 + i) * .03 * idle; }
  r.telson.rotation.x = P.tel;
  for (const c of r.claws) { c.arm.rotation.set(P.arm, c.s * P.armY, 0); c.cp.rotation.x = P.cp; c.f.rotation.x = P.fing; }
  tick(r, dt, ph);
}

// ================================================================== SERPENT (coils on the ground, rears, lunges)
const SN = 13;
const serpR = (s) => s < .6 ? .07 + .21 * Math.pow(s / .6, .65) : .28 - (s - .6) * .25;
export function makeSerpent() {
  const r = rigBase(0);
  const G1 = '#2f5d36', G2 = '#3f7540', Y = '#c9aa3a', SP = '#8e2a22';
  r.segs = [];
  for (let i = 0; i < SN; i++) {
    const s = (i + .5) / SN * .93, m = ball(r.body, serpR(s), i % 3 === 2 ? Y : i % 2 ? G1 : G2, 0, 0, 0, 1);
    m.userData.s = s; r.segs.push(m);
    if (i >= SN - 5) { const c = cone(m, .07, .2, SP, 0, serpR(s) * .95, 0, 4); c.rotation.x = -.5; }
  }
  const head = pivot(r.body, 0, 1.4, .5); r.head = head;
  const sk = box(head, .34, .14, .36, G2, 0, .02, .1);
  box(head, .26, .1, .2, G2, 0, .0, .34);
  box(head, .3, .05, .3, G1, 0, .1, .1);
  for (const s of [-1, 1]) {
    const h = cone(head, .045, .2, '#d8c89a', s * .12, .1, -.08, 4); h.rotation.set(-1.9, 0, -s * .3);
    box(head, .08, .03, .14, G1, s * .13, .1, .15).rotation.z = s * .3;
  }
  eyes(r, head, PXART ? [-.168, .168] : [-.15, .15], .07, .18, PXART ? .036 : .02, .05, '#f2d23a', '#c6ff4a', 0, 'slit'); // pixel art: out of the skull, wide enough for a slit
  for (const e of [...r.dayEyes, ...r.nightBits]) e.rotation.y = Math.sign(e.position.x) * 1.2;
  for (const s of [-1, 1]) cone(head, .022, .1, '#f6f0e0', s * .08, -.07, .38, 3, { noShadow: true }).rotation.x = Math.PI;
  const jaw = pivot(head, 0, -.05, -.02); r.jaw = jaw;
  box(jaw, .3, .06, .4, Y, 0, -.03, .2);
  box(jaw, .24, .02, .34, '#8a2a3a', 0, .01, .2, { noShadow: true });
  const tg = pivot(jaw, 0, .02, .3); r.tongue = tg;
  box(tg, .025, .012, .2, '#d0283a', 0, 0, .1, { noShadow: true });
  for (const s of [-1, 1]) box(tg, .015, .012, .08, '#d0283a', s * .02, 0, .22, { noShadow: true }).rotation.y = s * .4;
  if (PXART) skin(r.root, { [G1]: SCALE(G1, 10, 8), [G2]: SCALE(G2, 10, 8), [Y]: SCALE(Y, 12, 6), [SP]: RINGS(SP, 3), '#d8c89a': RINGS('#d8c89a', 3) });
  glint(r, head, 0, .1, .4, .7);
  nightKit(r, '#b8ff4a', .9, r.body, .9, 5);
  r.pts = Array.from({ length: SN + 2 }, () => new THREE.Vector3());
  return finish(r);
}
const _P0 = new THREE.Vector3(), _P1 = new THREE.Vector3(), _C1 = new THREE.Vector3(), _C2 = new THREE.Vector3(), _T = new THREE.Vector3();
const SC = .6;
function serpCurve(r, s, P, out) {
  if (s <= SC) {
    const u = s / SC;
    const th = -2.5 * Math.PI + u * 2.5 * Math.PI, rho = .2 + .55 * u;
    const cx = Math.sin(th) * rho, cz = -.35 + Math.cos(th) * rho, cy = serpR(s) * .9 + (1 - u) * .22;
    const d = (SC - s);
    const tx = Math.sin(r.phase * 1.4 - d * 9) * .38 * (d / SC + .25), tz = .05 - d * 5.2, ty = serpR(s) * .9;
    return out.set(lerp(cx, tx, P.m), lerp(cy, ty, P.m), lerp(cz, tz, P.m));
  }
  // neck: cubic from the coil end to the head
  serpCurve(r, SC, P, _P0); serpCurve(r, SC - .02, P, _T); _T.subVectors(_P0, _T).normalize();
  _P1.set(P.hx, P.hy, P.hz);
  _C1.copy(_P0).addScaledVector(_T, .45).add(_u.set(0, .55, 0));
  _C2.set(P.hx - Math.sin(P.yaw) * .55, P.hy + Math.sin(P.pitch) * .55 - .25, P.hz - Math.cos(P.yaw) * .55 * Math.cos(P.pitch));
  const u = (s - SC) / (1 - SC), v = 1 - u;
  return out.set(0, 0, 0).addScaledVector(_P0, v * v * v).addScaledVector(_C1, 3 * v * v * u).addScaledVector(_C2, 3 * v * u * u).addScaledVector(_P1, u * u * u);
}
const serpWind = (r, wu, pure) => {
  const n = pure ? 0 : Math.sin(r.t * 48) * .04 * wu;
  return { hx: n, hy: 1.95, hz: -.15, pitch: -.45, yaw: 0, jaw: 1.05, m: 0 };
};
const serpAtk = (r, at, W) => {
  const c = ease((at - .02) / .3), c2 = ease((at - .55) / .45);
  const P = toward(W, { hx: 0, hy: .55, hz: 2.25, pitch: .35, jaw: at < .38 ? 1.1 : .05 }, c);
  return toward(P, { hy: 1.4, hz: .5, pitch: .1, jaw: 0 }, c2);
};
export function animateSerpent(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  r.t += dt;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .02);
  r.phase += dt * (st.moving ? 6 * Math.max(.6, st.speed ?? 1) : 0);
  const idle = 1 - r.gw;
  const P = {
    hx: Math.sin(r.t * .9) * .22 * idle + Math.sin(r.phase * 1.4 + 1) * .15 * r.gw, hy: lerp(1.45 + Math.sin(r.t * 1.3) * .05, 1.0, r.gw), hz: lerp(.5, .75, r.gw),
    pitch: .12, yaw: Math.sin(r.t * .9 - .6) * .25 * idle, jaw: 0, m: r.gw,
  };
  layer(r, P, ph, serpWind, serpAtk);
  if (st.flinch) { P.hy += st.flinch * .5; P.hz -= st.flinch * 1.4; P.pitch -= st.flinch * 1.5; }
  const sx = st.stagger ? Math.sin(st.stagger * 30) * .2 : 0; P.hx += sx;
  // place segments along the curve, stretched along the local tangent
  for (let i = 0; i < SN; i++) {
    const m = r.segs[i], s = m.userData.s;
    serpCurve(r, s, P, m.position);
    serpCurve(r, Math.min(1, s + .03), P, _w);
    _w.sub(m.position); const len = _w.length() / .03 / SN;
    _w.normalize();
    _u.crossVectors(UP, _w); if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0); _u.normalize();
    _v.crossVectors(_w, _u);
    _m.makeBasis(_u, _v, _w); m.quaternion.setFromRotationMatrix(_m);
    m.scale.set(1, 1, Math.max(1, len * .7 / serpR(s)));
  }
  r.head.position.set(P.hx, P.hy, P.hz);
  r.head.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  r.jaw.rotation.x = P.jaw;
  const fl = (r.t % 2.6) < .35 && P.jaw < .3;
  r.tongue.scale.z = fl ? 1 + Math.sin(r.t * 40) * .3 : .01; r.tongue.visible = fl || P.jaw > .3;
  if (P.jaw > .3) r.tongue.scale.z = .6;
  r.lift = 0;
  tick(r, dt, ph);
}

// ================================================================== CENTAUR ARCHER (extra)
export function makeCentaur(o = {}) { // o: another coat (online jobs: Chiron, js/online/chiron.js); none: the wild centaur as always
  const r = rigBase(1.0);
  const { body } = r;
  const H = o.H || '#8a5a34', Hd = o.Hd || '#5e3c22', SK = o.SK || '#c99068', HR = o.HR || '#2a1a12', CL = o.CL || '#2f5f7a', HO = o.HO || '#1e1612', BZ = o.BZ || '#c39a3c';
  ball(body, .36, H, 0, 0, -.15, 1).scale.set(.85, .82, 1.5);
  ball(body, .3, H, 0, .05, .25, 1).scale.set(.95, .95, .9);
  r.legs = [
    leg(body, -.17, -.1, .32, .9, { l1: .42, r1: .1, r2: .055, c1: H, c2: Hd, cf: HO, fh: .07, joint: true }),
    leg(body, .17, -.1, .32, .9, { l1: .42, r1: .1, r2: .055, c1: H, c2: Hd, cf: HO, fh: .07, joint: true }),
    leg(body, -.17, -.08, -.55, .92, { l1: .42, r1: .12, r2: .055, c1: H, c2: Hd, cf: HO, fh: .07, joint: true }),
    leg(body, .17, -.08, -.55, .92, { l1: .42, r1: .12, r2: .055, c1: H, c2: Hd, cf: HO, fh: .07, joint: true }),
  ];
  const tail = pivot(body, 0, .12, -.7); r.tail = tail; r.tailX0 = -.9;
  seg(tail, [0, 0, 0], [0, -.05, -.45], .07, .03, HR, 5);
  // human torso rising from the withers: the "head" pivot of the quad gait is the human waist
  const waist = pivot(body, 0, .22, .4); r.head = waist;
  tcyl(waist, .2, .26, .2, CL, 0, .05, 0, 8);
  tcyl(waist, .25, .18, .48, SK, 0, .38, 0, 8).scale.z = .74;
  rbox(waist, .08, .62, .05, '#5a3a22', 0, .38, .14, 0, 0, .7);
  const quiver = pivot(waist, .1, .45, -.18); quiver.rotation.z = -.5;
  tcyl(quiver, .07, .07, .5, '#6a3a20', 0, 0, 0, 6);
  for (let i = 0; i < 3; i++) box(quiver, .03, .12, .03, '#e8e0d0', (i - 1) * .03, .3, 0, { noShadow: true });
  tcyl(waist, .06, .07, .1, SK, 0, .66, 0, 6);
  const head = pivot(waist, 0, .7, 0); r.hHead = head;
  ball(head, .17, SK, 0, .16, 0, 1).scale.set(1, 1.08, 1);
  ball(head, .18, HR, 0, .22, -.04, 1).scale.set(1.05, .8, 1.08);
  tcyl(head, .19, .19, .04, o.wreath || '#4a8a3a', 0, .26, -.01, 9);
  ball(head, .1, HR, 0, .02, .08, 0).scale.set(1.1, 1, .7);
  eyes(r, head, [-.06, .06], .18, PXART ? .166 : .16, .045, .03, PXART ? '#6a4424' : '#2a1a10', '#ffcf4a');
  r.armsC = [];
  for (const s of [-1, 1]) {
    const A = pivot(waist, s * .27, .56, 0); A.rotation.order = 'YXZ';
    ball(A, .08, SK, 0, 0, 0, 0);
    tcyl(A, .06, .05, .3, SK, 0, -.15, 0, 6);
    const E = pivot(A, 0, -.3, 0);
    tcyl(E, .05, .045, .28, SK, 0, -.14, 0, 6);
    tcyl(E, .058, .058, .1, BZ, 0, -.2, 0, 6);
    ball(E, .05, SK, 0, -.31, 0, 0);
    r.armsC.push({ A, E, s });
  }
  const bow = pivot(r.armsC[0].E, 0, -.32, .02); r.bow = bow;
  const N = 6;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N - .5) * 2.1, a1 = ((i + 1) / N - .5) * 2.1;
    seg(bow, [0, Math.sin(a0) * .55, Math.cos(a0) * .2], [0, Math.sin(a1) * .55, Math.cos(a1) * .2], .025, .025, i === 2 || i === 3 ? '#e2d2a8' : '#5a3418', 5);
  }
  r.string = box(bow, .012, 1.0, .012, '#e8e2d4', 0, 0, .1, { noShadow: true });
  r.arrow = pivot(bow, 0, 0, .1);
  box(r.arrow, .02, .02, .7, '#c8a878', 0, 0, .35, { noShadow: true });
  cone(r.arrow, .035, .1, '#d8d8d8', 0, 0, .74, 4, { noShadow: true }).rotation.x = Math.PI / 2;
  r.arrow.visible = false;
  glint(r, r.arrow, 0, 0, .78, .6);
  if (PXART) skin(r.root, { [H]: FUR(H, 6, 4, 2), [Hd]: FUR(Hd, 6, 4, 2), [SK]: SKINT(SK), [HR]: STRANDS(HR, 3, 1), [CL]: STRANDS(CL, 4, 0), [HO]: HIDE(HO), [BZ]: BRONZE(BZ),
    '#5a3a22': LEATHER('#5a3a22'), '#6a3a20': LEATHER('#6a3a20'), '#4a8a3a': LEAF('#4a8a3a'), '#5a3418': WOOD('#5a3418'), '#e2d2a8': RINGS('#e2d2a8', 3) });
  nightKit(r, '#ffcf4a', .8, body, 1.3);
  return finish(r);
}
const centWind = (r, wu, pure) => {
  const d = pure ? 1 : ease(wu / .7);
  return { bY: -.04, bX: -.06, hX: -.1, hY: .4, lh: [-.15, .1, .2, .25], lk: [.1, .1, .3, .3], tX: .3, aLx: -1.55, aLe: 0, aRx: -1.6, aRe: -1.9 * d, draw: d, bowT: 0 };
};
const centAtk = (r, at, W) => {
  const c = ease(at / .12), c2 = ease((at - .5) / .5);
  const P = toward(W, { draw: 0, aRx: -1.3, aRe: -.4 }, c);
  return toward(P, { aLx: -.3, bowT: .5, hY: 0, tX: 0, aRx: -.2, aRe: -.3 }, c2);
};
export function animateCentaur(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = quadBase(r, dt, st, { walk: 7, run: 11, amp: .5, knee: 1 });
  P.hY *= .6; P.hX = 0;
  Object.assign(P, { aLx: -.25 + Math.sin(r.phase) * .2 * r.gw, aLe: -.2, aRx: -.15 - Math.sin(r.phase) * .2 * r.gw, aRe: -.3, draw: 0, bowT: .5 });
  layer(r, P, ph, centWind, centAtk);
  hurt(r, P, st);
  P.hX += -P.bX; // the rider's torso stays upright while the horse body pitches
  applyQuad(r, P);
  const [L, R] = r.armsC;
  L.A.rotation.set(P.aLx, -P.hY, -.15); L.E.rotation.x = P.aLe;
  R.A.rotation.set(P.aRx, -P.hY, .35 * P.draw); R.E.rotation.x = P.aRe;
  r.bow.rotation.set(-(P.aLx + P.aLe) + P.bowT, 0, 0);
  r.arrow.visible = ph.wu >= 0 || (ph.at >= 0 && ph.at < .1);
  r.string.position.z = .1 - .22 * P.draw; r.arrow.position.z = .1 - .22 * P.draw;
  tick(r, dt, ph);
}

// ------------------------------------------------------------------ monster table
// height: where the health bar sits (add rig.lift for flyers), hy: impact height, radius: body radius.
export const MONSTERS = {
  wolf: { make: makeWolf, animate: animateWolf, height: 1.35, hy: .7, radius: .5, quad: true, color: '#7f838d', splash: ['#ffffff', '#c8323c', '#b9bcc4'] },
  boar: { make: makeBoar, animate: animateBoar, height: 1.4, hy: .7, radius: .6, quad: true, color: '#5b3f2e', splash: ['#ffffff', '#c8323c', '#8a5a3a'] },
  harpy: { make: makeHarpy, animate: animateHarpy, height: 2.1, hy: 1.2, radius: .5, flying: true, color: '#5b3452', splash: ['#ffffff', '#a6403a', '#e8d09c'] },
  skeleton: { make: makeSkeleton, animate: animateBiped, height: 2.45, hy: 1.15, radius: .45, color: '#e6dec8', splash: ['#ffffff', '#e6dec8', '#55ffd0'] },
  satyr: { make: makeSatyr, animate: animateBiped, height: 2.5, hy: 1.15, radius: .45, color: '#c98a5a', splash: ['#ffffff', '#c8323c', '#5d3f2c'] },
  cyclops: { make: makeCyclops, animate: animateBiped, height: 3.75, hy: 2.0, radius: .95, elite: true, color: '#b98a66', splash: ['#ffffff', '#c8323c', '#d8521c'] },
  crab: { make: makeCrab, animate: animateCrab, height: 1.3, hy: .6, radius: .75, color: '#cc472b', splash: ['#ffffff', '#ee8e5a', '#9fe8ff'] },
  serpent: { make: makeSerpent, animate: animateSerpent, height: 2.35, hy: 1.1, radius: .8, color: '#2f5d36', splash: ['#ffffff', '#c9aa3a', '#3f7540'] },
  scorpion: { make: makeScorpion, animate: animateScorpion, height: 1.75, hy: .6, radius: .8, color: '#3b2c25', splash: ['#ffffff', '#d78c2c', '#523e31'] },
  stoneSoldier: { make: makeStoneSoldier, animate: animateBiped, height: 2.55, hy: 1.2, radius: .5, color: '#9a958b', splash: ['#ffffff', '#b9b4a8', '#8dff6a'] },
  centaur: { make: makeCentaur, animate: animateCentaur, height: 2.75, hy: 1.3, radius: .7, quad: true, ranged: true, color: '#8a5a34', splash: ['#ffffff', '#c8323c', '#8a5a34'] },
};
Object.assign(MONSTERS, HORDE);
// ================================================================== THE BESTIARY (round 22, Roy: an entry for every kind, Hebrew and English)
// BESTIARY[id] = { name, info, cls }: name and info are L(he, en) pairs, cls the family (beast, folk, undead, spirit,
// construct, crawler, sea, sky, myth, giant, boss). 35 kinds the game already had, 65 from horde.js: 100 in all.
const OLD = {
  wolf: ['beast', 'זאב', 'Wolf', 'זאבי ההרים של יוון, בלהקות של שניים עד ארבעה. קופץ מכמה צעדים אל העיגול שסימן.', 'The mountain wolves of Greece, in packs of two to four. It pounces into the ring it marks from a few strides off.'],
  boar: ['beast', 'חזיר בר', 'Boar', 'חזיר בר עם ניבים. רוקע ברגל ומסתער בקו ישר: צאי מהפס.', 'A tusked wild boar. It paws the ground and charges in a straight line: get out of the strip.'],
  harpy: ['sky', 'הרפיה', 'Harpy', 'החוטפות, חצי אישה וחצי ציפור. מתרחקות ויורות מניפה של נוצות.', 'The snatchers, half woman, half bird. They keep away and shoot a fan of feathers.'],
  skeleton: ['undead', 'שלד', 'Skeleton', 'לוחם מת שקם. זורק עצמות מרחוק ומכה פעמיים מקרוב.', 'A dead warrior risen. It throws bones from afar and strikes twice up close.'],
  satyr: ['folk', 'סאטיר', 'Satyr', 'מבני לווייתו של דיוניסוס, חצי עז. זורק אבנים ורץ מהר.', 'Of the following of Dionysus, half goat. It throws stones and runs fast.'],
  cyclops: ['giant', 'קיקלופ', 'Cyclops', 'ענק בעל עין אחת. זורק סלעים גדולים ומכה חזק: לא נרתע ממכות קלות.', 'A one-eyed giant. It hurls boulders and hits hard, and light blows do not stagger it.'],
  crab: ['sea', 'סרטן', 'Crab', 'סרטן החוף. הולך גם במים.', 'The shore crab. It walks in the water too.'],
  serpent: ['sea', 'נחש ים', 'Sea Serpent', 'נחש גדול של החופים והביצות. יורק ארס מרחוק.', 'A great serpent of shores and marshes. It spits venom from afar.'],
  scorpion: ['crawler', 'עקרב', 'Scorpion', 'עקרב ענק של הגבעות היבשות. יורה עוקץ ירוק מרחוק.', 'A giant scorpion of the dry hills. It shoots a green sting from afar.'],
  stoneSoldier: ['construct', 'חייל אבן', 'Stone Soldier', 'פסל לוחם שהתעורר. זורק חנית ולא נרתע.', 'A warrior statue woken to life. It throws its spear and does not flinch.'],
  centaur: ['myth', 'קנטאור', 'Centaur', 'קשת מהיר, חצי אדם וחצי סוס. מתרחק ויורה חיצים.', 'A swift archer, half man, half horse. It keeps its distance and shoots.'],
  hound: ['beast', 'כלב השאול', 'Hell Hound', 'כלבי השאול השחורים. קופצים אל העיגול שסימנו.', 'The black hounds of the Underworld. They pounce into the ring they mark.'],
  shade: ['spirit', 'צל', 'Shade', 'נשמה של מת שלא מצאה מנוחה. יורה אור נוהה שרודף אחרייך לרגע.', 'The soul of one dead who found no rest. It throws a pale light that follows you for a moment.'],
  mimic: ['construct', 'הופליט ללא פנים', 'Faceless Hoplite', 'לוחם שיש בלי פנים מאחורי מגן ענק: מלפנים שום מכה לא חודרת. הוא מחקה אותך, אז התגלגלי והוא יסתובב ויחשוף את הגב הזוהר. מסתער עם המגן לאורך פס, וקופץ ונעלם: צאי מהעיגול לפני שהוא נוחת.', 'A faceless marble warrior behind a shield nearly his own height: no blow gets through from the front. He copies you, so roll and he turns, baring his glowing back. He charges shield-first down a lane, and leaps out of sight: get out of the ring before he lands.'],
  lostsoul: ['spirit', 'נשמה אבודה', 'Lost Soul', 'נשמה שנשכחה על גדת האכרון. עפה וזורקת אור נוהה.', 'A soul forgotten on the banks of the Acheron. It floats and throws a pale light.'],
  thirster: ['undead', 'צל צמא', 'Thirsting Shade', 'נצמד אלייך ושותה ממך חיים.', 'It clings to you and drinks your life.'],
  boneHoplite: ['undead', 'הופליט עצמות', 'Bone Hoplite', 'מתכופף מאחורי המגן ומסתער עם החנית.', 'It crouches behind its shield and rushes with its spear.'],
  erinys: ['spirit', 'אריניה', 'Erinys', 'רוח נקמה מכונפת. כשהיא מתרוממת וצורחת, היא צוללת אלייך.', 'A winged spirit of vengeance. When she rises and screams, she dives at you.'],
  emberHound: ['beast', 'כלב גחלים', 'Ember Hound', 'קופץ אל העיגול האדום, והאדמה שם ממשיכה לבעור.', 'It leaps into the red ring, and the ground there keeps burning.'],
  lampad: ['spirit', 'למפאדה', 'Lampad', 'נימפת הלפידים של הקטה. זורקת אש סגולה, וכשהלפיד מורם, עיגול של אש נוחת.', "Hecate's torch nymph. She throws violet fire, and when the torch goes up a ring of fire comes down."],
  kampe: ['boss', 'קאמפה', 'Kampe', 'הסוהרת של טרטרוס, ששמרה על הקיקלופים הכבולים.', 'The warden of Tartarus, who kept the chained cyclopes.'],
  hadesLord: ['boss', 'האדס', 'Hades', 'אדון השאול עצמו.', 'The lord of the Underworld himself.'],
  heifer: ['beast', 'הפרה של דמליס', "Damalis' Heifer", 'פרה ענקית מעדרה של הענקית דמליס.', 'A giant heifer from the herd of the giantess Damalis.'],
  giant_erymanthos: ['giant', 'החזיר מארימנתוס', 'The Erymanthian Boar', 'ענק היערות של ארקדיה. משוטט בדרכים שלו, רמה 70.', 'Giant of the Arcadian woods. It roams its own roads, level 70.'],
  giant_polyphemos: ['giant', 'פוליפמוס', 'Polyphemus', 'הקיקלופ הזקן של ההרים.', 'The old cyclops of the mountains.'],
  giant_lykaon: ['giant', 'ליקאון', 'Lykaon', 'המלך שהפך לזאב.', 'The king who became a wolf.'],
  giant_talos: ['giant', 'טאלוס', 'Talos', 'ענק הארד ששומר על כרתים.', 'The bronze giant who guards Crete.'],
  giant_colossus: ['giant', 'הקולוסוס הנודד', 'The Wandering Colossus', 'לא נוגע במי שלא נוגע בו.', 'Harms none who leave it be.'],
  giant_knight: ['giant', 'האביר שמצא נחת', 'The Knight Who Found Peace', 'אביר ענק שמשוטט בעולם, רמה 70.', 'A giant knight who roams the world, level 70.'],
  mormo: ['spirit', 'מורמו', 'Mormo', 'הבובה של הלילה. זזה רק כשלא מסתכלים עליה.', 'The bogey of the night. It moves only while you are not looking at it.'],
  isleDrowned: ['undead', 'מלח טבוע', 'Drowned Sailor', 'מלח מהספינות שהסערה שברה, שהים לא החזיר.', 'A sailor from the ships the storm broke, whom the sea kept.'],
  isleSquall: ['sky', 'סופה פראית', 'Feral Squall', 'פיסה מרוח הצפון שבוראס איבד כאן, שהתפראה. יורה סערה מרחוק.', 'A scrap of the north wind Boreas lost here, gone feral. It throws storm from afar.'],
  isleCyclops: ['giant', 'צל קיקלופ נפח', 'Cyclops Smith Shade', 'צל של קיקלופ שחישל את הקלשון של פוסידון. קופץ אל עיגול רחב.', "The shade of a cyclops who forged Poseidon's trident. It leaps into a wide ring."],
  isleEcholing: ['spirit', 'הדהודון', 'Echoling', 'רוח קטנה עם ברדס, כמעט רק פה. חוזרת על מה שאת חושבת.', 'A small hooded wisp, mostly mouth. It repeats what you think.'],
  isleEcho: ['boss', 'אכו', 'Echo', 'הנימפה שהרה קיללה לחזור רק על דברי אחרים, שקיבלה קול משלה מהמלך בלי השם.', 'The nymph Hera cursed to repeat only what others say, given a voice of her own by the Nameless King.'],
};
const HCLS = { sminthRat: 'beast', corax: 'sky', marathonBull: 'beast', gadfly: 'crawler', maenad: 'folk', myrmex: 'crawler', dryad: 'spirit', arcadianBear: 'beast', ceryneianHind: 'beast', lycan: 'myth', strix: 'sky', kallikantzaros: 'folk', centaurBrute: 'myth', teumessianFox: 'beast',
  gryphon: 'myth', aethon: 'sky', stoneborn: 'construct', gegenes: 'giant', blemmyes: 'folk', basilisk: 'myth', sphinx: 'myth', boread: 'sky', khione: 'spirit', hydraling: 'myth', lernaSnake: 'beast', letoFrog: 'beast', empusa: 'spirit', lamia: 'myth',
  triton: 'sea', scyllaPup: 'sea', polypus: 'sea', karkinos: 'sea', telchine: 'sea', hippocamp: 'sea', seaNettle: 'sea', siren: 'sky', cetusWhelp: 'sea', laistrygon: 'giant', khalkotauros: 'construct', kourai: 'construct', tripod: 'construct', salamander: 'beast',
  enceladusBrood: 'crawler', chimeraWhelp: 'myth', keres: 'spirit', vrykolakas: 'undead', gorgonite: 'myth', boneArcher: 'undead', heroWraith: 'undead', spiderling: 'crawler', arachne: 'myth', nykteris: 'sky', ladonWhelp: 'myth', goldenRam: 'beast', lotusBloom: 'spirit',
  orthrus: 'myth', typhonling: 'myth', stymphalian: 'sky', minotaurKin: 'myth', kouretes: 'folk', amphisbaena: 'beast', scolopendra: 'crawler', pythonling: 'myth', lion: 'beast', nemean: 'myth' };
export const BESTIARY = {};
for (const [id, [cls, nh, ne, ih, ie]] of Object.entries(OLD)) BESTIARY[id] = { name: L(nh, ne), info: L(ih, ie), cls };
for (const [id, M] of Object.entries(HORDE)) BESTIARY[id] = { name: M.name, info: L(M.info.he, M.info.en), cls: HCLS[id] || 'beast', horde: true };
// the kit horde.js builds its kinds from
export { finish as vfinish, autoRopes, rigBase, phases, weights, layer, toward, glance, eyes, nightKit, glint, tick, seg, rbox, leg, quadBase, applyQuad, hurt, biped, bipedBase, applyBiped, FUR, SCALE, FEATHER, GRIT, HIDE, SKINT, BONE, STONE, CHITIN, STRANDS, LEATHER, BRONZE, LEAF, RINGS, WOOD, xiphos, club };

// ================================================================== CRITTERS (non-hostile ambient life)
function critterBase(bodyH) { const r = rigBase(bodyH); r.grazeW = 0; r.cyc = Math.random() * 6; return r; }
function critterQuad(c, dt, st, o) {
  const P = quadBase(c, dt, st, o);
  const graze = st.graze && !st.moving ? 1 : 0;
  c.cyc += dt;
  const up = graze && (c.cyc % 6.5) > 5; // lift the head now and then to chew and look around
  c.grazeW += ((graze && !up ? 1 : 0) - c.grazeW) * damp(dt, .03);
  const nib = Math.max(0, Math.sin(c.t * 9)) * .12;
  P.nX = o.grazeN * c.grazeW;
  P.hX = lerp(P.hX, o.grazeX + nib, c.grazeW);
  P.hY *= 1 - c.grazeW;
  if (c.jaw) P.jaw = c.grazeW * Math.max(0, Math.sin(c.t * 9)) * .2 + (up ? Math.max(0, Math.sin(c.t * 7)) * .12 : 0);
  if (c.ears) P.ear = (Math.sin(c.t * .8 + c.cyc) > .97 ? -.6 : 0);
  return P;
}
function earsOf(c, head, xs, y, z, w, h, d, color, tilt) {
  c.ears = [];
  for (const x of xs) { const e = pivot(head, x, y, z); const b = box(e, w, h, d, color, Math.sign(x) * w / 2, 0, 0); b.rotation.z = -Math.sign(x) * tilt; c.ears.push(e); }
}

export function makeSheep() {
  const c = critterBase(.55); c.kind = 'sheep';
  const { body } = c, W = '#eee8da', W2 = '#f8f4ea', F = '#2a2523';
  ball(body, .3, W, 0, 0, 0, 1).scale.set(1, .85, 1.28);
  for (const [x, y, z] of [[-.15, .17, .15], [.15, .17, .14], [-.15, .17, -.14], [.15, .17, -.15], [0, .23, 0], [0, .13, -.3], [-.2, .02, 0], [.2, .02, 0], [0, .16, .3]]) ball(body, .14, W2, x, y, z, 0);
  const neck = pivot(body, 0, .08, .26); c.neck = neck;
  const head = pivot(neck, 0, .04, .13); c.head = head; c.headX0 = .2;
  ball(head, .11, F, 0, 0, .07, 1).scale.set(.85, 1, 1.35);
  ball(head, .09, W2, 0, .09, 0, 0);
  earsOf(c, head, [-.08, .08], .03, 0, .12, .035, .06, F, .5);
  for (const s of [-1, 1]) box(head, PXART ? .034 : .03, PXART ? .026 : .02, .02, '#f2e8d2', s * .055, .03, PXART ? .176 : .15, { noShadow: true, material: PXART ? pxEye('#c8a050', 'bar') : null }); // pixel art: on the face, barred
  const leg4 = (x, z) => leg(body, x, -.14, z, .41, { l1: .2, r1: .04, r2: .035, c1: F, cf: '#141010', fh: .04, cleft: '#3a3030' });
  c.legs = [leg4(-.12, .18), leg4(.12, .18), leg4(-.12, -.2), leg4(.12, -.2)];
  const tail = pivot(body, 0, .06, -.38); c.tail = tail; ball(tail, .07, W2, 0, -.03, -.02, 0);
  if (PXART) skin(c.root, { [W]: [WOOL, W], [W2]: [WOOL, W2], [F]: FUR(F, 5, 4, 2), '#141010': HIDE('#141010') });
  return finish(c);
}
export function makeGoat() {
  const c = critterBase(.55); c.kind = 'goat';
  const { body } = c, W = '#e2d8c4', B = '#7a5232', H = '#5a4a38', D = '#2a201a';
  ball(body, .27, W, 0, 0, 0, 1).scale.set(.78, .78, 1.35);
  ball(body, .18, B, 0, .1, .17, 0).scale.set(1.1, .8, 1);
  ball(body, .15, B, 0, .06, -.22, 0).scale.set(1.15, .8, 1);
  const neck = pivot(body, 0, .08, .26); c.neck = neck;
  seg(neck, [0, 0, 0], [0, .22, .12], .09, .07, W, 6);
  const head = pivot(neck, 0, .24, .14); c.head = head; c.headX0 = .35;
  ball(head, .1, W, 0, 0, .06, 1).scale.set(.8, .9, 1.5);
  box(head, .06, .05, .05, D, 0, -.03, .2, { noShadow: true });
  cone(head, .03, .12, D, 0, -.11, .1, 4).rotation.x = Math.PI;
  for (const s of [-1, 1]) { seg(head, [s * .04, .07, .02], [s * .07, .2, -.08], .028, .02, H, 4); seg(head, [s * .07, .2, -.08], [s * .1, .19, -.2], .02, .004, H, 4); }
  earsOf(c, head, [-.07, .07], .03, -.01, .12, .03, .05, B, .2);
  for (const s of [-1, 1]) box(head, PXART ? .032 : .025, PXART ? .024 : .02, .02, '#d8b030', s * .065, .04, PXART ? .118 : .1, { noShadow: true, material: PXART ? pxEye('#d8b030', 'bar') : null });
  const leg4 = (x, z) => leg(body, x, -.12, z, .43, { l1: .22, r1: .04, r2: .032, c1: W, c2: W, cf: D, fh: .05, cleft: '#0c0806' });
  c.legs = [leg4(-.11, .2), leg4(.11, .2), leg4(-.11, -.22), leg4(.11, -.22)];
  const tail = pivot(body, 0, .12, -.34); c.tail = tail; c.tailX0 = .9;
  cone(tail, .04, .12, B, 0, 0, -.05, 4).rotation.x = -Math.PI / 2;
  if (PXART) skin(c.root, { [W]: FUR(W, 6, 5, 3), [B]: FUR(B, 6, 5, 3), [H]: RINGS(H, 3), [D]: HIDE(D) });
  return finish(c);
}
export function makeDeer() {
  const c = critterBase(.85); c.kind = 'deer';
  const { body } = c, C = '#a8643a', L = '#ead6b2', WH = '#f4ece0', D = '#3a2418', A = '#dccaa0';
  ball(body, .3, C, 0, 0, 0, 1).scale.set(.72, .78, 1.45);
  ball(body, .22, L, 0, -.11, 0, 0).scale.set(.75, .5, 1.25);
  ball(body, .14, WH, 0, .02, -.39, 0);
  const neck = pivot(body, 0, .1, .3); c.neck = neck;
  seg(neck, [0, 0, 0], [0, .4, .16], .11, .075, C, 6);
  const head = pivot(neck, 0, .43, .18); c.head = head; c.headX0 = .25;
  ball(head, .1, C, 0, 0, .06, 1).scale.set(.8, .9, 1.6);
  box(head, .05, .045, .05, D, 0, -.035, .22, { noShadow: true });
  earsOf(c, head, [-.07, .07], .06, -.03, .14, .05, .03, C, -.35);
  for (const s of [-1, 1]) {
    box(head, PXART ? .034 : .025, PXART ? .03 : .025, .02, D, s * .07, .03, PXART ? .118 : .11, { noShadow: true, material: PXART ? pxEye('#5a3418') : null });
    seg(head, [s * .04, .09, -.01], [s * .14, .34, -.07], .022, .016, A, 4);
    seg(head, [s * .14, .34, -.07], [s * .2, .5, -.16], .016, .006, A, 4);
    seg(head, [s * .1, .24, -.05], [s * .1, .36, .06], .014, .004, A, 4);
    seg(head, [s * .16, .4, -.1], [s * .26, .45, -.04], .012, .004, A, 4);
  }
  const leg4 = (x, z, r1) => leg(body, x, -.14, z, .71, { l1: .34, r1, r2: .03, c1: C, cf: D, fh: .05, cleft: '#0c0806' });
  c.legs = [leg4(-.1, .28, .055), leg4(.1, .28, .055), leg4(-.1, -.3, .07), leg4(.1, -.3, .07)];
  const tail = pivot(body, 0, .1, -.43); c.tail = tail; c.tailX0 = -.4;
  cone(tail, .05, .14, WH, 0, 0, -.05, 4).rotation.x = -Math.PI / 2;
  if (PXART) skin(c.root, { [C]: FUR(C, 6, 4, 2), [L]: FUR(L, 5, 4, 2), [WH]: FUR(WH, 5, 4, 2), [D]: HIDE(D), [A]: BONE(A) }); // antler: pored bone, not ringed horn
  return finish(c);
}
export function makeDog() {
  const c = critterBase(.55); c.kind = 'dog';
  const { body } = c, C = '#c8955a', D = '#5a3e26', W = '#efe6d6', N = '#1c1614';
  ball(body, .22, C, 0, 0, 0, 1).scale.set(.8, .85, 1.5);
  ball(body, .17, D, 0, .09, -.05, 0).scale.set(1, .5, 1.6);
  ball(body, .15, W, 0, -.02, .23, 0).scale.set(1, 1, .8);
  const neck = pivot(body, 0, .1, .25); c.neck = neck;
  const head = pivot(neck, 0, .08, .09); c.head = head; c.headX0 = 0;
  ball(head, .12, C, 0, .02, 0, 1).scale.set(1, .95, 1.05);
  box(head, .09, .08, .14, C, 0, -.03, .13);
  box(head, .05, .04, .04, N, 0, 0, .2, { noShadow: true, material: PXART ? pxMat('nose' + N, 8, 8, NOSE(N)) : null });
  for (const s of [-1, 1]) { box(head, PXART ? .034 : .03, PXART ? .03 : .025, .02, N, s * .055, .05, PXART ? .114 : .11, { noShadow: true, material: PXART ? pxEye('#6a4020') : null }); const e = box(head, .05, .14, .07, D, s * .11, -.01, -.01); e.rotation.z = s * .25; }
  const jaw = pivot(head, 0, -.07, .07); c.jaw = jaw;
  box(jaw, .08, .03, .12, C, 0, -.01, .05);
  c.tongue = box(jaw, .045, .015, .1, '#e0707e', 0, 0, .1, { noShadow: true });
  const leg4 = (x, z) => leg(body, x, -.1, z, .45, { l1: .22, r1: .05, r2: .037, c1: C, cf: W, fh: .04, claw: N });
  c.legs = [leg4(-.1, .2), leg4(.1, .2), leg4(-.1, -.22), leg4(.1, -.22)];
  const tail = pivot(body, 0, .08, -.3); c.tail = tail; c.tailX0 = .7;
  seg(tail, [0, 0, 0], [0, .03, -.22], .035, .025, C, 5); ball(tail, .035, W, 0, .03, -.23, 0);
  c.sitW = 0; c.idleT = 0;
  if (PXART) skin(c.root, { [C]: FUR(C, 6, 4, 2), [D]: FUR(D, 6, 4, 2), [W]: FUR(W, 5, 4, 2), [N]: HIDE(N) });
  return finish(c);
}
function birdRig(kind, bodyH, o) {
  const c = critterBase(bodyH ?? o.r * .5 + o.leg + .008); c.kind = kind;
  const { body } = c;
  ball(body, o.r, o.C, 0, 0, 0, 1).scale.set(.8, .82, 1.45);
  const head = pivot(body, 0, o.r * .8, o.r * 1.15); c.head = head;
  ball(head, o.r * .55, o.H || o.C, 0, o.r * .3, 0, 1);
  const bk = cone(head, o.r * .14, o.r * .6, o.beak, 0, o.r * .25, o.r * .7, 4); bk.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) box(head, .02, .02, .02, '#141010', s * o.r * (PXART ? .42 : .38), o.r * .4, o.r * (PXART ? .36 : .3), { noShadow: true, material: PXART ? pxEye('#141010', 'bead') : null });
  c.wings = [];
  for (const s of [-1, 1]) {
    const w = pivot(body, s * o.r * .62, o.r * .3, o.r * .2);
    box(w, o.span * .55, .025, o.r * 1.1, o.W, s * o.span * .27, 0, -o.r * .3);
    const out = pivot(w, s * o.span * .55, 0, 0);
    box(out, o.span * .45, .02, o.r * .8, o.W, s * o.span * .22, 0, -o.r * .35);
    if (o.tip) box(out, o.span * .18, .022, o.r * .7, o.tip, s * o.span * .38, 0, -o.r * .4);
    c.wings.push({ w, out, s });
  }
  const tail = pivot(body, 0, o.r * .2, -o.r * 1.1); c.tail = tail;
  box(tail, o.r * .9, .03, o.r * .9, o.T || o.W, 0, 0, -o.r * .35);
  c.legsB = [];
  for (const s of [-1, 1]) {
    const L = pivot(body, s * o.r * .35, -o.r * .5, 0);
    tcyl(L, .014, .012, o.leg, o.F, 0, -o.leg / 2, 0, 4, { noShadow: true });
    box(L, .05, .015, .08, o.F, 0, -o.leg, .02, { noShadow: true });
    c.legsB.push(L);
  }
  c.flyH = o.flyH; c.fw = 0; c.flapT = 0;
  return c;
}
export function makeChicken(brown = Math.random() < .5) {
  const C = brown ? '#b8662e' : '#f2ece0';
  const c = birdRig('chicken', null, { r: .16, C, W: brown ? '#8a4a22' : '#e2dccf', T: brown ? '#2a2422' : '#e2dccf', beak: '#e8b030', F: '#e0a030', span: .3, leg: .14, flyH: .5 });
  const h = c.head;
  for (let i = 0; i < 3; i++) box(h, .025, .05, .04, '#d42a2a', 0, .15 + (i % 2) * .015, -.02 + i * .035, { noShadow: true });
  box(h, .025, .05, .025, '#d42a2a', 0, .0, .1, { noShadow: true });
  const t = c.tail; for (let i = 0; i < 3; i++) { const f = box(t, .03, .2, .06, brown ? '#2a2422' : '#e8e2d6', (i - 1) * .04, .08, -.04); f.rotation.x = -.5; }
  if (PXART) birdSkin(c, ['#b8662e', '#8a4a22', '#2a2422', '#f2ece0', '#e2dccf', '#e8e2d6', '#e8b030', '#e0a030', '#d42a2a']);
  return finish(c);
}
export function makeGull() {
  const c = birdRig('gull', null, { r: .12, C: '#f6f6f2', W: '#a9b3bd', tip: '#1e1e22', T: '#e8e8e4', beak: '#f0c030', F: '#e89a7a', span: .7, leg: .14, flyH: 4 });
  box(c.head, .014, .014, .014, '#d8302a', 0, .024, .1, { noShadow: true }); // the red spot on the bill (it used to hang in the air past the tip)
  if (PXART) birdSkin(c, ['#f6f6f2', '#a9b3bd', '#1e1e22', '#e8e8e4', '#f0c030', '#e89a7a']);
  return finish(c);
}
export function makeFish() {
  const c = critterBase(0); c.kind = 'fish';
  const { body } = c, C = '#8fb8cc', D = '#2e5e82', W = '#e8f0f2';
  const b = pivot(body, 0, 0, 0); c.fishBody = b;
  ball(b, .11, C, 0, 0, 0, 1).scale.set(.55, .9, 2.1);
  ball(b, .08, D, 0, .04, 0, 0).scale.set(.6, .6, 2.4);
  ball(b, .07, W, 0, -.04, .02, 0).scale.set(.6, .5, 2);
  const df = box(b, .015, .08, .14, D, 0, .1, -.02); df.rotation.x = .3;
  for (const s of [-1, 1]) box(b, PXART ? .008 : .02, PXART ? .024 : .02, PXART ? .024 : .02, '#101418', s * (PXART ? .044 : .05), .02, .16, { noShadow: true, material: PXART ? pxEye('#c8d8e0', 'round') : null }); // pixel art: flat on the flank
  const tail = pivot(b, 0, 0, -.22); c.tail = tail;
  for (const s of [-1, 1]) rbox(tail, .015, .14, .1, D, 0, s * .05, -.05, s * .55, 0, 0);
  c.jumpT = -1 - Math.random() * 2; c.event = null;
  if (PXART) skin(c.root, { [C]: SCALE(C, 6, 6), [D]: STRANDS(D, 2, 0), [W]: SCALE(W, 6, 6) }); // silver scales, dark back and fins rayed
  return finish(c);
}

function animBird(c, dt, st) {
  c.t += dt;
  const flyT = st.fly ? 1 : 0;
  c.fw += (flyT - c.fw) * damp(dt, c.kind === 'chicken' ? .001 : .1);
  c.gw += ((st.moving ? 1 : 0) - c.gw) * damp(dt, .002);
  c.phase += dt * (st.moving ? (c.kind === 'chicken' ? 11 : 9) * Math.max(.6, st.speed ?? 1) : 0);
  const f = c.fw, g = 1 - f;
  // flap/glide cycles while flying
  c.flapT += dt;
  const glide = c.kind === 'gull' && (c.flapT % 4) > 1.6;
  const fp = c.t * (c.kind === 'chicken' ? 30 : 11);
  const wingUp = glide ? .08 + Math.sin(c.t * 2) * .04 : Math.sin(fp) * .8;
  for (const { w, out, s } of c.wings) {
    w.rotation.set(0, s * (g * 1.45), s * (f * wingUp + g * -.1));
    out.rotation.set(0, s * g * 1.5, s * f * (glide ? -.1 : Math.sin(fp - .8) * .5));
  }
  c.lift = f * c.flyH + (f > .05 && !glide ? Math.sin(fp - 1) * .04 : 0);
  c.body.position.y = c.bodyH + c.lift + Math.abs(Math.sin(c.phase)) * .02 * c.gw * g;
  c.body.rotation.x = f * .15 + g * c.gw * .08;
  c.body.rotation.z = f * Math.sin(c.t * .7) * .15;
  // legs: step on the ground, tuck in flight
  c.legsB[0].rotation.x = g * Math.sin(c.phase) * .6 * c.gw + f * 1.2;
  c.legsB[1].rotation.x = -g * Math.sin(c.phase) * .6 * c.gw + f * 1.2;
  // head: chickens bob with steps and peck; gulls look around
  const graze = st.graze && !st.moving && f < .1;
  const peck = graze ? Math.pow(Math.max(0, Math.sin(c.t * (c.kind === 'chicken' ? 5 : 3))), 6) : 0;
  c.head.rotation.x = peck * 1.4 + (graze ? .3 : 0);
  c.head.position.z = c.head.userData.z0 ??= c.head.position.z;
  if (c.kind === 'chicken') c.head.position.z = c.head.userData.z0 + Math.sin(c.phase * 2) * .025 * c.gw;
  c.head.rotation.y = graze ? 0 : glance(c, dt, .9) * g;
  c.tail.rotation.x = Math.sin(c.t * 3) * .05 + f * -.1;
}
function animFish(c, dt, st) {
  c.t += dt; c.event = null;
  const b = c.fishBody;
  c.tail.rotation.y = Math.sin(c.t * 14) * .5;
  if (st.jump && c.jumpT < 0) c.jumpT = 0;
  if (c.jumpT < 0) {
    c.jumpT += dt;
    if (c.jumpT >= 0) { c.jumpT = 0; c.event = 'splash'; }
    b.visible = false; b.position.set(0, -.5, 0);
    return;
  }
  const T = .95, u = c.jumpT / T;
  c.jumpT += dt;
  // arc: rise from under the surface to ~1.1 and dive back in a meter or two ahead
  const y = -.3 + Math.sin(u * Math.PI) * 1.4, z = (u - .5) * 1.8;
  const vy = Math.cos(u * Math.PI) * 1.4 * Math.PI, vz = 1.8;
  b.visible = y > -.15; b.position.set(0, y, z);
  b.rotation.x = -Math.atan2(vy, vz);
  b.rotation.z = Math.sin(u * Math.PI * 2) * .3;
  if (c.jumpT >= T) { c.jumpT = -(2 + Math.random() * 4); c.event = 'splash'; }
}
function animDog(c, dt, st) {
  const P = critterQuad(c, dt, st, { walk: 9, run: 15, amp: .55, knee: .9, grazeX: .35, grazeN: .75 });
  const idle = !st.moving && !st.graze;
  c.idleT = idle ? c.idleT + dt : 0;
  c.sitW += ((c.idleT > 2.5 ? 1 : 0) - c.sitW) * damp(dt, .02);
  const s = c.sitW;
  P.bX = lerp(P.bX, -.5, s); P.bY = lerp(P.bY, -.14, s);
  P.lh[2] = lerp(P.lh[2], -1.1, s); P.lh[3] = lerp(P.lh[3], -1.1, s);
  P.lk[2] = lerp(P.lk[2], 2.1, s); P.lk[3] = lerp(P.lk[3], 2.1, s);
  P.lh[0] = lerp(P.lh[0], .45, s); P.lh[1] = lerp(P.lh[1], .45, s);
  P.hX = lerp(P.hX, .2, s); P.nX = lerp(P.nX, -.45, s);
  P.tY = Math.sin(c.t * (st.moving ? 14 : 10)) * .6; P.tX = st.moving ? .2 : -.3 * s;
  const pant = (st.moving || s > .5) ? Math.abs(Math.sin(c.t * 8)) * .25 + .1 : P.jaw;
  P.jaw = pant; c.tongue.visible = pant > .08;
  applyQuad(c, P);
}
export function animateCritter(c, dt, st = {}) {
  pxRig(c.root); // animals wear the characters' pixel shading too (render.js)
  switch (c.kind) {
    case 'sheep': { const P = critterQuad(c, dt, st, { walk: 8, run: 13, amp: .5, knee: .7, grazeX: .45, grazeN: .85 }); P.tY = Math.sin(c.t * 4) * .3; applyQuad(c, P); break; }
    case 'goat': { const P = critterQuad(c, dt, st, { walk: 8, run: 14, amp: .55, knee: .8, grazeX: .45, grazeN: 1.25 }); P.tY = Math.sin(c.t * 6) * .4; applyQuad(c, P); break; }
    case 'deer': { const P = critterQuad(c, dt, st, { walk: 6.5, run: 11, amp: .55, ampRun: .95, knee: 1.1, grazeX: .35, grazeN: 1.75 }); P.tX = st.moving && (st.speed ?? 1) > .75 ? .9 : 0; applyQuad(c, P); break; }
    case 'dog': animDog(c, dt, st); break;
    case 'chicken': case 'gull': animBird(c, dt, st); break;
    case 'fish': animFish(c, dt, st); break;
  }
}
export const CRITTERS = {
  sheep: { make: makeSheep, height: .95 },
  goat: { make: makeGoat, height: 1.05 },
  deer: { make: makeDeer, height: 1.75 },
  gull: { make: makeGull, height: .4, flying: true },
  fish: { make: makeFish, height: .4, water: true },
  dog: { make: makeDog, height: .9 },
  chicken: { make: makeChicken, height: .5 },
};

// A wheeling flock of gulls (ambient sky dressing): put f.root anywhere, call animateFlock every frame.
export function makeFlock(n = 6, radius = 6, alt = 9) {
  const root = new THREE.Group(), birds = [];
  for (let i = 0; i < n; i++) {
    const b = makeGull(); b.flyH = 0; b.fw = 1; b.flapT = Math.random() * 4;
    b.orbit = { a: i / n * TAU + Math.random() * .4, r: radius * (.6 + Math.random() * .5), y: alt + (Math.random() - .5) * 2.5, w: .35 + Math.random() * .15 };
    root.add(b.root); birds.push(b);
  }
  return { root, birds };
}
export function animateFlock(f, dt) {
  for (const b of f.birds) {
    const o = b.orbit; o.a += o.w * dt;
    b.root.position.set(Math.cos(o.a) * o.r, o.y + Math.sin(o.a * 2) * .4, Math.sin(o.a) * o.r);
    b.root.rotation.y = -o.a; // tangent of the circle (counter-clockwise from above)
    animateCritter(b, dt, { fly: true, moving: true });
  }
}
