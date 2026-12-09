// The two giants at war on the road to the Acheron, and the quest to stop them (round 19).
// Round 15 showed them from far off in a cutscene (c2_giants, story.js); now they stay where they were seen, trading club
// blows on a loop, and V can walk up to them. They stop, and tell her why they fight (they rested for ages because they were
// sick of it, then got bored, and fighting is all they know) and what would stop them: a barbecue like in the old days, with
// a cut of meat fit for giants. Damalis, a furious half-heifer half-woman (round 22: much bigger), waits in the arena at the
// end of her own den (poi.js planDen: a cave with a mouth three times any other's, 260-380 m beyond them; interiors.js
// builds its arena). Her giant haunch V drags on a rope over her shoulder (Player.drag, the 'drag' pose in models.js), out
// of the cave and across the land. The giants roast it on a fire of whole trees, sit down, and fight no more.
// Round 22: meeting them no longer starts the quest; it is offered, and only from level 50 (NEED) can she take it.
// g.flags.gq keeps it all: {x, z, a (the way she looked at them from the road), cave, met, cow, meat: {w, x, z, a}, fed}.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { t, NAMES } from './i18n.js';
import { Enemy, ETYPES, lerpAng } from './entities.js';
import { makeCyclops, makeHeifer, animateBiped } from './bestiary.js';
import { bossBar, barTicks, barBanner } from './boss.js';
import { audio } from './audio.js';
import { box, tcyl, ball, cone, mat } from './models.js';
import { PXART, paTile, ramp, skin } from './pxart.js';

const TAU = Math.PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const off = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
const angOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (k) => k * k * (3 - 2 * k);
const sfx = (n, o) => audio.sfxPlay(n, o);

const SC = 8.5; // the giants: cyclopes grown to the size of the old Gigantes (~33 m)
const NEAR = 520, TALK_R = 44, ROPE = 3.6, MEAT_K = 1.3; // build radius; where they notice her; her hand to the haunch's middle; the haunch's size
const QID = 'q_giants';
const NEED = 50; // Roy (round 22): "recommended level 50", and only then can she take it (quests.js may ask for more: need())
const DSC = 1.8; // Damalis' size over the bestiary's heifer (round 22: "significantly bigger"; her reach and stomp grow with it)
const clamp01 = (v) => Math.max(0, Math.min(1, v));
let QDEF = null; import('./quests.js').then((m) => { QDEF = m.QUESTS?.find?.((q) => q.id === QID) || null; }).catch(() => {});

Object.assign(NAMES, {
  brontes: { n: L('ברונטס', 'Brontes'), c: '#e0a878' },
  steropes: { n: L('סטרופס', 'Steropes'), c: '#a9bcd8' },
  damalis: { n: L('דמאליס', 'Damalis'), c: '#ff6a4a' },
});
const TX = {
  giants: L('הענקים', 'The giants'),
  den: L('מאורת דמאליס', "Damalis' Den"),
  bossName: L('דמאליס', 'Damalis'),
  bossTitle: L('חצי פרה, חצי אישה, כולה עצבים', 'Half heifer, half woman, all temper'),
  rage: L('דמאליס רותחת!', 'Damalis sees red!'),
  dropped: L('<b>נתח ענק!</b> גררי אותו בחבל אל הענקים.', '<b>A giant haunch!</b> Drag it to the giants.'),
  grab: L('לאחוז בחבל', 'Take the rope'),
  letGo: L('להניח את הנתח', 'Let go'),
  dragHint: L('מכה, גלגול או כישור משחררים את החבל; T לוקח שוב.', 'A blow, roll or skill drops the rope; T takes it again.'),
  talk: L('לדבר עם הענקים', 'Talk to the giants'),
  need: (n) => L(`<b>על האש לענקים</b>: רמה מומלצת ${n}`, `<b>A Barbecue for Giants</b>: recommended level ${n}`),
};
const BARKS = [
  L('<b>ברונטס:</b> הבאת את הבשר?', '<b>Brontes:</b> Did you bring the meat?'),
  L('<b>סטרופס:</b> דמאליס במאורה. שמרי על עצמך.', '<b>Steropes:</b> Damalis is in her den. Take care.'),
  L('<b>ברונטס:</b> אנחנו רק מתאמנים. לקראת הריב.', "<b>Brontes:</b> We're just practising. For the fight."),
];
const FEAST_CHAT = [
  [['brontes', L('יומיים בלי ריב. מוזר. מוזר טוב.', 'Two days without a fight. Strange. Good strange.')]],
  [['steropes', L('נזכרנו בעוד שיר. גם לו אין מילים.', 'We remembered another song. No words to that one either.')]],
  [['brontes', L('תודה שוב, קטנה. בלעדייך עוד היינו רבים.', 'Thank you again, little one. We would still be fighting.')]],
  [['steropes', L('ברונטס אומר שהיה מנצח בריב.', 'Brontes says he would have won.')], ['brontes', L('הייתי מנצח.', 'I would have.')]],
];

// ------------------------------------------------------------------ where they stand
// Open dry ground ~150 m off to one side of the road where no ridge hides them from a camera high behind her (the round 15
// search, moved here from story.js). null if there is no such ground. at: where she stands, ahead: the way she walks.
export function findSite(at, ahead) {
  const h0 = T.heightAt(at.x, at.z);
  // (T.waterLevelAt answers 0, the sea, where there is no water at all, so land is ground well above whatever it says)
  const land = (x, z) => T.heightAt(x, z) > (T.waterLevelAt(x, z) ?? 0) + 1.5 && T.coastDist(x, z) > 10;
  let best = null;
  for (const s of [1, -1]) for (const da of [0, .3, -.3, .6, -.6]) for (const d of [150, 132, 168]) {
    const a = ahead + s * Math.PI / 2 + da, c = off(at, a, d), h = T.heightAt(c.x, c.z);
    if (![[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18]].every(([u, v]) => land(c.x + u, c.z + v))) continue;
    let block = -99; // the worst ridge between a camera high behind her and their chests
    for (let k = 1; k < 20; k++) { const q = off(at, a, d * k / 20), eye = h0 + 22 + (h + SC * 1.8 - h0 - 22) * k / 20; block = Math.max(block, T.heightAt(q.x, q.z) - eye); }
    const sc = -Math.max(0, block + 3) * 5 - Math.abs(d - 150) * .05 - Math.abs(da) * 6 - Math.abs(h - h0) * .15;
    if (!best || sc > best.sc) best = { c, a, h, sc };
  }
  return best && { x: best.c.x, z: best.c.z, a: best.a, h: best.h };
}

// ------------------------------------------------------------------ the giants' poses over animateBiped
// one knee down to talk to someone small, and sitting by the fire with the knees up (biped units, the cyclops rig)
const KNEEL = { hip: .52, lL: -1.45, kL: 1.5, lR: .32, kR: 1.55, t: .42, n: .55, aLx: -.6, aLz: -.2, eL: -.7, aRx: .1, aRz: .3, eR: -.4 };
const SIT = { hip: .2, lL: -1.85, kL: 1.65, lR: -1.75, kR: 1.55, t: .32, n: .2, aLx: -1.05, aLz: -.12, eL: -.55, aRx: -1.15, aRz: .12, eR: -.9 };
function poseOver(r, P, w) {
  if (w <= .001) return;
  const L1 = (o, k, v) => { o[k] += (v - o[k]) * w; };
  r.hip.position.y += (P.hip - r.hip.position.y) * w;
  L1(r.legL.rotation, 'x', P.lL); L1(r.kneeL.rotation, 'x', P.kL); L1(r.legR.rotation, 'x', P.lR); L1(r.kneeR.rotation, 'x', P.kR);
  L1(r.legL.rotation, 'z', 0); L1(r.legR.rotation, 'z', 0);
  L1(r.torso.rotation, 'x', P.t); L1(r.torso.rotation, 'y', 0); L1(r.torso.rotation, 'z', 0);
  L1(r.head.rotation, 'x', P.n);
  L1(r.armL.rotation, 'x', P.aLx); L1(r.armL.rotation, 'z', P.aLz); L1(r.elbowL.rotation, 'x', P.eL);
  L1(r.armR.rotation, 'x', P.aRx); L1(r.armR.rotation, 'z', P.aRz); L1(r.elbowR.rotation, 'x', P.eR);
  r.body.rotation.x *= 1 - w; r.body.rotation.z *= 1 - w;
}

// ------------------------------------------------------------------ the haunch
// a leg of beef as big as a cart: marbled red under a cap of fat, the round of the cut at one end, the bone out of the other
// with a rope knotted round the knuckle. Local +x points along it to the bone; the root sits on the ground.
const MEAT = paTile('meatHaunch', 24, 24, (c) => { // raw beef: deep reds with thin wavy streaks of fat
  const { R, P, rnd } = c, Q = ramp('#b8343c', 6), F = ramp('#f2e2c8', 6); R(0, 0, 24, 24, Q[3]);
  for (let i = 0; i < 40; i++) P(rnd() * 24 | 0, rnd() * 24 | 0, Q[rnd() < .5 ? 2 : 4]);
  for (const y0 of [3, 11, 18]) for (let x = 0; x < 24; x++) { const y = (y0 + Math.round(Math.sin(x * .5 + y0) * 1.5) + 24) % 24; P(x, y, x % 7 ? F[3] : F[4]); if (x % 3 === 0) P(x, (y + 1) % 24, F[2]); }
});
const FAT = paTile('meatFat', 16, 16, (c) => { const { R, P, rnd } = c, F = ramp('#f2e2c8', 6); R(0, 0, 16, 16, F[3]); for (let i = 0; i < 26; i++) P(rnd() * 16 | 0, rnd() * 16 | 0, F[rnd() < .6 ? 2 : 4]); });
function makeHaunch() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(MEAT_K);
  const M = '#b8343c', Fc = '#f2e2c8', B = '#efe6d0', RP = '#a8844a';
  ball(body, .62, M, 0, .55, 0, 1).scale.set(1.75, .95, 1.02);
  ball(body, .58, Fc, -.05, .74, 0, 1).scale.set(1.68, .5, .92); // the cap of fat over the top
  for (const z of [-.5, .5]) for (let i = 0; i < 3; i++) box(body, .5 - i * .1, .03, .02, Fc, -.4 + i * .45, .35 + i * .12, z * 1.18, { noShadow: true }).rotation.z = .3 - i * .2;
  const cut = tcyl(body, .5, .5, .06, '#c84a50', -1.06, .55, 0, 12); cut.rotation.z = Math.PI / 2; // the face of the cut
  const rim = tcyl(body, .53, .53, .05, Fc, -1.04, .55, 0, 12); rim.rotation.z = Math.PI / 2;
  const marrow = tcyl(body, .13, .13, .07, B, -1.08, .52, .05, 8); marrow.rotation.z = Math.PI / 2;
  const bone = tcyl(body, .11, .14, 1.05, B, 1.3, .55, 0, 7); bone.rotation.z = Math.PI / 2;
  for (const z of [-.09, .09]) ball(body, .17, B, 1.85, .55, z, 0);
  const knot = new THREE.Mesh(new THREE.TorusGeometry(.17, .045, 5, 10), mat(RP)); knot.position.set(1.62, .55, 0); knot.rotation.y = Math.PI / 2; knot.castShadow = true; body.add(knot);
  const tail = tcyl(body, .04, .04, .7, RP, 1.62, .25, .3, 5); tail.rotation.x = .9; // the loose end, when no one holds it
  if (PXART) skin(root, { [M]: MEAT, [Fc]: FAT });
  return { root, body, knot, tail, knob: V3(1.62 * MEAT_K, .55 * MEAT_K, 0) };
}

// ------------------------------------------------------------------ Damalis
class Heifer extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, boss: true, elite: true, spawnFx: false });
    this.baseScale = this.rig.s.scale * DSC; this.rig.root.scale.setScalar(this.baseScale); // her own size (not an elite's quarter more), DSC times the bestiary's
    this.ui = null; this.engaged = false; this.rage = false; this.stompCd = 3; this.steamT = 0; this.mooT = 2; this.stompTele = null;
    this.state = 'idle'; this.facing = opts.facing ?? 0;
  }
  updateBar() { this.bar.visible = false; if (this.ui) this.drawHp(); }
  drawHp() { const f = this.ui?.querySelector('.bb-fill'); if (f) f.style.width = (Math.max(0, this.hp / this.maxHp) * 100).toFixed(1) + '%'; const gh = this.ui?.querySelector('.bb-ghost'); if (gh) gh.style.width = f?.style.width; }
  engage() {
    if (this.engaged) return;
    this.engaged = true; this.state = 'chase';
    this.ui = bossBar(TX.bossName, TX.bossTitle); this.drawHp(); if (this.g.camp) barTicks(this.ui, [.5]); // (Roy 10.12, campaign: the bar shows where she turns)
    sfx('moo', { vol: 1 }); sfx('boss_roar', { vol: .5, delay: .2 }); this.g.shake(.35);
  }
  disengage() {
    this.engaged = false;
    if (this.ui) { const el = this.ui; el.classList.add('gone'); setTimeout(() => { if (!this.engaged) el.hidden = true; }, 900); this.ui = null; }
  }
  damage(amount, from, o = {}) {
    if (!this.engaged && !this.dead) this.engage();
    const r = super.damage(amount, from, { ...o, stun: o.stun ? o.stun * .3 : 0 });
    this.drawHp();
    if (!this.rage && !this.dead && this.hp < this.maxHp * .5) this.enrage();
    return r;
  }
  // at half health: a bellow, red steam, and everything faster
  enrage() {
    const g = this.g; this.rage = true; this.rig.rage = true;
    const B = this.T; this.T = { ...B, speed: B.speed * 1.25, windup: B.windup * .75, recover: B.recover * .7, combo: .6, leap: { ...B.leap, cd: B.leap.cd * .6 } };
    sfx('moo', { vol: 1.1 }); sfx('boss_roar', { vol: .7, delay: .15 }); g.shake(.5); g.flash?.(.25, '#ff4a2a');
    g.S?.toast?.(TX.rage, 3500); if (g.camp && this.ui) { barBanner(this.ui, L('שלב ב: זעם', 'PHASE II: RAGE'), '#ff6a4a'); g.skillFx?.ring?.({ x: this.pos.x, y: g.world.ground(this.pos.x, this.pos.z), z: this.pos.z }, { r0: .5, r1: 9, color: '#ff6a4a', life: .8 }); }
    g.fx.spawn(V3(this.pos.x, this.pos.y + 3.2, this.pos.z), 30, { colors: ['#ffffff', '#ffb0a0', '#ff4a2a'], speed: 4, life: 1.2, gravity: -2, size: .3, spread: 1 });
  }
  die() {
    if (this.dead) return;
    this.disengage(); this.stompTele?.kill(); this.stompTele = null;
    sfx('moo', { vol: 1 });
    super.die();
  }
  dispose() { this.disengage(); this.stompTele?.kill(); this.stompTele = null; super.dispose(); }
  update(dt) {
    if (this.dead) return;
    const g = this.g, p = g.player, d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 999;
    if (!this.engaged && p && !p.dead && !g.cutscene && d < this.aggro) this.engage();
    if (this.engaged && (!p || p.dead || this.state === 'return')) this.disengage();
    this.stompCd -= dt; this.mooT -= dt;
    // the stomp: a hoof up, then down hard; everything around her is thrown
    if (this.state === 'stompWind') {
      this.t -= dt; this.stompTele?.set(1 - this.t / this.stompDur);
      if (this.t <= 0) this.stomp();
    } else if (this.state === 'stomp') {
      this.t += dt / .55; if (this.t >= 1) { this.state = 'chase'; this.cd = .7; }
    } else if (this.state === 'chase' && this.engaged && this.stompCd <= 0 && d < STOMP_R + .6 && !g.cutscene && this.stunT <= 0) {
      this.state = 'stompWind'; this.stompDur = this.t = this.rage ? .85 : 1.1; this.stompTele = g.proj.circle(this.pos.x, this.pos.z, STOMP_R);
      sfx('snort', { vol: .9 });
    }
    if (this.engaged && this.mooT <= 0) { this.mooT = 7 + Math.random() * 6; sfx('moo', { vol: .8 }); }
    super.update(dt);
    // steam from her nostrils, red once she is enraged
    if ((this.steamT -= dt) <= 0 && !this.dead) {
      this.steamT = this.rage ? .12 : .35;
      const hd = this.rig.head; hd.updateWorldMatrix(true, false); const at = hd.localToWorld(V3(0, .05, .34));
      g.fx.spawn(at, this.rage ? 3 : 2, { colors: this.rage ? ['#ffd0c8', '#ff8a7a'] : ['#ffffff', '#e8e8f0'], speed: 1.4 * DSC, life: .7, gravity: -1.5, size: .16 * DSC, spread: .1 * DSC });
    }
  }
  stomp() {
    const g = this.g, p = g.player, R = STOMP_R;
    this.state = 'stomp'; this.t = 0; this.stompTele?.kill(); this.stompTele = null; this.stompCd = this.rage ? 4 + Math.random() * 2 : 6.5 + Math.random() * 2.5;
    sfx('quake_slam', { vol: 1 }); sfx('rock_land', { vol: .8 }); sfx('bell', { vol: .35 }); g.shake(.65);
    g.skillFx?.ring?.(this.pos, { r0: .6, r1: R, color: '#e8d8b0', life: .45 });
    g.fx.spawn(V3(this.pos.x, this.pos.y + .2, this.pos.z), 44, { colors: ['#8a7b62', '#b0a080', '#6a5e52'], speed: 9, life: .75, gravity: 6, spread: 2.4 });
    if (p && !p.dead && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < R + .3) p.damage(this.dmg * 1.3, this.pos.clone(), { heavy: true, ground: true, cat: 'boss' }); // (ground: the stomp's ring is marked first; JOBS evasion never takes it)
  }
  finish(dt) {
    const s = this.state;
    this.rig.mode = s === 'rushWind' || s === 'rush' ? 'charge' : s === 'stompWind' || s === 'stomp' ? 'stomp' : null;
    if (s === 'stompWind') this.anim.windup = this.t; else if (s === 'stomp') this.anim.attackT = this.t;
    super.finish(dt);
  }
}
// her body, reach and blows at DSC times the bestiary heifer: the hit circle she is struck in (radius), how far her fists
// reach (range, lunge), where the health plate and the sparks sit (height, hy), the charge's landing, and the stomp
const STOMP_R = 4.8 * 1.5;
function registerHeifer(g) {
  if (!ETYPES.heifer) ETYPES.heifer = {
    hp: 300, dmg: 24, speed: 3.9, range: 3.1 * 1.6, windup: .8, lunge: 7 * 1.3, radius: 1.1 * DSC, recover: 1.1, color: '#ece6da', height: 3.7 * DSC, hy: 2.1 * DSC,
    splash: ['#ffffff', '#c8323c', '#ece6da'], make: makeHeifer, animate: animateBiped, expMul: 10, heavy: true, noStagger: true, boss: true, aggro: 22,
    combo: .35, charge: true, leap: { min: 7, max: 18, cd: 5.5, h: .3, r: 2.2 * 1.6, dur: .65 },
  };
  (g.enemyClass ||= {}).heifer = Heifer;
}

// ------------------------------------------------------------------ the quest
export class GiantsQuest {
  constructor(g) {
    this.g = g; registerHeifer(g);
    this.F = (g.flags.gq ||= {});
    this.gs = null; this.mode = 'fight'; this.tt = -2.6; this.ev = []; this.busy = false; this.hidden = false; this.away = true; this.bark = 0;
    this.meat = null; this.lift = null; this.feast = null; this.chatI = 0; this.wideK = 1; this.wideSet = null; this.fovBack = false;
    g.quests.ext[QID] = (s) => this.target(s);
    (g.quests.extOffer ||= {})[QID] = () => (this.F.x != null && this.open() ? { x: this.F.x, z: this.F.z, sub: TX.giants } : null); // the map marks them till she takes it
    // the rope: a thin cylinder from her hand to the knot, stretched each frame
    const rg = new THREE.CylinderGeometry(.035, .035, 1, 5); rg.translate(0, .5, 0);
    this.rope = new THREE.Mesh(rg, mat('#a8844a')); this.rope.visible = false; this.rope.castShadow = true; g.scene.add(this.rope);
    this.grabIt = g.addInteract({
      pos: { x: 0, z: 0 }, r: 2.6, h: 1.4, kind: 'quest', label: () => (this.dragging ? TX.letGo : TX.grab),
      cond: () => !!this.meat && this.meat.root.visible && !this.busy && !this.lift && !this.F.fed && !g.player?.mounted && !g.player?.boat && !g.player?.swimming,
      onUse: () => (this.dragging ? this.letGo() : this.grab()),
    });
    this.chatIt = g.addInteract({
      pos: { x: 0, z: 0 }, r: 7, h: 2, kind: 'quest', sign: '?', label: TX.talk, // (Roy 06.11: people: the gold '?', the feast done)
      cond: () => !!this.F.fed && !!this.gs && !g.world.realm && !this.busy, onUse: () => this.chat(),
    });
    // once met and not yet taken: talking to them offers the quest again (from level NEED)
    this.offerIt = g.addInteract({
      pos: { x: 0, z: 0 }, r: TALK_R, h: 2, kind: 'quest', sign: '!', label: TX.talk, // (Roy 06.11: their quest to take: '!')
      cond: () => !!this.F.met && this.open() && !!this.gs && !this.hidden && !g.world.realm && !this.busy && !g.cutscene, onUse: () => this.offer(),
    });
    // saves from before round 19: the beat played (and they went away); they are back where they were most likely seen
    if (this.F.x == null && g.story?.done?.has('c2_giants')) {
      const s0 = g.giantsSite0, w = !s0 && g.story.giantsWatch?.(), s = s0 ? { ...s0, h: T.heightAt(s0.x, s0.z) } : w && findSite(w.at, w.ahead);
      if (s) Object.assign(this.F, s);
    }
    if (this.F.meat && !this.F.fed) this.makeMeat();
    if (this.F.fed && this.F.x != null) this.addFeast(); // after a reload: the feast is already there
  }
  get c() { return { x: this.F.x, z: this.F.z }; }
  get dragging() { return !!this.g.player?.drag; }
  questOn() { return !!this.g.quests?.act?.[QID]; }
  done() { return !!this.F.fed || !!this.g.quests?.done?.has?.(QID); }
  open() { return !this.questOn() && !this.done(); } // not taken yet
  // the level she needs to take it: the quest's own (quests.js levelOf, 50 for this one), else Roy's 50
  need() { const q = this.g.quests; return q?.levelOf ? q.levelOf(QID) : Math.max(NEED, QDEF?.lvl >= 30 ? QDEF.lvl : 0); }
  ready() { const q = this.g.quests; return q?.canTake ? q.canTake(QID) : (this.g.hero?.level || 1) >= this.need(); }
  // story.js, c2_giants: find their ground from where she stands, and keep them there from now on (hidden until show()).
  // Where poi.js expected them (g.giantsSite0, which their den was planned from) wins when she saw them from near there.
  beat(at, ahead) {
    const s0 = this.g.giantsSite0, s = s0 && dist(s0, at) < 260 ? { ...s0, h: T.heightAt(s0.x, s0.z) } : findSite(at, ahead); if (!s) return null;
    Object.assign(this.F, s); this.hidden = true; this.tt = -2.6; this.mode = 'fight';
    return { c: { x: s.x, z: s.z }, h: s.h, top: SC * 3.9, show: () => { this.hidden = false; } };
  }

  // ---------------------------------------------------------------- the pair
  build() {
    if (this.gs) return;
    const g = this.g, tint = new THREE.Color(.6, .68, .82);
    this.gs = [0, 1].map((i) => {
      const r = makeCyclops({ giant: true }); // their own coat: bigger, busier tiles that hold up at x8.5 (bestiary.js GSKIN)
      if (i) r.root.traverse((o) => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.multiply(tint); } }); // the other one stone-grey
      r.root.scale.multiplyScalar(i ? SC * .92 : SC);
      for (const sp of r.glints || []) sp.visible = false; r.glints = null; // (the telegraph star draws over everything)
      r.noTurn = true; g.scene.add(r.root);
      const x = { r, name: i ? 'steropes' : 'brontes', p: this.c, st: {}, kick: 0, hitN: -1, kneel: 0, sit: 0, face: 0, goal: null, stepT: 0, wK: 0, sitK: 0 };
      g.speakers[x.name] = r;
      return x;
    });
    if (this.F.fed) this.seat(); else this.place(0);
  }
  unbuild() {
    if (!this.gs) return;
    for (const x of this.gs) { x.r.root.removeFromParent(); if (this.g.speakers[x.name] === x.r) delete this.g.speakers[x.name]; }
    this.gs = null; this.ev.length = 0;
  }
  place(spin) { const c = this.c, across = this.F.a + Math.PI / 2; this.gs.forEach((x, i) => { x.p = off(c, across + spin, i ? 10 : -10); }); }
  near(to) { return this.gs.slice().sort((a, b) => dist(a.p, to) - dist(b.p, to))[0]; }
  // the feast: both sit across the fire from each other, facing it
  seat() {
    const c = this.c, across = this.F.a + Math.PI / 2;
    this.gs.forEach((x, i) => { x.p = off(c, across, i ? 17 : -17); x.face = angOf(x.p, c); x.sit = x.sitK = 1; x.kneel = x.wK = 0; x.goal = null; x.r.club && (x.r.club.visible = false); });
    this.mode = 'feast';
  }
  gnd(p) { return this.g.world.ground(p.x, p.z); }
  // a blow lands on vic: dust and a boom, late by however far away she is
  hit(vic, by) {
    const g = this.g, S = g.S, q = off(vic.p, angOf(vic.p, by.p), 4), y = this.gnd(q), dd = dist(q, g.player.pos), late = dd / 343;
    S.fx(V3(q.x, y + 1.5, q.z), 24, { colors: ['#a49276', '#bba98a', '#857559'], size: 3.4, speed: 10, spread: 10, up: .45, gravity: 1, life: 2.8 });
    S.fx(V3(vic.p.x, y + SC * 2.4, vic.p.z), 10, { colors: ['#efe2c0', '#c9b48a'], size: 1.3, speed: 9, spread: 5, gravity: 5, life: 1.2 });
    vic.kick = 1;
    const v = Math.max(.25, Math.min(1, 1.25 - dd / 220));
    S.sfx('quake_slam', { vol: .7 * v, delay: late }); S.sfx('rock_land', { vol: .6 * v, delay: late + .12 });
    this.ev.push([this.tt + late, () => S.shake(Math.min(.45, .14 + Math.max(0, 1 - dd / 150) * .3))]);
  }
  tickPair(dt) {
    const g = this.g, P = g.player, H = 2.9; // each swings in turn: wind up 1 s, the blow lands .25 s into the swing, then they square up
    this.tt += dt;
    while (this.ev.length && this.ev[0][0] <= this.tt) this.ev.shift()[1]();
    const fight = this.mode === 'fight' && !this.lift;
    const n = Math.floor(this.tt / H), u = this.tt - n * H, A = this.gs[n & 1], B = this.gs[1 - (n & 1)];
    for (const x of this.gs) { x.st = { moving: fight && (this.tt < 0 || u > 2.1), speed: .5 }; x.kick = Math.max(0, x.kick - dt * 1.6); }
    if (fight) {
      if (this.tt >= 0) {
        if (u < 1) A.st.windup = 1 - u; else if (u < 1.75) A.st.attackT = (u - 1) / .75;
        if (u >= 1.25 && A.hitN !== n) { A.hitN = n; if (!A.back && !B.back) this.hit(B, A); }
      }
      this.spin = (this.spin || 0) + dt * .05; // and they circle each other, slowly
    }
    this.gs.forEach((x, i) => {
      const o = this.gs[1 - i];
      if (fight) {
        if (x.kick > 0) { x.st.flinch = x.kick * .8; x.st.stagger = 1 - x.kick; }
        const p0 = off(this.c, this.F.a + Math.PI / 2 + this.spin, i ? 10 : -10), want = off(p0, angOf(this.c, p0), x.kick * 3), dd = dist(x.p, want);
        x.kneel = 0;
        x.back = dd > 1.5 && !x.kick;
        if (x.back) { const a = angOf(x.p, want); x.p = off(x.p, a, Math.min(dd, 5 * dt)); x.face = lerpAng(x.face, a, 1 - Math.pow(.05, dt)); x.st = { moving: true, speed: .55 }; } // back to his place first
        else { x.p = want; x.face = lerpAng(x.face, angOf(x.p, o.p), 1 - Math.pow(.001, dt)); }
      } else if (x.goal) { // a few huge strides
        const d = dist(x.p, x.goal), st = Math.min(d, 4.6 * dt), a = angOf(x.p, x.goal);
        x.p = off(x.p, a, st); x.face = lerpAng(x.face, a, 1 - Math.pow(.02, dt)); x.st.moving = true; x.st.speed = .55;
        if ((x.stepT -= dt) <= 0) { x.stepT = .9; const dd = dist(x.p, P.pos); g.shake(Math.max(.05, .3 - dd / 150)); sfx('rumble', { vol: Math.max(.15, .6 - dd / 120) }); }
        if (d < .5) x.goal = null;
      } else if (this.mode === 'halt' && x.look !== false) x.face = lerpAng(x.face, angOf(x.p, x.lookAt || P.pos), 1 - Math.pow(.05, dt));
      x.wK += ((this.mode === 'feast' ? 0 : x.kneel) - x.wK) * (1 - Math.pow(.15, dt));
      x.sitK += ((this.mode === 'feast' ? 1 : 0) - x.sitK) * (1 - Math.pow(.15, dt));
      x.r.root.position.set(x.p.x, this.gnd(x.p), x.p.z); x.r.root.rotation.y = x.face;
      animateBiped(x.r, dt, x.st);
      poseOver(x.r, KNEEL, ease(Math.min(1, x.wK)));
      poseOver(x.r, SIT, ease(Math.min(1, x.sitK)));
      if (this.mode === 'feast' && x.sitK > .9) { // the one by the spit turns it now and then; the other talks with his hands
        const k = Math.sin(this.tt * (i ? .9 : .6) + i * 2);
        x.r.armR.rotation.x += k * .12; x.r.elbowR.rotation.x += k * .2; x.r.head.rotation.y = Math.sin(this.tt * .3 + i) * .25;
      }
    });
    // nobody walks through a giant's foot, or into the fire
    if (P && !P.dead && !P.mounted) {
      const push = (q, R) => { const dx = P.pos.x - q.x, dz = P.pos.z - q.z, d = Math.hypot(dx, dz); if (d < R && d > .01) { P.pos.x = q.x + dx / d * R; P.pos.z = q.z + dz / d * R; } };
      for (const x of this.gs) push(x.p, x.sitK > .5 ? 9 : 4.6);
    }
  }

  // ---------------------------------------------------------------- the cave and its keeper
  // the lair: her own den (poi.js planDen); else (no ground for one) the nearest cave far enough from them not to be on top
  // of them, and not the one an old treasure map points to. A save that sent her to another cave before round 22 moves to
  // the den, unless Damalis already fell there (the haunch may still lie in it)
  lair() {
    const g = this.g, F = this.F, caves = g.caves || [], den = this.denC ??= caves.find((c) => c.den) || null;
    if (den && !F.cow && F.cave !== den.id) F.cave = den.id;
    if (F.cave && caves.some((c) => c.id === F.cave)) return caves.find((c) => c.id === F.cave);
    let best = null, bd = Infinity;
    for (const c of caves) { if (c.id === g.flags.tmap) continue; const d = dist(c, this.c); if (d > 70 && d < bd) { bd = d; best = c; } }
    if (best) F.cave = best.id;
    return best;
  }
  // interiors.js, entering a cave: her lair while the quest wants her, else nothing special (null)
  // (in her den she stands in the middle of the arena, facing the way in)
  caveBoss(def, o) {
    const F = this.F;
    if (def.id !== this.lair()?.id || F.cow || !this.questOn()) return null;
    const nd = o.deep, a = Math.atan2(nd.from.x - nd.x, nd.from.z - nd.z), at = nd.arena ? { x: nd.x, z: nd.z } : off(nd, a + Math.PI, Math.min(2.5, nd.r * .25));
    const e = this.g.spawnEnemy('heifer', at.x, at.z, { level: Math.max((o.lv || 10) + 2, this.need()), elite: true, facing: a });
    e.home.set(at.x, 0, at.z); e.onDeath = () => this.cowDown(e, o.realm);
    return [e];
  }
  // she falls: the haunch she guarded thuds down where she stood, or the nearest open floor to it (never in a wall: its rope
  // end must be in reach)
  cowDown(e, realm) {
    const g = this.g, F = this.F, a = e.facing + Math.PI / 2;
    const q = (realm?.floorSpot?.(e.pos.x, e.pos.z, 3.4)) || g.dropSpot?.(e.pos.x, e.pos.z, 3.4) || e.pos;
    F.cow = 1; F.meat = { w: realm?.id || 'world', x: q.x, z: q.z, a };
    this.makeMeat(); this.lift = null;
    const m = this.meat; m.drop = { t: 0 };
    g.S.toast(TX.dropped, 6000);
    g.quests.advanceExt(QID, 'cow'); g.autosave?.();
  }

  // ---------------------------------------------------------------- the haunch on the ground, and on the rope
  makeMeat() {
    if (this.meat) return;
    const h = makeHaunch(); this.g.scene.add(h.root);
    this.meat = { ...h, x: this.F.meat.x, z: this.F.meat.z, a: this.F.meat.a || 0, roll: 0, dustT: 0, sndT: 0, travel: 0 };
  }
  dropMeat() { if (!this.meat) return; this.meat.root.removeFromParent(); this.meat = null; this.rope.visible = false; }
  where() { const R = this.g.world.realm; return R ? R.id : 'world'; }
  grab() {
    const g = this.g, p = g.player; if (!p || p.mounted || p.boat || p.swimming || !this.meat) return;
    p.cancelAttack?.(); p.drag = { letGo: () => this.letGo() };
    sfx('pickup'); sfx('drag', { vol: .6 });
    if (!this.F.hinted) { this.F.hinted = 1; g.S.toast(TX.dragHint, 6500); }
  }
  letGo() { const p = this.g.player; if (p) p.drag = null; this.rope.visible = false; this.saveMeat(); }
  // interiors.js: a finished cave let her out by itself (round 22); the haunch she left in it comes out with her, on its rope
  carryOut(realmId) {
    const g = this.g, F = this.F, m = this.meat, p = g.player;
    if (!m || !p || !F.meat || F.fed || this.lift || F.meat.w !== realmId || g.world.realm) return false;
    const a = p.facing + Math.PI, q = g.dropSpot?.(p.pos.x + Math.sin(a) * ROPE, p.pos.z + Math.cos(a) * ROPE, 2) || { x: p.pos.x + Math.sin(a) * ROPE, z: p.pos.z + Math.cos(a) * ROPE };
    F.meat.w = 'world'; m.x = q.x; m.z = q.z; m.a = Math.atan2(Math.cos(p.facing), Math.sin(p.facing)); m.drop = null;
    this.grab(); this.saveMeat(); return true;
  }
  saveMeat() { const m = this.meat; if (m && this.F.meat) Object.assign(this.F.meat, { x: Math.round(m.x * 100) / 100, z: Math.round(m.z * 100) / 100, a: m.a }); }
  tickMeat(dt) {
    const g = this.g, m = this.meat, p = g.player; if (!m || !p) return;
    const here = this.where();
    // she carried it through a cave mouth (either way): it comes through behind her
    if (this.dragging && this.F.meat.w !== here && !g.interiors?.busy) {
      if (here === 'world' || here.startsWith('interior:cave:')) { this.F.meat.w = here; m.x = p.pos.x - Math.sin(p.facing) * ROPE; m.z = p.pos.z - Math.cos(p.facing) * ROPE; m.a = Math.atan2(Math.cos(p.facing), Math.sin(p.facing)); }
      else this.letGo();
    }
    if (this.lift) { this.rope.visible = false; return; } // in a giant's hand (tickLift)
    m.root.visible = this.F.meat.w === here;
    if (!m.root.visible) { this.rope.visible = false; return; }
    if (this.dragging && (p.mounted || p.boat || p.swimming || p.dead || dist(p.pos, m) > ROPE + 12)) this.letGo(); // a horse, deep water, a fall or a jump far away
    let moved = 0;
    if (this.dragging) {
      const dx = p.pos.x - m.x, dz = p.pos.z - m.z, d = Math.hypot(dx, dz);
      if (d > ROPE) { const k = (d - ROPE) / d; m.x += dx * k; m.z += dz * k; moved = d - ROPE; }
      m.a = lerpAng(m.a, Math.atan2(-dz, dx), 1 - Math.pow(.02, dt)); // its bone end turns to her
      m.travel += moved; this.F.meat.x = m.x; this.F.meat.z = m.z; this.F.meat.a = m.a; // (an autosave mid-haul keeps it where it is)
    }
    // sit it on the ground, tipped to the slope along its length
    const W = g.world, ca = Math.cos(m.a), sa = -Math.sin(m.a), len = 1.6 * MEAT_K;
    const y0 = W.ground(m.x, m.z), yf = W.ground(m.x + ca * len, m.z + sa * len), yb = W.ground(m.x - ca * len, m.z - sa * len);
    let y = Math.max(y0, (yf + yb) / 2) - .06;
    if (m.drop) { m.drop.t += dt / .55; const k = Math.min(1, m.drop.t); y += (1 - k) * 2.6 + Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k) * .4; if (k >= 1) { m.drop = null; sfx('rock_land', { vol: .8 }); g.shake(.25); g.fx.spawn(V3(m.x, y + .2, m.z), 20, { colors: ['#8a7b62', '#b0a080'], speed: 4, life: .6, gravity: 6, spread: 1.6 }); } }
    m.root.position.set(m.x, y, m.z); m.root.rotation.set(0, m.a, 0);
    m.body.rotation.z = Math.atan2(yf - yb, len * 2); m.body.rotation.x = Math.sin(m.travel * 1.7) * .05;
    m.tail.visible = !this.dragging;
    if (moved > 0) {
      if ((m.dustT -= dt) <= 0) { m.dustT = .12; const bx = m.x - ca * len * .7, bz = m.z - sa * len * .7; g.fx.spawn(V3(bx, y + .1, bz), 2, { colors: W.realm ? ['#4e443b', '#6a5e52'] : ['#8a7b62', '#b0a080'], speed: 1.2, life: .5, gravity: 3, size: .16 }); }
      if ((m.sndT -= dt) <= 0) { m.sndT = .5; sfx('drag', { vol: .45 }); }
    }
    // the interaction sits on the knot; the rope runs from her right fist to it
    m.root.updateMatrixWorld(true);
    const kp = m.body.localToWorld(V3(1.62, .55, 0));
    this.grabIt.pos.x = kp.x; this.grabIt.pos.z = kp.z;
    if (this.dragging) {
      const h = p.rig.handR; h.updateWorldMatrix(true, false); const a = h.getWorldPosition(V3()), v = kp.clone().sub(a), l = v.length();
      this.rope.visible = true; this.rope.position.copy(a); this.rope.scale.set(1, l, 1); this.rope.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize());
    } else this.rope.visible = false;
  }
  // where the tracker points: the cave, then the haunch (or the cave it lies in), then the giants while she drags it
  target(s) {
    const g = this.g, here = this.where(), cave = this.lair(); if (!cave) return null;
    const inLair = here === 'interior:cave:' + cave.id;
    if (s.id === 'cow') { if (inLair) { const d = g.world.realm.layout?.deep; return d ? { x: d.x, z: d.z } : null; } return here === 'world' ? { x: cave.x, z: cave.z } : null; }
    if (this.dragging) return here === 'world' ? this.c : { x: g.world.realm.points?.mouth?.x ?? 0, z: g.world.realm.points?.mouth?.z ?? 11 };
    const M = this.F.meat; if (!M) return here === 'world' ? { x: cave.x, z: cave.z } : null;
    if (M.w === here) return { x: M.x, z: M.z };
    if (here === 'world') { const c2 = (g.caves || []).find((q) => 'interior:cave:' + q.id === M.w); return c2 ? { x: c2.x, z: c2.z } : null; }
    return null;
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, F = this.F, p = g.player, cam = g.R.camera;
    // a cutscene's lens (fovT), eased back to the play camera's after; untouched otherwise, so nothing else's lens is fought
    if (this.fovT || this.fovBack) {
      const fv = this.fovT || this.fov0;
      if (Math.abs(cam.fov - fv) > .02) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 2.5); cam.updateProjectionMatrix(); }
      else if (!this.fovT) { cam.fov = fv; cam.updateProjectionMatrix(); this.fovBack = false; }
    }
    const inWorld = !!p && !g.world.realm && F.x != null, d = inWorld ? dist(p.pos, this.c) : Infinity;
    this.camWide(dt, d);
    if (!p || F.x == null) { if (this.meat) this.tickMeat(dt); return; }
    // her den goes by her name (an old save's other cave too, while the quest wants her there)
    { const c = this.lair(); if (c && (c.den || (this.questOn() && !F.cow)) && c.name !== TX.den) c.name = TX.den; }
    if (this.meat) this.tickMeat(dt);
    if (!inWorld || d > NEAR + 80) { this.unbuild(); return; }
    if (d < NEAR) this.build();
    if (!this.gs) return;
    for (const x of this.gs) x.r.root.visible = !this.hidden;
    this.tickPair(dt);
    if (this.lift) this.tickLift(dt);
    if (this.mode === 'feast') { this.chatIt.pos.x = this.c.x; this.chatIt.pos.z = this.c.z; this.chatIt.r = 30; }
    this.offerIt.pos.x = this.c.x; this.offerIt.pos.z = this.c.z;
    if (this.busy || this.hidden || g.cutscene || p.dead || g.storyFight || F.fed) return;
    // she comes up to them: the first time they talk; after that, the quest is offered (from level NEED) or they ask after the meat
    const meatNear = this.meat && F.meat?.w === 'world' && dist(this.meat, this.c) < TALK_R + 6;
    if (d < TALK_R) {
      if (!F.met) { this.meet(); return; }
      if (F.cow && (meatNear || (this.dragging && d < TALK_R - 8))) { this.feed(); return; }
      if (this.away) {
        this.away = false; this.mode = 'halt'; for (const x of this.gs) { x.look = true; x.lookAt = null; }
        if (this.open() && this.ready()) { this.offer(); return; }
        g.S.toast(this.open() ? TX.need(this.need()) : BARKS[this.bark++ % BARKS.length], 4500);
      }
    } else if (d > TALK_R + 18) { this.away = true; if (this.mode === 'halt') this.mode = 'fight'; }
  }
  // the follow camera steps back to take them in while she is near (main.js cameraInput reads g.camWide), and comes back to
  // the usual distance as she walks off. Eased here by her distance, so a teleport, a cave or a reload only ever starts it
  // from where it is and it always settles at 1 away from them. knights.js rewrites g.camWide every frame before this runs;
  // when nothing has (it still holds what was set here last frame), this starts from 1 instead of keeping its own old value
  camWide(dt, d) {
    const g = this.g, seen = !!this.gs && !this.hidden && d < 110;
    const want = seen ? 1 + (this.mode === 'feast' ? .45 : .8) * clamp01(1 - (d - 40) / 60) : 1; // all of it within 40 m, none past 100
    this.wideK += (want - this.wideK) * (1 - Math.exp(-2.2 * dt));
    if (Math.abs(this.wideK - want) < .003) this.wideK = want;
    const base = g.camWide === this.wideSet ? 1 : g.camWide || 1;
    this.wideSet = g.camWide = Math.max(base, this.wideK);
  }

  // ---------------------------------------------------------------- scenes
  // ---- cutscene framing. The play camera is a narrow 30° lens; these shots open it up (fovT, eased in update()) and pick,
  // among a few spots, the first from which nothing solid (a hill, a tree, a giant's arm) hides what the shot is about.
  fov(f, k) {
    const c = this.g.R.camera;
    if (!this.fovT && !this.fovBack) this.fov0 = c.fov; // the play camera's lens, to come back to
    this.fovT = f; this.fovBack = true; if (f && k >= 20) { c.fov = f; c.updateProjectionMatrix(); }
  }
  // what hides pts from cp: the ground under each line, then a ray through the scene's meshes (bodies in skip don't count,
  // nor anything under a metre across: grass, pebbles, sparks). Trees and bushes are kept apart as soft: a shot may clear
  // those out of its way for as long as the scene lasts, a hill or a wall it may not.
  hid(cp, pts, skip = []) {
    const g = this.g, rc = this.rc ||= new THREE.Raycaster(), M = this.rcM ||= new THREE.Matrix4(), ms = this.rcL || this.solids();
    let hard = 0; const soft = [];
    for (const t of pts) {
      const v = t.clone().sub(cp), l = v.length(); let gr = false;
      for (let i = 1; i < 12 && !gr; i++) { const k = i / 12; if (g.world.ground(cp.x + v.x * k, cp.z + v.z * k) > cp.y + v.y * k - .25) gr = true; }
      if (gr) { hard++; continue; }
      rc.set(cp, v.clone().divideScalar(l)); rc.near = .5; rc.far = l - .6;
      const hs = rc.intersectObjects(ms, false).filter((h) => {
        const o = h.object; for (let q = o; q; q = q.parent) if (skip.includes(q)) return false;
        if (o.isInstancedMesh) o.getMatrixAt(h.instanceId, M); else M.identity();
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        return M.premultiply(o.matrixWorld).getMaxScaleOnAxis() * o.geometry.boundingSphere.radius > .5;
      });
      if (!hs.length) continue;
      if (hs.every((h) => h.object.isInstancedMesh && h.object.userData.kind)) for (const h of hs) soft.push([h.object, h.instanceId]); else hard++;
    }
    return { hard, soft, n: hard * 100 + soft.length };
  }
  solids() { const ms = []; this.g.scene.traverseVisible((o) => { if (o.isMesh && !(o.material?.transparent && o.material.opacity < .6 && !o.userData.stGhost)) ms.push(o); }); return ms; }
  // try the spots in order: the first with nothing in the way wins, else the one with the least, and the trees in its way
  // step aside till the scene ends (unclear())
  // (c.see must be clear of everything but skip; c.seeB, points on the giants themselves, of everything but skipB)
  pick(cands, skip, skipB = skip) {
    this.rcL = this.solids();
    let best = null, bh = null;
    for (const c of cands) {
      const h = this.hid(c.cp, c.see, skip);
      if (c.seeB) { const h2 = this.hid(c.cp, c.seeB, skipB); h.hard += h2.hard; h.soft.push(...h2.soft); h.n += h2.n; }
      if (!bh || h.n < bh.n) { best = c; bh = h; } if (!h.n) break;
    }
    this.rcL = null;
    const M = this.rcM, Z = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4), cl = this.cleared ||= [];
    for (const [o, i] of bh.soft) {
      if (cl.some((e) => e.o === o && e.i === i)) continue;
      o.getMatrixAt(i, M); cl.push({ o, i, m: M.clone() });
      Z.copyPosition(M); o.setMatrixAt(i, Z); o.instanceMatrix.needsUpdate = true;
    }
    return best;
  }
  unclear() { for (const e of this.cleared || []) { e.o.setMatrixAt(e.i, e.m); e.o.instanceMatrix.needsUpdate = true; } this.cleared = null; }
  // the wide two-shot from the side of the line from her (from) to a giant's head (head), far enough back that his head sits
  // near the top of the frame and her feet stay above the dialogue box: she reads as small as she is beside him
  wide(from, head, k = 1.6) {
    const g = this.g, S = g.S, F = 50, tf = Math.tan(THREE.MathUtils.degToRad(F) / 2), y0 = this.gnd(from), u = angOf(from, head);
    const mid = { x: (from.x + head.x) / 2, z: (from.z + head.z) / 2 }, side = this.side || 1, gx = this.gs?.map((x) => x.r.root) || [];
    const cands = [];
    for (const s of [side, -side]) for (const [da, hk] of [[.9, .08], [.6, .08], [1.15, .08], [.9, .22], [.6, .22]]) { // well round to her side: his face, not his back
      let cp = null, beta = 0, cy = 0;
      for (let D = 22; D < 150; D *= 1.12) {
        cp = off(mid, u + s * (Math.PI / 2 + da), D); cy = Math.max(y0 + 2.5 + D * hk, this.gnd(cp) + 2.5);
        const aV = Math.atan2(y0 - cy, dist(cp, from)), aG = Math.atan2(head.y - cy, dist(cp, head));
        beta = aG - Math.atan(.72 * tf);
        if ((1 - Math.tan(aV - beta) / tf) / 2 <= .6) break;
      }
      const P = V3(cp.x, cy, cp.z), look = V3(mid.x, cy + Math.tan(beta) * dist(cp, mid), mid.z);
      cands.push({ cp: P, look, see: [V3(from.x, y0 + .3, from.z), V3(from.x, y0 + 1, from.z), V3(from.x, y0 + 1.7, from.z)], seeB: [head, V3(head.x, (head.y + y0) / 2, head.z)] });
    }
    const c = this.pick(cands, [g.player.rig.root], [g.player.rig.root, ...gx]); // a giant's club or arm may hide her; he may stand in his own way
    this.fov(F, k); S.camTo(c.cp, c.look, k);
  }
  // over her shoulder, up at them: she fills the lower middle of the frame (just above the dialogue box), they tower over her
  back(from, head, k = 1.6) {
    const g = this.g, S = g.S, F = 58, tf = Math.tan(THREE.MathUtils.degToRad(F) / 2), y0 = this.gnd(from), u = angOf(from, head), side = this.side || 1, cands = [];
    for (const s of [side, -side]) for (const da of [.32, .5]) { // low, from about her waist: she stands up into the frame
      const q = off(from, u + Math.PI + s * da, 5.8), cp = V3(q.x, Math.max(y0 + 1, this.gnd(q) + .8), q.z);
      const aG = Math.atan2(head.y - cp.y, dist(cp, head)), aV = Math.atan2(y0 + 1.75 - cp.y, dist(cp, from)), a = angOf(cp, head);
      const beta = Math.min(aG - Math.atan(.7 * tf), aV + Math.atan(.18 * tf)); // their heads high in the frame, but never her head under the dialogue box
      cands.push({ cp, look: V3(cp.x + Math.sin(a) * 20, cp.y + Math.tan(beta) * 20, cp.z + Math.cos(a) * 20), see: [head, V3(head.x, (head.y + y0) / 2, head.z)] });
    }
    const c = this.pick(cands, [g.player.rig.root, ...(this.gs?.map((x) => x.r.root) || [])]);
    this.fov(F, k); S.camTo(c.cp, c.look, k);
  }
  // looking up at a giant's face from just behind her (she is inside the near plane: this is her eyes)
  pov(from, head, k = 1.6) {
    const S = this.g.S, u = angOf(from, head), cp = off(from, u + Math.PI - .3, 2.4);
    this.fov(40, k); S.camTo(V3(cp.x, this.gnd(from) + 1.9, cp.z), head.clone(), k);
  }
  // over a giant's shoulder, down at her: what he sees
  down(x, at, k = 1.6) {
    const g = this.g, S = g.S, hd = this.headOf(x), u = angOf(at, hd), y0 = this.gnd(at), side = this.side || 1, cands = [];
    for (const s of [side, -side]) for (const [b, w, up] of [[5, 4, 3], [7, 6, 5], [3, 7, 2]]) {
      const q = off(off(hd, u, b), u + s * Math.PI / 2, w);
      cands.push({ cp: V3(q.x, hd.y + up, q.z), look: V3(at.x, y0 + 1.6, at.z), see: [V3(at.x, y0 + .3, at.z), V3(at.x, y0 + 1, at.z), V3(at.x, y0 + 1.7, at.z)] });
    }
    const c = this.pick(cands, [g.player.rig.root]);
    this.fov(38, k); S.camTo(c.cp, c.look, k);
  }
  headOf(x) { x.r.head.updateWorldMatrix(true, false); return x.r.head.getWorldPosition(V3()); }
  async meet() {
    const g = this.g, S = g.S, p = g.player, F = this.F;
    this.busy = true; p.drag?.letGo?.();
    let ask = false;
    try {
      S.setCutscene(true); this.mode = 'halt';
      for (const x of this.gs) { x.look = true; x.lookAt = null; }
      const nr = this.near(p.pos), far = this.gs.find((x) => x !== nr);
      S.face(p, nr.p); S.sfx('rumble'); g.shake(.2);
      this.side = Math.random() < .5 ? 1 : -1;
      this.back(p.pos, V3(nr.p.x, this.gnd(nr.p) + SC * 3.5, nr.p.z), 50);
      await S.wait(1.2);
      await S.talk([['V', L('היי, אתם שם למעלה! אפשר לעצור רגע?', 'Hey, you two up there! Can you stop for a moment?')]]);
      this.pov(p.pos, this.headOf(nr));
      await S.talk([['brontes', L('...מי צייץ?', '...Who squeaked?')], ['steropes', L('שם למטה, ליד הבוהן שלך. מישהי קטנה עם חרב.', 'Down there, by your toe. Someone small with a sword.')]]);
      // the near one comes over and gets down on one knee to see her
      nr.goal = off(p.pos, angOf(p.pos, nr.p), 17); far.goal = off(p.pos, angOf(p.pos, far.p), 30);
      this.wide(p.pos, V3(nr.p.x, this.gnd(nr.p) + SC * 3.5, nr.p.z), 1.2);
      await S.until(() => !nr.goal);
      nr.kneel = 1; nr.look = true;
      await S.wait(1.5);
      this.wide(p.pos, this.headOf(nr).add(V3(0, 2, 0)), 1.4);
      await S.wait(.8);
      await S.talk([
        ['V', L('למה אתם רבים?', 'Why are you fighting?')],
        ['brontes', L('...שאלה טובה. סטרופס, למה?', '...Good question. Steropes, why?')],
        ['steropes', L('רבנו המון זמן, התעייפנו ונחנו.', 'We fought for ages, got tired, and rested.')],
      ]);
      this.down(nr, p.pos);
      await S.talk([
        ['brontes', L('ואז המנוחה נהייתה משעממת.', 'Then resting got boring.')],
        ['steropes', L('אז חזרנו לריב. זה כל מה שאנחנו זוכרים.', "So we went back to fighting. It's all we remember.")],
        ['V', L('ושום דבר לא יעצור אתכם?', 'And nothing would stop you?')],
      ]);
      this.pov(p.pos, this.headOf(nr));
      await S.talk([
        ['brontes', L('...על האש.', '...A barbecue.')],
        ['steropes', L('פעם היו לנו: אש גדולה, נתח ענק, שירים עד הבוקר.', 'Long ago: a big fire, a giant cut, songs till dawn.')],
        ['brontes', L('נתח כזה יש רק לדמאליס, במאורה שלה.', 'Only Damalis has a cut like that, in her den.')],
        ['steropes', L('חצי פרה, חצי אישה, וחזקה מאוד.', 'Half cow, half woman, and very strong.')],
      ]);
      this.wide(p.pos, this.headOf(nr).add(V3(0, 2, 0)), 1.4);
      if (this.ready()) await S.talk([['V', L('אולי אני אוכל לעזור.', 'Maybe I can help.')]]);
      else await S.talk([['brontes', L('היא תמעך אותך, קטנה. תחזרי כשתהיי חזקה יותר.', "She'd squash you, little one. Come back when you're stronger.")]]);
      F.met = 1; this.lair(); ask = true;
      nr.kneel = 0;
      S.camFollow(1.5);
    } finally {
      S.setCutscene(false); this.busy = false; this.away = false; this.bark = 0; this.fovT = null; this.unclear();
      this.mode = 'fight'; for (const x of this.gs || []) x.goal = null;
      g.autosave?.();
    }
    if (ask) await this.offer(true);
  }
  // the quest card (round 22: never taken by itself). quests.js offer() shows "recommended level N" and locks Accept below
  // it, starting the quest on Accept; without it (an older quests.js) the level is checked here and the card drawn here
  async offer(quiet = false) {
    const g = this.g, S = g.S, Q = g.quests; if (this.busy || !this.open()) return;
    this.busy = true;
    try {
      if (!quiet) await S.say('brontes', L('באת בשביל העל האש, קטנה?', 'Here about the barbecue, little one?'));
      let ok = false;
      if (Q.offer) ok = await Q.offer(QID, TX.giants, TX.giants);
      else if (!this.ready()) S.toast(TX.need(this.need()), 5000);
      else {
        ok = !g.ui?.questOffer || !QDEF || await g.ui.questOffer({ giver: TX.giants, title: QDEF.title, text: QDEF.offer, reward: Q.rewardView?.(QDEF), need: this.need(), level: g.hero?.level ?? 1 });
        ok = ok && this.open() && this.ready() && Q.begin(QID, TX.giants);
      }
      if (!ok || !this.questOn()) return;
      this.lair();
      await S.say('steropes', L('ננסה לא לריב עד שתחזרי.', "We'll try not to fight till you're back."));
    } finally { this.busy = false; g.autosave?.(); }
  }
  // the near one picks the haunch up between two fingers (it rises to his hand, then rides there)
  tickLift(dt) {
    const L1 = this.lift, m = this.meat; if (!m || !L1) return;
    L1.t = Math.min(1, L1.t + dt / 1.3);
    const h = L1.x.r.handL; h.updateWorldMatrix(true, false); const hp = h.getWorldPosition(V3()), k = ease(L1.t);
    m.root.position.lerpVectors(L1.from, hp, k); m.root.rotation.y += dt * .6; m.root.visible = true;
    if (L1.t >= 1) L1.held = true;
  }
  async feed() {
    const g = this.g, S = g.S, p = g.player, F = this.F, m = this.meat;
    this.busy = true; this.letGo();
    try {
      S.setCutscene(true); this.mode = 'halt';
      for (const x of this.gs) { x.look = true; x.lookAt = m; }
      const nr = this.near(m), far = this.gs.find((x) => x !== nr);
      S.face(p, m); this.side = Math.random() < .5 ? 1 : -1;
      this.back(p.pos, V3(nr.p.x, this.gnd(nr.p) + SC * 3.5, nr.p.z), 50);
      await S.wait(1);
      await S.talk([
        ['brontes', L('סטרופס, אתה מריח?', 'Steropes, you smell that?')],
        ['steropes', L('...בשר!', '...Meat!')],
      ]);
      S.shake(.35); S.sfx('boss_roar', { vol: .6 });
      nr.goal = off(m, angOf(m, nr.p), 10); far.goal = off(m, angOf(m, far.p), 24);
      this.wide(p.pos, V3(nr.goal.x, this.gnd(nr.goal) + SC * 3.5, nr.goal.z), 1.2);
      await S.until(() => !nr.goal);
      nr.kneel = 1; nr.lookAt = m;
      await S.wait(1.2);
      this.lift = { x: nr, t: 0, from: m.root.position.clone() };
      await S.wait(1.6);
      this.wide(p.pos, this.headOf(nr).add(V3(0, 2, 0)), 1.4);
      await S.talk([
        ['steropes', L('...הוא קטן.', "...It's small.")],
        ['brontes', L('זה לא הגודל. זה הריח, הזיכרון.', "It's not the size. It's the smell, the memory.")],
        ['steropes', L('אז מדליקים!', "Then let's light it!")],
      ]);
      await S.fade(1, .9);
      // a fire of whole trees between them, the haunch on a spit, and the two of them sitting by it
      F.fed = 1; F.meat = null; this.lift = null; this.dropMeat();
      this.addFeast(); this.seat();
      const c = this.c, across = F.a + Math.PI / 2, cam = off(off(c, F.a + Math.PI, 46), across, 10);
      const vAt = off(c, F.a + Math.PI, 14); await g.teleport(vAt.x, vAt.z); S.face(p, c);
      S.camTo(V3(cam.x, this.gnd(cam) + 17, cam.z), V3(c.x, this.gnd(c) + 9, c.z), 50);
      S.sfx('fire'); S.sfx('rumble', { vol: .5 });
      await S.wait(.4);
      await S.fade(0, 1.4);
      await S.talk([
        ['steropes', L('זוכר את השיר, ברונטס? זה בלי המילים?', 'Remember the song, Brontes? The one with no words?')],
        ['brontes', L('אה, ההוא. הממממ...', 'Ah, that one. Hmmmm...')],
      ]);
      S.sfx('rumble', { vol: .35 }); await S.wait(.8);
      this.side = 1; this.down(this.gs.find((x) => x.name === 'brontes') || this.gs[0], p.pos, 1.2);
      await S.wait(.6);
      await S.talk([
        ['brontes', L('תודה, קטנה. קחי, זה בשבילך.', "Thank you, little one. Take this, it's yours.")],
        ['V', L('תודה לכם. תהנו מהחג.', 'Thank you. Enjoy the feast.')],
      ]);
      g.quests.advanceExt(QID, 'drag');
      S.camFollow(1.5);
    } finally {
      S.setCutscene(false); this.busy = false; this.fovT = null; this.unclear();
      g.autosave?.();
    }
  }
  async chat() {
    const g = this.g, S = g.S; if (this.busy) return;
    this.busy = true;
    try {
      const lines = FEAST_CHAT[this.chatI++ % FEAST_CHAT.length], who = this.gs.find((x) => x.name === lines[0][0]) || this.gs[0];
      S.setCutscene(true);
      this.wide(g.player.pos, this.headOf(who).add(V3(0, 3, 0)));
      await S.talk(lines);
      S.camFollow(1.5);
    } finally { S.setCutscene(false); this.busy = false; this.fovT = null; this.unclear(); }
  }
  // the feast camp: a ring of boulders round a pyre of whole trunks, a spit on two forked trees with the haunch on it
  addFeast() {
    const g = this.g, F = this.F; if (this.feast) return;
    const c = this.c, across = F.a + Math.PI / 2;
    this.feast = g.world.addFeature({ id: 'giants_feast', x: c.x, z: c.z, r: NEAR, build: () => {
      const root = new THREE.Group(), y0 = g.world.ground(c.x, c.z); root.position.set(c.x, y0, c.z); root.rotation.y = across;
      const cols = [{ type: 'circle', x: c.x, z: c.z, r: 6.2 }];
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 6.4; const b = ball(root, 1 + (i % 3) * .25, i % 2 ? '#6a6258' : '#7a7266', Math.sin(a) * r, .4, Math.cos(a) * r, 1); b.scale.set(1.2, .7, 1); }
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, lg = tcyl(root, .55, .65, 9, i % 2 ? '#5a3c24' : '#4a3020', Math.sin(a) * 1.6, 1.2 + (i % 2) * .5, Math.cos(a) * 1.6, 7); lg.rotation.set(Math.PI / 2 - .5, a, 0); }
      for (let i = 0; i < 5; i++) ball(root, 1.3 - i * .15, '#2a1a12', (i - 2) * .9, .5, (i % 2 - .5) * 1.2, 0, { noShadow: true });
      const flames = [];
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = i ? 1.6 : 0, f = cone(root, 1.1 - (i ? .3 : 0), 4.6 - (i ? 1.4 : 0), i % 3 ? '#ff9a2a' : '#ffd04a', Math.sin(a) * r, 2.4, Math.cos(a) * r, 6, { basic: true, noShadow: true }); f.userData.ph = i * 1.7; flames.push(f); }
      // the spit: two forked trees and a trunk across, the haunch skewered over the middle
      for (const s of [-1, 1]) { tcyl(root, .45, .55, 9, '#5a3c24', s * 9, 4.5, 0, 7); for (const k of [-1, 1]) { const fk = tcyl(root, .3, .4, 2.6, '#5a3c24', s * 9 + k * .6, 9.6, 0, 6); fk.rotation.z = -k * .5; } }
      const spit = tcyl(root, .32, .32, 20, '#6a4a2c', 0, 9.3, 0, 7); spit.rotation.z = Math.PI / 2;
      const h = makeHaunch(); h.root.position.set(-1.3, 9.3 - .55 * MEAT_K, 0); h.tail.visible = false; h.root.scale.setScalar(1.6); root.add(h.root);
      for (const m of [h.body]) m.traverse((o) => { if (o.isMesh && o.material?.color && !o.material.map) { o.material = o.material.clone(); o.material.color.multiplyScalar(.75); } }); // browned
      root.traverse((o) => { if (o.isMesh) o.castShadow = !o.material.isMeshBasicMaterial; });
      let sparkT = 0;
      return {
        root, colliders: cols, lamps: [{ x: c.x, y: y0 + 5, z: c.z, color: '#ff9a4a', r: 46, i: 7 }],
        update: (dt, tt) => {
          for (const f of flames) { const k = 1 + Math.sin(tt * 7 + f.userData.ph) * .12 + Math.sin(tt * 13 + f.userData.ph * 2) * .06; f.scale.set(1, k, 1); }
          h.root.rotation.x = tt * .25; // turning on the spit
          if ((sparkT -= dt) <= 0) { sparkT = .15; g.fx.spawn(V3(c.x + (Math.random() - .5) * 3, y0 + 5, c.z + (Math.random() - .5) * 3), 3, { colors: ['#ffd04a', '#ff8a2a', '#fff2b0'], speed: 3, life: 1.4, gravity: -3, size: .25 }); }
        },
      };
    } });
  }
}
