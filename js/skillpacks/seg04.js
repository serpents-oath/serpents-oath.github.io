// Skill rework (v31), segment 4 pack (levels 81-105, ultimate II Gate of Tartarus): the authored look, sound and icon of
// skill_019-024, side skill_076 and the ultimate skill_088. Mechanics come from the data (js/skilldata/seg04.js) through
// runStd (skillstd.js); every visual is a kit piece owned by its cast (skillkit.js), so a cancelled cast leaves nothing.
//
// This file also holds the LOCAL helpers the segment 4-6 packs share (seg05.js and seg06.js import them; nothing shared
// was edited): ground planes and sprites with their own pixel textures, voxel models laid flat for the top-down camera,
// glowing beams and bolts, a hero ward (shield / stagger / control / slow resistance) and a decoy that monsters target.
// See "for the merge" in the batch report.
import * as THREE from '../three.module.min.js';
import { runStd, resolveHit } from '../skillstd.js';
import { voxel, setOpacity, runeSprite, shadeHex, pixTex } from '../skillkit.js';
import { tierOf, alive } from '../skillcore.js';
import { audio } from '../audio.js';

export const PI = Math.PI;
export const play = (n, vol = 1.2) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
export const ptAt = (P, a, d, y = 0) => ({ x: P.x + Math.sin(a) * d, y: (P.y || 0) + y, z: P.z + Math.cos(a) * d });
export const spark = (c, P, n, o) => c.g.fx?.spawn?.(V3(P.x, P.y, P.z), n, o);
const flatD = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------------------------------------------ local VFX helpers
const PLANE = new THREE.PlaneGeometry(1, 1), BOX = new THREE.BoxGeometry(1, 1, 1);
PLANE.userData.cached = true; BOX.userData.cached = true;
// a pixel texture drawn with a tiny canvas API: q.p(x, y, c), q.disk, q.ring, q.line, q.N (size)
export function tex(key, N, draw) {
  return pixTex('sk2:' + key, N, N, (x) => {
    const q = {
      N, x,
      p(X, Y, c) { if (X < 0 || Y < 0 || X >= N || Y >= N) return; x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), 1, 1); },
      disk(cx, cy, r, c) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let X = Math.floor(cx - r); X <= cx + r; X++) if ((X - cx) ** 2 + (y - cy) ** 2 <= r * r) q.p(X, y, c); },
      ring(cx, cy, r, c, w = 1, a0 = 0, a1 = PI * 2) { const n = Math.ceil(r * 7 * Math.abs(a1 - a0)) + 4; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (let k = 0; k < w; k++) q.p(cx + Math.cos(a) * (r - k), cy + Math.sin(a) * (r - k), c); } },
      line(x0, y0, x1, y1, c, w = 1) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1; for (let i = 0; i <= n; i++) { const X = x0 + (x1 - x0) * i / n, Y = y0 + (y1 - y0) * i / n; if (w > 1) q.disk(X, Y, w / 2, c); else q.p(X, Y, c); } },
      rect(X, Y, w, h, c) { x.fillStyle = c; x.fillRect(X, Y, w, h); },
    };
    draw(q);
  });
}
// a plane laid on the ground with its own texture; o: { r | w, h, rot, lift, y, opacity, order, add }
export function flat(c, t, pos, o = {}, life = 1, upd) {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: o.opacity ?? 1, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.material.userData.own = true; m.rotation.x = -PI / 2; m.rotation.z = o.rot || 0;
  m.position.set(pos.x, (o.y ?? c.kit.raw.ground(pos.x, pos.z, pos.y)) + (o.lift ?? .05), pos.z);
  m.scale.set(o.w ?? (o.r ?? 1) * 2, o.h ?? (o.r ?? 1) * 2, 1); m.renderOrder = o.order ?? 4;
  return c.kit.add(m, life, upd);
}
// a camera-facing sprite with its own texture
export function spr(c, t, pos, size, life = 1, upd, o = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, depthTest: o.depthTest ?? true, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.material.userData.own = true; s.position.set(pos.x, pos.y, pos.z); s.scale.setScalar(size); s.renderOrder = o.order ?? 20;
  return c.kit.add(s, life, upd);
}
// a voxel model laid flat (its face up, for the camera that looks down), its +x along heading `yaw` (a facing angle)
export function lay(c, rows, pal, pos, o = {}, life = 1, upd) {
  const inner = voxel(rows, pal, o), hold = new THREE.Group(); inner.rotation.x = -PI / 2; hold.add(inner);
  hold.position.set(pos.x, pos.y, pos.z); hold.rotation.y = (o.yaw ?? 0) - PI / 2; hold.userData.inner = inner;
  return c.kit.add(hold, life, upd);
}
// a voxel model facing the camera, turned in its own plane by o.rot
export function bill(c, rows, pal, pos, o = {}, life = 1, upd) {
  const grp = voxel(rows, pal, o); grp.position.set(pos.x, pos.y, pos.z);
  return c.kit.add(grp, life, (e, k, dt, cam) => { if (cam) { grp.quaternion.copy(cam.quaternion); grp.rotateZ(o.rot || 0); } return upd?.(e, k, dt, cam); });
}
// glowing boxes between points (a beam, a filament, a bolt), one group, one material
export function glowMat(color, op = 1, add = true) { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }); m.userData.own = true; return m; }
export function segMesh(m, a, b, w) {
  const s = new THREE.Mesh(BOX, m), dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || .001;
  s.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); s.scale.set(w, w, L); s.lookAt(b.x, b.y, b.z); return s;
}
export function setSeg(s, a, b, w) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || .001; s.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); s.scale.set(w, w, L); s.lookAt(b.x, b.y, b.z); }
// a jagged bolt from a to b: a white core over a coloured sheath
export function bolt(c, a, b, o = {}) {
  const grp = new THREE.Group(), n = o.n ?? 6, j = o.jit ?? .35, core = glowMat('#ffffff', 1), sh = glowMat(o.color || '#9fd8ff', .7);
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const k = i / n, q = i === n ? b : { x: a.x + (b.x - a.x) * k + (Math.random() - .5) * j * 2, y: a.y + (b.y - a.y) * k + (Math.random() - .5) * j, z: a.z + (b.z - a.z) * k + (Math.random() - .5) * j * 2 };
    grp.add(segMesh(sh, prev, q, o.w ?? .16)); grp.add(segMesh(core, prev, q, (o.w ?? .16) * .4)); prev = q;
  }
  return c.kit.add(grp, o.life ?? .16, (e, k) => { sh.opacity = .75 * (1 - k); core.opacity = k < .5 ? 1 : (1 - k) * 2; });
}
// follow a rig bone in world space (a plate on her arm): sets obj's world pose from the bone's each frame
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
export function onBone(obj, bone, off) {
  if (!bone) return false;
  bone.getWorldPosition(_v); bone.getWorldQuaternion(_q); obj.position.copy(_v); obj.quaternion.copy(_q);
  if (off) obj.translateX(off.x || 0).translateY(off.y || 0).translateZ(off.z || 0);
  return true;
}

// ------------------------------------------------------------------------------------------------ hero ward (local)
// Shields, stagger resistance, control resistance and slow immunity are not in the shared core's blessings yet (skillcore.js
// buff knows power / speed / guard / atkSpeed / crit). This wraps the Player's own damage / hitWeight / slowBy ONCE per
// player object and reads a small table of running wards; with nothing running the wrappers pass straight through.
// Blows marked pierce (scripted: story, a boss's grab or lethal red) and ticks bypass the shield.
export const WARD = { shield: null, poise: [], cc: [], slowImmune: 0 };
const now = (g) => g.time || 0;
export function wardHero(g) {
  const p = g.player; if (!p || p._sk2Ward) return;
  p._sk2Ward = true;
  const dmg = p.damage, hw = p.hitWeight, sb = p.slowBy;
  p.damage = function (amount, from, o = {}) {
    const S = WARD.shield, t = now(g);
    if (S && S.hp > 0 && S.until > t && S.p === this && amount > 0 && !o.pierce && !o.tick && !this.dead && !(this.inv > 0) && !g.godmode && !((this.hurtUntil ?? -1) > t)) {
      const H = this.hero, eff = amount * (1 - (H?.stats?.guard || 0)) * (1 - Math.min(.9, H?.temp?.ward || 0)), take = Math.min(S.hp, eff);
      S.hp -= take; S.onHit?.(take, S.hp / S.max);
      if (take >= eff - 1e-6) { g.floatAt?.(this.pos, Math.max(1, Math.round(take)), 'miss', 2.3); this.hurtUntil = t + .25; return 'blocked'; }
      amount *= 1 - take / eff;
    }
    return dmg.call(this, amount, from, o);
  };
  p.hitWeight = function (amount, from, o) { const w = hw.call(this, amount, from, o), t = now(g), k = WARD.poise.filter((x) => x.until > t).reduce((a, x) => Math.max(a, x.k), 0); return w * (1 - k); };
  if (sb) p.slowBy = function (k, dur, color) {
    const t = now(g); if (WARD.slowImmune > t) return;
    const r = WARD.cc.filter((x) => x.until > t).reduce((a, x) => Math.max(a, x.k), 0);
    return sb.call(this, k, dur * (1 - r), color);
  };
}
// the blessing this cast asked for is the one running in its group (not refused by a stronger one)
export const holds = (c) => c.core.activeBuffs().some((b) => b.id === c.id);
// a recast of the same blessing: the older cast's look gives way to the new one (the blessing itself refreshes in the core)
export function replaceOlder(c) { for (const o of c.core.live(c.id)) if (o !== c && !o.done) o.cancel('recast'); }

// ------------------------------------------------------------------------------------------------ decoy (local)
// A duck-typed ally (no rig of its own: a glass copy of hers) in g.allies, so monsters' blows reach it (entities.js Enemy
// attack loops over [player, ...allies]); ordinary and elite foes near it are made to target it while it stands (their
// target() is overridden on the instance and restored after). Bosses are never fooled.
export function makeDecoy(c, pos, life, o = {}) {
  const g = c.g, root = new THREE.Group(), d = {
    decoy: true, ghostly: true, dead: false, g, rig: { root }, anim: { moving: false }, pos: V3(pos.x, pos.y, pos.z), facing: o.facing || 0,
    radius: .4, hp: 1, maxHp: 1, hop: 0, vy: 0, knock: V3(), blows: 0, maxBlows: o.blows ?? 2, onBlow: o.onBlow, onEnd: o.onEnd,
    sync() { root.position.set(this.pos.x, this.pos.y, this.pos.z); root.rotation.y = this.facing; },
    snapGround() { this.pos.y = g.world?.ground?.(this.pos.x, this.pos.z) ?? this.pos.y; },
    moveBy() { return false; }, faceTo() { }, remove() { },
    update() { this.knock.set(0, 0, 0); },
    damage(amount, from) { if (this.dead) return false; this.blows++; this.onBlow?.(this, from); if (this.blows >= this.maxBlows) end('broken'); return true; },
  };
  const taunted = new Map();
  const taunt = () => {
    for (const e of g.enemies || []) {
      if (taunted.has(e) || !alive(e) || tierOf(e) === 'boss' || e.peaceful || flatD(e.pos, d.pos) > (o.reach ?? 11)) continue;
      const own = Object.prototype.hasOwnProperty.call(e, 'target') ? e.target : undefined, base = own || Object.getPrototypeOf(e).target;
      if (typeof base !== 'function') continue;
      const fn = function () { return !d.dead && alive(this) ? d : base.call(this); };
      e.target = fn; taunted.set(e, { fn, own });
    }
  };
  const untaunt = () => { for (const [e, r] of taunted) if (e.target === r.fn) { if (r.own) e.target = r.own; else delete e.target; } taunted.clear(); };
  let ended = false;
  const end = (why) => {
    if (ended) return; ended = true; d.dead = true; untaunt();
    g.allies = (g.allies || []).filter((a) => a !== d);
    d.onEnd?.(d, why);
  };
  d.end = end; (g.allies || (g.allies = [])).push(d);
  // the decoy lives as a kit entry of the cast (kept when another skill cuts in: flagged launched), ending with it
  let tt = 0;
  const ent = c.kit.add(null, life, (e, k, dt) => { if (ended) return false; tt -= dt; if (tt <= 0) { tt = .25; taunt(); } });
  ent.launched = true;
  const kill0 = ent.kill; ent.kill = () => { end('expired'); kill0(); };
  // (a kit kill on cast cleanup goes through kit.kill, not ent.kill: watch the cast's cleanup too)
  const off = c.core.on((ev) => { if (ev.cast === c && (ev.type === 'cleanup' || ev.type === 'cancel')) { end(ev.type === 'cancel' ? 'cancel' : 'expired'); off(); } });
  return d;
}

// ------------------------------------------------------------------------------------------------ masks and textures
// a meteor: a pitted rock with glowing seams (front view; it tumbles)
const METEOR = [
  '...DDDDD...',
  '..DRRSRRD..',
  '.DRSSOSSRD.',
  'DRSOYYOSSRD',
  'DSSOYWYOSRD',
  'DRSSOYOSSSD',
  'DSRSSOSRSRD',
  '.DSRSSSRSD.',
  '..DRRSSRD..',
  '...DDDDD...',
];
const METEOR_PAL = { D: '#2a1a12', R: '#5a3a28', S: '#7a5038', O: '#ff7a1a', Y: '#ffc23a', W: '#fff2b0' };
// the golden glass javelin (pointing +x)
const JAVELIN = [
  '..............WY.',
  'GGHHHHHHHHHHHWWYY',
  '..............WY.',
];
const JAVELIN_PAL = { G: '#a87818', H: '#ffe9a0', W: '#ffffff', Y: '#ffcf4a' };
// a dragon-tail plate (scale): a chevron, and the spade tip
const SCALE = [
  '.RR....',
  'RORR...',
  'ROYORR.',
  'RYYYYOR',
  'ROYORR.',
  'RORR...',
  '.RR....',
];
const SCALE_PAL = { R: '#a8241a', O: '#ff6a2a', Y: '#ffc23a' };
const SPADE = [
  'RR.......',
  'ROR......',
  'ROORRR...',
  'RYYYOORR.',
  'RYYYYYYOR',
  'RYYYOORR.',
  'ROORRR...',
  'ROR......',
  'RR.......',
];
// a black-ichor needle (pointing +x)
const NEEDLE = ['KKKKKKKKGGW', '.KKKKKKGG..'];
const NEEDLE_PAL = { K: '#141a12', G: '#5ad040', W: '#d8ffb0' };
// an obsidian tooth plate (pointing +x: its tip toward the maw's centre)
const TOOTH = [
  'DDDDDD.....',
  'DKKKKKDD...',
  'DKSSKKKKDD.',
  'DKKSSKKKRRD',
  'DKSSKKKKDD.',
  'DKKKKKDD...',
  'DDDDDD.....',
];
const TOOTH_PAL = { D: '#0a0608', K: '#22161e', S: '#4a3a52', R: '#ff3a1a' };
// a chain link (top view), alternating with a side-on link
const LINK_A = ['.MMM.', 'M...M', 'M...M', '.MMM.'];
const LINK_B = ['MMMMM', 'MDDDM'];
const LINK_PAL = { M: '#8a8078', D: '#3a3230' };
// a spectral hound head (front, rising out of the pit)
const HOUND = [
  'E.........E',
  'EE.......EE',
  '.EKKKKKKKE.',
  '.KKKKKKKKK.',
  'KKRRKKKRRKK',
  'KKRRKKKRRKK',
  '.KKKKKKKKK.',
  '..KKSSSKK..',
  '..KWKWKWK..',
  '...KKKKK...',
];
const HOUND_PAL = { E: '#3a1010', K: '#1a0a0a', R: '#ff3a1a', S: '#4a1a14', W: '#ffd0a0' };

// the meteor's warning: a fiery ring around an anvil silhouette
const T_ANVIL = () => tex('anvil', 64, (q) => {
  q.ring(32, 32, 31, '#ff8a3a', 2); q.ring(32, 32, 27, '#c8401a', 1);
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; q.line(32 + Math.cos(a) * 27, 32 + Math.sin(a) * 27, 32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30, '#ffc23a'); }
  // the anvil (seen from above, a horn on the left)
  const A = '#ffb050', B = '#c8401a';
  q.rect(22, 25, 22, 14, B); q.rect(23, 26, 20, 12, A); q.rect(12, 29, 11, 6, B); q.rect(13, 30, 10, 4, A); q.rect(8, 31, 5, 2, A); q.rect(26, 39, 12, 4, B);
  q.line(28, 29, 40, 29, '#fff2b0');
});
// a crater: layered orange cracks round a dark pit
const T_CRATER = () => tex('crater', 96, (q) => {
  let s = 4242; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const d = Math.hypot(x - 48, y - 48) / 48; if (d < .5 && r() < (1 - d * 1.6) * 1.2) q.p(x, y, d < .25 ? '#1a0e0a' : '#3a2416'); }
  for (let i = 0; i < 11; i++) {
    let a = i / 11 * PI * 2 + r() * .4, X = 48 + Math.cos(a) * 10, Y = 48 + Math.sin(a) * 10; const len = 18 + r() * 22;
    for (let k = 0; k < len; k++) { a += (r() - .5) * .6; X += Math.cos(a); Y += Math.sin(a); q.p(X, Y, '#2a120a'); q.p(X + 1, Y, k < len * .45 ? '#ffd24a' : k < len * .75 ? '#ff7a1a' : '#a8341a'); }
  }
  q.ring(48, 48, 12, '#ff7a1a', 2); q.ring(48, 48, 9, '#ffd24a');
});
// a clock ring (the javelin's): ticks and a hand
const T_CLOCK = () => tex('clockring', 32, (q) => {
  q.ring(16, 16, 15, '#ffcf4a', 1); q.ring(16, 16, 13, '#a87818', 1);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; q.line(16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11, 16 + Math.cos(a) * 13, 16 + Math.sin(a) * 13, i % 3 ? '#ffe9a0' : '#ffffff'); }
});
// the javelin's streak on the ground: a thin gold line with sand grains
const T_STREAK = () => tex('sandstreak', 32, (q) => { for (let x = 0; x < 32; x++) { q.p(x, 15, '#ffe9a0'); q.p(x, 16, '#ffcf4a'); if (x % 3 === 0) { q.p(x, 13, '#c8a050'); q.p(x + 1, 18, '#c8a050'); } } });
// the tail's swept arc: a crescent of scales on the ground (inner side at the centre of the texture)
const T_SWEEP = () => tex('tailsweep2', 96, (q) => {
  // rows of overlapping scales along a crescent (canvas angles -135..0 deg), each a dark-rimmed half disk with a hot edge
  for (let row = 0; row < 4; row++) {
    const r = 33 + row * 4;
    for (let j = 0; j < 22; j++) {
      const a = -PI * .75 + (j + (row % 2) * .5) / 21 * PI * .75; if (a > 0) continue;
      const X = 48 + Math.cos(a) * r, Y = 48 + Math.sin(a) * r, ux = Math.cos(a), uy = Math.sin(a);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const d = Math.hypot(dx, dy), out = dx * ux + dy * uy; if (d > 3.2 || out < -.6) continue;
        q.p(X + dx, Y + dy, d > 2.4 ? '#4a0c08' : out > 1.6 ? '#ffc23a' : row % 2 ? '#c8401a' : '#a8241a');
      }
    }
  }
  q.ring(48, 48, 47, '#ffc23a', 1, -PI * .75, 0); q.ring(48, 48, 31, '#7a1a10', 1, -PI * .75, 0);
});
// the mirror under the double: a silver rhombus sigil
const T_MIRROR = () => tex('mirror', 64, (q) => {
  const R = (r, c) => { for (let i = 0; i < 4; i++) { const a = i * PI / 2, b = a + PI / 2; q.line(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 32 + Math.cos(b) * r, 32 + Math.sin(b) * r, c); } };
  R(30, '#e8f4ff'); R(28, '#8aa8c8'); R(18, '#ffffff'); q.ring(32, 32, 10, '#bfe0ff');
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; q.p(32 + Math.cos(a) * 23, 32 + Math.sin(a) * 23, '#ffffff'); }
});
// a pale wind spiral (the leap's landing)
const T_SPIRAL = () => tex('windspiral', 96, (q) => {
  for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 260; i++) {
    const t = i / 260, a = arm * PI * 2 / 3 + t * PI * 2.6, r = 4 + t * 42;
    const c = t < .35 ? '#ffffff' : t < .7 ? '#d8f4ff' : '#9ad0e8'; q.p(48 + Math.cos(a) * r, 48 + Math.sin(a) * r, c); if (t < .8) q.p(48 + Math.cos(a) * (r + 1), 48 + Math.sin(a) * (r + 1), c);
  }
});
// a wind crescent (the leap's feet)
const T_CRESC = () => tex('windcresc', 32, (q) => { q.ring(16, 18, 13, '#ffffff', 2, PI * 1.1, PI * 1.9); q.ring(16, 18, 10, '#bfe8ff', 1, PI * 1.2, PI * 1.8); });
// the needles' fan, scratched on the ground at her feet (six black lines spreading along +x)
const T_FAN = () => tex('ichorfan2', 48, (q) => { for (let i = 0; i < 6; i++) { const a = (i - 2.5) * .19; q.line(4, 24, 4 + Math.cos(a) * 42, 24 + Math.sin(a) * 42, '#142a10', 3); q.line(4, 24, 4 + Math.cos(a) * 42, 24 + Math.sin(a) * 42, i % 2 ? '#8fe05a' : '#c8ff8a'); q.disk(4 + Math.cos(a) * 42, 24 + Math.sin(a) * 42, 1.5, '#e8ffd0'); } q.ring(4, 24, 30, '#3f8a2a', 1, -.55, .55); q.disk(4, 24, 3.5, '#3f8a2a'); q.disk(4, 24, 1.5, '#c8ff8a'); });
// toxic veins under a poisoned foe
const T_VEINS = () => tex('veins', 64, (q) => {
  let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 7; i++) {
    let a = i / 7 * PI * 2, X = 32, Y = 32;
    for (let k = 0; k < 26; k++) { a += (r() - .5) * .7; X += Math.cos(a); Y += Math.sin(a); q.p(X, Y, k < 12 ? '#8fe05a' : '#3f8a2a'); if (k === 14) { let b = a + .9, x2 = X, y2 = Y; for (let j = 0; j < 6; j++) { x2 += Math.cos(b); y2 += Math.sin(b); q.p(x2, y2, '#3f8a2a'); } } }
  }
  q.disk(32, 32, 3, '#141a12'); q.ring(32, 32, 4, '#5ad040');
});
// the maw: a lava-red depth inside a black crack ring
const T_MAW = () => tex('maw', 64, (q) => {
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = Math.hypot(x - 32, y - 32) / 32; if (d < .78) q.p(x, y, d < .25 ? '#ffcf5a' : d < .45 ? '#ff6a1a' : d < .62 ? '#c8201a' : '#4a0a08'); }
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; q.line(32 + Math.cos(a) * 25, 32 + Math.sin(a) * 25, 32 + Math.cos(a + .1) * 31, 32 + Math.sin(a + .1) * 31, '#0a0606', 2); }
  q.ring(32, 32, 31, '#120808', 2); q.ring(32, 32, 25, '#ff3a1a');
});
// the Gate of Tartarus: the pit under the doors (concentric red-black depth, eyes in the dark)
const T_PIT = () => tex('tartpit', 128, (q) => {
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const d = Math.hypot(x - 64, y - 64) / 64; if (d > .97) continue;
    const band = Math.floor(d * 9) % 2; q.p(x, y, d < .12 ? '#ffb04a' : d < .3 ? (band ? '#ff4a1a' : '#c8201a') : d < .7 ? (band ? '#6a1410' : '#4a0c0a') : (band ? '#3a0c0a' : '#2a0808'));
  }
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + .3, r = 30 + (i % 3) * 9, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r; q.rect(X - 3, Y, 2, 2, '#ff5a2a'); q.rect(X + 1, Y, 2, 2, '#ff5a2a'); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; q.line(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14, 64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60, '#ff7a2a'); }
  q.ring(64, 64, 62, '#1a0606', 3);
});
// one door leaf (the left half: its hinge edge at x 0, its meeting edge at x 63): iron bands, rivets, a skull boss
const T_DOOR = () => pixTex('sk2:tartdoor2', 64, 128, (x) => {
  const P = (X, Y, c) => { x.fillStyle = c; x.fillRect(X, Y, 1, 1); };
  for (let Y = 0; Y < 128; Y++) for (let X = 0; X < 64; X++) {
    const dx = 64 - X, dy = Y - 64, d = Math.hypot(dx, dy) / 64; if (d > .97) continue; // (a half disk: the two leaves make the round gate)
    let c = (Math.floor(Y / 16) + Math.floor(X / 16)) % 2 ? '#4a3a3a' : '#3e3032';
    if ((X + Y) % 7 === 0) c = '#54444a';
    if (d > .9) c = d > .94 ? '#1a1012' : '#7a6a5a';
    else if (Y % 32 < 3) c = Y % 32 < 1 ? '#a89888' : '#6a5a52';
    if (X >= 62) c = X === 63 ? '#ffb04a' : '#ff4a1a';
    else if (X === 61) c = '#1a0c0c';
    P(X, Y, c);
  }
  for (let Y = 6; Y < 128; Y += 32) for (let X = 8; X < 60; X += 10) { const d = Math.hypot(64 - X, Y + 4 - 64) / 64; if (d < .86) { P(X, Y + 4, '#d8c8b0'); P(X + 1, Y + 5, '#4a3a32'); } }
  // a skull boss on each leaf
  const sk = ['..WWWW..', '.WWWWWW.', 'WWWWWWWW', 'WKKWWKKW', 'WKKWWKKW', 'WWWWWWWW', '.WWKKWW.', '..WWWW..', '..W.W.W.'];
  for (let j = 0; j < sk.length; j++) for (let i = 0; i < 8; i++) { const ch = sk[j][i]; if (ch === 'W') P(40 + i, 58 + j, '#c8b8a0'); else if (ch === 'K') P(40 + i, 58 + j, '#ff3a1a'); }
});
// the gate's rim (drawn over everything, a Greek key band and the molten seams)
const T_RIM = () => tex('tartrim', 128, (q) => {
  q.ring(64, 64, 63, '#1a0808', 2); q.ring(64, 64, 61, '#8a2a14', 1); q.ring(64, 64, 55, '#8a2a14', 1);
  for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2, a2 = a + .09; for (let r = 56; r <= 60; r++) q.p(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, '#ff6a2a'); q.p(64 + Math.cos(a2) * 60, 64 + Math.sin(a2) * 60, '#ff6a2a'); q.p(64 + Math.cos(a2) * 56, 64 + Math.sin(a2) * 56, '#ff6a2a'); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .2; q.line(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54, 64 + Math.cos(a + .05) * 42, 64 + Math.sin(a + .05) * 42, '#ffb04a'); }
});

// ------------------------------------------------------------------------------------------------ the pack
const PACK = {
  // ---- Meteor Anvil: a fiery anvil-sigil marks the circle; a seamed rock streaks down diagonally with smoke, its shadow
  //      swelling on the mark; impact: a crater of layered orange cracks, a ring, rock chunks and embers
  skill_019: {
    run(c) {
      const p = c.p, e = c.e, IMP = e.hits[0].at, R = e.radius;
      play('sfx_019_mark', .9);
      runStd(c, {
        telegraph(c, P, life) {
          c.kit.telegraph(P, { r: R, life, color: '#ff6a2a' });
          flat(c, T_ANVIL(), P, { r: R * .62, rot: c.origin.f, lift: .07 }, IMP + .1, (en, k) => { en.obj.material.opacity = .45 + .45 * Math.abs(Math.sin(en.t * 9)); en.obj.rotation.z += .004; });
          // the meteor: from high up behind-left of the mark, diagonally onto it
          const from = ptAt(P, c.origin.f + PI * .8, 6, 9), T0 = .12;
          const rock = voxel(METEOR, METEOR_PAL, { px: .17, depth: 4, outline: '#140a06' });
          const ent = c.kit.add(rock, IMP + .02, (en, k, dt, cam) => {
            const q = Math.max(0, (en.t - T0) / (IMP - T0)), qq = q ** 1.4;
            rock.visible = en.t >= T0; rock.position.set(from.x + (P.x - from.x) * qq, from.y + (P.y + .6 - from.y) * qq, from.z + (P.z - from.z) * qq);
            rock.rotation.x += dt * 7; rock.rotation.z += dt * 4; rock.scale.setScalar(.8 + q * .6);
          });
          c.kit.trail(() => (ent.dead || ent.t < T0 ? null : ent.obj.position), { color: '#5a5048', size: .42, life: .7, dur: IMP + .05, every: .02, jitter: .25, rise: .6 });
          c.kit.trail(() => (ent.dead || ent.t < T0 ? null : ent.obj.position), { color: '#ff8a3a', size: .3, life: .25, dur: IMP + .05, every: .015, jitter: .15 });
          // its shadow swells on the mark as it comes
          flat(c, tex('shadowdisk', 32, (q) => { q.disk(16, 16, 14, '#000000'); }), P, { r: .3, lift: .08, opacity: 0 }, IMP + .02, (en) => { const q = Math.max(0, (en.t - T0) / (IMP - T0)); en.obj.scale.set(.6 + q * 3, .6 + q * 3, 1); en.obj.material.opacity = .15 + q * .45; });
          c.at(T0, null, () => play('sfx_019_fall', 1));
        },
        impact(c, h, P) {
          const g = c.g;
          c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#ffb050', r: 3.4, life: .25 });
          c.kit.wall(P, { color: '#ff8a3a', r0: .5, r1: R * 1.05, h: .8, layers: 3, life: .45 });
          c.kit.shock(P, { color: '#ffd24a', r0: .3, r1: R, life: .4 });
          flat(c, T_CRATER(), P, { r: R * .85, rot: Math.random() * 6, lift: .06 }, 2.8, (en, k) => { en.obj.material.opacity = k < .7 ? 1 : (1 - k) / .3; });
          c.kit.groundMark(P, { kind: 'scorch', r: R * .55, color: '#ff8a3a', life: 2.4, lift: .055 });
          c.kit.debris(P, { n: 7, slab: true, colors: ['#5a3a28', '#7a5038', '#ff7a1a'], size: .32, speed: 5, up: 7, life: 1.3, r0: .5 });
          c.kit.debris(P, { n: 8, colors: ['#ffc23a', '#ff6a1a', '#3a2416'], size: .12, speed: 6, up: 5, life: .8 });
          for (let i = 0; i < 3; i++) c.at(c.t + .1 + i * .15, null, () => spark(c, { x: P.x + (Math.random() - .5) * R, y: P.y + .2, z: P.z + (Math.random() - .5) * R }, 4, { colors: ['#ffc23a', '#ff6a1a'], speed: 1.2, gravity: -2, life: .6, size: .09 }));
          play('sfx_019_impact', 1.3); g.shake?.(.35); g.hitstop?.(.05);
        },
      });
    },
    icon(d) {
      d.ring(12, 17, 8, '#ff8a3a', 0, PI * 2); d.rect(7, 15, 10, 4, '#c8401a'); d.rect(4, 16, 4, 2, '#c8401a'); d.rect(9, 19, 6, 2, '#7a2a10');
      d.line(14, 13, 21, 2, '#5a5048', 3); d.line(15, 12, 20, 4, '#ff8a3a'); d.disk(13, 13, 3.4, '#5a3a28'); d.disk(13, 13, 2, '#ff7a1a'); d.p(12, 12, '#fff2b0');
    },
    sfx: {
      sfx_019_mark: { rv: .25, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 220], [.5, 330]], a: .05, d: .4, v: .08 }); A.nz(t, { type: 'lowpass', f: 900, a: .1, d: .4, v: .25 }); } },
      sfx_019_fall: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.65, 500]], a: .1, d: .55, v: .5 }); A.tone(t, { w: 'sawtooth', fc: [[0, 900], [.65, 160]], a: .1, d: .5, v: .05, filt: ['lowpass', 1200, 1] }); A.crk(t, .6, 40, .15, 2500); } },
      sfx_019_impact: { rv: .5, duck: [.3, 1.2], f(A, t) { A.tone(t, { fc: [[0, 110], [.6, 30]], a: .002, d: .7, v: .9 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [.6, 150]], a: .002, d: .7, v: 1.2 }); A.wobble(r.g2, t, .6, .06, .08); A.crk(t, .6, [120, 10], .35, 2000, 'bandpass', 1); A.nz(t + .05, { type: 'lowpass', fc: [[0, 1800], [.5, 400]], a: .05, d: .5, v: .3 }); } },
    },
  },

  // ---- Sandglass Javelin: a gold glass spear spins through a ticking clock-ring down the line; a sand streak stays on the
  //      ground; each foe it pierces is left with two lagging gold afterimages (the slow) and falling sand
  skill_020: {
    run(c) {
      const p = c.p, e = c.e, HIT = e.hits[0].at, L = e.range, T0 = .14, SPD = 26;
      play('sfx_020_tick', .9);
      runStd(c, {
        windup(c) {
          const f = c.origin.f, A = at(p, f, .5, 1.3);
          spr(c, T_CLOCK(), A, .9, T0 + .05, (en, k) => { en.obj.material.rotation = -k * 3; en.obj.scale.setScalar(.4 + k * .8); });
          // the javelin and its clock ring travel the line
          const jav = lay(c, JAVELIN, JAVELIN_PAL, A, { px: .15, depth: 2, outline: '#3a2808', yaw: f }, .9, (en, k) => {
            const s = Math.max(0, en.t - T0) * SPD; en.obj.position.set(c.origin.x + Math.sin(f) * (.5 + s), c.origin.y + 1.15, c.origin.z + Math.cos(f) * (.5 + s));
            en.obj.visible = en.t >= T0 && s < L; en.obj.userData.inner.rotation.x += .5; // (spins round its own axis)
          });
          spr(c, T_CLOCK(), A, 1.7, .9, (en) => { const P = jav.obj.position; en.obj.position.copy(P); en.obj.visible = jav.obj.visible; en.obj.material.rotation = en.t * 9; });
          c.kit.trail(() => (jav.dead || !jav.obj.visible ? null : jav.obj.position), { color: '#ffcf4a', size: .1, life: .3, dur: .9, every: .015, jitter: .05 });
          c.at(T0, null, () => play('sfx_020_throw', 1));
          c.at(T0 + .06, null, () => { const mid = { x: c.origin.x + Math.sin(f) * L / 2, y: c.origin.y, z: c.origin.z + Math.cos(f) * L / 2 }; flat(c, T_STREAK(), mid, { w: L, h: 1.2, rot: f - PI / 2, lift: .06 }, 1.4, (en, k) => { en.obj.scale.x = L * Math.min(1, en.t / .3); en.obj.material.opacity = k < .6 ? .9 : .9 * (1 - k) / .4; }); });
        },
        impact(c, h, P, foes) {
          for (const f of foes) {
            const back = Math.atan2(f.pos.x - c.origin.x, f.pos.z - c.origin.z);
            c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ffe9a0', r: 1.2, life: .18 });
            // two lagging echoes behind the foe: the slow made visible
            for (let i = 0; i < 2; i++) { const im = c.kit.afterimage(f.rig, { color: i ? '#ffcf4a' : '#fff2c8', op: .5 - i * .15, life: 1.1 }); if (im) { im.obj.position.x -= Math.sin(back) * (.45 + i * .45); im.obj.position.z -= Math.cos(back) * (.45 + i * .45); im.launched = true; } }
            flat(c, T_CLOCK(), f.pos, { r: (f.radius || .5) + .7, lift: .07 }, 1.3, (en, k) => { if (f.dead) return false; en.obj.position.x = f.pos.x; en.obj.position.z = f.pos.z; en.obj.rotation.z = -en.t * 1.5; en.obj.material.opacity = k > .7 ? (1 - k) / .3 : 1; }).launched = true;
            spr(c, T_CLOCK(), { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.6) + .6, z: f.pos.z }, .7, 1.2, (en, k) => { if (f.dead) return false; en.obj.position.set(f.pos.x, f.pos.y + (f.T?.height || 1.6) + .6, f.pos.z); en.obj.material.rotation = -en.t * 2; en.obj.material.opacity = k > .7 ? (1 - k) / .3 : 1; }).launched = true;
            for (let i = 0; i < 3; i++) c.at(c.t + i * .2, null, () => spark(c, { x: f.pos.x, y: f.pos.y + 1.6, z: f.pos.z }, 3, { colors: ['#ffcf4a', '#c8a050'], speed: .3, gravity: 5, life: .5, size: .06 }));
          }
          if (foes.length) play('sfx_020_hit', 1.1);
        },
      });
    },
    icon(d) {
      d.ring(12, 12, 9, '#a87818', 0, PI * 2); d.ring(12, 12, 8, '#ffcf4a', 0, PI * 2); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; d.p(12 + Math.cos(a) * 6.5, 12 + Math.sin(a) * 6.5, '#ffe9a0'); }
      d.line(2, 22, 21, 3, '#ffe9a0', 2); d.line(3, 21, 20, 4, '#ffffff'); d.poly([[18, 2], [23, 1], [22, 6]], '#ffcf4a');
      d.poly([[9, 8], [15, 8], [12, 12]], '#c8a050'); d.poly([[12, 12], [9, 16], [15, 16]], '#c8a050');
    },
    sfx: {
      sfx_020_tick: { rv: .2, f(A, t) { for (let i = 0; i < 3; i++) A.tone(t + i * .05, { f: 2400 - i * 200, a: .001, d: .03, v: .06 }); A.crk(t, .12, 60, .1, 4000); } },
      sfx_020_throw: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1800], [.2, 4200]], a: .01, d: .18, v: .35 }); A.tone(t, { f: 1760, a: .002, d: .3, v: .05, vib: [12, 25, .02] }); } },
      sfx_020_hit: { rv: .35, f(A, t) { A.metal(t, 1975, [1, 2.4, 3.9], [.4, .2, .1], [.6, .4, .2], .06); A.tone(t, { fc: [[0, 880], [.6, 440]], a: .002, d: .6, v: .05 }); A.crinkle(t + .05, .4, .2, 5000, 2); } },
    },
  },

  // ---- Dragon Tail Sweep: a segmented spectral dragon tail whips round her in an S-curve, shedding ember scales; a scaled
  //      crescent scorches the swept ground; foes are knocked sideways with a red flash
  skill_021: {
    run(c) {
      const p = c.p, e = c.e, HIT = e.hits[0].at, f0 = c.origin.f, ARC = e.arc, R = e.range;
      play('sfx_021_whip', 1);
      runStd(c, {
        windup(c) {
          // the tail: 9 plates and a spade tip on an arc from her right to her left; an S-wave runs along it as it sweeps
          const N = 10, segs = [];
          for (let i = 0; i < N; i++) {
            const tip = i === N - 1, s = lay(c, tip ? SPADE : SCALE, SCALE_PAL, p.pos, { px: tip ? .1 : .09 - i * .002, depth: 2, outline: '#2a0606', opacity: .92 }, .62);
            segs.push(s);
          }
          const sweep = c.kit.add(null, .62, (en) => {
            const t = en.t, q = Math.min(1, Math.max(0, (t - .08) / (HIT + .08 - .08))), ease = 1 - (1 - q) ** 2, head = f0 + ARC / 2 - ARC * ease;
            segs.forEach((s, i) => {
              const lag = i * .09, a = head + lag * (1 - ease * .5) * 1.8, r = .9 + i * (R - .7) / N, wave = Math.sin(i * .95 - t * 16) * .65 * (.4 + i / N * .6);
              const P = { x: p.pos.x + Math.sin(a) * (r + wave), y: p.pos.y + .75 + Math.sin(i * .7 + t * 12) * .12, z: p.pos.z + Math.cos(a) * (r + wave) };
              s.obj.position.set(P.x, P.y, P.z); s.obj.rotation.y = (a - PI / 2) - PI / 2; // (each plate's chevron points along the sweep: heading a - 90deg)
              s.obj.visible = t > .06; const fade = t < HIT + .12 ? 1 : Math.max(0, 1 - (t - HIT - .12) / .2); setOpacity(s.obj.userData.inner, .92 * fade);
              if (Math.random() < .08 && fade > .5) c.kit.debris(P, { n: 1, colors: ['#ff6a2a', '#ffc23a'], size: .1, speed: 1.5, up: 2, life: .5, gravity: 8 });
            });
          });
          sweep.t = 0;
        },
        impact(c, h, P, foes) {
          flat(c, T_SWEEP(), p.pos, { r: R + .2, rot: f0 - PI * .875, lift: .06 }, 1.1, (en, k) => { en.obj.material.opacity = k < .5 ? .85 : .85 * (1 - k) / .5; });
          for (let j = 0; j < 7; j++) { const a = f0 - ARC / 2 + ARC * j / 6; c.kit.debris(ptAt(p.pos, a, R * .8, .8), { n: 2, colors: ['#ff6a2a', '#ffc23a', '#a8241a'], size: .13, speed: 2.2, up: 2.5, life: .7, a0: a - .5, spread: 1 }); }
          for (const f of foes) { c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ff4a2a', r: 1.3, life: .18 }); c.kit.debris({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { n: 3, colors: ['#ff6a2a', '#ffc23a', '#a8241a'], size: .12, speed: 3, up: 3, life: .6 }); }
          if (foes.length) { play('sfx_021_hit', 1.1); c.g.shake?.(.15); c.g.hitstop?.(.04); }
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 7; i++) { const a = PI * .9 + i * .32, r = 5 + i * 1.3; d.disk(12 + Math.cos(a) * r, 13 + Math.sin(a) * r * .9, 2.3 - i * .15, i % 2 ? '#c8401a' : '#ff6a2a'); }
      d.poly([[17, 4], [23, 3], [21, 9]], '#ffc23a'); d.poly([[18, 5], [22, 4], [20, 8]], '#ff6a2a');
      for (const [x, y] of [[5, 20], [9, 22], [3, 15]]) d.p(x, y, '#ffc23a');
    },
    sfx: {
      sfx_021_whip: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 400], [.28, 2400]], a: .1, d: .2, v: .55 }); A.tone(t, { w: 'sawtooth', fc: [[0, 70], [.3, 55]], a: .05, d: .3, v: .07, filt: ['lowpass', 300, 1] }); } },
      sfx_021_hit: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 160], [.15, 60]], a: .002, d: .18, v: .6 }); A.nz(t, { type: 'lowpass', f: 1400, d: .14, v: .6 }); A.crk(t, .3, 60, .2, 2500); } },
    },
  },

  // ---- Mirror Double: silver shards fly in and lock into a glassy copy of her a step ahead, over a mirror rhombus; it
  //      cracks when struck and fractures into silver squares when broken or spent. Monsters near it go for it; bosses don't
  skill_022: {
    run(c) {
      const p = c.p, e = c.e, LIFE = e.buff.decoy, f = c.origin.f, P = at(p, f, 1.8, 0), FORM = .36;
      P.y = c.kit.raw.ground(P.x, P.z, p.pos.y);
      play('sfx_022_gather', 1);
      flat(c, T_MIRROR(), P, { r: 1.8, lift: .06 }, LIFE + FORM + .3, (en, k) => { en.obj.material.opacity = (en.t < .3 ? en.t / .3 : 1) * (k > .9 ? (1 - k) * 10 : 1); en.obj.rotation.z += .006; }).launched = true;
      // shards fly in from round the spot and lock
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * PI * 2, r = 2.4 + (i % 3) * .6, h0 = .3 + (i % 4) * .5, S = { x: P.x + Math.sin(a) * r, y: P.y + h0, z: P.z + Math.cos(a) * r }, E = { x: P.x + Math.sin(a) * .25, y: P.y + .4 + (i % 6) * .25, z: P.z + Math.cos(a) * .25 };
        const sh = new THREE.Mesh(BOX, glowMat(i % 3 ? '#e8f4ff' : '#9ab8d8', .95, false)); sh.scale.set(.3, .3, .05);
        c.kit.add(sh, FORM + .05, (en) => { const q = Math.min(1, en.t / FORM), qq = q * q; sh.position.set(S.x + (E.x - S.x) * qq, S.y + (E.y - S.y) * qq, S.z + (E.z - S.z) * qq); sh.rotation.set(en.t * 9 + i, en.t * 7, 0); sh.material.opacity = q > .9 ? (1 - q) * 10 : .95; });
      }
      c.at(FORM, null, () => {
        // the glass copy: her pose of this moment (a beat late), silver-blue and see-through, pale glints over it
        const im = c.kit.afterimage(p.rig, { color: '#cfe4ff', op: .6, life: LIFE });
        let dec = null;
        if (im) {
          im.launched = true; im.obj.position.set(P.x, P.y, P.z); im.obj.rotation.y = p.facing;
          const mats = []; im.obj.traverse((o) => { if (o.material && !mats.includes(o.material)) mats.push(o.material); });
          im.upd = (en) => { const op = (en.t < .2 ? en.t / .2 : 1) * (.62 + .12 * Math.sin(en.t * 6)) * (dec?.blows ? .7 : 1); for (const m of mats) m.opacity = op; if (Math.random() < .08) spark(c, { x: P.x + (Math.random() - .5) * .6, y: P.y + .4 + Math.random() * 1.4, z: P.z + (Math.random() - .5) * .6 }, 1, { colors: ['#ffffff', '#cfe4ff'], speed: .1, gravity: 0, life: .3, size: .06 }); };
        }
        c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#e8f4ff', r: 1.6, life: .2 });
        play('sfx_022_lock', 1);
        dec = makeDecoy(c, P, LIFE, {
          facing: f, blows: 2,
          onBlow(d) { c.kit.raw.flash({ x: d.pos.x, y: d.pos.y + 1.1, z: d.pos.z }, { color: '#ffffff', r: 1, life: .14 }); c.kit.raw.debris({ x: d.pos.x, y: d.pos.y + 1, z: d.pos.z }, { n: 4, colors: ['#ffffff', '#cfe4ff'], size: .1, speed: 2, up: 2, life: .5 }); play('sfx_022_crack', 1); },
          onEnd(d) {
            // it fractures into silver squares (struck through, or spent)
            const Q = { x: d.pos.x, y: d.pos.y + .9, z: d.pos.z };
            c.kit.raw.debris(Q, { n: 12, colors: ['#ffffff', '#cfe4ff', '#8aa8c8'], size: .15, speed: 3.2, up: 4, life: .9 });
            c.kit.raw.flash(Q, { color: '#e8f4ff', r: 1.6, life: .2 }); play('sfx_022_break', 1.1);
            if (im && !im.dead) c.kit.raw.kill(im);
          },
        });
      });
      runStd(c, { buffAt: .1, tail: LIFE + FORM + .2 });
    },
    icon(d) {
      d.poly([[12, 1], [22, 12], [12, 23], [2, 12]], '#3a4a6a'); d.poly([[12, 3], [20, 12], [12, 21], [4, 12]], '#8aa8c8');
      d.disk(9, 7, 2, '#5a3a2a'); d.poly([[6, 19], [7, 11], [11, 11], [12, 19]], '#5a3a2a');
      d.disk(15, 7, 2, '#e8f4ff'); d.poly([[12, 19], [13, 11], [17, 11], [18, 19]], '#e8f4ff'); d.line(12, 3, 12, 21, '#ffffff');
      for (const [x, y] of [[20, 4], [21, 19], [3, 20]]) d.rect(x, y, 2, 2, '#cfe4ff');
    },
    sfx: {
      sfx_022_gather: { rv: .5, f(A, t) { for (let i = 0; i < 6; i++) A.tone(t + i * .05, { f: 1800 + i * 260, a: .002, d: .15, v: .04 }); A.crinkle(t, .35, .12, 6000, 2); } },
      sfx_022_lock: { rv: .6, f(A, t) { A.metal(t, 1568, [1, 2.76, 5.4], [.5, .3, .15], [.9, .6, .3], .06); A.tone(t, { f: 784, a: .01, d: .6, v: .04 }); } },
      sfx_022_crack: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', f: 4000, d: .06, v: .4 }); A.crk(t, .1, 200, .2, 5000); } },
      sfx_022_break: { rv: .45, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 7000], [.3, 2500]], d: .3, v: .5 }); A.crinkle(t, .4, .3, 5500, 1.5); for (let i = 0; i < 5; i++) A.tone(t + i * .03, { f: 2600 + Math.random() * 1600, a: .001, d: .12, v: .04 }); } },
    },
  },

  // ---- Windstrider Leap: a gust ring at take-off; two wind crescents trail her feet and feathers flutter off behind; the
  //      landing unfurls an elegant spiral of pale wind on the ground with a soft ring (steer her in mid-air as she walks)
  skill_023: {
    run(c) {
      const p = c.p, e = c.e;
      play('sfx_023_up', 1);
      runStd(c, {
        dashStart(c) {
          c.kit.shock(p.pos, { color: '#d8f4ff', r0: .3, r1: 1.8, life: .35 });
          c.kit.debris(p.pos, { n: 5, colors: ['#c8b898', '#a89878'], size: .1, speed: 2.5, up: 2, life: .5 });
          if (c.point) flat(c, T_SPIRAL(), c.point, { r: 1.1, lift: .06, opacity: .5 }, .75, (en, k) => { en.obj.rotation.z += .08; en.obj.material.opacity = .25 + .3 * Math.abs(Math.sin(en.t * 8)); });
          for (let s = 0; s < 2; s++) spr(c, T_CRESC(), p.pos, 1.5, .75, (en, k) => {
            const bone = s ? p.rig?.legL : p.rig?.legR; if (bone) bone.getWorldPosition(_v); else _v.set(p.pos.x, p.pos.y + (p.lift || 0), p.pos.z);
            en.obj.position.set(_v.x - Math.sin(p.facing) * .3, _v.y - .1, _v.z - Math.cos(p.facing) * .3); en.obj.material.rotation = (s ? .4 : -.4) + Math.sin(en.t * 14) * .2; en.obj.material.opacity = k < .8 ? .9 : (1 - k) * 4.5;
          });
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .3 + (p.lift || 0), z: p.pos.z }), { color: '#e8f8ff', size: .12, life: .4, dur: .7, every: .03, jitter: .3, rise: .2 });
        },
        dashStep(c, pos) {
          if (Math.random() < .45) c.kit.debris({ x: pos.x, y: pos.y + .6 + (p.lift || 0), z: pos.z }, { n: 1, colors: ['#ffffff', '#e8f4ff'], size: .13, speed: .6, up: .8, life: 1, gravity: 1.2 });
          if (!c._wl || Math.hypot(pos.x - c._wl.x, pos.z - c._wl.z) > .7) { c._wl = { x: pos.x, z: pos.z }; flat(c, T_CRESC(), { x: pos.x, y: pos.y, z: pos.z }, { r: .8, rot: p.facing + PI, lift: .06 }, .6, (en, k) => { en.obj.material.opacity = .8 * (1 - k); }); }
        },
        land(c, P) {
          flat(c, T_SPIRAL(), P, { r: e.radius + .4, rot: p.facing, lift: .06 }, 1.1, (en, k) => { en.obj.rotation.z -= .05; en.obj.scale.setScalar((e.radius + .4) * 2 * (.4 + .6 * Math.min(1, en.t / .35))); en.obj.material.opacity = k < .5 ? .95 : .95 * (1 - k) / .5; });
          c.kit.shock(P, { color: '#e8f8ff', r0: .4, r1: e.radius, life: .4 });
          c.kit.runes(P, { n: 6, r: 1.2, color: '#d8f4ff', life: .6, rise: 1.4, size: .32, spin: 2 });
          c.kit.debris(P, { n: 6, colors: ['#ffffff', '#e8f4ff'], size: .09, speed: 2.2, up: 3, life: 1, gravity: 2 });
          play('sfx_023_land', 1.1); c.g.shake?.(.12);
        },
        impact(c, h, P, foes) { for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#e8f8ff', r: 1, life: .16 }); },
        buff(c) { c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .15, z: p.pos.z }), { color: '#d8f4ff', size: .08, life: .3, dur: e.buff.dur, every: .06, jitter: .3 }).launched = true; },
      });
    },
    icon(d) {
      d.ring(12, 20, 9, '#d8f4ff', PI, PI * 1.85, 2); d.disk(19, 13, 2.2, '#e8f8ff');
      d.ring(6, 9, 3, '#ffffff', PI * .8, PI * 1.9); d.ring(9, 15, 3, '#bfe8ff', PI * .8, PI * 1.9);
      for (let i = 0; i < 3; i++) { const a = i * 2.1; d.ring(16, 21, 2 + i * 1.6, '#9ad0e8', a, a + 2); }
      d.line(3, 3, 6, 5, '#ffffff'); d.line(4, 4, 4, 7, '#e8f4ff');
    },
    sfx: {
      sfx_023_up: { rv: .25, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 400], [.3, 2200]], a: .04, d: .35, v: .55 }); A.tone(t, { f: 660, a: .1, d: .4, v: .03, vib: [6, 20, .1] }); } },
      sfx_023_land: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 1800], [.6, 300]], a: .005, d: .6, v: .6 }); A.tone(t, { fc: [[0, 140], [.2, 70]], d: .2, v: .35 }); A.tone(t + .05, { f: 1318, a: .01, d: .5, v: .03 }); } },
    },
  },

  // ---- Black-Ichor Needles: six black needles with green tips fan out in a deliberate spread and converge on the foe in a
  //      rattle of thips; every third lands a stack: a toxic vein pattern pulses on the ground under a poisoned foe
  skill_024: {
    run(c) {
      const p = c.p, needles = [];
      play('sfx_024_draw', .9);
      flat(c, T_FAN(), at(p, p.facing, 2, 0), { r: 2.1, rot: p.facing - PI / 2, lift: .06 }, .9, (en, k) => { en.obj.material.opacity = .95 * (k < .5 ? 1 : (1 - k) * 2); });
      runStd(c, {
        launch(c, from, dir, i) {
          // the fan: each needle leaves wider than its line and curves in on the foe (fly steers it): the foe on her aim line
          if (i === 0 && !c.markTgt) { let best = null, bs = 1e9; const a0 = Math.atan2(dir.x, dir.z);
            for (const f of c.g.enemies || []) { if (!alive(f)) continue; const dx = f.pos.x - from.x, dz = f.pos.z - from.z, d = Math.hypot(dx, dz), da = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - a0), Math.cos(Math.atan2(dx, dz) - a0))); if (d > (c.e.range || 12) + 1 || da > .6) continue; const sc = d * (1 + da * 3); if (sc < bs) { bs = sc; best = f; } }
            c._sk2Tgt = best; }
          const a = Math.atan2(dir.x, dir.z) + (i - 2.5) * .19; dir.x = Math.sin(a); dir.z = Math.cos(a);
          const ent = lay(c, NEEDLE, NEEDLE_PAL, from, { px: .11, depth: 1, outline: '#020402', yaw: a }, 1.2, (en) => { en.obj.rotation.y = Math.atan2(dir.x, dir.z) - PI / 2; });
          needles[i] = ent;
          c.kit.trail(() => (ent.dead ? null : ent.obj.position), { color: '#3f8a2a', size: .07, life: .18, dur: 1, every: .012, jitter: .02 });
          play('sfx_024_thip', .8);
          return { obj: null, kill: () => ent.kill() }; // (the runner moves entry.obj: ours is moved in fly)
        },
        fly(c, pos, dir, i) {
          const t = c.markTgt || c._sk2Tgt;
          if (t && alive(t)) { const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z, L = Math.hypot(dx, dz) || 1, k = .35, x = dir.x + (dx / L - dir.x) * k, z = dir.z + (dz / L - dir.z) * k, n = Math.hypot(x, z) || 1; dir.x = x / n; dir.z = z / n; }
          const en = needles[i]; if (en && !en.dead) en.obj.position.set(pos.x, pos.y, pos.z);
        },
        contact(c, P) {
          c.kit.flash({ x: P.x, y: P.y, z: P.z }, { color: '#8fe05a', r: .7, life: .12 });
          c.kit.debris(P, { n: 2, colors: ['#141a12', '#5ad040'], size: .07, speed: 2, up: 2, life: .4 });
        },
        impact(c, h, P, foes) {
          for (const f of foes) {
            if (!c.core.statusOn(f, 'poison').some((s) => s.id === c.id) || (f._sk2Veins && !f._sk2Veins.dead)) continue;
            // toxic veins pulse on the ground under a poisoned foe while the poison lasts (its body stays readable)
            f._sk2Veins = flat(c, T_VEINS(), f.pos, { r: (f.radius || .5) * 2.6, lift: .07 }, 6, (en) => {
              if (f.dead || !c.core.statusOn(f, 'poison').some((s) => s.id === c.id)) { en.obj.material.opacity *= .85; return en.obj.material.opacity > .03; }
              en.obj.position.x = f.pos.x; en.obj.position.z = f.pos.z; en.obj.material.opacity = .45 + .35 * Math.abs(Math.sin(en.t * 3.2)); en.obj.rotation.z += .004;
            });
            f._sk2Veins.launched = true;
            play('sfx_024_stack', .9);
          }
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 6; i++) { const a = -PI * .38 + i * .14, x1 = 3 + Math.cos(a) * 19, y1 = 21 + Math.sin(a) * 19; d.line(3, 21, x1, y1, '#141a12'); d.p(x1, y1, '#8fe05a'); d.p(x1 - Math.cos(a), y1 - Math.sin(a), '#5ad040'); }
      d.disk(17, 9, 3.2, '#3f8a2a'); d.disk(17, 9, 1.6, '#8fe05a'); d.p(5, 19, '#5ad040');
    },
    sfx: {
      sfx_024_draw: { rv: .15, f(A, t) { A.nz(t, { type: 'highpass', f: 3500, a: .02, d: .12, v: .2, am: [30, .5] }); } },
      sfx_024_thip: { gap: .03, rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 5000], [.05, 2500]], d: .05, v: .3 }); A.tone(t, { fc: [[0, 1400], [.05, 900]], d: .04, v: .04 }); } },
      sfx_024_stack: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', f: 1200, q: 3, a: .01, d: .2, v: .25, am: [14, .6] }); A.tone(t, { w: 'square', fc: [[0, 260], [.15, 180]], d: .15, v: .04, filt: ['lowpass', 900, 2] }); } },
    },
  },

  // ---- Obsidian Maw: a circular crack bursts open on the ground; eight black obsidian plates snap up like teeth round a
  //      lava-red depth and bite shut; the shards sink back into the floor; rooted foes stand in obsidian splinters
  skill_076: {
    run(c) {
      const e = c.e, HIT = e.hits[0].at, R = e.radius;
      c.point = c.aimPoint(e.range); // (the runner fixes the same point; the wind-up needs it first)
      play('sfx_076_crack', 1);
      runStd(c, {
        windup(c) {
          const P = c.point; if (!P) return;
          c.kit.groundMark(P, { kind: 'crack', r: R * 1.05, color: '#ff3a1a', life: 1.6, grow: .15 });
          flat(c, T_MAW(), P, { r: R * .9, lift: .065 }, 1.5, (en, k) => { const q = Math.min(1, en.t / HIT); en.obj.scale.setScalar(R * 1.8 * (.15 + .85 * q)); en.obj.material.opacity = k < .6 ? 1 : (1 - k) / .4; en.obj.rotation.z += .01; });
          // the teeth: they rise tilted outward (the maw opening), then bite inward at the hit
          for (let i = 0; i < 8; i++) {
            const a = i / 8 * PI * 2;
            lay(c, TOOTH, TOOTH_PAL, ptAt(P, a, R * .95), { px: .16, depth: 2, outline: '#000000', yaw: a + PI }, 1.4, (en) => {
              const t = en.t; let lift, tilt, inset;
              if (t < HIT - .12) { const q = t / (HIT - .12); lift = -.7 + q * .85; tilt = 1.15 * q; inset = 0; }
              else if (t < HIT + .03) { const q = (t - HIT + .12) / .15; lift = .15; tilt = 1.15 - 1.35 * q * q; inset = q * .45; }
              else { const q = Math.min(1, (t - HIT - .03) / .8); lift = .15 - q * 1.3; tilt = -.2; inset = .45; }
              const B = ptAt(P, a, R * .95 - inset); en.obj.position.set(B.x, c.kit.raw.ground(B.x, B.z, P.y) + lift, B.z);
              en.obj.userData.inner.position.x = .88; en.obj.rotation.set(0, a + PI - PI / 2, 0); en.obj.rotateZ(tilt); // (hinged at its outer end: the tip lifts, then bites down inward)
            });
          }
        },
        impact(c, h, P, foes) {
          c.kit.flash({ x: P.x, y: P.y + .5, z: P.z }, { color: '#ff3a1a', r: 2.4, life: .2 });
          c.kit.shock(P, { color: '#ff4a1a', r0: R, r1: .4, life: .3 }); // (inward: the bite)
          c.kit.debris(P, { n: 8, colors: ['#22161e', '#0a0608', '#ff3a1a'], size: .18, speed: 2.5, up: 4, life: 1, r0: R * .6 });
          for (const f of foes) for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4, Q = ptAt(f.pos, a, (f.radius || .5) + .1); lay(c, TOOTH, TOOTH_PAL, { x: Q.x, y: f.pos.y + .1, z: Q.z }, { px: .07, depth: 1, outline: '#000', yaw: a + PI }, .9, (en, k) => { en.obj.position.y = f.pos.y + .1 - k * k * .6; }); }
          play('sfx_076_snap', 1.2); c.g.shake?.(.2); c.g.hitstop?.(.04);
        },
      });
    },
    icon(d) {
      d.disk(12, 12, 10, '#120808'); d.disk(12, 12, 7, '#c8201a'); d.disk(12, 12, 4, '#ff6a1a'); d.disk(12, 12, 1.8, '#ffcf5a');
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; d.poly([[12 + Math.cos(a - .25) * 10, 12 + Math.sin(a - .25) * 10], [12 + Math.cos(a + .25) * 10, 12 + Math.sin(a + .25) * 10], [12 + Math.cos(a) * 4.5, 12 + Math.sin(a) * 4.5]], '#2a1e28'); }
    },
    sfx: {
      sfx_076_crack: { rv: .3, f(A, t) { A.crk(t, .4, [30, 150], .3, 1400, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 900]], a: .1, d: .3, v: .5 }); } },
      sfx_076_snap: { rv: .35, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, f: 1800, d: .05, v: .7 }); A.tone(t, { fc: [[0, 220], [.12, 60]], d: .15, v: .6 }); A.metal(t, 520, [1, 2.3, 3.7], [.5, .3, .15], [.15, .1, .05], .08); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 600, d: .3, v: .5 }); } },
    },
  },

  // ---- GATE OF TARTARUS (ultimate II): a vast round gate of iron leaves, chains and molten seams fades up on the floor;
  //      it bursts open (1.0 s) on a red-black pit where hounds' eyes burn; four timed waves of chains whip out and drag
  //      inward; the leaves slam shut (3.0 s) and hurl obsidian slabs, embers raining after
  skill_088: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, f0 = c.origin.f;
      const OPEN = e.hits[0].at, CH = e.hits[1], SLAM = e.hits[2].at;
      p.inv = Math.max(p.inv || 0, OPEN + .1);
      play('sfx_088_rise', 1.1);
      c.kit.telegraph(C0, { r: R, life: OPEN, color: '#c8201a' });
      const life = SLAM + 1.6, gy = c.kit.raw.ground(C0.x, C0.z, C0.y);
      // the pit (under), the two door leaves (over it, opening on their hinges at the rim), the rim (on top)
      flat(c, T_PIT(), C0, { r: R, y: gy, lift: .05, opacity: 0, order: 4 }, life, (en, k) => { const t = en.t; en.obj.material.opacity = t < OPEN ? 0 : t < SLAM ? .88 : Math.max(0, 1 - (t - SLAM) / .3); en.obj.rotation.z += .003; });
      const leaf = (side) => {
        const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: T_DOOR(), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
        m.material.userData.own = true; m.scale.set(R, R * 2, 1); m.position.x = side * -R / 2; if (side > 0) m.rotation.y = PI; // (the right leaf: the left one mirrored)
        const hinge = new THREE.Group(); hinge.add(m); const pivot = new THREE.Group(); pivot.add(hinge); hinge.position.x = side * R;
        pivot.position.set(C0.x, gy + .07, C0.z); pivot.rotation.order = 'YXZ'; pivot.rotation.y = f0; m.rotation.x = -PI / 2; m.renderOrder = 5;
        return c.kit.add(pivot, life, (en) => {
          const t = en.t; let open;
          if (t < OPEN - .1) open = 0; else if (t < OPEN + .25) open = Math.min(1, (t - OPEN + .1) / .35) ** 2;
          else if (t < SLAM - .12) open = 1 - Math.sin((t - OPEN) * 7) * .02; else if (t < SLAM) open = 1 - ((t - SLAM + .12) / .12) ** 2; else open = 0;
          hinge.scale.x = 1 - .82 * open; hinge.rotation.z = -side * open * .45; // (each leaf folds back into the rim on its hinge, tilting up a little)
          m.material.opacity = (t < .5 ? t / .5 : t > SLAM + .9 ? Math.max(0, 1 - (t - SLAM - .9) / .6) : 1) * .9;
        });
      };
      leaf(1); leaf(-1);
      flat(c, T_RIM(), C0, { r: R * 1.04, y: gy, lift: .09, order: 6, opacity: 0 }, life, (en) => { const t = en.t; en.obj.material.opacity = Math.min(1, t / .6) * (t > SLAM + .9 ? Math.max(0, 1 - (t - SLAM - .9) / .6) : 1) * (.85 + .15 * Math.sin(t * 11)); });
      c.kit.runes(C0, { n: 8, r: R * .75, color: '#ff6a2a', life: OPEN + .2, rise: .3, size: .7, y: .25, spin: .4 });
      // molten seams pulse during the build-up
      for (let i = 0; i < 4; i++) c.at(.15 + i * .2, null, () => c.kit.shock(C0, { color: '#ff4a1a', r0: R * .95, r1: R * .7, life: .3, opacity: .7 }));
      // the chains: per wave, six chains whip out from the centre to the rim, hang, then drag back in
      const chain = (a, w) => {
        const grp = new THREE.Group(), N = 14, links = [];
        for (let i = 0; i < N; i++) { const L = voxel(i % 2 ? LINK_B : LINK_A, LINK_PAL, { px: .1, depth: 1, outline: '#140c0c' }); L.rotation.x = -PI / 2; const h = new THREE.Group(); h.add(L); grp.add(h); links.push(h); }
        const hook = voxel(TOOTH, TOOTH_PAL, { px: .09, depth: 1, outline: '#000' }); hook.rotation.x = -PI / 2; const hh = new THREE.Group(); hh.add(hook); grp.add(hh);
        grp.position.set(C0.x, gy, C0.z);
        return c.kit.add(grp, .95, (en) => {
          const t = en.t, out = t < .22 ? 1 - (1 - t / .22) ** 3 : t < .4 ? 1 : Math.max(0, 1 - ((t - .4) / .45) ** 1.4), reach = (R - .3) * out, whip = Math.sin(t * 22) * .5 * (1 - out * .5) * (t < .45 ? 1 : .3);
          for (let i = 0; i < N; i++) { const s = (i + 1) / N, d = reach * s, side = Math.sin(s * PI) * whip; const x = Math.sin(a) * d + Math.cos(a) * side, z = Math.cos(a) * d - Math.sin(a) * side; links[i].position.set(x, .35 + Math.sin(s * PI) * 1.4 * out + .05 * i, z); links[i].rotation.y = a - PI / 2 + (i % 2) * .0; }
          hh.position.copy(links[N - 1].position); hh.rotation.y = a - PI / 2;
          grp.visible = reach > .2;
        });
      };
      for (let w = 0; w < CH.n; w++) c.at(CH.at + w * CH.every - .12, null, () => { for (let i = 0; i < 6; i++) chain(f0 + i / 6 * PI * 2 + w * .52); play('sfx_088_chain', 1); });
      // spectral hounds rise from the pit when it opens
      const hound = (a) => { const P = ptAt(C0, a, R * .45); return bill(c, HOUND, HOUND_PAL, { x: P.x, y: gy - .5, z: P.z }, { px: .2, depth: 2, outline: '#000', opacity: .9 }, 1.3, (en, k) => { en.obj.position.y = gy - .5 + Math.sin(Math.min(1, k * 1.4) * PI) * 2.6; setOpacity(en.obj, k < .7 ? .9 : .9 * (1 - k) / .3); }); };
      runStd(c, {
        tail: .5,
        impact(c, h, P, foes, i) {
          const g = c.g;
          if (h.phase === 'open') {
            g.shake?.(.55); g.hitstop?.(.08); g.flash?.(.08, '#ff6a3a');
            play('sfx_088_open', 1.3);
            c.kit.flash({ x: C0.x, y: C0.y + 1.2, z: C0.z }, { color: '#ff4a1a', r: 4, life: .25 });
            c.kit.wall(C0, { color: '#ff3a1a', r0: .6, r1: R, h: 1, layers: 4, life: .5 });
            c.kit.groundMark(C0, { kind: 'crack', r: R * 1.1, color: '#ff3a1a', life: SLAM + 1.2 - OPEN, fade: .25, grow: .06 });
            hound(f0 + .5); c.at(c.t + .15, null, () => hound(f0 + 2.6)); c.at(c.t + .3, null, () => hound(f0 + 4.6));
            for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ff3a1a', r: 1.3, life: .2 });
          } else if (h.phase === 'chains') {
            for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + .9, z: f.pos.z }, { color: '#c8b8a8', r: 1, life: .15 });
            c.kit.shock(C0, { color: '#8a2a14', r0: R * .9, r1: R * .3, life: .35, opacity: .7 });
            g.shake?.(.15); play('sfx_088_lash', 1);
          } else {
            g.shake?.(.8); g.hitstop?.(.12); g.flash?.(.12, '#ffb070');
            play('sfx_088_slam', 1.4); c.at(c.t + .4, null, () => play('sfx_088_tail', 1));
            c.kit.flash({ x: C0.x, y: C0.y + 1.4, z: C0.z }, { color: '#ffb04a', r: 5, life: .3 });
            c.kit.wall(C0, { color: '#ff6a2a', r0: 1, r1: R * 1.1, h: 1.4, layers: 4, life: .6 });
            c.kit.shock(C0, { color: '#ffd8a0', r0: .5, r1: R * 1.1, life: .55 });
            c.kit.debris(C0, { n: 10, slab: true, colors: ['#22161e', '#0a0608', '#3a2a34'], size: .7, speed: 6, up: 9, life: 1.7, r0: 1.5, gravity: 18 });
            c.kit.debris(C0, { n: 10, colors: ['#ff6a1a', '#ffc23a', '#22161e'], size: .16, speed: 8, up: 6, life: 1.1, r0: .5 });
            // the ember rain
            for (let j = 0; j < 6; j++) c.at(c.t + .1 + j * .12, null, () => { for (let m = 0; m < 3; m++) { const a = Math.random() * PI * 2, d = Math.random() * R; spark(c, { x: C0.x + Math.sin(a) * d, y: C0.y + 5, z: C0.z + Math.cos(a) * d }, 2, { colors: ['#ff6a1a', '#ffc23a'], speed: .4, gravity: 7, life: .9, size: .1 }); } });
            for (const f of foes) c.kit.debris({ x: f.pos.x, y: f.pos.y + .5, z: f.pos.z }, { n: 2, colors: ['#22161e', '#ff3a1a'], size: .14, speed: 2, up: 3, life: .6 });
          }
        },
      });
    },
    icon(d) {
      d.disk(12, 12, 11, '#1a0606'); d.disk(12, 12, 9, '#c8201a'); d.disk(12, 12, 5, '#ff6a1a'); d.disk(12, 12, 2, '#ffcf5a');
      d.poly([[1, 12], [10, 4], [10, 20]], '#2a2026'); d.poly([[23, 12], [14, 4], [14, 20]], '#2a2026'); d.line(10, 4, 10, 20, '#ff4a1a'); d.line(14, 4, 14, 20, '#ff4a1a');
      for (let i = 0; i < 5; i++) { d.ring(3 + i * 4.5, 21 - (i % 2), 1.4, '#a89878'); }
      d.p(5, 11, '#ff3a1a'); d.p(19, 11, '#ff3a1a');
    },
    sfx: {
      sfx_088_rise: { rv: .6, duck: [.3, 1.2], f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 36], [1, 55]], a: .3, h: .4, d: .4, v: .16, filt: ['lowpass', 380, 1] }); A.choir(t + .1, [38, 45, 50], .5, .3, .4, .12); A.nz(t, { buf: 'brown', type: 'lowpass', f: 260, a: .4, h: .3, d: .4, v: .5 }); for (let i = 0; i < 8; i++) A.metal(t + .1 + i * .1, 900 + i * 40, [1, 1.7], [.4, .2], [.08, .05], .04); } },
      sfx_088_open: { rv: .6, duck: [.4, 1.6], f(A, t) { A.tone(t, { fc: [[0, 80], [.9, 26]], a: .002, d: 1, v: 1 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2000], [.8, 120]], a: .003, d: .9, v: 1.2 }); A.wobble(r.g2, t, .8, .07, .1); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 160], [.6, 90]], a: .05, d: .5, v: .08, filt: ['lowpass', 600, 4] }); A.crk(t, .7, [90, 6], .35, 1600, 'bandpass', 1); } },
      sfx_088_chain: { rv: .3, gap: .1, f(A, t) { for (let i = 0; i < 7; i++) A.metal(t + i * .025, 1400 + Math.random() * 900, [1, 1.6, 2.4], [.4, .25, .15], [.06, .04, .03], .05); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 800], [.2, 3000]], d: .2, v: .3 }); } },
      sfx_088_lash: { rv: .35, gap: .1, f(A, t) { A.nz(t, { type: 'highpass', f: 2200, d: .05, v: .5 }); A.tone(t, { fc: [[0, 180], [.15, 70]], d: .15, v: .4 }); A.metal(t, 700, [1, 2.1], [.5, .2], [.2, .1], .05); } },
      sfx_088_slam: { rv: .65, duck: [.5, 2.2], f(A, t) { A.tone(t, { fc: [[0, 65], [1.1, 22]], a: .002, d: 1.3, v: 1.1 }); A.nz(t, { type: 'highpass', f: 1500, d: .05, v: .8 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [1, 100]], a: .002, d: 1.1, v: 1.4 }); A.wobble(r.g2, t, 1, .08, .1); A.metal(t + .02, 98, [1, 2.76, 5.4], [.6, .35, .2], [2.2, 1.5, .9], .16); A.crk(t + .02, 1, [100, 6], .4, 2000, 'bandpass', 1); } },
      sfx_088_tail: { rv: .9, f(A, t) { A.crk(t, 1.2, [60, 5], .2, 1800, 'bandpass', 1); A.choir(t, [38, 45, 49], .1, .4, 1.4, .08); A.metal(t, 110, [1, 2, 3.01], [.4, .3, .2], [2.4, 1.8, 1.2], .07); } },
    },
  },
};

export default PACK;
export { shadeHex, setOpacity, runeSprite, voxel, resolveHit, alive, tierOf };
