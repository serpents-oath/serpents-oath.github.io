// BETA ONLINE: the masters' live demonstrations on Prote (Roy 05.11, starting-island-brief.md: "each master shows real
// attack demos"). Not a video and not a drawing: in the Circle of the Masters a figure with HER OWN BODY (g.heroRig, the
// character's own rig; makeHero for a dev start) takes up the path's first weapon and plays the path's first-tier skills one
// after the other, against a training dummy, with the game's own pieces:
//   the pose    models.js animateRig with the skill's own pose (SKILLS[id].anim, as the player's Player and other players'
//               figures play it: avatars.js), the basic attack's three-blow combo (attackT / combo)
//   the light   online/remotefx.js createRemoteFx: how the game draws another player's skills (projectile, line, arc, burst,
//               ring, bolt, dash, aura in the skill's colour, its sounds), so what she sees here is what she will see in play
//   the camera  main.js g.cam.focus (the follow camera held on a point, as deathfx.js does), the game frozen round it
//               (g.cutscene: no input, no blows); the world keeps living
// The window (a small bar at the bottom, so the stage stays in view): the skill's icon, name, level and words, and Previous /
// Replay / Pause / Next / Sound / Close (also the keys: arrows, Space, R, M, Esc). Nothing is learnt, chosen or spent.
// Visual only: no damage, no cooldown, no mana, no monster touched. Lazy: index.js imports this module on the first demo.
import * as THREE from '../../three.module.min.js';
import { animateRig, equipWeapon, stowWeapons } from '../../models.js';
import { SKILLS, WEAPONS, makeWeapon, forgedWeapon, iconFor } from '../../weapons.js';
import { audio } from '../../audio.js';
import { t } from '../../i18n.js';
import { makeHero } from '../heroes.js';
import { makeDummy, PEOPLE } from '../jobcast.js';
import { createRemoteFx } from '../remotefx.js';
import { reelOf } from '../jobtour.js';
import { T1 } from '../jobt1data.js';
import { JOB_SKILLS } from '../jobskills.js';
import { TX } from './content.js';
import { makeDraggable } from '../../winmgr.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the path's first weapon (the job's starter piece, online/jobarms.js STARTERS; the warrior keeps the village spear)
const WEAPON = { warrior: 'village_spear', archer: 'arc_shepherd_bow', rogue: 'rog_harbor_shiv', mage: 'mag_olive_wand' };
export const DEMO = { gap: 1.15, basicDur: .5, figure: 3.6, dummy: 4.4, camK: .8 };
let RFX = null, styled = false;

// the reel of a master: the basic attack first, then the profession's first-page skills the game has (SKILLS) in the order
// they open. Roy 07.11: one master a profession, so the mage's reel (Circe) is the mage's whole page, the heal among it (the
// healer's way is no longer shown apart; the mage's two ways are chosen later, in the halls)
export function demoReel(master) {
  const ids = reelOf(master.job).filter((id) => SKILLS[id]);
  return ['__basic', ...ids];
}
function weaponFor(g, job) {
  const base = WEAPON[job]; if (!base) return null;
  const id = WEAPONS[base] ? base : g.jobArms?.namedId?.(base) || null;
  const W = id ? forgedWeapon(id) : null;
  return W ? { id, W } : { id: 'village_spear', W: WEAPONS.village_spear };
}
const nameOf = (id) => t(SKILLS[id]?.name || JOB_SKILLS[id]?.name || { en: id, he: id });

function addStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'si-demo-css';
  // the bar's layout is the same in every language (Roy: never mirrored); only its lines of text run in their own direction
  s.textContent = `
#si-demo { position: fixed; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 60; width: min(620px, calc(100vw - 32px)); direction: ltr;
  background: rgba(20, 14, 24, .9); border-radius: 12px; box-shadow: 0 0 0 2px #150c11, 0 0 0 4px rgba(226, 173, 72, .55), 0 8px 24px rgba(0,0,0,.5); padding: 10px 12px; color: var(--parch-hi, #f3ead2); font: 500 13px/1.35 var(--font-body, sans-serif); }
#si-demo h2 { margin: 0; font: 700 18px/1.15 var(--font-title, serif); color: var(--gold, #f6d67a); }
#si-demo .sub { margin: 1px 0 8px; color: var(--parch-3, #c8bb98); font-size: 12px; }
#si-demo .cap { display: flex; gap: 10px; align-items: flex-start; min-height: 64px; }
#si-demo .cap img { flex: none; width: 52px; height: 52px; image-rendering: pixelated; border-radius: 6px; background: rgba(0,0,0,.3); }
#si-demo .cap .tx { flex: 1; min-width: 0; }
#si-demo .cap b { display: block; font-size: 15px; }
#si-demo .cap small { display: block; color: var(--gold, #f6d67a); font-weight: 600; font-size: 12px; }
#si-demo .cap p { margin: 2px 0 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
#si-demo .row { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin-top: 8px; }
#si-demo .row button { min-width: 44px; min-height: 36px; padding: 4px 10px; border: 0; border-radius: 8px; cursor: pointer; background: rgba(226, 173, 72, .16); color: inherit; font: 600 13px/1 var(--font-body, sans-serif); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .45); }
#si-demo .row button:hover { background: rgba(226, 173, 72, .3); }
#si-demo .row button:focus-visible { outline: 2px solid var(--teal, #4fd1c5); outline-offset: 2px; }
#si-demo .dots { display: flex; gap: 4px; justify-content: center; margin-top: 6px; }
#si-demo .dots i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.25); }
#si-demo .dots i.on { background: var(--gold, #f6d67a); }
@media (prefers-reduced-motion: reduce) { #si-demo { transition: none; } }
`;
  document.head.appendChild(s);
}

// open the demonstration of `master` ({key, job, path}) in circle `c` ({x, z}). Resolves when it is closed
export function openDemo(g, master, c) {
  if (g.siDemo) return g.siDemo.done;
  addStyle();
  RFX ||= createRemoteFx(g, null, null);
  const p = g.player, W = g.world, ids = demoReel(master), wp = weaponFor(g, master.job);
  // the stage: between the middle and her, across her view; the dummy a few steps along
  let ux = p.pos.x - c.x, uz = p.pos.z - c.z; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
  const fx = c.x + ux * DEMO.figure, fz = c.z + uz * DEMO.figure, face = Math.atan2(-uz, ux); // (facing along the tangent: seen from the side)
  const dx = Math.sin(face) * DEMO.dummy, dz = Math.cos(face) * DEMO.dummy;
  const fy = W.ground(fx, fz);
  // the figure: her own body, the path's weapon in hand
  let rig;
  try { rig = g.heroRig?.() || makeHero(g.onlineChar?.appearance || {}, { weapon: false }); } catch { rig = makeHero({}, { weapon: false }); }
  try { if (wp) { stowWeapons(rig, false); equipWeapon(rig, makeWeapon(wp.id), wp.W.style || 'blade'); rig.style = wp.W.style || 'blade'; } } catch (e) { console.warn('si demo weapon', e); }
  rig.root.position.set(fx, fy, fz); rig.root.rotation.y = face; g.scene.add(rig.root);
  const dum = makeDummy(master.job === 'warrior' ? 'war' : master.job === 'archer' ? 'arc' : master.job === 'rogue' ? 'rog' : 'mag');
  dum.root.position.set(fx + dx, W.ground(fx + dx, fz + dz), fz + dz); dum.root.rotation.y = face + Math.PI; g.scene.add(dum.root);
  const A = { moving: false, speed: 1, run: false, calm: false, roll: -1, attackT: -1, combo: 0, stagger: 0, flinch: 0, style: rig.style, skill: null };
  const actor = { x: fx, y: fy, z: fz, ry: face, shown: true, weapon: wp?.id || null };
  // the game holds still round it: no input, the camera on the stage
  const prevCut = g.cutscene; g.cutscene = true;
  const prevFocus = g.cam?.focus || null;
  if (g.cam) g.cam.focus = { x: fx + dx * .45, y: fy + 1.2, z: fz + dz * .45, k: DEMO.camK, pitch: g.cam.pitch };
  // the sound: a toggle for this window only (the game's own volume settings stay as they are)
  let muted = false; const sfx0 = audio.sfxPlay; audio.sfxPlay = function (n, o) { if (muted) return undefined; return sfx0.call(this, n, o); };
  // the bar
  const el = document.createElement('div'); el.id = 'si-demo'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t(TX.demoTitle(PEOPLE[master.key].n)));
  el.innerHTML = `<h2 dir="auto">${esc(t(TX.demoTitle(PEOPLE[master.key].n)))}</h2><div class="sub" dir="auto">${esc(t(TX.demoSub))} · ${esc(t(TX.pupil))}</div>
    <div class="cap" aria-live="polite"><img alt="" data-cap><div class="tx"><b dir="auto"></b><small dir="auto"></small><p dir="auto"></p></div></div>
    <div class="dots" aria-hidden="true">${ids.map(() => '<i></i>').join('')}</div>
    <div class="row">
      <button type="button" data-a="prev">${esc(t(TX.prev))}</button><button type="button" data-a="replay">${esc(t(TX.replay))}</button>
      <button type="button" data-a="pause">${esc(t(TX.pause))}</button><button type="button" data-a="next">${esc(t(TX.next))}</button>
      <button type="button" data-a="mute" aria-pressed="false">${esc(t(TX.mute))}</button><button type="button" data-a="close">${esc(t(TX.close))}</button>
    </div>`;
  document.body.appendChild(el);
  // dragall (Roy 19.11: "all the windows in the game can be moved"): the bar is a window (winmgr.js), dragged by its title
  const demoWin = makeDraggable(el, { id: 'si-demo', handle: el.querySelector('h2') }); demoWin.restore();
  const capImg = el.querySelector('[data-cap]'), nm = el.querySelector('.cap b'), lv = el.querySelector('.cap small'), ds = el.querySelector('.cap p');
  const icons = {};
  for (const id of ids) if (id !== '__basic') Promise.resolve(iconFor(id)).then((u) => { icons[id] = u; if (ids[idx] === id) capImg.src = u; }).catch(() => {});
  if (wp) Promise.resolve(iconFor(wp.id)).then((u) => { icons.__basic = u; if (ids[idx] === '__basic') capImg.src = u; }).catch(() => {});

  let idx = 0, tm = 0, fired = -1, paused = false, closed = false, done, played = 0;
  const lenOf = (id) => (id === '__basic' ? DEMO.basicDur * 3 : Math.max(.45, SKILLS[id]?.dur || .6)) + DEMO.gap;
  const show = () => {
    const id = ids[idx];
    if (id === '__basic') { nm.textContent = t(TX.basic); lv.textContent = wp ? t(wp.W.name || { en: wp.id, he: wp.id }) : ''; ds.textContent = t(TX.basicDesc); }
    else { nm.textContent = nameOf(id); const L1 = T1[id]?.lvl ?? JOB_SKILLS[id]?.lvl; lv.textContent = L1 ? t(TX.lvl(L1)) : ''; ds.textContent = SKILLS[id]?.desc ? t(SKILLS[id].desc) : ''; }
    if (icons[id]) capImg.src = icons[id]; else capImg.removeAttribute('src');
    el.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === idx));
  };
  const set = (i) => { idx = (i + ids.length) % ids.length; tm = 0; fired = -1; A.skill = null; A.attackT = -1; show(); };
  const btn = (a) => el.querySelector(`[data-a=${a}]`);
  const setPaused = (v) => { paused = v; btn('pause').textContent = t(v ? TX.play : TX.pause); btn('pause').setAttribute('aria-pressed', String(v)); };
  const setMuted = (v) => { muted = v; btn('mute').textContent = t(v ? TX.unmute : TX.mute); btn('mute').setAttribute('aria-pressed', String(v)); };
  let wob = 0;
  const hitDummy = () => { wob = 1; };
  // every frame: the pose, the light, the dummy's wobble
  const up = { fn: (dt) => {
    if (closed) return false;
    RFX.update(dt);
    if (!paused) tm += dt;
    const id = ids[idx], len = lenOf(id);
    if (tm >= len) { played++; set(idx + 1); }
    A.skill = null; A.attackT = -1;
    if (id === '__basic') {
      const k = Math.floor(tm / DEMO.basicDur);
      if (k < 3) {
        const u = (tm - k * DEMO.basicDur) / DEMO.basicDur; A.attackT = u; A.combo = k;
        if (fired !== k) { fired = k; try { RFX.basic('si_demo', actor, k, DEMO.basicDur); } catch { /* */ } }
        if (u > .45 && u < .5) hitDummy();
      }
    } else {
      const s = SKILLS[id], d = Math.max(.45, s?.dur || .6);
      if (tm < d) {
        A.skill = { id: s?.anim || 'cast', t: tm / d };
        if (fired !== 0) { fired = 0; try { RFX.skill('si_demo:' + idx + ':' + played, actor, id, dx, dz); } catch (e) { console.warn('si demo fx', e); } }
        if (tm / d > .45 && tm / d < .5) hitDummy();
      }
    }
    animateRig(rig, paused ? 0 : dt, A);
    wob = Math.max(0, wob - dt * 3); dum.body.rotation.z = Math.sin((g.time || 0) * 20) * .12 * wob; dum.body.rotation.x = -wob * .1;
    return true;
  } };
  g.updaters.push(up);
  const close = () => {
    if (closed) return; closed = true;
    removeEventListener('keydown', key, true);
    demoWin.destroy(); el.remove(); rig.root.removeFromParent(); dum.root.removeFromParent();
    try { RFX.clear(); } catch { /* */ }
    audio.sfxPlay = sfx0;
    if (g.cam) g.cam.focus = prevFocus;
    g.cutscene = prevCut;
    g.siDemo = null;
    done?.();
  };
  const key = (e) => {
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); set(idx + 1); }
    else if (k === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); set(idx - 1); }
    else if (k === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); e.stopPropagation(); setPaused(!paused); }
    else if (k === 'r' || k === 'R') { e.preventDefault(); e.stopPropagation(); set(idx); }
    else if (k === 'm' || k === 'M') { e.preventDefault(); e.stopPropagation(); setMuted(!muted); }
  };
  addEventListener('keydown', key, true);
  const click = (a, fn) => { btn(a).onclick = () => { fn(); }; };
  click('prev', () => set(idx - 1)); click('next', () => set(idx + 1)); click('replay', () => set(idx));
  click('pause', () => setPaused(!paused)); click('mute', () => setMuted(!muted)); click('close', close);
  set(0);
  setTimeout(() => { if (!closed) btn('next')?.focus(); }, 30);
  const P = new Promise((res) => { done = res; });
  // (tests, and anyone: what plays now, and the controls)
  g.siDemo = {
    master: master.key, ids, done: P, rig, dummy: dum, actor,
    get idx() { return idx; }, get cur() { return ids[idx]; }, get paused() { return paused; }, get muted() { return muted; }, get pose() { return A.skill?.id || (A.attackT >= 0 ? 'attack' : null); }, get fx() { return RFX.live(); },
    next: () => set(idx + 1), prev: () => set(idx - 1), replay: () => set(idx), pause: (v = !paused) => setPaused(v), mute: (v = !muted) => setMuted(v), close,
  };
  return P;
}
