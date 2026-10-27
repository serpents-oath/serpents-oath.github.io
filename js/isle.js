// Chapter 4: The Island of No Return. V comes up out of the Underworld onto a quiet green island, and when the moon
// stands between two clouds the true island shows itself out in the storm: the place where Poseidon broke his trident
// on a rock. It is a realm of its own (like the Underworld, portals.js): a black beach and a wreck, a path of broken
// statues, Poseidon's drowned temple, and under the cliff the Cave of Echoes with Echo's chamber and a small shrine.
// Three keys open the shrine (wind: the ghost helmsman Nikias; tide: the drowned temple; memory: Echo), and inside it
// a mural shows Medusa shielding her sisters. The chapter ends with a teaser for chapter 5 (the Garden of Statues).
// Beats: c4_shore c4_stele c4_crew c4_wind c4_temple c4_tide c4_whispers c4_echo c4_mural c4_end. Saves that already saw
// the old "to be continued" card (c4_teaser) start at c4_shore. Dev: &isle=1 walks straight into the storm on load.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { t } from './i18n.js';
import { audio } from './audio.js';
import { chapterFoe } from './pacing.js';
import { box, tcyl, ball, cone, pivot, mat } from './models.js';
import { torus } from './cast.js';
import * as P from './props.js';
import { paintWorld } from './worldpal.js';
import { toonRamp } from './render.js';
import { ITEMS, ITEM_BUILD, forgedWeapon, makeWeapon, makeItemModel } from './weapons.js';
import { registerIsleFoes, makeHelmsman } from './isle_foes.js';

const TAU = Math.PI * 2, FAR = { x: 1e6, z: 1e6 };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const off = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
const angOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const ACT = L('מערכה ראשונה · האלים לא עונים', "Act One · The Gods Aren't Picking Up");

// ---------------------------------------------------------------- the key items
Object.assign(ITEMS, {
  key_wind: { id: 'key_wind', kind: 'key', color: '#cfe8ff', stack: false, name: { he: 'מפתח הרוח', en: 'Key of the Wind' },
    desc: { he: 'קשר בנאד של עור עזים. בתוכו עדיין לוחשת הרוח הצפונית שניקיאס גנב מבוריאס.', en: 'A knot in a goatskin bag. Inside it, the north wind Nikias stole from Boreas still whispers.' } },
  key_tide: { id: 'key_tide', kind: 'key', color: '#5fd0b0', stack: false, name: { he: 'מפתח הגאות', en: 'Key of the Tide' },
    desc: { he: 'מפתח ארד ירקרק מהמקדש השקוע של פוסידון. הוא תמיד קצת רטוב.', en: "A green bronze key from Poseidon's drowned temple. It's always a little wet." } },
  key_memory: { id: 'key_memory', kind: 'key', color: '#9ff0e8', stack: false, name: { he: 'מפתח הזיכרון', en: 'Key of Memory' },
    desc: { he: 'אבן חיוורת בצורת אוזן. כשאת מצמידה אותה ללחי, את שומעת את מה שחשבת לפני רגע.', en: 'A pale stone shaped like an ear. Hold it to your cheek and you hear what you were thinking a moment ago.' } },
});
Object.assign(ITEM_BUILD, {
  key_wind(g) {
    const b = ball(g, .2, '#b89a70', 0, .2, 0, 1); b.scale.set(1, 1.15, .85);
    tcyl(g, .05, .08, .12, '#b89a70', 0, .42, 0, 6);
    torus(g, .07, .025, '#d8c8a0', 0, .5, 0).rotation.y = .6; torus(g, .06, .022, '#d8c8a0', 0, .5, 0).rotation.x = 1.2;
    ball(g, .045, '#eafcff', 0, .5, .03, 1, { basic: true });
  },
  key_tide(g) {
    const k = pivot(g, 0, .05, 0); k.rotation.z = .5;
    tcyl(k, .03, .03, .5, '#4f8a76', 0, .3, 0, 6); torus(k, .1, .03, '#4f8a76', 0, .6, 0);
    for (const [y, w] of [[.1, .12], [.17, .08]]) box(k, w, .05, .04, '#4f8a76', w / 2, y, 0);
    for (const sx of [-1, 0, 1]) cone(k, .025, .1, '#7fffe0', sx * .06, .72, 0, 4, { basic: true });
  },
  key_memory(g) {
    const e = pivot(g, 0, .25, 0); e.rotation.y = .5;
    const o = torus(e, .14, .055, '#c6cdc8', 0, 0, 0, { arc: Math.PI * 1.4 }); o.rotation.z = -.9;
    ball(e, .07, '#c6cdc8', .02, -.04, 0, 1); box(e, .05, .2, .05, '#c6cdc8', -.02, -.2, 0);
    ball(e, .04, '#7ff7e8', .03, -.02, .05, 0, { basic: true });
  },
});

// ---------------------------------------------------------------- the island's layout
// local, north is -z: the black beach (sea from z ~57), the wreck cove, the statue path, the sunken temple (z -28.5
// to -63.5, its flooded court in the middle), the tide steps down into a drowned basin and up to the cave mouth (z -80),
// the cave tunnel, the whispering hall, Echo's chamber (centre z -145), and the shrine behind it.
const SEA = -.35, TIDE = .8;
const shoreZ = (x) => 57 + Math.sin(x * .4) * .7 + Math.sin(x * .13 + 1.1) * .6;
const PTS = {
  beach: { x: 0, z: 47 }, boat: { x: 7.5, z: 56.2 }, stele: { x: -7, z: 41.5 }, steleUse: { x: -6.3, z: 43.4 }, coveIn: { x: 4.5, z: 26 }, cove: { x: 9, z: 18 },
  wreck: { x: 24, z: 12 }, helm: { x: 16, z: 11.5 }, wind: { x: 4.2, z: 3 }, statues: { x: 1, z: -12 }, templeIn: { x: 0, z: -30.5 },
  temple: { x: 0, z: -46 }, trident: { x: 0, z: -46 }, altar: { x: -8, z: -60.6 }, altarUse: { x: -8, z: -58.6 }, stepsTop: { x: 0, z: -61 },
  mouth: { x: 0, z: -82 }, whisper: { x: 0, z: -107 }, gateFront: { x: 0, z: -123 }, arenaGate: { x: 0, z: -131 }, inside: { x: 0, z: -134.5 },
  arena: { x: 0, z: -145 }, echo: { x: 0, z: -151 }, doorFront: { x: 0, z: -156.5 }, door: { x: 0, z: -160.3 }, shrine: { x: 0, z: -171 }, mural: { x: 0, z: -178.2 },
  exit: FAR,
};
PTS.shore = PTS.beach;
// walkable ground: ['e' ellipse cx cz rx rz] ['c' circle cx cz r] ['r' rect cx cz hx hz] ['s' capsule ax az bx bz r]
const SH = [
  ['e', 0, 49, 19, 10], ['s', -1, 42, 6, 27, 3.6], ['e', 11, 16, 13.5, 10.5],
  ['s', 5, 8, 2, -8, 3.2], ['s', 2, -8, 0, -28.6, 3.4],
  ['r', 0, -46, 15, 17.5], ['r', 0, -71.5, 3.6, 8.2],
  ['s', 0, -79, -3, -92, 3.1], ['s', -3, -92, 0, -101, 3.1], ['c', 0, -108, 8], ['s', 0, -115, 0, -131, 2.9],
  ['c', 0, -145, 15], ['r', 0, -163.2, 2.3, 3.2], ['r', 0, -172.4, 6.5, 6.2],
];
function sd(x, z) {
  let d = 1e9;
  for (const s of SH) {
    let q;
    if (s[0] === 'e') q = (Math.hypot((x - s[1]) / s[3], (z - s[2]) / s[4]) - 1) * Math.min(s[3], s[4]);
    else if (s[0] === 'c') q = Math.hypot(x - s[1], z - s[2]) - s[3];
    else if (s[0] === 'r') q = Math.max(Math.abs(x - s[1]) - s[3], Math.abs(z - s[2]) - s[4]);
    else { const dx = s[3] - s[1], dz = s[4] - s[2], k = Math.max(0, Math.min(1, ((x - s[1]) * dx + (z - s[2]) * dz) / (dx * dx + dz * dz))); q = Math.hypot(x - s[1] - dx * k, z - s[2] - dz * k) - s[5]; }
    if (q < d) d = q;
  }
  return d;
}
const onPath = (x, z) => sd(x, z) <= 0;
const inCourt = (x, z) => Math.abs(x) < 10.7 && Math.abs(z + 46) < 12.7;
function isleGround(x, z) {
  const n = (Math.sin(x * .31 + z * .17) + Math.sin(x * .13 - z * .29)) * .12;
  if (z > 40) { const w = shoreZ(x), y0 = .35 + n; return z < w ? y0 + (SEA - .05 - y0) * smooth(40, w, z) : SEA - .05 - 2.2 * smooth(w, w + 3.5, z); }
  if (z > -28.5) return .35 + n + .45 * smooth(30, -26, z);
  if (z > -63.5) return 1 - .6 * smooth(11.2, 10.2, Math.abs(x)) * smooth(13.2, 12.2, Math.abs(z + 46)); // the raised floor round the sunken court
  if (z > -71.5) return 1 - 2.3 * smooth(-63.5, -68.5, z); // the tide steps down into the drowned basin...
  if (z > -80) return -1.3 + 3.6 * smooth(-71.5, -79.5, z); // ...and up again to the cave mouth
  if (z < -166.2) return 2.55; // the shrine, a step up
  return 2.3 + n * (Math.hypot(x, z + 145) < 15 ? .1 : .45);
}

// ---------------------------------------------------------------- pictures: the moon, clouds, the far island, the mural
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}
const sprite = (map, w, h, op = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: op, fog: false, depthWrite: false })); s.scale.set(w, h, 1); return s; };
const moonTex = () => canvasTex(256, 256, (x) => {
  const g = x.createRadialGradient(128, 128, 30, 128, 128, 128); g.addColorStop(0, 'rgba(220,230,255,.55)'); g.addColorStop(1, 'rgba(160,180,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#eef2ff'; x.beginPath(); x.arc(128, 128, 46, 0, TAU); x.fill();
  x.fillStyle = 'rgba(150,160,190,.45)'; for (const [a, b, r] of [[112, 116, 10], [140, 140, 7], [124, 150, 5], [146, 112, 6]]) { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }
});
const cloudTex = () => canvasTex(256, 128, (x) => {
  for (let i = 0; i < 26; i++) { const cx = 30 + Math.random() * 196, cy = 50 + Math.random() * 40, r = 18 + Math.random() * 26, g = x.createRadialGradient(cx, cy, 2, cx, cy, r); g.addColorStop(0, 'rgba(22,26,36,.95)'); g.addColorStop(1, 'rgba(22,26,36,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 128); }
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(170,180,210,.35)'; x.fillRect(0, 34, 256, 10); // a moonlit rim along the top
});
const islandTex = () => canvasTex(512, 160, (x) => {
  x.fillStyle = '#07090d'; x.beginPath(); x.moveTo(0, 160);
  for (const [a, b] of [[20, 130], [60, 112], [90, 96], [130, 88], [150, 60], [176, 70], [200, 40], [214, 46], [226, 22], [240, 30], [262, 48], [300, 58], [330, 80], [380, 92], [430, 112], [480, 128], [512, 140], [512, 160]]) x.lineTo(a, b);
  x.fill();
  for (let i = 0; i < 5; i++) x.fillRect(150 + i * 9, 50 - (i % 2) * 6, 4, 22 + (i % 2) * 6); // broken columns on the ridge
  x.fillStyle = 'rgba(120,150,200,.25)'; x.fillRect(0, 150, 512, 10);
});
// the mural: Medusa in the middle, arms spread, her sisters crouched behind her against a gate she holds shut with one
// hand; warriors with spears and round shields close in from both sides. v31 (Roy: "instead of the banner, carve exactly
// what is on it into the wall, beautifully, and it must be clear"): no longer black figures painted on a terracotta sheet
// but the same picture cut into the shrine's back wall as a relief. muralPaint draws it as a height map (white: the raised
// figures, black: the lines cut into them and the inscription cut into the wall, clear: the wall), and muralTex lights it
// from the upper left as the stone would be: a bright lip along each raised edge facing the light, a hard shadow cast down
// and right, dark grooves, all in the wall's own grey stone, in hard pixel steps
function muralPaint(x, W, H, back) { // back: the borders and the gate, which the figures stand in front of
    const K = '#ffffff', INC = '#000000';
    if (back) {
      // meander borders
      x.fillStyle = K;
      for (const y0 of [14, 428]) { x.fillRect(0, y0, W, 6); x.fillRect(0, y0 + 30, W, 6); for (let i = 0; i < W; i += 32) { x.fillRect(i, y0 + 6, 6, 18); x.fillRect(i, y0 + 18, 20, 6); x.fillRect(i + 14, y0 + 6, 6, 12); } }
      // the gate behind them: two posts and a lintel, her left hand on it
      x.fillStyle = K; x.fillRect(420, 120, 20, 290); x.fillRect(584, 120, 20, 290); x.fillRect(404, 104, 216, 22);
      x.strokeStyle = K; x.lineWidth = 4; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(446 + i * 24, 130); x.lineTo(446 + i * 24, 404); x.stroke(); }
      return;
    }
    const fig = (cx, base, s, dir, spear) => { // a hoplite: crested helm, round shield, a spear levelled at the middle
      x.save(); x.translate(cx, base); x.scale(dir * s, s); x.fillStyle = K; x.strokeStyle = K;
      x.beginPath(); x.moveTo(-14, 0); x.lineTo(-4, -70); x.lineTo(6, -70); x.lineTo(20, 0); x.lineTo(12, 0); x.lineTo(2, -50); x.lineTo(-6, 0); x.fill(); // striding legs
      x.beginPath(); x.moveTo(-14, -66); x.lineTo(14, -66); x.lineTo(18, -130); x.lineTo(-12, -130); x.fill(); // body
      x.beginPath(); x.arc(2, -146, 15, 0, TAU); x.fill(); // head
      x.beginPath(); x.moveTo(-12, -156); x.quadraticCurveTo(0, -192, 24, -160); x.lineTo(14, -158); x.quadraticCurveTo(2, -176, -6, -154); x.fill(); // crest
      x.beginPath(); x.arc(22, -100, 30, 0, TAU); x.fill(); // the shield
      x.strokeStyle = INC; x.lineWidth = 3; x.beginPath(); x.arc(22, -100, 22, 0, TAU); x.stroke(); x.beginPath(); x.arc(22, -100, 6, 0, TAU); x.stroke();
      if (spear) { x.strokeStyle = K; x.lineWidth = 5; x.beginPath(); x.moveTo(-30, -120); x.lineTo(120, -112); x.stroke(); x.fillStyle = K; x.beginPath(); x.moveTo(120, -118); x.lineTo(142, -112); x.lineTo(120, -106); x.fill(); }
      x.restore();
    };
    const snakes = (cx, cy, r, n) => { x.strokeStyle = K; x.lineWidth = 4; for (let i = 0; i < n; i++) { const a = Math.PI + (i / (n - 1)) * Math.PI, ex = cx + Math.cos(a) * r * 1.9, ey = cy + Math.sin(a) * r * 1.6; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * .8, cy + Math.sin(a) * r * .8); x.quadraticCurveTo(cx + Math.cos(a + .35) * r * 1.4, cy + Math.sin(a + .35) * r * 1.4, ex, ey); x.stroke(); x.beginPath(); x.arc(ex, ey, 4, 0, TAU); x.fill(); } };
    const sister = (cx, base, dir) => { // crouched, one arm thrown over her head, snake hair, small wings
      x.save(); x.translate(cx, base); x.scale(dir, 1); x.fillStyle = K;
      x.beginPath(); x.moveTo(-30, 0); x.quadraticCurveTo(-36, -60, -6, -86); x.lineTo(20, -84); x.quadraticCurveTo(34, -40, 24, 0); x.fill();
      x.beginPath(); x.arc(4, -102, 16, 0, TAU); x.fill(); snakes(4, -102, 16, 7);
      x.beginPath(); x.moveTo(-6, -80); x.quadraticCurveTo(-60, -110, -70, -60); x.quadraticCurveTo(-46, -70, -10, -62); x.fill(); // wing
      x.lineWidth = 9; x.strokeStyle = K; x.beginPath(); x.moveTo(16, -80); x.quadraticCurveTo(34, -120, 10, -126); x.stroke();
      x.strokeStyle = INC; x.lineWidth = 2; x.beginPath(); x.moveTo(-16, -20); x.quadraticCurveTo(0, -50, 14, -70); x.stroke();
      x.restore();
    };
    sister(392, 408, 1); sister(632, 408, -1);
    // Medusa, frontal, tall, arms spread wide, wings open
    x.fillStyle = K;
    for (const d of [-1, 1]) { // wings, folded up behind her shoulders, feathers incised
      x.fillStyle = K; x.beginPath(); x.moveTo(512 + d * 18, 214); x.quadraticCurveTo(512 + d * 60, 120, 512 + d * 128, 104); x.lineTo(512 + d * 112, 132); x.quadraticCurveTo(512 + d * 78, 160, 512 + d * 40, 224); x.fill();
      x.strokeStyle = INC; x.lineWidth = 2; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(512 + d * (44 + k * 16), 196 - k * 18); x.lineTo(512 + d * (70 + k * 16), 150 - k * 10); x.stroke(); }
    }
    x.fillStyle = K; x.beginPath(); x.moveTo(482, 200); x.lineTo(542, 200); x.lineTo(578, 408); x.lineTo(446, 408); x.fill(); // the chiton
    x.lineWidth = 15; x.strokeStyle = K; x.lineCap = 'round';
    x.beginPath(); x.moveTo(488, 214); x.lineTo(430, 232); x.lineTo(368, 222); x.stroke(); // her right arm, out at the spears
    x.beginPath(); x.moveTo(536, 214); x.lineTo(574, 186); x.lineTo(588, 146); x.stroke(); // her left, up on the gate's post
    x.fillStyle = K; x.beginPath(); x.moveTo(352, 200); x.lineTo(366, 198); x.lineTo(372, 232); x.lineTo(356, 234); x.fill(); // an open palm: stop
    x.beginPath(); x.arc(512, 172, 30, 0, TAU); x.fill(); snakes(512, 172, 30, 11);
    x.fillStyle = INC; x.strokeStyle = INC; x.lineWidth = 3;
    for (const sx of [-1, 1]) { x.beginPath(); x.ellipse(512 + sx * 11, 168, 6, 4, 0, 0, TAU); x.stroke(); }
    x.beginPath(); x.moveTo(504, 186); x.lineTo(520, 186); x.stroke(); // a closed, level mouth: no fangs, no tongue
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(486 + i * 10, 230); x.lineTo(470 + i * 14, 400); x.stroke(); } // folds
    // the warriors, three a side, spears levelled at her
    for (const [cx, s, sp] of [[70, 1.05, true], [170, 1, true], [258, .95, true]]) fig(cx, 408, s, 1, sp);
    for (const [cx, s, sp] of [[954, 1.05, true], [854, 1, true], [766, .95, true]]) fig(cx, 408, s, -1, sp);
    // the inscription band, in letters older than the island's name
    x.fillStyle = INC; x.font = 'bold 30px serif'; x.textAlign = 'center';
    x.fillText('ΜΝΗΜΗ ΤΟΥ ΒΛΕΜΜΑΤΟΣ · ΛΗΘΗ ΤΗΣ ΧΕΙΡΟΣ ΤΗΣ ΠΥΛΗΣ', W / 2, 492);
}
function muralTex() {
  return canvasTex(1024, 512, (x, W, H) => {
    // the height map: 1 raised, 0 the wall, -1 cut (the cut lines inside a figure, the letters in the wall)
    const c = document.createElement('canvas'); c.width = W; c.height = H; const m = c.getContext('2d', { willReadFrequently: true });
    muralPaint(m, W, H, true);
    // the figures in front, each with a 3 px cut round it where it stands over the gate, so the two never melt together
    const f = document.createElement('canvas'); f.width = W; f.height = H; const fx = f.getContext('2d'); muralPaint(fx, W, H, false);
    m.globalCompositeOperation = 'destination-out';
    for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) m.drawImage(f, dx, dy);
    m.globalCompositeOperation = 'source-over'; m.drawImage(f, 0, 0);
    const d = m.getImageData(0, 0, W, H).data, hgt = new Int8Array(W * H);
    for (let i = 0; i < W * H; i++) hgt[i] = d[i * 4 + 3] < 110 ? 0 : d[i * 4] > 127 ? 1 : -1;
    const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : hgt[j * W + i]);
    let sd = 11; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    // the wall's stone (its box is #7e776c) in hard steps: five greys from the cut's dark to the lit lip
    const ST = ['#2c2924', '#4a453d', '#6e675c', '#857d70', '#9a9183', '#b3a998', '#d2c8b4'];
    const out = x.createImageData(W, H), o = out.data, rgb = ST.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const grain = new Float32Array((W >> 2) * (H >> 2)); for (let i = 0; i < grain.length; i++) grain[i] = R(); // the stone's grain, in 4 px cells
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const h = at(i, j), up = at(i - 2, j - 2), up2 = at(i - 5, j - 5), dn = at(i + 2, j + 2), gr = grain[(j >> 2) * (W >> 2) + (i >> 2)];
      let k;
      if (h === 1) k = up < 1 ? 6 : dn < 1 ? 3 : 4 + (gr > .93 ? 1 : 0); // a raised face: its lip toward the light, its far edge in shade
      else if (h === -1) k = up > -1 ? 0 : 1; // a cut: deepest along the edge the light can't reach
      else k = up === 1 ? 1 : up2 === 1 ? 2 : (gr < .06 ? 2 : 3); // the wall: the shadow cast by a raised figure, else plain stone
      const q = rgb[k], p = (j * W + i) * 4; o[p] = q[0]; o[p + 1] = q[1]; o[p + 2] = q[2]; o[p + 3] = 255;
    }
    x.putImageData(out, 0, 0);
    // age: a few chips and two hairline cracks, kept faint so the picture stays clear
    x.fillStyle = 'rgba(40,36,30,.35)'; for (let i = 0; i < 40; i++) x.fillRect(R() * W | 0, R() * H | 0, 2 + (R() * 4 | 0), 2 + (R() * 3 | 0));
    x.strokeStyle = 'rgba(40,36,30,.5)'; x.lineWidth = 1; for (let i = 0; i < 2; i++) { let px = R() * W, py = R() * H * .3; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += (R() - .5) * 50; py += R() * 30; x.lineTo(px, py); } x.stroke(); }
  });
}

// the beach stele's writing (1.1 x 2.5 m of its face, 200 px a metre): a script nobody reads any more. It has a real
// alphabet of 18 letters (strokes, hooks and dots on a 3x4 grid) set in words of two to six letters, so letters repeat
// the way they do in writing: short rows round the three signs and a block of lines under them, between two rules.
// Seeded, so it reads the same on every visit
function inscriptionTex() {
  return canvasTex(220, 500, (x, W, H) => {
    let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const grid = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2], [1, 3]];
    const ABC = [];
    for (let i = 0; i < 18; i++) { // each letter: two or three strokes (now and then a curve), maybe a dot or a ring
      const st = []; for (let k = 0, n = 2 + (R() < .45 ? 1 : 0); k < n; k++) { const a = R() * 9 | 0; let b = R() * 9 | 0; if (b === a) b = (a + 4) % 9; st.push([a, b, R() < .22]); }
      ABC.push({ st, dot: R() < .3 ? R() * 10 | 0 : -1, ring: R() < .12 });
    }
    const letter = (L0, gx, gy, s) => {
      const P = (i) => [gx + grid[i][0] * s * .5, gy + grid[i][1] * s * .4];
      x.beginPath();
      for (const [a, b, c] of L0.st) { const [p, q] = P(a), [u, v] = P(b); x.moveTo(p, q); if (c) x.quadraticCurveTo((p + u) / 2 + s * .3, (q + v) / 2, u, v); else x.lineTo(u, v); }
      if (L0.ring) { x.moveTo(gx + s * .5 + s * .2, gy + s * .55); x.arc(gx + s * .5, gy + s * .55, s * .2, 0, TAU); }
      x.stroke();
      if (L0.dot >= 0) { const [p, q] = P(L0.dot); x.fillRect(p - 1.5, q - 1.5, 3, 3); }
    };
    const text = []; for (let i = 0; i < 400; i++) text.push(R() < .2 ? -1 : R() * 18 | 0); // the words: -1 is a space
    let ti = 0;
    const row = (y, x0, x1, s) => { // fill a row with the running text, never starting a line on a space
      while (text[ti % text.length] < 0) ti++;
      for (let gx = x0; gx + s <= x1; ti++) { const c = text[ti % text.length]; if (c >= 0) letter(ABC[c], gx, y, s); gx += c < 0 ? s * .8 : s * 1.15; }
    };
    const ink = (col, w) => { x.strokeStyle = col; x.fillStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; };
    const all = () => {
      ti = 0;
      // either side of the knot (row 80), the wave (196) and the ear (310), then a block of lines under them, above the plinth
      for (const y of [58, 80]) { row(y, 10, 74, 16); row(y, 150, 214, 16); }
      for (const y of [184]) { row(y, 8, 60, 16); row(y, 160, 216, 16); }
      for (const y of [290, 312]) { row(y, 10, 74, 16); row(y, 146, 214, 16); }
      for (let i = 0; i < 4; i++) row(358 + i * 22, 16, 206, 15);
      x.fillRect(14, 346, 192, 2); x.fillRect(14, 448, 192, 2); // rules above and below the block
    };
    ink('rgba(8,10,12,.85)', 4); all(); // the cut, dark and wide
    ink('rgba(130,232,220,.95)', 1.9); all(); // the old light still in the strokes
  });
}

// ---------------------------------------------------------------- building the realm
function rock(par, x, y, z, s, col = '#3a3e42', R = Math.random) { const m = ball(par, s, col, x, y, z, 0); m.scale.set(1 + R() * .5, .6 + R() * .7, 1 + R() * .5); m.rotation.set(R() * 3, R() * 3, R() * 3); return m; }
function column(par, x, y, z, h, r = .5, col = '#9c9c92', cap = true) {
  tcyl(par, r * 1.15, r * 1.25, .35, '#86867c', x, y + .17, z, 10);
  tcyl(par, r * .92, r, h, col, x, y + .35 + h / 2, z, 10);
  if (cap) { tcyl(par, r * 1.3, r * .95, .3, col, x, y + .35 + h + .15, z, 10); box(par, r * 2.8, .3, r * 2.8, '#86867c', x, y + .35 + h + .45, z); }
  else cone(par, r * .9, .5, col, x, y + .35 + h + .2, z, 6).rotation.z = .4; // a jagged break
}
function crystals(par, x, y, z, n, s = 1, R = Math.random) {
  const grp = pivot(par, x, y, z);
  for (let i = 0; i < n; i++) { const h = (.7 + R() * 1.1) * s, c = cone(grp, .16 * s + R() * .1, h, i % 3 ? '#3fb8a8' : '#7ff7e8', (R() - .5) * .9 * s, h / 2 - .1, (R() - .5) * .9 * s, 5, i % 3 ? { emissive: '#0e5a52' } : { basic: true }); c.rotation.set((R() - .5) * .7, R() * 3, (R() - .5) * .7); }
  return grp;
}

function buildIsle(g) {
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const cols = [], lamps = [], PT = PTS, gy = isleGround;
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const circ = (x, z, r) => cols.push({ type: 'circle', x, z, r });
  // ground: one vertex-coloured sheet, heaped up off the walkable ground (low on the camera's side, +x+z)
  {
    const geo = new THREE.PlaneGeometry(110, 270, 110, 270); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -62.5);
    const pos = geo.attributes.position, colors = [], c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = sd(x, z), inside = d < .6, cave = z < -79.5, w = shoreZ(x), h = hash(Math.round(x), Math.round(z));
      let y = isleGround(x, z);
      if (!inside && z < w - 1) {
        let up = cave ? 4.5 + hash(x, z) * 4.5 : z > 36 ? .6 + hash(x, z) * 1.6 : 1.6 + hash(x, z) * 2.8;
        up *= smooth(.6, 2.4, d);
        for (let k = 1; k <= 8; k++) if (onPath(x - k * .64, z - k * .64)) { up = Math.min(up, .2 + k * (cave ? .7 : .85)); break; }
        y += up;
      }
      pos.setY(i, y);
      if (z > w + .1) c.set(z > w + 1.8 ? '#1e2a32' : '#2e3a3e');
      else if (!inside) c.set(cave ? (h < .5 ? '#253034' : '#2b373a') : z > 34 ? (h < .5 ? '#3e3e42' : '#46454a') : h < .4 ? '#42474c' : h < .7 ? '#4a4f56' : '#52534c');
      else if (z > 38) c.set(z > w - 1.6 ? '#3a3e42' : h < .15 ? '#7a766c' : h < .55 ? '#5a564f' : '#646058');
      else if (z > -28.5) {
        const path = z < 9 && sd(x, z) < -1.9;
        c.set(path ? (h < .5 ? '#8e897c' : '#827d72') : h < .3 ? '#5e6a52' : h < .6 ? '#68704f' : h < .85 ? '#727660' : '#5a5c4c');
      } else if (z > -63.5) {
        if (inCourt(x, z)) c.set((Math.floor(x / 2) + Math.floor(z / 2)) & 1 ? '#5f7a72' : '#6a867c');
        else c.set(Math.abs(x % 2) < .12 || Math.abs(z % 2) < .12 ? '#8a8a80' : h < .5 ? '#b4b4a8' : '#a8a89c');
      } else if (!cave) c.set(Math.floor(-z / .9) % 2 ? '#86867c' : '#76766e');
      else if (z < -166.2) c.set((Math.floor(x) + Math.floor(z)) & 1 ? '#988e80' : '#8a8072');
      else { const ad = Math.hypot(x, z + 145); c.set(ad < 15 ? (ad < 4.5 ? (h < .5 ? '#6a7874' : '#62706c') : ad > 11.6 && ad < 13.2 ? '#3a4644' : h < .5 ? '#566462' : '#4e5c5a') : h < .5 ? '#3e4a4c' : '#46524f'); }
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, paintWorld(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }), { kind: 'rock' })); m.receiveShadow = true; root.add(m); // round 33: painted ground (worldpal.js)
  }
  // the sea: dark and heaving, a pale wash on the sand, crests rolling in, stacks of rock standing off the shore
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(140, 70), new THREE.MeshBasicMaterial({ color: '#1e2e38', transparent: true, opacity: .88 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, SEA, 88); root.add(sea);
  const fp = [], fi = [];
  for (let k = 0, x = -55; x <= 55; x += .5, k++) { const w = shoreZ(x); fp.push(x, SEA + .02, w - .2, x, SEA + .02, w + .5); if (k) fi.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2 - 1, k * 2 + 1, k * 2); }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fgeo.setIndex(fi);
  const foam = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ color: '#c8dde0', transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide })); root.add(foam);
  const crests = [];
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6 + R() * 8, .5), new THREE.MeshBasicMaterial({ color: '#dfe8ea', transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set((R() - .5) * 100, SEA + .05, 60 + R() * 40); root.add(m); crests.push({ m, ph: R() }); }
  for (const [x, z, s] of [[-30, 70, 3], [-22, 82, 4.5], [26, 68, 3.5], [38, 80, 5], [10, 96, 4], [-44, 92, 5]]) for (let k = 0; k < 3; k++) rock(stat, x + (R() - .5) * 2, SEA + s * (.4 + k * .7), z + (R() - .5) * 2, s * (1 - k * .25), k ? '#2a2e33' : '#22262a', R);
  // the beach: the stele with the three signs, driftwood, black boulders, bones
  {
    const s = PT.stele, y = gy(s.x, s.z), st = pivot(stat, s.x, y, s.z); st.rotation.y = .15;
    box(st, 1.2, 2.8, .5, '#3a3f44', 0, 1.3, 0); cone(st, .82, .5, '#3a3f44', 0, 2.95, 0, 4).rotation.y = Math.PI / 4; box(st, 1.6, .35, .8, '#2e3236', 0, .15, 0);
    const GL = { basic: true, noShadow: true };
    torus(st, .13, .035, '#6fd8cc', 0, 2.2, .26, GL); torus(st, .08, .03, '#6fd8cc', .1, 2.2, .26, GL); // the knot
    for (let i = 0; i < 3; i++) box(st, .14, .04, .02, '#6fd8cc', -.18 + i * .18, 1.62 + (i % 2) * .05, .26, GL); // the wave
    torus(st, .13, .035, '#6fd8cc', 0, 1.05, .26, { ...GL, arc: Math.PI * 1.4 }).rotation.z = -.9; // the ear
    // round 22 (Roy): real writing on it, in a script nobody reads any more: rows of cut letters, faintly lit like the signs
    const ins = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.5), new THREE.MeshBasicMaterial({ map: inscriptionTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    ins.position.set(0, 1.35, .253); st.add(ins);
    circ(s.x, s.z, .95);
  }
  for (let i = 0; i < 9; i++) { const x = (R() - .5) * 30, z = 44 + R() * 9; if (Math.hypot(x - PT.stele.x, z - PT.stele.z) < 3 || Math.abs(x) < 3) continue; const l = tcyl(stat, .12 + R() * .08, .16, 2 + R() * 2.5, R() < .5 ? '#8a8478' : '#a29a8a', x, gy(x, z) + .12, z, 6); l.rotation.set(Math.PI / 2, R() * 3, .1); }
  for (let i = 0; i < 16; i++) { const a = R() * TAU, x = Math.cos(a) * (17 + R() * 4), z = 49 + Math.sin(a) * 9; if (z > shoreZ(x) - 1) continue; rock(stat, x, gy(x, z) + .2, z, .7 + R() * .9, '#2a2c30', R); }
  // the wreck in its cove, a ghost lantern swinging on the stump of the mast
  // round 23 (Roy): the little boat she came in, pulled up on the black beach (the way back out is beside it)
  { const b = P.makeBoat(), bx = PT.boat.x, bz = PT.boat.z; b.root.position.set(bx, Math.max(SEA - .05, gy(bx, bz)) + .05, bz); b.root.rotation.set(.04, -.25, .03); stat.add(b.root); cols.push({ type: 'circle', x: bx, z: bz - 1.2, r: .9 }, { type: 'circle', x: bx, z: bz + .4, r: .9 }); }
  const wreck = P.makeWreck(4); wreck.root.position.set(PT.wreck.x, gy(PT.wreck.x, PT.wreck.z) - .2, PT.wreck.z); wreck.root.rotation.y = 1.15; wreck.root.scale.setScalar(2.1); stat.add(wreck.root);
  cols.push(...P.collidersToWorld(wreck));
  const lantern = pivot(root, PT.wreck.x - 3.5, gy(PT.wreck.x, PT.wreck.z) + 6.2, PT.wreck.z + 1.2);
  { const lp = pivot(lantern, 0, -.6, 0); box(lp, .02, .6, .02, '#2a2a2a', 0, .3, 0); box(lp, .36, .44, .36, '#3a3a36', 0, -.2, 0); const glow = box(lp, .28, .34, .28, '#bfffe8', 0, -.2, 0, { basic: true, noShadow: true }); glow.material = glow.material.clone(); lantern.glow = glow; lantern.lp = lp; }
  lamps.push(lantern.lamp = { x: lantern.position.x, y: lantern.position.y - 1, z: lantern.position.z, color: '#9fffe0', r: 16, i: 2.6 });
  for (const [x, z] of [[6, 13], [8.5, 10], [15, 22], [19, 18], [4, 19]]) { const k = R(); if (k < .5) { box(stat, 1, .9, 1, '#5a4632', x, gy(x, z) + .45, z).rotation.y = R() * 3; circ(x, z, .7); } else { tcyl(stat, .45, .4, 1, '#6a5038', x, gy(x, z) + .5, z, 8); circ(x, z, .5); } }
  for (const [x, z, s] of [[7, 21, .9], [14, 7, .75], [3, 14, .8]]) { const y = gy(x, z); ball(stat, .16 * s, '#d8d0bc', x, y + .14, z, 0); box(stat, .5 * s, .06, .06, '#d0c8b4', x + .3, y + .05, z + .1).rotation.y = R() * 3; }
  // the wall of wind across the statue path: it stands until Nikias gives up his knot
  const windWall = pivot(root, PT.wind.x, gy(PT.wind.x, PT.wind.z), PT.wind.z), windSheets = [];
  for (let i = 0; i < 34; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4 + R() * 1.8, .07), new THREE.MeshBasicMaterial({ color: i % 3 ? '#dfe8f2' : '#a8b8c8', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); m.position.set(0, .3 + R() * 3, (R() - .5) * 1.6); m.rotation.x = -.5; m.ph = R(); m.sp = .5 + R() * .6; windWall.add(m); windSheets.push(m); } // gusts streaking across the path
  // the statue path: broken columns, the god's own head lying on its cheek, statues with no faces left
  for (const [x, z, s] of [[-6.5, -6, 3], [7.5, -19, 5]]) { const c = P.makeRuinedColumns(s); c.root.position.set(x, gy(x, z), z); c.root.rotation.y = R() * 3; stat.add(c.root); cols.push(...P.collidersToWorld(c)); }
  for (const [x, z, pose] of [[-3.6, 1, 0], [6.4, -4, 4], [-3.4, -17, 1], [3.9, -23, 3]]) { const s = P.makePetrified(11 + pose, pose, pose % 2 ? 'head' : 'arm'); s.root.position.set(x, gy(x, z), z); s.root.rotation.y = angOf({ x, z }, { x: 1, z: z - 2 }); stat.add(s.root); cols.push(...P.collidersToWorld(s)); }
  {
    const hx = -6.2, hz = -12.5, hy = gy(hx, hz), H = pivot(stat, hx, hy + 1.2, hz); H.rotation.set(.1, .7, 1.35); // Poseidon's head, on its side
    const sk = ball(H, 1.6, '#a8a89e', 0, 0, 0, 1); sk.scale.set(1, 1.15, 1);
    ball(H, 1.05, '#9a9a90', 0, -1.15, .55, 1).scale.set(1.2, 1.1, .8); // beard
    for (const sx of [-1, 1]) box(H, .45, .16, .1, '#4a4a44', sx * .55, .3, 1.42);
    box(H, .3, .7, .4, '#a8a89e', 0, -.1, 1.55).rotation.x = -.2; box(H, .6, .1, .1, '#5a5a52', 0, -.6, 1.5);
    for (let i = 0; i < 5; i++) cone(H, .3, 1.1, '#9a9a90', -1 + i * .5, 1.7, -.2, 5); // the crown's spikes
    circ(hx, hz, 2.1);
  }
  // the sunken temple
  const T0 = -28.5, T1 = -63.5, ty = 1;
  for (let z = T0 - 1.5; z >= T1 + 1.4; z -= 4.2) for (const sx of [-1, 1]) {
    const x = sx * 13.6, roll = hash(x, z);
    const h = sx > 0 ? .8 + roll * 1.4 : roll < .25 ? 1 + roll * 3 : 6.2; // tall ones only on the far (west) side, so none hides her
    column(stat, x, ty, z, h, .55, '#a2a298', h > 6); circ(x, z, .62);
  }
  for (let x = -9.8; x <= 9.8; x += 4.9) { const h = .6 + hash(x, 1) * 1.2; column(stat, x, ty, T0 - 1.2, h, .5, '#a2a298', false); if (Math.abs(x) > 1) circ(x, T0 - 1.2, .58); }
  box(stat, 1.6, .8, 28, '#8e8e84', -13.6, ty + 6.9, -46); // what's left of the architrave on the west
  for (const sx of [-1, 1]) { box(stat, 11.2, 4.4, .8, '#7e7e74', sx * 9.4, ty + 2.2, T1 - .2); cols.push({ type: 'box', x: sx * 9.4, z: T1 - .2, hw: 5.6, hd: .4, rot: 0 }); }
  box(stat, .8, 3, 34, '#7e7e74', -15.4, ty + 1.5, -46);
  for (let i = 0; i < 4; i++) box(stat, 7, .25, 1.2, '#8e8e84', 0, ty - .25 - i * .02, T0 + .4 + i * .6); // the entrance steps
  // Poseidon's trident: half its shaft driven into a black rock in the court, the head with its three prongs in the water
  const trident = pivot(stat, PT.trident.x, gy(PT.trident.x, PT.trident.z), PT.trident.z);
  for (let i = 0; i < 7; i++) rock(trident, (R() - .5) * 2.6, .4 + R() * 1.4, (R() - .5) * 2.6, 1 + R() * .8, i % 2 ? '#4e5458' : '#5a6064', R);
  { const sh = pivot(trident, .2, 1.6, .1); sh.rotation.set(-.35, .4, .42); tcyl(sh, .2, .24, 8.5, '#4f8a76', 0, 4.25, 0, 8, { emissive: '#0c2a22' }); box(sh, .06, 7.6, .06, '#8fffe0', .19, 4.1, 0, { basic: true, noShadow: true }); for (let k = 0; k < 4; k++) tcyl(sh, .27, .27, .18, '#6a9a3a', 0, 1.6 + k * 1.8, 0, 8); cone(sh, .24, .5, '#3a6a5a', 0, 8.7, 0, 5).rotation.z = .5; }
  { const hd = pivot(trident, 5.6, .55, -6.5); hd.rotation.set(.12, -.6, .35); box(hd, 3.2, .3, .3, '#4f8a76', 0, 0, 0); for (const sx of [-1, 0, 1]) { tcyl(hd, .13, .16, sx ? 2 : 2.5, '#4f8a76', sx * 1.45, sx ? 1 : 1.25, 0, 6); cone(hd, .2, .55, '#5f9a86', sx * 1.45, sx ? 2.25 : 2.75, 0, 4); } tcyl(hd, .2, .22, 1.2, '#4f8a76', 0, -.6, 0, 8); }
  circ(PT.trident.x, PT.trident.z, 2.4); circ(PT.trident.x + 5.6, PT.trident.z - 6.5, 1.3);
  // the altar of the tide key, and the cyclopes' weapons leaning on the north wall
  const al = PT.altar, aly = gy(al.x, al.z);
  box(stat, 2.4, 1.1, 1.4, '#8a8a80', al.x, aly + .55, al.z); box(stat, 2.7, .2, 1.7, '#9a9a90', al.x, aly + 1.2, al.z);
  { const sh = ball(stat, .55, '#b08a4a', al.x, aly + 1.42, al.z, 1); sh.scale.set(1, .38, .85); }
  circ(al.x, al.z, 1.35);
  const altarKey = makeItemModel('key_tide'); altarKey.position.set(al.x, aly + 1.6, al.z + .05); altarKey.scale.setScalar(1.6); root.add(altarKey); // round 33: the satchel's own painted model (itemkit.js)
  // and in front of it the small temple trident V takes with the key (her own weapon model, laid flat along the edge)
  const altarTri = makeWeapon('tide_trident').right; altarTri.rotation.y = Math.PI / 2; altarTri.scale.setScalar(.8); altarTri.position.set(al.x - .35, aly + 1.34, al.z + .6); root.add(altarTri);
  { const hm = pivot(stat, -12.2, ty, -62.2); hm.rotation.set(-.25, .2, .1); tcyl(hm, .12, .14, 3.4, '#5a4a3a', 0, 1.7, 0, 6); box(hm, 1.5, .8, .8, '#4f8a76', 0, 3.5, 0); circ(-12.2, -62, .9); }
  { const tg = pivot(stat, -4.8, ty, -62.4); tg.rotation.set(-.2, -.3, 0); for (const s of [-1, 1]) { const a = box(tg, .14, 3.6, .14, '#3e6a5c', s * .25, 1.8, 0); a.rotation.z = s * .12; } box(tg, .5, .3, .2, '#3e6a5c', 0, 2.6, 0); circ(-4.8, -62.2, .6); }
  { const av = pivot(stat, 9, ty, -60.5); box(av, 1.6, .5, 1, '#3e6a5c', 0, 1.15, 0); box(av, .8, .9, .7, '#2f5a4c', 0, .45, 0); cone(av, .25, .7, '#3e6a5c', 1, 1.15, 0, 4).rotation.z = -Math.PI / 2; circ(9, -60.5, 1); }
  const flames = [];
  for (const [x, z] of [[-12.3, -31], [12.3, -31], [-12.3, -60.5], [12.3, -60.5]]) {
    tcyl(stat, .14, .2, 1.4, '#3a3a36', x, ty + .7, z, 6); tcyl(stat, .55, .3, .35, '#4a4a44', x, ty + 1.55, z, 8); circ(x, z, .5);
    const f = cone(root, .32, .9, '#7fdcff', x, ty + 2.1, z, 6, { basic: true, noShadow: true }); flames.push(f);
    lamps.push({ x, y: ty + 2.6, z, color: '#7fdcff', r: 15, i: 2.4 });
  }
  lamps.push({ x: PT.trident.x + .5, y: 5, z: PT.trident.z, color: '#7fffe0', r: 12, i: 1.8 });
  // the water in the temple: over the court and the basin beyond the north wall, until the tide key is lifted
  const tideW = new THREE.Mesh(new THREE.PlaneGeometry(31, 52), new THREE.MeshBasicMaterial({ color: '#2c5052', transparent: true, opacity: .66, depthWrite: false }));
  tideW.rotation.x = -Math.PI / 2; tideW.position.set(0, TIDE, -54); root.add(tideW);
  // the cave: a mouth of rock, teal crystals along the walls, the whispering masks, the chamber, the shrine
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) rock(stat, sx * (4.6 + R()), 2 + k * 1.3, -80.5 - R(), 1.6 - k * .2, '#24292c', R);
  const glows = [];
  for (const [x, z, n] of [[-3.6, -86, 5], [-6.2, -95, 6], [3.2, -99, 4], [-7.6, -104, 6], [6.5, -112, 5], [-3.2, -121, 5], [3.4, -126, 4], [-14.5, -140, 7], [13.6, -150, 6], [-12.5, -154, 6], [11, -137, 5], [-6, -158.5, 4], [6, -158.5, 4]]) {
    const y = gy(x, z); glows.push(crystals(root, x, y, z, n, 1, R)); circ(x, z, .7);
    lamps.push({ x, y: y + 1.4, z, color: '#5ff0d8', r: 12, i: 1.8, flicker: false });
  }
  const masks = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * .55 + i / 5 * Math.PI * .95, x = Math.sin(a) * 8.8, z = -108 + Math.cos(a) * 8.8, y = gy(x, z) + 1.7, mk = pivot(root, x, y, z);
    mk.rotation.y = angOf({ x, z }, { x: 0, z: -108 });
    const f = ball(mk, .75, '#7a8684', 0, 0, 0, 1); f.scale.set(1, 1.25, .45);
    for (const sx of [-1, 1]) box(mk, .22, .1, .1, '#0a0e10', sx * .25, .25, .32);
    const mo = ball(mk, .2, '#06090a', 0, -.35, .3, 1); mo.scale.set(1, .5, .5); masks.push(mo);
  }
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU, x = Math.sin(a) * 16.6, z = -145 + Math.cos(a) * 16.6, h = (x > 4 && z > -150) || z > -138 ? 1 + R() : 3 + R() * 3.5, r = .7 + R() * .4;
    if (z < -159.5 && Math.abs(x) < 7.4) continue; // the ring's far end falls in the shrine: one stood in the doorway, and V walked through it to the mural
    cone(stat, r, h, '#2a3234', x, gy(x, z) + h / 2, z, 6);
  }
  // the slabs that close the chamber behind her
  const slabs = pivot(root, 0, gy(0, -131) - 4.2, -131.2);
  for (let i = 0; i < 4; i++) { const s = box(slabs, 1.45, 3.4 + (i % 2) * .5, .6, '#3a4446', -2.2 + i * 1.47, 1.7, 0); s.rotation.z = (i - 1.5) * .04; }
  // the shrine: a facade with a door of three keyholes, side walls, the mural on the back wall
  const sy = gy(0, -170), S0 = -160.3;
  for (const sx of [-1, 1]) {
    box(stat, 4.5, 3.4, .6, '#8a8276', sx * 4.55, 2.3 + 1.7, S0); cols.push({ type: 'box', x: sx * 4.55, z: S0, hw: 2.25, hd: .3, rot: 0 });
    tcyl(stat, .35, .4, 3.6, '#a29a8c', sx * 2.6, 2.3 + 1.8, S0 + .45, 10); circ(sx * 2.6, S0 + .45, .4);
    box(stat, .6, 3.6, 18.6, '#7e776c', sx * 6.9, sy + 1.8, -169.3); cols.push({ type: 'box', x: sx * 6.9, z: -169.3, hw: .3, hd: 9.3, rot: 0 });
  }
  box(stat, 6.2, .6, 1.1, '#a29a8c', 0, 2.3 + 3.9, S0 + .2); cone(stat, 3.6, 1.2, '#a29a8c', 0, 2.3 + 4.75, S0 + .2, 4).scale.z = .25;
  box(stat, 14.4, 4.6, .6, '#7e776c', 0, sy + 2.3, -178.9); cols.push({ type: 'box', x: 0, z: -178.9, hw: 7.2, hd: .3, rot: 0 });
  const mt = muralTex(); mt.magFilter = THREE.NearestFilter; // (the relief's hard pixel steps)
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: mt, fog: false }));
  mural.position.set(0, sy + 2.65, -178.55); root.add(mural);
  for (const sx of [-1, 1]) { tcyl(stat, .1, .14, 1.6, '#3a3a36', sx * 5.4, sy + .8, -176.5, 6); const f = cone(root, .2, .5, '#ffb060', sx * 5.4, sy + 1.85, -176.5, 6, { basic: true, noShadow: true }); flames.push(f); circ(sx * 5.4, -176.5, .35); lamps.push({ x: sx * 5.4, y: sy + 2.4, z: -176.5, color: '#ffb060', r: 12, i: 2.2 }); }
  const leaves = [], holes = [];
  for (const sx of [-1, 1]) {
    const hinge = pivot(root, sx * 2.3, 2.3, S0), lf = box(hinge, 2.3, 3.3, .22, '#5a4a38', -sx * 1.15, 1.65, 0);
    for (let k = 0; k < 3; k++) box(hinge, 2.1, .1, .05, '#3e3226', -sx * 1.15, .6 + k * 1.1, .13);
    leaves.push(hinge); lf.castShadow = true;
  }
  for (let i = 0; i < 3; i++) { const h = ball(root, .16, '#28302e', -.8 + i * .8, 2.3 + 3.9, S0 + .78, 0, { basic: true, noShadow: true }); h.material = h.material.clone(); holes.push(h); } // three sockets in the lintel
  P.bake(stat);
  root.visible = false;

  // light: storm outside, teal in the cave; the storm eases a little once the wind is back in its bag
  const col = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new THREE.Color(v)]));
  const STORM = col({ sun: '#b8c8e8', sky: '#8898c0', ground: '#3a4250', fog: '#2a3444' }), CALM = col({ sun: '#c8d6f0', sky: '#98a8cc', ground: '#424a58', fog: '#323e50' });
  const CAVE = col({ sun: '#9fe8dc', sky: '#6aa8a4', ground: '#24302f', fog: '#0f2224' }), SKY = col({ sun: '#b8c8e8', sky: '#8898c0', ground: '#3a4250', fog: '#2a3444' });
  const bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 9 }, () => V3())), new THREE.LineBasicMaterial({ color: '#eef4ff', fog: false, transparent: true }));
  bolt.visible = false; root.add(bolt);
  const realm = {
    id: 'isle', kind: 'isle', root, colliders: cols, lamps, points: PT,
    sky: { sun: SKY.sun, sunI: .95, sky: SKY.sky, ground: SKY.ground, hemiI: 2.1, fog: SKY.fog, night: 1, lamps: true },
    windCalm: false, drained: false, tide: TIDE, arenaLocked: false, doorOpen: false, keys: 0, cave: 0, light: 0, boltT: 4, masksTalk: 0,
    lantern, altarKey, altarTri, leaves, holes, masks, mural,
    get fogNear() { return 10 - realm.cave * 3; },
    get fogFar() { return 62 - realm.cave * 18; },
    // rain on the island (weather.js reads it), the surf (main.js ambience); none in the cave
    get rain() { const pz = g.player ? g.player.pos.z : 0; return pz < -78 ? 0 : realm.windCalm ? .6 : .95; },
    get sea() { const pz = g.player ? g.player.pos.z : 0; return smooth(10, 40, pz); },
    drone: .25,
    get music() { const pz = g.player ? g.player.pos.z : 0; return pz < -79 ? 'rl_isle_deep' : pz < -28 ? 'rl_isle_ruin' : 'rl_isle'; }, // round 33b: shore, ruin, depths (songs33.js; REALM_AREAS maps them for our own score)
    get surface() { const p = g.player; if (!p) return 'stone'; const { x, z } = p.pos; return z > 38 ? 'sand' : z > -28.5 ? 'dirt' : inCourt(x, z) && !realm.drained ? 'water' : 'stone'; },
    ground: isleGround,
    waterLevel: (x, z) => (z > shoreZ(x) - .6 ? SEA : realm.tide > -1.6 && z < -28.4 && z > -80.5 && Math.abs(x) < 15.6 ? realm.tide : null),
    inBounds: (x, z) => Math.abs(x) < 52 && z > -192 && z < 68,
    blocked: (x, z) => {
      if (z > shoreZ(x) + 1.2) return true; // she can wade into the surf, no further
      if (!realm.windCalm && z < 4.8 && z > 1.2 && Math.abs(x - 4.2) < 4.6) return true;
      if (!realm.drained && z < -66.5) return true;
      if (realm.arenaLocked && z > -132.6 && z < -129.4) return true;
      if (!realm.doorOpen && z < -159.8 && z > -162) return true;
      return !onPath(x, z);
    },
    // the tide goes out: the water sinks out of the court and the basin, and the steps are dry
    drain(instant) { realm.drained = true; if (instant) { realm.tide = -2.5; tideW.visible = false; } },
    update(dt, tt) {
      const p = g.player, pz = p ? p.pos.z : 0;
      foam.position.z = Math.sin(tt * 1.3) * .25; foam.material.opacity = .38 + Math.sin(tt * 1.3 + 1.2) * .14;
      for (const c of crests) { c.ph = (c.ph + dt * .12) % 1; c.m.position.z = 92 - c.ph * 36; c.m.material.opacity = Math.sin(c.ph * Math.PI) * .45; }
      lantern.rotation.z = Math.sin(tt * 1.7) * .25; lantern.rotation.x = Math.sin(tt * 1.3) * .12; lantern.glow.material.color.setHSL(.44, .9, .78 + Math.sin(tt * 7) * .08);
      for (const f of flames) f.scale.y = 1 + Math.sin(tt * 11 + f.position.x * 3 + f.position.z) * .2;
      for (const c of glows) c.scale.setScalar(1 + Math.sin(tt * 1.5 + c.position.z) * .03);
      // the wind wall swirls until it's calm, then fades away
      const wk = windWall.k = Math.max(0, Math.min(1, (windWall.k ?? 1) + (realm.windCalm ? -dt * .6 : dt)));
      windWall.visible = wk > .01;
      if (windWall.visible) for (const m of windSheets) { m.ph = (m.ph + dt * m.sp) % 1; m.position.x = -5 + m.ph * 10; m.material.opacity = Math.sin(m.ph * Math.PI) * .55 * wk; }
      if (wk > .2 && Math.abs(pz - PT.wind.z) < 30) for (let i = 0; i < 2; i++) g.fx.spawn(V3(PT.wind.x + (Math.random() - .5) * 8, gy(PT.wind.x, PT.wind.z) + .3 + Math.random() * 3, PT.wind.z + (Math.random() - .5) * 1.2), 1, { colors: ['#c8d4e0', '#8a96a6'], speed: 3, life: .5, gravity: 0, size: .08 });
      // the tide
      if (realm.drained && realm.tide > -2.5) { realm.tide = Math.max(-2.5, realm.tide - dt * .7); tideW.position.y = realm.tide; tideW.material.opacity = .66 * smooth(-2.5, -.6, realm.tide); tideW.visible = realm.tide > -2.45; }
      else if (!realm.drained) tideW.position.y = TIDE + Math.sin(tt * .8) * .03;
      altarKey.rotation.y += dt * .9; altarKey.position.y = gy(al.x, al.z) + 1.6 + Math.sin(tt * 2) * .05;
      // the whispering masks mouth along while the voice speaks
      for (const [i, m] of masks.entries()) m.scale.y = .5 + (realm.masksTalk ? Math.max(0, Math.sin(tt * 9 + i * 1.3)) * .9 : 0);
      // the slabs, the door, its keyholes
      const sy0 = gy(0, -131); slabs.position.y += ((realm.arenaLocked ? sy0 : sy0 - 4.2) - slabs.position.y) * Math.min(1, dt * (realm.arenaLocked ? 6 : 2));
      leaves.forEach((h, i) => { const want = realm.doorOpen ? (i ? 1.45 : -1.45) : 0; h.rotation.y += (want - h.rotation.y) * Math.min(1, dt * 1.2); });
      holes.forEach((h, i) => h.material.color.set(i < realm.keys ? '#7ff7e8' : '#28302e'));
      mural.visible = realm.doorOpen; // it shows over the facade from the chamber: kept back for the moment the door opens
      // the sky: storm or calm outside, teal in the cave; lightning over the sea
      const cv = realm.cave = smooth(-74, -86, pz), base = realm.windCalm ? CALM : STORM;
      for (const k of ['sun', 'sky', 'ground', 'fog']) SKY[k].copy(base[k]).lerp(CAVE[k], cv);
      realm.light = Math.max(0, realm.light - dt * 4);
      realm.sky.sunI = .95 + .15 * (realm.windCalm ? 1 : 0) - .25 * cv + realm.light * 1.4; realm.sky.hemiI = 2.1 - .2 * cv + realm.light * 1.8;
      realm.boltT -= dt;
      if (realm.boltT <= 0 && cv < .5) {
        realm.boltT = (realm.windCalm ? 9 : 5) + Math.random() * 8; realm.light = 1; g.flash?.(.16, '#dfe8ff');
        const bx = (Math.random() - .5) * 80, bz = 70 + Math.random() * 40, pts = bolt.geometry.attributes.position;
        for (let i = 0; i < 9; i++) pts.setXYZ(i, bx + (i ? (Math.random() - .5) * 5 : 0) + i * .4, 60 - i / 8 * (60 - SEA), bz + (Math.random() - .5) * 3);
        pts.needsUpdate = true; bolt.visible = true; bolt.t = .18;
        const v = Math.max(.25, .8 - Math.hypot(bx - (p?.pos.x || 0), bz - pz) / 160); setTimeout(() => audio.sfxPlay('rumble', { vol: v }), 500 + Math.random() * 1200); audio.sfxPlay('lightning', { vol: v * .5 });
      }
      if (bolt.visible && (bolt.t -= dt) <= 0) bolt.visible = false;
    },
  };
  return realm;
}

// ---------------------------------------------------------------- the island's door in the overworld, going in and out
class Isle {
  constructor(g) { this.g = g; this.R = null; this.spot = null; this.mark = null; this.use = null; }
  realm() { return this.R ||= buildIsle(this.g); }
  // round 23 (Roy): the small boat V takes from the beach below the gate out of the Underworld to the Island of No
  // Return. It is an ordinary boat of vehicles.js (id 'boat_noreturn', g.vehicles.boats), so once the island is behind
  // her she can board it there and sail on (the sea owner takes it to The Last Island). Its home: pulled up at the
  // water's edge a few strides along the shore from where she watches the storm (gate()), bow to the sea.
  boatSpot() {
    if (this.bSpot) return this.bSpot;
    const w = this.g.world, G = this.gate();
    for (const side of [4.5, -4.5, 8, -8, 0]) {
      const base = off(G, G.face + Math.PI / 2, side);
      for (let d = 0; d < 30; d += .5) {
        const q = off(base, G.face, d);
        if (w.depthAt(q.x, q.z) > .3) { const c = off(q, G.face, .9); if (w.depthAt(c.x + Math.sin(G.face) * 6, c.z + Math.cos(G.face) * 6) > .8) return (this.bSpot = { x: c.x, z: c.z, heading: G.face }); break; }
      }
    }
    const c = off(G, G.face, 6); return (this.bSpot = { x: c.x, z: c.z, heading: G.face });
  }
  boat() {
    const g = this.g, V = g.vehicles; if (!V?.boats) return null;
    let b = V.boats.find((x) => x.id === 'boat_noreturn') || V.isleBoat?.(); // (vehicles.js floats the one she sails on to the Last Island)
    if (b) { g.storyBoat ||= { id: b.id, place: 'noreturn', x: b.pos.x, z: b.pos.z, heading: b.heading }; return b; }
    const h = this.boatSpot(), sv = (V.saved?.boats || []).find((x) => x.id === 'boat_noreturn');
    b = { id: 'boat_noreturn', place: 'noreturn', story: true, home: { x: h.x, z: h.z, heading: h.heading }, pos: new THREE.Vector3(h.x, 0, h.z), heading: h.heading, spd: 0, rudder: 0, yawRate: 0, model: null, beached: true, grounded: false, boat: true };
    if (sv && Number.isFinite(sv.x)) { b.pos.x = sv.x; b.pos.z = sv.z; b.heading = sv.heading ?? h.heading; b.beached = !!sv.beached; }
    b.pos.y = V.boatY ? V.boatY(b) : 0;
    V.boats.push(b); g.storyBoat = { id: b.id, place: 'noreturn', x: h.x, z: h.z, heading: h.heading };
    return b;
  }
  // (vehicles.js rebuilds its list once if the docks arrive late: put the boat back whenever it goes missing)
  keepBoat() { if (this.boatKept) return; this.boatKept = true; let t = 0; this.g.updaters.push({ fn: (dt) => { if ((t += dt) > 2) { t = 0; this.boat(); } return true; } }); this.boat(); }
  // where V stands to see the storm: on the shore below the gate out of the Underworld, facing the sea
  gate() {
    if (this.spot) return this.spot;
    const g = this.g, nr = g.portals?.list?.find((q) => q.id === 'noreturn'), base = g.portals?.exitTo || T.PLACES.noreturn;
    const pl = T.PLACES.noreturn; let face = pl.seaDir ?? angOf(base, pl), best = null;
    // open sea, not a pond or a river: waterLevelAt is the sea's 0 even on dry land, so test the ground under it, and
    // a few strides further out too
    const sea = (q) => T.waterLevelAt(q.x, q.z) === 0 && T.heightAt(q.x, q.z) < -.4;
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * TAU;
      for (let d = 6; d < 320; d += 3) { if (sea(off(base, a, d))) { if (sea(off(base, a, d + 14)) && sea(off(base, a, d + 30)) && (!best || d < best.d)) best = { a, d }; break; } }
    }
    if (best) face = best.a;
    let stand = off(base, face, best ? Math.max(4, best.d - 6) : 10);
    for (let k = 0; k < 20 && T.heightAt(stand.x, stand.z) < .25; k++) stand = off(stand, face + Math.PI, 1.5);
    return (this.spot = { x: stand.x, z: stand.z, face, gate: nr?.at || base });
  }
  async enter(arrive = 'beach', o = {}) {
    const g = this.g, R = this.realm(); if (g.world.realm === R) return;
    const G = this.gate(), wasCut = g.cutscene; g.cutscene = true;
    if (!o.quiet) { audio.sfxPlay('lightning'); g.flash(.6, '#dfe8ff'); }
    await g.fade(1, o.slow ? 1.4 : .7);
    g.realmReturn = [G.x, G.z];
    for (const e of g.enemies) e.dispose(); g.enemies = [];
    g.world.enterRealm(R);
    const a = R.points[arrive] || R.points.beach;
    await g.teleport(a.x, a.z);
    g.player.facing = Math.PI; g.song = null; g.musicAuto = true; g.realmCheckpoint = a;
    if (g.weather) { g.weather.force = null; g.weather.want = 0; }
    if (this.mark) g.markTarget = this.mark;
    if (this.obj !== undefined) g.ui.objective(this.obj); // what the island asked of her before she stepped out
    if (!this.exitUse) this.exitUse = g.addInteract({ pos: { x: PTS.boat.x - 1.6, z: PTS.boat.z - 2.4 }, r: 2.6, h: 1.4, kind: 'quiet', label: L('לחזור בסירה דרך הסערה (הסיפור יחכה כאן)', 'Take the boat back through the storm (the story waits here)'), cond: () => g.world.realm === R && !g.storyFight && !R.arenaLocked, onUse: () => this.leave(G, { away: true }) });
    g.cutscene = wasCut;
    if (!o.dark) await g.fade(0, 1);
  }
  async leave(to, o = {}) {
    const g = this.g; if (g.world.realm !== this.R) return;
    const wasCut = g.cutscene; g.cutscene = true;
    audio.sfxPlay('portal_exit'); g.flash(.5, '#ffffff');
    await g.fade(1, .7);
    for (const e of g.enemies) e.dispose(); g.enemies = [];
    g.world.leaveRealm(); g.markTarget = null; g.world.sky.frozen = false; // the scene that brought her in held the night
    await g.teleport(to.x, to.z);
    g.player.facing = (to.face ?? 0) + Math.PI;
    g.realmReturn = null; g.song = null; g.musicAuto = true;
    if (o.away) g.ui.objective(L('חזרי אל הסערה שמעל האי', 'Walk back into the storm over the island')); // the island's own objective waits for her return
    g.cutscene = wasCut;
    if (!o.dark) await g.fade(0, 1);
    g.autosave();
  }
  // in the overworld: the storm over the water by the gate, and a way back into it
  armReentry(story) {
    const g = this.g, G = this.gate();
    if (this.use) return;
    this.use = g.addInteract({ pos: { x: G.x, z: G.z }, r: 3.4, h: 2, kind: 'story', label: L('להיכנס אל הסערה', 'Walk into the storm'),
      cond: () => !g.world.realm && story.ch === 'ch4' && story.done.has('c4_shore') && !story.done.has('c4_end'),
      onUse: () => this.enter(arrivalOf(story), { slow: true }) });
  }
  // the moon between two clouds and the true island out in the storm
  vision(G) {
    const g = this.g, gy = g.world.ground(G.x, G.z), fx = Math.sin(G.face), fz = Math.cos(G.face), sx = fz, sz = -fx;
    const grp = new THREE.Group(); g.scene.add(grp);
    const at = (d, s, y) => V3(G.x + fx * d + sx * s, y, G.z + fz * d + sz * s);
    // all of it inside 125 m: the camera's far plane is 160 (render.js)
    const moon = sprite(moonTex(), 24, 24); moon.position.copy(at(120, 0, gy + 30)); moon.renderOrder = 1;
    const ct = cloudTex(), cl = sprite(ct, 60, 26, .95), cr = sprite(ct, 60, 26, .95); cl.renderOrder = cr.renderOrder = 2;
    const isle = sprite(islandTex(), 100, 18, 0); isle.position.copy(at(105, -6, 8)); // its shore line (row 150 of 160) on the sea
    grp.add(moon, cl, cr, isle); // (round 22, Roy: no strip of moonlight on the water any more, it read as a white path into the sea)
    const V = { grp, k: 0, island: 0,
      set(k) { V.k = k; const s = 62 - k * 30; cl.position.copy(at(122, -s, gy + 30 - k * 2)); cr.position.copy(at(122, s, gy + 31 - k)); }, // they stop either side of her, not over her
      tick(dt) { isle.material.opacity += (V.island - isle.material.opacity) * Math.min(1, dt * 2); },
      kill() { grp.removeFromParent(); grp.traverse((m) => { m.geometry?.dispose?.(); m.material?.map?.dispose?.(); m.material?.dispose?.(); }); } };
    V.set(0); return V;
  }
}
// where she comes back onto the island after a reload or a trip out, by how far she got
function arrivalOf(story) {
  const d = (id) => story.done.has(id);
  return d('c4_echo') ? 'doorFront' : d('c4_whispers') ? 'gateFront' : d('c4_tide') ? 'stepsTop' : d('c4_temple') ? 'templeIn' : d('c4_crew') ? 'cove' : 'beach';
}

// ---------------------------------------------------------------- the chapter
export async function islandChapter(story, S0, g) {
  registerIsleFoes(g);
  const I = g.isle ||= new Isle(g), R = I.realm(), PT = R.points, W = g.world, p = g.player, done = (id) => story.done.has(id);
  const GO = T.PLACES.gorgon, G = I.gate();
  I.keepBoat(); // the boat on the beach below the gate, from here on (also after the island, to sail on)
  if (done('c4_end')) { story.setGoal(GO, GO.name, 4, L('הפרק הבא יגיע בעדכון הקרוב', 'This chapter drops in the next update')); return; }
  R.windCalm = done('c4_wind'); if (done('c4_tide')) R.drain(true); R.doorOpen = done('c4_mural'); R.keys = done('c4_mural') ? 3 : 0;
  if (done('c4_tide')) R.altarKey.visible = R.altarTri.visible = false;
  // on the island the story waits for her: anything it waits on only counts while she's there
  const here = () => W.realm === R;
  const S = Object.create(S0);
  S.objective = (txt) => { I.obj = txt; S0.objective(txt); }; // remembered, to put back when she returns from a trip out
  S.until = (fn) => S0.until(() => here() && fn());
  S.reach = async (pos, r = 2.5) => { I.mark = g.markTarget = pos; await S.until(() => S0.near(pos, r) && !p.dead); I.mark = g.markTarget = null; };
  S.goTo = async (pos, cond) => { I.mark = g.markTarget = pos; await S.until(cond); I.mark = g.markTarget = null; };
  S.interact = (pos, label, r = 2.4, h, kind) => new Promise((res) => { const it = g.addInteract({ pos, label, r, h, kind: kind || 'story', cond: here, onUse: () => { g.removeInteract(it); res(); } }); });
  const reachOrPast = (pos, r, dz) => S.goTo(pos, () => (S0.near(pos, r) || p.pos.z < pos.z - (dz ?? r)) && !p.dead);
  const lv = () => chapterFoe(3, 1);

  // ---- c4_shore: the quiet island, the moon between two clouds, the storm
  if (!done('c4_shore')) {
    if (done('c4_teaser')) S0.toast(L('סערה מעל <b>האי שאין ממנו חזרה</b>. חזרי לחוף שמתחת לשער השאול.', 'A storm gathers over <b>the Island of No Return</b>. Return to the shore below the Underworld gate.'), 11000);
    story.setGoal(G, T.PLACES.noreturn.name, 4, L('הסערה שמעל האי', 'The storm over the island'));
    if (!S0.near(G, 26)) { S0.objective(L('לכי אל החוף שמתחת לשער', 'Go down to the shore below the gate')); await S0.goTo(G, () => S0.near(G, 26) && !W.realm && !g.cutscene && !p.dead && !p.boat); S0.objective(null); }
    await story.beat('c4_shore', () => shoreScene(story, S0, g, I, G));
  }
  story.setGoal(null);
  I.armReentry(story);
  if (!here()) {
    if (new URLSearchParams(location.search).get('isle')) await I.enter(arrivalOf(story), { quiet: true });
    else {
      story.setGoal(G, T.PLACES.noreturn.name, 4, L('הסערה שמעל האי', 'The storm over the island'));
      S0.objective(L('חזרי אל הסערה שמעל האי', 'Walk back into the storm over the island'));
      await S0.until(here);
      S0.objective(null); story.setGoal(null);
    }
  }
  g.realmCheckpoint = PT[arrivalOf(story)];

  // ---- c4_stele: three keys
  await story.beat('c4_stele', async () => {
    S.objective(L('קראי את האבן החרוטה על החוף', 'Read the carved stone on the beach'));
    I.mark = g.markTarget = PT.steleUse;
    await S.interact(PT.steleUse, L('לקרוא את האבן', 'Read the stone'), 2.8, 2.2);
    I.mark = g.markTarget = null; S.objective(null);
    S.setCutscene(true);
    const s = PT.stele, y = W.ground(s.x, s.z);
    S.face(p, s); S.camTo(V3(s.x + 3.2, y + 3, s.z + 5), V3(s.x, y + 1.7, s.z), 1.6);
    await S.talk([
      ['none', L('על האבן חרוטים קשר, גל ואוזן, וכתב עתיק. Val קוראת מה שהיא יכולה:', 'Carved on the stone: a knot, a wave, an ear, and an ancient script. Val reads what she can:')],
      ['none', L('״שלושה מפתחות לדלת שבלב האי: הרוח שנגנבה, הגאות ששקעה, והזיכרון שמדבר.״', '"Three keys for the door at the heart of the island: the stolen wind, the sunken tide, and the memory that speaks."')],
      ['V', L('שלושה מפתחות. אז מתחילים.', "Three keys. Then let's begin.")],
    ]);
    S.camFollow(3); S.setCutscene(false);
  });

  // ---- c4_crew: the first fight, in the wreck's cove
  await story.beat('c4_crew', async () => {
    S.objective(L('לכי אל הספינה הטרופה', 'Head to the wreck'));
    await reachOrPast(PT.coveIn, 4, 2);
    S.objective(null);
    S.setCutscene(true);
    const wy = W.ground(PT.cove.x, PT.cove.z);
    S.face(p, PT.wreck);
    S.camTo(V3(PT.cove.x - 6, wy + 7, PT.cove.z + 12), V3(PT.wreck.x - 3, wy + 4, PT.wreck.z), 1.4);
    await S.say('V', L('הספינה הזאת טבעה מזמן, ומישהו עדיין מדליק בה פנס.', 'That ship sank long ago, and someone still lights a lantern on it.'));
    const c = PT.cove;
    for (const [dx, dz] of [[-5, -4], [4, -6], [8, 0]]) { const x = c.x + dx, z = c.z + dz; S.fx(V3(x, W.ground(x, z) + .3, z), 16, { colors: ['#9fd8e0', '#ffffff', '#2c4a4a'], speed: 3, life: .7, gravity: 6 }); }
    S.sfx('splash');
    await S.wait(.7);
    S.camFollow(3); S.setCutscene(false);
    await S.say('V', L('...והצוות עדיין במשמרת.', '...and the crew is still on watch.'));
    const l = lv();
    await S.fight([
      { type: 'isleDrowned', at: c, dx: -5, dz: -4, level: l }, { type: 'isleDrowned', at: c, dx: 4, dz: -6, level: l }, { type: 'isleDrowned', at: c, dx: 8, dz: 0, level: l },
      { type: 'isleDrowned', at: c, dx: -2, dz: -8, delay: 1.2, level: l }, { type: 'isleSquall', at: c, dx: -8, dz: -6, delay: 1.5, level: l },
      { type: 'isleSquall', at: c, dx: 9, dz: -7, level: l }, { type: 'isleDrowned', at: c, dx: 2, dz: 6, delay: 1, level: l },
    ]); // no music given: the island's own types each call up their own battle theme (audio.js themeOf)
    g.realmCheckpoint = PT.cove;
  });

  // ---- c4_wind: Nikias and the Key of the Wind
  await story.beat('c4_wind', async () => {
    S.objective(L('לכי אל הפנס שליד הספינה', 'Go to the lantern by the wreck'));
    await S.reach(PT.helm, 4.5);
    S.objective(null);
    S.setCutscene(true);
    const H = { x: PT.helm.x + 1.4, z: PT.helm.z - 1.6 }, nik = S.npc('helmsman', makeHelmsman(), H, angOf(H, p.pos));
    const hy = W.ground(H.x, H.z); nik.rig.root.scale.setScalar(.01);
    S.fx(V3(H.x, hy + 1, H.z), 24, { colors: ['#a8dceb', '#ffffff', '#6aa8bc'], speed: 2.5, life: .9, gravity: -1.5, spread: 1 }); S.sfx('glyph');
    for (let i = 0; i <= 10; i++) { nik.rig.root.scale.setScalar(Math.max(.01, i / 10)); await S.wait(.05); }
    S.face(p, H);
    // round 23 (Roy): the camera jumped about all through this talk (the follow camera's talk shots re-aimed at every line
    // while the ghost drifted). One fixed side shot of the two of them, from the open side away from the wreck, for
    // the whole conversation
    { const m = { x: (p.pos.x + H.x) / 2, z: (p.pos.z + H.z) / 2 }, u = angOf(p.pos, H), my = W.ground(m.x, m.z);
      let side = u + Math.PI / 2; const c1 = off(m, side, 9), c2 = off(m, side + Math.PI, 9);
      if (Math.hypot(c2.x - PT.wreck.x, c2.z - PT.wreck.z) > Math.hypot(c1.x - PT.wreck.x, c1.z - PT.wreck.z)) side += Math.PI;
      const c = off(off(m, side, 9), u + Math.PI, 1.2); // a touch behind her, so she leads the frame
      S.camTo(V3(c.x, my + 3.6, c.z), V3(m.x, my + .9, m.z), 2.5); }
    await S.talk([
      ['helmsman', L('תודה. שלוש מאות שנה הם לא נתנו לי לנוח.', "Thank you. Three hundred years they wouldn't let me rest.")],
      ['V', L('מי אתה?', 'Who are you?')],
      ['helmsman', L('ניקיאס, הקברניט של ״הסנונית״. הספינה הכי מהירה מפיראוס, ככה סיפרתי.', 'Nikias, helmsman of the Swallow. Fastest ship out of Piraeus, or so I said.')],
      ['helmsman', L('רציתי להיות הכי מהיר בים, אז גנבתי מבוריאס את רוח הצפון.', "I wanted to be fastest at sea, so I stole Boreas' north wind, in a goatskin.")],
      ['V', L('גנבת רוח. ועוד מאל.', 'You stole a wind. From a god.')],
      ['helmsman', L('הייתי צעיר. בוריאס נשף אותנו אל הסלעים. הצוות טבע, ואני נשארתי לשמור על הקשר.', 'I was young. Boreas blew us onto these rocks. The crew drowned; I stayed to hold the knot.')],
      ['helmsman', L('כל עוד הוא קשור, הסערה נשארת כאן ולא יוצאת אל הים.', "While it's tied, the storm stays here and never reaches the sea.")],
      ['V', L('והקשר הזה הוא מפתח הרוח?', 'And that knot is the Key of the Wind?')],
      ['helmsman', L('קחי אותו. הידיים שלי עייפות, ואת יודעת להחזיק חזק.', 'Take it. My hands are tired, and you know how to hold on.')],
    ]);
    nik.rig.knot.visible = false; S.give('key_wind'); S.sfx('item');
    R.windCalm = true;
    await S.talk([
      ['helmsman', L('בשביל הפסלים הסערה תירגע. אבל במקדש של פוסידון הגדולים עוד שומרים.', "The statue path will calm. But in Poseidon's temple, the big ones still keep watch.")],
      ['V', L('הגדולים?', 'The big ones?')],
      ['helmsman', L('הקיקלופים. הם חישלו לו את הקלשון, ולא שמחו כשהוא שבר אותו.', "The cyclopes. They forged his trident, and weren't glad when he broke it.")],
      ['helmsman', L('ואם תפגשי את בוריאס, תגידי לו שאני מצטער.', "And if you meet Boreas, tell him I'm sorry.")],
      ['V', L('אגיד לו. תנוח, ניקיאס.', "I'll tell him. Rest, Nikias.")],
    ]);
    S.fx(V3(H.x, hy + 1.2, H.z), 30, { colors: ['#a8dceb', '#ffffff'], speed: 3, life: 1, gravity: -2, spread: 1 }); S.sfx('magic');
    for (let i = 10; i >= 0; i--) { nik.rig.root.scale.setScalar(Math.max(.01, i / 10)); await S.wait(.05); }
    S.removeNpc('helmsman');
    S.camFollow(3); S.setCutscene(false);
    S.toast(L('קיבלת את <b>מפתח הרוח</b>. הרוח שחסמה את השביל נרגעה.', 'You got the <b>Key of the Wind</b>. The wind on the path has dropped.'), 6000);
    g.realmCheckpoint = PT.cove;
  });

  // ---- c4_temple: the second fight, in Poseidon's drowned temple
  await story.beat('c4_temple', async () => {
    S.objective(L('עלי בשביל הפסלים אל המקדש השקוע', 'Climb the statue path to the sunken temple'));
    await reachOrPast(PT.templeIn, 3, 1);
    S.objective(null);
    S.setCutscene(true);
    const T0 = PT.trident, ty = W.ground(T0.x, T0.z);
    S.face(p, T0);
    S.camTo(V3(T0.x + 11, ty + 10, T0.z + 15), V3(T0.x, ty + 3, T0.z - 2), 1.2);
    await S.say('none', L('במקדש השקוע נעוץ בסלע חצי קלשון ענק.', 'In the sunken temple, half a giant trident juts from the rock.'));
    await S.say('V', L('אז כאן פוסידון שבר את הקלשון שלו.', 'So this is where Poseidon broke his trident.'));
    for (const [dx, dz] of [[-6, -6], [6, -8]]) { const x = T0.x + dx, z = T0.z + dz; S.fx(V3(x, W.ground(x, z) + .5, z), 26, { colors: ['#9fe8d8', '#ffffff', '#2c5052'], speed: 4, life: .9, gravity: 6, spread: 1.4 }); }
    S.sfx('splash'); S.shake(.4);
    await S.wait(.6);
    await S.say('V', L('...ואלה בטח הגדולים.', "...and those must be the big ones."));
    S.camFollow(3); S.setCutscene(false);
    S.toast(L('צל קיקלופ שמתכופף ינחת ב<b>עיגול האדום</b>. צאי ממנו.', 'A crouching cyclops shade lands in the <b>red circle</b>. Get out.'), 6500);
    const l = lv();
    await S.fight([
      { type: 'isleCyclops', at: T0, dx: -6, dz: -6, level: l }, { type: 'isleCyclops', at: T0, dx: 6, dz: -8, delay: 1.5, level: l },
      { type: 'isleDrowned', at: T0, dx: -8, dz: 6, level: l }, { type: 'isleDrowned', at: T0, dx: 8, dz: 5, level: l },
      { type: 'isleSquall', at: T0, dx: 0, dz: -12, delay: 2, level: l },
    ]);
    g.realmCheckpoint = PT.templeIn;
  });

  // ---- c4_tide: the Key of the Tide, the water goes out, a small trident and Poseidon's wave
  await story.beat('c4_tide', async () => {
    S.objective(L('קחי את מפתח הגאות מהמזבח', 'Take the Key of the Tide from the altar'));
    I.mark = g.markTarget = PT.altarUse;
    await S.interact(PT.altarUse, L('לקחת את מפתח הגאות', 'Take the Key of the Tide'), 2.6, 2);
    I.mark = g.markTarget = null; S.objective(null);
    S.setCutscene(true);
    const a = PT.altar, ay = W.ground(a.x, a.z);
    S.face(p, a); S.camTo(V3(a.x + 4.5, ay + 4, a.z + 6), V3(a.x, ay + 1.4, a.z), 1.6);
    await S.say('none', L('על המזבח, בקונכיית ארד: מפתח ירקרק וקלשון קטן מארד ירוק, בין כלי עבודה של קיקלופים בגודל דלת.', 'On the altar, in a bronze shell: a green key and a small green-bronze trident, among cyclops tools the size of a door.'));
    R.altarKey.visible = false; S.give('key_tide'); S.sfx('item');
    await S.wait(.6);
    R.drain(); S.sfx('rumble'); S.shake(.5);
    S.camTo(V3(9, ay + 9, -52), V3(0, ay - 1, -68), .9);
    await S.say('none', L('כשהמפתח יוצא מהקונכייה, המים נסוגים וחושפים מדרגות מתחת לצוק.', 'As the key leaves the shell, the water drains, baring steps under the cliff.'));
    await S.until(() => R.tide < -1.6);
    S.camTo(V3(a.x + 3.2, ay + 3.4, a.z + 4.4), V3(a.x, ay + 1.2, a.z + .5), 1.6);
    await S.say('V', L('ואת זה אני לוקחת. קלשון ליד אחת, והמגן נשאר בשנייה.', "And I'll take this too. A trident for one hand, the shield in the other."));
    // a story gift like Hades' scythe: made at her level, never sold or dropped; a spear, so the wave below casts from it
    R.altarTri.visible = false; S.sfx('item');
    const tri = `f~tide_trident~${Math.max(1, g.hero.level)}~4~tide`; forgedWeapon(tri); S.give(tri); // forged first: give() only knows weapons already in WEAPONS
    S.camTo(V3(p.pos.x + 4.8, ay + 4, p.pos.z + 6.4), V3(p.pos.x + .66, ay, p.pos.z + .88), 1); // on her, in the top half, clear of the dialog
    await S.wait(.8);
    // the last of the tide curls round her ankles and leaves something behind: Poseidon's wave (a story gift, never sold)
    for (let i = 0; i < 3; i++) { S.fx(V3(p.pos.x, W.ground(p.pos.x, p.pos.z) + .2, p.pos.z), 18, { colors: ['#4ab8ff', '#bfe8ff', '#ffffff'], speed: 3, life: .8, gravity: -1, spread: .8 }); await S.wait(.25); }
    S.sfx('splash');
    await S.wait(.6); // (round 30, Roy: no atmosphere narration)
    g.learnSkill('wave');
    await S.say('V', L('תודה, פוסידון.', 'Thank you, Poseidon.'));
    S.camFollow(3); S.setCutscene(false);
    g.realmCheckpoint = PT.stepsTop;
  });

  // ---- c4_whispers: the Cave of Echoes, and Rain's voice
  await story.beat('c4_whispers', async () => {
    S.objective(L('רדי במדרגות שהמים חשפו', 'Go down the steps the water left behind'));
    await reachOrPast(PT.mouth, 3, 1);
    S.objective(null);
    g.ui.discover(L('מערת ההדים', 'The Cave of Echoes'), L('כאן ההד לא חוזר על הקול שלך', "Here the echo doesn't copy your voice"));
    await S.until(() => p.pos.z < -89);
    R.masksTalk = 1;
    await S.say('rainVoice', L('Val? ...זאת את? בואי, אני כאן בפנים.', "Val? ...is that you? Come on, I'm in here."));
    R.masksTalk = 0;
    await S.say('V', L('Roye?!', 'Roye?!'));
    S.objective(L('לכי אחרי הקול', 'Follow the voice'));
    I.mark = g.markTarget = PT.whisper;
    await S.until(() => p.pos.z < -100.5);
    R.masksTalk = 1;
    await S.say('rainVoice', L('לא, Val. אל תבואי. לכי הביתה. את לא יכולה להציל אותי.', "No, Val. Don't come. Go home. You can't save me."));
    R.masksTalk = 0;
    await S.say('V', L('זה לא נשמע כמוך. אתה אף פעם לא אומר לי מה לעשות.', "That doesn't sound like you. You never tell me what to do."));
    await S.until(() => S0.near(PT.whisper, 3.5) || p.pos.z < -110);
    I.mark = g.markTarget = null; S.objective(null);
    S.setCutscene(true);
    const wy = W.ground(PT.whisper.x, PT.whisper.z);
    S.camTo(V3(PT.whisper.x + 7, wy + 7, PT.whisper.z + 8), V3(PT.whisper.x - 1, wy + 1.4, PT.whisper.z - 3), 1.2);
    R.masksTalk = 1;
    await S.say('rainVoice', L('לכי הביתה, Val. לא ביקשתי שתבואי. אולי טוב לי בלעדייך.', "Go home, Val. I never asked you to come. Maybe I'm better off without you."));
    R.masksTalk = 0;
    await S.wait(1.2);
    await S.talk([
      ['V', L('עכשיו אני יודעת שזה לא אתה. הוא לא היה אומר משהו כל כך אכזרי.', "Now I know it's not you. He'd never say anything so cruel.")],
      ['V', L('או כל כך טיפשי.', 'Or that stupid.')],
    ]);
    R.masksTalk = 1;
    await S.say('echo', L('...לא אתה... לא אתה... לא אתה...', '...not you... not you... not you...'));
    R.masksTalk = 0;
    S.camFollow(3); S.setCutscene(false);
    g.realmCheckpoint = PT.whisper;
  });

  // ---- c4_echo: the boss
  await story.beat('c4_echo', () => echoFight(story, S, g, I, R));
  g.realmCheckpoint = PT.doorFront;

  // ---- c4_mural: the three keys, the shrine, Medusa on the wall
  await story.beat('c4_mural', async () => {
    S.objective(L('פתחי את הדלת בשלושת המפתחות', 'Open the door with the three keys'));
    I.mark = g.markTarget = PT.doorFront;
    await S.interact({ x: 0, z: -158.2 }, L('להכניס את שלושת המפתחות', 'Set the three keys in the door'), 2.8, 3);
    I.mark = g.markTarget = null; S.objective(null);
    S.setCutscene(true);
    const dy = W.ground(0, -158);
    S.face(p, PT.door); S.camTo(V3(5, dy + 4.5, -150), V3(0, dy + 2.4, -160.3), 1.5);
    for (const id of ['key_wind', 'key_tide', 'key_memory']) { g.hero.takeItem?.(id); R.keys++; S.sfx('glyph'); await S.wait(.6); }
    await S.say('none', L('שלושת המפתחות ננעלים במקומם. הדלת נאנחת ונפתחת.', 'The three keys lock into place. The door sighs open.'));
    R.doorOpen = true; S.sfx('door_stone', { open: true }); S.shake(.3); // the old sealed door grinds open
    await S.wait(1.4);
    await S.walk(p, { x: -2.2, z: -171 }, 3.2); // off to one side, so the inscription along the bottom stays in view
    S.face(p, PT.mural);
    const my = W.ground(0, -172);
    // v31 (Roy: the camera went in through the doorway, which felt like a bug): it rises over the facade instead and looks
    // down past its pediment onto her and the whole carved wall, staying on the near side of the doorway all the way
    S.camTo(V3(.6, my + 8.6, -153.6), V3(0, my - .6, -177.6), 1.1);
    await S.wait(.8);
    await S.talk([
      ['none', L('בקיר חרוט תבליט עתיק: שלוש אחיות עם שיער של נחשים. הגורגונות.', 'Carved into the wall, an old relief: three sisters with snakes for hair. The Gorgons.')],
      ['none', L('לא כמו בסיפורי השוק. מדוזה עומדת מלפנים, ידיה פרושות, ומגוננת על אחיותיה מפני חניתות.', 'Not as the markets tell it. Medusa stands in front, arms spread, shielding her sisters from spears.')],
      ['V', L('היא לא תוקפת אותם. היא... מגינה עליהן.', "She's not attacking them. She's... protecting them.")],
      ['none', L('מתחת לתבליט חרוטה כתובת:', 'Beneath the relief, an inscription is cut:')],
      ['none', L('״העולם זוכר את המבט שהפך אותו לאבן, אך שכח את היד שהחזיקה את השער.״', '"The world remembers the gaze that turned it to stone, but forgot the hand that held the gate."')],
      ['V', L('איזה שער?', 'What gate?')],
      ['V', L('כל החיים שמעתי שהיא מפלצת. אף סיפור לא סיפר מה היא עשתה קודם.', 'All my life I heard she was a monster. No story said what she did before.')],
      ['V', L('טוב, מדוזה. בואי נשמע את הצד שלך.', "All right, Medusa. Let's hear your side.")],
    ]);
    S.camFollow(3); S.setCutscene(false);
  });

  // ---- c4_end: out of the storm, and the road to the Last Island
  await story.beat('c4_end', async () => {
    S.setCutscene(true);
    await g.fade(1, 1.4);
    await I.leave(G, { dark: true });
    const sky = W.sky; sky.hour = 6.2; sky.frozen = false;
    if (g.weather) { g.weather.force = null; g.weather.want = 0; g.weather.k = 0; g.weather.t = 240; } // and no shower to spoil the first clear dawn
    S.setCutscene(true);
    const gy = W.ground(G.x, G.z), fx = Math.sin(G.face), fz = Math.cos(G.face);
    await g.teleport(G.x + fx, G.z + fz); p.facing = G.face; // the same spot at the water's edge, now at dawn
    S.camTo(V3(G.x - fx * 3.4 + fz * 1.6, gy + 2.6, G.z - fz * 3.4 - fx * 1.6), V3(G.x + fx * 30, gy - .4, G.z + fz * 30), 2); // the horizon above the dialog
    await g.fade(0, 1.6);
    await S0.wait(1.4); // (round 30: the calm dawn is there to see)
    await S0.say('V', L('האי האחרון. דרומה, בסירה. מדוזה, אני באה.', 'The Last Island. South, by boat. Medusa, here I come.'));
    S0.card(L('המשך יבוא', 'To be continued'), L('פרק 5: גן הפסלים', 'Chapter 5: The Garden of Statues'));
    await S0.wait(4.5);
    S0.camFollow(3); S0.setCutscene(false);
    // (round 23, Roy: the black dragon set is no gift any more; the smiths sell it from level 60, shops.js)
    S0.toast(L('מדוזה מחכה ב<b>אי האחרון</b>, דרומה בסירה. ההמשך בעדכון הבא; עד אז, העולם שלך.', 'Medusa waits on <b>The Last Island</b>, south by boat. More in the next update; till then, the world is yours.'), 12000);
  });
  story.setGoal(GO, GO.name, 4, L('הפרק הבא יגיע בעדכון הקרוב', 'This chapter drops in the next update'));
}

// the overworld scene that opens the chapter: grass and flowers, then night, the moon between two clouds, the storm
async function shoreScene(story, S, g, I, G) {
  const W = g.world, p = g.player, sky = W.sky;
  S.objective(null);
  S.setCutscene(true);
  if (Math.hypot(p.pos.x - G.x, p.pos.z - G.z) > 3) { await g.fade(1, .6); await g.teleport(G.x - Math.sin(G.face) * 2, G.z - Math.cos(G.face) * 2); await g.fade(0, .8); }
  p.facing = G.face + .5;
  const gy = W.ground(G.x, G.z), fx = Math.sin(G.face), fz = Math.cos(G.face);
  // the cameras stand on the sea side of her: inland there are ruins, trees and the gate in the way
  S.camTo(V3(G.x + fx * 6 + fz * 4, gy + 3.2, G.z + fz * 6 - fx * 4), V3(p.pos.x, gy + 1.2, p.pos.z), 1.5);
  S.card(ACT, L('פרק 4: האי שאין ממנו חזרה', 'Chapter 4: The Island of No Return'));
  await S.wait(3.2);
  await S.say('V', L('זה האי שאף אחד לא חוזר ממנו? יש פה דשא ופרחים.', "This is the island nobody returns from? There's grass and flowers."));
  await g.fade(1, 1.2);
  sky.hour = 22.6; sky.frozen = true;
  if (g.weather) { g.weather.force = true; g.weather.want = 1; g.weather.k = .8; }
  await g.teleport(G.x + fx, G.z + fz); p.facing = G.face; // at the water's edge, in the dark
  const V = I.vision(G); let tt = 0;
  const u = { fn: (dt) => { tt += dt; V.tick(dt, tt); return !u.done; } }; g.updaters.push(u);
  S.camTo(V3(G.x - fx * 3.4 + fz * 1.2, gy + 2.3, G.z - fz * 3.4 - fx * 1.2), V3(G.x + fx * 40, gy + 5.8, G.z + fz * 40), 3);
  await g.fade(0, 1.4);
  await S.wait(.6); // (round 30: the moon is there to see)
  for (let k = 0; k <= 1; k += .025) { V.set(k); await S.wait(.04); }
  S.sfx('lightning'); g.flash(.7, '#dfe8ff'); S.shake(.3); V.island = 1;
  setTimeout(() => audio.sfxPlay('rumble', { vol: .9 }), 700);
  await S.wait(1.2);
  await S.say('V', L('רגע... יש שם עוד אי. בתוך הסערה.', "Wait... there's another island out there. Inside the storm."));
  await S.say('none', L('האגדות אומרות שהאי האמיתי נגלה רק כשהירח בין שני עננים: שם שבר פוסידון את הקלשון.', 'Legend says the true island appears only with the moon between two clouds: where Poseidon broke his trident.'));
  await S.say('V', L('והאי שאני עומדת עליו הוא רק הצל שלו.', "And the island I'm standing on is only its shadow."));
  S.sfx('thread');
  S.camTo(V3(G.x - fx * 6 + fz * 2.5, gy + 3.2, G.z - fz * 6 - fx * 2.5), V3(G.x + fx * 40, 1, G.z + fz * 40), 1.8); // out over the water to it
  await S.wait(2.4);
  await S.say('V', L('אף אחד לא חוזר משם? אני אחזור.', 'Nobody comes back from there? I will.'));
  // round 23 (Roy): a small boat lies on the sand; she pushes it out and rows into the storm, and the crossing is cut
  const b = I.boat();
  if (b && g.vehicles?.board) {
    if (p.boat) g.vehicles.leaveBoat(true, { x: p.pos.x, z: p.pos.z });
    const h = b.home; b.pos.set(h.x, 0, h.z); b.heading = h.heading; b.spd = 0; b.beached = true; b.pos.y = g.vehicles.boatY(b); g.vehicles.showBoat(b, true); if (b.model) g.vehicles.placeBoat(b);
    const bf = Math.sin(b.heading), bz = Math.cos(b.heading), sideA = b.heading + Math.PI / 2;
    const stern = { x: b.pos.x - bf * 3.1, z: b.pos.z - bz * 3.1 }, by = W.ground(stern.x, stern.z);
    const cs = off(off(b.pos, sideA, -7.5), b.heading + Math.PI, 7); // from up the beach and to the side: the boat, her, and the sea beyond
    const csy = Math.max(W.ground(cs.x, cs.z), by) + 4.6, mid = off(b.pos, b.heading + Math.PI, 1.5);
    S.camTo(V3(cs.x, csy, cs.z), V3(mid.x, by + .4, mid.z), 1.6); g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true; // (a cut, not a swoop in from the sea)
    await S.wait(1.2); // (round 30: the boat is there to see)
    await S.walk(p, stern, 2.4); S.face(p, b.pos);
    S.sfx('splash');
    await S.wait(.5);
    g.vehicles.board(b);
    await S.wait(.9);
    // out through the shallows, slowly, toward the island in the storm
    let t = 0, live = true; const from = { x: b.pos.x, z: b.pos.z };
    g.updaters.push({ fn: (dt) => { if (!live || p.boat !== b) return false; t += dt; const k = Math.min(1, t / 6), d = 14 * k * k * (3 - 2 * k); b.pos.x = from.x + bf * d; b.pos.z = from.z + bz * d; b.spd = 0; if (Math.random() < dt * 3) S.fx(V3(b.pos.x - bf * 2.4, W.waterLevel?.(b.pos.x, b.pos.z) ?? 0, b.pos.z - bz * 2.4), 3, { colors: ['#ffffff', '#cfe0ea'], speed: .7, life: .6, gravity: 2, size: .08 }); return true; } });
    S.camTo(V3(cs.x, csy + .8, cs.z), V3(from.x + bf * 10, by, from.z + bz * 10), .8);
    await S.wait(3.2); // (round 30: shown, not narrated)
    await g.fade(1, 1.4);
    live = false; g.vehicles.leaveBoat(true, { x: p.pos.x, z: p.pos.z });
    b.pos.set(h.x, 0, h.z); b.heading = h.heading; b.beached = true; b.pos.y = g.vehicles.boatY(b); if (b.model) g.vehicles.placeBoat(b); // (and it waits on this beach for her return)
  } else { S.walk(p, off(G, G.face, 3.5), 2.2); await S.wait(1.4); }
  await I.enter('beach', { slow: true, dark: true, quiet: !!b });
  u.done = true; V.kill();
  S.setCutscene(true);
  S.camFollow(6);
  await g.fade(0, 1.6);
  g.ui.discover(L('האי שאין ממנו חזרה', 'The Island of No Return'), L('האי האמיתי, בתוך הסערה', 'The true island, inside the storm'));
  await S.say('V', L('...זה כבר לא החוף שעמדתי עליו.', "...This isn't the beach I was standing on."));
  S.setCutscene(false);
}

// Echo's chamber: the slabs close behind her, Echo gathers out of the mist, and every retry starts clean (as Kampe's)
async function echoFight(story, S, g, I, R) {
  const W = g.world, p = g.player, PT = R.points;
  R.arenaLocked = false; g.realmCheckpoint = PT.whisper;
  S.objective(L('היכנסי לחדר שבלב המערה', 'Go into the chamber at the heart of the cave'));
  I.mark = g.markTarget = PT.arena;
  await S.until(() => p.pos.z < -133 && !p.dead);
  I.mark = g.markTarget = null;
  S.objective(null);
  S.setCutscene(true); S.music(null);
  R.arenaLocked = true; S.sfx('door_bars', { open: false }); S.shake(.4); // the way out is barred
  if (p.pos.z > -134) await S.walk(p, PT.inside, 3);
  const spawn = () => { const b = g.spawnEnemy('isleEcho', PT.echo.x, PT.echo.z, { story: true, level: chapterFoe(3, 2), night: false, facing: 0, frozen: true, aggroBonus: 60, center: PT.arena, arenaR: 13 }); b.holdDeath = true; return b; };
  let boss = spawn();
  g.speakers.echo = boss.rig;
  const ay = W.ground(PT.arena.x, PT.arena.z);
  S.camTo(V3(8, ay + 6.5, -133), V3(0, ay + 3, -149), 1.2);
  boss.rig.root.visible = false;
  await S.wait(.6);
  for (let i = 0; i < 6; i++) { S.fx(V3(PT.echo.x + (Math.random() - .5) * 4, ay + 1 + Math.random() * 3, PT.echo.z + (Math.random() - .5) * 4), 10, { colors: ['#9fd8d0', '#c6cdc8', '#ffffff'], speed: 1.5, life: .9, gravity: 1 }); await S.wait(.12); }
  boss.rig.root.visible = true; S.sfx('glyph'); S.flash(.2, '#bffff4');
  S.face(p, PT.echo);
  boss.st.act = 'call'; await S.wait(1.1); boss.st.act = 'idle';
  await S.talk([
    ['echo', L('...טיפשי... טיפשי...', '...stupid... stupid...')],
    ['V', L('את אכו. הנימפה שהרה קיללה לחזור רק על מה שאחרים אומרים.', "You're Echo. The nymph Hera cursed to repeat only what others say.")],
    ['echo', L('״מה אם הוא כבר איננו? מה אם אני מאחרת?״', '"What if he\'s already gone? What if I\'m too late?"')],
    ['V', L('את לא חוזרת על מה שאני אומרת. את חוזרת על מה שאני חושבת.', "You're not repeating what I say. You're repeating what I think.")],
    ['echo', L('המלך שאין לו שם נתן לי קול משלי. כל מה שביקש: שאשמור על הדלת.', 'The king with no name gave me my own voice. All he asked was that I guard the door.')],
    ['echo', L('״אני כל כך עייפה. אני כל כך מפחדת.״', '"I\'m so tired. I\'m so scared."')],
    ['V', L('צאי לי מהראש.', 'Get out of my head.')],
  ]);
  S.camFollow(3);
  S.setCutscene(false);
  S.toast(L('<b>אכו</b> מכה במקום שבו עמדת. אל תעצרי.', '<b>Echo</b> strikes where you just stood. Keep moving.'), 7000);
  let told = false;
  g.onBossSummon = () => { if (told) return; told = true; S.toast(L('כל עוד ההדים שלה חיים, אכו <b>שומרת מרחק</b>. השתיקי אותם.', 'While her echoes live, Echo <b>keeps her distance</b>. Silence them.'), 6500); };
  g.onBossPhase = () => S.toast(L('<b>אכו:</b> בואו, כולכם! תגידו לה מה היא חושבת!', "<b>Echo:</b> Come, all of you! Tell her what she's thinking!"), 4500);
  g.respawned = false;
  for (;;) {
    g.storyFight = true; boss.frozen = false; S.music('boss');
    await S.until(() => boss.dead || p.dead);
    if (boss.dead) break;
    await S.until(() => g.respawned && !p.dead);
    g.respawned = false;
    for (const e of g.enemies) { try { e.dispose(); } catch (err) { console.warn('echo retry', err); e.dead = true; e.rig?.root?.removeFromParent(); } }
    g.enemies = []; g.proj?.clear?.(); g.markTarget = null;
    R.arenaLocked = true;
    await g.teleport(PT.inside.x, PT.inside.z); p.facing = Math.PI;
    S.setCutscene(false); S.camFollow(3);
    boss = spawn(); g.speakers.echo = boss.rig;
    await S.wait(1);
  }
  if (p.dead) { await S.until(() => g.respawned && !p.dead); g.respawned = false; }
  g.storyFight = false; g.onBossSummon = null; g.onBossPhase = null;
  story.done.add('c4_echo');
  S.setCutscene(true);
  const kp = { x: boss.pos.x, z: boss.pos.z };
  S.face(p, kp);
  S.camTo(V3(kp.x + 6, ay + 4.5, kp.z + 8), V3(kp.x, ay + 1.8, kp.z), 1.5);
  await S.talk([
    ['echo', L('...שקט. סוף סוף שקט.', '...Quiet. Finally, quiet.')],
    ['echo', L('יודעת מה אמרתי ראשון בקול שלי, אחרי אלף שנה? ״כן, אדוני.״', "You know the first thing I said in my own voice, after a thousand years? 'Yes, my lord.'")],
    ['V', L('מי הוא, אכו? המלך הזה.', 'Who is he, Echo? This king.')],
    ['echo', L('הוא כל מי שנשכח. והוא לא ישכח אותך.', "He's everyone who was ever forgotten. And he won't forget you.")],
    ['echo', L('קחי. הזיכרון היה שלך.', 'Take it. The memory was always yours.')],
  ]);
  S.give('key_memory'); S.sfx('item');
  await S.say('echo', L('תודה.', 'Thank you.'));
  boss.holdDeath = false;
  await S.until(() => boss.done);
  S.music('hope');
  await S.wait(.5);
  await S.say('V', L('...תנוחי, אכו.', '...Rest, Echo.'));
  S.give('potion_hp', 3); S.give('potion_mp', 2);
  R.arenaLocked = false;
  S.camFollow(3);
  S.setCutscene(false);
  g.musicAuto = true;
}
