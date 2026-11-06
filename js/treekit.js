// The tree kit (Roy 06.11: "invest more in the trees, there need to be more trees. In more sizes, more kinds, more
// impressive, more detailed"). New Greek species built from the same parts as the wild's trees (chunks.js: layered leaf
// clumps, bark tubes with knuckles, root flares, the vegetation shader's leaf flecks and bark grooves), two shapes each:
//   sapling        SAPLING (~1.6 m): a young broadleaf whip (v0) or a young cypress spire (v1); walk-through like a bush
//   fig            SMALL   (~3.6 m): pale smooth stems splaying from the foot, a broad low crown of big bright leaves, figs
//   laurel         MEDIUM  (~4.6 m): the bay laurel, several stems under a dense dark glossy egg-shaped crown (v1 berries)
//   twisted        MEDIUM  (~4.5 m): a dead tree, its bleached trunk wrung into a spiral (v0), or a lightning-split snag
//                  with a charred heart and one living limb (v1)
//   holmoak        LARGE   (~6.5 m): the evergreen holm oak of the hills, a thick dark trunk under a dense dark dome; v1 is
//                  wind-sheared, leaning off the slope
//   poplar         TALL    (~11 m): the Lombardy poplar of roadsides and river banks, a narrow column of leaf masses (v0),
//                  or the white poplar, wider, silver-green on a pale trunk (v1)
//   ancientolive   LANDMARK (~8 m tall, ~11 m wide): a thousand-year olive, five wrung stems round a hollow you could
//                  crawl into, a vast silver crown; v1 one massive split, leaning bole
//   ancientcypress LANDMARK (~21 m): a giant cypress on a buttressed trunk (v0), or a twin-leadered one (v1)
// The poplar and the two landmarks keep each vertex's height on the standing tree (attribute aY, chunks.js mergeY) so
// they bend as a whole with the tall trees' gentler wind (tallMaterial); the rest sway as the small trees do.
// The builders get the part makers from chunks.js (H) so this file imports nothing of the game: chunks.js calls
// treeKitGeometry(H) once, in the page and in the chunk worker alike. Reuse elsewhere (towns, the master-village mockups):
// chunks.js vegKit() hands out every shape (these included), its materials and the collider radii, and citykit.js
// buildTrees(g, [{k: 'fig', x, z, s}, ...]) plants any of them instanced, colliders and all.
import * as THREE from './three.module.min.js';

// the catalogue: size class, rough height (m at scale 1), collider radius (0: walk through), where they grow
export const TREE_KIT = {
  sapling: { size: 'sapling', h: 1.7, solid: 0, ay: false },
  fig: { size: 'small', h: 3.6, solid: .32, ay: false },
  laurel: { size: 'medium', h: 4.6, solid: .3, ay: false },
  twisted: { size: 'medium', h: 4.5, solid: .3, ay: false },
  holmoak: { size: 'large', h: 6.5, solid: .5, ay: false },
  poplar: { size: 'tall', h: 11, solid: .38, ay: true },
  ancientolive: { size: 'landmark', h: 8, solid: 1.5, ay: true },
  ancientcypress: { size: 'landmark', h: 21, solid: .95, ay: true },
};

export function treeKitGeometry(H) {
  const { T, part, limb, leaf, clump, trunk, roots, merge, mergeY, ico, octa, deg, K_LEAF, K_BARK } = H;

  // ---------------------------------------------------------------- sapling
  function saplingG(v) {
    const R = T.mulberry(1201 + v * 17), P = [], bark = '#6a5440';
    if (!v) {
      trunk(P, [[0, 0, 0], [.05, .8, .02], [-.04, 1.45, .04]], [.06, .045, .03], bark, 4);
      const C = ['#2f5228', '#467032', '#63923f', '#93bd58'], band = [.7, 1.9];
      for (const [x, y, z, r] of [[.28, 1.05, .1, .3], [-.25, 1.25, -.12, .28], [.05, 1.6, .02, .34]]) {
        P.push(limb([x * .15, y - .35, z * .15], [x * .85, y, z * .85], .025, .012, bark, 3));
        clump(P, x, y, z, r, C, band, R, { d: 0, fleck: false });
      }
    } else {
      P.push(limb([0, 0, 0], [0, .35, 0], .06, .045, '#5b4632', 4));
      const band = [.2, 1.9], C = ['#22422a', '#2c5034', '#36603c', '#447048'];
      for (let i = 0; i < 4; i++) P.push(leaf(.34 - i * .06, 0, C[i], { y: .55 + i * .38, sy: 1.6, ry: i * 1.3, band }));
      P.push(leaf(.09, 0, '#5f8f58', { y: 1.95, sy: 1.8, band }));
    }
    return merge(P);
  }

  // ---------------------------------------------------------------- fig
  const FIGC = [['#2a4a1c', '#447028', '#62933a', '#94c058'], ['#28461d', '#3e6927', '#5a8b36', '#88b650']];
  function figG(v) {
    const R = T.mulberry(1301 + v * 29), P = [], bark = '#948e7e', bark2 = '#aba595', band = [1.3, 3.7, .5], n = v ? 4 : 3, W = v ? 1.35 : 1.1;
    // smooth pale stems splaying out of one foot, each forking at its end
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28 + R() * .5, L = v ? .95 : .75, e = [Math.cos(a) * L, 1.7 + R() * .35, Math.sin(a) * L];
      trunk(P, [[Math.cos(a) * .08, 0, Math.sin(a) * .08], [Math.cos(a) * L * .45, .95, Math.sin(a) * L * .45], e], [.13, .095, .065], i % 2 ? bark : bark2, 5, 1.15);
      for (const sd of [-.6, .6]) { const [x, z] = deg(a + sd, .55); P.push(limb(e, [e[0] + x, e[1] + .45, e[2] + z], .05, .02, bark2, 3)); }
    }
    P.push(part(ico(.2, 0), bark, { y: .1, sy: .5, sx: 1.4, sz: 1.4, lump: .4, shade: .6, k: K_BARK }));
    roots(P, 4, .1, .45, bark, R);
    // a broad low crown of big lobes, the big leaves' bright tops catching the light
    for (let i = 0; i < n + 2; i++) { const a = i / (n + 2) * 6.28 + R() * .4, [x, z] = deg(a, W * (.85 + R() * .2)); clump(P, x, 2.3 + R() * .3, z, .72 + R() * .12, FIGC[i % 2], band, R, { d: 0, fleck: i % 2 === 0 }); }
    clump(P, (R() - .5) * .3, 3.0, (R() - .5) * .3, .82, FIGC[0], band, R, { d: 0 });
    // the figs, purple-green, hanging under the crown's rim
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + R() * .4, r = W * (.7 + R() * .4); P.push(part(octa(.075), i % 3 ? '#5c3352' : '#7a8a3e', { x: Math.cos(a) * r, y: 1.95 + R() * .45, z: Math.sin(a) * r, sy: 1.3 })); }
    return merge(P);
  }

  // ---------------------------------------------------------------- laurel
  const LAURC = [['#172e18', '#264622', '#386030', '#5c8a40'], ['#192f1a', '#2a4c26', '#3d6634', '#629046']];
  function laurelG(v) {
    const R = T.mulberry(1401 + v * 31), P = [], bark = '#54463a', band = [.9, 4.7, .35];
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + R() * .4, [x, z] = deg(a, .32); trunk(P, [[x * .2, 0, z * .2], [x * .7, .7, z * .7], [x, 1.3, z]], [.09, .07, .05], bark, 4); }
    roots(P, 3, .08, .35, bark, R);
    // an egg-shaped crown in rings of dense dark glossy clumps, narrowing to a rounded point
    const rings = v ? [[1.25, .9, .95, 4], [2.1, .95, .9, 4], [2.95, .7, .72, 3], [3.6, .35, .55, 2]] : [[1.35, .7, .8, 3], [2.15, .8, .82, 4], [3.0, .62, .7, 3], [3.75, .32, .52, 2]];
    rings.forEach(([y, rad, r, k], j) => { for (let i = 0; i < k; i++) { const [x, z] = deg(i / k * 6.28 + j * .8 + R() * .3, rad); clump(P, x, y, z, r + R() * .08, LAURC[(i + j) % 2], band, R, { d: j ? 1 : 0, fleck: (i + j) % 2 === 0 }); } });
    P.push(leaf(.4, 0, LAURC[1][2], { y: 4.25, sy: .9, band }));
    if (v) for (let i = 0; i < 12; i++) { const a = i * 2.4 + R() * .3, y = 1.4 + R() * 2.2, r = .95 - (y - 1.4) * .2; P.push(part(octa(.06), '#2a2030', { x: Math.cos(a) * r, y, z: Math.sin(a) * r })); } // black berries
    return merge(P);
  }

  // ---------------------------------------------------------------- twisted (dead)
  function twistedG(v) {
    const R = T.mulberry(1501 + v * 37), P = [], bark = '#9a9182', bark2 = '#786f63';
    if (!v) {
      // the trunk wrung into a spiral, knotted at every turn
      const pts = [], rs = [];
      for (let i = 0; i < 7; i++) { const t = i / 6, a = i * 1.05; pts.push([Math.cos(a) * .22 * (1 - t * .3), t * 3.6, Math.sin(a) * .22 * (1 - t * .3)]); rs.push(.26 - t * .2); }
      trunk(P, pts, rs, bark, 6, 1.25);
      roots(P, 6, .16, .75, bark2, R, 4);
      // gnarled limbs spiralling up it, each forking twice, the tips snapped
      for (let i = 0; i < 5; i++) {
        const p0 = pts[2 + Math.min(4, i)], a = i * 2.3 + R() * .5, L = .8 + R() * .5, [x, z] = deg(a, L), e = [p0[0] + x, p0[1] + .4 + R() * .5, p0[2] + z];
        P.push(limb(p0, e, .09 - i * .01, .04, i % 2 ? bark2 : bark, 4));
        P.push(part(ico(.06, 0), bark, { x: e[0], y: e[1], z: e[2], lump: .5, k: K_BARK }));
        for (const sd of [-.7, .5]) { const [x2, z2] = deg(a + sd, .45 + R() * .2), f = [e[0] + x2, e[1] + .3 + R() * .3, e[2] + z2]; P.push(limb(e, f, .035, .012, bark, 3)); if (R() < .5) { const [x3, z3] = deg(a + sd * 2, .25); P.push(limb(f, [f[0] + x3, f[1] + .22, f[2] + z3], .014, .006, bark, 3)); } }
      }
    } else {
      // the lightning-split snag: two halves pulling apart above a charred heart, one living limb
      trunk(P, [[0, 0, 0], [.04, 1.1, 0], [0, 1.8, .02]], [.42, .36, .32], bark2, 7, 1.15);
      roots(P, 5, .2, .9, bark2, R, 4);
      trunk(P, [[-.1, 1.7, 0], [-.42, 2.7, .08], [-.5, 3.3, .02]], [.2, .13, .05], bark, 5, 1.2);
      trunk(P, [[.12, 1.7, 0], [.36, 2.3, -.06], [.42, 2.65, -.02]], [.18, .12, .05], bark, 5, 1.2);
      P.push(part(new THREE.SphereGeometry(.24, 6, 5), '#17110d', { x: 0, y: 1.75, z: .16, sx: .7, sy: 1.6, sz: .5, k: K_BARK })); // the burnt heart
      P.push(part(new THREE.SphereGeometry(.15, 5, 4), '#241812', { x: -.14, y: 1.1, z: .3, sx: .6, sy: 1.8, sz: .4, k: K_BARK }));
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + .3, [x, z] = deg(a, .6); P.push(limb([-.4, 2.5 + i * .2, .05], [-.4 + x, 2.9 + i * .3, .05 + z], .05, .015, bark, 3)); }
      // the one limb still alive, with a few olive-grey tufts
      const e = [1.25, 2.6, .35]; P.push(limb([.3, 2.1, -.05], e, .09, .04, bark2, 4));
      const C = ['#3a4a30', '#55684a', '#728a60', '#97ac82'];
      for (let i = 0; i < 3; i++) P.push(leaf(.32 - i * .05, 0, C[i], { x: e[0] + (i - 1) * .3, y: e[1] + .15 + i * .1, z: e[2] + (R() - .5) * .3, sy: .65, band: [2.2, 3.1] }));
    }
    return merge(P);
  }

  // ---------------------------------------------------------------- holm oak
  const HOLMC = [['#17261a', '#253d28', '#365436', '#567352'], ['#192a1b', '#29422b', '#3b5a3a', '#5c7a56'], ['#15241a', '#223a27', '#334f35', '#516e4f']];
  function holmoakG(v) {
    const R = T.mulberry(1601 + v * 41), P = [], bark = '#3e3630', bark2 = '#2e2824', band = [2.4, 6.6, .4], sh = v ? .5 : 0; // sh: the wind's shear (v1)
    const top = [sh * 1.6, 2.0, .05];
    trunk(P, [[0, 0, 0], [sh * .4 + .08, 1.0, -.04], top], [.34, .27, .22], bark, 7, 1.1);
    roots(P, 5, .15, .75, bark2, R, 4);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + .4, [x, z] = deg(a, 1.1); P.push(limb(top, [top[0] + x + sh, 3.3, top[2] + z], .15, .06, bark, 5)); }
    const at = (y) => sh * (y - .5) * .9; // the crown pushed off downwind the higher it grows
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + R() * .3, [x, z] = deg(a, 1.55 + R() * .15); clump(P, at(3.2) + x, 3.15 + R() * .3 - (v && x < 0 ? .4 : 0), z, 1.0 + R() * .1, HOLMC[i % 3], band, R, { fleck: i % 2 === 0 }); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + .6, [x, z] = deg(a, .95); clump(P, at(4.3) + x, 4.3 + R() * .2, z, .95, HOLMC[(i + 1) % 3], band, R, { fleck: i % 2 === 1 }); }
    clump(P, at(5.2), 5.15, 0, .9, HOLMC[0], band, R);
    for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + 1, 1.1); P.push(leaf(.9, 1, HOLMC[i][0], { x: at(2.6) + x, y: 2.65, z, sy: .55, band })); } // the shadowed skirt
    return merge(P);
  }

  // ---------------------------------------------------------------- poplar (tall material)
  function poplarG(v) {
    const R = T.mulberry(1701 + v * 43), P = [], H = v ? 9.6 : 11.2, band = [1.5, H, .45];
    const bark = v ? '#c4c0b0' : '#7d7466', C = v ? [['#3c5040', '#5a7458', '#7f9a7a', '#b8cbb0'], ['#3e5242', '#5e785c', '#86a080', '#c4d4bc']] : [['#26401e', '#3c602a', '#5a843a', '#8fb556'], ['#28421f', '#41662d', '#618c3e', '#9cc060']];
    trunk(P, [[0, 0, 0], [.03, H * .4, 0], [0, H - 1.2, .02]], [.26, .17, .07], bark, 6);
    roots(P, 4, .12, .55, bark, R);
    if (v) for (let i = 0; i < 6; i++) P.push(part(ico(.07, 0), '#3a3630', { x: Math.cos(i * 2.4) * .2, y: .5 + i * .32, z: Math.sin(i * 2.4) * .2, sx: 1.5, sy: .5, k: K_BARK })); // the white bark's dark lenticels
    // the column: stacked lumpy masses, widest a third of the way up, tapering to a soft point
    const n = v ? 7 : 9, y0 = v ? 2.2 : 1.7, W = v ? 1.55 : 1.0;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), y = y0 + t * (H - y0 - .9), w = W * (v ? Math.sin(.35 + t * 2.5) : Math.sin(.6 + t * 2.3) * (1 - t * .45)) + .2;
      const CC = C[i % 2];
      P.push(leaf(w * .95, 1, CC[1], { y, sx: 1, sy: v ? 1.0 : 1.5, sz: 1, ry: i, band }));
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + i * 1.3 + R() * .4, [x, z] = deg(a, w * .62); P.push(leaf(w * .5, 0, k ? CC[2] : CC[0], { x, y: y + (R() - .4) * .5, z, sy: v ? .9 : 1.4, band })); }
      if (i % 2 === 0) { const [x, z] = deg(i * 2.4 + 1, w * .5); P.push(leaf(w * .26, 0, CC[3], { x: x * 1.2, y: y + .45, z: z * 1.2, sy: 1.1, band })); }
      if (i < n - 2 && i % 2 === 1) { const [x, z] = deg(i * 1.7, w * .7); P.push(limb([0, y - .6, 0], [x, y, z], .05, .02, bark, 3)); } // twigs showing between the masses
    }
    P.push(leaf(.3, 0, C[0][2], { y: H - .4, sy: 1.6, band }));
    return mergeY(P);
  }

  // ---------------------------------------------------------------- ancient olive (landmark, tall material)
  const AOC = ['#3f4f3a', '#586b4e', '#738866', '#9bae8a', '#4c5e44'];
  function ancientoliveG(v) {
    const R = T.mulberry(1801 + v * 47), P = [], bark = '#5b4d3e', bark2 = '#7a6a58', bark3 = '#463b30', band = [4.4, 8.4, .2];
    roots(P, 9, .5, 2.6, bark3, R, 5);
    P.push(part(ico(1.25, 1), bark, { y: .3, sy: .55, lump: .45, shade: .6, k: K_BARK })); // the swollen foot
    const tops = [];
    if (!v) {
      // five stems wrung round a hollow, leaning out from it, knotted all the way up
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * 6.28 + R() * .3, tw = .7 + R() * .3, L = 2.2 + R() * .8, pts = [];
        for (let k = 0; k < 5; k++) { const t = k / 4, aa = a + t * tw; pts.push([Math.cos(aa) * (.75 + t * L), t * (4.4 + R() * .6), Math.sin(aa) * (.75 + t * L)]); }
        trunk(P, pts, [.62, .5, .4, .3, .18], i % 2 ? bark : bark2, 7, 1.3); tops.push(pts[4]);
      }
      P.push(part(new THREE.SphereGeometry(.75, 8, 6), '#140e0a', { y: 1.1, sx: .9, sy: 1.5, sz: .9, k: K_BARK })); // the hollow
    } else {
      // one huge bole split down the middle and leaning, the halves twisting apart
      trunk(P, [[0, 0, 0], [.5, 1.4, .1], [1.0, 2.4, .05]], [1.15, .95, .8], bark, 9, 1.2);
      for (const [sd, c] of [[1, bark], [-1, bark2]]) { const pts = [[1.0, 2.3, .05], [1.3 + sd * .9, 3.4, sd * 1.1], [1.6 + sd * 2.0, 4.6, sd * 2.0], [1.4 + sd * 2.9, 5.2, sd * 2.5]]; trunk(P, pts, [.6, .45, .3, .16], c, 7, 1.3); tops.push(pts[3], pts[2]); }
      P.push(part(new THREE.SphereGeometry(.55, 7, 5), '#140e0a', { x: .9, y: 1.7, z: .5, sx: .6, sy: 1.6, sz: .5, k: K_BARK })); // the split's dark mouth
    }
    for (let i = 0; i < 6; i++) { const a = i * 2.3 + R(), y = .9 + i * .55; P.push(part(ico(.26 + R() * .14, 0), i % 2 ? bark3 : bark2, { x: Math.cos(a) * 1.0 + (v ? .5 : 0), y, z: Math.sin(a) * 1.0, lump: .6, shade: .6, k: K_BARK, sy: 1.3 })); } // burls
    // the vast silver crown: loose tufts over every stem's end and between them, pale caps, open enough to see the limbs
    for (const p of tops) {
      for (let k = 0; k < 2; k++) { const [x, z] = deg(R() * 6.28, .7 + R() * .6); P.push(limb(p, [p[0] + x, p[1] + .7 + R() * .4, p[2] + z], .14, .05, bark2, 4)); }
      for (let k = 0; k < 4; k++) { const [x, z] = deg(k * 1.57 + R(), .9 + R() * .7), r = 1.0 + R() * .4; P.push(leaf(r, 0, AOC[(k + (p[0] > 0 ? 1 : 0)) % 2 ? 1 : 4], { x: p[0] + x, y: p[1] + 1.0 + R() * .5, z: p[2] + z, sy: .55, ry: R() * 3, lump: .35, band })); if (k !== 1) P.push(leaf(r * .5, 0, AOC[2], { x: p[0] + x * .9, y: p[1] + 1.45 + R() * .3, z: p[2] + z * .9, sy: .6, band })); }
    }
    for (let i = 0; i < 6; i++) { const [x, z] = deg(i * 1.05 + .5, 1.9); P.push(leaf(1.45, 1, AOC[0], { x: x + (v ? 1.2 : 0), y: 5.5 + R() * .5, z, sy: .6, band })); } // shade masses at the heart
    for (let i = 0; i < 5; i++) { const [x, z] = deg(i * 1.26 + 1.1, 1.3); clump(P, x + (v ? 1.2 : 0), 6.7 + R() * .4, z, 1.05, [AOC[0], AOC[1], AOC[2], AOC[3]], band, R, { d: 0, fleck: i % 2 === 0, sy: .62 }); } // the crown's high dome
    for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + R(), 1.2 + R()); P.push(leaf(.4, 0, AOC[3], { x: x + (v ? 1.2 : 0), y: 7.2 + R() * .4, z, sy: .6, band })); }
    return mergeY(P);
  }

  // ---------------------------------------------------------------- ancient cypress (landmark, tall material)
  function spire(P, x, z, H, s, R, seed) {
    const band = [1.5, H];
    const prof = [[.05, .6], [.5, 1.5], [.66, 3.5], [.7, 6.5], [.64, 10], [.52, 13.5], [.36, 16.5], [.18, 18.8], [.03, 20]].map(([r, y]) => new THREE.Vector2(r * s, y * H / 20));
    P.push(part(new THREE.LatheGeometry(prof, 9), '#22422a', { x, z, lump: .28, flat: true, seed, shade: 1, band, k: K_LEAF }));
    const bulge = ['#284a30', '#305838', '#3a6440', '#467048'];
    const n = Math.round(H * 1.1);
    for (let i = 0; i < n; i++) {
      const t = i / n, y = 1.8 + t * (H - 3), w = s * (t < .3 ? .55 + t : .85 - (t - .3) * 1.05), a = i * 2.39 + seed + R() * .4;
      P.push(leaf((.55 + R() * .25) * Math.max(.35, w) * 1.1, 0, bulge[i % 4], { x: x + Math.cos(a) * w * .78, y, z: z + Math.sin(a) * w * .78, sy: 2.0, ry: R() * 3, band }));
    }
    P.push(leaf(.3 * s, 0, '#5f8f58', { x, y: H - .9, z, sy: 2, band }));
  }
  function ancientcypressG(v) {
    const R = T.mulberry(1901 + v * 53), P = [], bark = '#5b4632', bark2 = '#463526', H = v ? 19 : 21.5;
    trunk(P, [[0, 0, 0], [.05, 1.8, 0], [0, 3.2, .03]], [.85, .66, .5], bark, 9, 1.1);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + R() * .4, L = 1.5 + R() * .8; P.push(limb([Math.cos(a) * .3, 1.5, Math.sin(a) * .3], [Math.cos(a) * L, -.08, Math.sin(a) * L], .45, .1, i % 2 ? bark2 : bark, 4)); }
    for (let i = 0; i < 4; i++) { const a = i * 1.9 + R(); P.push(part(ico(.2 + R() * .08, 0), bark2, { x: Math.cos(a) * .62, y: .8 + i * .55, z: Math.sin(a) * .62, lump: .5, sy: 1.4, k: K_BARK })); }
    if (!v) spire(P, 0, 0, H, 2.9, R, 1);
    else { spire(P, -.7, .2, H, 2.5, R, 2); spire(P, 1.0, -.3, H * .8, 2.1, R, 5); }
    return mergeY(P);
  }

  return {
    sapling: saplingG(0), sapling2: saplingG(1), fig: figG(0), fig2: figG(1), laurel: laurelG(0), laurel2: laurelG(1),
    twisted: twistedG(0), twisted2: twistedG(1), holmoak: holmoakG(0), holmoak2: holmoakG(1), poplar: poplarG(0), poplar2: poplarG(1),
    ancientolive: ancientoliveG(0), ancientolive2: ancientoliveG(1), ancientcypress: ancientcypressG(0), ancientcypress2: ancientcypressG(1),
  };
}
