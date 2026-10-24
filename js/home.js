// v31b (Roy 24.10, item 6; his pick: option 1, "The Quiet Stele"): the home screen the campaign opens on, and its save slots.
// The carved tablet (titleart.js) stays behind everything, sunk into night; the name over it; one column of plaques:
// Continue (the newest save, with its picture) and New Game, set into the tablet's own grid: Continue fills the middle
// column of the name band, level with the two carved roundels, New Game hangs at the top of the lower middle panel, both
// inset the same distance from the carved mouldings (Roy: "the Continue and New Game buttons don't sit well with the lines of
// the screen behind them"). Settings (the game's own settings window, main.js togglePause in 'home' mode) and Quit (the
// desktop app only) sit in the lower corner panels.
// Continue opens the save picker (one card a save, newest first); New Game starts in a free slot, or, with all three slots
// full, asks which save to delete (the same cards, in red), then asks once more, saying it cannot be undone. Saves carry no
// letters (Roy). Keys: arrows move, Enter / Space choose, Esc goes back; the mouse and touch work on everything.
import { drawTitleArt, ART_H } from './titleart.js';
import { PLACES, HALF } from './terrain.js';
import { LANG } from './i18n.js';

const STAGE_W = 1280, STAGE_H = 720; // the tablet is drawn at exactly the stage's size (10/3 of its 384x216), so its lines are known
const S = {
  continue: ['להמשיך', 'Continue'],
  newGame: ['משחק חדש', 'New Game'],
  newSub: ['מתחילים מההתחלה, באליאה', 'Begin from the start, in Elaia'],
  newFirst: ['השבועה מתחילה באליאה', 'The oath begins in Elaia'],
  settings: ['הגדרות', 'Settings'],
  quit: ['יציאה', 'Quit'],
  pickTitle: ['בחירת שמירה', 'Choose a save'],
  pickSub: ['מאיזו שמירה ממשיכים?', 'Which journey goes on?'],
  fullTitle: ['כל שלוש השמירות תפוסות', 'All three save slots are full'],
  fullSub: ['כדי להתחיל משחק חדש, צריך לבחור שמירה אחת למחיקה.', 'To begin a new game, choose one save to delete.'],
  confirmTitle: ['למחוק את השמירה?', 'Delete this save?'],
  confirmBody: ['אי אפשר לבטל את זה: השמירה תימחק לתמיד, ואי אפשר יהיה להחזיר אותה.', 'This cannot be undone. The save will be gone for good and cannot be brought back.'],
  confirmThen: ['במקומה יתחיל משחק חדש.', 'A new game will begin in its place.'],
  delForever: ['למחוק לתמיד', 'Delete forever'],
  keep: ['לא, להשאיר', 'No, keep it'],
  back: ['חזרה', 'Back'],
  move: ['מעבר', 'Move'],
  del: ['מחיקה', 'Delete'],
  play: ['לשחק', 'Play'],
  lv: ['רמה', 'Lv'],
  latest: ['האחרונה', 'Latest'],
  loading: ['טוענים את ההתקדמות…', 'Loading your progress…'],
  sync: ['ההתקדמות נשמרת בחשבון Claude שלך', 'Progress saves to your Claude account'],
  syncLocal: ['ההתקדמות נשמרת בדפדפן הזה', 'Progress saves in this browser'],
  gameName: ['שבועת הנחש', "The Serpent's Oath"],
};
const tx = (k) => (S[k] || [k, k])[LANG === 'he' ? 0 : 1];
const L2 = (he, en) => (LANG === 'he' ? he : en);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// chapters by the story's ids (story.js CHAPTERS), with the names on their chapter cards
export const CHAPTER = {
  prologue: { n: 0, he: 'היום שבו השמש נעצרה', en: 'The Day the Sun Stood Still', panel: 0 },
  ch1: { n: 1, he: 'מקדש אתנה ללא פנים', en: 'The Temple of Faceless Athena', panel: 2 },
  ch2: { n: 2, he: 'דרך הגיבורים המתים', en: 'The Road of Dead Heroes', panel: 1 },
  ch3: { n: 3, he: 'ממלכת האדס', en: 'The Kingdom of Hades', panel: 4 },
  ch4: { n: 4, he: 'האי שאין ממנו חזרה', en: 'The Island of No Return', panel: 3 },
};
const REALM = { underworld: { he: 'השאול', en: 'The Underworld' }, isle: { he: 'האי שאין ממנו חזרה', en: 'The Island of No Return' }, ferry: { he: 'על הספינה', en: 'Aboard the ship' } };
// the place a save is at: a realm's own name, else the nearest named place on the land
export function areaOf(pos, realmId) {
  if (realmId && REALM[realmId]) return REALM[realmId];
  if (!Array.isArray(pos)) return null;
  let best = null, bd = Infinity;
  for (const p of Object.values(PLACES)) {
    if (p.kind === 'sea' || !p.name) continue;
    const x = p.x ?? p.u * HALF, z = p.z ?? p.v * HALF, d = Math.hypot(pos[0] - x, pos[1] - z);
    if (d < bd) { bd = d; best = p.name; }
  }
  return best ? { he: best.he, en: best.en } : null;
}
// what a slot's card shows, from its summary (main.js autosave writes it), or from the save itself (a save from before slots)
export function summaryOf(d) {
  const s = d.sum || {};
  const ch = s.ch || d.story?.ch || 'prologue';
  return { ch, lv: s.lv || d.hero?.level || 1, area: s.area || areaOf(d.pos), pt: d.pt || 0, t: d.t || 0 };
}
const chapLabel = (ch) => { const c = CHAPTER[ch] || CHAPTER.prologue; return c.n ? L2(`פרק ${c.n}`, `Chapter ${c.n}`) : L2('פרולוג', 'Prologue'); };
const chapName = (ch) => { const c = CHAPTER[ch] || CHAPTER.prologue; return L2(c.he, c.en); };
const fmtTime = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60; return L2(`${h}:${String(m).padStart(2, '0')} שע׳`, `${h}h ${String(m).padStart(2, '0')}m`); };
function fmtWhen(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 864e5), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (days <= 0) return L2(`היום, ${hm}`, `Today, ${hm}`);
  if (days === 1) return L2(`אתמול, ${hm}`, `Yesterday, ${hm}`);
  if (days < 7) return L2(`לפני ${days} ימים`, `${days} days ago`);
  try { return new Intl.DateTimeFormat(LANG === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(d); } catch { return d.toDateString(); }
}

// pixel icons on a 9x9 grid (the mock's), crisp squares in currentColor
const ICONS = {
  gear: ['..#.#.#..', '.#######.', '##.....##', '.#.###.#.', '##.#.#.##', '.#.###.#.', '##.....##', '.#######.', '..#.#.#..'],
  hourglass: ['#########', '.#.....#.', '..#...#..', '...#.#...', '....#....', '...#.#...', '..#.#.#..', '.#.###.#.', '#########'],
  pin: ['..#####..', '.##...##.', '##..#..##', '##.###.##', '##..#..##', '.##...##.', '..##.##..', '...###...', '....#....'],
  door: ['.#######.', '.#.....#.', '.#.....#.', '.#.....#.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '#########'],
  trash: ['...###...', '#########', '.#.....#.', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '.#.....#.', '..#####..'],
  plus: ['.........', '....#....', '....#....', '....#....', '.#######.', '....#....', '....#....', '....#....', '.........'],
  clock: ['..#####..', '.#.....#.', '#...#...#', '#...#...#', '#...###.#', '#.......#', '#.......#', '.#.....#.', '..#####..'],
  play: ['.#.......', '.##......', '.###.....', '.####....', '.#####...', '.####....', '.###.....', '.##......', '.#.......'],
  back: ['.........', '...#.....', '..##.....', '.#######.', '########.', '.#######.', '..##.....', '...#.....', '.........'],
  warn: ['....#....', '...###...', '...#.#...', '..##.##..', '..#.#.#..', '.##.#.##.', '.#.....#.', '##..#..##', '#########'],
};
function icon(name, px = 2) {
  let r = '';
  ICONS[name].forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }));
  return `<svg class="ic" viewBox="0 0 9 9" width="${9 * px}" height="${9 * px}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
const hint = (keys, label) => `<span class="hint"><kbd>${keys}</kbd>${label}</span>`;
const CRACK = `<svg class="crack" viewBox="0 0 320 180" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path d="M150 0 L144 30 L160 52 L138 88 L156 112 L146 140 L160 180 M160 52 L196 66 L214 60 M138 88 L104 96 L90 110" fill="none" stroke="#1a0f17" stroke-width="5"/><path d="M150 0 L144 30 L160 52 L138 88 L156 112 L146 140 L160 180 M160 52 L196 66 L214 60 M138 88 L104 96 L90 110" fill="none" stroke="#ffb4a0" stroke-width="1.5" opacity=".7"/></svg>`;

// opts: loadSlots() -> [{n, data|null}], thumb(n) -> dataURL|null, deleteSlot(n), cloud() -> bool, onPlay(n, data), onNew(n),
// onSettings(returnFocus), canQuit, onQuit(), sfx(name), busy() -> true while a window of the game is open over the home
export function createHome(root, opts) {
  const el = document.createElement('div'); el.id = 'title'; el.className = 'home';
  el.innerHTML = `<div class="hstage" data-screen="loading"><div class="bg"><div class="veil"></div><div class="motes"></div></div><div class="scene" role="presentation"></div></div>`;
  root.appendChild(el);
  const stage = el.querySelector('.hstage'), scene = el.querySelector('.scene');
  const tab = drawTitleArt({ portrait: false }); tab.className = 'tab'; el.querySelector('.bg').prepend(tab);
  const motes = el.querySelector('.motes');
  for (let i = 0; i < 26; i++) { const m = document.createElement('i'); m.style.left = (8 + (i * 37) % 84) + '%'; m.style.top = (30 + (i * 53) % 65) + '%'; m.style.animationDelay = (-(i * 1.7) % 11) + 's'; m.style.animationDuration = (9 + i % 5) + 's'; motes.append(m); }
  // a picture for a save that has none (made on another device, or before pictures): its chapter's panel of the tablet
  const panelPic = (ch) => {
    const i = (CHAPTER[ch] || CHAPTER.prologue).panel, c = document.createElement('canvas'); c.width = 120; c.height = 64;
    try { c.getContext('2d').drawImage(tab, [8, 132, 256][i % 3], [16, ART_H - 80][Math.floor(i / 3)], 120, 64, 0, 0, 120, 64); return c.toDataURL(); } catch { return ''; }
  };
  const fit = () => { const k = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H); stage.style.transform = `translate(-50%, -50%) scale(${k})`; };
  addEventListener('resize', fit); fit();

  const st = { screen: 'loading', slots: [], pick: 0, del: null, cloud: false };
  const saves = () => st.slots.filter((s) => s.data).sort((a, b) => (b.data.t || 0) - (a.data.t || 0)); // newest first
  const pic = (s) => opts.thumb?.(s.n) || panelPic(summaryOf(s.data).ch);

  const card = (s, i, del) => {
    const m = summaryOf(s.data), area = m.area ? L2(m.area.he, m.area.en) : '';
    return `<button type="button" class="card" data-slot="${s.n}" data-i="${i}" aria-label="${esc(`${chapLabel(m.ch)}: ${chapName(m.ch)}. ${area}. ${tx('lv')} ${m.lv}. ${fmtTime(m.pt)}. ${fmtWhen(m.t)}`)}">
      <div class="th">${i === 0 && !del ? `<span class="latest">${tx('latest')}</span>` : ''}<img src="${pic(s)}" alt="">${del ? CRACK : ''}</div>
      <div class="ch">${chapLabel(m.ch)}</div><div class="nm">${esc(chapName(m.ch))}</div>
      <div class="ar">${icon('pin')}${esc(area)}</div>
      <div class="stats"><span class="lv">${tx('lv')} <span class="num">${m.lv}</span></span><span>${icon('hourglass')}<span class="num">${fmtTime(m.pt)}</span></span><span>${icon('clock')}${fmtWhen(m.t)}</span></div>
      <span class="act">${del ? icon('trash') + tx('del') : icon('play') + tx('play')}</span></button>`;
  };

  function render() {
    stage.dataset.screen = st.screen;
    const list = saves();
    if (st.screen === 'loading') { scene.innerHTML = `<div class="head"><h1 class="logo">The Serpent's Oath</h1><div class="logo-he">${tx('gameName')}</div></div><p class="wait">${tx('loading')}</p>`; return; }
    if (st.screen === 'home') {
      const s0 = list[0], m = s0 && summaryOf(s0.data);
      const cont = s0 ? `<button type="button" class="plq main" data-a="continue"><span class="shot"><img src="${pic(s0)}" alt=""></span><span class="lbl">${tx('continue')}<span class="sub">${chapLabel(m.ch)} · ${esc(m.area ? L2(m.area.he, m.area.en) : chapName(m.ch))} · ${tx('lv')} <span class="num">${m.lv}</span></span></span><span class="go">${icon('back')}</span></button>` : '';
      // no saves: New Game takes Continue's place and its gold
      const neu = `<button type="button" class="plq ${s0 ? 'new' : 'main first'}" data-a="new">${icon('plus', 3)}<span class="lbl">${tx('newGame')}<span class="sub">${tx(s0 ? 'newSub' : 'newFirst')}</span></span>${s0 ? '' : `<span class="go">${icon('back')}</span>`}</button>`;
      scene.innerHTML = `<div class="head"><h1 class="logo">The Serpent's Oath</h1><div class="logo-he">${tx('gameName')}</div></div>
        <div class="col">${cont}${neu}</div>
        <button type="button" class="corner s" data-a="settings">${icon('gear')}${tx('settings')}</button>
        ${opts.canQuit ? `<button type="button" class="corner q" data-a="quit">${icon('door')}${tx('quit')}</button>` : ''}
        <div class="sync">${tx(st.cloud ? 'sync' : 'syncLocal')}</div>`;
      return;
    }
    const del = st.screen !== 'continue';
    const head = del ? `<h2>${tx('fullTitle')}</h2><p>${tx('fullSub')}</p>` : `<h2>${tx('pickTitle')}</h2><p>${tx('pickSub')}</p>`;
    let out = `<div class="ttl">${head}<div class="rule"></div></div>
      <div class="cards" role="group" aria-label="${del ? tx('fullTitle') : tx('pickTitle')}">${list.map((s, i) => card(s, i, del)).join('')}</div>
      <div class="foot">${hint('←→', tx('move'))}${hint('Enter', del ? tx('del') : tx('play'))}<button type="button" class="hint hb" data-a="back"><kbd>Esc</kbd>${tx('back')}</button></div>`;
    if (st.screen === 'confirm') {
      const s = st.slots.find((x) => x.n === st.del), m = summaryOf(s.data), area = m.area ? L2(m.area.he, m.area.en) : '';
      out += `<div class="dim"></div><div class="plaque" role="alertdialog" aria-modal="true" aria-labelledby="hconf-t" aria-describedby="hconf-d">
        <span class="warn">${icon('warn', 4)}</span><h3 id="hconf-t">${tx('confirmTitle')}</h3>
        <div class="mini"><img src="${pic(s)}" alt=""><div><b>${chapLabel(m.ch)}: ${esc(chapName(m.ch))}</b><span>${esc(area)} · ${tx('lv')} <span class="num">${m.lv}</span> · <span class="num">${fmtTime(m.pt)}</span> · ${fmtWhen(m.t)}</span></div></div>
        <p id="hconf-d"><strong>${tx('confirmBody')}</strong><br>${tx('confirmThen')}</p>
        <div class="btns"><button type="button" class="btn keep" data-a="keep">${tx('keep')}</button><button type="button" class="btn kill" data-a="kill">${icon('trash')}${tx('delForever')}</button></div></div>`;
    }
    scene.innerHTML = out;
  }

  // focus: the element that has it shows the breathing gold ring (.focus), the mouse moves it too
  const focusables = () => [...scene.querySelectorAll(st.screen === 'confirm' ? '.plaque button' : st.screen === 'home' ? '.plq, .corner' : '.card')];
  function focusAt(elm) { if (!elm) return; elm.focus({ preventScroll: true }); }
  scene.addEventListener('focusin', (e) => { for (const b of scene.querySelectorAll('.focus')) b.classList.remove('focus'); const b = e.target.closest('.plq, .card, .corner, .btn'); if (b) b.classList.add('focus'); });
  scene.addEventListener('pointermove', (e) => { const b = e.target.closest('.plq, .card, .corner, .btn'); if (b && document.activeElement !== b) focusAt(b); });

  function go(screen, focusSel) {
    st.screen = screen; render();
    const f = focusSel ? scene.querySelector(focusSel) : focusables()[0];
    focusAt(f);
  }
  async function act(a, b) {
    opts.sfx?.('ui');
    if (a === 'continue') return go('continue', '.card');
    if (a === 'new') {
      const free = st.slots.find((s) => !s.data);
      if (free) return finish(() => opts.onNew(free.n));
      return go('new', '.card');
    }
    if (a === 'settings') return opts.onSettings(() => focusAt(scene.querySelector('[data-a=settings]')));
    if (a === 'quit') return opts.onQuit();
    if (a === 'back') return back();
    if (a === 'keep') return go('new', `.card[data-slot="${st.del}"]`);
    if (a === 'kill') {
      const n = st.del; if (!n || st.killing) return; st.killing = true;
      opts.sfx?.('hit_blade');
      await opts.deleteSlot(n);
      return finish(() => opts.onNew(n));
    }
    if (b?.classList.contains('card')) {
      const n = +b.dataset.slot, s = st.slots.find((x) => x.n === n);
      if (st.screen === 'continue') return finish(() => opts.onPlay(n, s.data));
      st.del = n; return go('confirm', '.btn.keep');
    }
  }
  function back() {
    if (st.screen === 'confirm') return go('new', `.card[data-slot="${st.del}"]`);
    if (st.screen === 'continue' || st.screen === 'new') { const was = st.screen; go('home', was === 'continue' ? '[data-a=continue]' : '[data-a=new]'); }
  }
  function finish(fn) { removeEventListener('keydown', onKey, true); removeEventListener('resize', fit); el.remove(); fn(); }
  scene.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !scene.contains(b)) return; act(b.dataset.a, b); });

  function onKey(e) {
    if (!el.isConnected || st.screen === 'loading') return;
    if (opts.busy?.()) return; // the settings, keys or how-to window is open over the home: it has the keys
    const list = focusables(); if (!list.length) return;
    let i = list.indexOf(document.activeElement);
    const rtl = document.documentElement.dir === 'rtl';
    const k = e.key;
    let n = null;
    if (st.screen === 'home') {
      if (k === 'ArrowDown') n = i + 1; else if (k === 'ArrowUp') n = i - 1;
      else if (k === 'ArrowRight' || k === 'ArrowLeft') { if (document.activeElement?.classList.contains('corner')) { const c = [...scene.querySelectorAll('.corner')]; if (c.length > 1) n = list.indexOf(c[(c.indexOf(document.activeElement) + 1) % c.length]); } }
    } else {
      // cards run in reading order: in Hebrew the next one is to the left
      if (k === 'ArrowRight') n = i + (rtl ? -1 : 1); else if (k === 'ArrowLeft') n = i + (rtl ? 1 : -1);
    }
    if (n != null) { e.preventDefault(); e.stopPropagation(); if (i < 0) n = 0; focusAt(list[(n + list.length) % list.length]); opts.sfx?.('ui', .5); return; }
    if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); e.stopPropagation(); if (st.screen !== 'home') { opts.sfx?.('ui'); back(); } return; }
    if (k === 'Enter' || k === ' ') {
      e.preventDefault(); e.stopPropagation();
      const b = i >= 0 ? list[i] : list[0];
      act(b.dataset.a, b);
    }
  }
  addEventListener('keydown', onKey, true);

  (async () => {
    render();
    try { st.slots = await opts.loadSlots(); } catch (e) { console.warn('slots', e); st.slots = [1, 2, 3].map((n) => ({ n, data: null })); }
    try { st.cloud = !!(await opts.cloud?.()); } catch { /* */ }
    if (!el.isConnected) return;
    go('home', '.plq');
  })();
  return { el, state: st, refresh: () => render() };
}
