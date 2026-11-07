// Skill rework (v31), segment 3 pack (stage B, agent SK1): the authored look, sound and icon of skill_013-018, the side skill
// skill_075 and the third ultimate skill_087 (data: js/skilldata/seg03.js). Mechanics come from the data through runStd
// (skillstd.js), except where the runner has no shape for them yet (Aether Orbs' seeking orbs, Tempest Echo's echo, Phoenix
// Blood's heal over time): those are scheduled here on the same core (c.at, resolveHit, core.targets), noted for the merge.
// Shared SK1 helpers (ground decals, flat voxels, the guard on her damage, heals) live in seg01.js (SK).
import * as THREE from '../three.module.min.js';
import { runStd, resolveHit, firstAlong } from '../skillstd.js';
import { blockedAt, losClear, alive } from '../skillcore.js';
import { voxel, setOpacity, shadeHex } from '../skillkit.js';
import { SK } from './seg01.js';

const PI = Math.PI;
const { play, at, fwd } = SK;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const gnd = (c, x, z, y) => c.kit.raw.ground(x, z, y);

// ------------------------------------------------------------------------------------------------ ground art
// Thunder Spear: a long zig-zag bolt with branching filaments (laid along the line, its top away from her), a pierced
// foe's spark of forks, the spearhead
const BOLT = (seed) => SK.tex('bolt013_' + seed, 32, (d) => {
  const rnd = SK.rng(13 + seed * 7); let x = 16;
  for (let y = 255; y >= 0; y -= 6) {
    const nx = Math.max(5, Math.min(27, 16 + (rnd() - .5) * 18));
    d.line(x, y, nx, y - 6, '#5a8aff', 3); d.line(x, y, nx, y - 6, '#bfe4ff', 2); d.line(x, y, nx, y - 6, '#ffffff');
    if (rnd() < .3) { let bx = nx, by = y - 6; const dir = nx > 16 ? 1 : -1; for (let k = 0; k < 4; k++) { const ex = bx + dir * (2 + rnd() * 3), ey = by - 2 - rnd() * 4; d.line(bx, by, ex, ey, '#8ab8ff'); bx = ex; by = ey; } }
    x = nx;
  }
}, 256);
const FORKS = () => SK.tex('forks013', 48, (d) => {
  const rnd = SK.rng(31);
  for (let i = 0; i < 7; i++) { let a = i / 7 * PI * 2 + rnd() * .4, x = 24, y = 24; for (let k = 0; k < 5; k++) { a += (rnd() - .5) * 1; const nx = x + Math.cos(a) * 4, ny = y + Math.sin(a) * 4; d.line(x, y, nx, ny, k < 2 ? '#ffffff' : '#8ab8ff'); x = nx; y = ny; } }
  d.disk(24, 24, 3, '#ffffff');
});
const SPEAR = ['..W..', '.WCW.', '.WCW.', 'WCCCW', 'WCBCW', '.CBC.', '..B..', '..B..', '..B..', '..B..', '..B..', '..B..'];
const SPEAR_PAL = { W: '#ffffff', C: '#bfe4ff', B: '#5a8aff' };
// Lionheart Rush: the mane (gold tufts round her shoulders, seen from above), a paw print, the closing cross of claws
const MANE = () => SK.tex('mane014', 64, (d) => {
  const rnd = SK.rng(14);
  for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2, r1 = 22 + rnd() * 8; for (let r = 11; r < r1; r += .5) { const q = (r - 11) / (r1 - 11); d.disk(31.5 + Math.cos(a + q * .25) * r, 31.5 + Math.sin(a + q * .25) * r, 2.6 * (1 - q * .7), q < .3 ? '#8a4a10' : q < .7 ? '#e0a030' : '#ffe08a'); } }
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.hypot(x - 31.5, y - 31.5) < 10) d.x.clearRect(x, y, 1, 1);
});
const PAW = () => SK.tex('paw014', 32, (d) => {
  d.ell(16, 21, 8.5, 7.5, '#5a2a08'); for (const [x, y] of [[7, 12], [12, 8], [20, 8], [25, 12]]) d.disk(x, y, 4.6, '#5a2a08');
  d.ell(16, 21, 7, 6, '#ffb030'); d.ell(16, 21, 5, 4, '#fff2b0');
  for (const [x, y] of [[7, 12], [12, 8], [20, 8], [25, 12]]) { d.disk(x, y, 3.4, '#ffb030'); d.disk(x, y, 2, '#fff2b0'); }
});
const CLAWX = () => SK.tex('clawx014', 64, (d) => {
  for (const s of [-1, 1]) for (let j = -1; j <= 1; j++) for (let k = 0; k <= 40; k++) {
    const q = k / 40, u = (q - .5) * 52, v = j * 7 + Math.sin(q * PI) * 4, w = Math.sin(q * PI) * 2.2 + .3;
    const x = 31.5 + (u * Math.cos(s * PI / 4) - v * Math.sin(s * PI / 4)), y = 31.5 + (u * Math.sin(s * PI / 4) + v * Math.cos(s * PI / 4));
    d.disk(x, y, w + 1, '#8a4a10'); d.disk(x, y, w, k % 7 ? '#ffe08a' : '#ffffff');
  }
});
// Moonlit Reversal: a silver crescent (two close into a ring round her), the eclipse, a thin blade crescent
const CRESC = () => SK.tex('cresc015', 64, (d) => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const r = Math.hypot(x - 31.5, y - 31.5), r2 = Math.hypot(x - 31.5 - 9, y - 31.5); if (r < 30 && r > 24 && x < 40 && r2 > 22) d.p(x, y, r > 28.5 ? '#6a7a9a' : r > 26 ? '#ffffff' : '#c8d8f0'); } });
const ECLIPSE = () => SK.tex('eclipse015', 64, (d) => { for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; d.line(31.5 + Math.cos(a) * 15, 31.5 + Math.sin(a) * 15, 31.5 + Math.cos(a) * (i % 2 ? 24 : 30), 31.5 + Math.sin(a) * (i % 2 ? 24 : 30), i % 2 ? '#bfd8ff' : '#ffffff'); } d.disk(31.5, 31.5, 15, '#ffffff'); d.disk(31.5, 31.5, 13, '#0a0c18'); d.ring(31.5, 31.5, 14, '#d8e8ff', 1); });
const BLADE = () => SK.tex('blade015', 64, (d) => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const r = Math.hypot(x - 31.5, y - 50), r2 = Math.hypot(x - 31.5, y - 56); if (r < 30 && r > 18 && y < 48 && r2 > 26) d.p(x, y, r > 27 ? '#ffffff' : '#c8d8f0'); } });
// Roots of Gaia: the jade-cracked ground and its vine border (the true radius), a root curl, the vines round a rooted foe
const GAIA = () => SK.tex('gaia016', 96, (d) => {
  const rnd = SK.rng(16);
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + rnd() * .3; d.crack(47.5 + Math.cos(a) * 4, 47.5 + Math.sin(a) * 4, a, 26 + rnd() * 12, '#0e2410', '#5af0a0', rnd, .8); }
  for (let i = 0; i < 160; i++) { const a = i / 160 * PI * 2, r = 44 + Math.sin(a * 9) * 1.6; d.disk(47.5 + Math.cos(a) * r, 47.5 + Math.sin(a) * r, 1.3, '#2a7a2a'); if (i % 10 === 0) { const b = a + .12; d.ell(47.5 + Math.cos(b) * (r - 3), 47.5 + Math.sin(b) * (r - 3), 3, 1.5, '#5ac040', b); } }
  d.disk(47.5, 47.5, 4, '#5af0a0'); d.disk(47.5, 47.5, 2, '#d8ffe8');
});
const CURL = () => SK.tex('curl016', 24, (d) => { for (let i = 0; i < 40; i++) { const q = i / 40, a = q * PI * 3, r = 1 + q * 9; d.disk(11.5 + Math.cos(a) * r, 11.5 + Math.sin(a) * r, 1.2, q < .5 ? '#6a4a2a' : '#4a8a3a'); } });
const ROOTRING = () => SK.tex('rootring016', 48, (d) => { for (let i = 0; i < 90; i++) { const a = i / 90 * PI * 2, r = 18 + Math.sin(a * 7) * 3; d.disk(23.5 + Math.cos(a) * r, 23.5 + Math.sin(a) * r, 1.6, i % 3 ? '#5a3a1a' : '#4a8a3a'); } for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; d.line(23.5 + Math.cos(a) * 18, 23.5 + Math.sin(a) * 18, 23.5 + Math.cos(a) * 23, 23.5 + Math.sin(a) * 23, '#c8f0a0'); } });
// Phoenix Blood: the phoenix seen from above (wings spread, a fan of tail feathers), and its feather
const PHOENIX = () => SK.tex('phoenix017', 96, (d) => {
  const draw = (ink) => {
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = -PI / 2 + s * (.5 + i * .22), L = 40 - i * 2.5; for (let r = 6; r < L; r += .5) { const q = r / L, w = 3.2 * (1 - q * .6); d.disk(47.5 + Math.cos(a) * r * 1.05, 44 + Math.sin(a) * r * .75 + q * q * 12, w + (ink ? 1.3 : 0), ink || (q < .4 ? '#c8301a' : q < .8 ? '#ff8a3a' : '#ffd060')); } }
    for (let i = -2; i <= 2; i++) for (let r = 0; r < 34; r += .5) { const a = PI / 2 + i * .16, q = r / 34; d.disk(47.5 + Math.cos(a) * r, 52 + Math.sin(a) * r, 2.2 * (1 - q * .5) + (ink ? 1.3 : 0), ink || (q < .6 ? '#ff6a1a' : '#ffe08a')); }
  };
  draw('#4a0e06'); draw(null);
  d.ell(47.5, 44, 6, 11, '#ffb040'); d.disk(47.5, 31, 4.5, '#ffd060'); d.poly([[45, 27], [47.5, 21], [50, 27]], '#fff2b0'); d.p(46, 30, '#3a0a06'); d.p(49, 30, '#3a0a06');
});
const PFEATHER = ['....Y....', '...YOY...', '..YOROY..', '..YOROY..', '.YORRROY.', '.YORWROY.', '.YORWROY.', '.YORWROY.', '..YRWRY..', '..YRWRY..', '...YWY...', '....W....', '....W....', '....B....'];
const PFEATHER_PAL = { Y: '#ffd060', O: '#ff8a3a', R: '#c8301a', W: '#fff2b0', B: '#6a2a10' };
// Aether Orbs: the little rune ring round each orb
const RUNERING = () => SK.tex('runering018', 32, (d) => { d.ring(15.5, 15.5, 14, '#ffcf5a', 1); d.ring(15.5, 15.5, 11, '#b08aff', 1); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; d.disk(15.5 + Math.cos(a) * 12.5, 15.5 + Math.sin(a) * 12.5, 1.3, i % 2 ? '#fff2c0' : '#d8b8ff'); } });
// Tempest Echo: the wind anchor left where she started
const ANCHOR = () => SK.tex('anchor075', 64, (d) => { d.ring(31.5, 31.5, 28, '#7ad8f0', 2); d.ring(31.5, 31.5, 22, '#d8f4ff', 1); for (let k = 0; k < 3; k++) for (let i = 0; i < 30; i++) { const q = i / 30, a = k * PI * 2 / 3 + q * PI * 1.4, r = 4 + q * 16; d.disk(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, 1.4 - q * .6, q < .5 ? '#ffffff' : '#7ad8f0'); } });
const STREAK = () => SK.tex('streak075', 32, (d) => { for (let y = 0; y < 128; y += 1) { const q = y / 127; for (const [x0, w, c] of [[8, 1, '#7ad8f0'], [16, 2, '#ffffff'], [24, 1, '#7ad8f0']]) if ((y + x0) % 9 < 6) d.rect(x0 - w / 2 + Math.sin(q * 6 + x0) * 1.5, y, w + 1, 1, q < .15 ? '#d8f4ff' : c); } }, 128);
// Leviathan's Crownfall: the tidal ring (a band of breaking crests), the trident sigil, the whirlpool, the foam left behind
const TIDE = () => SK.tex('tide087', 128, (d) => {
  for (let i = 0; i < 360; i++) { const a = i / 360 * PI * 2, w = 6 + Math.sin(a * 14) * 2.5; for (let k = 0; k < w; k++) { const r = 62 - k; d.p(63.5 + Math.cos(a) * r, 63.5 + Math.sin(a) * r, k < 1.5 ? '#ffffff' : k < 3 ? '#bff8ff' : k < w - 1 ? '#3ab0d0' : '#0a5a7a'); } if (i % 15 < 4) d.p(63.5 + Math.cos(a) * (56 - w), 63.5 + Math.sin(a) * (56 - w), '#e8fbff'); }
});
const TRIDENT = () => SK.tex('trident087', 64, (d) => {
  d.ring(31.5, 31.5, 30, '#5ad8e0', 1); d.ring(31.5, 31.5, 27, '#bff8ff', 1);
  d.line(31.5, 12, 31.5, 54, '#e8fbff', 3); d.line(20, 14, 20, 28, '#e8fbff', 3); d.line(43, 14, 43, 28, '#e8fbff', 3); d.line(20, 28, 43, 28, '#e8fbff', 3);
  for (const x of [20, 31.5, 43]) d.poly([[x - 3.5, 15], [x, 7], [x + 3.5, 15]], '#ffffff'); d.disk(31.5, 54, 3, '#5ad8e0');
});
const WHIRL = () => SK.tex('whirl087', 96, (d) => { for (let k = 0; k < 4; k++) for (let i = 0; i < 120; i++) { const q = i / 120, a = k * PI / 2 + q * PI * 3, r = 3 + q * 42; d.disk(47.5 + Math.cos(a) * r, 47.5 + Math.sin(a) * r, 2.6 - q * 1.4, q < .2 ? '#ffffff' : q < .6 ? '#5ad8e0' : '#1a7aa0'); } d.disk(47.5, 47.5, 5, '#06243a'); });
const FOAM = () => SK.tex('foam087', 96, (d) => { const rnd = SK.rng(87); for (let i = 0; i < 260; i++) { const a = rnd() * PI * 2, r = Math.sqrt(rnd()) * 46; d.p(47.5 + Math.cos(a) * r, 47.5 + Math.sin(a) * r, rnd() < .6 ? '#ffffff' : '#bff8ff'); if (rnd() < .3) d.p(48.5 + Math.cos(a) * r, 47.5 + Math.sin(a) * r, '#e8fbff'); } });
const DROP = ['.W.', 'WCW', 'CLC', 'CLC', '.C.'];
const DROP_PAL = { W: '#ffffff', C: '#5ad8e0', L: '#bff8ff' };

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Thunder Spear: crackles gather in her hand into a spearhead while a faint lane shows the line; the bolt leaps the
  //      whole lane as a zig-zag with branching filaments, the spearhead streaking along it; each pierced foe gets its own
  //      white-blue spark of forks, one after another down the line
  skill_013: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, HIT = e.hits[0].at;
      play('sfx_013_charge', .9);
      const hold = voxel(SPEAR, SPEAR_PAL, { px: .07, depth: 2, outline: '#10183a' }), grp = new THREE.Group(); hold.rotation.x = -PI / 2; grp.add(hold);
      c.kit.add(grp, HIT, (en) => { const P = at(p, p.facing, .7, 1.35); grp.position.set(P.x, P.y, P.z); grp.rotation.y = p.facing; grp.scale.setScalar(Math.min(1, en.t / (HIT * .8))); if (Math.random() < .5) g.fx?.spawn?.(V3(P.x + (Math.random() - .5) * .8, P.y + (Math.random() - .5) * .6, P.z + (Math.random() - .5) * .8), 1, { colors: ['#ffffff', '#bfe4ff'], speed: 2, gravity: 0, life: .15, size: .06 }); });
      runStd(c, {
        windup(c) {
          const f = c.p.facing, L = e.range; SK.decal(c, BOLT(9), at(p, f, L / 2 + .5, 0), { w: e.width * .8, h: L, rot: SK.rotFor(f), life: HIT, fin: .15, fade: .1, opacity: .22, add: true, order: 5 });
        },
        impact(c, h, ctr, foes) {
          const o = c.origin, f = o.f, dir = fwd(f, 1); let L = e.range;
          for (let s = .8; s <= e.range; s += .4) if (blockedAt(g, o.x + dir.x * s, o.z + dir.z * s)) { L = s; break; }
          const mid = { x: o.x + dir.x * (L / 2 + .3), y: o.y, z: o.z + dir.z * (L / 2 + .3) };
          play('sfx_013_bolt'); g.flash?.(.05, '#d8ecff'); g.shake?.(.14);
          for (const [sd, w, op] of [[1, 1.7, 1], [2, 1.1, .7]]) SK.decal(c, BOLT(sd), mid, { w, h: L, rot: SK.rotFor(f) + (sd === 2 ? PI : 0), life: .38, add: true, order: 6, fade: .5, opacity: op, upd: (en, k, m) => { m.material.opacity *= .55 + Math.random() * .45; } });
          SK.decal(c, BOLT(3), mid, { w: 1.2, h: L, rot: SK.rotFor(f), life: 1.1, opacity: .45, fade: .6, order: 4, upd: (en, k, m) => { m.material.color.set('#2a2a48'); } });
          // the spearhead streaks down the lane
          const sp = voxel(SPEAR, SPEAR_PAL, { px: .09, depth: 2, outline: '#10183a' }), sg = new THREE.Group(); sp.rotation.x = -PI / 2; sg.add(sp); sg.rotation.y = f;
          const S0 = at(p, f, .8, 1.2), ent = c.kit.add(sg, .14, (en, k) => { sg.position.set(S0.x + dir.x * L * k, S0.y, S0.z + dir.z * L * k); });
          c.kit.trail(() => (ent.dead ? null : sg.position), { color: '#bfe4ff', size: .12, life: .2, dur: .3, every: .01 });
          c.kit.flash(at(p, f, .8, 1.2), { color: '#ffffff', r: 1.6, life: .14 });
          foes.forEach((fo, i) => c.at(c.t + .02 + i * .035, null, () => {
            if (!fo || fo.dead) return; const P = { x: fo.pos.x, y: fo.pos.y, z: fo.pos.z };
            c.kit.flash({ x: P.x, y: P.y + 1.1, z: P.z }, { color: '#bfe4ff', r: 1.3 - i * .1, life: .16 });
            SK.decal(c, FORKS(), P, { r: 1.1 - i * .08, rot: Math.random() * PI * 2, life: .45, add: true, order: 6, fade: .6 });
            g.fx?.spawn?.(V3(P.x, P.y + 1.1, P.z), 5, { colors: ['#ffffff', '#bfe4ff', '#5a8aff'], speed: 4, gravity: 0, life: .2, size: .07 });
            play('sfx_013_pierce', .7);
          }));
        },
      });
    },
    icon(d) {
      d.line(3, 21, 15, 9, '#5a8aff', 2); d.poly([[13, 7], [21, 3], [17, 11]], '#ffffff'); d.line(14, 10, 20, 4, '#bfe4ff');
      for (const [x0, y0, x1, y1] of [[5, 15, 9, 16], [9, 16, 7, 19], [11, 9, 9, 6], [16, 15, 19, 17], [19, 17, 18, 20]]) d.line(x0, y0, x1, y1, '#bfe4ff');
      d.p(21, 3, '#ffffff'); d.p(4, 20, '#ffffff');
    },
    sfx: {
      sfx_013_charge: { rv: .25, f(A, t) { A.crk(t, .3, [40, 200], .25, 4000); A.tone(t, { w: 'square', fc: [[0, 200], [.3, 900]], a: .05, d: .25, v: .04, filt: ['bandpass', 1500, 2] }); } },
      sfx_013_bolt: { rv: .45, f(A, t) { A.nz(t, { type: 'highpass', f: 1800, d: .12, v: .9 }); A.crk(t, .35, [300, 30], .5, 3000); A.tone(t, { fc: [[0, 1200], [.15, 120]], d: .15, v: .25 }); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 600, d: .4, v: .5 }); } },
      sfx_013_pierce: { gap: .03, rv: .2, f(A, t) { A.metal(t, 1760, [1, 2.3], [.4, .2], [.08, .05], .08); A.crk(t, .06, 400, .3, 5000); } },
    },
  },

  // ---- Lionheart Rush: a spectral gold mane flares round her shoulders; she rushes the lane leaving glowing paw prints, each
  //      foe she passes raked once; at the end two sets of claws cross in an X before her
  skill_014: {
    run(c) {
      const p = c.p, g = c.g; let lastPaw = null, side = 1;
      play('sfx_014_roar', .9);
      SK.decal(c, MANE(), p.pos, { r: 1.05, life: .75, grow: .12, s0: .4, fade: .35, add: true, order: 7, upd: (en, k, m) => { m.position.set(p.pos.x, p.pos.y + 1.35 + (p.lift || 0), p.pos.z); m.rotation.z = SK.rotFor(p.facing) + Math.sin(en.t * 30) * .05; } });
      c.kit.flash(at(p, p.facing, .3, 1.5), { color: '#ffcf5a', r: 1.4, life: .16 });
      runStd(c, {
        dashStart(c) { lastPaw = { x: p.pos.x, z: p.pos.z }; c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .2, z: p.pos.z }), { color: '#e0a030', size: .16, life: .4, dur: .4, every: .02, jitter: .25 }); },
        dashStep(c, pos) {
          if (lastPaw && Math.hypot(pos.x - lastPaw.x, pos.z - lastPaw.z) > 1.05) {
            lastPaw = { x: pos.x, z: pos.z }; side = -side; const f = p.facing, o = fwd(f + PI / 2, .35 * side);
            SK.decal(c, PAW(), { x: pos.x + o.x, y: pos.y, z: pos.z + o.z }, { r: .58, rot: SK.rotFor(f), life: 1.4, opacity: .95, order: 5, fade: .5, grow: .06, s0: 1.6 });
            c.kit.afterimage(p.rig, { color: '#ffcf5a', op: .35, life: .25 }); play('sfx_014_paw', .5);
          }
        },
        impact(c, h, ctr, foes) {
          if (h.phase === 'path') {
            for (const f of foes) { c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ffcf5a', r: 1.1, life: .14 }); SK.decal(c, CLAWX(), f.pos, { r: .8, rot: SK.rotFor(p.facing) + PI / 4, life: .4, add: true, order: 6, fade: .5 }); }
            if (foes.length) { play('sfx_014_rake', .8); g.hitstop?.(.03); }
          } else {
            const P = at(p, p.facing, 1, 0), C = { x: P.x, y: gnd(c, P.x, P.z, p.pos.y), z: P.z };
            SK.decal(c, CLAWX(), C, { r: 1.9, rot: SK.rotFor(p.facing), life: .7, grow: .08, s0: .3, add: true, order: 6, fade: .5 });
            c.kit.shock(p.pos, { color: '#ffcf5a', r0: .4, r1: h.r || 2, life: .3 });
            c.kit.flash({ x: C.x, y: C.y + 1.1, z: C.z }, { color: '#fff2b0', r: 1.7, life: .16 });
            play('sfx_014_cross'); if (foes.length) g.shake?.(.16);
          }
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; d.line(12 + Math.cos(a) * 4, 10 + Math.sin(a) * 4, 12 + Math.cos(a) * 8, 10 + Math.sin(a) * 8, i % 2 ? '#e0a030' : '#ffe08a', 2); }
      d.disk(12, 10, 3.5, '#ffcf5a'); d.p(11, 9, '#3a1a08'); d.p(13, 9, '#3a1a08');
      for (const [x, y] of [[4, 21], [9, 19], [15, 21], [20, 19]]) { d.disk(x, y, 1.6, '#ffcf5a'); } d.line(2, 23, 22, 23, '#8a4a10');
    },
    sfx: {
      sfx_014_roar: { rv: .4, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.25, 85], [.45, 70]], a: .03, d: .4, v: .16, filt: ['lowpass', 900, 2], vib: [9, 80, 0] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, f: 700, a: .03, d: .35, v: .25, am: [22, .6] }); } },
      sfx_014_paw: { gap: .05, rv: .15, f(A, t) { A.tone(t, { fc: [[0, 160], [.06, 70]], d: .07, v: .25 }); } },
      sfx_014_rake: { gap: .05, rv: .2, f(A, t) { for (let i = 0; i < 3; i++) A.nz(t + i * .02, { type: 'bandpass', q: 3, fc: [[0, 2500], [.06, 1200]], d: .06, v: .35 }); } },
      sfx_014_cross: { rv: .35, f(A, t) { for (const dt of [0, .06]) { A.nz(t + dt, { type: 'bandpass', q: 2, fc: [[0, 3200], [.12, 900]], d: .12, v: .55 }); A.metal(t + dt, 880, [1, 2.4], [.4, .2], [.2, .1], .08); } A.tone(t, { fc: [[0, 140], [.15, 55]], d: .18, v: .45 }); } },
    },
  },

  // ---- Moonlit Reversal: two silver crescents close round her into a ring (the 0.6 s stance). A blow that lands then is
  //      caught (blocked) and answered: an eclipse flares before her and two mirrored blade crescents cut; untouched, a
  //      single lesser crescent slash
  skill_015: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, WIN = e.hits.find((h) => h.cond === 'counter')?.at ?? .6, base = SK.rotFor(p.facing);
      play('sfx_015_stance', .9);
      for (const s of [0, 1]) SK.decal(c, CRESC(), p.pos, { r: 1.25, life: WIN + .15, fin: .08, fade: .2, add: true, order: 6, upd: (en, k, m) => { const q = Math.min(1, en.t / WIN), qq = 1 - (1 - q) ** 2; m.position.set(p.pos.x, gnd(c, p.pos.x, p.pos.z, p.pos.y) + .06, p.pos.z); m.rotation.z = base + s * PI + (1 - qq) * 1.4 * (s ? -1 : 1); if (c.flags.countered) m.material.opacity = Math.min(1, m.material.opacity * 1.6); } });
      SK.decal(c, SK.ringTex('#c8d8f0', .5, 'moon'), p.pos, { r: .9, life: WIN, fin: .1, fade: .3, opacity: .25, add: true, order: 5 });
      // the stance: the first blow that would land on her inside it is caught (blocked) and arms the counter
      SK.guard(c, (amount, from, o) => {
        if (c.t >= WIN || !from || p.inv > 0 || p.dead || o?.tick || c.interrupted) return;
        if (!c.flags.countered) { c.flags.countered = true; play('sfx_015_catch'); c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#ffffff', r: 1.6, life: .14 }); SK.ringMove(c, p.pos, { color: '#ffffff', r0: 1.4, r1: .5, life: .2, ease: 'in' }); g.hitstop?.(.06); }
        return 'blocked';
      });
      runStd(c, {
        counter: (c) => !!c.flags.countered,
        impact(c, h, ctr, foes) {
          const f = p.facing, P = at(p, f, 1.3, 0), C = { x: P.x, y: gnd(c, P.x, P.z, p.pos.y), z: P.z };
          if (h.cond === 'counter') {
            play('sfx_015_counter'); g.flash?.(.07, '#e8f0ff'); g.shake?.(.2); g.hitstop?.(.08);
            SK.decal(c, ECLIPSE(), C, { r: 1.5, life: .5, grow: .07, s0: .3, add: true, order: 7, fade: .6 });
            c.kit.flash({ x: C.x, y: C.y + 1.2, z: C.z }, { color: '#ffffff', r: 2.4, life: .2 });
            for (const s of [-1, 1]) SK.decal(c, BLADE(), at(p, f + s * .35, 1.5, 0), { r: 1.6, rot: SK.rotFor(f) + s * .7, life: .32, add: true, order: 7, fade: .5, grow: .06, s0: .5 });
          } else if (h.cond === 'alt') {
            play('sfx_015_slash', .8);
            SK.decal(c, BLADE(), at(p, f, 1.4, 0), { r: 1.3, rot: SK.rotFor(f), life: .26, add: true, order: 7, fade: .5, opacity: .75 });
          } else return;
          for (const fo of foes) c.kit.flash({ x: fo.pos.x, y: fo.pos.y + 1, z: fo.pos.z }, { color: '#d8e8ff', r: h.cond === 'counter' ? 1.3 : .8, life: .14 });
        },
      });
    },
    icon(d) {
      d.disk(12, 12, 10, '#d8e8ff'); d.disk(16, 10, 9, '#141838'); d.ring(12, 12, 10, '#ffffff', PI * .55, PI * 1.45);
      d.line(6, 19, 19, 5, '#ffffff', 2); d.line(7, 19, 19, 6, '#9ab0d8'); d.p(19, 4, '#ffffff'); d.p(20, 18, '#d8e8ff');
    },
    sfx: {
      sfx_015_stance: { rv: .6, f(A, t) { A.metal(t, 1046.5, [1, 2.01, 3.5], [.3, .2, .1], [.6, .4, .3], .06); A.tone(t, { w: 'sine', fc: [[0, 520], [.6, 780]], a: .1, h: .3, d: .2, v: .05, vib: [5, 15] }); } },
      sfx_015_catch: { rv: .4, f(A, t) { A.metal(t, 1568, [1, 2.4, 3.9], [.5, .3, .2], [.4, .3, .2], .16); A.nz(t, { type: 'highpass', f: 3000, d: .05, v: .5 }); } },
      sfx_015_counter: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 4000], [.2, 900]], d: .2, v: .7 }); A.metal(t + .02, 784, [1, 2.4, 3.9, 5.2], [.5, .3, .2, .1], [.8, .6, .4, .2], .14); A.tone(t, { fc: [[0, 180], [.25, 50]], d: .3, v: .5 }); A.choir(t + .05, [72, 76, 79], .02, .1, .5, .06); } },
      sfx_015_slash: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2800], [.12, 1000]], d: .12, v: .4 }); A.metal(t, 1318.5, [1, 2.4], [.3, .15], [.15, .1], .05); } },
    },
  },

  // ---- Roots of Gaia: at the chosen spot the ground cracks jade inside a vine-bordered circle (its true radius); roots spiral
  //      up out of it in staggered bursts; rooted foes stand in a ring of vines; thorn tips stab up round each thorned foe on
  //      every thorn tick
  skill_016: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.radius, HIT = e.hits[0].at, root = (e.cc || []).find((x) => x.k === 'root'), dot = e.dot;
      const P0 = c.aimPoint(e.range); // (the same point runStd fixes for the cast)
      play('sfx_016_crack', .9);
      SK.decal(c, GAIA(), P0, { r: R, rot: Math.random() * PI * 2, life: HIT + dot.n * dot.every + .6, grow: .3, s0: .25, fin: .1, fade: .25, order: 4 });
      c.kit.flash(at(p, p.facing, .6, 1.3), { color: '#5af0a0', r: .9, life: .2 });
      // the roots: spiralling spikes bursting up in turn
      const spikes = [];
      for (let j = 0; j < 8; j++) {
        const a = j / 8 * PI * 2 + Math.random() * .5, r = j ? .8 + Math.random() * (R - 1.1) : 0, x = P0.x + Math.sin(a) * r, z = P0.z + Math.cos(a) * r, y0 = gnd(c, x, z, P0.y), t0 = .16 + j * .035, n = 7;
        const grp = new THREE.Group(), segs = []; grp.position.set(x, y0, z);
        for (let k = 0; k < n; k++) { const m = SK.box(k === n - 1 ? '#c8f0a0' : k % 2 ? '#5a3a1a' : '#4a7a2a', .22 * (1 - k / n * .65)); grp.add(m); segs.push(m); }
        spikes.push(grp);
        c.at(t0, null, () => SK.decal(c, CURL(), { x, y: y0, z }, { r: .45, rot: a, life: 2.2, fin: .05, fade: .4, order: 5, spin: 1.5 }));
        c.kit.add(grp, HIT + dot.n * dot.every + .4, (en) => {
          const t = en.t - t0, h = t < 0 ? 0 : Math.min(1, t / .22), pulse = grp.userData.pulse || 0, end = en.life - en.t;
          grp.visible = t >= 0; grp.userData.pulse = Math.max(0, pulse - .05);
          segs.forEach((m, k) => { const q = k / n, ang = q * PI * 2.2 + a; m.position.set(Math.cos(ang) * .18 * (1 - q), q * 1.25 * h * (1 + pulse * .25), Math.sin(ang) * .18 * (1 - q)); m.rotation.y = ang; });
          grp.scale.setScalar(Math.max(.01, Math.min(1, end / .3)));
        });
      }
      runStd(c, {
        impact(c, h, ctr, foes) {
          play('sfx_016_burst'); g.shake?.(.12);
          c.kit.flash({ x: P0.x, y: P0.y + .6, z: P0.z }, { color: '#5af0a0', r: 2, life: .2 });
          c.kit.debris(P0, { n: 10, colors: ['#5a3a1a', '#4a7a2a', '#8a6a48'], size: .14, speed: 3, up: 4, life: .7, r0: .8 });
          if (root) for (const f of foes) SK.decal(c, ROOTRING(), f.pos, { r: (f.radius || .5) + .55, life: root.dur * (f.elite || f.leader ? root.elite ?? .5 : 1), fin: .08, fade: .25, order: 5, spin: .6, upd: (en, k, m) => { if (f.dead) return false; m.position.x = f.pos.x; m.position.z = f.pos.z; } });
          // thorn ticks: the core ticks the status; here the thorn tips stab up round each foe still thorned, and the roots pulse
          for (let k = 1; k <= dot.n; k++) c.at(c.t + k * dot.every, null, () => {
            for (const s of spikes) s.userData.pulse = 1;
            let any = false;
            for (const f of foes) {
              if (f.dead || !c.core.statusOn(f, 'thorn').length && k > 1) continue; any = true;
              for (let j = 0; j < 5; j++) { const a = j / 5 * PI * 2 + k, m = SK.box('#c8f0a0', .08, .5, .08), fx = f.pos.x + Math.sin(a) * .55, fz = f.pos.z + Math.cos(a) * .55, fy = gnd(c, fx, fz, f.pos.y);
                c.kit.add(m, .3, (en, q) => { m.position.set(fx, fy + .25 * Math.sin(PI * q) - .1, fz); m.rotation.set(Math.cos(a) * .5, 0, -Math.sin(a) * .5); m.scale.y = .5 * Math.sin(PI * q) + .05; }); }
            }
            if (any) play('sfx_016_thorn', .6);
          });
        },
        tail: dot.n * dot.every + .3,
      });
    },
    icon(d) {
      d.ring(12, 15, 9, '#2a7a2a'); for (const [x, s] of [[7, 1], [12, -1], [17, 1]]) for (let i = 0; i < 12; i++) d.disk(x + Math.sin(i * .7) * 1.5 * s, 20 - i * 1.3, 1.2 - i * .05, i > 9 ? '#c8f0a0' : i % 2 ? '#5a3a1a' : '#4a7a2a');
      d.line(4, 17, 8, 15, '#5af0a0'); d.line(16, 17, 21, 18, '#5af0a0'); d.p(12, 15, '#d8ffe8');
    },
    sfx: {
      sfx_016_crack: { rv: .3, f(A, t) { A.crk(t, .35, [20, 90], .3, 1200, 'bandpass', 1); A.tone(t, { w: 'triangle', fc: [[0, 180], [.35, 260]], a: .05, d: .3, v: .06 }); } },
      sfx_016_burst: { rv: .35, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1600], [.3, 250]], d: .3, v: .8 }); for (let i = 0; i < 4; i++) A.crinkle(t + i * .04, .08, .3, 1800, 2); A.tone(t, { fc: [[0, 110], [.2, 60]], d: .2, v: .3 }); } },
      sfx_016_thorn: { gap: .1, rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 3000], [.08, 1500]], d: .08, v: .3 }); A.crinkle(t, .1, .2, 2400, 2); } },
    },
  },

  // ---- Phoenix Blood: a red-gold feather over her burns away to embers and forms again; embers stream into her chest while a
  //      phoenix spread wide on the ground folds its wings in round her; then a warm pulse each second while she heals
  skill_017: {
    run(c) {
      const p = c.p, g = c.g, H = g.hero, hl = c.e.heal, AT = .12;
      for (const o of c.core.live(c.id)) if (o !== c) o.cancel('refresh'); // (the heal over time never stacks: a recast restarts it)
      play('sfx_017_burn', .9);
      const fe = voxel(PFEATHER, PFEATHER_PAL, { px: .075, depth: 1, outline: '#3a0a06' });
      c.kit.add(fe, .75, (en, k, dt, cam) => {
        const t = en.t, P = at(p, p.facing, 0, 2.5 + (p.lift || 0)); fe.position.set(P.x, P.y, P.z); if (cam) fe.quaternion.copy(cam.quaternion);
        const s = t < .28 ? 1 - t / .28 * .9 : Math.min(1.1, .1 + (t - .28) / .2); fe.scale.set(s, t < .28 ? s : s, 1); setOpacity(fe, t > .6 ? (.75 - t) / .15 : 1);
        if (t < .28 && Math.random() < .7) g.fx?.spawn?.(V3(P.x + (Math.random() - .5) * .4, P.y + (Math.random() - .5) * .6, P.z), 2, { colors: ['#ffd060', '#ff6a1a', '#c8301a'], speed: 1.4, gravity: -3, life: .4, size: .09 });
      });
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, r = 1.8 + Math.random() * .6, y0 = .3 + Math.random() * 1.6, m = SK.box(i % 2 ? '#ffd060' : '#ff6a1a', .09, null, null, true), d0 = .05 + i * .02;
        c.kit.add(m, .5 + d0, (en) => { const q = Math.max(0, Math.min(1, (en.t - d0) / .45)), qq = q * q; m.visible = en.t >= d0; m.position.set(p.pos.x + Math.sin(a + q) * r * (1 - qq), p.pos.y + y0 + (1.25 - y0) * qq, p.pos.z + Math.cos(a + q) * r * (1 - qq)); m.material.opacity = 1 - qq * .5; }); }
      SK.decal(c, PHOENIX(), p.pos, { r: 2.8, rot: SK.rotFor(p.facing), life: .9, fin: .1, fade: .4, opacity: .95, order: 6, upd: (en, k, m) => { const q = Math.min(1, en.t / .65), w = 1 - .62 * q * q; m.scale.set(5.6 * w, 5.6 * (1 - .15 * q), 1); m.position.set(p.pos.x, gnd(c, p.pos.x, p.pos.z, p.pos.y) + .06, p.pos.z); } });
      c.at(AT, 'launch', () => { const got = SK.heal(g, H.maxHp * (hl.now || 0)); c.core.emit('heal', { cast: c, amount: got, kind: 'now' }); c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#ffd060', r: 1.6, life: .2 }); play('sfx_017_heal'); });
      for (let k = 1; k <= (hl.n || 0); k++) c.at(AT + k * (hl.every || 1), 'tick', () => {
        if (p.dead) return; const got = SK.heal(g, H.maxHp * hl.per); c.core.emit('heal', { cast: c, amount: got, kind: 'tick' });
        SK.ringMove(c, p.pos, { color: '#ff9a3a', r0: .3, r1: 1.2, life: .35, add: true });
        for (let j = 0; j < 6; j++) { const a = j / 6 * PI * 2; g.fx?.spawn?.(V3(p.pos.x + Math.sin(a) * .5, p.pos.y + .3, p.pos.z + Math.cos(a) * .5), 1, { colors: ['#ffd060', '#ff6a1a'], speed: .4, gravity: -4, life: .5, size: .09 }); }
        play('sfx_017_tick', .6);
      });
      const HOT = AT + (hl.n || 0) * (hl.every || 1) + .2;
      // while the heal runs on, a faint ember ring breathes round her feet and sparks drift up off her
      SK.decal(c, SK.ringTex('#ff9a3a', .2, 'hot'), p.pos, { r: .95, life: HOT, fin: .3, fade: .4, opacity: .55, add: true, order: 5, upd: (en, k, m) => {
        m.position.set(p.pos.x, gnd(c, p.pos.x, p.pos.z, p.pos.y) + .07, p.pos.z); const b = 1 + Math.sin(en.t * 6) * .06; m.scale.set(1.9 * b, 1.9 * b, 1);
        if (Math.random() < .25) { const a = Math.random() * PI * 2; g.fx?.spawn?.(V3(p.pos.x + Math.sin(a) * .7, p.pos.y + .2 + Math.random() * .8, p.pos.z + Math.cos(a) * .7), 1, { colors: ['#ffd060', '#ff6a1a'], speed: .3, gravity: -2.5, life: .5, size: .07 }); }
      } });
      runStd(c, { buffAt: AT, tail: HOT });
    },
    icon(d) {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) d.line(12, 12, 12 + s * (9 - i), 5 + i * 2.5, i % 2 ? '#ff8a3a' : '#ffd060', 2);
      d.poly([[10, 12], [14, 12], [13, 21], [12, 23], [11, 21]], '#c8301a'); d.line(12, 12, 12, 22, '#fff2b0'); d.disk(12, 9, 2.2, '#ffd060'); d.p(12, 6, '#ffffff');
      d.rect(18, 17, 4, 1, '#5af07a'); d.rect(19.5, 15.5, 1, 4, '#5af07a');
    },
    sfx: {
      sfx_017_burn: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 1500], [.3, 3500]], a: .02, d: .3, v: .35 }); A.crk(t, .3, [60, 20], .2, 3000); } },
      sfx_017_heal: { rv: .7, f(A, t) { A.choir(t, [64, 68, 71, 76], .05, .15, .5, .09); A.pl(t, 76, .25); A.pl(t + .1, 80, .2); A.pl(t + .2, 83, .18); } },
      sfx_017_tick: { gap: .3, rv: .5, f(A, t) { A.pl(t, 76 + Math.floor(Math.random() * 3) * 2, .14); A.nz(t, { type: 'highpass', f: 4000, d: .1, v: .05 }); } },
    },
  },

  // ---- Aether Orbs: three violet-gold orbs, each in its own little rune ring, circle her once, then peel away on different
  //      arcs and seek their foes (slowly enough to see coming); one that loses sight of its foe behind a wall flies on
  //      straight and fades; each lands with a starburst and a ring of runes
  skill_018: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, h = e.hits[0], N = h.n, T0 = h.at, SP = e.speed, RANGE = e.range, TURN = 3.4;
      c.hooks = { impact: () => {} };
      play('sfx_018_orbit', .9);
      const orbs = [];
      for (let i = 0; i < N; i++) {
        const core = c.kit.core(p.pos, { color: '#c8a0ff', r: .17, life: T0 + i * h.every + .02 }), ring = SK.decal(c, RUNERING(), p.pos, { r: .52, life: T0 + i * h.every + .02, add: true, order: 7, fade: .05, spin: 5 });
        orbs.push({ core, ring });
        c.kit.add(null, T0 + i * h.every, (en) => {
          const t = en.t, a = i / N * PI * 2 + (t / T0) * PI * 2 + p.facing, P = { x: p.pos.x + Math.sin(a) * .95, y: p.pos.y + 1.3 + Math.sin(t * 6 + i) * .1, z: p.pos.z + Math.cos(a) * .95 };
          core.obj.position.set(P.x, P.y, P.z); ring.mesh.position.set(P.x, P.y - .02, P.z); if (Math.random() < .2) g.fx?.spawn?.(V3(P.x, P.y, P.z), 1, { colors: ['#d8b8ff', '#ffcf5a'], speed: .2, gravity: 0, life: .25, size: .05 });
        });
      }
      let last = 0;
      for (let i = 0; i < N; i++) {
        const tl = T0 + i * h.every; last = tl + RANGE / SP + .3;
        c.at(tl, 'launch', () => launchOrb(c, h, i, i === N - 1, orbs[i], { SP, RANGE, TURN, N }));
      }
      c.finish(Math.max(e.dur, last + .3));
    },
    icon(d) {
      d.ring(12, 13, 8, '#6a4aa8'); for (const [x, y, k] of [[12, 4, '#c8a0ff'], [5, 17, '#ffcf5a'], [19, 17, '#c8a0ff']]) { d.disk(x, y, 3, k); d.disk(x, y, 1.4, '#ffffff'); d.ring(x, y, 4, '#fff2c0'); }
      d.line(14, 6, 21, 2, '#d8b8ff'); d.line(3, 13, 1, 6, '#ffcf5a');
    },
    sfx: {
      sfx_018_orbit: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 660], [.5, 990]], a: .05, h: .3, d: .2, v: .06, vib: [9, 25] }); A.metal(t, 2637, [1, 1.5], [.2, .1], [.4, .3], .04); } },
      sfx_018_peel: { gap: .06, rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 1200], [.2, 600]], a: .01, d: .2, v: .07 }); } },
      sfx_018_hit: { gap: .05, rv: .5, f(A, t) { A.metal(t, 1975.5, [1, 2.01, 3.03], [.4, .25, .15], [.35, .25, .2], .1); A.nz(t, { type: 'bandpass', q: 2, f: 2500, d: .1, v: .25 }); } },
    },
  },

  // ---- Tempest Echo (side): she dashes, striking on her way, leaving a cyan afterimage on a wind anchor where she started;
  //      0.45 s later the afterimage retraces a shorter dash along the same line, striking again, unless a wall is in its way
  skill_075: {
    run(c) {
      const p = c.p, g = c.g, e0 = c.e, echo = e0.hits.find((h) => h.phase === 'echo'), f = p.facing, dir = fwd(f, 1);
      c.e = { ...e0, hits: e0.hits.filter((h) => h !== echo) }; // (this cast's own view: the runner does the dash, the echo is played here)
      const S0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, ELEN = (e0.move || 6) * .6, T1 = echo.at, T0 = T1 - .15;
      let ghost = null;
      SK.decal(c, ANCHOR(), S0, { r: 1, life: T1 + .3, grow: .1, s0: .3, fade: .3, add: true, order: 5, spin: -3 });
      runStd(c, {
        dashStart(c) {
          play('sfx_075_dash');
          ghost = c.kit.afterimage(p.rig, { color: '#7ad8f0', op: .8, life: T1 + .25 });
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }), { color: '#7ad8f0', size: .14, life: .35, dur: .35, every: .015, jitter: .3 });
          SK.decal(c, STREAK(), { x: S0.x + dir.x * (e0.move / 2), y: S0.y, z: S0.z + dir.z * (e0.move / 2) }, { w: e0.width, h: e0.move, rot: SK.rotFor(f), life: .5, fin: .08, fade: .6, add: true, order: 5, opacity: .9 });
        },
        impact(c, h, ctr, foes) { for (const fo of foes) { c.kit.flash({ x: fo.pos.x, y: fo.pos.y + 1, z: fo.pos.z }, { color: '#d8f4ff', r: 1.1, life: .14 }); } if (foes.length) play('sfx_075_cut', .8); },
        tail: T1 - .1,
      });
      // the echo: the afterimage waits on its anchor, then retraces a shorter dash; a wall on the line stops it there
      const set = c.set('echo'); let went = 0, stopped = false, mats = null, last = { x: S0.x, z: S0.z };
      c.at(T0, null, () => {
        if (!ghost || ghost.dead) return; play('sfx_075_echo', .9);
        mats = []; ghost.obj.traverse((o) => { if (o.isMesh && o.material && !mats.includes(o.material)) mats.push(o.material); });
        // the echo's own lane lights on the ground as it goes (shorter and paler than hers)
        SK.decal(c, STREAK(), { x: S0.x + dir.x * (ELEN / 2), y: S0.y, z: S0.z + dir.z * (ELEN / 2) }, { w: e0.width * .75, h: ELEN, rot: SK.rotFor(f), life: .5, fin: .1, fade: .6, add: true, order: 5, opacity: .75 });
        c.kit.flash({ x: S0.x, y: S0.y + 1, z: S0.z }, { color: '#d8f4ff', r: 1.2, life: .14 });
        c.kit.trail(() => (ghost.dead || stopped ? null : { x: ghost.obj.position.x, y: S0.y + .9, z: ghost.obj.position.z }), { color: '#d8f4ff', size: .1, life: .3, dur: .25, every: .015 });
        c.kit.add(null, .2, (en, k, dt) => {
          if (stopped || ghost.dead) return false;
          const step = Math.min(ELEN - went, ELEN / .15 * dt), nx = S0.x + dir.x * (went + step), nz = S0.z + dir.z * (went + step);
          if (blockedAt(g, nx, nz)) { stopped = true; c.kit.flash({ x: nx - dir.x * .3, y: S0.y + 1, z: nz - dir.z * .3 }, { color: '#7ad8f0', r: 1, life: .14 }); return false; }
          went += step; ghost.obj.position.x = nx; ghost.obj.position.z = nz;
          let fs = c.core.targets({ kind: 'line', x: last.x, z: last.z, f, len: Math.hypot(nx - last.x, nz - last.z) + .3, w: e0.width, cap: e0.cap ?? 6, los: false }).filter((x) => !set.has(x));
          last = { x: nx, z: nz };
          if (e0.first) fs = set.size ? [] : firstAlong(fs, S0.x, S0.z, dir); // (the echo too strikes only the first foe, once)
          if (fs.length) { resolveHit(c, echo, 0, set, false, fs); for (const fo of fs) c.kit.flash({ x: fo.pos.x, y: fo.pos.y + 1, z: fo.pos.z }, { color: '#7ad8f0', r: .9, life: .12 }); play('sfx_075_cut', .6); }
          if (went >= ELEN) { stopped = true; SK.ringMove(c, { x: nx, y: S0.y, z: nz }, { color: '#d8f4ff', r0: .3, r1: 1.3, life: .25 }); return false; }
        });
      });
      c.kit.add(null, T1 + .3, () => { if (mats && ghost && !ghost.dead) for (const m of mats) m.opacity = stopped ? Math.max(0, m.opacity - .08) : .8; });
    },
    icon(d) {
      for (const y of [8, 12, 16]) { d.line(2, y, 8, y, '#7ad8f0'); d.line(13, y, 20, y, '#d8f4ff'); }
      d.poly([[5, 6], [10, 12], [5, 18], [7, 12]], '#3a7a9a'); d.poly([[16, 6], [22, 12], [16, 18], [18, 12]], '#d8f4ff'); d.ring(5, 12, 4, '#7ad8f0', PI * .6, PI * 1.4);
    },
    sfx: {
      sfx_075_dash: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 700], [.2, 3600]], a: .01, d: .2, v: .55 }); } },
      sfx_075_echo: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3600], [.2, 900]], a: .02, d: .2, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, 880], [.2, 1320]], a: .02, d: .2, v: .05 }); } },
      sfx_075_cut: { gap: .05, rv: .25, f(A, t) { A.nz(t, { type: 'highpass', f: 3500, d: .06, v: .4 }); A.metal(t, 1174.7, [1, 2.2], [.3, .15], [.12, .08], .07); } },
    },
  },

  // ---- LEVIATHAN'S CROWNFALL (ultimate II): a crown of ocean glyphs turns over her and a trident sigil wakes at her feet
  //      inside the warning ring; three spectral sea-serpents spiral round the arena as a tidal ring rises and breaks as a
  //      wall of water at the edge; water shards hang above the wall for a heartbeat; then all of it crashes inward, a
  //      foaming wave closing on her, the shards and serpents with it; the undertow wheels as a whirlpool under three
  //      circling tridents, pulling three times; foam stays behind
  skill_087: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.radius, WALL = e.hits[0].at, WAVE = e.hits[1].at, C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, f0 = p.facing;
      p.inv = Math.max(p.inv || 0, WAVE + .1);
      play('sfx_087_call', 1.1);
      c.kit.telegraph(C0, { r: R, life: WALL, color: '#5ad8e0' });
      SK.decal(c, TRIDENT(), C0, { r: 2.3, rot: SK.rotFor(f0), life: WAVE + .2, fin: .3, fade: .15, add: true, order: 6, spin: .5 });
      // the crown of glyphs over her head (runes in a turning ring, a band of light under them)
      c.kit.runes(C0, { n: 10, r: 1.5, y: 3.1, rise: .25, color: '#bff8ff', life: WAVE, spin: 2.2, size: .5, delay: .03 });
      SK.decal(c, SK.ringTex('#5ad8e0', .18, 'crown'), C0, { r: 1.65, y: C0.y + 3.05, lift: 0, life: WAVE, fin: .3, fade: .15, add: true, order: 7, spin: 1.5 });
      // the tidal ring: rising toward the wall
      SK.decal(c, TIDE(), C0, { r: R, life: WAVE + .05, fin: .5, fade: .05, order: 5, spin: -.9, upd: (en, k, m) => { const s = R * 2 * (1 - Math.max(0, en.t - (WAVE - .25)) / .25 * .9); m.scale.set(s, s, 1); } });
      // three sea-serpents spiralling round the arena, rising; they dive inward with the wave
      const SEG = 11, GAP = .032, path = (j, t) => {
        const th = j / 3 * PI * 2 + t * 3.1 + f0, inward = t > WAVE - .22 ? Math.min(1, (t - (WAVE - .22)) / .22) : 0;
        const rr = (7.2 + Math.min(1, t / WALL) * 1.2) * (1 - inward * .95), y = .3 + Math.min(1, t / WALL) * 1.4 + Math.sin(t * 7 + j * 2) * .35 - inward * 1.6;
        return { x: C0.x + Math.sin(th) * rr, y: C0.y + y, z: C0.z + Math.cos(th) * rr };
      };
      for (let j = 0; j < 3; j++) {
        const grp = new THREE.Group(), segs = [];
        // (each segment is a group holding its scaled boxes, so the grow-in scale never flattens their proportions)
        for (let k = 0; k < SEG; k++) {
          const s = (k === 0 ? .62 : .5) * (1 - k / SEG * .6), m = new THREE.Group(), body = SK.box(k === 0 ? '#2a9ab8' : k % 2 ? '#3ab0d0' : '#1a7aa0', s, s * .8, s * 1.4), belly = SK.box('#bff8ff', s * .6, s * .2, s * 1.3);
          body.material.opacity = .9; belly.position.y = -s * .35; m.add(body, belly);
          if (k === 0) { for (const sx of [-1, 1]) { const eye = SK.box('#fff2b0', .1); eye.position.set(sx * s * .32, s * .4, s * .45); m.add(eye); } const jaw = SK.box('#1a7aa0', s * .7, s * .25, s * .6); jaw.position.set(0, -s * .3, s * .75); m.add(jaw); }
          else if (k % 2 === 1) { const fin = SK.box('#e8fbff', s * .16, s * .75, s * .7); fin.position.y = s * .6; m.add(fin); }
          grp.add(m); segs.push(m);
        }
        c.kit.add(grp, WAVE + .05, (en) => {
          const t = en.t, born = .15 + j * .1; grp.visible = t > born;
          for (let k = 0; k < SEG; k++) { const P = path(j, Math.max(0, t - k * GAP)), Q = path(j, Math.max(0, t - k * GAP + .02)); segs[k].position.set(P.x, P.y, P.z); segs[k].lookAt(Q.x, Q.y, Q.z); const sc = Math.min(1, Math.max(.01, (t - born - k * .02) / .15)); segs[k].scale.setScalar(sc); }
          if (Math.random() < .5) { const P = path(j, t); g.fx?.spawn?.(V3(P.x, P.y, P.z), 1, { colors: ['#ffffff', '#bff8ff'], speed: 1.5, gravity: 6, life: .4, size: .1 }); }
        });
      }
      // the water shards hung above the wall, pointing in, until the wave
      const shards = [];
      c.at(WALL + .05, null, () => {
        for (let i = 0; i < 14; i++) {
          const a = i / 14 * PI * 2 + .2, r0 = R - .7, y0 = 1.4 + (i % 3) * .5, sh = voxel(DROP, DROP_PAL, { px: .14, depth: 2, outline: '#0a3a5a' }), grp = new THREE.Group(); sh.rotation.x = -PI / 2; grp.add(sh);
          shards.push(c.kit.add(grp, WAVE - WALL + .1, (en) => {
            const t = c.t, fall = t > WAVE - .18 ? Math.min(1, (t - (WAVE - .18)) / .18) : 0, rise = Math.min(1, en.t / .25), r = r0 * (1 - fall), y = (y0 * rise + Math.sin(t * 5 + i) * .08) * (1 - fall) + .3 * fall;
            grp.position.set(C0.x + Math.sin(a) * r, C0.y + y, C0.z + Math.cos(a) * r); grp.rotation.y = a + PI; grp.scale.setScalar(Math.max(.01, rise));
          }));
        }
      });
      c.at(WAVE - .22, null, () => play('sfx_087_rush', 1.1));
      let foam = null;
      runStd(c, {
        tail: .5,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'wall') {
            play('sfx_087_wall', 1.1); g.shake?.(.35);
            c.kit.wall(C0, { color: '#5ad8e0', r0: R - .9, r1: R + .3, h: 2.6, layers: 6, life: .8 });
            c.kit.debris(C0, { n: 16, r0: R - .4, colors: ['#ffffff', '#bff8ff', '#5ad8e0'], size: .16, speed: 1.4, up: 7, life: 1 });
            SK.ringMove(c, C0, { color: '#bff8ff', r0: R - 1.2, r1: R + .3, life: .4 });
          } else if (h.phase === 'wave') {
            play('sfx_087_crash', 1.3); c.at(c.t + .45, null, () => play('sfx_087_tail', 1));
            g.shake?.(.8); g.hitstop?.(.12); g.flash?.(.1, '#d8fbff');
            c.kit.flash({ x: C0.x, y: C0.y + 1.5, z: C0.z }, { color: '#bff8ff', r: 5, life: .3 });
            c.kit.wall(C0, { color: '#ffffff', r0: .5, r1: 4.5, h: 2, layers: 5, life: .55 });
            c.kit.debris(C0, { n: 18, colors: ['#ffffff', '#bff8ff', '#5ad8e0', '#1a7aa0'], size: .22, speed: 6, up: 9, life: 1.3, r0: .5 });
            SK.decal(c, WHIRL(), C0, { r: 5.6, life: e.dur + 1.2 - WAVE, grow: .3, s0: .2, fade: .3, order: 5, opacity: .85, spin: -4.5 });
            foam = SK.decal(c, FOAM(), C0, { r: R, life: 2.6, fin: .2, fade: .5, order: 4, spin: -.4 });
            for (let k = 0; k < 3; k++) SK.decal(c, TRIDENT(), C0, { r: 1, life: e.dur + 1 - WAVE, fin: .3, fade: .25, add: true, order: 6, upd: (en, q, m) => { const a = k / 3 * PI * 2 + en.t * 2.2, r = 4.2; m.position.x = C0.x + Math.sin(a) * r; m.position.z = C0.z + Math.cos(a) * r; m.rotation.z = SK.rotFor(a + PI); } });
          } else {
            play('sfx_087_pull', .9);
            SK.ringMove(c, C0, { color: '#bff8ff', r0: R, r1: 1.5, life: .4, ease: 'in', opacity: .9 });
            for (let j = 0; j < 8; j++) { const a = j / 8 * PI * 2 + i, r = 2 + Math.random() * 5; g.fx?.spawn?.(V3(C0.x + Math.sin(a) * r, C0.y + .2, C0.z + Math.cos(a) * r), 2, { colors: ['#ffffff', '#bff8ff'], speed: .8, gravity: 3, life: .4, size: .1 }); }
            g.shake?.(.12);
          }
          void foam;
        },
      });
    },
    icon(d) {
      d.ring(12, 15, 9, '#1a7aa0', 0, PI * 2, 2); d.ring(12, 15, 9, '#5ad8e0');
      for (const x of [6, 12, 18]) d.poly([[x - 2, 6], [x, 1], [x + 2, 6]], '#fff2b0'); d.rect(5, 6, 15, 2, '#ffcf5a');
      d.line(12, 9, 12, 21, '#e8fbff', 2); d.line(8, 11, 8, 15, '#e8fbff'); d.line(16, 11, 16, 15, '#e8fbff'); d.line(8, 15, 16, 15, '#e8fbff');
      d.ring(12, 15, 5, '#bff8ff', PI * .1, PI * .9);
    },
    sfx: {
      sfx_087_call: { rv: .8, duck: [.3, 1.6], f(A, t) { A.choir(t, [38, 45, 50, 57], .5, .7, .5, .14); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [1.2, 900]], a: .6, h: .3, d: .3, v: .5 }); A.tone(t, { w: 'sine', fc: [[0, 55], [1.2, 70]], a: .4, h: .5, d: .4, v: .25 }); } },
      sfx_087_wall: { rv: .6, f(A, t) { const r = A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 600], [.3, 2600], [.8, 500]], a: .05, d: .7, v: .9 }); A.wobble(r.g2, t, .7, .05, .06); A.tone(t, { fc: [[0, 70], [.5, 40]], d: .5, v: .5 }); } },
      sfx_087_rush: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 500], [.22, 2800]], a: .1, d: .1, v: .8 }); } },
      sfx_087_crash: { rv: .7, duck: [.45, 2.2], f(A, t) { A.tone(t, { fc: [[0, 65], [1.2, 24]], a: .002, d: 1.3, v: 1 }); const r = A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 6000], [1.2, 300]], a: .004, d: 1.3, v: 1.3 }); A.wobble(r.g2, t, 1.2, .05, .08); A.nz(t, { type: 'highpass', f: 3000, d: .5, v: .4 }); A.metal(t + .03, 146.8, [1, 2.4, 3.6], [.4, .25, .15], [1.8, 1.2, .8], .1); } },
      sfx_087_pull: { rv: .5, gap: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'bandpass', q: 1.5, fc: [[0, 900], [.4, 250]], a: .05, d: .4, v: .7, am: [10, .5] }); A.tone(t, { w: 'sine', fc: [[0, 180], [.4, 90]], d: .4, v: .15 }); } },
      sfx_087_tail: { rv: .9, f(A, t) { A.choir(t, [38, 45, 50, 57, 62], .1, .5, 1.8, .1); A.metal(t, 98, [1, 2, 3.01], [.4, .3, .2], [3, 2.2, 1.6], .07); } },
    },
  },
};

// Aether Orbs: one orb leaves its orbit on an arc (i: left, middle, right) and seeks a foe ahead; it turns at most TURN rad/s,
// loses its lock (flies straight) when a wall hides its foe, stops at a wall or after RANGE metres, and strikes the first
// foe it touches (that blow: resolveHit, the data's hit spec). Its pieces are flagged `launched` like the runner's projectiles
// (a skill cutting into this one leaves them flying).
function launchOrb(c, h, i, lastOne, held, o) {
  const p = c.p, g = c.g, n0 = c.owned.length;
  const P = held?.core && !held.core.dead ? held.core.obj.position.clone() : V3(p.pos.x, p.pos.y + 1.3, p.pos.z);
  held?.core?.kill(); held?.ring?.kill();
  const ahead = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: o.RANGE, arc: 1.8, cap: o.N });
  let tgt = ahead.length ? ahead[i % ahead.length] : null; if (alive(c.tgt) && !ahead.length) tgt = c.tgt;
  let head = p.facing + (i - (o.N - 1) / 2) * 1.1 * (o.N > 1 ? 1 : 0) + (o.N % 2 && i === (o.N - 1) / 2 ? .5 : 0), went = 0, done = false, lock = !!tgt;
  play('sfx_018_peel', .7);
  const core = c.kit.core(P, { color: '#c8a0ff', r: .19, life: o.RANGE / o.SP + .4 }), ring = SK.decal(c, RUNERING(), P, { r: .56, life: o.RANGE / o.SP + .4, add: true, order: 7, fade: .05, spin: 7 });
  c.kit.trail(() => (done ? null : core.obj.position), { color: '#d8b8ff', size: .13, life: .35, dur: o.RANGE / o.SP + .4, every: .02 });
  c.kit.trail(() => (done ? null : core.obj.position), { color: '#ffcf5a', size: .05, life: .22, dur: o.RANGE / o.SP + .4, every: .03, jitter: .12 });
  c.kit.add(null, o.RANGE / o.SP + .35, (en, k, dt) => {
    if (done) return false;
    if (lock && tgt && (!alive(tgt) || !losClear(g, P, tgt.pos))) lock = false; // (out of sight behind a wall: the lock is lost)
    if (lock && tgt) { const want = Math.atan2(tgt.pos.x - P.x, tgt.pos.z - P.z); let d = want - head; d = Math.atan2(Math.sin(d), Math.cos(d)); head += Math.max(-o.TURN * dt, Math.min(o.TURN * dt, d)); }
    const step = o.SP * dt; P.x += Math.sin(head) * step; P.z += Math.cos(head) * step; went += step;
    const gy = gnd(c, P.x, P.z, p.pos.y); P.y += (gy + 1.1 - P.y) * Math.min(1, dt * 3);
    core.obj.position.copy(P); ring.mesh.position.set(P.x, P.y - .02, P.z);
    const wall = went > .6 && blockedAt(g, P.x, P.z), hitF = wall ? null : c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: .45, cap: 1, los: false })[0];
    if (wall || hitF || went >= o.RANGE) {
      done = true; core.kill(); ring.kill();
      if (hitF) {
        resolveHit(c, h, i, null, lastOne, [hitF]);
        c.kit.flash({ x: P.x, y: hitF.pos.y + 1.1, z: P.z }, { color: '#d8b8ff', r: 1.4, life: .18 });
        SK.ringMove(c, { x: P.x, y: P.y, z: P.z }, { color: '#ffcf5a', r0: .3, r1: 1.3, life: .3, add: true });
        c.kit.runes({ x: P.x, y: hitF.pos.y, z: P.z }, { n: 4, r: .6, color: '#fff2c0', life: .45, rise: .6, size: .35, y: .8, seed: i });
        play('sfx_018_hit', .8);
      } else { c.kit.flash({ x: P.x, y: P.y, z: P.z }, { color: '#8a6ad8', r: .7, life: .14 }); g.fx?.spawn?.(V3(P.x, P.y, P.z), 5, { colors: ['#d8b8ff', '#6a4aa8'], speed: 1.2, gravity: 0, life: .3, size: .06 }); }
      return false;
    }
  });
  for (let k = n0; k < c.owned.length; k++) c.owned[k].launched = true;
}
export { shadeHex };
