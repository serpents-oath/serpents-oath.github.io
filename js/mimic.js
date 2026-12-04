// THE COWARDLY MIMIC (Roy 19.11, spec refs/mimic_rope_chase/SerpentsOath_Cowardly_Mimic_*_v2: "a treasure chest grows two
// tiny legs, eyes and teeth, realizes a hero wants to open it, panics and flees"). A behavioural VARIANT of the game's own
// chests, not a second treasure system: no chest of its own, no loot of its own, no new save domain.
//   * Which chests: the cave chests (interiors.js openCaveChest) and the open world's chests (poi.js chestApi g.addChest)
//     that are not a quest's, a story's, hidden, scripted (onOpen) or Damalis' den. A boss cave's chest only once the cave
//     is completed (its rope down). One roll per chest INSTANCE, fixed: a hash of the instance id (`cave:<id>` campaign,
//     `cave:<id>:<cycle>` online, `chest:<id>` in the open world) under MIMIC.chance (30%). Nothing ticks for a chest
//     that is not running away: the roll happens when she tries to open it, the module runs only while a chase is on.
//   * A cave with its exit rope down (realm.ropeDown, the real rope interiors.js lowers when the cave is cleared): the
//     chest runs to THAT rope, grabs it, climbs it and is gone up the shaft; she follows with the rope's own "Climb out"
//     (Interiors.autoLeave, unchanged), and outside, by the cave's mouth where the game puts her (the cave's def x/z), it
//     peeks out and runs a short way. Otherwise a short ground chase where it stands.
//   * Caught (the interact key, within MIMIC.catchR): it surrenders and the chest's OWN loot code pays, once
//     (interiors.js payCaveChest / poi.js chestApi give: the same items, flags and autosave as an ordinary open).
//   * Never lost: timed out, she died, left, the feature was turned off, the handoff failed: either it sits down where it
//     gave up as the same chest (on her side, while she is near) or the original chest stands at its own spot again, shut
//     and full, and opens the ordinary way. g.flags['mimic_<instance>'] = 'r' keeps that across saves (a reload never rolls
//     it again: the next open is the ordinary one). Only one of the two is ever claimable.
// Off by default (the spec's config: enabled_by_default false). ?mimic=1 turns it on, ?mimic=0 off; g.mimic.setEnabled(on)
// at run time (off in the middle of a chase: the chase resolves safely).
// Cost (PERFORMANCE_RULES.md): zero while no chase is on (no updater, nothing in the scene). One chase: the chest model
// (props.js makeChest, baked) plus a face, teeth and two legs, each baked to one mesh; the legs cast no shadow; ~8 Hz
// steering decisions, a few transforms a frame, no allocations in the frame.
import * as THREE from './three.module.min.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { audio } from './audio.js';
import { box, cone } from './models.js';
import * as P from './props.js';
import { SPRINT_K } from './entities.js';
import { stillDirty } from './stillgroups.js';

// the spec's numbers (SerpentsOath_Cowardly_Mimic_Config_v2.json), in ms and metres
export const MIMIC = {
  enabled: true, chance: .3, // (Roy 19.11 asked for the Mimic in the game: on for everyone; ?mimic=0 turns it off)
  revealMs: 900, groundMs: 22000, burstMs: 1200, hideMs: [1000, 1600], captureMs: 650, catchR: 2, speedK: .72, aiHz: 8,
  caveMs: 65000, climbMs: 1350, arriveGraceMs: 12000, maxTransitMs: 25000,
  maxActive: 1, leash: 22, recoverR: 90,
};
const QS = (() => { try { return new URLSearchParams(location.search).get('mimic'); } catch { return null; } })();
let RUNTIME = null; // g.mimic.setEnabled
export const mimicOn = () => (RUNTIME != null ? RUNTIME : QS === '1' ? true : QS === '0' ? false : MIMIC.enabled);

// one roll per chest instance, fixed: FNV-1a with a final mix, mapped to [0, 1). Every page computes the same answer.
export function mimicUnit(id) {
  let h = 2166136261;
  const s = 'mimic|' + id;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const mimicRoll = (id) => mimicUnit(id) < MIMIC.chance;

const TX = {
  catch: L('תפוס את המימיק!', 'Catch the Mimic!'),
  success: L('תפסת את המימיק הפחדן!', 'You caught the Cowardly Mimic!'),
  gaveUp: L('המימיק ויתר. האוצר שלך עדיין כאן.', 'The Mimic gave up. Your treasure is still here.'),
  rope: L('המימיק מטפס החוצה! מהר, אחריו!', 'The Mimic is climbing out! Follow it!'),
  outside: L('הוא ברח מהמערה — תפוס אותו!', 'It escaped the cave — catch it!'),
  back: L('המימיק חמק בחזרה למקומו. האוצר מחכה שם.', 'The Mimic slipped back to its spot. Your treasure waits there.'),
  open: L('לפתוח', 'Open'),
};
const BARKS = [L('לא!', 'NOPE!'), L('לא היום!', 'NOT TODAY!'), L('זה הזהב שלי!', "THAT'S MY GOLD!")];
const S = { REVEAL: 'reveal', FLEE: 'flee', HIDE: 'hide', APPROACH: 'approach_exit_rope', CLIMB: 'climb_exit_rope', WAIT: 'wait_for_player_follow',
  HANDOFF: 'cave_exit_handoff', OUTSIDE: 'outside_flee', GIVEUP: 'give_up', CAPTURED: 'captured', RECOVERABLE: 'recoverable', CLAIMED: 'claimed', CLEANUP: 'cleanup' };
const CATCHABLE = new Set([S.FLEE, S.HIDE, S.APPROACH, S.OUTSIDE]);

// ------------------------------------------------------------------ the model: the game's own chest, with a face and legs
const BAND = { common: '#a8692e', rare: '#7fa8d8', epic: '#a77ad8', legendary: '#f2b630' }; // (props.js makeChest's band colours)
const LEG_H = .24, H = .6, D = .72;
const ACTORS = new Map(); // one per rarity, built once and reused (pooled)
function buildActor(rarity) {
  const p = P.makeChest(rarity); // props.js: the same model and materials as every chest in the game
  if (p.ring) p.ring.visible = false; if (p.sparkles) p.sparkles.visible = false;
  const band = BAND[p.rarity] || BAND.common, NS = { noShadow: true }, WB = { basic: true, noShadow: true };
  // the eyes in the lid's seam (on its front lip, between the bands and the lock), worried brows, pupils looking down
  const face = new THREE.Group(); face.position.set(0, .085, .69); face.rotation.x = -.42; face.userData.dynamic = true; p.lid.add(face);
  for (const sx of [-1, 1]) {
    box(face, .16, .13, .04, '#f4ecd8', sx * .19, 0, 0, WB);
    box(face, .07, .08, .02, '#120e0c', sx * .175, -.015, .025, WB);
    const b = box(face, .15, .025, .02, '#2a1a10', sx * .19, .085, .02, WB); b.rotation.z = sx * -.32;
  }
  P.bake(face);
  // little tooth triangles under the lid's front edge: inside the chest while it is shut, a grin as the lid lifts
  const teeth = new THREE.Group(); teeth.userData.dynamic = true; p.lid.add(teeth);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const c = cone(teeth, .032, .075, '#f6f0e0', sx * (.15 + i * .1), -.03, D - .06, 4, WB); c.rotation.x = Math.PI; }
  P.bake(teeth);
  // two comically small legs (bronze shins, dark wooden feet), no shadow of their own
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * .27, LEG_H, 0); leg.userData.dynamic = true; p.root.add(leg);
    box(leg, .085, LEG_H, .085, band, 0, -LEG_H / 2, 0, NS);
    box(leg, .15, .06, .22, '#3a2618', 0, -LEG_H + .03, .045, NS);
    P.bake(leg); legs.push(leg);
  }
  const A = { p, root: p.root, body: p.body, lid: p.lid, face, teeth, legs };
  p.root.userData.mimic = true;
  return A;
}
function actorFor(rarity) { let a = ACTORS.get(rarity); if (!a) ACTORS.set(rarity, (a = buildActor(rarity))); return a; }
function resetActor(a) {
  a.root.position.set(0, 0, 0); a.root.rotation.set(0, 0, 0); a.root.visible = true;
  a.body.position.set(0, 0, 0); a.body.rotation.set(0, 0, 0); a.body.scale.set(1, 1, 1);
  a.lid.rotation.set(0, 0, 0); a.face.scale.set(1, .05, 1); a.teeth.visible = true;
  for (const l of a.legs) { l.scale.set(1, .01, 1); l.rotation.set(0, 0, 0); l.visible = true; }
  a.p.opened = false; a.p.shaft.visible = false; a.p.body.scale.set(1, 1, 1);
}

// ------------------------------------------------------------------ the module
const _v = new THREE.Vector3();
const BODY = { g: null, wade: .45, climb: 1.2 }; // how it walks (overworld.js walkable/step): no deep water, no cliffs
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k * k * (3 - 2 * k);

export function installMimic(g) {
  BODY.g = g;
  const M = g.mimic = {
    A: null, stats: { reveals: 0, claims: 0, recovers: 0, rolls: 0 }, log: [],
    on: mimicOn, roll: mimicRoll, unit: mimicUnit, S, CFG: MIMIC,
    setEnabled(on) { RUNTIME = on == null ? null : !!on; if (RUNTIME) warm(); },
    get state() { return M.A?.state || null; },
    holds: (id) => !!M.A && M.A.id === id,
  };
  const log = (s) => { M.log.push(s); if (M.log.length > 40) M.log.shift(); };
  // build the models before they are needed (no hitch at the reveal): only when the feature is on
  function warm() { const go = () => { for (const r of ['common', 'rare', 'legendary']) actorFor(r); }; if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500); }
  if (mimicOn()) warm();

  // the instance's saved state: 'r' while a chase is unresolved (a reload makes the next open the ordinary one)
  const FK = (id) => 'mimic_' + id;
  const pending = (id) => g.flags?.[FK(id)] === 'r';

  // ---------------------------------------------------------------- the two doors in (the chests' own open functions call these)
  // a cave chest (interiors.js openCaveChest, after its own guard check): true when the Mimic takes this open over
  M.caveChest = ({ R, def, lv, pay }) => {
    const id = 'cave:' + def.id + (R.ep != null ? ':' + R.ep : '');
    if (pending(id)) { delete g.flags[FK(id)]; return false; } // (an earlier chase left it recoverable: this open is the ordinary one)
    if (M.A) return M.A.id === id; // (its own chase in progress: nothing pays; another chest: the cap, it opens normally)
    if (!mimicOn() || def.den || (g.caveHolds || []).some((h) => h(R, def))) return false;
    if (def.bossCave && !R.ropeDown) return false; // (a boss cave's reward waits only once the cave is completed and its rope is down)
    M.stats.rolls++; if (!def.mimicDen && !mimicRoll(id)) return false; // (Roy 03.12, campaign: the Mimic's own cave always runs, campgear.js)
    // older cycles' unresolved marks of this cave go (online: each cycle is a new chest)
    for (const k of Object.keys(g.flags)) if (k.startsWith('mimic_cave:' + def.id + ':') && k !== FK(id)) delete g.flags[k];
    const c = R.chest; c.root.updateMatrixWorld(true); c.root.getWorldPosition(_v);
    const rope = R.rope ? R.rope.getWorldPosition(new THREE.Vector3()) : null;
    begin({
      id, rarity: c.rarity, x: _v.x, z: _v.z, ry: c.root.rotation.y, realm: R,
      cave: { R, def, rope, ropeOK: () => !!(R.ropeDown && R.rope?.visible && g.world.realm === R), exit: { x: def.x, z: def.z } },
      away: (on) => { c.mimicAway = on; c.root.visible = !on; if (!on && !c.opened) P.resetChest(c); },
      shown: () => { c.mimicAway = false; c.root.visible = true; },
      looted: () => c.opened,
      claim: (at) => { if (c.opened) return false; c.opened = true; c.lid.rotation.x = c.openAngle; pay(at); return true; },
    });
    return true;
  };
  // an open-world chest (poi.js chestApi openIt, after its own lock check)
  M.groundChest = (c, give) => {
    const id = 'chest:' + c.id;
    if (pending(id)) { delete g.flags[FK(id)]; return false; }
    if (M.A) return M.A.id === id;
    if (!mimicOn() || c.quest || c.kind || c.hidden || c.onOpen || String(c.id).startsWith('q_') || !(c.items && c.items.length) || g.world.realm) return false;
    M.stats.rolls++; if (!mimicRoll(id)) return false;
    begin({
      id, rarity: c.rarity, x: c.x, z: c.z, ry: c.prop?.root.rotation.y || 0, realm: null, cave: null,
      away: (on) => { c.mimicAway = on; if (c.prop) { c.prop.root.visible = !on && (!c.hidden || c.revealed || c.opened); stillDirty(c.prop.root); } },
      shown: () => { c.mimicAway = false; if (c.prop) { c.prop.root.visible = true; if (c.opened) { c.prop.lid.rotation.x = c.prop.openAngle; c.prop.opened = true; } stillDirty(c.prop.root); } },
      looted: () => c.opened,
      claim: () => { if (c.opened) return false; give(); return true; },
    });
    return true;
  };

  // ---------------------------------------------------------------- one chase
  function begin(o) {
    const a = actorFor(o.rarity || 'common'); resetActor(a);
    const A = M.A = { ...o, a, state: S.REVEAL, t: 0, left: o.cave ? MIMIC.caveMs : MIMIC.groundMs, transit: 0, ai: 0, stuck: 0,
      pos: { x: o.x, z: o.z }, home: { x: o.x, z: o.z }, y: g.world.ground(o.x, o.z), face: o.ry, dx: 0, dz: 1, sp: 0, phase: 0,
      seed: mimicUnit(o.id + ':s') * 10, tripAt: .38 + mimicUnit(o.id + ':t') * .1, hideAt: .62, hideMs: MIMIC.hideMs[0] + mimicUnit(o.id + ':h') * (MIMIC.hideMs[1] - MIMIC.hideMs[0]),
      tripped: false, hid: false, route: 'ground', claimed: false, it: null, upd: null };
    g.flags[FK(A.id)] = 'r'; A.away(true);
    a.root.position.set(A.pos.x, A.y, A.pos.z); a.root.rotation.y = A.face;
    g.scene.add(a.root);
    M.stats.reveals++; log('reveal ' + A.id);
    audio.sfxPlay('chest');
    const bark = BARKS[Math.floor(mimicUnit(A.id + ':b') * BARKS.length)];
    g.floatAt?.(a.root.position, t(bark), 'miss', 1.6);
    A.it = g.addInteract({ pos: A.pos, r: MIMIC.catchR, h: 1.3, label: TX.catch, cond: () => catchable(A), onUse: () => tryCatch(A) });
    A.upd = { fn: (dt) => tick(A, dt) }; g.updaters.push(A.upd);
    g.autosave?.();
  }
  const playerOk = () => g.player && !g.player.dead && g.state === 'play';
  function catchable(A) {
    if (M.A !== A || !playerOk() || g.cutscene || g.interiors?.busy) return false;
    if (A.state === S.RECOVERABLE) return true;
    return CATCHABLE.has(A.state) && A.a.root.visible && (A.realm ? g.world.realm === A.realm : !g.world.realm);
  }
  function tryCatch(A) {
    if (!catchable(A)) return;
    const p = g.player.pos; if (Math.hypot(p.x - A.pos.x, p.z - A.pos.z) > MIMIC.catchR + .4) return; // (authorized proximity, also for a click)
    A.recOpen = A.state === S.RECOVERABLE; // (a chest that gave up opens at once, no surrender beat)
    set(A, S.CAPTURED); g.removeInteract(A.it); A.it = null;
    audio.sfxPlay('dodge');
  }
  function set(A, s) { A.state = s; A.t = 0; log(s + ' ' + A.id); }
  // the chest's own loot, once
  function pay(A) {
    if (A.claimed) return false; A.claimed = true;
    _v.set(A.pos.x, A.y + .2, A.pos.z);
    const ok = A.claim(_v);
    delete g.flags[FK(A.id)];
    if (ok) { M.stats.claims++; g.ui?.toast?.(t(TX.success), 3600); g.fx?.spawn?.(_v.set(A.pos.x, A.y + .8, A.pos.z), 14, { colors: ['#ffd76a', '#fff2c0'], speed: 3, life: 1, gravity: 3, spread: .8, size: .14 }); }
    g.autosave?.();
    return ok;
  }
  // the original chest at its own spot again, shut and full (opens the ordinary way: the flag says so)
  function restore(A, msg) {
    if (M.A !== A) return;
    if (!A.claimed) { A.away(false); M.stats.recovers++; if (msg) g.ui?.toast?.(t(msg), 4200); }
    else A.shown?.();
    end(A);
  }
  function end(A) {
    if (A.it) g.removeInteract(A.it); A.it = null;
    A.a.root.removeFromParent(); A.a.p.shaft.visible = false;
    if (A.upd) { const i = g.updaters.indexOf(A.upd); if (i >= 0) g.updaters.splice(i, 1); }
    if (M.A === A) M.A = null;
    log('end ' + A.id);
  }
  // her party may be elsewhere; the rules are the chest's: one chase per player, the cap above makes it one in all
  function sameSide(A) { return A.realm ? g.world.realm === A.realm : !g.world.realm; }

  // ---------------------------------------------------------------- the frame (only while a chase is on)
  function tick(A, dt) {
    if (M.A !== A) return false;
    const ms = dt * 1000; A.t += ms;
    const a = A.a, p = g.player;
    // safety first: off, back to the title, dead: the chest is put back
    if (g.state !== 'play' || !p) { restore(A, null); return false; }
    if (!mimicOn() && !A.claimed && A.state !== S.CAPTURED && A.state !== S.RECOVERABLE) { restore(A, sameSide(A) ? TX.gaveUp : null); return false; }
    if (p.dead && !A.claimed && A.state !== S.CAPTURED) { restore(A, null); return false; }
    const transit = !!(g.interiors?.busy || g.cutscene);
    const counting = A.state !== S.REVEAL && A.state !== S.CAPTURED && A.state !== S.CLAIMED && A.state !== S.RECOVERABLE && A.state !== S.GIVEUP;
    if (counting && !transit) A.left -= ms;
    if (transit && counting) { A.transit += ms; if (A.transit > MIMIC.maxTransitMs) { restore(A, null); return false; } } else A.transit = 0;
    switch (A.state) {
      case S.REVEAL: {
        if (!sameSide(A)) { restore(A, null); return false; }
        poseReveal(A, A.t / MIMIC.revealMs, dt);
        if (A.t >= MIMIC.revealMs) {
          const C = A.cave;
          if (C && C.rope && C.ropeOK() && Number.isFinite(C.exit.x) && Number.isFinite(C.exit.z)) { A.route = 'rope'; set(A, S.APPROACH); }
          else { A.route = 'ground'; set(A, S.FLEE); A.left = MIMIC.groundMs; }
          A.win = A.left;
          g.ui?.toast?.(t(TX.catch), 2400);
        }
        break;
      }
      case S.FLEE: case S.HIDE: case S.OUTSIDE: {
        if (!sameSide(A)) { restore(A, A.state === S.OUTSIDE ? null : TX.back); return false; }
        if (A.left <= 0) { set(A, S.GIVEUP); break; }
        if (A.state === S.OUTSIDE && A.t < 700) { poseEmerge(A, A.t / 700); break; }
        const k = 1 - A.left / (A.win || MIMIC.groundMs);
        if (A.state === S.HIDE) { poseHide(A, A.t); if (A.t > A.hideMs) { set(A, A.back || S.FLEE); A.t = 700 + MIMIC.burstMs; } break; }
        if (!A.tripped && k > A.tripAt) { A.tripped = true; A.trip = 900; }
        if (A.trip > 0) { A.trip -= ms; poseTrip(A, 1 - A.trip / 900); break; }
        if (!A.hid && k > A.hideAt) { A.hid = true; const s0 = A.state; set(A, S.HIDE); A.back = s0; break; }
        const burst = A.state === S.FLEE ? A.t < MIMIC.burstMs : A.t < 700 + MIMIC.burstMs;
        run(A, dt, burst ? .95 : MIMIC.speedK, null);
        break;
      }
      case S.APPROACH: {
        const C = A.cave;
        if (!sameSide(A)) { restore(A, TX.back); return false; }
        if (!C.ropeOK()) { A.route = 'ground'; set(A, S.FLEE); A.left = A.win = MIMIC.groundMs; break; } // (the rope went: a ground chase, never an invented rope)
        const ra = angTo(C.rope, A.pos), tx = C.rope.x + Math.sin(ra) * .5, tz = C.rope.z + Math.cos(ra) * .5;
        const d = Math.hypot(tx - A.pos.x, tz - A.pos.z);
        if (d < .35) { A.pos.x = tx; A.pos.z = tz; set(A, S.CLIMB); g.ui?.toast?.(t(TX.rope), 3600); audio.sfxPlay('step'); break; }
        const moved = run(A, dt, A.t < MIMIC.burstMs ? .95 : MIMIC.speedK, { x: tx, z: tz });
        if (!moved) { A.stuck += ms; if (A.stuck > 2500) { A.route = 'ground'; set(A, S.FLEE); A.left = A.win = MIMIC.groundMs; } } else A.stuck = 0;
        break;
      }
      case S.CLIMB: {
        if (!sameSide(A)) { set(A, S.WAIT); a.root.visible = false; break; } // (she followed already)
        const grab = 350, k = (A.t - grab) / MIMIC.climbMs;
        poseClimb(A, A.t < grab ? -1 : k);
        if (A.t >= grab + MIMIC.climbMs + 250) { a.root.visible = false; set(A, S.WAIT); }
        break;
      }
      case S.WAIT: case S.HANDOFF: {
        const C = A.cave;
        if (g.world.realm === A.realm) {
          if (A.left <= 0) { restore(A, TX.gaveUp); return false; } // (she never followed: the chest stands at its spot in the cave, on her side)
          if (!C.ropeOK()) { restore(A, TX.back); return false; }
          break;
        }
        // she is out (by the rope, or the mouth: both put her at the cave's mouth) or on her way
        if (transit) { if (A.state !== S.HANDOFF) set(A, S.HANDOFF); A.t = 0; break; } // (her real exit: loading, the clock paused)
        if (g.world.realm || Math.hypot(p.pos.x - C.exit.x, p.pos.z - C.exit.z) > 25) { restore(A, null); return false; } // (somewhere else: the claim stays with the cave chest)
        if (A.state !== S.HANDOFF) { set(A, S.HANDOFF); break; }
        if (A.t < 600) break; // (not while she is still arriving)
        // the handoff: the same chest id, the same claim, by the real exit she arrived at
        A.realm = null; A.left = Math.max(A.left, MIMIC.arriveGraceMs);
        const f = p.facing || 0, q = g.dropSpot ? g.dropSpot(C.exit.x + Math.sin(f) * 5, C.exit.z + Math.cos(f) * 5, 1.1) : { x: C.exit.x + Math.sin(f) * 5, z: C.exit.z + Math.cos(f) * 5 };
        A.pos.x = q.x; A.pos.z = q.z; A.home.x = q.x; A.home.z = q.z; A.y = g.world.ground(q.x, q.z);
        A.face = Math.atan2(p.pos.x - q.x, p.pos.z - q.z); A.tripped = false; A.hid = false; A.tripAt = .3; A.hideAt = .55;
        resetActor(a); a.face.scale.y = 1; for (const l of a.legs) l.scale.y = 1; a.body.position.y = LEG_H;
        a.root.position.set(q.x, A.y, q.z); a.root.rotation.y = A.face; g.scene.add(a.root);
        set(A, S.OUTSIDE); A.win = A.left; g.ui?.toast?.(t(TX.outside), 3600);
        break;
      }
      case S.GIVEUP: {
        poseGiveUp(A, A.t / 900);
        if (A.t >= 900) {
          set(A, S.RECOVERABLE);
          if (A.it) { A.it.label = TX.open; } else A.it = g.addInteract({ pos: A.pos, r: 2.3, h: 1.3, label: TX.open, cond: () => catchable(A), onUse: () => tryCatch(A) });
          A.it.label = TX.open; A.it.r = 2.3;
          g.ui?.toast?.(t(TX.gaveUp), 4200);
        }
        break;
      }
      case S.RECOVERABLE: {
        // the same chest where it sat down; she went far, or into another place: it is back at its own spot
        if (!sameSide(A) || Math.hypot(p.pos.x - A.pos.x, p.pos.z - A.pos.z) > MIMIC.recoverR) { restore(A, null); return false; }
        if (A.t > 3000 && !A.still) { A.still = true; } // (a still chest: stillgroups.js may freeze it, stillDirty when it moves)
        break;
      }
      case S.CAPTURED: {
        const wasRec = A.recOpen;
        if (A.t < MIMIC.captureMs && !wasRec) { poseSurrender(A, A.t / MIMIC.captureMs); break; }
        if (!A.opening) {
          A.opening = true; stillDirty(a.root);
          a.lid.rotation.x = 0; a.teeth.visible = false; a.face.scale.y = .25;
          P.openChest(a.p).then(() => { if (M.A === A) { pay(A); set(A, S.CLAIMED); } });
        }
        break;
      }
      case S.CLAIMED: {
        if (A.t > 4000 || !sameSide(A) || Math.hypot(p.pos.x - A.pos.x, p.pos.z - A.pos.z) > 40) {
          g.fx?.spawn?.(_v.set(A.pos.x, A.y + .4, A.pos.z), 10, { colors: ['#b8a888', '#8a7a62'], speed: 2, life: .8, gravity: 1, spread: .6, size: .16 });
          A.shown?.(); end(A); return false;
        }
        break;
      }
    }
    if (A.state !== S.CLAIMED && A.state !== S.RECOVERABLE) { a.root.position.set(A.pos.x, A.y + (a.root.userData.dy || 0), A.pos.z); a.root.rotation.y = A.face; }
    return true;
  }
  // ---------------------------------------------------------------- moving: the game's own walking rules (overworld.js step)
  function angTo(a, b) { return Math.atan2(b.x - a.x, b.z - a.z); }
  // returns whether it moved; target null: away from her (zigzag, a look back, held near home)
  function run(A, dt, speedK, target) {
    const p = g.player.pos;
    A.ai += dt;
    if (A.ai >= 1 / MIMIC.aiHz) { // decisions at ~8 Hz
      A.ai = 0;
      let ax, az;
      if (target) { ax = target.x - A.pos.x; az = target.z - A.pos.z; }
      else {
        ax = A.pos.x - p.x; az = A.pos.z - p.z;
        const hx = A.home.x - A.pos.x, hz = A.home.z - A.pos.z, hd = Math.hypot(hx, hz);
        const d0 = Math.hypot(ax, az) || 1; ax /= d0; az /= d0;
        if (hd > MIMIC.leash) { const k = clamp((hd - MIMIC.leash) / 6, 0, 1); ax = ax * (1 - k) + hx / hd * k * 1.4; az = az * (1 - k) + hz / hd * k * 1.4; }
        const zz = Math.sin(A.t * .0026 + A.seed) * .55, c = Math.cos(zz), s = Math.sin(zz);
        const rx = ax * c - az * s, rz = ax * s + az * c; ax = rx; az = rz;
      }
      const l = Math.hypot(ax, az) || 1; A.dx = ax / l; A.dz = az / l;
    }
    const pl = g.player, v = (pl.speed || 5) * (pl.speedK || 1) * SPRINT_K * speedK;
    const W = g.world, step = v * dt;
    let moved = false;
    for (const turn of [0, .9, -.9, 1.8, -1.8]) {
      const c = Math.cos(turn), s = Math.sin(turn), dx = (A.dx * c - A.dz * s) * step, dz = (A.dx * s + A.dz * c) * step;
      const q = W.step(BODY, A.pos.x, A.pos.z, dx, dz);
      if (q && (Math.abs(q.x - A.pos.x) + Math.abs(q.z - A.pos.z)) > step * .25) {
        A.pos.x = q.x; A.pos.z = q.z; W.collide?.resolve?.(A.pos, .42, false);
        if (turn) { A.dx = Math.cos(turn) * A.dx - Math.sin(turn) * A.dz; A.dz = Math.sin(turn) * A.dx + Math.cos(turn) * A.dz; const l = Math.hypot(A.dx, A.dz) || 1; A.dx /= l; A.dz /= l; }
        moved = true; break;
      }
    }
    A.y = W.ground(A.pos.x, A.pos.z);
    // facing: where it runs; now and then a look back at her
    const want = Math.atan2(A.dx, A.dz), look = !target && Math.sin(A.t * .0011 + A.seed * 3) > .93;
    const goal = look ? Math.atan2(p.x - A.pos.x, p.z - A.pos.z) : want;
    let df = goal - A.face; df = Math.atan2(Math.sin(df), Math.cos(df)); A.face += df * Math.min(1, dt * (look ? 9 : 12));
    if (!moved) { poseHide(A, A.t); return false; } // (cornered: it shivers where it is and is easy to catch)
    A.phase += step * 5.2;
    poseRun(A, A.phase, speedK > .9);
    return true;
  }

  // ---------------------------------------------------------------- poses (cheap transforms on the few parts)
  function legsOut(a, k) { for (const l of a.legs) l.scale.y = Math.max(.01, k); a.body.position.y = LEG_H * k; }
  function poseReveal(A, k, dt) {
    const a = A.a;
    const tw = k < .3 ? Math.sin(k * 90) * .08 * (1 - k / .3) : 0; // the lid twitches
    a.lid.rotation.x = -tw - (k > .3 && k < .6 ? Math.sin((k - .3) / .3 * Math.PI) * .38 : 0); // a flash of teeth
    a.face.scale.y = k < .15 ? .05 : Math.min(1, .05 + (k - .15) / .08); // the eyes snap wide
    const lk = clamp((k - .45) / .15, 0, 1); legsOut(a, ease(lk)); // two little feet pop out
    if (k > .6 && k < .62 && !A.stomp) { A.stomp = true; audio.sfxPlay('step'); }
    // a springy hop backwards, away from her
    const hk = clamp((k - .65) / .35, 0, 1), up = Math.sin(hk * Math.PI) * .45;
    a.body.scale.set(1 + (hk < .15 ? .12 : 0), hk < .15 ? .85 : 1 + up * .25, 1);
    a.root.userData.dy = up;
    if (hk > 0 && hk < 1) { // ~1.1 m back over the hop, by the game's walking rules
      const p = g.player.pos, bx = A.pos.x - p.x, bz = A.pos.z - p.z, bl = Math.hypot(bx, bz) || 1, s = 3.5 * dt;
      const q = g.world.step(BODY, A.pos.x, A.pos.z, bx / bl * s, bz / bl * s); if (q) { A.pos.x = q.x; A.pos.z = q.z; A.y = g.world.ground(q.x, q.z); }
    }
    if (k >= 1) a.root.userData.dy = 0;
  }
  function poseRun(A, ph, panic) {
    const a = A.a, s = Math.sin(ph);
    a.legs[0].rotation.x = s * .9; a.legs[1].rotation.x = -s * .9;
    a.body.position.y = LEG_H + Math.abs(Math.cos(ph)) * .06;
    a.body.rotation.z = s * .07; a.body.rotation.x = .12; a.body.scale.set(1, 1, 1);
    a.lid.rotation.x = -(.05 + Math.max(0, Math.sin(ph * 2)) * (panic ? .22 : .12)); // the hinge rattles
    a.root.userData.dy = 0;
  }
  function poseTrip(A, k) {
    const a = A.a;
    a.body.rotation.x = Math.sin(clamp(k * 1.6, 0, 1) * Math.PI) * .7; a.body.position.y = LEG_H * (1 - Math.sin(Math.min(1, k * 1.3) * Math.PI) * .6);
    a.legs[0].rotation.x = -.9; a.legs[1].rotation.x = .4; a.lid.rotation.x = -.35 * Math.sin(k * Math.PI);
  }
  function poseHide(A, tms) {
    const a = A.a, s = Math.sin(tms * .06) * .045;
    a.body.rotation.z = s; a.body.rotation.x = 0; a.body.position.y = LEG_H * .55; a.lid.rotation.x = -.04;
    for (const l of a.legs) l.rotation.x = 0;
    a.face.scale.y = .7 + Math.abs(s) * 4;
  }
  function poseClimb(A, k) {
    const a = A.a, C = A.cave;
    A.face = angTo(A.pos, C.rope); // facing the rope, hugging it
    if (k < 0) { a.body.scale.set(1.08, .9, 1.08); a.lid.rotation.x = -.15; a.body.rotation.x = -.2; return; } // ROPE_GRAB: clutched, relieved
    const kk = clamp(k, 0, 1.15);
    a.body.scale.set(1, 1, 1); a.body.rotation.x = -.35;
    a.root.userData.dy = ease(Math.min(1, kk)) * 6.2 + Math.max(0, kk - 1) * 3;
    const s = Math.sin(kk * 26); a.legs[0].rotation.x = -.6 + s * .7; a.legs[1].rotation.x = -.6 - s * .7;
    a.lid.rotation.x = -Math.abs(Math.sin(kk * 19)) * .18;
    if (kk > .85 && kk < 1) a.body.rotation.x = .35; // one last nervous glance down
  }
  function poseEmerge(A, k) {
    const a = A.a; // peeks round, then off it goes
    a.body.rotation.y = Math.sin(k * Math.PI * 2) * .5; a.body.position.y = LEG_H * (.6 + .4 * k); a.lid.rotation.x = -.1;
    if (k > .95) a.body.rotation.y = 0;
    A.face = Math.atan2(A.pos.x - g.player.pos.x, A.pos.z - g.player.pos.z);
  }
  function poseGiveUp(A, k) {
    const a = A.a; a.root.userData.dy = 0; // a sigh: down onto its knees, the eyes droop, the legs tuck in
    a.body.rotation.set(0, 0, 0); a.lid.rotation.x = -Math.sin(Math.min(1, k * 2) * Math.PI) * .2;
    a.face.scale.y = Math.max(.05, 1 - k); legsOut(a, 1 - ease(clamp(k, 0, 1)));
    a.body.scale.set(1 + Math.sin(k * Math.PI) * .05, 1 - Math.sin(k * Math.PI) * .06, 1);
    if (k >= 1) { for (const l of a.legs) l.visible = false; a.body.scale.set(1, 1, 1); }
  }
  function poseSurrender(A, k) {
    const a = A.a; // drops to its knees, ready to be opened
    legsOut(a, 1 - ease(k)); a.body.rotation.set(0, 0, 0); a.face.scale.y = 1 - k * .7; a.lid.rotation.x = -.06;
    a.body.scale.set(1 + (1 - k) * .04, 1 - Math.sin(k * Math.PI) * .1, 1);
    a.root.userData.dy = 0;
  }
  return M;
}
