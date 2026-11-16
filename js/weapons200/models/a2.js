// WEAPONS 200, batch a2 (registry.js batches(): the archer's 16 crossbows, levels 10-270). The recipe of docs/weapons/01_DESIGN.md
// ("Weapons 200: the model and icon recipe"): names, SPECS read from the package's look (its words kept beside each spec), recipes
// built by xbowW() below on the game's own kit.
// A crossbow keeps the greatbow's mount (registry.js PLAYS_AS; models.js holds a weapon with a 'bowString' in her left hand and plays
// bowDraw): so it is built in the bow's frame: +x toward the target, z the bow's long axis (the prod's), y its thickness. Her left
// hand at the origin holds the fore-stock under the rail; the stock runs back (-x) to the butt at her cheek, where her drawing hand
// comes; the prod crosses the rail's nose; the string (a1.js stringOf with a latch) spans to the nut when she cranks it, the bolt
// lying on the rail. Read side on (the icon, the sheet), it is a stock, a rail, a prod across it and a trigger under it: never a bow.
// Kit candidates: xbowW() and its STOCKS / PRODS / EXTRAS tables; stringOf() (a1.js) with its crossbow latch.
import { KIT } from '../../weapons.js';
import { gem, glowBall, motes } from '../../gearkit.js';
import { ACC, grade, GLOW } from '../kit.js';
import { ribbon, strip, stringOf, FORMS, aim } from './a1.js';

const { pivot, box, tcyl, ball, cone, M, flat, rod, seg, chain, noOL, px, torusGeo, featherPts, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'a2';
export const NAMES = {
  'WPN-0082': { he: 'גמל השלמה מפליז', es: 'Mantis de Latón' },
  'WPN-0084': { he: 'שחף הברזל', es: 'Gaviota de Hierro' },
  'WPN-0086': { he: 'מחגר הגחלים', es: 'Trinquete de Ceniza' },
  'WPN-0088': { he: 'טופר ילוד הים', es: 'Garra Nacida del Mar' },
  'WPN-0090': { he: 'בריח החורבן', es: 'Cerrojo de la Ruina' },
  'WPN-0092': { he: 'צלצל הענבר', es: 'Arpón de Ámbar' },
  'WPN-0094': { he: 'עקרב הקובלט', es: 'Escorpión de Cobalto' },
  'WPN-0096': { he: 'מצור הגפן', es: 'Asedio de Vid' },
  'WPN-0098': { he: 'שובר הירח', es: 'Quebrantalunas' },
  'WPN-0100': { he: 'פיתול אור הכוכבים', es: 'Torsión Estelar' },
  'WPN-0102': { he: 'צייד הגחלים', es: 'Acosador de Brasas' },
  'WPN-0104': { he: 'משגר הליקוי', es: 'Repetidora del Eclipse' },
  'WPN-0106': { he: 'מושבעי הרעם', es: 'Jurado del Trueno' },
  'WPN-0108': { he: 'בליסטרת הבדולח', es: 'Balista de Cristal' },
  'WPN-0110': { he: 'הדק עוף החול', es: 'Gatillo del Fénix' },
  'WPN-0112': { he: 'האופק האחרון', es: 'Último Horizonte' },
};

// ------------------------------------------------------------------ the crossbow
// SPEC: kind 'crossbow'; stock (STOCKS: the side profile, butt shape), n / b the nose's and the butt's x; prod (PRODS), xp the prod's
// x, P its half span (z), B how far its tips sweep back, w its half-width; latch the nut's x; ext (EXTRAS: what sits on it), det
// (small marks); pal { wood, woodL, metal, metalL, prod, prodL, string, wrap }; acc. silKey (kit.js) reads prod as blade, stock as
// guard, the first extra as pommel, L = n - b (the length), w = P (the span), curve = B, gw = xp.
const RAIL = .016; // the rail's top (the bolt lies here, the string crosses it)
const STOCKS = {
  // a short stock with a pistol grip dropping at the back (the compact crank bow)
  pistol: (g, s, C) => [[s.n, RAIL], [s.b + .08, RAIL], [s.b, -.01], [s.b - .02, -.14], [s.b + .05, -.15], [s.b + .08, -.05], [s.n - .05, -.035], [s.n, -.02]],
  // a long rifle stock, the butt dropping and widening
  rifle: (g, s, C) => [[s.n, RAIL], [s.b + .12, RAIL], [s.b, .03], [s.b - .01, -.1], [s.b + .1, -.08], [s.b + .3, -.045], [s.n - .04, -.035], [s.n, -.015]],
  // a deep heavy stock, square at the butt (the arbalest, the siege bow)
  heavy: (g, s, C) => [[s.n, RAIL + .01], [s.b, RAIL + .01], [s.b - .03, -.02], [s.b, -.13], [s.b + .2, -.09], [s.n - .06, -.06], [s.n, -.03]],
  // an open frame: the rail above, a bar below, joined at the nose and the butt (the twin rail)
  frame: (g, s, C) => { const lo = [[s.n, -.06], [s.b + .04, -.1], [s.b, -.13], [s.b - .02, -.06], [s.b + .03, -.07], [s.b + .06, -.085], [s.n - .03, -.045]]; px(flat(g, lo, .04, C.wood), 'wood'); return [[s.n, RAIL], [s.b, RAIL], [s.b - .02, -.03], [s.b + .05, -.02], [s.n, -.02]]; },
  // a stock whose butt curls up and over like a scorpion's tail
  tail: (g, s, C, acc) => {
    const q = [[s.b + .05, 0, -.02], [s.b - .06, 0, -.03], [s.b - .14, 0, .02], [s.b - .15, 0, .1], [s.b - .1, 0, .15], [s.b - .03, 0, .14]];
    chain(g, q, .028, .012, C.wood, 6); const c = cone(g, .02, .07, C.metalL, s.b - .0, 0, .12, 4); aim(c, [1, -.6]);
    return [[s.n, RAIL], [s.b + .1, RAIL], [s.b, -.01], [s.b + .02, -.06], [s.b + .2, -.05], [s.n - .05, -.035], [s.n, -.015]];
  },
};
// the prod's limb (side +1 / -1) from the rail out: [x, z] points
const PN = 10;
function prodPath(s, side, u0 = 0, u1 = 1, f = FORMS[s.form || 'long'], P = s.P, xp = s.xp) {
  const pts = []; for (let i = 0; i <= PN; i++) { const u = u0 + (u1 - u0) * i / PN; pts.push([xp + f(u, s), side * (.03 + u * (P - .03))]); }
  return pts;
}
const pw = (s, k = 1, u0 = 0, u1 = 1) => Array.from({ length: PN + 1 }, (_, i) => k * (s.w + (s.w * .45 - s.w) * (u0 + (u1 - u0) * i / PN)));
const PRODS = {
  arc: (g, s, C) => { const T = {}; for (const d of [-1, 1]) { const p = prodPath(s, d); strip(g, p, pw(s), .03, C.prod, C.prodL); T[d] = p[PN]; } return T; },
  // two prods, the second behind the first (the repeating, split-limb bow): the string on the front one
  double: (g, s, C) => { const T = {}; for (const d of [-1, 1]) { const p = prodPath(s, d); strip(g, p, pw(s), .03, C.prod, C.prodL); T[d] = p[PN]; const q = prodPath(s, d, 0, .85, FORMS.long, s.P * .9, s.xp - .09); strip(g, q, pw(s, .8), .026, C.metal, null); px(ball(g, .016, C.metalL, q[PN][0], 0, q[PN][1], 0), 'band'); } return T; },
  // three short prods stacked along the rail, prism crystals at their tips (the tri-core prism)
  tri: (g, s, C, acc) => { const T = {}; for (let k = 0; k < 3; k++) for (const d of [-1, 1]) { const p = prodPath(s, d, 0, 1, FORMS.long, s.P * (1 - k * .2), s.xp - k * .075); strip(g, p, pw(s, 1 - k * .15), .026, k ? C.metal : C.prod, k ? null : C.prodL); if (!k) T[d] = p[PN]; const c = cone(g, .016, .06, k === 1 ? acc : C.metalL, p[PN][0], 0, p[PN][1] + d * .02, 4, k === 1 ? GLOW : undefined); aim(c, [0, d]); } return T; },
  // a prod of feathered wings (the angel-wing ballista)
  wings: (g, s, C, acc) => { const T = {}; for (const d of [-1, 1]) { const p = prodPath(s, d); strip(g, p, pw(s, .8), .028, C.prod, C.prodL); T[d] = p[PN];
    for (let i = 0; i < (s.nf || 4); i++) { const q = p[2 + i * 2] || p[PN], f = flat(g, featherPts(.1, .28 + i * .05), .01, i % 2 ? C.prodL : C.metalL); f.position.set(q[0] + .01, 0, q[1]); f.rotation.y = d > 0 ? -.55 - i * .32 : PI + .55 + i * .32; } } return T; },
  // a long straight thick prod, banded (the siege bow)
  wide: (g, s, C) => { const T = {}; for (const d of [-1, 1]) { const p = prodPath(s, d); strip(g, p, pw(s, 1.2), .036, C.prod, C.prodL); T[d] = p[PN]; for (const f of [.3, .6]) { const q = p[Math.round(f * PN)]; px(box(g, s.w * 3.2, .05, .022, C.metalL, q[0], 0, q[1]), 'band'); } px(box(g, .05, .05, .04, C.metal, p[PN][0], 0, p[PN][1]), 'plate'); } return T; },
  // pincers: the limbs reach forward, then hook back (the folding scorpion)
  claw: (g, s, C) => { const T = {}; const f = (u, sp) => sp.B * .9 * sin(PI * u * .9) - sp.B * u * u * 1.2; for (const d of [-1, 1]) { const p = prodPath(s, d, 0, 1, f); strip(g, p, pw(s, 1.1), .03, C.prod, C.prodL); T[d] = p[PN];
    const h = [[p[PN][0], p[PN][1]], [p[PN][0] + .08, p[PN][1] + d * .02], [p[PN][0] + .12, p[PN][1] - d * .05], [p[PN][0] + .05, p[PN][1] - d * .01]]; px(flat(g, d > 0 ? h : h.slice().reverse(), .024, C.metalL), 'edge'); } return T; },
  // a prod hung from a windmill's geared hub at the rail's nose
  gear: (g, s, C, acc) => { const T = PRODS.arc(g, s, C); const r = s.hub || .085, n = s.teeth || 10; px(tcyl(g, r, r, .032, C.metal, s.xp + .01, 0, 0, 14), 'plate'); px(noOL(tcyl(g, r * .55, r * .55, .04, C.metalL, s.xp + .01, 0, 0, 10)), 'core');
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; px(box(g, .03, .03, .03, C.metal, s.xp + .01 + cos(a) * r, 0, sin(a) * r), 'plate').rotation.y = -a; }
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4, q = [[0, -.012], [r * 2.1, -.03], [r * 2.2, .03], [0, .012]].map(([x, z]) => [s.xp + .01 + cos(a) * x - sin(a) * z, sin(a) * x + cos(a) * z]); if (s.sails) px(flat(g, q, .014, C.prodL), 'plate'); }
    return T; },
};
// what sits on the crossbow (ext), and the small marks (det)
const EXTRAS = {
  crank: (g, s, C) => { const x = s.b + .07; const w = M(g, torusGeo(.045, .01), C.metal, x, 0, .05); w.rotation.x = 0; w.castShadow = true; seg(g, [x, 0, .05], [x - .07, 0, .1], .01, .01, C.metalL, 4); px(ball(g, .016, C.wrap, x - .07, 0, .1, 0), 'band'); },
  magazine: (g, s, C) => { px(box(g, .2, .05, .085, C.wood, -.02, 0, RAIL + .05), 'wood'); for (let i = 0; i < 3; i++) noOL(box(g, .012, .012, .05, C.metalL, -.08 + i * .06, 0, RAIL + .1)); px(box(g, .22, .055, .015, C.metal, -.02, 0, RAIL + .095), 'band'); },
  stirrup: (g, s, C) => { const t = M(g, torusGeo(.05, .011), C.metal, s.n + .05, 0, 0); t.castShadow = true; },
  sight: (g, s, C, acc) => { seg(g, [-.05, 0, RAIL], [-.05, 0, RAIL + .07], .009, .007, C.metalL, 4); px(ball(g, .014, C.metal, -.05, 0, RAIL + .075, 0), 'band'); },
  rails2: (g, s, C) => { px(flat(g, ribbon([[s.n + .02, RAIL + .045], [s.latch - .02, RAIL + .045]], [.012, .012]), .03, C.metalL), 'edge'); for (const x of [s.n - .02, s.latch + .02]) seg(g, [x, 0, RAIL], [x, 0, RAIL + .045], .008, .008, C.metal, 4); },
  spikes: (g, s, C) => { for (let i = 0; i < 3; i++) { const c = cone(g, .016, .06, C.metalL, s.b + .1 + i * .1, 0, -.06 - (i === 1 ? .02 : 0), 4); aim(c, [0, -1]); } },
  winch: (g, s, C) => { for (const z of [-.04, .04]) { const t = M(g, torusGeo(.04, .011), C.metal, s.b + .12, 0, z * 2.4); t.castShadow = true; } seg(g, [s.b + .12, 0, -.1], [s.b + .12, 0, .1], .012, .012, C.metalL, 4); },
  mask: (g, s, C, acc) => { const pts = [[0, -.07], [.06, -.05], [.075, .02], [.04, .08], [0, .09], [-.04, .08], [-.075, .02], [-.06, -.05]].map(([x, z]) => [s.b + .14 + x, z * .9 - .03]); px(flat(g, pts, .06, C.metalL), 'plate'); px(noOL(box(g, .05, .07, .012, '#0a0a0e', s.b + .14, 0, -.02)), 'core'); for (const k of [-1, 1]) glowBall(g, .01, acc, s.b + .14 + k * .025, .035, 0); },
  tailfin: (g, s, C) => { for (const d of [-1, 1]) { const f = [[s.b + .05, d * .02], [s.b - .08, d * .12], [s.b - .03, d * .02]]; px(flat(g, d > 0 ? f : f.slice().reverse(), .02, C.metalL), 'plate'); } },
  halo: (g, s, C, acc) => { for (const r of [.1, .15]) { const t = noOL(M(g, torusGeo(r, .007), acc, s.xp + .01, 0, 0, GLOW)); t.rotation.x = HP; } },
  blades: (g, s, C) => { const f = [[s.n, RAIL], [s.n + .14, .0], [s.n, -.035]]; px(flat(g, f, .02, C.metalL), 'edge'); },
};
const DETAILS = {
  hammer: (g, s, C) => { for (let i = 0; i < 3; i++) px(box(g, .03, .058, .07, C.metalL, s.b + .14 + i * .12, 0, -.02), 'band'); },
  chipped: (g, s, C) => { const f = [[s.xp - .05, -.06], [s.xp - .02, -.075], [s.xp + .02, -.06], [s.xp + .03, .05], [s.xp, .07], [s.xp - .03, .04], [s.xp - .05, .055]]; px(flat(g, f, .06, C.metal), 'plate'); },
  scallop: (g, s, C) => { for (let i = 0; i < 4; i++) px(ball(g, .022, C.metalL, s.b + .16 + i * .09, 0, -.045, 0), 'band').scale.set(1, 1, .6); },
  fractures: (g, s, C, acc) => { for (let i = 0; i < 3; i++) { const x = s.b + .12 + i * .14; seg(g, [x, .03, -.04], [x + .06, .03, .0], .005, .004, acc, 3, GLOW); } },
  teeth: (g, s, C, acc, T) => { for (const d of [-1, 1]) for (let i = 1; i < 4; i++) { const p = prodPath(s, d)[i * 2]; const c = cone(g, .012, .045, C.metalL, p[0] + .03, 0, p[1], 4); aim(c, [1, d * .3]); } },
  flutes: (g, s, C) => { for (let i = 0; i < 4; i++) noOL(box(g, .008, .06, .05, C.metalL, s.b + .1 + i * .05, 0, -.02)); },
  triangle: (g, s, C, acc) => { const f = [[-.06, RAIL + .06], [.06, RAIL + .06], [0, RAIL + .14]]; px(flat(g, f, .02, C.metalL), 'plate'); glowBall(g, .012, acc, 0, 0, RAIL + .09); },
  thorn: (g, s, C) => { chain(g, [[s.xp - .04, 0, -.03], [s.xp - .1, 0, -.1], [s.xp - .06, 0, -.17]], .014, .004, C.metalL, 4); },
  voids: (g, s, C) => { for (let i = 0; i < 3; i++) px(noOL(tcyl(g, .018, .018, .062, '#06040a', s.b + .14 + i * .1, 0, -.025, 8)), 'core'); },
  spiral: (g, s, C) => { const t = M(g, torusGeo(.035, .009, PI * 1.6), C.metalL, s.b + .1, 0, -.02); t.castShadow = true; for (let i = 0; i < 3; i++) px(ball(g, .012, '#fff8f0', s.b + .2 + i * .08, .03, -.01, 0), 'band'); },
  orbits: (g, s, C, acc) => { for (let i = 0; i < 3; i++) { const t = noOL(M(g, torusGeo(.05 + i * .012, .006), i === 1 ? acc : C.metalL, -.08 - i * .07, 0, 0, i === 1 ? GLOW : undefined)); t.rotation.y = HP; } },
  facets: (g, s, C) => { for (let i = 0; i < 3; i++) { const x = s.b + .1 + i * .11, f = [[x, -.03], [x + .08, -.07 - i * .01], [x + .06, -.01]]; px(flat(g, f, .062, i % 2 ? C.metalL : C.metal), 'plate'); } },
  veins: (g, s, C, acc) => { chain(g, [[s.b + .05, .032, -.06], [s.b + .2, .032, -.03], [s.b + .35, .032, -.04], [s.n - .05, .032, -.01]], .005, .005, acc, 3, GLOW); },
  helix: (g, s, C, acc) => { for (let i = 0; i < 12; i++) { const x = s.b + .04 + i * (s.n - s.b - .08) / 11, a = i * 1.1; ball(g, .011, i % 3 ? C.metalL : acc, x, sin(a) * .03, -.02 + cos(a) * .035, 0); } },
  runes: (g, s, C, acc) => { for (const r of [.05, .08, .11]) { const t = noOL(M(g, torusGeo(r, .006), r === .08 ? acc : C.metalL, s.xp + .01, 0, 0, r === .08 ? GLOW : undefined)); t.rotation.x = HP; } },
};

export function xbowW(g, s) {
  const C = s.pal, acc = s.acc || ACC.gold, gr = grade();
  // the stock (side profile) and its lighter core, the rail on top from the nut to the nose, the trigger under it
  const prof = (STOCKS[s.stock] || STOCKS.rifle)(g, s, C, acc);
  px(flat(g, prof, s.t || .05, C.wood), 'wood');
  px(noOL(flat(g, prof.map(([x, z]) => [x * .9 + (s.n + s.b) * .05, z * .55 - .004]), (s.t || .05) + .012, C.woodL)), 'core');
  px(flat(g, ribbon([[s.n + .03, RAIL - .006], [s.latch - .05, RAIL - .006]], [.008, .008]), .03, C.metal), 'edge'); // (the rail)
  px(box(g, .03, .045, .03, C.metalL, s.latch, 0, RAIL + .006), 'band'); // (the nut)
  seg(g, [s.latch - .06, 0, -.03], [s.latch - .1, 0, -.12], .011, .008, C.metalL, 4); // (the trigger lever)
  px(tcyl(g, .03, .03, .1, C.wrap, 0, 0, -.01, 7), 'grip').rotation.set(0, 0, HP); // (the fore-grip wrap round the stock)
  const T = (PRODS[s.prod] || PRODS.arc)(g, s, C, acc);
  for (const k of s.ext || []) EXTRAS[k]?.(g, s, C, acc);
  for (const k of s.det || []) DETAILS[k]?.(g, s, C, acc, T);
  stringOf(g, [T[-1][0], 0, T[-1][1]], [T[1][0], 0, T[1][1]], C.string || '#efe8d6', { nz: RAIL, latch: s.latch, bolt: .55, rail: .012, r: .012, arrow: { shaft: C.metal, head: C.metalL, fl: C.prodL } });
  if (gr >= 1) gem(g, s.xp - .03, .03, -.03, .014, acc, C.metal);
  if (gr >= 2) { motes(g, 5, .07, -s.P * .8, s.P * .8, acc); for (const d of [-1, 1]) glowBall(g, .014, acc, T[d][0], 0, T[d][1]); }
}

// ------------------------------------------------------------------ palettes (wood, woodL, metal, metalL, prod, prodL, string, wrap)
const pl = (wood, woodL, metal, metalL, prod, prodL, string = '#efe8d6', wrap = '#3a2618') => ({ wood, woodL, metal, metalL, prod, prodL, string, wrap });
const PAL = {
  bronze: pl('#6e4a2c', '#8f6a42', '#8a5a24', '#f4cc7c', '#c08436', '#f4cc7c'),
  wroughtIron: pl('#3a2a20', '#5a4232', '#2c2a30', '#8a8e98', '#3a3a40', '#6a6a72', '#d8d0c0', '#14100c'),
  shellSteel: pl('#5a4a6a', '#7a6a8a', '#8a84a8', '#f2eef8', '#b8b4cc', '#f2eef8', '#fff4ff', '#2a2036'),
  obsidianIron: pl('#1a1820', '#2e2a36', '#141018', '#8a7aa0', '#26222e', '#5a4a6a', '#e8e0f0', '#08060c'),
  frostQuartz: pl('#2a3a4a', '#3a5266', '#6aa0c0', '#e8f8ff', '#9ad8f0', '#f0fbff', '#f0fbff', '#18242e'),
  marbleSilver: pl('#d6dce6', '#eeeae2', '#9aa6b8', '#ffffff', '#cfd6e0', '#ffffff', '#ffffff', '#1e2a44'),
  sapphire: pl('#1a2a5a', '#2a4080', '#c08436', '#f4cc7c', '#2a5ab0', '#7ab0ff', '#e8f0ff', '#0e1630'),
  olivewood: pl('#6a5a2a', '#8a7a3a', '#a8781e', '#ffe490', '#7a6a32', '#c8b060', '#f0e8d0', '#3a2a14'),
  orchid: pl('#1a1020', '#2a1a34', '#3a2a4a', '#c8a0e8', '#2a1838', '#7a4aa0', '#f0e0ff', '#0a060e'),
  pearl: pl('#d8d0d8', '#f4eef2', '#b8a8b8', '#fff8f8', '#e8dce4', '#ffffff', '#ffffff', '#5a4a5a'),
  iridium: pl('#2a2e3a', '#3e4454', '#6a7488', '#e8eef8', '#4a5468', '#c8d4e8', '#f4f8ff', '#14161c'),
  underworld: pl('#141a18', '#22302a', '#2a3a34', '#8ac8a8', '#1e2a26', '#4a7a64', '#c8f0dc', '#080c0a'),
  celestial: pl('#c8d4e8', '#eef2fa', '#e8b840', '#ffe490', '#dfe8f4', '#ffffff', '#ffffff', '#3a4a6a'),
  amberwood: pl('#2a1a0e', '#4a3016', '#a8781e', '#ffd84a', '#3a2410', '#8a5a1e', '#ffe8c0', '#140a04'),
  adamas: pl('#2a1a2a', '#4a2a3a', '#8a6a3a', '#ffcc70', '#3a2234', '#a8506a', '#ffe0e8', '#140a12'),
  starglass: pl('#1a2a5a', '#3a5aa0', '#cfe4ff', '#ffffff', '#4a7ad8', '#cfe4ff', '#ffffff', '#0e1630'),
};
const P_ = (k, over = {}) => ({ ...PAL[k], ...over });

export const SPECS = {
  // compact hand crank crossbow; river-forged bronze; terraced hammer marks; cyan
  'WPN-0082': { kind: 'crossbow', stock: 'pistol', n: .2, b: -.32, latch: -.1, prod: 'arc', form: 'long', xp: .15, P: .39, B: .12, w: .027, ext: ['crank'], det: ['hammer'], pal: P_('bronze'), acc: ACC.cyan },
  // split-limb repeating crossbow; blackened wrought iron; scarred chipped crossguard; red
  'WPN-0084': { kind: 'crossbow', stock: 'rifle', n: .24, b: -.46, latch: -.12, prod: 'double', form: 'recurve', rc: .04, xp: .18, P: .46, B: .17, w: .027, ext: ['magazine'], det: ['chipped'], pal: P_('wroughtIron'), acc: ACC.red },
  // tri-core prism crossbow; shell-laminated steel; scalloped reef-cut edges; gold
  'WPN-0086': { kind: 'crossbow', stock: 'rifle', n: .3, b: -.44, latch: -.12, prod: 'tri', form: 'long', xp: .26, P: .43, B: .15, w: .025, ext: ['sight'], det: ['scallop'], pal: P_('shellSteel'), acc: ACC.gold },
  // heavy twin-rail arbalest; obsidian-veined iron; jagged basalt fractures; teal
  'WPN-0088': { kind: 'crossbow', stock: 'frame', n: .22, b: -.5, latch: -.14, prod: 'arc', form: 'deep', xp: .17, P: .52, B: .2, w: .037, t: .06, ext: ['rails2', 'stirrup'], det: ['fractures'], pal: P_('obsidianIron'), acc: ACC.teal },
  // windmill gear crossbow; frost quartz alloy; forked crystalline teeth; amber
  'WPN-0090': { kind: 'crossbow', stock: 'rifle', n: .22, b: -.42, latch: -.12, prod: 'gear', form: 'long', xp: .16, P: .43, B: .14, w: .025, hub: .07, teeth: 8, ext: ['crank'], det: ['teeth'], pal: P_('frostQuartz'), acc: ACC.amber },
  // angel wing ballista; marble-inlaid silver; Olympian column flute accents; cyan
  'WPN-0092': { kind: 'crossbow', stock: 'heavy', n: .26, b: -.46, latch: -.13, prod: 'wings', form: 'recurve', rc: .04, xp: .2, P: .49, B: .2, w: .03, nf: 3, ext: ['stirrup'], det: ['flutes'], pal: P_('marbleSilver'), acc: ACC.cyan },
  // wide bronze siege crossbow; sapphire-fused alloy; floating triangular inset; red
  'WPN-0094': { kind: 'crossbow', stock: 'heavy', n: .2, b: -.5, latch: -.14, prod: 'wide', form: 'long', xp: .15, P: .67, B: .1, w: .033, t: .06, ext: ['winch'], det: ['triangle'], pal: P_('sapphire'), acc: ACC.red },
  // folding scorpion crossbow; olivewood and celestial brass; an asymmetrical laurel thorn; gold
  'WPN-0096': { kind: 'crossbow', stock: 'tail', n: .22, b: -.36, latch: -.1, prod: 'claw', form: 'long', xp: .16, P: .41, B: .2, w: .03, det: ['thorn'], pal: P_('olivewood'), acc: ACC.gold },
  // compact hand crank crossbow (the second): blades at the nose, a spiked belly; orchid-black crystal; three negative-space voids; teal
  'WPN-0098': { kind: 'crossbow', stock: 'pistol', n: .24, b: -.3, latch: -.1, prod: 'arc', form: 'recurve', rc: .05, xp: .16, P: .48, B: .17, w: .03, ext: ['crank', 'blades', 'spikes'], det: ['voids'], pal: P_('orchid'), acc: ACC.teal },
  // split-limb repeating crossbow (the second): the magazine and two prods, a sight; tidepearl; shell spiral and pearl pins; amber
  'WPN-0100': { kind: 'crossbow', stock: 'rifle', n: .28, b: -.44, latch: -.12, prod: 'double', form: 'deep', xp: .22, P: .52, B: .22, w: .03, ext: ['magazine', 'stirrup'], det: ['spiral'], pal: P_('pearl'), acc: ACC.amber },
  // tri-core prism crossbow (the second): longer prods, orbit rings on the rail; starshard iridium; three concentric orbital rings; cyan
  'WPN-0102': { kind: 'crossbow', stock: 'frame', n: .32, b: -.42, latch: -.12, prod: 'tri', form: 'recurve', rc: .04, xp: .28, P: .55, B: .17, w: .027, ext: ['blades'], det: ['orbits'], pal: P_('iridium'), acc: ACC.cyan },
  // heavy twin-rail arbalest (the second): a death-mask at the butt; underworld glass; a broken death-mask crest; red
  'WPN-0104': { kind: 'crossbow', stock: 'heavy', n: .24, b: -.52, latch: -.15, prod: 'arc', form: 'recurve', rc: .05, xp: .19, P: .58, B: .24, w: .037, t: .06, ext: ['rails2', 'mask', 'spikes'], det: [], pal: P_('underworld'), acc: ACC.red },
  // windmill gear crossbow (the second): sails on the hub; diamond-edged celestial steel; split mirror facets; gold
  'WPN-0106': { kind: 'crossbow', stock: 'heavy', n: .24, b: -.46, latch: -.13, prod: 'gear', form: 'recurve', rc: .04, xp: .18, P: .55, B: .17, w: .03, hub: .09, teeth: 12, sails: true, ext: ['winch'], det: ['facets'], pal: P_('celestial'), acc: ACC.gold },
  // angel wing ballista (the second): great wings, a halo; void amberwood; suspended gold veins; teal
  'WPN-0108': { kind: 'crossbow', stock: 'rifle', n: .3, b: -.48, latch: -.13, prod: 'wings', form: 'deep', xp: .24, P: .61, B: .26, w: .033, nf: 5, ext: ['halo', 'tailfin'], det: ['veins'], pal: P_('amberwood'), acc: ACC.teal },
  // wide bronze siege crossbow (the second): the widest prod, a winch and blades; chaos-veined adamas; a serpentine helix spine; amber
  'WPN-0110': { kind: 'crossbow', stock: 'frame', n: .24, b: -.52, latch: -.15, prod: 'wide', form: 'recurve', rc: .03, xp: .18, P: .75, B: .15, w: .035, t: .06, ext: ['winch', 'blades'], det: ['helix'], pal: P_('adamas'), acc: ACC.amber },
  // folding scorpion crossbow (the second): the tail raised, the pincers wide, rune rings at the hub; Aetherion star-forged glass; cyan
  'WPN-0112': { kind: 'crossbow', stock: 'tail', n: .28, b: -.42, latch: -.12, prod: 'claw', form: 'long', xp: .2, P: .55, B: .27, w: .033, ext: ['halo'], det: ['runes'], pal: P_('starglass'), acc: ACC.cyan },
};
for (const s of Object.values(SPECS)) Object.assign(s, { blade: 'xb:' + s.prod + ':' + s.form, guard: s.stock, pommel: (s.ext || [])[0] || 'none', L: s.n - s.b, curve: s.B, gw: s.xp, edge: (s.ext || []).slice(1).join('+') || 'plain' });

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => xbowW(g, s)]));
