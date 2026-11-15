// BETA ONLINE: PARTY QUESTS, a boss's death throes ("phase 4"). Roy 15.11 (pq172, the 20-30 PQ, Melanthos): "after you take
// all his HP, his life bar sort of flickers and it is not clear what to do... after his HP is gone he enters PHASE 4 by
// surprise: he is slowly dying (20 seconds of dying in all), during which nothing can be done to him except run away; he
// becomes twice as strong, twice as fast, new attacks not seen until now (to the point that you must hide behind pillars,
// else it is 100% a hit) and it takes about 70% of the HP.. the idea is to really make people sweat towards the end."
// Only a boss whose script has `agony` (content.js PQ_BOSSES.melanthos) plays it. The rules:
//   * it starts on the boss's runner when its HP reaches the hold (instance.js holds it at 1 until the server's word), or when
//     the server's word that it fell comes first; e.anim.p4 (its seconds in the throes) goes to every page with its state
//   * for `dur` seconds it cannot be hurt (boss.js damage: an IMMUNE number), its blows are x dmgX, it moves x speedX, its
//     gaps x pace, its wind-ups x wind (never under MIN_WIND), and it plays `parts`: some of its old moves and two new ones:
//       nova     the death cry: the whole arena is red for `wind` s, then everyone in it is hit, except who stands behind a
//                pillar (out of its line of sight: pqhazards.js covered()); the safe shadows are drawn on every page
//       trample  n charges, each at a player in turn, its lane to the first wall or pillar: stand behind a pillar or out of the lane
//     each of the two takes `pm` (0.7) of the struck hero's max HP, through the hero's own damage (instance.js landed)
//   * after `dur` it kneels ('spent'); it falls (its death) once the server has said so (instance.js defers its victory until
//     then); no wipe resets it while it is in its throes: its fate is sealed
// No allocation per frame: the shadows are built once per cry.
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { MIN_WIND } from './data.js';
import { ArenaHazards } from './pqhazards.js';

const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const AGONY_KINDS = new Set(['nova', 'trample']);
export const isAgonyMove = (A) => AGONY_KINDS.has(A?.kind);
// in its throes (its runner's clock, or the state its copy was sent)
export const agonyOn = (e) => !!e?.B?.agony && (e.p4T >= 0 || e.anim?.p4 > 0) && !(e.dyingT >= 0) && !e.dead;
export const agonyT = (e) => (e.p4T >= 0 ? e.p4T : e.anim?.p4 || 0);
export const agonyLeft = (e) => (agonyOn(e) ? Math.max(0, e.B.agony.dur - agonyT(e)) : null);
// the throes' own script, as bosscore.js reads one (one phase: its parts, its pace)
const SCRIPT = new WeakMap();
export function agonyScript(B) {
  let S = SCRIPT.get(B);
  if (!S) { S = { ...B, phases: [{ at: 1, parts: B.agony.parts, pace: B.agony.pace }] }; SCRIPT.set(B, S); }
  return S;
}
export const agonyWind = (B, A) => Math.max(MIN_WIND, A.wind * (isAgonyMove(A) ? 1 : B.agony.wind));

// one frame of the boss on its runner (boss.js update): true when the frame was the throes'
export function agonyStep(e, dt) {
  const G = e.B.agony, A = e.anim;
  if (!(e.p4T >= 0)) {
    if (!e.engaged || e.state === 'spawn') return false;
    const zero = e.hp <= 1 && (e._want ?? e.hp) <= 1, word = !!e.ctx?.doneHeard?.();
    if (!zero && !word) return false;
    e.cancelPart(); e.p4T = 0; e.transT = 0; e.exposedT = 0; e.stunT = 0; e.dots && (e.dots.length = 0);
    e.state = 'trans'; A.act = 'trans'; A.k = 0; A.pk = ''; A.p4 = .01; e.gap = G.first || 1.2;
    for (const k of G.parts) if (k !== G.open) e.next[k] = Math.max(e.next[k] || 0, e.fightT + G.intro + 2.5); if (G.open) e.next[G.open] = 0; // (the cry first: it teaches the stones)
    e.ctx?.fx?.('agony', e);
  }
  e.p4T += dt; A.p4 = Math.max(.01, e.p4T);
  if (e.p4T >= G.dur) { // its breath is gone: on its knees until the server's word fells it
    if (e.part) e.cancelPart();
    e.state = 'spent'; A.act = 'idle'; A.k = 0; A.pk = '';
    if (e.ctx?.canFall?.()) { e.fell(); return true; }
    e.finish(dt); return true;
  }
  if (e.p4T < G.intro) { e.state = 'trans'; A.act = 'trans'; A.k = e.p4T / G.intro; e.finish(dt); return true; } // (the surprise: it rises again with a roar)
  if (e.state === 'trans') { e.state = 'chase'; A.act = 'idle'; A.k = 0; }
  const T = e.pickTarget(), had = !!e.part;
  if (e.part) e.partStep(dt, T);
  else {
    if (T) {
      const d = Math.hypot(T.x - e.pos.x, T.z - e.pos.z), a = ang(e.pos, T);
      e.facing += Math.atan2(Math.sin(a - e.facing), Math.cos(a - e.facing)) * Math.min(1, dt * 3.5 * G.speedX);
      if (d > e.radius + 2.2) { const sp = e.B.speed * G.speedX * (1 - e.slow) * dt; if (e.moveBy(Math.sin(a) * sp, Math.cos(a) * sp)) A.moving = true; }
    }
    A.act = 'idle'; A.k = 0; A.hit = 0; A.pk = ''; if (e.state !== 'stuck') e.state = 'chase';
    e.gap -= dt;
    if (e.gap <= 0 && T) e.beginPart(T);
  }
  if (had && !e.part) e.gap = Math.min(e.gap, G.gapS); // (its recoveries: twice as short)
  if (e.exposedT > 0) { e.exposedT = Math.min(e.exposedT, .8); } // (no long opening to strike: nothing can hurt it now)
  e.finish(dt);
  return true;
}

// ------------------------------------------------------------------ the two new moves (boss.js beginPart / partStep hand them here)
const arenaOf = (e) => e.ctx?.arena || { x: e.pos.x, z: e.pos.z, r: 20 };
const people = (e) => (e.ctx?.people?.() || []).filter((p) => !p.dead);
function laneTo(e, P, q) {
  P.a = ang(e.pos, q); P.len = Math.max(6, Math.min(40, (e.ctx?.wall?.(e.pos.x, e.pos.z, P.a) ?? 20) - e.radius * .4));
  for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0;
  P.tele.push(e.g.proj.lane(e.pos.x, e.pos.z, P.a, P.len, P.A.width || 4, { end: 'cap' }));
}
export function agonyBegin(e, P, T) {
  const A = P.A, g = e.g; e.anim.act = A.kind === 'nova' ? 'roar' : 'charge'; e.anim.k = 0; e.state = 'wind';
  if (A.kind === 'nova') { const Ar = arenaOf(e); P.tele.push(g.proj.circle(Ar.x, Ar.z, Ar.r)); P.ph = 'wind'; }
  else { P.n = 0; P.q = T; P.ph = 'wind'; laneTo(e, P, T); }
}
export function agonyMove(e, P, dt, T) {
  const A = P.A, g = e.g; P.t += dt;
  if (A.kind === 'nova') {
    if (P.ph === 'wind') {
      const k = Math.min(1, P.t / P.wind); e.anim.k = k; e.anim.windup = Math.max(0, P.wind - P.t); for (const tl of P.tele) tl?.set?.(k);
      if (P.t >= P.wind) {
        for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0;
        const Ar = arenaOf(e); e.ctx?.hit?.({ s: 'n', x: e.pos.x, z: e.pos.z, r: Ar.r + 2, ax: Ar.x, az: Ar.z, pm: A.pm, hv: 1 });
        e.ctx?.fx?.('ring', e); g.shake?.(.9); P.ph = 'rec'; P.t = 0; e.state = 'act'; e.anim.hit = 1;
      }
      return;
    }
    if (P.t >= (A.rec || .9)) end(e);
    return;
  }
  // trample: a charge at each player in turn (alone: n at her), each with its own warning; a pillar stops it
  if (P.ph === 'wind') {
    const k = Math.min(1, P.t / P.wind); e.anim.k = k; e.anim.windup = Math.max(0, P.wind - P.t);
    if (P.t < P.wind - MIN_WIND && P.q) { const q = people(e).find((p) => p.id === P.q.id) || P.q; laneTo(e, P, q); }
    e.facing = P.a; for (const tl of P.tele) { tl?.move?.(e.pos.x, e.pos.z, P.a); tl?.set?.(k); }
    if (P.t >= P.wind) {
      for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0;
      e.ctx?.hit?.({ s: 'l', x: e.pos.x, z: e.pos.z, a: P.a, len: P.len, w: A.width || 4, pm: A.pm, cv: 1, hv: 1, kb: A.kb || 0, ka: P.a });
      P.ph = 'dash'; P.run = 0; e.anim.act = 'charge'; e.state = 'act'; e.ctx?.fx?.('charge', e);
    }
    return;
  }
  if (P.ph === 'dash') {
    const go = Math.min((A.speed || 40) * dt, P.len - P.run), fx = Math.sin(P.a), fz = Math.cos(P.a);
    P.run += go; const moved = e.moveBy(fx * go, fz * go); e.anim.hit = Math.min(1, P.run / P.len);
    if (!moved || P.run >= P.len - .05) {
      P.n++; g.shake?.(.5);
      if (P.n >= (A.n || 3)) return end(e);
      const ppl = people(e); P.q = ppl.length ? ppl[P.n % ppl.length] : T; if (!P.q) return end(e);
      P.ph = 'wind'; P.t = 0; P.wind = Math.max(MIN_WIND, A.wind2 || A.wind); laneTo(e, P, P.q); e.anim.act = 'charge'; e.state = 'wind';
    }
  }
}
function end(e) {
  const P = e.part; if (P) for (const tl of P.tele) tl?.kill?.();
  e.part = null; e.anim.k = 0; e.anim.hit = 0; e.anim.pk = ''; e.state = 'chase'; e.anim.act = 'idle'; e.gap = e.B.agony.gapS;
}

// is (x, z) hit by a death cry from (S.x, S.z)? inside the arena, and no pillar between (pqhazards.js, the Dirge's own rule)
export function novaHits(S, pillars, x, z, pad = .4) {
  if (Math.hypot(x - (S.ax ?? S.x), z - (S.az ?? S.z)) > (S.r || 22) + pad) return false;
  return !ArenaHazards.covered(pillars, S.x, S.z, x, z, pad);
}

// ------------------------------------------------------------------ what every page shows: the safe shadows, the warnings
export class AgonyFx {
  constructor(run) { this.run = run; this.g = run.g; this.shadows = []; this.own = []; this.cast = 0; this.saidP4 = false; this.mat = null; }
  update(dt) {
    const B = this.run.boss, A = B?.anim;
    const nova = !!B && !B.dead && A?.pk === 'nova' && (B.state === 'wind' || A.mode === 'wind');
    if (!nova) { if (this.shadows.length) this.clear(); this.cast = 0; }
    else if (!this.cast) { this.cast = 1; this.build(B); this.say('novaSay'); }
    if (this.mat) this.mat.opacity = .3 + .3 * Math.abs(Math.sin((this.g.time || 0) * 6));
    const tr = !!B && !B.dead && A?.pk === 'trample' && A.mode === 'wind' && agonyOn(B);
    if (tr && !this.tr) this.say('trampleSay'); this.tr = tr;
  }
  say(k) { const L = this.run.d.dx?.[k]; if (L) this.g.ui?.toast?.(t(L), 2600); }
  build(B) {
    const R = this.run.R, pillars = R.props.arena?.pillars || [], x0 = B.pos.x, z0 = B.pos.z;
    this.mat ||= (() => { const m = new THREE.MeshBasicMaterial({ color: '#60ffa0', transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide }); this.own.push(m); return m; })();
    for (const p of pillars) {
      const d = Math.hypot(p.x - x0, p.z - z0); if (d < 1) continue;
      const a = Math.atan2(p.x - x0, p.z - z0), w = Math.asin(Math.min(1, p.r / d)), far = d + 14, y = (R.ground?.(p.x, p.z) || 0) + .1;
      const at = (q, k) => [x0 + Math.sin(q) * k, y, z0 + Math.cos(q) * k], geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...at(a - w, d), ...at(a + w, d), ...at(a + w * .8, far), ...at(a - w, d), ...at(a + w * .8, far), ...at(a - w * .8, far)], 3));
      const m = new THREE.Mesh(geo, this.mat); m.userData.fx = true; m.renderOrder = 4; R.root.add(m); this.shadows.push({ m, geo });
    }
  }
  clear() { for (const s of this.shadows) { s.m.removeFromParent(); s.geo.dispose(); } this.shadows = []; }
  dispose() { this.clear(); for (const o of this.own) o.dispose?.(); this.own = []; this.mat = null; }
}
