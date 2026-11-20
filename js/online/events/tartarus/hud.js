// BETA ONLINE, SPECIAL EVENT "TARTARUS": what the player reads on the screen (Roy 19.11; the reference HUD of the spec: the
// boss's bar with its phase lines, the clock, the chosen (up to 20: two columns past ten), the notices). Plain DOM over the game's canvas: no draw call of the 3D
// scene. Every line is texts.js (he / en / es); the layout is never mirrored, only the text lines run right to left in Hebrew.
// It writes to the page only when a value on it changed (no layout work in a frame that has nothing new).
//   tartarusHud() -> { announce(v), fight(v), flashText(text, cls, ms), result(text, cls), hide(), dispose() }
import { t } from '../../../i18n.js';
import { TT, PHASE, siteById } from './core.js';
import { TX, fill } from './texts.js';

const CSS = `
#tthud { position: fixed; inset: 0; pointer-events: none; z-index: 40; direction: ltr; font-family: var(--font-body, system-ui, sans-serif); color: #f4e6c8; }
#tthud .tt-top { position: absolute; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 38px); transform: translateX(-50%); width: min(540px, 56vw); display: none; flex-direction: column; align-items: center; gap: 4px; text-align: center; }
#tthud .tt-top.on { display: flex; }
#tthud .tt-plate { width: 100%; box-sizing: border-box; padding: 8px 14px 9px; border-radius: 10px; background: linear-gradient(180deg, rgba(26,12,14,.9), rgba(12,7,10,.86)); box-shadow: inset 0 0 0 1px rgba(255,122,34,.55), 0 4px 18px rgba(0,0,0,.55); }
#tthud .tt-title { font-weight: 800; font-size: 17px; letter-spacing: .08em; color: #ffb040; text-shadow: 0 0 10px rgba(255,90,30,.7), 0 2px 0 #000; }
#tthud .tt-clock { font: 400 34px/1.05 var(--font-num, monospace); color: #fff2cf; text-shadow: 0 0 12px rgba(255,90,30,.8), 0 2px 0 #000; font-variant-numeric: tabular-nums; }
#tthud .tt-line { font-size: 13px; line-height: 1.35; color: #e8d8b8; unicode-bidi: plaintext; }
#tthud .tt-line.hot { color: #ffd070; font-weight: 700; }
#tthud .tt-line.violet { color: #d3b6ff; font-weight: 700; }
#tthud .tt-line.gold { color: #ffe08a; font-weight: 700; }
#tthud .tt-row { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
#tthud .tt-name { font-weight: 800; font-size: 15px; letter-spacing: .06em; color: #ffb040; text-shadow: 0 2px 0 #000; unicode-bidi: plaintext; }
#tthud .tt-phase { font-size: 12px; color: #e8d8b8; unicode-bidi: plaintext; }
#tthud .tt-time { font: 400 15px/1 var(--font-num, monospace); color: #fff2cf; font-variant-numeric: tabular-nums; }
#tthud .tt-bar { position: relative; height: 14px; margin-top: 5px; border-radius: 4px; background: #1a0d10; box-shadow: inset 0 0 0 1px rgba(0,0,0,.9), 0 0 0 1px rgba(255,176,64,.5); overflow: hidden; }
#tthud .tt-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; transform-origin: 0 50%; background: linear-gradient(180deg, #ff8a3a, #c8261c 60%, #7a1210); }
#tthud .tt-fill.sh { background: linear-gradient(180deg, #c9a4ff, #7a4ad8 60%, #3a1f7a); }
#tthud .tt-mark { position: absolute; top: 0; bottom: 0; width: 2px; background: rgba(0,0,0,.75); box-shadow: 1px 0 0 rgba(255,224,138,.55); }
#tthud .tt-pct { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font: 400 11px/1 var(--font-num, monospace); color: #fff; text-shadow: 0 1px 0 #000, 0 0 3px #000; }
#tthud .tt-roster { position: absolute; right: max(8px, env(safe-area-inset-right)); top: 150px; width: 176px; display: none; flex-direction: column; gap: 2px; padding: 6px 8px; border-radius: 8px; background: rgba(12,7,10,.72); box-shadow: inset 0 0 0 1px rgba(255,122,34,.35); }
#tthud .tt-roster.on { display: flex; }
#tthud .tt-roster.many.on { display: grid; grid-template-columns: 1fr 1fr; column-gap: 10px; width: 300px; }
#tthud .tt-roster.many .h { grid-column: 1 / -1; }
#tthud .tt-roster.many .r { font-size: 11px; }
#tthud .tt-roster .h { font-weight: 700; font-size: 11px; color: #ffb040; letter-spacing: .06em; }
#tthud .tt-roster .r { display: flex; gap: 6px; font-size: 12px; line-height: 1.3; }
#tthud .tt-roster .r .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; unicode-bidi: plaintext; }
#tthud .tt-roster .r .l { color: #ffe08a; font-family: var(--font-num, monospace); }
#tthud .tt-roster .r.me .n { color: #9ff3e6; font-weight: 700; }
#tthud .tt-roster .r.off { opacity: .5; }
#tthud .tt-roster .r.dn .n { color: #ffb9ae; text-decoration: line-through; }
#tthud .tt-big { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%); display: none; font-weight: 900; font-size: min(72px, 11vw); letter-spacing: .1em; white-space: nowrap; color: #fff2cf; text-shadow: 0 0 26px rgba(255,90,30,.95), 0 4px 0 #000; unicode-bidi: plaintext; }
#tthud .tt-big.on { display: block; animation: ttpop .5s ease-out; }
#tthud .tt-big.gold { color: #ffe9a8; text-shadow: 0 0 26px rgba(255,208,112,.95), 0 4px 0 #000; }
#tthud .tt-big.dim { color: #cfc0c8; text-shadow: 0 0 18px rgba(120,80,160,.8), 0 4px 0 #000; font-size: min(44px, 7vw); }
@keyframes ttpop { from { transform: translate(-50%, -50%) scale(1.5); opacity: 0; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { #tthud .tt-big.on { animation: none; } }
@media (max-width: 700px) { #tthud .tt-top { width: 92vw; top: 54px; } #tthud .tt-roster { top: auto; bottom: 150px; width: 140px; } #tthud .tt-roster.many.on { width: min(300px, 70vw); } #tthud .tt-clock { font-size: 26px; } #tthud .tt-title { font-size: 13px; } }
`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

export function tartarusHud() {
  if (!document.getElementById('tthud-css')) { const st = document.createElement('style'); st.id = 'tthud-css'; st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement('div'); root.id = 'tthud';
  root.innerHTML = `<div class="tt-top" data-k="ann"><div class="tt-plate"><div class="tt-title" data-k="title"></div><div class="tt-clock" data-k="clock"></div><div class="tt-line" data-k="where"></div><div class="tt-line" data-k="rule"></div><div class="tt-line hot" data-k="ring"></div></div></div>
<div class="tt-top" data-k="boss"><div class="tt-plate"><div class="tt-row"><span class="tt-name" data-k="name"></span><span class="tt-phase" data-k="phase"></span><span class="tt-time" data-k="time"></span></div>
<div class="tt-bar"><div class="tt-fill" data-k="fill"></div><div class="tt-mark" style="left:75%"></div><div class="tt-mark" style="left:50%"></div><div class="tt-mark" style="left:25%"></div><div class="tt-mark" style="left:${TT.seal.frac * 100}%"></div><div class="tt-pct" data-k="pct"></div></div>
<div class="tt-line" data-k="note"></div></div></div>
<div class="tt-roster" data-k="roster"></div><div class="tt-big" data-k="big"></div>`;
  document.body.appendChild(root);
  const el = {}; for (const n of root.querySelectorAll('[data-k]')) el[n.dataset.k] = n;
  const last = {};
  const text = (k, s) => { if (last[k] !== s) { last[k] = s; el[k].textContent = s; } };
  const cls = (k, c) => { if (last[k + '#'] !== c) { last[k + '#'] = c; el[k].className = c; } };
  const show = (k, on) => { if (last[k + '!'] !== on) { last[k + '!'] = on; el[k].classList.toggle('on', on); } };
  let bigT = null;
  const H = {
    // the notice: the name, the clock, the place, the rule, where she stands
    announce(v, nowMs, { inRing, dist }) {
      show('ann', true); show('boss', false); show('roster', false);
      const S = siteById(v.site), left = (v.lock_at - nowMs) / 1000;
      text('title', left > 0 ? t(TX.incoming) : t(TX.opening)); text('clock', left > 0 ? mmss(left) : '');
      text('where', fill(t(TX.at), { site: S ? t(S.name) : v.site })); text('rule', fill(t(TX.rule), { n: TT.maxPlayers }));
      text('ring', dist > 150 ? fill(t(TX.far), { m: Math.round(dist / 10) * 10 }) : fill(t(inRing ? TX.inRing : TX.outRing), { k: v.attendees | 0 }));
    },
    // the fight: the bar, the phase, the clock, the notices, the chosen
    fight(v, nowMs, { chosen, me, stage }) {
      show('ann', false); show('boss', true); show('roster', true);
      const frac = v.boss_hp > 0 ? v.hp_left / v.boss_hp : 1, pct = Math.max(0, Math.round(frac * 1000) / 10), sh = !!v.shield?.up;
      text('name', t(TX.boss)); text('phase', stage === 'erupt' ? t(TX.opening) : ['I', 'II', 'III', 'IV'][v.phase | 0] + ' · ' + t(PHASE[v.phase | 0].name));
      text('time', stage === 'erupt' ? mmss((v.fight_at - nowMs) / 1000) : mmss(TT.fightMaxS - (nowMs - v.fight_at) / 1000));
      const w = 'scaleX(' + Math.max(0, Math.min(1, frac)).toFixed(3) + ')'; if (last.fill !== w) { last.fill = w; el.fill.style.transform = w; }
      cls('fill', sh ? 'tt-fill sh' : 'tt-fill'); text('pct', pct.toFixed(1) + '%');
      let note = '', c = 'tt-line';
      if (stage === 'erupt') { note = t(chosen ? TX.chosen : TX.notChosen); c = 'tt-line hot'; }
      else if (v.seal) { const k = Math.floor((nowMs - v.seal.at) / 1000 / TT.seal.windowS), left = TT.seal.windowS - ((nowMs - v.seal.at) / 1000 - k * TT.seal.windowS); note = fill(t(TX.seal), { s: Math.max(0, Math.ceil(left)) }); c = 'tt-line gold'; }
      else if (sh) { note = fill(t(TX.shield), { s: Math.max(0, Math.ceil(((v.shield.until || nowMs) - nowMs) / 1000)) }); c = 'tt-line violet'; }
      else if (v.gate_until && nowMs < v.gate_until) note = t(TX.gate);
      else if (!chosen) { note = t(TX.spectator); c = 'tt-line hot'; }
      text('note', note); cls('note', c);
      let key = ''; for (const r of v.roster || []) key += r.id + (r.alive ? 1 : 0) + (r.here ? 1 : 0) + ';';
      if (last.roster !== key) {
        last.roster = key; el.roster.classList.toggle('many', (v.roster || []).length > 10);
        el.roster.innerHTML = `<div class="h">${(v.roster || []).length} / ${TT.maxPlayers}</div>` + (v.roster || []).map((r) => `<div class="r${r.id === me ? ' me' : ''}${r.here ? '' : ' off'}${r.alive ? '' : ' dn'}"><span class="l">${r.level | 0}</span><span class="n">${esc(r.name)}</span><span>${r.here ? (r.alive ? '' : esc(t(TX.down))) : esc(t(TX.away))}</span></div>`).join('');
      }
    },
    // after the seal: the bar stays empty, the note counts the rare spoils' window
    after(v, nowMs, { chosen }) {
      show('ann', false); show('boss', true); show('roster', true);
      text('name', t(TX.boss)); text('phase', t(TX.sealed)); text('time', ''); if (last.fill !== 'scaleX(0)') { last.fill = 'scaleX(0)'; el.fill.style.transform = 'scaleX(0)'; } text('pct', '0%');
      const left = Math.ceil(TT.lootWindowS - (nowMs - v.done_at) / 1000), open = (v.premium || []).some((p) => !p.taken);
      text('note', chosen && open && left > 0 ? fill(t(TX.premium), { s: left }) : ''); cls('note', 'tt-line gold');
    },
    big(s, c = '', ms = 3200) { el.big.className = 'tt-big'; void el.big.offsetWidth; el.big.textContent = s; el.big.className = 'tt-big on ' + c; clearTimeout(bigT); bigT = setTimeout(() => { el.big.className = 'tt-big'; }, ms); },
    hide() { show('ann', false); show('boss', false); show('roster', false); },
    dispose() { clearTimeout(bigT); root.remove(); },
  };
  return H;
}
