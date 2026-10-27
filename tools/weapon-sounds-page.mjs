// Builds the listening page for the weapon sound sets: one self-contained HTML file with every clip that
// tools/weapon-sounds.mjs rendered (the game's own sound and candidates 1..5 of each weapon type, each a swing, a hit and
// a heavy blow) embedded as data: URIs, Hebrew and right to left, a "choose" per candidate and a line to copy back.
//   node tools/weapon-sounds-page.mjs <render dir> <out.html>
import fs from 'node:fs';
import path from 'node:path';
import { weaponSoundNames } from '../js/weaponsfx.js';
const [DIR, OUT] = process.argv.slice(2);
const TYPES = [
  ['sword1', 'חרב ליד אחת', 'One-handed sword'], ['axe1', 'גרזן ליד אחת', 'One-handed axe'], ['sword2', 'חרב דו־ידנית', 'Two-handed sword'],
  ['axe2', 'גרזן דו־ידני', 'Two-handed axe'], ['spear2', 'חנית דו־ידנית', 'Two-handed spear'], ['dualSword', 'זוג חרבות', 'Dual swords'],
  ['dualAxe', 'זוג גרזנים', 'Dual axes'], ['shield', 'מכת מגן', 'Shield bash'],
];
const NOTE = {
  sword1: 'הנפה ראשונה בקומבו, פגיעה בבשר, ומכה טעונה (שחרור, מהלומה ופגיעה).',
  axe1: 'הנפה ראשונה בקומבו, פגיעה בבשר, ומכה טעונה.',
  sword2: 'נשק דו־ידני: כל מכה בקומבו נחשבת כבדה. הנפה, פגיעה, ומכה טעונה.',
  axe2: 'נשק דו־ידני: כל מכה בקומבו נחשבת כבדה. הנפה, פגיעה, ומכה טעונה.',
  spear2: 'ההנפה היא דקירה (הצעד הראשון בקומבו). פגיעה בבשר, ומכה טעונה.',
  dualSword: 'מהלך ההצלבה: שני להבים, שתי פגיעות. ומכה טעונה.',
  dualAxe: 'מהלך ההצלבה: שני גרזינים, שתי פגיעות. ומכה טעונה.',
  shield: 'הדחיפה במגן בסוף קומבו החרב והמגן, וגם מכות המגן של הכישורים. "כבדה" היא מכת מגן כבדה של כישור.',
};
const names = weaponSoundNames(), meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8'));
const clips = {}; let bytes = 0;
for (const [t] of TYPES) for (let p = 0; p <= 5; p++) for (const c of ['swing', 'hit', 'heavy']) {
  const f = path.join(DIR, `${t}_${p}_${c}.wav`), b = fs.readFileSync(f); bytes += b.length;
  clips[`${t}_${p}_${c}`] = 'data:audio/wav;base64,' + b.toString('base64');
}
const data = { types: TYPES.map(([id, he, en]) => ({ id, he, en, note: NOTE[id], opts: [{ n: 0, he: 'הצליל הנוכחי', en: 'Current' }, ...names[id]].map((o) => ({ ...o, len: ['swing', 'hit', 'heavy'].map((c) => meta[`${id}_${o.n}_${c}`]?.secs) })) })) };
const esc = (s) => s.replace(/</g, '\\u003c');
const html = `<title>צלילי נשק לבחירה</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@500;700;900&family=Rubik:wght@400;500;700&family=Silkscreen&display=swap">
<style>
/* Layout: a parchment-and-wine field book: one bronze-banded section per weapon, six candidates in a row of tiles, a sticky tally at the foot */
:root {
  --bg: #efe4c9; --panel: #f8f0dc; --panel-2: #e7d8b6; --ink: #2b1820; --ink-2: #5b3f35; --line: #c6ad80;
  --wine: #7c1d2a; --wine-ink: #fff4e2; --bronze: #9a6326; --bronze-hi: #c98a3a; --chosen: #f3dcaa; --focus: #b5481f;
  --display: "Frank Ruhl Libre", "Rubik", Georgia, serif; --body: "Rubik", system-ui, sans-serif; --mono: "Silkscreen", ui-monospace, monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg: #150c11; --panel: #22141c; --panel-2: #2e1d24; --ink: #f1e6cc; --ink-2: #c9b896; --line: #4c3428;
  --wine: #b8323f; --wine-ink: #fff4e2; --bronze: #d29a4c; --bronze-hi: #e9b860; --chosen: #3d2414; --focus: #f0a35a; color-scheme: dark } }
:root[data-theme="dark"] {
  --bg: #150c11; --panel: #22141c; --panel-2: #2e1d24; --ink: #f1e6cc; --ink-2: #c9b896; --line: #4c3428;
  --wine: #b8323f; --wine-ink: #fff4e2; --bronze: #d29a4c; --bronze-hi: #e9b860; --chosen: #3d2414; --focus: #f0a35a; color-scheme: dark }
body { background: var(--bg); color: var(--ink); font-family: var(--body); font-size: 15px; line-height: 1.55; }
.page { direction: rtl; max-width: 1180px; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 28px 140px; }
.meander { height: 14px; background: currentColor; --m: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='14' viewBox='0 0 28 14'%3E%3Cpath d='M0 13H24V1H4V9H16V5H10' fill='none' stroke='black' stroke-width='2'/%3E%3C/svg%3E") repeat-x; -webkit-mask: var(--m); mask: var(--m); opacity: .7; }
header h1 { font-family: var(--display); font-weight: 900; font-size: clamp(30px, 5vw, 46px); line-height: 1.1; margin: 18px 0 6px; text-wrap: balance; color: var(--wine); }
header .en { font-family: var(--mono); font-size: 12px; letter-spacing: .08em; color: var(--bronze); direction: ltr; display: inline-block; }
header p { max-width: 66ch; color: var(--ink-2); margin: 10px 0 0; }
.legend { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 16px 0 6px; font-size: 14px; color: var(--ink-2); }
.legend b { color: var(--ink); font-weight: 500; }
section.w { margin-top: 40px; }
.w-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; border-bottom: 2px solid var(--bronze); padding-bottom: 6px; }
.w-head h2 { font-family: var(--display); font-weight: 700; font-size: 27px; margin: 0; text-wrap: balance; }
.w-head .en { font-family: var(--body); color: var(--ink-2); font-size: 15px; }
.w-head .id { margin-inline-start: auto; font-family: var(--mono); font-size: 11px; color: var(--bronze); direction: ltr; }
.w-head .pick { font-size: 13px; color: var(--wine); font-weight: 500; }
.w-note { color: var(--ink-2); font-size: 13.5px; margin: 6px 0 14px; max-width: 80ch; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; }
.opt { background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 10px; min-width: 0; transition: background .15s, border-color .15s; }
.opt.cur { background: var(--panel-2); border-style: dashed; }
.opt.on { background: var(--chosen); border-color: var(--wine); box-shadow: inset 0 0 0 1px var(--wine); }
.o-top { display: flex; gap: 10px; align-items: flex-start; min-height: 3.6em; }
.num { flex: none; width: 30px; height: 30px; display: grid; place-items: center; font-family: var(--display); font-weight: 900; font-size: 17px; color: var(--wine-ink); background: var(--wine); border-radius: 50%; }
.cur .num { background: transparent; color: var(--ink-2); border: 1.5px solid var(--ink-2); font-size: 12px; font-family: var(--body); }
.o-name { min-width: 0; }
.o-name .he { font-weight: 700; font-size: 15px; line-height: 1.3; }
.o-name .en { font-size: 12.5px; color: var(--ink-2); line-height: 1.3; }
.plays { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
button { font: inherit; color: inherit; cursor: pointer; }
button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.pb { border: 1px solid var(--line); background: transparent; border-radius: 4px; padding: 5px 2px; font-size: 12.5px; display: flex; flex-direction: column; align-items: center; gap: 1px; line-height: 1.2; white-space: nowrap; min-width: 0; }
.pb .i { font-size: 9px; color: var(--bronze); }
.pb .s { font-size: 10.5px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.pb.playing .i { color: var(--wine-ink); }
.pb:hover { border-color: var(--bronze); }
.pb.playing, .all.playing { background: var(--bronze); border-color: var(--bronze); color: var(--wine-ink); }
.pb.playing .s { color: var(--wine-ink); }
.row2 { display: flex; gap: 6px; }
.all { flex: 1; border: 1px solid var(--bronze); background: transparent; border-radius: 4px; padding: 6px 4px; font-size: 13px; color: var(--ink); }
.choose { flex: 1; border: 1px solid var(--wine); background: transparent; color: var(--wine); border-radius: 4px; padding: 6px 4px; font-size: 13px; font-weight: 500; }
.on .choose { background: var(--wine); color: var(--wine-ink); }
.tally { position: fixed; inset: auto 0 0; z-index: 5; background: var(--panel-2); border-top: 2px solid var(--bronze); padding-bottom: env(safe-area-inset-bottom, 0px); }
.tally-in { direction: rtl; max-width: 1180px; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.tally .lab { font-family: var(--display); font-weight: 700; font-size: 17px; }
.tally .cnt { font-size: 13px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
#line { flex: 1 1 260px; min-width: 0; direction: ltr; text-align: left; font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 13px; background: var(--panel); border: 1px solid var(--line); border-radius: 4px; padding: 7px 10px; overflow-x: auto; white-space: nowrap; color: var(--ink); }
#copy { border: 0; background: var(--wine); color: var(--wine-ink); border-radius: 4px; padding: 8px 16px; font-weight: 500; }
#clear { border: 1px solid var(--line); background: transparent; border-radius: 4px; padding: 7px 12px; font-size: 13px; color: var(--ink-2); }
#msg { font-size: 13px; color: var(--wine); min-width: 6em; }
@media (prefers-reduced-motion: reduce) { .opt { transition: none; } }
@media (max-width: 640px) { .tally-in { gap: 6px 10px; padding-block: 8px; } #line { order: 5; flex-basis: 100%; padding: 5px 8px; } #copy { margin-inline-start: auto; padding: 6px 14px; } #clear { padding: 5px 10px; } #msg:empty { display: none; } }
@media (max-width: 420px) { .grid { grid-template-columns: 1fr 1fr; gap: 8px; } .opt { padding: 9px; } .pb { font-size: 11.5px; } }
</style>
<div class="page" lang="he">
  <header>
    <div class="meander" aria-hidden="true"></div>
    <h1>צלילי הנשק של שבועת הנחש</h1>
    <span class="en">SERPENT'S OATH · WEAPON SOUNDS</span>
    <p>לכל סוג נשק יש כאן הצליל של היום ועוד חמש אפשרויות, כל אחת באופי אחר. לכל אפשרות שלוש דוגמאות: <b>הנפה</b> (החטאה, רק אוויר), <b>פגיעה</b> בבשר, ו<b>כבדה</b>: מכה טעונה עד הסוף. כל הדוגמאות הוקלטו מתוך מנוע הצליל של המשחק, עם אותו תזמון ואותו מיקס, ועוצמת כל אפשרות הותאמה לצליל של היום, כך שמשווים אופי ולא עוצמה.</p>
    <div class="legend"><span>לבחור אפשרות אחת לכל נשק (או <b>להשאיר</b> את הנוכחי).</span><span>בתחתית נבנית שורה כמו <bdi dir="ltr">sword1: 3, axe1: 5</bdi></span><span>להעתיק אותה ולשלוח בחזרה.</span></div>
  </header>
  <main id="list"></main>
</div>
<div class="tally" role="region" aria-label="הבחירות שלך">
  <div class="tally-in">
    <span class="lab">הבחירות</span><span class="cnt" id="cnt"></span>
    <output id="line" aria-live="polite"></output>
    <button id="copy" type="button">העתקה</button><button id="clear" type="button">ניקוי</button><span id="msg" role="status"></span>
  </div>
</div>
<script>
const DATA = ${esc(JSON.stringify(data))};
const CLIPS = ${esc(JSON.stringify(clips))};
const KIND = [['swing', 'הנפה'], ['hit', 'פגיעה'], ['heavy', 'כבדה']];
const pick = {}; try { Object.assign(pick, JSON.parse(localStorage.getItem('wsnd-pick') || '{}')); } catch (e) {}
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
// ---- audio: decoded on first use, one sound at a time
let ctx = null, playing = null; const bufs = {};
function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
async function buf(key) {
  if (bufs[key]) return bufs[key];
  const b64 = CLIPS[key].slice(CLIPS[key].indexOf(',') + 1), bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return (bufs[key] = await new Promise((res, rej) => ac().decodeAudioData(u8.buffer, res, rej)));
}
function stop() { if (!playing) return; for (const s of playing.srcs) try { s.stop(); } catch (e) {} playing.btn.classList.remove('playing'); clearTimeout(playing.timer); playing = null; }
async function play(keys, btn) {
  const again = playing && playing.btn === btn; stop(); if (again) return;
  const c = ac(), bs = await Promise.all(keys.map(buf)); let t = c.currentTime + .03; const srcs = [];
  for (const b of bs) { const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(t); srcs.push(s); t += b.duration + .35; }
  btn.classList.add('playing'); playing = { srcs, btn, timer: setTimeout(() => { if (playing && playing.btn === btn) { btn.classList.remove('playing'); playing = null; } }, (t - c.currentTime) * 1000) };
}
// ---- the sections
const list = $('#list');
for (const T of DATA.types) {
  const sec = el('section', 'w'); sec.id = T.id;
  const head = el('div', 'w-head'), h2 = el('h2', null, T.he), en = el('span', 'en', '(' + T.en + ')'), pk = el('span', 'pick'), id = el('span', 'id', T.id);
  head.append(h2, en, pk, id); sec.append(head, el('p', 'w-note', T.note));
  const grid = el('div', 'grid');
  for (const O of T.opts) {
    const card = el('div', 'opt' + (O.n === 0 ? ' cur' : '')); card.dataset.n = O.n;
    const top = el('div', 'o-top'), num = el('span', 'num', O.n === 0 ? 'היום' : String(O.n)), nm = el('div', 'o-name');
    nm.append(el('div', 'he', O.he), el('div', 'en', O.en)); top.append(num, nm);
    const plays = el('div', 'plays');
    KIND.forEach(([k, he], i) => { const b = el('button', 'pb'); b.type = 'button'; b.append(el('span', 'i', '▶'), el('span', null, he), el('span', 's', (O.len[i] || 0).toFixed(1) + ' ש׳')); b.setAttribute('aria-label', he + ': ' + O.he + ', ' + T.he); b.onclick = () => play([T.id + '_' + O.n + '_' + k], b); plays.append(b); });
    const row = el('div', 'row2'), all = el('button', 'all', '▶ שלושתם'), ch = el('button', 'choose', O.n === 0 ? 'להשאיר' : 'בחירה');
    all.type = ch.type = 'button'; all.setAttribute('aria-label', 'שלושת הצלילים: ' + O.he + ', ' + T.he);
    all.onclick = () => play(KIND.map(([k]) => T.id + '_' + O.n + '_' + k), all);
    ch.setAttribute('aria-pressed', 'false'); ch.onclick = () => { if (pick[T.id] === O.n) delete pick[T.id]; else pick[T.id] = O.n; render(); };
    row.append(all, ch); card.append(top, plays, row); grid.append(card);
  }
  sec.append(grid); list.append(sec);
}
const ORDER = ['shield', 'sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe'];
function line() { return ORDER.filter((k) => pick[k] != null).map((k) => k + ': ' + pick[k]).join(', '); }
function render() {
  for (const T of DATA.types) {
    const sec = document.getElementById(T.id), n = pick[T.id];
    sec.querySelectorAll('.opt').forEach((c) => { const on = +c.dataset.n === n; c.classList.toggle('on', on); const b = c.querySelector('.choose'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'נבחר ✓' : (+c.dataset.n === 0 ? 'להשאיר' : 'בחירה'); });
    $('.pick', sec).textContent = n == null ? '' : n === 0 ? 'נבחר: להשאיר את הנוכחי' : 'נבחר: ' + n;
  }
  const L = line(), k = Object.keys(pick).length; $('#line').textContent = L || 'עוד לא נבחר כלום'; $('#cnt').textContent = k + ' מתוך 8';
  try { localStorage.setItem('wsnd-pick', JSON.stringify(pick)); } catch (e) {}
}
$('#copy').onclick = async () => {
  const L = line(), msg = $('#msg'); if (!L) { msg.textContent = 'אין מה להעתיק עדיין'; return; }
  try { await navigator.clipboard.writeText(L); msg.textContent = 'הועתק'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('#line')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); msg.textContent = 'סומן: Ctrl+C להעתקה'; }
  setTimeout(() => { msg.textContent = ''; }, 2500);
};
$('#clear').onclick = () => { for (const k in pick) delete pick[k]; render(); };
render();
</script>
`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('wav bytes', bytes, 'html bytes', Buffer.byteLength(html));
