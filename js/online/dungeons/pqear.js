// BETA ONLINE: PARTY QUESTS, a song copied by ear (pq1melody, Roy 19.11, the grove's flute stones: "the melody must be heard and
// then copied, not by markings; three times, each a little harder; zoom out while doing it so everything is on screen, the
// minimal zoom out that shows it all, no more"). A seq task with `show: "ear"` and `rounds` (content.js) is run by pq.js
// (apply: the host's check, one song per round; seqOf / drawSong: the songs). Here, on each page:
//   * sing: the echo stone sings the round's song by sound alone (each stone's own note, no light, no glyph, no order shown);
//     it sings by itself a moment after the task opens and after each round, and again whenever the echo stone is used;
//     a wrong note (Roy 20.11: "after NOPE you can simply try again, you don't have to hear the melody again, but it's
//     possible") keeps the round's song and does not make it sing again by itself (heard is per round, not per try): she
//     plays again at once, or uses the echo stone to hear it;
//   * the camera: while the task is open and her hero stands in its room, the follow camera (main.js g.cam.focus, as deathfx.js
//     and deep.js hold it; she keeps her controls) looks at the middle of every stone, the echo stone and every living party
//     member in the room, and steps back by the least that keeps them all on the screen (inside a margin for the HUD); never
//     nearer than the player's own zoom; it eases back onto her once the songs are played or she leaves the room.
//   * bigNope (nopebig, Roy 20.11: "the NOPE should be huge on the screen"): a wrong note's red NOPE of the damage font
//     (dmgfont.js row 'n') in the middle of the screen, huge (about a third of the screen's width), a short pop, a moment held,
//     then a fade (1.1 s in all; only a fade under reduced motion); one element made once and reused, never mirrored by
//     language, above the floating numbers and under the HUD's banners, never in the way of a click. pq.js event decides who.
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { glyphWord } from '../../dmgfont.js';

const GAP = .75;     // s between the notes of a song
const FIRST = 1.8;   // s after the task opens (or a round ends) before the echo stone sings by itself
const MX = .86, MY_TOP = .74, MY_BOT = -.86; // the screen box everything must fit in (NDC; the top keeps clear of the HUD)

const V = new THREE.Vector3(), D = new THREE.Vector3(), POOL = [];
let NP = 0; // (the points of this frame: a pool reused frame after frame, no allocation per frame)
const pt = (x, y, z) => { const p = POOL[NP] ||= { x: 0, y: 0, z: 0 }; p.x = x; p.y = y; p.z = z; NP++; };
let CAM = null;

// the ear tasks of a run: [{ room, task, R (the room's rect), spots: [{x, y, z}] }] (found once)
function earTasks(pq) {
  if (pq._ear) return pq._ear;
  pq._ear = [];
  const LY = pq.run.R?.layout; if (!LY) return pq._ear;
  pq.d.route.forEach((rm, i) => {
    for (const T of rm.tasks || []) if (T.k === 'seq' && T.show === 'ear' && T.rounds) {
      const R = LY.rooms[i], spots = [...pq.seqStones(T).map((s) => pq.at(R, s.at)), ...(T.hint ? [pq.at(R, T.hint.at)] : [])];
      pq._ear.push({ room: rm, task: T, R, spots: spots.map((p) => ({ x: p.x, y: pq.run.R.ground?.(p.x, p.z) || 0, z: p.z })) });
    }
  });
  return pq._ear;
}

// the echo stone sings the song of the round the task is on (sound only)
export function sing(pq, room, T, say = true) {
  const now = performance.now();
  if ((pq._singUntil || 0) > now) return false; // (a song is still being sung)
  const rd = pq.ts(room.id, T.id).rd || 0, song = pq.seqOf(T, rd);
  pq._singUntil = now + (.4 + song.length * GAP) * 1000;
  (pq.local.heard ||= {})[T.id] = rd;
  if (say && T.hint?.say) pq.g.ui?.toast?.(t(T.hint.say), 3200);
  song.forEach((r, i) => setTimeout(() => { pq.run.gone || pq.note(T, r); }, 400 + i * GAP * 1000));
  return true;
}

const inRect = (R, x, z) => x > R.x0 && x < R.x1 && z < R.z0 && z > R.z1;

// the least step back (k: times the follow camera's own distance, never under 1) that keeps every point of the pool inside the
// screen box, the camera looking at (cx, cy, cz) at its own yaw and pitch
function fitK(g, cx, cy, cz) {
  const C = g.R.camera, y = g.cam.yawCur, p = g.cam.pitch, d0 = g.camDist();
  CAM ||= new THREE.PerspectiveCamera();
  CAM.fov = C.fov; CAM.aspect = C.aspect; CAM.near = C.near; CAM.far = C.far; CAM.updateProjectionMatrix();
  D.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(d0);
  const fits = (k) => {
    CAM.position.set(cx, cy, cz).addScaledVector(D, k); CAM.lookAt(cx, cy, cz); CAM.updateMatrixWorld(true);
    for (let i = 0; i < NP; i++) { const q = POOL[i]; V.set(q.x, q.y, q.z).project(CAM); if (V.z > 1 || Math.abs(V.x) > MX || V.y > MY_TOP || V.y < MY_BOT) return false; }
    return true;
  };
  if (fits(1)) return 1;
  let lo = 1, hi = 1.5; while (!fits(hi) && hi < 8) { lo = hi; hi *= 1.5; }
  for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return hi;
}

// every frame (pq.update): the song by itself, and the camera
export function earStep(pq, dt) {
  const g = pq.g, H = g.player, run = pq.run;
  let on = false;
  if (H && g.world?.realm === run.R) for (const E of earTasks(pq)) {
    const o = pq.ts(E.room.id, E.task.id), open = !o.ok && pq.roomOpen(E.R.i) && pq.avail(E.room, E.task);
    if (!open || !inRect(E.R, H.pos.x, H.pos.z)) continue;
    // the song: a moment after the task opens or a round ends
    const rd = o.rd || 0, k = E.task.id + ':' + rd;
    if ((pq.local.heard || {})[E.task.id] !== rd) {
      if (pq._earKey !== k) { pq._earKey = k; pq._earAt = (g.time || 0) + FIRST; }
      else if ((g.time || 0) >= pq._earAt) sing(pq, E.room, E.task, true);
    }
    // the camera: the stones, the echo stone and the party in the room, framed (the middle of them all) and stepped back the least
    if (!g.R?.camera || !g.camDist || (g.cam.focus && g.cam.focus !== pq._focus)) break; // (another system holds the camera: hers)
    NP = 0;
    for (const s of E.spots) { pt(s.x, s.y, s.z); pt(s.x, s.y + 2.8, s.z); }
    for (const p of run.people()) if (!p.dead && inRect(E.R, p.x, p.z)) { const y = g.world.ground(p.x, p.z); pt(p.x, y, p.z); pt(p.x, y + 2.2, p.z); }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ys = 0;
    for (let i = 0; i < NP; i++) { const q = POOL[i]; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); ys += q.y; }
    const F = pq._focus ||= { x: H.pos.x, y: H.pos.y + .8, z: H.pos.z, k: 1, pitch: g.cam.pitch, pq1: true };
    if (g.cam.focus !== F) { F.x = H.pos.x; F.y = H.pos.y + .8; F.z = H.pos.z; F.k = 1; g.cam.focus = F; } // (from where the camera looks now)
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = ys / Math.max(1, NP) - .6, want = fitK(g, cx, cy, cz), a = Math.min(1, dt * 2.5);
    F.x += (cx - F.x) * a; F.y += (cy - F.y) * a; F.z += (cz - F.z) * a; F.k += (want - F.k) * a; F.pitch = g.cam.pitch;
    on = true;
    break;
  }
  // done (or she left the room): the camera eases back onto her, then lets go
  const F = pq._focus;
  if (!on && F && g.cam.focus === F) {
    const a = Math.min(1, dt * 2.5);
    if (H) { F.x += (H.pos.x - F.x) * a; F.y += (H.pos.y + .8 - F.y) * a; F.z += (H.pos.z - F.z) * a; }
    F.k += (1 - F.k) * a;
    if (!H || (Math.abs(F.k - 1) < .02 && Math.hypot(F.x - H.pos.x, F.z - H.pos.z) < .3)) g.cam.focus = null;
  }
}

// the run is over: the camera back on her
export function earOff(pq) {
  if (pq._focus && pq.g.cam?.focus === pq._focus) pq.g.cam.focus = null;
  pq._focus = null;
}

// nopebig: the big NOPE in the middle of the screen (a wrong note, pq.js event); made on first use, restarted on the next
let NOPE = null;
const NOPE_CSS = '#pq-nope{position:fixed;left:50%;top:42%;z-index:16;pointer-events:none;direction:ltr;opacity:0;transform:translate(-50%,-50%);' +
  'font-size:clamp(56px,min(20vw,26vh),220px);line-height:0}#pq-nope>i{image-rendering:pixelated}' +
  '#pq-nope.on{animation:pqnope 1.1s ease-out both}' +
  '@keyframes pqnope{0%{opacity:0;transform:translate(-50%,-50%) scale(.35)}10%{opacity:1;transform:translate(-50%,-50%) scale(1.18)}' +
  '20%{transform:translate(-50%,-50%) scale(.96)}28%{transform:translate(-50%,-50%) scale(1)}62%{opacity:1;transform:translate(-50%,-50%) scale(1)}' +
  '100%{opacity:0;transform:translate(-50%,-58%) scale(1.04)}}' +
  '@media (prefers-reduced-motion:reduce){#pq-nope.on{animation:pqnopef 1.1s linear both}@keyframes pqnopef{0%,60%{opacity:1}100%{opacity:0}}}';
export function bigNope() {
  if (typeof document === 'undefined') return null;
  if (!NOPE || !NOPE.isConnected) {
    if (!document.getElementById('pq-nope-css')) { const st = document.createElement('style'); st.id = 'pq-nope-css'; st.textContent = NOPE_CSS; document.head.appendChild(st); }
    NOPE = document.createElement('div'); NOPE.id = 'pq-nope'; NOPE.setAttribute('role', 'img');
    if (!glyphWord(NOPE, 'NOPE', 'n')) { NOPE = null; return null; }
    (document.getElementById('ui') || document.body).appendChild(NOPE);
  }
  NOPE.classList.remove('on'); void NOPE.offsetWidth; NOPE.classList.add('on'); // (restart the pop: a second wrong note in a row)
  return NOPE;
}
