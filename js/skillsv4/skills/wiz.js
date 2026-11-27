// WIZARD: the behaviour of the 56 reworked skills (Roy 27.11, "Wizard Skills"). ONLINE ONLY.
// Every number is ../wiz/wiz_data.js's (the one table); this file is what each skill DOES and how it looks, in the warrior's,
// the archer's and the rogue's way (./wa_war.js, ./rog.js): the runner (skillstd.js runStd), the core (skillcore.js), the looks
// (../vfx.js, glow.js: the one shared particle draw; a beam, a sprite or a decal only where said). An effect that outlives its
// cast runs on ../wa/prims.js persist; the companions, the passives, the rules that touch her blows and her guard and the party's
// blessings are ../wiz/runtime.js's (g.sv4wiz). c.remote = another player's cast replayed here (net.js): looks only, no state.
// The passives (Well of Aether, Beyond the Elements, Critical Reprise, Astral Precision, Living Embers, Twin Prey, Endless Aether,
// Twins of the Eclipse): registered, never cast; their rules ../wiz/runtime.js.
// Emberbolt is the old Emberbolt (./b07.js), its run and its sounds as they are (Roy: "an existing skill"), now her normal attack.
// The colours by job (Roy: "higher jobs more impressive"): 1 ember, starlight and arcane blue; 2 sun gold, storm blue, verdant
// green; 3 sea, phoenix fire and grove; 4 ink, stone and sky-light; 5 the eclipse: black and white, the dragon's own colour.
import { runStd } from '../../skillstd.js';
import { audio } from '../../audio.js';
import { alive } from '../../skillcore.js';
import { hitR } from '../../hitbox.js';
import { wrw, VIS_R } from '../rework_wiz.js';
import { WIZ_SFX } from '../wiz/sfx.js';
import { WA_SFX } from '../wa/sfx.js';
import { glowArc, glowBeam, glowBurst, glowSparks, glowWall, groundLight, glowRing, glowDot, glowStreak, mote, pv, fade } from '../vfx.js';
import { WIZ_TX, WID, DRAKON, PHOENIX, PHOENIX_PAL } from '../wiz/runtime.js';
import { persist, every, ghost, isBoss, ringMotes, column, chest, gy, flat, arrowLight } from '../wa/prims.js';
import B07 from './b07.js';

const PI = Math.PI, TAU = PI * 2;
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const E = (spec) => wrw(spec).e, X = (spec) => wrw(spec).x;
const NOW = (g) => g.skillFx?.now?.() ?? g.time ?? 0;
const mid = (e, y = 1.1) => ({ x: e.pos.x, y: e.pos.y + y, z: e.pos.z });
const hand = (p, lift = 0) => chest(p, (p.facing || 0) + .35, .6, 1.3 + lift);
const EMBER = '#ff8a3a', STAR = '#fff0c8', ARCANE = '#6ab8ff', SUN = '#ffd050', STORM = '#5ab8ff', EMPOWER = '#b46aff', VERDANT = '#7ad84a', SEA = '#4ac8ff',
  INK = '#1a1030', INK2 = '#6a4ab0', INK2B = '#8a5ae0', INKL = '#d8b8ff', STONE = '#b8b0a0', LIGHT = '#fff4d0', GOLD = '#ffe08a', VOID = '#8a5aff';
// the struck foes' flash (a critical blow: a bigger white flare)
const hitFx = (c, foes, color, big = false) => { for (const e of foes) glowDot(c, mid(e), { color, size: big ? 1.8 : 1.2, life: big ? .3 : .22, flare: true, e: big ? 1.7 : 1.3 }); };
const R_ = (c) => c.g.sv4wiz;
const allies = (g, o) => (g.mageAllies ? g.mageAllies.list(o) : []);
// a party message for her calling's blessings (partybuff.js; a member's page applies it: ../wiz/runtime.js partyApply)
const party = (c, kind, r, dur, wiz) => c.g.partyBuff?.send('wiz_' + kind, { r, dur, color: GOLD, wiz });
// a timed blessing's word on the HUD and to the tests
const buffed = (c, dur, bonus = {}) => c.core.emit('buff', { cast: c, dur, bonus });
// a chain that hops: the first foe (her target, else the nearest in front), then the nearest new one within `hop` m
function chainOf(c, range, cap, hop) {
  const p = c.p, out = [], not = new Set();
  let e = alive(c.tgt) && flat(c.tgt.pos, p.pos) <= range + hitR(c.tgt) ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: range, arc: 2.2, cap: 1, los: true })[0] || c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: range, cap: 1, los: true })[0];
  while (e && out.length < cap) { out.push(e); not.add(e); e = c.core.targets({ kind: 'circle', x: e.pos.x, z: e.pos.z, r: hop, cap: 1, not, los: { x: e.pos.x, z: e.pos.z } })[0]; }
  return out;
}
function chain(c, spec, color, color2, snd) {
  const p = c.p, x = X(spec), h = E(spec).hits[0]; play(snd, .9);
  c.at(.1, null, () => glowDot(c, hand(p), { color, size: 1, life: .25 }));
  c.at(h.at, 'hit', () => {
    const foes = chainOf(c, E(spec).range, E(spec).cap, x.bounce); let prev = hand(p);
    foes.forEach((e, i) => c.at(h.at + i * x.hop, i ? 'tick' : null, () => {
      const P = mid(e); glowBeam(c, prev, P, { w: .35, color: i % 2 ? color2 : color, life: .2, light: false, sparks: false }); prev = P;
      if (c.core.strike(c, e, h.beu, { phase: 'hit', from: P, knock: .1 })) hitFx(c, [e], color);
      ringMotes(c.g, { x: e.pos.x, y: e.pos.y + .9, z: e.pos.z }, .6, 6, color2, .26, .25, 0); if (i) play('wiz_chime', .35);
    }));
    if (!foes.length) glowStreak(c, hand(p), p.facing, { color, len: 4, size: .14 });
  });
  c.finish(Math.max(E(spec).dur, h.at + E(spec).cap * x.hop + .2));
}
// a bolt of light or fire (the normal attack's kind): its core orb and a trail of motes
const bolt = (color, r = .2, trail = null) => ({
  launch: (c, from) => c.kit.core(from, { color, r, life: 3 }),
  fly: (c, pos) => { if (Math.random() < .7) mote(c.g, pos.x, pos.y, pos.z, trail || color, r * 1.6, .25, 1, 1.2); },
});
// her figure lifted for a cast (a picture: her feet stay on the ground plane for every rule): up, held, down
function lift(c, h, dur) { const p = c.p; c.liftOwner = true; c.kit.add(null, dur, (en, k) => { const tt = en.t; p.lift = h * Math.min(1, tt / .35) * Math.min(1, Math.max(0, (dur - tt) / .35)); if (k >= .999) { p.lift = 0; return false; } }); }
// a refused cast (its mana back, its cooldown cleared)
const refuse = (c, tx) => { if (!c.remote) R_(c)?.refuse(c, tx); c.finish(.3); };
// the long-lived sprites a skill leaves (pooled: one draw each while it stands)
const HOURGLASS = ['KKKKKKK', '.KSSSK.', '..KSK..', '...K...', '..KSK..', '.KSSSK.', 'KKKKKKK'];
const HOURGLASS_PAL = { K: '#d8c8ff', S: '#ffe9a0' };
const TREE = ['....LLL....', '..LLGLGLL..', '.LGLLLLLGL.', 'LLLGLLLGLLL', '.LLLLGLLLL.', '..LLLLLLL..', '....BBB....', '....BBB....', '...BBBBB...', '..BB.B.BB..'];
const TREE_PAL = { L: '#6ad04a', G: '#d8ff9a', B: '#8a6a3a' };
const WORLDTREE_PAL = { L: '#fff0b0', G: '#ffffff', B: '#e8c870' };
const WINGS = ['W.................W', 'WW...............WW', 'WWW.............WWW', '.WWWF.........FWWW.', '.WWWWF.......FWWWW.', '..WWWWF.....FWWWW..', '...WWWWF...FWWWW...', '....WWWWF.FWWWW....', '.....WWW...WWW.....', '......WW...WW......', '.......W...W.......'];
const WINGS_PAL = { W: '#fff8e0', F: '#ffe08a' };
const PORTAL = ['..GGGGG..', '.GBBBBBG.', 'GBWWWWWBG', 'GBWLLLWBG', 'GBWLLLWBG', 'GBWLLLWBG', 'GBWWWWWBG', '.GBBBBBG.', '..GGGGG..'];
const PORTAL_PAL = { G: '#ffe08a', B: '#8ad0ff', W: '#eaf8ff', L: '#ffffff' };
// the higher jobs' figures (visual pass, Roy 27.11: "higher jobs more impressive"): symmetric masks are drawn as a left half and
// its centre column, mirrored here once at load (no per-frame work)
const mirror = (half) => half.map((r) => r + [...r.slice(0, -1)].reverse().join(''));
// Wings of Salvation: one RIGHT wing (its root at the left edge), the left one its mirror; each its own sprite so the pair can beat
const WING_R = ['..............KK', '............KKWK', '..........KKWWWK', '........KKWWWWSK', '......KKWWWWSSGK', '....KKWWWWSSGGK.', '..KKWWWWSSGGGBK.',
  'KKWWWWWSSGGBBK..', 'KWWWWSSGGBBKWK..', 'KWWSSGGBBKWWK...', '.KSGGBKWWBK.....', '..KBK.KWBK.KWK..', '...K...KK...KK..'];
const WING_L = WING_R.map((r) => [...r].reverse().join(''));
const WING_PAL = { K: '#c08a2a', W: '#fffaf0', S: '#ffe9a8', G: '#ffd060', B: '#a8d4ff' };
// the Worldtree: a wide crown of light with its fruit, a trunk and roots
const WTREE = mirror(['......LLL', '....LLGLL', '...LGLFLG', '..LLLGLLL', '.LGLFLLGL', 'LLLGLLLFL', '.LFLLGLLL', '..LL.LLLB', '......BBB', '.......BB', '.......BB', '.....BBBB', '..BBB..BB']);
const WTREE_PAL = { L: '#b8e890', G: '#fffbe0', F: '#ffc850', B: '#c89850' };
// Gorgon's Verdict: the gorgon's head of snakes over her, its stare
const GORGON = mirror(['.S..S.S', 'SS.SS.S', '.SSSSSS', 'SS.FFFF', '.SFFFFF', 'SSFEFFF', '.SFFFFF', '..FFKKK', '...FFFF']);
const GORGON_PAL = { S: '#6ae04a', F: '#8a8090', E: '#ffe040', K: '#3a3048' }; // (a stone-grey face: it reads over grass and over road)
// a turning sigil on the ground under a big cast (one decal: the kit's 'sigil')
const sigil = (c, P, r, color, life, spin = 1.2) => { const r0 = Math.random() * TAU; return c.kit.raw.groundMark(P, { kind: 'sigil', r, color, life, rot: r0, grow: .18, upd: (en, k) => { if (en.obj) en.obj.rotation.z = r0 + k * spin; } }); };
function standing(g, key, rows, pal, px, P, op = 1) { const o = pv(key, rows, pal, { px, opacity: op }); o.userData.wizLook = true; // (wizLook: a standing piece of hers in the scene, outside the kit: the tests count its draws)
  o.position.set(P.x, P.y, P.z); g.scene?.add(o); return o; }
const billboard = (g, o) => { const cam = g.skillFx?.camera; if (cam?.quaternion) o.quaternion.copy(cam.quaternion); };

export default {
  // ================================================================================================ SHARED, job 1
  // ---- WIZ-S-01-01 Emberbolt: the old Emberbolt (b07.js), now her normal attack with a wand (runtime.js)
  'SKL-120': { e: E('WIZ-S-01-01'), run: B07['SKL-120'].run, sfx: { ...B07['SKL-120'].sfx, ...WIZ_SFX, ...WA_SFX } },
  // ---- WIZ-S-01-02 Triad of Light: three spheres gather in a triangle before her, then each flies to a foe of its own
  'SKL-271': { e: E('WIZ-S-01-02'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-S-01-02'), h = E('WIZ-S-01-02').hits[0]; play('wiz_orb', .9);
      const orb = (i) => { const f = p.facing, a = f + (i - 1) * .55, up = i === 1 ? .55 : 0; return { x: p.pos.x + Math.sin(a) * 1.1, y: p.pos.y + 1.35 + up, z: p.pos.z + Math.cos(a) * 1.1 }; };
      c.kit.add(null, x.form + .15, (en, k) => { if ((en.b = (en.b || 0) + 1) % 2) return; for (let i = 0; i < 3; i++) { const P = orb(i); glowDot(c, P, { color: i === 1 ? LIGHT : STAR, size: .45 + .35 * Math.min(1, en.t / x.form), life: .08 }); } });
      c.at(.2, null, () => { for (let i = 0; i < 3; i++) glowRing(c, orb(i), { color: STAR, r: .5, r0: .1, life: .3, y: orb(i).y - .1 }); });
      c.at(h.at - .05, 'launch', () => {
        const foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.seek, cap: 3, los: true });
        for (let i = 0; i < 3; i++) { const e = foes.length ? foes[i % foes.length] : null, A = orb(i);
          c.at(h.at + i * h.every, i ? 'tick' : 'hit', () => { if (!e || !alive(e)) { glowStreak(c, A, p.facing, { color: STAR, len: 5 }); return; } arrowLight(g, A, mid(e), STAR, .2, .16);
            if (c.core.strike(c, e, h.beu, { phase: 'hit', from: A, knock: .1 })) hitFx(c, [e], LIGHT); play('wiz_chime', .3); }); }
      });
      c.finish(Math.max(E('WIZ-S-01-02').dur, h.at + 3 * h.every + .2)); } },
  // ---- WIZ-S-01-03 Well of Aether, WIZ-D-02-06 Beyond the Elements, WIZ-D-02-07 Critical Reprise, WIZ-D-03-01 Astral Precision,
  // WIZ-D-03-07 Living Embers, WIZ-D-04-01 Twin Prey, WIZ-H-04-04 Endless Aether, WIZ-H-05-01 Twins of the Eclipse: registered (the
  // skills window, the trainer), never cast, never on the bar; what they do is ../wiz/runtime.js
  'SKL-272': { e: E('WIZ-S-01-03'), run() {} }, 'SKL-282': { e: E('WIZ-D-02-06'), run() {} }, 'SKL-283': { e: E('WIZ-D-02-07'), run() {} },
  'SKL-285': { e: E('WIZ-D-03-01'), run() {} }, 'SKL-291': { e: E('WIZ-D-03-07'), run() {} }, 'SKL-293': { e: E('WIZ-D-04-01'), run() {} },
  'SKL-319': { e: E('WIZ-H-04-04'), run() {} }, 'SKL-322': { e: E('WIZ-H-05-01'), run() {} },
  // ---- WIZ-S-01-04 Owl of Delphi: a small owl flies with her and pecks the monsters near her
  'SKL-273': { e: E('WIZ-S-01-04'),
    run(c) { const p = c.p, x = X('WIZ-S-01-04'); play('wiz_owl', .9);
      c.at(.35, 'launch', () => { glowBurst(c, { x: p.pos.x, y: p.pos.y + x.hover, z: p.pos.z }, { color: STAR, size: 1.4, r: 1.4, n: 10, light: false }); buffed(c, x.dur, { owl: 1 }); if (c.remote) return; R_(c).summonOwl(c); });
      c.finish(E('WIZ-S-01-04').dur); } },
  // ---- WIZ-S-01-05 Arc Ripple: a small wave of light that hops between up to three monsters
  'SKL-274': { e: E('WIZ-S-01-05'), run(c) { chain(c, 'WIZ-S-01-05', ARCANE, STAR, 'wiz_zap'); } },
  // ---- WIZ-S-01-06 Hourglass of Stillness: an hourglass on the ground; everyone inside is slowed by half
  'SKL-275': { e: E('WIZ-S-01-06'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-S-01-06'), P = c.aimPoint(x.range); play('wiz_clock', .9);
      c.at(.3, 'launch', () => {
        P.y = gy(g, P.x, P.z, p.pos.y); glowRing(c, P, { color: '#d8c8ff', r: x.r, life: .6, w: .06 }); groundLight(c, P, { color: '#d8c8ff', r: x.r, life: .8, lamp: false });
        const o = standing(g, 'wiz_hourglass', HOURGLASS, HOURGLASS_PAL, .22, { x: P.x, y: P.y + 1.2, z: P.z });
        const until = NOW(g) + x.dur;
        persist(g, x.dur, (st, dt) => {
          billboard(g, o); o.rotation.z = Math.min(PI, st.t * 1.2); fade(o, Math.min(1, st.t / .3) * Math.min(1, (x.dur - st.t) / .5));
          if ((st.b = (st.b || 0) + dt) > .5) { st.b = 0; glowRing(g, P, { color: '#d8c8ff', r: x.r, r0: x.r - .3, life: .5, w: .08 }); }
          if ((st.m = (st.m || 0) + dt) > .08) { st.m = 0; const a = Math.random() * TAU, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + 1.6, P.z + Math.cos(a) * d, '#ffe9a0', .22, .9, 1, 1, 0, -1.4, 0); }
          if (c.remote) return true;
          return every(st, dt, x.every, 1e9, () => { for (const e of c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: 40, los: false })) c.core.cc(c, e, { k: 'slow', amt: x.slow, dur: x.every + .15, elite: 1, boss: 1 }); }) || true;
        }, () => o.removeFromParent());
        if (c.remote) return;
        R_(c).slowZone({ x: P.x, z: P.z, r: x.r, until }); party(c, 'slow', 30, x.dur, { slow: { x: +P.x.toFixed(2), z: +P.z.toFixed(2), r: x.r } });
      });
      c.finish(E('WIZ-S-01-06').dur); } },
  // ---- WIZ-S-01-07 Aether Shield: for a minute 60% of the damage comes off her mana
  'SKL-276': { e: E('WIZ-S-01-07'),
    run(c) { const p = c.p, x = X('WIZ-S-01-07'); play('wiz_ward', 1);
      c.at(.25, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1.1), { color: ARCANE, size: 1.8, r: 1.6, n: 12, light: false }); ringMotes(c.g, p.pos, 1.1, 14, ARCANE, .3, .5, 1);
        buffed(c, x.dur, { manaShield: x.share }); if (c.remote) return; const R = R_(c); R.shield = NOW(c.g) + x.dur; R.timed('shield', c.id, {}, x.dur, ARCANE, null); });
      c.finish(E('WIZ-S-01-07').dur); } },
  // ---- WIZ-S-01-08 Spell Ascendant: her next damaging skill deals double
  'SKL-277': { e: E('WIZ-S-01-08'),
    run(c) { const p = c.p, x = X('WIZ-S-01-08'); play('wiz_rise', .9);
      c.at(.25, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1.6), { color: EMPOWER, size: 1.6, r: 1.4, n: 12, rays: 6, light: false }); column(c.g, p.pos, 2.4, 6, EMPOWER, .3, .3);
        if (c.remote) return; c.flags.charged = R_(c).charge(x.hold); buffed(c, x.hold, { emp: x.mul }); });
      c.finish(E('WIZ-S-01-08').dur); } },
  // ================================================================================================ DAMAGE, job 2
  // ---- WIZ-D-02-01 Solar Lance: a larger fireball, sharp as a spear: her normal attack in Emberbolt's place
  'SKL-278': { e: E('WIZ-D-02-01'),
    run(c) { const g = c.g; play('wiz_lance', .8);
      runStd(c, { ...bolt(SUN, .26, EMBER), fly: (c2, pos, dir) => { mote(g, pos.x, pos.y, pos.z, SUN, .42, .22, 2, 1.3, -dir.x * 6, 0, -dir.z * 6, .12); if (Math.random() < .5) mote(g, pos.x, pos.y, pos.z, EMBER, .3, .3, 1, 1.1); },
        contact: (c2, P, foe) => { glowBurst(c, { x: P.x, y: foe ? foe.pos.y + 1 : P.y, z: P.z }, { color: SUN, size: 1.3, r: 1, n: 8, light: false, smoke: false }); play('wiz_bolt', .5); } }); } },
  // ---- WIZ-D-02-02 Forked Thunder: lightning straight from the wand to up to four monsters, two ticks; purple when empowered
  'SKL-279': { e: E('WIZ-D-02-02'),
    run(c) { const p = c.p; play('wa_thunder', .7);
      runStd(c, { impact: (c2, h, ctr, foes, i) => { const col = c.wizEmp ? EMPOWER : STORM, A = hand(p);
        for (const e of foes) glowBeam(c, A, mid(e), { w: .3, color: col, life: .16, light: false, sparks: i === 0 });
        hitFx(c, foes, c.wizEmp ? '#e8c8ff' : '#c8ecff'); play('wiz_zap', .5); } }); } },
  // ---- WIZ-D-02-03 Conclave Ascendant: Spell Ascendant's charge to every party member near her (and to her)
  'SKL-280': { e: E('WIZ-D-02-03'),
    run(c) { const p = c.p, x = X('WIZ-D-02-03'); play('wiz_rise', 1);
      c.at(.3, 'launch', () => { glowRing(c, p.pos, { color: EMPOWER, r: x.r, life: .8, w: .04 }); glowBurst(c, chest(p, 0, 0, 1.8), { color: EMPOWER, size: 2, r: 2.2, n: 16, rays: 8 });
        if (c.remote) return; c.flags.charged = R_(c).charge(x.hold); buffed(c, x.hold, { emp: x.mul }); party(c, 'emp', x.r, x.hold, { emp: x.hold }); });
      c.finish(E('WIZ-D-02-03').dur); } },
  // ---- WIZ-D-02-04 Arcane Transit: forward, as blue motes; no damage
  'SKL-128': { e: E('WIZ-D-02-04'),
    run(c) { const p = c.p, g = c.g; play('rog_vanish', .7);
      const burst = (n) => { for (let i = 0; i < n; i++) mote(g, p.pos.x + (Math.random() - .5) * .7, p.pos.y + .2 + Math.random() * 1.7, p.pos.z + (Math.random() - .5) * .7, i % 3 ? ARCANE : STAR, .3, .45, 1, 1.4, (Math.random() - .5) * 2, .8, (Math.random() - .5) * 2); };
      runStd(c, { dashStart: () => { c.kit.afterimage(p.rig, { color: ARCANE, op: .6, life: .3 }); burst(18); },
        dashStep: () => { mote(g, p.pos.x, p.pos.y + 1, p.pos.z, ARCANE, .35, .3, 1, 1.2); },
        dashEnd: () => { burst(14); glowRing(c, p.pos, { color: ARCANE, r: 1.4, life: .3 }); play('rog_appear', .6); } }); } },
  // ---- WIZ-D-02-05 Astral Shower: stars fall at the cursor: three ticks on up to four monsters
  'SKL-281': { e: E('WIZ-D-02-05'),
    run(c) { const g = c.g, x = X('WIZ-D-02-05'); play('wiz_star', .8);
      runStd(c, { impact: (c2, h, P, foes, i) => {
        for (let k = 0; k < 5; k++) { const a = Math.random() * TAU, d = Math.random() * x.r, X2 = P.x + Math.sin(a) * d, Z2 = P.z + Math.cos(a) * d; mote(g, X2 - 1.2, (P.y || 0) + 7, Z2 - .6, k % 2 ? STAR : '#b8d8ff', .5, .22, 2, 1.5, 7, -32, 3.5, .14); }
        glowBurst(c, { x: P.x, y: (P.y || 0) + .4, z: P.z }, { color: '#b8d8ff', size: 1.6, r: x.r, n: 10, light: i === 0, smoke: false }); hitFx(c, foes, STAR); play('wiz_star', .45); } }); } },
  // ---- WIZ-D-02-08 Rain of Helios (ULTIMATE): she leaps and stays in the air, fire down at the ground: 8 ticks on up to 10
  'SKL-284': { e: E('WIZ-D-02-08'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-02-08'), e0 = E('WIZ-D-02-08'); play('wiz_flame', 1); lift(c, x.lift, e0.dur);
      c.at(.3, null, () => glowBurst(c, chest(p, 0, 0, 1 + x.lift), { color: SUN, size: 2.4, r: 2, n: 14, rays: 8 }));
      runStd(c, { impact: (c2, h, ctr, foes, i) => { const A = { x: p.pos.x, y: p.pos.y + 1.4 + (p.lift || 0), z: p.pos.z };
        for (const e of foes) arrowLight(g, A, mid(e, .4), i % 2 ? SUN : EMBER, .3, .14);
        for (let k = 0; k < 3; k++) { const a = Math.random() * TAU, d = Math.random() * x.r; arrowLight(g, A, { x: p.pos.x + Math.sin(a) * d, y: p.pos.y + .1, z: p.pos.z + Math.cos(a) * d }, EMBER, .26, .14); }
        if (i % 2 === 0) groundLight(c, p.pos, { color: EMBER, r: x.r, life: .4, lamp: i === 0 });
        hitFx(c, foes, SUN); if (i % 2 === 0) play('wa_fire', .5); } }); } },
  // ================================================================================================ DAMAGE, job 3
  // ---- WIZ-D-03-02 Chains of Tartarus: chains lock up to six monsters' feet for five seconds (a boss is slowed)
  'SKL-286': { e: E('WIZ-D-03-02'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-03-02'), e0 = E('WIZ-D-03-02'); play('wiz_chain', 1);
      c.at(.35, 'hit', () => { glowRing(c, p.pos, { color: '#c03a3a', r: x.r, life: .5, w: .04 });
        for (const e of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: e0.cap, los: true })) {
          const F = { x: e.pos.x, y: e.pos.y + .2, z: e.pos.z };
          for (let k = 0; k < 2; k++) { const a = Math.random() * TAU; glowBeam(c, { x: F.x + Math.sin(a) * 1.6, y: gy(g, F.x, F.z, F.y) + .05, z: F.z + Math.cos(a) * 1.6 }, F, { w: .18, color: '#8a2a2a', life: .5, light: false, sparks: false }); }
          ringMotes(g, F, hitR(e) + .3, 8, '#c8b8a0', .26, x.dur * .25, .1);
          if (!c.remote) c.core.cc(c, e, { k: 'root', dur: x.dur, elite: 1, boss: 0 });
        } });
      c.finish(e0.dur); } },
  // ---- WIZ-D-03-03 Oceanic Ring: a wave of water spreads all round: three rings, three ticks
  'SKL-287': { e: E('WIZ-D-03-03'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-03-03'); play('wiz_water', 1);
      runStd(c, { impact: (c2, h, ctr, foes, i) => { glowRing(c, p.pos, { color: SEA, r: x.r, r0: .6, life: .45, w: .14 }); ringMotes(g, p.pos, x.r * (.5 + i * .25), 14, '#d8f4ff', .34, .4, .2, i * .3);
        hitFx(c, foes, '#d8f4ff'); if (i === 0) groundLight(c, p.pos, { color: SEA, r: x.r, life: .8 }); } }); } },
  // ---- WIZ-D-03-04 Line of Exile: a line of light across her front widens and pushes the monsters before her away (no damage)
  'SKL-288': { e: E('WIZ-D-03-04'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-03-04'); play('wiz_ward', .8);
      c.at(.3, 'hit', () => { const f = p.facing, cx = p.pos.x + Math.sin(f) * x.ahead, cz = p.pos.z + Math.cos(f) * x.ahead, sx = Math.cos(f), sz = -Math.sin(f), y = gy(g, cx, cz, p.pos.y) + .15;
        const A = { x: cx - sx * x.w / 2, y, z: cz - sz * x.w / 2 }, B = { x: cx + sx * x.w / 2, y, z: cz + sz * x.w / 2 };
        glowBeam(c, A, B, { w: .6, color: LIGHT, life: .5, flat: true, light: false }); glowBeam(c, { x: A.x + Math.sin(f) * 2, y, z: A.z + Math.cos(f) * 2 }, { x: B.x + Math.sin(f) * 2, y, z: B.z + Math.cos(f) * 2 }, { w: 1.2, color: GOLD, life: .45, delay: .12, flat: true, light: false });
        for (let k = 0; k < 10; k++) { const s = (k / 9 - .5) * x.w; mote(g, cx + sx * s, y + .3, cz + sz * s, GOLD, .34, .4, 1, 1.3, Math.sin(f) * 7, .6, Math.cos(f) * 7); }
        if (c.remote) return;
        for (const e of c.core.targets({ kind: 'line', x: p.pos.x, z: p.pos.z, f, len: x.ahead + x.depth, w: x.w, cap: 30, los: false })) c.core.cc(c, e, { k: 'push', amt: x.push, elite: .6, boss: 0 }, p.pos); });
      c.finish(E('WIZ-D-03-04').dur); } },
  // ---- WIZ-D-03-05 Phoenix of the Sun: a phoenix flies with her and attacks the monsters round her on its own
  'SKL-289': { e: E('WIZ-D-03-05'),
    run(c) { const p = c.p, x = X('WIZ-D-03-05'); play('wiz_phoenix', 1);
      c.at(.1, null, () => { c.kit.raw.groundMark(p.pos, { kind: 'burn', r: 1.8, color: EMBER, life: 2 }); for (let k = 0; k < 10; k++) { const a = k * TAU / 10; mote(c.g, p.pos.x + Math.sin(a) * 1.5, p.pos.y + .2, p.pos.z + Math.cos(a) * 1.5, k % 2 ? SUN : EMBER, .5, .5, 1, 1.4, -Math.sin(a) * 2.5, 4, -Math.cos(a) * 2.5, .12); } });
      c.at(.45, 'launch', () => { glowBurst(c, { x: p.pos.x, y: p.pos.y + x.hover, z: p.pos.z }, { color: EMBER, size: 2.8, r: 2.6, n: 22, rays: 10 }); column(c.g, p.pos, 3.4, 8, EMBER, .4, .3); glowWall(c, p.pos, { color: EMBER, r0: .5, r1: 2.8, h: 2.6, life: .5, hot: .5 }); buffed(c, x.dur, { phoenix: 1 });
        if (c.remote) return; R_(c).summonPhoenix(c); });
      c.finish(E('WIZ-D-03-05').dur); } },
  // ---- WIZ-D-03-06 Triple Sunfire: the phoenix's (or the dragon's) strikes, three ticks each for 30 s
  'SKL-290': { e: E('WIZ-D-03-06'),
    run(c) { const p = c.p, x = X('WIZ-D-03-06'); if (!c.remote && !R_(c).fireAlive()) { refuse(c, WIZ_TX.noPhoenix); return; } play('wiz_flame', .7);
      c.at(.25, 'launch', () => { const P = R_(c)?.pets.fire; const at = P ? { x: P.x, y: P.y, z: P.z } : chest(p, 0, 0, 2.4); glowBurst(c, at, { color: SUN, size: 1.8, r: 1.4, n: 12, rays: 3, light: false }); buffed(c, x.dur, { sunfire: x.ticks });
        if (c.remote) return; const R = R_(c); R.sunfire = NOW(c.g) + x.dur; R.timed('sunfire', c.id, {}, x.dur, SUN, null); });
      c.finish(E('WIZ-D-03-06').dur); } },
  // ---- WIZ-D-03-08 Phoenix Apotheosis (ULTIMATE): the phoenix under her, an immense flame: 12 critical ticks; three casts in a row
  'SKL-292': { e: E('WIZ-D-03-08'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-03-08'), e0 = E('WIZ-D-03-08');
      if (!c.remote && !R_(c).fireAlive()) { refuse(c, WIZ_TX.noPhoenix); return; }
      play('wiz_phoenix', 1); play('wiz_flame', 1); lift(c, x.lift, e0.dur);
      if (!c.remote) { const R = R_(c), h = g.hero, T = NOW(g); if (!R.apo || T > R.apo.until) R.apo = { n: 0, until: T + x.window }; R.apo.n++;
        if (R.apo.n < x.charges) h.cds[c.id] = x.gap; else { h.cds[c.id] = c.s?.cd || 120; R.apo = null; } c.flags.charge = R.apo ? R.apo.n : x.charges; }
      c.at(.2, null, () => { glowBurst(c, { x: p.pos.x, y: p.pos.y + .6, z: p.pos.z }, { color: EMBER, size: 3.4, r: x.r, n: 26, rays: 12 }); c.kit.raw.groundMark(p.pos, { kind: 'burn', r: x.r * .9, color: EMBER, life: e0.dur + .4 }); g.shake?.(.25);
        const o = pv('wiz_phoenix_big', PHOENIX, PHOENIX_PAL, { px: .3, opacity: .9 }), y0 = p.pos.y + .5; c.kit.add(o, e0.dur, (en, k) => { o.position.set(p.pos.x, y0 + (p.lift || 0) * .4, p.pos.z); billboard(g, o); const w = Math.sin(en.t * 7); const gk = Math.max(.02, Math.min(1, en.t / .3)); o.scale.set(gk * (1 + w * .05), gk * (1 - Math.abs(w) * .14), 1); fade(o, Math.min(1, (1 - k) / .2)); }); });
      runStd(c, { impact: (c2, h, ctr, foes, i) => {
        if (i % 3 === 1) glowWall(c, p.pos, { color: i % 2 ? SUN : EMBER, r0: 1, r1: x.r, h: 3, life: .45, hot: .4, n: 8 });
        for (let k = 0; k < 6; k++) { const a = i * .9 + k * TAU / 6, d = x.r * (.3 + (k % 3) * .25); mote(g, p.pos.x + Math.sin(a) * d, p.pos.y + .2, p.pos.z + Math.cos(a) * d, k % 2 ? EMBER : SUN, .7, .5, 1, 1.4, 0, 4 + (k % 3), 0, .15); }
        mote(g, p.pos.x + (Math.random() - .5) * 3, p.pos.y + 1 + Math.random() * 2, p.pos.z + (Math.random() - .5) * 3, i % 2 ? '#b46aff' : '#6aff8a', .4, .5, 2, 1.6, 0, 3, 0); // (the purple and green sparks: Roy's)
        if (i % 3 === 0) { glowRing(c, p.pos, { color: EMBER, r: x.r, life: .4, w: .1 }); play('wa_fire', .5); }
        hitFx(c, foes, '#fff0d0', true); } }); } },
  // ================================================================================================ DAMAGE, job 4
  // ---- WIZ-D-04-02 Stone Sanctuary: 30% larger, stone for 5 s: no damage, 30% health and mana back; any action ends it
  'SKL-294': { e: E('WIZ-D-04-02'),
    run(c) { const p = c.p, x = X('WIZ-D-04-02'); play('wiz_stone', 1);
      c.kit.add(null, .35, (en) => { for (let k = 0; k < 2; k++) { const a = Math.random() * TAU, r = 2.6 - en.t * 5; mote(c.g, p.pos.x + Math.sin(a) * r, p.pos.y + .2, p.pos.z + Math.cos(a) * r, k ? STONE : '#e8dcc0', .45, .3, 3, 1, -Math.sin(a) * 5, 2, -Math.cos(a) * 5); } });
      c.at(.35, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1.2), { color: '#e8dcc0', size: 2.4, r: 2.4, n: 20, rays: 8, light: false }); c.kit.raw.groundMark(p.pos, { kind: 'crack', r: 2.4, color: '#f0e4c8', life: x.dur }); c.g.shake?.(.2);
        glowWall(c, p.pos, { color: '#d8ccb0', r0: .4, r1: 2.6, h: 2.8, life: .5, hot: .2, light: false }); sigil(c, p.pos, 1.8, '#e8d8a8', x.dur, .8);
        for (let k = 0; k < 12; k++) { const a = k * TAU / 12; mote(c.g, p.pos.x + Math.sin(a) * .8, p.pos.y + .3, p.pos.z + Math.cos(a) * .8, k % 3 ? '#a8a090' : '#e8dcc0', .6, .7, 3, .9, Math.sin(a) * 3, 6 + (k % 3) * 2, Math.cos(a) * 3, .1); }
        buffed(c, x.dur, { stone: 1 }); if (c.remote) return; R_(c).sanct(x.dur, x); });
      c.finish(E('WIZ-D-04-02').dur); } },
  // ---- WIZ-D-04-03 Calligraphy of Ruin: a wild line of ink drawn round her, then flung outward: 6 ticks on up to 8
  'SKL-295': { e: E('WIZ-D-04-03'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-04-03'); play('wiz_ink', 1);
      c.at(0, null, () => { sigil(c, p.pos, x.r * .55, INKL, x.draw + 2.2, 3); c.kit.raw.groundMark(p.pos, { kind: 'scorch', r: 2.2, life: x.draw + 2.4, opacity: .85 }); });
      for (let s2 = 0; s2 < 3; s2++) c.at(s2 * x.draw / 3, null, () => glowArc(c, chest(p, 0, 0, .7 + s2 * .35), p.facing + s2 * 2.1, { r0: 1 + s2 * .3, r1: 1.9 + s2 * .5, span: 4.6, roll: (s2 - 1) * .45, color: s2 === 1 ? INKL : INK2B, head: x.draw / 3, tail: 1, hold: .25, life: x.draw / 3 + .5, n: 6, light: false, thick: 1.5 }));
      c.kit.add(null, x.draw, (en) => { const k = Math.min(1, en.t / x.draw), a = k * TAU * 1.25 + p.facing, d = 1.4 + Math.sin(k * 23) * .5; mote(g, p.pos.x + Math.sin(a) * d, p.pos.y + .9 + Math.sin(k * 17) * .5, p.pos.z + Math.cos(a) * d, k > .5 ? INKL : INK2B, .55, .9, 3, 1.3); });
      runStd(c, { impact: (c2, h, ctr, foes, i) => {
        glowRing(c, p.pos, { color: INK2B, r: x.r, r0: 1.4, life: .35, w: .16 }); if (i % 2 === 0) glowWall(c, p.pos, { color: i % 4 ? INK2B : INKL, r0: 1.4, r1: x.r, h: 1.6, life: .35, hot: .2, light: false, n: 6 });
        for (let k = 0; k < 12; k++) { const a = k * TAU / 12 + i * .4; mote(g, p.pos.x + Math.sin(a) * 1.4, p.pos.y + 1, p.pos.z + Math.cos(a) * 1.4, k % 3 ? INK2B : INKL, .6, .4, 3, 1.3, Math.sin(a) * 14, .3, Math.cos(a) * 14, .14); }
        for (const e of foes) { mote(g, e.pos.x, e.pos.y + 1, e.pos.z, '#f0e4ff', .7, .22, 4, 1.7); for (let k = 0; k < 3; k++) mote(g, e.pos.x, e.pos.y + 1, e.pos.z, INK2B, .35, .4, 3, 1.2, (Math.random() - .5) * 6, 2 + Math.random() * 3, (Math.random() - .5) * 6); }
        if (i === 5) glowBurst(c, chest(p, 0, 0, 1), { color: INKL, size: 2.6, r: x.r, n: 20, rays: 12, light: false });
        if (i % 2 === 0) play('wiz_ink', .5); } }); } },
  // ---- WIZ-D-04-04 Brushstroke Barrage: a painted stroke at up to four monsters, her normal attack; another palette with Beyond the Elements
  'SKL-296': { e: E('WIZ-D-04-04'),
    run(c) { const p = c.p; play('wiz_ink', .7);
      runStd(c, { impact: (c2, h, ctr, foes) => { const alt = !c.remote && c.g.sv4wiz?.owns(WID.beyond), col = alt ? '#4ae0c8' : '#ff5a8a', col2 = alt ? '#b46aff' : '#ffd050';
        const r0 = (Math.random() - .5) * .3; glowArc(c, chest(p, p.facing, .3, 1.1), p.facing, { r0: .5, r1: E('WIZ-D-04-04').range, span: E('WIZ-D-04-04').arc, roll: .55 + r0, color: col, head: .1, tail: 1, life: .3, n: 10, light: false, thick: 1.5 });
        glowArc(c, chest(p, p.facing, .3, 1.2), p.facing, { r0: .5, r1: E('WIZ-D-04-04').range * .9, span: E('WIZ-D-04-04').arc * .9, roll: -.55 + r0, dir: -1, color: col2, head: .1, tail: 1, life: .28, n: 6, light: false, thick: 1.1, delay: .06 });
        for (const e of foes) { mote(c.g, e.pos.x, e.pos.y + 1.1, e.pos.z, col2, .8, .25, 4, 1.6); for (let k = 0; k < 5; k++) mote(c.g, e.pos.x, e.pos.y + 1.1, e.pos.z, k % 2 ? col : col2, .3, .45, 3, 1.3, (Math.random() - .5) * 7, 1 + Math.random() * 3, (Math.random() - .5) * 7); }
        hitFx(c, foes, col2); } }); } },
  // ---- WIZ-D-04-05 Gorgon's Verdict: snakes flung up; every visible monster turns to stone for 5 s (a boss is slowed)
  'SKL-297': { e: E('WIZ-D-04-05'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-04-05'); play('wiz_snake', 1);
      for (let k = 0; k < 14; k++) c.at(.05 + k * .03, null, () => { const a = Math.random() * TAU; mote(g, p.pos.x, p.pos.y + 1.6, p.pos.z, k % 2 ? '#6ad04a' : '#3a8a2a', .55, .7, 2, 1.3, Math.sin(a) * 5, 7, Math.cos(a) * 5, .18); });
      const head = pv('wiz_gorgon', GORGON, GORGON_PAL, { px: .24, opacity: .95 }); c.kit.add(head, 1.4, (en, k) => { head.position.set(p.pos.x, p.pos.y + 3 + Math.min(1, en.t / .4) * .9, p.pos.z); billboard(g, head); head.scale.setScalar(Math.max(.02, Math.min(1, en.t / .35)) * (en.t > .55 && en.t < .7 ? 1.12 : 1)); fade(head, Math.min(1, en.t / .2) * Math.min(1, (1 - k) / .3)); });
      c.at(.5, null, () => { const P = { x: p.pos.x, y: p.pos.y + 3.9, z: p.pos.z }; glowDot(c, { x: P.x - .6, y: P.y, z: P.z }, { color: '#ffe040', size: .8, life: .3, flare: true }); glowDot(c, { x: P.x + .6, y: P.y, z: P.z }, { color: '#ffe040', size: .8, life: .3, flare: true }); });
      c.at(.55, 'hit', () => { glowRing(c, p.pos, { color: '#9ad07a', r: VIS_R, life: .8, w: .02 }); glowWall(c, p.pos, { color: '#9ad07a', r0: 1, r1: VIS_R * .6, h: 1.4, life: .7, hot: .3, light: false, n: 10 }); sigil(c, p.pos, 3, '#b8e090', 1.2, 2); play('wiz_stone', .8); g.shake?.(.2); let n = 0;
        for (const e of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: VIS_R, cap: 99, los: false })) {
          if (n++ < 24) { ringMotes(g, e.pos, hitR(e) + .2, 8, STONE, .34, .6, .2); glowDot(c, mid(e), { color: '#e8e0d0', size: 1.3, life: .35 }); for (let k = 0; k < 4; k++) mote(g, e.pos.x, e.pos.y + .3 + k * .45, e.pos.z, k % 2 ? '#c8c0b0' : '#9ad07a', .45, .5, 3, 1, 0, .6, 0); if (n <= 6) c.kit.raw.groundMark(e.pos, { kind: 'crack', r: hitR(e) + .7, color: '#8a8478', life: x.dur }); }
          if (!c.remote) { e.petrify?.(x.dur); c.core.emit('cc', { cast: c, e, k: isBoss(e) ? 'slow' : 'petrify', dur: x.dur }); }
        } });
      c.finish(E('WIZ-D-04-05').dur); } },
  // ---- WIZ-D-04-06 Canvas of Oblivion (ULTIMATE): a canvas under every visible monster; up to her level it dies in one hit
  'SKL-298': { e: E('WIZ-D-04-06'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-D-04-06'), e0 = E('WIZ-D-04-06'), h = e0.hits[0]; play('wiz_ink', 1); play('wiz_void', .7);
      let foes = [];
      c.at(0, null, () => { sigil(c, p.pos, 3.4, INKL, h.at + .8, 2.4); for (let s2 = 0; s2 < 2; s2++) glowArc(c, chest(p, 0, 0, 1 + s2 * .6), p.facing + s2 * PI, { r0: .8, r1: 2.4, span: 5, roll: s2 ? .5 : -.5, color: s2 ? INKL : INK2B, head: .3, tail: 1, hold: .2, life: .6, n: 6, light: false, thick: 1.4 }); });
      c.at(.3, null, () => { foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: VIS_R, cap: e0.cap, los: false }); glowRing(c, p.pos, { color: INK2B, r: VIS_R, life: 1, w: .02 });
        foes.forEach((e, n) => { if (n > 30) return; const r = hitR(e) + .6; if (n < 8) c.kit.raw.groundMark(e.pos, { kind: 'sigil', r: r + .2, color: '#f4ecd8', life: h.at - .3 + .5, rot: 0, opacity: .8 });
          for (let k = 0; k < 8; k++) { const s = (k / 7 - .5) * 2 * r; mote(g, e.pos.x + s, e.pos.y + .08, e.pos.z - r, k % 2 ? '#f4ecd8' : INK2B, .34, .8, 3, 1.2); mote(g, e.pos.x + s, e.pos.y + .08, e.pos.z + r, k % 2 ? '#f4ecd8' : INK2B, .34, .8, 3, 1.2); mote(g, e.pos.x - r, e.pos.y + .08, e.pos.z + s, k % 2 ? '#f4ecd8' : INK2B, .34, .8, 3, 1.2); mote(g, e.pos.x + r, e.pos.y + .08, e.pos.z + s, k % 2 ? '#f4ecd8' : INK2B, .34, .8, 3, 1.2); } }); });
      c.at(h.at, 'hit', () => { const lv = g.hero?.level || 1; let n = 0; play('wiz_void', 1); g.shake?.(.4); glowRing(c, p.pos, { color: INKL, r: 5, life: .5, w: .12 });
        for (const e of foes) { if (!alive(e)) continue;
          if (n++ < 30) { glowDot(c, mid(e, .3), { color: INK2B, size: 1.5, life: .35, flare: true }); mote(g, e.pos.x, e.pos.y + .2, e.pos.z, INK2B, 1.3, .6, 3, 1.2, 0, -1.5, 0); for (let k = 0; k < 6; k++) mote(g, e.pos.x, e.pos.y + .6, e.pos.z, k % 2 ? INKL : '#f4ecd8', .4, .5, 2, 1.4, Math.sin(k) * 5, 2 + k * .5, Math.cos(k) * 5, .1);
            if (n <= 8) glowBeam(c, { x: e.pos.x + .4, y: e.pos.y + 7, z: e.pos.z }, mid(e, .2), { w: .45, color: n % 2 ? INKL : INK2B, life: .3, light: false, sparks: false }); }
          if (c.remote) continue;
          const el = e.level || 1;
          if (!isBoss(e) && el <= lv) { e.damage(e.hp * 12 + 10, p.pos.clone(), { skill: true, knock: 0, el: 'ink', sid: c.id }); c.flags.executed = (c.flags.executed || 0) + 1; }
          else c.core.strike(c, e, h.beu * (1 - Math.min(x.max, x.per * Math.max(0, el - lv))), { phase: 'hit', from: e.pos, knock: 0 });
        } });
      c.finish(e0.dur); } },
  // ================================================================================================ DAMAGE, job 5
  // ---- WIZ-D-05-01 Drakon of the Four: a large dragon in the phoenix's place, its colour set once by the server
  'SKL-299': { e: E('WIZ-D-05-01'),
    run(c) { const p = c.p; play('wa_dragon', 1);
      c.at(.05, null, () => { const col = DRAKON[R_(c)?.drakonCol]?.c || EMBER; sigil(c, p.pos, 3.2, col, 1.4, 2.4); groundLight(c, p.pos, { color: col, r: 3.5, life: 1 }); });
      c.kit.add(null, .6, (en) => { const col = DRAKON[R_(c)?.drakonCol]?.c || EMBER, a = en.t * 14; for (let k = 0; k < 2; k++) mote(c.g, p.pos.x + Math.sin(a + k * PI) * 2.6, p.pos.y + .3 + en.t * 4, p.pos.z + Math.cos(a + k * PI) * 2.6, col, .5, .4, 1, 1.4, 0, 2, 0, .1); });
      c.at(.6, 'launch', () => { const col = DRAKON[R_(c)?.drakonCol]?.c || EMBER; glowBurst(c, { x: p.pos.x, y: p.pos.y + 3, z: p.pos.z }, { color: col, size: 3.6, r: 4, n: 28, rays: 14 }); column(c.g, p.pos, 4.5, 10, col, .5, .35);
        glowWall(c, p.pos, { color: col, r0: .8, r1: 4.5, h: 3.4, life: .6, hot: .4 }); c.g.shake?.(.3);
        buffed(c, X('WIZ-D-05-01').dur, { dragon: 1 }); if (c.remote) return; R_(c).dragon(c, false); });
      c.finish(E('WIZ-D-05-01').dur); } },
  // ---- WIZ-D-05-02 Eclipse Drakon: the dragon evolves to black with its own colour: the same attacks, much stronger
  'SKL-300': { e: E('WIZ-D-05-02'),
    run(c) { const p = c.p; play('wa_dragon', 1); play('wiz_void', .8);
      c.at(.05, null, () => { sigil(c, p.pos, 3.6, VOID, 1.5, -2.6); c.kit.raw.groundMark(p.pos, { kind: 'scorch', r: 3, life: 3, opacity: .8 }); });
      c.kit.add(null, .7, (en) => { const col = DRAKON[R_(c)?.drakonCol]?.c || EMBER, a = -en.t * 12; for (let k = 0; k < 3; k++) mote(c.g, p.pos.x + Math.sin(a + k * TAU / 3) * (3 - en.t * 3), p.pos.y + .3 + en.t * 4.5, p.pos.z + Math.cos(a + k * TAU / 3) * (3 - en.t * 3), k ? '#3a2a5e' : col, .6, .45, 1, k ? .8 : 1.5, 0, 1, 0, .1); });
      c.at(.7, 'launch', () => { const col = DRAKON[R_(c)?.drakonCol]?.c || EMBER; glowBurst(c, { x: p.pos.x, y: p.pos.y + 3, z: p.pos.z }, { color: VOID, size: 4, r: 4.5, n: 30, rays: 16 }); ringMotes(c.g, p.pos, 3, 18, '#3a2a5e', .6, .6, .3);
        glowWall(c, p.pos, { color: col, r0: .6, r1: 5, h: 3.6, life: .7, hot: .3 }); glowWall(c, p.pos, { color: VOID, r0: 1, r1: 7, h: 2.2, life: .7, delay: .1 }); c.g.shake?.(.4);
        buffed(c, X('WIZ-D-05-02').dur, { dragon: X('WIZ-D-05-02').mul }); if (c.remote) return; R_(c).dragon(c, true); });
      c.finish(E('WIZ-D-05-02').dur); } },
  // ================================================================================================ SUPPORT, job 2
  // ---- WIZ-H-02-01 Mercy of Hestia: a self-heal of 5% of her max health
  'SKL-301': { e: E('WIZ-H-02-01'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-02-01'); play('wiz_heal', .9);
      c.at(.25, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1.1), { color: '#ffd8a0', size: 1.4, r: 1.2, n: 10, light: false }); column(g, p.pos, 2, 5, '#ffe8c0', .3, .4);
        if (c.remote) return; const A = g.mageAllies, me = A?.list({ r: .1, peer: false, npc: false })[0]; if (A && me) A.apply(me, { k: 'heal', pct: x.pct }); else { const h = g.hero; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * x.pct); } c.flags.healed = x.pct; });
      c.finish(E('WIZ-H-02-01').dur); } },
  // ---- WIZ-H-02-02 Pilgrim's Ray: a ray of light that bounces between up to four monsters
  'SKL-302': { e: E('WIZ-H-02-02'), run(c) { chain(c, 'WIZ-H-02-02', GOLD, LIGHT, 'wiz_chime'); } },
  // ---- WIZ-H-02-03 Lucent Bolt: a sharp sphere of light, two ticks on one monster: her normal attack in Emberbolt's place
  'SKL-303': { e: E('WIZ-H-02-03'),
    run(c) { play('wiz_bolt', .7);
      runStd(c, { ...bolt(LIGHT, .17, GOLD), contact: (c2, P, foe) => { glowDot(c, { x: P.x, y: foe ? foe.pos.y + 1 : P.y, z: P.z }, { color: LIGHT, size: 1.2, life: .2, flare: true }); play('wiz_chime', .3); } }); } },
  // ---- WIZ-H-02-04 Luminous Transit: forward as light: a golden streak, then she appears again; no damage
  'SKL-160': { e: E('WIZ-H-02-04'),
    run(c) { const p = c.p, g = c.g; play('wiz_chime', .7); let x0 = 0, z0 = 0;
      runStd(c, { dashStart: () => { x0 = p.pos.x; z0 = p.pos.z; c.kit.afterimage(p.rig, { color: GOLD, op: .6, life: .25 }); glowStreak(c, chest(p, p.facing, 0, 1), p.facing, { color: GOLD, len: 6, size: .3, life: .2 }); },
        dashStep: () => { mote(g, p.pos.x, p.pos.y + 1, p.pos.z, GOLD, .4, .25, 2, 1.4); },
        dashEnd: () => { glowBurst(c, chest(p, 0, 0, 1), { color: GOLD, size: 1.2, r: 1.2, n: 8, light: false }); for (let i = 0; i < 6; i++) { const k = i / 5; mote(g, x0 + (p.pos.x - x0) * k, p.pos.y + 1, z0 + (p.pos.z - z0) * k, LIGHT, .3, .3, 1, 1.2); } } }); } },
  // ---- WIZ-H-02-05 Roots of Gaia: branches burst from the ground and strike several times
  'SKL-304': { e: E('WIZ-H-02-05'),
    run(c) { const g = c.g, x = X('WIZ-H-02-05'); play('wiz_wood', 1);
      runStd(c, { impact: (c2, h, P, foes, i) => {
        if (i === 0) { c.kit.raw.groundMark(P, { kind: 'crack', r: x.r, color: '#6a4a2a', life: 1.6 }); groundLight(c, P, { color: VERDANT, r: x.r, life: .6, lamp: false }); }
        for (let k = 0; k < x.branches; k++) { const a = k * TAU / x.branches + i * .6, d = x.r * (.35 + .4 * ((k + i) % 2)); column(g, { x: P.x + Math.sin(a) * d, y: gy(g, P.x, P.z, P.y || 0), z: P.z + Math.cos(a) * d }, 1.8, 5, k % 2 ? '#8a6a3a' : VERDANT, .34, .3, 3, 1); }
        hitFx(c, foes, '#d8ffb0'); play('wiz_wood', .4); } }); } },
  // ---- WIZ-H-02-06 Aegis of the Fellowship: the whole party's defense +20% for 30 s
  'SKL-305': { e: E('WIZ-H-02-06'),
    run(c) { const p = c.p, x = X('WIZ-H-02-06'); play('wiz_ward', 1);
      c.at(.3, 'launch', () => { glowRing(c, p.pos, { color: GOLD, r: x.r, life: .8, w: .04 }); glowBurst(c, chest(p, 0, 0, 1.2), { color: GOLD, size: 1.8, r: 1.8, n: 12, light: false });
        buffed(c, x.dur, { guardShare: x.guard }); if (c.remote) return; R_(c).aegis(x.guard, x.dur); party(c, 'aegis', x.r, x.dur, { aegis: x.guard }); });
      c.finish(E('WIZ-H-02-06').dur); } },
  // ---- WIZ-H-02-07 Aether Economy: the whole party's skills cost 80% of their mana for 60 s
  'SKL-306': { e: E('WIZ-H-02-07'),
    run(c) { const p = c.p, x = X('WIZ-H-02-07'); play('wiz_rise', .8);
      c.at(.3, 'launch', () => { glowRing(c, p.pos, { color: ARCANE, r: x.r, life: .8, w: .04 }); ringMotes(c.g, p.pos, 1.4, 12, ARCANE, .3, .5, 1.2);
        buffed(c, x.dur, { manaCost: x.mana }); if (c.remote) return; const R = R_(c); R.econ = NOW(c.g) + x.dur; R.econK = x.mana; R.timed('econ', c.id, {}, x.dur, ARCANE, null); party(c, 'econ', x.r, x.dur, { econ: x.mana }); });
      c.finish(E('WIZ-H-02-07').dur); } },
  // ---- WIZ-H-02-08 Circle of Mercy (ULTIMATE): a golden circle; the whole party heals up to 90%
  'SKL-307': { e: E('WIZ-H-02-08'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-02-08'); play('wiz_heal', 1); play('wiz_rise', .7);
      c.at(.4, 'launch', () => { glowRing(c, p.pos, { color: GOLD, r: x.r, life: 1.2, w: .05 }); glowBurst(c, chest(p, 0, 0, 2), { color: GOLD, size: 2.6, r: 3, n: 20, rays: 10 }); ringMotes(g, p.pos, x.r * .5, 24, '#fff0c0', .4, .7, .2);
        if (c.remote) return; const A = g.mageAllies; let n = 0;
        if (A) for (const a of A.list({ r: x.r })) { const pct = x.to - a.hp / Math.max(1, a.maxHp); if (pct > 0) { A.apply(a, { k: 'heal', pct }); n++; } }
        else { const h = g.hero; if (h.hp < h.maxHp * x.to) { h.hp = h.maxHp * x.to; n++; } }
        c.flags.healed = n; });
      c.finish(E('WIZ-H-02-08').dur); } },
  // ================================================================================================ SUPPORT, job 3
  // ---- WIZ-H-03-01 Apollo's Lightbow: the wand held as a bow; a light arrow through up to three monsters in a row
  'SKL-308': { e: E('WIZ-H-03-01'),
    run(c) { const p = c.p, e0 = E('WIZ-H-03-01'); play('wa_bow', .8);
      c.at(.08, null, () => glowDot(c, hand(p), { color: GOLD, size: .8, life: .2 }));
      runStd(c, { impact: (c2, h, ctr, foes) => { const f = c.origin.f, A = hand(p), B = { x: A.x + Math.sin(f) * e0.range, y: A.y, z: A.z + Math.cos(f) * e0.range };
        glowBeam(c, A, B, { w: .22, color: GOLD, life: .18, light: false, sparks: false }); glowStreak(c, A, f, { color: LIGHT, len: e0.range, size: .16, life: .18 });
        hitFx(c, foes, LIGHT); play('wiz_chime', .3); } }); } },
  // ---- WIZ-H-03-02 Tree of Renewal: a glowing tree for 5 minutes; near it, health regenerates 80% faster (her and her party)
  'SKL-309': { e: E('WIZ-H-03-02'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-03-02'); play('wiz_wood', .9); play('wiz_heal', .6);
      c.at(.4, 'launch', () => { const f = p.facing, P = { x: p.pos.x + Math.sin(f) * 1.5, y: 0, z: p.pos.z + Math.cos(f) * 1.5 }; P.y = gy(g, P.x, P.z, p.pos.y);
        glowBurst(c, { x: P.x, y: P.y + 1, z: P.z }, { color: VERDANT, size: 2, r: x.r, n: 14, light: false }); glowRing(c, P, { color: VERDANT, r: x.r, life: .8, w: .05 });
        buffed(c, x.dur, { treeRegen: x.regen }); if (c.remote) return; const R = R_(c);
        if (R.tree) R.tree.st.life = 0;
        const o = standing(g, 'wiz_tree', TREE, TREE_PAL, .2, { x: P.x, y: P.y + 1, z: P.z }), T = { x: P.x, z: P.z, r: x.r, until: NOW(g) + x.dur, k: x.regen };
        R.trees.push(T); party(c, 'tree', 30, x.dur, { tree: { x: +P.x.toFixed(2), z: +P.z.toFixed(2), r: x.r } });
        const st = persist(g, x.dur, (s2, dt) => { billboard(g, o); if (!o.parent) g.scene?.add(o); fade(o, Math.min(1, s2.t / .5) * Math.min(1, (x.dur - s2.t) / 1));
          if ((s2.m = (s2.m || 0) + dt) > .25 && flat(p.pos, P) < 40) { s2.m = 0; const a = Math.random() * TAU, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .2, P.z + Math.cos(a) * d, '#d8ff9a', .26, 1.2, 1, 1, 0, .8, 0); }
          if ((s2.r = (s2.r || 0) + dt) > 1.5) { s2.r = 0; glowRing(g, P, { color: VERDANT, r: x.r, r0: x.r - .4, life: .8, w: .06 }); } },
        () => { o.removeFromParent(); T.until = 0; if (R.tree?.st === st) R.tree = null; });
        R.tree = { st, T }; });
      c.finish(E('WIZ-H-03-02').dur); } },
  // ---- WIZ-H-03-03 Waygate of Hermes: a gate to the nearest city and a gate back to where it opened, for her and the party, 2 min
  'SKL-310': { e: E('WIZ-H-03-03'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-03-03');
      const town = c.remote ? null : R_(c).nearestTown(p.pos.x, p.pos.z);
      if (!c.remote && (g.world?.realm || g.storyFight || !town || town.d < town.r)) { refuse(c, WIZ_TX.noGate); return; }
      play('wiz_gate', 1);
      c.at(.5, 'launch', () => { const f = p.facing, A = { x: p.pos.x + Math.sin(f) * x.ahead, z: p.pos.z + Math.cos(f) * x.ahead };
        const ya = gy(g, A.x, A.z, p.pos.y); glowBurst(c, { x: A.x, y: ya + 1.2, z: A.z }, { color: GOLD, size: 2.4, r: 1.6, n: 16, rays: 8 });
        const o = standing(g, 'wiz_portal', PORTAL, PORTAL_PAL, .26, { x: A.x, y: ya + 1.3, z: A.z }, .85);
        persist(g, c.remote ? 2 : x.dur, (s2) => { billboard(g, o); if (!o.parent) g.scene?.add(o); fade(o, Math.min(1, s2.t / .4) * Math.min(1, (s2.life - s2.t) / .6)); }, () => o.removeFromParent());
        if (c.remote) return;
        const G0 = { ax: +A.x.toFixed(2), az: +A.z.toFixed(2), bx: +(town.x + 2.5).toFixed(2), bz: +(town.z + 2.5).toFixed(2), dur: x.dur };
        R_(c).gatePair(G0); party(c, 'gate', 30, x.dur, { gate: G0 }); c.flags.gate = G0; buffed(c, x.dur, { gate: 1 }); });
      c.finish(E('WIZ-H-03-03').dur); } },
  // ---- WIZ-H-03-04 Aether Transposition: for 30 s, 80% of the damage comes off her mana (in the 60% shield's place)
  'SKL-311': { e: E('WIZ-H-03-04'),
    run(c) { const p = c.p, x = X('WIZ-H-03-04'); play('wiz_ward', 1); play('wiz_zap', .4);
      c.at(.25, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1.1), { color: '#4a8aff', size: 2, r: 1.8, n: 14, rays: 6, light: false }); ringMotes(c.g, p.pos, 1.2, 16, '#4a8aff', .34, .6, 1);
        buffed(c, x.dur, { manaShield: x.share }); if (c.remote) return; const R = R_(c); R.transpose = NOW(c.g) + x.dur; R.timed('transpose', c.id, {}, x.dur, '#4a8aff', null); });
      c.finish(E('WIZ-H-03-04').dur); } },
  // ---- WIZ-H-03-05 Burden of Atlas: for 30 s the party takes 10% less damage and she 20% more
  'SKL-312': { e: E('WIZ-H-03-05'),
    run(c) { const p = c.p, x = X('WIZ-H-03-05'); play('wiz_stone', .8);
      c.at(.3, 'launch', () => { glowRing(c, p.pos, { color: '#c8a070', r: x.r, life: .8, w: .04 }); column(c.g, p.pos, 3, 8, '#c8a070', .4, .4, 3, 1);
        buffed(c, x.dur, { burden: x.self }); if (c.remote) return; const R = R_(c); R.burden = NOW(c.g) + x.dur; R.timed('burden', c.id, {}, x.dur, '#c8a070', null); party(c, 'burden', x.r, x.dur, { burden: x.party }); });
      c.finish(E('WIZ-H-03-05').dur); } },
  // ---- WIZ-H-03-06 Guardian of the Grove: a tree creature three times her size guards her and strikes whatever comes near
  'SKL-313': { e: E('WIZ-H-03-06'),
    run(c) { const p = c.p, x = X('WIZ-H-03-06'); play('wiz_wood', 1); play('wa_quake', .6);
      c.at(.5, 'launch', () => { glowBurst(c, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: VERDANT, size: 2.4, r: 2.4, n: 16 }); c.kit.raw.groundMark(p.pos, { kind: 'crack', r: 2.2, color: '#6a4a2a', life: 2 });
        buffed(c, x.dur, { guardian: 1 }); if (c.remote) return; R_(c).summonGuardian(c); });
      c.finish(E('WIZ-H-03-06').dur); } },
  // ---- WIZ-H-03-07 Verdant Swiftness: the guardian moves and strikes 1.6x faster for 20 s
  'SKL-314': { e: E('WIZ-H-03-07'),
    run(c) { const x = X('WIZ-H-03-07'); if (!c.remote && !(R_(c).pets.guardian && !R_(c).pets.guardian.st.dead)) { refuse(c, WIZ_TX.noGuardian); return; } play('wiz_wind', .8);
      c.at(.25, 'launch', () => { const P = R_(c)?.pets.guardian; if (P) { glowBurst(c, { x: P.x, y: P.y + 2.5, z: P.z }, { color: VERDANT, size: 2, r: 2, n: 14, light: false }); ringMotes(c.g, P, 1.6, 12, '#d8ff9a', .34, .5, .5); }
        buffed(c, x.dur, { swift: x.speed }); if (c.remote) return; const R = R_(c); R.swift = NOW(c.g) + x.dur; R.timed('swift', c.id, {}, x.dur, VERDANT, null); });
      c.finish(E('WIZ-H-03-07').dur); } },
  // ---- WIZ-H-03-08 Worldtree of Mercy (ULTIMATE): a huge see-through tree rains light for 12 s; everyone under it heals 8% a second
  'SKL-315': { e: E('WIZ-H-03-08'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-03-08'); play('wiz_heal', 1); play('wiz_wood', .8);
      c.at(.4, 'launch', () => { const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        glowBurst(c, { x: P.x, y: P.y + 2, z: P.z }, { color: LIGHT, size: 3.4, r: x.r, n: 28, rays: 14 }); glowRing(c, P, { color: GOLD, r: x.r, life: 1, w: .05 }); glowWall(c, P, { color: '#d8ffb0', r0: 1, r1: x.r, h: 4, life: .8, hot: .6 }); g.shake?.(.15);
        sigil(c, P, x.r * .85, '#e8ffc0', x.dur + .4, 1.2);
        const o = standing(g, 'wiz_worldtree2', WTREE, WTREE_PAL, .5, { x: P.x, y: P.y + 3.4, z: P.z }, .5);
        const A = g.mageAllies;
        persist(g, x.dur, (st, dt) => { billboard(g, o); if (!o.parent) g.scene?.add(o); fade(o, Math.min(1, st.t / .6) * Math.min(1, (x.dur - st.t) / .8)); const gr = Math.max(.02, Math.min(1, st.t / .7)); o.scale.set(gr * (1 + Math.sin(st.t * 1.3) * .03), gr, 1); o.position.y = P.y + 3.4 * gr;
          if ((st.m = (st.m || 0) + dt) > .04) { st.m = 0; const a = Math.random() * TAU, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + 6, P.z + Math.cos(a) * d, Math.random() < .5 ? LIGHT : GOLD, .3, .9, 2, 1.3, 0, -6, 0, .12);
            if ((st.q = (st.q || 0) + 1) % 3 === 0) mote(g, P.x + (Math.random() - .5) * .8, P.y + .2, P.z + (Math.random() - .5) * .8, '#e8ffc0', .5, .9, 1, 1.2, 0, 5, 0, .1); // (the trunk's pillar of light)
            if (st.q % 4 === 0) { const b = Math.random() * TAU, r2 = 1 + Math.random() * 3; mote(g, P.x + Math.sin(b) * r2, P.y + 5 + Math.random() * 2, P.z + Math.cos(b) * r2, '#b8f080', .4, 1.4, 3, 1, Math.sin(st.t) * .6, -1.4, Math.cos(st.t) * .6); } } // (a falling leaf)
          return every(st, dt, x.every, Math.round(x.dur / x.every), () => { glowRing(g, P, { color: GOLD, r: x.r, r0: x.r - .5, life: .6, w: .06 });
            if (c.remote) return; if (A) { for (const a of A.list({ r: x.r, at: P })) A.apply(a, { k: 'heal', pct: x.pct }); } else { const h = g.hero; if (flat(p.pos, P) <= x.r) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * x.pct); } }) || true;
        }, () => o.removeFromParent()); });
      c.finish(E('WIZ-H-03-08').dur); } },
  // ================================================================================================ SUPPORT, job 4
  // ---- WIZ-H-04-01 Breath of Aeolus: a small tornado round the party: 30% of max mana back over 6 s
  'SKL-316': { e: E('WIZ-H-04-01'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-04-01'); play('wiz_wind', 1);
      c.at(.3, 'launch', () => { glowRing(c, p.pos, { color: '#c8f0ff', r: x.r, life: .8, w: .04 });
        persist(g, x.dur, (st, dt) => { if ((st.m = (st.m || 0) + dt) < .04) return true; st.m = 0; const a = st.t * 9, h = (st.t * 3) % 2.6; mote(g, p.pos.x + Math.sin(a) * (.6 + h * .4), p.pos.y + h, p.pos.z + Math.cos(a) * (.6 + h * .4), (st.n++ % 3) ? '#c8f0ff' : ARCANE, .3, .35, 1, 1.2); return true; });
        buffed(c, x.dur, { mana: x.pct }); if (c.remote) return; const A = g.mageAllies;
        if (A) c.flags.n = A.many(A.list({ r: x.r }), { k: 'mana', pct: x.pct, time: x.dur }); else { const h = g.hero; h.mp = Math.min(h.maxMp, h.mp + h.maxMp * x.pct); } });
      c.finish(E('WIZ-H-04-01').dur); } },
  // ---- WIZ-H-04-02 Blessing of the Muses: the whole party double EXP for 15 minutes; once an hour (the server's hour)
  'SKL-317': { e: E('WIZ-H-04-02'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-04-02');
      if (!c.remote) { const R = R_(c); if (!R.longUse('muses', () => { const b = (g.skillFx?.buffs || []).find((q) => q.id === 'wa:exp' && q.skill === c.id); if (b) b.until = 0; })) { refuse(c, WIZ_TX.waiting); g.hero.cds[c.id] = R.longLeft('muses'); return; } }
      play('wiz_chime', 1); play('wa_coin', .7);
      c.at(.35, 'launch', () => { glowRing(c, p.pos, { color: GOLD, r: x.r, life: 1, w: .04 }); glowBurst(c, chest(p, 0, 0, 1.9), { color: GOLD, size: 2.2, r: 2.4, n: 18, rays: 9 });
        for (let k = 0; k < 9; k++) { const a = k * TAU / 9; mote(g, p.pos.x + Math.sin(a) * 1.3, p.pos.y + 2.2, p.pos.z + Math.cos(a) * 1.3, k % 3 ? GOLD : '#ffb0d8', .4, 1, 4, 1.2, 0, .4, 0); } // (the nine Muses)
        if (c.remote) return; c.flags.boon = R_(c).expBoon(x.exp, x.dur); buffed(c, x.dur, { exp: x.exp }); party(c, 'exp', x.r, x.dur, { exp: x.exp }); });
      c.finish(E('WIZ-H-04-02').dur); } },
  // ---- WIZ-H-04-03 Celestial Descent: she rises, both hands up; rays of light on the monsters round her: 8 ticks on up to 10
  'SKL-318': { e: E('WIZ-H-04-03'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-04-03'), e0 = E('WIZ-H-04-03'); play('wiz_rise', 1); lift(c, x.lift, e0.dur);
      c.at(0, null, () => { sigil(c, p.pos, x.r * .7, GOLD, e0.dur, 1.8); glowWall(c, p.pos, { color: LIGHT, r0: .5, r1: 3, h: 3.4, life: .5, hot: .7 }); });
      c.at(.35, null, () => { glowBurst(c, chest(p, 0, 0, 2.2 + x.lift), { color: LIGHT, size: 3.2, r: 2.6, n: 22, rays: 14 }); glowRing(c, p.pos, { color: GOLD, r: 2.4, life: e0.dur - .4, w: .05, y: p.pos.y + 3.2 + x.lift }); }); // (a halo held over her raised hands)
      runStd(c, { impact: (c2, h, ctr, foes, i) => {
        let nb = 0; for (const e of foes) { const T = { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }; arrowLight(g, { x: T.x + .6, y: T.y + 9, z: T.z + .3 }, T, i % 2 ? LIGHT : GOLD, .34, .14);
          if (i % 2 === 0 && nb++ < 5) { glowBeam(c, { x: T.x + .4, y: T.y + 10, z: T.z + .2 }, { x: T.x, y: e.pos.y + .1, z: T.z }, { w: .65, color: i % 4 ? GOLD : LIGHT, life: .22, light: false, sparks: false }); glowRing(c, e.pos, { color: LIGHT, r: 1.4, life: .3, w: .15 }); } }
        if (i % 2 === 0) { glowRing(c, p.pos, { color: LIGHT, r: x.r, life: .35, w: .08 }); play('wiz_chime', .4); }
        hitFx(c, foes, LIGHT); } }); } },
  // ---- WIZ-H-04-05 Absolution: every debuff off the whole party at once
  'SKL-320': { e: E('WIZ-H-04-05'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-04-05'); play('wiz_heal', .9);
      c.at(.2, 'launch', () => { glowRing(c, p.pos, { color: '#e8fff8', r: x.r, life: .7, w: .04 }); glowBurst(c, chest(p, 0, 0, 1.2), { color: '#e8fff8', size: 1.8, r: 1.8, n: 14, rays: 6, light: false });
        if (c.remote) return; const A = g.mageAllies; c.flags.n = A ? A.many(A.list({ r: x.r }), { k: 'cleanse', n: Infinity }) : 0; });
      c.finish(E('WIZ-H-04-05').dur); } },
  // ---- WIZ-H-04-06 Wings of Salvation (ULTIMATE): huge wings strike fast at everything near and heal everyone near at once
  'SKL-321': { e: E('WIZ-H-04-06'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-04-06'), e0 = E('WIZ-H-04-06'); play('wiz_wings', 1);
      // (visual pass: a halo gathers over her, then the two wings unfurl from her shoulders and BEAT with every strike; a turning sigil
      // under her and a wall of light at the unfurl; feathers fall. Draws: 2 wings, 1 sigil, 1 wall, an arc a beat at most 2 alive)
      c.at(.05, null, () => { for (let k = 0; k < 14; k++) { const a = k * TAU / 14; mote(g, p.pos.x + Math.sin(a) * 1.6, p.pos.y + 2.6, p.pos.z + Math.cos(a) * 1.6, k % 2 ? LIGHT : GOLD, .34, .3, 1, 1.4, -Math.sin(a) * 5, -.5, -Math.cos(a) * 5, .1); } glowDot(c, chest(p, 0, 0, 2.5), { color: GOLD, size: 1.2, life: .3, grow: 1 }); });
      c.at(.3, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1.6), { color: LIGHT, size: 3.4, r: x.r, n: 28, rays: 14 }); glowWall(c, p.pos, { color: GOLD, r0: .8, r1: x.r, h: 3.2, life: .6, hot: .6 }); g.shake?.(.2);
        const G = ghost(c), A = g.mageAllies, life = x.first + x.ticks * x.every;
        sigil(c, p.pos, x.r * .8, GOLD, life + .3, 1.6);
        const wr = pv('wiz_wing_r', WING_R, WING_PAL, { px: .2, opacity: .95 }), wl = pv('wiz_wing_l', WING_L, WING_PAL, { px: .2, opacity: .95 }), half = 16 * .2 / 2;
        wr.userData.inner.position.x = half; wl.userData.inner.position.x = -half; wr.userData.wizLook = wl.userData.wizLook = true; const WS = [wr, wl]; g.scene?.add(wr); g.scene?.add(wl);
        const cam = () => g.skillFx?.camera;
        persist(g, life, (st, dt) => {
          const y = p.pos.y + 1.55 + (p.lift || 0), open = Math.max(.02, Math.min(1, st.t / .45)), un = open < 1 ? open * (1.15 - .15 * open) : 1, flap = (st.f = Math.max(0, (st.f || 0) - dt * 4)), k = Math.min(1, (life - st.t) / .4);
          const beat = Math.sin(st.t * 5) * .1 + flap * .55;
          for (let wi = 0; wi < 2; wi++) { const o = WS[wi], sd = wi ? -1 : 1; if (!o.parent) g.scene?.add(o); o.position.set(p.pos.x, y, p.pos.z); const C = cam(); if (C?.quaternion) o.quaternion.copy(C.quaternion); o.rotateZ(sd * (beat - .15)); o.scale.set(un, un * (1 - flap * .2), 1); fade(o, Math.min(1, st.t / .25) * k); }
          if ((st.m = (st.m || 0) + dt) > .06) { st.m = 0; const sd = Math.random() < .5 ? 1 : -1, d = 1 + Math.random() * 2.6; mote(g, p.pos.x + sd * d * .8, y + .4 + Math.random(), p.pos.z + (Math.random() - .5), Math.random() < .3 ? '#a8d4ff' : LIGHT, .3, 1.1, 3, 1.1, (Math.random() - .5) * .6, -1.2, (Math.random() - .5) * .6); }
          if (st.t < x.first) return true; st.w ||= { a: 0, n: 0 };
          return every(st.w, dt, x.every, x.ticks, (i) => { st.f = 1; play('wiz_wings', .35); glowRing(g, p.pos, { color: LIGHT, r: x.r, life: .3, w: .1 });
            if (i % 2 === 0) glowArc(G, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, (p.facing || 0) + i * 1.3, { r0: 1, r1: x.r, span: 3.2, color: i % 4 ? GOLD : LIGHT, head: .12, tail: 1, life: .28, n: 8, light: false, thick: 1.3, raw: true });
            for (let k2 = 0; k2 < 10; k2++) { const a = k2 * TAU / 10 + i; mote(g, p.pos.x, p.pos.y + 1.6, p.pos.z, k2 % 2 ? LIGHT : GOLD, .5, .28, 2, 1.5, Math.sin(a) * 22, 0, Math.cos(a) * 22, .12); }
            if (i === x.ticks - 1) { glowBurst(G, chest(p, 0, 0, 1.6), { color: GOLD, size: 3, r: x.r, n: 20, rays: 12 }); glowWall(G, p.pos, { color: LIGHT, r0: 1, r1: x.r * 1.1, h: 2.4, life: .5, hot: .8, raw: true }); }
            if (c.remote) return;
            for (const e of G.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: e0.cap, los: false })) if (G.core.strike(G, e, x.tickBeu, { phase: 'tick', from: p.pos, knock: .1 })) glowDot(g, mid(e), { color: LIGHT, size: 1.3, life: .22, flare: true });
            if (A) for (const a of A.list({ r: x.r })) A.apply(a, { k: 'heal', pct: x.heal }); else { const h = g.hero; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * x.heal); } }) || true;
        }, () => { wr.removeFromParent(); wl.removeFromParent(); wr.userData.inner.position.x = 0; wl.userData.inner.position.x = 0; }); });
      c.finish(e0.dur); } },
  // ================================================================================================ SUPPORT, job 5
  // ---- WIZ-H-05-02 Eclipse Incarnate: the two demons merge into a giant being; beams of light end every monster of the map for
  // 2 minutes (a boss takes the beam's blow); the wait is the server's (420 s from the cast)
  'SKL-323': { e: E('WIZ-H-05-02'),
    run(c) { const p = c.p, g = c.g, x = X('WIZ-H-05-02');
      if (!c.remote) { const R = R_(c); if (!R.longUse('eclipse', () => { if (R.inc) R.inc.st.life = 0; })) { refuse(c, WIZ_TX.waiting); g.hero.cds[c.id] = R.longLeft('eclipse'); return; } }
      play('wiz_void', 1); play('wiz_wings', .8);
      c.kit.add(null, .5, (en) => { const k = Math.min(1, en.t / .5); for (const sd of [1, -1]) { const a = (p.facing || 0) + sd * PI * .5 + k * PI * 1.5 * sd, r = 1.2 * (1 - k) + .2; // (the twins spiral up and meet)
        mote(g, p.pos.x + Math.sin(a) * r, p.pos.y + 1.6 + k * 2.4, p.pos.z + Math.cos(a) * r, sd > 0 ? '#fff8e0' : '#3a2a5e', .6, .35, 1, sd > 0 ? 1.5 : .8, 0, 0, 0, .1); } });
      c.at(.5, 'launch', () => { glowBurst(c, { x: p.pos.x, y: p.pos.y + 4, z: p.pos.z }, { color: '#fff8e0', size: 4.2, r: 5, n: 32, rays: 16 }); ringMotes(g, p.pos, 3.5, 20, VOID, .5, .7, .4); g.shake?.(.4);
        glowWall(c, p.pos, { color: '#fff4d0', r0: 1, r1: 9, h: 4, life: .7, hot: .8 }); glowWall(c, p.pos, { color: VOID, r0: .6, r1: 6, h: 2.6, life: .8, delay: .12 }); sigil(c, p.pos, 5, '#ffd060', 3, 2);
        buffed(c, x.dur, { incarnate: 1 }); if (c.remote) return; R_(c).incarnate(c); });
      c.finish(E('WIZ-H-05-02').dur); } },
};
