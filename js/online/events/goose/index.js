// BETA ONLINE: THE GOLDEN GOOSE (specialevents, Roy 19.11: "THE GOLDEN GOOSE (files sent)"; the design brief is
// refs/golden_goose/SerpentsOath_Golden_Goose_Special_Event_Master_v2.md + ..._v2.json: where it differs from the project's
// rules, the project's rules win; Documentation/SPECIAL_EVENTS.md lists every difference).
// A special event (registry.js): a smug golden goose appears on a road just outside a town, steals one coin (a picture: no
// player loses anything), and runs up and down that stretch of road for 30 seconds. Whoever comes close makes it honk and
// run faster; whoever reaches it grabs it with the game's own interact key. Caught: it gives up. Not caught: it lays one
// big golden egg that bursts into coins. Everyone who really chased it is paid by the server, once.
//
// WHO DECIDES WHAT. The server (migration 20261225100000_special_events.sql) draws the site and the goose's whole run (points
// with their times), counts who was near, makes the panic boosts, decides the catch or the egg, and pays. This page only:
//   * shows the goose where the server's run says it is at the server's time (ctx.now()): the same on every page;
//   * tells the server about every 1.5 s, while she is close and the chase runs, where she stands (rpc goose_ping), and at the
//     interact key that she grabs it (goose_ping with p_catch); the answer, and the server's messages, are what happened;
//   * plays what the server said: the honk on a boost (params.boosts went up), the catch (outcome 'caught', params.catcher),
//     the egg (outcome 'egg', params.egg).
// The phases, by the server's clock: ANNOUNCED (run.state 'announced', 60 s: the banner, the map mark, nothing in the world) ->
// REVEAL (running, the first params.reveal_ms: it struts in and snatches the coin) -> CHASE (params.chase_ms) -> CAUGHT (1.5 s)
// or EGG (the squat 1.6 s, the egg's warning 1.8 s, the burst 2.3 s) -> RESULTS (7 s in all) -> gone.
// COST. Nothing is built until she is within GG.view metres of the site, and nothing runs per frame until then. The goose is one
// rig drawn through the rig batch; the coin and the egg are one small group each; sparkles and coins are the game's own
// pooled, instanced particles (g.fx). No light, no shadow-casting extra, no allocation in the frame.
import * as THREE from '../../../three.module.min.js';
import { t } from '../../../i18n.js';
import { L } from '../../../text.js';
import { addSfx, SFX_NAMES } from '../../../audio.js';
import { batchRig, releaseRig } from '../../../rigbatch.js';
import { registerSpecialEvent } from '../registry.js';
import { makeGoose, makeCoin, makeEgg, animateGoose, GOOSE } from './model.js';

export const GG = {
  view: 140,        // m: nearer than this to the site the goose is built and shown
  ping: 1500,       // ms between two "I am here"
  pingR: 22,        // m: nearer than this to the goose she tells the server (the server's own "near" is params.near_r)
  grabCd: 500,      // ms between two grabs
  pin: 500,         // ms between two moves of the map mark (2 a second)
  look: 8,          // m: someone this close behind it gets the look back
  capture: 1500, lay: 1600, warn: 1800, burst: 2300, results: 7000, // ms (the spec's timings)
  panicShow: 1300,  // ms the panic pose holds after a boost
};
const TX = {
  name: L('אווז הזהב', 'Golden Goose', 'Oca de Oro'),
  desc: L('אווז זהב חצוף גונב מטבע ובורח על הדרך שליד אחת הערים. 30 שניות לתפוס אותו; אם לא, הוא מטיל ביצת זהב שמתפוצצת למטבעות. כל מי שרדף מקבל תגמול.',
    'A cheeky golden goose steals a coin and runs along the road by one of the towns. 30 seconds to catch it; if nobody does, it lays a golden egg that bursts into coins. Everyone who chased it is rewarded.',
    'Una oca dorada descarada roba una moneda y huye por el camino junto a una de las ciudades. 30 segundos para atraparla; si nadie lo logra, pone un huevo de oro que estalla en monedas. Todos los que la persiguieron reciben recompensa.'),
  pin: L('אירוע מיוחד · אווז הזהב', 'SPECIAL EVENT · Golden Goose', 'EVENTO ESPECIAL · Oca de Oro'),
  catchIt: L('לתפוס את האווז', 'Catch the goose', 'Atrapar la oca'),
  chase: L('לתפוס את האווז! {t}', 'Catch the goose! {t}', '¡Atrapa la oca! {t}'),
  appears: L('האווז מופיע…', 'The goose appears…', 'La oca aparece…'),
  stole: L('אווז הזהב חטף מטבע! אחריו!', 'The Golden Goose snatched a coin! After it!', '¡La Oca de Oro robó una moneda! ¡Tras ella!'),
  missed: L('כמעט!', 'So close!', '¡Casi!'),
  caughtBy: L('{n} תפס/ה את אווז הזהב!', '{n} caught the Golden Goose!', '¡{n} atrapó a la Oca de Oro!'),
  caughtMe: L('אווז הזהב נתפס! כל הכבוד!', 'The Golden Goose is caught! Well done!', '¡La Oca de Oro ha sido atrapada! ¡Bien hecho!'),
  egg: L('אווז הזהב ברח, והשאיר ביצת זהב!', 'The Golden Goose got away, and left a golden egg!', '¡La Oca de Oro escapó y dejó un huevo de oro!'),
  caughtT: L('האווז נתפס!', 'The goose is caught!', '¡La oca fue atrapada!'),
  eggT: L('ביצת זהב!', 'A golden egg!', '¡Un huevo de oro!'),
};
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] != null ? o[k] : ''));
const secs = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `0:${String(s).padStart(2, '0')}`; };
const lerpAng = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

let sfxDone = false;
function installSfx() {
  if (sfxDone) return; sfxDone = true;
  const S = {
    // a goose's honk: a nasal reed, two quick notes, the second one cracking upward
    goose_honk: { rv: .25, gap: .12, f(A, t0, o) { const k = o?.panic ? 1.18 : 1; for (const [w, f0, f1, d] of [[0, 330, 392, .13], [.15, 392, 494, .2]]) { A.tone(t0 + w, { w: 'sawtooth', fc: [[0, f0 * k], [d, f1 * k]], a: .008, d, v: .34, filt: ['bandpass', 1150, 3.2], am: [58, .5] }); A.tone(t0 + w, { w: 'square', fc: [[0, f0 * k * 2], [d, f1 * k * 2]], a: .008, d: d * .8, v: .07, filt: ['bandpass', 2300, 4] }); } } },
    goose_coin: { rv: .4, gap: .08, f(A, t0) { A.metal(t0, 2637, [1, 1.5, 2.76], [.4, .25, .12], [.5, .35, .2], .12); A.tone(t0 + .05, { f: 3520, a: .004, d: .35, v: .05, vib: [7, 12] }); } },
    goose_egg: { rv: .3, gap: .2, f(A, t0) { A.tone(t0, { fc: [[0, 170], [.16, 62]], a: .003, d: .2, v: .55 }); A.nz(t0, { type: 'lowpass', f: 500, d: .08, v: .4 }); for (let i = 0; i < 6; i++) A.tone(t0 + .35 + i * .24, { f: 1175 * Math.pow(1.122, i), a: .01, d: .3, v: .05, vib: [6, 8] }); } },
    goose_burst: { rv: .5, gap: .3, f(A, t0) { A.nz(t0, { type: 'bandpass', fc: [[0, 900], [.25, 3200]], q: .8, a: .004, d: .3, v: .55 }); A.tone(t0, { fc: [[0, 220], [.2, 90]], a: .003, d: .22, v: .4 }); for (let i = 0; i < 9; i++) A.metal(t0 + .05 + i * .07 + Math.random() * .03, 2200 + Math.random() * 1800, [1, 1.5], [.3, .15], [.3, .2], .07); [72, 76, 79, 84].forEach((m, i) => A.pl(t0 + .12 + i * .08, m, .45)); } },
  };
  for (const [n, def] of Object.entries(S)) { addSfx(n, def); if (!SFX_NAMES.includes(n)) SFX_NAMES.push(n); }
}

// where the goose is on its run at a time (ms from the chase's start): between the two points round that time. The run is
// the server's [[x, z, t], ...]; `at` keeps the place found last, so a frame's look-up is a step or two (no allocation).
export function pathAt(path, tms, out, at) {
  const n = path?.length | 0; if (!n) return null;
  let i = at ? Math.min(at.i | 0, n - 1) : 1; if (i < 1) i = 1;
  if (n === 1 || tms <= path[0][2]) { out.x = path[0][0]; out.z = path[0][1]; out.dx = 0; out.dz = 0; if (at) at.i = 1; return out; }
  while (i > 1 && path[i - 1][2] > tms) i--;
  while (i < n - 1 && path[i][2] < tms) i++;
  const a = path[i - 1], b = path[i]; if (at) at.i = i;
  if (tms >= b[2]) { out.x = b[0]; out.z = b[1]; out.dx = 0; out.dz = 0; return out; }
  const k = b[2] > a[2] ? (tms - a[2]) / (b[2] - a[2]) : 1;
  out.x = a[0] + (b[0] - a[0]) * k; out.z = a[1] + (b[1] - a[1]) * k; out.dx = b[0] - a[0]; out.dz = b[1] - a[1];
  return out;
}

// ---------------------------------------------------------------- one run on this page
function createChase(ctx, onGone) {
  installSfx();
  const { g, run } = ctx, sfx = ctx.sfx;
  const P = () => run.params || {};
  const S = { built: false, gone: false, rig: null, coin: null, egg: null, it: null, upd: null, mode: 'strut', pos: new THREE.Vector3(), facing: 0, boosts: P().boosts | 0, panicT: 0,
    pingAt: 0, grabAt: 0, pinAt: 0, nearAt: 0, coinTaken: false, said: {}, endAt: 0, outcome: null, end: null, fleeX: 0, fleeZ: 1, burst: false, eggPut: false, scale: 1, words: '', timers: [] };
  const q = { x: 0, z: 0, dx: 0, dz: 0 }, at = { i: 1 }, st = { mode: 'strut', speed: 1, look: 0 }, tmp = new THREE.Vector3();
  const t0 = () => run.starts + (P().reveal_ms || 0);                 // the chase's start, the server's clock
  const tEnd = () => t0() + (P().chase_ms || 30000);
  const from = () => P().from || P().path?.[0] || [run.site?.x || 0, run.site?.z || 0, 0];
  const ground = (x, z) => g.world?.ground?.(x, z) ?? 0;
  const pd = (x, z) => { const p = g.player?.pos; return p ? Math.hypot(p.x - x, p.z - z) : Infinity; };
  const inWorld = () => !g.world?.realm && g.state === 'play';
  const later = (ms, fn) => { const id = setTimeout(() => { if (!S.gone) fn(); }, ms); S.timers.push(id); };
  const track = (s) => { if (s !== S.words) { S.words = s; ctx.track(s); } };

  function build() {
    if (S.built || S.gone) return; S.built = true;
    if (ctx.now() < t0()) S.early = true; // (she saw it come in)
    const f = from();
    S.rig = makeGoose();
    S.pos.set(f[0], ground(f[0], f[1]), f[1]);
    S.rig.root.position.copy(S.pos);
    // it faces along its first leg of the road
    const p1 = P().path?.[1]; if (p1) S.facing = Math.atan2(p1[0] - f[0], p1[1] - f[1]);
    S.rig.root.rotation.y = S.facing; S.rig.root.scale.setScalar(GOOSE.size);
    g.scene.add(S.rig.root);
    batchRig(S.rig); S.rig.root.userData.rbCull = 4;
    // the coin on the road in front of it (taken in the reveal; a prop: no purse is touched)
    S.coin = makeCoin();
    S.coin.position.set(f[0] + Math.sin(S.facing) * .75, ground(f[0], f[1]) + .2, f[1] + Math.cos(S.facing) * .75);
    g.scene.add(S.coin);
    S.it = g.addInteract?.({ pos: S.pos, label: TX.catchIt, r: Math.max(1.2, +P().catch_r || 2), h: 1.2, cond: () => S.mode === 'run' || S.mode === 'panic', onUse: grab });
    S.upd = { fn: frame }; g.updaters.push(S.upd);
    g.fx?.spawn?.(tmp.set(S.pos.x, S.pos.y + .6, S.pos.z), 14, { colors: [GOOSE.coin, GOOSE.light, '#fff6c8'], speed: 1.6, life: .9, gravity: -1, size: .12, spread: 1.2 });
  }
  function unbuild() {
    if (!S.built) return; S.built = false;
    if (S.it) g.removeInteract?.(S.it); S.it = null;
    if (S.upd) S.upd.fn = () => false; S.upd = null;
    for (const o of [S.coin, S.egg]) o?.removeFromParent();
    S.coin = S.egg = null;
    if (S.rig) { releaseRig(S.rig.root); S.rig.root.removeFromParent(); S.rig = null; }
  }

  // "I am here" / "I grab it"
  let busy = null;
  async function ping(grabbing) {
    if (S.gone) return null;
    if (busy) { if (!grabbing) return null; try { await busy; } catch { /* */ } if (S.gone || busy) return null; } // (a grab is never lost behind an "I am here" on its way: it goes right after it)
    const p = g.player?.pos; let r = null; if (!p) return null;
    busy = ctx.rpc('goose_ping', { p_instance: run.id, p_x: Math.round(p.x * 10) / 10, p_z: Math.round(p.z * 10) / 10, p_catch: !!grabbing });
    try { r = await busy; } catch { /* the next one tells */ }
    busy = null;
    if (r?.e && !S.gone) ctx.sync(r.e); // (the server's word about the run: caught, or already over)
    return r;
  }
  async function grab() {
    const n = performance.now(); if (n < S.grabAt || S.end) return; S.grabAt = n + GG.grabCd;
    const r = await ping(true);
    if (S.gone || !r) return;
    if (!r.caught && !S.end) { sfx('goose_honk'); const sp = g.player?.pos; if (sp && g.ui?.toast) g.ui.toast(t(TX.missed), 900); }
  }

  // the server said the run is over: what ended it, played from here
  function finish(outcome) {
    if (S.end) return; S.end = outcome; S.endAt = performance.now();
    if (S.it) { g.removeInteract?.(S.it); S.it = null; }
    const A = outcome === 'caught' ? P().at : P().egg;
    if (Array.isArray(A) && S.built) { S.pos.x = A[0]; S.pos.z = A[1]; S.pos.y = ground(A[0], A[1]); }
    ctx.pin(null);
    if (outcome === 'caught') {
      const c = P().catcher, mine = c?.id && c.id === ctx.rt?.meId?.(), s = mine ? t(TX.caughtMe) : fmt(t(TX.caughtBy), { n: c?.name || '?' });
      ctx.say(s); ctx.toast(s, 5000); track(t(TX.caughtT));
      if (S.built) { S.mode = 'caught'; sfx('goose_honk'); later(350, () => sfx('goose_coin')); g.fx?.spawn?.(tmp.set(S.pos.x, S.pos.y + .7, S.pos.z), 16, { colors: [GOOSE.coin, GOOSE.cream, '#ffffff'], speed: 2.4, life: .8, size: .1 }); }
      later(GG.capture, () => { S.mode = 'run'; S.flee = true; }); // (it wriggles free and waddles off: nothing is laid)
    } else {
      const s = t(TX.egg); ctx.say(s); ctx.toast(s, 5000); track(t(TX.eggT));
      if (S.built) { S.mode = 'lay'; sfx('goose_egg'); }
      later(GG.lay, () => { putEgg(); S.mode = 'panic'; S.flee = true; if (S.built) sfx('goose_honk', { panic: true }); });
      later(GG.lay + GG.warn, burst);
    }
    later(GG.results, () => { dispose(); });
  }
  function putEgg() {
    if (!S.built || S.eggPut) return; S.eggPut = true;
    S.egg = makeEgg(); S.egg.position.set(S.pos.x, ground(S.pos.x, S.pos.z), S.pos.z); S.egg.scale.setScalar(.2);
    S.eggAt = [S.pos.x, S.pos.z];
    g.scene.add(S.egg);
    // it runs off the way it was heading
    S.fleeX = Math.sin(S.facing); S.fleeZ = Math.cos(S.facing);
  }
  function burst() {
    if (!S.built || S.burst) return; S.burst = true;
    const e = S.egg; if (!e) return;
    tmp.set(e.position.x, e.position.y + .5, e.position.z);
    // the coins stay near the ground: a low wide ring and a short fountain (pictures: the reward is the server's)
    g.fx?.spawn?.(tmp, 46, { colors: [GOOSE.coin, GOOSE.gold, GOOSE.light, '#fff6c8'], speed: 7, up: .55, life: 1.5, gravity: 9, size: .2, spread: .5 });
    g.fx?.spawn?.(tmp, 26, { colors: ['#fff6c8', GOOSE.coin], speed: 2.2, up: 2.4, life: 1.1, gravity: 3, size: .13, spread: .4 });
    sfx('goose_burst'); if (pd(e.position.x, e.position.z) < 25) g.shake?.(.18);
    e.removeFromParent(); S.egg = null;
    later(700, () => { if (S.built) g.fx?.spawn?.(tmp, 18, { colors: [GOOSE.coin, '#fff6c8'], speed: 1.2, up: 1.4, life: 1.6, gravity: -1.2, size: .1, spread: 3 }); });
  }

  // every frame while it is built (g.updaters): where the goose is, how it moves, the egg's pulse
  function frame(dt) {
    if (S.gone || !S.built) return false;
    const rig = S.rig, nowS = ctx.now(), tc = nowS - t0(), path = P().path;
    st.look = 0; st.speed = 1;
    if (S.end) {
      if (S.flee) { // off along the road, shrinking away
        const v = 6.5 * dt; S.pos.x += S.fleeX * v; S.pos.z += S.fleeZ * v; S.pos.y = ground(S.pos.x, S.pos.z);
        S.facing = lerpAng(S.facing, Math.atan2(S.fleeX, S.fleeZ), 1 - Math.pow(.001, dt));
        S.scale = Math.max(0, S.scale - dt * .45); rig.root.scale.setScalar(S.scale * GOOSE.size); rig.root.visible = S.scale > .02;
        st.speed = 1.3;
      }
      if (S.egg) { // grows in, then trembles harder as the burst comes
        const a = (performance.now() - S.endAt - GG.lay) / GG.warn, k = Math.min(1, a * 4), w = 1 + Math.sin(performance.now() * .03) * .05 * Math.max(0, a);
        S.egg.scale.set(k * w, k * (2 - w), k * w); S.egg.rotation.z = Math.sin(performance.now() * .02) * .08 * Math.max(0, a);
      }
    } else if (run.state === 'running' && tc < 0) { // the reveal: struts, then the snatch
      const u = 1 + tc / Math.max(1, P().reveal_ms || 2000);
      S.mode = u > .45 && u < .85 ? 'snatch' : 'strut';
      if (u > .62 && !S.coinTaken) { S.coinTaken = true; S.coin?.removeFromParent(); S.coin = null; sfx('goose_coin'); later(200, () => sfx('goose_honk')); if (!S.said.stole) { S.said.stole = true; ctx.say(t(TX.stole)); } }
    } else if (run.state === 'running' && path) { // the chase: on the server's run, at the server's time
      if (!S.coinTaken) { S.coinTaken = true; S.coin?.removeFromParent(); S.coin = null; }
      if (!S.said.stole && (S.early || tc < 6000)) { S.said.stole = true; ctx.say(t(TX.stole)); } // (a page that came just after the reveal, or lost those frames, is still told what happened)
      pathAt(path, Math.min(tc, P().chase_ms || 30000), q, at);
      // (eased toward the run's point, so a re-timed run after a boost bends instead of jumping)
      const k = 1 - Math.pow(.0005, dt); S.pos.x += (q.x - S.pos.x) * k; S.pos.z += (q.z - S.pos.z) * k; S.pos.y = ground(S.pos.x, S.pos.z);
      const moving = q.dx * q.dx + q.dz * q.dz > 1e-6;
      if (moving) S.facing = lerpAng(S.facing, Math.atan2(q.dx, q.dz), 1 - Math.pow(.0008, dt)); // (a turn leans round, never a flip in one frame)
      const panic = performance.now() < S.panicT;
      S.mode = !moving ? 'strut' : panic ? 'panic' : 'run';
      st.speed = +P().mult || 1;
      // the look back at whoever is close behind it
      const p = g.player?.pos;
      if (p && moving) { const bx = p.x - S.pos.x, bz = p.z - S.pos.z, d = Math.hypot(bx, bz); if (d < GG.look && d > .5) { const side = Math.sin(S.facing) * bz - Math.cos(S.facing) * bx, behind = -(Math.sin(S.facing) * bx + Math.cos(S.facing) * bz) / d; if (behind > .3) st.look = side > 0 ? -behind : behind; } }
      if (tc >= (P().chase_ms || 30000)) S.mode = 'lay'; // (its time is up: it squats where it stands until the server's word comes)
    }
    st.mode = S.mode;
    rig.root.position.copy(S.pos); rig.root.rotation.y = S.facing;
    if (rig.root.visible) animateGoose(rig, dt, st);
    if (S.coin) S.coin.rotation.y += dt * 3;
    return true;
  }

  // twice a second, built or not: is she near enough to see it; the tracker's words; the map mark; the pings
  function beat() {
    if (S.gone) return;
    const nowS = ctx.now(), site = run.site || {}, f = from(), near = inWorld() && pd(f[0], f[1]) < GG.view;
    if (near && !S.built && run.state === 'running' && !(S.end && performance.now() - S.endAt > 400)) build();
    else if (!near && S.built && !S.end) unbuild();
    if (S.end) return;
    if (run.state === 'announced') { track(null); return; }
    const tc = nowS - t0();
    if (tc < 0) { track(t(TX.appears)); return; }
    track(fmt(t(TX.chase), { t: secs(tEnd() - nowS) }));
    const path = P().path; if (!path) return;
    if (!S.built) pathAt(path, Math.min(tc, P().chase_ms || 30000), q, at); // (far away: the mark still follows the run)
    const gx = S.built ? S.pos.x : q.x, gz = S.built ? S.pos.z : q.z;
    ctx.pin({ x: gx, z: gz, kind: 'goose', name: t(TX.pin) });
    const pn = performance.now();
    if (S.built && inWorld() && pn >= S.pingAt && pd(gx, gz) < GG.pingR && tc < (P().chase_ms || 30000) + 2500) { S.pingAt = pn + GG.ping; ping(false); }
  }
  const beatT = setInterval(beat, GG.pin);

  function update() {
    if (S.gone) return;
    const b = P().boosts | 0;
    if (b > S.boosts) { S.boosts = b; S.panicT = performance.now() + GG.panicShow; if (S.built) { sfx('goose_honk', { panic: true }); g.fx?.spawn?.(tmp.set(S.pos.x, S.pos.y + .2, S.pos.z), 8, { colors: ['#c8b892', '#e6dcc0'], speed: 1.6, life: .5, size: .12 }); } }
    at.i = 1; // (a re-timed run: look it up from the start once)
    beat();
  }
  function over(reason) {
    if (S.gone) return;
    const o = run.outcome;
    if (reason === 'ended' && (o === 'caught' || o === 'egg')) { if (!S.built && inWorld() && pd(from()[0], from()[1]) < GG.view) { build(); S.coinTaken = true; S.coin?.removeFromParent(); S.coin = null; } finish(o); }
    else dispose();
  }
  function dispose() {
    if (S.gone) return; S.gone = true;
    clearInterval(beatT); for (const id of S.timers) clearTimeout(id); S.timers.length = 0;
    unbuild(); ctx.pin(null); onGone?.();
  }
  beat();
  return { S, update, over, dispose, build, frame, beat, finish };
}

// ---------------------------------------------------------------- the entry
const runs = new Map(); // run id -> its chase on this page
registerSpecialEvent({
  id: 'golden_goose',
  name: TX.name,
  desc: TX.desc,
  start(ctx) { const id = ctx.run.id; if (runs.has(id)) return; runs.set(id, createChase(ctx, () => runs.delete(id))); },
  update(ctx) { runs.get(ctx.run.id)?.update(); },
  cancel(ctx) { runs.get(ctx.run.id)?.over(ctx.reason); }, // (the ending it plays, 7 s at most, then it takes itself off the list)
  status() { return { installed: true, live: runs.size }; },
});
export const gooseRuns = runs; // (tests)
