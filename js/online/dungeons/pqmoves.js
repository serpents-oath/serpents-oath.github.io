// BETA ONLINE: PARTY QUESTS, the bosses' added moves (Roy 14.11, pq159: "he is too boring in his attack; his life is fine but
// he needs more kinds of attacks and to be harder: I killed him alone very easily at level 27"). One set of move kinds every PQ
// boss class plays (boss.js DungeonBoss, bossparts.js PartsBoss, deepboss.js DeepBoss: their beginPart / partStep hand a part
// of one of these kinds to moveBegin / moveStep). Each is telegraphed on the ground for at least MIN_WIND before it lands, and
// each can be dodged by moving or rolling out of the red shape:
//   leap     it crouches, a circle follows its quarry for the first half of the wind-up, then it leaps there and slams down
//            (a shove outward). Its body lands on open floor inside the arena (boss.js bodySpot).
//   volley   waves of small circles: one on every player, more scattered; each wave its own full warning, one after another.
//   fan      lanes radiating from it (aimed at its quarry until halfway); with `twice`, a second fan between the first one's
//            lanes, its own wind-up: stand in a gap, then step to the next.
//   rush     two or three charges in a row, each at a player with its own lane; the last one into a wall leaves it stuck and bare.
//   summon   circles open on the floor; the adds of its theme climb out of them (the ground there hurts as they come).
//   rain     an arena phase: it stands and calls the arena down for `dur` s: circles fall all over the arena (and one on each
//            player) every `every` s, each with its own warning. While it calls it takes x1.25 (boss.js damage): the brave are paid.
//   cleave2  a cone in front, then at once a second one behind (or to the side), each with its own wind-up.
// The blows go to every page as the other parts' do (ctx.hit: each page judges its own hero); the telegraphs are g.proj's,
// made inside the boss's update, so the online runner copies them to every page (authority.js track()); the adds come from
// the runner's page only (ctx.adds). Pure data in content.js PQ_BOSSES says which boss has which, with its numbers.
import { MIN_WIND } from './data.js';
import { gapOf } from './bosscore.js';

const TAU = Math.PI * 2;
const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const MOVE_KINDS = new Set(['leap', 'volley', 'fan', 'rush', 'summon', 'rain', 'cleave2']);
export const isMove = (A) => MOVE_KINDS.has(A?.kind);
// the act its body plays (a kind its rig knows: boss.js / bossparts.js / deepboss.js bodies all know these)
const ACT = { leap: 'charge', volley: 'roar', fan: 'bite', rush: 'charge', summon: 'roar', rain: 'roar', cleave2: 'bite' };
const people = (B) => (B.ctx?.people?.() || []).filter((p) => !p.dead);
const arena = (B) => B.ctx?.arena || { x: B.pos.x, z: B.pos.z, r: 18 };
const w2 = (B, A) => Math.max(MIN_WIND, (A.wind2 || A.wind) * ((B.B.phases[B.ph] || {}).enrage ? .85 : 1));
// a random open spot inside the arena, r metres in from its rim
function anySpot(B, pad = 2) {
  const Ar = arena(B), RM = B.g.world.realm;
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * (Ar.r - pad), x = Ar.x + Math.sin(a) * d, z = Ar.z + Math.cos(a) * d;
    if (!RM?.blocked?.(x, z)) return { x, z };
  }
  return { x: Ar.x, z: Ar.z };
}
const circ = (B, s, r) => B.g.proj.circle(s.x, s.z, r);

export function moveBegin(B, P, T) {
  const A = P.A, g = B.g, ppl = people(B);
  B.anim.act = A.act || ACT[A.kind] || 'roar'; B.anim.k = 0; B.state = 'wind';
  switch (A.kind) {
    case 'leap': { P.spot = B.bodySpot(T.x, T.z); P.tele.push(circ(B, P.spot, A.r)); break; }
    case 'volley': case 'rain': { P.waves = []; P.wv = 0; break; } // (its waves open in moveStep, each with its own wind-up)
    case 'fan': { P.lanes = fanLanes(A, P.a); for (const a of P.lanes) P.tele.push(g.proj.lane(B.pos.x, B.pos.z, a, A.len, A.width, { end: 'cap' })); break; }
    case 'rush': { P.n = 0; P.left = A.n || 3; rushAim(B, P, T, ppl); break; }
    case 'summon': {
      const n = Math.max(1, Math.min(6, (A.n || [3, 4])[ppl.length > 1 ? 1 : 0])); P.spots = [];
      for (let i = 0; i < n; i++) { const s = anySpot(B, 3); P.spots.push(s); P.tele.push(circ(B, s, A.r || 1.8)); }
      break;
    }
    case 'cleave2': P.tele.push(g.proj.cone(B.pos.x, B.pos.z, P.a, A.r + B.radius, A.half)); P.stage = 0; break;
  }
}
function fanLanes(A, a0) {
  const n = A.n || 5, sp = A.spread || .45, out = [];
  for (let i = 0; i < n; i++) out.push(a0 + (i - (n - 1) / 2) * sp + (A.off || 0));
  return out;
}
// the next charge of a rush: at the player it has not charged yet (else its quarry), a lane to the wall that way
function rushAim(B, P, T, ppl) {
  const q = ppl.length ? ppl[P.n % ppl.length] : T; P.q = q || T;
  P.a = ang(B.pos, P.q); const len = Math.max(6, Math.min(30, (B.ctx?.wall?.(B.pos.x, B.pos.z, P.a) ?? 20) - B.radius * .6));
  P.len = len; P.run = 0; P.ph = 'wind'; P.t = 0; P.wind = P.n ? w2(B, P.A) : P.wind;
  for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0;
  P.tele.push(B.g.proj.lane(B.pos.x, B.pos.z, P.a, len, P.A.width || 4, { end: 'cap' }));
  B.anim.act = 'charge'; B.state = 'wind';
}
const hitOf = (B, S) => B.ctx?.hit?.(S);
const killAll = (P) => { for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0; };
function end(B, P, gap) { killAll(P); for (const W of P.waves || []) for (const tl of W.tele) tl?.kill?.(); B.part = null; B.gap = gap ?? gapOf(B.B, B.ph); B.anim.k = 0; B.anim.hit = 0; B.hop = 0; B.state = 'chase'; B.anim.act = 'idle'; }

// one frame of a move (wind-up, strike, recovery); returns nothing: the boss's partStep returns right after
export function moveStep(B, P, dt, T) {
  const A = P.A, g = B.g; P.t += dt;
  const base = () => B.raw() * (A.mul || 1);
  switch (A.kind) {
    case 'leap': {
      if (P.ph === 'wind') {
        const k = Math.min(1, P.t / P.wind); B.anim.k = k; B.anim.windup = Math.max(0, P.wind - P.t);
        if (k < (A.track ?? .5) && P.t < P.wind + (A.air || .45) - MIN_WIND && T) { const s = B.bodySpot(T.x, T.z); if (Math.hypot(s.x - P.spot.x, s.z - P.spot.z) > .3) { P.spot = s; P.tele[0]?.kill?.(); P.tele[0] = circ(B, s, A.r); } }
        B.facing = ang(B.pos, P.spot); for (const tl of P.tele) tl?.set?.(k);
        if (P.t >= P.wind) { P.ph = 'air'; P.t2 = 0; P.from = { x: B.pos.x, z: B.pos.z }; B.state = 'act'; B.ctx?.fx?.('charge', B); }
        return;
      }
      if (P.ph === 'air') {
        P.t2 += dt; const u = Math.min(1, P.t2 / (A.air || .45));
        B.pos.x = P.from.x + (P.spot.x - P.from.x) * u; B.pos.z = P.from.z + (P.spot.z - P.from.z) * u; B.pos.y = g.world.ground(B.pos.x, B.pos.z);
        B.hop = Math.sin(u * Math.PI) * (A.hop || 3.5); B.anim.hit = u;
        if (u >= 1) { B.hop = 0; killAll(P); hitOf(B, { s: 'c', x: P.spot.x, z: P.spot.z, r: A.r, m: base(), hv: 1, kb: A.kb || 0 }); B.ctx?.fx?.('ring', B); g.shake?.(.6); P.ph = 'rec'; P.t2 = 0; }
        return;
      }
      P.t2 += dt; if (P.t2 >= (A.rec || .8)) end(B, P);
      return;
    }
    case 'volley': case 'rain': {
      const rain = A.kind === 'rain', waves = rain ? Math.max(1, Math.round((A.dur || 8) / (A.every || 1))) : (A.waves || 2);
      const fall = rain ? Math.max(MIN_WIND + .2, A.fall || 1.3) : P.wind, every = A.every || .8;
      B.anim.k = Math.min(1, P.t / Math.max(.5, P.wind)); B.state = 'act';
      if (rain) B.anim.act = 'roar';
      if (P.wv < waves && P.t >= (rain ? P.wind * .5 : 0) + P.wv * every) {
        const ppl = people(B), pts = [];
        for (const p of ppl) pts.push(rain ? { x: p.x, z: p.z } : { x: p.x + (Math.random() - .5) * 1.4, z: p.z + (Math.random() - .5) * 1.4 });
        const extra = rain ? (A.n || 4) : (A.n || 2);
        for (let i = 0; i < extra; i++) pts.push(anySpot(B, A.r + .5));
        P.waves.push({ t0: P.t, pts, tele: pts.map((s) => circ(B, s, A.r)), done: false }); P.wv++;
        B.ctx?.fx?.('wind', B, P.key);
      }
      let open = false;
      for (const W of P.waves) {
        if (W.done) continue; open = true;
        const k = (P.t - W.t0) / fall; for (const tl of W.tele) tl.set(Math.min(1, k));
        if (k >= 1) { W.done = true; for (const tl of W.tele) tl.kill(); for (const s of W.pts) hitOf(B, { s: 'c', x: s.x, z: s.z, r: A.r, m: base(), hv: 1 }); g.shake?.(.25); }
      }
      if (P.wv >= waves && !open) end(B, P, rain ? .8 : undefined);
      return;
    }
    case 'fan': {
      const k = Math.min(1, P.t / P.wind); B.anim.k = k; B.anim.windup = Math.max(0, P.wind - P.t);
      if (!P.stage) {
        if (P.t < P.wind - MIN_WIND && T) { const a = ang(B.pos, T); P.lanes = fanLanes(A, a); P.tele.forEach((tl, i) => tl?.move?.(B.pos.x, B.pos.z, P.lanes[i])); B.facing = a; }
        for (const tl of P.tele) tl?.set?.(k);
        if (P.t >= P.wind) {
          killAll(P); for (const a of P.lanes) hitOf(B, { s: 'l', x: B.pos.x, z: B.pos.z, a, len: A.len, w: A.width, m: base(), hv: 1 });
          B.ctx?.fx?.('bite', B); B.anim.hit = 1;
          if (A.twice) { P.stage = 1; P.t = 0; P.wind = w2(B, A); const sp = A.spread || .45; P.lanes = P.lanes.map((a) => a + sp / 2); for (const a of P.lanes) P.tele.push(g.proj.lane(B.pos.x, B.pos.z, a, A.len, A.width, { end: 'cap' })); }
          else { P.stage = 2; P.t = 0; }
        }
        return;
      }
      if (P.stage === 1) {
        for (const tl of P.tele) tl?.set?.(k);
        if (P.t >= P.wind) { killAll(P); for (const a of P.lanes) hitOf(B, { s: 'l', x: B.pos.x, z: B.pos.z, a, len: A.len, w: A.width, m: base(), hv: 1 }); B.ctx?.fx?.('bite', B); P.stage = 2; P.t = 0; }
        return;
      }
      if (P.t >= .6) end(B, P);
      return;
    }
    case 'rush': {
      if (P.ph === 'wind') {
        const k = Math.min(1, P.t / P.wind); B.anim.k = k; B.anim.windup = Math.max(0, P.wind - P.t);
        if (P.t < P.wind - MIN_WIND && P.q) { // (it aims while more than the shortest warning is left: the last lane stands >= MIN_WIND
          const q = people(B).find((p) => p.id === P.q.id) || P.q; P.a = ang(B.pos, q); P.len = Math.max(6, Math.min(30, (B.ctx?.wall?.(B.pos.x, B.pos.z, P.a) ?? 20) - B.radius * .6)); P.tele[0]?.kill?.(); P.tele[0] = g.proj.lane(B.pos.x, B.pos.z, P.a, P.len, A.width || 4, { end: 'cap' }); }
        B.facing = P.a; for (const tl of P.tele) { tl?.move?.(B.pos.x, B.pos.z, P.a); tl?.set?.(k); } // (a shove moved it: the lane goes with it)
        if (P.t >= P.wind) { killAll(P); hitOf(B, { s: 'l', x: B.pos.x, z: B.pos.z, a: P.a, len: P.len, w: A.width || 4, m: base(), hv: 1, kb: A.kb || 0, ka: P.a }); P.ph = 'dash'; P.run = 0; B.anim.act = 'charge'; B.state = 'act'; B.ctx?.fx?.('charge', B); }
        return;
      }
      if (P.ph === 'dash') {
        const go = Math.min((A.speed || 26) * dt, P.len - P.run), fx = Math.sin(P.a), fz = Math.cos(P.a);
        P.run += go; const moved = B.moveBy(fx * go, fz * go); B.anim.hit = Math.min(1, P.run / P.len);
        if (!moved || P.run >= P.len - .05) {
          P.n++; g.shake?.(.5);
          if (P.n >= P.left) { // the last one: into the wall it stays stuck, its flank bare (as the charge)
            if (!moved && A.stuck) { killAll(P); B.part = null; B.exposedT = A.stuck; B.anim.act = 'stuck'; B.state = 'stuck'; B.ctx?.fx?.('stuck', B); B.gap = .4; return; }
            end(B, P); return;
          }
          rushAim(B, P, T, people(B));
        }
        return;
      }
      return;
    }
    case 'summon': {
      const k = Math.min(1, P.t / P.wind); B.anim.k = k; for (const tl of P.tele) tl?.set?.(k);
      if (!P.done && P.t >= P.wind) {
        P.done = true; killAll(P);
        const live = g.enemies.filter((e) => !e.dead && String(e.netId || '').includes(':add:')).length, cap = (A.cap || [4, 7])[people(B).length > 1 ? 1 : 0];
        let room = Math.max(0, cap - live);
        P.spots.forEach((s, i) => {
          hitOf(B, { s: 'c', x: s.x, z: s.z, r: A.r || 1.8, m: base(), hv: 1, kb: 3 });
          const [kind, n] = A.adds[i % A.adds.length]; const c = Math.min(room, n || 1); room -= c;
          if (c > 0) B.ctx?.adds?.(kind, c, s.x, s.z, .8);
        });
        B.ctx?.fx?.('emerge', B); B.anim.hit = 1;
      }
      if (P.t >= P.wind + .8) end(B, P);
      return;
    }
    case 'cleave2': {
      const k = Math.min(1, P.t / P.wind); B.anim.k = k; B.anim.windup = Math.max(0, P.wind - P.t);
      if (P.stage === 0 && k < .5 && T) { P.a = ang(B.pos, T); P.tele[0]?.move?.(B.pos.x, B.pos.z, P.a); }
      if (P.stage < 2) B.facing = P.a;
      for (const tl of P.tele) tl?.set?.(k);
      if (P.stage < 2 && P.t >= P.wind) {
        killAll(P); hitOf(B, { s: 'o', x: B.pos.x, z: B.pos.z, a: P.a, len: A.r + B.radius, half: A.half, m: base(), hv: 1, kb: A.kb || 0 }); B.ctx?.fx?.('bite', B); B.anim.hit = 1;
        if (P.stage === 0) { P.stage = 1; P.t = 0; P.wind = w2(B, A); P.a += A.turn ?? Math.PI; P.tele.push(g.proj.cone(B.pos.x, B.pos.z, P.a, A.r + B.radius, A.half)); B.anim.k = 0; }
        else { P.stage = 2; P.t = 0; }
        return;
      }
      if (P.stage === 2 && P.t >= .6) end(B, P);
      return;
    }
  }
}
// the lint's view (tests): every move kind's second wind-up and fall time keep MIN_WIND
export function lintMove(A) {
  const out = [];
  if (!isMove(A)) return out;
  if (!(A.wind >= MIN_WIND)) out.push(`wind ${A.wind} under ${MIN_WIND}`);
  if (A.wind2 != null && !(A.wind2 >= MIN_WIND)) out.push(`wind2 ${A.wind2} under ${MIN_WIND}`);
  if (A.kind === 'rain' && A.fall != null && !(A.fall >= MIN_WIND)) out.push(`fall ${A.fall} under ${MIN_WIND}`);
  if (A.kind === 'summon' && !(A.adds?.length)) out.push('summon without adds');
  return out;
}
