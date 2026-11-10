// BETA ONLINE JOBS: the four job masters' own bodies (Roy 06.11: "The archer NPC: make her a really good-looking young woman.
// The warrior NPC: a big, really muscular woman. The wizard NPC: a small kid-like figure with a huge white beard (and
// physically small too). The rogue NPC: a fat guy with black hair and a sword on his side, at the waist.")
// Roy 09.11 (masters v2, his new designs: skillrefs/masters-v2/*.png): each master rebuilt to his picture, same rig, scale and role
//   Atalanta      the archer: a tall athletic woman, dark curls up in a knot with a gold laurel band, gold earrings; a white and
//                 royal-blue chiton with gold meander hems, a gold belt with a purple medallion, gold bracers, dark greaves
//                 rimmed and capped in gold, sandals; a quiver of white-fletched arrows on her back, an ornate recurve bow
//                 with gold laurel and curled gold tips in her left hand
//   Hippolyta     the warrior: x1.24 of V's height, a broad chest and shoulders, thick arms and legs; an Attic helm with a
//                 tall red crest and a gold laurel diadem, long blond braids, blue eyes; a gold-bronze breastplate cut short
//                 over bare abs, a red cloak with a gold key border, red and white pteruges with a gold belt, lion-head gold
//                 greaves, sandals; a long dark spear with a big silver head, a round bronze shield with Medusa and laurel
//   Damnameneus   the mage: an old wizard, short and stocky (x.68, a big head), a huge flowing white beard and white hair, a
//                 gold laurel wreath, blue eyes; a deep-blue hooded cloak sewn with gold stars and edged in gold key, a gold
//                 owl brooch; a white tunic with a gold meander hem, a leather belt with pouches, a scroll and a blue potion,
//                 gold arm bands, sandals; a tall wooden staff with gold fittings, gold laurel leaves and a crescent moon
//                 round a glowing blue orb, two blue banners with an Omega
//   Autolycus     the rogue: a big heavy-set man (a broad chest, a bare scarred belly), long wild black curls and a full black
//                 beard, a scar over one eye, a gold hoop earring; a tattered purple cloak with a gold key border over his
//                 shoulders, a Medusa brooch, a leather bandolier, a wide belt with a big Medusa buckle and pouches, leather
//                 bracers with gold, baggy dark-purple trousers under a tattered tan apron, wrapped sandals; two curved
//                 daggers, one in his right hand, one in the belt (his cloak's colours still shift a little in every talk,
//                 jobcast.js)
// The game's own rig: humanoid() through the cast's kit (cast.js CASTKIT and its exported dressers), pixel-art textures under
// PXART, finished the cast's way (done: baked, outlined). ONLINE ONLY: jobcast.js (PEOPLE) is the one caller. r.markH: the
// height of a quest mark over this one (quests.js; the default is 2.55 x the rig's scale), set where a hat, a crest or a
// small body puts the head elsewhere.
import * as THREE from '../three.module.min.js';
import { mat, box, ball, cone, tcyl, pivot, hangChain } from '../models.js';
import { CASTKIT, kx, turn, chiton, drape, sandals, hem, meander, neckTrim, bust, curls, hairCap, beard, robe, belt, cape, bracer,
  hold, strap, braids, pouch, wrapSkirt, armband, wreath, earrings, torus, scroll } from '../cast.js';
import * as PG from '../pxgods.js';
import { PXART } from '../pxart.js';

const PI = Math.PI, K = CASTKIT;
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const NS = { noShadow: true }, NS0 = { noShadow: false };
// thicker limbs: the meshes on a joint (not the joints, so lengths and poses stay the rig's)
function thick(joints, kx0, kz0 = kx0) { for (const J of joints) for (const c of J.children) if (c.isMesh) { c.scale.x *= kx0; c.scale.z *= kz0; } }
const chestOf = (r) => r.torso.children[1]; // humanoid(): [hips, chest, neck]
// a piece (a cape and its lengths, a skirt) re-dressed in one painted material
const dress = (o, m) => { if (!PXART || !m) return o; o.traverse((q) => { if (q.isMesh && !q.userData.keep) q.material = m; }); return o; };
const dressOne = (q, m) => { if (PXART && m && q) q.material = m; return q; };
// a long braid down the back from the crown: lobes on hinges, swung by the rope physics (as cast.js ponytail, longer)
function backBraid(r, col, band, n = 7, s = .065, at = [0, .24, -.19]) {
  const pv = pivot(r.head, at[0], at[1], at[2]); pv.rotation.x = .25;
  const segs = []; let par = pv;
  for (let i = 0; i < n; i++) {
    const p = i ? pivot(par, 0, -.085, -.004) : pivot(pv, 0, 0, 0); segs.push(p);
    const bc = i % 2 ? shade(col, .86) : col, b = ball(p, s - i * .004, bc, 0, 0, 0, PXART ? 1 : 0, kx('braid', bc)); b.scale.set(1, 1.25, .85); par = p;
  }
  if (band) { tcyl(pv, .045, .045, .03, band, 0, .03, 0, 6, kx('trim', band, NS)); ball(par, .03, band, 0, -.06, 0, 0, kx('gem', band, NS)); }
  hangChain(r, segs, { end: [0, -.08, 0], k: 170, damp: 11, air: .1, rad: .045, sec: .9, lo: -.3, hi: 1.6, side: .5 });
  return pv;
}

// ------------------------------------------------------------------------------------------- the masters' own painted pieces
// (painter specs [key, W, H, paint(c)], as pxgods.js: c.R / c.P / c.W / c.H / c.rnd; the keys start 'mr' so none meets a god's)
const LAUREL = (c, x0, y0, len, dir, G, n = 6) => { // a laurel branch (a stem curving up, paired leaves) in gold G
  const { P } = c; for (let k = 0; k <= len; k++) { const t = k / len, x = x0 + dir * Math.sin(t * 1.3) * len * .35, y = y0 - k; P(x, y, G[1]);
    if (k % Math.max(2, Math.round(len / n)) === 1) for (const s of [-1, 1]) for (let q = 1; q <= 3; q++) { P(x + s * q, y - q + 1, G[q === 3 ? 4 : 3]); P(x + s * q, y - q + 2, G[2]); } }
};
const withOff = (c, ox, oy, rad = 99) => ({ ...c, P: (i, j, col) => { if (Math.hypot(i - 15.5, j - 15.5) <= rad) c.P(i + ox, j + oy, col); } }); // (rad: only a disc of it)
// Hippolyta's shield face (a cylinder cap, 96 x 96, row 0 up): a dark bronze field, a ring of key, two gold laurel branches
// round a gold-rimmed Medusa (the gods' gorgoneion painter, laid in the middle)
const shieldFace = () => ['mrShield', 96, 96, (c) => {
  const { P } = c, T = PG.BZ, Fd = ['#1a1418', '#2e262a', '#463c3e', '#5a4e4c', '#7a6a62', '#9a8a7a'];
  for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) {
    const x = i - 47.5, y = j - 47.5, r = Math.hypot(x, y), a = Math.atan2(y, x) / PI / 2 + .5;
    let col = x + y < -30 && r < 38 ? Fd[3] : Fd[2];
    if (r > 45) col = T[0]; else if (r > 42) col = y < 0 ? T[4] : T[3]; else if (r > 40.5) col = T[1];
    else if (r > 37 && r < 40.5) col = (Math.floor(a * 40) % 2) ^ (r > 38.8 ? 1 : 0) ? PG.AU[3] : PG.AU[1]; // the key ring
    else if (r > 36 && r < 37) col = T[1];
    P(i, j, col);
  }
  for (const d of [0, 1]) { LAUREL(c, 27 + d, 76, 44, -1, PG.AU, 9); LAUREL(c, 68 + d, 76, 44, 1, PG.AU, 9); }
  goldGorgon()[3](withOff(c, 32, 30, 15));
}];
// a lion's face for a greave's knee (16 x 16): a gold mane round a golden muzzle, dark eyes and nose
const lionKnee = () => ['mrLion', 16, 16, (c) => {
  const { P } = c, G = PG.AU;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const x = i - 7.5, y = j - 7.5, r = Math.hypot(x, y * 1.1); P(i, j, r > 7.6 ? G[1] : r > 5.6 ? ((i + j) % 3 ? G[2] : G[1]) : y < -1 ? G[4] : G[3]); }
  for (const [i, j, k] of [[4, 6, 0], [5, 6, 0], [10, 6, 0], [11, 6, 0], [5, 5, 1], [10, 5, 1], [7, 9, 0], [8, 9, 0], [7, 10, 0], [8, 10, 0], [6, 11, 1], [9, 11, 1], [5, 12, 0], [6, 12, 0], [7, 12, 0], [8, 12, 0], [9, 12, 0], [10, 12, 0], [7, 2, 5], [8, 2, 5]]) P(i, j, G[k]);
}];
// a blue banner with a gold Omega and a gold fringe (12 x 28, row 0 the top)
const omegaBanner = () => ['mrOmega', 12, 28, (c) => {
  const { R, P } = c, B = ['#0e1640', '#1a2a6a', '#2a3e98', '#3a56c0'], G = PG.AU;
  R(0, 0, 12, 28, B[2]); R(0, 0, 12, 2, G[3]); R(0, 2, 12, 1, G[1]); R(0, 0, 1, 24, B[1]); R(11, 0, 1, 24, B[1]); R(1, 3, 1, 20, B[3]);
  for (const [i, j] of [[4, 8], [5, 7], [6, 7], [7, 7], [8, 8], [3, 9], [9, 9], [3, 10], [9, 10], [3, 11], [9, 11], [4, 12], [8, 12], [5, 13], [7, 13], [3, 14], [4, 14], [5, 14], [7, 14], [8, 14], [9, 14]]) P(i, j, G[4]);
  R(0, 22, 12, 1, G[1]); R(0, 23, 12, 1, G[3]); for (let x = 0; x < 12; x += 2) { R(x, 24, 1, 4, G[3]); P(x, 27, G[1]); }
}];
// a gold owl medallion (32 x 32 cap): a beaded rim, the owl of Athena standing on a branch
const owlMedal = () => ['mrOwl', 32, 32, (c) => {
  const { P } = c, G = PG.AU;
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const x = i - 15.5, y = j - 15.5, r = Math.hypot(x, y); P(i, j, r > 15 ? G[0] : r > 13 ? ((Math.round(Math.atan2(y, x) * 5) % 2) ? G[5] : G[3]) : r > 12 ? G[1] : x + y < -6 ? G[4] : G[3]); }
  const OWL = ['..X......X..', '..XX....XX..', '..XXXXXXXX..', '.XX..XX..XX.', '.X.oo..oo.X.', '.X.ok..ko.X.', '.XX..XX..XX.', '..XXX..XXX..', '..XX.XX.XX..', '..X.X..X.X..', '..XX.XX.XX..', '...XXXXXX...', '...X....X...', 'XXXXXXXXXXXX'];
  OWL.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') P(10 + i, 9 + j, G[1]); else if (ch === 'o') P(10 + i, 9 + j, G[5]); else if (ch === 'k') P(10 + i, 9 + j, G[0]); }));
}];
// a Medusa face in gold (the rogue's brooch and his belt buckle): the gorgoneion painter recoloured to gold, snakes and all
const goldGorgon = () => ['mrGoldGorgon', 32, 32, (c) => {
  const G = PG.AU, map = { '#1e3a1a': G[1], '#3f7a32': G[2], '#7ab84a': G[4], '#7a3c1c': G[1], '#c88a5a': G[3], '#ecc09a': G[4], '#ffffff': G[5], '#1a0a0a': G[0], '#5a1018': G[0], '#d04050': G[2] };
  PG.gorgon()[3]({ ...c, P: (i, j, col) => c.P(i, j, map[col] || col) });
}];
// a tattered cloth with a gold key border above its torn edge (u round, row 0 the top): the rogue's cloak and apron
const tornKey = (hex, W = 64, H = 64) => ['mrTorn' + hex + W + H, W, H, (c) => {
  const C = PG.R6(hex), G = PG.AU; PG.tatter(C)[3](c);
  const { R, P } = c, hy = H - 16; R(0, hy, W, 7, G[2]); R(0, hy, W, 1, G[4]); R(0, hy + 6, W, 1, G[0]);
  for (let x = 0; x < W; x += 8) { R(x + 1, hy + 2, 5, 1, G[0]); R(x + 5, hy + 2, 1, 3, G[0]); R(x + 3, hy + 4, 3, 1, G[0]); R(x + 3, hy + 3, 1, 1, G[0]); P(x + 2, hy + 1, G[5]); }
}];

// ------------------------------------------------------------------------------------------- Atalanta, the archer
export function makeHuntress() {
  const SK = '#d4986c', WH = '#efeae0', BLUE = '#2e3f9a', GOLD = '#e0ac3a', HAIR = '#3a2018', DARK = '#2e2836', LEA = '#5a3a22', PURPLE = '#7a3a9a';
  const r = K.godBody({ skin: SK, top: BLUE, bottom: WH, eyes: '#6a4a24', brow: '#2a1610', browTilt: .2, liner: '#1a1010', lips: '#b0584e', female: true, scale: 1.05 });
  chestOf(r).scale.x *= .98; thick([r.armL, r.armR], 1.08); thick([r.legL, r.legR], 1.06); // athletic
  // her dark curls gathered up in a knot at the crown, a gold laurel band round them, curls loose at the temples, gold earrings
  hairCap(r, HAIR, { h: .84, locks: 'part' });
  const cm = kx('curl', HAIR, NS);
  for (const [x, y, z, s] of [[0, .47, -.12, .085], [-.08, .44, -.17, .075], [.08, .44, -.17, .075], [0, .4, -.24, .08], [-.06, .53, -.06, .06], [.06, .53, -.07, .06], [0, .55, -.15, .065]]) ball(r.head, s, HAIR, x, y, z, PXART ? 1 : 0, cm);
  for (const sx of [-1, 1]) { const l = tcyl(r.head, .028, .018, .2, HAIR, sx * .2, .07, .05, 5, kx('locks', HAIR)); l.rotation.z = sx * .1; }
  wreath(r, GOLD, .35, null, '#f0c860', .226); earrings(r, GOLD);
  // the chiton: a blue bodice under a white himation drawn over the shoulder, a white skirt with a gold key hem to the knee, a blue
  // panel down its front
  chiton(r, WH, { y1: -.5, trim: GOLD, key: '#8a5a14', folds: shade(WH, .86) }); bust(r, BLUE); neckTrim(r, GOLD);
  drape(r, WH, GOLD, .7, .2, .38);
  const pnl = box(r.torso, .2, .5, .03, BLUE, 0, -.26, .27, PXART ? { material: PG.texMat(PG.cloth(PG.R6(BLUE), { W: 24, H: 48, hem: [PG.AU, 'key'], hemH: 9 })) } : {}); pnl.rotation.x = -.13;
  belt(r, GOLD, .16, null, .06, .21);
  if (PXART) { const md = PG.cy(r.torso, .055, .055, .03, PG.metalMat(PG.AU), 0, .15, .19, 12, NS); md.rotation.set(PI / 2, 0, 0); PG.bl(r.torso, .032, PG.orbMat(PURPLE), 0, .15, .21, 1, NS).scale.set(1, 1, .5); }
  else { ball(r.torso, .05, GOLD, 0, .15, .19, 0, NS); ball(r.torso, .03, PURPLE, 0, .15, .22, 0, NS); }
  bracer(r, GOLD, 'LR', .18); armband(r, GOLD, 'LR');
  // greaves: dark shin guards rimmed and capped in gold over high sandals
  sandals(r, LEA, '#7a4e2a', true);
  for (const Kn of [r.kneeL, r.kneeR]) { turn(tcyl(Kn, .09, .08, .27, DARK, 0, -.13, .006, 8, kx('greave', DARK))); for (const y of [.0, -.26]) tcyl(Kn, .094, .088, .025, GOLD, 0, y, .006, 8, kx('gold', GOLD, NS)); ball(Kn, .07, GOLD, 0, .02, .03, 0, kx('gem', GOLD, NS)).scale.set(1, .9, .7); }
  if (PXART) { PG.quiver(r, DARK, '#f6f4f0', PG.AU); r.bow = PG.bow(r.handL, '#4a2c1a', PG.AU); }
  else { K.quiver(r, DARK, '#f6f4f0'); r.bow = K.bow(r.handL, '#4a2c1a'); }
  // the bow's gold laurel along its limbs and its tips curled in gold
  if (PXART) { const arc = r.bow.children[0], R0 = .55, lm = kx('leaf', GOLD, NS), gm = kx('gold', GOLD, NS);
    for (const t of [0, .9 * PI]) { const cl = torus(arc, .045, .014, GOLD, Math.cos(t) * (R0 + .03), Math.sin(t) * (R0 + .03), 0, { noShadow: true, arc: PI * 1.4 }); if (gm.material) cl.material = gm.material; cl.rotation.z = t + (t ? PI * .2 : -PI * .55); }
    for (const t of [.2, .28, .36, .54, .62, .7]) for (const s of [-1, 1]) { const a = t * PI, lf = box(arc, .05, .016, .08, GOLD, Math.cos(a) * (R0 + .02), Math.sin(a) * (R0 + .02), s * .02, lm); lf.rotation.set(s * .5, 0, a + s * .6); }
    for (const t of [.12, .78]) { const a = t * PI; tcyl(arc, .034, .034, .04, GOLD, Math.cos(a) * R0, Math.sin(a) * R0, 0, 6, gm).rotation.z = a; } }
  if (PXART) PG.seal(r);
  // Roy 07.11: her bow was the wrong way round; the string toward her, the limbs curving away, held where she held it: the
  // bow turned half round its own long axis through the grip (the grip: the arc's middle, x 0 in PG.bow, -.25 in K.bow), and
  // .6 rad short of the half turn, so the string runs just before her body (a full half turn hides it inside her)
  { const gx = PXART ? 0 : -.25, a = Math.PI - .6; r.bow.rotation.y += a; r.bow.position.x += gx * (1 - Math.cos(a)); r.bow.position.z += gx * Math.sin(a); }
  r.markH = 2.75; // (over her knot of curls)
  return K.done(r);
}

// ------------------------------------------------------------------------------------------- Hippolyta, the warrior
const SHIELD_YAW = 2.1; // (its painted face turned out to the front-left, as she carries it in Roy's picture)
export function makeAmazon() {
  const SK = '#d89a72', GOLD = '#e0ac3a', RED = '#a8201c', WH = '#efe8da', HAIR = '#e2b85a', LEA = '#5a3a22';
  const S = 1.24;
  const r = K.godBody({ skin: SK, top: SK, bottom: RED, eyes: '#2a7ad0', brow: '#9a6a2a', browTilt: .26, liner: '#2a1810', lips: '#b05a4c', female: true, jaw: 1, scale: S });
  chestOf(r).scale.x *= 1.3 / .93; chestOf(r).scale.z *= 1.12; // (godBody narrowed a woman's chest: broad here)
  r.torso.children[0].scale.x *= 1.18; // the hips
  for (const A of [r.armL, r.armR]) A.position.x *= 1.16;
  thick([r.armL, r.armR], 1.6, 1.45); thick([r.elbowL, r.elbowR], 1.42, 1.3); thick([r.legL, r.legR], 1.32); thick([r.kneeL, r.kneeR], 1.2);
  for (const L of [r.legL, r.legR]) L.position.x *= 1.15;
  r.head.scale.setScalar(.94); // a big body under a head of the usual size reads as bigger still
  // long blond hair: curls round the face, two thick braids, one more down her back
  hairCap(r, HAIR, { h: .8, locks: 'part' }); braids(r, HAIR, GOLD, 5); backBraid(r, HAIR, GOLD, 7, .078);
  for (const sx of [-1, 1]) ball(r.head, .07, HAIR, sx * .2, .2, .02, 0, kx('curl', HAIR, NS));
  // the bare torso, its abs carved (the painted chest), a gold-bronze breastplate cut short over the bust
  if (PXART) PG.skin(r, SK); else { K.pecs(r, SK, 1.3); K.abs(r, shade(SK, .8)); }
  const bp = turn(tcyl(r.torso, .27, .25, .25, GOLD, 0, .47, 0, 10, PXART ? { material: PG.texMat(PG.cuirass(PG.BZ)) } : {})); bp.scale.z = .78;
  for (const sx of [-1, 1]) { const b = PXART ? PG.bl(r.torso, .12, PG.orbMat(PG.BZ), sx * .1, .44, .13, 1) : ball(r.torso, .12, GOLD, sx * .1, .44, .13, 1); b.scale.set(1.05, .9, .7); }
  tcyl(r.torso, .255, .26, .03, GOLD, 0, .345, 0, 10, kx('gold', '#c9963c', NS)).scale.z = .8; // its lower rim
  for (const A of [r.armL, r.armR]) { const pa = PXART ? PG.bl(A, .125, PG.lamesMat(PG.BZ), 0, .03, 0, 1) : ball(A, .125, GOLD, 0, .03, 0, 1); pa.scale.set(1.15, .72, 1.1); } // shoulder guards
  // an Attic helm: the bowl over her hair, cheek guards, a tall red crest sweeping back, a gold laurel diadem at the brow
  if (PXART) {
    const hm = PG.bl(r.head, .232, PG.texMat(PG.helmBowl(PG.BZ)), 0, .33, -.05, 1); hm.scale.set(1.04, .78, 1.08);
    for (const sx of [-1, 1]) { const ch = PG.bx(r.head, .03, .15, .12, PG.metalMat(PG.BZ), sx * .2, .23, .06); ch.rotation.set(-.1, -sx * .3, 0); }
    PG.bx(r.head, .045, .06, .5, PG.metalMat(PG.BZ), 0, .53, -.05);
    const cr = PG.bl(r.head, .34, PG.texMat(PG.crest(PG.R6(RED))), 0, .68, -.1, 1); cr.scale.set(.13, .62, 1.12);
    const tl = PG.bl(r.head, .18, PG.texMat(PG.crest(PG.R6(RED))), 0, .45, -.36, 1); tl.scale.set(.22, 1.3, .4); tl.rotation.x = .45;
  } else {
    const hm = ball(r.head, .232, GOLD, 0, .33, -.05, 1); hm.scale.set(1.04, .78, 1.08);
    const cr = ball(r.head, .34, RED, 0, .68, -.1, 1); cr.scale.set(.13, .62, 1.12);
  }
  wreath(r, GOLD, .315, null, '#f0c860', .235);
  // the red cloak with a gold key border, the red and white pteruges and skirt, the gold belt
  const cp = cape(r, RED, 1.15, .66, { flare: .16 });
  dress(cp, PXART && PG.texMat(PG.cloth(PG.R6(RED), { W: 48, H: 96, tilt: .05, hem: [PG.AU, 'key'], hemH: 10 })));
  wrapSkirt(r, RED, GOLD, -.62); meander(r, '#8a5a14', -.4, .36, .86);
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, c = i % 2 ? WH : RED; const st = PXART ? PG.bx(r.torso, .085, .32, .03, PG.stripMats(i % 2 ? PG.lift(PG.soft(c)) : PG.R6(c), !(i % 2)), Math.sin(a) * .31, -.13, Math.cos(a) * .25) : box(r.torso, .085, .32, .03, c, Math.sin(a) * .31, -.13, Math.cos(a) * .25); st.rotation.y = a; st.rotation.x = .15 * Math.cos(a); }
  belt(r, GOLD, .08, null, .08, .25); if (PXART) PG.brooch(r.torso, .06, PG.AU, 'bolt', 0, .08, .22, PI / 2);
  // lion-head gold greaves, sandals, gold bracers and arm rings
  K.greaves(r, GOLD); sandals(r, LEA, LEA);
  if (PXART) { const lm = PG.texMat(lionKnee()), gm = PG.metalMat(PG.AU); for (const Kn of [r.kneeL, r.kneeR]) PG.bx(Kn, .16, .15, .06, [gm, gm, gm, gm, lm, gm], 0, -.02, .1); }
  bracer(r, GOLD, 'LR', .18);
  for (const sx of [-1, 1]) tcyl(sx < 0 ? r.armL : r.armR, .1, .095, .04, GOLD, 0, -.13, 0, 8, kx('gold', GOLD, NS)); // arm rings round the biceps
  // the spear (a long dark shaft, gold collars, a big silver head) and the shield (bronze, Medusa and laurel)
  if (PXART) {
    const sp = PG.shaft(r.handR, PG.FE, 2.75, .5, { r: .036, rings: [[.06, PG.AU], [.3, PG.AU], [.94, PG.AU]] }); PG.spearHead(sp, PG.AG, 1.82, 1.7); r.spear = sp;
    const sh = PG.shield(r.elbowL, .46, PG.BZ, null, { face: shieldFace() }); sh.position.set(-.12, -.12, .1); sh.rotation.y = SHIELD_YAW; r.shield = sh;
    PG.seal(r);
  } else {
    const s2 = CASTKIT.roundShield(r.elbowL, .46, GOLD, '#8a5a24', { boss: '#f0d070' }); s2.position.set(-.12, -.12, .1); s2.rotation.y = SHIELD_YAW; r.shield = s2;
    const st = tcyl(r.handR, .036, .04, 2.75, '#2a2420', 0, .5, .03, 5); r.spear = st; cone(r.handR, .09, .4, '#c8ccd4', 0, 2.05, .03, 4);
  }
  r.markH = 2.55 * S + .35; // over the crest
  return K.done(r);
}

// ------------------------------------------------------------------------------------------- Damnameneus, the mage
export function makeDactyl() {
  const SK = '#e6ae88', WH = '#f4f1ea', WH2 = '#d8d4cc', BLUE = '#26307e', GOLD = '#e0ac3a', LEA = '#5a3a22';
  const S = .68;
  const r = K.godBody({ skin: SK, top: WH, bottom: WH, eyes: '#2a7ad8', brow: WH, browTilt: -.1, lips: '#9a5a50', old: true, scale: S });
  r.head.scale.setScalar(1.32); r.head.position.y -= .03; // stocky, the head big for the body
  chestOf(r).scale.x *= 1.16; chestOf(r).scale.z *= 1.1; r.torso.children[0].scale.x *= 1.15;
  for (const A of [r.armL, r.armR]) A.position.x *= 1.12;
  thick([r.armL, r.armR], 1.25); thick([r.elbowL, r.elbowR], 1.2); thick([r.legL, r.legR], 1.3); thick([r.kneeL, r.kneeR], 1.25);
  // the white tunic to the shins, its hem a gold meander; wide white sleeves; gold arm bands at the wrists
  chiton(r, WH, { y1: -.74, trim: GOLD, key: '#8a5a14', folds: WH2, top: .25, bot: .4 });
  for (const A of [r.armL, r.armR]) { ball(A, .1, WH, 0, 0, 0, 0, kx('ball', WH)); turn(tcyl(A, .09, .11, .3, WH, 0, -.16, 0, 8, kx('sleeve', WH))); }
  for (const E of [r.elbowL, r.elbowR]) { tcyl(E, .072, .07, .07, GOLD, 0, -.2, 0, 8, kx('gold', GOLD, NS)); tcyl(E, .074, .074, .02, '#8a5a14', 0, -.2, 0, 8, NS); }
  // the leather belt, its pouches, a scroll and a blue potion
  belt(r, LEA, .1, GOLD, .06, .27); pouch(r, '#6a4428', -1.25); pouch(r, '#7a4e2a', 1.3);
  const sc = scroll(r.torso, '#e8d8a8'); sc.position.set(-.2, .0, .22); sc.rotation.set(0, .5, .25);
  const pot = ball(r.torso, .055, '#3a7cff', .17, -.04, .25, 1, { basic: true, noShadow: true }); pot.scale.set(1, 1.1, 1);
  tcyl(r.torso, .018, .022, .04, '#d8c8a8', .17, .03, .25, 5, NS);
  // white hair round his head, bushy brows
  for (const sx of [-1, 1]) { ball(r.head, .1, WH, sx * .19, .19, -.05, 1).scale.set(.85, 1.15, 1.1); const bw = box(r.head, .1, .04, .035, WH, sx * .075, .265, .2, NS); bw.rotation.z = -sx * .2; }
  ball(r.head, .19, WH, 0, .26, -.08, 1).scale.set(1.12, 1, 1.05);
  for (const [x, y, z] of [[-.13, .38, .05], [.13, .38, .05], [0, .42, .02], [-.07, .41, .1], [.07, .41, .1]]) ball(r.head, .06, x % .1 ? WH : WH2, x, y, z, 0, NS);
  // the beard: full round the face, then a long wavy fall over his chest to below the belt
  r.beardCol = WH; { const h = r.head; ball(h, .17, WH, 0, .1, .1, 1).scale.set(1.1, .82, .85); const b = tcyl(h, .18, .14, .3, WH, 0, -.06, .13, 8); b.scale.z = .72; b.rotation.x = .05;
    for (const sx of [-1, 1]) { const m = box(h, .12, .045, .055, WH2, sx * .06, .125, .205, NS); m.rotation.z = sx * .4; } // the moustache, sweeping out
    if (r.mouth) { r.mouth.position.set(0, .092, .225); r.mouth.material = mat('#5a2a24'); } }
  const fall = pivot(r.torso, 0, .58, .2), BM = NS0;
  for (const [rt, rb, h, y] of [[.15, .18, .36, 0], [.18, .17, .32, -.34], [.17, .1, .3, -.64]]) { const m = tcyl(fall, rt, rb, h, WH, 0, y - h / 2, .04 - y * .06, 9, BM); m.scale.z = .5; m.rotation.x = -.06; }
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) ball(fall, .062 - i * .006, i % 2 ? WH2 : WH, sx * (.15 - i * .02), -.16 - i * .2, .07 - i * .01, 0); // curls at its edges
  ball(fall, .08, WH, 0, -.92, .1, 1).scale.set(1.1, 1.3, .8); // its curled tip
  for (let i = 0; i < 5; i++) box(fall, .012, .7, .01, WH2, (i - 2) * .06, -.45, .13 - Math.abs(i - 2) * .02, NS).rotation.x = -.06; // strands
  wreath(r, GOLD, .34, null, '#f0c860', .23);
  // the deep-blue cloak: over both shoulders and down to his heels, sewn with gold stars, edged in gold key; its hood up behind
  // his head (the face and the wreath free), a gold owl brooch at his right shoulder
  const starM = PXART && PG.texMat(PG.starCloth(PG.R6(BLUE), { W: 48, H: 96, hem: PG.AU }));
  const cp = cape(r, BLUE, 1.32, .72, { flare: .2 }); dress(cp, starM);
  for (const sx of [-1, 1]) { const s = box(r.torso, .07, 1.2, .32, BLUE, sx * .36, -.05, -.02, starM ? { material: starM } : {}); s.rotation.z = sx * .08; } // its sides, falling past his arms
  const hd = ball(r.head, .275, BLUE, 0, .25, -.1, 1, starM ? { material: starM } : kx('hood', BLUE)); hd.scale.set(1.08, 1.1, 1);
  const pk = cone(r.head, .14, .36, BLUE, 0, .44, -.32, 6, kx('hood', BLUE)); pk.rotation.x = -1.15; // its peak, falling back
  const rim = torus(r.head, .262, .022, GOLD, 0, .25, .02, { noShadow: true, arc: PI * 1.1 }); rim.rotation.set(-.35, 0, -PI * .05); if (PXART) rim.material = kx('gold', GOLD).material;
  if (PXART) { const ow = PG.cy(r.torso, .075, .075, .03, [PG.metalMat(PG.AU), PG.texMat(owlMedal()), PG.texMat(owlMedal())], .2, .5, .19, 12, NS); ow.rotation.set(PI / 2 - .25, PI / 2, 0); }
  else ball(r.torso, .07, GOLD, .2, .5, .19, 0, NS);
  sandals(r, '#5a3a22', '#7a4e2a');
  // the staff: taller than him, gold collars and a gold cup at the top, laurel leaves and a crescent moon round a glowing blue
  // orb, two blue banners with an Omega hanging from it
  const st = PXART ? PG.shaft(r.handR, PG.WD, 2.5, .38, { r: .038, rings: [[.03, PG.AU], [.12, PG.AU], [.42, PG.AU], [.97, PG.AU]] }) : null;
  const stf = st || (() => { const g = new THREE.Group(); r.handR.add(g); tcyl(g, .038, .044, 2.5, '#6a4a2a', 0, .38, .03, 5); return g; })();
  const top = 1.63, gm = kx('gold', GOLD);
  tcyl(stf, .1, .05, .1, GOLD, 0, top, .03, 8, gm); tcyl(stf, .06, .06, .08, GOLD, 0, top - .1, .03, 8, gm);
  if (PXART) { const cr = PG.crescent(stf, GOLD, .1, top + .18, .03, 1.6); cr.rotation.z = PI * .55; } else { const cr = torus(stf, .16, .03, GOLD, .1, top + .18, .03, { arc: PI }); cr.rotation.z = -PI / 2; }
  const lm = kx('leaf', GOLD, NS);
  for (let i = 0; i < 5; i++) { const lf = box(stf, .05, .016, .12, GOLD, -.08 - i * .02, top + .1 + i * .07, .03, lm); lf.rotation.set(.3, 0, .9 - i * .15); }
  const orb = ball(stf, .1, '#7ad0ff', 0, top + .17, .03, 1, { basic: true, noShadow: true });
  const halo = ball(stf, .16, '#4a9cff', 0, top + .17, .03, 1, { basic: true, noShadow: true }); halo.material = halo.material.clone(); Object.assign(halo.material, { transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending }); halo.userData.fx = true; halo.userData.keep = true;
  const bm = PXART ? { material: PG.texMat(omegaBanner()) } : {};
  for (const [x, z, s] of [[-.13, .0, 1], [.13, .06, .8]]) { const bn = box(stf, .12 * s, .3 * s, .012, '#2a3e98', x, top - .22 * s, z + .03, bm); bn.rotation.y = x < 0 ? .4 : -.3; }
  r.flames = [orb, halo]; r.tick = K.flamesTick; r.staff = stf;
  if (PXART) PG.seal(r);
  r.markH = 2.05; // over the hood
  return K.done(r);
}

// ------------------------------------------------------------------------------------------- Autolycus, the rogue
export function makeFatRogue() {
  const SK = '#c98a62', HAIR = '#141218', CL = '#5b3a5e', CL2 = '#3a2440', LEA = '#4a3020', GOLD = '#d9a83a', TAN = '#c8a878', PANTS = '#3a2a4a';
  const r = K.godBody({ skin: SK, top: SK, bottom: PANTS, legs: PANTS, eyes: '#2a1a12', brow: HAIR, browTilt: .3, lips: '#8a4a42', scale: 1.08 });
  const chest = chestOf(r); chest.scale.x *= 1.38; chest.scale.z *= 1.2;
  r.torso.children[0].scale.x *= 1.4; r.torso.children[0].scale.z *= 1.25;
  for (const A of [r.armL, r.armR]) A.position.x *= 1.28;
  thick([r.armL, r.armR], 1.45); thick([r.elbowL, r.elbowR], 1.3); thick([r.legL, r.legR], 1.6); thick([r.kneeL, r.kneeR], 1.3);
  for (const L of [r.legL, r.legR]) L.position.x *= 1.2;
  r.skull.scale.x *= 1.1; ball(r.head, .16, SK, 0, .06, .04, 1).scale.set(1.15, .6, 1); // a round face, a soft double chin
  // long wild black curls to his shoulders, a full black beard, a scar over his left eye, a gold hoop in his right ear
  curls(r, HAIR, { n: 9, s: .072 });
  const cm = kx('curl', HAIR, NS);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) ball(r.head, .08 - i * .004, HAIR, sx * (.21 + i * .012), .19 - i * .1, -.08 - i * .025, 0, cm);
  for (let i = 0; i < 4; i++) ball(r.head, .085, HAIR, (i - 1.5) * .1, .02 - (i % 2) * .05, -.2, 0, cm);
  beard(r, HAIR, .15, 1.02, { mouth: '#7a3a34' });
  { const sc = box(r.head, .016, .13, .012, '#8a2a24', .075, .22, .205, NS); sc.rotation.z = -.25; }
  const hoop = torus(r.head, .03, .009, GOLD, -.215, .1, .02, NS); hoop.rotation.y = PI / 2; if (PXART) hoop.material = kx('gold', GOLD).material;
  // the big bare belly (the painted torso under it), a scar across it
  if (PXART) PG.skin(r, SK);
  const belly = ball(r.torso, .3, SK, 0, .16, .06, 1, kx('pec', SK)); belly.scale.set(1.22, .95, .92);
  { const s = box(r.torso, .2, .014, .01, '#a0483c', -.04, .26, .41, NS); s.rotation.z = .35; }
  // the baggy trousers, the tattered tan apron over them, the wide belt with its Medusa buckle and pouches
  const pt = tcyl(r.torso, .34, .4, .4, PANTS, 0, -.2, 0, 10, kx('wrap', PANTS)); pt.scale.z = .88;
  const ap = box(r.torso, .3, .62, .03, TAN, .02, -.32, .37, PXART ? { material: PG.texMat(tornKey(TAN, 32, 64)) } : {}); ap.rotation.x = -.12;
  const bl = turn(tcyl(r.torso, .37, .37, .1, LEA, 0, .02, .02, 12, kx('belt', LEA))); bl.scale.z = .95;
  if (PXART) { const bk = PG.cy(r.torso, .095, .095, .035, [PG.metalMat(PG.AU), PG.texMat(goldGorgon()), PG.texMat(goldGorgon())], 0, .02, .37, 14, NS); bk.rotation.set(PI / 2, PI / 2, 0); }
  else ball(r.torso, .08, GOLD, 0, .02, .37, 0, NS);
  for (const [x, z] of [[-.22, .3], [.3, .24], [.36, .0]]) { const pu = box(r.torso, .1, .11, .06, '#6a4428', x, -.06, z, kx('pouch', '#6a4428')); pu.rotation.y = Math.atan2(x, z); }
  // the bandolier from his right shoulder across his chest to the belt, buckled
  strap(r.torso, [.26, .62, .12], [-.3, .08, .34], .07, .025, LEA);
  box(r.torso, .07, .07, .02, GOLD, .14, .5, .25, kx('plate', GOLD, NS)).rotation.z = -.8;
  // the tattered purple cloak over his shoulders with its gold key border, pinned with a gold Medusa on his chest; it falls in a
  // heavy fold off his left shoulder too
  const tm = PXART && PG.texMat(tornKey(CL, 64, 96));
  const cp = cape(r, CL, 1.2, .8, { flare: .14 }); dress(cp, tm);
  for (const sx of [-1, 1]) { const s = box(r.torso, .05, 1.05, .26, CL, sx * .47, -.05, -.08, tm ? { material: tm } : {}); s.rotation.z = sx * .14; }
  drape(r, CL, null, -.68, .2, .42); // (the cloth over his left shoulder and across his back)
  for (const sx of [-1, 1]) { const sh = ball(r.torso, .16, CL, sx * .33, .6, -.04, 1, tm ? { material: tm } : kx('ball', CL)); sh.scale.set(1.2, .65, 1.25); }
  if (PXART) { const br = PG.cy(r.torso, .075, .075, .03, [PG.metalMat(PG.AU), PG.texMat(goldGorgon()), PG.texMat(goldGorgon())], .2, .52, .27, 12, NS); br.rotation.set(PI / 2 - .3, PI / 2, 0); }
  // leather bracers with gold bands, wrapped sandals
  bracer(r, LEA, 'LR', .2); for (const E of [r.elbowL, r.elbowR]) for (const y of [-.08, -.24]) tcyl(E, .072, .068, .022, GOLD, 0, y, 0, 8, kx('gold', GOLD, NS));
  sandals(r, '#3a2416', '#5a3a22', true);
  // two curved daggers: one in his right hand, its tip down, the other in the belt at his right hip
  const knife = (p) => { const g = new THREE.Group(); p.add(g);
    tcyl(g, .022, .024, .13, '#3a2418', 0, 0, 0, 6, kx('belt', '#3a2418')); box(g, .12, .022, .04, GOLD, 0, -.07, 0, kx('plate', GOLD, NS)); ball(g, .025, GOLD, 0, .08, 0, 0, kx('gem', GOLD, NS));
    if (PXART) { const b = PG.quad(g, .34, .12, PG.cutMat(PG.curveBlade(PG.AG)), .03, -.25, 0); b.rotation.z = -PI / 2; }
    else box(g, .05, .3, .015, '#c8ccd4', .02, -.22, 0);
    return g; };
  const d1 = knife(r.handR); d1.position.set(0, -.02, .05); d1.rotation.set(.15, 0, 0);
  const d2 = knife(r.torso); d2.position.set(.3, .12, .3); d2.rotation.set(.2, .3, .35);
  if (PXART) PG.seal(r);
  r.markH = 2.7;
  return K.done(r);
}
