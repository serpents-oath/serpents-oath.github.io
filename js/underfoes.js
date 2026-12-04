// The Underworld's own monsters (the owner: "special monsters in the Underworld, not the same ones as on the map").
// Five kinds, each with its own rig, animation and a special attack with a red telegraph on the floor:
//   thirster     Thirsting Shade  (צל צמא)       hooded wraith; a grasping lunge down a short lane that drinks her life
//   boneHoplite  Bone Hoplite     (הופליט עצמות)  dead hoplite with shield and spear; braces, then charges down a lane
//   erinys       Erinys           (אריניה)        winged fury with scourge and torch; rises and dives down a lane, flings fire
//   emberHound   Ember Hound      (כלב גחלים)     hound of Tartarus with a burning mane; leaps into a circle that keeps burning
//   lampad       Lampad           (למפאדה)        Hecate's torch-nymph; lobs violet fire, and her torch flares round her
// They spawn in place of the overworld kinds in the Underworld's fights (story.js) and as Kampe's summons (boss.js), with
// about the strength of what they replace (shade, skeleton, harpy, hound).
// A special runs as the enemy state 'sp' (UnderFoe below): the base AI leaves that state alone, so the timers,
// knockback, stun and death of Enemy all still apply, and the base melee, leap and ranged attacks work as before.
import * as THREE from './three.module.min.js';
import { Enemy, ETYPES, angTo, lerpAng } from './entities.js';
import { box, tcyl, ball, cone, pivot, finish } from './models.js';
import { SHOTS } from './projectiles.js';
import { audio, BATTLE_OF } from './audio.js';
import { t } from './i18n.js';
import { L } from './text.js';
import { PXART, pxDress } from './pxfoes.js';
import { vround, vskin, setRopeCamera, tickRopes, autoTail, hairLocks, VFOES } from './foestyle.js'; // round 33: the new V look

const TAU = Math.PI * 2, tmp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();
const cl = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k;
const NS = { noShadow: true }, GLOW = { basic: true, noShadow: true };
const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const angDiff = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };

// ================================================================== rig kit
// a tapered limb from point a to point b
function seg(parent, a, b, r1, r2, color, sides = 6, opts) {
  _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const m = tcyl(parent, r2, r1, _v.length(), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, sides, opts);
  m.quaternion.setFromUnitVectors(UP, _v.normalize()); return m;
}
function base(scale = 1) {
  const root = new THREE.Group(), body = pivot(root, 0, 0, 0);
  root.scale.setScalar(scale);
  return { root, body, t: Math.random() * 10, phase: Math.random() * TAU, gw: 0, P: {}, s: { scale } };
}
// wind-up progress 0..1 from the countdown the engine passes (-1 when there is none)
function wind(r, st) {
  if (st.windup == null || st.windup < 0) { r.wuMax = 0; return -1; }
  r.wuMax = Math.max(r.wuMax || 0, st.windup, .05); return cl(1 - st.windup / r.wuMax);
}
// ease the current pose toward the target W (r.P keeps the current one)
function settle(r, W, dt, rate = .002) {
  const k = 1 - Math.pow(rate, dt), P = r.P;
  for (const key in W) {
    const w = W[key];
    if (Array.isArray(w)) { const a = P[key] ||= w.slice(); for (let i = 0; i < w.length; i++) a[i] += (w[i] - a[i]) * k; }
    else P[key] = P[key] == null ? w : P[key] + (w - P[key]) * k;
  }
  return P;
}
// walk/run cycle: gw (0 idle .. 1 moving) and the phase
function gait(r, dt, st, rate) { r.gw += ((st.moving ? 1 : 0) - r.gw) * (1 - Math.pow(.004, dt)); r.phase += dt * rate * (st.moving ? Math.max(.5, Math.min(2.2, st.speed ?? 1)) : .4); return r.gw; }
// the warning star on a weapon: it pops as a wind-up starts and flickers again just before the blow lands
let _star = null;
const starTex = () => _star ??= (() => {
  const c = document.createElement('canvas'), n = 32, h = 16; c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(h, 0); g.lineTo(h + 3, h - 3); g.lineTo(n, h); g.lineTo(h + 3, h + 3); g.lineTo(h, n); g.lineTo(h - 3, h + 3); g.lineTo(0, h); g.lineTo(h - 3, h - 3); g.closePath(); g.fill(); g.fillRect(h - 4, h - 4, 8, 8);
  const tx = new THREE.CanvasTexture(c); tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; return tx;
})();
function glint(r, parent, x, y, z, size = .7, color = '#fff3b0') {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), color, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  sp.position.set(x, y, z); sp.visible = false; sp.renderOrder = 20; sp.userData.size = size; sp.userData.fx = sp.userData.outline = true;
  parent.add(sp); (r.glints ||= []).push(sp); return sp;
}
function tickGlint(r, w) {
  for (const s of r.glints || []) {
    if (w < 0) { s.visible = false; continue; }
    const k = Math.max(Math.sin(cl(w / .55) * Math.PI), w > .82 ? Math.abs(Math.sin(w * 40)) * .55 : 0);
    s.visible = k > .02; s.scale.setScalar(s.userData.size * 1.3 * (.25 + k)); s.material.rotation = w * 2.4;
  }
}
// soft additive glow (flames, eyes): one radial texture
let _glowTex = null;
const glowTex = () => _glowTex ??= (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();
const glowMats = new Map();
function halo(parent, color, size, x = 0, y = 0, z = 0, op = .6) {
  const key = color + op; if (!glowMats.has(key)) glowMats.set(key, new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  const s = new THREE.Sprite(glowMats.get(key)); s.scale.setScalar(size); s.position.set(x, y, z); s.userData.fx = s.userData.outline = true; s.userData.size = size; parent.add(s); return s;
}
// a flame: an outer and an inner cone, flickering (r.flames)
function flame(r, parent, h, outer, inner, y = 0) {
  const f = pivot(parent, 0, y, 0), w = h * .3, tongues = [];
  ball(f, w * .85, outer, 0, w * .5, 0, 0, GLOW).scale.set(1, .9, 1); // a round foot
  for (let i = 0; i < 3; i++) { // three tongues leaning apart, each licking up at its own pace
    const a = i / 3 * TAU + .5, tp = pivot(f, Math.sin(a) * w * .3, w * .35, Math.cos(a) * w * .3); tp.rotation.set(Math.cos(a) * .2, 0, -Math.sin(a) * .2);
    cone(tp, w * .5, h * (.6 + i * .14), outer, 0, h * (.3 + i * .07), 0, 4, GLOW); tongues.push(tp);
  }
  cone(f, w * .55, h * .7, inner, 0, h * .38, 0, 4, GLOW); ball(f, w * .5, inner, 0, w * .45, 0, 0, GLOW); // the hot core
  (r.flames ||= []).push({ f, tongues, ph: Math.random() * 9 }); return f;
}
function tickFlames(r, k = 1) {
  for (const F of r.flames || []) {
    const T = r.t * 11 + F.ph; F.f.scale.set(k, k * (1 + Math.sin(T) * .1), k);
    F.tongues.forEach((tp, i) => { tp.scale.y = 1 + Math.sin(T * (1 + i * .37) + i * 2.1) * .28; tp.rotation.y = Math.sin(T * .4 + i) * .4; });
  }
}

// ================================================================== THIRSTING SHADE
// A hooded wraith in an ash-grey shroud that ends in rags instead of feet. Long arms with grey fingers reach ahead of
// it; under the hood a sunken face, two cold pin-point eyes and a mouth that hangs open (the dead thirst for the
// living's blood, as in the Odyssey).
export function makeThirster() {
  const r = base(1.05), SH = '#5a566c', SH2 = '#3a3648', SK = '#b9b2a2', SKD = '#7f786a', DK = '#0b0910', EYE = '#c8faff';
  const B = r.body;
  tcyl(B, .23, .36, .82, SH, 0, .8, 0, 8).scale.z = .85; // the shroud
  r.rags = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU, p = pivot(B, Math.sin(a) * .29, .42, Math.cos(a) * .25), len = .3 + (i * 37 % 5) * .06; p.rotation.y = a;
    box(p, .15, len, .03, i % 2 ? SH : SH2, 0, -len / 2, 0); cone(p, .06, .14, i % 2 ? SH : SH2, 0, -len - .05, 0, 3).rotation.x = Math.PI;
    r.rags.push({ p, ph: i * 1.7 });
  }
  const torso = pivot(B, 0, 1.18, 0); r.torso = torso;
  tcyl(torso, .2, .25, .44, SH, 0, .18, 0, 8).scale.z = .8;
  box(torso, .52, .12, .26, SH2, 0, .37, -.02);
  for (let i = 0; i < 3; i++) box(torso, .44 - i * .1, .035, .02, SH2, 0, .06 + i * .1, .19, NS); // folds
  const head = pivot(torso, 0, .46, .07); r.head = head;
  const hood = ball(head, .21, SH2, 0, .12, -.03, 1); hood.scale.set(1, 1.15, 1.12);
  cone(head, .11, .32, SH2, 0, .3, -.15, 5).rotation.x = -1;
  box(head, .25, .29, .05, DK, 0, .1, .14); // the hood's dark opening
  const fc = ball(head, .115, SK, 0, .08, .12, 1, { emissive: '#22262c' }); fc.scale.set(.85, 1.25, .6);
  for (const sx of [-1, 1]) {
    box(head, .055, .05, .02, DK, sx * .045, .13, .18, NS);
    box(head, .02, .02, .01, EYE, sx * .045, .13, .192, GLOW);
    box(head, .03, .06, .02, SKD, sx * .07, .06, .16, NS); // hollow cheeks
  }
  r.eyeGlow = halo(head, '#9feaff', .32, 0, .13, .2, .5);
  const jaw = pivot(head, 0, .07, .17); r.jaw = jaw; box(jaw, .055, .09, .02, DK, 0, -.045, .01, NS); // the gaping mouth
  r.arms = [];
  for (const sx of [-1, 1]) {
    const A = pivot(torso, sx * .26, .36, 0);
    tcyl(A, .062, .05, .3, SH, 0, -.15, 0, 6); box(A, .1, .12, .1, SH2, 0, -.3, 0); // a ragged sleeve
    const E = pivot(A, 0, -.3, 0);
    tcyl(E, .034, .026, .44, SK, 0, -.22, 0, 5);
    const H = pivot(E, 0, -.45, 0); box(H, .07, .08, .04, SK, 0, -.03, 0);
    for (let i = 0; i < 4; i++) cone(H, .014, .22, SKD, (i - 1.5) * .022, -.16, .01, 3).rotation.x = Math.PI + .25;
    r.arms.push({ A, E, H, sx });
  }
  glint(r, r.arms[1].H, 0, -.2, .05, .6, '#c8faff');
  if (PXART) { // pixel art: a rotting shroud, bone-grey hands, a grave-rope belt, a broken manacle on each wrist
    const RP = '#6a5a44', IR = '#4a4850';
    tcyl(torso, .255, .262, .045, RP, 0, -.03, 0, 10).scale.z = .82;
    for (const [x, l] of [[.08, .26], [.13, .2]]) box(torso, .03, l, .03, RP, x, -.03 - l / 2, .19).rotation.z = x - .1;
    for (const { E } of r.arms) { tcyl(E, .05, .05, .07, IR, 0, -.37, 0, 8); box(E, .018, .05, .03, IR, 0, -.35, -.06).rotation.x = .5; }
    pxDress(r, { [SH]: ['rag', { rot: '#3e5240' }], [SH2]: ['rag', { rot: '#2c3a30' }], [SK]: 'bone', [SKD]: 'bone', [EYE]: 'eye', [RP]: 'rope', [IR]: ['metal', { rust: '#7a4a2c' }] });
  }
  return finish(r);
}
export function animThirster(r, dt, st) {
  r.t += dt; const T = r.t, mv = gait(r, dt, st, 4), w = wind(r, st), at = st.attackT ?? -1, sp = st.sp === 'grasp' ? st.spPh : null;
  const W = { lean: .25 + mv * .3, aX: -.75 - mv * .25 + Math.sin(T * 1.3) * .08, aZ: .2, eX: -.5, hX: -.1, jaw: .3 + Math.sin(T * 2) * .1, float: .28, spin: 0 };
  if (w >= 0) Object.assign(W, { aX: lerp(-.8, -2.6, ease(w * 1.3)), aZ: .35, eX: -.7, lean: .05, hX: -.3, jaw: .8 });
  if (at >= 0) { const k = ease(at / .45); Object.assign(W, { aX: lerp(-2.6, -.3, k), aZ: .15, eX: lerp(-.7, -.1, k), lean: lerp(.05, .6, k), hX: .2, jaw: 1 }); }
  if (sp === 'wind') Object.assign(W, { aX: -1.5, aZ: 1.15, eX: -.25, lean: -.25, hX: -.45, jaw: 1.2, float: .45 }); // arms thrown wide, head back: the wail before it lunges
  else if (sp === 'go') Object.assign(W, { aX: -1.6, aZ: .12, eX: 0, lean: 1, hX: .35, jaw: 1.2, float: .35 });
  else if (sp === 'latch') Object.assign(W, { aX: -1.35, aZ: -.25, eX: -1, lean: .7, hX: .3, jaw: 1.3, float: .3 });
  else if (sp === 'rec') Object.assign(W, { aX: -.5, aZ: .3, eX: -.3, lean: .5, hX: .2, jaw: .5 });
  if (st.flinch) { W.lean -= st.flinch * 1.4; W.hX -= st.flinch; }
  const P = settle(r, W, dt, sp === 'go' || at >= 0 ? .00002 : .003);
  r.body.position.y = P.float + Math.sin(T * 1.7) * .07; r.body.rotation.z = Math.sin(T * .9) * .04 + (st.stagger ? Math.sin(st.stagger * 30) * .12 : 0);
  r.torso.rotation.x = P.lean; r.head.rotation.x = P.hX - P.lean * .5; r.jaw.rotation.x = 0; r.jaw.scale.y = .6 + P.jaw * .7;
  for (const { A, E, sx } of r.arms) { A.rotation.set(P.aX + Math.sin(T * 2.1 + sx) * .05, 0, -sx * P.aZ); E.rotation.x = P.eX; }
  for (const g of r.rags) { g.p.children[0] && (g.p.rotation.x = Math.sin(T * 2.4 + g.ph) * .2 - mv * .35); }
  r.eyeGlow.scale.setScalar(r.eyeGlow.userData.size * (1 + (sp === 'wind' ? .8 : 0) + Math.sin(T * 5) * .1));
  tickGlint(r, w); tickRopes(r, dt); // round 33: tails and hair
}

// ================================================================== BONE HOPLITE
// One of the dead who never stopped standing in the line: a skeleton in a blackened bronze panoply, a Corinthian helm
// with a black crest and ember eyes in its slits, a great round shield with Hades' bident on it, a long spear.
function biped(r, hipY = .9) {
  const hip = pivot(r.body, 0, hipY, 0), torso = pivot(hip, 0, 0, 0), head = pivot(torso, 0, .68, 0);
  const legL = pivot(hip, -.11, -.02, 0), legR = pivot(hip, .11, -.02, 0), kneeL = pivot(legL, 0, -.44, 0), kneeR = pivot(legR, 0, -.44, 0);
  const armL = pivot(torso, -.29, .56, 0), armR = pivot(torso, .29, .56, 0), elbowL = pivot(armL, 0, -.3, 0), elbowR = pivot(armR, 0, -.3, 0);
  const handL = pivot(elbowL, 0, -.32, .02), handR = pivot(elbowR, 0, -.32, .02);
  return Object.assign(r, { hip, torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handL, handR, hipY });
}
export function makeBoneHoplite() {
  const r = biped(base(1.12)), B = '#d6ccb2', Bd = '#a59a7e', Z = '#5c4630', Z2 = '#8a6a40', ZD = '#3a2a1c', BK = '#17131a', RED = '#7a1a18', EY = '#ff5a1a';
  const { torso, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handR, hip } = r;
  // legs: bone, with dark bronze greaves
  for (const [Lg, K] of [[legL, kneeL], [legR, kneeR]]) {
    tcyl(Lg, .038, .03, .44, B, 0, -.22, 0, 5); ball(K, .048, B, 0, 0, 0, 0, NS);
    tcyl(K, .03, .026, .4, Bd, 0, -.2, 0, 5); tcyl(K, .066, .05, .28, Z, 0, -.2, .015, 7); box(K, .08, .05, .18, B, 0, -.415, .045);
  }
  box(hip, .26, .08, .14, B, 0, .02, 0);
  for (let i = 0; i < 10; i++) { const a = (i / 10 - .5) * 4.6, s = box(hip, .085, .24, .03, i % 2 ? '#3a2a1e' : '#24190f', Math.sin(a) * .17, -.12, Math.cos(a) * .14); s.rotation.set(.2 * Math.cos(a), a, 0); }
  // a blackened muscle cuirass, the spine and ribs showing at the sides
  tcyl(torso, .03, .04, .6, Bd, 0, .32, -.06, 5);
  const cu = tcyl(torso, .24, .2, .44, Z, 0, .33, 0, 8); cu.scale.z = .74;
  for (const sx of [-1, 1]) { box(torso, .13, .1, .04, Z2, sx * .07, .43, .15, NS); box(torso, .1, .025, .02, ZD, sx * .07, .3, .16, NS); }
  box(torso, .5, .05, .2, Z2, 0, .57, 0);
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) box(torso, .035, .02, .16, B, sx * .245, .2 + i * .07, -.02, NS); // ribs past the plate
  // a torn black cloak from the shoulders
  const cape = pivot(torso, 0, .57, -.13); r.cape = cape;
  for (const [x, h, c] of [[-.15, .62, BK], [-.03, .74, '#221c24'], [.1, .66, BK], [.2, .52, '#221c24']]) { box(cape, .13, h, .025, c, x, -h / 2, 0); cone(cape, .065, .12, c, x, -h - .05, 0, 3).rotation.x = Math.PI; }
  // skull and helm
  tcyl(torso, .03, .035, .12, Bd, 0, .63, 0, 5);
  ball(head, .14, B, 0, .16, .01, 1).scale.set(1, 1.05, 1.05);
  const jaw = pivot(head, 0, .08, .03); r.jaw = jaw; box(jaw, .13, .045, .1, B, 0, -.02, .05); box(jaw, .1, .02, .02, '#f4ecd8', 0, .01, .1, NS);
  ball(head, .18, Z, 0, .22, -.01, 1).scale.set(1.02, .92, 1.12);
  for (const sx of [-1, 1]) { box(head, .045, .17, .14, Z, sx * .125, .12, .07); box(head, .06, .022, .02, '#0a0608', sx * .055, .18, .175, NS); box(head, .04, .016, .01, EY, sx * .055, .18, .186, GLOW); }
  box(head, .03, .1, .03, Z2, 0, .14, .19); box(head, .3, .04, .06, Z2, 0, .26, .13);
  r.eyeGlow = halo(head, '#ff6a2a', .3, 0, .18, .2, .55);
  box(head, .05, .08, .05, Z2, 0, .4, -.02);
  for (let i = 0; i < 8; i++) { const a = -1.3 + i * .38, rr = .21, h = .16 + (i > 1 && i < 6 ? .06 : 0); const c = box(head, .06, h, .1, i === 3 ? RED : i % 2 ? BK : '#2a2230', 0, .36 + Math.cos(a) * rr, -.03 + Math.sin(a) * rr * 1.1); c.rotation.x = a; }
  // arms: bone, a bronze bracer
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) {
    ball(A, .06, B, 0, 0, 0, 0); tcyl(A, .033, .028, .3, B, 0, -.15, 0, 5);
    ball(E, .04, B, 0, 0, 0, 0, NS); tcyl(E, .028, .023, .3, Bd, 0, -.15, 0, 5); tcyl(E, .05, .044, .13, Z, 0, -.21, 0, 6); box(E, .06, .08, .05, B, 0, -.32, .01);
  }
  ball(armR, .11, Z, .02, .03, 0, 1).scale.set(1.15, .65, 1.1); ball(armL, .11, Z, -.02, .03, 0, 1).scale.set(1.15, .65, 1.1);
  // the shield on the left forearm: dark bronze, a bright rim, Hades' bident painted in bone white
  const sh = pivot(elbowL, -.07, -.17, 0); r.shield = sh; const sd = pivot(sh, 0, 0, .1); // turned to face ahead by the animation
  const d = tcyl(sd, .5, .5, .06, Z, 0, 0, 0, 14); d.rotation.x = Math.PI / 2;
  const rim = tcyl(sd, .53, .53, .04, Z2, 0, 0, -.01, 14); rim.rotation.x = Math.PI / 2;
  const fld = tcyl(sd, .38, .38, .02, '#2a1c14', 0, 0, .035, 12); fld.rotation.x = Math.PI / 2;
  box(sd, .05, .5, .02, '#e8dcc0', 0, -.04, .05, NS); box(sd, .24, .05, .02, '#e8dcc0', 0, .12, .05, NS);
  for (const sx of [-1, 1]) { box(sd, .05, .16, .02, '#e8dcc0', sx * .1, .22, .05, NS); cone(sd, .035, .08, '#e8dcc0', sx * .1, .33, .05, 3, NS); }
  // the spear (dory): ash shaft, a bronze leaf head forward, a butt spike behind
  const sp = pivot(handR, 0, -.02, .02); r.spear = sp;
  box(sp, .045, .045, 2.5, '#4a3424', 0, 0, .55);
  box(sp, .08, .025, .3, Z2, 0, 0, 1.92); cone(sp, .045, .16, Z2, 0, 0, 2.14, 4, NS).rotation.x = Math.PI / 2;
  cone(sp, .03, .2, Z, 0, 0, -.78, 4, NS).rotation.x = -Math.PI / 2;
  glint(r, sp, 0, 0, 2.1, .75, '#ffd8a0');
  if (PXART) { // pixel art: cracked bone, blackened bronze gone green, a gold wave inlaid round the cuirass and helm, a riveted shield
    d.userData.px = ['disc', { rivets: 14, rust: '#4a7a62' }]; d.userData.pxWH = [56, 56];
    fld.userData.px = ['disc', { ring: 1, rivets: 0, rust: '#4a7a62' }]; fld.userData.pxWH = [48, 48]; cu.userData.px = ['metal', { rust: '#4a7a62', gild: '#c89a40' }];
    pxDress(r, { [B]: 'bone', [Bd]: 'bone', '#f4ecd8': 'bone', '#e8dcc0': 'bone', [Z]: ['metal', { rust: '#4a7a62' }], [Z2]: ['metal', { rust: '#56866c' }], [ZD]: 'metal',
      [BK]: ['rag', { rot: '#2a2a3a' }], '#221c24': 'rag', '#2a2230': 'hair', [RED]: 'hair', '#3a2a1e': 'leather', '#24190f': 'leather', '#4a3424': 'wood', [EY]: 'eye' });
  }
  return finish(r);
}
export function animHoplite(r, dt, st) {
  r.t += dt; const T = r.t, mv = gait(r, dt, st, st.sp === 'charge' && st.spPh === 'go' ? 12 : 8.5), w = wind(r, st), at = st.attackT ?? -1, sp = st.sp === 'charge' ? st.spPh : null;
  const s = Math.sin(r.phase) * r.gw, c = Math.cos(r.phase), cR = Math.max(0, c) * r.gw, cL = Math.max(0, -c) * r.gw, A = .55;
  const W = { hipY: r.hipY + Math.abs(c) * .04 * r.gw, lL: s * A - cL * .2, lR: -s * A - cR * .2, kL: cL * .9, kR: cR * .9, tX: .08 + mv * .08, tY: -s * .1, nX: 0,
    aLx: -1.05, aLz: .25, eL: -1.25, aRx: -.35 + s * .1, aRz: .1, eR: -1.25, spX: .1, jaw: Math.max(0, Math.sin(T * 3.1)) > .96 ? .35 : .03 };
  if (w >= 0) { const n = Math.sin(T * 50) * .04 * w; Object.assign(W, { tY: .45, tX: -.05, aRx: .25 + n, eR: -1.65, aRz: .25, spX: -.05, aLx: -1.25, eL: -1.1, lL: -.35, lR: .35, kL: .25, kR: .4, hipY: r.hipY - .06, jaw: .3 }); }
  if (at >= 0) { const k = ease(at / .35); Object.assign(W, { tY: lerp(.45, -.35, k), tX: lerp(-.05, .35, k), aRx: lerp(.25, -1.15, k), eR: lerp(-1.65, -.15, k), aRz: .1, spX: .15, aLx: -1.1, eL: -1.2, lL: -.55, lR: .45, kL: .4, kR: .3, hipY: r.hipY - .1, jaw: .1 }); }
  if (sp === 'wind') { const n = Math.sin(T * 45) * .03; Object.assign(W, { hipY: r.hipY - .16, lL: -.75, lR: .55, kL: .8, kR: .5, tX: .35 + n, tY: .15, nX: -.25, aLx: -1.45, aLz: .1, eL: -.9, aRx: -.55, aRz: .2, eR: -.7, spX: -.12, jaw: .4 }); }
  else if (sp === 'go') Object.assign(W, { lL: s * .9, lR: -s * .9, kL: cL * 1.4, kR: cR * 1.4, tX: .45, tY: .1, nX: -.3, aLx: -1.45, aLz: .1, eL: -.9, aRx: -.7, aRz: .15, eR: -.45, spX: -.08, jaw: .45 });
  else if (sp === 'rec') Object.assign(W, { hipY: r.hipY - .12, tX: .65, tY: -.2, nX: .3, aLx: -.4, aLz: .4, eL: -.6, aRx: -.1, eR: -.2, spX: .5, lL: -.6, lR: .3, kL: .6, kR: .2, jaw: .2 });
  if (st.flinch) { W.tX -= st.flinch * 1.2; W.nX -= st.flinch; }
  const P = settle(r, W, dt, at >= 0 || sp === 'go' ? .00001 : .002);
  r.hip.position.y = P.hipY; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : 0;
  r.legL.rotation.x = P.lL; r.legR.rotation.x = P.lR; r.kneeL.rotation.x = P.kL; r.kneeR.rotation.x = P.kR;
  r.torso.rotation.set(P.tX, P.tY, 0); r.head.rotation.set(P.nX - P.tX * .5, -P.tY * .6, 0);
  r.armL.rotation.set(P.aLx, 0, P.aLz); r.armR.rotation.set(P.aRx, 0, P.aRz); r.elbowL.rotation.x = P.eL; r.elbowR.rotation.x = P.eR;
  r.shield.rotation.set(.08 - P.aLx - P.eL - P.tX, .35, 0); // the shield stays upright, its face ahead
  r.handR.rotation.x = P.spX - P.aRx - P.eR - P.tX; // keeps the spear level (spX tips it) whatever the arm does
  r.jaw.rotation.x = P.jaw; r.cape.rotation.x = .15 + r.gw * .35 + Math.sin(T * 2.3) * .04 + (sp === 'go' ? .5 : 0);
  r.eyeGlow.scale.setScalar(r.eyeGlow.userData.size * (sp === 'wind' ? 1.8 : 1 + Math.sin(T * 4) * .08));
  tickGlint(r, sp === 'wind' ? st.spK : w); tickRopes(r, dt); // round 33: tails and hair
}

// ================================================================== ERINYS
// A Fury: a grey-skinned woman in black with a blood-red sash, great leathery wings, snakes knotted in her black hair,
// red burning eyes, a bronze-tipped scourge in her right hand and a torch in her left.
export function makeErinys() {
  const r = biped(base(1.05)), SK = '#8f8798', SKD = '#6c6476', BK = '#18121a', BK2 = '#2a2030', RED = '#8a1c24', WB = '#251a22', WM = '#4e1c26', WM2 = '#3a1420', SN = '#2c3a26', EY = '#ff2a1a';
  const { torso, head, hip, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, handL, handR } = r;
  // legs: thin and bare under a ragged black skirt, taloned feet
  for (const [Lg, K] of [[legL, kneeL], [legR, kneeR]]) { tcyl(Lg, .06, .045, .44, SK, 0, -.22, 0, 6); tcyl(K, .045, .032, .4, SK, 0, -.2, 0, 5); const ft = pivot(K, 0, -.42, .02); for (const tx of [-.04, 0, .04]) seg(ft, [0, 0, 0], [tx, -.04, .13], .022, .006, '#1a1416', 4); }
  tcyl(hip, .2, .3, .5, BK, 0, -.2, 0, 8);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, len = .25 + (i * 53 % 4) * .06, s = box(hip, .11, len, .025, i % 2 ? BK : BK2, Math.sin(a) * .28, -.45 - len / 2, Math.cos(a) * .26); s.rotation.set(.2 * Math.cos(a), a, 0); }
  // body
  tcyl(torso, .17, .19, .22, BK, 0, .08, 0, 8);
  const ch = tcyl(torso, .22, .17, .42, BK2, 0, .36, 0, 8); ch.scale.z = .72;
  box(torso, .08, .5, .03, RED, .05, .3, .15).rotation.z = -.5; // the sash
  tcyl(torso, .06, .07, .1, SKD, 0, .62, 0, 6);
  // head: grey face, red eyes, hair black with snakes in it
  ball(head, .15, SK, 0, .15, 0, 1).scale.set(.95, 1.1, 1);
  for (const sx of [-1, 1]) { const e = box(head, .05, .022, .02, EY, sx * .05, .16, .14, GLOW); e.rotation.z = sx * .35; box(head, .07, .02, .02, '#140a10', sx * .05, .19, .14, NS).rotation.z = sx * .5; }
  r.eyeGlow = halo(head, '#ff3a2a', .3, 0, .16, .17, .55);
  const mo = pivot(head, 0, .085, .135); r.jaw = mo; box(mo, .05, .03, .02, '#240810', 0, -.01, 0, NS);
  const hair = ball(head, .17, BK, 0, .2, -.04, 1); hair.scale.set(1.08, 1.05, 1.12);
  if (VFOES) hairLocks(r, head, { color: BK, color2: BK2, n: 3, k: 4, len: .44, r: .05, at: [0, .17, -.14], spread: .09, tip: SN }); // round 33: black locks that stream behind her
  for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.2; const c = cone(head, .06, .4, BK2, Math.sin(a) * .12, .1, -.12, 4); c.rotation.set(-2.5 + Math.abs(a) * .2, 0, -a * .5); }
  r.snakes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + .4; let p = pivot(head, Math.sin(a) * .14, .26, -.04 + Math.cos(a) * .13); p.rotation.set(Math.cos(a) * -.9, 0, Math.sin(a) * .9);
    const segs = [];
    for (let j = 0; j < 3; j++) { if (j) p = pivot(p, 0, .08, 0); tcyl(p, .02, .026, .09, SN, 0, .045, 0, 4); segs.push(p); }
    const hd = pivot(p, 0, .09, 0); ball(hd, .03, SN, 0, .02, .01, 0); box(hd, .04, .01, .01, '#ff4a2a', 0, .03, .03, GLOW); segs.push(hd);
    r.snakes.push({ segs, ph: i * 1.3 });
  }
  // arms
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) { ball(A, .065, BK2, 0, 0, 0, 0); tcyl(A, .045, .038, .3, SK, 0, -.15, 0, 6); ball(E, .04, SK, 0, 0, 0, 0, NS); tcyl(E, .038, .03, .3, SK, 0, -.15, 0, 6); box(E, .06, .08, .05, SKD, 0, -.32, .01); }
  // the scourge: a short handle and three lashes with bronze tips (r.lashes, swung by the animation)
  const sc = pivot(handR, 0, -.03, .02); r.scourge = sc; box(sc, .04, .04, .22, '#3a2618', 0, 0, .06);
  r.lashes = [];
  for (let k = 0; k < 3; k++) { let p = pivot(sc, (k - 1) * .02, 0, .17); const ls = []; for (let j = 0; j < 4; j++) { if (j) p = pivot(p, 0, 0, .14); box(p, .022, .022, .15, j % 2 ? '#4a3020' : '#2e1e14', 0, 0, .07); ls.push(p); } cone(p, .025, .07, '#c8963a', 0, 0, .17, 3, NS).rotation.x = Math.PI / 2; r.lashes.push(ls); }
  glint(r, sc, 0, 0, .55, .6, '#ffd8a0');
  // the torch in her left hand
  const tc = pivot(handL, 0, -.02, .02); r.torch = tc; tcyl(tc, .03, .025, .5, '#3a2618', 0, .1, 0, 5); tcyl(tc, .05, .035, .08, '#6a4a2a', 0, .36, 0, 6);
  r.torchFire = flame(r, tc, .3, '#ff6a1a', '#ffd84a', .38); halo(tc, '#ff8a2a', .9, 0, .5, 0, .5);
  // the wings: a bony arm with three long fingers and a red membrane between them
  r.wings = [];
  for (const sx of [-1, 1]) {
    const w = pivot(torso, sx * .12, .48, -.14);
    seg(w, [0, 0, 0], [sx * .5, .18, -.05], .04, .03, WB, 5);
    const o = pivot(w, sx * .5, .18, -.05);
    const fingers = [[sx * .95, .45, -.1], [sx * 1.0, -.05, -.12], [sx * .7, -.45, -.1]];
    for (const f of fingers) { seg(o, [0, 0, 0], f, .028, .01, WB, 4); }
    // membrane: panels between the arm and the fingers, and between the fingers
    const tri = (a, b, c, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: col, side: THREE.DoubleSide })); m.castShadow = true; return m; };
    o.add(tri([0, 0, 0], fingers[0], fingers[1], WM)); o.add(tri([0, 0, 0], fingers[1], fingers[2], WM2)); w.add(tri([0, 0, 0], [sx * .5, .18, -.05], [sx * .5 + fingers[2][0] * .9, .18 + fingers[2][1] * .9, -.1], WM2));
    o.add(tri([0, 0, 0], fingers[2], [-sx * .45, -.55, -.02], WM));
    r.wings.push({ w, o, sx });
  }
  if (PXART) { // pixel art: veined grey skin, rotten black skirts, scaled snakes (two more coiled round her arms), veined wings, black hair
    hair.userData.px = 'hair';
    for (const A of [armL, armR]) for (let i = 0; i < 3; i++) { const c = tcyl(A, .052, .052, .022, SN, 0, -.12 - i * .03, 0, 8); c.rotation.z = (i - 1) * .25; }
    pxDress(r, { [SK]: ['skin', { vein: '#4a2440' }], [SKD]: ['skin', { vein: '#4a2440' }], [BK]: ['rag', { rot: '#3a1a2a' }], [BK2]: ['rag', { rot: '#2a1420' }], [RED]: ['cloth', { hem: '#d8a040' }],
      [WB]: 'skin', [WM]: 'membrane', [WM2]: 'membrane', [SN]: ['scale', { sw: 4, sh: 3 }], [EY]: 'eye', '#3a2618': 'wood', '#6a4a2a': 'metal', '#4a3020': 'leather', '#2e1e14': 'leather', '#c8963a': 'metal',
      '#ff6a1a': 'flame', '#ffd84a': 'flame', '#1a1416': 'horn' });
  }
  return finish(r);
}
export function animErinys(r, dt, st) {
  r.t += dt; const T = r.t, mv = gait(r, dt, st, 1), w = wind(r, st), at = st.attackT ?? -1, sp = st.sp === 'dive' ? st.spPh : null, aim = st.mode === 'aim' || st.mode === 'loose';
  r.flap = (r.flap || 0) + dt * (sp === 'wind' ? 2 : sp === 'go' ? 0 : sp === 'rec' ? 13 : 7.5 + mv * 2);
  const W = { pitch: .12 + mv * .3, wZ: Math.sin(r.flap) * .75 + .1, wY: .2, oZ: Math.sin(r.flap - .9) * .45, lL: .16, lR: .08, kn: .2, aRx: -.5, aRz: .25, eR: -.9, aLx: -.6, aLz: -.3, eL: -.9, nX: 0, jaw: .3, lash: 0 };
  if (w >= 0 && !aim) Object.assign(W, { aRx: -2.6, aRz: .4, eR: -.6, nX: -.2, jaw: 1, lash: -1, pitch: -.1 });
  if (at >= 0 && !aim) { const k = ease(at / .4); Object.assign(W, { aRx: lerp(-2.6, -.2, k), eR: lerp(-.6, -.1, k), aRz: .2, pitch: lerp(-.1, .45, k), lash: lerp(-1, 1.2, k), jaw: 1 }); }
  if (aim && st.mode === 'aim') Object.assign(W, { aLx: -2.5, aLz: -.5, eL: -.7, pitch: -.15, nX: -.2, jaw: .8 }); // the torch drawn back over her head
  if (st.mode === 'loose') Object.assign(W, { aLx: -1.1, aLz: -.2, eL: -.1, pitch: .3 });
  if (sp === 'wind') Object.assign(W, { pitch: -.45, wZ: -.55 + Math.sin(T * 30) * .05, wY: -.1, oZ: -.3, nX: -.5, jaw: 1.4, lL: .1, lR: .15, kn: .3, aRx: -2.4, aLx: -2.4 }); // wings held high, a scream
  else if (sp === 'go') Object.assign(W, { pitch: 1.25, wZ: .25, wY: 1.25, oZ: .35, nX: .7, jaw: 1.4, lL: -.4, lR: -.3, kn: 0, aRx: -1.3, aLx: -1.3, eR: -.2, eL: -.2, aRz: .1, aLz: -.1 }); // wings swept back, claws first
  else if (sp === 'rec') Object.assign(W, { pitch: .25, nX: -.2, jaw: .6 });
  if (st.flinch) { W.pitch -= st.flinch * 1.4; W.wZ += st.flinch * 1.5; }
  const P = settle(r, W, dt, sp === 'go' || at >= 0 ? .00002 : .0015);
  r.body.rotation.x = P.pitch; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .15 : Math.sin(T * 1.3) * .05;
  r.body.position.y = -Math.sin(r.flap) * .08 * (sp ? 0 : 1);
  r.head.rotation.x = P.nX; r.jaw.scale.y = .5 + P.jaw;
  for (const { w: wg, o, sx } of r.wings) { wg.rotation.set(0, sx * P.wY, sx * P.wZ); o.rotation.set(0, sx * .2, sx * P.oZ); }
  // round 23 (Roy: legs must not poke through skirts): her legs hang inside the bell of her skirt and its rags (a thigh at
  // most ~.3 rad off the drop, the knee bent ~.2); they trailed back at .35 with the knees at .6, and the shins came out
  // through the back of the skirt and the rags behind
  r.legL.rotation.x = P.lL + Math.sin(T * 2) * .06; r.legR.rotation.x = P.lR + Math.sin(T * 2 + 1) * .06; r.kneeL.rotation.x = r.kneeR.rotation.x = P.kn;
  r.armR.rotation.set(P.aRx, 0, P.aRz); r.elbowR.rotation.x = P.eR; r.armL.rotation.set(P.aLx, 0, P.aLz); r.elbowL.rotation.x = P.eL;
  r.torch.rotation.x = .3 - P.aLx - P.eL; r.scourge.rotation.x = -.5 - P.aRx - P.eR - P.lash * .9; // torch upright, scourge handle forward (raised back on a wind-up)
  r.lashes.forEach((ls, k) => ls.forEach((p, j) => { p.rotation.x = (j ? .3 : 1.2) + P.lash * (j ? .2 : .5) + Math.sin(T * 5 + k + j * .8) * .12; p.rotation.y = (k - 1) * .2 * (j ? .4 : 1); }));
  for (const s of r.snakes) s.segs.forEach((g, j) => { g.rotation.z = Math.sin(T * 2.2 + s.ph - j * .9) * .3; });
  r.eyeGlow.scale.setScalar(r.eyeGlow.userData.size * (sp === 'wind' ? 2 : 1));
  tickFlames(r, st.mode === 'aim' ? 1.6 : 1); tickGlint(r, aim ? -1 : w); tickRopes(r, dt); // round 33: tails and hair
}

// ================================================================== EMBER HOUND
// A hound of Tartarus: a lean charcoal body cracked with glowing seams, a mane of flame down the neck and spine, eyes
// like coals, a burning tail tip. Where it lands after a leap, the ground burns for a while.
function qleg(parent, x, y, z, c1, c2, glow) {
  const hipP = pivot(parent, x, y, z);
  tcyl(hipP, .065, .05, .32, c1, 0, -.16, 0, 6);
  const knee = pivot(hipP, 0, -.32, 0); tcyl(knee, .045, .035, .3, c2, 0, -.15, 0, 5); box(knee, .1, .05, .14, c2, 0, -.31, .03);
  box(knee, .02, .1, .02, glow, 0, -.12, .04, GLOW);
  return { hip: hipP, knee };
}
export function makeEmberHound() {
  const r = base(1.05), C = '#1d1715', C2 = '#2e2420', HOT = '#ffc44a', CR = '#ff6a14', EY = '#ffe48a';
  const B = r.body; B.position.y = .7; r.bodyY = .7;
  ball(B, .3, C, 0, 0, -.04, 1).scale.set(.72, .7, 1.85); // a long lean body
  ball(B, .27, C2, 0, .03, .3, 1).scale.set(.9, 1, .95); // the deep chest
  ball(B, .23, C, 0, .02, -.42, 1).scale.set(.95, .95, 1); // haunches
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) box(B, .012, .2 - i * .02, .022, CR, sx * .215, -.01, .2 - i * .13, GLOW).rotation.x = .45; // seams of fire down the ribs
  box(B, .02, .03, .7, CR, 0, .215, -.08, GLOW);
  const neck = pivot(B, 0, .14, .42); r.neck = neck;
  tcyl(neck, .1, .15, .36, C, 0, .15, 0, 6);
  const head = pivot(neck, 0, .32, .02); r.head = head;
  ball(head, .15, C, 0, 0, 0, 1).scale.set(1, .88, 1.1);
  box(head, .13, .1, .3, C2, 0, -.035, .21); box(head, .08, .05, .05, '#0a0606', 0, -.01, .36); // muzzle and nose
  const jaw = pivot(head, 0, -.08, .07); r.jaw = jaw; box(jaw, .11, .04, .27, C, 0, -.01, .12); box(jaw, .08, .012, .2, CR, 0, .015, .13, GLOW); // a glowing throat
  for (const sx of [-1, 1]) { cone(jaw, .014, .07, '#f2e2c0', sx * .042, .045, .23, 3, NS); cone(head, .05, .22, C2, sx * .08, .14, -.06, 4).rotation.x = -.8; box(head, .055, .025, .02, EY, sx * .066, .04, .15, GLOW).rotation.z = sx * .35; }
  r.eyeGlow = halo(head, '#ffb04a', .32, 0, .04, .19, .5);
  // the burning mane: flames down the back of the neck and along the spine, leaning back
  for (let i = 0; i < 7; i++) { const p = i < 3 ? pivot(neck, 0, .3 - i * .11, -.09) : pivot(B, 0, .2, .18 - (i - 3) * .17); p.rotation.x = -.85 - i * .05; flame(r, p, .36 - i * .025, i % 2 ? CR : '#ff8a2a', HOT); }
  // legs: front straight, hind with the hock bent back
  const leg = (x, z, hind) => {
    const hp = pivot(B, x, -.04, z); tcyl(hp, .08, .055, .34, C, 0, -.15, hind ? -.02 : 0, 6);
    const kn = pivot(hp, 0, -.32, hind ? -.04 : 0); tcyl(kn, .045, .035, .32, C2, 0, -.16, 0, 5); box(kn, .1, .05, .15, C2, 0, -.33, .03); box(kn, .02, .1, .02, CR, 0, -.13, .035, GLOW);
    return { hip: hp, knee: kn, hind };
  };
  r.legs = [leg(-.14, .3, false), leg(.14, .3, false), leg(-.14, -.42, true), leg(.14, -.42, true)];
  const tl = pivot(B, 0, .1, -.6); r.tail = tl; tcyl(tl, .035, .06, .42, C, 0, .2, 0, 5); flame(r, tl, .3, CR, HOT, .4);
  autoTail(r); // round 33: the burning tail swings after its moves
  if (PXART) { // pixel art: charred hide split by seams of fire, ringed horns, a spiked iron collar with a broken chain
    const IR = '#4a4248'; for (const m of head.children) if (m.isMesh && m.geometry.type === 'ConeGeometry') m.userData.px = 'horn';
    tcyl(neck, .15, .16, .07, IR, 0, .06, 0, 10).scale.z = .9;
    for (let i = 0; i < 6; i++) { const a = (i / 6 - .5) * 3.4, c = cone(neck, .025, .09, '#8a8690', Math.sin(a) * .17, .06, Math.cos(a) * .15, 4, NS); c.rotation.set(Math.cos(a) * Math.PI / 2, 0, -Math.sin(a) * Math.PI / 2); }
    for (let i = 0; i < 2; i++) box(neck, .025, .06, .045, IR, 0, -.02 - i * .055, -.15 - i * .01).rotation.y = i * Math.PI / 2;
    pxDress(r, { [C]: ['ember', { glow: '#ff6a14' }], [C2]: ['ember', { glow: '#ff8a2a' }], [CR]: 'flame', '#ff8a2a': 'flame', [HOT]: 'flame', [EY]: 'eye', '#f2e2c0': 'bone', [IR]: ['metal', { rust: '#8a3a1a' }], '#8a8690': 'metal' });
  }
  return finish(r);
}
const GAL = [0, .5, Math.PI + .15, Math.PI + .65];
export function animEmberHound(r, dt, st) {
  r.t += dt; const T = r.t, mv = gait(r, dt, st, 13), w = wind(r, st), at = st.attackT ?? -1, leapW = st.mode === 'leapWind', leap = st.mode === 'leap';
  const W = { by: 0, bx: 0, nx: .75, hx: -.55, jaw: .05 + Math.max(0, Math.sin(T * 2.5)) * .12, tail: 1.15 + Math.sin(T * 3) * .1, fl: 1, lh: [0, 0, .25, .25], lk: [0, 0, -.45, -.45] };
  for (let i = 0; i < 4; i++) { const q = r.phase + GAL[i]; W.lh[i] += -Math.sin(q) * .7 * r.gw; W.lk[i] += (i < 2 ? 1 : -1) * Math.max(0, Math.cos(q)) * .9 * r.gw; }
  W.by = Math.sin(r.phase * 2) * .05 * r.gw - .03 * r.gw; W.bx = Math.cos(r.phase) * .08 * r.gw + .06 * r.gw; W.nx += .15 * r.gw;
  if (w >= 0 && !leapW) Object.assign(W, { by: -.12, bx: .15, nx: 1.15, hx: -.75, jaw: .6, fl: 1.4 }); // head down, a snarl
  if (leapW) { const k = ease(w); Object.assign(W, { by: -.22 * k, bx: .1 * k, nx: 1.2, hx: -.8, jaw: .5, tail: 1.5, fl: 1 + k, lh: [-.3, -.3, .9, .9], lk: [.9, .9, -1.3, -1.3] }); } // crouched to spring
  if (leap) Object.assign(W, { by: .05, bx: -.12, nx: .95, hx: -.6, jaw: 1, tail: 1.6, fl: 1.6, lh: [-1.1, -1.1, .9, .9], lk: [.3, .3, -.1, -.1] }); // stretched out in the air
  if (at >= 0 && !leap) { const k = Math.sin(cl(at) * Math.PI); Object.assign(W, { by: -.05, bx: .2 * k, nx: .9 + .4 * k, hx: -.55, jaw: 1, fl: 1.4 }); }
  if (st.flinch) { W.bx -= st.flinch * 1.1; W.by += st.flinch * .2; }
  const P = settle(r, W, dt, leap || at >= 0 ? .00005 : .002);
  r.body.position.y = r.bodyY + P.by; r.body.rotation.x = P.bx; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .14 : 0;
  r.neck.rotation.x = P.nx; r.head.rotation.x = P.hx; r.jaw.rotation.x = P.jaw * .5; r.tail.rotation.x = -P.tail; r.tail.rotation.y = Math.sin(T * 4) * .25;
  r.legs.forEach((g, i) => { g.hip.rotation.x = P.lh[i] - P.bx; g.knee.rotation.x = P.lk[i]; });
  tickFlames(r, P.fl); tickRopes(r, dt); // round 33: tails and hair
}

// ================================================================== LAMPAD
// A nymph of the torches that light Hecate's way through the dark: pale as moonlight in a violet peplos, white hair
// rising as if under water, eyes lit from inside, and a tall torch of violet fire. Her light drives the living mad.
export function makeLampad() {
  const r = biped(base(1.02)), SK = '#ddd4ea', SKD = '#b0a6c4', PE = '#3c2656', PE2 = '#5a3a80', TR = '#cfc8e0', HR = '#f0ecff', HR2 = '#c8bce8', EY = '#f2e0ff', FV = '#b58cff', FI = '#f6eeff';
  const { torso, head, hip, armL, armR, elbowL, elbowR, handL, handR } = r;
  r.legL.visible = r.legR.visible = false;
  // a long peplos to the ground, hem lit faintly violet, falling in folds
  tcyl(hip, .2, .36, .9, PE, 0, -.42, 0, 9);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, f = box(hip, .05, .82, .03, PE2, Math.sin(a) * .27, -.46, Math.cos(a) * .27); f.rotation.set(.12 * Math.cos(a), a, -.12 * Math.sin(a)); }
  const hem = tcyl(hip, .37, .38, .05, '#8a6ac8', 0, -.86, 0, 9, NS); hem.material = hem.material.clone(); hem.material.emissive = new THREE.Color('#3a2060');
  tcyl(torso, .16, .2, .22, PE, 0, .08, 0, 8);
  const ch = tcyl(torso, .21, .16, .4, PE2, 0, .35, 0, 8); ch.scale.z = .72;
  box(torso, .44, .04, .2, TR, 0, .52, 0, NS); box(torso, .3, .04, .2, TR, 0, .17, 0, NS);
  tcyl(torso, .055, .065, .1, SK, 0, .62, 0, 6);
  const LIT = { emissive: '#2c2440' }; // she is lit from inside, pale even in the red dark
  ball(head, .14, SK, 0, .15, 0, 1, LIT).scale.set(.92, 1.1, 1);
  for (const sx of [-1, 1]) box(head, .045, .022, .02, EY, sx * .048, .16, .132, GLOW);
  r.eyeGlow = halo(head, '#d8b8ff', .3, 0, .16, .16, .55);
  box(head, .035, .012, .02, '#8a6a9a', 0, .085, .13, NS);
  // white hair down to her waist, its ends lifting and drifting as if under water (r.hair)
  ball(head, .155, HR, 0, .2, -.03, 1, LIT).scale.set(1.06, 1, 1.12);
  box(head, .28, .3, .12, HR, 0, .06, -.1, LIT);
  r.hair = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - .5) * 2.2; let p = pivot(head, Math.sin(a) * .14, .16, -.1 + Math.cos(a) * .03 - .03); p.rotation.set(Math.PI + .3, 0, a * .35);
    const segs = [];
    for (let j = 0; j < 4; j++) { if (j) p = pivot(p, 0, .16, 0); box(p, .075 - j * .013, .17, .035, j % 2 ? HR2 : HR, 0, .08, 0, LIT); segs.push(p); }
    r.hair.push({ segs, ph: i * .9, a });
  }
  for (const [A, E] of [[armL, elbowL], [armR, elbowR]]) { ball(A, .06, PE2, 0, 0, 0, 0); tcyl(A, .042, .035, .3, SK, 0, -.15, 0, 6); ball(E, .036, SK, 0, 0, 0, 0, NS); tcyl(E, .034, .026, .3, SK, 0, -.15, 0, 6); box(E, .05, .08, .04, SKD, 0, -.32, .01); tcyl(E, .04, .04, .04, '#c8c8d8', 0, -.24, 0, 6, NS); }
  // the torch: a tall black staff, a silver cup, a big violet flame
  const tc = pivot(handR, 0, -.02, .03); r.torch = tc;
  tcyl(tc, .025, .03, 1.5, '#241a2a', 0, .2, 0, 5); tcyl(tc, .07, .04, .1, '#c8c8d8', 0, .98, 0, 7);
  r.torchFire = flame(r, tc, .55, FV, FI, 1.0); r.torchHalo = halo(tc, '#a070ff', 1.4, 0, 1.25, 0, .55);
  flame(r, handL, .13, FV, FI, -.08).rotation.x = Math.PI; // a little flame dancing over her open hand
  glint(r, tc, 0, 1.4, 0, .8, '#e8d8ff');
  if (PXART) { // pixel art: a violet peplos with a silver-keyed hem, drifting white locks, Hecate's crescent on a silver diadem
    tcyl(head, .162, .162, .028, TR, 0, .23, -.02, 12).scale.z = 1.05;
    for (const [x, y] of [[-.045, .315], [-.02, .295], [.02, .295], [.045, .315]]) box(head, .03, .024, .02, '#e8e4f4', x, y, .125, NS).rotation.z = x * 6;
    pxDress(r, { [SK]: 'skin', [SKD]: 'skin', [PE]: ['cloth', { hem: '#b8a8e0' }], [PE2]: 'cloth', [TR]: 'metal', '#e8e4f4': 'metal', [HR]: 'hair', [HR2]: 'hair', '#8a6ac8': 'cloth',
      '#241a2a': 'wood', '#c8c8d8': 'metal', [FV]: 'flame', [FI]: 'flame', [EY]: 'eye' });
  }
  return finish(r);
}
export function animLampad(r, dt, st) {
  r.t += dt; const T = r.t, mv = gait(r, dt, st, 2), w = wind(r, st), at = st.attackT ?? -1, sp = st.sp === 'flare' ? st.spPh : null, aim = st.mode === 'aim', loose = st.mode === 'loose';
  const W = { float: .22, tX: .05 + mv * .15, aRx: -.35, aRz: .18, eR: -.9, aLx: -.5 + Math.sin(T * 1.2) * .1, aLz: -.35, eL: -1.2, nX: 0, fire: 1, tz: 0 };
  if (w >= 0) Object.assign(W, { aRx: -2.4, aRz: .5, eR: -.4, tX: -.1, nX: -.2, fire: 1.3 });
  if (at >= 0) { const k = ease(at / .4); Object.assign(W, { aRx: lerp(-2.4, -.6, k), aRz: lerp(.5, -.3, k), eR: -.2, tX: lerp(-.1, .3, k), fire: 1.3 }); }
  if (aim) Object.assign(W, { aRx: -2.9, aRz: .2, eR: -.2, aLx: -1.5, aLz: -.6, eL: -.4, tX: -.18, nX: -.3, fire: 1 + ease(w) * .9 }); // the torch lifted high, its fire swelling
  if (loose) Object.assign(W, { aRx: -1.5, aRz: .1, eR: -.1, tX: .25, fire: 1.2 });
  if (sp === 'wind') Object.assign(W, { aRx: -3, aRz: .05, eR: -.05, aLx: -2.9, aLz: -.05, eL: -.3, tX: -.32, nX: -.5, float: .5, fire: 1 + st.spK * 1.6 });
  else if (sp === 'go') Object.assign(W, { aRx: -2.6, aLx: -2.5, tX: -.1, fire: 3, float: .5 });
  else if (sp === 'rec') Object.assign(W, { aRx: -.6, aLx: -.6, tX: .25, nX: .2, fire: .6 });
  if (st.flinch) { W.tX -= st.flinch * 1.2; W.nX -= st.flinch; }
  const P = settle(r, W, dt, at >= 0 || sp === 'go' ? .00005 : .002);
  r.body.position.y = P.float + Math.sin(T * 1.5) * .06; r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .12 : Math.sin(T * .8) * .03;
  r.torso.rotation.set(P.tX, Math.sin(T * .6) * .08, 0); r.head.rotation.x = P.nX;
  r.armR.rotation.set(P.aRx, 0, P.aRz); r.elbowR.rotation.x = P.eR; r.armL.rotation.set(P.aLx, 0, P.aLz); r.elbowL.rotation.x = P.eL;
  r.torch.rotation.x = .12 - P.aRx - P.eR; // the flame stays up
  for (const h of r.hair) h.segs.forEach((g, j) => { g.rotation.z = (j ? Math.sin(T * 1.3 + h.ph - j * .8) * .25 + h.a * .12 : 0); g.rotation.x = (j ? -.28 - mv * .2 : Math.PI + .3) + Math.cos(T * 1.1 + h.ph - j) * .14 * (j ? 1 : .3); }); // the ends curl up and back
  r.torchHalo.scale.setScalar(r.torchHalo.userData.size * P.fire * (1 + Math.sin(T * 9) * .05));
  r.eyeGlow.scale.setScalar(r.eyeGlow.userData.size * (sp === 'wind' ? 1.8 : 1));
  tickFlames(r, P.fire); tickGlint(r, aim ? -1 : w); tickRopes(r, dt); // round 33: tails and hair
}

// ================================================================== shots and burning ground
const MY_SHOTS = {
  // the Erinys flings fire from her torch; the Lampad lobs a ball of Hecate's violet fire
  furyfire: { lob: true, flight: .85, aoe: 1.5, arc: 3.2, snd: 'skill_fireball', land: 'fire_boom', glow: '#ff7a2a', mesh: (p) => { ball(p, .24, '#ff6a1a', 0, 0, 0, 1, GLOW); ball(p, .13, '#ffe08a', 0, 0, 0, 0, GLOW); } },
  hecatefire: { lob: true, flight: 1, aoe: 1.7, arc: 4.4, snd: 'proj_cast', land: 'fire_boom', glow: '#c9a0ff', mesh: (p) => { ball(p, .27, '#a070ff', 0, 0, 0, 1, GLOW); ball(p, .15, '#f6eeff', 0, 0, 0, 0, GLOW); } },
};
// a patch of burning ground: an orange glow on the floor with embers rising; it bites whoever stands in it
function burnPatch(g, x, z, r, dmg, life = 2.6) {
  const y = g.world.ground(x, z), realm = g.world.realm;
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color: '#ff6a1a', map: glowTex(), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + .12, z); m.renderOrder = 4; g.scene.add(m);
  let t = 0, tick = .3;
  g.updaters.push({ fn: (dt) => {
    t += dt; tick -= dt;
    const gone = t >= life || g.world.realm !== realm;
    if (!gone) {
      m.material.opacity = Math.min(1, (life - t) * 1.2) * (.65 + Math.sin(t * 13) * .12);
      if (Math.random() < .5) g.fx.spawn(tmp.set(x + (Math.random() - .5) * r * 1.6, y + .2, z + (Math.random() - .5) * r * 1.6), 1, { colors: ['#ffb04a', '#ff6a1a', '#ffe08a'], speed: 1.2, gravity: -2.5, life: .6, size: .12 });
      const v = g.player;
      if (tick <= 0 && v && !v.dead && Math.hypot(v.pos.x - x, v.pos.z - z) < r + v.radius * .5) { tick = .5; v.damage(dmg, { x, y, z }, { tick: true }); }
      else if (tick <= 0) tick = .1;
      return true;
    }
    m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); return false;
  } });
}

// ================================================================== the specials
// U.start(e, d, p) may begin a special; U.step(e, S, dt) runs it (S.ph 'wind' > 'go' > 'latch' / 'rec'); U.end(e, S).
function hurtV(e, mul, o = {}) {
  const g = e.g, v = g.player; if (!v || v.dead || g.playerVeiled) return false; // (round 31: Hades' Veil)
  const hid = g.playerHidden;
  if (hid && hid.until > g.time && Math.hypot(v.pos.x - hid.x, v.pos.z - hid.z) < hid.r && Math.random() < .5) { g.floatAt?.(v.pos, 'miss', 'miss', 2.2); return false; }
  return v.damage(e.dmg * mul, o.from || e.pos.clone(), { heavy: !!o.heavy, cat: e.boss ? 'boss' : undefined });
}
// a straight rush down the lane the special painted: true once it is over (ran its length or hit a wall)
function rush(e, S, dt, speed, hitR, onHit) {
  const st = speed * (1 - e.slow) * dt, ok = e.moveBy(Math.sin(S.a) * st, Math.cos(S.a) * st); S.run += st; e.facing = S.a;
  const v = e.g.player;
  if (!S.hit && v && !v.dead && Math.hypot(v.pos.x - e.pos.x, v.pos.z - e.pos.z) < e.radius + hitR) { S.hit = true; onHit(); }
  return S.run >= S.len || !ok || S.hit === 'stop';
}
const FOES = {
  thirster: {
    name: L('צל צמא', 'Thirsting Shade'), hint: L('נצמד אלייך ושותה ממך חיים. כשהוא פורש ידיים, צאי מהנתיב האדום.', 'It latches on and drinks your life. When it throws its arms wide, step out of the red lane.'),
    stats: { hp: 44, dmg: 12, speed: 2.9, range: 1.9, windup: .6, lunge: 4, radius: .45, recover: .9, color: '#5a566c', height: 2.3, hy: 1.4, splash: ['#ffffff', '#c8faff', '#5a566c'], noStagger: true, aggro: 14 },
    make: makeThirster, animate: animThirster, mat: 'spirit', music: 'b_undead',
    start(e, d) {
      if (d < 2.6 || d > 7.5) return;
      const g = e.g, a = angTo(e.pos, g.player.pos), len = Math.min(d + 1.4, 7.5);
      e.beginSp('grasp', { a, len, wind: .85, tele: g.proj.lane(e.pos.x, e.pos.z, a, len, 1.3, { end: 'cap' }) }); sfx('shade_swing', 'swing');
    },
    step(e, S, dt) {
      const g = e.g, p = g.player;
      if (S.ph === 'wind') {
        if (S.t < S.wind * .45 && p) { S.a = lerpAng(S.a, angTo(e.pos, p.pos), 1 - Math.pow(.02, dt)); }
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.0005, dt)); S.tele.move(e.pos.x, e.pos.z, S.a); S.k = S.t / S.wind; S.tele.set(S.k);
        if (S.t >= S.wind) { S.ph = 'go'; S.t = 0; S.run = 0; S.tele.kill(); S.tele = null; sfx('dash_zip', 'swing'); }
      } else if (S.ph === 'go') {
        if (rush(e, S, dt, 12, .55, () => {
          const r = hurtV(e, 1.1);
          if (r === true) { const heal = e.dmg * .7; e.hp = Math.min(e.maxHp, e.hp + heal); g.floatAt?.(e.pos, '+' + Math.round(heal), 'heal', e.T.height, { foe: true }); sfx('ward_drain', 'magic'); g.fx.spawn(tmp.set(p.pos.x, p.pos.y + 1.1, p.pos.z), 12, { colors: ['#c8323c', '#c8faff'], speed: 2.5, life: .5, gravity: -1 }); S.drank = true; }
        }) || S.hit) { S.ph = S.drank ? 'latch' : 'rec'; S.t = 0; }
      } else if (S.t >= (S.ph === 'latch' ? .45 : .6)) e.endSp();
    },
    end(e) { e.spCd = 4.5 + Math.random() * 2; e.cd = Math.max(e.cd, .5); },
  },
  boneHoplite: {
    name: L('הופליט עצמות', 'Bone Hoplite'), hint: L('מתכופף מאחורי המגן ומסתער עם החנית לאורך הנתיב האדום. אם הוא מחטיא, הוא נשאר חשוף לרגע.', 'It crouches behind its shield, then charges down the red lane spear first. If it misses, it is left open for a moment.'),
    stats: { hp: 46, dmg: 12, speed: 3.1, range: 2.5, windup: .55, lunge: 4, radius: .5, recover: 1, color: '#d6ccb2', height: 2.6, hy: 1.3, splash: ['#ffffff', '#d6ccb2', '#ff8a4a'], aggro: 14, combo: .25, expMul: 1.1 },
    make: makeBoneHoplite, animate: animHoplite, mat: 'bone', music: 'b_undead',
    start(e, d) {
      if (d < 3.6 || d > 9.5) return;
      const g = e.g, a = angTo(e.pos, g.player.pos), len = Math.min(d + 2.5, 10.5);
      e.beginSp('charge', { a, len, wind: .9, tele: g.proj.lane(e.pos.x, e.pos.z, a, len, 1.5, { end: 'cap' }) }); sfx('clang', 'charge_start', { vol: .6 });
    },
    step(e, S, dt) {
      const g = e.g, p = g.player;
      if (S.ph === 'wind') {
        if (S.t < S.wind * .5 && p) S.a = lerpAng(S.a, angTo(e.pos, p.pos), 1 - Math.pow(.03, dt));
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.0005, dt)); S.tele.move(e.pos.x, e.pos.z, S.a); S.k = S.t / S.wind; S.tele.set(S.k);
        if (Math.random() < dt * 6) g.fx.spawn(tmp.set(e.pos.x - Math.sin(e.facing) * .5, e.pos.y + .1, e.pos.z - Math.cos(e.facing) * .5), 2, { colors: ['#6a5a4a', '#9a8a70'], speed: 1.5, life: .35, gravity: 6 });
        if (S.t >= S.wind) { S.ph = 'go'; S.t = 0; S.run = 0; sfx('wh_charge', 'charge_start'); }
      } else if (S.ph === 'go') {
        S.tele?.set(1);
        if (rush(e, S, dt, 13, .65, () => { hurtV(e, 1.3, { heavy: true }); g.shake?.(.25); sfx('spear_thrust', 'hit'); })) {
          S.tele?.kill(); S.tele = null; S.ph = 'rec'; S.t = 0;
          if (!S.hit) { e.marked = g.time + 1.1; g.floatAt?.(e.pos, t(L('חשוף!', 'Open!')), 'crit', e.T.height); } // a missed charge leaves it open
          g.fx.spawn(tmp.set(e.pos.x, e.pos.y + .2, e.pos.z), 10, { colors: ['#6a5a4a', '#9a8a70'], speed: 3, life: .4, gravity: 8 });
        }
      } else if (S.t >= (S.hit ? .45 : 1.1)) e.endSp();
    },
    end(e) { e.spCd = 5 + Math.random() * 2.5; e.cd = Math.max(e.cd, .6); },
  },
  erinys: {
    name: L('אריניה', 'Erinys'), hint: L('רוח נקמה מכונפת. כשהיא מתרוממת וצורחת, היא צוללת אלייך לאורך הנתיב האדום. היא גם זורקת אש מהלפיד.', 'A winged spirit of vengeance. When she rises and screams, she dives at you down the red lane. She flings fire from her torch too.'),
    stats: { hp: 28, dmg: 9, speed: 5, range: 1.9, windup: .5, lunge: 7, radius: .5, recover: .9, color: '#4e1c26', height: 2.2, hy: 1.2, flying: true, splash: ['#ffffff', '#c8323c', '#ff8a2a'], aggro: 18,
      ranged: { kind: 'furyfire', min: 5, max: 13, cd: 4.6, windup: .75, mul: .7, kite: true } },
    make: makeErinys, animate: animErinys, mat: 'flesh', music: 'b_wing',
    start(e, d) {
      if (d < 4 || d > 12) return;
      const g = e.g, a = angTo(e.pos, g.player.pos), len = Math.min(d + 3, 14);
      e.beginSp('dive', { a, len, wind: 1, h0: e.hover, tele: g.proj.lane(e.pos.x, e.pos.z, a, len, 1.6, { end: 'cap' }) }); sfx('caw', 'boss_hiss', { vol: .8 });
    },
    step(e, S, dt) {
      const g = e.g, p = g.player;
      if (S.ph === 'wind') {
        if (S.t < S.wind * .5 && p) S.a = lerpAng(S.a, angTo(e.pos, p.pos), 1 - Math.pow(.03, dt));
        e.facing = lerpAng(e.facing, S.a, 1 - Math.pow(.0005, dt)); S.tele.move(e.pos.x, e.pos.z, S.a); S.k = S.t / S.wind; S.tele.set(S.k);
        e.hover = lerp(S.h0, 3.4, ease(S.k * 1.4));
        if (S.t >= S.wind) { S.ph = 'go'; S.t = 0; S.run = 0; sfx('dash_zip', 'swing'); }
      } else if (S.ph === 'go') {
        S.tele?.set(1);
        const done = rush(e, S, dt, 17, .6, () => { hurtV(e, 1.2, { heavy: true }); sfx('hit_bash', 'hit'); });
        e.hover = lerp(3.4, .5, ease(S.run / Math.max(1, S.len * .6)));
        if (done) { S.tele?.kill(); S.tele = null; S.ph = 'rec'; S.t = 0; }
      } else { e.hover = lerp(.5, 1.6, ease(S.t / .8)); if (S.t >= .8) e.endSp(); }
    },
    end(e) { e.hover = 1.6; e.spCd = 5.5 + Math.random() * 2.5; e.cd = Math.max(e.cd, .4); e.rcd = Math.max(e.rcd, 1.2); },
  },
  emberHound: {
    name: L('כלב גחלים', 'Ember Hound'), hint: L('קופץ אל העיגול האדום, והאדמה שם ממשיכה לבעור. אל תעמדי באש.', 'It leaps into the red circle, and the ground there keeps burning. Don\'t stand in the fire.'),
    stats: { hp: 28, dmg: 8, speed: 5.4, range: 1.6, windup: .38, lunge: 9, radius: .5, recover: .7, color: '#2e2420', height: 1.45, hy: .75, splash: ['#ffffff', '#ff8a2a', '#ffd04a'], aggro: 16, leap: { min: 3.5, max: 8.5, cd: 4.5, h: 1.6, r: 1.7, wind: .8 } }, // (wind: its circle shows .8 s, not .55: round 22)
    make: makeEmberHound, animate: animEmberHound, mat: 'flesh', music: 'b_beast',
    post(e) { if (e._ls === 'leap' && e.state !== 'leap' && !e.dead && e.leapTo) { burnPatch(e.g, e.leapTo.x, e.leapTo.z, 1.7, e.dmg * .22); sfx('fire_boom', 'fire', { vol: .5 }); } },
  },
  lampad: {
    name: L('למפאדה', 'Lampad'), hint: L('נימפת הלפידים של הקטה. זורקת אש סגולה מרחוק, וכשהלפיד שלה מתלקח, כל מי שקרוב אליה נשרף. התרחקי מהעיגול.', 'Hecate\'s torch-nymph. She lobs violet fire from afar, and when her torch flares, all near her burn. Get out of the circle.'),
    stats: { hp: 34, dmg: 11, speed: 3.2, range: 1.8, windup: .6, lunge: 3, radius: .45, recover: 1, color: '#5a3a80', height: 2.3, hy: 1.3, noStagger: true, splash: ['#ffffff', '#c9a0ff', '#f6eeff'], aggro: 17,
      ranged: { kind: 'hecatefire', min: 5, max: 14, cd: 3.9, windup: .85, mul: .75, kite: true } },
    make: makeLampad, animate: animLampad, mat: 'spirit', music: 'b_undead',
    start(e, d) {
      if (d > 3.8) return;
      // round 22 (Roy): the ring she marks came down too fast to get out of: 1.05 s became 1.85 s (4.2 m at a walk is .8 s)
      e.beginSp('flare', { wind: 1.85, tele: e.g.proj.circle(e.pos.x, e.pos.z, 4.2) }); sfx('magic', 'fire', { vol: .7 });
    },
    step(e, S, dt) {
      const g = e.g;
      if (S.ph === 'wind') {
        S.k = S.t / S.wind; S.tele.set(S.k);
        if (S.t >= S.wind) {
          S.ph = 'go'; S.t = 0; S.tele.kill(); S.tele = null;
          const v = g.player; if (v && !v.dead && Math.hypot(v.pos.x - e.pos.x, v.pos.z - e.pos.z) < 4.2 + v.radius * .5) hurtV(e, 1.15, { heavy: true });
          const y = g.world.ground(e.pos.x, e.pos.z);
          g.skillFx?.ring?.({ x: e.pos.x, y, z: e.pos.z }, { r0: .5, r1: 4.4, color: '#c9a0ff', life: .45 });
          g.fx.spawn(tmp.set(e.pos.x, y + 1.6, e.pos.z), 26, { colors: ['#f6eeff', '#b58cff', '#7a4ad8'], speed: 7, life: .55, gravity: 1, spread: .5 });
          sfx('fire_boom', 'fire'); g.flash?.(.12, '#d8c0ff');
        }
      } else if (S.t >= (S.ph === 'go' ? .25 : .5)) { if (S.ph === 'go') { S.ph = 'rec'; S.t = 0; } else e.endSp(); }
    },
    end(e) { e.spCd = 6 + Math.random() * 2; e.cd = Math.max(e.cd, .6); },
  },
};

// ================================================================== the enemy class
const INTRO = { q: [], at: 0 };
export class UnderFoe extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, opts);
    this.U = FOES[type]; this.sp = null; this.spCd = 1.2 + Math.random() * 1.6;
  }
  update(dt) {
    const g = this.g, U = this.U;
    if (!this.dead) {
      this.spCd -= dt;
      const p = g.player;
      if (U.start && this.state === 'chase' && !this.sp && this.spCd <= 0 && !g.cutscene && !g.freeze && this.stunT <= 0 && p && !p.dead && this.target() === p) U.start(this, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z));
      if (this.state === 'chase' && !g.cutscene) this.introduce();
    }
    super.update(dt);
    if (!this.dead) U.post?.(this, dt);
    this._ls = this.state;
  }
  finish(dt) {
    const S = this.sp, g = this.g;
    if (S) {
      if (this.dead || this.state !== 'sp' || this.stunT > 0 || g.cutscene || g.freeze || !g.player || g.player.dead) this.endSp();
      else { S.t += dt; this.U.step(this, S, dt); }
    }
    const a = this.anim; a.mode = this.state; a.sp = this.sp?.kind || null; a.spPh = this.sp?.ph; a.spK = this.sp?.k ?? 0;
    super.finish(dt);
  }
  beginSp(kind, o) { this.state = 'sp'; this.sp = { kind, t: 0, ph: 'wind', k: 0, run: 0, hit: false, ...o }; }
  endSp() { const S = this.sp; if (!S) return; this.sp = null; S.tele?.kill(); this.U.end?.(this, S); if (this.state === 'sp') this.state = 'chase'; }
  // the first time each kind comes for her, its name and how to read it
  // (one card at a time: kinds met together wait their turn, 6 s apart)
  introduce() {
    const g = this.g, key = 'foe_' + this.type;
    if (g.flags && !g.flags[key] && g.player && !INTRO.q.includes(this.type) && Math.hypot(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z) < 22) INTRO.q.push(this.type);
    if (!INTRO.q.length || g.time < INTRO.at || g.enemies?.some((e) => e.boss && !e.dead)) return;
    const id = INTRO.q.shift(), U = FOES[id]; g.flags['foe_' + id] = 1; INTRO.at = g.time + 6;
    g.ui?.toast?.(`<b>${t(U.name)}</b><br>${t(U.hint)}`, 6500);
  }
  hitSound(o, heavy) {
    const kind = o.snd || (o.shade ? 'spirit' : o.magic ? 'magic' : o.style) || 'blade';
    sfx('hit_' + kind, o.crit ? 'crit' : 'hit', { mat: this.petT > 0 ? 'stone' : this.U.mat || 'flesh', heavy, el: o.el, vol: kind === 'spirit' ? 1 : 1.4 });
    if (o.crit) sfx('hit_crit');
  }
  petrify(dur) { this.endSp(); super.petrify(dur); }
  die() { this.endSp(); super.die(); }
  dispose() { this.endSp(); super.dispose(); }
}

// called once at start-up (main.js): the kinds become enemy types, their shots and battle songs are added
export function registerUnderfoes(g) {
  // round 33 (FOES): the foes still built by the story makers in models.js (the hell hound, the shade, the lost soul)
  // get the new V's rounder shapes and painted surfaces as they are made; ropes (tails, manes) see the camera.
  // The rolling Stone Knights (ETYPES.mimic, makeStoneGuardA) are left exactly as they are, by Roy's word.
  for (const id of ['hound', 'shade', 'lostsoul']) {
    const T = ETYPES[id]; if (!T?.make || T.make._v) continue;
    const mk = T.make; T.make = Object.assign((...a) => { const r = mk(...a); if (r?.root) { vround(r.root, { skip: (m) => m === r.skull }); vskin(r.root); } return r; }, { _v: 1 });
  }
  if (g.R?.camera) setRopeCamera(g.R.camera);
  for (const [id, U] of Object.entries(FOES)) ETYPES[id] = Object.assign({ make: U.make, animate: U.animate, name: U.name }, U.stats);
  g.enemyClass = Object.assign(g.enemyClass || {}, Object.fromEntries(Object.keys(FOES).map((k) => [k, UnderFoe])));
  for (const [k, s] of Object.entries(MY_SHOTS)) SHOTS[k] ??= s;
  for (const [id, U] of Object.entries(FOES)) if (BATTLE_OF && !BATTLE_OF[id]) BATTLE_OF[id] = U.music;
}
export const UNDERFOES = FOES;
