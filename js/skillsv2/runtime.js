// SKILLS V2, package R: the runtime adapter (Documentation/skills-v2/IMPLEMENTATION_PLAN.md "R"; MIGRATION.md step 2).
// Any record of the v2 catalog (js/skillsv2/catalog.js, 226 skills) casts through the game's own castSkill (skills.js), so every
// rule of the game holds for it as for an old skill, in the campaign and online:
//   mana       resource_cost: manaFor(cost_units, her level, the skill's tier) (catalog/common.js = jobt1data.js 7.2); an
//              ultimate a flat 250. Refreshed as her level, weapon, job or path change (a cheap key, 4 times a second)
//   gate       castSkill's shared cast gate (one basic blow of the weapon in hand: skillGate, Roy 05.11 B)
//   cooldown   cooldown.seconds as the catalog derives it (attacks 0: castSkill's castGap waits out the pose; buffs, heals,
//              shields, summons and ultimates keep theirs). Mobility (Roy 05.11): its cooldown is the move itself (moveTime: the
//              pose's whole phase time, the cast time, the cast's own end in the core, a sustained move's duration, whichever is
//              longest), so it is ready again the moment the move is over; the shared gate closes no longer than that
//   damage     the catalog's budget: beu_per_hit x c.k (= tierK(her level, the skill's tier) x the job's knob: JOB_MUL x the
//              tier's knob of warrior_data / rogue_data / archer_data / magedata) through skillcore.js strike, which adds
//              x0.8 for an attack (skillrules.js dmgMulOf) and x0.8 for an ultimate on a boss, and main.js hitEnemy, which adds
//              the weapon's skill base, her power, crits, STR/INT online. A damage-over-time carries its share in ticks
//   timing     the hit lands on animation_spec.hit_frame_s (the core's clock: the same frame the pose's IMPACT key reaches,
//              poses.js), further hits after it (combo spacing, or over the duration for channels and zones)
//   statuses   on the foes the cast reaches: control through skillcore.js cc (stun, root, slow, freeze, stagger, interrupt,
//              push, pull, launch, weaken; petrify = a stun, silence = an interrupt, vuln = the core's mark), the shared ones
//              through online/synergy.js apply (sunder, mark, expose, shock, taunt, chill, blind, break), the rest noted on the
//              foe (e._sv2st) for the looks. Each is traced on the core's events ('sv2status')
//   buffs      skillbook.js bless (the stats the game sums in Hero.temp: power, guard, speed, attack speed, crit) under
//              'v2:<id>', AND g.skillsV2.store (the Buff Bar's v2 entry, same key, so the bar shows one tile with the real
//              effect and the buff's own look, buffvfx.js). Shields absorb (a pool of max HP), regen and heal-over-time tick;
//              a party buff goes to the party (online/jobs/partybuff.js send)
//   look       a generic look per vfx_spec.shape in the soft particle style (softfx.js, skillkit.js: soft dots, rings, glows;
//              never cubes), in the record's palette and the job tier's particle budget, until a class pack overrides it
//   pose       poses.js: the language's five-phase pose over the game's base pose (castSkill plays s.anim = the base)
//   network    MIGRATION.md 4: the cast goes out as [n, 'k', legacy id (or the v2 id), dx, dz, pose, dur, v2 id]; an old page
//              replays the legacy look and the base pose, a v2 page swaps in the v2 id (its remote look, remotefx.js shapeOf
//              from this record's data) and plays the v2 pose on that player's body
// Behind the switch: install.js loads this file only with ?skillsv2=1. Nothing here edits a game file; it registers SKILLS
// records (only for the ids it is asked to make castable: ensure / learn, or a v2 cast arriving from another page) and wraps
// a few things from outside (g.onSkillCast, g.jobs.skillLock, rt.hooks.onState, skillFx.update, the player's damage).
// Class packs (W, G, A, Z) override a skill's effect, pose and sounds with overrideSkill(id, spec): RUNTIME_API.md.
import * as THREE from '../three.module.min.js';
import { SKILLS, EXTRA_ICONS } from '../weapons.js';
import { addCast, sfx } from '../skills.js';
import { castGap } from '../skillrules.js';
import { runStd, shapeFor, centerOf } from '../skillstd.js';
import { bless } from '../skillbook.js';
import { catProfile, EL } from '../skillcat.js';
import { catalogTile } from '../skillicons.js';
import { softSprite } from '../softfx.js';
import { fxCount, fxLow } from '../pxfx.js';
import { JOB_MUL } from '../online/jobt1data.js';
import { TIER_K as WAR_K } from '../online/jobs/warrior_data.js';
import { ROG_MUL } from '../online/jobs/rogue_data.js';
import { TIER_MUL as ARC_MUL } from '../online/jobs/archer_data.js';
import { TIER_MUL as MAGE_MUL } from '../online/jobs/magedata.js';
import { tierK, manaFor, ULT_MANA } from './catalog/common.js';
import { poseOf, phaseTimes, applyPose, installPoses, PHASES } from './poses.js';
import { mainStat, describe } from './buffs.js';

// ---- the switches Roy may flip (IMPLEMENTATION_PLAN.md "Decisions for Roy" 2)
// Roy 05.11: a mobility skill's cooldown is the length of its own move (replaces the catalog's proposed 6-12 s): moveTime below
export const MOB_CD = 'move';
// the move's whole length in seconds: the pose's five phases (poses.js phaseTimes total), the cast time, the core cast's length
// (entry dur) and, for a sustained move (a sprint), its duration: whichever is longest, so the cooldown never ends mid-move
export function moveTime(rec, e) {
  const an = rec.animation_spec || {}, tot = PHASES.reduce((a, k) => a + Math.max(0, +an[k]?.seconds || 0), 0);
  return Math.max(.3, tot, +rec.cast_time || 0, +e?.dur || 0, +rec.duration || 0);
}
// the catalog's cooldown.seconds are read as written (the catalog already applied Roy 05.11). The old table also reads every kept
// non-ultimate cooldown x.8 (weapons.js CD_MUL, Roy 30.10): set this to .8 to read the v2 ones through that older rule too
export const CD_RULE_MUL = 1;

// ---- class packs: id -> { run(c, ctx), hooks: {...runStd hooks}, look(ctx) -> hooks, pose: lang | { keys | apply }, sfx: { cast, impact, end } }
export const OVERRIDES = new Map();
export function overrideSkill(id, spec) { OVERRIDES.set(id, { ...(OVERRIDES.get(id) || {}), ...spec }); return OVERRIDES.get(id); }

// ---- the statuses: what each one is to the game
const CC = { stun: { k: 'stun', dur: 1 }, freeze: { k: 'freeze', dur: 1.5 }, root: { k: 'root', dur: 1.5 }, slow: { k: 'slow', amt: .3, dur: 2 }, stagger: { k: 'stagger', dur: .45 },
  interrupt: { k: 'interrupt', dur: .4 }, push: { k: 'push', amt: 2 }, pull: { k: 'pull', amt: 2.5 }, launch: { k: 'launch', dur: .6 }, weaken: { k: 'weaken', amt: .08, dur: 4 },
  petrify: { k: 'stun', dur: 1.5 }, silence: { k: 'interrupt', dur: .6 }, vuln: { k: 'mark', dur: 4 } };
const SYN = new Set(['sunder', 'mark', 'expose', 'shock', 'taunt', 'chill', 'blind', 'break']);
export const SELF_STATUS = new Set(['stealth', 'cleanse', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune', 'momentum', 'wrath']);
// a self status with no buff record behind it: the small blessing it stands for
const SELF_BONUS = { haste: { speed: .2, vis: 'haste_streaks' }, guard: { guard: .15, vis: 'plate_bands' }, power: { power: .1, vis: 'fury_flames' }, crit: { crit: .1, vis: 'reticle' },
  regen: { regen: .01, vis: 'rise_motes' }, shield: { shieldPct: .15, vis: 'shell_dome' }, stealth: { vis: 'shadow_wisps' }, evade: { vis: 'shadow_wisps' }, reflect: { vis: 'ward_ring' },
  immune: { vis: 'ward_ring' }, tenacity: { vis: 'plate_bands' }, lifesteal: { vis: 'fury_flames' }, maxhp: { vis: 'halo_crown' }, momentum: { vis: 'haste_streaks' }, wrath: { vis: 'fury_flames' }, mana: { vis: 'orbit_runes' } };
const BLESS_STATS = ['power', 'guard', 'speed', 'atkSpeed', 'crit'];

// ---- the element each class lights its placeholder tile and remote look with (skillcat.js EL)
const CLASS_EL = { warrior: 'earth', rogue: 'shadow', archer: 'light', wizard: 'void' };
const SHAPE_TGT = { melee: 'melee', cone: 'cone', line: 'line', beam: 'line', proj: 'proj', chain: 'chain', tether: 'tether', dash: 'dash', blink: 'dash', leap: 'leap',
  ground: 'point', zone: 'point', trap: 'point', wall: 'point', summon: 'point', circle: 'around', ring: 'around', self: 'self', aura: 'around', orbit: 'around' };
const LASTING = new Set(['channel', 'sustain', 'summon', 'toggle', 'trap']);
const r2 = (x) => Math.round(x * 1000) / 1000;
const L = (he, en, es) => ({ he, en, es: es || en });

// the job's knob for a record (13.4 knob 1): JOB_MUL x the tier's own (the wizard's by path: damage = Hecate, support = Asclepius)
export function knobOf(rec, variant) {
  const t = rec.job_tier, j = JOB_MUL[rec.game_job] || 1;
  if (rec.class === 'warrior') return j * (WAR_K[t] || 1);
  if (rec.class === 'rogue') return j * (t > 1 ? ROG_MUL[t] || 1 : 1);
  if (rec.class === 'archer') return j * (t > 1 ? ARC_MUL[t] || 1 : 1);
  const path = (variant || rec.path) === 'support' ? 'asclepius' : 'hecate';
  return j * (MAGE_MUL[path]?.[t] || 1);
}

// ---- a record -> the combat core's entry (skillstd.js runStd reads it), every number from the catalog
export function toEntry(rec, variant = null) {
  const A = rec.range_and_area, an = rec.animation_spec, sc = rec.damage_or_heal_scaling, ct = rec.cast_time, hf = an.hit_frame_s;
  const sup = variant === 'support', dmg = !sup && !!sc && sc.beu_per_target > 0;
  const shape = A.shape, mob = rec.category === 'Mobility';
  let tgt = SHAPE_TGT[shape] || 'around';
  if (shape === 'circle' && A.range_m > 0) tgt = 'point';
  if (tgt === 'self' && dmg) tgt = 'around';
  if (mob && !['dash', 'leap'].includes(tgt)) tgt = A.range_m > 0 ? 'dash' : 'self';
  if (rec.traits.movement === 'leap' && mob) tgt = 'leap';
  const n = dmg ? Math.max(1, sc.hits | 0) : 0, per = dmg ? Math.min(sc.beu_per_hit, Math.floor(sc.beu_per_target / n * 1e4) / 1e4) : 0, dur = rec.duration || 0; // (the catalog rounds beu_per_hit: n of them never pass the budget)
  const every = n > 1 ? (dur > 0 && LASTING.has(rec.traits.timing) ? Math.max(.15, dur / n) : Math.max(.08, Math.min(.3, (ct * 1.2) / n))) : 0;
  const radius = A.radius_m || (shape === 'orbit' && A.range_m > 0 ? Math.min(A.range_m, 10) : 0) || (tgt === 'around' || tgt === 'point' ? 3 : 0), range = A.range_m || (tgt === 'line' ? 6 : tgt === 'proj' ? 14 : 2.6);
  const cap = A.max_targets || (rec.target_type === 'Single Target' ? 1 : 8);
  const hits = [];
  if (dmg) {
    if (tgt === 'proj') hits.push({ at: hf, beu: per, n, every: Math.min(every, .12) || 0, travel: true, phase: 'hit' });
    else if (tgt === 'dash') hits.push({ at: Math.max(.02, hf - .12), beu: per, n: 1, phase: 'path', once: 'cast' }); // (a dash's runs: once a foe per cast; its BEU x n on one run)
    else if (tgt === 'leap') hits.push({ at: hf, beu: per * n, n: 1, phase: 'land', r: radius || 2.6 });
    else hits.push({ at: hf, beu: per, n, every, phase: n > 1 ? 'tick' : 'hit' });
    if (tgt === 'dash' && n > 1) hits[0].beu = r2(per * n);
    if (tgt === 'chain' && cap > 1) hits.push({ at: hf + .08, beu: per, n: 1, cond: 'others', cap: cap - 1 });
  }
  const dot = dmg && sc.dot ? { kind: ['burn', 'poison', 'bleed', 'venom'].includes(sc.dot.kind) ? sc.dot.kind : 'burn', n: Math.max(1, sc.dot.ticks | 0), every: sc.dot.every || 1, beu: r2(sc.dot.beu / Math.max(1, sc.dot.ticks | 0)), rule: 'refresh', at: hf } : null;
  const e = {
    id: rec.skill_id, sv2: true, tgt, range, radius, arc: A.arc_rad || (tgt === 'cone' ? 1.6 : 1.2), width: A.width_m || 1.2, cap, los: A.line_of_sight !== false,
    move: (tgt === 'dash' || tgt === 'leap') ? Math.max(2, A.range_m || 6) : 0, speed: rec.class === 'archer' ? 40 : 24,
    hits, dot, dur: Math.max(.3, ct), slot: rec.slot, ult: rec.slot === 'ult' ? rec.job_tier : 0, el: CLASS_EL[rec.class] || 'physical',
    tags: [rec.class === 'wizard' ? 'magic' : 'physical'], tele: rec.vfx_spec.telegraph !== 'none' && (tgt === 'point' || tgt === 'around' || tgt === 'leap'),
    budget: dmg ? sc.beu_per_target : 0, hitAt: hf, variant, lvl: rec.unlock_level, iframes: mob && (rec.traits.movement === 'blink' || rec.traits.movement === 'phase') ? .3 : 0,
    back: rec.traits.movement === 'back', k: 1,
  };
  return e;
}

// ---- the SKILLS record castSkill reads
function toSkillRec(rec, e) {
  const [color, bg] = [rec.vfx_spec.palette?.[0] || EL[e.el]?.[0] || '#ffffff', EL[e.el]?.[1] || '#1a1410'];
  const pose = poseOf(rec.animation_spec.pose), first = e.hits[0];
  const s = {
    id: rec.skill_id, sv2: true, color, bg, mana: 0, cd: 0, needs: null, anim: pose.base, dur: Math.max(.3, rec.cast_time), unlock: rec.unlock_level,
    name: { ...rec.name }, desc: L(rec.name.he, rec.vfx_spec.motif || rec.name.en, rec.name.es), cat: e, catalog: true, job: rec.game_job,
    power: +((first?.beu || 0) * e.k).toFixed(3), radius: e.radius, range: e.range, aim: Math.max(8, e.range || 0), move: 0,
    prof: catProfile({ ...e, lvl: rec.unlock_level }), dualPattern: 'none', grade: Math.min(5, rec.job_tier), tier: e.k, el: e.el,
    onMove: false, carry: e.tgt === 'dash' || e.tgt === 'leap', ready: true, source: L('קטלוג הכישורים החדש', 'The new skill catalog', 'El nuevo catálogo de habilidades'),
  };
  if (rec.slot === 'ult') { s.ult = true; s.rank = +(rec.unlock_level / 10).toFixed(1); s.ultTier = rec.job_tier; }
  return s;
}

// ---------------------------------------------------------------------------------------------------------- the generic look
// One look per vfx_spec.shape, in the record's palette, soft dots and rings only (softfx.js / skillkit.js), capped by the job
// tier's particle budget (vfx_spec.particles; reduced on a low graphics tier). Every piece is the cast's own (c.kit: removed
// when the cast ends or is cut).
function budgetOf(rec) { const P = rec.vfx_spec.particles || {}; return fxLow() ? P.reduced || 8 : fxCount(P.max || 24); }
function softBurst(c, pos, colors, n, o = {}) {
  const grp = new THREE.Group(), parts = [];
  for (let i = 0; i < n; i++) {
    const s = softSprite(colors[i % colors.length], .9, o.add !== false), a = Math.random() * Math.PI * 2, up = (o.up ?? .6) * (.4 + Math.random()), sp = (o.speed ?? 3) * (.5 + Math.random() * .7);
    s.scale.setScalar((o.size ?? .22) * (.7 + Math.random() * .6)); grp.add(s);
    parts.push({ s, v: new THREE.Vector3(Math.sin(a) * sp, up * sp, Math.cos(a) * sp) });
  }
  grp.position.set(pos.x, pos.y + (o.y ?? .9), pos.z);
  return c.kit.add(grp, o.life ?? .55, (e, k, dt) => {
    for (const q of parts) { q.v.y -= (o.gravity ?? 4) * dt; q.v.multiplyScalar(1 - Math.min(.9, dt * 2.2)); q.s.position.addScaledVector(q.v, dt); q.s.material.opacity = .9 * (1 - k) * Math.min(1, k * 10 + .2); }
  });
}
function softArc(c, pos, f, r, arc, colors, life = .32, y = .95) { // a crescent of dots swept across her front
  const grp = new THREE.Group(), n = 14, dots = [];
  for (let i = 0; i < n; i++) { const s = softSprite(colors[i % colors.length], .85, true); s.scale.setScalar(.34 - Math.abs(i - n / 2) * .012); grp.add(s); dots.push(s); }
  grp.position.set(pos.x, pos.y + y, pos.z);
  return c.kit.add(grp, life, (e, k) => {
    dots.forEach((s, i) => { const u = i / (n - 1), shown = u <= Math.min(1, k * 2.4), a = f - arc / 2 + arc * u; s.visible = shown; s.position.set(Math.sin(a) * r, Math.sin(u * Math.PI) * .12, Math.cos(a) * r); s.material.opacity = .85 * (1 - k); });
  });
}
function softLine(c, from, to, colors, o = {}) { // a streak of dots from one point to another (a thrust, a beam, a chain, a tether)
  const grp = new THREE.Group(), n = o.n ?? 12, dots = [];
  for (let i = 0; i < n; i++) { const s = softSprite(colors[i % colors.length], .8, true); s.scale.setScalar(o.size ?? .26); grp.add(s); dots.push(s); }
  return c.kit.add(grp, o.life ?? .3, (e, k) => {
    const A = typeof from === 'function' ? from() : from, B = typeof to === 'function' ? to() : to; if (!A || !B) return false;
    dots.forEach((s, i) => { const u = (i + (o.flow ? (e.t * 3) % 1 : 0)) / n % 1; s.position.set(A.x + (B.x - A.x) * u, A.y + (B.y - A.y) * u + Math.sin(u * Math.PI) * (o.sag ?? 0), A.z + (B.z - A.z) * u); s.material.opacity = (o.op ?? .8) * (o.hold ? (k > .8 ? (1 - k) / .2 : 1) : 1 - k); });
  });
}
function softMotes(c, getPos, colors, life, o = {}) { // motes rising round a point for a while (a zone, an aura, a heal)
  const grp = new THREE.Group(), n = o.n ?? 10, dots = [];
  for (let i = 0; i < n; i++) { const s = softSprite(colors[i % colors.length], .7, true); s.scale.setScalar(o.size ?? .2); grp.add(s); dots.push({ s, a: Math.random() * Math.PI * 2, r: (o.r ?? 1) * Math.sqrt(Math.random()), ph: Math.random() }); }
  return c.kit.add(grp, life, (e, k) => {
    const P = getPos(); if (!P) return false; grp.position.set(P.x, P.y, P.z);
    for (const d of dots) { const u = (d.ph + e.t * (o.rate ?? .7)) % 1; d.s.position.set(Math.sin(d.a + e.t * .6) * d.r, .1 + u * (o.h ?? 1.6), Math.cos(d.a + e.t * .6) * d.r); d.s.material.opacity = .7 * Math.sin(u * Math.PI) * (k > .85 ? (1 - k) / .15 : 1); }
  });
}
const handPos = (p) => ({ x: p.pos.x + Math.sin(p.facing) * .55, y: p.pos.y + 1.15, z: p.pos.z + Math.cos(p.facing) * .55 });
const at = (q, y = 0) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });

// the look's hooks for runStd, by shape (rec.vfx_spec.shape)
export function genericLook(rec, ctx) {
  const pal = rec.vfx_spec.palette || ['#ffffff'], C = [pal[0], pal[2] || pal[0], '#ffffff'], n = budgetOf(rec), sh = rec.vfx_spec.shape, dur = Math.max(.6, rec.duration || 0);
  const big = rec.slot === 'ult' ? 1.5 : 1;
  const H = {
    windup(c) { softMotes(c, () => handPos(c.p), C, Math.max(.25, rec.animation_spec.hit_frame_s), { n: Math.min(8, n >> 2), r: .35, h: .5, rate: 1.6, size: .16 }); },
    impact(c, h, ctr, foes) {
      const p = c.p;
      if (sh === 'melee' || sh === 'cone') softArc(c, p.pos, p.facing, Math.max(1.2, c.e.range * .8), sh === 'cone' ? c.e.arc : 1.4, C);
      else if (sh === 'line' || sh === 'beam') { const f = c.origin.f, R = c.e.range; softLine(c, at(handPos(p)), { x: c.origin.x + Math.sin(f) * R, y: p.pos.y + 1.1, z: c.origin.z + Math.cos(f) * R }, C, { n: Math.min(16, n >> 1), life: sh === 'beam' ? Math.max(.4, Math.min(1.2, dur)) : .28, hold: sh === 'beam' }); }
      else if (sh === 'chain' || sh === 'tether') { if (foes[0]) softLine(c, () => handPos(p), () => (foes[0].dead ? null : at(foes[0].pos, 1)), C, { n: 10, life: sh === 'tether' ? Math.min(2, dur) : .35, sag: .25, flow: true, hold: sh === 'tether' }); }
      else if (['circle', 'ring', 'ground', 'zone', 'trap', 'wall', 'summon', 'aura', 'orbit', 'leap'].includes(sh) || h?.r) {
        const r = (h?.r || c.e.radius || 2) * (sh === 'ring' ? 1 : .95);
        c.kit.shock(ctr, { color: C[0], r0: .3, r1: r, life: .4 * big }); if (sh !== 'aura') c.kit.wall(ctr, { color: C[1], r0: .4, r1: r * .9, h: .5 * big, life: .45, layers: 2 });
      }
      for (const f of foes.slice(0, 6)) { c.kit.flash(at(f.pos, (f.T?.height || 1.8) * .55), { color: C[0], r: .9 * big }); softBurst(c, at(f.pos), C, Math.max(3, Math.min(8, n >> 3)), { speed: 2.4, size: .18, life: .4 }); }
      if (!foes.length && !['self', 'aura'].includes(sh)) softBurst(c, at(ctr), C, Math.max(4, n >> 3), { speed: 2, size: .2, life: .45 });
    },
    launch(c, from, dir) { // a projectile: a soft glowing core with a trail of dots
      const ent = c.kit.core(from, { color: C[0], r: rec.class === 'archer' ? .1 : .16, life: 3 }); const o = ent.obj;
      c.kit.trail(() => (ent.dead ? null : o.position), { color: C[1], size: .14, life: .28, dur: 3 });
      return ent;
    },
    contact(c, pos) { softBurst(c, at(pos, -.9), C, Math.max(4, n >> 3), { speed: 2.6, size: .18, life: .4 }); },
    telegraph(c, pt, life) { c.kit.telegraph(pt, { r: c.e.radius || 3, life, color: C[0] }); },
    dashStart(c) { if (c.e.back) c.p.facing += Math.PI; softBurst(c, c.p.pos, C, Math.max(4, n >> 3), { speed: 1.6, size: .2, life: .4, up: .3 }); c.kit.trail(() => at(c.p.pos, .9), { color: C[0], size: .2, life: .35, dur: .6 }); },
    dashEnd(c, pos) { if (c.e.back) c.p.facing -= Math.PI; softBurst(c, pos, C, Math.max(4, n >> 3), { speed: 2, size: .2, life: .4, up: .4 }); },
    land(c, pos) { c.kit.shock(pos, { color: C[0], r0: .3, r1: (c.e.radius || 2.4) * 1.1, life: .45 }); softBurst(c, pos, ['#c8b090', C[0], C[1]], Math.max(6, n >> 2), { speed: 3.2, size: .22, up: .9, gravity: 9, life: .6, add: false }); },
    buff(c) { softMotes(c, () => c.p.pos, C, 1, { n: Math.min(14, n >> 1), r: .8, h: 2 }); },
    zone(c, ctr, life) { softMotes(c, () => ctr, C, life, { n: Math.min(18, n >> 1), r: c.e.radius || 2.5, h: 1.2, rate: .5 }); },
  };
  return H;
}

// ---------------------------------------------------------------------------------------------------------- the runtime
export function installRuntime(g, api = g.skillsV2) {
  if (!api) return null;
  if (api.runtime) return api.runtime;
  installPoses();
  const cat = () => api.catalog;
  const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const made = new Map(); // id -> { rec, e, s }
  const stats = { casts: 0, statuses: 0, buffs: 0, sent: 0, recv: 0, posed: 0 };
  const rec = (id) => cat()?.skill(id) || null;
  const isV2 = (id) => typeof id === 'string' && made.has(id);

  // the wizard's ultimate variant by her major path (TREE.md "Paths"): Asclepius' path plays the support variant
  const variantOf = (r) => (r.variants ? (/ascl|support|heal/.test(String(g.jobs?.path ?? g.jobs?.pathOf?.('mage') ?? g.hero?.mpath ?? '')) ? 'support' : 'damage') : null);

  // ---- the numbers that follow her level: mana, the damage factor (refresh)
  function numbers(m) {
    const H = g.hero, lvl = H?.level || 1, r = m.rec, v = variantOf(r), e = m.e, s = m.s;
    if (v !== e.variant) { const e2 = toEntry(r, v); Object.assign(e, e2); }
    e.k = tierK(lvl, r.job_tier) * knobOf(r, v === 'support' ? 'support' : r.path);
    s.tier = e.k; s.power = +((e.hits[0]?.beu || 0) * e.k).toFixed(3);
    s.mana = r.slot === 'ult' ? ULT_MANA : manaFor(r.resource_cost.cost_units || 0, lvl, r.job_tier);
    m.cd = r.slot === 'mob' ? moveTime(r, e) : (r.cooldown.seconds || 0) * (r.slot === 'ult' ? 1 : CD_RULE_MUL);
  }
  let key = '';
  function refresh(force) {
    const H = g.hero; if (!H) return;
    const k = `${H.level}|${H.weapon}|${g.jobs?.active}|${g.jobs?.tier}|${g.jobs?.path}`; if (k === key && !force) return; key = k;
    for (const m of made.values()) numbers(m);
  }

  // ---- make a record castable: its SKILLS record, its cast, its icon
  function ensure(id) {
    if (made.has(id)) return made.get(id).s;
    const r = rec(id); if (!r) return null;
    if (SKILLS[id] && !SKILLS[id].sv2) return null; // (never over an old id: v2 ids never collide, MIGRATION.md 2)
    const e = toEntry(r, variantOf(r)), s = toSkillRec(r, e), m = { rec: r, e, s };
    made.set(id, m); SKILLS[id] = s; // (weapons.js's table wraps it in its rules: ruleDmg, and ruleCd for the cooldown, which the next line takes back)
    Object.defineProperty(s, 'cd', { get() { return m.cd; }, set(v) { m.cd = +v || 0; }, enumerable: true, configurable: true }); // (the catalog's cooldown, or a mobility move's own length: moveTime)
    numbers(m);
    addCast(id, (gg, p, sk, tgt) => {
      const c = gg.skillCore.start(id, { tgt, pose: true }); run(c, m); p.castSerial = c.serial;
      // mobility (Roy 05.11): ready again the moment the move is over (its cooldown = moveTime), so the shared gate (one basic blow)
      // closes no longer than the move either
      if (r.slot === 'mob' && gg.hero) { const H = gg.hero, cd = H.cds[id] || 0; if (H.gcd > cd) { H.gcd = cd; H.gcdMax = cd; } }
      return null;
    });
    EXTRA_ICONS[id] = () => catalogTile({ ...e, el: e.el, slot: r.slot, ult: r.job_tier, tgt: e.tgt === 'around' ? 'self' : e.tgt }, null, true);
    return s;
  }
  function learn(id) { const s = ensure(id), H = g.hero; if (!s || !H) return false; if (!H.skills.includes(id)) { if (H.learn) H.learn(id); else H.skills.push(id); } return H.skills.includes(id); } // (Hero.learn: an ultimate also takes her ultimate slot)

  // ---- one cast: the core entry runs on runStd with the generic look (or the class pack's), statuses, buffs, sounds
  function run(c, m) {
    const r = m.rec, e = m.e, O = OVERRIDES.get(r.skill_id) || {}, pal = r.vfx_spec.palette || [];
    c.color = pal[0] || c.color; c.rec = r; c.sv2 = true; c.k = e.k; stats.casts++;
    const ctx = { g, rec: r, entry: e, cast: c, runtime: R, applyStatuses: (foes) => applyStatuses(c, r, foes), applyBuff: () => applyBuff(c, r), sound: (k) => sound(r, O, k) };
    sound(r, O, 'cast');
    if (O.run) { try { return O.run(c, ctx); } catch (err) { console.warn('skillsv2 pack', r.skill_id, err); } }
    const base = genericLook(r, ctx), Hk = { ...base, ...(O.hooks || {}), ...(O.look ? O.look(ctx) || {} : {}) }; // (the generic look, then the pack's hooks, then its look)
    const struck = c.set('sv2:st');
    const H = {
      ...Hk,
      impact(cc, h, ctr, foes, i) {
        const fresh = foes.filter((f) => !struck.has(f)); for (const f of fresh) struck.add(f);
        if (fresh.length) applyStatuses(cc, r, fresh);
        if (i === 0 || !h) sound(r, O, 'impact');
        Hk.impact?.(cc, h, ctr, foes, i);
      },
      telegraph: Hk.telegraph,
    };
    if (!e.hits.length && !e.dot) delete H.impact; // (nothing struck: the statuses and the look land on the hit frame below)
    runStd(c, H);
    const hf = e.hitAt;
    // no blow to carry it: the look, the statuses (on the foes in its shape) and the sound land on the hit frame
    if (!e.hits.length && !e.dot) {
      c.at(hf, 'impact', () => {
        const foeSt = (r.status_effects || []).some((x) => !SELF_STATUS.has(x.status));
        const ctr = centerOf(c, {}), p = c.p, along = e.tgt === 'proj' || e.tgt === 'line'; // (a shot with no damage: the first foes along its line)
        const sh = along ? { kind: 'line', x: p.pos.x, z: p.pos.z, f: p.facing, len: e.range || 14, w: e.width || 1.2, cap: e.cap || 1 } : shapeFor(c, { r: e.radius || 3 });
        const foes = foeSt ? c.core.targets(sh) : [];
        if (foes.length) applyStatuses(c, r, foes);
        sound(r, O, 'impact');
        Hk.impact?.(c, { r: ['around', 'point'].includes(e.tgt) ? e.radius : 0 }, ctr, foes, 0);
      });
    }
    // what she gains (buffs, heals, shields, self statuses) lands at the impact too
    if (r.buff || (r.status_effects || []).some((x) => SELF_STATUS.has(x.status)) || ['Heal', 'Shield'].includes(r.category) || e.variant === 'support') c.at(hf + .01, 'launch', () => { applyBuff(c, r); Hk.buff?.(c); });
    // a lasting zone, aura or summon shows for its duration
    if (r.duration > 0 && ['ground', 'zone', 'trap', 'summon', 'aura', 'orbit', 'wall'].includes(r.vfx_spec.shape)) c.at(hf, 'impact', () => Hk.zone?.(c, centerOf(c, {}), Math.min(12, r.duration)));
    c.at(Math.max(hf + .05, c.end - .02), null, () => sound(r, O, 'end'));
    return c;
  }

  // ---- sounds: the pack's own, else the closest game sound by shape (audio.js names; a missing one is skipped)
  const SND = { melee: ['swing3', 'swing'], cone: ['whirl_start', 'swing'], line: ['dash_zip', 'swing'], beam: ['thunder_call', 'magic'], proj: ['proj_cast', 'magic'], chain: ['magic', 'thunder_bolt'], tether: ['magic'],
    dash: ['dash_start', 'dash_zip'], blink: ['magic', 'dash_zip'], leap: ['oath_launch', 'dash_start'], ground: ['quake_lift', 'magic'], zone: ['fog_gather', 'magic'], trap: ['magic'], wall: ['quake_lift'], summon: ['rise_summon', 'magic'],
    circle: ['whirl_start', 'quake_slam'], ring: ['whirl_start'], self: ['heal_call', 'magic'], aura: ['heal_call'], orbit: ['heal_call'] };
  const HIT = { melee: ['hit', 'clang'], cone: ['hit'], line: ['hit'], proj: ['hit'], leap: ['quake_slam', 'oath_smash'], circle: ['quake_slam'], ground: ['quake_slam'], zone: ['fog_burst'], beam: ['thunder_roll'], self: ['heal_bloom'], aura: ['heal_bloom'] };
  function sound(r, O, k) {
    const own = O.sfx?.[k]; if (typeof own === 'function') { try { own(r); } catch { /* the pack's own */ } return; }
    if (own) { sfx(...[].concat(own)); return; }
    const sh = r.vfx_spec.shape;
    if (k === 'cast') sfx(...(SND[sh] || ['magic']));
    else if (k === 'impact') sfx(...(HIT[sh] || []));
  }

  // ---- statuses on foes
  function applyStatuses(c, r, foes) {
    const t0 = now();
    for (const st of r.status_effects || []) {
      const k = st.status; if (SELF_STATUS.has(k)) continue;
      const dur = st.duration_s || CC[k]?.dur || 3;
      for (const f of foes) {
        if (!f || f.dead) continue;
        if (CC[k]) c.core.cc(c, f, { ...CC[k], dur: st.duration_s || CC[k].dur, elite: .5, boss: 0 }, k === 'pull' ? c.p.pos : centerOf(c, {}));
        else if (SYN.has(k) && g.synergy?.apply) { try { g.synergy.apply(f, k, { dur, amt: k === 'break' ? 12 : undefined }); } catch { /* a status the foe cannot take */ } }
        (f._sv2st ||= {})[k] = t0 + dur; stats.statuses++;
        c.core.emit('sv2status', { cast: c, e: f, k, dur });
      }
    }
  }

  // ---- what she gains: buffs (bless + the bar's store), self statuses, heals, shields, party blessings
  let shield = { pool: 0, until: 0 }, regen = [];
  function applyBuff(c, r) {
    const H = g.hero, p = g.player; if (!H || !p) return;
    const t0 = now(), sc = r.damage_or_heal_scaling || {}, sup = c.e.variant === 'support';
    const dur = r.duration || r.buff?.duration_s || (sup ? 6 : 6);
    const stats0 = { ...(r.buff?.stats || {}) };
    if (sup) Object.assign(stats0, { guard: .15, regen: .05 }); // (the wizard's support ultimate: heals 5%/s and +15% guard, catalog variant text)
    let vis = r.buff?.vis || (sup ? 'halo_crown' : null);
    for (const st of r.status_effects || []) {
      if (!SELF_STATUS.has(st.status)) continue;
      const b = SELF_BONUS[st.status]; if (!r.buff && b) { for (const [k, v] of Object.entries(b)) if (k !== 'vis' && stats0[k] == null) stats0[k] = v; vis ||= b.vis; }
      if (st.status === 'cleanse') { p.snareT = 0; p.snare = 0; p.stunT = 0; }
      if (st.status === 'immune') p.inv = Math.max(p.inv || 0, Math.min(2, st.duration_s || 1));
    }
    const bonus = {}, base = H.stats.power - (H.temp?.power || 0);
    for (const k of BLESS_STATS) if (stats0[k]) bonus[k] = k === 'power' ? stats0[k] * base : stats0[k];
    if (Object.keys(bonus).length) {
      bless(g, 'v2:' + r.skill_id, bonus, dur, c.color, null);
      const b = g.skillFx.buffs.find((x) => x.id === 'v2:' + r.skill_id); if (b) { b.skill = r.skill_id; b.dur = dur; b.v2 = true; }
    }
    if (stats0.shieldPct) { shield = { pool: (H.maxHp || 100) * stats0.shieldPct, until: t0 + dur, id: r.skill_id }; wrapDamage(); }
    if (stats0.regen) regen.push({ per: stats0.regen, until: t0 + dur, id: r.skill_id });
    // a heal (instant, or over its ticks) and a shield skill's absorb
    let hot = 0;
    if (r.category === 'Heal') {
      const mx = H.maxHp || 100;
      if (sc.pct && (sc.hot || sc.ticks || sc.perSecond || sc.every)) { // over time: ticks over its time, or pct every n seconds
        hot = sc.perSecond ? sc.pct : sc.every ? sc.pct / sc.every : sc.pct / Math.max(1, dur);
        regen.push({ per: hot, until: t0 + dur, id: r.skill_id }); vis ||= 'rise_motes';
      } else { // at once: pct of her max health, or a rewind's capped share of what she has lost
        const amt = sc.pct ? mx * sc.pct : sc.cap ? Math.min(mx * sc.cap, mx - H.hp) : 0;
        if (amt > 0) { H.hp = Math.min(mx, H.hp + amt); g.floatAt?.(p.pos, '+' + Math.round(amt), 'heal', 2.4); }
      }
    }
    if (r.category === 'Shield' && sc.pct) { shield = { pool: (H.maxHp || 100) * sc.pct, until: t0 + dur, id: r.skill_id }; wrapDamage(); vis ||= 'shell_dome'; }
    const statKeys = Object.keys(stats0), desc = describe({ ...bonus, ...(stats0.shieldPct || (r.category === 'Shield' && sc.pct) ? { shield: stats0.shieldPct || sc.pct } : {}), ...(stats0.regen || hot ? { regen: stats0.regen || hot } : {}) }, (o) => o.en);
    if (vis || statKeys.length || r.buff) {
      const max = /stack/i.test(r.stacking_rules) && /(\d+)/.test(r.stacking_rules) && r.buff ? Math.min(9, +r.stacking_rules.match(/(\d+)/)[1]) : 1;
      api.store.add(r.skill_id, { name: r.name, desc: { he: desc, en: desc, es: desc }, dur, vis: vis || 'orbit_orbs', stat: mainStat(bonus), max, skill: r.skill_id, party: false });
      stats.buffs++;
    }
    // a party buff goes to the party (online; partybuff.js keeps the +40% cap and asks the members' pages)
    if (r.buff?.party && g.partyBuff?.send) { try { g.partyBuff.send('v2_' + r.skill_id, { power: stats0.power || 0, guard: stats0.guard || 0, heal: r.category === 'Heal' ? sc.pct || 0 : 0, dur, r: Math.max(8, r.range_and_area.radius_m || 12), color: c.color, label: r.name }); } catch { /* not in a party */ } }
    g.syncHud?.(true);
    try { api.refresh?.(g.skillCore?.activeBuffs?.() || []); } catch { /* the bar's own */ }
  }
  // the shield: an absorbing pool in front of her damage (wrapped once on her Player, from outside)
  let wrapped = null;
  function wrapDamage() {
    const P = g.player; if (!P || wrapped === P) return; wrapped = P;
    const d0 = P.damage;
    P.damage = function (amount, from, o) {
      if (shield.pool > 0 && now() < shield.until && amount > 0 && !(this.inv > 0) && !this.dead && !g.godmode) {
        const take = Math.min(shield.pool, amount); shield.pool -= take; amount -= take;
        if (shield.pool <= 0) api.store.remove(shield.id);
        if (amount <= .01) { g.floatAt?.(this.pos, '0', 'miss', 2.2); return 'blocked'; }
      }
      return d0.call(this, amount, from, o);
    };
  }

  // ---- the tray (skillcore.js activeBuffs reads a blessing's group from a 'grp:' id): a v2 blessing ('v2:' id) is the Buff
  // Bar's own tile already, so it is left out of the tray list instead of coming back as a second tile under a cut group
  function wrapTray() {
    const core = g.skillCore; if (!core?.activeBuffs || core.activeBuffs._sv2) return;
    const a0 = core.activeBuffs;
    core.activeBuffs = Object.assign(function () {
      const own = new Set((g.skillFx?.buffs || []).filter((b) => b.v2).map((b) => b.id.slice(4)));
      return a0.call(this).filter((b) => !own.has(b.group));
    }, { _sv2: true });
  }

  // ---- the online lock (jobs.js skillLock, spec 7.3) for a v2 id: its own job and tier, as the old ones
  function wrapLock() {
    const J = g.jobs; if (!J?.skillLock || J.skillLock._sv2) return;
    const lock0 = J.skillLock, text0 = J.lockText;
    J.skillLock = Object.assign((id) => {
      const m = made.get(id); if (!m) return lock0(id);
      if (g.staffWardrobe?.()) return null;
      const j = J.active; if (!j) return null;
      if (m.rec.game_job !== j) return 'job';
      if (m.rec.job_tier > (J.tier || 1)) return 'tier';
      return null;
    }, { _sv2: true });
    if (text0) J.lockText = (id) => { const m = made.get(id); return m ? String(text0(id) || '').replace(/undefined|\{n\}/g, m.rec.job_tier) : text0(id); };
  }

  // ---- the network (MIGRATION.md 4)
  // sender: castSkill calls g.onSkillCast(id, tgt) (realtime.js queueSkill). For a v2 cast the act goes out with the legacy
  // id first (old pages replay the old look and the base pose) and the v2 id as its eighth field (v2 pages). Realtime's own
  // pose watcher would send the pose a second time ('s', as for any cast queueSkill did not send): it reads p.skillAnim, so
  // that is hidden for the one realtime tick that follows the cast and put back right after it (an updater: after
  // realtime's frame, before her Player.update reads it)
  let inner = g.onSkillCast || null, hidden = null;
  const wire = (r) => { const l = r.legacy_ids?.[0]; return l && SKILLS[l] && !SKILLS[l].sv2 ? l : r.skill_id; };
  function sendV2(id, tgt) {
    const rt = globalThis.__rt, p = g.player, m = made.get(id);
    if (!rt?.act || !p?.pos || !m) return inner?.(id, tgt);
    const rnd = (v, k = 100) => Math.round(v * k) / k;
    const dx = tgt?.pos ? rnd(Math.max(-99, Math.min(99, tgt.pos.x - p.pos.x)), 10) : 0, dz = tgt?.pos ? rnd(Math.max(-99, Math.min(99, tgt.pos.z - p.pos.z)), 10) : 0;
    const posed = p.skillT >= 0 && p.skillId === id && p.skillAnim;
    rt.act('k', wire(m.rec).slice(0, 32), dx, dz, posed ? String(p.skillAnim).slice(0, 24) : 0, rnd(p.skillDur || .5), id.slice(0, 32));
    if (posed) { hidden = p.skillAnim; p.skillAnim = null; }
    stats.sent++;
  }
  const outWrap = (id, tgt) => (isV2(id) ? sendV2(id, tgt) : inner?.(id, tgt));
  try {
    Object.defineProperty(g, 'onSkillCast', { configurable: true, enumerable: true,
      // (realtime.js compares g.onSkillCast with its queueSkill to let go of it: it gets its own function back unless a v2 cast is starting now)
      get() { const p = g.player; return inner && p && isV2(p.skillId) && p.skillT >= 0 && p.skillT < .05 ? outWrap : inner; },
      set(fn) { inner = typeof fn === 'function' ? fn : null; } });
  } catch { /* not configurable: the casts go out as castSkill sends them */ }
  // receiver: a v2 page swaps the act's id for the v2 id it carries (the remote look reads that record) and tags the body for its pose
  function wrapRecv() {
    const rt = globalThis.__rt; if (!rt?.hooks?.onState || rt.hooks.onState._sv2) return;
    const on0 = rt.hooks.onState;
    rt.hooks.onState = Object.assign((cid, s) => {
      const e = s?.act; // (realtime.js applyState: the act, actOf(d.e))
      if (Array.isArray(e) && e[1] === 'k' && typeof e[7] === 'string' && rec(e[7])) {
        if (ensure(e[7])) { e[2] = e[7]; stats.recv++; pend.set(cid, { id: e[7], n: e[0] }); }
      }
      return on0(cid, s);
    }, { _sv2: true });
  }
  const pend = new Map(); // cid -> the v2 cast whose act is on its way to that body

  // ---- poses: laid over every posed body after the game's own animation this frame (skillFx.update runs after the hero's
  // and the avatars' updates), on the hero and on every online body that cast a v2 skill
  function poseFor(id) {
    const m = made.get(id); if (!m) return null;
    const O = OVERRIDES.get(id), lang = O?.pose && typeof O.pose === 'string' ? O.pose : m.rec.animation_spec.pose;
    const P = O?.pose && typeof O.pose === 'object' ? (m.customPose ||= { ...poseOf(lang), ...O.pose, keys: O.pose.keys || poseOf(lang).keys }) : poseOf(lang);
    return { pose: P, times: m.times ||= phaseTimes(m.rec.animation_spec) };
  }
  function overlay(rig, st, id, t, style) {
    const P = poseFor(id); if (!P || !rig || rig._sv2fn === rig._fn) return null; // (a rig the game did not pose again this frame keeps what it has)
    const s = applyPose(rig, st, P.pose, P.times, t, { THREE, style }); rig._sv2fn = rig._fn; if (s) stats.posed++;
    return s;
  }
  function post() {
    const p = g.player;
    if (p?.rig && p.skillT >= 0 && isV2(p.skillId)) overlay(p.rig, p.anim, p.skillId, Math.min(1, p.skillT), g.hero?.W?.style);
    const av = globalThis.__rt?.layer?.avatars; if (!av) return;
    for (const [cid, v] of pend) {
      const a = av.get(cid); if (!a) { pend.delete(cid); continue; }
      if (a.actN === v.n && a.act?.k === 's') { v.t0 = a.act.t0; v.live = true; }
      if (v.live && (a.act?.t0 !== v.t0 || !a.anim?.skill)) { pend.delete(cid); continue; }
      if (v.live && a.rig && !a.rig.stub && a.anim?.skill) overlay(a.rig, a.anim, v.id, a.anim.skill.t, a.anim.style);
    }
  }
  function wrapFx() {
    const fx = g.skillFx; if (!fx || fx._sv2post) return;
    const u0 = fx.update; fx._sv2post = true;
    fx.update = function (dt, cam) { const out = u0.call(this, dt, cam); try { post(); } catch (err) { console.warn('skillsv2 pose', err); } return out; };
  }

  // ---- every frame (cheap): restore the hidden pose name, the wraps that wait for their modules, regen, the numbers
  let acc = 0;
  g.updaters?.push({ fn: (dt) => {
    if (hidden && g.player) { if (!g.player.skillAnim && isV2(g.player.skillId)) g.player.skillAnim = hidden; hidden = null; }
    wrapFx();
    if (regen.length && g.hero && g.player && !g.player.dead) {
      const H = g.hero, mx = H.maxHp || 100, t0 = now();
      regen = regen.filter((x) => x.until > t0);
      for (const x of regen) H.hp = Math.min(mx, H.hp + mx * x.per * dt);
    }
    if ((acc -= dt) <= 0) { acc = .25; wrapLock(); wrapTray(); wrapRecv(); refresh(false); }
  } });
  wrapFx(); wrapTray();

  const R = api.runtime = {
    MOB_CD, moveTime: (id) => { const m = made.get(id); return m ? moveTime(m.rec, m.e) : null; }, CD_RULE_MUL, OVERRIDES, overrideSkill, ensure, learn, refresh: () => refresh(true), isV2, made, stats,
    entryOf: (id) => made.get(id)?.e || null, recordOf: (id) => made.get(id)?.rec || rec(id), poseFor, toEntry, knobOf,
    shield: () => ({ ...shield }), regen: () => regen.slice(), castGap,
    // tests and class packs: cast a learnt v2 skill as the bar would (castSkillId: the job lock, the mount and town rules)
    cast: (id) => (g.castSkillId ? g.castSkillId(id) : false),
  };
  return R;
}
