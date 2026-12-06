// Horses and boats. Wild herds graze by the roads; the first ride tames a horse (it rears and bucks, then it is yours).
// Riding: walk / trot / canter / gallop from the stick and how long it is held.
// Round 30 (Roy): mounts are items (mounts.js): a horse of each coat, a giant rooster and four dragons, one equipped in the
// satchel's Mount slot. The "Call mount" skill (and H, the old whistle) summons the equipped one beside her and she rides
// it; pressing again sends it away (callMount). A tamed or bought horse becomes a horse item. In a fight she can't call one
// once she has struck a blow; if she is already riding when it starts she stays on, to flee (combatBlocked).
// Round 33 (Roy): nine mounts, three of each kind (horses, chickens, dragons; mounts.js MOUNTS), each with its own model,
// movementConfig (speeds, turning, collision, water), voice, entrance when summoned, going off when sent away, and effects.
// A tamed or bought horse is a Bronze Warhorse; an old save's mounts become the nearest new one and keep no level lock.
// Boats wait at every dock; T boards, the stick steers, grounding in the shallows offers "Go ashore".
// Round 23 (Roy): the boat V takes to the Island of No Return waits on that beach (boat_noreturn) and sails on to the Last
// Island and back; the sea around her has dolphins, whales and sharks (sea.js, driven from update / prompt / board here).
import * as THREE from './three.module.min.js';
import { makeSteed, animateSteed, animateRig, armIK, mat } from './models.js';
import { makeBoat, animateBoat } from './props.js';
import { BoatWake } from './boatwake.js';
import * as T from './terrain.js';
import { TX } from './text.js';
import { t } from './i18n.js';
import { audio } from './audio.js';
import { Sea } from './sea.js';
import { MOUNTS, MOUNT_IDS, MOUNT_SKILL, RARE_MOUNTS, STARTER_HORSE, SPECIES, migrateMountId, makeMount, animateMount } from './mounts.js';
import { iconFor } from './weapons.js';
import { keys, actionKey } from './keys.js';
import { isOnline } from './mode.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const L = (he, en) => ({ he, en });
const TXV = {
  taming: L('הסוס מתקומם ובועט!', 'The horse rears and bucks!'),
  tamed: L('הסוס נרגע. עכשיו הוא שלך.', 'The horse calms. It is yours now.'),
  swapped: L('סוס חדש נרגע תחתייך. הקודם יצא לחופשי.', 'A new horse calms under you. The old one runs free.'),
  yourHorse: L('הסוס שלך', 'Your horse'),
  bought: L('הסוס שלך עכשיו. הכישור "לקרוא לרכוב" (H) מזמן אותו מכל מקום ואת עולה עליו.', 'The horse is yours now. The "Call mount" skill (H) brings it anywhere and you ride.'),
  boughtSwap: L('הסוס החדש שלך עכשיו. הקודם יצא לחופשי.', 'The new horse is yours now. The old one runs free.'),
  forSale: L('סוס למכירה: לשאול את הסוחר', 'Horse for sale: ask the trader'),
  getDown: L('לרדת', 'Get down'),
  ride: L('לרכוב', 'Ride'),
  isleBoard: L('לעלות לסירה (דרומה: האי האחרון)', 'Board the boat (south: The Last Island)'),
  isleSail: L('<b>האי האחרון</b> מחכה דרומה. החזיקי <b>Shift</b> כדי להפליג מהר יותר. היזהרי מכרישים ומלווייתנים בדרך.', '<b>The Last Island</b> lies to the south. Hold <b>Shift</b> to sail faster. Mind the sharks and whales on the way.'),
};
// round 30: mounts as items (callMount and the rest)
const TXM = {
  none: L('עוד אין לך רכוב. סוסים אפשר לאלף בעדרים או לקנות אצל סוחרים.', 'No mount yet. Tame a horse from a herd, or buy one from a trader.'),
  noneEquipped: L('אין רכוב בחריץ הרכוב. פתחי את התיק (ציוד) ובחרי אחד.', 'No mount in the Mount slot. Open your satchel (Gear) and pick one.'),
  notHere: L('אי אפשר לקרוא לרכוב כאן.', "You can't call a mount here."),
  tooDeep: L('עמוק מדי כאן בשביל רכוב שלא עף.', 'Too deep here for a mount that cannot fly.'),
  combat: L('באמצע קרב, אחרי שתקפת, אי אפשר לקרוא לרכוב.', "You can't call a mount in a fight once you've struck a blow."),
  found: (n) => L(`מצאת רכוב נדיר: <b>${n.he}</b>! הוא בחריץ הרכוב בתיק.`, `You found a rare mount: <b>${n.en}</b>! It's in your satchel's Mount slot.`),
  helpTitle: L('רכוב חדש!', 'A new mount!'),
  helpBody: (k) => L(`הרכובים שלך יושבים בתיק, בלשונית <b>שימוש</b> (ומצוידים בחריץ <b>רכוב</b>); רק אחד מצויד בכל פעם.<br><br>הכישור <b>לקרוא לרכוב</b> (המקש <b>${k.he}</b>, ואפשר לקשור אותו למקש אחר בתיק): לחיצה אחת מזמנת את הרכוב ואת עולה עליו מיד, לחיצה נוספת שולחת אותו (ואת יורדת).<br><br>באמצע קרב אי אפשר לזמן אחרי שתקפת, אבל אם כבר רכבת כשהקרב התחיל, את נשארת עליו כדי לברוח.`,
    `Your mounts live in your satchel, on the <b>Use</b> tab (worn in the <b>Mount</b> slot); one is equipped at a time.<br><br>The <b>Call Mount</b> skill (key <b>${k.en}</b>; you can bind it to another key in the satchel): press once and the mount appears and you ride at once; press again to send it away (and you get down).<br><br>In a fight you can't call it once you've struck a blow, but if you were already riding when it began, you stay on to flee.`),
  helpOk: L('הבנתי', 'Got it'),
  level: (n, lv) => L(`<b>${n.he}</b> דורש דרגה ${lv}.`, `<b>${n.en}</b> needs level ${lv}.`),
};
const SKILLS_CD = 1;
// the key the Call mount skill sits on: its own skill place if it has one, else H (the old whistle action)
function keyName(g) {
  const H = g.hero, i = H?.slots?.indexOf?.(MOUNT_SKILL) ?? -1, a = i >= 0 && keys.keyOf('skill' + i) ? 'skill' + i : 'whistle', k = actionKey(a) || 'H';
  return { he: k, en: k };
}
const PI = Math.PI, PI2 = PI * 2;
const WALK = 2.2, TROT = 5, CANTER = 8.5, GALLOP = 14, SPRINT = 16.5; // m/s
const BOAT_MAX = 16, SEAT_DROP = .4, SEAT_FWD = .1;
const DRAGON_HOVER = .42; // the dragon's root over the ground or the sea: its hanging claws ride ~.6 m up (round 31: 15% lower with the 15% smaller dragon)
const DIVE_STROKE = 2.4; // s between the strong wing strokes of the dragon's Shift dive
const BUILD_R = 170, DROP_R = 250, THINK_R = 260;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => x * x * (3 - 2 * x);
const wrap = (a) => { a = (a + PI) % PI2; if (a < 0) a += PI2; return a - PI; };
const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
// m/s -> animateSteed speed (walk .35, trot .65, gallop 1)
const spdParam = (m, S = { walk: WALK, trot: TROT, gallop: GALLOP }) => (m <= S.walk ? m / S.walk * .35 : m <= S.trot ? .35 + (m - S.walk) / (S.trot - S.walk) * .3 : Math.min(1, .65 + (m - S.trot) / (S.gallop - S.trot) * .35));
const gaitName = (m) => (m < 3.2 ? 'walk' : m < 6.8 ? 'trot' : m < 11 ? 'canter' : 'gallop');
const say = (g, o, ms = 3000) => { const s = t(o); if (g.ui?.toast) g.ui.toast(s, ms); else g.S?.toast?.(s, ms); };
const sfx = (name, vol = 1) => { try { audio.sfxPlay(name, { vol }); } catch (e) { /* audio not ready */ } };
const _v = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
// distance from a point to an actor's long axis (half length hl along heading)
function axisDist(px, pz, x, z, heading, hl) {
  const fx = Math.sin(heading), fz = Math.cos(heading), dx = px - x, dz = pz - z;
  const s = clamp(dx * fx + dz * fz, -hl, hl);
  return Math.hypot(dx - fx * s, dz - fz * s);
}

// ====================================================================== HORSE
class Horse {
  constructor(v, o) {
    this.v = v; this.id = o.id; this.coat = o.coat || 'bay'; this.owned = !!o.owned;
    // round 33: an owned mount is one of the nine (mounts.js MOUNTS, by itemId) with its own movementConfig; a wild or
    // for-sale horse moves like the Bronze Warhorse (the mount it becomes) and keeps its own coat
    this.itemId = o.itemId || null; this.def = MOUNTS[this.itemId] || null;
    this.kind = this.def?.species || o.kind || 'horse'; this.spec = (this.def || MOUNTS[STARTER_HORSE]).movementConfig;
    this.camK = this.spec.camK; this.fold = 0; this.big = -1; // (dragons: wings folded back 0..1, a great beat under way 0..1)
    this.entryT = -1; this.fxT = 0; // the summoning's own move (0..1), and the effects' clock
    this.pos = new THREE.Vector3(o.x, v.g.world.ground(o.x, o.z), o.z);
    this.home = { x: o.x, z: o.z }; this.roam = o.roam ?? 16;
    this.heading = o.heading ?? Math.random() * PI2; this.spd = 0; this.yawRate = 0;
    const S = this.spec; this.flying = !!S.flying; this.radius = S.radius || .8; this.halfLen = S.halfLen || .8; // read by world.walkable
    this.waterWalk = S.waterWalk || 0; this.wade = Math.max(S.wade || 1.1, this.waterWalk); this.climb = S.climb || 1;
    if (this.flying) this.pos.y = this.flyY();
    this.h = null; this.mode = 'idle'; this.modeT = 2 + Math.random() * 8;
    this.rear = 0; this.buck = 0; this.hopY = 0; this.pitch = 0; this.tameT = -1; this.dist = 1e9;
    this.voiceT = 5 + Math.random() * 15; this.delay = 0; this.far = false; this.avoid = 0; this.avoidT = 0;
  }
  get g() { return this.v.g; }
  show(on) {
    if (on && !this.h) { this.h = this.def ? makeMount(this.itemId) : makeSteed(this.coat); this.h.species ||= this.kind; this.h.root.rotation.order = 'YXZ'; }
    if (!this.h) return;
    if (on && !this.h.root.parent) { this.g.scene.add(this.h.root); this.pose(0, {}); }
    else if (!on && this.h.root.parent) this.h.root.removeFromParent();
  }
  get shown() { return !!(this.h && this.h.root.parent); }
  // Actor.moveBy rules: terrain walkability with axis sliding, colliders, ground. Returns the fraction moved.
  move(dx, dz) {
    const w = this.g.world, ox = this.pos.x, oz = this.pos.z, want = Math.hypot(dx, dz) || 1e-6;
    if (!w.inBounds(ox + dx, oz + dz)) return 0;
    const q = w.step(this, ox, oz, dx, dz); if (!q) return 0; // (round 33 physics: slides along a too-steep slope, then on an axis)
    this.pos.x = q.x; this.pos.z = q.z;
    w.resolve(this.pos, this.radius);
    this.pos.y = this.flying ? this.flyY() : this.footY();
    return Math.min(1, Math.hypot(this.pos.x - ox, this.pos.z - oz) / want);
  }
  // a dragon keeps its hover (movementConfig.hover, scaled to its size) over the land or the sea under it
  flyY() { const w = this.g.world, x = this.pos.x, z = this.pos.z; return Math.max(w.ground(x, z), w.waterLevel(x, z) ?? -1e9) + (this.spec.hover ?? DRAGON_HOVER); }
  // on foot: the ground, or (the Shadow of Styx) the water's face where it treads on the sea
  footY() {
    const w = this.g.world, x = this.pos.x, z = this.pos.z, gy = w.ground(x, z);
    if (!this.waterWalk) return gy;
    const wl = w.waterLevel(x, z); return wl != null && wl > gy ? wl : gy;
  }
  clear(a, d) {
    const w = this.g.world, x = this.pos.x, z = this.pos.z, sx = Math.sin(a), sz = Math.cos(a);
    return w.walkable(this, x, z, x + sx * d, z + sz * d) && w.walkable(this, x + sx * d, z + sz * d, x + sx * d * 2, z + sz * d * 2);
  }
  // steer toward `want` (null keeps the heading) and approach the target speed with inertia
  drive(dt, want, target, o = {}) {
    const w = this.g.world, fx = Math.sin(this.heading), fz = Math.cos(this.heading), S = this.spec;
    if (!this.flying) { // (a dragon flies over slopes and water alike)
      const sl = (w.ground(this.pos.x + fx * 2, this.pos.z + fz * 2) - this.pos.y) / 2;
      if (sl > .12) target *= clamp(1 - (sl - .12) * 1.6, .3, 1);
      else if (sl < -.3) target *= clamp(1 + (sl + .3) * 1.2, .5, 1);
      const depth = this.depth = this.waterWalk ? 0 : w.depthAt(this.pos.x, this.pos.z);
      if (depth > .3) target = Math.min(target, lerp(S.trot, S.walk * .8, clamp((depth - .3) / .7, 0, 1)));
    } else this.depth = 0;
    if (want != null) {
      const d = wrap(want - this.heading), maxR = lerp(3.4, 1.6, clamp(this.spd / S.gallop, 0, 1)) * (S.turn || 1) * (o.turnK || 1) * (this.fold > .5 ? .55 : 1);
      if (Math.abs(d) > 1.7 && this.spd > S.trot && !(o.keep)) target = Math.min(target, this.spd * .7); // rein in for a hard turn
      this.yawRate += (clamp(d * 4, -maxR, maxR) - this.yawRate) * Math.min(1, dt * 6);
    } else this.yawRate *= Math.max(0, 1 - dt * 6);
    this.heading = wrap(this.heading + this.yawRate * dt);
    const acc = (target > this.spd ? (o.acc || S.accel || 4.5) : 7) * (o.k || 1); // o.k: the speed cheat
    this.spd += clamp(target - this.spd, -acc * dt, acc * dt);
    if (this.spd < .02) { this.spd = 0; return 1; }
    // a long stride (the speed cheat) goes in short steps so walls and water still stop the horse
    const step = this.spd * dt, n = Math.ceil(step / 1.2); let f = 0;
    for (let i = 0; i < n; i++) { const fi = this.move(Math.sin(this.heading) * step / n, Math.cos(this.heading) * step / n); f += fi / n; if (fi < .6) break; }
    if (f < .6) this.spd *= f < .2 ? .4 : .8; // bumped into something
    return f;
  }
  // wild / idle / called horses
  think(dt) {
    this.modeT -= dt;
    if (this.mode === 'come') return this.come(dt);
    if (this.mode === 'wander') {
      const d = Math.hypot(this.tx - this.pos.x, this.tz - this.pos.z);
      const f = this.drive(dt, angTo(this.pos.x, this.pos.z, this.tx, this.tz), d < 2 ? 0 : 1.5, { turnK: .5 });
      if (d < 2 || this.modeT < 0 || f < .3) { this.mode = 'idle'; this.modeT = 8 + Math.random() * 16; }
      return;
    }
    this.drive(dt, null, 0);
    if (this.modeT < 0) {
      const a = Math.random() * PI2, r = Math.random() * this.roam;
      this.tx = this.home.x + Math.sin(a) * r; this.tz = this.home.z + Math.cos(a) * r;
      this.mode = 'wander'; this.modeT = 14;
    }
  }
  come(dt) {
    const p = this.g.player;
    if (this.delay > 0) {
      this.delay -= dt; this.drive(dt, null, 0);
      if (this.delay <= 0) { if (this.far) this.appear(); this.lastD = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); this.progT = 0; }
      return;
    }
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (d < 3.6 || p.mounted || p.boat || this.g.world.realm) {
      this.mode = 'idle'; this.modeT = 12; this.home = { x: this.pos.x, z: this.pos.z }; this.roam = 5;
      if (d < 3.6) sfx('neigh', .8);
      return;
    }
    if (d > 450) { this.appear(); return; }
    let want = angTo(this.pos.x, this.pos.z, p.pos.x, p.pos.z);
    if (this.avoidT > 0) { this.avoidT -= dt; want += this.avoid; }
    else if (d > 6 && !this.clear(want, 3)) {
      for (const o of [.6, -.6, 1.2, -1.2, 1.9, -1.9]) if (this.clear(want + o, 3)) { this.avoid = o; this.avoidT = .9; want += o; break; }
    }
    const S = this.spec, target = d > 30 ? S.gallop : d > 14 ? S.canter : d > 7 ? S.trot : S.walk + .6;
    this.drive(dt, want, target, { acc: Math.max(5.5, S.accel || 0) });
    // stuck for 4 s: it turns up behind her, out of view
    this.progT += dt;
    if (this.progT > 4) { if (this.lastD - d < 4) this.appear(); this.lastD = d; this.progT = 0; }
  }
  appear() {
    const g = this.g, w = g.world, p = g.player, base = p.facing + PI;
    this.delay = 0; this.far = false; this.progT = 0;
    for (const r of [42, 36, 50, 28]) for (const o of [0, .4, -.4, .8, -.8, 1.3, -1.3, 1.9, -1.9, PI]) {
      const a = base + o, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      if (!w.inBounds(x, z) || w.depthAt(x, z) > .4) continue;
      let ok = true;
      for (let k = 1; k < 4 && ok; k++) { const u = k / 4; if (w.depthAt(lerp(x, p.pos.x, u), lerp(z, p.pos.z, u)) > 1) ok = false; }
      if (!ok) continue;
      this.pos.set(x, w.ground(x, z), z); w.resolve(this.pos, this.radius); this.pos.y = w.ground(this.pos.x, this.pos.z);
      this.heading = angTo(this.pos.x, this.pos.z, p.pos.x, p.pos.z); this.spd = this.spec.canter; this.yawRate = 0;
      this.lastD = r; return;
    }
    // nowhere clear: just behind her
    const a = base; this.pos.set(p.pos.x + Math.sin(a) * 5, 0, p.pos.z + Math.cos(a) * 5); this.pos.y = w.ground(this.pos.x, this.pos.z);
    this.heading = angTo(this.pos.x, this.pos.z, p.pos.x, p.pos.z); this.spd = 0; this.lastD = 5;
  }
  // where a hoof (or a claw) stands at (x, z): the ground, or the water's face under the Shadow of Styx
  footAt(x, z) {
    const w = this.g.world, gy = w.ground(x, z); if (!this.waterWalk) return gy;
    const wl = w.waterLevel(x, z); return wl != null && wl > gy ? wl : gy;
  }
  // place the model and run its gait; o: {mounted, graze, hoofVol, sprint, leave (0..1 its going off)}
  pose(dt, o) {
    const h = this.h; if (!h) return;
    if (this.entryT >= 0 && dt > 0) { this.entryT += dt / (this.kind === 'dragon' ? 1.1 : this.kind === 'chicken' ? .8 : .95); if (this.entryT >= 1) this.entryT = -1; }
    if (this.kind === 'dragon') return this.poseDragon(dt, o);
    const g = this.g, w = g.world, fx = Math.sin(this.heading), fz = Math.cos(this.heading), hl = this.halfLen + .05;
    const hF = this.footAt(this.pos.x + fx * hl, this.pos.z + fz * hl), hB = this.footAt(this.pos.x - fx * hl, this.pos.z - fz * hl);
    const pt = clamp(-Math.atan2(hF - hB, hl * 2), -.45, .45) * .85;
    this.pitch = dt > 0 ? this.pitch + (pt - this.pitch) * Math.min(1, dt * 8) : pt;
    const bk = this.buck, hov = h.hover ? h.hover + Math.sin((this.fxT + dt) * 2.2) * .04 : 0;
    h.root.position.set(this.pos.x, (hF + hB) / 2 + Math.sin(bk) * .85 + this.hopY + hov, this.pos.z);
    h.root.rotation.set(this.pitch + bk, this.heading, 0, 'YXZ');
    animateMount(h, dt, {
      speed: Math.max(spdParam(this.spd, this.spec), Math.min(.3, Math.abs(this.yawRate) * .1)), turn: clamp(this.yawRate / 2.5, -1, 1),
      rear: this.rear, graze: o.graze, mounted: !!o.mounted, mps: this.spd, sprint: !!o.sprint, crow: this.crowT, entry: this.entryT, leave: o.leave ?? -1,
    });
    if (this.crowT > 0) this.crowT = Math.max(0, this.crowT - dt / 1.2);
    this.fxT += dt;
    const VE = this.def?.visualEffects || {}, near = this.dist < 45 && g.fx;
    if (h.strike && o.hoofVol > 0) {
      const s = this.waterWalk && w.depthAt(this.pos.x, this.pos.z) > .05 ? 'water' : w.surfaceAt(this.pos.x, this.pos.z);
      try {
        if (VE.footfall === 'quake') { audio.sfxPlay('heavy_step', { vol: o.hoofVol, k: clamp(this.spd / 10, .3, 1) }); if (o.mounted) g.shake?.(.05 + clamp(this.spd / 14, 0, 1) * .08); }
        else if (this.kind === 'chicken') audio.sfxPlay('step', { surface: s, vol: o.hoofVol * .9 });
        else audio.hoof(s, gaitName(this.spd), o.hoofVol * (VE.footfall === 'mist' ? .55 : 1));
      } catch (e) { /* audio not ready */ }
      if (near) this.footfallFx(VE, s, fx, fz);
    }
    // a trail behind it at speed: the Styx's cold fire, Helios' sun motes; a chicken's Shift sheds feathers
    if (near && this.spd > 7 && (VE.trail || (o.sprint && VE.sprint)) && (this.trailT = (this.trailT || 0) - dt) <= 0) {
      this.trailT = .045;
      const c = VE.trail || (VE.sprint === 'sunfeathers' ? ['#fff0a0', '#ffd84a', '#ff9a20'] : ['#ffffff', '#f0e0c0', '#a81c18']);
      _v.set(this.pos.x - fx * (hl + .3) + (Math.random() - .5) * .6, this.pos.y + .5 + Math.random() * .9, this.pos.z - fz * (hl + .3) + (Math.random() - .5) * .6);
      g.fx.spawn(_v, VE.trail ? 2 : 1, { colors: c, speed: .5, life: VE.trail ? .7 : 1.1, gravity: VE.trail ? -1.2 : 1.2, size: VE.trail ? .09 : .07, up: .3, spread: .3 });
    }
  }
  // what each mount leaves where a foot comes down
  footfallFx(VE, s, fx, fz) {
    const g = this.g, x = this.pos.x, z = this.pos.z, y = this.pos.y;
    if (VE.footfall === 'mist') { // the Styx: wisps of cold fire, and a ring on the water it treads
      _v.set(x - fx * .5 + (Math.random() - .5) * .8, y + .08, z - fz * .5 + (Math.random() - .5) * .8);
      g.fx.spawn(_v, 4, { colors: ['#5ef0d8', '#8a5aff', '#c8fff4'], speed: .8, life: .8, gravity: -1.8, size: .1, up: .5, spread: .4 });
      if (s === 'water') g.skillFx?.ring?.(_v.set(x, y + .03, z), { r0: .3, r1: 1.8, color: '#9af8e8', life: .6, opacity: .45 });
      return;
    }
    if (VE.footfall === 'quake') { // the Cyclopean: a thump of dust and a ring in the ground
      _v.set(x, y + .1, z);
      g.fx.spawn(_v, this.spd > 3 ? 12 : 6, { colors: s === 'water' ? ['#ffffff', '#cfe8f5'] : ['#c9b48a', '#a8946a', '#8a7058'], speed: s === 'water' ? 3.4 : 2.6, life: .55, gravity: s === 'water' ? 7 : 2, size: .14, up: .5, spread: 1.4 });
      if (this.spd > 2) g.skillFx?.ring?.(_v.set(x, y + .06, z), { r0: .4, r1: 2.6, color: s === 'water' ? '#e0f4ff' : '#e8d8b0', life: .45, opacity: .4 });
      return;
    }
    if (VE.footfall === 'sparks' && this.spd > 2.5) { // Helios and Apollo: gold sparks where they tread
      _v.set(x - fx * .4, y + .1, z - fz * .4);
      g.fx.spawn(_v, 3, { colors: ['#fff4c0', '#ffd84a', '#ff9a2a'], speed: 2, life: .45, gravity: 3, size: .06, up: .9, spread: .4 });
    }
    if (this.spd > 6 && this.dist < 45) {
      _v.set(x - fx * .9, y + .1, z - fz * .9);
      g.fx.spawn(_v, s === 'water' ? 3 : 1, { colors: s === 'water' ? ['#ffffff', '#cfe8f5'] : s === 'grass' ? ['#9aa86a', '#b8a77a'] : s === 'snow' ? ['#ffffff', '#e8eef5'] : ['#c9b48a', '#a8946a'], speed: s === 'water' ? 2.4 : 1.4, life: .45, gravity: s === 'water' ? 6 : 1.5, size: .16, up: .6 });
    }
  }
  // the dragon: it hovers (its height eases over the land and the sea under it), leans into its speed and banks
  poseDragon(dt, o) {
    const h = this.h, g = this.g, want = this.flyY();
    this.pos.y = dt > 0 ? this.pos.y + (want - this.pos.y) * Math.min(1, dt * 5) : want;
    if (this.pos.y < want - .35) this.pos.y = want - .35; // never down into a rise
    // summoned: it comes down out of the sky on a great beat; sent off: it climbs away
    const E = this.entryT, drop = E >= 0 ? (1 - smooth(Math.min(1, E / .7))) ** 2 * 7 : 0, rise = o.leave >= 0 ? smooth(o.leave) ** 1.6 * 9 : 0;
    h.root.position.copy(this.pos); h.root.position.y += drop + rise;
    h.root.rotation.set(0, this.heading, 0, 'YXZ');
    const big = E >= 0 && E < .9 ? E / .9 : o.leave >= 0 ? (o.leave * 2.2) % 1 : this.big;
    animateMount(h, dt, { mps: this.spd, turn: clamp(this.yawRate / 2, -1, 1), fold: this.fold, big, boost: !!this.boosting, mounted: !!o.mounted, roar: this.roarT, entry: E, leave: o.leave ?? -1 });
    if (this.roarT > 0) this.roarT = Math.max(0, this.roarT - dt / 1.4);
    if (h.strike && this.dist < 60) sfx('dragon_flap', clamp(1 - this.dist / 60, .1, 1) * (o.mounted ? .55 : .45));
    // a great beat's downstroke (Shift, and each stroke of the dive): its whump, and its gust below
    const bigHit = big >= .55 && !(this.pbig >= .55); this.pbig = big;
    if (bigHit && this.dist < 60) sfx('dragon_flap', (o.mounted ? 1 : .7) * clamp(1 - this.dist / 60, .1, 1));
    this.dragonFx(dt, o);
    // wind off the wings: over the sea, rings and spray spread out from under the dragon (Downwash); over land, dust
    if (this.dist > 70 || !g.fx) return;
    const w = g.world, x = this.pos.x, z = this.pos.z, wl = w.waterLevel(x, z), gy = w.ground(x, z), wet = wl != null && wl > gy + .12;
    const wingY = h.root.position.y + h.model.position.y + 1.05 * (h.scale || DRAGON_HOVER * 4), hgt = wingY - (wet ? wl : gy);
    const s = clamp(1 - (hgt - 1.6) / 7, 0, 1); // the downwash weakens with height: it spreads out on its way down
    const wk = clamp((h.scale || 1.14) / 1.75, .45, 1.2); // (round 33: the rings and spray as big as the dragon; 1 at the Storm's old size)
    if (wet) this.v.wash?.hover(this, wl, s * (1 - h.fold), h.flap, dt, wk);
    if (!(h.strike || bigHit) || s <= 0) return;
    if (wet) this.v.wash?.burst(x, wl, z, s * (bigHit ? 1.5 : 1), hgt / 9, bigHit, this.heading, this.spd, wk);
    else if (this.dist < 45) {
      _v.set(x, gy + .1, z);
      g.fx.spawn(_v, bigHit ? 14 : 6, { colors: ['#c9b48a', '#a8946a', '#9aa86a'], speed: bigHit ? 6 : 4, life: .5, gravity: 2, size: .1, up: .3, spread: bigHit ? 3.5 : 2.5 });
    }
  }
  // each dragon's own air: the Storm crackles (a bolt now and then, many in the dive), the Chaos trails void motes
  dragonFx(dt, o) {
    const g = this.g, h = this.h, VE = this.def?.visualEffects || {}; if (!g.fx || this.dist > 60) return;
    this.fxT += dt;
    const S = h.scale || 1, x = this.pos.x, y = h.root.position.y, z = this.pos.z, fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    if (VE.dive === 'lightning') {
      if ((this.boltT = (this.boltT ?? 2) - dt * (this.boosting ? 4 : 1)) <= 0) {
        this.boltT = 1.6 + Math.random() * 2.4;
        if (this.boosting || o.mounted || this.dist < 25) {
          _v.set(x + (Math.random() - .5) * 2 * S, y + 1.4 * S, z + (Math.random() - .5) * 2 * S);
          g.fx.spawn(_v, 10, { colors: ['#ffffff', '#bff4ff', '#4ad8ff'], speed: 5, life: .25, gravity: 0, size: .07, spread: .8 * S });
          if (this.dist < 40) sfx('storm_crack', (o.mounted ? .5 : .35) * (this.boosting ? 1.2 : 1));
          if (this.boosting && o.mounted) g.flash?.(.06, '#bff4ff');
        }
      }
      if (this.boosting && Math.random() < .5) g.fx.spawn(_v.set(x - fx * 3 * S, y + 1.2 * S, z - fz * 3 * S), 1, { colors: ['#bff4ff', '#4ad8ff'], speed: 2, life: .2, gravity: 0, size: .06, spread: 1.2 });
    } else if (VE.dive === 'void') {
      if (Math.random() < (this.boosting ? .9 : this.spd > 6 ? .35 : .12)) {
        _v.set(x - fx * 2.4 * S + (Math.random() - .5) * 1.6 * S, y + (.6 + Math.random() * 1.2) * S, z - fz * 2.4 * S + (Math.random() - .5) * 1.6 * S);
        g.fx.spawn(_v, 1, { colors: ['#0b0510', '#3a0a5a', '#c040ff', '#ff4ae8'], speed: .4, life: .9, gravity: -.4, size: .12 + Math.random() * .08, spread: .2 });
      }
      if ((this.humT = (this.humT ?? 4) - dt) <= 0) { this.humT = 6 + Math.random() * 6; if (this.dist < 30) sfx('void_hum', o.mounted ? .4 : .3); }
    } else if (this.boosting && Math.random() < .4) { // the Drake: sea wind off its wings
      g.fx.spawn(_v.set(x - fx * 3 * S, y + 1.3 * S, z - fz * 3 * S), 1, { colors: ['#ffffff', '#c8f0e0'], speed: 1, life: .3, gravity: 0, size: .07, spread: 1.4 });
    }
  }
}

// ====================================================================== HORSES FOR SALE
// Roy (round 20): now and then a trader has a horse to sell. In a town about two traders in five do (fixed by the
// trader, so a town keeps its horse between visits); it stands beside the trader's stall, side-on, and he holds it on a
// lead rope. It sells for drachmas (shops.js); bought, it is hers like a tamed one, and a sold horse stays sold
// (g.flags.horseSold_<trader id>). The wandering merchant (encounters.js) now and then leads a spare one for sale.
const QS = new URLSearchParams(location.search), SALE_CHANCE = QS.get('horsesale') ? 1 : .38; // ?horsesale=1: every trader has one
const COAT_NAME = { bay: L('חום', 'bay'), grey: L('אפור', 'grey'), chestnut: L('ערמוני', 'chestnut'), black: L('שחור', 'black'), white: L('לבן', 'white'), dapple: L('מנומר', 'dapple grey') };
const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const horsePrice = (lv) => Math.round((700 + lv * 40) / 50) * 50;
// what a shop lists for a horse of this coat (price: the shop's [{id, n, ...}])
export const horseOffer = (coat, price) => ({ key: 'h:horse', id: 'horse_' + coat, kind: 'horse', rarity: 'rare', icon: null, price, owned: false,
  name: L(`סוס רכיבה ${COAT_NAME[coat]?.he || ''}`, `A ${COAT_NAME[coat]?.en || ''} riding horse`),
  desc: L('אוכף, רסן ורגליים טובות. אחרי הקנייה הוא שלך, בחריץ הרכוב בתיק: "לקרוא לרכוב" (H) מזמן אותו ואת עולה עליו.', 'Saddle, bridle and sound legs. Once bought it is yours, in the Mount slot of your satchel: "Call mount" (H) brings it and you ride.') });
// a lead rope between two points, hanging as deep as its slack (a chain of short rods re-aimed each frame)
const ROPE_N = 16, _rd = new THREE.Vector3(), _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rs = new THREE.Vector3(), _pts = Array.from({ length: ROPE_N + 1 }, () => new THREE.Vector3());
let ropeGeo = null;
export class LeadRope {
  constructor(len, color = '#7a5a36') { // len: null = a tenth longer than the first stretch it is hung across
    if (!ropeGeo) { ropeGeo = new THREE.CylinderGeometry(.018, .018, 1, 5); ropeGeo.translate(0, .5, 0); }
    this.len = len; this.mesh = new THREE.InstancedMesh(ropeGeo, mat(color), ROPE_N); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
  }
  set(a, b) {
    const d = a.distanceTo(b); this.len ??= Math.max(1.6, d * 1.1);
    const sag = Math.min(this.len * .45, Math.sqrt(3 * Math.max(d, .3) * Math.max(0, this.len - d) / 8)); // a parabola as long as the rope
    for (let i = 0; i <= ROPE_N; i++) { const u = i / ROPE_N; _pts[i].lerpVectors(a, b, u).y -= 4 * sag * u * (1 - u); }
    for (let i = 0; i < ROPE_N; i++) {
      _rd.subVectors(_pts[i + 1], _pts[i]); const l = _rd.length() || 1e-4;
      _rq.setFromUnitVectors(_Y, _rd.multiplyScalar(1 / l)); _rm.compose(_pts[i], _rq, _rs.set(1, l, 1)); this.mesh.setMatrixAt(i, _rm);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}
// where a halter's lead clips on: under the chin, between the bit rings
export function bitPoint(h, out) { h.root.updateMatrixWorld(true); h.bits[0].getWorldPosition(out); h.bits[1].getWorldPosition(_o); return out.add(_o).multiplyScalar(.5).add(_v.set(0, -.06, 0)); }
// beside the trader, side-on, its head turned a little toward him: [side, out, ahead, turn]. A trader keeps shop behind
// a market stall (3.2 m wide, poi.js), so the first spots stand the horse just past the stall's end, where the lead runs
// out through the open side; the rest are for a trader out in the square
const SALE_SPOTS = [[1, 3.1, -1, -.2], [-1, 3.1, -1, -.2], [1, 3.4, -.5, -.3], [-1, 3.4, -.5, -.3], [1, 2, -.8, -.15], [-1, 2, -.8, -.15], [1, 2.4, .1, -.4], [-1, 2.4, .1, -.4]];
const _hw = new THREE.Vector3(), _hb = new THREE.Vector3(), _ht = new THREE.Vector3(), _sh = new THREE.Vector3(), _sh2 = new THREE.Vector3();

// ====================================================================== DOWNWASH
// Round 31 (Roy): a dragon over the sea or a lake blows the water flat under its wings. Each downstroke drives a column of
// air down; it reaches the water a moment later (its height / ~9 m/s) and spreads out along the surface: a ring of ruffled
// water racing outward and slowing as it spreads, a slower, wider swell behind it, and spray torn off the surface and flung
// outward and low. All of it is weaker the higher the wings are (the column spreads and slows on its way down), stronger
// for a great beat, and left behind where it struck when the dragon flies on. Between strokes a pale patch of stirred water
// stays under it, pulsing with the beats.
const WASH_MAX = 30, _wv = new THREE.Vector3();
class Downwash {
  constructor(g) { this.g = g; this.free = []; this.live = []; this.pend = []; this.disc = null; this.discT = 0; this.ringGeo = null; }
  mesh(thin) {
    const m = this.free.find((r) => r.userData.thin === thin) ;
    if (m) { this.free.splice(this.free.indexOf(m), 1); return m; }
    if (this.live.length >= WASH_MAX) return null;
    const geo = thin ? (this.thinGeo ||= new THREE.RingGeometry(.86, 1, 56, 1).rotateX(-PI / 2)) : (this.wideGeo ||= new THREE.RingGeometry(.62, 1, 56, 1).rotateX(-PI / 2));
    const r = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#f2fbff', transparent: true, opacity: 0, depthWrite: false }));
    r.userData.thin = thin; r.renderOrder = 2; r.frustumCulled = false; return r;
  }
  ring(x, y, z, o) {
    const r = this.mesh(!!o.thin); if (!r) return;
    r.position.set(x, y, z); r.visible = false; r.scale.setScalar(o.r0);
    r.userData.o = o; r.userData.t = -(o.delay || 0);
    if (r.parent !== this.g.scene) this.g.scene.add(r);
    this.live.push(r);
  }
  // a downstroke's gust reaches the water at (x, y, z) after `delay`; s its strength (0..1.5), big a great beat
  burst(x, y, z, s, delay, big, heading = 0, spd = 0, k = 1) {
    this.pend.push({ t: delay, x, y, z, s, big, heading, spd, k });
  }
  land(e) {
    const g = this.g, { x, z, s, big } = e, y = e.y + .06, K = e.k || 1, R = (big ? 1.4 : 1) * K;
    this.ring(x, y, z, { thin: true, r0: .8 * K, r1: (3.4 + 2.2 * s) * R, life: 1 + .2 * s, op: .65 * Math.min(1, s), color: '#ffffff' });
    this.ring(x, y - .01, z, { thin: false, r0: 1.2 * K, r1: (5 + 3 * s) * R, life: 1.6 + .3 * s, op: .32 * Math.min(1, s), delay: .12 });
    if (big) this.ring(x, y - .02, z, { thin: true, r0: 2 * K, r1: 9 * R, life: 2.2, op: .3, delay: .3 });
    if (!g.fx) return;
    // spray: torn off in a ring where the gust meets the water, flung out and low, falling back
    const n = Math.round((big ? 26 : 14) * Math.min(1.3, s)), a0 = Math.random() * PI2;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * PI2 + Math.random() * .3, rr = (1 + Math.random() * 1.2) * K, out = (3 + Math.random() * 3) * (big ? 1.4 : 1) * Math.min(1.2, .4 + s) * K;
      _wv.set(x + Math.sin(a) * rr, y + .05, z + Math.cos(a) * rr);
      g.fx.spawn(_wv, 1, { colors: [i % 3 ? '#ffffff' : '#cfe8f5'], vel: _o.set(Math.sin(a) * out, .8 + Math.random() * 1.6 * s, Math.cos(a) * out), speed: .6, up: .5, life: .45 + Math.random() * .3, gravity: 6, size: .05 + Math.random() * .045, spread: .2 });
    }
  }
  // the stirred patch under a hovering dragon: k its strength (0 folded or high), flap the wing's sin phase (down < 0)
  hover(hs, wl, k, flap, dt, sz = 1) {
    if (!this.disc) {
      this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#e4f4fc', transparent: true, opacity: 0, depthWrite: false }));
      this.disc.renderOrder = 1; this.disc.frustumCulled = false;
    }
    if (this.disc.parent !== this.g.scene) this.g.scene.add(this.disc);
    this.discT = .15; this.discK = (this.discK || 0) + (k - (this.discK || 0)) * Math.min(1, dt * 4);
    const pulse = Math.max(0, -flap), d = this.disc;
    d.position.set(hs.pos.x, wl + .04, hs.pos.z); d.scale.setScalar((2.2 + pulse * 1.1) * sz);
    d.material.opacity = this.discK * (.1 + .16 * pulse); d.visible = d.material.opacity > .01;
    // flecks of spray off the flattened water on the downstroke
    if (pulse > .4 && this.g.fx && Math.random() < this.discK * .9) {
      const a = Math.random() * PI2, rr = (1.6 + Math.random() * 1.4) * sz;
      _wv.set(hs.pos.x + Math.sin(a) * rr, wl + .05, hs.pos.z + Math.cos(a) * rr);
      this.g.fx.spawn(_wv, 1, { colors: ['#ffffff'], vel: _o.set(Math.sin(a) * 3, .6, Math.cos(a) * 3), speed: .4, up: .4, life: .35, gravity: 5, size: .07, spread: .1 });
    }
  }
  update(dt) {
    for (let i = this.pend.length - 1; i >= 0; i--) { const e = this.pend[i]; e.t -= dt; if (e.t <= 0) { this.pend.splice(i, 1); this.land(e); } }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const r = this.live[i], u = r.userData, o = u.o; u.t += dt;
      if (u.t < 0) continue;
      const q = u.t / o.life;
      if (q >= 1) { r.visible = false; this.live.splice(i, 1); this.free.push(r); continue; }
      const e = 1 - (1 - q) ** 2.2; // racing out, slowing as it spreads
      r.visible = true; r.scale.setScalar(o.r0 + (o.r1 - o.r0) * e);
      r.material.opacity = o.op * Math.min(1, u.t / .08) * (1 - q) ** 1.4;
    }
    if (this.disc && (this.discT -= dt) < 0) this.disc.visible = false; // (no dragon over the water this moment)
  }
}

// ====================================================================== VEHICLES
export class Vehicles {
  constructor(g, saved) {
    this.g = g; this.saved = saved || null; this.horses = []; this.boats = []; this.active = null;
    this.atkT = -1; this.atkCd = 0; this.combo = 0; this.twist = 0; this.hitDone = true;
    this.burstT = 0; this.burstCd = 0; this.holdT = 0; this.galloping = false;
    this.mountT = 1; this.boardT = 1; this.from = new THREE.Vector3(); this.fromQ = new THREE.Quaternion();
    this.shore = null; this.shoreT = 0; this.wakeT = 0; this.loopK = -1; this.blockMsgT = 0; this.inRealm = false; this.restored = !saved;
    this.sales = new Map(); this.saleT = 0; // town traders' horses for sale, by trader
    this.extra = []; this.isleB = null; // boats that wait away from any dock (addBoat), and the island's own (isleBoat)
    // round 30: the mounts she owns (mounts.js ids) and the one in the Mount slot; a save from before keeps its horse as a horse item.
    // Round 33: the nine mounts. An old save's ids (a horse of each coat, the rooster, four dragons) become the nearest new one
    // (migrateMountId); a mount she had before round 33 stays hers to ride whatever her level (legacy: no level lock)
    this.owned = []; this.legacy = new Set(Array.isArray(saved?.mountsLegacy) ? saved.mountsLegacy : []);
    for (const old of Array.isArray(saved?.mounts) ? saved.mounts : []) {
      const id = migrateMountId(old); if (!id) continue;
      if (id !== old) this.legacy.add(id);
      if (!this.owned.includes(id)) this.owned.push(id);
    }
    this.equipped = migrateMountId(saved?.mount); if (!this.owned.includes(this.equipped)) this.equipped = null;
    if (!Array.isArray(saved?.mounts) && saved?.horse?.coat) { this.owned.push(STARTER_HORSE); this.equipped = STARTER_HORSE; }
    if (isOnline()) this.onlineMounts(g);
    this.leaving = []; this.hopOff = null; this.mountWait = 0; // (mounts going off after a sending away; her hop down; the summoning's wait)
    this.helpDue = false; this.combatStart = -99; this.wasInC = false; this.boostT = -1; this.boostCd = 0; this.prevSprint = false;
    try { this.initHerds(); } catch (e) { console.warn('vehicles: herds', e); }
    try { this.initBoats(); } catch (e) { console.warn('vehicles: boats', e); }
    try { this.sea = g.sea = new Sea(g, this); } catch (e) { console.warn('vehicles: sea', e); }
    this.wash = new Downwash(g);
    this.wake = new BoatWake(g); // v31: the water a rowing boat stirs
  }

  // ------------------------------------------------------------ setup
  openSpot(cx, cz, o = {}) {
    const g = this.g, w = g.world, places = Object.values(T.PLACES);
    const ok = (x, z) => {
      if (!w.inBounds(x, z)) return false;
      for (const c of g.claims || []) if (Math.hypot(x - c.x, z - c.z) < c.r + 18) return false;
      for (const p of places) if (Number.isFinite(p.x) && Math.hypot(x - p.x, z - p.z) < (p.r || 40) + 25) return false;
      if (o.road) { const rd = T.roadAt(x, z); if (rd < o.road[0] || rd > o.road[1]) return false; }
      const h = w.ground(x, z);
      if (w.depthAt(x, z) > 0) return false;
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * PI2, x2 = x + Math.sin(a) * 14, z2 = z + Math.cos(a) * 14;
        if (w.depthAt(x2, z2) > 0 || Math.abs(w.ground(x2, z2) - h) > 2.4) return false;
      }
      return true;
    };
    for (let ring = 0; ring < 26; ring++) {
      const n = ring ? 12 : 1;
      for (let k = 0; k < n; k++) {
        const a = k / n * PI2 + ring * .37, r = (o.r0 || 0) + ring * 16, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
        if (ok(x, z)) return { x, z };
      }
    }
    return null;
  }
  // the summoned mount (null when none is out); `horse` kept for old callers
  get horse() { return this.active; }
  initHerds() {
    const P = T.PLACES, g = this.g, mine = null;
    const herds = [];
    if (P.temple && P.heroes) herds.push({ id: 'road', at: this.openSpot((P.temple.x + P.heroes.x) / 2, (P.temple.z + P.heroes.z) / 2, { road: [10, 45] }) || this.openSpot((P.temple.x + P.heroes.x) / 2, (P.temple.z + P.heroes.z) / 2), coats: ['bay', 'grey', 'chestnut'] });
    if (P.larisa) herds.push({ id: 'larisa', at: this.openSpot(P.larisa.x, P.larisa.z, { r0: (P.larisa.r || 60) + 30 }), coats: ['white', 'black', 'dapple', 'bay'] });
    this.herds = [];
    for (const hd of herds) {
      if (!hd.at) continue;
      g.world.chunks?.reserve?.(hd.at.x, hd.at.z, 26); // an open meadow, no trees
      this.herds.push({ id: hd.id, x: hd.at.x, z: hd.at.z });
      hd.coats.forEach((coat, i) => {
        const id = hd.id + i; if (id === mine) return;
        const a = i / hd.coats.length * PI2 + .5, r = 3 + (i % 2) * 4;
        this.horses.push(new Horse(this, { id, coat, x: hd.at.x + Math.sin(a) * r, z: hd.at.z + Math.cos(a) * r, roam: 18 }));
      });
      for (const hs of this.horses) if (!hs.owned && hs.id.startsWith(hd.id)) hs.home = { x: hd.at.x, z: hd.at.z };
    }
  }
  initBoats() {
    const g = this.g, w = g.world;
    const docks = g.docks?.length ? g.docks : Object.values(T.PLACES).filter((p) => p.dock).map((p) => ({ place: p.id, x: p.dock.x, z: p.dock.z, ang: p.dock.ang, name: p.name }));
    this.docksFromPoi = !!g.docks?.length;
    const sv = new Map((this.saved?.boats || []).map((b) => [b.id, b]));
    for (const b of this.boats) if (b.model) b.model.root.removeFromParent();
    this.boats = [];
    if (isOnline()) return; // Roy 04.12: BETA ONLINE has no small rowing boats at the docks (the campaign keeps them; the ferries are ferry.js)
    for (const d of docks) {
      const a = d.ang ?? 0, fx = Math.sin(a), fz = Math.cos(a);
      let m = d.moor ? { x: d.moor.x, z: d.moor.z } : { x: d.x + fx * 4 + Math.cos(a) * 3, z: d.z + fz * 4 - Math.sin(a) * 3 };
      for (let k = 0; k < 20 && w.depthAt(m.x, m.z) < .9; k++) { m.x += fx * 2; m.z += fz * 2; }
      this.boats.push(this.mkBoat({ id: 'boat_' + (d.place || d.id || this.boats.length), place: d.place, x: m.x, z: m.z, heading: a }, sv));
    }
    for (const e of this.extra) this.boats.push(this.mkBoat(e, sv));
    if (this.isleB) this.isleB = this.boats.find((b) => b.id === this.isleB.id) || null;
  }
  // a boat at its home spot (or where the save left it). spec: {id, place, x, z, heading, label?}
  mkBoat(e, sv) {
    const b = { id: e.id, place: e.place, home: { x: e.x, z: e.z, heading: e.heading }, pos: new THREE.Vector3(e.x, 0, e.z), heading: e.heading, spd: 0, rudder: 0, yawRate: 0, model: null, beached: !!e.beached, grounded: false, boat: true, label: e.label || null };
    const s = sv?.get(e.id);
    if (s && Number.isFinite(s.x)) { b.pos.x = s.x; b.pos.z = s.z; b.heading = s.heading ?? e.heading; b.beached = !!s.beached; }
    b.pos.y = this.boatY(b);
    return b;
  }
  // a boat that waits away from any dock (kept through initBoats; its place is saved like a dock boat's). Returns the boat.
  addBoat(e) {
    const have = this.boats.find((b) => b.id === e.id); if (have) return have;
    this.extra.push(e);
    const b = this.mkBoat(e, new Map((this.saved?.boats || []).map((x) => [x.id, x])));
    this.boats.push(b); return b;
  }
  // put a boat back at its home spot (lost at sea: sea.js), unless she is in it
  sendHome(b) {
    if (!b || b === this.g.player?.boat) return;
    b.pos.set(b.home.x, 0, b.home.z); b.heading = b.home.heading; b.beached = false; b.spd = 0; b.rudder = 0; b.pos.y = this.boatY(b);
    if (b.model) { b.model.root.rotation.z = 0; this.placeBoat(b); }
  }
  // Round 23 (Roy): the small boat V takes to the Island of No Return. It waits drawn up at the water's edge below the gate out
  // of the Underworld (the shore isle.js calls the gate, Isle.gate), a little to the side of the spot where she walks into
  // the storm, bow to the open sea, so she can sail it south to the Last Island and back. id 'boat_noreturn'; story scenes
  // stage it with g.vehicles.isleBoat() (its pos and heading; showBoat(b, true) builds its model; board / leaveBoat).
  isleBoat() {
    if (this.isleB) return this.isleB;
    const g = this.g, w = g.world, pl = T.PLACES.noreturn; if (!pl || !Number.isFinite(pl.x)) return null;
    const G = g.isle?.gate?.() || this.isleGate(); if (!G) return null;
    const fx = Math.sin(G.face), fz = Math.cos(G.face), sx = fz, sz = -fx;
    // beside her walk-in spot (its T prompt is 3.4 m wide), then out along the shore's normal to water that floats it
    for (const side of [7, -7, 11, -11, 4, -4, 0]) {
      let x = G.x + sx * side, z = G.z + sz * side, ok = false;
      for (let k = 0; k < 60; k++) { if (w.depthAt(x, z) >= .4 && w.depthAt(x + fx * 3, z + fz * 3) >= .55) { ok = true; break; } x += fx * .5; z += fz * .5; }
      if (!ok || Math.hypot(x - G.x, z - G.z) > 34) continue;
      x += fx * 1.2; z += fz * 1.2; // the stern just off the sand
      return (this.isleB = this.addBoat({ id: 'boat_noreturn', place: 'noreturn', x, z, heading: G.face, label: () => (g.story?.done?.has?.('c4_end') ? TXV.isleBoard : TX.board) })); // (the Last Island named once the story has)
    }
    return null;
  }
  // the same shore as isle.js Isle.gate(), for before the chapter has made g.isle: the nearest open sea from the gate
  isleGate() {
    const g = this.g, pl = T.PLACES.noreturn, base = g.portals?.exitTo || pl, off = (q, a, d) => ({ x: q.x + Math.sin(a) * d, z: q.z + Math.cos(a) * d });
    const sea = (q) => T.waterLevelAt(q.x, q.z) === 0 && T.heightAt(q.x, q.z) < -.4;
    let face = pl.seaDir ?? Math.atan2(pl.x - base.x, pl.z - base.z), best = null;
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * PI2;
      for (let d = 6; d < 320; d += 3) { if (sea(off(base, a, d))) { if (sea(off(base, a, d + 14)) && sea(off(base, a, d + 30)) && (!best || d < best.d)) best = { a, d }; break; } }
    }
    if (best) face = best.a;
    let stand = off(base, face, best ? Math.max(4, best.d - 6) : 10);
    for (let k = 0; k < 20 && T.heightAt(stand.x, stand.z) < .25; k++) stand = off(stand, face + PI, 1.5);
    return { x: stand.x, z: stand.z, face };
  }
  boatY(b) { const w = this.g.world, wl = w.waterLevel(b.pos.x, b.pos.z); return wl ?? w.ground(b.pos.x, b.pos.z) + .15; }
  showBoat(b, on) {
    if (on && !b.model) { b.model = makeBoat(); this.placeBoat(b); }
    if (!b.model) return;
    if (on && !b.model.root.parent) { this.g.scene.add(b.model.root); this.placeBoat(b); }
    else if (!on && b.model.root.parent) b.model.root.removeFromParent();
  }
  placeBoat(b) { b.pos.y = this.boatY(b); b.model.root.position.copy(b.pos); b.model.root.rotation.y = b.heading; }

  // ------------------------------------------------------------ per frame
  update(dt) {
    const g = this.g, p = g.player; if (!p || !p.rig) return;
    this.updateSales(dt);
    if (!this.isleB && g.portals && !isOnline() && !(this.isleTry > 3)) { this.isleTry = (this.isleTry || 0) + 1; try { this.isleBoat(); } catch (e) { console.warn('vehicles: island boat', e); } }
    // the island's boat on the maps once chapter 4 is over (F1 draws g.mapPins): the way to the Last Island starts there
    if (this.isleB && g.mapPins && (this.pinT = (this.pinT || 0) - dt) <= 0) {
      this.pinT = 1; const B = this.isleB, on = !!g.story?.done?.has?.('c4_end') && B !== p.boat && !g.world.realm;
      if (on) g.mapPins.set('isleBoat', { x: B.pos.x, z: B.pos.z, kind: 'boat', name: t(L('הסירה שלך', 'Your boat')) }); else g.mapPins.delete('isleBoat');
    }
    try { this.wash.update(dt); } catch (e) { console.warn('downwash', e); }
    try { this.sea?.update(dt); } catch (e) { console.warn('sea', e); this.seaErr = (this.seaErr || 0) + 1; if (this.seaErr > 3) this.sea = null; } // the sea must never stop the game
    this.trackCombat();
    if (this.helpDue) this.showHelp();
    const realm = !!g.world.realm;
    if (realm !== this.inRealm) {
      this.inRealm = realm;
      if (realm) { for (const hs of this.horses) hs.show(false); for (const b of this.boats) this.showBoat(b, false); }
    }
    if (realm) { if (p.mounted) this.dismount(true); if (p.boat) this.leaveBoat(true); if (this.active) this.vanish(this.active, true); this.setLoops(0); return; }
    // a summoned mount left standing far behind goes home on its own (she can call it again)
    if (this.active && this.active !== p.mounted && Math.hypot(this.active.pos.x - p.pos.x, this.active.pos.z - p.pos.z) > 200) this.vanish(this.active, true);
    if (!this.docksFromPoi && g.docks?.length && !p.boat) this.initBoats(); // poi filled the docks after us
    if (!this.restored) this.restore();
    this.updateLeaving(dt);
    this.updateHop(dt);
    const px = p.pos.x, pz = p.pos.z;
    for (const hs of this.horses) {
      const d = hs.dist = Math.hypot(hs.pos.x - px, hs.pos.z - pz);
      hs.show(d < (hs.shown ? DROP_R : BUILD_R) || hs === p.mounted);
      if (hs === p.mounted) continue;
      if (hs.mode !== 'come' && d > THINK_R) continue;
      hs.rear += (0 - hs.rear) * Math.min(1, dt * 3); hs.buck = 0; hs.hopY = 0;
      hs.think(dt);
      if (!hs.shown) continue;
      if (hs.flying) hs.fold *= Math.max(0, 1 - dt * 4);
      hs.pose(dt, { graze: hs.mode === 'come' || hs.spd > .1 ? false : undefined, hoofVol: d < 30 ? (1 - d / 30) * .8 : 0 });
      this.voice(hs, dt, d);
      if (!p.mounted && !p.boat && d < hs.halfLen + 3.5) { // she can't walk through a horse (or a dragon)
        const hl = hs.halfLen, m = (hs.radius - .35) + (p.radius || .4) + (hs.flying ? .5 : 0), ad = axisDist(px, pz, hs.pos.x, hs.pos.z, hs.heading, hl);
        if (ad < m) {
          const fx = Math.sin(hs.heading), fz = Math.cos(hs.heading), s = clamp((px - hs.pos.x) * fx + (pz - hs.pos.z) * fz, -hl, hl);
          let nx = px - (hs.pos.x + fx * s), nz = pz - (hs.pos.z + fz * s); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
          p.moveBy(nx * (m - ad), nz * (m - ad));
        }
      }
    }
    for (const b of this.boats) {
      const d = Math.hypot(b.pos.x - px, b.pos.z - pz);
      this.showBoat(b, d < (b.model?.root.parent ? 260 : 180) || b === p.boat);
      if (b === p.boat) continue;
      if (b.model?.root.parent && d < 70) { b.model.root.position.y = b.pos.y; animateBoat(b.model, dt, { speed: 0 }); }
      // a boat left far away goes home when she is back at its dock without it
      if (d > 250 && Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > 30 && Math.hypot(px - b.home.x, pz - b.home.z) < 120) {
        b.pos.set(b.home.x, 0, b.home.z); b.heading = b.home.heading; b.beached = false; b.spd = 0; b.pos.y = this.boatY(b);
        if (b.model) this.placeBoat(b);
      }
    }
    if (!p.boat) { this.setLoops(0); if (this.wake.ps.length) this.wake.update(dt, null, null); }
  }
  // saved while riding or sailing: put her back on
  restore() {
    this.restored = true;
    const p = this.g.player, s = this.saved;
    if (this.owned.length) this.grantSkill(); // (a save from before round 30 with a horse: the skill, and its note, now)
    if (!s || p.dead) return;
    if (s.riding && this.equipped && !this.g.world.realm) { const hs = this.spawnMount(this.equipped, p.pos.x, p.pos.z, p.facing); if (hs) this.mount(hs, true); }
    else if (s.aboard) { const b = this.boats.find((x) => x.id === s.aboard); if (b && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 10) this.board(b, true); }
  }
  voice(hs, dt, d) {
    if (d > 32) return;
    hs.voiceT -= dt; if (hs.voiceT > 0) return;
    hs.voiceT = 8 + Math.random() * 20;
    this.call(hs, Math.random() < .7 ? 'low' : 'loud', (1 - d / 32) * (hs.owned ? .9 : .6));
  }
  // a mount's voice: a horse snorts and neighs, a chicken clucks and crows, a dragon rumbles and roars
  // round 33: each of the nine its own (animationConfig.voice)
  call(hs, kind, vol = 1) {
    const v = hs.def?.animationConfig?.voice, loud = kind === 'loud', pl = (n, o) => { try { audio.sfxPlay(n, o); } catch (e) { /* audio not ready */ } };
    if (hs.kind === 'chicken') {
      if (v === 'honk') { if (loud) { hs.crowT = 1; pl('cyclops_honk', { vol }); } else pl('rooster_cluck', { vol: vol * .9, pitch: .55 }); }
      else if (v === 'battle-cluck') { if (loud) { hs.crowT = .7; pl('battle_cluck', { vol }); } else pl('rooster_cluck', { vol: vol * .8, pitch: 1.12 }); }
      else if (loud) { hs.crowT = 1; sfx('rooster_crow', vol); } else sfx('rooster_cluck', vol * .8);
    } else if (hs.kind === 'dragon') {
      if (loud) { hs.roarT = 1; sfx('boss_roar', vol * .55); if (v === 'roar') pl('storm_crack', { vol: vol * .6, k: 1 }); else if (v === 'void-roar') sfx('void_hum', vol * .7); }
      else pl('dragon_growl', { vol: vol * .6, pitch: v === 'growl' ? 1.25 : v === 'void-roar' ? .7 : .9 });
    } else if (v === 'ghost-neigh') sfx(loud ? 'ghost_neigh' : 'snort', loud ? vol : vol * .5);
    else { sfx(loud ? 'neigh' : 'snort', vol); if (loud && hs.def?.visualEffects?.footfall === 'sparks') sfx('sun_chime', vol * .5); }
  }
  setLoops(k) {
    if (Math.abs(k - this.loopK) < .02) return;
    this.loopK = k;
    try { audio.setLoop('boat', k > 0 ? .3 + .5 * k : 0); audio.setLoop('sail', k > 0 ? clamp(k * 1.1, 0, 1) : 0); } catch (e) { /* audio not ready */ }
  }
  tickPlayer(dt) {
    const p = this.g.player, H = this.g.hero, B = H.stats || {};
    p.inv = Math.max(0, p.inv - dt); p.hitT = Math.max(0, p.hitT - dt); p.calmT += dt;
    for (const k of ['rollCd', 'atkCd', 'atkGapT', 'comboWin', 'atkBuf']) if (typeof p[k] === 'number') p[k] = Math.max(0, p[k] - dt);
    H.mp = Math.min(H.maxMp, H.mp + dt * .5 * (1.1 + H.level * .05 + (B.mpRegen || 0))); // round 23 (Roy): half the old rate
    if (B.hpRegen && !p.dead) H.hp = Math.min(H.maxHp, H.hp + dt * B.hpRegen);
    if (p.calmT > 6 && !p.dead) H.hp = Math.min(H.maxHp, H.hp + dt * H.maxHp * .0054); // as on foot (entities.js): 70% slower than the old .018
    if (p.skillT >= 0) {
      p.skillT += dt / (p.skillDur || .5);
      p.anim.skill = { id: p.skillAnim, t: Math.min(1, p.skillT), v: p.skillPV || 0 };
      p.skillTick?.(dt, p.skillT);
      if (p.skillT >= 1) { p.skillT = -1; p.anim.skill = null; p.skillTick = null; }
    } else if (p.drinkT >= 0) {
      p.drinkT += dt / (.7 / 1.5); p.anim.drink = p.drinkT;
      if (p.drinkT >= 1) { p.drinkT = -1; p.anim.drink = -1; }
    }
    if (p.cheerT >= 0) { p.cheerT += dt / 1.1; p.anim.cheer = p.cheerT; if (p.cheerT >= 1) { p.cheerT = -1; p.anim.cheer = -1; } }
    p.knock?.set(0, 0, 0); p.inWater = 0; p.hop = 0; p.atk = -1; p.roll = -1; p.block = false;
  }
  control(dt, ctl) {
    const p = this.g.player; if (!p) return;
    this.tickPlayer(dt);
    if (p.dead) { if (p.mounted) this.dismount(true); if (p.boat) this.leaveBoat(true); return; }
    if (p.mounted) this.ride(dt, ctl);
    else if (p.boat) this.sail(dt, ctl);
  }

  // ------------------------------------------------------------ riding
  ride(dt, ctl) {
    const g = this.g, p = g.player, hs = p.mounted, S = hs.spec, dragon = hs.kind === 'dragon';
    hs.show(true); hs.dist = 0;
    this.atkCd -= dt; this.burstCd -= dt; this.burstT -= dt; this.boostCd -= dt;
    hs.rear += (0 - hs.rear) * Math.min(1, dt * 3); hs.buck = 0; hs.hopY = 0;
    let sprint = false;
    if (hs.tameT >= 0) this.tame(dt, hs);
    else {
      const mv = ctl?.move, mag = mv ? Math.min(1, Math.hypot(mv.x, mv.y)) : 0;
      let want = null, target = 0;
      if (dragon && this.dragonBoost(dt, hs, ctl)) return; // (a ram sent the dragon off)
      if (mag > .15 && this.mountT >= 1) {
        want = Math.atan2(mv.x, mv.y);
        this.holdT = mag > .6 ? this.holdT + dt : 0;
        target = mag < .4 ? S.walk : mag < .6 ? S.trot : this.holdT > 2.4 ? S.gallop : this.holdT > 1.1 ? S.canter : S.trot;
        if (!dragon && ctl.dodge && this.burstCd <= 0) {
          this.burstT = 1.2; this.burstCd = 3; this.holdT = Math.max(this.holdT, 2.4); this.call(hs, 'low', 1);
          g.onPlayerDodge?.({ x: Math.sin(hs.heading), z: Math.cos(hs.heading) });
        }
        if (!dragon && (this.burstT > 0 || ctl.sprint)) { target = S.sprint; sprint = true; } // Shift: flat-out gallop (the rooster flaps along)
      } else this.holdT = 0;
      if (dragon && this.boostT >= 0) { target = this.boostT < .3 ? Math.max(hs.spd, S.gallop * .6) : S.sprint; if (want == null) want = hs.heading; } // the dive goes on ahead even with the stick let go
      const k = g.cheatSpeed || 1; hs.drive(dt, want, target * k, { acc: this.burstT > 0 ? 9 : dragon && this.boostT >= .3 ? 22 : S.accel || 4.5, k, keep: dragon && this.boostT >= 0 });
      // the mount speaks up now and then, and when it breaks into a gallop
      const gal = hs.spd > S.gallop * .78;
      if (gal && !this.galloping && Math.random() < .35) this.call(hs, 'loud', .7);
      this.galloping = gal;
      hs.voiceT -= dt * (gal ? 1.6 : 1);
      if (hs.voiceT < 0) { hs.voiceT = 10 + Math.random() * 18; this.call(hs, gal || Math.random() < .75 ? 'low' : 'loud', .7); }
    }
    p.pos.copy(hs.pos); p.facing = hs.heading;
    // no fighting from the saddle: a swing asks V to get down first
    if (ctl?.attack && hs.tameT < 0 && this.mountT >= 1 && this.atkCd <= 0) { this.atkCd = 4; this.g.S?.toast?.(L('אי אפשר להילחם מהאוכף. שלחי את הרכוב בכישור "לקרוא לרכוב".', "You can't fight from the saddle. Send your mount off with the Call mount skill."), 2600); }
    if (this.atkT >= 0) {
      this.atkT += dt / .42;
      if (!this.hitDone && this.atkT >= .4) {
        this.hitDone = true;
        if (this.target && !this.target.dead) this.aim = angTo(p.pos.x, p.pos.z, this.target.pos.x, this.target.pos.z);
        p.facing = this.aim; g.slashFx?.(p, this.combo); g.playerHit?.(p, 0); p.facing = hs.heading;
      }
      if (this.atkT >= 1) this.atkT = -1;
    }
    if (!p.mounted) return; // (the dragon's ram sent it off)
    hs.pose(dt, { mounted: true, graze: false, hoofVol: 1, sprint });
    this.seatRider(dt, hs);
  }
  // the dragon's Shift: one great wingbeat (.3 s), then the wings fold back along its body and it dives ahead at speed for as
  // long as Shift is held (at least a second); a monster in its path takes a heavy blow, and the dragon flies off (callMount)
  dragonBoost(dt, hs, ctl) {
    const g = this.g, p = g.player, held = !!ctl?.sprint, edge = held && !this.prevSprint;
    this.prevSprint = held;
    if (this.boostT < 0) {
      hs.fold += (0 - hs.fold) * Math.min(1, dt * 4); hs.big = -1; hs.boosting = false;
      if (edge && this.boostCd <= 0 && this.mountT >= 1) { this.boostT = 0; this.call(hs, 'loud', .5); sfx('dragon_flap', 1.2); g.shake?.(.15); }
      return;
    }
    this.boostT += dt;
    const bt = this.boostT;
    hs.big = bt < .45 ? bt / .45 : -1;
    hs.fold = bt < .3 ? 0 : Math.min(1, (bt - .3) / .25);
    hs.boosting = bt >= .3; // (the tail lashes in the dive)
    // round 31 (Roy): every few seconds of the dive another strong stroke: the wings open, beat hard and fold back again
    const su = bt > 1.9 ? ((bt - 1.9) % DIVE_STROKE) / .8 : 9;
    if (su < 1) {
      hs.fold = 1 - smooth(clamp(su / .2, 0, 1)) * (1 - smooth(clamp((su - .74) / .26, 0, 1)));
      hs.big = su;
      if (su >= .55 && (bt - dt - 1.9) % DIVE_STROKE / .8 < .55) { hs.spd = Math.min(hs.spec.sprint * 1.15 * (g.cheatSpeed || 1), hs.spd + 5); g.shake?.(.1); }
    }
    if (bt > .3 && bt - dt <= .3) { sfx('dash_start', 1); g.fx?.spawn(_v.set(hs.pos.x, hs.pos.y + 2, hs.pos.z), 18, { colors: ['#ffffff', '#e8f0ff'], speed: 9, life: .4, gravity: 0, size: .1, spread: 3 }); }
    // a wake of wind behind the dive
    const wsc = (hs.h?.scale || 1.14) / 1.75;
    if (bt > .4 && Math.random() < .6) g.fx?.spawn(_v.set(hs.pos.x - Math.sin(hs.heading) * 6 * wsc + (Math.random() - .5) * 3 * wsc, hs.pos.y + (1.5 + Math.random() * 1.5) * wsc, hs.pos.z - Math.cos(hs.heading) * 6 * wsc + (Math.random() - .5) * 3 * wsc), 1, { colors: ['#ffffff', '#dfe8f0'], speed: 1, life: .3, gravity: 0, size: .08 });
    // the ram: anything alive just ahead of the head, or under the body, once the wings are back
    if (bt > .35 && hs.spd > 12) {
      const fx = Math.sin(hs.heading), fz = Math.cos(hs.heading), hit = [], rk = clamp((hs.h?.scale || 1.14) / 1.6, .62, 1); // (round 33: the ram's reach follows the smaller dragons)
      for (const e of g.enemies || []) {
        if (e.dead || e.hidden || e.state === 'spawn' || e.noAim) continue;
        const dx = e.pos.x - hs.pos.x, dz = e.pos.z - hs.pos.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (along > -2.5 * rk && along < 6.5 * rk && side < 2.6 * rk + hitR(e) && Math.abs((e.pos.y || 0) - hs.pos.y) < 6) hit.push(e);
      }
      if (hit.length) { this.ram(hs, hit); return true; }
    }
    if (bt > 1.1 && !held) { this.boostT = -1; this.boostCd = .8; hs.big = -1; hs.boosting = false; }
  }
  ram(hs, hit) {
    const g = this.g, at = _o.set(hs.pos.x + Math.sin(hs.heading) * 3, hs.pos.y + .5, hs.pos.z + Math.cos(hs.heading) * 3);
    for (const e of hit) g.hitEnemy?.(e, 10, true, { x: hs.pos.x, y: hs.pos.y, z: hs.pos.z }, { knock: 4, stun: 1.2, snd: 'crush' });
    g.shake?.(.7); g.hitstop?.(.12); g.flash?.(.12, '#fff0d0');
    g.fx?.spawn(at, 40, { colors: ['#ffffff', '#ffd8a0', '#c9b48a', '#8a7058'], speed: 10, life: .8, gravity: 8, size: .14, spread: 2 });
    g.skillFx?.ring?.(at, { r0: .5, r1: 6, color: '#ffffff', life: .5, opacity: .7 });
    sfx('hit_crush', 1); this.call(hs, 'loud', .7);
    this.boostT = -1; this.boostCd = 1; hs.big = -1; hs.boosting = false;
    this.dismiss(true);
  }
  tame(dt, hs) {
    const g = this.g, t0 = hs.tameT; hs.tameT += dt; const tt = hs.tameT;
    hs.spd = Math.max(0, hs.spd - dt * 8); this.holdT = 0;
    hs.rear = tt > .25 && tt < 1.3 ? 1 : 0;
    if (t0 < .25 && tt >= .25) sfx('neigh', 1);
    const bt = tt - 1.55;
    if (bt > 0 && bt < 1.5) {
      const u = (bt % .5) / .5, s = Math.sin(u * PI);
      hs.buck = s * .3; hs.hopY = s * .14;
      hs.yawRate = Math.sin(bt * 6.5) * 1.8; hs.heading = wrap(hs.heading + hs.yawRate * dt);
      if (u < (bt - dt) % .5 / .5 || bt - dt <= 0) { sfx('snort', 1); g.shake?.(.12); }
    } else hs.yawRate *= Math.max(0, 1 - dt * 6);
    if (tt > 3.3) {
      hs.tameT = -1; hs.mode = 'ridden';
      // round 30: a tamed horse is a horse item of its coat, put in the Mount slot; this one is her summoned mount now
      const old = this.active; if (old && old !== hs) this.vanish(old, true);
      hs.owned = true; hs.itemId = STARTER_HORSE; this.active = hs; // (round 33: a tamed horse is a Bronze Warhorse in the satchel)
      say(g, TXV.tamed, 3500);
      g.flags.vehHorse = hs.coat;
      sfx('neigh', 1);
      this.giveMount(hs.itemId, { equip: true, quiet: true });
    }
  }
  seatRider(dt, hs) {
    const p = this.g.player, r = p.rig, h = hs.h;
    h.root.updateMatrixWorld(true);
    h.seat.getWorldPosition(_v); h.seat.getWorldQuaternion(_q);
    if (this.atkT >= 0) _q.multiply(_q2.setFromAxisAngle(_Y, this.twist * Math.sin(PI * Math.min(1, this.atkT * 1.2)) * .8));
    if (this.mountWait > 0) { // round 33: the summoned mount makes its entrance (a rear, a salute, a dragon coming down) before she jumps on
      this.mountWait -= dt;
      r.root.position.copy(this.from); r.root.quaternion.copy(this.fromQ);
      const A = p.anim; A.ride = false; A.sit = false; A.moving = false; A.attackT = -1;
      animateRig(r, dt, A);
      if (this.mountWait <= 0) sfx('mount', 1);
      return;
    }
    if (this.mountT < 1) {
      this.mountT = Math.min(1, this.mountT + dt / .45); const e = smooth(this.mountT);
      r.root.position.lerpVectors(this.from, _v, e); r.root.position.y += Math.sin(PI * e) * .7;
      r.root.quaternion.slerpQuaternions(this.fromQ, _q, e);
    } else { r.root.position.copy(_v); r.root.quaternion.copy(_q); }
    const A = p.anim;
    A.ride = true; A.rideBob = h.cycle; A.sit = false; A.moving = false; A.roll = -1; A.block = false;
    A.attackT = this.atkT; A.combo = this.combo; A.style = p.W?.style || A.style;
    A.stagger = p.hitT > 0 ? p.hitT : hs.buck > .12 ? .12 : 0;
    animateRig(r, dt, A);
  }
  mount(hs, quiet, wait) {
    const p = this.g.player; if (!p || p.mounted || p.boat || p.dead) return;
    if (!hs.owned && this.combatBlocked()) { say(this.g, TXM.combat, 2500); return; } // (taming a wild horse mid-fight: no)
    hs.show(true);
    this.from.copy(p.rig.root.position); this.fromQ.copy(p.rig.root.quaternion); this.mountT = quiet ? 1 : 0;
    p.mounted = hs; p.atk = -1; p.roll = -1; p.block = false; p.anim.moving = false;
    hs.mode = 'ridden'; hs.spd = 0; hs.yawRate = 0; hs.delay = 0;
    this.atkT = -1; this.holdT = 0; this.burstT = 0; this.hopOff = null;
    this.mountWait = quiet ? 0 : wait || 0;
    if (!quiet && !this.mountWait) sfx('mount', 1);
    if (!hs.owned) { hs.tameT = 0; say(this.g, TXV.taming, 2600); } else hs.tameT = -1;
  }
  // T, or forced (teleport, death, realm): she slides off to safe ground at the side, the horse stays and grazes
  dismount(force, quiet) {
    const g = this.g, p = g.player, hs = p?.mounted; if (!hs) return;
    if (hs.tameT >= 0 && !force) return;
    if (hs.tameT >= 0) { hs.tameT = -1; hs.rear = 0; } // taming broken off: it stays wild
    const w = g.world, h = hs.heading, lx = Math.cos(h), lz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
    let spot = null;
    for (const [ox, oz] of [[lx * 1.5, lz * 1.5], [-lx * 1.5, -lz * 1.5], [lx * 2.4, lz * 2.4], [-lx * 2.4, -lz * 2.4], [-fx * 2.8, -fz * 2.8], [fx * 2.8, fz * 2.8]]) {
      const x = hs.pos.x + ox, z = hs.pos.z + oz;
      if (w.depthAt(x, z) < .6 && w.walkable(p, hs.pos.x, hs.pos.z, x, z)) { spot = { x, z }; break; }
    }
    if (!spot) spot = { x: hs.pos.x + lx * 1.5, z: hs.pos.z + lz * 1.5 };
    p.mounted = null;
    hs.mode = 'idle'; hs.modeT = 10 + Math.random() * 8; hs.home = { x: hs.pos.x, z: hs.pos.z }; hs.roam = 5; hs.buck = 0; hs.hopY = 0;
    // round 33: unless forced she hops down from the saddle to the spot (updateHop draws the arc after her own update)
    this.hopOff = force || quiet === 'instant' || this.mountWait > 0 ? null : { t: 0, from: p.rig.root.position.clone(), q: p.rig.root.quaternion.clone() };
    this.mountWait = 0;
    p.pos.set(spot.x, 0, spot.z); w.resolve(p.pos, p.radius || .4); p.pos.y = w.ground(p.pos.x, p.pos.z);
    p.facing = h;
    const A = p.anim; A.ride = false; A.rideBob = 0; A.attackT = -1; A.moving = false; A.stagger = 0;
    this.atkT = -1; this.mountT = 1; this.boostT = -1; hs.fold = 0; hs.big = -1; hs.boosting = false;
    p.rig.root.quaternion.identity(); p.hop = 0; p.sync();
    if (!force && !quiet) sfx('dismount', 1);
    if (force && hs === this.active) this.vanish(hs, true); // (a teleport, a fall, a scene: the summoned mount goes; she can call it again)
  }
  // round 30: the old whistle (H) is the Call mount skill now
  whistle() { return this.callMount(); }
  // ------------------------------------------------------------ mounts as items (mounts.js)
  // is her own summoning barred? In a fight, once she has struck a blow (round 30, Roy). WORLD's g.inCombat (a flag, or a
  // function) and g.hasAttacked are used when present; else her last blow (main.js g.fightAt) inside this fight counts.
  inFight() { const g = this.g; return typeof g.inCombat === 'function' ? !!g.inCombat() : !!g.inCombat; }
  trackCombat() {
    const g = this.g, inC = this.inFight();
    if (inC && !this.wasInC) this.combatStart = g.time;
    this.wasInC = inC;
  }
  combatBlocked() {
    const g = this.g; if (!this.inFight()) return false;
    if (typeof g.hasAttacked === 'function') return !!g.hasAttacked();
    if (typeof g.hasAttacked === 'boolean') return g.hasAttacked;
    return (g.fightAt ?? -99) >= this.combatStart - 1.5;
  }
  // the skill / H: summon the equipped mount and ride it; riding, send it away
  callMount() {
    const g = this.g, p = g.player; if (!p || p.dead || g.cutscene) return false;
    if (p.mounted) { if (p.mounted.tameT >= 0 || this.mountT < 1) return false; this.dismiss(); return true; }
    if (g.world.realm || p.boat) { say(g, TXM.notHere, 2500); return false; }
    if (!this.owned.length) { say(g, TXM.none, 2500); return false; }
    if (!this.equipped) { say(g, TXM.noneEquipped, 3500); return false; }
    if (this.combatBlocked()) { say(g, TXM.combat, 2500); return false; }
    if (p.busy?.() || p.drag) return false;
    const M = MOUNTS[this.equipped], mv = M.movementConfig;
    if (this.isLocked(this.equipped)) { say(g, TXM.level(M.name, M.requiredLevel), 3000); return false; }
    // deep water: only a dragon (it flies), the Styx (it treads the sea) and the Cyclopean Fowl (it wades deep) come
    const deepOk = mv.flying ? 1e9 : Math.max(.9, mv.waterWalk || 0, (mv.wade || 0) - .3);
    if ((p.swimming && !mv.flying && !mv.waterWalk) || g.world.depthAt(p.pos.x, p.pos.z) > deepOk) { say(g, TXM.tooDeep, 2500); return false; }
    let hs = this.active;
    if (hs && (hs.itemId !== this.equipped || hs.tameT >= 0)) { this.vanish(hs, true); hs = null; }
    if (hs) { hs.pos.set(p.pos.x, 0, p.pos.z); hs.pos.y = hs.flying ? hs.flyY() : hs.footY(); hs.heading = p.facing; hs.spd = 0; hs.show(true); }
    else hs = this.spawnMount(this.equipped, p.pos.x, p.pos.z, p.facing);
    if (!hs) return false;
    // round 33: its entrance (animationConfig.mount) plays while she waits a beat, then she jumps up
    hs.entryT = 0;
    this.puff(hs, true);
    hs.pose(0, {});
    this.mount(hs, false, hs.kind === 'dragon' ? .7 : hs.kind === 'chicken' ? .38 : .32);
    if (hs.def?.visualEffects?.dive === 'lightning') { sfx('storm_crack', .8); g.flash?.(.08, '#bff4ff'); }
    if (hs.def?.visualEffects?.footfall === 'quake') g.shake?.(.25);
    if (g.hero?.cds) g.hero.cds[MOUNT_SKILL] = SKILLS_CD;
    this.call(hs, 'loud', .8);
    return true;
  }
  // a mount of this item, out in the world beside her (not ridden yet)
  spawnMount(id, x, z, heading) {
    const M = MOUNTS[id]; if (!M) return null;
    if (this.active) this.vanish(this.active, true);
    const hs = new Horse(this, { id: 'summon_' + id, itemId: id, coat: M.modelConfig.coat, x, z, heading, owned: true, roam: 3 });
    if (!hs.flying) hs.pos.y = hs.footY();
    hs.mode = 'idle'; hs.modeT = 8; hs.tameT = -1;
    this.horses.push(hs); this.active = hs; hs.show(true); hs.pose(0, {});
    return hs;
  }
  // send the ridden (or standing) mount away: she gets down, it vanishes in a swirl
  dismiss(quiet) {
    const p = this.g.player, hs = p?.mounted || this.active; if (!hs) return;
    if (p.mounted === hs) this.dismount(false, true);
    this.leave(hs, quiet);
    if (this.g.hero?.cds) this.g.hero.cds[MOUNT_SKILL] = SKILLS_CD;
  }
  // round 33: sent off, it goes its own way (animationConfig.dismount): a horse trots off, a chicken runs, the Cyclopean
  // stomps away, a dragon takes off and climbs; then it is gone in a swirl of its colours
  leave(hs, quiet) {
    if (!hs) return;
    if (!hs.shown || this.g.world.realm) { this.vanish(hs, quiet); return; }
    const i = this.horses.indexOf(hs); if (i >= 0) this.horses.splice(i, 1);
    if (this.active === hs) this.active = null;
    hs.mode = 'leave'; hs.entryT = -1; hs.fold = 0; hs.big = -1; hs.boosting = false; hs.tameT = -1;
    this.leaving.push({ hs, t: 0, dur: hs.kind === 'dragon' ? 1.5 : hs.def?.movementConfig?.stomp ? 1.5 : 1.15, turn: (Math.random() - .5) * .8 });
    if (!quiet) sfx('mount_dismiss', .6);
    this.call(hs, 'loud', .55);
  }
  updateLeaving(dt) {
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const L0 = this.leaving[i], hs = L0.hs; L0.t += dt / L0.dur;
      const d = hs.dist = Math.hypot(hs.pos.x - this.g.player.pos.x, hs.pos.z - this.g.player.pos.z);
      if (L0.t >= 1 || !hs.h) { this.leaving.splice(i, 1); if (hs.shown) this.puff(hs, false, true); hs.show(false); continue; }
      const S = hs.spec, tgt = hs.kind === 'dragon' ? S.trot : S.stomp ? S.trot : hs.kind === 'chicken' ? S.canter : S.canter * .9;
      hs.drive(dt, hs.heading + L0.turn * dt * 2, tgt, { acc: 8 });
      hs.pose(dt, { leave: L0.t, hoofVol: d < 30 ? (1 - d / 30) * .7 : 0, sprint: hs.kind === 'chicken' });
    }
  }
  // her hop down from the saddle: an arc from the seat to where she stands (drawn after her own update moved the rig)
  updateHop(dt) {
    const H = this.hopOff, p = this.g.player; if (!H) return;
    if (p.mounted || p.boat || p.dead) { this.hopOff = null; return; }
    H.t = Math.min(1, H.t + dt / .42); const e = smooth(H.t), r = p.rig.root;
    // round 33 fix (Roy: "after getting off she no longer attacks toward the mouse"): the target is her pure yaw, built from
    // p.facing. Copying r.quaternion back kept the seat's tilt, and a yaw past 90 degrees decomposes (Euler XYZ) as x = z = PI;
    // Player.sync only ever sets rotation.y, so those stayed and she was drawn facing PI - facing for the rest of the game.
    _o.copy(r.position); _q.setFromAxisAngle(_Y, p.facing);
    r.position.lerpVectors(H.from, _o, e); r.position.y += Math.sin(PI * e) * .55;
    r.quaternion.slerpQuaternions(H.q, _q, e);
    if (H.t >= 1) { this.hopOff = null; r.position.copy(_o); r.rotation.set(0, p.facing, 0); sfx('dismount', .8); }
  }
  // round 33: a mount above her level stays in the satchel, locked, until she reaches it (not one she had before round 33)
  isLocked(id) { const M = MOUNTS[id], H = this.g.hero; return !!M && !this.legacy.has(id) && ((isOnline() ? H?.level : H?.gateLevel ?? H?.level) || 1) < M.requiredLevel; } // (Roy 05.12, campaign only: her gate, rpg.js gateLevel, so the side quests' mounts ride once chapter 20 is done; online her level, as before)
  vanish(hs, quiet) {
    if (!hs) return;
    if (this.g.player?.mounted === hs) { this.g.player.mounted = null; const A = this.g.player.anim; A.ride = false; this.g.player.rig.root.quaternion.identity(); }
    if (hs.shown && !quiet) this.puff(hs, false);
    else if (hs.shown) this.puff(hs, false, true);
    hs.show(false);
    const i = this.horses.indexOf(hs); if (i >= 0) this.horses.splice(i, 1);
    if (this.active === hs) this.active = null;
  }
  // the swirl of a summoning (or a sending off): motes in the mount's colours rising round it
  puff(hs, coming, silent) {
    const g = this.g, M = MOUNTS[hs.itemId] || {}, big = (hs.kind === 'dragon' ? 1.4 : 1) * (hs.h?.scale || 1);
    const cols = M.visualEffects?.summon || ['#ffffff', '#ffe8a0', '#c8b48a'];
    g.fx?.spawn(_v.set(hs.pos.x, hs.pos.y + 1 * big, hs.pos.z), Math.round(14 * big), { colors: cols, speed: 2.6 * big, life: .55, gravity: -1.5, size: .08 * big, spread: 1.2 * big, up: .6 });
    g.skillFx?.ring?.(_v.set(hs.pos.x, hs.pos.y + .1, hs.pos.z), { r0: .3, r1: 2.6 * big, color: cols[1] || '#fff2c8', life: .5, opacity: .7 });
    if (!silent) sfx(coming ? 'mount_summon' : 'mount_dismiss', .9);
  }
  // the satchel: a mount found, bought or tamed. o: {equip, quiet}. The first one brings the skill and its note.
  giveMount(id, o = {}) {
    const g = this.g, M = MOUNTS[id]; if (!M) return false;
    const fresh = !this.owned.includes(id);
    if (fresh) this.owned.push(id);
    if (o.equip || !this.equipped) this.equipped = id;
    if (fresh && !o.quiet) {
      iconFor(id).then((icon) => g.ui?.itemGet?.({ name: M.name, icon, id })).catch(() => g.ui?.itemGet?.({ name: M.name, id }));
      sfx('levelup', .8);
    }
    this.grantSkill();
    g.syncHud?.(true); g.autosave?.();
    return fresh;
  }
  grantSkill() {
    const g = this.g, H = g.hero; if (!H) return;
    if (!H.skills.includes(MOUNT_SKILL)) H.skills.push(MOUNT_SKILL); // (not seated on a place of its own: it rides on H; bindable in the satchel)
    if (!g.flags?.mountHelp) this.helpDue = true;
  }
  // the note on how to call a mount, once, when the game is free to show it
  showHelp() {
    const g = this.g, U = g.ui, p = g.player;
    if (!U?.overlay || g.state !== 'play' || g.cutscene || g.paused || p?.dead || U.invOpen || U.mapOpen || U.questOpen || U.talking || U.modal || document.querySelector('.overlay')) return;
    this.helpDue = false; g.flags.mountHelp = 1;
    const key = keyName(g);
    // (nopause, Roy 26.10: a window like the others, the game runs on under it; Esc closes it too, main.js)
    const o = U.overlay('mounthelp', `<h2>${t(TXM.helpTitle)}</h2><p>${t(TXM.helpBody(key))}</p><button class="slab" data-a="go">${t(TXM.helpOk)}</button>`);
    const go = () => { U.closeOverlay('mounthelp'); sfx('ui', 1); g.autosave?.(); };
    o.querySelector('[data-a=go]').onclick = go;
    setTimeout(() => o.querySelector('button')?.focus(), 30);
  }
  equipMount(id) {
    id = id ? migrateMountId(id) : null;
    if (id && !this.owned.includes(id)) return false;
    if (id && this.isLocked(id)) { say(this.g, TXM.level(MOUNTS[id].name, MOUNTS[id].requiredLevel), 3000); return false; }
    this.equipped = id || null;
    const p = this.g.player;
    if (this.active && this.active.itemId !== this.equipped && p?.mounted !== this.active) this.vanish(this.active); // (the ridden one stays until she sends it off)
    this.g.autosave?.();
    return true;
  }
  // the satchel's Mount slot (main.js invData): owned mounts as gear-like records
  // round 33: one clean record per mount (25.4) for the UI's Mounts section: {id, name, description, species, speciesName,
  // requiredLevel, movementConfig, bonusText, source, icon (a promise of a data URL), owned, equipped, locked}. No rarity.
  mountRecord(id) {
    const M = MOUNTS[id], owned = this.owned.includes(id), locked = this.isLocked(id);
    return {
      id, slot: 'mount', kind: M.species, species: M.species, speciesName: SPECIES[M.species].name,
      name: M.name, description: M.description, desc: M.description, source: M.source, bonusText: M.bonusText,
      requiredLevel: M.requiredLevel, minLevel: this.legacy.has(id) ? 0 : M.requiredLevel, movementConfig: M.movementConfig, flying: M.flying,
      icon: iconFor(id), owned, equipped: this.equipped === id, locked, legacy: this.legacy.has(id), copies: 1,
    };
  }
  // the satchel's Mount slot (main.js invData): the mounts she owns
  mountList() { return this.owned.map((id) => this.mountRecord(id)); }
  // all nine in catalogue order (horses, chickens, dragons), owned or not: the collection page
  // (BETA ONLINE, Roy 27.10: only the ones she owns; nine dark tiles at the start read as nine mounts given away)
  mountCollection() { return MOUNT_IDS.filter((id) => this.owned.includes(id)).map((id) => this.mountRecord(id)); } // (Roy 28.10: the satchel shows only the mounts she owns, campaign and online)
  // BETA ONLINE (Roy 27.10: "you aren't supposed to get all the MOUNTS at the start"). A new character owns none: as in the
  // campaign, the first horse is tamed from a wild herd or bought from a town's trader, the rest are rare boss spoils
  // (bossLoot). A save that owns all nine got them some other way (a test or dev start, MAX): which of them were earned
  // can't be told, so it keeps the Bronze Warhorse only; otherwise a rare one far above the level it could drop at
  // (bossLoot: up to 20 levels above hers) goes. No old-save leniency online (legacy: the campaign's round 30 saves).
  // A mount kept brings its Call Mount skill back (the server's skill list doesn't hold it, play.js onlineSave).
  onlineMounts(g) {
    const lv = g.hero?.level || 1, n0 = this.owned.length;
    this.legacy.clear();
    if (MOUNT_IDS.every((id) => this.owned.includes(id))) this.owned = [STARTER_HORSE];
    else this.owned = this.owned.filter((id) => id === STARTER_HORSE || MOUNTS[id].requiredLevel <= lv + 20);
    if (!this.owned.includes(this.equipped)) this.equipped = this.owned[0] || null;
    if (this.owned.length !== n0) { this.mountsFixed = n0 - this.owned.length; console.info('[mounts] online save corrected:', n0, '->', this.owned.length); }
    const H = g.hero; if (H && this.owned.length && !H.skills.includes(MOUNT_SKILL)) H.skills.push(MOUNT_SKILL);
  }
  // MAX (cheats.js): every mount
  giveAllMounts() {
    for (const id of MOUNT_IDS) if (!this.owned.includes(id)) this.owned.push(id);
    if (!this.equipped) this.equipped = this.isLocked('mount_olympus_storm') ? STARTER_HORSE : 'mount_olympus_storm';
    this.grantSkill();
  }
  // a boss falls: a very small chance it leaves a rare mount. Round 33: a mount she lacks, of her level or up to 20 above it
  // (a chicken ~1 in 80, a horse ~1 in 100, a dragon ~1 in 170 boss kills)
  bossLoot(e) {
    if (!e || e.story && !e.boss) return null;
    const lv = this.g.hero?.level || 1, left = RARE_MOUNTS.filter((id) => !this.owned.includes(id) && MOUNTS[id].requiredLevel <= lv + 20);
    if (!left.length) return null;
    const P = { chicken: 1 / 80, horse: 1 / 100, dragon: 1 / 170 };
    let u = Math.random(), id = null;
    for (const sp of ['dragon', 'horse', 'chicken']) {
      const pool = left.filter((x) => MOUNTS[x].species === sp); if (!pool.length) continue;
      if (u < P[sp]) { id = pool[Math.floor(Math.random() * pool.length)]; break; }
      u -= P[sp];
    }
    if (!id) return null;
    this.giveMount(id);
    say(this.g, TXM.found(MOUNTS[id].name), 6000);
    return id;
  }
  horseMarker() {
    const hs = this.active, p = this.g.player; if (!hs || hs === p?.mounted || this.g.world.realm) return null;
    return { id: 'horse', x: hs.pos.x, z: hs.pos.z, name: t(TXV.yourHorse) };
  }

  // ------------------------------------------------------------ boats
  nearBoat(px, pz, r) {
    let best = null, bd = r;
    for (const b of this.boats) {
      if (!b.model?.root.parent || b === this.g.player.boat) continue;
      const d = axisDist(px, pz, b.pos.x, b.pos.z, b.heading, 2.1);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  nearHorse(px, pz, r) {
    let best = null, bd = r;
    for (const hs of this.horses) {
      if (!hs.shown || hs.spd > 3 || hs.dist > 6) continue;
      const d = axisDist(px, pz, hs.pos.x, hs.pos.z, hs.heading, hs.halfLen) - (hs.radius - .8);
      if (d < bd) { bd = d; best = hs; }
    }
    return best;
  }
  // where she can step out: dry land close by, else (round 23: the long flat beaches of the islands, where the boat grounds
  // far out) water shallow enough to wade ashore from
  findShore(b) { return this.shoreAt(b, .08, 9.5) || (b.grounded || b.spd < .5 ? this.shoreAt(b, .5, 9.5) : null); }
  shoreAt(b, maxD, maxR) {
    const w = this.g.world;
    for (let r = 2; r <= maxR; r += 1.5) {
      let best = null, bs = Infinity;
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * PI2, x = b.pos.x + Math.sin(a) * r, z = b.pos.z + Math.cos(a) * r;
        if (w.depthAt(x, z) > maxD || !w.inBounds(x, z)) continue;
        const h = w.ground(x, z); if (h - b.pos.y > 2.5) continue; // not up a cliff
        const s = Math.abs(wrap(a - b.heading)); // prefer ahead of the bow
        if (s < bs) { bs = s; best = { x, z }; }
      }
      if (best) return best;
    }
    return null;
  }
  board(b, quiet) {
    const p = this.g.player; if (!b || !p || p.boat || p.dead) return;
    if (p.mounted) this.dismount(true, true);
    this.showBoat(b, true);
    this.from.copy(p.rig.root.position); this.fromQ.copy(p.rig.root.quaternion); this.boardT = quiet ? 1 : 0;
    p.boat = b; b.beached = false; b.rudder = 0; b.spd = 0; this.shore = null; this.shoreT = 0;
    p.atk = -1; p.roll = -1; p.block = false;
    if (!quiet) sfx('board', 1);
    // the island's boat, once chapter 4 is over: which way the Last Island lies (once)
    if (b === this.isleB && !quiet && !this.sea?.overboard && this.g.story?.done?.has?.('c4_end') && !this.g.flags.seaIsleHint) { this.g.flags.seaIsleHint = 1; say(this.g, TXV.isleSail, 6000); }
    this.sea?.onBoard(b);
  }
  disembark() { const p = this.g.player; if (p?.boat && this.shore) this.leaveBoat(false, this.shore); }
  leaveBoat(force, spot) {
    const g = this.g, w = g.world, p = g.player, b = p?.boat; if (!b) return;
    p.boat = null; b.spd = 0; b.rudder = 0; b.yawRate = 0;
    if (!spot && !force) spot = this.shore || this.findShore(b);
    if (spot) { p.pos.set(spot.x, w.ground(spot.x, spot.z), spot.z); p.facing = angTo(b.pos.x, b.pos.z, spot.x, spot.z); }
    b.beached = b.grounded || w.depthAt(b.pos.x, b.pos.z) < 1.2;
    const A = p.anim; A.sit = false; A.moving = false; A.attackT = -1;
    this.unrowPose(); this.wake.wet.clear();
    p.rig.root.quaternion.identity(); p.hop = 0; p.sync();
    this.setLoops(0); this.shore = null; this.boardT = 1;
    if (!force) sfx('board', .8);
  }
  sail(dt, ctl) {
    const g = this.g, w = g.world, p = g.player, b = p.boat;
    this.showBoat(b, true);
    this.blockMsgT -= dt;
    const mv = ctl?.move, mag = mv ? Math.min(1, Math.hypot(mv.x, mv.y)) : 0;
    let throttle = 0, rudT = 0;
    if (mag > .15 && this.boardT >= 1) {
      const d = wrap(Math.atan2(mv.x, mv.y) - b.heading);
      rudT = clamp(d * 1.4, -1, 1); throttle = mag * (Math.abs(d) > 2.2 ? .3 : 1);
    }
    b.rudder += (rudT - b.rudder) * Math.min(1, dt * 2.2);
    const depth = w.depthAt(b.pos.x, b.pos.z);
    // round 30 (Roy): the boat to the Last Island (chapter 4 on) is half again as fast, and Shift drives any boat on harder
    // (a 60% boost, gathered twice as quickly), easing back when it is let go
    const fast = b.id === 'boat_noreturn' ? 1.5 : 1, boost = ctl?.sprint && throttle > 0 ? 1.6 : 1;
    const vmax = BOAT_MAX * fast * boost * clamp((depth - .6) / 2.4, .15, 1);
    const target = throttle * vmax;
    b.spd += clamp(target - b.spd, -dt * (throttle > 0 ? 3 : 1.4), dt * 2.6 * fast * (boost > 1 ? 2 : 1));
    if (b.spd < .01) b.spd = 0;
    // v31 (Roy): she rows, and Shift rows faster: strokes a second with the throttle, half again as quick on Shift. The phase
    // of the stroke only runs forward (props.js animateBoat); the hull surges on each drive and glides through the recovery
    const rate = throttle > 0 ? (.48 + .32 * throttle) * (boost > 1 ? 1.6 : 1) : 0;
    b.yawRate = b.rudder * (.45 + Math.min(1, b.spd / 5) * .45);
    b.heading = wrap(b.heading + b.yawRate * dt);
    if (b.spd > 0) {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), step = b.spd * dt * (1 + .2 * (b.model?.drive || 0));
      const nx = b.pos.x + fx * step, nz = b.pos.z + fz * step;
      // shallow water ahead that is not getting deeper grounds her. Measured a metre ahead of the bow, not one frame's step: from
      // a standstill that step is a few millimetres, too little for a gentle beach to show any slope, and a boat drawn up on the
      // sand (round 23: the island's boat) could never put out to sea
      const bow0 = w.depthAt(b.pos.x + fx * 2.3, b.pos.z + fz * 2.3), bow1 = w.depthAt(b.pos.x + fx * 3.3, b.pos.z + fz * 3.3);
      const msg = g.seaBlocked?.(nx, nz);
      if (msg) {
        b.pos.x -= fx * 2.5; b.pos.z -= fz * 2.5; b.spd = 0;
        if (this.blockMsgT <= 0) { say(g, msg, 3500); this.blockMsgT = 4; }
      } else if (!w.inBounds(nx, nz) || (bow1 < .6 && bow1 <= bow0 + .004)) {
        if (!w.inBounds(nx, nz) && this.blockMsgT <= 0) { say(g, { he: 'מכאן והלאה הים אינסופי. כדאי לחזור.', en: 'Past here the sea has no end. Better turn back.' }, 3500); this.blockMsgT = 4; } // (round 30: the edge of the map says so, not a silent wall)
        if (b.spd > 4) { g.shake?.(.2); sfx('splash', .8); }
        b.spd = 0; b.grounded = true;
      } else {
        const ox = b.pos.x, oz = b.pos.z; b.pos.x = nx; b.pos.z = nz; b.grounded = false;
        // a rock or a pier in the way stops the boat (round 23: it used to keep its full speed, pressed against it for good)
        if (w.resolve(b.pos, 1.1) && Math.hypot(b.pos.x - ox, b.pos.z - oz) < step * .5) { if (b.spd > 5) { g.shake?.(.15); sfx('splash', .6); } b.spd *= Math.pow(.02, dt); }
      }
    }
    b.pos.y = this.boatY(b);
    const m = b.model;
    m.root.position.copy(b.pos); m.root.rotation.y = b.heading;
    animateBoat(m, dt, { speed: b.spd / BOAT_MAX, turn: -b.rudder, rate: this.boardT >= 1 ? rate : 0, steer: b.rudder, ...this.swell(b) });
    // V on the rowing thwart, facing the stern as a rower does (v31)
    m.root.updateMatrixWorld(true);
    m.seat.getWorldPosition(_v); m.seat.getWorldQuaternion(_q);
    _v.add(_o.set(0, -SEAT_DROP, SEAT_FWD).applyQuaternion(_q));
    _q.multiply(_q2.setFromAxisAngle(_Y, PI));
    const r = p.rig;
    if (this.boardT < 1) {
      this.boardT = Math.min(1, this.boardT + dt / .5); const e = smooth(this.boardT);
      r.root.position.lerpVectors(this.from, _v, e); r.root.position.y += Math.sin(PI * e) * .6;
      r.root.quaternion.slerpQuaternions(this.fromQ, _q, e);
    } else { r.root.position.copy(_v); r.root.quaternion.copy(_q); }
    p.pos.copy(b.pos); p.facing = b.heading;
    const A = p.anim; A.sit = true; A.ride = false; A.moving = false; A.roll = -1; A.block = false; A.attackT = -1;
    A.stagger = p.hitT > 0 ? p.hitT : 0;
    animateRig(r, dt, A);
    this.rowPose(r, m);
    // the wake, the bow wave and the oars' splashes (boatwake.js)
    try { this.wake.update(dt, b, m); } catch (e) { console.warn('boat wake', e); }
    this.setLoops(Math.min(1, Math.round(b.spd / BOAT_MAX * 50) / 50));
    // where she could step ashore
    this.shoreT -= dt;
    if (this.shoreT < 0) { this.shoreT = .25; this.shore = b.spd < 5 || b.grounded ? this.findShore(b) : null; }
  }

  // v31: the sea's swell under the boat (the water's own wave, water.js VS, felt along her length and across her beam)
  swell(b) {
    const w = this.g.world, T = w.water?.uniforms?.uTime?.value || 0, open = clamp((w.depthAt(b.pos.x, b.pos.z) - 1) / 4, 0, 1);
    if (!open) return { heave: 0, pitch: 0, roll: 0 };
    const H = (x, z) => (Math.sin(x * .21 + T * 1.3) + Math.sin(z * .17 - T * 1.1)) * .045 * open;
    const fx = Math.sin(b.heading), fz = Math.cos(b.heading), x = b.pos.x, z = b.pos.z;
    const bow = H(x + fx * 2.3, z + fz * 2.3), st = H(x - fx * 2.3, z - fz * 2.3), sr = H(x + fz, z - fx), sl = H(x - fz, z + fx);
    return { heave: H(x, z), pitch: -(bow - st) / 4.6 * 3, roll: (sr - sl) / 2 * 3 };
  }
  // v31 (Roy: "VAL in the middle rowing, a real rowing animation"): her body swings with the stroke (forward to the catch,
  // laid back at the finish), her head steady, her hands on the two grips wherever the oars are; her weapon is put away
  rowPose(r, m) {
    const S = m.stroke, K = this.boardT < 1 ? 0 : (m.rowK || 0), T = r.torso; if (!S || !T) return;
    T.rotation.x = lerp(T.rotation.x, S.lean, K * .9 + .1);
    if (r.head) r.head.rotation.x += (-S.lean * .55 - r.head.rotation.x) * .9;
    for (const w of [r.weaponR, r.sword, r.weaponL, r.shield]) if (w && w.visible) { w.visible = false; (this.rowHid ||= new Set()).add(w); }
    r.root.updateMatrixWorld(true);
    for (const oar of m.oars) {
      const side = oar.userData.side > 0 ? 'R' : 'L', A = side === 'L' ? r.armL : r.armR; if (!A?.parent) continue; // (each hand the oar on its own side)
      oar.updateMatrixWorld(true); oar.localToWorld(_v.copy(oar.userData.grip));
      A.parent.worldToLocal(_v);
      armIK(r, side, _v, this.boardT < 1 ? smooth(this.boardT) : 1, _o.set(side === 'L' ? -.8 : .8, -.3, -.6));
    }
  }
  unrowPose() { for (const w of this.rowHid || []) w.visible = true; this.rowHid?.clear(); }

  // ------------------------------------------------------------ T prompt
  prompt() {
    const g = this.g, p = g.player; if (!p || g.world.realm || p.dead) return null;
    if (p.boat) {
      if (!this.shore || (p.boat.spd > 4.5 && !p.boat.grounded) || this.boardT < 1) return null;
      return this._pAshore ||= { label: TX.disembark, use: () => this.disembark() };
    }
    // round 31 (Roy): T never mounts or gets her down from her own mount: only the Call mount skill summons and sends it
    // off. (A wild horse of a herd is still tamed by climbing on it with T: it is not a mount of hers yet.)
    if (p.mounted) {
      const hs = p.mounted; if (hs.tameT >= 0 || this.mountT < 1) return null;
      const b = hs.spd < 3 ? this.nearBoat(p.pos.x, p.pos.z, 3.4) : null;
      if (b) return { label: TX.board, use: () => this.board(b) };
      return null;
    }
    if (p.busy?.()) return null;
    const hs = this.nearHorse(p.pos.x, p.pos.z, 2.2);
    if (hs && !hs.owned) return { label: TX.mount, use: () => this.mount(hs) };
    const ob = this.sea?.overboard; // in the water beside her own boat (a shark threw her out): a wider reach, its own words
    const b = ob && ob.model?.root.parent && axisDist(p.pos.x, p.pos.z, ob.pos.x, ob.pos.z, ob.heading, 2.1) < 3.8 ? ob : this.nearBoat(p.pos.x, p.pos.z, 2.8);
    if (b) return { label: this.sea?.climbLabel(b) || b.label || TX.board, use: () => this.board(b) };
    return null;
  }

  // ------------------------------------------------------------ horses for sale (see HORSES FOR SALE above)
  // the coat of the horse this town trader has for sale, or null
  saleFor(npc) {
    if (!npc || npc.role !== 'trader' || npc.inside || this.g.flags?.['horseSold_' + npc.id]) return null;
    const h = hashS(npc.id + ':horse'), coats = Object.keys(COAT_NAME);
    return (h % 1000) / 1000 < SALE_CHANCE ? coats[(h >>> 12) % coats.length] : null;
  }
  // the coat of the horse standing by this trader for sale right now (what the shop lists), or null
  forSale(npc) { return this.sales.get(npc)?.coat || null; }
  // room for a whole horse along its length, clear of walls, stalls, signs, water and steps
  saleRoom(x, z, a, npc) {
    const w = this.g.world, y0 = w.ground(x, z), fx = Math.sin(a), fz = Math.cos(a), sp = npc.S?.spots || {};
    const keep = [...(sp.stalls || []).flatMap((s) => [s.front, s.back]), sp.well, ...(sp.plaza || []), npc.sign?.position].filter(Boolean);
    for (const u of [-1.05, -.5, 0, .5, 1.05]) {
      const px = x + fx * u, pz = z + fz * u;
      if (w.collide.blocked(px, pz, .42) || w.depthAt(px, pz) > 0 || Math.abs(w.ground(px, pz) - y0) > .45) return false;
      for (const k of keep) if (k !== npc.spot && Math.hypot(k.x - px, k.z - pz) < 1.1) return false;
      for (const o of this.g.villagers?.values() || []) if (o !== npc && Math.hypot(o.pos.x - px, o.pos.z - pz) < 1) return false;
    }
    return true;
  }
  addSale(npc) {
    const coat = this.saleFor(npc); if (!coat) return;
    const g = this.g, w = g.world, f = npc.rig.root.rotation.y, fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f);
    let at = null;
    for (const [side, out, ahead, turn] of SALE_SPOTS) {
      const x = npc.pos.x + rx * side * out + fx * ahead, z = npc.pos.z + rz * side * out + fz * ahead, a = f + turn * side;
      if (this.saleRoom(x, z, a, npc)) { at = { x, z, a }; break; }
    }
    if (!at) { this.sales.set(npc, null); return; } // no room by this stall: no horse here
    const hs = new Horse(this, { id: 'sale_' + npc.id, coat, x: at.x, z: at.z, heading: at.a, roam: 0 });
    hs.show(true);
    const rope = new LeadRope(null); g.scene.add(rope.mesh);
    const cols = [-.8, 0, .8].map((u) => ({ type: 'circle', x: at.x + Math.sin(at.a) * u, z: at.z + Math.cos(at.a) * u, r: .5 }));
    w.collide.addAll(cols);
    const s = { npc, coat, hs, rope, cols, side: null, tick0: npc.rig.tick };
    s.it = g.addInteract({ pos: hs.pos, r: 2.4, h: 2.4, kind: 'quiet', label: TXV.forSale, cond: () => !npc.talking && !g.cutscene && !npc.hidden, onUse: () => g.shops?.open(npc) });
    // he holds the lead in the hand on the horse's side, forward of his hip
    npc.rig.tick = (r, dt, st) => {
      s.tick0?.(r, dt, st);
      if (!s.side) { r.root.updateMatrixWorld(true); s.side = r.armL.getWorldPosition(_sh).distanceToSquared(hs.pos) < r.armR.getWorldPosition(_sh2).distanceToSquared(hs.pos) ? 'L' : 'R'; }
      if (r.elbowL) armIK(r, s.side, _ht.set(s.side === 'L' ? -.33 : .33, .12, .2), 1);
    };
    this.sales.set(npc, s);
  }
  dropSale(npc) {
    const s = this.sales.get(npc); this.sales.delete(npc); if (!s) return;
    const g = this.g;
    g.removeInteract(s.it); g.world.collide.removeAll(s.cols); s.rope.dispose();
    if (s.hs) s.hs.show(false);
    if (npc.rig.tick !== s.tick0) npc.rig.tick = s.tick0;
  }
  updateSales(dt) {
    const g = this.g, P = g.player.pos;
    if ((this.saleT -= dt) <= 0) {
      this.saleT = .5;
      const live = new Set(); if (!g.world.realm) for (const n of g.villagers?.values() || []) if (n.role === 'trader') live.add(n);
      for (const npc of [...this.sales.keys()]) if (!live.has(npc) || g.flags?.['horseSold_' + npc.id]) this.dropSale(npc);
      for (const npc of live) if (!this.sales.has(npc) && !npc.hidden && npc.mode !== 'walk') this.addSale(npc);
    }
    for (const s of this.sales.values()) {
      if (!s) continue;
      const hs = s.hs, d = hs.dist = Math.hypot(hs.pos.x - P.x, hs.pos.z - P.z), vis = d < 110 && !s.npc.hidden;
      hs.h.root.visible = s.rope.mesh.visible = vis;
      if (!vis) continue;
      hs.pose(dt, { hoofVol: 0 }); this.voice(hs, dt, d);
      // the rope: his hand to the clip under the chin
      s.npc.rig.root.updateMatrixWorld(true);
      (s.side === 'L' ? s.npc.rig.handL : s.npc.rig.handR).getWorldPosition(_hw);
      s.rope.set(_hw, bitPoint(hs.h, _hb));
    }
  }
  // buy the trader's horse (shops.js has taken the drachmas): it becomes hers where it stands
  buySale(npc) {
    const s = this.sales.get(npc); if (!s) return false;
    const hs = s.hs;
    this.g.flags['horseSold_' + npc.id] = 1;
    s.hs = null; this.dropSale(npc);
    hs.h.root.visible = true; this.adopt(hs, 'bought_' + npc.id);
    return true;
  }
  // the wandering merchant's spare (encounters.js): its model, where it stands, becomes her horse
  adoptModel(h, coat, pos, heading, id) {
    const hs = new Horse(this, { id, coat, x: pos.x, z: pos.z, heading });
    hs.h = h; h.root.rotation.order = 'YXZ'; if (!h.root.parent) this.g.scene.add(h.root);
    return this.adopt(hs, id);
  }
  // a horse that is hers from now on (bought here or from the wandering merchant): no taming
  // round 30: it is a horse item of its coat (equipped), and this one stands here as her summoned mount
  adopt(hs, id) {
    const g = this.g, old = this.active;
    if (old && old !== hs && old !== g.player?.mounted) this.vanish(old, true);
    hs.id = id || hs.id; hs.owned = true; hs.mode = 'idle'; hs.modeT = 6; hs.home = { x: hs.pos.x, z: hs.pos.z }; hs.roam = 3; hs.spd = 0;
    hs.itemId = STARTER_HORSE; // (round 33: a bought horse is a Bronze Warhorse in the satchel; this one keeps its coat till sent off)
    if (!this.horses.includes(hs)) this.horses.push(hs);
    if (!(old && old === g.player?.mounted)) this.active = hs;
    say(g, TXV.bought, 4000);
    g.flags.vehHorse = hs.coat;
    sfx('neigh', 1);
    this.giveMount(hs.itemId, { equip: true, quiet: true });
    return hs;
  }

  // ------------------------------------------------------------ save
  state() {
    const hs = this.active, p = this.g.player, r1 = (x) => Math.round(x * 10) / 10;
    return {
      mounts: [...this.owned], mount: this.equipped, mountsLegacy: [...this.legacy], horse: null, // round 30: mounts are items (the summoned one is not kept)
      riding: !!(p?.mounted && p.mounted === hs),
      aboard: p?.boat?.id || this.sea?.overboard?.id || null, // (thrown out by a shark: a reload puts her back in it)
      boats: this.boats.filter((b) => Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > 2 || Math.abs(wrap(b.heading - b.home.heading)) > .2)
        .map((b) => ({ id: b.id, x: r1(b.pos.x), z: r1(b.pos.z), heading: r1(b.heading), beached: !!b.beached })),
    };
  }
}
