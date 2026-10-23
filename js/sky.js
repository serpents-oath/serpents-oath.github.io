// Day and night: one game hour passes every 10.6 real seconds (round 15, Roy: a bit longer than 6; round 20: 15% slower
// again), a whole day in about 4.2 minutes.
// While a conversation or a cutscene plays the clock drops back to the old pace (`pace`, set by flow.js), so the light
// holds still behind the talk. Light, fog and water colours follow keyframes;
// the moon takes over the shadow light at night and a small pool of point lights wakes the nearest lamps.
import * as THREE from './three.module.min.js';
import { LOOK, GFX, onGfx } from './render.js';

export const HOUR_SECONDS = 9 / .85;
// (round 33: the day's bounce light from the ground leans a little violet, the world palette's shade, worldpal.js)
const K = [ // hour, sun colour, sun intensity, sky, ground, hemi intensity, fog/background
  [0, '#93a6ff', .6, '#5468b0', '#262638', 1.0, '#18213f'],
  [4.6, '#9a90cc', .55, '#5a5ca6', '#28263a', .95, '#262a52'],
  [5.8, '#d79aa8', .8, '#9a8ab8', '#3a2c38', .9, '#7a6a9a'],
  [6.8, '#ffc79a', 1.3, '#e2c4b8', '#4c4038', 1.05, '#e0c0a6'],
  [8.5, '#fff0d4', 1.6, '#cfe2fb', '#584a46', 1.18, '#acd2e8'],
  [12.5, '#fff7e4', 1.75, '#d8ecff', '#5c4e4a', 1.25, '#9ccae2'],
  [16.5, '#ffe4b8', 1.62, '#d4dcf0', '#5a4a48', 1.18, '#a6c6dc'],
  [18.6, '#ffa060', 1.3, '#e8b0a0', '#4c3440', 1.02, '#e6a07a'],
  [19.7, '#c47aa8', .85, '#8a6ab0', '#2c2036', .9, '#6a4a86'],
  [21, '#93a6ff', .6, '#5468b0', '#262638', 1.0, '#18213f'],
  [24, '#93a6ff', .6, '#5468b0', '#262638', 1.0, '#18213f'],
].map(([h, sc, si, sk, gr, hi, fg]) => ({ h, sc: new THREE.Color(sc), si, sk: new THREE.Color(sk), gr: new THREE.Color(gr), hi, fg: new THREE.Color(fg) }));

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
    this._t = 0; this.override = null; // {sun, sky, ground, fog, ...} for other realms
    this.rain = 0; // 0..1, set by the weather: grey, dim light and a low, heavy sky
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
    if (!this.frozen && !this.override) this.hour = (this.hour + dt * this.speed * (this.pace ?? 1)) % 24;
    this.apply();
    this._t += dt;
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
    this.cloud.x += dt * .9; this.cloud.y += dt * .35; this.cloud.z = (this.override ? 0 : .16 + this.rain * .14) * (1 - this.night * .7);
    // light the nearest lamps
    const lit = this.night > .02 || (this.override && this.override.lamps);
    const near = [];
    if (lit) for (const l of this.lamps) { const d = Math.hypot(l.x - focus.x, l.z - focus.z); if (d < 60) near.push([d, l]); }
    near.sort((x, y) => x[0] - y[0]);
    const k = this.override && this.override.lamps ? 1 : this.night;
    for (let i = 0; i < LAMPS; i++) {
      const L = this.pool[i], e = near[i];
      if (!e) { L.intensity = 0; L.position.y = -999; continue; }
      const l = e[1]; L.position.set(l.x, l.y, l.z); L.color.set(l.color || '#ffb35a'); L.distance = l.r || 16;
      const fl = l.flicker === false ? 1 : .86 + Math.sin(this._t * 9 + l.x) * .07 + Math.sin(this._t * 23 + l.z) * .05;
      L.intensity = (l.i || 2.4) * k * fl * Math.min(1, (60 - e[0]) / 15);
    }
  }
}
