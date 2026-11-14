// SKILLS V2, package G (the rogue): each of her 49 records' own cast. The runtime (runtime.js, package R) gives every record
// its numbers, statuses, buffs and sounds; this file gives each one its look (vfx_spec), its sound cues (sfx.js), its pose
// (poses.js) and, where the record asks for more than runStd plays, its own run (RUNTIME_API.md 4: overrideSkill):
//   hooks   runStd plays the record from its entry (melee, chain, dash, projectile, zone ...): the look is ours, every
//           blow, status and budget the runtime's. A skill's look(ctx) returns hooks over the rogue's BASE (none of the
//           generic look is left)
//   run     her signature moves runStd cannot play: Backstab (from behind), Shadow Step, Nightfall Ambush, Triple Shadowstep,
//           Erebus Strike (the shade's echo), Nightshade Snare (a trap), the four ultimates, the recast and swap mobility.
//           A run strikes through c.core.strike on the hit frame (hit_frame_s), applies its statuses and buff through the
//           runtime (ctx.applyStatuses / ctx.applyBuff) and plays the record's cues through ctx.sound
// Conditional damage (Backstab, Rupture, Ambush, Verdict, Sever, Coup): the record's budget is its best case (the catalog's
// bm); a blow that does not meet the condition is scaled by 1 / bm in mech.js's strike wrapper (c.rog.mul).
import { alive, blockedAt } from '../../../skillcore.js';
import { bless } from '../../../skillbook.js';
import { SKILLS } from '../../../weapons.js';
import { interruptSkill } from '../../../skills.js';
import * as F from './fx.js';
import { cueName } from './sfx.js';
import { poseKey } from './poses.js';
import { hitR } from '../../../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const { COL, TAU } = F;
const sin = Math.sin, cos = Math.cos;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createRogueSkills(g, api, S) {
  const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  // ---------------------------------------------------------------- her body, her hands, the foe
  const hand = (p, side = 1, d = .45, y = 1.1) => ({ x: p.pos.x + sin(p.facing) * d + cos(p.facing) * .2 * side, y: p.pos.y + y, z: p.pos.z + cos(p.facing) * d - sin(p.facing) * .2 * side });
  const ahead = (p, d, y = 0) => ({ x: p.pos.x + sin(p.facing) * d, y: p.pos.y + y, z: p.pos.z + cos(p.facing) * d });
  const chest = (f, k = .6) => F.chestOf(f, k);
  const face = (p, f) => { if (f) p.facing = yawTo(p.pos, f.pos); };
  const behindOf = (f, d) => { const a = f.facing ?? 0; return { x: f.pos.x - sin(a) * d, z: f.pos.z - cos(a) * d }; };
  const isBehind = (f, p) => angDiff(f.facing ?? 0, yawTo(f.pos, p.pos)) > 2.094; // (more than 120 degrees off its facing)
  // she moves through the world's collision (walls stop her); tp places her outright where the ground is free (a blink)
  const go = (p, x, z) => p.moveBy(x - p.pos.x, z - p.pos.z);
  const tp = (p, x, z) => {
    if (blockedAt(g, x, z)) return go(p, x, z);
    p.pos.x = x; p.pos.z = z; const gy = g.world?.ground?.(x, z); if (Number.isFinite(gy)) p.pos.y = gy; return true;
  };
  // the foe a single-target skill locks onto: the one she faced, else the nearest ahead
  const pickFoe = (c, R) => {
    const t = c.tgt, o = c.origin;
    if (alive(t) && flat(o, t.pos) <= R + hitR(t) + .2) return t;
    return c.core.targets({ kind: 'cone', x: o.x, z: o.z, f: o.f, r: R, arc: 1.6, cap: 1 })[0] || null;
  };
  const meleeFoe = (c) => pickFoe(c, (c.e.range || 2.6) + .3);
  const per = (c) => c.e.hits?.[0]?.beu || 0, total = (c) => (c.e.hits?.[0]?.beu || 0) * Math.max(1, c.e.hits?.[0]?.n | 0);
  const kit0 = (c) => ({ kit: { raw: c.kit.raw, add: (...a) => c.kit.raw.add(...a), afterimage: (...a) => c.kit.raw.afterimage(...a) }, _rogB: F.budget(c), rec: c.rec });

  // ---------------------------------------------------------------- remote replays (net.js): look only
  // Another player's cast replayed on this page (c.remote) draws the same look, but never touches her state: no Venom, no
  // shade, veil, seal, decoy, trap or Legion of hers, no recast window, no blessing. $(c) is her state for her own casts
  // and this stand-in for theirs (a shade there is only its ghost)
  const sink = { strikes: 0, ambush: 0, venomAdded: 0, venomSpent: 0, shadesMade: 0, shadesSpent: 0, echoes: 0, decoyTurns: 0, sealBursts: 0, traps: 0, sounds: [] };
  const RS = {
    stats: sink, legion: {}, coat: null, nyx: null, theft: null,
    get traps() { return []; },
    venom: () => 0, addVenom: () => 0, takeVenom: () => 0, veiled: () => false, veil() {}, reveal() {}, sound() {},
    liveShades: () => [], takeShades: () => [], seal: () => null, decoy: () => ({}), endDecoy() {}, startLegion() {},
    addShade(c, pos, facing) { const ent = c.p?.rig ? F.ghost(c, c.p.rig, { linger: true, col: COL.erebus, op: .42, life: 6, hold: true, fadeAt: .9, flicker: 3, at: pos, yaw: facing }) : null; return { pos: { ...pos }, facing, until: now() + 6, ent }; },
  };
  const $ = (c) => (c?.remote ? RS : S);

  // ---------------------------------------------------------------- pieces every skill draws with
  // a stab: a short bright line from her hand into the foe and a glint where it went in
  function stab(c, f, o = {}) {
    const p = c.p, to = f ? chest(f, o.k ?? .6)() : F.at(ahead(p, 1.6), 1.1); if (!to) return;
    const from = hand(p, o.side ?? 1), dx = to.x - from.x, dz = to.z - from.z, L = Math.hypot(dx, dz) || 1, past = o.past ?? .35;
    F.ribbon(c, from, { x: to.x + dx / L * past, y: to.y, z: to.z + dz / L * past }, { w: o.w ?? .08, col: o.col || COL.silver, life: o.life ?? .14, grow: .05 });
    F.glint(c, to, { col: o.glint || o.col || COL.white, size: o.size ?? .55, life: .22 });
  }
  // a blade arc in front of her
  const slash = (c, o = {}) => F.arc(c, { at: c.p.pos, yaw: c.p.facing, r: 1.35, w: .34, col: COL.silver, hot: COL.white, life: .3, ...o });
  // a projectile: a small flat dagger with a soft trail (launched: it keeps flying if she casts something else)
  function dagger(c, from, dir, o = {}) {
    const ent = F.blade(c, from, { flat: true, w: o.w ?? .13, h: o.h ?? .5, life: 3, blade: o.blade, grip: o.grip, guard: o.guard, wings: o.wings });
    const tail = () => { if (ent.dead) return null; const q = ent.obj.position; return { x: q.x - dir.x * (o.tail ?? .9), y: q.y, z: q.z - dir.z * (o.tail ?? .9) }; };
    const head = () => (ent.dead ? null : ent.obj.position);
    F.ribbon(c, tail, head, { w: o.tw ?? .07, col: o.trail || COL.silver, life: 3, hold: true, op: .8 });
    return ent;
  }
  // a recast window (Shadow Hop, Courier's Recall): castSkill fires it before the cooldown, free (skills.js fx.recasts)
  function recastWindow(id, dur, fire) {
    const fx = g.skillFx; if (!fx) return null;
    fx.recasts ||= {};
    const R = fx.recasts[id] = { ready: true, until: now() + dur, fire: () => { if (fx.recasts[id] !== R) return false; delete fx.recasts[id]; try { fire(); } catch (err) { console.warn('rogue recast', id, err); } return true; } };
    g.skillCore.kit.add(null, dur + .1, (e) => { if (fx.recasts?.[id] !== R) return false; if (now() >= R.until) { delete fx.recasts[id]; g.syncHud?.(true); return false; } });
    return R;
  }
  // a short cast with her pose (a recast's second move): her pose plays the skill's again
  function posePlay(id) {
    const p = g.player, s = SKILLS[id]; if (!p || !s) return null;
    if (p.skillT >= 0) interruptSkill(g, 'recast');
    const c = g.skillCore.start(id, { pose: true }); c.rec = api.catalog?.skill(id) || null; c.sv2 = true; c.color = s.color;
    p.skillId = id; p.skillAnim = s.anim; p.skillDur = s.dur; p.skillT = 0; p.skillMove = 0; p.castSerial = c.serial;
    c.finish(s.dur); return c;
  }
  // a cast of the same skill with no pose: what outlives her pose (a shade's echo, the Legion) and must not be cut by her next cast
  function sideCast(c, dur) { if (c.remote) { c.finish(c.t + dur); return c; } const c2 = c.core.start(c.id, { pose: false }); c2.rec = c.rec; c2.sv2 = true; c2.color = c.color; c2.rog = {}; c2.finish(dur); return c2; }

  // ---------------------------------------------------------------- the rogue's own look under every hooked skill
  function BASE(ctx) {
    const rec = ctx.rec, sh = rec.vfx_spec.shape, mob = rec.slot === 'mob', pal = rec.vfx_spec.palette || [];
    return {
      windup(c) { F.motes(c, () => hand(c.p, 1, .35, 1.05), { n: 3, col: [COL.violet, COL.silver], r: .16, h: .35, life: Math.max(.2, c.e.hitAt), size: .08, rate: 2 }); },
      telegraph(c, pt, life) { if (c.e.tgt === 'around') return; F.ring(c, pt, { r0: (c.e.radius || 3) * .85, r1: c.e.radius || 3, col: COL.violet, op: .45, life: Math.max(.2, life), hold: .3 }); },
      impact(c, h, ctr, foes, i) {
        if (mob || !foes.length) return;
        if (sh === 'melee' || sh === 'cone') slash(c, { tilt: i % 2 ? -.7 : .7 });
        for (const f of foes.slice(0, 4)) { F.glint(c, chest(f)(), { col: COL.silver, size: .6 }); F.sparks(c, chest(f), { n: 3, speed: 2, size: .07, life: .3 }); }
        // where it landed, on the ground in the skill's own colour: a dark bruise and a ring that opens (reads on bright sand)
        for (const f of foes.slice(0, 3)) { F.disc(c, f.pos, { col: COL.night, r: 1.1, op: .6, life: 1, grow: .1 }); F.ring(c, f.pos, { col: pal[0] || COL.violet, r0: .4, r1: 1.7, op: 1, life: .7 }); }
      },
      launch(c, from, dir) { return dagger(c, from, dir); },
      fly() {},
      contact(c, pos) { F.glint(c, pos, { col: COL.silver, size: .6 }); F.sparks(c, pos, { n: 4, speed: 2.2, size: .07 }); },
      dashStart(c) { const p = c.p; F.ghost(c, p.rig, { col: COL.violet, op: .45, life: .4 }); F.puff(c, p.pos, { n: 4, r: .3, h: .5, life: .6, size: .7 }); c._dl = { x: p.pos.x, z: p.pos.z }; },
      dashStep(c, pos) { const d = c._dl; if (d && Math.hypot(pos.x - d.x, pos.z - d.z) > 2) { F.ghost(c, c.p.rig, { col: COL.violet, op: .3, life: .3 }); c._dl = { x: pos.x, z: pos.z }; } },
      dashEnd(c, pos) { F.glint(c, F.at(pos, 1.1), { col: COL.silver, size: .55 }); },
      land() {},
      buff(c) { F.motes(c, () => c.p.pos, { n: 6, col: [COL.violet, '#9a8ac8'], r: .6, h: 1.6, life: 1.2, size: .1 }); },
      zone(c, ctr, life) { F.motes(c, ctr, { linger: true, n: 8, col: [COL.violet, COL.venom], r: c.e.radius || 3, h: 1, life, size: .1, rate: .4 }); },
      end() {},
    };
  }

  // ---------------------------------------------------------------- the 49
  // look(ctx, c) -> hooks over BASE; run(c, ctx, hf) -> { end } (the cast's end; the record's end cue plays just before it)
  const SPEC = {
    // ======================================================== JOB 1 · Thief
    rog1_bite: { look: () => ({
      impact(c, h, ctr, foes, i) { // two fang cuts, left then right; the punctures flash green
        const s = i ? 1 : -1, f = foes[0];
        slash(c, { a0: -1 * s, a1: .55 * s, tilt: .95 * s, r: 1.3, w: .26, col: COL.silver, hot: COL.white });
        if (f) { F.glint(c, chest(f, .55 + i * .08)(), { col: COL.venom, size: .5 }); if (i) { F.glyph(c, F.headOf(f, .1), 'fang', { size: .55, life: .4, rise: .2 }); F.drops(c, chest(f, .55), { n: 4 }); } }
      } }) },
    rog1_backstab: { run(c, ctx, hf) {
      const p = c.p; let f = null, behind = false;
      c.at(.04, 'windup', () => { f = meleeFoe(c); F.ghost(c, p.rig, { col: COL.violet, op: .35, life: .3 }); F.puff(c, p.pos, { n: 3, r: .3, h: .4, life: .5, size: .6 }); });
      c.at(hf, 'hit', () => {
        if (!alive(f)) f = meleeFoe(c);
        if (!alive(f)) { slash(c, { tilt: 1.2 }); ctx.sound('impact'); return; }
        behind = isBehind(f, p); c.rog.mul = () => (behind ? 1 : 1 / 1.4);
        c.core.strike(c, f, total(c), { phase: 'hit' });
        if (behind) ctx.applyStatuses([f]); // (Expose only from behind: the record's condition)
        ctx.sound('impact');
        stab(c, f, { col: COL.violet, glint: '#c8a8ff', size: behind ? .95 : .6, w: .11, k: .55 });
        F.sparks(c, chest(f, .55), { n: behind ? 8 : 4, col: [COL.violet, COL.silver], speed: 2.4, size: .08 });
      });
      c.at(hf + .12, null, () => { if (alive(f)) slash(c, { a0: .2, a1: 1.5, r: 1.1, w: .18, tilt: -.4, col: COL.violet, life: .2 }); });
      return { end: c.end };
    } },
    rog1_lunge: { look: () => ({
      impact(c, h, ctr, foes) { for (const f of foes) { stab(c, f, { col: COL.silver, size: .8, w: .1 }); F.sparks(c, chest(f), { n: 5, speed: 2.6, size: .07 }); } },
      dashStep(c, pos) { const d = c._dl; if (d && Math.hypot(pos.x - d.x, pos.z - d.z) > 1.7) { F.ghost(c, c.p.rig, { col: COL.violet, op: .38, life: .35 }); c._dl = { x: pos.x, z: pos.z }; } },
    }) },
    rog1_flurry: { look: () => ({
      impact(c, h, ctr, foes, i) { // six stabs, the sixth heavier with a short streak
        const f = foes[0], big = i === 5, j = () => (Math.random() - .5) * .25;
        const to = f ? chest(f, .5 + (i % 3) * .08)() : F.at(ahead(c.p, 1.5), 1.1); if (!to) return;
        const tt = { x: to.x + j(), y: to.y + j(), z: to.z + j() };
        F.ribbon(c, hand(c.p, i % 2 ? 1 : -1), tt, { w: big ? .13 : .06, col: COL.silver, life: big ? .2 : .1, grow: .04 });
        F.sparks(c, tt, { n: big ? 6 : 2, speed: big ? 2.8 : 1.6, size: big ? .1 : .07, life: .3 });
        if (big) F.glint(c, tt, { size: 1, col: COL.white });
      } }) },
    rog1_venom: { look: () => ({
      windup(c) { // the vial, lobbed overhand to the spot
        c.at(.06, null, () => { if (c.point) F.travel(c, hand(c.p, 1, .2, 1.6), F.at(c.point, .25), { kind: 'vial', col: '#ffffff', add: false, life: Math.max(.12, c.e.hitAt - .06), arc: 1.4, size: .4 }); });
      },
      impact(c, h, ctr, foes) {
        F.sparks(c, F.at(ctr, .3), { n: 7, col: ['#e8fff0', COL.silver], speed: 3, up: .9, gravity: 8, size: .07, life: .45 });
        F.puff(c, ctr, { n: 6, col: [COL.ichor, '#3a6a3a', '#2a4a2a'], r: .8, h: .4, rise: .4, speed: 1.6, life: 1, size: 1.4 });
        F.ring(c, ctr, { r0: .4, r1: c.e.radius || 3, col: COL.venom, op: .6, life: .5 });
        for (const f of foes) F.drops(c, chest(f, .7), { n: 3 });
      },
      zone(c, ctr, life) {
        F.cloud(c, ctr, { linger: true, n: 9, r: (c.e.radius || 3) * .85, h: .45, col: [COL.ichor, '#2f5a34', '#3c7a44'], op: .6, life, size: 2.3, spin: .06, add: false });
        F.disc(c, ctr, { linger: true, r: (c.e.radius || 3) * .95, col: '#1f4a26', op: .45, life, grow: .1, fadeAt: .85 });
        F.motes(c, ctr, { linger: true, n: 8, col: [COL.venom, '#b8f0a8'], r: (c.e.radius || 3) * .8, h: .7, life, size: .1, rate: .7 });
      },
    }) },
    rog1_fog: { look: () => ({
      windup(c) { F.glyph(c, () => hand(c.p, 1, .3, 1.15), 'pellet', { size: .22, life: c.e.hitAt, pop: false }); },
      impact(c, h, ctr) { // the dome of fog; foes outside arm's length lose her inside it (the game's own playerHidden rule)
        const R = c.e.radius || 4, life = Math.max(.6, c.rec.duration || 6);
        F.disc(c, ctr, { linger: true, r: R, col: COL.night, op: .5, life, grow: .12, fadeAt: .9 });
        F.dome(c, ctr, { linger: true, r: R, col: '#2a1838', op: .45, life, grow: .5, breathe: true, flat: .55 });
        F.cloud(c, ctr, { linger: true, ring: true, r: R * .95, n: 12, h: .9, col: [COL.night, '#3a2a52', '#4a3a68'], op: .65, life, size: 2.4, spin: .05, add: false });
        F.cloud(c, ctr, { linger: true, n: 5, r: R * .6, h: .5, col: ['#3a2a52', COL.night], op: .3, life, size: 2.6, add: false });
        F.puff(c, ctr, { n: 5, col: [COL.night, COL.violet], r: .5, h: .3, rise: .3, speed: 2.5, life: .7, size: 1.2 });
        if (c.remote) return; // (their fog hides them on their own page, not her here)
        const H = g.playerHidden = { x: ctr.x, z: ctr.z, r: R, until: g.time + life };
        c.kit.raw.add(null, life + .3, (e) => { if (g.playerHidden !== H) return false; if (g.time >= H.until) { g.playerHidden = null; return false; } });
      },
      zone() {},
    }) },
    rog1_slip: { look: () => ({
      impact(c) { const p = c.p; F.ghost(c, p.rig, { col: COL.violet, op: .4, life: .3, at: { x: p.pos.x + cos(p.facing) * .5, y: p.pos.y, z: p.pos.z - sin(p.facing) * .5 }, yaw: p.facing }); F.puff(c, p.pos, { n: 4, r: .4, h: .3, life: .5, size: .6 }); },
      buff(c) { // two dark wisps at her ankles, one a dodge charge
        F.orbit(c, () => c.p.pos, { linger: true, n: 2, col: ['#9a7ac8', '#6a4a98'], r: .5, y: .22, size: .3, speed: 3.2, bob: .06, life: Math.max(1, c.rec.duration || 6), add: false });
        F.ring(c, () => c.p.pos, { linger: true, follow: true, r0: .55, r1: .7, col: '#6a4a98', op: .7, life: Math.max(1, c.rec.duration || 6), hold: .1 });
      },
    }) },
    rog1_cutpurse: { look: () => ({
      impact(c, h, ctr, foes) {
        slash(c, { a0: -.5, a1: 1.35, r: 1.15, w: .22, tilt: .5, col: COL.silver });
        for (const f of foes) { F.glint(c, chest(f, .5)(), { col: COL.gold, size: .55 }); F.travel(c, chest(f, .5), () => hand(c.p, -1, .25, 1.0), { col: COL.gold, life: .42, size: .4, arc: .4 }); }
      } }) },
    rog1_mob: { look: () => ({ // Echidna's slide: a wake of green-black scales and low dust
      dashStart(c) { const p = c.p; F.puff(c, p.pos, { n: 3, col: ['#6a5a48', '#4a4038'], r: .3, h: .2, life: .6, size: .7 }); c._dl = { x: p.pos.x, z: p.pos.z }; F.ghost(c, p.rig, { col: COL.ichorHi, op: .3, life: .3 }); },
      dashStep(c, pos) { const d = c._dl; if (d && Math.hypot(pos.x - d.x, pos.z - d.z) > 1.1) { F.disc(c, pos, { linger: true, r: .32, col: '#1f3a24', op: .65, life: 1.4, grow: .1 }); F.decal(c, pos, 'serpent', { linger: true, size: .3, op: .35, life: 1.2, rot: c.p.facing }); c._dl = { x: pos.x, z: pos.z }; } },
      dashEnd(c, pos) { F.puff(c, pos, { n: 4, col: ['#6a5a48', '#4a4038'], r: .5, h: .2, speed: 1.4, life: .6, size: .8 }); },
    }) },

    // ======================================================== JOB 2 · Shadowrunner
    rog2_step: { run(c, ctx, hf) { // a pool of shadow, gone; out of the foe's back, the stab
      const p = c.p; let f = null;
      c.at(.02, 'windup', () => { f = pickFoe(c, c.e.range || 9); F.disc(c, p.pos, { r: .75, col: COL.night, op: .75, life: hf + .4, grow: .2 }); });
      c.at(Math.max(.05, hf - .1), 'launch', () => {
        const from = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        F.ghost(c, p.rig, { col: COL.violet, op: .5, life: .35 }); F.puff(c, from, { n: 4, r: .3, h: .9, rise: .8, life: .5, size: .7 });
        p.inv = Math.max(p.inv || 0, .3);
        if (alive(f)) { const b = behindOf(f, 1.05); tp(p, b.x, b.z); face(p, f); } else { const a = ahead(p, 6); go(p, a.x, a.z); }
        F.ribbon(c, F.at(from, 1), F.at(p.pos, 1), { w: .24, col: COL.violet, life: .3 });
        F.disc(c, p.pos, { r: .75, col: COL.night, op: .75, life: .7, grow: .1 }); F.puff(c, p.pos, { n: 3, r: .3, h: .9, rise: .6, life: .5, size: .6 });
      });
      c.at(hf, 'hit', () => {
        ctx.sound('impact');
        if (alive(f) && flat(p.pos, f.pos) < 3.5) { c.core.strike(c, f, total(c), { phase: 'hit' }); stab(c, f, { col: COL.violet, glint: '#d8c8ff', size: .85, w: .1 }); }
      });
      return { end: c.end + .1 };
    } },
    rog2_brand: { look: () => ({
      impact(c, h, ctr, foes) {
        slash(c, { a0: -.8, a1: .9, tilt: .85, col: COL.venom, hot: '#e0ffe0', w: .26 });
        for (const f of foes) { $(c).addVenom(c, f, 1, 8); F.drops(c, chest(f, .6), { n: 4 }); F.glint(c, chest(f, .6)(), { col: COL.venom, size: .5 }); }
      } }) },
    rog2_shuttle: { look: () => ({
      impact(c, h, ctr, foes) { // the shuttle to the first foe; silk from it to each the shuttle leaps on to
        const p = c.p;
        if (h?.cond === 'others') {
          const pr = c.primary; if (!pr) return;
          for (const f of foes) {
            F.travel(c, chest(pr, .6), chest(f, .6), { kind: 'shuttle', col: '#ffffff', add: false, life: .16, arc: .2, size: .4 });
            F.ribbon(c, chest(pr, .6), chest(f, .6), { linger: true, w: .035, col: '#eef0ff', life: 3, hold: true, op: .75 });
            F.glint(c, chest(f, .6)(), { col: COL.silver, size: .45 });
          }
          return;
        }
        for (const f of foes) {
          F.travel(c, hand(p), chest(f, .6), { kind: 'shuttle', col: '#ffffff', add: false, life: .14, arc: .15, size: .45 });
          F.ribbon(c, hand(p), chest(f, .6), { w: .03, col: '#eef0ff', life: .5, op: .8 });
          F.glyph(c, F.headOf(f, -.2), 'web', { linger: true, size: .9, life: 3, op: .55 });
        }
      } }) },
    rog2_hamstring: { look: () => ({
      impact(c, h, ctr, foes) { // a low cut at the knee
        slash(c, { a0: -1.25, a1: 1.05, r: 1.3, w: .2, tilt: 0, y: .42, col: COL.blood, hot: '#ffc8c8' });
        for (const f of foes) { F.drops(c, chest(f, .25), { n: 4, col: [COL.blood, '#ff7a7a'] }); F.glint(c, chest(f, .25)(), { col: '#ffb0b0', size: .45 }); }
      } }) },
    rog2_rupture: { look: (ctx, c) => {
      // every Venom on the foe is spent: +8% a stack (x1.4 at five), x1 with none
      c.rog.mul = (e) => { if (c._rupN == null) c._rupN = $(c).takeVenom(e); return (1 + .08 * c._rupN) / 1.4; };
      return {
        impact(c, h, ctr, foes) {
          const n = c._rupN || 0;
          for (const f of foes) {
            const P = chest(f, .6);
            F.puff(c, P(), { n: 4 + n, col: [COL.ichor, '#0c160e', COL.night], r: .3, h: .5, rise: .8, speed: 1.4, life: .8, size: .8 + n * .08 });
            F.drops(c, P, { n: 4 + n * 2, col: [COL.ichorHi, COL.venom, '#0f2a14'], speed: 2 + n * .3 });
            F.ring(c, f.pos, { r0: .3, r1: 1 + n * .3, col: COL.venom, op: .55, life: .45 });
            F.glint(c, P(), { col: n ? COL.venom : COL.silver, size: .6 + n * .1 });
          }
          stab(c, foes[0], { col: COL.ichorHi, size: .4, w: .09 });
        },
      };
    } },
    rog2_cuts: { look: () => ({
      impact(c, h, ctr, foes, i) { // she is everywhere round it: a cut from each side, an afterimage where she was
        const p = c.p, f = foes[0] || (alive(c._cf) ? c._cf : null); if (!f) return; c._cf = f;
        const a = (c._ca ?? yawTo(f.pos, p.pos)) + 2.35; c._ca = a;
        const dir = { x: sin(a), z: cos(a) }, P = chest(f, .55)();
        if (P) F.ribbon(c, { x: P.x + dir.x * 1.3, y: P.y + .3, z: P.z + dir.z * 1.3 }, { x: P.x - dir.x * 1.3, y: P.y - .25, z: P.z - dir.z * 1.3 }, { w: .055, col: COL.silver, life: .16 });
        F.ghost(c, p.rig, { col: COL.violet, op: .32, life: .3 });
        if (i < 7) { go(p, f.pos.x + dir.x * 1.35, f.pos.z + dir.z * 1.35); face(p, f); }
        if (i === 7) { F.glint(c, P, { size: 1, col: COL.white }); F.sparks(c, chest(f, .55), { n: 6, speed: 2.4, size: .08 }); }
      } }) },
    rog2_veil: { look: () => ({
      impact(c) { F.puff(c, c.p.pos, { n: 7, col: [COL.night, COL.violet, '#3a2a52'], r: .45, h: 1.4, rise: .5, speed: .6, life: .9, size: .8 }); },
      buff(c) { // Hades' Veil (the game's own: monsters lose her); her next rogue blow is an ambush (mech.js)
        const dur = Math.max(1, c.rec.duration || 4); $(c).veil(dur);
        F.motes(c, () => ($(c).veiled() ? F.at(c.p.pos, 1.15) : null), { linger: true, n: 6, col: ['#9a8ac8', COL.violet], r: .4, h: .5, life: dur, size: .1, rate: .7 });
      },
    }) },
    rog2_coat: { look: () => ({
      impact(c) { F.drops(c, hand(c.p, 1, .3, 1.05), { n: 4, speed: .6, up: .3 }); F.glint(c, hand(c.p, 1, .3, 1.1), { col: COL.venom, size: .45 }); },
      buff(c) { // four drops round her blades; each blow she lands flicks one onto the foe (mech.js onBlow)
        const dur = Math.max(1, c.rec.duration || 10);
        const orbs = F.orbit(c, () => hand(c.p, 0, .25, 1.0), { linger: true, n: 4, col: [COL.venom, '#4ac060'], r: .42, size: .2, speed: 3.6, y: 0, life: dur, add: false });
        $(c).coat = { until: now() + dur, left: 4, c, orbs };
      },
    }) },
    rog2_ult: { run(c, ctx, hf) { // Hermes' Heist: a coin flipped, she is gone; five gold dash-cuts between five foes
      const p = c.p, home = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; let foes = [], last = F.at(home, 1);
      c.at(.1, 'windup', () => { F.travel(c, hand(p, 1, .3, 1.2), hand(p, 1, .3, 2.2), { kind: 'coin', col: '#ffffff', add: false, life: .5, arc: .5, size: .3 }); });
      c.at(Math.max(.05, hf - .12), 'launch', () => {
        foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: c.e.range || 10, cap: 5 });
        F.puff(c, p.pos, { n: 6, col: [COL.night, COL.violet], r: .4, h: 1.2, rise: .8, life: .6, size: .8 });
        F.sparks(c, F.at(p.pos, 1.1), { n: 6, col: [COL.gold, COL.goldHi], speed: 2.2, size: .08 });
        if (p.rig?.root) { p.rig.root.visible = false; F.onEnd(c, .9, () => { if (p.rig?.root) p.rig.root.visible = true; }); }
      });
      const struckSet = new Set();
      for (let i = 0; i < 5; i++) c.at(hf + i * .15, 'hit', () => {
        const f = foes.length ? foes[i % foes.length] : null;
        if (i === 0) { ctx.sound('impact'); ctx.applyBuff(); }
        if (!alive(f)) return;
        c.core.strike(c, f, per(c), { phase: 'hit' });
        if (!struckSet.has(f)) { struckSet.add(f); ctx.applyStatuses([f]); }
        const a = yawTo(f.pos, home) + (i % 2 ? .9 : -.9), at = { x: f.pos.x + sin(a) * 1.1, y: f.pos.y, z: f.pos.z + cos(a) * 1.1 };
        F.ribbon(c, last, F.at(at, 1), { w: .16, col: COL.gold, life: .35 }); last = F.at(at, 1);
        F.ghost(c, p.rig, { col: COL.gold, op: .55, life: .32, at, yaw: a + Math.PI, add: true });
        F.arc(c, { at: f.pos, yaw: a + Math.PI, r: 1.2, w: .24, tilt: i % 2 ? .9 : -.9, col: COL.gold, hot: COL.goldHi, life: .24 });
        F.travel(c, chest(f, .6), F.at(home, 1.2), { kind: 'coin', col: '#ffffff', add: false, life: .55, arc: .8, size: .26 });
      });
      c.at(hf + .78, 'impact', () => { // she is back with an armful of gold light; it bursts over the party
        F.ribbon(c, last, F.at(home, 1), { w: .16, col: COL.gold, life: .3 });
        F.sparks(c, F.at(home, 1.3), { n: 14, col: [COL.gold, COL.goldHi, COL.white], speed: 3.4, up: .9, size: .1, life: .7 });
        F.ring(c, home, { r0: .4, r1: 4, col: COL.gold, op: .6, life: .6 });
        F.glint(c, F.at(home, 1.4), { col: COL.goldHi, size: 1.4, life: .35 });
      });
      return { end: Math.max(c.end, hf + 1.0) };
    } },
    rog2_mob: { run(c, ctx, hf) { // Shadow Hop: a hop through shadow; a second within 2 s
      const p = c.p;
      const hop = (cc, again) => {
        const from = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        F.disc(cc, from, { linger: true, r: .55, col: COL.night, op: .7, life: .9, grow: .1 }); F.ghost(cc, p.rig, { col: COL.violet, op: .45, life: .3 });
        p.inv = Math.max(p.inv || 0, .25);
        const a = ahead(p, c.e.range || 5); go(p, a.x, a.z);
        F.ribbon(cc, F.at(from, .9), F.at(p.pos, .9), { w: .18, col: COL.violet, life: .22 });
        F.disc(cc, p.pos, { linger: true, r: .55, col: COL.night, op: .7, life: .9, grow: .1 }); F.puff(cc, p.pos, { n: 3, r: .3, h: .6, rise: .5, life: .45, size: .55 });
        if (again) $(c).sound('sv2rog_rog2_mob_again');
      };
      c.at(hf, 'launch', () => {
        hop(c, false); ctx.sound('impact');
        if (!c.remote) recastWindow(c.id, 2, () => { const c2 = posePlay(c.id); if (c2) hop(c2, true); });
      });
      return { end: c.end };
    } },

    // ======================================================== JOB 3 · Nightblade
    rog3_seal: { look: (ctx, c) => {
      c.rog.mul = (e) => { c._hp0 = e.hp; return 1; };
      return {
        impact(c, h, ctr, foes) { // two fingers: a black moon stamps on it and drinks for 4 s
          for (const f of foes) {
            const base = Math.max(1, (c._hp0 ?? f.hp) - f.hp), s = $(c).seal(c, f, 4, base); if (!s) continue;
            F.glint(c, chest(f, .6)(), { col: COL.star, size: .55 });
            let q = 0;
            s.ent = F.glyph(c, F.headOf(f, .55), 'seal', { linger: true, size: .75, life: 4.4, fadeAt: .97, upd: (e, k, sp) => {
              const nq = Math.min(4, Math.floor(4 * s.store / s.cap + 1e-9));
              if (nq !== q) { q = nq; sp.material.map = F.glyphTex('seal', q / 4); sp.material.needsUpdate = true; $(c).sound('sv2rog_rog3_seal_fill'); }
            } });
            s.onBurst = () => { // the seal cracks and bursts
              const P = chest(f, .7)(); if (!P) return; const kc = kit0(c);
              F.glint(kc, P, { linger: true, col: COL.moon, size: 1.3, life: .35 });
              F.sparks(kc, P, { linger: true, n: 10, col: [COL.star, COL.moon, COL.violet], speed: 3.2, size: .09, life: .6 });
              F.arc(kc, { linger: true, at: f.pos, yaw: Math.random() * TAU, r: 1, w: .2, tilt: 1.2, col: COL.star, hot: COL.white, life: .3 });
              if (s.ent) s.ent.life = s.ent.t + .05;
              $(c).sound(cueName('rog3_seal', 'end'));
            };
          }
        },
      };
    }, sfxEnd: false },
    rog3_chimera: { look: (ctx, c) => {
      // the record's poison is split in two halves of its ticks: the lion's fire (burn) on the first stab, the serpent's poison
      // on the last (the same total: dot.beu a tick, n ticks)
      const d = c.e.dot;
      if (d && d.n > 1) { const nb = Math.floor(d.n / 2); c.e = { ...c.e, dot: { ...d, n: d.n - nb } }; c._burn = { kind: 'burn', n: nb, every: d.every, beu: d.beu, rule: 'refresh' }; }
      const HEAD = [['lion', '#ff9a4a', '#ffd8a0'], ['goat', '#d8d0c0', '#ffffff'], ['serpent', COL.venom, '#d0ffd8']];
      return {
        impact(c, h, ctr, foes, i) {
          const [kind, col, hot] = HEAD[i % 3];
          slash(c, { a0: i % 2 ? .9 : -.9, a1: i % 2 ? -.6 : .6, tilt: i % 2 ? -.8 : .8, col, hot, w: .26 });
          for (const f of foes) {
            F.glyph(c, F.headOf(f, .15), kind, { size: .62, life: .42, rise: .25 });
            F.sparks(c, chest(f, .6), { n: 3, col: [col, hot], speed: 2, size: .08 });
            if (i === 0 && c._burn) c.core.dot(c, f, c._burn);
          }
        },
      };
    } },
    rog3_ambush: { run(c, ctx, hf) { // from stealth: out of the dark above its back, a sure crit; else a lunge in (x1)
      const p = c.p, hid = $(c).veiled(); let f = null;
      c.rog.mul = () => (hid ? 1 : 1 / 1.45);
      c.at(.03, 'windup', () => { f = pickFoe(c, c.e.range || 10); F.puff(c, p.pos, { n: 4, col: [COL.night, '#1a1028'], r: .3, h: 1, rise: .8, life: .5, size: .7 }); });
      c.at(Math.max(.05, hf - .14), 'launch', () => {
        if (!alive(f)) return;
        F.ghost(c, p.rig, { col: COL.violet, op: .4, life: .3 });
        if (hid) { const b = behindOf(f, .9); tp(p, b.x, b.z); face(p, f); c.liftOwner = true; p.lift = 1.4; c.kit.add(null, .16, (e, k) => { p.lift = 1.4 * (1 - k) ** 2; }); }
        else { const a = yawTo(f.pos, p.pos), d = Math.max(0, flat(p.pos, f.pos) - 1.1); go(p, p.pos.x - sin(a) * d, p.pos.z - cos(a) * d); face(p, f); }
      });
      c.at(hf, 'hit', () => {
        ctx.sound('impact');
        if (!alive(f)) return;
        p.lift = 0; c.core.strike(c, f, total(c), { phase: 'hit' }); ctx.applyStatuses([f]);
        const P = chest(f, .6)();
        F.ribbon(c, { x: f.pos.x, y: f.pos.y + 4.5, z: f.pos.z }, P, { w: .26, col: COL.violet, life: .32 });
        F.sparks(c, P, { n: 10, col: ['#2a1838', '#5a4a70', '#1a1028'], speed: 2.6, up: .9, gravity: 2, drag: 1.6, size: .13, life: .9, add: false });
        for (let k = 0; k < 3; k++) F.glyph(c, { x: P.x + (Math.random() - .5) * .9, y: P.y + .3, z: P.z + (Math.random() - .5) * .9 }, 'feather', { size: .32, life: .9, rise: -.7, rot: Math.random() * 3, spin: 1.5 });
        stab(c, f, { col: COL.violet, size: 1, w: .12 });
      });
      return { end: c.end + .1 };
    } },
    rog3_rake: { look: (ctx, c) => {
      c.liftOwner = true; c._lift = 0;
      c.kit.add(null, 3, (e, k, dt) => { const p = c.p; p.lift = (p.lift || 0) + ((c._lift || 0) - (p.lift || 0)) * Math.min(1, dt * 14); });
      c.at(Math.max(.05, c.e.hitAt - .22), null, () => { c._lift = 1.1; });
      return {
        impact(c, h, ctr, foes, i) { // three cuts in the air, silver star trails; the fourth a slam
          const p = c.p;
          if (i < 3) {
            F.arc(c, { at: p.pos, yaw: p.facing, a0: -1.2, a1: 1.2, r: 1.3, w: .26, tilt: [1.1, -1.1, 0][i], pitch: [-.3, -.3, -.9][i], y: 1 + (p.lift || 0), col: COL.star, hot: COL.white, life: .26 });
            for (const f of foes) F.sparks(c, chest(f, .7), { n: 3, col: [COL.star, COL.moon], speed: 2, size: .08 });
            if (i === 2) c._lift = 0;
          } else {
            c._lift = 0; p.lift = 0;
            F.ring(c, ahead(p, .8), { r0: .3, r1: 2.2, col: COL.silver, op: .6, life: .4 });
            F.puff(c, ahead(p, .8), { n: 5, col: ['#7a6a58', '#5a4e44'], r: .6, h: .2, speed: 1.6, rise: .3, life: .6, size: .8 });
            for (const f of foes) F.glint(c, chest(f, .5)(), { col: COL.star, size: .8 });
          }
        },
        end(c) { c._lift = 0; c.p.lift = 0; },
      };
    } },
    rog3_verdict: { look: (ctx, c) => {
      c.rog.mul = (e) => ((e.hp / Math.max(1, e.maxHp)) < .3 ? 1 : 1 / 1.45); // (an execute: x1.45 under 30% health)
      return {
        impact(c, h, ctr, foes) { // one white line through it, a small black moon bursting behind
          const p = c.p;
          for (const f of foes) {
            const P = chest(f, .6)(); if (!P) continue; const a = yawTo(p.pos, f.pos), bx = P.x + sin(a) * 1.2, bz = P.z + cos(a) * 1.2;
            F.ribbon(c, hand(p), { x: P.x + sin(a) * 2.4, y: P.y, z: P.z + cos(a) * 2.4 }, { w: .1, col: COL.white, life: .3, grow: .04 });
            F.puff(c, { x: bx, y: P.y - .6, z: bz }, { n: 5, col: ['#05030a', COL.night], r: .2, h: .3, speed: 1.4, rise: .2, life: .55, size: .75 });
            F.glint(c, { x: bx, y: P.y, z: bz }, { col: COL.moon, size: .85, life: .3 });
            if (f.hp / Math.max(1, f.maxHp) < .3 || f.dead) F.ring(c, f.pos, { r0: .3, r1: 1.8, col: COL.moon, op: .6, life: .4 });
          }
        },
      };
    } },
    rog3_hydra: { look: () => ({
      impact(c, h, ctr, foes, i) { // nine serpent heads of green light snap out round her
        const p = c.p, a = p.facing + i * (TAU / 9) * 4, R = (c.e.radius || 3.5) * .9;
        F.travel(c, F.at(p.pos, .8), F.at({ x: p.pos.x + sin(a) * R, y: p.pos.y, z: p.pos.z + cos(a) * R }, .8), { kind: 'serpent', col: '#ffffff', life: .26, arc: .25, size: .55, spin: 0 });
        if (i === 0) F.ring(c, p.pos, { r0: R * .9, r1: R, col: COL.venom, op: .35, life: 1.6, hold: .2 });
        for (const f of foes.slice(0, 3)) F.drops(c, chest(f, .7), { n: 2 });
      } }) },
    rog3_snare: { run(c, ctx, hf) { // a black flower pressed into the ground; the first foe on it is rooted and revealed
      const p = c.p; c.point = c.aimPoint(c.e.range || 6);
      c.at(hf, 'impact', () => {
        const pt = c.point, R = c.e.radius || 2, life = Math.max(1, c.rec.duration || 20);
        $(c).sound('sv2rog_rog3_snare_set');
        const mine = $(c).traps.filter((t) => t.snare && !t.done); while (mine.length >= 2) { const o = mine.shift(); o.done = true; o.wilt(); } // (two at most: a third removes the oldest)
        const kc = kit0(c);
        const flower = F.decal(kc, pt, 'flower', { linger: true, size: 1.1, op: .8, life, grow: .3, rot: Math.random() * TAU });
        const ring = F.ring(kc, pt, { linger: true, r0: R, r1: R, col: '#5a3a7a', op: .22, life, hold: .05 });
        F.puff(c, pt, { n: 3, col: ['#5a4e44', '#3a2a52'], r: .3, h: .1, rise: .2, life: .5, size: .5, add: false });
        const T = { snare: true, until: now() + life, done: false,
          wilt() { for (const x of [flower, ring]) if (x && !x.dead) x.life = x.t + .4; },
          check() {
            const foes = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: R, cap: 8, los: false }); if (!foes.length) return;
            T.done = true; $(c).stats.traps++;
            ctx.applyStatuses(foes); ctx.sound('impact');
            for (const f of foes) {
              for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + Math.random(); F.ribbon(kc, { x: f.pos.x + sin(a) * .6, y: f.pos.y, z: f.pos.z + cos(a) * .6 }, chest(f, .45), { linger: true, w: .07, col: '#4a3a6a', life: 2, hold: true, grow: .15, add: false }); }
              F.glint(kc, chest(f, .9)(), { linger: true, col: COL.star, size: .8 });
            }
            T.wilt();
          },
          onEnd() { T.wilt(); },
        };
        $(c).traps.push(T); T.check();
      });
      return { end: c.end };
    } },
    rog3_cloak: { look: () => ({
      buff(c) { // a star-flecked cloak swept over her, wisps at her feet
        const p = c.p, dur = Math.max(1, c.rec.duration || 5);
        F.arc(c, { at: p.pos, yaw: p.facing, a0: -2.8, a1: 2.8, r: 2.2, w: 1.3, y: 1.6, pitch: .25, col: '#5a3a8a', hot: COL.star, life: .7, sweep: .7, len: .9 });
        F.motes(c, () => c.p.pos, { linger: true, n: 6, col: [COL.star, '#9a8ac8'], r: .7, h: 1.8, life: dur, size: .08, rate: .5 });
        F.orbit(c, () => c.p.pos, { linger: true, n: 3, col: ['#7a5ab0', '#5a3a8a'], r: .6, y: .15, size: .36, speed: 2, life: dur, add: false });
        F.disc(c, () => c.p.pos, { linger: true, follow: true, r: .95, col: '#1a1028', op: .55, life: dur, grow: .08, fadeAt: .85 }); // (night under her feet)
        F.ring(c, () => c.p.pos, { linger: true, follow: true, r0: .85, r1: 1, col: COL.star, op: .65, life: dur, hold: .1 });
      },
    }) },
    rog3_ult: { run(c, ctx, hf) { // Night of Nyx: night falls on 10 m; foes are blind; she melts into stealth after every kill
      const p = c.p;
      c.at(.05, 'windup', () => F.motes(c, () => p.pos, { n: 8, col: [COL.star, COL.moon], r: .9, h: 2, life: hf, size: .1, rate: 1.2, inward: true }));
      c.at(hf, 'hit', () => {
        const ctr = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, R = c.rec.range_and_area.radius_m || 10, life = Math.max(1, c.rec.duration || 8), kc = kit0(c);
        F.disc(kc, ctr, { linger: true, r: R, col: '#0a0c26', op: .55, life, grow: .1, fadeAt: .9 });
        F.dome(kc, ctr, { linger: true, r: R, col: '#0a0c26', op: .5, life, grow: .7, breathe: true, flat: .45 });
        F.motes(kc, ctr, { linger: true, n: 22, col: [COL.star, COL.moon, '#9aa8ff'], r: R * .9, h: 4, life, size: .12, rate: .08, swirl: .05 });
        let pulse = 0;
        kc.kit.raw.add(null, life, (e) => { if (e.t >= pulse) { pulse += 1.6; F.ring(kc, ctr, { linger: true, r0: 1, r1: R, col: COL.star, op: .35, life: 1.2 }); } });
        const foes = c.core.targets({ kind: 'circle', x: ctr.x, z: ctr.z, r: R, cap: c.e.cap || 12 });
        ctx.sound('impact');
        for (const f of foes) { c.core.strike(c, f, per(c), { phase: 'hit', from: ctr }); F.glint(c, chest(f, .7)(), { col: COL.star, size: .7 }); }
        ctx.applyStatuses(foes.filter(alive));
        const inside = new Set(foes);
        $(c).nyx = { until: now() + life, tick() { for (const f of inside) if (f.dead) { inside.delete(f); $(c).veil(1.5); } for (const f of g.enemies || []) if (alive(f) && flat(f.pos, ctr) < R) inside.add(f); } };
        $(c).nyx.tick();
      });
      c.at(hf + .01, 'launch', () => ctx.applyBuff());
      return { end: c.end + .2 };
    } },
    rog3_mob: { look: () => ({ // Nyx Phase: she is a star-flecked shape; a faint starlight line along her way
      dashStart(c) { const p = c.p, from = F.at(p.pos, 1); F.ribbon(c, from, () => F.at(c.p.pos, 1), { w: .06, col: COL.star, life: .8, hold: true }); F.motes(c, () => F.at(c.p.pos, .2), { n: 6, col: [COL.star, COL.moon], r: .4, h: 1.6, life: .6, size: .09, rate: 1.4 }); c._dl = { x: p.pos.x, z: p.pos.z }; },
      dashStep(c, pos) { const d = c._dl; if (d && Math.hypot(pos.x - d.x, pos.z - d.z) > 1.4) { F.ghost(c, c.p.rig, { col: COL.star, op: .28, life: .35, add: true }); c._dl = { x: pos.x, z: pos.z }; } },
      dashEnd(c, pos) { F.glint(c, F.at(pos, 1.1), { col: COL.star, size: .7 }); },
    }) },

    // ======================================================== JOB 4 · Shade of Erebus
    rog4_strike: { run(c, ctx, hf) { // an X-cut; a shade peels off her and, a second later, repeats the X at half strength
      const p = c.p, T = total(c); let f = null, shade = null;
      c.at(.03, 'windup', () => { f = meleeFoe(c); });
      c.at(hf, 'hit', () => {
        if (!alive(f)) f = meleeFoe(c);
        ctx.sound('impact');
        slash(c, { a0: -1, a1: 1, tilt: .9, col: '#6a5a8a', hot: '#d8d0ff', w: .3 }); slash(c, { a0: 1, a1: -1, tilt: -.9, col: '#6a5a8a', hot: '#d8d0ff', w: .3, life: .28 });
        if (alive(f)) { c.core.strike(c, f, T * 2 / 3, { phase: 'hit' }); F.glint(c, chest(f, .6)(), { col: COL.erebus, size: .7 }); }
        shade = $(c).addShade(c, { x: p.pos.x, y: p.pos.y, z: p.pos.z }, p.facing);
        const e2 = sideCast(c, 1.3), foe = f;
        e2.at((e2 === c ? c.t : 0) + 1.0, 'hit', () => { // the shade's echo (its own pose-less cast: her next skill does not cut it)
          if (!shade || shade.until <= now() || !alive(foe)) return;
          const a = yawTo(shade.pos, foe.pos);
          for (const s of [1, -1]) F.arc(e2, { at: shade.pos, yaw: a, a0: -1 * s, a1: 1 * s, tilt: .9 * s, r: 1.3, w: .28, col: COL.erebus, hot: '#eef2ff', life: .26 });
          e2.core.strike(e2, foe, T / 3, { phase: 'echo', from: shade.pos });
          F.glint(e2, chest(foe, .6)(), { col: COL.erebus, size: .6 });
          $(c).sound('sv2rog_rog4_shade_echo'); $(c).stats.echoes++;
        });
      });
      return { end: c.end };
    } },
    rog4_wraith: { look: () => ({
      dashStart(c) { const p = c.p; $(c).addShade(c, { x: p.pos.x, y: p.pos.y, z: p.pos.z }, p.facing); c._dl = { x: p.pos.x, z: p.pos.z }; c._d0 = F.at(p.pos, 1); },
      dashStep(c, pos) { const d = c._dl; if (d && Math.hypot(pos.x - d.x, pos.z - d.z) > 1.6) { F.ghost(c, c.p.rig, { col: COL.erebus, op: .3, life: .3 }); c._dl = { x: pos.x, z: pos.z }; } },
      dashEnd(c, pos) { if (c._d0) F.ribbon(c, c._d0, F.at(pos, 1), { w: .3, col: COL.erebus, life: .35 }); },
      impact(c, h, ctr, foes) { for (const f of foes) { F.arc(c, { at: f.pos, yaw: c.p.facing, a0: -.9, a1: .9, r: 1, w: .26, tilt: .4, col: COL.erebus, hot: COL.white, life: .24 }); F.glint(c, chest(f, .6)(), { col: '#eef2ff', size: .7 }); } },
    }) },
    rog4_triple: { run(c, ctx, hf) { // three blinks round the foe: left, right, behind; a stab from each, the last the heaviest
      const p = c.p, n = 3, each = total(c) / n, beus = [each * .9375, each * .9375, each * 1.125]; let f = null;
      c.at(.03, 'windup', () => { f = pickFoe(c, c.e.range || 8); F.disc(c, p.pos, { r: .6, col: COL.night, op: .7, life: hf, grow: .2 }); });
      for (let i = 0; i < n; i++) {
        const t = hf + i * .22;
        c.at(Math.max(.05, t - .07), 'launch', () => {
          if (!alive(f)) { if (i === 0) { const a = ahead(p, 6); F.ghost(c, p.rig, { col: COL.violet, op: .4, life: .3 }); go(p, a.x, a.z); } return; }
          const fa = f.facing ?? 0, a = [fa + Math.PI / 2, fa - Math.PI / 2, fa + Math.PI][i], x = f.pos.x + sin(a) * 1.05, z = f.pos.z + cos(a) * 1.05;
          F.ghost(c, p.rig, { col: COL.violet, op: .35, life: .28 }); p.inv = Math.max(p.inv || 0, .2);
          tp(p, x, z); face(p, f);
          F.disc(c, p.pos, { r: .6, col: COL.night, op: .75, life: .6, grow: .1 }); F.puff(c, p.pos, { n: 2, r: .2, h: .6, rise: .5, life: .4, size: .5 });
        });
        c.at(t, 'hit', () => {
          if (i === 0) ctx.sound('impact');
          if (!alive(f)) return;
          const last = i === n - 1, bk = last && isBehind(f, p);
          c.core.strike(c, f, last && !bk ? beus[0] : beus[i], { phase: 'hit' });
          stab(c, f, { col: last ? COL.violet : COL.silver, glint: last ? '#d8c8ff' : COL.white, size: last ? 1 : .6, w: last ? .12 : .08 });
          if (last) $(c).sound(cueName('rog4_triple', 'impact'));
        });
      }
      return { end: Math.max(c.end, hf + .6) };
    } },
    rog4_basilisk: { look: () => ({
      windup(c) { c.at(Math.max(.05, c.e.hitAt - .25), null, () => { const p = c.p; for (const s of [-1, 1]) F.glint(c, () => ({ x: p.pos.x + sin(p.facing) * .18 + cos(p.facing) * .07 * s, y: p.pos.y + 1.55, z: p.pos.z + cos(p.facing) * .18 - sin(p.facing) * .07 * s }), { col: COL.venom, size: .22, life: .3, follow: true }); }); },
      impact(c, h, ctr, foes) { // a thin green-gold beam from her eyes; stone creeps over the foe (mech.js petrify look)
        const p = c.p, eye = () => ({ x: p.pos.x + sin(p.facing) * .2, y: p.pos.y + 1.55, z: p.pos.z + cos(p.facing) * .2 });
        for (const f of foes) {
          F.ribbon(c, eye, chest(f, .7), { w: .12, col: COL.venom, life: .6, hold: true, flicker: true });
          F.ribbon(c, eye, chest(f, .7), { w: .045, col: COL.gold, life: .6, hold: true });
          F.glyph(c, F.headOf(f, .1), 'stone', { size: .5, life: .6, rise: .15 });
          F.sparks(c, chest(f, .7), { n: 5, col: ['#b8b8c0', '#8a8a94'], speed: 1.6, size: .08, add: false });
        }
      } }) },
    rog4_sever: { look: (ctx, c) => {
      // her shades are spent: x1.4 with three, x1 with none; +30% on a petrified foe (within the budget's cap)
      c.at(Math.max(.05, c.e.hitAt - .2), null, () => {
        const sh = $(c).takeShades(), f = meleeFoe(c); c._shN = sh.length;
        for (const s of sh) { if (f) F.ribbon(c, F.at(s.pos, 1.1), chest(f, .6), { w: .2, col: COL.erebus, life: .26, grow: .16 }); if (s.ent) s.ent.life = s.ent.t + .18; }
      });
      c.rog.mul = (e) => Math.min(1, (1 + .4 * (c._shN || 0) / 3) / 1.4 * (((e._sv2st?.petrify || 0) > now()) ? 1.3 : 1));
      return {
        impact(c, h, ctr, foes) { // a black burst with faint faces
          const n = c._shN || 0;
          slash(c, { a0: -1.1, a1: 1.1, tilt: 0, r: 1.5, w: .34, col: '#4a4458', hot: COL.erebus });
          for (const f of foes) {
            const P = chest(f, .6)(); if (!P) continue;
            F.puff(c, P, { n: 5 + n, col: ['#05030a', COL.erebusDk, COL.night], r: .3, h: .4, speed: 1.8, rise: .5, life: .7, size: .9 });
            for (let k = 0; k < 1 + n; k++) F.glyph(c, { x: P.x + (Math.random() - .5) * 1.2, y: P.y + Math.random() * .5, z: P.z + (Math.random() - .5) * 1.2 }, 'face', { size: .3, life: .7, rise: .5, op: .55 });
            F.ring(c, f.pos, { r0: .3, r1: 1.4 + n * .3, col: COL.erebus, op: .5, life: .4 });
          }
        },
      };
    } },
    rog4_garden: { look: () => ({
      impact(c, h, ctr, foes) { F.ring(c, ctr, { r0: .4, r1: c.e.radius || 4, col: COL.venom, op: .5, life: .5 }); for (const f of foes) F.drops(c, chest(f, .4), { n: 2 }); },
      zone(c, ctr, life) { // black-violet flowers bloom in the disc; green pollen hangs over it
        const R = (c.e.radius || 4) * .85;
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + Math.random() * .5, r = R * Math.sqrt((k + .5) / 7); F.decal(c, { x: ctr.x + sin(a) * r, y: ctr.y, z: ctr.z + cos(a) * r }, 'flower', { linger: true, size: .55 + Math.random() * .3, life, grow: .25 + k * .06, op: .95, rot: Math.random() * TAU }); }
        F.cloud(c, ctr, { linger: true, n: 6, r: R, h: .35, col: ['#2a4a2a', '#3c6a3c'], op: .3, life, size: 1.6 });
        F.motes(c, ctr, { linger: true, n: 8, col: [COL.venom, '#d0ffb0'], r: R, h: 1, life, size: .09, rate: .45 });
      },
    }) },
    rog4_double: { look: () => ({
      impact(c) { // a glassy copy of her that the foes nearby turn on; it shatters at the end
        const p = c.p, life = Math.max(1, c.rec.duration || 5), pos = { x: p.pos.x + cos(p.facing) * 1.1, y: p.pos.y, z: p.pos.z - sin(p.facing) * 1.1 };
        const d = $(c).decoy(c, pos, life, 7); let gone = false; const kc = kit0(c);
        const shatter = () => {
          if (gone) return; gone = true; $(c).endDecoy(d);
          F.sparks(kc, F.at(pos, 1.1), { linger: true, n: 14, col: [COL.white, '#cfe0ff', COL.silver], speed: 3.6, up: .8, gravity: 7, size: .09, life: .7 });
          F.glint(kc, F.at(pos, 1.2), { linger: true, col: '#eef4ff', size: 1.1 }); $(c).sound('sv2rog_rog4_double_crack');
        };
        F.ghost(c, p.rig, { linger: true, col: '#cfe0ff', op: .5, life, hold: true, add: true, at: pos, yaw: p.facing, flicker: 6, upd: (e) => { if (e.t > life - .1) shatter(); } });
        F.motes(c, F.at(pos, .1), { linger: true, n: 5, col: [COL.white, '#cfe0ff'], r: .4, h: 1.8, life, size: .07, rate: .6 });
        F.glint(c, F.at(pos, 1.2), { col: '#eef4ff', size: .9 });
      },
    }) },
    rog4_smoke: { look: () => ({
      impact(c, h, ctr) { // a ring wall of grey smoke; those inside stand on a faint ward ring
        const R = c.e.radius || 5, life = Math.max(1, c.rec.duration || 8);
        F.cloud(c, ctr, { linger: true, ring: true, n: 16, r: R, h: 1.1, col: ['#6a6a78', '#8a8a98', '#4a4a58'], op: .72, life, size: 2.6, spin: .04, add: false });
        F.ring(c, ctr, { linger: true, r0: R * .92, r1: R * .95, col: '#aab0c0', op: .3, life, hold: .15 });
        F.puff(c, ctr, { n: 6, col: ['#8a8a98', '#6a6a78'], r: .6, h: .4, speed: 3, rise: .3, life: .8, size: 1.2 });
      },
      zone() {},
    }) },
    rog4_ult: { run(c, ctx, hf) { // Legion of Erebus: four tall shades rise round her; each copies her blows at 30% for 10 s
      const p = c.p, life = Math.max(1, c.rec.duration || 10); const shades = [];
      c.at(.05, 'windup', () => F.motes(c, p.pos, { n: 8, col: [COL.erebus, COL.erebusDk], r: 1.8, h: .6, life: hf, size: .12, rate: 1 }));
      c.at(Math.max(.05, hf - .3), 'launch', () => {
        const kc = kit0(c);
        for (let i = 0; i < 4; i++) {
          const a = p.facing + Math.PI / 4 + i * Math.PI / 2, pos = { x: p.pos.x + sin(a) * 1.8, y: p.pos.y, z: p.pos.z + cos(a) * 1.8 };
          const ent = F.ghost(kc, p.rig, { linger: true, col: COL.erebus, op: .5, life: life + .4, hold: true, fadeIn: 3, flicker: 2.2 + i * .4, at: pos, yaw: p.facing, scale: 1.25 });
          F.motes(kc, F.at(pos, 2.0), { linger: true, n: 2, col: ['#b88aff', '#d8b8ff'], r: .12, h: .05, life: life + .2, size: .07, rate: .2 });
          F.disc(kc, pos, { linger: true, r: .6, col: COL.erebusDk, op: .5, life: life + .4, grow: .05 });
          shades.push({ pos: () => pos, ent });
        }
      });
      c.at(hf, 'hit', () => {
        const foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: c.e.range || 10, cap: Math.min(4, c.e.cap || 6) });
        ctx.sound('impact');
        shades.forEach((s, i) => {
          const f = foes[i]; if (!alive(f)) return;
          const at = s.pos();
          c.core.strike(c, f, per(c), { phase: 'hit', from: at });
          F.ribbon(c, F.at(at, 1.3), chest(f, .6), { w: .16, col: COL.erebus, life: .3, grow: .12 });
          F.arc(c, { at: f.pos, yaw: yawTo(at, f.pos), r: 1.1, w: .24, tilt: i % 2 ? .8 : -.8, col: COL.erebus, hot: COL.white, life: .25 });
        });
        if (c.remote) { c.finish(c.t + life); return; } // (their shades stand for their whole length on their page; here, the ghosts alone)
        const L = sideCast(c, life + .2); $(c).startLegion(L, shades, life);
        $(c).legion.onEnd = () => { for (const s of shades) if (s.ent && !s.ent.dead) s.ent.life = s.ent.t + .4; };
      });
      return { end: c.end + .1 };
    } },
    rog4_mob: { run(c, ctx, hf) { // Shade Swap: she trades places with her newest shade; with none, a blink that leaves one
      const p = c.p;
      c.at(hf, 'launch', () => {
        const from = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, live = $(c).liveShades(), sh = live[live.length - 1] || null;
        F.glint(c, F.at(from, 1), { col: '#b88aff', size: .8 }); F.ghost(c, p.rig, { col: COL.violet, op: .45, life: .3 });
        p.inv = Math.max(p.inv || 0, .3);
        if (sh) {
          const to = { ...sh.pos }; tp(p, to.x, to.z);
          sh.pos = from; if (sh.ent?.obj) sh.ent.obj.position.set(from.x, from.y, from.z);
        } else { const a = ahead(p, c.e.range || 12); go(p, a.x, a.z); $(c).addShade(c, from, p.facing); }
        F.ribbon(c, F.at(from, 1), F.at(p.pos, 1), { w: .12, col: COL.violet, life: .22 });
        F.glint(c, F.at(p.pos, 1), { col: '#b88aff', size: .8 });
        ctx.sound('impact');
      });
      return { end: c.end };
    } },

    // ======================================================== JOB 5 · Hand of Hermes
    rog5_caduceus: { look: () => ({
      impact(c, h, ctr, foes, i) { // two crossing cuts, gold and white like the caduceus' serpents; a gold mote comes home
        const s = i ? -1 : 1;
        slash(c, { a0: -1 * s, a1: 1 * s, tilt: .8 * s, r: 1.35, w: .2, col: COL.gold, hot: COL.goldHi });
        slash(c, { a0: -1 * s, a1: 1 * s, tilt: .8 * s, r: 1.12, w: .14, col: '#f0f0ff', hot: COL.white, life: .28 });
        for (const f of foes) { F.glint(c, chest(f, .6)(), { col: COL.goldHi, size: .55 }); if (i) F.travel(c, chest(f, .6), () => F.at(c.p.pos, 1.1), { col: COL.goldHi, life: .5, size: .32, arc: .6 }); }
      } }) },
    rog5_coup: { look: (ctx, c) => {
      c.rog.mul = (e) => (1 + .45 * clamp((1 - e.hp / Math.max(1, e.maxHp)) / .75, 0, 1)) / 1.45; // (more the more the foe has lost)
      return {
        impact(c, h, ctr, foes) { // a gold thrust with feather sparks; a coin burst on a kill
          for (const f of foes) {
            stab(c, f, { col: COL.gold, glint: COL.goldHi, size: .9, w: .14, past: 1.2 });
            F.sparks(c, chest(f, .6), { n: 7, col: [COL.goldHi, COL.white], speed: 2.6, gravity: 1.2, drag: 2, size: .08, life: .6 });
            if (f.dead) { F.glyph(c, chest(f, .8), 'coin', { size: .5, life: .7, rise: .9 }); F.sparks(c, chest(f, .7), { n: 12, col: [COL.gold, COL.goldHi], speed: 3.6, size: .1 }); F.ring(c, f.pos, { r0: .3, r1: 2, col: COL.gold, op: .6, life: .45 }); }
          }
        },
      };
    } },
    rog5_lethe: { look: () => ({
      launch(c, from, dir) { return dagger(c, from, dir, { w: .07, h: .46, blade: '#eef4ff', grip: '#7a8aa8', guard: '#b8c8e0', trail: '#cfe4ff', tw: .045 }); },
      contact(c, pos, hitF) { // a misty water ripple
        F.ring(c, hitF ? hitF.pos : pos, { r0: .2, r1: 1.3, col: '#bfe0ff', op: .55, life: .5 });
        F.drops(c, pos, { n: 5, col: ['#cfe8ff', '#9ac8f0'], speed: 1.8 });
        F.puff(c, pos, { n: 3, col: ['#bfd8f0', '#9ab8d8'], r: .2, h: .2, rise: .3, life: .6, size: .6 });
      },
    }) },
    rog5_barrage: { look: () => ({
      launch(c, from, dir, i) { // six winged daggers that curve in on the target from either side
        const ent = dagger(c, from, dir, { wings: true, trail: COL.goldHi, tw: .05, w: .12, h: .44 });
        (c._bar ||= [])[i] = { ent, side: (i % 2 ? 1 : -1) * (.7 + (i >> 1) * .35), from: { ...from }, L: c.markTgt ? Math.max(1, flat(from, c.markTgt.pos)) : c.e.range || 14 };
        return ent;
      },
      fly(c, pos, dir, i) {
        const B = c._bar?.[i]; if (!B || B.ent.dead) return;
        const u = clamp(flat(B.from, pos) / B.L, 0, 1), off = sin(u * Math.PI) * B.side;
        B.ent.obj.position.x += dir.z * off; B.ent.obj.position.z -= dir.x * off; B.ent.obj.position.y += sin(u * Math.PI) * .35;
      },
      contact(c, pos, hitF, wall, i) {
        F.glint(c, pos, { col: COL.goldHi, size: i === 5 ? .9 : .5 });
        F.sparks(c, pos, { n: 3, col: ['#fff2c0', COL.white], speed: 1, up: .3, gravity: .8, drag: 1.4, size: .08, life: .8 });
      },
    }) },
    rog5_theft: { look: () => ({
      impact(c, h, ctr, foes, i) { // each strike snatches: gold motes from the foe into her, +4% power a stack (5 at most)
        slash(c, { a0: i % 2 ? 1 : -1, a1: i % 2 ? -.8 : .8, tilt: i % 2 ? -.6 : .6, r: 1.2, w: .22, col: COL.silver, hot: COL.goldHi });
        for (const f of foes) for (let k = 0; k < 2; k++) F.travel(c, chest(f, .55 + k * .15), () => F.at(c.p.pos, 1.1), { col: COL.gold, life: .45 + k * .1, size: .28, arc: .5 + k * .3 });
        if (foes.length && !c.remote) c.at(c.t + .02, null, () => steal(c));
        F.glint(c, hand(c.p), { col: COL.goldHi, size: .3 + .1 * ($(c).theft?.n || 0) });
      } }) },
    rog5_storm: { look: () => ({
      zone(c, ctr, life) { F.orbit(c, () => c.p.pos, { n: 6, blade: [], r: 1.7, speed: 5.5, y: 1, tiltY: .12, life: life + .3, grow: .3 }); },
      impact(c, h, ctr, foes, i) { // gust lines round her, cut sparks on the foes
        const p = c.p; F.arc(c, { at: p.pos, yaw: p.facing + i * 1.7, a0: -1.4, a1: 1.4, r: 2.3, w: .12, col: '#c8d0e8', hot: COL.white, life: .3, y: .9 });
        for (const f of foes.slice(0, 4)) { F.sparks(c, chest(f, .6), { n: 2, speed: 2, size: .07, life: .3 }); F.glint(c, chest(f, .6)(), { col: COL.silver, size: .4 }); }
      },
    }) },
    rog5_dilation: { look: () => ({
      impact(c, h, ctr, foes) { // a gold thread to the foe; sand falls slowly over it under the hourglass
        const dur = Math.max(1, c.rec.duration || 5);
        for (const f of foes) {
          F.ribbon(c, () => hand(c.p), chest(f, .6), { w: .045, col: COL.gold, life: .9, hold: true });
          F.motes(c, F.headOf(f, .2), { linger: true, n: 8, col: [COL.gold, COL.goldHi], r: .45, h: -1.5, fall: true, life: dur, size: .06, rate: .22 });
          F.glint(c, chest(f, .6)(), { col: COL.goldHi, size: .5 });
        }
      } }) },
    rog5_hermes: { look: () => ({
      buff(c) { // small gold wings at her heels; speed streaks behind her while she moves
        const p = c.p, dur = Math.max(1, c.rec.duration || 10), B = F.budget(c), kc = kit0(c);
        for (const s of [-1, 1]) F.glyph(kc, () => ({ x: p.pos.x + cos(p.facing) * .14 * s - sin(p.facing) * .12, y: p.pos.y + .14, z: p.pos.z - sin(p.facing) * .14 * s - cos(p.facing) * .12 }), 'wing', { linger: true, size: .3, life: dur, add: true, op: .9, rot: s > 0 ? 0 : Math.PI });
        let last = { x: p.pos.x, z: p.pos.z }, acc = 0;
        c.kit.raw.add(null, dur, (e, k, dt) => {
          if (p.dead) return false;
          const d = Math.hypot(p.pos.x - last.x, p.pos.z - last.z); acc -= dt;
          if (d > .9 && acc <= 0 && B.used < B.max - 2) { acc = .15; const a = Math.atan2(p.pos.x - last.x, p.pos.z - last.z), y = .5 + Math.random() * .7; F.ribbon(kc, { x: p.pos.x - sin(a) * 1.6, y: p.pos.y + y, z: p.pos.z - cos(a) * 1.6 }, { x: p.pos.x - sin(a) * .3, y: p.pos.y + y, z: p.pos.z - cos(a) * .3 }, { linger: true, w: .05, col: COL.goldHi, life: .25 }); last = { x: p.pos.x, z: p.pos.z }; }
          else if (d > 2) last = { x: p.pos.x, z: p.pos.z };
        });
        F.sparks(c, F.at(p.pos, .2), { n: 8, col: [COL.gold, COL.goldHi], speed: 2, up: .4, size: .08 });
        F.ring(c, p.pos, { r0: .5, r1: c.rec.range_and_area.radius_m || 10, col: COL.gold, op: .35, life: .6 });
      },
      zone() {},
    }) },
    rog5_ult: { run(c, ctx, hf) { // Void of Erebus: a black slit; the foe is pulled into the void with her; three cuts; they fall out
      const p = c.p, T3 = per(c); let f = null, ctr = null;
      c.at(.05, 'windup', () => { f = pickFoe(c, (c.e.range || 6) + .5); F.glyph(c, () => F.at(ahead(p, .9), 1.3), 'slit', { size: 1.8, life: hf - .05, fadeAt: .9 }); });
      c.at(Math.max(.05, hf - .1), 'launch', () => {
        if (!alive(f)) return;
        const a = yawTo(f.pos, p.pos), d = Math.max(0, flat(p.pos, f.pos) - 1); go(p, p.pos.x - sin(a) * d, p.pos.z - cos(a) * d); face(p, f);
        ctr = { x: (p.pos.x + f.pos.x) / 2, y: p.pos.y + 1.0, z: (p.pos.z + f.pos.z) / 2 };
        F.dome(c, ctr, { sphere: true, r: 2.2, col: '#030106', op: .94, life: 1.15, grow: .18, fadeAt: .88, order: 10 });
        F.ring(c, ctr, { r0: 2.6, r1: 2.2, col: COL.violet, op: .5, life: .4 });
      });
      for (let i = 0; i < 3; i++) c.at(hf + i * .3, 'hit', () => {
        if (i === 0) ctx.sound('impact');
        if (!alive(f) || !ctr) return;
        c.core.strike(c, f, T3, { phase: 'hit' });
        if (i === 0) ctx.applyStatuses([f]);
        F.arc(c, { at: { x: ctr.x, y: ctr.y - 1, z: ctr.z }, yaw: Math.random() * TAU, a0: -1.3, a1: 1.3, r: 2.25, w: .1, tilt: (Math.random() - .5) * 2.6, pitch: (Math.random() - .5) * .8, col: COL.white, hot: COL.white, life: .3, y: 1 });
      });
      c.at(hf + .95, 'impact', () => { // they fall out: void shards, and she lands behind it
        if (!ctr) return;
        F.sparks(c, ctr, { n: 16, col: ['#3a2a52', '#8a7aa8', COL.white], speed: 5, up: .6, gravity: 5, size: .11, life: .7 });
        F.ring(c, F.at(ctr, -1), { r0: .5, r1: 3, col: COL.violet, op: .55, life: .5 });
        if (alive(f)) { const a = yawTo(p.pos, f.pos); tp(p, f.pos.x + sin(a) * 1.2, f.pos.z + cos(a) * 1.2); face(p, f); }
      });
      return { end: Math.max(c.end, hf + 1.1) };
    } },
    rog5_mob: { run(c, ctx, hf) { // Courier's Recall: a gold caduceus sigil where she stood; a blink; recast within 8 s: back to it
      const p = c.p;
      c.at(hf, 'launch', () => {
        const from = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, kc = kit0(c);
        const sig = F.decal(kc, from, 'caduceus', { linger: true, size: 1.3, op: .9, life: 8, add: true, spin: .2, pulse: 3 });
        F.glint(c, F.at(from, 1), { col: COL.gold, size: .8 }); F.ghost(c, p.rig, { col: COL.gold, op: .4, life: .3, add: true });
        p.inv = Math.max(p.inv || 0, .3);
        const a = ahead(p, c.e.range || 12); go(p, a.x, a.z);
        F.ribbon(c, F.at(from, 1), F.at(p.pos, 1), { w: .08, col: COL.gold, life: .2 }); F.glint(c, F.at(p.pos, 1), { col: COL.goldHi, size: .8 });
        ctx.sound('impact');
        if (!c.remote) recastWindow(c.id, 8, () => {
          const c2 = posePlay(c.id); const k2 = c2 || c, at = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          F.ghost(k2, p.rig, { col: COL.gold, op: .4, life: .3, add: true }); tp(p, from.x, from.z);
          F.ribbon(k2, F.at(at, 1), F.at(p.pos, 1), { w: .08, col: COL.gold, life: .22 }); F.glint(k2, F.at(p.pos, 1), { col: COL.goldHi, size: 1 });
          if (sig && !sig.dead) sig.life = sig.t + .3;
          $(c).sound('sv2rog_rog5_mob_back');
        });
      });
      return { end: c.end };
    } },
  };

  // Theft from the Gods: a stack of stolen strength (+4% power each, 5 at most, 8 s, a new steal refreshes it)
  function steal(c) {
    const H = g.hero, fx = g.skillFx; if (!H || !fx) return;
    const t = now(), cur = S.theft && S.theft.until > t ? S.theft.n : 0, n = Math.min(5, cur + 1), dur = 8;
    S.theft = { n, until: t + dur };
    const base = H.stats.power - (H.temp?.power || 0);
    bless(g, 'v2:rog5_theft', { power: .04 * n * base }, dur, c.color, null);
    const b = fx.buffs?.find((x) => x.id === 'v2:rog5_theft'); if (b) { b.skill = 'rog5_theft'; b.dur = dur; b.v2 = true; }
    api.store.remove('rog5_theft');
    const txt = `+${4 * n}% power`;
    api.store.add('rog5_theft', { name: c.rec?.name, desc: { he: `+${4 * n}% עוצמה`, en: txt, es: `+${4 * n}% poder` }, dur, vis: 'fury_flames', stat: 'power', stacks: n, max: 5, skill: 'rog5_theft' });
  }

  // ---------------------------------------------------------------- the overrides
  const out = new Map();
  for (const [id, sp] of Object.entries(SPEC)) {
    // cast and impact are sound names, so other players hear them too (net.js replays names, never a pack's function)
    const cue = (k) => () => S.sound(cueName(id, k));
    // a dash carries her: its cast ends with her pose (a roll or the pose's end cuts it), so its end cue plays on arrival
    const rec = api.catalog?.skill(id), dash = !sp.run && ['dash', 'blink'].includes(rec?.range_and_area?.shape);
    const o = { pose: poseKey(id), sfx: { cast: cueName(id, 'cast'), impact: cueName(id, 'impact'), end: sp.sfxEnd === false || dash ? () => {} : cue('end') } };
    const prep = (c) => { c.rog = c.rog || {}; F.budget(c); };
    // a run moves her itself (a blink, a teleport): it is not cut when her pose ends (Cast.carry), only by her next skill
    // a run is the whole cast (damage included): other players see it through its remote twin, the same run on net.js's
    // sandboxed core (strike, cc, statuses, buffs do nothing there) with her state swapped for the stand-in ($ above)
    if (sp.run) o.remote = (c, ctx) => { prep(c); c.carry = false; const r = sp.run(c, ctx, c.e.hitAt) || {}; c.finish(Math.max(c.end, r.end || 0)); return c; };
    if (sp.run) o.run = (c, ctx) => { prep(c); c.carry = false; const hf = c.e.hitAt; const r = sp.run(c, ctx, hf) || {}; const end = Math.max(c.end, r.end || 0); c.at(Math.max(hf + .05, end - .02), null, () => ctx.sound('end')); c.finish(end); return c; };
    else o.look = (ctx) => {
      const c = ctx.cast; prep(c); const hk = { ...BASE(ctx), ...(sp.look ? sp.look(ctx, c) || {} : {}) };
      if (dash) { const d0 = hk.dashEnd; hk.dashEnd = (cc, pos, ...a) => { d0?.(cc, pos, ...a); if (!cc._endCue && !cc.remote) { cc._endCue = true; S.sound(cueName(id, 'end')); } }; }
      return hk;
    };
    out.set(id, o);
  }
  return { specs: out, SPEC };
}
