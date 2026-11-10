// BETA ONLINE: PARTY DUNGEONS 4 and 5, what a run of them adds to instance.js (Roy 05.11, party-dungeons-brief.md 5-6, 8).
// instance.js asks EXT[d.id] (ext.js) at a few hook points and does dungeon 1's own thing where a dungeon has none:
//   register(g)              the kinds: dg_keteios, dg_strategos, dg_ouranos, dg_shade (ETYPES rows; DeepBoss plays them)
//   buildRealm               deeprealm.js (the drowned city / the floating isles)
//   mechanic(mech, spots, run)  the mechanic room's rules: Valves (the tide locks) or Orrery (deepcore.js)
//   landed(run, S)           a blow's shape heard or made here: the shapes g.proj has not got (capital letters, deepboss.js) and
//                            the blows that throw her (kb); true = handled here. Every page draws it; each judges its own hero.
//   update(run, dt)          the arena's state from the boss (realm.deep), the flood's water, the undertow and the wells, the
//                            beams' sweep, the falling plates, the tide locks' current, the camera (wide in the arena, a short
//                            look at the boss when a phase turns: g.cam.focus for ~2 s, she keeps her controls)
//   fx(run, kind, e, x)      the moments (emerge, break, phase, death...): soft particles only (g.fx), a flash, a word
//   objective(run, r)        the tracker's extra line (the orrery's hint)
//   cleanup(run)             everything above gone: meshes, the camera, the lists
//   lobby(grp, L0) / npc()   the place outside and its keeper (lobby.js)
import * as THREE from '../../three.module.min.js';
import { ETYPES } from '../../entities.js';
import { TELE_ALPHA } from '../../projectiles.js'; // round 43: warnings at 80%
import { t } from '../../i18n.js';
import { underLevelMul } from '../../pacing.js';
import { box, tcyl, cone, ball } from '../../models.js';
import { makeScholar, makeTemplePriest } from '../../cast.js';
import { BOSSES } from './data.js';
import { fill } from './texts.js';
import { inShape } from './boss.js';
import { DeepBoss } from './deepboss.js';
import { buildDeepRealm } from './deeprealm.js';
import { Valves, Orrery, seedOf, inAnnulus, inFlood, facesIt, plateAt, PLATES, beamAngle } from './deepcore.js';
import { makeKeteios, animateKeteios } from './keteios.js';
import { makeOuranos, animateOuranos } from './ouranos.js';

const L = (he, en, es) => ({ he, en, es });
const TAU = Math.PI * 2;
export const LN = {
  gaze: L('הפנס נדלק — להסתובב ממנו!', 'The lantern kindles — turn away from it!', '¡El farol se enciende! ¡Date la vuelta!'),
  gazed: L('האור לוכד אותך…', 'The light holds you…', 'La luz te atrapa…'),
  flood: L('המים עולים! לברוח לצד היבש!', 'The water rises! Get to the dry side!', '¡El agua sube! ¡Al lado seco!'),
  pull: L('הזרם מושך! להתרחק מהמרכז!', 'The undertow pulls! Get away from the middle!', '¡La resaca tira! ¡Aléjate del centro!'),
  well: L('באר כוכבים: להתרחק לפני שהיא קורסת!', 'A star-well: get clear before it collapses!', '¡Un pozo estelar: aléjate antes de que colapse!'),
  plates: L('הלוחות נסדקים: לעבור לאי הפנימי!', 'The plates crack: move to the inner island!', '¡Las placas se agrietan: al islote interior!'),
  fell: L('נפלת מהלוח אל הריק — חזרה לאי!', 'You fell from the plate into the void — back to the island!', '¡Caíste de la placa al vacío! ¡De vuelta al islote!'),
  hint: L('טבעת {i}: עוד {n}', 'Ring {i}: {n} more', 'Anillo {i}: {n} más'),
  broke: {
    lure: L('הפנס נשבר! הוא חשוף!', 'The lantern breaks! It is exposed!', '¡El farol se rompe! ¡Está expuesto!'),
    gillL: L('זימים שמאליים נשברו — השריון נסדק!', 'Left gills broken — its armour cracks!', '¡Branquias izquierdas rotas: su coraza se agrieta!'),
    gillR: L('זימים ימניים נשברו — השריון נסדק!', 'Right gills broken — its armour cracks!', '¡Branquias derechas rotas: su coraza se agrieta!'),
    heart: L('הלב נחשף ונסדק! הכו עכשיו!', 'Its heart cracks open! Strike now!', '¡Su corazón se abre! ¡Golpea ya!'),
    handL: L('היד השמאלית התנפצה!', 'The left hand shatters!', '¡La mano izquierda se hace añicos!'),
    handR: L('היד הימנית התנפצה!', 'The right hand shatters!', '¡La mano derecha se hace añicos!'),
    crown: L('הכתר נופל! אורנוס מתנודד!', 'The crown falls! Ouranos reels!', '¡La corona cae! ¡Urano se tambalea!'),
  },
  weak: {
    heart: L('הלב שלו נפתח אחרי הקרן — להכות מלפנים!', 'Its heart opens after the beam — strike it from the front!', '¡Su corazón se abre tras el rayo: golpéalo de frente!'),
    hands: L('ידיים שנחות על הרצפה פגיעות!', 'Hands resting on the floor can be broken!', '¡Las manos que reposan en el suelo se pueden romper!'),
    crown: L('הכתר בוער: כל מכה שוחקת אותו!', 'The crown burns: every blow wears it down!', '¡La corona arde: cada golpe la desgasta!'),
  },
};

// ------------------------------------------------------------------ the kinds
function register(g) {
  const row = (key, body, B, make, animate, color, splash, name) => {
    if (ETYPES[key]) return;
    ETYPES[key] = { name, hp: 100, dmg: B.blow, speed: B.speed, range: 6, windup: 1, recover: 1, radius: B.radius, height: B.height, hy: B.height * .55,
      color, splash, make, animate, boss: true, heavy: true, noStagger: true, aggro: B.aggro, expMul: 0, mat: 'stone', dgBoss: body };
  };
  const mini = (key, id, fallback, name) => {
    if (ETYPES[key]) return;
    const M = BOSSES[id], base = ETYPES[M.body] || ETYPES[fallback] || ETYPES.skeleton || ETYPES.hound;
    ETYPES[key] = { ...base, name, hp: 100, dmg: M.blow, speed: M.speed, radius: M.radius, height: M.height, boss: true, heavy: true, noStagger: true, aggro: M.aggro, expMul: 0, dgBoss: id, ranged: null, leap: null, feat: null, ambush: false };
  };
  row('dg_keteios', 'keteios', BOSSES.keteios, makeKeteios, animateKeteios, '#2a6a6a', ['#9af0e0', '#3a8a7a', '#1a3a3a'], L('קטאיוס', 'Keteios', 'Ceteo'));
  row('dg_ouranos', 'ouranos', BOSSES.ouranos, makeOuranos, animateOuranos, '#4a3a8a', ['#ffffff', '#c8b0ff', '#6a4aff'], L('אורנוס המפורק', 'Ouranos Unmade', 'Urano Deshecho'));
  mini('dg_strategos', 'strategos', 'skeleton', L('הסטרטגוס הטבוע', 'The Drowned Strategos', 'El Estratego Ahogado'));
  mini('dg_shade', 'shade', 'shade', L('הצל של אסטריה', 'Asteria\'s Shade', 'La Sombra de Asteria'));
  g.enemyClass = Object.assign(g.enemyClass || {}, { dg_keteios: DeepBoss, dg_ouranos: DeepBoss, dg_strategos: DeepBoss, dg_shade: DeepBoss });
}

// ------------------------------------------------------------------ the shapes of their own, drawn here
// the run's own state (run.xs): telegraph rings, the flood, pulls, beams, the camera's moment
const xsOf = (run) => (run.xs ||= { rings: [], pulls: [], beams: [], flood: null, gaze: 0, cine: null, wide: 1, fallT: 0, warned: {}, own: [] });
function ringMesh(run, x, z, r1, r2, color, o = .35) {
  const X = xsOf(run), g = run.g;
  const geo = new THREE.RingGeometry(Math.max(.05, r1), r2, 64); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o * TELE_ALPHA, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const m = new THREE.Mesh(geo, mat); m.position.set(x, .12, z); m.userData.fx = true; m.renderOrder = 3; g.scene.add(m);
  X.own.push(geo, mat);
  return m;
}
const killMesh = (run, m) => { if (!m) return; m.removeFromParent(); const X = xsOf(run); for (const o of [m.geometry, m.material]) { o.dispose(); const i = X.own.indexOf(o); if (i >= 0) X.own.splice(i, 1); } };
const lvMul = (run) => underLevelMul(run.d.lv.min, run.g.hero?.level || 1);
const V = (x, z) => new THREE.Vector3(x, 0, z);
function hurt(run, H, m, from, o = {}) { if (!H || H.dead || !(m > 0)) return; H.damage(Math.max(1, m * lvMul(run)), V(from.x, from.z), { heavy: true, ground: true, ...o }); }
// thrown: after the blow (Player.damage shoves her a little itself; this is the wave's / sweep's own throw)
function throwHer(H, ax, az, kb) { if (!H || H.dead || !(kb > 0)) return; const n = Math.hypot(ax, az) || 1; H.knock?.set(ax / n * kb, 0, az / n * kb); }
function dust(run, x, z, n = 16, spread = 1.5, cols) {
  const TH = run.d.theme; run.g.fx?.spawn?.(new THREE.Vector3(x, .4, z), n, { colors: cols || [TH.glow || TH.light, TH.water || TH.star || '#ffffff', '#ffffff'], speed: 5, life: .7, gravity: 3, spread });
}

function landed(run, S) {
  if (!S || typeof S.s !== 'string') return false;
  const g = run.g, H = run.hero(), X = xsOf(run), TH = run.d.theme, me = H && !H.dead;
  switch (S.s) {
    case 'G': { // the lure kindles: whoever faces it when it flares is held
      X.gaze = +S.w || 1.6; g.ui?.toast?.(t(LN.gaze), Math.round((+S.w || 1.6) * 1000));
      X.rings.push({ m: ringMesh(run, S.x, S.z, 3, 60, TH.glow || '#9af0e0', .05), t: 0, w: +S.w || 1.6, grow: 0, pulse: 1 });
      return true;
    }
    case 'g': {
      X.gaze = 0; g.flash?.(.35, TH.glow || '#9af0e0');
      if (me && facesIt(H.facing, H.pos.x, H.pos.z, S.x, S.z)) { hurt(run, H, S.m, S, { heavy: false }); H.slowBy?.(S.sl || .6, S.ss || 4); g.ui?.toast?.(t(LN.gazed), 1800); }
      return true;
    }
    case 'F': {
      X.flood = { x: S.x, z: S.z, r: S.r, a: S.a, w: +S.w || 2.5, d: +S.d || 10, m: +S.m || 0, sl: +S.sl || .3, t: 0, tick: 0 };
      g.ui?.toast?.(t(LN.flood), 2600);
      return true;
    }
    case 'A': X.rings.push({ m: ringMesh(run, S.x, S.z, S.r1, S.r2, '#ff3030', .08), t: 0, w: +S.w || .9, grow: 1 }); return true;
    case 'a': {
      for (const R of X.rings) if (R.grow) R.t = R.w + 1; // (its warning goes)
      g.skillFx?.ring?.({ x: S.x, y: 0, z: S.z }, { r0: S.r1, r1: S.r2, color: TH.glow || '#9af0e0', life: .55 });
      g.shake?.(.4);
      if (me && inAnnulus(S, H.pos.x, H.pos.z, H.radius || .4)) { hurt(run, H, S.m, S); throwHer(H, H.pos.x - S.x, H.pos.z - S.z, S.kb); }
      return true;
    }
    case 'W': {
      X.rings.push({ m: ringMesh(run, S.x, S.z, Math.max(.5, S.r - 1.2), S.r, TH.style === 'starfall' ? '#a080ff' : '#40d0c0', .12), t: 0, w: (+S.w || 1) + 4, spin: 1 });
      if (!X.warned.pull || g.time - X.warned.pull > 12) { X.warned.pull = g.time; g.ui?.toast?.(t(TH.style === 'starfall' ? LN.well : LN.pull), 2200); }
      return true;
    }
    case 'U': X.pulls.push({ x: S.x, z: S.z, r: +S.r || 18, v: +S.v || 3, d: +S.d || 3, t: 0 }); return true;
    case 'M': {
      const pts = Array.isArray(S.pts) ? S.pts.slice(0, 16) : [];
      for (const [x, z] of pts) {
        if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
        g.skillFx?.ring?.({ x, y: 0, z }, { r0: .3, r1: S.r, color: TH.glow || TH.light, life: .4 });
        dust(run, x, z, 12, Math.min(2.5, S.r * .5), TH.style === 'starfall' ? ['#ffffff', '#ffe8a0', '#c8b0ff'] : undefined);
        if (S.ln) run.patches.push({ x, z, r: S.r, t: S.ln, dt: S.dt || 0, m: S.m, tick: 0 });
        if (me && Math.hypot(H.pos.x - x, H.pos.z - z) < S.r + (H.radius || .4)) { hurt(run, H, S.m, { x, z }, { heavy: !!S.hv }); if (S.rt > 0) H.slowBy?.(.75, S.rt); }
      }
      if (S.hv) g.shake?.(.3);
      return true;
    }
    case 'B': {
      const geo = new THREE.PlaneGeometry(S.w, S.len); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, S.len / 2);
      const mat = new THREE.MeshBasicMaterial({ color: '#fff4d0', transparent: true, opacity: .75, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(geo, mat); m.position.set(S.x, .6, S.z); m.userData.fx = true; g.scene.add(m); X.own.push(geo, mat);
      X.beams.push({ ...S, dmg: +S.m || 0, m, t: 0, hitT: 0 });
      g.flash?.(.2, '#fff4d0');
      return true;
    }
    case 'P': {
      g.shake?.(.6);
      const A = run.R.props.arena; if (!A) return true;
      for (let i = 0; i < PLATES.n; i++) if (S.mask & (1 << i)) { const a = (S.po || 0) + (i + .5) * TAU / PLATES.n, r = (PLATES.inner + A.r) / 2; dust(run, A.x + Math.sin(a) * r, A.z + Math.cos(a) * r, 14, 3, ['#c8b0ff', '#6a4aff', '#ffffff']); }
      if (me) { const i = plateAt(A, H.pos.x, H.pos.z, S.po || 0); if (i >= 0 && (S.mask & (1 << i))) { hurt(run, H, S.m, A); rescue(run, H, A); } }
      return true;
    }
    default: break;
  }
  // a standard shape that throws her: judged here (the default path's dust, then the throw away from it, or along the wave)
  if ((S.s === 'c' || S.s === 'o' || S.s === 'l') && S.kb > 0) {
    if (S.s === 'c') g.skillFx?.ring?.({ x: S.x, y: 0, z: S.z }, { r0: .4, r1: S.r, color: TH.glow || TH.light, life: .45 });
    dust(run, S.x, S.z, S.s === 'l' ? 24 : 16, S.s === 'c' ? Math.min(3, S.r * .5) : 1.5);
    if (S.hv) g.shake?.(.35);
    if (me && inShape(S, H.pos.x, H.pos.z, H.radius || .4)) {
      hurt(run, H, S.m, S);
      if (Number.isFinite(S.ka)) throwHer(H, Math.sin(S.ka), Math.cos(S.ka), S.kb); else throwHer(H, H.pos.x - S.x, H.pos.z - S.z, S.kb);
    }
    return true;
  }
  return false;
}
// off a falling plate: back on the inner island, where she stood nearest it
function rescue(run, H, A) {
  const X = xsOf(run); if (X.fallT > 0) return; X.fallT = 1.2;
  const a = Math.atan2(H.pos.x - A.x, H.pos.z - A.z), r = PLATES.inner - 1.5;
  H.pos.x = A.x + Math.sin(a) * r; H.pos.z = A.z + Math.cos(a) * r; H.knock?.set(0, 0, 0);
  run.g.ui?.toast?.(t(LN.fell), 2200); dust(run, H.pos.x, H.pos.z, 18, 1.5, ['#c8b0ff', '#ffffff']);
}

// ------------------------------------------------------------------ every frame
function update(run, dt) {
  const g = run.g, R = run.R, H = run.hero(), X = xsOf(run), B = run.boss, D = R.deep, me = H && !H.dead;
  X.fallT = Math.max(0, X.fallT - dt);
  // the arena's state from the boss (its animation fields: the same on the runner and every copy)
  if (D) {
    const A = B && !B.dead ? B.anim : null;
    D.fl = A?.fl || 0; D.fa = A?.fa || 0; D.fk = A?.fk || 0; D.pd = A?.pd || 0; D.pc = A?.pc || 0; D.pk = A?.pk || 0; D.po = A?.po || 0;
  }
  // the telegraph rings: grow in, pulse, go
  X.rings = X.rings.filter((Rg) => {
    Rg.t += dt; const k = Math.min(1, Rg.t / Rg.w);
    if (Rg.grow) Rg.m.material.opacity = (.08 + .42 * k) * TELE_ALPHA; // (round 43: every warning at 80%, projectiles.js TELE_ALPHA)
    if (Rg.pulse) Rg.m.material.opacity = (.05 + .12 * k * (.6 + .4 * Math.sin(g.time * 12))) * TELE_ALPHA;
    if (Rg.spin) { Rg.m.rotation.y += dt * 2; Rg.m.material.opacity = (.14 + .08 * Math.sin(g.time * 6)) * TELE_ALPHA; }
    if (Rg.t > Rg.w) { killMesh(run, Rg.m); return false; }
    return true;
  });
  // the flood: the water rises over the side for w s, then drowns whoever stands in it (a tick every half second) until it ebbs
  const F = X.flood;
  if (F) {
    F.t += dt;
    if (F.t > F.w && me && inFlood(F, H.pos.x, H.pos.z)) { F.tick -= dt; if (F.tick <= 0) { F.tick = .5; hurt(run, H, F.m * .5, { x: F.x, z: F.z }, { tick: true, heavy: false }); H.slowBy?.(F.sl, .7, '#7af0ff'); } }
    if (F.t > F.w + F.d) X.flood = null;
  }
  // the undertow / the star-wells: drawn toward the middle (no faster than she walks: she can walk out of it)
  X.pulls = X.pulls.filter((p) => {
    p.t += dt;
    if (me && p.t < p.d) { const dx = p.x - H.pos.x, dz = p.z - H.pos.z, d = Math.hypot(dx, dz); if (d < p.r && d > .8) H.moveBy?.(dx / d * p.v * dt, dz / d * p.v * dt); }
    if (Math.random() < dt * 20) dust(run, p.x + (Math.random() - .5) * p.r, p.z + (Math.random() - .5) * p.r, 2, .3);
    return p.t < p.d;
  });
  // the beams: sweep from a through sw over d s; a tick of damage at most every tk s while she is in its lane
  X.beams = X.beams.filter((b) => {
    b.t += dt; b.hitT -= dt; const a = beamAngle(b.a, b.sw, b.t, b.d);
    b.m.rotation.y = a; b.m.material.opacity = .55 + .25 * Math.sin(g.time * 30);
    if (me && b.hitT <= 0 && inShape({ s: 'l', x: b.x, z: b.z, a, len: b.len, w: b.w }, H.pos.x, H.pos.z, H.radius || .4)) { b.hitT = b.tk || .4; hurt(run, H, b.dmg, b); }
    if (b.t >= b.d) { killMesh(run, b.m); return false; }
    return true;
  });
  // standing where a plate is gone (it fell while she was elsewhere and she walked off the edge somehow): back to the island
  if (me && D?.pd && R.props.plates && R.props.arena) { const A = R.props.arena, i = plateAt(A, H.pos.x, H.pos.z, D.po); if (i >= 0 && (D.pd & (1 << i))) { hurt(run, H, (B?.raw?.() || 500) * .4, A); rescue(run, H, A); } }
  if (me && D?.pc && R.props.plates && R.props.arena && (!X.warned.pl || g.time - X.warned.pl > 15)) { X.warned.pl = g.time; g.ui?.toast?.(t(LN.plates), 2400); }
  // the tide locks' current: across the room, it drags her west while the locks are shut
  const C = R.props.current, mi = run.d.route.findIndex((r) => r.kind === 'mechanic');
  if (C && me && mi >= 0 && !run.done[mi] && H.pos.z < C.z0 && H.pos.z > C.z1 && H.pos.x > C.x0 && H.pos.x < C.x1) H.moveBy?.(-C.v * dt, 0);
  // the camera: a step back in the arena while the fight is on (they are huge); a short look at it when a phase turns
  const fight = !!(B && B.engaged && !B.dead && B.dyingT < 0) && !!R.props.arena && Math.hypot(H.pos.x - R.props.arena.x, H.pos.z - R.props.arena.z) < R.props.arena.r + 4;
  X.wide += ((fight ? 1.35 : 1) - X.wide) * Math.min(1, dt * 1.5);
  if (g.world.realm === R) g.camWide = Math.max(g.camWide || 1, X.wide);
  if (X.cine) {
    X.cine.t += dt;
    const e = X.cine.e, k = X.cine.t;
    if (k < 2.2 && e && !e.dead && (!g.cam.focus || g.cam.focus === X.cine.f)) { X.cine.f ||= { x: 0, y: 0, z: 0, k: 1.5, pitch: .32 }; Object.assign(X.cine.f, { x: e.pos.x, y: (e.T?.height || 10) * .45, z: e.pos.z }); g.cam.focus = X.cine.f; }
    else { if (g.cam.focus === X.cine.f) g.cam.focus = null; X.cine = null; }
  }
  // the weak points as progress reveals them: a word once each (Ouranos)
  if (B && !B.dead && B.B?.weak && B.engaged) {
    const wo = B.anim.wo || 0, ids = Object.keys(B.B.weak);
    ids.forEach((id, i) => { const key = id.startsWith('hand') ? 'hands' : id; if ((wo & (1 << i)) && LN.weak[key] && !X.warned['w' + key]) { X.warned['w' + key] = 1; g.ui?.toast?.(t(LN.weak[key]), 3200); } });
  }
}

// ------------------------------------------------------------------ the moments
function fx(run, kind, e, extra) {
  const g = run.g, TH = run.d.theme, X = xsOf(run), star = TH.style === 'starfall', boss = e && e === run.boss;
  const at = (y = 1) => new THREE.Vector3(e.pos.x, y, e.pos.z);
  const cols = star ? ['#ffffff', '#c8b0ff', '#ffe8a0'] : ['#ffffff', '#9af0e0', '#3a8a7a'];
  switch (kind) {
    case 'emerge':
      g.shake?.(.6); g.fx?.spawn?.(at(.5), 46, { colors: cols, speed: star ? 9 : 8, life: 1.2, gravity: star ? -1 : 6, spread: 3.5 });
      if (boss) X.cine = { t: 0, e, f: X.cine?.f };
      return true;
    case 'die':
      g.flash?.(.4, star ? '#e8d8ff' : '#bff8f0'); g.fx?.spawn?.(at(4), 70, { colors: cols, speed: 10, life: 1.6, gravity: star ? -2 : 4, spread: 5 });
      if (boss) X.cine = { t: 0, e, f: X.cine?.f };
      return true;
    case 'break': {
      g.fx?.spawn?.(at((e.T?.height || 8) * .6), 36, { colors: ['#ffffff', TH.glow || TH.light, '#ffd080'], speed: 9, life: .9, gravity: 5, spread: 2 });
      g.flash?.(.18, '#ffffff');
      const line = LN.broke[extra]; g.ui?.toast?.(t(line || run.d.dx?.exposed || LN.broke.lure), 2600);
      return true;
    }
    case 'phase':
      if (!boss) return true;
      g.flash?.(.3, star ? '#c8b0ff' : '#9af0e0'); g.shake?.(.7);
      g.fx?.spawn?.(at((e.T?.height || 10) * .5), 60, { colors: cols, speed: 7, life: 1.4, gravity: star ? -1.5 : 2, spread: 6 });
      X.cine = { t: 0, e, f: X.cine?.f };
      return true;
    case 'meteor': case 'implode': case 'crush': case 'shock':
      return true; // (the shape's own word draws it on every page)
    case 'wind': return true;
    case 'thrust': case 'sweep': case 'quake': case 'wave': case 'hand': case 'beam': case 'shatter': case 'gaze': case 'flood': case 'pull': case 'well': case 'roots': case 'ring':
      if (kind === 'flood' || kind === 'wave') g.fx?.spawn?.(at(.6), 30, { colors: ['#ffffff', '#9af0e0'], speed: 7, life: 1, gravity: 6, spread: 4 });
      return true;
    default: return false;
  }
}

function objective(run, r) {
  const W = run.winches;
  if (r.kind === 'mechanic' && W instanceof Orrery && !W.open) { const h = W.hint(); if (h) return `${W.turned}/${W.n} · ${fill(t(LN.hint), { i: h.i + 1, n: h.need })}`; }
  return null;
}

function cleanup(run) {
  const g = run.g, X = run.xs; if (!X) return;
  for (const Rg of X.rings) Rg.m.removeFromParent(); for (const b of X.beams) b.m.removeFromParent();
  for (const o of X.own) o.dispose?.();
  if (X.cine?.f && g.cam?.focus === X.cine.f) g.cam.focus = null;
  g.camWide = 1;
  run.xs = null;
}

// ------------------------------------------------------------------ the lobbies
// Helike: a sunken column stump and an archaeologist's camp by the lake (Kastoria); the Abyss: a cracked standing stone with a
// shard of sky hanging over it (Chios). Local -z is the way in, +z the gathering circle (lobby.js).
function lobbyHelike(grp, L0) {
  const TH = L0.d.theme;
  for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.4, r = 4.6; tcyl(grp, .5, .55, 1.6 + (i % 3) * 1.4, i % 2 ? '#d8d0c0' : '#c8c0b0', Math.sin(a) * r, .8 + (i % 3) * .7, -6 + Math.cos(a) * r * .4, 10); }
  box(grp, 4.2, .5, 1.2, '#b8b0a0', 0, 3.6, -6.2); // (a broken lintel over the way down)
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.8, 24), new THREE.MeshBasicMaterial({ color: TH.water || '#2a8a8a', transparent: true, opacity: .7, depthWrite: false }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, .06, -6); water.userData.fx = true; grp.add(water);
  box(grp, 1.6, .7, 1, '#7a5a3a', -3.6, .35, -2.4); box(grp, 1.2, .12, .8, '#e8e0c8', -3.6, .76, -2.4); // (a crate and her drawings)
  for (let i = 0; i < 3; i++) ball(grp, .35, ['#d8c890', '#a8d8c8', '#c8a888'][i], 3.2 + i * .5, .3, -2.2 + (i % 2) * .4, 6); // (amphorae and shells)
  return [water.geometry, water.material];
}
function lobbyStarfall(grp, L0) {
  const TH = L0.d.theme;
  box(grp, 1.6, 5.2, 1.2, '#3a2a5a', -1.6, 2.6, -6).rotation.z = .12; box(grp, 1.4, 4.4, 1.1, '#3a2a5a', 1.7, 2.2, -6).rotation.z = -.1;
  box(grp, 2.4, 3.2, .3, '#08040f', 0, 1.6, -6.2);
  const geo = new THREE.OctahedronGeometry(.9, 0), mat = new THREE.MeshBasicMaterial({ color: TH.star || '#e8d8ff' });
  const shard = new THREE.Mesh(geo, mat); shard.position.set(0, 6, -6); shard.userData.fx = true; shard.userData.spin = 1; grp.add(shard);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cone(grp, .25, .9 + (i % 3) * .4, '#4a3a7a', Math.sin(a) * 5.5, .4, -6 + Math.cos(a) * 2.2, 5); }
  return [geo, mat];
}
function lobby(grp, L0) { return L0.d.id === 'starfall' ? lobbyStarfall(grp, L0) : lobbyHelike(grp, L0); }
function lobbyTick(L0, dt) { L0.props?.grp?.traverse?.((o) => { if (o.userData.spin) { o.rotation.y += dt * .8; o.position.y = 6 + Math.sin((performance.now() / 1000) * 1.3) * .3; } }); }

const base = { register, buildRealm: buildDeepRealm, landed, update, fx, objective, cleanup, lobby, lobbyTick };
function mechanic(mech, spots, run) { if (mech.kind === 'orrery') return new Orrery(mech, spots, seedOf(run.id)); return new Valves(mech, spots); }
export const HELIKE = { ...base, mechanic, npc: () => makeScholar(4, 'macedonia') };
export const STARFALL = { ...base, mechanic, npc: () => makeTemplePriest(7, '#a070ff') };
