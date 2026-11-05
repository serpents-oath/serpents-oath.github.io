// Skill rework (v31), segment 1 pack: the authored look, sound and icon of the reference slice (skill_001-006 and the first
// ultimate, skill_085). Mechanics come from the data (js/skilldata/seg01.js) through runStd (skillstd.js); every visual here
// is a kit piece owned by the cast (skillkit.js), so a cancelled cast leaves nothing behind.
//
// A pack entry: { run(c) (fills the cast's timeline; usually runStd(c, hooks)), icon(d, colour) (the 24 px figure on a Px),
//   sfx: { name: audio.js def } (registered with addSfx at load) }. An id with no entry here plays the PLACEHOLDER look.
import * as THREE from '../three.module.min.js';
import { softDot } from '../softfx.js';
import { runStd, resolveHit } from '../skillstd.js';
import { blockedAt } from '../skillcore.js';
import { voxel, setOpacity, runeSprite, shadeHex, pixTex } from '../skillkit.js';
import { PX_TXT } from '../skillui.js';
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

// ------------------------------------------------------------------------------------------------ SK1 helpers
// (stage B, agent SK1: shared by the seg01-03 packs, which import them from here. Local stand-ins for primitives the kit does
// not have yet; listed "for the merge" in the SK1 report: custom ground decals, flat voxel silhouettes, a guard on her damage,
// the armour-break debuff, tooltip labels for new phases.)
export const SK = {};
const PLANE = new THREE.PlaneGeometry(1, 1); PLANE.userData.cached = true;
const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.userData.cached = true;
SK.PLANE = PLANE; SK.BOX = BOX; SK.play = play; SK.at = at; SK.fwd = fwd; SK.billboard = (...a) => billboard(...a);
// a seeded random
SK.rng = (seed) => { let s = (seed * 9301 + 49297) % 233280 || 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
// a pixel painter on a canvas context (texture builders)
SK.painter = (x) => {
  const p = (X, Y, c) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), 1, 1); };
  const d = {
    x, p,
    rect: (X, Y, w, h, c) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), w, h); },
    disk(cx, cy, r, c) { for (let Y = Math.floor(cy - r); Y <= Math.ceil(cy + r); Y++) for (let X = Math.floor(cx - r); X <= Math.ceil(cx + r); X++) if ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r) p(X, Y, c); },
    ell(cx, cy, rx, ry, c, rot = 0) { const R = Math.max(rx, ry), co = Math.cos(rot), si = Math.sin(rot); for (let Y = Math.floor(cy - R); Y <= Math.ceil(cy + R); Y++) for (let X = Math.floor(cx - R); X <= Math.ceil(cx + R); X++) { const u = (X - cx) * co + (Y - cy) * si, v = -(X - cx) * si + (Y - cy) * co; if ((u / rx) ** 2 + (v / ry) ** 2 <= 1) p(X, Y, c); } },
    line(x0, y0, x1, y1, c, w = 1) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1; for (let i = 0; i <= n; i++) { const X = x0 + (x1 - x0) * i / n, Y = y0 + (y1 - y0) * i / n; if (w > 1) d.disk(X, Y, w / 2, c); else p(X, Y, c); } },
    ring(cx, cy, r, c, w = 1, a0 = 0, a1 = PI * 2) { const n = Math.ceil(r * 7 * Math.abs(a1 - a0)) + 4; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (let k = 0; k < w; k++) p(cx + Math.cos(a) * (r - k), cy + Math.sin(a) * (r - k), c); } },
    poly(pts, c) { x.fillStyle = c; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) x.lineTo(q[0], q[1]); x.closePath(); x.fill(); },
    // a wandering crack from (X, Y) at angle a for len px; ink dk, core hi for the first share `hot`; returns its points
    crack(X, Y, a, len, dk, hi, rnd, hot = .6, wob = .45) { const pts = []; for (let k = 0; k < len; k++) { a += (rnd() - .5) * wob; X += Math.cos(a); Y += Math.sin(a); p(X, Y, dk); p(X + 1, Y, dk); if (hi && k < len * hot) p(X, Y, hi); pts.push([X, Y, a]); } return pts; },
  };
  return d;
};
// a cached NearestFilter pixel texture drawn with the painter (key: unique per look)
SK.tex = (key, w, draw, h = w) => pixTex('sk1:' + key, w, h, (x) => draw(SK.painter(x), w, h));
// Greek letters on a 5x5 grid, for runes painted into textures
SK.GLYPH = {
  PS: ['#.#.#', '#.#.#', '.###.', '..#..', '..#..'], OM: ['.###.', '#...#', '#...#', '.#.#.', '##.##'], DE: ['..#..', '.#.#.', '.#.#.', '#...#', '#####'],
  SI: ['#####', '.#...', '..#..', '.#...', '#####'], PH: ['..#..', '.###.', '#.#.#', '.###.', '..#..'], XI: ['#####', '.....', '.###.', '.....', '#####'],
  LA: ['..#..', '.#.#.', '.#.#.', '#...#', '#...#'], TH: ['.###.', '#...#', '#####', '#...#', '.###.'],
};
SK.GKEYS = Object.keys(SK.GLYPH);
SK.glyph = (d, k, X, Y, c, ink) => { const G = SK.GLYPH[k] || SK.GLYPH.OM; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (G[y][x] === '#') { if (ink) { d.p(X + x + 1, Y + y + 1, ink); } } for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (G[y][x] === '#') d.p(X + x, Y + y, c); };
// the texture's "up" points along facing f when laid with this rotation (decal / flat voxel convention)
SK.rotFor = (f) => f + PI;
// a decal laid flat on the ground: o { r (half size, m) | w, h; rot; life; lift; opacity; add (additive); order; grow (s, from s0);
//   fin (fade-in s); fade (share of life at the end); spin (rad/s); upd(e, k, mesh, dt) }
SK.decal = (c, t, pos, o = {}) => {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, opacity: 0, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2 - (o.po || 0), side: THREE.DoubleSide }));
  m.material.userData.own = true; m.rotation.x = -PI / 2; m.rotation.z = o.rot ?? 0; m.renderOrder = o.order ?? 4;
  const W = o.w ?? (o.r ?? 1) * 2, H = o.h ?? W, op = o.opacity ?? 1, grow = o.grow ?? 0, s0 = o.s0 ?? .35, fin = o.fin ?? 0, fade = o.fade ?? .3;
  const gy = o.y ?? c.kit.raw.ground(pos.x, pos.z, pos.y); m.position.set(pos.x, gy + (o.lift ?? .05), pos.z); m.scale.set(W * (grow ? s0 : 1), H * (grow ? s0 : 1), 1);
  const e = c.kit.add(m, o.life ?? 1, (e, k, dt) => {
    const q = grow ? 1 - (1 - Math.min(1, e.t / grow)) ** 3 : 1, s = s0 + (1 - s0) * q;
    if (grow) m.scale.set(W * s, H * s, 1);
    if (o.spin) m.rotation.z += o.spin * dt;
    m.material.opacity = op * (fin ? Math.min(1, e.t / fin) : 1) * (k > 1 - fade ? (1 - k) / fade : 1);
    return o.upd?.(e, k, m, dt);
  });
  e.mesh = m; return e;
};
// a ring texture that can shrink (a wave closing in) or grow: o { r0, r1, life, color, w (band share), ease }
SK.ringTex = (color, band = .12, key = '') => SK.tex('ring' + color + band + key, 96, (d) => {
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const r = Math.hypot(x - 47.5, y - 47.5) / 48; if (r > .99 || r < 1 - band) continue; const q = (r - (1 - band)) / band; d.p(x, y, q > .8 ? shadeHex(color, .55) : q > .55 ? '#ffffff' : q > .3 ? shadeHex(color, 1.2) : shadeHex(color, .85)); }
});
SK.ringMove = (c, pos, o = {}) => SK.decal(c, SK.ringTex(o.color || '#ffffff', o.band ?? .12), pos, { r: o.r0 ?? 1, life: o.life ?? .5, opacity: o.opacity ?? 1, add: o.add, order: 6, fade: o.fade ?? .3, lift: .08,
  upd: (e, k, m) => { const q = o.ease === 'in' ? k * k : 1 - (1 - k) ** 2, r = (o.r0 ?? 1) + ((o.r1 ?? 3) - (o.r0 ?? 1)) * q; m.scale.set(r * 2, r * 2, 1); } });
// a voxel model laid flat on the ground (its mask read as seen from above; the mask's top row points along `f`)
SK.flat = (c, rows, pal, pos, f, o = {}, life = 1, upd) => {
  const inner = voxel(rows, pal, o), grp = new THREE.Group(); inner.rotation.x = -PI / 2; grp.add(inner); grp.rotation.y = SK.rotFor(f);
  grp.position.set(pos.x, pos.y, pos.z); grp.userData.inner = inner;
  const e = c.kit.add(grp, life, upd); e.inner = inner; return e;
};
// a box mesh of its own colour (debris-like pieces a pack moves itself)
// (Roy 05.11, "no squares": a box of one size, a mote / chip / ember the pack flies about, is a soft dot; shaped boxes stay boxes)
SK.box = (color, sx, sy, sz, glow) => { if (sy == null && sz == null) { const d = softDot(color, 1, 1.8, !!glow); d.scale.setScalar(sx); return d; } const m = new THREE.Mesh(BOX, glow ? new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }) : new THREE.MeshBasicMaterial({ color, transparent: true, fog: false })); m.material.userData.own = true; m.scale.set(sx, sy ?? sx, sz ?? sx); return m; };
// a guard on the blows that reach her: fn(amount, from, o) -> undefined (no change) | number (new amount) | 'blocked'.
// The first call wraps her Player.damage once (an own property calling the class method); a guard lives while its cast does.
SK.guard = (c, fn) => {
  const p = c.g.player; if (!p) return null;
  if (!p._skGuards) {
    const list = p._skGuards = [], orig = p.damage;
    p.damage = function (amount, from, o = {}) {
      for (const G of list.slice()) {
        if (G.cast.done || G.off) { list.splice(list.indexOf(G), 1); continue; }
        let r; try { r = G.fn(amount, from, o); } catch (err) { console.warn('skill guard', err); }
        if (r === 'blocked') return 'blocked';
        if (typeof r === 'number') amount = r;
      }
      return orig.call(this, amount, from, o);
    };
  }
  const G = { cast: c, fn }; p._skGuards.push(G); return G;
};
// armour break: the foe takes `amt` more of every blow for `dur` s (refreshes, never stacks; its own damage() wrapped once)
SK.vuln = (g, e, amt, dur) => {
  if (!e || e.dead) return;
  if (!e._skVulnWrap) { const d0 = e.damage; e._skVulnWrap = true; e.damage = function (a, from, o) { const v = this._skVuln; if (v && v.until > g.time) a *= 1 + v.amt; return d0.call(this, a, from, o); }; }
  const v = e._skVuln; e._skVuln = { amt: Math.max(amt, v && v.until > g.time ? v.amt : 0), until: g.time + dur };
};
// her heal, shown like a potion's (a green number)
SK.heal = (g, amt) => { const H = g.hero, p = g.player; if (!H || !p || p.dead || !(amt > 0)) return 0; const was = H.hp; p.hp = H.hp + amt; const got = H.hp - was; if (got >= 1) g.floatAt?.(p.pos, Math.round(got), 'heal', 2.2); return got; };
// tooltip labels for the phases and statuses these packs introduced (skillui.js PX_TXT reads them; for the merge: move them there)
try {
  const Lx = (he, en) => ({ he, en });
  Object.assign(PX_TXT.phase, Object.fromEntries(Object.entries({
    dive: Lx('צלילה', 'Dive'), burn: Lx('פעימת אש', 'Fire pulse'), wall: Lx('חומת מים', 'Water wall'), wave: Lx('הגל', 'The wave'), undertow: Lx('זרם חוזר', 'Undertow'),
    echo: Lx('ההד', 'The echo'), pulse: Lx('גל כפור', 'Frost pulse'),
  }).filter(([k]) => !PX_TXT.phase[k])));
  if (!PX_TXT.dot.thorn) PX_TXT.dot.thorn = Lx('קוצים', 'Thorns');
  if (!PX_TXT.cc.vuln) PX_TXT.cc.vuln = Lx('שבירת שריון', 'Armour break');
} catch { /* the tooltip keeps its defaults */ }

// ------------------------------------------------------------------------------------------------ seg01 ground art (SK1)
// Flare Cascade: a flame flower of five petals (stepped ramp, ink rim), and the petal-shaped scorch it leaves
const petals = (d, n, r0, r1, wMax, cols, ink) => {
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2 - PI / 2;
    for (let r = r0; r <= r1; r += .5) {
      const q = (r - r0) / (r1 - r0), w = Math.sin(PI * Math.min(1, q * 1.15)) * wMax * (1 - q * .35);
      for (let s = -w; s <= w; s += .5) {
        const X = 32 + Math.cos(a) * r - Math.sin(a) * s, Y = 32 + Math.sin(a) * r + Math.cos(a) * s, edge = Math.abs(s) > w - 1.2 || q > .93;
        d.p(X, Y, edge && ink ? ink : cols[Math.min(cols.length - 1, Math.floor(q * cols.length))]);
      }
    }
  }
};
const FLOWER = () => SK.tex('flower073', 64, (d) => { petals(d, 5, 4, 30, 8, ['#fff2b0', '#ffd060', '#ff9a3a', '#ff6a1a', '#c8301a'], '#5a1206'); d.disk(32, 32, 6, '#ffe9a0'); d.disk(32, 32, 3, '#ffffff'); });
const PETALSCORCH = () => SK.tex('scorch073', 64, (d) => {
  const rnd = SK.rng(73);
  petals(d, 5, 3, 29, 7, ['#140a06', '#1e120a', '#2a1a10', '#3a2416'], null);
  for (let i = 0; i < 26; i++) { const a = rnd() * PI * 2, r = 4 + rnd() * 22; d.p(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, rnd() < .5 ? '#ff6a1a' : '#ffb050'); }
  d.disk(32, 32, 4, '#0c0604');
});
// Titan's First Fall: the band of gold runes on the warning's rim (each letter turned to face the centre)
const RUNEBAND = () => SK.tex('runeband085', 128, (d) => {
  d.ring(63.5, 63.5, 63, '#6a4218', 2); d.ring(63.5, 63.5, 61, '#ffcf5a', 1); d.ring(63.5, 63.5, 52, '#ffcf5a', 1); d.ring(63.5, 63.5, 51, '#6a4218', 1);
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = i / N * PI * 2, G = SK.GLYPH[SK.GKEYS[i % SK.GKEYS.length]], cx = 63.5 + Math.cos(a) * 56.5, cy = 63.5 + Math.sin(a) * 56.5, ux = -Math.sin(a), uy = Math.cos(a);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (G[y][x] === '#') for (const [sx, sy] of [[0, 0], [.5, 0], [0, .5], [.5, .5]]) {
      const u = (x + sx - 2) * 1.4, v = (y + sy - 2) * 1.4; d.p(cx + u * ux - v * Math.cos(a), cy + u * uy - v * Math.sin(a), '#fff2b0');
    }
    const b = a + PI / N; d.p(63.5 + Math.cos(b) * 56.5, 63.5 + Math.sin(b) * 56.5, '#ffcf5a');
  }
});
// the titan fist's print, as seen from above (the texture's top is her facing): four knuckle pits, the fingers' bars behind
// them, the thumb's pit at the side, the back of the hand; cracks run out of it (one seeded set shared by the dark print and
// its gold glow overlay, so the glow sits exactly in the fractures)
const PITS = [[36, 42], [55, 38], [75, 38], [94, 42]];
const printShape = (d, c, gr) => {
  for (const [x, y] of PITS) d.ell(x, y, 10.5 + gr, 12.5 + gr, c);
  for (const [x] of PITS) d.rect(x - 9 - gr, 46 - gr, 18 + 2 * gr, 20 + 2 * gr, c);
  d.ell(24, 78, 8 + gr, 13 + gr, c, -.55); d.rect(30 - gr, 62 - gr, 70 + 2 * gr, 24 + 2 * gr, c); d.ell(65, 86, 34 + gr, 8 + gr, c);
};
let CRACKS = null;
const printCracks = () => {
  if (CRACKS) return CRACKS;
  const rnd = SK.rng(85); CRACKS = [];
  for (let i = 0; i < 15; i++) {
    const a = i / 15 * PI * 2 + rnd() * .3, X = 64 + Math.cos(a) * 30, Y = 64 + Math.sin(a) * 30, len = 22 + rnd() * 12, pts = [];
    let x = X, y = Y, b = a; for (let k = 0; k < len; k++) { b += (rnd() - .5) * .5; x += Math.cos(b); y += Math.sin(b); pts.push([x, y]); }
    const fork = rnd() < .6 ? Math.floor(len * (.4 + rnd() * .3)) : -1, br = [];
    if (fork >= 0) { let [fx, fy] = pts[fork], fb = b + (rnd() < .5 ? .8 : -.8); for (let k = 0; k < 10; k++) { fb += (rnd() - .5) * .4; fx += Math.cos(fb); fy += Math.sin(fb); br.push([fx, fy]); } }
    CRACKS.push({ pts, br, rune: i % 2 ? Math.floor(len * .55) : -1, key: SK.GKEYS[i % SK.GKEYS.length] });
  }
  return CRACKS;
};
const PRINT = (glow) => SK.tex('print085' + (glow ? 'g' : ''), 128, (d) => {
  const cr = printCracks(), G = '#ffcf5a', GH = '#fff2b0';
  if (!glow) {
    // a raised pale lip round the print, a mid-brown floor, the knuckles' pits dark with lit upper lips, pale ridges between
    printShape(d, '#1a120c', 5); printShape(d, '#c8aa7a', 3); printShape(d, '#7a5e3e', 0);
    for (const [x, y] of PITS) { d.ell(x, y, 9.5, 11.5, '#d8bc8a'); d.ell(x, y + 1, 8, 10, '#3a2816'); d.ell(x, y + 2, 6, 7.5, '#140c06'); }
    for (let i = 1; i < 4; i++) d.line((PITS[i][0] + PITS[i - 1][0]) / 2, 50, (PITS[i][0] + PITS[i - 1][0]) / 2, 66, '#2a1c10', 2);
    for (const [x] of PITS) d.rect(x - 6, 52, 12, 12, '#5a4228');
    d.ell(24, 78, 5, 10, '#2a1c10', -.55); d.ell(65, 76, 26, 7, '#5a4228'); d.ell(65, 75, 18, 4, '#8a6c48');
    for (const c of cr) { for (const [x, y] of c.pts) { d.p(x, y, '#1a120c'); d.p(x + 1, y, '#1a120c'); } for (const [x, y] of c.br) d.p(x, y, '#1a120c'); for (const [x, y] of c.pts.slice(0, Math.floor(c.pts.length * .7))) d.p(x, y, G); }
  } else {
    // the print's rim and its knuckles lit gold, the fractures' cores, a rune in every other crack
    printShape(d, '#5a3a10', 1); printShape(d, '#000000', -1);
    for (const [x, y] of PITS) { d.ell(x, y, 9.5, 11.5, '#ffcf5a'); d.ell(x, y + 1, 8, 10, '#000000'); d.ell(x, y + 2, 4, 5, '#6a4010'); }
    for (let i = 1; i < 4; i++) d.line((PITS[i][0] + PITS[i - 1][0]) / 2, 52, (PITS[i][0] + PITS[i - 1][0]) / 2, 64, '#a06a18');
    for (const c of cr) { c.pts.forEach(([x, y], k) => d.p(x, y, k < c.pts.length * .35 ? GH : k < c.pts.length * .75 ? G : '#a06a18')); for (const [x, y] of c.br.slice(0, 6)) d.p(x, y, '#a06a18'); }
    for (const c of cr) if (c.rune >= 0) { const [x, y] = c.pts[c.rune]; SK.glyph(d, c.key, x - 2, y - 2, GH, '#6a4218'); }
  }
});
// the fist's shadow (its outline from above, a soft dither at the rim)
const FISTSHADOW = () => SK.tex('fistshadow085', 64, (d) => {
  const S = d, sh = (gr, c) => { for (const [x, y] of PITS) S.ell(x / 2, y / 2 + 2, 5 + gr, 6 + gr, c); S.rect(14 - gr, 22 - gr, 36 + 2 * gr, 24 + 2 * gr, c); S.ell(13, 38, 4.5 + gr, 7 + gr, c, -.55); };
  sh(1.5, '#2a2018'); sh(0, '#000000');
  for (let y = 0; y < 64; y++) for (let x = (y & 1); x < 64; x += 2) { const i = d.x.getImageData(x, y, 1, 1).data; if (i[3] && i[0] > 20) d.x.clearRect(x, y, 1, 1); }
});
// the crater's rim heaved up in plates: each tips outward from its inner edge, hangs, settles back and sinks
function rimPlates(c, C, r, n, f0) {
  for (let i = 0; i < n; i++) {
    const a = f0 + i / n * PI * 2 + (Math.random() - .5) * .25, yaw = new THREE.Group(), piv = new THREE.Group(), w = .9 + Math.random() * .5; yaw.add(piv);
    const slab = SK.box(i % 3 ? '#6a5438' : '#8a7454', w, .22, .75); slab.position.set(0, .11, .375); piv.add(slab);
    const top = SK.box('#a48a64', w * .9, .04, .6); top.position.set(0, .23, .4); piv.add(top);
    const x = C.x + Math.sin(a) * r, z = C.z + Math.cos(a) * r; yaw.position.set(x, c.kit.raw.ground(x, z, C.y) - .05, z); yaw.rotation.y = a;
    const peak = .7 + Math.random() * .35, d0 = Math.random() * .06;
    c.kit.add(yaw, 2.6, (e) => {
      const t = Math.max(0, e.t - d0), up = t < .12 ? t / .12 : t < .5 ? 1 : Math.max(.18, 1 - (t - .5) / .35 * .82);
      piv.rotation.x = -peak * up;
      if (t > 2.1) { const q = 1 - (t - 2.1) / .4; yaw.scale.setScalar(Math.max(.01, q)); }
    });
  }
}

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
      const p = c.p; let lastSpark = -1;
      runStd(c, {
        dashStart(c) {
          play('sfx_005_dash');
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .12, z: p.pos.z }), { color: '#a88458', size: .2, life: .45, dur: .4, every: .02, jitter: .2, stopAt: .75 });
          c.g.skillFx?.windTrail(p, .45, { color: '#ffd89a', deep: '#a88cff' }); // (Roy 27.10: cosmic air, no copies of her)
        },
        dashStep(c, pos) {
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

  // ---- Flare Cascade (side): three ember seeds arc out of her palm; left to right each lands as a flame flower that opens
  //      its five petals and bursts (small, middle, large), leaving a petal-shaped scorch
  skill_073: {
    run(c) {
      const p = c.p, e = c.e, h = e.hits[0], g = c.g, f = p.facing, o = c.origin;
      c.hooks = {};
      // the three burst centres across the narrow fan: her left first (f + a), then ahead, then her right; a wall pulls one back
      const spots = [.32, 0, -.32].map((s, i) => {
        const a = f + s; let d = 4.2 + i * .6;
        for (let k = .5; k <= d; k += .4) if (blockedAt(g, o.x + Math.sin(a) * k, o.z + Math.cos(a) * k)) { d = Math.max(.8, k - .6); break; }
        const x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d; return { x, y: c.kit.raw.ground(x, z, o.y), z };
      });
      const SIZE = [.8, 1, 1.25];
      play('sfx_073_gather', .9);
      c.kit.flash(at(p, f, .6, 1.2), { color: '#ffb050', r: .9, life: .3 });
      spots.forEach((P, i) => {
        const t0 = h.at + i * h.every;
        // the seed: an ember arcing from her hand onto its spot
        c.at(Math.max(0, t0 - .22), null, () => {
          const A = at(p, p.facing, .6, 1.25);
          c.kit.core(A, { color: '#ff8a3a', r: .07, life: .22, upd: (en, k) => { en.obj.position.set(A.x + (P.x - A.x) * k, A.y + (P.y + .3 - A.y) * k + Math.sin(PI * k) * 1.4, A.z + (P.z - A.z) * k); } });
        });
        // the bud opens into a flame flower on the ground (the burst's own circle, e.radius)
        c.at(Math.max(0, t0 - .07), null, () => {
          SK.decal(c, FLOWER(), P, { r: e.radius * .95 * SIZE[i], rot: SK.rotFor(f) + i * .6, life: .42, grow: .09, s0: .15, add: true, order: 6, fade: .5, spin: 2.2 });
        });
      });
      c.pulses(h.at, 3, h.every, 'tick', (i) => {
        const P = spots[i], foes = c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: e.radius, cap: e.cap ?? 6, los: { x: o.x, z: o.z } });
        resolveHit(c, h, i, null, false, foes);
        const k = SIZE[i];
        c.kit.flash({ x: P.x, y: P.y + .7 * k, z: P.z }, { color: '#ff9a3a', r: 1.6 * k, life: .22 });
        c.kit.shock(P, { color: '#ffb050', r0: .3, r1: e.radius, life: .32 });
        SK.decal(c, PETALSCORCH(), P, { r: e.radius * .8 * k, rot: SK.rotFor(f) + i * .6, life: 1.5, fade: .5, order: 4 });
        // the flame tongues: a short column of stepped fire cubes
        for (let j = 0; j < 3 + i; j++) c.at(c.t + j * .03, null, () => g.fx?.spawn?.(new THREE.Vector3(P.x + (Math.random() - .5) * .8 * k, P.y + .2, P.z + (Math.random() - .5) * .8 * k), 2, { colors: ['#ffe9a0', '#ff9a3a', '#c8401a'], speed: 1.2, gravity: -6, life: .45, size: .14 * k }));
        c.kit.debris({ x: P.x, y: P.y + .2, z: P.z }, { n: 3 + i, colors: ['#ff8a3a', '#ffe06a', '#c8401a'], size: .09, speed: 2.4 * k, up: 4, life: .6 });
        if (foes.length) c.g.shake?.(.06 + .03 * i);
        play('sfx_073_burst', .7 + .25 * i);
      });
      c.finish(Math.max(e.dur, h.at + 2 * h.every + .8));
    },
    icon(d) {
      for (const [x, y, r, k] of [[5, 15, 3.2, '#c8401a'], [12, 9, 4, '#ff6a1a'], [19, 14, 4.6, '#ff9a3a']]) {
        for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 - PI / 2; d.poly([[x, y], [x + Math.cos(a - .35) * r * .7, y + Math.sin(a - .35) * r * .7], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a + .35) * r * .7, y + Math.sin(a + .35) * r * .7]], k); }
        d.disk(x, y, r * .35, '#ffe9a0');
      }
      d.line(3, 22, 21, 22, '#5a1a08'); d.p(12, 9, '#ffffff'); d.p(19, 14, '#ffffff');
    },
    sfx: {
      sfx_073_gather: { rv: .2, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 420], [.2, 1100]], a: .02, d: .18, v: .07 }); A.crinkle(t, .2, .25, 2800, 1.4); } },
      sfx_073_burst: { gap: .06, rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3800], [.22, 500]], a: .002, d: .24, v: .6 }); A.tone(t, { fc: [[0, 200], [.15, 80]], d: .15, v: .3 }); A.crk(t, .25, [70, 8], .22, 3000); } },
    },
  },

  // ---- TITAN'S FIRST FALL (ultimate I): a translucent titan fist rises behind her while the warning ring closes and a band of
  //      gold runes turns on its rim; the fist's shadow grows and darkens on the centre; it slams down and leaves its own
  //      print: a cracked titan-handprint whose fractures glow with gold runes (they flare again with each of the three
  //      ground shocks), stone slabs flung outward and a ring of plates heaved up round the crater's rim
  skill_085: {
    run(c) {
      const p = c.p, R = c.e.radius, IMP = c.e.hits[0].at, f0 = p.facing, rot = SK.rotFor(f0);
      const C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      p.inv = Math.max(p.inv || 0, IMP + .1);
      play('sfx_085_rise', 1.1);
      c.kit.telegraph(C0, { r: R, life: IMP, color: '#ffb040' });
      // the rune band on the warning's rim: it turns while the fist rises and locks (flares) at the slam
      SK.decal(c, RUNEBAND(), C0, { r: R * 1.04, life: IMP + .45, fin: .35, fade: .3, order: 5, opacity: .95, upd: (e, k, m, dt) => { if (e.t < IMP) m.rotation.z += dt * 1.1 * (1 - e.t / IMP); else m.material.opacity = Math.max(0, 1 - (e.t - IMP) / .45); } });
      c.kit.runes(C0, { n: 8, r: R * .55, color: '#ffcf5a', life: 1.2, rise: 1.5, size: .6, delay: .06, spin: .5 });
      // the titan's fist: rises behind her to its height, hangs, then falls on the centre
      // (solid, facing the camera's yaw so its depth shows from her high camera; a gold aura ring pulses round it: spectral)
      const back = fwd(f0, -2.6), fistXZ = (t) => { const q = t < IMP - .2 ? 0 : Math.min(1, (t - (IMP - .2)) / .2); return { x: C0.x + back.x * (1 - q), z: C0.z + back.z * (1 - q) }; };
      const fist = voxel(TITAN, TITAN_PAL, { px: .25, depth: 2, outline: '#1a1008', order: 9 }), aura = voxel(TITAN, { S: '#ffcf5a', M: '#ffcf5a', L: '#ffe9a0', D: '#ffcf5a', G: '#fff6c0', R: '#ffffff', T: '#ffcf5a', K: '#ffffff' }, { px: .25, depth: 2, opacity: .28, outline: false, order: 10 });
      aura.scale.setScalar(1.12); fist.add(aura);
      c.kit.add(fist, IMP + .75, (e, k, dt, cam) => {
        const t = e.t, P = fistXZ(t);
        let y;
        if (t < 1.05) { const q = Math.min(1, t / 1.05); y = -3 + 9.4 * (1 - (1 - q) ** 3); }
        else if (t < IMP - .2) y = 6.4 + Math.sin((t - 1.05) * 12) * .08;
        else if (t < IMP) { const q = (t - (IMP - .2)) / .2; y = 6.4 - 5.2 * q * q; }
        else y = 1.2 - (t - IMP) * 1.4;
        fist.position.set(t < IMP ? P.x : C0.x, C0.y + y, t < IMP ? P.z : C0.z);
        if (cam) fist.quaternion.copy(cam.quaternion); // (faces her camera: from above a standing fist would show only its top)
        const op = t < .25 ? t / .25 * .72 : t > IMP ? Math.max(0, .72 * (1 - (t - IMP) / .18)) : .72;
        fist.visible = op > .02; setOpacity(fist, op); setOpacity(aura, (.3 + .15 * Math.sin(t * 14)) * (t > IMP ? Math.max(0, 1 - (t - IMP) / .18) : 1)); fist.scale.setScalar(t < .25 ? .6 + t / .25 * .4 : 1);
      });
      // its shadow on the ground: a fist's outline, growing and darkening until the slam (it slides in with the fall)
      SK.decal(c, FISTSHADOW(), C0, { r: 1, rot, life: IMP + .04, fade: .01, order: 5, po: 1, upd: (e, k, m) => {
        const t = e.t, q = Math.min(1, t / IMP), P = fistXZ(t), s = 1.2 + 2.6 * q * q;
        m.position.x = P.x; m.position.z = P.z; m.scale.set(s * 2, s * 2, 1); m.material.opacity = t < .3 ? 0 : .1 + .55 * q * q;
      } });
      c.at(IMP - .2, null, () => play('sfx_085_fall', 1.1));
      let glow = 0;
      runStd(c, {
        tail: .6,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'impact') {
            const g = c.g;
            g.shake?.(.75); g.hitstop?.(.12); g.flash?.(.1, '#fff0b0');
            play('sfx_085_impact', 1.3); c.at(c.t + .35, null, () => play('sfx_085_tail', 1));
            c.kit.flash({ x: C0.x, y: C0.y + 1.2, z: C0.z }, { color: '#ffd24a', r: 4.2, life: .28 });
            // the titan's print: the crater of a fist, cracks running out of it; its fractures glow gold, runes in them
            SK.decal(c, PRINT(false), C0, { r: R * .66, rot, life: 3.8, grow: .1, s0: .55, fade: .3, order: 4 });
            glow = 1.3;
            SK.decal(c, PRINT(true), C0, { r: R * .66, rot, life: 3.6, grow: .1, s0: .55, fade: .35, add: true, order: 5, po: 1, upd: (e, k, m, dt) => { glow = Math.max(0, glow - dt * 1.6); m.material.opacity *= Math.min(1, .3 + glow); } });
            c.kit.wall(C0, { color: '#e8c070', r0: .8, r1: R, h: 1.1, layers: 4, life: .55 });
            c.kit.shock(C0, { color: '#ffd8a0', r0: .5, r1: R * 1.05, life: .6 });
            c.at(c.t + .12, null, () => c.kit.shock(C0, { color: '#c89048', r0: .5, r1: R * .8, life: .55 }));
            // slabs flung outward, chips, and the crater's rim heaved up in plates
            c.kit.debris(C0, { n: 12, slab: true, colors: ['#b8a27a', '#8a7454', '#e8d8a8'], size: .62, speed: 8.5, up: 6.5, life: 1.7, r0: 1.6, gravity: 18 });
            c.kit.debris(C0, { n: 10, colors: ['#9a8468', '#cdb894', '#6a5638'], size: .2, speed: 7, up: 6, life: 1.1, r0: .6 });
            rimPlates(c, C0, R * .66 + .2, 10, f0);
            // a few gold runes leap out of the fractures
            c.kit.runes(C0, { n: 6, r: 2.6, color: '#ffe9a0', life: .6, rise: .9, size: .5, y: .15, seed: 2, spin: .2 });
          } else {
            play('sfx_085_shock', 1);
            glow = Math.max(glow, .95);
            c.kit.shock(C0, { color: '#e8b060', r0: 1.5, r1: R, life: .4, opacity: .85 });
            SK.ringMove(c, C0, { color: '#ffcf5a', r0: R * .66, r1: R, life: .35, opacity: .8 });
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
