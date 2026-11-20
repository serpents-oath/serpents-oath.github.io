// Round 33 (Roy's monster-ecology spec, sections 9.3, 10, 11): monster-only abilities. Never the player's skills: each move here
// belongs to a body (a ram's trample, a crab's shell, a squid's ink, a heron's wing-gust, a wraith's phase), has its own id, a
// trigger range, a telegraph on the ground for its whole wind-up, active frames (the one moment it can hurt, or the ticks of a
// lingering cloud: each tick its own small share, never the whole sum per tick), a recovery, and a cooldown.
// Two layers:
//  * FEATS: presets for the engine's own move system (entities.js T.feat: slam, spin, boom, breath, gaze, dive, burrow, blink,
//    summon), so a species names 'slam' or 'fire' and gets the existing, tested move with its telegraph.
//  * ABIL: the new moves, run here as the Enemy's 'mab' state (start / step / end), with their telegraphs from projectiles.js.
// A leader (the mini-boss of a group) always gets its species' leader move (meta.lab) on top of its kind's moves.
import * as THREE from '../three.module.min.js';
import { audio } from '../audio.js';
import { capReach, SHOTS } from '../projectiles.js'; // round 43: a volley flies no further than its range and a little over
import { PAT_ABIL, BUFF_ABIL, patStart, patStep, patEnd, buffStep, setZone } from './patterns.js'; // Roy 20.11: the telegraph patterns and self-buffs
const sfx = (n, alt, o) => { try { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); } catch (err) { /* a sound must never stop a move */ } };

const tmp = new THREE.Vector3();
const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };
const lerpAng = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

// ------------------------------------------------------------------ the engine's own moves, as presets (entities.js featStart)
export const FEATS = {
  slam: { kind: 'slam', min: 0, max: 3.2, cd: 7, wind: 1, r: 2.8, mul: 1.3 },
  stomp: { kind: 'slam', min: 0, max: 2.8, cd: 6.5, wind: .85, r: 2.4, mul: 1.15, color: '#c8a070' },
  spin: { kind: 'spin', min: 0, max: 2.6, cd: 6, wind: .55, r: 2.4, mul: .9 },
  burst: { kind: 'boom', min: 0, max: 2.4, cd: 0, cd0: 3, wind: 1.1, r: 2.8, mul: 1.6 },
  fire: { kind: 'breath', min: 1.5, max: 7, cd: 7, wind: .9, len: 6, half: .45, mul: 1.1, burn: .25, colors: ['#ff8a2a', '#ffd04a'] },
  venomSpray: { kind: 'breath', min: 1.5, max: 6.5, cd: 7, wind: .8, len: 5.5, half: .4, mul: .9, snare: [.35, 2], colors: ['#8fe05a', '#c8ff60'], kind2: 'venom' },
  frost: { kind: 'breath', min: 1.5, max: 7, cd: 7.5, wind: .9, len: 6, half: .42, mul: 1, snare: [.5, 2.2], colors: ['#cfefff', '#ffffff'], kind2: 'frost' },
  gaze: { kind: 'gaze', min: 2, max: 9, cd: 9, wind: 1.1, len: 8, half: .32, mul: .8, snare: [.6, 2.4], colors: ['#ff8ad8', '#ffffff'] },
  dive: { kind: 'dive', min: 4, max: 11, cd: 5.5, wind: .8, len: 12, speed: 15, mul: 1.1 },
  burrow: { kind: 'burrow', min: 3.5, max: 14, cd: 8, r: 1.8, mul: 1.2 },
  blink: { kind: 'blink', min: 3, max: 12, cd: 6.5 },
};

// ------------------------------------------------------------------ the new moves
// every move: kind, min/max (range to the target that lets it start), cd (s), wind (telegraph time), act (active window) and rec
// (recovery), and its numbers. mul is a share of the monster's blow (Enemy.dmg) per hit; tick is a share per tick.
export const ABIL = {
  howl: { kind: 'howl', min: 0, max: 18, cd: 16, wind: .8, rec: .5, r: 10, dmg: 1.2, spd: .15, dur: 6, color: '#ffcf4a', anim: 'howl', snd: 'boss_roar' },
  rally: { kind: 'howl', min: 0, max: 18, cd: 15, wind: .8, rec: .5, r: 9, dmg: 1.15, spd: .1, dur: 6, heal: .12, color: '#8fe05a', anim: 'rally', snd: 'boss_roar' },
  shell: { kind: 'shell', min: 0, max: 4, cd: 9, wind: .3, act: 2, rec: .45, k: .15, r: 2.4, mul: 1.25, anim: 'shell' },
  wall: { kind: 'wall', min: 0, max: 8, cd: 12, wind: .5, act: 3, rec: .3, r: 6, k: .2, anim: 'wall' },
  cloud: { kind: 'cloud', min: 1.5, max: 9, cd: 9, wind: .9, rec: .4, r: 2.4, dur: 4, every: .5, tick: .14, slow: .35, colors: ['#8a7a5a', '#c8b890'], anim: 'breath' },
  spores: { kind: 'cloud', min: 0, max: 7, cd: 9, wind: .8, rec: .4, r: 2.6, dur: 4, every: .5, tick: .12, slow: .45, colors: ['#c8ff60', '#8fe05a'], self: true, anim: 'summon' },
  ink: { kind: 'cloud', min: 0, max: 6, cd: 10, wind: .6, rec: .3, r: 3, dur: 3.5, every: .5, tick: .08, slow: .5, colors: ['#1a1418', '#3a3048'], self: true, anim: 'breath' },
  sand: { kind: 'cloud', min: 2, max: 10, cd: 9, wind: .9, rec: .4, r: 2.6, dur: 3.5, every: .5, tick: .1, slow: .4, colors: ['#c8b080', '#e8d8b0'], anim: 'summon' },
  pull: { kind: 'pull', min: 2.4, max: 7, cd: 8, wind: .85, rec: 1.2, len: 7.5, w: 1.4, mul: .8, hold: 1.2, every: .4, tick: .12, anim: 'breath' },
  tongue: { kind: 'pull', min: 2.4, max: 6.5, cd: 7, wind: .7, rec: .6, len: 7, w: 1.1, mul: .7, hold: 0, anim: 'tongue' },
  quake: { kind: 'quake', min: 0, max: 8, cd: 10, wind: 1.1, rec: .6, len: 9, w: 2.2, mul: 1.35, anim: 'slam' },
  gust: { kind: 'gust', min: 0, max: 5.5, cd: 9, wind: .75, rec: .5, len: 6, half: .6, mul: .55, knock: 15, anim: 'roar' },
  drop: { kind: 'drop', min: 3, max: 14, cd: 8, wind: 1.2, rec: .4, r: 1.9, mul: 1.3, anim: 'summon' },
  trample: { kind: 'trample', min: 4, max: 13, cd: 9, wind: .95, rec: .7, len: 14, w: 2.4, mul: 1.5, speed: 17, anim: 'slam' },
  volley: { kind: 'volley', min: 4, max: 13, cd: 9, wind: 1, rec: .4, n: 5, spread: .2, mul: .5, shot: 'sting', anim: 'summon' },
  reinforce: { kind: 'reinforce', min: 0, max: 16, cd: 22, cd0: 4, wind: 1, rec: .6, n: 2, cap: 3, anim: 'rally', snd: 'boss_roar' },
  phase: { kind: 'phase', min: 2, max: 12, cd: 9, wind: .55, out: .7, strike: .75, rec: .5, r: 2.3, mul: 1.4, anim: 'summon' },
};
Object.assign(ABIL, PAT_ABIL, BUFF_ABIL); // (Roy 20.11, species/patterns.js: 'p_<pattern>' and 'b_<buff>'; given to a monster by monsterdb.initEnemy)
export const ABIL_IDS = Object.keys(ABIL), FEAT_IDS = Object.keys(FEATS);

// how far up a monster's moves are open to it: a low-level monster fights plainly (its basic blow, a hop or a lunge), its own
// moves come with level and wits (spec 10); a leader always has its moves
export function abilityLevel(meta) { return Math.max(4, 12 - 2 * (meta?.int || 0)); }

// ------------------------------------------------------------------ runtime
// e.mabs: [{ id, def, cd }] (built by monsterdb.initEnemy); e.mabS: the move under way
export function tryStart(e, d, tp) {
  if (!e.mabs?.length || e.mabS) return false;
  const g = e.g, p = g.player;
  for (const m of e.mabs) {
    if (m.cd > 0) continue;
    const A = m.def; if (d < (A.min ?? 0) || d > (A.max ?? 99)) continue;
    if (A.kind === 'reinforce' && (e.brood ||= []).filter((x) => !x.dead).length >= (A.cap ?? 3)) { m.cd = 4; continue; }
    if (A.kind === 'howl' && !kin(e, A.r).length && !A.heal) { m.cd = 3; continue; }
    if (A.kind === 'trample' && e.flying) { m.cd = 99; continue; }
    start(e, m, tp); return true;
  }
  return false;
}
function kin(e, r) { const out = []; for (const x of e.g.enemies) if (x !== e && !x.dead && !x.hidden && (x.pack === e.pack || x.type === e.type) && Math.hypot(x.pos.x - e.pos.x, x.pos.z - e.pos.z) < r) out.push(x); return out; }
function start(e, m, tp) {
  const g = e.g, A = m.def, a = angTo(e.pos, tp), S = e.mabS = { m, A, t: 0, ph: 'wind', a, hit: false, x: tp.x, z: tp.z };
  const pr = g.proj;
  if (A.kind === 'pull' || A.kind === 'quake' || A.kind === 'trample') S.tele = pr.lane(e.pos.x, e.pos.z, a, A.len, A.w, { end: 'cap' });
  else if (A.kind === 'volley') S.tele = pr.lane(e.pos.x, e.pos.z, a, Math.min(14, capReach(A.max, e.T.ranged?.kind || A.shot)), .8, { end: 'fade', fan: Array.from({ length: A.n }, (_, i) => (i - (A.n - 1) / 2) * A.spread) });
  else if (A.kind === 'gust') S.tele = pr.cone(e.pos.x, e.pos.z, a, A.len, A.half);
  else if (A.kind === 'drop') S.tele = pr.circle(tp.x, tp.z, A.r);
  else if (A.kind === 'cloud') { if (A.self) { S.x = e.pos.x; S.z = e.pos.z; } S.tele = pr.circle(S.x, S.z, A.r); }
  else if (A.kind === 'pat') patStart(e, S, tp);
  else if (A.kind === 'shell' || A.kind === 'howl' || A.kind === 'wall' || A.kind === 'reinforce') g.skillFx?.ring?.(e.pos, { r0: .3, r1: 1.4, color: A.color || '#ffffff', life: .4 });
  e.state = 'mab';
  if (A.kind !== 'pat') sfx(A.snd || ({ howl: 'boss_roar', shell: 'deflect', wall: 'deflect', cloud: 'boss_hiss', pull: 'heavy_swing', quake: 'boss_roar', gust: 'heavy_swing', drop: 'caw', trample: 'pounce', volley: 'proj_bow', reinforce: 'boss_roar', phase: 'magic' })[A.kind], 'swing', { vol: .55 });
}
export function end(e, interrupted) {
  const S = e.mabS; if (!S) return;
  S.tele?.kill(); e.mabS = null;
  if (S.A.kind === 'pat') patEnd(S, e);
  if (e.hidden && S.A.kind === 'phase') { e.hidden = false; e.rig.root.visible = true; e.rig.root.scale.setScalar(e.baseScale); }
  if (S.A.kind === 'trample') e.hop = 0;
  const lvK = 1 - Math.min(.3, (e.level || 1) / 200); // higher levels use their moves a little more often (spec 10)
  S.m.cd = (S.A.cd || 8) * lvK * (.85 + Math.random() * .3) * (interrupted ? .6 : 1);
  e.cd = Math.max(e.cd, .45);
  if (e.state === 'mab') e.state = 'chase';
}
// the move's step: called from Enemy.update while e.state === 'mab'
export function step(e, dt, tgt, tp) {
  const S = e.mabS, g = e.g, p = g.player, anim = e.anim; if (!S) { e.state = 'chase'; return; }
  if (g.cutscene || !p || p.dead) { end(e, true); return; }
  const A = S.A; S.t += dt;
  anim.mab = A.anim || A.kind; anim.mabPh = S.ph; anim.featK = Math.min(1, S.t / Math.max(.01, A.wind));
  const hurt = (mul, o = {}) => { const r = p.damage(e.dmg * mul, o.from || e.pos.clone(), { heavy: !!o.heavy, tick: !!o.tick, ground: true }); if (r === true && !o.tick) e.onHitV(p, o); return r; }; // (ground: every move here has its telegraph on the ground; BETA ONLINE JOBS evasion never takes them)
  const inR = (x, z, r) => Math.hypot(p.pos.x - x, p.pos.z - z) < r + p.radius * .5;
  const inLane = (len, w) => { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, fx = Math.sin(S.a), fz = Math.cos(S.a), along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx); return along > -.5 && along < len + .3 && across < w / 2 + p.radius * .5; };
  const wind = () => { anim.windup = Math.max(0, A.wind - S.t); S.tele?.set?.(S.t / A.wind); return S.t >= A.wind; };
  const go = () => { S.ph = 'go'; S.t = 0; if (S.tele) { S.tele.kill(); S.tele = null; } };
  const ringFx = (x, z, r, color) => g.skillFx?.ring?.({ x, y: g.world.ground(x, z), z }, { r0: .4, r1: r + .2, color, life: .45 });
  const dust = (x, z, n, colors) => g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .3, z), n, { colors: colors || ['#8a7b62', '#b0a080', '#5a4a3a'], speed: 4.5, life: .55, gravity: 8, spread: .6 });
  switch (A.kind) {
    case 'howl': {
      if (S.ph === 'wind') { anim.windup = Math.max(0, A.wind - S.t); if (S.t >= A.wind) {
        go(); ringFx(e.pos.x, e.pos.z, A.r * .6, A.color);
        for (const x of [e, ...kin(e, A.r)]) { x.buffK = A.dmg; x.buffUntil = g.time + A.dur; x.slow = Math.min(x.slow, -A.spd); x.slowT = Math.max(x.slowT, A.dur); if (A.heal) { const n = Math.round(x.maxHp * A.heal); x.hp = Math.min(x.maxHp, x.hp + n); g.floatAt?.(x.pos, '+' + n, 'heal', x.T.height); } g.fx.spawn(tmp.set(x.pos.x, x.pos.y + (x.T.height || 1.5), x.pos.z), 6, { colors: [A.color, '#ffffff'], speed: 1.5, life: .6, gravity: -3 }); }
      } } else { anim.attackT = .5; if (S.t >= A.rec) end(e); }
      break;
    }
    case 'shell': case 'wall': {
      if (S.ph === 'wind') { if (wind()) { go(); const until = g.time + A.act; if (A.kind === 'shell') e.shellUntil = until; else for (const x of [e, ...kin(e, A.r)]) { x.wallUntil = until; x.wallK = A.k; } } }
      else if (S.ph === 'go') {
        anim.feat = A.anim; e.faceTo?.(tp, 1 - Math.pow(.05, dt));
        if (A.kind === 'shell' && S.t > A.act - .5 && !S.tele) S.tele = g.proj.circle(e.pos.x, e.pos.z, A.r);
        S.tele?.set((S.t - (A.act - .5)) / .5);
        if (S.t >= A.act) { // the counter: the claw / the bash that comes out of the guard
          S.tele?.kill(); S.tele = null; S.ph = 'rec'; S.t = 0;
          if (A.kind === 'shell') { e.shellUntil = 0; if (inR(e.pos.x, e.pos.z, A.r)) hurt(A.mul, { heavy: true }); ringFx(e.pos.x, e.pos.z, A.r, '#e8d8b0'); sfx('heavy_swing', 'swing3'); }
        }
      } else { anim.attackT = Math.min(1, .45 + S.t / A.rec * .55); if (S.t >= A.rec) end(e); }
      break;
    }
    case 'cloud': {
      if (S.ph === 'wind') { if (A.self) { S.x = e.pos.x; S.z = e.pos.z; } if (wind()) { go(); zone(g, e, S.x, S.z, A); } }
      else { anim.attackT = .5; if (S.t >= A.rec) end(e); }
      break;
    }
    case 'pull': {
      if (S.ph === 'wind') {
        if (S.t < A.wind * .5) { S.a = lerpAng(S.a, angTo(e.pos, tp), 1 - Math.pow(.03, dt)); }
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.001, dt)); S.tele?.move(e.pos.x, e.pos.z, S.a);
        if (wind()) {
          go(); const hit = inLane(A.len, A.w);
          const m = e.rig.head || e.rig.root, from = m.getWorldPosition(new THREE.Vector3());
          for (let i = 0; i < 8; i++) { const u = i / 7; g.fx.spawn(tmp.set(from.x + Math.sin(S.a) * A.len * u, from.y - .3 * u, from.z + Math.cos(S.a) * A.len * u), 1, { colors: ['#c8a0a0', '#ffffff'], speed: .5, life: .3, gravity: 0, size: .14 }); }
          if (hit && hurt(A.mul) === true) { // drawn in: a pull toward its mouth, and held there a moment (each squeeze a small tick)
            const back = angTo(p.pos, e.pos), k = Math.min(10, Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) * 2.2);
            p.knock?.set(Math.sin(back) * k, 0, Math.cos(back) * k); p.slowBy?.(.6, A.hold || .6, '#c8a0a0'); S.held = A.hold > 0; S.tk = A.every;
          }
        }
      } else {
        anim.attackT = .5;
        if (S.held) { S.tk -= dt; if (S.tk <= 0) { S.tk = A.every; if (inR(e.pos.x, e.pos.z, e.radius + 1.6)) hurt(A.tick, { tick: true }); else S.held = false; } }
        if (S.t >= A.rec) end(e);
      }
      break;
    }
    case 'quake': case 'gust': {
      if (S.ph === 'wind') {
        if (S.t < A.wind * .4) S.a = lerpAng(S.a, angTo(e.pos, tp), 1 - Math.pow(.05, dt));
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.001, dt)); S.tele?.move(e.pos.x, e.pos.z, S.a);
        if (wind()) {
          go();
          if (A.kind === 'quake') {
            if (inLane(A.len, A.w)) hurt(A.mul, { heavy: true });
            for (let i = 1; i <= 6; i++) { const v = A.len * i / 6; dust(e.pos.x + Math.sin(S.a) * v, e.pos.z + Math.cos(S.a) * v, 5); }
            g.shake(.3); sfx('quake_slam', 'rumble', { vol: .75 });
          } else {
            const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
            if (Math.hypot(dx, dz) < A.len + p.radius * .5 && angDiff(Math.atan2(dx, dz), S.a) < A.half + .08 && hurt(A.mul) === true) { const b = Math.atan2(dx, dz); p.knock?.set(Math.sin(b) * A.knock, 0, Math.cos(b) * A.knock); }
            for (let i = 0; i < 14; i++) { const u = Math.random(), sd = (Math.random() - .5) * u * A.len; g.fx.spawn(tmp.set(e.pos.x + Math.sin(S.a) * u * A.len + Math.cos(S.a) * sd, e.pos.y + .6, e.pos.z + Math.cos(S.a) * u * A.len - Math.sin(S.a) * sd), 1, { colors: ['#ffffff', '#d8e8f0'], speed: 3, life: .4, gravity: 0, size: .16 }); }
            sfx('heavy_swing', 'swing3');
          }
        }
      } else { anim.attackT = Math.min(1, .45 + S.t / A.rec * .55); if (S.t >= A.rec) end(e); }
      break;
    }
    case 'drop': {
      if (S.ph === 'wind') {
        anim.windup = Math.max(0, A.wind - S.t); S.tele?.set(S.t / A.wind);
        if (S.t > A.wind - .35 && !S.fell) { S.fell = true; g.fx.spawn(tmp.set(S.x, g.world.ground(S.x, S.z) + 6, S.z), 6, { colors: ['#8a7b62', '#d8d0c0'], speed: 1, life: .35, gravity: 30 }); }
        if (S.t >= A.wind) { go(); if (inR(S.x, S.z, A.r)) hurt(A.mul, { heavy: true, from: new THREE.Vector3(S.x, 0, S.z) }); dust(S.x, S.z, 18); ringFx(S.x, S.z, A.r, '#e8d8b0'); sfx('rock_land', 'quake_slam', { vol: .7 }); g.shake(.15); }
      } else { anim.attackT = .5; if (S.t >= A.rec) end(e); }
      break;
    }
    case 'trample': {
      if (S.ph === 'wind') {
        if (S.t < A.wind * .5) S.a = lerpAng(S.a, angTo(e.pos, tp), 1 - Math.pow(.05, dt));
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.0005, dt)); S.tele?.move(e.pos.x, e.pos.z, S.a); anim.windup = Math.max(0, A.wind - S.t); S.tele?.set(S.t / A.wind);
        if (Math.random() < dt * 10) dust(e.pos.x - Math.sin(e.facing) * .6, e.pos.z - Math.cos(e.facing) * .6, 2);
        if (S.t >= A.wind) { S.ph = 'go'; S.t = 0; S.run = 0; e.facing = S.a; }
      } else if (S.ph === 'go') {
        S.tele?.set(1); anim.moving = true; anim.speed = 2.4;
        const st = A.speed * Math.max(.4, 1 - Math.max(0, e.slow)) * dt, ok = e.moveBy(Math.sin(S.a) * st, Math.cos(S.a) * st); S.run += st;
        if (!S.hit && inR(e.pos.x, e.pos.z, e.radius + .8)) { S.hit = true; if (hurt(A.mul, { heavy: true }) === true) { const side = S.a + (Math.sin((p.pos.x - e.pos.x) * Math.cos(S.a) - (p.pos.z - e.pos.z) * Math.sin(S.a)) >= 0 ? 1 : -1) * Math.PI / 2; p.knock?.set(Math.sin(side) * 13, 0, Math.cos(side) * 13); } }
        if (S.run >= A.len || !ok) { S.tele?.kill(); S.tele = null; S.ph = 'rec'; S.t = 0; if (!ok) { g.shake(.15); e.stunT = Math.max(e.stunT, .6); } }
      } else { if (S.t >= A.rec) end(e); }
      break;
    }
    case 'volley': {
      if (S.ph === 'wind') {
        if (S.t < A.wind * .45) S.a = angTo(e.pos, tp);
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.001, dt)); S.tele?.move(e.pos.x, e.pos.z, S.a);
        if (wind()) {
          go(); const kind = e.T.ranged?.kind || A.shot, h = e.flying ? .5 : (e.T.height || 1.8) * .6;
          const from = new THREE.Vector3(e.pos.x + Math.sin(S.a) * .6, e.pos.y + h, e.pos.z + Math.cos(S.a) * .6), dd = SHOTS[kind]?.lob ? Math.min(capReach(A.max, kind), Math.max(2, Math.hypot(tp.x - e.pos.x, tp.z - e.pos.z))) : 20, to = { x: e.pos.x + Math.sin(S.a) * dd, z: e.pos.z + Math.cos(S.a) * dd }; // (round 43: a lobbed volley lands at her distance, within its reach; was always 20 m out)
          for (let i = 0; i < A.n; i++) g.proj.fire(kind, from, to, e.dmg * A.mul, { spread: (i - (A.n - 1) / 2) * A.spread, src: e.pos.clone(), reach: capReach(A.max, kind) }); // (round 43: its range and a little over)
        }
      } else { anim.attackT = .5 + Math.min(.5, S.t); if (S.t >= A.rec) end(e); }
      break;
    }
    case 'reinforce': {
      anim.windup = S.ph === 'wind' ? Math.max(0, A.wind - S.t) : -1;
      if (S.ph === 'wind' && S.t >= A.wind) {
        S.ph = 'rec'; S.t = 0; e.brood ||= [];
        for (let i = 0; i < A.n; i++) {
          const a = e.facing + Math.PI + (i - (A.n - 1) / 2) * 1.1, x = e.pos.x + Math.sin(a) * 2.6, z = e.pos.z + Math.cos(a) * 2.6;
          if (g.world.realm?.blocked?.(x, z) || g.world.collide.blocked(x, z, .4)) continue;
          try { const c = g.spawnEnemy(e.type, x, z, { level: Math.max(1, e.level - 2), story: e.story, aggroBonus: 10, noLeader: true, night: e.nightK > 1 }); c.wild = e.wild; c.pack = e.pack; c.noExpK = .5; if (c.state === 'idle' || c.state === 'lurk') c.state = 'chase'; e.brood.push(c); } catch (err) { console.warn('reinforce', err); }
        }
      } else if (S.ph === 'rec') { anim.attackT = .5; if (S.t >= A.rec) end(e); }
      break;
    }
    case 'phase': {
      if (S.ph === 'wind') { // it thins out where it stands...
        e.rig.root.scale.setScalar(e.baseScale * Math.max(.05, 1 - S.t / A.wind));
        if (S.t >= A.wind) { S.ph = 'out'; S.t = 0; e.hidden = true; e.rig.root.visible = false; e.bar.visible = false; g.fx.spawn(tmp.set(e.pos.x, e.pos.y + 1, e.pos.z), 14, { colors: ['#2a2440', '#9fe8ff'], speed: 3, life: .5, gravity: -1, spread: .6 }); }
      } else if (S.ph === 'out') { // ...and is nowhere for a breath...
        if (S.t >= A.out) {
          const at = e.blinkSpot?.(p); if (at) { e.pos.x = at.x; e.pos.z = at.z; e.pos.y = e.flying ? e.groundY() : g.world.ground(at.x, at.z); e.markSafe?.(); }
          e.hidden = false; e.rig.root.visible = true; e.rig.root.scale.setScalar(e.baseScale); e.facing = angTo(e.pos, p.pos);
          S.ph = 'strike'; S.t = 0; S.tele = g.proj.circle(e.pos.x, e.pos.z, A.r); sfx('magic', null, { vol: .5 });
          g.fx.spawn(tmp.set(e.pos.x, e.pos.y + 1, e.pos.z), 14, { colors: ['#2a2440', '#9fe8ff'], speed: 3, life: .5, gravity: -1, spread: .6 });
        }
      } else if (S.ph === 'strike') { // ...then it is beside her, and the ring it lays says where it strikes
        anim.windup = Math.max(0, A.strike - S.t); S.tele?.set(S.t / A.strike);
        if (S.t >= A.strike) { S.tele?.kill(); S.tele = null; S.ph = 'rec'; S.t = 0; if (inR(e.pos.x, e.pos.z, A.r)) hurt(A.mul, { heavy: true }); ringFx(e.pos.x, e.pos.z, A.r, '#9fe8ff'); }
      } else { anim.attackT = Math.min(1, .45 + S.t / A.rec * .55); if (S.t >= A.rec) end(e); }
      break;
    }
    case 'pat': if (patStep(e, S, dt, tp)) end(e); break;
    case 'buff': if (buffStep(e, S, dt)) end(e); break;
    default: end(e);
  }
}

// ------------------------------------------------------------------ lingering clouds: their own small list, ticking on their own
// (a cloud stays where it was laid for its time even if what laid it falls). Each tick is A.tick of the layer's blow, as a tick
// (no grace frames started, entities.js Player.damage o.tick).
const ZONES = [];
setZone(zone);
function zone(g, e, x, z, A) {
  const tele = g.proj.circle(x, z, A.r); tele.set(1);
  ZONES.push({ g, x, z, A, t: 0, tk: A.every * .5, dmg: e.dmg, tele, realm0: g.world.realm });
  sfx('boss_hiss', null, { vol: .45 });
}
export function updateZones(dt) {
  for (let i = ZONES.length - 1; i >= 0; i--) {
    const Z = ZONES[i], g = Z.g, p = g.player, A = Z.A; Z.t += dt; Z.tk -= dt;
    if (Math.random() < dt * 22) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * A.r; g.fx.spawn(tmp.set(Z.x + Math.sin(a) * r, g.world.ground(Z.x, Z.z) + .3 + Math.random() * .6, Z.z + Math.cos(a) * r), 1, { colors: A.colors, speed: .5, life: .9, gravity: -.6, size: .45 }); }
    if (Z.tk <= 0) { Z.tk = A.every; if (p && !p.dead && Math.hypot(p.pos.x - Z.x, p.pos.z - Z.z) < A.r + p.radius * .3) { p.damage(Z.dmg * A.tick, null, { tick: true }); p.slowBy?.(A.slow, A.every + .1, A.colors[0]); } }
    if (Z.t >= A.dur || g.cutscene || g.world.realm !== Z.realm0) { Z.tele.kill(); ZONES.splice(i, 1); }
  }
}
export function clearZones() { for (const Z of ZONES) Z.tele.kill(); ZONES.length = 0; }
