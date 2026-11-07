// BETA ONLINE: what other players' skills and ranged blows look like to me (Roy 3.11: "you don't see the VFX of skills on
// other people, only the character's animation"). Their pose already plays (avatars.js); this adds the light.
// A cast comes in as the act [n, 'k', skillId, dx, dz, pose, dur] of their signed position message (realtime.js queueSkill):
// the skill's id, where their target stood relative to them (0, 0: none) and the pose. A ranged basic blow (a bow's arrow, a
// wand's or staff's orb) comes with their 'a' act and the weapon they hold.
// VISUAL ONLY, and generic: nothing of the skill's own code runs here (the job packs touch the local hero, allies and
// cooldowns, so replaying them for someone else's cast could heal or buff me). The look is worked out from the skill's data
// (SKILLS: colour, anim, range, radius, catalog tgt) as one of a few shapes: projectile, line, slash arc, burst on the target,
// ring round them, bolt to the target, dash streak, aura. No damage, no cooldown, no mana, no monsters touched: their hits show
// as the monsters' synced HP and hit-react.
// Perf: every piece is taken from fixed pools (no allocation per frame), ~5 particles a piece at most; a cast further than
// RFX.range m, off screen (and not close), or over the rate caps (per player and overall) is dropped; sounds are quiet, fall off
// with distance and are capped a second.
import * as THREE from '../three.module.min.js';
import { SKILLS, WEAPONS, forgedWeapon } from '../weapons.js';
import { audio } from '../audio.js';
import { POSES } from '../models.js';
import { STYLE } from '../entities.js'; // (Roy 07.11: a melee blow's hit frame, for its swing arc)

export const RFX = { range: 45, near: 10, perPlayerGap: 110, perSecond: 8, soundsPerSecond: 4, ring: 16, arc: 8, orb: 18, bar: 14, pillar: 8, maxPieces: 40 };
const PI = Math.PI;
const GEO = {};
const geo = (k) => GEO[k] || (GEO[k] = k === 'ring' ? new THREE.RingGeometry(.8, 1, 28).rotateX(-PI / 2)
  : k === 'arc' ? new THREE.RingGeometry(.55, 1, 18, 1, -.95, 1.9).rotateX(-PI / 2)
  : k === 'orb' ? new THREE.SphereGeometry(.5, 8, 6)
  : k === 'bar' ? new THREE.BoxGeometry(1, 1, 1)
  : new THREE.CylinderGeometry(1, 1, 1, 16, 1, true));

// the shape of a skill, from its data
export function shapeOf(s) {
  const cat = s.cat || {}, tgt = s.tgt || cat.tgt || '', anim = s.anim || '', range = s.range || cat.range || 0, radius = s.radius || cat.radius || 0;
  if (tgt) {
    if (tgt === 'proj') return 'proj';
    if (tgt === 'line') return 'line';
    if (tgt === 'melee' || tgt === 'cone') return 'arc';
    if (tgt === 'point') return 'burst';
    if (tgt === 'around') return 'ring';
    if (tgt === 'mark' || tgt === 'tether' || tgt === 'chain') return 'bolt';
    if (tgt === 'dash' || tgt === 'leap') return 'dash';
    return 'aura';
  }
  if (anim === 'dash' || anim === 'charge') return 'dash';
  if (anim === 'fireball' || anim === 'throw' || anim === 'bowshot') return range > 0 ? 'proj' : 'aura';
  if (anim === 'whirl' || anim === 'sweep' || anim === 'flurry' || anim === 'smash' || anim === 'slam') return radius ? 'ring' : 'arc';
  if (anim === 'thunder' || anim === 'quake' || anim === 'gaze' || anim === 'wave' || anim === 'ult') return radius ? 'burst' : 'ring';
  if (anim === 'heal' || anim === 'aegis' || anim === 'fate' || anim === 'rise' || anim === 'prophecy' || anim === 'summon' || anim === 'fog') return 'aura';
  if (anim === 'cast') return range > 0 && !radius ? 'proj' : radius ? 'burst' : 'aura';
  return 'ring';
}
const SOUND = { proj: ['proj_cast', 'magic'], line: ['proj_cast', 'magic'], arc: ['swing3', 'swing'], burst: ['fire_boom', 'magic'], ring: ['whirl_start', 'magic'], bolt: ['magic', 'proj_cast'], dash: ['dash_zip', 'swing'], aura: ['heal_bloom', 'magic'] };

export function createRemoteFx(g, rt, avatars) {
  const pools = { ring: [], arc: [], orb: [], bar: [], pillar: [] };
  const live = []; let liveN = 0; // pieces in use (an array, compacted in place)
  let built = false;
  const tv = new THREE.Vector3();
  function build() {
    if (built) return; built = true;
    for (const k of Object.keys(pools)) {
      for (let i = 0; i < RFX[k]; i++) {
        const m = new THREE.Mesh(geo(k), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
        m.visible = false; m.frustumCulled = false; m.renderOrder = 5; m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = true;
        g.scene.add(m);
        pools[k].push({ m, kind: k, on: false, t: 0, life: 1, delay: 0, vx: 0, vz: 0, vy: 0, r0: 1, r1: 1, h: 1, op: .85, burst: 0, color: '#ffffff' });
      }
    }
  }
  // take a piece from a pool (null when all are busy or the global cap is reached: the effect is simply less)
  function take(kind, color, x, y, z, life, delay = 0) {
    if (liveN >= RFX.maxPieces) return null;
    const P = pools[kind]; let p = null;
    for (let i = 0; i < P.length; i++) if (!P[i].on) { p = P[i]; break; }
    if (!p) return null;
    p.on = true; p.t = 0; p.life = life; p.delay = delay; p.vx = p.vz = p.vy = 0; p.burst = 0; p.op = .85; p.h = 1; p.r0 = p.r1 = 1;
    if (p.color !== color) { p.color = color; p.m.material.color.set(color); }
    p.m.position.set(x, y, z); p.m.rotation.set(0, 0, 0); p.m.scale.set(1, 1, 1); p.m.material.opacity = 0; p.m.visible = false;
    live[liveN++] = p;
    return p;
  }
  function burstAt(x, y, z, color, n) {
    if (!g.fx?.spawn) return;
    tv.set(x, y, z); g.fx.spawn(tv, n, { colors: [color, '#ffffff'], speed: 2.2, life: .35, gravity: 0, size: .1 });
  }
  const ring = (c, x, y, z, r0, r1, life, delay = 0, op = .85) => { const p = take('ring', c, x, y + .08, z, life, delay); if (p) { p.r0 = r0; p.r1 = r1; p.op = op; } return p; };
  const aura = (c, x, y, z, r, h, life, delay = 0) => { const p = take('pillar', c, x, y, z, life, delay); if (p) { p.r0 = r; p.h = h; p.op = .5; } return p; };
  function orb(c, x, y, z, dx, dz, speed, life, size, delay = 0, burst = 0) {
    const p = take('orb', c, x, y, z, life, delay); if (!p) return null;
    p.vx = dx * speed; p.vz = dz * speed; p.r0 = size; p.burst = burst; p.op = .95; return p;
  }
  // a thin box from (x,z) along facing f for len metres: a beam, a slash line, a streak, an arrow when it moves
  function bar(c, x, y, z, f, len, w, life, delay = 0, speed = 0, burst = 0) {
    const p = take('bar', c, x + Math.sin(f) * len / 2, y, z + Math.cos(f) * len / 2, life, delay); if (!p) return null;
    p.m.rotation.y = f; p.r0 = w; p.r1 = len; p.vx = Math.sin(f) * speed; p.vz = Math.cos(f) * speed; p.burst = burst; p.op = speed ? .95 : .7; return p;
  }
  function arc(c, x, y, z, f, r, life, delay = 0) {
    const p = take('arc', c, x, y + .9, z, life, delay); if (p) { p.m.rotation.y = PI / 2 - f; p.r0 = r; p.op = .8; } return p;
  }

  let secT = 0, secN = 0, sndN = 0; const lastBy = new Map();
  function gate(cid, a) {
    const me = g.player; if (!me || !a?.shown) return null;
    const now = performance.now();
    if (now - secT > 1000) { secT = now; secN = 0; sndN = 0; }
    if (secN >= RFX.perSecond) return null;
    if (now - (lastBy.get(cid) || -1e9) < RFX.perPlayerGap) return null;
    const d = Math.hypot(a.x - me.pos.x, a.z - me.pos.z);
    if (d > RFX.range) return null;
    if (d > RFX.near) { // off screen: not drawn
      const cam = g.R?.camera; if (cam) { tv.set(a.x, a.y + 1, a.z).project(cam); if (tv.z > 1 || Math.abs(tv.x) > 1.4 || Math.abs(tv.y) > 1.4) return null; }
    }
    secN++; lastBy.set(cid, now);
    return d;
  }
  function sound(shape, d) {
    if (sndN >= RFX.soundsPerSecond) return; sndN++;
    const k = Math.max(0, 1 - d / RFX.range), vol = .55 * k * k; if (vol < .03) return;
    for (const n of SOUND[shape] || []) { if (audio.has && !audio.has(n)) continue; try { audio.sfxPlay(n, { vol }); } catch { /* audio not started */ } return; }
  }

  // their skill: id, where their target stood (dx, dz relative to them; both 0 = none)
  function skill(cid, a, id, dx, dz) {
    const s = typeof id === 'string' && Object.prototype.hasOwnProperty.call(SKILLS, id) ? SKILLS[id] : null;
    if (!s || s.mount || s.switchMain) return false;
    const d = gate(cid, a); if (d == null) return false;
    build();
    const shape = shapeOf(s), c = typeof s.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(s.color) ? s.color : '#ffffff', ult = !!s.ult;
    const x = a.x, y = a.y, z = a.z, hasT = Math.abs(dx) + Math.abs(dz) > .01, tl = Math.hypot(dx, dz);
    const f = hasT ? Math.atan2(dx, dz) : a.ry, fx = Math.sin(f), fz = Math.cos(f);
    const range = Math.min(s.range || s.cat?.range || 8, 22), R = Math.max(1.2, Math.min(s.radius || s.cat?.radius || 3, 14)) * (ult ? 1.15 : 1);
    const tx = hasT ? x + dx : x + fx * Math.min(range, 6), tz = hasT ? z + dz : z + fz * Math.min(range, 6);
    const ty = (g.world?.ground ? g.world.ground(tx, tz) : y);
    const hx = x + fx * .6, hy = y + 1.25, hz = z + fz * .6;
    g.fx2d?.cast(id, { pos: { x, y, z }, facing: f }, { pos: { x: tx, y: ty, z: tz } }, { remote: true }); // the hand-drawn 2D layer (fx2d.js: half its sprites, near the camera only)
    switch (shape) {
      case 'proj': {
        const dist = hasT ? Math.min(tl, range) : range, sp = Math.max(14, Math.min(30, (s.speed || 22)));
        orb(c, hx, hy, hz, fx, fz, sp, dist / sp, .34, 0.05, 6);
        orb(c, hx, hy, hz, fx, fz, sp, dist / sp, .2, 0.09);
        if (ult) ring(c, x, y, z, .4, 2.2, .4);
        break;
      }
      case 'line': {
        const len = Math.min(range, hasT ? Math.max(tl, 4) : range);
        bar(c, x, y + 1.1, z, f, len, .45, .3, .1); bar('#ffffff', x, y + 1.1, z, f, len, .14, .22, .12);
        burstAt(x + fx * len, y + 1, z + fz * len, c, 5);
        break;
      }
      case 'arc': {
        const r = Math.max(1.6, Math.min(s.range || s.cat?.range || 2.6, 5));
        arc(c, x, y, z, f, r, .26, .05); arc('#ffffff', x, y, z, f, r * .85, .2, .1);
        if (ult || (s.hits || 0) > 2) arc(c, x, y, z, f + .35, r, .26, .2);
        burstAt(x + fx * r * .7, y + 1, z + fz * r * .7, c, 4);
        break;
      }
      case 'burst': {
        ring(c, tx, ty, tz, .3, R, .5, .12); ring('#ffffff', tx, ty, tz, .2, R * .55, .35, .15);
        aura(c, tx, ty, tz, Math.min(R * .5, 3), 3.2, .5, .12);
        burstAt(tx, ty + .6, tz, c, 7);
        if (ult) ring(c, tx, ty, tz, .3, R * 1.3, .7, .3);
        orb(c, x + fx * .6, y + 2.2, z + fz * .6, 0, 0, 0, .14, .5, 0);
        break;
      }
      case 'ring': {
        ring(c, x, y, z, .4, R, .5); ring('#ffffff', x, y, z, .3, R * .7, .35, .1);
        if (ult || (s.hits || 0) > 3) ring(c, x, y, z, .4, R, .5, .25);
        burstAt(x, y + 1, z, c, 5);
        break;
      }
      case 'bolt': {
        const len = hasT ? tl : Math.min(range, 6);
        bar(c, hx, hy, hz, f, len, .22, .26, .04); bar('#ffffff', hx, hy, hz, f, len, .08, .2, .06);
        ring(c, tx, ty, tz, .2, 1.4, .35, .08); burstAt(tx, ty + 1, tz, c, 6);
        break;
      }
      case 'dash': {
        const len = Math.min(s.move || s.range || 6, 14);
        bar(c, x, y + .9, z, f, len, .5, .4, 0); bar('#ffffff', x, y + 1.1, z, f, len, .12, .3, .02);
        ring(c, x, y, z, .3, 1.6, .3); burstAt(x, y + .5, z, c, 4);
        break;
      }
      default: { // aura: a blessing, a heal, a summon
        aura(c, x, y, z, .95, 2.4, .9); ring(c, x, y, z, .3, 1.5, .55); ring('#ffffff', x, y, z, .2, 1, .4, .15);
        burstAt(x, y + .8, z, c, 6);
        if (ult) ring(c, x, y, z, .4, 3.2, .8, .2);
      }
    }
    sound(shape, d);
    return true;
  }

  // their ranged basic blow: a bow's arrow, a wand's or staff's orb, loosed on the hit frame of the move
  // Roy 07.11 (v38: "sometimes you don't see the VFX of the normal attacks"): their MELEE basic blow (a sword, an axe, a
  // spear, a pair, a dagger, a staff's first blows, a bow with no arrows) showed nothing but the pose; now a short swing arc
  // in the weapon's own trail colours, on the move's hit frame (entities.js STYLE), a white one over it on a finisher.
  function basic(cid, a, combo, dur) {
    const w = a?.weapon, W = w ? (WEAPONS[w] || forgedWeapon(w)) : null, style = W?.style;
    const arrow = style === 'bow' || style === 'greatbow', orbW = style === 'wand' || (style === 'staff' && combo === 2);
    if (!arrow && !orbW) {
      if (!W || !style) return false;
      const d = gate(cid, a); if (d == null) return false;
      build();
      const S = STYLE[style], M = S?.steps?.[Math.min(combo, (S?.combos || 1) - 1)], hitAt = M ? M.h[M.h.length - 1][0] : .4, fin = !!S && combo >= S.combos - 1;
      const at = Math.min(.9, Math.max(.02, dur * hitAt)), tr = Array.isArray(W.trail) ? W.trail : ['#ffffff', '#7ff0e2'];
      const r = Math.max(1.6, Math.min((W.reach || 2.3) + .3, 4));
      arc(/^#[0-9a-f]{3,8}$/i.test(tr[1] || '') ? tr[1] : '#7ff0e2', a.x, a.y, a.z, a.ry, r, .22, at);
      if (fin) arc('#ffffff', a.x, a.y, a.z, a.ry, r * .85, .18, at + .03);
      return true;
    }
    const d = gate(cid, a); if (d == null) return false;
    build();
    const f = a.ry, fx = Math.sin(f), fz = Math.cos(f), x = a.x + fx * .55, y = a.y + (arrow ? 1.4 : 1.25), z = a.z + fz * .55;
    const at = Math.min(.9, Math.max(.02, dur * (POSES.DRAW[style]?.[combo] ?? .55))) /* (a bow's loose on their side when it is on theirs: models.js DRAW) */, reach = Math.min(22, (W.reach || (arrow ? 17 : 8)) + 1);
    if (arrow) bar('#e8d8b8', x, y, z, f, .9, .06, reach / 40, at, 40, 3);
    else { const o = orb(W.orbColor || (W.element === 'fire' ? '#ff8a3a' : '#9ff0ff'), x, y, z, fx, fz, 20, reach / 20, combo === 2 ? .4 : .28, at, 6); if (o) o.vy = 0; }
    if (!arrow) sound('proj', d);
    return true;
  }

  function update(dt0) {
    if (!liveN) return;
    for (let i = liveN - 1; i >= 0; i--) {
      const p = live[i], m = p.m; let dt = dt0;
      if (p.delay > 0) { p.delay -= dt; if (p.delay > 0) continue; dt = Math.min(dt, .05); }
      p.t += dt; const k = Math.min(1, p.t / p.life);
      if (!m.visible) m.visible = true;
      switch (p.kind) {
        case 'ring': { const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) * (1 - k)); m.scale.set(r, 1, r); m.material.opacity = p.op * (1 - k); break; }
        case 'arc': { const r = p.r0 * (.85 + .25 * k); m.scale.set(r, 1, r); m.material.opacity = p.op * (1 - k * k); break; }
        case 'pillar': { const h = p.h * Math.min(1, k * 3 + .1); m.scale.set(p.r0 * (1 + k * .3), h, p.r0 * (1 + k * .3)); m.position.y += (k < 1 ? p.h * .35 * dt / p.life : 0); m.material.opacity = p.op * (1 - k); break; }
        case 'orb': { m.position.x += p.vx * dt; m.position.z += p.vz * dt; const s = p.r0 * (1 + .15 * Math.sin(p.t * 30)); m.scale.set(s, s, s); m.material.opacity = p.op * (k > .85 ? (1 - k) / .15 : 1); break; }
        default: { // bar
          if (p.vx || p.vz) { m.position.x += p.vx * dt; m.position.z += p.vz * dt; m.scale.set(p.r0, p.r0, p.r1); m.material.opacity = p.op; }
          else { m.scale.set(p.r0 * (1 - k * .5), p.r0 * (1 - k * .5), p.r1); m.material.opacity = p.op * (1 - k); }
        }
      }
      if (k >= 1) {
        if (p.burst) burstAt(m.position.x, m.position.y, m.position.z, p.color, p.burst);
        p.on = false; m.visible = false; m.material.opacity = 0;
        live[i] = live[--liveN]; live[liveN] = undefined;
      }
    }
  }
  const stats = () => ({ live: liveN, built });
  const kinds = () => { const o = {}; for (let i = 0; i < liveN; i++) o[live[i].kind] = (o[live[i].kind] || 0) + 1; return o; }; // (tests: the live pieces by kind)
  return { skill, basic, update, stats, shapeOf, live: () => liveN, kinds, clear() { for (let i = 0; i < liveN; i++) { const p = live[i]; p.on = false; p.m.visible = false; } liveN = 0; } };
}
