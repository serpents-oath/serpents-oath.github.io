// Giants that roam the wild on their own routes, and the Mormo that stalks V at night.
// Giants: each walks a fixed loop (or up and down a road) whether V is near or not; it is only built when she comes
// within sight of where it has got to. Some give chase when she comes close, and she can outrun them (they are a little
// slower than her run, and give up when she gets far enough away); others mind their own business unless struck.
// A slain giant leaves rich loot and walks again 48 real minutes later (two game days before the clock ran 10x faster).
// The Mormo: on some nights a tall black shape blinks in behind her and follows. It strikes only while she looks at
// it (faces it); turn away and it waits, blinks closer, and at dawn it is gone.
import * as THREE from './three.module.min.js';
import { forLevel as potionFor } from './potions.js'; // Roy 1.11: ten tiers of draughts, the one of the level
import * as T from './terrain.js';
import { Enemy, ETYPES, angTo, lerpAng } from './entities.js';
import { humanoid, box, tcyl, cone, finish, animateRig } from './models.js';
import * as PXK from './pxart.js'; // the Mormo's grave rags (pixel art)
import { bossBar } from './boss.js';
import { audio } from './audio.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { regionLevel } from './rpg.js';
import { dropItem, itemRoll } from './drops.js';
import { stalkerOk, MOB_RULES } from './online/mobs.js';
import { worldSeconds } from './online/shared.js'; // BETA ONLINE (Roy 28.10): the giants walk their routes by the world clock, the same for everyone // BETA ONLINE (Roy 27.10): the Mormo only far from towns (campaign: always ok) // (round 28: a giant's Normal spoils; its Epic / Legendary roll is main.js bossDrops)

const TAU = Math.PI * 2, W = (u) => u * T.HALF;
const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d); };
const tmp = new THREE.Vector3();

// ------------------------------------------------------------------ the giants
// base: the monster whose body and moves it borrows; scale: how much bigger; chaser: gives chase on sight
const GIANTS = [
  { id: 'erymanthos', base: 'boar', scale: 3.1, chaser: true, at: [-.31, .1], r: 260, lvl: 4,
    name: L('החזיר מארימנתוס', 'The Erymanthian Boar'), title: L('ענק היערות של ארקדיה', 'Giant of the Arcadian woods'),
    T: { hp: 400, dmg: 22, speed: 4.9, range: 3.4, radius: 1.9, height: 3.4, aggro: 24, lunge: 16 } },
  { id: 'polyphemos', base: 'cyclops', scale: 1.8, chaser: true, at: [-.46, -.43], r: 300, lvl: 5,
    name: L('פוליפמוס', 'Polyphemus'), title: L('הקיקלופ הזקן של ההרים', 'Old cyclops of the mountains'),
    T: { hp: 520, dmg: 26, speed: 3.6, range: 5.2, radius: 2.2, height: 8, aggro: 26 } },
  { id: 'lykaon', base: 'wolf', scale: 2.7, chaser: true, at: [-.6, -.72], r: 240, lvl: 4,
    name: L('ליקאון', 'Lykaon'), title: L('המלך שהפך לזאב', 'The king who became a wolf'),
    T: { hp: 340, dmg: 20, speed: 6.4, range: 3, radius: 1.5, height: 3.2, aggro: 22, lunge: 14 } },
  { id: 'talos', base: 'stoneSoldier', scale: 3.4, chaser: true, road: ['chania', 'knossos'], lvl: 6, tint: '#b87333',
    name: L('טאלוס', 'Talos'), title: L('ענק הארד ששומר על כרתים', 'The bronze giant who guards Crete'),
    T: { hp: 560, dmg: 26, speed: 3.9, range: 4.8, radius: 1.8, height: 8.6, aggro: 20 } },
  { id: 'colossus', base: 'stoneSoldier', scale: 4.4, chaser: false, road: ['thebai', 'larisa'], lvl: 5, tint: '#8f8a80',
    name: L('הקולוסוס הנודד', 'The Wandering Colossus'), title: L('לא נוגע במי שלא נוגע בו', 'Harms none who leave it be'),
    T: { hp: 700, dmg: 30, speed: 3.2, range: 5.6, radius: 2.2, height: 11, aggro: 0 } },
];
const SPAWN_R = 150, DROP_R = 230, LEASH = 58, RESPAWN_MIN = 2 * 1440; // seconds of g.time (48 real minutes)

function registerTypes() {
  for (const G of GIANTS) {
    const key = 'giant_' + G.id;
    if (ETYPES[key]) continue;
    const B = ETYPES[G.base] || ETYPES.boar;
    ETYPES[key] = { ...B, ...G.T, expMul: 14, heavy: true, noStagger: true, boss: true, recover: (B.recover || 1) * 1.15, windup: (B.windup || .5) * 1.25,
      splash: B.splash, giant: G,
      ranged: B.ranged ? { ...B.ranged, max: B.ranged.max * 1.5, cd: B.ranged.cd * 1.2 } : undefined,
      leap: B.leap ? { ...B.leap, min: B.leap.min * 1.6, max: B.leap.max * 1.8, r: B.leap.r * 2.2, cd: B.leap.cd * 1.4 } : undefined };
  }
  if (!ETYPES.mormo) {
    ETYPES.mormo = { hp: 90, dmg: 30, speed: 3.4, range: 2.2, windup: .32, lunge: 7, radius: .5, recover: .8, color: '#140f18', height: 2.9,
      splash: ['#ffffff', '#ff2a2a', '#2a1830'], make: makeMormo, expMul: 5, aggro: 99, noStagger: true, heavy: true };
  }
}
// the route a giant walks: a loop through dry ground round its den, or the middle of a road, there and back
function routeOf(G) {
  if (G.road) {
    const [a, b] = G.road.map((id) => T.PLACES[id]);
    let best = null, bd = Infinity;
    for (const r of T.roads) {
      const p0 = r.pts[0], p1 = r.pts[r.pts.length - 1];
      const d = Math.min(Math.hypot(p0[0] - a.x, p0[1] - a.z) + Math.hypot(p1[0] - b.x, p1[1] - b.z), Math.hypot(p0[0] - b.x, p0[1] - b.z) + Math.hypot(p1[0] - a.x, p1[1] - a.z));
      if (d < bd) { bd = d; best = r; }
    }
    if (!best) return null;
    const n = best.pts.length, pts = [];
    for (let i = Math.floor(n * .2); i <= Math.floor(n * .8); i += 2) pts.push([best.pts[i][0] + 7, best.pts[i][1] + 7]); // beside the road, not on it
    return { pts, loop: false };
  }
  const cx = W(G.at[0]), cz = W(G.at[1]), pts = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + G.id.length;
    for (let rr = G.r; rr > 30; rr -= 25) {
      const x = cx + Math.cos(a) * rr * (.8 + .2 * Math.sin(i * 2.3)), z = cz + Math.sin(a) * rr;
      const h = T.heightAt(x, z); if (h > 1.5 && T.waterAt(x, z, h, T.coastDist(x, z)) == null && T.inWorld(x, z)) { pts.push([x, z]); break; }
    }
  }
  return pts.length >= 4 ? { pts, loop: true } : null;
}
function measure(R) {
  R.cum = [0];
  const P = R.pts, n = R.loop ? P.length : P.length - 1;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % P.length]; R.cum.push(R.cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  R.len = R.cum[R.cum.length - 1];
  return R;
}
// where along the route distance s lies (ping-pong for roads)
function pointAt(R, s) {
  let d = R.loop ? ((s % R.len) + R.len) % R.len : (() => { const m = ((s % (2 * R.len)) + 2 * R.len) % (2 * R.len); return m > R.len ? 2 * R.len - m : m; })();
  const P = R.pts;
  for (let i = 0; i < R.cum.length - 1; i++) if (d <= R.cum[i + 1]) {
    const a = P[i], b = P[(i + 1) % P.length], k = (d - R.cum[i]) / Math.max(1e-6, R.cum[i + 1] - R.cum[i]);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  return P[0];
}

export class Giant extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, boss: true, spawnFx: false });
    this.G = this.T.giant; this.mgr = opts.mgr; this.giant = true; this.elite = true;
    this.baseScale *= this.G.scale; this.rig.root.scale.setScalar(this.baseScale);
    if (this.G.tint) { tintRig(this.rig, this.G.tint); this.mats = this.mats.map(([o]) => [o, o.material]); } // (the hit flash puts back what Enemy kept: the tinted copies, not the stone soldier's grey)
    this.state = 'patrol'; this.engaged = false; this.stepT = 0; this.ui = null;
    this.facing = opts.facing ?? 0;
  }
  updateBar() { this.bar.visible = false; if (this.ui) this.drawHp(); }
  drawHp() { const f = this.ui?.querySelector('.bb-fill'); if (f) f.style.width = (Math.max(0, this.hp / this.maxHp) * 100).toFixed(1) + '%'; const gh = this.ui?.querySelector('.bb-ghost'); if (gh) gh.style.width = f?.style.width; }
  engage() {
    if (this.engaged) return;
    this.engaged = true; this.state = 'chase'; this.aggro = Math.max(this.aggro, 25);
    this.ui = bossBar(this.G.name, this.G.title); this.drawHp();
    sfx('boss_roar', 'rumble', { vol: .9 }); this.g.shake(.35);
    if (this.G.chaser && !this.mgr.warned.has(this.G.id + 'run')) { this.mgr.warned.add(this.G.id + 'run'); this.g.S?.toast?.(t(L('הוא רודף אחרייך! אפשר לברוח בריצה.', 'It is coming for you! You can outrun it.')), 4500); }
  }
  disengage() {
    this.engaged = false; this.state = 'patrol'; this.clearTele();
    if (this.ui) { const el = this.ui; el.classList.add('gone'); setTimeout(() => { if (!this.engaged) el.hidden = true; }, 900); this.ui = null; }
  }
  damage(amount, from, o = {}) {
    if (!this.engaged && !this.dead) this.engage();
    const r = super.damage(amount, from, { ...o, stun: o.stun ? o.stun * .3 : 0 });
    this.drawHp();
    return r;
  }
  die() {
    if (this.dead) return;
    const G = this.G, lv = this.level;
    this.drop = [...(itemRoll() ? [[dropItem(lv + 1, 0, Math.random, { heroLvl: this.g.hero?.level }), 1]] : []), ['drachma', 40 + lv * 8], [potionFor('hp', lv), 2]]; // (BETA ONLINE: the weapon or piece is rare, drops.js DROPS.online)
    if (Math.random() < .35) this.drop.push(['relic', 1]);
    this.g.flags['giant_' + G.id] = (this.g.time || 0) + RESPAWN_MIN;
    this.disengage(); sfx('boss_roar', 'rumble', { vol: 1 });
    this.g.S?.toast?.(t(L(`${t(G.name)} נפל!`, `${t(G.name)} has fallen!`)), 5000);
    super.die();
  }
  update(dt) {
    const g = this.g, p = g.player; if (this.dead) return;
    const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 999;
    // the ground shakes under its feet
    if (this.anim.moving && d < 45) { this.stepT -= dt * (this.engaged ? 1.6 : 1); if (this.stepT <= 0) { this.stepT = .75; g.shake(.12 * (1 - d / 45)); if (d < 30) sfx('rumble', null, { vol: .35 * (1 - d / 30) }); } }
    if (!this.engaged) {
      if (this.G.chaser && p && !p.dead && !g.cutscene && !g.storyFight && d < this.aggro && !g.townAt?.(p.pos.x, p.pos.z, 3) && !this.seaShut()) { this.engage(); return; } // (v31: never at her in a boat)
      this.patrol(dt); return;
    }
    // she got away (or fell): back to its walk, healed
    if (!p || p.dead || g.cutscene || d > LEASH || this.townShut(p.pos)) { this.disengage(); this.hp = this.maxHp; this.mgr.resync(this); return; }
    this.home.set(this.pos.x, 0, this.pos.z);
    if (this.state === 'idle' || this.state === 'return') this.state = 'chase';
    super.update(dt);
  }
  patrol(dt) {
    const g = this.g, anim = this.anim, R = this.mgr.routes[this.G.id];
    anim.moving = false; anim.windup = -1; anim.attackT = -1; anim.speed = .55; anim.flinch = 0; anim.roll = -1;
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .05 * dt);
    const sp = this.T.speed * .42, st = this.mgr.state[this.G.id];
    st.s += sp * dt;
    const [tx, tz] = pointAt(R, st.s + 6);
    const a = Math.atan2(tx - this.pos.x, tz - this.pos.z), dd = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    // blocked on its walk: it edges round the thing (either side); only far out of her sight may it skip ahead along its
    // route, and never onto a spot inside a wall (round 22, Roy: monsters must never pass through or stand in walls)
    if (dd > .5) {
      this.facing = lerpAng(this.facing, a, 1 - Math.pow(.05, dt));
      if (!this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt) && !this.moveBy(Math.sin(a + this.strafe * 1.2) * sp * dt, Math.cos(a + this.strafe * 1.2) * sp * dt)) {
        const p = g.player, far = !p || Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > 140;
        if (far && !g.world.collide.blocked(tx, tz, this.radius)) { this.pos.x = tx; this.pos.z = tz; this.snapGround(); } else this.strafe = -this.strafe;
      }
      anim.moving = true;
    }
    this.finish(dt);
  }
}
function tintRig(rig, color) {
  const c = new THREE.Color(color);
  rig.root.traverse((o) => {
    if (!o.isMesh || o.userData.outline || !o.material?.color) return;
    o.material = o.material.clone();
    const l = o.material.color.getHSL({}).l;
    o.material.color.copy(c).multiplyScalar(.55 + l * .9);
  });
}

// ------------------------------------------------------------------ the Mormo
export function makeMormo() {
  const r = humanoid({ skin: '#0e0c12', top: '#141018', bottom: '#0e0c12', boots: '#0a090d', sleeve: '#141018', faceless: true, scale: 1.3 });
  for (const A of [r.armL, r.armR]) A.scale.set(.55, 1.75, .55);
  for (const Lg of [r.legL, r.legR]) Lg.scale.set(.7, 1.2, .7);
  r.torso.scale.set(.78, 1.12, .7);
  box(r.head, .1, .05, .02, '#ff3030', -.075, .08, .2, { basic: true });
  box(r.head, .1, .05, .02, '#ff3030', .075, .08, .2, { basic: true });
  box(r.head, .3, .12, .01, '#5a0a0a', 0, .08, .19, { basic: true }); // the glow round the eyes
  cone(r.head, .26, .5, '#0c0a10', 0, .2, -.04, 5); // a hood of rags
  tcyl(r.torso, .2, .5, 1.2, '#0c0a10', 0, -.62, 0, 7); // the long robe
  for (let i = 0; i < 6; i++) box(r.torso, .1, .5, .04, '#120e16', Math.cos(i) * .4, -1.2, Math.sin(i) * .4);
  if (PXK.PXART) { // a ragged shroud off the shoulders and rags trailing from the sleeves (a torn silhouette), all in threadbare grave rags
    for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.6, k = cone(r.torso, .07, .7 + (i % 3) * .14, '#0c0a10', Math.sin(a) * .2, .2 - (i % 3) * .07, -.1 - Math.cos(a) * .1, 3); k.rotation.set(Math.PI - .12 * Math.cos(a), 0, Math.sin(a) * .18); }
    for (const E of [r.elbowL, r.elbowR]) for (let i = 0; i < 3; i++) cone(E, .035, .2 + i * .06, '#120e16', (i - 1) * .035, -.24 - i * .02, -.02, 3).rotation.x = Math.PI + .15;
    const Q = (h) => PXK.paTile('rags' + h, 18, 24, (c) => { PXK.paStrands(c, PXK.ramp(h, 6), { gap: 2, wave: 1, waves: 2 }); for (let k = 0; k < 5; k++) { const x = c.rnd() * 18 | 0, y = c.rnd() * 22 | 0; c.R(x, y, 2, 2, '#030205'); c.P(x + 1, y + 1, PXK.ramp(h, 6)[4]); } });
    PXK.skin(r.root, Object.fromEntries(['#0e0c12', '#141018', '#0a090d', '#0c0a10', '#120e16'].map((h) => [h, Q(h)])));
    // the eyes burn: a hot core and a glint in each, and the glow round them dithers out into the hood instead of ending in a red plate
    const glow = (k, W, H, paint) => PXK.paOnce('mMormo' + k, () => new THREE.MeshBasicMaterial({ map: PXK.paTex('mormo' + k, W, H, paint) }));
    const eye = glow('Eye', 10, 5, (c) => { c.R(0, 0, 10, 5, '#9a1016'); c.R(1, 1, 8, 3, '#ff3030'); c.R(3, 2, 5, 1, '#ff9a60'); c.P(2, 1, '#fff2dc'); });
    const halo = glow('Halo', 30, 12, (c) => { for (let y = 0; y < 12; y++) for (let x = 0; x < 30; x++) { const d = Math.max(Math.abs(x - 14.5) / 15, Math.abs(y - 5.5) / 6), o = (x + y) & 1; c.P(x, y, d > .84 ? (o ? '#0e0c12' : '#2a0610') : d > .66 ? (o ? '#2a0610' : '#5a0a0a') : '#5a0a0a'); } });
    for (const m of r.head.children) if (m.isMesh && m.material.isMeshBasicMaterial) { const h = m.material.color.getHexString(); if (h === 'ff3030') m.material = eye; else if (h === '5a0a0a') m.material = halo; }
  }
  return finish(r);
}
export class Mormo extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, spawnFx: false });
    this.mormo = true; this.state = 'lurk'; this.seen = 0; this.unseen = 0; this.blinkT = 4 + Math.random() * 3; this.life = 80; this.fade = 0;
    this.rig.root.traverse((o) => { if (o.isMesh && o.material && !o.material.isMeshBasicMaterial && !o.userData.outline) { o.material = o.material.clone(); o.material.transparent = true; } });
    this.mats = []; this.rig.root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.fx) this.mats.push([o, o.material]); });
  }
  target() { const p = this.g.player; return p && !p.dead ? p : null; } // it is hers alone: companions neither draw it nor see it
  watched() {
    const p = this.g.player; if (!p || p.dead) return false;
    const d = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
    return d < 18 && angDiff(p.facing, angTo(p.pos, this.pos)) < .95;
  }
  blink(near) {
    const g = this.g, p = g.player; if (!p) return;
    g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.4, this.pos.z), 18, { colors: ['#0c0a10', '#2a1830', '#ff2a2a'], speed: 3, life: .6, gravity: -1, spread: .8 });
    for (let k = 0; k < 10; k++) {
      // behind her when it means to wait, in front of her when it means to strike
      const a = near ? p.facing + (Math.random() - .5) * .6 : p.facing + Math.PI + (Math.random() - .5) * 2.2, r = near ? 1.8 : 7 + Math.random() * 5;
      const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      if (g.world.depthAt(x, z) > .3 || !g.world.inBounds(x, z) || g.world.collide.blocked(x, z, this.radius)) continue; // (never into a wall)
      this.pos.x = x; this.pos.z = z; this.snapGround(); break;
    }
    this.facing = angTo(this.pos, p.pos); this.fade = 0;
    sfx('boss_hiss', 'magic', { vol: near ? .8 : .4 });
  }
  vanish() {
    const g = this.g; g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.4, this.pos.z), 26, { colors: ['#0c0a10', '#2a1830', '#ff2a2a'], speed: 3.5, life: .8, gravity: -2, spread: 1 });
    this.dispose();
  }
  update(dt) {
    const g = this.g, p = g.player; if (this.dead) return;
    this.life -= dt;
    const night = !!g.world.sky?.isNight;
    if (!p || p.dead || this.life <= 0 || !night || g.world.realm || g.cutscene || g.inTown || !stalkerOk(g, T, p.pos.x, p.pos.z, true)) { this.vanish(); return; } // (online: she came near a settlement)
    // half there: it fades in after every blink
    this.fade = Math.min(1, this.fade + dt * 1.5);
    for (const [m] of this.mats) if (m.material?.transparent) m.material.opacity = .25 + this.fade * .75;
    const seen = this.watched();
    if (seen) { this.seen += dt; this.unseen = 0; } else { this.unseen += dt; this.seen = Math.max(0, this.seen - dt * 2); }
    if (this.state === 'lurk') {
      const anim = this.anim; anim.moving = false; anim.windup = -1; anim.attackT = -1; anim.flinch = this.flinch;
      this.facing = lerpAng(this.facing, angTo(this.pos, p.pos), 1 - Math.pow(.02, dt));
      // looked at: it comes
      if (this.seen > .35) { this.state = 'chase'; this.blink(true); this.cd = 0; this.home.set(this.pos.x, 0, this.pos.z); return; }
      // not looked at: it waits, and now and then it is suddenly closer
      this.blinkT -= dt;
      if (this.blinkT <= 0) { this.blinkT = 4 + Math.random() * 4; this.blink(false); }
      this.hp = Math.min(this.maxHp, this.hp + dt * 4);
      this.finish(dt); return;
    }
    // she turned her back on it: it melts away and goes back to waiting
    if (this.unseen > 1.6 && this.state !== 'attack' && this.state !== 'windup') { this.state = 'lurk'; this.blinkT = 2 + Math.random() * 2; this.blink(false); return; }
    this.home.set(this.pos.x, 0, this.pos.z);
    if (this.state === 'idle' || this.state === 'return') this.state = 'chase';
    super.update(dt);
  }
}

// ------------------------------------------------------------------ manager
export class Roamers {
  constructor(g) {
    this.g = g; this.routes = {}; this.state = {}; this.live = {}; this.warned = new Set(); this.acc = 0; this.mormoT = 8 + Math.random() * 8; // seconds of night (a night is about a minute now, sky.js)
    registerTypes();
    g.enemyClass = g.enemyClass || {};
    for (const G of GIANTS) {
      g.enemyClass['giant_' + G.id] = Giant;
      const R = routeOf(G); if (!R) continue;
      R.pts = R.pts.filter(([x, z]) => !g.townAt?.(x, z, 20)); if (R.pts.length < 4) continue; // giants keep out of towns (Talos's road ends in Knossos)
      this.routes[G.id] = measure(R);
      this.state[G.id] = { s: Math.random() * R.len };
    }
    g.enemyClass.mormo = Mormo;
  }
  resync(e) { // after a chase, carry on from the nearest point of the route
    const R = this.routes[e.G.id], st = this.state[e.G.id]; let best = st.s, bd = Infinity;
    for (let s = 0; s < R.len; s += 8) { const [x, z] = pointAt(R, s); const d = Math.hypot(x - e.pos.x, z - e.pos.z); if (d < bd) { bd = d; best = s; } }
    st.s = best;
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!p || g.state !== 'play') return;
    this.acc += dt;
    // giants walk on even while nobody watches (BETA ONLINE, Roy 28.10: where by the world clock, so every player finds a giant
    // at the same place on its route; online/authority.js then runs it on one page and shows it on the others)
    for (const G of GIANTS) { const st = this.state[G.id], R = this.routes[G.id]; if (st && !this.live[G.id]) st.s = MOB_RULES && R ? (G.id.length * 97.3) % R.len + ETYPES['giant_' + G.id].speed * .42 * worldSeconds(g) : st.s + (ETYPES['giant_' + G.id].speed * .42) * dt; }
    if (this.acc < .5) return;
    this.acc = 0;
    const realm = !!g.world.realm;
    for (const G of GIANTS) {
      const R = this.routes[G.id]; if (!R) continue;
      const e = this.live[G.id];
      if (e) {
        if (e.dead) { this.live[G.id] = null; continue; }
        const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        if (realm || (d > DROP_R && !e.engaged)) { e.disengage(); e.dispose(); g.enemies = g.enemies.filter((q) => q !== e); this.live[G.id] = null; }
        continue;
      }
      if (realm || g.cutscene || (g.flags['giant_' + G.id] || 0) > (g.time || 0)) continue;
      const [x, z] = pointAt(R, this.state[G.id].s);
      if (Math.hypot(x - p.pos.x, z - p.pos.z) > SPAWN_R) continue;
      const lvl = Math.max(1, Math.round(regionLevel(x, z)) + G.lvl);
      const n = g.spawnEnemy('giant_' + G.id, x, z, { level: lvl, mgr: this });
      if (MOB_RULES) n.netId = 'gi:' + G.id; // (BETA ONLINE: the same giant on every page, online/authority.js)
      this.live[G.id] = n;
      if (!this.warned.has(G.id)) { this.warned.add(G.id); g.S?.toast?.(t(L(`ענק משוטט באזור: ${t(G.name)}`, `A giant roams near: ${t(G.name)}`)), 5000); }
    }
    this.mormoTick(.5);
  }
  mormoTick(dt) {
    const g = this.g, p = g.player;
    const night = !!g.world.sky?.isNight;
    const alive = g.enemies.some((e) => e.mormo && !e.dead && !e._netSpawned); // (another player's stalker, shown here: online/authority.js, not mine)
    if (!night || alive || g.world.realm || g.cutscene || g.storyFight || g.inTown || (g.hero?.level || 1) < 3) return;
    if (!stalkerOk(g, T, p.pos.x, p.pos.z)) return; // BETA ONLINE (Roy 27.10): never near a city, town, village or hamlet (online/mobs.js STALKER_CLEAR)
    this.mormoT -= dt;
    if (this.mormoT > 0) return;
    this.mormoT = 14 + Math.random() * 15; // so it still comes on about half the nights
    if (Math.random() < .45) return;
    const a = p.facing + Math.PI + (Math.random() - .5) * 1.2, x = p.pos.x + Math.sin(a) * 11, z = p.pos.z + Math.cos(a) * 11;
    if (g.world.depthAt(x, z) > .3) return;
    const e = g.spawnEnemy('mormo', x, z, { level: Math.max(1, (g.hero?.level || 1) + 2) });
    e.facing = angTo(e.pos, p.pos);
    e.blink(false);
    g.netAuth?.spawned(e, { pin: true }); // BETA ONLINE (Roy 28.10): the others near see it too; it stays hers (pinned), gone with her
    if (!this.warned.has('mormo')) { this.warned.add('mormo'); g.S?.toast?.(t(L('משהו עומד מאחורייך בחושך. אל תסתכלי עליו.', 'Something stands behind you in the dark. Do not look at it.')), 6000); }
  }
}
void animateRig;
