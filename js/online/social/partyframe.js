// BETA ONLINE (Roy 2.11: "If I'm in a party, a dedicated party window opens, at 80% opacity, with the HP and mana bars of
// the people with me in the party, at the top left"). The party frame: one compact row per other member (job mark, name,
// level, HP bar, MP bar, and a word when they are offline, dead or out of range), on a plum plate at 80% opacity, shown
// by itself while I am in a party with someone and gone when I am alone. It stands at the top left of the screen, and the
// objective and quest panels under it step down to make room (#ui.pf-docked, --pf-h). It is a window like the others
// (js/winmgr.js, passive: it never comes in front of a window and Escape never closes it): dragged by its head it snaps
// to the other windows, and once moved it stays where it was put (the panels go back up).
//
// How the bars travel: the zone channels (js/online/realtime.js) carry a nearby player's HP several times a second, but
// no MP, and nothing at all of a member in another zone. So each member also tells the party its vitals on the party's own
// signed channel (party:<id>, rt.send signs it; js/online/social/rt.js lets only signed messages through):
//   { type: 'vit', h, H, m, M, lv, d, j, zn }   HP / max HP, MP / max MP (whole numbers), level, d: 1 while dead,
//                                                j: the job (warrior | archer | rogue | mage | null), zn: my zone
// sent when something changes by 1% or more (a level, a max, death, the job, the zone: always), at most once every
// PF.every ms, and otherwise as a beat every PF.beat ms; at once when a member joins or is heard from for the first time.
// A member's HP from the zone channel is used where it is fresher. Nothing new on the server: the party channel and its
// policy are Phase I's (server/supabase/migrations/20261029120000_social.sql).
// hpbar130 (Roy 18.11): a member's HP bar 30% bigger (11 -> 14 px, its number 8 -> 10.4 px) with round (pill) ends, the loading bar's look;
// the MP bar and the frame's width are as before.
import { t } from '../../i18n.js';

export const PF = {
  every: 1000,   // ms: the least time between two vitals messages of mine
  beat: 10000,   // ms: a vitals message at least this often while nothing changes
  stale: 30000,  // ms: vitals older than this are not believed (the member is taken as offline unless the server says not)
  answer: 2000,  // ms: someone heard from for the first time hears my vitals at once, at most this often
  range: 120,    // m: farther than this (in my zone) is "out of range"
  tick: 250,     // ms between looks at the game (send, redraw)
};
const L3 = (he, en, es) => ({ he, en, es });
export const PFX = {
  title: L3('פארטי', 'Party', 'Grupo'),
  lv: L3('רמה', 'Lv', 'Nv'),
  off: L3('לא מחובר', 'Offline', 'Desconectado'),
  dead: L3('מת/ה', 'Dead', 'Muerto'),
  far: L3('רחוק', 'Out of range', 'Fuera de alcance'),
  leader: L3('מוביל', 'Leader', 'Líder'),
  hp: L3('חיים', 'HP', 'PV'),
  mp: L3('מאנה', 'MP', 'PM'),
  frame: L3('חלון הפארטי', 'Party frame', 'Marco del grupo'),
};
const JOBS = /^(warrior|archer|rogue|mage)$/;
const JOB_ICON = { warrior: 'sword', archer: 'target', rogue: 'dual', mage: 'bolt' }; // (the game's pixel icons, js/ui.js installArt)
const JOB_NAME = { warrior: L3('לוחם', 'Warrior', 'Guerrero'), archer: L3('קשת', 'Archer', 'Arquero'), rogue: L3('נוכל', 'Rogue', 'Pícaro'), mage: L3('מכשף', 'Mage', 'Mago') };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v, max = 1e9) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : null; };
const CSS_ESC = (s) => (globalThis.CSS?.escape ? globalThis.CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
const jobOf = (s) => { const m = /^(warrior|archer|rogue|mage)/.exec(typeof s === 'string' ? s : ''); return m ? m[1] : null; };

const CSS = `
#partyframe { position: fixed; left: 0; top: 0; z-index: 40; width: 216px; padding: 0 0 6px; border-radius: 12px; color: var(--parch, #e7dcc4);
  background: linear-gradient(180deg, rgba(42, 27, 34, .8), rgba(27, 17, 23, .8)); /* Roy 2.11: the window at 80% opacity (the plate; the bars and names stay solid) */
  box-shadow: 0 0 0 2px rgba(13, 7, 11, .8), inset 0 0 0 1px rgba(226, 173, 72, .45), 0 6px 16px rgba(0, 0, 0, .3);
  font-family: var(--font-body); pointer-events: auto; direction: ltr; user-select: none; }
#partyframe[hidden] { display: none; }
#partyframe.dragging { box-shadow: 0 0 0 2px #0d070b, inset 0 0 0 1px rgba(226, 173, 72, .7), 0 14px 32px rgba(0, 0, 0, .5); }
#partyframe .pfhead { display: flex; align-items: baseline; gap: 8px; padding: 6px 10px 4px; border-bottom: 1px solid rgba(226, 173, 72, .18); cursor: var(--cur-grab, grab); }
#partyframe .pfhead b { font: 700 13px/1 var(--font-title); color: var(--gold, #e2ad48); letter-spacing: .05em; text-shadow: 0 1px 0 #000; }
#partyframe .pfhead span { font: 400 9px/1 var(--font-num); color: var(--parch-3, #a99a85); }
#partyframe ul { list-style: none; margin: 0; padding: 4px 6px 0; display: flex; flex-direction: column; gap: 3px; }
#partyframe .pfrow { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; grid-template-areas: "ic nm lv" "hp hp hp" "mp mp mp"; gap: 2px 6px; align-items: center;
  padding: 4px 6px 5px; border-radius: 8px; background: rgba(255, 255, 255, .035); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .12); }
#partyframe .pfic { grid-area: ic; width: 18px; height: 18px; border-radius: 5px; background: rgba(0, 0, 0, .35) var(--pf-ic, none) center / 12px 12px no-repeat; image-rendering: pixelated; box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .3); }
#partyframe .pfnm { grid-area: nm; min-width: 0; display: flex; align-items: center; gap: 4px; font: 600 12.5px/1.15 var(--font-body); color: var(--parch-hi, #f2e9d3); white-space: nowrap; }
#partyframe .pfnm b { overflow: hidden; text-overflow: ellipsis; font-weight: 700; }
#partyframe .pfnm .crown { flex: none; width: 11px; height: 8px; background: var(--gold, #e2ad48); clip-path: polygon(0 100%, 0 20%, 25% 55%, 50% 0, 75% 55%, 100% 20%, 100% 100%); }
#partyframe .pflv { grid-area: lv; font: 400 9px/1 var(--font-num); color: var(--gold, #e2ad48); white-space: nowrap; }
#partyframe .pfst { display: none; font: 600 9.5px/1 var(--font-body); color: var(--parch-3, #a99a85); font-style: italic; white-space: nowrap; }
#partyframe .pfbar { position: relative; height: 9px; border-radius: 4px; overflow: hidden; background: #2a1014; box-shadow: inset 0 0 0 1px #150c11; }
#partyframe .pfbar.hp { grid-area: hp; height: 14px; border-radius: 7px; } /* hpbar130 (Roy 18.11: "the HP of the characters in a party: 30% bigger, with rounded
   ends on the sides, our standard"): 11 -> 14 px tall, its ends round as the game's pill bar (the loading bar: 14 px, radius 7, the fill rounded too) */
#partyframe .pfbar.hp i { border-radius: 7px; }
#partyframe .pfbar.hp em { font-size: 10.4px; } /* (its number 30% bigger with it: 8 -> 10.4 px) */
#partyframe .pfbar.mp { grid-area: mp; height: 6px; background: #0f1a33; }
#partyframe .pfbar i { position: absolute; inset: 0 auto 0 0; width: 0; transition: width .25s ease-out; }
#partyframe .pfbar.hp i { background: linear-gradient(var(--hp-hi, #e8604f), var(--hp, #bd2b2b)); }
#partyframe .pfbar.mp i { background: linear-gradient(var(--mp-hi, #74aaff), var(--mp, #2f6fd0)); }
#partyframe .pfbar em { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font: 400 8px/1 var(--font-num); font-style: normal; color: #fff; text-shadow: 0 1px 0 #000, 0 0 2px #000; }
#partyframe .pfbar.none i { width: 0 !important; }
#partyframe .pfbar.none { opacity: .45; }
#partyframe .pfrow.low .pfbar.hp i { animation: pflow 1s steps(2) infinite; }
@keyframes pflow { 50% { filter: brightness(1.5); } }
#partyframe .pfrow.off, #partyframe .pfrow.far { opacity: .6; }
#partyframe .pfrow.off .pfbar, #partyframe .pfrow.dead .pfbar { filter: grayscale(1); }
#partyframe .pfrow.dead .pfnm b { color: #c98a80; text-decoration: line-through rgba(201, 138, 128, .6); }
#partyframe .pfrow:is(.off, .dead, .far) .pflv { display: none; }
#partyframe .pfrow:is(.off, .dead, .far) .pfst { display: block; grid-area: lv; }
#partyframe .pfrow.dead .pfst { color: #e8604f; }
@media (prefers-reduced-motion: reduce) { #partyframe .pfbar i { transition: none; } #partyframe .pfrow.low .pfbar.hp i { animation: none; } }
/* the objective and quest panels step down under the frame while it stands in its place at the top left */
#ui.pf-docked .hud-start { top: calc(10px + var(--saT, 0px) + var(--pf-h, 0px)); }
#ui.pf-docked:has(#touch) .hud-start { top: calc(18px + var(--saT, 0px) + var(--dock, 0px) + var(--pf-h, 0px)); }
`;
function css() {
  if (typeof document === 'undefined' || document.getElementById('so-pf-css')) return;
  const s = document.createElement('style'); s.id = 'so-pf-css'; s.textContent = CSS; document.head.appendChild(s); // (from JS: the launcher's bundle has no import.meta.url)
}

// The vitals' sender and receiver, and the frame. rt: js/online/social/rt.js; makeDraggable: js/winmgr.js's;
// pos(id) -> { x, z, zn } | null (where the party map last heard the member was: partymap.js members()).
export function createPartyFrame(g, { rt, makeDraggable = null, pos = () => null, root = null } = {}) {
  css();
  const vit = new Map(); // character_id -> { h, H, m, M, lv, d, j, zn, at }
  let party = null, topic = null, off = null, lastSent = 0, last = null, lastAnswer = 0, max = 8;
  const meId = () => rt.me()?.character_id || null;
  const isMember = (id) => !!party?.members?.some((m) => m.id === id);

  // ---------------------------------------------------------------- telling the party how I am
  function mine() {
    const H = g.hero, p = g.player; if (!H) return null;
    const j = g.jobs?.active && JOBS.test(g.jobs.active) ? g.jobs.active : null;
    const zn = rt.me()?.zone;
    return { type: 'vit', h: num(H.hp), H: num(H.maxHp), m: num(H.mp), M: num(H.maxMp), lv: num(H.level, 999) || 1, d: p?.dead || H.hp <= 0 ? 1 : 0, j, zn: typeof zn === 'string' ? zn : null };
  }
  const changed = (a, b) => !b || a.lv !== b.lv || a.H !== b.H || a.M !== b.M || a.d !== b.d || a.j !== b.j || a.zn !== b.zn
    || Math.abs(a.h - b.h) >= Math.max(1, a.H * .01) || Math.abs(a.m - b.m) >= Math.max(1, a.M * .01) || (a.h === a.H) !== (b.h === b.H) || (a.m === a.M) !== (b.m === b.M);
  function send(now = performance.now()) {
    if (!topic || (party?.members?.length || 0) < 2 || g.state !== 'play') return false;
    const m = mine(); if (!m) return false;
    const due = now - lastSent >= (changed(m, last) ? PF.every : PF.beat);
    if (!due) return false;
    lastSent = now; last = m;
    rt.send(topic, m);
    return true;
  }
  const soon = () => { lastSent = -1e9; };
  function onMsg(m, meta) {
    if (!m || m.type !== 'vit') return;
    const id = meta?.from; if (!id || id === meId() || !isMember(id)) return;
    const H = num(m.H), M = num(m.M);
    const first = !vit.has(id);
    vit.set(id, { h: H ? Math.min(H, num(m.h) ?? 0) : null, H: H || null, m: M ? Math.min(M, num(m.m) ?? 0) : null, M: M || null, lv: num(m.lv, 999) || null, d: !!m.d,
      j: typeof m.j === 'string' && JOBS.test(m.j) ? m.j : null, zn: typeof m.zn === 'string' ? m.zn.slice(0, 64) : null, at: performance.now() });
    if (first && performance.now() - lastAnswer > PF.answer) { lastAnswer = performance.now(); soon(); }
    draw();
  }
  // social (index.js apply) after every look at the server: my party now, and its channel
  function setParty(P, tp, partyMax) {
    if (partyMax > 0) max = partyMax;
    const before = new Set((party?.members || []).map((m) => m.id));
    party = P || null;
    if (tp !== topic) { off?.(); off = tp ? rt.on(tp, onMsg) : null; topic = tp || null; vit.clear(); last = null; soon(); }
    for (const id of [...vit.keys()]) if (!isMember(id)) vit.delete(id);
    if ((party?.members || []).some((m) => !before.has(m.id))) soon(); // a new member: they see my bars at once
    draw();
  }

  // ---------------------------------------------------------------- each member now
  // [{ id, name, leader, level, job, hp, maxHp, mp, maxMp, state: 'ok' | 'far' | 'dead' | 'off' }] for every other member
  function members() {
    const me = meId(); if (!party?.members || !me) return [];
    const now = performance.now(), myZone = rt.me()?.zone ?? null, myPos = g.player?.pos;
    const out = [];
    for (const m of party.members) {
      if (m.id === me) continue;
      const live = rt.players().get(m.id) || null;
      let v = vit.get(m.id) || null; if (v && now - v.at > PF.stale) v = null;
      const online = !!(live || v || m.online);
      // HP: the zone channel's when it is fresher than the party's
      let hp = v?.h ?? null, maxHp = v?.H ?? null;
      if (live && live.maxHp > 0 && Number.isFinite(live.hp) && (!v || (live.seenAt || 0) >= v.at)) { hp = Math.max(0, Math.min(live.maxHp, live.hp)); maxHp = live.maxHp; }
      const zone = (live?.zone ?? v?.zn ?? m.zone) || null;
      let far = !!(zone && myZone && zone !== myZone);
      if (!far && myPos) {
        const p = live && Number.isFinite(live.x) ? { x: live.x, z: live.z } : pos(m.id);
        if (p && Number.isFinite(p.x) && Math.hypot(p.x - myPos.x, p.z - myPos.z) > PF.range) far = true;
      }
      const dead = online && (!!v?.d && !(live && live.seenAt > v.at && live.hp > 0) || (maxHp > 0 && hp <= 0) || live?.anim === 'dead');
      out.push({
        id: m.id, name: m.name || live?.name || '?', leader: !!m.leader || party.leader_id === m.id,
        level: v?.lv ?? live?.level ?? m.level ?? null, job: v?.j ?? jobOf(live?.jb) ?? (JOBS.test(live?.job2 || '') ? live.job2 : null),
        hp, maxHp, mp: v?.m ?? null, maxMp: v?.M ?? null,
        state: !online ? 'off' : dead ? 'dead' : far ? 'far' : 'ok',
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- the frame
  const el = document.createElement('div');
  el.id = 'partyframe'; el.hidden = true; el.setAttribute('role', 'region');
  el.innerHTML = '<div class="pfhead"><b></b><span dir="ltr"></span></div><ul></ul>';
  el.style.position = 'fixed'; // (inline: winmgr then keeps its height free, so it grows with the rows)
  (root || document.getElementById('ui') || document.body).appendChild(el);
  const head = el.querySelector('.pfhead'), list = el.querySelector('ul');
  let docked = true, sig = '', lang = '', lastH = -1;
  const ui = document.getElementById('ui');
  const setDock = (on) => {
    docked = on;
    ui?.classList.toggle('pf-docked', on && !el.hidden);
    ui?.style.setProperty('--pf-h', on && !el.hidden ? Math.ceil(el.getBoundingClientRect().height + 8) + 'px' : '0px');
  };
  // its own place: the top left corner, where the objective stood (on a touch screen under the dock, as the objective is)
  const home = () => {
    const cs = getComputedStyle(document.documentElement), sx = parseFloat(cs.getPropertyValue('--sx')) || 0, saT = parseFloat(cs.getPropertyValue('--saT')) || 0;
    const touch = !!document.getElementById('touch'), dock = touch ? parseFloat(getComputedStyle(ui || document.documentElement).getPropertyValue('--dock')) || 0 : 0;
    return { x: 12 + sx, y: (touch ? 18 + dock : 10) + saT };
  };
  const win = makeDraggable ? makeDraggable(el, { id: 'partyframe', handle: head, passive: true,
    onMove: () => { if (el.classList.contains('dragging') && docked) setDock(false); } }) : null; // (dragged by the player: it leaves its place, the panels go back up)
  const toHome = () => { const h = home(); if (win) win.place(h.x, h.y); else { el.style.left = h.x + 'px'; el.style.top = h.y + 'px'; } };
  addEventListener('resize', () => { if (docked && !el.hidden) toHome(); });

  const pct = (a, b) => (b > 0 && Number.isFinite(a) ? Math.max(0, Math.min(1, a / b)) : null);
  function rowHtml(m) {
    const ic = m.job ? `style="--pf-ic: var(--pi-${JOB_ICON[m.job]})" title="${esc(t(JOB_NAME[m.job]))}"` : '';
    return `<li class="pfrow" data-id="${esc(m.id)}"><span class="pfic" ${ic}></span>
      <span class="pfnm">${m.leader ? `<i class="crown" title="${esc(t(PFX.leader))}"></i>` : ''}<b>${esc(m.name)}</b></span>
      <span class="pflv" dir="ltr"></span><span class="pfst"></span>
      <span class="pfbar hp" role="meter" aria-label="${esc(t(PFX.hp))}" aria-valuemin="0"><i></i><em dir="ltr"></em></span>
      <span class="pfbar mp" role="meter" aria-label="${esc(t(PFX.mp))}" aria-valuemin="0"><i></i></span></li>`;
  }
  function bar(b, v, max, text) {
    const f = pct(v, max);
    b.classList.toggle('none', f == null);
    b.querySelector('i').style.width = f == null ? '0' : (f * 100).toFixed(1) + '%';
    if (f != null) { b.setAttribute('aria-valuenow', String(Math.round(v))); b.setAttribute('aria-valuemax', String(Math.round(max))); }
    const em = b.querySelector('em'); if (em) em.textContent = text && f != null ? `${Math.round(v)}/${Math.round(max)}` : '';
    return f;
  }
  const wanted = () => {
    const hud = document.getElementById('hud');
    return g.state === 'play' && !!party && !!hud && !hud.classList.contains('hidden') && !hud.classList.contains('cut');
  };
  function draw() {
    const rows = wanted() ? members() : [];
    const show = rows.length > 0;
    if (show !== !el.hidden) {
      el.hidden = !show; lastH = -1;
      if (show) { if (!win?.restore()) { toHome(); setDock(true); } else setDock(false); } else setDock(docked);
      ui?.classList.toggle('pf-docked', docked && show);
    }
    if (!show) return;
    const L = document.documentElement.lang || '';
    const s = JSON.stringify(rows.map((m) => [m.id, m.name, m.leader, m.job])) + L;
    if (s !== sig) {
      sig = s; list.innerHTML = rows.map(rowHtml).join('');
      if (L !== lang) { lang = L; head.querySelector('b').textContent = t(PFX.title); el.setAttribute('aria-label', t(PFX.frame)); }
    }
    head.querySelector('span').textContent = `${party.members.length}/${max}`;
    for (const m of rows) {
      const li = list.querySelector(`.pfrow[data-id="${CSS_ESC(m.id)}"]`); if (!li) continue;
      for (const k of ['off', 'dead', 'far']) li.classList.toggle(k, m.state === k);
      li.querySelector('.pflv').textContent = m.level ? `${t(PFX.lv)} ${m.level}` : '';
      li.querySelector('.pfst').textContent = m.state === 'ok' ? '' : t(PFX[m.state]);
      const f = bar(li.querySelector('.pfbar.hp'), m.hp, m.maxHp, true);
      bar(li.querySelector('.pfbar.mp'), m.mp, m.maxMp, false);
      li.classList.toggle('low', m.state === 'ok' && f != null && f < .3);
      li.title = `${m.name}${m.maxHp ? ` · ${t(PFX.hp)} ${Math.round(m.hp)}/${Math.round(m.maxHp)}` : ''}${m.maxMp ? ` · ${t(PFX.mp)} ${Math.round(m.mp)}/${Math.round(m.maxMp)}` : ''}`;
    }
    if (docked) { const hh = Math.ceil(el.getBoundingClientRect().height); if (hh !== lastH) { lastH = hh; setDock(true); } } // (the panels under it follow its height)
  }
  const timer = setInterval(() => { send(); draw(); }, PF.tick);

  function dispose() { clearInterval(timer); off?.(); off = null; topic = null; party = null; vit.clear(); win?.destroy(); el.remove(); ui?.classList.remove('pf-docked'); ui?.style.removeProperty('--pf-h'); }
  return { setParty, members, draw, send, dispose, el, win, PF, isDocked: () => docked, _vit: vit, _onMsg: onMsg, _mine: mine };
}
