// The horde (round 22, Roy: "more kinds of monster, of every sort, a hundred in all, spread over the map by region").
// The game had 35 kinds (25 that roam or fight in the story, 10 giants and bosses); these are the other 65. Each is built
// from one of nine bodies (four-legged beasts, two-legged folk, fliers, serpents, crawlers, and four one-offs), each body
// with its own parts, colours, size and gait, and each kind fights its own way (entities.js: Enemy, T.feat for the new
// moves: slams, breaths, gazes, dives, burrows, blinks, bursts and calls for young; T.guard, T.heal, T.drain, T.split,
// T.ambush, T.turret, T.zig, T.snare). They come from Greek myth and live where their stories do (spawner.js REGIONS).
// HORDE[id] = { make, animate, height, hy, radius, flying?, quad?, color, splash, stats (the ETYPES base at level 1),
// name, info (the bestiary entry, Hebrew and English), mat (hit sound) }.
import * as THREE from './three.module.min.js';
import { box, tcyl, ball, cone, pivot } from './models.js';
import { PXART, skin } from './pxart.js';
import { VFOES, hairLocks, tailRope, jiggle } from './foestyle.js'; // round 33: the new V look
import { L } from './text.js';
import {
  vfinish as finish, rigBase, phases, weights, layer, toward, glance, eyes, nightKit, glint, tick, seg, rbox, leg, quadBase, applyQuad, hurt,
  biped, bipedBase, applyBiped, FUR, SCALE, FEATHER, GRIT, HIDE, SKINT, BONE, STONE, CHITIN, STRANDS, LEATHER, BRONZE, LEAF, RINGS, WOOD, xiphos, club,
} from './bestiary.js';

const TAU = Math.PI * 2, PI = Math.PI;
const cl = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => 1 - Math.pow(1 - cl(t), 3);
const sstep = (t) => { t = cl(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (dt, r) => 1 - Math.pow(r, dt);
const NS = { noShadow: true }, GLOW = { basic: true, noShadow: true };
const _c = new THREE.Color(), _h = {};
// a colour lighter (k > 0) or darker (k < 0) than hex, keeping its hue
const shade = (hex, k) => { _c.set(hex).getHSL(_h); return '#' + _c.setHSL(_h.h, _h.s, cl(_h.l + k)).getHexString(); };
// pixel-art dress: [colour, kind] pairs (kind names a bestiary tile)
// (every tile maker is called lazily: bestiary.js imports this file, so its consts are not set yet while this one loads)
const TILE = { fur: (h) => FUR(h, 6, 5, 3), shag: (h) => FUR(h, 6, 6, 4), scale: (h) => SCALE(h), fine: (h) => SCALE(h, 4, 4), chitin: (h) => CHITIN(h), bronze: (h) => BRONZE(h), stone: (h) => STONE(h), bone: (h) => BONE(h),
  hide: (h) => HIDE(h), skin: (h) => SKINT(h), feather: (h) => FEATHER(h), strands: (h) => STRANDS(h, 2, 1), leather: (h) => LEATHER(h), wood: (h) => WOOD(h), leaf: (h) => LEAF(h), rings: (h) => RINGS(h, 3) };
function dress(r, pairs) {
  if (!PXART) return;
  const map = {}; for (const [hex, k] of pairs) if (hex && TILE[k]) map[hex] = TILE[k](hex);
  skin(r.root, map);
}
// the rig's scale (Enemy reads rig.s.scale for its size)
const sized = (r, S) => { r.s = { scale: S }; r.root.scale.setScalar(S); return r; };

// ================================================================== FOUR-LEGGED BEASTS
// o: {s scale, len, w body width, h hip height, c coat, d back, l belly, x hooves/claws, eye, glow, head kind,
//     horns, mane, tail, wings, heads (1|2), goat (a chimera's second head), spikes, plates, low (a lizard's sprawl),
//     fish (a hippocamp's tail for hind legs), hoof, claw, ears}
function qHead(r, par, o, k) {
  const c = o.c, d = o.d, l = o.l, x = o.x, kind = o.head, z0 = o.neckZ ?? .5 * o.len;
  const neck = pivot(par, 0, o.neckY ?? .2 * o.w * 2, z0); r.neck = r.neck || neck;
  const head = pivot(neck, k ? k * o.w * .55 : 0, 0, 0); if (k) head.rotation.y = k * .35;
  const hs = o.headS ?? 1, H = pivot(head, 0, 0, 0); H.scale.setScalar(hs);
  let jaw = null, ez = .16, ey = .05, ex = .07;
  if (kind === 'dog' || kind === 'fox' || kind === 'rat') {
    const sl = kind === 'fox' ? 1.25 : kind === 'rat' ? 1.1 : 1;
    ball(H, .15, c, 0, .02, 0, 1).scale.set(1, .9, 1.1);
    box(H, .11, .08, .24 * sl, kind === 'rat' ? c : c, 0, -.03, .2 * sl);
    box(H, .06, .05, .05, '#16141a', 0, -.01, .2 + .13 * sl, NS);
    jaw = pivot(H, 0, -.08, .08); box(jaw, .09, .03, .2 * sl, l, 0, -.01, .09 * sl); box(jaw, .07, .02, .15 * sl, '#7a2228', 0, .012, .09 * sl, NS);
    for (const s of [-1, 1]) cone(jaw, .013, .045, '#f4efe2', s * .03, .03, .16 * sl, 3, NS);
    const ear = kind === 'fox' ? [.06, .2] : kind === 'rat' ? [.08, .07] : [.05, .15];
    r.ears = r.ears || [];
    for (const s of [-1, 1]) { const e = pivot(H, s * .075, .1, -.03); if (kind === 'rat') ball(e, ear[0], shade(c, .15), 0, .04, 0, 0).scale.set(1, 1, .35); else cone(e, ear[0], ear[1], d, 0, ear[1] * .45, 0, 4).rotation.z = -s * .2; r.ears.push(e); }
    if (kind === 'rat') for (const s of [-1, 1]) for (const a of [-.2, .1]) box(H, .2, .006, .006, '#e8e0d0', s * .1, -.03, .3 + a * .1, NS).rotation.y = s * a;
    ez = .13; ey = .04; ex = .065;
  } else if (kind === 'cat' || kind === 'woman') {
    ball(H, .17, kind === 'woman' ? o.skin : c, 0, .02, .02, 1).scale.set(1, .95, 1);
    if (kind === 'cat') {
      box(H, .14, .09, .12, l, 0, -.05, .14); box(H, .05, .04, .04, '#3a2018', 0, -.01, .2, NS);
      jaw = pivot(H, 0, -.09, .08); box(jaw, .12, .03, .1, l, 0, 0, .05);
      for (const s of [-1, 1]) cone(jaw, .016, .07, '#f4efe2', s * .04, .05, .1, 3, NS);
      r.ears = r.ears || []; for (const s of [-1, 1]) { const e = pivot(H, s * .11, .13, -.02); cone(e, .05, .1, d, 0, .04, 0, 3).rotation.z = -s * .3; r.ears.push(e); }
      ez = .15; ey = .04; ex = .065;
    } else { // a woman's face (the sphinx): hair in a heavy fall, a gold band
      ball(H, .19, o.hair || '#2a1a12', 0, .06, -.05, 1).scale.set(1.1, 1, 1.05);
      for (const s of [-1, 1]) box(H, .1, .32, .1, o.hair || '#2a1a12', s * .15, -.12, -.04);
      box(H, .34, .04, .3, '#e0b040', 0, .13, -.02);
      box(H, .05, .016, .02, '#7a3a2a', 0, -.08, .17, NS);
      ez = .165; ey = .02; ex = .065;
    }
  } else if (kind === 'bull' || kind === 'ram' || kind === 'deer' || kind === 'horse') {
    const hl = kind === 'horse' ? .34 : kind === 'deer' ? .26 : .22;
    ball(H, .17, c, 0, .03, 0, 1).scale.set(1, .95, 1.05);
    const sn = tcyl(H, kind === 'bull' ? .12 : .08, .12, hl, c, 0, -.04, hl * .55 + .04, 7); sn.rotation.x = PI / 2;
    box(H, kind === 'bull' ? .2 : .13, .1, .06, kind === 'bull' ? shade(l, -.1) : d, 0, -.06, hl + .1);
    jaw = pivot(H, 0, -.12, .05); box(jaw, .1, .04, hl, d, 0, 0, hl * .5);
    r.ears = r.ears || []; for (const s of [-1, 1]) { const e = pivot(H, s * .15, .05, -.04); const m = cone(e, .045, .14, c, s * .04, 0, 0, 4); m.rotation.z = -s * 1.4; r.ears.push(e); }
    ez = .1; ey = .07; ex = .12;
    if (kind === 'horse') { for (let i = 0; i < 5; i++) box(neck, .05, .12, .1, o.mane || d, 0, .14 - i * .01, -.12 - i * .1); }
  } else if (kind === 'lizard') {
    ball(H, .14, c, 0, 0, 0, 1).scale.set(1.15, .7, 1.2);
    box(H, .2, .07, .26, c, 0, -.02, .18); jaw = pivot(H, 0, -.05, .04); box(jaw, .18, .04, .26, l, 0, -.01, .13);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) cone(jaw, .012, .04, '#f4efe2', s * .07, .025, .08 + i * .05, 3, NS);
    ez = .1; ey = .06; ex = .09;
  } else if (kind === 'eagle') {
    ball(H, .17, o.headC || '#f2eee2', 0, .04, 0, 1).scale.set(1, 1, 1.15);
    const bk = cone(H, .07, .2, '#e0a030', 0, -.01, .2, 4); bk.rotation.x = PI / 2 + .25;
    cone(H, .03, .08, '#2a2020', 0, -.07, .28, 3, NS).rotation.x = PI;
    ez = .12; ey = .07; ex = .1;
  } else if (kind === 'frog') {
    ball(H, .26, c, 0, .02, .02, 1).scale.set(1.25, .6, 1.05);
    jaw = pivot(H, 0, -.05, -.1); ball(jaw, .24, l, 0, -.03, .1, 1).scale.set(1.2, .35, 1);
    for (const s of [-1, 1]) ball(H, .085, c, s * .16, .12, .04, 0);
    ez = .12; ey = .14; ex = .16;
  } else if (kind === 'centaur') { // a man's body where a horse's neck would be: chest, bearded head, arms and a club
    const sk = o.skin || '#c08860', hr = o.hair || '#2a1a12';
    const ch = tcyl(H, .19, .25, .62, sk, 0, .25, -.04, 8); ch.scale.z = .75; ball(H, .2, sk, 0, .5, -.02, 1).scale.set(1.2, .7, .9);
    ball(H, .15, sk, 0, .74, 0, 1).scale.set(1, 1.08, 1); ball(H, .16, hr, 0, .8, -.04, 1).scale.set(1.05, .75, 1.1); box(H, .2, .16, .1, hr, 0, .62, .1);
    box(H, .03, .05, .04, shade(sk, -.1), 0, .72, .15, NS);
    r.cArms = []; for (const s of [-1, 1]) { const A = pivot(H, s * .27, .52, 0); ball(A, .08, sk, 0, 0, 0, 0); seg(A, [0, 0, 0], [0, -.28, .1], .065, .055, sk, 6); const E = pivot(A, 0, -.28, .1); seg(E, [0, 0, 0], [0, -.05, .28], .055, .05, sk, 6); const hd = pivot(E, 0, -.05, .3); ball(hd, .055, sk, 0, 0, 0, 0); if (s > 0) club(hd, .9, .12); r.cArms.push({ A, E, s }); }
    ez = .14; ey = .76; ex = .055;
  } else if (kind === 'bear') {
    ball(H, .2, c, 0, .02, 0, 1).scale.set(1.1, 1, 1);
    box(H, .14, .11, .16, l, 0, -.05, .17); box(H, .07, .05, .05, '#16141a', 0, -.01, .26, NS);
    jaw = pivot(H, 0, -.1, .1); box(jaw, .12, .04, .12, l, 0, -.01, .05); box(jaw, .1, .02, .1, '#7a2228', 0, .012, .05, NS);
    r.ears = r.ears || []; for (const s of [-1, 1]) { const e = pivot(H, s * .13, .15, -.04); ball(e, .055, d, 0, 0, 0, 0).scale.set(1, 1, .5); r.ears.push(e); }
    ez = .16; ey = .05; ex = .08;
  }
  // horns
  const hc = o.hornC || '#e6d6aa';
  if (o.horns === 'bull') for (const s of [-1, 1]) { seg(H, [s * .12, .1, 0], [s * .3, .14, .06], .045, .03, hc, 5); seg(H, [s * .3, .14, .06], [s * .34, .3, .14], .03, .006, hc, 5); }
  if (o.horns === 'ram') for (const s of [-1, 1]) { let p = [s * .1, .12, -.02]; for (let i = 0; i < 6; i++) { const a = i * .9, q = [s * (.17 + Math.cos(a) * .09), .12 + Math.sin(a) * .1, -.08 + Math.sin(a + 1.2) * .08 + i * .015]; seg(H, p, q, .05 - i * .006, .045 - i * .006, hc, 5); p = q; } }
  if (o.horns === 'goat') for (const s of [-1, 1]) { seg(H, [s * .07, .14, -.02], [s * .12, .32, -.14], .035, .012, hc, 5); }
  if (o.horns === 'antler') for (const s of [-1, 1]) {
    seg(H, [s * .08, .14, -.02], [s * .22, .4, -.1], .025, .018, hc, 5);
    seg(H, [s * .15, .27, -.06], [s * .25, .3, .08], .015, .006, hc, 4); seg(H, [s * .2, .36, -.08], [s * .32, .48, -.02], .015, .005, hc, 4); seg(H, [s * .22, .4, -.1], [s * .2, .56, -.18], .014, .004, hc, 4);
  }
  if (o.horns === 'crown') for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.2; cone(H, .03, .14, hc, Math.sin(a) * .12, .16, -.02 + Math.cos(a) * .05, 4).rotation.z = -Math.sin(a) * .4; }
  if (o.mane) { // a mane round the neck: tufts in rings
    const mp = VFOES ? pivot(neck, 0, .02, -.06) : neck, my = VFOES ? .02 : 0, mz = VFOES ? -.06 : 0; // round 33: the mane sits on its own joint and sways after the head
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; const m = cone(mp, .1, .26, i % 2 ? o.mane : shade(o.mane, -.12), Math.cos(a) * .2, Math.sin(a) * .2 + .02 - my, -.08 - mz, 4); m.rotation.set(Math.sin(a) * 1.2 - .3, 0, -Math.cos(a) * 1.2); }
    ball(mp, .24, o.mane, 0, .02 - my, -.06 - mz, 1).scale.set(1, 1.05, .8);
    if (VFOES) jiggle(r, mp, { axis: [0, 0, -1], len: .2, k: 200, damp: 10, g: .2, max: .3 });
  }
  eyes(r, H, [-ex, ex], ey, ez, kind === 'frog' ? .07 : .045, kind === 'frog' ? .06 : .03, o.eye || '#e3b540', o.glow || '#ffe65a', kind === 'frog' ? 0 : -.2);
  return { neck, head, H, jaw };
}
function mkQuad(o) {
  o = Object.assign({ s: 1, len: 1, w: .5, h: .6, c: '#7a6a55' }, o);
  o.d ??= shade(o.c, -.14); o.l ??= shade(o.c, .16); o.x ??= '#2a2420';
  const r = rigBase(o.h); const { body } = r, { c, d, l, len, w } = o;
  const by = o.low ? -.02 : 0;
  ball(body, w * .55, c, 0, .03, len * .3, 1).scale.set(1, 1.05, 1.05);
  ball(body, w * .5, c, 0, by, -len * .02, 1).scale.set(.95, .9, 1.35);
  ball(body, w * .52, o.fish ? c : c, 0, .02, -len * .32, 1);
  ball(body, w * .42, d, 0, w * .3, -len * .05, 1).scale.set(.85, .42, 2.3);
  ball(body, w * .38, l, 0, -w * .24, len * .05, 1).scale.set(.9, .45, 2);
  if (o.spikes) for (let i = 0; i < o.spikes; i++) cone(body, w * .1, w * (.32 - Math.abs(i - o.spikes / 2) * .03), o.spikeC || d, 0, w * .5, len * (.3 - i * .7 / o.spikes), 4).rotation.x = -.35;
  if (o.plates) for (let i = 0; i < 4; i++) { const b = box(body, w * 1.05, .025, .03, o.plates, 0, w * .35, len * (.25 - i * .18), NS); b.rotation.x = .1; } // a bronze bull's riveted seams
  if (o.stripes) for (let i = 0; i < 5; i++) box(body, w * .9, w * .3, .05, o.stripes, 0, w * .25, len * (.3 - i * .16), NS).rotation.z = 0;
  // head(s)
  const n = o.heads || 1, hs = [];
  for (let k = 0; k < n; k++) hs.push(qHead(r, body, o, n > 1 ? (k ? 1 : -1) : 0));
  r.head = hs[0].head; r.jaw = hs[0].jaw; r.heads = hs; r.headX0 = o.headX0 || 0;
  if (o.goat) { // a chimera's goat head out of its back
    const gn = pivot(body, 0, w * .55, len * .02); r.goatN = gn; seg(gn, [0, 0, 0], [0, .22, .05], .07, .06, o.goatC || '#8a7a64', 5);
    const gh = pivot(gn, 0, .26, .06); ball(gh, .1, o.goatC || '#8a7a64', 0, 0, .03, 1).scale.set(.85, .95, 1.2); box(gh, .07, .07, .14, o.goatC || '#8a7a64', 0, -.03, .12);
    for (const s of [-1, 1]) seg(gh, [s * .04, .07, -.02], [s * .1, .2, -.16], .025, .008, '#3a3028', 5);
    eyes(r, gh, [-.05, .05], .03, .1, .03, .025, '#e8c040', '#ffe060');
  }
  // legs
  const reach = o.h - .02, L1 = o.l1 ?? reach * .48, R1 = o.legR ?? w * .19, R2 = R1 * .62;
  const fx = w * .36, hx = w * .38, fz = len * .32, hz = -len * .36;
  const lo = (front) => ({ l1: L1, r1: front ? R1 : R1 * 1.2, r2: R2, c1: c, c2: o.legC || d, cf: o.hoof ? o.x : o.legC || d, joint: true, claw: o.claw, cleft: o.hoof ? '#0c0806' : null, fh: o.hoof ? .06 : .045 });
  r.legs = [leg(body, -fx, -.02, fz, reach, lo(1)), leg(body, fx, -.02, fz, reach, lo(1))];
  if (o.fish) { // a hippocamp: a fish's tail where the hind legs would be (dummy hind legs keep the gait code happy)
    r.legs.push({ hip: pivot(body, 0, 0, 0), knee: pivot(body, 0, 0, 0) }, { hip: pivot(body, 0, 0, 0), knee: pivot(body, 0, 0, 0) });
  } else r.legs.push(leg(body, -hx, -.02, hz, reach, lo(0)), leg(body, hx, -.02, hz, reach, lo(0)));
  if (o.low) for (const L of r.legs) L.hip.rotation.z = 0; // (splay is posed in animQuad)
  // tail
  const tail = pivot(body, 0, w * .2, -len * .5); r.tail = tail; r.tailX0 = o.tailX0 ?? -.6; r.tailSeg = [];
  const tk = o.tail || 'brush';
  if (tk === 'brush') { ball(tail, w * .2, c, 0, 0, -.2, 1).scale.set(.9, .9, 2.4); ball(tail, w * .15, d, 0, .01, -.43, 0).scale.set(1, 1, 1.5); }
  else if (tk === 'tuft') { seg(tail, [0, 0, 0], [0, -.05, -.5 * len], .03, .02, c, 5); ball(tail, .07, o.mane || d, 0, -.05, -.52 * len, 0).scale.set(1, 1, 1.6); }
  else if (tk === 'stub') ball(tail, .06, d, 0, 0, -.05, 0);
  else if (tk === 'rat') { let p = [0, 0, 0]; for (let i = 0; i < 4; i++) { const q = [0, -.04 * i, -(i + 1) * .18]; seg(tail, p, q, .03 - i * .006, .025 - i * .006, '#c89a8a', 4); p = q; } }
  else if (tk === 'snake' || tk === 'lizard' || tk === 'fish') { // a jointed tail that swings
    let par = tail; const nn = tk === 'fish' ? 5 : 4;
    for (let i = 0; i < nn; i++) { const sgp = pivot(par, 0, 0, i ? -.2 * len : 0); const rr = (tk === 'fish' ? w * .42 : w * .22) * (1 - i / nn * .7); ball(sgp, rr, i % 2 ? c : d, 0, 0, -.1 * len, 1).scale.set(tk === 'fish' ? .7 : 1, 1, 1.6); r.tailSeg.push(sgp); par = sgp; }
    if (tk === 'snake') { const hd = pivot(par, 0, 0, -.22 * len); ball(hd, .09, o.snakeC || '#3f7540', 0, 0, -.05, 1).scale.set(1, .8, 1.3); eyes(r, hd, [-.04, .04], .03, -.12, .025, .02, '#e8d040', '#ffe060'); hd.rotation.y = PI; }
    if (tk === 'fish') { const f = pivot(par, 0, 0, -.25 * len); for (const s of [-1, 1]) { const fin = box(f, .04, .32, .42, o.finC || l, 0, s * .12, -.15); fin.rotation.x = s * .6; } }
  }
  r.tailKind = tk;
  // wings (a gryphon's, a sphinx's, a dragon's)
  if (o.wings) r.wings = qWings(body, o.wings, w, len);
  r.gaitO = o.gait || { walk: 8, run: 12, amp: .5, knee: .85 };
  r.kind = 'quad'; r.o = o;
  dress(r, [[c, o.tile || 'fur'], [d, o.tile || 'fur'], [l, o.tileL || o.tile || 'fur'], [o.mane, 'shag'], [o.legC, o.tile || 'fur'], [o.hornC || '#e6d6aa', 'rings'], [o.goatC || (o.goat ? '#8a7a64' : null), 'fur']].concat(o.dress || []));
  glint(r, r.head, 0, .05, .35, .6);
  nightKit(r, o.glow || '#ffcf3a', w * 1.2, body, .5);
  return finish(sized(r, o.s));
}
function qWings(par, wo, w, len) {
  const out = [];
  for (const s of [-1, 1]) {
    const sh = pivot(par, s * w * .4, w * .45, len * .2), outer = [];
    const span = wo.span || 1.2, kind = wo.kind || 'feather';
    if (kind === 'bat') {
      seg(sh, [0, 0, 0], [s * span * .5, .15, -.1], .04, .03, wo.bone || shade(wo.c, -.2), 5);
      const el = pivot(sh, s * span * .5, .15, -.1); seg(el, [0, 0, 0], [s * span * .5, -.1, -.3], .03, .01, wo.bone || shade(wo.c, -.2), 5);
      const m1 = box(sh, span * .5, .015, .45, wo.c, s * span * .25, .05, -.25, { noShadow: false }); m1.rotation.z = s * .1;
      const m2 = box(el, span * .5, .015, .45, wo.c, s * span * .25, -.05, -.25); m2.rotation.z = -s * .1; outer.push(el);
    } else {
      for (let i = 0; i < 4; i++) { const f = box(sh, span * (.55 - i * .06), .03, .16, i % 2 ? wo.c : (wo.l || shade(wo.c, .15)), s * span * (.28 - i * .02), -i * .02, -.06 - i * .13); f.rotation.y = s * i * .12; }
      const el = pivot(sh, s * span * .5, 0, 0); for (let i = 0; i < 3; i++) { const f = box(el, span * (.5 - i * .05), .025, .14, i % 2 ? wo.c : (wo.l || shade(wo.c, .15)), s * span * .25, -i * .02, -.04 - i * .14); f.rotation.y = s * (i * .2 + .1); } outer.push(el);
    }
    out.push({ sh, el: outer[0], s });
  }
  return out;
}
const qWind = (r, wu, pure) => {
  const n = pure ? 0 : Math.sin(r.t * 47) * .03 * wu, o = r.o;
  if (o.charge) return { bY: -.05, bX: .16, bZ: n, hX: .5, hY: 0, jaw: 0, tX: 1.1, tY: pure ? 0 : Math.sin(r.t * 30) * .3, lh: [-.25, .35 + Math.sin(r.t * 17) * .4, .3, .3], lk: [.1, .5, .2, .2], ear: 0 };
  return { bY: -.12, bX: .18, bZ: n, hX: .1, hY: 0, jaw: .5 + n * 3, ear: -.8, tX: .5, tY: 0, lh: [-.7, -.7, -.25, -.25], lk: [.9, .9, .9, .9] };
};
const qAtk = (r, at, W) => {
  const c1 = ease(at / .3), c2 = ease((at - .45) / .4), o = r.o;
  if (o.charge || o.horns === 'bull' || o.horns === 'ram') { // a butt: head drops and drives up through her
    let P = toward(W, { bX: .2, hX: .7, bY: .05, lh: [-.9, -.9, .7, .7], lk: [.3, .3, .2, .2] }, c1);
    return toward(P, { hX: -.5, bX: -.15, lh: [0, 0, 0, 0], lk: [0, 0, 0, 0] }, c2);
  }
  let P = toward(W, { bY: .25, bX: -.3, hX: -.25, jaw: .8, tX: .8, lh: [-1.3, -1.2, 1, 1], lk: [.25, .3, .15, .15] }, c1);
  return toward(P, { bY: 0, bX: .12, hX: .25, jaw: 0, tX: .4, lh: [-.3, -.4, .3, .3], lk: [.2, .2, .4, .4] }, c2);
};
export function animQuad(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = quadBase(r, dt, st, r.gaitO), o = r.o;
  P.tX += -.1 * r.gw;
  // its own moves: a breath (head high, then thrust out, jaw wide), a slam (rears and comes down), lurking low, sinking
  const F = st.feat, k = st.featK ?? 0;
  if (F === 'breath' || F === 'gaze') { const go = st.featPh !== 'wind'; Object.assign(P, { hX: go ? .2 : -.5 * k, bX: go ? .05 : -.12 * k, jaw: go ? .9 : .2, bY: -.05 * k }); }
  if (F === 'slam') { const go = st.featPh !== 'wind'; P.bX = go ? .15 : -.55 * k; P.bY = go ? -.08 : .2 * k; P.lh[0] = P.lh[1] = go ? -.3 : -1.2 * k; P.lk[0] = P.lk[1] = go ? .2 : 1.1 * k; P.hX = go ? .5 : -.3; P.jaw = .6; }
  if (F === 'blink' || F === 'burrow') { P.bY = -.2; P.hX = .4; }
  if (st.lurk) { P.bY = -.18; P.hX = .35; P.lk = [.9, .9, .9, .9]; P.lh = [-.6, -.6, -.4, -.4]; }
  layer(r, P, ph, qWind, qAtk); hurt(r, P, st); applyQuad(r, P);
  for (const h of r.heads.slice(1)) { h.head.rotation.x = r.head.rotation.x + Math.sin(r.t * 2.3) * .08; h.head.rotation.y = .35 - P.hY * .5; if (h.jaw) h.jaw.rotation.x = r.jaw ? r.jaw.rotation.x * .8 + Math.max(0, Math.sin(r.t * 3)) * .1 : 0; }
  if (r.cArms) for (const { A, E, s } of r.cArms) { // the club comes up over his head on the wind-up and down on the blow
    const up = ph.wu >= 0 ? ph.wu : 0, at = ph.at >= 0 ? Math.sin(cl(ph.at * 1.4) * PI) : 0;
    A.rotation.x = (s > 0 ? -2.4 * up + 1.2 * at : -.3 - .5 * up) + Math.sin(r.t * 2 + s) * .06; A.rotation.z = s * .15; E.rotation.x = s > 0 ? -.5 * up : -.4;
  }
  if (r.goatN) r.goatN.rotation.x = Math.sin(r.t * 1.7) * .15 - (ph.wu >= 0 ? .3 : 0);
  if (r.tailSeg.length) r.tailSeg.forEach((sg, i) => { sg.rotation.y = Math.sin(r.t * (r.tailKind === 'fish' ? 5 : 2.5) - i * .8) * (.25 + r.gw * .2); });
  if (o.low) for (let i = 0; i < 4; i++) r.legs[i].hip.rotation.z = (i % 2 ? -1 : 1) * .55;
  if (o.fish) { r.body.rotation.x += Math.sin(r.t * 3) * .04; }
  if (r.wings) { // wings beat while it flies (st.fly), fold along its back on the ground
    const f = st.fly ? 1 : 0; r.fw = (r.fw ?? f) + (f - (r.fw ?? f)) * damp(dt, .05); r.wp = (r.wp || 0) + dt * (st.fly ? 9 : 2);
    const flap = Math.sin(r.wp) * .7 * r.fw, fold = 1 - r.fw;
    for (const { sh, el, s } of r.wings) { sh.rotation.set(-.2 * fold, s * (1.2 * fold), s * (flap + .2 - .5 * fold)); el.rotation.set(0, s * fold * 1.5, s * Math.sin(r.wp - .8) * .4 * r.fw); }
    if (st.fly) for (const L of r.legs) { L.hip.rotation.x = .6; L.knee.rotation.x = 1.1; }
  }
  tick(r, dt, ph);
}

// ================================================================== TWO-LEGGED FOLK
// o: {s, skin, cloth, cloth2, metal, head ('man'|'hag'|'skull'|'dog'|'wolf'|'bull'|'goblin'|'helm'|'gold'|'stone'|'tree'|
// 'none'|'seal'|'snakes'|'fish'), hair, body ('bare'|'robe'|'armor'|'fur'|'bark'|'stone'|'gold'|'rags'), lower ('legs'|
// 'serpent'|'fish'|'goat'|'odd'), arms (2|6), weapon, shield, wings, build (girth), glow, eye}
function bHead(r, o) {
  const H = r.head, sk = o.skin, k = o.head;
  let jaw = null;
  const fem = !!o.fem || k === 'hag', hairC = o.hair || (k === 'hag' ? '#c8c0b0' : null);
  const face = (ey = .17, ez = .15, w = .05) => eyes(r, H, [-w, w], ey, ez, .04, .03, o.eye || '#2a1a10', o.glow || '#ffcf4a', 0, 'round', { white: '#f2ece2', skin: sk, brow: shade(hairC || shade(sk, -.35), -.12), browTilt: fem ? -.12 : .1 }); // round 33: V-style eyes with whites, thin brows
  if (k === 'man' || k === 'hag' || k === 'snakes' || k === 'gold' || k === 'stone') {
    ball(H, .16, sk, 0, .17, 0, 1).scale.set(1, 1.08, 1);
    box(H, .03, .05, .04, shade(sk, -.1), 0, .15, .155, NS);
    jaw = pivot(H, 0, .07, .04); box(jaw, .12, .04, .1, sk, 0, 0, .04); box(H, .06, .012, .02, '#5a2020', 0, .1, .15, NS);
    face(.2, .14, .055);
    if (k === 'hag' || o.hair) {
      ball(H, .17, hairC, 0, .24, -.04, 1).scale.set(1.05, .75, 1.1);
      if (VFOES) { // round 33: the hair falls in locks that swing (V's braids, lighter): two at the temples, three down the back
        hairLocks(r, H, { color: hairC, color2: shade(hairC, -.08), n: 2, k: 2, len: fem ? .34 : .26, r: .06, at: [0, .21, -.03], spread: .135, fan: -.15, tilt: .05, wrap: 0, drop: 0, taper: .35 });
        hairLocks(r, H, { color: hairC, color2: shade(hairC, -.08), n: 3, k: 3, len: fem ? .42 : .3, r: .05, at: [0, .22, -.13], spread: .08 });
      } else for (const s of [-1, 1]) box(H, .07, .34, .1, hairC, s * .13, .08, -.06);
    }
    if (VFOES && fem) box(H, .05, .014, .02, '#9a4a62', 0, .102, .152, NS); // lips (the new V's rose)
    if (k === 'snakes') for (let i = 0; i < 9; i++) { // a gorgon's hair: snakes
      const a = (i / 9) * TAU, sp = pivot(H, Math.sin(a) * .12, .27, Math.cos(a) * .1 - .03); sp.rotation.set(Math.cos(a) * .9, 0, -Math.sin(a) * .9);
      seg(sp, [0, 0, 0], [0, .14, 0], .025, .018, i % 2 ? '#4a7a3a' : '#2f5d36', 4); ball(sp, .03, '#3f7540', 0, .16, .015, 0).scale.set(1, .8, 1.4); (r.snakes ||= []).push(sp);
    }
    if (k === 'gold') { box(H, .3, .03, .3, o.metal || '#e0b040', 0, .3, 0); for (let i = 0; i < 5; i++) cone(H, .025, .1, o.metal || '#e0b040', (i - 2) * .06, .36, .1, 4); }
  } else if (k === 'skull') {
    ball(H, .15, '#e6dec8', 0, .16, .01, 1); for (const s of [-1, 1]) box(H, .055, .045, .02, '#231c20', s * .055, .17, .148, NS);
    jaw = pivot(H, 0, .075, .03); box(jaw, .13, .045, .1, '#e6dec8', 0, -.02, .05);
    eyes(r, H, [-.055, .055], .17, .156, .022, .022, o.eye || '#d45a24', o.glow || '#7dffd8', 0, 'gem');
  } else if (k === 'dog' || k === 'wolf' || k === 'seal') {
    ball(H, .17, sk, 0, .17, -.01, 1).scale.set(1, 1, 1.05);
    box(H, .12, .1, k === 'seal' ? .14 : .22, sk, 0, .12, k === 'seal' ? .17 : .2); box(H, .06, .05, .04, '#16141a', 0, .15, k === 'seal' ? .24 : .32, NS);
    jaw = pivot(H, 0, .07, .08); box(jaw, .1, .035, k === 'seal' ? .12 : .2, shade(sk, .1), 0, 0, .09);
    for (const s of [-1, 1]) cone(jaw, .014, .05, '#f4efe2', s * .035, .03, .17, 3, NS);
    if (k !== 'seal') for (const s of [-1, 1]) cone(H, .05, .16, shade(sk, -.15), s * .09, .32, -.03, 4).rotation.z = -s * .25;
    if (k === 'seal') for (const s of [-1, 1]) for (const a of [-.2, .15]) box(H, .22, .006, .006, '#e8e0d0', s * .1, .12, .22, NS).rotation.y = s * a;
    eyes(r, H, [-.07, .07], .2, .15, .04, .03, o.eye || '#e3b540', o.glow || '#ffe65a', -.2);
  } else if (k === 'bull') {
    ball(H, .2, sk, 0, .18, 0, 1).scale.set(1.1, 1, 1.05);
    const sn = tcyl(H, .12, .13, .22, sk, 0, .1, .17, 7); sn.rotation.x = PI / 2; box(H, .2, .1, .06, shade(sk, .15), 0, .08, .29);
    ring1(H, .05, .012, '#e0b040', .06, .3);
    for (const s of [-1, 1]) { seg(H, [s * .14, .28, 0], [s * .34, .32, .05], .05, .035, '#e6d6aa', 5); seg(H, [s * .34, .32, .05], [s * .38, .5, .14], .035, .008, '#e6d6aa', 5); }
    jaw = pivot(H, 0, .04, .1); box(jaw, .12, .04, .16, shade(sk, -.1), 0, 0, .08);
    eyes(r, H, [-.11, .11], .22, .14, .045, .03, o.eye || '#c83020', o.glow || '#ff4a2a', -.2);
  } else if (k === 'goblin') {
    ball(H, .19, sk, 0, .16, .02, 1).scale.set(1.1, .95, 1); cone(H, .045, .16, shade(sk, -.1), 0, .12, .26, 4).rotation.x = PI / 2 + .3; // a long nose
    for (const s of [-1, 1]) cone(H, .06, .22, sk, s * .2, .22, -.02, 3).rotation.z = -s * 1.2; // ears
    jaw = pivot(H, 0, .05, .06); box(jaw, .16, .05, .1, shade(sk, -.08), 0, 0, .05); for (const s of [-1, 0, 1]) cone(jaw, .014, .05, '#f4e8c0', s * .05, .04, .1, 3, NS);
    eyes(r, H, [-.075, .075], .2, .17, .05, .035, o.eye || '#e83020', o.glow || '#ff5a2a', -.3);
  } else if (k === 'helm') { // a closed bronze helm (a hero's wraith, a Koures)
    ball(H, .17, o.metal || '#b4822e', 0, .18, 0, 1).scale.set(1, 1.1, 1.05);
    box(H, .2, .025, .03, '#120e10', 0, .19, .168, NS); box(H, .025, .12, .03, '#120e10', 0, .12, .168, NS);
    for (let i = 0; i < 6; i++) rbox(H, .05, .12, .09, o.crest || '#ad262b', 0, .34 + Math.cos(-1 + i * .4) * .1, -.03 + Math.sin(-1 + i * .4) * .14, -1 + i * .4, 0, 0);
    eyes(r, H, [-.05, .05], .19, .17, .03, .02, o.eye || '#7dffd8', o.glow || '#7dffd8', 0, 'gem');
  } else if (k === 'tree') { // a dryad's face in the bark under a crown of leaves
    ball(H, .16, sk, 0, .17, 0, 1).scale.set(1, 1.15, 1);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; ball(H, .13, i % 2 ? o.hair : shade(o.hair, -.1), Math.sin(a) * .15, .34 + Math.cos(a * 2) * .04, Math.cos(a) * .12, 0); }
    for (const s of [-1, 1]) seg(H, [s * .08, .3, 0], [s * .28, .55, -.05], .025, .01, '#4a3020', 4);
    eyes(r, H, [-.055, .055], .19, .15, .04, .025, o.eye || '#c8ff60', o.glow || '#c8ff60', 0);
    jaw = pivot(H, 0, .08, .05); box(jaw, .1, .03, .06, shade(sk, -.2), 0, 0, .05);
  } else if (k === 'fish') {
    ball(H, .17, sk, 0, .16, .02, 1).scale.set(.9, 1, 1.2);
    for (const s of [-1, 1]) box(H, .02, .14, .12, o.cloth2 || '#3a8aa0', s * .15, .16, -.04).rotation.y = s * .4;
    jaw = pivot(H, 0, .08, .08); box(jaw, .12, .04, .1, shade(sk, .1), 0, 0, .05);
    eyes(r, H, [-.09, .09], .2, .1, .045, .045, o.eye || '#e8e040', o.glow || '#9ff0ff', 0);
    if (o.hair) for (let i = 0; i < 5; i++) seg(H, [(i - 2) * .05, .3, -.05], [(i - 2) * .08, .1, -.22], .03, .012, o.hair, 4);
  }
  else if (k === 'none') { // a Blemmyes: no head at all, the face in the chest (big eyes, a wide mouth), the neck stump hidden
    H.visible = false; const T = r.torso;
    eyes(r, T, [-.1, .1], .45, .2, .06, .045, o.eye || '#2a1a10', o.glow || '#ffcf4a', -.2);
    box(T, .2, .05, .03, '#5a1818', 0, .28, .19, NS); for (const s of [-1, 0, 1]) box(T, .03, .03, .02, '#f4efe2', s * .06, .3, .2, NS);
    box(T, .26, .03, .03, shade(sk, -.2), 0, .55, .19, NS); // the brow ridge
  }
  r.jaw = jaw;
}
function ring1(par, R, tube, color, y, z) { const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 4, 10), (box(par, .001, .001, .001, color)).material); m.position.set(0, y, z); par.add(m); return m; }
function mkBip(o) {
  o = Object.assign({ s: 1, skin: '#c98a5a', cloth: '#6a4a3a', head: 'man', body: 'bare', lower: 'legs', arms: 2, weapon: 'none', build: 1 }, o);
  const r = biped(1); const { torso, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR, handL } = r;
  const sk = o.skin, cl1 = o.cloth, cl2 = o.cloth2 || shade(cl1, -.15), mt = o.metal || '#b4822e', G = o.build;
  const bodyC = o.body === 'stone' || o.body === 'gold' || o.body === 'bark' ? o.bodyC || sk : sk;
  // torso
  tcyl(torso, .19 * G, .23 * G, .2, o.lower === 'legs' || o.lower === 'goat' || o.lower === 'odd' ? cl1 : bodyC, 0, 0, 0, 8);
  const chest = tcyl(torso, .26 * G, .19 * G, .52, bodyC, 0, .34, 0, 8); chest.scale.z = .74;
  tcyl(torso, .065 * G, .075 * G, .1, bodyC, 0, .63, 0, 6);
  if (o.body === 'armor' || o.body === 'gold') { const cu = tcyl(torso, .27 * G, .22 * G, .42, o.body === 'gold' ? (o.bodyC || mt) : mt, 0, .38, 0, 9); cu.scale.z = .78; for (let i = 0; i < 7; i++) { const a = (i / 7 - .5) * 4.4; rbox(torso, .08, .2, .03, i % 2 ? cl1 : cl2, Math.sin(a) * .2 * G, -.1, Math.cos(a) * .17 * G, .2 * Math.cos(a), a, 0); } }
  if (o.body === 'robe' || o.body === 'rags') { const rb = tcyl(torso, .22 * G, .3 * G, .7, cl1, 0, .02, 0, 9); rb.scale.z = .8; if (o.body === 'rags') for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cone(torso, .07, .25, cl2, Math.sin(a) * .26 * G, -.4, Math.cos(a) * .22 * G, 3).rotation.x = PI; } tcyl(torso, .2 * G, .2 * G, .06, cl2, 0, .14, 0, 9).scale.z = .8; }
  if (o.body === 'fur') { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; cone(torso, .1, .22, i % 2 ? cl1 : cl2, Math.sin(a) * .24 * G, .5, Math.cos(a) * .18 * G, 4).rotation.set(PI + .4 * Math.cos(a), 0, -.4 * Math.sin(a)); } }
  if (o.body === 'bark') { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; seg(torso, [Math.sin(a) * .2, -.1, Math.cos(a) * .15], [Math.sin(a + .5) * .22, .6, Math.cos(a + .5) * .16], .05, .04, i % 2 ? sk : shade(sk, -.15), 5); } }
  if (o.body === 'stone') { for (let i = 0; i < 5; i++) ball(torso, .12, i % 2 ? sk : shade(sk, -.12), (i - 2) * .1, .25 + (i % 3) * .14, .14, 0).scale.set(1, .8, .5); }
  if (o.belt !== false && o.lower !== 'serpent' && o.lower !== 'fish') box(torso, .44 * G, .06, .3 * G, o.beltC || '#3a2616', 0, .02, 0);
  if (o.ribs) for (let i = 0; i < 4; i++) box(torso, .3 * G, .025, .02, '#2a2420', 0, .2 + i * .085, .2 * G, NS); // a skeleton's ribs, dark gaps across the chest
  if (o.pelt) { const pe = pivot(torso, 0, .36, 0); pe.rotation.z = .75; box(pe, .15, .7, .06, o.pelt, 0, 0, .15 * G); box(pe, .15, .7, .06, o.pelt, 0, 0, -.15 * G); }
  // head
  bHead(r, o);
  // arms (a Gegenes has six: two more pairs below the first)
  const armSet = [[armL, elbowL], [armR, elbowR]];
  const arm = (A, E) => {
    const ac = o.body === 'armor' ? mt : o.armC || bodyC;
    ball(A, .085 * G, o.body === 'armor' || o.body === 'gold' ? mt : ac, 0, 0, 0, 0);
    tcyl(A, .068 * G, .058 * G, .3, ac, 0, -.16, 0, 6);
    ball(E, .054 * G, bodyC, 0, 0, 0, 0, NS); tcyl(E, .058 * G, .048 * G, .28, o.foreC || bodyC, 0, -.14, 0, 6); ball(E, .056 * G, o.handC || bodyC, 0, -.3, 0, 0);
    if (o.weapon === 'claws' || o.claws) for (const s of [-1, 0, 1]) cone(E, .015, .12, o.clawC || '#efe5c8', s * .03, -.38, .03, 3, NS).rotation.x = PI - .3;
  };
  for (const [A, E] of armSet) arm(A, E);
  r.extraArms = [];
  if (o.arms === 6) for (const y of [.36, .18]) for (const s of [-1, 1]) {
    const A = pivot(torso, s * .27 * G, y, .02), E = pivot(A, 0, -.3, 0); arm(A, E); r.extraArms.push({ A, E, s, y });
    if (y < .3) { const rk = pivot(E, 0, -.32, .02); ball(rk, .12, '#7a6a58', 0, -.05, 0, 0); }
  }
  // lower body
  if (o.lower === 'legs' || o.lower === 'goat' || o.lower === 'odd') {
    const lc = o.legC || (o.body === 'armor' ? cl2 : bodyC);
    const leg2 = (Lg, K, i) => {
      const goat = o.lower === 'goat' || (o.lower === 'odd' && i === 0), bronze = o.lower === 'odd' && i === 1;
      const c1 = goat ? (o.furC || '#5d3f2c') : bronze ? mt : lc;
      tcyl(Lg, .09 * G, .07 * G, .44, c1, 0, -.22, 0, 6); ball(K, .07 * G, c1, 0, 0, 0, 0, NS);
      tcyl(K, .07 * G, .05 * G, .42, goat ? shade(c1, -.1) : bronze ? mt : (o.shinC || lc), 0, -.21, goat ? -.04 : 0, 6);
      if (goat) box(K, .1, .07, .12, '#1c1310', 0, -.43, .02); else if (bronze) box(K, .1, .06, .18, shade(mt, .15), 0, -.43, .04); else box(K, .11 * G, .07, .2 * G, o.footC || '#3a2a20', 0, -.43, .04);
    };
    leg2(legL, kneeL, 0); leg2(legR, kneeR, 1);
  } else { // a serpent's coils or a fish's tail where the legs would be: a chain from the hips that sways
    r.tailCh = []; let par = r.hip, len = o.lower === 'fish' ? 5 : 7;
    const tc = o.tailC || '#3f7540', tc2 = o.tailC2 || shade(tc, .15);
    for (let i = 0; i < len; i++) { // the waist runs down into a thick coil on the ground, and the rest trails behind along it
      const p = pivot(par, 0, i === 0 ? -.1 : i === 1 ? -.5 : 0, i === 0 ? 0 : i === 1 ? -.06 : -.24), rr = .21 * G * (1 - i / len * .75);
      ball(p, rr, i % 2 ? tc : tc2, 0, i === 0 ? -.24 : i === 1 ? -.1 : -.18, i < 2 ? -.04 : -.12, 1).scale.set(1, i < 2 ? 1.15 : .75, i < 2 ? 1.1 : 1.5); r.tailCh.push(p); par = p;
    }
    if (o.lower === 'fish') { for (const s of [-1, 1]) { const fin = box(par, .3, .03, .3, o.finC || tc2, s * .16, -.12, -.3); fin.rotation.y = s * .5; } }
    r.legsHidden = true;
  }
  // wings (a Boread's)
  if (o.wings) { r.wings = []; for (const s of [-1, 1]) { const sh = pivot(torso, s * .14, .5, -.15); for (let i = 0; i < 4; i++) box(sh, .9 - i * .12, .03, .16, i % 2 ? o.wings : shade(o.wings, .15), s * (.45 - i * .04), -i * .04, -.05 - i * .1).rotation.y = s * i * .12; r.wings.push({ sh, s }); } }
  // weapons
  const W = o.weapon;
  if (W === 'spear' || W === 'trident' || W === 'thyrsus' || W === 'staff') {
    const g = pivot(handR, 0, 0, 0); r.wpn = g; const sc = W === 'thyrsus' ? '#7a5232' : '#6a4a2a';
    const shaft = tcyl(g, .025, .025, 2, sc, 0, 0, .3, 5); shaft.rotation.x = PI / 2;
    if (W === 'spear') cone(g, .06, .3, o.metal || '#d8dce4', 0, 0, 1.4, 4).rotation.x = PI / 2;
    if (W === 'trident') { for (const x of [-.1, 0, .1]) cone(g, .03, .26, o.metal || '#c8a040', x, 0, 1.42, 4).rotation.x = PI / 2; box(g, .24, .03, .03, o.metal || '#c8a040', 0, 0, 1.28); }
    if (W === 'thyrsus') { ball(g, .1, '#c89a3c', 0, 0, 1.33, 1).scale.set(1, 1, 1.5); for (let i = 0; i < 4; i++) ball(g, .05, '#3f6a24', Math.sin(i) * .06, Math.cos(i) * .06, 1.1 - i * .12, 0, NS); }
    if (W === 'staff') { ball(g, .1, o.glowC || '#9fe8ff', 0, 0, 1.33, 1, GLOW); }
    glint(r, g, 0, 0, 1.45, .6);
  } else if (W === 'sword') { r.wpn = xiphos(handR); glint(r, r.wpn, 0, 0, .7, .6); }
  else if (W === 'club') { r.wpn = club(handR, .9, .12); glint(r, r.wpn, 0, 0, .85, .6); }
  else if (W === 'axe') {
    const g = pivot(handR, 0, 0, 0); r.wpn = g; const sh = tcyl(g, .03, .03, 1.1, '#5a3a22', 0, 0, .35, 5); sh.rotation.x = PI / 2;
    for (const s of [-1, 1]) { const b = box(g, .03, .32, .28, o.metal || '#c8ccd4', 0, s * .14, .8); b.rotation.x = s * .2; }
    glint(r, g, 0, 0, .9, .7);
  } else if (W === 'bow') {
    const bw = pivot(handL, 0, 0, .02); r.bow = bw; for (let i = 0; i < 6; i++) { const a0 = (i / 6 - .5) * 2.1, a1 = ((i + 1) / 6 - .5) * 2.1; seg(bw, [0, Math.sin(a0) * .55, Math.cos(a0) * .2], [0, Math.sin(a1) * .55, Math.cos(a1) * .2], .022, .022, o.bowC || '#d8d0b8', 5); }
    box(bw, .01, 1, .01, '#e8e2d4', 0, 0, .1, NS); const q = pivot(torso, .12, .45, -.18); q.rotation.z = -.4; tcyl(q, .06, .06, .45, '#5a3418', 0, 0, 0, 6);
    glint(r, bw, 0, 0, .3, .6);
  } else if (W === 'rock') { r.wpn = pivot(handR, 0, -.05, .05); ball(r.wpn, .22, '#7a6a58', 0, 0, 0, 0); glint(r, r.wpn, 0, .2, 0, .7); }
  if (o.shield) { const sh = pivot(elbowL, -.06, -.14, .1); sh.rotation.set(.3, 0, 0); const d = tcyl(sh, .36, .36, .05, o.shieldC || mt, 0, 0, 0, 12); d.rotation.x = PI / 2; const fl = tcyl(sh, .22, .22, .02, o.shieldF || '#6c1519', 0, 0, .03, 10); fl.rotation.x = PI / 2; ball(sh, .07, shade(o.shieldC || mt, .2), 0, 0, .05, 0); r.shield = sh; }
  if (o.weapon === 'none' && !o.claws && o.glowHands) for (const h of [handL, handR]) ball(h, .09, o.glowHands, 0, -.02, .02, 0, GLOW);
  // pose and gait
  const st = o.weapon;
  r.gait = o.gaitR ?? 9; r.stride = o.stride ?? .55;
  r.guard = o.shield ? { aLx: -.5, aLz: .32, eL: -.9, aRx: -.15, aRz: .12, eR: -.35, hRx: 1, tX: .04, swing: .3 }
    : st === 'spear' || st === 'trident' ? { aLx: -.6, aLz: .1, eL: -.6, aRx: -.4, aRz: .1, eR: -.8, hRx: 1.5, tX: .06, swing: .2 }
    : st === 'bow' ? { aLx: -.2, aLz: .1, eL: -.3, aRx: -.1, aRz: .1, eR: -.3, hRx: .3, tX: .02, swing: .4 }
    : { aLx: -.25, aLz: .18, eL: -.5, aRx: -.25, aRz: .15, eR: -.5, hRx: .8, tX: .1, swing: .6 };
  r.windupPose = bWind(st); r.attackPose = bAtk(st);
  r.kind = 'bip'; r.o = o;
  dress(r, [[sk, o.skinTile || 'skin'], [cl1, o.clothTile || 'strands'], [cl2, o.clothTile || 'strands'], [mt, 'bronze'], [o.hair, 'strands'], [o.furC, 'fur'], [o.pelt, 'fur'], [o.tailC, 'scale'], [o.tailC2, 'scale'], [o.bodyC, o.bodyTile || null], [o.beltC || '#3a2616', 'leather']].concat(o.dress || []));
  nightKit(r, o.glow || '#ffcf4a', .55 * G, r.body, 1.5);
  return finish(sized(r, o.s));
}
function bWind(w) {
  return (r, wu, pure) => {
    const n = pure ? 0 : Math.sin(r.t * 50) * .05 * wu;
    if (w === 'spear' || w === 'trident') return { hipY: .84, lL: -.45, lR: .35, kL: .25, kR: .35, aLx: -1.2, aLz: .2, eL: -.4, aRx: -.9 + n, aRz: .3, eR: -1.6, hRx: 1.7, tX: -.08, tY: .45, nX: -.1, nY: -.3 };
    if (w === 'bow') return { hipY: .86, lL: -.3, lR: .3, aLx: -1.55, aLz: .05, eL: 0, aRx: -1.6, aRz: .3, eR: -1.9 + n, tY: .7, nY: -.6, tX: 0 };
    if (w === 'none' || w === 'claws') return { hipY: .82, lL: -.4, lR: .3, kL: .3, kR: .35, aLx: -2.3, aLz: .6, eL: -.6, aRx: -2.4 + n, aRz: -.5, eR: -.6, tX: -.2, nX: -.2, jaw: .4 };
    return { hipY: .84, lL: -.4, lR: .3, kL: .25, kR: .35, aLx: -1.0, aLz: .5, eL: -1, aRx: -2.8 + n, aRz: .35, eR: -.5, hRx: .5, tX: -.15, tY: .5, nX: -.1, nY: -.35, jaw: .3 };
  };
}
function bAtk(w) {
  return (r, at, W) => {
    const c = ease((at - .02) / .3), c2 = ease((at - .55) / .45);
    let P;
    if (w === 'spear' || w === 'trident') P = toward(W, { hipY: .8, lL: -.7, lR: .5, kL: .4, aLx: -.6, aRx: -1.5, aRz: 0, eR: -.05, hRx: 1.55, tX: .3, tY: -.3, nY: .2 }, c);
    else if (w === 'bow') P = toward(W, { eR: -.3, aRx: -1.2, tY: .5 }, c);
    else if (w === 'none' || w === 'claws') P = toward(W, { hipY: .78, lL: -.6, lR: .5, kL: .5, aLx: -.9, aLz: .1, eL: -.1, aRx: -.8, aRz: -.1, eR: -.1, tX: .45, nX: .2, jaw: .6 }, c);
    else P = toward(W, { hipY: .78, lL: -.65, lR: .5, kL: .5, kR: .3, aLx: -.6, aRx: -.35, aRz: -.25, eR: -.1, hRx: 1.35, tX: .4, tY: -.45, nX: .15, nY: .3 }, c);
    return toward(P, { hipY: .86, tX: .15, tY: -.2 }, c2 * .5);
  };
}
export function animBip(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph);
  const P = bipedBase(r, dt, st), F = st.feat, k = st.featK ?? 0, go = st.featPh && st.featPh !== 'wind';
  if (r.jaw) P.jaw = Math.max(0, Math.sin(r.t * 1.3)) * .06;
  if (F === 'slam') Object.assign(P, go ? { hipY: .7, aLx: -.6, aRx: -.6, eL: -.1, eR: -.1, tX: .55, kL: .6, kR: .6 } : { hipY: .9 + .05 * k, aLx: -2.9 * k, aRx: -2.9 * k, eL: -.3, eR: -.3, tX: -.25 * k, nX: -.3 * k });
  if (F === 'spin') { Object.assign(P, { aLx: -1.4, aLz: 1.3, aRx: -1.4, aRz: -1.3, eL: -.1, eR: -.1 }); P.bY = (P.bY || 0); r.body.rotation.y = go ? r.body.rotation.y + dt * 22 : r.body.rotation.y * (1 - damp(dt, .001)); }
  else if (r.body.rotation.y) r.body.rotation.y *= 1 - damp(dt, .001);
  if (F === 'summon' || F === 'breath' || F === 'gaze') Object.assign(P, { aLx: -2.6, aLz: .5, aRx: -2.6, aRz: -.5, eL: -.2, eR: -.2, tX: -.25, nX: -.35, jaw: .7 });
  if (st.lurk) { if (r.o.lurkPose === 'still') Object.assign(P, { aLx: -.1, aRx: -.1, aLz: .15, aRz: -.15, eL: -.1, eR: -.1, tX: 0, nX: .15 }); else Object.assign(P, { hipY: .5, kL: 2, kR: 2, lL: -1.4, lR: -1.4, tX: .7, aLx: -.5, aRx: -.5 }); }
  layer(r, P, ph, r.windupPose, r.attackPose);
  applyBiped(r, P, st, dt);
  if (r.legsHidden) { // the coils sway behind, the body rides on them
    r.legL.rotation.set(0, 0, 0); r.legR.rotation.set(0, 0, 0); r.hip.position.y = .9 + Math.sin(r.t * 2) * .03;
    r.tailCh.forEach((p, i) => { p.rotation.y = i ? Math.sin(r.t * (2.2 + r.gw * 3) - i * .9) * (.22 + r.gw * .2) : 0; });
  }
  for (const X of r.extraArms) { const sw = Math.sin(r.t * 2 + X.y * 9) * .2; X.A.rotation.set((ph.wu >= 0 ? -1.8 : -.3) + sw + (ph.at >= 0 ? 1.2 * Math.sin(ph.at * PI) : 0), 0, X.s * (.4 + (X.y < .3 ? .3 : 0))); X.E.rotation.x = -.6; }
  if (r.snakes) r.snakes.forEach((s, i) => { s.rotation.y = Math.sin(r.t * 3 + i) * .4; });
  if (r.wings) { r.wp = (r.wp || 0) + dt * (st.fly ? 8 : 1.5); for (const { sh, s } of r.wings) sh.rotation.set(-.2, s * .3, s * (st.fly ? Math.sin(r.wp) * .7 + .2 : -.3 + Math.sin(r.wp) * .05)); }
  tick(r, dt, ph);
}

// ================================================================== FLIERS
// o: {s, c body, l, head ('bird'|'owl'|'bat'|'insect'|'woman'|'eagle'|'skull'|'man'), wing ('feather'|'bat'|'insect'|'rag'),
//     span, wc wing colour, beak, tail ('fan'|'sting'|'none'|'rag'), legs ('talon'|'insect'|'none'), skin, hair, glow}
function mkFly(o) {
  o = Object.assign({ s: 1, c: '#3a3040', head: 'bird', wing: 'feather', span: .9, tail: 'fan', legs: 'talon' }, o);
  const r = rigBase(0); const { body } = r, c = o.c, l = o.l || shade(c, .18), wc = o.wc || c, insect = o.head === 'insect';
  const core = pivot(body, 0, 0, 0); r.core = core;
  if (insect) { ball(core, .2, c, 0, 0, .1, 1).scale.set(.9, .85, 1.05); ball(core, .22, o.stripe ? '#1a1410' : c, 0, -.02, -.25, 1).scale.set(.85, .8, 1.5); if (o.stripe) for (let i = 0; i < 3; i++) tcyl(core, .19 - i * .03, .19 - i * .03, .06, o.stripe, 0, -.02, -.15 - i * .13, 8).rotation.x = PI / 2; }
  else { ball(core, .26, c, 0, 0, 0, 1).scale.set(.9, .85, 1.25); ball(core, .2, l, 0, -.06, .12, 1).scale.set(.9, .8, .9); }
  // head
  const head = pivot(core, 0, insect ? .02 : .14, insect ? .3 : .3); r.head = head;
  const hk = o.head;
  if (hk === 'bird' || hk === 'eagle' || hk === 'owl') {
    ball(head, hk === 'owl' ? .2 : .14, hk === 'eagle' ? '#f2eee2' : c, 0, .04, 0, 1).scale.set(1, hk === 'owl' ? .9 : 1, 1.1);
    const bk = cone(head, hk === 'owl' ? .04 : .06, hk === 'owl' ? .08 : .2, o.beak || '#e0a030', 0, hk === 'owl' ? -.02 : 0, hk === 'owl' ? .18 : .2, 4); bk.rotation.x = PI / 2 + .3;
    if (hk === 'owl') { for (const s of [-1, 1]) { ball(head, .08, l, s * .08, .05, .13, 0).scale.set(1, 1, .4); cone(head, .04, .12, c, s * .13, .22, 0, 3).rotation.z = -s * .3; } }
    eyes(r, head, [-.07, .07], .07, hk === 'owl' ? .16 : .11, hk === 'owl' ? .06 : .035, hk === 'owl' ? .06 : .03, o.eye || '#e8c040', o.glow || '#ffe060', 0);
    if (o.crest) for (let i = 0; i < 4; i++) cone(head, .03, .2, o.crest, 0, .14, -.04 - i * .05, 3).rotation.x = -.9 - i * .15;
  } else if (hk === 'bat') {
    ball(head, .13, c, 0, .02, 0, 1); box(head, .08, .06, .1, l, 0, -.02, .1); for (const s of [-1, 1]) cone(head, .05, .18, c, s * .08, .15, -.02, 3).rotation.z = -s * .3;
    for (const s of [-1, 1]) cone(head, .012, .04, '#f4efe2', s * .02, -.06, .14, 3, NS).rotation.x = PI;
    eyes(r, head, [-.05, .05], .04, .11, .03, .025, o.eye || '#e83020', o.glow || '#ff4a2a', 0);
  } else if (hk === 'insect') {
    ball(head, .13, c, 0, 0, 0, 1).scale.set(1.05, .9, .9);
    for (const s of [-1, 1]) { ball(head, .08, o.eyeC || '#a02020', s * .09, .03, .05, 0); seg(head, [s * .04, .1, .05], [s * .12, .28, .2], .012, .006, '#1a1410', 3); }
    r.mand = []; for (const s of [-1, 1]) { const m = pivot(head, s * .04, -.08, .1); seg(m, [0, 0, 0], [-s * .03, -.02, .1], .02, .006, '#2a2018', 3); r.mand.push(m); }
  } else if (hk === 'woman' || hk === 'man' || hk === 'skull') {
    const sk = hk === 'skull' ? '#e6dec8' : o.skin || '#e0b090';
    ball(head, .15, sk, 0, .1, .02, 1).scale.set(1, 1.08, 1);
    if (hk === 'skull') { for (const s of [-1, 1]) box(head, .05, .04, .02, '#231c20', s * .05, .1, .155, NS); eyes(r, head, [-.05, .05], .1, .158, .022, .022, o.eye || '#d45a24', o.glow || '#7dffd8', 0, 'gem'); }
    else { eyes(r, head, [-.05, .05], .12, .14, .035, .025, o.eye || '#2a1a10', o.glow || '#ff8ad8', 0, 'round', { white: '#f2ece2', skin: sk, brow: shade(o.hair || '#3a2a20', -.15), browTilt: -.12 }); box(head, .05, .012, .02, VFOES ? '#9a4a62' : '#8a2a3a', 0, .04, .15, NS); }
    if (o.hair) {
      ball(head, .16, o.hair, 0, .17, -.04, 1).scale.set(1.05, .7, 1.1);
      if (VFOES) { // round 33: her hair streams in locks that fly with her
        hairLocks(r, head, { color: o.hair, color2: shade(o.hair, -.1), n: 2, k: 2, len: .3, r: .05, at: [0, .12, -.02], spread: .12, fan: -.15, tilt: .05, wrap: 0, drop: 0, taper: .35 });
        hairLocks(r, head, { color: o.hair, color2: shade(o.hair, -.1), n: 3, k: 3, len: .42, r: .05, at: [0, .14, -.13], spread: .08, g: .9 });
      } else { for (const s of [-1, 1]) box(head, .06, .3, .08, o.hair, s * .12, .0, -.05); for (let i = 0; i < 4; i++) box(head, .1, .35, .04, o.hair, (i - 1.5) * .06, -.05, -.14); }
    }
    if (o.torso) { const t2 = tcyl(core, .18, .14, .35, sk, 0, .02, .2, 8); t2.rotation.x = -.6; for (const s of [-1, 1]) { const a = pivot(core, s * .16, .1, .25); seg(a, [0, 0, 0], [s * .05, -.28, .12], .045, .035, sk, 5); (r.fArms ||= []).push({ a, s }); } }
  }
  // wings: inner and outer panels, the outer one on its own joint
  r.wings = [];
  for (const s of [-1, 1]) {
    const sh = pivot(core, s * .16, .08, .02), sp = o.span;
    let el;
    if (o.wing === 'bat' || o.wing === 'rag') {
      seg(sh, [0, 0, 0], [s * sp * .5, .1, -.05], .03, .025, shade(wc, -.2), 4); el = pivot(sh, s * sp * .5, .1, -.05);
      seg(el, [0, 0, 0], [s * sp * .5, -.05, -.2], .025, .01, shade(wc, -.2), 4);
      box(sh, sp * .5, .012, .32, wc, s * sp * .25, .03, -.18); box(el, sp * .5, .012, .34, wc, s * sp * .25, -.03, -.2);
      if (o.wing === 'rag') for (let i = 0; i < 3; i++) cone(el, .05, .2, wc, s * sp * (.15 + i * .15), -.05, -.38, 3).rotation.x = -PI / 2;
    } else if (o.wing === 'insect') {
      const m1 = box(sh, sp, .008, .22, wc, s * sp * .5, .02, -.05, { opacity: .55 }); m1.rotation.y = s * -.2; el = pivot(sh, 0, 0, -.12); box(el, sp * .8, .008, .16, wc, s * sp * .4, 0, -.05, { opacity: .5 }).rotation.y = s * -.4;
    } else {
      for (let i = 0; i < 3; i++) box(sh, sp * (.5 - i * .05), .03, .15, i % 2 ? wc : (o.wl || shade(wc, .15)), s * sp * (.26 - i * .02), -i * .02, -.04 - i * .12).rotation.y = s * i * .1;
      el = pivot(sh, s * sp * .5, 0, 0); for (let i = 0; i < 4; i++) box(el, sp * (.55 - i * .06), .025, .13, i % 2 ? wc : (o.wl || shade(wc, .15)), s * sp * .27, -i * .02, -.03 - i * .12).rotation.y = s * (i * .16 + .05);
      if (o.metalTips) for (let i = 0; i < 4; i++) cone(el, .03, .16, o.metalTips, s * sp * (.4 + i * .07), 0, -.1 - i * .1, 3).rotation.z = -s * PI / 2;
    }
    r.wings.push({ sh, el, s });
  }
  // tail and legs
  const tail = pivot(core, 0, 0, insect ? -.6 : -.3); r.tail = tail;
  if (o.tail === 'fan') for (let i = 0; i < 5; i++) { const f = box(tail, .08, .02, .4, i % 2 ? c : (o.wl || l), (i - 2) * .06, 0, -.18); f.rotation.y = (i - 2) * .18; }
  if (o.tail === 'sting') cone(tail, .04, .2, '#1a1410', 0, 0, -.05, 4).rotation.x = -PI / 2;
  if (o.tail === 'rag') for (let i = 0; i < 3; i++) cone(tail, .08, .5, shade(c, -.1), (i - 1) * .08, -.05, -.2, 3).rotation.x = -PI / 2 - .3;
  r.feet = [];
  if (o.legs === 'talon') for (const s of [-1, 1]) { const lg = pivot(core, s * .1, -.18, -.02); seg(lg, [0, 0, 0], [0, -.25, .05], .035, .025, o.legC || '#d89a34', 4); for (const a of [-.4, 0, .4]) cone(lg, .015, .1, '#221a1c', Math.sin(a) * .05, -.27, .07, 3, NS).rotation.x = PI / 2 + .5; r.feet.push(lg); }
  if (o.legs === 'insect') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const lg = pivot(core, s * .14, -.08, .1 - i * .12); seg(lg, [0, 0, 0], [s * .15, -.12, 0], .015, .012, '#1a1410', 3); seg(lg, [s * .15, -.12, 0], [s * .2, -.3, .02], .012, .006, '#1a1410', 3); r.feet.push(lg); }
  r.kind = 'fly'; r.o = o; r.lift = 0;
  dress(r, [[c, o.tile || (insect ? 'chitin' : 'feather')], [l, o.tile || (insect ? 'chitin' : 'feather')], [wc, o.wing === 'feather' ? 'feather' : null], [o.wl, 'feather'], [o.hair, 'strands'], [o.skin, 'skin']]);
  glint(r, head, 0, .05, .25, .55);
  nightKit(r, o.glow || '#ffe060', .45 * o.span + .2, body, .8);
  return finish(sized(r, o.s));
}
export function animFly(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const o = r.o, insect = o.wing === 'insect', F = st.feat, go = st.featPh && st.featPh !== 'wind';
  r.phase = (r.phase || 0) + dt * (insect ? 38 : o.wing === 'bat' ? 12 : 8) * (st.moving ? 1.15 : 1);
  const fp = r.phase;
  let wZ = Math.sin(fp) * (insect ? .5 : .85) + .15, wY = 0, oZ = Math.sin(fp - .9) * .5, bX = st.moving ? .25 : .08, lift = .25 + Math.sin(fp - 1) * .08;
  if (ph.wu >= 0 || (F === 'dive' && !go)) { const k = ph.wu >= 0 ? ph.wu : st.featK; wZ = lerp(wZ, 1.1, k); bX = lerp(bX, -.35, k); lift += .15 * k; }
  if (ph.at >= 0 || (F === 'dive' && go)) { const a = ph.at >= 0 ? ph.at : .5; wZ = lerp(wZ, -.3, Math.sin(a * PI)); wY = .9 * Math.sin(a * PI); bX = lerp(bX, .8, Math.sin(a * PI)); }
  if (st.flinch) { bX -= st.flinch * 1.2; wZ += st.flinch * 2; }
  r.core.position.y = lift; r.core.rotation.x = bX; r.core.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .2 : Math.sin(r.t * 1.3) * .05;
  for (const { sh, el, s } of r.wings) { sh.rotation.set(0, s * wY, s * wZ); el.rotation.set(0, s * wY * .5, s * oZ); }
  r.head.rotation.x = -bX * .6 + (ph.at >= 0 ? .3 * Math.sin(ph.at * PI) : 0);
  if (r.mand) r.mand.forEach((m, i) => { m.rotation.y = (i ? -1 : 1) * (.2 + Math.abs(Math.sin(r.t * 9)) * .3); });
  if (r.fArms) r.fArms.forEach(({ a, s }) => { a.rotation.x = ph.wu >= 0 ? -1.4 : -.2 + Math.sin(r.t * 2) * .1; });
  for (const f of r.feet) f.rotation.x = st.moving ? .6 : .2;
  r.lift = lift;
  tick(r, dt, ph);
}

// ================================================================== SERPENTS (and eels, the centipede, the two-ended snake)
// o: {s, n segments, r radius, c, d, l belly, heads: [kinds] ('snake'|'dog'|'eel'|'whale'|'dragon'), both (a head at each
//     end), legs (centipede pairs), frill, crest, fins, stripe}
function sHead(r, par, o, kind, back) {
  const c = o.c, l = o.l || shade(c, .2), R = o.r, H = pivot(par, 0, 0, 0);
  let jaw = null;
  if (kind === 'dog') {
    ball(H, R * 1.05, o.dogC || '#6a6a72', 0, .02, .05, 1).scale.set(1, .95, 1.1); box(H, R * .8, R * .6, R * 1.6, o.dogC || '#6a6a72', 0, -.02, R * 1.2);
    box(H, R * .4, R * .3, R * .3, '#16141a', 0, .02, R * 2, NS); for (const s of [-1, 1]) cone(H, R * .35, R, shade(o.dogC || '#6a6a72', -.15), s * R * .55, R * .85, 0, 4).rotation.z = -s * .2;
    jaw = pivot(H, 0, -R * .45, R * .3); box(jaw, R * .7, R * .22, R * 1.4, '#c8b8a8', 0, 0, R * .7); for (const s of [-1, 1]) cone(jaw, R * .09, R * .3, '#f4efe2', s * R * .22, R * .15, R * 1.2, 3, NS);
    eyes(r, H, [-R * .4, R * .4], R * .35, R * .95, R * .25, R * .18, '#e3b540', '#ffe65a', -.2);
  } else if (kind === 'whale') {
    ball(H, R * 1.2, c, 0, 0, R * .4, 1).scale.set(1, .85, 1.5);
    jaw = pivot(H, 0, -R * .35, R * .2); box(jaw, R * 1.5, R * .3, R * 2, l, 0, -R * .1, R * .9); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) cone(jaw, R * .08, R * .35, '#f4efe2', s * R * .6, R * .1, R * (.3 + i * .35), 3, NS);
    eyes(r, H, [-R * .8, R * .8], R * .4, R * .9, R * .25, R * .2, '#e8d040', '#9ff0ff', 0);
  } else { // a snake's head (eel and dragon variants)
    ball(H, R * 1.1, c, 0, 0, R * .3, 1).scale.set(1, .75, 1.45);
    if (kind === 'dragon') for (const s of [-1, 1]) seg(H, [s * R * .5, R * .5, 0], [s * R * .8, R * 1.1, -R * 1.2], R * .15, R * .04, o.hornC || '#e6d6aa', 4);
    jaw = pivot(H, 0, -R * .3, R * .1); box(jaw, R * 1.2, R * .25, R * 1.4, l, 0, -R * .05, R * .7);
    for (const s of [-1, 1]) cone(H, R * .08, R * .4, '#f4efe2', s * R * .35, -R * .35, R * 1.2, 3, NS).rotation.x = PI;
    eyes(r, H, [-R * .55, R * .55], R * .3, R * .95, R * .28, R * .2, o.eye || '#e8d040', o.glow || '#c8ff60', -.3);
    if (o.frill) for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.6; const f = cone(H, R * .15, R * 1.2, i % 2 ? o.frill : shade(o.frill, -.15), Math.sin(a) * R * .9, Math.cos(a) * R * .7, -R * .3, 3); f.rotation.set(-Math.cos(a) * 1.3 - .3, 0, -Math.sin(a) * 1.3); }
    if (kind === 'eel') { box(H, R * .05, R * .9, R * 1.6, o.finC || shade(c, -.2), 0, R * .6, -R * .2); }
  }
  if (back) H.rotation.y = PI;
  return { H, jaw };
}
function mkSerp(o) {
  o = Object.assign({ s: 1, n: 8, r: .22, c: '#2f5d36', heads: ['snake'] }, o);
  const r = rigBase(o.r * .95); const { body } = r, c = o.c, d = o.d || shade(c, -.15), l = o.l || shade(c, .2);
  r.segs = []; let par = body;
  for (let i = 0; i < o.n; i++) {
    const p = pivot(par, 0, 0, i ? -o.r * 1.5 : 0), rr = o.r * (1 - (i / o.n) * (o.both ? 0 : .65));
    ball(p, rr, o.stripe && i % 3 === 1 ? o.stripe : i % 2 ? c : d, 0, 0, -o.r * .7, 1).scale.set(1, .8, 1.3);
    ball(p, rr * .8, l, 0, -rr * .35, -o.r * .7, 0).scale.set(.9, .4, 1.2);
    if (o.legs) for (const s of [-1, 1]) { const lg = pivot(p, s * rr * .8, -rr * .2, -o.r * .7); seg(lg, [0, 0, 0], [s * rr * 1.1, -rr * .7, rr * .2], rr * .12, rr * .06, o.legs, 3); (r.cLegs ||= []).push({ lg, i, s }); }
    if (o.crest && i < o.n - 2) cone(p, rr * .25, rr * .9, o.crest, 0, rr * .8, -o.r * .7, 3).rotation.x = -.4;
    if (o.fins && i % 2 === 0) for (const s of [-1, 1]) box(p, rr * 1.4, .02, rr * .8, o.fins, s * rr * .9, 0, -o.r * .7).rotation.z = s * .3;
    r.segs.push(p); par = p;
  }
  // the neck rises from the first segment; several heads fan out on their own necks
  r.necks = [];
  const nh = o.heads.length;
  for (let k = 0; k < nh; k++) {
    const f = nh > 1 ? k - (nh - 1) / 2 : 0, NL = o.neck ?? 2.2; // several heads lean out from each other like a hydra's
    const nk = pivot(body, f * o.r * 1.8, o.r * .3, o.r * .4); nk.rotation.y = f * -.3; nk.rotation.z = -f * .45;
    const n1 = pivot(nk, 0, 0, 0); seg(n1, [0, 0, 0], [0, o.r * NL, o.r * NL * .55], o.r * .85, o.r * .62, c, 6); ball(n1, o.r * .72, l, 0, o.r * NL * .45, o.r * NL * .36, 0).scale.set(.8, 1.4, .5);
    const tip = pivot(n1, 0, o.r * NL, o.r * NL * .55), hd = sHead(r, tip, o, o.heads[k]);
    r.necks.push({ nk, n1, tip, hd, ph: k * 1.7 });
  }
  r.head = r.necks[0].tip; r.jaw = r.necks[0].hd.jaw;
  if (o.both) { const last = r.segs[r.segs.length - 1], bh = pivot(last, 0, 0, -o.r * 1.6); r.back = sHead(r, bh, o, 'snake', true); }
  else if (o.rattle) cone(r.segs[r.segs.length - 1], o.r * .4, o.r * 1.5, o.rattle, 0, 0, -o.r * 1.6, 4).rotation.x = -PI / 2;
  r.kind = 'serp'; r.o = o;
  dress(r, [[c, o.tile || 'scale'], [d, o.tile || 'scale'], [l, 'fine'], [o.dogC || null, 'fur'], [o.frill, null]]);
  glint(r, r.head, 0, o.r, o.r * 2, .6);
  nightKit(r, o.glow || '#c8ff60', o.r * 3, body, .6);
  return finish(sized(r, o.s));
}
export function animSerp(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (st.moving ? 6 * Math.max(.6, Math.min(1.8, st.speed ?? 1)) : 1.5);
  const amp = .18 + r.gw * .22, o = r.o;
  r.segs.forEach((p, i) => { p.rotation.y = Math.sin(r.phase - i * .9) * amp * (i ? 1 : .5); p.position.y = i ? 0 : 0; });
  if (r.cLegs) for (const { lg, i, s } of r.cLegs) lg.rotation.x = Math.sin(r.phase * 2 - i * .8 + (s > 0 ? PI : 0)) * .6 * (.3 + r.gw);
  const F = st.feat, fk = st.featK ?? 0, go = st.featPh && st.featPh !== 'wind';
  r.necks.forEach((N, k) => {
    let rx = -.15 + Math.sin(r.t * 1.4 + N.ph) * .08, hx = .2, jaw = Math.max(0, Math.sin(r.t * 1.1 + N.ph)) * .1;
    if (ph.wu >= 0 || (F && !go)) { const w = ph.wu >= 0 ? ph.wu : fk; rx = lerp(rx, -.75, w); hx = lerp(hx, -.3, w); jaw = lerp(jaw, .7, w); }
    if (ph.at >= 0) { const a = ph.at, c1 = ease(a / .3), c2 = ease((a - .5) / .5); rx = lerp(lerp(-.75, .55, c1), -.15, c2); hx = lerp(lerp(-.3, .45, c1), .2, c2); jaw = lerp(.9, .1, c1); }
    if (F && go) { rx = .35; hx = .3; jaw = .9; }
    if (st.flinch) rx -= st.flinch * 1.5;
    N.n1.rotation.x = rx; N.n1.rotation.y = Math.sin(r.t * .9 + N.ph) * .15 * (1 - r.gw); N.hd.H.rotation.x = hx; if (N.hd.jaw) N.hd.jaw.rotation.x = jaw;
  });
  if (r.back) { r.back.H.rotation.x = Math.sin(r.t * 1.7) * .2; if (r.back.jaw) r.back.jaw.rotation.x = Math.max(0, Math.sin(r.t * 2.2)) * .5; }
  r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  r.body.position.y = r.bodyH + (st.lurk ? -o.r * .8 : 0);
  tick(r, dt, ph);
}

// ================================================================== CRAWLERS (ants, spiders, the great crab, Arachne)
// o: {s, kind ('ant'|'spider'|'crab'|'arachne'), c, d, l, x (legs), eye, glow, mark}
function mkBug(o) {
  o = Object.assign({ s: 1, kind: 'ant', c: '#3a2a22' }, o);
  const k = o.kind, r = rigBase(k === 'crab' ? .45 : k === 'ant' ? .38 : .5); const { body } = r, c = o.c, d = o.d || shade(c, -.12), l = o.l || shade(c, .18), x = o.x || d;
  let legN = 6;
  if (k === 'ant') {
    ball(body, .16, c, 0, .02, .18, 1).scale.set(1, .9, 1.1); ball(body, .22, c, 0, .05, -.28, 1).scale.set(.9, .85, 1.35); ball(body, .07, d, 0, 0, -.02, 0);
  } else if (k === 'spider' || k === 'arachne') {
    legN = 8; ball(body, .2, c, 0, 0, .12, 1).scale.set(1, .7, 1.05); const ab = ball(body, .34, d, 0, .1, -.32, 1); ab.scale.set(1, .85, 1.15);
    if (o.mark) for (let i = 0; i < 3; i++) box(body, .1, .03, .08, o.mark, 0, .38, -.2 - i * .12, NS);
    for (let i = 0; i < (o.hair ? 10 : 0); i++) cone(body, .03, .12, shade(d, -.1), Math.sin(i) * .25, .25, -.3 + Math.cos(i) * .2, 3).rotation.z = Math.sin(i) * .8;
  } else if (k === 'crab') {
    const sh = ball(body, .55, c, 0, .05, 0, 1); sh.scale.set(1.2, .45, .9); for (let i = 0; i < 6; i++) ball(body, .09, d, Math.sin(i * 1.3) * .4, .25, Math.cos(i * 1.7) * .25, 0).scale.set(1, .6, 1);
    for (let i = 0; i < 5; i++) cone(body, .05, .14, l, (i - 2) * .2, .1, .48, 3).rotation.x = PI / 2;
  }
  // head
  const head = pivot(body, 0, k === 'crab' ? .1 : .03, k === 'crab' ? .45 : k === 'ant' ? .32 : .28); r.head = head;
  r.mand = [];
  if (k === 'ant' || k === 'spider') {
    ball(head, k === 'ant' ? .14 : .1, c, 0, 0, .04, 1).scale.set(1.1, .9, 1);
    for (const s of [-1, 1]) { const m = pivot(head, s * .06, -.05, .1); seg(m, [0, 0, 0], [-s * .05, -.03, .14], .03, .01, x, 4); r.mand.push(m); }
    if (k === 'ant') for (const s of [-1, 1]) { seg(head, [s * .05, .1, .05], [s * .2, .25, .2], .015, .01, d, 3); seg(head, [s * .2, .25, .2], [s * .24, .2, .38], .012, .008, d, 3); }
    eyes(r, head, k === 'spider' ? [-.06, -.025, .025, .06] : [-.09, .09], .05, k === 'ant' ? .12 : .1, k === 'spider' ? .03 : .05, k === 'spider' ? .03 : .04, o.eye || '#1a1418', o.glow || '#ff3a2a', 0, 'gem');
  } else if (k === 'crab') {
    for (const s of [-1, 1]) { seg(head, [s * .1, .05, 0], [s * .12, .22, .05], .02, .02, d, 3); ball(head, .045, '#1a1418', s * .12, .24, .05, 0); }
    eyes(r, head, [-.12, .12], .25, .1, .04, .04, '#1a1418', o.glow || '#ff8a4a', 0, 'gem');
    r.claws = [];
    for (const s of [-1, 1]) { // the great pincers
      const sh = pivot(body, s * .45, .05, .35); seg(sh, [0, 0, 0], [s * .25, .1, .25], .08, .07, c, 5); const fo = pivot(sh, s * .25, .1, .25);
      ball(fo, .16, c, 0, 0, .1, 1).scale.set(.8, .7, 1.4); const up = pivot(fo, 0, .05, .2); cone(up, .07, .32, l, 0, 0, .15, 4).rotation.x = PI / 2;
      cone(fo, .07, .3, l, 0, -.06, .32, 4).rotation.x = PI / 2; r.claws.push({ sh, fo, up, s });
    }
  } else if (k === 'arachne') { // a woman's body rising from the spider's
    const t0 = pivot(body, 0, .12, .25); r.waist = t0; const sk = o.skin || '#c8a0a8';
    tcyl(t0, .16, .2, .2, d, 0, .1, 0, 8); tcyl(t0, .22, .16, .45, sk, 0, .42, 0, 8).scale.z = .75; tcyl(t0, .06, .07, .1, sk, 0, .68, 0, 6);
    const hh = pivot(t0, 0, .72, 0); r.head = hh; ball(hh, .15, sk, 0, .14, 0, 1).scale.set(1, 1.08, 1); ball(hh, .17, o.hair || '#1a1018', 0, .2, -.04, 1).scale.set(1.05, .8, 1.1);
    for (const s of [-1, 1]) box(hh, .07, .45, .1, o.hair || '#1a1018', s * .13, -.05, -.06);
    eyes(r, hh, [-.07, -.03, .03, .07], .17, .14, .025, .025, '#c0102a', '#ff3a5a', 0, 'gem');
    r.armsA = []; for (const s of [-1, 1]) { const A = pivot(t0, s * .25, .6, 0); ball(A, .07, sk, 0, 0, 0, 0); seg(A, [0, 0, 0], [0, -.3, .05], .05, .04, sk, 5); const E = pivot(A, 0, -.3, .05); seg(E, [0, 0, 0], [0, -.28, .08], .04, .03, sk, 5); ball(E, .06, '#e8e4dc', 0, -.3, .08, 0, GLOW); r.armsA.push({ A, E, s }); }
  }
  // legs: pairs, each a hip, a knee up high and a long shin to the ground
  r.bl = [];
  const span = k === 'crab' ? .6 : k === 'ant' ? .38 : .55, hh2 = r.bodyH;
  for (let i = 0; i < legN; i++) {
    const s = i % 2 ? 1 : -1, row = Math.floor(i / 2), rows = legN / 2, z = (k === 'crab' ? .1 : .15) - row * (k === 'crab' ? .18 : k === 'ant' ? .12 : .14);
    const hip = pivot(body, s * (k === 'crab' ? .45 : .12), 0, z); hip.rotation.y = s * ((row - (rows - 1) / 2) * -.35);
    seg(hip, [0, 0, 0], [s * span * .55, span * .45, 0], o.legR || .035, o.legR ? o.legR * .8 : .028, x, 4);
    const kn = pivot(hip, s * span * .55, span * .45, 0); seg(kn, [0, 0, 0], [s * span * .45, -(hh2 + span * .45), 0], o.legR ? o.legR * .8 : .028, .01, x, 4);
    r.bl.push({ hip, kn, s, row, ph: (row % 2 === (s > 0 ? 0 : 1)) ? 0 : PI });
  }
  r.kind = 'bug'; r.o = o;
  dress(r, [[c, o.tile || 'chitin'], [d, o.tile || 'chitin'], [l, 'chitin'], [x, 'chitin'], [o.skin, 'skin'], [o.hair, 'strands']]);
  glint(r, r.head, 0, .05, .25, .6);
  nightKit(r, o.glow || '#ff3a2a', .6 * (k === 'crab' ? 1.5 : 1), body, .4);
  return finish(sized(r, o.s));
}
export function animBug(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  r.phase = (r.phase || 0) + dt * (st.moving ? 14 * Math.max(.6, Math.min(1.8, st.speed ?? 1)) : 1);
  for (const B of r.bl) { const q = r.phase + B.ph; B.hip.rotation.x = Math.sin(q) * .35 * r.gw; B.hip.rotation.z = B.s * Math.max(0, Math.cos(q)) * .25 * r.gw; }
  let bX = 0, bY = Math.abs(Math.sin(r.phase)) * .02 * r.gw, hX = 0, m = .2 + Math.abs(Math.sin(r.t * 6)) * .15;
  if (ph.wu >= 0) { bX = -.25 * ph.wu; bY += .06 * ph.wu; m = .6; }
  if (ph.at >= 0) { const c1 = ease(ph.at / .3), c2 = ease((ph.at - .5) / .5); bX = lerp(lerp(-.25, .25, c1), 0, c2); m = lerp(.6, 0, c1); hX = .3 * c1 * (1 - c2); }
  if (st.feat && st.featPh === 'wind') { bX = -.3; bY += .08; }
  if (st.flinch) bX -= st.flinch;
  if (st.lurk) bY -= .15;
  r.body.position.y = r.bodyH + bY; r.body.rotation.x = bX; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0; r.head.rotation.x = hX;
  r.mand.forEach((md, i) => { md.rotation.y = (i ? -1 : 1) * m; });
  if (r.claws) for (const C of r.claws) { const op = ph.wu >= 0 ? .6 : ph.at >= 0 ? lerp(.6, 0, ease(ph.at / .25)) : .15 + Math.sin(r.t * 2 + C.s) * .1; C.up.rotation.x = -op; C.sh.rotation.x = ph.wu >= 0 ? -.6 : ph.at >= 0 ? -.6 + 1.1 * Math.sin(ph.at * PI) : Math.sin(r.t * 1.5) * .1; C.sh.rotation.y = C.s * (st.lurk ? .6 : 0); }
  if (r.armsA) for (const A of r.armsA) { A.A.rotation.set(ph.wu >= 0 || st.feat ? -2.4 : -.4 + Math.sin(r.t * 2 + A.s) * .15, 0, A.s * .3); A.E.rotation.x = -.5; }
  if (r.waist) r.waist.rotation.x = ph.at >= 0 ? .3 * Math.sin(ph.at * PI) : -.05;
  tick(r, dt, ph);
}

// ================================================================== ONE-OFFS
// Hephaestus' tripod: a bronze cauldron that walks on three legs, fire in its bowl
function mkTripod(o) {
  const r = rigBase(1.2); const { body } = r, B = o.c || '#b4822e', D = shade(B, -.2);
  const bowl = tcyl(body, .55, .3, .4, B, 0, .15, 0, 10); ring1(body, .55, .04, shade(B, .15), .35, 0).rotation.x = PI / 2;
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; ball(body, .1, D, Math.sin(a) * .55, .32, Math.cos(a) * .55, 0); }
  r.fire = pivot(body, 0, .36, 0); for (let i = 0; i < 5; i++) cone(r.fire, .14, .45, i % 2 ? '#ff8a2a' : '#ffd04a', Math.sin(i * 1.3) * .2, .2, Math.cos(i * 1.3) * .2, 4, GLOW);
  r.head = r.fire;
  r.tl = []; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + PI / 3, hip = pivot(body, Math.sin(a) * .35, 0, Math.cos(a) * .35); hip.rotation.y = a; seg(hip, [0, 0, 0], [0, -.55, .35], .06, .05, B, 5); const kn = pivot(hip, 0, -.55, .35); seg(kn, [0, 0, 0], [0, -.65, -.15], .05, .03, D, 5); box(kn, .16, .06, .2, D, 0, -.67, -.12); r.tl.push({ hip, kn, i }); }
  eyes(r, body, [-.12, .12], .05, .57, .07, .05, '#ff6a1a', '#ffd04a', 0, 'gem');
  r.kind = 'tripod'; r.o = o;
  dress(r, [[B, 'bronze'], [D, 'bronze']]); glint(r, r.fire, 0, .5, 0, .7); nightKit(r, '#ff8a2a', .9, body, .8);
  return finish(sized(r, o.s || 1));
}
export function animTripod(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004); r.phase = (r.phase || 0) + dt * (st.moving ? 7 : 1);
  for (const L of r.tl) { const q = r.phase + L.i * TAU / 3; L.hip.rotation.x = Math.sin(q) * .3 * r.gw; L.kn.rotation.x = Math.max(0, Math.cos(q)) * .4 * r.gw; }
  r.body.position.y = r.bodyH + Math.abs(Math.sin(r.phase * 1.5)) * .05 * r.gw - (ph.wu >= 0 ? .1 * ph.wu : 0);
  r.body.rotation.x = ph.at >= 0 ? -.25 * Math.sin(ph.at * PI) : 0; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .12 : 0;
  r.fire.scale.set(1, 1 + Math.sin(r.t * 11) * .15 + (ph.wu >= 0 ? ph.wu * .8 : 0), 1); r.fire.rotation.y = r.t * 2;
  tick(r, dt, ph);
}
// the Lotus bloom (by the Lotus-eaters' shore and in the Hesperides): a rooted flower that lobs sleep-spores
function mkLotus(o) {
  const r = rigBase(0); const { body } = r, P = o.c || '#e8a0d8', G = '#3f7a3a';
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, lf = box(body, .5, .03, .9, i % 2 ? G : shade(G, .12), Math.sin(a) * .5, .05, Math.cos(a) * .5); lf.rotation.y = a; lf.rotation.x = .1; }
  const stem = pivot(body, 0, 0, 0); r.stem = stem; seg(stem, [0, 0, 0], [0, 1, .1], .08, .06, G, 6);
  const head = pivot(stem, 0, 1, .1); r.head = head; r.petals = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = pivot(head, Math.sin(a) * .12, 0, Math.cos(a) * .12); p.rotation.y = a; const m = box(p, .26, .04, .5, i % 2 ? P : shade(P, .12), 0, .12, .2); m.rotation.x = -.7; r.petals.push(p); }
  ball(head, .16, '#f0d040', 0, .05, 0, 1); for (let i = 0; i < 6; i++) ball(head, .04, '#fff8c0', Math.sin(i) * .1, .15, Math.cos(i) * .1, 0, GLOW);
  eyes(r, head, [-.06, .06], .12, .14, .04, .04, '#3a1a3a', '#ff8ae8', 0, 'gem');
  r.kind = 'lotus'; r.o = o; dress(r, [[G, 'leaf'], [shade(G, .12), 'leaf']]); glint(r, head, 0, .3, 0, .6); nightKit(r, '#ff8ae8', .8, body, 1);
  return finish(sized(r, o.s || 1));
}
export function animLotus(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const open = ph.wu >= 0 ? 1 - ph.wu * .8 : ph.at >= 0 ? .2 + ph.at * .8 : .7 + Math.sin(r.t * 1.2) * .1, lurk = st.lurk ? 1 : 0;
  r.petals.forEach((p, i) => { p.rotation.x = lerp(.9, -.4, open * (1 - lurk * .9)); });
  r.stem.rotation.x = ph.at >= 0 ? .5 * Math.sin(ph.at * PI) : ph.wu >= 0 ? -.3 * ph.wu : Math.sin(r.t * .9) * .06; r.stem.rotation.z = Math.sin(r.t * .7) * .05 + (st.stagger ? Math.sin(st.stagger * 30) * .15 : 0);
  tick(r, dt, ph);
}
// the sea nettle: a floating bell with trailing stingers; it swells and bursts
function mkJelly(o) {
  const r = rigBase(.9); const { body } = r, C = o.c || '#a8d8f0';
  const bell = ball(body, .42, C, 0, .2, 0, 1, { opacity: .7 }); bell.scale.set(1, .7, 1); r.bell = bell;
  ball(body, .2, o.core || '#f0a8e8', 0, .15, 0, 1, GLOW); r.head = body;
  r.str = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = pivot(body, Math.sin(a) * .3, 0, Math.cos(a) * .3); for (let j = 0; j < 3; j++) seg(p, [0, -j * .25, 0], [0, -(j + 1) * .25, 0], .03 - j * .008, .02 - j * .006, shade(C, -.1), 3, { opacity: .8 }); r.str.push({ p, a }); }
  eyes(r, body, [-.1, .1], .2, .4, .05, .05, '#2a4a6a', '#9ff0ff', 0, 'gem');
  if (VFOES) for (const S of r.str) jiggle(r, S.p, { axis: [0, -1, 0], len: .7, k: 70, damp: 5, g: .4, max: .7 }); // round 33: the strings trail as it drifts
  r.kind = 'jelly'; r.o = o; glint(r, body, 0, .5, 0, .6); nightKit(r, '#9ff0ff', .7, body, .5);
  return finish(sized(r, o.s || 1));
}
export function animJelly(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt;
  const pulse = Math.sin(r.t * 3), swell = st.feat === 'boom' ? st.featK : 0;
  r.bell.scale.set(1 + pulse * .08 + swell * .4, .7 - pulse * .08 + swell * .3, 1 + pulse * .08 + swell * .4);
  r.body.position.y = r.bodyH + Math.sin(r.t * 1.5) * .12;
  for (const S of r.str) S.p.rotation.set(Math.sin(r.t * 2 + S.a) * .3 + (st.moving ? .4 : 0), 0, Math.cos(r.t * 1.7 + S.a) * .25);
  if (ph.at >= 0) r.body.rotation.x = .4 * Math.sin(ph.at * PI); else r.body.rotation.x = 0;
  tick(r, dt, ph);
}
// Polypus, the shore octopus: a great mantle on eight arms
function mkOctopus(o) {
  const r = rigBase(.6); const { body } = r, C = o.c || '#b4503a', D = shade(C, -.15), Lc = shade(C, .2);
  const mantle = ball(body, .5, C, 0, .45, -.25, 1); mantle.scale.set(1, 1.2, 1.3); ball(body, .4, C, 0, .1, .05, 1).scale.set(1.15, .7, 1);
  r.head = pivot(body, 0, .2, .3); eyes(r, r.head, [-.25, .25], .05, .05, .09, .07, '#e8c040', '#ffe060', -.3);
  for (const s of [-1, 1]) ball(body, .13, Lc, s * .25, .25, .25, 0).scale.set(1, 1, .6);
  r.arms = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, p = pivot(body, Math.sin(a) * .35, 0, Math.cos(a) * .35 + .05); p.rotation.y = a; const segs = []; let par = p; for (let j = 0; j < 4; j++) { const q = pivot(par, 0, 0, j ? .28 : 0); const ar = VFOES ? .11 - j * .016 : .1 - j * .018; ball(q, ar, j % 2 ? C : D, 0, 0, .14, 0).scale.set(1, .8, VFOES ? .36 / (2 * ar) : 1.6); /* round 33: tapered links that overlap into one arm */ segs.push(q); par = q; } r.arms.push({ p, segs, a }); }
  if (VFOES) for (const A of r.arms) tailRope(r, A.segs, { axis: [0, 0, 1], len: .28, k: 90, damp: 6, g: .35, max: .7 }); // round 33: the arms trail and coil after its moves
  r.kind = 'octo'; r.o = o; dress(r, [[C, 'hide'], [D, 'hide'], [Lc, 'skin']]); glint(r, r.head, 0, .2, .2, .7); nightKit(r, '#ffe060', 1.1, body, .6);
  return finish(sized(r, o.s || 1));
}
export function animOctopus(r, dt, st) {
  const ph = phases(r, st); weights(r, dt, ph); r.t += dt; r.gw += ((st.moving ? 1 : 0) - r.gw) * damp(dt, .004);
  const lash = ph.at >= 0 ? Math.sin(ph.at * PI) : 0, rear = ph.wu >= 0 ? ph.wu : 0;
  for (const A of r.arms) A.segs.forEach((q, j) => { q.rotation.x = Math.sin(r.t * 2.5 + A.a * 2 + j) * .25 - (j ? .15 : -.25) - (Math.abs(Math.sin(A.a)) < .5 && Math.cos(A.a) > 0 ? (rear * .5 - lash * .9) * (j + 1) * .4 : 0); q.rotation.y = Math.sin(r.t * 1.5 + A.a + j) * .2 * (1 + r.gw); });
  r.body.position.y = r.bodyH + rear * .25 + Math.sin(r.t * 2) * .03; r.body.rotation.x = -rear * .25 + lash * .2;
  tick(r, dt, ph);
}

// ================================================================== the kinds
// Base stats are at level 1 (rpg.js scaleMonster lifts them with level); roles: swarm ~16 hp, light ~30, fighter ~45,
// brute ~75, elite 150+. dmg is per blow. Kept in line with the 35 older kinds (see the round-22 report's table).
const K = {};
const def = (id, d) => { K[id] = d; };
// a stat line: hp, dmg, speed, then whatever else (range, windup, lunge, recover, aggro and the moves)
const st = (hp, dmg, speed, x = {}) => Object.assign({ hp, dmg, speed, range: 1.8, windup: .5, lunge: 6, recover: .9, aggro: 13 }, x);
const BLOOD = '#c8323c';


// ---------------------------------------------------------------- Attica's fields and olive groves (levels 1-6)
def('sminthRat', { b: 'quad', o: { s: .66, len: .95, w: .4, h: .26, c: '#6b5a52', head: 'rat', tail: 'rat', eye: '#e83020', glow: '#ff4a2a', gait: { walk: 15, run: 20, amp: .6, knee: .9 } },
  h: 0.76, r: .32, color: '#6b5a52', splash: ['#ffffff', BLOOD, '#8a7a70'], st: st(8, 4, 6, { range: 1.2, windup: .3, lunge: 7, recover: .55, zig: 7, aggro: 12 }),
  n: ['עכברוש סמינתי', 'Sminthian Rat'], i: ['החולדות שאפולו סמינתאוס שלח עם המגפה. באות בלהקות גדולות, מזגזגות, וכל אחת נופלת ממכה.', 'The plague rats Apollo Smintheus sent. They come in big packs, weaving as they run; each one falls to a single blow.'] });
def('corax', { b: 'fly', o: { s: .75, c: '#1c1a24', l: '#2c2a36', head: 'bird', beak: '#2a2830', span: .8, eye: '#d8e0f0', glow: '#c8d0ff', tail: 'fan' },
  h: 0.98, hy: .4, r: .35, fly: true, color: '#1c1a24', splash: ['#ffffff', BLOOD, '#3a3848'], st: st(12, 5, 5.6, { hover: 1.4, range: 1.4, windup: .35, lunge: 8, zig: 4, aggro: 15, feat: { kind: 'dive', cd0: .3, min: 4, max: 11, cd: 5, wind: .8, len: 12, speed: 15, mul: 1 } }),
  n: ['עורב המבשר', 'Corax'], i: ['העורב שאפולו השחיר על שהביא בשורה רעה. צולל באלכסון על הדרך שסימן; צעד הצידה מהפס.', "The crow Apollo burned black for bringing bad news. It dives down the lane it marks: step out of the strip."] });
def('marathonBull', { b: 'quad', o: { s: 1.15, len: 1.25, w: .62, h: .62, c: '#f0ece4', d: '#d8d0c4', l: '#ffffff', head: 'bull', horns: 'bull', hornC: '#3a3028', hoof: true, tail: 'tuft', mane: null, stripes: null, eye: '#c83020', glow: '#ff4a2a', charge: true, gait: { walk: 7, run: 11, amp: .45, knee: .7 } },
  h: 1.73, r: .75, color: '#f0ece4', splash: ['#ffffff', BLOOD, '#e8e0d0'], st: st(64, 12, 4.4, { range: 2, windup: .6, lunge: 12, recover: 1.1, aggro: 12, charge: true, leap: { min: 4, max: 13, cd: 5, h: .2, r: 1.9, dur: .6 }, expMul: 1.5, heavy: true }),
  n: ['שור מרתון', 'Bull of Marathon'], i: ['השור הלבן מכרתים שמשתולל בשדות אטיקה. רוקע ברגל, ואז דוהר בקו ישר דרך המקום שבו עמדת.', "The white bull from Crete that runs wild in Attica's fields. It paws the ground, then rushes in a straight line through where you stood."] });
def('gadfly', { b: 'fly', o: { s: .72, c: '#3a3020', head: 'insect', wing: 'insect', wc: '#d8e8f0', span: .55, stripe: '#e0b030', tail: 'sting', legs: 'insect', eyeC: '#2a8a3a', glow: '#c8ff60' },
  h: 0.82, hy: .3, r: .3, fly: true, color: '#e0b030', splash: ['#ffffff', '#c8e060', '#e0b030'], st: st(7, 4, 6.5, { hover: 1.1, range: 1.2, windup: .25, lunge: 9, recover: .5, zig: 9, aggro: 14, snare: [.3, 1.2, '#e0d060'], mat: 'shell' }),
  n: ['זבוב הרועים', 'Gadfly'], i: ['הזבוב שהרה שלחה לרדוף את איו. נחיל קטן ומעצבן; העקיצה מאטה אותך לרגע.', 'The fly Hera sent to torment Io. A small, maddening swarm; its sting slows you for a moment.'] });
def('maenad', { b: 'bip', o: { fem: 1, s: .95, skin: '#e6b48c', cloth: '#7a2a5a', cloth2: '#4a1a3a', hair: '#3a1a12', body: 'robe', weapon: 'thyrsus', pelt: '#8a5a3a', glow: '#ff8ad8', eye: '#3a1a10' },
  h: 1.98, r: .42, color: '#7a2a5a', splash: ['#ffffff', BLOOD, '#c890d0'], st: st(26, 7, 4.2, { range: 2.2, windup: .45, aggro: 14, heal: { r: 9, k: .22, cd: 5.5, color: '#c8f060' }, ranged: { kind: 'hex', min: 5, max: 13, cd: 4.5, windup: .8, mul: .7, kite: true } }),
  n: ['מנאדה', 'Maenad'], i: ['חוגגת פרועה של דיוניסוס. מרפאה את חברותיה בתירסוס (טבעת ירוקה) ויורה כישוף נוהה. הכי חשוב: להפיל אותה ראשונה.', "A wild reveller of Dionysus. She heals her pack with her thyrsus (a green ring) and throws a seeking hex. Bring her down first."] });
def('myrmex', { b: 'bug', o: { s: .75, kind: 'ant', c: '#5a2a1a', d: '#3a1a10', x: '#2a140c', glow: '#ff6a2a' },
  h: 0.85, r: .45, color: '#5a2a1a', splash: ['#ffffff', '#c8e060', '#5a2a1a'], st: st(20, 6, 4.8, { range: 1.5, windup: .35, aggro: 12, mat: 'shell', feat: { kind: 'burrow', cd0: .3, min: 5, max: 15, cd: 9, r: 1.6, up: .9, mul: 1.1 } }),
  n: ['מירמקס', 'Myrmex'], i: ['נמלה בגודל כלב, מבני עמו של אאקוס. נעלמת באדמה, רכס עפר רץ אלייך ואז היא פורצת מלמטה בעיגול שמסומן.', 'An ant the size of a dog, of the kind Zeus made into the Myrmidons. It digs in, a ridge of earth runs at you, and it bursts up inside the marked ring.'] });

// ---------------------------------------------------------------- forests: Arcadia, Thessaly's woods, Dodona (levels 6-18)
def('dryad', { b: 'bip', o: { s: 1.05, skin: '#6a5232', bodyC: '#6a5232', cloth: '#4a3a22', hair: '#4f8a3a', head: 'tree', body: 'bark', belt: false, weapon: 'none', claws: true, clawC: '#3a2a18', lurkPose: 'still', glow: '#c8ff60' },
  h: 2.39, r: .45, color: '#4f8a3a', splash: ['#ffffff', '#8fe05a', '#6a5232'], st: st(34, 9, 3.2, { range: 2, windup: .55, aggro: 12, mat: 'wood', ambush: { r: 6 }, ranged: { kind: 'roots', min: 4, max: 11, cd: 4, windup: .7, mul: .6 } }),
  n: ['דריאדה זועמת', 'Wrathful Dryad'], i: ['רוח של עץ אלון שמישהו כרת. עומדת דוממת כמו עץ עד שאת קרובה; השורשים שהיא שולחת לופתים את הרגליים.', 'The spirit of an oak someone felled. She stands still as a tree until you are close; the roots she sends grip your feet.'] });
def('arcadianBear', { b: 'quad', o: { s: 1.3, len: 1.15, w: .78, h: .55, c: '#4a3426', d: '#3a281c', l: '#6a5040', head: 'bear', tail: 'stub', claw: true, legR: .2, eye: '#2a1a10', glow: '#ffb03a', gait: { walk: 6, run: 9, amp: .4, knee: .6 } },
  h: 2.0, r: .85, color: '#4a3426', splash: ['#ffffff', BLOOD, '#6a5040'], st: st(78, 15, 3.6, { range: 2.2, windup: .7, lunge: 5, recover: 1.2, aggro: 11, heavy: true, expMul: 1.6, noStagger: true, feat: { kind: 'slam', max: 3.2, cd: 7, wind: 1.1, r: 3, mul: 1.4 } }),
  n: ['דובת ארקדיה', 'Arcadian Bear'], i: ['מצאצאי קליסטו, שזאוס הפך לדובה. מתרוממת על רגליה האחוריות ומכה בקרקע: צאי מהעיגול לפני שהיא נוחתת.', 'Of the line of Callisto, whom Zeus turned into a bear. She rears up and smashes the ground: get out of the ring before she lands.'] });
def('ceryneianHind', { b: 'quad', o: { s: 1, len: 1.05, w: .42, h: .72, c: '#c8a060', d: '#a88040', l: '#f0e0c0', head: 'deer', horns: 'antler', hornC: '#f0c840', hoof: true, x: '#c8a040', tail: 'stub', eye: '#3a2a10', glow: '#ffe060', charge: true, gait: { walk: 8, run: 13, amp: .55, knee: .9 } },
  h: 1.56, r: .5, color: '#c8a060', splash: ['#ffffff', BLOOD, '#f0c840'], st: st(30, 8, 6.4, { range: 1.9, windup: .45, lunge: 11, aggro: 16, charge: true, leap: { min: 5, max: 14, cd: 4.5, h: .3, r: 1.7, dur: .55 } }),
  n: ['איילת קרניטיה', 'Ceryneian Hind'], i: ['איילת ארטמיס עם קרני הזהב ופרסות הנחושת. מהירה מכל דבר ביער: מסתערת, נעלמת, וחוזרת.', "Artemis' hind with golden antlers and bronze hooves. Faster than anything in the woods: she charges, darts away and comes again."] });
def('lycan', { b: 'bip', o: { s: 1.2, skin: '#7a726a', cloth: '#5a524a', cloth2: '#3a342e', head: 'wolf', body: 'fur', weapon: 'claws', clawC: '#e8e0d0', furC: '#5a524a', belt: false, lower: 'goat', eye: '#e8c040', glow: '#ffe060', stride: .7, gaitR: 11 },
  h: 2.52, r: .5, color: '#5a4a40', splash: ['#ffffff', BLOOD, '#7a6a5a'], st: st(44, 12, 5.4, { range: 1.9, windup: .42, lunge: 9, aggro: 16, combo: .45, leap: { cd0: .4, min: 3.5, max: 9, cd: 4, h: 1.6, r: 1.7, wind: .6 } }),
  n: ['לוקאון', 'Lycan'], i: ['מבני ביתו של המלך לוקאון, שזאוס הפך לזאבים. קופץ מרחוק אל העיגול שסימן, ואז מכה פעמיים.', 'Of the house of King Lykaon, whom Zeus turned to wolves. It leaps into the ring it marks, then strikes twice.'] });
def('strix', { b: 'fly', o: { s: .8, c: '#4a3a3a', l: '#8a7a6a', head: 'owl', beak: '#c8b090', span: .95, eye: '#ff3a2a', glow: '#ff3a2a', tail: 'fan', wc: '#3a2a2a' },
  h: 1.04, hy: .4, r: .4, fly: true, color: '#4a3a3a', splash: ['#ffffff', BLOOD, '#8a7a6a'], st: st(22, 8, 5.2, { hover: 1.8, range: 1.5, windup: .4, lunge: 8, aggro: 16, drain: .6, feat: { kind: 'dive', cd0: .3, min: 4, max: 12, cd: 6, wind: .9, len: 13, speed: 15, mul: 1.15 } }),
  n: ['סטריקס', 'Strix'], i: ['ינשוף לילה ששותה דם. צולל על הפס שסימן, וכל מכה שפוגעת בך מחזירה לו חיים.', 'A night owl that drinks blood. It dives down the lane it marks, and every blow that lands on you gives it life back.'] });
def('kallikantzaros', { b: 'bip', o: { s: .7, skin: '#4a5a3a', cloth: '#3a2a1a', cloth2: '#2a1a10', head: 'goblin', body: 'rags', weapon: 'claws', lower: 'odd', furC: '#3a2a1a', glow: '#ff5a2a', stride: .6, gaitR: 12 },
  h: 1.47, r: .38, color: '#4a5a3a', splash: ['#ffffff', BLOOD, '#6a7a4a'], st: st(16, 6, 5.2, { range: 1.5, windup: .35, lunge: 8, recover: .6, aggro: 14, zig: 6, feat: { kind: 'burrow', cd0: .3, min: 4, max: 14, cd: 8, r: 1.5, up: .85, mul: 1 } }),
  n: ['קליקנצרוס', 'Kallikantzaros'], i: ['שדון מתחת לאדמה שמכרסם את עץ העולם, עולה בלילות. בלהקות; חופר ויוצא מתחתייך.', 'An underground goblin that gnaws at the world tree and comes up at night. In packs; it digs down and comes up under you.'] });
def('centaurBrute', { b: 'quad', o: { s: 1.15, len: 1.25, w: .58, h: .78, c: '#5a3a24', d: '#3a2416', l: '#7a5a3a', head: 'centaur', skin: '#b07850', hair: '#2a1a10', neckZ: .5, neckY: .18, hoof: true, tail: 'tuft', eye: '#3a1a10', glow: '#ffb03a', charge: true, gait: { walk: 7, run: 11, amp: .5, knee: .85 } },
  h: 2.26, hy: 1.2, r: .75, color: '#5a3a24', splash: ['#ffffff', BLOOD, '#8a5a34'], st: st(70, 14, 5, { range: 2.2, windup: .6, lunge: 11, recover: 1.1, aggro: 15, charge: true, heavy: true, expMul: 1.6, leap: { min: 5, max: 15, cd: 5.5, h: .25, r: 2, dur: .6 } }),
  n: ['קנטאור פרא', 'Wild Centaur'], i: ['מהקנטאורים השיכורים של הר פליון, שלא למדו מחירון שום דבר. רומס בדהרה ישרה.', "One of the drunken centaurs of Mount Pelion, who learned nothing from Chiron. It tramples in a straight gallop."] });
def('teumessianFox', { b: 'quad', o: { s: .85, len: 1.05, w: .38, h: .45, c: '#d86a2a', d: '#a84a1a', l: '#f8e8d8', head: 'fox', tail: 'brush', eye: '#e8f060', glow: '#c8ff60', gait: { walk: 11, run: 15, amp: .55, knee: .9 } },
  h: 1.08, r: .42, color: '#d86a2a', splash: ['#ffffff', BLOOD, '#f8e8d8'], st: st(24, 8, 6.2, { range: 1.6, windup: .38, lunge: 9, aggro: 16, feat: { kind: 'blink', cd0: .3, min: 3, max: 12, cd: 5, colors: ['#d86a2a', '#ffe08a'] } }),
  n: ['השועל הטאומסי', 'Teumessian Fox'], i: ['השועל שגורלו שאף אחד לא יתפוס אותו, מהסביבה של תבאי. נעלם בהבזק ומופיע מאחורייך: הסתובבי.', 'The fox fated never to be caught, from the hills by Thebes. It vanishes in a flash and appears behind you: turn round.'] });

// ---------------------------------------------------------------- hills, crags, Thebes, Olympus' snows (levels 8-22)
def('gryphon', { b: 'quad', o: { s: 1.15, len: 1.2, w: .56, h: .6, c: '#c8a050', d: '#a07a30', l: '#f0e0b0', head: 'eagle', headC: '#f2eee2', tail: 'tuft', claw: true, wings: { c: '#8a6a3a', l: '#f2eee2', span: 1.5 }, eye: '#e8c040', glow: '#ffe060', gait: { walk: 8, run: 11, amp: .5, knee: .8 } },
  h: 1.7, hy: .9, r: .7, fly: true, color: '#c8a050', splash: ['#ffffff', BLOOD, '#f2eee2'], st: st(56, 13, 5, { hover: 1.4, range: 2, windup: .5, lunge: 9, aggro: 18, expMul: 1.5, feat: { kind: 'dive', cd0: .3, min: 5, max: 14, cd: 6, wind: 1, len: 15, speed: 17, mul: 1.3 } }),
  n: ['גריפון', 'Gryphon'], i: ['גוף של אריה וראש וכנפיים של נשר, שומר הזהב של אפולו. מתרומם וצולל על פס: התחמקי הצידה, לא אחורה.', "A lion's body with an eagle's head and wings, Apollo's guardian of gold. It climbs and dives down a lane: dodge sideways, not back."] });
def('aethon', { b: 'fly', o: { s: 1.25, c: '#5a4030', l: '#c8a070', head: 'eagle', beak: '#e0a030', span: 1.35, crest: '#3a2818', eye: '#e8c040', glow: '#ffe060', tail: 'fan', wl: '#e8d8b0' },
  h: 1.57, hy: .5, r: .55, fly: true, color: '#5a4030', splash: ['#ffffff', BLOOD, '#c8a070'], st: st(38, 11, 5.4, { hover: 2.2, range: 1.7, windup: .45, lunge: 9, aggro: 19, drain: .3, feat: { kind: 'dive', cd0: .3, min: 4, max: 14, cd: 5, wind: .8, len: 15, speed: 18, mul: 1.25 } }),
  n: ['אאתון, נשר הקווקז', 'Aethon, the Caucasian Eagle'], i: ['מגזע הנשר שאכל את כבדו של פרומתאוס. צולל מגובה רב, ושותה מהדם שהוא שופך.', "Of the line of the eagle that ate Prometheus' liver. It dives from high up and drinks the blood it spills."] });
def('stoneborn', { b: 'bip', o: { s: 1.35, skin: '#8a8478', bodyC: '#8a8478', cloth: '#6a665c', head: 'stone', body: 'stone', belt: false, weapon: 'rock', glow: '#ffd27a', eye: '#3a3020', build: 1.25 },
  h: 2.74, r: .65, color: '#8a8478', splash: ['#ffffff', '#c8c4b8', '#5a5448'], st: st(66, 13, 2.8, { range: 2.1, windup: .7, lunge: 4, recover: 1.2, aggro: 12, mat: 'stone', noStagger: true, heavy: true, expMul: 1.5, guard: { arc: 1.1, k: .5 }, feat: { kind: 'slam', max: 3, cd: 8, wind: 1.15, r: 2.8, mul: 1.35 } }),
  n: ['ילוד האבן', 'Stoneborn'], i: ['מהאבנים שדאוקליון ופירה זרקו מאחורי גבם אחרי המבול. מכות מלפנים כמעט לא חודרות: תקפי מהצד, או במכה כבדה.', 'From the stones Deucalion and Pyrrha threw behind them after the flood. Blows from the front barely bite: hit its side, or hit hard.'] });
def('gegenes', { b: 'bip', o: { s: 1.85, skin: '#a87a58', cloth: '#5a3a24', cloth2: '#3a2414', head: 'man', hair: '#3a2414', body: 'fur', arms: 6, weapon: 'club', glow: '#ff8a3a', eye: '#3a1a10', build: 1.2 },
  h: 3.76, hy: 1.9, r: 1, elite: true, color: '#a87a58', splash: ['#ffffff', BLOOD, '#d8a070'], st: st(120, 20, 3, { range: 2.6, windup: .75, lunge: 5, recover: 1.3, aggro: 15, heavy: true, noStagger: true, expMul: 3, ranged: { kind: 'boulder', min: 6, max: 17, cd: 5, windup: 1.1, mul: .9 }, feat: { kind: 'slam', max: 3.5, cd: 7, wind: 1.2, r: 3.4, mul: 1.4 } }),
  n: ['גגנס, בעל ששת הידיים', 'Gegenes, the Six-Armed'], i: ['ענק בן האדמה עם שישה זרועות, מאלה שהארגונאוטים פגשו בהר הדובים. זורק סלעים מרחוק ומכה באדמה מקרוב.', 'An earthborn giant with six arms, of those the Argonauts met on Bear Mountain. It throws boulders from afar and smashes the ground up close.'] });
def('blemmyes', { b: 'bip', o: { s: 1.15, skin: '#7a4a30', cloth: '#c8b080', cloth2: '#a89060', head: 'none', body: 'bare', weapon: 'club', glow: '#ffcf4a', build: 1.3 },
  h: 1.95, r: .6, color: '#7a4a30', splash: ['#ffffff', BLOOD, '#a86a48'], st: st(58, 13, 4, { range: 2.1, windup: .6, lunge: 7, recover: 1, aggro: 13, combo: .3, leap: { min: 4, max: 12, cd: 5.5, h: .2, r: 1.8, dur: .6 }, charge: true, heavy: true, expMul: 1.4 }),
  n: ['בלמיס', 'Blemmyes'], i: ['איש בלי ראש, הפנים בחזה, מהסיפורים של הרודוטוס על הארצות הרחוקות. מוריד ראש (שאין לו) ומסתער.', "A headless man with his face in his chest, from Herodotus' tales of far lands. It lowers the head it hasn't got and charges."] });
def('basilisk', { b: 'quad', o: { s: 1.2, len: 1.2, w: .42, h: .3, low: true, c: '#5a7a3a', d: '#3a5a2a', l: '#c8d080', head: 'lizard', horns: 'crown', hornC: '#e8d050', tail: 'lizard', spikes: 6, spikeC: '#e8d050', claw: true, tile: 'scale', eye: '#f0e040', glow: '#f0ff60', gait: { walk: 10, run: 14, amp: .5, knee: .5 } },
  h: 1.34, r: .55, color: '#5a7a3a', splash: ['#ffffff', '#c8e060', '#e8d050'], st: st(40, 10, 3.6, { range: 1.8, windup: .5, aggro: 13, mat: 'shell', feat: { kind: 'gaze', min: 2, max: 9, cd: 7, wind: 1.3, len: 9, half: .32, mul: .7, snare: [.6, 2.6], colors: ['#f0ff60', '#c8e060'] } }),
  n: ['בזיליסק', 'Basilisk'], i: ['מלך הנחשים עם הכתר, שמבטו הורג. כשהוא מרים ראש, חרוט צהוב מסמן את המבט: צאי ממנו, או שהרגליים יהפכו לאבן.', 'The crowned king of serpents, whose stare kills. When it lifts its head a yellow cone marks the gaze: step out of it, or your legs turn to stone.'] });
def('sphinx', { b: 'quad', o: { s: 1.3, len: 1.2, w: .56, h: .55, c: '#d8b070', d: '#b89050', l: '#f0d8a0', head: 'woman', skin: '#e0b088', hair: '#2a1a12', tail: 'tuft', claw: true, wings: { c: '#e8d8b0', l: '#c8a060', span: 1.4 }, eye: '#2a1a10', glow: '#ffe08a', gait: { walk: 7, run: 10, amp: .45, knee: .8 } },
  h: 1.85, hy: 1, r: .8, elite: true, color: '#d8b070', splash: ['#ffffff', BLOOD, '#ffe08a'], st: st(115, 17, 4.2, { range: 2.3, windup: .6, lunge: 8, recover: 1.1, aggro: 17, expMul: 2.6, noStagger: true, ranged: { kind: 'riddle', count: 3, spread: .25, min: 5, max: 15, cd: 4, windup: .9, mul: .6 }, leap: { cd0: .4, min: 4, max: 10, cd: 5, h: 1.8, r: 2, wind: .75 } }),
  n: ['ספינקס', 'Sphinx'], i: ['אישה, אריה ונשר; ישבה על הסלע ליד תבאי ושאלה חידות. זורקת שלוש חידות זוהרות במניפה וקופצת אל עיגול.', 'Woman, lion and eagle; she sat on the rock by Thebes and asked riddles. She throws three glowing riddles in a fan and leaps into a ring.'] });
def('boread', { b: 'bip', o: { s: 1.05, skin: '#c8d8e8', cloth: '#5a7aa0', cloth2: '#3a5a80', head: 'man', hair: '#e8f0ff', body: 'robe', weapon: 'spear', metal: '#dff6ff', wings: '#a8c8e8', glow: '#9fdcff', eye: '#3a5a80' },
  h: 2.18, hy: 1.1, r: .5, fly: true, color: '#5a7aa0', splash: ['#ffffff', '#9fdcff', '#e8f0ff'], st: st(42, 11, 4.6, { hover: 1.2, range: 2.3, windup: .5, lunge: 8, aggro: 17, ranged: { kind: 'frost', min: 5, max: 14, cd: 3.8, windup: .75, mul: .7, kite: true } }),
  n: ['בוראד', 'Boread'], i: ['מבני בוראס, רוח הצפון, עם כנפיים על הכתפיים. עף נמוך ויורה כדורי כפור שמאטים אותך.', 'A son of Boreas, the North Wind, with wings on his shoulders. He flies low and throws frost balls that slow you.'] });
def('khione', { b: 'bip', o: { fem: 1, s: 1, skin: '#e8f0f8', cloth: '#dff0ff', cloth2: '#a8c8e8', head: 'man', hair: '#ffffff', body: 'robe', weapon: 'staff', glowC: '#cfefff', glow: '#9fdcff', eye: '#3a6a9a' },
  h: 2.08, r: .45, color: '#dff0ff', splash: ['#ffffff', '#cfefff', '#9fdcff'], st: st(32, 10, 3.8, { range: 2, windup: .5, aggro: 16, mat: 'spirit', ranged: { kind: 'icicle', count: 3, spread: .2, min: 5, max: 15, cd: 3.2, windup: .8, mul: .55, kite: true } }),
  n: ['בת חיוני', 'Daughter of Khione'], i: ['מבנות חיוני, אלת השלג. נשארת רחוקה ויורה מניפה של שלושה קרחונים: התקרבי מהר.', 'One of the daughters of Khione, goddess of snow. She keeps her distance and throws a fan of three icicles: close in fast.'] });

// ---------------------------------------------------------------- Lerna's marsh and the reed beds (levels 7-12)
def('hydraling', { b: 'serp', o: { s: 1.1, neck: 3.4, n: 7, r: .26, c: '#3a6a4a', d: '#2a4a36', l: '#a8c890', heads: ['snake', 'snake', 'snake'], frill: '#7aa860', glow: '#c8ff60', eye: '#f0e040' },
  h: 2.28, hy: .6, r: .7, color: '#3a6a4a', splash: ['#ffffff', '#8fe05a', '#3a6a4a'], st: st(54, 11, 3.2, { range: 2.2, windup: .55, lunge: 6, aggro: 13, swims: true, expMul: 1.6, split: { type: 'lernaSnake', n: 3 }, ranged: { kind: 'venom', min: 4, max: 11, cd: 3.6, windup: .7, mul: .65 } }),
  n: ['גור ההידרה', 'Hydra Spawn'], i: ['צאצא של ההידרה מלרנה, שלושה ראשים כבר עכשיו. כשהוא מת, שלושה נחשים זוחלים ממנו: הכיני מכה רחבה.', 'A spawn of the Lernaean Hydra, three heads already. When it dies, three snakes crawl out of it: have a wide blow ready.'] });
def('lernaSnake', { b: 'serp', o: { s: .72, n: 6, r: .2, c: '#4a7a3a', d: '#2a4a26', l: '#c8d890', heads: ['snake'], glow: '#c8ff60', eye: '#f0e040' },
  h: 1.08, r: .35, color: '#4a7a3a', splash: ['#ffffff', '#8fe05a', '#4a7a3a'], st: st(9, 5, 4.8, { range: 1.4, windup: .32, lunge: 8, recover: .6, aggro: 15, swims: true, zig: 5, snare: [.25, 1.2, '#8fe05a'] }),
  n: ['נחש לרנה', 'Lernaean Snake'], i: ['נחש ביצות קטן וארסי. בא בהמון, מזגזג, והנשיכה מאטה.', 'A small, venomous marsh snake. It comes in numbers, weaving, and its bite slows.'] });
def('letoFrog', { b: 'quad', o: { s: 1, len: .8, w: .62, h: .25, low: true, c: '#5a8a3a', d: '#3a6a2a', l: '#e8e0a0', head: 'frog', tail: 'stub', eye: '#f0d040', glow: '#f0ff60', tile: 'skin', stripes: '#2a4a1a', gait: { walk: 6, run: 9, amp: .7, knee: 1.2 } },
  h: 1.23, r: .5, color: '#5a8a3a', splash: ['#ffffff', '#8fe05a', '#e8e0a0'], st: st(26, 8, 3.8, { range: 1.7, windup: .4, aggro: 13, swims: true, leap: { cd0: .4, min: 3, max: 9, cd: 3.5, h: 2, r: 1.6, wind: .55 }, ranged: { kind: 'tongue', min: 3, max: 8, cd: 4, windup: .55, mul: .6 } }),
  n: ['צפרדע לטו', 'Leto\'s Frog'], i: ['האיכרים הלוקים שלא נתנו ללטו לשתות, ונהפכו לצפרדעים. קופצת גבוה אל עיגול, והלשון הדביקה מאטה.', 'The Lycian peasants who would not let Leto drink, turned into frogs. It leaps high into a ring, and its sticky tongue slows you.'] });
def('empusa', { b: 'bip', o: { s: 1, skin: '#e8c0a8', cloth: '#a83a4a', cloth2: '#6a1a2a', head: 'hag', hair: '#e86a2a', body: 'robe', weapon: 'claws', clawC: '#e8e0d0', lower: 'odd', metal: '#c8a040', lurkPose: 'still', glow: '#ff6a2a', eye: '#c8202a' },
  h: 2.08, r: .45, color: '#a83a4a', splash: ['#ffffff', BLOOD, '#e86a2a'], st: st(36, 11, 5, { range: 1.8, windup: .42, lunge: 9, aggro: 13, ambush: { r: 5.5 }, drain: .5, feat: { kind: 'blink', cd0: .3, min: 3, max: 11, cd: 6, colors: ['#e86a2a', '#ffd04a'] } }),
  n: ['אמפוסה', 'Empusa'], i: ['השדה של הקטה עם רגל של חמור ורגל מנחושת, שיער של אש. עומדת בצד הדרך כמו אישה רגילה, נעלמת ומופיעה מאחורייך, ושותה דם.', "Hecate's demon with one donkey's leg and one of bronze, hair of fire. She stands by the road like an ordinary woman, vanishes, appears behind you, and drinks blood."] });
def('lamia', { b: 'bip', o: { fem: 1, s: 1.15, skin: '#d8a888', cloth: '#3a6a5a', head: 'man', hair: '#1a2a1a', body: 'bare', lower: 'serpent', tailC: '#3a6a4a', tailC2: '#c8b060', weapon: 'claws', clawC: '#e8e0d0', glow: '#c8ff60', eye: '#c8a020' },
  h: 2.37, r: .6, color: '#3a6a4a', splash: ['#ffffff', BLOOD, '#c8b060'], st: st(52, 12, 3.9, { range: 2, windup: .5, lunge: 8, aggro: 14, swims: true, drain: .4, expMul: 1.5, ranged: { kind: 'venom', min: 4, max: 12, cd: 3.4, windup: .65, mul: .7, kite: true } }),
  n: ['למיה', 'Lamia'], i: ['מלכת לוב שהרה גזלה ממנה את ילדיה, וחציה התחתון נעשה נחש. יורקת ארס מרחוק ושותה מהדם בכל מכה.', 'The Libyan queen Hera robbed of her children, her lower half become a serpent. She spits venom from afar and drinks blood with every blow.'] });

// ---------------------------------------------------------------- the coasts and the islands (levels 10-20)
def('triton', { b: 'bip', o: { s: 1.1, skin: '#6aa8a0', cloth: '#2a6a7a', cloth2: '#1a4a5a', head: 'fish', hair: '#2a5a4a', body: 'bare', lower: 'fish', tailC: '#3a8aa0', tailC2: '#7ac8c0', finC: '#a8e0e0', weapon: 'trident', metal: '#c8a040', glow: '#9ff0ff' },
  h: 2.23, r: .55, color: '#3a8aa0', splash: ['#ffffff', '#9ff0ff', '#3a8aa0'], st: st(48, 12, 4.2, { range: 2.5, windup: .55, lunge: 10, aggro: 14, swims: true, combo: .3, charge: true, leap: { min: 4, max: 12, cd: 5, h: .3, r: 1.8, dur: .55 } }),
  n: ['טריטון', 'Triton'], i: ['מבני משפחתו של טריטון, שליח הים, עם זנב של דג. בא מהמים עם קלשון ומסתער בקו ישר.', 'Of the kin of Triton, herald of the sea, with a fish\'s tail. It comes out of the water with a trident and rushes in a straight line.'] });
def('scyllaPup', { b: 'serp', o: { s: 1.15, neck: 3, n: 5, r: .24, c: '#3a4a5a', d: '#2a3442', l: '#a8b8c8', heads: ['dog', 'dog'], dogC: '#5a5a62', glow: '#ffe65a' },
  h: 2.17, hy: .6, r: .55, color: '#3a4a5a', splash: ['#ffffff', BLOOD, '#5a5a62'], st: st(34, 10, 4.6, { range: 1.9, windup: .38, lunge: 9, aggro: 14, swims: true, combo: .5, leap: { cd0: .4, min: 3, max: 8, cd: 4, h: 1.2, r: 1.6, wind: .55 } }),
  n: ['גור סקילה', 'Scylla Pup'], i: ['אחד מראשי הכלבים שצומחים ממותניה של סקילה, שנקרע ממנה ויצא לבד. קופץ ונושך פעמיים.', "One of the dog heads that grow from Scylla's waist, torn loose and out on its own. It leaps and bites twice."] });
def('polypus', { b: 'octo', o: { s: 1.15, c: '#b4503a' },
  h: 1.94, hy: .7, r: .85, color: '#b4503a', splash: ['#ffffff', '#3a3050', '#d8806a'], st: st(60, 11, 2.8, { range: 2.6, windup: .65, lunge: 4, recover: 1.1, aggro: 12, swims: true, expMul: 1.5, noStagger: true, snare: [.35, 1.6, '#d8806a'], ranged: { kind: 'ink', min: 4, max: 12, cd: 4, windup: .7, mul: .6 } }),
  n: ['פוליפוס', 'Polypus'], i: ['תמנון החוף הגדול, שהדייגים פוחדים ממנו. יורק ענן דיו שמאט, והזרועות לופתות.', 'The great shore octopus fishermen fear. It spits a cloud of ink that slows, and its arms grip.'] });
def('karkinos', { b: 'bug', o: { s: 1.15, kind: 'crab', c: '#2a5a7a', d: '#1a3a5a', l: '#e8d8a0', x: '#1a3a5a', glow: '#9ff0ff', legR: .05 },
  h: 1.38, r: .9, color: '#2a5a7a', splash: ['#ffffff', '#9ff0ff', '#e8d8a0'], st: st(70, 12, 3, { range: 2, windup: .6, lunge: 5, recover: 1.1, aggro: 11, swims: true, mat: 'shell', noStagger: true, expMul: 1.5, guard: { arc: 1.2, k: .45 } }),
  n: ['קרקינוס', 'Karkinos'], i: ['הסרטן הענק שהרה שלחה לעזור להידרה, ונמחץ ברגלו של הרקלס. השריון מלפנים כמעט בלתי חדיר: הקיפי אותו.', 'The giant crab Hera sent to help the Hydra, crushed under Heracles\' foot. Its front shell barely gives: circle round it.'] });
def('telchine', { b: 'bip', o: { s: .9, skin: '#4a7a8a', cloth: '#2a3a4a', cloth2: '#1a2a3a', head: 'seal', body: 'robe', weapon: 'staff', glowC: '#7fd8f0', lower: 'fish', tailC: '#3a6a7a', tailC2: '#5a8a9a', glow: '#7fd8f0' },
  h: 1.85, r: .45, color: '#4a7a8a', splash: ['#ffffff', '#7fd8f0', '#4a7a8a'], st: st(34, 10, 3.6, { range: 2, windup: .5, aggro: 15, swims: true, mat: 'spirit', ranged: { kind: 'brine', min: 4, max: 13, cd: 3.4, windup: .75, mul: .75, kite: true }, feat: { kind: 'blink', cd0: .3, min: 2, max: 5, cd: 7, colors: ['#7fd8f0', '#ffffff'] } }),
  n: ['טלכין', 'Telchine'], i: ['מכשפי רודוס הראשונים, חצי כלב ים, שהאלים הטביעו על כישופיהם הרעים. מטיל מים מלוחים מרחוק, וכשמתקרבים אליו, נעלם.', 'The first sorcerers of Rhodes, half seal, whom the gods drowned for their evil spells. It lobs brine from afar and blinks away when you close in.'] });
def('hippocamp', { b: 'quad', o: { s: 1.05, len: 1.2, w: .5, h: .6, c: '#3a8a9a', d: '#2a6a7a', l: '#c8f0f0', head: 'horse', mane: '#9ff0ff', hoof: true, x: '#2a5a6a', fish: true, tail: 'fish', finC: '#9ff0ff', tile: 'scale', eye: '#2a3a4a', glow: '#9ff0ff', charge: true, gait: { walk: 7, run: 11, amp: .5, knee: .9 } },
  h: 1.52, r: .7, color: '#3a8a9a', splash: ['#ffffff', '#9ff0ff', '#3a8a9a'], st: st(52, 12, 5, { range: 2, windup: .5, lunge: 11, aggro: 14, swims: true, charge: true, leap: { min: 5, max: 14, cd: 5, h: .3, r: 1.9, dur: .55 } }),
  n: ['היפוקמפוס', 'Hippocamp'], i: ['סוס הים שמושך את מרכבת פוסידון, רגלי סוס וזנב של דג. דוהר מהמים בקו ישר.', "The sea horse that draws Poseidon's chariot, a horse's forelegs and a fish's tail. It gallops out of the water in a straight line."] });
def('seaNettle', { b: 'jelly', o: { s: .9, c: '#a8d8f0', core: '#f0a8e8' },
  h: 1.76, hy: .9, r: .5, fly: true, color: '#a8d8f0', splash: ['#ffffff', '#f0a8e8', '#a8d8f0'], st: st(14, 9, 3.2, { hover: .7, range: 1.6, windup: .5, aggro: 12, swims: true, mat: 'spirit', snare: [.35, 1.6, '#f0a8e8'], feat: { kind: 'boom', max: 2.6, cd: 0, cd0: 0, wind: 1.2, r: 2.6, mul: 1.5, colors: ['#f0a8e8', '#9ff0ff'], color: '#f0a8e8' } }),
  n: ['מדוזת אש', 'Sea Nettle'], i: ['מדוזה צפה מעל החוף. כשהיא קרובה היא מתנפחת ומתפוצצת בעיגול: התרחקי ממנה.', 'A jellyfish that floats over the shore. Up close it swells and bursts in a ring: back away from it.'] });
def('siren', { b: 'fly', o: { s: 1.05, c: '#a87a5a', l: '#e8d0b0', head: 'woman', skin: '#e8c0a0', hair: '#e8c060', torso: true, span: 1.1, wc: '#c8a080', wl: '#f0e0c8', glow: '#ffb0e8', tail: 'fan', legs: 'talon' },
  h: 1.34, hy: .6, r: .45, fly: true, color: '#e8c060', splash: ['#ffffff', '#ffb0e8', '#e8c060'], st: st(30, 9, 4.6, { hover: 1.9, range: 1.7, windup: .45, lunge: 8, aggro: 18, ranged: { kind: 'song', min: 4, max: 14, cd: 4.2, windup: 1, mul: .5, kite: true } }),
  n: ['סירנה', 'Siren'], i: ['ציפור עם פני אישה, שהשירה שלה מושכת ספנים אל הסלעים. גל השיר מאט אותך; תקפי בין שיר לשיר.', 'A bird with a woman\'s face whose song draws sailors onto the rocks. The wave of song slows you; strike between songs.'] });
def('cetusWhelp', { b: 'serp', o: { s: 1.4, n: 7, r: .38, c: '#3a4a6a', d: '#2a3450', l: '#c8d8e8', heads: ['whale'], fins: '#5a7a9a', crest: '#2a3450', glow: '#9ff0ff' },
  h: 3.1, hy: 1, r: 1.1, elite: true, color: '#3a4a6a', splash: ['#ffffff', '#9ff0ff', '#3a4a6a'], st: st(125, 19, 3, { range: 2.8, windup: .75, lunge: 6, recover: 1.3, aggro: 14, swims: true, heavy: true, noStagger: true, expMul: 3, feat: { kind: 'slam', max: 3.6, cd: 7, wind: 1.2, r: 3.6, mul: 1.35, colors: ['#9ff0ff', '#ffffff', '#3a8aa0'], color: '#9ff0ff' } }),
  n: ['גור קטוס', 'Cetus Whelp'], i: ['צאצא של קטוס, מפלצת הים שכמעט טרפה את אנדרומדה. מכה בזנבו על החוף בעיגול רחב.', 'A whelp of Cetus, the sea monster that nearly devoured Andromeda. It smashes the shore with its body in a wide ring.'] });
def('laistrygon', { b: 'bip', o: { s: 1.95, skin: '#b08060', cloth: '#4a3a2a', cloth2: '#2a2018', head: 'man', hair: '#1a1210', body: 'fur', weapon: 'rock', glow: '#ff8a3a', eye: '#3a1a10', build: 1.25, pelt: '#6a5040' },
  h: 3.96, hy: 2, r: 1.05, elite: true, color: '#b08060', splash: ['#ffffff', BLOOD, '#d8a070'], st: st(120, 21, 3, { range: 2.7, windup: .8, lunge: 5, recover: 1.3, aggro: 16, heavy: true, noStagger: true, expMul: 3, ranged: { kind: 'boulder', min: 7, max: 19, cd: 4.6, windup: 1.1, mul: 1 }, feat: { kind: 'slam', max: 3.4, cd: 8, wind: 1.2, r: 3.2, mul: 1.4 } }),
  n: ['לייסטריגון', 'Laistrygon'], i: ['ענק אוכל אדם מהעם שהטביע את ספינות אודיסאוס בסלעים. זורק סלעים מהצוקים, ובקרבה מכה באדמה.', "A man-eating giant of the people who sank Odysseus' ships with rocks. It hurls boulders from the cliffs and smashes the ground up close."] });

// ---------------------------------------------------------------- Hephaestus' isles and the fire mountains: Lemnos, Rhodes, Thera (levels 13-17)
def('khalkotauros', { b: 'quad', o: { s: 1.25, len: 1.25, w: .64, h: .62, c: '#b4822e', d: '#8a5a1a', l: '#d8a850', head: 'bull', horns: 'bull', hornC: '#e8c860', hoof: true, x: '#5a3a10', tail: 'tuft', tile: 'bronze', tileL: 'bronze', eye: '#ff6a1a', glow: '#ffd04a', charge: true, gait: { walk: 6, run: 10, amp: .4, knee: .6 } },
  h: 1.88, r: .85, color: '#b4822e', splash: ['#ffffff', '#ffd04a', '#ff6a1a'], st: st(90, 16, 4, { range: 2.2, windup: .65, lunge: 12, recover: 1.2, aggro: 13, mat: 'metal', heavy: true, noStagger: true, expMul: 2, charge: true, leap: { min: 5, max: 14, cd: 6, h: .2, r: 2, dur: .65 }, feat: { kind: 'breath', min: 2, max: 6.5, cd: 7, wind: 1.1, len: 6.5, half: .38, mul: 1.1, burn: .35 } }),
  n: ['חלקוטאורוס, שור הנחושת', 'Khalkotauros'], i: ['שור הנחושת של הפייסטוס שיורק אש, כמו אלה שיאסון רתם. נושף אש בחרוט ומסתער בקו ישר.', "Hephaestus' fire-breathing bronze bull, like the ones Jason yoked. It breathes fire in a cone and charges in a straight line."] });
def('kourai', { b: 'bip', o: { s: 1.05, skin: '#e0b040', bodyC: '#e0b040', cloth: '#c89020', cloth2: '#a87010', head: 'gold', metal: '#f0d060', body: 'gold', bodyTile: 'bronze', skinTile: 'bronze', weapon: 'sword', shield: true, shieldC: '#e0b040', shieldF: '#a87010', glow: '#ffe08a', eye: '#7dffd8' },
  h: 2.22, r: .5, color: '#e0b040', splash: ['#ffffff', '#ffe08a', '#c89020'], st: st(60, 13, 3.6, { range: 2, windup: .55, lunge: 6, recover: 1, aggro: 13, mat: 'metal', noStagger: true, expMul: 1.6, combo: .35, guard: { arc: 1, k: .5 } }),
  n: ['קוראי הזהב', 'Golden Kourai'], i: ['המשרתות מזהב שהפייסטוס בנה, חיות וחושבות. המגן עוצר מכות מלפנים: הקיפי, או מכה כבדה.', 'The golden handmaidens Hephaestus built, alive and thinking. The shield stops blows from the front: circle round, or hit hard.'] });
def('tripod', { b: 'tripod', o: { s: 1, c: '#b4822e' },
  h: 2.71, hy: 1.2, r: .7, color: '#b4822e', splash: ['#ffffff', '#ffd04a', '#ff6a1a'], st: st(44, 10, 2.4, { range: 1.8, windup: .6, lunge: 3, recover: 1, aggro: 15, mat: 'metal', noStagger: true, ranged: { kind: 'spark', count: 3, spread: .18, min: 4, max: 15, cd: 2.8, windup: .7, mul: .55 } }),
  n: ['חצובה מהלכת', 'Walking Tripod'], i: ['אחת מעשרים החצובות שהפייסטוס בנה, שהולכות לבד על גלגלים של זהב לאספת האלים. יורה שלושה ניצוצות במניפה.', 'One of the twenty tripods Hephaestus made, that walk by themselves to the gods\' assembly. It fires three sparks in a fan.'] });
def('salamander', { b: 'quad', o: { s: .95, len: 1.1, w: .38, h: .22, low: true, c: '#2a1a14', d: '#1a100c', l: '#ff8a2a', head: 'lizard', tail: 'lizard', claw: true, spikes: 5, spikeC: '#ff6a1a', tile: 'scale', stripes: '#ff6a1a', eye: '#ffd04a', glow: '#ff8a2a', gait: { walk: 12, run: 16, amp: .5, knee: .5 } },
  h: 1.05, r: .4, color: '#ff6a1a', splash: ['#ffffff', '#ff8a2a', '#ffd04a'], st: st(16, 7, 5.6, { range: 1.4, windup: .4, aggro: 14, zig: 5, feat: { kind: 'boom', max: 2.2, cd: 0, cd0: 0, wind: 1, r: 2.4, mul: 1.5, burn: .4 } }),
  n: ['סלמנדרה', 'Salamander'], i: ['לטאה שנולדה בתוך האש ולא נשרפת בה. רצה אלייך, מתנפחת ומתפוצצת ומשאירה אש על האדמה.', 'A lizard born in fire that does not burn. It runs at you, swells, bursts, and leaves fire on the ground.'] });
def('enceladusBrood', { b: 'serp', o: { s: 1.15, neck: 2.6, n: 9, r: .25, c: '#3a2a24', d: '#2a1a14', l: '#ff8a2a', heads: ['snake'], legs: '#2a1a14', stripe: '#ff6a1a', glow: '#ff8a2a', eye: '#ffd04a' },
  h: 2.09, r: .55, color: '#3a2a24', splash: ['#ffffff', '#ff8a2a', '#3a2a24'], st: st(40, 11, 4, { range: 1.9, windup: .48, aggro: 13, mat: 'shell', feat: { kind: 'burrow', cd0: .3, min: 4, max: 16, cd: 8, r: 2, up: .9, mul: 1.3, burn: .3 } }),
  n: ['זחל אנקלדוס', 'Brood of Enceladus'], i: ['הענק אנקלדוס קבור מתחת להר הגעש, והזחלים שלו זוחלים בלבה. נחפר, ופורץ מתחתייך באש.', 'The giant Enceladus lies buried under the volcano, and his brood crawl through the lava. It digs in and bursts up under you in fire.'] });
def('chimeraWhelp', { b: 'quad', o: { s: 1.1, len: 1.15, w: .58, h: .55, c: '#c8902a', d: '#a06a1a', l: '#e8c070', head: 'cat', mane: '#8a4a1a', claw: true, tail: 'snake', snakeC: '#3f7540', goat: true, goatC: '#7a6a54', eye: '#ffd04a', glow: '#ff8a2a', gait: { walk: 8, run: 12, amp: .5, knee: .85 } },
  h: 1.61, r: .7, elite: true, color: '#c8902a', splash: ['#ffffff', BLOOD, '#ff8a2a'], st: st(115, 18, 4.6, { range: 2.1, windup: .55, lunge: 9, recover: 1.1, aggro: 16, expMul: 2.8, noStagger: true, leap: { cd0: .4, min: 4, max: 10, cd: 4.5, h: 1.6, r: 1.9, wind: .65 }, feat: { kind: 'breath', min: 2, max: 7, cd: 6.5, wind: 1.1, len: 7, half: .42, mul: 1.15, burn: .35 } }),
  n: ['גור הכימרה', 'Chimera Whelp'], i: ['אריה מלפנים, עז באמצע ונחש בזנב, מצאצאי הכימרה שבלרופון הרג. קופץ אל עיגול ונושף אש בחרוט.', 'Lion in front, goat in the middle, snake for a tail, of the brood of the Chimera Bellerophon slew. It leaps into a ring and breathes fire in a cone.'] });

// ---------------------------------------------------------------- the dead and the dark: the Plain of Heroes, the road of no return, the Gorgons' isle (levels 10-20)
def('keres', { b: 'fly', o: { s: 1, c: '#2a1a24', l: '#5a2a3a', head: 'skull', wing: 'rag', wc: '#1a1018', span: 1.05, tail: 'rag', legs: 'talon', legC: '#5a2a3a', eye: '#c8202a', glow: '#ff3a4a' },
  h: 1.28, hy: .5, r: .45, fly: true, color: '#2a1a24', splash: ['#ffffff', BLOOD, '#5a2a3a'], st: st(28, 11, 5, { hover: 1.7, range: 1.7, windup: .42, lunge: 8, aggro: 17, mat: 'spirit', drain: .5, feat: { kind: 'blink', cd0: .3, min: 3, max: 12, cd: 5.5, colors: ['#2a1a24', '#ff3a4a'] } }),
  n: ['קר', 'Ker'], i: ['רוח מוות אלים, בת של הלילה, שמתעופפת מעל שדות קרב ושותה דם. נעלמת בעשן אדום ומופיעה מאחורייך.', 'A spirit of violent death, a daughter of Night, that flies over battlefields and drinks blood. It vanishes in red smoke and appears behind you.'] });
def('vrykolakas', { b: 'bip', o: { s: 1.05, skin: '#8a9a8a', cloth: '#3a3430', cloth2: '#2a2420', head: 'hag', hair: '#2a2a2a', body: 'rags', weapon: 'claws', clawC: '#d8d0c0', glow: '#ff3a2a', eye: '#c8202a', stride: .6 },
  h: 2.18, r: .45, color: '#8a9a8a', splash: ['#ffffff', BLOOD, '#5a6a5a'], st: st(42, 12, 4.6, { range: 1.8, windup: .45, lunge: 9, aggro: 15, drain: .7, combo: .35, leap: { cd0: .4, min: 3.5, max: 8, cd: 4.5, h: 1.3, r: 1.6, wind: .6 } }),
  n: ['וריקולקס', 'Vrykolakas'], i: ['מת שלא נח בקברו וקם לשתות דם. קופץ אלייך, מכה פעמיים, וכל מכה מחזירה לו חיים.', 'A dead man who would not rest and rose to drink blood. It leaps at you, strikes twice, and every blow gives it life back.'] });
def('gorgonite', { b: 'bip', o: { s: 1.05, skin: '#7a9a6a', cloth: '#4a3a2a', cloth2: '#c8a040', head: 'snakes', body: 'armor', metal: '#8a7040', lower: 'serpent', tailC: '#3a5a2a', tailC2: '#8aa050', weapon: 'bow', bowC: '#c8a040', glow: '#e8ff60', eye: '#f0e040' },
  h: 2.24, r: .55, color: '#7a9a6a', splash: ['#ffffff', '#c8e060', '#3a5a2a'], st: st(48, 12, 3.6, { range: 2, windup: .55, aggro: 16, expMul: 1.6, ranged: { kind: 'arrow', min: 6, max: 17, cd: 3, windup: .8, mul: .8, kite: true }, feat: { kind: 'gaze', min: 3, max: 10, cd: 8, wind: 1.3, len: 10, half: .3, mul: .6, snare: [.6, 2.6], colors: ['#e8ff60', '#c8e060'] } }),
  n: ['בת הגורגונה', 'Gorgonite'], i: ['מבנות אחיותיה של מדוזה, עם שיער של נחשים וקשת. יורה חיצים מרחוק ומבטה הצהוב מקבע את הרגליים.', 'Of the kin of Medusa\'s sisters, snake-haired, with a bow. She shoots from afar and her yellow stare roots your feet.'] });
def('boneArcher', { b: 'bip', o: { s: 1.05, build: .78, ribs: true, skin: '#e6dec8', bodyC: '#e6dec8', cloth: '#5a4a3a', cloth2: '#3a2a20', head: 'skull', body: 'bare', skinTile: 'bone', weapon: 'bow', bowC: '#c8b898', glow: '#7dffd8', armC: '#e6dec8', foreC: '#d8d0b8' },
  h: 2.12, r: .42, color: '#e6dec8', splash: ['#ffffff', '#e6dec8', '#7dffd8'], st: st(26, 9, 3.4, { range: 1.8, windup: .5, aggro: 18, mat: 'bone', ranged: { kind: 'arrow', count: 2, spread: .12, min: 6, max: 19, cd: 2.8, windup: .85, mul: .7, kite: true } }),
  n: ['קשת עצמות', 'Bone Archer'], i: ['שלד של קשת מצבאות טרויה, שעדיין מכוון. נשאר רחוק ויורה שני חיצים: רוצי אליו בזיגזג.', 'The skeleton of an archer from the armies of Troy, still taking aim. It keeps its distance and looses two arrows: run at it in a zigzag.'] });
def('heroWraith', { b: 'bip', o: { s: 1.2, skin: '#7a8aa0', cloth: '#3a4a6a', cloth2: '#2a3450', head: 'helm', metal: '#5a6a8a', crest: '#7dffd8', body: 'armor', weapon: 'spear', metal2: '#9fe8ff', shield: true, shieldC: '#5a6a8a', shieldF: '#2a3450', glow: '#7dffd8', build: 1.1 },
  h: 2.64, r: .55, elite: true, color: '#5a6a8a', splash: ['#ffffff', '#7dffd8', '#5a6a8a'], st: st(110, 18, 3.6, { range: 2.5, windup: .6, lunge: 7, recover: 1.1, aggro: 15, mat: 'spirit', noStagger: true, expMul: 2.8, combo: .4, guard: { arc: 1.1, k: .55 }, feat: { kind: 'spin', max: 2.6, cd: 6, wind: .8, r: 2.6, mul: 1.1, color: '#7dffd8', colors: ['#7dffd8', '#ffffff'] } }),
  n: ['רוח גיבור', 'Hero\'s Wraith'], i: ['צל של גיבור שנפל במלחמת טרויה ולא נקבר כראוי. מגן מלפנים, וכשאת קרובה מסתובב עם החנית בעיגול.', 'The shade of a hero who fell at Troy and was never properly buried. Shielded in front, and when you are close he spins his spear in a ring.'] });
def('spiderling', { b: 'bug', o: { s: .58, kind: 'spider', c: '#2a2030', d: '#1a1420', x: '#1a1420', mark: '#c8202a', glow: '#ff3a4a' },
  h: 0.73, r: .3, color: '#2a2030', splash: ['#ffffff', '#c8e060', '#2a2030'], st: st(7, 4, 5.6, { range: 1.2, windup: .3, lunge: 7, recover: .55, aggro: 14, mat: 'shell', zig: 8, snare: [.25, 1, '#f0f0e8'] }),
  n: ['עכביש קטן', 'Spiderling'], i: ['מבני ארכנה. קטן ומהיר, בא בהמון; הקורים שנשארים מהנשיכה מאטים.', 'One of Arachne\'s brood. Small and quick, in swarms; the threads its bite leaves slow you.'] });
def('arachne', { b: 'bug', o: { s: 1.25, kind: 'arachne', c: '#2a2030', d: '#3a2a40', x: '#1a1420', skin: '#c8a0a8', hair: '#1a1018', mark: '#e8e0d0', glow: '#ff3a5a', hair2: true },
  h: 2.47, hy: 1.2, r: .95, elite: true, color: '#3a2a40', splash: ['#ffffff', '#c8e060', '#e8e0d0'], st: st(110, 15, 3.4, { range: 2.2, windup: .6, lunge: 6, recover: 1.1, aggro: 16, mat: 'shell', noStagger: true, expMul: 3, ranged: { kind: 'web', min: 4, max: 14, cd: 3.6, windup: .7, mul: .5 }, feat: { kind: 'summon', min: 0, max: 16, cd: 11, wind: 1.2, type: 'spiderling', n: 3, cap: 6, colors: ['#e8e0d0'] } }),
  n: ['ארכנה', 'Arachne'], i: ['האורגת שהתחרתה באתנה והפכה לעכבישה, עכשיו בגודל של סוס. יורה קורים מאטים וקוראת לגוזלים שלה.', 'The weaver who challenged Athena and became a spider, now the size of a horse. She shoots slowing webs and calls her brood.'] });
def('nykteris', { b: 'fly', o: { s: .72, c: '#2a2028', l: '#4a3a40', head: 'bat', wing: 'bat', wc: '#3a2a34', span: .75, tail: 'none', legs: 'none', eye: '#e83020', glow: '#ff4a2a' },
  h: 0.82, hy: .2, r: .3, fly: true, color: '#2a2028', splash: ['#ffffff', BLOOD, '#4a3a40'], st: st(6, 4, 6.6, { hover: 1.5, range: 1.2, windup: .25, lunge: 9, recover: .5, aggro: 16, zig: 10, drain: .5 }),
  n: ['נוקטריס', 'Nykteris'], i: ['עטלפי הלילה של בנות מיניאס, שנהפכו לעטלפים כי לעגו לדיוניסוס. נחיל מזגזג ששותה דם.', 'The night bats that were the daughters of Minyas, changed for mocking Dionysus. A weaving swarm that drinks blood.'] });

// ---------------------------------------------------------------- the Hesperides' garden and the far west (levels 17-24)
def('ladonWhelp', { b: 'serp', o: { s: 1.35, neck: 3.6, n: 9, r: .3, c: '#2a6a3a', d: '#1a4a2a', l: '#e8d070', heads: ['dragon', 'dragon'], hornC: '#e8c860', crest: '#c8a040', frill: '#c8a040', glow: '#ffe060', eye: '#ffd04a' },
  h: 3.17, hy: .9, r: .8, elite: true, color: '#2a6a3a', splash: ['#ffffff', '#8fe05a', '#e8c860'], st: st(120, 19, 3.4, { range: 2.5, windup: .6, lunge: 7, recover: 1.1, aggro: 15, expMul: 3, noStagger: true, mat: 'shell', feat: { kind: 'breath', min: 2, max: 7.5, cd: 6.5, wind: 1.1, len: 7.5, half: .38, mul: 1.1, snare: [.4, 2], colors: ['#8fe05a', '#e8ff80'] }, ranged: { kind: 'venom', min: 5, max: 13, cd: 4, windup: .7, mul: .7 } }),
  n: ['גור לאדון', 'Ladon Whelp'], i: ['מצאצאי לאדון, הדרקון שלא ישן לעולם ושומר על תפוחי הזהב. נושף ענן ארס בחרוט ויורק מרחוק.', 'Of the brood of Ladon, the dragon that never sleeps and guards the golden apples. It breathes venom in a cone and spits from afar.'] });
def('goldenRam', { b: 'quad', o: { s: 1.05, len: 1.05, w: .58, h: .5, c: '#e8c050', d: '#c89a30', l: '#fff0b0', head: 'ram', horns: 'ram', hornC: '#f0d880', hoof: true, x: '#8a6a20', tail: 'stub', tile: 'shag', eye: '#3a2a10', glow: '#ffe08a', charge: true, gait: { walk: 8, run: 12, amp: .5, knee: .8 } },
  h: 1.45, r: .65, color: '#e8c050', splash: ['#ffffff', BLOOD, '#fff0b0'], st: st(56, 14, 4.8, { range: 1.9, windup: .5, lunge: 12, aggro: 13, charge: true, heavy: true, expMul: 1.6, leap: { min: 4, max: 12, cd: 4.5, h: .25, r: 1.8, dur: .5 } }),
  n: ['איל הזהב', 'Golden Ram'], i: ['מגזע האיל בעל גיזת הזהב שנשא את פריקסוס מעל הים. מוריד את הקרניים ומסתער.', 'Of the line of the golden-fleeced ram that carried Phrixus over the sea. It lowers its horns and charges.'] });
def('lotusBloom', { b: 'lotus', o: { s: 1.1, c: '#e8a0d8' },
  h: 2.11, hy: 1.1, r: .6, color: '#e8a0d8', splash: ['#ffffff', '#f0c0ff', '#3f7a3a'], st: st(30, 8, 0, { range: 2.2, windup: .6, lunge: 0, recover: 1, aggro: 16, mat: 'wood', turret: true, ambush: { r: 9 }, noStagger: true, ranged: { kind: 'spore', count: 2, spread: .35, min: 3, max: 15, cd: 3, windup: .8, mul: .6 } }),
  n: ['פרח הלוטוס', 'Lotus Bloom'], i: ['הפרח של אוכלי הלוטוס, שמי שטועם ממנו שוכח את הדרך הביתה. לא זז, נפתח כשאת קרובה ומשליך נבגי שינה שמאטים.', 'The flower of the Lotus-eaters: whoever tastes it forgets the way home. It never moves, opens when you come near, and lobs sleep-spores that slow.'] });
def('orthrus', { b: 'quad', o: { s: 1.2, len: 1.1, w: .54, h: .6, c: '#3a2a24', d: '#2a1a14', l: '#5a4a40', head: 'dog', heads: 2, tail: 'snake', snakeC: '#3f7540', eye: '#e8c040', glow: '#ff6a2a', gait: { walk: 9, run: 13, amp: .55, knee: .9 } },
  h: 1.74, r: .7, elite: true, color: '#3a2a24', splash: ['#ffffff', BLOOD, '#5a4a40'], st: st(110, 18, 5.4, { range: 2, windup: .42, lunge: 10, recover: 1, aggro: 18, expMul: 2.8, noStagger: true, combo: .6, leap: { cd0: .4, min: 3.5, max: 10, cd: 3.8, h: 1.4, r: 1.9, wind: .6 } }),
  n: ['אורתרוס', 'Orthrus'], i: ['הכלב הדו-ראשי של גריון, אחיו של קרברוס, ששמר על הבקר האדום בקצה המערב. קופץ ונושך בשני הראשים ברצף.', "Geryon's two-headed hound, Cerberus' brother, who guarded the red cattle at the world's western edge. It leaps and bites with both heads in a row."] });

// ---------------------------------------------------------------- Olympus and Stymphalos (levels 9-22)
def('typhonling', { b: 'bip', o: { s: 1.75, skin: '#4a5a3a', cloth: '#2a3a2a', head: 'snakes', body: 'bare', lower: 'serpent', tailC: '#3a4a2a', tailC2: '#6a7a4a', wings: '#3a3a2a', claws: true, clawC: '#e8e0d0', glow: '#ff6a2a', eye: '#ff3a1a', build: 1.25 },
  h: 3.73, hy: 1.8, r: .95, elite: true, color: '#4a5a3a', splash: ['#ffffff', '#ff6a1a', '#6a7a4a'], st: st(130, 21, 3.4, { range: 2.5, windup: .65, lunge: 6, recover: 1.2, aggro: 17, heavy: true, noStagger: true, expMul: 3.2, feat: { kind: 'breath', min: 2, max: 8, cd: 6, wind: 1.15, len: 8, half: .4, mul: 1.2, burn: .4 } }),
  n: ['בן טייפון', 'Typhonling'], i: ['מזרע טייפון, אבי כל המפלצות, שנלחם בזאוס על האולימפוס: נחשים במקום רגליים ושיער, כנפיים, אש. נושף אש בחרוט רחב.', 'Of the seed of Typhon, father of all monsters, who fought Zeus for Olympus: serpents for legs and hair, wings, fire. It breathes fire in a wide cone.'] });
def('stymphalian', { b: 'fly', o: { s: .9, c: '#8a6a3a', l: '#c8a060', head: 'bird', beak: '#c8a040', span: 1, wc: '#b4822e', wl: '#d8a850', metalTips: '#f0d080', crest: '#b4822e', eye: '#ff6a1a', glow: '#ffd04a', tail: 'fan' },
  h: 1.16, hy: .4, r: .45, fly: true, color: '#b4822e', splash: ['#ffffff', BLOOD, '#f0d080'], st: st(26, 9, 5, { hover: 2.2, range: 1.6, windup: .4, lunge: 8, aggro: 18, mat: 'metal', ranged: { kind: 'bronze', count: 3, spread: .2, min: 5, max: 15, cd: 3, windup: .7, mul: .55, kite: true } }),
  n: ['ציפור סטימפליה', 'Stymphalian Bird'], i: ['ציפורי האגם שהרקלס הבריח ברעשן של אתנה, עם נוצות מנחושת. יורות מניפה של נוצות חדות.', "The lake birds Heracles scared off with Athena's rattle, feathered in bronze. They shoot a fan of sharp feathers."] });

// ---------------------------------------------------------------- Crete (levels 11-14)
def('minotaurKin', { b: 'bip', o: { s: 1.3, skin: '#5a3a28', cloth: '#7a1a1a', cloth2: '#4a1010', head: 'bull', body: 'bare', weapon: 'axe', metal: '#c8ccd4', build: 1.3, glow: '#ff4a2a', eye: '#c83020', stride: .6 },
  h: 2.87, r: .7, color: '#5a3a28', splash: ['#ffffff', BLOOD, '#8a5a3a'], st: st(84, 17, 3.8, { range: 2.4, windup: .7, lunge: 8, recover: 1.2, aggro: 14, heavy: true, noStagger: true, expMul: 2, charge: true, leap: { min: 4, max: 13, cd: 5.5, h: .2, r: 2, dur: .6 } }),
  n: ['בן מינוטאור', 'Minotaur Kin'], i: ['מבני המבוך של מינוס, ראש של שור על גוף של אדם, עם גרזן כפול. מוריד ראש ודוהר בקו ישר.', "Of the labyrinth of Minos, a bull's head on a man's body, with a double axe. It lowers its head and charges in a straight line."] });
def('kouretes', { b: 'bip', o: { s: 1.05, skin: '#c8885a', cloth: '#c8a040', cloth2: '#8a1a1a', head: 'helm', metal: '#d8b048', crest: '#e8e0d0', body: 'armor', weapon: 'sword', shield: true, shieldC: '#d8b048', shieldF: '#8a1a1a', glow: '#ffcf4a' },
  h: 2.32, r: .5, color: '#c8a040', splash: ['#ffffff', BLOOD, '#d8b048'], st: st(46, 12, 4.4, { range: 2, windup: .48, lunge: 7, aggro: 14, combo: .4, guard: { arc: .9, k: .6 }, feat: { kind: 'spin', max: 2.4, cd: 5.5, wind: .7, r: 2.4, mul: 1 } }),
  n: ['קורט', 'Koures'], i: ['מהלוחמים הרוקדים שהיכו בחרבות על המגנים כדי שקרונוס לא ישמע את בכי זאוס התינוק. מגן מלפנים, וריקוד חרבות בעיגול.', 'Of the dancing warriors who beat swords on shields so Kronos would not hear baby Zeus cry. Shielded in front, and a whirling sword dance in a ring.'] });
def('amphisbaena', { b: 'serp', o: { s: 1.1, n: 8, r: .22, c: '#8a3a2a', d: '#5a2018', l: '#e8c090', both: true, heads: ['snake'], stripe: '#e8c090', glow: '#ff8a2a', eye: '#ffd04a' },
  h: 1.7, r: .5, color: '#8a3a2a', splash: ['#ffffff', '#c8e060', '#8a3a2a'], st: st(32, 10, 4.6, { range: 1.8, windup: .42, lunge: 8, aggro: 14, zig: 4, combo: .45, snare: [.3, 1.4, '#c8e060'], ranged: { kind: 'venom', min: 4, max: 10, cd: 4, windup: .6, mul: .6 } }),
  n: ['אמפיסבאנה', 'Amphisbaena'], i: ['נחש עם ראש בכל קצה, שנולד מטיפות הדם של מדוזה במדבר. מזגזג, נושך פעמיים ויורק ארס.', "A snake with a head at each end, born from drops of Medusa's blood in the desert. It weaves, bites twice and spits venom."] });
def('scolopendra', { b: 'serp', o: { s: 1.3, n: 11, r: .2, c: '#6a2a1a', d: '#3a1a10', l: '#d8a050', heads: ['snake'], legs: '#d8a050', glow: '#ff6a2a', eye: '#1a1418', tile: 'chitin' },
  h: 1.92, r: .55, color: '#6a2a1a', splash: ['#ffffff', '#c8e060', '#d8a050'], st: st(38, 11, 5, { range: 1.8, windup: .4, lunge: 9, aggro: 13, mat: 'shell', snare: [.3, 1.5, '#c8e060'], feat: { kind: 'burrow', cd0: .3, min: 4, max: 15, cd: 7, r: 1.7, up: .8, mul: 1.2 } }),
  n: ['סקולופנדרה', 'Scolopendra'], i: ['מרבה רגליים ענק מהמערות, ארסי. נעלם באדמה ופורץ מתחתייך; הנשיכה מאטה.', 'A giant cave centipede, venomous. It vanishes into the earth and bursts up under you; its bite slows.'] });

// ---------------------------------------------------------------- Delphi, Nemea and Argos (levels 7-14)
def('pythonling', { b: 'serp', o: { s: 1.3, neck: 2.8, n: 10, r: .3, c: '#5a5a2a', d: '#3a3a1a', l: '#d8d090', heads: ['snake'], stripe: '#c8a040', glow: '#ffe060', eye: '#f0d040' },
  h: 2.66, hy: .6, r: .75, color: '#5a5a2a', splash: ['#ffffff', '#c8e060', '#c8a040'], st: st(72, 14, 3.8, { range: 2.3, windup: .55, lunge: 8, recover: 1, aggro: 14, expMul: 1.8, noStagger: true, feat: { kind: 'burrow', cd0: .3, min: 5, max: 16, cd: 8, r: 2.2, up: .95, mul: 1.3 } }),
  n: ['גור הפיתון', 'Pythonling'], i: ['מצאצאי פיתון, הנחש ששמר על דלפי עד שאפולו הרג אותו. נחפר מתחת לאדמה ומתרומם מתחתייך בעיגול רחב.', 'Of the brood of Python, the serpent that guarded Delphi until Apollo slew it. It burrows and rises under you in a wide ring.'] });
def('lion', { b: 'quad', o: { s: 1.1, len: 1.15, w: .55, h: .58, c: '#c89a50', d: '#a87a30', l: '#e8d0a0', head: 'cat', mane: '#7a4a1a', claw: true, tail: 'tuft', eye: '#e8c040', glow: '#ffe060', gait: { walk: 8, run: 12, amp: .5, knee: .85 } },
  h: 1.61, r: .65, color: '#c89a50', splash: ['#ffffff', BLOOD, '#e8d0a0'], st: st(52, 14, 5.2, { range: 2, windup: .45, lunge: 9, aggro: 15, combo: .4, leap: { cd0: .4, min: 3.5, max: 10, cd: 4, h: 1.5, r: 1.8, wind: .6 } }),
  n: ['אריה ההרים', 'Mountain Lion'], i: ['אריות ההרים של הפלופונסוס, לפני שהרקלס ניקה אותם. קופץ מרחוק אל העיגול ומכה פעמיים.', 'The mountain lions of the Peloponnese, before Heracles cleared them. It pounces into the ring from afar and strikes twice.'] });
def('nemean', { b: 'quad', o: { s: 1.45, len: 1.2, w: .6, h: .6, c: '#e0b040', d: '#c89020', l: '#f8e8b0', head: 'cat', mane: '#c86a10', claw: true, tail: 'tuft', tile: 'shag', eye: '#ffd04a', glow: '#ffe060', gait: { walk: 7, run: 11, amp: .5, knee: .85 } },
  h: 2.15, r: .9, elite: true, color: '#e0b040', splash: ['#ffffff', '#ffe08a', '#c86a10'], st: st(110, 20, 4.8, { range: 2.3, windup: .5, lunge: 9, recover: 1.1, aggro: 17, expMul: 3.2, noStagger: true, heavy: true, combo: .4, guard: { arc: 3.2, k: .6 }, leap: { cd0: .4, min: 3.5, max: 11, cd: 4, h: 1.8, r: 2.1, wind: .7 }, feat: { kind: 'slam', max: 3, cd: 8, wind: 1.1, r: 3, mul: 1.3 } }),
  n: ['בן האריה הנמאי', 'Nemean Whelp'], i: ['מגזע האריה שעורו עמיד לכל נשק. כל מכה עוברת רק בחצי: הממה אותו, או השתמשי בכישופים.', 'Of the blood of the lion whose hide no blade could cut. Every blow only half bites: stun it, or use your skills.'] });

// ---------------------------------------------------------------- the export: MONSTERS-shaped (bestiary.js merges it)
const MK = { quad: mkQuad, bip: mkBip, fly: mkFly, serp: mkSerp, bug: mkBug, tripod: mkTripod, lotus: mkLotus, jelly: mkJelly, octo: mkOctopus };
const AN = { quad: animQuad, bip: animBip, fly: animFly, serp: animSerp, bug: animBug, tripod: animTripod, lotus: animLotus, jelly: animJelly, octo: animOctopus };
export const HORDE = {};
for (const [id, D] of Object.entries(K)) {
  HORDE[id] = {
    make: () => MK[D.b](D.o), animate: AN[D.b], height: D.h, hy: D.hy ?? D.h * .5, radius: D.r, flying: !!D.fly, quad: D.b === 'quad', elite: !!D.elite,
    color: D.color, splash: D.splash, stats: D.st, name: L(D.n[0], D.n[1]), info: { he: D.i[0], en: D.i[1] }, body: D.b, horde: true,
  };
}
export { K as HORDE_DEFS };
