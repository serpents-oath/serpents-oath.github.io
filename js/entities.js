// Everything that walks the world: the heroine, her companions, monsters, harmless animals and pickups.
// All of them stand on the terrain (pos.y is the ground), respect deep water and cliffs, and bump into trees.
import * as THREE from './three.module.min.js';
import { SHOTS, shotReach, capReach } from './projectiles.js';
import { FAST_RUN, BASE_SPEED, fastRun, SPRINT_CAMPAIGN, AUTO_RUN, autoRunK, CAMP_RUN } from './runblend.js';
import { newAttackInstance, VSTOP } from './combatcore.js'; import { FAMILY, POISE, SKILL_POISE, poiseHit, stunFactor } from './impact.js'; // combat93: the attack instance (hit dedupe) and the visual hit-stop
import { animateRig, makeV, makeShade, makeHound, makeHeart, equipWeapon, equipGear, setDress, makeStoneGuardA, animateStoneGuard } from './models.js';
import { audio } from './audio.js';
import { makeWeapon, makeGearModel, WEAPONS, GEAR, hasShield, forgedWeapon, FISTS } from './weapons.js';
import { swingDamage, scaleMonster, MAX_LEVEL } from './rpg.js';
import { underLevelMul } from './pacing.js';
import { ATK_SLOW, paceOf, ATK_WALK_MELEE, ATK_WALK_RANGED, blowGap, loopTiming } from './catalog.js'; // v31 T5: normal attacks 30% slower
import { pxRig } from './render.js';
import { bindStyles } from './attackdefs.js'; // combat81: the attacks as data (read-only view of STYLE: models.js BODY_SWING, tests)
import { batchRig, GLOWB } from './rigbatch.js';
import { COMBAT_TEXT_K } from './combattext.js'; // combat57: combat text x1.4
import { animLod } from './animlod.js';
import { fxRamp, fxCount } from './pxfx.js';
import { ParticleBatch, FXINST } from './fxbatch.js';
import { softSprite } from './softfx.js';
import { t } from './i18n.js';
import { L } from './text.js';
import { isOnline } from './mode.js';
import { sightOf, HP_MUL, provoke, angry, leashOf } from './online/mobs.js'; // BETA ONLINE: under level 30 no fight by sight (one switch there: MOB_RULES); monsters' HP x1.5 (HP_MUL)
import { MV, groundVel, turnStep, kOf } from './movement.js'; // Movement V2 (docs/movement/): the ground velocity's and the heading's feel; ?mv2=0 gives the old lines back
import { markPass } from './mobmarks.js'; // Roy 3.11: the monsters a kill / hunt quest asks for are marked
import { KB, configFor, decide as kbDecide, speedFor as kbSpeed, count as kbCount } from './knockback.js'; // Maple-style monster knockback (Roy 08.11): the threshold rules, one pure module
import { bladeAt, HIT_TINT } from './hitfx.js'; // v31b (Roy 27.10): a blow's effect on a monster, at the contact point (campaign + online)
import { boostType } from './monstersize.js'; // Roy 09.11 (lvl51): monsters 10% bigger
import { CAVE } from './aggression.js'; // Roy 09.11 (lvl51): caves a little more aggressive
import { phaseOf, FACE, MASTERY, rollCost, turnRate, jobOfStyle, motionOf, ATK_QUEUE, canCancel } from './attackfeel.js'; // the attack's feel: phases, turning, the press queue
import { lungeDist, softLock, SNAP, DASH } from './combatfeel.js'; // feel62 (Roy 09.11): the step in closes on a foe ahead; a mouse click a little off a foe takes it
import { MP_REGEN_PCT } from './vitals.js'; // Roy 08.11: max health and mana by job; mana regen has a small share of the pool
import { applyDot, dotTicks } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second
import { HIDE } from './hideui.js'; // Roy 05.12: Hide all UI (the monsters' HP plates and quest arrow are not drawn)

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const FOE_HEAL = { foe: true }; // Roy 03.12: a foe's own heal number (main.js hideNum: hidden with the blows when the numbers are off)
const MISS_WORD = { word: 'MISS' }; // dmgfont (Roy 19.11): her blow that misses a monster far above her: the orange MISS word (ui.js floatText, js/dmgfont.js)
let COL_T = 0; // Roy 07.11: each foe's own key for its columns of numbers (ui.js floatText col.t)
// the states whose ground telegraph (this.tele) stays up; any other state takes it down
const TELE_STATES = new Set(['leapWind', 'leap', 'rushWind', 'rush', 'windup', 'attack', 'sgChargeWind', 'sgCharge', 'sgAir', 'sgFall']);
// the stone hoplite's moves it will not break off to copy her roll (mid-charge, crouched to spring, in the air)
const SG_BUSY = new Set(['sgCharge', 'sgCrouch', 'sgAir', 'sgFall']);
const KB_BUSY = new Set(['spawn', 'rush', 'leap', 'mimicRoll', 'sgCharge', 'sgCrouch', 'sgAir', 'sgFall', 'sgLand']); // knockback.js: in these a qualifying hit does not move it
const KB_RECOVER = new Set(['chase', 'windup', 'aim', 'attack', 'leapWind', 'rushWind']); // ...and these are the states a slide gives a beat of recovery to
const KB_DUST = 6; // dust bursts a tenth of a second at most
const KB_REDUCED = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const WHITE = new THREE.MeshBasicMaterial({ color: '#ffffff' }); // a monster's hit flash
// round 33 (Roy): after a blow lands V can't be hurt again for this long, so a crowd can't melt her in one moment (Player.damage)
// round 43 (Roy: "the player must never take 10 arrows at once"): HIT_IFRAMES, 1.5 s (was 1 s), campaign and online alike. It
// starts only on a blow that really takes her health (a hit, or a guarded one whose remainder still gets through), never on a
// blow it swallowed, so it can't be chained into lasting safety; stings (o.tick: fire, poison, lava) neither wait for it nor
// start it, and a scripted / meant-to-kill blow (o.pierce) goes through it. While it lasts she shimmers faintly
// (Player.immuneFx) and a shot that reaches her goes up in a pale poof (projectiles.js)
export const HIT_IFRAMES = 1.5;
export const HURT_GRACE = HIT_IFRAMES;
const DRINK_TIME = .575 / 1.5; // a potion is drunk 1.5x faster
// round 33 (Roy): three yellows for a plain damage number, by how its blow compares with what it should be (1 = her hit as
// expected): 0 the light one, 1 a touch above (the top of the roll), 2 well above (a bonus: marked, an execute, an open back...)
export const dmgTone = (r) => (r >= 1.15 ? 2 : r >= 1.03 ? 1 : 0);
// round 33 (Roy): her body only glows a breath of white when she is hit (it used to blink full white, then red): each of her
// materials gets a private copy with a faint white emissive, swapped in for a moment (Player.flashBody)
const FLASH_PEAK = .12, FLASH_DUR = .2;
// her base speed on foot (m/s; a sprint is 1.65 x this). Roy (26.10, campaign and online): once her speed is 10% (was 30%, Roy 09.11)
// over it (FAST_RUN) her sprint runs with her weapon swept back behind her (models.js trailV); what counts is what moves her
// faster or slower than the base (Player.speedUp): the gear's move bonus and a blessing's (hero.stats.speed, a future online
// speed stat too), a slow, deep water, and online the dev multiplier ?spd=1.4 (a test hook; the campaign ignores it).
export { BASE_SPEED, FAST_RUN }; // (runblend.js: +10% since 09.11, was +30%)
// run173 (Roy 14.11: "AWSD is the way her legs go rather than a screen direction"; main.js aimRelMove): Mouse and keyboard, she faces
// her aim while the keys walk her in its frame. Forward (within 50 degrees of the aim: W, W+A, W+D) builds the auto-run as before;
// a strafe or a backpedal is a walk and ends the streak. A backpedal is slower (x .7 straight back, eased in from the side), the
// way the action RPGs and MMOs that steer with the mouse do it (WoW's backpedal 4.5 of 7 yd/s, ~.64; a strafe at full pace).
// movefeel (Roy 19.11: "AWSD go the way they are meant to go, the mouse points where the character looks"): the keys walk her the
// screen's way (main.js aimRelMove no longer turns them), she still faces the aim. With the keys free of the aim, the forward-only
// run and the slower backpedal are off (runCos -1, back 1): any way she walks builds the auto-run, at one pace, as before run173.
// motion221 (Roy 21.11: "sometimes when the character runs you see its butt"): she turns to the cursor ONLY while she attacks (a
// blow, its AIM_LINGER after a blow begun on the move, a charge, a skill's cast) or while the attack button is held (aimHold);
// otherwise she faces the way she walks or runs, and standing she keeps the heading she has (no turning to the cursor at rest).
// Held while she runs, she faces the cursor and the auto-run goes on whatever the angle (no walk-at-blow-pace branch for a held
// mouse button any more); a blow itself still ends the streak as before (autoRun: she struck).
export const AIM_REL = { runCos: -1, back: 1 };
export const AIM_LINGER = .6; // s: after a blow begun on the move she keeps facing the cursor this long (the chain's gap, comboWin .55)
const ONLINE = isOnline(); // (the mode never changes while a page runs: mode.js)
// Roy 09.11 (combat57): ONLINE there is no run on foot (no Shift sprint, no fast-run pose); her base walk is +10% (runblend.js BASE_SPEED). The campaign keeps its sprint (x1.5 of the new base = the old 8.9 m/s).
export const SPRINT_K = ONLINE ? 1 : SPRINT_CAMPAIGN, CAN_SPRINT = !ONLINE;
// Roy 27.11 (item 9): the campaign has one pace on foot, the run (no walk, no Shift sprint) outside towns, the walk inside (runblend.js CAMP_RUN)
const CAMP_ONLY_RUN = !ONLINE;
// Roy 06.12 (CAMPAIGN: "when attacking, the character has to return to normal walking speed; you can't do a normal attack while running"):
// a basic blow ends the run. Through the blow she walks (atkWalk, as before), and after it she keeps her walk for CAMP_ATK_WALK s (the
// combo's window, comboWin .55, and a little), so a chain of blows is walked, never run between blows; then the run comes back.
// (A press while she runs is taken at once: the run stops and she strikes at walking pace.) The guard: no step while it is up (below).
const CAMP_ATK_WALK = .7;
const DEV_SPD = (() => { if (!ONLINE) return 1; try { return Math.max(.1, Math.min(4, +new URLSearchParams(location.search).get('spd') || 1)); } catch { return 1; } })();
const flashMats = new WeakMap();
const flashMat = (m) => {
  let f = flashMats.get(m);
  if (f === undefined) { f = m.emissive ? m.clone() : null; flashMats.set(m, f); }
  if (f) { f.copy(m); f.emissive.set('#ffffff'); f.emissiveIntensity = 0; f.emissiveMap = null; f.onBeforeCompile = m.onBeforeCompile; f.customProgramCacheKey = m.customProgramCacheKey; } // (copied fresh each time: a dye or a swap may have changed it; copy() leaves a shader hook behind)
  return f;
};
const STONE = new THREE.MeshToonMaterial({ color: '#9a968c' });
// the painted face turned to stone with the rest of it: the same decal, greyed to the stone's colour (one per face material)
const stoneDecals = new Map();
const stoneDecal = (m) => {
  let s = stoneDecals.get(m);
  if (!s) {
    s = m.clone(); s.color.set('#9a968c');
    s.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15)));'); };
    stoneDecals.set(m, s);
  }
  return s;
};
export const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export function lerpAng(a, b, k) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
const SEA_BREAK = new Set(['chase', 'windup', 'attack', 'aim', 'feat', 'mab', 'leapWind', 'rushWind', 'rush']); // (v31: what breaks off when she boats away)
const angDiff = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };
const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const LOUD = 1.3; // her swings and the blows they land ring 30% louder (Roy, round 15; skills.js does the same for skills)
// Roy 25.11 (online, Veil of Misdirection): a veiled monster aims at a point off its target, drifting round it (one vector a monster, made once)
function waBlindPoint(e, tgt) { const b = e._waBp || (e._waBp = tgt.pos.clone()), a = (e._waBa || 0) + e.g.time * (e._waBw || 1.1), r = e._waBr || 3.2; return b.set(tgt.pos.x + Math.sin(a) * r, tgt.pos.y, tgt.pos.z + Math.cos(a) * r); }
const NO_SHIELD = .85 * .4; // a guard with no shield (a parry on the haft or the blades) stops 60% less than a shield's (Roy)
const BASH_RANGE = 1.1; // the wand's close bash: a foe this near (past its radius)
const SKILL_WALK = 1; // she walks through any skill (round 31, Roy: at her full pace; the cyclone sets its own, skill.move)
// what a struck foe is made of (picks the impact layer); anything else is flesh, a statue is stone
const MAT_OF = { skeleton: 'bone', stoneSoldier: 'stone', crab: 'shell', scorpion: 'shell', shade: 'spirit', lostsoul: 'spirit' };

// ---------------- particles ----------------
const ZERO3 = new THREE.Vector3(), KICKV = new THREE.Vector3();
// round 23 (Roy): wherever she runs, a little of the ground flies up behind her heels: its colours by what's underfoot
const KICK = { grass: ['#5a4430', '#9cc45a', '#7a5a3a'], leaves: ['#7a8a3a', '#a07a3a', '#4e3a26'], sand: ['#f0dca6', '#b89a62', '#fff0c8'],
  snow: ['#ffffff', '#eef6fb', '#dfeaf2'], ice: ['#e6f6ff', '#c8e8fa'], dirt: ['#6e5236', '#a8865a', '#4e3a26'], mud: ['#5a4630', '#6e5a3a'],
  gravel: ['#7e6e52', '#5e523e', '#c8b892'], stone: ['#a49e94', '#88827a'], cave: ['#6a6058', '#4e4640'], water: ['#e6f6ff', '#bfe6ff'], wade: ['#e6f6ff', '#bfe6ff'] };
// round 33 (graphics stage 9) made every spark, chip, ember and drop a small pixel-shaded cube; Roy 05.11 ("all the squares
// around the character ... take this out, make it into something much more subtle"): each is now a soft round dot
// (softfx.js), fewer of them (SOFT.n), a little smaller and shorter-lived, tinted by its own colour (its light tone cooling to
// the colour itself, never the old violet-grey shade), shrinking a little and fading out smoothly. Drawn as one instanced
// batch (fxbatch.js); ?nofxinst draws them one sprite each. The low tier throws half as many (pxfx.js fxCount).
export const SOFT = { n: .6, size: 1.7, life: .85, op: .9 };
const _pc = new THREE.Color();
export class Particles {
  constructor(scene) {
    this.scene = scene; this.pool = []; this.live = [];
    this.geo = new THREE.PlaneGeometry(1, 1);
    // GPU pass (04.11): drawn as one instanced mesh (fxbatch.js), not one mesh and draw call each; ?nofxinst: as before
    this.batch = FXINST ? new ParticleBatch(scene, this.geo) : null; this.ids = 0;
    if (this.batch) this.batch.set(this.live);
  }
  // returns how many it threw (fewer on the low tier), newest last in this.live
  spawn(pos, n, opts = {}) {
    n = fxCount(Math.max(1, Math.round(n * SOFT.n)));
    for (let i = 0; i < n; i++) {
      let p = this.pool.pop();
      if (this.batch) { if (!p) p = { id: this.ids++, visible: true, z: 0, position: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), material: { color: new THREE.Color('#fff'), opacity: 1 }, userData: null }; } // (a particle of the batch: what the drawing reads)
      else {
        if (!p) { p = softSprite('#fff'); this.scene.add(p); }
        if (p.parent !== this.scene) this.scene.add(p);
      }
      const hex = opts.colors ? opts.colors[i % opts.colors.length] : opts.color || '#fff', R = fxRamp(hex);
      p.visible = true; p.material.color.copy(R[3]); p.material.opacity = 0;
      const s = (opts.size || .14) * (.6 + Math.random() * .8) * SOFT.size; p.scale.setScalar(s);
      p.position.set(pos.x + (Math.random() - .5) * (opts.spread ?? .4), pos.y + (Math.random() - .5) * (opts.spread ?? .4), pos.z + (Math.random() - .5) * (opts.spread ?? .4));
      const sp = opts.speed ?? 3, life = (opts.life ?? .6) * SOFT.life;
      p.userData = { v: new THREE.Vector3((Math.random() - .5) * sp, Math.random() * sp * (opts.up ?? 1), (Math.random() - .5) * sp).add(opts.vel || ZERO3), life, max: life, g: opts.gravity ?? 6, s, a: R[3], b: R[2] };
      this.live.push(p);
    }
    return n;
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i], u = p.userData;
      u.life -= dt; if (u.life <= 0) { p.visible = false; this.live.splice(i, 1); this.pool.push(p); continue; }
      u.v.y -= u.g * dt; p.position.addScaledVector(u.v, dt);
      const k = u.life / u.max; // 1 new .. 0 gone
      p.material.color.copy(_pc.copy(u.a).lerp(u.b, 1 - k)); // its light tone settling into its own colour
      p.material.opacity = SOFT.op * Math.min(1, (1 - k) * 12) * k * (2 - k); // a quick rise, then an ease-out fade
      p.scale.setScalar(u.s * (.55 + .45 * k));
    }
  }
  clear() { for (const p of this.live) { p.visible = false; this.pool.push(p); } this.live.length = 0; }
}

// ---------------- base actor ----------------
export class Actor {
  constructor(g, rig, x, z, y) {
    this.g = g; this.rig = rig; this.pos = new THREE.Vector3(x, y ?? g.world.ground(x, z), z); this.vel = new THREE.Vector3();
    this.facing = 0; this.radius = .45; this.hp = 100; this.maxHp = 100; this.dead = false; this.hop = 0; this.vy = 0;
    this.wade = .95; this.climb = 1.35; this.flying = false;
    this.anim = { moving: false }; this.knock = new THREE.Vector3(); this.hitT = 0;
    g.scene.add(rig.root); this.sync();
  }
  sync() { this.rig.root.position.set(this.pos.x, this.pos.y + this.hop, this.pos.z); this.rig.root.rotation.y = this.facing + (this.fxSpin || 0); }
  // move with the terrain's rules; returns false when completely blocked
  moveBy(dx, dz) {
    // long strides (the speed cheat) go in short steps so walls, slopes and water still stop her
    const n = Math.ceil(Math.hypot(dx, dz) / .6);
    if (n > 1) { let ok = false; for (let i = 0; i < n; i++) ok = this.moveBy(dx / n, dz / n) || ok; return ok; }
    const w = this.g.world, ox = this.pos.x, oz = this.pos.z;
    // (round 33 physics: World.step slides a step into a too-steep slope along it, the old axis slide behind that)
    const q = w.step ? w.step(this, ox, oz, dx, dz) : w.walkable(this, ox, oz, ox + dx, oz + dz) ? { x: ox + dx, z: oz + dz } : null;
    if (!q) return false;
    this.pos.x = q.x; this.pos.z = q.z;
    w.resolve(this.pos, this.radius);
    if (!this.flying) this.pos.y = w.ground(this.pos.x, this.pos.z);
    return true;
  }
  snapGround() { this.pos.y = this.g.world.ground(this.pos.x, this.pos.z); }
  faceTo(target, k = 1) { const a = angTo(this.pos, target); this.facing = lerpAng(this.facing, a, k); }
  remove() { this.rig.root.removeFromParent(); }
}

// ---------------- weapon styles: the three-press combo and the held, charged strike ----------------
// steps: one move per press, the third a finisher. dur: base seconds (divided by the weapon's speed);
// h: the blows inside the move [at (0..1), damage mul, extras]: extras.arc half-angle, heavy, knock, stagger, snd, reach;
// pose: keyframe set in models.js, move: a named pose there; step: metres she steps in with the move (Roy, round 20: a
// small step forward on every blow; models.js footwork plants her feet and moves them one at a time).
// heavy: the charged strike (its damage is times chargeMul); arc: the style's usual half-angle; combos and mul (a move's total) are derived.
const hit = (at, m, x = {}) => [at, m, x];
export const STYLE = {
  // sword and shield
  blade: { block: .85, step: .35, arc: 1.15, hit0: .25 * .3, loop: [{ pose: 0 }, { pose: 1 }, { pose: 4 }, { pose: 3 }], heavy: { dur: .44, h: [hit(.45, 1, { arc: 1.3 })], sfx: 'swing3', pose: 2, step: .55 } },
  // great weapons
  twohand: { block: .55, step: .35, arc: 1.45, hit0: .42 * .42, x: { heavy: true }, sfx0: 'heavy_swing', loop: [{ pose: 0 }, { pose: 1 }, { pose: 4 }, { pose: 3 }], heavy: { dur: .62, h: [hit(.5, 1, { arc: 1.7, slam: 2.2 })], sfx: 'heavy_swing', pose: 2, step: .5 } },
  // two-handed spear
  polearm: { block: .55, step: .4, arc: .55, hit0: .3 * .38, sfx0: 'spear_thrust', loop: [{ pose: 3, ss: 0 }, { pose: 4, ss: 0 }, { pose: 6, ss: 0 }, { pose: 5, ss: 0 }], heavy: { dur: .46, h: [hit(.45, 1, { arc: 1.65 })], sfx: 'swing3', pose: 2, step: .55 } },
  // hoplite spear and shield
  spear: { block: .8, step: .4, arc: .6, hit0: .26 * .4, sfx0: 'spear_thrust', loop: [{ pose: 0 }, { pose: 1 }, { pose: 4 }, { pose: 3 }], heavy: { dur: .44, h: [hit(.45, 1, { arc: .9 })], sfx: 'swing3', pose: 2, step: .55 } },
  // a pair of blades
  dual: { block: .5, step: .35, arc: 1.25, hit0: .42 * .28, sfx0: 'dual_swing', loop: [{ pose: 4, hand: 'R' }, { pose: 5, hand: 'L' }, { pose: 6, hand: 'R' }, { pose: 7, hand: 'L' }], heavy: { dur: .5, h: [hit(.5, 1, { arc: 1.6 })], sfx: 'swing3', pose: 3, ss: 3, step: .5 } },
};
// a style's loop of blows (loop, hit0) expanded into its steps (catalog.js loopTiming); combos, mul and sfx derived as before
export function buildStyle(kind, style) {
  const T = loopTiming(kind, style.hit0);
  style.steps = style.loop.map((o, i) => ({ dur: T.dur, h: [hit(T.hit, T.mul, { ...style.x || {}, ...o.x || {} })], sfx: o.sfx || style.sfx0 || 'swing', pose: o.pose, ss: o.ss ?? i % 2, ...o.hand ? { hand: o.hand } : {}, ...o.fx != null ? { fx: o.fx } : {}, ...style.step0 != null ? { step: style.step0 } : {} }));
  style.combos = style.steps.length; style.mul = style.steps.map((m) => m.h.reduce((a, b) => a + b[1], 0)); style.sfx = style.steps.map((m) => m.sfx);
  return style;
}
for (const [kind, style] of Object.entries(STYLE)) buildStyle(kind, style);
bindStyles(STYLE); // (the online jobs' styles join this same object later: js/attackdefs.js reads them on first use)

// ---------------- player ----------------
export class Player extends Actor {
  constructor(g, x, z, hero) {
    super(g, g.heroRig?.() || makeV(), x, z); // (BETA ONLINE: an online character's own body, js/online/play.js)
    this.hero = hero; this.speed = BASE_SPEED; this.devSpeedMul = DEV_SPD; // (online only: Player.speedK)
    this.anim.big = ONLINE ? 1 : DASH.drama; // combat1201: the campaign's blows played bigger (models.js drama / bodySwing; combatfeel.js DASH)
    this.anim.legFree = true; // run173: her legs step the way she really goes, whatever way she faces (models.js gaitPhase; online/avatars.js too)
    this.atk = -1; this.atkEndT = -99; this.combo = 0; this.comboWin = 0; this.atkCd = 0; this.hitDone = false; this.atkBuf = 0; this.atkQ = 0; this.atkGapT = 0;
    this.roll = -1; this.rollCd = 0; this.rollDir = new THREE.Vector3(); this.inv = 0;
    this.block = false; this.calmT = 99; this.skillT = -1; this.skillId = null; this.drinkT = -1; this.cheerT = -1;
    this.mounted = null; this.boat = null; this.inWater = 0;
    this.wade = 99; // round 30 (Roy): she swims anywhere, the open sea too (it used to stop her at 4.5 m, an invisible wall out at sea)
    this.st = 100; this.stMax = 100; this.stT = 0; this.tired = false; this.sprinting = false; this.swimming = false;
    this.runT = 0; this.runIdle = 0; this.autoK = 1; this._arAt = -99; // auto-run (runblend.js AUTO_RUN)
    this.holdT = 0; this.charge = -1; this.chargeMul = 1; this.swimT = 0;
    this.snare = 0; this.snareT = 0; this.snareC = '#cfe8ff'; // round 22: webs, frost, a siren's song, roots and ink slow her for a moment
    this.equip(hero.weapon); this.wearGear();
  }
  get maxHp() { return this.hero.maxHp; }
  set maxHp(v) { }
  get hp() { return this.hero ? this.hero.hp : 100; }
  set hp(v) { if (this.hero) this.hero.hp = Math.max(this.undead ? 1 : 0, Math.min(this.hero.maxHp, v)); } // undead: the UNDEAD code (cheats.js)
  get W() { return this.hero.W; }
  get style() { return STYLE[this.W.style] || STYLE.blade; }
  // round 33: through Hero.setWeapon, so the hands rule holds (a two-hander under level 100 or a pair puts the shield away, a
  // one-hander brings it back); the style is the held weapon's (rpg.js Hero.W: mastery holds a two-hander like a sword)
  equip(id) {
    if (!WEAPONS[id] && !forgedWeapon(id) && id !== FISTS) return; // (body76: FISTS, her weapon taken off: an empty hand)
    this._equipping = true;
    const notes = this.hero.setWeapon ? this.hero.setWeapon(id) : ((this.hero.weapon = id), []);
    this.wearGear();
    const st = this.W.style, as = STYLE[st]?.anim || st, off = id === FISTS ? null : this.W.offW || null; // combat93: as, the poses the style plays (the dual daggers: the pair's); off, a second weapon item in the left hand
    try { const w = id === FISTS ? {} : makeWeapon(id, off); equipWeapon(this.rig, w, as); } catch (e) { console.warn('equip', e); }
    if (this.hero.bare && !this.hero.fists && this.rig) { this.rig.unarmed = true; for (const k of ['weaponR', 'weaponL', 'sword']) if (this.rig[k]) this.rig[k].visible = false; } // Roy 05.11: a new V owns no weapon yet (rpg.js Hero.bare): nothing in her hands, no fighting
    this._wstyle = st; this._woff = off; this.anim.style = as; this.combo = 0; this.cancelAttack();
    this._equipping = false;
    if (notes?.length) this.g?.onEquipNotes?.(notes);
  }
  // body76 (Roy 10.11): take the weapon in hand off (into the satchel): an empty hand that fights with its fists
  unequip() { if (!this.hero.unarm?.()) return false; this.equip(FISTS); return true; }
  // drop a wind-up without striking (a scene, a menu, the window losing focus, mounting up, a new weapon)
  cancelCharge() {
    if (this.charge >= 0 && this.anim.skill?.id === 'chargeHold') this.anim.skill = null;
    this.charge = -1; this.chargeFull = false; this.holdT = 0;
  }
  // charge65 (Roy 10.11: "remove the strong attack online; only the archer keeps it, and he kneels for it"): may a held press
  // wind up the charged strike? The campaign: always (no gate). Online (js/online/kneelshot.js g.chargeGate): only an archer
  // with a bow who has learnt the Kneeling Shot from Atalanta (or is on that lesson's step); for anyone else a held press is
  // just her normal blows, one after another
  canCharge() { const f = this.g.chargeGate; return !f || !!f(this); }
  // break off whatever blow she's in: the swing, the combo, the wind-up (a heavy hit on her, see damage)
  cancelAttack() {
    this.atk = -1, this.atkFace = null, this.atkAim = null, this.aimLinger = 0, this.charged = false, this.chargeMul = 1, this.move = null, this.atkBuf = 0, this.atkQ = 0, this.comboWin = 0, this.cancelCharge();
  }
  // Roy 13.11: "while walking / running, in attacks the character always (no matter what WASD does) looks toward the mouse".
  // A blow begun on the move (atkAim: the cursor's bearing then) turns with the cursor for the whole blow (atkFace follows the
  // cursor's turn, so the soft lock at its start is kept), and for AIM_LINGER s after it (the gap before the next blow of the
  // chain) and while the attack is held she keeps facing the cursor; her steps still go where WASD points.
  aimFollow(look) {
    const a = angTo(this.pos, look), d = a - this.atkAim;
    this.atkFace = Math.atan2(Math.sin(this.atkFace + d), Math.cos(this.atkFace + d)), this.atkAim = a;
  }
  aimHold(ctl, dt) {
    if (!ctl?.look || this.mounted || !(this.aimLinger > 0 || ctl.attackHeld)) return false;
    // motion221: walking, the aim's heading as main.js aimRelMove keeps it (ctl.rel: latched while the cursor is on her figure, so
    // walking off a still cursor never spins her round onto it); standing, the cursor itself as before
    if (ctl.rel != null) return this.facing = lerpAng(this.facing, ctl.rel, 1 - Math.pow(1e-3, dt)), true;
    return this.faceTo(ctl.look, 1 - Math.pow(1e-3, dt)), true;
  }
  // start combo move i of style st (cm > 1: the charged strike, which uses the style's heavy move)
  startMove(st6, i2, ctl, mv2, moving, cm = 1) {
    let M13 = this.atk < 0, M13_2 = this.move = cm > 1 ? st6.heavy : st6.steps[i2];
    this.combo = i2, this.charged = cm > 1, this.chargeMul = cm, this.block = false, this.atkWalk = this.atkWalkK(st6), this.atk = 0, this.hitIx = 0, this.atkInst = newAttackInstance(), this.atkSp = paceOf(this.W) / (cm > 1 ? 1 : ATK_SLOW), this.atkDur = M13_2.dur / this.atkSp * (this.anim.snap = cm > 1 || st6.ranged || this.g.basicIsSpell?.() ? 1 : SNAP.k), this.atkGapT = cm > 1 ? 0 : blowGap(this.W.style, paceOf(this.W)), this.chainAt = cm > 1 ? M13_2.h[M13_2.h.length - 1][0] + 0.12 : Math.min(1, Math.max(M13_2.h[M13_2.h.length - 1][0] + 0.02, this.atkGapT / this.atkDur)), this.atkQ = cm > 1 ? 0 : Math.max(0, (this.atkQ || 0) - 1), this.atkBuf = 0;
    let face0 = this.facing;
    moving && !ctl.aim && (this.facing = Math.atan2(mv2.x, mv2.y));
    let melee = !st6.ranged && !this.g.basicIsSpell?.();
    if (ctl.aim) this.faceTo(ctl.aim), melee && this.g.enemies && (this.facing = softLock(this.pos, this.facing, this.g.enemies, this.W?.reach || 2.3));
    else {
      let near2 = this.g.nearestEnemy?.(this.pos, 4.5);
      near2 && this.faceTo(near2.pos);
    }
    let dash = !ONLINE && cm <= 1 && melee && !this.mounted && !this.boat, D4 = moving ? 0 : M13_2.step ?? st6.step ?? 0.4; // combat1201: the campaign's mini dash (combatfeel.js DASH)
    if (dash) { const d0 = moving ? DASH.walk : Math.max(D4, DASH.stand), w = this.g.world; w?.depthAt && (w.depthAt(this.pos.x, this.pos.z) > DASH.wet || w.depthAt(this.pos.x + Math.sin(this.facing) * d0, this.pos.z + Math.cos(this.facing) * d0) > DASH.wet) ? dash = false : D4 = d0; }
    let foe = this.g.nearestEnemy?.(this.pos, Math.max(D4, 1.1) + 2.5);
    if (foe) {
      let dx = foe.pos.x - this.pos.x, dz = foe.pos.z - this.pos.z;
      D4 = (melee ? lungeDist : (b3, f3) => f3.dx * Math.sin(this.facing) + f3.dz * Math.cos(this.facing) > f3.d * 0.5 ? Math.max(0, Math.min(b3, f3.d - f3.r - 0.75)) : b3)(D4, { dx, dz, d: Math.hypot(dx, dz), r: foe.radius || 0.5 }, Math.sin(this.facing), Math.cos(this.facing));
    }
    if (this.stepD = D4, this.stepDone = 0, this.stepEnd = M13_2.h[M13_2.h.length - 1][0] + (dash ? DASH.end : 0.15), this.atkFace = this.facing, this.atkAim = moving && ctl.look && !this.mounted ? angTo(this.pos, ctl.look) : null, this.atkVar = null, this.closeBash = false, st6.ranged && this.W?.style === "wand" && cm <= 1 && !this.mounted && !this.g.basicIsSpell?.() && foe) {
      let n_u = foe.pos.x - this.pos.x, n_p = foe.pos.z - this.pos.z, n_m = Math.hypot(n_u, n_p), n_g = Math.abs(Math.atan2(Math.sin(Math.atan2(n_u, n_p) - this.facing), Math.cos(Math.atan2(n_u, n_p) - this.facing)));
      n_m - (foe.radius || 0.5) <= BASH_RANGE && n_g < 1.2 && (this.closeBash = true, this.atkVar = "bash");
    }
    if (moving && M13 && i2 === 0 && cm <= 1 && melee && !this.mounted) {
      let n_u_2 = Math.abs(Math.atan2(Math.sin(Math.atan2(mv2.x, mv2.y) - this.facing), Math.cos(Math.atan2(mv2.x, mv2.y) - this.facing)));
      this.atkVar = n_u_2 < 0.7 ? "run" : n_u_2 < 2.3 ? "strafe" : null;
    }
    !this.mounted && cm <= 1 && Math.abs(Math.atan2(Math.sin(this.facing - face0), Math.cos(this.facing - face0))) > FACE.snapBelow && (this.facing = face0), cm <= 1 && sfx("wh_" + this.W.style, M13_2.sfx, { step: M13_2.ss ?? i2, sp: this.atkSp, vol: LOUD });
  }
  // Roy 06.11: how fast she walks while a basic blow of style st plays: full pace with a melee weapon, ATK_WALK_RANGED while
  // a bow draws or the mage's basic spell is cast (a ranged style, or g.basicIsSpell: online, a basic spell replaces the blow)
  atkWalkK(st6) {
    return st6.ranged || this.g.basicIsSpell?.() ? ATK_WALK_RANGED : ATK_WALK_MELEE * (this.W?.stance === "mastery" ? MASTERY.walk : 1);
  }
  // Roy 14.11: the run is cut only once she is really in the fight (main.js g.engaged: hit, or she struck), not by a monster nearby
  autoRun(dt, state) {
    let g = this.g, now = g.time || 0;
    return (now - this._arAt > 0.5 || this.dead || (g.engaged ? g.engaged() : g.inCombat?.() === true)) && (state = "cut"), this._arAt = now, state === "go" ? (this.runT += dt, this.runIdle = 0) : state === "idle" ? (this.runIdle += dt) > AUTO_RUN.idle && (this.runT = 0) : state !== "hold" && (this.runT = 0, this.runIdle = 0), this.autoK = Math.max(autoRunK(this.runT), this.autoK - dt * (AUTO_RUN.max - 1) / AUTO_RUN.out);
  }
  // a frame of walking at k x her pace (the walk below, and through a basic blow): ice, footsteps; turn: face the way she goes
  walkOn(dt, mv, k, depth, wadeK, turn) {
    const sp = this.speed * this.speedK * k * wadeK * this.snareK;
    this.iceStep(dt, mv.x * sp, mv.y * sp, 'combat');
    if (turn) this.turnTo(Math.atan2(mv.x, mv.y), dt, 'combat');
    this.stepT = (this.stepT || 0) + dt * wadeK * k;
    if (this.stepT > .32) { this.stepT = 0; if (!this.rig?.hovering) this.g.footstep?.(this.pos, depth, { run: false, heavy: false }); }
  }
  // helmet, amulet, armour and footwear models follow hero.gear
  // a heel's worth of the ground thrown up and back as she runs (each footfall, the foot that just pushed off)
  kick(depth) {
    const g = this.g, w = g.world; if (!g.fx) return;
    const s = depth > .35 ? 'wade' : depth > .08 ? 'water' : w.surfaceAt?.(this.pos.x, this.pos.z) || 'dirt', cols = KICK[s] || KICK.dirt;
    if (s === 'stone' || s === 'marble' || s === 'wood' || s === 'floor' || s === 'rug' || s === 'cave') return; // round 25 (Roy): nothing to kick up on cast floors (concrete, tile, marble)
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing), side = (this.kickL = !this.kickL) ? .14 : -.14, wet = s === 'water' || s === 'wade';
    tmp.set(this.pos.x - fx * .18 + fz * side, this.pos.y + .06, this.pos.z - fz * .18 - fx * side);
    g.fx.spawn(tmp, wet ? 6 : 5, { colors: cols, vel: KICKV.set(-fx * 1.3, s === 'snow' || wet ? 1.7 : 1.3, -fz * 1.3), speed: .9, up: .6, life: s === 'snow' ? .6 : .5, gravity: 6, size: .12, spread: .14 });
  }
  wearGear() {
    for (const slot of ['head', 'body', 'feet', 'back', 'shield']) { // (round 33: no amulet slot) // round 23: the dragon wings ('back') were never put on, so she never flew; the shield is gear now
      const id = this.hero.gear?.[slot];
      if (this._gear?.[slot] === id) continue;
      const look = slot === 'body' && GEAR[id]?.outfit; // (round 30: one of her two dresses, no armour model: models.js setDress)
      let m = null; if (id && !look && !(slot === 'shield' && !GEAR[id])) try { m = makeGearModel(id); } catch (e) { console.warn('gear', e); } // (combat93: a weapon in the off hand is drawn by equip, not as gear)
      equipGear(this.rig, slot, m); (this._gear ||= {})[slot] = id;
      if (slot === 'body') setDress(this.rig, look || (id ? 'war' : 'bare')); // (body76, Roy 10.11: nothing in the body slot is her bare body and a linen loincloth, not the black dress)
    }
    if (this._gear?.neck) { equipGear(this.rig, 'neck', null); this._gear.neck = null; }
    // round 33: a shield put on or taken off can change how a two-hander is held (mastery, level 100): hold it anew
    if (!this._equipping && this._wstyle && (this._wstyle !== this.W.style || (this._woff ?? null) !== (this.W.offW ?? null))) this.equip(this.hero.weapon); // (combat93: or a second weapon taken in or out of the off hand)
  }
  busy() { return this.atk >= 0 || this.roll >= 0 || this.skillT >= 0 || this.drinkT >= 0 || this.charge >= 0; }
  // slowed by k (0..1) for dur s; the stronger one wins, a roll still carries her its full length
  slowBy(k, dur, color = '#cfe8ff') {
    if (this.g.godmode || this.dead || this.inv > 0) return;
    if (this.snareT <= 0) this.g.floatAt?.(this.pos, t(L('האטה', 'Slowed')), 'miss', 2.4);
    this.snare = Math.max(this.snareT > 0 ? this.snare : 0, Math.min(.7, k)); this.snareT = Math.max(this.snareT, dur); this.snareC = color;
  }
  get snareK() { return this.snareT > 0 ? 1 - this.snare : 1; }
  // what her speed is multiplied by beyond the base: the worn gear's and blessings' move bonus (hero.stats.speed, capped) and,
  // online only, the dev multiplier (campaign: devSpeedMul is always 1, so this is 1 + stats.speed as before)
  get speedK() { return (1 + (this.hero.stats.speed || 0)) * (ONLINE ? this.devSpeedMul || 1 : 1); }
  // stamina: rolls and sprinting spend it, it flows back after a short rest
  spend(n) { if (this.st < n) { this.g.onNoStamina?.(); return false; } this.st -= n; this.stT = .7; return true; }
  // a step of walking at speed (vx, vz). On ice (ice.js) without ice boots (bonus.ice) her feet find little grip (Roy:
  // "a little hard to walk and run, not too much"): her speed follows the stick slowly, runs on after she lets go and
  // swings wide on a turn; sprinting adds little. Off the ice she walks at (vx, vz) exactly.
  iceStep(dt, vx, vz, prof = 'ground') {
    const g = this.g, v = this.iceV || (this.iceV = { x: 0, z: 0, t: 0 }), now = g.time || 0;
    if (now - v.t > .15) { v.x = 0; v.z = 0; } // back from a blow, a roll or a skill: she starts from rest
    v.t = now;
    const grip = Math.min(1, this.hero.bonus.ice || 0), ice = this.mounted || this.drag ? 0 : (g.world.iceAt?.(this.pos.x, this.pos.z) || 0) * (1 - grip);
    if (ice > 0) {
      const cap = this.speed * this.speedK * 1.15, s = Math.hypot(vx, vz); // a sprint is barely faster than a walk
      if (s > cap) { vx *= cap / s; vz *= cap / s; }
    }
    if (MV.on && ice <= 0) return this.v2Step(dt, vx, vz, prof, v); // Movement V2: off the ice her velocity follows the stick through accel / brake curves (below)
    const lam = (vx || vz ? 1.8 : 2.4) * ice + 40 * (1 - ice), k = ice > 0 ? 1 - Math.exp(-lam * dt) : 1; // ~2 m of glide from a walk
    const skid = Math.hypot(vx - v.x, vz - v.z);
    v.x += (vx - v.x) * k; v.z += (vz - v.z) * k;
    if (Math.abs(v.x) + Math.abs(v.z) < .03) { v.x = 0; v.z = 0; }
    if (v.x || v.z) this.moveBy(v.x * dt, v.z * dt);
    // arms out for balance; a spray of shavings from a hard skid
    this.anim.slip = (this.anim.slip || 0) + ((ice > .3 ? ice * Math.min(1, .45 + skid * .2 + Math.hypot(v.x, v.z) * .08) : 0) - (this.anim.slip || 0)) * Math.min(1, dt * 6);
    if (ice > .3 && skid > 2.5 && Math.random() < .35) g.fx?.spawn(tmp.set(this.pos.x, this.pos.y + .08, this.pos.z), 1, { colors: ['#ffffff', '#dff2fb'], speed: 1.6, life: .4, gravity: 3, size: .09 });
  }
  // Movement V2 (js/movement.js): one frame of her ground velocity toward (vx, vz), the velocity the stick asks for (the same one
  // the old line set outright). Exact for any dt (the mean velocity over the frame moves her), the walls take her speed with them.
  v2Step(dt2, vx, vz, prof2, v5) {
    let P18 = this.pos, o2 = this._mv2 ||= { vx: 0, vz: 0, mx: 0, mz: 0, k: 0, ax: 0, az: 0, st: false, lx: 0, lz: 0, prof: "ground", animSp: 1, sprint: false };
    v5.px !== void 0 && Math.hypot(P18.x - v5.px, P18.z - v5.pz) > 2.5 && (v5.x = 0, v5.z = 0), groundVel(v5.x, v5.z, vx, vz, dt2, prof2, o2, this.motionK());
    let nx = o2.vx, nz2 = o2.vz, rx = o2.mx * dt2, rz = o2.mz * dt2;
    if (rx || rz) {
      let px12 = P18.x, pz = P18.z;
      this.moveBy(rx, rz);
      let req = Math.hypot(rx, rz), got = Math.hypot(P18.x - px12, P18.z - pz);
      if (got < req * 0.25) {
        let r7 = got / req;
        nx *= r7, nz2 *= r7;
      }
    }
    o2.ax = dt2 > 0 ? (nx - v5.x) / dt2 : 0, o2.az = dt2 > 0 ? (nz2 - v5.z) / dt2 : 0, o2.st = true, o2.prof = prof2, v5.x = nx, v5.z = nz2, !vx && !vz && Math.abs(v5.x) + Math.abs(v5.z) < 0.05 && (v5.x = 0, v5.z = 0), v5.px = P18.x, v5.pz = P18.z, this.anim.slip = (this.anim.slip || 0) * (1 - Math.min(1, dt2 * 6));
    let T7 = MV.tele;
    T7.mode = prof2, T7.speed = Math.hypot(v5.x, v5.z), T7.target = Math.hypot(vx, vz), T7.ix = vx, T7.iz = vz, T7.vx = v5.x, T7.vz = v5.z, T7.ax = o2.ax, T7.az = o2.az, T7.steps++;
  }
  // her heading toward ang (the way the stick points): the old fixed 250 ms catch-up, or V2's turn-rate-capped one
  turnTo(ang4, dt2, prof2) {
    if (!MV.on) {
      this.facing = lerpAng(this.facing, ang4, 1 - Math.pow(1e-4, dt2));
      return;
    }
    let P18 = MV.cfg[prof2] || MV.cfg.ground;
    MV.tele.turn = ang4;
    let P18_2 = this.motionK();
    this.facing = turnStep(this.facing, ang4, dt2, kOf(P18.face90) * P18_2.turn, P18.maxTurn * P18_2.turn);
  }
  motionK() {
    return motionOf(this.g.jobs?.active || jobOfStyle(this.W?.style));
  }
  // Movement V2, once a frame after the walk: (1) a stride that goes on while she brakes (anim.moving stays up until the
  // glide is done, so the feet keep stepping at the speed she really has: models.js gaitPhase reads it) and (2) a cosmetic lean
  // into a push or a stop (anim.lean, models.js; nothing that collides, hits or travels reads it)
  mvPost(dt, moving, swim) {
    const o = this._mv2, A = this.anim, L = A.lean ||= { x: 0, z: 0 }, T = MV.tele;
    if (!MV.on || !o) { L.x = L.z = 0; A.gaitK = 0; return; }
    A.gaitK = MV.cfg.gaitK || 70; // (models.js gaitPhase: the stride's speed estimate follows a brake within ~15 ms instead of ~70)
    const sp = this.iceV ? Math.hypot(this.iceV.x, this.iceV.z) : 0;
    const free = this.roll < 0 && this.skillT < 0 && this.charge < 0 && this.atk < 0 && this.drinkT < 0 && !swim && !this.walkTarget && !this.mounted && !this.boat;
    if (A.moving) { o.animSp = A.speed; o.sprint = !!A.run; }
    else if (free && !moving && o.st && sp > .4) { A.moving = true; A.speed = o.animSp; A.run = o.sprint; } // braking: the legs follow her speed down
    let tx = 0, tz = 0;
    if (o.st && free) { // lean: forward into a push, back into a stop, over to the side into a turn (her own frame: forward sin/cos of facing)
      const P = MV.cfg[o.prof] || MV.cfg.ground, f = this.facing, fx = Math.sin(f), fz = Math.cos(f), af = o.ax * fx + o.az * fz, al = o.ax * -Math.cos(f) + o.az * Math.sin(f);
      tx = Math.max(-P.leanMax, Math.min(P.leanMax, af * P.leanK)); tz = -Math.max(-P.leanMax, Math.min(P.leanMax, al * P.leanK)); // (z: the body is mirrored, models.js: -z tips her to her own right)
    }
    const k = 1 - Math.exp(-dt * 12); L.x += (tx - L.x) * k; L.z += (tz - L.z) * k;
    if (Math.abs(L.x) < 1e-3 && Math.abs(L.z) < 1e-3 && !tx && !tz) L.x = L.z = 0;
    if (!free && this.iceV && (this.roll >= 0 || (this.skillT >= 0 && !this.skillWalk))) { this.iceV.x = 0; this.iceV.z = 0; } // a roll or a skill that carries her starts from rest and ends at rest: no walking speed rides into or out of a dash
    o.st = false; T.facing = this.facing;
  }
  update(dt2, ctl) {
    let g6 = this.g, st6 = this.style;
    this.fxLock && (ctl = null, this.inv = Math.max(this.inv, 0.2)), this.inv = Math.max(0, this.inv - dt2), this.rollCd = Math.max(0, this.rollCd - dt2);
    {
      let cd2 = this.atkCd - dt2;
      this._cdOver = this.atkCd > 0 && cd2 < 0 ? -cd2 : 0, this.atkCd = Math.max(0, cd2);
    }
    this.comboWin = Math.max(0, this.comboWin - dt2), this.hitT = Math.max(0, this.hitT - dt2), this.atkBuf = Math.max(0, this.atkBuf - dt2), this.calmT += dt2;
    {
      let n_b = (this.atkGapT || 0) - dt2;
      this._gapOver = this.atkGapT > 0 && n_b < 0 ? -n_b : 0, this.atkGapT = Math.max(0, n_b);
    }
    this.snareT > 0 && (this.snareT -= dt2, Math.random() < dt2 * 9 && g6.fx.spawn(tmp.set(this.pos.x + (Math.random() - 0.5) * 0.7, this.pos.y + 0.15, this.pos.z + (Math.random() - 0.5) * 0.7), 1, { color: this.snareC, speed: 0.5, life: 0.5, gravity: -1, size: 0.09 })), this.drag && ctl && (ctl.attack || ctl.dodge || ctl.attackHeld) && (this.drag.letGo?.(), ctl.attack = ctl.dodge = ctl.attackHeld = false);
    let H7 = this.hero, B11 = H7.stats;
    let atkOpen = this.atkCd <= 0 && this.atkGapT <= 0 && (this.atk < 0 || !this.charged && !!this.move && this.hitIx >= this.move.h.length); // the next blow may start now (the same test as where it starts, below)
    if (H7.mp = Math.min(H7.maxMp, H7.mp + dt2 * (0.5 * (1.1 + H7.level * 0.05 + B11.mpRegen) + H7.maxMp * MP_REGEN_PCT)), B11.hpRegen && !this.dead && (H7.hp = Math.min(H7.maxHp, H7.hp + dt2 * B11.hpRegen)), this.calmT > 6 && !this.dead && (H7.hp = Math.min(H7.maxHp, H7.hp + dt2 * H7.maxHp * 54e-4)), ctl && ctl.attack) {
      // atkqueue (Roy 19.11: "if I click fast 3 times it does 3 attacks.. it can reach 5-6 extra attacks.. as long as I keep clicking and
      // the next attack has not started yet, the next attack simply will not happen"): a press while a blow is in progress (the next
      // one may not start yet: mid-move, the gap between blows, the finisher's pause) is DROPPED. It used to be counted (up to
      // ATK_QUEUE.max = 4, kept for as long as she was busy), and the count then played out blow after blow with no button down.
      // A press when the next blow may start is that blow (kept ATK_QUEUE.window s only while a roll / a drink / a skill holds her).
      atkOpen ? (this.atkQ = 1, this.atkBuf = ATK_QUEUE.window) : 0;
    }
    (!atkOpen || this.atkBuf <= 0 || this.dead) && (this.atkQ = 0, this.atkBuf = 0);
    // motion221 (Roy 21.11: "holding the mouse button must not keep attacking forever"): a held MOUSE button is one blow per press
    // (ctl.attackMouse, main.js); online a held key, pad button or touch button still repeats the blow as before
    let st6_2 = !!(ctl && ctl.attackHeld && !ctl.attackMouse && this.g.chargeGate && this.charge < 0 && !this.canCharge());
    (!ctl || ctl.attackCancel) && this.cancelCharge(), ctl || (this.atkQ = 0), !ctl && this.atk >= 0 && this.cancelAttack();
    let mv2 = ctl ? ctl.move : { x: 0, y: 0 }, moving = Math.hypot(mv2.x, mv2.y) > 0.1;
    this.knock.lengthSq() > 1e-3 && (this.moveBy(this.knock.x * dt2, this.knock.z * dt2), this.knock.multiplyScalar(Math.pow(2e-3, dt2)));
    let depth = g6.world.depthAt(this.pos.x, this.pos.z);
    this.inWater = depth;
    let wadeK = depth > 0.15 ? Math.max(0.55, 1 - depth * 0.5) : 1, swim = this.swimming = depth > (this.swimming ? 0.95 : 1.05) && !this.walkTarget;
    this.stT > 0 ? this.stT -= dt2 : this.st = Math.min(this.stMax, this.st + dt2 * (this.g.staRegen ? this.g.staRegen(this) : this.tired ? 22 : 34)), this.tired && this.st > 30 && (this.tired = false), this.sprinting = false;
    let sp = false, n_p = this.roll >= 0;
    if (this.holdT = ctl && ctl.attackHeld ? this.holdT + dt2 : 0, swim && this.skillT >= 0 && (g6.interruptSkill?.("swim"), this.skillT >= 0 && (this.skillT = -1, this.anim.skill = null, this.skillTick = null, this.skillMove = 0, this.skillId = null, this.skillWalk = false, this.lift = 0)), swim && this.skillT < 0) {
      if (this.cancelAttack(), this.cancelCharge(), this.roll = -1, this.block = false, this.anim.attackT = -1, moving && ctl) {
        let fast = CAN_SPRINT && ctl.sprint && !this.tired && this.st > 0;
        fast && (this.st -= dt2 * 14, this.stT = 0.6, this.sprinting = true, this.st <= 0 && (this.st = 0, this.tired = true));
        let sp_2 = this.speed * (fast ? 0.85 : 0.55);
        this.moveBy(mv2.x * sp_2 * dt2, mv2.y * sp_2 * dt2), this.facing = lerpAng(this.facing, Math.atan2(mv2.x, mv2.y), 1 - Math.pow(2e-3, dt2)), this.swimT += dt2 * (fast ? 1.5 : 1), Math.random() < 0.3 && g6.fx.spawn(tmp.set(this.pos.x - Math.sin(this.facing) * 0.8, this.pos.y + depth, this.pos.z - Math.cos(this.facing) * 0.8), 1, { color: "#ffffff", speed: 1.2, life: 0.45, gravity: 3, size: 0.12 }), this.stepT = (this.stepT || 0) + dt2, this.stepT > 0.6 && (this.stepT = 0, audio.sfxPlay("splash", { vol: 0.45 }));
      } else this.swimT += dt2 * 0.35;
      this.anim.skill = { id: "swim", t: this.swimT * 0.9 % 1, moving: moving };
    } else this.swimWas && (this.anim.skill = null);
    if (this.swimWas = swim, !swim && this.skillT >= 0 && ctl && ctl.dodge && !this.skillNoRoll && this.rollCd <= 0 && this.charge < 0 && this.spend(rollCost(this.W?.stance, !ONLINE))) {
      let tick6 = this.skillTick, dur = this.skillDur || 0.5, t6 = this.skillT;
      tick6 && !this.skillCarry && g6.updaters.push({ fn: (d2) => {
        if (this.dead) return false;
        t6 += d2 / dur;
        try {
          tick6(d2, Math.min(1, t6));
        } catch (e2) {
          return console.warn("skill", e2), false;
        }
        return t6 < 1;
      } }), this.skillT = -1, this.anim.skill = null, this.skillTick = null, this.skillMove = 0, this.skillId = null, this.skillWalk = false, this.lift && (this.lift = 0, g6.cam && (g6.cam.kick = 1)), this.roll = 0, this.rollCd = 0.55, this.inv = Math.max(this.inv, 0.36), moving ? this.rollDir.set(mv2.x, 0, mv2.y).normalize() : this.rollDir.set(Math.sin(this.facing), 0, Math.cos(this.facing)), this.facing = Math.atan2(this.rollDir.x, this.rollDir.z), audio.sfxPlay("dodge"), g6.onPlayerDodge?.(this.rollDir);
    }
    let walkAtk = 0;
    if (!swim) if (this.skillT >= 0) {
      this.skillT += dt2 / (this.skillDur || 0.5), this.anim.skill = { id: this.skillAnim, t: Math.min(1, this.skillT), v: this.skillPV || 0 };
      let sx = this.pos.x, sz2 = this.pos.z;
      if (this.skillTick?.(dt2, this.skillT), this.skillWalk = false, moving && ctl && Math.abs(this.pos.x - sx) + Math.abs(this.pos.z - sz2) < 1e-4) {
        let k3 = this.speed * this.speedK * (this.skillMove || SKILL_WALK) * wadeK * dt2;
        if (this.moveBy(mv2.x * k3, mv2.y * k3), this.skillWalk = !this.lift, MV.on && this.skillWalk && dt2 > 0) {
          let v5 = this.iceV ||= { x: 0, z: 0, t: 0 };
          v5.x = mv2.x * k3 / dt2, v5.z = mv2.y * k3 / dt2, v5.t = g6.time;
        }
      }
      this.anim.skill && (this.anim.skill.walk = this.skillWalk), this.skillT >= 1 && (this.skillT = -1, this.anim.skill = null, this.skillTick = null, this.skillMove = 0, this.skillWalk = false);
    } else if (this.drinkT >= 0) this.drinkT += dt2 / DRINK_TIME, this.anim.drink = this.drinkT, moving && ctl && this.moveBy(mv2.x * this.speed * 0.4 * dt2, mv2.y * this.speed * 0.4 * dt2), this.drinkT >= 1 && (this.drinkT = -1, this.anim.drink = -1);
    else if (this.roll >= 0) this.roll += dt2 / 0.38, this.moveBy(this.rollDir.x * 13.2 * dt2 * (1 - this.roll * 0.5) * wadeK, this.rollDir.z * 13.2 * dt2 * (1 - this.roll * 0.5) * wadeK), Math.random() < 0.5 && g6.fx.spawn(tmp.set(this.pos.x, this.pos.y + 0.1, this.pos.z), 1, { color: depth > 0.1 ? "#cfefff" : "#8a7b62", speed: 1.5, life: 0.4, gravity: 1 }), this.roll >= 1 && (this.roll = -1);
    else if (ctl) {
      if (ctl.block && !ctl.attack && this.atk >= 0 && this.move && !this.charged && this.hitIx >= this.move.h.length && canCancel("guard", phaseOf(this.move, this.atk, this.chainAt), this.charged) && this.charge < 0 && this.cancelAttack(), this.block = ctl.block && this.atk < 0 && this.charge < 0 && !this.drag, ctl.dodge && this.rollCd <= 0 && (this.charge < 0 || st6.drawHold) && this.spend(rollCost(this.W?.stance, !ONLINE))) this.roll = 0, this.rollCd = 0.55, this.inv = 0.36, this.atkQ = 0, this.atkBuf = 0, this.atk >= 0 && this.cancelAttack(), this.charge >= 0 && this.cancelCharge(), moving ? this.rollDir.set(mv2.x, 0, mv2.y).normalize() : this.rollDir.set(Math.sin(this.facing), 0, Math.cos(this.facing)), this.facing = Math.atan2(this.rollDir.x, this.rollDir.z), audio.sfxPlay("dodge"), g6.onPlayerDodge?.(this.rollDir);
      else if (this.charge >= 0) {
        this.charge += dt2, this.atkBuf = 0, this.atkQ = 0;
        let lv2 = Math.min(1, this.charge / 1.1);
        if (ctl.aim ? this.faceTo(ctl.aim, 1 - Math.pow(1e-3, dt2)) : moving && (this.facing = lerpAng(this.facing, Math.atan2(mv2.x, mv2.y), 1 - Math.pow(0.01, dt2))), Math.random() < 0.1 + lv2 * 0.25) {
          let a3 = Math.random() * 6.283, r7 = 1.2 - lv2 * 0.6;
          g6.fx.spawn(tmp.set(this.pos.x + Math.sin(a3) * r7, this.pos.y + 0.2 + Math.random() * 1.4, this.pos.z + Math.cos(a3) * r7), 1, { colors: lv2 >= 1 ? ["#fff6c0", "#ffd24a"] : ["#9ff0ff", "#ffffff"], speed: 0.6, life: 0.35, gravity: -2, size: 0.1 + lv2 * 0.06 });
        }
        (this.chargePulse = (this.chargePulse || 0) - dt2) <= 0 && (this.chargePulse = lv2 >= 1 ? 0.3 : 0.42 - lv2 * 0.14, g6.skillFx?.ring(this.pos, { r0: 2.1 - lv2 * 0.4, r1: 0.35, color: lv2 >= 1 ? "#ffd24a" : "#9ff0ff", life: 0.38, opacity: 0.3 + lv2 * 0.25 })), lv2 >= 1 && !this.chargeFull && (this.chargeFull = true, sfx("charge_full", "magic", { vol: 0.8 * LOUD }), g6.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.1, this.pos.z), 18, { colors: ["#fff6c0", "#ffd24a", "#ffffff"], speed: 4, life: 0.4, gravity: 0, size: 0.12 }), g6.skillFx?.ring(this.pos, { r0: 0.4, r1: 2.6, color: "#fff2b0", life: 0.35, opacity: 0.6 })), this.anim.skill = { id: "chargeHold", t: lv2 }, ctl.attackHeld || (this.anim.skill = null, this.charge = -1, this.chargeFull = false, this.startMove(st6, st6.combos - 1, ctl, mv2, moving, 1.5 + lv2 * 1.8), sfx("wh_charge", "heavy_swing", { vol: LOUD }));
      } else if (this.holdT > 0.38 && this.atk < 0 && this.atkCd <= 0 && this.hitT <= 0 && this.canCharge()) this.charge = 0, this.chargeFull = false, this.chargePulse = 0, this.atkBuf = 0, this.atkQ = 0, this.block = false, sfx("charge_start", null, { vol: LOUD });
      else if ((this.atkQ > 0 || st6_2) && this.atkCd <= 0 && this.atkGapT <= 0 && (this.atk < 0 || !this.charged && this.move && this.hitIx >= this.move.h.length)) {
        let carry = Math.min(0.1, this._gapOver || this.atk < 0 && this._cdOver || 0);
        this.startMove(st6, this.atk >= 0 || this.comboWin > 0 ? (this.combo + 1) % st6.combos : 0, ctl, mv2, moving), carry > 0 && this.atk === 0 && (this.atk = carry / this.atkDur, this.atkGapT = Math.max(0, this.atkGapT - carry));
      }
      if (this.atk >= 0) {
        let M13 = this.move, atk0 = this.atk;
        this.atk += dt2 / this.atkDur, this.atkAim != null && this.atkFace != null && ctl.look && this.aimFollow(ctl.look), this.atkFace != null && M13 && (this.facing = turnStep(this.facing, this.atkFace, dt2, FACE.k, turnRate(this.W.style, phaseOf(M13, atk0, this.chainAt), this.W.stance))), st6.drawHold && !this.charged && this.hitIx === 0 && ctl.attackHeld && this.atk > M13.h[0][0] - 0.03 && this.canCharge() && (this.holdT > 0.38 && this.hitT <= 0 ? (this.atk = -1, this.move = null, this.atkBuf = 0, this.atkQ = 0, this.comboWin = 0, this.stepD = 0, this.charge = 0, this.chargeFull = false, this.chargePulse = 0, this.block = false, this.anim.skill = { id: "chargeHold", t: 0 }, sfx("charge_start", null, { vol: LOUD })) : this.atk = M13.h[0][0] - 0.03);
        let u2 = Math.min(1, Math.max(0, (this.atk - 0.02) / (this.stepEnd - 0.02))), want2 = this.stepD * u2 * u2 * (3 - 2 * u2), d2_2 = want2 - this.stepDone;
        d2_2 > 1e-4 && this.moveBy(Math.sin(this.facing) * d2_2, Math.cos(this.facing) * d2_2), this.stepDone = want2, moving && !this.drag && this.atk >= 0 && !(this.charged && st6.drawHold) && (this.walkOn(dt2, mv2, this.atkWalk ?? 1, depth, wadeK, false), walkAtk = this.atkWalk ?? 1);
        let sweep3 = this.atk >= 0 && !!g6.combatSweep && !this.mounted && (!st6.ranged || this.closeBash) && !g6.basicIsSpell?.();
        for (sweep3 && g6.combatSweep(this, M13, atk0, this.atk); this.hitIx < M13.h.length && this.atk >= M13.h[this.hitIx][0]; ) {
          let i2 = this.hitIx++, x2 = M13.h[i2][2] || {};
          g6.slashFx?.(this, i2), sweep3 && (!x2.shot && !x2.orb || this.closeBash) ? g6.hitPulse?.(this, this.combo, M13.h[i2]) : g6.playerHit(this, this.combo, M13.h[i2]), this.hitIx < M13.h.length && sfx("wh_" + this.W.style, M13.sfx, { step: (M13.ss ?? this.combo) + this.hitIx, sp: this.atkSp || 1, vol: LOUD });
        }
        if (this.atk >= 1) {
          let fin2 = this.charged, over8 = (this.atk - 1) * this.atkDur;
          this.atkEndT = g6.time || 0, this.atk = -1, this.atkFace = null, this.aimLinger = this.atkAim != null ? AIM_LINGER : 0, this.atkAim = null, this.comboWin = fin2 ? 0 : 0.55, this.atkCd = fin2 ? Math.max(1e-6, 0.25 - over8) : 0, this.charged = false, this.chargeMul = 1, this.move = null;
        }
      } else if (moving && ctl.attackHeld && !ctl.attackMouse && this.charge < 0) walkAtk = this.atkWalkK(st6), this.walkOn(dt2, mv2, walkAtk, depth, wadeK, !this.aimHold(ctl, dt2));
      else if (!(this.charge >= 0 && st6.drawHold)) if (moving && this.block && !ONLINE) { // Roy 06.12 (campaign): no step while the guard is up; she only turns
        ctl.aim || this.turnTo(Math.atan2(mv2.x, mv2.y), dt2, "combat"), (this.anim.slip > 0.01 || this.iceV && (this.iceV.x || this.iceV.z)) && this.iceStep(dt2, 0, 0, this._mv2?.prof);
      } else if (moving) {
        let campTown = !ONLINE && (!!g6.inTown || g6.world?.realm?.kind === "temple"); // Roy 27.11 (campaign): in a town she only walks, elsewhere she only runs (runblend.js CAMP_RUN)
        let run = CAN_SPRINT && !CAMP_ONLY_RUN && ctl.sprint && !this.block && !this.tired && this.st > 0 && !this.drag;
        run && (this.sprinting = true, g6.inCombat?.() !== false && (this.st -= dt2 * 15, this.stT = 0.6, this.st <= 0 && (this.st = 0, this.tired = true))), sp = !this.block && !this.drag;
        let rel = ctl.rel ?? null, fwd = rel === null ? 1 : Math.cos(Math.atan2(mv2.x, mv2.y) - rel); // run173: WASD in her aim's frame (main.js aimRelMove): fwd 1 ahead, -1 back
        CAMP_ONLY_RUN && sp && (this.autoK = campTown || (g6.time || 0) - this.atkEndT < CAMP_ATK_WALK ? 1 : CAMP_RUN, this.runT = 0, this.runIdle = 0, this._arAt = g6.time || 0);
        let n_w = CAMP_ONLY_RUN ? sp ? this.autoK : 1 : sp ? this.autoRun(dt2, fwd >= AIM_REL.runCos ? "go" : "cut") : 1, run_2 = n_w > 1.001, sp_3 = this.speed * this.speedK * (this.block ? 0.45 : this.drag ? 0.55 : Math.max(run ? SPRINT_K : 1, n_w)) * wadeK * this.snareK * (fwd < 0 ? 1 + (1 - AIM_REL.back) * fwd : 1), prof2 = run || run_2 ? "sprint" : this.block || this.drag ? "combat" : "ground";
        this.iceStep(dt2, mv2.x * sp_3, mv2.y * sp_3, prof2), this.block && ctl.aim || this.aimHold(ctl, dt2) || this.turnTo(Math.atan2(mv2.x, mv2.y), dt2, prof2), this.stepT = (this.stepT || 0) + dt2 * wadeK * Math.max(run ? 1.5 : 1, n_w), this.stepT > 0.32 && (this.stepT = 0, this.rig?.hovering || (g6.footstep?.(this.pos, depth, { run: run || run_2, heavy: !!this.drag }), (run || run_2) && this.kick(depth)));
      } else (this.anim.slip > 0.01 || this.iceV && (this.iceV.x || this.iceV.z)) && this.iceStep(dt2, 0, 0, this._mv2?.prof);
      this.block && ctl.aim ? this.faceTo(ctl.aim, 1 - Math.pow(1e-4, dt2)) : ctl.look && !moving && (ctl.attackHeld || this.aimLinger > 0) && this.atk < 0 && this.charge < 0 && !this.drag && !this.walkTarget && this.faceTo(ctl.look, 1 - Math.pow(5e-4, dt2));
    } else this.block = false;
    this.aimLinger > 0 && this.atk < 0 && (this.aimLinger -= dt2);
    sp || this.autoRun(dt2, n_p || this.roll >= 0 ? "hold" : (!moving || !ctl) && this.atk < 0 && this.charge < 0 && this.skillT < 0 && this.drinkT < 0 && !swim ? "idle" : "cut");
    let n_g = sp && this.autoK > 1.001;
    depth > 0.2 && moving && Math.random() < 0.25 && g6.fx.spawn(tmp.set(this.pos.x, this.pos.y + depth, this.pos.z), 1, { color: "#e8f8ff", speed: 1.4, life: 0.35, gravity: 5, size: 0.1 }), this.cheerT >= 0 && (this.cheerT += dt2 / 1.1, this.anim.cheer = this.cheerT, this.cheerT >= 1 && (this.cheerT = -1, this.anim.cheer = -1)), this.walkTarget || (this.anim.moving = moving && ctl && !(this.block && !ONLINE) && (!(ctl.attackHeld && !ctl.attackMouse) && this.atk < 0 || walkAtk > 0) && this.roll < 0 && (this.skillT < 0 || this.skillWalk) && this.charge < 0 && !swim, this.anim.speed = (walkAtk > 0 ? walkAtk : this.block ? 0.5 : this.sprinting ? 1.55 : this.drag ? 0.62 : 1) * wadeK, this.anim.run = this.sprinting && !swim, n_g && this.anim.moving && (this.anim.run = true, this.anim.speed = Math.max(this.anim.speed, Math.min(1.55, 1 + 0.55 * (this.autoK - 1) / (SPRINT_CAMPAIGN - 1)) * wadeK))), this.mvPost(dt2, moving && !!ctl, swim), this.speedUp = this.speed / BASE_SPEED * this.speedK * this.snareK * wadeK, this.anim.trail = !!this.anim.run && this.anim.moving && fastRun(this.speedUp * (n_g ? Math.max(this.sprinting ? 1 : 0, (CAMP_ONLY_RUN ? AUTO_RUN.max : this.autoK) / AUTO_RUN.trailRef) : 1), this.anim.trail), this.anim.drag = !!this.drag && !swim, this.anim.calm = g6.inCombat?.() === false, this.anim.ground ||= (x2_2, z2) => this.g.world?.ground ? this.g.world.ground(x2_2, z2) : -1e9, this.guardHit = this.block ? Math.max(0, (this.guardHit || 0) - dt2 * 4.5) : 0, this.anim.guardHit = this.guardHit, this.anim.block = this.block, this.anim.attackT = this.atk, this.atk >= 0 && this.atkInst === this._lagInst || (this._animLag = 0, this._lagInst = this.atkInst), this.visHold > 0 ? (this.visHold -= dt2, this.atk >= 0 && this.visHoldT >= 0 && (this._animLag = Math.max(this._animLag || 0, this.atk - this.visHoldT))) : this._animLag > 0 && (this._animLag = Math.max(0, this._animLag - dt2 * VSTOP.catchK / Math.max(0.05, this.atkDur))), this.atk >= 0 && this._animLag > 0 && (this.anim.attackT = Math.max(0, this.atk - this._animLag)), this.anim.atkDur = this.atkDur, this.anim.combo = this.move?.pose ?? this.combo, this.anim.move = this.atk >= 0 && this.move?.move || null, this.anim.atkVar = this.atk >= 0 && this.atkVar || null, this.anim.style = this.W.style;
    let F3 = this.anim.feet ||= {};
    F3.x = this.pos.x, F3.z = this.pos.z, F3.fa = this.facing, F3.left = this.atk >= 0 ? Math.max(0, this.stepD - this.stepDone) : 0, F3.hit = this.atk >= 0 && this.move ? this.move.h[this.move.h.length - 1][0] : 1, F3.n = this.atk >= 0 && this.move ? this.move.h.length : 0, F3.rem = this.atk >= 0 ? Math.max(0, (this.stepEnd - this.atk) * this.atkDur) : 0, this.anim.roll = this.roll, this.anim.stagger = this.hitT > 0 ? this.hitT : 0;
    {
      let u2_2 = this.hitT > 0 ? 1 - this.hitT / (this.hitDur || 0.25) : 1;
      this.anim.flinch = u2_2 < 1 && !swim && this.roll < 0 ? (u2_2 < 0.18 ? u2_2 / 0.18 : (1 - u2_2) / 0.82) * (0.09 + (this.hitW || 0) * 0.16) * (this.hitBack || 1) : 0;
    }
    if (!swim && this.skillT < 0 && this.lift && (this.lift = 0, this.g.cam && (this.g.cam.kick = 1)), this.hop = this.vertical(dt2, swim, depth) + (swim ? 0 : this.lift || 0) + (this.fxLift || 0), animateRig(this.rig, this.visHold > 0 ? dt2 * VSTOP.poseK : dt2, this.anim), this._tilt = (this._tilt || 0) + ((swim ? 1.3 : 0) - (this._tilt || 0)) * Math.min(1, dt2 * 7), this._tilt > 0.01) {
      let b3 = this.rig.body;
      b3.rotation.x = this._tilt, b3.position.z = -Math.sin(this._tilt) * 0.9, b3.position.y = 0.9 - Math.cos(this._tilt) * 0.9 - 0.25 * this._tilt;
    } else this._tilt > 0 && (this._tilt = 0, this.rig.body.position.set(0, 0, 0), this.rig.body.rotation.x = 0);
    this.sync();
  }
  // round 33 (physics): how high her body rides over pos.y, the ground under her (pos.y itself is always the ground: the
  // game's rules, reach and hits read it). The water sets where she wants to be: wading sinks her a little, swimming
  // floats her at the surface. She never snaps there: in and out of the water she eases over a few tenths of a second
  // (it was a 65 cm drop as she came out of a swim). A change of ground steeper than any slope she could walk (a step,
  // a stair's tread, a dock's or a bridge's edge, a ledge) is a step or a fall, not a slope: she eases up a step, and off
  // a drop she falls under gravity (from rest; her stride goes on) and lands with a thud. A teleport, a mount, a cut
  // starts her afresh where she stands.
  vertical(dt, swim, depth) {
    const g = this.g, P = this.pos, V = this._vert ||= { x: P.x, y: P.y, z: P.z, h: 0, vy: 0, air: false, t: -1 };
    const wl = swim ? g.world.waterLevel(P.x, P.z) ?? P.y : 0;
    const want = swim ? wl - .55 + Math.sin(this.swimT * 6) * .04 - P.y : -Math.min(.6, Math.max(0, depth - .1) * .6);
    const dh = P.y - V.y, dxz = Math.hypot(P.x - V.x, P.z - V.z), fresh = V.t < 0 || (g.time - V.t) > .25 || dxz > 2.5 || Math.abs(dh) > 15;
    V.x = P.x; V.y = P.y; V.z = P.z; V.t = g.time;
    if (fresh || !(dt > 0)) { V.h = want; V.vy = 0; V.air = false; return V.h; }
    if (Math.abs(dh) > .05 && Math.abs(dh) > dxz * 1.6 + .02) { V.h -= dh; if (dh < -.12) V.air = true; } // a step or a drop: her body stays where it was this instant
    let h = V.h;
    if (V.air && h > want + .005) { // falling: gravity (m/s^2, the same 9.8 the ropes use, doubled for the game's snappier feel)
      V.vy = Math.max(V.vy - 19.6 * dt, -30); h += V.vy * dt;
      if (h <= want) { const v = -V.vy; h = want; V.vy = 0; V.air = false; this.landed(v, depth); }
    } else { V.air = false; V.vy = 0; h += (want - h) * (1 - Math.exp(-(h < want ? 14 : 9) * dt)); }
    return (V.h = Math.max(want - 1.4, Math.min(want + 20, h))); // (1.4: the most she ever climbs at once, hauling out onto a dock)
  }
  // set down after a fall at speed v (m/s): a thud, a puff of dust or a splash, a shake for a big drop
  landed(v, depth) {
    const g = this.g; if (v < 2.2) return;
    g.footstep?.(this.pos, depth, { run: true, heavy: v > 5 });
    g.fx?.spawn(tmp.set(this.pos.x, this.pos.y + Math.max(0, depth) + .05, this.pos.z), Math.min(14, Math.round(v * 1.6)), { colors: depth > .1 ? ['#ffffff', '#cfe8f5'] : ['#c9b48a', '#a8946a', '#8a7058'], speed: 1.2 + v * .25, life: .45, gravity: 5, size: .12, up: .4, spread: .4 });
    if (v > 6) g.shake?.(Math.min(.3, v * .025));
  }
  // how hard a blow lands on her, 0..1: its share of her health, more for heavy blows and anything a boss throws.
  // Every hit reaction (stop, shake, red rim, flinch, knockback, sound, number) scales with it.
  hitWeight(amount, from, o = {}) {
    const g = this.g, boss = o.boss || (from && g.enemies.some((e) => e.boss && !e.dead && Math.hypot(e.pos.x - from.x, e.pos.z - from.z) < e.radius + 8));
    return Math.min(1, amount / Math.max(1, this.hero.maxHp) * 3 + (o.heavy ? .4 : 0) + (boss ? .3 : 0));
  }
  // her body glows the faintest white for a moment (round 33, Roy: "almost invisible"; it used to blink white, then red). Each
  // material with an emissive gets a private copy (flashMat) swapped in while it lasts; ticked from g.updaters, which run even
  // while she rides or a scene plays, so it always puts the real materials back
  flashBody(heavy) {
    if (!this._flash) {
      const list = this._flash = [], used = new Set();
      this.rig.root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.fx && !o.material?.transparent && !Array.isArray(o.material)) { const f = flashMat(o.material); if (f) { list.push([o, o.material, f]); used.add(f); } } });
      // opt2811 (rigbatch.js GLOWB): a part the rig batch has merged keeps its material (its merged mesh draws the glow, root.userData.rbGlow
      // = its strength); the others wear the copy as before. Checked every frame: a part merged or let go meanwhile changes sides
      const root = this.rig.root, glow = GLOWB.on, merged = (o) => { const b = root.userData.rb; return !!b && typeof b === 'object' && b.ready && b.sources.has(o); };
      for (const [o, , f] of list) if (!glow || !merged(o)) o.material = f;
      if (glow) root.userData.rbGlow = 0;
      this.g.updaters.push({ fn: (dt) => {
        const t = this._flashT += dt, done = t >= this._flashDur, k = done ? 0 : 1 - t / this._flashDur, I = this._flashPeak * k * k;
        for (const f of used) f.emissiveIntensity = I;
        if (glow && !done) { root.userData.rbGlow = I; for (const [o, m, f] of list) { if (merged(o)) { if (o.material === f) o.material = m; } else if (o.material === m) o.material = f; } }
        if (done) { for (const [o, m, f] of list) if (o.material === f) o.material = m; if (glow) root.userData.rbGlow = null; this._flash = null; return false; }
      } });
    }
    this._flashT = 0; this._flashDur = FLASH_DUR * (heavy ? 1.3 : 1); this._flashPeak = FLASH_PEAK * (heavy ? 1.25 : 1);
  }
  // round 43: inside HIT_IFRAMES after a blow (no monster blow lands); immuneFx: the faint shimmer that says so, at most every .12 s
  immune() { const left = (this.hurtUntil ?? -1) - this.g.time; return !this.dead && left > 0 && left <= HURT_GRACE + 1e-3; }
  immuneFx() {
    const g = this.g, t = g.time || 0; if (this.dead || t - (this._immT ?? -9) < .12) return; this._immT = t;
    g.immuneFx = (g.immuneFx || 0) + 1;
    this.flashBody(false);
    g.fx?.spawn?.(tmp.set(this.pos.x, this.pos.y + 1.1, this.pos.z), 6, { colors: ['#ffffff', '#dfe8f0'], speed: 1.6, life: .3, gravity: -1, size: .08 });
  }
  damage(amount, from, o = {}) {
    // round 31 (Roy): Riposte's guard swallows the first blow whole and sends it back (skillbook.js riposte)
    if (this.riposte && !this.dead && from && this.skillId === 'riposte' && this.riposte(amount, from, o)) return 'blocked';
    if (this.inv > 0 || this.dead || this.g.godmode) return false;
    const g = this.g;
    // round 33 (Roy): the grace after a blow (HURT_GRACE). o.pierce goes through it (a scripted or a meant-to-kill blow: story, sea,
    // the knights' lethal red); o.tick (the sting of standing in fire, poison or lava) neither waits for it nor starts it, so a
    // burning patch can't buy her a second of safety from a boss
    { const left = (this.hurtUntil ?? -1) - g.time; if (!o.pierce && !o.tick && left > 0 && left <= HURT_GRACE + 1e-3) { this.immuneFx(); return false; } } // (a clock that was reset can't strand her in it; round 43: + 1e-3, as g.time + 1.5 - g.time can come out a hair over 1.5 and let every other blow of the same frame through)
    // BETA ONLINE JOBS (spec 3.6): LUK's evasion by the level gap (js/online/jobs.js evade; g.jobs is never there in the campaign).
    // Never for a blow that must land (pierce), a sting (tick) or a marked attack on the ground (ground: run from it instead)
    if (g.jobs && !o.pierce && !o.tick && !o.ground) { const ev = g.jobs.evade(from, o); if (ev) { g.floatAt?.(this.pos, ev, 'miss', 2.4); return false; } } // (false: as a roll through it, nothing lands)
    this.calmT = 0;
    // Roy 03.12 (campaign difficulty, campdiff.js; g.camp is set by the campaign's page only, so online and the dev starts without a tier
    // run the line below as nothing): once per blow, by its source (o.cat: 'boss', else a regular monster), before her guard and the
    // sets' protections. A pierce blow is a story or lethal one (the knights' red, the sea): never scaled. The Riposte line above
    // already sent back the unscaled blow, so a reflected blow is scaled only by Enemy.damage's own side.
    if (g.camp && !o.pierce) amount *= g.camp.inK[o.cat || 'reg'] ?? 1;
    if (g.campThreat && !o.pierce) amount *= g.campThreat(o.cat); // Roy 10.12 (campttk.js, campaign only, null online): chapter difficulty / boss difficulty, each 15% over the one before
    amount *= 1 - this.hero.stats.guard;
    amount *= 1 - Math.min(.9, this.hero.temp?.ward || 0); // round 31: Hera's Blessing halves every blow on top of her guard
    if (g.items) amount = g.items.hurt(amount, from); // round 33: the worn sets' and the weapon family's protections (passives.js)
    const w = this.hitWeight(amount, from, o), heavy = w >= .62;
    if (this.block && from) {
      const a = angTo(this.pos, from);
      if (angDiff(a, this.facing) < 1.2) {
        // the guard takes it: sparks and a clang off the shield (or blade), a short jolt, no red; a grey number for what gets through
        const shd = hasShield(this.hero); // round 23: the worn shield (weapons.js hasShield; an old save without the slot: the weapon's own)
        sfx(shd ? 'block_shield' : 'parry', 'clang', { heavy: o.heavy || heavy });
        tmp.set(this.pos.x + Math.sin(this.facing) * .6, this.pos.y + 1.1, this.pos.z + Math.cos(this.facing) * .6);
        // Roy 31.10 (the guard made to read from the game camera): more and bigger sparks, a flash of light across her guard
        // facing the blow (cfx.guard), and the guard itself knocked back (anim.guardHit: models.js guardTarget); g.guardFx counts them
        g.fx.spawn(tmp, 12 + Math.round(w * 14), { colors: ['#fff', '#ffd04a', '#fff6c0'], speed: 5 + w * 4, life: .36, gravity: 8, size: .14 });
        g.cfx?.impact(tmp, ['#fff6c0', '#ffd04a'], heavy); g.cfx?.guard?.(tmp, a, heavy);
        this.guardHit = 1; g.guardFx = (g.guardFx || 0) + 1;
        g.shake(.14 + w * .22); g.hitstop?.(.04 + w * .05);
        const kb = 3 + w * 4; this.knock.set(Math.sin(a + Math.PI) * kb, 0, Math.cos(a + Math.PI) * kb);
        amount *= 1 - (shd ? Math.min(.95, this.style.block + (this.hero.bonus.block || 0)) : NO_SHIELD); if (amount < 1) return 'blocked'; // a better shield stops more (GEAR bonus.block)
        this.hp -= amount; if (!o.tick) this.hurtUntil = g.time + HURT_GRACE; g.floatAt?.(this.pos, Math.round(amount), 'miss', 2.3); g.onPlayerHurt?.(amount, true); return 'blocked'; // (round 43: what gets through the guard starts HIT_IFRAMES too)
      }
    }
    this.hp -= amount; if (!o.tick) this.hurtUntil = g.time + HURT_GRACE; this.hitT = this.hitDur = .24 + w * .26; this.hitW = w;
    this.hitBack = from && Math.cos(angTo(this.pos, from) - this.facing) < -.2 ? -1 : 1; // struck from behind: she pitches forward
    sfx('v_hurt', 'hurt', { heavy: o.heavy || heavy }); sfx('hit_crush', null, { vol: .3 + w * .8 }); // her gasp over a meaty body blow
    g.shake(.18 + w * .5); g.hurtPulse?.(.4 + w * .42);
    if (heavy) g.flash(.06 + w * .1, '#c8323c');
    if (from) g.hitstop?.(.04 + w * .1); // the world catches for a beat (lava and the like only sting)
    if (!o.tick) { // round 33 (Roy): every blow shoves her back a little, away from where it came from (or back from where she faces)
      const a = from ? angTo(from, this.pos) : this.facing + Math.PI, kb = 3 + w * 5;
      if (from && Math.hypot(from.x - this.pos.x, from.z - this.pos.z) < .01) { /* struck from her own spot: no way to push */ }
      else this.knock.set(Math.sin(a) * kb, 0, Math.cos(a) * kb);
    }
    // a heavy blow breaks her swing or wind-up; a skill plays on (dodges and blocks never get here)
    if (heavy && this.skillT < 0 && !g.items?.poise()) this.cancelAttack(); // (round 33: Cyclopean Stone may hold her swing)
    tmp.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
    g.fx.spawn(tmp, 10 + Math.round(w * 14), { colors: ['#c8323c', '#ff6a6a', '#7a0c14'], speed: 4 + w * 4, life: .45, gravity: 9, size: .12 + w * .05 });
    g.cfx?.impact(tmp, ['#ffffff', '#ff4a4a'], heavy);
    this.flashBody(heavy);
    g.floatAt?.(this.pos, Math.max(1, Math.round(amount)), heavy ? 'hurt crit' : 'hurt', 2.3);
    g.onPlayerHurt?.(amount, false);
    if (this.hp <= 0 && g.skillFx?.cheatDeath?.()) return true; // round 31: Rise of the Phoenix, readied, undoes the death
    if (this.hp <= 0) { this.dead = true; this.anim.attackT = -1; g.onPlayerDeath(); }
    return true;
  }
}

// a patch of burning (or poisoned, or freezing) ground a monster leaves: a glow on the floor that bites whoever stands in it
const PATCH_MAT = new Map();
export function burnPatch(g, x, z, r, dmg, color = '#ff6a1a', life = 2.6, cat) { // (cat: the patch's owner's damage category, campdiff.js: a boss's patch hurts as a boss's blow)
  const y = g.world.ground(x, z), realm = g.world.realm;
  if (!PATCH_MAT.has(color)) PATCH_MAT.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 18), PATCH_MAT.get(color).clone());
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + .12, z); m.renderOrder = 4; g.scene.add(m);
  let t = 0, tick = .3;
  g.updaters.push({ fn: (dt) => {
    t += dt; tick -= dt;
    if (t >= life || g.world.realm !== realm) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); return false; }
    m.material.opacity = Math.min(1, (life - t) * 1.2) * (.45 + Math.sin(t * 13) * .1);
    if (Math.random() < .4) g.fx.spawn(tmp.set(x + (Math.random() - .5) * r * 1.6, y + .2, z + (Math.random() - .5) * r * 1.6), 1, { colors: [color, '#ffffff'], speed: 1, gravity: -2.5, life: .5, size: .11 });
    const v = g.player;
    if (tick <= 0 && v && !v.dead && Math.hypot(v.pos.x - x, v.pos.z - z) < r + v.radius * .5) { tick = .5; v.damage(dmg, { x, y, z }, { tick: true, cat }); } else if (tick <= 0) tick = .1;
    return true;
  } });
}

// the ground where a stone hoplite came down (round 27): a pale crater and dark cracks running out from it, a decal laid
// flat over the slope, there for a few seconds and then fading
let CRACK_TEX = null;
function crackTex() {
  if (CRACK_TEX) return CRACK_TEX;
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const px = (i, j, col) => { x.fillStyle = col; x.fillRect(Math.round(i), Math.round(j), 1, 1); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.hypot(i - N / 2 + .5, j - N / 2 + .5); if (d < 9 + rnd() * 2) px(i, j, d < 5 ? 'rgba(40,32,24,.75)' : 'rgba(70,58,44,.55)'); else if (d < 12 && rnd() < .5) px(i, j, 'rgba(200,190,170,.5)'); }
  for (let k = 0; k < 11; k++) { // the cracks: wandering out from the rim, forking once
    let a = k / 11 * Math.PI * 2 + rnd() * .4, i = N / 2 + Math.sin(a) * 8, j = N / 2 + Math.cos(a) * 8; const len = 14 + rnd() * 14;
    for (let n = 0; n < len; n++) {
      a += (rnd() - .5) * .5; i += Math.sin(a); j += Math.cos(a); px(i, j, 'rgba(30,24,18,.9)'); if (n < len * .5) px(i + 1, j, 'rgba(30,24,18,.6)');
      if (n === Math.floor(len * .55)) { let b = a + (rnd() < .5 ? .7 : -.7), u = i, v = j; for (let m = 0; m < len * .35; m++) { b += (rnd() - .5) * .4; u += Math.sin(b); v += Math.cos(b); px(u, v, 'rgba(30,24,18,.8)'); } }
    }
  }
  CRACK_TEX = new THREE.CanvasTexture(c); CRACK_TEX.magFilter = CRACK_TEX.minFilter = THREE.NearestFilter; CRACK_TEX.generateMipmaps = false;
  return CRACK_TEX;
}
export function stoneCracks(g, x, z, r, life = 4.5) {
  const W = g.world, realm = W.realm, y0 = W.ground(x, z);
  const e = W.ground(x + r, z), wv = W.ground(x - r, z), s = W.ground(x, z + r), n = W.ground(x, z - r), up = Math.max(0, (e + wv) / 2 - y0, (s + n) / 2 - y0);
  const grp = new THREE.Group(); grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-(e - wv) / (2 * r), 1, -(s - n) / (2 * r)).normalize());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * Math.PI * 2; m.renderOrder = 3; grp.add(m);
  grp.position.set(x, y0 + up + .05, z); g.scene.add(grp);
  let t = 0;
  g.updaters.push({ fn: (dt) => {
    t += dt;
    if (t >= life || W.realm !== realm) { grp.removeFromParent(); m.geometry.dispose(); m.material.dispose(); return false; }
    m.material.opacity = Math.min(1, (life - t) / 1.5);
    return true;
  } });
}

// ---------------- enemies ----------------
// base stats at level 1; looks come from the bestiary (registerMonsters) or the old story models
export const ETYPES = {
  hound: { hp: 28, dmg: 8, speed: 5.2, range: 1.6, windup: .35, lunge: 9, radius: .5, recover: .7, color: '#16141c', height: 1.3, splash: ['#ffffff', '#c8323c', '#ff8a6a'], make: makeHound, aggro: 15, leap: { min: 3.5, max: 8, cd: 4.5, h: 1.4, r: 1.6 } },
  shade: { hp: 46, dmg: 13, speed: 2.7, range: 1.9, windup: .6, lunge: 4, radius: .45, recover: .9, color: '#3b4561', height: 2.1, splash: ['#ffffff', '#9fe8ff', '#5a7aa8'], make: makeShade, noStagger: true, aggro: 13, ranged: { kind: 'wisp', min: 3, max: 14, cd: 4.2, windup: .8, mul: .8 } },
  // round 27 (Roy): the mimic is now a faceless marble hoplite behind a huge aspis (models.js makeStoneGuardA), twice as
  // strong (hp 52 -> 104, blow 11 -> 22), a touch slower on foot (3 -> 2.7: it is stone, and the charge closes the gap
  // now). Still blocks every blow but magic until it copies her roll and turns its back (exposed, x1.25 there). Its own
  // moves (stone, see stoneMove): a shield-first charge down a red lane, and a leap out of sight that comes down in a ring
  mimic: { hp: 104, dmg: 16.5, speed: 2.7, range: 2.4, windup: .6, lunge: 4, radius: .6, recover: 1, color: '#dfe1e2', height: 2.7, hy: 1.4, splash: ['#ffffff', '#dfe1e2', '#ffcf5a'], make: makeStoneGuardA, animate: animateStoneGuard, mimic: true, aggro: 16,
    stone: { charge: { min: 4.5, max: 12, cd: 7, wind: .85, speed: 13, over: 4 }, leap: { min: 0, max: 14, cd: 11, crouch: .5, rise: .38, fill: 1.4, fall: .2, h: 13, r: 2.5 }, gap: 3 } },
  wolf: { hp: 30, dmg: 8, speed: 5.6, range: 1.7, windup: .38, lunge: 9, radius: .55, recover: .8, color: '#6a6a72', height: 1.3, splash: ['#ffffff', '#c8323c', '#d8d8e0'], aggro: 15, leap: { min: 3.5, max: 8, cd: 4.5, h: 1.4, r: 1.6 }, combo: .25 },
  boar: { hp: 46, dmg: 11, speed: 4.3, range: 1.8, windup: .55, lunge: 13, radius: .65, recover: 1.1, color: '#5a3c2a', height: 1.2, splash: ['#ffffff', '#c8323c', '#8a5a3a'], aggro: 11, charge: true, leap: { min: 4, max: 11, cd: 5, h: .25, r: 1.8, dur: .6 } },
  harpy: { hp: 26, dmg: 9, speed: 5, range: 1.8, windup: .45, lunge: 8, radius: .5, recover: .9, color: '#7a5ab0', height: 1.8, splash: ['#ffffff', '#b48cff', '#e8c860'], flying: true, aggro: 17, ranged: { kind: 'feather', count: 3, spread: .22, min: 4, max: 12, cd: 3, windup: .6, mul: .55, kite: true } },
  skeleton: { hp: 40, dmg: 11, speed: 3.3, range: 2, windup: .5, lunge: 5, radius: .45, recover: .9, color: '#e8e0c8', height: 1.9, splash: ['#ffffff', '#e8e0c8', '#9a9080'], aggro: 13, ranged: { kind: 'bone', min: 4, max: 13, cd: 3.4, windup: .75, mul: .8 }, combo: .3 },
  satyr: { hp: 36, dmg: 10, speed: 4.6, range: 1.9, windup: .42, lunge: 7, radius: .5, recover: .8, color: '#8a5a3a', height: 1.9, splash: ['#ffffff', '#c8323c', '#c8a060'], aggro: 13, ranged: { kind: 'rock', min: 5, max: 13, cd: 3.6, windup: .7, mul: .75 }, combo: .3 },
  cyclops: { hp: 150, dmg: 20, speed: 2.6, range: 3.3, windup: .9, lunge: 5, radius: 1.3, recover: 1.4, color: '#b08a6a', height: 4.6, splash: ['#ffffff', '#c8323c', '#d8b090'], expMul: 4, heavy: true, aggro: 16, noStagger: true, ranged: { kind: 'boulder', min: 6, max: 19, cd: 5.5, windup: 1.1, mul: 1 } },
  crab: { hp: 34, dmg: 9, speed: 3.2, range: 1.6, windup: .45, lunge: 6, radius: .6, recover: .8, color: '#c84a2a', height: .9, splash: ['#ffffff', '#ff8a5a', '#ffd0a0'], aggro: 9, swims: true },
  serpent: { hp: 56, dmg: 12, speed: 3.6, range: 2.6, windup: .6, lunge: 8, radius: .8, recover: 1, color: '#2fae7a', height: 2.4, splash: ['#ffffff', '#5ae0a0', '#e8d060'], expMul: 1.6, aggro: 14, swims: true, ranged: { kind: 'venom', min: 4, max: 12, cd: 3.2, windup: .65, mul: .7 } },
  scorpion: { hp: 42, dmg: 12, speed: 3.8, range: 2, windup: .5, lunge: 7, radius: .7, recover: .9, color: '#3a2a22', height: 1, splash: ['#ffffff', '#ff8a2a', '#a0c040'], aggro: 12, ranged: { kind: 'sting', min: 4, max: 11, cd: 3, windup: .6, mul: .7 } },
  stoneSoldier: { hp: 64, dmg: 14, speed: 2.9, range: 2.1, windup: .6, lunge: 5, radius: .5, recover: 1, color: '#9a968c', height: 2, splash: ['#ffffff', '#c8c4b8', '#8a8478'], expMul: 1.4, aggro: 13, noStagger: true, ranged: { kind: 'spear', min: 5, max: 14, cd: 4, windup: .85, mul: .9 }, combo: .35 },
  centaur: { hp: 80, dmg: 15, speed: 5.4, range: 2.4, windup: .5, lunge: 10, radius: .9, recover: 1, color: '#8a5a3a', height: 2.6, splash: ['#ffffff', '#c8323c', '#c8a060'], expMul: 1.8, aggro: 18, ranged: { kind: 'arrow', min: 6, max: 18, cd: 2.4, windup: .8, mul: .85, kite: true } },
  lostsoul: { hp: 30, dmg: 9, speed: 3.4, range: 1.9, windup: .5, lunge: 6, radius: .45, recover: .9, color: '#9fe8ff', height: 1.9, splash: ['#ffffff', '#9fe8ff', '#cfe6ff'], flying: true, aggro: 14, ranged: { kind: 'wisp', min: 3, max: 12, cd: 4.5, windup: .8, mul: .7 } },
};
export function registerMonsters(MONSTERS = {}) {
  for (const [id, M] of Object.entries(MONSTERS)) {
    const base = ETYPES[id] || { hp: 40, dmg: 10, speed: 3.6, range: 1.9, windup: .5, lunge: 6, radius: .5, recover: .9, color: '#555', height: 1.8, splash: ['#ffffff', '#c8323c'], aggro: 13 };
    ETYPES[id] = Object.assign({}, base, M.stats || {}, {
      make: M.make, animate: M.animate, height: M.height || base.height, radius: M.radius || base.radius, flying: M.flying ?? base.flying, quad: M.quad,
      hy: M.hy, color: M.color || base.color, splash: M.splash || base.splash, elite: M.elite, name: M.name || base.name,
    });
  }
}

// a little parchment HP plate above each monster: frame, red fill, level
// (Roy 3.11: "enlarge the HP bar by 50% so it looks nice": 1.6 x .4 m -> 2.4 x .6 m, and drawn at 72 x 18 texels instead of
// 48 x 12 scaled up, so its pixels stay the size of the scene's own; the same frame, a fuller bar with a two-texel highlight)
// (Roy 3.11, later: the +50% was meant for the bar over a PARTY member, not the monsters': the monsters' plate is back to its
// first size, 1.6 x .4 m, keeping the 72 x 18 texel drawing)
export const PLATE = { w: 72, h: 18, sx: 1.6, sy: .4, lift: .35 };
function plate(lvl, elite) {
  const W = PLATE.w, H = PLATE.h, c = document.createElement('canvas'); c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  sp.scale.set(PLATE.sx, PLATE.sy, 1); sp.renderOrder = 20;
  const draw = (k) => {
    const x = c.getContext('2d'), f = Math.round(51 * Math.max(0, Math.min(1, k))); x.clearRect(0, 0, W, H);
    x.fillStyle = elite ? '#e8b840' : '#2a1d14'; x.fillRect(0, 2, 72, 15); // frame (rows 2..16)
    x.fillStyle = '#1a120c'; x.fillRect(18, 3, 53, 13); // the bar's well
    x.fillStyle = '#5a1414'; x.fillRect(19, 4, 51, 11); // what is lost
    x.fillStyle = '#bd2b2b'; x.fillRect(19, 4, f, 11); // what is left
    x.fillStyle = '#e65a4a'; x.fillRect(19, 4, f, 2); // its lit top
    x.fillStyle = '#8e1c1c'; x.fillRect(19, 13, f, 2); // its shaded foot
    x.fillStyle = '#e7ddc4'; x.fillRect(1, 3, 16, 13); // the level box (cols 1..16)
    x.fillStyle = '#2a1d14'; x.font = 'bold 11px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(lvl), 9, 10); // (under the sharp page-text level, levelPass; shows only when that is off)
    tex.needsUpdate = true;
  };
  draw(1);
  return { sp, draw };
}

// ---------------- name tags ----------------
// round 23 (Roy: "above the monsters their name, small, in a gentle way"): a small name over each monster near V, in
// the game's language. Drawn as page text, not in the 3D pixel buffer: at ~20 game px a metre a name in the world would
// be 6 px tall and Hebrew would not read. Only monsters (g.enemies; never V, an ally or a townsman); it fades out from
// 9 to 20 m; at most 5 at once, nearest first (an elite counts as 4 m nearer), and a name never sits on another one or repeats a packmate's close by,
// so a crowd shows a few names, not a wall of them. A boss whose bar (with its name) is up at the top shows none here;
// a lurker keeps its disguise, a mimic its statue face. The pass runs in the scene's onBeforeRender, after the camera
// has moved for the frame, so the tags never trail the monsters.
let BEST = null; import('./bestiary.js').then((B) => { BEST = B.BESTIARY; }).catch(() => {});
const TAGS = { el: null, pool: [], scene: null }, tagV = new THREE.Vector3(), TAG_NEAR = 9, TAG_FAR = 20, TAG_MAX = 5;
// Roy 3.11: the name's size from the screen's height and its rim: a hard one-pixel outline all round, a second ring on the
// diagonals' outside and a drop below, so it holds on grass, sand and snow alike.
// Roy 09.11 (names60: "people's names need to be bigger and more prominent; for proportions see MU Online"): MU draws a
// name at about 2.8% of the screen's height (12-13 px bold on 480-600 lines) on a dark see-through name box. Here the same
// share: round(H / 36) px clamped 18..30 (20 at 720 lines, 25 at 900, 30 at 1080; was 15 / 16 / 17), on the same box.
// The players' names (online/overhead.js) one step larger: round(H / 32) clamped 20..32 (23 at 720, 32 at 1080; was 18-20).
// A camera that stays at one distance (camhades.js) keeps every character the same size on screen, so a size from the
// screen's height keeps the name's proportion to the body at any resolution; the clamps guard tiny and huge windows.
export const tagFont = (H) => Math.max(18, Math.min(30, Math.round(H / 36)));
export const playerFont = (H) => Math.max(20, Math.min(32, Math.round(H / 32)));
const TAG_INK = ['1px 0', '-1px 0', '0 1px', '0 -1px', '1px 1px', '-1px 1px', '1px -1px', '-1px -1px'].map((o) => o + ' 0 #140d08').join(',') + ',0 2px 0 #140d08,1px 2px 0 #140d08,-1px 2px 0 #140d08,0 3px 2px rgba(8,5,3,.55)';
// the colours (names60): a monster's name a pale blood-red (players are near-white, a party member green, a guild gold:
// style.css .rt-name), an elite's and a group leader's gold, as before
export const TAG_COLOR = { mob: '#ffb4a4', elite: '#ffd66e' };
const tagName = (e) => { if (e.title) return t(e.title); const n = BEST?.[e.type]?.name || e.T.name || e.B?.name; return n ? t(n) : ''; }; // round 33: a leader's title
function hookTags(g) {
  if (TAGS.scene === g.scene || !g.scene || typeof document === 'undefined') return;
  TAGS.scene = g.scene; for (const s of [...TAGS.pool, ...LVC.pool]) s.style.display = 'none'; // a new game's scene: the old one's tags go
  const prev = g.scene.onBeforeRender;
  g.scene.onBeforeRender = function (r, s, cam, rt) { prev?.call(this, r, s, cam, rt); try { tagPass(g, cam); } catch (err) { /* a tag must never stop a frame */ } };
}
function tagPass(g, cam) {
  if (!TAGS.el) {
    const host = document.getElementById('ui'); if (!host) return;
    TAGS.el = document.createElement('div'); TAGS.el.id = 'nametags'; TAGS.el.setAttribute('aria-hidden', 'true');
    TAGS.el.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:9';
    host.insertBefore(TAGS.el, host.firstChild); // under the HUD, the dialogue and the menus
  }
  const p = g.player, ui = g.ui || {}, used = [], fs = tagFont(innerHeight);
  const on = g.state === 'play' && p && !p.dead && !g.cutscene && !g.paused && !ui.mapOpen && !ui.invOpen && !ui.questOpen && !(ui.speaker && ui.speaker !== 'none');
  if (on) {
    const cand = [];
    for (const e of g.enemies) {
      if (e.dead || e.hidden || e.noTag || e.state === 'lurk' || e.state === 'spawn' || !e.rig?.root?.visible || (e.T.mimic && e.state === 'idle')) continue;
      if (e.ui && !e.ui.hidden && !e.ui.classList?.contains('gone')) continue; // its name is on the boss bar
      if (e.hp >= e.maxHp && (e.state === 'idle' || e.state === 'return')) continue; // an untouched monster at rest wears no name
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < TAG_FAR) cand.push([d - (e.elite ? 4 : 0), e, d]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const W = innerWidth, H = innerHeight, cw = fs * .56;
    for (const [, e, d] of cand) {
      if (used.length >= TAG_MAX) break;
      const name = tagName(e); if (!name) continue;
      // just over the hp plate (or where it would be): the plate's own height formula (updateBar), plus its half-height
      const top = e.pos.y + (e.hop || 0) + ((e.T.height || 2) + (e.rig.lift || 0)) * (e.elite ? 1.25 : 1) * (e.boss ? 1.2 : 1) + (e.bar?.visible ? PLATE.lift + PLATE.sy / 2 + .07 : .5); // (Roy 3.11: over the larger plate)
      tagV.set(e.pos.x, top, e.pos.z).project(cam); if (tagV.z > 1 || tagV.z < -1) continue;
      const x = (tagV.x * .5 + .5) * W, y = (-tagV.y * .5 + .5) * H; if (x < -60 || x > W + 60 || y < 0 || y > H + 20) continue;
      const w = name.length * cw + 22, box = [x - w / 2, y - fs * 1.1 - 6, x + w / 2, y]; // (the name box: the text, 8 px each side, 5 above and below)
      if (used.some((u) => box[0] < u.b[2] && box[2] > u.b[0] && box[1] < u.b[3] + 2 && box[3] + 2 > u.b[1])) continue; // on top of a nearer one
      if (used.some((u) => u.name === name && Math.hypot(u.x - x, u.y - y) < 150)) continue; // a pack wears its name once
      // (names60) on a nearer player's name box (online/overhead.js g.nameBoxes): shown, dimmed
      const pb = g.nameBoxes, dim = !!pb?.length && pb.some((u) => u[4] < d && box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]);
      used.push({ e, d, x, y, name, b: box, dim });
    }
  }
  levelPass(g, cam);
  markPass(g, cam, on && !HIDE.on, PLATE.lift + PLATE.sy / 2); // (Roy 3.11: the arrow over a monster a quest asks for, mobmarks.js)
  for (let i = 0; i < Math.max(used.length, TAGS.pool.length); i++) {
    let s = TAGS.pool[i];
    if (!s) { if (i >= used.length) break; s = document.createElement('span'); s.dir = 'auto'; s.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;will-change:transform,opacity;padding:2px 8px 3px;border-radius:3px;background:rgba(14,9,6,.6);box-shadow:0 0 0 1px rgba(14,9,6,.35);-webkit-text-stroke:2px #140d08;paint-order:stroke fill;text-shadow:' + TAG_INK; TAGS.el.appendChild(s); TAGS.pool.push(s); } // (names60: MU's name box, a stroke under the rim)
    const u = used[i];
    if (!u) { if (s.style.display !== 'none') s.style.display = 'none'; continue; }
    const he = /[֐-׿]/.test(u.name), key = u.name + (u.e.elite || u.e.leader ? '*' : '') + he + ':' + fs;
    if (s._k !== key) {
      s._k = key; s.textContent = u.name;
      // round 33 (Roy: the names over the monsters are hard to read): Rubik, hinted, a size up, in both languages (Pixelify
      // blurs at 12 px), with a full one-pixel outline. An elite's and a group's leader's name (with its title) in gold.
      // Roy 3.11 ("make the name read a bit better"): bold, 15 px (17 on a 1080-line screen), a full dark rim with a
      // drop under it (TAG_INK), the parchment a shade brighter, and no longer see-through up close
      s.style.font = `800 ${fs}px/1.1 Rubik, sans-serif`;
      s.style.color = u.e.elite || u.e.leader ? TAG_COLOR.elite : TAG_COLOR.mob; s.style.letterSpacing = he ? '0' : '.03em';
    }
    if (s.style.display === 'none') s.style.display = '';
    // (only what changed is written: names60)
    const op = (Math.min(1, Math.max(0, (TAG_FAR - u.d) / (TAG_FAR - TAG_NEAR))) * (u.dim ? .3 : 1)).toFixed(2), tr = `translate(${Math.round(u.x)}px, ${Math.round(u.y)}px) translate(-50%, -100%)`;
    if (s._op !== op) { s._op = op; s.style.opacity = op; }
    s._d = u.d; // (tests: how far it is)
    if (s._tr !== tr) { s._tr = tr; s.style.transform = tr; }
  }
}

// round 33 (Roy: "the monsters' level labels are hard to read"): the plate itself (frame and red bar) stays a sprite in the
// scene's pixel grid, but its level number was 7 px of canvas inside a 48 px texture, scaled into a low-resolution frame:
// a smudge. The number is now page text (sharp at any device pixel ratio) laid on the plate's level box every frame,
// sized from the plate's width on screen, for every plate that shows (the plate's own visibility, not the name rules)
const LVC = { pool: [] }, lvA = new THREE.Vector3(), lvB = new THREE.Vector3(), lvR = new THREE.Vector3();
function levelPass(g, cam) {
  const on = g.state === 'play' && !g.cutscene, W = innerWidth, H = innerHeight;
  lvR.setFromMatrixColumn(cam.matrixWorld, 0); // the camera's right: the plate (a sprite) faces the camera
  let n = 0;
  if (on) for (const e of g.enemies) {
    const b = e.bar; if (!b?.visible || e.dead) continue;
    lvA.copy(b.position).project(cam); if (lvA.z > 1 || lvA.z < -1) continue;
    lvB.copy(b.position).addScaledVector(lvR, b.scale.x / 2).project(cam);
    const cx = (lvA.x * .5 + .5) * W, cy = (-lvA.y * .5 + .5) * H, half = Math.abs(lvB.x - lvA.x) * .5 * W;
    if (half < 6 || cx < -40 || cx > W + 40 || cy < -20 || cy > H + 20) continue;
    let s = LVC.pool[n];
    if (!s) {
      s = document.createElement('span'); s.dir = 'ltr';
      s.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;will-change:transform;font-family:Rubik,sans-serif;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;color:#241812;background:#efe5cc;border-radius:2px;padding:1px 3px 0;box-shadow:0 1px 0 rgba(10,6,4,.45)';
      TAGS.el.appendChild(s); LVC.pool.push(s);
    }
    n++;
    const fs = Math.round(Math.max(10, Math.min(21, Math.round(half * .3))) * COMBAT_TEXT_K), gold = e.elite || e.leader, key = e.level + (gold ? '*' : '') + ':' + fs; // (round 33: a group's leader wears the elite's gold too)
    if (s._k !== key) { s._k = key; s.textContent = String(e.level); s.style.fontSize = fs + 'px'; s.style.border = gold ? '2px solid #e8b840' : '1px solid #2a1d14'; }
    if (s.style.display === 'none') s.style.display = '';
    // the level box: 1..16 of the plate's 72 columns, rows 3..15 of 18 (plate())
    s.style.transform = `translate(${(cx - half * .75).toFixed(1)}px, ${(cy + half * .02).toFixed(1)}px) translate(-50%, -50%)`;
  }
  for (let i = n; i < LVC.pool.length; i++) if (LVC.pool[i].style.display !== 'none') LVC.pool[i].style.display = 'none';
}

const MOB_LOD = { near: 26, far: 50 }; // (animlod.js: a monster in view is animated every frame within 26 m, every 2nd to 50 m, every 3rd beyond; out of view and past 26 m not at all)
export class Enemy extends Actor {
  constructor(g, type, x, z, opts = {}) {
    const T = ETYPES[type] || ETYPES.hound;
    const sizeK = new.target === Enemy ? boostType(T) : 1; // Roy 09.11 (lvl51): monsters 10% bigger (monstersize.js); a plain Enemy only, the managers' own classes build themselves
    if (opts.leader && (T.mimic || T.boss || T.bossScale)) opts = Object.assign({}, opts, { leader: false }); // (round 33: the Stone Knights and the bosses never lead a group)
    super(g, T.make(opts.leader ? { leader: true } : undefined), x, z);
    if (opts.leader) g.mdb?.leaderModel(this.rig, type, T); // round 33: a group's leader (monsterdb.js)
    this.type = type; this.T = T; this.radius = T.radius; this.flying = !!T.flying; this.wade = T.swims ? 99 : .7; this.climb = T.flying ? 99 : 1.2;
    this.level = Math.max(1, Math.min(MAX_LEVEL, Math.round(opts.level || 1))); this.elite = !!opts.elite; this.story = !!opts.story;
    this.noTown = !this.story; // wild things never walk into a town (World.walkable), nor chase her into one (townShut)
    // round 28: one model for hit points, blows and experience (pacing.js): the hide grows as weapon x power, the blow as the
    // hero's own health, so a level-matched fight lasts as long at every level; the wild-monster toughening (blows x1.2, hide x1.1,
    // elites x.72 / x.75) is part of it, bosses (named ones: T.boss / T.bossScale, or opts.boss) skip it. Under-levelled hurts: see dmg below
    const bossy = !!(opts.boss || T.boss || T.bossScale);
    // round 33 (spec 8): the night is no longer baked in here: it is a layer on top (monsterdb.js nightTick, from finish), on and off with the clock
    const S = scaleMonster(T, this.level, false, this.elite, opts.story || opts.boss ? 0 : g.hero?.kills || 0, bossy);
    this.hp = this.maxHp = HP_MUL === 1 ? S.hp : Math.round(S.hp * HP_MUL); this._dmg = S.dmg; this.exp = S.exp; // (BETA ONLINE, Roy 27.10: x1.5; the campaign x1)
    if (g.campHp) this.hp = this.maxHp = Math.max(1, Math.round(this.maxHp * g.campHp(type, this.level, bossy))); // Roy 04.12 (campttk.js; campaign only, null online): a monster of her level in 5-7 blows, a chapter boss 5-10 / 20 minutes
    if (g.campDmg) this._dmg *= g.campDmg(type, bossy); // Roy 10.12 (campttk.js WEAKEN; campaign only): every monster's blows 25% weaker
    if (bossy && g.camp) this.hp = this.maxHp = Math.max(1, Math.round(this.maxHp * g.camp.hpK)); // Roy 03.12 (campaign difficulty): a boss's max HP from its base value, once, at spawn (never on a phase or a reload)
    this.home = new THREE.Vector3(x, 0, z); this.aggro = ((T.aggro || 13) + (opts.aggroBonus || 0)) * (opts.cave ? CAVE.aggroK : 1); this.cave = !!opts.cave; // (Roy 09.11 lvl51: a cave's monsters see a little wider, aggression.js)
    this.state = opts.spawnFx === false ? (this.story ? 'chase' : 'idle') : 'spawn'; this.t = .6 + Math.random() * .4; this.cd = 0; this.exposed = 0;
    this.strafe = Math.random() < .5 ? 1 : -1; this.wanderT = Math.random() * 3; this.wanderTo = null;
    this.slow = 0; this.slowT = 0; this.dots = []; this.stunT = 0; this.petT = 0;
    const pl = plate(this.level, this.elite || !!opts.leader); this.bar = pl.sp; this.drawBar = pl.draw; this.bar.visible = false; g.scene.add(this.bar);
    hookTags(g); // the small name over its head (round 23)
    this.baseScale = (this.rig.s?.scale || 1) * (this.elite ? 1.25 : 1) * sizeK;
    if (this.state === 'spawn') this.rig.root.scale.setScalar(.01); else this.rig.root.scale.setScalar(this.baseScale);
    // Perf (Roy 03.11): a monster neither the camera nor the sun's shadow box can see is left out of the frame (rigbatch.js, viewcull.js) and not animated (finish); bosses and the big ones always are
    this.cullR = this.boss || this.giant ? 0 : Math.max(4, (T.height || 2) * this.baseScale * 1.3 + 2); if (this.cullR) this.rig.root.userData.rbCull = this.cullR;
    this.mats = []; this.faceBits = []; this.rig.root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.fx) this.mats.push([o, o.material]); else if (o.isMesh && o.userData.hd) this.faceBits.push([o, o.material]); }); // faceBits: the painted eyes, brows and mouth
    this.flashT = 0; this.flinch = 0;
    this.flank = (Math.random() < .5 ? -1 : 1) * (.35 + Math.random() * .5); // packs come at her from the sides
    this.rcd = T.ranged ? 1 + Math.random() * T.ranged.cd : 0; this.lcd = T.leap ? (T.leap.cd0 != null ? T.leap.cd0 + Math.random() * .6 : T.charge ? .4 + Math.random() * 1.2 : 1 + Math.random() * T.leap.cd) : 0; // cd0: a kind that opens with its pounce this.lane = null; this.tele = null;
    if (this.flying) { this.hover = T.hover ?? 1.6; this.pos.y += this.hover; }
    // round 22: the new kinds' own moves (see feat below), healers, ambushers that wait still until she is close
    if (T.stone) { this.sgC = 2 + Math.random() * 4; this.sgL = 4.5 + Math.random() * 6; } // staggered: three of them never open with the same move together
    this.feat = null; this.featCd = T.feat ? (T.feat.cd0 != null ? T.feat.cd0 + Math.random() * .5 : 1.2 + Math.random() * 2.4) : 0; this.healCd = 2 + Math.random() * 2; this.hidden = false;
    if (T.ambush && !this.story && this.state !== 'spawn') this.state = 'lurk';
    if (this.state === 'spawn') g.fx.spawn(tmp.set(x, this.pos.y + .5, z), 10, { color: '#2a2440', speed: 2, life: .7, gravity: -1 });
    this.facing = Math.random() * Math.PI * 2;
    this.night = null;
    g.mdb?.initEnemy(this, opts); // round 33: its species' AI, moves, leader strength, night layer (monsterdb.js)
    { const S = sightOf(this, opts); this.sightK = S.k; this.touchR = S.touch; } // BETA ONLINE (online/mobs.js): sight x k, body contact; off: k 1, touch 0
  }
  // its blow: the authored one at its level, harder for every level it has over the hero (+6% each, pacing.js UNDER)
  get dmg() { const H = this.g.hero, k = (this.nightK || 1) * (this.buffUntil > this.g.time ? this.buffK || 1 : 1); return (H ? this._dmg * underLevelMul(this.level, H.level) : this._dmg) * k; } // round 33: x1.3 at night (once), a howl's lift
  set dmg(v) { this._dmg = v; }
  target() {
    const g = this.g; if (!g.player || g.player.dead) return null;
    // inside the dark fog she is lost to anyone not already at arm's length
    const hid = g.playerHidden;
    if (hid && hid.until > g.time && Math.hypot(g.player.pos.x - hid.x, g.player.pos.z - hid.z) < hid.r && this.pos.distanceTo(g.player.pos) > 2.6) return null;
    // round 31 (Roy): under Hades' Veil they can't see her at all: only her allies (the risen) are still something to fight
    if (g.playerVeiled) { let b = null, d0 = 400; for (const c of g.allies) { const d = this.pos.distanceToSquared(c.pos); if (d < d0) { b = c; d0 = d; } } return b; }
    let best = g.player, bd = this.pos.distanceToSquared(g.player.pos);
    for (const c of g.allies) { const d = this.pos.distanceToSquared(c.pos); if (d < bd * .6) { best = c; bd = d; } }
    return best;
  }
  groundY() { const w = this.g.world; return w.ground(this.pos.x, this.pos.z) + (this.flying ? this.hover + Math.sin(this.g.time * 3 + this.home.x) * .25 : 0); }
  // round 22 (Roy): "monsters can't pass through walls or get inside walls by accident". The overworld's colliders push a
  // body out by its whole radius, but a realm's walls (caves, the Underworld, the isle) are a point test in World.walkable:
  // a big body's centre stood at the wall with half of it inside, and a flyer skipped the test altogether. rimBlocked
  // counts how much of the body (eight points round its rim, and the centre worth more than all of them, so a step can
  // never trade rim points for a centre in the rock) is in a realm wall; a step may never add to it.
  rimBlocked(x, z) {
    const R = this.g.world.realm; if (!R?.blocked) return 0;
    let n = R.blocked(x, z) ? 20 : 0; const r = Math.min(this.radius * .9, 1.8);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (R.blocked(x + Math.sin(a) * r, z + Math.cos(a) * r)) n++; }
    return n;
  }
  moveBy(dx, dz) {
    if (this._waRev > this.g.time && !this._waPush) { dx = -dx; dz = -dz; } // (Roy 25.11 online, Reversal Shot: it walks the opposite way to the one it means to)
    const w = this.g.world, ox = this.pos.x, oz = this.pos.z, oy = this.pos.y;
    if (this.T.aquatic && w.depthAt(ox + dx, oz + dz) < .15 && w.depthAt(ox + dx, oz + dz) <= w.depthAt(ox, oz)) return false; // round 33: a sea thing stays in the sea
    let r = super.moveBy(dx, dz);
    if (r && w.realm?.blocked) {
      const was = this.rimBlocked(ox, oz);
      if (this.rimBlocked(this.pos.x, this.pos.z) > was) { // (one already caught in a wall may only work its way out)
        // into a wall: slide along it on one axis if that keeps clear, else stay put
        this.pos.set(ox, oy, oz); r = false;
        for (const [ax, az] of [[dx, 0], [0, dz]]) {
          if (Math.abs(ax) + Math.abs(az) < 1e-5 || this.rimBlocked(ox + ax, oz + az) > was) continue;
          if (super.moveBy(ax, az) && this.rimBlocked(this.pos.x, this.pos.z) <= was) { r = true; break; }
          this.pos.set(ox, oy, oz);
        }
        if (!r) { // (a realm's rocks and pillars push a body out sideways: never into the wall behind it)
          w.resolve(this.pos, this.radius); if (this.rimBlocked(this.pos.x, this.pos.z) > was) this.pos.set(ox, oy, oz);
          if (!this.flying) this.pos.y = w.ground(this.pos.x, this.pos.z);
        }
      }
    }
    if (this.flying) this.pos.y = this.groundY(); return r;
  }
  // anything that moved it from outside its own steps since its last frame (bodies pushing apart in main.js, a skill's
  // shove, RISE's spirits crowding Kampe, a scene) gets the same tests a step gets; one that put it into a wall or a
  // cliff is undone (Roy: RISE pushed Kampe into the wall)
  keepOut() {
    const p = this.pos, s = this._safe, w = this.g.world;
    if (!s || s.realm !== w.realm || Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 30) return;
    if (Math.abs(p.x - s.x) + Math.abs(p.z - s.z) < 1e-6) return;
    const bad = (!this.flying && !w.walkable(this, s.x, s.z, p.x, p.z)) || this.rimBlocked(p.x, p.z) > this.rimBlocked(s.x, s.z);
    if (bad) { p.x = s.x; p.z = s.z; }
    w.resolve(p, this.radius);
    if (this.rimBlocked(p.x, p.z) > this.rimBlocked(s.x, s.z)) { p.x = s.x; p.z = s.z; }
    if (!this.flying) p.y = w.ground(p.x, p.z);
  }
  markSafe() { const s = this._safe ||= { x: 0, z: 0, realm: null }; s.x = this.pos.x; s.z = this.pos.z; s.realm = this.g.world.realm; }

  // ---------------- round 22: the new kinds' own moves (T.feat), all read on the ground before they land ----------------
  // kind: 'slam' (a ring round itself), 'spin' (a quick small ring: a whirl of blades), 'boom' (it swells and bursts, and
  // is gone), 'breath' / 'gaze' (a cone: fire, frost or venom / a stare that drags her feet), 'dive' (a flyer climbs and
  // drops down a lane), 'burrow' (it goes under, comes up beneath her in a ring), 'blink' (a puff, and it is behind her),
  // 'summon' (it calls its young). F: {kind, min, max, cd, wind, r, len, half, mul, snare, burn, type, n, max}
  featStart(d, tp) {
    const F = this.T.feat, g = this.g, k = F.kind;
    if (d < (F.min ?? 0) || d > (F.max ?? 99)) return false;
    if (k === 'summon' && (this.brood ||= []).filter((e) => !e.dead).length >= (F.cap ?? 4)) { this.featCd = 3; return false; }
    if (k === 'burrow' && (this.g.world.depthAt(this.pos.x, this.pos.z) > .2)) return false;
    const a = angTo(this.pos, tp), S = this.feat = { kind: k, t: 0, ph: 'wind', wind: F.wind ?? 1, a, hit: false, h0: this.hover };
    if (k === 'slam' || k === 'spin' || k === 'boom') S.tele = g.proj.circle(this.pos.x, this.pos.z, F.r);
    else if (k === 'breath' || k === 'gaze') S.tele = g.proj.cone(this.pos.x, this.pos.z, a, F.len, F.half);
    else if (k === 'dive') { S.len = Math.min(d + 3, F.len || 14); S.tele = g.proj.lane(this.pos.x, this.pos.z, a, S.len, 1.7, { end: 'cap' }); }
    else if (k === 'burrow') { S.wind = .55; S.ph = 'down'; }
    else if (k === 'blink') { S.wind = .32; S.ph = 'out'; }
    this.state = 'feat';
    sfx(F.snd || ({ slam: 'boss_roar', spin: 'heavy_swing', boom: 'charge_start', breath: 'boss_hiss', gaze: 'magic', dive: 'caw', burrow: 'rumble', blink: 'magic', summon: 'boss_roar' })[k], 'swing', { vol: .6 });
    return true;
  }
  endFeat() {
    const S = this.feat; if (!S) return;
    this.feat = null; S.tele?.kill();
    if (this.hidden) { this.hidden = false; this.rig.root.visible = true; }
    this.rig.root.scale.setScalar(this.baseScale);
    if (S.kind === 'dive') this.hover = S.h0 ?? this.hover;
    const F = this.T.feat; this.featCd = (F?.cd ?? 6) * (.8 + Math.random() * .45); this.cd = Math.max(this.cd, .45);
    if (this.state === 'feat') this.state = 'chase';
  }
  featStep(dt, tgt, tp, d) {
    const S = this.feat, F = this.T.feat, g = this.g, p = g.player, anim = this.anim, T = this.T;
    if (!S) { this.state = 'chase'; return; }
    if (g.cutscene || !p || p.dead) { this.endFeat(); return; }
    S.t += dt; anim.feat = S.kind; anim.featPh = S.ph; anim.featK = Math.min(1, S.t / Math.max(.01, S.wind));
    const inR = (x, z, r) => Math.hypot(p.pos.x - x, p.pos.z - z) < r + p.radius * .5;
    const hurt = (mul, o = {}) => { const r = p.damage(this.dmg * mul, o.from || this.pos.clone(), { heavy: !!o.heavy, cat: this.boss ? 'boss' : undefined }); if (r === true) this.onHitV(p, o); return r; };
    const ringFx = (r, color) => { const y = g.world.ground(this.pos.x, this.pos.z); g.skillFx?.ring?.({ x: this.pos.x, y, z: this.pos.z }, { r0: .4, r1: r + .2, color, life: .45 }); };
    switch (S.kind) {
      case 'slam': case 'spin': case 'boom': {
        if (S.ph === 'wind') {
          S.tele.set(S.t / S.wind); anim.windup = Math.max(0, S.wind - S.t);
          if (S.kind === 'boom' && Math.random() < dt * 14) g.fx.spawn(tmp.set(this.pos.x, this.pos.y + (T.hy ?? 1), this.pos.z), 1, { colors: F.colors || ['#ffd04a', '#ff6a1a'], speed: 1.5, life: .35, gravity: -1, size: .12 });
          if (S.kind === 'boom') this.rig.root.scale.setScalar(this.baseScale * (1 + S.t / S.wind * .35 + Math.sin(S.t * 30) * .04));
          if (S.t >= S.wind) {
            S.tele.kill(); S.tele = null; S.ph = 'go'; S.t = 0;
            if (inR(this.pos.x, this.pos.z, F.r)) hurt(F.mul ?? 1.3, { heavy: S.kind !== 'spin' });
            ringFx(F.r, F.color || (S.kind === 'boom' ? '#ffb04a' : '#e8d8b0'));
            g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .3, this.pos.z), S.kind === 'boom' ? 30 : 16, { colors: F.colors || ['#8a7b62', '#b0a080', '#5a4a3a'], speed: S.kind === 'boom' ? 7 : 5, life: .6, gravity: 8, spread: F.r * .4 });
            if (S.kind !== 'spin') { g.shake(.25); sfx(S.kind === 'boom' ? 'fire_boom' : 'quake_slam', 'rumble', { vol: .7 }); } else sfx('heavy_swing', 'swing3');
            if (F.burn) burnPatch(g, this.pos.x, this.pos.z, F.r * .7, this.dmg * F.burn, F.patch, undefined, this.boss ? 'boss' : undefined);
            if (S.kind === 'boom') { this.boomed = true; this.feat = null; this.die(); return; }
          }
        } else { anim.attackT = Math.min(1, .45 + S.t / .5 * .55); if (S.t >= (F.rec ?? .55)) this.endFeat(); }
        break;
      }
      case 'breath': case 'gaze': {
        if (S.ph === 'wind') {
          if (S.t < S.wind * .5) { S.a = lerpAng(S.a, angTo(this.pos, p.pos), 1 - Math.pow(.02, dt)); S.tele.move(this.pos.x, this.pos.z, S.a); }
          this.facing = lerpAng(this.facing, S.a, 1 - Math.pow(.001, dt)); S.tele.set(S.t / S.wind); anim.windup = Math.max(0, S.wind - S.t);
          if (S.t >= S.wind) {
            S.tele.kill(); S.tele = null; S.ph = 'go'; S.t = 0;
            const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
            if (Math.hypot(dx, dz) < F.len + p.radius * .5 && angDiff(Math.atan2(dx, dz), S.a) < F.half + .08) { hurt(F.mul ?? 1.1, { heavy: S.kind === 'breath' }); if (F.snare) p.slowBy?.(F.snare[0], F.snare[1], F.colors?.[0]); }
            sfx(S.kind === 'gaze' ? 'petrify' : F.kind2 === 'frost' ? 'frost' : 'fire', 'magic', { vol: .7 });
          }
        } else {
          anim.attackT = .5; const head = this.rig.head || this.rig.root, m = head.getWorldPosition(tmp2), fx = Math.sin(S.a), fz = Math.cos(S.a);
          for (let i = 0; i < 3; i++) { const u = Math.random(), sd = (Math.random() - .5) * u * F.len * Math.tan(F.half) * 2, y0 = m.y; g.fx.spawn(tmp.set(m.x + fx * (.5 + u * F.len) + fz * sd, y0 + (g.world.ground(m.x, m.z) + .4 - y0) * u, m.z + fz * (.5 + u * F.len) - fx * sd), 1, { colors: F.colors || ['#ff8a2a', '#ffd04a'], speed: 1.2, life: .45, gravity: -.6, size: .2 }); }
          if (S.t >= .55) this.endFeat();
        }
        break;
      }
      case 'dive': {
        if (S.ph === 'wind') {
          if (S.t < S.wind * .5) S.a = lerpAng(S.a, angTo(this.pos, p.pos), 1 - Math.pow(.03, dt));
          this.facing = lerpAng(this.facing, S.a, 1 - Math.pow(.0005, dt)); S.tele.move(this.pos.x, this.pos.z, S.a); S.tele.set(S.t / S.wind); anim.windup = Math.max(0, S.wind - S.t);
          this.hover = (S.h0 ?? 1.6) + (3.6 - (S.h0 ?? 1.6)) * Math.min(1, S.t / S.wind * 1.4);
          if (S.t >= S.wind) { S.ph = 'go'; S.t = 0; S.run = 0; sfx('dash_zip', 'swing'); }
        } else if (S.ph === 'go') {
          S.tele?.set(1); anim.attackT = .4;
          const st = (F.speed || 16) * (1 - this.slow) * dt, ok = this.moveBy(Math.sin(S.a) * st, Math.cos(S.a) * st); S.run += st; this.facing = S.a;
          this.hover = 3.6 + (.4 - 3.6) * Math.min(1, S.run / Math.max(1, S.len * .6));
          if (!S.hit && inR(this.pos.x, this.pos.z, this.radius + .6)) { S.hit = true; hurt(F.mul ?? 1.2, { heavy: true }); }
          if (S.run >= S.len || !ok) { S.tele?.kill(); S.tele = null; S.ph = 'rec'; S.t = 0; }
        } else { this.hover = .4 + ((S.h0 ?? 1.6) - .4) * Math.min(1, S.t / .7); if (S.t >= .7) this.endFeat(); }
        break;
      }
      case 'burrow': {
        if (S.ph === 'down') { // it digs in: sinks, throwing up earth
          anim.sink = S.t / S.wind; this.hop = -(T.height || 1.5) * anim.sink;
          if (Math.random() < dt * 20) g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .1, this.pos.z), 2, { colors: ['#8a7b62', '#5a4a3a', '#b0a080'], speed: 3, life: .45, gravity: 8 });
          if (S.t >= S.wind) { S.ph = 'under'; S.t = 0; this.hidden = true; this.rig.root.visible = false; this.bar.visible = false; sfx('rumble', null, { vol: .5 }); }
        } else if (S.ph === 'under') { // a ridge of earth runs toward her
          const a = angTo(this.pos, p.pos), sp = (T.speed || 4) * 1.5 * dt; this.moveBy(Math.sin(a) * sp, Math.cos(a) * sp);
          if (Math.random() < dt * 16) g.fx.spawn(tmp.set(this.pos.x, g.world.ground(this.pos.x, this.pos.z) + .05, this.pos.z), 2, { colors: ['#8a7b62', '#6a5a46'], speed: 1.6, life: .5, gravity: 5, size: .16 });
          if (Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1 || S.t > 3.2) { S.ph = 'up'; S.t = 0; S.tele = g.proj.circle(this.pos.x, this.pos.z, F.r || 1.8); S.upWind = F.up ?? .85; }
        } else if (S.ph === 'up') {
          S.tele.set(S.t / S.upWind); anim.windup = Math.max(0, S.upWind - S.t); g.shake(.04);
          if (Math.random() < dt * 25) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * 2, g.world.ground(this.pos.x, this.pos.z) + .05, this.pos.z + (Math.random() - .5) * 2), 1, { colors: ['#8a7b62', '#6a5a46'], speed: 2, life: .4, gravity: 7 });
          if (S.t >= S.upWind) {
            S.tele.kill(); S.tele = null; S.ph = 'rise'; S.t = 0; this.hidden = false; this.rig.root.visible = true; this.facing = angTo(this.pos, p.pos);
            if (inR(this.pos.x, this.pos.z, F.r || 1.8)) hurt(F.mul ?? 1.25, { heavy: true });
            g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .3, this.pos.z), 26, { colors: ['#8a7b62', '#5a4a3a', '#b0a080'], speed: 6, life: .6, gravity: 9, spread: 1 });
            g.shake(.3); sfx('rock_land', 'quake_slam', { vol: .8 }); if (F.burn) burnPatch(g, this.pos.x, this.pos.z, (F.r || 1.8) * .8, this.dmg * F.burn, F.patch, undefined, this.boss ? 'boss' : undefined);
          }
        } else { anim.sink = Math.max(0, 1 - S.t / .3); this.hop = -(T.height || 1.5) * anim.sink; anim.attackT = .5 + S.t; if (S.t >= .55) { this.hop = 0; this.endFeat(); } }
        break;
      }
      case 'blink': {
        if (S.ph === 'out') {
          this.rig.root.scale.setScalar(this.baseScale * Math.max(.05, 1 - S.t / S.wind));
          if (S.t >= S.wind) {
            g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1, this.pos.z), 16, { colors: F.colors || ['#2a2440', '#9fe8ff'], speed: 3, life: .5, gravity: -1, spread: .6 });
            const at = this.blinkSpot(p); if (at) { this.pos.x = at.x; this.pos.z = at.z; this.pos.y = this.flying ? this.groundY() : g.world.ground(at.x, at.z); this.markSafe(); }
            this.facing = angTo(this.pos, p.pos); S.ph = 'in'; S.t = 0;
            g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1, this.pos.z), 16, { colors: F.colors || ['#2a2440', '#9fe8ff'], speed: 3, life: .5, gravity: -1, spread: .6 }); sfx('magic', null, { vol: .5 });
          }
        } else {
          this.rig.root.scale.setScalar(this.baseScale * Math.min(1, .05 + S.t / .22));
          if (S.t >= .22) { this.endFeat(); this.state = 'windup'; this.t = T.windup; } // and the blow comes, with its usual warning
        }
        break;
      }
      case 'summon': {
        anim.windup = S.ph === 'wind' ? Math.max(0, S.wind - S.t) : -1;
        if (S.ph === 'wind' && S.t >= S.wind) {
          S.ph = 'rec'; S.t = 0; g.flash?.(.08, F.colors?.[0] || '#ffffff');
          for (let i = 0; i < (F.n || 2); i++) {
            const a = this.facing + (i - ((F.n || 2) - 1) / 2) * .9, x = this.pos.x + Math.sin(a) * 2.2, z = this.pos.z + Math.cos(a) * 2.2;
            if (g.world.realm?.blocked?.(x, z) || g.world.collide.blocked(x, z, .4)) continue;
            try { const e = g.spawnEnemy(F.type, x, z, { level: Math.max(1, this.level - 1), story: this.story, aggroBonus: 10 }); e.wild = this.wild; e.pack = this.pack; e.ffSpawned = true; if (e.state === 'idle' || e.state === 'lurk') e.state = 'chase'; this.brood.push(e); } catch (err) { console.warn('summon', err); }
          }
        } else if (S.ph === 'rec') { anim.attackT = .5; if (S.t >= .6) this.endFeat(); }
        break;
      }
      default: this.endFeat();
    }
  }
  // a clear spot beside or behind her for a blink (never in a wall, the sea or out of the realm)
  blinkSpot(p) {
    const w = this.g.world;
    for (let k = 0; k < 8; k++) {
      const a = p.facing + Math.PI + (Math.random() - .5) * 2.4, r = 2.1 + Math.random() * .8, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      if (!w.inBounds(x, z) || w.depthAt(x, z) > .3 || w.collide.blocked(x, z, this.radius) || this.rimBlocked(x, z)) continue;
      if (Math.abs(w.ground(x, z) - w.ground(p.pos.x, p.pos.z)) > 1.2) continue;
      return { x, z };
    }
    return null;
  }
  // what a blow that lands on her brings with it: a drink of her life, a snare
  onHitV(v, o = {}) {
    const T = this.T, g = this.g;
    if (T.drain) { const h = Math.round(this.dmg * T.drain); this.hp = Math.min(this.maxHp, this.hp + h); g.floatAt?.(this.pos, '+' + h, 'heal', T.height, FOE_HEAL); g.fx.spawn(tmp.set(v.pos.x, v.pos.y + 1.1, v.pos.z), 8, { colors: ['#c8323c', '#ffb0b0'], speed: 2, life: .5, gravity: -1 }); }
    if (T.snare && v.slowBy) v.slowBy(T.snare[0], T.snare[1], T.snare[2]);
  }
  // a healer (a maenad's thyrsus): the worst-hurt of its own near it (itself too) knits up; a green ring shows it
  healPack() {
    const g = this.g, H = this.T.heal; this.healCd = H.cd ?? 6;
    let best = null, bk = .92;
    for (const e of g.enemies) { if (e.dead || e.hidden || e.boss || Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > (H.r ?? 8)) continue; const k = e.hp / e.maxHp; if (k < bk) { bk = k; best = e; } }
    if (!best) { this.healCd = 1.5; return; }
    const n = Math.round(best.maxHp * (H.k ?? .2)); best.hp = Math.min(best.maxHp, best.hp + n);
    g.floatAt?.(best.pos, '+' + n, 'heal', best.T.height, FOE_HEAL); sfx('skill_heal', 'magic', { vol: .45 });
    g.skillFx?.ring?.(best.pos, { r0: .3, r1: 1.6, color: H.color || '#8fe05a', life: .5 });
    g.fx.spawn(tmp.set(best.pos.x, best.pos.y + 1, best.pos.z), 10, { colors: [H.color || '#8fe05a', '#ffffff'], speed: 1.5, life: .6, gravity: -3 });
  }
  // she is in a town and it is not: it will not come after her (g.townAt, poi.js; story fights are exempt)
  townShut(tp) { const g = this.g; return this.seaShut() || (this.noTown && !g.storyFight && !!g.townAt?.(tp.x, tp.z, 3) && !g.townAt(this.pos.x, this.pos.z, 3)); }
  // v31 (Roy: "flying monsters attacked me while I was on the boat; that can't happen"): out on the water in a boat (or in the
  // sea beside it, thrown out by a shark) she is no land beast's or flyer's prey: only the sea's own (sea.js sharks and
  // whales) may come for her there. A swimming foe (a crab, a serpent) only if she rows right up to it. Story fights keep theirs
  seaShut() {
    const g = this.g, p = g.player;
    if (!p || this.story || this.boss && !this.giant || g.storyFight || !(p.boat || g.sea?.overboard)) return false;
    if (this.T.seaFoe) return false;
    return !(this.T.swims && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 5);
  }
  update(dt) {
    const g = this.g, T = this.T;
    if (this.dead) return;
    this.keepOut();
    if (this.wardDown > 0) { this.wardDown -= dt; if (this.wardDown <= 0) { this.wardHp = this.wardMax; g.floatAt?.(this.pos, this.T.wardText || 'IMMUNE', 'miss', 3); } }
    this.cd = Math.max(0, this.cd - dt); this.hitT = Math.max(0, this.hitT - dt); this.rcd -= dt; this.lcd -= dt; this.featCd -= dt; if (T.stone) { this.sgC -= dt; this.sgL -= dt; }
    if (this.mabs) for (const m of this.mabs) m.cd -= dt;
    if (this.lane && this.state !== 'aim') { this.lane.kill(); this.lane = null; }
    if (this.tele && !TELE_STATES.has(this.state)) { this.tele.kill(); this.tele = null; }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.restoreMats(); }
    // status: slowed, burning/poisoned, stunned, turned to stone
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i]; d.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (d.t <= 0) this.dots.splice(i, 1);
    }
    for (const d of dotTicks(this, dt)) { const n = d.n; this.hp -= n; sfx(d.kind === 'burn' ? 'dot_burn' : 'dot_poison', null, { vol: .55 }); g.floatAt?.(this.pos, n, d.kind === 'burn' ? 'burn' : 'poison', this.T.height); if (Math.random() < .5) g.fx.spawn(tmp.set(this.pos.x, this.pos.y + T.height * .6, this.pos.z), 2, { colors: d.kind === 'burn' ? ['#ff8a2a', '#ffd04a'] : ['#8fe05a', '#3f7a3a'], speed: 1, gravity: -2, life: .5 }); if (this.hp <= 0) { this.die(); return; } }
    if (this.petT > 0) { this.petT -= dt; if (this.petT <= 0) this.restoreMats(); this.updateBar(); return; }
    // hop when hit
    if (this.hop > 0 || this.vy > 0) { this.vy -= 26 * dt; this.hop = Math.max(0, this.hop + this.vy * dt); if (this.hop === 0) this.vy = 0; }
    this.flinch = Math.max(0, this.flinch - dt * 1.4);
    if (this.knock.lengthSq() > .001) { this.moveBy(this.knock.x * dt, this.knock.z * dt); this.knock.multiplyScalar(Math.pow(.003, dt)); }
    const sp = 1 - this.slow;
    const tgt = this.target(); const tp = tgt ? (this._waBlind > this.g.time ? waBlindPoint(this, tgt) : tgt.pos) : this.home; // (_waBlind: Roy 25.11 online, Veil of Misdirection)
    const d = tgt ? Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z) : 999;
    const anim = this.anim; anim.moving = false; anim.windup = -1; anim.attackT = -1; anim.speed = sp; anim.flinch = this.flinch; anim.fly = this.flying;
    anim.feat = null; anim.lurk = this.state === 'lurk' ? 1 : 0; anim.mode = this.state;
    if (T.mimic && this.rig.weak) this.rig.weak.visible = this.exposed > 0;
    if (T.stone && this.exposed > 0 && Math.random() < dt * 14) { const b = this.facing + Math.PI; g.fx.spawn(tmp.set(this.pos.x + Math.sin(b) * .4, this.pos.y + 1.3, this.pos.z + Math.cos(b) * .4), 1, { colors: ['#fff2b0', '#ffcf5a'], speed: .8, gravity: -2.5, life: .6, size: .1 }); } // gold motes off its open back
    if (this.stunT > 0) { if (this.feat) this.endFeat(); this.stunT -= dt; anim.stagger = this.stunT; if (Math.random() < .1) g.fx.spawn(tmp.set(this.pos.x, this.pos.y + T.height + .2, this.pos.z), 1, { color: '#ffe866', speed: .6, gravity: 0, life: .5, size: .12 }); this.finish(dt); return; }
    const homeD = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    // v31: she took to a boat: whatever was coming for her (a swoop, a wind-up, a shot being aimed) breaks off and it goes home
    if (SEA_BREAK.has(this.state) && this.seaShut()) { if (this.feat) this.endFeat(); if (this.mabS) g.mdb?.abilityEnd(this, true); this.clearTele(); this.state = 'return'; this.comboed = false; }
    if (this.lockA != null && this.state !== 'windup') this.lockA = null; // (v31 T7: a wind-up broken off forgets its aim)
    switch (this.state) {
      case 'spawn': {
        this.t -= dt; const s = Math.min(1, 1 - this.t / 1); this.rig.root.scale.setScalar(Math.max(.01, s) * this.baseScale);
        if (this.t <= 0) { this.rig.root.scale.setScalar(this.baseScale); this.state = this.story ? 'chase' : T.ambush ? 'lurk' : 'idle'; }
        break;
      }
      case 'idle': {
        // graze around the den until someone comes close
        const dd = this.sightD(d); // (BETA ONLINE: the distance as its sight judges it, see sightD; touchR: she is on it)
        if (tgt && ((this.ai && !this.story ? g.mdb.ai.wantsFight(this, dd, tp) : dd < this.aggro) || d < this.touchR || (angry(this) && dd < this.aggro)) && !g.cutscene && !this.townShut(tp)) { if (d < this.touchR) provoke(this); this.state = 'chase'; this.alert(); break; } // round 33: its aggression profile (species/ai.js)
        if (this.netId && g.wlife?.drive(this, dt, d, tgt)) break; // BETA ONLINE (online/worldlife.js): a world scene's cosmetic idle (a skirmish, a dance, a patrol); a blow or a touch has ended it above
        this.wanderT -= dt;
        if (this.wanderT <= 0) { this.wanderT = 2 + Math.random() * 4; const a = Math.random() * 6.28, r = Math.random() * (this.ai ? g.mdb.ai.wanderR(this) : 7); this.wanderTo = Math.random() < .55 ? new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r) : null; }
        if (this.wanderTo) {
          const wd = Math.hypot(this.wanderTo.x - this.pos.x, this.wanderTo.z - this.pos.z);
          if (wd > .4) { const a = angTo(this.pos, this.wanderTo); this.facing = lerpAng(this.facing, a, 1 - Math.pow(.01, dt)); if (!this.moveBy(Math.sin(a) * T.speed * .3 * dt, Math.cos(a) * T.speed * .3 * dt)) this.wanderTo = null; anim.moving = true; anim.speed = .45; }
          else this.wanderTo = null;
        }
        break;
      }
      case 'lurk': {
        // an ambusher keeps still (a tree, a girl by the road, a heap of stones) until she is right on it
        if (tgt && (this.sightD(d) < (T.ambush.r || 6) || d < this.touchR) && !g.cutscene && !this.townShut(tp)) { // (BETA ONLINE sight: see idle)
          this.state = 'chase'; this.cd = .15; this.alert(); sfx('en_ambush', 'boss_hiss', { vol: .7 }); g.shake(.12);
          g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .4, this.pos.z), 14, { colors: T.splash || ['#8a7b62'], speed: 3, life: .5, gravity: 6 });
          g.floatAt?.(this.pos, '!', 'crit', T.height || 2);
        }
        break;
      }
      case 'feat': this.featStep(dt, tgt, tp, d); break;
      case 'mab': g.mdb.abilityStep(this, dt, tgt, tp, d); break; // round 33: a monster-only move (species/abilities.js)
      case 'return': {
        if (homeD < 2) { this.state = T.ambush ? 'lurk' : 'idle'; break; }
        const a = angTo(this.pos, this.home); this.facing = lerpAng(this.facing, a, 1 - Math.pow(.8, dt * 60));
        this.moveBy(Math.sin(a) * T.speed * dt, Math.cos(a) * T.speed * dt); anim.moving = true;
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .25 * dt);
        if (tgt && (this.sightD(d) < this.aggro * .6 || d < this.touchR) && !this.townShut(tp)) this.state = 'chase'; // (BETA ONLINE sight: see idle)
        break;
      }
      case 'chase': {
        if (g.freeze || !tgt) break;
        if (!this.story && (homeD > leashOf(this, this.ai ? g.mdb.ai.leash(this) : 45) || d > this.aggro * 2.6 || this.townShut(tp))) { this.state = 'return'; break; } // (BETA ONLINE: a provoked one follows a little farther, online/mobs.js leashOf)
        if (this.ai && g.mdb.ai.chaseStep(this, dt, d, tp)) break; // round 33: the cunning ones fall back when hurt, side-step her swing
        this.faceTo(tp, 1 - Math.pow(.001, dt));
        const Rg = T.ranged, Lp = T.leap, onV = tgt === g.player && !g.cutscene && g.proj;
        if (T.heal && (this.healCd -= dt) <= 0) this.healPack();
        if (T.stone && onV && this.stoneMove(d, tp)) break; // the stone hoplite's charge and leap
        // its own move (a slam, a breath, a dive, a burrow, a blink, a call for help, a burst): see featStart
        if (T.feat && onV && this.featCd <= 0 && this.featStart(d, tp)) break;
        if (this.mabs && onV && g.mdb.abilityStart(this, d, tp)) break; // round 33: its species' own moves, a leader's move
        // a shot from range: arrows, spears, rocks, venom, wisps
        if (Rg && onV && this.rcd <= 0 && d > Math.max(T.range * 1.6, Rg.min * .6) && d < Math.min(Rg.max, shotReach(Rg.kind) - .3)) { // (a wisp or a snowball is gone after its second: only within that)
          this.state = 'aim'; this.t = Rg.windup / Math.max(.4, sp); this.aimA = angTo(this.pos, tp); this.aimP = new THREE.Vector3(tp.x, 0, tp.z); break;
        }
        // a pounce from a few strides away
        // chargers (boars) paw the ground, then rush in a straight line through where she stood
        if (Lp && T.charge && onV && this.lcd <= 0 && d > Lp.min && d < Lp.max) {
          this.state = 'rushWind'; this.t = .7; this.rushA = angTo(this.pos, tp); this.rushLen = d + 5; this.rushHit = false;
          this.tele = g.proj.lane(this.pos.x, this.pos.z, this.rushA, this.rushLen + this.radius + .35, 2 * (this.radius + .35), { end: 'cap' }); break; // exactly the strip its body sweeps (see rush)
        }
        // too close to build up speed: it trots back a few strides first
        if (Lp && T.charge && onV && this.lcd <= 0 && d <= Lp.min) {
          const a = angTo(tp, this.pos); this.moveBy(Math.sin(a) * T.speed * .75 * sp * dt, Math.cos(a) * T.speed * .75 * sp * dt);
          this.facing = lerpAng(this.facing, angTo(this.pos, tp), 1 - Math.pow(.01, dt)); anim.moving = true; anim.speed = .7; break;
        }
        if (Lp && onV && this.lcd <= 0 && d > Lp.min && d < Lp.max) {
          this.state = 'leapWind'; this.t = this.leapWu = Lp.wind || .55; this.leapTo = new THREE.Vector3(tp.x, 0, tp.z); this.tele = g.proj.circle(tp.x, tp.z, Lp.r); break;
        }
        // shooters that like distance back away when she closes in, and circle her when they're where they want to be
        if (T.turret) { if (d <= T.range * .9 && this.cd <= 0) { this.state = 'windup'; this.t = T.windup / Math.max(.4, sp); } break; } // rooted: it never takes a step
        if (Rg?.kite && d > T.range && d < Rg.min * .85) {
          const a = angTo(tp, this.pos) + this.strafe * .5; this.moveBy(Math.sin(a) * T.speed * .8 * sp * dt, Math.cos(a) * T.speed * .8 * sp * dt); anim.moving = true; break;
        }
        if (Rg?.kite && d >= Rg.min * .85 && d < Rg.max * .85) {
          const a = angTo(this.pos, tp) + this.strafe * Math.PI / 2; this.moveBy(Math.sin(a) * T.speed * .45 * sp * dt, Math.cos(a) * T.speed * .45 * sp * dt); anim.moving = true; anim.speed = .6 * sp; break;
        }
        if (d > T.range * .9) {
          const s = T.speed * sp * dt; const a = angTo(this.pos, tp) + (d > 2.6 && d < 8 ? this.flank * Math.min(1, (d - 2.6) / 2) : 0) + (T.zig && d > 2.4 ? Math.sin(g.time * T.zig + this.home.x) * .9 : 0); // zig: weaves side to side as it comes
          if (!this.moveBy(Math.sin(a) * s, Math.cos(a) * s)) this.moveBy(Math.sin(a + this.strafe * 1.2) * s, Math.cos(a + this.strafe * 1.2) * s);
          anim.moving = true;
        } else if (this.cd <= 0) { this.state = 'windup'; this.t = T.windup / Math.max(.4, sp); }
        else {
          const a = angTo(this.pos, tp) + this.strafe * Math.PI / 2;
          this.moveBy(Math.sin(a) * T.speed * .35 * sp * dt, Math.cos(a) * T.speed * .35 * sp * dt); anim.moving = true; anim.speed = .5 * sp;
        }
        break;
      }
      case 'windup': {
        // v31 T7: a coneLock kind (the drowned temple's cyclops shades) aims its blow once, as the wind-up starts, then holds it
        if (T.coneLock) { if (this.lockA == null) this.lockA = angTo(this.pos, tp); this.facing = lerpAng(this.facing, this.lockA, 1 - Math.pow(.0001, dt)); }
        this.t -= dt; anim.windup = this.t; if (!T.coneLock) this.faceTo(tp, 1 - Math.pow(.01, dt));
        // round 23 (Roy: "the cyclopes sometimes don't show their hit area"): their thrown boulder painted its circle, but the
        // club itself painted nothing, so the blow that hurts most came from nowhere. A heavy kind (cyclopes, giants, the
        // smith's shade) now lays the red wedge of its blow while it winds up: exactly the reach and arc the hit uses below
        // (T.range + .9, plus the lunge's step, 1.1 rad either side), turning with it as it turns
        if (T.heavy && !this.mormo && g.proj && !g.cutscene) {
          const ca = T.coneLock ? this.lockA : this.facing;
          if (!this.tele) { this.teleT = Math.max(.1, this.t); this.tele = g.proj.cone(this.pos.x, this.pos.z, ca, T.range + .9 + (T.lunge || 0) * .14, 1.1); }
          this.tele.move(this.pos.x, this.pos.z, ca); this.tele.set(1 - Math.max(0, this.t) / this.teleT);
        }
        if (this.t <= 0) { if (T.coneLock) { this.facing = this.lockA; this.lockA = null; } this.state = 'attack'; this.t = 0; this.hitDone = false; sfx('en_swing', T.heavy ? 'swing3' : 'swing', { heavy: T.heavy, vol: Math.max(.25, 1 - (g.player ? this.pos.distanceTo(g.player.pos) : 0) / 30) }); }
        break;
      }
      case 'attack': {
        this.t += dt / (.28 * (T.atkK || 1) / Math.max(.4, sp)); anim.attackT = this.t; // (atkK: a kind whose swing is slower, v31 T7)
        if (this.t < .5) this.moveBy(Math.sin(this.facing) * T.lunge * sp * dt, Math.cos(this.facing) * T.lunge * sp * dt);
        if (!this.hitDone && this.t > .4) {
          this.hitDone = true; if (this.tele) { this.tele.kill(); this.tele = null; } // (the wedge goes as the blow lands)
          if (T.heavy) { g.shake(.3); g.fx.spawn(tmp.set(this.pos.x + Math.sin(this.facing) * 2, this.pos.y + .2, this.pos.z + Math.cos(this.facing) * 2), 12, { colors: ['#8a7b62', '#b0a080'], speed: 4, life: .5 }); }
          for (const v of this.mormo ? [g.player] : [g.player, ...g.allies]) {
            if (!v || v.dead || (v === g.player && g.playerVeiled)) continue; // (veiled: they never strike at her)
            const dd = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z);
            if (dd < T.range + .4 + (T.heavy ? .5 : 0) && angDiff(angTo(this.pos, v.pos), this.facing) < 1.1) {
              const hid = g.playerHidden;
              if (v === g.player && hid && hid.until > g.time && Math.hypot(v.pos.x - hid.x, v.pos.z - hid.z) < hid.r && Math.random() < .6) { g.floatAt?.(v.pos, 'miss', 'miss', 2.2); continue; }
              const r = v.damage(this.dmg, this.pos, { heavy: T.heavy, cat: this.boss ? 'boss' : undefined });
              if (r === 'blocked' && !T.heavy) { this.state = 'stagger'; this.t = .5; this.cd = 1; }
              if (r === true) this.onHitV(v);
            }
          }
        }
        if (this.t >= 1 && this.state === 'attack') {
          // some follow up straight away with a second, quicker blow
          if (T.combo && !this.comboed && Math.random() < T.combo && tgt && d < T.range + 1.2) { this.comboed = true; this.state = 'windup'; this.t = .22; }
          else { this.comboed = false; this.state = 'chase'; this.cd = (T.recover + Math.random() * .5) * .8; }
        }
        break;
      }
      case 'aim': {
        const Rg = T.ranged; this.t -= dt; anim.windup = this.t;
        if (g.cutscene || !tgt) { this.state = 'chase'; break; }
        this.aimP ||= new THREE.Vector3(tp.x, 0, tp.z); // (online: a monster handed over mid-aim never ran the start of its aim)
        // tracks her through the first half of the wind-up, then commits: the lane shows where it will fly
        if (this.t > Rg.windup * .45) { this.aimA = angTo(this.pos, tp); this.aimP.set(tp.x, 0, tp.z); }
        this.facing = lerpAng(this.facing, this.aimA, 1 - Math.pow(.0005, dt));
        const lob = SHOTS[Rg.kind]?.lob;
        if (!lob) {
          if (!this.lane) { const n = Rg.count || 1; this.lane = g.proj.lane(this.pos.x, this.pos.z, this.aimA, Math.min(Rg.max + 5, capReach(Rg.max, Rg.kind)), 2 * (SHOTS[Rg.kind]?.r || .4), { end: 'fade', fan: n > 1 ? Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (Rg.spread || 0)) : null }); } // one lane per shot of a volley, as wide as the shot
          this.lane.move?.(this.pos.x, this.pos.z, this.aimA); this.lane.set(1 - Math.max(0, this.t) / Rg.windup);
        }
        if (this.t <= 0) {
          const h = this.flying ? .5 : (T.height || 1.8) * .7, fx = Math.sin(this.aimA), fz = Math.cos(this.aimA);
          const from = new THREE.Vector3(this.pos.x + fx * .6, this.pos.y + h, this.pos.z + fz * .6);
          const n = Rg.count || 1, to = lob ? this.aimP : { x: this.pos.x + fx * 20, z: this.pos.z + fz * 20 };
          for (let i = 0; i < n; i++) g.proj.fire(Rg.kind, from, to, this.dmg * (Rg.mul || 1), { spread: (i - (n - 1) / 2) * (Rg.spread || 0), src: this.pos.clone(), cat: this.boss ? 'boss' : undefined, reach: capReach(Rg.max, Rg.kind) }); // (round 43: no further than its range and a little over)
          this.state = 'loose'; this.t = .35; this.rcd = Rg.cd * (.8 + Math.random() * .5); this.cd = Math.max(this.cd, .5);
        }
        break;
      }
      case 'loose': { this.t -= dt; anim.attackT = .5 + (1 - this.t / .35) * .5; if (this.t <= 0) this.state = 'chase'; break; }
      case 'leapWind': {
        this.t -= dt; anim.windup = this.t; this.faceTo(this.leapTo, 1 - Math.pow(.001, dt)); this.tele?.set(1 - this.t / (this.leapWu || .55));
        if (g.cutscene) { this.state = 'chase'; break; }
        if (this.t <= 0) { this.state = 'leap'; this.t = 0; this.leapFrom = this.pos.clone(); sfx('pounce', 'swing'); }
        break;
      }
      case 'rushWind': {
        this.t -= dt; anim.windup = this.t; anim.moving = false;
        if (this.t > .3) { this.rushA = lerpAng(this.rushA, angTo(this.pos, tp), 1 - Math.pow(.05, dt)); this.tele?.move?.(this.pos.x, this.pos.z, this.rushA); }
        this.facing = lerpAng(this.facing, this.rushA, 1 - Math.pow(.0005, dt)); this.tele?.set(1 - this.t / .7);
        if (Math.random() < dt * 8) g.fx.spawn(tmp.set(this.pos.x - Math.sin(this.facing) * .6, this.pos.y + .1, this.pos.z - Math.cos(this.facing) * .6), 3, { colors: ['#8a7b62', '#b0a080'], speed: 2, life: .35, gravity: 6 });
        if (g.cutscene) { this.state = 'chase'; break; }
        if (this.t <= 0) { this.state = 'rush'; this.t = 0; this.facing = this.rushA; sfx('pounce', 'swing'); }
        break;
      }
      case 'rush': {
        const v = 15 * sp, st = v * dt; this.t += st; anim.moving = true; anim.speed = 2.2;
        const ok = this.moveBy(Math.sin(this.rushA) * st, Math.cos(this.rushA) * st);
        const P = g.player;
        if (!this.rushHit && P && !P.dead && Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < this.radius + .75) {
          this.rushHit = true; P.damage(this.dmg * 1.25, this.pos.clone().sub(tmp.set(Math.sin(this.rushA) * 2, 0, Math.cos(this.rushA) * 2)), { heavy: true, cat: this.boss ? 'boss' : undefined });
        }
        if (this.t >= this.rushLen || !ok) {
          this.tele?.kill(); this.tele = null; this.lcd = T.leap.cd * (.8 + Math.random() * .4); this.cd = .6;
          if (!ok) { g.shake(.15); this.state = 'stagger'; this.t = .7; } else this.state = 'chase';
        }
        break;
      }
      case 'leap': {
        const Lp = T.leap; this.t = Math.min(1, this.t + dt / (Lp.dur || .45));
        const k = this.t, wx = this.leapFrom.x + (this.leapTo.x - this.leapFrom.x) * k, wz = this.leapFrom.z + (this.leapTo.z - this.leapFrom.z) * k;
        this.moveBy(wx - this.pos.x, wz - this.pos.z); this.hop = Math.sin(k * Math.PI) * Lp.h; anim.attackT = .2 + k * .5;
        if (k >= 1) {
          this.hop = 0; this.tele?.kill(); this.tele = null;
          g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .2, this.pos.z), 10, { colors: ['#8a7b62', '#b0a080'], speed: 3.5, life: .45, gravity: 6 });
          const v = g.player; if (v && !v.dead && Math.hypot(v.pos.x - this.leapTo.x, v.pos.z - this.leapTo.z) < Lp.r + .3) v.damage(this.dmg * 1.15, this.leapFrom, { heavy: !!T.heavy, ground: true, cat: this.boss ? 'boss' : undefined }); // (ground: the leap lands on a marked circle, BETA ONLINE JOBS evasion)
          this.state = 'chase'; this.lcd = Lp.cd * (.8 + Math.random() * .4); this.cd = .7;
        }
        break;
      }
      case 'stagger': { this.t -= dt; anim.stagger = this.t; if (this.t <= 0) this.state = 'chase'; break; }
      case 'sgChargeWind': case 'sgCharge': case 'sgRecover': case 'sgCrouch': case 'sgAir': case 'sgFall': case 'sgLand': this.stoneStep(dt, tp, anim); break;
      case 'mimicRoll': {
        this.t += dt / .38; anim.roll = this.t;
        this.moveBy(this.rollDir.x * 10 * dt, this.rollDir.z * 10 * dt);
        if (this.t >= 1) { anim.roll = -1; this.state = 'exposed'; this.t = this.exposed = T.stone ? 2.2 : 1.8; this.facing = angTo(this.pos, tp) + Math.PI; } // (the hoplite's 2.2 s: its HP doubled)
        break;
      }
      case 'exposed': {
        this.t -= dt; this.exposed = this.t; anim.stagger = 0;
        if (this.t <= 0) { this.exposed = 0; this.state = 'chase'; this.cd = .4; }
        break;
      }
    }
    if (this.state !== 'mimicRoll') anim.roll = -1;
    this.finish(dt);
  }
  finish(dt) {
    if (this.flying) this.pos.y += (this.groundY() - this.pos.y) * Math.min(1, dt * 6);
    const night = !!this.g.world?.sky?.isNight;
    if (night !== this.night) { this.night = night; this.rig.setNight?.(night); }
    if (this.g.mdb) this.g.mdb.nightTick(this); // round 33 (spec 8): x1.3 at night on every applicable number, applied once, off at dawn
    let vd = dt; if (this.visHold > 0) { this.visHold -= dt; vd = dt * VSTOP.poseK; } // (combat93: the struck body's pose holds for the visual hit-stop; its AI and position run on)
    const ad = this.cullR && !this.story ? animLod.step(this.rig, vd, this.pos, false, MOB_LOD, this.cullR, this.T.animate || animateRig, this.anim) : vd; // (perf: out of view and past 26 m, or far, a monster is animated less often or not at all: animlod.js; it catches up with the dt it saved)
    if (this.T.animate) { if (!this.rig.root.userData.rb) batchRig(this.rig); if (ad) { pxRig(this.rig.root); this.T.animate(this.rig, ad, this.anim); } } else if (ad) animateRig(this.rig, ad, this.anim); // (perf: a monster's still parts drawn merged, one draw per bone and material, as animateRig does for people: rigbatch.js)
    if (this.anim.buff) this.g.mdb?.buffAura?.(this, dt); // Roy 20.11: a level 40+ monster's self-buff, its aura (species/patterns.js)
    this.markSafe();
    this.sync();
    if (this.T.aquatic) { const wl = this.g.world.waterLevel?.(this.pos.x, this.pos.z); if (wl != null) this.rig.root.position.y = Math.max(this.rig.root.position.y, wl - .3); }
    this.updateBar();
  }
  updateBar() {
    const g = this.g;
    this.bar.position.set(this.pos.x, this.pos.y + this.hop + ((this.T.height || 2) + (this.rig.lift || 0)) * (this.elite ? 1.25 : 1) + PLATE.lift, this.pos.z);
    const show = (this.hp < this.maxHp || this.state === 'chase' || this.elite) && !this.dead && !this.hidden && this.state !== 'lurk';
    this.bar.visible = show && !HIDE.on; // (Roy 05.12: Hide all UI, hideui.js)
    const k = Math.round(this.hp / this.maxHp * 51);
    if (k !== this._k) { this._k = k; this.drawBar(this.hp / this.maxHp); }
  }
  // BETA ONLINE (online/mobs.js sightOf): the distance as its sight judges it: d itself (sightK 1, always so when the rules are off),
  // farther for a narrowed sight, never in sight at all (k 0: under level 30)
  sightD(d) { const k = angry(this) ? 1 : this.sightK ?? 1; return k === 1 ? d : k > 0 ? d / k : Infinity; } // (online: a provoked one sees as it always did for a while, online/mobs.js ANGRY)
  alert() { if (this.T.flying) audio.sfxPlay('swing'); if (this.ai) this.g.mdb?.ai.alerted(this); }
  restoreMats() { this.rig.root.userData.rbPause = false; for (const [m, mt] of this.mats) m.material = this.petT > 0 ? STONE : mt; if (this.petT <= 0) for (const [m, mt] of this.faceBits) m.material = mt; pxRig(this.rig.root); } // pxRig: back into the pixel-shaded twins this frame, not the next
  // ---- the stone hoplite (round 27, Roy): "1. they CHARGE at you. 2. they jump into the air and disappear, then a circle
  // on the floor shows where they will land as it charges up, then they land in that circle and deal damage". Starts one
  // when its own cooldown is out and no other hoplite started one in the last T.stone.gap seconds (g._sgGap), so three
  // of them take turns. The leap wherever she is (up close too: it springs away and comes down on her), else the charge from mid range.
  stoneMove(d, tp) {
    const g = this.g, S = this.T.stone;
    if ((g._sgGap || 0) > g.time) return false;
    if (this.sgL <= 0 && d > S.leap.min && d < S.leap.max) {
      this.state = 'sgCrouch'; this.t = S.leap.crouch; this.sgL = S.leap.cd * (.85 + Math.random() * .3); this.sgC = Math.max(this.sgC, 2.5);
      g._sgGap = g.time + S.gap + S.leap.fill; sfx('en_swing', 'swing', { vol: .5 }); return true;
    }
    if (this.sgC <= 0 && d > S.charge.min && d < S.charge.max) {
      const C = S.charge; this.state = 'sgChargeWind'; this.t = C.wind; this.rushA = angTo(this.pos, tp); this.rushLen = d + C.over; this.rushHit = false;
      this.sgC = C.cd * (.85 + Math.random() * .3); this.sgL = Math.max(this.sgL, 2.5); g._sgGap = g.time + S.gap;
      this.tele = g.proj.lane(this.pos.x, this.pos.z, this.rushA, this.rushLen + this.radius + .4, 2 * (this.radius + .4), { end: 'cap' }); // the strip its shield sweeps
      sfx('en_ambush', 'boss_hiss', { vol: .45 }); return true;
    }
    return false;
  }
  stoneStep(dt, tp, anim) {
    const g = this.g, T = this.T, S = T.stone, P = g.player, sp = 1 - this.slow;
    switch (this.state) {
      // CHARGE: braced behind the shield, scraping a foot, the lane filling; it turns with her for the first part only
      case 'sgChargeWind': {
        const C = S.charge; this.t -= dt;
        if (g.cutscene) { this.state = 'chase'; break; }
        if (this.t > C.wind * .4) { this.rushA = lerpAng(this.rushA, angTo(this.pos, tp), 1 - Math.pow(.05, dt)); this.rushLen = Math.min(C.max, Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z)) + C.over; this.tele?.move?.(this.pos.x, this.pos.z, this.rushA); }
        this.facing = lerpAng(this.facing, this.rushA, 1 - Math.pow(.0005, dt)); this.tele?.set(1 - this.t / C.wind);
        if (Math.random() < dt * 10) g.fx.spawn(tmp.set(this.pos.x - Math.sin(this.facing) * .5, this.pos.y + .1, this.pos.z - Math.cos(this.facing) * .5), 3, { colors: ['#d8d2c0', '#a49c88'], speed: 2, life: .35, gravity: 6 });
        if (this.t <= 0) { this.state = 'sgCharge'; this.t = 0; this.facing = this.rushA; sfx('pounce', 'swing', { vol: .9 }); g.shake(.08); }
        break;
      }
      // the rush: heavy, shield first; whoever it meets is hit and thrown back along its line
      case 'sgCharge': {
        const st = S.charge.speed * sp * dt; this.t += st; anim.moving = true; anim.speed = 1.9;
        const ok = this.moveBy(Math.sin(this.rushA) * st, Math.cos(this.rushA) * st);
        if (Math.random() < dt * 14) g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .1, this.pos.z), 2, { colors: ['#d8d2c0', '#a49c88'], speed: 1.5, life: .4, gravity: 3 });
        if (!this.rushHit && P && !P.dead && Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < this.radius + .8) {
          this.rushHit = true;
          const r = P.damage(this.dmg, tmp2.set(this.pos.x - Math.sin(this.rushA) * 2, this.pos.y, this.pos.z - Math.cos(this.rushA) * 2), { heavy: true, cat: this.boss ? 'boss' : undefined });
          if (r) { // (false: she rolled through it untouched, and it thunders on past)
            if (this.rig) this.rig.clang = .8; g.shake(.25); sfx('bash', 'clang', { heavy: true });
            this.tele?.kill(); this.tele = null; this.cd = .6; // the shield meets her: it stops dead there, and she goes flying
            if (r === 'blocked') { this.state = 'stagger'; this.t = .8; break; } // she braced and took it on her guard: it rebounds
            P.knock?.set(Math.sin(this.rushA) * 14, 0, Math.cos(this.rushA) * 14); this.onHitV?.(P); this.state = 'sgRecover'; this.t = .9; break;
          }
        }
        if (this.t >= this.rushLen || !ok) {
          this.tele?.kill(); this.tele = null; this.cd = .5;
          if (!ok) { g.shake(.18); sfx('rock_land', 'crack', { vol: .6 }); this.state = 'stagger'; this.t = 1.1; } // into a wall: a longer stun
          else { this.state = 'sgRecover'; this.t = .75; }
        }
        break;
      }
      // after the charge: it plants its feet and turns back to her, the shield still up (only her roll opens it)
      case 'sgRecover': { this.t -= dt; this.faceTo(tp, 1 - Math.pow(.2, dt)); if (this.t <= 0) this.state = 'chase'; break; }
      // LEAP: a deep crouch, then up and out of sight
      case 'sgCrouch': {
        this.t -= dt; this.faceTo(tp, 1 - Math.pow(.01, dt));
        if (g.cutscene) { this.state = 'chase'; break; }
        if (this.t <= 0) {
          this.state = 'sgAir'; this.t = 0; this.leapFrom = this.pos.clone(); sfx('pounce', 'swing'); g.shake(.1);
          const c = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
          g.skillFx?.ring?.(c, { r0: .3, r1: 1.8, color: '#e8e2d0', life: .4 });
          g.fx.spawn(tmp.set(c.x, c.y + .2, c.z), 16, { colors: ['#d8d2c0', '#a49c88', '#8a8270'], speed: 4, life: .5, gravity: 5 });
        }
        break;
      }
      case 'sgAir': {
        const L = S.leap; this.t = Math.min(1, this.t + dt / L.rise); const u = 1 - (1 - this.t) * (1 - this.t);
        this.hop = L.h * u; this.hidden = this.t > .35; // out of reach once it has cleared her head
        if (this.t >= 1) {
          // gone: the ring goes down where she stands right now, and stays there (she can get out of it)
          this.hidden = true; this.rig.root.visible = false; this.bar.visible = false;
          const x = P && !P.dead ? P.pos.x : this.pos.x, z = P && !P.dead ? P.pos.z : this.pos.z;
          this.sgAt = new THREE.Vector3(x, 0, z); this.tele = g.proj.circle(x, z, L.r); this.tele.set(0);
          this.state = 'sgFall'; this.t = 0; sfx('rumble', null, { vol: .35 });
        }
        break;
      }
      case 'sgFall': {
        const L = S.leap; this.t += dt; this.tele?.set(Math.min(1, this.t / L.fill));
        const fall0 = L.fill - L.fall;
        if (this.t >= fall0 && !this.rig.root.visible) { // the last moment: it drops into view right over the ring, facing her
          this.pos.x = this.sgAt.x; this.pos.z = this.sgAt.z; this.pos.y = g.world.ground(this.pos.x, this.pos.z); this.rig.root.visible = true;
          if (P) this.facing = angTo(this.pos, P.pos);
        }
        if (this.rig.root.visible) { const u = Math.min(1, (this.t - fall0) / L.fall); this.hop = L.h * .7 * (1 - u * u); if (P && this.t < L.fill) this.facing = lerpAng(this.facing, angTo(this.pos, P.pos), 1 - Math.pow(.02, dt)); }
        else this.hop = L.h;
        if (this.t >= L.fill) this.stoneSlam();
        break;
      }
      case 'sgLand': { this.t -= dt; anim.land = Math.max(0, this.t / .8); if (this.t <= 0) { this.state = 'chase'; this.cd = .35; } break; }
    }
    anim.mode = this.state;
  }
  // the landing: the blow to anyone in the ring, and the ground showing it (a shockwave, cracks that fade, dust, a shake)
  stoneSlam() {
    const g = this.g, L = this.T.stone.leap, P = g.player;
    this.hop = 0; this.vy = 0; this.hidden = false; this.rig.root.visible = true; this.tele?.kill(); this.tele = null;
    this.pos.y = g.world.ground(this.pos.x, this.pos.z);
    const c = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
    g.shake(.55); sfx('quake_slam', 'rumble', { heavy: true }); sfx('rock_land', 'crack', { vol: .8 });
    g.skillFx?.ring?.(c, { r0: .6, r1: L.r + 1.6, color: '#fff2c8', life: .55, opacity: .95 });
    g.skillFx?.ring?.(c, { r0: .3, r1: L.r, color: '#b8a888', life: .8, opacity: .8 });
    g.fx.spawn(tmp.set(c.x, c.y + .3, c.z), 30, { colors: ['#d8d2c0', '#a49c88', '#8a8270', '#ffffff'], speed: 7, life: .7, gravity: 9, spread: L.r * .8 });
    g.fx.spawn(tmp.set(c.x, c.y + .2, c.z), 14, { colors: ['#c8c0ac', '#e8e2d0'], speed: 2, life: 1.4, gravity: -.6, size: .3, spread: L.r });
    stoneCracks(g, c.x, c.z, L.r * 1.05);
    if (P && !P.dead && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < L.r + (P.radius || .4) * .5) {
      const r = P.damage(this.dmg * 1.2, this.leapFrom || c, { heavy: true, cat: this.boss ? 'boss' : undefined });
      if (r === true) { const a = angTo(c, P.pos); P.knock?.set(Math.sin(a) * 9, 0, Math.cos(a) * 9); this.onHitV?.(P); }
    }
    this.state = 'sgLand'; this.t = .8; this.cd = .6;
  }
  onPlayerDodge(dir) {
    if (!this.T.mimic || this.dead || this.hidden || this.state === 'spawn' || this.state === 'mimicRoll' || this.state === 'exposed' || SG_BUSY.has(this.state)) return;
    if (this.pos.distanceTo(this.g.player.pos) > 9) return;
    this.state = 'mimicRoll'; this.t = 0; this.rollDir = dir.clone();
    this.facing = Math.atan2(dir.x, dir.z);
  }
  // o: {heavy, crit, element, stun, knock}
  damage(amount, from, o = {}) {
    const g = this.g; if (this.dead) return false;
    if (typeof o === 'boolean') o = { heavy: o };
    const heavy = !!o.heavy;
    // a ward of the dead (final boss): nothing living can pierce it, only RISE's spirits wear it down; it re-forms after a while
    if (this.T.ward) {
      if (this.wardHp == null) { this.wardHp = this.maxHp * this.T.ward; this.wardMax = this.wardHp; this.wardDown = 0; }
      if (this.wardHp > 0) {
        if (o.shade) {
          this.wardHp -= amount * 2.5; g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.6, this.pos.z), 4, { colors: ['#9fe8ff', '#ffffff'], speed: 3, life: .35 });
          sfx('ward_drain');
          if (this.wardHp <= 0) { this.wardDown = this.T.wardDown || 12; sfx('ward_break', 'crack'); g.shake?.(.5); g.flash?.(.15, '#bff0ff'); g.floatAt?.(this.pos, this.T.wardBreak || 'WARD BROKEN', 'crit', 3.2); }
          return false;
        }
        sfx('ward_hit', 'clang'); g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.4, this.pos.z), 5, { colors: ['#9fe8ff', '#3a4a6a'], speed: 3, life: .25 });
        if (!this.wardHintT || g.time > this.wardHintT) { this.wardHintT = g.time + 4; g.floatAt?.(this.pos, this.T.wardText || 'IMMUNE', 'miss', 3); g.onWardHit?.(this); }
        return false;
      }
    }
    if (this.hidden) return false; // under the ground (or up out of sight): nothing reaches it
    if (this.T.mimic && this.exposed <= 0 && !o.magic) {
      // the aspis takes it: a clang, the shield knocked back and flashing, sparks off its face
      sfx('deflect', 'clang', { vol: 1 }); if (this.rig) this.rig.clang = 1;
      const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
      tmp.set(this.pos.x + fx * (this.radius + .35), this.pos.y + this.hop + (this.T.hy ?? 1.4), this.pos.z + fz * (this.radius + .35));
      if (g.hitFx) g.hitFx.burst(tmp, null, { tint: HIT_TINT.metal, anchor: this.pos }); // v31b (hitfx.js): no cubes
      else { g.fx.spawn(tmp, 9, { colors: ['#ffffff', '#ffe08a', '#c8a46c'], speed: 4.5, life: .28, gravity: 8, size: .1 }); g.cfx?.impact?.(tmp, ['#ffffff', '#ffd04a'], false); }
      if (!this.clangHintT || g.time > this.clangHintT) { this.clangHintT = g.time + 3; g.floatAt?.(this.pos, t(L('נחסם', 'Blocked')), 'miss', (this.T.height || 2) + .3); }
      if (!g.mimicHint) { g.mimicHint = true; g.onMimicBlock?.(); }
      return 'blocked';
    }
    if (this.T.stone && this.exposed > 0) { // its open back: the gold core takes it hard
      amount *= 1.25; if (!g.hitFx) g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.5, this.pos.z), 8, { colors: ['#fff2b0', '#ffcf5a', '#ffffff'], speed: 4, life: .35, gravity: 4, size: .11 }); // (v31b: the blow's own effect, hitfx.js, marks it)
    }
    // Roy 03.12 (campaign difficulty): every blow from her side (swings, skills, ticks, summons, procs, reflected blows) once, here
    if (g.camp) amount *= g.camp.out;
    if (this.state === 'idle' || this.state === 'return' || (this.state === 'lurk' && this.T.ambush)) { this.state = 'chase'; if (this.ai) g.mdb?.ai.alerted(this); }
    provoke(this); // BETA ONLINE (online/mobs.js ANGRY): struck, it keeps after her for a while (off: nothing)
    // round 33 (spec 5.1): the player-vs-monster level rule, applied here once to every blow and tick from her side (swings, skills,
    // skill ticks, spirits, allies, procs): x max(0, 1 + .05 (P - M)), and a forced MISS when P < M - 20 (no crit, no proc gets past it)
    let gate = null;
    if (!o.noLevel && g.mdb) {
      gate = g.mdb.levelGate(this);
      if (gate.miss) { if (!this.missT || g.time > this.missT) { this.missT = g.time + .35; g.floatAt?.(this.pos, t(L('החטאה', 'MISS')), 'miss', (this.T.height || 2) + .2, MISS_WORD); } if (!g.missHintT || g.time > g.missHintT) { g.missHintT = g.time + 20; g.ui?.toast?.(t(L('המפלצת גבוהה ממך ביותר מ-20 רמות: כל מכה מחטיאה.', 'This monster is more than 20 levels above you: every blow misses.')), 3500); } return 'miss'; }
      amount *= gate.mul;
    }
    if (this.leader) amount *= 1 - .1; // a leader's better hide
    if (this.shellUntil > g.time) { amount *= .15; sfx('deflect', 'clang', { vol: .7 }); } // in its shell
    if (this.wallUntil > g.time && from && angDiff(angTo(this.pos, from), this.facing) < 1.4) { amount *= this.wallK ?? .2; sfx('deflect', 'clang', { vol: .7 }); } // behind the shield wall
    if (this.skinUntil > g.time) amount *= this.skinK ?? .65; // Roy 20.11: its stone skin (species/patterns.js BUFFS)
    if (this.marked > g.time) amount *= 1.25;
    if (this._waVuln > g.time) amount *= this._waVulnK || 1.1; // (Roy 25.11 online, Threads of the Hunt: +10% damage taken, never stacked)
    // a shell, a shield wall or a golden hide: a light blow from in front mostly glances off (a heavy blow, a skill, or
    // one from the side or behind goes in)
    const Gd = this.T.guard;
    if (Gd && !heavy && !o.magic && from && this.state !== 'stagger' && this.stunT <= 0 && angDiff(angTo(this.pos, from), this.facing) < (Gd.arc ?? 1)) {
      amount *= Gd.k ?? .3; sfx('deflect', 'clang', { vol: .8 });
      tmp.set(this.pos.x + Math.sin(this.facing) * this.radius, this.pos.y + (this.T.hy ?? 1), this.pos.z + Math.cos(this.facing) * this.radius);
      if (g.hitFx) g.hitFx.burst(tmp, null, { tint: HIT_TINT.metal, anchor: this.pos }); else g.fx.spawn(tmp, 6, { colors: ['#ffffff', '#ffd04a'], speed: 3, life: .25 }); // (v31b hitfx.js: no cubes)
      if (!this.guardHintT || g.time > this.guardHintT) { this.guardHintT = g.time + 5; g.floatAt?.(this.pos, t(L('מגן! מהצד או מכה כבדה', 'Guarded! Hit its side, or hit hard')), 'miss', (this.T.height || 2) + .4); }
    }
    amount = gate && gate.mul === 0 ? 0 : Math.max(1, Math.round(amount)); // (exactly 20 levels under: 0%, spec 5.1)
    this.hp -= amount; this.hitT = .2;
    if (o.dot) sfx(o.dot === 'poison' ? 'dot_poison' : 'dot_burn', null, { vol: .55 }); else { this.hitSound(o, heavy); if (!o.mline) g.shake(heavy ? .16 : .09); } // (mline: a skill's later line, main.js hitLines: the shake came with the first) // v31: a skill's damage-over-time tick (skillcore.js) is quiet: no knock, flinch or interruption
    // round 31 (Roy): a skill's numbers rise straight up, the next one a step above the last while they come quick (ticks)
    // round 33 (Roy): a plain number's yellow darkens a step when the blow lands above what it should (o.expect: her hit before its
    // roll and crit, main.js hitEnemy), and another when well above it (a finisher on a marked foe, an execute, an open back...)
    const tone = !o.crit && o.expect > 0 ? dmgTone(amount / o.expect) : 0;
    if (o.dot) g.floatAt?.(this.pos, amount, o.dot === 'poison' ? 'poison' : 'burn', this.T.height, o.col ? { col: { ...o.col, t: this._colT ||= ++COL_T } } : undefined); // (Roy 19.11: a skill's ticks stack in one column, skillcore.js)
    // dmgfont (Roy 19.11): o.rollTop (main.js: the blow's roll in its top 5%, rpg.js TOP_BAND): its number in purple (max)
    else if (o.col) g.floatAt?.(this.pos, amount, o.crit ? 'crit' : 'dmg', this.T.height, { col: { ...o.col, t: this._colT ||= ++COL_T }, tone, max: !!o.rollTop }); // Roy 07.11: a skill's lines, one column (ui.js)
    else if (o.skill) { const q = g.time - (this._ftT ?? -9) < .6 ? (this._ftN = (this._ftN + 1) % 5) : (this._ftN = 0); this._ftT = g.time; g.floatAt?.(this.pos, amount, o.crit ? 'crit' : 'dmg', this.T.height, { up: true, lift: q * 18, tone, max: !!o.rollTop }); }
    else g.floatAt?.(this.pos, amount, o.crit ? 'crit' : 'dmg', this.T.height, tone || o.rollTop ? { tone, max: !!o.rollTop } : undefined);
    if (this.petT <= 0) { this.flashT = .09; for (const [m] of this.mats) m.material = WHITE; this.rig.root.userData.rbPause = true; } // (rbPause: the white blink draws the parts as they are, rigbatch.js, so it neither re-merges the rig twice nor leaves its parts unmerged for good)
    const a = angTo(from, this.pos);
    const K = this.kbHit(amount, o); // Maple-style knockback (knockback.js): null with the switch off, then the old two lines below run exactly
    if (!K) {
      const kb = (heavy ? 12 : 7.5) * (this.T.heavy ? .25 : 1) * (this.T.turret ? 0 : 1) * (o.knock ?? 1); if (!o.tick2 && !o.dot) this.knock.set(Math.sin(a) * kb, 0, Math.cos(a) * kb); // (a second tick keeps the first's push; so does a damage-over-time tick)
      if (!this.T.heavy && !o.dot) { if (!o.mline) this.vy = heavy ? 5 : 3.2; this.flinch = heavy ? .32 : .22; } // (a later line flinches it, never hops it again)
    } else this.kbApply(K, a, heavy, { ...o, amt: amount });
    const hy = this.T.hy ?? (this.T.height || 1.8) * .6;
    // v31b (Roy 27.10): the blow's effect sits where the weapon met the body (hitfx.js contactPoint), no flying cubes
    if (!o.dot && g.hitFx) { const B = bladeAt(g, from); g.hitFx.hit(this, from, { heavy, crit: o.crit, amount, wy: B ? B.wy : o.ranged || from?.y == null ? null : from.y + 1, swing: B?.swing }); }
    else if (!o.dot) g.impactFx?.(tmp.set(this.pos.x - Math.sin(a) * .35, this.pos.y + hy, this.pos.z - Math.cos(a) * .35), this.T.splash, heavy || o.crit);
    if (this.feat) { if ((heavy || o.stun) && this.feat.ph === 'wind' && !this.T.noStagger) this.endFeat(); } // a move under way only breaks while it is still winding up, to a heavy blow
    if (this.mabS && (heavy || o.stun) && this.mabS.ph === 'wind' && !this.T.noStagger && !(this.leader && Math.random() < .5)) g.mdb?.abilityEnd(this, true); // round 33: a move under way breaks only in its wind-up
    if (!o.dot && !o.mline && !this.T.noStagger && !this.feat && !this.mabS && !(this.leader && Math.random() < .5)) { // (a leader shrugs off half of them; a skill's later line never staggers again)
      if ((this.state === 'windup' || this.state === 'aim' || this.state === 'leapWind') && !heavy) { this.state = 'stagger'; this.t = .3; }
      if ((heavy || o.stagger) && this.state !== 'exposed') { this.state = 'stagger'; this.t = o.stagger || .45; }
    }
    if (!o.dot) g.hitReact?.hit(this, amount, from, o, (o.knock ?? 1) > 0 && (heavy || o.stagger || (o.knock ?? 1) > 1.2) && !this.T.heavy && !this.T.turret); // (5th: a blow that sends it flying back, Roy 06.11's 'knock' cry) v31b (Roy): over 10% of its life, its own flinch; its own hurt sound (hitreact.js)
    if (g.campHit) g.campHit(this, amount, from, o, heavy); // Roy 06.12 (CAMPAIGN ONLY, camphit.js): the red blink, a short stagger, knockback by the blow, hit-stop and sparks (never set online)
    if (o.stun) { if (this.feat) this.endFeat(); this.stunT = Math.max(this.stunT, o.stun); this.state = 'chase'; }
    if (this.hp <= 0) { this._kill = { x: from?.x, z: from?.z, heavy: !!(heavy || o.fin || o.crit) }; } // swing73: where the killing blow came from (corpse.js throws the body away from it)
    if (this.hp <= 0) this.die(); // (Roy 06.11: no generic kill sound: its own kill groan plays from its death, sound.js enemyDie)
    return true;
  }
  // ---- Maple-style knockback (Roy 08.11, js/knockback.js, docs/knockback/). Enemy.damage asks once per resolved hit; online only the
  // monster's runner moves it (authority.js: a copy's hit is sent on and this runs there), the other pages see the slide in the sync.
  kbConfig() {
    const T = this.T, k = this.level + '|' + (this.elite ? 1 : 0) + (this.leader ? 1 : 0);
    if (this._kbc?.k !== k) this._kbc = { k, c: configFor({ boss: !!(T.boss || T.bossScale || this.boss || this.giant), turret: T.turret, flying: this.flying || T.flying, heavy: T.heavy, mimic: T.mimic, stone: T.stone, height: T.kbH ?? T.height, elite: this.elite, leader: this.leader, level: this.level, kb: T.kb }) };
    return this._kbc.c;
  }
  kbBusy() { return !!(this.feat || this.mabS || this.stunT > 0 || this.hidden || KB_BUSY.has(this.state)); }
  // null: the switch is off (or this is a copy that only shows the blow); else {fx, why, dist, cfg}
  kbHit(amount, o) {
    if (!KB.on) return null;
    const g = this.g, st = this._kb || (this._kb = { nextOk: -1, n: 0, last: null }), c0 = this.kbConfig();
    const cfg = this._n?.own === false ? { ...c0, move: false } : c0; // (online, a copy: its runner decides and moves it; here the blow only flashes and flinches it, the slide arrives with the monster sync)
    const r = kbDecide(cfg, st, { amount, dot: !!o.dot, dead: this.hp <= 0, now: g.time || 0, busy: this.kbBusy(), push: o.push, noKnock: o.knock === 0 && !o.tick2 && !o.mline, k: o.knock, // (a skill's later lines carry knock: 0 so the old shove came once; here every line is tested on its own, the immunity window keeps them from chaining)
      fam: o.fam || null, fin: !!o.fin, // combat93: the weapon family of a basic blow (js/impact.js: spec 8.2's table)
      basic: !o.skill && !o.dot && !o.tick2 && !o.mline && !o.push, // swing73 (knockback.js NUDGE): a plain blow (online, a runner reads it from the forwarded flags: no skill bit)
      seed: this.netId || this.type + ':' + this.level });
    r.cfg = cfg; st.last = { fx: r.fx, why: r.why, at: g.time || 0, amount, th: cfg.th }; kbCount(r);
    return r;
  }
  kbApply(K, a, heavy, o) {
    const T = this.T, moves = K.fx === 'knockback' || K.fx === 'push' || K.fx === 'nudge';
    if (K.fx === 'none') return;
    // combat93 (spec 8, js/impact.js): poise on every blow (a break staggers it, bosses included unless their body never staggers), the
    // family's push and short hit-stun under the anti-stunlock rule, and the flinch always (the hit must read even when nothing moves)
    const now = this.g.time || 0, IM = this._im || (this._im = { at: [], p: null, max: 0, last: null });
    if (!o.dot && !o.tick2) {
      const P = poiseHit(IM, K.cfg.th, K.cfg.immune, o.amt ?? 0, o.fam && FAMILY[o.fam] ? FAMILY[o.fam].poise : o.skill ? SKILL_POISE : 1, now);
      this.poise = P.p / P.max;
      if (P.broke && !T.noStagger && !this.feat && !this.mabS && this.state !== 'exposed') { this.state = 'stagger'; this.t = K.cfg.immune ? POISE.bossBreak : POISE.breakDur; this.stanceBreak = (this.stanceBreak || 0) + 1; this.flashT = Math.max(this.flashT, .14); this.g.onStanceBreak?.(this); }
    }
    if (K.fx === 'impact') {
      const f = stunFactor(IM, now), d = K.dist * Math.max(f, .35); // (a stun-locked foe still gives a little: the push never quite vanishes)
      const v = kbSpeed(d); this.knock.set(Math.sin(a) * v, 0, Math.cos(a) * v);
      if (f > 0 && !T.noStagger && !this.feat && !this.mabS && this.state === 'chase') { this.state = 'stagger'; this.t = (K.dur ?? .1) * f; }
      if (!T.heavy) this.flinch = heavy ? .32 : .22; else this.flinch = Math.max(this.flinch || 0, .12);
      return;
    }
    if (moves) {
      const v = kbSpeed(K.dist); this.knock.set(Math.sin(a) * v, 0, Math.cos(a) * v);
      this.kbFx(a, K.dist);
      // the beat of recovery: the same short stagger a heavy blow gives (it keeps its target, aggro and cooldowns; a move under way, a noStagger body and a feat are left alone)
      if (!T.noStagger && !this.feat && !this.mabS && (K.fx === 'nudge' ? this.state === 'chase' : KB_RECOVER.has(this.state))) { this.state = 'stagger'; this.t = K.dur ?? K.cfg.dur; } // (a nudge: its own shorter beat, and only a chase is broken: its wind-ups and strikes keep the old rules below)
    }
    if (K.fx === 'poise') this.flashT = Math.max(this.flashT, .14); // a boss: a longer white blink, nothing else
    if (!T.heavy) { if (moves && !o.mline && K.fx !== 'nudge') this.vy = heavy ? 5 : 3.2; this.flinch = heavy || K.fx === 'heavy' || moves ? .32 : .22; }
  }
  // the dust of the slide: a few puffs at the feet; fewer on the low tier, none for reduced motion, and at most KB_DUST a tenth of a second (a mass AoE)
  kbFx(a, dist) {
    const g = this.g; if (!g.hitFx?.scuff || KB_REDUCED()) return;
    const bk = Math.floor((g.time || 0) * 10); if (g._kbDust?.[0] !== bk) g._kbDust = [bk, 0]; if (g._kbDust[1] >= KB_DUST) return; g._kbDust[1]++;
    if (g.hitFx?.scuff) g.hitFx.scuff(this, ['#c4b48c', '#8a7d63', '#e0d4b4'], a); // soft dust sprites (hitfx.js), no cubes
  }
  // the blow's sound: o.snd names an impact kind (bash, crush, magic, water...), else the weapon style;
  // the body's material and the weapon's element are layered in, a crit adds its own ring
  hitSound(o, heavy) {
    const kind = o.snd || (o.shade ? 'spirit' : o.magic ? 'magic' : o.style) || 'blade';
    const mat = this.petT > 0 ? 'stone' : this.T.mat || MAT_OF[this.type] || 'flesh';
    sfx('hit_' + kind, o.crit ? 'crit' : 'hit', { mat, heavy, el: o.el, vol: (kind === 'spirit' ? 1 : 1.4) * LOUD });
    if (o.crit) sfx('hit_crit', null, { vol: LOUD });
  }
  addDot(kind, dps, dur, stacks = 1) {
    if (this.touchR && (this.state === 'idle' || this.state === 'return' || this.state === 'lurk')) { this.state = 'chase'; if (this.ai) this.g.mdb?.ai.alerted(this); } // BETA ONLINE (online/mobs.js): a burn or poison from her side is an attack too
    provoke(this);
    if (this.g.mdb) { const G = this.g.mdb.levelGate(this); if (G.miss || G.mul <= 0) { if (G.miss) this.g.floatAt?.(this.pos, t(L('החטאה', 'MISS')), 'miss', (this.T.height || 2) + .2, MISS_WORD); return; } dps *= G.mul; } // round 33: the level rule (spec 5.1)
    applyDot(this, kind, dps, dur, stacks); // dmg155 (Roy 13.11): the stacks as before; what this adds lands in 4 ticks (dotticks.js)
  }
  slowBy(k, dur) { this.slow = Math.max(this.slow, k); this.slowT = Math.max(this.slowT, dur); }
  petrify(dur) {
    if (this.T.boss) { this.slowBy(.6, dur); return; }
    this.petT = dur; for (const [m] of this.mats) m.material = STONE; for (const [m, mt] of this.faceBits) m.material = stoneDecal(mt); this.state = 'chase';
  }
  die() {
    if (this.dead) return;
    if (this.feat) { const S = this.feat; this.feat = null; S.tele?.kill(); this.rig.root.visible = true; }
    if (this.mabS) this.g.mdb?.abilityEnd(this, true);
    this.dead = true; // (Roy 06.11: SFX.die is gone; sound.js enemyDie plays its own kill groan)
    const g = this.g;
    // a hydra's whelp: where it falls, smaller heads wriggle free
    const Sp = this.T.split;
    if (Sp && !this.boomed) for (let i = 0; i < (Sp.n || 2); i++) {
      const a = Math.random() * Math.PI * 2, x = this.pos.x + Math.sin(a) * 1.2, z = this.pos.z + Math.cos(a) * 1.2;
      if (g.world.collide.blocked(x, z, .3) || g.world.realm?.blocked?.(x, z)) continue;
      try { const e = g.spawnEnemy(Sp.type, x, z, { level: this.level, story: this.story, spawnFx: false }); e.wild = this.wild; e.pack = this.pack; e.ffSpawned = true; e.state = 'chase'; } catch (err) { console.warn('split', err); }
    }
    g.fx.spawn(tmp.set(this.pos.x, this.pos.y + .9, this.pos.z), 22, { colors: [this.T.color, '#2a2440', '#9fe8ff'], speed: 5, life: .9, gravity: -2, spread: 1, size: .07 }); // (v31b, Roy: the death squares half their old size)
    if (!g.corpses?.start(this)) this.remove(); // combat57 (Roy 09.11): a proper death of its body plan (corpse.js); else, as before, gone at once
    this.bar.removeFromParent(); this.bar.material.map.dispose(); this.bar.material.dispose(); this.clearTele(); // (perf158: its HP plate's texture let go, as dispose() does: one more on the card at every kill before)
    if (this._colT) g.ui?.colEnd?.(this._colT); // dmgstick (Roy 19.11): its columns of numbers fade now, not after the lines it still owed (ui.js)
    g.onEnemyKilled?.(this);
  }
  clearTele() { this.lane?.kill(); this.lane = null; this.tele?.kill(); this.tele = null; }
  dispose() { if (this.mabS) this.g.mdb?.abilityEnd(this, true); this.dead = true; if (this.feat) { this.feat.tele?.kill(); this.feat = null; } this.clearTele(); this.remove(); this.bar.removeFromParent(); this.bar.material.map.dispose(); this.bar.material.dispose(); }
}

// ---------------- companion ----------------
export class Ally extends Actor {
  constructor(g, rig, x, z) { super(g, rig, x, z); this.cd = 0; this.atk = -1; this.speed = 5; this.follow = true; this.power = 9; }
  damage() { return false; }
  update(dt) {
    const g = this.g; this.cd = Math.max(0, this.cd - dt);
    let target = null, td = 7;
    for (const e of g.enemies) { if (e.dead || e.mormo || e.hidden || e.state === 'spawn' || e.state === 'idle' || e.state === 'lurk') continue; const d = e.pos.distanceTo(this.pos); if (d < td) { td = d; target = e; } }
    this.anim.moving = false; this.anim.attackT = -1;
    if (this.atk >= 0) {
      this.atk += dt / .4; this.anim.attackT = this.atk; this.anim.combo = 2;
      if (!this.hitDone && this.atk > .45 && this.target && !this.target.dead) {
        this.hitDone = true; if (this.target.pos.distanceTo(this.pos) < 2.8) this.target.damage(this.target.T.mimic ? this.power * 1.5 : this.power * (1 + (g.hero?.level || 1) * .12), this.pos, { magic: this.target.T.mimic, shade: this.shade });
      }
      if (this.atk >= 1) this.atk = -1;
    } else if (target && this.follow && !g.cutscene) {
      this.faceTo(target.pos, .2);
      if (td > 1.9) { const a = angTo(this.pos, target.pos); this.moveBy(Math.sin(a) * this.speed * .8 * dt, Math.cos(a) * this.speed * .8 * dt); this.anim.moving = true; }
      else if (this.cd <= 0) { this.atk = 0; this.hitDone = false; this.target = target; this.cd = 1.3; sfx(this.shade ? 'shade_swing' : 'swing', 'swing'); }
    } else if (this.follow && !this.walkTarget && g.player) {
      const p = g.player.pos; const d = Math.hypot(this.pos.x - p.x, this.pos.z - p.z);
      if (d > 40) { this.pos.set(p.x - Math.sin(g.player.facing) * 2, 0, p.z - Math.cos(g.player.facing) * 2); this.snapGround(); }
      else if (d > 3) { const a = angTo(this.pos, p); const sp = Math.min(this.speed * (d > 6 ? 1.5 : 1), d * 3); this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt); this.facing = lerpAng(this.facing, a, 1 - Math.pow(.8, dt * 60)); this.anim.moving = true; this.anim.speed = d > 6 ? 1.4 : 1; }
    }
    animateRig(this.rig, dt, this.anim); this.sync();
  }
}

// ---------------- harmless animals ----------------
export class Critter extends Actor {
  constructor(g, kind, def, x, z) {
    super(g, def.make(), x, z);
    this.kind = kind; this.def = def; this.animate = def.animate; this.radius = def.radius || .4; this.flying = !!def.fly; this.wade = def.swim ? 99 : .4;
    this.home = new THREE.Vector3(x, 0, z); this.t = Math.random() * 4; this.to = null; this.flee = 0; this.speed = def.speed || 2.4;
    this.facing = Math.random() * 6.28; this.alt = 0;
  }
  update(dt) {
    const g = this.g, p = g.player; this.t -= dt;
    const st = { moving: false, speed: 1, graze: false, fly: this.flying };
    if (p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < (this.def.shy || 4.5) && !this.def.tame) this.flee = 1.6;
    if (this.flee > 0) {
      this.flee -= dt; const a = angTo(p.pos, this.pos);
      this.facing = lerpAng(this.facing, a, 1 - Math.pow(.8, dt * 60)); this.moveBy(Math.sin(a) * this.speed * 2 * dt, Math.cos(a) * this.speed * 2 * dt); st.moving = true; st.speed = 1.8;
      if (this.flying) this.alt = Math.min(4, this.alt + dt * 3);
    } else {
      if (this.t <= 0) { this.t = 2 + Math.random() * 5; const a = Math.random() * 6.28, r = Math.random() * 8; this.to = Math.random() < .5 ? new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r) : null; }
      if (this.to) {
        const d = Math.hypot(this.to.x - this.pos.x, this.to.z - this.pos.z);
        if (d > .3) { const a = angTo(this.pos, this.to); this.facing = lerpAng(this.facing, a, 1 - Math.pow(.9, dt * 60)); if (!this.moveBy(Math.sin(a) * this.speed * .5 * dt, Math.cos(a) * this.speed * .5 * dt)) this.to = null; st.moving = true; st.speed = .5; } else this.to = null;
      } else st.graze = !this.flying;
      if (this.flying && !this.def.perch) this.alt = 2 + Math.sin(g.time + this.home.x) * .6;
      else if (this.flying) this.alt = Math.max(0, this.alt - dt * 2);
    }
    this.pos.y = g.world.ground(this.pos.x, this.pos.z) + (this.flying ? this.alt : 0);
    if (this.def.swim) this.pos.y = Math.max(this.pos.y, (g.world.waterLevel(this.pos.x, this.pos.z) ?? this.pos.y) - .15);
    try { this.animate?.(this.rig, dt, st); } catch { /* critter without animation */ }
    this.sync();
  }
}

// ---------------- pickups ----------------
export class Heart {
  constructor(g, x, z) { this.g = g; this.mesh = makeHeart(); const y = g.world.ground(x, z); this.mesh.position.set(x, y + .8, z); this.base = y; this.t = 0; g.scene.add(this.mesh); this.pos = this.mesh.position; }
  update(dt) {
    this.t += dt; this.mesh.rotation.y += dt * 3; this.mesh.position.y = this.base + .8 + Math.sin(this.t * 4) * .15;
    const p = this.g.player; if (!p) return true;
    if (Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.1) {
      p.hp = p.hp + p.maxHp * .2; this.g.syncHud?.(); audio.sfxPlay('pickup');
      this.g.fx.spawn(this.pos, 10, { color: '#e0354a', speed: 3, life: .5, gravity: -2 });
      this.mesh.removeFromParent(); return false;
    }
    if (this.t > 40) { this.mesh.removeFromParent(); return false; }
    return true;
  }
}
// an item dropped in the world: bobs, glows by rarity, flies to her when she's close
export class Loot {
  // ring: only special finds (gear, weapons, rare things) wear the glowing ring; a drop with no model keeps it so it can be seen
  constructor(g, id, n, x, z, model, color, ring = true) {
    this.g = g; this.id = id; this.n = n; this.t = 0;
    this.root = new THREE.Group(); const y = g.world.ground(x, z); this.base = y;
    if (model) { model.scale.multiplyScalar(.8 * 1.3 * (id === 'drachma' ? 1.1 : 1)); this.root.add(model); this.model = model; } // (v31b, Roy: dropped items 30% bigger; Roy 30.10: the drachmas 10% more on top)
    this.glow = null;
    if (ring || !model) {
      const glow = new THREE.Mesh(new THREE.RingGeometry(.35, .5, 14), new THREE.MeshBasicMaterial({ color: color || '#ffe08a', transparent: true, opacity: .6, depthWrite: false, fog: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = .05; this.glow = glow; this.root.add(glow);
    }
    this.root.position.set(x, y, z); g.scene.add(this.root); this.pos = this.root.position;
    this.vy = 4; this.h = .1;
  }
  update(dt) {
    this.t += dt; const g = this.g, p = g.player;
    this.vy -= 14 * dt; this.h = Math.max(.35, this.h + this.vy * dt);
    if (this.model) { this.model.position.y = this.h + Math.sin(this.t * 3) * .1; this.model.rotation.y += dt * 2; }
    if (this.glow) this.glow.material.opacity = .35 + Math.sin(this.t * 4) * .2;
    if (!p) return true;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.away) { if (d > this.away) this.away = 0; else return this.t <= (this.life || 120) || (this.root.removeFromParent(), false); } // (toss.js: thrown at her feet, it waits until she has stepped away once)
    const room = !g.satchelFits || g.satchelFits(this.id, this.n); // Roy 29.10: a full satchel tab: it is not drawn in and stays on the ground (satchel.js)
    if (!room) { if (this.t > .6 && d < 1.2) g.satchelFullHere?.(this.id); }
    else if (this.t > .6 && d < 5) { /* (Roy 29.10: "you have to stand right on them": drawn in from 5 m, was 3.5) */ this.pos.x += (p.pos.x - this.pos.x) * Math.min(1, dt * 8); this.pos.z += (p.pos.z - this.pos.z) * Math.min(1, dt * 8); this.pos.y = g.world.ground(this.pos.x, this.pos.z); }
    if (room && this.t > .6 && d < 1.3) { g.onLoot?.(this.id, this.n, this); this.root.removeFromParent(); return false; }
    if (this.t > (this.life || 120)) { this.root.removeFromParent(); return false; } // (life: toss.js, a thrown item lies longer)
    return true;
  }
}
export { swingDamage };
