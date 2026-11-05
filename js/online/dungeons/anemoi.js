// BETA ONLINE: PARTY DUNGEONS, dungeon 3: THE VAULT OF THE ANEMOI (80-100), WP3 of Documentation/dungeons/IMPLEMENTATION_PLAN.md.
// A storm temple of the four winds, open to the sky. What is this dungeon's own (data.js holds its route, numbers and lines;
// bossparts.js the airborne fight parts; thyella.js its boss's body):
//   * the place (realm.js THEMES.storm): pale marble under daylight and racing cloud, colonnades with wind banners, broken
//     statues of the winds; the Bridge of Pylons with four storm crystals charged in order (mechanics.js Pylons: the next one is
//     lit; alone, the charge fades slowly and the order stays lit) and gusts across it (the hazard: lanes that shove); the
//     arena, the Tholos of the Eye, a round marble floor ringed by columns with four lightning rods. From phase 3 its rim falls
//     away (the floor shrinks to rimR: the arena's r with it, blocked beyond, the ways in and on kept); a wipe puts it back
//   * the lobby (lobby.js LOOKS.storm): a small marble propylon with a wind crystal, by Rhodos; its NPC, the priest of Aeolus,
//     has the temple priest's body
//   * StormBoss (Thyella): PartsBoss with the eye: 'ascend' lifts her out of reach (blows on her x aloftMul) for `aloft`
//     seconds, she casts only her aloftParts from up there, and the four rods show; a player standing on a rod for `stand`
//     seconds grounds it; all four grounded, she crashes down stunned and bare (exposedMul) for `stun` seconds. If time runs
//     out first she just comes down. Copies (other pages) read anim.aloft / anim.rods / anim.rodsN.
import * as THREE from '../../three.module.min.js';
import { ETYPES } from '../../entities.js';
import { box, tcyl, cone } from '../../models.js';
import { BOSSES } from './data.js';
import { THEMES } from './realm.js';
import { LOOKS } from './lobby.js';
import { PartsBoss } from './bossparts.js';
import { makeThyella, animateThyella } from './thyella.js';

const TAU = Math.PI * 2;
export const ROD_R = 1.8; // m: stand within this of a rod to ground it

// ------------------------------------------------------------------ the boss with the eye
export class StormBoss extends PartsBoss {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, opts);
    this.aloftT = 0; this.rodSt = []; this.anim.aloft = 0; this.anim.rods = 0; this.anim.rodsN = 0; this._air = null;
  }
  hoverAir() { return 0; }
  get aloft() { return this.aloftT > 0; }
  // aloft: only her aloftParts (the same phases' pace and enrage)
  script() {
    if (!this.aloft) return this.B;
    const keep = (this.B.aloftParts || []).filter((k) => this.B.parts[k]);
    return (this._air ||= { ...this.B, phases: this.B.phases.map((P) => ({ ...P, parts: keep })) });
  }
  takenMul() { return this.aloft ? (this.B.parts.ascend?.aloftMul ?? .3) : 1; }
  // aloft she hangs over the eye (the arena's middle), she does not chase
  moveBy(dx, dz) {
    if (this.aloft && this.ctx?.arena) {
      const Ar = this.ctx.arena, cx = Ar.x - this.pos.x, cz = Ar.z - this.pos.z, d = Math.hypot(cx, cz), s = Math.hypot(dx, dz);
      if (d < .5) return false;
      return super.moveBy(cx / d * Math.min(s, d), cz / d * Math.min(s, d));
    }
    return super.moveBy(dx, dz);
  }
  landAir(P, A) {
    if (A.kind !== 'ascend') return;
    const rods = (this.ctx?.arena?.rods || []).slice(0, A.rods || 4);
    this.aloftT = rods.length ? (A.aloft || 22) : 6; this.anim.aloft = 1; this.anim.rods = 0; this.anim.rodsN = 0;
    this.rodSt = rods.map((r) => { const tl = this.g.proj.circle(r.x, r.z, ROD_R); tl.set?.(.15); return { x: r.x, z: r.z, t: 0, done: false, tele: tl }; });
    this.ctx?.fx?.('ascend', this);
  }
  aloftStep(dt) {
    const A = this.B.parts.ascend || {}, need = A.stand || 1, ppl = this.alive();
    this.aloftT -= dt;
    this.rodSt.forEach((R, i) => {
      if (R.done) return;
      const on = ppl.some((p) => Math.hypot(p.x - R.x, p.z - R.z) < ROD_R);
      R.t = on ? R.t + dt : Math.max(0, R.t - dt * .5); R.tele?.set?.(.15 + .85 * Math.min(1, R.t / need));
      if (R.t >= need) { R.done = true; R.tele?.kill(); R.tele = null; this.anim.rods |= 1 << i; this.anim.rodsN++; this.ctx?.fx?.('rod', this); }
    });
    if (this.rodSt.length && this.rodSt.every((R) => R.done)) this.crash(true);
    else if (this.aloftT <= 0) this.crash(false);
  }
  // down: grounded (all the rods): she falls, stunned and bare; or the eye closes (time out): she just comes down
  crash(grounded) {
    const A = this.B.parts.ascend || {};
    this.aloftT = 0; this.anim.aloft = 0; this.clearRods();
    if (this.part) super.cancelPart(); this.anim.air = 0;
    if (grounded) { this.exposedT = A.stun || A.expose || 5; this.anim.act = 'stuck'; this.state = 'stuck'; this.g.shake?.(.9); this.ctx?.fx?.('stuck', this); }
    else { this.gap = 1; }
  }
  clearRods() { for (const R of this.rodSt) R.tele?.kill(); this.rodSt = []; }
  update(dt) { if (this.aloft && !this.dead && this.dyingT < 0) this.aloftStep(dt); super.update(dt); }
  cancelPart() { super.cancelPart(); this.anim.air = 0; }
  netPuppet(dt) {
    super.netPuppet(dt);
    const up = (this.anim.aloft || 0) > 0;
    if (up && !this._wasUp) this.ctx?.fx?.('ascend', this);
    this._wasUp = up;
    if ((this.anim.rodsN || 0) > (this._rodsN || 0)) this.ctx?.fx?.('rod', this);
    this._rodsN = this.anim.rodsN || 0;
  }
  reset() { this.aloftT = 0; this.anim.aloft = 0; this.anim.rods = 0; this.anim.rodsN = 0; this.clearRods(); super.reset(); }
  die() { this.aloftT = 0; this.anim.aloft = 0; this.clearRods(); super.die(); }
  dispose() { this.clearRods(); super.dispose(); }
}

export function registerAnemoi(g) {
  if (!ETYPES.dg_thyella) {
    const B = BOSSES.thyella;
    ETYPES.dg_thyella = {
      name: { he: 'תיאלה', en: 'Thyella', es: 'Tiela' }, hp: 100, dmg: B.blow, speed: B.speed, range: 6, windup: 1, recover: 1, radius: B.radius, height: B.height, hy: 6,
      color: '#4a5468', splash: ['#a8e0ff', '#7a8aa4', '#e8f4ff'], make: makeThyella, animate: animateThyella, boss: true, heavy: true, noStagger: true, aggro: B.aggro, expMul: 0, mat: 'flesh',
      dgBoss: 'thyella',
    };
  }
  if (!ETYPES.dg_galeherald) {
    const O = BOSSES.galeherald, base = ETYPES[O.body] || ETYPES.harpy || ETYPES.boar;
    ETYPES.dg_galeherald = { ...base, name: { he: 'מבשר הסערה', en: 'The Gale Herald', es: 'El Heraldo del Vendaval' }, hp: 100, dmg: O.blow, speed: O.speed, radius: O.radius, height: O.height, boss: true, heavy: true, noStagger: true, aggro: O.aggro, expMul: 0, dgBoss: 'galeherald', ranged: null, leap: null, feat: null, ambush: false, charge: null };
  }
  g.enemyClass = Object.assign(g.enemyClass || {}, { dg_thyella: StormBoss, dg_galeherald: PartsBoss });
}

// ------------------------------------------------------------------ the place
THEMES.storm = (api) => {
  const { d, TH, root, stat, own, cols, lamps, flames, rand, ROCKS, CW, g } = api;
  const glowMat = (color, op = .85) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }); own.push(m); return m; };
  const crystalAt = (parent, x, y, z, s, mat) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.32 * s, 0), mat); own.push(m.geometry); m.scale.y = 1.8; m.position.set(x, y, z); m.userData.fx = true; parent.add(m); return m; };
  const MARB = TH.marble || '#d8dce4', MARB2 = '#c4c8d2', BRONZE = '#a8844a';
  // a fluted column with a capital (h metres), and a broken one
  const column = (x, z, h = 5.5, broken = false) => {
    box(stat, 1.2, .3, 1.2, MARB2, x, .15, z);
    const hh = broken ? h * rand(.35, .7) : h; tcyl(stat, .42, .48, hh, MARB, x, .3 + hh / 2, z, 10);
    if (!broken) { box(stat, 1.15, .3, 1.15, MARB2, x, h + .45, z); box(stat, 1.35, .18, 1.35, MARB, x, h + .68, z); }
    else box(stat, .7, .4, .6, MARB2, x + rand(-1, 1), .2, z + rand(-1, 1));
    cols.push({ type: 'circle', x, z, r: .55 });
  };
  // a banner of the winds (it streams: own mesh, animated)
  const banners = [];
  const banner = (x, z, side, color) => {
    tcyl(stat, .06, .06, 4.2, BRONZE, x, 2.1, z, 5);
    const geo = new THREE.PlaneGeometry(1.0, 2.2, 1, 6); own.push(geo);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); own.push(m.material);
    m.position.set(x + side * .55, 3.0, z); root.add(m); banners.push({ m, ph: rand(0, 6), base: geo.attributes.position.array.slice() });
  };
  const brazier = (x, z, s = 1) => {
    tcyl(stat, .1 * s, .14 * s, 1.1 * s, BRONZE, x, .55 * s, z, 6); tcyl(stat, .5 * s, .26 * s, .35 * s, BRONZE, x, 1.25 * s, z, 8);
    const m = crystalAt(root, x, 1.75 * s, z, 1.2 * s, glowMat(TH.crystal || '#a8e0ff', .9)); flames.push(m);
    lamps.push({ x, y: 2.2 * s, z, color: TH.light, r: 11 * s, i: 2 });
  };
  const X = {
    surface: 'stone', fogNear: 24, fogFar: 95,
    // daylight under racing cloud (the temple is open to the sky)
    sky: { sun: '#fff2dc', sunI: 1.15, sky: '#a8c4ec', ground: '#7a8090', hemiI: 1.25, fog: TH.fog, night: .15, lamps: false },
  };
  // the rooms: colonnades along both walls, banners of the four winds, broken statues, braziers with storm crystals
  const WINDS = ['#c8d8ec', '#e8c870', '#8aa0c8', '#c88a6a'];
  X.room = (R) => {
    let n = 0;
    for (let z = R.z0 - 2.5; z > R.z1 + 1.5; z -= 5, n++) { column(R.x0 + .6, z, 5.5, R.kind === 'combat' && n % 3 === 2); column(R.x1 - .6, z, 4.2); }
    banner(R.x0 + 1.2, R.cz - R.len * .15, 1, WINDS[R.i % 4]); banner(R.x1 - 1.2, R.cz + R.len * .2, -1, WINDS[(R.i + 2) % 4]);
    if (R.kind !== 'entry') brazier(R.cx + (R.i % 2 ? 2.5 : -2.5), R.z1 + 2.2, .9);
    if (R.kind === 'combat' || R.kind === 'miniboss') { // a fallen statue of a wind (a head, a wing)
      const x = R.x1 - 3, z = R.cz; box(stat, 1.6, .8, 3.2, MARB2, x, .4, z).rotation.y = .4; tcyl(stat, .5, .5, .9, MARB, x - 1, .45, z + 2, 8);
      box(stat, .25, 1.6, 2.6, MARB, x + 1.1, .8, z - 1.2).rotation.z = .5; cols.push({ type: 'box', x, z, hw: 1, hd: 1.7, rot: .4 });
    }
    return true;
  };
  X.dress = () => true;
  X.mouth = (E) => {
    for (const sx of [-1, 1]) column(sx * 3, E.z0 + .4, 6.2);
    box(stat, 7.6, .6, 1.4, MARB, 0, 7.1, E.z0 + .4); cone(stat, 4.2, 1.6, MARB2, 0, 8.2, E.z0 + .4, 3).rotation.y = Math.PI / 2; // (a pediment)
    crystalAt(root, 0, 7.6, E.z0 + 1.2, 1.4, glowMat(TH.crystal || '#a8e0ff', .9));
    return true;
  };
  X.gate = (G, grp, kind) => {
    if (kind === 'gate') { // the Eye Gate: two bronze leaves with an eye of crystal
      box(grp, CW, 4.6, .4, BRONZE, 0, 2.3, 0); for (let i = 0; i < 3; i++) box(grp, CW + .05, .16, .46, '#c8a060', 0, .8 + i * 1.5, 0);
      const m = new THREE.Mesh(new THREE.TorusGeometry(.7, .14, 6, 16), glowMat(TH.crystal || '#a8e0ff', .9)); own.push(m.geometry); m.position.set(0, 3.2, .26); m.userData.fx = true; grp.add(m);
    } else if (kind === 'mechanic') { // a curtain of wind and crystal light
      for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.12, 4.2, .12), glowMat('#c8ecff', .55)); own.push(m.geometry); m.position.set(-CW / 2 + .5 + i * (CW - 1) / 4, 2.1, 0); m.userData.fx = true; grp.add(m); }
      box(grp, CW, .3, .5, MARB, 0, 4.3, 0);
    } else { for (let i = 0; i < 5; i++) box(grp, .22, 4.4, .22, BRONZE, -CW / 2 + .5 + i * (CW - 1) / 4, 2.2, 0); box(grp, CW, .3, .3, MARB, 0, 4.2, 0); }
    return true;
  };
  // the Bridge of Pylons: four crystals on pedestals in a zigzag, a low balustrade, gusts from the open sides
  let pyl = null, mechRoom = null;
  X.mech = (S, props) => {
    mechRoom = S;
    const n = d.route.find((r) => r.kind === 'mechanic')?.mech?.n || 4, step = (S.len - 10) / Math.max(1, n - 1);
    props.winchSpots = Array.from({ length: n }, (_, i) => ({ x: i % 2 ? S.x1 - 2.8 : S.x0 + 2.8, z: S.z0 - 5 - i * step }));
    pyl = props.winchSpots.map((w, i) => {
      const grp = new THREE.Group(); grp.position.set(w.x, 0, w.z); root.add(grp);
      tcyl(grp, .7, .85, .5, MARB2, 0, .25, 0, 8); tcyl(grp, .35, .45, 1.6, MARB, 0, 1.3, 0, 8); tcyl(grp, .6, .5, .25, BRONZE, 0, 2.2, 0, 8);
      const cm = glowMat('#7a9ab8', .7), cr = crystalAt(grp, 0, 3.0, 0, 1.6, cm);
      for (let j = 0; j <= i; j++) box(grp, .14, .14, .14, '#e8f4ff', -.3 + j * .2, .6, .72); // (its number, in studs)
      const rm = glowMat('#a8e0ff', .4); rm.side = THREE.DoubleSide;
      const ringG = new THREE.RingGeometry(1.25, 1.45, 32); ringG.rotateX(-Math.PI / 2); own.push(ringG);
      const ring = new THREE.Mesh(ringG, rm); ring.position.y = .05; ring.userData.fx = true; grp.add(ring);
      cols.push({ type: 'circle', x: w.x, z: w.z, r: .8 });
      return { ...w, grp, cr, cm, ring, rm };
    });
    // the balustrade: posts along both sides
    for (let z = S.z0 - 1; z > S.z1 + 1; z -= 2.5) for (const x of [S.x0 + .25, S.x1 - .25]) box(stat, .3, 1.0, .3, MARB2, x, .5, z);
    for (const x of [S.x0 + .25, S.x1 - .25]) box(stat, .22, .18, S.len - 2, MARB, x, 1.05, S.cz);
    return true;
  };
  X.mechUpdate = (dt, W, tt, np) => {
    if (!pyl) return;
    const nx = W.next;
    pyl.forEach((P, i) => {
      const on = !!W.pulled[i] || W.open, left = W.left(i, tt, np), next = !W.open && i === nx;
      P.cm.color.set(W.open ? '#7affd0' : on ? '#e8f8ff' : next ? '#a8e0ff' : '#5a6a80');
      P.cm.opacity = W.open ? .8 : on ? .55 + .4 * left : next ? .55 + .35 * Math.abs(Math.sin(tt * 4)) : .35;
      P.cr.rotation.y += dt * (on ? 2.5 : next ? 1.2 : .3); P.cr.position.y = 3 + (on ? .25 * Math.sin(tt * 3 + i) : 0);
      P.rm.opacity = W.open ? .25 : next ? .6 + .3 * Math.sin(tt * 6) : on ? .45 * left + .1 : .15;
      P.ring.scale.setScalar(on && !W.open ? .4 + .6 * left : 1);
    });
  };
  // a gust across the bridge at someone's row (it shoves along its lane; a dodge or a step out of the lane is enough)
  X.hazard = (mech, ppl) => {
    const R = mechRoom; if (!R || !ppl.length) return null;
    const p = ppl[Math.floor(Math.random() * ppl.length)], z = Math.max(R.z1 + 4, Math.min(R.z0 - 2, p.z + (Math.random() - .5) * 3)), west = Math.random() < .5, a = west ? Math.PI / 2 : -Math.PI / 2;
    return { s: 'l', x: west ? R.x0 : R.x1, z, a, len: R.w, lw: 3.2, w: 1.3, mm: .8, kb: 5, ka: a };
  };
  // the Tholos of the Eye: a ring of columns, four lightning rods, an eye of crystal inlaid in the floor; the rim that can fall
  let A = null, rimR = 16, segs = [], voidMat = null, rimOn = false, rimT = 0, rods = [], eye = null, baseR = 0;
  const causeway = (x, z) => A && Math.abs(x - A.cx) < CW / 2 + .3; // (the way in, south, and the way on to the nest, north)
  X.arena = (R) => {
    A = R; baseR = R.r; R.pillarAt = [];
    const row = d.route.find((r) => r.kind === 'arena') || {};
    rimR = row.rimR || Math.round(R.r * .7);
    for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * TAU; if (Math.abs(Math.sin(a)) * (R.r + 2) < CW / 2 + 1) continue; column(R.cx + Math.sin(a) * (R.r + 2.2), R.cz + Math.cos(a) * (R.r + 2.2), 8); }
    // the rim: marble slabs in a ring (rimR..r), the way in left whole; under them, the open sky
    voidMat = glowMat('#2a3a5a', 0);
    const segMat = new THREE.MeshLambertMaterial({ color: MARB2 }); own.push(segMat);
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2;
      if (Math.abs(Math.sin(am)) * R.r < CW / 2 + .6) continue;
      // (laid flat, RingGeometry's angle th sits at game angle a = PI/2 - th: x = sin a, z = cos a)
      const mk = (mat, y) => { const geo = new THREE.RingGeometry(rimR + .05, R.r + .05, 3, 1, Math.PI / 2 - a1, a1 - a0); geo.rotateX(-Math.PI / 2); own.push(geo); const m = new THREE.Mesh(geo, mat); m.position.set(R.cx, y, R.cz); root.add(m); return m; };
      const v = mk(voidMat, .02); v.userData.fx = true;
      const s = mk(segMat, .035); s.receiveShadow = true;
      segs.push({ s, v, d: rand(0, .8), vy: 0, rx: rand(-1, 1) });
    }
    // the eye: a ring of crystal inlaid in the floor's middle
    const eg = new THREE.RingGeometry(2.2, 2.7, 40); eg.rotateX(-Math.PI / 2); own.push(eg);
    eye = new THREE.Mesh(eg, glowMat(TH.crystal || '#a8e0ff', .55)); eye.position.set(R.cx, .04, R.cz); eye.userData.fx = true; root.add(eye);
    // the four rods: bronze poles with a crystal on top (stand on one to ground it while she is aloft)
    R.rodsAt = [];
    const nr = row.rods || 4, rr = rimR - 3;
    for (let i = 0; i < nr; i++) {
      const a = (i + .5) / nr * TAU, x = R.cx + Math.sin(a) * rr, z = R.cz + Math.cos(a) * rr;
      tcyl(stat, .5, .6, .3, MARB2, x, .15, z, 8); tcyl(stat, .1, .14, 6, BRONZE, x, 3.2, z, 6);
      const cm = glowMat('#7a9ab8', .7), cr = crystalAt(root, x, 6.6, z, 1.4, cm);
      const bg = new THREE.CylinderGeometry(.08, .08, 30, 5); own.push(bg);
      const beam = new THREE.Mesh(bg, glowMat('#e8f8ff', 0)); beam.position.set(x, 21.5, z); beam.userData.fx = true; root.add(beam);
      const rgG = new THREE.RingGeometry(ROD_R - .2, ROD_R, 32); rgG.rotateX(-Math.PI / 2); own.push(rgG);
      const rgM = glowMat('#a8e0ff', .2), rg = new THREE.Mesh(rgG, rgM); rg.position.set(x, .05, z); rg.userData.fx = true; root.add(rg);
      cols.push({ type: 'circle', x, z, r: .35 }); R.rodsAt.push({ x, z });
      rods.push({ x, z, cm, cr, beam, rgM });
    }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + TAU / 8; brazier(R.cx + Math.sin(a) * (R.r - 1.3), R.cz + Math.cos(a) * (R.r - 1.3), 1.1); }
    lamps.push({ x: R.cx, y: 9, z: R.cz, color: TH.light, r: R.r * 1.6, i: 1.6, flicker: false });
    return true;
  };
  // phase 3 (data.js thyella phase rim): the rim falls away; a wipe (phase 0) puts it back
  let P0 = null;
  X.onPhase = (ph, P, props) => {
    P0 = props || P0;
    if (!ph) { rimOn = false; rimT = 0; for (const S of segs) { S.s.position.y = .035; S.s.rotation.set(0, 0, 0); S.s.visible = true; S.vy = 0; } if (voidMat) voidMat.opacity = 0; if (P0?.arena) P0.arena.r = baseR; return; }
    if (P?.rim && !rimOn) { rimOn = true; rimT = 0; if (P0?.arena) P0.arena.r = rimR + 1; g.shake?.(.8); }
  };
  // past the fallen rim: no floor (the way in stays)
  X.blocked = (x, z) => { if (!rimOn || !A) return false; const dd = Math.hypot(x - A.cx, z - A.cz); return dd > rimR + .2 && dd < baseR + 1.2 && !causeway(x, z); };
  X.update = (dt, tt) => {
    for (const B of banners) { const p = B.m.geometry.attributes.position, b = B.base; for (let i = 0; i < p.count; i++) { const y = b[i * 3 + 1], k = (y + 1.1) / 2.2; p.array[i * 3 + 2] = b[i * 3 + 2] + Math.sin(tt * 4 + B.ph + y * 2) * .25 * (1 - k); } p.needsUpdate = true; }
    if (eye) { eye.material.opacity = .4 + .2 * Math.sin(tt * 1.5); eye.rotation.y = tt * .1; }
    if (rimOn && voidMat) {
      rimT += dt; voidMat.opacity = Math.min(.95, rimT * .8);
      for (const S of segs) { if (!S.s.visible || rimT < S.d) continue; S.vy -= dt * 9; S.s.position.y += S.vy * dt; if (S.s.position.y < -8) S.s.visible = false; }
      // anyone (my hero) left standing out there is set back on the floor
      const H = g.player; if (H && !H.remote && A) { const dx = H.pos.x - A.cx, dz = H.pos.z - A.cz, dd = Math.hypot(dx, dz); if (dd > rimR && dd < baseR + 1 && !causeway(H.pos.x, H.pos.z)) { H.pos.x = A.cx + dx / dd * (rimR - .6); H.pos.z = A.cz + dz / dd * (rimR - .6); } }
    }
    // the rods: dim; while she is aloft, the ones still to ground crackle with a beam up to the eye; grounded ones burn steady
    const BA = g.dungeons?.run?.boss?.anim, up = (BA?.aloft || 0) > 0, mask = BA?.rods || 0;
    rods.forEach((R, i) => {
      const done = up && (mask & (1 << i)), live = up && !done;
      R.cm.color.set(done ? '#7affd0' : live ? '#ffffff' : '#7a9ab8'); R.cm.opacity = live ? .6 + .4 * Math.abs(Math.sin(tt * 17 + i)) : done ? .9 : .55;
      R.beam.material.opacity = live ? .25 + .35 * Math.abs(Math.sin(tt * 23 + i * 2)) : 0;
      R.rgM.opacity = live ? .5 + .3 * Math.sin(tt * 6) : done ? .35 : .15; R.rgM.color.set(done ? '#7affd0' : '#a8e0ff');
      R.cr.rotation.y += dt * (live ? 3 : .4);
    });
  };
  X.rim = () => ({ on: rimOn, r: rimR, base: baseR }); // (tests)
  // the storm-nest: a great nest of branches and feathers, a coffer of offerings in it
  X.cache = (W, props) => {
    const c = { x: W.cx, z: W.cz - 1.5 }; props.cache = c;
    const grp = new THREE.Group(); grp.position.set(c.x, 0, c.z); root.add(grp);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; const b = box(grp, .18, .18, 2.6, i % 2 ? '#6a5a44' : '#8a7a5a', Math.sin(a) * 1.6, .25 + (i % 3) * .1, Math.cos(a) * 1.6); b.rotation.y = a + Math.PI / 2; }
    box(grp, 1.7, .85, 1.05, BRONZE, 0, .45, 0); box(grp, 1.8, .14, 1.15, '#d8b860', 0, .88, 0);
    for (let i = 0; i < 6; i++) box(grp, .5, .06, .9, i % 2 ? '#4a5468' : '#c8d8ec', -1.1 + i * .45, .1, 1.3).rotation.y = i * .5; // (her feathers)
    const lid = new THREE.Group(); lid.position.set(0, .95, -.52); grp.add(lid); box(lid, 1.8, .2, 1.1, '#8a6a3a', 0, .1, .52); box(lid, 1.85, .08, .18, '#d8b860', 0, .2, .52); props.lid = lid;
    crystalAt(root, c.x, 2.4, c.z, 1, glowMat(TH.crystal || '#a8e0ff', .8));
    cols.push({ type: 'box', x: c.x, z: c.z, hw: 1, hd: .65, rot: 0 });
    lamps.push({ x: c.x, y: 2, z: c.z, color: TH.light, r: 9, i: 2, flicker: false });
    return true;
  };
  X.dispose = () => { pyl = null; segs = []; rods = []; banners.length = 0; A = null; rimOn = false; P0 = null; };
  void ROCKS;
  return X;
};

// ------------------------------------------------------------------ the lobby by Rhodos: a small marble propylon, a crystal of the winds
LOOKS.storm = (grp) => {
  const M = '#d8dce4', M2 = '#c4c8d2', BR = '#a8844a';
  box(grp, 7.4, .4, 3.2, M2, 0, .2, -6); box(grp, 6.8, .3, 2.8, M, 0, .55, -6);
  for (const sx of [-1, -.35, .35, 1]) { tcyl(grp, .32, .38, 4.6, M, sx * 2.8, 3.0, -6, 10); box(grp, .9, .25, .9, M2, sx * 2.8, 5.4, -6); }
  box(grp, 7.2, .5, 1.2, M, 0, 5.8, -6); cone(grp, 3.8, 1.3, M2, 0, 6.7, -6, 3).rotation.y = Math.PI / 2;
  box(grp, 2.6, 3.6, .2, '#9ab8e0', 0, 2.5, -6.4); // (the sky through the door)
  tcyl(grp, .5, .6, 1.0, BR, 2.8, .5, -3.4, 8);
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(.45, 0), new THREE.MeshBasicMaterial({ color: '#a8e0ff' })); m.scale.y = 1.8; m.position.set(2.8, 1.6, -3.4); grp.add(m);
};
