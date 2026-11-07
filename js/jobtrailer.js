// BETA ONLINE: a master's trailer on Prote (Roy 07.11: "I really want to see short videos like the game's TRAILER. Simply, after
// talking with each MASTER, it shows a trailer of only his profession; not all the skills, pick 2-3 from each job and show
// everything against monsters / bosses"; and: "the explanation video must also show how many STATS are needed to do the
// profession"). Not a video file: a real-time cinematic inside the game, made the way the launcher's trailer was
// (tools/site/cine.js: a scripted director, slow camera moves, letterbox bars, slow motion on the hit, a title card), from the
// game's own pieces, so it ships in the content bundle and looks like the world she stands in:
//   the stage   a clear patch of ground a few dozen metres from her (findStage), on the island itself: nothing streams in, nothing
//               pops; she stays exactly where she is (g.cutscene, her body hidden while the camera is away) and comes back to it
//   the hero    a figure with HER OWN BODY (g.heroRig / makeHero) holding one of the job's finest weapons, playing the skills'
//               own poses (models.js animateRig), with the game's skill light (online/remotefx.js: what other players' casts
//               look like) and the hand-drawn 2D layer (fx2d.js). Nothing is learnt, spent or cast for real.
//   the foes    real monsters (entities.js Enemy / giants.js, built here and never put in g.enemies: no EXP, no loot, no sync, no
//               authority), chasing a stand-in of her; their blows never land. The hero's hits are scripted (Enemy.damage with
//               the game's own hit effects, flinches, knock-back, numbers, sounds); a monster dies only when the script says so,
//               and falls like the trailer's (a topple, a bounce, dust, then it sinks)
//   the camera  g.cam in manual mode, eased keyframes (jobtrailer_data.js cam), an anchor between her and the fight on a damped
//               spring, a kick on the heavy blows; FOV its own; the follow camera comes back exactly as it was
//   the frame   letterbox bars, the title card (the job's name in he/en/es, the way's line), the requirements card at the end
//               (the primary stat, the first oath's level, each tier's level and stat: read from online/balance.js at run
//               time, so it never goes stale), "Esc / tap to skip"
// Esc, a click or a tap skips. Resolves when it is over: { job, secs, skipped, kills, card }. g.jobTrailer while it plays (tests).
import * as THREE from './three.module.min.js';
import { animateRig, equipWeapon, stowWeapons } from './models.js';
import { SKILLS, WEAPONS, makeWeapon, forgedWeapon } from './weapons.js';
import { Enemy, ETYPES } from './entities.js';
import { audio } from './audio.js';
import { t } from './i18n.js';
import { L } from './text.js';
import { makeHero } from './online/heroes.js';
import { createRemoteFx, RFX, shapeOf } from './online/remotefx.js';
import { JOB_STATS, TIER_LEVEL, ADVANCE_PRIMARY } from './online/balance.js';
import { JOB_NAME } from './online/jobs.js';
import { STAT_TEXT } from './online/statswin.js';
import { SCRIPTS, TITLE, TRAILER_SEC } from './jobtrailer_data.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };
// where in a pose the blow lands (fx2d.js REL), as a share of the skill's length
const HIT_AT = { sweep: .62, smash: .62, slam: .6, whirl: .3, flurry: .3, dash: .35, charge: .4, throw: .62, fireball: .6, bowshot: .6, cast: .6, gaze: .45, ult: .68, rise: .6, fate: .6, fog: .5, heal: .6, thunder: .6, quake: .62, wave: .6, aegis: .5, summon: .6, prophecy: .6 };
export const JT = { sec: TRAILER_SEC, level: 45, foeLevel: 42, basicDur: .5, pack: .38, boss: .22, lb: .11, melee: { warrior: true, rogue: true }, fade: .7, camK: 1,
  // Roy 07.11 (the look): the trailer's own light and grade: the golden hour, a warm grade and a vignette over the frame only,
  // the foliage cleared round the stage while it plays, the skill light brightened (rings, a lamp, a flash at the blow)
  hour: 18.3, clear: 46, keep: 30, keepEvery: 7, grade: true };
export const TX = {
  skip: L('Esc / לחיצה: דילוג', 'Esc / tap: skip', 'Esc / toque: saltar'),
  head: L('מה הדרך דורשת', 'What the path asks', 'Lo que pide el camino'),
  primary: L('סטאט ראשי', 'Primary stat', 'Atributo principal'), secondary: L('סטאט משני (לנשקי המקצוע)', 'Secondary stat (the job\'s weapons)', 'Atributo secundario (las armas del oficio)'),
  first: (lv) => L(`השבועה הראשונה: מרמה ${lv}, בלי דרישת סטאט`, `The first oath: from level ${lv}, no stat needed`, `El primer juramento: desde el nivel ${lv}, sin requisito de atributo`),
  firstStat: (lv, ab, n) => L(`השבועה הראשונה: מרמה ${lv}, ${ab} ${n}`, `The first oath: from level ${lv}, ${ab} ${n}`, `El primer juramento: desde el nivel ${lv}, ${ab} ${n}`),
  tier: (k, lv, ab, n) => L(`דרגה ${k}: רמה ${lv} · ${ab} ${n}`, `Tier ${k}: level ${lv} · ${ab} ${n}`, `Grado ${k}: nivel ${lv} · ${ab} ${n}`),
  tierNo: (k, lv) => L(`דרגה ${k}: רמה ${lv}`, `Tier ${k}: level ${lv}`, `Grado ${k}: nivel ${lv}`),
  path: L('בדרגה 2 בוחרים נתיב: הקטה (התקפה) או אסקלפיוס (ריפוי)', 'At tier 2 you choose a path: Hecate (attack) or Asclepius (healing)', 'En el grado 2 eliges un camino: Hécate (ataque) o Asclepio (curación)'),
};

let RF = null, styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'jt-css';
  // the layout is the same in every language (Roy: never mirrored); only the lines of text run in their own direction
  s.textContent = `
#jt { position: fixed; inset: 0; z-index: 70; direction: ltr; cursor: pointer; font: 500 14px/1.35 var(--font-body, sans-serif); color: #f3ead2; overflow: hidden; }
#jt .bar { position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .9s cubic-bezier(.4, 0, .2, 1); }
#jt .bar.top { top: 0; } #jt .bar.bot { bottom: 0; }
#jt.on .bar { height: ${Math.round(JT.lb * 100)}vh; }
#jt .tone, #jt .warm, #jt .vig, #jt .flash, #jt .pulse { position: absolute; inset: 0; pointer-events: none; }
#jt .tone { backdrop-filter: contrast(1.14) saturate(1.28) brightness(.97); -webkit-backdrop-filter: contrast(1.14) saturate(1.28) brightness(.97); }
#jt .warm { background: linear-gradient(180deg, rgba(255, 190, 110, .10) 0%, rgba(255, 130, 50, .06) 45%, rgba(120, 40, 10, .30) 100%); mix-blend-mode: soft-light; }
#jt .vig { background: radial-gradient(ellipse 78% 74% at 50% 52%, rgba(0, 0, 0, 0) 52%, rgba(24, 6, 0, .34) 82%, rgba(12, 2, 0, .72) 100%); }
#jt .flash { opacity: 0; mix-blend-mode: screen; background: radial-gradient(circle at var(--fx, 50%) var(--fy, 55%), rgba(var(--fc, 255, 236, 190), .95) 0%, rgba(var(--fc, 255, 236, 190), .5) 16%, rgba(var(--fc, 255, 236, 190), 0) 52%); }
#jt .fade { position: absolute; inset: 0; background: #000; opacity: 1; pointer-events: none; }
#jt .card { position: absolute; left: 50%; transform: translateX(-50%); text-align: center; opacity: 0; transition: opacity .7s ease; pointer-events: none; text-shadow: 0 2px 0 #150c11, 0 0 18px rgba(0,0,0,.8); }
#jt .card.show { opacity: 1; }
#jt .title { top: 15%; width: min(92vw, 900px); }
#jt .title h1 { margin: 0; font: 700 clamp(34px, 7.5vw, 76px)/1.05 var(--font-title, serif); color: #f6d67a; letter-spacing: .02em; }
#jt .title p { margin: 8px 0 0; font: 600 clamp(15px, 2.4vw, 24px)/1.3 var(--font-title, serif); color: #e8dcc0; }
#jt .stats { top: 50%; transform: translate(-50%, -50%); width: min(92vw, 640px); padding: 16px 22px; border-radius: 14px;
  background: rgba(20, 14, 24, .94); box-shadow: 0 0 0 2px #150c11, 0 0 0 4px rgba(226, 173, 72, .55), 0 10px 30px rgba(0,0,0,.55); }
#jt .stats h2 { margin: 0 0 4px; font: 700 clamp(20px, 3.4vw, 32px)/1.15 var(--font-title, serif); color: #f6d67a; }
#jt .stats .who { margin: 0 0 10px; color: #c8bb98; font-size: clamp(13px, 1.9vw, 17px); }
#jt .stats .row { display: flex; justify-content: space-between; gap: 12px; padding: 5px 2px; border-top: 1px solid rgba(226, 173, 72, .22); font-size: clamp(13px, 2vw, 18px); }
#jt .stats .row b { color: #f6d67a; font-weight: 700; white-space: nowrap; }
#jt .stats .row.main { border-top: 0; font-weight: 700; }
#jt .stats .note { margin: 10px 0 0; color: #c8bb98; font-size: clamp(12px, 1.7vw, 15px); }
#jt .skip { position: absolute; right: 18px; bottom: calc(${Math.round(JT.lb * 100)}vh + 10px); color: rgba(243, 234, 210, .7); font-size: 12px; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { #jt .bar, #jt .card { transition: none; } }
`;
  document.head.appendChild(s);
  const h = document.createElement('style'); h.id = 'jt-hide';
  h.textContent = `#ui > :not(#floats), #nametags, #rt-over, .bossbar, #hercules-badge, #floats .ft.exp, #floats .ft.lvl, #floats .ft.miss, #floats .ft.heal { display: none !important; }`;
  document.head.appendChild(h); h.disabled = true;
}
const hideHud = (on) => { const h = document.getElementById('jt-hide'); if (h) h.disabled = !on; };

// ---------------------------------------------------------------- the requirements card: from the game's own numbers
export function statsOf(job) {
  const J = JOB_STATS[job] || JOB_STATS.mage, P = STAT_TEXT[J.primary], S2 = STAT_TEXT[J.secondary];
  const rows = [];
  for (let k = 2; k <= 5; k++) rows.push({ tier: k, level: TIER_LEVEL[k], stat: J.primary, ab: P.ab, need: ADVANCE_PRIMARY[k] });
  return { job, primary: J.primary, primaryAb: P.ab, primaryName: P.name, secondary: J.secondary, secondaryAb: S2.ab, secondaryName: S2.name, firstLevel: TIER_LEVEL[1], firstNeed: ADVANCE_PRIMARY[1], rows, path: job === 'mage' };
}
function statsHtml(job, name) {
  const C = statsOf(job);
  const line = (he, en, es) => `<div class="row" dir="auto"><span>${esc(t(L(he, en, es)))}</span></div>`;
  let h = `<h2 dir="auto">${esc(t(TX.head))}</h2><p class="who" dir="auto">${esc(name)}</p>`;
  h += `<div class="row main" dir="auto"><span>${esc(t(TX.primary))}</span><b dir="ltr">${esc(t(C.primaryName))} (${C.primaryAb})</b></div>`;
  const F = C.firstNeed > 0 ? TX.firstStat(C.firstLevel, C.primaryAb, C.firstNeed) : TX.first(C.firstLevel);
  h += line(F.he, F.en, F.es);
  for (const r of C.rows) { const T2 = TX.tierNo(r.tier, r.level); h += `<div class="row" dir="auto"><span>${esc(t(T2))}</span><b dir="ltr">${r.need > 0 ? `${r.ab} ${r.need}` : ''}</b></div>`; }
  h += `<div class="row" dir="auto"><span>${esc(t(TX.secondary))}</span><b dir="ltr">${esc(t(C.secondaryName))} (${C.secondaryAb})</b></div>`;
  if (C.path) h += `<p class="note" dir="auto">${esc(t(TX.path))}</p>`;
  return h;
}

// ---------------------------------------------------------------- the stage: clear ground near her
// a patch 9 m round with nothing solid (a trunk, a rock, a wall), no water, little slope; the pack's and the boss's way in dry
function findStage(g, from, S) {
  const W = g.world, C = W.collide;
  const far = Math.max(...(S.foes || []).map((f) => f.d), S.boss?.d || 0) + 2;
  const wet = (x, z, lim) => (W.depthAt?.(x, z) ?? 0) > lim || (W.inBounds && !W.inBounds(x, z));
  const ok = (x, z, fwd, patch, slope, open) => {
    const h0 = W.ground(x, z); if (wet(x, z, .05) || g.townAt?.(x, z, 6)) return false; // (never among a town's houses)
    // (the look: no town's walls or roofs in the backdrop either, within 52 m all round, while a place without exists)
    if (open && g.townAt) for (const r of [22, 36, 52]) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (g.townAt(x + Math.sin(a) * r, z + Math.cos(a) * r, 4)) return false; }
    if (open && C?.blocked) { let nb = 0; for (const r of [14, 22, 32, 44]) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + r; if (C.blocked(x + Math.sin(a) * r, z + Math.cos(a) * r, 1.4)) nb++; } if (nb > 7) return false; } // (walls and houses, not a tree or two)
    for (let gx = -patch; gx <= patch; gx += 3) for (let gz = -patch; gz <= patch; gz += 3) {
      if (gx * gx + gz * gz > patch * patch) continue;
      const px = x + gx, pz = z + gz;
      if (C?.blocked?.(px, pz, .6) || wet(px, pz, .05) || Math.abs(W.ground(px, pz) - h0) > slope) return false;
    }
    for (let d = 10; d <= far; d += 4) { const px = x + Math.sin(fwd) * d, pz = z + Math.cos(fwd) * d; if (wet(px, pz, .3) || Math.abs(W.ground(px, pz) - h0) > 9 || g.townAt?.(px, pz, 0)) return false; }
    // the camera's line to her, and to the fight's middle, clear of trunks and walls at every keyframe
    if (g.camPathHit) {
      const her = new THREE.Vector3(x, h0 + 1.2, z), mid = new THREE.Vector3(x + Math.sin(fwd) * 7, W.ground(x + Math.sin(fwd) * 7, z + Math.cos(fwd) * 7) + 1.5, z + Math.cos(fwd) * 7);
      for (const [, K] of S.cam || []) {
        const ca = fwd + K.a, cx = x + Math.sin(ca) * K.d, cz = z + Math.cos(ca) * K.d, cp = new THREE.Vector3(cx, Math.max(W.ground(cx, cz) + 1, h0 + K.h), cz);
        if (g.camPathHit(cp, her) || g.camPathHit(cp, mid)) return false;
      }
    }
    return true;
  };
  // the best patch first (9 m clear, nearly flat), then a smaller, steeper one; 16 bearings at each distance
  for (const [patch, slope, open] of [[9, 2.6, true], [6, 3.4, true], [9, 2.6, false], [6, 3.4, false], [4, 4.5, false]]) for (const r of open ? [24, 30, 36, 42, 50, 58, 68, 80, 95, 110] : [24, 30, 36, 42, 50, 58, 68, 80]) for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU + r * .07, x = from.x + Math.sin(a) * r, z = from.z + Math.cos(a) * r;
    if (ok(x, z, a, patch, slope, open)) return { x, z, fwd: a, r };
  }
  const a = Math.random() * TAU; return { x: from.x + Math.sin(a) * 26, z: from.z + Math.cos(a) * 26, fwd: a, r: 26, blind: true };
}
function pickWeapon(g, list) {
  for (const id of list || []) {
    const W = WEAPONS[id] || (() => { try { return forgedWeapon(id); } catch { return null; } })();
    if (W) return { id, W };
  }
  return { id: 'village_spear', W: WEAPONS.village_spear };
}

// ---------------------------------------------------------------- the look: the stage's foliage, the light, the rings
// the foliage within JT.keep of the stage is sunk out of sight while the trailer plays (the chunks' instance matrices, put back exactly on
// close: no world data is touched), then a few far trees are left for the horizon up to JT.clear; the meadow layer (grass round her) is
// hidden. Chunks that stream in meanwhile are swept too.
const SOLID = /^(rock|ledge|driftwood|fx|crowd|folk|boulder|ruin|column|pillar|stone|wall|house|cliff|ship|boat|sign|lamp|torch|banner|flag)/;
const SMALL = /^(tuft|flower|flowerbed|fruit|bush|sapling|agave|pricklypear|fern|reed|dead)/;
function clearFoliage(g, cx, cz) {
  const sunk = [], seen = new WeakSet(), grp = g.scene.getObjectByName('meadow'), gv = grp?.visible;
  const K2 = JT.keep * JT.keep, C2 = JT.clear * JT.clear;
  const sweep = () => {
    if (grp) grp.visible = false;
    g.scene.traverse((o) => {
      const k = o.userData?.kind; if (!o.isInstancedMesh || !k || /^meadow-/.test(k) || SOLID.test(k) || seen.has(o)) return;
      seen.add(o);
      const a = o.instanceMatrix.array, n = Math.min(o.count, Math.floor(a.length / 16)), small = SMALL.test(k), saved = [];
      for (let i = 0; i < n; i++) {
        const dx = a[i * 16 + 12] - cx, dz = a[i * 16 + 14] - cz, d2 = dx * dx + dz * dz;
        if (d2 > C2 || (d2 > K2 && !small && i % JT.keepEvery === 0)) continue;
        if (small && d2 > C2 * .6) continue;
        saved.push(i, a[i * 16 + 13]); a[i * 16 + 13] -= 600;
      }
      if (saved.length) { o.instanceMatrix.needsUpdate = true; sunk.push({ o, a, saved }); }
    });
  };
  sweep();
  return { sweep, restore() { for (const { o, a, saved } of sunk) { for (let j = 0; j < saved.length; j += 2) a[saved[j] * 16 + 13] = saved[j + 1]; o.instanceMatrix.needsUpdate = true; } sunk.length = 0; if (grp) grp.visible = gv !== false; } };
}
const rgbOf = (c) => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})/i.exec(String(c || '')); if (!m) return '255, 226, 160'; let h = m[1]; if (h.length === 3) h = h.replace(/./g, '$&$&'); return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4), 16)}`; };

// ---------------------------------------------------------------- the trailer
export function playJobTrailer(g, job, o = {}) {
  if (g.jobTrailer) return g.jobTrailer.done;
  const S = SCRIPTS[job] || SCRIPTS.mage; job = SCRIPTS[job] ? job : 'mage';
  addStyle();
  RF ||= createRemoteFx(g, null, null);
  const W = g.world, p = g.player;
  const stage = o.at ? { ...o.at, fwd: o.at.fwd ?? 0, r: 0 } : findStage(g, p.pos, S);
  const fwd = stage.fwd, hy0 = W.ground(stage.x, stage.z);
  const body = g.onlineChar?.body === 'm' ? 'm' : 'f', name = t(JOB_NAME[job]?.[body] || JOB_NAME[job]?.f || { en: job });

  // ---- the hero: her own body, the job's weapon
  let rig; try { rig = g.heroRig?.() || makeHero(g.onlineChar?.appearance || {}, { weapon: false }); } catch { rig = makeHero({}, { weapon: false }); }
  const wp = pickWeapon(g, S.weapon);
  try { stowWeapons(rig, false); equipWeapon(rig, makeWeapon(wp.id), wp.W.style || 'blade'); rig.style = wp.W.style || 'blade'; } catch (e) { console.warn('[jobtrailer] weapon', e); }
  const H = { pos: new THREE.Vector3(stage.x, hy0, stage.z), facing: fwd, hop: 0, A: { moving: false, speed: 1, run: false, calm: false, roll: -1, attackT: -1, combo: 0, stagger: 0, flinch: 0, style: rig.style, skill: null } };
  const actor = { x: H.pos.x, y: H.pos.y, z: H.pos.z, ry: H.facing, shown: true, weapon: wp.id };
  rig.root.position.copy(H.pos); rig.root.rotation.y = H.facing; g.scene.add(rig.root);
  const ranged = !JT.melee[job];

  // ---- the world holds still round her
  const prev = { cut: g.cutscene, camMode: g.cam.mode, camK: g.cam.k, camLocked: g.cam.locked, camFocus: g.cam.focus, fov: g.R.camera.fov, shake: g.shake, floatAt: g.floatAt, rfxRange: RFX.range, rfxNear: RFX.near, rfx: { ...RFX }, skyHour: W.sky?.hour, skyFrozen: W.sky?.frozen, wx: g.weather ? { force: g.weather.force, want: g.weather.want, k: g.weather.k } : null, rigVis: p.rig?.root?.visible, camWide: g.camWide };
  g.cutscene = true; if (p.rig?.root) p.rig.root.visible = false;
  RFX.range = 120; RFX.near = 200; // (the light is drawn for a cast this far from her, on or off the screen's middle)
  Object.assign(RFX, { perSecond: 60, perPlayerGap: 0, soundsPerSecond: 10, ring: 30, arc: 14, orb: 30, bar: 24, pillar: 14, maxPieces: 150 }); // (the skill light, in full)
  // the golden hour: the low sun, long shadows and the warm sky while it plays (put back on close; the world clock catches up by itself)
  if (W.sky) { W.sky.hour = JT.hour; W.sky.frozen = true; }
  if (g.weather) { g.weather.force = false; g.weather.want = 0; g.weather.k = 0; } // (dry: the rain would grey the golden hour; it comes back as it was)
  const cleared = clearFoliage(g, stage.x + Math.sin(fwd) * 6, stage.z + Math.cos(fwd) * 6);
  const marks = []; for (const ob of g.scene.children) if (ob.userData?.mark && ob.visible) { ob.visible = false; marks.push(ob); }
  const kick = { v: 0, t: 0 };
  g.shake = (s) => { kick.v = Math.max(kick.v, Math.min(.6, s)); };
  g.floatAt = (pos, text, kind, h, oo) => (typeof text === 'number' && (kind === 'dmg' || kind === 'crit') ? prev.floatAt(pos, text, kind, h, oo) : undefined);
  hideHud(true);

  // ---- the frame
  const el = document.createElement('div'); el.id = 'jt'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', name);
  el.innerHTML = `${JT.grade ? '<div class="tone"></div><div class="pulse"></div><div class="warm"></div><div class="vig"></div><div class="flash"></div>' : ''}<div class="fade"></div><div class="bar top"></div><div class="bar bot"></div>
    <div class="card title"><h1 dir="auto">${esc(name)}</h1><p dir="auto">${esc(t(TITLE[job]?.sub || { en: '' }))}</p></div>
    <div class="card stats" aria-live="polite">${statsHtml(job, name)}</div>
    <div class="skip" dir="auto">${esc(t(TX.skip))}</div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const fadeEl = el.querySelector('.fade'), titleEl = el.querySelector('.title'), statsEl = el.querySelector('.stats');
  const flashEl = el.querySelector('.flash'), pulseEl = el.querySelector('.pulse');

  // ---- the light of a blow: ground rings, a lamp that throws the colour on the ground and the bodies, a flash and a brightness pulse
  // at the point on the screen, sparks. Only a look: the skills themselves (js/online/remotefx.js, fx2d.js) are as they are.
  const rings = [], lamp = new THREE.PointLight('#ffe0a0', 0, 34, 1.2); lamp.castShadow = false; g.scene.add(lamp);
  const ringGeo = new THREE.RingGeometry(.8, 1, 64); ringGeo.rotateX(-Math.PI / 2);
  const glow = { a: 0, pulse: 0, lamp: 0, x: .5, y: .55 };
  const ringAt = (x, z, color, r0, r1, life, op = .9, delay = 0) => {
    let r = rings.find((q) => !q.on);
    if (!r) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.visible = false; m.frustumCulled = false; m.renderOrder = 6; g.scene.add(m); rings.push(r = { m, on: false }); }
    r.on = true; r.t = -delay; r.life = life; r.r0 = r0; r.r1 = r1; r.op = op; r.m.material.color.set(color); r.m.position.set(x, W.ground(x, z) + .18, z); r.m.visible = false;
  };
  const ringStep = (dt) => {
    for (const r of rings) {
      if (!r.on) continue; r.t += dt; if (r.t < 0) continue;
      const u = r.t / r.life; if (u >= 1) { r.on = false; r.m.visible = false; continue; }
      const e = 1 - (1 - u) * (1 - u) * (1 - u); r.m.visible = true; r.m.scale.setScalar(lerp(r.r0, r.r1, e)); r.m.material.opacity = r.op * Math.pow(1 - u, 1.4);
    }
  };
  const screenOf = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(g.R.camera); return { x: (v.x * .5 + .5) * 100, y: (1 - (v.y * .5 + .5)) * 100, in: v.z < 1 }; };
  const impact = (pos, color, power = 1, o = {}) => {
    const gy = W.ground(pos.x, pos.z), col = color || '#ffe2a0';
    ringAt(pos.x, pos.z, col, .5 * power, 2.4 + 2.6 * power, .5 + .25 * power, .95);
    if (power >= .8) { ringAt(pos.x, pos.z, '#ffffff', .3, 1.6 + 2 * power, .34, .85, .04); ringAt(pos.x, pos.z, col, .8, 4.5 + 4.5 * power, .8, .55, .12); }
    try { g.fx.spawn(new THREE.Vector3(pos.x, gy + .6, pos.z), Math.round(8 + 18 * power), { colors: [col, '#ffffff', '#ffd070'], speed: 3 + 3.5 * power, life: .6, gravity: 3, spread: .9, size: .13 }); } catch { /* */ }
    if (power >= .5) { glow.lamp = Math.max(glow.lamp, power); lamp.color.set(col); lamp.position.set(pos.x, gy + 2.2, pos.z); }
    const sp = screenOf(pos.x, gy + 1.2, pos.z);
    if (sp.in && !o.quiet) { glow.a = Math.max(glow.a, Math.min(.95, .3 + .32 * power)); glow.x = sp.x; glow.y = sp.y; flashEl.style.setProperty('--fc', rgbOf(col)); }
    glow.pulse = Math.max(glow.pulse, Math.min(.7, .16 * power));
  };
  const glowStep = (dt) => {
    glow.a = Math.max(0, glow.a - dt * 2.6); glow.pulse = Math.max(0, glow.pulse - dt * 2.2); glow.lamp = Math.max(0, glow.lamp - dt * 2.4);
    lamp.intensity = glow.lamp * 30;
    if (JT.grade) {
      flashEl.style.opacity = glow.a > .01 ? String(glow.a) : '0'; flashEl.style.setProperty('--fx', glow.x + '%'); flashEl.style.setProperty('--fy', glow.y + '%');
      pulseEl.style.backdropFilter = pulseEl.style.webkitBackdropFilter = glow.pulse > .01 ? `brightness(${(1 + glow.pulse * 1.3).toFixed(3)}) contrast(${(1 + glow.pulse * .5).toFixed(3)})` : 'none';
    }
  };

  // ---- the foes: real monsters of the game, never in g.enemies
  const foes = [], falls = [];
  const standin = { pos: H.pos, radius: .45, dead: false };
  const make = (type, a, d, boss) => {
    if (!ETYPES[type]) { console.warn('[jobtrailer] no such monster', type); return null; }
    const ang = fwd + a, x = H.pos.x + Math.sin(ang) * d, z = H.pos.z + Math.cos(ang) * d;
    let e;
    try { const Cl = g.enemyClass?.[type] || Enemy; e = new Cl(g, type, x, z, { level: JT.foeLevel, spawnFx: false, facing: ang + Math.PI, noNight: true }); }
    catch (err) { console.warn('[jobtrailer] spawn', type, err); return null; }
    e._jt = true; e._rewarded = true; e.noExp = true; // (nothing is earned: main.js onEnemyKilled rewards once per death, and this one is marked rewarded)
     e.isBoss = !!(boss || e.boss || e.T?.boss);
    e.target = () => standin; e.townShut = () => false; e.state = 'chase'; e.facing = ang + Math.PI; e.aggro = 400;
    e.bar.visible = false; e.updateBar = () => { e.bar.visible = false; };
    // the giants (giants.js) walk the roamers' routes (roamers.js patrol wants its manager) and the bulls engage her by the player's
    // place: here they are plain monsters that come at the stand-in
    if (Object.getPrototypeOf(e) !== Enemy.prototype) { e.update = (dt) => Enemy.prototype.update.call(e, dt); e.damage = (...a) => Enemy.prototype.damage.call(e, ...a); e.engage = () => {}; e.disengage = () => {}; }
    const die = () => {
      if (e.dead) return; e.dead = true; kills++;
      try { e.clearTele?.(); if (e.feat) e.endFeat?.(); if (e.mabS) g.mdb?.abilityEnd?.(e, true); } catch { /* */ }
      g.fx.spawn(new THREE.Vector3(e.pos.x, e.pos.y + .9, e.pos.z), e.isBoss ? 40 : 22, { colors: [e.T.color, '#2a2440', '#9fe8ff'], speed: 5, life: .9, gravity: -2, spread: e.isBoss ? 2 : 1, size: .07 });
      try { if (g.sound && !e._noVoice) g.sound.enemyDie(e); } catch { /* */ }
      e.bar.removeFromParent(); fallOf(e);
      if (e.isBoss) { kick.v = Math.max(kick.v, .5); sfx('boss_roar', { vol: .6 }); impact(e.pos, '#ffd890', 2); }
    };
    e.die = die; e.remove = () => {}; // (the fall takes the body away)
    foes.push(e); return e;
  };
  for (const f of S.foes || []) make(f.type, f.a, f.d, false);
  const live = () => foes.filter((e) => !e.dead);
  const nearest = (prefDoom = true) => { let b = null, bd = 1e9; for (const e of live()) { const d = flat(e.pos, H.pos) - (prefDoom && e._doom ? 3 : 0) - (e.isBoss ? 2 : 0); if (d < bd) { bd = d; b = e; } } return b; };
  const boss = () => foes.find((e) => e.isBoss) || null;
  let kills = 0;

  // the fallen: laid down (a topple away from her blow), a bounce, a moment still, then into the ground in a puff of dust
  function fallOf(e) {
    const root = e.rig?.root; if (!root?.parent) return;
    const pivot = new THREE.Group(); pivot.position.copy(root.position); root.parent.add(pivot); root.position.set(0, 0, 0); pivot.add(root);
    const a = Math.atan2(e.pos.x - H.pos.x, e.pos.z - H.pos.z), dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    falls.push({ pivot, root, axis: new THREE.Vector3().crossVectors(UP, dir).normalize(), dir, t: 0, big: e.isBoss, base: pivot.position.clone(), dust: false, e });
  }
  function fallStep(dt) {
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i]; f.t += dt;
      const T1 = f.big ? .95 : .42, hold = f.big ? 2.4 : .8, sink = f.big ? 1.2 : .55;
      const u = clamp01(f.t / T1), ang = (u * u) * 1.45 - (u >= 1 ? Math.sin(clamp01((f.t - T1) / .22) * Math.PI) * .08 : 0);
      f.pivot.quaternion.setFromAxisAngle(f.axis, ang);
      f.pivot.position.copy(f.base).addScaledVector(f.dir, (f.big ? .8 : 1.4) * ease(f.t / (T1 + .2)));
      if (!f.dust && u >= 1) {
        f.dust = true;
        const at = f.pivot.position.clone().addScaledVector(f.dir, f.big ? 3 : 1); at.y = W.ground(at.x, at.z) + .2;
        g.fx.spawn(at, f.big ? 40 : 14, { colors: ['#d8ccb4', '#b8ab92', '#efe6d4'], speed: f.big ? 6 : 3, life: f.big ? 1.1 : .6, gravity: -.4, size: f.big ? .4 : .18, spread: f.big ? 3 : .9 });
        if (f.big) kick.v = Math.max(kick.v, .5);
      }
      if (f.t > T1 + hold) f.pivot.position.y -= ease((f.t - T1 - hold) / sink) * (f.big ? 4 : 1.6);
      if (f.t > T1 + hold + sink) { f.pivot.removeFromParent(); falls.splice(i, 1); }
    }
  }

  // ---- the hero's hits: the game's own damage path (effects, flinch, knock, number, sound), amounts by the script
  const hitFoe = (e, s, heavy, crit) => {
    if (e.dead) return;
    const amt = e._doom ? e.maxHp * 3 : Math.round(e.maxHp * (e.isBoss ? JT.boss : JT.pack) * (.85 + Math.random() * .3));
    const from = new THREE.Vector3(H.pos.x, H.pos.y + 1, H.pos.z);
    try { e.damage(amt, from, { skill: !!s, heavy, crit, noLevel: true, knock: heavy ? 1.3 : 1, magic: job === 'mage', style: rig.style }); } catch (err) { console.warn('[jobtrailer] hit', err); if (e._doom) e.die(); }
    try { g.fx2d?.hit?.(e, {}); } catch { /* */ }
    impact(e.pos, s ? (act?.s?.color || '#ffe2a0') : '#fff2c8', s ? (act?.s?.ult ? 1.5 : 1) * (e.isBoss ? 1.25 : 1) : heavy ? .55 : .3, { quiet: !s && !heavy });
    if (heavy || crit) kick.v = Math.max(kick.v, crit ? .45 : .25);
  };
  const skillHit = (s, tgt) => {
    const shape = shapeOf(s), R = Math.max(s.radius || s.cat?.radius || 0, shape === 'arc' ? (s.range || s.cat?.range || 2.6) + 1.2 : 3.4), range = s.range || s.cat?.range || 8;
    const heavy = true, crit = !!s.ult;
    if (shape === 'line') { // a lane ahead of her
      const fx = Math.sin(H.facing), fz = Math.cos(H.facing);
      for (const e of live()) { const dx = e.pos.x - H.pos.x, dz = e.pos.z - H.pos.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > -1 && along < range + 2 && side < 2.6 + (e.radius || .5)) hitFoe(e, s, heavy, crit); }
      return;
    }
    const c = (shape === 'proj' || shape === 'burst' || shape === 'bolt') && tgt ? tgt.pos : H.pos;
    for (const e of live()) if (flat(e.pos, c) < R + (e.radius || .5) + (e === tgt ? 2 : 0)) hitFoe(e, s, heavy, crit);
  };

  // ---- the beats
  const beats = (S.beats || []).map(([tm, w, arg]) => ({ t: tm, w, arg, done: false }));
  let T = 0, secs = 0, closed = false, skipped = false, slow = null, act = null, fadeK = 1, ending = null, titleOn = false, cardOn = false, cardAt = -1, titleAt = -1;
  const camKeys = (S.cam || [[0, { a: 2.6, d: 12, h: 4, fov: 34 }]]).slice().sort((a, b) => a[0] - b[0]);
  // a key: a (bearing of the camera from the fight, from the stage's forward: PI = behind her), d (metres to the anchor), h (height over
  // the anchor's ground), fov, f (0 = on her, 1 = on the fight's heart), ly (the look point's height), r (a lean: the look slides sideways)
  const camAt = (tm) => {
    let a = camKeys[0], b = camKeys[camKeys.length - 1];
    for (let i = 0; i < camKeys.length - 1; i++) if (tm >= camKeys[i][0] && tm <= camKeys[i + 1][0]) { a = camKeys[i]; b = camKeys[i + 1]; break; }
    if (tm < camKeys[0][0]) b = a; if (tm > camKeys[camKeys.length - 1][0]) a = b;
    const k = b[0] > a[0] ? ease((tm - a[0]) / (b[0] - a[0])) : 0, A = a[1], B = b[1], m = (n, d0) => lerp(A[n] ?? d0, B[n] ?? d0, k);
    return { a: lerp(A.a, B.a, k), d: lerp(A.d, B.d, k) * JT.camK, h: lerp(A.h, B.h, k) * JT.camK, fov: lerp(A.fov, B.fov, k), f: m('f', .35), ly: m('ly', 0), r: m('r', 0) };
  };
  const startCast = (arg) => {
    const spec = typeof arg === 'string' ? { id: arg } : arg, s = SKILLS[spec.id];
    if (!s) { console.warn('[jobtrailer] no skill', spec.id); return; }
    const dur = Math.max(.45, s.dur || .6), tgt = nearest();
    act = { kind: 'cast', s, id: spec.id, t0: T, dur, hitAt: HIT_AT[s.anim] ?? .6, hits: Math.max(1, s.anim === 'flurry' ? 6 : s.hits || 1), hitN: 0, tgt, move: spec.move || 0, hop: !!spec.hop, behind: !!spec.behind, from: H.pos.clone(), fired: false, blinked: false };
    if (tgt) H.facing = Math.atan2(tgt.pos.x - H.pos.x, tgt.pos.z - H.pos.z);
    if (act.move && tgt) { const d = flat(tgt.pos, H.pos); act.move = Math.max(0, Math.min(act.move, d - (tgt.radius || .6) - 1.2)); }
  };
  const startBasic = (n) => { act = { kind: 'basic', t0: T, n: Math.max(1, n | 0), fired: -1, hit: -1 }; const tgt = nearest(); if (tgt) H.facing = Math.atan2(tgt.pos.x - H.pos.x, tgt.pos.z - H.pos.z); };
  const doom = (n) => { for (const e of live().filter((x) => !x._doom).sort((a, b) => flat(a.pos, H.pos) - flat(b.pos, H.pos)).slice(0, n)) { e._doom = true; e._doomT = 0; } };
  const runBeat = (b) => {
    switch (b.w) {
      case 'title': titleOn = true; titleAt = T; titleEl.classList.add('show'); break;
      case 'stats': cardOn = true; cardAt = T; statsEl.classList.add('show'); titleEl.classList.remove('show'); break;
      case 'cast': startCast(b.arg); break;
      case 'basic': startBasic(b.arg); break;
      case 'doom': doom(b.arg | 0); break;
      case 'kill': for (const e of live()) { e._doom = true; e._doomT = e._doomT || 0; } break;
      case 'slow': slow = { t: 0, dur: b.arg?.dur ?? .5, k: b.arg?.k ?? .3 }; break;
      case 'boss': { const B = S.boss; if (B) { const e = make(B.type, B.a, B.d, true); if (e) { sfx('boss_roar', { vol: .7 }); kick.v = Math.max(kick.v, .35); } } break; }
      case 'end': ending = T; break;
    }
  };

  // ---- the camera: eased keyframes round an anchor between her and the fight, on a damped spring; a kick on the heavy blows
  const sm = { x: H.pos.x, z: H.pos.z, vx: 0, vz: 0, d: null, b: fwd };
  // the fight's heart: the boss while he stands (within 40 m), else the pack near her; null when nothing stands
  const heart = () => {
    const bs = boss(); if (bs && !bs.dead && flat(bs.pos, H.pos) < 40) return new THREE.Vector3(bs.pos.x, 0, bs.pos.z);
    const Lv = live().filter((e) => flat(e.pos, H.pos) < 16); if (!Lv.length) return null;
    const c = new THREE.Vector3(); for (const e of Lv) c.add(new THREE.Vector3(e.pos.x, 0, e.pos.z)); return c.multiplyScalar(1 / Lv.length);
  };
  const camStep = (dt) => {
    const K = camAt(T), hc = heart(), her = new THREE.Vector3(H.pos.x, 0, H.pos.z), want = hc ? her.clone().lerp(hc, K.f) : her;
    const w = 3.2, ax = (want.x - sm.x) * w * w - 2 * w * sm.vx, az = (want.z - sm.z) * w * w - 2 * w * sm.vz;
    sm.vx += ax * dt; sm.vz += az * dt; sm.x += sm.vx * dt; sm.z += sm.vz * dt;
    // the bearing is from her to the fight (she stays between the camera and it when a = PI), turned slowly
    if (hc && flat(hc, her) > 1.5) { let da = Math.atan2(hc.x - her.x, hc.z - her.z) - sm.b; da = Math.atan2(Math.sin(da), Math.cos(da)); sm.b += da * (1 - Math.exp(-2.5 * dt)); }
    const bs = boss(), bh = bs && !bs.dead ? (bs.T.height || 4) : 0, sep = hc ? flat(hc, her) : 0;
    // both of them in frame: from the side the pair's span across the view must fit
    const fit = K.f > .3 ? Math.min(26, (sep * Math.abs(Math.sin(K.a)) + 4.5) / 1.3) : 0, dwant = Math.max(K.d, fit);
    sm.d = sm.d == null ? dwant : sm.d + (dwant - sm.d) * (1 - Math.exp(-3 * dt));
    const a = sm.b + K.a, d = sm.d, x = sm.x + Math.sin(a) * d, z = sm.z + Math.cos(a) * d;
    const gy = W.ground(sm.x, sm.z), y = Math.max(W.ground(x, z) + .5, gy + K.h);
    const rx = Math.cos(a), rz = -Math.sin(a); // (to the camera's right, level)
    const pos = new THREE.Vector3(x, y, z), look = new THREE.Vector3(sm.x + rx * K.r, gy + 1.1 + K.ly + bh * .2 * K.f, sm.z + rz * K.r);
    // (the game's near plane is 4 m: nothing nearer than that to the camera is drawn, so she is never closer than 6)
    { const hv = new THREE.Vector3(H.pos.x, H.pos.y + 1, H.pos.z), dd = pos.distanceTo(hv); if (dd < 6) pos.sub(hv).setLength(6).add(hv); }
    kick.t += dt; kick.v *= Math.exp(-6 * dt);
    if (kick.v > .001) { const kk = kick.v * Math.sin(kick.t * 41) * .3, kl = kick.v * Math.sin(kick.t * 33 + 1.3) * .34; pos.y -= kk; look.y -= kk * .6; pos.x += rx * kl; pos.z += rz * kl; look.x += rx * kl * .5; look.z += rz * kl * .5; }
    const c = g.cam; c.mode = 'manual'; c.locked = false; c.k = 1e3; c.kT = -99; c.focus = null; c.shake = 0;
    c.tPos.copy(pos); c.tLook.copy(look); c.pos.copy(pos); c.look.copy(look); g.camCut = true;
    if (Math.abs(g.R.camera.fov - K.fov) > 1e-3) { g.R.camera.fov = K.fov; g.R.camera.updateProjectionMatrix(); }
  };

  // ---- every frame
  const up = { fn: (dt0) => {
    if (closed) return false;
    secs += dt0;
    // slow motion eases in and out round the hit
    let k = 1;
    if (slow) { slow.t += dt0 * (slow.k + (1 - slow.k) * (slow.t < .15 ? 1 - slow.t / .15 : 0)); const u = slow.t / slow.dur; k = u >= 1 ? 1 : lerp(slow.k, 1, ease(Math.max(0, (u - .7) / .3))); if (u >= 1) slow = null; }
    const dt = dt0 * k; T += dt;
    for (const b of beats) if (!b.done && T >= b.t) { b.done = true; runBeat(b); }
    // the hero
    const A = H.A; A.skill = null; A.attackT = -1; A.moving = false;
    const tgt = nearest();
    if (tgt && (!act || act.kind !== 'cast' || !act.behind)) { const want = Math.atan2(tgt.pos.x - H.pos.x, tgt.pos.z - H.pos.z); let da = want - H.facing; da = Math.atan2(Math.sin(da), Math.cos(da)); H.facing += da * Math.min(1, dt * (act ? 10 : 5)); }
    if (act?.kind === 'cast') {
      const u = (T - act.t0) / act.dur, s = act.s;
      if (u >= 1) act = null;
      else {
        A.skill = { id: s.anim || 'cast', t: u };
        if (!act.fired) { act.fired = true; const tg = act.tgt && !act.tgt.dead ? act.tgt : tgt; const dx = tg ? tg.pos.x - H.pos.x : 0, dz = tg ? tg.pos.z - H.pos.z : 0;
          try { RF.skill('jt', actor, act.id, dx, dz); } catch (e) { console.warn('[jobtrailer] fx', e); }
          impact({ x: H.pos.x + Math.sin(H.facing) * 1.2, z: H.pos.z + Math.cos(H.facing) * 1.2 }, s.color, s.ult ? 1.2 : .7, { quiet: !s.ult });
          try { g.fx2d?.cast?.(act.id, { pos: H.pos, facing: H.facing }, tg ? { pos: tg.pos } : null, { remote: false }); } catch { /* */ } }
        if (act.move) { const mu = ease((u - .1) / .5), fx = Math.sin(H.facing), fz = Math.cos(H.facing); H.pos.x = act.from.x + fx * act.move * mu; H.pos.z = act.from.z + fz * act.move * mu; H.pos.y = W.ground(H.pos.x, H.pos.z); if (act.hop) H.hop = Math.sin(clamp01((u - .1) / .5) * Math.PI) * 2.2; else H.hop = 0; }
        if (act.behind && !act.blinked && u >= .45) { // a shadow step: a puff, and she is behind it
          act.blinked = true; const B = act.tgt && !act.tgt.dead ? act.tgt : tgt;
          if (B) { const a = Math.atan2(H.pos.x - B.pos.x, H.pos.z - B.pos.z) + Math.PI, r = (B.radius || .6) + 1.6;
            g.fx.spawn(new THREE.Vector3(H.pos.x, H.pos.y + .9, H.pos.z), 14, { colors: ['#b48cff', '#2a1a40', '#ffffff'], speed: 2.5, life: .5, gravity: 0, size: .14, spread: .6 });
            H.pos.x = B.pos.x + Math.sin(a) * r; H.pos.z = B.pos.z + Math.cos(a) * r; H.pos.y = W.ground(H.pos.x, H.pos.z); H.facing = a + Math.PI;
            g.fx.spawn(new THREE.Vector3(H.pos.x, H.pos.y + .9, H.pos.z), 14, { colors: ['#b48cff', '#2a1a40', '#ffffff'], speed: 2.5, life: .5, gravity: 0, size: .14, spread: .6 }); sfx('dash_zip', { vol: .5 }); }
        }
        const span = Math.max(.05, .92 - act.hitAt), step = act.hits > 1 ? span / act.hits : 1;
        while (act.hitN < act.hits && u >= act.hitAt + act.hitN * step) { act.hitN++; skillHit(s, act.tgt && !act.tgt.dead ? act.tgt : tgt); if (act.hits > 1 && act.hitN === 1) sfx('swing3', { vol: .4 }); }
      }
    } else if (act?.kind === 'basic') {
      const kk = Math.floor((T - act.t0) / JT.basicDur);
      if (kk >= act.n) act = null;
      else {
        const u = (T - act.t0 - kk * JT.basicDur) / JT.basicDur; A.attackT = u; A.combo = kk % 3;
        if (act.fired !== kk) { act.fired = kk; try { RF.basic('jt', actor, kk % 3, JT.basicDur); } catch { /* */ } if (!ranged) sfx('swing', { vol: .5 }); }
        if (act.hit !== kk && u > (ranged ? .75 : .45)) { act.hit = kk; const tg = nearest(); if (tg && (ranged || flat(tg.pos, H.pos) < (tg.radius || .5) + 3.2)) hitFoe(tg, null, kk % 3 === 2, false); }
      }
    } else if (tgt && !ranged && flat(tgt.pos, H.pos) > (tgt.radius || .5) + 2.6 && !cardOn) { // a fighter closes on the nearest
      const d = flat(tgt.pos, H.pos), st = Math.min(d - (tgt.radius || .5) - 2.2, 4.2 * dt), a = Math.atan2(tgt.pos.x - H.pos.x, tgt.pos.z - H.pos.z);
      H.pos.x += Math.sin(a) * st; H.pos.z += Math.cos(a) * st; H.pos.y = W.ground(H.pos.x, H.pos.z); A.moving = true; A.speed = 1; A.run = false;
    }
    if (!(act?.kind === 'cast' && act.hop)) H.hop = Math.max(0, H.hop - dt * 6);
    rig.root.position.set(H.pos.x, H.pos.y + H.hop, H.pos.z); rig.root.rotation.y = H.facing;
    actor.x = H.pos.x; actor.y = H.pos.y; actor.z = H.pos.z; actor.ry = H.facing;
    animateRig(rig, dt, A);
    // the foes: chasing her stand-in; none dies before its time, a doomed one falls to the next blow (or by itself, a beat later)
    const Lv = live();
    for (const e of Lv) { if (e._doom) { e._doomT += dt; if (e._doomT > (e.isBoss ? 2.4 : 1.4)) hitFoe(e, null, true, false); } else if (e.hp < e.maxHp * .25) e.hp = e.maxHp * .25; }
    try { g.hitReact?.pre(Lv); } catch { /* */ }
    for (const e of Lv) { if (e.dead) continue; try { e.update(dt); } catch (err) { console.warn('[jobtrailer] foe', e.type, err); e.die(); } }
    // (a tether: a wolf that backs off hurt, a giant that stands off to throw, are drawn back to the fight's range: the light stays near)
    for (const e of Lv) {
      if (e.dead) continue; const d = flat(e.pos, H.pos), lim = (e.isBoss ? 7 : 6.5) + (e.radius || .5);
      if (d > lim) { const a = Math.atan2(H.pos.x - e.pos.x, H.pos.z - e.pos.z), st = Math.min(d - lim, 9 * dt); try { e.moveBy?.(Math.sin(a) * st, Math.cos(a) * st); } catch { /* */ } }
    }
    try { g.hitReact?.post(Lv, dt); } catch { /* */ }
    fallStep(dt);
    ringStep(dt); glowStep(dt0); if (!(g.tick % 20)) cleared.sweep();
    RF.update(dt);
    camStep(dt0);
    // the frame: in from black, the cards, out to black at the end
    if (ending == null) fadeK = Math.max(0, fadeK - dt0 / JT.fade); else fadeK = Math.min(1, fadeK + dt0 / (skipped ? .3 : JT.fade));
    fadeEl.style.opacity = String(fadeK);
    if (titleOn && T - titleAt > 3.4) { titleOn = false; titleEl.classList.remove('show'); }
    if (ending != null && fadeK >= 1) close();
    return true;
  } };
  g.updaters.push(up);

  // ---- the end: everything back as it was
  let done;
  const close = () => {
    if (closed) return; closed = true;
    removeEventListener('keydown', key, true); el.removeEventListener('pointerdown', tap, true);
    el.remove(); rig.root.removeFromParent();
    for (const f of falls) f.pivot.removeFromParent(); falls.length = 0;
    for (const e of foes) { try { e.remove = Enemy.prototype.remove; e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent(); e.clearTele?.(); if (e.mabS) g.mdb?.abilityEnd?.(e, true); e.bar?.material?.map?.dispose?.(); e.bar?.material?.dispose?.(); } catch { /* */ } }
    foes.length = 0;
    try { RF.clear(); } catch { /* */ }
    Object.assign(RFX, prev.rfx);
    cleared.restore(); lamp.removeFromParent(); lamp.dispose?.(); for (const r of rings) { r.m.removeFromParent(); r.m.material.dispose(); } rings.length = 0; ringGeo.dispose();
    if (g.weather && prev.wx) { g.weather.force = prev.wx.force; g.weather.want = prev.wx.want; g.weather.k = prev.wx.k; }
    if (W.sky && prev.skyHour != null) { W.sky.hour = prev.skyHour; W.sky.frozen = !!prev.skyFrozen; }
    for (const ob of marks) ob.visible = true;
    g.shake = prev.shake; g.floatAt = prev.floatAt; g.camWide = prev.camWide;
    if (p.rig?.root && prev.rigVis !== undefined) p.rig.root.visible = prev.rigVis;
    if (Math.abs(g.R.camera.fov - prev.fov) > 1e-3) { g.R.camera.fov = prev.fov; g.R.camera.updateProjectionMatrix(); }
    const c = g.cam; c.mode = prev.camMode === 'manual' ? 'follow' : prev.camMode; c.k = prev.camK; c.focus = prev.camFocus || null; c.locked = prev.camLocked; c.kT = -99;
    try { g.snapCam?.(); } catch { /* */ } g.camCut = true;
    hideHud(false);
    g.cutscene = prev.cut;
    g.jobTrailer = null;
    done?.({ job, secs, skipped, kills, card: cardOn, stage: { x: stage.x, z: stage.z, r: stage.r, blind: !!stage.blind } });
  };
  const skip = () => { if (closed) return; skipped = true; if (ending == null) ending = T; };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skip(); } };
  const tap = (e) => { e.preventDefault(); e.stopPropagation(); skip(); };
  addEventListener('keydown', key, true); el.addEventListener('pointerdown', tap, true);
  const P = new Promise((res) => { done = res; });
  g.jobTrailer = {
    job, done: P, stage, hero: rig, foes, actor, skip, close, weapon: wp.id, stats: statsOf(job), name,
    get t() { return T; }, get secs() { return secs; }, get kills() { return kills; }, get titleOn() { return titleOn; }, get cardOn() { return cardOn; }, get cardFor() { return cardOn ? T - cardAt : 0; }, get slow() { return !!slow; }, get cam() { return { sm, K: camAt(T), fwd }; }, get live() { return live().length; }, get act() { return act?.kind || null; }, get skill() { return act?.kind === 'cast' ? act.id : null; }, get fx() { return RF.live(); },
  };
  return P;
}

// ?trailer=1&job=<job>: a test page plays one job's trailer on its own once the game is in play (tests/jobtrailer.mjs, the preview
// captures); the result is kept on g.jobTrailerResult
export function autoPlay(g, job) {
  const u = { fn: () => {
    if (g.state !== 'play' || !g.player?.rig || g.cutscene) return true;
    g.jobTrailerResult = null;
    playJobTrailer(g, job || 'warrior').then((r) => { g.jobTrailerResult = r; });
    return false;
  } };
  g.updaters.push(u);
}
