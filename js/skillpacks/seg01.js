// Skill rework (v31), segment 1 pack: the authored look, sound and icon of the reference slice (skill_001-006 and the first
// ultimate, skill_085). Mechanics come from the data (js/skilldata/seg01.js) through runStd (skillstd.js); every visual here
// is a kit piece owned by the cast (skillkit.js), so a cancelled cast leaves nothing behind.
//
// A pack entry: { run(c) (fills the cast's timeline; usually runStd(c, hooks)), icon(d, colour) (the 24 px figure on a Px),
//   sfx: { name: audio.js def } (registered with addSfx at load) }. An id with no entry here plays the PLACEHOLDER look.
import * as THREE from '../three.module.min.js';
import { runStd } from '../skillstd.js';
import { voxel, setOpacity, runeSprite, shadeHex } from '../skillkit.js';
import { audio } from '../audio.js';

const PI = Math.PI;
const play = (n, vol = 1.2) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const fwd = (f, d) => ({ x: Math.sin(f) * d, z: Math.cos(f) * d });
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });

// ------------------------------------------------------------------------------------------------ voxel masks
// a stone fist punching right (+x), drawn as seen from above (it is laid flat: her camera looks down on it): the forearm with
// a gold bracer, four finger rows ending in pale knuckles, the thumb on the near side
const FIST = [
  '........TTT....',
  '.......TLLTT...',
  'DGGGD.DSSSSSSKD',
  'SSSSGDSLLLLLLKD',
  'SMMSGDSMMMMMMKD',
  'SSSSGDSLLLLLLKD',
  'SMMSGDSMMMMMMKD',
  'DGGGD.DSSSSSSKD',
];
const FIST_PAL = { S: '#7a6046', M: '#9a7e5a', L: '#c4a87c', D: '#2e2016', G: '#ffc23a', T: '#a08060', K: '#f4e4bc' };
// the titan's fist, seen from the front, knuckles down (the slam): forearm, a gold bracer of runes, the back of the hand,
// the thumb across the fingers, four knuckles
const TITAN = [
  '....DSSSSSSD....',
  '....SLLLLLLS....',
  '....SLMMMMLS....',
  '...DGGRGGRGGD...',
  '...DGGGGGGGGD...',
  '..DSSSSSSSSSSD..',
  '.DSLLLLLLLLLLSD.',
  '.SLLMMMMMMMLLLS.',
  '.SLTTTTTTTMLLLS.',
  '.STTTTTTTTTLLLS.',
  '.SDTTTTTTTDMLLS.',
  '.SLLDLLDLLDLLLS.',
  '.SMMDMMDMMDMMMS.',
  '.DKKDKKDKKDKKKD.',
  '..DD.DD.DD.DDD..',
];
const TITAN_PAL = { S: '#6e5638', M: '#9c8058', L: '#c8ac80', D: '#2a1c10', G: '#f0a828', R: '#fff4b0', T: '#8a7050', K: '#f4e4bc' };
// the ember needle: a rune-feather pointing right
const FEATHER = [
  '..OO.......',
  '.OYYO......',
  'OYYWWWWWYO.',
  'OYWWWWWWWWY',
  'OYYWWWWWYO.',
  '.OYYO......',
  '..OO.......',
];
const FEATHER_PAL = { O: '#c8401a', Y: '#ff9a3a', W: '#ffe9a0' };
// a bronze slash crescent (diagonal)
const SLASH = [
  '...........BW',
  '.........BBW.',
  '.......BBWW..',
  '.....BBWW....',
  '...BBWW......',
  '.BBWW........',
  'BW...........',
];
const SLASH_PAL = { B: '#d89a48', W: '#fff2c8' };
// Olympian Focus: a laurel wreath round a sun, a red ribbon under it
const LAUREL = [
  '....GG.GG....',
  '..GG.....GG..',
  '.G...YYY...G.',
  '.G..YWWWY..G.',
  'G..YWWWWWY..G',
  'G..YWWWWWY..G',
  'G..YWWWWWY..G',
  '.G..YWWWY..G.',
  '.G...YYY...G.',
  '..GG.....GG..',
  '....G...G....',
  '.....RRR.....',
  '....R...R....',
];
const LAUREL_PAL = { G: '#7ad05a', Y: '#ffcf5a', W: '#fff6c8', R: '#d83a3a' };

// a voxel model facing the camera (a slash, a glyph), rotated in its own plane by `rot`
function billboard(c, rows, pal, pos, o, life, upd) {
  const grp = voxel(rows, pal, o); grp.position.set(pos.x, pos.y, pos.z);
  return c.kit.add(grp, life, (e, k, dt, cam) => { if (cam) { grp.quaternion.copy(cam.quaternion); grp.rotateZ(o.rot || 0); } return upd?.(e, k, dt); });
}

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Titan Knuckle: a stone fist punches out of her stance; gold ring, chips, a crack, the foe reels
  skill_001: {
    run(c) {
      const p = c.p, f = p.facing;
      play('sfx_001_whoosh', .9);
      const fist = voxel(FIST, FIST_PAL, { px: .12, depth: 3 }), hold = new THREE.Group(); fist.rotation.x = -PI / 2; hold.add(fist);
      c.kit.add(hold, .6, (e) => {
        const t = e.t, q = Math.min(1, t / .22), d = .5 + 1.4 * q * q - Math.max(0, t - .26) * 1.2;
        const P = at(p, p.facing, d, 1.05); hold.position.set(P.x, P.y, P.z); hold.rotation.set(0, p.facing - PI / 2, 0);
        hold.scale.setScalar(t < .07 ? .5 + t / .07 * .5 : 1); setOpacity(fist, t < .3 ? 1 : Math.max(0, 1 - (t - .3) / .28));
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0], P = tg ? { x: tg.pos.x, y: tg.pos.y, z: tg.pos.z } : at(p, p.facing, 1.8, 0);
          c.kit.flash({ x: P.x, y: P.y + 1.05, z: P.z }, { color: '#ffd24a', r: 1.8, life: .2 });
          c.kit.shock(P, { color: '#ffcf5a', r0: .3, r1: 1.7, life: .32 });
          c.kit.debris({ x: P.x, y: P.y + .9, z: P.z }, { n: 4, colors: ['#9a8468', '#cdb894', '#5a4a3a'], size: .15, speed: 3.6, up: 4.5, life: .9, a0: p.facing - .9, spread: 1.8 });
          c.kit.groundMark(P, { kind: 'crack', r: 1.15, color: '#e0b070', life: 1.4 });
          play('sfx_001_hit'); if (tg) { c.g.hitstop?.(.05); c.g.shake?.(.12); }
        },
      });
    },
    icon(d) {
      d.disk(12, 12, 10, '#3a2a1a'); for (let i = 0; i < 8; i++) { const a = i * PI / 4; d.line(12 + Math.cos(a) * 7, 12 + Math.sin(a) * 7, 12 + Math.cos(a) * 10, 12 + Math.sin(a) * 10, '#ffcf5a'); }
      d.poly([[5, 9], [11, 6], [18, 6], [20, 9], [20, 16], [17, 19], [9, 19], [5, 15]], '#a08a6a');
      for (const x of [11, 14, 17]) d.line(x, 7, x, 12, '#5a4a3a'); d.line(8, 10, 18, 10, '#d8c8a0'); d.rect(5, 15, 7, 2, '#ffcf5a'); d.poly([[6, 15], [10, 13], [12, 17], [8, 19]], '#8a7458');
    },
    sfx: {
      sfx_001_whoosh: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.4, fc: [[0, 500], [.16, 1700]], a: .03, d: .12, v: .35 }); } },
      sfx_001_hit: { rv: .25, f(A, t) { A.tone(t, { fc: [[0, 150], [.12, 48]], a: .002, d: .2, v: .75 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .16, v: .9 }); A.metal(t + .01, 1318.5, [1, 2.4, 3.9], [.4, .2, .1], [.5, .3, .2], .07); A.crk(t, .14, [70, 10], .25, 2500, 'bandpass', 1); } },
    },
  },

  // ---- Ember Needle: embers gather, a rune-feather flies with a trail, bursts into flame and leaves the foe burning
  skill_002: {
    run(c) {
      const p = c.p;
      play('sfx_002_gather', .9);
      c.kit.core(at(p, p.facing, .55, 1.25), { color: '#ff8a3a', r: .06, life: .26, upd: (e, k) => { const P = at(p, p.facing, .55, 1.25); e.obj.position.set(P.x, P.y, P.z); e.obj.scale.setScalar(1 + k * 2.2); } });
      for (let i = 0; i < 6; i++) c.at(i * .035, null, () => { const P = at(p, p.facing + (Math.random() - .5) * 2, .9 + Math.random() * .5, .7 + Math.random() * 1.2); c.g.fx?.spawn?.(new THREE.Vector3(P.x, P.y, P.z), 1, { colors: ['#ffb050', '#ff6a2a', '#ffe9a0'], speed: .6, gravity: -1.5, life: .3, size: .08 }); });
      runStd(c, {
        launch(c, from) {
          play('sfx_002_fly', .9);
          const inner = voxel(FEATHER, FEATHER_PAL, { px: .075, depth: 2, outline: '#3a0e04' }), grp = new THREE.Group(); inner.rotation.y = -PI / 2; grp.add(inner);
          grp.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(grp, 2, (e, k, dt) => { inner.rotation.x += dt * 14; });
          c.kit.trail(() => (ent.dead ? null : grp.position), { color: '#ff8a3a', size: .11, life: .28, dur: 1.2, every: .018, rise: .5 });
          return ent;
        },
        contact(c, P, foe) {
          const Y = foe ? foe.pos.y + 1.1 : P.y;
          c.kit.flash({ x: P.x, y: Y, z: P.z }, { color: '#ff8a3a', r: 1.5, life: .22 });
          c.kit.shock({ x: P.x, y: P.y, z: P.z }, { color: '#ffb050', r0: .2, r1: 1.1, life: .3 });
          c.kit.groundMark({ x: P.x, y: P.y, z: P.z }, { kind: 'scorch', r: .75, color: '#ff8a3a', life: 1.6 });
          c.kit.debris({ x: P.x, y: Y, z: P.z }, { n: 5, colors: ['#ff8a3a', '#ffe06a', '#c8401a'], size: .08, speed: 3, up: 3, life: .55 });
          play('sfx_002_ignite');
        },
      });
    },
    icon(d) {
      d.poly([[3, 21], [9, 13], [11, 15]], '#c8401a'); d.poly([[6, 18], [16, 6], [20, 4], [18, 8], [8, 20]], '#ff9a3a'); d.line(8, 17, 18, 6, '#ffe9a0');
      for (const [x, y] of [[13, 12], [11, 9], [16, 13]]) d.p(x, y, '#ffe06a'); d.poly([[4, 22], [2, 19], [5, 17], [7, 20]], '#ffe06a'); d.disk(4, 20, 1.2, '#ffffff');
    },
    sfx: {
      sfx_002_gather: { rv: .2, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 300], [.25, 900]], a: .05, d: .2, v: .07 }); A.crinkle(t, .25, .3, 3000, 1.5); } },
      sfx_002_fly: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2600], [.3, 1100]], a: .01, d: .25, v: .28 }); } },
      sfx_002_ignite: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 4200], [.3, 600]], a: .002, d: .32, v: .75 }); A.tone(t, { fc: [[0, 230], [.2, 90]], d: .2, v: .3 }); A.crk(t, .45, [90, 8], .3, 3000); } },
    },
  },

  // ---- Aegis Pulse: a bronze shield sigil under her, a low shockwave, three rings of rock cubes hopping out
  skill_003: {
    run(c) {
      const p = c.p;
      play('sfx_003_brace');
      c.kit.groundMark(p.pos, { kind: 'shield', r: 1.6, color: '#e0a850', life: 1, grow: .3, fade: .4, rot: p.facing });
      runStd(c, {
        impact(c, h, ctr) {
          const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          c.kit.wall(P, { color: '#e8b060', r0: .6, r1: 3.6, h: .55, layers: 3, life: .45 });
          c.kit.shock(P, { color: '#ffd8a0', r0: .4, r1: 3.8, life: .42 });
          c.kit.flash({ x: P.x, y: P.y + .4, z: P.z }, { color: '#ffcf5a', r: 1.4, life: .16 });
          [1.1, 2.1, 3.1].forEach((r0, i) => c.at(c.t + i * .06, null, () => c.kit.debris(P, { n: 6 + i * 2, r0, colors: ['#9a8468', '#b8a27a', '#6a5638'], size: .17, speed: 1.4, up: 3.2 - i * .4, life: .7, gravity: 18 })));
          play('sfx_003_wave'); c.g.shake?.(.2);
        },
      });
    },
    icon(d) {
      d.ring(12, 12, 10, '#e8b060', PI * .1, PI * .9, 2); d.ring(12, 12, 10, '#e8b060', PI * 1.1, PI * 1.9, 2);
      d.disk(12, 12, 7, '#a86a2a'); d.disk(12, 12, 5.5, '#d89a48'); for (let i = 0; i < 8; i++) { const a = i * PI / 4; d.line(12, 12, 12 + Math.cos(a) * 5, 12 + Math.sin(a) * 5, '#ffe9a0'); } d.disk(12, 12, 1.8, '#fff6c8');
      for (const [x, y] of [[2, 20], [21, 19], [3, 4], [20, 4]]) d.rect(x, y, 2, 2, '#9a8468');
    },
    sfx: {
      sfx_003_brace: { rv: .35, f(A, t) { A.metal(t, 392, [1, 2.76, 5.4, 8.9], [.6, .4, .25, .1], [1, .7, .45, .3], .14); } },
      sfx_003_wave: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1600], [.5, 200]], a: .005, d: .5, v: 1 }); A.tone(t, { fc: [[0, 90], [.4, 40]], d: .4, v: .6 }); A.crk(t + .05, .4, [50, 5], .3, 1500, 'bandpass', 1); } },
    },
  },

  // ---- Viper's Brand: three venom glyphs spiral from her palm into the foe, a brand flashes, poison drips
  skill_004: {
    run(c) {
      const p = c.p, keys = ['PS', 'XI', 'OM'];
      play('sfx_004_hiss', .9);
      runStd(c, {
        windup(c) {
          const T0 = .08, T1 = .5;
          for (let i = 0; i < 3; i++) {
            const s = runeSprite(keys[i], i === 1 ? '#c8ff8a' : '#8fe05a', .85);
            c.kit.trail(() => (s.visible ? s.position : null), { color: i === 1 ? '#8fe05a' : '#3f8a2a', size: .14, life: .3, dur: T1 + .05, every: .018, jitter: .08 });
            c.kit.add(s, T1 + .05, (e) => {
              const q = Math.max(0, Math.min(1, (e.t - T0) / (T1 - T0))); s.visible = e.t >= T0;
              const A = at(p, p.facing, .6, 1.3), tg = c.markTgt, B = tg && !tg.dead ? { x: tg.pos.x, y: tg.pos.y + (tg.T?.height || 1.8) * .7, z: tg.pos.z } : at(p, p.facing, 6, 1);
              const ang = q * PI * 3 + i * PI * 2 / 3, rad = .7 * (1 - q) * Math.sin(PI * Math.min(1, q * 1.2) + .3), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
              s.position.set(A.x + dx * q + nx * Math.cos(ang) * rad, A.y + (B.y - A.y) * q + Math.sin(ang) * rad, A.z + dz * q + nz * Math.cos(ang) * rad);
              s.material.opacity = q > .9 ? (1 - q) * 10 : 1;
              if (Math.random() < .25 && q > 0) c.g.fx?.spawn?.(s.position.clone(), 1, { colors: ['#5ac040', '#1e4a18'], speed: .3, gravity: 3, life: .4, size: .07 });
            });
          }
        },
        impact(c, h, ctr, foes) {
          const tg = foes[0] || c.markTgt, P = tg ? tg.pos : at(p, p.facing, 6, 0), hy = (tg?.T?.height || 1.8) * .7;
          c.kit.flash({ x: P.x, y: P.y + hy, z: P.z }, { color: '#8fe05a', r: 1.3, life: .2 });
          c.kit.groundMark(P, { kind: 'venom', r: 1, color: '#5ac040', life: 3.6, fade: .5 });
          c.kit.shock(P, { color: '#8fe05a', r0: .2, r1: 1.2, life: .3 });
          if (tg) { const sp = runeSprite('PS', '#c8ff8a', .45); c.kit.add(sp, 4, (e, k) => { if (tg.dead) return false; sp.position.set(tg.pos.x, tg.pos.y + (tg.T?.height || 1.8) + .55 + Math.sin(e.t * 5) * .05, tg.pos.z); sp.material.opacity = k > .85 ? (1 - k) / .15 : .9; if (!c.core.statusOn(tg, 'poison').length && e.t > .2) return false; }); }
          play('sfx_004_brand');
        },
      });
    },
    icon(d) {
      d.poly([[3, 12], [12, 6], [21, 12], [12, 18]], '#1e4a18'); d.disk(12, 12, 4, '#8fe05a'); d.rect(11, 9, 2, 6, '#0a1a08');
      for (const [x, y, k] of [[4, 4, '#c8ff8a'], [19, 5, '#8fe05a'], [6, 20, '#8fe05a']]) { d.line(x - 1, y - 1, x + 1, y + 1, k); d.line(x + 1, y - 1, x - 1, y + 1, k); }
      d.p(17, 19, '#8fe05a'); d.p(17, 21, '#5ac040'); d.p(18, 22, '#5ac040');
    },
    sfx: {
      sfx_004_hiss: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', f: 4200, a: .05, h: .2, d: .25, v: .25, am: [24, .6] }); A.tone(t, { w: 'sine', fc: [[0, 880], [.45, 640]], a: .05, d: .3, v: .045, vib: [7, 30] }); } },
      sfx_004_brand: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, f: 1200, d: .15, v: .5 }); A.tone(t, { fc: [[0, 300], [.15, 120]], d: .15, v: .3 }); A.tone(t + .1, { fc: [[0, 1500], [.05, 700]], d: .06, v: .12 }); A.tone(t + .22, { fc: [[0, 1300], [.05, 650]], d: .06, v: .08 }); } },
    },
  },

  // ---- Quickstep Lunge: she shoots forward through the line, afterimages behind her, a dust streak and sparks at her
  //      feet; a bronze slash on each foe she crosses, a crossed slash and a ring where she ends
  skill_005: {
    run(c) {
      const p = c.p; let lastImg = -1, lastSpark = -1;
      runStd(c, {
        dashStart(c) {
          play('sfx_005_dash');
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .12, z: p.pos.z }), { color: '#a88458', size: .2, life: .45, dur: .4, every: .02, jitter: .2, stopAt: .75 });
        },
        dashStep(c, pos) {
          if (c.t - lastImg > .05) { lastImg = c.t; c.kit.afterimage(p.rig, { color: '#ffcf8a', op: .45, life: .3 }); }
          if (c.t - lastSpark > .06) { lastSpark = c.t; c.g.fx?.spawn?.(pos.clone().setY(pos.y + .1), 3, { colors: ['#ffd24a', '#fff2b0'], speed: 2.2, gravity: 10, life: .3, size: .07 }); }
        },
        impact(c, h, ctr, foes) {
          if (h.phase === 'path') {
            for (const f of foes) { billboard(c, SLASH, SLASH_PAL, { x: f.pos.x, y: f.pos.y + 1.1, z: f.pos.z }, { px: .11, depth: 1, rot: -.35, outline: '#3a2008' }, .26, (e, k) => { e.obj.scale.setScalar(.7 + k * .5); setOpacity(e.obj, 1 - k); }); c.kit.flash({ x: f.pos.x, y: f.pos.y + 1.1, z: f.pos.z }, { color: '#ffcf8a', r: 1.1, life: .14 }); }
            if (foes.length) { play('sfx_005_cut'); c.g.hitstop?.(.04); }
          } else { // the thrust at the end
            const P = at(p, p.facing, 1.1, 1.05);
            billboard(c, SLASH, SLASH_PAL, P, { px: .13, depth: 1, rot: -.4, outline: '#3a2008' }, .32, (e, k) => { e.obj.scale.setScalar(.8 + k * .5); setOpacity(e.obj, 1 - k); });
            billboard(c, SLASH, SLASH_PAL, P, { px: .13, depth: 1, rot: PI / 2 - .4, outline: '#3a2008' }, .32, (e, k) => { e.obj.scale.setScalar(.8 + k * .5); setOpacity(e.obj, 1 - k); });
            c.kit.shock(p.pos, { color: '#e8b060', r0: .3, r1: 1.9, life: .3 });
            c.kit.flash(P, { color: '#fff2c8', r: 1.4, life: .16 });
            play('sfx_005_thrust'); if (foes.length) c.g.shake?.(.12);
          }
        },
      });
    },
    icon(d) {
      for (const [y, x0, x1] of [[9, 1, 6], [13, 2, 8], [17, 1, 5]]) d.line(x0, y, x1, y, '#a88458');
      d.disk(13, 6, 2.2, '#e0b070'); d.poly([[9, 10], [15, 9], [14, 15], [17, 21], [14, 21], [12, 16], [9, 20], [7, 19], [10, 14]], '#c8884a');
      d.line(14, 11, 22, 4, '#fff2c8', 2); d.line(15, 11, 22, 5, '#d89a48'); d.p(22, 3, '#ffffff');
    },
    sfx: {
      sfx_005_dash: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 500], [.25, 3000]], a: .02, d: .25, v: .6 }); A.crk(t, .3, [120, 30], .15, 4000); } },
      sfx_005_cut: { gap: .05, rv: .2, f(A, t) { A.metal(t, 1046.5, [1, 2.1, 3.3], [.5, .3, .2], [.25, .18, .1], .1); A.nz(t, { type: 'highpass', f: 3000, d: .06, v: .5 }); } },
      sfx_005_thrust: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 800], [.1, 3000]], d: .1, v: .5 }); A.metal(t + .02, 784, [1, 2.7, 4.1], [.5, .3, .2], [.4, .3, .2], .13); A.tone(t, { fc: [[0, 160], [.1, 60]], d: .12, v: .5 }); } },
    },
  },

  // ---- Olympian Focus: a laurel-and-sun glyph flares behind her torso; three gold motes circle her shoulders while it lasts
  skill_006: {
    run(c) {
      const p = c.p, dur = c.e.buff.dur;
      play('sfx_006_bless');
      const glyph = voxel(LAUREL, LAUREL_PAL, { px: .085, depth: 1, outline: '#2a1a08' });
      c.kit.add(glyph, 1.9, (e, k, dt, cam) => {
        const t = e.t, P = at(p, p.facing, -.42, 1.4 + (p.lift || 0)); glyph.position.set(P.x, P.y, P.z); if (cam) glyph.quaternion.copy(cam.quaternion);
        glyph.scale.setScalar(t < .2 ? .4 + t / .2 * .6 : 1 + Math.sin(t * 6) * .03); setOpacity(glyph, t < 1.3 ? .95 : Math.max(0, .95 * (1 - (t - 1.3) / .6)));
      });
      c.kit.runes(p.pos, { n: 5, r: .9, color: '#ffcf5a', life: .9, rise: 1.2, size: .38, seed: 3 });
      for (let i = 0; i < 3; i++) {
        c.kit.core(p.pos, { color: '#ffd24a', r: .07, life: dur, upd: (e) => {
          if (!c.core.activeBuffs().some((b) => b.id === c.id)) return e.kill();
          const a = c.t * 3.2 + i * PI * 2 / 3, P = at(p, p.facing, 0, 1.45 + Math.sin(c.t * 4 + i) * .12 + (p.lift || 0));
          e.obj.position.set(P.x + Math.cos(a) * .62, P.y, P.z + Math.sin(a) * .62);
          if (Math.random() < .12) c.g.fx?.spawn?.(e.obj.position.clone(), 1, { colors: ['#ffe9a0'], speed: .2, gravity: 1, life: .3, size: .05 });
        } });
      }
      runStd(c, { buffAt: .1, tail: dur + .1 });
    },
    icon(d) {
      d.disk(12, 11, 5, '#ffcf5a'); d.disk(12, 11, 3.2, '#fff6c8');
      for (let i = 0; i < 9; i++) { const a = PI * .62 + i / 8 * PI * .9; d.disk(12 + Math.cos(a) * 9, 11 + Math.sin(a) * 9, 1.3, '#7ad05a'); const b = PI * .38 - i / 8 * PI * .9; d.disk(12 + Math.cos(b) * 9, 11 + Math.sin(b) * 9, 1.3, '#7ad05a'); }
      d.line(9, 21, 12, 19, '#d83a3a'); d.line(15, 21, 12, 19, '#d83a3a');
    },
    sfx: {
      sfx_006_bless: { rv: .7, f(A, t) { A.choir(t, [67, 71, 74, 79], .05, .2, .6, .1); A.pl(t, 79, .28); A.pl(t + .12, 83, .22); A.metal(t, 2093, [1, 2.4], [.3, .15], [.8, .5], .035); } },
    },
  },

  // ---- TITAN'S FIRST FALL (ultimate I): a translucent titan fist rises behind her while a warning ring closes; it slams
  //      down: cracked-earth rings race out, slabs tumble, gold runes flash in the fractures; three ground shocks follow
  skill_085: {
    run(c) {
      const p = c.p, R = c.e.radius, IMP = c.e.hits[0].at, f0 = p.facing;
      const C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      p.inv = Math.max(p.inv || 0, IMP + .1);
      play('sfx_085_rise', 1.1);
      c.kit.telegraph(C0, { r: R, life: IMP, color: '#ffb040' });
      c.kit.runes(C0, { n: 8, r: R * .55, color: '#ffcf5a', life: 1.2, rise: 1.5, size: .6, delay: .06, spin: .5 });
      // the titan's fist: rises behind her to its height, hangs, then falls on the centre
      // (solid, facing the camera's yaw so its depth shows from her high camera; a gold aura ring pulses round it: spectral)
      const fist = voxel(TITAN, TITAN_PAL, { px: .25, depth: 2, outline: '#1a1008' }), aura = voxel(TITAN, { S: '#ffcf5a', M: '#ffcf5a', L: '#ffe9a0', D: '#ffcf5a', G: '#fff6c0', R: '#ffffff', T: '#ffcf5a', K: '#ffffff' }, { px: .25, depth: 2, opacity: .28, outline: false });
      aura.scale.setScalar(1.12); fist.add(aura);
      c.kit.add(fist, IMP + .75, (e, k, dt, cam) => {
        const t = e.t, back = fwd(f0, -2.6);
        let y, bx = back.x, bz = back.z;
        if (t < 1.05) { const q = Math.min(1, t / 1.05); y = -3 + 9.4 * (1 - (1 - q) ** 3); }
        else if (t < IMP - .2) y = 6.4 + Math.sin((t - 1.05) * 12) * .08;
        else if (t < IMP) { const q = (t - (IMP - .2)) / .2; y = 6.4 - 5.2 * q * q; bx *= 1 - q; bz *= 1 - q; }
        else { y = 1.2 - (t - IMP) * 1.4; bx = 0; bz = 0; }
        fist.position.set(C0.x + bx, C0.y + y, C0.z + bz);
        if (cam) fist.quaternion.copy(cam.quaternion); // (faces her camera: from above a standing fist would show only its top)
        const op = t < .25 ? t / .25 : t > IMP + .25 ? Math.max(0, 1 - (t - IMP - .25) / .5) : 1;
        setOpacity(fist, op); setOpacity(aura, .2 + .15 * Math.sin(t * 14)); fist.scale.setScalar(t < .25 ? .6 + t / .25 * .4 : 1);
      });
      c.at(IMP - .2, null, () => play('sfx_085_fall', 1.1));
      runStd(c, {
        tail: .6,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'impact') {
            const g = c.g;
            g.shake?.(.75); g.hitstop?.(.12); g.flash?.(.12, '#fff0b0');
            play('sfx_085_impact', 1.3); c.at(c.t + .35, null, () => play('sfx_085_tail', 1));
            c.kit.flash({ x: C0.x, y: C0.y + 1.2, z: C0.z }, { color: '#ffd24a', r: 4.2, life: .28 });
            c.kit.groundMark(C0, { kind: 'crack', r: R * .72, color: '#ffcf5a', life: 3.6, grow: .08, fade: .4 });
            c.kit.groundMark(C0, { kind: 'scorch', r: R * .35, color: '#e0b070', life: 3, fade: .5, lift: .05 });
            c.kit.wall(C0, { color: '#e8c070', r0: .8, r1: R, h: 1.1, layers: 4, life: .55 });
            c.kit.shock(C0, { color: '#ffd8a0', r0: .5, r1: R * 1.05, life: .6 });
            c.at(c.t + .12, null, () => c.kit.shock(C0, { color: '#c89048', r0: .5, r1: R * .8, life: .55 }));
            c.kit.debris(C0, { n: 9, slab: true, colors: ['#b8a27a', '#8a7454', '#e8d8a8'], size: .55, speed: 5.5, up: 8, life: 1.6, r0: 1.2, gravity: 18 });
            c.kit.debris(C0, { n: 10, colors: ['#9a8468', '#cdb894', '#6a5638'], size: .2, speed: 7, up: 6, life: 1.1, r0: .6 });
            // gold runes flashing in the fractures
            for (let j = 0; j < 2; j++) c.at(c.t + .08 + j * .14, null, () => c.kit.runes(C0, { n: 6, r: 2.2 + j * 2.1, color: '#ffe9a0', life: .55, rise: .5, size: .5, y: .15, seed: j * 5, spin: .2 }));
          } else {
            play('sfx_085_shock', 1);
            c.kit.shock(C0, { color: '#e8b060', r0: 1.5, r1: R, life: .4, opacity: .85 });
            c.kit.debris(C0, { n: 6, colors: ['#9a8468', '#b8a27a'], size: .16, speed: 1.6, up: 3, life: .6, r0: 2 + i * 1.6 });
            c.g.shake?.(.18);
          }
        },
      });
    },
    icon(d) {
      d.rect(1, 18, 22, 5, '#5a4a3a'); d.line(12, 18, 6, 22, '#ffcf5a'); d.line(12, 18, 18, 22, '#ffcf5a'); d.line(12, 18, 12, 23, '#ffe9a0');
      d.ring(12, 19, 10, '#ffb040', PI * 1.05, PI * 1.95);
      d.poly([[7, 3], [17, 3], [18, 7], [18, 13], [15, 16], [9, 16], [6, 13], [6, 7]], '#c8b088'); d.rect(7, 6, 10, 2, '#ffcf5a');
      for (const x of [8, 11, 14]) d.line(x, 11, x, 15, '#6a5638'); d.line(7, 10, 17, 10, '#e8d8a8');
    },
    sfx: {
      sfx_085_rise: { rv: .6, duck: [.3, 1.4], f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 40], [1.3, 82]], a: .4, h: .6, d: .4, v: .16, filt: ['lowpass', 420, 1] }); A.choir(t + .2, [50, 57, 62, 69], .5, .6, .4, .16); A.nz(t, { buf: 'brown', type: 'lowpass', f: 300, a: .6, h: .5, d: .4, v: .5 }); A.crk(t, 1.2, [10, 60], .2, 800, 'bandpass', 1); } },
      sfx_085_fall: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 300], [.2, 2400]], a: .08, d: .12, v: .8 }); A.tone(t, { fc: [[0, 600], [.2, 150]], a: .05, d: .15, v: .2 }); } },
      sfx_085_impact: { rv: .55, duck: [.45, 2], f(A, t) { A.tone(t, { fc: [[0, 70], [1, 24]], a: .002, d: 1.2, v: 1 }); A.nz(t, { type: 'highpass', f: 1200, d: .06, v: .8 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2400], [.9, 120]], a: .003, d: 1, v: 1.3 }); A.wobble(r.g2, t, 1, .08, .1); A.crk(t + .02, 1, [90, 6], .4, 2000, 'bandpass', 1); A.metal(t + .03, 196, [1, 2.76, 5.4], [.5, .3, .2], [2, 1.4, .8], .14); } },
      sfx_085_shock: { rv: .35, gap: .2, f(A, t) { A.tone(t, { fc: [[0, 82], [.3, 35]], d: .3, v: .5 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .25, v: .6 }); A.crk(t, .2, [40, 5], .2, 1200, 'bandpass', 1); } },
      sfx_085_tail: { rv: .9, f(A, t) { A.metal(t, 130.8, [1, 2, 3.01, 4.2], [.5, .35, .25, .15], [3, 2.4, 1.8, 1.2], .09); A.choir(t, [50, 57, 62], .1, .4, 1.6, .09); } },
    },
  },
};
export { shadeHex };
