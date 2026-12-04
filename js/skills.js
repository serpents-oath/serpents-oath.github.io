// The Serpent's Oath: skills (Arms agent). castSkill(g, id) checks the rules and starts a skill;
// SkillFx holds every lasting visual (projectiles, waves, fog, eye marks, lightning, threads, rings).
// All damage goes through g.hitEnemy so crits, weapon specials and EXP keep working.
//
// State this module sets for the engine:
//   g.playerHidden = {x, z, r, until} while Dark Fog stands (null afterwards)       until is in g.time seconds
//   g.critBonus    = crit chance added to the player's hits (fog: while V stands inside it; prophecy: while active)
//   e.marked       = g.time until which Tiresias' eye marks the enemy (+damage taken, handled by Enemy.damage)
//   g.revealHidden?.(radius) is called when the prophecy is cast
import * as campSta from './campsta.js';
import * as THREE from './three.module.min.js';
import { SKILLS, NEEDS_TEXT, meetsNeeds } from './weapons.js';
import * as AUD from './audio.js';
import { t } from './i18n.js';
import { Ally, angTo, lerpAng } from './entities.js';
import { makeVillager } from './cast.js';
import * as CASTNS from './cast.js';
import { animateRig, mat, armIK, aimHand } from './models.js';
import * as MODELS from './models.js';
import { BOOK_CAST, BOOK_SND, tickBuffs, clearBuffs, bless, tickWorld, clearWorld, chainProc, cheatDeath } from './skillbook.js';
import { adaptAllSkills, adaptFor, dualHand } from './skilltree.js';
import { itemInfo } from './catalog.js';
import { pxGlow, pxTag, pxify, PX, fxCount, fxLow, sparkTexture } from './pxfx.js';
import { SkillCore } from './skillcore.js'; // v31: the Path of Ascent's combat core and its packs
import { castCatalog } from './skillpacks/index.js';
import { POSE_VAR } from './posevar.js'; // (Roy 30.10: each skill its own way of playing a shared pose)
import { skillClass, castGap, levelLocked, lockLvlText, attackInterval, gcdExempt } from './skillrules.js'; // (Roy 05.11)
import { STYLE } from './entities.js';
import { paceOf, ATK_SLOW } from './catalog.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)
// round 33 (Roy's spec §18): every skill works with every weapon. The one adaptation layer (skilltree.js WEAPON_ADAPT) runs here,
// once: a skill's old weapon requirement becomes an affinity, and the weapon in hand decides pose, reach, trail and icon.
adaptAllSkills();

const PI = Math.PI, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const audio = AUD.audio;
// Atropos' Edge: carbon black with a faint cool glow and a small twill weave (16 px, hard pixels like the rest of the kit)
const _cv = new THREE.Vector3();
let CARBON = null;
function carbonMat() {
  if (CARBON) return CARBON;
  const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
  const tone = ['#0c0d10', '#16171b', '#26282f', '#1c1d22'];
  for (let y = 0; y < 16; y++) for (let i = 0; i < 16; i++) { const along = ((i >> 2) + (y >> 2)) % 2 ? y : i; x.fillStyle = tone[along & 3]; x.fillRect(i, y, 1, 1); }
  const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; // (raw colours, like pxart.js paTex)
  CARBON = mat('#ffffff', { emissive: '#34405e' }).clone(); CARBON.map = tex; CARBON.userData = { carbon: true };
  return CARBON;
}

// ---- sounds: preferred name first, then the closest existing sound (switching is one line here)
const SND = {
  dash: ['skill_dash'], whirl: ['skill_whirl'], fate: ['skill_fate'], heal: ['skill_heal'],
  quake: ['skill_smash', 'skill_quake'], thunder: ['skill_thunder', 'lightning'], gaze: ['skill_gaze'], fireball: ['skill_fireball', 'fire'],
  flurry: ['skill_flurry', 'dual_swing'], fog: ['skill_fog', 'skill_fate'], hellfire: ['skill_fog', 'skill_fireball'], wave: ['skill_wave', 'splash'], prophecy: ['skill_prophecy', 'skill_gaze'],
};
const hasSfx = (n) => !AUD.SFX_NAMES || AUD.SFX_NAMES.includes(n);
const LOUD = 1.3; // skills ring 30% louder (Roy, round 15); the 'ui' blip of a refused cast stays as it is
export function sfx(...names) { for (const n of names) if (n && hasSfx(n)) { try { audio?.sfxPlay(n, n === 'ui' ? undefined : { vol: LOUD }); } catch { /* audio not ready */ } return n; } return null; }
const sfxo = (n, o) => { if (hasSfx(n)) try { audio?.sfxPlay(n, { ...o, vol: (o?.vol ?? 1) * LOUD }); } catch { /* audio not ready */ } };
// ---- phase sounds: [t (0..1 of the cast), sfx name, opts]; played as the cast passes each moment (see phased).
// A skill listed here uses these instead of SND; per-target sounds (bolts, threads, heal ticks) live in CAST.
const each = (n, at, name, last) => Array.from({ length: n }, (_, i) => [at(i), name, { n: i + 1, last: i === n - 1 && last }]);
const PHASE_SND = {
  dash: () => [[0, 'dash_start'], [.1, 'dash_zip'], [.86, 'dash_stop']],
  whirl: (s) => [[0, 'whirl_start'], ...each(s.hits, (i) => .13 + .75 * (i + 1) / (s.hits + 1), 'whirl_spin', true)],
  fate: () => [[0, 'fate_spin']],
  heal: () => [[0, 'heal_call'], [.3, 'heal_bloom']],
  quake: () => [[0, 'quake_lift'], [.55, 'quake_slam'], [.56, 'quake_wave']],
  thunder: () => [[0, 'thunder_call'], [.52, 'thunder_roll']],
  gaze: () => [[0, 'gaze_charge'], [.45, 'gaze_flash']],
  fireball: () => [[0, 'fire_conjure'], [.45, 'fire_launch']],
  flurry: (s) => [[0, 'flurry_start'], ...each(s.hits, (i) => .06 + i * (.84 / s.hits), 'flurry_stab', true)],
  fog: () => [[0, 'fog_gather'], [.4, 'fog_burst'], [.45, 'fog_linger']],
  wave: () => [[0, 'wave_rise', { vol: .8 }], [.42, 'wave_rise']],
  prophecy: () => [[0, 'prophecy_call'], [.5, 'prophecy_reveal']],
  oath: () => [[0, 'oath_crouch'], [.12, 'oath_launch'], [.45, 'oath_hang'], [.68, 'oath_fall'], [.78, 'oath_smash'], [.785, 'oath_beam'], [.8, 'oath_wave']],
  rise: (s) => [[0, 'rise_summon'], ...each(s.count, (i) => .25 + i / s.count * .65, 'rise_shade'), ...each(Math.floor(s.count / 4), (i) => .25 + (i * 4 + 3) / s.count * .65, 'rise_quake'), [.93, 'rise_cry']],
  zeus: () => [[0, 'zeus_rise'], [.3, 'zeus_wave', { n: 1 }], [.48, 'zeus_wave', { n: 2 }], [.66, 'zeus_wave', { n: 3 }], [.86, 'zeus_clap'], [.87, 'oath_beam'], [.9, 'thunder_roll']],
};
// wrap a cast's tick so the phase sounds fire as t passes them (the t = 0 ones play at once)
function phased(list, tick) {
  list = list.slice().sort((a, b) => a[0] - b[0]); let i = 0;
  const fire = (t) => { while (i < list.length && t >= list[i][0]) { const [, n, o] = list[i++]; sfxo(n, o); } };
  fire(0);
  return (dt, t) => { fire(t); if (tick) tick(dt, t); };
}

// ---- helpers
const alive = (e) => e && !e.dead && e.state !== 'spawn';
const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const fwd = (p) => [Math.sin(p.facing), Math.cos(p.facing)];
function foes(g, x, z, r) {
  const out = [];
  for (const e of g.enemies || []) if (alive(e) && Math.hypot(e.pos.x - x, e.pos.z - z) < r + hitR(e)) out.push(e);
  return out;
}
function angleOff(p, e) {
  let d = Math.abs(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - p.facing) % (PI * 2);
  return d > PI ? PI * 2 - d : d;
}
const inCone = (p, e, range, half) => flatDist(p.pos, e.pos) < range + hitR(e) && (angleOff(p, e) < half || flatDist(p.pos, e.pos) < 1);
const topOf = (e) => V3(e.pos.x, e.pos.y + (e.T?.height || 1.8) * .6, e.pos.z);
const lvlMul = (g) => 1 + ((g.hero?.level || 1) - 1) * .06;

// ---------------------------------------------------------------------------------------------
// castSkill
// ---------------------------------------------------------------------------------------------
// Roy 05.11 (skillrules.js): a skill with no cooldown still waits out its own animation before it can be cast again (a skill
// cuts into a skill, v31: without this wait, the same key could cut its own cast again and again, faster than it plays). The
// mage's basic spells keep their own rhythm (no wait, as before)
// Roy 05.11 (B): the shared gate, one basic blow of the weapon in hand (it carries her attack speed)
export const skillGate = (H) => { const W = H?.W; return W ? attackInterval(STYLE[W.style] || STYLE.blade, paceOf(W), ATK_SLOW) : .5; };
const closeGate = (H, s) => { if (!gcdExempt(s)) { H.gcd = skillGate(H); H.gcdMax = H.gcd; } };
export const cdAfterCast = (s) => (s.cd > 0 || skillClass(s) === 'basic' ? s.cd || 0 : castGap(s));
const payMana = (g, H, s) => { if (g.campSta) campSta.pay(g, s); else H.mp -= s.mana || 0; }; // Roy 03.12: the campaign's skills cost stamina only
export function castSkill(g, id) {
  const s = SKILLS[id], H = g.hero, p = g.player;
  g.interruptSkill ||= (why) => interruptSkill(g, why); // (entities.js: deep water cuts a skill she is in; it cannot import this file)
  if (s?.switchMain) { g.jobs?.switchMain?.(); return true; } // BETA ONLINE JOBS: Switch Main (online/jobswitch.js)
  if (s?.mount) return !!g.vehicles?.callMount?.(); // round 30: Call mount (mounts.js) summons or sends off, riding or not (vehicles.js)
  if (!s || !H || !p || !(H.skills || []).includes(id)) return false;
  if (s.passive) return false; // (Roy 25.11, online warrior / archer: a passive skill is never cast)
  if (levelLocked(s, H.level)) { g.ui?.toast?.(t(lockLvlText(s)), 2600); sfx('ui'); return false; } // Roy 05.11: owned under the level it opens at now (skillrules.js)
  // round 31 (Roy): a double cast (Achilles' Spear). While its first cast's mark waits (fx.recasts), the key does the second, free
  const rc = g.skillFx?.recasts?.[id];
  if (rc) { if (rc.ready && rc.fire?.() !== false) return true; sfx('ui'); return false; }
  if ((H.cds[id] || 0) > 0) { sfx('ui'); return false; }
  if ((H.gcd || 0) > 0 && !gcdExempt(s)) return false; // Roy 05.11 (B): never faster than her basic blow (skillrules.js; a held key just waits, no refusal sound)
  if (!meetsNeeds(s, H.W.style, H)) { g.ui?.toast?.(t(NEEDS_TEXT[s.needs]), 2500); sfx('ui'); return false; } // (round 33: no skill names a weapon any more, adaptAllSkills; kept for a skill another module adds with one)
  const adapt = adaptFor(H, itemInfo); // round 33: the weapon in hand (skilltree.js WEAPON_ADAPT)
  if (g.campSta ? !campSta.canPay(g, s) : H.mp < s.mana) { if (g.campSta) { campSta.refused(g); g.floatAt?.(p.pos, 'ST', 'miss', 2.4); } else g.floatAt?.(p.pos, 'MP', 'miss', 2.4); sfx('ui'); return false; } // (campsta.js: the campaign pays stamina)
  // round 30: a skill that does its own thing (the mount's call the MOUNTS work adds: s.onCast(g, p, s), false = refused).
  // No pose, no wind-up; it works from the saddle, the water or the boat when the skill is marked anyState (main.js castFromSlot)
  if (s.onCast) {
    if (p.dead || (!s.anyState && (p.mounted || p.boat))) return false;
    if (s.onCast(g, p, s) === false) return false;
    payMana(g, H, s); H.cds[id] = s.cd || 0; g.syncHud?.(true);
    g.onSkillCast?.(id, null); // (BETA ONLINE: the others draw its light, online/remotefx.js)
    g.fx2d?.cast(id, p, null); // the hand-drawn 2D layer (fx2d.js)
    return true;
  }
  // round 30 (Roy): a blessing she casts on the move (Atropos' Edge, Skin of Stone): no stop, no pose, no turn; she keeps walking
  // or running at full pace while the cast's light and sound play out around her
  if (s.onMove) {
    if (p.dead || p.mounted || p.boat) return false;
    payMana(g, H, s); H.cds[id] = cdAfterCast(s); closeGate(H, s);
    let tick = (CAST[id] || (() => null))(g, p, s, null) || null, k = 0;
    if (PHASE_SND[id]) tick = phased(PHASE_SND[id](s), tick);
    else if (!s.lateSound) sfx(...(SND[id] || []));
    const dur = s.dur || .5;
    (g.updaters || []).push({ fn: (dt) => { if (p.dead) return false; k = Math.min(1, k + dt / dur); tick?.(dt, k); return k < 1; } });
    g.syncHud?.(true);
    g.onSkillCast?.(id, g.nearestEnemy?.(p.pos, (s.aim || 8) * adaptFor(H, itemInfo).reach));
    g.fx2d?.cast(id, p, null);
    return true;
  }
  // round 31 (Roy): every skill is cast on the move, and mid-swing too (the swing gives way); not mid-roll, mid-skill or mid-draught
  if (p.dead || p.mounted || p.boat || p.roll >= 0 || p.drinkT >= 0) return false;
  // v31 (Roy): a skill cuts into the one still running (Q while R works: R stops, Q goes), once Q's own cooldown and mana
  // allowed it (checked above: a refused Q leaves R alone). An ultimate whose impact has begun plays out (skillLocked).
  if (p.skillT >= 0) { if (skillLocked(g)) { sfx('ui'); return false; } interruptSkill(g, 'recast'); }
  if (p.atk >= 0) p.cancelAttack?.(); if (p.charge >= 0) p.cancelCharge?.();
  payMana(g, H, s); H.cds[id] = cdAfterCast(s); closeGate(H, s);
  // Roy 03.11: in Mouse and keyboard mode the skill goes toward the cursor: she turns to its ground point at once, the foe under the
  // cursor (or standing at it) is the target, and nothing else is auto-locked; with the cursor over a window, or in the other
  // schemes, the nearest foe as before (mouseaim.js)
  // (Roy 05.11: the controller and Keyboard only get the aim assist instead, aimassist.js: the foe inside a narrow cone that way, never one behind)
  const reach = (s.aim || 8) * adapt.reach, am = g.mouseAim?.(reach) || g.assistAim?.(reach);
  const tgt = am ? am.foe : g.nearestEnemy?.(p.pos, reach); // a spear finds a foe a little further off, a pair of daggers a little closer
  p.castAim = am && (am.foe || !am.assist) ? am.pt : null; // (Cast reads it as c.aim: the point ground skills and leaps land on, clamped to their range)
  p.skillAdapt = adapt; p.skillDual = adapt.dual ? s.dualPattern || null : null; // (addendum §6: how a pair shows this skill's hits; never extra hits)
  if (tgt) p.facing = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z);
  else if (am && Math.hypot(am.pt.x - p.pos.x, am.pt.z - p.pos.z) > .05) p.facing = Math.atan2(am.pt.x - p.pos.x, am.pt.z - p.pos.z);
  p.atk = -1; p.atkQ = 0; p.block = false; p.calmT = 0;
  p.skillId = id; p.skillAnim = s.anim; p.skillPV = POSE_VAR[id] || 0; p.skillDur = s.dur; p.skillT = 0; p.skillMove = s.move || 0;
  p.skillNoRoll = !!s.ult; p.skillCarry = CARRIES.has(id) || !!s.carry; // round 31: a roll may cut into a skill (entities.js): never an ultimate; one that carries her just stops
  // the cast's token: the skill's delayed blows (SkillFx.after) made while it runs belong to it, and die with it if cut
  const fx = g.skillFx, tok = p.skillToken = { id, cancelled: false, serial: (p.skillSerial = (p.skillSerial || 0) + 1) };
  if (fx) fx.owner = tok;
  const n0 = fx?.live.length ?? 0;
  let tick; try { tick = (CAST[id] || (() => null))(g, p, s, tgt) || null; } finally { if (fx) fx.owner = null; p.castAim = null; }
  tok.pose = fx ? fx.live.slice(n0) : []; // (what the skill set up around her as it began: its pose's effects, gone if it is cut; what it launches later keeps living)
  if (PHASE_SND[id]) tick = phased(PHASE_SND[id](s), tick);
  else if (!s.lateSound) sfx(...(SND[id] || []));
  p.skillTick = tick && ((dt, t) => { if (tok.cancelled) return; if (fx) fx.owner = tok; try { return tick(dt, t); } finally { if (fx) fx.owner = null; } });
  g.syncHud?.(true);
  g.onSkillCast?.(id, tgt);
  g.fx2d?.cast(id, p, tgt, { tok }); // the hand-drawn 2D layer (fx2d.js: its recipe from the skill's data)
  return true;
}

// v31 (Roy): one skill cutting into another. An ultimate is locked once its impact has begun: a catalog one from its first
// blow (skillcore.js Cast.locked), an old one from the moment its sequence commits (ULT_LOCK, a share of its pose)
const ULT_LOCK = { oath: .12, zeus: .3, rise: .3 }; // (the rest: .25)
export function skillLocked(g) {
  const p = g.player, s = SKILLS[p?.skillId]; if (!p || p.skillT < 0 || !s?.ult) return false;
  if (s.catalog) return !!g.skillCore?.posed()?.locked;
  return p.skillT >= (ULT_LOCK[s.id] ?? .25);
}
// stop the skill she is casting, cleanly: its per-frame tick stops (blows it had not dealt never land), its delayed blows
// are dropped, a catalog cast drops its pending events and pose effects (skillcore.js Cast.interrupt); what already left
// her (a projectile in flight, a field on the ground, a status on a foe) keeps living. Returns the id it stopped.
export function interruptSkill(g, reason = 'interrupt') {
  const p = g.player; if (!p || p.skillT < 0) return null;
  const id = p.skillId;
  const tok = p.skillToken;
  if (tok && !tok.cancelled) {
    tok.cancelled = true;
    const fx = g.skillFx; for (const e of tok.pose || []) { const i = fx.live.indexOf(e); if (i >= 0) { fx.live.splice(i, 1); fx.drop(e.obj); } }
  }
  if (SKILLS[id]?.catalog) g.skillCore?.posed()?.interrupt(reason);
  p.skillT = -1; if (p.anim) p.anim.skill = null; p.skillTick = null; p.skillMove = 0; p.skillId = null; p.skillWalk = false; p.skillNoRoll = false;
  p.lift = 0; if (g.cam) g.cam.kick = 1;
  g.skillCore?.emit('interruptSkill', { id, reason });
  return id;
}

// skills that carry her themselves (a roll cuts them short instead of letting them play on behind it)
const CARRIES = new Set(['dash', 'charge', 'bound', 'pierce', 'flurry', 'leap', 'blink', 'thousand', 'myrmidons', 'colossus', 'shuttle']);
// each returns the per-frame tick (dt, t) the Player calls while the skill runs (t 0 -> 1)
const once = (at, fn) => { let done = false; return (dt, t) => { if (!done && t >= at) { done = true; fn(); } }; };
const CAST = {
  // The Serpent's Oath (ultimate): crouch, launch skyward inside coiling golden serpents, hang, then crash down on everything within 10 m
  oath(g, p, s) {
    const R = s.radius, hit = new Set(); let landed = false, hung = false;
    p.inv = Math.max(p.inv || 0, s.dur + .4);
    g.skillFx.ring(p.pos, { r0: .4, r1: 2.4, color: '#ffd24a', life: .4 });
    g.skillFx.serpents(p, s.dur * .8);
    g.flash?.(.08, '#ffe9a0');
    return (dt, t) => {
      const up = t < .12 ? 0 : t < .45 ? 1 - (1 - (t - .12) / .33) ** 3 : t < .68 ? 1 + Math.sin((t - .45) / .23 * PI) * .06 : t < .78 ? 1 - ((t - .68) / .1) ** 2 : 0;
      p.lift = up * 3.6; if (g.cam) g.cam.kick = 1 + up * .28;
      if (t < .7) p.facing += dt * (t < .45 ? 14 : 4);
      if (t > .12 && t < .7 && Math.random() < .8) g.fx.spawn(V3(p.pos.x + (Math.random() - .5) * 2, p.pos.y + p.lift + Math.random() * 2, p.pos.z + (Math.random() - .5) * 2), 2, { colors: ['#ffd24a', '#fff2b0', '#ffffff'], speed: 1.4, gravity: -1, life: .6, size: .12 });
      if (!hung && t >= .45) { hung = true; g.skillFx.halo(p, .4); g.shake(.2); }
      if (!landed && t >= .78) {
        landed = true; p.lift = 0;
        const c = V3(p.pos.x, p.pos.y, p.pos.z);
        g.shake(.95); g.hitstop(.18); g.flash?.(.28, '#fff0b0');
        if (!p.rig?.hovering) g.skillFx.smash(c, R * .7); g.skillFx.beam(c, .9, '#ffd24a'); // winged (round 26): she comes down to a hover, no cracks under her
        g.skillFx.ring(c, { r0: .5, r1: R, color: '#ffd24a', life: .7 });
        g.skillFx.ring(c, { r0: .5, r1: R * .7, color: '#ffffff', life: .5 });
        g.skillFx.ring(c, { r0: R * .6, r1: R * 1.15, color: '#ff9a3a', life: .9, opacity: .6 });
        for (const e of foes(g, c.x, c.z, R * .45)) { hit.add(e); g.hitEnemy(e, s.power * 1.2, true, c, { stun: s.stun, knock: s.knock, snd: 'crush' }); }
        g.skillFx.shock(c, R, .55, (e) => { if (hit.has(e)) return; hit.add(e); g.hitEnemy(e, s.power, true, c, { stun: s.stun, knock: s.knock, snd: 'crush' }); });
        g.fx.spawn(V3(c.x, c.y + .4, c.z), 50, { colors: ['#ffd24a', '#fff2b0', '#c8a878', '#8a7058'], speed: 11, life: 1, gravity: 12, size: .22, spread: 1.2 });
      }
      if (t >= .99) { p.lift = 0; if (g.cam) g.cam.kick = 1; }
    };
  },
  // Wrath of Olympus (ultimate, top tier): V lifts off the ground, the sky darkens, three waves of lightning find
  // every foe within 16 m, then one last thunderclap from the sky floors them all
  zeus(g, p, s) {
    const R = s.radius, at = [.3, .48, .66], done = at.map(() => false); let clap = false;
    p.inv = Math.max(p.inv || 0, s.dur + .5);
    g.skillFx.ring(p.pos, { r0: .4, r1: R, color: '#bfe4ff', life: 1.4, opacity: .5 });
    g.skillFx.glyphs?.(p, s.dur);
    g.flash?.(.12, '#2a3460'); g.shake(.25);
    const strike = (pos, power, e) => {
      g.skillFx.skyBolt(pos);
      if (e && alive(e)) { g.hitEnemy(e, power, true, p.pos, { magic: true, stun: s.stun, el: 'lightning' }); sfx('thunder_bolt'); }
    };
    return (dt, t) => {
      const up = t < .15 ? t / .15 : t < .82 ? 1 : Math.max(0, 1 - (t - .82) / .12);
      p.lift = up * 1.6; if (g.cam) g.cam.kick = 1 + up * .22;
      if (Math.random() < .5) g.fx.spawn(V3(p.pos.x + (Math.random() - .5) * 1.4, p.pos.y + p.lift + 1 + Math.random(), p.pos.z + (Math.random() - .5) * 1.4), 1, { colors: ['#bfe4ff', '#ffffff'], speed: 2.4, life: .3, size: .08 });
      at.forEach((w, i) => {
        if (done[i] || t < w) return; done[i] = true;
        const list = foes(g, p.pos.x, p.pos.z, R);
        list.forEach((e, j) => g.skillFx.after(j * .03, () => strike(e.pos.clone(), s.power, e)));
        // the storm also hits open ground around her, so even an empty field looks like the end of the world
        for (let k = 0; k < 5; k++) { const a = Math.random() * PI * 2, d = 3 + Math.random() * (R - 3); g.skillFx.after(Math.random() * .25, () => g.skillFx.skyBolt(V3(p.pos.x + Math.sin(a) * d, p.pos.y, p.pos.z + Math.cos(a) * d))); }
        g.flash?.(.2, '#d8ecff'); g.shake(.35); g.hitstop(.05);
      });
      if (!clap && t >= .86) {
        clap = true; p.lift = 0;
        const c = V3(p.pos.x, p.pos.y, p.pos.z);
        g.flash?.(.35, '#ffffff'); g.shake(1); g.hitstop(.16);
        g.skillFx.beam(c, 1.1, '#bfe4ff');
        g.skillFx.ring(c, { r0: .5, r1: R, color: '#ffffff', life: .7 });
        g.skillFx.ring(c, { r0: R * .5, r1: R * 1.1, color: '#6aa8ff', life: 1, opacity: .6 });
        for (const e of foes(g, c.x, c.z, R)) g.hitEnemy(e, s.final, true, c, { magic: true, stun: s.stun * 2, knock: s.knock, el: 'lightning' });
        g.fx.spawn(V3(c.x, c.y + .5, c.z), 60, { colors: ['#bfe4ff', '#ffffff', '#6aa8ff'], speed: 12, life: 1, gravity: 6, size: .2, spread: 1.4 });
      }
      if (t >= .99) { p.lift = 0; if (g.cam) g.cam.kick = 1; }
    };
  },
  // RISE (ultimate): twenty of the dead climb out of the ground around V and fight for her (Shade, below)
  rise(g, p, s) {
    const n = s.count, made = []; let k = 0;
    p.inv = Math.max(p.inv || 0, s.dur);
    g.skillFx.ring(p.pos, { r0: .4, r1: 8, color: '#5a7ae8', life: 1.2 });
    g.skillFx.ring(p.pos, { r0: .3, r1: 5, color: '#c8d8ff', life: .9 });
    g.skillFx.glyphs?.(p, s.dur);
    g.flash?.(.1, '#8aa8ff');
    // old summons fade first so there are never more than twenty
    for (const a of g.allies) if (a.shade) a.life = Math.min(a.life, .8);
    return (dt, t) => {
      while (k < n && t >= .25 + k / n * .65) {
        const ring = k % 3, a = k * 2.399 + Math.random() * .3, r = 2.4 + ring * 2.1 + Math.random() * .8;
        const at = riseSpot(g, p.pos.x + Math.sin(a) * r, p.pos.z + Math.cos(a) * r); k++;
        if (!at) continue; // never out of a wall or a rock
        const sh = new Shade(g, k + Math.floor(g.time * 7) * 31, at[0], at[1], s);
        sh.facing = a; g.allies.push(sh); made.push(sh);
        g.skillFx.ring(sh.pos, { r0: .2, r1: 1.4, color: sh.hue, life: .6 });
        g.fx.spawn(V3(sh.pos.x, sh.pos.y + .2, sh.pos.z), 10, { colors: [sh.hue, '#c8d8ff', '#1a2448'], speed: 3, gravity: -2, life: .9, size: .14, spread: .4 });
        if (k % 4 === 0) g.shake(.12);
      }
    };
  },
  // Hermes' Stride: a 4.5 m dash that strikes the FIRST monster passed (Roy 07.11, v38: "shorter in distance, and must not
  // hit several monsters together"; it was 7 m and struck everything passed). Of the foes within the dash's width on a
  // step, the one nearest the start along the line is the one struck; then no more this cast.
  dash(g, p, s) {
    let hit = null, moved = 0; const x0 = p.pos.x, z0 = p.pos.z;
    p.inv = Math.max(p.inv || 0, s.dur + .1);
    g.skillFx.windTrail(p, s.dur * .9);
    return (dt, t) => {
      if (t < .1 || t > .86 || moved >= s.range) return;
      const [fx, fz] = fwd(p), step = Math.min(s.range - moved, s.range / (s.dur * .74) * dt);
      if (!p.moveBy(fx * step, fz * step)) moved = s.range; else moved += step;
      if (hit) return;
      let best = null, bd = Infinity;
      for (const e of foes(g, p.pos.x, p.pos.z, s.width)) { const d = (e.pos.x - x0) * fx + (e.pos.z - z0) * fz; if (d < bd) { bd = d; best = e; } }
      if (best) { hit = best; g.hitEnemy(best, s.power, false, p.pos); }
    };
  },
  // Cyclone of Ares: three hits all around
  whirl(g, p, s) {
    let n = 0; g.skillFx.whirlRing(p, s.dur * .9, s.radius);
    const t0 = .13, t1 = .88; // the spinning part of the pose
    return (dt, t) => {
      // a skirt of dust and embers kicked up around her feet while she turns
      if (t > t0 && t < t1) {
        const a = Math.random() * PI * 2, r = s.radius * (.55 + Math.random() * .4);
        g.fx.spawn(V3(p.pos.x + Math.sin(a) * r, p.pos.y + .15 + Math.random() * .9, p.pos.z + Math.cos(a) * r), 1, { colors: ['#ff8a5a', '#ffd0a0', '#ffffff'], speed: 2.5, gravity: -1, life: .3, size: .1 });
        if (Math.random() < .5) { // on the dragon wings (round 26) she turns in the air: no dust off her feet, the wings' downdraft instead
          if (p.rig?.hovering) g.fx.spawn(V3(p.pos.x, p.pos.y + .1, p.pos.z), 1, { colors: ['#ffffff', '#e8eef4'], speed: 3.5, gravity: -.3, life: .3, size: .07, spread: 1.1 });
          else g.fx.spawn(V3(p.pos.x, p.pos.y + .05, p.pos.z), 1, { colors: ['#a89874', '#c8b890'], speed: 3, gravity: 1, life: .4, size: .14, spread: .9 });
        }
      }
      while (n < s.hits && t >= t0 + (t1 - t0) * (n + 1) / (s.hits + 1)) {
        n++; const last = n === s.hits;
        g.skillFx.ring(V3(p.pos.x, p.pos.y + .9, p.pos.z), { r0: s.radius * .4, r1: s.radius * (last ? 1.2 : 1), color: last ? '#ffffff' : '#ff6a4a', life: .22, flat: true, opacity: .7 });
        let any = false;
        for (const e of foes(g, p.pos.x, p.pos.z, s.radius)) { any = true; g.hitEnemy(e, s.power * (last ? 1.3 : 1), last, p.pos, { knock: last ? 1.4 : .4 }); }
        if (any) { g.shake(last ? .25 : .08); if (last) g.hitstop(.06); }
      }
    };
  },
  // Atropos' Edge (round 17; it was the Thread of Fate, a slow): the thread winds round her weapon and turns it to
  // glowing carbon black, and her blows land harder while it lasts (a blessing, like the skill book's War Cry)
  fate(g, p, s) {
    g.skillFx.spindle(p, s.dur * .95);
    return once(.35, () => {
      const fx = g.skillFx, H = g.hero;
      g.fx.spawn(V3(p.pos.x, p.pos.y + 1.6, p.pos.z), 26, { colors: ['#1c1d22', '#4a4f5c', '#e8eef8', '#ffd24a'], speed: 4, gravity: 0, life: .5, size: .09, spread: .25 });
      fx.ring(p.pos, { r0: .4, r1: 2.6, color: '#9aa4b8', life: .5 });
      bless(g, 'fate', { power: s.boost * (H.stats.power - (H.temp?.power || 0)) }, s.time, '#9aa4b8', '+' + Math.round(s.boost * 100) + '%');
      fx.carbon(p, s.time);
      sfxo('fate_bind', { n: 3 });
      g.shake(.12); g.flash?.(.08, '#c8d0e0');
    });
  },
  // Holy Heal: green pillar and ankh, health over time
  heal(g, p, s) {
    return once(.3, () => {
      const H = g.hero, n = 5, part = Math.round(H.maxHp * s.heal / n);
      g.skillFx.pillar(p, s.time + .5); g.skillFx.ankh(p, s.time + .3);
      for (let i = 0; i < n; i++) g.skillFx.after(i * s.time / (n - 1), () => { if (p.dead) return; sfxo('heal_tick', { i }); p.hp += part; g.floatAt?.(p.pos, part, 'heal', 2.2); g.syncHud?.(); });
      g.flash?.(.12, '#8affa0');
    });
  },
  // Axe Smash: heavy blow in front, then a shockwave
  quake(g, p, s) {
    return once(.55, () => {
      const [fx, fz] = fwd(p), c = V3(p.pos.x + fx * s.reach, p.pos.y, p.pos.z + fz * s.reach);
      c.y = g.world?.ground ? g.world.ground(c.x, c.z) : p.pos.y;
      const hit = new Set();
      for (const e of foes(g, c.x, c.z, s.radius)) { hit.add(e); g.hitEnemy(e, s.power, true, p.pos, { stun: s.stun, ticks: 2 }); }
      g.skillFx.smash(c, s.wave);
      g.skillFx.shock(c, s.wave, .5, (e) => { if (hit.has(e)) return; hit.add(e); g.hitEnemy(e, s.wavePower, true, c, { knock: 1.5, stagger: .5, snd: 'crush' }); });
      g.shake(.42); g.hitstop(.09); g.flash?.(.1, '#ffb070');
    });
  },
  // Lightning Call: bolts on up to five foes
  thunder(g, p, s) {
    return once(.5, () => {
      const list = foes(g, p.pos.x, p.pos.z, s.radius).sort((a, b) => flatDist(a.pos, p.pos) - flatDist(b.pos, p.pos)).slice(0, s.targets);
      if (!list.length) for (let i = 0; i < 3; i++) { const a = p.facing + (i - 1) * .7, d = 4 + i; g.skillFx.after(i * .1, () => { g.skillFx.skyBolt(V3(p.pos.x + Math.sin(a) * d, p.pos.y, p.pos.z + Math.cos(a) * d)); sfx('thunder_bolt', 'lightning'); }); }
      list.forEach((e, i) => g.skillFx.after(i * .09, () => {
        if (!alive(e)) return;
        g.skillFx.skyBolt(e.pos.clone());
        g.hitEnemy(e, s.power, true, p.pos, { magic: true, stun: s.stun, el: 'lightning' });
        sfx('thunder_bolt', 'lightning'); g.flash?.(.18, '#d8ecff'); g.shake(.18);
      }));
    });
  },
  // Serpent's Gaze: petrify a cone
  gaze(g, p, s) {
    return once(.45, () => {
      g.skillFx.cone(p, s.range, s.cone, '#8fe05a', .55); let stoned = 0;
      for (const e of foes(g, p.pos.x, p.pos.z, s.range)) if (inCone(p, e, s.range, s.cone / 2)) {
        e.petrify(s.time); stoned++; g.fx.spawn(topOf(e), 12, { colors: ['#c8c4b8', '#8a867c', '#b8ffa0'], speed: 2.5, life: .6, gravity: 4 });
      }
      if (stoned) sfxo('petrify', { vol: Math.min(1.2, .7 + stoned * .1) }); g.flash?.(.1, '#b8ffa0');
    });
  },
  // Deadly Fireball: a thrown orb that explodes and burns
  fireball(g, p, s, tgt) {
    return once(.45, () => {
      const t0 = alive(tgt) ? tgt : g.nearestEnemy?.(p.pos, s.range);
      const dir = t0 ? V3(t0.pos.x - p.pos.x, 0, t0.pos.z - p.pos.z).normalize() : V3(Math.sin(p.facing), 0, Math.cos(p.facing));
      const start = V3(p.pos.x + dir.x * .7, p.pos.y + 1.2, p.pos.z + dir.z * .7);
      g.skillFx.fireball(start, dir, s, (pos, direct) => {
        for (const e of foes(g, pos.x, pos.z, s.radius)) {
          g.hitEnemy(e, s.power * (e === direct ? 1.2 : 1), true, pos, { magic: true, el: 'fire' });
          if (alive(e)) e.addDot('burn', s.burn * lvlMul(g), s.time);
        }
        g.shake(.25); g.hitstop(.05); g.flash?.(.1, '#ffb050'); sfx('fire_boom', 'skill_fireball');
      });
    });
  },
  // Fire of the Phlegethon (Hades' gift): a ring of violet fire bursts out around her, burns all it touches
  hellfire(g, p, s) {
    return once(.5, () => {
      g.skillFx.ring(p.pos, { r0: .5, r1: s.radius, color: '#b46cff', life: .55 });
      g.skillFx.ring(p.pos, { r0: .3, r1: s.radius * .7, color: '#ff7a3a', life: .45 });
      for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2, r = s.radius * (.5 + Math.random() * .5); g.fx.spawn(V3(p.pos.x + Math.sin(a) * r, p.pos.y + .2, p.pos.z + Math.cos(a) * r), 3, { colors: ['#b46cff', '#ff7a3a', '#ffd04a'], speed: 2, life: .7, gravity: -5, size: .16 }); }
      for (const e of foes(g, p.pos.x, p.pos.z, s.radius)) {
        g.hitEnemy(e, s.power, true, p.pos, { magic: true, el: 'fire', knock: .6 });
        if (alive(e)) e.addDot('burn', s.burn * lvlMul(g), s.time);
      }
      g.shake(.3); g.flash?.(.12, '#b46cff'); sfx('fire_boom', 'skill_fireball');
    });
  },
  // Dagger Flurry: six thrusts while lunging, after-images behind
  flurry(g, p, s) {
    let n = 0;
    return (dt, t) => {
      const [fx, fz] = fwd(p);
      if (t < .92) p.moveBy(fx * s.lunge / (s.dur * .92) * dt, fz * s.lunge / (s.dur * .92) * dt);
      while (n < s.hits && t >= .06 + n * (.84 / s.hits)) {
        n++; const last = n === s.hits;
        for (const e of foes(g, p.pos.x + fx * .6, p.pos.z + fz * .6, s.reach)) if (inCone(p, e, s.reach + .6, .75)) g.hitEnemy(e, s.power * (last ? 1.5 : 1), last, p.pos, { knock: last ? 1 : .25 });
        g.skillFx.ghost(p.rig, n % 2 ? '#9fe8ff' : '#e8f0ff', .32);
        g.skillFx.thrust(p, p.skillDual ? (dualHand(s, n - 1) === 'L' ? 1 : -1) : n % 2 ? 1 : -1); // (round 33: a pair's thrust leaves the hand that strikes it, right first; thrust's +1 is her left)
      }
    };
  },
  // Dark Fog: a smoke cloud that hides you
  fog(g, p, s) { return once(.4, () => g.skillFx.fogCloud(p.pos.clone(), s)); },
  // Water Wave: a wave sweeps a forward cone
  wave(g, p, s) {
    return once(.4, () => {
      const origin = p.pos.clone();
      g.skillFx.wave(p, s, (e) => {
        g.hitEnemy(e, s.power, true, origin, { magic: true, knock: 0, snd: 'water', el: null, ticks: 2 });
        if (alive(e)) e.slowBy(s.slow, s.time);
      });
      g.shake(.2);
    });
  },
  // Tiresias' Prophecy: mark every foe around with an eye, reveal hidden things
  prophecy(g, p, s) {
    return once(.5, () => {
      const fx = g.skillFx, until = fx.now() + s.time;
      const seen = foes(g, p.pos.x, p.pos.z, s.radius);
      for (const e of seen) { e.marked = until; fx.mark(e); }
      if (seen.length) sfxo('prophecy_mark', { n: seen.length });
      fx.prophecy = { until, crit: s.crit };
      fx.glyphs(p, 1.8);
      fx.ring(p.pos, { r0: 1, r1: s.radius, color: '#ffd88a', life: 1 });
      g.revealHidden?.(s.radius);
      g.flash?.(.12, '#ffe8b0');
    });
  },
};
Object.assign(CAST, BOOK_CAST); Object.assign(PHASE_SND, BOOK_SND); // the skill book's skills (skillbook.js)
// v31: every Path of Ascent skill casts through its pack (skillpacks/index.js) on the combat core (skillcore.js); the pose is
// the Player's as for any skill, the timing, hits and effects the core's (castSerial ties the pose to the cast it shows)
for (const s of Object.values(SKILLS)) if (s.catalog) CAST[s.id] = (g, p, sk, tgt) => { const c = castCatalog(g, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; };
// BETA ONLINE JOBS, phase 6 (js/online/jobt1.js): a skill a module adds after load gets its cast here (never called in the campaign)
export const addCast = (id, fn) => { CAST[id] = fn; };
export const castOf = (id) => CAST[id]; // (tests/attack_looks.mjs: which cast function a skill plays, to check two skills never share one)
for (const id of ['fate', 'heal', 'warcry', 'keres', 'prophecy', 'sunshield', 'veil', 'venomtrail']) if (SKILLS[id]) SKILLS[id].onMove = true; // (round 31: Hera's Blessing is an ultimate now, with its own pose)
 // round 30 (Roy): every self-blessing (heal, buffs, the weapon's blessing) is cast on the move; // round 30 (Roy): her sword's blessing is cast on the run (Skin of Stone: skillbook.js)

// ---------------------------------------------------------------------------------------------
// SkillFx: all lasting skill visuals (basic materials, additive where they glow; the post pass pixelates)
// ---------------------------------------------------------------------------------------------
const GEO = {};
const geo = (k, make) => GEO[k] || (GEO[k] = make());
const boxG = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const ballG = () => geo('ball', () => new THREE.IcosahedronGeometry(1, 1));
const ringG = () => geo('ring', () => new THREE.RingGeometry(.84, 1, 40));
const tubeG = () => geo('tube', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, true));
// Water Wave's curl (round 31): a profile in (z forward, y up), unit tall, swept across x (-.5...5) with its ends tapering
// low and a slow ripple along the crest. sheet: back slope over the crest into the curling lip; face: the hollow under the
// lip down to the trough; foam: the white crest along the lip. Colours run deep blue at the foot to pale at the top
function waveGeos() {
  return geo('waveCurl', () => {
    const NX = 28;
    const sweep = (prof, col) => {
      const pos = [], cols = [], idx = [], c = new THREE.Color(), n = prof.length;
      for (let i = 0; i <= NX; i++) {
        const u = i / NX, x = u - .5, taper = 1 - Math.pow(Math.abs(x) * 2, 3) * .7, rip = 1 + .07 * Math.sin(u * 17) + .04 * Math.sin(u * 41);
        for (let j = 0; j < n; j++) { const [z, y] = prof[j]; pos.push(x, y * taper * rip, z); col(c, y, j / (n - 1)); cols.push(c.r, c.g, c.b); }
      }
      for (let i = 0; i < NX; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); G.setIndex(idx); return G;
    };
    const deep = new THREE.Color('#0a3470'), mid = new THREE.Color('#1f78d0'), pale = new THREE.Color('#a8e4ff'), white = new THREE.Color('#ffffff');
    const grad = (c, y) => { if (y < .55) c.copy(deep).lerp(mid, y / .55); else c.copy(mid).lerp(pale, Math.min(1, (y - .55) / .45)); };
    const sheet = sweep([[-1.3, 0], [-1, .12], [-.7, .32], [-.42, .58], [-.2, .8], [0, .96], [.18, 1.04], [.34, 1.02], [.46, .92], [.5, .78], [.44, .64], [.34, .6]], grad);
    const face = sweep([[.3, .62], [.18, .55], [.1, .4], [.12, .2], [.22, 0]], (c, y) => c.copy(deep).lerp(mid, y * 1.3));
    const foam = sweep([[-.22, .9], [-.06, 1.02], [.12, 1.12], [.3, 1.12], [.46, 1.01], [.55, .82], [.5, .66], [.4, .6]], (c, y, k) => c.copy(white).lerp(pale, Math.abs(k - .4) * .9));
    return { sheet, face, foam };
  });
}
// (round 33, stage 9: pxfx.js pxGlow, the stepped pixel look every effect shares: five tones with a violet shade and a warm
// light, transparency in dithered steps)
const glow = pxGlow;
// a posed rig's visible meshes (outlines aside) as one geometry in world space: positions, normals and uvs (skillFx.ghost).
// Laid in the order the renderer drew them as separate see-through pieces, seen from `cam`: piece by piece back to front,
// and in each its far side's triangles before its near side's (three's two passes for a double-sided see-through piece):
// the stepped shading differs piece to piece and side to side, so the same order gives the same look. The far side's
// triangles are turned to face the camera, so it is all drawn front side only, in one pass, in the order laid here (and with
// the same shader the other effects' front-side pass uses: no shader of its own to build)
const _bkV = new THREE.Vector3(), _bkN = new THREE.Matrix3(), _bkM = new THREE.Matrix4(), _bkC = new THREE.Vector3();
function bakeRig(rig, cam) {
  rig.root.updateMatrixWorld(true);
  const list = []; let nv = 0, ni = 0;
  rig.root.traverseVisible((o) => { const G = o.isMesh && !o.userData.outline && o.geometry, P = G?.attributes?.position; if (!P) return; list.push(o); nv += P.count; ni += G.index ? G.index.count : P.count; });
  if (cam) { // (three's own sort for see-through things: render order, then the depth of each piece's bounding sphere centre, the far ones first; ties by id)
    _bkM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); cam.getWorldPosition(_bkC);
    const z = new Map(); for (const o of list) { const G = o.geometry; if (!G.boundingSphere) G.computeBoundingSphere(); z.set(o, _bkV.copy(G.boundingSphere.center).applyMatrix4(o.matrixWorld).applyMatrix4(_bkM).z); }
    list.sort((a, b) => a.renderOrder - b.renderOrder || z.get(b) - z.get(a) || a.id - b.id);
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0;
  for (const o of list) {
    const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv, e = o.matrixWorld.elements, n = _bkN.getNormalMatrix(o.matrixWorld).elements;
    const flat = (A, s) => A && !A.isInterleavedBufferAttribute && A.itemSize === s && !A.normalized && A.array; // (plain arrays: read straight)
    const pa = flat(P, 3), na = flat(N, 3);
    for (let i = 0; i < P.count; i++) {
      const j = (v + i) * 3;
      let x, y, z; if (pa) { x = pa[i * 3]; y = pa[i * 3 + 1]; z = pa[i * 3 + 2]; } else { x = P.getX(i); y = P.getY(i); z = P.getZ(i); }
      pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (N) {
        if (na) { x = na[i * 3]; y = na[i * 3 + 1]; z = na[i * 3 + 2]; } else { x = N.getX(i); y = N.getY(i); z = N.getZ(i); }
        const nx = n[0] * x + n[3] * y + n[6] * z, ny = n[1] * x + n[4] * y + n[7] * z, nz = n[2] * x + n[5] * y + n[8] * z, l = Math.hypot(nx, ny, nz) || 1;
        nor[j] = nx / l; nor[j + 1] = ny / l; nor[j + 2] = nz / l;
      }
    }
    if (U) { const ua = flat(U, 2); if (ua && ua.length >= P.count * 2) uv.set(ua.subarray(0, P.count * 2), v * 2); else for (let i = 0; i < P.count; i++) { uv[(v + i) * 2] = U.getX(i); uv[(v + i) * 2 + 1] = U.getY(i); } }
    const I = G.index, nI = I ? I.count : P.count, at = (i) => v + (I ? I.getX(i) : i);
    if (!cam) { for (let i = 0; i < nI; i++) idx[k++] = at(i); v += P.count; continue; }
    for (const near of [false, true]) for (let i = 0; i + 2 < nI; i += 3) { // (far side first, then near)
      const a = at(i) * 3, b = at(i + 1) * 3, c = at(i + 2) * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      const f = (uy * wz - uz * wy) * (_bkC.x - pos[a]) + (uz * wx - ux * wz) * (_bkC.y - pos[a + 1]) + (ux * wy - uy * wx) * (_bkC.z - pos[a + 2]) > 0;
      if (f === near) { idx[k++] = a / 3; if (f) { idx[k++] = b / 3; idx[k++] = c / 3; } else { idx[k++] = c / 3; idx[k++] = b / 3; } }
    }
    v += P.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(k < ni ? idx.slice(0, k) : idx, 1)); g.userData.own = true; // (skillFx.drop disposes it)
  return g;
}
function mesh(g, m, parent) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; pxTag(o); if (parent) parent.add(o); return o; }
function pixTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const tx = new THREE.CanvasTexture(c); tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; return tx;
}
let EYE_TEX = null;
function eyeTex() {
  return EYE_TEX || (EYE_TEX = pixTex(16, 10, (x) => {
    const P = (c, px) => { x.fillStyle = c; for (const [a, b, w = 1, h = 1] of px) x.fillRect(a, b, w, h); };
    P('#1a1008', [[3, 2, 10, 1], [1, 3, 2, 1], [13, 3, 2, 1], [0, 4, 1, 2], [15, 4, 1, 2], [1, 6, 2, 1], [13, 6, 2, 1], [3, 7, 10, 1], [5, 0, 1, 2], [8, 0, 1, 2], [11, 0, 1, 2]]);
    P('#f2ead8', [[3, 3, 10, 4], [1, 4, 14, 2]]);
    P('#3a7ad8', [[6, 3, 4, 4]]); P('#ffd88a', [[5, 4, 1, 2], [10, 4, 1, 2]]); P('#0e0c10', [[7, 4, 2, 2]]); P('#ffffff', [[6, 3, 1, 1]]);
  }));
}
const GLYPHS = ['Ψ', 'Ω', 'Δ', 'Φ', 'Σ', 'Λ', 'Ξ', 'Θ'];
const glyphTex = {};
function letterTex(ch) {
  return glyphTex[ch] || (glyphTex[ch] = pixTex(16, 16, (x) => {
    x.font = 'bold 13px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#3a2214'; x.fillText(ch, 9, 9.5); x.fillStyle = '#ffd88a'; x.fillText(ch, 8, 8.5);
    const im = x.getImageData(0, 0, 16, 16); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 100 ? 255 : 0; x.putImageData(im, 0, 0);
  }));
}
const _q = new THREE.Quaternion(), _z = V3(0, 0, 1), _d = V3();
function orientBox(o, a, b, w) { _d.subVectors(b, a); const len = _d.length() || .001; o.position.copy(a).addScaledVector(_d, .5); o.quaternion.setFromUnitVectors(_z, _d.divideScalar(len)); o.scale.set(w, w, len); }

// ---- Charge (round 23, Roy: "with a shield, the charge is with the shield; without one, the spear or the swords or
// whatever weapon is in her hand leads the charge"). models.js poses the run itself ('charge': legs pumping, the lean
// into it); this goes over it, arms and the turn of her shoulders only, after animateRig (SkillFx.update runs after the
// player's update), so it needs nothing from models.js but the two IK helpers it exports.
// Body frame: x her right, y up from the hip pivot, z ahead (as models.js authors V's fighting poses).
// h the right hand, d where its weapon points, l/dl the left hand and its blade (dual), g where the left hand takes the
// haft (along the weapon, from the right hand; null: free), ty the turn of the shoulders (+: left shoulder ahead)
export const CHARGE_LEAD = {
  polearm: { h: [.2, .12, .1], d: [-.07, .03, 1], g: .42, ty: .3 }, // couched like a lance at her right hip, the point far ahead
  twohand: { h: [.12, .26, .32], d: [-.04, .3, 1], g: -.16, ty: .15 }, // both hands low, the blade (or the head) driven ahead
  dual: { h: [.19, .36, .44], d: [-.13, .05, 1], l: [-.19, .36, .44], dl: [.13, .05, 1], ty: 0 }, // both points ahead, side by side
  blade: { h: [.17, .36, .5], d: [-.06, .06, 1], ty: -.3 }, // the sword arm out straight, right shoulder first
  spear: { h: [.22, .14, .1], d: [-.06, .03, 1], ty: .2 }, // one-handed spear couched under the arm
  // behind the shield: the shield forearm up across her chest so the face is square ahead (measured: the face looks
  // within 8 degrees of straight ahead, centred on her, chest to brow); the weapon held low at the hip, point ahead
  shield: { arm: [-1.85, .35, 1.1, -2.2], ty: .4, blade: { h: [.26, .1, .2], d: [-.1, .14, 1] }, spear: { h: [.24, .14, .02], d: [-.05, .04, 1] } },
};
const _lq = new THREE.Quaternion(), _lh = V3(), _ld = V3(), _lm = new THREE.Matrix4(), _le = new THREE.Euler();
const smooth01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const winT = (t, a, b, c, d) => (t < a || t > d ? 0 : t < b ? smooth01((t - a) / (b - a)) : t <= c ? 1 : 1 - smooth01((t - c) / (d - c))); // (models.js win)
// a body-frame point or direction in torso space (the chest's lean and turn undone)
function toTorso(r, v, out) { _lq.copy(r.body.quaternion).multiply(r.hip.quaternion).multiply(r.torso.quaternion).invert(); return out.set(v[0], v[1], v[2]).applyQuaternion(_lq); }
// the point `z` along the right hand's weapon, in torso space (models.js handToTorso)
function alongRight(r, z, out) { r.armR.updateMatrix(); r.elbowR.updateMatrix(); r.handR.updateMatrix(); _lm.multiplyMatrices(r.armR.matrix, r.elbowR.matrix).multiply(r.handR.matrix); return out.set(0, 0, z).applyMatrix4(_lm); }
export function chargePose(r, lead, t) {
  const w = winT(t, 0, .1, .85, 1); if (w <= 0 || !r?.torso || !r.armR || lead.style === 'bare') return; // (weapons put away in a town: models.js's shoulder-first rush)
  const T = r.torso, L = lead.shield ? CHARGE_LEAD.shield : CHARGE_LEAD[lead.style] || CHARGE_LEAD.blade;
  T.rotation.y = L.ty * w; // (models.js turned her .55, left shoulder first, for every weapon)
  const R = (h, d, k = w) => { armIK(r, 'R', toTorso(r, h, _lh), k); aimHand(r, 'R', toTorso(r, d, _ld).normalize(), k); };
  if (lead.shield) {
    const [ax, ay, az, ex] = L.arm, A = r.armL, E = r.elbowL;
    A.quaternion.slerp(_lq.setFromEuler(_le.set(ax, ay, az)), w); E.rotation.set(E.rotation.x + (ex - E.rotation.x) * w, E.rotation.y * (1 - w), E.rotation.z * (1 - w));
    const H = L[lead.style] || L.blade; R(H.h, H.d);
    T.rotation.x += .1 * w; r.head.rotation.x += .28 * w; // head down behind the rim
    return;
  }
  R(L.h, L.d);
  if (L.l) { armIK(r, 'L', toTorso(r, L.l, _lh), w); aimHand(r, 'L', toTorso(r, L.dl, _ld).normalize(), w); }
  else if (L.g != null) { const g = lead.style === 'twohand' ? r.grip2 ?? L.g : L.g; armIK(r, 'L', alongRight(r, g, _lh), 1); aimHand(r, 'L', toTorso(r, L.d, _ld).normalize(), 1); } // (models.js twoHands)
  else { const A = r.armL, E = r.elbowL; A.quaternion.slerp(_lq.setFromEuler(_le.set(.55, 0, -.3)), w); E.rotation.x += (-.6 - E.rotation.x) * w; } // the free arm swings back
}

// ---- RISE: a risen one of the dead, all of one dark blue and a little skeletal (round 22, Roy). The look is the Arms
// owner's makeRisen(seed) (cast.js or models.js) when it exists; until then a villager cut in that same dark blue.
// They never push: V walks through them and no monster or boss is ever shoved by them (it shoved Kampe into a wall):
// main.js pushes actors apart by radius (a + b), and a risen one's radius reads NO_PUSH there, so no pair overlaps;
// its own moveBy (walls, slopes) sees the real one. ghostly is set too, for a main.js that skips such actors outright.
const RISEN_HUE = '#1c2a58', NO_PUSH = -99;
const makeRisen = CASTNS.makeRisen || MODELS.makeRisen;
class Shade extends Ally {
  constructor(g, seed, x, z, s) {
    let rig = null, own = false;
    try { rig = makeRisen?.(seed * 7 + 3) || null; own = !!rig; } catch (e) { console.warn('makeRisen', e); }
    if (!rig) rig = makeVillager(seed * 7 + 3);
    const hue = RISEN_HUE, base = new THREE.Color(hue), tmp = new THREE.Color();
    const mats = [], fadeFn = own && rig.fade ? rig.fade : null; // makeRisen's own fade (its materials, outlines with it)
    if (fadeFn) for (const m of rig.mats || []) m.userData.own = true; // (each risen one owns its materials: disposed in remove)
    else rig.root.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = false; o.receiveShadow = false;
      if (o.userData.outline) { o.visible = false; return; }
      const src = Array.isArray(o.material) ? o.material[0] : o.material;
      let m;
      if (own && src) { m = src.clone(); m.transparent = true; m.depthWrite = false; } // its own colours, only able to fade
      else { const c = src?.color ? src.color : tmp.set('#888888'), l = .35 + .65 * (c.r * .3 + c.g * .59 + c.b * .11); m = pxify(new THREE.MeshBasicMaterial({ color: base.clone().multiplyScalar(.55 + l * .8), transparent: true, opacity: .8, depthWrite: false })); }
      m.userData = { ...m.userData, own: true, op: own ? (src.opacity ?? 1) * .9 : .8 }; o.material = m; mats.push(m);
    });
    const wisp = new THREE.Mesh(new THREE.IcosahedronGeometry(.5, 1), pxify(new THREE.MeshBasicMaterial({ color: '#2a48b0', transparent: true, opacity: .12, depthWrite: false, blending: THREE.AdditiveBlending })));
    wisp.material.userData = { op: .12 }; wisp.scale.set(1.1, .35, 1.1); wisp.position.y = .1; rig.root.add(wisp); mats.push(wisp.material);
    super(g, rig, x, z);
    this.shade = true; this.ghostly = true; this.hue = '#6a8cf0'; this.mats = mats; this.fadeFn = fadeFn; this.ownMats = fadeFn ? rig.mats || [] : []; this.life = s.time; this.age = 0;
    this.power = 9 * (s.power || 1); this.speed = 6.5; this._r = .38; this.ph = Math.random() * 6;
    this.hop = -2;
  }
  get radius() { return this._moving ? this._r : NO_PUSH; }
  set radius(v) { this._r = v; }
  moveBy(dx, dz) { this._moving = true; try { return super.moveBy(dx, dz); } finally { this._moving = false; } }
  update(dt) {
    this.age += dt; this.life -= dt;
    const rise = Math.min(1, this.age / .9), fade = Math.min(1, Math.max(0, this.life / 1));
    for (const m of this.mats) m.opacity = m.userData.op * fade * (.4 + .6 * rise);
    this.fadeFn?.(fade * (.4 + .6 * rise));
    this.hop = -2 * (1 - rise) ** 2 + .18 + Math.sin(this.age * 2.4 + this.ph) * .08 - (1 - fade) * 1.2;
    if (rise < 1) { animateRig(this.rig, dt, { moving: false }); this.sync(); }
    else this.fight(dt);
    if (Math.random() < .05) this.g.fx.spawn(V3(this.pos.x, this.pos.y + .3 + Math.random(), this.pos.z), 1, { colors: [this.hue, '#c8d8ff'], speed: .3, gravity: -1.2, life: .8, size: .08 });
    if (this.life <= 0) { this.remove(); this.g.allies = this.g.allies.filter((a) => a !== this); }
  }
  // Ally.update, but it stands off a foe by the foe's own size (it used to walk into a boss's body), its blows barely
  // move what they hit, and the risen keep a little apart from each other on their own (main.js no longer does it)
  fight(dt) {
    const g = this.g, A = this.anim; this.cd = Math.max(0, this.cd - dt);
    // round 30 (Roy): they don't cling to her. They hunt anything that moves near her (a monster that hasn't noticed her yet
    // too), and with nothing to fight they roam around her (Shade.roam)
    let target = null, gap = 9;
    const P = g.player?.pos, HUNT = 15;
    for (const e of g.enemies) {
      if (e.dead || e.mormo || e.state === 'spawn' || e.hidden) continue;
      if (P && flatDist(e.pos, P) > HUNT + (e.radius || .5)) continue;
      const d = flatDist(e.pos, this.pos) - (e.radius || .5); if (d < gap + (this.target === e ? 2 : 0)) { gap = d; target = e; }
    }
    if (!target && P) for (const e of g.enemies) { // a foe in the hunting ground but further from this one: still worth the walk
      if (e.dead || e.mormo || e.state === 'spawn' || e.hidden || flatDist(e.pos, P) > HUNT + (e.radius || .5)) continue;
      const d = flatDist(e.pos, this.pos) - (e.radius || .5); if (d < 24 && (!target || d < gap)) { gap = d; target = e; }
    }
    A.moving = false; A.attackT = -1;
    if (this.atk >= 0) {
      this.atk += dt / .4; A.attackT = this.atk; A.combo = 2;
      const T = this.target;
      if (!this.hitDone && this.atk > .45 && T && !T.dead) {
        this.hitDone = true;
        if (flatDist(T.pos, this.pos) < 2 + hitR(T)) T.damage(T.T.mimic ? this.power * 1.5 : this.power * (1 + (g.hero?.level || 1) * .12), this.pos, { magic: T.T.mimic, shade: true, knock: T.T.boss ? 0 : .25 });
      }
      if (this.atk >= 1) this.atk = -1;
    } else if (target && !g.cutscene) {
      this.faceTo(target.pos, .2);
      if (gap < .3) { const a = angTo(target.pos, this.pos); this.moveBy(Math.sin(a) * 2 * dt, Math.cos(a) * 2 * dt); } // too deep in a big foe's body: step back out
      if (gap > 1.1) { const a = angTo(this.pos, target.pos); this.moveBy(Math.sin(a) * this.speed * .8 * dt, Math.cos(a) * this.speed * .8 * dt); A.moving = true; }
      else if (this.cd <= 0) { this.atk = 0; this.hitDone = false; this.target = target; this.cd = 1.3; sfx('shade_swing', 'swing'); }
    } else if (g.player) this.roam(dt);
    // keep a pace apart from the other risen (only they move for it, through moveBy, so walls still hold)
    let px = 0, pz = 0;
    for (const o of g.allies) { if (o === this || !o.shade) continue; const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < .8 && d > 1e-4) { px += dx / d * (.8 - d); pz += dz / d * (.8 - d); } }
    if (px || pz) this.moveBy(px * Math.min(1, dt * 6), pz * Math.min(1, dt * 6));
    animateRig(this.rig, dt, A); this.sync();
  }
  // nothing to fight: drift between spots 3.5 to 9 m around her, pause a moment at each, pick another; she walks on, the spots
  // go with her. Too far behind (over 14 m) they hurry back; lost (over 40 m) they reappear at her back
  roam(dt) {
    const g = this.g, A = this.anim, pl = g.player, p = pl.pos, d = flatDist(this.pos, p);
    if (d > 40) { this.pos.set(p.x - Math.sin(pl.facing) * 2, 0, p.z - Math.cos(pl.facing) * 2); this.snapGround(); this.roamAt = null; return; }
    this.roamT = (this.roamT ?? Math.random() * 1.5) - dt;
    if (!this.roamAt || this.roamT <= 0 || d > 14) {
      const a = Math.random() * PI * 2, r = 3.5 + Math.random() * 5.5;
      this.roamAt = { a, r }; this.roamT = 2.5 + Math.random() * 3; this.rest = 0;
    }
    const tx = p.x + Math.sin(this.roamAt.a) * this.roamAt.r, tz = p.z + Math.cos(this.roamAt.a) * this.roamAt.r, td = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    if (td > .6) {
      const a = Math.atan2(tx - this.pos.x, tz - this.pos.z), far = d > 10, sp = Math.min(this.speed * (far ? 1.4 : .5), td * 3);
      if (!this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt)) this.roamT = 0; // a wall: somewhere else
      this.facing = lerpAng(this.facing, a, .15); A.moving = true; A.speed = far ? 1.3 : .7;
    } else if ((this.rest = (this.rest || 0) + dt) > .4) this.facing = lerpAng(this.facing, this.facing + Math.sin(this.age * .9 + this.ph) * .5, .03); // looking about
  }
  remove() { super.remove(); for (const m of this.mats) m.dispose(); for (const m of this.ownMats) m.dispose(); }
}
// a free spot for a risen one near (x, z): not inside a collider, not in deep water; null when there is none close
function riseSpot(g, x, z) {
  const w = g.world;
  for (let i = 0; i < 8; i++) {
    const a = i * 2.399, d = i ? .6 + i * .35 : 0, qx = x + Math.sin(a) * d, qz = z + Math.cos(a) * d;
    if (!w?.collide?.blocked(qx, qz, .45) && w.depthAt(qx, qz) < .8 && (!w.realm?.blocked || !w.realm.blocked(qx, qz)) && w.inBounds(qx, qz)) return [qx, qz];
  }
  return null;
}

export class SkillFx {
  constructor(g) { this.g = g; this.core = g.skillCore = new SkillCore(g); this.live = []; this.timers = []; this.marks = []; this.fogState = null; this.prophecy = null; this.clock = 0; this.recasts = {}; this.chainArm = null; this.phoenixArm = null; }
  // round 31: Chain Lightning's trigger on her weapon's blows (main.js hitEnemy), and the Phoenix's revive (Player.damage)
  chainProc(e) { chainProc(this.g, e); }
  cheatDeath() { return cheatDeath(this.g); }
  get scene() { return this.g.scene; }
  now() { return this.g.time ?? this.clock; }
  // add an object with an update fn(e, k, dt, camera) -> false ends it early; life in seconds
  add(obj, life, upd) { if (obj) this.scene.add(obj); const e = { obj, life, upd, t: 0 }; this.live.push(e); return e; }
  after(delay, fn, owner = this.owner) { this.timers.push({ t: delay, fn, owner }); } // (owner: the cast it belongs to, castSkill; a cut cast's timers never fire)
  update(dt, camera) {
    const g = this.g; this.clock += dt; this.camera = camera;
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.owner?.cancelled) { this.timers.splice(i, 1); continue; } if (tm.t <= 0) { this.timers.splice(i, 1); const o0 = this.owner; this.owner = tm.owner || null; try { tm.fn(); } catch (e) { console.warn('skillFx', e); } this.owner = o0; } }
    this.core.update(dt); // v31: the Path of Ascent's casts, statuses and effects (skillcore.js), on the same clock
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i]; e.t += dt; const k = Math.min(1, e.t / e.life);
      let keep = k < 1;
      if (keep && e.upd) { try { keep = e.upd(e, k, dt, camera) !== false; } catch (err) { console.warn('skillFx', err); keep = false; } }
      if (!keep) { this.drop(e.obj); this.live.splice(i, 1); }
    }
    // eye marks follow their foes
    const now = this.now();
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i], e = m.e;
      if (!alive(e) || !(e.marked > now)) { this.drop(m.s); this.marks.splice(i, 1); continue; }
      m.s.position.set(e.pos.x, e.pos.y + (e.T?.height || 1.8) + .95 + Math.sin(now * 4 + i) * .06, e.pos.z);
      m.s.material.opacity = Math.min(1, (e.marked - now) * 2);
    }
    // fog: hides you, slows foes inside, sharpens your strikes from within
    let crit = 0;
    const F = this.fogState;
    if (F) {
      if (now >= F.until) { g.playerHidden = null; this.fogState = null; }
      else {
        for (const e of foes(g, F.x, F.z, F.r)) e.slowBy(F.slow, .35);
        if (g.player && Math.hypot(g.player.pos.x - F.x, g.player.pos.z - F.z) < F.r) crit += F.crit;
      }
    }
    if (this.prophecy) { if (now >= this.prophecy.until) this.prophecy = null; else crit += this.prophecy.crit; }
    g.critBonus = crit;
    tickBuffs(this); // blessings of the skill book run out (Hero.temp)
    this.tickEdge(dt); // Atropos' Edge
    tickWorld(this, dt); // round 22: the Ring of Ice's sheets and Hades' Veil (skillbook.js)
  }
  drop(o) {
    if (!o) return;
    o.removeFromParent();
    o.traverse((c) => { if (c.material?.userData?.own) c.material.dispose(); if (c.geometry?.userData?.own) c.geometry.dispose(); });
  }
  clear() { this.core?.reset('clear'); for (const e of this.live) this.drop(e.obj); for (const m of this.marks) this.drop(m.s); this.live = []; this.marks = []; this.timers = []; this.fogState = null; this.prophecy = null; this.g.playerHidden = null; this.g.critBonus = 0; this.recasts = {}; this.chainArm = null; clearBuffs(this); clearWorld(this); if (this.edge) this.edge.until = Math.min(this.edge.until, this.now()); }

  // ---------- primitives ----------
  // expanding ring; flat on the ground unless flat === false (then it faces the camera)
  ring(pos, { r0 = .3, r1 = 3, color = '#ffffff', life = .5, y = .08, opacity = .9, flat = true } = {}) {
    const m = mesh(ringG(), glow(color, opacity));
    m.position.set(pos.x, pos.y + (flat ? y : 0), pos.z); if (flat) m.rotation.x = -PI / 2;
    return this.add(m, life, (e, k, dt, cam) => { const r = r0 + (r1 - r0) * (1 - (1 - k) * (1 - k)); m.scale.set(r, r, r); m.material.opacity = opacity * (1 - k); if (!flat && cam) m.quaternion.copy(cam.quaternion); });
  }
  // a jagged lightning bolt between two points
  bolt(a, b, { color = '#8fd0ff', width = .1, life = .24, jag = .45, segs = 8 } = {}) {
    const grp = new THREE.Group(), pts = [a.clone()];
    const dir = V3().subVectors(b, a), side = V3(-dir.z, 0, dir.x).normalize();
    for (let i = 1; i < segs; i++) { const p = a.clone().addScaledVector(dir, i / segs); p.addScaledVector(side, (Math.random() - .5) * jag * 2); p.y += (Math.random() - .5) * jag; pts.push(p); }
    pts.push(b.clone());
    const outer = glow(color, .75), core = glow('#ffffff', 1);
    for (let i = 0; i < pts.length - 1; i++) { orientBox(mesh(boxG(), outer, grp), pts[i], pts[i + 1], width * 2.6); orientBox(mesh(boxG(), core, grp), pts[i], pts[i + 1], width); }
    return this.add(grp, life, (e, k) => { const f = k < .5 ? 1 : (1 - k) * 2; outer.opacity = .75 * f * (Math.random() < .25 ? .4 : 1); core.opacity = f; });
  }
  // a bolt from the sky onto a ground point, with branches, scorch ring and sparks
  skyBolt(pos) {
    // kept under ~9 m so the top never crosses the follow camera
    const top = V3(pos.x + (Math.random() - .5) * 1.5, pos.y + 9, pos.z + (Math.random() - .5) * 1.5), hit = V3(pos.x, pos.y + .1, pos.z);
    this.bolt(top, hit, { color: '#ffe866', width: .09, jag: .55, segs: 10, life: .3 });
    for (let i = 0; i < 2; i++) { const m = top.clone().lerp(hit, .35 + Math.random() * .3); this.bolt(m, m.clone().add(V3((Math.random() - .5) * 3, -2.2, (Math.random() - .5) * 3)), { color: '#ffe866', width: .045, jag: .35, segs: 5, life: .22 }); }
    this.ring(pos, { r0: .2, r1: 2.4, color: '#bfe6ff', life: .45 });
    this.g.fx?.spawn(V3(pos.x, pos.y + .3, pos.z), 14, { colors: ['#ffffff', '#bfe6ff', '#fff6b0'], speed: 6, life: .4, gravity: 8, size: .12 });
  }
  // a translucent copy of a rig left behind (after-images). Roy 26.10 (the leap dropped the frame rate): it was a clone of
  // the whole rig (~820 nodes, ~170 drawn, three of them at once in a leap, each ~19 ms to clone and every frame's matrices
  // and draws after); now her posed, visible meshes are baked once into one geometry in world space: one still mesh, one
  // draw, the same look (the same material on the same surfaces)
  ghost(rig, color = '#9fe8ff', life = .35, op = .5) { // op: how solid it starts
    const cam = this.g.R?.camera, m = glow(color, op), c = mesh(bakeRig(rig, cam), m);
    if (cam) m.side = THREE.FrontSide; // (both sides laid in order, facing the camera, in the bake)
    c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.castShadow = false;
    return this.add(c, life, (e, k) => { m.opacity = op * (1 - k); });
  }
  // Roy 27.10 (Hermes' Stride, Pegasus' Bound: "no white figure of her at all, only a cosmic air animation"): air that
  // follows her while she flies forward: arcs of wind spiralling round her line of travel, two long streaks of speed
  // behind, and star dust shed along the way. A handful of cached shapes and plain glow materials: nothing of her rig is
  // copied (the after-images were her whole posed rig, baked three times in the middle of a dash)
  windTrail(p, life, { color = '#8fd8ff', deep = '#a88cff', y = .9 } = {}) {
    const grp = new THREE.Group(), arcs = [], lines = [], N = fxLow() ? 2 : 3;
    const arcG = geo('windArc', () => new THREE.RingGeometry(.74, 1, 20, 1, 0, PI * 1.1));
    for (let i = 0; i < N; i++) { const m = glow(i % 2 ? deep : color, 0), o = mesh(arcG, m, grp); arcs.push({ o, m, a: i * PI * 2 / N, d: .25 + i * .45 }); }
    for (const side of [-1, 1]) { const m = glow('#e8f6ff', 0), o = mesh(boxG(), m, grp); lines.push({ o, m, side }); }
    this.ring(p.pos, { r0: .3, r1: 1.7, color, life: .3 });
    const prev = p.pos.clone(); let dust = 0;
    return this.add(grp, life, (e, k, dt) => {
      const [fx, fz] = fwd(p), lift = p.lift || 0, at = V3(p.pos.x, p.pos.y + lift + y, p.pos.z);
      const sp = dt > 0 ? Math.min(1, prev.distanceTo(p.pos) / dt / 9) : 0; prev.copy(p.pos);
      const f = Math.min(1, k * 7) * Math.min(1, (1 - k) * 3.5) * (.7 + .3 * sp);
      grp.position.copy(at); grp.rotation.set(0, Math.atan2(fx, fz), 0);
      for (const A of arcs) { // crescents of wind wrapped round her, one above the other, trailing behind and spinning
        A.o.position.set(0, A.d * .35 - .45, -A.d * .9); A.o.rotation.set(-PI / 2 + .45, 0, A.a + e.t * 13); A.o.scale.setScalar(.6 + A.d * .45 + Math.sin(e.t * 9 + A.a) * .05);
        A.m.opacity = .95 * f * (1 - A.d * .4);
      }
      for (const L of lines) { // streaks of speed trailing off her shoulders
        L.o.position.set(L.side * .34, .15 * L.side, -1.1); L.o.scale.set(.06, .06, 1.4 + sp * .8); L.m.opacity = .7 * f;
      }
      if ((dust += dt) > .02 && f > .2) { dust = 0; const r = .25 + Math.random() * .5, a = Math.random() * PI * 2;
        this.g.fx.spawn(V3(at.x - fx * .5 + Math.cos(a) * r * fz, at.y + Math.sin(a) * r, at.z - fz * .5 - Math.cos(a) * r * fx), 2, { colors: ['#ffffff', color, deep], speed: .5, gravity: -.3, life: .5, size: .11 }); }
    });
  }
  // her posed, visible meshes as one geometry in her root's own space (skillkit.js afterimage: a copy that can be moved)
  bakeLocal(rig) { const g = bakeRig(rig, null); g.applyMatrix4(_bkM.copy(rig.root.matrixWorld).invert()); return g; }
  // The Serpent's Oath: three golden serpents spiralling up around V
  serpents(p, life) {
    const grp = new THREE.Group(), segs = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) {
      const o = mesh(ballG(), glow(i === 0 ? '#fff6d0' : j === 1 ? '#ffb43a' : '#ffd24a', .9), grp); o.scale.setScalar(.2 - i * .009); segs.push({ o, j, i });
    }
    return this.add(grp, life, (e, k) => {
      grp.position.set(p.pos.x, p.pos.y + p.hop, p.pos.z);
      const f = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4);
      for (const { o, j, i } of segs) {
        const a = e.t * 7 + j * PI * 2 / 3 - i * .28, r = 1.3 + Math.sin(e.t * 3 + j) * .25, y = .2 + ((e.t * 2.2 + j * .33 - i * .05) % 1 + 1) % 1 * 3.2;
        o.position.set(Math.sin(a) * r, y, Math.cos(a) * r); o.material.opacity = .9 * f;
      }
    });
  }
  // Atropos' Edge: her weapon wears CARBON until `time` runs out. Each frame (tickEdge) any toon material on the weapon
  // is swapped for it, so a weapon change or the hurt blink (white, then red) can't wash it off; afterwards the real
  // materials go back, and keep going back for a moment in case a blink that began under the buff ends after it
  carbon(p, time) { const E = this.edge; this.edge = { p, until: this.now() + time, orig: E?.orig || new Map(), puff: 0 }; }
  tickEdge(dt) {
    const E = this.edge; if (!E) return;
    const now = this.now(), rig = E.p.rig, meshes = [];
    for (const w of [rig?.weaponR, rig?.weaponL]) w?.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.fx) meshes.push(o); });
    if (now < E.until) {
      const C = carbonMat(); C.emissiveIntensity = .6 + Math.sin(now * 5) * .2; // a slow breath of cold light
      for (const o of meshes) {
        const m = o.material, arr = Array.isArray(m), list = arr ? m : [m], ok = (x) => x?.isMeshToonMaterial && !x.transparent;
        if (list.some((x) => x?.userData?.carbon) || !list.some(ok)) continue; // already carbon, or blinking white/red
        E.orig.set(o, m); o.material = arr ? m.map((x) => (ok(x) ? C : x)) : C; // (the painted weapons carry one material per face)
      }
      if ((E.puff -= dt) <= 0 && meshes.length && !E.p.dead) { // dark motes and a silver glint drifting off the blade
        E.puff = .08; meshes[Math.floor(Math.random() * meshes.length)].getWorldPosition(_cv);
        this.g.fx.spawn(_cv, 1, { colors: Math.random() < .3 ? ['#c8d4ff'] : ['#2a2c33', '#3a4152'], speed: .5, gravity: -1.2, life: .4, size: .04, spread: .12 });
      }
    } else {
      for (const [o, m] of E.orig) { const c = o.material; if ((Array.isArray(c) ? c : [c]).some((x) => x?.userData?.carbon)) o.material = m; }
      if (now > E.until + .6) this.edge = null;
    }
  }
  // Thread of Fate: a golden spindle whirling over V's head, its thread spooling round her
  spindle(p, life) {
    const grp = new THREE.Group(), m = glow('#ffd24a', .95);
    const rod = mesh(boxG(), m, grp); rod.scale.set(.07, .9, .07);
    const whorl = mesh(geo('whorl', () => new THREE.CylinderGeometry(.28, .12, .14, 10)), m, grp); whorl.position.y = -.25;
    const loops = [0, 1, 2].map((i) => { const o = mesh(ringG(), glow('#fff2b0', .8), grp); o.rotation.x = -PI / 2 + i * .5; o.scale.setScalar(.5 + i * .25); return o; });
    return this.add(grp, life, (e, k) => {
      grp.position.set(p.pos.x, p.pos.y + 2.5 + Math.sin(e.t * 6) * .08, p.pos.z);
      grp.rotation.y = e.t * 18; const f = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4);
      m.opacity = .95 * f; loops.forEach((o, i) => { o.material.opacity = .8 * f; o.scale.setScalar((.5 + i * .25) * (1 + k * 1.5)); });
    });
  }
  // a bright sphere of light around V at the top of the leap
  halo(p, life) {
    const m = mesh(ballG(), glow('#fff2b0', .5)), r = mesh(ringG(), glow('#ffd24a', .9));
    const grp = new THREE.Group(); grp.add(m, r);
    return this.add(grp, life, (e, k, dt, cam) => {
      grp.position.set(p.pos.x, p.pos.y + p.hop + 1, p.pos.z);
      m.scale.setScalar(.6 + k * 2.4); m.material.opacity = .5 * (1 - k);
      if (cam) r.quaternion.copy(cam.quaternion); r.scale.setScalar(.8 + k * 3.5); r.material.opacity = .9 * (1 - k);
    });
  }
  // a column of light at the impact point
  beam(c, life, color) {
    const grp = new THREE.Group(), o = mesh(tubeG(), glow(color, .55), grp), i = mesh(tubeG(), glow('#ffffff', .8), grp);
    o.position.y = i.position.y = 9; grp.position.copy(c);
    return this.add(grp, life, (e, k) => { const w = (1 - k) * (1 - k); o.scale.set(2.6 * w + .1, 18, 2.6 * w + .1); i.scale.set(1.1 * w + .05, 18, 1.1 * w + .05); o.material.opacity = .55 * (1 - k); i.material.opacity = .8 * (1 - k); });
  }
  // golden thread from V to a foe, plus a loop at its feet, for `life` s
  thread(p, e, life) {
    const grp = new THREE.Group(), mt = glow('#ffd24a', .9), line = mesh(boxG(), mt, grp), loop = mesh(ringG(), glow('#ffe890', .9), grp);
    loop.rotation.x = -PI / 2; loop.scale.setScalar((e.radius || .5) + .35);
    const a = V3(), b = V3();
    return this.add(grp, life, (x, k) => {
      if (!alive(e)) return false;
      const f = k > .8 ? (1 - k) * 5 : Math.min(1, k * 8);
      a.set(p.pos.x, p.pos.y + 1.1, p.pos.z); b.copy(topOf(e));
      line.visible = x.t < 1.4; if (line.visible) orientBox(line, a, b, .045);
      mt.opacity = .9 * f * Math.max(0, 1 - x.t / 1.4);
      loop.position.set(e.pos.x, e.pos.y + .12, e.pos.z); loop.rotation.z += .05; loop.material.opacity = .9 * f;
    });
  }
  // Holy Heal: a green light pillar around V
  pillar(p, life) {
    const grp = new THREE.Group(), o = mesh(tubeG(), glow('#5aff7a', .35), grp), i = mesh(tubeG(), glow('#c8ffd0', .45), grp);
    o.scale.set(1.05, 7, 1.05); o.position.y = 3.5; i.scale.set(.5, 7, .5); i.position.y = 3.5;
    const base = mesh(ringG(), glow('#8affa0', .8), grp); base.rotation.x = -PI / 2; base.position.y = .06; base.scale.setScalar(1.2);
    return this.add(grp, life, (e, k, dt) => {
      grp.position.copy(p.pos);
      const f = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4);
      o.material.opacity = .35 * f; i.material.opacity = .45 * f * (.8 + Math.sin(e.t * 14) * .2); base.material.opacity = .8 * f;
      if (Math.random() < .7) this.g.fx?.spawn(V3(p.pos.x + (Math.random() - .5) * 1.6, p.pos.y + .2, p.pos.z + (Math.random() - .5) * 1.6), 1, { colors: ['#8affa0', '#ffffff'], speed: .4, gravity: -4, life: .9, size: .1, spread: .1 });
    });
  }
  // Holy Heal: a glowing ankh above V's head, facing the camera
  ankh(p, life) {
    const grp = new THREE.Group(), m = glow('#7aff8a', 1);
    const loop = mesh(geo('ankhLoop', () => new THREE.TorusGeometry(.2, .065, 6, 14)), m, grp); loop.position.y = .32; loop.scale.y = 1.25;
    const bar = mesh(boxG(), m, grp); bar.scale.set(.62, .12, .08);
    const stem = mesh(boxG(), m, grp); stem.scale.set(.13, .62, .08); stem.position.y = -.31;
    return this.add(grp, life, (e, k, dt, cam) => {
      grp.position.set(p.pos.x, p.pos.y + 2.75 + Math.sin(e.t * 3) * .06, p.pos.z);
      if (cam) grp.quaternion.copy(cam.quaternion);
      grp.scale.setScalar(Math.min(1, e.t * 5)); m.opacity = Math.min(1, (1 - k) * 4);
    });
  }
  // a bright bow wave in front of V (Riposte, the Myrmidons' charge)
  chargeAura(p, life) {
    const grp = new THREE.Group(), m = glow('#e8f0ff', .6);
    const arcM = mesh(geo('bow', () => new THREE.RingGeometry(.7, 1.05, 16, 1, 0, PI)), m, grp); arcM.position.set(0, .5, .55); arcM.rotation.x = 0;
    return this.add(grp, life, (e, k) => { grp.position.copy(p.pos); grp.rotation.y = p.facing; m.opacity = .6 * (1 - k) * (k > .1 ? 1 : k * 10); arcM.scale.setScalar(1 + k * .3); });
  }
  // Charge (round 23): poses her arms over the run (chargePose) and lights what leads: the shield's face, or the weapon's
  // point(s) with a short shaft of wind running ahead of it. lead = { shield, style } (skillbook.js chargeLead)
  chargeLead(p, lead, life) {
    const r = p.rig, grp = new THREE.Group(), tips = [], col = lead.shield ? '#ffe2a8' : '#e8f4ff';
    let face = null, rim = null;
    if (lead.shield && r.shield) {
      face = mesh(geo('chargeFace', () => new THREE.CircleGeometry(.42, 20)), glow(col, .0), grp);
      rim = mesh(geo('chargeRim', () => new THREE.RingGeometry(.4, .5, 20)), glow('#ffffff', 0), grp);
    } else if (lead.style !== 'bare') for (const W of [r.weaponR, r.weaponL]) if (W && W.visible !== false) {
      const ud = W.userData || {}, o = mesh(geo('chargeWind', () => new THREE.ConeGeometry(.09, 1, 6, 1, true).rotateX(PI / 2).translate(0, 0, .5)), glow(col, 0), grp);
      tips.push({ W, tip: ud.tip ?? .85, o });
    }
    this.add(grp, life, (e, k) => {
      if (p.skillId !== 'charge' || p.skillT < 0 || p.dead) return false;
      chargePose(r, lead, p.skillT);
      const a = winT(p.skillT, .1, .2, .75, .95);
      r.root.updateMatrixWorld(true);
      if (face) { // a glow on the shield's face, just in front of it
        const S = r.shield, c = S.userData.center || [0, 0, 0];
        S.localToWorld(_lh.set(c[0] - .06, c[1], c[2])); S.localToWorld(_ld.set(c[0] - 1, c[1], c[2])).sub(_lh).normalize(); // its face looks along its own -x
        for (const o of [face, rim]) { o.position.copy(_lh); o.quaternion.setFromUnitVectors(_z, _ld); }
        face.material.opacity = .22 * a; rim.material.opacity = (.5 + Math.sin(e.t * 40) * .15) * a;
      }
      for (const T of tips) { // a thin shaft of wind from the point forward, longer as she gathers speed
        T.W.localToWorld(_lh.set(0, 0, T.tip)); T.W.localToWorld(_ld.set(0, 0, T.tip + 1)).sub(_lh).normalize();
        T.o.position.copy(_lh); T.o.quaternion.setFromUnitVectors(_z, _ld); T.o.scale.set(1, 1, .4 + 1.1 * a); T.o.material.opacity = .55 * a;
        if (a > .3 && Math.random() < .5) this.g.fx.spawn(_lh.clone(), 1, { colors: ['#ffffff', col], speed: .6, gravity: 0, life: .2, size: .07 });
      }
    });
  }
  // Cyclone of Ares: blade rings spinning around V
  whirlRing(p, life, radius) {
    const grp = new THREE.Group();
    const a = mesh(geo('whirlA', () => new THREE.RingGeometry(.55, 1, 24, 1, 0, PI * 1.3)), glow('#ff6a4a', .55), grp);
    const b = mesh(geo('whirlB', () => new THREE.RingGeometry(.92, 1, 24, 1, 0, PI * 1.3)), glow('#ffffff', .95), grp);
    for (const o of [a, b]) { o.rotation.x = -PI / 2; o.position.y = 1; o.scale.setScalar(radius * .9); }
    return this.add(grp, life, (e, k) => { grp.position.copy(p.pos); grp.rotation.y = -e.t * 22; const f = Math.min(1, k * 8) * Math.min(1, (1 - k) * 5); a.material.opacity = .55 * f; b.material.opacity = .95 * f; });
  }
  // Dagger Flurry: a quick thrust streak from one hand
  thrust(p, side) {
    const m = glow('#ffffff', .95), o = mesh(boxG(), m), [fx, fz] = fwd(p);
    const a = V3(p.pos.x + fz * .18 * side + fx * .4, p.pos.y + 1.05 + (Math.random() - .5) * .3, p.pos.z - fx * .18 * side + fz * .4);
    const b = a.clone().add(V3(fx * 2, 0, fz * 2));
    orientBox(o, a, b, .06);
    return this.add(o, .14, (e, k) => { m.opacity = 1 - k; o.scale.x = o.scale.y = .06 * (1 - k * .5); });
  }
  // Serpent's Gaze: a green fan on the ground
  cone(p, range, angle, color, life) {
    const grp = new THREE.Group(); grp.position.copy(p.pos); grp.position.y += .1; grp.rotation.y = p.facing;
    const m = mesh(new THREE.CircleGeometry(1, 20, PI / 2 - angle / 2, angle), glow(color, .55), grp); m.geometry.userData.own = true; m.rotation.x = PI / 2;
    const edge = mesh(new THREE.RingGeometry(.92, 1, 20, 1, PI / 2 - angle / 2, angle), glow('#e8ffd0', .9), grp); edge.geometry.userData.own = true; edge.rotation.x = PI / 2;
    return this.add(grp, life, (e, k) => { const r = range * Math.min(1, k * 3.5); m.scale.setScalar(r); edge.scale.setScalar(r); m.material.opacity = .55 * (1 - k); edge.material.opacity = .9 * (1 - k); });
  }
  // Axe Smash: cracks, rubble and dust at the impact point
  smash(c, radius) {
    const grp = new THREE.Group(); grp.position.copy(c);
    const m = pxify(new THREE.MeshBasicMaterial({ color: '#2a1a10', transparent: true, depthWrite: false }), PX.solid, 0, -.45); m.userData.own = true; // (the cracks stay dark: their tones in the shade half)
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + Math.random() * .4, l = 1 + Math.random() * radius * .5; const o = mesh(boxG(), m, grp); o.scale.set(.09, .03, l); o.position.set(Math.sin(a) * l / 2, .04, Math.cos(a) * l / 2); o.rotation.y = a; }
    this.ring(c, { r0: .4, r1: radius * .8, color: '#e8c890', life: .5, opacity: .7 });
    this.g.fx?.spawn(V3(c.x, c.y + .3, c.z), 22, { colors: ['#8a7058', '#c8a878', '#5a4a3a'], speed: 7, life: .7, gravity: 14, size: .2, spread: .8 });
    return this.add(grp, 1.6, (e, k) => { m.opacity = k < .6 ? 1 : (1 - k) / .4; });
  }
  // an expanding shockwave that calls onHit(e) once for each foe it reaches
  shock(c, radius, life, onHit) {
    const hit = new Set(), m = mesh(ringG(), glow('#ffd8a0', .85)); m.position.set(c.x, c.y + .12, c.z); m.rotation.x = -PI / 2;
    return this.add(m, life, (e, k) => {
      const r = .5 + (radius - .5) * k; m.scale.setScalar(r); m.material.opacity = .85 * (1 - k);
      for (const f of foes(this.g, c.x, c.z, r)) if (!hit.has(f)) { hit.add(f); onHit(f); }
    });
  }
  // Deadly Fireball: the flying orb; onExplode(pos, directEnemy)
  fireball(start, dir, s, onExplode) {
    const g = this.g, grp = new THREE.Group(); grp.position.copy(start);
    const core = mesh(ballG(), glow('#fff4c0', 1, false), grp); core.scale.setScalar(.2);
    const mid = mesh(ballG(), glow('#ffb030', .9, false), grp); mid.scale.setScalar(.34); // (round 33: laid over the ground, not added: its own colours, stepped, with an ember rim)
    const out = mesh(ballG(), glow('#ff4a1a', .5, false), grp); out.scale.setScalar(.52); mid.renderOrder = 1; core.renderOrder = 2;
    let dist = 0;
    const boom = (direct) => { this.explosion(grp.position.clone(), s.radius); onExplode(grp.position.clone(), direct); };
    return this.add(grp, s.range / s.speed + .5, (e, k, dt) => {
      const step = s.speed * dt; dist += step;
      grp.position.x += dir.x * step; grp.position.z += dir.z * step;
      const gy = g.world?.ground ? g.world.ground(grp.position.x, grp.position.z) : 0;
      grp.position.y = Math.max(grp.position.y - dt * .4, gy + .9);
      out.scale.setScalar(.5 + Math.sin(e.t * 30) * .06); out.rotation.y += dt * 9;
      g.fx?.spawn(grp.position, 2, { colors: ['#ff8a2a', '#ffd04a', '#5a3a2a'], speed: .8, gravity: -1.5, life: .45, size: .16, spread: .3 });
      for (const f of g.enemies || []) {
        if (!alive(f)) continue;
        if (Math.hypot(f.pos.x - grp.position.x, f.pos.z - grp.position.z) < hitR(f) + .45 && Math.abs(f.pos.y + (f.T?.height || 1.8) * .5 - grp.position.y) < 2.4) { boom(f); return false; }
      }
      if (dist >= s.range) { boom(null); return false; }
    });
  }
  explosion(pos, r) {
    const grp = new THREE.Group(); grp.position.copy(pos);
    const a = mesh(ballG(), glow('#ffd04a', .9, false), grp), b = mesh(ballG(), glow('#ff5a1a', .7, false), grp); a.renderOrder = 1; // (round 33: its own fire colours, not washed toward white; the heart over the rim)
    const gy = this.g.world?.ground ? this.g.world.ground(pos.x, pos.z) : pos.y - 1;
    this.ring(V3(pos.x, gy, pos.z), { r0: .4, r1: r * 1.1, color: '#ff8a2a', life: .45 });
    this.g.fx?.spawn(pos, 26, { colors: ['#ffd04a', '#ff7a1a', '#c8261a', '#3a2a24'], speed: 8, life: .6, gravity: 3, size: .2, spread: .6 });
    return this.add(grp, .38, (e, k) => { a.scale.setScalar(r * .55 * Math.sqrt(k) + .2); b.scale.setScalar(r * .8 * Math.sqrt(k) + .3); a.material.opacity = .9 * (1 - k); b.material.opacity = .7 * (1 - k); });
  }
  // Water Wave (round 31, Roy: "a real wave"): a tall wave rises in front of her, its crest curling forward with a lip of white
  // foam, rolls ahead down the cone, sweeping up and carrying the foes it meets (real knockback, onHit(e) once per foe), then
  // throws its lip forward and collapses in a burst of spray. Local +z is her facing; the wave is one swept curl profile
  wave(p, s, onHit) {
    const g = this.g, grp = new THREE.Group(), origin = p.pos.clone(), facing = p.facing, hit = new Set();
    const fx = Math.sin(facing), fz = Math.cos(facing), rx = fz, rz = -fx, gy = origin.y;
    grp.position.copy(origin); grp.rotation.y = facing;
    const curl = waveGeos(), body = new THREE.Group(); grp.add(body);
    const mk = (G, op, add) => { const m = pxify(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }), PX.flat, 0, -.2); m.userData.own = true; return mesh(G, m, body); }; // (round 33: its own painted deep-to-foam colours, the fade dithered)
    const sheet = mk(curl.sheet, .9), face = mk(curl.face, .78), foam = mk(curl.foam, .97); foam.renderOrder = 3;
    const washM = glow('#7cc8f8', .4, false), wash = mesh(geo('waveWash', () => new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, .5)), washM, grp); wash.position.y = .05;
    const T0 = .28, T1 = 1.05, T2 = 1.45, H = 2.7, d0 = 1.6, end = s.range, half = s.cone / 2, tn = Math.tan(Math.min(1.2, half));
    let crashed = false, prev = d0;
    const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
    return this.add(grp, T2, (e, k, dt) => {
      const t = e.t;
      let front, h, tilt = 0, fade = 1;
      if (t < T0) { const u = ease(t / T0); front = d0 + .4 * u; h = H * (.15 + .85 * u); }
      else if (t < T1) { const u = (t - T0) / (T1 - T0); front = d0 + .4 + (end - d0 - .4) * (u * (2 - u)); h = H * (1 + .06 * Math.sin(u * PI)); }
      else { const u = (t - T1) / (T2 - T1); front = end + .9 * u; h = H * (1 - .85 * ease(u)); tilt = .9 * ease(u * 1.4); fade = 1 - ease(u); }
      const w = Math.max(3, 2 * front * tn + 1), speed = dt > 0 ? (front - prev) / dt : 0; prev = front;
      body.position.z = front; body.scale.set(w, h, 1.15 + h * .35); body.rotation.x = tilt;
      sheet.material.opacity = .9 * fade; face.material.opacity = .72 * fade; foam.material.opacity = .97 * fade;
      wash.scale.set(w * .92, 1, Math.max(.1, front - .6)); washM.opacity = .4 * Math.min(1, t * 4) * fade * (1 - Math.min(1, t / T2) * .5);
      // spray off the lip, foam boiling at its foot
      if (t < T1 + .1) for (let i = 0; i < 4; i++) {
        const x = (Math.random() - .5) * w * .9, lipY = gy + h * (.85 + Math.random() * .2), lipZ = front + .45 * (1.15 + h * .35) * .5;
        g.fx?.spawn(V3(origin.x + rx * x + fx * lipZ, lipY, origin.z + rz * x + fz * lipZ), 1, { colors: ['#ffffff', '#e8f8ff', '#bfe8ff'], speed: 2.4, life: .55, gravity: 7, size: .13 + Math.random() * .08 });
        if (i < 2) { const x2 = (Math.random() - .5) * w; g.fx?.spawn(V3(origin.x + rx * x2 + fx * (front + .3), gy + .15, origin.z + rz * x2 + fz * (front + .3)), 1, { colors: ['#ffffff', '#d8f0ff'], speed: 1.2, life: .4, gravity: 2, size: .16 }); }
      }
      if (!crashed && t >= T1) {
        crashed = true; sfxo('wave_crash', { vol: 1.1 }); g.shake?.(.3);
        for (let i = 0; i < 10; i++) { const x = (i / 9 - .5) * w; g.fx?.spawn(V3(origin.x + rx * x + fx * (front + 1), gy + .6, origin.z + rz * x + fz * (front + 1)), 6, { colors: ['#ffffff', '#cfeeff', '#7cc8f8'], speed: 5, life: .7, gravity: 9, size: .16, spread: .4 }); }
        this.ring(V3(origin.x + fx * (front + 1), gy, origin.z + fz * (front + 1)), { r0: .5, r1: w * .45, color: '#e8f8ff', life: .45 });
      }
      // the wall sweeps up whoever it reaches and carries them along; each is struck once
      if (t < T1 + .15) for (const f of foes(g, origin.x, origin.z, front + 1.5)) {
        const dx = f.pos.x - origin.x, dz = f.pos.z - origin.z, lz = dx * fx + dz * fz, lx = dx * rx + dz * rz;
        if (Math.abs(lx) > w / 2 + .6 || lz < front - 1.6 || lz > front + .9) continue;
        const heavy = f.T?.turret ? 0 : f.T?.heavy || f.T?.boss ? .35 : 1;
        if (!hit.has(f)) {
          hit.add(f); onHit(f);
          g.fx?.spawn(topOf(f), 10, { colors: ['#ffffff', '#8fd8ff'], speed: 4, life: .5, gravity: 9 });
          if (alive(f) && f.knock) { const kb = 9 * (s.knock / 2.2) * heavy; f.knock.set(fx * kb + rx * Math.sign(lx) * kb * .25, 0, fz * kb + rz * Math.sign(lx) * kb * .25); }
        } else if (alive(f) && f.knock && heavy && t < T1) { const v = Math.max(speed, 0) * heavy; if (f.knock.x * fx + f.knock.z * fz < v) f.knock.set(fx * v, 0, fz * v); }
      }
    });
  }
  // Dark Fog: a cloud of grey-violet smoke puffs
  fogCloud(c, s) {
    const g = this.g, until = this.now() + s.time;
    this.fogState = { x: c.x, z: c.z, r: s.radius, until, slow: s.slow, crit: s.crit };
    g.playerHidden = { x: c.x, z: c.z, r: s.radius, until };
    const grp = new THREE.Group(); grp.position.copy(c);
    const mats = ['#4a4458', '#6a6478', '#2e2a3a', '#857e94'].map((col) => { const m = glow(col, .42, false); m.userData.pxU.lift.value = -.3; return m; }); // (round 33: smoke keeps to its shade half, no bright hearts)
    const floor = mesh(new THREE.CircleGeometry(s.radius, 28), glow('#14101e', .45, false), grp); floor.geometry.userData.own = true; floor.rotation.x = -PI / 2; floor.position.y = .05;
    const puffs = [];
    for (let i = 0, N = fxCount(26); i < N; i++) {
      const a = Math.random() * PI * 2, d = Math.sqrt(Math.random()) * s.radius * .9;
      const o = mesh(ballG(), mats[i % mats.length], grp);
      puffs.push({ o, a, d, y: .3 + Math.random() * 1.5, sc: .7 + Math.random() * .9, ph: Math.random() * 6, sp: (Math.random() - .5) * .25 });
    }
    return this.add(grp, s.time + .8, (e, k, dt) => {
      const tIn = Math.min(1, e.t * 2.5), tOut = Math.min(1, (s.time + .8 - e.t) / 1.2), f = tIn * tOut;
      for (const p of puffs) {
        p.a += p.sp * dt;
        p.o.position.set(Math.cos(p.a) * p.d, p.y + Math.sin(e.t * 1.3 + p.ph) * .15, Math.sin(p.a) * p.d);
        p.o.scale.setScalar(p.sc * (1 + Math.sin(e.t * 2 + p.ph) * .12) * (.4 + .6 * tIn));
      }
      mats.forEach((m) => { m.opacity = .6 * f; }); floor.material.opacity = .45 * f;
    });
  }
  // Tiresias' Prophecy: an eye over a marked foe (follows it until e.marked runs out)
  mark(e) {
    if (this.marks.some((m) => m.e === e)) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex(), transparent: true, depthTest: false, fog: false }));
    s.material.userData.own = true; s.scale.set(.8, .5, 1); s.renderOrder = 22; this.scene.add(s);
    this.marks.push({ e, s });
  }
  // Tiresias' Prophecy: golden Greek letters rising around V
  glyphs(p, life) {
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTex(GLYPHS[i]), transparent: true, depthTest: false, fog: false }));
      s.material.userData.own = true; s.scale.set(.5, .5, 1); s.renderOrder = 22;
      const a = i / 8 * PI * 2, r = 1.1 + (i % 2) * .4, delay = i * .06;
      this.add(s, life, (e, k) => {
        const tt = Math.max(0, e.t - delay), aa = a + tt * 1.2;
        s.position.set(p.pos.x + Math.cos(aa) * r, p.pos.y + .9 + tt * 1.1, p.pos.z + Math.sin(aa) * r);
        s.material.opacity = tt <= 0 ? 0 : Math.min(1, tt * 5) * Math.min(1, (1 - k) * 3);
      });
    }
  }
  // chain lightning from a struck foe to `jumps` others within `range`; dmg is the first jump's damage
  chain(from, jumps = 3, range = 5, dmg = 10) {
    const g = this.g; if (!from) return;
    let cur = from; const done = new Set([from]);
    for (let i = 0; i < jumps; i++) {
      let best = null, bd = range;
      for (const e of g.enemies || []) { if (!alive(e) || done.has(e) || e.noAim) continue; const d = flatDist(e.pos, cur.pos); if (d < bd) { bd = d; best = e; } } // noAim: a jump never wakes a calm colossus
      if (!best) break;
      done.add(best);
      const a = topOf(cur), b = topOf(best), tgt = best, src = cur.pos.clone(), amount = Math.max(1, Math.round(dmg * Math.pow(.85, i)));
      this.after(i * .07, () => {
        this.bolt(a, b, { width: .07, jag: .3, segs: 6, life: .22 });
        if (alive(tgt)) { tgt.damage(amount, src, { magic: true }); g.fx?.spawn(b, 6, { colors: ['#ffffff', '#bfe6ff'], speed: 4, life: .3 }); }
      });
      cur = best;
    }
    if (done.size > 1) sfxo('proc_chain', { n: done.size - 1 });
  }
}
