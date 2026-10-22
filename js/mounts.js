// Round 30 (Roy): mounts are items. A horse (one item per coat), a giant rooster and four dragons (green, yellow, black,
// red) live in the satchel's Mount slot (gear tab); only one is equipped. The "Call mount" skill (MOUNT_SKILL, also on
// the old whistle key, H) summons the equipped one beside V and she rides it; pressing it again sends it away
// (vehicles.js callMount). The rooster and the dragons are very rare: a tiny chance from any boss (vehicles.js bossLoot),
// and the MAX code gives every mount.
// This file holds the catalogue, the rooster's and the dragons' models and gaits, their icons and their sounds.
import * as THREE from './three.module.min.js';
import { makeSteed, mat, box, ball, cone, tcyl, pivot } from './models.js';
import { toonRamp, addOutline, pxRig } from './render.js';
import * as PXK from './pxart.js';
import { SKILLS, EXTRA_ICONS, addSkillDraw, renderIcon } from './weapons.js';
import { addSfx } from './audio.js';

const L = (he, en) => ({ he, en });
const PI = Math.PI, PI2 = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ====================================================================== the catalogue
export const MOUNT_SKILL = 'call_mount';
export const HORSE_COATS = { bay: L('חום', 'Bay'), grey: L('אפור', 'Grey'), chestnut: L('ערמוני', 'Chestnut'), black: L('שחור', 'Black'), white: L('לבן', 'White'), dapple: L('מנומר', 'Dapple Grey') };
export const DRAGON_COLORS = {
  green: { name: L('ירוק', 'Green'), body: '#2f7a3a', dark: '#1d4e26', belly: '#c8c070', wing: '#4f9a48', wing2: '#2a5e2c', horn: '#e8e0c8', eye: '#ffd84a', fin: '#9ac84a', claw: '#2a2418' },
  yellow: { name: L('צהוב', 'Yellow'), body: '#e8c234', dark: '#b07c1c', belly: '#f4e2a0', wing: '#e8a838', wing2: '#b86a1a', horn: '#f8f0dc', eye: '#ff5a1a', fin: '#e0602a', claw: '#3a2a18' },
  black: { name: L('שחור', 'Black'), body: '#26222c', dark: '#141218', belly: '#5a4a62', wing: '#3a2e46', wing2: '#1e1826', horn: '#c8c0b0', eye: '#ff2a2a', fin: '#8a1e34', claw: '#e8e0d0' },
  red: { name: L('אדום', 'Red'), body: '#a82418', dark: '#6a120c', belly: '#e8a060', wing: '#c8402a', wing2: '#7a1a12', horn: '#f0e4c8', eye: '#ffd84a', fin: '#e8803a', claw: '#2a1810', plate: '#7e1a10' },
};
export const horseItem = (coat) => 'mount_horse_' + (HORSE_COATS[coat] ? coat : 'bay');
// per kind: speeds (m/s) for walk / trot / canter / gallop / Shift, the camera's step back, the bonus line
export const MOUNT_SPEC = {
  horse: { walk: 2.2, trot: 5, canter: 8.5, gallop: 14, sprint: 16.5, camK: 1.15 },
  rooster: { walk: 2.6, trot: 6, canter: 10, gallop: 15, sprint: 19, camK: 1.2 },
  dragon: { walk: 3.5, trot: 8, canter: 13, gallop: 18, sprint: 34, camK: 1.45 },
};
export const MOUNTS = {};
const addMount = (m) => { MOUNTS[m.id] = { slot: 'mount', minLevel: 0, ...m }; };
for (const [coat, nm] of Object.entries(HORSE_COATS)) addMount({
  id: horseItem(coat), kind: 'horse', coat, rarity: 'rare',
  name: L(`סוס ${nm.he}`, `${nm.en} Horse`),
  desc: L('סוס רכיבה עם אוכף ורסן. הכישור "לקרוא לרכוב" מזמן אותו ואת עולה עליו; לחיצה נוספת שולחת אותו. Shift: דהרה מלאה.',
    'A riding horse with saddle and bridle. The "Call mount" skill brings it and you swing up; press it again to send it off. Shift: a flat-out gallop.'),
  bonusText: [L('דהרה: 14 מ׳/ש׳, עם Shift 16.5', 'Gallop 14 m/s, Shift 16.5')],
});
addMount({
  id: 'mount_rooster', kind: 'rooster', rarity: 'epic',
  name: L('התרנגול הענק', 'The Giant Rooster'),
  desc: L('היורש של אלקטריון, השומר שארס הפך לתרנגול: גבוה כמו סוס, רץ כמו הרוח וקורא לשחר בכל בוקר. נמצא רק לעיתים נדירות מאוד, אצל בוסים.',
    "Alektryon's heir, the sentry Ares turned into a rooster: as tall as a horse, it runs like the wind and crows at every dawn. Found only very rarely, from bosses."),
  bonusText: [L('ריצה: 15 מ׳/ש׳, עם Shift 19 ונפנופי כנפיים', 'Runs 15 m/s, Shift 19 with flapping wings')],
});
for (const [c, D] of Object.entries(DRAGON_COLORS)) addMount({
  id: 'mount_dragon_' + c, kind: 'dragon', color: c, rarity: 'legendary',
  name: L(`הדרקון ה${D.name.he}`, `${D.name.en} Dragon`),
  desc: L(`דרקון ${D.name.he}, כפול מסוס, שמרחף נמוך מעל היבשה והים. Shift: מכת כנפיים גדולה, והכנפיים מתקפלות לאורך הגוף לצלילה מהירה. אויב שנפגע בצלילה סופג מכה קשה, והדרקון עף לדרכו. נדיר מאוד: רק אצל בוסים.`,
    `A ${D.name.en.toLowerCase()} dragon, twice a horse's size, that hovers low over land and sea. Shift: one great wingbeat, then the wings fold back along its body for a fast dive. A monster rammed in the dive takes a heavy blow, and the dragon flies off. Very rare: only from bosses.`),
  bonusText: [L('מעופף מעל יבשה ומים', 'Flies over land and water'), L('Shift: צלילה 34 מ׳/ש׳, נגיחה פוגעת באויבים', 'Shift: dive at 34 m/s, ramming hurts foes')],
});
export const RARE_MOUNTS = ['mount_rooster', ...Object.keys(DRAGON_COLORS).map((c) => 'mount_dragon_' + c)];

// the skill (vehicles.js callMount does the work; skills.js castSkill and main.js route it there)
SKILLS[MOUNT_SKILL] = {
  id: MOUNT_SKILL, color: '#f0c070', bg: '#3a2614', mana: 0, cd: 1, needs: null, anim: 'cast', dur: .3, unlock: 1, tier: 1, grade: 0,
  gift: true, mount: true,
  name: L('לקרוא לרכוב', 'Call Mount'),
  desc: L('מזמנת את הרכוב שבחריץ הרכוב בתיק ועולה עליו מיד. לחיצה נוספת שולחת אותו. באמצע קרב אי אפשר לזמן אחרי שתקפת, אבל מי שכבר רוכבת נשארת לברוח.',
    "Summons the mount in your satchel's Mount slot and you ride at once. Press again to send it away. In a fight you can't call it once you've struck a blow, but if you're already riding you stay on to flee."),
  source: L('מגיע עם הרכוב הראשון שלך', 'Comes with your first mount'),
};
// its icon: a horseshoe under a pair of wings
addSkillDraw(MOUNT_SKILL, (d, c) => { // round 31 (Roy): a saddle, seen from the side (pommel and horn ahead, cantle behind, the flap and a stirrup)
  d.poly([[2, 8], [4.5, 7], [8, 11.5], [16, 11.5], [19, 6.5], [21.5, 5.5], [21.5, 9], [19.5, 14], [4.5, 14], [2, 11.5]], '#7a3e18');
  d.poly([[4.5, 9], [8, 12.3], [16, 12.3], [19, 8.4], [19.6, 10], [17.2, 13], [6, 13], [4.2, 11]], '#b4682a');
  d.line(8, 11.6, 16, 11.6, '#e0a058'); d.line(3, 8, 5, 7.5, '#d88a48'); d.rect(20, 3, 2.2, 3, '#5a2a10'); d.p(20, 3, '#c87a3a');
  d.poly([[6, 14], [18, 14], [17, 19.5], [7, 19.5]], '#5e2e10'); d.line(7, 15, 17, 15, '#8a4a20'); for (const x of [8, 10.5, 13, 15.5]) d.p(x, 18, '#d8a860');
  d.line(12, 14, 12, 20, '#2e1608'); d.rect(9.5, 20.5, 5.5, 1.6, '#c8c8d0'); d.p(9.5, 19.5, '#c8c8d0'); d.p(14.5, 19.5, '#c8c8d0'); d.p(10.5, 20.5, '#ffffff');
});
// the satchel's tiles: each mount drawn from its model
for (const id of Object.keys(MOUNTS)) EXTRA_ICONS[id] = () => mountIcon(id);
function mountIcon(id) {
  const M = MOUNTS[id], g = new THREE.Group();
  const h = M.kind === 'horse' ? makeSteed(M.coat) : M.kind === 'rooster' ? makeRooster() : makeDragon(M.color);
  if (M.kind === 'dragon') { animateDragon(h, 0, { pose: 'icon' }); h.root.rotation.set(.85, -.55, 0, 'XYZ'); }
  else h.root.rotation.set(.12, -1.1, 0);
  g.add(h.root);
  return renderIcon(g, -Infinity, 1.05);
}

// ====================================================================== sounds
addSfx('rooster_crow', { rv: .45, f(A, t, o) {
  const k = o.pitch || 1, syl = [[0, .13, 620, 820], [.17, .1, 760, 900], [.31, .16, 880, 1060], [.52, .62, 1180, 820]];
  for (const [w, d, f0, f1] of syl) {
    A.tone(t + w, { w: 'sawtooth', fc: [[0, f0 * k], [d * .35, f1 * k * 1.05], [d, f1 * k]], a: .02, h: d * .5, d: d * .5, v: .34, filt: ['bandpass', 1500 * k, 2.2], am: [42, .35] });
    A.tone(t + w, { w: 'square', fc: [[0, f0 * k * 2], [d, f1 * k * 2]], a: .02, h: d * .4, d: d * .5, v: .05, filt: ['bandpass', 2600 * k, 3] });
  }
} });
addSfx('rooster_cluck', { rv: .25, gap: .2, f(A, t) { for (const w of [0, .14, .26]) A.tone(t + w, { w: 'sawtooth', fc: [[0, 420], [.05, 520], [.09, 380]], a: .005, d: .09, v: .22, filt: ['bandpass', 1100, 3], am: [60, .5] }); } });
addSfx('dragon_flap', { rv: .35, gap: .2, f(A, t, o) {
  const fl = A._tex('flap' + (Math.random() * 3 | 0)); if (fl) { A.bufp(t, fl, .8 * (o.big ? 1.3 : 1), o.big ? .38 : .5); A.bufp(t + .03, fl, .45, .32); }
  A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 260], [.3, 90]], a: .03, h: .08, d: .35, v: o.big ? .9 : .5 });
  A.tone(t, { fc: [[0, 70], [.25, 38]], a: .02, d: .3, v: o.big ? .45 : .22 });
} });
addSfx('dragon_growl', { rv: .7, gap: 1, f(A, t) {
  const r = A.nz(t, { buf: 'brown', type: 'bandpass', q: 1.4, fc: [[0, 140], [.5, 260], [1.3, 90]], a: .15, h: .5, d: .7, v: 1 }); A.wobble?.(r.g2, t, 1.3, .1, .3);
  const z = A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.4, 72], [1.3, 40]], a: .12, h: .5, d: .7, v: .26, filt: ['lowpass', 500, 1] }); A.lfo?.(t, 1.3, 19, 6, z.osc.frequency);
} });
addSfx('mount_summon', { rv: .6, f(A, t) {
  for (const [w, f] of [[0, 523], [.07, 659], [.14, 784], [.21, 1047]]) A.tone(t + w, { w: 'triangle', fc: [[0, f], [.4, f * 1.01]], a: .01, h: .1, d: .45, v: .12 });
  A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, fc: [[0, 400], [.35, 2400]], a: .1, h: .1, d: .3, v: .35 });
} });
addSfx('mount_dismiss', { rv: .6, f(A, t) {
  for (const [w, f] of [[0, 1047], [.07, 784], [.14, 659]]) A.tone(t + w, { w: 'triangle', fc: [[0, f], [.3, f * .98]], a: .01, h: .06, d: .35, v: .1 });
  A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, fc: [[0, 2200], [.4, 500]], a: .02, h: .1, d: .35, v: .3 });
} });

// ====================================================================== shared bits
const TILE = {
  scale: (hex) => PXK.paTile('mScale' + hex, 24, 16, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 8, h: 8, rim: 2, glint: .25 })),
  big: (hex) => PXK.paTile('mScaleB' + hex, 24, 24, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 12, h: 12, rim: 1, glint: .4 })), // round 31: the red's chunky scales
  feather: (hex) => PXK.paTile('mFeath' + hex, 24, 24, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 8, h: 11, quill: true, glint: .1 })),
  grit: (hex) => PXK.paTile('mGrit' + hex, 24, 24, (c) => PXK.paGrit(c, PXK.ramp(hex, 6), { fleck: 6, crack: 1 })),
  lea: (hex) => PXK.paTile('mLea' + hex, 24, 12, (c) => PXK.paLeather(c, PXK.ramp(hex, 6))),
};
const finish = (root, map) => {
  if (PXK.PXART) PXK.skin(root, map);
  addOutline(root, (m) => !m.castShadow || m.material.isMeshBasicMaterial || m.userData.noOutline);
  pxRig(root);
};
// a planar two-bone leg: the angles (about x) that put the foot at (dz, dy) from the hip; bend +1: the knee forward of
// the hip-foot line (a bird's leg, a dragon's hind leg), returns [hip, knee] rotation.x values
function legIK(dz, dy, L1, L2, bend = 1) {
  const dist = clamp(Math.hypot(dz, dy), .05, (L1 + L2) * .999), phi = Math.atan2(dz, -dy);
  const a = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
  const p1 = phi + a * bend, kz = L1 * Math.sin(p1), ky = -L1 * Math.cos(p1);
  const p2 = Math.atan2(dz - kz, -(dy - ky));
  return [-p1, -(p2 - p1)];
}

// ====================================================================== the giant rooster
// Faces +z, root at the toes, about a horse's height. h.seat: put the rider's root at its world transform (st.ride).
const RC = { body: '#b4421c', hackle: '#e8a030', breast: '#3a2216', wing: '#8a2a14', bar: '#1e4a3c', tail: '#163a2e', tail2: '#24303a', comb: '#e0241c', beak: '#e8b830', leg: '#e2b232', eye: '#f0a020', cloth: '#2a4ea0', lea: '#5a3720', brz: '#c8913a' };
export function makeRooster() {
  const C = RC, root = new THREE.Group();
  const body = pivot(root, 0, 1.42, 0);
  const torso = ball(body, .55, C.body, 0, 0, 0, 2); torso.scale.set(.85, .88, 1.22);
  ball(body, .46, C.breast, 0, -.1, .3, 2).scale.set(.86, .95, .9);
  ball(body, .3, C.hackle, 0, .2, .42, 1).scale.set(1.1, .9, .9); // the cape over the shoulders
  // the saddle: a blue cloth, a leather seat with a bronze-studded pommel
  const cloth = ball(body, .5, C.cloth, 0, .36, -.04, 1); cloth.scale.set(.86, .3, .78);
  box(body, .34, .1, .46, C.lea, 0, .5, -.16);
  box(body, .3, .14, .06, C.lea, 0, .58, .06).rotation.x = -.35;
  ball(body, .04, C.brz, 0, .66, .09, 0, { noShadow: true });
  for (const sx of [-1, 1]) { box(body, .03, .5, .05, C.lea, sx * .45, .2, -.04).rotation.z = sx * .35; }
  const saddle = pivot(body, 0, .55, -.16), seat = pivot(saddle, 0, -.9, 0);
  // neck and head
  const neck = pivot(body, 0, .22, .52); neck.rotation.x = .2;
  tcyl(neck, .16, .3, .95, C.hackle, 0, .46, 0, 9);
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI2, f = cone(neck, .1, .5, i % 2 ? C.hackle : '#d07a20', Math.sin(a) * .25, .3, Math.cos(a) * .23 - .02, 5); f.rotation.set(PI + Math.cos(a) * .5, 0, -Math.sin(a) * .5); }
  const head = pivot(neck, 0, .96, 0); head.rotation.x = -.2;
  ball(head, .2, C.hackle, 0, .02, .02, 1).scale.set(.85, 1, 1.1);
  ball(head, .11, '#e65a3a', 0, -.02, .12, 0).scale.set(1.3, 1, 1); // the bare red face
  const beak = cone(head, .07, .22, C.beak, 0, -.01, .28, 6); beak.rotation.x = PI / 2;
  const beakLo = cone(head, .05, .14, '#c89a20', 0, -.05, .24, 5); beakLo.rotation.x = PI / 2 + .2;
  const comb = [];
  for (let i = 0; i < 5; i++) { const b = ball(head, .07 + (i === 1 || i === 2 ? .02 : 0), C.comb, 0, .2 + Math.sin(i / 4 * PI) * .05, .14 - i * .07, 0); b.scale.set(.45, 1.1, .8); comb.push(b); }
  const wattle = [];
  for (const sx of [-1, 1]) { const w = ball(head, .06, C.comb, sx * .04, -.13, .15, 0); w.scale.set(.6, 1.3, .8); wattle.push(w); }
  for (const sx of [-1, 1]) { ball(head, .045, C.eye, sx * .13, .05, .1, 0, { noShadow: true }); ball(head, .022, '#140d0a', sx * .158, .055, .11, 0, { noShadow: true }); }
  // wings, folded on the flanks
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = pivot(body, sx * .42, .12, .18); w.rotation.order = 'ZYX';
    const m = ball(w, .5, C.wing, sx * .02, -.08, -.32, 1); m.scale.set(.18, .55, .95);
    const bar = ball(w, .4, C.bar, sx * .04, -.18, -.5, 1); bar.scale.set(.14, .35, .9);
    const tip = pivot(w, 0, -.05, -.7); const tp = ball(tip, .35, C.tail2, sx * .01, -.05, -.18, 1); tp.scale.set(.12, .45, .9);
    wings.push({ w, tip, sx });
  }
  // the tail: a fan of sickle feathers arching up and back
  const tailP = pivot(body, 0, .22, -.62), tail = [];
  for (let i = 0; i < 7; i++) {
    const u = i / 6 - .5, f = pivot(tailP, u * .3, 0, 0); f.rotation.set(-.95 - Math.abs(u) * .2 + (i % 2) * .12, u * 1.1, 0, 'YXZ');
    const c = i % 2 ? C.tail : C.tail2;
    ball(f, .5, c, 0, 0, -.42, 1).scale.set(.07, .12, 1);
    const tip = pivot(f, 0, 0, -.88); tip.rotation.x = .9;
    ball(tip, .45, c, 0, 0, -.32, 1).scale.set(.06, .1, .8);
    tail.push({ f, tip, u, rx: f.rotation.x });
  }
  // legs: a feathered drumstick, a scaly yellow shank with a spur, three toes forward and one back
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = pivot(body, sx * .26, -.32, -.02);
    const th = ball(hip, .2, C.body, 0, -.16, 0, 1); th.scale.set(1, 1.45, 1.15);
    const knee = pivot(hip, 0, -.45, 0);
    tcyl(knee, .075, .06, .72, C.leg, 0, -.36, 0, 7);
    const spur = cone(knee, .035, .14, '#d8c8a0', 0, -.5, -.08, 5); spur.rotation.x = -2.2;
    const foot = pivot(knee, 0, -.72, 0), toes = [];
    for (const a of [-.45, 0, .45]) { const t = pivot(foot, 0, -.02, 0); t.rotation.y = a; tcyl(t, .035, .045, .3, C.leg, 0, 0, .15, 5).rotation.x = PI / 2; cone(t, .03, .08, '#2a2018', 0, 0, .32, 5).rotation.x = PI / 2; toes.push(t); }
    const back = pivot(foot, 0, -.02, 0); tcyl(back, .03, .04, .18, C.leg, 0, 0, -.09, 5).rotation.x = PI / 2;
    legs.push({ hip, knee, foot, toes, sx, lastPh: 0 });
  }
  const h = { root, body, neck, head, comb, wattle, beak: beakLo, wings, tail, tailP, legs, saddle, seat, kind: 'rooster',
    t: Math.random() * 10, cycle: 0, spd: 0, strike: 0, look: 0, lookT: 2, lookTo: 0, peck: 0, peckT: 4 + Math.random() * 4, flap: 0, crouch: 0 };
  finish(root, { [C.body]: TILE.feather(C.body), [C.hackle]: TILE.feather(C.hackle), [C.breast]: TILE.feather(C.breast), [C.wing]: TILE.feather(C.wing),
    [C.bar]: TILE.feather(C.bar), [C.tail]: TILE.feather(C.tail), [C.tail2]: TILE.feather(C.tail2), [C.leg]: TILE.scale(C.leg), [C.lea]: TILE.lea(C.lea), '#d07a20': TILE.feather('#d07a20') });
  animateRooster(h, 0, {});
  return h;
}
const _rf = [0, 0];
// st: {mps, turn, sprint, mounted}
export function animateRooster(h, dt, st = {}) {
  h.t += dt;
  const mps = Math.max(0, st.mps || 0), moving = mps > .15, k = 1 - Math.exp(-dt * 8);
  h.spd += (Math.min(1, mps / 15) - h.spd) * (1 - Math.exp(-dt * 4));
  // the stride: quicker and longer with speed; a run spends less of it with a foot down
  const f = moving ? clamp(.9 + mps * .26, .9, 5.2) : 0, duty = clamp(.62 - mps * .018, .34, .62);
  if (moving) h.cycle = (h.cycle + dt * f) % 1;
  const amp = clamp(mps / 2, 0, 1), crouch = Math.min(.13, mps * .008);
  h.crouch += (crouch - h.crouch) * k;
  const cyc = h.cycle, bob = moving ? Math.cos(cyc * PI2 * 2) * (.025 + .02 * h.spd) * amp : Math.sin(h.t * 1.3) * .006;
  h.body.position.y = 1.42 - h.crouch + bob;
  h.body.rotation.z = Math.sin(cyc * PI2) * .05 * amp - (st.turn || 0) * .12 * h.spd;
  h.body.rotation.x = .04 * h.spd + (moving ? Math.sin(cyc * PI2 * 2) * .02 : 0);
  h.saddle.rotation.x = -h.body.rotation.x * .6;
  // legs: each foot walks a line on the ground (stance) and swings forward (lifted) through IK; left and right half a stride apart
  const stance = moving ? mps * duty / Math.max(f, .01) : 0, S = Math.min(1.3, stance);
  h.strike = 0;
  for (const lg of h.legs) {
    const ph = (cyc + (lg.sx > 0 ? .5 : 0)) % 1;
    let z, y;
    if (!moving) { z = .04; y = 0; }
    else if (ph < duty) { z = S / 2 - S * (ph / duty) + .04; y = 0; }
    else { const u = (ph - duty) / (1 - duty); z = -S / 2 + S * smooth(u) + .04; y = Math.sin(u * PI) * (.12 + .25 * h.spd); }
    if (moving && ph < lg.lastPh) h.strike++; lg.lastPh = ph;
    const hipY = h.body.position.y - .32, dy = (y + .06) - hipY, dz = z + .02;
    const [a, b] = legIK(dz, dy, .45, .72, -1); // the hock bends back, as a bird's does
    lg.hip.rotation.x += (a - h.body.rotation.x - lg.hip.rotation.x) * Math.min(1, k * 2.5);
    lg.knee.rotation.x += (b - lg.knee.rotation.x) * Math.min(1, k * 2.5);
    lg.foot.rotation.x = -(lg.hip.rotation.x + lg.knee.rotation.x + h.body.rotation.x); // the foot flat on the ground
    const curl = moving && ph >= duty ? Math.sin((ph - duty) / (1 - duty) * PI) * .9 : 0;
    for (const t of lg.toes) t.rotation.x = curl;
  }
  // the head: held still and thrust (the hen's bob) on the move; looks about and pecks at rest
  h.lookT -= dt; if (h.lookT < 0) { h.lookT = 1 + Math.random() * 3; h.lookTo = (Math.random() - .5) * 1.4; }
  h.look += ((moving ? (st.turn || 0) * .4 : h.lookTo) - h.look) * k * .6;
  if (!moving && !st.mounted) { h.peckT -= dt; if (h.peckT < 0) { h.peck = .01; h.peckT = 5 + Math.random() * 7; } }
  if (h.peck > 0) { h.peck += dt / .7; if (h.peck >= 1) h.peck = 0; }
  const pk = h.peck > 0 ? Math.sin(h.peck * PI) : 0, thrust = moving ? ((cyc * 2) % 1) * .1 - .05 : 0;
  h.neck.rotation.x = .2 + pk * 1.2 + h.spd * .45 + thrust;
  h.neck.rotation.y = h.look * .5;
  h.head.rotation.x = -.2 - h.spd * .45 - pk * .3 - thrust;
  h.head.rotation.y = h.look * .5;
  h.beak.rotation.x = PI / 2 + .2 + (st.crow > 0 ? Math.sin(Math.min(1, st.crow) * PI) * .5 : 0);
  for (const [i, c] of h.comb.entries()) c.rotation.z = Math.sin(h.t * 9 + i) * .04 * (amp + .2);
  for (const w of h.wattle) w.rotation.x = Math.sin(h.t * 7 + w.position.x) * .15 * (amp + .2) + thrust;
  // wings: folded, or flapping half open on a sprint
  h.flap += ((st.sprint && moving ? 1 : 0) - h.flap) * (1 - Math.exp(-dt * 6));
  const beat = Math.sin(h.t * 15) * .5 + .5;
  for (const w of h.wings) {
    w.w.rotation.z = w.sx * (h.flap * (.35 + beat * .9));
    w.w.rotation.y = w.sx * h.flap * -.25;
    w.tip.rotation.y = w.sx * h.flap * beat * .3;
  }
  // the tail sways with the stride and lifts at speed
  h.tailP.rotation.y = Math.sin(cyc * PI2) * .08 * amp + Math.sin(h.t * .9) * .03;
  h.tailP.rotation.x = -h.spd * .25;
  for (const t of h.tail) t.tip.rotation.x = .9 + Math.sin(h.t * 2.4 + t.u * 3) * .05 + h.spd * .2;
}

// ====================================================================== the dragons
// Faces +z, root at the hanging hind claws. Built at a horse's scale inside h.model, which is drawn DRAGON_SCALE times as
// big; h.seat sits on the shoulders, just ahead of the wings. The wings are bones (shoulder, elbow, wrist with its clawed
// thumb, four two-jointed fingers) with membrane panels re-laid each frame between the bones, the flank and the base of the
// tail, so they can beat open and fold back flat along the body.
// Round 31 (Roy): 15% smaller (DRAGON_SCALE 2 -> 1.7), far more detail, and each colour its own beast (FORM):
// the GREEN has two heads on two necks that look about on their own; the RED is thick-set under big raised scale plates,
// with a ram's horns, a nose horn and a spiked club of a tail; the BLACK is lean, long-horned, and its tail splits in two
// blades at the end; the YELLOW wears a crown of horns webbed into a frill that flares when it roars, and finned tail.
// The wings: arm and finger bones with knuckles, a hooked claw on the thumb, a spur at the elbow, a membrane panel between
// every two bones (each its own shade, darker at the root, paler and scalloped at the trailing edge, darker underneath).
export const DRAGON_SCALE = 1.7;
const ARM = [.5, .6]; // upper arm, forearm
const FINGERS = [1.3, 1.2, 1.04, .84], F_OPEN = [.02, .44, .84, 1.24], F_FOLD = [.02, .1, .18, .26];
const FORM = {
  green: { girth: 1, heads: 2, neckK: .84, horns: 'swept', tail: 'spade' },
  yellow: { girth: 1, heads: 1, neckK: 1, horns: 'crown', tail: 'fin' },
  black: { girth: .93, heads: 1, neckK: .94, horns: 'long', tail: 'fork' },
  red: { girth: 1.2, heads: 1, neckK: 1.18, horns: 'ram', tail: 'club', plates: true },
};
const _a = new THREE.Vector3(), _bm = new THREE.Matrix4(), _Yv = new THREE.Vector3(0, 1, 0), _Xv = new THREE.Vector3(1, 0, 0), _dv = new THREE.Vector3();
const _m4 = new THREE.Matrix4(), _p4 = new THREE.Vector3(), _s4 = new THREE.Vector3(), _q4 = new THREE.Quaternion(), _q5 = new THREE.Quaternion(), _e4 = new THREE.Euler();
const hexMix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
// a horn or spike: a cone with its base at `at`, pointing along dir
function spike(parent, r, len, color, at, dir, seg = 5, opts) {
  _dv.set(dir[0], dir[1], dir[2]).normalize();
  const c = cone(parent, r, len, color, at[0] + _dv.x * len / 2, at[1] + _dv.y * len / 2, at[2] + _dv.z * len / 2, seg, opts);
  c.quaternion.setFromUnitVectors(_Yv, _dv); return c;
}
// a curved horn: spikes end to end, each turned to the next direction, thinning (dirs: one per piece)
function horn(parent, r, len, color, at, dirs) {
  let p = at.slice(), rr = r; const n = dirs.length;
  dirs.forEach((d, i) => {
    const l = len / n * (1 - i * .12); spike(parent, rr, l * 1.08, color, p, d, 5);
    _dv.set(d[0], d[1], d[2]).normalize(); p = [p[0] + _dv.x * l, p[1] + _dv.y * l, p[2] + _dv.z * l]; rr *= .62;
  });
  return p;
}
// many small parts as one mesh (one draw call): {k: 'box' | 'scute' (a low four-sided pyramid, a raised scale), p, s,
// n: the part's up (a surface normal), tilt: then leaned about its own x (negative: its tip back along -z)}
const PARTG = {};
const partGeo = (k) => (PARTG[k] ||= k === 'scute' ? new THREE.ConeGeometry(1, 1, 4) : new THREE.BoxGeometry(1, 1, 1));
function merged(parent, color, parts) {
  if (!parts.length) return null;
  const pos = [], nor = [], uv = [], idx = []; let base = 0;
  for (const q of parts) {
    const g = partGeo(q.k || 'box').clone();
    if (q.n) { _q4.setFromUnitVectors(_Yv, _dv.set(q.n[0], q.n[1], q.n[2]).normalize()); if (q.tilt) _q4.multiply(_q5.setFromAxisAngle(_Xv, q.tilt)); }
    else _q4.setFromEuler(_e4.set(...(q.r || [0, 0, 0])));
    if (q.k === 'scute') g.translate(0, .5, 0); // (its base on the surface)
    g.applyMatrix4(_m4.compose(_p4.set(q.p[0], q.p[1], q.p[2]), _q4, _s4.set(q.s[0], q.s[1], q.s[2])));
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); }
    for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    base += P.count; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat(color)); m.castShadow = true; parent.add(m); return m;
}
// a flat web (a frill, a fin, a tail blade): a fan from `c` round the points, its colour from cc at the root to ce at the rim
let FANM = null;
function fan(parent, c, pts, cc, ce, closed = false) {
  FANM ||= new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, gradientMap: toonRamp() });
  const pos = [...c], col = [], C0 = new THREE.Color(cc), C1 = new THREE.Color(ce), idx = [];
  col.push(C0.r, C0.g, C0.b);
  for (const p of pts) { pos.push(...p); col.push(C1.r, C1.g, C1.b); }
  for (let i = 1; i < pts.length; i++) idx.push(0, i, i + 1);
  if (closed) idx.push(0, pts.length, 1);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, FANM); m.castShadow = true; m.userData.noOutline = true; m.userData.fx = true; parent.add(m); return m;
}
// a point on the trunk's ellipsoid (radii rx, ry, rz about (0, y0, 0)) at angle a round from the top and z along, and its normal
function onTrunk(rx, ry, rz, y0, a, z, lift = 0) {
  const k = Math.sqrt(Math.max(.02, 1 - (z / rz) ** 2)), x = Math.sin(a) * rx * k, y = Math.cos(a) * ry * k;
  const n = [x / (rx * rx), y / (ry * ry), z / (rz * rz)], l = Math.hypot(...n);
  return { p: [x + n[0] / l * lift, y0 + y + n[1] / l * lift, z + n[2] / l * lift], n: [n[0] / l, n[1] / l, n[2] / l] };
}

// ---------------------------------------------------------------- the head
function makeHead(parent, C, Fm, side) {
  const head = pivot(parent, 0, .04, 0), dk = hexMix(C.dark, '#000000', .2);
  const skull = ball(head, .17, C.body, 0, .02, 0, 1); skull.scale.set(.92, .82, 1.1);
  ball(head, .13, C.dark, 0, .085, -.04, 1).scale.set(.75, .5, 1.05); // the darker crown of the skull
  const snout = box(head, .19, .11, .3, C.body, 0, 0, .25); snout.rotation.x = .07;
  box(head, .1, .035, .27, C.dark, 0, .055, .24).rotation.x = .1; // the ridge of the nose
  box(head, .15, .03, .27, C.belly, 0, -.062, .24); // the upper lip's underside
  for (const sx of [-1, 1]) {
    ball(head, .026, dk, sx * .055, .045, .385, 0, { noShadow: true }).scale.set(1, .7, 1); // nostril
    const br = box(head, .075, .045, .17, C.dark, sx * .085, .093, .07); br.rotation.set(-.12, sx * .3, sx * -.35); // brow ridge
    ball(head, .036, C.eye, sx * .1, .062, .12, 0, { emissive: C.eye, noShadow: true });
    box(head, .008, .05, .022, '#140c0a', sx * .134, .063, .128, { noShadow: true }).rotation.y = sx * .5; // the slit pupil
    for (let i = 0; i < 4; i++) cone(head, .013, .05 - i * .004, '#f4ecd8', sx * .075, -.085, .36 - i * .065, 4, { noShadow: true }).rotation.x = PI;
    spike(head, .028, .13, C.horn, [sx * .12, -.03, -.03], [sx * .8, -.15, -.7], 4); // cheek spike
    box(head, .02, .06, .14, C.dark, sx * .1, -.02, .26).rotation.y = sx * .08; // the lip line
  }
  const jaw = pivot(head, 0, -.06, .02);
  box(jaw, .16, .05, .31, C.dark, 0, -.02, .19);
  box(jaw, .12, .025, .26, C.belly, 0, -.048, .18);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) cone(jaw, .012, .045, '#f4ecd8', sx * .06, .02, .3 - i * .07, 4, { noShadow: true });
  let frill = null;
  if (Fm.horns === 'swept') { // green: two swept horns and a pair of webbed ear fins
    for (const sx of [-1, 1]) {
      horn(head, .042, .3, C.horn, [sx * .075, .1, -.06], [[sx * .3, .5, -1], [sx * .2, .75, -1]]);
      spike(head, .022, .13, C.horn, [sx * .11, .06, -.05], [sx * .7, .4, -.8], 4);
      fan(head, [sx * .12, .02, -.02], [[sx * .16, .1, -.06], [sx * .3, .07, -.18], [sx * .22, .02, -.14], [sx * .27, -.03, -.22], [sx * .14, -.04, -.1]], C.dark, C.fin);
    }
  } else if (Fm.horns === 'ram') { // red: heavy ram's horns curling back and down, a nose horn, brow plates
    for (const sx of [-1, 1]) {
      horn(head, .07, .52, C.horn, [sx * .09, .1, -.05], [[sx * .5, .75, -.55], [sx * .45, .1, -1], [sx * .15, -.85, -.4], [sx * .05, -.4, .9]]);
      box(head, .09, .05, .13, C.dark, sx * .09, .12, .03).rotation.set(-.2, sx * .2, sx * -.25);
    }
    spike(head, .05, .15, C.horn, [0, .065, .3], [0, 1, .35], 5);
    spike(head, .03, .08, C.horn, [0, .07, .2], [0, 1, .1], 4);
  } else if (Fm.horns === 'long') { // black: long straight horns swept back, a lower pair, spines along the jaw
    for (const sx of [-1, 1]) {
      spike(head, .045, .5, C.horn, [sx * .07, .1, -.07], [sx * .22, .38, -1], 6);
      spike(head, .03, .28, C.horn, [sx * .11, .02, -.06], [sx * .5, .05, -1], 5);
      for (let i = 0; i < 3; i++) spike(jaw, .014, .06, C.horn, [sx * .08, -.03, .12 - i * .07], [sx * .7, -.4, -.6], 4);
    }
  } else if (Fm.horns === 'crown') { // yellow: a crown of seven horns webbed into a frill that flares
    frill = pivot(head, 0, .05, -.1);
    const tips = [], n = 7;
    for (let i = 0; i < n; i++) {
      const f = -1.4 + i * 2.8 / (n - 1), d = [Math.sin(f), Math.cos(f) * .95 + .1, -.6], len = .3 - Math.abs(f) * .05;
      const at = [Math.sin(f) * .1, Math.cos(f) * .07, 0]; spike(frill, .03, len, C.horn, at, d, 5);
      _dv.set(...d).normalize(); tips.push([at[0] + _dv.x * len, at[1] + _dv.y * len, at[2] + _dv.z * len]);
    }
    const rim = [];
    tips.forEach((t, i) => { rim.push(t); if (i < n - 1) { const u = tips[i + 1]; rim.push([(t[0] + u[0]) * .36, (t[1] + u[1]) * .36, (t[2] + u[2]) * .4 - .02]); } });
    fan(frill, [0, -.01, -.02], rim, C.dark, C.fin);
  }
  return { head, jaw, frill, side };
}

// ---------------------------------------------------------------- the dragon
export function makeDragon(color = 'green') {
  const C = DRAGON_COLORS[color] || DRAGON_COLORS.green, Fm = FORM[color] || FORM.green, gth = Fm.girth, root = new THREE.Group();
  const model = pivot(root, 0, 0, 0); model.scale.setScalar(DRAGON_SCALE);
  const body = pivot(model, 0, .8, 0), plateC = C.plate || C.dark, scuteC = hexMix(C.belly, C.dark, .3);
  const RX = .3 * gth, RY = .3 * (1 + (gth - 1) * .6), RZ = .65; // the trunk's ellipsoid
  // the trunk: chest, shoulders and haunches; the pale belly underneath, the darker back on top
  ball(body, .5, C.body, 0, 0, 0, 2).scale.set(RX * 2, RY * 2, 1.3);
  ball(body, .34, C.body, 0, .04, .42, 1).scale.set(.85 * gth, .85, .9);
  ball(body, .3, C.body, 0, 0, -.45, 1).scale.set(.92 * gth, .9, 1);
  ball(body, .45, C.belly, 0, -.11, .02, 1).scale.set(.56 * gth, .45, 1.32);
  ball(body, .44, C.dark, 0, .2 * RY / .3, -.04, 1).scale.set(.36 * gth, .26, 1.22);
  // the belly's scutes, crosswise plates from the chest to the vent
  const scutes = [];
  for (let z = .46; z > -.56; z -= .1) { const k = Math.sqrt(Math.max(.05, 1 - (z / .6) ** 2)); scutes.push({ p: [0, -.11 - .2 * k - .004, z], s: [.44 * gth * k, .026, .085], r: [z * .5, 0, 0] }); }
  merged(body, scuteC, scutes);
  // scale plates: the red's big raised rows on back and flanks; every dragon's lateral line of small dark scales
  const plates = [];
  if (Fm.plates) {
    for (const a of [-1.85, -1.4, -.95, -.5, .5, .95, 1.4, 1.85]) for (let z = .52; z > -.6; z -= .135) {
      if (Math.abs(a) < .6 && z > .05 && z < .55) continue; // (the saddle)
      const T = onTrunk(RX, RY, RZ, 0, a + (Math.round(z * 7.4) % 2 ? .12 : -.12), z, -.01), sz = 1 - Math.abs(a) * .18;
      plates.push({ k: 'scute', p: T.p, n: T.n, tilt: -1.05, s: [.1 * sz, .1 * sz, .13 * sz] });
    }
  } else for (const a of [-1.6, 1.6]) for (let z = .4; z > -.5; z -= .11) { const T = onTrunk(RX, RY, RZ, 0, a, z, -.005); plates.push({ k: 'scute', p: T.p, n: T.n, tilt: -1.2, s: [.04, .04, .06] }); }
  merged(body, Fm.plates ? plateC : C.dark, plates);
  // the spines down the back, two-toned (behind the saddle; the neck and tail carry their own)
  for (let i = 0; i < 7; i++) {
    const z = .05 - i * .1, k = Math.sqrt(Math.max(.05, 1 - (z / RZ) ** 2)), y = RY * k + .01, ht = (.13 - Math.abs(i - 3) * .012) * (Fm.plates ? 1.15 : 1);
    spike(body, .05, ht * .45, C.dark, [0, y - .02, z], [0, .55, -1], 4);
    spike(body, .032, ht, C.horn, [0, y + .01, z - .02], [0, .55, -1], 4);
  }
  // the saddle on the shoulders, with a horn to hold
  const sd = ball(body, .26, '#5a3720', 0, .26 + (RY - .3), .3, 1); sd.scale.set(1.02 * gth, .3, 1.1);
  box(body, .05, .14, .05, '#c8913a', 0, .36 + (RY - .3), .46).rotation.x = -.3;
  for (const sx of [-1, 1]) box(body, .02, .34, .05, '#3e2617', sx * .26 * gth, .14, .32).rotation.z = sx * .22;
  const saddle = pivot(body, 0, .34 + (RY - .3), .3), seat = pivot(saddle, 0, -.9 / DRAGON_SCALE, 0);
  // necks and heads (the green has two)
  const heads = [];
  const nh = Fm.heads, nk = Fm.neckK;
  for (let hI = 0; hI < nh; hI++) {
    const side = nh > 1 ? (hI ? 1 : -1) : 0, segs = [], yaw = side * .42;
    ball(body, .22 * nk, C.body, side * .12, .1, .56, 1).scale.set(1, .95, 1.1); // the neck's root
    let np = pivot(body, side * .15, .12, .6); np.rotation.order = 'YXZ';
    for (let i = 0; i < 5; i++) {
      const r0 = (.185 - i * .016) * nk, r1 = r0 - .016 * nk;
      tcyl(np, r1, r0, .235, C.body, 0, .115, 0, 8);
      ball(np, r0 * .82, C.belly, 0, .115, r0 * .38, 0).scale.set(.8, 1.35, .5); // the throat's plates
      box(np, r0 * .7, .2, .03, C.dark, 0, .115, -r0 * .9); // the dark nape
      spike(np, .03 * nk, .1 - i * .008, C.horn, [0, .1, -r0 * .85], [0, .4, -1], 4);
      if (Fm.plates) merged(np, plateC, [-1, 1].flatMap((sx) => [.03, .16].map((y) => ({ k: 'scute', p: [sx * r0 * .82, y, -r0 * .45], n: [sx * .85, 0, -.5], tilt: -1.2, s: [.06, .06, .08] }))));
      if (Fm.horns === 'crown' && i > 1) fan(np, [0, .02, -r0 * .8], [[0, .03, -r0 - .12], [0, .14, -r0 - .1], [0, .2, -r0 * .8]], C.dark, C.fin); // a webbed crest down the neck
      segs.push(np); const n2 = pivot(np, 0, .225, 0); n2.rotation.x = -.12; np = n2;
    }
    const H = makeHead(np, C, Fm, side);
    heads.push({ ...H, segs, yaw, look: 0, lookT: 1 + hI * 1.7, lookTo: 0, ph: hI * 2.3, snap: 0, snapT: 4 + Math.random() * 6 });
    segs[0].rotation.y = yaw;
  }
  // the tail (the black's splits in two at the end)
  const tail = [], forks = [];
  const tr = (i) => .2 * gth * (1 - i / 9.5) + .022;
  const tailSeg = (tp, r0, r1, i, plate) => {
    tcyl(tp, r1, r0, .25, C.body, 0, 0, -.12, 7).rotation.x = -PI / 2;
    box(tp, r0 * 1.05, .02, .22, C.belly, 0, -r0 * .9, -.12);
    box(tp, r0 * .7, .02, .22, C.dark, 0, r0 * .93, -.12);
    spike(tp, .028, .1 - i * .006, C.horn, [0, r0 * .88, -.07], [0, .5, -1], 4);
    if (plate) merged(tp, plateC, [-1, 1].map((sx) => ({ k: 'scute', p: [sx * r0 * .8, r0 * .3, -.1], n: [sx, .5, -.2], tilt: -1.2, s: [.06, .06, .09] })));
  };
  let tp = pivot(body, 0, .02, -.62);
  const nMain = Fm.tail === 'fork' ? 6 : 9;
  for (let i = 0; i < nMain; i++) { tailSeg(tp, tr(i), tr(i + 1), i, Fm.plates); tail.push(tp); tp = pivot(tp, 0, 0, -.24); }
  if (Fm.tail === 'spade') {
    fan(tp, [0, 0, -.12], [[0, 0, 0], [.1, 0, -.04], [.16, 0, -.14], [.05, 0, -.24], [0, 0, -.36], [-.05, 0, -.24], [-.16, 0, -.14], [-.1, 0, -.04]], C.dark, C.fin, true);
    spike(tp, .03, .1, C.horn, [0, .02, -.08], [0, .4, -1], 4);
  } else if (Fm.tail === 'club') {
    ball(tp, .12, C.dark, 0, 0, -.1, 1).scale.set(1, .8, 1.3);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7]]) spike(tp, .04, .13, C.horn, [x * .09, y * .07, -.1], [x, y, -.25], 4);
    spike(tp, .04, .12, C.horn, [0, 0, -.24], [0, 0, -1], 4);
  } else if (Fm.tail === 'fin') {
    fan(tp, [0, 0, -.06], [[0, .02, .05], [0, .2, -.02], [0, .26, -.2], [0, .08, -.2], [0, .02, -.38], [0, -.06, -.2], [0, -.18, -.16], [0, -.12, -.02], [0, -.02, .05]], C.dark, C.fin);
    for (let i = 5; i < 9; i++) { const s = tail[i], r = tr(i); fan(s, [0, r * .8, -.12], [[0, r * .8, 0], [0, r + .1 + (i - 5) * .015, -.08], [0, r * .8, -.24]], C.dark, C.fin); }
  } else if (Fm.tail === 'fork') {
    for (const s of [-1, 1]) {
      const chain = []; let fp = pivot(tp, s * .025, 0, .02); fp.rotation.y = s * .32;
      for (let i = 0; i < 4; i++) { const r0 = tr(6 + i) * .78, r1 = tr(7 + i) * .78; tailSeg(fp, r0, r1, 6 + i, false); chain.push(fp); fp = pivot(fp, 0, 0, -.24); }
      fan(fp, [0, 0, -.1], [[0, 0, .02], [s * .1, 0, -.06], [s * .07, 0, -.16], [s * .02, 0, -.32], [-s * .04, 0, -.16], [-s * .05, 0, -.02]], C.dark, C.fin, true);
      spike(fp, .022, .14, C.horn, [s * .07, 0, -.06], [s * 1, 0, .2], 4); // the barb
      forks.push({ chain, s, base: chain[0] });
    }
  }
  // legs: the front pair small and tucked, the hind pair hanging with their claws
  const legs = [];
  for (const [sx, front] of [[-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const hip = pivot(body, sx * (front ? .2 : .22) * gth, front ? -.12 : -.1, front ? .42 : -.42);
    if (!front) { ball(hip, .17 * gth, C.body, 0, -.08, 0, 1).scale.set(.85, 1.35, 1.15); merged(hip, Fm.plates ? plateC : C.dark, [-.02, -.12].map((y) => ({ k: 'scute', p: [sx * .14 * gth, y, -.02], n: [sx, .2, -.3], tilt: -1.1, s: [.05, .05, .07] }))); }
    else ball(hip, .09 * gth, C.body, 0, -.03, 0, 1);
    const L1 = front ? .22 : .3, L2 = front ? .2 : .3;
    tcyl(hip, front ? .045 : .07, front ? .06 : .09, L1, C.body, 0, -L1 / 2, 0, 6);
    const knee = pivot(hip, 0, -L1, 0);
    ball(knee, front ? .045 : .065, C.dark, 0, 0, 0, 0);
    tcyl(knee, front ? .035 : .05, front ? .045 : .065, L2, C.body, 0, -L2 / 2, 0, 6);
    box(knee, front ? .05 : .07, L2 * .7, .02, C.belly, 0, -L2 / 2, front ? .038 : .055); // the scaled front of the shin
    const foot = pivot(knee, 0, -L2, 0);
    box(foot, front ? .08 : .11, .04, front ? .08 : .12, C.dark, 0, -.01, .03);
    for (const a of [-.4, 0, .4]) { const c = cone(foot, front ? .018 : .024, front ? .09 : .13, C.claw || C.horn, Math.sin(a) * .045, -.02, .09, 4); c.rotation.set(PI / 2 + .55, a, 0, 'YXZ'); }
    if (!front) spike(foot, .016, .07, C.claw || C.horn, [0, 0, -.03], [0, -.5, -1], 4); // the dew claw
    legs.push({ hip, knee, foot, sx, front });
  }
  // the wings
  const wings = [];
  for (const sx of [-1, 1]) {
    const sh = pivot(body, sx * .24 * gth, .24 + (RY - .3), .36); sh.rotation.order = 'YXZ';
    const bone = (p, len, r0, r1, col = C.dark) => { const b = tcyl(p, r1, r0, len, col, sx * len / 2, 0, 0, 6); b.rotation.z = sx * -PI / 2; return b; };
    bone(sh, ARM[0], .085, .055); ball(sh, .1, C.body, 0, 0, 0, 1);
    box(sh, ARM[0] * .72, .03, .05, C.body, sx * ARM[0] * .45, .04, .02); // the muscle along the upper arm
    const el = pivot(sh, sx * ARM[0], 0, 0); el.rotation.order = 'YXZ'; ball(el, .065, C.dark, 0, 0, 0, 0);
    spike(el, .03, .13, C.horn, [0, .02, -.03], [sx * .2, .3, -1], 4); // the elbow spur
    bone(el, ARM[1], .055, .038);
    const wr = pivot(el, sx * ARM[1], 0, 0); ball(wr, .055, C.dark, 0, 0, 0, 0);
    // the thumb: a short digit forward off the wrist ending in a hooked claw
    horn(wr, .028, .1, C.dark, [0, .01, .02], [[sx * .3, .4, 1]]);
    horn(wr, .025, .16, C.claw || C.horn, [sx * .03, .05, .1], [[sx * .2, .3, 1], [sx * .1, -.6, 1], [0, -1, .2]]);
    const fing = FINGERS.map((len) => {
      const f = pivot(wr, 0, 0, 0); f.rotation.order = 'YXZ';
      bone(f, len * .55, .035, .022);
      const k = pivot(f, sx * len * .55, 0, 0); k.rotation.order = 'YXZ'; ball(k, .026, C.dark, 0, 0, 0, 0);
      bone(k, len * .45, .022, .01);
      const tip = pivot(k, sx * len * .45, 0, 0);
      return { f, k, tip, len };
    });
    wings.push(makeMembrane(body, C, sx, gth, { sh, el, wr, fing }));
  }
  const h = { root, model, body, heads, neck: heads[0].segs, head: heads[0].head, jaw: heads[0].jaw, tail, forks, legs, wings, saddle, seat, kind: 'dragon', color,
    t: Math.random() * 10, tw: 0, cycle: 0, spd: 0, strike: 0, boostK: 0, wt: Math.random() * PI2, fold: 0, big: -1, flap: 0, roar: 0, bank: 0, pitch: 0, bob: 0 };
  finish(root, { [C.body]: TILE.scale(C.body), [C.belly]: TILE.grit(C.belly), [C.dark]: TILE.scale(C.dark), [C.horn]: TILE.grit(C.horn), [plateC]: TILE.big(plateC), [scuteC]: TILE.grit(scuteC),
    '#5a3720': TILE.lea('#5a3720'), '#3e2617': TILE.lea('#3e2617'), ...(Fm.plates ? { [C.body]: TILE.big(C.body) } : {}) });
  // which face of each wing's membrane is its top: laid out flat and open once, the paler material goes on that face
  for (const w of h.wings) { w.sh.rotation.set(0, 0, 0); w.el.rotation.set(0, 0, 0); w.fing.forEach((F, j) => F.f.rotation.set(0, w.sx * F_OPEN[j], 0)); layMembrane(h, w); w.orient(); }
  animateDragon(h, 0, {});
  return h;
}

// ---------------------------------------------------------------- the wing membranes
// anchors: 0 shoulder, 1 elbow, 2 wrist, then each finger's knuckle and tip, then the flank and the base of the tail (fixed
// on the body). Each panel is a polygon of anchors and scallops (a point on the trailing edge between two anchors, drawn in
// toward the wrist), laid as a fan from its middle; its own vertices, so each panel has its own shade.
function makeMembrane(body, C, sx, gth, W) {
  const nf = W.fing.length, K = (j) => 3 + j * 2, T = (j) => 4 + j * 2, FL = 3 + nf * 2, TB = FL + 1, nA = TB + 1;
  const sc = (a, b, n, depth) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / (n + 1); return [a, b, t, depth * (1 + (i % 2 ? -.18 : .12))]; });
  const panels = [[0, 2, 1]];
  for (let j = 0; j < nf - 1; j++) panels.push([2, K(j), T(j), ...sc(T(j), T(j + 1), 5, .26), T(j + 1), K(j + 1)]);
  panels.push([2, K(nf - 1), T(nf - 1), ...sc(T(nf - 1), TB, 7, .22), TB, FL, 1]);
  panels.push([0, 1, FL]);
  // vertices and colours (root dark, bones the panel's shade, the trailing edge paler and thinner-looking)
  const edgeTo = C.fin && /^#[0-4]/.test(C.wing) ? C.fin : '#fff4d8';
  let nv = 0; const idx = [], col = [], offs = [];
  panels.forEach((P, pi) => {
    offs.push(nv);
    const pc = pi % 2 ? hexMix(C.wing, C.wing2, .22) : C.wing, cc = new THREE.Color(hexMix(pc, C.wing2, .45)), cb = new THREE.Color(pc), ce = new THREE.Color(hexMix(pc, edgeTo, .2));
    col.push(cc.r, cc.g, cc.b);
    for (const q of P) { const c = Array.isArray(q) ? ce : q <= 1 || q >= FL ? cc : cb; col.push(c.r, c.g, c.b); }
    for (let i = 0; i < P.length; i++) idx.push(nv, nv + 1 + i, nv + 1 + (i + 1) % P.length);
    nv += P.length + 1;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const mk = (c, side) => new THREE.MeshToonMaterial({ color: c, vertexColors: true, side, gradientMap: toonRamp() });
  let mTop = mk('#ffffff', THREE.FrontSide), mUnder = mk('#8c8696', THREE.BackSide);
  const front = new THREE.Mesh(geo, mTop), back = new THREE.Mesh(geo, mUnder);
  for (const m of [front, back]) { m.frustumCulled = false; m.userData.noOutline = true; m.userData.fx = true; body.add(m); }
  front.castShadow = true;
  const w = { ...W, sx, memb: front, back, panels, offs, nA, FL, TB, pts: new Float32Array(nA * 3), fl: [sx * .2 * gth, .14, -.3], tb: [sx * .1, .06, -.95] };
  w.orient = () => { // the normal of the first finger panel's first triangle: if it faces down, swap the two faces' shades
    const A = geo.attributes.position.array, o = offs[1] * 3, v = (i) => new THREE.Vector3(A[o + i * 3], A[o + i * 3 + 1], A[o + i * 3 + 2]);
    const c = v(0), n = v(1).sub(c).cross(v(2).sub(c));
    if (n.y < 0) { front.material = mk('#8c8696', THREE.FrontSide); back.material = mk('#ffffff', THREE.BackSide); }
  };
  return w;
}
function layMembrane(h, w) {
  const B = h.body, P = w.memb.geometry.attributes.position, A = P.array, Q = w.pts;
  B.updateMatrixWorld(true); _bm.copy(B.matrixWorld).invert();
  const put = (i, o) => { _a.setFromMatrixPosition(o.matrixWorld).applyMatrix4(_bm); Q[i * 3] = _a.x; Q[i * 3 + 1] = _a.y; Q[i * 3 + 2] = _a.z; };
  put(0, w.sh); put(1, w.el); put(2, w.wr);
  w.fing.forEach((F, j) => { put(3 + j * 2, F.k); put(4 + j * 2, F.tip); });
  Q.set(w.fl, w.FL * 3); Q.set(w.tb, w.TB * 3);
  const wx = Q[6], wy = Q[7], wz = Q[8];
  w.panels.forEach((Pn, pi) => {
    let o = w.offs[pi] * 3 + 3, cx = 0, cy = 0, cz = 0;
    for (const q of Pn) {
      let x, y, z;
      if (Array.isArray(q)) {
        const [a, b, t, d] = q, s = Math.sin(t * PI) * d;
        x = lerp(Q[a * 3], Q[b * 3], t); y = lerp(Q[a * 3 + 1], Q[b * 3 + 1], t); z = lerp(Q[a * 3 + 2], Q[b * 3 + 2], t);
        x += (wx - x) * s; y += (wy - y) * s; z += (wz - z) * s;
      } else { x = Q[q * 3]; y = Q[q * 3 + 1]; z = Q[q * 3 + 2]; }
      A[o] = x; A[o + 1] = y; A[o + 2] = z; o += 3; cx += x; cy += y; cz += z;
    }
    const c = w.offs[pi] * 3, n = Pn.length; A[c] = cx / n; A[c + 1] = cy / n; A[c + 2] = cz / n;
  });
  P.needsUpdate = true; w.memb.geometry.computeVertexNormals(); w.memb.geometry.computeBoundingSphere();
}

// st: {mps, turn, fold (0 open .. 1 folded back), big (0..1 a great wingbeat under way, else <0), boost (the Shift dive:
// the tail lashes), mounted, roar (0..1), pose:'icon'}
export function animateDragon(h, dt, st = {}) {
  h.t += dt;
  const mps = Math.max(0, st.mps || 0), k = 1 - Math.exp(-dt * 6), turn = st.turn || 0;
  h.spd += (clamp(mps / 18, 0, 1.6) - h.spd) * (1 - Math.exp(-dt * 3));
  h.fold += ((st.fold || 0) - h.fold) * (dt ? 1 - Math.exp(-dt * 9) : 1);
  h.boostK += ((st.boost ? 1 : 0) - h.boostK) * (dt ? 1 - Math.exp(-dt * 3) : 1);
  const F = h.fold, sp = Math.min(1, h.spd), icon = st.pose === 'icon', BK = h.boostK;
  // the wingbeat: slow and full at a hover, quicker in flight; the downstroke faster than the upstroke
  const freq = 1.05 + sp * .55;
  h.wt = (h.wt + dt * freq * PI2) % PI2;
  const ph = h.wt, down = Math.sin(ph) < 0;
  let lift = .22 + .72 * Math.sin(ph + .35 * Math.sin(ph)), sweep = .28 + sp * .1, elbow = -.48 + (down ? 0 : .36 * Math.sin(ph)), spread = down ? 1 : .78 + .22 * (1 - Math.sin(ph));
  let bend = -Math.cos(ph + .35 * Math.sin(ph)) * .2; // the fingers lag the arm: tips bent up on the downstroke, down on the upstroke
  const big = st.big != null && st.big >= 0;
  if (big) { // one great beat: the wings rise high and come down hard
    const u = st.big;
    lift = u < .35 ? lerp(lift, 1.3, smooth(u / .35)) : lerp(1.3, -.75, smooth((u - .35) / .65)); spread = 1; elbow = u < .35 ? -.2 : -.5; sweep = .12;
    bend = u < .35 ? -.25 : .32 * Math.sin(clamp((u - .35) / .65, 0, 1) * PI);
  }
  if (icon) { lift = .55; sweep = .3; elbow = -.45; spread = 1; bend = .05; }
  // folded: swept back flat along the flanks, the tips by the tail
  lift = lerp(lift, -.12, F); sweep = lerp(sweep, 1.22, F); elbow = lerp(elbow, .42, F); spread = lerp(spread, 0, F); bend *= 1 - F;
  const prevFlap = h.flap; h.flap = Math.sin(ph); h.strike = prevFlap >= .3 && h.flap < .3 && F < .5 && !big ? 1 : 0; // the downstroke's whump
  for (const w of h.wings) {
    w.sh.rotation.set(0, w.sx * sweep, w.sx * lift);
    w.el.rotation.set(0, w.sx * elbow, w.sx * lerp(-.18, 0, F) * (down ? .4 : 1));
    w.fing.forEach((Fg, j) => {
      Fg.f.rotation.set(0, w.sx * lerp(F_FOLD[j], F_OPEN[j], spread), w.sx * (lift > .5 ? -.08 : .05) * j * .3);
      Fg.k.rotation.set(0, w.sx * lerp(.06 + j * .02, .3, F), w.sx * bend * (.6 + j * .25));
    });
    layMembrane(h, w);
  }
  // the body rides the beats (up on the downstroke), leans into its speed and banks into turns
  h.bob = icon ? 0 : -Math.sin(ph - .6) * .045 * (1 - F) * (1 - sp * .4);
  h.model.position.y = h.bob * DRAGON_SCALE;
  h.bank += ((-turn) * (.25 + sp * .2) - h.bank) * k;
  h.pitch += ((sp * .1 + F * .14) - h.pitch) * k;
  h.body.rotation.set(h.pitch, Math.sin(h.tw * .5) * .04 * BK, h.bank);
  h.saddle.rotation.set(-h.pitch * .6, -h.body.rotation.y, -h.bank * .5);
  // the necks: an easy S at a hover, stretched out ahead in the dive; each head looks about on its own and keeps level
  h.roar = st.roar > 0 ? st.roar : Math.max(0, h.roar - dt * 2);
  const ext = Math.max(F, sp * .45);
  for (const N of h.heads) {
    N.lookT -= dt;
    if (N.lookT < 0) { N.lookT = 1.5 + Math.random() * 3.5; N.lookTo = (Math.random() - .5) * (st.mounted ? .5 : 1.2) + N.side * .35; }
    N.look += ((turn * .35 + (mps > 2 ? N.side * .1 : N.lookTo)) - N.look) * k * .5;
    const sway = Math.sin(h.t * 1.3 + N.ph) * .04, bob2 = N.side ? Math.sin(h.t * .9 + N.ph) * .07 : 0;
    N.segs.forEach((n, i) => {
      const rx = i === 0 ? lerp(.95, 1.38, ext) + bob2 : lerp(-.115, -.03, ext);
      n.rotation.set(rx + (i ? Math.sin(ph + i + N.ph) * .015 : 0), (i === 0 ? N.yaw * (1 - ext * .5) : 0) + N.look * .18 + sway * (i ? 1 : 0), 0);
    });
    let sum = 0; for (const n of N.segs) sum += n.rotation.x;
    N.head.rotation.set(-sum - h.pitch * .5 + Math.sin(h.t * .8 + N.ph) * .05, N.look * .3 - N.yaw * .75 * (1 - ext * .5), Math.sin(h.t * .6 + N.ph) * .04 * N.side);
    if (N.side && !st.mounted && !icon) { N.snapT -= dt; if (N.snapT < 0) { N.snap = .01; N.snapT = 3 + Math.random() * 6; } } // the green's heads snap at the air now and then
    if (N.snap > 0) { N.snap += dt / .5; if (N.snap >= 1) N.snap = 0; }
    N.jaw.rotation.x = .05 + Math.sin(clamp(h.roar, 0, 1) * PI) * .55 + Math.max(0, Math.sin(h.t * .37 + N.ph * 2)) ** 8 * .12 + (N.snap > 0 ? Math.sin(N.snap * PI) * .35 : 0);
    if (N.frill) { const fl = 1 + Math.sin(clamp(h.roar, 0, 1) * PI) * .3 + Math.sin(h.t * 1.7) * .02; N.frill.scale.set(fl, fl, 1); N.frill.rotation.x = -.1 + (fl - 1) * .5; }
  }
  // the tail: a slow travelling wave; in the Shift dive it lashes from side to side in a big sinuous S
  h.tw += dt * lerp(1.1, 3.1, BK);
  const ta = lerp((.16 + .04 * Math.sin(h.t * .3)) * (1 - F * .8), .36, BK);
  const tailRot = (s, i) => s.rotation.set(-.06 + Math.sin(h.t * 1.6 - i * .55) * .05 * (1 - F) + (i ? .02 : -.1 * F) * (1 - BK), Math.sin(h.tw - i * .6) * ta * (.45 + i * (.1 - BK * .04)) - turn * .05, 0);
  h.tail.forEach(tailRot);
  for (const f of h.forks) {
    f.chain.forEach((s, j) => tailRot(s, h.tail.length + j));
    f.base.rotation.y += f.s * (.32 + Math.sin(h.t * 1.9) * .07 + BK * .1); // the two blades scissor a little
  }
  // legs: the hind ones hang and swing a little, both pairs tuck back in the dive and at speed
  const tuck = Math.max(F, sp * .7);
  for (const lg of h.legs) {
    const s = Math.sin(h.t * 1.2 + lg.sx) * .06;
    if (lg.front) { lg.hip.rotation.x = lerp(.5, 1.25, tuck) + s; lg.knee.rotation.x = lerp(-1.3, -1.9, tuck); lg.foot.rotation.x = .3; }
    else { lg.hip.rotation.x = lerp(.15, 1.15, tuck) + s; lg.knee.rotation.x = lerp(.5, .9, tuck); lg.foot.rotation.x = lerp(-.4, .6, tuck); }
  }
}
