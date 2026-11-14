// Skill rework (v31), segment 10 pack (levels 231-250): Void Reaver Strike, Valkyrie Rise, Meteorstep, Serpent's Crown,
// Sanctified Ward, Gravity Well, the side skill Avernus Bloom and the tier IV ultimate ELYSIUM'S JUDGMENT. Mechanics come
// from the data (js/skilldata/seg10.js) through runStd, or through runSeq below where a blow needs a shape of its own;
// every visual is a kit piece owned by the cast (skillkit.js), so a cancelled cast leaves nothing behind.
//
// This file also holds the small helpers the three late segments share (seg11.js and seg12.js import them): flat pixel
// pictures on the ground, voxel models laid flat or turned to the camera, lightning bolts, light beams, a sequence runner
// for anchored / pre-pulled blows, and her own side of three blessings the core does not carry yet (heroHooks: a barrier
// with a reflect, a death save, slows shortened by crowd-control resistance, and weakened foes hitting softer).
import * as THREE from '../three.module.min.js';
import { softDot } from '../softfx.js';
import { runStd, shapeFor, centerOf, applyDot, applyCC, tickOf } from '../skillstd.js';
import { voxel, setOpacity, runeSprite, shadeHex, pixTex } from '../skillkit.js';
import { pxGlow } from '../pxfx.js';
import { tierOf, alive, losClear } from '../skillcore.js';
import { tickBuffs } from '../skillbook.js';
import { audio } from '../audio.js';

// ------------------------------------------------------------------------------------------------ shared helpers
export const PI = Math.PI, TAU = PI * 2;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const play = (n, vol = 1.2) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
export const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
export const off = (P, f, d, y = 0) => ({ x: P.x + Math.sin(f) * d, y: P.y + y, z: P.z + Math.cos(f) * d });
export const gy = (c, x, z, y0) => c.kit.raw.ground(x, z, y0);
export const ease = (q) => 1 - (1 - Math.max(0, Math.min(1, q))) ** 3;
export const clamp01 = (q) => Math.max(0, Math.min(1, q));
const GEO = {};
const cached = (k, mk) => GEO[k] || (GEO[k] = (() => { const g = mk(); g.userData.cached = true; return g; })());
export const BOX = () => cached('box', () => new THREE.BoxGeometry(1, 1, 1));
export const PLANE = () => cached('plane', () => new THREE.PlaneGeometry(1, 1));
// an owned flat material (the kit disposes it with its piece)
export function mat(color, o = {}) {
  const m = new THREE.MeshBasicMaterial({ color, map: o.map || null, transparent: true, opacity: o.opacity ?? 1, depthWrite: false, depthTest: o.depthTest ?? true, fog: false, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.userData.own = true; return m;
}
export const glow = (c, op = 1) => pxGlow(c, op);
// a pixel picture painted once and cached by key (NearestFilter): fn(d) with d.P(x, y, c), d.disk, d.line, d.ring, d.w, d.h
export function paint(key, w, h, fn) {
  return pixTex('sk4:' + key, w, h, (x) => {
    const P = (X, Y, c) => { if (!c) return; X = Math.round(X); Y = Math.round(Y); if (X < 0 || Y < 0 || X >= w || Y >= h) return; x.fillStyle = c; x.fillRect(X, Y, 1, 1); };
    const d = {
      x, w, h, P,
      disk(cx, cy, r, c) { for (let Y = Math.floor(cy - r - 1); Y <= cy + r + 1; Y++) for (let X = Math.floor(cx - r - 1); X <= cx + r + 1; X++) if ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r) P(X, Y, c); },
      line(x0, y0, x1, y1, c, wd = 1) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5) + 1; for (let i = 0; i <= n; i++) { const X = x0 + (x1 - x0) * i / n, Y = y0 + (y1 - y0) * i / n; if (wd > 1) d.disk(X, Y, wd / 2, c); else P(X, Y, c); } },
      ring(cx, cy, r, c, a0 = 0, a1 = TAU, wd = 1) { const n = Math.ceil(r * 7 * Math.abs(a1 - a0)) + 4; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; if (wd > 1) d.disk(cx + Math.cos(a) * r, cy + Math.sin(a) * r, wd / 2, c); else P(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); } },
      seed(s) { let v = s * 9301 + 49297; return () => ((v = (v * 16807) % 2147483647) / 2147483647); },
    };
    fn(d);
  });
}
// a pixel picture laid flat (on the ground, or at o.y): w x h metres; its top edge points along `f` (her facing); o.lift
// over the ground, o.opacity, o.add, o.order. upd(e, k, mesh) -> false ends it
export function flat(c, tex, pos, o = {}, life = 1, upd) {
  const m = new THREE.Mesh(PLANE(), mat('#ffffff', { map: tex, opacity: o.opacity ?? 1, add: o.add }));
  m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2 - (o.po || 0); m.material.polygonOffsetUnits = -1;
  m.rotation.x = -PI / 2; m.rotation.z = (o.f ?? 0) + PI; m.renderOrder = o.order ?? 4;
  m.scale.set(o.w ?? (o.r ? o.r * 2 : 2), o.h ?? (o.r ? o.r * 2 : 2), 1);
  m.position.set(pos.x, (o.y ?? gy(c, pos.x, pos.z, pos.y)) + (o.lift ?? .05), pos.z);
  return c.kit.add(m, life, upd ? (e, k, dt) => upd(e, k, m, dt) : null);
}
// a camera-facing picture (a sprite-like plane that keeps its pixels square): w x h metres, o.rot in its plane
export function card(c, tex, pos, o = {}, life = 1, upd) {
  const m = new THREE.Mesh(PLANE(), mat('#ffffff', { map: tex, opacity: o.opacity ?? 1, add: o.add, depthTest: o.depthTest }));
  m.renderOrder = o.order ?? 20; m.scale.set(o.w ?? 1, o.h ?? 1, 1); m.position.set(pos.x, pos.y, pos.z);
  return c.kit.add(m, life, (e, k, dt, cam) => { if (cam) { m.quaternion.copy(cam.quaternion); if (o.rot) m.rotateZ(o.rot); } return upd ? upd(e, k, m, dt, cam) : undefined; });
}
// a voxel model turned to the camera (a glyph, a slash, a figure), rotated in its plane by o.rot
export function bill(c, rows, pal, pos, o = {}, life = 1, upd) {
  const grp = voxel(rows, pal, o); grp.position.set(pos.x, pos.y, pos.z);
  return c.kit.add(grp, life, (e, k, dt, cam) => { if (cam) { grp.quaternion.copy(cam.quaternion); grp.rotateZ(o.rot || 0); } return upd?.(e, k, grp, dt, cam); });
}
// a voxel model laid flat at a height: its top row points along `dir` (radians, her facing convention); the pivot is the
// model's centre, or its bottom edge with o.pivot === 'base' (a blade swung from its hilt). Returns the entry; e.obj is the
// holder (move it, turn it with e.obj.rotation.y = dir + PI)
export function flatVox(c, rows, pal, pos, o = {}, life = 1, upd) {
  const grp = voxel(rows, pal, o), hold = new THREE.Group(); grp.rotation.x = -PI / 2;
  if (o.pivot === 'base') grp.position.z = -rows.length * (o.px ?? .12) / 2;
  hold.add(grp); hold.position.set(pos.x, pos.y, pos.z); hold.rotation.y = (o.dir ?? 0) + PI; hold.userData.model = grp;
  return c.kit.add(hold, life, upd ? (e, k, dt) => upd(e, k, hold, dt) : null);
}
export const opacity = (hold, k) => setOpacity(hold.userData.model || hold, k);
// a short-lived jagged bolt of light between two points (a white core inside a coloured sheath), optional forks
export function bolt(c, a, b, o = {}) {
  const grp = new THREE.Group(), n = o.n ?? 6, j = o.jit ?? .35, core = glow('#ffffff', 1), sh = glow(o.color || '#9ad8ff', .85), w = o.w ?? .09;
  const pts = [a];
  for (let i = 1; i < n; i++) { const k = i / n; pts.push({ x: a.x + (b.x - a.x) * k + (Math.random() - .5) * j * 2, y: a.y + (b.y - a.y) * k + (Math.random() - .5) * j, z: a.z + (b.z - a.z) * k + (Math.random() - .5) * j * 2 }); }
  pts.push(b);
  const seg = (p, q, wd) => {
    for (const [m, s] of [[core, wd], [sh, wd * 2.4]]) {
      const me = new THREE.Mesh(BOX(), m), L = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) + wd;
      me.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); me.lookAt(q.x, q.y, q.z); me.scale.set(s, s, L); me.renderOrder = 19; grp.add(me);
    }
  };
  for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1], w);
  for (let f = 0; f < (o.forks ?? 2); f++) { const i = 1 + Math.floor(Math.random() * (pts.length - 2)), p = pts[i], L = (o.forkLen ?? .8) * (.6 + Math.random() * .6), aa = Math.random() * TAU; seg(p, { x: p.x + Math.cos(aa) * L, y: p.y - Math.random() * L * .6, z: p.z + Math.sin(aa) * L }, w * .7); }
  const life = o.life ?? .2;
  return c.kit.add(grp, life, (e, k) => { core.opacity = 1 - k * .6; sh.opacity = .85 * (1 - k); grp.visible = k < .5 || Math.random() > .3; });
}
// a straight glowing shaft (a column of light, a lance's trail): from a to b, square section w
export function beam(c, a, b, o = {}, life = .4, upd) {
  const grp = new THREE.Group(), m1 = glow(o.core || '#ffffff', 1), m2 = glow(o.color || '#ffe9a0', .7);
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  for (const [m, s] of [[m1, o.w ?? .3], [m2, (o.w ?? .3) * 2.2]]) { const me = new THREE.Mesh(BOX(), m); me.scale.set(s, s, L); me.renderOrder = 18; grp.add(me); }
  grp.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); grp.lookAt(b.x, b.y, b.z);
  return c.kit.add(grp, life, (e, k, dt) => { const q = upd ? upd(e, k, grp, dt) : 1 - k; if (q === false) return false; const v = typeof q === 'number' ? q : 1 - k; m1.opacity = v; m2.opacity = .7 * v; });
}
// a place in the sky that shows at a given spot of her screen whatever the zoom: on the camera's ray through (0, ny) in
// screen units, `height` metres over the ground at C; and the world height of a picture that fills `share` of half the
// screen's height there (a figure against the sky, framed over the field without covering her)
export function skyPlace(cam, C, ny, height, share) {
  if (!cam) return { at: { x: C.x, y: C.y + height, z: C.z - 6 }, h: 9 };
  const o = cam.getWorldPosition(V3()), d = V3(0, ny, .5).unproject(cam).sub(o).normalize();
  let t = (C.y + height - o.y) / (Math.abs(d.y) > 1e-3 ? d.y : -1e-3); if (!(t > 0)) t = 30;
  const P = o.clone().addScaledVector(d, t), D = o.distanceTo(P), half = D * Math.tan(THREE.MathUtils.degToRad((cam.fov || 45) / 2));
  return { at: { x: P.x, y: P.y, z: P.z }, h: share * 2 * half };
}
// a few particles (the game's own pixel sparks)
export const sparks = (c, pos, n, o) => c.g.fx?.spawn?.(V3(pos.x, pos.y, pos.z), n, o);
// a mote of light (a meteor head, a star, a mote) that a pack moves itself: once a cube, since Roy 05.11 ("no squares") a
// soft round dot (softfx.js softDot: the pack's scale and .material.opacity still apply)
export function cube(c, pos, color, s, life, upd, add = true) {
  const m = softDot(color, add ? 1 : .9, 1.8); m.scale.setScalar(s); m.position.set(pos.x, pos.y, pos.z); m.children[0].renderOrder = 17;
  return c.kit.add(m, life, upd ? (e, k, dt) => upd(e, k, m, dt) : null);
}

// ------------------------------------------------------------------------------------------------ a sequence runner
// The data runner for blows that need a shape of their own (runStd strikes where she stands at each blow): every hit spec
// at its time, each foe once per pulse (or per cast), the entry's damage-over-time on the last regular blow, its control
// only when o.cc is true, and the pack's impact hook. o.shape(h, i) -> a core.targets shape or a list of foes (default:
// skillstd shapeFor); o.skip(h) leaves a spec to the pack; o.el(foe) names a blow's element (its hit sound).
export function runSeq(c, H = {}, o = {}) {
  const e = c.e, hits = e.hits || [];
  c.hooks = H; H.windup?.(c);
  if (e.tgt === 'point' && !c.point) c.point = c.aimPoint(e.range);
  const reg = hits.filter((h) => !h.cond || h.cond === 'full'), lastReg = reg[reg.length - 1];
  let last = 0;
  for (const h of hits) {
    if (o.skip?.(h)) continue;
    const n = Math.max(1, h.n | 0), shared = h.once === 'cast' ? c.set('cast:' + hits.indexOf(h)) : null;
    c.pulses(h.at, n, h.every || 0, n > 1 ? 'tick' : 'hit', (i) => strikeSet(c, h, i, o.shape ? o.shape(h, i) : shapeFor(c, h), shared, h === lastReg && i === n - 1, o, n > 1 ? tickOf(c, h, i) : null));
    last = Math.max(last, h.at + (n - 1) * (h.every || 0));
  }
  c.at(Math.max(last + .05, Math.min(c.end, last + .6)), 'impact', () => H.end?.(c));
  c.finish(Math.max(e.dur || .5, last + (H.tail ?? .5)));
  return c;
}
// one pulse of a hit spec on the foes of `shape`: each struck once per set, dot / control / the impact hook
export function strikeSet(c, h, i, shape, shared, carriesDot, o = {}, tk = null) {
  const core = c.core, g = c.g;
  let foes = Array.isArray(shape) ? shape.filter(alive) : core.targets(shape);
  if (h.cond === 'armored') foes = foes.filter((f) => tierOf(f) === 'normal' && (f.T?.guard || f.T?.mimic || f.shellUntil > g.time || f.wallUntil > g.time));
  const set = shared || new Set(), ctr = o.from?.(h, i) || centerOf(c, h), struck = [];
  for (const f of foes) if (core.strike(c, f, h.beu, { set, phase: h.phase, from: ctr, heavy: !!h.heavy, el: o.el?.(f), tick: tk?.tick, gap: tk?.gap, at: tk?.at })) struck.push(f);
  if (!c.primary && struck.length) c.primary = struck[0];
  if (c.e.dot && carriesDot) for (const f of struck) applyDot(c, f);
  if (o.cc) applyCC(c, struck, i, h);
  c.hooks?.impact?.(c, h, ctr, struck, i);
  return struck;
}

// ------------------------------------------------------------------------------------------------ her side of three blessings
// (for the merge: the core's buff() carries power / speed / guard / atkSpeed / crit only. A barrier, a reflect, a death save,
// crowd-control resistance and the 'weaken' control (core.cc stores e._skWeak and nothing read it) need the hero's side;
// until the core carries them they are wired here, once per Player and SkillFx object, by wrapping Player.damage,
// Player.slowBy and SkillFx.cheatDeath. Each check reads the live blessing record, so an expired or replaced blessing does
// nothing.)
const GRACE = 1.5; // entities.js HURT_GRACE (= HIT_IFRAMES, round 43: 1.5 s): a blow inside it is swallowed before any of this matters
const liveBuff = (g, gid, id) => { const fx = g.skillFx, now = fx?.now?.() ?? 0; return (fx?.buffs || []).find((b) => b.id === gid && b.skill === id && b.until > now) || null; };
export function endBuff(g, gid, id) { const b = liveBuff(g, gid, id); if (b) { b.until = g.skillFx.now(); tickBuffs(g.skillFx); } }
// the foe that dealt a blow from `from` (a claw's reach, an arrow's shooter): the nearest living foe within 3.5 m of it
function attackerAt(g, from) {
  let best = null, bd = 3.5;
  for (const e of g.enemies || []) { if (!alive(e)) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd) { bd = d; best = e; } }
  return best;
}
export function heroHooks(g) {
  const p = g.player, fx = g.skillFx; if (!p) return null;
  const S = p._sk4 || (p._sk4 = { ward: null, save: null, ccRes: null });
  if (p._sk4Dmg !== p) {
    p._sk4Dmg = p;
    const dmg0 = p.damage, slow0 = p.slowBy;
    p.damage = function (amount, from, o = {}) {
      let a = amount;
      try { a = preHurt(g, this, S, amount, from, o); } catch (err) { console.warn('skill hook', err); a = amount; }
      if (a === 'absorbed') return 'blocked';
      return dmg0.call(this, a, from, o);
    };
    p.slowBy = function (k, dur, col) {
      const r = S.ccRes && liveBuff(g, S.ccRes.gid, S.ccRes.id) ? S.ccRes.amt : 0;
      return slow0.call(this, k * (1 - r), dur * (1 - r), col);
    };
  }
  if (fx && fx._sk4Save !== fx) {
    fx._sk4Save = fx; const cd0 = fx.cheatDeath;
    fx.cheatDeath = function () {
      const s = S.save;
      if (s && !s.used && liveBuff(g, s.gid, s.id)) { s.used = true; p.dead = false; p.hp = Math.max(1, Math.min(1, p.hp > 0 ? p.hp : 1)); try { s.fire?.(); } catch (err) { console.warn('skill hook', err); } return true; }
      return cd0 ? cd0.call(this) : false;
    };
  }
  return S;
}
function preHurt(g, p, S, amount, from, o) {
  if (p.inv > 0 || p.dead || g.godmode || !(amount > 0)) return amount;
  const left = (p.hurtUntil ?? -1) - g.time; if (!o.pierce && !o.tick && left > 0 && left <= GRACE + 1e-3) return amount; // (round 43: + 1e-3, as entities.js)
  const src = from && !o.tick ? attackerAt(g, from) : null;
  // a weakened foe (Serpent's Crown) hits softer
  const wk = src?._skWeak; if (wk && wk.until > g.time) amount *= 1 - Math.min(.5, wk.amt);
  // a barrier takes the blow first (in hit points after her guard), the first blow is sent back once
  const W = S.ward;
  if (W && W.hp > 0 && liveBuff(g, W.gid, W.id)) {
    const H = g.hero, eff = amount * (1 - (H.stats.guard || 0)) * (1 - Math.min(.9, H.temp?.ward || 0));
    if (!(eff > 0)) return amount;
    const take = Math.min(W.hp, eff); W.hp -= take;
    try { W.onAbsorb?.(take); } catch { /* a look */ }
    if (!W.reflected && src && !o.tick) { W.reflected = true; try { W.onReflect?.(src, eff); } catch (err) { console.warn('skill hook', err); } }
    if (W.hp <= 0) try { W.onBreak?.(); } catch { /* a look */ }
    if (take >= eff - 1e-6) { g.floatAt?.(p.pos, Math.round(take), 'miss', 2.3); return 'absorbed'; }
    amount *= 1 - take / eff;
  }
  return amount;
}
// one BEU in hit points against a foe (a reflect sized from a blow she took)
export const beuHp = (c, e) => c.core.dotAmount({ beu: 1, k: c.k, ult: false }, e) || 1;

// ------------------------------------------------------------------------------------------------ masks and pictures
// Void Reaver: a black-metal blade with an electric-violet edge, tip up (laid flat it points away from her)
const REAVER = [
  '...W...',
  '..VWV..',
  '..VKV..',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  '.VKMKV.',
  'VVKMKVV',
  'GGGGGGG',
  '..DHD..',
  '..DHD..',
  '...G...',
];
const REAVER_PAL = { W: '#f4e8ff', V: '#b47cff', K: '#1c1626', M: '#3e3458', G: '#6a5a8a', D: '#2a2236', H: '#51406c' };
const REAVER_GHOST = { W: '#ffffff', V: '#e0c4ff', K: '#7a4ae0', M: '#9a6aff', G: '#7a4ae0', D: '#6a3ad0', H: '#8a5aff' };
// Valkyrie: one wing of gold-white plates, spreading to the right (+x) from the shoulder (left column); the left wing is
// the same rows mirrored
const WING_R = [
  'SGGWW...........',
  'SGGWWWWW........',
  '.SGGWWWWWWWW....',
  '.SGGGWWWWWWWWWW.',
  '..SGGWWGWWGWWGWW',
  '..SGG.WW.WW.WW.W',
  '...SG..W..W..W..',
];
const mirror = (rows) => rows.map((r) => [...r].reverse().join(''));
const WING_L = mirror(WING_R);
const WING_PAL = { S: '#b88a2a', G: '#ffcf5a', W: '#fff6dc' };
// a spear of light, point down (her landing)
const SPEAR = [
  '..G..', '.GWG.', '.GWG.', '..W..', '..W..', '..W..', '..W..', '..W..', '..W..', '..W..', '..W..', '.GGG.', '.GWG.', 'GWWWG', '.WWW.', '.WWW.', '..W..',
];
const SPEAR_PAL = { G: '#ffcf5a', W: '#fffbe8' };
// the serpent's head, seen from above, snout up
const SNAKE = ['..GG..', '.GLLG.', 'GLLLLG', 'GELLEG', 'GLLLLG', '.GLLG.', '.GDDG.', '..DD..'];
const SNAKE_PAL = { G: '#2a6a2a', L: '#8fe05a', E: '#fff48a', D: '#1e4a18' };
// a gravity well's core: a dark indigo ball with a violet rim
const WELL = ['..VVVVV..', '.VKKKKKV.', 'VKKMKKKKV', 'VKMMKKKKV', 'VKKKKKKKV', 'VKKKKKKIV', 'VKKKKKIIV', '.VKKKIIV.', '..VVVVV..'];
const WELL_PAL = { V: '#8a6aff', K: '#120a2a', M: '#3a2a7a', I: '#24164e' };

// textures
const T = {
  // a crescent scar where the void echo closed (arc centred low in the picture, bulging toward the top)
  riftArc: () => paint('riftArc', 64, 40, (d) => {
    const rn = d.seed(5);
    for (let a = -1.05; a <= 1.05; a += .012) {
      const r = 30 + Math.sin(a * 9) * 1.2 + (rn() - .5) * 1.5, X = 32 + Math.sin(a) * r, Y = 38 - Math.cos(a) * r, th = 2.4 * (1 - Math.abs(a) / 1.15);
      for (let k = -th - 1; k <= th + 1; k += .5) { const q = Math.abs(k) / (th + 1); d.P(X + Math.sin(a) * k, Y - Math.cos(a) * k, q > .8 ? '#1a0a30' : q > .45 ? '#7a3ae0' : '#e8d4ff'); }
    }
    for (let i = 0; i < 26; i++) { const a = (rn() - .5) * 2, r = 30 + (rn() - .5) * 10; d.P(32 + Math.sin(a) * r, 38 - Math.cos(a) * r, rn() < .5 ? '#c69aff' : '#2a1448'); }
  }),
  // an eight-ray star sigil of light (the Valkyrie's launch) and a four-point spear star (her landing)
  starSigil: () => paint('starSigil', 64, 64, (d) => {
    d.ring(31.5, 31.5, 29, '#b88a2a', 0, TAU, 2); d.ring(31.5, 31.5, 26, '#fff6dc');
    for (let i = 0; i < 8; i++) { const a = i * PI / 4, L = i % 2 ? 18 : 25; for (let r = 4; r < L; r++) { const w = (1 - r / L) * 2.6; for (let s = -w; s <= w; s += .5) d.P(31.5 + Math.cos(a) * r - Math.sin(a) * s, 31.5 + Math.sin(a) * r + Math.cos(a) * s, Math.abs(s) < .8 ? '#ffffff' : '#ffcf5a'); } }
    d.disk(31.5, 31.5, 4, '#fff6dc');
  }),
  spearStar: () => paint('spearStar', 64, 64, (d) => {
    const rn = d.seed(11);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, L = 30; for (let r = 2; r < L; r++) { const w = (1 - r / L) * 4; for (let s = -w; s <= w; s += .5) d.P(31.5 + Math.cos(a) * r - Math.sin(a) * s, 31.5 + Math.sin(a) * r + Math.cos(a) * s, Math.abs(s) < 1 ? '#fffbe8' : Math.abs(s) < w - .8 ? '#ffcf5a' : '#5a4010'); } }
    for (let i = 0; i < 4; i++) { const a = i * PI / 2, L = 14; for (let r = 3; r < L; r++) d.P(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, '#ffe9a0'); }
    for (let i = 0; i < 30; i++) { const a = rn() * TAU, r = 6 + rn() * 22; d.P(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, '#3a2a10'); }
    d.disk(31.5, 31.5, 3.5, '#ffffff');
  }),
  // a reticle on the ground where she will land
  reticle: () => paint('reticle', 32, 32, (d) => {
    d.ring(15.5, 15.5, 14, '#ffcf5a'); d.ring(15.5, 15.5, 13, '#5a4010');
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; d.line(15.5 + Math.cos(a) * 8, 15.5 + Math.sin(a) * 8, 15.5 + Math.cos(a) * 14, 15.5 + Math.sin(a) * 14, '#fff6dc'); }
    d.disk(15.5, 15.5, 1.5, '#ffffff');
  }),
  // a meteor's burnt streak (head to the right), in three heats
  streak: (k) => paint('streak' + k, 64, 14, (d) => {
    const C = { amber: ['#ffe06a', '#ffb040', '#a8501a', '#3a1a08'], white: ['#ffffff', '#fff4d0', '#e0a050', '#3a2010'], crimson: ['#ffb0a0', '#e02838', '#7a0c18', '#24060a'] }[k];
    const rn = d.seed(k.length * 7);
    for (let X = 0; X < 64; X++) { const q = X / 63, w = 1 + q * 4.5; for (let Y = -w; Y <= w; Y++) { const e = Math.abs(Y) / w; if (rn() < .25 + q * .75) d.P(X, 7 + Y, e > .8 ? C[3] : e > .5 ? C[2] : q > .6 ? C[0] : C[1]); } }
  }),
  // the final skid of Meteorstep: a scorched ring of drag marks
  skid: () => paint('skid', 64, 64, (d) => {
    const rn = d.seed(3);
    for (let i = 0; i < 9; i++) { const a0 = i / 9 * TAU + rn() * .3, len = .5 + rn() * .5, r = 20 + rn() * 9; for (let a = a0; a < a0 + len; a += .02) for (let w = -1; w <= 1; w++) d.P(31.5 + Math.cos(a) * (r + w), 31.5 + Math.sin(a) * (r + w), w ? '#2a1408' : (a - a0 < len * .3 ? '#ffb040' : '#5a2a10')); }
    d.ring(31.5, 31.5, 13, '#e02838'); d.ring(31.5, 31.5, 12, '#3a0c08');
  }),
  // a serpent scale sigil (a glowing green scale with a rune line)
  scale: () => paint('scale', 16, 20, (d) => {
    for (let Y = 0; Y < 20; Y++) for (let X = 0; X < 16; X++) { const u = (X - 7.5) / 7.5, v = (Y - 8) / 11, r = u * u + v * v * (v < 0 ? 1.6 : .9); if (r < 1) d.P(X, Y, r > .78 ? '#0e2410' : r > .5 ? '#3f8a2a' : '#8fe05a'); }
    d.line(7.5, 4, 7.5, 15, '#e8ffc0'); d.line(5, 8, 10, 8, '#e8ffc0'); d.P(7, 3, '#ffffff');
  }),
  // a low venom haze (dithered, thin at the rim)
  haze: () => paint('haze', 48, 48, (d) => {
    const rn = d.seed(17);
    for (let Y = 0; Y < 48; Y++) for (let X = 0; X < 48; X++) { const r = Math.hypot(X - 23.5, Y - 23.5) / 24; if (r < 1 && rn() < (1 - r) * .55) d.P(X, Y, rn() < .3 ? '#c8ff8a' : rn() < .6 ? '#5ac040' : '#2a6a2a'); }
  }),
  // a fanged crown over a weakened foe
  crown: () => paint('crown', 12, 9, (d) => {
    for (const [x, y] of [[1, 2], [4, 0], [7, 0], [10, 2]]) { d.line(x, y, x, 6, '#8fe05a'); d.P(x, y, '#e8ffc0'); }
    d.line(0, 6, 11, 6, '#3f8a2a'); d.line(0, 7, 11, 7, '#1e4a18'); d.P(4, 8, '#ffffff'); d.P(7, 8, '#ffffff');
  }),
  // the ward's ring: a band of Greek-key ticks
  wardRing: () => paint('wardRing', 64, 64, (d) => {
    d.ring(31.5, 31.5, 30.5, '#b88a2a'); d.ring(31.5, 31.5, 29.5, '#fff6dc'); d.ring(31.5, 31.5, 26, '#ffcf5a');
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; for (let r = 26; r <= 30; r++) d.P(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, '#ffffff'); const b = a + .12; d.P(31.5 + Math.cos(b) * 30, 31.5 + Math.sin(b) * 30, '#ffffff'); d.P(31.5 + Math.cos(b) * 26, 31.5 + Math.sin(b) * 26, '#ffffff'); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .3; d.disk(31.5 + Math.cos(a) * 28, 31.5 + Math.sin(a) * 28, 2.2, '#ffffff'); }
  }),
  // the gravity well's gold octagon and the crisp ring it collapses into
  octagon: () => paint('octagon', 64, 64, (d) => {
    const v = (i, r) => [31.5 + Math.cos(i / 8 * TAU + PI / 8) * r, 31.5 + Math.sin(i / 8 * TAU + PI / 8) * r];
    for (const [r, c, w] of [[30, '#6a4a10', 3], [30, '#ffcf5a', 1], [24, '#b88a2a', 1]]) for (let i = 0; i < 8; i++) { const [a, b] = v(i, r), [x, y] = v(i + 1, r); d.line(a, b, x, y, c, w); }
    for (let i = 0; i < 8; i++) { const [a, b] = v(i, 30); d.disk(a, b, 2, '#fff2b0'); }
  }),
  thinRing: () => paint('thinRing', 64, 64, (d) => { d.ring(31.5, 31.5, 30.5, '#ffffff'); d.ring(31.5, 31.5, 29.5, '#b08aff'); d.ring(31.5, 31.5, 28.5, '#3a1a7a'); }),
  // Avernus: the underworld seam and the blossom it opens into
  seam: () => paint('seam', 64, 12, (d) => {
    const rn = d.seed(21); let Y = 6;
    for (let X = 0; X < 64; X++) { Y += (rn() - .5) * 1.6; Y = Math.max(3, Math.min(8, Y)); const w = 1 + Math.sin(X / 63 * PI) * 2.2; for (let k = -w - 1; k <= w + 1; k++) d.P(X, Y + k, Math.abs(k) > w ? '#140404' : Math.abs(k) > w * .5 ? '#ff4a3a' : '#ffd08a'); }
  }),
  blossom: () => paint('blossom', 64, 64, (d) => {
    const C = 31.5;
    for (let Y = 0; Y < 64; Y++) for (let X = 0; X < 64; X++) {
      const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy) / 31, a = Math.atan2(dy, dx), pet = Math.abs(Math.cos(a * 4)), edge = .45 + .55 * pet ** .6;
      if (r > edge) continue;
      const vein = Math.abs(Math.sin(a * 4)) < .08 + r * .04 && r > .2, rim = r > edge - .08;
      d.P(X, Y, rim ? '#1a0606' : vein ? '#b04aff' : r < .18 ? '#ffd08a' : r < .3 ? '#ff4a3a' : pet > .6 ? '#8a1414' : '#3a0808');
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8; d.P(C + Math.cos(a) * 8, C + Math.sin(a) * 8, '#ffe9a0'); }
  }),
  petal: (k) => paint('petal' + k, 6, 8, (d) => { const c = k ? ['#ff6a3a', '#ffd08a', '#5a0a0a'] : ['#8a3ad8', '#e0b0ff', '#2a0a40']; for (let Y = 0; Y < 8; Y++) for (let X = 0; X < 6; X++) { const u = (X - 2.5) / 2.6, v = (Y - 3.5) / 3.8; if (u * u + v * v < 1) d.P(X, Y, u * u + v * v > .6 ? c[2] : Y < 3 ? c[1] : c[0]); } }),
  // Elysium: the winged avatar against the sky, its sigil halo, its boundary, the radiant sun under the first blow
  avatar: () => paint('avatar2', 128, 80, (d) => {
    const C = 63.5, gold = '#ffcf5a', pale = '#fff6dc', deep = '#b88a2a', ink = '#5a4010';
    for (const sd of [-1, 1]) for (let i = 0; i < 7; i++) { // the wings: seven long feathers a side, fanning up and out from the shoulders
      const a = -1.0 + i * .24, L = 58 - Math.abs(i - 2) * 4.5, x0 = C + sd * 7, y0 = 30;
      for (let r = 4; r < L; r++) {
        const X = x0 + sd * Math.cos(a) * r, Y = y0 + Math.sin(a) * r, w = r < L - 8 ? 1.6 : 1.6 * (L - r) / 8;
        for (let k = -w - 1; k <= w + 1; k += .5) d.P(X - sd * Math.sin(a) * k * 0 + 0, Y + k, Math.abs(k) > w ? ink : r > L - 10 ? pale : (Math.abs(k) < .6 ? pale : gold));
        if (r % 7 === 3 && r < L - 6) { d.P(X + sd * 1, Y + 3, deep); d.P(X + sd * 2, Y + 4, deep); }
      }
    }
    for (let Y = 27; Y < 78; Y++) { const w = 4 + (Y - 27) * .13; for (let X = -w; X <= w; X++) d.P(C + X, Y, Math.abs(X) > w - 1 ? ink : Math.abs(X) < 1 ? gold : (Y % 9 < 2 ? deep : pale)); } // the robe
    for (const sd of [-1, 1]) { d.line(C + sd * 4, 30, C + sd * 13, 12, ink, 3); d.line(C + sd * 4, 30, C + sd * 13, 12, pale, 1); } // raised arms
    d.disk(C, 20, 5.5, ink); d.disk(C, 20, 4.5, pale); d.ring(C, 19, 10, gold, 0, TAU, 2); d.ring(C, 19, 11.5, ink); // head and halo
  }),
  sigilRing: () => paint('sigilRing', 96, 96, (d) => {
    const C = 47.5; d.ring(C, C, 46.5, '#b88a2a', 0, TAU, 2); d.ring(C, C, 45, '#fff6dc'); d.ring(C, C, 41, '#ffcf5a');
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; for (let r = 41; r <= 45; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, i % 3 ? '#ffcf5a' : '#ffffff'); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; d.disk(C + Math.cos(a) * 43, C + Math.sin(a) * 43, 2.4, '#9ad8ff'); d.P(C + Math.cos(a) * 43, C + Math.sin(a) * 43, '#ffffff'); }
  }),
  sun: () => paint('sun', 64, 64, (d) => {
    const C = 31.5;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, L = i % 2 ? 22 : 30; for (let r = 9; r < L; r++) { const w = (1 - r / L) * 2.4; for (let s = -w; s <= w; s += .5) d.P(C + Math.cos(a) * r - Math.sin(a) * s, C + Math.sin(a) * r + Math.cos(a) * s, Math.abs(s) < .8 ? '#ffffff' : '#ffcf5a'); } }
    d.disk(C, C, 9, '#ffcf5a'); d.disk(C, C, 7, '#fff6dc'); d.ring(C, C, 9, '#b88a2a');
  }),
  slashScar: () => paint('slashScar', 96, 16, (d) => {
    const rn = d.seed(9);
    for (let X = 0; X < 96; X++) { const q = Math.sin(X / 95 * PI), w = .6 + q * 4.5; for (let Y = -w - 1; Y <= w + 1; Y++) { const e = Math.abs(Y); if (e > w) { if (rn() < .6) d.P(X, 8 + Y, '#3a2a10'); } else d.P(X, 8 + Y, e < w * .35 ? '#ffffff' : e < w * .7 ? '#fff6dc' : '#ffcf5a'); } }
    for (let i = 0; i < 18; i++) { const X = rn() * 96, L = 2 + rn() * 4; d.line(X, 8, X + (rn() - .5) * 4, 8 + (rn() < .5 ? -L - 4 : L + 4), '#3a2a10'); }
  }),
};
export const TEX10 = T;

// a spectral feather (white-gold, flat) for Valkyrie and Elysium
const FEATHER = ['..W..', '.WGW.', '.WGW.', 'WWGWW', 'WWGWW', '.WGW.', '..G..', '..G..'];
const FEATHER_PAL = { W: '#fff6dc', G: '#ffcf5a' };
// feathers tossed out from a point, drifting down slowly
function feathers(c, P, n, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = (o.a0 ?? 0) + i / n * (o.spread ?? TAU) + Math.random() * .4, sp = (o.speed ?? 4) * (.5 + Math.random() * .7), vy = (o.up ?? 3) * (.6 + Math.random() * .6), spin = (Math.random() - .5) * 8;
    let vx = Math.sin(a) * sp, vz = Math.cos(a) * sp, y = P.y + (o.y0 ?? 1), x = P.x, z = P.z, v = vy;
    flatVox(c, FEATHER, o.pal || FEATHER_PAL, { x, y, z }, { px: o.px ?? .07, depth: 1, outline: o.ink ?? '#5a4010', dir: a }, (o.life ?? 1.4) * (.8 + Math.random() * .4), (e, k, h, dt) => {
      v -= 3.2 * dt; v = Math.max(v, -1.2); vx *= .97; vz *= .97; x += vx * dt; z += vz * dt; y += v * dt;
      const g0 = gy(c, x, z, P.y) + .08; if (y < g0) y = g0;
      h.position.set(x, y, z); h.rotation.y += spin * dt; h.userData.model.rotation.y = Math.sin(e.t * 7) * .5; opacity(h, k > .7 ? (1 - k) / .3 : 1);
    });
  }
}
export { feathers, FEATHER, FEATHER_PAL, SPEAR, SPEAR_PAL, WING_L, WING_R, WING_PAL, mirror };

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Void Reaver Strike: a black-metal blade with a violet edge sweeps her arc (a spark where it bites); her violet
  //      afterimage stays behind and its ghost blade closes back through the same space a third of a second later,
  //      leaving a crescent scar. Both blows are anchored where she cut (a foe that left the arc evades the echo)
  skill_055: {
    run(c) {
      const p = c.p, O = { ...c.origin }, f = O.f, R = c.e.range, ARC = c.e.arc;
      const shape = () => ({ kind: 'cone', x: O.x, z: O.z, f, r: R, arc: ARC, cap: c.e.cap });
      play('sfx_055_draw', .9);
      // the blade: from her right shoulder across to her left (pivot at the hilt by her hand)
      const blade = flatVox(c, REAVER, REAVER_PAL, at(p, f, .3, 1.05), { px: .13, depth: 2, outline: '#c69aff', pivot: 'base', dir: f + 1.1 }, .62, (e, k, h) => {
        const t = e.t, q = ease((t - .16) / .2), a = f + 1.1 - 2.3 * q; const P = at(p, f, .3, 1.05);
        h.position.set(P.x, P.y, P.z); h.rotation.y = a + PI; opacity(h, t < .45 ? 1 : Math.max(0, 1 - (t - .45) / .17));
        h.userData.model.scale.setScalar(t < .1 ? .6 + t * 4 : 1);
      });
      void blade;
      c.kit.trail(() => (c.t > .16 && c.t < .4 ? at(p, f + 1.1 - 2.3 * ease((c.t - .16) / .2), 2.2, 1.05) : null), { color: '#b47cff', size: .13, life: .25, dur: .45, every: .012 });
      // her afterimage, left where she cut, violet
      c.at(.36, null, () => { c.kit.afterimage(p.rig, { color: '#9a6aff', op: .5, life: .5 }); });
      // the echo: a ghost of the blade sweeping back through the same arc, .55 -> .7
      c.at(.5, null, () => play('sfx_055_echo', 1));
      flatVox(c, REAVER, REAVER_GHOST, { x: O.x, y: O.y + 1.05, z: O.z }, { px: .15, depth: 1, outline: '#2a0a50', pivot: 'base', dir: f - 1.2, opacity: .85 }, 1, (e, k, h) => {
        const t = e.t; h.visible = t > .46;
        const q = ease((t - .52) / .18), a = f - 1.2 + 2.4 * q; h.rotation.y = a + PI;
        opacity(h, t < .52 ? (t - .46) / .06 * .8 : t < .78 ? .85 : Math.max(0, .85 * (1 - (t - .78) / .2)));
      });
      c.kit.trail(() => (c.t > .52 && c.t < .72 ? off({ x: O.x, y: O.y + 1.05, z: O.z }, f - 1.2 + 2.4 * ease((c.t - .52) / .18), 2.3) : null), { color: '#d8b8ff', size: .15, life: .3, dur: .8, every: .012 });
      runSeq(c, {
        impact(c, h, ctr, foes) {
          if (h.phase === 'cut') {
            for (const t of foes) { const P = { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }; c.kit.flash(P, { color: '#fff2d0', r: 1.1, life: .14 }); sparks(c, P, 9, { colors: ['#ffffff', '#ffd08a', '#ff9a3a'], speed: 5, gravity: 12, life: .35, size: .08 }); }
            if (!foes.length) sparks(c, at(p, f, 1.6, 1), 5, { colors: ['#ffffff', '#ffd08a'], speed: 3, gravity: 10, life: .3, size: .07 });
            play('sfx_055_cut', 1); if (foes.length) c.g.hitstop?.(.04);
          } else {
            flat(c, T.riftArc(), off(O, f, 1.5), { w: 5, h: 3.1, f, lift: .06 }, 1.3, (e, k, m) => { m.material.opacity = k > .6 ? (1 - k) / .4 : 1; });
            sparks(c, off(O, f, 2.2, .3), 10, { colors: ['#e8d4ff', '#9a6aff', '#2a1448'], speed: 2, gravity: -3, life: .6, size: .09 });
            for (const t of foes) { const P = { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }; c.kit.flash(P, { color: '#b08aff', r: 1.6, life: .22 }); sparks(c, P, 8, { colors: ['#e8d4ff', '#7a3ae0', '#1a0a30'], speed: 2.5, gravity: -2, life: .5, size: .1 }); }
            play('sfx_055_close', 1.1); if (foes.length) { c.g.hitstop?.(.06); c.g.shake?.(.18); }
          }
        },
      }, { shape });
    },
    icon(d) {
      d.line(4, 20, 18, 6, '#b47cff', 3); d.line(4, 20, 18, 6, '#2a2236', 2); d.line(5, 19, 18, 6, '#4a4060'); d.p(19, 5, '#f4e8ff'); d.p(18, 5, '#f4e8ff');
      d.line(2, 17, 7, 22, '#6a5a8a', 2); d.line(3, 21, 1, 23, '#51406c');
      d.ring(14, 14, 9, '#7a4ae0', PI * 1.15, PI * 1.85); d.ring(14, 14, 7, '#c69aff', PI * 1.2, PI * 1.8);
      for (const [x, y] of [[20, 12], [21, 15], [17, 9]]) d.p(x, y, '#e0c4ff');
    },
    sfx: {
      sfx_055_draw: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2600], [.3, 900]], a: .1, d: .2, v: .2 }); A.metal(t + .15, 880, [1, 2.7], [.3, .15], [.3, .2], .05); } },
      sfx_055_cut: { rv: .25, f(A, t) { A.nz(t, { type: 'highpass', f: 2600, d: .06, v: .6 }); A.metal(t, 1174, [1, 1.5, 2.13, 3.1], [.5, .3, .2, .1], [.35, .25, .15, .1], .1); A.tone(t, { fc: [[0, 220], [.12, 80]], d: .12, v: .4 }); A.crk(t, .12, 140, .25, 3500); } },
      sfx_055_echo: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 300], [.2, 1800]], a: .15, d: .05, v: .35 }); A.tone(t, { w: 'triangle', fc: [[0, 180], [.2, 520]], a: .15, d: .05, v: .07 }); } },
      sfx_055_close: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 3000], [.18, 400]], d: .2, v: .55 }); A.tone(t, { w: 'sawtooth', fc: [[0, 120], [.3, 45]], d: .3, v: .2, filt: ['lowpass', 600, 1] }); A.metal(t + .01, 587, [1, 1.41, 2.6], [.4, .3, .2], [.6, .4, .3], .06); } },
    },
  },

  // ---- Valkyrie Rise: gold-white wing plates unfold on her back; a column of light and an eight-ray sigil mark the
  //      launch; she arcs up and, while she flies, steers where she comes down (a reticle shows it); feather shards follow
  //      the descent and a spear of light lands point-first, cracking a four-point star into the ground
  skill_056: {
    run(c) {
      const p = c.p, e = c.e, O = { ...c.origin }, land = e.hits.find((h) => h.phase === 'land'), tL = land.at, t0 = .1;
      const aim = { ...c.aimPoint(e.move) }; const lift = () => p.lift || 0;
      play('sfx_056_rise', 1);
      // the wings, flat behind her shoulders, unfolding
      for (const [rows, s] of [[WING_R, 1], [WING_L, -1]]) {
        flatVox(c, rows, WING_PAL, at(p, p.facing, -.2, 1.3), { px: .1, depth: 1, outline: '#5a4010', dir: p.facing }, tL + .35, (en, k, h) => {
          const t = en.t, q = ease(t / .18), P = at(p, p.facing, -.25, 1.35 + lift());
          h.position.set(P.x + Math.sin(p.facing + s * PI / 2) * .9 * q, P.y, P.z + Math.cos(p.facing + s * PI / 2) * .9 * q); h.rotation.y = p.facing + PI;
          h.userData.model.scale.set(.25 + .75 * q, 1, 1); h.userData.model.rotation.y = s * Math.sin(t * 16) * .18 * (t > t0 && t < tL ? 1 : 0);
          opacity(h, t > tL ? Math.max(0, 1 - (t - tL) / .35) : 1);
        });
      }
      // the steerable landing point and its reticle
      const steer = { x: aim.x, z: aim.z };
      flat(c, T.reticle(), aim, { w: 2.2, h: 2.2, lift: .07 }, tL + .05, (en, k, m) => { m.position.set(steer.x, gy(c, steer.x, steer.z, O.y) + .07, steer.z); m.rotation.z += .05; m.material.opacity = .6 + .4 * Math.sin(en.t * 20); });
      runSeq(c, {
        impact(c, h, ctr, foes) {
          if (h.phase !== 'launch') return;
          const P = { x: O.x, y: O.y, z: O.z };
          beam(c, { x: P.x, y: P.y - .2, z: P.z }, { x: P.x, y: P.y + 9, z: P.z }, { w: .45, color: '#ffe9a0' }, .55, (en, k, b) => { b.scale.set(1 - k * .6, 1 - k * .6, 1); return 1 - k; });
          flat(c, T.starSigil(), P, { r: 2.6, lift: .06 }, .9, (en, k, m) => { m.rotation.z += .02; m.material.opacity = k > .5 ? (1 - k) * 2 : 1; });
          c.kit.shock(P, { color: '#fff6dc', r0: .4, r1: 2.6, life: .35 });
          for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffe9a0', r: 1.1, life: .15 });
          play('sfx_056_launch', 1);
        },
      }, { skip: (h) => h.phase === 'land', shape: (h) => ({ kind: 'circle', x: O.x, z: O.z, r: h.r || 2.4, cap: e.cap }) });
      // the flight: an arc toward the steered point; her move keys pull the point while she is up (never beyond move + 2 m)
      c.at(t0, 'launch', () => {
        c.liftOwner = true; const sx = p.pos.x, sz = p.pos.z, T0 = tL - t0;
        c.kit.add(null, T0, (en, k, dt) => {
          const mv = c.g.worldMove?.() || { x: 0, y: 0 };
          if (Math.hypot(mv.x, mv.y) > .1) { steer.x += mv.x * 6 * dt; steer.z += mv.y * 6 * dt; const dx = steer.x - sx, dz = steer.z - sz, D = Math.hypot(dx, dz), M = e.move + 2; if (D > M) { steer.x = sx + dx / D * M; steer.z = sz + dz / D * M; } }
          const left = Math.max(.016, T0 - en.t), dx = steer.x - p.pos.x, dz = steer.z - p.pos.z, step = Math.min(1, dt / left);
          if (Math.hypot(dx, dz) > .05) { p.moveBy(dx * step, dz * step); p.facing = Math.atan2(dx, dz); }
          p.lift = Math.sin(PI * k) * 3.4;
          if (k > .45 && Math.random() < .5) sparks(c, { x: p.pos.x, y: p.pos.y + p.lift + 1, z: p.pos.z }, 1, { colors: ['#fff6dc', '#ffcf5a'], speed: .6, gravity: 1, life: .4, size: .08 });
          if (k >= .999) { p.lift = 0; return false; }
        });
        // feather shards trailing the descent
        c.kit.trail(() => (c.t > (t0 + tL) / 2 && c.t < tL ? { x: p.pos.x, y: p.pos.y + lift() + 1.2, z: p.pos.z } : null), { color: '#fff6dc', size: .16, life: .4, dur: tL - t0, every: .02, jitter: .25 });
      });
      c.at(tL - .16, null, () => play('sfx_056_dive', 1));
      // the spear of light, falling point-first onto where she lands
      c.at(tL - .14, null, () => bill(c, SPEAR, SPEAR_PAL, { x: steer.x, y: O.y + 5, z: steer.z }, { px: .2, depth: 2, outline: '#5a4010' }, .7, (en, k, gr) => { const t = en.t, q = Math.min(1, t / .14), P = p.pos; gr.position.set(P.x, P.y + 5 - 3.9 * q * q, P.z); setOpacity(gr, t < .3 ? 1 : Math.max(0, 1 - (t - .3) / .4)); }));
      c.at(tL, 'impact', () => {
        p.lift = 0; const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        const fs = c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: land.r || e.radius, cap: land.cap ?? e.cap });
        strikeSet(c, land, 0, fs, null, true, { from: () => P });
        flat(c, T.spearStar(), P, { r: e.radius, lift: .06, f: p.facing }, 1.4, (en, k, m) => { m.material.opacity = k < .08 ? k / .08 : k > .6 ? (1 - k) / .4 : 1; });
        c.kit.wall(P, { color: '#ffe9a0', r0: .5, r1: e.radius, h: .7, layers: 3, life: .4 });
        c.kit.flash({ x: P.x, y: P.y + .8, z: P.z }, { color: '#fff6dc', r: 2.4, life: .2 });
        feathers(c, P, 10, { speed: 4.5, up: 3.5, y0: .5 });
        for (const t of fs) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffe9a0', r: 1.2, life: .16 });
        play('sfx_056_land', 1.2); c.g.shake?.(.3); if (fs.length) c.g.hitstop?.(.06);
      });
      c.finish(tL + .7);
    },
    icon(d) {
      d.poly([[12, 9], [2, 3], [3, 7], [1, 9], [4, 11], [3, 14], [12, 13]], '#ffcf5a'); d.poly([[12, 9], [22, 3], [21, 7], [23, 9], [20, 11], [21, 14], [12, 13]], '#ffcf5a');
      for (const [a, b] of [[3, 7], [4, 11], [21, 7], [20, 11]]) d.line(12, 11, a, b, '#fff6dc');
      d.rect(11, 6, 3, 15, '#fff6dc'); d.poly([[9, 19], [15, 19], [12, 23]], '#ffffff'); d.rect(9, 7, 7, 2, '#b88a2a'); d.p(12, 4, '#ffffff'); d.p(12, 5, '#ffcf5a');
    },
    sfx: {
      sfx_056_rise: { rv: .5, f(A, t) { A.choir(t, [72, 76, 79], .08, .15, .5, .07); A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 400], [.3, 2400]], a: .05, d: .25, v: .35 }); } },
      sfx_056_launch: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 520], [.3, 1400]], a: .01, d: .3, v: .12 }); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.3, 600]], d: .3, v: .5 }); A.metal(t, 1568, [1, 2.4], [.3, .15], [.6, .4], .05); } },
      sfx_056_dive: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3200], [.16, 900]], a: .04, d: .12, v: .55 }); } },
      sfx_056_land: { rv: .6, f(A, t) { A.tone(t, { fc: [[0, 140], [.3, 45]], a: .002, d: .3, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .25, v: .8 }); A.metal(t + .01, 1046.5, [1, 2.76, 5.4], [.5, .3, .15], [1.2, .8, .4], .08); A.choir(t + .02, [72, 79, 84], .02, .1, .8, .06); } },
    },
  },

  // ---- Meteorstep: three short dashes, each where her keys point (straight on if none): amber, then white-hot, then
  //      crimson. Each leaves its afterimage, a meteor head at her feet, a trail of embers and a burnt streak on the
  //      ground; the third ends in a circular skid mark. Only the first dash makes her untouchable
  skill_057: {
    run(c) {
      const p = c.p, COL = ['#ffb040', '#fff4d0', '#e02838'], KEY = ['amber', 'white', 'crimson'], starts = [];
      runStd(c, {
        dashStart(c, r) {
          const mv = c.g.worldMove?.() || { x: 0, y: 0 };
          if (Math.hypot(mv.x, mv.y) > .3) p.facing = Math.atan2(mv.x, mv.y);
          starts[r] = { x: p.pos.x, y: p.pos.y, z: p.pos.z, f: p.facing };
          c.kit.afterimage(p.rig, { color: COL[r], op: .6, life: .9 });
          cube(c, at(p, p.facing, .3, .45), COL[r], .38, .26, (e, k, m, dt) => { const P = at(p, p.facing, .35, .45); m.position.set(P.x, P.y, P.z); m.rotation.x += dt * 14; m.rotation.y += dt * 9; m.scale.setScalar(.38 * (1 - k * .4)); });
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .45, z: p.pos.z }), { color: COL[r], size: .2, life: .5, dur: .24, every: .015, jitter: .25, rise: .6 });
          play('sfx_057_dash' + r, 1);
        },
        dashStep(c, pos, r) { if (Math.random() < .6) sparks(c, { x: pos.x, y: pos.y + .2, z: pos.z }, 2, { colors: [COL[r], '#ffffff', '#3a1a08'], speed: 2.5, gravity: 8, life: .35, size: .08 }); },
        dashEnd(c, pos, wall, r) {
          const S = starts[r]; if (!S) return;
          const dx = p.pos.x - S.x, dz = p.pos.z - S.z, L = Math.hypot(dx, dz);
          if (L > .3) flat(c, T.streak(KEY[r]), { x: S.x + dx / 2, y: S.y, z: S.z + dz / 2 }, { w: L + .6, h: 1.3, f: Math.atan2(dx, dz) + PI / 2, lift: .05 + r * .003 }, 1.6, (e, k, m) => { m.material.opacity = k > .55 ? (1 - k) / .45 : 1; });
          if (r === 2) {
            flat(c, T.skid(), p.pos, { r: 1.7, lift: .065, f: p.facing }, 1.8, (e, k, m) => { m.material.opacity = k < .1 ? k / .1 : k > .6 ? (1 - k) / .4 : 1; });
            c.kit.shock(p.pos, { color: '#e02838', r0: .4, r1: 2.2, life: .35 });
            sparks(c, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, 14, { colors: ['#e02838', '#ffb040', '#ffffff'], speed: 4, gravity: 10, life: .5, size: .09 });
            play('sfx_057_skid', 1);
          }
        },
        impact(c, h, ctr, foes, r) {
          for (const t of foes) { const P = { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }; c.kit.flash(P, { color: COL[r] || '#ffb040', r: 1.3, life: .16 }); sparks(c, P, 6, { colors: [COL[r] || '#ffb040', '#ffffff'], speed: 3, gravity: 8, life: .3, size: .08 }); }
          if (foes.length) { play('sfx_057_hit', .9); c.g.hitstop?.(.03); }
        },
      });
    },
    icon(d) {
      for (const [x, y, c] of [[4, 19, '#ffb040'], [10, 13, '#fff4d0'], [16, 7, '#e02838']]) { d.line(x - 3, y + 2, x + 3, y - 2, shadeHex(c, .6), 2); d.disk(x + 3, y - 2, 2.2, c); d.p(x + 3, y - 3, '#ffffff'); }
      d.ring(19, 5, 4, '#e02838', PI * .2, PI * 1.6); d.p(22, 2, '#ffffff');
    },
    sfx: {
      sfx_057_dash0: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 500], [.2, 2600]], a: .01, d: .2, v: .55 }); A.nz(t, { type: 'lowpass', fc: [[0, 800], [.2, 2400]], d: .2, v: .3 }); } },
      sfx_057_dash1: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 700], [.2, 3400]], a: .01, d: .2, v: .55 }); A.crk(t, .2, 90, .2, 4000); } },
      sfx_057_dash2: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 900], [.2, 4200]], a: .01, d: .2, v: .6 }); A.tone(t, { fc: [[0, 200], [.2, 90]], d: .2, v: .25 }); } },
      sfx_057_hit: { gap: .05, rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.12, 500]], d: .12, v: .5 }); A.tone(t, { fc: [[0, 260], [.1, 90]], d: .1, v: .3 }); } },
      sfx_057_skid: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1800], [.4, 500]], a: .01, d: .4, v: .4, am: [38, .5] }); A.crk(t, .4, [120, 20], .25, 2200); } },
    },
  },

  // ---- Serpent's Crown: a spectral serpent loops over the spot, drops seven scale sigils into a ring and breathes a low
  //      haze; the scales pulse on every poison tick; a weakened foe wears a small fanged crown while it hits softer
  skill_058: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius;
      const P0 = c.point = c.aimPoint(e.range), Y = P0.y, DOT = e.dot.at ?? .75;
      heroHooks(c.g);
      play('sfx_058_hiss', 1);
      // the serpent: a head and a tapering body of glowing cubes circling 3 m up, coiling down a little as it drops the scales
      const N = 24, body = new THREE.Group(), mats = [];
      for (let i = 0; i < N; i++) { const m = mat(i % 3 ? '#3f8a2a' : '#8fe05a', { opacity: .85 }); mats.push(m); const b = new THREE.Mesh(BOX(), m); b.scale.setScalar(.42 * (1 - i / N * .6)); body.add(b); }
      const head = voxel(SNAKE, SNAKE_PAL, { px: .14, depth: 2, outline: '#0e2410' }), hh = new THREE.Group(); head.rotation.x = -PI / 2; hh.add(head); body.add(hh);
      const path = (s) => { const a = s * 5.2, r = R * .62 * (1 - Math.max(0, s - .6) * .5); return { x: P0.x + Math.sin(a) * r, y: Y + 3.1 - Math.max(0, s - .5) * 1.2 + Math.sin(s * 14) * .15, z: P0.z + Math.cos(a) * r }; };
      c.kit.add(body, DOT + .5, (en, k) => {
        const s = en.t / (DOT + .5);
        body.children.forEach((b, i) => { if (b === hh) return; const q = path(Math.max(0, s - (i + 1) * .011)); b.position.set(q.x, q.y, q.z); b.rotation.y = s * 9 + i; });
        const h0 = path(s), h1 = path(s + .01); hh.position.set(h0.x, h0.y, h0.z); hh.rotation.y = Math.atan2(h1.x - h0.x, h1.z - h0.z) + PI;
        const op = en.t < .15 ? en.t / .15 : k > .8 ? (1 - k) / .2 : 1; mats.forEach((m) => { m.opacity = .85 * op; }); setOpacity(head, op);
      });
      // seven scale sigils dropping into a ring
      const scales = [];
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU + .2, G = { x: P0.x + Math.sin(a) * R * .72, z: P0.z + Math.cos(a) * R * .72 }, td = .35 + i * .05;
        c.at(td, null, () => {
          const top = path(td / (DOT + .5));
          card(c, T.scale(), top, { w: .45, h: .56 }, .32, (en, k, m) => { const q = k * k; m.position.set(top.x + (G.x - top.x) * q, top.y + (gy(c, G.x, G.z, Y) + .3 - top.y) * q, top.z + (G.z - top.z) * q); });
          c.at(td + .3, null, () => {
            scales.push(flat(c, T.scale(), { x: G.x, y: Y, z: G.z }, { w: .75, h: .92, f: a, lift: .06 }, e.dot.n * e.dot.every + .8, (en, k, m) => { const pulse = scales.flash ? Math.max(0, 1 - (c.t - scales.flash) / .25) : 0; m.scale.set(.75 * (1 + pulse * .35), .92 * (1 + pulse * .35), 1); m.material.opacity = (en.t < .1 ? en.t / .1 : k > .85 ? (1 - k) / .15 : .9) ; }));
            sparks(c, { x: G.x, y: Y + .2, z: G.z }, 4, { colors: ['#8fe05a', '#e8ffc0'], speed: 1.5, gravity: 4, life: .35, size: .07 });
            play('sfx_058_scale', .55);
          });
        });
      }
      // the haze and the ring's edge, from the moment the poison takes
      c.at(DOT - .05, null, () => {
        play('sfx_058_breath', 1);
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU, Q = off(P0, a, R * .35); flat(c, T.haze(), Q, { r: R * .65, lift: .3 + i * .02, opacity: .45 }, e.dot.n * e.dot.every + .6, (en, k, m) => { m.rotation.z += .004 * (i % 2 ? 1 : -1); m.material.opacity = .42 * (en.t < .3 ? en.t / .3 : k > .7 ? (1 - k) / .3 : 1); }); }
        c.kit.shock(P0, { color: '#8fe05a', r0: R * .3, r1: R, life: .5 });
        c.kit.groundMark(P0, { kind: 'venom', r: R * .9, color: '#5ac040', life: e.dot.n * e.dot.every + .5, fade: .3, opacity: .7 });
      });
      // the scales flash on each poison tick
      for (let i = 0; i < e.dot.n; i++) c.at(DOT + (i + 1) * e.dot.every, null, () => { scales.flash = c.t; play('sfx_058_tick', .5); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const t of foes) {
            card(c, T.crown(), { x: t.pos.x, y: t.pos.y + 2.4, z: t.pos.z }, { w: .6, h: .45 }, e.cc[0].dur, (en, k, m) => { if (!alive(t)) return false; m.position.set(t.pos.x, t.pos.y + (t.T?.height || 1.8) + .55 + Math.sin(en.t * 4) * .05, t.pos.z); m.material.opacity = k > .85 ? (1 - k) / .15 : 1; });
            c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#8fe05a', r: 1, life: .16 });
          }
        },
        tail: e.dot.n * e.dot.every + .6,
      });
    },
    icon(d) {
      d.ring(12, 12, 8, '#3f8a2a', 0, PI * 2, 2); d.ring(12, 12, 8, '#8fe05a');
      for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 - PI / 2; d.disk(12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8, 1.6, '#8fe05a'); d.p(12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8 - 1, '#e8ffc0'); }
      d.poly([[8, 9], [12, 5], [16, 9], [14, 13], [10, 13]], '#2a6a2a'); d.p(10, 9, '#fff48a'); d.p(14, 9, '#fff48a'); d.line(12, 13, 12, 16, '#c83a3a'); d.p(11, 17, '#c83a3a'); d.p(13, 17, '#c83a3a');
    },
    sfx: {
      sfx_058_hiss: { rv: .4, f(A, t) { A.nz(t, { type: 'highpass', f: 3800, a: .1, h: .3, d: .3, v: .22, am: [18, .5] }); A.tone(t, { w: 'sine', fc: [[0, 660], [.6, 440]], a: .1, d: .4, v: .04, vib: [6, 40] }); } },
      sfx_058_scale: { gap: .03, rv: .3, f(A, t) { A.metal(t, 1975, [1, 2.4], [.3, .15], [.15, .1], .04); } },
      sfx_058_breath: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 600], [.6, 1400]], a: .2, d: .5, v: .4 }); A.tone(t, { w: 'triangle', f: 110, a: .2, d: .5, v: .06 }); } },
      sfx_058_tick: { gap: .05, rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, f: 1600, d: .08, v: .2 }); A.tone(t, { fc: [[0, 520], [.06, 780]], d: .06, v: .06 }); } },
    },
  },

  // ---- Sanctified Ward: a white-gold ward unfolds into three rings turning at her feet, waist and shoulders; a barrier
  //      of 14% of her health holds while they turn (they dim as it wears). The first blow that reaches her flips the
  //      rings' spin and sends a spear of light back at the striker (20% of the blow, at most 1 BEU, once per cast)
  skill_059: {
    run(c) {
      const p = c.p, e = c.e, b = e.buff, g = c.g, S = heroHooks(g), mx = g.hero?.maxHp || p.maxHp || 100;
      play('sfx_059_unfold', 1);
      const W = { gid: 'grp:' + b.group, id: c.id, hp: mx * b.shield, max: mx * b.shield, reflected: false, spin: 1, broke: false };
      const rings = [];
      [[.08, 1.25, 1.6], [.95, 1.0, -2.3], [1.75, .8, 3.1]].forEach(([y, r, sp], i) => {
        rings.push(flat(c, T.wardRing(), p.pos, { r, y: p.pos.y + y, lift: 0, po: i, add: true }, b.dur + .2, (en, k, m, dt) => {
          const live = !W.broke && liveBuff(g, W.gid, W.id); if (en.t > .4 && !live) { en.fade = (en.fade || 0) + dt * 4; if (en.fade >= 1) return false; }
          const q = ease((en.t - i * .08) / .3); m.position.set(p.pos.x, p.pos.y + y + (p.lift || 0), p.pos.z); m.scale.set(r * 2 * q, r * 2 * q, 1);
          m.rotation.z += sp * W.spin * dt; m.material.opacity = (.35 + .65 * W.hp / W.max) * (1 - (en.fade || 0)) * (q > 0 ? 1 : 0);
        }));
      });
      W.onAbsorb = () => { for (const r of rings) if (!r.dead) r.obj.scale.multiplyScalar(1.08); sparks(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, 5, { colors: ['#fff6dc', '#ffcf5a'], speed: 3, gravity: 6, life: .3, size: .08 }); play('sfx_059_absorb', .7); };
      W.onBreak = () => { W.broke = true; c.kit.debris({ x: p.pos.x, y: p.pos.y + .8, z: p.pos.z }, { n: 8, colors: ['#ffcf5a', '#fff6dc'], size: .1, speed: 3, up: 3, life: .6 }); play('sfx_059_break', .8); };
      W.onReflect = (src, eff) => {
        W.spin = -1.8;
        const beu = Math.min(b.reflectCap || 1, (b.reflect || .2) * eff / beuHp(c, src));
        const A = { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, f = Math.atan2(src.pos.x - A.x, src.pos.z - A.z);
        flatVox(c, SPEAR, SPEAR_PAL, A, { px: .12, depth: 2, outline: '#5a4010', dir: f + PI }, .2, (en, k, h) => { const B = { x: src.pos.x, y: src.pos.y + 1.1, z: src.pos.z }; h.position.set(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k, A.z + (B.z - A.z) * k); h.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); });
        play('sfx_059_reflect', 1);
        c.at(c.t + .18, null, () => {
          c.core.strike(c, src, beu, { phase: 'reflect', from: A, el: 'light' });
          const B = { x: src.pos.x, y: src.pos.y + 1.1, z: src.pos.z };
          beam(c, A, B, { w: .08, color: '#ffe9a0' }, .25);
          c.kit.flash(B, { color: '#fff6dc', r: 1.6, life: .2 }); c.kit.shock(src.pos, { color: '#ffcf5a', r0: .2, r1: 1.4, life: .3 });
        });
      };
      S.ward = W;
      c.kit.runes(p.pos, { n: 6, r: 1.2, color: '#ffe9a0', life: .7, rise: 1, size: .4, seed: 2 });
      runStd(c, { buffAt: .08, tail: b.dur + .3, buff(c) { c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#fff6dc', r: 1.6, life: .2 }); } });
    },
    icon(d) {
      d.ring(12, 13, 10, '#b88a2a', 0, PI * 2, 2); d.ring(12, 13, 7, '#ffcf5a'); d.ring(12, 13, 4.5, '#fff6dc');
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; d.p(12 + Math.cos(a) * 10, 13 + Math.sin(a) * 10, '#ffffff'); }
      d.line(12, 13, 21, 2, '#fff6dc', 2); d.poly([[19, 2], [23, 1], [22, 5]], '#ffffff');
    },
    sfx: {
      sfx_059_unfold: { rv: .7, f(A, t) { A.metal(t, 784, [1, 2.76, 5.4], [.5, .3, .15], [.9, .6, .4], .06); A.choir(t + .05, [67, 74, 79, 83], .1, .2, .7, .07); } },
      sfx_059_absorb: { gap: .08, rv: .3, f(A, t) { A.metal(t, 1318, [1, 2.4, 3.9], [.4, .25, .1], [.3, .2, .1], .06); A.nz(t, { type: 'highpass', f: 3000, d: .05, v: .3 }); } },
      sfx_059_reflect: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1500], [.15, 5000]], d: .15, v: .4 }); A.tone(t, { fc: [[0, 880], [.15, 1760]], d: .2, v: .12 }); A.metal(t + .17, 1568, [1, 2.4], [.4, .2], [.5, .3], .08); } },
      sfx_059_break: { rv: .4, f(A, t) { A.crk(t, .2, 200, .3, 4000); A.metal(t, 2093, [1, 1.7, 2.9], [.3, .2, .1], [.3, .2, .1], .05); } },
    },
  },

  // ---- Gravity Well: a dark indigo sphere forms inside an angular gold orbit; for two seconds ordinary foes drift in
  //      (a curved trail behind each), chips spiral toward it; then it collapses to a point and snaps out in a crisp ring
  skill_060: {
    run(c) {
      const e = c.e, R = e.radius, P0 = c.point = c.aimPoint(e.range), Y = P0.y, TC = e.hits[0].at, CC = e.cc[0];
      play('sfx_060_form', 1);
      const C = { x: P0.x, y: Y + 1.3, z: P0.z };
      // the sphere (turned to the camera), its shadow pool and the gold octagon round the area
      bill(c, WELL, WELL_PAL, C, { px: .16, depth: 3, outline: '#d8c0ff' }, TC + .12, (en, k, gr) => { const t = en.t, q = t < TC - .1 ? ease(t / .5) * (1 + Math.sin(t * 9) * .05) : Math.max(0, 1 - (t - (TC - .1)) / .2); gr.scale.setScalar(.2 + .9 * q); gr.position.y = C.y + Math.sin(t * 3) * .1; });
      flat(c, T.haze(), P0, { r: R * .5, opacity: .5, lift: .04 }, TC + .1, (en, k, m) => { m.material.color.set('#3a2a7a'); m.rotation.z -= .03; });
      flat(c, T.octagon(), P0, { r: R, lift: .06 }, TC + .1, (en, k, m) => { const q = ease(en.t / .35); m.scale.set(R * 2 * q, R * 2 * q, 1); m.rotation.z += .006; m.material.opacity = .9; });
      // the tilted gold orbit: eight bars round the sphere
      const orb = new THREE.Group(), gm = glow('#ffcf5a', .9);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = new THREE.Mesh(BOX(), gm), L = 2 * 1.6 * Math.sin(PI / 8); b.position.set(Math.sin(a + PI / 8) * 1.6 * Math.cos(PI / 8), 0, Math.cos(a + PI / 8) * 1.6 * Math.cos(PI / 8)); b.rotation.y = a + PI / 8; b.scale.set(L + .1, .09, .09); orb.add(b); }
      orb.position.set(C.x, C.y, C.z); orb.rotation.x = .5;
      c.kit.add(orb, TC + .05, (en, k) => { orb.rotation.y += .05; orb.rotation.z = Math.sin(en.t * 2) * .25; orb.scale.setScalar(en.t < .4 ? ease(en.t / .4) : en.t > TC - .2 ? Math.max(.05, 1 - (en.t - (TC - .2)) / .2) : 1); gm.opacity = .9; });
      // chips spiralling in
      for (let i = 0; i < 10; i++) c.at(.3 + i * .17, null, () => {
        const a0 = Math.random() * TAU, r0 = R * (.8 + Math.random() * .3), col = ['#6a5a8a', '#3a2a5a', '#ffcf5a'][i % 3];
        cube(c, off(P0, a0, r0, .3), col, .14, .8, (en, k, m) => { const r = r0 * (1 - k), a = a0 + k * 3.2; m.position.set(P0.x + Math.sin(a) * r, Y + .3 + k * 1, P0.z + Math.cos(a) * r); m.rotation.x += .2; m.scale.setScalar(.14 * (1 - k * .6)); }, false);
      });
      // the slow draw: 8 small pulls over the two seconds, ordinary foes only (elites a little, bosses never)
      const n = 8, step = (CC.amt || 2.4) / n;
      for (let i = 0; i < n; i++) c.at(.4 + i * (TC - .5) / n, null, () => {
        const fs = c.core.targets({ kind: 'circle', x: P0.x, z: P0.z, r: R, cap: e.cap, los: { x: P0.x, z: P0.z } });
        for (const f of fs) if (c.core.cc(c, f, { k: 'pull', amt: step, elite: CC.elite, boss: 0 }, P0) === true && i % 2 === 0) c.kit.trail(() => (alive(f) ? { x: f.pos.x, y: f.pos.y + .7, z: f.pos.z } : null), { color: '#8a6aff', size: .11, life: .45, dur: .4, every: .03 });
      });
      c.at(TC - .25, null, () => play('sfx_060_suck', 1));
      runSeq(c, {
        impact(c, h, ctr, foes) {
          c.kit.flash(C, { color: '#e0d0ff', r: 2.6, life: .2 });
          c.kit.shock(P0, { color: '#ffffff', r0: .3, r1: R, life: .28 });
          c.kit.wall(P0, { color: '#b08aff', r0: .3, r1: R, h: .5, layers: 2, life: .3 });
          flat(c, T.thinRing(), P0, { r: R, lift: .07 }, .9, (en, k, m) => { m.material.opacity = 1 - k; });
          c.kit.debris(P0, { n: 8, colors: ['#ffcf5a', '#b88a2a'], size: .12, speed: 6, up: 2, life: .6, r0: R * .9 });
          for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#b08aff', r: 1.2, life: .15 });
          play('sfx_060_collapse', 1.1); c.g.shake?.(.25); if (foes.length) c.g.hitstop?.(.05);
        },
      }, { shape: () => ({ kind: 'circle', x: P0.x, z: P0.z, r: R, cap: e.cap, los: { x: P0.x, z: P0.z } }) });
    },
    icon(d) {
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8, b = a + PI / 4; d.line(12 + Math.cos(a) * 10, 12 + Math.sin(a) * 6, 12 + Math.cos(b) * 10, 12 + Math.sin(b) * 6, '#ffcf5a'); }
      d.disk(12, 12, 5, '#8a6aff'); d.disk(12, 12, 4, '#120a2a'); d.p(10, 10, '#3a2a7a'); d.p(11, 10, '#3a2a7a');
      for (const [x, y] of [[3, 3], [21, 4], [2, 20], [20, 21]]) { d.p(x, y, '#6a5a8a'); d.line(x, y, x + (12 - x) * .3, y + (12 - y) * .3, '#3a2a5a'); }
    },
    sfx: {
      sfx_060_form: { rv: .6, duck: [.2, 1], f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [2.2, 110]], a: .3, h: 1.4, d: .4, v: .1, filt: ['lowpass', 380, 1] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 260, a: .4, h: 1.2, d: .4, v: .35, am: [5, .4] }); } },
      sfx_060_suck: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3800], [.25, 300]], a: .2, d: .05, v: .45 }); } },
      sfx_060_collapse: { rv: .6, f(A, t) { A.tone(t, { fc: [[0, 1800], [.05, 90]], a: .001, d: .25, v: .4 }); A.nz(t, { type: 'highpass', f: 1800, d: .06, v: .7 }); A.metal(t + .01, 659, [1, 2.76], [.4, .2], [.6, .4], .06); A.tone(t, { fc: [[0, 80], [.4, 35]], d: .4, v: .6 }); } },
    },
  },

  // ---- Avernus Bloom (side): an underworld seam glows open and a red-black blossom unfurls over it; on each of six
  //      pulses the petals throb and ember petals veined in violet fall into the field. A pulse sears as underworld fire,
  //      or as poison on a foe already poisoned: one kind per foe, never both
  skill_082: {
    run(c) {
      const e = c.e, R = e.radius, P0 = c.point = c.aimPoint(e.range), h0 = e.hits[0], f0 = c.origin.f, life = h0.at + (h0.n - 1) * h0.every + .6;
      play('sfx_082_seam', 1);
      flat(c, T.seam(), P0, { w: R * 2.1, h: .9, f: f0 + PI / 2, lift: .05 }, life, (en, k, m) => { const q = ease(en.t / .3); m.scale.set(R * 2.1 * q, .9 * (.3 + q * .7), 1); m.material.opacity = k > .85 ? (1 - k) / .15 : 1; });
      let throb = -9;
      flat(c, T.blossom(), P0, { r: R, lift: .07, f: f0 }, life, (en, k, m) => {
        const q = ease((en.t - .2) / .45), th = Math.max(0, 1 - (c.t - throb) / .3);
        m.scale.set(R * 2 * q * (1 + th * .08), R * 2 * q * (1 + th * .08), 1); m.rotation.z += .003; m.material.opacity = (en.t < .2 ? 0 : 1) * (k > .85 ? (1 - k) / .15 : .82);
      });
      c.kit.groundMark(P0, { kind: 'scorch', r: R * .6, color: '#ff4a3a', life, opacity: .8 });
      runSeq(c, {
        impact(c, h, ctr, foes, i) {
          throb = c.t;
          c.kit.shock(P0, { color: i % 2 ? '#b04aff' : '#ff4a3a', r0: R * .25, r1: R, life: .4, opacity: .8 });
          for (let j = 0; j < 5; j++) {
            const a = Math.random() * TAU, r = Math.random() * R * .9, x = P0.x + Math.sin(a) * r, z = P0.z + Math.cos(a) * r, top = P0.y + 2.4 + Math.random(), kind = (j + i) % 3 ? 1 : 0;
            card(c, T.petal(kind), { x, y: top, z }, { w: .32, h: .42 }, .7, (en, k, m) => { m.position.set(x + Math.sin(en.t * 8 + j) * .2, top - (top - gy(c, x, z, P0.y) - .1) * Math.min(1, k * 1.3), z); m.material.opacity = k > .8 ? (1 - k) / .2 : 1; });
          }
          for (const t of foes) { const pz = c.core.statusOn(t, 'poison').length || (t.dots || []).some((d) => d.kind === 'poison'); sparks(c, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, 6, { colors: pz ? ['#b04aff', '#e0b0ff', '#2a0a40'] : ['#ff6a3a', '#ffd08a', '#5a0a0a'], speed: 2, gravity: -2, life: .5, size: .1 }); }
          play(i % 2 ? 'sfx_082_pulseB' : 'sfx_082_pulseA', .8);
        },
      }, { shape: () => ({ kind: 'circle', x: P0.x, z: P0.z, r: R, cap: e.cap, los: { x: P0.x, z: P0.z } }), el: (f) => (c.core.statusOn(f, 'poison').length || (f.dots || []).some((d) => d.kind === 'poison') ? 'poison' : 'fire') });
    },
    icon(d) {
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; d.poly([[12, 12], [12 + Math.cos(a - .32) * 10, 12 + Math.sin(a - .32) * 10], [12 + Math.cos(a) * 11, 12 + Math.sin(a) * 11], [12 + Math.cos(a + .32) * 10, 12 + Math.sin(a + .32) * 10]], i % 2 ? '#3a0808' : '#8a1414'); d.line(12, 12, 12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, '#b04aff'); }
      d.disk(12, 12, 3, '#ff4a3a'); d.disk(12, 12, 1.5, '#ffd08a'); d.line(2, 21, 22, 20, '#ff4a3a'); d.line(4, 22, 20, 21, '#ffd08a');
    },
    sfx: {
      sfx_082_seam: { rv: .5, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.5, 900]], a: .2, d: .4, v: .6 }); A.crk(t, .5, [20, 90], .2, 1500, 'bandpass', 1); A.tone(t + .2, { w: 'triangle', fc: [[0, 220], [.4, 330]], a: .1, d: .4, v: .05 }); } },
      sfx_082_pulseA: { gap: .1, rv: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 500], [.08, 2000], [.3, 400]], a: .01, d: .25, v: .35 }); A.crk(t, .2, 40, .15, 2400); } },
      sfx_082_pulseB: { gap: .1, rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', f: 1200, q: 2.5, a: .02, d: .2, v: .2, am: [11, .6] }); A.tone(t, { fc: [[0, 300], [.1, 480]], d: .1, v: .1 }); } },
    },
  },

  // ---- ELYSIUM'S JUDGMENT (ultimate IV): a colossal winged avatar unfurls against the sky inside a turning halo of Greek
  //      sigils, its shadow on the field and a sigil ring marking the 12 m reach. Its light falls first as a pillar on her
  //      (feathers burst); eight lightning spears pin the ground in a ring, each arcing into the foes nearest it; then
  //      the avatar's sword comes down in one diagonal stroke and the field collapses in the brightest light of the cast
  skill_094: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.radius, C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      const [hA, hS, hC] = e.hits, T1 = hA.at, T2 = hS.at, TC = hC.at, f0 = p.facing;
      p.inv = Math.max(p.inv || 0, T1 + .1);
      play('sfx_094_tell', 1.1);
      // where the sky figure stands: over the far side of the field from the camera, high up
      const cam = g.skillFx?.camera, fw = V3(); if (cam) cam.getWorldDirection(fw); fw.y = 0; if (fw.lengthSq() < 1e-4) fw.set(0, 0, -1); fw.normalize();
      const SK = skyPlace(cam, C0, .5, 6, .45), SKY = SK.at, AW = SK.h * 1.6, AH = SK.h;
      // the boundary: a turning sigil ring, and the telegraph of the first blow
      flat(c, T.sigilRing(), C0, { r: R, lift: .08 }, TC + .9, (en, k, m) => { m.rotation.z += .002; m.material.opacity = (en.t < .4 ? en.t / .4 : k > .85 ? (1 - k) / .15 : 1) * .95; });
      c.kit.telegraph(C0, { r: R * .42, life: T1, color: '#ffe9a0' });
      // the avatar: unfurls (its wings open from the body out), hangs, rises away after the final stroke
      card(c, T.avatar(), SKY, { w: AW, h: AH, opacity: .75, order: 2 }, TC + 1, (en, k, m) => {
        const t = en.t, q = ease(t / .8); m.scale.set(AW * (.12 + .88 * q), AH * (.6 + .4 * q), 1);
        m.position.set(SKY.x, SKY.y + (t > TC ? (t - TC) * 3 : Math.sin(t * 1.6) * .25), SKY.z);
        m.material.opacity = (t < .3 ? t / .3 : t > TC ? Math.max(0, 1 - (t - TC) / .9) : 1) * .85;
      });
      // its shadow, a winged dark shape on the field
      flat(c, T.avatar(), { x: SKY.x, y: C0.y, z: SKY.z }, { w: AW, h: AH, f: Math.atan2(fw.x, fw.z), lift: .03, opacity: 0 }, TC + .8, (en, k, m) => { m.material.color.set('#20180a'); const t = en.t; m.material.opacity = (t < .8 ? t / .8 : t > TC ? Math.max(0, 1 - (t - TC) / .6) : 1) * .2; m.scale.x = AW * (.12 + .88 * ease(t / .8)); });
      // the halo: twelve sigils turning round the avatar's head
      for (let i = 0; i < 12; i++) {
        const s = runeSprite(['A', 'D', 'TH', 'LA', 'XI', 'PI', 'SI', 'PH', 'PS', 'OM'][i % 10], i % 3 ? '#ffe9a0' : '#9ad8ff', .7);
        c.kit.add(s, TC + .6, (en, k) => {
          const t = en.t, a = i / 12 * TAU + t * .6, r = ease(t / .6), H = { x: SKY.x, y: SKY.y + (t > TC ? (t - TC) * 3 : 0), z: SKY.z };
          const side = V3(-fw.z, 0, fw.x); s.position.set(H.x + side.x * Math.cos(a) * r * AW * .52, H.y + Math.sin(a) * r * AH * .56, H.z + side.z * Math.cos(a) * r * AW * .52);
          s.material.opacity = (t < .3 ? t / .3 : t > TC ? Math.max(0, 1 - (t - TC) / .5) : 1) * (Math.random() < .06 ? .5 : 1);
        });
      }
      c.at(.5, null, () => feathers(c, SKY, 6, { speed: 2, up: 0, y0: -2, life: 2.2 }));
      c.at(T1 - .25, null, () => play('sfx_094_approach', 1.1));
      // the spears: eight pins in a ring, each falls at its pulse and stays until the final stroke
      const SP = Array.from({ length: hS.n }, (_, i) => { const a = f0 + i / hS.n * TAU; return { a, x: C0.x + Math.sin(a) * R * .62, z: C0.z + Math.cos(a) * R * .62 }; });
      const LSPEAR = ['..W..', '.WBW.', 'WBBBW', '.WBW.', '..B..', '..B..', '..B..', '..B..', '..B..', '..B..', '..B..', '.BBB.', '..B..'];
      const LSPEAR_PAL = { W: '#ffffff', B: '#9ad8ff' };
      runSeq(c, {
        tail: .9,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'avatar') {
            beam(c, { x: C0.x, y: C0.y, z: C0.z }, { x: C0.x, y: C0.y + 12, z: C0.z }, { w: 1.1, color: '#ffe9a0' }, .45, (en, k, b) => { b.scale.set(1 - k * .7, 1 - k * .7, 1); return 1 - k; });
            flat(c, T.sun(), C0, { r: 4.8, lift: .07 }, 1.2, (en, k, m) => { m.rotation.z -= .01; m.material.opacity = k > .4 ? (1 - k) / .6 : 1; });
            c.kit.wall(C0, { color: '#ffe9a0', r0: .8, r1: R, h: 1, layers: 3, life: .55 });
            c.kit.shock(C0, { color: '#fff6dc', r0: .5, r1: R, life: .6 });
            feathers(c, C0, 14, { speed: 7, up: 4, y0: .8, life: 1.6 });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#fff6dc', r: 1.3, life: .18 });
            play('sfx_094_avatar', 1.2); g.shake?.(.4); g.hitstop?.(.06);
          } else if (h.phase === 'spears') {
            const S = SP[i];
            const Gp = { x: S.x, y: gy(c, S.x, S.z, C0.y), z: S.z };
            bill(c, LSPEAR, LSPEAR_PAL, { x: Gp.x, y: Gp.y + 9, z: Gp.z }, { px: .2, depth: 2, outline: '#10183a', rot: PI }, TC - c.t + .25, (en, k, gr) => { const t = en.t, q = Math.min(1, t / .1); gr.position.set(Gp.x, Gp.y + 1.25 + 7.75 * (1 - q * q) + (t > .1 ? Math.sin(t * 40) * .03 : 0), Gp.z); setOpacity(gr, k > .9 ? (1 - k) / .1 : 1); });
            c.at(c.t + .1, null, () => {
              bolt(c, { x: Gp.x, y: Gp.y + 9, z: Gp.z }, { x: Gp.x, y: Gp.y + .2, z: Gp.z }, { color: '#9ad8ff', n: 7, jit: .5, forks: 3, life: .18 });
              flat(c, T.spearStar(), Gp, { r: 1.3, lift: .08, f: S.a }, TC - c.t + .4, (en, k, m) => { m.material.color.set('#bfe4ff'); m.material.opacity = k > .85 ? (1 - k) / .15 : 1; });
              c.kit.shock(Gp, { color: '#9ad8ff', r0: .2, r1: 1.6, life: .25 });
              const near = foes.slice().sort((a, b) => Math.hypot(a.pos.x - S.x, a.pos.z - S.z) - Math.hypot(b.pos.x - S.x, b.pos.z - S.z)).slice(0, 2);
              for (const t of near) { bolt(c, { x: Gp.x, y: Gp.y + 1.6, z: Gp.z }, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#9ad8ff', n: 5, jit: .4, forks: 1, life: .16 }); c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#bfe4ff', r: 1, life: .12 }); }
              play('sfx_094_spear', .9); g.shake?.(.1);
            });
          } else { // the radiant collapse
            g.flash?.(.32, '#fff6d8'); g.shake?.(.85); g.hitstop?.(.12);
            play('sfx_094_impact', 1.4); c.at(c.t + .4, null, () => play('sfx_094_tail', 1));
            c.kit.flash({ x: C0.x, y: C0.y + 1.2, z: C0.z }, { color: '#fff6dc', r: 6, life: .3 });
            c.kit.shock(C0, { color: '#ffffff', r0: R, r1: .5, life: .2 });
            c.at(c.t + .12, null, () => { c.kit.wall(C0, { color: '#ffe9a0', r0: .5, r1: R * 1.05, h: 1.4, layers: 4, life: .6 }); c.kit.shock(C0, { color: '#fff6dc', r0: .5, r1: R * 1.05, life: .7 }); });
            c.kit.groundMark(C0, { kind: 'crack', r: R * .55, color: '#ffe9a0', life: 3, fade: .4 });
            c.kit.debris(C0, { n: 10, slab: true, colors: ['#f4f0e6', '#d8d2c4', '#b8b0a0'], size: .5, speed: 6, up: 7, life: 1.5, r0: 1, gravity: 18 });
            for (const S of SP) { c.kit.debris({ x: S.x, y: C0.y + .8, z: S.z }, { n: 3, colors: ['#9ad8ff', '#ffffff'], size: .12, speed: 3, up: 4, life: .7 }); bolt(c, { x: S.x, y: C0.y + 1.4, z: S.z }, { x: C0.x, y: C0.y + .6, z: C0.z }, { color: '#bfe4ff', n: 6, jit: .45, forks: 1, life: .22 }); }
            feathers(c, C0, 12, { speed: 8, up: 5, y0: .6, life: 1.8 });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffffff', r: 1.5, life: .2 });
          }
        },
      }, { shape: () => ({ kind: 'circle', x: C0.x, z: C0.z, r: R, cap: e.cap, los: { x: C0.x, z: C0.z } }), from: () => C0 });
      // the sword's stroke: from high over one corner, diagonally down through the centre, landing as the field collapses
      const SWORD = [
        '....W....', '...WGW...', '...WGW...', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', '..WWGWW..', 'BBBBBBBBB', '.BDDDDDB.', '...DHD...', '...DHD...', '...DHD...', '....B....',
      ];
      const SWORD_PAL = { W: '#fffbe8', G: '#ffcf5a', B: '#b88a2a', D: '#6a4a18', H: '#ffcf5a' };
      const diag = f0 + PI * .75, A0 = { x: C0.x + Math.sin(diag) * 9, y: C0.y + 13, z: C0.z + Math.cos(diag) * 9 };
      c.at(TC - .55, null, () => { play('sfx_094_sword', 1.2); flat(c, T.slashScar(), C0, { w: R * 1.9, h: 1.2, f: diag + PI / 2, lift: .09, opacity: 0 }, 2.6, (en, k, m) => { const t = en.t; m.material.opacity = t < .55 ? 0 : t < .62 ? 1 : Math.max(0, 1 - (t - 1.4) / 1.2); m.scale.x = R * 1.9 * clamp01((t - .5) / .12); }); });
      c.at(TC - .5, null, () => bill(c, SWORD, SWORD_PAL, A0, { px: .3, depth: 2, outline: '#3a2808', opacity: .9 }, .9, (en, k, gr, dt, cam) => {
        const t = en.t, q = ease(t / .5), P = { x: A0.x + (C0.x - A0.x) * q, y: A0.y + (C0.y + 2 - A0.y) * q, z: A0.z + (C0.z - A0.z) * q };
        gr.position.set(P.x, P.y, P.z);
        if (cam) { const a = new THREE.Vector3(A0.x, A0.y, A0.z).project(cam), b = new THREE.Vector3(C0.x, C0.y, C0.z).project(cam); gr.rotateZ(Math.atan2(b.y - a.y, (b.x - a.x) * (cam.aspect || 1.6)) - PI / 2); }
        setOpacity(gr, (t < .1 ? t / .1 : t > .52 ? Math.max(0, 1 - (t - .52) / .25) : 1) * .9);
      }));
    },
    icon(d) {
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = -.5 + i * .25; d.line(12, 9, 12 + s * Math.cos(a) * 11, 9 + Math.sin(a) * 9, i % 2 ? '#fff6dc' : '#ffcf5a'); }
      d.disk(12, 5, 2.4, '#fff6dc'); d.ring(12, 5, 4, '#ffcf5a'); d.poly([[10, 8], [14, 8], [15, 17], [9, 17]], '#ffe9a0');
      d.line(4, 22, 20, 12, '#9ad8ff'); d.line(5, 22, 21, 12, '#ffffff'); for (const x of [3, 9, 15, 21]) { d.line(x, 18, x, 23, '#9ad8ff'); d.p(x, 17, '#ffffff'); }
    },
    sfx: {
      sfx_094_tell: { rv: .8, duck: [.3, 1.2], f(A, t) { A.choir(t, [60, 67, 72, 76], .5, .4, .6, .14); A.nz(t, { buf: 'pink', type: 'bandpass', q: .8, fc: [[0, 400], [1.1, 1600]], a: .6, d: .4, v: .25 }); A.metal(t + .1, 523, [1, 2.76, 5.4], [.4, .25, .15], [1.5, 1, .6], .05); } },
      sfx_094_approach: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 400], [.25, 1600]], a: .05, d: .2, v: .12 }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 800], [.25, 4000]], a: .1, d: .15, v: .4 }); } },
      sfx_094_avatar: { rv: .7, duck: [.35, 1], f(A, t) { A.tone(t, { fc: [[0, 110], [.5, 40]], a: .002, d: .6, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [.5, 200]], d: .5, v: .9 }); A.choir(t, [72, 79, 84], .02, .2, .8, .1); A.metal(t, 1046.5, [1, 2.76], [.4, .2], [1, .6], .06); } },
      sfx_094_spear: { gap: .06, rv: .4, f(A, t) { const z = A.tone(t, { w: 'sawtooth', f: 180, a: .002, d: .14, v: .14, filt: ['bandpass', 2600, 1] }); A.lfo(t, .14, 47, 110, z.osc.frequency, 'square'); A.crk(t, .16, 160, .3, 3800); A.tone(t + .02, { fc: [[0, 120], [.15, 50]], d: .15, v: .35 }); } },
      sfx_094_sword: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 300], [.5, 3600]], a: .35, d: .1, v: .5 }); A.metal(t + .1, 784, [1, 1.5, 2.13], [.3, .2, .1], [.6, .4, .3], .05); } },
      sfx_094_impact: { rv: .8, duck: [.5, 2.2], f(A, t) { A.tone(t, { fc: [[0, 80], [1.2, 26]], a: .002, d: 1.3, v: 1 }); A.nz(t, { type: 'highpass', f: 1600, d: .07, v: .9 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 3200], [1, 140]], a: .003, d: 1.1, v: 1.3 }); A.wobble(r.g2, t, 1, .08, .1); A.metal(t + .02, 261.6, [1, 2.76, 5.4, 8.9], [.5, .35, .2, .1], [2.2, 1.6, 1, .6], .12); A.crk(t, .9, [120, 8], .35, 2400, 'bandpass', 1); } },
      sfx_094_tail: { rv: .95, f(A, t) { A.choir(t, [60, 67, 72, 79], .1, .5, 1.8, .1); A.metal(t, 523.3, [1, 2, 3.01], [.4, .25, .15], [2.5, 2, 1.5], .06); } },
    },
  },
};
export { shadeHex, runeSprite, voxel, setOpacity };
