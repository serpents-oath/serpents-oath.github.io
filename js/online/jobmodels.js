// BETA ONLINE JOBS, phase 4 (Roy's jobs spec 6.1-6.5, 28.10): the models of the archer's, rogue's and mage's weapons and off
// hands, and the warrior's four new pieces. Built from the same kit as every catalog weapon (weapons.js KIT, gearkit.js), so
// they take the pixel-art dressing, the outline and the grade's glow like the rest; registered in BUILD / SHIELD_BUILD under
// the item's base id by registerJobModels() (online only: js/online/jobarms.js calls it, the campaign never does).
// Weapon space: grip at the origin, +z toward the tip, x across, y thickness (weapons.js). A bow lies along z, its belly to +x
// and its string on the -x side (the hand turns it so the string faces her). Off hands (arrows, charm, focus) are built in
// the rig bone's own space (OFF_MOUNTS says which bone and where), the shield pivots of makeShield undone first.
import { KIT, BUILD_CTX } from '../weapons.js';
import { gem, glowBall, motes } from '../gearkit.js';
import { OFF_MOUNTS } from '../models.js';

const { THREE, box, tcyl, ball, cone, pivot, rod, band, seg, chain, sym, noOL, px, blade, plate, arc, P, grip, crystal, glowPlate, featherPts, flat, torusGeo, M, mixHex, BUILD, SHIELD_BUILD, HP, PI } = KIT;
const R = () => (BUILD_CTX.item?.grade | 0); // 0 NORMAL, 1 EPIC, 2 LEGENDARY (the grade being built)
const GLOW = { basic: true, noShadow: true };
const haft = (g, z0, z1, r, c, r2 = r * .92) => px(rod(g, r, r2, z0, z1, c, 8), 'rod');

// ------------------------------------------------------------------------------------------- bows
// o: wood, wood2 (limb tips / horn), grip, string, len (half length), bend (how far the limbs sweep back), recurve, tips
// (nock colour), ornament ('horn' | 'gold' | 'silver' | 'sun' | 'moon' | 'stars' | 'venom' | 'titan' | 'eros' | 'serpent'), glow
export function bow(g, o) {
  const L = o.len ?? .62, B = o.bend ?? .17, rc = o.recurve ?? 0, n = 7;
  const limb = (s) => { const pts = []; for (let i = 0; i <= n; i++) { const u = i / n, z = s * (.06 + u * (L - .06)); let x = -B * u * u; if (rc) x += rc * Math.max(0, u - .72) * 3.2 * Math.max(0, u - .72) * 4; pts.push([x, 0, z]); } return pts; };
  for (const s of [-1, 1]) {
    const pts = limb(s);
    chain(g, pts, o.thick ?? .03, .016, o.wood, 6);
    const tip = pts[pts.length - 1];
    if (o.wood2) chain(g, pts.slice(-3), .022, .015, o.wood2, 5); // horn or metal tips
    px(ball(g, .02, o.tips || P.bronzeL, tip[0], 0, tip[2], 0), 'band'); // the nocks
    o.tipPt = o.tipPt || {}; o.tipPt[s] = tip;
  }
  // the riser: a thicker hand-shaped grip in the middle, wrapped
  px(rod(g, .036, .036, -.1, .1, o.grip || P.leather, 8), 'grip');
  for (const z of [-.07, 0, .07]) px(band(g, .039, z, .016, o.wrap || P.leatherD, { noShadow: true }), 'wrap');
  // the string, tip to tip (a thin bright line), in two halves that meet at the nocking point, and an arrow on it: models.js
  // bowDraw pulls the nocking point back toward her as she draws (Roy 05.11: "the string toward her, the arrow straight at the
  // monster"); at rest the halves lie in one straight line and the arrow is hidden. Drawn by themselves (noBatch): they move.
  const a = o.tipPt[-1], b = o.tipPt[1];
  bowString(g, a, b, o.string || '#efe8d6');
  const orn = o.ornament, gr = R();
  if (orn === 'horn') for (const s of [-1, 1]) px(cone(g, .028, .14, '#e8dcc0', -.02, 0, s * (L * .55), 5), 'bone').rotation.x = s * HP;
  if (orn === 'gold' || orn === 'sun' || orn === 'titan') for (const z of [-.13, .13, -.3, .3]) px(band(g, .03, z, .014, z * z > .05 ? P.goldD : P.gold), 'band');
  if (orn === 'silver' || orn === 'moon' || orn === 'stars') for (const z of [-.13, .13]) px(band(g, .032, z, .014, P.silver), 'band');
  if (orn === 'sun') { const d = pivot(g, .05, 0, 0); d.rotation.z = HP; tcyl(d, .07, .07, .015, P.gold, 0, 0, 0, 12); for (let i = 0; i < 10; i++) { const a2 = i / 10 * PI * 2; const r = cone(g, .012, .06, '#ffd84a', .05 + Math.cos(a2) * .1, 0, Math.sin(a2) * .1, 4, GLOW); r.rotation.y = -a2; r.rotation.z = -HP; } }
  if (orn === 'moon') { const c = noOL(M(g, torusGeo(.075, .016, PI * 1.3), '#e8f0ff', .06, 0, 0, GLOW)); c.rotation.y = HP; c.rotation.x = PI * .85; }
  if (orn === 'stars') for (let i = 0; i < 7; i++) glowBall(g, .014 + (i % 2) * .006, '#cfe4ff', -.02 - (i % 3) * .02 - B * ((i / 6) ** 2) * .9, 0, (i - 3) * L * .26);
  if (orn === 'venom') { for (const s of [-1, 1]) { const pts = limb(s).slice(2, 6).map(([x, y, z]) => [x + .025, .02, z]); chain(g, pts, .012, .01, '#4f9a3a', 5); } glowBall(g, .022, '#8dff5a', .05, 0, 0); }
  if (orn === 'serpent') for (const s of [-1, 1]) { const tip = o.tipPt[s]; px(ball(g, .028, '#3a8a5a', tip[0] + .015, 0, tip[2] - s * .02, 1), 'scale').scale.set(1, .8, 1.5); glowBall(g, .007, '#ffd84a', tip[0] + .03, .02, tip[2]); }
  if (orn === 'titan') for (const s of [-1, 1]) px(box(g, .06, .05, .14, '#4a4852', -B * .3, 0, s * L * .5), 'plate');
  if (orn === 'eros') { for (const s of [-1, 1]) { const w = flat(g, featherPts(.08, .16), .01, '#fff2f6'); w.position.set(-.02, 0, s * .12); w.rotation.y = s > 0 ? 0 : PI; } glowBall(g, .02, '#ff7aa8', .05, 0, 0); }
  if (gr >= 1) { gem(g, .045, 0, 0, .018, o.glow || '#ffd84a', P.gold); }
  if (gr >= 2) { motes(g, 6, .08, -L * .8, L * .8, o.glow || '#ffd84a'); for (const s of [-1, 1]) glowBall(g, .016, o.glow || '#ffd84a', o.tipPt[s][0], 0, o.tipPt[s][2]); }
}
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sup = new THREE.Vector3(0, 1, 0);
function bowString(g, a, b, color) {
  const S = pivot(g, 0, 0, 0); S.name = 'bowString';
  const half = () => { const p = pivot(S, 0, 0, 0), m = noOL(tcyl(p, .006, .006, 1, color, 0, .5, 0, 4, { noShadow: true })); m.userData.noBatch = true; return p; };
  const top = half(), bot = half(), rest = a[0] + .004, nz = .05;
  const arrow = arrowMesh(); arrow.rotation.y = HP; arrow.visible = false; S.add(arrow); // (its +z, the head, along the bow's belly: +x)
  arrow.userData.kind = 'nocked'; arrow.traverse((m) => { m.userData.noBatch = true; m.userData.noOutline = true; }); // (not 'arrow': no flying shot)
  const span = (p, from, to) => { _sa.set(...from); _sb.set(...to).sub(_sa); p.position.copy(_sa); p.scale.set(1, Math.max(1e-3, _sb.length()), 1); p.quaternion.setFromUnitVectors(_sup, _sb.normalize()); };
  // x: where the nocking point is (weapon x; rest: the straight string); nocked: the arrow on the string
  const lay = (x = rest, nocked = false) => {
    x = Math.min(rest, x); span(bot, [a[0] + .004, 0, a[2]], [x, 0, nz]); span(top, [x, 0, nz], [b[0] + .004, 0, b[2]]);
    arrow.visible = nocked; if (nocked) arrow.position.set(x + .59, .03 * bow.ay, nz); // (the arrow's nock end, 0.59 behind its origin, on the string)
  };
  const bow = { lay, rest, nz, arrow, ay: 1 };
  lay();
  S.userData.bow = bow;
}
// ------------------------------------------------------------------------------------------- daggers
// o: blade, core, hilt, guard, len, w, shape ('leaf' | 'straight' | 'curved' | 'fang' | 'wavy' | 'eclipse'), gem, glow
function dagger(g, o) {
  const len = o.len ?? .3, w = o.w ?? .045, sh = o.shape || 'leaf';
  grip(g, -.1, .05, .024, o.hilt || P.leather, o.wrap || P.leatherD, 3);
  px(ball(g, .03, o.guard || P.bronze, 0, 0, -.12, 1), 'band');
  px(box(g, .13, .035, .035, o.guard || P.bronze, 0, 0, .065), 'plate');
  const z0 = .08;
  let pts;
  if (sh === 'leaf') pts = sym([[w * .6, z0], [w, z0 + len * .35], [w * .7, z0 + len * .75], [0, z0 + len]]);
  else if (sh === 'straight') pts = sym([[w * .7, z0], [w * .7, z0 + len * .8], [0, z0 + len]]);
  else if (sh === 'curved') pts = [[w * .6, z0], [w * 1.2, z0 + len * .4], [w * 1.3, z0 + len * .75], [w * .4, z0 + len * 1.02], [-w * .2, z0 + len * .7], [-w * .6, z0 + len * .3], [-w * .6, z0]];
  else if (sh === 'fang') pts = [[w * .7, z0], [w * .4, z0 + len * .55], [-w * .2, z0 + len * 1.05], [-w * .6, z0 + len * .5], [-w * .7, z0]];
  else if (sh === 'wavy') { const h = []; for (let i = 0; i <= 6; i++) h.push([w * (.6 + (i % 2) * .35) * (1 - i / 9), z0 + len * i / 7]); h.push([0, z0 + len]); pts = sym(h); }
  else pts = sym([[w * .8, z0], [w * 1.2, z0 + len * .5], [0, z0 + len]]); // eclipse: broad
  blade(g, pts, o.blade || P.steelL, o.core || P.steel, { t: .022, inset: .011, edgeGlow: !!o.edgeGlow });
  if (o.gem) gem(g, 0, .022, .065, .014, o.gem, null);
  if (sh === 'eclipse') { const d = noOL(M(g, torusGeo(.06, .012), '#1a1226', 0, .018, z0 + len * .45)); const c = glowBall(g, .05, '#2a1840', 0, .02, z0 + len * .45); c.scale.y = .2; void d; }
  if (R() >= 1) gem(g, 0, -.022, .065, .012, o.glow || '#b07aff', null);
  if (R() >= 2) { px(blade(g, sym([[w * .25, z0 + .03], [w * .15, z0 + len * .8], [0, z0 + len * .92]]), o.glow || '#b07aff', o.glow || '#b07aff', { edgeGlow: true, coreGlow: true, t: .008 }).e, 'edge'); motes(g, 4, .06, z0, z0 + len, o.glow || '#b07aff'); }
}
// ------------------------------------------------------------------------------------------- wands
// o: wood, cap, tip ('crystal' | 'orb' | 'flame' | 'star' | 'leaf' | 'moon' | 'chaos' | 'acorn' | 'circe'), color, len
function wand(g, o) {
  const len = o.len ?? .42, c = o.color || '#9ff0ff';
  haft(g, -.1, len, .019, o.wood || P.wood, .013);
  grip(g, -.1, .08, .022, o.grip || P.leather, P.leatherD, 2);
  px(band(g, .024, len - .02, .02, o.cap || P.gold), 'band'); px(ball(g, .02, o.cap || P.gold, 0, 0, -.11, 0), 'band');
  const z = len + .03, t = o.tip || 'crystal';
  if (t === 'crystal') crystal(g, [0, 0, z - .02], [0, 0, 1], .12, .028, c, true);
  else if (t === 'orb' || t === 'chaos') { glowBall(g, .036, c, 0, 0, z + .02); if (t === 'chaos') for (let i = 0; i < 5; i++) { const a = i * 1.26; crystal(g, [Math.cos(a) * .05, Math.sin(a) * .05, z], [Math.cos(a), Math.sin(a), .4], .06, .012, '#2a1840', false); } }
  else if (t === 'flame') { glowBall(g, .026, '#ffd04a', 0, 0, z); cone(g, .03, .09, '#ff6a1a', 0, 0, z + .05, 6, GLOW).rotation.x = HP; }
  else if (t === 'star') { glowBall(g, .024, c, 0, 0, z + .01); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; cone(g, .012, .05, c, Math.cos(a) * .04, Math.sin(a) * .04, z + .01, 4, GLOW).rotation.set(0, 0, a - HP); } }
  else if (t === 'leaf') for (let i = 0; i < 5; i++) { const lf = flat(g, [[0, 0], [.025, .04], [0, .09], [-.025, .04]], .01, i % 2 ? '#6a9a44' : '#8fba5a'); lf.position.set(0, 0, len - .02); lf.rotation.set(0, i * 1.26, 0); lf.rotateX(-HP + .5); }
  else if (t === 'moon') { const m = noOL(M(g, torusGeo(.045, .012, PI * 1.3), '#e8f0ff', 0, 0, z + .02, GLOW)); m.rotation.y = HP; m.rotation.x = PI * .85; glowBall(g, .016, c, 0, 0, z + .02); }
  else if (t === 'acorn') { px(ball(g, .03, '#8a5a2a', 0, 0, z, 1), 'wood').scale.set(1, 1, 1.3); px(tcyl(g, .033, .028, .03, '#5a3a20', 0, 0, z - .025, 8), 'wood').rotation.x = HP; }
  else if (t === 'circe') { glowBall(g, .03, '#6aff9a', 0, 0, z + .02); for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + .4; cone(g, .01, .07, P.gold, Math.cos(a) * .035, Math.sin(a) * .035, z + .02, 4).rotation.set(Math.sin(a) * .5, 0, 0); } }
  if (o.spiral) for (let i = 0; i < 6; i++) { const a = i * 1.1; glowBall(g, .007, c, Math.cos(a) * .024, Math.sin(a) * .024, .1 + i * (len - .15) / 6); }
  if (R() >= 1) gem(g, 0, .02, .02, .012, c, o.cap || P.gold);
  if (R() >= 2) motes(g, 5, .07, z - .05, z + .12, c);
}
// ------------------------------------------------------------------------------------------- staves
// o: wood, metal, head ('crook' | 'torch' | 'thyrsus' | 'tiresias' | 'serpent' | 'wind' | 'key' | 'chaos' | 'paean'), color, len
function staff(g, o) {
  const top = o.len ?? 1.5, c = o.color || '#b48aff', m = o.metal || P.bronze;
  haft(g, -.55, top, .03, o.wood || P.wood, .026);
  grip(g, -.12, .14, .034, o.grip || P.leather, P.leatherD, 2); grip(g, .55, .78, .032, o.grip || P.leather, P.leatherD, 2);
  px(rod(g, .03, .012, -.62, -.55, m, 6), 'band'); px(band(g, .033, top - .04, .03, m), 'band');
  const h = o.head || 'crook', z = top;
  if (h === 'crook') chain(g, [[0, 0, z - .05], [.02, 0, z + .1], [.1, 0, z + .2], [.2, 0, z + .17], [.22, 0, z + .08]], .028, .02, o.wood || P.wood, 6);
  else if (h === 'torch') { for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; seg(g, [0, 0, z - .02], [Math.cos(a) * .07, Math.sin(a) * .07, z + .14], .012, .016, m, 4); } glowBall(g, .05, c, 0, 0, z + .14); cone(g, .05, .16, c, 0, 0, z + .22, 6, GLOW).rotation.x = HP; cone(g, .03, .1, '#fff0ff', 0, 0, z + .2, 5, GLOW).rotation.x = HP; }
  else if (h === 'thyrsus') { px(ball(g, .075, '#7a5a2a', 0, 0, z + .08, 1), 'wood').scale.set(1, 1, 1.5); for (let i = 0; i < 5; i++) { const lf = flat(g, [[0, 0], [.03, .05], [0, .12], [-.03, .05]], .01, '#4a8a3a'); lf.position.set(0, 0, z - .06); lf.rotation.set(0, i * 1.26, 0); lf.rotateX(-HP + .7); } for (let i = 0; i < 6; i++) ball(g, .018, '#6a2a7a', Math.cos(i) * .05, Math.sin(i) * .05, z - .1 - (i % 3) * .03, 0); }
  else if (h === 'tiresias') { chain(g, [[0, 0, z - .1], [-.04, 0, z + .05], [.02, 0, z + .16], [.08, 0, z + .1]], .03, .022, o.wood || P.woodD, 6); glowBall(g, .03, '#cfe4ff', .05, 0, z + .12); for (let i = 0; i < 3; i++) px(box(g, .05, .01, .08, '#e8e0c8', .03, .03, z - .15 - i * .06), 'cloth'); }
  else if (h === 'serpent' || h === 'paean') { // Asclepius' rod: one serpent coiled up the shaft (Paean's in gold light)
    const col = h === 'paean' ? P.gold : '#3a7a4a'; const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, a = u * PI * 5; pts.push([Math.cos(a) * .05, Math.sin(a) * .05, z - .7 + u * .72]); }
    chain(g, pts, .018, .022, col, 5); const hd = px(ball(g, .03, col, pts[14][0], pts[14][1], z + .04, 1), 'scale'); hd.scale.set(1, .8, 1.4); glowBall(g, .008, '#ffd84a', pts[14][0] + .02, pts[14][1], z + .06);
    if (h === 'paean') { const d = noOL(M(g, torusGeo(.13, .012), '#fff1b0', 0, 0, z + .18, GLOW)); d.rotation.y = HP; glowBall(g, .04, '#fff1b0', 0, 0, z + .18); } }
  else if (h === 'wind') { for (let i = 0; i < 3; i++) { const sw = noOL(M(g, torusGeo(.06 + i * .03, .01, PI * 1.4), '#dff6ff', 0, 0, z + .05 + i * .06, GLOW)); sw.rotation.set(HP, 0, i * 2); } glowBall(g, .03, '#dff6ff', 0, 0, z + .1); }
  else if (h === 'key') { px(band(g, .05, z + .02, .02, P.silver), 'band'); px(rod(g, .02, .02, z, z + .22, P.silver, 6), 'rod'); for (const s of [-1, 1]) px(box(g, .05, .02, .02, P.silver, s * .04, 0, z + .06), 'plate'); const ring = M(g, torusGeo(.07, .015), P.silver, 0, 0, z + .3); ring.rotation.y = HP; glowBall(g, .03, c, 0, 0, z + .3); }
  else if (h === 'chaos') { glowBall(g, .07, '#2a0a3a', 0, 0, z + .15); const halo = noOL(M(g, torusGeo(.11, .014), '#ff2ad8', 0, 0, z + .15, GLOW)); halo.rotation.y = HP; for (let i = 0; i < 7; i++) { const a = i * .9; crystal(g, [Math.cos(a) * .12, Math.sin(a) * .12, z + .1 + (i % 3) * .05], [Math.cos(a), Math.sin(a), .5], .1, .02, '#1a1226', true); } }
  else { glowBall(g, .05, c, 0, 0, z + .08); }
  if (R() >= 1) gem(g, 0, .033, .62, .014, c, m);
  if (R() >= 2) motes(g, 7, .14, z - .1, z + .3, c);
}
// ------------------------------------------------------------------------------------------- the warrior's new pieces
function dory(g) { // Kallimachos' dory (the polemarch of Marathon, not the hall's master): ash shaft, a long bronze leaf head, a sauroter, a red ribbon
  haft(g, -.6, 1.5, .026, '#9a7448');
  grip(g, -.42, -.16, .031, P.leather, P.leatherD, 2); grip(g, .34, .58, .03, P.leather, P.leatherD, 2);
  px(rod(g, .032, .008, -.6, -.82, P.bronzeD, 6), 'band');
  px(rod(g, .026, .034, 1.44, 1.56, P.bronzeD, 7), 'band');
  blade(g, sym([[.02, 1.54], [.075, 1.72], [.06, 1.9], [0, 2.1]]), P.bronzeL, P.bronze, { fuller: [P.bronzeD, 1.58, 1.98, .014] });
  for (let i = 0; i < 3; i++) px(box(g, .02, .012, .2 - i * .04, '#9e1b1b', .03 + i * .01, 0, 1.35 - i * .03), 'cloth').rotation.y = .2 + i * .15;
  if (R() >= 1) gem(g, 0, .03, 1.5, .012, '#e8d9a0', P.gold);
  if (R() >= 2) motes(g, 5, .1, 1.6, 2.1, '#e8d9a0');
}
function club(g) { // Heracles' club: a knotted olive trunk, iron studs, the lion's tuft of mane at the grip
  grip(g, -.2, .2, .045, P.leather, P.leatherD, 3);
  const pts = [[0, 0, .2], [.01, .01, .55], [-.01, 0, .9], [.02, -.01, 1.25]];
  chain(g, pts, .05, .11, '#6a4a2a', 7);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, z = .55 + (i / 9) * .75, r = .07 + (i / 9) * .045; px(ball(g, .03 + (i % 3) * .008, '#5a3a20', Math.cos(a) * r, Math.sin(a) * r, z, 1), 'wood'); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05, z = .95 + (i % 2) * .2; px(cone(g, .018, .05, '#4a4852', Math.cos(a) * .11, Math.sin(a) * .11, z, 4), 'band').rotation.set(Math.sin(a) * HP, 0, -Math.cos(a) * HP); }
  px(ball(g, .12, '#6a4a2a', .02, -.01, 1.3, 1), 'wood').scale.set(1, 1, .8);
  for (let i = 0; i < 5; i++) px(cone(g, .025, .09, '#c89a4a', Math.cos(i * 1.26) * .05, Math.sin(i * 1.26) * .05, -.22, 5), 'fur').rotation.x = PI;
  if (R() >= 2) motes(g, 6, .16, .8, 1.4, '#ffd84a');
}
// a pair (the rogue's new matched pairs): one blade per hand (makeWeapon builds the left mirrored)
function pairBlade(g, o) {
  grip(g, -.1, .1, .026, o.hilt || P.leather, P.leatherD, 3);
  px(ball(g, .03, o.guard || P.iron, 0, 0, -.12, 1), 'band');
  px(box(g, .15, .035, .04, o.guard || P.iron, 0, 0, .12), 'plate');
  const len = o.len ?? .55, w = o.w ?? .05;
  const pts = o.hook ? [[w * .6, .14], [w * .9, .14 + len * .5], [w * 2.2, .14 + len * .85], [w * 1.2, .14 + len], [-w * .3, .14 + len * .7], [-w * .6, .14]] : sym([[w * .6, .14], [w, .14 + len * .4], [w * .7, .14 + len * .85], [0, .14 + len]]);
  blade(g, pts, o.blade || P.steelL, o.core || P.steel, { t: .024, inset: .012 });
  if (o.gem) gem(g, 0, .022, .12, .013, o.gem, null);
  if (R() >= 2) motes(g, 4, .07, .2, .14 + len, o.glow || o.gem || '#b07aff');
}

// ------------------------------------------------------------------------------------------- combat93: the dagger archetypes
// (Roy's combat spec 11: "genuinely distinct dagger silhouettes", each with its geometryArchetype, catalog.js GEO). Weapon space as every
// dagger: the grip at the origin inside her fist, +z where a dagger's tip points. Enlarged enough to read at the game's zoom; the
// reach the blows actually have is catalog.js GEO's (a claw strikes shorter than a dagger), not the size of the art.
// o: kind ('talon' | 'raptor' | 'twinfang' | 'crescent' | 'stinger' | 'serpent' | 'obsidian' | 'moonhook'), metal, dark, edge, glow
function fistBlade(g, o) {
  const m = o.metal || P.steelL, d = o.dark || P.steel, k = o.kind, gl = o.glow || '#b07aff';
  grip(g, -.08, .05, .024, o.hilt || P.leatherD, P.leather, 2);
  const knuckle = (c = d) => { px(box(g, .16, .05, .06, c, 0, 0, .07), 'plate'); for (const x of [-.055, 0, .055]) px(ball(g, .022, m, x, .02, .1, 1), 'band'); };
  const talon = (x, len, bend, c = m, r = .014) => chain(g, [[x, 0, .09], [x + bend * .2, 0, .09 + len * .5], [x + bend * .6, 0, .09 + len * .85], [x + bend, 0, .09 + len]], r, .004, c, 5);
  if (k === 'talon') { knuckle(); for (const x of [-.05, 0, .05]) talon(x, .16, -.05); }
  else if (k === 'raptor') { px(box(g, .15, .07, .22, d, 0, -.01, -.02), 'plate'); /* (.15 wide, was .14: its half-width sat exactly on hands.js's 7 cm edge of "wider than a hand closes", so whether the fingers closed round the grip or lay against the plate flipped with the pose's rounding) */ for (const x of [-.045, 0, .045]) chain(g, [[x, .03, .02], [x, .035, .18], [x - .02, .03, .3], [x - .07, .01, .34]], .016, .004, m, 6); }
  else if (k === 'twinfang') { for (const x of [-.06, .06]) px(box(g, .02, .03, .2, d, x, 0, .01), 'plate'); px(box(g, .14, .035, .03, d, 0, 0, .1), 'plate'); for (const x of [-.03, .03]) px(cone(g, .022, .22, m, x, 0, .22, 4), 'blade').rotation.x = HP; }
  else if (k === 'crescent') { knuckle(); const c = noOL(M(g, torusGeo(.2, .018, PI * .9), m, .02, 0, -.06)); c.rotation.set(HP, 0, -PI * .45); px(box(g, .05, .04, .3, d, -.02, 0, -.12), 'plate'); }
  else if (k === 'stinger') { px(box(g, .14, .035, .035, d, 0, 0, .065), 'plate'); blade(g, [[.05, .08], [.075, .2], [.02, .46], [-.03, .3], [-.09, .27], [-.05, .22], [-.05, .08]], m, d, { t: .026, inset: .012 }); }
  else if (k === 'serpent') { px(box(g, .13, .035, .035, d, 0, 0, .065), 'plate'); const h = []; for (let i = 0; i <= 7; i++) h.push([.03 + (i % 2) * .028 - i * .002, .08 + i * .045]); blade(g, [...h, [-.005, .45], [-.035, .3], [-.03, .08]], m, d, { t: .022, inset: .011, edgeGlow: true }); glowBall(g, .016, '#8dff5a', 0, .02, .08); }
  else if (k === 'obsidian') { px(box(g, .15, .06, .16, '#1a1622', 0, 0, .02), 'plate'); for (const [x, a] of [[-.05, -.25], [0, 0], [.05, .25]]) crystal(g, [x, 0, .08], [Math.sin(a) * .4, .1, 1], .2, .022, '#2a2236', false); glowBall(g, .014, gl, 0, .035, .02); }
  else { px(box(g, .13, .035, .035, d, 0, 0, .065), 'plate'); blade(g, [[.045, .08], [.06, .25], [.1, .36], [.13, .42], [.06, .44], [-.01, .36], [-.04, .2], [-.04, .08]], m, d, { t: .022, inset: .011 }); } // moonhook: a broad inner edge to a hook
  if (o.gem) gem(g, 0, .03, .04, .013, o.gem, null);
  if (R() >= 1) gem(g, 0, -.03, .04, .011, gl, null);
  if (R() >= 2) motes(g, 4, .07, .1, .4, gl);
}

// ------------------------------------------------------------------------------------------- off hands
// arrows: a quiver slung on the back (torso space); charm: at the belt on the right hip (torso space); focus: in the left
// hand (hand space). Each builder draws in that space; the shield pivots makeShield puts round it are cancelled.
function unshield(F) { // a pivot under F whose space is the shield model's root (identity): makeShield's S and F undone
  const root = F.parent?.parent; root?.updateMatrixWorld(true);
  const p = new THREE.Group(); F.add(p);
  if (root) { const inv = new THREE.Matrix4().copy(F.matrixWorld).invert().multiply(root.matrixWorld); p.applyMatrix4(inv); }
  return p;
}
function quiver(F, o) {
  const g = unshield(F);
  const q = pivot(g, 0, 0, 0); q.rotation.z = -.42; // slanted across the back, the arrows over the right shoulder
  px(tcyl(q, .075, .062, .52, o.leather || '#7a4a28', 0, 0, 0, 8), 'leather');
  px(tcyl(q, .082, .082, .05, o.trim || P.bronze, 0, .24, 0, 8), 'band'); px(tcyl(q, .068, .068, .04, o.trim || P.bronze, 0, -.25, 0, 8), 'band');
  for (let i = 0; i < 2; i++) px(box(q, .16, .02, .1, o.leather2 || '#5a3418', 0, -.08 + i * .18, .055), 'leather'); // straps over the hide
  const n = o.n ?? 6;
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2, x = Math.cos(a) * .035, z = Math.sin(a) * .035, y = .27 + (i % 3) * .02;
    noOL(box(q, .012, .14, .012, o.shaft || '#c8a878', x, y + .04, z, { noShadow: true }));
    const fl = flat(q, featherPts(.05, .1), .006, i % 2 ? o.fl || '#e8e0cc' : o.fl2 || o.fl || '#d8d0bc'); fl.position.set(x, y + .06, z); fl.rotation.set(-HP, a, 0);
    if (o.head) glowBall(q, .012, o.head, x, y + .14, z);
  }
  if (o.glow) for (let i = 0; i < 4; i++) glowBall(q, .014, o.glow, Math.cos(i * 1.6) * .05, .34, Math.sin(i * 1.6) * .05);
  if (o.emblem) { const e = glowBall(q, .028, o.emblem, 0, .02, .072); e.scale.z = .4; }
}
function charm(F, o) {
  const g = unshield(F);
  px(tcyl(g, .006, .006, .12, '#5a3a22', 0, .06, 0, 4), 'leather'); // the cord from the belt
  const k = o.kind || 'bones';
  if (k === 'bones') for (let i = 0; i < 3; i++) { const b = px(box(g, .03, .045, .03, '#efe6cf', (i - 1) * .035, -.02 - (i % 2) * .02, 0), 'bone'); b.rotation.set(.4 * i, .6 * i, .3); }
  else if (k === 'pin') { const d = pivot(g, 0, -.02, 0); d.rotation.x = HP; tcyl(d, .045, .045, .015, P.gold, 0, 0, 0, 10); for (const s of [-1, 1]) { const w = flat(g, featherPts(.04, .08), .006, '#f2f0e6'); w.position.set(s * .03, -.02, .01); w.rotation.set(0, 0, s * 1.2); } }
  else if (k === 'ring') { const r = M(g, torusGeo(.045, .012), P.gold, 0, -.03, 0); r.rotation.y = HP; glowBall(g, .016, '#9fe8ff', 0, .015, 0); }
  else if (k === 'helm') { const d = px(ball(g, .055, '#1a1820', 0, -.03, 0, 1), 'plate'); d.scale.set(1, .8, 1); glowBall(g, .012, '#b07aff', 0, -.03, .05); }
}
function focus(F, o) {
  const g = unshield(F), k = o.kind || 'tablet';
  if (k === 'tablet') { px(box(g, .14, .02, .18, '#c8b88a', 0, -.06, .08), 'plate'); for (let i = 0; i < 4; i++) noOL(box(g, .1, .024, .008, '#6a5a3a', 0, -.06, .03 + i * .035, { noShadow: true })); glowBall(g, .012, o.color || '#9ff0ff', 0, -.04, .17); }
  else if (k === 'orb') { glowBall(g, .07, o.color || '#cfe4ff', 0, -.05, .1); const r = noOL(M(g, torusGeo(.085, .008), P.silver, 0, -.05, .1)); r.rotation.x = .5; }
  else if (k === 'book') { px(box(g, .16, .05, .2, '#5a2a1a', 0, -.06, .08), 'leather'); px(box(g, .15, .04, .19, '#efe6cf', .006, -.06, .08), 'cloth'); px(box(g, .02, .055, .2, P.gold, -.08, -.06, .08), 'band'); glowBall(g, .014, o.color || '#ffd84a', .04, -.03, .14); }
  else if (k === 'mirror') { const d = pivot(g, 0, -.04, .1); d.rotation.x = HP * .6; px(tcyl(d, .08, .08, .015, P.silver, 0, 0, 0, 14), 'plate'); const s = noOL(tcyl(d, .066, .066, .018, '#2a1840', 0, .002, 0, 14)); void s; glowBall(g, .02, o.color || '#b48aff', 0, -.03, .1); }
}
export const MOUNT = {
  arrows: { bone: 'torso', pos: [.06, .4, -.2], rot: [0, 0, 0] },
  charm: { bone: 'torso', pos: [.2, .02, .1], rot: [0, 0, 0] },
  focus: { bone: 'handL', pos: [0, 0, 0], rot: [0, 0, 0] },
};

// ------------------------------------------------------------------------------------------- the looks, by base id
const W = (f, o) => (g) => f(g, o);
export const LOOKS = {
  // the archer (6.2)
  arc_shepherd_bow: W(bow, { wood: '#8a6a3a', len: .6, bend: .14 }),
  arc_cretan_bow: W(bow, { wood: '#7a5230', wood2: '#5a3a20', len: .62, bend: .16 }),
  arc_horn_bow: W(bow, { wood: '#c8b48a', wood2: '#efe6cf', len: .58, bend: .2, recurve: .04, ornament: 'horn', thick: .034 }),
  arc_scythian_recurve: W(bow, { wood: '#6a4428', wood2: '#2a1a12', len: .56, bend: .22, recurve: .07, ornament: 'gold', tips: P.gold }),
  arc_war_greatbow: W(bow, { wood: '#5a3a20', wood2: P.iron, len: .92, bend: .2, thick: .04, tips: P.iron }),
  arc_pandarus_bow: W(bow, { wood: '#8a3a2a', wood2: '#efe6cf', len: .64, bend: .2, recurve: .05, ornament: 'horn', glow: '#ffb24a' }),
  arc_teucer_bow: W(bow, { wood: '#6a4a2a', wood2: P.bronze, len: .64, bend: .2, recurve: .04, ornament: 'gold', glow: '#ffd84a' }),
  arc_eurytus_bow: W(bow, { wood: '#3a2a1a', wood2: P.silver, len: .66, bend: .2, recurve: .05, ornament: 'silver', glow: '#cfe4ff' }),
  arc_philoctetes_bow: W(bow, { wood: '#4a3a1a', wood2: '#2a4a2a', len: .66, bend: .22, recurve: .05, ornament: 'venom', glow: '#8dff5a' }),
  arc_odysseus_bow: W(bow, { wood: '#3a2414', wood2: '#efe6cf', len: .95, bend: .18, thick: .044, recurve: .05, ornament: 'horn', glow: '#ffd84a' }),
  arc_artemis_silver_bow: W(bow, { wood: '#d8dde3', wood2: '#ffffff', len: .66, bend: .22, recurve: .06, ornament: 'moon', string: '#ffffff', tips: P.silver, glow: '#cfe4ff' }),
  arc_ladon_bow: W(bow, { wood: '#2a5a3a', wood2: '#1a3a24', len: .64, bend: .2, recurve: .06, ornament: 'serpent', glow: '#ffd84a' }),
  arc_apollo_golden_bow: W(bow, { wood: P.gold, wood2: P.goldL, len: .66, bend: .22, recurve: .06, ornament: 'sun', tips: '#fff2b0', glow: '#ffd84a' }),
  arc_titan_greatbow: W(bow, { wood: '#3a3a44', wood2: '#6a6a74', len: .98, bend: .22, thick: .05, recurve: .04, ornament: 'titan', glow: '#ffb24a' }),
  arc_eros_bow: W(bow, { wood: '#f2d0d8', wood2: P.gold, len: .6, bend: .22, recurve: .06, ornament: 'eros', tips: P.gold, glow: '#ff7aa8' }),
  arc_orion_starbow: W(bow, { wood: '#1a2240', wood2: '#cfe4ff', len: .7, bend: .22, recurve: .06, ornament: 'stars', tips: '#cfe4ff', glow: '#9fc8ff' }),
  arc_artemis_moonbow: W(bow, { wood: '#eef2ff', wood2: '#ffffff', len: .72, bend: .24, recurve: .07, ornament: 'moon', string: '#ffffff', tips: '#cfe4ff', glow: '#9fe8ff' }),
  // the rogue (6.3)
  rog_harbor_shiv: W(dagger, { blade: '#c8ccd2', core: '#8a8e96', hilt: '#5a3a24', guard: P.iron, len: .26, shape: 'straight' }),
  rog_parazonium: W(dagger, { blade: P.bronzeL, core: P.bronze, hilt: '#3a2618', guard: P.bronzeD, len: .3, shape: 'leaf' }),
  rog_xiphidion: W(dagger, { blade: P.steelL, core: P.steel, hilt: '#2a1a12', guard: P.bronze, len: .32, shape: 'leaf', gem: '#d84a3a' }),
  rog_autolycus_dagger: W(dagger, { blade: '#e8e4f0', core: '#8a7aa8', hilt: '#2b2a33', guard: P.gold, len: .32, shape: 'curved', gem: '#d9a83a', glow: '#d9a83a' }),
  rog_nyx_thorn: W(dagger, { blade: '#5a4a7a', core: '#2a1a3a', hilt: '#1a1220', guard: '#3a2a4a', len: .34, shape: 'fang', gem: '#b07aff', glow: '#b07aff' }),
  rog_heel_seeker: W(dagger, { blade: P.steelL, core: '#6a7488', hilt: '#3a2618', guard: P.silver, len: .34, shape: 'straight', gem: '#9fe8ff', glow: '#9fe8ff' }),
  rog_medea_knife: W(dagger, { blade: '#b8e0a0', core: '#4a7a3a', hilt: '#2a1a12', guard: P.gold, len: .34, shape: 'curved', gem: '#8dff5a', glow: '#8dff5a', edgeGlow: true }),
  rog_erebus_fang: W(dagger, { blade: '#3a3446', core: '#14101c', hilt: '#0a080e', guard: '#2a2434', len: .36, shape: 'fang', gem: '#ff3a5a', glow: '#ff3a5a' }),
  rog_hermes_fang: W(dagger, { blade: '#f2f0e6', core: P.gold, hilt: '#5a3a22', guard: P.gold, len: .36, shape: 'wavy', gem: '#9fe8ff', glow: '#ffe490' }),
  rog_nyx_eclipse: W(dagger, { blade: '#2a1840', core: '#0a0612', hilt: '#0a0612', guard: '#d9a83a', len: .38, shape: 'eclipse', gem: '#ffd84a', glow: '#b07aff' }),
  rog_talon_knuckles: W(fistBlade, { kind: 'talon', metal: '#d8d2c8', dark: '#4a3a2a' }),
  rog_raptor_claws: W(fistBlade, { kind: 'raptor', metal: '#e0dcd0', dark: '#5a3a24' }),
  rog_twinfang_punch: W(fistBlade, { kind: 'twinfang', metal: P.steelL, dark: P.bronze }),
  rog_crescent_wrist: W(fistBlade, { kind: 'crescent', metal: '#e8eef6', dark: '#3a3446', glow: '#cfe4ff' }),
  rog_scorpion_stinger: W(fistBlade, { kind: 'stinger', metal: '#d8b860', dark: '#5a3a1a', gem: '#ff7a2a', glow: '#ffb24a' }),
  rog_serpent_fang: W(fistBlade, { kind: 'serpent', metal: '#b8e0a0', dark: '#2a4a2a', glow: '#8dff5a' }),
  rog_obsidian_talons: W(fistBlade, { kind: 'obsidian', glow: '#b07aff' }),
  rog_moon_hook: W(fistBlade, { kind: 'moonhook', metal: '#eef2ff', dark: '#3a3446', gem: '#cfe4ff', glow: '#cfe4ff' }),
  rog_twin_keres: W(pairBlade, { blade: '#c8c0b8', core: '#5a3a3a', hilt: '#2a1a12', guard: '#3a2a2a', len: .5, hook: true, gem: '#d84a3a' }),
  rog_hypnos_thanatos: W(pairBlade, { blade: '#e8e4f0', core: '#3a3446', hilt: '#14101c', guard: '#d9a83a', len: .55, gem: '#9fc8ff', glow: '#9fc8ff' }),
  rog_nemesis_pair: W(pairBlade, { blade: '#f2f0e6', core: '#8a7aa8', hilt: '#2b2a33', guard: P.gold, len: .55, gem: '#ff3a5a', glow: '#ffd84a' }),
  rog_moirai_shears: W(pairBlade, { blade: '#f6f2ff', core: '#b48aff', hilt: '#1a1226', guard: P.gold, len: .6, hook: true, gem: '#fff1b0', glow: '#fff1b0' }),
  // the mage (6.4)
  mag_olive_wand: W(wand, { wood: '#7a6a3a', cap: P.bronze, tip: 'leaf', color: '#cfe8a0' }),
  mag_laurel_wand: W(wand, { wood: '#8a6a3a', cap: P.bronze, tip: 'crystal', color: '#cfe8a0', spiral: true }),
  mag_dodona_wand: W(wand, { wood: '#5a3a20', cap: P.bronzeD, tip: 'acorn', color: '#e8d080' }),
  mag_moonglass_wand: W(wand, { wood: '#c8d4e8', cap: P.silver, tip: 'moon', color: '#9fe8ff' }),
  mag_circe_wand: W(wand, { wood: '#3a2a3a', cap: P.gold, tip: 'circe', color: '#6aff9a', spiral: true }),
  mag_selene_wand: W(wand, { wood: '#e8ecf6', cap: P.silver, tip: 'orb', color: '#cfe4ff', spiral: true }),
  mag_prometheus_ember: W(wand, { wood: '#3a2414', cap: P.gold, tip: 'flame', color: '#ff8a3a' }),
  mag_wand_of_chaos: W(wand, { wood: '#1a1226', cap: '#3a2a4a', tip: 'chaos', color: '#ff2ad8' }),
  mag_ouranos_wand: W(wand, { wood: '#1a2240', cap: '#cfe4ff', tip: 'star', color: '#cfe4ff', spiral: true, len: .46 }),
  mag_crook_staff: W(staff, { wood: '#8a6a3a', metal: P.bronzeD, head: 'crook' }),
  mag_torch_staff: W(staff, { wood: '#4a3a2a', metal: P.bronze, head: 'torch', color: '#a66bff' }),
  mag_thyrsus: W(staff, { wood: '#6a5a2a', metal: P.gold, head: 'thyrsus', color: '#b06ae8' }),
  mag_tiresias_staff: W(staff, { wood: '#5a4a3a', metal: P.silver, head: 'tiresias', color: '#cfe4ff' }),
  mag_rod_of_asclepius: W(staff, { wood: '#7a5a3a', metal: P.gold, head: 'serpent', color: '#8dff9a' }),
  mag_aeolus_staff: W(staff, { wood: '#c8d4e0', metal: P.silver, head: 'wind', color: '#dff6ff' }),
  mag_key_of_hecate: W(staff, { wood: '#2a2434', metal: P.silver, head: 'key', color: '#a66bff' }),
  mag_primordial_staff: W(staff, { wood: '#14101c', metal: '#3a2a4a', head: 'chaos', color: '#ff2ad8' }),
  mag_staff_of_paean: W(staff, { wood: '#efe6cf', metal: P.gold, head: 'paean', color: '#fff1b0' }),
  // the warrior (6.5)
  war_kallimachos_dory: dory,
  war_heracles_club: club,
};
export const OFF_LOOKS = {
  arc_bronze_arrows: (F) => quiver(F, { leather: '#7a4a28', trim: P.bronzeD, fl: '#e8e0cc' }),
  arc_scythian_arrows: (F) => quiver(F, { leather: '#5a3418', leather2: '#3a2010', trim: P.gold, fl: '#2a1a12', fl2: '#c8a060', n: 7, emblem: '#d9a83a' }),
  arc_gryphon_arrows: (F) => quiver(F, { leather: '#8a6a3a', trim: P.gold, fl: '#ffe490', fl2: '#e8c050', n: 7, emblem: '#ffd84a' }),
  arc_hydra_arrows: (F) => quiver(F, { leather: '#2a4a2a', trim: '#4f9a3a', fl: '#3a5a2a', n: 7, head: '#8dff5a', glow: '#8dff5a' }),
  arc_apollo_arrows: (F) => quiver(F, { leather: '#a87a2a', trim: P.gold, fl: '#fff2b0', fl2: '#ffd84a', n: 8, head: '#ffd84a', glow: '#ffb24a', emblem: '#fff1b0' }),
  arc_heracles_arrows: (F) => quiver(F, { leather: '#c89a4a', leather2: '#8a5a24', trim: P.gold, fl: '#efe6cf', n: 8, head: '#8dff5a', glow: '#ffd84a', emblem: '#ffd84a' }),
  rog_knucklebone_charm: (F) => charm(F, { kind: 'bones' }),
  rog_petasos_pin: (F) => charm(F, { kind: 'pin' }),
  rog_ring_of_gyges: (F) => charm(F, { kind: 'ring' }),
  rog_hades_cap_shard: (F) => charm(F, { kind: 'helm' }),
  mag_orphic_tablet: (F) => focus(F, { kind: 'tablet', color: '#9ff0ff' }),
  mag_selene_orb: (F) => focus(F, { kind: 'orb', color: '#cfe4ff' }),
  mag_sibylline_book: (F) => focus(F, { kind: 'book', color: '#ffd84a' }),
  mag_hecate_mirror: (F) => focus(F, { kind: 'mirror', color: '#b48aff' }),
};
// shields of the warrior's hall: in makeShield's F space (x up the arm, z across, +y out of the face, radius ~.42)
function hoplon(F, o) {
  const d = px(ball(F, .42, o.face, 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .2, 1);
  const rim = M(F, torusGeo(.42, .035), o.rim, 0, 0, 0, { emissive: '#2a1a00' }); rim.rotation.x = HP; rim.castShadow = true;
  if (o.owl) { // Athens' owl, in white on the black
    const b = noOL(ball(F, .11, '#f2efe6', 0, .085, -.02, 1)); b.scale.set(1, .25, 1.25);
    for (const s of [-1, 1]) { noOL(ball(F, .035, '#f2efe6', s * .02, .09, .08, 0)); noOL(ball(F, .014, '#1a1a1a', s * .02, .1, .085, 0)); }
    noOL(cone(F, .015, .04, '#e8b860', 0, .1, .045, 4));
  }
  if (o.aegis) { // Zeus' aegis: the gorgoneion in gold, serpents round the rim, a thunderbolt
    noOL(ball(F, .1, P.gold, 0, .085, 0, 1)).scale.set(1, .3, 1);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; noOL(ball(F, .025, '#3a7a4a', Math.cos(a) * .36, .07, Math.sin(a) * .36, 0)); }
    const z = noOL(box(F, .04, .02, .3, '#fff1b0', .18, .09, 0, GLOW)); z.rotation.y = .5;
  }
  if (R() >= 2) motes(F, 6, .3, -.1, .1, o.glow || '#ffd84a');
}
export const SHIELD_LOOKS = {
  war_marathon_hoplon: (F) => hoplon(F, { face: '#1a1a1a', rim: '#b07a3a', owl: true }),
  war_aegis_of_zeus: (F) => hoplon(F, { face: '#d8c070', rim: P.gold, aegis: true }),
};
// registers every look under 'sa_' + id (the catalog's standalone identities, jobarms.js): online only
export function registerJobModels(kindOf) {
  for (const [id, f] of Object.entries(LOOKS)) BUILD['sa_' + id] ||= f;
  for (const [id, f] of Object.entries(SHIELD_LOOKS)) SHIELD_BUILD['sa_' + id] ||= f;
  for (const [id, f] of Object.entries(OFF_LOOKS)) { SHIELD_BUILD['sa_' + id] ||= f; const k = kindOf(id); if (k) OFF_MOUNTS['sa_' + id] = MOUNT[k]; }
  // the pairs: makeWeapon builds the left blade mirrored from the same builder (no `left` of their own)
}
// the arrow and the orb in flight (jobarms.js shots): built once, cloned
// (an arrow aims with lookAt from where it is now: three's lookAt reads the world matrix, which a fresh clone or an arrow moved this
// frame does not have yet, so it pointed from the old spot, often the world's origin: "the arrow comes out sideways", Roy 05.11)
class ArrowGroup extends THREE.Group { lookAt(x, y, z) { this.updateWorldMatrix(true, false); return super.lookAt(x, y, z); } }
export function arrowMesh(o = {}) {
  const g = new ArrowGroup(); g.userData.kind = 'arrow'; // (Roy 31.10: every archer skill looses arrows; the tests look for this tag)
  noOL(box(g, .022, .022, .78, o.shaft || '#c8a878', 0, 0, -.2, { noShadow: true }));
  cone(g, .04, .13, o.head || '#d8d8d8', 0, 0, .25, 4, o.glow ? GLOW : { noShadow: true }).rotation.x = HP;
  for (let i = 0; i < 3; i++) { const f = flat(g, featherPts(.05, .14), .006, o.fl || '#efe8d6'); f.position.set(0, 0, -.6); f.rotation.set(-HP, i / 3 * PI * 2, 0); f.rotateX(PI); }
  if (o.glow) glowBall(g, .05, o.glow, 0, 0, .22);
  return g;
}
export function orbMesh(color = '#9ff0ff', r = .16) {
  const g = new THREE.Group();
  glowBall(g, r, color, 0, 0, 0);
  const c = glowBall(g, r * .55, '#ffffff', 0, 0, 0); void c;
  return g;
}
