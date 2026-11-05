// SKILLS V2: the buffs' looks on the characters (brief 10.2). Twelve visual languages (catalog/common.js VIS), each its own
// shape and motion, never one aura recoloured: orbs that orbit, runes that turn, a shell, bands of plate, a ward ring at the
// feet, motes that rise, a reticle over the head, streaks of haste, flames of fury, shadow wisps, a ring of thorns, a crown.
//   * hosts: anything with pos {x,y,z} (the hero, a party member's rig, a foe); the look follows it every frame
//   * audiences: 'self' | 'party' | 'enemy', each with a quality 'full' | 'reduced' | 'off' and a budget of looks per host
//     (self 3, party 2, enemy 1) and a global cap (MAX_LIVE): past it the least important look waits
//   * pooled: a kind's meshes are built once and reused; nothing is created per frame; no lights (PERF: maxLights 0)
//   * smooth: a look fades in over FADE_IN and out over FADE_OUT when its buff ends (brief 10.2 "smooth fade-out")
//   * readable: drawn before the boss telegraphs (renderOrder), additive and thin, never covering the body
// Remote players and foes use the same API (sync with their own host): MIGRATION.md work package "network".
import * as THREE from '../three.module.min.js';
import { pxGlow, pxTag } from '../pxfx.js';
import { VIS } from './catalog/common.js';
import { VIS_COLOR } from './buffs.js';

export const FADE_IN = .25, FADE_OUT = .45, MAX_LIVE = 24, RENDER_ORDER = -2;
export const BUDGET = { self: 3, party: 2, enemy: 1 };
const PI2 = Math.PI * 2;
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());
const ball = () => geo('ball', () => new THREE.IcosahedronGeometry(1, 1));
const ring = () => geo('ring', () => new THREE.RingGeometry(.86, 1, 36));
const plane = () => geo('plane', () => new THREE.PlaneGeometry(1, 1));
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 5));
const band = () => geo('band', () => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true));
const dome = () => geo('dome', () => new THREE.SphereGeometry(1, 16, 8, 0, PI2, 0, Math.PI / 2));
const box = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));

// keep: the part holds its own colour (a white edge, a flame's hot core) when the look is tinted
function part(grp, g, color, op, additive = true, keep = false) {
  const m = pxGlow(color, op, additive), o = new THREE.Mesh(g, m);
  o.frustumCulled = false; o.renderOrder = RENDER_ORDER; o.userData.op = op; o.userData.tint = keep ? color : null; pxTag(o); grp.add(o); return o;
}
// each kind: build(grp, color) -> parts, and anim(parts, t, h) placing them for time t on a host of height h. `minor` marks the
// parts a 'reduced' look leaves out (half the pieces, the same language)
const KINDS = {
  orbit_orbs: { build: (g, c) => [0, 1, 2].map((i) => Object.assign(part(g, ball(), c, .85), { minor: i === 2 })),
    anim: (P, t, h) => P.forEach((o, i) => { const a = t * 2.2 + i * PI2 / 3; o.position.set(Math.cos(a) * .7, h * .55 + Math.sin(t * 3 + i) * .08, Math.sin(a) * .7); o.scale.setScalar(.09); }) },
  orbit_runes: { build: (g, c) => [0, 1, 2, 3].map((i) => Object.assign(part(g, plane(), c, .8), { minor: i % 2 === 1 })),
    anim: (P, t, h) => P.forEach((o, i) => { const a = -t * 1.1 + i * PI2 / 4; o.position.set(Math.cos(a) * .8, h * .45 + Math.sin(a) * .25, Math.sin(a) * .8); o.rotation.set(0, -a, Math.PI / 4); o.scale.setScalar(.2); }) },
  shell_dome: { build: (g, c) => [part(g, dome(), c, .22), Object.assign(part(g, ring(), '#ffffff', .4, true, true), { minor: true })],
    anim: (P, t, h) => { const s = h * .62 * (1 + Math.sin(t * 2.4) * .02); P[0].scale.set(s * 1.05, s * 1.3, s * 1.05); P[1].rotation.x = -Math.PI / 2; P[1].position.y = .05; P[1].scale.setScalar(s * 1.05); } },
  plate_bands: { build: (g, c) => [0, 1, 2].map((i) => Object.assign(part(g, band(), c, .5), { minor: i === 1 })),
    anim: (P, t, h) => P.forEach((o, i) => { o.position.y = h * (.3 + i * .22); o.rotation.y = (i % 2 ? -1 : 1) * t * 1.5; o.scale.set(.55 - i * .05, .07, .55 - i * .05); }) },
  ward_ring: { build: (g, c) => [part(g, ring(), c, .7), ...[0, 1, 2, 3, 4, 5].map((i) => Object.assign(part(g, box(), c, .7), { minor: i % 2 === 1 }))],
    anim: (P, t, h) => { P[0].rotation.x = -Math.PI / 2; P[0].position.y = .06; P[0].scale.setScalar(.95); for (let i = 1; i < P.length; i++) { const a = t * .6 + i * PI2 / 6; P[i].position.set(Math.cos(a) * .95, .18, Math.sin(a) * .95); P[i].scale.set(.05, .3 + Math.sin(t * 4 + i) * .05, .05); } } },
  rise_motes: { build: (g, c) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Object.assign(part(g, ball(), c, .8), { minor: i % 2 === 1 })),
    anim: (P, t, h) => P.forEach((o, i) => { const k = (t * .55 + i / P.length) % 1, a = i * 2.4 + t; o.position.set(Math.cos(a) * .5, k * h * 1.05, Math.sin(a) * .5); o.scale.setScalar(.05 * (1 - k * .6)); o.material.opacity = o.userData.op * o.userData.f * Math.sin(k * Math.PI); }) },
  reticle: { build: (g, c) => [part(g, ring(), c, .8), ...[0, 1, 2, 3].map((i) => Object.assign(part(g, ball(), c, .9), { minor: i % 2 === 1 }))], // (round sights: soft dots, no boxes, Roy)
    anim: (P, t, h) => { const y = h + .45, s = .22 + Math.sin(t * 5) * .02; P[0].position.y = y; P[0].scale.setScalar(s); P[0].rotation.z = t; for (let i = 1; i < 5; i++) { const a = t + i * Math.PI / 2; P[i].position.set(Math.cos(a) * s * 1.45, y + Math.sin(a) * s * 1.45, 0); P[i].scale.setScalar(.036 + Math.sin(t * 5 + i) * .006); } } },
  haste_streaks: { build: (g, c) => [0, 1, 2, 3].map((i) => Object.assign(part(g, plane(), c, .55), { minor: i % 2 === 1 })),
    anim: (P, t, h) => P.forEach((o, i) => { const a = i * PI2 / 4 + .4, k = (t * 2.6 + i * .25) % 1; o.position.set(Math.cos(a) * .45, h * (.15 + k * .5), Math.sin(a) * .45); o.rotation.y = -a; o.scale.set(.04, .5 * (1 - k), 1); }) },
  fury_flames: { build: (g, c) => [0, 1, 2, 3, 4].map((i) => Object.assign(part(g, cone(), i % 2 ? '#ffd27a' : c, .7, true, i % 2 === 1), { minor: i > 2 })),
    anim: (P, t, h) => P.forEach((o, i) => { const a = i * PI2 / 5 + t * .5, fl = .7 + Math.sin(t * 9 + i * 1.7) * .3; o.position.set(Math.cos(a) * .42, .22 * fl, Math.sin(a) * .42); o.scale.set(.1, .45 * fl, .1); }) },
  shadow_wisps: { build: (g, c) => [0, 1, 2, 3, 4].map((i) => Object.assign(part(g, ball(), c, .55, false), { minor: i > 2 })),
    anim: (P, t, h) => P.forEach((o, i) => { const a = t * .8 + i * 1.3; o.position.set(Math.cos(a) * .55, h * (.2 + ((t * .3 + i * .2) % 1) * .6), Math.sin(a * 1.3) * .55); o.scale.setScalar(.12 + Math.sin(t * 3 + i) * .03); }) },
  thorn_ring: { build: (g, c) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Object.assign(part(g, cone(), c, .75), { minor: i % 2 === 1 })),
    anim: (P, t, h) => P.forEach((o, i) => { const a = i * PI2 / 8 + t * .4; o.position.set(Math.cos(a) * .62, h * .45, Math.sin(a) * .62); o.rotation.set(0, -a, -Math.PI / 2); o.scale.set(.05, .22, .05); }) },
  halo_crown: { build: (g, c) => [part(g, ring(), c, .85), ...[0, 1, 2, 3, 4].map((i) => Object.assign(part(g, cone(), c, .8), { minor: i % 2 === 1 }))],
    anim: (P, t, h) => { const y = h + .22; P[0].rotation.x = -Math.PI / 2; P[0].position.y = y; P[0].scale.setScalar(.3); for (let i = 1; i < P.length; i++) { const a = i * PI2 / 5 + t * .5; P[i].position.set(Math.cos(a) * .3, y + .08, Math.sin(a) * .3); P[i].scale.set(.04, .14, .04); } } },
};
for (const k of VIS) if (!KINDS[k]) throw new Error('buffvfx.js: no look for ' + k);
export const KIND_NAMES = Object.keys(KINDS);

export function createBuffVfx(scene, { quality = { self: 'full', party: 'full', enemy: 'reduced' } } = {}) {
  const pool = new Map(), hosts = new Map(), Q = { ...quality };
  let live = 0, built = 0, clock = 0;
  function take(kind, color) {
    const free = pool.get(kind); let inst = free?.pop();
    if (!inst) { const grp = new THREE.Group(); grp.name = 'buffvfx:' + kind; inst = { kind, grp, parts: KINDS[kind].build(grp, VIS_COLOR[kind]) }; built++; }
    for (const p of inst.parts) p.material.color.set(p.userData.tint || color || VIS_COLOR[kind]);
    inst.grp.visible = true; scene.add(inst.grp); live++; return inst;
  }
  function give(inst) { scene.remove(inst.grp); inst.grp.visible = false; live--; (pool.get(inst.kind) || pool.set(inst.kind, []).get(inst.kind)).push(inst); }

  // the looks a host should wear now: entries [{ key, kind, color?, critical? }] in priority order (buffs.js collect order).
  // Looks not in the list fade out; past the audience's budget the rest wait (no pop-in fight: the order is stable)
  function sync(host, entries, audience = 'self') {
    if (!host) return;
    let h = hosts.get(host); if (!h) { h = { audience, looks: new Map() }; hosts.set(host, h); }
    h.audience = audience;
    const q = Q[audience] || 'off', cap = q === 'off' ? 0 : BUDGET[audience] ?? 1, want = new Map();
    const seenKinds = new Set();
    for (const e of entries || []) { if (!KINDS[e.kind] || seenKinds.has(e.kind)) continue; seenKinds.add(e.kind); if (want.size < cap) want.set(e.kind, e); }
    for (const [kind, L] of h.looks) if (!want.has(kind)) L.out = true;
    for (const [kind, e] of want) {
      const L = h.looks.get(kind);
      if (L) { L.out = false; continue; }
      if (live >= MAX_LIVE) continue; // the global cap: it waits for a free look
      h.looks.set(kind, { inst: take(kind, e.color), a: 0, out: false, t0: clock + Math.random() * 3 });
    }
  }
  function update(dt) {
    clock += dt;
    for (const [host, h] of hosts) {
      const gone = host.dead || !host.pos || host.removed;
      const reduced = Q[h.audience] === 'reduced', H = (host.T?.height || host.height || 1.8) * (host.baseScale || 1);
      for (const [kind, L] of h.looks) {
        if (gone) L.out = true;
        L.a = L.out ? Math.max(0, L.a - dt / FADE_OUT) : Math.min(1, L.a + dt / FADE_IN);
        if (L.out && L.a <= 0) { give(L.inst); h.looks.delete(kind); continue; }
        const { grp, parts } = L.inst, f = L.a * L.a * (3 - 2 * L.a); // smoothstep: no hard edge in or out
        if (host.pos) grp.position.set(host.pos.x, host.pos.y + (host.hop || 0), host.pos.z);
        for (const p of parts) { p.visible = !(reduced && p.minor); p.userData.f = f; p.material.opacity = p.userData.op * f * (reduced ? .7 : 1); }
        KINDS[kind].anim(parts, clock - L.t0 + 3, H);
      }
      if (!h.looks.size) hosts.delete(host); // (a host with nothing on it is forgotten; a later sync brings it back)
    }
  }
  const setQuality = (aud, q) => { Q[aud] = q; for (const [host, h] of hosts) if (h.audience === aud && q === 'off') for (const L of h.looks.values()) L.out = true; };
  const dropHost = (host) => { const h = hosts.get(host); if (h) for (const L of h.looks.values()) L.out = true; };
  function stats() {
    let meshes = 0, visible = 0; const kinds = {};
    for (const h of hosts.values()) for (const [k, L] of h.looks) { kinds[k] = (kinds[k] || 0) + 1; meshes += L.inst.parts.length; visible += L.inst.parts.filter((p) => p.visible).length; }
    return { live, built, pooled: [...pool.values()].reduce((s, a) => s + a.length, 0), hosts: hosts.size, meshes, visible, kinds };
  }
  function looksOf(host) { const h = hosts.get(host); return h ? [...h.looks].map(([kind, L]) => ({ kind, alpha: +L.a.toFixed(3), out: L.out })) : []; }
  function dispose() { for (const h of hosts.values()) for (const L of h.looks.values()) give(L.inst); hosts.clear(); }
  return { sync, update, setQuality, dropHost, stats, looksOf, dispose, quality: Q };
}
