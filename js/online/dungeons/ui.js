// BETA ONLINE: PARTY DUNGEONS, what the player sees of them on the screen (every line from texts.js, in he / en / es; the layout
// is the same in every language, only the text runs right to left in Hebrew):
//   infoWindow(...)   the NPC's window at the lobby: the dungeon, its levels, the party with each member's level and place,
//                     what to beware of, the reward, and the way in (or the refusal, naming the member)
//   hud(g)            inside: the objective panel (room, goal, progress), the boss's phase strip on the boss bar (js/boss.js
//                     bossBar), the phase banner, and the reward screen
import { t, LANG } from '../../i18n.js';
import { ITEMS, WEAPONS, GEAR, itemOf, forgedWeapon } from '../../weapons.js';
import { bossBar } from '../../boss.js';
import { gameWindow, putIcon, onlineCss } from '../inspect.js';
import { DX, ROOM, ENTRY_TEXT, RARITY_TX, fill, entryLine } from './texts.js';
import { OBJ, DUNGEONS } from './data.js';
import { DG } from './rules.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tf = (o, v) => fill(t(o), v);

const CSS = `
/* Roy 09.11: the dungeon's window (the warden's) is a landscape plate in the MIDDLE of the screen: the dungeon on the left, the party and the
   way in on the right; each column scrolls inside it when the screen is small. The reward window is a narrower plate, centred the same way. */
.sowin.dgwin { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(920px, 92vw); height: auto; max-height: min(520px, 80vh); direction: ltr; box-sizing: border-box; }
.sowin.dgwin.dgrw { width: min(520px, 92vw); max-height: min(560px, 86vh); }
.dgwin .sobody { padding: 8px 14px 12px; display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 8px 18px; min-height: 0; overflow: hidden; }
.dgwin .dg-col { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; overflow-y: auto; padding-inline-end: 4px; scrollbar-width: thin; }
.dgrw .sobody { display: flex; flex-direction: column; overflow-y: auto; }
@media (max-width: 560px) { .sowin.dgwin { width: calc(100vw - 16px); max-height: calc(100vh - 16px); } .dgwin .sobody { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; } .dgwin .dg-col { flex: none; overflow: visible; padding-inline-end: 0; } }
.dgwin p, .dgwin li, .dgwin .dg-row span { unicode-bidi: plaintext; }
.dgwin .dg-blurb { margin: 0; font: 500 13px/1.4 var(--font-body); color: var(--parch-2); }
.dgwin .dg-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.dgwin .dg-tag { padding: 3px 8px; border-radius: 8px; background: rgba(0,0,0,.28); box-shadow: inset 0 0 0 1px rgba(226,173,72,.3); font: 600 12px/1.2 var(--font-body); color: var(--parch-hi); unicode-bidi: plaintext; }
.dgwin .dg-tag.lv { color: var(--gold); }
.dgwin h3 { margin: 4px 0 0; font: 700 13px/1.2 var(--font-body); color: var(--gold); unicode-bidi: plaintext; }
.dgwin ul { margin: 0; padding-inline-start: 18px; display: flex; flex-direction: column; gap: 3px; font: 500 12px/1.35 var(--font-body); color: var(--parch-2); }
.dgwin .dg-party { display: flex; flex-direction: column; gap: 3px; }
.dgwin .dg-row { display: flex; align-items: center; gap: 8px; padding: 3px 8px; border-radius: 8px; background: rgba(0,0,0,.2); font: 600 12px/1.2 var(--font-body); color: var(--parch-hi); }
.dgwin .dg-row .lv { font: 400 12px/1 var(--font-num); color: var(--gold); min-width: 40px; }
.dgwin .dg-row .st { margin-inline-start: auto; font-weight: 500; color: #9ff3e6; }
.dgwin .dg-row.bad .lv, .dgwin .dg-row .st.bad { color: #ffb9ae; }
.dgwin .dg-row .st.warn { color: #ffe08a; }
.dgwin .dg-act { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dgwin .dg-act .sobtn { min-height: 34px; min-width: 140px; }
.dgwin .dg-act .sobtn:disabled { opacity: .45; cursor: not-allowed; }
.dgwin .dg-note { min-height: 18px; margin: 0; font: 600 12px/1.35 var(--font-body); color: var(--parch-2); }
.dgwin .dg-note.err { color: #ffb9ae; } .dgwin .dg-note.ok { color: #9ff3e6; }
.dgwin .dg-others { display: flex; flex-direction: column; gap: 2px; font: 500 12px/1.3 var(--font-body); color: var(--parch-3); }
.dgwin .dg-others div { display: flex; gap: 8px; unicode-bidi: plaintext; } .dgwin .dg-others em { margin-inline-start: auto; font-style: normal; color: var(--parch-3); }
.dgwin .dg-rw { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 6px; }
.dgwin .dg-it { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-radius: 10px; background: rgba(0,0,0,.25); box-shadow: inset 0 0 0 1px rgba(226,173,72,.25); font: 600 12px/1.2 var(--font-body); color: var(--parch-hi); }
.dgwin .dg-it .tic { width: 32px; height: 32px; flex: none; background: center / 32px 32px no-repeat; image-rendering: pixelated; }
.dgwin .dg-it.g1 { box-shadow: inset 0 0 0 2px #b070ff; } .dgwin .dg-it.g2 { box-shadow: inset 0 0 0 2px #ffc040; }
.dgwin .dg-it.none { opacity: .7; font-style: italic; } .dgwin .dg-it.none .tic { width: 0; }
.dgwin .dg-it span { unicode-bidi: plaintext; }
#dg-obj { position: absolute; left: 50%; transform: translateX(-50%); top: calc(var(--saT, 0px) + 64px); z-index: 11; pointer-events: none; max-width: min(420px, calc(100vw - 32px));
  padding: 6px 14px 7px; border-radius: 10px; background: rgba(20, 12, 10, .62); box-shadow: inset 0 0 0 1px rgba(226,173,72,.35); text-align: center; color: var(--parch-hi); text-shadow: 0 1px 0 #000; }
#dg-obj.low { top: calc(var(--saT, 0px) + 142px); }
#dg-obj b { display: block; font: 700 12px/1.2 var(--font-body); color: var(--gold); letter-spacing: .04em; unicode-bidi: plaintext; }
#dg-obj span { display: block; font: 600 14px/1.3 var(--font-body); unicode-bidi: plaintext; }
#dg-obj em { display: block; font: 400 12px/1.3 var(--font-num); font-style: normal; color: #ffe08a; unicode-bidi: plaintext; }
#dg-obj:empty, #dg-obj.hidden { display: none; }
.bossbar .dg-ph { display: flex; gap: 6px; align-items: center; font: 600 12px/1 var(--font-body); color: var(--parch-2); text-shadow: var(--outline); }
.bossbar .dg-ph i { width: 10px; height: 10px; transform: rotate(45deg); background: rgba(255,255,255,.2); box-shadow: inset 0 0 0 1px var(--bronze-hi); }
.bossbar .dg-ph i.on { background: var(--gold); } .bossbar .dg-ph i.rage { background: #ff4a3a; }
.bossbar .dg-ph span { unicode-bidi: plaintext; } .bossbar .dg-ph span.rage { color: #ff8a7a; }
.bossbar .dg-tick { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #ffe08a; opacity: .8; }
.bossbar.dg-wait .bb-fill { animation: dgwait 1s steps(2) infinite; }
.bossbar.dg-agony .bb-fill { background: linear-gradient(#e8a0ff 0 3px, #8a2ad0 3px); transition: width .25s linear; animation: dgagony .8s ease-in-out infinite alternate; } .bossbar.dg-agony .bb-ghost { opacity: 0; } @keyframes dgagony { to { filter: brightness(1.45); } }
.bossbar .dg-ph span.agony { color: #f0c0ff; font-weight: 700; } /* (pq172: the death throes: the bar runs down with the seconds left) */ @keyframes dgwait { 50% { filter: brightness(1.6); } }
@media (max-width: 640px) { #dg-obj.low { top: calc(var(--saT, 0px) + 100px); } #dg-obj span { font-size: 13px; } }
@media (prefers-reduced-motion: reduce) { .bossbar.dg-wait .bb-fill, .bossbar.dg-agony .bb-fill { animation: none; } }
`;
export function dungeonCss() {
  if (typeof document === 'undefined' || document.getElementById('so-dg-css')) return;
  onlineCss();
  const s = document.createElement('style'); s.id = 'so-dg-css'; s.textContent = CSS; document.head.appendChild(s);
}

// ------------------------------------------------------------------ the NPC's window
// view: { d, party: [{id, name, level, here, online, me, leader}], leader, live (an instance of hers / her party's already open),
// local (no server) }; act(kind) -> Promise<{ok, code, who, ...}>: kind 'enter'
export function infoWindow(g, view, act) {
  dungeonCss();
  const { d } = view, npc = t(d.npc);
  const W = gameWindow({ id: 'dg-info', title: t(d.name), cls: 'dgwin', onClose: () => { if (g._dgWin === W) g._dgWin = null; } });
  g._dgWin?.close(); g._dgWin = W;
  W.sub.textContent = npc;
  const party = view.party?.length ? view.party : null;
  const row = (m) => {
    const low = m.level < d.lv.min, high = m.level > d.lv.max, st = m.online === false ? ['bad', t(DX.offline)] : m.here === false ? ['warn', t(DX.away)] : ['', t(DX.here)];
    return `<div class="dg-row${low || high ? ' bad' : ''}"><span class="lv">Lv ${esc(m.level)}</span><span>${esc(m.name)}${m.leader ? ' ★' : ''}</span><span class="st ${st[0]}">${esc(st[1])}</span></div>`;
  };
  const others = DUNGEONS.filter((x) => x.id !== d.id).map((x) => `<div><span>${esc(t(x.name))}</span><em>${esc(tf(DX.levels, x.lv))}${x.built ? '' : ' · ' + esc(t(DX.sealed))}</em></div>`).join('');
  const lead = !party || view.leader, n = party ? party.length : 1;
  const label = view.live ? t(DX.join) : party ? tf(DX.enterParty, { n }) : t(DX.enterSolo);
  // (two columns: the dungeon on the left, the party and the way in on the right)
  W.body.innerHTML = `
    <div class="dg-col dg-left">
    <p class="dg-blurb">${esc(t(d.blurb))}</p>
    <div class="dg-tags"><span class="dg-tag lv">${esc(tf(DX.levels, d.lv))}</span><span class="dg-tag">${esc(tf(DX.recParty, { n: d.recParty }))}</span><span class="dg-tag">${esc(tf(DX.cap, { cap: DG.cap }))}</span><span class="dg-tag">${esc(t(DX.difficulty))} ${'◆'.repeat(d.difficulty)}${'◇'.repeat(5 - d.difficulty)}</span></div>
    <p class="dg-blurb">${esc(tf(DX.bossIs, { boss: t(d.boss) }))} — ${esc(t(d.title))}</p>
    ${d.warn?.length ? `<h3>${esc(t(DX.warnings))}</h3><ul>${d.warn.map((w) => `<li>${esc(t(w))}</li>`).join('')}</ul>` : ''}
    ${d.pqx?.invert ? `<label class="dg-blurb"><input type="checkbox" data-a="noinv"${noInvert() ? ' checked' : ''}> ${esc(t(NOINVERT_TX))}</label>` : ''}
    <p class="dg-blurb">${esc(d.loot?.gear ? tf(DX.rewardsLoot, { a: d.loot.gear.lvl[0], b: d.loot.gear.lvl[1] }) : tf(DX.rewards, { lv: d.reward?.gearLv ?? '' }))}</p>
    </div>
    <div class="dg-col dg-right">
    <h3>${esc(party ? t(DX.partyH) : t(DX.solo))}</h3>
    <div class="dg-party">${(party || [view.me]).filter(Boolean).map(row).join('')}</div>
    <p class="dg-blurb">${esc(tf(DX.gatherHint, { npc }))}</p>
    <div class="dg-act"><button type="button" class="sobtn" data-a="enter"${d.built && (lead || view.live) ? '' : ' disabled'}>${esc(d.built ? label : t(DX.sealed))}</button></div>
    <p class="dg-note" role="status" aria-live="polite">${!d.built ? esc(t(ENTRY_TEXT.DUNGEON_CLOSED)) : !lead && !view.live ? esc(t(ENTRY_TEXT.NOT_LEADER)) : view.local ? esc(t(DX.local)) : ''}</p>
    <h3>${esc(t(DX.others))}</h3><div class="dg-others">${others}</div>
    </div>`;
  const note = W.body.querySelector('.dg-note'), btn = W.body.querySelector('[data-a=enter]');
  W.body.querySelector('[data-a=noinv]')?.addEventListener('change', (e) => {
    try { e.target.checked ? localStorage.setItem(NOINVERT_KEY, '1') : localStorage.removeItem(NOINVERT_KEY); } catch {}
  });
  btn?.addEventListener('click', async () => {
    if (btn.disabled) return; btn.disabled = true; note.className = 'dg-note ok'; note.textContent = t(DX.opening);
    let r; try { r = await act('enter'); } catch (e) { r = { ok: false, code: e?.code || 'SERVICE' }; }
    if (r?.ok) { W.close(); return; }
    note.className = 'dg-note err'; note.textContent = entryLine(r?.code, r, d, LANG, npc); btn.disabled = false;
  });
  setTimeout(() => btn?.focus?.(), 30);
  return W;
}

// ------------------------------------------------------------------ inside
export function dungeonHud(g) {
  dungeonCss();
  let el = null, bar = null, ph = null, last = '';
  const api = {
    // the objective: room, goal, a line of progress (wave, winch, ready...)
    objective(room, goal, extra = '') {
      if (!el) { el = document.createElement('div'); el.id = 'dg-obj'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); (document.getElementById('ui') || document.body).appendChild(el); }
      const k = [LANG, room, goal, extra].join('|'); if (k === last) return; last = k;
      el.innerHTML = `<b>${esc(t(ROOM[room] || { en: room }))}</b>${goal ? `<span>${esc(t(OBJ[goal] || goal))}</span>` : ''}${extra ? `<em>${esc(extra)}</em>` : ''}`;
      el.classList.toggle('low', !!(bar && !bar.hidden));
    },
    // the boss bar (js/boss.js), with this dungeon's phase strip and its thresholds on the bar
    boss(e, d) {
      bar = bossBar(e.T.name, d ? d.title : { en: '' });
      if (!bar.querySelector('.dg-ph')) { ph = document.createElement('div'); ph.className = 'dg-ph'; bar.appendChild(ph); } else ph = bar.querySelector('.dg-ph');
      bar.querySelectorAll('.dg-tick').forEach((x) => x.remove());
      const fr = bar.querySelector('.bb-frame'); bar.querySelector('.bb-mark')?.setAttribute('hidden', '');
      for (const P of e.B.phases.slice(1)) { const tk = document.createElement('i'); tk.className = 'dg-tick'; tk.style.left = (P.at * 100).toFixed(1) + '%'; fr?.appendChild(tk); }
      bar._dg = true; el?.classList.add('low');
      return bar;
    },
    bossHp(e, { wait = false, agony = null, agonyDur = 20, agonyText = '' } = {}) {
      if (!bar) return; const k = agony != null ? Math.max(0, agony / (agonyDur || 20)) : Math.max(0, e.hp / e.maxHp); // (pq172: in its death throes the bar is the time it has left)
      const f = bar.querySelector('.bb-fill'), gh = bar.querySelector('.bb-ghost');
      if (f) f.style.width = (k * 100).toFixed(1) + '%';
      if (gh) { const was = parseFloat(gh.style.width) || 100; gh.style.width = Math.max(k * 100, was - .4).toFixed(1) + '%'; }
      bar.classList.toggle('dg-wait', !!wait); bar.classList.toggle('dg-agony', agony != null);
      const P = e.B.phases, cur = e.ph || 0, soft = e.fightT > (e.B.soft?.from ?? 1e9);
      const key = [LANG, cur, soft, wait, agonyText].join('|');
      if (ph && ph._k !== key && agonyText) { ph._k = key; ph.innerHTML = `<i class="rage"></i><span class="agony">${esc(agonyText)}</span>`; }
      else if (ph && ph._k !== key) {
        ph._k = key;
        const rage = !!P[cur]?.enrage;
        ph.innerHTML = P.map((_, i) => `<i class="${i <= cur ? (P[i].enrage ? 'rage' : 'on') : ''}"></i>`).join('') +
          `<span class="${rage ? 'rage' : ''}">${esc(tf(DX.phase, { n: cur + 1 }))}${rage ? ' · ' + esc(t(DX.enraged)) : ''}${soft ? ' · ' + esc(t(DX.wrath)) : ''}${wait ? ' · ' + esc(t(DX.waitServer)) : ''}</span>`;
      }
    },
    bossGone() { if (bar && bar._dg) { const b = bar; b.classList.add('gone'); const tok = b.tok; setTimeout(() => { if (b.tok === tok) b.hidden = true; }, 900); bar._dg = false; } bar = null; el?.classList.remove('low'); },
    // a phase change: the big banner every page shows at once
    banner(title, line) { g.ui?.discover?.(title, line); },
    // the reward screen: what came, the note that it is hers alone, Close / Leave
    reward(r, { again = false, onLeave = null } = {}) {
      const W = gameWindow({ id: 'dg-reward', title: t(DX.rewardH), cls: 'dgwin dgrw' });
      const items = [];
      if (r.exp) items.push({ txt: tf(DX.exp, { n: r.exp }), icon: null });
      if (r.drachma) items.push({ txt: tf(DX.drachma, { n: r.drachma }), id: 'drachma' });
      for (const [id, n] of r.items || []) items.push({ id, txt: `${nameOf(id)} ×${n}` });
      if (r.gearId) items.push({ id: r.gearId, txt: nameOf(r.gearId) + (r.gear?.rarity ? ` · ${t(RARITY_TX[r.gear.rarity] || RARITY_TX.common)}` : ''), grade: r.gear?.grade || 0 });
      else if ('gear' in r && !r.gear) items.push({ txt: t(DX.noGear), icon: null, none: true });
      W.body.innerHTML = `<p class="dg-note ok">${esc(t(again ? DX.rewardAgain : DX.victory))}</p>
        <p class="dg-blurb">${esc(t(DX.lootH))}</p><div class="dg-rw">${items.map((it, i) => `<div class="dg-it g${it.grade || 0}${it.none ? ' none' : ''}" data-i="${i}"><i class="tic"></i><span>${esc(it.txt)}</span></div>`).join('')}</div>
        <p class="dg-blurb">${esc(t(DX.rewardNote))}</p>
        <div class="dg-act"><button type="button" class="sobtn" data-a="ok">${esc(t(DX.close))}</button>${onLeave ? `<button type="button" class="sobtn" data-a="leave">${esc(t(DX.leave))}</button>` : ''}</div>`;
      items.forEach((it, i) => { const ic = W.body.querySelector(`[data-i="${i}"] .tic`); if (ic && it.id) putIcon(ic, it.id); else if (ic && !it.none) ic.style.backgroundImage = 'var(--pi-star)'; });
      W.body.querySelector('[data-a=ok]').addEventListener('click', () => W.close());
      W.body.querySelector('[data-a=leave]')?.addEventListener('click', () => { W.close(); onLeave?.(); });
      setTimeout(() => W.body.querySelector('[data-a=ok]')?.focus(), 30);
      return W;
    },
    dispose() { el?.remove(); el = null; api.bossGone(); last = ''; },
    get el() { return el; },
  };
  return api;
}
export function nameOf(id) {
  const r = ITEMS[id] || WEAPONS[id] || GEAR[id] || (() => { try { return forgedWeapon(id) || itemOf(id); } catch { return null; } })();
  return r?.name ? t(r.name) : String(id);
}

// the accessibility switch of the dungeons whose steps can reverse (d.pqx.invert): a visual signal only
export const NOINVERT_KEY = 'so.pq.noinvert';
const NOINVERT_TX = { he: "נגישות: בלי היפוך צעדים (רק אות חזותי)", en: "Accessibility: no reversed steps (a visual signal only)", es: "Accesibilidad: sin pasos invertidos (solo una señal visual)" };
export const noInvert = () => {
  try { return localStorage.getItem(NOINVERT_KEY) === '1'; } catch { return false; }
};
