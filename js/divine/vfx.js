// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the CP skills' effects, pooled (PERFORMANCE_RULES: pooled effects, no per-frame
// allocation, <= 100 draw calls a view). Every piece is made ONCE, on first use, and reused: a ring, a fan (a cone's sweep), a
// column of light, a streak (a bolt's segment, a dash's speed line). Each piece is one mesh with its own stepped glow material
// (pxfx.js pxGlow, the look every skill effect shares), kept in the scene, hidden while idle (a hidden piece draws nothing).
// When a pool is busy the oldest piece is taken over, so the cap on draw calls is the pools' size: RING 18 + FAN 4 + BEAM 4 +
// STREAK 10 = 36 at the very most, all of them alive at once only in a pile of casts. No mesh, geometry or material is made or
// disposed per cast or per frame; one updater (g.updaters) moves and fades the live pieces.
// Look: the same primitives the old SkillFx kit drew (skills.js ring / cone / beam / bolt), with the same pixel shading; the
// sky bolt is a column, two jagged streaks and a ring (was ~40 boxes); a dash's trail is a ring and two speed streaks following
// her (was five meshes and a ring with new materials each cast); the after-image (a baked copy of her rig per cast) is now a
// ring that faces the camera.
import * as THREE from '../three.module.min.js';
import { pxGlow, pxTag } from '../pxfx.js';

const SIZES = { ring: 18, fan: 4, beam: 4, streak: 10 };
const PI = Math.PI;
let G = null, pools = null, geos = null, live = [], hooked = null, home = null;

function geometries() {
  return geos ||= {
    ring: new THREE.RingGeometry(.84, 1, 40),
    fan: { wide: new THREE.CircleGeometry(1, 20, PI / 2 - 1.05, 2.1), narrow: new THREE.CircleGeometry(1, 20, PI / 2 - .55, 1.1) },
    tube: new THREE.CylinderGeometry(1, 1, 1, 18, 1, true),
    box: new THREE.BoxGeometry(1, 1, 1),
  };
}
function makePool(kind, n) {
  const Gs = geometries(), out = [];
  for (let i = 0; i < n; i++) {
    const geo = kind === 'ring' ? Gs.ring : kind === 'fan' ? Gs.fan.wide : kind === 'beam' ? Gs.tube : Gs.box;
    const m = new THREE.Mesh(geo, pxGlow('#ffffff', 1)); m.frustumCulled = false; m.visible = false; m.castShadow = false; m.receiveShadow = false;
    m.name = 'cpfx'; pxTag(m); m.matrixAutoUpdate = true; G.scene.add(m);
    out.push({ kind, m, busy: false, t: 0, life: 1, born: 0, o: {} });
  }
  return out;
}
function take(kind) {
  if (home !== G.scene) { // a new game built a new scene: the old pieces went with it (their materials freed once, not per cast)
    if (pools) for (const k in pools) for (const x of pools[k]) x.m.material.dispose();
    pools = null; live.length = 0; home = G.scene;
  }
  pools ||= {}; const P = (pools[kind] ||= makePool(kind, SIZES[kind]));
  let best = null;
  for (const x of P) { if (!x.busy) { best = x; break; } if (!best || x.born < best.born) best = x; } // (all busy: the oldest)
  if (best.busy) { const i = live.indexOf(best); if (i >= 0) live.splice(i, 1); }
  best.busy = true; best.t = 0; best.born = G.time || 0; best.m.visible = true; best.m.rotation.set(0, 0, 0); best.m.position.set(0, 0, 0); best.m.scale.set(1, 1, 1);
  live.push(best); hook(); return best;
}
function free(x) { x.busy = false; x.m.visible = false; x.follow = null; }
function hook() {
  if (hooked && hooked === G.updaters) return; hooked = (G.updaters ||= []);
  hooked.push({ fn: (dt) => { step(dt); return true; } });
}
const cam = () => G.R?.camera;
// one pass over the live pieces; nothing allocated
function step(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const x = live[i], o = x.o; x.t += dt; const k = Math.min(1, x.t / x.life), m = x.m;
    if (k >= 1) { free(x); live.splice(i, 1); continue; }
    if (x.kind === 'ring') {
      const r = o.r0 + (o.r1 - o.r0) * (1 - (1 - k) * (1 - k)); m.scale.set(r, r, r); m.material.opacity = o.op * (1 - k);
      if (o.follow) m.position.set(o.follow.x, o.follow.y + o.y, o.follow.z);
      if (!o.flat) { const c = cam(); if (c) m.quaternion.copy(c.quaternion); }
    } else if (x.kind === 'fan') {
      const r = o.range * Math.min(1, k * 3.5); m.scale.set(r, r, r); m.material.opacity = .55 * (1 - k);
    } else if (x.kind === 'beam') {
      const w = (1 - k) * (1 - k); m.scale.set(o.w * w + .05, o.h, o.w * w + .05); m.material.opacity = o.op * (1 - k);
    } else { // streak
      if (o.p) { // a speed line trailing off her shoulder while she dashes
        const p = o.p, fx = Math.sin(p.facing), fz = Math.cos(p.facing), sx = fz * o.side * .34, sz = -fx * o.side * .34;
        m.position.set(p.pos.x + sx - fx * 1.1, p.pos.y + .9 + (p.lift || 0) + .15 * o.side, p.pos.z + sz - fz * 1.1); m.rotation.set(0, p.facing, 0);
        const f = Math.min(1, k * 7) * Math.min(1, (1 - k) * 3.5); m.material.opacity = .7 * f;
      } else m.material.opacity = (k < .5 ? 1 : (1 - k) * 2) * o.op * (Math.random() < .25 ? .4 : 1);
    }
  }
}

export function installVfx(g) { G = g; }
// a ring at pos (flat on the ground, or facing the camera); follow: a position object it keeps to (her pos)
export function ring(pos, { r0 = .3, r1 = 3, color = '#ffffff', life = .5, y = .08, opacity = .9, flat = true, follow = null } = {}) {
  if (!G?.scene || !pos) return;
  const x = take('ring'), m = x.m, o = x.o; m.material.color.set(color); m.material.opacity = opacity;
  o.r0 = r0; o.r1 = r1; o.op = opacity; o.flat = flat; o.y = flat ? y : 1; o.follow = follow; x.life = life;
  m.position.set(pos.x, pos.y + (flat ? y : 1), pos.z); if (flat) m.rotation.x = -PI / 2; m.scale.setScalar(r0);
}
// a cone's sweep ahead of her (the fan of an arc or a wave)
export function cone(p, range, angle, color, life = .35) {
  if (!G?.scene) return;
  const x = take('fan'), m = x.m, Gs = geometries(); m.geometry = angle < 1.6 ? Gs.fan.narrow : Gs.fan.wide;
  m.material.color.set(color); m.material.opacity = .55; x.o.range = range; x.life = life;
  m.position.set(p.pos.x, p.pos.y + .1, p.pos.z); m.rotation.set(PI / 2, 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = p.facing; m.scale.setScalar(.01);
}
// a column of light at a point
export function beam(pos, life, color, { w = 1.6, h = 18, opacity = .6 } = {}) {
  if (!G?.scene || !pos) return;
  const x = take('beam'), m = x.m; m.material.color.set(color); m.material.opacity = opacity;
  x.o.w = w; x.o.h = h; x.o.op = opacity; x.life = life; m.position.set(pos.x, pos.y + h / 2, pos.z); m.scale.set(w, h, w);
}
// a straight glowing segment a -> b (a bolt's piece)
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1);
function streak(ax, ay, az, bx, by, bz, color, width, life, op = 1) {
  const x = take('streak'), m = x.m; m.material.color.set(color); m.material.opacity = op; x.o.p = null; x.o.op = op; x.life = life;
  _a.set(ax, ay, az); _d.set(bx - ax, by - ay, bz - az); const L = _d.length() || .01;
  m.position.set(ax + _d.x / 2, ay + _d.y / 2, az + _d.z / 2); m.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / L)); m.scale.set(width, width, L);
}
// a lightning bolt from the sky onto a point: a column, two jagged pieces of the bolt near the ground, a ring (6 draws; was ~40)
export function skyBolt(pos, color = '#ffe866') {
  if (!G?.scene || !pos) return;
  beam(pos, .28, '#fff6c0', { w: .35, h: 9, opacity: .85 });
  const j = () => (Math.random() - .5) * 1.1;
  const mx = pos.x + j(), mz = pos.z + j(), my = pos.y + 4.5;
  streak(pos.x + j(), pos.y + 9, pos.z + j(), mx, my, mz, color, .14, .3);
  streak(mx, my, mz, pos.x, pos.y + .1, pos.z, color, .14, .3);
  ring(pos, { r0: .2, r1: 2.4, color: '#bfe6ff', life: .45 });
}
// a dash's trail: a ring where she leaves and two speed lines that follow her for `life`
export function trail(p, life, color) {
  if (!G?.scene) return;
  ring(p.pos, { r0: .3, r1: 1.7, color, life: .3 });
  for (const side of [-1, 1]) { const x = take('streak'); x.m.material.color.set('#e8f6ff'); x.m.material.opacity = 0; x.m.scale.set(.06, .06, 1.6); x.o.p = p; x.o.side = side; x.life = life; }
}
// the after-image's flash: a ring facing the camera on her
export function flash(p, color, life = .35) { ring(p.pos, { r0: .4, r1: 1.3, color, life, flat: false, opacity: .6, follow: p.pos }); }
// pieces in use / made (tests and the perf note)
export const stats = () => ({ live: live.length, made: pools ? Object.values(pools).reduce((n, P) => n + P.length, 0) : 0, cap: Object.values(SIZES).reduce((a, b) => a + b, 0) });
export function clear() { for (const x of live) free(x); live.length = 0; }
