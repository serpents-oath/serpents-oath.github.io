// Weather: now and then the sky greys over and it rains. Rain is a few thousand short streaks falling in a box that
// follows the camera, slanted by the wind, with small splashes at V's feet and far-off thunder in a heavy shower.
// The sky dims through sky.rain (sky.js), the rain loop and the hush of the birds follow it (main.js ambience).
// ?rain=1 forces a shower, ?rain=0 keeps it dry.
// BETA ONLINE (Roy 27.10: "some have rain, some have sun"): online/shared.js sets `shared`, and the showers and the thunder
// then come from the shared world clock, the same for every player; the campaign never sets it and keeps its own dice.
import * as THREE from './three.module.min.js';
import { audio } from './audio.js';
import { WIND } from './wind.js';

const N = 2600, BOX = 34, TOP = 22;
const rnd = (a, b) => a + Math.random() * (b - a);

export class Weather {
  constructor(g) {
    this.g = g; this.shared = null; this.k = 0; this.want = 0; this.t = rnd(140, 260); this.thunderT = rnd(12, 30);
    const q = new URLSearchParams(location.search).get('rain');
    this.force = q == null ? null : q !== '0';
    if (this.force) { this.want = 1; this.k = 1; }
    // each drop is a short vertical segment; positions live in a box around the camera target
    const pos = new Float32Array(N * 6); this.drops = new Float32Array(N * 4); // x, y, z, speed
    for (let i = 0; i < N; i++) { const d = i * 4; this.drops[d] = rnd(-BOX, BOX); this.drops[d + 1] = rnd(0, TOP); this.drops[d + 2] = rnd(-BOX, BOX); this.drops[d + 3] = rnd(17, 24); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: '#c6cce6', transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.lines = new THREE.LineSegments(geo, this.mat); this.lines.frustumCulled = false; this.lines.renderOrder = 8; this.lines.visible = false;
    g.scene.add(this.lines);
    this.center = new THREE.Vector3(); this.splashT = 0;
  }
  get raining() { return this.k > .05; }
  update(dt) {
    const g = this.g, sky = g.world.sky, realm = g.world.realm;
    // a shower comes every few minutes and lasts one or two; about a quarter of the time it's wet
    const SH = this.force == null ? this.shared : null, sec = SH ? SH.sec() : 0;
    if (SH) this.want = SH.rain(sec);
    else if (this.force == null) {
      this.t -= dt;
      if (this.t <= 0) { this.want = this.want ? 0 : rnd(.6, 1); this.t = this.want ? rnd(70, 150) : rnd(200, 420); }
    }
    const target = realm ? realm.rain || 0 : this.want; // a realm may bring its own rain (the storm isle, isle.js)
    if (SH && !realm) this.k = target; // (online: the clock's own value, already eased (shared.js rainAt), not this frame rate's)
    else this.k += (target - this.k) * Math.min(1, dt * (realm || SH ? 3 : .18));
    if (this.k < .002) this.k = 0;
    sky.rain = this.k;
    const vis = this.k > .01;
    this.lines.visible = vis; if (!vis) return;
    this.mat.opacity = Math.min(.55, this.k * .6) * (1 - sky.night * .35);
    // the box follows the point the camera looks at; drops that leave it wrap around, so nothing pops
    const c = this.center.copy(g.cam.look), d = this.drops, pos = this.lines.geometry.attributes.position.array;
    const live = Math.floor(N * Math.min(1, .25 + this.k * .75)), wv = (1.2 + 2.6 * WIND.s) * this.k, wx = WIND.x * wv, wz = WIND.z * wv; // slanted by the world's wind (wind.js)
    const gy = g.world.ground(c.x, c.z);
    for (let i = 0; i < N; i++) {
      const j = i * 4, o = i * 6;
      if (i >= live) { pos[o + 1] = pos[o + 4] = -9999; continue; }
      d[j + 1] -= d[j + 3] * dt; d[j] += wx * dt; d[j + 2] += wz * dt;
      if (d[j + 1] < -2) { d[j + 1] += TOP + 2; d[j] = rnd(-BOX, BOX); d[j + 2] = rnd(-BOX, BOX); }
      if (d[j] > BOX) d[j] -= 2 * BOX; else if (d[j] < -BOX) d[j] += 2 * BOX; if (d[j + 2] > BOX) d[j + 2] -= 2 * BOX; else if (d[j + 2] < -BOX) d[j + 2] += 2 * BOX;
      const x = c.x + d[j], z = c.z + d[j + 2], y = gy + d[j + 1], len = .55 + d[j + 3] * .02;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
      pos[o + 3] = x - wx * .05; pos[o + 4] = y + len; pos[o + 5] = z - wz * .05;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
    // splashes on the ground near her, and rings on water
    const p = g.player;
    if (p && (this.splashT -= dt) <= 0) {
      this.splashT = .05 / this.k;
      const a = Math.random() * Math.PI * 2, r = rnd(.5, 9), x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      const wl = g.world.waterLevel?.(x, z), y = wl != null && wl > g.world.ground(x, z) ? wl : g.world.ground(x, z);
      g.fx.spawn(new THREE.Vector3(x, y + .05, z), 2, { colors: ['#d8dcf2', '#ffffff'], speed: 1.3, life: .25, gravity: 9, size: .06 });
    }
    // thunder far away in a heavy shower: a pale flicker, then the roll a few seconds later
    if (SH) { // (online: the same flash at the same moment for everyone)
      const n = SH.window(sec);
      if (n !== this.thN) { const first = this.thN == null; this.thN = n; if (!first && this.k > .75 && SH.thunder(n)) { g.flash?.(.18, '#dfe8ff'); setTimeout(() => audio.sfxPlay('rumble', { vol: .6 }), 1600); } }
    } else if (this.k > .75 && (this.thunderT -= dt) <= 0) {
      this.thunderT = rnd(18, 45);
      g.flash?.(.18, '#dfe8ff');
      setTimeout(() => audio.sfxPlay('rumble', { vol: .6 }), rnd(900, 2600));
    }
  }
}
