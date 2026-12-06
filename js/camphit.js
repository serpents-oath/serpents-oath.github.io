// Roy 06.12 (CAMPAIGN ONLY): "The monsters in the campaign too need to be more responsive, in terms of the FEEDBACK they give
// when they take a hit." What a blow already did in both games (kept as it was): the white blink (Enemy.damage, .09 s), the
// impact spark (hitfx.js), the weapon's impact sound and the monster's cry (Enemy.hitSound, hitreact.js), the model's recoil
// (hitreact.js RECOIL), the Maple-style knockback (knockback.js) and the pose hit-stop of a basic blow (main.js visualStop).
// Measured in the campaign before this (a level-matched boar / skeleton / wolf / satyr, a sword): the campaign's monsters have
// about twice the online HP (campttk.js), so every blow is a 4-9% share; the knockback's slide was 3-10 cm and its body
// reaction (hitreact.js BIG_HIT, over 30%) never fired. The Divine Paths skills (js/divine/runtime.js) pass knock 0, so their
// blows gave no knockback, no flinch and no hit-stop at all.
// What this adds, on top, for every blow from her side that lands on a living monster (Enemy.damage calls g.campHit; the
// campaign's page installs it, main.js, so BETA ONLINE never has g.campHit and runs exactly as before):
//   1. FLASH: the white blink turns red for a breath before the body comes back (longer on a crit and a skill's blow). One
//      shared material, so the rig batch still draws the blinking rig merged (rigbatch.js flashOn): no extra draws.
//   2. STAGGER: a regular monster that is only chasing (never in a wind-up, a strike, its own move or a stun: its telegraphs
//      stay as they were) is held for a short stagger, at most once per ICD seconds per monster, so a 3-4 tick skill
//      staggers it once. A boss, a giant, a noStagger or a turret body only flinches (a small one), never interrupted.
//   3. BODY REACTION: with that stagger (and a boss's crit, small), hitreact.js plays the body plan's recoil it used to keep
//      for a 30% blow (react: the same layer, the same rate limit), and the monster's knock cry.
//   4. KNOCKBACK proportional to the blow (its share of the max HP), more for a crit and a skill, through the monster's own
//      collision-safe slide (Enemy.knock -> moveBy); never a boss, a turret, a flyer or a mimic; a heavy body a little.
//   5. HIT-STOP: a crit holds her pose and the monster's a little longer (main.js visualStop, the pose stop a basic blow
//      already has); a skill's first blow on a target gets a short one too (at most one per STOP.gap s).
//   6. SPARKS: a crit or a skill's blow throws a second, bigger spark burst at the contact point (hitfx.js pool).
// Roy 06.12 (second ask, the 4-blow combo: "more drama: a small jump/lunge on the last strike, and on one of the attacks a 10%
// SLOWMO"): CHAIN below. Blows 1-3 keep their own swings and add a little more pose hit-stop and knockback each; the 4th (the
// loop's last move, not the charged strike) is the finisher: a longer step in toward the foe ahead with a small hop (only with a
// foe in front, never into it, never into deep water or off a drop; Actor.moveBy's own walls and slopes), and when it lands on a
// monster: the longest pose hit-stop, a bigger knockback and stagger, a camera punch along the blow, the body reaction with the
// knock cry, and a slow-motion beat (main.js g.slowmo: the world at x0.12 for .15 s of real time, one at a time, never stacked,
// never paused / in a scene / online). Damage, the combo's window and the input timing are untouched. The juice switch (pref
// combatJuice / ?juice=, combatfeel.js) turns the camera punch, the hop and the slow motion down ('low') or off.
// Nothing here changes damage, HP, the level rule, cooldowns or stamina. Per frame: one small updater over the monsters
// whose blink is still white (a module array, swap-removed; no allocation). THE SWITCH: ?camphit=0 leaves all of it out.
import * as THREE from './three.module.min.js';
import { speedFor } from './knockback.js';
import { juiceK, CAM as FEEL_CAM, LUNGE, DASH } from './combatfeel.js';
import { Player } from './entities.js';

export const CAMPHIT = Object.freeze({
  white: .06,                 // s of white before the red (the blink's whole length below)
  red: .08, redBig: .12,      // s of red after it (a crit / a skill's blow: redBig)
  icd: .55, icdLeader: .9,    // s, per monster: a stagger + body reaction at most this often (a many-tick skill: once)
  stag: .16, stagBig: .24,    // s of stagger for a chasing regular monster (a crit / a skill's blow: stagBig)
  bossIcd: 1.2, bossFlinch: .16, // a boss: a small flinch (the animators' Enemy.flinch), its body reaction only on a crit
  kb: Object.freeze({ base: .12, share: 2.2, crit: 1.4, skill: 1.25, max: .5, heavyK: .4 }), // m of slide: base + share x (blow / max HP)
  stop: Object.freeze({ crit: .075, skill: .045, gap: .15 }), // s of pose hit-stop
});
// the 4-blow chain (basic blows by her move's index in the loop; the finisher is the loop's last). AAA practice (ledger): light
// hits 3-4 frames of hit-stop, the finisher 6+; a step in on the last hit; a short time dip only on the finisher that connects
export const CHAIN = Object.freeze({
  stop: [.05, .056, .064], kb: [1, 1.08, 1.16],  // blows 1-3: pose hit-stop (s) and knockback factor, rising
  fin: Object.freeze({ stop: .1, kb: 1.75, stag: .34, jolt: 1.6, shake: .24, slowK: .12, slowS: .15, lunge: .45, hop: .22 }),
  // fin: pose stop (s), knockback x, stagger (s), camera jolt x CAM.finJolt, shake, slow motion (time x slowK for slowS real s),
  //      extra step in (m, bounded by the foe: never closer than LUNGE.stop to its body), hop height (m, visual: Player.fxLift)
});
const hop = { p: null, t0: 0, dur: 0, h: 0, v: 0 }; // the finisher's hop (one at a time)
export const CAMPHIT_ON = !(typeof location !== 'undefined' && /[?&]camphit=0(&|$)/.test(location.search));
const RED = new THREE.MeshBasicMaterial({ color: '#ff2a1e' }); // the red half of the blink (one material: the rig batch keeps the rig merged)
const live = []; // monsters whose blink turns red at e._chR (g.time)
const one = [{ o: null, kind: 'e' }]; // visualStop's list, reused
let lastStop = -9;

const bossy = (e) => !!(e.T.boss || e.T.bossScale || e.boss || e.giant);
const BUSY = new Set(['chase']); // the only state a stagger may cut into (wind-ups, strikes, moves keep their old rules)

export function installCampHit(g) {
  if (g.campHit) return g.campHit; // (a second campaign start on the same page: already in)
  if (!CAMPHIT_ON) return null; // ?camphit=0: the campaign's blows as before (A/B, the old tests' rules)
  g.campHitStats = { hits: 0, staggers: 0, reacts: 0, knocks: 0, stops: 0, sparks: 0, reds: 0 };
  g.campHit = (e, amount, from, o, heavy) => campHit(g, e, amount, from, o, heavy);
  g.updaters.push({ fn: () => { tick(g); } }); // (never returns false: it stays for the page)
  // the finisher's step in and hop: after the move starts as it always did (Player.startMove untouched), its step grows
  const start0 = Player.prototype.startMove;
  if (!start0.campHit) Player.prototype.startMove = Object.assign(function (st, i, ctl, mv, moving, cm = 1) {
    const r = start0.call(this, st, i, ctl, mv, moving, cm);
    try { finStart(g, this, st, i, cm); } catch (err) { /* the feel never breaks a blow */ }
    return r;
  }, { campHit: true });
  return g.campHit;
}

function finStart(g, p, st, i, cm) {
  p._chFin = false;
  if (p !== g.player || cm > 1 || !st?.steps || st.ranged || g.basicIsSpell?.() || p.mounted || p.boat || i !== st.combos - 1) return;
  p._chFin = true;
  const foe = g.nearestEnemy?.(p.pos, LUNGE.range + 1.5); if (!foe) return;
  const fx = Math.sin(p.facing), fz = Math.cos(p.facing), dx = foe.pos.x - p.pos.x, dz = foe.pos.z - p.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-3 || (dx * fx + dz * fz) / d < LUNGE.cos) return; // (only a foe in front pulls the finisher in)
  const w = g.world, jk = juiceK(), hit = p.move?.h?.[0]?.[0] ?? .4;
  if (jk > 0 && !(p.fxLift > 0) && !(w?.depthAt && w.depthAt(p.pos.x, p.pos.z) > DASH.wet)) { hop.p = p; hop.t0 = g.time || 0; hop.dur = Math.max(.08, (p.atkDur || .4) * hit); hop.h = CHAIN.fin.hop * jk; } // (the hop: up and down before the blow lands)
  const gap = d - (foe.radius || .5) - LUNGE.stop, want = Math.min((p.stepD || 0) + CHAIN.fin.lunge, gap);
  if (!(want > (p.stepD || 0))) return; // (already at the foe: no further step, never into it)
  const tx = p.pos.x + fx * want, tz = p.pos.z + fz * want;
  if (w?.depthAt && w.depthAt(tx, tz) > DASH.wet) return; // (no lunge into deep water)
  if (w?.ground && w.ground(tx, tz) < p.pos.y - .6) return; // (nor off a drop)
  p.stepD = want;
}

function tick(g) {
  const now = g.time || 0;
  if (hop.p) { const p = hop.p, u = (now - hop.t0) / hop.dur; if (u >= 1 || p.dead || p.atk < 0) { if (p.fxLift === hop.v) p.fxLift = 0; hop.p = null; hop.v = 0; } else if (!(p.fxLift > 0) || p.fxLift === hop.v) { hop.v = p.fxLift = hop.h * Math.sin(Math.PI * u); } }
  for (let i = live.length - 1; i >= 0; i--) {
    const e = live[i];
    if (e.dead || !(e.flashT > 0) || e.petT > 0) { e._chR = -1; live[i] = live[live.length - 1]; live.pop(); continue; }
    if (now < e._chR) continue;
    for (let k = 0; k < e.mats.length; k++) e.mats[k][0].material = RED;
    e._chR = -1; live[i] = live[live.length - 1]; live.pop(); g.campHitStats.reds++;
  }
}

function campHit(g, e, amount, from, o, heavy) {
  if (!e || e.dead || !(e.hp > 0) || !(amount > 0) || o.dot) return;
  const S = g.campHitStats, T = e.T, now = g.time || 0, mine = o.expect > 0 || !!o.cp; // (o.expect: main.js hitEnemy / hitLines, her own blow)
  const later = !!(o.tick2 || o.mline), skill = !!(o.skill || o.cp), big = !!o.crit || skill, boss = bossy(e);
  S.hits++;
  // 1. the blink: white, then red (Enemy.damage has just put WHITE on and flashT = .09)
  if (e.petT <= 0 && e.mats) {
    const red = big ? CAMPHIT.redBig : CAMPHIT.red;
    e.flashT = Math.max(e.flashT, CAMPHIT.white + red);
    if (!(e._chR > 0)) live.push(e);
    e._chR = now + CAMPHIT.white;
  }
  const jk = juiceK();
  const C = e._ch || (e._ch = { at: -9 });
  // her basic blow's place in the 4-blow loop (Player.startMove: _chFin, the loop's last move; combo: its index)
  const P = g.player, basic = mine && !skill && !later && P && P.atk >= 0 && !P.charged && !o.ranged;
  const fin = basic && !!P._chFin, ci = basic ? Math.min(2, P.combo | 0) : -1;
  // 2-3. stagger and body reaction (once per ICD per monster), or a boss's small flinch
  if (boss || T.noStagger || T.turret) {
    e.flinch = Math.max(e.flinch || 0, CAMPHIT.bossFlinch);
    if ((o.crit || fin) && !later && now - C.at >= CAMPHIT.bossIcd && jk > 0) { C.at = now; react(g, e, from, S); }
  } else if (!later && (fin || now - C.at >= (e.leader ? CAMPHIT.icdLeader : CAMPHIT.icd))) {
    C.at = now;
    const stag = fin ? CHAIN.fin.stag : big ? CAMPHIT.stagBig : CAMPHIT.stag;
    const free = BUSY.has(e.state) && !e.feat && !e.mabS && !(e.stunT > 0) && !e.hidden;
    if (free) { e.state = 'stagger'; e.t = stag; S.staggers++; }
    else if (e.state === 'stagger') e.t = Math.max(e.t, stag);
    e.flinch = Math.max(e.flinch || 0, big || fin ? .34 : .26);
    if (jk > 0) react(g, e, from, S);
  }
  // 4. knockback by the blow's share of its life (a skill of the Divine Paths passes knock 0 by default: it gets it too)
  const noKnock = o.knock === 0 && !o.cp;
  if (!later && !noKnock && !boss && !T.turret && !T.mimic && !e.flying && !T.flying && from && e.knock) {
    const share = Math.min(1, amount / Math.max(1, e.maxHp));
    let d = Math.min(CAMPHIT.kb.max, CAMPHIT.kb.base + share * CAMPHIT.kb.share) * (o.crit ? CAMPHIT.kb.crit : 1) * (skill ? CAMPHIT.kb.skill : 1);
    d *= fin ? CHAIN.fin.kb : ci >= 0 ? CHAIN.kb[ci] : 1;
    if (T.heavy || T.stone) d *= CAMPHIT.kb.heavyK;
    d = Math.min(CAMPHIT.kb.max * CHAIN.fin.kb, d);
    const v = speedFor(d), a = Math.atan2(e.pos.x - from.x, e.pos.z - from.z);
    if (Number.isFinite(a) && e.knock.length() < v) { e.knock.set(Math.sin(a) * v, 0, Math.cos(a) * v); S.knocks++; }
  }
  if (!mine || later) return;
  // 5. hit-stop: the chain's rising pose stop (main.js playerHit's own stop is the floor: visualStop keeps the longer), the
  //    finisher's, a crit's, and a skill's blow
  if (g.visualStop) {
    const s0 = fin ? CHAIN.fin.stop : ci >= 0 ? CHAIN.stop[ci] : 0, s1 = o.crit ? CAMPHIT.stop.crit : skill && now - lastStop >= CAMPHIT.stop.gap ? CAMPHIT.stop.skill : 0, st = Math.max(s0, s1);
    if (st > 0) { if (skill) lastStop = now; one[0].o = e; g.visualStop(st, one); one[0].o = null; S.stops++; }
  }
  // the finisher that lands: camera punch along the blow, the slow-motion beat (once per swing: g.slowmo never stacks)
  if (fin && jk > 0 && P._chFinAt !== P.atkInst) {
    P._chFinAt = P.atkInst; S.fins = (S.fins || 0) + 1;
    g.impact?.(FEEL_CAM.finJolt * CHAIN.fin.jolt * jk, Math.sin(P.facing), Math.cos(P.facing)); g.shake?.(CHAIN.fin.shake * jk);
    if (g.slowmo?.(CHAIN.fin.slowS * jk, CHAIN.fin.slowK)) S.slowmo = (S.slowmo || 0) + 1;
  }
  // 6. a second, bigger spark at the contact point (the pooled hitfx.js sprites)
  if (big && g.hitFx?.burst && g.hitFx.lastE === e && g.hitFx.last) { g.hitFx.burst(g.hitFx.last, null, { big: true, style: 2, anchor: e.pos }); S.sparks++; }
}

function react(g, e, from, S) {
  const H = g.hitReact; if (!H?.react) return;
  if (H.react(e, from)) S.reacts++;
}
