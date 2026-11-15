// Ladders and ropes (ladder176, Roy 14.11: "add a concept of ladders / ropes to the game. Then scatter certain trees that
// can be climbed with a rope / ladder, to rest up there. Inside the city too: where there are towers etc., one can climb a
// ladder"). Everything climbable is a "spot" of this module:
//   the foot (where she stands to start), the hang line (the ladder or the rope, which way she faces on it), the top (the
//   platform's height and the point she steps off onto), the platform (a ring round a trunk or a rectangle) and, on a tree, a
//   perch where she can sit and rest.
// How it plays (rules decided for this round, see the CHANGE_LEDGER entry):
//   * the same interaction as every clickable thing: walk up to the foot and press the interact key ([E]/[T]: "Climb the
//     ladder"), or click the ladder (the hand cursor and the ladder lit under the mouse); a click from further off walks her
//     there first (any movement key cancels the walk). The climb then runs by itself, up and onto the platform; the same key
//     (or a click) on the ladder turns her round midway. On the platform the interact key is "Climb down".
//   * no blows, skills, rolls or guard while she climbs or rests (her weapons go on her back); potions still work.
//   * a blow that lands while she climbs hurts as always but does not knock her off: she keeps climbing (no shove, no fall).
//     If she falls (dies) on a ladder she is set down at its foot.
//   * the platform has rails: nothing pushes her over its edge (walking, a roll, a knockback all stop at the rail).
//   * resting (the trees' perch: "Rest"): she sits on the edge, legs over the side, and gets back 2.5% of her health and of
//     her mana each second; any movement key, a blow, a hit or the interact key stands her up.
//   * online the others see it through the position and pose she already sends (realtime.js: y is her height, 'climb' /
//     'sit' are her pose; online/avatars.js poses the figure); no server change.
// What is placed (all deterministic, only in the open world, never in a cave, dungeon or party quest: features of no realm):
//   * CLIMB TREES: one big plane tree kind with a timber perch ringed round the trunk under the crown, a rope ladder (or a
//     knotted rope) down to the grass and a red cloth tied on the rail (so it is known from afar), a few metres off the main
//     roads in meadows, olive land, forests and farmland, at least 600 m apart, up to TREE_MAX of them (treeSpots).
//   * CITY: Athens' curtain wall: timber ladders against the inner face of a few stretches of the wall, the wall walk between
//     its towers is the platform (cityLadders).
// Performance (Documentation/PERFORMANCE_RULES.md): a spot is a world feature (built near, dropped far, frozen matrices):
// a tree is 2 draws (the tree, instanced like the wild ones; the perch, ladder and cloth merged into one mesh of the
// vegetation's still material) + 1 shadow draw (the tree), a city ladder 1 draw. No per-frame allocation; the per-frame
// cost when nothing is climbed is a distance test against the built spots (a handful) and, at most 10 times a second while
// the mouse moves, a projection of their ladders for the hover.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { input } from './input.js';
import { armIK, legIK, animateRig } from './models.js';
import { vegKit, vegParts } from './chunks.js';
import { buildTrees } from './citykit.js';

export const CLIMB = { speed: 1.7, mount: .35, over: .7, restHp: .025, restMp: .025, reach: 2.2, hoverPx: 14, treeMax: 26, treeGap: 600 };
export const TXC = {
  up: L('לטפס בסולם', 'Climb the ladder', 'Subir la escalera'),
  upRope: L('לטפס בחבל', 'Climb the rope', 'Trepar por la cuerda'),
  down: L('לרדת בסולם', 'Climb down', 'Bajar'),
  downRope: L('לרדת בחבל', 'Climb down the rope', 'Bajar por la cuerda'),
  turnUp: L('לטפס חזרה למעלה', 'Climb back up', 'Volver a subir'),
  rest: L('לנוח', 'Rest', 'Descansar'),
  stand: L('לקום', 'Stand up', 'Levantarse'),
};
const TAU = Math.PI * 2;
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _hL = new THREE.Vector3(), _hR = new THREE.Vector3(), _pole = new THREE.Vector3();

// ------------------------------------------------------------------ the pose (her own rig and the others', online/avatars.js)
// After animateRig has posed her standing still: hands on the rails or the rope (one reaching up while the other pulls),
// feet on the rungs, alternating; ph counts rungs climbed (it runs with her height), k blends it in (0: as she stands).
export function climbPose(r, ph, k = 1, rope = false) {
  if (!r?.armL || !r.legL || k <= 0) return;
  const c = ((ph % 2) + 2) % 2, uL = c < 1 ? c : 2 - c, uR = 1 - uL; // each side's reach, 0..1, the two out of step
  const w = rope ? .05 : .2, z = rope ? .26 : .3;
  for (const [side, u, H] of [['L', uL, _hL], ['R', uR, _hR]]) {
    const A = side === 'L' ? r.armL : r.armR, s = side === 'L' ? -1 : 1;
    H.set(A.position.x + s * (w - Math.abs(A.position.x)) * .6, A.position.y + .1 + .32 * sm(u), A.position.z + z);
    armIK(r, side, H, k, _pole.set(s * .8, -.6, -.3));
  }
  // feet on the rungs: the side whose hand is low has its foot high (y, z from the hip pivot)
  const dl = .78 - .3 * sm(uR), dr = .78 - .3 * sm(uL);
  legIK(r, 'L', -dl, .14 + .12 * sm(uR), rope ? .02 : -.08, k);
  legIK(r, 'R', -dr, .14 + .12 * sm(uL), rope ? -.02 : .08, k);
  if (r.torso) r.torso.rotation.x += (.12 - r.torso.rotation.x) * k;
  if (r.head) r.head.rotation.x += (-.25 - r.head.rotation.x) * k; // looking up the ladder
}

// ------------------------------------------------------------------ geometry
// the vegetation's own part maker and merge (chunks.js vegParts): vertex colours and a surface kind (bark grooves on wood)
function piece(P, geo, color, o, k) { const V = vegParts(); P.push(V.part(geo, color, { ...o, k: k ?? V.K_BARK })); }
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 6), CYL4 = new THREE.CylinderGeometry(1, 1, 1, 4);
// a rail or a rope from a to b (local), radius rad
function rod(P, a, b, rad, color, geo = CYL, k) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-3;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len)), e = new THREE.Euler().setFromQuaternion(q);
  piece(P, geo, color, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, rx: e.x, ry: e.y, rz: e.z, sx: rad, sy: len, sz: rad }, k);
}
// a ladder in the local frame: from (x0, y0, z0) up to y1, its plane facing -dir (dir: unit xz toward the structure), half
// width hw; rope: a rope ladder (two ropes, plank rungs) when rope == 1, a knotted rope when rope == 2
export function ladderParts(P, x, z, dx, dz, y0, y1, o = {}) { // (village175b: the masters' towns' ladders too, mastervil.js)
  const hw = o.hw ?? .25, sx = dz, sz = -dx, rope = o.rope || 0; // (sx, sz: across the ladder)
  const wood = o.wood || '#7a5532', rung = o.rung || '#8e6a40';
  if (rope === 2) { // one knotted rope
    rod(P, [x, y0 + .15, z], [x, y1, z], .055, '#b39a6a', CYL4);
    for (let y = y0 + .5; y < y1 - .3; y += .45) piece(P, new THREE.IcosahedronGeometry(.1, 0), '#9c8458', { x, y, z });
    return;
  }
  for (const s of [-1, 1]) rod(P, [x + sx * hw * s, y0 - .05, z + sz * hw * s], [x + sx * hw * s + dx * (rope ? 0 : .02), y1, z + sz * hw * s + dz * (rope ? 0 : .02)], rope ? .025 : .045, rope ? '#b39a6a' : wood, rope ? CYL4 : CYL);
  for (let y = y0 + .3; y < y1 - .1; y += .32) {
    const k = (y - y0) / (y1 - y0), ox = dx * k * (rope ? 0 : .02), oz = dz * k * (rope ? 0 : .02);
    piece(P, BOX, rung, { x: x + ox, y, z: z + oz, ry: Math.atan2(sx, sz) + Math.PI / 2, sx: hw * 2 + .06, sy: rope ? .05 : .055, sz: rope ? .09 : .06 });
  }
}

// ------------------------------------------------------------------ the manager
export function installClimb(g) {
  const C = { spots: [], live: new Set(), hot: null, hoverT: 0, hmx: -1, hmy: -1, approach: null, apT: 0, view: null, hl: new THREE.Color(1.35, 1.3, 1.15), white: new THREE.Color(1, 1, 1) };
  g.climb = C;
  const W = g.world;
  // the follower: while she climbs or rests, the interact key (and its prompt) turns her round / stands her up
  const follow = { pos: { x: 0, z: 0 }, r: 3, kind: 'quiet', label: () => { const s = g.player?.ladder; if (!s) return null; if (s.rest) return TXC.stand; return s.dir > 0 ? (s.spot.rope ? TXC.downRope : TXC.down) : TXC.turnUp; },
    cond: () => !!g.player?.ladder, onUse: () => { const s = g.player?.ladder; if (!s) return; if (s.rest) standUp(); else s.dir = -s.dir; } };
  g.addInteract(follow);

  // ---------------------------------------------------------------- spots
  // a spot (see the header): {id, rope, fx, fz, face, hx, hz, y0, y1, ox, oz, plat: {ring: [x, z, r0, r1]} | {rect: [x, z, hw, hd, rot]}, perch}
  C.add = (s) => {
    s.dx = Math.sin(s.face); s.dz = Math.cos(s.face);
    s.y0 ??= W.ground(s.fx, s.fz);
    s.top = s.y1 - 1.05; // where her feet are when her hands reach the top
    s.d12 = Math.max(.2, (s.top - s.y0) / CLIMB.speed);
    s.total = CLIMB.mount + s.d12 + CLIMB.over;
    const P = s.plat;
    // the walkable top: a deck (terrain.js decks, as the bridges): a disc for a ring, a box for a rectangle
    if (P.ring) { const [x, z, , r1] = P.ring; T.addDeck({ x, z, hw: r1, hd: r1, rot: 0, y: (lz, lx) => (lx * lx + lz * lz <= r1 * r1 ? s.y1 : null) }); }
    else { const [x, z, hw, hd, rot] = P.rect; T.addDeck({ x, z, hw, hd, rot, y: () => s.y1 }); }
    s.its = [
      { pos: { x: s.fx, z: s.fz }, r: CLIMB.reach, h: 2.2, label: s.rope ? TXC.upRope : TXC.up, climb: s, cond: () => !g.player?.ladder && g.player.pos.y < s.y0 + 1.5, onUse: () => start(s, 1) },
      { pos: { x: s.ox, z: s.oz, y: s.y1 }, r: 1.8, h: 1.6, kind: 'quiet', label: s.rope ? TXC.downRope : TXC.down, climb: s, cond: () => !g.player?.ladder && Math.abs(g.player.pos.y - s.y1) < .6, onUse: () => start(s, -1) },
    ];
    if (s.perch) s.its.push({ pos: { x: s.perch.x, z: s.perch.z, y: s.y1 }, r: 1.5, h: 1.4, kind: 'quiet', label: TXC.rest, climb: s, cond: () => !g.player?.ladder && Math.abs(g.player.pos.y - s.y1) < .6, onUse: () => rest(s) });
    C.spots.push(s);
    return s;
  };
  // a spot's world feature: build() makes its meshes (s.make), the interactions live while it is built
  C.feature = (s, make, r = 160) => W.addFeature({ id: 'climb_' + s.id, x: s.fx, z: s.fz, r, build: () => { const b = make(s); s.mesh = b.hl || null; return b; },
    onBuilt: () => { C.live.add(s); for (const it of s.its) g.addInteract(it); },
    onUnbuilt: () => { C.live.delete(s); for (const it of s.its) g.removeInteract(it); if (C.hot === s) setHot(null); s.mesh = null; } });

  // ---------------------------------------------------------------- climbing
  // the path (s.t: seconds along it, 0 at the foot, total at the top): the foot -> the hang point at the bottom (mount) ->
  // up the ladder -> over the top onto the platform
  function place(s, t, p, out) {
    if (t <= CLIMB.mount) { const u = sm(t / CLIMB.mount); out.set(s.fx + (s.hx - s.fx) * u, s.y0, s.fz + (s.hz - s.fz) * u); return u; }
    t -= CLIMB.mount;
    if (t <= s.d12) { out.set(s.hx, s.y0 + (s.top - s.y0) * (t / s.d12), s.hz); return 1; }
    const u = Math.min(1, (t - s.d12) / CLIMB.over), e = sm(u);
    out.set(s.hx + (s.ox - s.hx) * e, s.top + (s.y1 - s.top) * Math.min(1, u * 1.6) + Math.sin(Math.PI * u) * .25, s.hz + (s.oz - s.hz) * e);
    return 1 - sm(Math.max(0, u - .35) / .65);
  }
  function start(s, dir) {
    const p = g.player; if (!p || p.dead || p.ladder || p.mounted || p.boat || p.swimming) return;
    C.approach = null;
    p.cancelAttack?.(); p.cancelCharge?.(); p.block = false; p.roll = -1;
    p.ladder = { spot: s, dir, t: dir > 0 ? 0 : s.total, rest: false, anim: 'climb', last: _v.set(0, -1e9, 0).clone(), f0: p.facing };
    if (dir < 0) { p.ladder.f0 = p.facing; }
    g.onClimb?.(s, dir);
  }
  function release(s, atTop) {
    const p = g.player, S = p.ladder; p.ladder = null;
    if (atTop) p.pos.set(s.ox, W.ground(s.ox, s.oz), s.oz); else p.pos.set(s.fx, W.ground(s.fx, s.fz), s.fz);
    p.knock?.set(0, 0, 0); p.hop = 0; p.facing = atTop ? s.face : s.face + Math.PI * (S && S.dir < 0 ? 1 : 0);
    p.anim.moving = false; p.sync();
  }
  function rest(s) {
    const p = g.player; if (!p || p.dead || p.ladder) return;
    const q = s.perch;
    p.cancelAttack?.(); p.cancelCharge?.(); p.block = false;
    p.ladder = { spot: s, rest: true, anim: 'sit', t: 0, last: new THREE.Vector3(0, -1e9, 0), x0: p.pos.x, z0: p.pos.z, f0: p.facing, hp0: g.hero.hp };
    p.pos.set(q.x, s.y1 - .45, q.z); p.facing = q.face; // (pos.y: the seat is the platform's edge, her body hangs from it)
  }
  function standUp() {
    const p = g.player, S = p?.ladder; if (!S?.rest) return;
    const s = S.spot, q = s.perch, k = .55; // a step back from the edge, onto the boards
    p.ladder = null;
    const x = q.x - Math.sin(q.face) * k, z = q.z - Math.cos(q.face) * k;
    p.pos.set(x, W.ground(x, z), z); p.hop = 0; p.sync();
  }
  C.standUp = standUp; C.start = start; C.rest = rest;
  C.busy = (p) => !!p?.ladder;
  // her frame while she climbs or rests (main.js calls this in place of Player.update)
  C.update = (dt, ctl) => {
    const p = g.player, S = p.ladder, s = S.spot, A = p.anim;
    follow.pos.x = p.pos.x; follow.pos.z = p.pos.z;
    // something else moved her (a teleport, a scene): let go where she is
    if (Math.abs(p.pos.x - S.last.x) + Math.abs(p.pos.z - S.last.z) > 3 && S.last.y > -1e8) { p.ladder = null; p.pos.y = W.ground(p.pos.x, p.pos.z); return; }
    if (p.dead) { release(s, false); return; }
    p.calmT = (p.calmT || 0) + dt; p.hitT = Math.max(0, (p.hitT || 0) - dt); p.inv = Math.max(0, (p.inv || 0) - dt);
    A.moving = false; A.run = false; A.block = false; A.roll = -1; A.attackT = -1; A.skill = null; A.ride = false; A.stagger = 0; A.flinch = 0;
    if (S.rest) {
      const H = g.hero; if (!H) return;
      S.t += dt;
      const mv = ctl?.move, hurt = H.hp < S.hp0 - .01;
      if ((mv && Math.hypot(mv.x, mv.y) > .25) || ctl?.attack || ctl?.dodge || hurt) { standUp(); return; }
      H.hp = Math.min(H.maxHp, H.hp + H.maxHp * CLIMB.restHp * dt); H.mp = Math.min(H.maxMp, H.mp + H.maxMp * CLIMB.restMp * dt); S.hp0 = H.hp;
      A.sit = true; p.hop = 0; p.sync(); animateRig(p.rig, dt, A);
      S.last.set(p.pos.x, p.pos.y, p.pos.z);
      return;
    }
    A.sit = false;
    S.t = Math.max(0, Math.min(s.total, S.t + dt * S.dir));
    const k = place(s, S.t, p, _a);
    p.pos.copy(_a); p.hop = 0;
    // she turns to the ladder as she steps onto it, and comes off it the way she faces
    const want = s.face, f = p.facing, d = Math.atan2(Math.sin(want - f), Math.cos(want - f));
    p.facing = f + d * Math.min(1, dt * 10);
    p.sync();
    animateRig(p.rig, dt, A);
    climbPose(p.rig, (p.pos.y - s.y0) / .32, k, s.rope === 2);
    S.anim = k > .5 ? 'climb' : 'idle';
    S.last.set(p.pos.x, p.pos.y, p.pos.z);
    if (S.dir > 0 && S.t >= s.total) release(s, true);
    else if (S.dir < 0 && S.t <= 0) release(s, false);
  };

  // ---------------------------------------------------------------- rails on the platforms
  // the platform she stands on (within its outline and at its height), or null
  const onPlat = (x, z, y) => {
    for (const s of C.live) {
      if (Math.abs(y - s.y1) > .6) continue;
      const P = s.plat;
      if (P.ring) { const [cx, cz, , r1] = P.ring; if (Math.hypot(x - cx, z - cz) < r1 + 1) return s; }
      else { const [cx, cz, hw, hd, rot] = P.rect, c = Math.cos(rot), sn = Math.sin(rot), dx = x - cx, dz = z - cz, lx = dx * c + dz * sn, lz = -dx * sn + dz * c; if (Math.abs(lx) < hw + 1 && Math.abs(lz) < hd + 1) return s; }
    }
    return null;
  };
  C.onPlat = onPlat;
  // World.resolve for her while she is on a platform: kept inside its rails (and off the trunk) instead of the colliders (the
  // tower or the wall she stands on top of is one of them); everyone else, and she on the ground, as always
  const base = W.resolve.bind(W);
  W.resolve = (q, rad) => {
    const p = g.player;
    if (!p || q !== p.pos || !C.live.size || W.realm) return base(q, rad);
    const s = onPlat(q.x, q.z, q.y); if (!s) return base(q, rad);
    const P = s.plat;
    if (P.ring) {
      const [cx, cz, r0, r1] = P.ring, dx = q.x - cx, dz = q.z - cz, d = Math.hypot(dx, dz) || 1e-4, lo = r0 + rad, hi = r1 - rad - .05;
      const want = Math.min(hi, Math.max(lo, d)); if (want === d) return false;
      q.x = cx + dx / d * want; q.z = cz + dz / d * want; return true;
    }
    const [cx, cz, hw, hd, rot] = P.rect, c = Math.cos(rot), sn = Math.sin(rot), dx = q.x - cx, dz = q.z - cz;
    const lx = dx * c + dz * sn, lz = -dx * sn + dz * c, ax = Math.max(-hw + rad, Math.min(hw - rad, lx)), az = Math.max(-hd + rad, Math.min(hd - rad, lz));
    if (ax === lx && az === lz) return false;
    q.x = cx + ax * c - az * sn; q.z = cz + ax * sn + az * c; return true;
  };

  // ---------------------------------------------------------------- hover, click and the walk to a ladder
  const setHot = (s) => {
    if (C.hot === s) return;
    if (C.hot?.mesh) { C.hot.mesh.setColorAt(0, C.white); C.hot.mesh.instanceColor.needsUpdate = true; }
    C.hot = s;
    if (s?.mesh) { s.mesh.setColorAt(0, C.hl); s.mesh.instanceColor.needsUpdate = true; }
    (C.view ||= document.getElementById('view'))?.classList.toggle('hot-climb', !!s);
  };
  // the ladder under the mouse: its line (foot to top) projected, the mouse within a few pixels of it
  function hoverTick(p) {
    const cam = g.hover?.cam;
    if (!cam || input.touch || !input.mouseMoved || !C.live.size || p.ladder || g.paused) { setHot(null); return; }
    const now = performance.now();
    if (now - C.hoverT < 100 || (input.mx === C.hmx && input.my === C.hmy && now - C.hoverT < 400)) return;
    C.hoverT = now; C.hmx = input.mx; C.hmy = input.my;
    const Wd = innerWidth, Hd = innerHeight; let best = null, bd = CLIMB.hoverPx;
    for (const s of C.live) {
      if (Math.abs(s.fx - p.pos.x) > 45 || Math.abs(s.fz - p.pos.z) > 45) continue;
      const lx = s.hx + s.dx * .42, lz = s.hz + s.dz * .42;
      _a.set(lx, s.y0 + .3, lz).project(cam); _b.set(lx, s.y1 + .4, lz).project(cam);
      if (_a.z > 1 || _b.z > 1) continue;
      const ax = (_a.x + 1) / 2 * Wd, ay = (1 - _a.y) / 2 * Hd, bx = (_b.x + 1) / 2 * Wd, by = (1 - _b.y) / 2 * Hd, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      const u = L2 > 0 ? Math.max(0, Math.min(1, ((input.mx - ax) * dx + (input.my - ay) * dy) / L2)) : 0;
      const d = Math.hypot(input.mx - (ax + dx * u), input.my - (ay + dy * u));
      if (d < bd) { bd = d; best = s; }
    }
    setHot(best);
  }
  // the interaction a click on the hovered ladder does (main.js): climb it when she is at its foot or on its top, else walk to it
  const walkTo = { pos: { x: 0, z: 0 }, r: 0, kind: 'quiet', climb: true, label: null, onUse: () => { if (walkTo.spot) { C.approach = walkTo.spot; C.apT = 0; } } };
  C.hoverIt = (p) => {
    const s = C.hot; if (!s || p.ladder || p.dead) return null;
    for (const it of s.its) { const d = Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z); if (d < it.r && (!it.cond || it.cond())) return it; }
    if (p.pos.y > s.y0 + 1.5) return null; // (up on something else: no walk)
    walkTo.spot = s; walkTo.label = s.its[0].label; walkTo.pos.x = s.fx; walkTo.pos.z = s.fz;
    return walkTo;
  };
  // each frame before her own update (main.js): the hover, and the walk to a clicked ladder (fed to her own walk as a key
  // press would be, so slopes, water and every wall stop her as usual)
  C.steer = (dt, ctl, p) => {
    hoverTick(p);
    const s = C.approach; if (!s) return;
    if (!ctl || p.ladder || p.dead || p.mounted || p.boat || (ctl.move && Math.hypot(ctl.move.x, ctl.move.y) > .1)) { C.approach = null; return; }
    C.apT += dt;
    const dx = s.fx - p.pos.x, dz = s.fz - p.pos.z, d = Math.hypot(dx, dz);
    if (d < .7) { C.approach = null; start(s, 1); return; }
    if (C.apT > 15 || d > 60) { C.approach = null; return; }
    ctl.move = ctl.move || { x: 0, y: 0 }; ctl.move.x = dx / d; ctl.move.y = dz / d;
  };
  // the others' pose, online: a full figure the network says climbs (anim 'climb'), its height read off the track
  C.remotePose = (rig, y, rope) => climbPose(rig, y / .32, 1, rope);
  return C;
}

// ------------------------------------------------------------------ the climb trees
// Where: along the main roads, 16-30 m off the verge, on open grass (meadow, olive land, forest, farmland, garden), on flat
// ground, never in water, on a road, paving, a field, a town's ground or a site's yard, and well clear of every place on the
// map (its radius + 45 m) and of each other (CLIMB.treeGap). One candidate every 280 m of road, sides alternating; a fixed
// seed, so every player finds the same trees.
const TREE_BIOMES = new Set([T.B.MEADOW, T.B.OLIVE, T.B.FOREST, T.B.FARM, T.B.GARDEN, T.B.PINE]);
export function treeSpots(g) {
  const out = [], R = T.mulberry(176017), mgr = g.world.chunks, places = Object.values(T.PLACES).filter((p) => p.x != null);
  const far = (x, z) => places.every((p) => Math.hypot(p.x - x, p.z - z) > (p.r || 30) + 45) && (g.caves || []).every((c) => Math.hypot(c.x - x, c.z - z) > 60);
  for (const road of T.roads) {
    const pts = road.pts; if (!pts || pts.length < 2) continue;
    let acc = R() * 280, side = R() < .5 ? -1 : 1;
    for (let i = 0; i < pts.length - 1 && out.length < CLIMB.treeMax; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az); if (len < 1e-3) continue;
      let d = acc; acc -= len; // (acc: metres to the next candidate)
      for (; d < len; d += 280) {
        acc = d + 280 - len;
        const ux = (bx - ax) / len, uz = (bz - az) / len, off = 16 + R() * 14, x = ax + ux * d - uz * off * side, z = az + uz * d + ux * off * side; side = -side;
        if (!W_OK(g, x, z) || !far(x, z) || out.some((q) => Math.hypot(q.x - x, q.z - z) < CLIMB.treeGap) || mgr.reserved(x, z)) continue;
        // the room: flat (1 m over 6 m), dry and clear all round
        const h = T.heightAt(x, z); let ok = true;
        for (let a = 0; a < 8 && ok; a++) { const px = x + Math.cos(a * TAU / 8) * 6, pz = z + Math.sin(a * TAU / 8) * 6; if (Math.abs(T.heightAt(px, pz) - h) > 1.1 || !W_OK(g, px, pz) || mgr.reserved(px, pz)) ok = false; }
        if (ok) out.push({ x, z, face: Math.atan2(ux * side, uz * side) /* (toward the road: the ladder hangs on the road side) */, n: out.length });
      }
    }
  }
  return out;
}
function W_OK(g, x, z) {
  if (!g.world.inBounds(x, z)) return false;
  const h = T.heightAt(x, z), sd = T.lastCoast;
  if (T.waterAt(x, z, h, sd) !== null || h < 1.5) return false;
  if (!TREE_BIOMES.has(T.biomeAt(x, z, h, 0, sd))) return false;
  return T.roadAt(x, z) > 9 && T.paveAt(x, z) < -3 && !T.fieldAt(x, z) && T.townGroundAt(x, z) <= 0;
}

// one climb tree at q: the tree (the wild plane tree, larger), a ring perch round its trunk, the ladder (or rope) on the side
// q.face looks away from, and the cloth
const TREE = { kind: 'plane', s: 2.1, perchY: 4.3, r0: .95, r1: 1.95 }; // (the crown's leaves start ~6.2 m up at this size: she stands under it)
export function addClimbTree(g, q) {
  const C = g.climb, gy = T.heightAt(q.x, q.z), y1 = gy + TREE.perchY, rope = q.n % 3 === 2 ? 2 : 1; // (every third a knotted rope, the rest rope ladders)
  // the ladder hangs off the ring on the side toward the road: she faces the trunk (face) as she climbs
  const fa = q.face + Math.PI, ex = Math.sin(fa), ez = Math.cos(fa); // (ex, ez: from the trunk out to the ladder)
  const hang = TREE.r1 + .45, foot = hang + .9;
  const s = C.add({ id: 'tree' + q.n, rope, tree: true, face: q.face, fx: q.x + ex * foot, fz: q.z + ez * foot, hx: q.x + ex * hang, hz: q.z + ez * hang,
    y0: gy, y1, ox: q.x + ex * (TREE.r1 - .5), oz: q.z + ez * (TREE.r1 - .5), plat: { ring: [q.x, q.z, TREE.r0, TREE.r1] },
    perch: { x: q.x - ex * (TREE.r1 - .2), z: q.z - ez * (TREE.r1 - .2), face: q.face } });
  g.world.chunks.reserve(q.x, q.z, 7); // (no wild tree or rock crowding it)
  C.feature(s, () => {
    const t = buildTrees(g, [{ k: TREE.kind, x: q.x, z: q.z, y: gy, s: TREE.s, ry: q.n * 2.17, noCol: true }]);
    const P = [], wood = '#6e4c2c', plank = '#8a643c', R = T.mulberry(q.n * 31 + 5);
    // the perch: a ring of planks on four brackets, a rail on posts with a gap at the ladder
    const n = 14, rm = (TREE.r0 + TREE.r1) / 2, y = TREE.perchY;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU * rm / n * 1.04; piece(P, BOX, R() < .3 ? '#7e5a36' : plank, { x: Math.sin(a) * rm, y: y - .06, z: Math.cos(a) * rm, ry: a, sx: w, sy: .1, sz: TREE.r1 - TREE.r0 + .1 }); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; rod(P, [Math.sin(a) * TREE.r0 * .8, y - 1.5, Math.cos(a) * TREE.r0 * .8], [Math.sin(a) * TREE.r1 * .9, y - .1, Math.cos(a) * TREE.r1 * .9], .07, wood); }
    const la = Math.atan2(ex, ez), gap = .42;
    const rail = [];
    for (let i = 0; i < 12; i++) { const a = la + gap + i / 11 * (TAU - gap * 2); rail.push(a); rod(P, [Math.sin(a) * (TREE.r1 - .05), y, Math.cos(a) * (TREE.r1 - .05)], [Math.sin(a) * (TREE.r1 - .05), y + .9, Math.cos(a) * (TREE.r1 - .05)], .045, wood); }
    for (let i = 0; i < rail.length - 1; i++) for (const hy of [.5, .9]) { const a = rail[i], b = rail[i + 1], r = TREE.r1 - .05; rod(P, [Math.sin(a) * r, y + hy, Math.cos(a) * r], [Math.sin(b) * r, y + hy, Math.cos(b) * r], .035, plank); }
    // the cloth: a red strip knotted on the rail by the ladder, hanging down (seen from the road)
    { const a = la + gap, r = TREE.r1 + .02; piece(P, BOX, '#b8322a', { x: Math.sin(a) * r, y: y + .25, z: Math.cos(a) * r, ry: a + Math.PI / 2, sx: .32, sy: 1.1, sz: .03, rz: .08 }, 0); }
    // the ladder or the rope, from the ring's edge to the grass
    const lr = hang - .42; // (the ladder's plane: .42 m in front of her as she hangs on it, at the ring's edge)
    ladderParts(P, ex * lr, ez * lr, -ex, -ez, -.05, y + .95, { rope, hw: rope === 1 ? .22 : .2 });
    const geo = vegParts().merge(P), im = new THREE.InstancedMesh(geo, vegKit().natMat, 1);
    im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(q.x, gy, q.z)); im.setColorAt(0, C.white); im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere();
    t.root.add(im);
    return { root: t.root, colliders: [{ type: 'circle', x: q.x, z: q.z, r: 1.1, kind: 'climbtree' }], hl: im, dispose: () => geo.dispose() };
  }, 170);
  return s;
}

// ------------------------------------------------------------------ the city: ladders up Athens' curtain wall
// The towers of the walled cities wear a roofed fighting storey (props.js gWallTower, the Hellenistic style): nothing to stand
// on. The curtain wall between them has a walk on top (props.js gCurtain: 6.5 m up, the merlons on the outer side, a low
// parapet on the city side), so a timber ladder leans on the city side of a few stretches and the walk between the two
// towers is the platform: the view over the land outside. The longest stretches, spread round the ring (at least 70
// degrees apart), with room for the ladder's foot (no house, stall or lot within reach of it).
export const CITY = { town: 'athenai', n: 3, H: 6.5, T: 1.2, endIn: 3.6 };
export function cityLadders(g) {
  const C = g.climb, S = (g.poiTowns || []).find((q) => q.id === CITY.town); if (!C || !S) return [];
  const walls = S.lots.filter((l) => l.type === 'cityWall' && (l.args?.[0] || 0) >= 16).sort((a, b) => b.args[0] - a.args[0]);
  const others = S.lots.filter((l) => l.type !== 'cityWall' && l.type !== 'wall-block' && l.x != null), picked = [];
  for (const l of walls) {
    if (picked.length >= CITY.n) break;
    const ang = Math.atan2(l.x - S.cx, l.z - S.cz);
    if (picked.some((q) => Math.abs(Math.atan2(Math.sin(q.ang - ang), Math.cos(q.ang - ang))) < 1.22)) continue;
    const ry = l.ry, ux = Math.cos(ry), uz = -Math.sin(ry), nx = Math.sin(ry), nz = Math.cos(ry); // (along the wall; out of the city)
    const at = (lx, lz) => [l.x + ux * lx + nx * lz, l.z + uz * lx + nz * lz];
    const [fx, fz] = at(0, -CITY.T - 1.35), [hx, hz] = at(0, -CITY.T - .42), [ox, oz] = at(0, -.1);
    if (others.some((o) => Math.hypot(o.x - fx, o.z - fz) < (o.rad || 2) + 1.6)) continue;
    const y0 = T.heightAt(fx, fz), y1 = l.y + CITY.H;
    if (Math.abs(y0 - l.y) > 2.5 || g.world.depthAt?.(fx, fz) > .1) continue;
    const hw = l.args[0] / 2 - CITY.endIn, [cx, cz] = at(0, -.1);
    const s = C.add({ id: 'wall' + picked.length, rope: 0, city: true, face: Math.atan2(nx, nz), fx, fz, hx, hz, y0, y1, ox, oz, plat: { rect: [cx, cz, hw, .82, -ry] } });
    picked.push({ ang, s });
    C.feature(s, () => {
      const P = [];
      ladderParts(P, 0, 0, 0, 1, y0 - y0 - .05, y1 - y0 + .95, { hw: .26, wood: '#6a4a2c', rung: '#84603a' });
      const geo = vegParts().merge(P), im = new THREE.InstancedMesh(geo, vegKit().natMat, 1), M = new THREE.Matrix4();
      // the ladder's local frame: z toward the wall (her facing), standing at the wall's inner face
      M.makeRotationY(s.face).setPosition(hx + nx * .42, y0, hz + nz * .42);
      im.setMatrixAt(0, M); im.setColorAt(0, C.white); im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere();
      const root = new THREE.Group(); root.add(im);
      return { root, hl: im, dispose: () => geo.dispose() };
    }, 140);
  }
  return picked.map((q) => q.s);
}
