// BETA ONLINE, Phase C: the sanctuary, where a signed-in player chooses a character (spec 5). It opens after the sign-in
// (home.js -> main.js). Roy 26.10 18:08: the harbour of the campaign's home screen at the world's hour, with a temple
// standing where Val stands there, and no Val; the characters stand in the temple, whole, head to feet, in the gear they
// wear now (temple.js, heroes.js). Roy's pick (26.10): the grand portico at the side, cut into the harbour's hillside, a
// character in each of its five bays, a window over each with its name and level; an empty bay's says "+ New hero".
// Round 2 (Roy 27.10 06:08, spec-2610.md last section; ONLINE ONLY):
//   1. the temple and the hill drawn with real depth and light (temple.js);
//   2. every window here in the game's own window language: the satchel / skills / stats plate (dark plum, a thin gold
//      line, gold titles, the gold confirm button, the quiet dark buttons with a gold hairline; style.css "select v2");
//   3. every hero turned the same way (FACING, Thalia's turn in round 1), each on its own plinth in its bay;
//   4. no frame round the chosen hero: its plinth holds a ring of light and the hero breathes; a hovered plinth glows faintly;
//   5. no arrows in the chosen hero's window (Shift + left / right still moves a hero one place, unadvertised);
//   6. no "Signed in as": the last character played is chosen when the sanctuary opens (remembered on this device per
//      account, LAST_KEY; on a new device, the one the server saved last, characters.updated_at);
//   7. deleting lives in the bottom bar beside Settings: "Delete character" marks the heroes to delete (a click or Enter on
//      each), Continue then asks for each in turn: the window that says it cannot be undone, the name typed, the delete
//      button held for two seconds; the server compares the name again (delete_character);
//   8. one key hint only: Enter enters the world.
// Keys: left / right choose a place in the temple (as seen, in every language), Enter enters the world or creates (in delete mode:
// marks), down goes to Enter world and on to the bottom bar, up comes back; Delete starts delete mode; Esc leaves it.
// The mouse: a character or a "+" (click to choose, double-click to enter or create), and every button.
// Character creation (Phase D) is creator.js, on the same stage.
import * as THREE from '../three.module.min.js';
import { createRenderer, pxRig } from '../render.js';
import { LANG } from '../i18n.js';
import { icon, ICONS } from '../home.js';
import { LOOP } from '../homescene.js';
import { createBackdrop } from './backdrop.js';
import { createTemple, templeBox } from './temple.js';
import { heroOf, dropHero } from './heroes.js';
import { initSelectPose, selectPose, poseAt, poseOf, visitKinds, SEL_WING } from './selectposes.js'; // (Roy 27.10 09:19: each hero's relaxed pose, the stance when chosen)
import { ot } from './strings.js';
import { errorText } from './messages.js';
import { normName } from './names.js';
import { uploadPortrait } from './portrait.js';
import { openCreator } from './creator.js';
import { safeAppearance } from './appearance.js';
import { isFlightId } from '../catalog.js'; // (STAFF thread: winged heroes fly on the select)
import { registerStaffItems, isStaffItem } from './staffitems.js';
// the way a hero fights (the weapon chosen at the start), shown beside its level
const fightStyle = (c) => ot(safeAppearance(c.appearance).weapon);

const STAGE_W = 1280, STAGE_H = 720, SLOTS = 5, HOLD_MS = 2000;
// (Roy 19.11) the band of the stage's height, top and bottom in stage px, that a window may not cut, per screen (sanctuary fit)
const FIT_SAFE = { select: [196, 596], create: [52, 716] };
// Roy 27.11 ("the selectable characters stand too close to the edge; they need to be farther from it", a 21:9 window): on the
// select, a window wider than 16:9 shows at least WIDE_M stage px more on each side than the stage (it no longer fills the
// width by cutting the top and bottom away), and that side is the scene carried on (.swide: backdrop.js / temple.js pad, at
// most WIDE_PAD scene px a side), so the leftmost hero and the annex stand WIDE_M further in. 16:9 and narrower, and the
// creator: as before.
const WIDE_M = 200, WIDE_PAD = 240, SW = 640, SH = 360; // (SW x SH: the scene's picture, backdrop.js / temple.js W x H)
// every hero faces us the same way (Roy 27.10: "the way Thalia looks is spot on"): her turn in the round-1 screen
export const FACING = -.1;
// a few more 9x9 pixel icons for these screens
Object.assign(ICONS, {
  up: ['....#....', '...###...', '..#####..', '.#######.', '#########', '...###...', '...###...', '...###...', '...###...'],
  down: ['...###...', '...###...', '...###...', '...###...', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  left: ['....#....', '...##....', '..###....', '.########', '#########', '.########', '..###....', '...##....', '....#....'],
  right: ['....#....', '....##...', '....###..', '########.', '#########', '########.', '....###..', '....##...', '....#....'],
  sun: ['....#....', '.#..#..#.', '..#####..', '..#####..', '#########', '..#####..', '..#####..', '.#..#..#.', '....#....'],
  moon: ['...####..', '..###....', '.###.....', '.###.....', '.###.....', '.###.....', '.####....', '..#####..', '...####..'],
  user: ['...###...', '..#####..', '..#####..', '...###...', '.........', '..#####..', '.#######.', '#########', '#########'],
  check: ['.........', '........#', '.......##', '......##.', '#....##..', '##..##...', '.####....', '..##.....', '.........'],
  turnL: ['..####...', '.#....#..', '#......#.', '#.......#', '###.....#', '.#......#', '.......#.', '..#...#..', '...###...'],
  turnR: ['...####..', '..#....#.', '.#......#', '#.......#', '#.....###', '#......#.', '.#.......', '..#...#..', '...###...'],
});
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lang = () => (LANG === 'he' ? 'he' : LANG === 'es' ? 'es' : 'en');
const fmtHour = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
// what a place needs from the server: the character, and from its last save the gear it wears and the weapon it holds
export const CHAR_SELECT = 'characters?select=id,slot,name,level,exp,appearance,portrait_png,portrait_at,updated_at,gear:world->hero->gear,weapon:world->hero->>weapon&order=slot.asc';
// the last character played on this device, per account (Roy 27.10: "just preselect the last character played")
export const LAST_KEY = (uid) => `so-online-last-${uid}`;
const lastGet = (uid) => { try { return uid ? localStorage.getItem(LAST_KEY(uid)) : null; } catch { return null; } };
const lastSet = (uid, id) => { try { if (uid && id) localStorage.setItem(LAST_KEY(uid), id); } catch { /* */ } };

// The temple (temple.js geo: its middle, the top of its steps where the characters stand, its scale; hill: set into the
// hillside) and the size the characters are drawn at (hk, against the small temple's). Val's feet on the home screen are
// at x 464, y 286 of the harbour's 640 x 360: the temple stands a little toward the open sea from her and a little lower
// than her ground line, so the whole pediment shows (Roy 26.10), its far end at the screen's edge.
// Roy 2.11 07:31 / 08:10: the screen's new look (option B of three): the temple square from the front and filling the screen,
// open at the back onto a landscape (temple.js land), the heroes about half its height on deeper plinths, their names on
// plates on the steps (win: 'below'), and the buttons set into a small annex of the same marble on its right (annex).
// Roy 2.11 (round 4): the temple bigger still (a bay is ~1.3 m at the heroes' scale, so the widest wings, at their widest
// beat, clear the hero beside them), no title (the game's emblem is carved along the frieze instead, temple.js), no
// "Your characters" plate, the annex's buttons text only.
// pose170 (Roy 14.11: "the temple on the select screen can be 30% bigger, the characters the same size, so they stand more
// between the columns"): tk 1.3 (temple.js tgeo). At 1.3x the temple is taller than the screen from its floor to its frieze, so
// it stands 7 px lower (its column tops at the screen's top edge, the heroes' soles within 3 px of where they stood) and 20 px
// to the right (the leftmost hero whole on the screen); the annex keeps its size and place and stands before the temple.
// Roy 21.11 ("the leftmost character must not sit right against the screen's edge; widen the temple a little"): tdx 20 -> 28,
// the temple and its five bays 8 px further right (16 stage px), more of its left end on the screen before the first hero.
export const LAYOUT = { geo: { tx: 240, sy: 300, k: 2.15, hill: false, land: true, annex: true, emblem: true, tk: 1.3, tdx: 28, tdy: 7 }, hk: 1.1, win: 'above' }; // (Roy 2.11: the window over the hero again, lighter and see-through; the + places gone, Create character with the buttons)
export const HERO_HALF = .32; // (metres: half a hero's width on the select, arms and a weapon at the side included)
export const WINGED = { w: 2.2, h: 1.4, up: .5 * .74, seraph: .26 }; // a winged hero's canvas, x the usual one (same scale: the lift and the wings in frame); up: v5, the float lowered with selectposes.js SEL_HOVER; seraph: the ADMIN's six wings rise over her head, her window clears their tips

// the 3D side: a small renderer for heroes on this stage, lit by the harbour's hour (as homescene.js renderV lights Val).
// size: the canvas in pixels; frame: metres from the feet up that fit its height (the whole figure, an upright spear too)
export function heroStage({ size = [72, 128], frame = 2.46, fov = 14 } = {}) {
  const c = document.createElement('canvas');
  // (fixed and the outline's width are kept here and changed in place by setScale: createRenderer reads both on every resize and draw)
  const ro = { fixed: [...size], alpha: true, shadows: false, fov, outlinePx: 1 };
  const R = createRenderer(c, ro);
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 1); sun.position.set(-6, 10, 8); scene.add(sun);
  const rim = new THREE.DirectionalLight('#ffffff', 1); rim.position.set(-6, 4, -6); scene.add(rim);
  const fire = new THREE.DirectionalLight('#ffa860', 0); fire.position.set(5, 2, 6); scene.add(fire); // the braziers
  const d = (frame / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2)), cy = frame / 2 - .03;
  R.camera.position.set(0, cy + .25, d); R.camera.lookAt(0, cy, 0); R.camera.near = 1; R.camera.far = d + 10; R.camera.updateProjectionMatrix(); R.camera.updateMatrixWorld();
  const foot = (1 - (new THREE.Vector3(0, 0, 0).project(R.camera).y + 1) / 2) * size[1]; // where the feet are, in canvas pixels
  const head = (1 - (new THREE.Vector3(0, 1.9, 0).project(R.camera).y + 1) / 2) * size[1]; // the top of the head (and hair)
  const _w = new THREE.Color('#ffffff');
  let k = 1, warmScene = null, gone = false;
  return {
    R, scene, size, foot, head,
    get scale() { return k; },
    // (the creator, Roy 31.10 "sharper, more 4K") draw at k times `size` (render pixels per pixel of `size`); line: the
    // outline's width in those render pixels (the hulls' and the post pass's), so the lines keep their width on screen
    setScale(nk, line = nk) {
      nk = Math.max(1, nk); if (Math.abs(nk - k) < 1e-6 && ro.outlinePx === line) return false;
      k = nk; ro.fixed[0] = Math.max(1, Math.round(size[0] * k)); ro.fixed[1] = Math.max(1, Math.round(size[1] * k));
      ro.outlinePx = line; R.post.uniforms.olw.value = Math.max(1, line); R.resize(); return true;
    },
    // the hour's light (P: the temple's palette). neutral (0..1, the creator): that share of the warm or cold cast of the
    // hour taken off and the light held at a working brightness, so a skin, a hair colour or a cloth reads as itself at
    // dusk and at night (Roy 31.10: "the character becomes darker / more red")
    light(P, { neutral = 0 } = {}) {
      const S = P.S, n = neutral;
      hemi.color.copy(S.sky).lerp(_w, n); hemi.groundColor.copy(S.ground).lerp(_w.setScalar(.5), n); _w.setScalar(1);
      hemi.intensity = Math.max(S.hemiI * 1.05 + .15, n * 1.05);
      sun.color.copy(S.sun).lerp(_w, n); sun.intensity = Math.max(S.sunI * .95 + .1, n * .95);
      rim.color.copy(P.night > .5 ? S.moonC : S.glow).lerp(_w, n * .6); rim.intensity = .9 + S.glowK;
      fire.intensity = (.15 + P.night * .65) * (1 - n * .7);
    },
    // draw rig r (alone) into the 2D canvas `out` (scaled to its size: a render larger than `out` is filtered down)
    draw(r, out) {
      pxRig(r.root); // (materials put on since the rig was last animated, a look changed in place: drawn pixel-shaded at once, never one frame plain)
      scene.add(r.root);
      try {
        R.render(scene); const x = out.getContext('2d');
        const down = R.renderer.domElement.width > out.width; x.imageSmoothingEnabled = down; if (down) x.imageSmoothingQuality = 'high';
        x.clearRect(0, 0, out.width, out.height); x.drawImage(R.renderer.domElement, 0, 0, out.width, out.height);
      } finally { scene.remove(r.root); }
    },
    // render rig r once without showing it (the creator's warm-up: its shaders compiled and its textures sent to the GPU
    // before the look is chosen, so the change itself costs a frame, not a stall). The shaders compile off the main thread
    // where the browser can (three's compileAsync, KHR_parallel_shader_compile), then one draw sends the textures; in a scene
    // of its own with the same lights (the shaders depend on them), so the hero drawn meanwhile never shows it.
    async warm(r) {
      const ws = warmScene ||= new THREE.Scene().add(hemi.clone(), sun.clone(), rim.clone(), fire.clone());
      pxRig(r.root); ws.add(r.root);
      try { if (R.renderer.compileAsync) await R.renderer.compileAsync(ws, R.camera); } catch { /* drawn below all the same */ }
      try { if (!gone) R.render(ws); } finally { ws.remove(r.root); }
    },
    dispose() { gone = true; try { R.renderer.dispose(); R.renderer.forceContextLoss?.(); } catch { /* */ } },
  };
}


// opts: client (js/online/client.js), clock (worldclock.js), sfx(name, vol), music(name), onSettings(back), canQuit, onQuit(),
// veil() (Roy 19.11: the fade out to black as she enters), onSignOut(), onEnter(row), busy() -> true while a game window (settings) is open over it, select: an id to choose,
// notice: { text, kind } to show first, hour: a forced hour (tests, screenshots), still: no motion
export function openSanctuary(root, opts) {
  registerStaffItems(); // (a staff hero's Seraph set is a real piece here too: drawn, and its wings fly)
  const G = LAYOUT.geo, B = templeBox(G);
  const el = document.createElement('div'); el.id = 'title'; el.className = 'home sanct' + (LAYOUT.win === 'below' ? ' wbelow' : '') + (G.annex ? ' annexed' : '');
  el.innerHTML = `<div class="swide" aria-hidden="true" hidden><canvas class="seaw"></canvas><canvas class="ktw"></canvas><div class="wsh l"></div><div class="wsh r"></div></div><div class="hstage" data-screen="select"><canvas class="sea"></canvas><canvas class="ktemple"></canvas><canvas class="kfrieze" aria-hidden="true"></canvas><div class="shade"></div><div class="heroes"></div><div class="scene"></div></div>`;
  root.appendChild(el);
  const stage = el.querySelector('.hstage'), scene = el.querySelector('.scene'), heroesEl = el.querySelector('.heroes');
  // Roy 19.11 ("the character select must scale with the screen; I see two blue bars at the sides"): the stage fills the
  // window (cover) instead of fitting inside it, as far as its picture can be cut without cutting what is used there: on
  // the select, the heroes, their windows and the annex's buttons stand across the stage's whole width and within
  // FIT_SAFE.select of its height, so a wide window cuts only sky and floor; the creator's panel reaches from top to bottom,
  // so it keeps (nearly) the whole stage. What the stage cannot cover (a tall 5:4 window, a very wide one, the creator) is
  // filled by the scene carried on (its edge rows or columns stretched over the rest, softened: .sfill), never by bare
  // colour. --vy: the stage px cut off at the top (and at the bottom), so the notes and a bottom bar keep their margins.
  const fillC = document.createElement('canvas'); fillC.className = 'sfill'; fillC.setAttribute('aria-hidden', 'true'); el.prepend(fillC);
  let fitK = 0, fitCover = true, sea = null, temple = null, drawScene = null, lastStill = null;
  const wide = el.querySelector('.swide');
  const drawFill = () => { // (the stage drawn where it stands, its outer rows and columns stretched over the rest: the scene carries on, softly)
    if (fitCover || !fitK) return; const q = 6, w = Math.max(1, Math.ceil(innerWidth / q)), h = Math.max(1, Math.ceil(innerHeight / q));
    if (fillC.width !== w || fillC.height !== h) { fillC.width = w; fillC.height = h; }
    const x = fillC.getContext('2d'), sw = STAGE_W * fitK / q, sh = STAGE_H * fitK / q, sx = (w - sw) / 2, sy = (h - sh) / 2, e = 6;
    x.clearRect(0, 0, w, h); x.filter = 'blur(5px) brightness(.78)';
    for (const c of stage.querySelectorAll('canvas.sea, canvas.ktemple')) {
      const cw = c.width, ch = c.height; if (!cw || !ch) continue;
      try {
        x.drawImage(c, sx, sy, sw, sh);
        if (sy > 0) { x.drawImage(c, 0, 0, cw, e, sx, 0, sw, sy + 1); x.drawImage(c, 0, ch - e, cw, e, sx, sy + sh - 1, sw, h - sy - sh + 1); }
        if (sx > 0) { x.drawImage(c, 0, 0, e, ch, 0, 0, sx + 1, h); x.drawImage(c, cw - e, 0, e, ch, sx + sw - 1, 0, w - sx - sw + 1, h); }
      } catch { /* not drawn yet */ }
    }
    x.filter = 'none';
  };
  const fit = () => {
    const vw = innerWidth, vh = innerHeight, kc = Math.min(vw / STAGE_W, vh / STAGE_H), kv = Math.max(vw / STAGE_W, vh / STAGE_H);
    const [t, b] = FIT_SAFE[stage.dataset.screen] || FIT_SAFE.select, need = 2 * Math.max(STAGE_H / 2 - t, b - STAGE_H / 2); // (the cut is even, top and bottom)
    const sel = stage.dataset.screen === 'select';
    let k = Math.min(kv, Math.max(kc, Math.min(vw / STAGE_W, vh / need)));
    if (sel) k = Math.min(k, Math.max(kc, vw / (STAGE_W + 2 * WIDE_M))); // (Roy 27.11: WIDE_M more on each side)
    const over = vw / k - STAGE_W, want = sel && over > 1 ? Math.min(WIDE_PAD, Math.ceil(over / 4) + 2) : 0;
    if (sea && temple && (sea.pad !== want || temple.pad !== want)) { sea.setPad(want); temple.setPad(want); lastStill = null; drawScene?.(drawScene.t ?? 7); }
    const pad = temple ? temple.pad : 0;
    fitK = k; fitCover = k >= kv - 1e-6 || (pad > 0 && STAGE_W + 4 * pad >= vw / k - 1);
    stage.style.transform = `translate(-50%, -50%) scale(${k})`;
    wide.hidden = !pad; wide.style.transform = stage.style.transform; wide.style.width = `${STAGE_W + 4 * pad}px`; wide.style.setProperty('--side', `${pad * 2}px`);
    stage.style.setProperty('--vy', `${Math.max(0, (STAGE_H - vh / k) / 2)}px`);
    fillC.hidden = fitCover; drawFill();
  };
  addEventListener('resize', fit); fit();
  // the creator opens and closes on the same stage: its own fit, eased like its camera (style.css .hstage.refit)
  new MutationObserver(() => { stage.classList.add('refit'); fit(); setTimeout(() => stage.classList.remove('refit'), 600); }).observe(stage, { attributes: true, attributeFilter: ['data-screen'] });
  const fillT = setInterval(drawFill, 4000); // (the hour's light moves slowly; the blurred edges follow)
  const still = opts.still || matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!still) { stage.classList.add('intro'); setTimeout(() => stage.classList.remove('intro'), 2000); } // (the plates and the annex's tablets rise into place once, when the screen opens)
  const cssX = (sx) => sx * 2; // a scene x on the stage

  // ---- the harbour at the world's hour, the temple on the cliff
  const forced = Number.isFinite(opts.hour) ? opts.hour : null;
  const hourNow = () => forced ?? opts.clock?.hour() ?? 21;
  let hour = hourNow();
  sea = createBackdrop(el.querySelector('.seaw'), { hour });
  temple = createTemple(el.querySelector('.ktw'), { hour, geo: G, frieze: el.querySelector('.kfrieze') }); // (kfrieze: the emblems carved along the frieze, temple.js)
  // (Roy 27.11) the scene is drawn into .swide's canvases (wider than the stage on a wide window); the stage's own .sea and
  // .ktemple show its middle, 640 x 360 as before
  const seaC = el.querySelector('.sea'), ktC = el.querySelector('.ktemple'); seaC.width = ktC.width = SW; seaC.height = ktC.height = SH;
  const seaX = seaC.getContext('2d'), ktX = ktC.getContext('2d'), seaW = el.querySelector('.seaw'), ktW = el.querySelector('.ktw');
  drawScene = (t, o = drawScene.o || { sel: -1 }) => {
    drawScene.t = t; drawScene.o = o; sea.draw(t); temple.draw(t, o);
    seaX.drawImage(seaW, sea.pad, 0, SW, SH, 0, 0, SW, SH); ktX.clearRect(0, 0, SW, SH); ktX.drawImage(ktW, temple.pad, 0, SW, SH, 0, 0, SW, SH);
  };
  fit();
  const HS = heroStage({ size: [Math.round(72 * LAYOUT.hk), Math.round(128 * LAYOUT.hk)] });
  // (Roy 2.11: wings never over the hero beside it) the widest a pair may reach either side of its hero, in metres: the bay
  // less the half-width of a hero (and the weapon at its side)
  SEL_WING.half = B.bay / (HS.size[1] / 2.46) - HERO_HALF;
  const relight = () => { HS.light(temple.palette); stage.dataset.light = wide.dataset.light = temple.palette.dark ? 'dark' : 'light'; };
  relight();

  // ---- where things stand, in stage (css) pixels: the heroes' soles on their plinths
  const at = {
    x: (i) => cssX(temple.bayX(i)), feet: B.stand * 2 + 2, bay: B.bay * 2,
    get head() { return this.feet - (HS.foot - HS.head) * 2; },
    arch: (G.sy - Math.round(110 * G.k)) * 2,
  };

  // ---- state. del: delete mode ({ marks: Set of places }); hover: the place under the mouse
  const st = { chars: Array(SLOTS).fill(null), sel: 0, loaded: false, failed: '', busy: false, modal: null, note: opts.notice || null, rigs: Array(SLOTS).fill(null), screen: 'select', creator: null, del: null, hover: -1 };
  const uid = () => opts.client?.user?.id || null;
  const user = () => opts.client?.user?.username || '';
  const count = () => st.chars.filter(Boolean).length;
  const cur = () => st.chars[st.sel];
  const marked = (i) => !!st.del?.marks.has(i);

  const kinds = visitKinds(SLOTS); // (this visit's poses, one per place: something else every time the screen opens)
  // ---- the heroes on their plinths: a canvas each (2x)
  const cv = Array.from({ length: SLOTS }, (_, i) => {
    const c = document.createElement('canvas'); c.width = HS.size[0]; c.height = HS.size[1]; c.className = 'hero'; c.dataset.slot = i;
    c.style.width = HS.size[0] * 2 + 'px'; c.style.height = HS.size[1] * 2 + 'px';
    heroesEl.appendChild(c); return c;
  });
  // the heroes drawn at the screen's own resolution (the stage is scaled to fit; 2x of the 1x art, up to the device's pixels),
  // capped by pixels a canvas (HD_PIX) and a factor (HD_MAX); ?looks=0 keeps the plain 2x
  const HD = !/[?&]looks=0\b/.test(location.search), HD_MAX = 2, HD_PIX = 42e4;
  let HSW = null, hdK = 1, hdKey = '';
  function sharpen() {
    if (!HD) return false;
    const k = stage.getBoundingClientRect().width / STAGE_W || 1, dev = Math.min(2, window.devicePixelRatio || 1), want = Math.max(1, 2 * k * dev), key = want.toFixed(3) + (HSW ? 'w' : '');
    if (key === hdKey) return false;
    hdKey = key; hdK = want;
    for (const S of [HS, HSW]) if (S) { const ss = Math.max(1, Math.min(HD_MAX, Math.sqrt(HD_PIX / (S.size[0] * want * S.size[1] * want)))); S.setScale(want * ss, Math.max(1, Math.max(1.2, want * .62) * ss)); }
    return true;
  }
  const pxW = (S) => Math.round(S.size[0] * hdK), pxH = (S) => Math.round(S.size[1] * hdK);
  // (tests and pictures: each hero's pose, its rig, and the hero drawn at a point s of the change to its stance)
  Object.defineProperty(heroesEl, '__sp', { value: { pose: (i) => poseOf(st.rigs[i]?.r), rig: (i) => st.rigs[i]?.r || null,
    at: (i, s, steps = 1) => { const r = st.rigs[i]?.r; if (!r) return null; poseAt(r, s, steps); r.root.rotation.y = FACING; drawOn(i, r); return poseOf(r); } } });
  // STAFF thread (Roy 31.10): a winged hero flies on the select (selectposes.js flyLegs over the game's hover); its canvas is
  // a taller, wider one at the same scale, so the lift and the wings are not cut off (made at the first winged hero)
  const stageOf = (r) => { if (!r?.wings?.length || r.wingFlight === false) return HS; if (!HSW) { HSW = heroStage({ size: [Math.round(72 * LAYOUT.hk * WINGED.w), Math.round(128 * LAYOUT.hk * WINGED.h)], frame: 2.46 * WINGED.h }); sharpen(); } return HSW; };
  function fitHero(i, S) {
    const c = cv[i]; c.dataset.stage = S === HS ? '' : 'winged';
    if (c.width !== pxW(S) || c.height !== pxH(S)) { c.width = pxW(S); c.height = pxH(S); c.style.width = S.size[0] * 2 + 'px'; c.style.height = S.size[1] * 2 + 'px'; c.classList.toggle('hd', hdK > 1); }
    c.style.left = (at.x(i) - S.size[0]) + 'px'; c.style.top = (at.feet - S.foot * 2) + 'px';
  }
  const drawOn = (i, r) => { const S = stageOf(r); fitHero(i, S); S.draw(r, cv[i]); };
  function place() {
    cv.forEach((c, i) => fitHero(i, stageOf(st.rigs[i]?.r)));
  }
  function rigFor(i) {
    const ch = st.chars[i];
    if (!ch) { if (st.rigs[i]) { dropHero(st.rigs[i].r); st.rigs[i] = null; } return null; }
    const key = ch.id + JSON.stringify([ch.appearance, ch.gear, ch.weapon]);
    if (st.rigs[i]?.key === key) return st.rigs[i].r;
    if (st.rigs[i]) dropHero(st.rigs[i].r);
    const r = heroOf(ch); initSelectPose(r, { id: ch.id, slot: i, kind: kinds[i] }); selectPose(r, 0, i === st.sel, { still: true }); // (its pose, or the stance if chosen)
    st.rigs[i] = { key, r }; return r;
  }
  function heroClass(i) {
    const c = cv[i];
    c.classList.toggle('sel', i === st.sel); c.classList.toggle('hov', i === st.hover && i !== st.sel);
    c.classList.toggle('marked', marked(i)); c.classList.toggle('dimmed', !!st.del && !marked(i));
  }
  function drawHero(i) {
    const c = cv[i], r = rigFor(i);
    heroClass(i);
    if (!r) { c.getContext('2d').clearRect(0, 0, c.width, c.height); fitHero(i, HS); return; }
    if (still) selectPose(r, 0, i === st.sel, { still: true }); // (no motion: a change of choice at once)
    r.root.rotation.y = FACING; c.dataset.yaw = r.root.rotation.y.toFixed(3); // (the turn it was drawn at, for the tests)
    drawOn(i, r);
  }
  const drawHeroes = () => { for (let i = 0; i < SLOTS; i++) drawHero(i); };

  // ---- the page
  const px = (v) => `${Math.round(v)}px`;
  // a place: the hit area over the hero and its plinth (no frame: the plinth's light shows the chosen one)
  function slotHTML(i) {
    const ch = st.chars[i], sel = i === st.sel, x = at.x(i), w = at.bay - 30, top = at.head - 6, h = at.feet - at.head + 30;
    const mk = marked(i);
    const label = ch ? `${ch.name}. ${ot('lv')} ${ch.level}. ${fightStyle(ch)}${st.del ? '. ' + (mk ? ot('delMarked') : ot('delUnmarked')) : ''}` : `${ot('empty')}. ${ot('create')}`;
    return `<button type="button" class="splace${ch ? '' : ' empty'}${sel ? ' sel' : ''}${mk ? ' marked' : ''}" data-slot="${i}" role="radio" aria-checked="${sel}" tabindex="${sel ? 0 : -1}" aria-label="${esc(label)}"${st.del && !ch ? ' aria-disabled="true"' : ''}
      style="left:${px(x - w / 2)};top:${px(top)};width:${px(w)};height:${px(h)}"></button>`;
  }
  // the window over a place, clear of the head: the name and level; the chosen one's also holds Enter world (a click on a
  // window chooses its place, as the place itself does); an empty place has none, only the "+" on the place itself; in delete mode each hero's
  // window has a box to mark it
  // (STAFF thread: a hero on flight wings floats ~.45 m up, selectposes.js; its window goes up with it, clear of the head)
  const flyUp = (ch, i) => { if (kinds[i] === 'lean' && i !== st.sel) return 0; /* (leaning on its column it stands, wings folded: selectposes.js) */ try { return isFlightId(ch?.gear?.back) ? Math.round((HS.foot - HS.head) * 2 / 1.9 * (WINGED.up + (isStaffItem(ch.gear.back) ? WINGED.seraph : 0))) : 0; } catch { return 0; } };
  function winHTML(i) {
    const ch = st.chars[i], sel = i === st.sel ? ' sel' : '', pos = `left:${px(at.x(i))};top:${px(LAYOUT.win === 'below' ? at.feet + B.plinth.h * 2 + B.plinth.back * 2 + 10 : at.head - 12 - flyUp(ch, i))}`;
    if (!ch) return ''; // an empty place shows only its "+" (Roy 31.10: no "New hero" window over it)
    const inner = `<b><bdi>${esc(ch.name)}</bdi></b><span class="m">${ot('lv')} <span class="num">${ch.level}</span> · ${fightStyle(ch)}</span>`;
    if (st.del) { const mk = marked(i); return `<div class="swin dmode${sel}${mk ? ' marked' : ''}" data-slot="${i}" style="${pos}" aria-hidden="true"><span class="mbox">${mk ? icon('check') : ''}</span>${inner}</div>`; }
    if (!sel) return `<div class="swin" data-slot="${i}" style="${pos}" aria-hidden="true">${inner}</div>`;
    return `<div class="swin sel" data-slot="${i}" style="${pos}">${inner}<div class="hacts" role="group" aria-label="${ot('acts')}: ${esc(ch.name)}"><button type="button" class="act go" data-a="enter">${icon('play')}<span>${ot('enter')}</span></button></div></div>`;
  }
  function footHTML() {
    if (st.del) {
      const n = st.del.marks.size;
      return `<div class="sfoot splate dbar" role="group" aria-label="${ot('delMode')}"><span class="dlab"><span>${n ? ot('delCount', { n }) : ot('delPick')}</span></span>
        <button type="button" class="sb" data-a="delcancel">${ot('delCancel')}</button><button type="button" class="sb danger" data-a="delgo"${n ? '' : ' disabled aria-disabled="true"'}>${ot('delNext')}</button></div>`;
    }
    const who = user() ? ` title="${esc(ot('signedAs'))} ${esc(user())}"` : '';
    return `<div class="sfoot splate"><button type="button" class="sb" data-a="create"${count() >= SLOTS ? ' disabled aria-disabled="true"' : ''}><span>${ot('create')}</span></button><button type="button" class="sb" data-a="settings"><span>${ot('settings')}</span></button>`
      + `<button type="button" class="sb" data-a="delmode"${count() ? '' : ' disabled aria-disabled="true"'}><span>${ot('delMore')}</span></button><i class="ssep" aria-hidden="true"></i>`
      + `<button type="button" class="sb" data-a="signout"${who}><span>${ot('signOut')}</span></button>${opts.canQuit ? `<button type="button" class="sb" data-a="quit"><span>${ot('quit')}</span></button>` : ''}</div>`;
  }
  function render() {
    stage.dataset.screen = st.screen; stage.classList.toggle('delmode', !!st.del);
    if (st.screen !== 'select') return;
    const n = count(), ch = cur(), P = temple.palette;
    // (Roy 2.11: no title over the temple and no "Your characters" plate: the emblem carved along the frieze is the title,
    // temple.js; the screen's name is still there for a screen reader)
    const heading = `<h1 class="sr-only">${esc(ot('chars'))}</h1>`;
    const note = `<p class="snote${st.note?.kind ? ' ' + st.note.kind : ''}" role="status" aria-live="polite">${esc(st.note?.text || (st.loaded && n >= SLOTS && !ch ? ot('full') : ''))}</p>`;
    let body;
    if (!st.loaded) body = `<div class="sload splate" role="status">${st.failed ? `<p class="omsg err">${esc(st.failed)}</p><button type="button" class="sb big" data-a="retry">${icon('back')}<span>${ot('retry')}</span></button>` : `<p class="wait">${ot('loading')}</p>`}</div>`;
    else body = `<div class="splaces" role="radiogroup" aria-label="${ot('chars')}">${Array.from({ length: SLOTS }, (_, i) => slotHTML(i)).join('')}</div>
      <div class="swins">${Array.from({ length: SLOTS }, (_, i) => winHTML(i)).join('')}</div>`;
    // one key hint (Roy 27.10: "just say that Enter is select"); in delete mode, what Enter does there
    const keys = st.loaded && st.del ? `<div class="shint"><kbd>Enter</kbd><span>${ot('delKey')}</span></div>` : ''; // (Roy 2.11: no Enter world among the buttons, the hero's window has it)
    let modal = '';
    if (st.modal?.kind === 'delete') {
      const d = st.modal, c = st.chars[d.i];
      modal = `<div class="dim"></div><div class="modal sdel" role="alertdialog" aria-modal="true" aria-labelledby="sdel-t" aria-describedby="sdel-d">
        <div class="top">${icon('warn')}<span>${ot('del')}</span>${d.of > 1 ? `<span class="nof num">${ot('delOf', { n: d.n, of: d.of })}</span>` : ''}</div><div class="bd">
        <h3 id="sdel-t">${ot('delTitle')}</h3>
        <div class="hwho"><canvas class="dpic" width="${HS.size[0]}" height="${HS.size[1]}"></canvas><div><b><bdi>${esc(c.name)}</bdi></b><span>${ot('lv')} <span class="num">${c.level}</span> · ${fightStyle(c)}</span></div></div>
        <p id="sdel-d"><strong>${ot('delWarn')}</strong></p>
        <label class="fld"><span>${ot('delType', { name: `<bdi class="nm">${esc(c.name)}</bdi>` })}</span><input class="in" name="confirm" type="text" autocomplete="off" spellcheck="false" maxlength="40" dir="auto" aria-label="${ot('delField')}" value="${esc(d.typed || '')}" ${d.busy ? 'disabled' : ''}></label>
        <p class="omsg ${d.err ? 'err' : d.ready ? 'ok' : ''}" role="status" aria-live="polite">${esc(d.err || (d.ready ? ot('delHoldGo') : ''))}</p>
        <div class="btns"><button type="button" class="mb keep" data-a="keep">${ot('delKeep')}</button><button type="button" class="mb hold kill" data-a="kill" ${d.busy ? 'aria-busy="true"' : ''}>${icon('trash')}<span>${d.busy ? ot('delBusy') : ot('delHold')}</span></button></div>
        <span class="hnote">${ot('delHoldNote')}</span></div></div>`;
    }
    const AX = B.annex, onAnnex = AX ? ` style="left:${px(AX.face.x0 * 2)};top:${px(AX.face.y0 * 2)};width:${px((AX.face.x1 - AX.face.x0) * 2)};height:${px((AX.face.y1 - AX.face.y0) * 2)}"` : '';
    scene.innerHTML = heading + `<div class="stop">${note}</div>` + body + `<div class="sbot${AX ? ' annex' : ''}"${onAnnex}>${keys}${footHTML()}</div>` + modal;
    if (st.modal?.kind === 'delete') { const c = scene.querySelector('.dpic'), r = rigFor(st.modal.i); if (c && r) { r.root.rotation.y = .3; HS.draw(r, c); r.root.rotation.y = FACING; } syncKill(); }
  }
  const setNote = (text, kind = '') => { st.note = text ? { text, kind } : null; const n = scene.querySelector('.snote'); if (n) { n.className = 'snote ' + kind; n.textContent = text || ''; } };

  // ---- focus: the element that has it shows it (.focus)
  const SEL = '.splace, .act, .sb, .mb, .in';
  const focusAt = (e) => e?.focus({ preventScroll: true });
  scene.addEventListener('focusin', (e) => { for (const b of scene.querySelectorAll('.focus')) b.classList.remove('focus'); const b = e.target.closest(SEL); if (b) b.classList.add('focus'); });
  const slotBtn = (i) => scene.querySelector(`.splace[data-slot="${i}"]`);
  const footBtns = () => [...scene.querySelectorAll('.sfoot .sb')].filter((b) => !b.disabled);

  function choose(i, { focus = true, sound = true } = {}) {
    i = Math.max(0, Math.min(SLOTS - 1, i));
    const was = st.sel; st.sel = i;
    if (sound && was !== i) opts.sfx?.('ui', .5);
    render(); drawHero(was); drawHero(i);
    if (focus) focusAt(slotBtn(i));
  }
  // the mouse over a place: its plinth glows faintly, its hero a touch brighter
  function hoverAt(i) { if (st.hover === i) return; const was = st.hover; st.hover = i; if (was >= 0) heroClass(was); if (i >= 0) heroClass(i); }
  scene.addEventListener('pointerover', (e) => { const b = e.target.closest('.splace, .swin'); hoverAt(b && st.screen === 'select' ? +b.dataset.slot : -1); });
  scene.addEventListener('pointerleave', () => hoverAt(-1));
  // move the chosen hero one place to the left (-1) or right (+1) on screen, swapping with whoever is there (Shift + an
  // arrow: no button for it since round 2, Roy 27.10 item 5)
  async function move(screenDir) {
    const ch = cur(); if (!ch || st.busy || st.del) return;
    const d = screenDir, j = st.sel + d; if (j < 0 || j >= SLOTS) { opts.sfx?.('ui', .3); return; }
    const before = st.chars.slice(), beforeR = st.rigs.slice();
    [st.chars[st.sel], st.chars[j]] = [st.chars[j], st.chars[st.sel]]; [st.rigs[st.sel], st.rigs[j]] = [st.rigs[j], st.rigs[st.sel]];
    const from = st.sel; st.sel = j; opts.sfx?.('equip', .6);
    render(); drawHero(from); drawHero(j); focusAt(slotBtn(j));
    st.busy = true;
    try { await opts.client.rpc('reorder_characters', { p_order: st.chars.map((c) => c?.id ?? null) }); if (el.isConnected) setNote(ot('moved'), 'ok'); }
    catch (e) {
      if (!el.isConnected) return;
      st.chars = before; st.rigs = beforeR; st.sel = from; setNote(errorText(e, lang()), 'err'); st.busy = false; await load({ keepNote: true, select: ch.id });
    } finally { st.busy = false; }
  }

  // ---- delete mode: mark the heroes to delete, then Continue asks for each in turn
  function delMode(on) {
    if (st.busy) return;
    if (on && !count()) return;
    st.del = on ? { marks: new Set() } : null;
    opts.sfx?.('ui', on ? 1 : .6); st.note = on ? null : st.note;
    render(); drawHeroes(); focusAt(slotBtn(st.sel));
  }
  function toggleMark(i) {
    if (!st.del || !st.chars[i]) { opts.sfx?.('ui', .3); return; }
    if (st.del.marks.has(i)) st.del.marks.delete(i); else st.del.marks.add(i);
    opts.sfx?.('ui', .6); render(); drawHero(i); focusAt(slotBtn(i));
  }
  // the window for the next marked hero (the places in order); none left: delete mode ends
  function nextDelete(done = []) {
    const left = [...(st.del?.marks || [])].filter((i) => st.chars[i]).sort((p, q) => p - q);
    if (!left.length) {
      st.del = null;
      st.note = done.length ? { text: done.length === 1 ? ot('delDone', { name: done[0] }) : ot('delDoneN', { n: done.length }), kind: 'ok' } : null;
      if (!st.chars[st.sel]) { const k = st.chars.findIndex(Boolean); if (k >= 0) st.sel = k; }
      render(); drawHeroes(); focusAt(slotBtn(st.sel)); return;
    }
    const total = st.del.total || left.length; st.del.total = total; st.del.done = done;
    openDelete(left[0], { n: total - left.length + 1, of: total });
  }
  function openDelete(i, { n = 1, of = 1 } = {}) {
    if (!st.chars[i] || st.busy) return;
    opts.sfx?.('ui'); st.sel = i; st.modal = { kind: 'delete', i, n, of, typed: '', err: '', ready: false, busy: false };
    render(); drawHeroes(); focusAt(scene.querySelector('.modal .in'));
  }
  const typedOk = () => { const d = st.modal, c = d && st.chars[d.i]; return !!c && normName(String(d.typed || '').trim()) === normName(c.name); };
  function syncKill() { const b = scene.querySelector('.mb.kill'); if (b) { const ok = typedOk() && !st.modal.busy; b.disabled = !ok; b.setAttribute('aria-disabled', String(!ok)); } }
  // "No, keep it": the window closes and delete mode stays, the marks as they were (that one can be unmarked)
  function closeModal() {
    if (!st.modal || st.modal.busy) return;
    holdCancel();
    st.modal = null; if (st.del) st.del.total = 0; opts.sfx?.('ui', .6); render(); drawHeroes();
    focusAt(slotBtn(st.sel));
  }
  // the name typed and Enter pressed in the field: not a delete, only the way to the button that has to be held
  function nameEntered() {
    const d = st.modal; if (!d || d.busy) return;
    if (!typedOk()) { d.err = ot('delNoMatch'); d.ready = false; render(); focusAt(scene.querySelector('.modal .in')); opts.sfx?.('ui', .4); return; }
    d.err = ''; d.ready = true; render(); focusAt(scene.querySelector('.mb.kill')); opts.sfx?.('ui', .5);
  }
  let hold = null, holdT0 = 0;
  function holdStart() {
    const b = scene.querySelector('.mb.kill'); if (!b || b.disabled || hold || !st.modal || st.modal.busy) return;
    b.classList.add('holding'); b.style.setProperty('--hold', HOLD_MS + 'ms');
    holdT0 = performance.now(); hold = setTimeout(holdDone, HOLD_MS);
  }
  function holdCancel() { if (!hold) return; clearTimeout(hold); hold = null; scene.querySelector('.mb.kill')?.classList.remove('holding'); }
  function holdStop() { if (!hold) return; if (performance.now() - holdT0 >= HOLD_MS) return holdDone(); holdCancel(); }
  function holdDone() { clearTimeout(hold); hold = null; doDelete(); }
  scene.addEventListener('pointerdown', (e) => { const b = e.target.closest('.mb.kill'); if (b && !b.disabled) { e.preventDefault(); focusAt(b); holdStart(); } });
  addEventListener('pointerup', holdStop); scene.addEventListener('pointercancel', holdCancel);
  async function doDelete() {
    const d = st.modal; if (!d || d.busy) return;
    const c = st.chars[d.i];
    if (!typedOk()) { d.err = ot('delNoMatch'); render(); focusAt(scene.querySelector('.modal .in')); opts.sfx?.('ui', .4); return; }
    d.busy = true; d.err = ''; render();
    try {
      await opts.client.rpc('delete_character', { p_id: c.id, p_confirm_name: String(d.typed).trim() });
      if (!el.isConnected) return;
      opts.sfx?.('break', .8);
      st.modal = null; if (st.rigs[d.i]) { dropHero(st.rigs[d.i].r); st.rigs[d.i] = null; } st.chars[d.i] = null;
      const done = [...(st.del?.done || []), c.name];
      if (st.del) { st.del.marks.delete(d.i); nextDelete(done); }
      else { st.note = { text: ot('delDone', { name: c.name }), kind: 'ok' }; render(); drawHeroes(); focusAt(slotBtn(st.sel)); }
    } catch (e) {
      if (!el.isConnected) return;
      d.busy = false; d.err = errorText(e, lang()); render(); focusAt(scene.querySelector('.modal .in')); opts.sfx?.('ui', .4);
    }
  }

  // ---- enter, create, settings, sign out
  let leaving = false;
  function finish(fn) {
    if (leaving) return; leaving = true;
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('pointerup', holdStop); removeEventListener('resize', fit); clearInterval(fillT);
    st.creator?.destroy(); for (const x of st.rigs) if (x) dropHero(x.r); HS.dispose(); HSW?.dispose();
    el.remove(); fn?.();
  }
  function enter() {
    const ch = cur(); if (!ch || st.busy || st.del) return;
    lastSet(uid(), ch.id);
    opts.sfx?.('enter_world', { vol: .8, old: 'door_temple' }); setNote(ot('entering'), '');
    st.busy = true; scene.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    stage.classList.add('leaving'); opts.veil?.(); // Roy 19.11: fading out to black meanwhile (no loading screen; main.js veilOut)
    setTimeout(() => finish(() => opts.onEnter?.(ch)), still ? 0 : 450);
  }
  function create() {
    if (st.busy || st.del) return;
    if (count() >= SLOTS) { setNote(ot('full'), 'err'); opts.sfx?.('ui', .4); return; }
    opts.sfx?.('ui');
    st.screen = 'create'; st.modal = null; st.hover = -1; stage.dataset.screen = 'create'; scene.innerHTML = '';
    const back = (note, id) => { st.creator?.destroy(); st.creator = null; st.screen = 'select'; lastHour = 0; relight(); st.note = note || null; return id ? load({ select: id, keepNote: true }) : (render(), drawHeroes(), focusAt(slotBtn(st.sel))); };
    st.creator = openCreator(scene, {
      client: opts.client, sfx: opts.sfx, temple, still, frozen: !!opts.still, cssX, // (frozen: ?still=1; still alone: reduced motion, creator.js keeps a soft idle)
      back: () => back(),
      made: (row, note) => back(note, row.id),
    });
  }
  async function signOut() {
    if (st.busy) return; st.busy = true; opts.sfx?.('ui');
    try { await opts.client?.signOut(); } finally { finish(() => opts.onSignOut?.()); }
  }
  function act(a, b) {
    if (st.busy && a !== 'keep') return;
    if (a === 'enter') return enter();
    if (a === 'create') return create();
    if (a === 'delmode') return delMode(true);
    if (a === 'delcancel') return delMode(false);
    if (a === 'delgo') { if (st.del?.marks.size) { st.del.total = 0; nextDelete(); } return; }
    if (a === 'keep') return closeModal();
    if (a === 'kill') return; // (held, not clicked)
    if (a === 'retry') { opts.sfx?.('ui'); return load(); }
    if (a === 'settings') { opts.sfx?.('ui'); return opts.onSettings?.(() => focusAt(scene.querySelector('[data-a=settings]'))); }
    if (a === 'signout') return signOut();
    if (a === 'quit') { opts.sfx?.('ui'); return opts.onQuit?.(); }
    if (b?.dataset.slot != null) {
      const i = +b.dataset.slot;
      if (st.del) { if (i !== st.sel) choose(i, { sound: false }); return toggleMark(i); }
      if (i !== st.sel) choose(i); else if (!st.chars[i]) create(); else focusAt(slotBtn(i));
    }
  }
  scene.addEventListener('click', (e) => { if (st.screen !== 'select') return; const b = e.target.closest('button') || e.target.closest('.swin'); if (!b || !scene.contains(b) || b.disabled) return; act(b.dataset.a, b); });
  scene.addEventListener('dblclick', (e) => { if (st.screen !== 'select' || st.modal || st.del || e.target.closest('.hacts')) return; const b = e.target.closest('.splace, .swin'); if (!b) return; const i = +b.dataset.slot; if (i === st.sel && st.chars[i]) enter(); });
  scene.addEventListener('input', (e) => { if (st.modal && e.target.name === 'confirm') { st.modal.typed = e.target.value; st.modal.err = ''; st.modal.ready = false; const m = scene.querySelector('.modal .omsg'); if (m) { m.textContent = ''; m.className = 'omsg'; } syncKill(); } });

  function onKey(e) {
    if (!el.isConnected || leaving) return;
    if (opts.busy?.()) return; // the settings window is open over it: it has the keys
    if (st.screen === 'create') { st.creator?.onKey(e); return; }
    const k = e.key, a = document.activeElement;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (st.modal) { // the delete window keeps the focus inside it
      const list = [...scene.querySelectorAll('.modal .in, .modal .mb')].filter((x) => !x.disabled);
      if (k === 'Escape') { stop(); return closeModal(); }
      if (k === 'Tab') { stop(); holdCancel(); const i = list.indexOf(a); focusAt(list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]); return; }
      if (a?.matches('input')) { e.stopPropagation(); if (k === 'Enter') { e.preventDefault(); nameEntered(); } else if (k === 'ArrowDown') { e.preventDefault(); focusAt(scene.querySelector('.mb.keep')); } return; }
      if (k === 'ArrowLeft' || k === 'ArrowRight') { stop(); holdCancel(); const bs = list.filter((x) => x.matches('.mb')); const i = bs.indexOf(a); focusAt(bs[(i + 1) % bs.length] || bs[0]); return; }
      if (k === 'ArrowUp') { stop(); holdCancel(); focusAt(scene.querySelector('.modal .in')); return; }
      if (k === 'Enter' || k === ' ') { stop(); if (a?.dataset?.a === 'kill') { if (!e.repeat) holdStart(); return; } if (!e.repeat && a?.dataset?.a) act(a.dataset.a, a); return; }
      return;
    }
    if (!st.loaded) { if ((k === 'Enter' || k === ' ') && a?.dataset?.a) { stop(); act(a.dataset.a, a); } return; }
    const side = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, vert = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
    const onSlot = !!a?.classList?.contains('splace') || !scene.contains(a);
    if (e.shiftKey && side) { stop(); move(side); return; }
    if (side) {
      stop();
      if (onSlot) return choose(st.sel + side); // the temple's places, as seen
      const row = footBtns(), i = row.indexOf(a), d = side;
      if (i >= 0) { focusAt(row[Math.max(0, Math.min(row.length - 1, i + d))]); opts.sfx?.('ui', .3); }
      return;
    }
    if (vert) {
      stop();
      const go = scene.querySelector('.hacts [data-a=enter]');
      const groups = [[slotBtn(st.sel)], go && !go.disabled ? [go] : [], footBtns()].filter((g) => g.length && g[0]);
      const gi = groups.findIndex((g) => g.includes(a)), next = groups[Math.max(0, Math.min(groups.length - 1, (gi < 0 ? 0 : gi) + vert))];
      if (next && !next.includes(a)) { focusAt(next[0]); opts.sfx?.('ui', .3); }
      return;
    }
    if (k === 'Delete') { stop(); if (!st.del) delMode(true); return; }
    if (k === 'Enter' || k === ' ') {
      stop(); if (e.repeat) return;
      if (onSlot) return st.del ? toggleMark(st.sel) : cur() ? enter() : create();
      if (a?.dataset?.a) return act(a.dataset.a, a);
      return;
    }
    if (k === 'Escape') { stop(); if (st.del) delMode(false); else focusAt(slotBtn(st.sel)); }
  }
  function onKeyUp(e) { if (st.modal && (e.key === 'Enter' || e.key === ' ')) holdStop(); }
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);

  // ---- loading the characters (and painting the picture of any that has none yet, for the website). The one chosen:
  // the one asked for (back from the world, just made), else the last one played on this device, else the one the server
  // saved last
  async function load({ select, keepNote } = {}) {
    st.loaded = false; st.failed = ''; if (!keepNote) st.note = null; render();
    try {
      const rows = await opts.client.select(CHAR_SELECT);
      if (!el.isConnected) return;
      st.chars = Array(SLOTS).fill(null);
      for (const r of rows || []) if (r.slot >= 0 && r.slot < SLOTS) st.chars[r.slot] = r;
      const newest = st.chars.reduce((b, c, i) => (c && (b < 0 || String(c.updated_at || '') > String(st.chars[b].updated_at || '')) ? i : b), -1);
      const find = (id) => (id ? st.chars.findIndex((c) => c && c.id === id) : -1);
      let i = find(select ?? opts.select); if (i < 0) i = find(lastGet(uid())); if (i < 0) i = newest;
      st.sel = i >= 0 ? i : 0;
      st.loaded = true; render(); place(); drawHeroes(); focusAt(slotBtn(st.sel));
      portraits();
    } catch (e) {
      if (!el.isConnected) return;
      st.failed = `${ot('loadFail')} ${errorText(e, lang())}`; render(); focusAt(scene.querySelector('[data-a=retry]'));
    }
  }
  let painting = false;
  // the Hall of Fame's picture of each hero: painted when missing or more than a day old (leaving the world paints it too)
  const stale = (c) => !c.portrait_at || Date.now() - Date.parse(c.portrait_at) > 864e5;
  async function portraits() {
    if (painting) return; painting = true;
    try {
      for (const c of st.chars) {
        if (!c || (c.portrait_png && !stale(c)) || !el.isConnected) continue;
        try { c.portrait_png = await uploadPortrait(opts.client, c.id, c); c.portrait_at = new Date().toISOString(); } catch (e) { console.warn('portrait', e?.code || e); }
        await new Promise((r) => setTimeout(r, 50));
      }
    } finally { painting = false; }
  }

  // ---- the frame: the harbour's loop, the temple's fire and plinth lights, the chosen hero breathing; the hour every half a minute
  let last = performance.now(), lastSea = 0, lastHero = 0, lastHour = performance.now(), lastSharp = 0;
  const t0 = performance.now();
  function setHour(h) { hour = h; sea.setHour(h); temple.setHour(h); relight(); if (st.screen === 'select' && st.loaded) drawHeroes(); st.creator?.relight(); const c = scene.querySelector('.wclock .num'); if (c) c.textContent = fmtHour(h); }
  function frame(now) {
    if (!el.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    // (creating: the stage keeps the hour it opened at. Roy 31.10, "switch to male and the character and the screen become darker /
    // more red, and it stays": the world's hour moves ~2.8 game hours every 30 s and the stage jumped with it, at dusk all at once
    // darker and redder, and it stayed so until the next jump; the hour catches up on the way back to the select)
    if (forced == null && st.screen !== 'create' && now - lastHour > 30000) { lastHour = now; const h = hourNow(); if (Math.floor(h * 4) !== Math.floor(hour * 4)) setHour(h); else { hour = h; const c = scene.querySelector('.wclock .num'); if (c) c.textContent = fmtHour(h); } }
    // (creating: the new hero's plinth is lit, creator.js bay)
    const on = st.screen === 'select' && st.loaded, selNow = on && !st.modal ? st.sel : st.screen === 'create' ? st.creator?.bay ?? -1 : -1, hov = on ? st.hover : -1, marks = on && st.del ? [...st.del.marks] : null;
    const still1 = still ? `${hour}|${selNow}|${hov}|${marks}` : null; // (still: drawn again only when something it shows changes)
    if (now - lastSea >= 33 && (!still || still1 !== lastStill)) {
      lastSea = now; lastStill = still1; const t = still ? 7 : ((now - t0) / 1000 + 7) % LOOP;
      drawScene(t, { sel: selNow, hover: hov, marks, occ: st.screen === 'select' && st.loaded ? st.chars.map((c, i) => (c ? i : -1)).filter((i) => i >= 0) : st.screen === 'create' && st.creator ? [st.creator.bay] : [] });
    }
    if (st.screen === 'create') { st.creator?.frame(dt, now); return; }
    if (now - lastSharp >= 250) { lastSharp = now; if (sharpen()) { place(); if (st.loaded) drawHeroes(); } } // (a zoom or a resize: drawn sharp again)
    if (!still && st.loaded && now - lastHero >= 66) { // every hero lives in its pose; the chosen one goes into its stance (selectposes.js)
      const d = Math.min(.2, (now - lastHero) / 1000);
      for (let i = 0; i < SLOTS; i++) {
        const r = st.rigs[i]?.r; if (!r || !st.chars[i]) continue;
        selectPose(r, d, i === st.sel); r.root.rotation.y = FACING; drawOn(i, r);
      }
      lastHero = now;
    }
  }
  drawScene(7, { sel: -1 }); sharpen(); place(); requestAnimationFrame(frame);
  opts.music?.('home'); // Roy 19.11 / 21.11: the home screen's song (option 1, audio.js HOME_MUSIC) here too; was 'temple'
  // the world clock: asked of the server once; the harbour is redrawn if that moves the hour
  if (forced == null && opts.clock && !opts.clock.synced) opts.clock.sync().then(() => { if (el.isConnected) { lastHour = 0; } });
  load({ select: opts.select, keepNote: true }); // (the notice the home handed over stays: "Your account is ready", an error)
  return { el, state: st, reload: () => load({ keepNote: true }), finish, setHour };
}
