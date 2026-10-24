// Skill rework (v31), segment 11 pack (levels 251-275): Titan's Chainbreaker, Tempest Wings, Celestial Furnace, Plague
// Garden, Chronos Guard, Dragon Soul Descent, the side skill Chrono Parasite and the tier IV ultimate VOID OF EREBUS.
// Mechanics come from the data (js/skilldata/seg11.js) through runStd, or runSeq (seg10.js) where a pull must come before
// the blow; every visual is a kit piece owned by the cast. Shared helpers: js/skillpacks/seg10.js.
import * as THREE from '../three.module.min.js';
import { runStd } from '../skillstd.js';
import { voxel, setOpacity, runeSprite, shadeHex } from '../skillkit.js';
import { alive } from '../skillcore.js';
import {
  PI, TAU, V3, play, at, off, gy, ease, clamp01, BOX, PLANE, mat, glow, paint, flat, card, bill, flatVox, opacity, bolt, beam, sparks, cube,
  runSeq, strikeSet, heroHooks, endBuff, TEX10, mirror, skyPlace,
} from './seg10.js';

// ------------------------------------------------------------------------------------------------ masks
// a stone chain link, seen flat (L) and on edge (E): a chain is the two in turn
const LINK = ['.SSSS.', 'SDLLDS', 'SL..LS', 'SL..LS', 'SDLLDS', '.SSSS.'];
const LINK_E = ['..SS..', '..LS..', '..LS..', '..LS..', '..LS..', '..SS..'];
const LINK_PAL = { S: '#7a6a58', L: '#b8a888', D: '#4a3e30' };
// two stone fists clasped into one hammer, knuckles down (the titan's two-handed slam), faced to the camera
const CLASP = [
  '..DSSD....DSSD..',
  '..SLMS....SLMS..',
  '..SLMS....SLMS..',
  '.DGGRGD..DGRGGD.',
  'DSLLLLSDDSLLLLSD',
  'SLMMMMLSSLMMMMLS',
  'SLTTTTMSSMTTTTLS',
  'SMDTDTDSSDTDTDMS',
  'SKKDKKDSSDKKDKKS',
  'DKKDKKDDDDKKDKKD',
  '.DD.DD....DD.DD.',
];
const CLASP_PAL = { S: '#6e5638', M: '#9c8058', L: '#c8ac80', D: '#2a1c10', G: '#e0a030', R: '#fff4b0', T: '#8a7050', K: '#f4e4bc' };
// a storm wing: silver feathers edged in cyan, spreading to the right from the shoulder
const SWING_R = [
  'ACCWW.............',
  '.ACCWWWWW.........',
  '.ACCCWWWWWWWW.....',
  '..ACCWWWWWWWWWWW..',
  '..ACCWWCWWCWWCWWWW',
  '...ACC.WC.WC.WC.WC',
  '....AC..C..C..C..C',
];
const SWING_L = mirror(SWING_R);
const SWING_PAL = { A: '#3a5a7a', C: '#5ad8ff', W: '#e8f4ff' };
const STORMFEATHER = ['.C.', 'CWC', 'CWC', 'CWC', '.W.', '.C.'];
// the sun-forge: a gold frame round a white-hot sun, studs at its corners
const FORGE = [
  'GGG.........GGG',
  'GYGGGGGGGGGGGYG',
  'GG...........GG',
  '.G....OOO....G.',
  '.G..OOYYYOO..G.',
  '.G..OYWWWYO..G.',
  '.G.OYWWWWWYO.G.',
  '.G.OYWWWWWYO.G.',
  '.G.OYWWWWWYO.G.',
  '.G..OYWWWYO..G.',
  '.G..OOYYYOO..G.',
  '.G....OOO....G.',
  'GG...........GG',
  'GYGGGGGGGGGGGYG',
  'GGG.........GGG',
];
const FORGE_PAL = { G: '#d8a030', Y: '#ffe06a', O: '#ff8a3a', W: '#fffbe8' };
// a gold boundary pillar (base, fluted shaft, capital)
const PILLAR = ['GGGGG', '.YYY.', '.YDY.', '.YDY.', '.YDY.', '.YDY.', '.YDY.', '.YDY.', '.YDY.', 'GGGGG', 'GGGGG'];
const PILLAR_PAL = { G: '#b88a2a', Y: '#ffe9a0', D: '#d8b050' };
// a plague flower: black-violet petals round a glowing core on a dark stem
const FLOWER = ['.P...P.', 'PVP.PVP', '.PVGVP.', 'PVGWGVP', '.PVGVP.', 'PVP.PVP', '.P.S.P.', '...S...', '..LS...', '...S...'];
const FLOWER_PAL = { P: '#2a0a3a', V: '#7a2ab0', G: '#b0ff6a', W: '#f4ffd0', S: '#1a2a12', L: '#3a5a2a' };
// a dragon vertebra (a spine segment with its spike) and a claw
const VERT = ['..R..', '.RRR.', 'DOOOD', 'DOYOD', '.DDD.'];
const VERT_PAL = { R: '#ff6a4a', O: '#c8401a', Y: '#ffd04a', D: '#4a0c08' };
// the clock insect: a bronze body with a clock dial on its back, two wing plates, legs
const BUG = ['W.....W', 'WW...WW', '.WBBBW.', 'L.BFB.L', '.BFHFB.', 'L.BFB.L', '..BBB..', '.L.B.L.'];
const BUG_PAL = { W: '#e8c070', B: '#4a3418', F: '#f4e4bc', H: '#1a1008', L: '#2a1c0c' };
const BUG_SHUT = ['.......', '...W...', '.WBBBW.', 'L.BFB.L', '.BFHFB.', 'L.BFB.L', '..BBB..', '.L.B.L.'];
// the void lance: a black shaft edged in gold, a violet point (point down)
const LANCE = ['..G..', '.GKG.', '.GKG.', '.GKG.', '.GKG.', '.GKG.', '.GKG.', '.GKG.', '.GKG.', '.GKG.', '.GKG.', 'GGKGG', '.GVG.', '.GVG.', 'GVWVG', '.VWV.', '.VWV.', '..V..'];
const LANCE_PAL = { G: '#ffcf5a', K: '#120a1e', V: '#9a6aff', W: '#f0e4ff' };
// a shadow chain rising (vertical links)
const SCHAIN = ['.KK.', 'K..K', 'K..K', '.KK.', '.VV.', '.VV.', '.KK.', 'K..K', 'K..K', '.KK.', '.VV.', '.VV.', '.KK.', 'K..K', 'K..K', '.KK.'];
const SCHAIN_PAL = { K: '#1a0e2a', V: '#5a3a9a' };

// ------------------------------------------------------------------------------------------------ pictures
const T = {
  // the X of the chain slam: four deep cracks from a crater
  xcrack: () => paint('xcrack', 64, 64, (d) => {
    const rn = d.seed(4), C = 31.5;
    for (let i = 0; i < 4; i++) { let a = i * PI / 2 + PI / 4, X = C, Y = C; for (let k = 0; k < 30; k++) { a += (rn() - .5) * .3; X += Math.cos(a); Y += Math.sin(a); const w = (1 - k / 30) * 2.4; d.disk(X, Y, w + 1, '#2a1c10'); d.disk(X, Y, w * .5, k < 12 ? '#ffcf5a' : '#8a6a3a'); } }
    d.disk(C, C, 9, '#2a1c10'); d.disk(C, C, 7, '#5a4630'); d.ring(C, C, 7, '#e0b070');
  }),
  anchor: () => paint('anchor', 24, 24, (d) => { d.ring(11.5, 11.5, 10.5, '#ffcf5a', 0, TAU, 2); d.ring(11.5, 11.5, 7, '#b88a2a'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d.line(11.5, 11.5, 11.5 + Math.cos(a) * 7, 11.5 + Math.sin(a) * 7, '#fff2b0'); } d.disk(11.5, 11.5, 2.5, '#ffffff'); }),
  // the wind wake: looping gust lines along the path
  wake: () => paint('wake', 64, 16, (d) => {
    for (let X = 0; X < 64; X++) { const q = X / 63; for (const [ph, c] of [[0, '#e8f4ff'], [PI, '#5ad8ff']]) { const Y = 8 + Math.sin(X / 64 * TAU * 3 + ph) * 5 * (.4 + q * .6); d.P(X, Y, c); if (q > .3) d.P(X, Y + 1, shadeHex(c, .7)); } }
    for (let i = 0; i < 6; i++) { const cx = 6 + i * 11, r = 2 + i * .4; d.ring(cx, 8, r, '#c8ecff', 0, TAU * .75); }
  }),
  // the furnace's rune rings (Greek letters on a band)
  runeRing: (k) => paint('runeRing' + k, 96, 96, (d) => {
    const C = 47.5, R = k ? 44 : 30, G = ['#.#.#', '.###.', '#####', '#...#', '#.#.#', '##.##', '.#.#.', '#..##'];
    d.ring(C, C, R + 3, '#b88a2a'); d.ring(C, C, R - 3, '#b88a2a');
    const n = k ? 18 : 12;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, px = C + Math.cos(a) * R, py = C + Math.sin(a) * R, g = G[i % G.length]; for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) if (g[(x + y * 2) % 5] === '#') d.P(px + (x - 2) * Math.cos(a + PI / 2) - (y - 1) * Math.cos(a), py + (x - 2) * Math.sin(a + PI / 2) - (y - 1) * Math.sin(a), '#fff2b0'); }
  }),
  // the plague garden's roots and its thorned edge
  roots: () => paint('roots', 64, 64, (d) => {
    const rn = d.seed(8), C = 31.5;
    const branch = (x, y, a, len, w) => { for (let k = 0; k < len; k++) { a += (rn() - .5) * .5; x += Math.cos(a); y += Math.sin(a); d.disk(x, y, w, k % 5 ? '#1a0a24' : '#3a1450'); if (rn() < .06 && w > .6) branch(x, y, a + (rn() < .5 ? .8 : -.8), len * .4, w * .6); } };
    for (let i = 0; i < 9; i++) branch(C, C, i / 9 * TAU, 26, 1.3);
    d.disk(C, C, 4, '#2a0a3a'); d.disk(C, C, 2, '#7a2ab0');
  }),
  thornRing: () => paint('thornRing', 96, 96, (d) => {
    const C = 47.5; d.ring(C, C, 44, '#2a0a3a', 0, TAU, 3); d.ring(C, C, 44, '#b04aff');
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; for (let r = 44; r < 47.5; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, r > 46 ? '#b0ff6a' : '#7a2ab0'); d.P(C + Math.cos(a + .05) * 45, C + Math.sin(a + .05) * 45, '#2a0a3a'); }
  }),
  bloomGlow: () => paint('bloomGlow', 24, 24, (d) => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d.disk(11.5 + Math.cos(a) * 6, 11.5 + Math.sin(a) * 6, 3.5, '#7a2ab0'); d.disk(11.5 + Math.cos(a) * 6, 11.5 + Math.sin(a) * 6, 2, '#d890ff'); } d.disk(11.5, 11.5, 3.5, '#b0ff6a'); d.disk(11.5, 11.5, 1.8, '#f4ffd0'); }),
  // the bronze clock dial (Chronos Guard's bubble)
  dial: () => paint('dial', 64, 64, (d) => {
    const C = 31.5;
    for (let Y = 0; Y < 64; Y++) for (let X = 0; X < 64; X++) { const r = Math.hypot(X - C, Y - C); if (r < 30 && ((X + Y) & 1) === 0 && r > 6) d.P(X, Y, '#8a6a30'); }
    d.ring(C, C, 30.5, '#4a3418', 0, TAU, 2); d.ring(C, C, 29, '#e8c070'); d.ring(C, C, 22, '#b88a40');
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; for (let r = i % 3 ? 24 : 21; r < 28; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, i % 3 ? '#e8c070' : '#fff0c0'); }
    d.disk(C, C, 3, '#e8c070'); d.disk(C, C, 1.5, '#4a3418');
  }),
  // the dragon's claw marks (three parallel curved rakes) and its scale crater
  claws: () => paint('claws', 32, 48, (d) => {
    for (let j = 0; j < 3; j++) for (let k = 0; k < 44; k++) { const q = k / 43, X = 8 + j * 8 + Math.sin(q * PI) * 5, Y = 2 + k, w = Math.sin(q * PI) * 2.2; for (let s = -w - 1; s <= w + 1; s += .5) d.P(X + s, Y, Math.abs(s) > w ? '#2a0806' : Math.abs(s) < w * .4 ? '#ffe06a' : '#ff6a4a'); }
  }),
  scaleCrater: () => paint('scaleCrater', 64, 64, (d) => {
    const C = 31.5;
    for (let row = -5; row <= 5; row++) for (let col = -5; col <= 5; col++) {
      const cx = C + col * 6 + (row & 1) * 3, cy = C + row * 5, r0 = Math.hypot(cx - C, cy - C);
      if (r0 > 27) continue;
      for (let a = 0; a < PI; a += .1) d.P(cx + Math.cos(a) * 3.2, cy - Math.sin(a) * 3.2 + 2, r0 < 10 ? '#ffd04a' : r0 < 19 ? '#ff6a4a' : '#8a1a10');
    }
    d.ring(C, C, 28, '#2a0806', 0, TAU, 3); d.ring(C, C, 26, '#c8401a');
  }),
  // Erebus: the starless pocket, its boundary, broken constellations
  pocket: () => paint('pocket', 96, 96, (d) => {
    const rn = d.seed(31), C = 47.5;
    for (let Y = 0; Y < 96; Y++) for (let X = 0; X < 96; X++) { const r = Math.hypot(X - C, Y - C) / 47.5; if (r > 1) continue; if (r > .9 && rn() > (1 - r) * 10) continue; d.P(X, Y, rn() < .004 ? '#6a5a8a' : ((X + Y) & 1 ? '#0c0618' : '#160c28')); }
  }),
  voidRing: () => paint('voidRing', 96, 96, (d) => {
    const C = 47.5; d.ring(C, C, 46.5, '#0a0614', 0, TAU, 3); d.ring(C, C, 46, '#ffcf5a'); d.ring(C, C, 44, '#5a3a9a');
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; if (i % 4 === 1) continue; for (let r = 40; r < 44; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, i % 3 ? '#7a5ac0' : '#ffcf5a'); }
  }),
  constel: (k) => paint('constel' + k, 96, 96, (d) => {
    const rn = d.seed(41 + k), C = 47.5;
    for (let s = 0; s < 7; s++) {
      const a0 = rn() * TAU, r0 = 10 + rn() * 32; let x = C + Math.cos(a0) * r0, y = C + Math.sin(a0) * r0; const n = 3 + Math.floor(rn() * 3);
      for (let i = 0; i < n; i++) { const a = rn() * TAU, L = 5 + rn() * 9, x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L; if (Math.hypot(x2 - C, y2 - C) > 46) break; if (rn() < .75) d.line(x, y, x2, y2, k ? '#7a5ac0' : '#b8902a'); d.disk(x, y, 1, '#fff0c0'); x = x2; y = y2; }
      d.disk(x, y, 1.2, '#ffffff');
    }
  }),
};

// a helix of cubes along a moving point (the wind wake): two strands, opposite phases
function helix(c, getPos, dir, o) {
  for (const ph of [0, PI]) {
    let s = 0;
    c.kit.trail(() => { const P = getPos(); if (!P) return null; s += .55; const a = s + ph, r = o.r ?? .8, side = { x: Math.cos(dir()), z: -Math.sin(dir()) }; return { x: P.x + side.x * Math.cos(a) * r, y: P.y + 1 + Math.sin(a) * r, z: P.z + side.z * Math.cos(a) * r }; }, { color: ph ? '#5ad8ff' : '#e8f4ff', size: o.size ?? .13, life: o.life ?? .55, dur: o.dur, every: .012, jitter: .02 });
  }
}

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Titan's Chainbreaker: four oversized stone chains whip out in an X and bite into glowing anchors; they pull taut,
  //      drawing up to four foes in (elites less, bosses not at all), then two clasped titan fists hammer down through the
  //      centre: an X of cracks, the chains burst into links
  skill_061: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, O = { ...c.origin }, f = O.f, h0 = e.hits[0], CC = e.cc[0], TS = h0.at;
      play('sfx_061_whip', 1);
      const ends = [1, 3, 5, 7].map((q) => { const a = f + q * PI / 4; return { a, x: O.x + Math.sin(a) * (R - .3), z: O.z + Math.cos(a) * (R - .3) }; });
      // the chains: links laid flat from her to each anchor, revealed outward (the whip), taut and trembling, then gone
      for (const E of ends) {
        const n = 12, grp = new THREE.Group();
        for (let i = 0; i < n; i++) { const L = voxel(i % 2 ? LINK_E : LINK, LINK_PAL, { px: .07, depth: 2, outline: '#1a120a' }); L.rotation.x = -PI / 2; const hold = new THREE.Group(); hold.add(L); hold.userData.L = L; grp.add(hold); }
        c.kit.add(grp, TS + .02, (en) => {
          const t = en.t, reach = ease(t / .2), taut = t > .25 ? Math.min(1, (t - .25) / .2) : 0;
          grp.children.forEach((hold, i) => {
            const q = (i + .5) / n, vis = q <= reach + .02; hold.visible = vis;
            const d = q * (R - .3) * (1 - taut * .12), sag = Math.sin(q * PI) * (1 - taut) * .5 * Math.sin(t * 30 + i), x = p.pos.x + Math.sin(E.a) * d + Math.cos(E.a) * sag, z = p.pos.z + Math.cos(E.a) * d - Math.sin(E.a) * sag;
            hold.position.set(x, gy(c, x, z, O.y) + .35 + (taut ? Math.sin(t * 60 + i) * .03 : Math.sin(q * PI) * .4 * (1 - reach)), z); hold.rotation.y = E.a + PI / 2;
          });
        });
        c.at(.2, null, () => {
          flat(c, T.anchor(), { x: E.x, y: O.y, z: E.z }, { r: .55, lift: .06 }, TS - .15, (en, k, m) => { m.rotation.z += .1; m.material.opacity = .7 + .3 * Math.sin(en.t * 25); });
          c.kit.flash({ x: E.x, y: O.y + .5, z: E.z }, { color: '#ffcf5a', r: .9, life: .14 });
        });
      }
      c.at(.2, null, () => play('sfx_061_hook', 1));
      // the pull (before the blow): the nearest four inside the ring are drawn in a short way
      c.at(.3, null, () => {
        const fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: R, cap: e.cap });
        for (const t of fs) if (c.core.cc(c, t, CC, p.pos) === true) c.kit.trail(() => (alive(t) ? { x: t.pos.x, y: t.pos.y + .2, z: t.pos.z } : null), { color: '#a08a6a', size: .16, life: .4, dur: .35, every: .03, jitter: .2 });
        play('sfx_061_taut', 1);
      });
      // the clasped fists, falling on her spot
      c.at(TS - .3, null, () => {
        play('sfx_061_fall', 1);
        bill(c, CLASP, CLASP_PAL, { x: p.pos.x, y: p.pos.y + 6, z: p.pos.z }, { px: .13, depth: 3, outline: '#1a1008' }, .65, (en, k, gr) => { const t = en.t, q = Math.min(1, t / .3); gr.position.set(p.pos.x, p.pos.y + 6 - 4.4 * q * q + (t > .3 ? -(t - .3) * 1.5 : 0), p.pos.z); setOpacity(gr, (t < .08 ? t / .08 : t > .34 ? Math.max(0, 1 - (t - .34) / .18) : 1) * .92); });
      });
      runSeq(c, {
        impact(c, h, ctr, foes) {
          const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          c.g.shake?.(.45); if (foes.length) c.g.hitstop?.(.08);
          flat(c, T.xcrack(), P, { r: R * .85, lift: .06, f: f + PI / 4 }, 2.2, (en, k, m) => { m.material.opacity = k > .6 ? (1 - k) / .4 : 1; });
          c.kit.wall(P, { color: '#e0b070', r0: .6, r1: R, h: .8, layers: 3, life: .4 });
          c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#ffe9a0', r: 2.6, life: .2 });
          for (const E of ends) c.kit.debris({ x: (P.x + E.x) / 2, y: P.y + .4, z: (P.z + E.z) / 2 }, { n: 4, colors: ['#7a6a58', '#b8a888', '#4a3e30'], size: .2, speed: 4, up: 4, life: .9, a0: E.a - .5, spread: 1 });
          c.kit.debris(P, { n: 6, slab: true, colors: ['#8a7454', '#b8a27a'], size: .4, speed: 3.5, up: 6, life: 1.1, r0: .8 });
          for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffcf5a', r: 1.2, life: .16 });
          play('sfx_061_slam', 1.2);
        },
      });
    },
    icon(d) {
      d.line(3, 3, 21, 21, '#7a6a58', 3); d.line(21, 3, 3, 21, '#7a6a58', 3);
      for (let i = 0; i < 5; i++) { const k = 3 + i * 4.5; d.ring(k, k, 1.4, '#c8b898'); d.ring(24 - k, k, 1.4, '#c8b898'); }
      for (const [x, y] of [[2, 2], [22, 2], [2, 22], [22, 22]]) d.disk(x, y, 1.8, '#ffcf5a');
      d.poly([[7, 9], [17, 9], [18, 15], [15, 17], [9, 17], [6, 15]], '#a08a6a'); for (const x of [9, 12, 15]) d.line(x, 13, x, 17, '#4a3e30'); d.rect(7, 9, 11, 2, '#e0a030');
    },
    sfx: {
      sfx_061_whip: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 600], [.18, 2400]], a: .02, d: .16, v: .45 }); A.crinkle(t, .2, .35, 900, 1, .01, .02); } },
      sfx_061_hook: { rv: .35, f(A, t) { A.metal(t, 330, [1, 2.4, 3.9], [.5, .3, .2], [.3, .2, .15], .1); A.tone(t, { fc: [[0, 200], [.1, 90]], d: .1, v: .3 }); } },
      sfx_061_taut: { rv: .3, f(A, t) { A.crinkle(t, .25, .5, 600, 1.2, .006, .015); A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.3, 140]], a: .05, d: .25, v: .06, filt: ['lowpass', 500, 1] }); } },
      sfx_061_fall: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 300], [.3, 1600]], a: .1, d: .15, v: .5 }); } },
      sfx_061_slam: { rv: .55, duck: [.35, 1], f(A, t) { A.tone(t, { fc: [[0, 90], [.6, 30]], a: .002, d: .6, v: .95 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2000], [.6, 150]], d: .6, v: 1.1 }); A.crk(t, .5, [90, 8], .35, 1800, 'bandpass', 1); A.crinkle(t + .05, .3, .3, 1200, 1); } },
    },
  },

  // ---- Tempest Wings: two storm wings of silver feathers edged in cyan open on her back and carry her in one long dash;
  //      feather-bolts peel off behind her, a double helix of wind traces the whole path and a gust wake stays on the
  //      ground where she flew; every foe on the way is struck once (the world's walls still stop her)
  skill_062: {
    run(c) {
      const p = c.p, e = c.e; let S = null;
      runStd(c, {
        dashStart(c) {
          S = { x: p.pos.x, y: p.pos.y, z: p.pos.z, f: p.facing };
          play('sfx_062_wings', 1);
          for (const [rows, s] of [[SWING_R, 1], [SWING_L, -1]]) {
            flatVox(c, rows, SWING_PAL, at(p, p.facing, -.2, 1.3), { px: .12, depth: 1, outline: '#14242c', dir: p.facing }, e.dur + .2, (en, k, h) => {
              const t = en.t, q = ease(t / .12), fold = t > e.dur - .1 ? clamp01((t - (e.dur - .1)) / .25) : 0, P = at(p, p.facing, -.35, 1.3);
              h.position.set(P.x + Math.sin(p.facing + s * PI / 2) * 1.1 * q * (1 - fold * .6), P.y, P.z + Math.cos(p.facing + s * PI / 2) * 1.1 * q * (1 - fold * .6)); h.rotation.y = p.facing + PI;
              h.userData.model.scale.set(.2 + .8 * q * (1 - fold * .7), 1, 1); h.userData.model.rotation.z = s * Math.sin(t * 22) * .08; opacity(h, 1 - fold);
            });
          }
          helix(c, () => (c.t < e.dur ? { x: p.pos.x, y: p.pos.y, z: p.pos.z } : null), () => p.facing, { r: .9, dur: e.dur + .1, life: .6 });
        },
        dashStep(c, pos) {
          if (Math.random() < .45) {
            const s = Math.random() < .5 ? 1 : -1, P = at(p, p.facing + s * PI / 2, 1.4, 1.3), back = p.facing + PI + s * .5;
            flatVox(c, STORMFEATHER, SWING_PAL, P, { px: .07, depth: 1, outline: '#14242c', dir: back }, .45, (en, k, h) => { h.position.x += Math.sin(back) * .12; h.position.z += Math.cos(back) * .12; h.position.y -= .02; opacity(h, 1 - k); });
          }
          if (Math.random() < .12) bolt(c, at(p, p.facing + PI, .8, 1.6), at(p, p.facing + PI + (Math.random() - .5), 2.4, .3), { color: '#5ad8ff', n: 4, jit: .25, forks: 0, life: .12, w: .05 });
        },
        dashEnd(c, pos) {
          if (!S) return; const dx = p.pos.x - S.x, dz = p.pos.z - S.z, L = Math.hypot(dx, dz);
          if (L > .5) flat(c, T.wake(), { x: S.x + dx / 2, y: S.y, z: S.z + dz / 2 }, { w: L + 1, h: 2, f: Math.atan2(dx, dz) + PI / 2, lift: .05 }, 1.2, (en, k, m) => { m.material.opacity = (k < .1 ? k / .1 : k > .5 ? (1 - k) / .5 : 1) * .9; });
          c.kit.shock(p.pos, { color: '#c8ecff', r0: .4, r1: 2.6, life: .35 });
          sparks(c, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, 10, { colors: ['#e8f4ff', '#5ad8ff'], speed: 4, gravity: 2, life: .45, size: .08 });
          play('sfx_062_gust', 1);
        },
        impact(c, h, ctr, foes) {
          for (const t of foes) { const P = { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }; c.kit.flash(P, { color: '#c8ecff', r: 1.3, life: .16 }); bolt(c, { x: P.x, y: P.y + 2.5, z: P.z }, P, { color: '#5ad8ff', n: 4, jit: .3, forks: 1, life: .14, w: .06 }); }
          if (foes.length) { play('sfx_062_hit', .9); c.g.hitstop?.(.03); }
        },
      });
    },
    icon(d) {
      d.poly([[12, 13], [1, 4], [2, 9], [0, 12], [4, 14], [2, 18], [12, 16]], '#e8f4ff'); d.poly([[12, 13], [23, 4], [22, 9], [24, 12], [20, 14], [22, 18], [12, 16]], '#e8f4ff');
      for (const [a, b] of [[2, 9], [4, 14], [22, 9], [20, 14]]) d.line(12, 14, a, b, '#5ad8ff');
      d.ring(12, 19, 4, '#5ad8ff', 0, PI * 1.5); d.ring(12, 19, 2, '#c8ecff', PI, PI * 2.5); d.disk(12, 13, 2, '#3a5a7a');
    },
    sfx: {
      sfx_062_wings: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.4, fc: [[0, 500], [.2, 1600]], a: .03, d: .2, v: .5, am: [14, .5] }); A.tone(t, { fc: [[0, 660], [.2, 990]], d: .2, v: .06 }); } },
      sfx_062_gust: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 2400], [.4, 400]], a: .01, d: .4, v: .5 }); } },
      sfx_062_hit: { gap: .05, rv: .25, f(A, t) { const z = A.tone(t, { w: 'sawtooth', f: 200, a: .002, d: .08, v: .1, filt: ['bandpass', 2400, 1] }); A.lfo(t, .08, 45, 90, z.osc.frequency, 'square'); A.nz(t, { type: 'bandpass', q: 2, f: 1800, d: .08, v: .35 }); } },
    },
  },

  // ---- Celestial Furnace: a small sun-forge comes down on its gold frame over the spot; two rune rings turn opposite ways
  //      on the ground and six gold pillars rise round the edge; on each of five pulses the sun flares and white-hot
  //      sparks rain through the zone
  skill_063: {
    run(c) {
      const e = c.e, R = e.radius, P0 = c.point = c.aimPoint(e.range), h0 = e.hits[0], END = h0.at + (h0.n - 1) * h0.every + .5;
      play('sfx_063_descend', 1);
      let flare = -9;
      bill(c, FORGE, FORGE_PAL, { x: P0.x, y: P0.y + 8, z: P0.z }, { px: .2, depth: 2, outline: '#3a2408' }, END + .3, (en, k, gr) => {
        const t = en.t, q = ease(t / .6), fl = Math.max(0, 1 - (c.t - flare) / .25), up = t > END - .1 ? (t - (END - .1)) * 6 : 0;
        gr.position.set(P0.x, P0.y + 8 - 5.2 * q + up + Math.sin(t * 2) * .08, P0.z); gr.scale.setScalar(1 + fl * .18); gr.rotateZ(t * .2);
        setOpacity(gr, t < .15 ? t / .15 : up ? Math.max(0, 1 - up / 2) : 1);
      });
      for (const [k, sp] of [[1, .25], [0, -.4]]) flat(c, T.runeRing(k), P0, { r: k ? R : R * .68, lift: .06 + k * .005 }, END, (en, kk, m, dt) => { const q = ease((en.t - .3) / .35); m.scale.set((k ? R : R * .68) * 2 * q, (k ? R : R * .68) * 2 * q, 1); m.rotation.z += sp * dt; m.material.opacity = kk > .85 ? (1 - kk) / .15 : 1; });
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU + .3, Q = off(P0, a, R);
        c.at(.35 + i * .04, null, () => bill(c, PILLAR, PILLAR_PAL, { x: Q.x, y: gy(c, Q.x, Q.z, P0.y), z: Q.z }, { px: .14, depth: 2, outline: '#3a2408' }, END - c.t, (en, k, gr) => { const g0 = gy(c, Q.x, Q.z, P0.y), up = ease(en.t / .25), dn = k > .85 ? (k - .85) / .15 : 0; gr.position.y = g0 - .8 + 1.6 * up - 1.6 * dn; setOpacity(gr, 1 - dn); }));
      }
      c.at(.6, null, () => c.kit.shock(P0, { color: '#ffe9a0', r0: .4, r1: R, life: .4 }));
      runSeq(c, {
        tail: .6,
        impact(c, h, ctr, foes, i) {
          flare = c.t;
          const top = { x: P0.x, y: P0.y + 2.8, z: P0.z };
          for (let j = 0; j < 14; j++) { const a = Math.random() * TAU, r = Math.random() * R * .9; sparks(c, { x: P0.x + Math.sin(a) * r, y: top.y + Math.random() * 1.5, z: P0.z + Math.cos(a) * r }, 1, { colors: ['#ffffff', '#fff2b0', '#ffcf5a'], speed: .4, gravity: 14, life: .55, size: .12 }); }
          beam(c, top, { x: P0.x, y: P0.y, z: P0.z }, { w: .25, color: '#ffe9a0' }, .2);
          c.kit.shock(P0, { color: i % 2 ? '#fff2b0' : '#ffcf5a', r0: R * .2, r1: R, life: .35, opacity: .8 });
          for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#fff6dc', r: 1.1, life: .14 });
          play('sfx_063_pulse', .9);
        },
      }, { shape: () => ({ kind: 'circle', x: P0.x, z: P0.z, r: R, cap: e.cap, los: { x: P0.x, z: P0.z } }) });
    },
    icon(d) {
      d.rect(5, 3, 14, 2, '#d8a030'); d.rect(5, 15, 14, 2, '#d8a030'); d.rect(5, 3, 2, 14, '#d8a030'); d.rect(17, 3, 2, 14, '#d8a030');
      d.disk(12, 10, 4.5, '#ff8a3a'); d.disk(12, 10, 3, '#fffbe8');
      for (const x of [3, 8, 16, 21]) { d.rect(x - 1, 18, 3, 5, '#ffe9a0'); d.rect(x - 1, 18, 3, 1, '#b88a2a'); }
      for (const [x, y] of [[10, 18], [13, 20], [11, 22]]) d.p(x, y, '#ffffff');
    },
    sfx: {
      sfx_063_descend: { rv: .6, f(A, t) { A.choir(t, [64, 71, 76], .3, .2, .5, .08); A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.6, 220]], a: .2, d: .4, v: .06, filt: ['lowpass', 900, 1] }); A.nz(t, { type: 'lowpass', fc: [[0, 400], [.6, 2000]], a: .3, d: .3, v: .3 }); } },
      sfx_063_pulse: { gap: .1, rv: .45, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.3, 700]], a: .005, d: .3, v: .45 }); A.metal(t, 1046.5, [1, 2.4], [.3, .15], [.4, .25], .05); A.crk(t, .3, 60, .2, 3200); } },
    },
  },

  // ---- Plague Garden: dark roots spread from the seed and a thorned violet ring draws the danger edge; seven black-violet
  //      flowers push up and open; on each of six pulses one of them flares a glowing petal and breathes spores
  skill_064: {
    run(c) {
      const e = c.e, R = e.radius, P0 = c.point = c.aimPoint(e.range), h0 = e.hits[0], END = h0.at + (h0.n - 1) * h0.every + .5;
      play('sfx_064_sprout', 1);
      flat(c, T.roots(), P0, { r: R * .95, lift: .05 }, END, (en, k, m) => { const q = ease(en.t / .5); m.scale.set(R * 1.9 * q, R * 1.9 * q, 1); m.material.opacity = k > .85 ? (1 - k) / .15 : .95; });
      flat(c, T.thornRing(), P0, { r: R, lift: .07 }, END, (en, k, m, dt) => { const q = ease((en.t - .2) / .3); m.scale.set(R * 2 * q, R * 2 * q, 1); m.rotation.z -= .1 * dt; m.material.opacity = k > .85 ? (1 - k) / .15 : 1; });
      const spots = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU + .4, r = i ? R * (.45 + (i % 2) * .25) : 0; return off(P0, a, r); });
      const flowers = [];
      spots.forEach((Q, i) => c.at(.25 + i * .06, null, () => {
        const G = { x: Q.x, y: gy(c, Q.x, Q.z, P0.y), z: Q.z };
        flowers[i] = bill(c, FLOWER, FLOWER_PAL, G, { px: .12, depth: 2, outline: '#0a0410' }, END - c.t, (en, k, gr) => {
          const up = ease(en.t / .3), wilt = k > .85 ? (k - .85) / .15 : 0, th = Math.max(0, 1 - (c.t - (flowers[i].flare || -9)) / .35);
          gr.position.set(G.x, G.y + .55 * up, G.z); gr.scale.set(up * (1 + th * .4) * (1 - wilt * .5), up * (1 - wilt), 1); setOpacity(gr, 1 - wilt);
        });
      }));
      c.at(.3, null, () => play('sfx_064_open', .9));
      runSeq(c, {
        tail: .6,
        impact(c, h, ctr, foes, i) {
          const fl = flowers[(i * 3) % 7]; if (fl && !fl.dead) { fl.flare = c.t; const Q = fl.obj.position; flat(c, T.bloomGlow(), Q, { r: .7, lift: .08, add: true }, .5, (en, k, m) => { m.material.opacity = 1 - k; m.scale.setScalar(1.4 * (1 + k * .5)); }); sparks(c, { x: Q.x, y: Q.y + .5, z: Q.z }, 10, { colors: ['#b0ff6a', '#d890ff', '#5ac040'], speed: 1.4, gravity: -2.5, life: .8, size: .1 }); }
          for (let j = 0; j < 3; j++) { const a = Math.random() * TAU, r = Math.random() * R * .8; sparks(c, off(P0, a, r, .3), 2, { colors: ['#7a2ab0', '#b0ff6a'], speed: .6, gravity: -1.5, life: .9, size: .09 }); }
          for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#b0ff6a', r: .9, life: .14 });
          play('sfx_064_pulse', .8);
        },
      }, { shape: () => ({ kind: 'circle', x: P0.x, z: P0.z, r: R, cap: e.cap, los: { x: P0.x, z: P0.z } }) });
    },
    icon(d) {
      d.ring(12, 12, 10.5, '#7a2ab0', 0, PI * 2, 2); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; d.p(12 + Math.cos(a) * 11.5, 12 + Math.sin(a) * 11.5, '#b0ff6a'); }
      d.line(12, 21, 12, 13, '#3a5a2a'); d.line(12, 18, 9, 16, '#3a5a2a');
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; d.disk(12 + Math.cos(a) * 3.5, 10 + Math.sin(a) * 3.5, 2.2, '#2a0a3a'); d.disk(12 + Math.cos(a) * 3.5, 10 + Math.sin(a) * 3.5, 1.2, '#7a2ab0'); }
      d.disk(12, 10, 1.8, '#b0ff6a'); for (const [x, y] of [[6, 5], [18, 4], [17, 8]]) d.p(x, y, '#b0ff6a');
    },
    sfx: {
      sfx_064_sprout: { rv: .4, f(A, t) { A.crinkle(t, .5, .3, 700, 1, .01, .03); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.5, 600]], a: .1, d: .4, v: .4 }); } },
      sfx_064_open: { rv: .5, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.4, 247]], a: .05, d: .4, v: .06, vib: [5, 30] }); A.nz(t, { type: 'bandpass', q: 3, f: 1800, a: .05, d: .3, v: .12, am: [9, .5] }); } },
      sfx_064_pulse: { gap: .1, rv: .35, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 600], [.2, 1600]], a: .02, d: .25, v: .3 }); A.tone(t, { fc: [[0, 220], [.1, 330]], d: .12, v: .08 }); } },
    },
  },

  // ---- Chronos Guard: a translucent bronze dial rises round her and its hand freezes; for five seconds blows land 18%
  //      lighter. Once, a blow that would fell her leaves her at 1 health instead: the hand shatters, a golden afterimage
  //      stays where she stood and the blessing ends
  skill_065: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, b = e.buff, S = heroHooks(g);
      play('sfx_065_wind', 1);
      const save = { gid: 'grp:' + b.group, id: c.id, used: false };
      // the dial: a camera-facing bronze bubble with two hands (the minute hand sweeps, then freezes and trembles)
      const grp = new THREE.Group(), dial = new THREE.Mesh(PLANE(), mat('#ffffff', { map: T.dial(), opacity: .92 })), hm = mat('#fff6d8', { opacity: 1 }), mm = mat('#ffcf5a', { opacity: 1 });
      dial.scale.set(1.7, 1.7, 1); grp.add(dial);
      const hand = (m, L, w) => { const h = new THREE.Group(), bar = new THREE.Mesh(BOX(), m); bar.scale.set(w, L, .02); bar.position.y = L / 2; h.add(bar); h.position.z = .02; grp.add(h); return h; };
      const hourH = hand(hm, .42, .1), minH = hand(mm, .66, .07); let minAng = 0, shattered = false;
      dial.renderOrder = 21; hourH.children[0].renderOrder = 22; minH.children[0].renderOrder = 22;
      const live = () => !save.used && c.core.activeBuffs().some((x) => x.id === c.id);
      c.kit.add(grp, b.dur + .3, (en, k, dt, cam) => {
        const t = en.t; if (t > .5 && !live() && !en.fade) en.fade = t;
        const fade = en.fade ? clamp01((t - en.fade) / .3) : 0; if (fade >= 1) return false;
        grp.position.set(p.pos.x, p.pos.y + 3.1 + (p.lift || 0) + Math.sin(t * 2.4) * .05, p.pos.z); if (cam) grp.quaternion.copy(cam.quaternion);
        const q = ease(t / .25); grp.scale.setScalar(.3 + .7 * q);
        if (t < .35) minAng -= dt * 18; else minAng += Math.sin(t * 40) * .004; // sweeping, then frozen with a tremor
        minH.rotation.z = minAng; hourH.rotation.z = -.9; minH.visible = !shattered;
        dial.material.opacity = .92 * (1 - fade); hm.opacity = 1 - fade; mm.opacity = 1 - fade;
      });
      flat(c, T.dial(), p.pos, { r: 1.5, lift: .06, opacity: .6 }, b.dur, (en, k, m) => { if (en.t > .5 && !live()) return false; m.position.set(p.pos.x, gy(c, p.pos.x, p.pos.z, p.pos.y) + .06, p.pos.z); m.rotation.z = en.t < .35 ? -en.t * 9 : -.35 * 9 + Math.sin(en.t * 40) * .01; m.material.opacity = k > .9 ? (1 - k) * 6 : .6; });
      // a thin bronze thread from the frozen dial down to her (the bubble's tether)
      c.kit.add(new THREE.Mesh(BOX(), mat('#e8c070', { opacity: .7 })), b.dur, (en, k, dt) => { const m = en.obj; if (en.t > .5 && !live()) return false; m.scale.set(.04, 1.2, .04); m.position.set(p.pos.x, p.pos.y + 2.1 + (p.lift || 0), p.pos.z); });
      save.fire = () => {
        shattered = true;
        const P = { x: p.pos.x, y: p.pos.y + 1.4, z: p.pos.z };
        c.kit.debris(P, { n: 10, colors: ['#e8c070', '#fff0c0', '#4a3418'], size: .1, speed: 4, up: 3, life: .8 });
        c.kit.afterimage(p.rig, { color: '#ffcf5a', op: .75, life: .9 });
        c.kit.flash(P, { color: '#fff0c0', r: 2.4, life: .25 }); c.kit.shock(p.pos, { color: '#e8c070', r0: .3, r1: 2.6, life: .4 });
        p.inv = Math.max(p.inv || 0, .5); // (a breath of grace: the save can't be spent twice in one frame's volley)
        g.floatAt?.(p.pos, { he: 'כרונוס עצר את המכה', en: 'Chronos holds the blow' }, 'exp', 3);
        play('sfx_065_save', 1.2); g.hitstop?.(.1); g.shake?.(.3);
        endBuff(g, save.gid, save.id);
      };
      S.save = save;
      runStd(c, { buffAt: .1, tail: b.dur + .3 });
    },
    icon(d) {
      d.disk(12, 12, 10, '#4a3418'); d.disk(12, 12, 8.5, '#8a6a30'); d.ring(12, 12, 9, '#e8c070');
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; d.p(12 + Math.cos(a) * 7, 12 + Math.sin(a) * 7, i % 3 ? '#e8c070' : '#fff0c0'); }
      d.line(12, 12, 12, 5, '#fff0c0'); d.line(12, 12, 16, 14, '#fff0c0'); d.disk(12, 12, 1.4, '#ffffff');
      for (const [x, y] of [[18, 5], [20, 7], [19, 3]]) d.p(x, y, '#ffcf5a');
    },
    sfx: {
      sfx_065_wind: { rv: .5, f(A, t) { for (let i = 0; i < 6; i++) A.crk(t + i * .06, .012, 400, .25, 3200); A.metal(t + .38, 880, [1, 2.76, 5.4], [.5, .3, .15], [.8, .5, .3], .07); A.tone(t + .38, { f: 440, a: .01, d: .6, v: .05 }); } },
      sfx_065_save: { rv: .7, f(A, t) { A.crk(t, .25, 220, .35, 4500); A.metal(t, 1318.5, [1, 1.7, 2.9], [.5, .3, .2], [.5, .35, .2], .1); A.choir(t + .05, [69, 76, 81], .02, .2, .8, .08); A.tone(t, { fc: [[0, 1760], [.4, 440]], d: .4, v: .08 }); } },
    },
  },

  // ---- Dragon Soul Descent: a dragon's spine arcs over her back; three claw rakes mark the beats on the ground (left,
  //      right, then a heavier one), the last is telegraphed by a closing ring so it can be dodged and lands as a scale-
  //      patterned crater with an ember shockwave round it
  skill_066: {
    run(c) {
      const p = c.p, e = c.e, [c1, c2, c3] = e.hits;
      play('sfx_066_spine', 1);
      // the spine: twelve vertebrae on an arc from behind her, over her head, down ahead (the descent)
      const n = 12, grp = new THREE.Group();
      for (let i = 0; i < n; i++) { const v = voxel(VERT, VERT_PAL, { px: .09, depth: 2, outline: '#1a0404' }); v.scale.setScalar(1.25 - i / n * .5); grp.add(v); }
      c.kit.add(grp, c3.at + .35, (en, k, dt, cam) => {
        const t = en.t, show = ease(t / .2), dive = clamp01((t - c2.at) / (c3.at - c2.at)), fade = t > c3.at ? clamp01((t - c3.at) / .3) : 0;
        grp.children.forEach((v, i) => {
          const q = i / (n - 1), vis = q <= show + .01; v.visible = vis && fade < 1;
          const a = PI * (.15 + .75 * q) - dive * .6, d = -1.4 + 2.8 * (1 - Math.cos(a)) * .5 + dive * 1.2, y = .4 + Math.sin(a) * 2.6 * (1 - dive * .45);
          const P = at(p, p.facing, d, y); v.position.set(P.x, P.y, P.z); if (cam) v.quaternion.copy(cam.quaternion); v.rotateZ(-a + PI / 2);
          setOpacity(v, 1 - fade);
        });
      });
      c.at(c2.at + .12, null, () => c.kit.telegraph(p.pos, { r: c3.r, life: c3.at - c2.at - .12, color: '#ff6a4a' }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = p.facing;
          if (h.phase === 'claw1' || h.phase === 'claw2') {
            const s = h.phase === 'claw1' ? 1 : -1;
            flat(c, T.claws(), at(p, f, 1.6, 0), { w: 2, h: 3, f: f + s * .5, lift: .06 }, .9, (en, k, m) => { m.material.opacity = k < .08 ? k / .08 : k > .5 ? (1 - k) / .5 : 1; });
            for (const t of foes) { const P = { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }; c.kit.flash(P, { color: '#ff6a4a', r: 1.2, life: .14 }); sparks(c, P, 6, { colors: ['#ffd04a', '#ff6a4a'], speed: 3, gravity: 8, life: .3, size: .08 }); }
            play(h.phase === 'claw1' ? 'sfx_066_clawA' : 'sfx_066_clawB', 1); if (foes.length) c.g.hitstop?.(.03);
          } else {
            const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
            flat(c, T.scaleCrater(), P, { r: c3.r, lift: .06, f }, 1.8, (en, k, m) => { m.material.opacity = k > .55 ? (1 - k) / .45 : 1; });
            flat(c, T.claws(), at(p, f, 1.5, 0), { w: 2.6, h: 3.6, f, lift: .07 }, 1.2, (en, k, m) => { m.material.opacity = k > .5 ? (1 - k) / .5 : 1; });
            c.kit.shock(P, { color: '#ff8a3a', r0: .5, r1: c3.r + .8, life: .4 });
            c.kit.wall(P, { color: '#ff6a4a', r0: .4, r1: c3.r, h: .6, layers: 2, life: .35 });
            sparks(c, { x: P.x, y: P.y + .3, z: P.z }, 18, { colors: ['#ffd04a', '#ff6a4a', '#c8401a'], speed: 5, gravity: 4, life: .7, size: .1 });
            c.kit.debris(P, { n: 6, colors: ['#ff6a4a', '#8a1a10', '#ffd04a'], size: .14, speed: 4, up: 4, life: .8 });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffd04a', r: 1.4, life: .18 });
            play('sfx_066_crater', 1.2); c.g.shake?.(.35); if (foes.length) c.g.hitstop?.(.07);
          }
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 7; i++) { const a = PI * (1.1 + i * .12), x = 12 + Math.cos(a) * 9, y = 14 + Math.sin(a) * 9; d.disk(x, y, 1.6, '#c8401a'); d.p(x + Math.cos(a), y + Math.sin(a), '#ff6a4a'); }
      for (let j = 0; j < 3; j++) d.line(9 + j * 3, 12, 12 + j * 3, 21, '#ffd04a');
      d.ring(14, 20, 4, '#ff6a4a', PI, PI * 2); d.p(2, 13, '#ffd04a');
    },
    sfx: {
      sfx_066_spine: { rv: .4, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 70], [.3, 110]], a: .05, d: .3, v: .12, filt: ['lowpass', 500, 1], vib: [6, 30] }); A.nz(t, { buf: 'pink', type: 'lowpass', f: 900, a: .05, d: .25, v: .3 }); } },
      sfx_066_clawA: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3200], [.1, 1200]], d: .1, v: .55 }); A.tone(t, { fc: [[0, 300], [.1, 120]], d: .1, v: .3 }); } },
      sfx_066_clawB: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2800], [.1, 1000]], d: .1, v: .6 }); A.tone(t, { fc: [[0, 260], [.1, 100]], d: .1, v: .32 }); } },
      sfx_066_crater: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 120], [.4, 40]], a: .002, d: .4, v: .85 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2400], [.4, 200]], d: .4, v: .9 }); A.nz(t + .05, { type: 'lowpass', fc: [[0, 500], [.08, 2000], [.4, 400]], a: .01, d: .35, v: .35 }); A.tone(t + .04, { w: 'sawtooth', fc: [[0, 180], [.5, 90]], a: .05, d: .4, v: .08, filt: ['lowpass', 700, 1] }); } },
    },
  },

  // ---- Chrono Parasite (side): a bronze-black clock insect flies from her hand and latches on the foe's back; on each of
  //      its five ticks its wings click open and a delayed ghost of it lingers and fades; when the parasite has fed it
  //      crumbles to bronze dust. The foe is slowed while it holds
  skill_083: {
    run(c) {
      const p = c.p, e = c.e, DOT = e.dot.at ?? .45;
      play('sfx_083_wind', .9);
      runStd(c, {
        windup(c) {
          const tg = () => c.markTgt; let lastLeft = -1, ticks = 0;
          const head = (t) => (t?.T?.height || 1.8) * .85;
          const A = at(p, p.facing, .5, 1.3), fly = DOT;
          const ent = bill(c, BUG, BUG_PAL, A, { px: .09, depth: 2, outline: '#120a04' }, fly + e.dot.n * e.dot.every + 1, (en, k, gr) => {
            const t = en.t, T0 = tg();
            if (t < fly) { const q = ease(t / fly), B = T0 && alive(T0) ? { x: T0.pos.x, y: T0.pos.y + head(T0), z: T0.pos.z } : at(p, c.origin.f, 6, 1); gr.position.set(A.x + (B.x - A.x) * q, A.y + (B.y - A.y) * q + Math.sin(q * PI) * 1.2, A.z + (B.z - A.z) * q); return; }
            if (!T0 || !alive(T0)) { en.gone = en.gone || t; }
            const st = T0 ? c.core.statusOn(T0, 'time').find((s) => s.id === c.id) : null;
            if (st && st.left !== lastLeft) { if (lastLeft >= 0) { ticks++; en.click = t; ghost(gr.position, ticks); } lastLeft = st.left; }
            if (!st && t > fly + .2 && !en.gone) { en.gone = t; c.kit.debris(gr.position, { n: 6, colors: ['#e8c070', '#4a3418', '#f4e4bc'], size: .06, speed: 1.5, up: 1.5, life: .5 }); play('sfx_083_crumble', .6); }
            if (en.gone) { const q = clamp01((t - en.gone) / .25); setOpacity(gr, 1 - q); if (q >= 1) return false; }
            if (T0 && alive(T0)) gr.position.set(T0.pos.x, T0.pos.y + head(T0) + Math.sin(t * 9) * .04, T0.pos.z);
            const open = en.click && t - en.click < .12; gr.userData.body.visible = !open; gr.userData.ink.visible = !open; shut.visible = open; shut.position.copy(gr.position); shut.quaternion.copy(gr.quaternion);
          });
          const shut = voxel(BUG_SHUT, BUG_PAL, { px: .09, depth: 2, outline: '#120a04' }); shut.visible = false; c.kit.add(shut, fly + e.dot.n * e.dot.every + 1, () => (ent.dead ? false : undefined));
          const ghost = (pos, i) => {
            play('sfx_083_click', .7);
            const P = { x: pos.x + (i % 2 ? .25 : -.25), y: pos.y + .15, z: pos.z };
            const gh = bill(c, BUG, { W: '#ffe9a0', B: '#e8c070', F: '#fff6dc', H: '#b88a2a', L: '#e8c070' }, P, { px: .07, depth: 1, outline: false, opacity: .6 }, .5, (en, k, gr) => { gr.position.y = P.y + k * .3; setOpacity(gr, .6 * (1 - k)); }); gh.launched = true;
          };
          // a small ticking clock face on the ground under the foe while the parasite feeds (reads from the high camera)
          const gd = flat(c, T.dial(), A, { r: .9, lift: .06, opacity: 0 }, fly + e.dot.n * e.dot.every + 1, (en, k, m) => {
            const T0 = tg(); if (ent.dead || ent.gone || !T0 || !alive(T0)) { m.material.opacity *= .8; return m.material.opacity < .02 ? false : undefined; }
            if (en.t < fly) return; m.position.set(T0.pos.x, gy(c, T0.pos.x, T0.pos.z, T0.pos.y) + .06, T0.pos.z); m.rotation.z = -Math.floor((en.t - fly) / e.dot.every * 4) * PI / 8; m.material.opacity = Math.min(.75, (en.t - fly) * 4);
          }); gd.launched = true;
          ent.launched = true; // (once on its foe it lives with the parasite, even if another skill cuts in)
          c.kit.trail(() => (c.t < fly ? ent.obj.position : null), { color: '#e8c070', size: .07, life: .25, dur: fly + .05, every: .015 });
        },
        impact(c, h, ctr, foes) { for (const t of foes) { c.kit.flash({ x: t.pos.x, y: t.pos.y + 1.4, z: t.pos.z }, { color: '#e8c070', r: .9, life: .14 }); flat(c, TEX10.thinRing(), t.pos, { r: .8, lift: .06 }, .5, (en, k, m) => { m.material.color.set('#e8c070'); m.scale.setScalar(1.6 * (1 + k)); m.material.opacity = 1 - k; }); } play('sfx_083_latch', .9); },
        tail: e.dot.n * e.dot.every + .8,
      });
    },
    icon(d) {
      d.poly([[4, 6], [10, 9], [8, 3]], '#e8c070'); d.poly([[20, 6], [14, 9], [16, 3]], '#e8c070');
      d.disk(12, 13, 6, '#4a3418'); d.disk(12, 13, 4.5, '#f4e4bc'); d.line(12, 13, 12, 9.5, '#1a1008'); d.line(12, 13, 14.5, 14, '#1a1008');
      for (const [x0, y0, x1, y1] of [[6, 12, 3, 10], [6, 15, 3, 17], [18, 12, 21, 10], [18, 15, 21, 17]]) d.line(x0, y0, x1, y1, '#2a1c0c');
      d.ring(12, 13, 9, '#e8c070', PI * .2, PI * .8);
    },
    sfx: {
      sfx_083_wind: { rv: .3, f(A, t) { for (let i = 0; i < 4; i++) A.crk(t + i * .05, .01, 400, .2, 3600); A.nz(t, { type: 'bandpass', q: 6, f: 2800, a: .05, d: .3, v: .12, am: [60, .8] }); } },
      sfx_083_latch: { rv: .3, f(A, t) { A.metal(t, 1760, [1, 2.4], [.4, .2], [.12, .08], .07); A.crk(t, .05, 500, .3, 3000); } },
      sfx_083_click: { gap: .05, rv: .3, f(A, t) { A.crk(t, .012, 600, .3, 3500); A.tone(t, { f: 1318.5, a: .002, d: .1, v: .05 }); A.crk(t + .07, .012, 600, .2, 2800); } },
      sfx_083_crumble: { rv: .3, f(A, t) { A.crinkle(t, .25, .25, 2400, 1.5, .006, .015); } },
    },
  },

  // ---- VOID OF EREBUS (ultimate IV): inside a marked 13 m circle the world becomes a starless pocket: motes from outside
  //      bend inward, broken constellations turn backward and shadow chains rise round the edge. An implosion pulls the
  //      ordinary foes in and staggers them; the field contracts in five clear pulses; a black-gold void lance gathers
  //      over the centre and drives down: a black ring rushes in, a gold one bursts out, and dim stars shower down
  skill_095: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.radius, P0 = c.point = c.aimPoint(e.range), [hI, hP, hL] = e.hits, TL = hL.at, END = TL + .9;
      play('sfx_095_open', 1.1);
      // the pocket, its rim, the turning constellations (they jump back a notch at each pulse)
      flat(c, T.pocket(), P0, { r: R, lift: .04 }, END, (en, k, m) => { const t = en.t; m.scale.setScalar(R * 2 * ease(t / .6)); m.material.opacity = (t > TL + .2 ? Math.max(0, 1 - (t - TL - .2) / .6) : 1) * .62; });
      flat(c, T.voidRing(), P0, { r: R, lift: .07 }, END, (en, k, m, dt) => { const t = en.t; m.rotation.z -= .05 * dt; m.material.opacity = t < .3 ? t / .3 : t > TL + .2 ? Math.max(0, 1 - (t - TL - .2) / .6) : 1; });
      let jump = 0;
      for (const [k, r, y, sp] of [[0, R * .8, .25, -.12], [1, R * .45, .4, -.3]]) flat(c, T.constel(k), P0, { r, lift: y }, END, (en, kk, m, dt) => { const t = en.t; m.rotation.z += sp * dt; m.rotation.z += (jump - (m.userData.j || 0)) * -.35; m.userData.j = jump; m.material.opacity = (t < .5 ? t / .5 : t > TL ? Math.max(0, 1 - (t - TL) / .5) : 1) * .9; });
      // motes from beyond the rim, bending inward
      for (let i = 0; i < 24; i++) c.at(.05 + i * .13, null, () => {
        const a0 = Math.random() * TAU, r0 = R + 2 + Math.random() * 3, spin = (Math.random() < .5 ? 1 : -1) * 1.6, y0 = .4 + Math.random() * 1.2;
        cube(c, off(P0, a0, r0, y0), i % 3 ? '#b08aff' : '#ffcf5a', .12, 1.3, (en, k, m) => { const r = r0 * (1 - ease(k)) + .5, a = a0 + spin * k * k; m.position.set(P0.x + Math.sin(a) * r, P0.y + y0 * (1 - k) + .2, P0.z + Math.cos(a) * r); m.scale.setScalar(.12 * (1 - k * .5)); });
      });
      // shadow chains rising round the edge, leaning in; a jerk on each pulse
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + .2, Q = off(P0, a, R * .78), G0 = gy(c, Q.x, Q.z, P0.y);
        bill(c, SCHAIN, SCHAIN_PAL, { x: Q.x, y: G0 - 2, z: Q.z }, { px: .16, depth: 2, outline: '#b08aff' }, TL + .3, (en, k, gr) => {
          const t = en.t, up = ease((t - .3 - i * .04) / .45), jerk = Math.max(0, 1 - (c.t - (gr.userData.jt || -9)) / .2), sink = t > TL - .05 ? clamp01((t - TL + .05) / .3) : 0;
          if (gr.userData.jn !== jump) { gr.userData.jn = jump; gr.userData.jt = c.t; }
          const lean = .12 + jump * .03 + jerk * .08, x = Q.x + (P0.x - Q.x) * lean, z = Q.z + (P0.z - Q.z) * lean;
          gr.position.set(x, G0 - 1.6 + 2.9 * up - 2.9 * sink, z); setOpacity(gr, (up > 0 ? 1 : 0) * (1 - sink));
        });
      }
      c.at(hI.at - .25, null, () => play('sfx_095_gather', 1));
      // the lance gathering over the centre, then falling
      c.at(hP.at + hP.every * (hP.n - 1) + .1, null, () => {
        play('sfx_095_lance', 1.1);
        const top = { x: P0.x, y: P0.y + 10, z: P0.z }, T0 = c.t;
        bill(c, LANCE, LANCE_PAL, top, { px: .26, depth: 2, outline: '#b08aff' }, TL - T0 + .35, (en, k, gr) => {
          const t = en.t, fall = TL - T0, y = t < fall - .12 ? 10 - 2.5 * ease(t / (fall - .12)) : t < fall ? 7.5 - 6.3 * ((t - fall + .12) / .12) ** 2 : 1.2 - (t - fall) * 2;
          gr.position.set(P0.x, P0.y + y + 2.3, P0.z); gr.rotateZ(PI); setOpacity(gr, t < .2 ? t / .2 : t > fall + .1 ? Math.max(0, 1 - (t - fall - .1) / .2) : 1);
          if (t < fall - .1 && Math.random() < .5) { const a = Math.random() * TAU; cube(c, off(P0, a, 3, y + 2), '#ffcf5a', .1, .3, (e2, k2, m) => { m.position.set(P0.x + Math.sin(a) * 3 * (1 - k2), P0.y + y + 2 + 1.5 * (1 - k2), P0.z + Math.cos(a) * 3 * (1 - k2)); }); }
        });
      });
      runStd(c, {
        tail: 1,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'implode') {
            c.kit.shock(P0, { color: '#3a1a7a', r0: R, r1: .5, life: .32 });
            c.kit.wall(P0, { color: '#5a3a9a', r0: R, r1: .5, h: 1.2, layers: 3, life: .32 });
            c.at(c.t + .3, null, () => { c.kit.flash({ x: P0.x, y: P0.y + 1, z: P0.z }, { color: '#b08aff', r: 3.2, life: .22 }); c.kit.groundMark(P0, { kind: 'crack', r: R * .35, color: '#b08aff', life: 3, fade: .3 }); });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#b08aff', r: 1.1, life: .15 });
            play('sfx_095_implode', 1.2); g.shake?.(.35);
          } else if (h.phase === 'pulse') {
            jump = i + 1;
            c.kit.wall(P0, { color: i % 2 ? '#ffcf5a' : '#b08aff', r0: R, r1: 1, h: .9, layers: 2, life: .34 });
            c.kit.shock(P0, { color: '#ffcf5a', r0: R * .96, r1: .8, life: .34, opacity: .9 });
            for (const t of foes) sparks(c, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, 4, { colors: ['#b08aff', '#ffcf5a', '#1a0e2a'], speed: 1.5, gravity: -1, life: .4, size: .08 });
            play('sfx_095_pulse', 1); g.shake?.(.12);
          } else { // the lance
            g.flash?.(.24, '#e8dcff'); g.shake?.(.75); g.hitstop?.(.12);
            play('sfx_095_impact', 1.4); c.at(c.t + .45, null, () => play('sfx_095_tail', 1));
            c.kit.shock(P0, { color: '#0a0614', r0: R, r1: .3, life: .16 });
            c.at(c.t + .14, null, () => {
              c.kit.wall(P0, { color: '#ffcf5a', r0: .4, r1: R * 1.08, h: 1.6, layers: 4, life: .6 });
              c.kit.shock(P0, { color: '#ffe9a0', r0: .4, r1: R * 1.08, life: .7 });
              c.kit.flash({ x: P0.x, y: P0.y + 1.2, z: P0.z }, { color: '#fff0c0', r: 5.5, life: .28 });
              for (let j = 0; j < 22; j++) { const a = Math.random() * TAU, r = Math.random() * R, y0 = 5 + Math.random() * 4, x = P0.x + Math.sin(a) * r, z = P0.z + Math.cos(a) * r; cube(c, { x, y: P0.y + y0, z }, j % 4 ? '#d8d0ff' : '#ffe9a0', .1, 1.3 + Math.random() * .5, (en, k, m) => { const G0 = gy(c, x, z, P0.y); m.position.y = Math.max(G0 + .1, P0.y + y0 - k * (y0 + .4)); m.material.opacity = k > .7 ? (1 - k) / .3 : 1; }); }
            });
            c.kit.groundMark(P0, { kind: 'scorch', r: R * .3, color: '#5a3a9a', life: 3, fade: .5 });
            c.kit.groundMark(P0, { kind: 'crack', r: R * .62, color: '#ffcf5a', life: 2.6, fade: .6 });
            beam(c, { x: P0.x, y: P0.y, z: P0.z }, { x: P0.x, y: P0.y + 14, z: P0.z }, { w: .4, color: '#ffcf5a', core: '#fff6dc' }, .3);
            c.kit.debris(P0, { n: 10, colors: ['#1a0e2a', '#5a3a9a', '#ffcf5a'], size: .22, speed: 7, up: 6, life: 1.2, r0: .6 });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffcf5a', r: 1.4, life: .2 });
          }
        },
      });
    },
    icon(d) {
      d.disk(12, 12, 10.5, '#0c0618'); d.ring(12, 12, 10.5, '#ffcf5a'); d.ring(12, 12, 8.5, '#5a3a9a');
      for (const [x0, y0, x1, y1] of [[5, 8, 9, 6], [9, 6, 11, 9], [15, 16, 18, 14], [6, 16, 8, 18]]) { d.line(x0, y0, x1, y1, '#7a5ac0'); d.p(x0, y0, '#fff0c0'); d.p(x1, y1, '#fff0c0'); }
      d.line(12, 1, 12, 15, '#ffcf5a', 2); d.line(12, 2, 12, 14, '#120a1e'); d.poly([[10, 14], [14, 14], [12, 19]], '#9a6aff'); d.p(12, 18, '#ffffff');
    },
    sfx: {
      sfx_095_open: { rv: .9, duck: [.35, 1.2], f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 4000], [.9, 250]], a: .5, d: .3, v: .4 }); A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.9, 55]], a: .3, d: .5, v: .08, filt: ['lowpass', 600, 1] }); A.choir(t + .1, [45, 52, 56, 63], .5, .3, .6, .1); } },
      sfx_095_gather: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.25, 200]], a: .2, d: .05, v: .45 }); } },
      sfx_095_implode: { rv: .6, f(A, t) { A.tone(t, { fc: [[0, 60], [.4, 30]], a: .002, d: .5, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.3, 1800]], a: .01, d: .35, v: .8 }); A.metal(t + .05, 196, [1, 1.41, 2.6], [.4, .3, .2], [.8, .6, .4], .07); } },
      sfx_095_pulse: { gap: .2, rv: .5, f(A, t) { A.tone(t, { fc: [[0, 70], [.25, 38]], a: .004, d: .25, v: .75 }); A.tone(t + .14, { fc: [[0, 60], [.2, 34]], a: .004, d: .2, v: .45 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 400, d: .2, v: .4 }); } },
      sfx_095_lance: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 300], [.7, 1400]], a: .3, d: .3, v: .06, vib: [7, 40] }); A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 600], [.7, 3200]], a: .4, d: .2, v: .2 }); } },
      sfx_095_impact: { rv: .85, duck: [.5, 2.2], f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 200], [.14, 3000]], a: .12, d: .02, v: .6 }); A.tone(t + .14, { fc: [[0, 75], [1.2, 24]], a: .002, d: 1.3, v: 1 }); const r = A.nz(t + .14, { buf: 'brown', type: 'lowpass', fc: [[0, 3000], [1, 140]], a: .003, d: 1.1, v: 1.3 }); A.wobble(r.g2, t + .14, 1, .08, .1); A.metal(t + .16, 233, [1, 2.76, 5.4], [.5, .3, .2], [2, 1.4, .8], .1); A.crk(t + .14, .8, [100, 8], .35, 2200, 'bandpass', 1); } },
      sfx_095_tail: { rv: .95, f(A, t) { for (let i = 0; i < 8; i++) A.tone(t + i * .11, { f: [1760, 2093, 1568, 2637, 1975, 2349, 1760, 3136][i], a: .003, d: .5, v: .025 }); A.choir(t, [45, 52, 57], .2, .4, 1.4, .07); } },
    },
  },
};
export { runeSprite, beam, card, PLANE };
