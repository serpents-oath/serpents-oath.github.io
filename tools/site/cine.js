// Page-side director of the launcher's cinematic (tools/site/cinematic.mjs). Roy 31.10, the fourth cut ("the video in the
// launcher is lacking in quality... it feels very low-level, and the fights are also low-level"): the whole launcher is
// this film, 16:9 full-bleed, the sign-in card over its left ~45%, so every fight is staged in the frame's lower right.
// Val fights her way through the regions (the snow of Olympus, the dry steppe of the west, the pine wood, the shore of
// Thera), stops for a word with a villager in Dion, then meets the three giants (the Erymanthian Boar, Lykaon, Polyphemus
// at sunset), each with a wind-up she rolls out of, her blows and skills landing, and an ultimate to finish it.
// Everything on screen is the real game: its world and folk, its monsters and their hit reactions, its combos, rolls,
// leaps and skills and their effects, its damage numbers. The director only drives her (the same input the player
// gives: the stick, the attack button, the roll, the skill keys), decides when a monster may die (until then a blow never
// takes it below full health; then the next one kills it), lays the fallen down instead of popping them away, and holds the
// camera. Same contract as directors.js: the recorder imports this module, awaits setup(opts), then shot(j) for each shot
// and the window.__tick(i, n) it sets before each captured frame, with the virtual clock (vclock.js) running.
import * as THREE from '../../js/three.module.min.js';
import { input } from '../../js/input.js';
import * as T from '../../js/terrain.js';
import { renderHooks, GFX } from '../../js/render.js';

const g = () => window.__g;
const V = () => window.__vclock;
const log = (...a) => console.log('[site]', ...a);
const UP = new THREE.Vector3(0, 1, 0);
const opt = async (p) => { try { return await import(p); } catch (e) { return null; } };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ease2 = (x) => { x = clamp01(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const ground = (x, z) => g().world.ground(x, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- shared
function css(id, text) {
  let st = document.getElementById(id);
  if (!st) { st = document.createElement('style'); st.id = id; document.head.appendChild(st); }
  st.textContent = text;
}
// no HUD, no dialogue box, no prompts: only the damage numbers stay (#floats), and of those not the EXP or level ones
const HIDE = ['#ui > :not(#floats)', '#nametags', '.bossbar', '#floats .ft.exp', '#floats .ft.lvl', '#floats .ft.miss', '#floats .ft.heal'];
function hideCss() { css('__rec_hide', `${HIDE.join(', ')} { display: none !important; } canvas { cursor: none !important; }`); }
function quiet() {
  const G = g();
  G.noSave = true;
  G.flags.mountHelp = 1; if (G.vehicles) G.vehicles.helpDue = false;
  if (G.ui) { G.ui.tip = () => {}; G.ui.tipSeen = () => true; G.ui.toast = () => {}; }
  if (G.S) G.S.toast = () => {};
  for (const o of document.querySelectorAll('.overlay')) { try { G.ui.closeOverlay(o.id); } catch (e) { o.remove(); } }
  G.paused = false;
}
async function steps(n, skipDraw = false) { V().skipDraw = skipDraw; for (let i = 0; i < n; i++) await V().step(); V().skipDraw = false; }
function clearFoes() {
  const G = g();
  for (const e of G.enemies) { try { e._film = null; e.disengage?.(); e.dispose(); } catch (err) { e.dead = true; } e.rig?.root?.removeFromParent(); }
  G.enemies = [];
  for (const f of falls) f.pivot.removeFromParent();
  falls.length = 0;
  for (const el of document.querySelectorAll('.bossbar')) el.hidden = true;
  document.getElementById('floats')?.replaceChildren();
}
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
function stickOff() { input.stick.x = input.stick.y = 0; input.attackHeld = false; input.sprintHeld = false; }
function setHour(h, rain = 0) { const sky = g().world.sky; sky.hour = h; sky.frozen = true; if (g().weather) { g().weather.force = rain > 0; g().weather.want = rain; g().weather.k = rain; } }
function endTalk() {
  const G = g();
  for (let k = 0; k < 4 && G.ui._adv; k++) G.ui._adv();
  const d = document.getElementById('dialog'); if (d && !d.classList.contains('hidden')) d.classList.add('hidden');
  document.getElementById('catcher')?.classList.add('hidden');
  if (G.ui) { G.ui.speaker = null; G.ui.talking = false; }
  G.cutscene = false;
}
// the mouse on a point of the world (her aim: the game turns her blows and skills to it)
function aimAt(v3) {
  const v = v3.clone(); v.project(g().R.camera);
  input.mx = (v.x + 1) / 2 * innerWidth; input.my = (1 - v.y) / 2 * innerHeight; input.mouseMoved = true;
}

// ---------------------------------------------------------------- the picture: the finest the game draws
const tuned = new WeakSet();
let maxAniso = 1;
function sharpen() {
  const G = g();
  maxAniso = G.R.renderer.capabilities.getMaxAnisotropy?.() || 1;
  G.scene.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) for (const k of ['map', 'emissiveMap', 'alphaMap', 'gradientMap']) {
      const t = m?.[k]; if (!t || tuned.has(t) || k === 'gradientMap') continue;
      tuned.add(t); if (t.anisotropy !== maxAniso && t.minFilter !== THREE.NearestFilter) { t.anisotropy = maxAniso; t.needsUpdate = true; }
    }
  });
}

// antialiasing for the film. The game draws its world into one target (render.js R.rt) and its post pass (outlines, colour,
// fades) straight to the screen; the film can afford more: msaa samples on that target (clean geometry edges: blades of
// grass, spears, branches; three resolves its depth too, for the outline pass) and an FXAA pass after the post pass (the
// outlines' own stair-steps and what is left of the thin geometry's crawl), drawn through a target of its own.
const FXAA_FS = `precision highp float; uniform sampler2D tDiffuse; uniform vec2 res; varying vec2 vUv;
vec3 tx(vec2 p){ return texture2D(tDiffuse, p).rgb; }
void main(){
  vec2 inv = 1. / res; const vec3 L = vec3(.299, .587, .114);
  vec3 cM = tx(vUv), cNW = tx(vUv + vec2(-1., 1.) * inv), cNE = tx(vUv + vec2(1., 1.) * inv), cSW = tx(vUv + vec2(-1., -1.) * inv), cSE = tx(vUv + vec2(1., -1.) * inv);
  float lM = dot(cM, L), lNW = dot(cNW, L), lNE = dot(cNE, L), lSW = dot(cSW, L), lSE = dot(cSE, L);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(.0312, lMax * .125)) { gl_FragColor = vec4(cM, 1.); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * (.25 / 8.), 1. / 128.), rcp = 1. / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-8.), vec2(8.)) * inv;
  vec3 a = .5 * (tx(vUv + dir * (1. / 3. - .5)) + tx(vUv + dir * (2. / 3. - .5)));
  vec3 b = a * .5 + .25 * (tx(vUv - dir * .5) + tx(vUv + dir * .5));
  float lb = dot(b, L);
  gl_FragColor = vec4((lb < lMin || lb > lMax) ? a : b, 1.);
}`;
function antialias(o) {
  const G = g(), R = G.R, renderer = R.renderer;
  if (o.msaa) { R.rt.samples = o.msaa; R.rt.dispose(); }
  if (!o.fxaa) return;
  const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FXAA_FS,
    uniforms: { tDiffuse: { value: rt.texture }, res: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
  const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const draw = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => {
    if (renderer.getRenderTarget() === null && scene.children.length === 1 && scene.children[0].material === R.post) {
      if (rt.width !== R.w || rt.height !== R.h) rt.setSize(R.w, R.h);
      renderer.setRenderTarget(rt); draw(scene, camera); renderer.setRenderTarget(null);
      mat.uniforms.res.value.set(R.w, R.h); return draw(sc, oc);
    }
    return draw(scene, camera);
  };
}

// ---------------------------------------------------------------- the camera
const cam = { fog: null };
function camSet(pos, look, fov) {
  const G = g(), c = G.cam;
  c.mode = 'manual'; c.locked = false; c.k = 1e3; c.kT = -99; c.shake = 0;
  c.tPos.copy(pos); c.tLook.copy(look); c.pos.copy(pos); c.look.copy(look);
  if (fov && Math.abs(G.R.camera.fov - fov) > 1e-3) { G.R.camera.fov = fov; G.R.camera.updateProjectionMatrix(); }
}
function cut() { g().camCut = true; }
// turn the look so that `aim` lands at (fx, fy) of the frame (0..1 from the left and the top) instead of its middle
function framed(pos, aim, fov, fr) {
  const dir = new THREE.Vector3().subVectors(aim, pos), d = dir.length(); dir.normalize();
  const right = new THREE.Vector3().crossVectors(dir, UP).normalize(), up = new THREE.Vector3().crossVectors(right, dir).normalize();
  const hh = d * Math.tan(fov * Math.PI / 360), hw = hh * (innerWidth / innerHeight);
  return aim.clone().addScaledVector(right, -(fr[0] * 2 - 1) * hw).addScaledVector(up, (fr[1] * 2 - 1) * hh);
}
// the haze: the game pulls it in to 75 m past the point looked at; the film wants the far hills
renderHooks.pre.push(() => {
  const G = g(); if (!G || !cam.fog || !G.scene.fog) return;
  const cd = G.R.camera.position.distanceTo(G.cam.look);
  G.scene.fog.near = cd + cam.fog[0]; G.scene.fog.far = cd + cam.fog[1];
  G.R.post.uniforms.fogN.value = G.scene.fog.near + (G.scene.fog.far - G.scene.fog.near) * .35; G.R.post.uniforms.fogF.value = G.scene.fog.far * .97;
});
// no marks in the world either: the gold '!' and '?' over heads, the talk diamonds, the "go here" wedge (marks.js; all
// carry userData.mark and sit on the scene's top level)
renderHooks.pre.push(() => {
  const G = g(); if (!G?.scene || !film) return;
  for (const o of G.scene.children) if (o.userData?.mark) o.visible = false;
});

// ---------------------------------------------------------------- snowfall: flakes drifting round the camera
let snow = null;
function makeSnow() {
  const N = 2200, B = 34, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 2 * B; pos[i * 3 + 1] = Math.random() * 20; pos[i * 3 + 2] = (Math.random() - .5) * 2 * B; vel[i * 3] = .4 + Math.random() * .5; vel[i * 3 + 1] = .9 + Math.random() * .9; vel[i * 3 + 2] = Math.random() * 6.28; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // flakes sized in drawing-buffer pixels, so the same on screen whatever the size of the film
  const mat = new THREE.PointsMaterial({ color: '#f4f8ff', size: 2.1 * Math.max(1, g().R.h / 360), sizeAttenuation: false, transparent: true, opacity: .85, depthWrite: false, fog: false });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 9; pts.visible = false;
  g().scene.add(pts);
  snow = { pts, pos, vel, N, B, t: 0 };
}
function snowStep(dt, on) {
  if (!snow) makeSnow();
  snow.pts.visible = !!on; if (!on) return;
  const G = g(), c = G.cam.look, { pos, vel, N, B } = snow; snow.t += dt;
  const gy = ground(c.x, c.z);
  for (let i = 0; i < N; i++) {
    const j = i * 3;
    pos[j + 1] -= vel[j + 1] * dt; pos[j] += (Math.sin(snow.t * .7 + vel[j + 2]) * .5 + .6) * dt; pos[j + 2] += Math.cos(snow.t * .5 + vel[j + 2]) * .3 * dt;
    if (pos[j + 1] < -1) pos[j + 1] += 21;
    if (pos[j] > B) pos[j] -= 2 * B; else if (pos[j] < -B) pos[j] += 2 * B;
    if (pos[j + 2] > B) pos[j + 2] -= 2 * B; else if (pos[j + 2] < -B) pos[j + 2] += 2 * B;
  }
  snow.pts.position.set(c.x, gy, c.z);
  snow.pts.geometry.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- the fallen: laid down, not popped away
// Enemy.die() spends its burst of motes and calls remove(); for the film's monsters remove() lets the body topple away from
// her blow (a pivot at its feet), bounce once, lie a moment and sink into the ground in a puff of dust.
const falls = [];
function fallOf(e) {
  const G = g(), p = G.player, root = e.rig?.root; if (!root || !root.parent) return;
  const big = !!(e.T?.boss || e.giant);
  const pivot = new THREE.Group(); pivot.position.copy(root.position); root.parent.add(pivot);
  root.position.set(0, 0, 0); pivot.add(root);
  const a = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z), dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
  const axis = new THREE.Vector3().crossVectors(UP, dir).normalize();
  falls.push({ pivot, root, axis, dir, t: 0, big, base: pivot.position.clone(), dust: false, e });
}
function fallStep(dt) {
  const G = g();
  for (let i = falls.length - 1; i >= 0; i--) {
    const f = falls[i]; f.t += dt;
    const T1 = f.big ? .95 : .42, hold = f.big ? 2.2 : .75, sink = f.big ? 1.2 : .55;
    const u = clamp01(f.t / T1), ang = (u * u) * 1.45 - (u >= 1 ? Math.sin(clamp01((f.t - T1) / .22) * Math.PI) * .08 : 0);
    f.pivot.quaternion.setFromAxisAngle(f.axis, ang);
    const slide = (f.big ? .8 : 1.4) * ease(f.t / (T1 + .2));
    f.pivot.position.copy(f.base).addScaledVector(f.dir, slide);
    if (!f.dust && u >= 1) {
      f.dust = true;
      const at = f.pivot.position.clone().addScaledVector(f.dir, f.big ? 3 : 1); at.y = ground(at.x, at.z) + .2;
      G.fx.spawn(at, f.big ? 40 : 14, { colors: ['#d8ccb4', '#b8ab92', '#efe6d4'], speed: f.big ? 6 : 3, life: f.big ? 1.1 : .6, gravity: -.4, size: f.big ? .4 : .18, spread: f.big ? 3 : .9 });
      if (f.big) film.kick = Math.max(film.kick, .5);
    }
    if (f.t > T1 + hold) f.pivot.position.y -= ease((f.t - T1 - hold) / sink) * (f.big ? 4 : 1.6);
    if (f.t > T1 + hold + sink) { f.pivot.removeFromParent(); falls.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- the film
// A shot: sec long; at [x, z] her place and head her heading (radians, 0 = +z) at its start; hour; snow; fog [near, far];
// fade [in, out] through black. cam: a (the camera's bearing from the fight, relative to her first heading), d (metres),
// h (height over her feet), fov; each a value or [from, to] eased over the shot. fr: where the fight sits in the frame.
// foes: [{type, a, d}] the region's monsters round her at the start (bearing from her heading, metres); more: [[t, [...]]]
// more coming in later. fight: a giant before her. beats: [[t, what, arg]]: 'leap' / 'bound' / 'dash' / 'charge' (a skill
// that carries her, aimed at the nearest monster), 'roll' (out to one side), 'heavy' (hold the attack: a charged blow),
// 'cast' (a skill, at her target), 'doom' (the n nearest may now die: the next blow that lands kills each), 'run'.
// Between beats she does what a player does: closes on the nearest monster and swings, the combo running on.
// talk: {town}: she walks up to a villager on the town's plaza and they talk.
const P_SNOW = [-1126, -4034], P_SNOW2 = [-1150, -4062], P_FOREST = [-858, -4258], P_SCRUB = [-2178, -538], P_SHORE = [2600, 1600], P_ASH = [2622, 1702], P_ORCHARD = [-4617, -2007];
const FR = [.75, .68];
const FOG = [55, 210];
export const SHOTS = [
  // 1. the snow of Olympus: the beasts of the slope come at her; she leaps in among them
  { id: 'snow', sec: 7.6, at: P_SNOW, head: Math.PI, hour: 9.6, snow: true, fog: [50, 190], fade: [.45, .14],
    foes: [{ type: 'rockRam', a: -.25, d: 9 }, { type: 'pardus', a: .3, d: 10 }, { type: 'rockRam', a: .05, d: 13 }, { type: 'pardus', a: -.55, d: 12 }],
    more: [[3.4, [{ type: 'pardus', a: .7, d: 11 }, { type: 'rockRam', a: .45, d: 14 }]]],
    beats: [[.15, 'run'], [.55, 'leap'], [1.4, 'doom', 1], [2.25, 'cast', 'whirl'], [3.3, 'roll', 1], [3.75, 'doom', 2], [3.85, 'cast', 'thunder'], [5.2, 'doom', 2], [5.25, 'heavy', .75], [6.4, 'doom', 9], [6.45, 'cast', 'crescent']],
    cam: { a: [Math.PI + .4, Math.PI + .15], d: [14, 12.5], h: [5.6, 4.8], fov: 34 } },
  // 2. a word in Dion, the village under the mountain
  { id: 'talk', sec: 4.2, talk: { town: 'dion' }, hour: 10.4, fog: FOG, fade: [.14, .14], fr: [.72, .6],
    cam: { a: [Math.PI * .5 - .15, Math.PI * .5 - .35], d: [10, 8.8], h: [2.4, 2.1], fov: 30 } },
  // 3. the dry steppe of the west, the ruin of a temple on the skyline: the raiders of the road
  { id: 'steppe', sec: 7.2, at: P_SCRUB, head: 0, hour: 16.4, fog: FOG, fade: [.14, .14],
    foes: [{ type: 'jackalRaider', a: -.2, d: 10 }, { type: 'stripedHyena', a: .35, d: 9 }, { type: 'jackalRaider', a: .1, d: 14 }, { type: 'scorpion', a: -.5, d: 12 }, { type: 'stripedHyena', a: .6, d: 13 }],
    beats: [[.1, 'run'], [.45, 'doom', 1], [.5, 'cast', 'fireball'], [1.3, 'bound'], [2.6, 'roll', -1], [3.1, 'doom', 2], [3.2, 'cast', 'hellfire'], [4.6, 'dash'], [5.4, 'doom', 9], [5.45, 'cast', 'titanedge']],
    cam: { a: [Math.PI + .35, Math.PI + .15], d: [12.5, 11.5], h: [6.2, 5.6], fov: 34 } },
  // 4. the pine wood under Olympus in the morning: the wolves of the wood
  { id: 'forest', sec: 6.8, at: P_FOREST, head: .8, hour: 8.6, fog: [45, 170], fade: [.14, .14],
    foes: [{ type: 'wolf', a: -.25, d: 9 }, { type: 'wolf', a: .2, d: 10 }, { type: 'lynx', a: .5, d: 12 }, { type: 'wolf', a: -.05, d: 13 }],
    more: [[3, [{ type: 'wolf', a: .8, d: 11 }, { type: 'wolf', a: -.7, d: 12 }]]],
    beats: [[.1, 'run'], [.5, 'charge'], [1.5, 'doom', 1], [2.1, 'doom', 2], [2.15, 'cast', 'chain'], [3.2, 'roll', 1], [3.9, 'doom', 2], [4.0, 'cast', 'harvest'], [5.3, 'doom', 9], [5.35, 'cast', 'titanedge']],
    cam: { a: [Math.PI + .35, Math.PI + .1], d: [13, 12], h: [5.4, 4.8], fov: 34 } },
  // 5. the shore of Thera in the late sun: what crawls out of the sea
  { id: 'shore', sec: 6.4, at: P_SHORE, head: 2.6, hour: 16.8, fog: FOG, fade: [.14, .14],
    foes: [{ type: 'crab', a: -.35, d: 9 }, { type: 'serpent', a: .15, d: 11 }, { type: 'crab', a: .45, d: 9.5 }, { type: 'crab', a: 0, d: 13 }],
    beats: [[.1, 'run'], [.7, 'doom', 1], [.75, 'cast', 'wave'], [2.1, 'roll', -1], [2.6, 'doom', 1], [2.7, 'heavy', .7], [4.0, 'leap'], [4.6, 'doom', 9], [4.75, 'cast', 'earthsplit']],
    cam: { a: [Math.PI + .35, Math.PI + .15], d: [13.5, 12.5], h: [5.4, 4.8], fov: 34 } },
  // 6. the giants. The Erymanthian Boar in the orchards of the west: it charges, she rolls clear, then Gaia's spikes finish it
  { id: 'boar', sec: 8.4, at: P_ORCHARD, head: 3.2, hour: 9, fog: FOG, fade: [.14, .14], fight: { type: 'giant_erymanthos', d: 13 }, fr: [.71, .68],
    beats: [[.1, 'run'], [.9, 'cast', 'storm'], [1.9, 'roll', 1], [2.5, 'cast', 'crescent'], [3.5, 'roll', -1], [4.1, 'cast', 'quake'], [5.6, 'doom', 1], [5.65, 'cast', 'gaia']],
    cam: { a: [Math.PI + .6, Math.PI + .3], d: [18, 16], h: [6.4, 5.6], fov: 34 } },
  // Lykaon in the snow: the wolf-king's lunge, her ice, a rain of meteors, then the Inferno
  { id: 'lykaon', sec: 8.4, at: P_SNOW2, head: 0, hour: 12.5, snow: true, fog: [50, 190], fade: [.14, .14], fight: { type: 'giant_lykaon', d: 12 }, fr: [.71, .68],
    beats: [[.1, 'run'], [.8, 'cast', 'iceprison'], [2.3, 'leap'], [3.6, 'cast', 'meteor'], [5.4, 'doom', 1], [5.45, 'cast', 'inferno']],
    cam: { a: [Math.PI + .45, Math.PI + .15], d: [17, 15.5], h: [6.2, 5.4], fov: 34 } },
  // Polyphemus on the ash against the setting sun: the giant's club, her fire, and the Oath to end it
  { id: 'cyclops', sec: 9.2, at: P_ASH, head: -.4, hour: 18.25, fog: FOG, fade: [.14, .9], fight: { type: 'giant_polyphemos', d: 13 }, fr: [.7, .7],
    beats: [[.1, 'run'], [.9, 'cast', 'hellfire'], [2.5, 'cast', 'wave'], [4.0, 'heavy', .8], [5.3, 'doom', 1], [5.35, 'cast', 'oath']],
    cam: { a: [Math.PI + .65, Math.PI + .25], d: [19, 21], h: [6.4, 8], fov: 35 } },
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
  if (!armour) { for (const k of Object.keys(H.gear)) H.gear[k] = null; G.player.wearGear?.(); return { weapon: H.weapon }; }
  for (const cat of ['helmet', 'body', 'boots', 'wings', 'shield']) { const id = C.makeId(`set_${setId}_${cat}`, null, suf); if (!id) continue; H.addGear(id); H.wear(id); }
  G.player.wearGear?.();
  return { weapon: H.weapon, gear: { ...H.gear } };
}

// once, before the first shot
export async function setup(o = {}) {
  const G = g(), H = G.hero;
  quiet(); stopWorldSpawns(); clearFoes(); hideCss();
  // the finest grid the game has (render.js GFX.cap would otherwise step the grid coarser on a big drawing buffer)
  GFX.cap = 1e9; GFX.load = 1; G.R.resize();
  antialias({ msaa: o.msaa ?? 4, fxaa: o.fxaa ?? true });
  log('buffer', G.R.w, G.R.h, 'dpr', devicePixelRatio);
  if (o.set) log('wear', JSON.stringify(await wearSet(o.set, o.rarity || 'l', o.weapon || 'sword1', o.armour !== false)));
  // every skill the film calls on is hers (the director's: no save is touched)
  for (const s of SHOTS) for (const [, w, id] of s.beats || []) {
    const sid = w === 'cast' ? id : ['leap', 'bound', 'dash', 'charge'].includes(w) ? w : null;
    if (sid && !H.skills.includes(sid)) H.skills.push(sid);
  }
  G.dropLoot = () => {}; // no spoils on the ground
  // a giant's hide turns most of a blow (a few points): those small numbers read as misses on film; the big ones stay
  const ft = G.ui.floatText; G.ui.floatText = (x, y, text, kind, o2) => (typeof text === 'number' && text < 100 ? undefined : ft(x, y, text, kind, o2));
  // impacts: the game's random jitter would shake a 60 fps film; a soft, damped jolt of the director's camera instead
  G.shake = (s) => { film.kick = Math.max(film.kick, Math.min(.6, s)); };
  film = { fps: o.fps || 60, sm: null, kick: 0, kt: 0 };
  G.hero.hp = G.hero.maxHp;
  fadeEl();
  return SHOTS.map((s) => ({ id: s.id, n: Math.round(s.sec * film.fps) }));
}

// a talk: Val on the town's plaza, the nearest villager (one who talks, not one who trades) whose spot gives a clear line
async function talkSetup(s) {
  const G = g(), S = (G.poiTowns || []).find((t) => t.id === s.talk.town);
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
// the bearing step (from the shot's own) that keeps the camera's line to both of them clear of houses, or null
function talkBearing(s, npc, spot) {
  const G = g(); if (!G.camPathHit) return 0;
  const a0 = Math.atan2(npc.pos.x - spot.x, npc.pos.z - spot.z) + Math.PI;
  const vx = npc.pos.x + Math.sin(a0) * 2.2, vz = npc.pos.z + Math.cos(a0) * 2.2, head = Math.atan2(npc.pos.x - vx, npc.pos.z - vz);
  const c = s.cam, gy = ground(vx, vz);
  const her = new THREE.Vector3(vx, gy + 1.2, vz), him = new THREE.Vector3(npc.pos.x, ground(npc.pos.x, npc.pos.z) + 1.2, npc.pos.z);
  const start = new THREE.Vector3(vx + Math.sin(a0) * 2.6, gy + 1.2, vz + Math.cos(a0) * 2.6);
  for (const dl of [0, .2, -.2, .4, -.4, .6, -.6, .85, -.85]) {
    let clear = true;
    for (const k of [0, .5, 1]) {
      const q = ease2(k), a = head + val(c.a, q) + dl, d = val(c.d, q), x = vx + Math.sin(a) * d, z = vz + Math.cos(a) * d;
      const cp = new THREE.Vector3(x, Math.max(ground(x, z) + .5, gy + val(c.h, q)), z);
      if (G.camPathHit(cp, her) || G.camPathHit(cp, him) || G.camPathHit(cp, start)) { clear = false; break; }
    }
    if (clear) return dl;
  }
  return null;
}
// a fight's opening bearing: the smallest turn from the shot's own that keeps trees and houses out of the line to her and
// to the monsters at the start, the middle and the end of its camera move
function clearBearing(s, centre, foesAt) {
  const G = g(), p = G.player, c = s.cam; if (!G.camPathHit) return 0;
  const her = new THREE.Vector3(p.pos.x, ground(p.pos.x, p.pos.z) + 1.2, p.pos.z);
  const pts = [her, ...foesAt.map((f) => new THREE.Vector3(f.x, ground(f.x, f.z) + (s.fight ? 2.5 : 1), f.z))];
  for (const dl of [0, .15, -.15, .3, -.3, .45, -.45, .6, -.6, .8, -.8, 1, -1, 1.25, -1.25]) {
    let hits = 0;
    for (const k of [0, .5, 1]) {
      const q = ease2(k), a = film.head + val(c.a, q) + dl, d = val(c.d, q), x = centre.x + Math.sin(a) * d, z = centre.z + Math.cos(a) * d;
      const cp = new THREE.Vector3(x, Math.max(ground(x, z) + .5, p.pos.y + val(c.h, q)), z);
      for (const t of pts) if (G.camPathHit(cp, t)) hits++;
    }
    if (!hits) { log('bearing', s.id, dl); return dl; }
  }
  log('bearing', s.id, 'none clear'); return 0;
}

// a fight wants open ground: the nearest spot to the shot's own (rings of candidates out to 60 m) with nothing solid (a
// trunk, a rock, a wall: the world's colliders) within 10 m of her, nor along the strip where the camera stands, and no water
function findClear(s) {
  const G = g(), W = G.world, C = W.collide; if (!C?.blocked) return s.at;
  const head = s.head, ca = head + val(s.cam.a, .5), d = val(s.cam.d, 0) + 6;
  const clear = (x, z) => {
    for (let gx = -10; gx <= 10; gx += 2) for (let gz = -10; gz <= 10; gz += 2) {
      if (gx * gx + gz * gz > 100) continue;
      const px = x + gx + Math.sin(head) * 4, pz = z + gz + Math.cos(head) * 4; // (the fight's middle: a few steps ahead of her)
      if (C.blocked(px, pz, .6) || (W.depthAt?.(px, pz) ?? 0) > .05) return false;
    }
    for (let k = 4; k <= d; k += 2) for (const w of [-2.5, 0, 2.5]) {
      const px = x + Math.sin(ca) * k + Math.cos(ca) * w, pz = z + Math.cos(ca) * k - Math.sin(ca) * w;
      if (C.blocked(px, pz, .8)) return false;
    }
    return true;
  };
  for (let r = 0; r <= 60; r += 6) for (let i = 0; i < (r ? 10 : 1); i++) {
    const a = i / 10 * Math.PI * 2, x = s.at[0] + Math.sin(a) * r, z = s.at[1] + Math.cos(a) * r;
    if (clear(x, z)) { if (r) log('clear ground', s.id, Math.round(x), Math.round(z)); return [x, z]; }
  }
  log('clear ground', s.id, 'none'); return s.at;
}

// readies shot j; returns its frame count. tick(i, n) is then set on window.__tick
export async function shot(j) {
  const G = g(), p = G.player, H = G.hero, s = SHOTS[j], fps = film.fps, n = Math.round(s.sec * fps);
  quiet(); stickOff(); endTalk(); clearFoes(); film.delta = 0;
  p.walkTarget = false; p.roll = -1; p.cancelAttack?.(); p.cancelCharge?.();
  let talk = null;
  if (s.talk) talk = await talkSetup(s);
  else {
    await G.teleport(s.at[0], s.at[1]); await steps(60, true); // (the colliders of the place stream in with it)
    const at = findClear(s); if (at !== s.at) await G.teleport(at[0], at[1]);
    film.head = s.head; p.facing = s.head; p.rig.root.rotation.y = s.head;
  }
  if (s.hour != null) setHour(s.hour, s.rain || 0);
  cam.fog = s.fog || null;
  snowStep(0, !!s.snow);
  film.sm = null; film.kick = 0;
  // the talk: she walks the last few steps up to the villager, they face each other and talk
  let npc = null, walkFrom = null, walkTo = null;
  if (talk) {
    for (const c of talk.cands.slice(0, 8)) { const dl = talkBearing(s, c, talk.spot); if (dl != null) { npc = c; film.delta = dl; log('talk pick', c.role, c.key, dl); break; } }
    npc = npc || talk.cands[0] || null;
    if (npc) {
      const a = Math.atan2(npc.pos.x - talk.spot.x, npc.pos.z - talk.spot.z) + Math.PI; // from the villager, towards the plaza
      walkTo = new THREE.Vector3(npc.pos.x + Math.sin(a) * 2.2, 0, npc.pos.z + Math.cos(a) * 2.2);
      walkFrom = walkTo.clone().add(new THREE.Vector3(Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6));
      await G.teleport(walkFrom.x, walkFrom.z);
      film.head = Math.atan2(npc.pos.x - walkTo.x, npc.pos.z - walkTo.z); p.facing = film.head; p.rig.root.rotation.y = film.head;
      npc.facing = film.head + Math.PI; npc.rig.root.rotation.y = npc.facing; npc.mode = 'idle'; npc.target = null; npc.t = 1e6;
      for (const m of G.villagers?.values() || []) if (m !== npc && Math.hypot(m.pos.x - walkTo.x, m.pos.z - walkTo.z) < 22) { m.hidden = true; if (m.rig) m.rig.root.visible = false; m.mode = 'home'; m.t = 1e6; }
    } else film.head = p.facing;
  }
  if (!talk) await steps(s.warm ?? 150, true); // the place streams in (drawn nothing, so quick)
  else for (let i = 0; i < 30; i++) await V().step();
  if (npc) { npc.rig.root.rotation.y = npc.facing; npc.mode = 'idle'; npc.target = null; }

  // ---- the monsters
  const pack = [];
  const arm = (e, boss) => {
    e._film = true; noPlate(e);
    e.maxHp = Math.round(e.maxHp * (boss ? 1 : 1)); e.hp = e.maxHp;
    // a blow never takes it below full health until it is doomed; then the next one kills
    const dmg = e.damage.bind(e);
    e.damage = (amt, from, o) => { if (!e.dead) e.hp = e._doom ? Math.min(e.hp, 1) : e.maxHp; return dmg(amt, from, o); };
    e.remove = () => fallOf(e);
    // nor any other way (a burn's last tick, a skill's own kill): it dies when the film says so
    const die = e.die.bind(e);
    e.die = () => { if (e._doom || e.dead) return die(); e.hp = e.maxHp; };
    pack.push(e); return e;
  };
  const spawnAt = (f, from) => {
    const a = film.head + f.a, x = from.x + Math.sin(a) * f.d, z = from.z + Math.cos(a) * f.d;
    try {
      const e = G.spawnEnemy(f.type, x, z, { level: Math.max(1, H.level), mgr: G.roamers, facing: a + Math.PI, aggroBonus: 60, spawnFx: false });
      e.facing = a + Math.PI; e.aggro = 200; e.engage?.(); if (e.state === 'idle' || e.state === 'lurk' || e.state === 'patrol') e.state = 'chase';
      return arm(e, false);
    } catch (err) { log('spawn', f.type, err.message); return null; }
  };
  let boss = null;
  const start = p.pos.clone();
  if (s.fight) {
    const a = film.head, x = p.pos.x + Math.sin(a) * s.fight.d, z = p.pos.z + Math.cos(a) * s.fight.d;
    try {
      boss = G.spawnEnemy(s.fight.type, x, z, { level: Math.max(1, H.level), mgr: G.roamers, facing: a + Math.PI });
      boss.facing = a + Math.PI; boss.engage?.(); arm(boss, true);
    } catch (e) { log('spawn', s.fight.type, e.message); }
  }
  for (const f of s.foes || []) spawnAt(f, start);
  const live = () => pack.filter((e) => !e.dead);

  // ---- the camera: on a point between her and the fight, eased (her steps, rolls and swings never shake it); its bearing
  // set from her first heading and drifting slowly round; the fight held at fr of the frame
  const centre0 = live().length ? live().reduce((v, e) => v.add(new THREE.Vector3(e.pos.x, 0, e.pos.z)), new THREE.Vector3()).multiplyScalar(1 / live().length) : p.pos.clone();
  const anchorNow = () => {
    if (npc) return new THREE.Vector3(lerp(p.pos.x, npc.pos.x, .45), 0, lerp(p.pos.z, npc.pos.z, .45));
    const L = live().filter((e) => flat(e.pos, p.pos) < (boss ? 30 : 11));
    const v = new THREE.Vector3(p.pos.x, 0, p.pos.z);
    if (L.length) {
      const c = new THREE.Vector3(); for (const e of L) c.add(new THREE.Vector3(e.pos.x, 0, e.pos.z)); c.multiplyScalar(1 / L.length);
      v.lerp(c, boss ? .4 : .25);
    }
    return v;
  };
  if (!talk) film.delta = clearBearing(s, new THREE.Vector3(lerp(p.pos.x, centre0.x, .3), 0, lerp(p.pos.z, centre0.z, .3)), live().map((e) => e.pos));
  const bossH = boss ? (boss.T.height || 4) * (boss.baseScale ? 1 : 1) : 0;
  // the distance opens out when the fight spreads (a monster flung away, one coming in), so all of it stays in the frame's
  // right half; it closes back in, slowly, when they are on her again
  const spread = () => {
    if (npc) return 0;
    const a = anchorNow(); let r = flat(p.pos, a);
    for (const e of live()) { const d = flat(e.pos, a); if (d < (boss ? 30 : 13)) r = Math.max(r, d + (e.radius || .6)); }
    return r;
  };
  film.dd = null;
  const camPose = (k, follow) => {
    const delta = film.delta || 0;
    const c = s.cam, q = ease2(k), fr = s.fr || FR;
    const want = anchorNow();
    const sm = film.sm || (film.sm = { x: want.x, z: want.z, vx: 0, vz: 0 });
    if (follow) { // a critically damped spring: no lag-jerk when she rolls or leaps
      const w = 2.4, dt = 1 / fps;
      const ax = (want.x - sm.x) * w * w - 2 * w * sm.vx, az = (want.z - sm.z) * w * w - 2 * w * sm.vz;
      sm.vx += ax * dt; sm.vz += az * dt; sm.x += sm.vx * dt; sm.z += sm.vz * dt;
      const dw = Math.min(val(c.d, q) + 3.5, Math.max(val(c.d, q), 2.6 * spread() + 2));
      film.dd = film.dd == null ? dw : film.dd + (dw - film.dd) * (1 - Math.exp((dw > film.dd ? -1.6 : -.6) / fps));
    }
    const a = film.head + val(c.a, q) + delta, d = film.dd ?? val(c.d, q), x = sm.x + Math.sin(a) * d, z = sm.z + Math.cos(a) * d;
    const gy = Math.max(ground(sm.x, sm.z), p.pos.y - 3), y = Math.max(ground(x, z) + .8, gy + val(c.h, q) * Math.sqrt(d / val(c.d, q))), fov = val(c.fov, q);
    const aim = new THREE.Vector3(sm.x, gy + 1.1 + bossH * .18, sm.z);
    const pos = new THREE.Vector3(x, y, z);
    // the jolt of a heavy blow: a short, damped dip of camera and aim together
    if (film.kick > .001) { const kk = film.kick * Math.sin(film.kt * 38) * .16; pos.y -= kk; aim.y -= kk; }
    return { pos, look: framed(pos, aim, fov, fr), fov };
  };
  const camAt = (k) => { const P = camPose(k, true); camSet(P.pos, P.look, P.fov); };

  // ---- her: the beats, and between them a fighter's habits
  const beats = (s.beats || []).map(([t, w, arg]) => ({ f: Math.round(t * fps), w, arg }));
  const more = (s.more || []).map(([t, list]) => ({ f: Math.round(t * fps), list }));
  const fade = fadeEl(), [fi, fo] = s.fade || [0, 0];
  const st = { rollT: 0, holdT: 0, swingT: 0, side: 1, sprint: 0, doomed: [] };
  const nearest = (prefDoom = true) => {
    let tg = null, td = 1e9;
    for (const e of live()) { const d = flat(e.pos, p.pos) - (prefDoom && e._doom ? 3 : 0); if (d < td) { td = d; tg = e; } }
    return tg;
  };
  const aimFoe = (e) => aimAt(new THREE.Vector3(e.pos.x, e.pos.y + Math.min(2.2, (e.T?.height || 1.6) * .45), e.pos.z));
  const cast = (id, until = t + .7) => {
    const to = nearest(); if (to) { p.facing = Math.atan2(to.pos.x - p.pos.x, to.pos.z - p.pos.z); aimFoe(to); } // (out of a roll she faces the way she rolled)
    H.cds[id] = 0; H.mp = H.maxMp; H.ult = H.ultMax ?? H.ult;
    let ok = false; try { ok = G.castSkillId(id); } catch (e) { log('cast', id, e.message); }
    if (ok) log('cast', s.id, id, t.toFixed(2)); else if (!retry.some((r) => r.id === id)) retry.push({ id, until }); // (still in the last skill's lock: again next frame)
    return ok;
  };
  const retry = []; let t = 0;
  const doom = (k) => {
    const L = live().filter((e) => !e._doom).sort((a, b) => flat(a.pos, p.pos) - flat(b.pos, p.pos)).slice(0, k);
    for (const e of L) { e._doom = true; e._doomT = 0; e.hp = Math.min(e.hp, 1); }
  };
  let bossWind = 0, lastRoll = -9;
  const talkAt = Math.round(1.25 * fps);
  const tick = (i) => {
    const k = n > 1 ? i / (n - 1) : 0; t = i / fps;
    H.hp = H.maxHp; H.mp = H.maxMp; p.st = p.stMax ?? p.st; p.tired = false;
    film.kt += 1 / fps; film.kick *= Math.exp(-7 / fps);
    fallStep(1 / fps);
    if (talk) {
      if (walkFrom && t < 1.15) { // the last steps up to the villager
        const u = ease(t / 1.15); p.walkTarget = true;
        p.pos.x = lerp(walkFrom.x, walkTo.x, u); p.pos.z = lerp(walkFrom.z, walkTo.z, u); p.pos.y = ground(p.pos.x, p.pos.z);
        p.facing = film.head; p.rig.root.rotation.y = film.head;
        p.anim.moving = t < 1.05; p.anim.speed = .5; p.anim.run = false;
      } else { p.walkTarget = false; p.anim.moving = false; stickOff(); }
      if (i === talkAt && npc) { try { npc.interact.onUse(); } catch (e) { log('talk', e.message); } log('talk', npc.role, npc.key); }
      if (npc && i > talkAt) { npc.anim.talk = true; npc.facing = film.head + Math.PI; }
    } else {
      p.walkTarget = false; input.attackHeld = false; input.sprintHeld = false;
      for (const m of more) if (m.f === i) for (const f of m.list) { const e = spawnAt(f, p.pos); if (e) { e.state = 'chase'; } }
      for (const e of live()) {
        if (e._doom) { e._doomT += 1 / fps; e.hp = Math.min(e.hp, 1); if (e._doomT > (e.giant ? 2.6 : 1.1)) { try { e.damage(e.maxHp, p.pos, { heavy: true }); } catch (err) { e.die?.(); } } }
        else if (e.hp < e.maxHp * .35) e.hp = e.maxHp; // (a burn or a poison tick never kills before its time)
      }
      const tg = nearest();
      if (tg) aimFoe(tg);
      let acted = false;
      for (let r = retry.length - 1; r >= 0; r--) { const R = retry[r]; if (t > R.until) { retry.splice(r, 1); log('cast failed', s.id, R.id); continue; } retry.splice(r, 1); if (cast(R.id, R.until)) acted = true; }
      for (const b of beats) if (b.f === i) {
        acted = true;
        if (b.w === 'run') st.sprint = .9;
        else if (b.w === 'doom') doom(b.arg);
        else if (b.w === 'roll') { st.side = b.arg || -st.side; st.rollT = .42; lastRoll = t; }
        else if (b.w === 'heavy') st.holdT = b.arg || .8;
        else if (b.w === 'cast') cast(b.arg);
        else if (['leap', 'bound', 'dash', 'charge'].includes(b.w)) { // into the thick of them: the nearest that is a few steps off, else the nearest
          const L = live().filter((e) => { const d = flat(e.pos, p.pos); return d > 3 && d < 10; }).sort((a, c) => flat(a.pos, p.pos) - flat(c.pos, p.pos));
          const to = L[0] || tg; if (to) aimFoe(to); cast(b.w);
        }
      }
      // a giant winding up its blow: she rolls out of it (each wind-up once), a beat before it lands
      if (boss && !boss.dead) {
        const winding = boss.state === 'windup' || boss.state === 'leapWind' || boss.state === 'rushWind' || boss.mabS?.ph === 'wind' || boss.feat?.ph === 'wind';
        bossWind = winding ? bossWind + 1 / fps : 0;
        if (bossWind > .28 && t - lastRoll > 1 && st.rollT <= 0 && flat(boss.pos, p.pos) < 9) { st.side = -st.side; st.rollT = .42; lastRoll = t; log('evade', s.id, t.toFixed(2)); }
      }
      if (st.rollT > 0) { // out to one side of the monster, a little back
        if (tg) { const a = Math.atan2(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z) + st.side * 1.9; stickTo(Math.sin(a), Math.cos(a), 1); }
        if (Math.abs(st.rollT - .42) < 1e-6) input.edges.add('dodge');
        st.rollT -= 1 / fps; if (st.rollT <= 0) stickOff();
      } else if (st.holdT > 0) { // the held blow: planted, the glow gathering, then let go
        input.stick.x = input.stick.y = 0; input.attackHeld = true; st.holdT -= 1 / fps;
      } else if (tg && !acted) {
        const td = flat(tg.pos, p.pos), reach = (tg.radius || .8) + (tg.giant ? 2.6 : 1.7);
        if (td > reach) { stickTo(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z, 1); input.sprintHeld = st.sprint > 0 || td > 6; }
        else { input.stick.x = input.stick.y = 0; st.swingT -= 1 / fps; if (st.swingT <= 0) { input.edges.add('attack'); st.swingT = .2; } }
      } else if (!tg) stickOff();
      st.sprint -= 1 / fps;
    }
    camAt(k); cut();
    snowStep(1 / fps, !!s.snow);
    fade.style.opacity = String(fi && t < fi ? 1 - ease(t / fi) : fo && t > s.sec - fo ? ease((t - (s.sec - fo)) / fo) : 0);
    if (i % 30 === 0) sharpen();
  };
  // a few drawn frames for the shaders and the camera to settle before the first captured one
  film.sm = null; camAt(0); cut(); sharpen();
  for (let i = 0; i < 4; i++) { await V().step(1 / fps); camAt(0); cut(); }
  film.sm = null; film.kick = 0;
  window.__tick = tick;
  return n;
}
