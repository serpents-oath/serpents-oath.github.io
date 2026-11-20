// BETA ONLINE, SPECIAL EVENT "TARTARUS": the arena in the world (Roy 19.11; spec: SerpentsOath_TARTARUS_Special_Event_
// Implementation.md). This page's picture and its own hero's part of the fight; the server holds everything that counts
// (core.js header). index.js gives it the server's view every frame; nothing here decides who is chosen, what the boss has
// left or what anyone is paid.
//   createArena(g, site, o)   o: { server, hit(hand, dmg) -> the page's report, me() -> my character id, players() }
//     .update(dt, S)          S: { view, stage, now (ms, the server's clock), chosen (am I one of the chosen) }
//     .dispose()              the world as it was: the model, the ring, the deck switched off, the hands, the drops
// What is drawn (Documentation/PERFORMANCE_RULES.md): the land's body is 2 draws + 1 in the sun's shadow pass (model.js), every
// red warning, crack and seal on the floor is ONE more (a single disc whose shader draws up to 28 shapes), the staging ring
// with its beacons is 1 (and only before the land opens). The hands a player strikes are the game's own Enemy objects with
// an empty rig (the body they stand for is a bone of the model), so every weapon, skill, number and hit effect of the game
// works on them as on any monster; each shows the game's own HP plate (1 draw each while it is hurt).
// What a blow counts for (Roy 20.11: "each one deals about 12 every second" against 43,200): not the game's damage. Every blow on
// a hand, an anchor or a seal hand is worth core.js hitWorth: TT.dps x TT.strikeK x its interval (worthOf below), so the number over the hand,
// the hand's plate and the report to the server are that value, the same at level 30 and 200.
// The ground: the arena's floor stands LIFT over the highest ground of the site as a walkable deck (terrain.js addDeck: the
// world's ground is the higher of the deck and the land), so nothing of the land is cut or changed and closing the event is
// switching the deck off. A deck cannot be removed from terrain.js, so one is kept per site and reused.
// No frame allocates: the shapes, the vectors and the uniforms are made once.
import * as THREE from '../../../three.module.min.js';
import * as T from '../../../terrain.js';
import { ETYPES, Enemy } from '../../../entities.js';
import { audio } from '../../../audio.js';
import { dotTicks } from '../../../dotticks.js';
import { t } from '../../../i18n.js';
import { SKILLS } from '../../../weapons.js';
import { skillGate } from '../../../skills.js';
import { castGap, skillClass } from '../../../skillrules.js';
import { TT, MOUTH_A, HAND_SLOTS, ANCHORS, MAW, HEAD, REVIVE, PARTS, attacksAt, resolve, inShape, premiumSpot, hitWorth } from './core.js';
import { buildTartarus, LIFT, SKIRT, skirtY, N_FIST, N_SMALL, N_PRISON } from './model.js';
import { TX } from './texts.js';

const SINK = LIFT + 2.2;          // m: how far under its place the floor waits before the land opens
const WIDE = 1.9;                 // how far the follow camera steps back in and round the arena (g.camWide)
const N_SHAPE = 28;               // the most shapes the floor's shader draws at once
const COL = { red: 0, gold: 1, violet: 2, fire: 3 };
const ease = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const ramp = (x, a, b) => ease((x - a) / (b - a));
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* a sound that is not there is no reason to stop the land */ } };
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

// ------------------------------------------------------------------ the decks, one per site, switched on and off
const DECKS = new Map();
function deckFor(site, H) {
  let d = DECKS.get(site.id);
  if (!d) {
    const R = SKIRT[SKIRT.length - 1][0];
    d = { on: false, k: 0, H, x: site.x, z: site.z, hw: R, hd: R, rot: 0 };
    d.y = (lz, lx) => { if (!d.on) return null; const r = Math.hypot(lx, lz); return r > R ? null : d.H + skirtY(r) - (1 - d.k) * SINK; };
    T.addDeck(d); DECKS.set(site.id, d);
  }
  d.H = H; return d;
}

// ------------------------------------------------------------------ what a player strikes: a hand, or a chain anchor
function emptyRig() { return { root: new THREE.Group(), s: { scale: 1 } }; }
export function registerTartarusParts(g) {
  const row = (name, radius, height) => ({ name, hp: 100, dmg: 1, speed: 0, range: 0, windup: 1, recover: 1, radius, height, hy: height * .58, color: '#6b5d68', splash: ['#ff7a22', '#6b5d68', '#2a2530'],
    make: emptyRig, animate: () => {}, boss: true, heavy: true, noStagger: true, turret: true, aggro: 0, expMul: 0, mat: 'stone' });
  ETYPES.tartarus_hand ||= row(TX.hand, 2.3, 8.2);
  ETYPES.tartarus_anchor ||= row(TX.anchor, 1.9, 6.4);
  g.enemyClass = Object.assign(g.enemyClass || {}, { tartarus_hand: TartarusPart, tartarus_anchor: TartarusPart });
}
// What one blow of this page's hero counts for on Tartarus (core.js hitWorth; Roy 20.11, about TT.dps a second at any level):
//   a basic blow (a swing, an arrow, a wand's orb): dps x strikeK x one basic blow of the weapon in hand (skills.js skillGate: the style's
//     blow interval at the weapon's pace, her attack speed included); a charged strike or a kneeling shot: dps x TT.chargeS
//   a skill's blow: dps x strikeK x the time the cast takes her (skillrules.js castGap: its own animation, never under one basic blow; a
//     mage's basic spell: its own cooldown), split evenly over the blow's lines; all the blows of one cast together never count
//     for more than the cast (a skill of three waves: the first takes it, the rest count 1). Its cooldown is not counted: she
//     keeps striking while it runs.
//   a tick over time (burn, poison, a skill's damage-over-time), a proc's own blow (an echo, a chain, a shard, a spirit), an
//     ally's: 1 (the least a blow counts for)
const RIDER = ['echo', 'jumped', 'reaction', 'shard', 'chainZap', 'shade'];
const CAST_SPENT = new Map(); // (a cast's key -> what its blows have counted for so far; the last few casts only)
export function worthOf(g, o = {}) {
  const H = g.hero, p = g.player; if (!H || !p || o.dot) return 1;
  for (const k of RIDER) if (o[k]) return 1;
  const gate = skillGate(H);
  if (!o.skill) return o.style ? hitWorth(o.fin || o.charged ? Math.max(gate, TT.chargeS) : gate) : 1;
  const tok = p.skillToken, id = o.sid ?? tok?.id ?? p.skillId, s = SKILLS[id], lines = Math.max(1, o.col?.n | 0);
  if (!s) return hitWorth(gate, lines);
  const I = Math.max(castGap(s), skillClass(s) === 'basic' ? +s.cd || 0 : gate), whole = TT.dps * TT.strikeK * I, key = (tok?.id === id ? tok.serial : 'x') + '|' + id;
  const spent = CAST_SPENT.get(key) || 0, v = Math.max(1, Math.round(Math.min(whole / lines, whole - spent)));
  if (!CAST_SPENT.has(key) && CAST_SPENT.size >= 12) CAST_SPENT.delete(CAST_SPENT.keys().next().value);
  CAST_SPENT.set(key, spent + v);
  return v;
}
// Its hit points are the server's: here they only show what the server said, less what this page struck and has not been
// answered about yet. It never dies on a page (the server says when a hand breaks); no reward comes from it.
export class TartarusPart extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, boss: true, spawnFx: false });
    this.noExp = true; this._rewarded = true; this.noNight = true; this.cullR = 0; this.rig.root.userData.rbCull = 0;
    this.slot = opts.slot | 0; this.mine = 0; this.sent = 0; this.srv = 1; this.up = false; this.hidden = true; this.struck = 0;
    this.maxHp = 1; this._hp = 1; this.state = 'idle'; this.facing = opts.facing || 0; this.home.set(x, 0, z);
  }
  get hp() { return this._hp; }
  set hp(v) { const d = this._hp - v; if (d > 0 && this.up) { this.mine += this._inHit ? d : Math.min(1, d); this.struck = .25; } this._hp = Math.max(1, v); } // (anything that lowers it outside damage(): 1)
  get dmg() { return 0; } set dmg(v) { this._dmg = v; }
  server(hp, mx, up) { this.srv = hp; this.maxHp = Math.max(1, mx); this.up = up; this.hidden = !up; this._hp = Math.max(1, Math.min(this.maxHp, hp - this.mine - this.sent)); }
  take() { const n = Math.round(this.mine); this.mine = 0; return n; }
  // the blow lands as the game's own (its sound, its effect, its number), worth worthOf (no level rule, no crit, no mark: a fixed count)
  damage(amount, from, o = {}) {
    if (!this.up || this.dead) return false;
    const mk = this.marked; this.marked = 0; this._inHit = true;
    try { return super.damage(worthOf(this.g, o), from, { ...o, stun: 0, stagger: 0, knock: 0, noLevel: true, crit: false, rollTop: false, expect: 0 }); }
    catch (e) { if (!TartarusPart.warned) { TartarusPart.warned = true; console.warn('[tartarus] hit', e); } return false; }
    finally { this.marked = mk; this._inHit = false; }
  }
  die() { /* the server's word alone breaks it */ }
  update(dt) {
    if (this.dead) return;
    this.hitT = Math.max(0, this.hitT - dt); this.struck = Math.max(0, this.struck - dt); this.knock.set(0, 0, 0); this.hop = 0; this.vy = 0; this.state = 'idle'; this.stunT = 0;
    if (this.flashT > 0) this.flashT -= dt;
    if (this._hr) { this._hr.on = false; this._hr.rc = 0; } // (no body of its own to flinch: its body is a bone of the model, arena.js pose)
    for (let i = this.dots.length - 1; i >= 0; i--) { const d = this.dots[i]; d.t -= dt; if (d.t <= 0) this.dots.splice(i, 1); }
    if (this.up) for (const d of dotTicks(this, dt)) { this.hp -= 1; this.g.floatAt?.(this.pos, 1, d.kind === 'burn' ? 'burn' : 'poison', this.T.height); } // (a tick over time: 1, worthOf)
    this.pos.set(this.home.x, this.g.world.ground(this.home.x, this.home.z), this.home.z);
    this.rig.root.position.copy(this.pos);
    this.updateBar();
  }
  updateBar() { super.updateBar(); if (!this.up) this.bar.visible = false; }
}

// ------------------------------------------------------------------ the floor's one shader: warnings, cracks, seals
const VERT = 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
precision mediump float;
#define N ${N_SHAPE}
uniform vec4 A[N]; uniform vec4 B[N]; uniform float uT; uniform float uR; uniform vec3 uCol[4];
varying vec2 vP;
void main() {
  vec2 p = (floor(vP * 5.0) + 0.5) / 5.0;                 // 20 cm cells: the edges stay blocks, as everything in this world
  if (length(p) > uR) discard;
  vec3 col = vec3(0.0); float al = 0.0;
  for (int i = 0; i < N; i++) {
    vec4 a = A[i], b = B[i];
    float ty = floor(b.x / 10.0 + 0.001), ci = b.x - ty * 10.0;
    if (ty < 0.5) continue;
    vec2 d = p - a.xy; float L = length(d), sd = 0.0, grow = 1.0;
    if (ty < 1.5) { sd = L - a.z; grow = L / max(a.z, 0.01); }
    else if (ty < 2.5) { sd = max(a.z - L, L - a.w); grow = (L - a.z) / max(a.w - a.z, 0.01); }
    else {
      vec2 dir = vec2(sin(a.z), cos(a.z)); float along = dot(d, dir), across = abs(d.x * dir.y - d.y * dir.x);
      if (ty < 3.5) { float ang = acos(clamp(along / max(L, 0.001), -1.0, 1.0)); sd = max(L - a.w, (ang - b.w) * max(L, 1.5)); if (L < 1.5) sd = L - 1.5; grow = L / a.w; }
      else { sd = max(max(-along - 1.0, along - a.w), across - b.w * 0.5); grow = along / a.w; }
    }
    if (sd > 0.0) continue;
    float edge = sd > -0.3 ? 1.0 : 0.0;
    float fill = grow < b.y ? 0.46 : 0.17;                 // the warning fills as its blow comes
    float k = b.z * max(edge * 0.95, fill + 0.05 * sin(uT * 9.0));
    vec3 c = ci < 0.5 ? uCol[0] : ci < 1.5 ? uCol[1] : ci < 2.5 ? uCol[2] : uCol[3];
    col = mix(col, c, k / max(al + k, 0.001)); al = max(al, k);
  }
  if (al < 0.02) discard;
  gl_FragColor = vec4(col, al * 0.82);
}`;
function buildOverlay() {
  const R = TT.arenaR + .5, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-R, 0, -R, -R, 0, R, R, 0, R, R, 0, -R], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const A = [], B = []; for (let i = 0; i < N_SHAPE; i++) { A.push(new THREE.Vector4()); B.push(new THREE.Vector4()); }
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { A: { value: A }, B: { value: B }, uT: { value: 0 }, uR: { value: R }, uCol: { value: [new THREE.Color('#ff3a2a'), new THREE.Color('#ffd070'), new THREE.Color('#b07cff'), new THREE.Color('#ff7a22')] } } });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.userData.fx = true; mesh.matrixAutoUpdate = false;
  let n = 0;
  return {
    mesh, begin() { n = 0; },
    // type: 1 circle (p1 r), 2 ring (p1 r0, p2 r1), 3 cone (p1 a, p2 len, p3 half), 4 lane (p1 a, p2 len, p3 w)
    add(type, col, x, z, p1, p2, p3, prog, alpha) { if (n >= N_SHAPE) return; A[n].set(x, z, p1, p2); B[n].set(type * 10 + col, prog, alpha, p3); n++; },
    end(time) { for (let i = n; i < N_SHAPE; i++) B[i].x = 0; mat.uniforms.uT.value = time; mesh.visible = n > 0; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}
// the staging ring on the land as it is (before the land opens): a band on the ground and eight beacons of light, one draw
function buildStaging(g, site) {
  const pos = [], col = [], idx = [], SEG = 72, c0 = new THREE.Color('#ffb040'), c1 = new THREE.Color('#ff5a2a');
  const quad = (a, b, c, d, ca, cb) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (const k of [ca, ca, cb, cb]) col.push(k.r, k.g, k.b); idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); };
  const at = (a, r, up = .14) => { const x = Math.sin(a) * r, z = Math.cos(a) * r; return [x, g.world.ground(site.x + x, site.z + z) + up, z]; };
  for (let s = 0; s < SEG; s++) { const a0 = s / SEG * Math.PI * 2, a1 = (s + 1) / SEG * Math.PI * 2; quad(at(a0, TT.arenaR - .7), at(a0, TT.arenaR), at(a1, TT.arenaR - .7), at(a1, TT.arenaR), c0, c0); }
  const dark = new THREE.Color('#000000');
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .2, p = at(a, TT.arenaR - .35, 0), w = .5, dx = Math.cos(a) * w, dz = -Math.sin(a) * w; quad([p[0] - dx, p[1], p[2] - dz], [p[0] + dx, p[1], p[2] + dz], [p[0] - dx, p[1] + 16, p[2] - dz], [p[0] + dx, p[1] + 16, p[2] + dz], c1, dark); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(site.x, 0, site.z); mesh.userData.fx = true; mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
  return { mesh, mat, dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); } };
}

// ------------------------------------------------------------------ the arena
export function createArena(g, site, o) {
  // the highest ground under the arena (the floor stands LIFT over it)
  let top = -Infinity; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = i * 8.5, z = j * 8.5; if (Math.hypot(x, z) <= 34) top = Math.max(top, T.heightAt(site.x + x, site.z + z)); }
  const H = top + LIFT, deck = deckFor(site, H);
  deck.on = false; deck.k = 0;
  registerTartarusParts(g);
  const A = {
    site, H, deck, model: null, overlay: null, staging: null, parts: [], drops: new Map(), live: [], jDone: -1, time: 0, stage: 'idle', k: 0,
    hk: new Float32Array(TT.hands), hjolt: new Float32Array(TT.hands), sweep: new Float32Array(TT.hands * 3), // (per hand: begun at, lands at, direction)
    fist: [], small: [], prison: [], fi: 0, si: 0, pi: 0, jaw: 0, jawWant: 0, wardK: 0, anchorK: new Float32Array(2), glowK: 1, flashK: 0,
    wide: 1, reviveAt: 0, hookMine: null, sealFails: 0, lastPhase: 0, cast: false, inhaleUntil: 0, quakeT: 0, done: false, env: null, Tm: null, disposed: false,
  };
  for (let i = 0; i < N_FIST; i++) A.fist.push({ x: 0, z: 0, at: -99, hold: 0 });
  for (let i = 0; i < N_SMALL; i++) A.small.push({ x: 0, z: 0, at: -99, hold: 0 });
  for (let i = 0; i < N_PRISON; i++) A.prison.push({ x: 0, z: 0, at: -99, hold: 0 });
  A.env = { n: 1, hands: [], target: null };
  A.Tm = { seed: 0, n: 1, phaseAtS: [0, null, null, null], holdS: TT.phaseHoldS, quietS: [] };
  const P = () => g.player, heroR = () => Math.hypot(P().pos.x - site.x, P().pos.z - site.z);
  const world = (x, z, y = 0) => tmp.set(site.x + x, H + y, site.z + z);

  function build() {
    if (A.model) return;
    const M = A.model = buildTartarus(); M.root.position.set(site.x, H - SINK, site.z); M.root.visible = false; M.root.updateMatrix(); M.root.matrixAutoUpdate = false;
    M.meshStone.frustumCulled = false; M.meshGlow.frustumCulled = false; // (one body round the camera: its own bounds are the whole arena)
    g.scene.add(M.root); g.scene.userData.warm?.(M.root);
    A.overlay = buildOverlay(); A.overlay.mesh.position.set(site.x, H + .07, site.z); A.overlay.mesh.updateMatrix(); A.overlay.mesh.visible = false; g.scene.add(A.overlay.mesh);
    const lvl = g.hero?.level || 1; // (the hands are every page's own level: the level rule would make a level-150 hero miss a level-200 hand; the server's hit points are the same for every level, and worthOf counts every blow alike)
    HAND_SLOTS.forEach((S, i) => A.parts.push(g.spawnEnemy('tartarus_hand', site.x + S.x, site.z + S.z, { level: lvl, slot: i, night: false })));
    ANCHORS.forEach((S, i) => A.parts.push(g.spawnEnemy('tartarus_anchor', site.x + S.x, site.z + S.z, { level: lvl, slot: TT.hands + i, night: false })));
  }
  function stagingOn(on) {
    if (on && !A.staging) { A.staging = buildStaging(g, site); g.scene.add(A.staging.mesh); }
    if (!on && A.staging) { A.staging.dispose(); A.staging = null; }
  }

  // ---- this page's hero and the ring
  function push(cx, cz, r, inside) { // keep her inside (or outside) a circle of the arena's metres
    const p = P().pos, dx = p.x - site.x - cx, dz = p.z - site.z - cz, d = Math.hypot(dx, dz);
    if (inside ? d <= r : d >= r) return false;
    const k = d > .001 ? r / d : 1; p.x = site.x + cx + (d > .001 ? dx * k : r); p.z = site.z + cz + dz * k; p.y = g.world.ground(p.x, p.z); return true;
  }
  function castOut() { // one who was not chosen: out past the wrists, never under the head
    const p = P().pos; let a = Math.atan2(p.x - site.x, p.z - site.z); const da = Math.atan2(Math.sin(a - MOUTH_A), Math.cos(a - MOUTH_A));
    if (Math.abs(da) < 1.15) a = MOUTH_A + (da < 0 ? -1.15 : 1.15);
    g.fx?.spawn?.(tmp.set(p.x, p.y + 1, p.z), 18, { colors: ['#b07cff', '#6b5d68', '#2a2530'], speed: 5, life: .6, gravity: 6, size: .12 });
    p.x = site.x + Math.sin(a) * TT.outR; p.z = site.z + Math.cos(a) * TT.outR; p.y = g.world.ground(p.x, p.z); P().snapGround?.();
    g.fx?.spawn?.(tmp.set(p.x, p.y + 1, p.z), 14, { colors: ['#b07cff', '#ffffff'], speed: 3, life: .5, size: .1 });
    g.ui?.toast?.(t(TX.castOut), 6000); sfx('quake_slam');
  }
  function confine(S) {
    const p = P(); if (!p || g.world.realm) return;
    const r = heroR(); if (r > 90) return;
    { const gy = g.world.ground(p.pos.x, p.pos.z); if (!p.flying && !p.boat && Math.abs(p.pos.y - gy) > .002) p.pos.y = gy; } // (the floor moves under one who stands still: the game only finds her ground when she walks)
    if (S.stage === 'restore') return;
    if (S.chosen) {
      push(0, 0, TT.arenaR - .7, true); push(MAW.x, MAW.z, MAW.r + 1, false);
      for (let i = 0; i < TT.hands; i++) if (A.hk[i] > .5) push(HAND_SLOTS[i].x, HAND_SLOTS[i].z, 2.2, false);
      for (let i = 0; i < 2; i++) if (A.anchorK[i] > .5) push(ANCHORS[i].x, ANCHORS[i].z, 1.9, false);
      for (const q of A.prison) if (A.time - q.at > 0 && A.time - q.at < q.hold) push(q.x, q.z, PARTS.prison.r, false);
    } else {
      if (r < TT.barrierR + 1.3) { if (!A.cast && r < TT.barrierR - 1) { A.cast = true; castOut(); } else push(0, 0, TT.barrierR + 1.3, false); }
      push(HEAD.x, HEAD.z, 19, false);
    }
  }
  // a fall inside the arena is not the world's death (no grave, no penalty): she lies, and rises at the near edge
  const hook = () => { A.reviveAt = A.now + TT.reviveS * 1000; g.ui?.toast?.(t(TX.fallen), TT.reviveS * 1000); };
  function deaths(S) {
    const fighting = S.chosen && (S.stage === 'fight' || S.stage === 'erupt');
    if (fighting && !g.deathHook && !P().dead) { g.deathHook = hook; A.hookMine = hook; }
    if (!fighting && A.hookMine && g.deathHook === A.hookMine) { g.deathHook = null; A.hookMine = null; }
    if (P().dead && A.reviveAt > 0 && (S.now >= A.reviveAt || !fighting)) revive();
  }
  function revive() {
    const p = P(); A.reviveAt = 0; if (!p.dead) return;
    p.dead = false; if (g.hero) g.hero.hp = Math.max(1, Math.round(g.hero.maxHp * .5)); p.inv = 3;
    p.pos.x = site.x + REVIVE.x; p.pos.z = site.z + REVIVE.z; p.snapGround?.();
    g.fx?.spawn?.(tmp.set(p.pos.x, p.pos.y + 1, p.pos.z), 20, { colors: ['#ffd070', '#ffffff'], speed: 3, life: .7, gravity: -2, size: .1 });
  }
  function hurt(frac, x, z, tick) {
    const p = P(), Hh = g.hero; if (!p || p.dead || !Hh) return;
    p.damage(Math.max(1, frac * Hh.maxHp), world(x, z), tick ? { ground: true, tick: true } : { ground: true });
  }

  // ---- the land's blows: worked out of the seed (core.js attacksAt), drawn and judged here
  function targetOf(i) {
    const R = A.view?.roster; if (!R || !R[i]) return null; const id = R[i].id;
    if (id === o.me()) { const p = P().pos; return { x: p.x - site.x, z: p.z - site.z }; }
    const q = o.players?.().get?.(id); if (!q || !Number.isFinite(q.x)) return null;
    const x = q.x - site.x, z = q.z - site.z; return Math.hypot(x, z) < TT.arenaR + 2 ? { x, z } : null;
  }
  A.env.target = targetOf;
  function begin(At) {
    for (const s of resolve(At, A.env)) {
      s.t0 = At.t0; s.app = At.t0 + (s.from || 0); s.land = At.t0 + s.at; s.done = false; s.fixed = s.follow == null; s.nextTick = s.land; s.end = s.until != null ? At.t0 + s.until : s.land;
      A.live.push(s);
      if (s.fx === 'sweep') { A.sweep[s.hand * 3] = s.app; A.sweep[s.hand * 3 + 1] = s.land; A.sweep[s.hand * 3 + 2] = s.a; }
      if (s.fx === 'inhale') A.inhaleUntil = s.end;
    }
  }
  function land(s, S) {
    const mine = S.chosen && !P().dead, p = P().pos, hx = p.x - site.x, hz = p.z - site.z;
    if (mine && inShape(s, hx, hz)) hurt(s.frac, s.x, s.z, false);
    const near = heroR() < 70;
    if (s.fx === 'slam') { const q = A.fist[A.fi = (A.fi + 1) % N_FIST]; q.x = s.x; q.z = s.z; q.at = A.time; q.hold = 1.1; if (near) { g.shake?.(.5); sfx('quake_slam'); } g.fx?.spawn?.(world(s.x, s.z, .6), 22, { colors: ['#6b5d68', '#ff7a22', '#2a2530'], speed: 7, life: .7, gravity: 12, size: .16 }); }
    else if (s.fx === 'finger') { const q = A.small[A.si = (A.si + 1) % N_SMALL]; q.x = s.x; q.z = s.z; q.at = A.time; q.hold = .8; g.fx?.spawn?.(world(s.x, s.z, .4), 6, { colors: ['#b07cff', '#6b5d68'], speed: 4, life: .4, gravity: 8, size: .1 }); }
    else if (s.fx === 'pillar') { const q = A.prison[A.pi = (A.pi + 1) % N_PRISON]; q.x = s.x; q.z = s.z; q.at = A.time; q.hold = s.hold || 10; if (near) g.shake?.(.25); g.fx?.spawn?.(world(s.x, s.z, .5), 10, { colors: ['#6b5d68', '#2a2530'], speed: 5, life: .5, gravity: 10, size: .14 }); }
    else if (s.fx === 'sweep') { if (near) { g.shake?.(.4); sfx('quake_wave'); } }
    else if (s.fx === 'fault') { if (near) g.shake?.(.22); for (let k = 1; k <= 5; k++) g.fx?.spawn?.(world(s.x + Math.sin(s.a) * k * 8, s.z + Math.cos(s.a) * k * 8, .3), 5, { colors: ['#ff7a22', '#ffd070', '#b3201c'], speed: 5, life: .5, gravity: 5, size: .12 }); }
    else if (s.fx === 'burst') { g.fx?.spawn?.(world(s.x, s.z, .3), 14, { colors: ['#ff7a22', '#ffd070', '#6b5d68'], speed: 6, life: .5, gravity: 9, size: .13 }); if (near) g.shake?.(.2); }
    else if (s.fx === 'pulse') { if (near) { g.shake?.(.6); g.flash?.(.18, '#ff5a2a'); sfx('quake_wave'); } A.flashK = 1; }
    else if (s.fx === 'ring') { if (near) g.shake?.(.2); }
  }
  function attacks(dt, S) {
    const v = S.view, tF = (S.now - v.fight_at) / 1000, Tm = A.Tm, f0 = v.fight_at / 1000;
    Tm.seed = v.seed; Tm.n = Math.max(1, v.n | 0);
    for (let i = 0; i < 4; i++) Tm.phaseAtS[i] = i === 0 ? 0 : v.phase_at?.[i] == null ? null : v.phase_at[i] - f0;
    if (v.seal) { if (Tm.quietS.length !== v.seal.fails + 1) { Tm.quietS.length = 0; for (let k = 1; k <= v.seal.fails + 1; k++) { const w = v.seal.at / 1000 - f0 + k * TT.seal.windowS; Tm.quietS.push([w - 3, w + TT.seal.restS]); } } } else if (Tm.quietS.length) Tm.quietS.length = 0;
    A.env.n = Tm.n; A.env.hands = v.active?.length ? v.active : A.env.hands;
    const j1 = Math.floor(tF); if (A.jDone < j1 - 8) A.jDone = j1 - 8;
    if (S.stage === 'fight') while (A.jDone < j1) { A.jDone++; if (A.jDone >= 0) for (const At of attacksAt(Tm, A.jDone)) begin(At); }
    // the shapes that are out: follow, land, tick, go
    const p = P().pos, hx = p.x - site.x, hz = p.z - site.z, mine = S.chosen && !P().dead;
    for (let i = A.live.length - 1; i >= 0; i--) {
      const s = A.live[i];
      if (tF < s.app) continue;
      if (!s.fixed) { const q = targetOf(s.follow) || s.fallback; s.x = q.x; s.z = q.z; s.fixed = true; }
      if (!s.done && tF >= s.land) { s.done = true; if (tF - s.land < 2) land(s, S); }
      if (s.tick && s.done && tF < s.end) {
        if (tF >= s.nextTick) { s.nextTick += s.tick; if (mine && inShape(s, hx, hz)) hurt(s.frac, s.x, s.z, true); }
        if (mine && s.pull) { const dx = MAW.x - hx, dz = MAW.z - hz, d = Math.hypot(dx, dz) || 1, sp = (s.pull[0] + (s.pull[1] - s.pull[0]) * Math.max(0, 1 - d / 40)) * dt; p.x += dx / d * sp; p.z += dz / d * sp; }
      }
      if (tF >= s.end + (s.fx === 'ring' ? 0 : .12)) A.live.splice(i, 1);
    }
    return tF;
  }
  function draw(S, tF) {
    const O = A.overlay; O.begin();
    const fight = S.stage === 'fight', v = S.view;
    if (S.stage === 'erupt' || fight || S.stage === 'reward') { // the cracks that run from the maw: more of them, hotter, by the phase
      const n = S.stage === 'erupt' ? 2 : 3 + (v.phase | 0) * 2, al = S.stage === 'reward' ? .12 : .2 + (v.phase | 0) * .06;
      for (let k = 0; k < n; k++) { const a = MOUTH_A + Math.PI + (k - (n - 1) / 2) * (2.3 / n); O.add(4, COL.fire, MAW.x, MAW.z, Math.atan2(Math.sin(a) * 12 - MAW.x, Math.cos(a) * 12 - MAW.z), 30 + (k % 3) * 9, .5, 1, al); }
    }
    if (fight) {
      for (const s of A.live) {
        if (tF < s.app || !s.fixed) continue;
        const prog = s.done ? 1 : (tF - s.app) / Math.max(.1, s.land - s.app), al = s.done && !s.tick ? .5 : 1, c = s.fx === 'finger' || s.fx === 'pillar' ? COL.violet : COL.red;
        if (s.s === 'c') O.add(1, c, s.x, s.z, s.r, 0, 0, prog, al);
        else if (s.s === 'r') O.add(2, c, s.x, s.z, s.r0, s.r1, 0, prog, al);
        else if (s.s === 'o') O.add(3, c, s.x, s.z, s.a, s.len, s.half, prog, al);
        else O.add(4, c, s.x, s.z, s.a, s.len, s.w, prog, al);
      }
      if (v.shield?.up) for (let i = 0; i < 2; i++) if (v.shield.a[i] > 0) O.add(2, COL.violet, ANCHORS[i].x, ANCHORS[i].z, 2.4, 3.1, 0, 1, .8); // the anchors to break
      if (v.seal) for (const i of v.active || []) O.add(2, COL.gold, HAND_SLOTS[i].x, HAND_SLOTS[i].z, 3, 3.7, 0, 1, .9);                 // the Final Seal: these hands
    }
    if (S.stage === 'reward') for (const d of A.drops.values()) if (!d.gone) O.add(2, COL.gold, d.x, d.z, .9, 1.4, 0, 1, .9);
    O.end(A.time);
  }

  // ---- the body: every bone from the stage, the server's view and the clock
  function pose(dt, S, tF) {
    const M = A.model, B = M.bones, ix = M.ix, v = S.view, st = S.stage, tm = A.time;
    const e = st === 'erupt' ? (S.now - v.lock_at) / 1000 : st === 'fight' || st === 'reward' ? 99 : 0;
    const closing = st === 'restore' ? ramp((S.now - A.closeAt) / 1000, 0, TT.restoreS - 2) : 0;
    const up = (a, b) => (st === 'restore' ? 1 - closing : ramp(e, a, b));
    A.k = up(3, 9); deck.k = A.k; deck.on = A.k > 0 && st !== 'over';
    M.root.position.y = H - (1 - A.k) * SINK; M.root.updateMatrix(); M.root.visible = A.k > 0;
    A.overlay.mesh.position.y = M.root.position.y + .07; A.overlay.mesh.updateMatrix();
    B[ix.head].pos.y = -(1 - up(5, 12.5)) * 36;
    for (let i = 0; i < ix.pillars.length; i++) B[ix.pillars[i]].pos.y = -(1 - up(8 + (i % 5) * .35, 11 + (i % 5) * .35)) * 14;
    // the jaw: breathing; wide for the inhalation, a pulse and the roar of a new phase; shut when sealed
    const sealed = st === 'reward', inhaling = st === 'fight' && tF < A.inhaleUntil;
    A.jawWant = sealed ? 0 : inhaling ? .62 : A.roarT > tm ? .5 : st === 'erupt' && e > 11 ? .45 : .1 + Math.sin(tm * .9) * .035;
    A.jaw += (A.jawWant - A.jaw) * Math.min(1, dt * 4); B[ix.jaw].rx = -A.jaw;
    // the hands: up or under by the server's word; idle fingers; a sweep; a jolt when struck
    for (let i = 0; i < TT.hands; i++) {
      const hand = ix.hands[i], R = B[hand.root], part = A.parts[i], want = (st === 'fight' || (st === 'erupt' && e > 11.5)) && (st === 'erupt' ? i < 3 : !!v.active && v.active.indexOf(i) >= 0) ? 1 : 0;
      A.hk[i] += (want - A.hk[i]) * Math.min(1, dt * (want ? 1.6 : 2.4));
      if (part?.struck > 0 && A.hjolt[i] <= 0) A.hjolt[i] = .18; A.hjolt[i] = Math.max(0, A.hjolt[i] - dt);
      R.pos.y = -(1 - ease(A.hk[i])) * 13; R.pos.x = A.hjolt[i] > 0 ? Math.sin(tm * 90 + i) * .12 : 0;
      let rx = Math.sin(tm * .7 + i * 1.7) * .04, ry = 0, curl = .18 + Math.sin(tm * 1.3 + i) * .1 + (1 - A.hk[i]) * .9;
      const s0 = A.sweep[i * 3], s1 = A.sweep[i * 3 + 1];
      if (st === 'fight' && tF >= s0 && tF < s1 + 1.3) { // the Grasping Sweep: it leans back and turns, falls flat along its wedge, and gets up
        const dir = A.sweep[i * 3 + 2] - hand.yaw, turn = Math.atan2(Math.sin(dir), Math.cos(dir));
        if (tF < s1) { const w = ease((tF - s0) / Math.max(.2, s1 - s0 - .14)); rx = -.32 * w; ry = turn * w; curl = .05; if (tF > s1 - .14) rx = -.32 + 1.72 * ((tF - (s1 - .14)) / .14); }
        else { const w = ease((tF - s1 - .35) / .95); rx = 1.4 * (1 - w); ry = turn * (1 - w); curl = .05; }
      }
      R.rx = rx; R.ry = ry;
      for (let f = 0; f < 5; f++) { const F = hand.fingers[f], c = f === 4 ? curl * .6 : curl + Math.sin(tm * 1.9 + f + i) * .04; B[F[0]].rx = c; B[F[1]].rx = c * 1.25; }
    }
    // the Chains of Erebus: the runes round every wrist, the two anchors
    A.wardK += ((st === 'fight' && v.shield?.up ? 1 : 0) - A.wardK) * Math.min(1, dt * 3); B[ix.ward].pos.y = -(1 - ease(A.wardK)) * 4.2 + Math.sin(tm * 3) * .12; B[ix.ward].s = .001 + A.wardK;
    for (let i = 0; i < 2; i++) { const w = st === 'fight' && v.shield?.up && v.shield.a[i] > 0 ? 1 : 0; A.anchorK[i] += (w - A.anchorK[i]) * Math.min(1, dt * 2.5); B[ix.anchors[i]].pos.y = -(1 - ease(A.anchorK[i])) * 16; }
    // the pools: a fist that bursts out of the floor, small hands, the prison's pillars
    const pool = (list, idx, rise, depth) => { for (let i = 0; i < list.length; i++) { const q = list[i], b = B[idx[i]], a = tm - q.at; let k = 0; if (a >= 0 && a < q.hold + .6) k = a < rise ? a / rise : a < q.hold ? 1 : 1 - (a - q.hold) / .6; b.pos.set(q.x, -(1 - ease(k)) * depth - (k <= 0 ? 30 : 0), q.z); } };
    pool(A.fist, ix.fists, .12, 10); pool(A.small, ix.smalls, .1, 5); pool(A.prison, ix.prisons, .25, 9);
    // the fire in it: a slow pulse, brighter by the phase, a flare at a pulse and a new phase, embers when sealed
    A.flashK = Math.max(0, A.flashK - dt * 1.6);
    const want = sealed ? .28 : st === 'restore' ? .2 : .78 + (v.phase | 0) * .07 + Math.sin(tm * 2.2) * .1 + A.flashK * .5;
    A.glowK += (want - A.glowK) * Math.min(1, dt * 3); M.glow.color.setScalar(A.glowK);
    M.update();
  }

  function quake(dt, S) { // the land shakes before it opens, and while it rises
    const e = (S.now - S.view.lock_at) / 1000, near = heroR() < 120; if (!near) return;
    A.quakeT -= dt;
    if (A.quakeT <= 0) {
      A.quakeT = e < 3 ? .5 : .32; g.shake?.(e < 3 ? .2 + e * .08 : e < 12 ? .5 : .25);
      const a = Math.random() * Math.PI * 2, r = Math.random() * 30;
      g.fx?.spawn?.(tmp.set(site.x + Math.sin(a) * r, g.world.ground(site.x + Math.sin(a) * r, site.z + Math.cos(a) * r) + .4, site.z + Math.cos(a) * r), 10, { colors: ['#6b5d68', '#ff7a22', '#2a2530', '#8a7a5a'], speed: 7, life: .8, gravity: 10, size: .16 });
    }
    if (!A.q1 && e >= 0) { A.q1 = true; sfx('rise_quake'); }
    if (!A.q2 && e >= 3) { A.q2 = true; sfx('quake_lift'); g.flash?.(.2, '#ff7a22'); }
    if (!A.q3 && e >= 11.5) { A.q3 = true; sfx('boss_roar'); g.shake?.(.8); A.roarT = A.time + 2.2; }
  }

  // ---- the premium drops (after the seal): the game's own ground drops to look at; the server says who took which
  function drops(S) {
    const v = S.view; if (!v.premium) return;
    for (const d of v.premium) {
      let L = A.drops.get(d.slot);
      if (!L && !d.taken) {
        const q = premiumSpot(v.seed, d.slot, v.premium.length), x = site.x + q.x, z = site.z + q.z, n0 = g.pickups.length;
        try { g.dropLoot(d.item, d.n, x, z, true); } catch { /* no model: the gold seal on the floor marks it */ }
        const pk = g.pickups.length > n0 ? g.pickups[g.pickups.length - 1] : null;
        L = { slot: d.slot, x: q.x, z: q.z, pk, gone: false, asked: 0 }; A.drops.set(d.slot, L);
        if (pk) { // (its own update would hand the item over on this page's word: here it only lies and turns)
          pk.pos.x = x; pk.pos.z = z; pk.tartarus = L;
          pk.update = function (dt) { this.t += dt; if (this.model) { this.model.position.y = .45 + Math.sin(this.t * 3) * .1; this.model.rotation.y += dt * 2; } if (L.gone) { this.root.removeFromParent(); return false; } return true; };
        }
      }
      if (L && d.taken) L.gone = true;
      if (L && !L.gone && S.chosen && !v.me?.premium && !P().dead && A.time > L.asked) {
        const p = P().pos; if (Math.hypot(p.x - site.x - L.x, p.z - site.z - L.z) < 1.5) { L.asked = A.time + 1.5; o.grab?.(d.slot); }
      }
    }
  }

  A.update = (dt, S) => {
    if (A.disposed) return;
    A.time += dt; A.now = S.now; A.view = S.view; const st = S.stage, v = S.view, near = heroR() < 420 && !g.world.realm;
    if (st !== A.stage) {
      if (st === 'erupt') { A.cast = false; A.q1 = A.q2 = A.q3 = false; }
      if (st === 'fight' && A.stage !== 'fight') { A.jDone = -1; A.live.length = 0; A.lastPhase = v.phase | 0; A.sealFails = v.seal?.fails | 0; }
      if (st === 'restore') { A.closeAt = S.now; A.live.length = 0; if (near) sfx('quake_wave'); }
      if (st === 'reward' && near) { g.flash?.(.3, '#ffd070'); g.shake?.(.7); sfx('quake_slam'); A.live.length = 0; }
      A.stage = st;
    }
    stagingOn((st === 'announced' || st === 'lock') && near);
    if (A.staging) A.staging.mat.opacity = .55 + Math.sin(A.time * 3) * .25;
    if (st === 'announced' || st === 'lock' || st === 'idle' || st === 'over') { if (st === 'lock' && near) build(); if (A.model && st !== 'lock') { A.model.root.visible = false; A.overlay.mesh.visible = false; } deck.on = false; return; }
    if (!near) { if (A.model) { A.model.root.visible = false; A.overlay.mesh.visible = false; } deck.on = st !== 'restore'; deck.k = 1; return; }
    build();
    for (let i = 0; i < A.parts.length; i++) { // the server's hit points onto the things she strikes
      const part = A.parts[i];
      if (i < TT.hands) { const h = v.hands?.[i]; part.server(h ? h.hp : 1, h ? h.mx : 1, st === 'fight' && !!h && (v.active || []).includes(i) && !(v.shield?.up)); }
      else { const k = i - TT.hands; part.server(v.shield?.a?.[k] ?? 0, v.shield?.mx || 1, st === 'fight' && !!v.shield?.up && v.shield.a[k] > 0); }
    }
    if (st === 'erupt') quake(dt, S);
    let tF = -1;
    if (st === 'fight') {
      tF = attacks(dt, S);
      if ((v.phase | 0) !== A.lastPhase) { A.lastPhase = v.phase | 0; A.roarT = A.time + 2.4; A.flashK = 1; g.shake?.(.7); g.flash?.(.22, '#ff7a22'); sfx('boss_roar'); }
      if (v.seal && v.seal.fails > A.sealFails) { // One Breath from Oblivion: a seal window missed
        A.sealFails = v.seal.fails; g.flash?.(.5, '#b3201c'); g.shake?.(1); sfx('quake_wave'); A.flashK = 1;
        if (S.chosen && !P().dead && g.hero) { g.hero.hp = Math.min(g.hero.hp, 1); g.floatAt?.(P().pos, t(TX.oblivion), 'crit', 2.6); }
      }
    }
    pose(dt, S, tF); draw(S, tF);
    if (st === 'reward') drops(S);
    if (st === 'erupt' || st === 'fight' || st === 'reward' || st === 'restore') confine(S);
    // the follow camera steps back to take the arena in, as for a colossus or a cave's boss (main.js cameraInput reads g.camWide)
    A.wide += ((heroR() < 62 && st !== 'restore' ? WIDE : 1) - A.wide) * (1 - Math.exp(-1.6 * dt)); if (A.wide > 1.002) g.camWide = Math.max(g.camWide || 1, A.wide);
    deaths(S);
  };
  // my damage since the last report: [[slot, n]] (index.js sends it, then calls answered)
  A.takeHits = () => { let out = null; for (const p of A.parts) if (p.mine >= 1) { const n = p.take(); p.sent += n; (out ||= []).push([p.slot, n]); } return out; };
  A.answered = (slot, n) => { const p = A.parts[slot]; if (p) p.sent = Math.max(0, p.sent - n); };
  A.heroIn = () => heroR() <= TT.arenaR;
  A.heroAt = () => ({ x: P().pos.x, z: P().pos.z });
  A.dispose = () => {
    if (A.disposed) return; A.disposed = true;
    deck.on = false; deck.k = 0;
    if (A.hookMine && g.deathHook === A.hookMine) g.deathHook = null;
    if (P()?.dead && A.reviveAt > 0) revive();
    for (const p of A.parts) { try { p.dispose(); } catch { /* gone already */ } }
    if (A.parts.length) g.enemies = g.enemies.filter((e) => !A.parts.includes(e));
    A.parts.length = 0;
    for (const d of A.drops.values()) d.gone = true; A.drops.clear();
    stagingOn(false); A.overlay?.dispose(); A.model?.dispose(); A.model = null; A.overlay = null; A.live.length = 0;
    const p = P(); if (p && !g.world.realm && heroR() < SKIRT[SKIRT.length - 1][0] + 2) p.snapGround?.();
  };
  return A;
}
