// BETA ONLINE JOBS (Roy 30.10: "צריך שלכל עבודה יהיה את הMOBILITY סקיל שלה ... MOBILITY סקיל צריך להיות סקיל של עבודה 2 בכל
// מקצוע"; and "no attack should look like, or be in the style of, another"): each job's own movement skill at its tier 2,
// ONLINE ONLY (main.js installs it after the four jobs; the numbers are js/online/jobs/mobility_data.js MOB, the job lock's rows
// are in js/online/jobskills.js, made from it by tools/jobskills_gen.mjs). Each one moves her its own way, with its own pose
// (models.js skillPose 'mob_*', which the other players' figures play too: avatars.js), its own light, sound and icon:
//   war_ajax_rush       Ajax's Tower Rush: behind a tower shield of bronze light she ploughs 9 m along the ground; the foes it
//                       meets are carried before it and thrown aside at the end, staggered (a boss stops her: a clang)
//   arc_hind_tether     the Golden Hind's Tether: a golden arrow bites the ground up to 13 m ahead and its cord pulls her there,
//                       off her feet; she lands light, with the hind's swiftness (+25% speed, 3 s); bronze hoofprints behind
//   rog_echidna_slide   Echidna's Slide: dropped flat as a serpent she slides 8 m, weaving, under their legs; every foe she slides
//                       past is tripped (slowed 40% for 2 s, a common one stumbles); a trail of green-black scales
//   mag_iris_bridge     Iris' Rainbow Bridge: she flies a 10 m arc on a ribbon of the seven colours, out of reach while she flies,
//                       and lands in a burst of prism light
// The rules the four share (glide below): her own moveBy every step (walls, a realm's rock, the colliders, steep slopes), never
// from dry land into deep water or off the map, the way she faced when she cast (the warrior's turns to the nearest foe, as
// every skill does; the other three keep her heading: the stick, the keys, so she can run from a fight), a roll cuts it
// (carry), and another skill too. Non-ultimate: weapons.js's 20% off every cooldown applies by itself.
import * as THREE from '../../three.module.min.js';
import { L } from '../../text.js';
import { SKILLS, EXTRA_ICONS, iconFor } from '../../weapons.js';
import { toSkill } from '../../skillcat.js';
import { catalogTile } from '../../skillicons.js';
import { PACKS, castCatalog } from '../../skillpacks/index.js';
import { addCast } from '../../skills.js';
import { tierOf, alive, blockedAt } from '../../skillcore.js';
import { audio, addSfx, SFX_NAMES } from '../../audio.js';
import { T1, tierK, manaFor } from '../jobt1data.js';
import { MOB } from './mobility_data.js';
import { hitR } from '../../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, v = 1) => { try { audio.sfxPlay(n, { vol: v }); } catch { /* audio not started */ } };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const own = (m) => { m.material.userData.own = true; m.geometry.userData.own = true; return m; };
const glow = (color, op = .6, add = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
const hand = (p, side = 'R') => { const h = p.rig?.['hand' + side]; if (h) { const v = V3(); h.getWorldPosition(v); return v; } return V3(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + 1.25, p.pos.z + Math.cos(p.facing) * .4); };
const SRC = { // (Roy 30.10: never sold; Hermes gives it at the end of the Herald's Road, from job 2: jobs/mobility_quest.js)
  warrior: L('מתנת הרמס בסוף "דרכו של הכרוז" (כירון, מעבודה 2 ורמה 40)', "Hermes' gift at the end of The Herald's Road (Chiron, from job 2 and level 40)"),
  archer: L('מתנת הרמס בסוף "דרכו של הכרוז" (כירון, מעבודה 2 ורמה 40)', "Hermes' gift at the end of The Herald's Road (Chiron, from job 2 and level 40)"),
  rogue: L('מתנת הרמס בסוף "דרכו של הכרוז" (כירון, מעבודה 2 ורמה 40)', "Hermes' gift at the end of The Herald's Road (Chiron, from job 2 and level 40)"),
  mage: L('מתנת הרמס בסוף "דרכו של הכרוז" (כירון, מעבודה 2 ורמה 40; בשתי הדרכים)', "Hermes' gift at the end of The Herald's Road (Chiron, from job 2 and level 40; both paths)"),
};

// ------------------------------------------------------------------------------------------- moving her
export const DEEP = .7; // m of water she will not glide into from shallower ground (she swims from 1.05: entities.js)
// one stride: false when she is stopped (a wall she would only slide along counts as a stop, so she never skates round a corner)
export function stride(g, p, dx, dz) {
  const w = g.world, x = p.pos.x + dx, z = p.pos.z + dz;
  const d0 = w.depthAt?.(p.pos.x, p.pos.z) || 0, d1 = w.depthAt?.(x, z) || 0;
  if (d1 > DEEP && d1 > d0 + .02) return false;
  if (w.inBounds && !w.inBounds(x, z)) return false;
  const ox = p.pos.x, oz = p.pos.z;
  if (!p.moveBy(dx, dz)) return false;
  return Math.hypot(p.pos.x - ox, p.pos.z - oz) >= Math.hypot(dx, dz) * .55;
}
// how far a straight line from `o` along (dx, dz) runs before a wall, a realm's rock, deep water or the map's edge (an arrow's
// bite, the rainbow's end: what she is shown she will reach)
function reach(g, o, dx, dz, max) {
  const w = g.world, d0 = w.depthAt?.(o.x, o.z) || 0;
  for (let s = .4; s <= max + 1e-6; s += .4) {
    const x = o.x + dx * s, z = o.z + dz * s, d = w.depthAt?.(x, z) || 0;
    if (blockedAt(g, x, z) || (d > DEEP && d > d0 + .02) || (w.inBounds && !w.inBounds(x, z))) return Math.max(0, s - .8);
  }
  return max;
}
// carry her from the cast's start along path(k) (a point {x, z} for k 0..1) over T s, from cast time `at`; each frame onStep(k,
// went) ('stop' ends it), then done(went, stopped). Her pose holds, her own walk is held back while she is carried, a roll or
// another skill cuts it (the kit entry dies with the cast), and her lift comes back to the ground whatever happens
function glide(c, { at = 0, T, path, lift = 0, onStep, done }) {
  const p = c.p, g = c.g; c.liftOwner = true;
  c.at(at, 'launch', () => {
    let went = 0, over = false; const f = c.origin.f;
    c.kit.add(null, T + .2, (e) => {
      if (over) return false;
      const k = Math.min(1, e.t / T), q = path(k), ddx = q.x - p.pos.x, ddz = q.z - p.pos.z, want = Math.hypot(ddx, ddz);
      let stopped = false;
      p.skillMove = 1e-3; p.facing = f; // (entities.js: she walks through a skill at skillMove x her pace; held while it carries her)
      if (want > .01) { const n = Math.ceil(want / .25); for (let i = 0; i < n; i++) { if (!stride(g, p, ddx / n, ddz / n)) { stopped = true; break; } went += want / n; } }
      if (lift) p.lift = Math.sin(k * PI) * lift;
      if (onStep?.(k, went) === 'stop') stopped = true;
      if (stopped || k >= 1) { over = true; p.lift = 0; p.skillMove = 0; done?.(went, stopped); return false; }
    });
  });
}
const line = (o, dx, dz, D, ease = (k) => k) => (k) => ({ x: o.x + dx * D * ease(k), z: o.z + dz * D * ease(k) });

// ------------------------------------------------------------------------------------------- shapes
function towerShield() { // Ajax's tower: a tall bronze rectangle of light over seven hides, his black bull's head on it
  const grp = new THREE.Group(), bronze = glow('#e8a84a', .55), rim = glow('#ffe0a0', .8), bull = glow('#2a1408', .85, false);
  const box = (w, h, d, x, y, z, m) => { const b = own(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.clone())); b.position.set(x, y, z); grp.add(b); return b; };
  box(1.15, 1.75, .06, 0, 0, 0, bronze);
  box(1.25, .08, .08, 0, .9, 0, rim); box(1.25, .08, .08, 0, -.9, 0, rim); box(.08, 1.85, .08, -.62, 0, 0, rim); box(.08, 1.85, .08, .62, 0, 0, rim);
  for (let i = 1; i < 7; i++) box(1.1, .02, .07, 0, -.875 + i * .25, -.005, glow('#b07030', .35)); // (the seven hides' seams)
  box(.36, .3, .04, 0, .15, .05, bull); box(.1, .16, .04, -.22, .32, .05, bull); box(.1, .16, .04, .22, .32, .05, bull); box(.2, .12, .04, 0, -.03, .05, bull);
  grp.traverse((o) => { if (o.material) o.material.userData.op = o.material.opacity; });
  return grp;
}
let RAINBOW = null; // the seven bands across a ribbon (made once; never disposed: every ribbon shares it)
const IRIS = ['#ff4a4a', '#ff9a3a', '#ffe04a', '#5ae05a', '#4ab8ff', '#5a5aff', '#c070ff'];
function rainbowTex() {
  if (RAINBOW) return RAINBOW;
  const cv = document.createElement('canvas'); cv.width = 7; cv.height = 1; const x = cv.getContext('2d');
  IRIS.forEach((c, i) => { x.fillStyle = c; x.fillRect(i, 0, 1, 1); });
  RAINBOW = new THREE.CanvasTexture(cv); RAINBOW.magFilter = RAINBOW.minFilter = THREE.NearestFilter; RAINBOW.colorSpace = THREE.SRGBColorSpace;
  return RAINBOW;
}
const PLANE = new THREE.PlaneGeometry(1, 1); PLANE.userData.cached = true;

// ------------------------------------------------------------------------------------------- the four
const NEW = [
  { id: 'war_ajax_rush', el: 'earth', tags: ['movement', 'charge', 'control', 'shield'], aim: 10,
    desc: L('מאחורי מגן מגדל של ארד ואור את חורשת 9 מטרים לאורך האדמה: כל אויב שהמגן פוגש נסחף לפנייך, ובסוף נזרק הצידה ומתנודד. בוס עוצר אותך. לא עוברת דרך קירות.', 'Behind a tower shield of bronze light you plough 9 m along the ground: every foe the shield meets is carried before you, then thrown aside and staggered at the end. A boss stops you. Never through walls.'),
    tgt: 'self', anim: 'mob_towerrush', dur: .75, carry: true, hits: [] },
  { id: 'arc_hind_tether', el: 'light', tags: ['movement', 'arrow', 'speed'], arrow: true, aim: .001,
    desc: L('חץ זהב ננעץ באדמה עד 13 מטרים לפנייך (או בקיר הראשון), והחבל שלו מושך אותך אליו באוויר. את נוחתת קלה כמו האיילה של ארטמיס: 25% מהירות ל־3 שניות.', "A golden arrow bites the ground up to 13 m ahead of you (or the first wall), and its cord pulls you to it through the air. You land as light as Artemis' hind: 25% more speed for 3 s."),
    tgt: 'self', anim: 'mob_tether', dur: .85, carry: true, hits: [] },
  { id: 'rog_echidna_slide', el: 'poison', tags: ['movement', 'control', 'slow'], aim: .001,
    desc: L('את נשמטת שטוחה כמו נחש וגולשת 8 מטרים בפיתולים, מתחת לרגליים של האויבים: כל אויב שאת חולפת לידו מועד (40% איטי ל־2 שניות, ואויב רגיל גם מתנודד). מאחורייך נשאר שובל של קשקשים.', 'You drop flat as a serpent and slide 8 m, weaving, under the foes\' legs: every foe you slide past is tripped (40% slower for 2 s, and a common one stumbles). A trail of scales stays behind you.'),
    tgt: 'self', anim: 'mob_slide', dur: .7, carry: true, hits: [] },
  { id: 'mag_iris_bridge', el: 'celestial', tags: ['movement', 'utility', 'evade'], aim: .001,
    desc: L('איריס פורשת לך גשר של שבעה צבעים: את עפה בקשת של 10 מטרים, ואף מכה לא מגיעה אלייך באוויר. בנחיתה: פרץ של אור מנסרה. לא עוברת דרך קירות.', 'Iris lays a bridge of the seven colours for you: you fly a 10 m arc, and no blow reaches you in the air. On landing: a burst of prism light. Never through walls.'),
    tgt: 'self', anim: 'mob_rainbow', dur: .8, carry: true, hits: [] },
];
const NEW_BY = Object.fromEntries(NEW.map((e) => [e.id, e]));

// ------------------------------------------------------------------------------------------- the looks and the moves
const RUN = {
  war_ajax_rush(c) {
    const p = c.p, g = c.g, o = c.origin, f = o.f, dx = Math.sin(f), dz = Math.cos(f), D = MOB.war_ajax_rush.dist, carried = new Set();
    play('mob_ajax_brace', 1);
    const sh = towerShield(); sh.rotation.order = 'YXZ'; sh.rotation.set(-.4, f, 0); // (leaned back into the rush: its face shows from the camera above)
    c.kit.follow(sh, () => ({ x: p.pos.x + dx * 1.05, y: p.pos.y + 1.0, z: p.pos.z + dz * 1.05 }), .78, (e, k) => {
      const op = (k < .12 ? k / .12 : k > .85 ? (1 - k) / .15 : 1); sh.traverse((m) => { if (m.material) m.material.opacity = m.material.userData.op * op; }); sh.scale.setScalar(.85 + .15 * Math.min(1, k * 6));
    });
    c.kit.runes(p.pos, { n: 3, r: .9, color: '#e8a84a', life: .5, rise: .5, seed: 4 });
    let boss = null, clod = 0;
    glide(c, { at: .1, T: .5, path: line(o, dx, dz, D, (k) => 1 - (1 - k) ** 1.7),
      onStep(k, went) {
        p.inv = Math.max(p.inv || 0, .12); p.knock?.set?.(0, 0, 0); // (her own guard: she is the plough, not the furrow)
        for (const e of g.enemies || []) {
          if (!alive(e) || e.peaceful) continue;
          const rx = e.pos.x - p.pos.x, rz = e.pos.z - p.pos.z, along = rx * dx + rz * dz, side = Math.abs(rx * dz - rz * dx), R = hitR(e);
          if (along < -.2 || along > 1.3 + R || side > .9 + R) continue;
          if (tierOf(e) === 'boss') { boss = e; continue; }
          if (!carried.has(e)) { carried.add(e); c.kit.flash({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .55, z: e.pos.z }, { color: '#ffd08a', r: 1, life: .18 }); play('mob_ajax_clang', .6); }
          const need = 1.25 + R - along; if (need > 0) e.moveBy?.(dx * need, dz * need); // (carried before the shield: walls hold it, as they hold her)
        }
        if ((clod += .016) > .05 && went > .3) { // the furrows: earth thrown up on both sides of the shield
          clod = 0;
          for (const s of [-1, 1]) { const x = p.pos.x + dx * 1.1 + dz * s * .7, z = p.pos.z + dz * 1.1 - dx * s * .7; c.kit.raw.debris({ x, y: g.world.ground(x, z), z }, { n: 2, colors: ['#8a6a48', '#5a4a3a', '#c8a070'], size: .12, speed: 2.4, up: 3, life: .6, a0: f + s * PI / 2 - .4, spread: .8 }); }
        }
        if (boss) return 'stop';
      },
      done(went) {
        const P = { x: p.pos.x + dx * 1.2, y: p.pos.y, z: p.pos.z + dz * 1.2 };
        play(boss ? 'mob_ajax_clang' : 'mob_ajax_stop', 1); g.shake?.(boss ? .35 : .22);
        c.kit.raw.groundMark(p.pos, { kind: 'crack', color: '#5a3a20', r: 1.4, life: 2, rot: f });
        c.kit.raw.wall(P, { color: '#e8a84a', r0: .4, r1: 3.2, h: .8, life: .45, layers: 3 });
        c.kit.raw.impact(P, { color: '#ffd08a', r: 1.6, ringR: 2.2, chips: 8, h: .9, chipColors: ['#8a6a48', '#e8a84a'] });
        if (boss) { c.kit.raw.flash({ x: boss.pos.x, y: boss.pos.y + 1.6, z: boss.pos.z }, { color: '#ffffff', r: 1.8, life: .2 }); g.floatAt?.(p.pos, L('נבלמה!', 'Stopped!'), 'miss', 2.6); }
        for (const e of carried) { if (!alive(e)) continue; c.core.cc(c, e, { k: 'push', amt: 3.2, side: true, elite: .5, boss: 0 }, p.pos); c.core.cc(c, e, { k: 'stagger', dur: .8, elite: .5, boss: 0 }, p.pos); }
        if (carried.size) g.floatAt?.(p.pos, L(`נחרשו: ${carried.size}`, `Ploughed: ${carried.size}`), 'exp', 2.8);
        c.flags.went = +went.toFixed(2); c.flags.carried = carried.size;
      } });
    c.finish(.8);
  },
  arc_hind_tether(c) {
    const p = c.p, g = c.g, o = c.origin, f = o.f, dx = Math.sin(f), dz = Math.cos(f), D = reach(g, o, dx, dz, MOB.arc_hind_tether.dist);
    const A = { x: o.x + dx * (D + .7), z: o.z + dz * (D + .7) }; A.y = g.world.ground(A.x, A.z);
    play('mob_hind_loose', 1); c.flags.planned = +D.toFixed(2);
    // the golden arrow: from her bow hand to its bite in .14 s
    const arrow = own(new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .9, 5), glow('#ffd24a', .95)));
    const head = own(new THREE.Mesh(new THREE.ConeGeometry(.07, .22, 4), glow('#fff2b0', 1))); head.position.y = .55; arrow.add(head);
    const cord = own(new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1, 4), glow('#ffe08a', .8))); let cordOn = false, from = null;
    c.at(.14, null, () => {
      from = hand(p); const to = V3(A.x, A.y + .25, A.z), T = .14;
      c.kit.add(arrow, T + .02, (e, k) => { arrow.position.lerpVectors(from, to, Math.min(1, k)); arrow.lookAt(to); arrow.rotateX(PI / 2); });
      c.kit.trail(() => arrow.position, { color: '#ffd24a', size: .07, life: .25, dur: T, every: .012 });
      c.kit.add(cord, MOB.arc_hind_tether.cast, (e) => { // the cord from her hand to the bite, shortening as it pulls her in
        if (!cordOn) { cord.visible = false; return; } cord.visible = true;
        const a = hand(p), b = V3(A.x, A.y + .25, A.z), m = a.clone().add(b).multiplyScalar(.5), len = a.distanceTo(b);
        cord.position.copy(m); cord.scale.set(1, Math.max(.01, len), 1); cord.lookAt(b); cord.rotateX(PI / 2); cord.material.opacity = .65 + .3 * Math.sin(e.t * 40);
      });
    });
    c.at(.29, null, () => { // the bite: a golden flash where it holds, and a little crown of antlers of light
      cordOn = true; play('mob_hind_bite', .9);
      c.kit.flash({ x: A.x, y: A.y + .4, z: A.z }, { color: '#ffd24a', r: 1.4, life: .25 }); c.kit.shock(A, { color: '#ffe08a', r0: .2, r1: 1.4, life: .35 });
      const keep = own(new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .9, 5), glow('#ffd24a', .95))); keep.position.set(A.x, A.y + .3, A.z); keep.rotation.set(.5, f, 0); c.kit.add(keep, .7);
    });
    let hoof = 0, last = { x: o.x, z: o.z };
    glide(c, { at: .3, T: .4, lift: .9, path: line(o, dx, dz, D, (k) => k * k * (3 - 2 * k)),
      onStep(k, went) {
        p.inv = Math.max(p.inv || 0, .12);
        if (flat(p.pos, last) > 1.5 && k < .95) { // the Ceryneian hind's bronze hoofprints, a pair every stride, fading behind her
          last = { x: p.pos.x, z: p.pos.z }; hoof++;
          for (const s of [-1, 1]) {
            const x = p.pos.x + dz * s * .16 + dx * (s * .12), z = p.pos.z - dx * s * .16 + dz * (s * .12), y = g.world.ground(x, z) + .04;
            const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ color: '#c8902a', transparent: true, opacity: .85, depthWrite: false, fog: false })); m.material.userData.own = true;
            m.rotation.set(-PI / 2, 0, f); m.scale.set(.16, .24, 1); m.position.set(x, y, z);
            c.kit.raw.add(m, 2.2, (e, kk) => { m.material.opacity = .85 * (1 - kk); });
          }
        }
      },
      done(went) {
        cordOn = false; play('mob_hind_land', .9);
        c.kit.raw.flash({ x: p.pos.x, y: p.pos.y + .6, z: p.pos.z }, { color: '#fff2b0', r: 1.4, life: .22 });
        g.fx?.spawn?.(V3(p.pos.x, p.pos.y + .3, p.pos.z), 14, { colors: ['#ffd24a', '#fff2b0', '#c8902a'], speed: 2.4, life: .6, gravity: 3, size: .09 });
        const at = hand(p); g.fx?.spawn?.(at, 8, { colors: ['#ffe08a', '#ffffff'], speed: 3, life: .4, gravity: 4, size: .06 }); // (the cord snaps into sparks)
        c.core.buff(c, { speed: .25, dur: 3, group: 'hind', rank: 1 }, L('האיילה', 'The Hind'));
        c.flags.went = +went.toFixed(2);
      } });
    c.finish(.9);
  },
  rog_echidna_slide(c) {
    const p = c.p, g = c.g, o = c.origin, f = o.f, dx = Math.sin(f), dz = Math.cos(f), D = reach(g, o, dx, dz, MOB.rog_echidna_slide.dist), tripped = new Set();
    play('mob_echidna_hiss', 1); c.flags.planned = +D.toFixed(2); // (the slide ends short of a wall in her line: the weave never takes her round it)
    c.kit.afterimage(p.rig, { color: '#5ac85a', op: .45, life: .4 });
    c.kit.raw.groundMark(o, { kind: 'venom', color: '#3a8a3a', r: .9, life: 1.2 });
    // the weave: two S-bends over the slide, .55 m either side of her line
    const path = (k) => { const e = 1 - (1 - k) ** 1.4, s = Math.sin(k * TAU) * .55 * Math.min(1, k * 5) * Math.min(1, (1 - k) * 5); return { x: o.x + dx * D * e + dz * s, z: o.z + dz * D * e - dx * s }; };
    let last = { x: o.x, z: o.z }, n = 0;
    glide(c, { at: .1, T: .48, path,
      onStep(k, went) {
        p.inv = Math.max(p.inv || 0, .12);
        if (flat(p.pos, last) > .38) { // the scales: green-black, set along her trail, each turned the way she went
          const a = Math.atan2(p.pos.x - last.x, p.pos.z - last.z); last = { x: p.pos.x, z: p.pos.z }; n++;
          const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ color: n % 3 ? '#1e4a24' : '#6ad86a', transparent: true, opacity: .9, depthWrite: false, fog: false })); m.material.userData.own = true;
          m.rotation.set(-PI / 2, 0, a + PI / 4); m.scale.set(.32, .32, 1); m.position.set(p.pos.x, g.world.ground(p.pos.x, p.pos.z) + .04, p.pos.z);
          c.kit.raw.add(m, 1.8, (e, kk) => { m.material.opacity = .9 * (1 - kk * kk); });
          if (Math.random() < .5) g.fx?.spawn?.(V3(p.pos.x, p.pos.y + .2, p.pos.z), 1, { colors: ['#6ad86a', '#1e4a24'], speed: .6, life: .5, gravity: -.5, size: .08 });
        }
        for (const e of g.enemies || []) { // every foe she slides past: tripped
          if (tripped.has(e) || !alive(e) || e.peaceful || flat(e.pos, p.pos) > 1.2 + hitR(e)) continue;
          tripped.add(e);
          c.core.cc(c, e, { k: 'slow', amt: .4, dur: 2, elite: .75, boss: .5 }, p.pos);
          if (tierOf(e) === 'normal') c.core.cc(c, e, { k: 'stagger', dur: .5, elite: 0, boss: 0 }, p.pos);
          c.kit.flash({ x: e.pos.x, y: e.pos.y + .35, z: e.pos.z }, { color: '#8fe05a', r: .9, life: .2 });
          g.floatAt?.(e.pos, L('מעד!', 'Tripped!'), 'miss', (e.T?.height || 1.8) + .3); play('mob_echidna_trip', .7);
        }
      },
      done(went) {
        play('mob_echidna_rise', .8);
        c.kit.raw.shock(p.pos, { color: '#5ac85a', r0: .3, r1: 1.6, life: .4 });
        g.fx?.spawn?.(V3(p.pos.x, p.pos.y + .4, p.pos.z), 12, { colors: ['#5ac85a', '#1e4a24', '#c8ffb0'], speed: 1.8, life: .7, gravity: -1, size: .1 });
        c.flags.went = +went.toFixed(2); c.flags.tripped = tripped.size;
      } });
    c.finish(.75);
  },
  mag_iris_bridge(c) {
    const p = c.p, g = c.g, o = c.origin, f = o.f, dx = Math.sin(f), dz = Math.cos(f), D = reach(g, o, dx, dz, MOB.mag_iris_bridge.dist), H = 2.2;
    play('mob_iris_rise', 1); c.flags.planned = +D.toFixed(2);
    c.kit.runes(p.pos, { n: 7, r: 1.1, color: '#fff2c0', life: .5, rise: .6, seed: 2 });
    for (let i = 0; i < 7; i++) c.kit.flash({ x: o.x + Math.sin(i / 7 * TAU) * .8, y: o.y + .3, z: o.z + Math.cos(i / 7 * TAU) * .8 }, { color: IRIS[i], r: .7, life: .3 });
    // the bridge: flat bands of the seven colours laid along the arc she flies, from where she left to where she is
    const tex = rainbowTex(); let prev = null;
    const lay = () => {
      const cur = { x: p.pos.x, y: p.pos.y + (p.lift || 0) + .05, z: p.pos.z };
      if (prev && Math.hypot(cur.x - prev.x, cur.z - prev.z) > .35) {
        const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .85, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.material.userData.own = true;
        const len = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
        m.position.set((cur.x + prev.x) / 2, (cur.y + prev.y) / 2, (cur.z + prev.z) / 2);
        m.rotation.order = 'YXZ'; m.rotation.set(-PI / 2 - Math.atan2(cur.y - prev.y, Math.hypot(cur.x - prev.x, cur.z - prev.z)), f, 0); m.scale.set(1.1, len + .05, 1);
        c.kit.raw.add(m, 1.4, (e, kk) => { m.material.opacity = .85 * (kk < .5 ? 1 : (1 - kk) * 2); });
        prev = cur;
      } else if (!prev) prev = cur;
    };
    glide(c, { at: .12, T: .55, lift: H, path: line(o, dx, dz, D, (k) => k),
      onStep() { p.inv = Math.max(p.inv || 0, .15); lay(); if (Math.random() < .5) g.fx?.spawn?.(V3(p.pos.x, p.pos.y + (p.lift || 0) + .8, p.pos.z), 1, { colors: [IRIS[(Math.random() * 7) | 0]], speed: .5, life: .5, gravity: 1, size: .08 }); },
      done(went) {
        play('mob_iris_land', 1); lay();
        const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        c.kit.raw.shock(P, { color: '#ffffff', r0: .2, r1: 2.4, life: .45 });
        for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + f; c.kit.raw.flash({ x: P.x + Math.sin(a) * 1.1, y: P.y + .5, z: P.z + Math.cos(a) * 1.1 }, { color: IRIS[i], r: .9, life: .3 }); }
        g.fx?.spawn?.(V3(P.x, P.y + .6, P.z), 16, { colors: IRIS, speed: 2.6, life: .7, gravity: 2, size: .08 });
        c.flags.went = +went.toFixed(2);
      } });
    c.finish(.85);
  },
};

// ------------------------------------------------------------------------------------------- their sounds (audio.js addSfx)
const SFX = {
  mob_ajax_brace: { rv: .3, f(A, t) { A.metal(t, 220, [1, 2.1, 3.3], [.5, .3, .15], [.5, .3, .2], .08); A.nz(t + .05, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.5, 900]], a: .08, d: .55, v: .7 }); } }, // (the shield set, the ground churned)
  mob_ajax_clang: { rv: .45, f(A, t) { A.metal(t, 330, [1, 2.7, 4.1, 5.9], [.6, .35, .2, .1], [.8, .5, .3, .2], .12); A.nz(t, { type: 'bandpass', q: 2, f: 1800, d: .12, v: .4 }); } },
  mob_ajax_stop: { rv: .4, duck: [.2, .6], f(A, t) { A.tone(t, { fc: [[0, 90], [.4, 40]], a: .002, d: .45, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1200], [.4, 200]], a: .002, d: .45, v: .9 }); A.metal(t + .02, 260, [1, 2.4], [.4, .2], [.4, .25], .07); } },
  mob_hind_loose: { rv: .25, f(A, t) { A.tone(t + .12, { w: 'triangle', fc: [[0, 520], [.05, 260]], a: .001, d: .12, v: .25 }); A.nz(t + .13, { type: 'bandpass', q: 4, fc: [[0, 2400], [.18, 5200]], a: .005, d: .2, v: .35 }); } },
  mob_hind_bite: { rv: .35, f(A, t) { A.tone(t, { f: 1568, a: .001, d: .5, v: .06, vib: [9, 20, .05] }); A.tone(t, { f: 2093, a: .001, d: .4, v: .04 }); A.nz(t, { type: 'lowpass', f: 900, d: .08, v: .5 }); } }, // (a bell of gold where it holds)
  mob_hind_land: { rv: .3, f(A, t) { for (let i = 0; i < 4; i++) A.metal(t + i * .07, 1200 + i * 90, [1, 2.3], [.4, .15], [.08, .05], .05); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 3000], [.3, 1200]], a: .002, d: .25, v: .25 }); } }, // (four bronze hooves)
  mob_echidna_hiss: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3500], [.6, 6000]], a: .03, h: .25, d: .35, v: .45, am: [22, .5] }); A.nz(t + .05, { buf: 'brown', type: 'lowpass', f: 400, a: .05, d: .5, v: .5 }); } }, // (a serpent's hiss over the slither)
  mob_echidna_trip: { rv: .2, f(A, t) { A.tone(t, { fc: [[0, 180], [.15, 90]], a: .002, d: .15, v: .3 }); A.crk(t, .1, 80, .15, 3000); } },
  mob_echidna_rise: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 900], [.3, 2600]], a: .02, d: .3, v: .35 }); A.tone(t, { w: 'triangle', fc: [[0, 220], [.3, 440]], a: .02, d: .3, v: .07 }); } },
  mob_iris_rise: { rv: .6, f(A, t) { [523, 587, 659, 784, 880, 988, 1175].forEach((fq, i) => A.tone(t + i * .045, { f: fq, a: .003, d: .5, v: .05 })); A.nz(t, { type: 'highpass', f: 6000, a: .1, d: .5, v: .12 }); } }, // (seven notes up: one a colour)
  mob_iris_land: { rv: .7, f(A, t) { for (const fq of [784, 988, 1175, 1568]) A.tone(t, { f: fq, a: .002, d: .9, v: .045 }); A.crinkle(t, .4, .1, 7000, 2); } },
};

// ------------------------------------------------------------------------------------------- their icons (24 px)
const ICON = {
  war_ajax_rush(d, c) { d.rect(9, 3, 9, 18, '#c8902a'); d.rect(10, 4, 7, 16, '#e8b858'); for (let y = 7; y < 20; y += 3) d.line(10, y, 16, y, '#b07030'); d.rect(11, 8, 5, 4, '#2a1408'); d.p(11, 7, '#2a1408'); d.p(15, 7, '#2a1408'); for (let i = 0; i < 3; i++) d.line(2, 7 + i * 5, 6, 7 + i * 5, c); },
  arc_hind_tether(d, c) { d.rect(19, 1, 4, 22, '#6a4a2a'); d.rect(19, 1, 1, 22, '#8a6a3a'); d.line(10, 6, 19, 6, '#c8a878'); d.poly([[17, 4], [20, 6], [17, 8]], '#fff2b0'); for (let i = 0; i <= 16; i++) { const t = i / 16; d.fp ? d.fp(10 - t * 7, 6 + t * 14 - Math.sin(t * PI) * 5, '#ffe08a') : d.p(10 - t * 7, 6 + t * 14 - Math.sin(t * PI) * 5, '#ffe08a'); } d.disk(3, 20, 2.2, '#c8902a'); for (const [x, y] of [[2, 14], [6, 13]]) d.line(3, 18, x, y, '#ffe08a'); d.p(12, 18, c); }, // (Roy 30.10, no look-alikes: an arrow fast in a wall, the golden cord swinging down to her, not a dart like Snare Arrow's)
  rog_echidna_slide(d, c) { for (let i = 0; i <= 18; i++) { const x = 3 + i, y = 12 + Math.sin(i / 18 * TAU) * 5; d.disk(x, y, 1.6, i % 3 ? '#1e4a24' : '#6ad86a'); } d.disk(21, 12, 2.4, '#3a8a3a'); d.p(22, 11, '#ffe04a'); d.line(23, 13, 24, 14, c); },
  mag_iris_bridge(d, c) { IRIS.forEach((col, i) => d.ring(12, 19, 10 - i * 1.1, col, PI, TAU, 1)); d.disk(19, 9, 2, '#fff2c0'); d.line(19, 11, 18, 14, '#fff2c0'); d.p(4, 19, c); d.p(20, 19, c); },
};

// ------------------------------------------------------------------------------------------- install
export function installJobMobility(g) {
  if (g.jobMobility) return g.jobMobility;
  for (const [n, def] of Object.entries(SFX)) { addSfx(n, def); if (!SFX_NAMES.includes(n)) SFX_NAMES.push(n); } // (here, not at import: the campaign's sound list stays as it is)
  for (const d of NEW) {
    const M = MOB[d.id];
    T1[d.id] = { job: M.job, tier: M.tier, lvl: M.lvl, cd: M.cd, beu: 0, cost: M.cost, cast: M.cast, ...(M.needs ? { needs: M.needs } : {}) }; // (jobt1.js refresh: cooldown and mana by her level and the skill's tier; the job lock reads needs)
    const e = { ...d, name: M.name, lvl: M.lvl, cost: M.cost, budget: 0, slot: 'job', seg: 0, mana: manaFor(M.cost, M.lvl, M.tier), cdS: M.cd, k: tierK(M.lvl, M.tier), ready: true, vfx: 'vfx_' + d.id, sfx: 'sfx_' + d.id, icon: 'icon_' + d.id };
    const s = toSkill(e);
    s.anim = d.anim; s.source = SRC[M.job]; s.cd = M.cd; s.unlock = M.lvl; s.onMove = false; s.carry = true; s.aim = d.aim; s.tags = d.tags;
    s.phase7 = true; s.mobility = true; // (phase7: a skill new in jobs 2-5, tests/jobs_core.mjs counts them)
    SKILLS[d.id] = s;
    PACKS[d.id] = { run: RUN[d.id], icon: ICON[d.id] };
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, true); p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
    iconFor(d.id).catch(() => {});
  }
  g.jobT1?.refresh?.(true);
  return (g.jobMobility = { MOB, NEW: NEW_BY, RUN, stride, reach });
}
