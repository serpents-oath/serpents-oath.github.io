// Campaign chapters 5-20 (Roy 25.11): one boss engine for the sixteen new bosses. A boss is described by data: its
// phases (each an allowlist of attacks), and its attacks (a telegraph on the ground that fills while it winds up, the
// blow where the shape lay, then a recovery). The package's rules (01_DESIGN/02_COMBAT_AND_PROGRESSION.md) are built in:
// telegraph -> damage window -> recovery, never the same attack three times running, one phase change at a time, stale
// shapes cleared on a phase change, a yield at 1 HP for the bosses the story does not kill, no talk while hazards run.
//
//   registerCBoss('c5_hound', { name: L(..), title: L(..), make: () => rig, hp: 800, dmg: 20, speed: 4, radius: 1.2, height: 2.4,
//     scale: 1.4, keep: 3, leash: { x, z, r }, yield: true,
//     phases: [{ hp: 1, attacks: ['charge', 'sweep'] }, { hp: .7, attacks: [...], onEnter(b) {} }],
//     attacks: { charge: { wind: 1.4, rec: 2.5, min: 4, max: 30, w: 3, shapes: [{ t: 'lane', len: 18, w: 2.6, track: .6 }], mul: 1.2, dash: true, vuln: 2.5 }, ... },
//     onUpdate(b, dt) {}, onDashEnd(b, A, hit) {} });
//   Shapes: lane {len, w, a?, track?} · sector {r, half, back?} · circle {r, at: 'player' | 'self' | {x, z}, track?} · ring {r0, r1} (safe inside r0)
//   An attack may instead give begin(b, A) / step(b, A, dt, k) / strike(b, A) / end(b, A) for anything of its own.
//   b.zone({x, z, r, delay, mul, linger, color}) drops a delayed blast (a falling shot, a vent, a pool).
import * as THREE from '../three.module.min.js';
import { Enemy, ETYPES, angTo, lerpAng } from '../entities.js';
import { animateRig } from '../models.js';
import { batchRig } from '../rigbatch.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';
import { L } from '../text.js';
import { TELE_K } from '../projectiles.js';
import { teleCircle, teleSector, teleLane, TELE_MAT, bossBar } from '../boss.js';
import { windFor, MORTAL_MUL_CAP } from '../campdiff.js'; // Roy 03.12: the campaign's difficulty (g.camp; null online and without a tier: everything below is then as it was)
import { applyVariants } from './cbvariants.js';
import { PHASE_PLAN, PHASE_EXTRA } from './cbphases.js';

const TAU = Math.PI * 2, tmp = new THREE.Vector3();
const sfx = (n, o) => { if (n) audio.sfxPlay(n, o); };
const angDiff = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const DEFS = {};

// a ring on the ground: the blow lands between r0 and r1 (stand inside r0 or outside r1)
export function teleRing(g, x, z, r0, r1, lift = .08) {
  const grp = new THREE.Group();
  const fill = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), TELE_MAT()); fill.rotation.x = -Math.PI / 2;
  const eA = new THREE.Mesh(new THREE.RingGeometry(r0, r0 + .14, 48), TELE_MAT()), eB = new THREE.Mesh(new THREE.RingGeometry(r1 - .14, r1, 48), TELE_MAT());
  for (const e of [eA, eB]) { e.rotation.x = -Math.PI / 2; e.material.opacity = .5 * TELE_K; grp.add(e); }
  grp.add(fill); grp.renderOrder = 5; grp.position.set(x, g.world.ground(x, z) + lift, z); g.scene.add(grp);
  return { grp, lift, set(k) { fill.material.opacity = (.08 + k * .2) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [fill, eA, eB]) { m.geometry.dispose(); m.material.dispose(); } } };
}

export function registerCBoss(id, def) {
  // Roy 10.12 (CAMPAIGN ONLY): the phase plan (cbphases.js) lays names, colours, a new tempo and a signature mechanic over each phase
  if (PHASE_PLAN[id] && def.phases) def.phases = def.phases.map((ph, i) => ({ ...ph, ...(PHASE_PLAN[id][i] || {}) }));
  // (a long fight: the plan may split a phase in two: a clone of the phase before it, with its own name, weather and waves; cbphases.js PHASE_EXTRA)
  for (const X of PHASE_EXTRA[id] || []) {
    let j = 0; def.phases.forEach((ph, k) => { if (ph.hp >= X.hp) j = k; });
    const base = def.phases[j]; def.phases.splice(j + 1, 0, { hp: X.hp, attacks: base.attacks, speed: base.speed, ...X });
  }
  DEFS[id] = def;
  ETYPES[id] = {
    hp: def.hp || 800, dmg: def.dmg || 20, speed: def.speed || 3.4, range: def.keep || 3, windup: 1, lunge: 0, radius: def.radius || 1, recover: 1,
    color: def.color || '#8a6a3a', height: def.height || 2.6, hy: def.hy || (def.height || 2.6) * .55, splash: def.splash || ['#ffffff', '#ffd08a', '#8a6a3a'],
    make: def.make, animate: def.animate, expMul: def.expMul ?? 12, heavy: true, noStagger: true, boss: true, aggro: 60, flying: !!def.flying, hover: def.hover,
  };
}
export function installCBoss(g) { g.enemyClass ||= {}; for (const id in DEFS) g.enemyClass[id] = CBoss; }

export class CBoss extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, story: true, boss: true, spawnFx: false });
    const D = this.D = DEFS[type];
    this.boss = true; this.elite = true; this.bar.visible = false;
    this.state = 'chase'; this.act = null; this.recoverT = D.firstWait ?? 2; this.phase = 0; this.history = [];
    this.teles = []; this.zones = []; this.adds = []; this.vuln = 0; this.shield = false; this.yielded = false; this.dying = -1; this.frozen = !!opts.frozen;
    this.ui = bossBar(D.name, D.title); this.ghost = 1;
    this.trans = 0; this.phaseAt = 0; this.rainT = 0; this.waveT = 0; this.auraT = 0; this.focusT = 0; this.pendingEnter = null;
    this.facing = opts.facing ?? 0;
    this.center = opts.center || D.leash || { x, z, r: 40 };
    if (D.scale) { this.baseScale *= D.scale; this.rig.root.scale.setScalar(this.baseScale); }
    this.seed = 12345; this.cd = {};
    // Roy 03.12 (campaign difficulty): this boss's own attack table and phase lists for its tier (DEMIGOD+: the tier's extra attacks, cbvariants.js); the shared D is never changed
    { const V = applyVariants(type, D, g.camp); this.atk = V ? V.atk : D.attacks; this.PH = V ? V.PH : D.phases; this.tierAdv = V ? V.adv : null; this.tierExt = V ? V.ext : null; }
    D.onSpawn?.(this);
    // a fall in a late phase starts again from it: the phases already passed are entered at once, without the beat
    for (let nx = this.PH[this.phase + 1]; nx && this.hp <= this.maxHp * nx.hp && (!this.PH[this.phase].hold || this.PH[this.phase].hold(this)); nx = this.PH[this.phase + 1]) { this.phase++; try { nx.onEnter?.(this); } catch (err) { console.warn('boss phase onEnter', err); } }
    this.drawTicks(); this.drawHp();
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; } // its own stream: the same fight from the same start
  updateBar() { this.bar.visible = false; }
  drawHp() {
    if (!this.ui) return;
    const k = Math.max(0, this.hp / this.maxHp); this.ghost = Math.max(k, this.ghost - .004);
    this.ui.querySelector('.bb-fill').style.width = (k * 100).toFixed(1) + '%';
    this.ui.querySelector('.bb-ghost').style.width = (this.ghost * 100).toFixed(1) + '%';
  }
  // Roy 10.12: a tick on the bar where each phase begins, and the phase's name flashed under it
  drawTicks() {
    const fr = this.ui?.querySelector('.bb-frame'); if (!fr) return;
    fr.querySelectorAll('.bb-tick').forEach((e) => e.remove());
    this.PH.forEach((ph, i) => { if (i < 1) return; const e = document.createElement('div'); e.className = 'bb-tick'; e.style.left = (ph.hp * 100) + '%'; fr.appendChild(e); });
    const b = this.ui.querySelector('.bb-phase'); if (b) { b.className = 'bb-phase'; b.textContent = ''; }
  }
  banner(txt, color) {
    const b = this.ui?.querySelector('.bb-phase'); if (!b) return;
    b.textContent = t(txt); b.style.setProperty('--pc', color || '#ffd08a'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  hideBar() { if (this.ui) { this.ui.classList.add('gone'); const el = this.ui, tok = el.tok; setTimeout(() => { if (el.tok === tok) el.hidden = true; }, 900); this.ui = null; } }
  say(txt, kind = 'crit') { this.g.floatAt?.(this.pos, t(txt), kind, (this.T.height || 2.6) * (this.D.scale || 1) + .4); }
  damage(amount, from, o = {}) {
    if (this.dead || this.dying >= 0 || this.yielded) return false;
    const g = this.g;
    if (this.trans > 0) { if (!this.transT || g.time > this.transT) { this.transT = g.time + 1; this.say(L('מתעורר...', 'Awakening...'), 'miss'); } sfx('clang', { vol: .4 }); return false; } // (Roy 10.12: the phase change is a beat, not a hit window)
    if (this.shield) {
      sfx('clang'); g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.4, this.pos.z), 5, { colors: ['#ffffff', this.D.shieldColor || '#9fe8ff'], speed: 3, life: .25 });
      if (!this.shieldT || g.time > this.shieldT) { this.shieldT = g.time + 3.5; this.say(this.D.shieldText || L('חסין', 'Immune'), 'miss'); this.D.onShieldHit?.(this); }
      return false;
    }
    let k = this.vuln > 0 ? (this.D.vulnMul || 1.3) : 1;
    if (this.D.onDamage) k *= this.D.onDamage(this, amount, o) ?? 1;
    if (this.D.yield && this.hp - amount * k * (g.camp ? g.camp.out : 1) <= 1) { this.yieldNow(); return true; } // (the tier's own damage factor: Enemy.damage applies it)
    const r = super.damage(amount * k, from, { ...o, stun: 0, stagger: 0 });
    this.drawHp();
    return r;
  }
  // the bosses the story spares: held at 1 HP, every hazard gone, one event (the chapter's script takes it from there)
  yieldNow() {
    if (this.yielded) return;
    this.hp = 1; this.yielded = true; this.act = null; this.clearFx(); this.drawHp(); this.hideBar();
    for (const a of this.adds) if (!a.dead) a.die();
    this.anim.moving = false; this.anim.windup = 0; this.anim.attackT = -1; this.anim.stagger = 1.2;
    this.g.shake?.(.5); sfx('quake_slam'); this.D.onYield?.(this);
  }
  near(v, x, z, r) { return v && !v.dead && Math.hypot(v.pos.x - x, v.pos.z - z) < r + (v.radius || .4); }
  hurtAll(test, mul, o = {}) {
    const g = this.g; let n = 0;
    for (const v of [g.player, ...g.allies]) {
      if (!v || v.dead || !test(v) || (v === g.player && g.playerVeiled)) continue;
      v.damage(this.dmg * mul, o.from || this.pos, { heavy: o.heavy, tick: o.tick, cat: o.cat || 'boss' }); n++;
    }
    return n;
  }
  stun(sec, vuln = true) { this.act = null; this.killTeles(); this.stunT = sec; if (vuln) this.vuln = Math.max(this.vuln, sec); this.anim.stagger = sec; this.say(L('חשוף!', 'Opening!')); }
  // ---- shapes
  shape(s, A) {
    const g = this.g, p = g.player, x = this.pos.x, z = this.pos.z;
    if (s.t === 'lane') { const a = s.a ?? angTo(this.pos, p.pos); const T = teleLane(g, x, z, a, s.len, s.w); return { s, T, a, x, z }; }
    if (s.t === 'sector') { const a = s.a ?? (s.back ? this.facing + Math.PI : this.facing); const T = teleSector(g, x, z, a, s.r, s.half); return { s, T, a, x, z }; }
    if (s.t === 'ring') { const c = s.at && s.at !== 'self' ? s.at : this.pos; return { s, T: teleRing(g, c.x, c.z, s.r0, s.r1), x: c.x, z: c.z }; }
    const c = s.at === 'player' || !s.at ? { x: p.pos.x + (s.dx || 0), z: p.pos.z + (s.dz || 0) } : s.at === 'self' ? this.pos : s.at;
    return { s, T: teleCircle(g, c.x, c.z, s.r), x: c.x, z: c.z };
  }
  inShape(Q, v) {
    const s = Q.s, r = v.radius || .4, dx = v.pos.x - Q.x, dz = v.pos.z - Q.z;
    if (s.t === 'lane') { const fx = Math.sin(Q.a), fz = Math.cos(Q.a), al = dx * fx + dz * fz; return al > -.6 && al < s.len + r && Math.abs(dx * fz - dz * fx) < s.w / 2 + r; }
    if (s.t === 'sector') return Math.hypot(dx, dz) < s.r + r && angDiff(Math.atan2(dx, dz), Q.a) < s.half + .08;
    if (s.t === 'ring') { const d = Math.hypot(dx, dz); return d > s.r0 - r * .5 && d < s.r1 + r; }
    return Math.hypot(dx, dz) < s.r + r;
  }
  killTeles() { for (const te of this.teles) te.kill(); this.teles.length = 0; }
  zone(o) {
    const g = this.g, T = teleCircle(g, o.x, o.z, o.r);
    this.zones.push({ x: o.x, z: o.z, r: o.r, t: 0, delay: o.delay ?? 1.2, mul: o.mul ?? .8, linger: o.linger || 0, tick: 0, T, color: o.color || '#ff8a4a', hit: false, sfx: o.sfx, onHit: o.onHit });
  }
  begin(id) {
    const D = this.D, def = this.atk[id], A = { id, def, t: 0, struck: false, wind: def.wind ?? 1, rec: def.rec ?? 1, shapes: [] };
    const k = this.g.flags.c_easy ? 1.35 : 1; A.wind *= k; // (the package's Story setting: wider telegraphs)
    // Roy 03.12 (campaign difficulty): the tier's attack rate speeds or slows the wind-up (a tell is never cut under WIND_FLOOR), its recovery factor
    // scales the recovery once; the blow lands when the wind-up ends, so the hitbox, the sound and the effect keep to the contact frame
    { const C = this.g.camp, pr = this.PH[this.phase].rate || 1; if (C) { A.wind = windFor(A.wind, C.rate / pr, def.windFloor); A.rec *= C.rec * (this.PH[this.phase].gap || 1); } else A.wind *= pr; }
    this.act = A; this.history.push(id); if (this.history.length > 3) this.history.shift();
    if (def.cd) this.cd[id] = this.g.time + def.cd;
    const list = typeof def.shapes === 'function' ? def.shapes(this, A) : def.shapes;
    for (const s of list || []) { const Q = this.shape(s, A); A.shapes.push(Q); this.teles.push(Q.T); }
    sfx(def.sfxWind || 'boss_hiss'); def.begin?.(this, A);
    this.g.onBossMove?.(this, id); // Roy 05.12 (Divine Paths): the signature move shows the reward skill she earns from this boss (js/divine/runtime.js bossEcho; look only)
  }
  choose(d) {
    const ph = this.PH[this.phase], A9 = this.atk, H = this.history, now = this.g.time;
    const ok = (id) => { const a = A9[id]; return a && !(this.cd[id] > now) && d >= (a.min ?? 0) && d <= (a.max ?? 99) && (!a.can || a.can(this)); };
    let list = ph.attacks.filter(ok);
    if (this.g.camp?.easy && list.length > 1) { const mild = list.filter((id) => (A9[id].mul ?? 1) < MORTAL_MUL_CAP); if (mild.length) list = mild; } // Roy 03.12: MORTAL leaves out the heaviest blows while another attack remains
    const fresh = list.filter((id) => id !== H[H.length - 1]); if (fresh.length) list = fresh; // no immediate repeat when there is another
    if (!list.length) return null;
    const wt = (id) => (A9[id].weight ?? 1) * (ph.focus === id && this.focusT > 0 ? 2.6 : 1); // Roy 10.12: the phase's new move is shown early and often
    let tot = 0; for (const id of list) tot += wt(id);
    let r = this.rnd() * tot; for (const id of list) { r -= wt(id); if (r <= 0) return id; }
    return list[0];
  }
  step(dt) {
    const g = this.g, A = this.act, def = A.def, p = g.player; A.t += dt;
    const k = clamp01(A.t / A.wind);
    this.anim.moving = false;
    if (A.t < A.wind) {
      this.anim.windup = A.wind - A.t; this.anim.attackT = -1;
      for (const Q of A.shapes) {
        const s = Q.s;
        if (s.track && k < s.track) {
          if (s.t === 'lane' && s.a == null) { Q.a = lerpAng(Q.a, angTo(this.pos, p.pos), 1 - Math.pow(.02, dt)); Q.T.move(this.pos.x, this.pos.z, Q.a); }
          else if (s.t === 'sector' && s.a == null) { this.faceTo(p.pos, 1 - Math.pow(.02, dt)); Q.a = s.back ? this.facing + Math.PI : this.facing; Q.T.grp.rotation.y = Q.a; }
          else if (s.t === 'circle' && (s.at === 'player' || !s.at)) { Q.x = p.pos.x + (s.dx || 0); Q.z = p.pos.z + (s.dz || 0); Q.T.grp.position.set(Q.x, g.world.ground(Q.x, Q.z) + .08, Q.z); }
        }
        Q.T.set(k);
      }
      const L0 = A.shapes[0]; if (L0 && L0.s.t === 'lane' && !def.noFace) this.facing = lerpAng(this.facing, L0.a, 1 - Math.pow(.001, dt));
      def.step?.(this, A, dt, k);
    } else if (!A.struck) {
      A.struck = true; this.anim.windup = 0; this.anim.attackT = .1;
      sfx(def.sfxHit || 'heavy_swing'); if (def.shake !== 0) g.shake?.(def.shake ?? .35);
      const mul = (def.mul ?? 1) * (g.flags.c_easy ? .65 : 1);
      if (!def.noHit) for (const Q of A.shapes) {
        A.hits = (A.hits || 0) + this.hurtAll((v) => this.inShape(Q, v), mul, { heavy: def.heavy !== false, from: Q.s.t === 'circle' ? tmp.set(Q.x, 0, Q.z).clone() : null });
        const y = g.world.ground(Q.x, Q.z); g.fx.spawn(tmp.set(Q.x, y + .4, Q.z), 12, { colors: def.fx || ['#ffffff', '#ffd08a', '#8a6a4a'], speed: 5, life: .5, gravity: 8 });
      }
      this.killTeles();
      if (def.dash && A.shapes[0]) this.dash = { a: A.shapes[0].a, left: A.shapes[0].s.len - 1.5, v: def.dashSpeed || 26, A };
      if (def.vuln && !def.dash) this.vuln = def.vuln;
      if (def.adds) this.summon(def.adds);
      def.strike?.(this, A);
    } else {
      this.anim.attackT = Math.min(1, .1 + (A.t - A.wind) / .35);
      if (this.dash) this.dashStep(dt);
      def.step?.(this, A, dt, 1);
      if (A.t >= A.wind + A.rec && !this.dash) { this.anim.attackT = -1; this.act = null; def.end?.(this, A); this.recoverT = (this.D.gap ?? .9) * (.8 + this.rnd() * .5) * (this.g.camp ? this.g.camp.rec : 1); const cb = this.PH[this.phase].combo; if (cb && this.rnd() < cb) this.recoverT = Math.min(this.recoverT, .35); } // (a combo: the next blow follows at once; every one still has its full tell)
    }
  }
  // a charge runs down its lane; D.dashStop(b, x, z) names what stands in the way (a pillar): the chapter decides what follows
  dashStep(dt) {
    const d = this.dash, st = Math.min(d.left, d.v * dt), fx = Math.sin(d.a), fz = Math.cos(d.a), nx = this.pos.x + fx * st, nz = this.pos.z + fz * st;
    const hit = this.D.dashStop?.(this, nx, nz);
    const blocked = hit || this.g.world.realm?.blocked?.(nx + fx * this.radius, nz + fz * this.radius);
    if (!blocked) { this.pos.x = nx; this.pos.z = nz; this.pos.y = this.groundY(); d.left -= st; this.anim.moving = true; this.anim.speed = 2.2; }
    if (blocked || d.left <= 0) { this.dash = null; if (d.A.def.vuln) this.vuln = d.A.def.vuln; this.D.onDashEnd?.(this, d.A, hit || (blocked ? 'wall' : null)); }
  }
  summon(spec) {
    const g = this.g; let n = spec.n || 2, max = spec.max ?? 4; this.adds = this.adds.filter((a) => !a.dead);
    if (g.camp?.easy) { n = Math.max(1, Math.ceil(n / 2)); max = Math.min(max, 2); } // Roy 03.12: MORTAL, fewer concurrent hazards
    for (let i = 0; i < n && this.adds.length < max; i++) {
      const a = this.rnd() * TAU, r = spec.r || 6; let x = this.pos.x + Math.sin(a) * r, z = this.pos.z + Math.cos(a) * r;
      if (g.world.realm?.blocked?.(x, z)) { x = this.pos.x; z = this.pos.z; }
      this.adds.push(g.spawnEnemy(spec.type, x, z, { story: true, level: Math.max(1, this.level - (spec.under ?? 2)), aggroBonus: 40 }));
    }
  }
  update(dt) {
    const g = this.g, T = this.T, D = this.D, p = g.player, an = this.anim;
    if (this.dead) return;
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.restoreMats();
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    this.vuln = Math.max(0, this.vuln - dt);
    if (an.stagger > 0) an.stagger = Math.max(0, an.stagger - dt);
    this.updateZones(dt);
    if (this.yielded || this.frozen || g.cutscene || !p || p.dead) { an.moving = false; an.windup = 0; if (!this.act) an.attackT = -1; this.finish(dt); this.drawHp(); return; }
    D.onUpdate?.(this, dt);
    if (this.stunT > 0) { this.stunT -= dt; an.moving = false; this.finish(dt); this.drawHp(); return; }
    // Roy 10.12: a phase change is a beat: she roars and cannot be hurt (the player breathes, steps back), the phase is named, and
    // then the boss is left open for a moment: the reward for getting this far (cbphases.js; the engine's own rules below)
    if (this.trans > 0) {
      an.moving = false; an.windup = 0; an.attackT = -1;
      if ((this.auraT -= dt) <= 0) { this.auraT = .12; g.fx.spawn(tmp.set(this.pos.x + (this.rnd() - .5) * 2.4, this.pos.y + .4, this.pos.z + (this.rnd() - .5) * 2.4), 3, { colors: ['#ffffff', this.PH[this.phase].color || '#ffd08a'], speed: 4, life: .8, gravity: -3 }); }
      if ((this.trans -= dt) <= 0) {
        this.trans = 0; const ph = this.PH[this.phase]; this.recoverT = 1;
        try { ph.onEnter?.(this); } catch (err) { console.warn('boss phase onEnter', err); } this.focusT = ph.focus ? 28 : 0; this.rainT = ph.rain ? (ph.rain.first ?? 3) : 0; this.waveT = ph.waves ? (ph.waves.first ?? ph.waves.every) : 0;
        if (ph.adds) this.summon(ph.adds);
        if (!this.act && !this.yielded) this.stun(ph.exposed ?? 2.2);
        g.onCBossPhase?.(this, this.phase);
      }
      this.finish(dt); this.drawHp(); return;
    }
    const nx = this.PH[this.phase + 1];
    if (!this.act && nx && this.hp <= this.maxHp * nx.hp && (!this.PH[this.phase].hold || this.PH[this.phase].hold(this))) {
      this.phase++; this.clearFx(); this.history.length = 0; this.recoverT = 1.6; this.trans = 1.7; this.transT = 0; this.focusT = 0; this.rainT = 0;
      const col = nx.color || '#ffd08a'; g.shake?.(.5); sfx('boss_roar');
      g.skillFx?.ring?.({ x: this.pos.x, y: g.world.ground(this.pos.x, this.pos.z), z: this.pos.z }, { r0: .5, r1: 9, color: col, life: .8 });
      g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.2, this.pos.z), 34, { colors: ['#ffffff', col], speed: 8, life: 1, gravity: 2, spread: 2 });
      this.banner(L(`שלב ${['', 'ב', 'ג', 'ד', 'ה'][this.phase] || this.phase + 1}: ${nx.name?.he || ''}`, `PHASE ${['', 'II', 'III', 'IV', 'V'][this.phase] || this.phase + 1}: ${nx.name?.en || ''}`), col);
      this.say(nx.name || L('שלב חדש', 'New phase'), 'crit');
    }
    // Roy 10.12: the phase's own weather (cbphases.js rain): blasts that fall near her, each with its full telegraph, never more than a few at once
    { const ph = this.PH[this.phase]; if (this.focusT > 0) this.focusT -= dt;
      if (ph.rain && !this.yielded && this.rainT > 0 && (this.rainT -= dt) <= 0) {
        const R = ph.rain; this.rainT = R.every; const pp = p.pos;
        if (this.zones.length < 5) for (let i = 0; i < (R.n || 1); i++) { const a = this.rnd() * TAU, d = i ? 2 + this.rnd() * 5 : this.rnd() * 1.5; const q = { x: pp.x + Math.sin(a) * d, z: pp.z + Math.cos(a) * d }; const c = this.center; let x = q.x, zz = q.z; if (c?.r) { const dd = Math.hypot(x - c.x, zz - c.z); if (dd > c.r) { x = c.x + (x - c.x) / dd * c.r; zz = c.z + (zz - c.z) / dd * c.r; } } this.zone({ x, z: zz, r: R.r || 2.2, delay: R.delay || 1.5, mul: R.mul ?? .6, color: R.color || ph.color || '#ff8a4a', sfx: R.sfx }); }
      }
      if (ph.waves && !this.yielded && this.waveT > 0 && (this.waveT -= dt) <= 0) { this.waveT = ph.waves.every; this.summon(ph.waves.spec); this.say(ph.waves.say || L('מגיעים עוד!', 'More are coming!'), 'miss'); }
      if (this.phase > 0 && (this.auraT -= dt) <= 0) { this.auraT = .3; g.fx.spawn(tmp.set(this.pos.x + (this.rnd() - .5) * 1.6, this.pos.y + 1 + this.rnd() * 1.6, this.pos.z + (this.rnd() - .5) * 1.6), 1, { colors: [ph.color || '#ffd08a', '#ffffff'], speed: 1, life: .9, gravity: -1.5 }); } }
    if (this.act) this.step(dt);
    else {
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), keep = D.keep ?? 3;
      this.faceTo(p.pos, 1 - Math.pow(.03, dt)); an.windup = 0; an.attackT = -1;
      if (!D.still) {
        const C = this.center, sp = T.speed * (1 - this.slow) * (this.PH[this.phase].speed || 1) * (d > 12 ? 1.5 : 1);
        let gx = p.pos.x, gz = p.pos.z; const cd = Math.hypot(gx - C.x, gz - C.z); if (C.r && cd > C.r) { gx = C.x + (gx - C.x) / cd * C.r; gz = C.z + (gz - C.z) / cd * C.r; }
        const gd = Math.hypot(gx - this.pos.x, gz - this.pos.z);
        if (d > keep && gd > .5) { const a = angTo(this.pos, { x: gx, z: gz }); this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt); an.moving = true; an.speed = sp / 3.4; } else an.moving = false;
      }
      this.recoverT -= dt;
      if (this.recoverT <= 0) { const id = this.choose(d); if (id) this.begin(id); else this.recoverT = .4; }
    }
    this.finish(dt); this.drawHp();
  }
  updateZones(dt) {
    const g = this.g;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const Z = this.zones[i]; Z.t += dt;
      if (!Z.hit) {
        Z.T.set(clamp01(Z.t / Z.delay));
        if (Z.t >= Z.delay) {
          Z.hit = true; sfx(Z.sfx || 'quake_slam', { vol: .5 });
          if (!this.yielded) this.hurtAll((v) => this.near(v, Z.x, Z.z, Z.r), Z.mul * (g.flags.c_easy ? .65 : 1), { from: tmp.set(Z.x, 0, Z.z).clone() });
          g.fx.spawn(tmp.set(Z.x, g.world.ground(Z.x, Z.z) + .4, Z.z), 14, { colors: ['#ffffff', Z.color], speed: 5, life: .55, gravity: 7 });
          g.skillFx?.ring?.({ x: Z.x, y: g.world.ground(Z.x, Z.z), z: Z.z }, { r0: .3, r1: Z.r, color: Z.color, life: .4 });
          Z.onHit?.(this, Z);
          if (!Z.linger) { Z.T.kill(); this.zones.splice(i, 1); }
        }
      } else {
        Z.tick -= dt;
        if (Z.tick <= 0) { Z.tick = .6; if (!this.yielded) this.hurtAll((v) => this.near(v, Z.x, Z.z, Z.r) && v.inv <= 0, .15, { tick: true }); }
        if (Z.t >= Z.delay + Z.linger) { Z.T.kill(); this.zones.splice(i, 1); }
      }
    }
  }
  finish(dt) {
    if (this.flying) this.pos.y += (this.groundY() - this.pos.y) * Math.min(1, dt * 6);
    if (!this.rig.root.userData.rb) batchRig(this.rig);
    if (this.T.animate) this.T.animate(this.rig, dt, this.anim, this); else animateRig(this.rig, dt, this.anim); // (a boss's own rig drawn merged like every monster's: rigbatch.js)
    if (this.T.animate) this.rig.tick?.(this.rig, dt, this.anim); // (animateRig has already ticked a rig that has no animate of its own)
    this.markSafe(); this.sync();
  }
  clearFx() { this.killTeles(); for (const Z of this.zones) Z.T.kill(); this.zones.length = 0; this.dash = null; }
  die() {
    if (this.dead || this.dying >= 0) return;
    const g = this.g; this.hp = 0; this.dying = 0; this.act = null; this.clearFx(); this.flashT = 0; this.restoreMats();
    for (const a of this.adds) if (!a.dead) a.die();
    sfx('boss_roar', { vol: .8 }); this.drawHp(); this.hideBar();
    this.dead = true; this.bar.removeFromParent(); g.onEnemyKilled?.(this); this.D.onDeath?.(this);
    const s0 = this.baseScale;
    g.updaters.push({ fn: (dt) => {
      this.dying = Math.min(this.holdDeath ? .6 : 1, this.dying + dt / 2.4);
      this.rig.root.scale.setScalar(s0 * (1 - this.dying * .35)); this.rig.root.position.y = this.pos.y - this.dying * .6;
      if (Math.random() < .4) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * 2, this.pos.y + 1 + Math.random() * 2, this.pos.z + (Math.random() - .5) * 2), 2, { colors: this.T.splash, speed: 2, life: .9, gravity: -1 });
      if (this.dying >= 1) { g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.5, this.pos.z), 36, { colors: this.T.splash, speed: 7, life: 1.1, gravity: -1, spread: 2.5 }); this.remove(); this.done = true; return false; }
      return true;
    } });
  }
  dispose() { this.clearFx(); this.hideBar(); super.dispose(); }
}
