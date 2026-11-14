// The Hamadryad Oak (v31, Roy: "some of the tall trees are a monster, level 32: when you pass within a certain radius it
// suddenly shows a face and starts attacking you with its branches like whip lashes"). A hamadryad is the nymph whose life is
// one with her oak (since Erysichthon's axe bit into Demeter's grove, the old oaks no longer wait for the axe).
//   * It IS one of the wood's grand oaks (chunks.js grandoak): a share of them in the wild lands (region level 14+, far from
//     any town) are hers. Asleep it is that very tree (the same shape, tint, size and sway: chunks.js tallRig, tallMaterial).
//   * When V comes within WAKE_R (and no scene runs and she is not in a town's peace) it wakes: the bark splits into eyes
//     that kindle and a mouth, its five lower limbs uncoil, a creak and a roar. Rooted: it turns, never walks.
//   * Its blows, each painted on the ground first: the LASH (one limb rears and whips down a red lane: the blow lands when
//     the limb does), the SWEEP (three limbs sweep a red wedge), the ROOTS (close to the trunk: a ring, and roots burst up).
//   * Level 32 through the game's own scaling (rpg.js scaleMonster) and its own entry in the monster catalog (monsterdb.js
//     OLD table: drops, trophies, the wiki); the usual health plate. Killed, it stands on as a dead grey tree with its face
//     frozen in the bark, until it wakes again (HD.respawn seconds of game time, g.flags). Out of reach for a while, it
//     settles back: the limbs coil up, the face closes, its wounds close.
import * as THREE from './three.module.min.js';
import { Enemy, ETYPES, angTo, lerpAng } from './entities.js';
import { tallRig, tallMaterial, tallU } from './chunks.js';
import * as T from './terrain.js';
import { audio } from './audio.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { dotTicks } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second

const TAU = Math.PI * 2;
const sfx = (n, o, alt) => { if (!audio.has || audio.has(n)) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const cl = (k) => Math.min(1, Math.max(0, k)), ss = (k) => { k = cl(k); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmpM = new THREE.Matrix4();

export const HD = {
  id: 'hamadryad', level: 32,
  wakeR: 8.5, settleR: 17, settleAfter: 6, spawnR: 62, dropR: 90, minRegion: 14, townClear: 220, share: .3, respawn: 900,
  lashReach: 7.6, sweepR: 7.0, sweepHalf: 1.05, rootR: 3.8,
  name: L('אלון ההמדריאדה', 'Hamadryad Oak'),
  info: L('אלון ענק שנימפה, המדריאדה, קשורה בליבו. מאז שגרזן של אריסיכתון נגס בחורשה של דמטר, האלונים הזקנים לא מחכים לגרזן: מי שמתקרב, הענפים מצליפים בו. הוא נראה כמו כל אלון גבוה ביער, עד שהקליפה נפתחת לפנים.',
    'A giant oak with a nymph, a hamadryad, bound into its heartwood. Since Erysichthon\'s axe bit into Demeter\'s grove, the old oaks no longer wait for the axe: whoever comes close is lashed by the branches. It looks like any tall oak of the wood, until the bark opens into a face.'),
};

// ------------------------------------------------------------------ the rig: the oak in pieces, and a face in its bark
let PEND = null; // the oak the next rig is made for (Hamadryads.spawn sets it round g.spawnEnemy)
const FACE_S = 1.45, FACE_DARK = '#140b07', EYE = '#d8ff6a', EYE2 = '#fff6b0';
function faceMat(c, basic) { const m = basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshToonMaterial({ color: c }); m.pxv = true; return m; }
export function makeHamadryad() {
  const o = PEND, v = o ? o.v : 0, K = tallRig(v);
  const root = new THREE.Group(), tree = new THREE.Group(); root.add(tree);
  if (o) tree.scale.set(o.s * o.w, o.s * o.hh, o.s * o.w);
  const uTree = { value: new THREE.Matrix4() }, mat = tallMaterial(uTree);
  mat.color.copy(o ? o.color : new THREE.Color('#f4ffe4'));
  const mk = (geo, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = mat.userData.depth; parent.add(m); return m; };
  mk(K.body, tree);
  const arms = K.arms.map((A) => {
    const piv = new THREE.Group(); piv.position.set(A.base[0], A.base[1], A.base[2]); piv.rotation.order = 'YXZ'; tree.add(piv);
    const segs = []; let par = piv;
    const leaves = [];
    A.segs.forEach((geo, j) => { const sg = new THREE.Group(); if (j) sg.position.z = A.lens[j - 1]; par.add(sg); if (geo) mk(geo, sg); if (A.leaves[j]) leaves.push(mk(A.leaves[j], sg)); segs.push(sg); par = sg; });
    return { A, piv, segs, leaves, yaw: A.yaw, el: A.el, b: [0, A.bends[0], A.bends[1]], st: 1 };
  });
  // the face: dark sockets with kindling eyes under knotted brows, a mouth that tears open with splinter teeth. On the tree's
  // +z (the rig's front), on the bark at the height of a tall man's head and above
  const F = K.face, face = new THREE.Group(); face.position.set(0, F.y, F.r - .1); face.scale.setScalar(FACE_S); tree.add(face); face.visible = false;
  if (!o) { face.rotation.y = .6; face.position.set(Math.sin(.6) * (F.r - .1), F.y, Math.cos(.6) * (F.r - .1)); } // (the codex's picture turns the tree -.6: the face to the lens)
  const dark = faceMat(FACE_DARK), eyeM = faceMat(EYE, true), eye2 = faceMat(EYE2, true), bark = faceMat(v ? '#56412e' : '#4c3a2a'), wood = faceMat('#b89a6c');
  const sph = (r, m, x, y, z, sx, sy, sz, p = face) => { const q = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); p.add(q); return q; };
  const eyes = [], sockets = [], brows = [];
  for (const s of [-1, 1]) {
    const so = sph(.2, dark, s * .25, .32, .06, 1.2, .62, .5); sockets.push(so);
    const e = new THREE.Group(); e.position.set(s * .25, .31, .15); face.add(e); eyes.push(e);
    sph(.085, eyeM, 0, 0, 0, 1.5, .6, .5, e); sph(.035, eye2, s * -.02, .01, .04, 1.2, 1, 1, e);
    const br = new THREE.Mesh(new THREE.BoxGeometry(.42, .13, .2), bark); br.position.set(s * .24, .5, .1); br.rotation.z = s * -.32; face.add(br); brows.push(br);
  }
  const mouth = new THREE.Group(); mouth.position.set(0, -.36, .08); face.add(mouth);
  sph(.3, dark, 0, 0, 0, 1.15, .7, .45, mouth);
  for (let i = 0; i < 5; i++) { const x = (i - 2) * .11, up = new THREE.Mesh(new THREE.ConeGeometry(.04, .17 - Math.abs(i - 2) * .02, 4), wood); up.position.set(x, .13, .1); up.rotation.x = Math.PI; mouth.add(up); }
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .12, dn = new THREE.Mesh(new THREE.ConeGeometry(.035, .13, 4), wood); dn.position.set(x, -.13, .1); mouth.add(dn); }
  const nose = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 0), bark); nose.position.set(0, .06, .14); nose.scale.set(.8, 1.4, .9); face.add(nose);
  for (const m of face.children) m.castShadow = false;
  const rig = { root, tree, arms, face, eyes, sockets, brows, mouth, mat, uTree, K, spot: o, t: Math.random() * 9, wakeK: o ? 0 : 1, shud: 0, bare: false };
  return rig;
}

// the pose: anim.wake (0 asleep .. 1 awake), anim.act {kind, ph, k, aim (rad, the tree's own frame), arm, arms, stretch}
export function animateHamadryad(rig, dt, anim) {
  rig.t += dt;
  const w = anim.wake ?? (rig.spot ? 0 : 1), A = anim.act || null, tt = rig.t;
  rig.wakeK = w;
  // the face: sockets and mouth open with the wake, the eyes kindle (and flicker when it strikes)
  const fk = ss((w - .12) / .55), mk = ss((w - .35) / .5);
  rig.face.visible = fk > .01;
  for (const s of rig.sockets) s.scale.set(1.2 * fk, .62 * fk * (1 + (A?.ph === 'wind' ? .15 : 0)), .5);
  for (const e of rig.eyes) { const k = ss((w - .3) / .3) * (rig.spot ? 1 : 1.8); e.scale.set(k, k * (.9 + Math.sin(tt * 13) * .1 * k), k); } // (the codex's picture, a whole tree in 96 px: its eyes bigger)
  for (const b of rig.brows) b.scale.setScalar(Math.max(.01, fk));
  rig.mouth.scale.set(Math.max(.01, mk), Math.max(.01, mk * (.75 + (A ? (A.ph === 'strike' ? .5 : A.ph === 'wind' ? .25 : 0) : .1 * Math.sin(tt * 2.3)))), Math.max(.01, mk));
  // the lower limbs shed their leaves as it wakes (the shake: Hamadryads/HamadryadOak.wake throws them), bare whips to lash with;
  // they leaf again as it settles back into a tree
  const bare = w > .3;
  if (bare !== rig.bare) { rig.bare = bare; for (const R of rig.arms) for (const m of R.leaves) m.visible = !bare; if (rig.spot) rig.onBare?.(bare); }
  // a shudder through the whole tree when it is hit or wakes
  rig.shud = Math.max(0, (rig.shud || 0) - dt * 2.5);
  rig.tree.rotation.z = Math.sin(tt * 31) * .012 * rig.shud; rig.tree.rotation.x = Math.cos(tt * 27) * .01 * rig.shud;
  // the limbs: from the rest pose (asleep, exactly the standing tree) to the awake one (lowered and spread, writhing), then
  // whatever the blow under way asks of them
  rig.arms.forEach((R, i) => {
    const P = R.A, ph = i * 1.7;
    let yaw = P.yaw + Math.sin(tt * 1.3 + ph) * .1 * w, el = lerp(P.el, -.12 + Math.sin(tt * 1.7 + ph) * .1, w);
    let b1 = lerp(P.bends[0], -.08 + Math.sin(tt * 2.1 + ph) * .14, w), b2 = lerp(P.bends[1], .12 + Math.sin(tt * 2.6 + ph + 1) * .2, w), st = 1;
    if (A && (A.arm === i || A.arms?.includes(i))) {
      const k = A.k, j = A.arms ? A.arms.indexOf(i) : 0;
      if (A.kind === 'lash') {
        const aim = A.aim;
        if (A.ph === 'wind') { const u = ss(k * 1.4); yaw = lerp(yaw, aim, u); el = lerp(el, 1.15, u); b1 = lerp(b1, .55, u) + Math.sin(tt * 30) * .05 * u; b2 = lerp(b2, .75, u); }
        else if (A.ph === 'strike') { const u1 = ss(k * 1.5), u2 = ss(k * 1.5 - .18), u3 = ss(k * 1.5 - .36); yaw = aim; el = lerp(1.15, -A.dip, u1); b1 = lerp(.55, -.06, u2); b2 = lerp(.75, -.12, u3); st = lerp(1, A.stretch, u1); }
        else { const u = ss(k); yaw = lerp(aim, yaw, u); el = lerp(-A.dip, el, u); b1 = lerp(-.06, b1, u); b2 = lerp(-.12, b2, u); st = lerp(A.stretch, 1, u); }
      } else if (A.kind === 'sweep') {
        const from = A.aim - A.half * A.dir - .35 * A.dir, to = A.aim + A.half * A.dir + .2 * A.dir, lag = j * .14;
        if (A.ph === 'wind') { const u = ss(k * 1.3 - j * .1); yaw = lerp(yaw, from + (j - 1) * .2 * A.dir, u); el = lerp(el, .55, u); b1 = lerp(b1, .35, u); b2 = lerp(b2, .45, u); }
        else if (A.ph === 'strike') { const u = ss(k * 1.4 - lag); yaw = lerp(from + (j - 1) * .2 * A.dir, to, u); el = lerp(.55, -.3, ss(k * 2.5 - lag)); b1 = lerp(.35, -.05, u); b2 = lerp(.45, -.1, ss(k * 1.4 - lag - .1)); st = 1.08; }
        else { const u = ss(k); yaw = lerp(to, yaw, u); el = lerp(-.3, el, u); b1 = lerp(-.05, b1, u); b2 = lerp(-.1, b2, u); }
      } else if (A.kind === 'roots') {
        if (A.ph === 'wind') { const u = ss(k * 1.5); el = lerp(el, 1.25, u); b1 = lerp(b1, .5, u); b2 = lerp(b2, .6, u) + Math.sin(tt * 25 + i) * .06 * u; }
        else if (A.ph === 'strike') { const u = ss(k * 2.2); el = lerp(1.25, -.7, u); b1 = lerp(.5, .1, u); b2 = lerp(.6, .1, u); }
        else { const u = ss(k); el = lerp(-.7, el, u); b1 = lerp(.1, b1, u); b2 = lerp(.1, b2, u); }
      }
    }
    R.piv.rotation.set(-el, yaw, 0);
    R.segs[1].rotation.x = -b1; R.segs[2].rotation.x = -b2;
    for (const s of R.segs) s.scale.z = st;
  });
}

// ------------------------------------------------------------------ the monster
export class HamadryadOak extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    PEND = opts.hd || null;
    try { super(g, type, x, z, { ...opts, spawnFx: false }); } finally { PEND = null; }
    const o = this.spot = opts.hd || null; this.mgr = opts.mgr || null; this.tree = true;
    this.state = 'lurk'; this.asleep = true; this.noAim = true; this.noTag = true; this.t = 0; this.cd = 0; this.rootCd = 0; this.calmT = 0; this.act = null;
    this.facing = this.rest = o ? o.rot : 0;
    if (o) { this.pos.set(o.x, g.world.ground(o.x, o.z), o.z); this.rig.tree.position.y = o.y - this.pos.y; }
    this.anim.wake = 0; this.bar.visible = false;
    this.rig.onBare = (bare) => this.leafBurst(bare);
    this.sync(); this.frame();
  }
  // the lower limbs' leaves: shaken off in a burst as it wakes (they fall), a soft green puff as they come back when it settles
  leafBurst(bare) {
    const g = this.g; if (!g.fx) return;
    this.rig.root.updateMatrixWorld(true);
    for (const R of this.rig.arms) for (const sg of R.segs.slice(1)) {
      sg.getWorldPosition(tmp); tmp.y += .4;
      g.fx.spawn(tmp, bare ? 14 : 6, bare ? { colors: ['#2e5328', '#4c7a37', '#6f9c45', '#8a6a3a'], speed: 3.2, life: 1.8, gravity: 2.6, size: .2, spread: 1.4 } : { colors: ['#4c7a37', '#6f9c45', '#9cc062'], speed: 1, life: .7, gravity: -.4, size: .14, spread: 1.1 });
    }
  }
  get peaceful() { return this.asleep; } // (sound.js: no fight music for a sleeping tree)
  // the rig's frame for the sway (tallMaterial TALL_RIG): exactly the standing tree's while it sleeps
  frame() { this.rig.root.updateMatrixWorld(true); this.rig.uTree.value.copy(this.rig.tree.matrixWorld); }
  updateBar() {
    const show = !this.asleep && !this.dead && this.state !== 'settle';
    this.bar.visible = show;
    if (!show) return;
    this.bar.position.set(this.pos.x, this.pos.y + (this.T.height || 5) * (this.spot ? this.spot.s * this.spot.hh : 1) + .35, this.pos.z);
    const k = Math.round(this.hp / this.maxHp * 33);
    if (k !== this._k) { this._k = k; this.drawBar(this.hp / this.maxHp); }
  }
  hold() { if (this.spot) { this.pos.x = this.spot.x; this.pos.z = this.spot.z; } this.knock.set(0, 0, 0); this.hop = 0; this.vy = 0; }
  // can it wake for her now? never in a scene, in a town's peace, in another realm, or for a dead or hidden heroine
  quiet() { const g = this.g, p = g.player; return !p || p.dead || g.cutscene || g.freeze || !!g.world.realm || g.townPeace || !!g.townAt?.(p.pos.x, p.pos.z, 10) || g.state !== 'play'; }
  wake(hurt = false) {
    if (!this.asleep || this.dead) return;
    const g = this.g;
    this.asleep = false; this.noAim = false; this.noTag = false; this.state = 'wake'; this.t = hurt ? .5 : 0; this.calmT = 0; this.cd = .4;
    this.rig.shud = 1; g.shake?.(.16);
    sfx('kraken_grab', { pos: this.pos, vol: 1 }, 'crack');
    for (let i = 0; i < 4; i++) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * 8, this.pos.y + 7 + Math.random() * 4, this.pos.z + (Math.random() - .5) * 8), 8, { colors: ['#4c7a37', '#6f9c45', '#8a6a3a', '#2e5328'], speed: 1.6, life: 1.6, gravity: 2.2, size: .16, spread: 1.5 }); // leaves shaken loose
    g.floatAt?.(this.pos, '!', 'crit', 4.6);
    if (!g.flags.hdSeen) { g.flags.hdSeen = 1; g.S?.toast?.(t(L('אלון ההמדריאדה התעורר! הענפים שלו מצליפים: צאי מהפס האדום לפני שהענף נוחת.', 'A Hamadryad Oak wakes! Its branches lash: get out of the red lane before the branch comes down.')), 6000); }
    this.mgr?.onWake?.(this);
  }
  settle() {
    if (this.asleep || this.dead || this.state === 'settle') return;
    this.cancelAct(); this.state = 'settle'; this.t = 0; sfx('kraken_grab', { pos: this.pos, vol: .55 }, 'crack');
  }
  cancelAct() { if (this.act) { this.act.tele?.kill(); this.act = null; } this.anim.act = null; }
  clearTele() { super.clearTele(); if (this.act?.tele) { this.act.tele.kill(); this.act.tele = null; } }
  dispose() { this.cancelAct(); super.dispose(); }
  remove() { super.remove(); const m = this.rig?.mat; if (m && !m.userData.gone) { m.userData.gone = true; m.userData.off?.(); m.userData.depth?.dispose(); m.dispose(); } } // (its own material: the rig's frame uniform)
  damage(amount, from, o = {}) {
    if (this.dead) return false;
    if (this.asleep && !this.g.cutscene) this.wake(true);
    const st = this.state;
    const r = super.damage(amount, from, { ...o, knock: 0, stagger: 0, stun: 0 });
    if (!this.dead && st !== 'lurk') this.state = st; // (a blow never breaks a lash: it is a tree)
    this.hold(); this.calmT = 0; this.rig.shud = Math.max(this.rig.shud, .35);
    return r;
  }
  petrify(dur) { this.slowBy(.6, dur); }
  addDot(kind, dps, dur, stacks) { super.addDot(kind, dps, dur, stacks); if (this.asleep && !this.g.cutscene) this.wake(true); }
  die() {
    if (this.dead) return;
    const g = this.g, o = this.spot, p = g.player;
    this.cancelAct();
    this.mgr?.onDeath(this);
    // its spoils fall in front of the trunk, toward her (the trunk itself is solid)
    const a = p ? angTo(this.pos, p.pos) : this.facing, rr = (o ? o.s : 1) * 1.6 + .9;
    this.pos.x += Math.sin(a) * rr; this.pos.z += Math.cos(a) * rr; this.pos.y = g.world.ground(this.pos.x, this.pos.z);
    super.die();
  }
  status(dt) {
    const g = this.g;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.restoreMats(); }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const D = this.dots[i]; D.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (D.t <= 0) this.dots.splice(i, 1);
    }
    for (const D of dotTicks(this, dt)) { const n = D.n; this.hp -= n; g.floatAt?.(this.pos, n, D.kind === 'burn' ? 'burn' : 'poison', 4); if (this.hp <= 0) { this.die(); return; } }
    this.flinch = 0; this.stunT = 0; this.petT = 0; this.cd = Math.max(0, this.cd - dt); this.rootCd -= dt;
  }
  update(dt) {
    const g = this.g; if (this.dead) return;
    this.status(dt); if (this.dead) return;
    this.hold();
    const p = g.player, d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 999, quiet = this.quiet(), anim = this.anim;
    const turn = (to, k) => { this.facing = lerpAng(this.facing, to, 1 - Math.pow(k, dt)); };
    switch (this.state) {
      case 'lurk': { // asleep: the standing oak of the wood
        anim.wake = 0; this.facing = this.rest;
        if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .05 * dt);
        if (!quiet && d < HD.wakeR) this.wake();
        break;
      }
      case 'wake': {
        this.t += dt; anim.wake = ss(this.t / 1.3);
        if (this.t > .25 && !this.roared) { this.roared = true; sfx('kraken_roar', { short: true, pos: this.pos, vol: .75 }, 'boss_roar'); }
        if (p && !p.dead) turn(angTo(this.pos, p.pos), .3);
        if (this.t >= 1.5) { this.state = 'chase'; this.roared = false; this.cd = Math.max(this.cd, .35); }
        break;
      }
      case 'settle': {
        this.t += dt; anim.wake = 1 - ss(this.t / 1.8); turn(this.rest, .2);
        if (this.t >= 1.9) { this.state = 'lurk'; this.asleep = true; this.noAim = true; this.noTag = true; this.facing = this.rest; this.hp = this.maxHp; anim.wake = 0; this.mgr?.onSleep?.(this); }
        break;
      }
      default: { // awake: it turns to her and lashes at her
        anim.wake = 1;
        const gone = !p || p.dead || d > HD.settleR || g.townPeace || !!g.world.realm;
        this.calmT = gone ? this.calmT + dt : 0;
        if (this.calmT > (p?.dead ? 2 : HD.settleAfter)) { this.settle(); break; }
        if (quiet && this.act && this.act.ph === 'wind') this.cancelAct();
        if (this.act) { this.runAct(dt * (1 - (this.slow || 0) * .5)); break; }
        this.state = 'chase';
        if (p && !p.dead) turn(angTo(this.pos, p.pos), .25);
        if (quiet || this.cd > 0 || !p || p.dead) break;
        const reach = HD.lashReach * this.k();
        if (d < HD.rootR * this.k() + .4 && this.rootCd <= 0) this.startAct('roots');
        else if (d < HD.sweepR * this.k() && Math.random() < .4) this.startAct('sweep');
        else if (d < reach) this.startAct('lash');
      }
    }
    anim.act = this.act;
    this.finish(dt);
    this.frame();
  }
  k() { return this.spot ? Math.max(.85, this.spot.s * this.spot.w) : 1; } // its size: a bigger oak reaches further
  // the arm nearest a direction (world angle), in the tree's own frame
  armToward(a) { let best = 0, bd = 9; this.rig.arms.forEach((R, i) => { const d = Math.abs(angDiff(this.facing + R.A.yaw, a)); if (d < bd) { bd = d; best = i; } }); return best; }
  startAct(kind) {
    const g = this.g, p = g.player, a = angTo(this.pos, p.pos), d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), K = this.k();
    const A = this.act = { kind, t: 0, ph: 'wind', k: 0, a, hit: false };
    if (kind === 'lash') {
      A.wind = 1.05; A.strike = .26; A.rec = .75; A.arm = this.armToward(a);
      A.len = Math.min(HD.lashReach * K, Math.max(4.5, d + 1.6)); A.w = 1.7;
      A.tele = g.proj?.lane(this.pos.x, this.pos.z, a, A.len, A.w, { end: 'cap' });
      sfx('kraken_arm', { pos: this.pos, vol: .7 }, 'heavy_swing');
    } else if (kind === 'sweep') {
      A.wind = 1.3; A.strike = .4; A.rec = .7; A.dir = Math.random() < .5 ? 1 : -1; A.half = HD.sweepHalf; A.len = HD.sweepR * K;
      const order = this.rig.arms.map((R, i) => [Math.abs(angDiff(this.facing + R.A.yaw, a)), i]).sort((x, y) => x[0] - y[0]).slice(0, 3).map((q) => q[1]);
      A.arms = order;
      A.tele = g.proj?.cone(this.pos.x, this.pos.z, a, A.len, A.half);
      sfx('kraken_arm', { pos: this.pos, vol: .6 }, 'heavy_swing');
    } else {
      A.wind = 1.0; A.strike = .3; A.rec = .85; A.arms = [0, 1, 2, 3, 4]; A.r = HD.rootR * K;
      A.tele = g.proj?.circle(this.pos.x, this.pos.z, A.r); this.rootCd = 5.5;
      sfx('rumble', { pos: this.pos, vol: .55 });
    }
    this.state = 'windup';
  }
  runAct(dt) {
    const g = this.g, A = this.act, p = g.player;
    A.t += dt;
    if (A.t < A.wind) {
      A.ph = 'wind'; A.k = A.t / A.wind; this.state = 'windup';
      // it tracks her through the first part of the wind-up, then commits
      if (A.k < .5 && p && !p.dead && A.kind !== 'roots') {
        A.a = lerpAng(A.a, angTo(this.pos, p.pos), 1 - Math.pow(.05, dt));
        if (A.kind === 'lash') { const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); A.len = Math.min(HD.lashReach * this.k(), Math.max(4.5, d + 1.6)); }
        A.tele?.move?.(this.pos.x, this.pos.z, A.a);
      }
      this.facing = lerpAng(this.facing, A.a, 1 - Math.pow(.3, dt));
      A.tele?.set(A.k);
      if (A.kind === 'roots' && Math.random() < dt * 10) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * A.r * 2, this.pos.y + .1, this.pos.z + (Math.random() - .5) * A.r * 2), 2, { colors: ['#6a5034', '#8a7b62'], speed: 1.6, life: .45, gravity: 6 });
    } else if (A.t < A.wind + A.strike) {
      A.ph = 'strike'; A.k = (A.t - A.wind) / A.strike; this.state = 'attack';
      if (!A.swung) { A.swung = true; sfx(A.kind === 'roots' ? 'quake_slam' : 'heavy_swing', { pos: this.pos, vol: A.kind === 'roots' ? .6 : .9 }, 'swing3'); }
      if (!A.hit && A.k >= (A.kind === 'lash' ? .62 : A.kind === 'sweep' ? .5 : .15)) { A.hit = true; A.tele?.kill(); A.tele = null; this.land(A); }
    } else if (A.t < A.wind + A.strike + A.rec) {
      A.ph = 'rec'; A.k = (A.t - A.wind - A.strike) / A.rec; this.state = 'attack';
      if (!A.hit) { A.hit = true; A.tele?.kill(); A.tele = null; this.land(A); }
    } else { this.act = null; this.anim.act = null; this.cd = .8 + Math.random() * .7; this.state = 'chase'; }
    // the lash's pose: aim in the tree's frame, how far down it reaches, how much the limb stretches to get there
    if (A.kind === 'lash' || A.kind === 'sweep') { A.aim = angDiff(A.a, this.facing); }
    if (A.kind === 'lash') { const R = this.rig.arms[A.arm].A, L0 = R.lens[0] + R.lens[1] + R.lens[2], h = R.base[1]; A.stretch = Math.min(1.35, Math.max(1, A.len / (this.k() * L0 * .82))); A.dip = Math.asin(Math.min(.95, h / (L0 * A.stretch))) * .82; }
  }
  // the blow comes down: who is under it is hit, the ground shows it
  land(A) {
    const g = this.g, p = g.player, x0 = this.pos.x, z0 = this.pos.z;
    const victims = [p, ...(g.allies || [])].filter((v) => v && !v.dead && !(v === p && g.playerVeiled));
    const hurt = (v, mul, heavy, kx, kz) => { const r = v.damage?.(this.dmg * mul, this.pos.clone(), { heavy }); if (r === true && v.knock && (kx || kz)) v.knock.set(kx, 0, kz); if (r === true) this.onHitV(v); return r; };
    if (A.kind === 'lash') {
      const fx = Math.sin(A.a), fz = Math.cos(A.a);
      for (const v of victims) { const dx = v.pos.x - x0, dz = v.pos.z - z0, al = dx * fx + dz * fz, ac = Math.abs(dx * fz - dz * fx); if (al > 0 && al < A.len + .3 && ac < A.w / 2 + (v.radius || .4) * .6) hurt(v, 1.35, true, fx * 7, fz * 7); }
      const ex = x0 + fx * A.len * .85, ez = z0 + fz * A.len * .85, ey = g.world.ground(ex, ez);
      g.fx.spawn(tmp.set(ex, ey + .2, ez), 18, { colors: ['#8a7b62', '#b0a080', '#6a5034'], speed: 5, life: .55, gravity: 9, spread: .8 });
      g.fx.spawn(tmp.set(ex, ey + 1.2, ez), 12, { colors: ['#4c7a37', '#6f9c45', '#2e5328'], speed: 3.5, life: .9, gravity: 3, size: .14, spread: 1 });
      for (let i = 1; i <= 4; i++) { const u = A.len * i / 5; g.fx.spawn(tmp.set(x0 + fx * u, g.world.ground(x0 + fx * u, z0 + fz * u) + .15, z0 + fz * u), 3, { colors: ['#8a7b62', '#b0a080'], speed: 2.5, life: .4, gravity: 8 }); }
      g.shake?.(.22); sfx('tail_strike', { pos: tmp2.set(ex, ey, ez), vol: .8 }, 'crack'); sfx('crack', { pos: tmp2.set(ex, ey, ez), vol: .35 });
    } else if (A.kind === 'sweep') {
      for (const v of victims) { const dx = v.pos.x - x0, dz = v.pos.z - z0, dd = Math.hypot(dx, dz); if (dd < A.len + (v.radius || .4) * .5 && Math.abs(angDiff(Math.atan2(dx, dz), A.a)) < A.half + .08) { const sa = A.a + A.dir * Math.PI / 2; hurt(v, 1.0, false, Math.sin(sa) * 6, Math.cos(sa) * 6); } }
      for (let i = 0; i <= 8; i++) { const b = A.a - A.half + A.half * 2 * i / 8, r = A.len * (.6 + Math.random() * .35), x = x0 + Math.sin(b) * r, z = z0 + Math.cos(b) * r; g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .5, z), 4, { colors: ['#4c7a37', '#6f9c45', '#8a7b62'], speed: 3, life: .6, gravity: 5, spread: .6 }); }
      g.shake?.(.14); sfx('swing3', { pos: this.pos, vol: .8 });
    } else {
      for (const v of victims) { const dx = v.pos.x - x0, dz = v.pos.z - z0, dd = Math.hypot(dx, dz) || 1; if (dd < A.r + (v.radius || .4) * .5) hurt(v, .9, true, dx / dd * 8, dz / dd * 8); }
      const c = { x: x0, y: this.pos.y, z: z0 };
      g.skillFx?.ring?.(c, { r0: .8, r1: A.r + .6, color: '#c8a878', life: .5, opacity: .9 });
      this.mgr?.rootBurst?.(this, A.r);
      g.shake?.(.3); sfx('rock_land', { pos: this.pos, vol: .7 }, 'crack');
    }
  }
}

// ------------------------------------------------------------------ registration (main.js, before monsterdb decorateOld)
export function registerHamadryad(ETYPES_, BESTIARY) {
  const E = ETYPES_ || ETYPES;
  if (!E.hamadryad) E.hamadryad = { hp: 150, dmg: 17, speed: 0, range: HD.lashReach, windup: 1.05, lunge: 0, radius: 1.0, recover: 1.2, color: '#4c3a2a', height: 5.4, hy: 3,
    splash: ['#ffffff', '#8ac04a', '#8a6a3a'], make: makeHamadryad, animate: animateHamadryad, expMul: 4.5, heavy: true, noStagger: true, turret: true, aggro: HD.wakeR, mat: 'wood',
    name: HD.name, title: L('רמה 32', 'Level 32'), ambush: { r: HD.wakeR }, tree: true };
  if (BESTIARY && !BESTIARY.hamadryad) BESTIARY.hamadryad = { name: HD.name, info: HD.info, cls: 'myth' };
}

// ------------------------------------------------------------------ the manager: which oaks are hers, waking them, their deaths
const keyOf = (o) => 'hd_' + Math.round(o.x * 4) + '_' + Math.round(o.z * 4);
export class Hamadryads {
  constructor(g) {
    this.g = g; this.live = new Map(); this.dead = new Map(); this.acc = 0; this.spikes = [];
    registerHamadryad(ETYPES);
    g.enemyClass = g.enemyClass || {}; g.enemyClass.hamadryad = HamadryadOak;
  }
  // a grand oak is hers when it is big enough, by a hash of where it stands, in wild land of level 14 and up, far from towns
  isHers(o) {
    if (o.hd !== undefined) return o.hd;
    const g = this.g;
    let ok = o.s >= .92 && T.hash2(o.x * .71 + 3, o.z * .43 - 9) < HD.share;
    if (ok) { const lv = g.mdb?.regionLevelAt ? g.mdb.regionLevelAt(o.x, o.z) : 0; ok = lv >= HD.minRegion; }
    if (ok && g.townAt?.(o.x, o.z, HD.townClear)) ok = false;
    if (ok) for (const c of g.claims || []) if (Math.hypot(o.x - c.x, o.z - c.z) < (c.r || 0) + 40) { ok = false; break; }
    return (o.hd = ok);
  }
  loaded(o) { const ch = o.ch, M = this.g.world?.chunks; return !!M && M.chunks.get(M.key(ch.ci, ch.cj)) === ch; }
  hide(o, on) {
    if (!o.m0) { o.m0 = new THREE.Matrix4(); o.im.getMatrixAt(o.i, o.m0); }
    if (on) { tmpM.copy(o.m0); tmpM.elements[0] = tmpM.elements[1] = tmpM.elements[2] = tmpM.elements[4] = tmpM.elements[5] = tmpM.elements[6] = tmpM.elements[8] = tmpM.elements[9] = tmpM.elements[10] = 0; o.im.setMatrixAt(o.i, tmpM); }
    else o.im.setMatrixAt(o.i, o.m0);
    o.im.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    const g = this.g, p = g.player; if (!p || !g.world) return;
    // the window through tall crowns: on while the follow camera is on her
    tallU.uSee.value.set(p.pos.x, p.pos.y + 1.2, p.pos.z, g.cam?.mode === 'follow' && !g.cutscene && !g.world.realm ? 1 : 0);
    this.spikeTick(dt);
    for (const [k, L] of this.live) {
      const e = L.e;
      if (e.dead && !e._hdDied) { this.live.delete(k); if (this.loaded(L.o)) this.hide(L.o, false); continue; } // disposed from outside (a reset)
      if (e.dead) { this.live.delete(k); continue; }
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (!this.loaded(L.o) || g.world.realm || (e.asleep && d > HD.dropR)) { e.dispose(); g.enemies = g.enemies.filter((q) => q !== e); this.live.delete(k); if (this.loaded(L.o)) this.hide(L.o, false); continue; }
      // asleep and not close, the wood's own instanced oak stands (no extra draw calls); the rig, the very same tree, takes its
      // place a few steps before she can wake it
      const shown = !e.asleep || d < HD.wakeR + 5;
      if (shown !== L.shown) { L.shown = shown; e.rig.root.visible = shown; this.hide(L.o, shown); }
    }
    for (const [k, D] of this.dead) if (!this.loaded(D.o)) { D.mesh.removeFromParent(); D.mesh.dispose(); this.dead.delete(k); }
    this.acc += dt; if (this.acc < .3) return; this.acc = 0;
    if (g.world.realm) return;
    const M = g.world.chunks, now = g.time || 0;
    for (const ch of M.chunks.values()) {
      if (!ch.oaks?.length || Math.hypot(ch.x0 + 32 - p.pos.x, ch.z0 + 32 - p.pos.z) > HD.dropR + 50) continue;
      for (const o of ch.oaks) {
        if (!this.isHers(o)) continue;
        const k = keyOf(o), d = Math.hypot(o.x - p.pos.x, o.z - p.pos.z);
        let until = g.flags[k] || 0;
        if (until > now + HD.respawn + 1) until = g.flags[k] = now + HD.respawn; // (a death from a saved game: g.time starts again at 0 each session, so its clock starts again)
        if (until > now) { if (!this.dead.has(k)) this.showDead(o, k); continue; }
        if (this.dead.has(k)) { if (d > 45) { const D = this.dead.get(k); D.mesh.removeFromParent(); D.mesh.dispose(); this.dead.delete(k); this.hide(o, false); delete g.flags[k]; } continue; }
        if (!this.live.has(k) && d < HD.spawnR) this.spawn(o, k);
      }
    }
  }
  spawn(o, k) {
    const g = this.g;
    const e = g.spawnEnemy('hamadryad', o.x, o.z, { level: HD.level, spawnFx: false, hd: o, mgr: this, night: false });
    this.live.set(k, { e, o, shown: false }); e.hdKey = k; e.rig.root.visible = false; // (update shows the rig when she comes close)
    return e;
  }
  onDeath(e) {
    const g = this.g, o = e.spot; if (!o) return;
    e._hdDied = true;
    const k = e.hdKey || keyOf(o);
    g.flags[k] = (g.time || 0) + HD.respawn;
    this.showDead(o, k);
    // it withers: the leaves come down all at once, the trunk groans
    const s = o.s;
    for (let i = 0; i < 10; i++) g.fx.spawn(tmp.set(o.x + (Math.random() - .5) * 10 * s, o.y + (5 + Math.random() * 7) * s, o.z + (Math.random() - .5) * 10 * s), 14, { colors: ['#4c7a37', '#6f9c45', '#8a6a3a', '#a8843a', '#2e5328'], speed: 2.2, life: 2.2, gravity: 2.4, size: .18, spread: 2 });
    g.fx.spawn(tmp.set(o.x, o.y + 3, o.z), 20, { colors: ['#d8ff6a', '#fff6b0'], speed: 3, life: 1, gravity: -1.5, size: .12, spread: .6 }); // the nymph's light going out
    g.shake?.(.35); sfx('crack', { pos: e.pos, vol: .9 }); sfx('kraken_sink', { pos: e.pos, vol: .55 }, 'rumble');
  }
  // the dead oak: grey, leafless, its face frozen open in the bark (one instanced copy on the wood's own material, so it sways
  // with the wind as the tree did)
  showDead(o, k) {
    const K = tallRig(o.v);
    if (!K.deadGeo) {
      K.deadGeo = K.dead;
    }
    const mesh = new THREE.InstancedMesh(K.deadGeo, tallMaterial(), 1);
    if (!o.m0) { o.m0 = new THREE.Matrix4(); o.im.getMatrixAt(o.i, o.m0); }
    mesh.setMatrixAt(0, o.m0); mesh.setColorAt(0, new THREE.Color('#ffffff')); mesh.castShadow = true; mesh.receiveShadow = true; mesh.customDepthMaterial = tallMaterial().userData.depth;
    mesh.userData.hdDead = k; mesh.computeBoundingSphere();
    // the frozen face: dark sockets and mouth, no light in them
    const face = deadFace(o); mesh.add(face);
    this.g.scene.add(mesh);
    this.hide(o, true);
    this.dead.set(k, { mesh, o });
  }
  // roots bursting up round the trunk (the ROOTS blow): pointed bark spikes that shoot up and sink back
  rootBurst(e, r) {
    const g = this.g, n = 11, s0 = e.k();
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + Math.random() * .3, rr = r * (.45 + Math.random() * .5), x = e.pos.x + Math.sin(a) * rr, z = e.pos.z + Math.cos(a) * rr;
      let m = this.spikes.find((q) => !q.on);
      if (!m) { const geo = new THREE.ConeGeometry(.22, 1.6, 5); geo.translate(0, .8, 0); const mt = new THREE.MeshToonMaterial({ color: '#4c3a2a' }); mt.pxv = true; m = { mesh: new THREE.Mesh(geo, mt), on: false }; m.mesh.castShadow = true; this.spikes.push(m); }
      m.on = true; m.t = -Math.random() * .08; m.mesh.position.set(x, g.world.ground(x, z) - .1, z); m.mesh.rotation.set((Math.random() - .5) * .5 + Math.cos(a) * .35, 0, (Math.random() - .5) * .5 - Math.sin(a) * .35); m.s = (.8 + Math.random() * .6) * s0;
      m.mesh.scale.set(m.s, .01, m.s); g.scene.add(m.mesh);
      g.fx.spawn(tmp.set(x, m.mesh.position.y + .3, z), 5, { colors: ['#8a7b62', '#6a5034', '#b0a080'], speed: 3.5, life: .5, gravity: 9 });
    }
  }
  spikeTick(dt) {
    for (const m of this.spikes) {
      if (!m.on) continue; m.t += dt;
      const k = m.t < 0 ? 0 : m.t < .12 ? m.t / .12 : m.t < .55 ? 1 : 1 - (m.t - .55) / .45;
      m.mesh.scale.y = Math.max(.01, k * m.s);
      if (m.t > 1) { m.on = false; m.mesh.removeFromParent(); }
    }
  }
  // the oaks that are hers in the land standing now (tests, the screenshots)
  spots() { const out = []; for (const ch of this.g.world.chunks.chunks.values()) for (const o of ch.oaks || []) if (this.isHers(o)) out.push(o); return out; }
  // debug (tests and screenshots): make the grand oak nearest her one of the Hamadryad's, ahead of time
  near() {
    const p = this.g.player.pos; let best = null, bd = 1e9;
    for (const ch of this.g.world.chunks.chunks.values()) for (const o of ch.oaks || []) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o; } }
    if (best) best.hd = true;
    return best;
  }
}
// a dead oak's face: the sockets and the torn mouth, dark and empty, on its bark
let DFG = null;
function deadFace(o) {
  const K = tallRig(o.v), F = K.face;
  if (!DFG) {
    const m = new THREE.MeshToonMaterial({ color: FACE_DARK }); m.pxv = true;
    const parts = [];
    const add = (r, x, y, z, sx, sy, sz) => { const g = new THREE.SphereGeometry(r, 8, 6); g.scale(sx, sy, sz); g.translate(x, y, z); parts.push(g); };
    add(.2, -.25, .3, .06, 1.2, .55, .5); add(.2, .25, .3, .06, 1.2, .55, .5); add(.3, 0, -.36, .08, 1.0, .85, .45);
    DFG = { parts, m };
  }
  const grp = new THREE.Group(); grp.position.set(0, F.y, F.r - .1); grp.scale.setScalar(FACE_S); grp.updateMatrix();
  for (const geo of DFG.parts) { const q = new THREE.Mesh(geo, DFG.m); grp.add(q); }
  grp.applyMatrix4(o.m0); // (the dead tree is an instance: its face goes where the instance stands)
  return grp;
}
