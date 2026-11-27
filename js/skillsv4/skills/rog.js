// ROGUE: the behaviour of the 32 reworked skills (Roy 26.11, "Rogue Skills"). ONLINE ONLY.
// Every number is ../rog/rog_data.js's (the one table); this file is what each skill DOES and how it looks, in the warrior's and the
// archer's way (./wa_war.js): the runner (skillstd.js runStd), the core (skillcore.js), the looks (../vfx.js, glow.js: the one
// shared particle draw; a model or a decal only where said). An effect that outlives its cast runs on ../wa/prims.js persist (a
// fixed gameplay clock, ended with its time, her death or a change of realm); the rules that touch her blows and her guard are
// ../rog/runtime.js's (g.sv4rog). c.remote = another player's cast replayed here (net.js): looks only, no state.
// The passives (Fleet Footed, Fortune Thief, Grave Pilferer, Thread Seeker, Cheat Death): registered, never cast; their rules ../rog/runtime.js.
// Shadow Leap is Shade Slip (./b05.js), its run and its sounds as they are (Roy: "an existing skill").
// The colours by job: 1 violet shadow and steel, 2 dusk violet and smoke, 3 amethyst and silver, 4 night blue and white-gold,
// 5 the void: purple fire, black sparks.
import * as THREE from '../../three.module.min.js';
import { runStd, SURE_CRIT } from '../../skillstd.js';
import { audio } from '../../audio.js';
import { alive, blockedAt, losClear } from '../../skillcore.js';
import { rrw } from '../rework_rog.js';
import { ROG_SFX } from '../rog/sfx.js';
import { WA_SFX } from '../wa/sfx.js';
import { glowArc, glowBeam, glowBurst, glowSparks, glowSmoke, groundLight, glowRing, glowDot, glowStreak, mote, litPal } from '../vfx.js';
import { voxelGeometry } from '../../skillkit.js';
import { hitR } from '../../hitbox.js';
import { t } from '../../i18n.js';
import { ROG_TX, RID } from '../rog/runtime.js';
import { persist, every, ghost, isBoss, slide, ringMotes, column, chest, gy, flat, rnd } from '../wa/prims.js';
import B05 from './b05.js';

const PI = Math.PI, TAU = PI * 2;
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const E = (spec) => rrw(spec).e, X = (spec) => rrw(spec).x;
const NOW = (g) => g.skillFx?.now?.() ?? g.time ?? 0;
const mid = (e, y = 1.1) => ({ x: e.pos.x, y: e.pos.y + y, z: e.pos.z });
const ahead = (p, f, d, y = 0) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const STEEL = '#e4e8f4', VIOLET = '#9a6aff', DUSK = '#c070ff', AMETHYST = '#b050ff', NIGHT = '#5a7aff', WGOLD = '#fff0b8', VENOM = '#7fe04a', AZURE = '#4ab8ff', INK = '#140a20';
// the struck foes' flash (a critical blow: a bigger white flare)
const hitFx = (c, foes, color = STEEL, crit = false) => { for (const e of foes) { glowDot(c, mid(e), { color: crit ? '#fff4ff' : color, size: crit ? 2 : 1.2, life: crit ? .32 : .22, flare: true, e: crit ? 1.8 : 1.3 }); if (crit) glowSparks(c, mid(e), { color: '#e0b0ff', n: 8, speed: 6 }); } };
// a dagger cut: an arc of light at her chest, its own sound (one sound a contact: Roy's)
const cut = (c, f, o = {}) => { const p = c.p; glowArc(c, chest(p, f, .15, o.y ?? 1.05), f, { r0: .35, r1: o.r ?? 2.4, span: o.span ?? 1.8, roll: o.roll ?? 0, color: o.color || STEEL, head: .08, tail: 1, life: .3, n: 8, light: false, thick: o.thick ?? .8 }); play(o.snd || 'rog_cut', o.vol ?? .85); };
// her walk to a point through the world's collision (half a metre a step), stopping at a wall: the distance walked
function stepTo(p, x, z) {
  const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < .05) return 0;
  let went = 0; while (went < d - 1e-6) { const s = Math.min(.5, d - went); if (p.moveBy(dx / d * s, dz / d * s) === false) break; went += s; }
  return went;
}
// her figure out of the world for a moment (Eightfold Phantom, Behind the Veil): restored however the cast ends
const hideHer = (p, on) => { if (p?.rig?.root) p.rig.root.visible = !on; };
// the foe nearest her (in sight, within r; ahead first when `ahead` is given: a half-angle)
function nearestFoe(c, r, arc = null) {
  const p = c.p, g = c.g; let best = null, bd = 1e9, bestA = null, bdA = 1e9;
  for (const e of g.enemies || []) { if (!alive(e) || e.peaceful) continue; const d = flat(e.pos, p.pos) - hitR(e); if (d > r || !losClear(g, p.pos, e.pos)) continue;
    if (d < bd) { bd = d; best = e; }
    if (arc != null) { let a = Math.abs(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - p.facing) % TAU; if (a > PI) a = TAU - a; if (a <= arc && d < bdA) { bdA = d; bestA = e; } } }
  return bestA || best;
}
// the far side of a foe from her: where she lands behind it (a spot she can stand on, else null)
function behind(g, p, e, k = .9) {
  const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, r = (e.radius || .5) + k, x = e.pos.x + dx / d * r, z = e.pos.z + dz / d * r;
  return blockedAt(g, x, z) ? null : { x, z };
}
const timed = (c, key, dur, color, bonus = {}) => c.g.sv4rog?.timed(key, c.id, bonus, dur, color);

// ------------------------------------------------------------------------------------------------ the shades (Seven Shades)
// ONE instanced model for all seven (one draw), a hooded shadow seen face on (billboard), made once and reused
const SHADE = [
  '...KKK...',
  '..KHHHK..',
  '.KHDDDHK.',
  '.KDEDEDK.',
  '.KDDDDDK.',
  '..KDDDK..',
  '.KHHDHHK.',
  'KHDDDDDHK',
  'KDDHDHDDK',
  'KDDDDDDDK',
  '.KDDDDDK.',
  '.KDDDDDK.',
  '.KDD.DDK.',
  '.KD...DK.',
  '.KK...KK.',
];
const SHADE_PAL = { K: '#0a0614', H: '#5a3a9a', D: '#1e1232', E: '#e8c8ff' };
let SHADES = null;
function shadeMesh(n) {
  if (SHADES && !SHADES.parent) return SHADES;
  if (SHADES) return null; // (one set of shades at a time: the last cast's are ended first)
  const geo = voxelGeometry(SHADE, litPal(SHADE_PAL), .11, 1);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .9, depthWrite: false, fog: false, side: THREE.DoubleSide });
  mat.userData.own = false; SHADES = new THREE.InstancedMesh(geo, mat, n); SHADES.frustumCulled = false; SHADES.renderOrder = 8; SHADES.userData.mats = [mat];
  return SHADES;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

export default {
  // ================================================================================================ job 1
  // ---- ROG-01-01 Twin Cut: two separate weapon contacts, two cut sounds
  'SKL-081': { e: E('ROG-01-01'), sfx: { ...ROG_SFX, ...WA_SFX },
    run(c) { const p = c.p;
      runStd(c, { impact: (c2, h, ctr, foes, i) => { cut(c, p.facing, { roll: i ? -.7 : .7, snd: i ? 'rog_cut2' : 'rog_cut' }); hitFx(c, foes, STEEL); } }); } },
  // ---- ROG-01-02 Venom Flask: a flask thrown on the ground, a poison puddle: 4 light ticks on a few monsters
  'SKL-242': { e: E('ROG-01-02'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-01-02'), P = c.aimPoint(x.range); play('rog_throw', .8);
      c.at(.18, null, () => { const a = chest(p, p.facing, .4, 1.3); glowBeam(c, a, { x: P.x, y: (P.y ?? p.pos.y) + .3, z: P.z }, { w: .18, color: VENOM, life: .2, light: false }); });
      c.at(.38, 'launch', () => {
        P.y = gy(g, P.x, P.z, p.pos.y); play('rog_flask', .9); play('rog_hiss', .5);
        glowBurst(c, { x: P.x, y: P.y + .3, z: P.z }, { color: VENOM, size: 1.1, r: x.r, n: 10, light: false });
        c.kit.raw.groundMark(P, { kind: 'venom', r: x.r, color: '#6ad040', life: x.ticks * x.every + .5 });
        if (c.remote) return;
        const G = ghost(c), R = g.sv4rog;
        persist(g, x.ticks * x.every + .2, (st, dt) => {
          if ((st.b = (st.b || 0) + dt) > .1) { st.b = 0; const a = Math.random() * TAU, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .1, P.z + Math.cos(a) * d, VENOM, .26, .7, 1, 1, 0, .9, 0); }
          return every(st, dt, x.every, x.ticks, () => { if (R) R.noEcho = (R.noEcho || 0) + 1; try { for (const e of G.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: x.cap, los: false })) G.core.strike(G, e, x.tickBeu, { phase: 'tick', from: P, knock: 0 }); } finally { if (R) R.noEcho--; } });
        });
      });
      c.finish(E('ROG-01-02').dur); } },
  // ---- ROG-01-03 Blood Siphon: one light cut that steals life: half the damage it really dealt, 8% of her max HP at most
  'SKL-243': { e: E('ROG-01-03'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-01-03'), e0 = c.e; play('rog_cut', .8);
      c.at(e0.hits[0].at, 'impact', () => {
        cut(c, p.facing, { color: '#ff5a6a', snd: 'rog_cut2', vol: .5 });
        const foes = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: e0.range, arc: e0.arc, cap: 1, los: true });
        for (const e of foes) {
          const hp0 = e.hp; c.core.strike(c, e, e0.hits[0].beu, { phase: 'hit' }); hitFx(c, [e], '#ff5a6a');
          const dealt = Math.max(0, hp0 - Math.max(0, e.hp)), H = g.hero; if (c.remote || !H || !(dealt > 0)) continue;
          const heal = Math.min(dealt * x.leech, H.maxHp * x.cap); p.hp = Math.min(H.maxHp, p.hp + heal); g.floatAt?.(p.pos, '+' + Math.round(heal), 'heal', 2.4);
          const a = mid(e), b = chest(p, 0, 0, 1); for (let i = 0; i < 6; i++) mote(g, a.x, a.y, a.z, '#ff3a4a', .28, .35, 1, 1.4, (b.x - a.x) / .35, (b.y - a.y) / .35, (b.z - a.z) / .35, .1);
        }
      });
      c.finish(e0.dur); } },
  // ---- ROG-01-04 Haste: movement speed +20%, 12 s
  'SKL-083': { e: E('ROG-01-04'),
    run(c) { const p = c.p, g = c.g; play('wa_wind', .6);
      runStd(c, { buff() { glowRing(c, p.pos, { color: '#9af0b0', r: 1.8, life: .4 }); for (let i = 0; i < 10; i++) { const a = i * TAU / 10; mote(g, p.pos.x + Math.sin(a) * .5, p.pos.y + .15, p.pos.z + Math.cos(a) * .5, '#bfffd0', .26, .5, 2, 1.2, -Math.sin(p.facing) * 3, .4, -Math.cos(p.facing) * 3, .12); } } }); } },
  // ---- ROG-01-05 Feint of Nyx: an ordinary-looking blow; the monster's next attack misses
  'SKL-244': { e: E('ROG-01-05'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-01-05');
      runStd(c, { impact: (c2, h, ctr, foes) => { cut(c, p.facing, { color: '#c8b8ff', roll: -.4 }); hitFx(c, foes, '#c8b8ff');
        for (const e of foes) { if (!c.remote) e._rogFeint = NOW(g) + x.dur; const P = mid(e, (e.T?.height || 1.8) + .3); ringMotes(g, P, .35, 8, VIOLET, .2, .5, 0, 0, 1, 1.2); } } }); } },
  // ---- ROG-01-06 Mark of the Quarry: a random monster nearby is marked for 10 s: she deals it x1.3 (one mark at a time)
  'SKL-245': { e: E('ROG-01-06'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-01-06'); play('rog_mark', .8);
      c.at(.25, 'launch', () => {
        const pool = (g.enemies || []).filter((e) => alive(e) && !e.peaceful && flat(e.pos, p.pos) - hitR(e) <= x.r && losClear(g, p.pos, e.pos));
        glowRing(c, p.pos, { color: '#ff6a8a', r: 2, life: .35 });
        if (!pool.length) { if (!c.remote) g.floatAt?.(p.pos, t(ROG_TX.noFoe), 'miss', 2.6); return; }
        const e = pool[Math.min(pool.length - 1, Math.floor(rnd(g) * pool.length))]; c.core.emit('cc', { cast: c, e, k: 'mark' });
        glowBeam(c, chest(p, p.facing, .3, 1.4), mid(e, 1.4), { w: .12, color: '#ff6a8a', life: .25, light: false });
        if (c.remote) return;
        const R = g.sv4rog; if (R?.mark?.e) R.mark.e._rogMark = 0;
        if (R) R.mark = { e, until: NOW(g) + x.dur, mul: x.mul }; e._rogMark = 1; g.floatAt?.(e.pos, t(ROG_TX.marked), 'exp', (e.T?.height || 1.8) + .5);
        persist(g, x.dur, (st, dt) => {
          if (!alive(e) || R?.mark?.e !== e) return false;
          if ((st.b = (st.b || 0) + dt) > .12) { st.b = 0; const P = mid(e, (e.T?.height || 1.8) + .45); ringMotes(g, P, .32, 6, '#ff6a8a', .18, .16, 0, st.t * 3, 2, 1.3); mote(g, P.x, P.y, P.z, '#fff0f4', .26, .16, 4, 1.4); }
        });
      });
      c.finish(E('ROG-01-06').dur); } },
  // ---- ROG-01-08 Azure Breath: blue fire spat ahead, up to 3 monsters, 3 ticks
  'SKL-247': { e: E('ROG-01-08'),
    run(c) { const p = c.p, g = c.g; play('rog_breath', .9);
      runStd(c, { impact: (c2, h, ctr, foes) => {
        const f = p.facing, o = chest(p, f, .45, 1.45);
        for (let i = 0; i < 14; i++) { const a = f + (Math.random() - .5) * 1, s = 9 + Math.random() * 4; mote(g, o.x, o.y, o.z, i % 3 ? AZURE : '#d8f4ff', .3 + Math.random() * .25, .4, 1, 1.4, Math.sin(a) * s, -.6 + Math.random(), Math.cos(a) * s, .08); }
        hitFx(c, foes, AZURE); } }); } },
  // ---- the passives: registered (the skills window, the trainer), never cast, never on the bar; what they do is ../rog/runtime.js
  'SKL-246': { e: E('ROG-01-07'), run() {} }, 'SKL-252': { e: E('ROG-02-06'), run() {} }, 'SKL-257': { e: E('ROG-03-03'), run() {} },
  'SKL-264': { e: E('ROG-04-02'), run() {} }, 'SKL-269': { e: E('ROG-05-01'), run() {} },
  // ================================================================================================ job 2
  // ---- ROG-02-01 Veil of Smoke: a see-through smoke ring that walks with her; for 10 s no monster blow lands
  'SKL-248': { e: E('ROG-02-01'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-02-01'); play('rog_smoke', .9);
      c.at(.3, 'launch', () => { glowSmoke(c, p.pos, { color: '#8a8498', warm: '#5a5468', r: x.r * .6, n: 8, life: 1.2, force: true }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { veil: 1 } });
        if (c.remote) return;
        const R = g.sv4rog; if (R) R.veil = NOW(g) + x.dur; timed(c, 'veil', x.dur, '#a8a0b8');
        persist(g, x.dur, (st, dt) => { if (!(R?.veil > NOW(g))) return false;
          if ((st.b = (st.b || 0) + dt) > .09) { st.b = 0; const a = Math.random() * TAU, d = x.r * (.55 + Math.random() * .45); mote(g, p.pos.x + Math.sin(a) * d, p.pos.y + .2 + Math.random() * 1.6, p.pos.z + Math.cos(a) * d, Math.random() < .5 ? '#5a5668' : '#8a849a', .7 + Math.random() * .4, .9, 3, .5, 0, .35, 0); }
        });
      });
      c.finish(E('ROG-02-01').dur); } },
  // ---- ROG-02-02 Triple Sever: three cuts, three sounds, every one critical
  'SKL-249': { e: E('ROG-02-02'),
    run(c) { const p = c.p;
      runStd(c, { impact: (c2, h, ctr, foes, i) => { cut(c, p.facing, { roll: [.8, -.8, 0][i] || 0, color: i === 2 ? '#fff4ff' : DUSK, snd: i % 2 ? 'rog_cut2' : 'rog_cut', r: 2.6 }); hitFx(c, foes, DUSK, true); if (foes.length && i === 2) c.g.shake?.(.12); } }); } },
  // ---- ROG-02-03 Viper Edge: poison on her blade for 30 s: every blow that lands poisons for 5 s
  'SKL-250': { e: E('ROG-02-03'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-02-03'); play('rog_poison', .9);
      c.at(.3, 'launch', () => { glowBurst(c, chest(p, p.facing, .4, 1.1), { color: VENOM, size: .9, r: 1.2, n: 8, light: false }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { viper: 1 } });
        if (c.remote) return;
        const R = g.sv4rog; if (R) R.viper = { until: NOW(g) + x.dur, G: ghost(c), spec: x.poison }; timed(c, 'viper', x.dur, VENOM);
        persist(g, x.dur, (st, dt) => { if (!R?.viper || R.viper.until <= NOW(g)) return false;
          if ((st.b = (st.b || 0) + dt) > .18) { st.b = 0; const P = chest(p, p.facing + .9, .35, .95); mote(g, P.x, P.y, P.z, VENOM, .2, .45, 1, 1.2, 0, -1.4, 0); }
        });
      });
      c.finish(E('ROG-02-03').dur); } },
  // ---- ROG-02-04 Shadow Leap: Shade Slip as it is (b05.js)
  'SKL-088': { e: E('ROG-02-04'), run: B05['SKL-088'].run, sfx: B05['SKL-088'].sfx },
  // ---- ROG-02-05 Unseen Step: 15 s no other player sees her; she sees herself at 70%
  'SKL-251': { e: E('ROG-02-05'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-02-05'); play('rog_vanish', .9);
      c.at(.25, 'launch', () => { glowSmoke(c, p.pos, { color: '#4a3a6a', warm: '#2a1a44', r: .7, n: 6, life: .8, force: true }); ringMotes(g, p.pos, .8, 12, VIOLET, .26, .4, .4, 0, 1, 1.2);
        c.core.emit('buff', { cast: c, dur: x.dur, bonus: { unseen: 1 } });
        if (c.remote) return; const R = g.sv4rog; if (R) R.unseen = NOW(g) + x.dur; timed(c, 'unseen', x.dur, '#8a7ac8'); });
      c.finish(E('ROG-02-05').dur); } },
  // ---- ROG-02-07 Returning Fang: the dagger thrown at a monster in an arrow's range, back to her hand (a look: it never leaves it)
  'SKL-253': { e: E('ROG-02-07'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-02-07'), e0 = c.e; play('rog_throw', .9);
      c.at(e0.hits[0].at, 'launch', () => {
        const o = c.origin, f = o.f, tgt = c.core.targets({ kind: 'line', x: o.x, z: o.z, f, len: e0.range, w: e0.width, cap: 1, los: { x: o.x, z: o.z } })[0] || null;
        const from = chest(p, f, .4, 1.2), to = tgt ? mid(tgt) : ahead(p, f, e0.range, 1.2), d = Math.hypot(to.x - from.x, to.z - from.z), T = Math.max(.08, d / x.speed);
        glowStreak(c, from, f, { len: d, life: T, color: STEEL, size: .14 }); glowBeam(c, from, to, { w: .1, color: '#c8d0ff', life: T + .05, light: false });
        c.at(e0.hits[0].at + T, 'impact', () => {
          if (tgt && alive(tgt)) { c.core.strike(c, tgt, e0.hits[0].beu, { phase: 'hit', from }); hitFx(c, [tgt], STEEL); play('wa_hit', .7); } else play('wa_thud', .4);
          glowStreak(c, to, Math.atan2(from.x - to.x, from.z - to.z), { len: d, life: T, color: '#c8d0ff', size: .1 }); });
        c.at(e0.hits[0].at + 2 * T, null, () => { glowDot(c, chest(p, p.facing, .3, 1.1), { color: STEEL, size: .6, life: .14, flare: true }); play('rog_cut2', .4); });
        c.finish(e0.hits[0].at + 2 * T + .1);
      });
      c.finish(e0.dur + 1); } },
  // ---- ROG-02-08 Eightfold Phantom (ULTIMATE): she vanishes and cuts between up to 8 monsters one after another
  'SKL-254': { e: E('ROG-02-08'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-02-08'), e0 = c.e, beu = e0.hits[0].beu; play('rog_vanish', 1);
      c.at(.1, null, () => { glowSmoke(c, p.pos, { color: '#2a1a44', warm: '#140a24', r: .8, n: 8, life: .9, force: true }); glowRing(c, p.pos, { color: NIGHT, r: 2.2, life: .35 }); });
      c.at(x.first - .02, 'launch', () => {
        // the order: from her, each next one the nearest to the last (a chain of cuts, never back and forth)
        const all = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: 99, los: true }), list = []; let at = p.pos;
        while (list.length < x.n && all.length) { let bi = 0, bd = 1e9; all.forEach((e, i) => { const d = flat(e.pos, at); if (d < bd) { bd = d; bi = i; } }); const e = all.splice(bi, 1)[0]; list.push(e); at = e.pos; }
        const x0 = p.pos.x, z0 = p.pos.z, end = x.first + list.length * x.hop + .12;
        if (!c.remote) { hideHer(p, true); p.inv = Math.max(p.inv || 0, end - x.first + .3);
          persist(g, end - x.first + .25, () => {}, () => { hideHer(p, false); }); }
        list.forEach((e, i) => c.at(x.first + i * x.hop, 'impact', () => {
          if (!alive(e)) return;
          if (!c.remote) { const B = behind(g, p, e, .8); if (B) stepTo(p, B.x, B.z); p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); }
          const P = mid(e), f = Math.atan2(e.pos.x - (c.remote ? x0 : p.pos.x), e.pos.z - (c.remote ? z0 : p.pos.z)) + (i % 2 ? .9 : -.9);
          glowArc(c, P, f, { r0: .3, r1: 2.2, span: 2.4, roll: (i % 2 ? 1 : -1) * .8, color: i % 2 ? '#8ab0ff' : '#e8f0ff', head: .06, tail: .9, life: .26, n: 6, light: false });
          glowBurst(c, P, { color: NIGHT, size: 1.2, r: 1.1, n: 10, speed: 7, light: false, ring: false });
          for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + i; mote(g, P.x, P.y, P.z, k % 2 ? '#1a1440' : '#9ab8ff', .22, .3, 2, 1.3, Math.sin(a) * 6, (Math.random() - .3) * 4, Math.cos(a) * 6, .1); }
          play(i % 2 ? 'rog_cut2' : 'rog_cut', .9); if (i === list.length - 1) play('wa_crit', .7);
          c.core.strike(c, e, beu, { phase: 'phantom', heavy: true, from: P });
        }));
        c.at(end, null, () => { if (!c.remote) { hideHer(p, false); if (blockedAt(g, p.pos.x, p.pos.z)) { p.pos.x = x0; p.pos.z = z0; } }
          glowBurst(c, chest(p, 0, 0, 1), { color: NIGHT, size: 1.6, r: 2.4, n: 14 }); play('rog_appear', 1); if (list.length) g.shake?.(.2); });
        c.finish(end + .2);
      });
      c.finish(e0.dur); } },
  // ================================================================================================ job 3
  // ---- ROG-03-01 Fivefold Rend: five cuts, five sounds, the last the heaviest
  'SKL-255': { e: E('ROG-03-01'),
    run(c) { const p = c.p;
      runStd(c, { impact: (c2, h, ctr, foes, i) => { cut(c, p.facing + [-.3, .3, -.15, .15, 0][i], { roll: [.9, -.9, .5, -.5, 0][i], color: i === 4 ? '#fff4ff' : AMETHYST, snd: i % 2 ? 'rog_cut2' : 'rog_cut', r: i === 4 ? 3.2 : 2.7, thick: i === 4 ? 1.2 : .8 });
        hitFx(c, foes, AMETHYST, false); if (foes.length && i === 4) { c.g.shake?.(.15); glowSparks(c, mid(foes[0]), { color: '#e0c0ff', n: 12, speed: 7 }); } } }); } },
  // ---- ROG-03-02 Haste of the Hunt: her and the party near her, +25% movement speed, 20 s
  'SKL-256': { e: E('ROG-03-02'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-03-02'), b = c.e.buff; play('wa_wind', .8); play('wa_rise', .5);
      runStd(c, { buff() { glowRing(c, p.pos, { color: '#9af0b0', r: x.r, life: .6, w: .05 }); ringMotes(g, p.pos, 1.2, 16, '#bfffd0', .28, .6, .2, 0, 2, 1.3);
        if (!c.remote) g.partyBuff?.send('rog_hunt', { r: x.r, dur: b.dur, color: '#9af0b0', rog: { speed: b.speed } }); } }); } },
  // ---- ROG-03-04 Flank Sigil: up to 6 monsters marked with a circle and an arrow; a blow from the arrow's side is always critical, x1.25
  'SKL-258': { e: E('ROG-03-04'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-03-04'); play('rog_mark', .9);
      c.at(.3, 'launch', () => {
        const foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: x.n, los: true }); glowRing(c, p.pos, { color: DUSK, r: x.r, life: .45, w: .05 });
        for (const e of foes) c.core.emit('cc', { cast: c, e, k: 'flank' });
        c.core.emit('buff', { cast: c, dur: x.dur, bonus: { flank: foes.length } });
        if (c.remote) return;
        const T = NOW(g) + x.dur, R = g.sv4rog; timed(c, 'flank', x.dur, DUSK);
        // the side: toward her as she casts, turned a random quarter (so she has to move round to it)
        for (const e of foes) e._rogFlank = { until: T, a: Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z) + (rnd(g) < .5 ? -1 : 1) * PI / 2, tol: x.tol };
        if (R) R.flank = foes;
        persist(g, x.dur, (st, dt) => {
          if ((st.b = (st.b || 0) + dt) < .14) return; st.b = 0; let any = false;
          for (const e of foes) { const F = e._rogFlank; if (!alive(e) || !F || F.until <= NOW(g)) continue; any = true;
            const P = { x: e.pos.x, y: gy(g, e.pos.x, e.pos.z, e.pos.y), z: e.pos.z }, r = (e.radius || .5) + .55, on = R?.flankSide?.(e);
            ringMotes(g, P, r, 10, on ? '#fff0b8' : DUSK, .2, .17, .08, 0, 1, 1.2);
            for (let k = 0; k < 4; k++) { const d = r + .25 + k * .28; mote(g, P.x + Math.sin(F.a) * d, P.y + .08, P.z + Math.cos(F.a) * d, on ? '#fff0b8' : '#e0b0ff', .24 - k * .03, .17, 1, 1.3); }
            for (const s of [-.5, .5]) mote(g, P.x + Math.sin(F.a + s * .5) * (r + .55), P.y + .08, P.z + Math.cos(F.a + s * .5) * (r + .55), on ? '#fff0b8' : '#e0b0ff', .16, .17, 1, 1.3); }
          return any;
        }, () => { for (const e of foes) if (e._rogFlank?.until === T) e._rogFlank = null; });
      });
      c.finish(E('ROG-03-04').dur); } },
  // ---- ROG-03-05 Shadow Echo: for 2 minutes a shadow repeats every blow of hers that lands, at 60%
  'SKL-259': { e: E('ROG-03-05'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-03-05'); play('rog_echo', 1);
      c.at(.35, 'launch', () => { glowBurst(c, chest(p, p.facing + PI, .6, 1), { color: '#6a4ab0', size: 1.3, r: 1.4, n: 10, light: false }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { echo: 1 } });
        if (c.remote) return;
        const R = g.sv4rog; if (R) R.echo = { until: NOW(g) + x.dur, P: { x: 0, y: 0, z: 0 } }; timed(c, 'echo', x.dur, '#6a4ab0');
        persist(g, x.dur, (st, dt) => { if (!R?.echo || R.echo.until <= NOW(g)) return false;
          if ((st.b = (st.b || 0) + dt) > .1) { st.b = 0; const P = ahead(p, p.facing + PI, .55); for (let k = 0; k < 3; k++) mote(g, P.x + (Math.random() - .5) * .3, P.y + .4 + k * .45, P.z + (Math.random() - .5) * .3, k === 2 ? '#3a2a6a' : '#1a1030', .5, .22, 3, .7); }
        });
      });
      c.finish(E('ROG-03-05').dur); } },
  // ---- ROG-03-06 Flash Sever: one very strong cut of light on up to 6 monsters
  'SKL-260': { e: E('ROG-03-06'),
    run(c) { const p = c.p; play('wa_swing', .7);
      c.at(.16, null, () => { glowArc(c, chest(p, p.facing, -.1, 1.05), p.facing, { r0: .5, r1: 4.4, span: 2.2, thick: 1.3, color: WGOLD, head: .07, tail: 1.6, life: .45, n: 18 }); play('rog_cut2', 1); });
      runStd(c, { impact: (c2, h, ctr, foes) => { hitFx(c, foes, WGOLD, true); if (foes.length) { c.g.shake?.(.18); c.g.hitstop?.(.05); } } }); } },
  // ---- ROG-03-07 Amethyst Inferno: purple fire with black sparks in every direction, 6 ticks
  'SKL-261': { e: E('ROG-03-07'),
    run(c) { const p = c.p, g = c.g, x = c.e; play('rog_breath', 1); play('wa_fire', .6);
      c.at(.2, null, () => groundLight(c, p.pos, { color: AMETHYST, r: x.radius, life: 1.8 }));
      runStd(c, { impact: (c2, h, ctr, foes, i) => {
        const o = chest(p, 0, 0, 1.3);
        for (let k = 0; k < 16; k++) { const a = k * TAU / 16 + i * .2, s = 8 + Math.random() * 3; mote(g, o.x, o.y, o.z, k % 4 === 0 ? INK : (k % 2 ? AMETHYST : '#e090ff'), k % 4 === 0 ? .22 : .42, .5, k % 4 === 0 ? 2 : 1, k % 4 === 0 ? .6 : 1.4, Math.sin(a) * s, -.5, Math.cos(a) * s, .08); }
        if (i === 0) glowRing(c, p.pos, { color: AMETHYST, r: x.radius, life: .5 });
        hitFx(c, foes, AMETHYST); if (i % 2 === 0) play('wa_fire', .35); } }); } },
  // ---- ROG-03-08 Seven Shades (ULTIMATE): 7 shadows attack beside her for 30 s
  'SKL-262': { e: E('ROG-03-08'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-03-08'); play('rog_echo', 1); play('wa_summon', .6);
      c.at(.2, null, () => { for (let i = 0; i < x.n; i++) { const P = ahead(p, p.facing + (i - 3) * .55, 1.8); column(g, P, 2, 6, '#5a3a9a', .45, .6, 1, 1.1); } glowRing(c, p.pos, { color: VIOLET, r: 2.6, life: .6 }); });
      c.at(.5, 'launch', () => { c.core.emit('buff', { cast: c, dur: x.dur, bonus: { shades: x.n } }); if (c.remote) return;
        const R = g.sv4rog, G = ghost(c); R?.shades?.stop();
        const M = shadeMesh(x.n); if (!M) return;
        const S = []; for (let i = 0; i < x.n; i++) { const P = ahead(p, p.facing + (i - 3) * .55, 1.8); S.push({ x: P.x, z: P.z, cd: .3 + i * (x.every / x.n), tgt: null, a: (i - 3) * .55, swing: 0, pos: { x: 0, y: 0, z: 0 } }); }
        const ent = c.kit.raw.add(M, x.dur + 1, () => {});
        const st = persist(g, x.dur, (s2, dt) => {
          const look = (s2.q = (s2.q || 0) + dt) >= .3; if (look) s2.q = 0;
          const cam = g.skillFx?.camera; if (cam?.quaternion) _q.copy(cam.quaternion);
          const op = Math.min(1, s2.t / .4) * Math.min(1, (x.dur - s2.t) / .8); M.material.opacity = .9 * op;
          S.forEach((b, i) => {
            if (look || !alive(b.tgt)) { b.tgt = null; let best = x.seek + 1; for (const e of g.enemies || []) { if (!alive(e) || e.peaceful) continue; const d = flat(e.pos, p.pos) - hitR(e); if (d < best) { best = d; b.tgt = e; } } }
            const T2 = b.tgt, ang = p.facing + PI + b.a, hx = T2 ? T2.pos.x + Math.sin(TAU * i / x.n) * (hitR(T2) + .6) : p.pos.x + Math.sin(ang) * 1.8, hz = T2 ? T2.pos.z + Math.cos(TAU * i / x.n) * (hitR(T2) + .6) : p.pos.z + Math.cos(ang) * 1.8;
            const dx = hx - b.x, dz = hz - b.z, d = Math.hypot(dx, dz);
            if (d > 24) { b.x = hx; b.z = hz; } else if (d > .15) { const stp = Math.min(d, x.speed * dt); b.x += dx / d * stp; b.z += dz / d * stp; }
            b.cd -= dt; b.swing = Math.max(0, b.swing - dt);
            if (T2 && b.cd <= 0 && Math.hypot(T2.pos.x - b.x, T2.pos.z - b.z) <= x.reach + hitR(T2)) { b.cd = x.every; b.swing = .2; b.pos.x = b.x; b.pos.y = p.pos.y; b.pos.z = b.z;
              if (R) R.quiet++; let hit = false; try { hit = G.core.strike(G, T2, x.beu, { phase: 'summon', from: b.pos, knock: .1 }); } finally { if (R) R.quiet--; }
              if (hit) { const P = mid(T2); for (let k = 0; k < 4; k++) mote(g, P.x, P.y, P.z, k % 2 ? '#c8a0ff' : INK, .26, .2, 2, 1.2, (Math.random() - .5) * 6, Math.random() * 3, (Math.random() - .5) * 6, .08); if (i % 3 === 0) play('rog_cut', .25); } }
            const y = gy(g, b.x, b.z, p.pos.y);
            _v.set(b.x, y + .85 + (b.swing > 0 ? .1 : 0), b.z); _s.setScalar(op > .02 ? 1 : .001); _m.compose(_v, _q, _s); M.setMatrixAt(i, _m);
            if ((b.m = (b.m || 0) + dt) > .2) { b.m = 0; mote(g, b.x, y + .1, b.z, '#2a1a44', .6, .4, 3, .4); }
          });
          M.instanceMatrix.needsUpdate = true;
        }, () => { ent.kill(); if (R?.shades?.st === st) R.shades = null; });
        if (R) R.shades = { st, S, stop: () => { st.life = 0; } };
      });
      c.finish(E('ROG-03-08').dur); } },
  // ================================================================================================ job 4
  // ---- ROG-04-01 Chronos Cut: 20 s, the cooldowns that start meanwhile are halved (not Black Dome's)
  'SKL-263': { e: E('ROG-04-01'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-04-01'); play('rog_clock', 1);
      c.at(.3, 'launch', () => {
        const P = chest(p, 0, 0, 1.2); glowRing(c, p.pos, { color: WGOLD, r: 2.4, life: .5 });
        for (let k = 0; k < 12; k++) { const a = k * TAU / 12; mote(g, P.x + Math.sin(a) * .9, P.y + Math.cos(a) * .9, P.z, k % 3 ? WGOLD : '#ffffff', .22, .7, 1, 1.3); }
        glowBeam(c, P, { x: P.x, y: P.y + .7, z: P.z }, { w: .07, color: WGOLD, life: .6, light: false }); glowBeam(c, P, { x: P.x + .5, y: P.y, z: P.z }, { w: .06, color: WGOLD, life: .6, light: false });
        c.core.emit('buff', { cast: c, dur: x.dur, bonus: { chronos: 1 } });
        if (c.remote) return; const R = g.sv4rog; if (R) R.chronos = NOW(g) + x.dur; timed(c, 'chronos', x.dur, WGOLD);
        persist(g, x.dur, (st, dt) => { if (!(R?.chronos > NOW(g))) return false; if ((st.b = (st.b || 0) + dt) > .25) { st.b = 0; ringMotes(g, p.pos, .7, 3, WGOLD, .16, .3, 2.1, st.t * 2, 1, 1.1); } });
      });
      c.finish(E('ROG-04-01').dur); } },
  // ---- ROG-04-03 Behind the Veil: a jump back, she vanishes, appears behind the foe and crushes it: always critical, x2
  'SKL-265': { e: E('ROG-04-03'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-04-03'), e0 = c.e, h = e0.hits[0], f = p.facing;
      const tgt = nearestFoe(c, x.range, 1.2); play('rog_vanish', .7);
      glowStreak(c, chest(p, f, 0, .5), f + PI, { len: x.back, color: '#4a3a7a', size: .2, life: x.backT });
      if (!c.remote) slide(g, f + PI, x.back, x.backT);
      c.at(x.backT + .02, null, () => { glowSmoke(c, p.pos, { color: '#2a1a44', warm: '#140a24', r: .6, n: 6, life: .7, force: true }); if (!c.remote && tgt) { hideHer(p, true); persist(g, x.vanish + .3, () => {}, () => hideHer(p, false)); } });
      if (!tgt) { c.finish(x.backT + .3); return; }
      c.at(x.backT + x.vanish, 'launch', () => {
        if (!c.remote && alive(tgt)) { const B = behind(g, p, tgt, .7); if (B) stepTo(p, B.x, B.z); p.facing = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z); }
        hideHer(p, false); play('rog_appear', .9); glowSmoke(c, p.pos, { color: '#2a1a44', warm: '#140a24', r: .5, n: 5, life: .6, force: true });
      });
      c.at(h.at, 'impact', () => {
        if (!alive(tgt)) return; const R = g.sv4rog;
        glowArc(c, chest(p, p.facing, .1, 1.5), p.facing, { r0: .4, r1: 3, span: 2, roll: PI / 2.2, color: '#eaf0ff', head: .1, tail: 1.3, life: .45, n: 16 });
        if (R && !c.remote) R.critTo = x.critTo; let hit = false; try { hit = c.core.strike(c, tgt, h.beu, { phase: 'hit', heavy: true, critAdd: SURE_CRIT }); } finally { if (R) R.critTo = 0; }
        hitFx(c, [tgt], NIGHT, true); play('wa_crit', 1); if (hit) { g.shake?.(.25); g.hitstop?.(.07); }
      });
      c.finish(e0.dur); } },
  // ---- ROG-04-04 Thirty Knives: a slide right under the foe, 30 knives land on it (30 hits)
  'SKL-266': { e: E('ROG-04-04'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-04-04'), tgt = nearestFoe(c, x.slide, 1); play('wa_wind', .6);
      if (!tgt) { c.finish(.4); return; }
      const f0 = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z), dist = Math.max(0, flat(tgt.pos, p.pos) - .3);
      glowStreak(c, chest(p, f0, 0, .3), f0, { len: dist, color: '#c8d0ff', size: .22, life: x.slideT });
      if (!c.remote) { p.facing = f0; slide(g, f0, dist, x.slideT); }
      const G = c.remote ? null : ghost(c), t0 = x.slideT + .05;
      c.at(t0, 'launch', () => { glowRing(c, tgt.pos, { color: STEEL, r: 1.6, life: .3 }); play('wa_heavy', .6); });
      if (!c.remote) persist(g, t0 + x.ticks * x.every + .3, (st, dt) => {
        if (st.t < t0) return; if (!st.go) { st.go = true; st.a = x.every; }
        return every(st, dt, x.every, x.ticks, (i) => {
          if (!alive(tgt)) return; const P = mid(tgt, 1), a = (i * 2.4) % TAU, ox = Math.sin(a) * .5, oz = Math.cos(a) * .5;
          mote(g, P.x + ox, P.y + 3.2, P.z + oz, i % 2 ? STEEL : '#ffffff', .16, .12, 2, 1.5, -ox * 2, -26, -oz * 2, .1);
          G.core.strike(G, tgt, x.tickBeu, { phase: 'knife', from: P, knock: 0 }); if (i % 3 === 0) play('rog_tick', .5);
          if (i === x.ticks - 1) { glowBurst(c, P, { color: STEEL, size: 1.4, r: 1.4, n: 12, light: false }); play('wa_crit', .7); }
        }) || st.t < t0 + .05;
      });
      c.finish(t0 + x.ticks * x.every + .15); } },
  // ---- ROG-04-05 Dagger Cyclone: a fast spin flinging daggers every way: every monster around, 6 ticks
  'SKL-267': { e: E('ROG-04-05'),
    run(c) { const p = c.p, g = c.g, R0 = c.e.radius; play('wa_wind', .8);
      runStd(c, { impact: (c2, h, ctr, foes, i) => {
        const o = chest(p, 0, 0, 1.05); glowArc(c, o, p.facing + i * 1.1, { r0: .4, r1: 2, span: TAU, color: STEEL, head: .18, tail: .9, life: .25, n: 0, light: false, thick: .6 });
        for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + i * .4; glowStreak(c, o, a, { len: R0, life: .16, color: k % 2 ? STEEL : '#c8b0ff', size: .08 }); }
        hitFx(c, foes, STEEL); play(i % 2 ? 'rog_cut2' : 'rog_cut', .6); } }); } },
  // ---- ROG-04-06 Black Dome (ULTIMATE): her universe for 15 s: x2.5 damage, one blow in ten lands on her, inside it
  'SKL-268': { e: E('ROG-04-06'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-04-06'); play('rog_dome', 1);
      c.at(.5, 'launch', () => {
        const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; glowRing(c, P, { color: '#e8d8ff', r: x.r, life: .7, w: .05 }); glowBurst(c, chest(p, 0, 0, 1), { color: VIOLET, size: 2, r: 3, n: 16 });
        c.kit.raw.groundMark(P, { kind: 'shield', r: x.r, color: '#1a0a30', life: x.dur, opacity: .85 }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { dome: 1 } }); g.shake?.(.3);
        const look = (s2, dt) => {
          if ((s2.b = (s2.b || 0) + dt) > .1) { s2.b = 0; ringMotes(g, P, x.r, 28, s2.t % 1.5 < .1 ? '#ffffff' : '#c8a8ff', .4, .22, .15, s2.t * .2, 1, 1.1);
            for (let k = 0; k < 3; k++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .5 + Math.random() * 5, P.z + Math.cos(a) * d, Math.random() < .3 ? '#ffffff' : '#a080ff', .14, .7, 4, 1.4); } }
          if ((s2.r = (s2.r || 0) + dt) > 1.5) { s2.r = 0; glowRing(g, P, { color: '#b090ff', r: x.r, r0: x.r * .9, life: .5, w: .06 }); }
        };
        if (c.remote) { persist(g, x.dur, look); return; }
        const R = g.sv4rog; if (R) R.dome = { x: P.x, z: P.z, r: x.r, until: NOW(g) + x.dur, out: x.out, hit: x.hit }; timed(c, 'dome', x.dur, VIOLET);
        persist(g, x.dur, (s2, dt) => { if (!R?.dome) return false; look(s2, dt); });
      });
      c.finish(E('ROG-04-06').dur); } },
  // ================================================================================================ job 5
  // ---- ROG-05-02 Inferno of the Void: a huge arena of purple fire for 20 s: 8 very strong pulses on every monster in it; her
  //      steps are jumps behind the monster that way; her blows x2
  'SKL-270': { e: E('ROG-05-02'),
    run(c) { const p = c.p, g = c.g, x = X('ROG-05-02'), beu = x.pulseBeu; play('rog_inferno', 1);
      c.at(.6, 'launch', () => {
        const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; glowBurst(c, chest(p, 0, 0, 1), { color: AMETHYST, size: 2.4, r: 4, n: 20, rays: 10 }); glowRing(c, P, { color: AMETHYST, r: x.r, life: .8, w: .05 }); g.shake?.(.35);
        // the ground changed (a look only: the terrain is untouched, PROPOSED): a scorched violet floor and its cracks, two decals
        c.kit.raw.groundMark(P, { kind: 'burn', r: x.r, color: '#7a20c0', life: x.dur, opacity: .9 }); c.kit.raw.groundMark(P, { kind: 'crack', r: x.r * .8, color: '#16061e', life: x.dur, opacity: .9 });
        c.core.emit('buff', { cast: c, dur: x.dur, bonus: { inferno: 1 } });
        const look = (s2, dt) => {
          if ((s2.b = (s2.b || 0) + dt) > .08) { s2.b = 0;
            for (let k = 0; k < 3; k++) { const a = Math.random() * TAU; mote(g, P.x + Math.sin(a) * x.r, P.y + .2, P.z + Math.cos(a) * x.r, k ? AMETHYST : '#e8a0ff', .7 + Math.random() * .4, .55, 1, 1.4, 0, 2.6 + Math.random() * 1.5, 0); }
            const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .2, P.z + Math.cos(a) * d, INK, .2, .8, 2, .5, (Math.random() - .5) * 2, 2 + Math.random() * 2, (Math.random() - .5) * 2, .12); }
        };
        if (c.remote) { persist(g, x.dur, look); return; }
        const R = g.sv4rog, G = ghost(c);
        if (R) R.inferno = { until: NOW(g) + x.dur, mul: x.mul, tele: x.tele, next: 0, P, r: x.r }; timed(c, 'inferno', x.dur, AMETHYST);
        persist(g, x.dur, (s2, dt) => {
          if (!R?.inferno) return false; look(s2, dt);
          if (s2.t < x.first) return; if (!s2.go) { s2.go = true; s2.a = x.every; }
          every(s2, dt, x.every, x.pulses, () => {
            glowRing(g, P, { color: '#d080ff', r: x.r, r0: 1, life: .6, w: .08 }); groundLight(g, P, { color: AMETHYST, r: x.r * .6, life: .5 }); play('rog_pulse', 1); g.shake?.(.15);
            R.quiet++; try { for (const e of G.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: 99, los: false })) { if (G.core.strike(G, e, beu, { phase: 'pulse', from: P, knock: .2 })) glowDot(g, mid(e), { color: '#e0a0ff', size: 1.4, life: .25, flare: true }); } } finally { R.quiet--; }
          });
        }, () => { if (R?.inferno && R.inferno.P === P) R.inferno = null; });
      });
      c.finish(E('ROG-05-02').dur); } },
};
