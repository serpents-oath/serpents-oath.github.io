// Page-side director of the launcher's cinematic (tools/site/cinematic.mjs). Roy 31.10, the third cut: the whole launcher
// is this film. Every shot is a 16:9 full-bleed frame that is mostly the land (wide views of each region: the snow of
// Olympus, the scrub and the ash of the south, the pine woods, the shore) with Val small in its lower right, where the
// launcher leaves her room (the sign-in panel stands on the left, the emblem and the name top right). She walks each
// region, fights its monsters, stops for a word with the villagers, then meets the giants.
// Same contract as directors.js: the recorder opens the game, imports this module, awaits setup(opts) and calls the
// returned tick(i, n) before each captured frame, with the virtual clock (vclock.js) running. Everything is the real game
// (its world, its towns and their folk, its monsters and giants, its skills and their effects); only the camera, the light
// and a little snowfall are the director's. Nothing here is loaded by the game itself.
import * as THREE from '../../js/three.module.min.js';
import { input } from '../../js/input.js';
import * as T from '../../js/terrain.js';
import { renderHooks } from '../../js/render.js';

const g = () => window.__g;
const V = () => window.__vclock;
const log = (...a) => console.log('[site]', ...a);
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const opt = async (p) => { try { return await import(p); } catch (e) { return null; } };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease2 = (x) => { x = clamp01(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const ground = (x, z) => g().world.ground(x, z);

// ---------------------------------------------------------------- shared
function css(id, text) {
  let st = document.getElementById(id);
  if (!st) { st = document.createElement('style'); st.id = id; document.head.appendChild(st); }
  st.textContent = text;
}
// the HUD away; the dialogue (the parchment a villager's words come on) stays, for the talk shots
const HIDE = ['#ui > :not(#dialog):not(#catcher)', '#nametags', '.bossbar', '#dialog .more'];
function hideCss(list) { css('__rec_hide', list.length ? `${list.join(', ')} { display: none !important; }` : ''); }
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
// a monster's plate (its level and red bar over its head) is a sprite the monster shows itself; the film does without
function noPlate(e) { if (e?.bar) { e.bar.visible = false; e.updateBar = () => { e.bar.visible = false; }; } return e; }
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
// a talk left open (the parchment, the cutscene flag) is closed before the next shot
function endTalk() {
  const G = g();
  for (let k = 0; k < 4 && G.ui._adv; k++) G.ui._adv();
  const d = document.getElementById('dialog'); if (d && !d.classList.contains('hidden')) d.classList.add('hidden');
  document.getElementById('catcher')?.classList.add('hidden');
  if (G.ui) { G.ui.speaker = null; G.ui.talking = false; }
  G.cutscene = false;
}

// ---------------------------------------------------------------- the camera: a shot sets the place and the aim each frame
const cam = { fov0: 30, fog: null };
function camSet(pos, look, fov) {
  const G = g(), c = G.cam;
  c.mode = 'manual'; c.locked = false; c.k = 1e3; c.kT = -99;
  c.tPos.copy(pos); c.tLook.copy(look); c.pos.copy(pos); c.look.copy(look);
  if (fov && Math.abs(G.R.camera.fov - fov) > 1e-3) { G.R.camera.fov = fov; G.R.camera.updateProjectionMatrix(); }
}
function cut() { g().camCut = true; }
// the frame: a camera at pos looking straight at `aim` puts it in the middle; this turns the look so that `aim` lands at
// (fx, fy) of the frame instead (0..1 from the left and from the top), e.g. [.74, .72] for the lower right
function framed(pos, aim, fov, fr) {
  const dir = new THREE.Vector3().subVectors(aim, pos), d = dir.length(); dir.normalize();
  const right = new THREE.Vector3().crossVectors(dir, UP).normalize(), up = new THREE.Vector3().crossVectors(right, dir).normalize();
  const hh = d * Math.tan(fov * Math.PI / 360), hw = hh * (innerWidth / innerHeight);
  return aim.clone().addScaledVector(right, -(fr[0] * 2 - 1) * hw).addScaledVector(up, (fr[1] * 2 - 1) * hh);
}
// fog: the game pulls the haze in to 75 m past the point looked at; the wide shots want the far hills
renderHooks.pre.push(() => {
  const G = g(); if (!G || !cam.fog || !G.scene.fog) return; // (no fog: the portrait pass, main.js renderPortrait)
  const cd = G.R.camera.position.distanceTo(G.cam.look);
  G.scene.fog.near = cd + cam.fog[0]; G.scene.fog.far = cd + cam.fog[1];
  G.R.post.uniforms.fogN.value = G.scene.fog.near + (G.scene.fog.far - G.scene.fog.near) * .35; G.R.post.uniforms.fogF.value = G.scene.fog.far * .97;
});

// ---------------------------------------------------------------- snowfall: soft flakes drifting round the camera
let snow = null;
function makeSnow() {
  const N = 1400, B = 30, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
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
  hideCss(HIDE);
  // the parchment, for the talk shots: smaller, and in the frame's right half above the two of them (under the launcher's
  // emblem, clear of the sign-in panel on the left); no "click to continue"
  css('__rec_dlg', `#dialog { left: auto !important; right: 4.5% !important; bottom: 46% !important; transform: none !important; width: min(46vw, 600px) !important; min-height: 0 !important; padding: 20px 24px 22px !important; }
    #dialog.has-portrait { padding-inline-start: 150px !important; } #dialog .portrait { inset-inline-start: 18px; width: 108px; height: 108px; } #dialog .portrait canvas { width: 92px; height: 92px; }
    #dialog .text { font-size: 18px !important; min-height: 2.6em !important; } #dialog.has-portrait .name { inset-inline-start: 150px; } #dialog .more { display: none !important; }`);
  cam.fov0 = G.R.camera.fov;
  G.hero.hp = G.hero.maxHp;
}

// probe: one still of a place. s: {x, z, hour, head, cam: {a, d, h, fov}, fr, fog, snow, rain, spawn: [{type, dx, dz}]}
export async function probe(s) {
  const G = g(), p = G.player;
  if (s.x != null) { await G.teleport(s.x, s.z); }
  setHour(s.hour ?? 10, s.rain || 0);
  cam.fog = s.fog || null;
  const head = s.head ?? 0; p.facing = head; p.rig.root.rotation.y = head;
  const c = Object.assign({ a: Math.PI + .4, d: 22, h: 7.5, fov: 32 }, s.cam || {}), fr = s.fr || [.74, .72];
  const at = () => {
    const a = head + c.a, x = p.pos.x + Math.sin(a) * c.d, z = p.pos.z + Math.cos(a) * c.d;
    const pos = new THREE.Vector3(x, Math.max(ground(x, z) + .5, p.pos.y + c.h), z), aim = new THREE.Vector3(p.pos.x, p.pos.y + 1.1, p.pos.z);
    camSet(pos, framed(pos, aim, c.fov, fr), c.fov);
  };
  clearFoes();
  for (const f of s.spawn || []) { try { const e = G.spawnEnemy(f.type, p.pos.x + f.dx, p.pos.z + f.dz, { level: f.level || 60, mgr: G.roamers, facing: Math.atan2(-f.dx, -f.dz) }); e.facing = Math.atan2(-f.dx, -f.dz); } catch (err) { log('spawn', f.type, err.message); } }
  at(); cut();
  await steps(s.warm ?? 120, true);
  for (let i = 0; i < 8; i++) { at(); cut(); snowStep(1 / 30, s.snow); await V().step(); }
  const h = p.pos.y, b = T.biomeAt(p.pos.x, p.pos.z, h, 0);
  const towns = (G.poiTowns || []).map((S) => ({ id: S.id, d: Math.round(Math.hypot(S.cx - p.pos.x, S.cz - p.pos.z)) })).sort((a, b) => a.d - b.d).slice(0, 2);
  return { x: Math.round(p.pos.x), z: Math.round(p.pos.z), h: +h.toFixed(1), biome: Object.keys(T.B).find((k) => T.B[k] === b), towns, folk: G.villagers?.size || 0 };
}

// ================================================================ the film
// A shot: sec long; at [x, z] (or carry on from the shot before: cont); her heading head (radians, 0 = +z); hour; walk
// (m/s); snow; fog [near, far]; fade [in, out] seconds through black. cam: a (the camera's bearing from her, relative to her
// heading, or in a fight to her foes, or in a talk to the villager), d (distance), h (height over her feet), fov; each a
// value or [from, to] eased over the shot. fr: where she sits in the frame ([x, y] of its width and height from the top
// left; the lower right unless said). foes: [{type, a, d}] the region's monsters set out round her (a: bearing from her
// heading, d: metres), hpK their toughness; fight: {type, d, hpK} a giant before her; casts: [[seconds, skill id], ...];
// talk: {town, spot}: a word with a villager of that town, on its plaza.
const P_SNOW = [-1126, -4034], P_SNOW2 = [-1150, -4062], P_FOREST = [-858, -4258], P_SCRUB = [-2178, -538], P_SHORE = [2600, 1600], P_ASH = [2622, 1702], P_ORCHARD = [-4617, -2007];
const FR = [.74, .72];
const FOG = [45, 190];
export const SHOTS = [
  // 1. the snow of Olympus: she walks into the white, then its beasts come down the slope
  { id: 'snow_walk', sec: 3.2, at: P_SNOW, head: Math.PI, hour: 9.6, walk: 2.6, snow: true, fog: [40, 170], fade: [.5, 0],
    cam: { a: [Math.PI + .5, Math.PI + .3], d: [25, 22], h: [9, 7.5], fov: 32 } },
  { id: 'snow_fight', sec: 4.6, cont: true, snow: true, fog: [40, 170], fade: [0, .12], foes: [{ type: 'rockRam', a: -.3, d: 13 }, { type: 'pardus', a: .25, d: 15 }, { type: 'rockRam', a: .05, d: 18 }], hpK: 7,
    casts: [[1.0, 'whirl'], [3.0, 'thunder']], cam: { a: [Math.PI + .5, Math.PI + .3], d: [21, 19], h: [7.5, 6.5], fov: 32 } },
  // 2. a word in Dion, the village under the mountain
  { id: 'talk_dion', sec: 3.8, talk: { town: 'dion' }, hour: 10.4, fog: FOG, fade: [.12, .12], fr: [.7, .74],
    cam: { a: [Math.PI * .5 + .35, Math.PI * .5 + .2], d: [15, 14], h: [4.5, 4], fov: 30 } },
  // 3. the dry scrub of the west, the ruin of a temple on the skyline: the raiders of the road
  { id: 'desert_walk', sec: 3, at: P_SCRUB, head: 0, hour: 16.4, walk: 2.6, fog: FOG, fade: [.12, 0],
    cam: { a: [Math.PI + .55, Math.PI + .35], d: [25, 22], h: [8.5, 7], fov: 32 } },
  { id: 'desert_fight', sec: 4.6, cont: true, fog: FOG, fade: [0, .12], foes: [{ type: 'jackalRaider', a: -.2, d: 13 }, { type: 'stripedHyena', a: .3, d: 12 }, { type: 'jackalRaider', a: .05, d: 17 }, { type: 'scorpion', a: -.45, d: 15 }], hpK: 7,
    casts: [[1.0, 'crescent'], [2.9, 'fireball']], cam: { a: [Math.PI + .5, Math.PI + .3], d: [21, 19], h: [7, 6.5], fov: 32 } },
  // 4. the pine wood under Olympus in the morning: the wolves of the wood
  { id: 'forest_walk', sec: 3, at: P_FOREST, head: .8, hour: 8.4, walk: 2.5, fade: [.12, 0],
    cam: { a: [Math.PI + .55, Math.PI + .3], d: [22, 20], h: [8, 7], fov: 32 } },
  { id: 'forest_fight', sec: 4.6, cont: true, fade: [0, .12], foes: [{ type: 'wolf', a: -.25, d: 11 }, { type: 'wolf', a: .2, d: 12 }, { type: 'lynx', a: .5, d: 14 }, { type: 'wolf', a: -.05, d: 15 }], hpK: 7,
    casts: [[1.0, 'cleave'], [2.9, 'bluearc']], cam: { a: [Math.PI + .5, Math.PI + .3], d: [20, 18.5], h: [7, 6.5], fov: 32 } },
  // 5. the shore of Thera in the late sun: what crawls out of the sea
  { id: 'shore_walk', sec: 2.8, at: P_SHORE, head: 2.6, hour: 16.6, walk: 2.6, fog: FOG, fade: [.12, 0],
    cam: { a: [Math.PI + .5, Math.PI + .3], d: [24, 22], h: [8, 7], fov: 32 } },
  { id: 'shore_fight', sec: 4.2, cont: true, fog: FOG, fade: [0, .12], foes: [{ type: 'crab', a: -.35, d: 11 }, { type: 'serpent', a: .15, d: 14 }, { type: 'crab', a: .45, d: 12 }], hpK: 7,
    casts: [[.9, 'quake'], [2.7, 'chain']], cam: { a: [Math.PI + .5, Math.PI + .3], d: [21, 19], h: [7, 6.5], fov: 32 } },
  // 6. a word in Pylos, by the sea at the end of the day
  { id: 'talk_pylos', sec: 3.8, talk: { town: 'pylos' }, hour: 17.6, fog: FOG, fade: [.12, .12], fr: [.7, .74],
    cam: { a: [Math.PI * .5 - .3, Math.PI * .5 - .15], d: [15, 14], h: [4.5, 4], fov: 30 } },
  // 7. the giants: the Erymanthian Boar in the orchards of the west (open ground: the pine wood hid him), Lykaon in the snow,
  // Polyphemus against the setting sun
  { id: 'boar', sec: 7.5, at: P_ORCHARD, head: 3.2, hour: 9, fog: FOG, fade: [.12, .12], fight: { type: 'giant_erymanthos', d: 15, hpK: 60 }, casts: [[1.0, 'thunder'], [3.4, 'crescent'], [5.6, 'quake']],
    cam: { a: [Math.PI + .5, Math.PI + .25], d: [22, 20], h: [8.5, 7.5], fov: 33 } },
  { id: 'lykaon', sec: 7.5, at: P_SNOW2, head: 0, hour: 12.5, snow: true, fog: [40, 170], fade: [.12, .12], fight: { type: 'giant_lykaon', d: 14, hpK: 60 }, casts: [[.9, 'fireball'], [3.2, 'chain'], [5.4, 'meteor']],
    cam: { a: [Math.PI + .5, Math.PI + .25], d: [21, 19.5], h: [8.5, 7], fov: 33 } },
  { id: 'cyclops', sec: 9, at: P_ASH, head: -.4, hour: 18.25, fog: FOG, fade: [.12, .7], fight: { type: 'giant_polyphemos', d: 15, hpK: 60 }, casts: [[.9, 'hellfire'], [3.1, 'wave'], [5.3, 'oath']],
    cam: { a: [Math.PI + .6, Math.PI + .25], d: [20, 23], h: [7, 9.5], fov: 33 } },
];
const val = (v, k) => (Array.isArray(v) ? lerp(v[0], v[1], k) : v);
const fr2 = (v, k) => (Array.isArray(v[0]) ? [lerp(v[0][0], v[1][0], k), lerp(v[0][1], v[1][1], k)] : v);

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

// the camera stands 15-25 m out, where a tree, a house or a bush can come between it and her: turn the shot's bearing by the
// smallest step that keeps the line from the camera to her clear (main.js camPathHit) at the shot's start, middle and end
function clearBearing(s, base, aimAt) {
  const G = g(), p = G.player, c = s.cam; if (!G.camPathHit) return 0;
  // a boss shot: the giant stands s.fight.d m along her heading, and the frame has to show it as well
  const boss = s.fight ? new THREE.Vector3(p.pos.x + Math.sin(film.head) * s.fight.d, 0, p.pos.z + Math.cos(film.head) * s.fight.d) : null;
  if (boss) boss.y = ground(boss.x, boss.z) + 2;
  for (const dl of [0, .2, -.2, .4, -.4, .6, -.6, .85, -.85, 1.1, -1.1, 1.4, -1.4]) {
    let clear = true;
    for (const k of [0, .35, .7, 1]) {
      const q = ease2(k), walk = (s.walk || 0) * s.sec * k;
      const ax = p.pos.x + Math.sin(film.head) * walk, az = p.pos.z + Math.cos(film.head) * walk;
      const a = base + val(c.a, q) + dl, d = val(c.d, q), x = ax + Math.sin(a) * d, z = az + Math.cos(a) * d;
      const gy = p.pos.y, y = Math.max(ground(x, z) + .5, gy + val(c.h, q));
      const her = new THREE.Vector3(ax, ground(ax, az) + 1.2, az), cp = new THREE.Vector3(x, y, z);
      if (G.camPathHit(cp, her) || (aimAt && G.camPathHit(cp, aimAt)) || (boss && G.camPathHit(cp, boss))) { clear = false; break; }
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

// a talk shot: Val on the town's plaza, the nearest villager (one who talks, not one who trades) turned to her
async function talkSetup(s) {
  const G = g(), p = G.player, S = (G.poiTowns || []).find((t) => t.id === s.talk.town);
  if (!S) { log('no town', s.talk.town); return null; }
  const spot = S.spots?.plaza?.[s.talk.spot || 0] || { x: S.cx, z: S.cz };
  await G.teleport(spot.x + 1.5, spot.z + 1.5);
  const folk = () => [...(G.villagers?.values() || [])].filter((n) => n.place === S.id && !n.hidden && !n.asleep && n.rig?.root?.visible !== false);
  V().skipDraw = true;
  for (let i = 0; i < 600; i++) { await V().step(); quiet(); if (i > 90 && folk().length >= 3) break; }
  V().skipDraw = false;
  const QUIET = new Set(['villager', 'elder', 'child', 'fisher', 'farmer', 'shepherd', 'guard', 'scribe', 'potter', 'weaver', 'herder']);
  const cands = folk().filter((n) => !n.onTalk && n.interact).sort((a, b) => (QUIET.has(a.role) ? 0 : 1) - (QUIET.has(b.role) ? 0 : 1) || Math.hypot(a.pos.x - spot.x, a.pos.z - spot.z) - Math.hypot(b.pos.x - spot.x, b.pos.z - spot.z));
  log('folk', S.id, folk().length, cands.slice(0, 4).map((n) => n.role).join(','));
  return { S, spot, cands };
}

// a talk in a town: the villager whose spot gives the camera a clear line to both of them (houses stand everywhere);
// the shot's bearing step that clears it, or null when none does
function talkBearing(s, npc, spot) {
  const G = g(); if (!G.camPathHit) return 0;
  const a0 = Math.atan2(npc.pos.x - spot.x, npc.pos.z - spot.z) + Math.PI;
  const vx = npc.pos.x + Math.sin(a0) * 2.4, vz = npc.pos.z + Math.cos(a0) * 2.4, head = Math.atan2(npc.pos.x - vx, npc.pos.z - vz);
  const c = s.cam, gy = ground(vx, vz);
  const her = new THREE.Vector3(vx, gy + 1.2, vz), him = new THREE.Vector3(npc.pos.x, ground(npc.pos.x, npc.pos.z) + 1.2, npc.pos.z);
  for (const dl of [0, .2, -.2, .4, -.4, .6, -.6, .85, -.85]) {
    let clear = true;
    for (const k of [0, .5, 1]) {
      const q = ease2(k), a = head + val(c.a, q) + dl, d = val(c.d, q), x = vx + Math.sin(a) * d, z = vz + Math.cos(a) * d;
      const cp = new THREE.Vector3(x, Math.max(ground(x, z) + .5, gy + val(c.h, q)), z);
      if (G.camPathHit(cp, her) || G.camPathHit(cp, him)) { clear = false; break; }
    }
    if (clear) return dl;
  }
  return null;
}

// readies shot j; returns its frame count. tick(i, n) is then set on window.__tick
export async function shot(j) {
  const G = g(), p = G.player, H = G.hero, s = SHOTS[j], fps = film.fps, n = Math.round(s.sec * fps);
  quiet(); stickOff(); endTalk();
  let talk = null;
  if (s.talk) {
    clearFoes(); p.walkTarget = false;
    talk = await talkSetup(s);
  } else if (!s.cont) {
    clearFoes(); p.walkTarget = false;
    await G.teleport(s.at[0], s.at[1]);
    film.head = s.head; p.facing = s.head; p.rig.root.rotation.y = s.head;
  }
  if (s.hour != null) setHour(s.hour, s.rain || 0);
  cam.fog = s.fog || null;
  snowStep(0, !!s.snow);
  // the talk: she and the villager face each other 2.4 m apart; the shot's bearing is relative to her look at the villager
  let npc = null;
  if (talk) {
    for (const c of talk.cands.slice(0, 8)) { const dl = talkBearing(s, c, talk.spot); if (dl != null) { npc = c; log('talk pick', c.role, c.key, dl); break; } }
    npc = npc || talk.cands[0] || null;
    if (npc) {
      const a = Math.atan2(npc.pos.x - talk.spot.x, npc.pos.z - talk.spot.z) + Math.PI; // from the villager, towards the plaza
      const vx = npc.pos.x + Math.sin(a) * 2.4, vz = npc.pos.z + Math.cos(a) * 2.4;
      await G.teleport(vx, vz);
      film.head = Math.atan2(npc.pos.x - p.pos.x, npc.pos.z - p.pos.z); p.facing = film.head; p.rig.root.rotation.y = film.head;
      npc.facing = film.head + Math.PI; npc.rig.root.rotation.y = npc.facing; npc.mode = 'idle'; npc.target = null; npc.t = 1e6;
      // the two of them alone in the shot: the other folk close by step out of it
      for (const n of talk.cands) if (n !== npc && Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z) < 9) { n.hidden = true; n.rig.root.visible = false; n.mode = 'home'; n.t = 1e6; }
    } else film.head = p.facing;
  }
  // the foes: the region's monsters set out round her, awake and coming; tough enough to last the shot
  const pack = [];
  let foe = null;
  const spawnFoes = () => {
    if (s.fight) {
      const a = film.head, d = s.fight.d, x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      try {
        foe = G.spawnEnemy(s.fight.type, x, z, { level: Math.max(1, H.level), mgr: G.roamers, facing: a + Math.PI });
        foe.facing = a + Math.PI; foe.maxHp *= s.fight.hpK || 30; foe.hp = foe.maxHp;
        foe.engage?.(); pack.push(noPlate(foe));
      } catch (e) { log('spawn', s.fight.type, e.message); }
    }
    for (const f of s.foes || []) {
      const a = film.head + f.a, x = p.pos.x + Math.sin(a) * f.d, z = p.pos.z + Math.cos(a) * f.d;
      try {
        const e = G.spawnEnemy(f.type, x, z, { level: Math.max(1, H.level), mgr: G.roamers, facing: a + Math.PI, aggroBonus: 60, spawnFx: false });
        e.facing = a + Math.PI; e.maxHp *= s.hpK || 6; e.hp = e.maxHp; e.aggro = 200; e.engage?.(); if (e.state === 'idle' || e.state === 'lurk') e.state = 'chase';
        pack.push(noPlate(e));
      } catch (e) { log('spawn', f.type, e.message); }
    }
    film.sm = null;
  };
  film.sm = null;
  for (const [, id] of s.casts || []) if (!H.skills.includes(id)) log('skill not known', id);
  const alive = () => pack.filter((e) => !e.dead);
  // the camera for frame i of n: anchored on her (softly, so her steps and swings never shake it); its bearing relative to
  // her heading, or to her foes, or to the villager she talks with; she sits at fr of the frame
  const camPose = (k, delta, follow = true) => {
    const c = s.cam, q = ease2(k), fr = fr2(s.fr || FR, q);
    const sm = film.sm || (film.sm = { x: p.pos.x, z: p.pos.z, fx: null, fz: null });
    if (follow) {
      const w = 1 - Math.exp(-2.2 / fps);
      sm.x += (p.pos.x - sm.x) * w; sm.z += (p.pos.z - sm.z) * w;
      const live = alive();
      if (live.length) {
        let fx = 0, fz = 0; for (const e of live) { fx += e.pos.x; fz += e.pos.z; } fx /= live.length; fz /= live.length;
        if (sm.fx == null) { sm.fx = fx; sm.fz = fz; } else { sm.fx += (fx - sm.fx) * w; sm.fz += (fz - sm.fz) * w; }
      }
    }
    const base = sm.fx != null ? Math.atan2(sm.fx - sm.x, sm.fz - sm.z) : film.head;
    const aim = new THREE.Vector3(sm.x, 0, sm.z);
    if (npc) { aim.x = lerp(sm.x, npc.pos.x, .45); aim.z = lerp(sm.z, npc.pos.z, .45); }
    const a = base + val(c.a, q) + delta, d = val(c.d, q), x = sm.x + Math.sin(a) * d, z = sm.z + Math.cos(a) * d;
    const gy = p.pos.y, y = Math.max(ground(x, z) + .5, gy + val(c.h, q)), fov = val(c.fov, q);
    aim.y = Math.max(ground(aim.x, aim.z), gy) + 1.1;
    const pos = new THREE.Vector3(x, y, z);
    return { pos, look: framed(pos, aim, fov, fr), fov };
  };
  const camAt = (k) => { const P = camPose(k, film.delta || 0); camSet(P.pos, P.look, P.fov); };
  // a fight or a walk takes her behind a tree, a bush or a house as the shot goes on: every few frames the line from the
  // camera to her and to the frame's middle is checked, and when something stands in it the bearing turns, softly, by
  // the smallest step that clears it
  const blockedAt = (k, delta) => {
    if (!G.camPathHit) return false;
    const P = camPose(k, delta, false), her = new THREE.Vector3(p.pos.x, ground(p.pos.x, p.pos.z) + 1.2, p.pos.z);
    if (G.camPathHit(P.pos, her) || G.camPathHit(P.pos, P.look)) return true;
    if (foe && foe.hp > 0) { const b = foe.pos.clone(); b.y = ground(b.x, b.z) + 2; return G.camPathHit(P.pos, b); } // (the giant too)
    return false;
  };
  const reclear = (k) => {
    const cur = film.deltaT ?? film.delta ?? 0;
    if (!blockedAt(k, cur)) return;
    const cands = [0, .2, -.2, .4, -.4, .6, -.6, .85, -.85, 1.1, -1.1, 1.4, -1.4].sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
    for (const dl of cands) if (dl !== cur && !blockedAt(k, dl)) { film.deltaT = dl; log('reclear', s.id, dl); return; }
  };
  const casts = (s.casts || []).map(([t, id]) => [Math.round(t * fps), id]);
  const fade = fadeEl(), [fi, fo] = s.fade || [0, 0];
  const talkAt = Math.round(.35 * fps);
  const tick = (i) => {
    const k = n > 1 ? i / (n - 1) : 0, t = i / fps;
    H.hp = H.maxHp; H.mp = H.maxMp;
    if (s.walk) { // her walk: along her heading at a walker's pace, on the ground
      p.walkTarget = true;
      const st = s.walk / fps; p.pos.x += Math.sin(film.head) * st; p.pos.z += Math.cos(film.head) * st;
      p.pos.y = ground(p.pos.x, p.pos.z); p.facing = film.head; p.rig.root.rotation.y = film.head;
      p.anim.moving = true; p.anim.speed = s.walkAnim ?? s.walk / 5; p.anim.run = false;
    } else if (talk) {
      p.walkTarget = false; stickOff();
      if (i === talkAt && npc) { try { npc.interact.onUse(); } catch (e) { log('talk', e.message); } log('talk', npc.role, npc.key); }
    } else if (s.fight || s.foes) {
      p.walkTarget = false;
      const live = alive();
      let tg = null, td = 1e9; for (const e of live) { const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < td) { td = d; tg = e; } }
      if (tg) {
        const reach = (tg.radius || 2) + 1.6;
        const v = tg.pos.clone(); v.y += 1.5; v.project(G.R.camera);
        input.mx = (v.x + 1) / 2 * innerWidth; input.my = (1 - v.y) / 2 * innerHeight; input.mouseMoved = true;
        if (td > reach) { stickTo(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z, .9); input.attackHeld = false; }
        else { input.stick.x = input.stick.y = 0; input.attackHeld = true; if (i % 7 === 0) input.edges.add('attack'); }
      } else stickOff();
      for (const [f, id] of casts) if (f === i) { H.cds[id] = 0; H.mp = H.maxMp; let ok = false; try { ok = G.castSkillId ? G.castSkillId(id) : false; } catch (e) { log('cast', id, e.message); } log('cast', id, ok, 'at', i); }
    }
    if (i % 6 === 5 && !talk) reclear(k); // (a talk stands still among houses, where every bearing hits one: it keeps its own)
    if (film.deltaT != null) film.delta += (film.deltaT - film.delta) * (1 - Math.exp(-2.5 / fps));
    camAt(k); cut(); // (cut: the game's own camera easing and talk shots never pull at the director's camera)
    snowStep(1 / fps, !!s.snow);
    fade.style.opacity = String(fi && t < fi ? 1 - ease(t / fi) : fo && t > s.sec - fo ? ease((t - (s.sec - fo)) / fo) : 0);
  };
  // the place comes in (drawn nothing, so quick), then a few drawn frames for the shaders and the camera to settle
  film.delta = 0; film.deltaT = null; camAt(0); cut();
  if (!s.cont && !talk) await steps(s.warm ?? 150, true);
  if (talk) { for (let i = 0; i < 30; i++) await V().step(); if (npc) { npc.rig.root.rotation.y = npc.facing; npc.mode = 'idle'; npc.target = null; } }
  film.delta = film.deltaT = clearBearing(s, film.sm?.fx != null ? Math.atan2(film.sm.fx - p.pos.x, film.sm.fz - p.pos.z) : film.head, npc ? new THREE.Vector3(npc.pos.x, ground(npc.pos.x, npc.pos.z) + 1.2, npc.pos.z) : null);
  spawnFoes();
  for (let i = 0; i < 3; i++) { tick(0); await V().step(1 / fps); }
  window.__tick = tick;
  return n;
}
