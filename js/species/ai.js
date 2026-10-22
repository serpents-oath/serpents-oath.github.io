// Round 33 (Roy's monster-ecology spec, section 10): aggression profiles and how a monster's wits grow with its level.
// Every species names one profile (monsterdb.js META.aggressionProfile); the Enemy asks here when it would pick a fight, how far
// it follows, and (for the cunning ones) when it falls back or side-steps. The engine's own fighting (entities.js chase /
// windup / attack, ranged, leaps, feats) is unchanged: this only decides when it starts, when it stops, and adds the few
// smarter moves that come with intelligence and level.
//   passive        never starts a fight; fights back when struck (and its herd with it)
//   defensive      only when you come right up to it (or its nest), and it gives up soon
//   territorial    warns first (a growl, a '!'), then attacks if you stay in its ground
//   opportunistic  goes for the hurt or the busy: closer when you're healthy, from far when you're weak or already fighting
//   aggressive     attacks on sight, a little farther than most
//   pack           like aggressive, and one that sees you calls the rest of its pack
//   ambush         waits hidden (entities.js lurk) and strikes from close
//   patrol         walks a wide round about its post, and attacks what it meets there
import { t } from '../i18n.js';
import { L } from '../text.js';

const WARN = L('!', '!');
// intelligence tier grows with level: a level-30 wolf is a little cleverer than a level-3 one (spec 10)
export const effIntel = (base, lvl) => Math.min(4, (base | 0) + (lvl >= 25 ? 1 : 0) + (lvl >= 60 ? 1 : 0));

export function makeAI(meta, lvl, leader) {
  const prof = meta?.aggressionProfile || 'aggressive';
  return { prof, int: effIntel(meta?.intelligenceTier ?? 1, lvl) + (leader ? 1 : 0), warnT: 0, fleeT: 0, fled: false, dodgeCd: 2 + Math.random() * 3, group: meta?.groupingType || 'solo' };
}

// in 'idle': would it start a fight with her now?
export function wantsFight(e, d, tp) {
  const A = e.ai, g = e.g, R = e.aggro, p = g.player;
  switch (A.prof) {
    case 'passive': return false;
    case 'defensive': return d < R * .42;
    case 'territorial': {
      if (d > R * .75) { A.warnT = 0; return false; }
      if (A.warnT === 0) { A.warnT = g.time; e.facing = Math.atan2(tp.x - e.pos.x, tp.z - e.pos.z); g.floatAt?.(e.pos, t(WARN), 'miss', (e.T.height || 1.6) + .2); return false; }
      e.facing = Math.atan2(tp.x - e.pos.x, tp.z - e.pos.z); e.anim.windup = .3; // it bristles at her
      return g.time - A.warnT > 1.6 || d < R * .35;
    }
    case 'opportunistic': { const weak = p && p.hero ? p.hp / p.hero.maxHp < .5 : (p?.hp ?? 1) / (p?.maxHp ?? 1) < .5; const busy = g.time - (g.fightAt ?? -99) < 4; return d < R * (weak || busy ? 1.15 : .45); }
    case 'aggressive': case 'pack': return d < R * 1.12;
    case 'ambush': return d < R * .55;
    case 'patrol': return d < R;
    default: return d < R;
  }
}
// it has just turned on her: a pack (or herd, or band) calls its own in
export function alerted(e) {
  const A = e.ai; if (!A || !(A.prof === 'pack' || A.group === 'pack' || A.group === 'herd' || A.group === 'band' || A.group === 'swarm')) return;
  for (const x of e.g.enemies) if (x !== e && !x.dead && x.pack === e.pack && x.pack != null && (x.state === 'idle' || x.state === 'lurk' || x.state === 'return') && Math.hypot(x.pos.x - e.pos.x, x.pos.z - e.pos.z) < 16) { x.state = 'chase'; x.cd = Math.max(x.cd, .2 + Math.random() * .4); }
}
// how far from home it follows (defensive and territorial kinds give up sooner)
export function leash(e) { const p = e.ai?.prof; return p === 'defensive' ? 22 : p === 'territorial' ? 30 : p === 'passive' ? 18 : 45; }
// the wander round (patrols walk wider)
export const wanderR = (e) => (e.ai?.prof === 'patrol' ? 15 : 7);

// in 'chase': the cunning ones' extra moves. Returns true when it moved itself this frame (chase skips the rest).
export function chaseStep(e, dt, d, tp) {
  const A = e.ai, g = e.g, T = e.T; if (!A || e.story && A.int < 3) return false;
  // falls back when badly hurt (cunning and up, once per fight; never a leader or a construct that feels nothing)
  if (A.fleeT > 0) {
    A.fleeT -= dt; const a = Math.atan2(e.pos.x - tp.x, e.pos.z - tp.z), s = T.speed * 1.05 * (1 - Math.max(0, e.slow)) * dt;
    if (!e.moveBy(Math.sin(a) * s, Math.cos(a) * s)) A.fleeT = 0; e.facing = a; e.anim.moving = true; return true;
  }
  if (A.int >= 2 && !A.fled && !e.leader && !e.T.noStagger && e.hp < e.maxHp * .22 && d < 6) { A.fled = true; A.fleeT = 1.6 + A.int * .3; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .04); return true; }
  // side-steps her swing (tactical and up, level 15+): a quick hop to the side while she winds up a blow, on a cooldown
  A.dodgeCd -= dt;
  if (A.int >= 3 && e.level >= 15 && A.dodgeCd <= 0 && d < 3.4 && g.player?.atk >= 0 && e.state === 'chase') {
    A.dodgeCd = 5 - Math.min(2.5, A.int * .4) + Math.random() * 2;
    const a = Math.atan2(tp.x - e.pos.x, tp.z - e.pos.z) + (Math.random() < .5 ? 1 : -1) * Math.PI / 2;
    e.knock.set(Math.sin(a) * 9, 0, Math.cos(a) * 9); e.hop = Math.max(e.hop || 0, .01); e.vy = 3;
  }
  return false;
}
