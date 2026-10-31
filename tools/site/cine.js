// Page-side director of the launcher's cinematic (tools/site/cinematic.mjs): Val walks through the snow of Olympus, the
// scrub of southern Crete and the woods, then fights the giants. Same contract as directors.js: the recorder opens the
// game, imports this module, awaits setup(opts) and calls the returned tick(i, n) before each captured frame, with the
// virtual clock (vclock.js) running. Everything is the real game (its world, its giants, its skills and their effects);
// only the camera, the light and a little snowfall are the director's. Nothing here is loaded by the game itself.
import * as THREE from '../../js/three.module.min.js';
import { input } from '../../js/input.js';
import * as T from '../../js/terrain.js';
import { renderHooks } from '../../js/render.js';

const g = () => window.__g;
const V = () => window.__vclock;
const log = (...a) => console.log('[site]', ...a);
const TAU = Math.PI * 2;
const opt = async (p) => { try { return await import(p); } catch (e) { return null; } };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease2 = (x) => { x = clamp01(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const ground = (x, z) => g().world.ground(x, z);

// ---------------------------------------------------------------- shared
function hideCss(list, id = '__rec_hide') {
  let st = document.getElementById(id);
  if (!st) { st = document.createElement('style'); st.id = id; document.head.appendChild(st); }
  st.textContent = list.length ? `${list.join(', ')} { display: none !important; }` : '';
}
function quiet() {
  const G = g();
  G.noSave = true;
  G.flags.mountHelp = 1; if (G.vehicles) G.vehicles.helpDue = false;
  if (G.ui) { G.ui.tip = () => {}; G.ui.tipSeen = () => true; }
  if (G.S) G.S.toast = () => {};
  for (const o of document.querySelectorAll('.overlay')) { try { G.ui.closeOverlay(o.id); } catch (e) { o.remove(); } }
  G.paused = false;
}
async function steps(n, skipDraw = false) { V().skipDraw = skipDraw; for (let i = 0; i < n; i++) await V().step(); V().skipDraw = false; }
function clearFoes() {
  const G = g();
  for (const e of G.enemies) { try { e.disengage?.(); e.dispose(); } catch (err) { e.dead = true; e.rig?.root?.removeFromParent(); } }
  G.enemies = [];
  for (const el of document.querySelectorAll('.bossbar')) el.hidden = true;
}
function stopWorldSpawns() {
  const G = g();
  if (G.spawner) { G.spawner.update = () => {}; G.spawner.reset?.(); }
  if (G.roamers) G.roamers.update = () => {};
  if (G.encounters) G.encounters.update = () => {};
  if (G.knights) G.knights.update = () => {};
  if (G.hamadryads) G.hamadryads.update = () => {};
}
function stickTo(dx, dz, mag = 1) {
  const l = Math.hypot(dx, dz) || 1, y = g().cam.yawCur; dx /= l; dz /= l;
  input.stick.x = (Math.cos(y) * dx - Math.sin(y) * dz) * mag; input.stick.y = (Math.sin(y) * dx + Math.cos(y) * dz) * mag;
}
function stickOff() { input.stick.x = input.stick.y = 0; input.attackHeld = false; }
function setHour(h, rain = 0) { const sky = g().world.sky; sky.hour = h; sky.frozen = true; if (g().weather) { g().weather.force = rain > 0; g().weather.want = rain; g().weather.k = rain; } }

// ---------------------------------------------------------------- the camera: a shot sets the place and the aim each frame
const cam = { fov0: 30, fog: null, dof: 0 };
function camSet(pos, look, fov) {
  const G = g(), c = G.cam;
  c.mode = 'manual'; c.locked = false; c.k = 1e3; c.kT = -99;
  c.tPos.copy(pos); c.tLook.copy(look); c.pos.copy(pos); c.look.copy(look);
  if (fov && Math.abs(G.R.camera.fov - fov) > 1e-3) { G.R.camera.fov = fov; G.R.camera.updateProjectionMatrix(); }
}
function cut() { g().camCut = true; }
// fog: the game pulls the haze in to 75 m past the point looked at; the wide shots want the far hills
renderHooks.pre.push(() => {
  const G = g(); if (!G || !cam.fog) return;
  const cd = G.R.camera.position.distanceTo(G.cam.look);
  G.scene.fog.near = cd + cam.fog[0]; G.scene.fog.far = cd + cam.fog[1];
  G.R.post.uniforms.fogN.value = G.scene.fog.near + (G.scene.fog.far - G.scene.fog.near) * .35; G.R.post.uniforms.fogF.value = G.scene.fog.far * .97;
});

// ---------------------------------------------------------------- snowfall: soft flakes drifting round the camera
let snow = null;
function makeSnow() {
  const N = 1400, B = 26, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 2 * B; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = (Math.random() - .5) * 2 * B; vel[i * 3] = .4 + Math.random() * .5; vel[i * 3 + 1] = 1 + Math.random() * .9; vel[i * 3 + 2] = Math.random() * 6.28; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: '#f4f8ff', size: 2.5 * Math.max(1, innerWidth / 640), sizeAttenuation: false, transparent: true, opacity: .85, depthWrite: false, fog: false });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 9; pts.visible = false;
  g().scene.add(pts);
  snow = { pts, pos, vel, N, B, c: new THREE.Vector3(), t: 0 };
}
function snowStep(dt, on) {
  if (!snow) makeSnow();
  snow.pts.visible = !!on; if (!on) return;
  const G = g(), c = G.cam.look, { pos, vel, N, B } = snow; snow.t += dt;
  const gy = ground(c.x, c.z);
  for (let i = 0; i < N; i++) {
    const j = i * 3;
    pos[j + 1] -= vel[j + 1] * dt; pos[j] += (Math.sin(snow.t * .7 + vel[j + 2]) * .5 + .6) * dt; pos[j + 2] += Math.cos(snow.t * .5 + vel[j + 2]) * .3 * dt;
    if (pos[j + 1] < -1) { pos[j + 1] += 19; }
    if (pos[j] > B) pos[j] -= 2 * B; else if (pos[j] < -B) pos[j] += 2 * B;
    if (pos[j + 2] > B) pos[j + 2] -= 2 * B; else if (pos[j + 2] < -B) pos[j + 2] += 2 * B;
  }
  snow.pts.position.set(c.x, gy, c.z);
  snow.pts.geometry.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- set-up common to the probe and the film
export async function prep() {
  const G = g(); quiet(); stopWorldSpawns(); clearFoes();
  hideCss(['#ui', '#nametags', '.bossbar', '#toast', '#banner', '#notes', '#itemfeed', '#prompt', '#objarrow', '.hud-start', '.hud-end', '#dialog', '#narr']);
  cam.fov0 = G.R.camera.fov;
  G.hero.hp = G.hero.maxHp;
}

// probe: one still of a place. s: {x, z, hour, yaw (camera bearing from her), dist, h, lookH, fov, fog, face, snow, rain}
export async function probe(s) {
  const G = g(), p = G.player;
  if (s.x != null) { await G.teleport(s.x, s.z); }
  setHour(s.hour ?? 10, s.rain || 0);
  cam.fog = s.fog || null;
  p.facing = s.face ?? 0; p.rig.root.rotation.y = p.facing;
  const at = () => {
    const a = s.yaw ?? 0, d = s.dist ?? 12, x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
    const y = Math.max(ground(x, z) + 1, p.pos.y + (s.h ?? 3));
    camSet(new THREE.Vector3(x, y, z), new THREE.Vector3(p.pos.x, p.pos.y + (s.lookH ?? 1.2), p.pos.z), s.fov ?? 30);
  };
  clearFoes();
  for (const f of s.spawn || []) { try { const e = G.spawnEnemy(f.type, p.pos.x + f.dx, p.pos.z + f.dz, { level: f.level || 60, mgr: G.roamers, facing: Math.atan2(-f.dx, -f.dz) }); e.facing = Math.atan2(-f.dx, -f.dz); } catch (err) { log('spawn', f.type, err.message); } }
  at(); cut();
  await steps(s.warm ?? 120, true);
  for (let i = 0; i < 8; i++) { at(); snowStep(1 / 30, s.snow); await V().step(); }
  const h = p.pos.y, b = T.biomeAt(p.pos.x, p.pos.z, h, 0);
  return { x: Math.round(p.pos.x), z: Math.round(p.pos.z), h: +h.toFixed(1), biome: Object.keys(T.B).find((k) => T.B[k] === b) };
}

// ================================================================ the film
// A shot: sec long; at [x, z] (or carry on from the shot before: cont); her heading (radians, 0 = +z); hour; walk (m/s);
// cam: a (the camera's bearing from her, relative to her heading, or for a fight to the foe), d (distance), h (height
// over her feet), look (height looked at), fov; each a value or [from, to] eased over the shot. fade: [in, out] seconds
// through black. fight: {type, d, hpK} a giant set before her; casts: [[seconds, skill id], ...]
const P_SNOW = [-1126, -4034], P_SAND = [2546, 1658], P_FOREST = [-858, -4258], P_ASH = [2622, 1702], P_SNOW2 = [-1150, -4062];
// Roy 31.10, the re-cut: the camera stands about halfway between the first cut's close shots and the play camera (which
// is ~29 m from her at a 56 degree pitch at 4:3), so ~15-20 m out and 5-9 m up; quicker fades, shorter walks, longer fights
export const SHOTS = [
  { id: 'snow_a', sec: 3.4, at: P_SNOW, head: Math.PI, hour: 9.6, walk: 2.5, snow: true, fog: [34, 150], fade: [.4, 0],
    cam: { a: [.5, .2], d: [19, 16], h: [8, 6.5], look: 1.2, fov: 30 } },
  { id: 'snow_b', sec: 2.6, cont: true, walk: 2.5, snow: true, fog: [34, 150], fade: [0, .15],
    cam: { a: [-1.2, -1.6], d: 15, h: [6, 5], look: 1.3, fov: 28 } },
  { id: 'sand_a', sec: 3, at: P_SAND, head: -.55, hour: 17.1, walk: 2.5, fog: [38, 160], fade: [.15, 0],
    cam: { a: [1.9, 1.5], d: [18, 15.5], h: [7, 5.5], look: 1.2, fov: 30 } },
  { id: 'sand_b', sec: 2.6, cont: true, walk: 2.5, fog: [38, 160], fade: [0, .15],
    cam: { a: [-.7, -.35], d: [15, 13.5], h: [4.5, 3.5], look: 1.5, fov: 28 } },
  { id: 'forest_a', sec: 3.2, at: P_FOREST, head: .8, hour: 8.4, walk: 2.4, fade: [.15, 0],
    cam: { a: [1.5, 1.2], d: 17, h: [7, 6], look: 1.2, fov: 30 } },
  { id: 'boar', sec: 8.5, cont: true, fade: [0, .15], fight: { type: 'giant_erymanthos', d: 15, hpK: 60 }, casts: [[1.0, 'thunder'], [3.6, 'crescent'], [6.1, 'quake']],
    cam: { a: [Math.PI + .4, Math.PI + .1], d: [19, 17], h: [8, 7], look: 2, lookK: .5, fov: 32 } },
  { id: 'lykaon', sec: 8.5, at: P_SNOW2, head: 0, hour: 12.5, snow: true, fog: [34, 150], fade: [.15, .15], fight: { type: 'giant_lykaon', d: 14, hpK: 60 }, casts: [[.9, 'fireball'], [3.4, 'chain'], [5.9, 'meteor']],
    cam: { a: [Math.PI + .4, Math.PI + .12], d: [18, 16.5], h: [8, 6.5], look: 2.2, lookK: .5, fov: 32 } },
  { id: 'cyclops', sec: 10, at: P_ASH, head: -.4, hour: 18.25, fog: [38, 160], fade: [.15, .8], fight: { type: 'giant_polyphemos', d: 15, hpK: 60 }, casts: [[.9, 'hellfire'], [3.1, 'wave'], [5.3, 'oath']],
    cam: { a: [Math.PI - .5, Math.PI + .3], d: [16, 20], h: [6, 9.5], look: 3, lookK: .45, fov: 32 } },
];
const val = (v, k) => (Array.isArray(v) ? lerp(v[0], v[1], k) : v);

let film = null;
function fadeEl() {
  let el = document.getElementById('__rec_fade');
  if (!el) { el = document.createElement('div'); el.id = '__rec_fade'; Object.assign(el.style, { position: 'fixed', inset: '0', background: '#000', zIndex: 2147483646, pointerEvents: 'none', opacity: '0' }); document.body.appendChild(el); }
  return el;
}
async function wearSet(setId, rarity = 'l', weaponCat = 'sword1', armour = true) {
  const G = g(), H = G.hero, C = await opt('../../js/catalog.js'); if (!C?.makeId) return null;
  const suf = rarity === 'l' ? 2 : rarity === 'e' ? 1 : 0;
  const W = C.makeId(`set_${setId}_${weaponCat}`, null, suf);
  if (W && H.addWeapon(W) !== false) { try { G.player.equip(W); } catch (e) { log('equip', e.message); } }
  if (!armour) { for (const k of Object.keys(H.gear)) H.gear[k] = null; G.player.wearGear?.(); return { weapon: H.weapon, gear: { ...H.gear } }; }
  for (const cat of ['helmet', 'body', 'boots', 'wings', 'shield']) { const id = C.makeId(`set_${setId}_${cat}`, null, suf); if (!id) continue; H.addGear(id); H.wear(id); }
  G.player.wearGear?.();
  return { weapon: H.weapon, gear: { ...H.gear } };
}

// the re-cut stands the camera 15-20 m out, where a tree or a bush can come between it and her: turn the shot's bearing by
// the smallest step that keeps the line from the camera to what it looks at clear (main.js camPathHit) at its start,
// middle and end (her walk, or the giant ahead of her, taken into account)
function clearBearing(s) {
  const G = g(), p = G.player, c = s.cam; if (!G.camPathHit) return 0;
  const head = film.head, foeD = s.fight ? s.fight.d * (c.lookK ?? .45) : 0;
  for (const dl of [0, .2, -.2, .4, -.4, .6, -.6, .85, -.85, 1.1, -1.1, 1.4, -1.4]) {
    let clear = true;
    for (const k of [0, .35, .7, 1]) {
      const q = ease2(k), walk = (s.walk || 0) * s.sec * k;
      const ax = p.pos.x + Math.sin(head) * walk, az = p.pos.z + Math.cos(head) * walk;
      const lx = ax + Math.sin(head) * foeD, lz = az + Math.cos(head) * foeD;
      const a = head + val(c.a, q) + dl, d = val(c.d, q), x = ax + Math.sin(a) * d, z = az + Math.cos(a) * d;
      const gy = p.pos.y, y = Math.max(ground(x, z) + .35, gy + val(c.h, q));
      const look = new THREE.Vector3(lx, Math.max(ground(lx, lz), gy) + val(c.look, q), lz);
      const her = new THREE.Vector3(ax, ground(ax, az) + 1.2, az);
      const cp = new THREE.Vector3(x, y, z);
      if (G.camPathHit(cp, look) || G.camPathHit(cp, her)) { clear = false; break; }
    }
    if (clear) { log('bearing', s.id, dl); return dl; }
  }
  log('bearing', s.id, 'none clear'); return 0;
}

// once, before the first shot
export async function setup(o = {}) {
  await prep();
  const G = g(), H = G.hero;
  if (o.set) log('wear', JSON.stringify(await wearSet(o.set, o.rarity || 'l', o.weapon || 'sword1', o.armour !== false)));
  film = { fps: o.fps || 30, sm: null };
  fadeEl();
  return SHOTS.map((s) => ({ id: s.id, n: Math.round(s.sec * film.fps) }));
}

// readies shot j; returns its frame count. tick(i, n) is then set on window.__tick
export async function shot(j) {
  const G = g(), p = G.player, H = G.hero, s = SHOTS[j], fps = film.fps, n = Math.round(s.sec * fps);
  quiet(); stickOff();
  if (!s.cont) {
    clearFoes(); p.walkTarget = false;
    await G.teleport(s.at[0], s.at[1]);
    film.head = s.head; p.facing = s.head; p.rig.root.rotation.y = s.head;
  }
  if (s.hour != null) setHour(s.hour, s.rain || 0);
  cam.fog = s.fog || null;
  snowStep(0, !!s.snow);
  let foe = null;
  // the giant: set before her, awake and coming; tough enough to last the shot
  const spawnFoe = () => {
    if (!s.fight) return;
    const a = film.head, d = s.fight.d;
    const x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
    try {
      foe = G.spawnEnemy(s.fight.type, x, z, { level: Math.max(1, H.level), mgr: G.roamers, facing: a + Math.PI });
      foe.facing = a + Math.PI; foe.maxHp *= s.fight.hpK || 30; foe.hp = foe.maxHp;
      foe.engage?.();
    } catch (e) { log('spawn', s.fight.type, e.message); }
    film.foe = foe; film.sm = null;
  };
  film.foe = null; film.sm = null;
  for (const [, id] of s.casts || []) if (!H.skills.includes(id)) log('skill not known', id);
  // the camera for frame i of n
  const camAt = (k) => {
    const c = s.cam, q = ease2(k);
    let ax, az, base, look;
    if (s.fight && foe && !foe.dead) {
      const sm = film.sm || (film.sm = { x: p.pos.x, z: p.pos.z, fx: foe.pos.x, fz: foe.pos.z });
      const w = 1 - Math.exp(-2.2 / fps); // the anchors follow softly: no jitter from her steps and swings
      sm.x += (p.pos.x - sm.x) * w; sm.z += (p.pos.z - sm.z) * w; sm.fx += (foe.pos.x - sm.fx) * w; sm.fz += (foe.pos.z - sm.fz) * w;
      base = Math.atan2(sm.fx - sm.x, sm.fz - sm.z);
      const lk = c.lookK ?? .45;
      ax = sm.x; az = sm.z; look = new THREE.Vector3(lerp(sm.x, sm.fx, lk), 0, lerp(sm.z, sm.fz, lk));
    } else {
      base = film.head; ax = p.pos.x; az = p.pos.z; look = new THREE.Vector3(ax, 0, az);
    }
    const a = base + val(c.a, q) + (film.delta || 0), d = val(c.d, q), x = ax + Math.sin(a) * d, z = az + Math.cos(a) * d;
    const gy = p.pos.y, y = Math.max(ground(x, z) + .35, gy + val(c.h, q));
    look.y = Math.max(ground(look.x, look.z), gy) + val(c.look, q);
    camSet(new THREE.Vector3(x, y, z), look, val(c.fov, q));
  };
  const casts = (s.casts || []).map(([t, id]) => [Math.round(t * fps), id]);
  const fade = fadeEl(), [fi, fo] = s.fade || [0, 0];
  const tick = (i) => {
    const k = n > 1 ? i / (n - 1) : 0, t = i / fps;
    H.hp = H.maxHp; H.mp = H.maxMp;
    // her walk: along her heading at a walker's pace, on the ground
    if (s.walk) {
      p.walkTarget = true;
      const st = s.walk / fps; p.pos.x += Math.sin(film.head) * st; p.pos.z += Math.cos(film.head) * st;
      p.pos.y = ground(p.pos.x, p.pos.z); p.facing = film.head; p.rig.root.rotation.y = film.head;
      p.anim.moving = true; p.anim.speed = s.walkAnim ?? s.walk / 5; p.anim.run = false;
    } else if (s.fight) {
      p.walkTarget = false;
      if (foe && !foe.dead) {
        const d = Math.hypot(foe.pos.x - p.pos.x, foe.pos.z - p.pos.z), reach = (foe.radius || 2) + 1.6;
        const v = foe.pos.clone(); v.y += 1.5; v.project(G.R.camera);
        input.mx = (v.x + 1) / 2 * innerWidth; input.my = (1 - v.y) / 2 * innerHeight; input.mouseMoved = true;
        if (d > reach) { stickTo(foe.pos.x - p.pos.x, foe.pos.z - p.pos.z, .9); input.attackHeld = false; }
        else { input.stick.x = input.stick.y = 0; input.attackHeld = true; if (i % 7 === 0) input.edges.add('attack'); }
      } else stickOff();
      for (const [f, id] of casts) if (f === i) { H.cds[id] = 0; H.mp = H.maxMp; let ok = false; try { ok = G.castSkillId ? G.castSkillId(id) : false; } catch (e) { log('cast', id, e.message); } log('cast', id, ok, 'at', i); }
    }
    camAt(k); if (i === 0) cut();
    snowStep(1 / fps, !!s.snow);
    fade.style.opacity = String(fi && t < fi ? 1 - ease(t / fi) : fo && t > s.sec - fo ? ease((t - (s.sec - fo)) / fo) : 0);
  };
  // the place comes in (drawn nothing, so quick), then a few drawn frames for the shaders and the camera to settle
  camAt(0); cut();
  if (!s.cont) await steps(s.warm ?? 150, true);
  film.delta = clearBearing(s);
  spawnFoe();
  for (let i = 0; i < 3; i++) { tick(0); await V().step(1 / fps); }
  window.__tick = tick;
  return n;
}
