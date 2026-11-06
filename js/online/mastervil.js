// BETA ONLINE, MOCKUPS ONLY (Roy 06.11: "every NPC who is a MASTER of a job (4 in all): it is a bit harsh that you just stuck
// them in the middle of nowhere. Make a real small village in a style of its own round each of them, with them in the middle
// of it, each in a different way: the archer by the targets, the warrior in a kind of arena, and so on; and real temples of
// their own, because they are MASTERS. Send me mockups and I will choose.")
// Phase 1: two or three concepts per master, built for real in the engine on the master's own hall site, behind a dev flag
// only: ?mode=online&play=1&mastervil=<job>:<A|B|C> (job: warrior, archer, rogue, mage). main.js imports this module only when
// that flag is in the address; nothing of it runs in normal play, and the live halls (jobplaces.js) are not changed.
//   what it does  the chosen hall's own build (jobplaces.js buildHall) is swapped for the concept's, the land under it is made
//                 flat a little wider (before the land streams), the hall's people stand where the concept puts them, and the
//                 master is posed the concept's way (on a throne, at the shooting line, on a ledge, kneeling at an altar...)
//   not done yet  colliders are only the props' own; no map/minimap change, no server positions, no paths for the people
//                 (that is phase 2, once Roy has chosen)
// g.masterVil.view(job, close) gives the screenshot harness a camera focus for the concept's overview / close shot.
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import * as PR from '../props.js';
import { animateRig, box, cyl, tcyl, ball, cone } from '../models.js';
import { animateCritter, makeDog, makeDeer } from '../bestiary.js';
import { makeGuard, makeVillager, makeAres, makeAthena, makeApollo, makeArtemis, makeHermes, makeHecate, makeTemplePriest } from '../cast.js';
import { PEOPLE, makeDummy, recolor } from './jobcast.js';

const TAU = Math.PI * 2, PI = Math.PI, VIEW = PI / 4; // the game camera's yaw: a concept is laid out in screen terms (+x right, +z toward the camera)
const HALL_OF = { warrior: 'marathon', archer: 'grove', rogue: 'den', mage: 'hecate' };
const MASTER = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus', mage: 'circe' };

// ------------------------------------------------------------------------------------------- the build kit
function kit(g, h) {
  const root = new THREE.Group(), stat = new THREE.Group(), lay = new THREE.Group(); root.name = 'mastervil_' + h.id;
  root.add(lay); lay.add(stat); lay.position.set(h.x, 0, h.z); lay.rotation.y = VIEW;
  const R = PR.rng(h.id.length * 11 + 5), live = [], rigs = [], fires = [], lamps = [], cols = [];
  const c = Math.cos(VIEW), s = Math.sin(VIEW);
  const W = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c }); // the layout's x/z to the world's
  const gy = (lx, lz) => { const w = W(lx, lz); return g.world.ground(w.x, w.z); };
  const K = {
    R, W, gy, root, lay, stat, rigs, lamps, cols,
    put(p, lx, lz, ry = 0, sc = 1, o = {}) {
      if (!p) return null; const r = p.root || p; r.position.set(lx, (o.y ?? gy(lx, lz)) + (o.dy || 0), lz); r.rotation.y = ry; r.scale.multiplyScalar(sc);
      ((p.update || o.dyn) ? lay : stat).add(r); r.updateMatrix();
      if (p.colliders && !o.noCol) { lay.updateMatrixWorld(true); cols.push(...PR.collidersToWorld(p, r)); }
      if (p.update) live.push(p); return r;
    },
    grp(lx, lz, ry = 0, o = {}) { const q = new THREE.Group(); q.position.set(lx, (o.y ?? gy(lx, lz)) + (o.dy || 0), lz); q.rotation.y = ry; (o.dyn ? lay : stat).add(q); return q; },
    fire(parent, x, y, z, sc = 1, C = ['#ff6a1a', '#ffb02e', '#fff2a8'], lamp = '#ff9a4a') {
      const f = new THREE.Group(); f.position.set(x, y, z); parent.add(f);
      const a = cone(f, .16 * sc, .5 * sc, C[0], 0, .25 * sc, 0, 6, { basic: true, noShadow: true }), b = cone(f, .1 * sc, .36 * sc, C[1], .02 * sc, .2 * sc, 0, 5, { basic: true, noShadow: true }), d = cone(f, .05 * sc, .22 * sc, C[2], 0, .14 * sc, 0, 4, { basic: true, noShadow: true });
      fires.push({ f, a, b, c: d, ph: R() * 9 }); return f;
    },
    brazier(lx, lz, C, lamp, hgt = 1.1) { const q = K.grp(lx, lz, 0, { dyn: true }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = tcyl(q, .03, .03, hgt + .1, '#3a3640', Math.cos(a) * .18, hgt / 2, Math.sin(a) * .18, 4); l.rotation.z = Math.cos(a) * .18; l.rotation.x = -Math.sin(a) * .18; } tcyl(q, .34, .22, .2, '#6a4a2a', 0, hgt, 0, 9); K.fire(q, 0, hgt + .1, 0, 1.3, C, lamp); return q; },
    torch(lx, lz, C, hgt = 2.2) { const q = K.grp(lx, lz, 0, { dyn: true }); tcyl(q, .05, .06, hgt, '#4a3220', 0, hgt / 2, 0, 5); K.fire(q, 0, hgt, 0, 1, C); return q; },
    // a disc of sand / earth / paving laid on the ground (a few cm proud, so it reads)
    disc(lx, lz, r, color, o = {}) { const q = K.grp(lx, lz, 0, { y: o.y }); cyl(q, r, .08, color, 0, .04 + (o.lift || 0), 0, o.seg || 28); if (o.rim) cyl(q, r + .35, .05, o.rim, 0, .03 + (o.lift || 0), 0, o.seg || 28); return q; },
    slab(lx, lz, w, d, color, ry = 0, o = {}) { const q = K.grp(lx, lz, ry, { y: o.y }); box(q, w, o.h || .08, d, color, 0, (o.h || .08) / 2 + (o.lift || 0), 0); return q; },
    // a ring of low stone wall (an arena, a pen): from a0 to a1 (layout angles: x = cos, z = sin)
    wallRing(lx, lz, r, hgt, color, a0 = 0, a1 = TAU, n = 28, o = {}) { const q = K.grp(lx, lz, 0, { y: o.y }); const da = (a1 - a0) / n, len = 2 * r * Math.sin(da / 2) + .1; for (let i = 0; i < n; i++) { if (o.gap && o.gap(i)) continue; const a = a0 + (i + .5) * da, b = box(q, len, hgt, o.w || .5, i % 3 ? color : (o.alt || color), Math.cos(a) * r, hgt / 2, Math.sin(a) * r); b.rotation.y = -a + PI / 2; } return q; },
    banner(lx, lz, color, seed = 1, sc = 1) { return K.put(PR.makeBanner(color, seed), lx, lz, 0, sc); },
    // a person of the cast, posed (st: animateRig's state: sit, kneel, block, talk...) and kept alive (breathing) every frame
    fig(make, lx, lz, ry = 0, st = {}, o = {}) {
      let r; try { r = typeof make === 'string' ? PEOPLE[make].make() : make(); } catch (e) { console.warn('mastervil fig', e); return null; }
      if (o.tint) recolor(r, o.tint);
      const q = K.grp(lx, lz, ry, { dyn: true, y: o.y, dy: o.dy }); q.add(r.root); r.root.scale.multiplyScalar(o.s || 1);
      rigs.push({ r, st: { moving: false, ...st }, pose: o.pose }); return r;
    },
    critter(make, lx, lz, ry = 0, o = {}) { const r = make(); if (o.tint) recolor(r, o.tint); const q = K.grp(lx, lz, ry, { dyn: true, dy: o.dy }); q.add(r.root); r.root.scale.multiplyScalar(o.s || 1); rigs.push({ r, critter: true }); return r; },
    // a god's statue: a cast figure turned to painted marble (or bronze) on a pedestal
    statue(make, lx, lz, ry = 0, o = {}) {
      const q = K.grp(lx, lz, ry, { dyn: true, y: o.y }), ph = o.ped ?? 1.3, M = o.ped0 || '#d6cdb8';
      box(q, 1.5 * (o.s || 1.6) / 1.6, ph, 1.5 * (o.s || 1.6) / 1.6, M, 0, ph / 2, 0); box(q, 1.8 * (o.s || 1.6) / 1.6, .18, 1.8 * (o.s || 1.6) / 1.6, '#c4bba6', 0, ph, 0);
      let r; try { r = make(); } catch (e) { console.warn('mastervil statue', e); return q; }
      const to = new THREE.Color(o.stone || '#ece6d8'), k = o.k ?? .78;
      r.root.traverse((m) => { if (!(m.isMesh || m.isSprite) || !m.material) return; const f = (x) => { if (!x?.clone) return x; x = x.clone(); if (x.color) x.color.lerp(to, k); if (x.emissive) x.emissive.set(0); if (x.transparent && x.opacity < .9) x.visible = false; return x; }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); });
      r.root.position.y = ph + .09; r.root.scale.multiplyScalar(o.s || 1.6); q.add(r.root);
      rigs.push({ r, st: { moving: false, calm: true }, frozen: true, pose: o.pose }); return q;
    },
    // a throne: a stone seat with a high back, arms and a footstool (seat top at .48 above its base)
    throne(lx, lz, ry, color = '#d6cdb8', trim = '#b07a3a', o = {}) {
      const q = K.grp(lx, lz, ry, { y: o.y });
      box(q, 1.1, .44, .9, color, 0, .22, 0); box(q, 1.2, .06, 1, trim, 0, .47, 0); box(q, 1.1, 1.7, .18, color, 0, 1.3, -.42); box(q, 1.24, .12, .26, trim, 0, 2.18, -.42);
      for (const sx of [-.55, .55]) { box(q, .14, .4, .8, color, sx, .7, 0); ball(q, .1, trim, sx, .92, .34, 0); }
      box(q, 1.6, .16, 1.5, '#9a3a2c', 0, .02, .15).scale.y = .5; // a red cloth under it
      return q;
    },
    // a weapon rack: spears, swords and shields
    rack(lx, lz, ry = 0) {
      const q = K.grp(lx, lz, ry); box(q, 2.4, .1, .1, '#5e3d22', 0, 1.2, 0); box(q, 2.4, .1, .1, '#5e3d22', 0, .4, 0); for (const sx of [-1.15, 1.15]) box(q, .1, 1.5, .1, '#5e3d22', sx, .75, 0);
      for (let i = 0; i < 6; i++) { const sp = new THREE.Group(); sp.position.set(-1 + i * .4, 0, 0); sp.rotation.x = -.12; q.add(sp); tcyl(sp, .028, .032, 2.4, '#6a4a2a', 0, 1.1, 0, 5); cone(sp, .06, .26, i % 2 ? '#b07a3a' : '#c8ccd4', 0, 2.4, 0, 4); }
      for (const sx of [-.7, .7]) { const sh = new THREE.Group(); sh.position.set(sx, .75, .14); q.add(sh); const d = cyl(sh, .45, .07, '#9e1b1b', 0, 0, 0, 12); d.rotation.x = PI / 2; const e = cyl(sh, .47, .05, '#b07a3a', 0, 0, -.01, 12); e.rotation.x = PI / 2; }
      return q;
    },
    target(lx, lz, ry = 0, sc = 1) {
      const q = K.grp(lx, lz, ry); q.scale.setScalar(sc);
      for (const sx of [-.4, .4]) { const l = tcyl(q, .05, .05, 1.6, '#6a4a2a', sx, .8, -.15, 4); l.rotation.x = .15; }
      cyl(q, .62, .2, '#d2b062', 0, 1.35, 0, 14).rotation.x = PI / 2; for (const [r, co] of [[.45, '#f2efe6'], [.3, '#b42a2a'], [.14, '#e5b43a']]) cyl(q, r, .21, co, 0, 1.35, 0, 14).rotation.x = PI / 2;
      return q;
    },
    hay(lx, lz, ry = 0, n = 1) { const q = K.grp(lx, lz, ry); for (let i = 0; i < n; i++) { const b = box(q, 1.3, .7, .8, i % 2 ? '#d8b860' : '#cfae55', (i % 3) * 1.32 - 1.32, .35 + Math.floor(i / 3) * .7, 0); b.rotation.y = (R() - .5) * .1; } return q; },
    arrowsIn(parent, x, y, z, n = 3) { for (let i = 0; i < n; i++) { const a = new THREE.Group(); a.position.set(x + (R() - .5) * .5, y + (R() - .5) * .5, z); a.rotation.x = PI / 2 + (R() - .5) * .3; a.rotation.z = (R() - .5) * .3; parent.add(a); tcyl(a, .012, .012, .7, '#6a4a2a', 0, -.35, 0, 4); cone(a, .04, .12, '#efe8d6', 0, -.7, 0, 3); } },
    tree(lx, lz, sc = 1, kind = 'oak') {
      const q = K.grp(lx, lz); q.scale.setScalar(sc);
      if (kind === 'cypress') { tcyl(q, .18, .25, 1.4, '#5a4028', 0, .7, 0, 6); cone(q, 1.1, 6.5, '#2f5a32', 0, 4, 0, 7); }
      else if (kind === 'olive') { tcyl(q, .2, .3, 1.8, '#6a5a44', 0, .9, 0, 6); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + R(); ball(q, 1 + R() * .4, i % 2 ? '#7f8a52' : '#8a9660', Math.cos(a) * .8, 2.2 + R() * .4, Math.sin(a) * .8, 1); } }
      else { tcyl(q, .3, .45, 3, '#5a4028', 0, 1.5, 0, 7); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R(); ball(q, 1.5 + R() * .6, i % 2 ? '#3f6b3a' : '#4f7a42', Math.cos(a) * 1.3, 3.6 + R(), Math.sin(a) * 1.3, 1); } ball(q, 1.8, '#3a6236', 0, 4.8, 0, 1); }
      return q;
    },
    // a temple of dark basalt (the Hecate style of jobplaces.js), facing +z, ~12.5 x 9.5
    basalt(lx, lz, ry = 0, sc = 1) {
      const tp = K.grp(lx, lz, ry); tp.scale.setScalar(sc); const BS = '#2f2d37', BS2 = '#403c49', BS3 = '#23212a';
      box(tp, 12.5, .4, 9.5, BS3, 0, .2, 0); box(tp, 11.8, .4, 8.8, BS2, 0, .6, 0); box(tp, 11, .3, 8, BS, 0, .95, 0);
      for (let i = 0; i < 4; i++) for (const sz of [-3.6, 3.6]) { cyl(tp, .36, 4, BS2, -4.2 + i * 2.8, 3.1, sz, 10); box(tp, .9, .2, .9, BS3, -4.2 + i * 2.8, 5.1, sz); }
      for (const sx of [-5, 5]) for (const sz of [-1.2, 1.2]) cyl(tp, .36, 4, BS2, sx, 3.1, sz, 10);
      box(tp, 11.6, .5, 8.6, BS3, 0, 5.45, 0); box(tp, 11.8, 1.3, 8.8, BS, 0, 6.1, 0); for (const sx of [-1, 1]) { const rf = box(tp, 6.2, .25, 9, BS3, sx * 2.9, 6.6, 0); rf.rotation.z = -sx * .2; }
      box(tp, 9, 3.6, .2, BS3, 0, 3, -3.4);
      const cr = new THREE.Mesh(new THREE.TorusGeometry(.6, .08, 6, 20, PI * 1.3), new THREE.MeshBasicMaterial({ color: '#c9cfdc' })); cr.position.set(0, 6.2, 4.45); cr.rotation.z = PI * .85; tp.add(cr);
      for (const sx of [-1.6, 1.6]) { const k = new THREE.Group(); k.position.set(sx, 6.1, 4.45); tp.add(k); box(k, .08, .6, .05, '#e2b84a', 0, 0, 0); cyl(k, .14, .05, '#e2b84a', 0, .32, 0, 10).rotation.x = PI / 2; box(k, .2, .08, .05, '#e2b84a', .1, -.25, 0); }
      const st = new THREE.Group(); st.position.set(0, 1.1, -1.5); tp.add(st); cyl(st, .7, .6, BS2, 0, .3, 0, 10);
      for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; st.add(f); tcyl(f, .18, .28, 1.9, '#c8c4d0', 0, 1.55, .2, 7); ball(f, .16, '#d8d4e0', 0, 2.65, .22, 1); }
      return tp;
    },
    // a round tower (an observatory, a lookout) with a dome or a flat top
    tower(lx, lz, r, hgt, color, o = {}) {
      const q = K.grp(lx, lz); cyl(q, r + .4, .5, o.base || '#9d9686', 0, .25, 0, 14); cyl(q, r, hgt, color, 0, hgt / 2, 0, 14);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; box(q, .5, .9, .1, '#1a1a22', Math.cos(a) * (r + .01), hgt * (.35 + (i % 2) * .3), Math.sin(a) * (r + .01)).rotation.y = -a + PI / 2; }
      cyl(q, r + .35, .3, o.trim || '#7f796c', 0, hgt + .15, 0, 14);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; box(q, .4, .5, .3, o.trim || '#7f796c', Math.cos(a) * (r + .2), hgt + .55, Math.sin(a) * (r + .2)).rotation.y = -a; }
      if (o.dome) { const d = ball(q, r * .9, o.dome, 0, hgt + .3, 0, 2); d.scale.y = .7; }
      return q;
    },
    // a market stall with a striped awning (the kit's), and a heap of goods
    stall(lx, lz, ry, seed = 0) { return K.put(PR.makeMarketStall(seed), lx, lz, ry, 1, { noCol: true }); },
    house(lx, lz, ry, kind = 0, seed = 1, color = '#b42a2a') { return K.put(kind === 'cyc' ? PR.makeCycladicHouse(seed % 4, seed) : kind === 'farm' ? PR.makeFarmhouse(seed) : kind === 'hut' ? PR.makeHut(seed) : PR.makeTownhouse(kind, seed, color), lx, lz, ry, 1, { noCol: true }); },
    done() {
      PR.bake(stat, { keepGeo: true });
      for (const q of rigs) if (q.frozen) { animateRig(q.r, 1 / 60, q.st); if (q.pose) q.pose(q.r, 0); }
      let tt = 0;
      return {
        root, colliders: cols, lamps,
        update: (dt, t0) => {
          tt += dt; for (const p of live) p.update(dt, t0);
          for (const f of fires) { const k = Math.sin(tt * 13 + f.ph) * .12 + Math.sin(tt * 7.3 + f.ph * 2) * .08; f.a.scale.set(1 + k, 1 + k * 1.6, 1 + k); f.b.scale.set(1 - k, 1 + k, 1 - k); f.c.rotation.y = tt * 3; }
          for (const q of rigs) { if (q.frozen) continue; if (q.critter) { animateCritter(q.r, dt, { moving: false }); continue; } animateRig(q.r, dt, q.st); if (q.pose) q.pose(q.r, tt); }
        },
      };
    },
  };
  return K;
}
// an arm raised (a spear up, a hand to the brow, a bow drawn): lies over animateRig's pose for that frame
const raise = (side, x = -2.6, z = 0) => (r) => { const a = r['arm' + side]; if (a) { a.rotation.x = x; a.rotation.z = z; } };
const both = (...fs) => (r, t) => fs.forEach((f) => f(r, t));

// ------------------------------------------------------------------------------------------- the concepts
// each: name (he/en, for the sheet), pad / clear (the flat land and the cleared ring, m), people {key: [x, z, ry]} (layout
// coordinates: +x screen right, +z toward the camera), build(K, h), view {x, z, k} (overview) and close {x, z, k}
const STONE = '#d6cdb8', STONE2 = '#c4bba6', SAND = '#d8c08a', SAND2 = '#cdb07a', BRONZE = '#b07a3a', RED = '#9e1b1b';
export const CONCEPTS = {
  warrior: {
    A: { he: 'זירת החול של ארס', en: 'The Sand Arena of Ares', pad: 30, clear: 40,
      people: { enyo: [-13.5, -3, PI / 2], lykos: [14, 4, -PI / 2] },
      build(K) {
        // the arena: sand in a ring of stone, the stands rising on its far half in five rows
        K.disc(0, 2, 10.5, SAND, { rim: STONE2 });
        K.wallRing(0, 2, 10.9, .9, STONE, 0, TAU, 32, { alt: STONE2, gap: (i) => i >= 7 && i <= 8 });
        for (let k = 0; k < 5; k++) K.wallRing(0, 2, 11.8 + k * 1.05, .55 + k * .5, k % 2 ? STONE : STONE2, PI + .25, TAU - .25, 22, { w: 1.1 });
        // the royal box at the top of the stands: a dais, two columns, the master's throne under an awning
        const bx = K.grp(0, -14.2); box(bx, 4.4, 2.9, 2.6, STONE2, 0, 1.45, 0); box(bx, 4.8, .2, 3, BRONZE, 0, 2.95, 0);
        for (const sx of [-1.9, 1.9]) { cyl(bx, .2, 3, STONE, sx, 4.4, -.9, 8); ball(bx, .3, BRONZE, sx, 6.1, -.9, 1); } box(bx, 4.4, .3, .4, STONE2, 0, 5.95, -.9);
        K.throne(0, -14.4, 0, STONE, BRONZE, { y: K.gy(0, -14.2) + 3.03 });
        K.fig('kallimachos', 0, -14.25, 0, { sit: true, talk: false }, { y: K.gy(0, -14.2) + 3.03 + .03 });
        for (const sx of [-3, 3]) K.banner(sx * 1.25, -14.6, RED, 2 + sx);
        // two hoplites sparring on the sand, racks of spears and shields at the gate, braziers round the ring
        K.fig(() => makeGuard(3, RED), -2.2, 3, PI / 2 - .2, { block: true });
        K.fig(() => makeGuard(5, RED), 1.6, 2.4, -PI / 2 - .2, {}, { pose: raise('R', -2.2) });
        K.put(makeDummy('war'), 5.5, -2.5, -.6, 1, { dyn: true });
        K.rack(-5.5, 12.6, .3); K.rack(5.5, 12.6, -.3);
        for (const a of [.35, PI - .35, PI / 2 - .55, PI / 2 + .55]) K.brazier(Math.cos(a) * 12, 2 + Math.sin(a) * 12, undefined, '#ff8a4a');
        // the temple of Ares on the left, facing the arena; the barracks and the armourer's forge on the right
        K.put(PR.makeTownTemple(4, RED), -21, -2, PI / 2, .9, { noCol: true });
        K.statue(makeAres, -14.5, 4, PI / 2, { s: 1.5, stone: '#b08a52', k: .65 });
        K.house(19, -7, -PI / 2, 2, 3, RED); K.house(21, 4, -PI / 2, 0, 5, RED);
        K.put(PR.makeForge(), 15, 12, -PI / 2 - .3, .9, { noCol: true });
        K.put(PR.makeTent(1), -16, 14, .7); K.put(PR.makeCampfire(), -11, 15);
        for (const [x, z] of [[-26, -14], [-27, 10], [26, -16], [25, 14], [-8, -21], [9, -21]]) K.tree(x, z, 1.1, 'cypress');
      },
      view: { x: 0, z: -1, k: 1.45 }, close: { x: 0, z: -13, k: .55 } },
    B: { he: 'הגימנסיון של אתנה', en: "Athena's Gymnasium", pad: 30, clear: 40,
      people: { enyo: [-12.5, 8, PI / 2], lykos: [12.5, 9, -PI / 2] },
      build(K) {
        // the palaestra: a square court of beaten sand inside two stoas, the temple of Athena at its head
        K.slab(0, 1, 24, 20, SAND2, 0, { h: .06 }); K.slab(0, 1, 25, 21, STONE2, 0, { h: .04 });
        K.put(PR.makeStoa(26, 2), 0, -12.5, 0, 1, { noCol: true });
        K.put(PR.makeStoa(20, 3), -16.5, 1, PI / 2, 1, { noCol: true }); K.put(PR.makeStoa(20, 4), 16.5, 1, -PI / 2, 1, { noCol: true });
        K.put(PR.makeTownTemple(2, '#2e5a9a'), 0, -25, 0, 1, { noCol: true });
        K.statue(makeAthena, -5, -6.5, .2, { s: 1.6, stone: '#ece6d8' }); K.brazier(4, -6.5, undefined, '#ff8a4a');
        // the drill: a line of hoplites, shields up, before the bema where the polemarch stands with his spear raised
        const bm = K.grp(0, -6); box(bm, 3.4, .6, 2.4, STONE, 0, .3, 0); box(bm, 2.6, .3, 1.8, STONE2, 0, .75, 0); box(bm, 3.6, .1, .3, BRONZE, 0, .62, 1.15);
        K.fig('kallimachos', 0, -6.2, 0, {}, { y: K.gy(0, -6) + .9, pose: raise('R', -2.9, -.1) });
        for (let i = 0; i < 5; i++) K.fig(() => makeGuard(2 + i, i % 2 ? RED : '#2e5a9a'), -5 + i * 2.5, 1.5, PI, { block: true });
        for (let i = 0; i < 4; i++) K.fig(() => makeGuard(9 + i, RED), -3.75 + i * 2.5, 3.6, PI, { block: true });
        // the dummies down the side, the racks, the stone weights, the bath basin
        for (let i = 0; i < 4; i++) K.put(makeDummy('war'), 8.5, -5 + i * 3, -PI / 2, 1, { dyn: true });
        K.rack(-8.5, -4, PI / 2); K.rack(-8.5, 1.5, PI / 2);
        for (let i = 0; i < 5; i++) { const q = K.grp(-7.5 + (i % 2) * .6, 6.5 + i * .7); ball(q, .28 + (i % 3) * .06, '#8a8478', 0, .22, 0, 0).scale.y = .7; }
        K.put(PR.makeFountain(2), 0, 13.5, 0, .8, { noCol: true });
        K.put(PR.makePropylaea(1), 0, 21, PI, .55, { noCol: true });
        for (const [x, z] of [[-24, -22], [24, -22], [-25, 14], [25, 14]]) K.tree(x, z, 1.1, 'olive');
      },
      view: { x: 0, z: -6, k: 1.6 }, close: { x: 0, z: -3, k: .62 } },
    C: { he: 'תל הנופלים של מרתון', en: 'The Mound of the Fallen', pad: 30, clear: 42,
      people: { enyo: [4.5, -9.5, -.6], lykos: [17, 9, -PI / 2] },
      build(K) {
        // the Soros at the back, a road of heroes' statues up to it, the great altar before it where the master kneels
        const sor = K.grp(0, -19); ball(sor, 1, '#5f6e3a', 0, 0, 0, 3).scale.set(9.5, 4.2, 9.5); ball(sor, 1, '#71813f', 0, .3, 0, 3).scale.set(7.2, 4.1, 7.2); ball(sor, 1, '#879a4f', 0, .6, 0, 3).scale.set(4.4, 3.9, 4.4);
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; box(sor, 1.1, .6, .55, i % 3 ? '#a59a82' : '#948a74', Math.cos(a) * 9.6, .25, Math.sin(a) * 9.6).rotation.y = -a; }
        K.put(PR.makeStele(3), 0, -19, 0, 1.4, { y: K.gy(0, -19) + 3.8, noCol: true });
        K.slab(0, 2, 4.2, 22, '#b8ad96', 0); for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) K.put(PR.makeStatueBase(i % 2 ? 0 : 3, 7 + i), sx * 3.6, 9 - i * 4.4, sx > 0 ? -PI / 2 : PI / 2, .7, { noCol: true });
        K.put(PR.makeAltar(4), 0, -6.5, 0, 1, { noCol: true });
        K.fig('kallimachos', 0, -3.2, PI, { kneel: true });
        // the war camp round it: tents in rows, the long houses, a watchtower, a ring of spears
        for (let i = 0; i < 3; i++) { K.put(PR.makeTent(i), -13 - i * .6, -4 + i * 6, .3 + i * .2); K.put(PR.makeTent(i + 2), 12 + i * .6, -6 + i * 6, -.3 - i * .2); }
        K.banner(-9, 4, RED, 2); K.banner(9, 4, RED, 3); K.banner(-9, -8, RED, 4); K.banner(9, -8, RED, 5);
        K.house(-22, -6, PI / 2, 'farm', 2); K.put(PR.makeWatchtower(), 21, -14, -.4, 1, { noCol: true });
        K.put(PR.makeTownTemple(6, RED), 23, 6, -PI / 2, .8, { noCol: true });
        K.put(PR.makeCampfire(), -8, 12); K.rack(-14, 14, .5);
        for (let i = 0; i < 6; i++) K.fig(() => makeGuard(20 + i, RED), -6 + (i % 3) * 1.5, 15 + Math.floor(i / 3) * 1.6, PI, {});
        for (const [x, z] of [[-26, -20], [26, -24], [-26, 16], [-18, -24]]) K.tree(x, z, 1, 'olive');
      },
      view: { x: 0, z: -5, k: 1.5 }, close: { x: 0, z: -4.5, k: .55 } },
  },
  archer: {
    A: { he: 'המטווח של אפולו', en: "Apollo's Range", pad: 28, clear: 44,
      people: { iphigenia: [-14, -8, PI / 2], teucer: [12.5, 12, -PI / 2] },
      build(K) {
        // the range: three lanes of trodden earth from the shooting line (near) to the targets and hay butts (far)
        for (const lx of [-4.5, 0, 4.5]) K.slab(lx, -1, 3.2, 26, '#b8a070', 0);
        const ln = K.grp(0, 11.5); box(ln, 15, .12, .5, '#efe8d6', 0, .06, 0);
        for (let i = 0; i < 8; i++) box(ln, .12, 1, .12, '#6a4a2a', -7 + i * 2, .5, .4); box(ln, 15, .08, .08, '#6a4a2a', 0, .95, .4);
        for (const [i, lx] of [-4.5, 0, 4.5].entries()) { K.hay(lx, -14.6, 0, 6); const tg = K.target(lx, -13, 0, 1.7); K.arrowsIn(tg, 0, 1.35, .12, 2 + i); }
        for (let i = 0; i < 2; i++) K.target(-2.25 + i * 4.5, -3, 0, 1.2);
        for (const sx of [-7.5, 7.5]) for (let i = 0; i < 9; i++) { const q = K.grp(sx, 10 - i * 3); box(q, .12, 1.1, .12, '#6a4a2a', 0, .55, 0); box(q, .08, .08, 3, '#6a4a2a', 0, .95, -1.5); if (i % 3 === 1) { const f = box(q, .04, .7, .5, '#3f6b3a', 0, 1.6, 0); cyl(q, .03, .9, '#6a4a2a', 0, 1.5, .25, 4); f.position.z = .5; } }
        K.put(PR.makeStoa(14, 6), -14, 4, PI / 2, .8, { noCol: true });
        // Atalanta at the line, drawing; two pupils beside her; Laelaps lying at her feet
        K.fig('atalanta', 0, 10.8, PI, {}, { pose: both(raise('L', -1.55, 0), raise('R', -1.45, .5)) });
        K.critter(makeDog, 1.3, 11.8, 2.2, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
        K.fig(() => makeVillager(4), -4.5, 12.2, PI, {}); K.fig(() => makeVillager(7), 4.5, 12.4, PI + .2, {});
        // the temple of Apollo up on the left, the watchtower right, the fletchers' huts and Teucer's shed near
        K.put(PR.makeTownTemple(3, '#e5b43a'), -21, -12, PI / 4, .9, { noCol: true });
        K.statue(makeApollo, -11, -15, PI / 4, { s: 1.5, stone: '#e5c46a', k: .55 });
        K.put(PR.makeWatchtower(), 14, -12, -.3, 1, { noCol: true });
        K.house(19, 2, -PI / 2, 'hut', 2); K.house(18, 10, -PI / 2 - .3, 'hut', 5); K.house(-18, 8, PI / 2, 'hut', 3);
        K.put(PR.makeCampfire(), -12, 13);
        for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, d = 26 + K.R() * 6; K.tree(Math.cos(a) * d, Math.sin(a) * d * .9, .9 + K.R() * .4, i % 3 ? 'oak' : 'cypress'); }
      },
      view: { x: -2, z: -2, k: 1.4 }, close: { x: 0, z: 6, k: .6 } },
    B: { he: 'כפר הצמרות של ארטמיס', en: "Artemis' Treetop Village", pad: 26, clear: 40,
      people: { iphigenia: [-5, -9, PI / 4], teucer: [10, 8, -PI / 2] },
      build(K) {
        // four great oaks, each with a round platform, ladders and rope bridges between them
        const T4 = [[-9, -3, 5.2], [0, -13, 6.4], [9.5, -4, 5.0], [2, 6, 4.2]];
        for (const [x, z, y] of T4) {
          const tr = K.grp(x, z); tcyl(tr, .8, 1.1, y + 3.2, '#5a4028', 0, (y + 3.2) / 2, 0, 9);
          for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .3; ball(tr, 1.9 + K.R() * .6, i % 2 ? '#3f6b3a' : '#4f7a42', Math.cos(a) * 4.4, y - 1.2 + K.R(), Math.sin(a) * 4.4, 1); } for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 1; ball(tr, 1.2, '#4f7a42', Math.cos(a) * 1.4, y + 3.4, Math.sin(a) * 1.4, 1); }
          cyl(tr, .12, 3, '#6a4a2a', 1.8, y + 1.5, -1.8, 5); const pn = box(tr, .05, .9, 1.4, '#d8dde3', 1.8, y + 2.6, -1.1);
          cyl(tr, 2.9, .24, '#7a5230', 0, y, 0, 14); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; cyl(tr, .05, .9, '#5e3d22', Math.cos(a) * 2.8, y + .55, Math.sin(a) * 2.8, 4); }
          for (let i = 0; i < Math.round(y / .5); i++) box(tr, .7, .06, .08, '#7a5230', 0, .45 + i * .5, 1.25).rotation.x = .12; for (const sx of [-.33, .33]) box(tr, .07, y, .07, '#5e3d22', sx, y / 2, 1.3);
          const hut = new THREE.Group(); hut.position.set(-1, y + .12, -.8); tr.add(hut); box(hut, 1.8, 1.4, 1.6, '#8a6a42', 0, .7, 0); cone(hut, 1.5, 1, '#c9ab6e', 0, 1.9, 0, 4).rotation.y = PI / 4;
        }
        const bridge = (a, b) => { const [x0, z0, y0] = a, [x1, z1, y1] = b, dx = x1 - x0, dz = z1 - z0, L0 = Math.hypot(dx, dz) - 5.6, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, q = K.grp(mx, mz, Math.atan2(dx, dz), { y: K.gy(x0, z0) + (y0 + y1) / 2 - .35 }); box(q, .9, .08, L0, '#8a6a42', 0, 0, 0).rotation.x = Math.atan2(y0 - y1, L0 + 5.6) * .6; for (const sx of [-.45, .45]) box(q, .03, .03, L0, '#c9ab6e', sx, .8, 0); };
        bridge(T4[0], T4[1]); bridge(T4[1], T4[2]); bridge(T4[0], T4[3]); bridge(T4[2], T4[3]);
        // Atalanta sits on the edge of the highest platform, her legs over the side; her hound waits below
        K.fig('atalanta', 0, -10.4, 0, { sit: true }, { y: K.gy(0, -13) + 6.4 - .2 });
        K.critter(makeDog, 1.6, -8.6, .4, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
        // the moon temple of Artemis in the open glade at the front-left, her silver statue, the spring, deer grazing
        K.put(PR.makeTownTemple(5, '#d8dde3'), -15, 12, PI * .75, .85, { noCol: true });
        K.statue(makeArtemis, -6, 13, PI * .9, { s: 1.5, stone: '#e8ecf0', k: .8 });
        K.put(PR.makeFountain(4), 8, 16, 0, .7, { noCol: true });
        for (let i = 0; i < 3; i++) K.critter(makeDeer, 13 - i * 3, 15 - i * 2.5, i * 1.3);
        for (let i = 0; i < 3; i++) K.target(15 + i * 2, -6 + i * 4, -PI / 2, .9);
        for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, d = 24 + K.R() * 8; K.tree(Math.cos(a) * d, Math.sin(a) * d, 1 + K.R() * .5, i % 4 ? 'oak' : 'cypress'); }
      },
      view: { x: 0, z: -1, k: 1.45 }, close: { x: 0, z: -10, k: .6, dy: 5 } },
    C: { he: 'אכסניית הציידים של אטלנטה', en: "Atalanta's Hunting Lodge", pad: 24, clear: 34,
      people: { iphigenia: [9.5, -8.5, -.4], teucer: [-9.5, 6, PI / 2] },
      build(K) {
        // the lodge of the hunters at the back, a stag's antlers over its door; the temple of Artemis Agrotera beside it
        K.put(PR.makeFarmhouse(4), -3, -12, 0, 1.25, { noCol: true });
        const ant = K.grp(-3, -8.2, 0, { dy: 3.4 }); for (const sx of [-1, 1]) { const an = new THREE.Group(); an.position.set(sx * .3, 0, 0); an.rotation.z = sx * -.5; ant.add(an); tcyl(an, .05, .06, 1.2, '#e8dcc0', 0, .6, 0, 4); for (let i = 0; i < 3; i++) { const b = tcyl(an, .035, .045, .5, '#e8dcc0', sx * .15, .5 + i * .25, 0, 4); b.rotation.z = sx * -.9; } }
        K.put(PR.makeTownTemple(5, '#3f6b3a'), 12, -15, -PI / 5, .75, { noCol: true });
        K.statue(makeArtemis, 6, -7, -.3, { s: 1.4, stone: '#e8ecf0', k: .8 });
        K.brazier(7.8, -6, ['#9fd8ff', '#e8f6ff', '#ffffff'], '#c8e8ff');
        // the yard: the fire in the middle with a stag on the spit, log seats; Atalanta sits on one, Laelaps at her feet
        K.disc(0, 0, 6.5, '#9a8462');
        K.put(PR.makeCampfire(), 0, 0); const sp = K.grp(0, 0); for (const sx of [-1.1, 1.1]) { const l = tcyl(sp, .05, .05, 1.4, '#5e3d22', sx, .7, 0, 4); l.rotation.z = sx * .2; } box(sp, 2.6, .06, .06, '#5e3d22', 0, 1.3, 0); const deer = ball(sp, .35, '#8a5a34', 0, 1.15, 0, 1); deer.scale.set(2.2, 1, 1);
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .8, q = K.grp(Math.cos(a) * 3, Math.sin(a) * 3, -a + PI / 2); const lg = cyl(q, .24, 1.8, '#6a4a2a', 0, .24, 0, 7); lg.rotation.z = PI / 2; }
        K.fig('atalanta', Math.cos(.8 + PI / 2) * 3, Math.sin(.8 + PI / 2) * 3 + .05, -.8 - PI / 2 + PI, { sit: true }, { y: K.gy(-2.2, 2.1) + .48 - .47 });
        K.critter(makeDog, -1, 3.2, 2.6, { tint: [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']] });
        K.fig(() => makeVillager(21), 2.6, 1.6, -2.2, { sit: true }, { y: K.gy(2.6, 1.6) + .01 });
        // hides on the drying racks, the kennel with the pack, the range of hay butts down the right
        for (let i = 0; i < 3; i++) { const q = K.grp(-9 - i * 1.2, -4 + i * 2.8, PI / 2.2); for (const sx of [-1, 1]) cyl(q, .08, 2.2, '#5e3d22', sx, 1.1, 0, 4); box(q, 2.3, .08, .08, '#5e3d22', 0, 2.15, 0); box(q, 1.6, 1.4, .05, i % 2 ? '#a8784a' : '#8a5a34', 0, 1.3, 0); }
        const ken = K.grp(-10, -12, .4); box(ken, 3.4, 1.3, 2.2, '#7a5230', 0, .65, 0); cone(ken, 2.3, 1, '#8a6a42', 0, 1.8, 0, 4).rotation.y = PI / 4;
        for (let i = 0; i < 3; i++) K.critter(makeDog, -11.5 + i * 1.5, -9.8 + (i % 2) * .4, .3 + i, { tint: [['#c8955a', '#6a5a4a']] });
        for (let i = 0; i < 4; i++) { K.hay(13, -2 + i * 4, -PI / 2, 3); K.arrowsIn(K.target(12.2, -2 + i * 4, -PI / 2, 1.2), 0, 1.35, .12, 2); }
        K.put(PR.makeWatchtower(), -15, 9, .5, 1, { noCol: true });
        K.house(-4, 12, PI, 'hut', 6); K.house(5, 12.5, PI + .3, 'hut', 8); K.put(PR.makeCart(2), 9, 6, .4, 1, { noCol: true });
        for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, d = 21 + K.R() * 6; K.tree(Math.cos(a) * d, Math.sin(a) * d, 1 + K.R() * .5, i % 3 ? 'oak' : 'cypress'); }
      },
      view: { x: 0, z: -2, k: 1.2 }, close: { x: -1, z: 1, k: .5 } },
  },
  rogue: {
    A: { he: 'השוק השחור של הרמס', en: "Hermes' Black Market", pad: 15, clear: 30,
      people: { agamede: [-6.5, 3, PI / 2], sinon: [6.5, 2.5, -PI / 2] },
      build(K, h) {
        // down in the pit: a ring of stalls under striped awnings, lanterns on poles, crates and amphorae of stolen goods
        K.disc(0, 0, 11, '#7a6a52');
        for (let i = 0; i < 6; i++) { const a = PI * .8 + i / 6 * PI * 1.4; K.stall(Math.cos(a) * 8.6, Math.sin(a) * 8.6, -a - PI / 2, i); }
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; K.torch(Math.cos(a) * 6, Math.sin(a) * 6, ['#a85cff', '#d8a8ff', '#ffffff'], 2); }
        for (let i = 0; i < 7; i++) K.put(PR.makeCrate(.45 + K.R() * .2), -2 + K.R() * 4, -2 + K.R() * 3, K.R() * 3, 1, { noCol: true });
        const dice = K.grp(2.5, 4); box(dice, 1.6, .08, 1, '#7a5230', 0, .8, 0); for (const [sx, sz] of [[-.7, -.4], [.7, -.4], [-.7, .4], [.7, .4]]) box(dice, .08, .8, .08, '#5e3d22', sx, .4, sz);
        K.fig(() => makeVillager(12), 2.5, 5.2, PI, { sit: false }); K.fig(() => makeVillager(15), 3.7, 3.2, -PI / 2, {});
        // up on the rim: the small dark temple of Hermes, two herms, the old olive press; a beam out over the pit, where
        // Autolycus sits with his legs swinging, watching the market below
        const rim = h.y + (h.sunk || 0);
        K.put(PR.makeTownTemple(7, '#5b3a5e'), 0, -21, 0, .75, { noCol: true, y: Math.max(rim, K.gy(0, -21)) });
        K.statue(makeHermes, -7, -15.5, PI / 8, { s: 1.4, stone: '#b8a890', k: .7, y: K.gy(-7, -15.5) });
        const bm = K.grp(4, -11, -.5, { y: rim }); box(bm, .35, .35, 7, '#4a3220', 0, .1, 2.6); for (const sx of [-.6, .6]) box(bm, .2, 1.2, .2, '#4a3220', sx, -.3, -.6);
        K.fig('autolycus', 4 + Math.sin(-.5) * 4.6, -11 + Math.cos(-.5) * 4.6, -.5, { sit: true }, { y: rim + .28 - .47 });
        K.house(-14, -9, PI / 3, 1, 4, '#5b3a5e'); K.house(15, -6, -PI / 3, 0, 6, '#5b3a5e'); K.house(-16, 5, PI / 2, 'hut', 3);
        const ru = K.grp(0, 17, PI); box(ru, 6, 2.4, .5, '#b9b19f', 0, 1.2, -2.5); box(ru, .5, 1.8, 5, '#9d9686', -2.9, .9, 0); cyl(ru, 1.1, .45, '#8a8478', 0, .23, -.6, 14);
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + K.R() * .2, r0 = 13.5 + K.R() * 2.5; const q = K.grp(Math.cos(a) * r0, Math.sin(a) * r0); ball(q, 1 + K.R() * .8, i % 3 ? '#6a6458' : '#5a5448', 0, .2, 0, 0).scale.set(1, .8 + K.R() * .5, 1.2); }
      },
      view: { x: 0, z: -3, k: 1.25 }, close: { x: 2, z: -8, k: .55 } },
    B: { he: 'גגות הצללים ומקדש ניקס', en: 'The Shadow Roofs and Nyx', pad: 15, clear: 32,
      people: { agamede: [-4.5, 5, PI * .75], sinon: [5, 6, -PI * .75] },
      build(K, h) {
        // a huddle of houses round the pit's rim, roof to roof, a rope line and planks from one to the next
        const rim = h.y + (h.sunk || 0);
        const HS = [[-13, -6, PI / 2.4, 1], [-9, -14, PI / 5, 0], [0, -17, 0, 2], [9, -14, -PI / 5, 1], [14, -5, -PI / 2.4, 0], [-15, 5, PI / 1.8, 0], [15, 6, -PI / 1.8, 2]];
        HS.forEach(([x, z, ry, v], i) => K.house(x, z, ry, v, 10 + i, i % 2 ? '#3a2a44' : '#5b3a5e'));
        for (let i = 0; i < HS.length - 1; i++) { const [x0, z0] = HS[i], [x1, z1] = HS[i + 1]; if (i === 4) continue; const q = K.grp((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), { y: rim + 6 }); box(q, .03, .03, Math.hypot(x1 - x0, z1 - z0), '#c9ab6e', 0, 0, 0); for (let k = 0; k < 4; k++) box(q, .5, .5, .03, ['#b42a2a', '#e5b43a', '#efe8d6', '#5b3a5e'][k], 0, -.3, -2 + k * 1.3); }
        // Autolycus crouched on top of the old lookout tower between the roofs, looking down at the yard
        K.tower(6.5, -11, 1.5, 5.5, '#7f796c', { trim: '#5a5448' }); const lad = K.grp(6.5, -9.3); for (let i = 0; i < 11; i++) box(lad, .6, .05, .07, '#6a4a2a', 0, .4 + i * .5, 0); for (const sx of [-.3, .3]) box(lad, .06, 5.6, .06, '#5e3d22', sx, 2.8, 0);
        K.fig('autolycus', 6.5, -10.4, -.3, { kneel: true }, { y: K.gy(6.5, -11) + 5.8 });
        // in the pit: Nyx's shrine (a dark ruined temple), violet braziers, the black veiled statue, the cistern and a table
        K.disc(0, 0, 9, '#4a4552', { rim: '#3a3640' });
        K.put(PR.makeRuinedTemple(5, true), 0, -2, 0, .65, { noCol: true });
        K.statue(makeHecate, 0, -2.5, 0, { s: 1.4, stone: '#2a2430', k: .85, ped0: '#3a3640' });
        for (const sx of [-1, 1]) K.brazier(sx * 3, 3.2, ['#6a2aff', '#a66bff', '#f0e0ff'], '#a66bff', 1.3);
        const cis = K.grp(-5.5, 5.5); cyl(cis, 1.2, .6, '#7f796c', 0, .3, 0, 14); cyl(cis, 1, .02, '#1a2a3a', 0, .55, 0, 14);
        const dg = K.critter(makeDog, 3, 7.5, 2.4, { tint: [['#c8955a', '#3a3036'], ['#5a3e26', '#241e22']] }); dg.root.scale.y *= .7;
        for (let i = 0; i < 6; i++) K.torch(-12 + i * 4.8, 13, ['#ff6a1a', '#ffb02e', '#fff2a8'], 2);
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .1, r0 = 19 + K.R() * 3; K.tree(Math.cos(a) * r0, Math.sin(a) * r0, .9 + K.R() * .3, i % 2 ? 'olive' : 'cypress'); }
      },
      view: { x: 0, z: -4, k: 1.3 }, close: { x: 4, z: -7, k: .6, dy: 3 } },
  },
  mage: {
    A: { he: 'מצפה הכוכבים בפרשת הדרכים', en: 'The Crossroads Observatory', pad: 28, clear: 38,
      people: { sibyl: [-9, 2, PI / 2], telchis: [8.5, 9, -PI / 2], iaso: [15, -3, -PI / 2] },
      build(K) {
        // the three roads meeting in a round paved court; at its heart the Hekataion (the triple Hecate) where Circe stands
        for (const a of [PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3]) K.slab(Math.cos(a) * 12, Math.sin(a) * 12, 3.6, 20, '#8f8a96', -a + PI / 2);
        K.disc(0, 0, 7.5, '#9a95a2', { rim: '#5a5664' });
        const hk = K.grp(0, 0); cyl(hk, 1.3, .5, '#403c49', 0, .25, 0, 12); cyl(hk, 1, .3, '#2f2d37', 0, .65, 0, 12);
        for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; hk.add(f); tcyl(f, .2, .3, 2.1, '#c8c4d0', 0, 1.85, .25, 7); ball(f, .18, '#d8d4e0', 0, 3.05, .27, 1); }
        for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3 + PI / 3; K.torch(Math.cos(a) * 3, Math.sin(a) * 3, ['#6a2aff', '#a66bff', '#f0e0ff'], 2.4); }
        K.fig('circe', 0, 2.4, 0, {}, { pose: both(raise('L', -2.4, .5), raise('R', -2.4, -.5)) });
        // the observatory tower behind (a bronze armillary sphere on top), the basalt temple of Hecate on the left
        K.tower(9, -13, 3, 9, '#5a5664', { trim: '#403c49' });
        const ar = K.grp(9, -13, 0, { dyn: true, dy: 10.4 }); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.3, .07, 5, 22), new THREE.MeshToonMaterial({ color: '#d9a63a' })); t.rotation.set(i * .9, i * .6, 0); ar.add(t); } ball(ar, .35, '#a8e0ff', 0, 0, 0, 1);
        K.basalt(-12, -12, PI / 4, .95);
        // the white shrine of Asclepius on the right (Iaso's), its snake fountain; scroll stalls; the cauldron
        K.put(PR.makeShrine(5), 18, -6, -PI / 2, 1.3, { noCol: true }); K.put(PR.makeFountain(3), 16, 3, 0, .6, { noCol: true });
        const ca = K.grp(5, 6); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; box(ca, .06, .9, .06, '#3a3640', Math.cos(a) * .55, .45, Math.sin(a) * .55); } const bowl = ball(ca, .7, '#b0702f', 0, .9, 0, 1); bowl.scale.y = .6; cyl(ca, .62, .05, '#2a1840', 0, 1.2, 0, 14);
        const sv = K.grp(-12, 3, PI / 2); box(sv, 3, 2.4, .6, '#5e3d22', 0, 1.2, 0); for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) cyl(sv, .08, .5, k % 2 ? '#e7ddc4' : '#d8c8a0', -1.2 + k * .4, .5 + r * .55, .12, 6).rotation.z = PI / 2;
        K.house(-19, 9, PI / 2, 'cyc', 1); K.house(4, 17, PI, 'cyc', 3);
        for (let i = 0; i < 2; i++) K.critter(makeDog, -3.5 + i * 7, 4, PI + (i ? -.4 : .4), { tint: [['#c8955a', '#1e1a22'], ['#5a3e26', '#141018'], ['#efe6d6', '#2a2430']] });
        for (const [x, z] of [[-24, -2], [24, -16], [-6, -24], [22, 14], [-22, 18]]) K.tree(x, z, 1.1, 'cypress');
      },
      view: { x: 0, z: -3, k: 1.4 }, close: { x: 0, z: 1.5, k: .55 } },
    B: { he: 'מתחם האורקל והאסקלפיון', en: 'The Oracle and the Asklepieion', pad: 30, clear: 40,
      people: { sibyl: [-5.5, -2, PI / 2], telchis: [-14, 12, PI / 2], iaso: [9.5, 1.5, -PI / 2] },
      build(K) {
        // the sacred court: Hecate's basalt temple on the left, Asclepius' white temple on the right, facing each other;
        // the incubation stoa at the back; in the middle the omphalos, where Circe sits on the oracle's tripod
        K.slab(0, 0, 34, 20, '#bdb2a0', 0, { h: .05 });
        K.basalt(-15, -2, PI / 2, .85);
        K.put(PR.makeTownTemple(8, '#5a8a3a'), 15.5, -2, -PI / 2, .85, { noCol: true });
        K.put(PR.makeStoa(22, 5), 0, -15, 0, 1, { noCol: true });
        K.put(PR.makeOmphalos(), 0, -2, 0, 1, { noCol: true });
        const tp = K.grp(0, 2.2); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = tcyl(tp, .04, .04, 1, '#b07a3a', Math.cos(a) * .3, .5, Math.sin(a) * .3, 4); l.rotation.z = Math.cos(a) * .15; } tcyl(tp, .4, .3, .1, '#d9a63a', 0, .98, 0, 10);
        K.fig('circe', 0, 2.2, 0, { sit: true }, { y: K.gy(0, 2.2) + 1.03 - .47 + .05 });
        K.fig('iaso', 9.5, -2.5, -PI / 2, {}, { pose: raise('R', -1.2) });
        // the healer garden on the right: the snake fountain, stone beds of the sick, laurels; braziers each side
        K.put(PR.makeFountain(3), 9, 7, 0, .7, { noCol: true });
        for (let i = 0; i < 3; i++) { const q = K.grp(5 + i * 3, 12, 0); box(q, 1, .5, 2.1, '#dcd3c0', 0, .25, 0); box(q, .9, .1, .5, '#eee8d8', 0, .55, -.75); }
        K.fig(() => makeTemplePriest(13, '#7ab87a'), 14, 10, PI, {});
        for (const [x, c] of [[-4, ['#6a2aff', '#a66bff', '#f0e0ff']], [4, ['#ffd86a', '#fff1b0', '#ffffff']]]) { K.brazier(x, -6, c, c[1], 1.4); K.brazier(x, 6, c, c[1], 1.4); }
        K.put(PR.makePropylaea(2), 0, 16, PI, .6, { noCol: true });
        for (let i = 0; i < 6; i++) { K.tree(-24 + (i % 2) * 2, -14 + i * 5.5, 1, 'cypress'); K.tree(24 - (i % 2) * 2, -14 + i * 5.5, 1, 'olive'); }
      },
      view: { x: 0, z: -1, k: 1.45 }, close: { x: 0, z: 0, k: .55 } },
  },
};

// ------------------------------------------------------------------------------------------- the dev hook
// main.js, online and only with ?mastervil=<job>:<letter>, after installJobPlaces and before the land streams
export function installMasterVillages(g, spec) {
  const [job0, letter0] = String(spec || '').split(':'), job = job0 === 'wizard' ? 'mage' : job0, letter = (letter0 || 'A').toUpperCase();
  const C = CONCEPTS[job]?.[letter], JP = g.jobPlaces; if (!C || !JP) { console.warn('mastervil: no such concept', spec); return null; }
  const h = JP.HALLS[HALL_OF[job]];
  // the land: flat a little wider than the hall's own pad (the den keeps its pit), the trees and the grass kept off
  if (!h.sunk) T.addFlat(h.x, h.z, C.pad, 14, h.y);
  g.world.chunks.reserve(h.x, h.z, C.clear); g.claims.push({ x: h.x, z: h.z, r: C.clear + 6 });
  // the hall's own build swapped for the concept's
  const f = g.world.features.find((q) => q.id === 'jobhall_' + h.id);
  const build = () => { const K = kit(g, h); C.build(K, h); return K.done(); };
  if (f) { if (f.built) g.world.unbuild(f); f.build = build; f.r = Math.max(f.r, 260); }
  // the hall's people: the master is the concept's own (posed); the others stand where it says, the rest stay away
  const c = Math.cos(VIEW), s = Math.sin(VIEW);
  for (const p of JP.people.list) {
    if (p.hall !== h) continue;
    const at = C.people[p.key];
    if (!at || p.key === MASTER[job] || p.key === 'circe' || p.key === 'iaso' && C.people.iaso == null) { p.on = () => false; continue; }
    if (job === 'mage' && p.key === 'iaso' && letter === 'B') { p.on = () => false; continue; } // (B poses her itself)
    const [lx, lz, ry] = at; p.x = h.x + lx * c + lz * s; p.z = h.z - lx * s + lz * c; p.pos.x = p.x; p.pos.z = p.z; p.ry = ry + VIEW;
  }
  const view = (j, close) => { const V = (close ? C.close : C.view) || C.view, w = { x: h.x + V.x * c + V.z * s, z: h.z - V.x * s + V.z * c }; const o = { x: h.x + 34 * s, z: h.z + 34 * c }; return { x: w.x, z: w.z, k: V.k * (close ? 1.3 : 1.75), dy: V.dy || 0, pitch: V.pitch ?? (close ? .7 : undefined), at: [o.x, o.z] }; }; // (she waits off to the camera's side, out of every roof's cut-away)
  g.masterVil = { job, letter, concept: C, hall: h, view };
  return g.masterVil;
}
