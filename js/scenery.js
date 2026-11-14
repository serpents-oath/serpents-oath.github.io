// Early-area scenery, the LOOK half (Roy 08.11: "maybe even add some waterfalls and interesting geography in the first areas
// too, so there is somewhere to look"). The land itself (cliff terraces, plunge pools, the gorge, the olive hill, the ridge, the
// sea stack, the knolls, the spring basin) is shaped in terrain.js by sceneryland.js, so it is the same ground for walking, the
// chunk meshes, the maps and every client. This file dresses it, as world features built when she comes near (overworld.js):
//   falls    stepped white-and-blue sheets that cling to the cliff face, their stripes stepping down a few times a second
//            (pixel-art, one texture offset per frame), foam rings and a speckled foam patch on the pool, a mist of soft puffs and
//            a few droplets (sprites; hidden and not updated beyond 140 m; the low tier drops the droplets and the second sheet)
//   gorge    a rope bridge (a real deck: terrain.js addDeck, so she walks it) with rope rails and posts, rim boulders
//   hill     olive trees on the terraces (citykit buildTrees), a lookout on the top: a bench and a shrine
//   ridge    a ruined aqueduct along the crest: arches, piers, a broken bay and fallen blocks
//   stack    ledges on the sea stack, a natural arch on the beach beside it
//   knoll    the lone giant (the old plane, a tree kit titan) or the grotto's porch with a glowing mouth
//   pond     pale travertine round the spring, steam
// registerScenery(g) also claims every footprint from the planners (g.claims) and keeps the wild trees out (chunks.reserve).
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { SCENERY_SW as SW, sceneryWorld as W } from './sceneryland.js';
import { box, cyl, tcyl, ball, cone, pivot } from './models.js';
import { bakeDeep, makeShrine, makeBench, collidersToWorld, rng, PAL } from './props.js';
import { buildTrees } from './citykit.js';
import { GFX } from './render.js';
import { LOOK } from './render.js'; // (a second import of render.js, as in v1.121126: its binding is unused)

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WHITE = new THREE.Color(1, 1, 1);
const SHOW_R = 140; // beyond this the animated parts are hidden and idle (the fog is gone long before)

// ------------------------------------------------------------------ textures (drawn once)
let PUFF = null, TEX = null;
function puffTex() {
  if (PUFF) return PUFF;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  PUFF = new THREE.CanvasTexture(c); PUFF.colorSpace = THREE.SRGBColorSpace; return PUFF;
}
const px = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; };
function textures() {
  if (TEX) return TEX;
  // the falling water: 16 x 48 texels of vertical streaks, white / pale blue / mid blue, scrolled down the sheet
  const sheet = (seed, solid) => {
    const c = document.createElement('canvas'); c.width = 16; c.height = 48; const x = c.getContext('2d'), R = rng(seed);
    const base = ['#e6f6fc', '#c4e6f6', '#a3d4ee', '#f4fbfe', '#86c3e6'];
    for (let i = 0; i < 16; i++) {
      if (solid) { x.fillStyle = base[Math.floor(R() * base.length)]; x.fillRect(i, 0, 1, 48); }
      for (let k = 0; k < (solid ? 5 : 3); k++) {
        const y = Math.floor(R() * 40), len = 2 + Math.floor(R() * (solid ? 9 : 6));
        x.fillStyle = R() < (solid ? .6 : .9) ? '#ffffff' : '#8cc6e8'; x.fillRect(i, y, R() < .25 ? 2 : 1, Math.min(len, 48 - y));
      }
    }
    return px(new THREE.CanvasTexture(c));
  };
  // foam: a speckle of white pixels on blue-white
  const foam = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), R = rng(41);
    x.clearRect(0, 0, 32, 32);
    for (let i = 0; i < 150; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 15; x.fillStyle = R() < .6 ? '#ffffff' : '#cfeaf6'; x.fillRect(Math.floor(16 + Math.cos(a) * d), Math.floor(16 + Math.sin(a) * d), R() < .3 ? 2 : 1, 1); }
    return px(new THREE.CanvasTexture(c));
  })();
  TEX = { sheet: sheet(5, true), fleck: sheet(9, false), foam };
  return TEX;
}

// ------------------------------------------------------------------ small kit
const STONE = ['#b9ad92', '#a89c82', '#8f8571', '#c9bea4', '#9d9686'], MOSS = ['#5e7a46', '#4a6a3a', '#6f8a4c'];
function rock(parent, x, y, z, r, R, sy = .75) { const b = ball(parent, r, STONE[Math.floor(R() * STONE.length)], x, y, z, 1); b.scale.set(1 + R() * .3, sy + R() * .3, 1 + R() * .3); b.rotation.y = R() * TAU; return b; }
const gy = (x, z) => T.heightAt(x, z);
function spriteMat(color, opacity = 0, blending) { return new THREE.SpriteMaterial({ map: puffTex(), color, transparent: true, depthWrite: false, opacity, blending }); }
// a group at (x, y, z) whose local +x is the feature's u axis and +z its v axis
function framed(f, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -f.ry; return g; }
function finish(root, statics, colliders, extra = {}) {
  bakeDeep(statics); root.add(statics);
  return { root, colliders, ...extra, dispose() { statics.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); extra.free?.(); } };
}

// ------------------------------------------------------------------ waterfalls
function sheetGeom(f, s) {
  const sw = f.sw + .4, nC = 8, nR = 10, yTop = s.lvl + .06, yBot = s.foot + .05;
  const uAt = (y) => { let lo = s.u, hi = s.u + SW; if (y >= f.profile(lo)) return lo; if (y <= f.profile(hi)) return hi; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (f.profile(m) > y) lo = m; else hi = m; } return (lo + hi) / 2; };
  const pos = [], uv = [], idx = [], R = rng(f.x * 7 + s.u);
  let arc = 0, py = yTop, pu = s.u - .5;
  for (let j = 0; j <= nR; j++) {
    const a = j / nR, y = lerp(yTop, yBot, a), u = j ? uAt(y) + .16 + .7 * (1 - a) * (1 - a) : s.u - .5;
    if (j) arc += Math.hypot(y - py, u - pu); py = y; pu = u;
    for (let i = 0; i <= nC; i++) {
      const v = (i / nC * 2 - 1) * sw * (1 + .25 * a) + (i && i < nC ? (R() - .5) * .35 : 0), [x, z] = W(f, u, v);
      pos.push(x, y, z); uv.push(i / nC, arc / 3);
    }
  }
  for (let j = 0; j < nR; j++) for (let i = 0; i < nC; i++) { const a = j * (nC + 1) + i, b = a + 1, c = a + nC + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeBoundingSphere(); return g;
}

function buildFalls(g, f) {
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x + f.z), tex = textures(), low = GFX.tier === 'low';
  root.name = f.id;
  const geoms = [], mats = [], sheets = [], rings = [], mists = [], drops = [], foams = [];
  const sheetMat = new THREE.MeshBasicMaterial({ map: tex.sheet, transparent: true, opacity: .86, side: THREE.DoubleSide, depthWrite: false }); mats.push(sheetMat);
  const fleckMat = new THREE.MeshBasicMaterial({ map: tex.fleck, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false }); mats.push(fleckMat);
  const anim = new THREE.Group(); root.add(anim);
  // clone the textures' offsets: the two sheets must scroll apart (a texture is shared, so each fall gets its own copy of the pair)
  const tMain = tex.sheet.clone(), tFleck = tex.fleck.clone(); tMain.repeat.set(4, 1); tFleck.repeat.set(5.5, 1); tMain.needsUpdate = tFleck.needsUpdate = true; sheetMat.map = tMain; fleckMat.map = tFleck;
  for (const s of f.steps) {
    const gm = sheetGeom(f, s); geoms.push(gm);
    const m = new THREE.Mesh(gm, sheetMat); m.renderOrder = 3; m.frustumCulled = true; anim.add(m);
    if (!low) { const m2 = new THREE.Mesh(gm, fleckMat); m2.renderOrder = 4; m2.position.set(f.c * .12, 0, f.s * .12); anim.add(m2); }
    sheets.push(m);
    const p = s.pool, [lx, lz] = W(f, s.u + SW + .9, 0), ly = p.level + .04;
    // foam: a speckled patch where the sheet lands and rings that spread and fade
    const fg = new THREE.CircleGeometry(3.3, 14).rotateX(-Math.PI / 2); geoms.push(fg);
    const fm = new THREE.MeshBasicMaterial({ map: tex.foam, transparent: true, opacity: .8, depthWrite: false }); mats.push(fm);
    const patch = new THREE.Mesh(fg, fm); patch.position.set(lx, ly, lz); patch.renderOrder = 3; anim.add(patch); foams.push(patch);
    for (let i = 0; i < (low ? 2 : 3); i++) {
      const rg = new THREE.RingGeometry(.9, 1.35, 16).rotateX(-Math.PI / 2); geoms.push(rg);
      const rm = new THREE.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: 0, depthWrite: false }); mats.push(rm);
      const r = new THREE.Mesh(rg, rm); r.position.set(lx, ly + .02, lz); r.renderOrder = 3; anim.add(r); rings.push({ m: r, ph: i / 3 + R() * .1 });
    }
    for (let i = 0; i < (low ? 4 : 9); i++) {
      const sp = new THREE.Sprite(spriteMat('#eaf6ff')); mats.push(sp.material); anim.add(sp);
      mists.push({ sp, x: lx, y: ly, z: lz, ph: i / 9, a: R() * TAU, r: 1 + R() * 1.6, h: Math.max(2.4, Math.min(5, s.drop * .55)) });
    }
    if (!low) for (let i = 0; i < 9; i++) {
      const sp = new THREE.Sprite(spriteMat('#ffffff')); sp.scale.setScalar(.34); mats.push(sp.material); anim.add(sp);
      drops.push({ sp, x: lx, y: ly, z: lz, ph: R(), a: R() * TAU, v: 1.4 + R() * 1.6, up: 2.2 + R() * 2.4 });
    }
    // boulders on the lip and by the pool, a few stones along the bank
    for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) {
      const u = s.u - 3 + k * 2.4 + R(), v = sx * (f.sw + 1.4 + R() * 1.8), [x, z] = W(f, u, v); rock(statics, x, gy(x, z) + .3, z, 1.1 + R() * .9, R);
    }
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * TAU + R() * .4, d = p.R * (1.12 + R() * .2), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, [uu] = [(x - f.x) * f.c + (z - f.z) * f.s];
      if (uu < s.u + SW + 1) continue;
      rock(statics, x, gy(x, z) + .1, z, .5 + R() * .8, R, .6);
      if (R() < .5) ball(statics, .5 + R() * .5, MOSS[Math.floor(R() * 3)], x + R() - .5, gy(x, z) + .5, z + R() - .5, 1).scale.y = .7;
    }
  }
  // a few reeds-and-bushes on the plateau banks
  for (let k = 0; k < 8; k++) { const u = f.uStart + 6 + R() * 34, v = (R() < .5 ? -1 : 1) * (f.sw + 2 + R() * 4), [x, z] = W(f, u, v); ball(statics, .6 + R() * .5, MOSS[k % 3], x, gy(x, z) + .3, z, 1).scale.y = .7; }
  let t = 0, acc = 0, shown = true, qt = -1;
  const upd = (dt) => {
    acc += dt;
    if (acc > .5) { acc = 0; const p = g.player?.pos; shown = !p || Math.hypot(p.x - f.x, p.z - f.z) < SHOW_R + f.R * .5; animVis(shown); }
    if (!shown) return;
    t += dt;
    const q = Math.floor(t * 9); // the stripes step down nine times a second, like a hand-animated sprite
    if (q !== qt) { qt = q; tMain.offset.y = -q / 48 * 1.5; tFleck.offset.y = -q / 48 * 2.5 + .3; }
    const light = g.world?.sky?.waterLight; if (light) { sheetMat.color.copy(light).lerp(WHITE, .8); fleckMat.color.copy(light).lerp(WHITE, .9); } // (the day's light, but the falls stay bright)
    for (const r of rings) { const k = (t * .55 + r.ph) % 1; r.m.scale.setScalar(1 + k * 3.1); r.m.material.opacity = (1 - k) * (1 - k) * .75; }
    for (const m of mists) { m.ph = (m.ph + dt * .33) % 1; const k = m.ph; m.sp.position.set(m.x + Math.cos(m.a) * m.r * (.5 + k), m.y + .5 + k * m.h, m.z + Math.sin(m.a) * m.r * (.5 + k)); m.sp.scale.setScalar(2.2 + k * 3.8); m.sp.material.opacity = Math.min(1, k * 7) * (1 - k) * .5; }
    for (const d of drops) { d.ph = (d.ph + dt * .9) % 1; const k = d.ph, tt = k * 1.1; d.sp.position.set(d.x + Math.cos(d.a) * d.v * tt, d.y + d.up * tt - 4.9 * tt * tt + .3, d.z + Math.sin(d.a) * d.v * tt); d.sp.material.opacity = k < .96 ? .85 : 0; }
    for (const p of foams) p.scale.setScalar(1 + Math.sin(t * 3 + p.position.x) * .06);
  };
  const animVis = (v) => { anim.visible = v; };
  return finish(root, statics, [], { update: upd, free() { for (const gm of geoms) gm.dispose(); tMain.dispose(); tFleck.dispose(); } });
}

// ------------------------------------------------------------------ the gorge and its rope bridge
function buildGorge(g, f) {
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x - f.z), Lb = f.hw + f.wall + 2.4, top = f.rim(0), sag = .75;
  root.name = f.id;
  const gp = framed(f, f.x, 0, f.z); statics.add(gp);
  const yd = (v) => top - sag * (1 - (v / Lb) * (v / Lb));
  const woods = [PAL.wood, PAL.wood3, '#8a6038'];
  const nP = Math.round(Lb * 2 / .58);
  for (let i = 0; i <= nP; i++) {
    const v = -Lb + i * (Lb * 2 / nP), pl = box(gp, 2.2 + (R() - .5) * .1, .1, .5, woods[Math.floor(R() * 3)], 0, yd(v) + .02, v);
    pl.rotation.x = -Math.atan((yd(v + .3) - yd(v - .3)) / .6);
  }
  const seg = 24;
  for (const su of [-1, 1]) {
    for (let k = 0; k < seg; k++) {
      const v0 = -Lb + k * 2 * Lb / seg, v1 = v0 + 2 * Lb / seg, vm = (v0 + v1) / 2, len = Math.hypot(v1 - v0, yd(v1) - yd(v0));
      for (const [dy, th] of [[1.05, .07], [.55, .05], [-.35, .1]]) {
        const b = box(gp, th, th, len + .03, PAL.rope, su * 1.08, (yd(v0) + yd(v1)) / 2 + dy, vm, { noShadow: true });
        b.rotation.x = -Math.atan2(yd(v1) - yd(v0), v1 - v0);
      }
    }
    for (let i = 0; i <= 12; i++) { const v = -Lb + i * Lb / 6; box(gp, .08, 1.1, .08, PAL.rope, su * 1.08, yd(v) + .55, v, { noShadow: true }); }
    for (const sv of [-1, 1]) { tcyl(gp, .16, .2, 2.6, PAL.wood2, su * 1.15, top + 1.0, sv * (Lb + .5), 7); box(gp, .3, .3, .3, PAL.woodD, su * 1.15, top + 2.35, sv * (Lb + .5)); }
  }
  for (const sv of [-1, 1]) { box(gp, 3, .3, 1.4, PAL.stone, 0, top - .05, sv * (Lb + .3)); } // the anchor blocks at each end
  // boulders along both rims
  for (let k = 0; k < 14; k++) {
    const u = (R() - .5) * 2 * (f.L - 8), sv = k % 2 ? 1 : -1, v = sv * (f.hw + f.wall + 1.2 + R() * 3), [x, z] = W(f, u, v);
    if (Math.abs(u) < 5) continue; rock(statics, x, gy(x, z) + .25, z, .7 + R() * 1.2, R);
  }
  // the rails keep her on the deck (the ends stay open)
  const colliders = [];
  for (const su of [-1, 1]) { const [x, z] = W(f, su * 1.2, 0); colliders.push({ type: 'box', x, z, hw: .12, hd: Lb + .2, rot: f.ry }); }
  return finish(root, statics, colliders);
}

// ------------------------------------------------------------------ the olive hill
function buildHill(g, f) {
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x * 3 + f.z), list = [];
  root.name = f.id;
  const ramp = (a) => Math.min(Math.abs(Math.atan2(Math.sin(a - f.ramps[0]), Math.cos(a - f.ramps[0]))), Math.abs(Math.atan2(Math.sin(a - f.ramps[1]), Math.cos(a - f.ramps[1]))));
  for (let k = 1; k <= 6; k++) {
    const rr = f.RR * (.2 + k * .125), n = Math.floor(TAU * rr / 6.2), a0 = R() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + (R() - .5) * .08, d = rr + (R() - .5) * 1.6, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
      if (ramp(a) < .5) continue; // the ramps stay open
      const h = gy(x, z), sl = Math.abs(gy(x + 1.4, z) - gy(x - 1.4, z)) + Math.abs(gy(x, z + 1.4) - gy(x, z - 1.4));
      if (sl > .9 || T.roadAt(x, z) < 30) continue;
      list.push({ k: 'olive', x, z, s: .8 + R() * .3, ry: R() * TAU });
    }
  }
  for (let i = 0; i < 4; i++) { const a = f.ramps[0] + (i - 1.5) * .22, d = f.RR * .82; list.push({ k: 'cypress', x: f.x + Math.cos(a) * d, z: f.z + Math.sin(a) * d, s: 1 + R() * .3 }); }
  const trees = buildTrees(g, list);
  // dry-stone retaining walls where the ground steps down (found by walking the real ground along rays, every 3 degrees), open at the ramps
  const WALL = ['#b7ab93', '#a69a82', '#c4b89f'];
  for (let a = R() * .05; a < TAU; a += .052) {
    if (ramp(a) < .42) continue;
    const ca = Math.cos(a), sa = Math.sin(a); let skip = 0;
    for (let d = 10; d < f.RR * 1.02; d += .5) {
      if (d < skip) continue;
      const hi = gy(f.x + ca * (d - 1.4), f.z + sa * (d - 1.4)), lo = gy(f.x + ca * (d + 1.4), f.z + sa * (d + 1.4));
      if (hi - lo < 1.7) continue;
      skip = d + 4; const x = f.x + ca * d, z = f.z + sa * d, hh = hi - lo + .3, len = d * .052 + .35;
      const w = box(statics, len, hh, .8, WALL[Math.floor(R() * 3)], x, lo - .1 + hh / 2, z); w.rotation.y = -(a + Math.PI / 2);
    }
  }
  bakeDeep(statics); root.add(statics);
  // the lookout on the top: a bench facing out over the sea (south-east) and a small shrine
  const colliders = [...trees.colliders], top = gy(f.x, f.z);
  const bench = makeBench(3); bench.root.position.set(f.x + 3.2, top, f.z + 3.2); bench.root.rotation.y = Math.PI * .75; root.add(bench.root); colliders.push(...collidersToWorld(bench));
  const shrine = makeShrine(2); shrine.root.position.set(f.x - 2.8, top, f.z - 2.4); shrine.root.rotation.y = Math.PI * .75; root.add(shrine.root); colliders.push(...collidersToWorld(shrine));
  root.add(trees.root);
  return { root, colliders, dispose() { trees.dispose?.(); statics.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); } };
}

// ------------------------------------------------------------------ the old aqueduct on the ridge
function buildRidge(g, f) {
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x + 5), gp = framed(f, f.x, 0, f.z), colliders = [];
  root.name = f.id; statics.add(gp);
  const S = '#bfb29a', S2 = '#a89b82', span = 5.4, pw = 1.7, N = 13, u0 = -(N * span) / 2;
  const crest = Math.max(...Array.from({ length: 24 }, (_, i) => { const [x, z] = W(f, -f.L * .7 + i * f.L * 1.4 / 23, 0); return gy(x, z); }));
  const topY = crest + 3.4, broken = new Set([6, 7]), half = new Set([5, 8]);
  for (let i = 0; i <= N; i++) {
    const u = u0 + i * span, [x, z] = W(f, u, 0), y0 = gy(x, z) - .6, hT = topY - y0;
    if (i === 6 || i === 7) { box(gp, pw, 1.1 + R(), pw, S2, u, y0 + .6, 0); continue; } // a stump, the rest fell
    const ph = half.has(i) ? hT * .55 : hT;
    box(gp, pw + .3, .4, pw + .3, S2, u, y0 + .2, 0); box(gp, pw, ph, pw, S, u, y0 + ph / 2, 0);
    if (!half.has(i)) box(gp, pw + .25, .3, pw + .25, S2, u, y0 + ph, 0);
    if (hT > 2) colliders.push({ type: 'box', x, z, hw: pw / 2 + .1, hd: pw / 2 + .1, rot: f.ry });
  }
  for (let i = 0; i < N; i++) {
    if (broken.has(i)) continue;
    const uc = u0 + (i + .5) * span, [x, z] = W(f, uc, 0), yb = Math.min(gy(x, z), topY - 2.6), nR = 9, ri = span / 2 - pw / 2 - .05, ro = ri + .85;
    if (half.has(i) || half.has(i + 1)) { // the arch beside a broken pier stays partly: only its first blocks
      for (let k = 0; k < 4; k++) { const a = Math.PI - (k + .5) / nR * Math.PI, rm = (ri + ro) / 2, b = box(gp, Math.PI * rm / nR * .95, ro - ri, 1.3, k % 2 ? S : S2, uc + Math.cos(a) * rm * (half.has(i) ? -1 : 1), topY - ro + Math.sin(a) * rm - .15, 0); b.rotation.z = a + Math.PI / 2; }
      continue;
    }
    for (let k = 0; k < nR; k++) { const a = Math.PI - (k + .5) / nR * Math.PI, rm = (ri + ro) / 2, b = box(gp, Math.PI * rm / nR * .95, ro - ri, 1.3, k % 2 ? S : S2, uc + Math.cos(a) * rm, topY - ro - .15 + Math.sin(a) * rm, 0); b.rotation.z = a + Math.PI / 2; }
    box(gp, span, .5, 1.9, S, uc, topY + .15, 0); box(gp, span, .22, .35, S2, uc, topY + .55, .78); box(gp, span, .22, .35, S2, uc, topY + .55, -.78);
  }
  // fallen blocks and weeds where the bays gave way
  for (let k = 0; k < 11; k++) { const u = u0 + 6 * span + (R() - .3) * span * 2.2, v = (R() - .5) * 6, [x, z] = W(f, u, v); const b = box(statics, 1 + R(), .7 + R() * .5, .9 + R(), k % 2 ? S : S2, x, gy(x, z) + .3, z); b.rotation.set(R() * .5, R() * 3, R() * .5); }
  for (let k = 0; k < 7; k++) { const u = u0 + R() * N * span, v = (R() - .5) * 8, [x, z] = W(f, u, v); ball(statics, .5 + R() * .4, MOSS[k % 3], x, gy(x, z) + .3, z, 1).scale.y = .7; }
  return finish(root, statics, colliders);
}

// ------------------------------------------------------------------ the sea stack and its natural arch
function buildStack(g, f) {
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x * 2 + f.z), colliders = [];
  root.name = f.id;
  // strata ledges and shards on the stack: pale limestone bands, a dark wet base, a green cap
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * .5, d = f.R0 * (.55 + R() * .35), y = -.3 + R() * 9.5 * (1 - d / (f.R0 * 1.2)) + 1; rock(statics, f.x + Math.cos(a) * d, y, f.z + Math.sin(a) * d, .9 + R() * .9, R, 1.2); }
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(), l = box(statics, f.R0 * (1.5 + R()), .35, f.R0 * (1.2 + R() * .5), '#d8cdb0', f.x + Math.cos(a) * 1.2, 3 + i * 2.7, f.z + Math.sin(a) * 1.2); l.rotation.y = R() * TAU; }
  ball(statics, 2.4, MOSS[0], f.x, 12.3, f.z, 1).scale.set(1.5, .55, 1.5);
  for (let i = 0; i < 5; i++) { const a = i * 1.3, d = f.R0 * .95, b = ball(statics, 1 + R() * .7, '#6f6a60', f.x + Math.cos(a) * d, -.35, f.z + Math.sin(a) * d, 1); b.scale.y = .5; }
  // the arch on the beach: span along the north-east / south-west diagonal, so she sees it face-on from the camera
  const A = f.arch, ay = Math.max(gy(A.x, A.z), .15), ag = new THREE.Group(); ag.position.set(A.x, ay, A.z); ag.rotation.y = Math.PI / 4; statics.add(ag);
  for (const sx of [-1, 1]) {
    for (const [y, r, dx] of [[.9, 2.5, 0], [2.7, 2.1, .2], [4.4, 1.8, -.1], [5.6, 1.5, -.5]]) { const b = ball(ag, r, STONE[Math.floor(R() * 4)], sx * (5 + dx * sx), y, (R() - .5) * .6, 1); b.scale.set(1 + R() * .2, 1.1, 1.2); }
    ball(ag, 1.6, '#7c7566', sx * 5.6, .5, 1.2, 1).scale.set(1.2, .6, 1);
  }
  for (let k = 0; k < 9; k++) { const a = Math.PI - (k + .5) / 9 * Math.PI, rr = 4.7; const b = ball(ag, 1.15 - Math.abs(k - 4) * .06, STONE[k % 4], Math.cos(a) * rr, 5.2 + Math.sin(a) * 2.8, 0, 1); b.scale.set(1.25, 1, 1.15); }
  ball(ag, 1.7, MOSS[1], 0, 8.2, 0, 1).scale.set(2, .5, 1.4); ball(ag, 1.1, MOSS[2], 2.2, 7.6, .3, 1).scale.y = .6;
  const c = Math.cos(Math.PI / 4), s = Math.sin(Math.PI / 4);
  for (const sx of [-1, 1]) colliders.push({ type: 'circle', x: A.x + sx * 5 * c, z: A.z - sx * 5 * s, r: 2.6 });
  return finish(root, statics, colliders);
}

// ------------------------------------------------------------------ knolls: the lone giant, the grotto
function buildKnoll(g, f) {
  if (f.id === 'giantplane') {
    const root = new THREE.Group(), y = gy(f.x, f.z), trees = buildTrees(g, [{ k: 'titan2', x: f.x, z: f.z, s: 1.02, ry: .6 }]), statics = new THREE.Group(), R = rng(9), colliders = [...trees.colliders];
    root.name = f.id; root.add(trees.root);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + R() * .4, d = 4.4 + R() * 2.2, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; rock(statics, x, gy(x, z) + .1, z, .5 + R() * .6, R, .55); }
    const bench = makeBench(5); bench.root.position.set(f.x + 4.6, gy(f.x + 4.6, f.z + 4.6), f.z + 4.6); bench.root.rotation.y = Math.PI * .75; statics.add(bench.root); colliders.push(...collidersToWorld(bench));
    bakeDeep(statics); root.add(statics);
    return { root, colliders, dispose() { trees.dispose?.(); statics.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); }); } };
  }
  // the grotto: a rock porch against the cut face with a dark mouth, crystals and a breathing glow (u out of the face)
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x + 3), colliders = [];
  root.name = f.id;
  const y0 = gy(...W(f, 2.6, 0)), gp = framed(f, f.x, y0, f.z); statics.add(gp);
  const rockC = ['#8a8474', '#77715f', '#938b78'];
  for (const sv of [-1, 1]) {
    box(gp, 1.9, 4.1, 2.8, rockC[0], 1.6, 2.05, sv * 2.5); box(gp, 1.2, 1.4, 2, rockC[1], 2.3, .7, sv * 3.8);
    ball(gp, 1.7, rockC[2], 1.8, 4.3, sv * 2.2, 1).scale.set(1.2, .8, 1.2); rock(gp, 3.2, .5, sv * 5.5, 1.2, R);
  }
  box(gp, 2.4, 1.1, 6.6, rockC[1], 1.7, 4.3, 0); ball(gp, 2.2, rockC[0], 1.4, 5, 0, 1).scale.set(1.3, .7, 2);
  const mouthU = 2.55, dark = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.7), new THREE.MeshBasicMaterial({ color: '#07060b' }));
  dark.position.set(mouthU - 1.35, 1.9, 0); dark.rotation.y = Math.PI / 2; gp.add(dark); // (the plane's front faces +u)
  const box2 = box(gp, 2.1, .16, 3.4, '#07060b', mouthU - .4, .06, 0, { noShadow: true });
  const crystals = [], cm = [];
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(.28 + R() * .24, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? '#5fe8d0' : '#ffd77a' }));
    c.position.set(mouthU - 1.1 - R() * .5, .35 + R() * .5 + (i % 3) * .08, (R() - .5) * 2.8); c.scale.y = 1.8; c.rotation.set(R() * .5, R() * TAU, R() * .5); gp.add(c); crystals.push(c); cm.push(c);
  }
  const glows = [], gmats = [];
  for (const [col, y, v, sz] of [['#56ead0', 1.5, -.6, 4.4], ['#ffcf6a', 1.0, .7, 3.4], ['#8affea', 2.0, 0, 5]]) {
    const m = spriteMat(col, .55, THREE.AdditiveBlending); m.fog = false; gmats.push(m);
    const sp = new THREE.Sprite(m); sp.position.set(mouthU - .7, y, v); sp.scale.setScalar(sz); gp.add(sp); glows.push({ sp, sz, ph: R() * TAU });
  }
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: puffTex(), color: '#58e8cf', transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
  spill.position.set(mouthU + 2.4, .08, 0); gp.add(spill);
  const [cx1, cz1] = W(f, 1.7, -2.5), [cx2, cz2] = W(f, 1.7, 2.5);
  colliders.push({ type: 'circle', x: cx1, z: cz1, r: 1.6 }, { type: 'circle', x: cx2, z: cz2, r: 1.6 });
  let t = 0, shown = true, acc = 0;
  const upd = (dt) => {
    acc += dt; if (acc > .5) { acc = 0; const p = g.player?.pos; shown = !p || Math.hypot(p.x - f.x, p.z - f.z) < SHOW_R; for (const q of glows) q.sp.visible = shown; spill.visible = shown; }
    if (!shown) return; t += dt;
    for (const q of glows) { q.sp.scale.setScalar(q.sz * (.9 + Math.sin(t * 1.7 + q.ph) * .1)); q.sp.material.opacity = .45 + Math.sin(t * 2.3 + q.ph) * .15; }
  };
  const fin = finish(root, statics, colliders, { update: upd, free() { for (const c of cm) { c.geometry.dispose(); } dark.geometry.dispose(); spill.geometry.dispose(); } });
  return fin;
}

// ------------------------------------------------------------------ the hot spring
function buildPond(g, f) {
  const root = new THREE.Group(), statics = new THREE.Group(), R = rng(f.x - 4), mats = [], steam = [];
  root.name = f.id;
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU + R() * .1, d = f.R0 * (1.02 + R() * .22), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
    const b = box(statics, 1.2 + R() * 1.2, .35 + R() * .3, .9 + R() * .9, i % 3 ? '#e9e1c8' : '#d8cfae', x, gy(x, z) + .1, z); b.rotation.y = a + R() * .5;
  }
  for (let i = 0; i < 6; i++) { const a = R() * TAU, d = f.R0 * (1.5 + R() * .5), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; rock(statics, x, gy(x, z) + .1, z, .5 + R() * .7, R, .6); }
  for (let i = 0; i < 6; i++) { const m = spriteMat('#f3f6f4'); mats.push(m); const sp = new THREE.Sprite(m); root.add(sp); steam.push({ sp, ph: i / 6, a: R() * TAU, r: R() * f.R0 * .6 }); }
  let t = 0, acc = 0, shown = true;
  const upd = (dt) => {
    acc += dt; if (acc > .5) { acc = 0; const p = g.player?.pos; shown = !p || Math.hypot(p.x - f.x, p.z - f.z) < SHOW_R; for (const s of steam) s.sp.visible = shown; }
    if (!shown) return; t += dt;
    for (const s of steam) { s.ph = (s.ph + dt * .12) % 1; const k = s.ph; s.sp.position.set(f.x + Math.cos(s.a) * s.r + k * 3 + Math.sin(t + s.a) * .8, f.level + .4 + k * 6, f.z + Math.sin(s.a) * s.r + k * 1.2); s.sp.scale.setScalar(4 + k * 6); s.sp.material.opacity = Math.min(1, k * 5) * (1 - k) * .6; }
  };
  return finish(root, statics, [], { update: upd, free() {} }); // (materials are not disposed: scene.userData.warm may still be compiling them, and three throws on a disposed one)
}

const BUILD = { falls: buildFalls, gorge: buildGorge, hill: buildHill, ridge: buildRidge, stack: buildStack, knoll: buildKnoll, pond: buildPond };

// Called once by poi.js registerPOIs, before anything is planned: claims the footprints, keeps the wild trees off them,
// lays the gorge's bridge deck (so she can walk it) and registers each feature to be built when she is near.
export function registerScenery(g) {
  g.scenery = { features: [], list: T.SCENERY };
  for (const f of T.SCENERY) {
    for (const q of f.foot) { g.claims.push({ x: q.x, z: q.z, r: q.r, scenery: f.id }); g.world.chunks.reserve(q.x, q.z, q.r); }
    if (f.bridge && !f.deck) {
      const Lb = f.hw + f.wall + 2.4, top = f.rim(0), sag = .75;
      f.deck = T.addDeck({ x: f.x, z: f.z, hw: 1.0, hd: Lb, rot: f.ry, y: (lz) => top - sag * (1 - (lz / Lb) * (lz / Lb)) + .08 });
    }
    const wf = g.world.addFeature({ id: 'scenery_' + f.id, x: f.x, z: f.z, r: Math.max(190, f.R + 150), build: () => BUILD[f.kind](g, f) });
    g.scenery.features.push(wf);
  }
}
