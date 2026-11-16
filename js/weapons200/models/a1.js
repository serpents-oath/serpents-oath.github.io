// WEAPONS 200, batch a1 (registry.js batches(): the archer's 16 bows, levels 15-280). The recipe of docs/weapons/01_DESIGN.md
// ("Weapons 200: the model and icon recipe"): each item its he / es names, its SPEC (plain data read from the package's look: sil,
// mat, det, acc; the package's words kept beside each spec) and its recipe, built by bowW() below on the game's own kit.
// A bow (jobmodels.js bow(): the same frame, so she holds, carries and draws it as today's bows): the grip at the origin, the limbs
// along z, the belly to +x, the string on the -x side between the limb tips, a 'bowString' node (models.js bowDraw pulls its
// nocking point back and shows the nocked arrow). Every part is a KIT primitive in a KIT colour: no texture, no light, no per-frame
// code; the string's two halves move (noBatch), as today's.
// Helpers here that a later batch may want in kit.js (kit candidates): ribbon() (a closed outline round a path: a limb, a rail, a
// vane), stringOf() (bowString with any tips and an optional crossbow latch; a2.js uses it), the limb FORMS and bowW().
import { KIT } from '../../weapons.js';
import { gem, glowBall, motes } from '../../gearkit.js';
import { arrowMesh } from '../../online/jobmodels.js';
import { ACC, grade, GLOW } from '../kit.js';

const { THREE, pivot, box, tcyl, ball, cone, M, flat, rod, band, seg, chain, noOL, px, torusGeo, featherPts, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'a1';
// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0083': { he: 'רוח הזית', es: 'Viento de Olivo' },
  'WPN-0085': { he: 'שירת ערפל האורן', es: 'Aria de la Bruma de Pino' },
  'WPN-0087': { he: 'כנף הכסף', es: 'Ala de Plata' },
  'WPN-0089': { he: 'לחישת הדרדר', es: 'Susurro de Cardo' },
  'WPN-0091': { he: 'טווח הבז', es: 'Alcance del Halcón' },
  'WPN-0093': { he: 'קנה הענבר', es: 'Junco de Ámbar' },
  'WPN-0095': { he: 'ענף הכפור', es: 'Rama de Escarcha' },
  'WPN-0097': { he: 'אייל הברקת', es: 'Ciervo Esmeralda' },
  'WPN-0099': { he: 'זמר השונית', es: 'Cantor del Arrecife' },
  'WPN-0101': { he: 'חץ הירח', es: 'Flecha Lunar' },
  'WPN-0103': { he: 'נדר הדמדומים', es: 'Voto del Crepúsculo' },
  'WPN-0105': { he: 'כוכב הנחושת', es: 'Estrella de Cobre' },
  'WPN-0107': { he: 'תחרת השמש', es: 'Encaje Solar' },
  'WPN-0109': { he: 'רטט האורקל', es: 'Temblor del Oráculo' },
  'WPN-0111': { he: 'עורב הסערה', es: 'Cuervo de la Tormenta' },
  'WPN-0113': { he: 'ציד האתר', es: 'Cacería del Éter' },
};

// ------------------------------------------------------------------ helpers (kit candidates)
// a closed outline round a path pts [[x, z]..] with a half-width per point (ws): a limb seen from the side
export function ribbon(pts, ws) {
  const R = [], Lf = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const w = ws[i]; R.push([pts[i][0] + tz * w, pts[i][1] - tx * w]); Lf.push([pts[i][0] - tz * w, pts[i][1] + tx * w]);
  }
  return [...R, ...Lf.reverse()];
}
// a two-tone strip along a path: the body in `c`, a narrower raised core in `c2` (the limb's lamination; robust where inset() is not)
export function strip(g, pts, ws, t, c, c2, o) {
  const e = px(flat(g, ribbon(pts, ws), t, c, o), 'plate');
  if (c2) px(noOL(flat(g, ribbon(pts, ws.map((w) => w * .5)), t + .012, c2, o)), 'core');
  return e;
}
// the string (jobmodels.js bowString, the same contract for models.js bowDraw: a 'bowString' pivot whose userData.bow is
// { lay(x, nocked), rest, nz, arrow, ay }), between any two tips a, b ([x, y, z]); o.nz: the nocking height; o.latch: a crossbow's
// nut (the drawn string stops there, the bolt lies on the rail), o.bolt: the nocked shot's length factor, o.rail: its height
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sup = new THREE.Vector3(0, 1, 0);
export function stringOf(g, a, b, color, o = {}) {
  const S = pivot(g, 0, 0, 0); S.name = 'bowString';
  const half = () => { const p = pivot(S, 0, 0, 0), m = noOL(tcyl(p, o.r ?? .006, o.r ?? .006, 1, color, 0, .5, 0, 4, { noShadow: true })); m.userData.noBatch = true; return p; };
  const bot = half(), top = half(), nz = o.nz ?? .05;
  const k = (nz - a[2]) / ((b[2] - a[2]) || 1), rest = a[0] + (b[0] - a[0]) * k + .004, latch = o.latch, FULL = -.6, bl = o.bolt || 1;
  const arrow = arrowMesh(o.arrow); arrow.rotation.y = HP; arrow.visible = false; S.add(arrow); if (bl !== 1) arrow.scale.set(1, 1, bl);
  arrow.userData.kind = 'nocked'; arrow.traverse((m) => { m.userData.noBatch = true; m.userData.noOutline = true; });
  const span = (p, from, to) => { _sa.set(...from); _sb.set(...to).sub(_sa); p.position.copy(_sa); p.scale.set(1, Math.max(1e-3, _sb.length()), 1); p.quaternion.setFromUnitVectors(_sup, _sb.normalize()); };
  const lay = (x = rest, nocked = false) => {
    x = Math.min(rest, x);
    if (latch != null) x = rest - Math.min(1, (rest - x) / (rest - FULL)) * (rest - latch); // (a crossbow: the hand's full draw spans it to the nut)
    span(bot, [a[0] + .004, a[1], a[2]], [x, 0, nz]); span(top, [x, 0, nz], [b[0] + .004, b[1], b[2]]);
    arrow.visible = nocked; if (nocked) arrow.position.set(x + .59 * bl, latch != null ? 0 : .03 * bow.ay, latch != null ? nz + (o.rail ?? .012) : nz);
  };
  const bow = { lay, rest, nz, arrow, ay: 1 };
  lay(); S.userData.bow = bow;
  return S;
}

// ------------------------------------------------------------------ the bow
// SPEC: kind 'bow'; form (the limb's line: FORMS); L the limb tip's z (half length), B how far the tips sweep back (-x), rc a
// recurve's forward flick, wave a serpent's swing, asym the upper limb longer by that fraction (the lower shorter); w, w1 the limb's
// half-width at the riser and at the tip; t its thickness; z0 where the limb leaves the riser; split [u, spread] a fork in each
// limb; gaps [[u0, u1]..] the floating limb's pieces; riser (RISERS), tip (TIPS), det (DETAILS), pal { limb, core, riser, wrap,
// string, tip, metal, metalL }, acc (the accent). silKey (kit.js) reads form as blade, riser as guard, tip as pommel, edge as the
// outline detail, B as curve and rc as gw: the outline's parameters.
export const FORMS = {
  long: (u, s) => -s.B * u * u,
  recurve: (u, s) => -s.B * u * u + (s.rc ?? .05) * Math.max(0, (u - .64) / .36) ** 2 * 1.6,
  deep: (u, s) => -s.B * sin(u * HP) ** 1.3,
  double: (u, s) => -s.B * u ** 2.2 + s.B * .55 * sin(PI * Math.min(1, u * 1.15)),
  serpent: (u, s) => -s.B * u * u + (s.wave ?? .035) * sin(u * PI * 2.6) * (1 - .35 * u),
};
const N = 12;
// one limb's path (s: +1 up, -1 down), from the riser out
function limbPath(sp, side, u0 = 0, u1 = 1, xoff = null) {
  const f = FORMS[sp.form] || FORMS.long, L = sp.L * (1 + side * (sp.asym || 0)), z0 = sp.z0 ?? .11, pts = [];
  for (let i = 0; i <= N; i++) { const u = u0 + (u1 - u0) * i / N; pts.push([f(u, sp) + (xoff ? xoff(u) : 0), side * (z0 + u * (L - z0))]); }
  return pts;
}
const widths = (sp, n, u0 = 0, u1 = 1, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const u = u0 + (u1 - u0) * i / n; return k * (sp.w + ((sp.w1 ?? sp.w * .45) - sp.w) * u); });
export const at = (pts, f) => { const i = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1))); return pts[i]; };
const dirAt = (pts, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

// the riser: what her left hand holds (z -.11 .. .11)
const RISERS = {
  wrap: (g, sp, C) => { px(rod(g, .034, .034, -.12, .12, C.riser, 8), 'wood'); for (const z of [-.06, 0, .06]) px(band(g, .038, z, .018, C.wrap, { noShadow: true }), 'wrap'); },
  shelf: (g, sp, C) => { // a carved riser with an arrow shelf bulging forward
    px(flat(g, [[-.03, -.14], [.03, -.14], [.06, -.06], [.05, .02], [.03, .05], [.035, .14], [-.03, .14], [-.035, 0]], .05, C.riser), 'wood');
    for (const z of [-.08, -.03]) px(band(g, .036, z, .018, C.wrap, { noShadow: true }), 'wrap');
  },
  disk: (g, sp, C, acc) => { // the sun disk: a wheel round the grip, petals round its rim
    const r = sp.disk || .13; px(tcyl(g, r, r, .03, C.metal, .02, 0, 0, 16), 'plate'); px(noOL(tcyl(g, r * .72, r * .72, .04, C.riser, .02, 0, 0, 16)), 'core');
    const n = sp.petals || 12; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, pv = pivot(g, .02 + cos(a) * r, 0, sin(a) * r); pv.rotation.y = -a + HP; px(flat(pv, [[-.022, 0], [0, .05 * (sp.petalL || 1)], [.022, 0]], .022, i % 2 ? C.metalL : C.metal), 'plate'); }
    px(rod(g, .03, .03, -.1, .1, C.wrap, 8), 'grip');
  },
  eye: (g, sp, C, acc) => { // an almond eye on the riser, its pupil off to one side
    px(rod(g, .032, .032, -.12, .12, C.riser, 8), 'wood');
    px(flat(g, [[0, -.13], [.1, -.06], [.14, .03], [.09, .1], [0, .14], [.03, .03]], .04, C.metal), 'plate');
    px(noOL(flat(g, [[.03, -.05], [.09, -.02], [.11, .03], [.08, .07], [.03, .05]], .05, C.core)), 'core'); glowBall(g, .026, acc, .085, .03, .035);
  },
  collar: (g, sp, C) => { // a hexagonal collar round the grip, spikes out of each face
    px(rod(g, .032, .032, -.12, .12, C.riser, 8), 'wood');
    const h = px(tcyl(g, .07, .07, .05, C.metal, 0, 0, 0, 6), 'plate'); void h;
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6, c = cone(g, .016, .07, C.metalL, cos(a) * .09, 0, sin(a) * .09, 4); c.rotation.z = a - HP; }
  },
  crest: (g, sp, C, acc) => { // a raised crest plate forward of the grip, a star at its heart
    px(rod(g, .033, .033, -.12, .12, C.riser, 8), 'wood');
    px(flat(g, [[0, -.15], [.08, -.07], [.15, 0], [.08, .07], [0, .15], [.03, 0]], .036, C.metal), 'plate');
    const st = []; for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, r = i % 2 ? .02 : .045; st.push([.1 + cos(a) * r * 1.3, sin(a) * r * 1.3]); } px(noOL(flat(g, st, .05, C.metalL)), 'plate');
  },
};
// the limb's ends (p: the tip, d: the limb's direction there, side +1 / -1)
const TIPS = {
  nock: (g, p, d, side, C) => px(ball(g, .02, C.tip, p[0], 0, p[1], 0), 'band'),
  horn: (g, p, d, side, C) => { const c = px(cone(g, .024, .1, C.tip, p[0] + d[0] * .04, 0, p[1] + d[1] * .04, 5), 'bone'); aim(c, d); },
  swan: (g, p, d, side, C, acc) => { // the tip curls forward into a swan's neck and head
    const q = [[p[0], 0, p[1]], [p[0] + .04, 0, p[1] + side * .05], [p[0] + .1, 0, p[1] + side * .05], [p[0] + .12, 0, p[1] + side * .01]];
    chain(g, q, .016, .012, C.tip, 5); px(ball(g, .022, C.tip, q[3][0], 0, q[3][2], 0), 'bone');
    const b = cone(g, .01, .05, C.metal, q[3][0] + .02, 0, q[3][2] - side * .03, 4); aim(b, [.4, -side]);
  },
  antler: (g, p, d, side, C) => { // the hart's tines branch forward off the tip
    px(ball(g, .018, C.tip, p[0], 0, p[1], 0), 'band');
    for (let i = 0; i < 3; i++) { const b = [p[0] - d[0] * (.03 + i * .07), p[1] - d[1] * (.03 + i * .07)]; seg(g, [b[0], 0, b[1]], [b[0] + .09 - i * .02, 0, b[1] + side * (.06 - i * .01)], .012, .006, C.tip, 4); }
  },
  blade: (g, p, d, side, C) => { // a small blade past the tip
    const n = [d[1], -d[0]], L = .09, pts = [[p[0] - n[0] * .025, p[1] - n[1] * .025], [p[0] + d[0] * L + n[0] * .01, p[1] + d[1] * L + n[1] * .01], [p[0] + n[0] * .03 + d[0] * .02, p[1] + n[1] * .03 + d[1] * .02]];
    px(flat(g, side > 0 ? pts : pts.slice().reverse(), .02, C.metalL), 'edge');
  },
  flame: (g, p, d, side, C, acc) => { // a tongue of flame past the tip
    const pts = [[p[0] - .02, p[1]], [p[0] + .02, p[1] + side * .05], [p[0] - .01, p[1] + side * .09], [p[0] + .05, p[1] + side * .13], [p[0] + .05, p[1] + side * .05], [p[0] + .02, p[1] - side * .02]];
    px(flat(g, side > 0 ? pts : pts.slice().reverse(), .02, C.tip), 'plate'); glowBall(g, .014, acc, p[0] + .02, 0, p[1] + side * .05);
  },
  curl: (g, p, d, side, C) => { const t = M(g, torusGeo(.035, .011, PI * 1.4), C.tip, p[0] + .03, 0, p[1]); t.rotation.set(HP, 0, side > 0 ? -PI * .2 : PI * .8); t.castShadow = true; },
  star: (g, p, d, side, C, acc) => { const st = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, r = i % 2 ? .016 : .045; st.push([p[0] + cos(a) * r, p[1] + side * .02 + sin(a) * r]); } px(flat(g, st, .02, C.tip), 'plate'); glowBall(g, .012, acc, p[0], .012, p[1] + side * .02); },
  leaf: (g, p, d, side, C) => { const pts = [[p[0], p[1]], [p[0] + .04, p[1] + side * .04], [p[0] + .02, p[1] + side * .11], [p[0] - .02, p[1] + side * .05]]; px(flat(g, side > 0 ? pts : pts.slice().reverse(), .02, C.tip), 'plate'); },
};
export function aim(m, d) { m.rotation.set(0, 0, 0); m.quaternion.setFromUnitVectors(_sup, new THREE.Vector3(d[0], 0, d[1]).normalize()); }

// details along the limbs (det): small, the outline's accents
const DETAILS = {
  knot: (g, sp, C, acc, L) => { for (const s of [-1, 1]) { const t = M(g, torusGeo(.03, .009), C.metal, 0, 0, s * .13); t.rotation.x = HP; t.castShadow = true; const t2 = M(g, torusGeo(.03, .009), C.metalL, 0, 0, s * .15); t2.rotation.set(HP, HP, 0); } },
  tusk: (g, sp, C) => chain(g, [[.02, 0, -.12], [.07, 0, -.16], [.13, 0, -.15], [.16, 0, -.11]], .02, .006, C.tip, 5),
  feathers: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (let i = 0; i < (sp.nf || 3); i++) { const p = at(L[s], .25 + i * .18), f = flat(g, featherPts(.06, .17 + i * .02), .01, i % 2 ? C.metalL : '#f4f0f8'); f.position.set(p[0] + .02, 0, p[1]); f.rotation.y = s > 0 ? -.9 - i * .25 : PI + .9 + i * .25; } },
  horns: (g, sp, C) => { for (const s of [-1, 1]) chain(g, [[.02, 0, s * .1], [.08, 0, s * .12], [.15, 0, s * .2], [.17, 0, s * .29]], .022, .005, C.metalL, 4); },
  gaps: (g, sp, C, acc) => { for (const s of [-1, 1]) for (const [u0] of sp.gaps.slice(0)) { const z = s * ((sp.z0 ?? .11) + u0 * (sp.L - (sp.z0 ?? .11))) - s * .02; glowBall(g, .014, acc, FORMS[sp.form](u0, sp), 0, z); } },
  inclusions: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (const f of [.25, .5, .75]) { const p = at(L[s], f); glowBall(g, .012, acc, p[0], .018, p[1]); } },
  vine: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const p = at(L[s], .08 + i * .1), w = (sp.w + .01) * (i % 2 ? 1 : -1); ball(g, .011, C.wrap, p[0] + w, 0, p[1], 0); } },
  crescents: (g, sp, C, acc, L) => { for (const s of [-1, 1]) { const p = at(L[s], .45), t = noOL(M(g, torusGeo(.028, .008, PI * 1.2), C.wrap, p[0] + .045, 0, p[1])); t.rotation.set(HP, 0, s > 0 ? .5 : 2.6); } },
  channel: (g, sp, C, acc, L) => { const q = L[1].slice(1, -2).map(([x, z]) => [x, .02, z]); chain(g, q, .008, .006, acc, 4, GLOW); },
  zigzag: (g, sp, C, acc, L) => { for (const s of [-1, 1]) { const q = []; for (let i = 0; i <= 6; i++) { const p = at(L[s], .1 + i * .12); q.push([p[0] + (i % 2 ? .03 : -.005), .02, p[1]]); } chain(g, q, .007, .007, C.metalL, 4); } },
  facets: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = at(L[s], .12 + i * .2), q = at(L[s], .2 + i * .2), h = .17 - i * .03; const f = [[p[0], p[1]], [p[0] + h, p[1] - s * .03], [q[0] + h * .35, q[1]], [q[0], q[1]]]; px(flat(g, s > 0 ? f : f.slice().reverse(), .016, i % 2 ? C.metalL : C.metal), 'plate'); } },
  laurel: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = at(L[s], .15 + i * .16); for (const k of [-1, 1]) { const pv = pivot(g, p[0] + k * .016, 0, p[1]); pv.rotation.y = (k > 0 ? -.9 : .9) + (s > 0 ? 0 : PI); px(flat(pv, [[0, 0], [.022, .035], [0, .085], [-.022, .035]], .012, C.metalL), 'plate'); } } },
  vents: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const p = at(L[s], .2 + i * .22); const f = [[p[0] + .01, p[1]], [p[0] + .07, p[1] + s * .03], [p[0] + .05, p[1] + s * .05], [p[0] + .1, p[1] + s * .09], [p[0] + .01, p[1] + s * .07]]; px(flat(g, s > 0 ? f : f.slice().reverse(), .016, i % 2 ? C.metal : C.metalL), 'plate'); if (i === 1) glowBall(g, .01, acc, p[0] + .05, .012, p[1] + s * .05); } },
  stars: (g, sp, C, acc, L) => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = at(L[s], .15 + i * .2); glowBall(g, .009 + (i % 2) * .004, acc, p[0] + .005, .02, p[1]); } },
  stepblade: (g, sp, C, acc, L) => { for (const s of [-1, 1]) { const q = L[s].slice(2, -1), f = []; for (let i = 0; i < q.length; i++) f.push([q[i][0] + .07 + (i % 2) * .05, q[i][1]]); const pts = [...q.map(([x, z]) => [x + .01, z]).reverse(), ...f]; px(flat(g, s > 0 ? pts.reverse() : pts, .014, C.metalL), 'edge'); } },
  wings: (g, sp, C, acc) => { // twin broad wings framing the riser, swept forward and out
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const f = flat(g, featherPts(.07, .2 + i * .045), .01, i % 2 ? C.metalL : '#fbf6e8'); f.position.set(.03, 0, s * (.05 + i * .02)); f.rotation.y = s > 0 ? -.35 - i * .28 : PI + .35 + i * .28; }
    glowBall(g, .02, acc, .06, 0, 0);
  },
};

export function bowW(g, sp) {
  const C = sp.pal, acc = sp.acc || ACC.gold, gr = grade(), t = sp.t ?? .028, L = {};
  (RISERS[sp.riser] || RISERS.wrap)(g, sp, C, acc);
  for (const s of [-1, 1]) {
    const pts = limbPath(sp, s); L[s] = pts;
    if (sp.gaps) for (const [u0, u1] of sp.gaps) strip(g, limbPath(sp, s, u0, u1), widths(sp, N, u0, u1), t, C.limb, C.core);
    else if (sp.split) { // the limb forks: the inner prong runs on to the tip (the string's), the outer one swings forward and stops short
      const [us, spread] = sp.split;
      strip(g, limbPath(sp, s, 0, us + .04), widths(sp, N, 0, us + .04), t, C.limb, C.core);
      strip(g, limbPath(sp, s, us, 1), widths(sp, N, us, 1, .8), t, C.limb, null);
      const pr = limbPath(sp, s, us, .9, (u) => spread * Math.max(0, (u - us) / (1 - us)) ** .7); strip(g, pr, widths(sp, N, us, .9, .75), t, C.core, null);
      px(ball(g, .016, C.tip, pr[N][0], 0, pr[N][1], 0), 'band');
      if (sp.split[2]) { const p3 = limbPath(sp, s, us + .1, .78, (u) => spread * 1.9 * Math.max(0, (u - us - .1) / (1 - us)) ** .6); strip(g, p3, widths(sp, N, us + .1, .78, .6), t, C.metal, null); }
    } else strip(g, pts, widths(sp, N), t, C.limb, C.core);
    const tip = pts[N], d = dirAt(pts, N);
    (TIPS[sp.tip] || TIPS.nock)(g, tip, d, s, C, acc);
  }
  for (const k of sp.det || []) DETAILS[k]?.(g, sp, C, acc, L);
  stringOf(g, [L[-1][N][0], 0, L[-1][N][1]], [L[1][N][0], 0, L[1][N][1]], C.string || '#efe8d6', { nz: sp.nz ?? .05, r: .014 });
  // the grade: a gem on the riser's face (Epic), the tips alight and motes (Legendary): the finish, never the outline
  if (gr >= 1) gem(g, .045, 0, .02, .016, acc, C.metal);
  if (gr >= 2) { motes(g, 6, .09, -sp.L * .8, sp.L * .8, acc); for (const s of [-1, 1]) glowBall(g, .015, acc, L[s][N][0], 0, L[s][N][1]); }
}

// ------------------------------------------------------------------ palettes (the package's primary_material)
const pl = (limb, core, riser, wrap, string, tip, metal, metalL) => ({ limb, core, riser, wrap, string, tip, metal, metalL });
const PAL = {
  copperPatina: pl('#6e5a32', '#9a8048', '#4a3a22', '#3e8a78', '#e8e0cc', '#9fe0cc', '#3e8a78', '#9fe0cc'), // olivewood, blue-patina copper fittings
  meteoric: pl('#52525e', '#8a8a98', '#e6dcc4', '#9a8a6a', '#efe8d6', '#fff6e4', '#c8ccd6', '#fff6e4'),
  redBronze: pl('#9a4a2a', '#c0603a', '#4a2014', '#2a100a', '#efe0c8', '#ffb070', '#8a3a20', '#ffc890'),
  electrum: pl('#a88a40', '#d8c070', '#3a2a14', '#1e140a', '#fff6d8', '#ffe8a0', '#c8a040', '#fff0b0'),
  verdigris: pl('#3a6a44', '#5aa070', '#3a2a14', '#5a8a2a', '#e8f0d8', '#bff0c8', '#2a6a44', '#9ad86a'),
  moonsteel: pl('#4a5262', '#7a8496', '#262a34', '#14161c', '#e8f0ff', '#c8d4e8', '#5a6478', '#c8d4e8'),
  bloodglass: pl('#6a1018', '#a82a30', '#2a0c0e', '#140406', '#ffd0d0', '#ffd0d0', '#3a1418', '#c83a3a'),
  stormNickel: pl('#5a6670', '#8a98a4', '#2a3038', '#16181e', '#eef6ff', '#dfe8f4', '#3a4450', '#e8b840'),
  sunTitanium: pl('#c8a050', '#f0d488', '#6a4a20', '#3a2410', '#fff8e0', '#fff2b0', '#a8781e', '#ffe490'),
  granite: pl('#5a5654', '#86807a', '#2e2c2a', '#1a1816', '#e8eef8', '#c8d0dc', '#3a3a40', '#9aa6b8'),
  nemesis: pl('#8a1a2a', '#d84a5a', '#2a0a10', '#14060a', '#ffe0e4', '#ff9aa8', '#4a0e18', '#ff7a8a'),
  paleGold: pl('#d8c48a', '#f4e6b8', '#7a6030', '#3a2a14', '#fffaf0', '#fff6dc', '#b8964a', '#fff2c0'),
  phoenix: pl('#2a5aa8', '#4a8ae8', '#1a2a4a', '#0e1830', '#e8f4ff', '#ffd84a', '#1e3a7a', '#9fd0ff'),
  starlight: pl('#1a2244', '#3a4a7a', '#0e1226', '#080a16', '#e8f0ff', '#cfe4ff', '#2a3460', '#cfe4ff'),
  adamantine: pl('#b8a8b0', '#e8dce0', '#4a3a40', '#241c20', '#ffffff', '#fff0e0', '#7a6a74', '#fff4ee'),
  throne: pl('#e8d8b0', '#fff4d8', '#8a6a2a', '#4a3410', '#ffffff', '#ffffff', '#c89a3a', '#fff6d0'),
};
const P_ = (k, over = {}) => ({ ...PAL[k], ...over });

export const SPECS = {
  // long recurve olive bow; blue-patina copper; woven copper knotwork; green
  'WPN-0083': { kind: 'bow', form: 'recurve', L: .66, B: .22, rc: .05, w: .026, w1: .012, riser: 'wrap', tip: 'nock', det: ['knot'], pal: P_('copperPatina', { wrap: '#2a6a3a' }), acc: ACC.green },
  // flying-swan feather bow; ivory-wrapped meteoric iron; carved tusk at the pommel (-> a tusk below the grip); violet
  'WPN-0085': { kind: 'bow', form: 'deep', L: .54, B: .26, w: .028, w1: .014, riser: 'wrap', tip: 'swan', edge: 'feathers', det: ['feathers', 'tusk'], nf: 2, pal: P_('meteoric', { wrap: '#5a3a7a' }), acc: ACC.violet },
  // magnetic floating-limb bow; red-sand bronze; twin tapering horn quillons; black-gold
  'WPN-0087': { kind: 'bow', form: 'long', L: .6, B: .24, w: .03, w1: .016, z0: .17, gaps: [[0, .46], [.52, 1]], riser: 'shelf', tip: 'horn', edge: 'horns', det: ['horns', 'gaps'], pal: P_('redBronze'), acc: ACC['black-gold'] },
  // double-crescent composite bow; amber-caged electrum; suspended resin inclusions; prismatic
  'WPN-0089': { kind: 'bow', form: 'double', L: .58, B: .26, w: .03, w1: .013, riser: 'wrap', tip: 'curl', det: ['inclusions'], pal: P_('electrum'), acc: ACC.amber },
  // split-limb arc bow; rootbound verdigris; twisted vine-wire binding; blue
  'WPN-0091': { kind: 'bow', form: 'long', L: .64, B: .2, w: .03, w1: .013, split: [.42, .12], riser: 'wrap', tip: 'nock', det: ['vine'], pal: P_('verdigris'), acc: ACC.blue },
  // sunflower sun-disk bow; smoked moonsteel; off-axis crescent cutouts; green
  'WPN-0093': { kind: 'bow', form: 'recurve', L: .6, B: .22, rc: .035, w: .024, w1: .012, z0: .15, riser: 'disk', disk: .12, petals: 12, tip: 'leaf', det: ['crescents'], pal: P_('moonsteel', { tip: '#5adf6a' }), acc: ACC.green },
  // asymmetric horn bow (the upper limb long, the lower short); bloodglass steel; red translucent channel; violet
  'WPN-0095': { kind: 'bow', form: 'recurve', L: .62, B: .24, rc: .06, asym: .28, w: .03, w1: .014, riser: 'shelf', tip: 'horn', det: ['channel'], pal: P_('bloodglass', { tip: '#efe6cf' }), acc: ACC.red },
  // serpentine root bow; storm-nickel; zigzag bifurcated ridges; black-gold (a hart's tines at the tips: the name)
  'WPN-0097': { kind: 'bow', form: 'serpent', L: .64, B: .22, wave: .04, w: .028, w1: .014, riser: 'wrap', tip: 'antler', det: ['zigzag'], pal: P_('stormNickel', { wrap: '#2a6a44', tip: '#d8e0e8' }), acc: ACC['black-gold'] },
  // long recurve olive bow (the second): longer, flatter, the flick sharper; sun gilded titanium; radiant wing-like facets; prismatic
  'WPN-0099': { kind: 'bow', form: 'recurve', L: .74, B: .26, rc: .07, w: .026, w1: .012, riser: 'crest', tip: 'blade', edge: 'facets', det: ['facets'], pal: P_('sunTitanium'), acc: ACC.prismatic },
  // flying-swan feather bow (the second): wings spread wide; cyclopean granite iron; hexagonal spiked collar; blue
  'WPN-0101': { kind: 'bow', form: 'deep', L: .6, B: .3, w: .03, w1: .015, riser: 'collar', tip: 'swan', edge: 'feathers', det: ['feathers'], nf: 4, pal: P_('granite', { tip: '#e8eef8' }), acc: ACC.blue },
  // magnetic floating-limb bow (the second): each limb three floating pieces; nemesis red crystal; one asymmetric glowing eye; green
  'WPN-0103': { kind: 'bow', form: 'deep', L: .62, B: .28, w: .032, w1: .016, z0: .16, gaps: [[0, .24], [.37, .6], [.73, 1]], riser: 'eye', tip: 'horn', det: ['gaps'], pal: P_('nemesis'), acc: ACC.green },
  // double-crescent composite bow (the second): deeper, laurel along the limbs, a star crest; mythic pale-gold alloy; laurel fire; violet
  'WPN-0105': { kind: 'bow', form: 'double', L: .66, B: .32, w: .03, w1: .014, riser: 'crest', tip: 'star', edge: 'laurel', det: ['laurel'], pal: P_('paleGold', { tip: '#e8c060' }), acc: ACC.violet },
  // split-limb arc bow (the second): each limb forks in three like flame; blue phoenix alloy; flame-shaped vent ribs; black-gold
  'WPN-0107': { kind: 'bow', form: 'recurve', L: .64, B: .24, rc: .04, w: .03, w1: .014, split: [.36, .1, 1], riser: 'shelf', tip: 'flame', edge: 'vents', det: ['vents'], pal: P_('phoenix'), acc: ACC['black-gold'] },
  // sunflower sun-disk bow (the second): a great disk of rays; nightfall starlight metal; a star map of tiny pinholes; prismatic
  'WPN-0109': { kind: 'bow', form: 'long', L: .62, B: .22, w: .026, w1: .012, z0: .21, riser: 'disk', disk: .19, petals: 16, petalL: 1.5, tip: 'star', det: ['stars'], pal: P_('starlight'), acc: ACC.prismatic },
  // asymmetric horn bow (the second): the long upper limb bladed in steps; dawn-etched adamantine; double-layer stepped blade; blue
  'WPN-0111': { kind: 'bow', form: 'recurve', L: .66, B: .26, rc: .07, asym: .2, w: .03, w1: .014, riser: 'shelf', tip: 'blade', edge: 'stepblade', det: ['stepblade'], pal: P_('adamantine', { tip: '#dfe8f4' }), acc: ACC.blue },
  // serpentine root bow (the second): the deepest swing, twin broad wings at the riser; Olympian throne-metal; green
  'WPN-0113': { kind: 'bow', form: 'serpent', L: .7, B: .26, wave: .055, w: .03, w1: .014, riser: 'crest', tip: 'leaf', edge: 'wings', det: ['wings', 'stars'], pal: P_('throne', { tip: '#9ad86a' }), acc: ACC.green },
};
// the silhouette signature's fields (kit.js silKey: blade, guard, pommel, edge, curve, gw) filled from the bow's own outline parameters
for (const s of Object.values(SPECS)) Object.assign(s, { blade: s.form + (s.split ? ':split' + s.split.length : '') + (s.gaps ? ':gaps' + s.gaps.length : '') + (s.asym ? ':asym' : ''), guard: s.riser, pommel: s.tip, curve: s.B, gw: s.rc || 0 });

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => bowW(g, s)]));
