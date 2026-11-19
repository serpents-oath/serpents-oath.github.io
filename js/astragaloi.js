// Knucklebones (astragaloi) against a sailor, at the table in the ferry's cabin (round 33, Roy: an optional little game
// in the safe room). ferry.js opens it from an interact at the table and closes it when the ship makes port.
// The game: four knucklebones are thrown; each comes to rest on one of its four long sides, worth 1, 3, 4 or 6. All four
// different is the throw of Aphrodite and beats anything; all four ones is the Dog and loses to anything; otherwise the
// higher sum wins. After her first throw she may pick any bones and throw those again, once. Best of three rounds (a
// drawn round is played again). A won match pays a few drachmas (ferry.js caps what a voyage pays).
// Mouse: click the buttons, click a bone to pick it for the second throw. Keys: Space or Enter throws (and keeps her
// bones after the first throw), 1-4 pick bones, R throws the picked ones again, Esc leaves at any moment.
import { L } from './text.js';
import { t } from './i18n.js';
import { makeDraggable } from './winmgr.js';

const FACES = [1, 3, 4, 6];
const FACE_NAME = { 1: L('כלב', 'Dog'), 3: L('שלוש', 'Three'), 4: L('ארבע', 'Four'), 6: L('שש', 'Six') };
const TX = {
  title: L('עצמות - אסטרגלוי', 'Knucklebones - astragaloi'),
  rules: L('ארבע עצמות, כל צד שווה 1, 3, 4 או 6. כולן שונות - הטלת אפרודיטה, מנצחת הכול. ארבעה אחדים - הכלב, מפסיד לכול. אחרת - הסכום הגבוה מנצח. אחרי ההטלה הראשונה אפשר להטיל שוב עצמות שבוחרים, פעם אחת. הטוב משלושה סיבובים.',
    'Four bones; each side is worth 1, 3, 4 or 6. All four different is the throw of Aphrodite and beats anything. Four ones is the Dog and loses to anything. Otherwise the higher sum wins. After the first throw you may throw any bones you pick again, once. Best of three rounds.'),
  you: L('את', 'You'), him: (n) => L(`${n.he}`, `${n.en}`),
  throw: L('הטילי', 'Throw'), again: L('הטילי שוב את המסומנות', 'Throw the picked again'), keep: L('השאירי', 'Keep'), next: L('הסיבוב הבא', 'Next round'), leave: L('צאי (Esc)', 'Leave (Esc)'), rematch: L('עוד משחק', 'Play again'),
  keys: L('רווח/Enter - הטלה או השארה · 1-4 - בחירת עצם · R - הטלה חוזרת · Esc - יציאה', 'Space/Enter - throw or keep · 1-4 - pick a bone · R - throw again · Esc - leave'),
  pick: L('בחרי עצמות להטלה חוזרת, או השאירי.', 'Pick bones to throw again, or keep.'),
  yourTurn: L('תורך להטיל.', 'Your throw.'),
  hisTurn: (n) => L(`${n.he} מטיל...`, `${n.en} throws...`),
  venus: L('הטלת אפרודיטה!', 'The throw of Aphrodite!'), dog: L('הכלב!', 'The Dog!'),
  winR: L('הסיבוב שלך.', 'Your round.'), loseR: (n) => L(`הסיבוב של ${n.he}.`, `${n.en}'s round.`), draw: L('תיקו - שוב.', 'A draw - again.'),
  winM: (d) => L(d ? `ניצחת! ${d} דרכמות.` : 'ניצחת! (המלח כבר שילם מספיק להפלגה הזאת)', d ? `You win! ${d} drachmas.` : 'You win! (the sailor has paid enough for this crossing)'),
  loseM: (n) => L(`${n.he} ניצח. "עוד אחת, גברתי?"`, `${n.en} wins. "Another, lady?"`),
  score: L('סיבובים', 'Rounds'),
};
const CSS = `#kbg{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(10,6,4,.55);font:600 15px/1.35 var(--font-body,serif);color:var(--parch-hi,#f4ead0)}
#kbg .kb{width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#2a1a10;border:3px solid #c89a3a;box-shadow:0 0 0 3px #120a06,0 10px 30px rgba(0,0,0,.6);padding:14px 16px;border-radius:6px}
#kbg h2{margin:0 0 4px;font:700 19px/1.2 var(--font-head,var(--font-body,serif));color:#ffd88a;text-shadow:0 2px 0 #120a06}
#kbg .rules{font-weight:400;font-size:13px;color:#d8c8a8;margin:0 0 10px}
#kbg .side{display:flex;align-items:center;gap:10px;margin:8px 0}
#kbg .who{width:84px;flex:none;color:#ffd88a}
#kbg .bones{display:flex;gap:8px;flex-wrap:wrap}
#kbg .bone{width:58px;height:44px;border-radius:14px 14px 12px 12px/18px 18px 12px 12px;background:linear-gradient(#f4ead8,#d8c4a0 70%,#b49a74);border:2px solid #5a3a20;color:#2a1a10;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 18px/1 var(--font-body,serif);cursor:var(--cur-arrow,default);position:relative;user-select:none}
#kbg .bone small{font:600 9px/1 var(--font-body,serif);color:#6a4a2c}
#kbg .bone .k{position:absolute;top:-7px;inset-inline-start:-6px;font-size:10px;background:#5a3a20;color:#f4ead0;border-radius:6px;padding:1px 4px}
#kbg .bone.pickable{cursor:var(--cur-hand,pointer)}
#kbg .bone.pickable:hover{border-color:#c89a3a}
#kbg .bone.marked{border-color:#e04a2a;box-shadow:0 0 0 2px #e04a2a;transform:translateY(-3px)}
#kbg .bone.roll{animation:kbroll .45s ease-out}
@keyframes kbroll{0%{transform:translateY(-14px) rotate(-120deg);opacity:.3}60%{transform:translateY(2px) rotate(12deg);opacity:1}100%{transform:none}}
#kbg .sum{margin-inline-start:6px;min-width:70px;color:#ffd88a}
#kbg .msg{min-height:22px;margin:8px 0;color:#fff2c8}
#kbg .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
#kbg button{font:700 14px/1 var(--font-body,serif);padding:9px 12px;border-radius:5px;border:2px solid #c89a3a;background:#5a3a20;color:#f4ead0;cursor:var(--cur-hand,pointer)}
#kbg button:hover:not(:disabled),#kbg button:focus-visible{background:#7a5030;outline:none;border-color:#ffd88a}
#kbg button:disabled{opacity:.45;cursor:var(--cur-arrow,default)}
#kbg .keys{font-weight:400;font-size:12px;color:#b8a888;margin-top:10px}
#kbg .score{float:inline-end;color:#ffd88a}
@media (prefers-reduced-motion: reduce){#kbg .bone.roll{animation:none}}`;

const roll = () => FACES[Math.floor(Math.random() * 4)];
// a throw's worth: Aphrodite (all different) above everything, the Dog (four ones) below everything, else the sum
export function rank(b) { const s = new Set(b); if (s.size === 4) return 1000; if (b.every((v) => v === 1)) return -1; return b.reduce((a, v) => a + v, 0); }
const sum = (b) => b.reduce((a, v) => a + v, 0);

let open = null;
export const isOpen = () => !!open;
export function closeKnucklebones() { open?.close(); }
// o: { name (the sailor's, L), sfx(name, opts), pay() -> drachmas paid for a won match (0 when the voyage's cap is reached) }
export function openKnucklebones(o) {
  if (open) return open.done;
  if (!document.getElementById('kbgcss')) { const st = document.createElement('style'); st.id = 'kbgcss'; st.textContent = CSS; document.head.appendChild(st); }
  const N = o.name, sfx = o.sfx || (() => {});
  const el = document.createElement('div'); el.id = 'kbg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); // (laid out as in English in every language, Roy 31.10)
  el.innerHTML = `<div class="kb"><span class="score"></span><h2></h2><p class="rules"></p>
    <div class="side me"><span class="who"></span><div class="bones"></div><span class="sum"></span></div>
    <div class="side op"><span class="who"></span><div class="bones"></div><span class="sum"></span></div>
    <div class="msg" aria-live="polite"></div>
    <div class="row"><button class="b1"></button><button class="b2"></button><button class="b3"></button></div>
    <div class="keys"></div></div>`;
  const $ = (s) => el.querySelector(s);
  $('h2').textContent = t(TX.title); $('.rules').textContent = t(TX.rules); $('.keys').textContent = t(TX.keys);
  $('.me .who').textContent = t(TX.you); $('.op .who').textContent = t(N);
  const S = { me: [], op: [], marked: new Set(), phase: 'throw', wins: [0, 0], over: false, timers: [] };
  let resolve; const done = new Promise((r) => (resolve = r));
  const later = (ms, f) => S.timers.push(setTimeout(() => { if (open === api) f(); }, ms));
  function bones(sel, b, pickable, rolled = new Set()) {
    const box = $(sel + ' .bones'); box.innerHTML = '';
    b.forEach((v, i) => {
      const d = document.createElement('div'); d.className = 'bone' + (pickable ? ' pickable' : '') + (S.marked.has(i) && pickable ? ' marked' : '') + (rolled.has(i) ? ' roll' : '');
      d.innerHTML = `${pickable ? `<span class="k">${i + 1}</span>` : ''}${v}<small>${t(FACE_NAME[v])}</small>`;
      if (pickable) { d.tabIndex = 0; d.setAttribute('role', 'checkbox'); d.setAttribute('aria-checked', String(S.marked.has(i))); d.onclick = () => toggle(i); }
      box.appendChild(d);
    });
    $(sel + ' .sum').textContent = b.length ? (rank(b) === 1000 ? t(TX.venus) : rank(b) < 0 ? t(TX.dog) : `= ${sum(b)}`) : '';
  }
  function buttons(list) { ['.b1', '.b2', '.b3'].forEach((k, i) => { const b = $(k), d = list[i]; b.hidden = !d; if (!d) return; b.textContent = t(d[0]); b.disabled = !!d[2]; b.onclick = d[1]; }); }
  function draw(rolledMe, rolledOp) {
    $('.score').textContent = `${t(TX.score)} ${S.wins[0]} : ${S.wins[1]}`;
    bones('.me', S.me, S.phase === 'pick', rolledMe); bones('.op', S.op, false, rolledOp);
    if (S.phase === 'throw') buttons([[TX.throw, throwMe], [TX.leave, close]]);
    else if (S.phase === 'pick') buttons([[TX.again, again, !S.marked.size], [TX.keep, keep], [TX.leave, close]]);
    else if (S.phase === 'wait') buttons([[TX.leave, close]]);
    else if (S.phase === 'next') buttons([[TX.next, nextRound], [TX.leave, close]]);
    else buttons([[TX.rematch, rematch], [TX.leave, close]]);
  }
  const msg = (m) => { $('.msg').textContent = t(m); };
  const rattle = () => { sfx('ui', { vol: .6 }); sfx('ui', { vol: .4, delay: .08 }); sfx('ui', { vol: .3, delay: .17 }); };
  function throwMe() { if (S.phase !== 'throw') return; S.me = [roll(), roll(), roll(), roll()]; S.op = []; S.marked.clear(); S.phase = 'pick'; rattle(); msg(TX.pick); draw(new Set([0, 1, 2, 3])); }
  function toggle(i) { if (S.phase !== 'pick') return; if (S.marked.has(i)) S.marked.delete(i); else S.marked.add(i); sfx('ui', { vol: .4 }); draw(); }
  function again() { if (S.phase !== 'pick' || !S.marked.size) return; const r = new Set(S.marked); for (const i of r) S.me[i] = roll(); S.marked.clear(); rattle(); hisTurn(r); }
  function keep() { if (S.phase !== 'pick') return; S.marked.clear(); hisTurn(new Set()); }
  // the sailor: throws, then throws again his ones (and his threes, if that leaves him short of the lady)
  function hisTurn(rolledMe) {
    S.phase = 'wait'; msg(TX.hisTurn(N)); draw(rolledMe);
    later(750, () => {
      S.op = [roll(), roll(), roll(), roll()]; rattle(); draw(undefined, new Set([0, 1, 2, 3]));
      later(800, () => {
        const mine = rank(S.me), his = rank(S.op);
        if (his < 1000 && his <= mine) {
          const re = new Set(); S.op.forEach((v, i) => { if (v === 1 || (v === 3 && sum(S.op) < mine)) re.add(i); });
          if (!re.size && his < 0) [0, 1, 2, 3].forEach((i) => re.add(i));
          if (re.size) { for (const i of re) S.op[i] = roll(); rattle(); draw(undefined, re); }
        }
        later(650, settle);
      });
    });
  }
  function settle() {
    const a = rank(S.me), b = rank(S.op);
    if (a === b) { msg(TX.draw); S.phase = 'next'; sfx('ui'); draw(); return; }
    S.wins[a > b ? 0 : 1]++;
    if (S.wins[0] >= 2 || S.wins[1] >= 2) {
      S.phase = 'over';
      if (S.wins[0] >= 2) { const d = o.pay?.() || 0; msg(TX.winM(d)); sfx('quest_done', { vol: .6 }); if (d) sfx('gold'); }
      else { msg(TX.loseM(N)); sfx('ui'); }
      draw(); return;
    }
    msg(a > b ? TX.winR : TX.loseR(N)); S.phase = 'next'; sfx(a > b ? 'pickup' : 'ui', { vol: .6 }); draw();
  }
  function nextRound() { S.me = []; S.op = []; S.phase = 'throw'; msg(TX.yourTurn); draw(); }
  function rematch() { S.wins = [0, 0]; nextRound(); }
  // keys: caught before the game's own (so 1-4 are not potions, Esc is not the pause menu), all of them while it is open
  function key(e) {
    if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const k = e.key, c = e.code;
    if (k === 'Escape') close();
    else if (/^Digit[1-4]$|^Numpad[1-4]$/.test(c)) toggle(+c.slice(-1) - 1);
    else if (c === 'KeyR') again();
    else if (k === ' ' || k === 'Enter') {
      const f = document.activeElement; if (k === 'Enter' && f && el.contains(f) && f.tagName === 'BUTTON') { e.stopImmediatePropagation(); return; } // (the focused button's own click; the game never sees it)
      if (f && el.contains(f) && f.classList.contains('bone') && k === ' ') { f.click(); }
      else if (S.phase === 'throw') throwMe(); else if (S.phase === 'pick') (S.marked.size ? again : keep)(); else if (S.phase === 'next') nextRound(); else if (S.phase === 'over') rematch();
    } else if (k === 'Tab') { e.stopImmediatePropagation(); return; } // focus moves between the buttons (and the game never sees it)
    e.preventDefault(); e.stopImmediatePropagation();
  }
  function close() {
    if (open !== api) return;
    open = null; for (const id of S.timers) clearTimeout(id);
    window.removeEventListener('keydown', key, true);
    kbWin?.destroy(); el.remove(); sfx('ui'); resolve();
  }
  const api = { close, done, el };
  open = api;
  window.addEventListener('keydown', key, true);
  (document.getElementById('ui') || document.body).appendChild(el);
  // dragall (Roy 19.11: "all the windows in the game can be moved"): the table's board is a window (winmgr.js), dragged by its title
  const kbWin = makeDraggable(el.querySelector('.kb'), { id: 'kbg', handle: el.querySelector('.kb > h2'), layer: el }); kbWin.restore();
  msg(TX.yourTurn); draw();
  el.querySelector('.b1')?.focus({ preventScroll: true });
  return done;
}
