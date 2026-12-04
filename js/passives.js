// Round 33 (Roy's MASTER spec 9.5, 10, 11, 12.3, and the dual-wield addendum 5): the runtime of the equipment's passives.
// ONE place for every family passive (17 weapon families), every set passive (17 sets, stages I-V) and the legendary impact
// visuals (one configured effect per legendary weapon identity, catalog.js IMPACTS). main.js and entities.js call five hooks:
//   g.items.critAdd(e)            before a blow's crit roll: crit chance this blow gets on top (Artemis' mark, Argive every Nth)
//   g.items.pre(e, info)          before e.damage: { mul, add } for the blow (hunt stacks, marks, armour breaks, vendetta ...)
//   g.items.post(e, amount, info) after a blow landed: the procs (poison, burn, waves, chains, echoes ...) and the impact visual
//   g.items.hurt(amount, from)    a blow on V: her protections (ward, blessing, poise, retribution store ...)
//   g.items.onKill(e)             a foe she felled (Charon's toll, the abyssal pulse, the siphon)
// Safeguards (spec 10.3, addendum 5): the proc budget. Every chance, every "each Nth hit" and every per-hit charge is scaled
// by the loadout's procMul (catalog.js: a sword's hits a second over this weapon's, in this stance), so a pair's quicker
// hits do not trigger anything more often a second than a sword does; a proc's damage is sized from base = the hit / procMul,
// so its damage a second follows the weapon's damage a second; every proc has an internal cooldown on the HERO, not on a hand, so both blades of a pair
// share it; a skill's second tick (extra.tick2) never procs (main.js returns before post); a proc's own damage goes straight to
// e.damage and never procs again; bosses are never staggered by a proc, slows on them are halved and stacking vulnerabilities
// count half. The visuals are cosmetic only: they deal no damage and clean up after themselves (SkillFx.add lifetimes).
import * as THREE from './three.module.min.js';
import { FAMILIES, SET_PASSIVES, SET_BY, procMul, CATS, parseId, impactFor } from './catalog.js';
import { audio } from './audio.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)
import { gain as campStaGain } from './campsta.js'; // Roy 03.12: the campaign's wisdom / insight give stamina back, not mana

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const isBoss = (e) => !!(e?.boss || e?.T?.boss || e?.T?.bossScale || e?.story);
const alive = (e) => e && !e.dead && e.state !== 'spawn';
const sfx = (id, o) => { try { audio.sfxPlay(id, o); } catch (_) { /* (no sound in a test page) */ } };

// Roy 03.12 (campaign only): js/campgear.js fills these (its weapons' own passives, its sets' combat bonuses); null online
export const CAMP = { pre: null, post: null, hurt: null, critAdd: null, onKill: null };
export class ItemRuntime {
  constructor(g) {
    this.g = g; this.cd = {}; this.stats = {}; // stats: proc counts (tests, the addendum's section 8)
    this.lastFoe = null; this.chain = 0; this.chainT = -9; this.hits = 0; this.bless = 0; this.wardAt = -99; this.store = 0; this.hurtAt = -99; this.leechT = 0; this.leech = 0; this.impactAt = -9;
  }
  get H() { return this.g.hero; }
  get eq() { return this.g.hero.equip; }
  now() { return this.g.time ?? performance.now() / 1000; }
  // an internal cooldown on the hero (shared by both hands of a pair): true and armed when ready
  ready(key, cd) { const n = this.now(); if (cd > 0 && n < (this.cd[key] ?? -1e9)) return false; this.cd[key] = n + cd; return true; }
  count(key) { this.stats[key] = (this.stats[key] || 0) + 1; }
  // the loadout's proc budget (catalog.js procMul): a per-hit chance, an "every Nth hit", a per-hit charge scale by it
  pm() { const q = this.eq; return q.cat ? procMul(q.cat, q.stance) : 1; }
  roll(p) { return Math.random() < p * this.pm(); }
  every(n) { return n ? Math.max(1, Math.round(n / this.pm())) : 0; }
  fam() { const f = this.eq.family; return f ? FAMILIES[f]?.passive : null; }
  sets() { return this.eq.passives || []; } // [{setId, stage (1..5), kind}]
  sv(p) { const S = SET_PASSIVES[p.setId], i = Math.max(0, p.stage - 1), o = {}; for (const [k, a] of Object.entries(S.v)) o[k] = a[Math.min(i, a.length - 1)]; return o; }
  vuln(e) { // the foe's open wounds: armour broken, shackled, a tear in reality (each a fraction; half on a boss)
    const n = this.now(), V = e._vuln; if (!V) return 0;
    let s = 0; for (const [k, v] of Object.entries(V)) { if (v.until > n) s += v.amt; else delete V[k]; }
    return isBoss(e) ? s * .5 : s;
  }
  addVuln(e, key, amt, dur) { (e._vuln ||= {})[key] = { amt, until: this.now() + dur }; }

  // ---------------------------------------------------------------- before the crit roll
  critAdd(e) {
    let c = 0;
    for (const p of this.sets()) {
      if (p.kind === 'mark' && e._mark > this.now()) c += this.sv(p).crit;
      if (p.kind === 'balance') { const v = this.sv(p), k = this.every(v.every); if (k && (this.hits + 1) % k === 0) c += 1; }
    }
    return c;
  }

  // ---------------------------------------------------------------- before the blow lands: { mul, add }
  pre(e, info = {}) {
    const n = this.now(), F = this.fam(); let mul = 1, add = 0;
    const same = this.lastFoe === e && n - this.chainT < 3;
    const streak = same ? this.chain + 1 : 1; info.streak = streak;
    const hpK = e.maxHp ? e.hp / e.maxHp : 1;
    if (F) switch (F.kind) {
      case 'pursuit': if (streak % this.every(F.every) === 0) { mul *= 1 + F.dmg; this.count('fam:pursuit'); } break;
      case 'crush': if (info.heavy) mul *= 1 + F.heavy; break;
      case 'trueedge': mul *= 1 + F.dmg; break;
      case 'breaker': if (e.elite || isBoss(e) || e.T?.guard) mul *= 1 + F.tough; if (info.heavy) mul *= 1 + F.heavy; break;
      case 'keen': if (info.crit) mul *= 1 + F.cdmg; break;
      case 'vendetta': if (n - this.hurtAt < F.win && this.ready('fam:vendetta', F.icd)) { mul *= 1 + F.dmg; this.hurtAt = -99; this.count('fam:vendetta'); } break;
      case 'abyss': if (hpK < F.below) mul *= 1 + F.dmg; break;
    }
    for (const p of this.sets()) {
      const v = this.sv(p);
      switch (p.kind) {
        case 'hunt': mul *= 1 + v.per * Math.min(v.max, streak - 1); break;
        case 'balance': mul *= 1 + v.dmg; break;
        case 'rigor': if (info.heavy || info.fin) mul *= 1 + v.heavy; break;
        case 'mark': if (info.crit && e._mark > n) mul *= 1 + v.cdmg; break;
        case 'hunger': if (hpK < .5) mul *= 1 + v.dmg * (hpK < .25 ? 2 : 1); break;
        case 'retribution': if (this.store > 0 && this.ready('set:retribution', SET_PASSIVES.nemesis.icd)) { add += this.store; this.store = 0; this.count('set:retribution'); } break;
      }
    }
    mul *= 1 + this.vuln(e);
    if (CAMP.pre) mul *= CAMP.pre(this, e, info);
    return { mul, add };
  }

  // ---------------------------------------------------------------- after a blow landed
  post(e, amount, info = {}) {
    const g = this.g, H = this.H, n = this.now(), F = this.fam(), boss = isBoss(e), pm = this.pm(), base = amount / pm;
    this.chain = info.streak || 1; this.chainT = n; this.lastFoe = e; this.hits++;
    const at = V3(e.pos.x, e.pos.y + (e.T?.height || 1.8) * .55, e.pos.z);
    if (F) switch (F.kind) {
      case 'crush': if (!boss && !e.T?.noStagger && this.roll(F.chance) && this.ready('fam:crush', F.icd)) { e.state = 'stagger'; e.t = .6; this.count('fam:crush'); this.fx(at, F, 'stagger'); } break;
      case 'smite': if (this.roll(F.chance) && this.ready('fam:smite', F.icd)) { this.procHit(e, base * F.dmg, 'holy'); this.count('fam:smite'); this.fx(at, F, 'ray'); } break;
      case 'poison': if (this.roll(F.chance) && this.ready('fam:poison', F.icd)) { e.addDot?.('poison', base * F.dps, F.dur, F.stacks); this.count('fam:poison'); } break;
      case 'blessing': this.bless = Math.min(F.charges, this.bless + pm); break;
      case 'surge': if (this.roll(F.chance) && this.ready('fam:surge', F.icd)) { e.slowBy?.(F.slow * (boss ? .5 : 1), 2); this.procHit(e, base * F.dmg, 'frost'); this.count('fam:surge'); this.fx(at, F, 'splash'); } break;
      case 'burn': if (this.roll(F.chance) && this.ready('fam:burn', F.icd)) { e.addDot?.('burn', base * F.dps, F.dur); this.count('fam:burn'); } break;
      case 'siphon': this.heal(amount * F.leech, .02); break;
      case 'sunder': { const k = Math.min(F.max, ((e._vuln?.sunder?.until > n ? e._vuln.sunder.amt : 0) / F.per) + 1); this.addVuln(e, 'sunder', k * F.per, F.dur); break; }
      case 'wisdom': if (this.g.campSta) campStaGain(this.g, F.mana * pm); else H.mp = Math.min(H.maxMp, H.mp + F.mana * pm); if (this.roll(F.chance) && this.ready('fam:wisdom', F.icd)) { this.shave(F.shave); this.count('fam:wisdom'); } break;
      case 'static': if (this.roll(F.chance) && this.ready('fam:static', F.icd)) { g.skillFx?.chain?.(e, F.jumps, 5, base * F.dmg); this.count('fam:static'); } break;
      case 'distort': if (this.roll(F.chance) && this.ready('fam:distort', F.icd)) { const a = base * F.dmg * (boss ? .6 : 1); g.skillFx?.after?.(.18, () => { if (alive(e)) { this.procHit(e, a, 'shadow'); this.fx(at, F, 'rift'); } }); this.count('fam:distort'); } break;
    }
    for (const p of this.sets()) {
      const v = this.sv(p), P = SET_PASSIVES[p.setId], S = SET_BY[p.setId];
      switch (p.kind) {
        case 'rigor': if ((info.heavy || info.fin) && this.ready('set:rigor', P.icd)) { this.addVuln(e, 'rigor', v.sunder, 5); this.count('set:rigor'); } break;
        case 'flare': if (this.roll(v.chance) && this.ready('set:flare', P.icd)) { for (const f of this.near(e, 2.5, 4)) this.procHit(f, base * v.dmg, 'holy'); this.count('set:flare'); this.burst(at, S, 2.5); } break;
        case 'venom': if (this.ready('set:venom', P.icd)) e.addDot?.('poison', base * v.dps, 4, v.stacks); break;
        case 'wave': if (this.roll(v.chance) && this.ready('set:wave', P.icd)) { for (const f of this.near(e, 3, 3)) { f.slowBy?.(v.slow * (isBoss(f) ? .5 : 1), 2.5); this.procHit(f, base * v.dmg, 'frost'); } this.count('set:wave'); this.burst(at, S, 3); } break;
        case 'mark': if (!(e._mark > n)) { e._mark = n + 6; this.count('set:mark'); } break;
        case 'solar': {
          if (this.ready('set:solarDot', .5)) e.addDot?.('burn', base * v.burn, 3);
          if (v.every && this.hits % this.every(v.every) === 0 && this.ready('set:solar', P.icd)) { for (const f of this.near(e, 2.5, 5)) this.procHit(f, base * v.burst, 'fire'); this.count('set:solar'); this.burst(at, S, 2.5); }
          break;
        }
        case 'toll': this.heal(amount * v.leech, .03); break;
        case 'shackle': {
          const k = Math.min(v.max, ((e._vuln?.shackle?.until > n ? e._vuln.shackle.amt : 0) / v.per) + 1); this.addVuln(e, 'shackle', k * v.per, 6);
          if (v.stagger && info.heavy && !boss && !e.T?.noStagger && this.ready('set:shackle', P.icd)) { e.state = 'stagger'; e.t = .7; this.count('set:shackle'); }
          break;
        }
        case 'insight': if (this.g.campSta) campStaGain(this.g, v.mana * pm); else H.mp = Math.min(H.maxMp, H.mp + v.mana * pm); if (this.roll(v.chance) && this.ready('set:insight', P.icd)) { this.shave(v.shave); this.count('set:insight'); } break;
        case 'tempest': if (this.roll(v.chance) && this.ready('set:tempest', P.icd)) { g.skillFx?.chain?.(e, v.jumps, 5.5, base * v.dmg); this.count('set:tempest'); } break;
        case 'void': if (this.roll(v.chance) && this.ready('set:void', v.icd)) {
          const a = base * v.dmg, foes = this.near(e, 2.5, v.targets);
          g.skillFx?.after?.(.25, () => { for (const f of foes) if (alive(f)) this.procHit(f, a * (isBoss(f) ? .6 : 1), 'shadow'); this.burst(at, S, 2.5, true); });
          if (v.tear) this.addVuln(e, 'tear', v.tear, 4);
          this.count('set:void'); break;
        }
      }
    }
    CAMP.post?.(this, e, amount, info);
    // the legendary impact (spec 11): cosmetic, on the blow that landed, throttled so a pair's flurry doesn't stack them
    const imp = impactFor(H.weapon);
    if (imp && !info.skill && (info.fin || info.heavy || n - this.impactAt > .45)) { this.impactAt = n; this.count('impact'); playImpact(g, imp, at, info, g.player?.facing ?? 0); }
  }
  onKill(e) {
    const F = this.fam(), n = this.now();
    if (F?.kind === 'siphon') this.heal(this.H.maxHp * F.kill, 1, true);
    for (const p of this.sets()) {
      const v = this.sv(p);
      if (p.kind === 'toll' && this.ready('set:toll', SET_PASSIVES.styx.icd)) { this.heal(this.H.maxHp * v.kill, 1, true); this.count('set:toll'); }
      if (p.kind === 'hunger' && v.pulse && this.ready('set:hunger', SET_PASSIVES.tartarus.icd)) {
        const amt = (e.maxHp || 100) * .1 * v.pulse; for (const f of this.near(e, 2.5, 5)) if (f !== e) this.procHit(f, amt, 'shadow');
        this.burst(V3(e.pos.x, e.pos.y + 1, e.pos.z), SET_BY.tartarus, 2.5, true); this.count('set:hunger');
      }
    }
    if (this.lastFoe === e) this.lastFoe = null;
    CAMP.onKill?.(e);
    void n;
  }
  // ---------------------------------------------------------------- a blow on V
  hurt(amount, from) {
    const n = this.now(), F = this.fam(), p0 = this.g.player;
    if (amount <= 0) return amount;
    this.hurtAt = n;
    for (const p of this.sets()) {
      const v = this.sv(p);
      if (p.kind === 'ward' && n - this.wardAt >= v.cd) { this.wardAt = n; amount *= 1 - v.absorb; this.count('set:ward'); this.shine(SET_BY.olympian.pal.g); }
      if (p.kind === 'balance') amount *= 1 - v.dr;
      if (p.kind === 'poise' && p0?.atk >= 0) amount *= 1 - v.dr;
      if (p.kind === 'retribution') {
        this.store = Math.min(this.H.maxHp * .3, this.store + amount * v.store);
        if (v.thorns && from && from.damage && alive(from)) this.procHit(from, amount * v.thorns, 'shadow');
      }
    }
    if (F?.kind === 'blessing' && this.bless >= F.charges) { amount *= 1 - F.dr; this.bless = 0; this.count('fam:blessing'); this.shine(FAMILIES.olympian.colors[1]); }
    if (CAMP.hurt) amount = CAMP.hurt(this, amount);
    return amount;
  }
  // Cyclopean Stone: may a heavy blow fail to break her swing?
  poise() { for (const p of this.sets()) if (p.kind === 'poise' && Math.random() < this.sv(p).resist) { this.count('set:poise'); return true; } return false; }

  // ---------------------------------------------------------------- helpers
  procHit(e, amount, el) { if (!alive(e) || !(amount > 0)) return; e.damage(Math.max(1, Math.round(amount)), this.g.player?.pos, { skill: true, magic: true, proc: true, el, knock: 0 }); }
  near(e, r, max) { const out = [e]; for (const f of this.g.enemies || []) { if (out.length >= max) break; if (f !== e && alive(f) && !f.noAim && Math.hypot(f.pos.x - e.pos.x, f.pos.z - e.pos.z) < r + hitR(f)) out.push(f); } return out; }
  // heal a share of what she dealt, at most cap x max health a second
  heal(v, cap, once) {
    const H = this.H, n = this.now(); if (!(v > 0)) return;
    if (!once) { if (n - this.leechT >= 1) { this.leechT = n; this.leech = 0; } const room = Math.max(0, H.maxHp * cap - this.leech); v = Math.min(v, room); this.leech += v; }
    if (this.g.player) this.g.player.hp += v; else H.hp = Math.min(H.maxHp, H.hp + v);
  }
  shave(s) { const C = this.H.cds || {}; for (const k in C) C[k] = Math.max(0, C[k] - s); }
  fx(at, F, kind) { const g = this.g; g.fx?.spawn?.(at, 8, { colors: [F ? '#ffffff' : '#ffffff', ...(FAMILIES[this.eq.family]?.colors || [])], speed: kind === 'stagger' ? 3 : 4, life: .4, gravity: 3, size: .11 }); if (kind === 'ray') g.skillFx?.ring?.(at, { r0: .2, r1: 1.4, color: FAMILIES[this.eq.family]?.colors[1] || '#ffffff', life: .35, flat: false }); }
  burst(at, S, r, dark) { const g = this.g; g.skillFx?.ring?.(V3(at.x, at.y - (at.y - (this.g.player?.pos.y ?? at.y)), at.z), { r0: .3, r1: r, color: S?.pal.g || '#ffffff', life: .45 }); g.fx?.spawn?.(at, 12, { colors: [S?.pal.g || '#fff', S?.pal.a || '#fff', dark ? '#14081c' : '#ffffff'], speed: 4, life: .45, gravity: 2, size: .12, spread: r * .3 }); }
  shine(c) { const p = this.g.player; if (p) this.g.skillFx?.ring?.(V3(p.pos.x, p.pos.y + 1, p.pos.z), { r0: .6, r1: 1.2, color: c, life: .35, flat: false }); }
}

// =====================================================================================================================
// LEGENDARY IMPACTS (spec 11). Each legendary weapon identity has its own configured effect (catalog.js IMPACTS: motif by
// family, shape by category, its own colours, a variant and a spin), built here from a few glowing shapes. Visual only.
// =====================================================================================================================
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());
const glow = (color, op = 1) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }); m.userData.own = true; return m; };
const arcG = (a0, a1, r0, r1) => geo(`arc${a0},${a1},${r0},${r1}`, () => new THREE.RingGeometry(r0, r1, 28, 1, a0, a1 - a0));
const discG = () => geo('disc', () => new THREE.CircleGeometry(1, 24));
const boxG = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const triG = () => geo('tri', () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(0, 1); s.lineTo(.5, 0); s.lineTo(-.5, 0); return new THREE.ShapeGeometry(s); });
const octG = () => geo('oct', () => new THREE.OctahedronGeometry(1, 0));
const torG = () => geo('tor', () => new THREE.TorusGeometry(1, .08, 4, 20));

function playImpact(g, I, at, info, facing) {
  const S = g.skillFx; if (!S?.add) return;
  const root = new THREE.Group(); root.position.copy(at); root.rotation.y = facing;
  const [c0, c1, c2] = I.colors, sc = I.scale * (info.fin || info.heavy ? 1.15 : .85), life = .5 + I.variant * .04;
  const parts = [];
  const add = (geo_, color, op, fn) => { const m = new THREE.Mesh(geo_, glow(color, op)); m.frustumCulled = false; root.add(m); parts.push([m, op, fn]); return m; };
  // ---- the shape (the category's swing)
  switch (I.shape) {
    case 'arc': { const m = add(arcG(-.9, .9, .9, 1.15), c0, .9); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.scale.setScalar(sc); break; }
    case 'cleave': { const m = add(arcG(-.5, .5, .5, 1.1), c0, .9); m.rotation.set(0, Math.PI / 2, Math.PI / 2 * I.spin * .3); m.scale.setScalar(sc); break; }
    case 'crescent': { for (let i = 0; i < 2; i++) { const m = add(arcG(-1.2, 1.2, 1.1 + i * .25, 1.32 + i * .25), i ? c1 : c0, .8 - i * .25); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 2; m.scale.setScalar(sc); } break; }
    case 'crater': { const m = add(discG(), c1, .5); m.rotation.x = -Math.PI / 2; m.position.y = -at.y + (g.player?.pos.y ?? 0) + .06; m.scale.setScalar(.4 * sc); parts[parts.length - 1][2] = (o, k) => o.scale.setScalar((.4 + 1.6 * k) * sc); add(torG(), c0, .9, (o, k) => o.scale.setScalar((.3 + 1.8 * k) * sc)).rotation.x = Math.PI / 2; break; }
    case 'pierce': { const m = add(triG(), c0, .95); m.rotation.x = -Math.PI / 2; m.scale.set(.35 * sc, 2.2 * sc, 1); m.position.z = -.6; parts[parts.length - 1][2] = (o, k) => { o.position.z = -.6 + k * 1.6; }; break; }
    case 'cross': { for (const s of [-1, 1]) { const m = add(boxG(), s > 0 ? c0 : c1, .9); m.scale.set(.06, .06, 1.6 * sc); m.rotation.set(0, 0, 0); m.rotation.y = s * .7; m.rotation.x = s * .25; } break; }
    case 'twinCleave': { for (const s of [-1, 1]) { const m = add(arcG(-.45, .45, .55, 1.0), s > 0 ? c0 : c1, .85); m.rotation.set(0, Math.PI / 2, s * .5); m.position.x = s * .25; m.scale.setScalar(sc); } break; }
  }
  // ---- the motif (the family's signature)
  const M = I.motif;
  const ringUp = (color, r, y = 0) => { const m = add(torG(), color, .8, (o, k) => o.scale.setScalar(r * (.4 + k * .9))); m.rotation.x = Math.PI / 2; m.position.y = y; return m; };
  const spikes = (n, color, len, tilt = 0) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + I.variant; const m = add(triG(), color, .85, (o, k) => o.scale.set(.12 * sc, len * sc * (.3 + k * .8), 1)); m.position.set(Math.cos(a) * .2, 0, Math.sin(a) * .2); m.rotation.set(tilt, -a + Math.PI / 2, 0); } };
  switch (M) {
    case 'claw': for (let i = -1; i <= 1; i++) { const m = add(boxG(), i ? c1 : c0, .9); m.scale.set(.04, .9 * sc, .04); m.position.x = i * .22; m.rotation.z = .5 * I.spin; } break;
    case 'quake': ringUp(c1, 1.6 * sc, -at.y + (g.player?.pos.y ?? 0) + .1); for (let i = 0; i < 5; i++) { const m = add(octG(), c2, .8, (o, k) => { o.position.y = k * .8 - k * k * .9; }); m.scale.setScalar(.08); m.position.set((i - 2) * .3, 0, Math.sin(i) * .3); } break;
    case 'phalanx': for (let i = -2; i <= 2; i++) { const m = add(boxG(), c0, .7); m.scale.set(.3, .5, .03); m.position.set(i * .32, 0, .5); } break;
    case 'lambda': for (const s of [-1, 1]) { const m = add(boxG(), c1, .95); m.scale.set(.06, 1.0 * sc, .06); m.rotation.z = s * .4; m.position.x = s * .2; } break;
    case 'sunrise': spikes(9, c0, 1.0, -Math.PI / 2); add(discG(), c2, .8, (o, k) => o.scale.setScalar(.35 * (1 - k * .5))); break;
    case 'venom': for (let i = 0; i < 6; i++) { const m = add(octG(), i % 2 ? c0 : c1, .85, (o, k) => { o.position.y = -k * .9; }); m.scale.set(.06, .1, .06); m.position.set(Math.cos(i) * .35, .3, Math.sin(i) * .35); } break;
    case 'laurel': for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const m = add(triG(), i % 2 ? c0 : c1, .8, (o, k) => o.position.set(Math.cos(a + k * I.spin) * (.5 + k * .4), 0, Math.sin(a + k * I.spin) * (.5 + k * .4))); m.scale.set(.15, .3, 1); m.rotation.set(-Math.PI / 2, 0, -a); } break;
    case 'wave': { const m = add(arcG(0, Math.PI, .7, 1.0), c1, .8, (o, k) => { o.position.z = .3 + k * 1.2; }); m.scale.setScalar(sc); break; }
    case 'moon': { const m = add(arcG(.6, Math.PI * 1.4, .45, .62), c0, .95); m.position.y = .5; m.scale.setScalar(sc); ringUp(c2, 1.1 * sc); break; }
    case 'solar': spikes(12, c1, 1.3, -Math.PI / 2); add(octG(), c0, .9, (o, k) => o.scale.setScalar(.3 * (1 - k))); break;
    case 'souls': for (let i = 0; i < 5; i++) { const m = add(octG(), i % 2 ? c0 : c2, .7, (o, k) => { o.position.y = k * 1.4 + i * .1; o.position.x = Math.sin(k * 6 + i) * .3; }); m.scale.set(.08, .16, .08); } break;
    case 'chains': for (let i = 0; i < 6; i++) { const m = add(torG(), i % 2 ? c0 : c1, .9); m.scale.setScalar(.13); m.position.set((i - 2.5) * .2, Math.sin(i) * .1, 0); m.rotation.y = i % 2 ? Math.PI / 2 : 0; } break;
    case 'owl': ringUp(c0, 1.2 * sc, .2); for (const s of [-1, 1]) { const m = add(discG(), c1, .85); m.scale.setScalar(.14); m.position.set(s * .18, .45, 0); } break;
    case 'lightning': for (let i = 0; i < 3; i++) { const a = (i - 1) * .7 + I.variant * .2; S.bolt?.(V3(at.x, at.y + 2.4, at.z), V3(at.x + Math.sin(facing + a) * 1.4, at.y - .4, at.z + Math.cos(facing + a) * 1.4), { color: c0, width: .05, life: .22 }); } break;
    case 'scales': { const b = add(boxG(), c0, .9); b.scale.set(1.2 * sc, .04, .04); b.position.y = .6; parts[parts.length - 1][2] = (o, k) => { o.rotation.z = Math.sin(k * 9) * .25 * (1 - k); }; for (const s of [-1, 1]) { const m = add(discG(), c1, .8); m.scale.setScalar(.16); m.rotation.x = -Math.PI / 2; m.position.set(s * .55 * sc, .35, 0); } break; }
    case 'abyss': { const m = add(discG(), '#14061c', .9, (o, k) => o.scale.setScalar(.2 + k * 1.1)); m.rotation.x = -Math.PI / 2; m.position.y = -at.y + (g.player?.pos.y ?? 0) + .07; m.material.blending = THREE.NormalBlending; ringUp(c0, 1.3 * sc, m.position.y + .02); spikes(6, c1, .9, -Math.PI / 2); break; }
    case 'void': case 'rift': {
      for (let i = 0; i < (M === 'rift' ? 9 : 6); i++) { const a = i * 2.4; const m = add(octG(), i % 3 ? c0 : c1, .9, (o, k) => { o.position.set(Math.cos(a + k * 2 * I.spin) * (.3 + k), Math.sin(a * 1.3) * .4, Math.sin(a + k * 2 * I.spin) * (.3 + k)); o.rotation.set(k * 4, k * 5, 0); }); m.scale.setScalar(.07 + (i % 3) * .03); }
      if (M === 'rift') { const r = add(boxG(), c1, .95, (o, k) => o.scale.set(.05, 1.8 * sc * (1 - Math.abs(k - .4)), .05)); r.rotation.z = .5 * I.spin; const d = add(discG(), '#05030a', .9); d.material.blending = THREE.NormalBlending; d.scale.setScalar(.25); }
      break;
    }
    case 'spearOfFate': { for (let i = 0; i < 4; i++) { const m = add(triG(), i % 2 ? c0 : c1, .9, (o, k) => { o.position.z = -.4 + k * (1.8 + i * .2); }); m.rotation.x = -Math.PI / 2; m.scale.set(.25 * sc, (1 + i * .2) * sc, 1); m.position.x = (i - 1.5) * .12; } ringUp(c0, 1.0 * sc); break; }
  }
  S.add(root, life, (e, k) => {
    for (const [m, op, fn] of parts) { m.material.opacity = op * (1 - k) * (k < .1 ? k * 10 : 1); if (fn) fn(m, k); }
    root.rotation.y = facing + I.spin * k * .25;
  });
  g.fx?.spawn?.(at, 8 + I.variant * 2, { colors: [c0, c1, c2], speed: 4 + I.variant, life: .45, gravity: 2, size: .12, spread: .4 });
  sfx(I.motif === 'lightning' ? 'proc_chain' : 'proc_execute', { vol: .35 });
}
export { playImpact };
export function initItems(g) { g.items = new ItemRuntime(g); return g.items; }
// what a weapon's family passive and the worn sets say, for the tests and the UI (catalog.js holds the numbers)
export const procBudget = (cat, stance) => procMul(cat, stance);
export { CATS, parseId };
