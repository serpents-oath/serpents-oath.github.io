// feel62 (Roy 09.11: "I want the whole combat system to be more fun: improve mechanics / animations / movement"). THE ONE PLACE
// for the numbers of how a basic blow FEELS (Hades / MapleStory / Diablo-style game feel). Pure: no DOM, no three.js, so the
// node tests read the same rules. Every number here is a proposal for Roy to tune; nothing here changes damage, the server's
// checks or who is the authority online (all of it is the local page's look and the local player's own step in).
//
// What the game already had before this pass (kept, only its numbers moved here): the three-press combo with a heavier
// finisher and its pause (entities.js STYLE, atkCd), the input buffer (atkQ / atkBuf: up to two presses queued in a swing),
// the step in on every blow (stepD), the hit-stop (main.js: a slow beat, dt x .16), the white blink on the struck monster,
// the hit sparks and slash arcs (hitfx.js, fx.js), the knockback (knockback.js) and the big-hit flinch (hitreact.js), a
// random pitch per whoosh (audio.js wh_*), a roll that breaks off a swing at any time (Player.update).
// What this pass adds:
//   1. LUNGE / magnetism: with a foe ahead in a cone, the step in of a basic blow closes the gap to it (bounded by LUNGE.max,
//      never closer than LUNGE.stop to its body; the normal movement path Actor.moveBy, so walls, water and slopes stop it and
//      online it is her own position as every step: no new message, inside the server's speed limits).
//   2. SOFT LOCK (mouse aim): a click a little off a foe (within SOFTLOCK.cone of it, in reach) turns the blow onto it.
//   3. RECOIL: every blow that lands (not only the big ones) knocks the struck monster's MODEL back a few cm and tips it, for
//      a fifth of a second, harder for a heavy blow, a crit and the finisher (hitreact.js layer on the rig root: visual only,
//      its position, AI and online sync are untouched).
//   4. CAMERA: the finisher and a crit give a short directional jolt along the blow (main.js g.impact, camhades-safe: the
//      jolt is laid over the camera after the follow), on top of the finisher's old shake.
//   5. The juice switch: pref combatJuice 'full' (default) | 'low' (half) | 'off' (none of 3-4 and none of the player's
//      blow shakes); ?juice=full|low|off overrides it for one page. The hit-stop and the lunge are mechanics (the blows'
//      cadence, catalog.js counts the hit-stop): they stay whatever the switch says. 'Screen shake: off' still kills every
//      shake and jolt as before.
// The attack poses (models.js DRAMA / DRAMA_STYLE) and the idle breathing (models.js BREATH) keep their numbers in models.js.
// swing73 (Roy 10.11: "the movement with the weapon isn't good enough; in MapleStory / MU Online it answers the mouse click better and it
// is a bit longer; the monster needs a bit more KNOCKBACK"): SWING (the click buffer, below; models.js SWING_SHAPE shapes the pose),
// RECOIL raised, and knockback.js NUDGE (a plain blow below the threshold now slides the monster a little, with a short stagger).
import { pref, onPref } from './prefs.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

// ---------------------------------------------------------------- the hit-stop (main.js playerHit; catalog.js STYLE_T counts it)
export const HITSTOP = Object.freeze({ light: .05, heavy: .075, fin: .085, max: .09 }); // s of a slow beat (dt x .16) when a blow lands
export const hitStopFor = (fin, heavy) => Math.min(HITSTOP.max, fin ? HITSTOP.fin : heavy ? HITSTOP.heavy : HITSTOP.light);

// ---------------------------------------------------------------- the step in (entities.js Player.startMove)
export const LUNGE = Object.freeze({
  max: 1.1,     // m, the most a basic blow's step in may grow to when a foe ahead pulls her (a move's own longer step, the spear's 1 m, stays)
  stop: .75,    // m, she stops this far from the foe's body (its radius), as the old step did
  range: 3.4,   // m, a foe further than this (centre to centre) does not pull her
  cos: .64,     // the foe must be within ~50 degrees of where she faces (cos of the half-angle)
});
// how far the step in of one blow goes: base (the style's / move's step, 0 while she walks), foe {dx, dz, d, r} relative to
// her or null, fx/fz where she faces. Never more than LUNGE.max, never into the foe, never negative.
export function lungeDist(base, foe, fx, fz) {
  if (!(base > 0)) return 0; // (walking: her own steps carry her, no step in on top of them; as before)
  if (!foe) return base;
  const along = foe.dx * fx + foe.dz * fz;
  if (along <= foe.d * .5) return base; // (not ahead: the old rule, nothing to cut)
  const gap = Math.max(0, foe.d - (foe.r || .5) - LUNGE.stop);
  if (along >= foe.d * LUNGE.cos && foe.d <= LUNGE.range) return Math.min(Math.max(LUNGE.max, base), gap); // pulled to it: the gap closed, up to the cap
  return Math.min(base, gap); // ahead but off the cone: the old cut only
}

// ---------------------------------------------------------------- combat1201 (Roy 01.12)
// SNAP ("the blows themselves (the animation) should be faster; the attack speed, the gap between blows, stays the same"): a basic
// melee blow's MOVE (entities.js startMove atkDur: the keyed motion, its hit frames, its step in) plays in SNAP.k of the time
// between blows; the time between blows (atkGapT, catalog.js blowGap) is untouched, so she holds the end of the blow for the rest
// of the gap and the cadence, the hits per second and the damage are exactly what they were. The hit lands on the keyed strike as
// before (the hit frames are fractions of the move). Bows and the mage's orbs (ranged styles, the basic spell online) keep theirs.
// The charged strike keeps its own length. Campaign and online alike (shared code).
export const SNAP = Object.freeze({ k: .68 });
// DASH (campaign only: "the attack animation a bit more dramatic, and the character advances a bit with every attack, like a mini
// dash"): the step in of every basic melee blow grows to DASH.stand m standing (DASH.walk on the move, where her own steps used to
// carry her alone), on the same path as before (Actor.moveBy: walls, slopes and the edge stop it; lungeDist still stops her short of
// a foe ahead), and is done by the strike (stepEnd: the last hit + DASH.end of the move). Never into deep water (DASH.wet m: the old
// step instead). drama: the campaign's blow is played DASH.drama x bigger (models.js DRAMA extra and BODY_SWING). Online: none of it.
export const DASH = Object.freeze({ stand: .85, walk: .45, end: .05, wet: .35, drama: 1.3 });

// ---------------------------------------------------------------- the soft lock (mouse aim, entities.js Player.startMove)
export const SOFTLOCK = Object.freeze({ cone: 26 * Math.PI / 180, reach: 1.4 }); // a foe within 26 degrees of the aim and (weapon reach + 1.4 m) takes the blow
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// from {x,z}, aim angle a (atan2(dx, dz)), foes [{pos, radius, dead...}], reach m -> the angle to face (a itself when none)
export function softLock(from, a, foes, reach) {
  let best = null, bs = Infinity;
  for (const e of foes) {
    if (!e || e.dead || e.state === 'spawn' || e.hidden || e.noAim || e.peaceful) continue;
    const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz);
    if (d < .05 || d > reach + SOFTLOCK.reach + hitR(e)) continue;
    const da = Math.abs(wrap(Math.atan2(dx, dz) - a)), cone = SOFTLOCK.cone + Math.atan2(hitR(e), Math.max(d, .5)) * .5;
    if (da > cone) continue;
    const s = da * 2 + d * .15; if (s < bs) { bs = s; best = Math.atan2(dx, dz); }
  }
  return best ?? a;
}

// ---------------------------------------------------------------- the struck monster's recoil (hitreact.js, visual only)
export const RECOIL = Object.freeze({
  dur: .2,        // s, the whole knock-and-return
  rise: .18,      // share of dur spent going back (the rest: easing home)
  light: .14,     // m, a plain blow (swing73: was .09)
  heavy: .2,      // m, a heavy blow (the great weapons, the finisher's heavy hits) (swing73: was .17)
  fin: .26,       // m, the combo's finisher / the charged strike (swing73: was .24)
  crit: .07,      // m, added on a crit
  tilt: .9,       // rad of tip per metre of push (so .1 m tips ~5 degrees)
  bossK: .35,     // a boss / giant moves this share
  sizeRef: 1.9,   // m: a monster taller than this moves less (by height / sizeRef)
});
export function recoilDist(o = {}) {
  const base = o.fin ? RECOIL.fin : o.heavy ? RECOIL.heavy : RECOIL.light;
  return base + (o.crit ? RECOIL.crit : 0);
}

// ---------------------------------------------------------------- the click buffer (entities.js Player.update, swing73)
// A click while a blow plays (or in the pause after the combo's finisher) is kept until the moment the next blow may start, plus buf seconds:
// it used to be kept .35 s past the end of the move, shorter than the finisher's own pause (.47 s at the v38 + combat57 cadence), so a
// click in the finisher's last frames or early in its pause was dropped and she stood still (MapleStory keeps it). The cadence is unchanged:
// a buffered click still waits for chainAt / the pause (catalog.js comboTime counts exactly those).
export const SWING = Object.freeze({ buf: .4 });

// ---------------------------------------------------------------- the camera (main.js: g.impact jolt, g.shake)
export const CAM = Object.freeze({
  finShake: .2,   // the finisher's shake (as before)
  finJolt: .09,   // a directional jolt along the blow on the finisher
  critJolt: .06,  // ... and on a crit (the bigger of the two when both)
});

// ---------------------------------------------------------------- the switch
export const JUICE_LEVELS = Object.freeze({ full: 1, low: .5, off: 0 });
const qv = (() => { try { return new URLSearchParams(globalThis.location?.search || '').get('juice'); } catch { return null; } })();
const qLevel = qv in JUICE_LEVELS ? qv : null;
export const JUICE = { level: qLevel || (() => { try { return pref('combatJuice'); } catch { return 'full'; } })() || 'full' };
try { onPref((k, v) => { if (k === 'combatJuice' && !qLevel) JUICE.level = v; }); } catch { /* no prefs: the page's own value stays */ }
export const juiceK = () => JUICE_LEVELS[JUICE.level] ?? 1;
