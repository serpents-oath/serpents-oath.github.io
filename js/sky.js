// Day and night: one game hour passes every 10.6 real seconds (round 15, Roy: a bit longer than 6; round 20: 15% slower
// again), a whole day in about 4.2 minutes.
// While a conversation or a cutscene plays the clock drops back to the old pace (`pace`, set by flow.js), so the light
// holds still behind the talk. Light, fog and water colours follow keyframes;
// the moon takes over the shadow light at night and a small pool of point lights wakes the nearest lamps.
// Round 74 (Roy): the moon is light and atmosphere only, never a disc on screen (skydome.js / nightsky.js draw none); the
// stars show only aboard the big ship at night (starK, fed by the ferry realm's sky.stars). The night's lighting (round 58)
// is unchanged.
import * as THREE from './three.module.min.js';
import { LOOK, GFX, onGfx } from './render.js';
import { makeSkyDome, SKY_U } from './skydome.js';

export const HOUR_SECONDS = 9 / .85;
// round 58 (Roy: "night half as long, day twice as long"): the clock's pace is not even any more. The hour on the dial, and
// every light keyframe, schedule, spawn and quest that keys off it, are exactly as before; only how fast the hour runs
// changes. Dusk and dawn (the night factor's own ramps, 18.8..20.2 and 4.8..6.2) keep the old pace so the light still
// turns smoothly; the day between them runs at half the old pace (twice the real time); the deep night runs about three
// times faster, so the whole night (dusk to the end of dawn, 11.4 game hours) takes half the real time it took.
// One cycle: 5.45 real minutes (was 4.24): day 4.45 min (was 2.2), night 1.0 min (was 2.0).
export const DAY_SEGS = (() => {
  const day = 12.6, night = 11.4, ramps = 2.8, core = night - ramps;
  const coreRate = core / (night / 2 - ramps); // game hours per real hour-unit in the deep night, so night's real time is halved
  return [[0, 4.8, coreRate], [4.8, 6.2, 1], [6.2, 18.8, .25], [18.8, 20.2, 1], [20.2, 24, coreRate]].map(([a, b, r]) => ({ a, b, r, sec: (b - a) * HOUR_SECONDS / r }));
})();
export const CYCLE_SECONDS = DAY_SEGS.reduce((n, g) => n + g.sec, 0);
// the in-game hour `sec` seconds into the cycle (any real number: wraps); no allocation
export function hourAtCycle(sec) {
  let s = ((sec % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  for (let i = 0; i < DAY_SEGS.length; i++) { const g = DAY_SEGS[i]; if (s < g.sec) return g.a + s * g.r / HOUR_SECONDS; s -= g.sec; }
  return 0;
}
// the hour after `sec` real seconds from hour h (the clock's pace, crossing segment edges exactly)
export function advanceHour(h, sec) {
  h = ((h % 24) + 24) % 24;
  for (let n = 0; n < 12 && sec > 1e-9; n++) {
    let g = DAY_SEGS[DAY_SEGS.length - 1];
    for (let i = 0; i < DAY_SEGS.length; i++) if (h < DAY_SEGS[i].b) { g = DAY_SEGS[i]; break; }
    const left = (g.b - h) * HOUR_SECONDS / g.r;
    if (sec < left) return h + sec * g.r / HOUR_SECONDS;
    sec -= left; h = g.b >= 24 ? 0 : g.b;
  }
  return h;
}
// (round 33: the day's bounce light from the ground leans a little violet, the world palette's shade, worldpal.js)
const K = [ // hour, sun colour, sun intensity, sky, ground, hemi intensity, fog/background
  // round 58 (Roy: the night should be lit): moonlight is cooler and stronger than before, the bounce from the ground bluer,
  // so the night stays readable and pretty (a blue wash, not a black one); shadows keep their pale-blue moon direction
  [0, '#9db6ff', 1.3, '#6a90ff', '#4a5a9a', 2.0, '#27386c'],
  [4.6, '#b0aaea', 1.2, '#7480d6', '#46486f', 1.7, '#323f72'],
  [5.8, '#d79aa8', .9, '#9a8ab8', '#42344a', 1.25, '#7a6a9a'],
  [6.8, '#ffc79a', 1.3, '#e2c4b8', '#4c4038', 1.05, '#e0c0a6'],
  [8.5, '#fff0d4', 1.6, '#cfe2fb', '#584a46', 1.18, '#acd2e8'],
  [12.5, '#fff7e4', 1.75, '#d8ecff', '#5c4e4a', 1.25, '#9ccae2'],
  [16.5, '#ffe4b8', 1.62, '#d4dcf0', '#5a4a48', 1.18, '#a6c6dc'],
  [18.6, '#ffa060', 1.3, '#e8b0a0', '#4c3440', 1.02, '#e6a07a'],
  [19.7, '#c47aa8', .9, '#8a6ab0', '#3a3358', 1.4, '#6a4a86'],
  [21, '#9db6ff', 1.3, '#6a90ff', '#4a5a9a', 2.0, '#27386c'],
  [24, '#9db6ff', 1.3, '#6a90ff', '#4a5a9a', 2.0, '#27386c'],
].map(([h, sc, si, sk, gr, hi, fg]) => ({ h, sc: new THREE.Color(sc), si, sk: new THREE.Color(sk), gr: new THREE.Color(gr), hi, fg: new THREE.Color(fg) }));

// round 33 (SKY): the dome's zenith, and the glow banked on the sun's side at dawn and dusk (colour, strength); the
// horizon is the haze above (the fog's colour), so the land and sea fading into it meet the sky without a seam
const KD = [
  [0, '#101c4a', '#34407a', .12], [4.6, '#172058', '#5a5ca6', .22], [5.8, '#36387a', '#ff9c8c', .78], [6.8, '#5a84c8', '#ffc884', .72],
  [8.5, '#5296d6', '#fff0cc', .26], [12.5, '#4a8fd8', '#fffaf0', .14], [16.5, '#5592d2', '#ffe6b4', .28], [18.6, '#5662b0', '#ff8a4a', .92],
  [19.7, '#2a2864', '#d65a8c', .66], [21, '#101c4a', '#34407a', .12], [24, '#101c4a', '#34407a', .12],
].map(([h, z, gl, gk]) => ({ h, z: new THREE.Color(z), gl: new THREE.Color(gl), gk }));
const SUN_HI = new THREE.Color('#fff4d8'), SUN_LO = new THREE.Color('#ffc060'), SUN_SET = new THREE.Color('#ff6a34'), MOON_C = new THREE.Color('#c4d2ff');
const WHITE = new THREE.Color(1, 1, 1), GREY = new THREE.Color();
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// where the sun (p 0..1 from rising to setting) or the moon stands in the sky the player sees: the light's own azimuth
// (east, through the south, to the west: the arc in apply), but low at the ends of its day, so it rises out of the sea
const visArc = (p, top, v) => { const az = -1.25 + p * 2.5, el = Math.sin(Math.min(1, Math.max(0, p)) * Math.PI) * top - .05;
  let hx = -Math.sin(az), hz = Math.cos(az) * .7 + .35; const l = Math.hypot(hx, hz); hx /= l; hz /= l;
  return v.set(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)); };
// v31b (Roy 25.10: the home screen follows the computer's clock "with the same times of day as the game"): the game's own
// day, read without a scene: the light and the sky at hour h from the same keyframes (K, KD), the night factor, and where the
// sun and the moon stand (p: 0 rising .. 1 setting, el: height, k: how much of the disc shows), as Sky.apply / applyDome do.
// Colours come back as THREE.Color (no LOOK / rain / realm adjustments: the open sky on a fair day).
export function skyAt(h) {
  h = ((h % 24) + 24) % 24;
  const seg = (T) => { let a = T[0], b = T[1]; for (let i = 0; i < T.length - 1; i++) if (h >= T[i].h && h < T[i + 1].h) { a = T[i]; b = T[i + 1]; break; } const t = (h - a.h) / (b.h - a.h || 1); return [a, b, t * t * (3 - 2 * t)]; };
  const [a, b, s] = seg(K), [c, d, u] = seg(KD);
  const night = h >= 20.2 || h < 4.8 ? 1 : h >= 18.8 ? (h - 18.8) / 1.4 : h < 6.2 ? 1 - (h - 4.8) / 1.4 : 0;
  const sp = (h - 5.65) / 14.05, mp = ((h + 24 - 19.3) % 24) / 11;
  const sunV = visArc(sp, 1.02, new THREE.Vector3()), moonV = visArc(mp <= 1 ? mp : -1, .66, new THREE.Vector3());
  const se = sunV.y, me = moonV.y;
  return {
    hour: h, night,
    sun: a.sc.clone().lerp(b.sc, s), sunI: a.si + (b.si - a.si) * s, sky: a.sk.clone().lerp(b.sk, s), ground: a.gr.clone().lerp(b.gr, s), hemiI: a.hi + (b.hi - a.hi) * s,
    horizon: a.fg.clone().lerp(b.fg, s), zenith: c.z.clone().lerp(d.z, u), glow: c.gl.clone().lerp(d.gl, u), glowK: c.gk + (d.gk - c.gk) * u,
    sunP: sp, sunEl: se, sunK: sstep(-.06, .03, se), sunC: SUN_SET.clone().lerp(SUN_LO, sstep(0, .14, se)).lerp(SUN_HI, sstep(.14, .5, se)),
    moonP: mp, moonEl: me, moonK: sstep(-.06, .03, me) * (.4 + .6 * night), moonC: MOON_C.clone(), stars: night * night,
  };
}
const LAMPS = 6, _c = new THREE.Color(), _hsl = {}, _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _f = new THREE.Vector3();
export class Sky {
  constructor(scene, opts = {}) {
    this.scene = scene; this.hour = opts.hour ?? 9; this.speed = 1 / HOUR_SECONDS; this.frozen = false;
    this.hemi = new THREE.HemisphereLight('#cfe4ff', '#5a4a3a', 1.2); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff0d0', 1.7); this.sun.castShadow = true;
    const sm = () => LOOK.shadow || GFX.shadow || 2048; // the quality tier's map (render.js GFX)
    this.sun.shadow.mapSize.set(sm(), sm());
    onGfx(() => { if (this.sun.shadow.mapSize.x === sm()) return; this.sun.shadow.mapSize.set(sm(), sm()); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; });
    const sc = this.sun.shadow.camera; sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -.0015; this.sun.shadow.normalBias = .02;
    this.sun.layers.enable(1);
    scene.add(this.sun, this.sun.target);
    scene.fog = scene.fog || new THREE.Fog('#9ccae2', 40, 120);
    scene.background = new THREE.Color('#9ccae2');
    this.fogColor = new THREE.Color(); this.waterLight = new THREE.Color(1, 1, 1);
    this.lamps = []; this.pool = [];
    for (let i = 0; i < LAMPS; i++) { const l = new THREE.PointLight('#ffb35a', 0, 16, 1.6); l.position.set(0, -999, 0); scene.add(l); this.pool.push(l); }
    this.night = 0; this.dir = new THREE.Vector3(); this.cloud = new THREE.Vector3(0, 0, .16);
    this._t = 0; this.override = null; // {sun, sky, ground, fog, ..., dome (0..1: the open sky shows), storm (0..1)} for other realms
    this.rain = 0; // 0..1, set by the weather: grey, dim light and a low, heavy sky
    this.dome = makeSkyDome(); scene.add(this.dome); this.day = 3; // (the moon's phase steps once a night: day 3 is a waxing gibbous)
    this.starK = 0; // round 74: 0..1, the stars show only aboard the big ship (o.stars), faded in and out
    this.zenith = new THREE.Color(); this.glow = new THREE.Color(); this.sunV = new THREE.Vector3(); this.moonV = new THREE.Vector3();
    this.apply();
  }
  // lamps: {x, y, z, color, r, flicker}
  addLamp(l) { this.lamps.push(l); return l; }
  removeLamp(l) { const i = this.lamps.indexOf(l); if (i >= 0) this.lamps.splice(i, 1); }
  get isNight() { return this.night > .5; }
  clock() { const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  apply() {
    const h = this.hour % 24; let a = K[0], b = K[1];
    for (let i = 0; i < K.length - 1; i++) if (h >= K[i].h && h < K[i + 1].h) { a = K[i]; b = K[i + 1]; break; }
    const t = (h - a.h) / (b.h - a.h || 1), s = t * t * (3 - 2 * t);
    const o = this.override;
    this.sun.color.copy(a.sc).lerp(b.sc, s); this.sun.intensity = a.si + (b.si - a.si) * s;
    this.hemi.color.copy(a.sk).lerp(b.sk, s); this.hemi.groundColor.copy(a.gr).lerp(b.gr, s); this.hemi.intensity = a.hi + (b.hi - a.hi) * s;
    this.fogColor.copy(a.fg).lerp(b.fg, s);
    if (o) {
      if (o.sun) this.sun.color.set(o.sun); if (o.sunI != null) this.sun.intensity = o.sunI;
      if (o.sky) this.hemi.color.set(o.sky); if (o.ground) this.hemi.groundColor.set(o.ground); if (o.hemiI != null) this.hemi.intensity = o.hemiI;
      if (o.fog) this.fogColor.set(o.fog);
    }
    const r = o ? 0 : this.rain;
    if (r > 0) {
      _c.set('#8a96a2'); this.sun.color.lerp(_c, r * .7); this.sun.intensity *= 1 - r * .5;
      _c.set('#a8b4c0'); this.hemi.color.lerp(_c, r * .6); this.hemi.intensity *= 1 - r * .1;
      const lum = this.fogColor.r * .3 + this.fogColor.g * .55 + this.fogColor.b * .15;
      _c.setRGB(lum * .82, lum * .88, lum * .95); this.fogColor.lerp(_c, r * .8);
    }
    if (LOOK.sun !== 1) { // brighter look: a touch more light, a bluer, cleaner sky haze by day
      this.sun.intensity *= LOOK.sun; this.hemi.intensity *= LOOK.hemi;
      const d = o ? .4 : 1 - (h >= 19 || h < 5.5 ? 1 : 0) * .7;
      this.fogColor.getHSL(_hsl); this.fogColor.setHSL(_hsl.h, Math.min(1, _hsl.s * (1 + (LOOK.skySat - 1) * d)), _hsl.l);
    }
    this.scene.fog.color.copy(this.fogColor); this.scene.background.copy(this.fogColor);
    // night factor: 1 from dusk to before dawn
    this.night = o ? (o.night ?? 0) : (h >= 20.2 || h < 4.8 ? 1 : h >= 18.8 ? (h - 18.8) / 1.4 : h < 6.2 ? 1 - (h - 4.8) / 1.4 : 0);
    // sun arcs east to west by day, the moon takes over at night (always high enough to keep shadows short). Round 20,
    // Roy: "the shadow sometimes jumps suddenly". At 19:36 and 05:30 the light used to swap from the sun setting in the
    // west to the moon rising in the east in one frame, and every shadow flipped across. Now, for a game hour around
    // each handover, the light swings over through the top of the sky while the shadows fade out and back in.
    const arc = (p, v) => { const az = -1.25 + p * 2.5, el = .62 + Math.sin(p * Math.PI) * .55; return v.set(Math.sin(az) * Math.cos(el) * -1, Math.sin(el), Math.cos(az) * Math.cos(el) * .7 + .35).normalize(); };
    const dayP = (x) => Math.min(1, Math.max(0, (x - 5.5) / 14.1)), nightP = (x) => Math.min(1, Math.max(0, ((x + 24 - 19.6) % 24) / 9.9));
    const W = .5, dd = (x, e) => ((x - e + 36) % 24) - 12; // hours from edge e, -12..12
    const dusk = dd(h, 19.6), dawn = dd(h, 5.5);
    let sh = 1;
    if (Math.abs(dusk) < W || Math.abs(dawn) < W) {
      const atDusk = Math.abs(dusk) < W, x = atDusk ? dusk : dawn, k = (x + W) / (2 * W), q = k * k * (3 - 2 * k);
      const e = atDusk ? 19.6 : 5.5, from = atDusk ? arc(dayP(e - W), _v1) : arc(nightP(e - W), _v1), to = atDusk ? arc(nightP(e + W), _v2) : arc(dayP(e + W), _v2);
      this.dir.copy(from).lerp(to, q).normalize();
      sh = Math.min(1, Math.abs(k * 2 - 1) * 1.6); sh *= sh;
    } else arc(h >= 5.5 && h < 19.6 ? dayP(h) : nightP(h), this.dir);
    this.sun.shadow.intensity = o ? 1 : sh;
    // the light water and unlit sprites take
    this.waterLight.copy(this.hemi.color).multiplyScalar(this.hemi.intensity * .5); _c.copy(this.sun.color).multiplyScalar(this.sun.intensity * .32); this.waterLight.add(_c);
    const m = Math.max(this.waterLight.r, this.waterLight.g, this.waterLight.b); if (m > 1) this.waterLight.multiplyScalar(1 / m);
    this.applyDome(h, o);
  }
  // round 33 (SKY): the dome and the water's sky (skydome.js SKY_U): zenith and glow by the hour, the sun's and the moon's
  // discs where they stand, stars, clouds; rain (or a realm's storm) greys it all and hides the lights; realms that bring
  // no open sky (caves, the Underworld, temples: override without dome) hide it
  applyDome(h, o) {
    const U = SKY_U, vis = o ? (o.dome ?? 0) : 1;
    this.dome.visible = vis > .01;
    let a = KD[0], b = KD[1];
    for (let i = 0; i < KD.length - 1; i++) if (h >= KD[i].h && h < KD[i + 1].h) { a = KD[i]; b = KD[i + 1]; break; }
    const t = (h - a.h) / (b.h - a.h || 1), s = t * t * (3 - 2 * t);
    const r = Math.min(1, o ? (o.storm ?? 0) : this.rain), night = this.night;
    this.zenith.copy(a.z).lerp(b.z, s); this.glow.copy(a.gl).lerp(b.gl, s); let gk = a.gk + (b.gk - a.gk) * s;
    if (LOOK.skySat && LOOK.skySat !== 1) { this.zenith.getHSL(_hsl); this.zenith.setHSL(_hsl.h, Math.min(1, _hsl.s * (1 + (LOOK.skySat - 1) * (1 - night * .7))), _hsl.l); }
    U.uSkyHor.value.copy(this.fogColor);
    // a realm's storm (the Kraken's, ferry.js) pulls the zenith down into its haze; rain greys it and lowers it
    if (o?.storm) this.zenith.lerp(this.fogColor, o.storm * .7);
    if (r > 0) { const l = this.fogColor.r * .3 + this.fogColor.g * .55 + this.fogColor.b * .15; GREY.setRGB(l * .8, l * .84, l * .92); this.zenith.lerp(GREY, r * .75); gk *= 1 - r * .85; }
    U.uSkyZen.value.copy(this.zenith); U.uSkyGlow.value.copy(this.glow); U.uGlowK.value = gk * vis;
    // the sun: rises at 05:40, sets at 19:40; the moon: up from 19:20 to 06:20 (both through the south, like the light)
    const sp = (h - 5.65) / 14.05, mp = ((h + 24 - 19.3) % 24) / 11;
    visArc(sp, 1.02, this.sunV); visArc(mp <= 1 ? mp : -1, .66, this.moonV);
    U.uSunV.value.copy(this.sunV); U.uMoonV.value.copy(this.moonV);
    const se = this.sunV.y, me = this.moonV.y;
    U.uSunC.value.copy(SUN_SET).lerp(SUN_LO, sstep(.0, .14, se)).lerp(SUN_HI, sstep(.14, .5, se));
    U.uSunK.value = sstep(-.06, .03, se) * (1 - r * .93) * vis;
    U.uMoonK.value = sstep(-.06, .03, me) * (.4 + .6 * night) * (1 - r * .88) * vis;
    U.uMoonC.value.copy(MOON_C); U.uPhase.value = .14 + (((this.day - (h < 12 ? 1 : 0)) % 8 + 8) % 8 / 7) * .72; // (one step each night, from midnight on the same; never the new moon: there's always a moon to see)
    // round 74 (Roy: "the stars shouldn't be seen in the normal view, only on the big ship if you sail at night"): starK
    // fades to 1 aboard the ferry's crossing (its realm sky says stars: 1) and to 0 everywhere else (update below)
    U.uStarK.value = night * night * (1 - r) * vis * this.starK;
    // clouds: a fair-weather sky, heavier in rain and the storm; their light from the sun by day, the moon at night
    U.uCloudK.value = Math.min(.9, .34 + Math.sin(this._t * .004 + 1) * .08 + r * .5);
    U.uCloudV.value.copy(night > .5 ? this.moonV : this.sunV);
    const body = U.uCloudB.value, lit = U.uCloudL.value, sh = U.uCloudS.value;
    body.copy(this.fogColor).lerp(WHITE, .5 * (1 - night * .85));
    lit.copy(body).lerp(night > .5 ? MOON_C : U.uSunC.value, .55 * (night > .5 ? .5 : 1)).lerp(this.glow, gk * .55); lit.lerp(WHITE, .25 * (1 - night) * (1 - gk));
    sh.copy(this.zenith).lerp(this.fogColor, .5).multiplyScalar(.9).lerp(this.glow, gk * .2);
    if (r > 0) { // rain clouds: the haze's own grey, heavy and dark underneath
      const l = this.fogColor.r * .3 + this.fogColor.g * .55 + this.fogColor.b * .15;
      GREY.setRGB(l * .78, l * .8, l * .9); body.lerp(GREY, r * .85); GREY.multiplyScalar(1.22); lit.lerp(GREY, r * .8); GREY.multiplyScalar(.5); sh.lerp(GREY, r * .85);
    }
    U.uSkyQ.value = GFX.tier === 'low' ? 0 : 1;
    // the water: the sun's glitter path by day, the moon's at night, both thinning in rain; the sky's tint in the waves
    U.uPathS.value = sstep(-.02, .06, se) * (1 - night * .9) * (1 - r * .85);
    U.uPathM.value = sstep(-.02, .06, me) * night * (1 - r * .85) * .85;
    U.uPathC.value.copy(U.uSunC.value).lerp(WHITE, .3);
    U.uReflK.value = (.3 - r * .12) * (o && !o.dome ? 0 : 1);
  }
  // the ground the camera sees (its four corner rays down to the focus height, and 6 m under it for slopes and dips),
  // in the light's frame (R, U): half extents and centre into this._fit; false when a ray runs over the horizon
  fitView(camera, focus, R, U) {
    camera.updateMatrixWorld();
    const o = camera.position, d = _v3; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      d.set(x, y, .5).unproject(camera).sub(o).normalize();
      if (d.y > -.12) return false;
      for (const py of [focus.y + 1.5, focus.y - 6]) {
        const t = Math.min(140, (py - o.y) / d.y), px = o.x + d.x * t, pz = o.z + d.z * t;
        const a = px * R.x + py * R.y + pz * R.z, b = px * U.x + py * U.y + pz * U.z;
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
    }
    const ha = (a1 - a0) / 2 + 2, hb = (b1 - b0) / 2 + 2;
    if (ha > 72 || hb > 72) return false;
    this._fit = [Math.max(12, ha), Math.max(12, hb), (a0 + a1) / 2, (b0 + b1) / 2];
    return true;
  }
  update(dt, focus, camera) {
    if (!this.frozen && !this.override) { const h0 = this.hour; this.hour = advanceHour(h0, dt * (this.pace ?? 1) * HOUR_SECONDS * this.speed); if (this.hour < h0) this.day++; }
    this._t += dt;
    this.starK += ((this.override?.stars ? 1 : 0) - this.starK) * Math.min(1, dt * 1.5); if (Math.abs(this.starK - (this.override?.stars ? 1 : 0)) < .002) this.starK = this.override?.stars ? 1 : 0;
    // BETA ONLINE (online/shared.js): the sky's own clock is the shared world clock's, so the clouds stand where they stand for
    // everyone (kept to a whole number of the cycles below: 20000 pi s)
    if (this.sharedT) { const T = this.sharedT(); if (Number.isFinite(T)) this._t = T % 62831.853; }
    this.apply();
    // the dome's clock and wind, and the anchor of the light's path on the water: VAL for the high game camera, the
    // camera's own foot as it comes down toward the horizon (a talk shot, the bow's look out), where a real one starts
    SKY_U.uSkyT.value = this._t % 628.32; SKY_U.uWind.value.set((this._t * .012) % 256, (this._t * .005) % 256); // (kept small: the GPU's hash noise loses precision on big numbers)
    if (camera) {
      camera.getWorldDirection(_v3); const k = Math.min(1, Math.max(0, (-_v3.y - .25) / .35));
      // the high game camera never sees above the horizon: no dome at all then (not even a depth-tested one)
      if (Math.asin(Math.max(-1, Math.min(1, _v3.y))) + THREE.MathUtils.degToRad(camera.fov / 2) * 1.2 < -.15) this.dome.visible = false;
      SKY_U.uPathA.value.set(camera.position.x + (focus.x - camera.position.x) * k, camera.position.z + (focus.z - camera.position.z) * k); SKY_U.uPathF.value = k;
    } else { SKY_U.uPathA.value.set(focus.x, focus.z); SKY_U.uPathF.value = 1; }
    // the shadow box. Round 33 (Roy: "crisp, dense shadows round her"): fitted to what the camera actually sees of the
    // ground, in the light's own frame, instead of a fixed 72 m square: at the game's default view that is about a third
    // of the old box, so each shadow texel is about one game pixel and her shadow keeps its braids, fingers and blade.
    // Its size moves in whole 2 m steps, and only past a margin, so it doesn't breathe with every small camera move; its
    // centre moves in whole shadow-map texels, so the edges of still things hold still while she walks.
    const sc = this.sun.shadow.camera, R = _v1.set(0, 1, 0).cross(this.dir).normalize(), U = _v2.copy(this.dir).cross(R);
    let ha = 36, hb = 36, ca = focus.x * R.x + focus.y * R.y + focus.z * R.z, cb = focus.x * U.x + focus.y * U.y + focus.z * U.z;
    if (camera && this.fitView(camera, focus, R, U)) { [ha, hb, ca, cb] = this._fit; }
    else if (camera) { ha = hb = Math.min(72, Math.max(36, Math.ceil(camera.position.distanceTo(focus) * 1.15 / 6) * 6)); }
    const q = (v, cur) => (v > cur || v < cur - 5 ? Math.ceil(v / 2) * 2 : cur);
    const na = q(ha, sc.right), nb = q(hb, sc.top);
    if (na !== sc.right || nb !== sc.top) { sc.left = -na; sc.right = na; sc.bottom = -nb; sc.top = nb; sc.updateProjectionMatrix(); }
    const tx = sc.right * 2 / this.sun.shadow.mapSize.x, ty = sc.top * 2 / this.sun.shadow.mapSize.y;
    _f.copy(focus).addScaledVector(R, Math.round(ca / tx) * tx - (focus.x * R.x + focus.y * R.y + focus.z * R.z)).addScaledVector(U, Math.round(cb / ty) * ty - (focus.x * U.x + focus.y * U.y + focus.z * U.z));
    this.sun.position.copy(_f).addScaledVector(this.dir, 60); this.sun.target.position.copy(_f);
    // slow drifting cloud shadows
    if (this.sharedT) { this.cloud.x = this._t * .9; this.cloud.y = this._t * .35; } else { this.cloud.x += dt * .9; this.cloud.y += dt * .35; } this.cloud.z = (this.override ? 0 : .16 + this.rain * .14) * (1 - this.night * .7);
    // light the nearest lamps
    const lit = this.night > .02 || (this.override && this.override.lamps);
    const near = [];
    for (const l of this.lamps) { if (!lit && !l.fx) continue; const d = Math.hypot(l.x - focus.x, l.z - focus.z) - (l.fx ? 100 : 0); if (d < 60) near.push([d, l]); } // (skills v4 glow.js lamp, Roy 18.11 option 2: a skill's fx lamp is lit by day too, and first)
    near.sort((x, y) => x[0] - y[0]);
    const k = this.override && this.override.lamps ? 1 : this.night;
    for (let i = 0; i < LAMPS; i++) {
      const L = this.pool[i], e = near[i];
      if (!e) { L.intensity = 0; L.position.y = -999; continue; }
      const l = e[1]; L.position.set(l.x, l.y, l.z); L.color.set(l.color || '#ffb35a'); L.distance = l.r || 16;
      const fl = l.flicker === false ? 1 : .86 + Math.sin(this._t * 9 + l.x) * .07 + Math.sin(this._t * 23 + l.z) * .05;
      L.intensity = l.fx ? (l.i || 0) : (l.i || 2.4) * k * fl * Math.min(1, (60 - e[0]) / 15);
    }
  }
}
