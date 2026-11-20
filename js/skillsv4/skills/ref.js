// SKILLS V4, batch 0: the REFERENCE skills, authored complete (data, pose, VFX, SFX; the icon is the sheet's), the recipe the
// batch files (b01.js ... b10.js) copy: docs/skills-rework.md "Skills v4". One of each category from the warrior's jobs 1-2,
// the tutorial's Salmon Toss, the wizard's Mana Bloom (the warrior has no HEAL skill) and Chthonic Crocodile.
//   SKL-000 Salmon Toss (tutorial, STRIKE)   SKL-001 Bronze Cut (STRIKE)        SKL-012 Bronze Cyclone (AOE)
//   SKL-003 War Breath (BUFF)                SKL-010 Aegis Crack (DEBUFF)       SKL-006 Groundhook (CONTROL: pull)
//   SKL-015 Guardian's Debt (GUARD: absorb shield + redirect)                   SKL-009 Phalanx Rush (MOBILITY)
//   SKL-016 Spartan Eclipse (ULTIMATE)       SKL-126 Mana Bloom (party heal + mana)    SKL-192 Chthonic Crocodile (AOE)
//
// An entry: SKL id -> { e, run(c), sfx }
//   e    the cast's data in skillcat.js's catalog format (skillstd.js runs it): tgt, range / radius / arc / width / move, cap,
//        anim (a pose of skillcat.js POSES), dur, hits [{ at, beu, n, every, travel, heavy, once }], cc, buff, tags, el, and
//        the job tables' cost (mana = jobt1data.js manaFor(cost, level, tier), halved by skillrules.js) and cd (WRITTEN, before
//        skillrules.js: an attack reads 0, a blessing x.8; decisions.js FIXED_CD / MOBILITY_CD are read as they are).
//        beu is the JOB TABLES' unit (jobt1data.js: x tierK(level, tier) x JOB_MUL[job], then x.8 on an attack, skillrules.js).
//        desc {he, en, es}: player text (Hebrew neutral toward the player). The name comes from the manifest (names.js).
//   run  fills the cast's timeline: runStd(c, hooks) with the look and sound; everything it shows is a kit piece owned by the
//        cast (skillkit.js), so a cancelled cast leaves nothing behind
//   sfx  { name: audio.js def }: registered with addSfx when the switch installs v4
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { audio } from '../../audio.js';
import { shield, partyHeal, debt, pull } from '../prims.js';
import { glowArc, glowBeam, glowBurst, glowSparks, glowSmoke, groundLight, glowRing, glowStreak, emit } from '../vfx.js';
import { mote, beat, pop } from './b01.js';

const PI = Math.PI;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });

// ------------------------------------------------------------------------------------------------ the soft-glow look (Phase C)
// Roy 18.11, option 2 (docs/skills-rework.md §9): the warrior's skills here are drawn with glow.js (via ../vfx.js), no voxel props;
// the salmon is the one model left (a real fish, the skill's whole joke; Roy 20.11: a 3D salmon, salmonFish below). mote / beat:
// b01.js (a light riding a moving thing, streamed into the one shared particle draw).
// ---- the salmon (Roy 20.11: "The Salmon skill needs real improvement; it looks like a piece of rectangle flying in the air. Make
// it look like a fish."). It was a flat voxel mask (21 x 8 cubes, two deep) set side-on to its flight and spun round it: from the
// game's camera a strip. Now a real 3D Atlantic salmon, built ONCE at module level and pooled: a tapered spindle body of flat-faceted
// rings (the micro-pixel look), a forked tail, dorsal, adipose, pectoral, pelvic and anal fins, an eye each side, a silver-pink flank
// and pale belly under a darker green-blue back, small dark spots on the back and upper flank, a faint scale checker, the gill cover
// and the jaw line; the light baked into its vertex colours. Two meshes (the body; the tail on a joint behind it, for the flex) on
// ONE shared MeshBasicMaterial with voxel()'s own settings (the same program: warm.js links it; transparent, so fxrun.js draws the
// two as one run). +Z is its nose (the runner's lookAt turns +Z along the flight), +Y its back. In flight (visual only: the hit
// still rides the runner's point): nose first along a low arc, nose up then down, tipped well over on its side (ROLL) with a slight
// rocking, the body wagging and the tail whipping a beat behind it. Nothing allocates while it flies; the pooled fish leave the scene with the cast (kit drop) and are
// taken again by the next one (geometry and material never disposed: not the kit's own).
const FC = { back: '#285a63', teal: '#4a8a8c', silver: '#d3dee4', pink: '#f2aea4', belly: '#f8eeea', spot: '#15222a', gill: '#9fb0b8',
  mouth: '#4a3436', fin: '#41666a', finP: '#cf9c95', eye: '#0c1012', iris: '#ead9a0' };
// the body's rings, nose to tail root: [z, half height, half width, centre y] (m, before FISH_K)
const RINGS = [[.5, 0, 0, -.005], [.47, .04, .026, 0], [.42, .068, .042, .004], [.35, .09, .052, .006], [.27, .106, .058, .008], [.18, .114, .061, .008],
  [.09, .115, .06, .006], [0, .108, .056, .004], [-.08, .094, .048, .002], [-.15, .076, .038, 0], [-.21, .058, .028, 0], [-.27, .044, .019, 0],
  [-.32, .036, .014, 0], [-.35, .04, .012, 0]];
// (the tail turns from ring 10, z -.21; the fish x1.35: 1.4 m nose to tail tips, to read at the game's camera; ROLL: it flies tipped
// well over on its side (a thrown fish), so the camera above sees its silver-pink flank and eye, not only the dark back)
const JOINT = 10, FISH_K = 1.35, SEG = 12, ROLL = 1.3;
const FISH = { body: null, tail: null, mat: null, pool: [] };
function fishGeometry(tail) {
  const pos = [], col = [], c = new THREE.Color(), L = new THREE.Vector3(.35, 1, .45).normalize(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const z0 = tail ? RINGS[JOINT][0] : 0;
  const put = (hex, k, ...ps) => { c.set(hex); for (const p of ps) { pos.push(p[0], p[1], p[2] - z0); col.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)); } };
  const lit = (nx, ny, nz) => .62 + .5 * Math.max(0, nx * L.x + ny * L.y + nz * L.z);
  const flat = (hex, p0, p1, p2, k = 1) => { a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]); n.crossVectors(a, b).normalize();
    put(hex, k * (.66 + .42 * Math.abs(n.dot(L))), p0, p1, p2); }; // (a fin: seen from either side)
  // the body: rings of SEG flat faces, coloured by where the face looks (its height round the ring)
  const r0 = tail ? JOINT : 0, r1 = tail ? RINGS.length - 1 : JOINT;
  const at = (i, j) => { const [z, hh, hw, y] = RINGS[i], t = j / SEG * PI * 2; return [hw * Math.sin(t), y + hh * Math.cos(t), z]; };
  for (let i = r0; i < r1; i++) for (let j = 0; j < SEG; j++) {
    const tm = (j + .5) / SEG * PI * 2, ny = Math.cos(tm), nx = Math.sin(tm);
    let hex = ny > .7 ? FC.back : ny > .45 ? FC.teal : ny > -.12 ? FC.silver : ny > -.55 ? FC.pink : FC.belly, k = 1;
    if (i === 3 && ny < .45 && ny > -.7) hex = FC.gill; // (the gill cover's edge)
    else if (i === 0 && ny < .1 && ny > -.45) hex = FC.mouth; // (the jaw line)
    else if (ny < .45 && ny > -.55 && (i + j) % 2) k = 1.07; // (a faint scale checker on the flank)
    const s = k * lit(nx * .9, ny, (RINGS[i][1] - RINGS[i + 1][1]) * 3), p00 = at(i, j), p01 = at(i, j + 1), p10 = at(i + 1, j), p11 = at(i + 1, j + 1);
    put(hex, s, p00, p10, p11, p00, p11, p01);
  }
  // the small dark spots of the back and upper flank: a diamond each, a hair proud of the skin
  for (let i = tail ? JOINT : 2; i < (tail ? JOINT + 2 : JOINT); i++) for (const t of [.42, .78, 1.12]) for (const sx of [-1, 1]) {
    if (((i * 5 + t * 10 + (sx > 0 ? 1 : 0)) | 0) % 3 === 0) continue;
    const [za, ha, wa, ya] = RINGS[i], [zb, hb, wb, yb] = RINGS[i + 1], f = ((i * 7 + t * 13) % 5) / 10 + .3, z = za + (zb - za) * f, hh = ha + (hb - ha) * f, hw = wa + (wb - wa) * f, y = ya + (yb - ya) * f;
    const th = sx * t, cx = (hw + .003) * Math.sin(th), cy = y + (hh + .003) * Math.cos(th), tx = hw * Math.cos(th), ty = -hh * Math.sin(th), tl = Math.hypot(tx, ty) || 1, d = .011;
    const A = [cx, cy, z + d * 1.3], B = [cx + tx / tl * d, cy + ty / tl * d, z], C = [cx, cy, z - d * 1.3], D2 = [cx - tx / tl * d, cy - ty / tl * d, z];
    put(FC.spot, 1, A, B, C, A, C, D2);
  }
  if (!tail) {
    for (const sx of [-1, 1]) { // the eyes: a pale ring round a black pupil, a hair proud of the head; then the paired fins
      const ex = sx * .046, ey = .02, ez = .425, hex6 = (r, x, hx) => { for (let q = 0; q < 6; q++) { const u = q / 6 * PI * 2, v = (q + 1) / 6 * PI * 2;
        put(hx, 1, [x, ey, ez], [x, ey + r * Math.cos(u), ez + r * Math.sin(u)], [x, ey + r * Math.cos(v), ez + r * Math.sin(v)]); } };
      hex6(.021, ex + sx * .002, FC.iris); hex6(.012, ex + sx * .005, FC.eye);
      flat(FC.finP, [sx * .05, -.045, .32], [sx * .047, -.062, .27], [sx * .135, -.125, .19]); // pectoral
      flat(FC.finP, [sx * .04, -.092, .03], [sx * .036, -.098, -.02], [sx * .085, -.145, -.065]); // pelvic
    }
    const D = [[0, .108, .13], [0, .205, .035], [0, .168, -.055], [0, .104, -.02]]; // dorsal
    flat(FC.fin, D[0], D[1], D[2]); flat(FC.fin, D[0], D[2], D[3]); flat(FC.spot, [0, .15, .06], [0, .17, .035], [0, .145, .02], 1.1);
    flat(FC.fin, [0, .07, -.13], [0, .1, -.18], [0, .056, -.2]); // adipose
    flat(FC.finP, [0, -.07, -.1], [0, -.135, -.155], [0, -.105, -.19]); flat(FC.finP, [0, -.07, -.1], [0, -.105, -.19], [0, -.05, -.19]); // anal
  } else { // the forked tail
    const pt = [0, .045, -.33], pb = [0, -.045, -.33], top = [0, .155, -.53], notch = [0, 0, -.43], bot = [0, -.145, -.52];
    flat(FC.fin, pt, top, notch); flat(FC.fin, pt, notch, pb, .95); flat(FC.fin, pb, notch, bot, .9); flat(FC.spot, [0, .06, -.38], [0, .09, -.42], [0, .05, -.41], 1.1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere(); g.userData.cached = true; return g;
}
// the shared pieces (made on first use) and a free pooled fish, its pose reset
function fishParts() {
  if (!FISH.mat) {
    FISH.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: true, fog: false, side: THREE.DoubleSide, forceSinglePass: true }); // (voxel()'s settings: its program)
    FISH.body = fishGeometry(false); FISH.tail = fishGeometry(true);
  }
  return FISH;
}
export function salmonFish() {
  for (const f of FISH.pool) if (!f.parent) { const u = f.userData; u.swim.position.set(0, 0, 0); u.swim.rotation.set(0, 0, 0); u.body.rotation.set(0, 0, 0); u.tail.rotation.set(0, 0, 0); return f; }
  const P = fishParts(), grp = new THREE.Group(), swim = new THREE.Group(), body = new THREE.Mesh(P.body, P.mat), tail = new THREE.Mesh(P.tail, P.mat);
  body.renderOrder = tail.renderOrder = 3; tail.position.z = RINGS[JOINT][0]; body.add(tail); swim.add(body); swim.scale.setScalar(FISH_K); grp.add(swim);
  grp.name = 'salmon'; grp.userData.swim = swim; grp.userData.body = body; grp.userData.tail = tail; FISH.pool.push(grp);
  return grp;
}
// a mesh in the fish's material (warm.js links its program before her first cast)
export const salmonSample = () => { const P = fishParts(); return new THREE.Mesh(P.tail, P.mat); };
const HOOK = '#f0b060';
// the eclipse's dark disc: a soft glow that covers (solid) in near-black bronze, emitted after its gold so it lies over it
const MS0 = { p: { x: 0, y: 0, z: 0 }, life: .18, size: 1.9, shape: 1, c0: [.08, .055, .035], c1: [.07, .05, .03], e: 1, solid: .95 };

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ---- Salmon Toss: a real salmon spun out of her hand, arcing over a short range, a wet slap and a splash
  'SKL-000': {
    e: { tgt: 'proj', range: 6, speed: 15, cap: 1, los: true, anim: 'throw', dur: .5, el: 'water', tags: ['physical', 'projectile', 'single'],
      hits: [{ at: .26, beu: 1.06, travel: true }], cost: 8, cd: 4, // (1.06 x .8 = the manifest's .85 of a basic blow; 4 s: decisions.js FIXED_CD)
      desc: L('זריקת סלמון אטלנטי אמיתי לטווח קצר-בינוני. נזק צנוע אך מורגש. הכישור הראשון של כל דמות.', 'Throw a real Atlantic salmon at short to medium range. Modest but noticeable damage. Every character\'s first skill.', 'Lanza un salmón atlántico de verdad a corta o media distancia. Daño modesto pero notable. La primera habilidad de todo personaje.') },
    run(c) {
      play('sv4_000_swing', .8);
      runStd(c, {
        launch(c, from) {
          // (Roy 20.11: a real salmon, pooled, salmonFish above): nose first on a low arc over its flight time, the body wagging, the tail
          // whipping a beat behind, a slight roll. Only its inner pieces move here; the runner places and aims the group.
          const grp = salmonFish(), u = grp.userData, T = (c.e.range || 12) / (c.e.speed || 20);
          grp.position.set(from.x, from.y, from.z);
          return c.kit.add(grp, 1.2, (e) => { const k = Math.min(1, e.t / T), w = e.t * 30;
            u.swim.position.y = Math.sin(k * PI) * .3; u.swim.rotation.x = -Math.cos(k * PI) * .3; u.swim.rotation.z = ROLL + Math.sin(e.t * 9) * .18;
            u.body.rotation.y = Math.sin(w) * .2; u.tail.rotation.y = Math.sin(w - 1.2) * .6; });
        },
        fly(c, pos, dir) { if (Math.random() < .5) mote(c.g, pos.x, pos.y, pos.z, '#bfe8ff', .1, .35, 1, 1, 0, -1, 0); void dir; }, // (drops shaken off it)
        contact(c, P, foe) {
          const Y = foe ? foe.pos.y + 1 : P.y;
          pop(c, { x: P.x, y: Y, z: P.z }, '#3aa8f0', .8); glowBurst(c, { x: P.x, y: Y, z: P.z }, { color: '#6ac0f0', size: 1, r: 1.3, n: 12, speed: 4, ring: false }); // (the splash: a burst of sea light, drops flung)
          c.kit.groundMark({ x: P.x, y: P.y, z: P.z }, { kind: 'venom', r: .6, color: '#7fc8e8', life: 1.1 }); // (a splash of drops)
          play(foe ? 'sv4_000_slap' : 'sv4_000_splash'); if (foe) c.g.hitstop?.(.03);
        },
      });
    },
    sfx: {
      sv4_000_swing: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 700], [.18, 1500]], a: .02, d: .14, v: .3 }); } },
      sv4_000_slap: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3200], [.08, 700]], a: .001, d: .09, v: .9 }); A.tone(t, { fc: [[0, 210], [.08, 120]], d: .08, v: .3 }); A.crinkle(t + .02, .14, .25, 2400, 1.2); } },
      sv4_000_splash: { rv: .25, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, fc: [[0, 2200], [.25, 900]], a: .005, d: .25, v: .5 }); A.crinkle(t, .3, .3, 3000, 1); } },
    },
  },

  // ---- Bronze Cut (STRIKE): one short, sharp cut ahead; a bronze arc and sparks where it bites
  'SKL-001': {
    e: { tgt: 'melee', range: 2.8, arc: 1.3, cap: 1, los: true, anim: 'sweep', dur: .45, el: 'physical', tags: ['physical', 'single'],
      hits: [{ at: .2, beu: 1.6 }], cc: [{ k: 'stagger', dur: .3, elite: .5, boss: 0 }], cost: 14,
      desc: L('חיתוך קדמי קצר וחד באויב אחד. אויב רגיל מתנודד לרגע.', 'One short, sharp cut at a single foe ahead. An ordinary foe reels for a moment.', 'Un corte corto y preciso a un enemigo delante. Un enemigo normal se tambalea un instante.') },
    run(c) {
      play('sv4_001_whoosh', .9);
      const p = c.p;
      // one short sharp gold crescent, a little diagonal, through the foe; a small burst where it bites
      c.at(.12, null, () => glowArc(c, at(p, p.facing, 0, 1.15), p.facing, { r0: .55, r1: 3.3, span: 1.7, roll: -.35, thick: 1, color: '#ffb850', head: .13, tail: 1.4, life: .55, n: 20 }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0], P = tg ? { x: tg.pos.x, y: tg.pos.y + 1.05, z: tg.pos.z } : at(p, p.facing, 1.8, 1.05);
          if (tg) pop(c, P, '#ffb850', .9); glowBurst(c, P, { color: '#ffcf70', size: tg ? 1.1 : .8, r: 1.3, n: tg ? 12 : 6, speed: 5 });
          play(tg ? 'sv4_001_hit' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_001_whoosh: { rv: .08, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.6, fc: [[0, 900], [.12, 2600]], a: .01, d: .1, v: .32 }); } },
      sv4_001_hit: { rv: .2, f(A, t) { A.metal(t, 1180, [1, 2.7, 4.1], [.5, .25, .12], [.4, .25, .15], .1); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .1, v: .7 }); } },
      sv4_001_miss: { rv: .1, f(A, t) { A.nz(t, { type: 'highpass', f: 2400, d: .06, v: .15 }); } },
    },
  },

  // ---- Bronze Cyclone (AOE): she spins three times, a bronze ring tearing round her, a blow on everyone near each turn
  'SKL-012': {
    e: { tgt: 'around', radius: 3.2, cap: 8, los: true, anim: 'whirl', dur: .95, el: 'earth', tags: ['physical', 'aoe'],
      hits: [{ at: .22, beu: .8, n: 3, every: .22 }], cost: 30,
      desc: L('שלוש סיבובים מהירים: טבעת ארד נקרעת סביבך ופוגעת בכל אויב קרוב בכל סיבוב.', 'Three fast turns: a bronze ring tears round you and strikes every foe near you on each turn.', 'Tres giros rápidos: un anillo de bronce gira a tu alrededor y golpea a cada enemigo cercano en cada vuelta.') },
    run(c) {
      const p = c.p;
      // three turns, each a near-whole ring of bronze light sweeping round her at the waist (a new start each turn), its ring of
      // light on the ground; the ground cracks on the third
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          glowArc(c, { x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }, p.facing + i * 2.1, { r0: .7, r1: 3.5, span: 5.4, thick: .9, lift: .12, color: '#ffc060', head: .16, tail: 1.2, life: .26, n: 18 });
          glowRing(c, p.pos, { color: '#e0a850', r0: .6, r: 3.4, life: .35, e: 1.3 });
          if (i === 2) c.kit.groundMark(p.pos, { kind: 'crack', r: 2.4, color: '#c89048', life: 1.2 });
          play('sv4_012_spin', .7 + i * .15);
        },
      });
    },
    sfx: {
      sv4_012_spin: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [.18, 1400], [.22, 600]], a: .03, d: .2, v: .35 }); A.metal(t + .05, 880, [1, 2.4], [.2, .1], [.2, .1], .05); } },
    },
  },

  // ---- War Breath (BUFF): a deep breath; a gold war-light rises round her and her blows grow stronger for 10 s
  'SKL-003': {
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'fire', tags: ['buff'], buff: { power: .2, dur: 10, group: 'offense', rank: 1 }, cost: 26, cd: 20,
      desc: L('נשימת קרב עמוקה: כוח ההתקפה עולה ב-20% למשך 10 שניות.', 'A deep battle breath: your attack power rises by 20% for 10 s.', 'Un hondo aliento de guerra: tu poder de ataque sube un 20 % durante 10 s.') },
    run(c) {
      play('sv4_003_breath', .9);
      // a deep breath: a gold ring wall rises round her and gold sparks rise through it
      runStd(c, { buffAt: .3, buff(c) {
        const P = c.p.pos; c.kit.wall(P, { color: '#ff8a2a', r0: .3, r1: 1.8, h: 1.6, layers: 3, life: .6, hot: .4 });
        glowSparks(c, { x: P.x, y: P.y + .2, z: P.z }, { color: '#ffb84a', n: 20, speed: 1.6, up: 6, gravity: .2, life: .9 });
        pop(c, { x: P.x, y: P.y + 1.3, z: P.z }, '#ff9a3a', 1.2); // (the breath drawn: a flame of war light round her, embers rising)
        play('sv4_003_roar', .8);
      } });
    },
    sfx: {
      sv4_003_breath: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 400], [.3, 900]], a: .15, d: .2, v: .25 }); } },
      sv4_003_roar: { rv: .35, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.3, 150]], a: .03, d: .35, v: .12, filt: ['lowpass', 900] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .3, v: .4 }); } },
    },
  },

  // ---- Aegis Crack (DEBUFF): a shield rim driven into the foe's guard; its armour cracks: it takes more damage for 6 s
  'SKL-010': {
    e: { tgt: 'melee', range: 2.7, arc: 1.2, cap: 1, los: true, anim: 'aegis', dur: .55, el: 'earth', tags: ['physical', 'single', 'sunder'],
      hits: [{ at: .24, beu: 1.9, heavy: true }], cc: [{ k: 'mark', dur: 6 }], cost: 22,
      desc: L('מכת שפת מגן שסודקת את השריון: האויב מקבל יותר נזק מכל מקור למשך 6 שניות.', 'A blow with the shield\'s rim that cracks the armour: the foe takes more damage from every source for 6 s.', 'Un golpe con el borde del escudo que agrieta la armadura: el enemigo recibe más daño de toda fuente durante 6 s.') },
    run(c) {
      const p = c.p, F = { x: 0, y: 0, z: 0 };
      play('sv4_010_lift', .8);
      // the shield rim: an upright ring of bronze light driven forward into the foe's guard (a whole crescent rolled upright)
      const rim = (q) => { const P = at(p, p.facing, .6 + q * .9, 1.1); F.x = P.x - Math.sin(p.facing) * .55; F.y = P.y; F.z = P.z - Math.cos(p.facing) * .55; return F; };
      const ent = glowArc(c, rim(0), p.facing, { r0: .6, r1: 1.15, span: 6.2, roll: PI / 2, thick: 1.4, lift: 0, color: '#ffd080', head: .1, tail: 1.2, life: .45, light: false, follow: () => rim(Math.min(1, c.t / .22)) });
      { const u0 = ent.upd; ent.upd = (e, k, dt, cam) => { const r = u0(e, k, dt, cam); e.obj.rotation.y = p.facing; return r; }; }
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0]; if (!tg) return;
          const P = { x: tg.pos.x, y: tg.pos.y, z: tg.pos.z };
          pop(c, { x: P.x, y: P.y + 1.1, z: P.z }, '#ffc050', 1.1); glowBurst(c, { x: P.x, y: P.y + 1.1, z: P.z }, { color: '#ffe08a', size: 1.4, r: 1.8, n: 16, speed: 5, rays: 6 });
          c.kit.groundMark(P, { kind: 'crack', r: .9, color: '#e0b070', life: 1.6 });
          play('sv4_010_crack'); c.g.hitstop?.(.05); c.g.shake?.(.12);
        },
      });
    },
    sfx: {
      sv4_010_lift: { rv: .1, f(A, t) { A.crinkle(t, .15, .25, 1800, 1.4); } },
      sv4_010_crack: { rv: .3, f(A, t) { A.metal(t, 520, [1, 2.2, 3.7], [.6, .3, .2], [.6, .4, .3], .12); A.crk(t, .2, [120, 20], .3, 2600); A.tone(t, { fc: [[0, 140], [.15, 60]], d: .15, v: .4 }); } },
    },
  },

  // ---- Groundhook (CONTROL): a bronze hook flung along the ground; it bites the foes in its line and drags them to her feet
  'SKL-006': {
    e: { tgt: 'line', range: 7, width: 1.6, cap: 4, los: true, anim: 'slam', dur: .6, el: 'earth', tags: ['physical', 'control', 'pull'],
      hits: [{ at: .3, beu: .6 }], cc: [{ k: 'root', dur: .6, elite: .5, boss: 0 }], cost: 18,
      desc: L('וו ארד נזרק לאורך הקרקע, ננעץ באויבים שבקו וגורר אותם אליך. הם נתקעים במקום לרגע.', 'A bronze hook flung along the ground bites the foes in its line and drags them to you. They are held in place for a moment.', 'Un garfio de bronce lanzado a ras de suelo muerde a los enemigos en su línea y los arrastra hacia ti. Quedan sujetos un instante.') },
    run(c) {
      const p = c.p, f = p.facing, g = c.g;
      play('sv4_006_throw', .8);
      // the hook: a bright head of light flung 7 m along the ground, a flat bronze line of light behind it; it bites and drags
      const a = at(p, f, .5, .3), b = at(p, f, 7, .3);
      glowBeam(c, a, b, { w: 1.3, flat: true, reach: .3, life: .7, color: '#ffb850' });
      const st = { a: 0 }; c.kit.add(null, .42, (e, k, dt) => { if (!beat(st, dt, .05)) return; const q = Math.min(1, e.t / .3), H = at(p, f, .5 + q * 6.5, .35); mote(g, H.x, H.y, H.z, '#ffd080', 1.1, .12, 1, 1.3); mote(g, H.x, H.y, H.z, '#fff0c0', .4, .08, 4, 1.3); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const to = at(p, p.facing, 1.2, 0);
          pull(c, foes, to, { amt: 5.5 });
          c.kit.groundMark(at(p, p.facing, 3.5, 0), { kind: 'crack', r: 1.6, color: '#a87038', life: 1, rot: p.facing });
          glowSparks(c, at(p, p.facing, 3.5, .2), { color: HOOK, n: 14, speed: 3.5, life: .45 }); for (const e of foes) pop(c, { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }, '#ffb850', .8, { ground: false });
          play(foes.length ? 'sv4_006_drag' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_006_throw: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1800], [.3, 700]], a: .01, d: .3, v: .25 }); A.metal(t, 1500, [1, 2.9], [.2, .1], [.15, .1], .05); } },
      sv4_006_drag: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 500], [.4, 200]], a: .02, d: .4, v: .6 }); A.crk(t, .35, [60, 20], .25, 1500, 'bandpass'); } },
    },
  },

  // ---- Guardian's Debt (GUARD): she raises her shield over the party: a bronze shell absorbs blows for her, and for 8 s a
  // third of every blow her party near her takes is hers instead (prims.js shield + debt)
  'SKL-015': {
    e: { tgt: 'self', anim: 'fate', dur: .6, el: 'earth', tags: ['guard', 'shield', 'party'], buff: { guard: .15, dur: 8, group: 'defense', rank: 1 }, cost: 30, cd: 24,
      desc: L('מגן הארד מורם: מגן בולע נזק של 12% מהבריאות שלך (על הדמות בלבד), ובמשך 8 שניות שליש מכל מכה שחבר קרוב בחבורה סופג עובר אליך. בזמן הזה הנזק שאתה מקבל קטן ב-15%.', 'Your bronze shield is raised: a shell on you alone absorbs damage worth 12% of your health, and for 8 s a third of every blow a party member near you takes is yours instead. Meanwhile you take 15% less damage.', 'Alzas tu escudo de bronce: un caparazón solo sobre ti absorbe daño por el 12 % de tu salud y durante 8 s un tercio de cada golpe que recibe un miembro cercano del grupo pasa a ti. Mientras, recibes un 15 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_015_raise', .9);
      runStd(c, { buffAt: .28, buff(c) {
        shield(g, { pct: .12, time: 8 }); debt(g, { share: .33, time: 8, r: 10 });
        // a bronze crest on the ground under her and a ring wall of its light rolling out over the party
        c.kit.groundMark(p.pos, { kind: 'shield', r: 2.2, color: '#e0a850', life: 1.2, grow: .3, rot: p.facing });
        c.kit.wall(p.pos, { color: '#ffd070', r0: .5, r1: 10, h: .6, layers: 2, life: .7 });
        pop(c, { x: p.pos.x, y: p.pos.y + 2, z: p.pos.z }, '#ffd070', 1.3); glowSparks(c, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, { color: '#ffd070', n: 16, speed: 3, up: 3, life: .7 }); // (her shield raised: a bronze sun over her, sparks flung over the party)
        play('sv4_015_bond', .8);
      } });
    },
    sfx: {
      sv4_015_raise: { rv: .2, f(A, t) { A.metal(t, 440, [1, 2.01, 3.4], [.4, .25, .1], [.8, .5, .3], .1); } },
      sv4_015_bond: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.5, 440]], a: .05, d: .5, v: .08 }); A.tone(t + .06, { w: 'triangle', fc: [[0, 495], [.5, 660]], a: .05, d: .45, v: .05 }); } },
    },
  },

  // ---- Phalanx Rush (MOBILITY): behind her shield she rushes 8 m; the foes in the way are shoved aside, nobody is struck
  'SKL-009': {
    e: { tgt: 'dash', move: 8, width: 1.6, cap: 6, anim: 'dash', dur: .55, el: 'earth', tags: ['movement', 'mobility', 'shield'], iframes: .25, hits: [], cost: 24, cd: 4,
      desc: L('הסתערות של 8 מטרים מאחורי המגן. אויבים בדרך נהדפים הצידה, בלי נזק.', 'An 8 m rush behind your shield. Foes in the way are shoved aside, with no damage.', 'Una carga de 8 m tras tu escudo. Los enemigos del camino son apartados, sin daño.') },
    run(c) {
      const p = c.p, shoved = new Set();
      play('sv4_009_go', .9);
      runStd(c, {
        dashStart(c) { c.kit.afterimage(p.rig, { color: '#e0a850', op: .4, life: .3 }); glowStreak(c, at(p, p.facing, .6, 1), p.facing, { len: 4, life: .24, size: .36, color: '#ffc860', e: 1.8 }); pop(c, at(p, p.facing, .4, 1), '#ffc860', .9, { ground: false }); },
        dashStep(c, pos) {
          mote(c.g, pos.x, pos.y + 1, pos.z, '#ffc860', 1.3, .25, 1, 1.1); mote(c.g, pos.x + Math.sin(p.facing) * .7, pos.y + 1, pos.z + Math.cos(p.facing) * .7, '#fff0c0', .7, .1, 4, 1.2); mote(c.g, pos.x, pos.y + .05, pos.z, '#ffb850', 1.6, .3, 7, .5); if (Math.random() < .6) mote(c.g, pos.x + (Math.random() - .5) * .5, pos.y + .2, pos.z + (Math.random() - .5) * .5, '#c8a878', .45, .5, 3, 1, 0, .4, 0); // (her gold wake, dust in it)
          for (const e of c.core.targets({ kind: 'circle', x: pos.x, z: pos.z, r: 1.2, cap: 6, los: false })) if (!shoved.has(e)) { shoved.add(e); c.core.cc(c, e, { k: 'push', amt: 2.2, side: true, elite: .5, boss: 0 }, pos); glowSparks(c, { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }, { color: '#ffd080', n: 5, speed: 3, life: .3 }); play('sv4_009_shove', .6); }
        },
        dashEnd(c, pos) { c.kit.wall(pos, { color: '#ffd080', r0: .4, r1: 2.4, h: .9, life: .35 }); pop(c, { x: pos.x, y: pos.y + 1, z: pos.z }, '#ffc860', 1); glowSmoke(c, pos, { force: true, n: 3, r: .8, color: '#b8a080', warm: '#d8c0a0', size: .5 }); },
      });
    },
    sfx: {
      sv4_009_go: { rv: .1, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 900]], a: .02, d: .4, v: .5 }); } },
      sv4_009_shove: { rv: .2, f(A, t) { A.tone(t, { fc: [[0, 160], [.1, 70]], d: .1, v: .35 }); A.metal(t, 700, [1, 2.3], [.25, .1], [.2, .1], .06); } },
    },
  },

  // ---- Spartan Eclipse (ULTIMATE): a black bronze disc swallows the sun over her; it falls, then breaks in a blinding ring
  'SKL-016': {
    e: { tgt: 'around', radius: 5.5, cap: 10, los: true, tele: true, anim: 'ult', dur: 2.1, el: 'celestial', tags: ['physical', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: .95, beu: 1.0 }, { at: 1.5, beu: 2.0, heavy: true }], cc: [{ k: 'stun', dur: 1, elite: .5, boss: 0 }], cost: 250, cd: 90,
      desc: L('מגן ארד שחור מכסה את השמש: הוא נופל ומכה סביבך, ואז מתנפץ בטבעת אור מסנוורת שמהממת אויבים.', 'A black bronze shield covers the sun: it falls and strikes round you, then shatters in a blinding ring of light that stuns foes.', 'Un escudo de bronce negro cubre el sol: cae y golpea a tu alrededor, y luego estalla en un anillo de luz cegadora que aturde a los enemigos.') },
    run(c) {
      const p = c.p, g = c.g, top = { x: p.pos.x, y: p.pos.y + 6, z: p.pos.z };
      play('sv4_016_dark', 1);
      // the eclipse: a dark disc swallowing a gold sun over her (a gold halo and corona flare, a soft dark disc covering its
      // heart, streamed), falling onto her; at the first blow a dark ring wall and the ground cracking, at the second it breaks
      // in a blinding ring: a wall of white-gold light, the rune ring and the ultimate's ray burst
      const st = { a: 0 };
      c.kit.add(null, 1.6, (e, k, dt) => {
        if (!beat(st, dt, .05)) return; const t = e.t, q = Math.min(1, t / .95), y = top.y - q * q * 5, op = t < 1.35 ? 1 : Math.max(0, 1 - (t - 1.35) / .2), sz = 1 + q * .5;
        mote(g, top.x, y, top.z, '#ffb83a', 2.4 * sz * op, .05, 1, .5); mote(g, top.x, y, top.z, '#ffe890', 3 * sz * op, .04, 4, .4);
        MS0.p.x = top.x; MS0.p.y = y; MS0.p.z = top.z; MS0.size = 1.7 * sz * op; MS0.e = .5; emit(g, MS0);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          if (h.beu < 2) { c.kit.wall(p.pos, { color: '#5a3a1a', r0: .5, r1: 5.5, h: .8, layers: 3, life: .45, light: false }); c.kit.groundMark(p.pos, { kind: 'crack', r: 3.6, color: '#c89048', life: 2.4 }); glowSmoke(c, p.pos, { n: 5, r: 3, size: .7 }); play('sv4_016_fall'); g.shake?.(.35); return; }
          c.kit.wall(p.pos, { color: '#fff2c0', r0: .8, r1: 6.5, h: 1.4, layers: 3, life: .55, light: false });
          c.kit.runeRing(p.pos, { r: 6.5, life: .7, color: '#ffd24a', spin: 1.4 });
          glowBurst(c, { x: p.pos.x, y: p.pos.y + 1.8, z: p.pos.z }, { color: '#ffd24a', size: 3.6, r: 6, n: 20, speed: 8, rays: 14, i: 8 });
          g.flash?.(.12, '#fff2c0'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_016_burst');
          void i; void ctr;
        },
      });
    },
    sfx: {
      sv4_016_dark: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.9, 42]], a: .2, d: .8, v: .14, filt: ['lowpass', 400] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 250, a: .3, d: .7, v: .4 }); } },
      sv4_016_fall: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 90], [.3, 35]], a: .002, d: .35, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .35, v: .9 }); A.crk(t, .3, [90, 10], .3, 1800); } },
      sv4_016_burst: { rv: .6, f(A, t) { A.metal(t, 660, [1, 1.5, 2.25, 3.4], [.5, .35, .25, .15], [1.2, .9, .6, .4], .14); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1200], [.5, 4000]], a: .003, d: .5, v: .5 }); } },
    },
  },

  // ---- Mana Bloom (the wizard's job 1, shared by both callings: decisions.js DESIGN): a lotus of light opens at her feet; she
  // and the allies near her heal a little over 4 s, and her mana flows back
  'SKL-126': {
    e: { tgt: 'self', anim: 'heal', dur: .6, el: 'water', tags: ['heal', 'party', 'magic'], heal: { party: true }, cost: 20, cd: 18,
      desc: L('לוטוס של אור נפתח מתחת לרגליים: אתה והחברים הקרובים מתרפאים ב-12% מהבריאות במשך 4 שניות, ו-10% מהמאנה חוזרת אליך.', 'A lotus of light opens at your feet: you and the allies near you heal 12% of your health over 4 s, and 10% of your mana flows back.', 'Un loto de luz se abre a tus pies: tú y los aliados cercanos curáis un 12 % de la salud en 4 s, y recuperas un 10 % de maná.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_126_bloom', .9);
      runStd(c, {}); // (the pose and the cast's length; a heal with no pct of its own has no buff step there: its own moment below)
      c.at(.25, 'launch', () => {
        partyHeal(g, { pct: .12, time: 4, every: 1, r: 10, mana: .1, manaTime: 2 });
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 1.8, color: '#8affd0', life: 2, grow: .4 });
        c.kit.runes(p.pos, { n: 6, r: 1.1, color: '#6ab8ff', life: 1.4, rise: 1.4, spin: 1.2 });
        c.kit.wall(p.pos, { color: '#8affa0', r0: .4, r1: 10, h: .3, layers: 2, life: .7 });
      });
    },
    sfx: {
      sv4_126_bloom: { rv: .5, f(A, t) { for (const [i, f] of [523, 659, 784, 1047].entries()) A.tone(t + i * .07, { w: 'sine', f, a: .02, d: .5, v: .05 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 3000], [.6, 6000]], a: .1, d: .5, v: .06 }); } },
    },
  },

  // ---- Chthonic Crocodile (AOE, decisions.js PROPOSED): the ground cracks in a ring where she points; a crocodile of the
  // underworld erupts from it and bites every foe inside once (at most 8), throwing the light ones up
  'SKL-192': {
    e: { tgt: 'point', range: 9, radius: 3.5, cap: 8, los: true, tele: true, anim: 'summon', dur: 1.4, el: 'underworld', tags: ['physical', 'aoe', 'summon'],
      hits: [{ at: .75, beu: 5.0, heavy: true, once: 'cast' }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 52,
      desc: L('הקרקע נסדקת במעגל במקום שבחרת: תנין מהעולם התחתון פורץ ממנה ונושך פעם אחת כל אויב בתוך המעגל (עד 8).', 'The ground cracks in a ring where you choose: a crocodile of the underworld erupts from it and bites every foe inside once (8 at most).', 'El suelo se agrieta en un círculo donde eliges: un cocodrilo del inframundo surge de él y muerde una vez a cada enemigo dentro (8 como máximo).') },
    run(c) {
      const g = c.g;
      play('sv4_192_rumble', .9);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.5, life, color: '#ff5a2a' }); c.kit.groundMark(pt, { kind: 'crack', r: 3.2, color: '#ff5a2a', life: 2.2, grow: .5 }); },
        impact(c, h, ctr, foes) {
          const P = { x: ctr.x, y: g.world?.ground?.(ctr.x, ctr.z) ?? ctr.y, z: ctr.z }, f = Math.atan2(c.p.pos.x - P.x, c.p.pos.z - P.z);
          // the crocodile of the underworld: its maw opens under the foes (a deep red light in the ground) and its two rows of
          // bone fangs of light shoot up from either side and close over them; dust and the ground's light
          groundLight(c, P, { color: '#ff3a1a', r: 3.2, life: .8, e: .5, i: 26 });
          for (let j = 0; j < 14; j++) {
            const side = j < 7 ? 1 : -1, u = (j % 7) / 6 - .5, cx = Math.cos(f), cz = -Math.sin(f), x = P.x + cx * side * 1.9 + Math.sin(f) * u * 3.4, z = P.z + cz * side * 1.9 + Math.cos(f) * u * 3.4;
            mote(g, x, P.y + .1, z, '#fff0d0', .34, .34, 2, 1.8, -cx * side * 5, 11, -cz * side * 5, .14);
          }
          glowBurst(c, { x: P.x, y: P.y + .8, z: P.z }, { color: '#ff6a3a', size: 2.2, r: 3, n: 16, speed: 6, ring: false });
          glowSmoke(c, P, { n: 5, r: 2, color: '#6a5040', warm: '#a0705a', size: .6 });
          c.kit.wall(P, { color: '#ff6a3a', r0: .6, r1: 3.6, h: .6, layers: 2, life: .4 });
          g.shake?.(.45); g.hitstop?.(.06); play('sv4_192_bite');
        },
      });
    },
    sfx: {
      sv4_192_rumble: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 120], [.7, 380]], a: .2, d: .5, v: .7 }); A.crk(t + .2, .5, [20, 80], .25, 900, 'bandpass'); } },
      sv4_192_bite: { rv: .35, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .3, v: 1 }); A.tone(t, { fc: [[0, 120], [.25, 45]], a: .002, d: .3, v: .7 }); A.crk(t + .02, .12, 400, .5, 3000); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 180], [.3, 90]], a: .01, d: .3, v: .1, filt: ['lowpass', 1200] }); } },
    },
  },
};
