// Monsters' ranged attacks: arrows, thrown spears, feather volleys, lobbed rocks and boulders, venom and slow
// homing wisps. Every shot is readable before it lands: a straight shot paints a red lane on the ground during the
// shooter's wind-up and then flies down the lane it showed (step out of it, roll through it, or raise the shield
// toward the shooter); a lobbed shot paints a red circle where it will land, and the circle fills as it falls.
import * as THREE from './three.module.min.js';
import { box, ball, cone } from './models.js';
import { audio } from './audio.js';
import { addOutline } from './render.js';
import { pxify } from './pxfx.js';
import { TeleLayer, LOOKS, SHAPE } from './telegraph.js'; // telegraph (Roy 20.11): every red warning is a decal of one layer, one draw

const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const tmp = new THREE.Vector3();
const OPT = { noShadow: true }, GLOW = { basic: true, noShadow: true };

// what each kind of shot looks like and how it travels
// round 33 (graphics stage 9): every shot in the new palette (pxart.js PAL tones: wood and leather, steel, bone, gold),
// built a little rounder, and finished like V's kit: fletching and a nock on the arrow, a bound socket on the spear, a
// knuckle on the bone. A glowing shot's light steps in tones (pxfx.js) and every shot wears the ink outline the
// characters wear (render.js addOutline), so it reads against any ground from the high camera
export const SHOTS = {
  arrow: { speed: 27, r: .45, life: 1.2, snd: 'proj_bow', mesh: (p) => { box(p, .05, .05, .9, '#6e4a30', 0, 0, 0, OPT); cone(p, .07, .2, '#a6a9b0', 0, 0, .5, 4, OPT).rotation.x = Math.PI / 2; box(p, .03, .03, .06, '#dcdcd8', 0, 0, .38, OPT); box(p, .16, .02, .2, '#e6e0c4', 0, 0, -.38, OPT); box(p, .02, .16, .2, '#c8323c', 0, 0, -.38, OPT); box(p, .06, .06, .05, '#33201f', 0, 0, -.46, OPT); } },
  spear: { speed: 23, r: .55, life: 1.3, snd: 'proj_throw', mesh: (p) => { box(p, .07, .07, 1.5, '#93693e', 0, 0, 0, OPT); cone(p, .1, .32, '#dcdcd8', 0, 0, .86, 4, OPT).rotation.x = Math.PI / 2; box(p, .1, .1, .12, '#c88a30', 0, 0, .66, OPT); box(p, .09, .09, .05, '#4f3326', 0, 0, .2, OPT); box(p, .09, .09, .1, '#40444f', 0, 0, -.72, OPT); } },
  bone: { speed: 21, r: .5, life: 1.3, snd: 'proj_throw', spin: 14, mesh: (p) => { box(p, .1, .1, .7, '#e6e0c4', 0, 0, 0, OPT); for (const z of [.36, -.36]) { ball(p, .1, '#fff9de', .05, 0, z, 0, OPT); ball(p, .1, '#c7c7c7', -.05, 0, z, 0, OPT); } } },
  feather: { speed: 20, r: .4, life: 1.1, snd: 'proj_throw', mesh: (p) => { box(p, .14, .03, .55, '#94509a', 0, 0, 0, OPT); box(p, .08, .035, .4, '#b48cff', .03, .005, .05, OPT); box(p, .05, .04, .6, '#e8b84a', 0, .02, 0, OPT); } },
  sting: { speed: 19, r: .45, life: 1.2, snd: 'boss_spit', glow: '#a0e040', mesh: (p) => { ball(p, .16, '#a0e040', 0, 0, 0, 1, GLOW); ball(p, .09, '#e8ffb0', 0, 0, .1, 0, GLOW); } },
  // round 23 (Roy: the white ball "should follow you one second and then disappear; it reaches too far"): a homing shot
  // lives only for its homing second (homeFor), then melts away where it is; its shooter only looses it within that reach
  wisp: { speed: 6.5, r: .55, life: 4.5, snd: 'proj_cast', homing: 1.5, homeFor: 1, glow: '#9fe8ff', mesh: (p) => { ball(p, .22, '#9fe8ff', 0, 0, 0, 1, GLOW); ball(p, .12, '#ffffff', 0, 0, 0, 0, GLOW); } },
  rock: { lob: true, flight: .95, aoe: 1.5, arc: 4, snd: 'proj_throw', land: 'rock_land', mesh: (p) => { ball(p, .28, '#8a7b62', 0, 0, 0, 0, OPT); ball(p, .12, '#6a5a48', .16, .12, .06, 0, OPT); } },
  boulder: { lob: true, flight: 1.25, aoe: 2.6, arc: 7, heavy: true, snd: 'proj_throw', land: 'rock_land', mesh: (p) => { ball(p, .6, '#9a8a70', 0, 0, 0, 1, OPT); ball(p, .35, '#7a6a52', .3, .25, .1, 0, OPT); ball(p, .22, '#5d567a', -.32, -.28, .12, 0, OPT); } },
  venom: { lob: true, flight: .8, aoe: 1.4, arc: 3, snd: 'boss_spit', land: 'venom_splash', glow: '#8fe05a', mesh: (p) => { ball(p, .25, '#8fe05a', 0, 0, 0, 1, GLOW); ball(p, .1, '#e8ffb0', .1, .12, .06, 0, GLOW); } },
  // round 22: the new kinds' shots. snare: [how much it slows her, for how long, the colour of the motes at her feet]
  web: { speed: 15, r: .6, life: 1.2, snd: 'boss_spit', snare: [.5, 2.2, '#f0f0e8'], mesh: (p) => { ball(p, .2, '#f4f2ea', 0, 0, 0, 0, OPT); for (let i = 0; i < 4; i++) box(p, .5, .02, .02, '#e8e6dc', 0, 0, 0, OPT).rotation.y = i * .8; } },
  icicle: { speed: 22, r: .42, life: 1.2, snd: 'proj_throw', glow: '#cfefff', mesh: (p) => { cone(p, .09, .7, '#dff6ff', 0, 0, .1, 4, GLOW).rotation.x = Math.PI / 2; cone(p, .05, .3, '#ffffff', .02, .02, .2, 4, GLOW).rotation.x = Math.PI / 2; } },
  // the Boread's snowball (frost): the same one second on her, then gone
  frost: { speed: 13, r: .55, life: 1.6, snd: 'proj_cast', homing: 1.2, homeFor: 1, glow: '#9fdcff', snare: [.45, 2, '#cfefff'], mesh: (p) => { ball(p, .22, '#bfe8ff', 0, 0, 0, 1, GLOW); for (const a of [0, 1.05, 2.1]) box(p, .5, .04, .04, '#ffffff', 0, 0, 0, GLOW).rotation.y = a; } },
  song: { speed: 11, r: 1, life: 1.6, snd: 'proj_cast', glow: '#ffb0e8', snare: [.55, 2.4, '#ffc8f0'], mesh: (p) => { for (let i = 0; i < 3; i++) { const m = cone(p, .5 - i * .1, .06, '#ffb0e8', 0, 0, -i * .25, 10, GLOW); m.rotation.x = Math.PI / 2; } } },
  spark: { speed: 25, r: .4, life: 1, snd: 'proj_cast', glow: '#ffb84a', mesh: (p) => { ball(p, .14, '#ffd27a', 0, 0, 0, 0, GLOW); box(p, .05, .05, .45, '#ff8a2a', 0, 0, -.2, GLOW); } },
  hex: { speed: 12, r: .55, life: 2.2, snd: 'proj_cast', glow: '#c9a0ff', homing: 1.2, homeFor: 1, mesh: (p) => { ball(p, .2, '#b48cff', 0, 0, 0, 1, GLOW); box(p, .3, .3, .02, '#f0e0ff', 0, 0, 0, GLOW).rotation.z = .78; } },
  riddle: { speed: 15, r: .5, life: 1.6, snd: 'proj_cast', glow: '#ffe08a', mesh: (p) => { box(p, .34, .34, .04, '#ffe08a', 0, 0, 0, GLOW).rotation.z = .78; box(p, .2, .2, .05, '#7a4a10', 0, 0, 0, GLOW).rotation.z = .78; } },
  bronze: { speed: 24, r: .38, life: 1.1, snd: 'proj_throw', mesh: (p) => { box(p, .16, .03, .6, '#c88a30', 0, 0, 0, OPT); box(p, .04, .05, .62, '#fff0a0', 0, .02, 0, OPT); } },
  spore: { lob: true, flight: 1, aoe: 1.6, arc: 3.5, snd: 'boss_spit', land: 'venom_splash', glow: '#f0c0ff', snare: [.5, 2.2, '#f0c0ff'], mesh: (p) => { ball(p, .26, '#e8b0f0', 0, 0, 0, 1, GLOW); ball(p, .12, '#ffffff', .1, .1, 0, 0, GLOW); } },
  ink: { lob: true, flight: .85, aoe: 1.7, arc: 2.8, snd: 'boss_spit', land: 'splash', snare: [.45, 2, '#3a3050'], mesh: (p) => { ball(p, .28, '#1a1424', 0, 0, 0, 1, OPT); ball(p, .08, '#5d567a', .12, .14, .08, 0, OPT); } },
  brine: { lob: true, flight: .9, aoe: 1.5, arc: 3.4, snd: 'proj_cast', land: 'splash', glow: '#7fd8f0', mesh: (p) => { ball(p, .26, '#5ac0e8', 0, 0, 0, 1, GLOW); ball(p, .13, '#e8fbff', 0, .05, 0, 0, GLOW); } },
  ember: { lob: true, flight: .85, aoe: 1.5, arc: 3, snd: 'skill_fireball', land: 'fire_boom', glow: '#ff7a2a', mesh: (p) => { ball(p, .24, '#ff6a1a', 0, 0, 0, 1, GLOW); ball(p, .12, '#ffe08a', 0, 0, 0, 0, GLOW); } },
  tongue: { speed: 20, r: .5, life: .45, snd: 'boss_spit', snare: [.5, 1.6, '#ff9ab0'], mesh: (p) => { ball(p, .16, '#e86a8a', 0, 0, 0, 0, OPT); box(p, .08, .05, .9, '#d85a7a', 0, 0, -.45, OPT); } },
  roots: { speed: 14, r: .6, life: 1.1, snd: 'rock_land', snare: [.55, 2.2, '#8fe05a'], mesh: (p) => { for (let i = 0; i < 3; i++) cone(p, .1, .5, '#4f3326', (i - 1) * .15, .1, 0, 4, OPT).rotation.x = -.4; } },
};
// (round 33) a shot's look, once it is built: a glowing part's flat colour becomes the stepped light (one patched twin per
// colour, kept), and the whole shot takes the ink outline
const PXGLOW = new Map();
function finishShot(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material?.isMeshBasicMaterial) return;
    let m = PXGLOW.get(o.material);
    if (!m) { m = pxify(o.material.clone()); PXGLOW.set(o.material, m); }
    o.material = m;
  });
  return addOutline(root);
}

// how far a straight shot can carry: a homing one only as far as it flies in its homing second (it is gone after it)
export const shotReach = (kind) => { const S = SHOTS[kind]; if (!S || S.lob) return Infinity; return S.speed * (S.homing ? (S.homeFor ?? 1) : S.life) + (S.r || 0); };
// round 43 (Roy: "some monsters' projectiles fly way too far", the bronze birds around level 25): a shot flies no further than
// its shooter's attack range (the farthest it looses from) and a little over: min(how far the kind can carry, range x REACH_K
// + REACH_PAD m). It shrinks away over the last REACH_FADE m of that (Projectiles.update), never just vanishes. The shooter
// passes it as fire(..., { reach }); online it rides along with the shot to every page (authority.js)
export const REACH_K = 1.15, REACH_PAD = 1, REACH_FADE = 2.5;
export const capReach = (range, kind) => Math.min(shotReach(kind), range > 0 ? range * REACH_K + REACH_PAD : Infinity);

// the red shapes are laid over the ground, never a flat sheet at the attacker's feet: a lane up a slope or a circle on a
// hillside stays whole instead of vanishing into the hill halfway (Roy: "looks like a bug, cut off in the middle").
// Owner: a little more see-through than before (round 15).
// round 23 (Roy: "make the hit areas 20% more see-through"): every enemy telegraph's opacity, wherever it is drawn
// (here, boss.js, isle_foes.js, knights.js, online/jobs/masterboss.js), is multiplied by TELE_K
// round 43 (Roy: "the telegraphing is too harsh on the eye: 80% of its opacity"): TELE_ALPHA, once more on all of them (fill,
// rim, the growing core, pulses and flashes), and on the warnings drawn outside TELE_K too (bestiary.js windup glint,
// online/dungeons deep.js rings, deeprealm.js cracks, kabeiroi.js channel warning). Colours and timings unchanged
export const TELE_ALPHA = .8;
export const TELE_K = .8 * TELE_ALPHA;
// perf158 (Roy 14.11: "15-20 FPS ... in COMBAT"): every telegraph made new materials and disposed them when it ended; in a
// fight that is several a frame, each a new material for three to set up (and, when the last one went, its shader program
// dropped and compiled again). A finished telegraph's materials now go back to a pool and the next telegraph takes them,
// its opacity set afresh: the same materials, the same look. (vc: the lane's per-vertex alpha; the circle and cone have none)
const TPOOL = { true: [], false: [] };
// telegraph (Roy 20.11, js/telegraph.js): circle / cone / lane draw as decals of the one telegraph layer (one draw call for all of
// them, pixel-art reds, a look each: o.look, LOOKS); ?teleold=1 draws them as the meshes below did (comparison, tests)
export const TELE_OLD = /[?&]teleold=1\b/.test(globalThis.location?.search || '');
const lookOf = (o, d) => LOOKS[o?.look] || LOOKS[d];
const TELE = (op = .2, vc = true) => {
  const m = TPOOL[vc].pop(); if (m) { m.userData.teleFree = false; m.opacity = op * TELE_K; return m; }
  return new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: op * TELE_K, depthWrite: false, fog: false, vertexColors: vc, side: THREE.DoubleSide });
};
const TDEAD = new THREE.MeshBasicMaterial(); // (a finished telegraph's meshes wear this: a late set() on it touches no pooled material)
const teleFree = (m) => { if (m === TDEAD || m.userData.teleFree) return; const P = TPOOL[!!m.vertexColors]; if (P.length < 96) { m.userData.teleFree = true; P.push(m); } else m.dispose(); };
const LIFT = .1, STEP = 1; // height over the ground; how often a lane samples the ground along its length
// a strip of n rows along +z, two vertices a row (left, right), each with an alpha (a shot's lane fades out at its far end)
function strip(n) {
  const geo = new THREE.BufferGeometry(), idx = [];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((n + 1) * 8).fill(1), 4));
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx); return geo;
}

export class Projectiles {
  constructor(g) { this.g = g; this.list = []; this.teles = new Set(); this.layer = TELE_OLD ? null : new TeleLayer(g, TELE_K); }
  // telegraph (Roy 20.11): any decal of the layer (js/telegraph.js add: shape, x, z, a, P, Q, pat, fill, appear). The handle:
  // set(k) (k >= 1.5: strike), move(x, z, a), param(i, v), strike(), kill(). Tracked in this.teles until its slot is free
  deco(spec) {
    if (!this.layer) return this.decoOld(spec);
    const T = this.layer.add(spec); if (!T.alive) return T;
    const kill = T.kill, strike = T.strike; this.teles.add(T);
    T.kill = () => { kill.call(T); this.teles.delete(T); }; T.strike = () => { strike.call(T); this.teles.delete(T); };
    return T;
  }
  // (?teleold=1: a new shape drawn the old way, as near as the three old shapes go)
  decoOld(o) {
    const s = typeof o.shape === 'number' ? o.shape : SHAPE[o.shape] ?? 0, P = o.P || [];
    const T = s === SHAPE.cone ? this.cone(o.x, o.z, o.a || 0, P[0], P[1]) : s === SHAPE.lane ? this.lane(o.x, o.z, o.a || 0, P[0], P[1], { end: 'cap' })
      : this.circle(o.x, o.z, s === SHAPE.ring || s === SHAPE.arc ? P[1] : s === SHAPE.poly ? P[1] : s === SHAPE.cross ? P[0] : s === SHAPE.steps ? 1 : P[0] || 1);
    T.param = () => {}; T.sync = () => {}; T.strike = () => T.kill(); return T;
  }
  // A red lane on the ground from (x, z) along angle a, len long and w wide: the whole reach shows at once, outlined,
  // and a brighter core widens down its full length as the attacker winds up (never a bar that stops halfway). o.end: 'cap' (a charge that stops right there:
  // a bar across the end) or 'fade' (a shot that flies on: the lane fades out). o.fan: angle offsets, one lane each
  // (a volley of feathers spreads, so each gets its own).
  lane(x, z, a, len, w = .8, o = {}) {
    if (this.layer) { // telegraph: one lane, or a fan of them (a volley), as one decal; a charge's chevrons, a shot's feathers
      const fan = o.fan, n = Math.min(8, fan?.length || 1), cap = o.end === 'cap', L = lookOf(o, cap ? 'charge' : 'shot');
      const spread = n > 1 ? (fan[n - 1] - fan[0]) / (n - 1) : 0;
      return this.deco(n > 1 ? { shape: 'multi', x, z, a: a + (fan[0] + fan[n - 1]) / 2, P: [n, len, w, 0], Q: [spread, 0, 0, cap ? 0 : 1], ...L }
        : { shape: 'lane', x, z, a, P: [len, w, 0, 0], Q: [0, 0, 0, cap ? 0 : 1], ...L });
    }
    const g = this.g, grp = new THREE.Group(), fan = o.fan || [0], cap = o.end === 'cap', n = Math.max(2, Math.ceil(len / STEP));
    const fadeAt = cap ? len : Math.max(len * .6, len - 4); // where the fade-out starts
    const legs = fan.map((da) => {
      const sub = new THREE.Group(); sub.rotation.y = da; grp.add(sub);
      const mk = (op) => { const m = new THREE.Mesh(strip(n), TELE(op)); m.renderOrder = 5; sub.add(m); return m; };
      return { da, hl: new Float32Array(n + 1), hr: new Float32Array(n + 1), fill: mk(.08), grow: mk(.26), eL: mk(.38), eR: mk(.38), end: cap ? mk(.45) : null };
    });
    let y0 = 0, k = 0, px = NaN, pz = NaN, pa = NaN;
    // height of the ground under the lane's local point (u across, v along), relative to its start
    const hAt = (L, u, v) => { const f = Math.min(n, Math.max(0, v / len * n)), j = Math.min(n - 1, Math.floor(f)), t = f - j, l = L.hl[j] + (L.hl[j + 1] - L.hl[j]) * t, r = L.hr[j] + (L.hr[j + 1] - L.hr[j]) * t; return l + (r - l) * Math.min(1, Math.max(0, u / w + .5)); };
    // rows from v0 to v1, from u0 to u1 across, alpha fading past fadeAt
    const lay = (L, m, u0, u1, v0, v1) => {
      const P = m.geometry.attributes.position, C = m.geometry.attributes.color;
      for (let i = 0; i <= n; i++) {
        const v = v0 + (v1 - v0) * i / n, al = cap ? 1 : Math.max(0, Math.min(1, (len - v) / Math.max(.01, len - fadeAt)));
        P.setXYZ(i * 2, u0, hAt(L, u0, v), v); P.setXYZ(i * 2 + 1, u1, hAt(L, u1, v), v); C.setW(i * 2, al); C.setW(i * 2 + 1, al);
      }
      P.needsUpdate = C.needsUpdate = true; m.geometry.computeBoundingSphere();
    };
    const layGrow = () => { const hw = Math.max(.01, w * .36 * k); for (const L of legs) lay(L, L.grow, -hw, hw, 0, len); };
    const place = (x2, z2, a2) => {
      if (Math.abs(x2 - px) + Math.abs(z2 - pz) < .02 && Math.abs(a2 - pa) < .002) return;
      px = x2; pz = z2; pa = a2; y0 = g.world.ground(x2, z2);
      grp.position.set(x2, y0 + LIFT, z2); grp.rotation.y = a2;
      for (const L of legs) {
        const b = a2 + L.da, fx = Math.sin(b), fz = Math.cos(b), sx = Math.cos(b), sz = -Math.sin(b); // along, and across (local +x)
        for (let j = 0; j <= n; j++) {
          const v = len * j / n, cx = x2 + fx * v, cz = z2 + fz * v;
          L.hl[j] = g.world.ground(cx - sx * w / 2, cz - sz * w / 2) - y0; L.hr[j] = g.world.ground(cx + sx * w / 2, cz + sz * w / 2) - y0;
        }
        lay(L, L.fill, -w / 2, w / 2, 0, len); lay(L, L.eL, -w / 2, -w / 2 + .12, 0, len); lay(L, L.eR, w / 2 - .12, w / 2, 0, len);
        if (L.end) lay(L, L.end, -w / 2, w / 2, len - .16, len);
      }
      layGrow();
    };
    place(x, z, a); g.scene.add(grp);
    const T = {
      set: (kk) => { k = Math.max(0, Math.min(1, kk)); layGrow(); for (const L of legs) L.fill.material.opacity = (.06 + k * .08) * TELE_K; },
      move: (x2, z2, a2) => place(x2, z2, a2),
      kill: () => { grp.removeFromParent(); grp.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); teleFree(m.material); m.material = TDEAD; } }); this.teles.delete(T); },
    };
    this.teles.add(T); return T;
  }
  // a red circle on the ground (a pounce's landing, a lobbed rock's splash): a rim, and a disc that grows as it comes;
  // tilted to the slope it lies on and raised over any hump, so no part of it sinks into the hill
  circle(x, z, r, o) {
    if (this.layer) return this.deco({ shape: 'circle', x, z, a: 0, P: [r, 0, 0, 0], ...lookOf(o, 'plain') });
    const g = this.g, grp = new THREE.Group(), G = g.world, y0 = G.ground(x, z);
    const e = G.ground(x + r, z), wv = G.ground(x - r, z), s = G.ground(x, z + r), nn = G.ground(x, z - r);
    const up = Math.max(0, (e + wv) / 2 - y0, (s + nn) / 2 - y0);
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-(e - wv) / (2 * r), 1, -(s - nn) / (2 * r)).normalize());
    const mk = (geo, op) => { const m = new THREE.Mesh(geo, TELE(op, false)); m.rotation.x = -Math.PI / 2; m.renderOrder = 5; grp.add(m); return m; };
    const edge = mk(new THREE.RingGeometry(r * .92, r, 32), .5), fill = mk(new THREE.CircleGeometry(r, 32), .08), grow = mk(new THREE.CircleGeometry(r, 32), .22);
    grp.position.set(x, y0 + up + LIFT, z); g.scene.add(grp);
    const T = { set: (k) => { grow.scale.setScalar(Math.max(.01, k)); fill.material.opacity = (.06 + k * .08) * TELE_K; }, kill: () => { grp.removeFromParent(); for (const m of [edge, fill, grow]) { m.geometry.dispose(); teleFree(m.material); m.material = TDEAD; } this.teles.delete(T); } };
    this.teles.add(T); return T;
  }
  // a red cone on the ground from (x, z) along angle a, len long, half-angle half (a breath, a gaze): a rim and a fill that
  // grows out from the mouth as it comes. move(x, z, a) turns it with the monster while it still aims
  cone(x, z, a, len, half, o) {
    if (this.layer) return this.deco({ shape: 'cone', x, z, a, P: [len, half, 0, 0], ...lookOf(o, 'plain'), appear: o?.look ? lookOf(o).appear : 'sweep' });
    // round 23 (Roy: "the cyclopes sometimes don't show their hit area"): this was a flat sheet at the height of the
    // monster's feet, so on a hillside its uphill half sank into the slope and was gone (scrub and rock, where cyclopes
    // live). Like the lane, it now lies over the ground: every vertex sits LIFT over the ground under it.
    const g = this.g, G = g.world, grp = new THREE.Group(), n = Math.max(3, Math.ceil(len / STEP)), SEG = 16;
    const fan = (rings, seg) => {
      const geo = new THREE.BufferGeometry(), idx = [];
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((rings + 1) * (seg + 1) * 3), 3));
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
      geo.setIndex(idx); geo.userData.rs = [rings, seg]; return geo;
    };
    const mk = (geo, op) => { const m = new THREE.Mesh(geo, TELE(op, false)); m.renderOrder = 5; m.frustumCulled = false; grp.add(m); return m; };
    const fill = mk(fan(n, SEG), .08), grow = mk(fan(n, SEG), .22), edge = mk(fan(1, SEG), .5), sides = [mk(fan(n, 1), .45), mk(fan(n, 1), .45)];
    let px = NaN, pz = NaN, pa = NaN, y0 = 0, k = 0;
    // (r, t) in the cone's own frame (t: angle off its axis) -> local x, height over the ground there, local z
    const lay = (m, rOf, tOf) => {
      const [rings, seg] = m.geometry.userData.rs, P = m.geometry.attributes.position, c = Math.cos(pa), sn = Math.sin(pa);
      for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
        const r = rOf(j / rings), t = tOf(i / seg, r), lx = Math.sin(t) * r, lz = Math.cos(t) * r;
        P.setXYZ(j * (seg + 1) + i, lx, G.ground(px + lx * c + lz * sn, pz - lx * sn + lz * c) - y0, lz);
      }
      P.needsUpdate = true;
    };
    const span = (u) => -half + 2 * half * u;
    const layGrow = () => lay(grow, (v) => v * len * Math.max(.01, k), span);
    const T = {
      move: (x2, z2, a2) => {
        if (Math.abs(x2 - px) + Math.abs(z2 - pz) < .02 && Math.abs(a2 - pa) < .002) return;
        px = x2; pz = z2; pa = a2; y0 = G.ground(x2, z2); grp.position.set(x2, y0 + LIFT, z2); grp.rotation.y = a2;
        lay(fill, (v) => v * len, span); lay(edge, (v) => len * (.93 + .07 * v), span); layGrow();
        sides.forEach((m, si) => lay(m, (v) => v * len, (u, r) => (si ? 1 : -1) * (half - u * Math.min(half, .12 / Math.max(.3, r)))));
      },
      set: (kk) => { k = kk; layGrow(); fill.material.opacity = (.06 + k * .08) * TELE_K; },
      kill: () => { grp.removeFromParent(); grp.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); teleFree(m.material); m.material = TDEAD; } }); this.teles.delete(T); },
    };
    g.scene.add(grp); T.move(x, z, a); this.teles.add(T); return T;
  }
  // fire a shot of `kind` from (x, y, z) toward point `to` ({x, z}); dmg already scaled for the shooter
  fire(kind, from, to, dmg, o = {}) {
    const g = this.g, S = SHOTS[kind]; if (!S) return;
    const root = new THREE.Group(); S.mesh(root); finishShot(root); root.position.copy(from); g.scene.add(root);
    const a = Math.atan2(to.x - from.x, to.z - from.z);
    const P = { kind, S, root, dmg, from: from.clone(), t: 0, realm: g.world.realm, heavy: !!(S.heavy || o.heavy), src: o.src || from.clone(), cat: o.cat };
    if (S.lob) {
      const ty = g.world.ground(to.x, to.z);
      P.to = new THREE.Vector3(to.x, ty, to.z); P.tele = this.circle(to.x, to.z, S.aoe); P.dur = S.flight * (o.flightMul || 1);
    } else {
      P.a = a + (o.spread || 0); P.vel = new THREE.Vector3(Math.sin(P.a) * S.speed, 0, Math.cos(P.a) * S.speed); root.rotation.y = P.a;
      P.maxD = Math.min(shotReach(kind), o.reach > 0 ? o.reach : Infinity); P.dist = 0; // round 43: how far it may fly (capReach)
    }
    sfx(S.snd, 'swing', { vol: Math.max(.2, 1 - (g.player ? from.distanceTo(g.player.pos) : 0) / 32) });
    this.list.push(P);
    return P;
  }
  update(dt) {
    const g = this.g, p = g.player;
    this.layer?.update(dt);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const P = this.list[i], S = P.S; P.t += dt;
      if (P.realm !== g.world.realm) { this.kill(i); continue; }
      if (S.lob) {
        const k = Math.min(1, P.t / P.dur); P.tele.set(k);
        P.root.position.lerpVectors(P.from, P.to, k); P.root.position.y += Math.sin(k * Math.PI) * S.arc;
        P.root.rotation.x += dt * 8; P.root.rotation.z += dt * 5;
        if (S.glow && Math.random() < .5) g.fx.spawn(P.root.position, 1, { color: S.glow, speed: .4, life: .35, gravity: 2, size: .1 });
        if (k >= 1) {
          sfx(S.land, 'hit', { vol: Math.max(.25, 1 - (p ? P.to.distanceTo(p.pos) : 0) / 30) });
          g.fx.spawn(tmp.copy(P.to).setY(P.to.y + .3), S.heavy ? 22 : 12, { colors: S.glow ? [S.glow, '#ffffff'] : ['#8a7b62', '#b0a080', '#5a4a3a'], speed: S.heavy ? 6 : 4, life: .55, gravity: 10 });
          if (S.heavy && p && P.to.distanceTo(p.pos) < 12) g.shake(.35);
          if (p && !p.dead && Math.hypot(p.pos.x - P.to.x, p.pos.z - P.to.z) < S.aoe + p.radius * .5 && p.damage(P.dmg, P.src, { heavy: P.heavy, ranged: true, ground: true, cat: P.cat }) === true && S.snare) p.slowBy?.(...S.snare);
          this.kill(i);
        }
        continue;
      }
      // straight shots (the wisp turns toward her, slowly enough to outrun, for its first second only: round 22 (Roy): "it
      // follows you one second and no more"; was 2 s. Round 23: and then it is gone, it no longer flies on)
      const hl = S.homing ? (S.homeFor ?? 1) : 0;
      if (hl && P.t > hl - .2) P.root.scale.setScalar(Math.max(.05, (hl - P.t) / .2)); // it shrinks away in its last fifth of a second
      if (hl && P.t >= hl) { g.fx.spawn(P.root.position, 7, { colors: [S.glow || '#ffffff', '#ffffff'], speed: 1.6, life: .4, gravity: -1, size: .1 }); this.kill(i); continue; }
      if (S.homing && P.t < hl && p && !p.dead) {
        const want = Math.atan2(p.pos.x - P.root.position.x, p.pos.z - P.root.position.z);
        let d = want - P.a; d = Math.atan2(Math.sin(d), Math.cos(d));
        P.a += Math.max(-S.homing * dt, Math.min(S.homing * dt, d)); P.vel.set(Math.sin(P.a) * S.speed, 0, Math.cos(P.a) * S.speed);
      }
      P.root.position.addScaledVector(P.vel, dt); P.dist += S.speed * dt;
      // round 43: at the end of its reach it shrinks away over REACH_FADE m and is gone in a wisp of dust (never a sudden vanish)
      const left = P.maxD - P.dist, fade = Math.min(REACH_FADE, P.maxD * .25);
      if (left < fade && !(hl && P.t > hl - .2)) P.root.scale.setScalar(Math.max(.05, left / fade));
      if (left <= 0) { g.fx.spawn(P.root.position, 4, { colors: [S.glow || '#c8b890', '#ffffff'], speed: 1.4, life: .3, gravity: 0, size: .08 }); this.kill(i); continue; }
      P.root.rotation.y = P.a; if (S.spin) P.root.rotation.x += dt * S.spin;
      const pos = P.root.position, gy = g.world.ground(pos.x, pos.z);
      pos.y += (gy + 1.1 - pos.y) * Math.min(1, dt * (S.homing ? 3 : 2.5)); // shots from on high drop to chest height
      if (S.glow && Math.random() < .6) g.fx.spawn(pos, 1, { color: S.glow, speed: .3, life: .3, gravity: 0, size: .09 });
      if (p && !p.dead && Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < S.r + p.radius && Math.abs(pos.y - (p.pos.y + 1)) < 1.5) {
        const r = p.damage(P.dmg, P.src, { heavy: P.heavy, ranged: true, cat: P.cat });
        if (r === false && p.inv > 0) continue; // rolled through it: the shot flies on
        // round 43: inside her hit immunity (entities.js HIT_IFRAMES) it does nothing: a pale poof, no blood, no thud
        if (r === false && p.immune?.()) { g.fx.spawn(pos, 5, { colors: ['#ffffff', '#cfd8e0'], speed: 1.8, life: .28, gravity: 0, size: .09 }); this.kill(i); continue; }
        if (r === true && S.snare) p.slowBy?.(...S.snare);
        sfx('proj_hit', 'hit', { vol: .6 }); g.fx.spawn(pos, 6, { colors: r === 'blocked' ? ['#ffffff', '#ffd04a'] : ['#c8323c', '#ffffff'], speed: 3, life: .3 });
        this.kill(i); continue;
      }
      // round 22: a wall stops a shot (it never flies on through a house, a rock or a cave wall)
      const wall = P.t > .12 && (g.world.realm?.blocked ? g.world.realm.blocked(pos.x, pos.z) : g.world.collide.blocked(pos.x, pos.z, .05));
      if (P.t > S.life || pos.y < gy - .2 || wall) { g.fx.spawn(pos, 4, { colors: ['#8a7b62', '#c8b890'], speed: 2, life: .3, gravity: 4 }); this.kill(i); }
    }
  }
  kill(i) { const P = this.list[i]; P.tele?.kill(); P.root.removeFromParent(); this.list.splice(i, 1); }
  clear() { for (let i = this.list.length - 1; i >= 0; i--) this.kill(i); for (const T of [...this.teles]) T.kill(); this.layer?.clear(); }
}
