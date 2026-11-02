// BETA ONLINE ONLY: the jobs' buttons and windows (Roy's jobs spec 3.10, 5.2, 5.3, 5.5; the rules are jobs.js).
//   * the skills window (K): a job bar at its top, the job and tier with the level, and, once she holds two jobs, the
//     Switch Main button "⇄ Warrior 87 | Mage 52" (spec 5.3)
//   * the satchel's character figure: the set button "Set 1 ⇄ Set 2" under her (spec 5.5), once Set 2 exists
//   * the settings (Game): whether Switch Main also changes the gear set (spec 5.5 / decision 4)
//   * the Second Oath: a critical window in the middle of the screen, once (spec 5.2), with the gold serpent seal
//   * the Water of Lethe: the satchel's Use asks first, then every point of the active job comes back (spec 3.10)
//   * Switch Main's 1.5 s: two serpents of light round her (gold and teal), then the new job's seal flares
// Everything here is drawn only online (main.js installs jobs.js and this only in online mode).
import * as THREE from '../three.module.min.js';
import { t } from '../i18n.js';
import { audio } from '../audio.js';
import { ITEMS } from '../weapons.js';
import { JX } from './jobs.js';
import { installJobTree } from './jobtreeui.js';
import { installSkillProf } from './skillprof.js'; // Roy r36: each skill's profession tag, and only her profession's skills for sale // Roy 31.10: the skills window shows the active job's tree (no job: only the starting skill)

const L = (he, en, es) => ({ he, en, es: es ?? en });
export const UX = {
  noJob: L('עוד בלי מקצוע: כירון יגיע ברמה 8.', 'No job yet: Chiron comes at level 8.', 'Aún sin clase: Quirón llega al nivel 8.'),
  switchTip: L('Switch Main: להחליף למקצוע השני (רמה, נקודות, כישורים, בר וסט ציוד). לא באמצע קרב.', 'Switch Main: change to your other job (level, points, skills, bar and gear set). Not in the middle of a fight.', 'Switch Main: cambia a tu otra clase (nivel, puntos, habilidades, barra y equipo). No en mitad de un combate.'),
  oathTitle: L('השבועה השנייה', 'The Second Oath', 'El segundo juramento'),
  oathBody: L('האלים שמו לב אלייך. מי שעמדה בשבועה אחת יכולה להישבע שבועה נוספת – לדרך אחרת.', 'The gods have noticed you. She who kept one oath may swear another – to another path.', 'Los dioses se han fijado en ti. Quien cumplió un juramento puede jurar otro, por otro camino.'),
  oathWhere: L('כירון מחכה לך בהיכל של ה{job}.', 'Chiron waits for you in the hall of the {job}.', 'Quirón te espera en la sala del {job}.'),
  oathMap: L('להראות את ההיכלים במפה', 'Show the halls on the map', 'Mostrar las salas en el mapa'),
  later: L('אחר כך', 'Later', 'Más tarde'),
  letheName: L('מי הלתה', 'Water of Lethe', 'Agua del Lete'),
  letheDesc: L('מים מנהר השכחה. לגימה אחת משכיחה מהגוף את כל הנקודות של המקצוע הפעיל, והן חוזרות לחלוקה (O).', 'Water from the river of forgetting. One sip makes the body forget every point of the active job, and they come back to spend again (O).', 'Agua del río del olvido. Un sorbo hace olvidar todos los puntos de la clase activa, que vuelven para repartir (O).'),
  letheAsk: L('לשתות את מי הלתה? כל {n} הנקודות של {who} יחזרו לחלוקה מחדש.', 'Drink the Water of Lethe? All {n} points of {who} come back to spend again.', '¿Beber el Agua del Lete? Los {n} puntos de {who} vuelven para repartir.'),
  letheNoJob: L('הדמות שלך', 'your character', 'tu personaje'),
  drink: L('לשתות', 'Drink', 'Beber'),
  cancel: L('ביטול', 'Cancel', 'Cancelar'),
  letheDone: L('הנקודות נשכחו. אפשר לחלק אותן מחדש בחלון התכונות (O).', 'The points are forgotten. Spend them again in the stats window (O).', 'Los puntos se olvidaron. Repártelos de nuevo en la ventana de atributos (O).'),
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* */ } };
// the serpent seal: a ring of a serpent biting its tail (gold), for the critical window and the job bar
const SEAL = (s = 64) => `<svg class="jseal" viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true"><defs><linearGradient id="jsg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a1"/><stop offset=".5" stop-color="#e2ad48"/><stop offset="1" stop-color="#8a5a24"/></linearGradient></defs><circle cx="32" cy="32" r="22" fill="none" stroke="url(#jsg)" stroke-width="7" stroke-dasharray="120 18" transform="rotate(-60 32 32)"/><path d="M47 13 l7 -3 -2 7 z" fill="#e2ad48"/><circle cx="49.5" cy="13.5" r="1.4" fill="#1a0f17"/><circle cx="32" cy="32" r="9" fill="none" stroke="#e2ad48" stroke-width="2"/><path d="M28 32 q4 -6 8 0 q-4 6 -8 0" fill="#fbe7a1"/></svg>`;

let styled = false;
function addStyle() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.id = 'jobsui-css';
  s.textContent = `
#skillwin .jobbar { display: flex; align-items: center; gap: 10px; margin: 6px 14px 0; padding: 6px 10px; border-radius: 10px; background: rgba(0, 0, 0, .22); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .3); font: 600 14px/1.2 var(--font-body); color: var(--parch-hi); }
#skillwin .jobbar .jseal { flex: none; width: 28px; height: 28px; }
#skillwin .jobbar .jt { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#skillwin .jobbar .jt small { margin: 0 8px; font-weight: 500; color: var(--parch-3); }
#skillwin .jobbar .jsw { flex: none; display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px; border: 0; border-radius: 9px; font: 700 14px/1 var(--font-body); color: #1a0f17; background: linear-gradient(var(--gold), var(--bronze-hi)); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11; cursor: var(--cur-pointer, pointer); }
#skillwin .jobbar .jsw b { font-family: var(--font-num); }
#skillwin .jobbar .jsw i { font-style: normal; opacity: .55; }
#skillwin .jobbar .jsw:hover:not(:disabled) { filter: brightness(1.1); box-shadow: inset 0 -3px 0 rgba(107, 64, 36, .55), 0 0 0 2px #150c11, 0 0 14px rgba(246, 214, 122, .5); }
#skillwin .jobbar .jsw:disabled { opacity: .45; cursor: var(--cur-arrow, default); }
#skillwin .jobbar .jsw:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
#previewwin .setsw { position: absolute; left: 50%; bottom: 4px; transform: translateX(-50%); z-index: 3; display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border: 0; border-radius: 13px; font: 700 12px/1 var(--font-body); color: var(--parch-hi); background: rgba(20, 10, 16, .82); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .55); cursor: var(--cur-pointer, pointer); white-space: nowrap; }
#previewwin .setsw .on { color: var(--gold); }
#previewwin .setsw .off { color: var(--parch-3); }
#previewwin .setsw:hover { box-shadow: inset 0 0 0 1px rgba(246, 214, 122, .9), 0 0 10px rgba(246, 214, 122, .35); }
#previewwin .setsw:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
#previewwin .pvview { position: relative; }
.bcell.weak { box-shadow: inset 0 0 0 2px #d23a3a, 0 0 8px rgba(210, 58, 58, .45) !important; }
.bcell.weak::after { content: '!'; position: absolute; top: 2px; inset-inline-end: 4px; font: 800 12px/1 var(--font-num); color: #ff6b6b; text-shadow: 0 1px 0 #000; }
.pdslot.weak { box-shadow: inset 0 0 0 2px #d23a3a !important; }
#secondoath .frame { max-width: min(520px, calc(100vw - 24px)); text-align: center; }
#secondoath .jseal { display: block; margin: 4px auto 6px; filter: drop-shadow(0 0 12px rgba(246, 214, 122, .55)); animation: jsealin 1.2s ease-out both; }
#secondoath h2 { margin: 0 0 8px; font: 700 26px/1.1 var(--font-title); color: var(--gold); letter-spacing: .04em; text-shadow: 0 2px 0 #000; }
#secondoath p { margin: 6px 0; font: 500 15px/1.45 var(--font-body); color: var(--parch-hi); }
#secondoath .row, #letheask .row { display: flex; gap: 10px; justify-content: center; margin-top: 14px; flex-wrap: wrap; }
#letheask .frame { max-width: min(460px, calc(100vw - 24px)); text-align: center; }
#letheask p { font: 500 15px/1.45 var(--font-body); color: var(--parch-hi); }
@keyframes jsealin { from { transform: scale(.4) rotate(-90deg); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { #secondoath .jseal { animation: none; } }
`;
  document.head.appendChild(s);
}

export function installJobsUi(g, { ui, J = g.jobs } = {}) {
  addStyle();
  // the Water of Lethe as an item (online only: registered here, never in the campaign's table)
  if (!ITEMS.lethe_water) ITEMS.lethe_water = { id: 'lethe_water', kind: 'key', color: '#9fd8e8', name: UX.letheName, desc: UX.letheDesc, stack: true, usable: true, lethe: true };
  const prevUse = g.onUseItem;
  g.onUseItem = (id, ...a) => (id === 'lethe_water' ? (askLethe(), true) : prevUse?.(id, ...a));

  // ---- the skills window: the active job's tree (jobtreeui.js), and its job bar
  installJobTree(g, { ui, J });
  installSkillProf(g, { ui });
  const prevOpen = ui.openSkills;
  ui.openSkills = (...a) => { const r = prevOpen.apply(ui, a); jobBar(); return r; };
  function jobBar() {
    const win = document.getElementById('skillwin'); if (!win) return;
    let bar = win.querySelector('.jobbar');
    if (!J.active) { bar?.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'jobbar'; win.querySelector('.whead')?.after(bar); }
    const H = g.hero, sj = J.second, o = J.other;
    const sw = sj ? `<button type="button" class="jsw" title="${esc(t(UX.switchTip))}" aria-label="${esc(t(UX.switchTip))}">⇄ <span>${esc(J.jobName(J.active))}</span> <b dir="ltr">${H.level}</b> <i>|</i> <span>${esc(J.jobName(sj))}</span> <b dir="ltr">${o?.level ?? ''}</b></button>` : '';
    bar.innerHTML = `${SEAL(28)}<span class="jt">${esc(J.title())}<small>${esc(J.jobName())} · <span dir="ltr">${H.level}</span></small></span>${sw}`;
    const b = bar.querySelector('.jsw'); if (b) b.onclick = () => { sfx('ui'); J.switchMain(); };
  }

  // ---- the set button under her figure in the satchel
  const prevInv = ui.openInventory;
  ui.openInventory = (...a) => { const r = prevInv.apply(ui, a); setTimeout(setBtn, 0); return r; };
  const prevRefInv = ui.refreshInventory;
  if (prevRefInv) ui.refreshInventory = (...a) => { const r = prevRefInv.apply(ui, a); setTimeout(setBtn, 0); return r; }; // (every argument passed on: the tab is the second)
  function setBtn() {
    const pv = document.querySelector('#previewwin .pvview'); if (!pv) return;
    let b = pv.querySelector('.setsw');
    if (!J.loadouts) { b?.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'setsw'; b.dataset.nodrag = '1'; pv.appendChild(b); b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.onclick = (e) => { e.stopPropagation(); J.toggleLoadout(); setBtn(); }; }
    const a = J.activeLoadout;
    b.title = t(JX.setTip); b.setAttribute('aria-label', t(JX.setTip));
    b.innerHTML = `<span class="${a === 0 ? 'on' : 'off'}">${esc(fmt(t(JX.set), { n: 1 }))}</span><span aria-hidden="true">⇄</span><span class="${a === 1 ? 'on' : 'off'}">${esc(fmt(t(JX.set), { n: 2 }))}</span>`;
  }

  // ---- settings (Game): Switch Main changes the gear set too
  J.settingsRow = (pane) => {
    if (!pane || !J.second) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'slab ghost'; b.dataset.a = 'jobset';
    const label = () => { b.textContent = t(J.link ? JX.link.on : JX.link.off); };
    label(); b.onclick = () => { J.setLink(!J.link); label(); sfx('ui'); };
    pane.appendChild(b);
  };

  // ---- the Second Oath (spec 5.2): a critical window, not a toast
  function secondOath(jobName) {
    const o = ui.overlay('secondoath', `${SEAL(84)}<h2>${esc(t(UX.oathTitle))}</h2><p>${esc(t(UX.oathBody))}</p><p>${esc(fmt(t(UX.oathWhere), { job: jobName }))}</p>
      <div class="row"><button type="button" class="slab" data-a="map">${esc(t(UX.oathMap))}</button><button type="button" class="slab ghost" data-a="later">${esc(t(UX.later))}</button></div>`);
    o.classList.add('critical');
    sfx('quest_done');
    const close = () => ui.closeOverlay('secondoath');
    o.querySelector('[data-a=later]').onclick = () => { sfx('ui'); close(); };
    // (the halls and their marks come in phase 5; until then the map opens on where she is)
    o.querySelector('[data-a=map]').onclick = () => { sfx('ui'); close(); g.jobsHallsOnMap?.(); if (!ui.mapOpen) ui.mapBtn?.click?.(); };
    setTimeout(() => o.querySelector('[data-a=map]')?.focus(), 30);
  }

  // ---- the Water of Lethe: ask, then drink
  function askLethe() {
    ui.closeInventory?.();
    const S = g.onlineStats, n = S ? S.total - S.unspent : 0, who = J.active ? `${J.jobName()} (${t({ he: 'רמה', en: 'level', es: 'nivel' })} ${g.hero.level})` : t(UX.letheNoJob);
    const o = ui.overlay('letheask', `<p>${esc(fmt(t(UX.letheAsk), { n, who }))}</p><div class="row"><button type="button" class="slab" data-a="drink">${esc(t(UX.drink))}</button><button type="button" class="slab ghost" data-a="cancel">${esc(t(UX.cancel))}</button></div>`);
    const close = () => ui.closeOverlay('letheask');
    o.querySelector('[data-a=cancel]').onclick = () => { sfx('ui'); close(); };
    o.querySelector('[data-a=drink]').onclick = async () => { close(); await J.useLethe(); };
    setTimeout(() => o.querySelector('[data-a=cancel]')?.focus(), 30);
  }

  // ---- Switch Main (Roy 1.11): she leaps, spins once in the air and lands as the other job (about 1.15 s). The model/gear swap
  // (jobs.js) is made at the top of the spin, a small flash marks it; the landing finishes the turn. While it runs she answers no key
  // and nothing can hit her (entities.js Player fxLock: no input, inv held). switchStart() returns {peak, land(ok), abort()}:
  // peak: a promise, true once she hangs at the top (it holds there until the server has answered), false if cut short; land(ok):
  // the swap is made, flash and come down; abort(): the server said no, she drops back with nothing changed.
  const SPIN_T = 1.15, JUMP_H = 1.5;
  g.jobsFx = {
    switchStart() {
      const p = g.player; if (!p) return null;
      let t = 0, released = false, done = false, hold = 0, resolvePeak; const peak = new Promise((r) => { resolvePeak = r; });
      const end = () => { done = true; p.fxLift = 0; p.fxSpin = 0; p.fxLock = false; };
      sfx('fast_travel', { vol: .5 });
      p.fxLock = true; p.fxLift = 0; p.fxSpin = 0;
      (g.updaters ||= []).push({ fn: (dt) => {
        if (done) return false;
        if (!g.player || g.player !== p) { end(); resolvePeak(false); return false; }
        const half = SPIN_T / 2;
        if (!released) { t = Math.min(t + dt, half); if (t >= half) { if (!peak.settled) { peak.settled = true; resolvePeak(true); } hold += dt; if (hold > 8) { end(); resolvePeak(false); return false; } } } // (waits at the top for the server)
        else t = Math.min(SPIN_T, t + dt);
        const u = Math.min(1, t / SPIN_T), e = u * u * (3 - 2 * u);
        p.fxSpin = e * Math.PI * 2; p.fxLift = JUMP_H * 4 * u * (1 - u);
        p.inv = Math.max(p.inv, .2);
        if (!released || t < SPIN_T) {
          if (Math.random() < .6) g.fx?.spawn(new THREE.Vector3(p.pos.x + (Math.random() - .5) * .8, p.pos.y + p.fxLift + .2 + Math.random() * 1.3, p.pos.z + (Math.random() - .5) * .8), 1, { colors: u < .5 ? ['#e2ad48', '#fbe7a1'] : ['#34d1bf', '#bff6ee'], speed: .5, life: .45, gravity: -1, size: .11 });
        }
        if (released && t >= SPIN_T) { end(); p.inv = Math.max(p.inv, .3); if (g.cam) g.cam.kick = 1; return false; }
        return true;
      } });
      return {
        peak,
        land(ok) { if (done) return; released = true; if (ok) this.flash(); },
        abort() { if (done) return; end(); resolvePeak(false); },
        flash() { const q = new THREE.Vector3(p.pos.x, p.pos.y + p.fxLift + 1, p.pos.z); sfx('levelup', { vol: .7 }); g.fx?.spawn(q, 30, { colors: ['#fbe7a1', '#e2ad48', '#34d1bf', '#ffffff'], speed: 3.2, life: .7, gravity: -1, spread: 1 }); },
      };
    },
    switchEnd(ok) { // (no animation: the tests' instant switch)
      const p = g.player; if (!ok || !p || !g.fx) return;
      sfx('levelup', { vol: .7 });
      g.fx.spawn(new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), 36, { colors: ['#fbe7a1', '#e2ad48', '#34d1bf'], speed: 4, life: .9, gravity: -2, spread: 1.2 });
      g.cfx?.levelBurst?.(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z));
    },
  };

  g.jobsUi = {
    secondOath, refresh() { jobBar(); setBtn(); },
    letheDone: () => t(UX.letheDone),
  };
  return g.jobsUi;
}
