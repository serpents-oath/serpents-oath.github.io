// v31b (Roy 25.10: home screen option 2, "Night Harbour", but at the hour the computer's clock says): the seascape behind the
// home screen. A 640x360 pixel canvas shown at 2x: the sky, the sun or the moon, stars, clouds, far isles with a temple, the
// swell with the light's road on it, the serpent's coils breaking the water far out, the cliff V stands on (V herself is the
// game's own model, lit by the same light: renderV). No lighthouse (Roy: there were none back then).
// The light is the game's own day (sky.js skyAt: the same keyframes as the world's sky): night at night, dawn, morning, noon,
// sunset, dusk, with the sun or the moon where the game would put them at that hour.
// Every moving thing runs on one 120 s cycle (each motion a whole number of turns of it), so the scene loops without a seam.
import * as THREE from './three.module.min.js';
import { skyAt } from './sky.js';
import { createRenderer } from './render.js';
import { makeV, animateRig } from './models.js';
import { releaseRig } from './rigbatch.js';

export const SCENE_W = 640, SCENE_H = 360, LOOP = 120;
const HOR = 196, TAU = Math.PI * 2;
const c3 = (c) => [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const rgb = (a, al = 1) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;
const lum = (a) => (a[0] * .3 + a[1] * .55 + a[2] * .15) / 255;

// the palette of one hour: the game's sky, turned into the scene's colours
export function paletteAt(hour) {
  const S = skyAt(hour);
  const zen = c3(S.zenith), hor = c3(S.horizon), glow = c3(S.glow), sunC = c3(S.sunC), moonC = c3(S.moonC), sun = c3(S.sun), sky = c3(S.sky);
  const n = S.night, day = 1 - n;
  // the sea: the sky's own colours, deeper; darker toward the shore
  const seaTop = mix(mul(mix(hor, zen, .45), .62 + day * .3), mul(zen, .55), n * .5), seaLow = mul(mix(zen, [10, 14, 40], .35 + n * .3), .45 + day * .3);
  const isleFar = mix(mul(mix(hor, zen, .3), .78), mul(zen, .9), n * .4), isleNear = mul(isleFar, .8);
  const cliff = mul(mix(zen, [12, 10, 26], .6), .32 + day * .2), lip = mix(cliff, n > .5 ? moonC : mix(sun, glow, S.glowK), .35 + day * .2);
  return { S, zen, hor, glow, glowK: S.glowK, sunC, moonC, light: sun, sky, night: n, seaTop, seaLow, isleFar, isleNear, cliff, lip,
    cloud: mix(mix(hor, [255, 255, 255], .5 * (1 - n * .85)), glow, S.glowK * .45), serpent: mul(seaLow, .45), dark: lum(hor) < .45 };
}

// where a disc stands on the screen (p: 0 rising .. 1 setting): it crosses the open sea from the right to the left, rising
// behind the cliff and setting just clear of the rail, so dawn and dusk both show
// (a flattened arc: up quickly out of the sea, then along under the name and above V's head, never behind either)
// V on the cliff, in scene pixels (style.css .val: right 232px, 240x320, bottom 118px of the 1280x720 stage, at 2x): her head
export const V_AT = [464, 152];
// the light that is up at hour h, where the scene draws it: the sun by day, the moon by night, at dawn and dusk the brighter
// of the two that is above the sea. null when neither shows (the moon down on a dark night)
export function lightAt(P) {
  const S = P.S, [sx, sy] = discAt(S.sunP, 130), [mx, my] = discAt(S.moonP, 124);
  const sun = S.sunK > .08 && sy < HOR + 14 ? S.sunK : 0, moon = S.moonK > .08 && my < HOR + 12 ? S.moonK * .9 : 0;
  if (!sun && !moon) return null;
  return sun >= moon ? { which: 'sun', x: sx, y: sy } : { which: 'moon', x: mx, y: my };
}
const discAt = (p, top) => { const q = Math.min(1.08, Math.max(-.08, p)); return [610 - q * 320, HOR + 8 - Math.min(1, Math.sin(Math.min(1, Math.max(0, q)) * Math.PI) * 1.8) * top]; };

// Roy 27.11 ("on the entry page there are blue areas at the sides; widen the landscape a bit to the sides"): pad, scene px
// added on each side (even, at most SIDE_MAX: a 32:9 window), for a window wider than 16:9 (home.js). The 640 x 360 picture
// keeps its place and every pixel it had with pad 0; the sides carry the sky, the sea, more far isles and V's cliff on.
export const SIDE_MAX = 336;
export function createScene(canvas, { hour, pad = 0 } = {}) {
  const x = canvas.getContext('2d'); canvas.width = SCENE_W; canvas.height = SCENE_H;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({ length: 150 }, () => [rnd() * SCENE_W, rnd() * (HOR - 30), rnd(), 1 + Math.floor(rnd() * 3)]);
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: rnd() * SCENE_W, y: 20 + rnd() * 110, w: 40 + rnd() * 70, h: 4 + Math.floor(rnd() * 4), sp: 1 + (i % 2) })); // sp: whole widths per cycle
  // the sides' own stars and clouds (their own dice, so the middle's stay as they were)
  let sideSeed = 31; const rs = () => (sideSeed = (sideSeed * 16807) % 2147483647) / 2147483647;
  const sideStars = Array.from({ length: 160 }, (_, i) => [i % 2 ? SCENE_W + rs() * SIDE_MAX : -rs() * SIDE_MAX, rs() * (HOR - 30), rs(), 1 + Math.floor(rs() * 3)]);
  const sideClouds = Array.from({ length: 4 }, (_, i) => ({ x: rs() * (SCENE_W + 2 * SIDE_MAX), y: 20 + rs() * 110, w: 40 + rs() * 70, h: 4 + Math.floor(rs() * 4), sp: 1 + (i % 2) }));
  let P = paletteAt(hour ?? 22), L = 0, WD = SCENE_W; // L: the canvas' left edge in scene x (-pad), WD: its width
  const setPad = (p) => { p = Math.max(0, Math.min(SIDE_MAX, Math.round(p / 2) * 2)); if (-p === L && canvas.width === SCENE_W + 2 * p) return p; L = -p; WD = SCENE_W + 2 * p; canvas.width = WD; canvas.height = SCENE_H; return p; };
  setPad(pad);
  const band = (y0, y1, a, b, n, dither = true) => {
    for (let i = 0; i < n; i++) { x.fillStyle = rgb(mix(a, b, i / (n - 1))); const ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n; x.fillRect(L, Math.floor(ya), WD, Math.ceil(yb - ya)); }
    if (dither) for (let i = 1; i < n; i++) { const y = Math.floor(y0 + (y1 - y0) * i / n); x.fillStyle = rgb(mix(a, b, i / (n - 1))); for (let k = L; k < WD + L; k += 2) x.fillRect(k + (y & 1), y - 1, 1, 1); }
  };
  const isle = (x0, y, w, h) => { x.beginPath(); x.moveTo(x0, y); for (let i = 0; i <= 12; i++) { const u = i / 12; x.lineTo(x0 + u * w, y - Math.sin(u * Math.PI) * h * (.75 + .25 * Math.sin(u * 9 + x0))); } x.lineTo(x0 + w, y); x.fill(); };

  function draw(t) {
    const u = ((t % LOOP) + LOOP) % LOOP / LOOP, w = u * TAU; // w: one turn per cycle; every motion is sin(k*w) with a whole k
    const S = P.S;
    x.setTransform(1, 0, 0, 1, -L, 0); // (the 640 x 360 picture at its place; the sides at x < 0 and x >= 640)
    // sky: zenith down to the haze, the glow banked on the sun's side at dawn and dusk
    band(0, HOR, P.zen, P.hor, 10);
    const [sx, sy] = discAt(S.sunP, 130), [mx, my] = discAt(S.moonP, 124);
    if (P.glowK > .05) {
      const gx = S.sunP < .5 ? 600 : 40, g = x.createRadialGradient(gx, HOR, 4, gx, HOR, 300);
      g.addColorStop(0, rgb(P.glow, .55 * P.glowK)); g.addColorStop(.5, rgb(P.glow, .18 * P.glowK)); g.addColorStop(1, rgb(P.glow, 0));
      x.fillStyle = g; x.fillRect(L, 0, WD, HOR);
    }
    // stars
    if (S.stars > .02) for (const [qx, qy, s, k] of L ? stars.concat(sideStars) : stars) {
      if (Math.sin(w * k * 7 + s * 40) < .2 - s * .5) continue;
      x.fillStyle = s > .85 ? `rgba(255,246,216,${S.stars})` : `rgba(154,166,232,${S.stars * .9})`; x.fillRect(qx | 0, qy | 0, 1, 1);
      if (s > .96) { x.fillRect((qx | 0) - 1, qy | 0, 3, 1); x.fillRect(qx | 0, (qy | 0) - 1, 1, 3); }
    }
    // the moon (by day a pale ghost of it, as in the game), the sun
    if (S.moonK > .08 && my < HOR + 12) {
      for (const [r, a] of [[26, .06], [20, .08], [15, .1]]) { x.fillStyle = `rgba(170,180,250,${a * S.moonK})`; x.beginPath(); x.arc(mx, my, r, 0, 7); x.fill(); }
      x.fillStyle = `rgba(244,236,210,${Math.min(1, S.moonK * 1.2)})`; x.beginPath(); x.arc(mx, my, 11, 0, 7); x.fill();
      x.fillStyle = `rgba(200,192,166,${S.moonK})`; x.fillRect(mx - 4, my - 3, 3, 2); x.fillRect(mx + 3, my + 3, 2, 2); x.fillRect(mx - 1, my + 5, 2, 1);
    }
    if (S.sunK > .08 && sy < HOR + 14) {
      for (const [r, a] of [[34, .1], [25, .16], [18, .3]]) { x.fillStyle = rgb(mix(P.sunC, [255, 214, 120], .35), a * S.sunK); x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fill(); }
      x.fillStyle = rgb(mix(P.sunC, [255, 236, 170], .3), S.sunK); x.beginPath(); x.arc(sx, sy, 12, 0, 7); x.fill();
    }
    // clouds drifting right to left, each a whole number of widths per cycle (they come round to where they began)
    const ca = .25 + (1 - P.night) * .45;
    for (const c of L ? clouds.concat(sideClouds) : clouds) {
      const span = WD + c.w, cx = ((c.x - u * span * c.sp) % span + span) % span - c.w + L; // (a whole span per turn: where it began)
      x.fillStyle = rgb(P.cloud, ca); x.fillRect(cx | 0, c.y | 0, c.w | 0, c.h); x.fillRect((cx + c.w * .2) | 0, (c.y - 2) | 0, (c.w * .45) | 0, 2);
      x.fillStyle = rgb(mix(P.cloud, P.zen, .4), ca * .8); x.fillRect((cx + 3) | 0, (c.y + c.h) | 0, (c.w - 6) | 0, 1);
    }
    // far isles and the temple on one of them
    x.fillStyle = rgb(P.isleFar); isle(40, HOR, 150, 18); isle(250, HOR, 90, 10); isle(560, HOR, 120, 22);
    if (L) { isle(-300, HOR, 130, 14); isle(-150, HOR, 70, 8); isle(690, HOR, 110, 16); isle(850, HOR, 150, 12); } // (the sides' far isles)
    x.fillStyle = rgb(P.isleNear); isle(-10, HOR, 120, 30);
    x.fillStyle = rgb(mix(P.isleFar, P.hor, .18)); x.fillRect(80, HOR - 26, 30, 3); for (let i = 0; i < 5; i++) x.fillRect(82 + i * 6, HOR - 23, 2, 9);
    x.beginPath(); x.moveTo(78, HOR - 26); x.lineTo(95, HOR - 33); x.lineTo(112, HOR - 26); x.fill();
    // sea
    band(HOR, SCENE_H, P.seaTop, P.seaLow, 8);
    const lightX = S.sunK > .1 && sy < HOR ? sx : S.moonK > .1 && my < HOR ? mx : null, lightC = lightX === sx ? mix(P.sunC, [255, 255, 255], .3) : [250, 240, 210];
    const crest = mix(P.seaTop, [255, 255, 255], .25 + (1 - P.night) * .2);
    for (let y = HOR + 2; y < SCENE_H; y += 3) {
      const k = (y - HOR) / (SCENE_H - HOR), len = 3 + k * 18, gap = 14 + k * 30;
      for (let qx = -40 - Math.ceil(-L / gap) * gap; qx < WD + L + 40; qx += gap) {
        const ox = qx + Math.sin(w * 15 + y * .3) * 6 * (1 + k) + (y * 37) % gap;
        const lit = lightX != null && Math.abs(ox - lightX) < 30 + k * 60;
        if (((qx + y + Math.floor(u * 720)) % 5) >= 3) continue;
        x.fillStyle = lit ? rgb(lightC, .25 + .5 * (1 - k)) : rgb(crest, .1 + .16 * k); x.fillRect(ox | 0, y, len | 0, 1);
      }
    }
    // the light's road on the water
    if (lightX != null) for (let y = HOR + 1; y < SCENE_H; y += 2) {
      const k = (y - HOR) / (SCENE_H - HOR), ww = 4 + k * 40, j = Math.sin(w * 38 + y * .7) * (2 + k * 8);
      if (((y + Math.floor(u * 1200)) % 4) === 0) continue;
      x.fillStyle = rgb(lightC, .32 - k * .2); x.fillRect((lightX - ww / 2 + j) | 0, y, (ww * (.4 + .3 * Math.sin(y + w * 19))) | 0, 1);
    }
    serpent(w);
    // the cliff in the foreground (right), where V stands, and its lit lip
    x.fillStyle = rgb(P.cliff); x.beginPath(); x.moveTo(370, SCENE_H); x.lineTo(392, 300); x.lineTo(410, 294); x.lineTo(470, 286); x.lineTo(540, 288); x.lineTo(590, 296); x.lineTo(640, 290);
    if (L) { for (const [a1, b1] of CLIFF_ON) x.lineTo(a1, b1); x.lineTo(SIDE_MAX + SCENE_W, SCENE_H); } // (her cliff runs on to the right)
    x.lineTo(640, SCENE_H); x.fill();
    x.fillStyle = rgb(P.lip); x.fillRect(392, 299, 18, 1); x.fillRect(410, 294, 60, 1); x.fillRect(470, 286, 70, 1); x.fillRect(540, 288, 50, 1); x.fillRect(590, 295, 50, 1);
    if (L) for (let i = 0; i < CLIFF_ON.length - 1; i++) { const [a1, b1] = CLIFF_ON[i], [a2, b2] = CLIFF_ON[i + 1]; x.fillRect(a1, Math.max(b1, b2), a2 - a1, 1); }
    x.fillStyle = rgb(mul(P.cliff, .7)); for (const [a1, b1, w1, h1] of [[404, 300, 30, 8], [470, 290, 40, 12], [530, 292, 36, 6], [600, 299, 28, 10], [430, 318, 22, 6], [500, 312, 50, 4]]) x.fillRect(a1, b1, w1, h1);
    x.fillStyle = rgb(mix(P.cliff, P.lip, .5)); for (const [a1, b1, w1] of [[404, 300, 30], [470, 290, 40], [530, 292, 36], [600, 299, 28]]) x.fillRect(a1, b1, w1, 1);
    if (L) { x.fillStyle = rgb(mul(P.cliff, .7)); for (const [a1, b1, w1, h1] of [[668, 292, 34, 9], [742, 296, 28, 7], [812, 288, 44, 10], [890, 294, 30, 8], [700, 318, 40, 5], [850, 312, 36, 6]]) x.fillRect(a1, b1, w1, h1); }
    // spray at the cliff's foot
    for (let i = 0; i < 18; i++) { const qx = 380 + (i * 13) % 60, qy = 330 + Math.sin(w * 36 + i) * 6; if (Math.sin(w * 24 + i * 1.3) > .4) { x.fillStyle = rgb(mix(crest, [255, 255, 255], .4), .55); x.fillRect(qx, qy | 0, 1, 1); } }
  }
  function serpent(w) {
    const base = HOR + 22, rise = Math.sin(w * 5) * 1.5, sil = rgb(P.serpent), shine = rgb(mix(P.seaTop, [220, 230, 255], .35), .45);
    for (const [cx, r] of [[318, 10], [348, 13], [380, 9]]) { x.fillStyle = sil; x.beginPath(); x.arc(cx, base + rise, r, Math.PI, 0); x.fill(); x.fillStyle = shine; x.fillRect(cx - r + 2, (base + rise - r + 2) | 0, 3, 1); }
    x.fillStyle = sil; x.beginPath(); x.moveTo(284, base + rise); x.quadraticCurveTo(276, base - 44 + rise, 292, base - 54 + rise); x.lineTo(308, base - 51 + rise); x.lineTo(297, base - 44 + rise); x.quadraticCurveTo(292, base - 14 + rise, 298, base + rise); x.fill();
    x.fillStyle = shine; x.fillRect(285, (base - 30 + rise) | 0, 1, 14); x.fillRect(292, (base - 54 + rise) | 0, 8, 1);
    x.fillStyle = '#34d1bf'; x.fillRect(297, (base - 51 + rise) | 0, 2, 1);
    x.fillStyle = shine; for (const cx of [290, 318, 348, 380]) { const ww = 18 + Math.sin(w * 30 + cx) * 3; x.fillRect((cx - ww / 2) | 0, base + 1, ww | 0, 1); }
  }
  return { draw, setHour: (h) => { P = paletteAt(h); }, setPad, get pad() { return -L; }, get palette() { return P; } };
}
// the cliff's top beyond x 640 (the sides, pad > 0): low and broken, as at V's end of it
const CLIFF_ON = [[672, 286], [706, 291], [748, 284], [790, 289], [818, 282], [868, 287], [910, 283], [944, 288], [SCENE_W + SIDE_MAX, 285]];

// V on the cliff, seen from behind looking out to sea: the game's own model and pixel look (render.js), lit by the hour's light
// She turns to the light that is up (lightAt): the body toward its side, the head a little further and up toward its height.
// Seen from behind, so the turn is held to well short of a profile.
export function vFacing(P) {
  const L = lightAt(P); if (!L) return { yaw: Math.PI - .25, head: 0, tilt: 0, which: null };
  const dx = L.x - V_AT[0], up = Math.max(0, V_AT[1] - L.y);
  const a = Math.atan2(dx, 150); // the light's bearing from her, + to the right of the screen
  const body = Math.max(-.8, Math.min(.8, a * .9)), head = Math.max(-.45, Math.min(.45, (a - body) * .6 + a * .25));
  return { yaw: Math.PI + body, head, tilt: Math.min(.3, Math.atan2(up, 220) * .7), which: L.which };
}
export function renderV(P, w = 120, h = 160) {
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  let R = null;
  try {
    const scene = new THREE.Scene(), S = P.S;
    const hemi = new THREE.HemisphereLight(S.sky, S.ground, S.hemiI * 1.05); hemi.layers.enable(1); scene.add(hemi);
    const sun = new THREE.DirectionalLight(S.sun, S.sunI * .95); sun.position.set(-6, 10, 8); scene.add(sun);
    const rim = new THREE.DirectionalLight(P.night > .5 ? S.moonC : S.glow, .9 + S.glowK); rim.position.set(-6, 4, -6); scene.add(rim);
    const F = vFacing(P);
    const v = makeV(); scene.add(v.root); v.root.rotation.y = F.yaw; // her back to us, turned toward the sun or the moon
    for (let i = 0; i < 40; i++) { animateRig(v, 1 / 60, { moving: false }); v.head.rotation.y = F.head; v.head.rotation.x = -F.tilt; }
    const c = document.createElement('canvas');
    R = createRenderer(c, { fixed: [w, h], alpha: true, shadows: false, fov: 14, outlinePx: 1 });
    R.camera.position.set(0, 1.3, 9); R.camera.lookAt(0, .95, 0);
    R.render(scene);
    out.getContext('2d').drawImage(R.renderer.domElement, 0, 0, w, h);
    releaseRig(v.root); // (stutter2711: her picture is drawn; the rig batch lets her go, or it kept checking her every frame of play)
  } catch (e) { console.warn('home: V', e); }
  try { R?.renderer.dispose(); R?.renderer.forceContextLoss?.(); } catch { /* */ }
  return out;
}
