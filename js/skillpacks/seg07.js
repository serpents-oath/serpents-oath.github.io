// Skill rework (v31), segment 7 pack (levels 151-180, ultimate VII Atlas Unbound): the authored look, sound and icon of
// skill_037-042, the side skill skill_079 and the ultimate skill_091. Mechanics come from the data (js/skilldata/seg07.js)
// through runStd (skillstd.js); every piece is a kit object owned by the cast, or (a status's mark on a foe) an unowned
// piece that ends with that status, so a cancelled cast leaves nothing behind.
//
// This file also holds the small drawing library segments 7-9 share (exported as SK3, used by seg08.js and seg09.js):
// cached pixel textures painted with the icons' Px painter, flat ground decals, billboards, voxel models laid flat or facing
// the camera, glowing columns, and a hook on her damage() for guards, barriers and parries (see "for the merge" in the
// batch report: a shared version of these belongs in skillkit.js / entities.js).
import * as THREE from '../three.module.min.js';
import { runStd, resolveHit } from '../skillstd.js';
import { voxel, setOpacity, shadeHex } from '../skillkit.js';
import { pxGlow } from '../pxfx.js';
import { Px } from '../weapons.js';
import { audio } from '../audio.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en) => ({ he, en });
// ------------------------------------------------------------------------------------------------ the shared library
const play = (n, vol = 1.1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const off = (P, f, d, y = 0) => ({ x: P.x + Math.sin(f) * d, y: (P.y ?? 0) + y, z: P.z + Math.cos(f) * d });
const flatD = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (q) => 1 - (1 - q) ** 3;
const clamp01 = (q) => Math.max(0, Math.min(1, q));
const PLANE = new THREE.PlaneGeometry(1, 1), BOX = new THREE.BoxGeometry(1, 1, 1);
// a mask drawn as its left half, centre column last: mirrored into the whole row
const sym = (rows) => rows.map((r) => r + [...r.slice(0, -1)].reverse().join(''));
// a cached pixel texture painted with the icons' painter (weapons.js Px: p, rect, line, disk, ring, poly), hard alpha
const TX = new Map();
function tex(key, n, draw) {
  let t = TX.get(key); if (t) return t;
  const d = new Px(n); draw(d, n); d.hard();
  t = new THREE.CanvasTexture(d.c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  TX.set(key, t); return t;
}
// sparks / chips through the game's own particle pool (outside the kit's budget)
const spark = (c, P, n, o) => c.g.fx?.spawn?.(V3(P.x, P.y, P.z), n, o);
// a decal laid on the ground. o: r | w, l (metres), rot (texture top toward ground angle rot - PI), life, grow (share of the
// life it takes to open), g0 (start scale), fade (share at the end), op, add (additive), lift, spin (rad/s), y (a fixed height:
// a disc in the air), follow() (a moving point), raw (unowned: outlives the cast), upd(e, k, dt, mesh)
function flat(c, t, pos, o = {}) {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, opacity: o.op ?? 1, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.material.userData.own = true; m.rotation.x = -PI / 2; m.rotation.z = o.rot ?? 0; m.renderOrder = o.order ?? 5;
  const K = c.kit.raw; let P = pos;
  const place = () => m.position.set(P.x, (o.y ?? K.ground(P.x, P.z, P.y)) + (o.lift ?? .06), P.z); place();
  const W = o.w ?? (o.r ?? 1) * 2, H = o.l ?? (o.r ?? 1) * 2, op = o.op ?? 1, grow = o.grow ?? 0, g0 = o.g0 ?? .4, fade = o.fade ?? .3;
  m.scale.set(W * (grow ? g0 : 1), H * (grow ? g0 : 1), 1);
  const upd = (e, k, dt) => {
    const q = grow ? clamp01(k / grow) : 1, s = g0 + (1 - g0) * ease(q);
    m.scale.set(W * (grow ? s : 1), H * (grow ? s : 1), 1);
    m.material.opacity = op * (k > 1 - fade ? (1 - k) / fade : 1);
    if (o.spin) m.rotation.z += o.spin * dt;
    if (o.follow) { const q2 = o.follow(); if (!q2) return false; P = q2; place(); }
    return o.upd?.(e, k, dt, m);
  };
  return o.raw ? K.add(m, o.life ?? 1, upd) : c.kit.add(m, o.life ?? 1, upd);
}
// a camera-facing sprite of a pixel texture. o: size, ax (width / height), rot, life, op, fade, add, raw, upd(e, k, dt, s)
function sprite(c, t, pos, o = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, fog: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.material.userData.own = true; s.renderOrder = o.order ?? 20; const sz = o.size ?? 1; s.scale.set(sz * (o.ax ?? 1), sz, 1); s.position.set(pos.x, pos.y, pos.z); s.material.rotation = o.rot ?? 0;
  const fade = o.fade ?? .3, upd = (e, k, dt) => { s.material.opacity = (o.op ?? 1) * (k > 1 - fade ? (1 - k) / fade : 1); return o.upd?.(e, k, dt, s); };
  return o.raw ? c.kit.raw.add(s, o.life ?? 1, upd) : c.kit.add(s, o.life ?? 1, upd);
}
// a voxel model facing the camera, turned in its own plane by o.rot; upd(e, k, dt, grp)
function bill(c, rows, pal, pos, o = {}, life = 1, upd) {
  const grp = voxel(rows, pal, o); grp.position.set(pos.x, pos.y, pos.z);
  return c.kit.add(grp, life, (e, k, dt, cam) => { if (cam) { grp.quaternion.copy(cam.quaternion); grp.rotateZ(o.rot || 0); } return upd?.(e, k, dt, grp, cam); });
}
// a voxel model laid flat (seen from above), its mask's right (+x) pointing along ground angle `yaw` (sin, cos);
// upd(e, k, dt, holder, model)
function lay(c, rows, pal, pos, o = {}, life = 1, upd) {
  const inner = voxel(rows, pal, o), grp = new THREE.Group(); inner.rotation.x = -PI / 2; grp.add(inner);
  grp.position.set(pos.x, pos.y, pos.z); grp.rotation.y = (o.yaw ?? 0) - PI / 2; grp.userData.mats = inner.userData.mats;
  return c.kit.add(grp, life, (e, k, dt) => upd?.(e, k, dt, grp, inner));
}
const yawTo = (grp, a) => { grp.rotation.y = a - PI / 2; };
// a glowing column (a pillar of fire, a cage bar): grows from the ground. o: color, w, h, life, rise (share), op, y
function column(c, pos, o = {}) {
  const m = new THREE.Mesh(BOX, pxGlow(o.color || '#ffffff', o.op ?? .85)); m.renderOrder = o.order ?? 7;
  const gy = o.y ?? c.kit.raw.ground(pos.x, pos.z, pos.y), w = o.w ?? .5, h = o.h ?? 3, rise = o.rise ?? .25, op = o.op ?? .85;
  m.scale.set(w, .01, w); m.position.set(pos.x, gy, pos.z);
  return c.kit.add(m, o.life ?? .8, (e, k, dt) => {
    const q = ease(clamp01(k / rise)), hh = h * q * (k > .7 ? 1 - (k - .7) / .3 * .5 : 1), ww = w * (k > .6 ? 1 - (k - .6) / .4 : 1);
    m.scale.set(Math.max(.01, ww), Math.max(.01, hh), Math.max(.01, ww)); m.position.y = gy + hh / 2; m.material.opacity = op * (k > .6 ? (1 - k) / .4 : 1);
    return o.upd?.(e, k, dt, m);
  });
}
// a point beyond `P` as her camera looks (it shows above her on the screen, never over her body), `d` metres, `y` up
const _cd = new THREE.Vector3();
function behind(cam, P, d, y) {
  let fx = 0, fz = 1; if (cam) { cam.getWorldDirection(_cd); const n = Math.hypot(_cd.x, _cd.z) || 1; fx = _cd.x / n; fz = _cd.z / n; }
  return { x: P.x + fx * d, y: P.y + y, z: P.z + fz * d };
}
// the blessing of cast c is still running
const buffOn = (c) => c.core.activeBuffs().some((b) => b.id === c.id);
// a status this cast put on foe f (its burn, poison...)
const statusOf = (c, f, kind) => c.core.statusOn(f, kind).find((s) => s.id === c.id);
// her damage() with guards in front of it (installed once per Player): each guard(amount, from, o) may return
// { swallow: 'blocked' | true } (the blow never lands), { amount } (a smaller blow goes on); after(result, amount) hears what
// happened. Guards are { id, before, after, until } and drop themselves when their time is up.
function guards(g) {
  const p = g.player; if (!p) return [];
  if (!p._sk3Guards) {
    p._sk3Guards = [];
    const d0 = p.damage;
    p.damage = function (amount, from, o = {}) {
      const list = p._sk3Guards, now = g.time;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].until <= now || list[i].dead?.()) list.splice(i, 1);
      if (!list.length || p.dead || g.godmode || p.inv > 0) return d0.call(p, amount, from, o);
      const graced = !o.pierce && !o.tick && (p.hurtUntil ?? -1) - now > 0;
      let amt = amount;
      if (!graced) for (const gd of [...list]) { const r = gd.before?.(amt, from, o); if (r?.swallow) return r.swallow; if (r?.amount != null) amt = r.amount; }
      const res = d0.call(p, amt, from, o);
      if (!graced) for (const gd of [...list]) gd.after?.(res, amt, from, o);
      return res;
    };
  }
  return p._sk3Guards;
}
export const SK3 = { behind, play, V3, at, off, flatD, ease, clamp01, sym, tex, spark, flat, sprite, bill, lay, yawTo, column, buffOn, statusOf, guards, PLANE, BOX, PI, TAU, L };

// ------------------------------------------------------------------------------------------------ textures and masks
// Dragonheart: a dragon heart between two membrane wings, horned; ember scales in a ring
const DHEART = sym([
  'W........H..', 'WW.......HH.', '.WWw....RRR.', '.WwwW..RLLRR', '..WwwWRLYLRR', '..WwwwRLLRRR', '...WwwRRRRRR', '...WwWRRRRRR',
  '....W.RRRRRR', '.......RRRRR', '........RRRR', '.........RRR', '..........RR', '...........R',
]);
const DHEART_PAL = { W: '#5a1010', w: '#c83a2a', H: '#ffcf5a', R: '#e0302a', L: '#ff8a5a', Y: '#ffe9a0' };
const tDhSigil = () => tex('sk3_dh_sigil', 96, (d) => {
  d.ring(48, 48, 46, '#5a1010', 0, TAU, 2); d.ring(48, 48, 42, '#ffcf5a');
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; d.disk(48 + Math.cos(a) * 44, 48 + Math.sin(a) * 44, 1.2, i % 2 ? '#ff8a3a' : '#ffcf5a'); }
  for (const s of [-1, 1]) {
    d.poly([[48 + s * 12, 40], [48 + s * 40, 20], [48 + s * 36, 34], [48 + s * 41, 42], [48 + s * 33, 48], [48 + s * 36, 58], [48 + s * 22, 54]], '#a82a1e');
    for (const [x, y] of [[40, 20], [41, 42], [36, 58]]) d.line(48 + s * 12, 40, 48 + s * x, y, '#5a1010');
    d.poly([[48 + s * 7, 34], [48 + s * 12, 14], [48 + s * 11, 32]], '#ffcf5a');
  }
  d.disk(41, 42, 10, '#e0302a'); d.disk(55, 42, 10, '#e0302a'); d.poly([[31, 46], [65, 46], [48, 74]], '#e0302a');
  d.disk(39, 39, 3.5, '#ff8a5a'); d.p(38, 37, '#ffe9a0'); d.line(48, 36, 48, 62, '#8a1a14'); d.line(42, 50, 54, 50, '#8a1a14');
});
const tScaleRing = () => tex('sk3_scale_ring', 64, (d) => {
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = 32 + Math.cos(a) * 27, y = 32 + Math.sin(a) * 27; d.disk(x, y, 3, i % 2 ? '#ff8a3a' : '#ffcf5a'); d.disk(x + Math.cos(a) * 1.5, y + Math.sin(a) * 1.5, 1.5, '#c8281e'); }
});
// Ruinous Uppercut: a jagged pillar-arc (rising, seen from the front), a stone pillar, a six-armed jagged ground star
const JAGARC = [
  '.......W..', '......WY..', '.....WYO..', '....WYO.W.', '....YO.WY.', '...WYO.YO.', '...YO..WYO', '..WYO...YO',
  '..YO....WY', '.WYO....YO', '.YO......Y', 'WYO.......', 'YO........', 'O.........',
];
const JAGARC_PAL = { W: '#fff6d8', Y: '#ffd890', O: '#c88a48' };
const SPILLAR = [
  '..SSS..', '.SLLMS.', 'SLLMMMS', 'SLMMMDS', '.SLMMS.', 'SLLMMDS', 'SLMMMDS', '.SLMDS.', 'SLLMMDS', 'SLMMDDS', 'SSLMMDS', 'SSSSSSS',
];
const SPILLAR_PAL = { S: '#5a4632', L: '#d8c09a', M: '#a08868', D: '#6e5a42' };
const tJagStar = () => tex('sk3_jagstar', 64, (d) => {
  for (let i = 0; i < 6; i++) {
    let a = i / 6 * TAU + .3, x = 32, y = 32; const len = 26 - (i % 2) * 6;
    for (let k = 0; k < len; k++) { a += (k % 4 === 0 ? (i % 2 ? .35 : -.35) : 0); x += Math.cos(a); y += Math.sin(a); d.p(x, y, '#1a120c'); d.p(x + 1, y, k < len * .6 ? '#ffd890' : '#a08868'); if (k < 8) d.p(x, y + 1, '#1a120c'); }
  }
  d.disk(32, 32, 4, '#1a120c'); d.disk(32, 32, 2, '#ffd890');
});
// Lightning Step: a hollow rectangle with scan lines (her broken image) and a forked bolt laid along the path
const tLsRect = () => tex('sk3_ls_rect', 16, (d) => { d.rect(0, 0, 16, 16, '#bfe4ff'); d.rect(2, 2, 12, 12, 'rgba(0,0,0,0)'); d.x.clearRect(2, 2, 12, 12); for (let y = 3; y < 13; y += 3) d.rect(3, y, 10, 1, '#ffffff'); });
const tLsBolt = () => tex('sk3_ls_bolt', 64, (d) => {
  let x = 32; const pts = [];
  for (let y = 0; y <= 64; y += 6) { pts.push([x, y]); x = 32 + ((y / 6) % 2 ? 9 : -9) + (y % 12 === 0 ? 3 : -2); }
  for (let i = 0; i < pts.length - 1; i++) { d.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#5a8aff', 4); }
  for (let i = 0; i < pts.length - 1; i++) { d.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#ffffff', 2); }
  for (const [i, s] of [[2, 1], [5, -1], [8, 1]]) { const [px, py] = pts[i]; d.line(px, py, px + s * 14, py + 7, '#bfe4ff'); d.line(px + s * 14, py + 7, px + s * 18, py + 14, '#bfe4ff'); }
});
const tLsFork = () => tex('sk3_ls_fork', 32, (d) => {
  const pts = [[16, 0], [12, 8], [19, 13], [13, 21], [17, 26], [15, 32]];
  for (let i = 0; i < pts.length - 1; i++) d.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#7aa8ff', 3);
  for (let i = 0; i < pts.length - 1; i++) d.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#ffffff');
  d.line(19, 13, 27, 17, '#bfe4ff'); d.line(13, 21, 5, 24, '#bfe4ff');
});
// Frostfall Field: an icicle, a crystal marker, a six-armed frost sigil, a wisp, the field's crystal edge
const ICICLE = ['.WW.', 'WLLB', 'WLLB', '.LB.', '.LB.', '.LB.', '.L..', '.B..'];
const ICICLE_PAL = { W: '#ffffff', L: '#bff0ff', B: '#6ab8e0' };
const CRYST = ['..W..', '.WLB.', '.WLB.', 'WLLBB', '.LLB.'];
const tFlake = () => tex('sk3_ff_flake', 96, (d) => {
  d.ring(48, 48, 46, '#6ab8e0'); d.ring(48, 48, 44, '#e8fbff'); d.ring(48, 48, 30, '#6ab8e0');
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, cx = Math.cos(a), sx = Math.sin(a);
    d.line(48, 48, 48 + cx * 42, 48 + sx * 42, '#bff0ff', 2);
    for (const r of [16, 26, 34]) { const L2 = r === 26 ? 8 : 5; for (const s of [-1, 1]) { const b = a + s * .75; d.line(48 + cx * r, 48 + sx * r, 48 + cx * r + Math.cos(b) * L2, 48 + sx * r + Math.sin(b) * L2, '#e8fbff'); } }
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6; d.poly([[48 + Math.cos(a) * 38, 48 + Math.sin(a) * 38], [48 + Math.cos(a + .08) * 33, 48 + Math.sin(a + .08) * 33], [48 + Math.cos(a - .08) * 33, 48 + Math.sin(a - .08) * 33]], '#ffffff'); }
  d.disk(48, 48, 5, '#ffffff'); d.disk(48, 48, 3, '#bff0ff');
});
const tFrostCrack = () => tex('sk3_ff_crack', 64, (d) => {
  for (let i = 0; i < 12; i++) { let a = i / 12 * TAU, x = 32 + Math.cos(a) * 14, y = 32 + Math.sin(a) * 14; for (let k = 0; k < 14; k++) { a += (k % 3 ? .12 : -.2); x += Math.cos(a); y += Math.sin(a); d.p(x, y, k < 7 ? '#ffffff' : '#9ad8f0'); } }
});
const tWisp = () => tex('sk3_ff_wisp', 32, (d) => { d.ring(16, 16, 12, '#e8fbff', PI * .1, PI * .9, 2); d.ring(16, 16, 8, '#bff0ff', PI * .3, PI * 1.1); d.p(28, 18, '#ffffff'); });
const tFrostEdge = () => tex('sk3_ff_edge', 96, (d) => {
  d.ring(48, 48, 46, '#6ab8e0'); d.ring(48, 48, 45, '#bff0ff');
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, x = 48 + Math.cos(a) * 45, y = 48 + Math.sin(a) * 45; d.poly([[x + Math.cos(a) * 3, y + Math.sin(a) * 3], [x + Math.cos(a + 1.6) * 2, y + Math.sin(a + 1.6) * 2], [x - Math.cos(a) * 2, y - Math.sin(a) * 2], [x + Math.cos(a - 1.6) * 2, y + Math.sin(a - 1.6) * 2]], i % 2 ? '#ffffff' : '#bff0ff'); }
});
// Infernal Brand: the red seal with three ember horns (voxel, and as a ground decal), a flame tongue
const BRAND = sym([
  '..H....H', '..HH...H', '...HH..H', '....RRRR', '..RRRDDD', '.RRDDDDY', '.RDDDYDY', 'RRDDDDDY', 'RDDYYYYY', 'RRDDDDDY', '.RDDDYDY', '.RRDDDDY', '..RRRDDD', '....RRRR',
]);
const BRAND_PAL = { H: '#ffb030', R: '#c8201a', D: '#3a0806', Y: '#ff8a3a' };
const tBrandSeal = () => tex('sk3_ib_seal', 64, (d) => {
  d.ring(32, 34, 20, '#c8201a', 0, TAU, 3); d.ring(32, 34, 15, '#ff8a3a'); d.ring(32, 34, 23, '#3a0806');
  for (const [a, L2] of [[-PI / 2, 14], [-PI / 2 - .7, 11], [-PI / 2 + .7, 11]]) { const x = 32 + Math.cos(a) * 21, y = 34 + Math.sin(a) * 21; d.poly([[x - 3, y + 2], [x + Math.cos(a) * L2, y + Math.sin(a) * L2], [x + 3, y + 2]], '#ffb030'); }
  d.line(32, 24, 32, 44, '#ff8a3a', 2); d.line(24, 34, 40, 34, '#ff8a3a', 2); d.ring(32, 34, 5, '#ffe06a');
});
const tFlame = () => tex('sk3_flame', 16, (d) => { d.poly([[8, 0], [13, 9], [12, 14], [8, 16], [4, 14], [3, 9]], '#ff6a1a'); d.poly([[8, 5], [11, 11], [8, 15], [5, 11]], '#ffd24a'); d.disk(8, 12, 1.5, '#fff6c0'); });
// Celestial Rake: a blade streak (laid along a star edge), a constellation node, the closed star
const tRakeLine = () => tex('sk3_cr_line', 32, (d) => { d.poly([[16, 0], [19, 6], [18, 26], [16, 32], [14, 26], [13, 6]], '#ffcf5a'); d.poly([[16, 1], [17, 8], [17, 24], [16, 31], [15, 24], [15, 8]], '#fff6d8'); });
const tNode = () => tex('sk3_cr_node', 16, (d) => { d.line(8, 0, 8, 16, '#fff2c0'); d.line(0, 8, 16, 8, '#fff2c0'); d.disk(8, 8, 2.5, '#ffffff'); d.p(4, 4, '#bfd8ff'); d.p(12, 12, '#bfd8ff'); d.p(12, 4, '#bfd8ff'); d.p(4, 12, '#bfd8ff'); });
const tStar5 = () => tex('sk3_cr_star', 96, (d) => {
  const V = [...Array(5)].map((_, j) => [48 + Math.sin(j * TAU / 5) * 40, 48 - Math.cos(j * TAU / 5) * 40]);
  d.ring(48, 48, 44, '#ffcf5a', 0, TAU, 2); d.ring(48, 48, 40, '#fff2c0');
  for (let j = 0; j < 5; j++) { const a = V[j], b = V[(j + 2) % 5]; d.line(a[0], a[1], b[0], b[1], '#ffcf5a', 3); d.line(a[0], a[1], b[0], b[1], '#ffffff'); }
  for (const [x, y] of V) { d.disk(x, y, 3.5, '#ffffff'); d.disk(x, y, 1.5, '#bfd8ff'); }
});
// Dragon's Afterimage: a dragon head and a body segment, laid flat (pointing +x); a three-line claw mark
const DHEAD = [
  '....HH.......', '..SSSHHH.....', '.SLLLSSSSS...', 'SLLELLLLLSST.', 'SLLLLLLLLLLTT', 'SMMMMMMMMMTT.', '.SMMMSSSSS...', '..SSSWW......', '....W.W......',
];
const DSEG = ['...HH...', '.SSHSS..', 'SLLLLMSS', 'SMMMMMS.', '.SSSSS..'];
const tClaw = () => tex('sk3_da_claw', 32, (d) => { for (const o of [-8, 0, 8]) { d.line(6 + o * .2, 4, 16 + o, 28, '#ffffff', 2); d.line(7 + o * .2, 4, 17 + o, 28, '#ffe0a0'); } });
// Atlas Unbound: a titan's stone arm (fist down), a boulder, the diamond fracture, its outline, a trench
const ARM = [
  '...DSSSSSSD...', '...SLLLLLLS...', '...SLMMMMLS...', '...SLMMMMLS...', '...SLMMMMLS...', '...SLMMMDLS...', '...SLMMMMLS...', '...SLMMMMLS...',
  '..DGGRGGRGGD..', '..DGGGGGGGGD..', '..SLMMMMMMLS..', '.DSLLLLLLLLSD.', '.SLLMMMMMMMLS.', 'SLLMMMMMMMMMLS', 'SLTTTTTTTMLLLS', 'STTTTTTTTTLLLS',
  'SDTTTTTTTDMLLS', 'SLLDLLDLLDLLLS', 'SMMDMMDMMDMMMS', 'DKKDKKDKKDKKKD', '.DD.DD.DD.DDD.',
];
const ARM_PAL = { S: '#5e4a34', M: '#8e7656', L: '#bca07a', D: '#241810', G: '#d89a28', R: '#fff0a0', T: '#7a6248', K: '#e8d8b0' };
const BOULDER = ['..SSSS..', '.SLLLMS.', 'SLLMMMDS', 'SLMMMMDS', 'SMMMMDDS', '.SMDDDS.', '..SSSS..'];
const BOULDER_PAL = { S: '#3e3024', L: '#b8a080', M: '#8a7458', D: '#5e4c3a' };
const tDiamond = () => tex('sk3_au_diamond', 128, (d) => {
  const D = (r, col, w) => { const q = [[64, 64 - r], [64 + r, 64], [64, 64 + r], [64 - r, 64]]; for (let i = 0; i < 4; i++) d.line(q[i][0], q[i][1], q[(i + 1) % 4][0], q[(i + 1) % 4][1], col, w); };
  D(62, '#5a3a14', 3); D(60, '#ffcf5a', 2); D(54, '#ffe9a0', 1);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; d.disk(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60, 3, '#fff6c0'); }
});
const tDiamondFrac = () => tex('sk3_au_frac', 128, (d) => {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const D = (r, col, w) => { const q = [[64, 64 - r], [64 + r, 64], [64, 64 + r], [64 - r, 64]]; for (let i = 0; i < 4; i++) { let [x, y] = q[i]; const [X, Y] = q[(i + 1) % 4], n = 24; for (let k = 1; k <= n; k++) { const nx = q[i][0] + (X - q[i][0]) * k / n + (k < n ? (rnd() - .5) * 3 : 0), ny = q[i][1] + (Y - q[i][1]) * k / n + (k < n ? (rnd() - .5) * 3 : 0); d.line(x, y, nx, ny, col, w); x = nx; y = ny; } } };
  D(62, '#140c06', 4); D(60, '#ffcf5a', 2); D(40, '#140c06', 3); D(39, '#ffb030', 1); D(20, '#140c06', 3); D(19, '#ffe9a0', 1);
  for (let i = 0; i < 16; i++) { let a = i / 16 * TAU + rnd() * .2, x = 64, y = 64; const len = 30 + rnd() * 30; for (let k = 0; k < len; k++) { a += (rnd() - .5) * .45; x += Math.cos(a); y += Math.sin(a); d.p(x, y, '#140c06'); d.p(x + 1, y, k < len * .55 ? '#ffcf5a' : '#8a6a3a'); } }
  d.disk(64, 64, 7, '#140c06'); d.disk(64, 64, 4, '#fff6c0');
});
const tTrench = () => tex('sk3_au_trench', 64, (d) => {
  let x = 32;
  for (let y = 0; y < 64; y++) { x += (y % 5 === 0 ? (y % 10 ? 2 : -2) : 0); const w = 3 + (y / 64) * 7; d.rect(x - w, y, w * 2, 1, '#2a1c10'); d.rect(x - w + 1, y, 2, 1, '#bca07a'); if (y % 7 === 0) d.rect(x + w - 1, y, 3, 1, '#ffcf5a'); }
});

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Dragonheart Overdrive: a dragon-heart sigil burns under her, a winged heart beats three times behind her back; each
  //      beat throws a ring of ember scales and sparks run down her arms; a slow ember pulse while the blessing holds
  skill_037: {
    run(c) {
      const p = c.p, dur = c.e.buff.dur;
      play('sfx_037_beat', 1.1);
      flat(c, tDhSigil(), p.pos, { r: 1.9, life: 1.7, grow: .15, fade: .35, op: .95, follow: () => p.pos, rot: p.facing + PI });
      const heart = voxel(DHEART, DHEART_PAL, { px: .062, depth: 2, outline: '#1a0404', opacity: .6 });
      c.kit.add(heart, 1.6, (e, k, dt, cam) => {
        const t = e.t, P = behind(cam, p.pos, .9, 2.5 + (p.lift || 0)); heart.position.set(P.x, P.y, P.z); if (cam) heart.quaternion.copy(cam.quaternion);
        let s = t < .12 ? t / .12 : 1; for (const b of [.12, .45, .78]) { const u = t - b; if (u > 0 && u < .18) s *= 1 + .28 * Math.sin(u / .18 * PI); }
        heart.scale.setScalar(s); setOpacity(heart, t < 1.15 ? .62 : Math.max(0, .62 * (1 - (t - 1.15) / .45)));
      });
      [.12, .45, .78].forEach((b, i) => c.at(b, null, () => {
        flat(c, tScaleRing(), p.pos, { r: .8, life: .5, op: .95, upd: (e, k, dt, m) => { const r = .8 + k * (1.7 + i * .4); m.scale.set(r * 2, r * 2, 1); } , follow: () => p.pos, fade: .5 });
        for (const s of [-1, 1]) spark(c, at(p, p.facing + s * PI / 2, .35, 1.15), 4, { colors: ['#ff8a3a', '#ffcf5a', '#e0302a'], speed: 1.6, gravity: 4, life: .4, size: .08 });
        if (i) play('sfx_037_pulse', .7 + i * .15);
      }));
      // while it holds: a capped ember pulse every second, sparks on her arms
      let next = 1.4;
      c.kit.add(null, dur, (e) => {
        if (!buffOn(c)) return false;
        if (e.t >= next) { next += 1; flat(c, tScaleRing(), p.pos, { r: .6, life: .45, op: .45, follow: () => p.pos, upd: (e2, k, dt, m) => { const r = .6 + k * 1.1; m.scale.set(r * 2, r * 2, 1); } }); }
        if (Math.random() < .12) { const s = Math.random() < .5 ? 1 : -1; spark(c, at(p, p.facing + s * PI / 2, .33, 1 + Math.random() * .3), 1, { colors: ['#ff8a3a', '#ffcf5a'], speed: .4, gravity: -1, life: .35, size: .06 }); }
      });
      runStd(c, { buffAt: .12, tail: dur + .1 });
    },
    icon(d) {
      for (const s of [-1, 1]) { d.poly([[12 + s * 3, 11], [12 + s * 11, 4], [12 + s * 10, 10], [12 + s * 11, 15], [12 + s * 5, 15]], '#a82a1e'); d.line(12 + s * 3, 11, 12 + s * 11, 4, '#5a1010'); }
      d.disk(9.5, 11, 4, '#e0302a'); d.disk(14.5, 11, 4, '#e0302a'); d.poly([[5.5, 12], [18.5, 12], [12, 21]], '#e0302a');
      d.disk(9, 10, 1.5, '#ffb08a'); d.poly([[9, 8], [8, 2], [11, 7]], '#ffcf5a'); d.poly([[15, 8], [16, 2], [13, 7]], '#ffcf5a');
      for (const [x, y] of [[3, 19], [21, 19], [12, 23]]) d.p(x, y, '#ffcf5a');
    },
    sfx: {
      sfx_037_beat: { rv: .5, f(A, t) { for (const [dt, v] of [[.12, .9], [.45, 1], [.78, 1.1]]) { A.tone(t + dt, { fc: [[0, 70], [.14, 38]], a: .004, d: .16, v: .55 * v }); A.nz(t + dt, { buf: 'brown', type: 'lowpass', f: 300, d: .12, v: .5 * v }); } A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.9, 140]], a: .2, h: .3, d: .4, v: .07, filt: ['lowpass', 500, 2] }); A.crk(t + .1, .9, [30, 90], .14, 3500); } },
      sfx_037_pulse: { rv: .3, gap: .1, f(A, t) { A.crinkle(t, .2, .2, 3000, 1.5); A.tone(t, { w: 'triangle', fc: [[0, 520], [.15, 780]], d: .12, v: .05 }); } },
    },
  },

  // ---- Ruinous Uppercut: cracks run in toward the spot; a jagged pillar-arc rips upward through the foe, a stone pillar
  //      shoots out of the ground under it, chips fly high, a six-armed crack star stays
  skill_038: {
    run(c) {
      const p = c.p;
      play('sfx_038_scrape', .9);
      runStd(c, {
        windup(c) {
          const P = at(p, p.facing, 1.5, 0);
          flat(c, tJagStar(), P, { r: 1.3, life: .42, grow: .9, g0: 1.6, op: .55, rot: p.facing, upd: (e, k, dt, m) => { const s = 2.6 * (1.6 - k * .9); m.scale.set(s, s, 1); } });
          spark(c, at(p, p.facing, .6, .3), 5, { colors: ['#c8a878', '#8a7058'], speed: 1.2, gravity: 6, life: .4, size: .08 });
        },
        impact(c, h, ctr, foes) {
          const tg = foes[0], P = tg ? { x: tg.pos.x, y: tg.pos.y, z: tg.pos.z } : at(p, p.facing, 1.6, 0), gy = c.kit.raw.ground(P.x, P.z, P.y);
          // the stone pillar out of the ground, the arc through the foe
          const B = off(P, p.facing, .7);
          bill(c, SPILLAR, SPILLAR_PAL, { x: B.x, y: gy, z: B.z }, { px: .12, depth: 3, outline: '#1a120c', opacity: .8 }, .5, (e, k, dt, grp) => { const q = ease(clamp01(e.t / .08)); grp.scale.set(1, Math.max(.05, q), 1); grp.position.y = gy + .7 * q - (k > .5 ? (k - .5) * 2.4 : 0); setOpacity(grp, .8 * (k > .6 ? (1 - k) / .4 : 1)); if (k > .55 && !e.crumb) { e.crumb = 1; c.kit.debris({ x: B.x, y: gy + .6, z: B.z }, { n: 4, colors: ['#a08868', '#d8c09a'], size: .14, speed: 1.4, up: 2.5, life: .5 }); } });
          const M = { x: (p.pos.x + P.x) / 2, y: gy, z: (p.pos.z + P.z) / 2 };
          bill(c, JAGARC, JAGARC_PAL, { x: M.x, y: gy + 1, z: M.z }, { px: .21, depth: 1, outline: '#3a2410', rot: .2 }, .3, (e, k, dt, grp) => { grp.position.y = gy + 1 + k * 1.8; grp.scale.setScalar(.85 + k * .35); setOpacity(grp, 1 - k * k); });
          flat(c, tJagStar(), P, { r: 2.1, life: 1.6, grow: .06, g0: .3, fade: .4, rot: p.facing });
          flat(c, tJagStar(), M, { r: 1.1, life: .9, grow: .1, g0: .3, fade: .5, rot: p.facing + 1 });
          c.kit.shock(P, { color: '#ffd890', r0: .3, r1: 2.1, life: .32 });
          c.kit.flash({ x: P.x, y: gy + 1.9, z: P.z }, { color: '#ffe9c0', r: 1.3, life: .14 });
          c.kit.debris({ x: P.x, y: gy + .4, z: P.z }, { n: 6, colors: ['#a08868', '#d8c09a', '#5a4632'], size: .17, speed: 1.6, up: 10, life: 1.2, gravity: 20 });
          play('sfx_038_hit'); if (tg) { c.g.hitstop?.(.06); c.g.shake?.(.2); }
        },
      });
    },
    icon(d) {
      d.rect(2, 20, 20, 3, '#5a4632'); d.poly([[8, 21], [9, 10], [11, 8], [14, 9], [15, 21]], '#a08868'); d.line(10, 11, 10, 20, '#d8c09a'); d.line(13, 12, 14, 20, '#6e5a42');
      d.line(5, 21, 19, 2, '#ffd890', 2); d.line(6, 21, 20, 2, '#fff6d8'); d.line(17, 7, 21, 9, '#fff6d8'); d.line(13, 12, 17, 13, '#ffd890');
      for (const [x, y] of [[4, 6], [7, 3], [20, 15]]) d.rect(x, y, 2, 2, '#a08868');
    },
    sfx: {
      sfx_038_scrape: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 300], [.4, 1400]], a: .2, d: .15, v: .35 }); A.crk(t, .38, [20, 80], .2, 1200, 'bandpass', 1); } },
      sfx_038_hit: { rv: .35, f(A, t) { A.tone(t, { fc: [[0, 120], [.2, 40]], a: .002, d: .25, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [.3, 300]], d: .3, v: 1 }); A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 600], [.25, 3200]], a: .01, d: .2, v: .35 }); A.crk(t, .3, [90, 10], .35, 2200, 'bandpass', 1); } },
    },
  },

  // ---- Lightning Step: her image breaks into blue-white rectangles, she streaks through the line (strikes on what she
  //      crosses), a forked bolt is stitched on the ground along her path and snaps with static where she reassembles
  skill_039: {
    run(c) {
      const p = c.p; let start = null, lastImg = -1;
      runStd(c, {
        dashStart(c) {
          start = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          play('sfx_039_zap', 1);
          for (let i = 0; i < 4; i++) sprite(c, tLsRect(), { x: p.pos.x + (Math.random() - .5) * .4, y: p.pos.y + .4 + i * .42, z: p.pos.z + (Math.random() - .5) * .4 }, { size: .5 - i * .05, ax: 1.3 - (i % 2) * .5, life: .3, add: true, upd: (e, k, dt, s) => { s.position.y += dt * (i - 1.5) * .8; s.position.x += dt * (i % 2 ? 1 : -1); } });
          c.kit.afterimage(p.rig, { color: '#bfe4ff', op: .6, life: .3 });
          c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#bfe4ff', r: 1.2, life: .12 });
        },
        dashStep(c, pos) {
          if (c.t - lastImg > .045) { lastImg = c.t; c.kit.afterimage(p.rig, { color: '#9fd0ff', op: .4, life: .2 }); }
          spark(c, { x: pos.x, y: pos.y + .9, z: pos.z }, 1, { colors: ['#ffffff', '#bfe4ff'], speed: 2, gravity: 0, life: .15, size: .06 });
        },
        dashEnd(c, pos) {
          const s = start || pos, dx = pos.x - s.x, dz = pos.z - s.z, D = Math.hypot(dx, dz);
          if (D > .4) flat(c, tLsBolt(), { x: s.x + dx / 2, y: pos.y, z: s.z + dz / 2 }, { w: 1.5, l: D + .6, life: .55, rot: Math.atan2(dx, dz) + PI, add: true, fade: .6, upd: (e, k, dt, m) => { m.material.opacity = (Math.random() < .2 ? .4 : 1) * (1 - k); } });
          sprite(c, tLsFork(), { x: pos.x, y: pos.y + 1.4, z: pos.z }, { size: 2.2, life: .22, add: true, fade: .5 });
          c.kit.shock(pos, { color: '#bfe4ff', r0: .2, r1: 1.6, life: .25 });
          c.kit.flash({ x: pos.x, y: pos.y + 1, z: pos.z }, { color: '#ffffff', r: 1.3, life: .12 });
          spark(c, { x: pos.x, y: pos.y + .3, z: pos.z }, 8, { colors: ['#ffffff', '#bfe4ff', '#7aa8ff'], speed: 3.5, gravity: 2, life: .3, size: .06 });
          play('sfx_039_snap', 1);
        },
        impact(c, h, ctr, foes) {
          for (const f of foes) { c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#bfe4ff', r: 1.1, life: .14 }); spark(c, { x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, 5, { colors: ['#ffffff', '#bfe4ff'], speed: 3, gravity: 1, life: .25, size: .06 }); }
          if (foes.length) { play('sfx_039_hit', .9); c.g.hitstop?.(.03); }
        },
      });
    },
    icon(d) {
      for (const [x, y, w] of [[2, 6, 4], [3, 11, 5], [2, 16, 4]]) { d.rect(x, y, w, 3, '#bfe4ff'); d.rect(x + 1, y + 1, w - 2, 1, '#10183a'); }
      d.poly([[14, 1], [9, 11], [13, 11], [8, 23], [19, 8], [14, 8], [18, 1]], '#bfe4ff'); d.line(15, 2, 11, 10, '#ffffff'); d.line(13, 12, 10, 20, '#ffffff');
      d.line(19, 8, 22, 12, '#7aa8ff'); d.line(9, 11, 6, 14, '#7aa8ff');
    },
    sfx: {
      sfx_039_zap: { rv: .2, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 2400], [.12, 300]], d: .12, v: .08 }); A.nz(t, { type: 'highpass', f: 3000, d: .15, v: .4, am: [60, .8] }); } },
      sfx_039_snap: { rv: .35, f(A, t) { A.crk(t, .18, [400, 40], .4, 5000); A.nz(t, { type: 'bandpass', q: 2, f: 2500, d: .1, v: .5 }); A.tone(t, { w: 'sawtooth', fc: [[0, 180], [.25, 60]], d: .25, v: .12, filt: ['lowpass', 1200, 2] }); } },
      sfx_039_hit: { rv: .2, gap: .05, f(A, t) { A.crk(t, .08, 300, .35, 4500); A.tone(t, { w: 'square', fc: [[0, 1500], [.06, 600]], d: .06, v: .06 }); } },
    },
  },

  // ---- Frostfall Field: a frost sigil opens on the spot and icicle rings hang over it; each tick a ring drops (outer, middle,
  //      inner in turn), shatters and leaves low crystal markers; wisps circle, frost cracks pulse; every third tick locks
  skill_040: {
    run(c) {
      const P = c.aimPoint(c.e.range); // (runStd sets c.point to the same spot after the windup)
      {
          const T = c.e.hits[0], N = T.n, R = c.e.radius;
          play('sfx_040_form', 1);
          flat(c, tFlake(), P, { r: R, life: T.at + (N - 1) * T.every + .9, grow: .12, g0: .2, fade: .2, op: .7, spin: .15 });
          flat(c, tFrostEdge(), P, { r: R + .1, life: T.at + (N - 1) * T.every + .9, grow: .1, g0: .6, fade: .2, spin: -.2 });
          const rings = [[R * .86, 9], [R * .55, 7], [R * .22, 4]];
          for (let i = 0; i < N; i++) {
            const [rr, n] = rings[i % 3], tHit = T.at + i * T.every, a0 = i * .4;
            c.at(Math.max(0, tHit - .55), null, () => {
              for (let j = 0; j < n; j++) {
                const a = a0 + j / n * TAU, X = P.x + Math.sin(a) * rr, Z = P.z + Math.cos(a) * rr, gy = c.kit.raw.ground(X, Z, P.y);
                bill(c, ICICLE, ICICLE_PAL, { x: X, y: gy + 5, z: Z }, { px: .17, depth: 2, outline: '#1a3a5a' }, .62, (e, k, dt, grp) => {
                  const t = e.t; grp.position.y = t < .4 ? gy + 5 + Math.sin(t * 20 + j) * .05 : gy + 5 - 4.6 * ((t - .4) / .15) ** 2; if (t > .55) return false;
                  setOpacity(grp, Math.min(1, t / .15));
                });
              }
            });
            c.at(tHit, null, () => {
              for (let j = 0; j < n; j++) {
                const a = a0 + j / n * TAU, X = P.x + Math.sin(a) * rr, Z = P.z + Math.cos(a) * rr, gy = c.kit.raw.ground(X, Z, P.y);
                spark(c, { x: X, y: gy + .3, z: Z }, 3, { colors: ['#ffffff', '#bff0ff', '#6ab8e0'], speed: 2.4, gravity: 9, life: .35, size: .08 });
                if (j % 2 === 0) bill(c, CRYST, ICICLE_PAL, { x: X, y: gy + .25, z: Z }, { px: .12, depth: 2, outline: '#1a3a5a' }, T.at + (N - 1) * T.every + .8 - tHit, (e, k, dt, grp) => { grp.scale.setScalar(Math.min(1, e.t / .08)); setOpacity(grp, k > .8 ? (1 - k) / .2 : 1); });
              }
            });
          }
          // two wind wisps circling the field
          for (let w = 0; w < 2; w++) flat(c, tWisp(), P, { r: 1, life: T.at + (N - 1) * T.every + .6, op: .7, lift: .3, upd: (e, k, dt, m) => { const a = e.t * 2.2 + w * PI, r = R * .7; m.position.x = P.x + Math.sin(a) * r; m.position.z = P.z + Math.cos(a) * r; m.rotation.z = -a; } });
      }
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const P = c.point, R = c.e.radius, lock = (i + 1) % 3 === 0;
          c.kit.shock(P, { color: lock ? '#ffffff' : '#bff0ff', r0: R * .3, r1: R, life: .35, opacity: .9 });
          flat(c, tFrostCrack(), P, { r: R * .8, life: .5, grow: .3, g0: .5, op: .9, rot: i });
          if (lock) { c.kit.wall(P, { color: '#bff0ff', r0: R * .5, r1: R, h: .6, layers: 3, life: .4 }); for (const f of foes) c.kit.frost(f, .35); }
          for (const f of foes) spark(c, { x: f.pos.x, y: f.pos.y + .8, z: f.pos.z }, 3, { colors: ['#ffffff', '#bff0ff'], speed: 1.4, gravity: 3, life: .3, size: .07 });
          play(lock ? 'sfx_040_lock' : 'sfx_040_tick', lock ? 1.1 : .9);
        },
      });
    },
    icon(d) {
      d.ring(12, 17, 9, '#6ab8e0'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d.line(12, 17, 12 + Math.cos(a) * 8, 17 + Math.sin(a) * 4, '#bff0ff'); }
      for (const [x, y] of [[5, 2], [12, 0], [19, 3]]) { d.poly([[x - 2, y], [x + 2, y], [x, y + 9]], '#bff0ff'); d.line(x, y, x, y + 7, '#ffffff'); }
      d.disk(12, 17, 2, '#ffffff');
    },
    sfx: {
      sfx_040_form: { rv: .8, f(A, t) { A.metal(t, 1760, [1, 2.7, 4.1, 5.9], [.4, .3, .2, .1], [.8, .6, .4, .3], .06); A.metal(t + .12, 2349, [1, 2.4, 3.9], [.3, .2, .1], [.6, .4, .3], .05); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1800], [.6, 600]], a: .2, d: .4, v: .12 }); } },
      sfx_040_tick: { rv: .4, gap: .1, f(A, t) { A.crk(t, .16, [300, 30], .3, 4000); A.metal(t, 2637, [1, 2.4], [.3, .15], [.25, .15], .05); A.nz(t, { type: 'bandpass', q: 2, f: 900, a: .02, d: .2, v: .12 }); } },
      sfx_040_lock: { rv: .5, f(A, t) { A.crk(t, .25, [400, 40], .4, 3500); A.metal(t, 1975, [1, 2.7, 4.1], [.4, .3, .2], [.4, .3, .2], .08); A.tone(t, { fc: [[0, 200], [.2, 90]], d: .2, v: .2 }); } },
    },
  },

  // ---- Infernal Brand: a horned red seal spins up over the foe and slams down on it; the brand burns on the ground under it,
  //      flames pulse down the mark on each burn tick, and when the burn ends the seal chars to ash
  skill_041: {
    run(c) {
      const p = c.p;
      play('sfx_041_seal', .9);
      runStd(c, {
        windup(c) {
          const T = c.e.hits[0].at;
          bill(c, BRAND, BRAND_PAL, at(p, p.facing, 2, 2), { px: .08, depth: 2, outline: '#1a0402' }, T + .02, (e, k, dt, grp) => {
            const tg = c.markTgt, B = tg && !tg.dead ? tg.pos : at(p, p.facing, 5, 0), hh = (tg?.T?.height || 1.6), t = e.t;
            const y = t < T - .1 ? hh + 1.9 + Math.sin(t * 9) * .05 : hh + 1.9 - (hh + 1.2) * ((t - (T - .1)) / .1) ** 2;
            grp.position.set(B.x, B.y + y, B.z); grp.scale.setScalar(Math.min(1, t / .15) * (t < T - .1 ? 1 : 1.2)); grp.rotateZ(t * 2);
          });
        },
        impact(c, h, ctr, foes) {
          const tg = foes[0] || c.markTgt, P = tg ? tg.pos : at(p, p.facing, 6, 0), hh = (tg?.T?.height || 1.6);
          c.kit.flash({ x: P.x, y: P.y + hh * .6, z: P.z }, { color: '#ff6a3a', r: 1.5, life: .2 });
          c.kit.shock(P, { color: '#ff8a3a', r0: .2, r1: 1.4, life: .3 });
          spark(c, { x: P.x, y: P.y + hh * .6, z: P.z }, 8, { colors: ['#ffb030', '#ff6a1a', '#ffe06a'], speed: 2.6, gravity: 3, life: .45, size: .08 });
          play('sfx_041_brand', 1.1);
          if (!tg) return;
          // the brand on the ground under the foe: alive while this cast's burn is on it; flames on each tick; then ash
          let left = -1, ash = -1;
          flat(c, tBrandSeal(), tg.pos, { r: 1, life: 9, raw: true, fade: .02, follow: () => (tg.dead ? null : tg.pos), upd: (e, k, dt, m) => {
            const st = statusOf(c, tg, 'burn');
            if (ash < 0 && !st && e.t > .3) { ash = e.t; m.material.color.set('#6a5a50'); for (let i = 0; i < 2; i++) spark(c, { x: tg.pos.x, y: tg.pos.y + .2, z: tg.pos.z }, 4, { colors: ['#4a4040', '#8a7a70', '#2a2020'], speed: .6, gravity: -1.2, life: .8, size: .08 }); }
            if (ash >= 0) { const q = (e.t - ash) / .7; m.material.opacity = Math.max(0, 1 - q); m.scale.set(2 * (1 + q * .3), 2 * (1 + q * .3), 1); return q < 1; }
            m.scale.set(2 * Math.min(1, e.t / .12), 2 * Math.min(1, e.t / .12), 1); m.rotation.z += dt * .4;
            if (st && left >= 0 && st.left < left) { // a tick: a flame runs down the mark, the seal flares
              m.material.opacity = 1; const y0 = tg.pos.y + hh + .5;
              sprite(c, tFlame(), { x: tg.pos.x, y: y0, z: tg.pos.z }, { size: .9, life: .35, raw: true, fade: .4, upd: (e2, k2, dt2, s) => { s.position.set(tg.pos.x, y0 - k2 * (hh + .3), tg.pos.z); s.scale.set(.7, .9 + k2 * .4, 1); } });
            } else m.material.opacity = Math.max(.65, m.material.opacity - dt * 1.5);
            if (st) left = st.left;
          } });
        },
      });
    },
    icon(d) {
      d.ring(12, 14, 7, '#c8201a', 0, TAU, 2); d.disk(12, 14, 5.5, '#3a0806'); d.line(12, 10, 12, 18, '#ff8a3a'); d.line(8, 14, 16, 14, '#ff8a3a');
      d.poly([[10, 7], [12, 0], [14, 7]], '#ffb030'); d.poly([[6, 10], [2, 3], [8, 8]], '#ffb030'); d.poly([[18, 10], [22, 3], [16, 8]], '#ffb030');
      d.poly([[10, 21], [12, 18], [14, 21], [12, 24]], '#ff6a1a'); d.p(12, 21, '#ffe06a');
    },
    sfx: {
      sfx_041_seal: { rv: .4, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.35, 220]], a: .1, d: .2, v: .07, filt: ['lowpass', 800, 3] }); A.crk(t, .35, [40, 120], .18, 3000); } },
      sfx_041_brand: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', f: 2500, a: .005, d: .5, v: .5, am: [30, .4] }); A.tone(t, { fc: [[0, 180], [.2, 70]], d: .2, v: .5 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .2, v: .7 }); } },
    },
  },

  // ---- Celestial Rake: five slashes, each cut along one edge of a five-point star laid on the ground before her; a slash
  //      that connects lights the star's points as constellation nodes; three or more and the last blow closes the star
  skill_042: {
    run(c) {
      const p = c.p, f = p.facing, R = 1.55, C = at(p, f, 1.7, 0);
      const V = [...Array(5)].map((_, j) => off(C, f + j * TAU / 5, R));
      let conn = 0;
      runStd(c, {
        full: () => conn >= 3,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'star') {
            flat(c, tStar5(), C, { r: R + .45, life: .9, grow: .12, g0: .7, fade: .5, rot: f + PI, add: true });
            c.kit.shock(C, { color: '#fff2c0', r0: .4, r1: 3.2, life: .4 });
            c.kit.flash({ x: C.x, y: C.y + 1.1, z: C.z }, { color: '#fff2c0', r: 2.2, life: .22 });
            c.kit.runes(C, { n: 5, r: R + .3, color: '#fff2c0', life: .6, rise: .6, size: .4, y: .2 });
            for (const fo of foes) c.kit.flash({ x: fo.pos.x, y: fo.pos.y + 1, z: fo.pos.z }, { color: '#ffffff', r: 1.3, life: .16 });
            play('sfx_042_star', 1.1); c.g.hitstop?.(.05); c.g.shake?.(.15);
            return;
          }
          // slash i: the edge from star point A to point B, swept in fast; nodes light where it connected
          const A = V[(i * 2) % 5], B = V[(i * 2 + 2) % 5], dx = B.x - A.x, dz = B.z - A.z, D = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
          flat(c, tRakeLine(), { x: A.x + dx / 2, y: C.y, z: A.z + dz / 2 }, { w: .55, l: D, life: 1.1 - i * .17 + .35, rot: ang + PI, add: true, fade: .25, upd: (e, k, dt, m) => { const q = clamp01(e.t / .06); m.scale.set(.55, D * q, 1); m.position.x = A.x + dx * q / 2; m.position.z = A.z + dz * q / 2; } });
          spark(c, { x: B.x, y: C.y + .3, z: B.z }, 3, { colors: ['#ffffff', '#ffcf5a'], speed: 2, gravity: 2, life: .25, size: .06 });
          if (foes.length) {
            conn++;
            for (const Q of [A, B]) sprite(c, tNode(), { x: Q.x, y: C.y + .35, z: Q.z }, { size: .7, life: 1.3 - i * .17, add: true, fade: .3 });
            for (const fo of foes) c.kit.flash({ x: fo.pos.x, y: fo.pos.y + 1, z: fo.pos.z }, { color: '#ffcf5a', r: 1, life: .12 });
          }
          play('sfx_042_cut' + (i % 5), .85);
        },
      });
    },
    icon(d) {
      const V = [...Array(5)].map((_, j) => [12 + Math.sin(j * TAU / 5) * 10, 12.5 - Math.cos(j * TAU / 5) * 10]);
      for (let j = 0; j < 5; j++) { const a = V[j], b = V[(j + 2) % 5]; d.line(a[0], a[1], b[0], b[1], j === 4 ? '#8a7a50' : '#ffcf5a', 2); d.line(a[0], a[1], b[0], b[1], j === 4 ? '#8a7a50' : '#fff6d8'); }
      for (const [x, y] of V) { d.disk(x, y, 1.6, '#ffffff'); }
    },
    sfx: Object.fromEntries([[0, 76], [1, 79], [2, 81], [3, 83], [4, 86]].map(([i, m]) => ['sfx_042_cut' + i, { rv: .25, gap: .04, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 1200], [.08, 4200]], d: .07, v: .35 }); A.metal(t + .01, 440 * 2 ** ((m - 69) / 12), [1, 2.4, 3.9], [.4, .2, .1], [.25, .15, .1], .07); } }]).concat([
      ['sfx_042_star', { rv: .8, f(A, t) { A.metal(t, 1046.5, [1, 2, 3, 4.2], [.5, .3, .25, .15], [1.4, 1, .8, .5], .08); A.choir(t, [72, 76, 79, 84], .02, .2, .8, .07); A.nz(t, { type: 'highpass', f: 3000, d: .2, v: .3 }); } }],
    ])),
  },

  // ---- Dragon's Afterimage: she lunges; a translucent dragon (head and scaled coils) snakes along her path, then coils round
  //      where she stopped and claws twice from alternating sides, red scales first, jade scales after
  skill_079: {
    run(c) {
      const p = c.p, hist = [], N = 9;
      const PALS = [{ S: '#5a1010', L: '#ff8a5a', M: '#e0402a', E: '#ffe06a', H: '#ffcf5a', T: '#ffe9a0', W: '#ffffff' }, { S: '#0e3a2a', L: '#8ae0b0', M: '#2aa070', E: '#ffe06a', H: '#ffcf5a', T: '#e8ffd8', W: '#ffffff' }];
      const trackPos = () => { const L2 = hist.length; if (!L2 || flatD(hist[L2 - 1], p.pos) > .12) hist.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z }); if (hist.length > 80) hist.shift(); };
      // the dragon: where segment j sits at time t (along her trail while she moves, coiled round her end point after)
      const segPos = (j, t, coil) => {
        if (coil) { const a = t * 4.2 - j * .5, r = 1.2 + j * .08; return { x: coil.x + Math.sin(a) * r, y: coil.y + .55 + Math.sin(t * 6 + j) * .1, z: coil.z + Math.cos(a) * r, a: a + PI / 2 }; }
        const L2 = hist.length; if (!L2) return null; const i = Math.max(0, L2 - 1 - j * 2), q = hist[i], q2 = hist[Math.max(0, i - 1)], a = Math.atan2(q.x - q2.x, q.z - q2.z) || p.facing, w = Math.sin(t * 14 - j * .8) * .5;
        return { x: q.x + Math.cos(a) * w, y: q.y + .55, z: q.z - Math.sin(a) * w, a };
      };
      let coil = null;
      runStd(c, {
        dashStart(c) {
          play('sfx_079_dash', 1); trackPos();
          for (let j = N; j >= 0; j--) {
            const rows = j ? DSEG : DHEAD, pal = PALS[0];
            lay(c, rows, pal, p.pos, { px: j ? .1 : .13, depth: 2, outline: '#1a0404', opacity: .8 }, 1.25, (e, k, dt, grp) => {
              const Q = segPos(j, c.t, coil); if (!Q) return; grp.position.set(Q.x, Q.y, Q.z); yawTo(grp, Q.a); grp.scale.setScalar(j ? 1 - j * .04 : 1); setOpacity(grp, (k > .8 ? (1 - k) / .2 : 1) * (j ? .75 : .9));
            });
          }
          c.kit.trail(() => (coil ? null : { x: p.pos.x, y: p.pos.y + .5, z: p.pos.z }), { color: '#ff6a4a', size: .14, life: .35, dur: .5, every: .02, jitter: .25 });
        },
        dashStep() { trackPos(); },
        dashEnd(c, pos) { trackPos(); coil = { x: pos.x, y: pos.y, z: pos.z }; c.kit.shock(pos, { color: '#ff6a4a', r0: .3, r1: 1.6, life: .3 }); },
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'path') { for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ff8a5a', r: 1.1, life: .14 }); if (foes.length) play('sfx_079_hit', .9); return; }
          // a claw from the left, then from the right, in its own scale colour
          const side = i ? 1 : -1, pal = PALS[i], col = i ? '#8ae0b0' : '#ff8a5a';
          const tgts = foes.length ? foes : [];
          const P = tgts[0]?.pos || (coil || p.pos);
          flat(c, tex('sk3_da_claw' + i, 32, (d) => { for (const o of [-8, 0, 8]) { d.line(6 + o * .2, 4, 16 + o, 28, pal.T, 2); d.line(7 + o * .2, 4, 17 + o, 28, pal.L); d.p(16 + o, 28, pal.W); } }), P, { r: 1.2, life: .55, rot: p.facing + side * .9, grow: .15, g0: .3, fade: .5 });
          for (const f of tgts) { c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: col, r: 1.3, life: .16 }); spark(c, { x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, 5, { colors: [pal.L, pal.M, pal.T], speed: 2.8, gravity: 5, life: .4, size: .09 }); }
          c.kit.shock(P, { color: col, r0: .3, r1: 1.4, life: .25 });
          play(i ? 'sfx_079_claw2' : 'sfx_079_claw1', 1);
        },
      });
    },
    icon(d) {
      d.ring(12, 13, 8, '#c83a2a', PI * .2, PI * 1.7, 3); d.ring(12, 13, 8, '#ff8a5a', PI * .2, PI * 1.7);
      d.poly([[14, 2], [22, 4], [21, 8], [15, 8], [12, 5]], '#e0402a'); d.p(18, 5, '#ffe06a'); d.line(21, 6, 23, 7, '#ffffff');
      for (const o of [0, 3, 6]) d.line(4 + o, 17, 7 + o, 23, '#8ae0b0');
    },
    sfx: {
      sfx_079_dash: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 400], [.3, 2200]], a: .02, d: .3, v: .5 }); A.tone(t, { w: 'sawtooth', fc: [[0, 160], [.3, 90]], a: .05, d: .25, v: .08, filt: ['lowpass', 700, 3], vib: [12, 40, 0] }); } },
      sfx_079_hit: { rv: .2, gap: .05, f(A, t) { A.metal(t, 880, [1, 2.3, 3.7], [.4, .2, .1], [.2, .15, .1], .08); A.nz(t, { type: 'highpass', f: 2500, d: .05, v: .4 }); } },
      sfx_079_claw1: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3000], [.12, 900]], d: .12, v: .6 }); A.tone(t, { fc: [[0, 260], [.15, 110]], d: .15, v: .3 }); A.crk(t, .1, 200, .3, 3000); } },
      sfx_079_claw2: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 4200], [.12, 1400]], d: .12, v: .6 }); A.tone(t, { fc: [[0, 390], [.15, 170]], d: .15, v: .3 }); A.metal(t, 1318, [1, 2.7], [.3, .15], [.2, .1], .06); } },
    },
  },

  // ---- ATLAS UNBOUND (ultimate III): the arena is marked and a diamond is traced in it; two towering stone arms tear up at
  //      its opposite edges, swing in and slam one after the other round the target point (trenches behind them); they
  //      collide: a giant diamond fracture, boulders float up and hang, a pressure wave rolls out; three shock pulses
  //      follow, then the boulders fall and the scar fades. She stays in the foreground, unharmed until the first slam.
  skill_091: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, H = e.hits, ARMS = H[0], BURST = H[1].at, f = p.facing;
      const C = c.aimPoint(e.range), side = f + PI / 2;
      p.inv = Math.max(p.inv || 0, ARMS.at + .1);
      play('sfx_091_rise', 1.15);
      c.kit.telegraph(C, { r: R, life: ARMS.at, color: '#e0b070' });
      flat(c, tDiamond(), C, { r: R * .8, life: BURST + .1, grow: .25, g0: .1, fade: .05, op: .9, rot: f + PI });
      c.kit.runes(C, { n: 8, r: R * .5, color: '#ffcf5a', life: 1.1, rise: 1.2, size: .55, delay: .05, spin: .4 });
      // the arms: rise at the edges (billboards: from her high camera their whole silhouette reads), swing in, slam
      [-1, 1].forEach((s, i) => {
        const edge = off(C, side, s * (R - 1.4)), slamAt = ARMS.at + i * ARMS.every, land = off(C, side, s * 1.6);
        const gy = c.kit.raw.ground(edge.x, edge.z, C.y);
        c.at(.05 + i * .15, null, () => { c.kit.groundMark(edge, { kind: 'crack', r: 2.2, color: '#e0b070', life: slamAt + .4, fade: .2 }); c.kit.debris(edge, { n: 6, colors: ['#8a7456', '#bca07a', '#5e4a34'], size: .3, speed: 2.5, up: 6, life: 1.1 }); play('sfx_091_tear', .9); });
        let toC = 0; // the screen angle from this edge to the centre (fist first)
        bill(c, ARM, ARM_PAL, { x: edge.x, y: gy - 3, z: edge.z }, { px: .24, depth: 3, outline: '#140c06' }, slamAt + .45, (en, k, dt, grp, cam) => {
          const t = en.t; let x = edge.x, z = edge.z, y, rot = 0, sc = 1;
          if (t < .9) { const q = ease(clamp01((t - .05 - i * .15) / .8)); y = gy - 3 + 5.6 * q; }
          else if (t < slamAt - .25) { y = gy + 2.6 + Math.sin(t * 7 + i) * .1; rot = -s * .1 * Math.sin((t - .9) * 3); }
          else if (t < slamAt) { const q = (t - (slamAt - .25)) / .25, qq = q * q; y = gy + 2.6 - 1.9 * qq; x = edge.x + (land.x - edge.x) * qq; z = edge.z + (land.z - edge.z) * qq; rot = toC * q; }
          else { const q = (t - slamAt) / .45; y = gy + .7 - q * .8; x = land.x; z = land.z; rot = toC; sc = 1 - q * .15; setOpacity(grp, Math.max(0, 1 - q * 1.2)); }
          if (cam && t < slamAt - .25) { const A = new THREE.Vector3(edge.x, gy + 1, edge.z).project(cam), B = new THREE.Vector3(C.x, gy + 1, C.z).project(cam); toC = Math.atan2(B.y - A.y, (B.x - A.x) * (cam.aspect || 1.6)) + PI / 2; }
          grp.position.set(x, y, z); grp.rotateZ(rot); grp.scale.setScalar(sc);
        });
        c.at(slamAt - .22, null, () => play('sfx_091_swing', 1));
      });
      runStd(c, {
        tail: .9,
        impact(c, h, ctr, foes, i) {
          const g = c.g;
          if (h.phase === 'arms') {
            const s = i ? 1 : -1, land = off(C, side, s * 1.6), edge = off(C, side, s * (R - 1.4)), dx = land.x - edge.x, dz = land.z - edge.z;
            flat(c, tTrench(), { x: (land.x + edge.x) / 2, y: C.y, z: (land.z + edge.z) / 2 }, { w: 2.6, l: Math.hypot(dx, dz) + 1, life: 2.6, rot: Math.atan2(dx, dz) + PI, grow: .06, g0: .2, fade: .3 });
            c.kit.groundMark(land, { kind: 'crack', r: 3, color: '#ffcf5a', life: 2.2, fade: .4 });
            c.kit.wall(land, { color: '#e8c070', r0: .6, r1: 4.5, h: .9, layers: 3, life: .45 });
            c.kit.shock(C, { color: '#ffd8a0', r0: 1, r1: R, life: .5, opacity: .8 });
            c.kit.debris(land, { n: 7, slab: true, colors: ['#bca07a', '#8a7456', '#e8d8a8'], size: .45, speed: 4, up: 6, life: 1.2, r0: .8 });
            g.shake?.(.45); g.hitstop?.(.06); play('sfx_091_slam', 1.2);
          } else if (h.phase === 'earthburst') {
            g.shake?.(.8); g.hitstop?.(.12); g.flash?.(.1, '#fff0b0');
            play('sfx_091_burst', 1.3); c.at(c.t + .5, null, () => play('sfx_091_tail', 1));
            c.kit.flash({ x: C.x, y: C.y + 1.4, z: C.z }, { color: '#ffd24a', r: 4.6, life: .3 });
            flat(c, tDiamondFrac(), C, { r: R * .78, life: 2.6, grow: .05, g0: .15, fade: .35, rot: f + PI });
            c.kit.wall(C, { color: '#f0d090', r0: 1, r1: R, h: 1.6, layers: 4, life: .6 });
            c.kit.shock(C, { color: '#fff0c0', r0: .6, r1: R * 1.05, life: .65 });
            c.at(c.t + .14, null, () => c.kit.shock(C, { color: '#c89048', r0: .6, r1: R * .85, life: .55 }));
            c.kit.debris(C, { n: 8, slab: true, colors: ['#bca07a', '#8a7456', '#e8d8a8'], size: .55, speed: 6, up: 7, life: 1.4, r0: 1, gravity: 18 });
            for (let j = 0; j < 2; j++) c.at(c.t + .06 + j * .12, null, () => c.kit.runes(C, { n: 4, r: 2.5 + j * 3, color: '#ffe9a0', life: .6, rise: .4, size: .5, y: .15, seed: j * 3, a0: PI / 4 }));
            // boulders lift out of the fracture and hang, then drop
            for (let j = 0; j < 6; j++) {
              const a = f + j / 6 * TAU + .3, r = 2.5 + (j % 3) * 1.6, B = off(C, a, r), gy = c.kit.raw.ground(B.x, B.z, C.y), top = 2.4 + (j % 3) * .8, drop = 1.15 + j * .05;
              bill(c, BOULDER, BOULDER_PAL, { x: B.x, y: gy, z: B.z }, { px: .16 + (j % 2) * .05, depth: 4, outline: '#140c06', rot: j }, drop + .5, (en, k, dt, grp) => {
                const t = en.t; let y;
                if (t < .5) y = gy + top * ease(t / .5); else if (t < drop) y = gy + top + Math.sin(t * 4 + j) * .15; else { const q = (t - drop) / .3; y = gy + top * (1 - q * q); if (q >= 1) { c.kit.debris(B, { n: 3, colors: ['#8a7458', '#b8a080'], size: .15, speed: 2, up: 2.5, life: .5 }); return false; } }
                grp.position.y = y; grp.rotateZ(t * (j % 2 ? 1.2 : -1.2));
              });
            }
          } else {
            const r0 = R * (.25 + i * .15);
            flat(c, tDiamond(), C, { r: r0, life: .5, op: .9, rot: f + PI, upd: (en, k, dt, m) => { const s = (r0 + k * (R - r0)) * 2; m.scale.set(s, s, 1); } });
            c.kit.shock(C, { color: '#e8b060', r0: 1.5, r1: R, life: .4, opacity: .8 });
            c.kit.debris(C, { n: 4, colors: ['#9a8468', '#b8a27a'], size: .16, speed: 1.6, up: 3, life: .6, r0: 2 + i * 2 });
            c.g.shake?.(.2); play('sfx_091_shock', 1);
          }
        },
      });
    },
    icon(d) {
      d.poly([[12, 13], [21, 18], [12, 23], [3, 18]], '#2a1c10'); d.line(12, 13, 21, 18, '#ffcf5a'); d.line(21, 18, 12, 23, '#ffcf5a'); d.line(12, 23, 3, 18, '#ffcf5a'); d.line(3, 18, 12, 13, '#ffcf5a');
      d.line(12, 15, 12, 21, '#ffe9a0');
      for (const s of [-1, 1]) { d.poly([[12 + s * 10, 2], [12 + s * 7, 2], [12 + s * 6, 9], [12 + s * 3, 11], [12 + s * 4, 14], [12 + s * 9, 13], [12 + s * 11, 9]], '#a08868'); d.line(12 + s * 7, 8, 12 + s * 10, 8, '#d89a28'); d.p(12 + s * 4, 12, '#e8d8b0'); }
      d.rect(11, 9, 2, 2, '#fff6c0');
    },
    sfx: {
      sfx_091_rise: { rv: .6, duck: [.3, 1.4], f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 36], [1.1, 72]], a: .4, h: .5, d: .4, v: .16, filt: ['lowpass', 380, 1] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 260, a: .5, h: .5, d: .4, v: .6 }); A.choir(t + .2, [45, 52, 57, 64], .5, .5, .4, .14); A.crk(t, 1.1, [10, 70], .22, 700, 'bandpass', 1); } },
      sfx_091_tear: { rv: .3, gap: .1, f(A, t) { A.crk(t, .4, [120, 20], .35, 1400, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .35, v: .6 }); } },
      sfx_091_swing: { rv: .2, gap: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 200], [.22, 1500]], a: .1, d: .1, v: .55 }); } },
      sfx_091_slam: { rv: .5, duck: [.3, 1], f(A, t) { A.tone(t, { fc: [[0, 90], [.5, 30]], a: .002, d: .55, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2000], [.5, 150]], d: .5, v: 1.1 }); A.crk(t, .4, [80, 6], .35, 1800, 'bandpass', 1); } },
      sfx_091_burst: { rv: .6, duck: [.5, 2], f(A, t) { A.tone(t, { fc: [[0, 60], [1.2, 22]], a: .002, d: 1.3, v: 1 }); A.nz(t, { type: 'highpass', f: 1500, d: .07, v: .8 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [1, 110]], a: .003, d: 1.1, v: 1.4 }); A.wobble(r.g2, t, 1.1, .08, .1); A.crk(t + .02, 1.1, [100, 6], .45, 1800, 'bandpass', 1); A.metal(t + .03, 164.8, [1, 2.76, 5.4], [.5, .3, .2], [2, 1.4, .8], .13); } },
      sfx_091_shock: { rv: .35, gap: .2, f(A, t) { A.tone(t, { fc: [[0, 75], [.3, 32]], d: .3, v: .5 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 650, d: .25, v: .6 }); } },
      sfx_091_tail: { rv: .9, f(A, t) { A.metal(t, 110, [1, 2, 3.01, 4.2], [.5, .35, .25, .15], [3, 2.4, 1.8, 1.2], .09); A.choir(t, [45, 52, 57], .1, .5, 1.6, .09); } },
    },
  },
};
export { shadeHex, resolveHit };
