// The open sea, round 23 (Roy): dolphins, whales and sharks around V when she is out on the water, and what they do.
// - Dolphins: pods that leap in arcs and like to race a fast boat's bow. Harmless.
// - Whales: roam the deep, spout, and now and then breach in a big leap. Sail into one and the boat is smashed: V dies at once.
// - Sharks: patrol with the fin out. A boat that comes close is stalked (a low two-note warning); a slow boat is rammed and
//   V goes into the water. She swims back to the boat and presses T to climb in; if she is not aboard in time, the shark kills her.
// Fair warning is the rule: fins and spouts show from far off, every danger has its own sound, a whale never surfaces under a
// boat, sharks keep out of shallow water and harbours, and a boat at full speed outruns a shark.
// Driven from Vehicles.update / prompt / board (vehicles.js), so it needs nothing from main.js; g.deathNote (main.js diff in
// the round 23 report) words the game-over card, and is simply unused without it.
import * as THREE from './three.module.min.js';
import { box, ball, pivot, mat, finish as finish0 } from './models.js';
import { vround, vskin } from './foestyle.js'; // round 33 (FOES): the sharks, whales and dolphins in the new V look
const finish = (r) => { vround(r.root); vskin(r.root, { min: .3 }); return finish0(r); };
import { audio } from './audio.js';
import { t } from './i18n.js';

const L = (he, en) => ({ he, en });
export const TXS = {
  climb: L('לטפס חזרה לסירה', 'Climb back into the boat'),
  sharkSeen: L('סנפיר של כריש! הוא שם לב אלייך. הפליגי משם מהר.', 'A shark fin! It has noticed you. Sail away, fast.'),
  overboard: (s) => L(`הכריש הפיל אותך מהסירה! שחי אליה ולחצי T. <b>${s}</b>`, `The shark knocked you overboard! Swim to the boat and press T. <b>${s}</b>`),
  safe: L('בתוך הסירה. הכריש מוותר ומתרחק.', 'Back in the boat. The shark gives up and swims off.'),
  whaleSeen: L('לווייתן. שמרי מרחק: מכה אחת של הזנב שלו מנפצת סירה.', 'A whale. Keep your distance: one blow of its tail smashes a boat.'),
  deathShark: L('הכריש היה מהיר יותר.', 'The shark was faster.'),
  deathWhale: L('הלווייתן ניפץ את הסירה.', 'The whale smashed the boat.'),
};
const PI = Math.PI, PI2 = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => { a = (a + PI) % PI2; if (a < 0) a += PI2; return a - PI; };
const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
const rnd = (a, b) => a + Math.random() * (b - a);
const QS = new URLSearchParams(location.search);
const LIFE = QS.get('sealife'); // dev: ?sealife=0 empties the sea, ?sealife=2 crowds it
// how deep the water must be (m): the route to the Last Island runs over a 3-6 m shelf, so these are low on purpose
const DEEP = { shark: 3.5, whale: 4.5, dolphin: 2.4 };
const HARBOUR_R = 90;          // no shark spawns, patrols or stalks this close to a dock (or a boat's home)
const NOTICE_R = 24, GIVEUP_R = 44, STALK_T = 15, STALK_SPD = 7.5; // the boat's top speed is 16: full sail outruns a shark
const HIT_R = 2.7;             // shark to the boat's keel line
const FAST = 12;               // m/s: a boat this fast (16 is full sail) is never rammed
const SWIM_T = 10;             // seconds to get back aboard
const WHALE_KILL = 3.6, WHALE_HL = 4.4; // whale body: half length along its axis, and how close is too close to it
const _v = new THREE.Vector3();
function axisDist(px, pz, x, z, heading, hl) {
  const fx = Math.sin(heading), fz = Math.cos(heading), dx = px - x, dz = pz - z;
  const s = clamp(dx * fx + dz * fz, -hl, hl);
  return Math.hypot(dx - fx * s, dz - fz * s);
}

// ====================================================================== sound (made here: audio.js is another owner's)
// A few voices synthesised on audio.js's own context and sfx bus, so the Sound settings (on/off, volume) apply to them too.
let noiseBuf = null;
function voice(kind, vol = 1) {
  const a = audio, c = a.ctx; if (!c || !a.sfx || !a.sfxOn || vol <= .01) return;
  try {
    const t0 = c.currentTime + .01, out = c.createGain(); out.gain.value = clamp(vol, 0, 1.2); out.connect(a.sfx);
    if (a.sfxW && kind !== 'shark') { const w = c.createGain(); w.gain.value = .35; out.connect(w); w.connect(a.sfxW); }
    const env = (node, at, peak, atk, dec) => { const g = c.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + atk); g.gain.exponentialRampToValueAtTime(.0008, at + atk + dec); node.connect(g); g.connect(out); return g; };
    const osc = (type, f, at, dur) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.start(at); o.stop(at + dur + .05); return o; };
    if (kind === 'shark') {
      // the low two-note warning (a semitone apart), cello-like: saw through a low-pass, with a sine under it
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 2; lp.connect(out);
      [[82.4, 0], [87.3, .2]].forEach(([f, d]) => {
        const at = t0 + d, s = osc('sawtooth', f, at, .32), q = osc('sine', f / 2, at, .32);
        for (const [o, pk] of [[s, .5], [q, .45]]) { const g = c.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(pk, at + .03); g.gain.exponentialRampToValueAtTime(.0008, at + .3); o.connect(g); g.connect(lp); }
      });
    } else if (kind === 'sting') {
      // the strike: a harsh low cluster
      for (const f of [98, 104, 147]) { const o = osc('sawtooth', f, t0, .7); o.frequency.exponentialRampToValueAtTime(f * .7, t0 + .7); env(o, t0, .22, .01, .65); }
    } else if (kind === 'whale') {
      // a long moan that rises and falls, with a slow vibrato
      const o = osc('sine', 150, t0, 3), h = osc('triangle', 225, t0, 3), lfo = osc('sine', 4.5, t0, 3), lg = c.createGain(); lg.gain.value = 7;
      lfo.connect(lg); lg.connect(o.frequency); lg.connect(h.frequency);
      const f0 = rnd(120, 170);
      for (const [n, k] of [[o, 1], [h, 1.5]]) { n.frequency.setValueAtTime(f0 * k, t0); n.frequency.linearRampToValueAtTime(f0 * 1.6 * k, t0 + 1.1); n.frequency.exponentialRampToValueAtTime(f0 * .62 * k, t0 + 2.8); }
      env(o, t0, .5, .5, 2.4); env(h, t0, .12, .6, 2.2);
    } else if (kind === 'dolphin') {
      // quick rising chirps and a couple of clicks
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { const at = t0 + i * rnd(.1, .16), f = rnd(2200, 3200), o = osc('sine', f, at, .1); o.frequency.exponentialRampToValueAtTime(f * rnd(1.5, 2), at + .09); env(o, at, .1, .01, .09); }
    } else if (kind === 'spout') {
      // the blow: a breathy hiss
      if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = c.createBufferSource(); s.buffer = noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = .7;
      s.connect(bp); env(bp, t0, .35, .08, .9); s.start(t0); s.stop(t0 + 1.1);
    }
  } catch (e) { voice.err = e; /* a sound must never break the game (kept for the tests) */ }
}
export { voice as seaVoice };
const sfx = (name, vol = 1) => { try { audio.sfxPlay(name, { vol }); } catch (e) { /* audio not ready */ } };

// ====================================================================== models (low poly, outlined like the rest of the cast)
const finG = new Map();
// a dorsal fin: a swept triangle with a curved back edge, standing up along the body (+z forward), its base on y = 0.
// th: its thickness. The camera looks down at 56 degrees, so a thin fin reads as a hairline: the shark's is thick.
function finGeo(th = .09) {
  if (finG.has(th)) return finG.get(th);
  const s = new THREE.Shape(); s.moveTo(.42, 0); s.quadraticCurveTo(.05, .25, -.22, .78); s.quadraticCurveTo(-.24, .3, -.5, 0); s.lineTo(.42, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -th / 2).rotateY(-PI / 2);
  finG.set(th, g); return g;
}
function fin(parent, color, x, y, z, k = 1, th) { const m = new THREE.Mesh(finGeo(th), mat(color)); m.position.set(x, y, z); m.scale.setScalar(k); m.castShadow = true; parent.add(m); return m; }
let collarG = null;
// the white water that rings a fin where it cuts the surface: what shows from above long before the shark itself
function finCollar() {
  collarG ||= new THREE.RingGeometry(.32, .5, 14).rotateX(-PI / 2);
  const m = new THREE.Mesh(collarG, new THREE.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: .72, depthWrite: false }));
  m.renderOrder = 3; return m;
}
let shadowG = null;
// the dark shape a body throws on the water from below: it shows where a whale or a shark is before it surfaces
function seaShadow(len, wid) {
  shadowG ||= new THREE.CircleGeometry(.5, 18).rotateX(-PI / 2);
  const m = new THREE.Mesh(shadowG, new THREE.MeshBasicMaterial({ color: '#06202e', transparent: true, opacity: .3, depthWrite: false }));
  m.scale.set(wid, 1, len); m.renderOrder = 3; m.castShadow = false; return m;
}
export function makeShark() {
  const root = new THREE.Group(), body = pivot(root, 0, 0, 0), G = '#5a6d7e', D = '#3c4b5a', W = '#e8ecef';
  ball(body, .5, G, 0, 0, 0, 1).scale.set(.66, .64, 3.3);
  ball(body, .46, W, 0, -.13, .15, 1).scale.set(.62, .45, 3);
  ball(body, .3, G, 0, .02, 1.45, 1).scale.set(.95, .72, 1.5); // the snout
  for (const s of [-1, 1]) {
    box(body, .05, .06, .06, '#0a0c10', s * .26, .12, 1.3, { noShadow: true });
    for (let i = 0; i < 3; i++) box(body, .03, .2, .03, D, s * .31, -.03, .82 - i * .11, { noShadow: true }); // gill slits
    const pf = box(body, .95, .05, .42, D, s * .55, -.22, .5); pf.rotation.set(.15, s * -.55, s * -.35);
  }
  const df = fin(body, '#26303c', 0, .2, .1, 1.3, .22);
  fin(body, D, 0, .12, -1.15, .3); // the small second dorsal
  const tail = pivot(body, 0, 0, -1.5);
  ball(tail, .28, G, 0, 0, -.3, 1).scale.set(.55, .7, 1.7);
  const up = box(tail, .06, 1.0, .34, D, 0, .36, -.82); up.rotation.x = -.62;
  const lo = box(tail, .06, .62, .28, D, 0, -.22, -.72); lo.rotation.x = .72;
  return finish({ root, body, tail, fin: df });
}
export function makeWhale() {
  const root = new THREE.Group(), body = pivot(root, 0, 0, 0), B = '#37435a', K = '#2a3346', P = '#c8cfd6', F = '#dde3e8';
  ball(body, 1, B, 0, 0, 0, 2).scale.set(1.45, 1.3, 5.2);
  ball(body, .95, P, 0, -.5, 1.3, 1).scale.set(1.25, .8, 3.6); // the pale grooved throat
  for (let i = 0; i < 6; i++) box(body, .05, .05, 3.4 - Math.abs(i - 2.5) * .4, '#8d98a4', (i - 2.5) * .34, -1.13 + Math.abs(i - 2.5) * .06, 1.8, { noShadow: true });
  for (let i = 0; i < 7; i++) ball(body, .13, K, (i % 2 ? .35 : -.35) * (1 - i * .08), 1.0 - i * .02, 4.1 - i * .42, 0); // knobs on the head
  for (const s of [-1, 1]) box(body, .07, .12, .12, '#0b0d12', s * 1.18, -.15, 3.0, { noShadow: true });
  for (let i = 0; i < 6; i++) ball(body, .09 + (i % 3) * .03, '#c9c3b2', (i % 2 ? .5 : -.45) + (i % 3 - 1) * .2, .7 + (i % 3) * .12, 4.4 - i * .3, 0, { noShadow: true }); // barnacles on the chin and head
  box(body, .12, .35, .7, K, 0, 1.25, -2.0).rotation.x = -.35; // the small dorsal hump
  const fins = [-1, 1].map((s) => { const pv = pivot(body, s * 1.25, -.55, 2.3); const f = box(pv, 3.5, .14, .75, F, s * 1.8, 0, 0); f.rotation.y = s * .25; for (let i = 0; i < 3; i++) box(pv, .2, .16, .2, F, s * (1 + i * 1.1), 0, .42 - i * .03, { noShadow: true }); return pv; });
  const tail = pivot(body, 0, .1, -4.6);
  ball(tail, .75, B, 0, 0, -1, 1).scale.set(.85, .95, 2.4);
  const fl = pivot(tail, 0, 0, -2.6);
  for (const s of [-1, 1]) { const f = box(fl, 1.9, .12, .95, K, s * 1.05, 0, -.3); f.rotation.y = s * .45; box(fl, .7, .13, .5, P, s * 1.5, -.02, -.55, { noShadow: true }).rotation.y = s * .45; }
  return finish({ root, body, tail, flukes: fl, fins });
}
export function makeDolphin() {
  const root = new THREE.Group(), body = pivot(root, 0, 0, 0), G = '#6e8496', D = '#4c5f70', W = '#e2e9ee';
  ball(body, .34, G, 0, 0, 0, 1).scale.set(.8, .82, 3.1);
  ball(body, .3, W, 0, -.1, .15, 1).scale.set(.72, .55, 2.6);
  ball(body, .12, G, 0, -.06, 1.12, 1).scale.set(.75, .6, 1.9); // the beak
  for (const s of [-1, 1]) { box(body, .04, .05, .05, '#0b0d12', s * .19, .08, .8, { noShadow: true }); const pf = box(body, .4, .04, .2, D, s * .3, -.17, .45); pf.rotation.set(.2, s * -.5, s * -.4); }
  fin(body, D, 0, .2, -.05, .55);
  const tail = pivot(body, 0, 0, -.95);
  ball(tail, .16, G, 0, 0, -.2, 1).scale.set(.6, .8, 2);
  for (const s of [-1, 1]) { const f = box(tail, .48, .05, .25, D, s * .24, 0, -.45); f.rotation.y = s * .5; }
  return finish({ root, body, tail });
}

// ====================================================================== the creatures
class Beast {
  constructor(sea, kind, x, z, heading) {
    this.sea = sea; this.kind = kind; this.pos = new THREE.Vector3(x, 0, z); this.heading = heading; this.spd = 0; this.t = Math.random() * 9;
    this.state = 'roam'; this.st = 0; this.dead = false; this.yaw = 0; this.pitch = 0; this.roll = 0; this.y = 0; this.dist = 1e9;
  }
  get g() { return this.sea.g; }
  depth(x = this.pos.x, z = this.pos.z) { return this.g.world.depthAt(x, z); }
  wl() { return this.g.world.waterLevel(this.pos.x, this.pos.z) ?? 0; }
  // turn toward want (or keep the heading), away from water shallower than minD ahead; then swim
  steer(dt, want, minD, rate = 1.2, look = 8) {
    let w = want ?? this.heading;
    const ok = (a) => this.depth(this.pos.x + Math.sin(a) * look, this.pos.z + Math.cos(a) * look) >= minD;
    if (!ok(w)) { for (const o of [.5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, PI]) if (ok(w + o)) { w += o; break; } }
    const d = wrap(w - this.heading), turn = clamp(d * 2, -rate, rate);
    this.yaw = lerp(this.yaw, turn, Math.min(1, dt * 3));
    this.heading = wrap(this.heading + turn * dt);
    const nx = this.pos.x + Math.sin(this.heading) * this.spd * dt, nz = this.pos.z + Math.cos(this.heading) * this.spd * dt;
    if (this.depth(nx, nz) >= minD * .6 || this.depth(nx, nz) >= this.depth()) { this.pos.x = nx; this.pos.z = nz; }
  }
  remove() { this.dead = true; this.m?.root.removeFromParent(); this.shadow?.removeFromParent(); }
}

class Shark extends Beast {
  constructor(sea, x, z) {
    super(sea, 'shark', x, z, rnd(-PI, PI));
    this.m = makeShark(); this.shadow = seaShadow(3.6, 1.1); this.collar = finCollar();
    this.cx = x; this.cz = z; this.dir = Math.random() < .5 ? 1 : -1; this.rad = rnd(8, 14); this.cd = 0; this.warnT = 0; this.finY = 0;
    sea.g.scene.add(this.m.root, this.shadow, this.collar);
  }
  update(dt) {
    const S = this.sea, g = this.g, p = g.player, tgt = S.target(); this.t += dt; this.st += dt; this.cd -= dt;
    const tx = tgt?.x, tz = tgt?.z, d = tgt ? Math.hypot(tx - this.pos.x, tz - this.pos.z) : 1e9;
    let want = null, spd = 3, minD = DEEP.shark * .8, rise = 0;
    switch (this.state) {
      case 'roam': { // circle a patrol point, fin out
        const a = angTo(this.cx, this.cz, this.pos.x, this.pos.z) + this.dir * .45;
        want = angTo(this.pos.x, this.pos.z, this.cx + Math.sin(a) * this.rad, this.cz + Math.cos(a) * this.rad);
        if (tgt && !S.calm && this.cd <= 0 && d < NOTICE_R && tgt.deep && !S.harbour(tx, tz) && !S.hunted) { this.state = 'stalk'; this.st = 0; this.warnT = 0; S.hint('sharkSeen', TXS.sharkSeen); }
        break;
      }
      case 'stalk': { // after the boat: the warning beats faster as it closes in
        spd = Math.min(STALK_SPD, 3 + this.st * 3);
        const b = p.boat, lead = b ? clamp(d / 10, 0, 1.2) : 0;
        want = angTo(this.pos.x, this.pos.z, tx + (b ? Math.sin(b.heading) * b.spd * lead : 0), tz + (b ? Math.cos(b.heading) * b.spd * lead : 0));
        this.warnT -= dt;
        if (this.warnT <= 0) { voice('shark', clamp(1.25 - d / 32, .35, 1)); this.warnT = clamp(d / 22, .38, 1.1); }
        if (!tgt || S.calm || d > GIVEUP_R || this.st > STALK_T || !tgt.deep || S.harbour(tx, tz)) { this.leave(18); break; }
        const hit = b ? axisDist(this.pos.x, this.pos.z, b.pos.x, b.pos.z, b.heading, 2.1) < HIT_R : d < 1.6;
        // a boat under full sail is past before the jaws close: the lunge misses (a near thing), and it drops back
        if (hit && b && b.spd >= FAST) { this.state = 'strike'; this.st = 0; this.miss = true; voice('sting', .8); S.nearMiss(this); }
        else if (hit && b) { this.state = 'strike'; this.st = 0; this.miss = false; voice('sting', 1); S.knockOff(this); }
        else if (hit && S.overboard) { this.state = 'bite'; this.st = 0; }
        break;
      }
      case 'strike': // the ram: up out of the water against the hull, then away to circle her
        spd = 2; rise = Math.sin(clamp(this.st / .7, 0, 1) * PI) * .9;
        if (this.st > .7 && this.miss) this.leave(6);
        else if (this.st > .7) { this.state = 'hunt'; this.st = 0; this.ang = angTo(tx ?? this.pos.x, tz ?? this.pos.z, this.pos.x, this.pos.z); }
        break;
      case 'hunt': { // she is in the water: it circles her, tighter and tighter, until the time runs out
        if (!S.overboard) { this.leave(30); break; }
        const k = clamp(S.swimT / SWIM_T, 0, 1), r = lerp(9, 4.2, k);
        this.ang += dt * (5 + k * 3) / r * this.dir;
        want = angTo(this.pos.x, this.pos.z, tx + Math.sin(this.ang) * r, tz + Math.cos(this.ang) * r); spd = 5 + k * 2; minD = 1;
        this.warnT -= dt; if (this.warnT <= 0) { voice('shark', .9); this.warnT = lerp(.9, .38, k); }
        if (S.swimT >= SWIM_T) { this.state = 'bite'; this.st = 0; }
        break;
      }
      case 'bite': // straight at her
        if (!S.overboard) { this.leave(30); break; }
        want = angTo(this.pos.x, this.pos.z, tx, tz); spd = 13; minD = .8;
        if (d < 1.4) { S.killV(this, 'shark'); this.leave(30); }
        else if (this.st > 3) { S.killV(this, 'shark'); this.leave(30); }
        break;
      case 'leave': // swims off, the fin sinking, and is gone
        spd = 6; minD = 1; want = tgt ? angTo(tx, tz, this.pos.x, this.pos.z) : this.heading; this.finY -= dt * .15;
        if (this.st > 7) this.remove();
        break;
    }
    this.spd = lerp(this.spd, spd, Math.min(1, dt * 1.5));
    this.steer(dt, want, minD, this.state === 'hunt' || this.state === 'bite' ? 2.6 : 1.4, 6);
    this.pose(dt, rise);
    // a white wake off the fin
    if (this.spd > 1.5 && this.dist < 60 && this.finY > -.3 && Math.random() < dt * (4 + this.spd * 2)) { const fx = Math.sin(this.heading), fz = Math.cos(this.heading); g.fx?.spawn(_v.set(this.pos.x + fx * .2, this.wl() + .05, this.pos.z + fz * .2), 1, { colors: ['#ffffff', '#d8eef8'], speed: .7, life: .7, gravity: 0, size: .16, up: .2 }); }
  }
  leave(cd) { if (this.state !== 'leave') { this.state = 'leave'; this.st = 0; this.cd = cd; } }
  pose(dt, rise) {
    const r = this.m, wl = this.wl();
    // resting depth: the dorsal fin (about .8 above the back) cuts the surface, the body stays under
    this.y = lerp(this.y, -.6 + rise + this.finY, Math.min(1, dt * 4));
    r.root.position.set(this.pos.x, wl + this.y, this.pos.z);
    r.root.rotation.set(rise > .05 ? -rise * .45 : 0, this.heading, -this.yaw * .25, 'YXZ');
    r.tail.rotation.y = Math.sin(this.t * (3 + this.spd * .9)) * (.25 + this.spd * .03);
    r.body.rotation.y = -r.tail.rotation.y * .25;
    this.shadow.position.set(this.pos.x, wl + .03, this.pos.z); this.shadow.rotation.y = this.heading;
    // the collar sits where the fin's foot crosses the surface; it shrinks away as the fin sinks
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading), k = clamp(1 + this.finY * 2.5, 0, 1) * (rise > .2 ? .4 : 1);
    this.collar.position.set(this.pos.x + fx * .05, wl + .05, this.pos.z + fz * .05); this.collar.rotation.y = this.heading;
    this.collar.scale.set(k * (.9 + Math.sin(this.t * 6) * .08), 1, k * (1.4 + this.spd * .08)); this.collar.visible = k > .05;
  }
  remove() { super.remove(); this.collar.removeFromParent(); }
}

class Whale extends Beast {
  constructor(sea, x, z) {
    super(sea, 'whale', x, z, rnd(-PI, PI));
    this.m = makeWhale(); this.shadow = seaShadow(11, 3.2);
    this.state = 'under'; this.st = 0; this.next = rnd(2, 5); this.y = -3; this.callT = rnd(1, 4); this.spouted = false;
    sea.g.scene.add(this.m.root, this.shadow);
  }
  get visible() { return this.state === 'surface' || (this.state === 'dive' && this.st < 1.4) || (this.state === 'breach' && this.st > .5); }
  update(dt) {
    const S = this.sea, g = this.g, tgt = S.target(); this.t += dt; this.st += dt;
    const d = tgt ? axisDist(tgt.x, tgt.z, this.pos.x, this.pos.z, this.heading, WHALE_HL) : 1e9;
    let y = -3, pitch = 0, roll = 0, spd = 2.6;
    if (this.state === 'under') {
      if (this.st > this.next) {
        // never up under a boat or a swimmer: it waits till she is clear
        if (d > 16) { this.st = 0; this.spouted = false; this.state = Math.random() < (LIFE === '2' ? .7 : .38) ? 'breach' : 'surface'; if (this.state === 'breach') this.heading = wrap(this.heading + rnd(-.5, .5)); }
        else this.next = this.st + 1.5;
      }
    } else if (this.state === 'surface') { // the back rolls up, it blows, and lies a while at the top
      const u = clamp(this.st / 1.6, 0, 1); y = lerp(-3, -.95, u * u * (3 - 2 * u)); pitch = (1 - u) * -.12;
      if (!this.spouted && this.st > 1.4) { this.spouted = true; this.spout(); }
      if (this.st > 5.5) { this.state = 'dive'; this.st = 0; }
    } else if (this.state === 'dive') { // head down, the back arches and the flukes lift clear before it goes under
      const u = clamp(this.st / 3.2, 0, 1); y = lerp(-.95, -3.4, u); pitch = Math.sin(u * PI) * .42;
      this.m.flukes.rotation.x = Math.sin(u * PI) * .5; // the flukes flick up as they go
      if (this.st > 3.2) { this.state = 'under'; this.st = 0; this.next = rnd(9, 16); this.m.flukes.rotation.x = 0; }
    } else if (this.state === 'breach') { // up from the deep, clear of the water, a half roll, and down on its side with a crash
      const T0 = .9, T1 = 3.1; spd = 5.5;
      if (this.st < T0) { const u = this.st / T0; y = lerp(-5, -1.5, u); pitch = -lerp(.3, 1.05, u); }
      else if (this.st < T1) { const u = (this.st - T0) / (T1 - T0); y = -1.5 + Math.sin(u * PI) * 7.5; pitch = lerp(-1.05, .55, u); roll = Math.sin(u * PI * .9) * 1.6;
        if (u > .06 && !this.burst) { this.burst = true; this.splash(.55); } }
      else { const u = clamp((this.st - T1) / 1.6, 0, 1); y = lerp(-1.5, -3.2, u); pitch = lerp(.55, 0, u); roll = lerp(1.6, 0, u);
        if (!this.landed) { this.landed = true; this.splash(1); } }
      if (this.st > T1 + 1.6) { this.state = 'under'; this.st = 0; this.next = rnd(10, 18); this.landed = this.burst = false; }
    }
    // too close while it is up: the boat is smashed. The fall of a breach reaches a little further.
    if (tgt && !S.calm && this.visible && d < WHALE_KILL + (this.state === 'breach' ? 1.4 : 0)) { this.splash(1.1); S.killV(this, 'whale'); }
    this.callT -= dt;
    if (this.callT <= 0) { this.callT = rnd(7, 12); if (this.dist < 70) voice('whale', clamp(1.1 - this.dist / 70, .15, .9)); }
    if (this.dist < 75 && this.state !== 'under' && !S.calm) S.hint('whaleSeen', TXS.whaleSeen);
    this.spd = lerp(this.spd, spd, Math.min(1, dt));
    this.steer(dt, null, DEEP.whale * .8, .25, 16);
    if (Math.random() < dt * .05) this.heading = wrap(this.heading + rnd(-.6, .6)); // it wanders
    const r = this.m, wl = this.wl(), k = Math.min(1, dt * 3);
    this.y = lerp(this.y, y, this.state === 'breach' ? 1 : k); this.pitch = lerp(this.pitch, pitch, this.state === 'breach' ? 1 : k); this.roll = lerp(this.roll, roll, this.state === 'breach' ? 1 : k);
    r.root.position.set(this.pos.x, wl + this.y, this.pos.z);
    r.root.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');
    r.tail.rotation.x = Math.sin(this.t * 1.3) * .16;
    for (const [i, f] of r.fins.entries()) f.rotation.z = (i ? 1 : -1) * (Math.sin(this.t * .9) * .12 + (this.state === 'breach' ? .5 : 0));
    this.shadow.position.set(this.pos.x, wl + .03, this.pos.z); this.shadow.rotation.y = this.heading;
    this.shadow.visible = this.state !== 'breach' || this.st > 3.1;
  }
  head(out) { const fx = Math.sin(this.heading), fz = Math.cos(this.heading); return out.set(this.pos.x + fx * 3.6, this.wl(), this.pos.z + fz * 3.6); }
  spout() {
    const g = this.g; this.head(_v); _v.y += .9;
    g.fx?.spawn(_v, 26, { colors: ['#ffffff', '#e6f4fb', '#cfe8f5'], speed: .9, up: 7, life: 1.5, gravity: 5, size: .26, spread: .3 });
    if (this.dist < 60) voice('spout', clamp(1 - this.dist / 60, .1, .8));
  }
  splash(k) {
    const g = this.g; _v.set(this.pos.x, this.wl() + .2, this.pos.z);
    g.fx?.spawn(_v, Math.round(50 * k), { colors: ['#ffffff', '#e2f2fb', '#bfe0ef'], speed: 7 * k, up: 1.3, life: 1.3, gravity: 9, size: .32, spread: 5 });
    if (this.dist < 90) { const v = clamp(1.1 - this.dist / 90, .15, 1); sfx('wave_crash', v * k); sfx('splash', v); if (k >= 1) sfx('rumble', v * .7); if (this.dist < 40) g.shake?.(.25 * k * v); }
  }
}

class Pod extends Beast {
  constructor(sea, x, z) {
    super(sea, 'dolphin', x, z, rnd(-PI, PI));
    const n = 3 + Math.floor(Math.random() * 3);
    this.list = [];
    for (let i = 0; i < n; i++) {
      const m = makeDolphin(); sea.g.scene.add(m.root);
      this.list.push({ m, ox: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6 + rnd(-.4, .4), oz: -Math.ceil(i / 2) * 2.2 + rnd(-.6, .6), jt: -rnd(.2, 3), h: rnd(1.3, 2.2), splashed: true });
    }
    this.spd = 7; this.escortT = 0; this.chirpT = rnd(1, 3);
  }
  update(dt) {
    const S = this.sea, g = this.g, b = g.player.boat; this.t += dt; this.st += dt;
    let want = null, spd = 7.5;
    // a fast boat close by: they come over and race along its bow for a while
    if (b && b.spd > 5 && this.dist < 55 && this.escortT < 22) {
      this.escortT += dt; const fx = Math.sin(b.heading), fz = Math.cos(b.heading), side = this.side ??= Math.random() < .5 ? 1 : -1;
      const ax = b.pos.x + fx * 5 + fz * side * 4.5, az = b.pos.z + fz * 5 - fx * side * 4.5, da = Math.hypot(ax - this.pos.x, az - this.pos.z);
      want = da > 2 ? angTo(this.pos.x, this.pos.z, ax, az) : b.heading; spd = clamp(b.spd + (da - 2) * .8, 4, 18);
    } else if (this.escortT >= 22 && this.dist > 60) this.escortT = 0;
    if (Math.random() < dt * .08) this.heading = wrap(this.heading + rnd(-.8, .8));
    this.spd = lerp(this.spd, spd, Math.min(1, dt * 1.5));
    this.steer(dt, want, DEEP.dolphin * .8, 1.6, 7);
    const wl = this.wl(), fx = Math.sin(this.heading), fz = Math.cos(this.heading), sx = fz, sz = -fx;
    for (const D of this.list) {
      const x = this.pos.x + sx * D.ox + fx * D.oz, z = this.pos.z + sz * D.ox + fz * D.oz, r = D.m;
      D.jt += dt; let y = -.75, pitch = 0;
      const T = 1.15;
      if (D.jt >= 0) { // a leap: up out of the water nose first, over, and back in
        const u = D.jt / T; y = -.5 + Math.sin(u * PI) * D.h; pitch = -Math.cos(u * PI) * .9;
        if (D.splashed) { D.splashed = false; this.splash(x, wl, z, .6); }
        if (D.jt >= T) { D.jt = -rnd(.8, 3.2); D.h = rnd(1.3, 2.3); D.splashed = true; this.splash(x, wl, z, 1); }
      }
      r.root.position.set(x, wl + y, z); r.root.rotation.set(pitch, this.heading, Math.sin(this.t * 2 + D.ox) * .1, 'YXZ');
      r.tail.rotation.x = Math.sin(this.t * 9 + D.oz) * .35;
      r.root.visible = y > -1.1;
    }
    this.chirpT -= dt;
    if (this.chirpT <= 0) { this.chirpT = rnd(1.5, 4); if (this.dist < 40) voice('dolphin', clamp(1 - this.dist / 40, .1, .7)); }
  }
  splash(x, y, z, k) { if (this.dist > 70) return; this.g.fx?.spawn(_v.set(x, y + .1, z), Math.round(6 * k), { colors: ['#ffffff', '#d8eef8'], speed: 2.2, up: 1.2, life: .55, gravity: 8, size: .14, spread: .4 }); }
  remove() { this.dead = true; for (const D of this.list) D.m.root.removeFromParent(); }
}

// ====================================================================== the sea
export class Sea {
  constructor(g, veh) {
    this.g = g; this.veh = veh; this.list = []; this.spawnT = 2; this.overboard = null; this.swimT = 0; this.drift = new THREE.Vector3(); this.tilt = 0;
    this.wade0 = null; this.toastS = -1; this.hints = new Set(); this.calm = false; this.ring = null; this.idle = 0;
    this.on = LIFE !== '0'; this.cool = { dolphin: 3, shark: 8, whale: 10 }; // the first of each a little after she puts out
  }
  get hunted() { return this.list.some((c) => c.kind === 'shark' && !c.dead && c.state !== 'roam' && c.state !== 'leave'); }
  // what the sea's creatures go after: the boat she is in, or V herself in deep water
  target() {
    const p = this.g.player; if (!p || p.dead) return null;
    if (p.boat) return { x: p.boat.pos.x, z: p.boat.pos.z, deep: this.g.world.depthAt(p.boat.pos.x, p.boat.pos.z) > 2.2 };
    if (this.overboard) return { x: p.pos.x, z: p.pos.z, deep: this.g.world.depthAt(p.pos.x, p.pos.z) > 2.2 }; // (a swimmer by the shore is no prey)
    return null;
  }
  harbour(x, z) {
    for (const d of this.g.docks || []) if (Math.abs(d.x - x) < HARBOUR_R && Math.abs(d.z - z) < HARBOUR_R) return true;
    for (const b of this.veh.boats) if (Math.abs(b.home.x - x) < HARBOUR_R * .7 && Math.abs(b.home.z - z) < HARBOUR_R * .7) return true;
    return false;
  }
  hint(key, txt) { if (this.hints.has(key)) return; this.hints.add(key); const f = this.g.flags || {}; if (f['sea_' + key]) return; f['sea_' + key] = 1; this.toast(t(txt), 5200); }
  toast(s, ms) { const g = this.g; if (g.ui?.toast) g.ui.toast(s, ms); else g.S?.toast?.(s, ms); }
  // dev and tests: g.sea.spawn('shark' | 'whale' | 'dolphin', x, z)
  spawn(kind, x, z) {
    const C = kind === 'shark' ? Shark : kind === 'whale' ? Whale : Pod, c = new C(this, x, z);
    this.list.push(c); return c;
  }
  // somewhere out of sight, deep enough, away from harbours (sharks) and from the other big ones
  // (a boat under way meets them ahead, where she will pass close enough to see them; a slow one anywhere around)
  spot(kind, px, pz, ahead) {
    const w = this.g.world, minD = DEEP[kind];
    for (let i = 0; i < 14; i++) {
      // (a shark is never put square in her path: off to one side, where she sees its fin and can bear away)
      const off = kind === 'shark' ? (Math.random() < .5 ? -1 : 1) * rnd(.45, 1.1) : rnd(-.5, .5);
      const a = ahead != null && i < 10 ? ahead + off : rnd(-PI, PI), r = rnd(55, 95), x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r;
      if (!w.inBounds(x, z) || w.depthAt(x, z) < minD) continue;
      let ok = true;
      for (let k = 0; k < 6 && ok; k++) { const b = k / 6 * PI2; if (w.depthAt(x + Math.sin(b) * 12, z + Math.cos(b) * 12) < minD * .7) ok = false; }
      if (!ok || (kind === 'shark' && this.harbour(x, z))) continue;
      if (this.list.some((c) => !c.dead && Math.hypot(c.pos.x - x, c.pos.z - z) < 30)) continue;
      return { x, z };
    }
    return null;
  }
  update(dt) {
    const g = this.g, p = g.player, w = g.world; if (!p) return;
    this.calm = !!g.cutscene || !!w.realm;
    if (w.realm) { this.clear(); this.endOverboard(); return; }
    this.tickOverboard(dt);
    // lost at sea: once she is up again somewhere else, the boat has found its own way home (to its dock, or the island's beach)
    if (this.lostBoat && !p.dead) { const b = this.lostBoat; this.lostBoat = null; if (Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) > 60) this.veh.sendHome?.(b); }
    if (this.tilt) { const b = this.overboard || p.boat; this.tilt *= Math.pow(.02, dt); if (Math.abs(this.tilt) < .003) this.tilt = 0; if (b?.model) b.model.root.rotation.z = Math.sin(g.time * 14) * this.tilt; }
    const at = p.boat ? p.boat.pos : p.pos, px = at.x, pz = at.z;
    for (const c of this.list) { c.dist = Math.hypot(c.pos.x - px, c.pos.z - pz); if (c.dist > 170 && !(c.kind === 'shark' && c.state !== 'roam' && c.state !== 'leave')) { c.remove(); this.cool[c.kind] = Math.max(this.cool[c.kind], 4); } else c.update(dt); }
    for (const k in this.cool) this.cool[k] -= dt;
    if (this.list.some((c) => c.dead)) this.list = this.list.filter((c) => !c.dead);
    // out at sea: keep the water around her alive
    const out = !p.dead && (p.boat || this.overboard) && w.depthAt(px, pz) > 1.6;
    this.idle = out ? 0 : this.idle + dt;
    if (this.idle > 20 && this.list.length) this.clear(); // back on land a while: the sea empties till she sails again
    if (!this.on || !out || (this.spawnT -= dt) > 0) return;
    this.spawnT = LIFE === '2' ? 1 : 2.5;
    const n = (k) => this.list.filter((c) => c.kind === k).length, dep = w.depthAt(px, pz), crowd = LIFE === '2' ? 2 : 1;
    // [kind, how many at once, chance per try, seconds before the next of that kind]: dolphins often, a whale now and then,
    // sharks often enough to matter and never in a crowd
    const want = [['dolphin', crowd, .55, 14], ['shark', (dep > 6 ? 2 : 1) * crowd, .35, 22], ['whale', crowd, dep > 4 ? .3 : .1, 35]];
    const b = p.boat, ahead = b && b.spd > 3 ? b.heading : null;
    for (const [k, max, ch, cd] of want) {
      if (n(k) >= max || this.cool[k] > 0 || Math.random() > ch * (LIFE === '2' ? 3 : 1)) continue;
      const s = this.spot(k, px, pz, ahead); if (s) { this.spawn(k, s.x, s.z); this.cool[k] = (LIFE === '2' ? .25 : 1) * cd * rnd(.7, 1.3); }
    }
  }
  clear() { for (const c of this.list) c.remove(); this.list = []; }

  // ------------------------------------------------------------ overboard
  knockOff(shark) {
    const g = this.g, p = g.player, b = p.boat, w = g.world; if (!b || p.dead) return;
    const ax = b.pos.x - shark.pos.x, az = b.pos.z - shark.pos.z, l = Math.hypot(ax, az) || 1, nx = ax / l, nz = az / l;
    let spot = null;
    for (const k of [1, -1]) for (const r of [4.2, 5.5, 3.4]) { const x = b.pos.x + nx * r * k, z = b.pos.z + nz * r * k; if (!spot && w.depthAt(x, z) > 1.2) spot = { x, z }; }
    spot ||= { x: b.pos.x + nx * 4, z: b.pos.z + nz * 4 };
    this.veh.leaveBoat(true);
    this.overboard = b; this.swimT = 0; this.toastS = -1;
    if (this.wade0 == null) this.wade0 = p.wade;
    p.wade = 99; // the open sea: she can swim anywhere till she is back aboard (Player.wade keeps her out of it otherwise)
    p.pos.set(spot.x, w.ground(spot.x, spot.z), spot.z); p.facing = angTo(spot.x, spot.z, b.pos.x, b.pos.z); p.sync?.();
    this.drift.set(-nx * 2.2, 0, -nz * 2.2); this.tilt = .35;
    _v.set((b.pos.x + spot.x) / 2, (w.waterLevel(spot.x, spot.z) ?? 0) + .3, (b.pos.z + spot.z) / 2);
    g.fx?.spawn(_v, 34, { colors: ['#ffffff', '#e2f2fb', '#bfe0ef'], speed: 5, up: 1.4, life: 1, gravity: 9, size: .22, spread: 1.5 });
    g.shake?.(.55); g.hurtPulse?.(.5); g.flash?.(.08, '#c8323c');
    sfx('splash', 1); sfx('wave_crash', .8); sfx('v_hurt', 1);
    this.ensureRing();
  }
  nearMiss(shark) {
    const g = this.g, b = g.player.boat; if (!b) return;
    _v.set(shark.pos.x, (g.world.waterLevel(shark.pos.x, shark.pos.z) ?? 0) + .3, shark.pos.z);
    g.fx?.spawn(_v, 18, { colors: ['#ffffff', '#e2f2fb'], speed: 4, up: 1.2, life: .8, gravity: 9, size: .2, spread: 1 });
    g.shake?.(.2); this.tilt = .15; sfx('splash', .9);
  }
  tickOverboard(dt) {
    const g = this.g, p = g.player, b = this.overboard; if (!b) return;
    // over when she is back in it, dead, or in the shallows (swum ashore, or carried off by a scene or a fast travel). Not by
    // distance: out of her depth she can only swim while this lasts (Player.wade), so ending it at sea would strand her
    if (p.boat || p.dead || g.world.depthAt(p.pos.x, p.pos.z) < 1.4) {
      const safe = p.boat === b; this.endOverboard(); if (safe) this.toast(t(TXS.safe), 3000);
      return;
    }
    if (!this.calm) this.swimT += dt;
    // the empty boat drifts on a little from the blow
    this.drift.multiplyScalar(Math.pow(.25, dt));
    b.pos.x += this.drift.x * dt; b.pos.z += this.drift.z * dt; this.veh.placeBoat?.(b);
    const left = Math.max(0, Math.ceil(SWIM_T - this.swimT));
    if (left !== this.toastS) { this.toastS = left; this.toast(t(TXS.overboard(left)), 1600); }
    if (this.ring) {
      const k = .5 + .5 * Math.sin(g.time * 7);
      this.ring.position.set(b.pos.x, (g.world.waterLevel(b.pos.x, b.pos.z) ?? 0) + .08, b.pos.z); this.ring.visible = true;
      this.ring.scale.setScalar(1 + k * .15); this.ring.material.opacity = .55 + k * .35;
      this.ring.material.color.set(this.swimT > SWIM_T * .6 ? '#ff5a3a' : '#ffd04a');
    }
  }
  endOverboard() {
    const p = this.g.player;
    if (this.wade0 != null && p) { p.wade = this.wade0; this.wade0 = null; }
    if (this.overboard && this.toastS >= 0) this.g.ui?.hideToast?.(); // the countdown goes with her
    this.overboard = null; this.swimT = 0; this.toastS = -1; if (this.ring) this.ring.visible = false;
  }
  ensureRing() {
    if (this.ring) return;
    const m = new THREE.Mesh(new THREE.RingGeometry(3, 3.5, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd04a', transparent: true, opacity: .8, depthWrite: false, fog: false }));
    m.renderOrder = 4; m.visible = false; this.g.scene.add(m); this.ring = m;
  }
  // the T prompt while she swims beside her boat (vehicles.js prompt)
  climbLabel(b) { return this.overboard === b ? TXS.climb : null; }
  onBoard(b) {
    const p = this.g.player;
    if (p && (p.swimming || p.anim?.skill?.id === 'swim')) { p.swimming = p.swimWas = false; p.anim.skill = null; } // out of the water: no swim pose on the bench
    if (this.overboard === b) { this.endOverboard(); this.toast(t(TXS.safe), 3000); }
  }
  killV(by, kind) {
    const g = this.g, p = g.player; if (!p || p.dead) return;
    if (g.godmode) { this.swimT = -30; return; } // (god mode: nothing happens, the shark leaves; she still has to climb back in)
    this.lostBoat = p.boat || this.overboard || null; // sent home once she is up again (update)
    g.deathNote = kind === 'whale' ? TXS.deathWhale : TXS.deathShark; // main.js shows it on the game-over card when it knows it
    const at = p.boat ? p.boat.pos : p.pos;
    if (kind === 'shark') g.fx?.spawn(_v.set(at.x, (g.world.waterLevel(at.x, at.z) ?? 0) + .2, at.z), 30, { colors: ['#c8323c', '#7a0c14', '#ffffff'], speed: 3, up: 1, life: 1.1, gravity: 6, size: .2, spread: 1 });
    else { this.tilt = .6; g.shake?.(.8); }
    voice('sting', 1);
    p.inv = 0; p.block = false;
    p.damage(p.hero.maxHp * 10 + 999, by.pos.clone(), { heavy: true, pierce: true }); // (pierce: through her grace after a blow, entities.js HURT_GRACE)
    if (!p.dead) { g.deathNote = null; this.lostBoat = null; this.swimT = -30; } // (an undying cheat): she lives, the shark has had its go
  }
}
