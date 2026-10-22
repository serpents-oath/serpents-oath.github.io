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
  green: { name: L('ירוק', 'Green'), body: '#2f7a3a', dark: '#1d4e26', belly: '#c8c070', wing: '#4f9a48', wing2: '#2a5e2c', horn: '#e8e0c8', eye: '#ffd84a' },
  yellow: { name: L('צהוב', 'Yellow'), body: '#e8c234', dark: '#b07c1c', belly: '#f4e2a0', wing: '#e8a838', wing2: '#b86a1a', horn: '#f8f0dc', eye: '#ff5a1a' },
  black: { name: L('שחור', 'Black'), body: '#26222c', dark: '#141218', belly: '#5a4a62', wing: '#3a2e46', wing2: '#1e1826', horn: '#c8c0b0', eye: '#ff2a2a' },
  red: { name: L('אדום', 'Red'), body: '#a82418', dark: '#6a120c', belly: '#e8a060', wing: '#c8402a', wing2: '#7a1a12', horn: '#f0e4c8', eye: '#ffd84a' },
};
export const horseItem = (coat) => 'mount_horse_' + (HORSE_COATS[coat] ? coat : 'bay');
// per kind: speeds (m/s) for walk / trot / canter / gallop / Shift, the camera's step back, the bonus line
export const MOUNT_SPEC = {
  horse: { walk: 2.2, trot: 5, canter: 8.5, gallop: 14, sprint: 16.5, camK: 1.15 },
  rooster: { walk: 2.6, trot: 6, canter: 10, gallop: 15, sprint: 19, camK: 1.2 },
  dragon: { walk: 3.5, trot: 8, canter: 13, gallop: 18, sprint: 34, camK: 1.55 },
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
// Faces +z, root at the hanging hind claws. Built at a horse's scale inside h.model, which is drawn twice as big; h.seat
// sits on the shoulders, just ahead of the wings. The wings are bones (shoulder, elbow, wrist, four fingers) with one
// membrane per wing re-laid each frame between the bones, the flank and the base of the tail, so they can beat open and
// fold back flat along the body.
export const DRAGON_SCALE = 2;
const FINGERS = [1.05, .95, .82, .66], F_OPEN = [-.12, .32, .78, 1.22], F_FOLD = [.02, .1, .18, .26];
const _a = new THREE.Vector3(), _bm = new THREE.Matrix4();
export function makeDragon(color = 'green') {
  const C = DRAGON_COLORS[color] || DRAGON_COLORS.green, root = new THREE.Group();
  const model = pivot(root, 0, 0, 0); model.scale.setScalar(DRAGON_SCALE);
  const body = pivot(model, 0, .8, 0);
  // the trunk
  ball(body, .5, C.body, 0, 0, 0, 2).scale.set(.6, .6, 1.3);
  ball(body, .34, C.body, 0, .04, .42, 1).scale.set(.8, .85, .9);
  ball(body, .3, C.body, 0, 0, -.45, 1).scale.set(.9, .9, 1);
  ball(body, .45, C.belly, 0, -.11, .02, 1).scale.set(.55, .45, 1.32);
  for (let i = 0; i < 7; i++) { const s = cone(body, .045, .16 - Math.abs(i - 3) * .015, C.horn, 0, .3 + Math.sin(i / 6 * PI) * .02, .5 - i * .17, 4); s.rotation.x = -.35; }
  // the saddle on the shoulders, with a horn to hold
  const sd = ball(body, .26, '#5a3720', 0, .26, .3, 1); sd.scale.set(1, .3, 1.1);
  box(body, .05, .14, .05, '#c8913a', 0, .36, .46).rotation.x = -.3;
  for (const sx of [-1, 1]) box(body, .02, .34, .05, '#3e2617', sx * .26, .14, .32).rotation.z = sx * .22;
  const saddle = pivot(body, 0, .34, .3), seat = pivot(saddle, 0, -.9 / DRAGON_SCALE, 0);
  // neck and head
  const neck = [];
  let np = pivot(body, 0, .12, .6); np.rotation.x = .85;
  for (let i = 0; i < 4; i++) {
    const r0 = .19 - i * .02, r1 = r0 - .02;
    tcyl(np, r1, r0, .28, C.body, 0, .14, 0, 8);
    ball(np, r0 * .8, C.belly, 0, .14, r0 * .35, 0).scale.set(.8, 1.4, .5);
    const sp = cone(np, .035, .12, C.horn, 0, .14, -r0 * .9, 4); sp.rotation.x = -1.9;
    neck.push(np); const n2 = pivot(np, 0, .27, 0); n2.rotation.x = -.14; np = n2;
  }
  const head = pivot(np, 0, .04, 0);
  ball(head, .17, C.body, 0, .02, 0, 1).scale.set(.9, .8, 1.1);
  const snout = box(head, .2, .12, .32, C.body, 0, -.01, .25); snout.rotation.x = .08;
  box(head, .16, .04, .3, C.belly, 0, -.07, .24);
  const jaw = pivot(head, 0, -.06, .02);
  box(jaw, .17, .05, .32, C.dark, 0, -.02, .19);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const tt = cone(head, .015, .05, '#f4ecd8', sx * .07, -.09, .3 - i * .07, 4); tt.rotation.x = PI; }
    const hn = cone(head, .045, .3, C.horn, sx * .09, .1, -.08, 5); hn.rotation.set(-1.05, 0, sx * -.25);
    const hn2 = cone(head, .025, .14, C.horn, sx * .13, .02, -.04, 4); hn2.rotation.set(-1.3, 0, sx * -.7);
    ball(head, .035, C.eye, sx * .1, .07, .12, 0, { emissive: C.eye, noShadow: true });
    ball(head, .02, '#140c0a', sx * .108, .074, .147, 0, { noShadow: true }).scale.set(.5, 1, .5);
    ball(head, .016, C.dark, sx * .05, .04, .42, 0, { noShadow: true });
  }
  for (let i = 0; i < 4; i++) { const cr = cone(head, .03, .1 - i * .015, C.horn, 0, .14 - i * .02, .02 - i * .07, 4); cr.rotation.x = -.6; }
  // the tail
  const tail = [];
  let tp = pivot(body, 0, .02, -.62);
  for (let i = 0; i < 8; i++) {
    const r0 = .2 * (1 - i / 8.5) + .02, r1 = .2 * (1 - (i + 1) / 8.5) + .02;
    const sg = tcyl(tp, r1, r0, .25, C.body, 0, 0, -.12, 7); sg.rotation.x = -PI / 2;
    const sp = cone(tp, .03, .1 - i * .007, C.horn, 0, r0 * .9, -.1, 4); sp.rotation.x = -.5;
    tail.push(tp); const t2 = pivot(tp, 0, 0, -.24); tp = t2;
  }
  const spade = cone(tp, .12, .22, C.dark, 0, 0, -.06, 4); spade.rotation.x = -PI / 2; spade.scale.set(1, 1, .25);
  // legs: the front pair small and tucked, the hind pair hanging with their claws
  const legs = [];
  for (const [sx, front] of [[-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const hip = pivot(body, sx * (front ? .2 : .22), front ? -.12 : -.1, front ? .42 : -.42);
    if (!front) ball(hip, .16, C.body, 0, -.08, 0, 1).scale.set(.8, 1.3, 1.1);
    const L1 = front ? .22 : .3, L2 = front ? .2 : .3;
    tcyl(hip, front ? .045 : .07, front ? .06 : .09, L1, C.body, 0, -L1 / 2, 0, 6);
    const knee = pivot(hip, 0, -L1, 0);
    tcyl(knee, front ? .035 : .05, front ? .045 : .065, L2, C.body, 0, -L2 / 2, 0, 6);
    const foot = pivot(knee, 0, -L2, 0);
    for (const a of [-.4, 0, .4]) { const c = cone(foot, .022, .1, C.horn, Math.sin(a) * .04, -.01, .05, 4); c.rotation.set(PI / 2 + .5, a, 0, 'YXZ'); }
    legs.push({ hip, knee, foot, sx, front });
  }
  // the wings
  const wings = [];
  for (const sx of [-1, 1]) {
    const sh = pivot(body, sx * .24, .24, .36); sh.rotation.order = 'YXZ';
    const bone = (p, len, r0, r1) => { const b = tcyl(p, r1, r0, len, C.dark, sx * len / 2, 0, 0, 6); b.rotation.z = sx * -PI / 2; return b; };
    bone(sh, .55, .07, .05); ball(sh, .08, C.body, 0, 0, 0, 0);
    const el = pivot(sh, sx * .55, 0, 0); el.rotation.order = 'YXZ'; ball(el, .055, C.dark, 0, 0, 0, 0);
    bone(el, .7, .05, .035);
    const wr = pivot(el, sx * .7, 0, 0); ball(wr, .045, C.dark, 0, 0, 0, 0);
    const claw = cone(wr, .025, .1, C.horn, 0, .04, .02, 4); claw.rotation.x = .6;
    const fing = FINGERS.map((len) => { const f = pivot(wr, 0, 0, 0); bone(f, len, .03, .012); const tip = pivot(f, sx * len, 0, 0); return { f, tip, len }; });
    // the membrane: wrist, the finger tips with a scallop between each, the base of the tail, the flank, the elbow, the shoulder
    const idx = [];
    // vertex order: 0 shoulder, 1 elbow, 2 wrist, 3.. tips and scallops (t0 m0 t1 m1 t2 m2 t3), then flank, tail
    const T0 = 3, nt = FINGERS.length, FL = T0 + nt * 2 - 1, TB = FL + 1;
    for (let i = 0; i < nt - 1; i++) { const t = T0 + i * 2; idx.push(2, t, t + 1, 2, t + 1, t + 2); }
    const tl = T0 + (nt - 1) * 2; // the last tip
    idx.push(2, tl, TB, 2, TB, FL, 2, FL, 1, 1, FL, 0);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((TB + 1) * 3), 3)); geo.setIndex(idx);
    const memb = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: C.wing, side: THREE.DoubleSide, gradientMap: toonRamp() }));
    memb.castShadow = true; memb.frustumCulled = false; memb.userData.noOutline = true; memb.userData.fx = true; body.add(memb);
    // a darker inner band along the arm
    wings.push({ sh, el, wr, fing, memb, sx, n: TB + 1, T0, FL, TB });
  }
  const h = { root, model, body, neck, head, jaw, tail, legs, wings, saddle, seat, kind: 'dragon', color, t: Math.random() * 10, cycle: 0, spd: 0, strike: 0,
    wt: Math.random() * PI2, fold: 0, big: -1, flap: 0, look: 0, lookT: 3, lookTo: 0, roar: 0, bank: 0, pitch: 0, bob: 0 };
  finish(root, { [C.body]: TILE.scale(C.body), [C.belly]: TILE.grit(C.belly), [C.dark]: TILE.scale(C.dark), [C.horn]: TILE.grit(C.horn), '#5a3720': TILE.lea('#5a3720'), '#3e2617': TILE.lea('#3e2617') });
  animateDragon(h, 0, {});
  return h;
}
// lay a wing's membrane between its bones (in body space)
function layMembrane(h, w) {
  const B = h.body, P = w.memb.geometry.attributes.position, A = P.array;
  B.updateMatrixWorld(true); _bm.copy(B.matrixWorld).invert();
  const put = (i, o) => { o.getWorldPosition(_a).applyMatrix4(_bm); A[i * 3] = _a.x; A[i * 3 + 1] = _a.y; A[i * 3 + 2] = _a.z; };
  const at = (i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
  put(0, w.sh); put(1, w.el); put(2, w.wr);
  w.fing.forEach((F, j) => put(w.T0 + j * 2, F.tip));
  const W = at(2);
  for (let j = 0; j < w.fing.length - 1; j++) { // the scallops: halfway between two tips, drawn a quarter of the way in toward the wrist
    const a = at(w.T0 + j * 2), b = at(w.T0 + j * 2 + 2), i = w.T0 + j * 2 + 1;
    for (let c = 0; c < 3; c++) A[i * 3 + c] = lerp((a[c] + b[c]) / 2, W[c], .24);
  }
  const sx = w.sx;
  A[w.FL * 3] = sx * .2; A[w.FL * 3 + 1] = .14; A[w.FL * 3 + 2] = -.3; // the flank
  A[w.TB * 3] = sx * .1; A[w.TB * 3 + 1] = .06; A[w.TB * 3 + 2] = -.95; // the base of the tail
  P.needsUpdate = true; w.memb.geometry.computeVertexNormals(); w.memb.geometry.computeBoundingSphere();
}
// st: {mps, turn, fold (0 open .. 1 folded back), big (0..1 a great wingbeat under way, else <0), mounted, roar (0..1), pose:'icon'}
export function animateDragon(h, dt, st = {}) {
  h.t += dt;
  const mps = Math.max(0, st.mps || 0), k = 1 - Math.exp(-dt * 6);
  h.spd += (clamp(mps / 18, 0, 1.6) - h.spd) * (1 - Math.exp(-dt * 3));
  h.fold += ((st.fold || 0) - h.fold) * (dt ? 1 - Math.exp(-dt * 9) : 1);
  const F = h.fold, sp = Math.min(1, h.spd), icon = st.pose === 'icon';
  // the wingbeat: slow and full at a hover, quicker in flight; the downstroke faster than the upstroke
  const freq = 1.05 + sp * .55;
  h.wt = (h.wt + dt * freq * PI2) % PI2;
  const ph = h.wt, down = Math.sin(ph) < 0;
  let lift = .22 + .72 * Math.sin(ph + .35 * Math.sin(ph)), sweep = .12 + sp * .12, elbow = -.12 + (down ? 0 : .32 * Math.sin(ph)), spread = down ? 1 : .78 + .22 * (1 - Math.sin(ph));
  if (st.big >= 0 && st.big != null) { // one great beat: the wings rise high and come down hard
    const u = st.big;
    lift = u < .35 ? lerp(lift, 1.3, smooth(u / .35)) : lerp(1.3, -.75, smooth((u - .35) / .65)); spread = 1; elbow = u < .35 ? .1 : -.15; sweep = .05;
  }
  if (icon) { lift = .55; sweep = .2; elbow = -.12; spread = 1; }
  // folded: swept back flat along the flanks, the tips by the tail
  lift = lerp(lift, -.12, F); sweep = lerp(sweep, 1.22, F); elbow = lerp(elbow, .42, F); spread = lerp(spread, 0, F);
  const prevFlap = h.flap; h.flap = Math.sin(ph); h.strike = prevFlap >= .3 && h.flap < .3 && F < .5 && !(st.big >= 0) ? 1 : 0; // the downstroke's whump
  for (const w of h.wings) {
    w.sh.rotation.set(0, w.sx * sweep, w.sx * lift);
    w.el.rotation.set(0, w.sx * elbow, w.sx * lerp(-.18, 0, F) * (down ? .4 : 1));
    w.fing.forEach((Fg, j) => { Fg.f.rotation.set(0, w.sx * lerp(F_FOLD[j], F_OPEN[j], spread), w.sx * (lift > .5 ? -.08 : .05) * j * .3); });
    layMembrane(h, w);
  }
  // the body rides the beats (up on the downstroke), leans into its speed and banks into turns
  h.bob = icon ? 0 : -Math.sin(ph - .6) * .045 * (1 - F) * (1 - sp * .4);
  h.model.position.y = h.bob * DRAGON_SCALE;
  h.bank += ((-(st.turn || 0)) * (.25 + sp * .2) - h.bank) * k;
  h.pitch += ((sp * .1 + F * .14) - h.pitch) * k;
  h.body.rotation.set(h.pitch, 0, h.bank);
  h.saddle.rotation.set(-h.pitch * .6, 0, -h.bank * .5);
  // the neck: an easy S at a hover, stretched out ahead in the dive; the head looks about
  h.lookT -= dt; if (h.lookT < 0) { h.lookT = 2 + Math.random() * 4; h.lookTo = (Math.random() - .5) * (st.mounted ? .5 : 1.2); }
  h.look += (((st.turn || 0) * .35 + (mps > 2 ? 0 : h.lookTo)) - h.look) * k * .5;
  const sway = Math.sin(h.t * 1.3) * .04;
  h.neck.forEach((n, i) => {
    const rx = i === 0 ? lerp(.95, 1.38, Math.max(F, sp * .45)) : lerp(-.14, -.03, Math.max(F, sp * .45));
    n.rotation.set(rx + (i ? Math.sin(ph + i) * .015 : 0), h.look * .25 + sway * (i ? 1 : 0), 0);
  });
  // keep the head level: undo the neck's pitch
  let sum = 0; for (const n of h.neck) sum += n.rotation.x;
  h.head.rotation.set(-sum - h.pitch * .5 + Math.sin(h.t * .8) * .05, h.look * .3, 0);
  h.roar = st.roar > 0 ? st.roar : Math.max(0, h.roar - dt * 2);
  h.jaw.rotation.x = .05 + Math.sin(clamp(h.roar, 0, 1) * PI) * .55 + Math.max(0, Math.sin(h.t * .37)) ** 8 * .12;
  // the tail: a slow travelling wave; straight out behind in the dive
  const ta = (.16 + .04 * Math.sin(h.t * .3)) * (1 - F * .8);
  h.tail.forEach((s, i) => s.rotation.set(-.06 + Math.sin(h.t * 1.6 - i * .55) * .05 * (1 - F) + (i ? .02 : -.1 * F), Math.sin(h.t * 1.1 - i * .6) * ta * (.4 + i * .1) - (st.turn || 0) * .05, 0));
  // legs: the hind ones hang and swing a little, both pairs tuck back in the dive and at speed
  const tuck = Math.max(F, sp * .7);
  for (const lg of h.legs) {
    const s = Math.sin(h.t * 1.2 + lg.sx) * .06;
    if (lg.front) { lg.hip.rotation.x = lerp(.5, 1.25, tuck) + s; lg.knee.rotation.x = lerp(-1.3, -1.9, tuck); lg.foot.rotation.x = .3; }
    else { lg.hip.rotation.x = lerp(.15, 1.15, tuck) + s; lg.knee.rotation.x = lerp(.5, .9, tuck); lg.foot.rotation.x = lerp(-.4, .6, tuck); }
  }
}
