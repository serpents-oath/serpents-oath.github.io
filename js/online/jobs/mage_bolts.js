// BETA ONLINE ONLY. Roy 30.10: "no attack should look like, or be in the style of, another one". The mage's basic spells all
// flew as the same glowing orb in another colour (mage.js launch: orbMesh + a two-colour mote trail + the same 12-mote burst).
// Here each one gets its own projectile, flight, trail, landing and voice, told from its myth; mage.js keeps the path, the
// homing, the speed and the hit test exactly as they were (b.pos), so timing, hitboxes and damage do not move: only the mesh
// is drawn off the path (a serpent's sway, a shard's tumble, a lightning jag), and only by a few tens of centimetres.
//   LOOKS[shape] = { make(o) -> Object3D (a clone of a cached template: no new geometry per shot), fly(b, dt, side) -> offset
//                    from the path (a THREE.Vector3, or null), trail(g, b), land(g, b, at), snd: [name, vol, opts] at launch,
//                    hit: [name, vol] at landing }
//   SHAPE_OF[skill id] / SHAPE_OF_EL[element]: which look a spell flies with (the triad and the twin bolt take their element's)
import * as THREE from '../../three.module.min.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, TAU = PI * 2;
const mats = new Map(), geos = new Map(), tpls = new Map();
const glow = (color, op = .9) => { const k = color + op; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); return mats.get(k); };
const solid = (color) => { const k = 's' + color; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color, fog: false })); return mats.get(k); };
const geo = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const mesh = (G, M, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(G, M); m.position.set(x, y, z); parent?.add(m); return m; };
const SC = 1.6; // (the old orb read as a dot at the game's camera distance: each figure is drawn a little larger so its shape reads)
const tpl = (k, f) => { if (!tpls.has(k)) { const o = f(); o.scale.setScalar(SC); tpls.set(k, o); } return tpls.get(k).clone(); };
const sph = (r) => geo('s' + r, () => new THREE.SphereGeometry(r, 8, 6));
const _side = V3();
// the path's sideways unit (flat), for a sway across the flight
const sideOf = (dir) => _side.set(dir.z, 0, -dir.x).normalize();
const spawn = (g, at, n, o) => g.fx?.spawn?.(at.clone ? at.clone() : V3(at.x, at.y, at.z), n, o);
const face = (obj, dir) => { obj.lookAt(obj.position.x + dir.x, obj.position.y + dir.y, obj.position.z + dir.z); }; // a template's +z along the flight

export const LOOKS = {
  // Serpent Dart (Asclepius' serpent): a little green snake, a head and four segments that sway across the flight like a
  // swimming snake; it drips venom, lands in a green splash of falling drops and a hiss
  serpent: {
    make() { return tpl('serpent', () => { const g = new THREE.Group(); const head = mesh(geo('snH', () => new THREE.SphereGeometry(.13, 8, 6).scale(1, .8, 1.5)), solid('#2a8a4a'), g); head.name = 'head'; mesh(sph(.035), solid('#fff27a'), head, .06, .05, .1); mesh(sph(.035), solid('#fff27a'), head, -.06, .05, .1); for (let i = 1; i <= 4; i++) { const s = mesh(sph(.1 - i * .015), i % 2 ? solid('#5aff8a') : solid('#2a8a4a'), g, 0, 0, -i * .17); s.name = 'seg' + i; } mesh(sph(.2), glow('#5aff8a', .35), g); return g; }); },
    fly(b) { face(b.m, b.dir); const k = b.t * 22, sd = sideOf(b.dir); for (let i = 1; i <= 4; i++) { const s = b.m.getObjectByName('seg' + i); if (s) s.position.x = Math.sin(k - i * 1.1) * .16; } return sd.multiplyScalar(Math.sin(k) * .12); },
    trail(g, b) { if (Math.random() < .55) spawn(g, b.m.position, 1, { colors: ['#5aff8a', '#2a8a4a'], speed: .2, gravity: 4, life: .4, size: .06 }); },
    land(g, b, at) { spawn(g, at, 10, { colors: ['#5aff8a', '#2a8a4a', '#c8ff8a'], speed: 2.4, gravity: 7, life: .5, size: .09, spread: .5 }); g.skillFx?.ring?.(V3(at.x, at.y - .9, at.z), { r0: .2, r1: 1.1, color: '#5aff8a', life: .3 }); },
    snd: ['sfx_004_hiss', .45], hit: ['venom_splash', .5],
  },
  // Laurel Dart (Apollo's laurel): a spinning wreath of gold-green leaves, flat to the ground, that sheds leaves as it flies
  // and bursts into a ring of leaves and a soft gold shimmer
  laurel: {
    make() { return tpl('laurel', () => { const g = new THREE.Group(), w = new THREE.Group(); w.name = 'wreath'; g.add(w); const lg = geo('leaf', () => new THREE.SphereGeometry(.07, 6, 4).scale(.55, .2, 1.4)); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, l = mesh(lg, solid(i % 2 ? '#8ac83a' : '#d8b040'), w, Math.sin(a) * .2, 0, Math.cos(a) * .2); l.rotation.y = a + .9; } mesh(sph(.06), glow('#ffd04a', .9), g); mesh(sph(.24), glow('#ffd04a', .22), g); return g; }); },
    fly(b, dt) { const w = b.m.getObjectByName('wreath'); if (w) { w.rotation.y += dt * 16; w.rotation.x = Math.sin(b.t * 6) * .25; } return null; },
    trail(g, b) { if (Math.random() < .4) spawn(g, b.m.position, 1, { colors: ['#8ac83a', '#d8b040'], speed: .5, gravity: 1.2, life: .7, size: .08 }); },
    land(g, b, at) { spawn(g, at, 9, { colors: ['#8ac83a', '#d8b040', '#fff2a0'], speed: 2, gravity: 1.5, life: .8, size: .1, spread: .3 }); g.skillFx?.ring?.(V3(at.x, at.y, at.z), { r0: .2, r1: .9, color: '#ffd04a', life: .35, flat: false }); },
    snd: ['thread', .5], hit: ['block_shield', .35],
  },
  // Elysian Dart (the Isles of the Blessed): a long thin needle of white light, dead straight and still, leaving a fine
  // streak; it lands in a small white star (a flat cross of light) and a rising mote
  elysian: {
    make() { return tpl('elysian', () => { const g = new THREE.Group(); mesh(geo('needle', () => new THREE.CylinderGeometry(.018, .045, .9, 6).rotateX(PI / 2)), glow('#ffffff', 1), g); mesh(geo('needleG', () => new THREE.CylinderGeometry(.05, .1, 1.3, 6).rotateX(PI / 2)), glow('#fff2c0', .35), g, 0, 0, -.15); return g; }); },
    fly(b) { face(b.m, b.dir); return null; },
    trail(g, b) { spawn(g, b.m.position, 1, { colors: ['#ffffff', '#fff2c0'], speed: 0, gravity: 0, life: .22, size: .05 }); },
    land(g, b, at) { const s = new THREE.Group(); const M = glow('#ffffff', .95).clone(); for (const r of [0, PI / 2]) mesh(geo('starBar', () => new THREE.PlaneGeometry(1.4, .09)), M, s).rotation.z = r; s.position.copy(at); g.skillFx?.add?.(s, .3, (e, k, dt, cam) => { if (cam) s.quaternion.copy(cam.quaternion); s.scale.setScalar(.4 + k * 1.2); M.opacity = .95 * (1 - k); if (k >= 1) M.dispose(); }); spawn(g, at, 4, { colors: ['#ffffff', '#fff2c0'], speed: .6, gravity: -2, life: .7, size: .07 }); },
    snd: ['sfx_054_twinkle', .55], hit: ['sfx_054_ping', .5],
  },
  // Moonfire Bolt (Hecate's moon): a silver-violet crescent that wheels end over end as it flies, shedding slow pale motes
  moon: {
    make() { return tpl('moon', () => { const g = new THREE.Group(), c = new THREE.Group(); c.name = 'cres'; g.add(c); mesh(geo('cres', () => new THREE.TorusGeometry(.2, .055, 5, 14, PI * 1.25)), glow('#e8e0ff', .95), c).rotation.z = -PI * .62; mesh(geo('cresG', () => new THREE.TorusGeometry(.2, .12, 5, 14, PI * 1.25)), glow('#c88aff', .4), c).rotation.z = -PI * .62; return g; }); },
    fly(b, dt) { face(b.m, b.dir); const c = b.m.getObjectByName('cres'); if (c) c.rotation.x += dt * 14; return null; },
    trail(g, b) { if (Math.random() < .5) spawn(g, b.m.position, 1, { colors: ['#c9cfdc', '#c88aff'], speed: .1, gravity: -.4, life: .6, size: .06 }); },
    land(g, b, at) { spawn(g, at, 8, { colors: ['#c88aff', '#c9cfdc', '#ffffff'], speed: 2.2, gravity: 0, life: .4, size: .09 }); },
    snd: ['glass', .3], hit: ['orb_hit', .7],
  },
  // Chaos Shard (the void before the world): a black crystal edged in magenta, tumbling on every axis and jerking off its
  // line; its trail flickers through the three elements and it shatters into dark splinters
  chaos: {
    make() { return tpl('chaos', () => { const g = new THREE.Group(), s = new THREE.Group(); s.name = 'shard'; g.add(s); mesh(geo('shard', () => new THREE.OctahedronGeometry(.16).scale(.7, 1.6, .7)), solid('#1a0c24'), s); mesh(geo('shardE', () => new THREE.OctahedronGeometry(.2).scale(.7, 1.6, .7)), glow('#ff5ad8', .45), s); return g; }); },
    fly(b, dt) { const s = b.m.getObjectByName('shard'); if (s) { s.rotation.x += dt * 11; s.rotation.y += dt * 7; } const n = Math.floor(b.t * 14); return sideOf(b.dir).multiplyScalar(((n * 7919) % 11 / 10 - .5) * .22).add(V3(0, ((n * 104729) % 7 / 6 - .5) * .14, 0)); },
    trail(g, b) { const C = [['#ff8a3a', '#ffe06a'], ['#bff0ff', '#ffffff'], ['#bfe4ff', '#8ac8ff']][Math.floor(b.t * 12) % 3]; spawn(g, b.m.position, 1, { colors: [C[0], '#ff5ad8'], speed: .5, gravity: 0, life: .3, size: .08 }); },
    land(g, b, at) { spawn(g, at, 10, { colors: ['#1a0c24', '#ff5ad8', '#2a1438'], speed: 3.6, gravity: 5, life: .45, size: .1 }); spawn(g, at, 6, { colors: ['#ff8a3a', '#bff0ff', '#bfe4ff'], speed: 2, gravity: 0, life: .35, size: .08 }); },
    snd: ['void_hum', .35], hit: ['glass', .6],
  },
  // the elements (the Triad's three and the Twin Bolt's pair): each its own projectile
  fire: { // an ember: a flickering four-sided flame point with sparks that fall away
    make() { return tpl('fire', () => { const g = new THREE.Group(), f = new THREE.Group(); f.name = 'flame'; g.add(f); mesh(geo('ember', () => new THREE.ConeGeometry(.1, .32, 4).rotateX(-PI / 2)), glow('#ffe06a', 1), f); mesh(geo('emberG', () => new THREE.ConeGeometry(.17, .5, 5).rotateX(-PI / 2)), glow('#ff8a3a', .55), f, 0, 0, -.06); return g; }); },
    fly(b) { face(b.m, b.dir); const f = b.m.getObjectByName('flame'); if (f) { const s = .85 + Math.sin(b.t * 41) * .15 + Math.random() * .1; f.scale.set(s, s, 1 + Math.random() * .3); } return null; },
    trail(g, b) { if (Math.random() < .7) spawn(g, b.m.position, 1, { colors: ['#ff8a3a', '#ffe06a', '#c83a10'], speed: .6, gravity: 2.2, life: .35, size: .06 }); },
    land(g, b, at) { spawn(g, at, 9, { colors: ['#ff8a3a', '#ffe06a', '#c83a10'], speed: 2.6, gravity: -1.5, life: .45, size: .1 }); },
    snd: ['fire', .25], hit: ['proc_burn', .5],
  },
  ice: { // a frost needle: a long pale crystal pointing down its flight, a frost dust trail; it breaks with a crack
    make() { return tpl('ice', () => { const g = new THREE.Group(); mesh(geo('icicle', () => new THREE.OctahedronGeometry(.1).scale(.8, .8, 3.2)), solid('#dff8ff'), g); mesh(geo('icicleG', () => new THREE.OctahedronGeometry(.15).scale(.8, .8, 2.6)), glow('#bff0ff', .4), g); return g; }); },
    fly(b) { face(b.m, b.dir); b.m.rotateZ(b.t * 3); return null; },
    trail(g, b) { if (Math.random() < .5) spawn(g, b.m.position, 1, { colors: ['#ffffff', '#bff0ff'], speed: .15, gravity: .6, life: .5, size: .05 }); },
    land(g, b, at) { spawn(g, at, 8, { colors: ['#ffffff', '#bff0ff', '#8ad8ff'], speed: 2.8, gravity: 6, life: .4, size: .08 }); },
    snd: ['frost', .3], hit: ['proc_chill', .5],
  },
  lightning: { // a spark that does not fly straight: it jags left and right of its line in sharp steps, with a crackle
    make() { return tpl('lightning', () => { const g = new THREE.Group(); mesh(geo('spark', () => new THREE.OctahedronGeometry(.1)), glow('#ffffff', 1), g); mesh(geo('sparkG', () => new THREE.OctahedronGeometry(.22)), glow('#8ac8ff', .5), g); return g; }); },
    fly(b) { const n = Math.floor(b.t * 18); b.m.rotation.set(n, n * 2, 0); return sideOf(b.dir).multiplyScalar((n % 2 ? 1 : -1) * (.1 + (n * 31 % 5) * .03)); },
    trail(g, b) { spawn(g, b.m.position, 1, { colors: ['#ffffff', '#bfe4ff'], speed: 1.6, gravity: 0, life: .12, size: .05 }); },
    land(g, b, at) { spawn(g, at, 8, { colors: ['#ffffff', '#bfe4ff', '#8ac8ff'], speed: 4, gravity: 0, life: .2, size: .07 }); },
    snd: ['proc_chain', .3], hit: ['thunder_bolt', .3],
  },
  void: { // a small dark hole ringed in violet that swallows light (the twin bolt before any element is cast)
    make() { return tpl('void', () => { const g = new THREE.Group(); mesh(sph(.1), solid('#120a1e'), g); const r = mesh(geo('vring', () => new THREE.TorusGeometry(.16, .03, 4, 14)), glow('#b08aff', .9), g); r.name = 'ring'; return g; }); },
    fly(b, dt) { const r = b.m.getObjectByName('ring'); if (r) { r.rotation.x += dt * 5; r.rotation.y += dt * 8; } return null; },
    trail(g, b) { if (Math.random() < .6) spawn(g, b.m.position, 1, { colors: ['#b08aff', '#2a1438'], speed: .3, gravity: 0, life: .3, size: .07 }); },
    land(g, b, at) { spawn(g, at, 9, { colors: ['#b08aff', '#e0ccff', '#2a1438'], speed: -2.5, gravity: 0, life: .35, size: .1, spread: 1.2 }); },
    snd: ['ward_drain', .25], hit: ['orb_hit', .7],
  },
};
// the Twin Bolt flies as a pair bound together: its look is its element's, with a small twin circling it (twin: true)
export function twinOf(obj, color) { const s = mesh(sph(.06), glow(color, .95), obj); s.name = 'twin'; return obj; }
export function twinFly(b) { const s = b.m.getObjectByName('twin'); if (s) { const a = b.t * 18; s.position.set(Math.sin(a) * .28, Math.cos(a) * .28, 0); } }
export const SHAPE_OF = { mag_moonfire_bolt: 'moon', mag_chaos_shard: 'chaos', heal_serpent_dart: 'serpent', heal_laurel_dart: 'laurel', heal_elysian_dart: 'elysian' };
const _off = V3();
// one frame of a bolt's look: places the mesh at its path point plus the look's offset, and drops its trail
export function flyLook(g, b, dt) {
  const L = LOOKS[b.shape]; if (!L) return false;
  const off = L.fly(b, dt); b.m.position.copy(b.pos); if (off) b.m.position.add(_off.copy(off));
  if (b.twin) twinFly(b);
  L.trail(g, b);
  return true;
}
