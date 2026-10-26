// BETA ONLINE, Phase C: the sanctuary, where a signed-in player chooses a character (spec 5). It opens after the sign-in
// (home.js -> main.js). Roy 26.10 18:08: the same background as the campaign's home screen (its harbour at the hour,
// homescene.js createScene, used as it is), with a temple standing where Val stands there, and no Val; the characters
// stand in the temple, whole, head to feet, in the gear they wear now (temple.js, heroes.js).
// Roy 26.10 18:50 (spec "Character select redesign"): the temple much bigger, the five characters standing in it with
// room between them, no list on the side; an empty place shows a "+" to create a character there; a character shows
// its name and level above it, and Enter world and Delete right there; Delete very hard to set off by mistake. Three
// layouts to choose from (LAYOUTS, ?sanct=1|2|3 while Roy picks): they frame the temple differently and put the names
// and the buttons in different places; the rest is one screen.
// Delete: a small control of its own, apart from Enter world, opens a window that says it cannot be undone; the name
// has to be typed, and then the delete button held for two seconds (as the campaign's own save delete is held); the
// server compares the name again (delete_character).
// Keys: left / right choose a place in the temple (mirrored in Hebrew), Enter enters the world or creates, down goes to
// the chosen character's buttons and on to Settings / Sign out, up comes back; Shift + left / right moves the chosen
// character one place (saved on the server: reorder_characters); Delete opens the delete window; Esc closes a window.
// The mouse: a character or a "+" (click to choose, double-click to enter or create), and every button.
// Character creation (Phase D) is creator.js, on the same stage.
import * as THREE from '../three.module.min.js';
import { createRenderer } from '../render.js';
import { LANG } from '../i18n.js';
import { icon, hint, ICONS } from '../home.js';
import { drawTitleArt } from '../titleart.js';
import { createScene, LOOP } from '../homescene.js';
import { createTemple, templeBox } from './temple.js';
import { heroOf, settle, dropHero } from './heroes.js';
import { ot } from './strings.js';
import { errorText } from './messages.js';
import { normName } from './names.js';
import { uploadPortrait } from './portrait.js';
import { openCreator } from './creator.js';
import { safeAppearance } from './appearance.js';
// the way a hero fights (the weapon chosen at the start), shown beside its level
const fightStyle = (c) => ot(safeAppearance(c.appearance).weapon);

const STAGE_W = 1280, STAGE_H = 720, SLOTS = 5, HOLD_MS = 2000;
// a few more 9x9 pixel icons for these screens
Object.assign(ICONS, {
  up: ['....#....', '...###...', '..#####..', '.#######.', '#########', '...###...', '...###...', '...###...', '...###...'],
  down: ['...###...', '...###...', '...###...', '...###...', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  left: ['....#....', '...##....', '..###....', '.########', '#########', '.########', '..###....', '...##....', '....#....'],
  right: ['....#....', '....##...', '....###..', '########.', '#########', '########.', '....###..', '....##...', '....#....'],
  sun: ['....#....', '.#..#..#.', '..#####..', '..#####..', '#########', '..#####..', '..#####..', '.#..#..#.', '....#....'],
  moon: ['...####..', '..###....', '.###.....', '.###.....', '.###.....', '.###.....', '.####....', '..#####..', '...####..'],
  user: ['...###...', '..#####..', '..#####..', '...###...', '.........', '..#####..', '.#######.', '#########', '#########'],
  check: ['.........', '........#', '.......##', '......##.', '#....##..', '##..##...', '.####....', '..##.....', '.........'],
  turnL: ['..####...', '.#....#..', '#......#.', '#.......#', '###.....#', '.#......#', '.......#.', '..#...#..', '...###...'],
  turnR: ['...####..', '..#....#.', '.#......#', '#.......#', '#.....###', '#......#.', '.#.......', '..#...#..', '...###...'],
});
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lang = () => (LANG === 'he' ? 'he' : LANG === 'es' ? 'es' : 'en');
const fmtHour = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
// what a place needs from the server: the character, and from its last save the gear it wears and the weapon it holds
export const CHAR_SELECT = 'characters?select=id,slot,name,level,exp,appearance,portrait_png,portrait_at,gear:world->hero->gear,weapon:world->hero->>weapon&order=slot.asc';

// The three layouts Roy chooses from (spec 26.10 18:50). geo: the temple (temple.js: its middle, the top of its steps,
// its scale); Val's feet on the home screen are at x 464, y 286 of the harbour's 640 x 360.
//   1 "On Val's cliff": the temple stands exactly where Val stands (its middle on her, its steps under her feet), 1.35x the
//     first one; the title small in the corner; each name on a dark plaque over the head; Enter world under the chosen
//     character's feet, with the arrows to move it, and Delete a small separate link under that.
//   2 "Grand portico": the temple 2x, its steps on Val's ground line, centred on the screen (the pediment above the
//     picture); the game's name cut into the architrave; each name on a marble plate at the feet; the chosen character's
//     buttons in one row on the step under its plate (Settings / Sign out move up to the top corner to make room).
//   3 "Banners": the temple 1.75x, its steps on Val's ground line, its middle between the screen's and Val's; each name
//     on a banner hanging from the cornice above the character; one bar under the temple for the chosen character, with
//     Delete at its far end.
export const LAYOUTS = {
  1: { id: 1, geo: { tx: 464, sy: 286, k: 1.35 }, logo: 'corner', tag: 'plaque', acts: 'feet' },
  2: { id: 2, geo: { tx: 320, sy: 286, k: 2 }, logo: 'architrave', tag: 'plate', acts: 'plinth' },
  3: { id: 3, geo: { tx: 400, sy: 286, k: 1.75 }, logo: 'corner', tag: 'banner', acts: 'bar' },
};
export const layoutOf = (q = globalThis.location?.search || '') => LAYOUTS[+(new URLSearchParams(q).get('sanct')) || 1] || LAYOUTS[1];

// the 3D side: a small renderer for heroes on this stage, lit by the harbour's hour (as homescene.js renderV lights Val).
// size: the canvas in pixels; frame: metres from the feet up that fit its height (the whole figure, an upright spear too)
export function heroStage({ size = [72, 128], frame = 2.46, fov = 14 } = {}) {
  const c = document.createElement('canvas');
  const R = createRenderer(c, { fixed: size, alpha: true, shadows: false, fov, outlinePx: 1 });
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 1); sun.position.set(-6, 10, 8); scene.add(sun);
  const rim = new THREE.DirectionalLight('#ffffff', 1); rim.position.set(-6, 4, -6); scene.add(rim);
  const fire = new THREE.DirectionalLight('#ffa860', 0); fire.position.set(5, 2, 6); scene.add(fire); // the braziers
  const d = (frame / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2)), cy = frame / 2 - .03;
  R.camera.position.set(0, cy + .25, d); R.camera.lookAt(0, cy, 0); R.camera.near = 1; R.camera.far = d + 10; R.camera.updateProjectionMatrix(); R.camera.updateMatrixWorld();
  const foot = (1 - (new THREE.Vector3(0, 0, 0).project(R.camera).y + 1) / 2) * size[1]; // where the feet are, in canvas pixels
  const head = (1 - (new THREE.Vector3(0, 1.9, 0).project(R.camera).y + 1) / 2) * size[1]; // the top of the head (and hair)
  return {
    R, scene, size, foot, head,
    light(P) {
      const S = P.S;
      hemi.color.copy(S.sky); hemi.groundColor.copy(S.ground); hemi.intensity = S.hemiI * 1.05 + .15;
      sun.color.copy(S.sun); sun.intensity = S.sunI * .95 + .1;
      rim.color.copy(P.night > .5 ? S.moonC : S.glow); rim.intensity = .9 + S.glowK;
      fire.intensity = .15 + P.night * .65;
    },
    // draw rig r (alone) into the 2D canvas `out`
    draw(r, out) {
      scene.add(r.root);
      try { R.render(scene); const x = out.getContext('2d'); x.clearRect(0, 0, out.width, out.height); x.drawImage(R.renderer.domElement, 0, 0, out.width, out.height); }
      finally { scene.remove(r.root); }
    },
    dispose() { try { R.renderer.dispose(); R.renderer.forceContextLoss?.(); } catch { /* */ } },
  };
}

// opts: client (js/online/client.js), clock (worldclock.js), sfx(name, vol), music(name), onSettings(back), canQuit, onQuit(),
// onSignOut(), onEnter(row), busy() -> true while a game window (settings) is open over it, select: an id to choose,
// notice: { text, kind } to show first, hour: a forced hour (tests, screenshots), still: no motion, layout: 1 | 2 | 3
export function openSanctuary(root, opts) {
  const LY = LAYOUTS[opts.layout] || layoutOf(), G = LY.geo, B = templeBox(G);
  const el = document.createElement('div'); el.id = 'title'; el.className = `home sanct ly${LY.id}`;
  el.innerHTML = `<div class="hstage" data-screen="select"><canvas class="sea"></canvas><canvas class="ktemple"></canvas><div class="shade"></div><div class="heroes"></div><canvas class="frieze"></canvas><div class="scene"></div></div>`;
  root.appendChild(el);
  const stage = el.querySelector('.hstage'), scene = el.querySelector('.scene'), heroesEl = el.querySelector('.heroes');
  const fit = () => { const k = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H); stage.style.transform = `translate(-50%, -50%) scale(${k})`; };
  addEventListener('resize', fit); fit();
  const rtl = () => document.documentElement.dir === 'rtl';
  const still = opts.still || matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const cssX = (sx) => (rtl() ? STAGE_W - sx * 2 : sx * 2); // a scene x on the stage (in Hebrew the harbour and the temple are mirrored, as on the home screen)

  // ---- the harbour at the world's hour, the temple on the cliff
  const forced = Number.isFinite(opts.hour) ? opts.hour : null;
  const hourNow = () => forced ?? opts.clock?.hour() ?? 21;
  let hour = hourNow();
  const sea = createScene(el.querySelector('.sea'), { hour });
  const temple = createTemple(el.querySelector('.ktemple'), { hour, geo: G });
  const HS = heroStage({ size: [Math.round(72 * G.k), Math.round(128 * G.k)] });
  const relight = () => { HS.light(temple.palette); stage.dataset.light = temple.palette.dark ? 'dark' : 'light'; };
  relight();
  try { const art = drawTitleArt({ portrait: false }), fz = el.querySelector('.frieze'); fz.width = art.width; fz.height = 40; fz.getContext('2d').drawImage(art, 0, art.height - 40, art.width, 40, 0, 0, art.width, 40); } catch { /* */ }

  // ---- where things stand, in stage (css) pixels
  const at = {
    x: (i) => cssX(temple.bayX(i)), feet: G.sy * 2 + 2, bay: B.bay * 2,
    get head() { return this.feet - (HS.foot - HS.head) * 2; },
    arch: (G.sy - Math.round(110 * G.k)) * 2, ent: B.entTop * 2,
  };

  // ---- state
  const st = { chars: Array(SLOTS).fill(null), sel: 0, loaded: false, failed: '', busy: false, modal: null, note: opts.notice || null, rigs: Array(SLOTS).fill(null), screen: 'select', creator: null };
  const user = () => opts.client?.user?.username || '';
  const count = () => st.chars.filter(Boolean).length;
  const cur = () => st.chars[st.sel];

  // ---- the heroes in their bays: a canvas each (2x), the feet on the temple's top step
  const cv = Array.from({ length: SLOTS }, (_, i) => {
    const c = document.createElement('canvas'); c.width = HS.size[0]; c.height = HS.size[1]; c.className = 'hero'; c.dataset.slot = i;
    c.style.width = HS.size[0] * 2 + 'px'; c.style.height = HS.size[1] * 2 + 'px';
    heroesEl.appendChild(c); return c;
  });
  function place() {
    cv.forEach((c, i) => { c.style.left = (at.x(i) - HS.size[0]) + 'px'; c.style.top = (at.feet - HS.foot * 2) + 'px'; });
  }
  function rigFor(i) {
    const ch = st.chars[i];
    if (!ch) { if (st.rigs[i]) { dropHero(st.rigs[i].r); st.rigs[i] = null; } return null; }
    const key = ch.id + JSON.stringify([ch.appearance, ch.gear, ch.weapon]);
    if (st.rigs[i]?.key === key) return st.rigs[i].r;
    if (st.rigs[i]) dropHero(st.rigs[i].r);
    const r = heroOf(ch); settle(r, 30);
    st.rigs[i] = { key, r }; return r;
  }
  // each hero faces us, turned a touch toward the middle of the temple
  const yawOf = (i) => (2 - i) * (rtl() ? -.1 : .1);
  function drawHero(i) {
    const c = cv[i], r = rigFor(i);
    c.classList.toggle('sel', i === st.sel);
    if (!r) { c.getContext('2d').clearRect(0, 0, c.width, c.height); return; }
    r.root.rotation.y = yawOf(i);
    HS.draw(r, c);
  }
  const drawHeroes = () => { for (let i = 0; i < SLOTS; i++) drawHero(i); };

  // ---- the page
  const px = (v) => `${Math.round(v)}px`;
  function slotHTML(i) {
    const ch = st.chars[i], sel = i === st.sel, x = at.x(i), w = at.bay - 14, top = at.head - 12, h = at.feet - at.head + 18;
    const label = ch ? `${ch.name}. ${ot('lv')} ${ch.level}. ${fightStyle(ch)}` : `${ot('empty')}. ${ot('create')}`;
    return `<button type="button" class="splace${ch ? '' : ' empty'}${sel ? ' sel' : ''}" data-slot="${i}" role="radio" aria-checked="${sel}" tabindex="${sel ? 0 : -1}" aria-label="${esc(label)}"
      style="left:${px(x - w / 2)};top:${px(top)};width:${px(w)};height:${px(h)}">${ch ? '' : `<span class="splus">${icon('plus', 4)}</span><span class="spl">${ot('newHere')}</span>`}</button>`;
  }
  function tagHTML(i) {
    const ch = st.chars[i]; if (!ch) return '';
    const x = at.x(i), sel = i === st.sel ? ' sel' : '';
    const inner = `<b><bdi>${esc(ch.name)}</bdi></b><span class="m">${ot('lv')} <span class="num">${ch.level}</span> · ${fightStyle(ch)}</span>`;
    if (LY.tag === 'plaque') return `<div data-slot="${i}" class="stag plaque${sel}" style="left:${px(x)};top:${px(at.head - 10)}">${inner}</div>`;
    if (LY.tag === 'plate') return `<div data-slot="${i}" class="stag plate${sel}" style="left:${px(x)};top:${px(at.feet + 8 * G.k)}">${inner}</div>`;
    return `<div data-slot="${i}" class="stag banner${sel}" style="left:${px(x)};top:${px(at.ent + 6)};width:${px(at.bay - 22)}">${inner}</div>`;
  }
  const moveBtns = () => [`<button type="button" class="act ic mv" data-a="moveL" aria-label="${ot('moveL')}" title="${ot('moveL')}">${icon('left')}</button>`,
    `<button type="button" class="act ic mv" data-a="moveR" aria-label="${ot('moveR')}" title="${ot('moveR')}">${icon('right')}</button>`];
  function actsHTML() {
    const ch = cur(); if (!ch) return '';
    const i = st.sel, x = at.x(i), [mL, mR] = moveBtns();
    const go = `<button type="button" class="act go" data-a="enter">${icon('play')}<span>${ot('enter')}</span></button>`;
    const del = `<button type="button" class="act del" data-a="delete">${icon('trash')}<span>${ot('delMore')}</span></button>`;
    // the move buttons in the order they point on screen (left first), whatever the reading direction (a row is laid out
    // right to left in Hebrew, so there the right one comes first)
    const moves = rtl() ? [mR, mL] : [mL, mR];
    if (LY.acts === 'feet') return `<div class="hacts feet" role="group" aria-label="${ot('acts')}: ${esc(ch.name)}" style="left:${px(x)};top:${px(at.feet + 30 * G.k)}"><div class="hr1">${moves[0]}${go}${moves[1]}</div><div class="hr2">${del}</div></div>`;
    if (LY.acts === 'plinth') { // one row under the hero's plate, kept on the screen at the ends
      const left = Math.max(250, Math.min(STAGE_W - 250, x));
      return `<div class="hacts plinth" role="group" aria-label="${ot('acts')}: ${esc(ch.name)}" style="left:${px(left)};top:${px(at.feet + 36 * G.k)}">${moves[0]}${go}${moves[1]}${del}</div>`;
    }
    return `<div class="hacts hbar" role="group" aria-label="${ot('acts')}: ${esc(ch.name)}" style="left:${px(cssX(G.tx))};top:${px(at.feet + 40 * G.k)}">${moves[0]}${go}${moves[1]}<i class="hsep"></i>${del}</div>`;
  }
  function render() {
    stage.dataset.screen = st.screen;
    if (st.screen !== 'select') return;
    const n = count(), ch = cur(), P = temple.palette;
    const logo = LY.logo === 'architrave'
      ? `<div class="head carved" style="top:${px(B.archTop * 2)};height:${px(at.arch - B.archTop * 2)};left:${px(cssX(G.tx))}"><h1 class="logo">The Serpent's Oath</h1><div class="logo-he">שבועת הנחש</div></div>`
      : `<div class="head small"><h1 class="logo">The Serpent's Oath</h1><div class="logo-he">שבועת הנחש</div></div>`;
    const heading = `<div class="shead"><span class="obadge">${ot('badge')}</span><b>${ot('chars')}</b><span class="cnt num">${n} / ${SLOTS}</span></div>`;
    const note = `<p class="snote${st.note?.kind ? ' ' + st.note.kind : ''}" role="status" aria-live="polite">${esc(st.note?.text || (st.loaded && n >= SLOTS && !ch ? ot('full') : ''))}</p>`;
    const acct = `<div class="sacct"><span class="who">${icon('user')}<span>${ot('signedAs')} <bdi>${esc(user())}</bdi></span></span><span class="wclock" title="${ot('worldHour')}" aria-label="${ot('worldHour')} ${fmtHour(hour)}">${icon(P.night > .5 ? 'moon' : 'sun')}<span class="num">${fmtHour(hour)}</span></span></div>`;
    let body;
    if (!st.loaded) body = `<div class="sload" role="status">${st.failed ? `<p class="omsg err">${esc(st.failed)}</p><button type="button" class="sb big" data-a="retry">${icon('back')}${ot('retry')}</button>` : `<p class="wait">${ot('loading')}</p>`}</div>`;
    else body = `<div class="splaces" role="radiogroup" aria-label="${ot('chars')}">${Array.from({ length: SLOTS }, (_, i) => slotHTML(i)).join('')}</div>
      <div class="stags" aria-hidden="true">${Array.from({ length: SLOTS }, (_, i) => tagHTML(i)).join('')}</div>${actsHTML()}`;
    const foot = `<div class="sfoot"><button type="button" class="sb" data-a="settings">${icon('gear')}${ot('settings')}</button><button type="button" class="sb" data-a="signout">${icon('door')}${ot('signOut')}</button>${opts.canQuit ? `<button type="button" class="sb" data-a="quit">${icon('door')}${ot('quit')}</button>` : ''}</div>`;
    const keys = st.loaded ? `<div class="skeys">${hint(rtl() ? '→ ←' : '← →', ot('choose'))}${hint('Enter', ch ? ot('enter') : ot('create'))}${ch ? hint('Shift ' + (rtl() ? '→ ←' : '← →'), ot('move')) : ''}</div>` : '';
    let modal = '';
    if (st.modal?.kind === 'delete') {
      const d = st.modal, c = st.chars[d.i];
      modal = `<div class="dim"></div><div class="modal sdel" role="alertdialog" aria-modal="true" aria-labelledby="sdel-t" aria-describedby="sdel-d">
        <div class="top">${icon('warn')}${ot('del')}</div><div class="bd">
        <h3 id="sdel-t">${ot('delTitle')}</h3>
        <div class="hwho"><canvas class="dpic" width="${HS.size[0]}" height="${HS.size[1]}"></canvas><div><b><bdi>${esc(c.name)}</bdi></b><span>${ot('lv')} <span class="num">${c.level}</span> · ${fightStyle(c)}</span></div></div>
        <p id="sdel-d"><strong>${ot('delWarn')}</strong></p>
        <label class="fld"><span>${ot('delType', { name: `<bdi class="nm">${esc(c.name)}</bdi>` })}</span><input class="in" name="confirm" type="text" autocomplete="off" spellcheck="false" maxlength="40" dir="auto" aria-label="${ot('delField')}" value="${esc(d.typed || '')}" ${d.busy ? 'disabled' : ''}></label>
        <p class="omsg ${d.err ? 'err' : d.ready ? 'ok' : ''}" role="status" aria-live="polite">${esc(d.err || (d.ready ? ot('delHoldGo') : ''))}</p>
        <div class="btns"><button type="button" class="mb keep" data-a="keep">${ot('delKeep')}</button><button type="button" class="mb hold kill" data-a="kill" ${d.busy ? 'aria-busy="true"' : ''}>${icon('trash')}<span>${d.busy ? ot('delBusy') : ot('delHold')}</span></button></div>
        <span class="hnote">${ot('delHoldNote')}</span></div></div>`;
    }
    scene.innerHTML = logo + `<div class="stop">${heading}${note}</div>` + acct + body + foot + keys + modal;
    if (st.modal?.kind === 'delete') { const c = scene.querySelector('.dpic'), r = rigFor(st.modal.i); if (c && r) { r.root.rotation.y = .3; HS.draw(r, c); r.root.rotation.y = yawOf(st.modal.i); } syncKill(); }
  }
  const setNote = (text, kind = '') => { st.note = text ? { text, kind } : null; const n = scene.querySelector('.snote'); if (n) { n.className = 'snote ' + kind; n.textContent = text || ''; } };

  // ---- focus: the element that has it shows it (.focus)
  const SEL = '.splace, .act, .sb, .mb, .in';
  const focusAt = (e) => e?.focus({ preventScroll: true });
  scene.addEventListener('focusin', (e) => { for (const b of scene.querySelectorAll('.focus')) b.classList.remove('focus'); const b = e.target.closest(SEL); if (b) b.classList.add('focus'); });
  const slotBtn = (i) => scene.querySelector(`.splace[data-slot="${i}"]`);
  const actBtns = () => [...scene.querySelectorAll('.hacts .act')].filter((b) => !b.disabled);
  const footBtns = () => [...scene.querySelectorAll('.sfoot .sb')];

  function choose(i, { focus = true, sound = true } = {}) {
    i = Math.max(0, Math.min(SLOTS - 1, i));
    const was = st.sel; st.sel = i;
    if (sound && was !== i) opts.sfx?.('ui', .5);
    render(); drawHero(was); drawHero(i);
    if (focus) focusAt(slotBtn(i));
  }
  // move the chosen hero one place to the left (-1) or right (+1) on screen, swapping with whoever is there
  async function move(screenDir) {
    const ch = cur(); if (!ch || st.busy) return;
    const d = rtl() ? -screenDir : screenDir, j = st.sel + d; if (j < 0 || j >= SLOTS) { opts.sfx?.('ui', .3); return; }
    const before = st.chars.slice(), beforeR = st.rigs.slice();
    [st.chars[st.sel], st.chars[j]] = [st.chars[j], st.chars[st.sel]]; [st.rigs[st.sel], st.rigs[j]] = [st.rigs[j], st.rigs[st.sel]];
    const from = st.sel, onBtn = document.activeElement?.dataset?.a; st.sel = j; opts.sfx?.('equip', .6);
    render(); drawHero(from); drawHero(j);
    focusAt(onBtn === 'moveL' || onBtn === 'moveR' ? scene.querySelector(`[data-a=${onBtn}]`) : slotBtn(j));
    st.busy = true;
    try { await opts.client.rpc('reorder_characters', { p_order: st.chars.map((c) => c?.id ?? null) }); if (el.isConnected) setNote(ot('moved'), 'ok'); }
    catch (e) {
      if (!el.isConnected) return;
      st.chars = before; st.rigs = beforeR; st.sel = from; setNote(errorText(e, lang()), 'err'); st.busy = false; await load({ keepNote: true, select: ch.id });
    } finally { st.busy = false; }
  }

  // ---- delete: the window, the typed name, the held button, the server's word
  function openDelete() {
    const ch = cur(); if (!ch || st.busy) return;
    opts.sfx?.('ui'); st.modal = { kind: 'delete', i: st.sel, typed: '', err: '', ready: false, busy: false, back: document.activeElement?.dataset?.a || null };
    render(); focusAt(scene.querySelector('.modal .in'));
  }
  const typedOk = () => { const d = st.modal, c = d && st.chars[d.i]; return !!c && normName(String(d.typed || '').trim()) === normName(c.name); };
  function syncKill() { const b = scene.querySelector('.mb.kill'); if (b) { const ok = typedOk() && !st.modal.busy; b.disabled = !ok; b.setAttribute('aria-disabled', String(!ok)); } }
  function closeModal() {
    if (!st.modal || st.modal.busy) return;
    holdCancel();
    const back = st.modal.back; st.modal = null; opts.sfx?.('ui', .6); render();
    focusAt(back === 'delete' ? scene.querySelector('[data-a=delete]') : slotBtn(st.sel));
  }
  // the name typed and Enter pressed in the field: not a delete, only the way to the button that has to be held
  function nameEntered() {
    const d = st.modal; if (!d || d.busy) return;
    if (!typedOk()) { d.err = ot('delNoMatch'); d.ready = false; render(); focusAt(scene.querySelector('.modal .in')); opts.sfx?.('ui', .4); return; }
    d.err = ''; d.ready = true; render(); focusAt(scene.querySelector('.mb.kill')); opts.sfx?.('ui', .5);
  }
  let hold = null, holdT0 = 0;
  function holdStart() {
    const b = scene.querySelector('.mb.kill'); if (!b || b.disabled || hold || !st.modal || st.modal.busy) return;
    b.classList.add('holding'); b.style.setProperty('--hold', HOLD_MS + 'ms');
    holdT0 = performance.now(); hold = setTimeout(holdDone, HOLD_MS);
  }
  function holdCancel() { if (!hold) return; clearTimeout(hold); hold = null; scene.querySelector('.mb.kill')?.classList.remove('holding'); }
  function holdStop() { if (!hold) return; if (performance.now() - holdT0 >= HOLD_MS) return holdDone(); holdCancel(); }
  function holdDone() { clearTimeout(hold); hold = null; doDelete(); }
  scene.addEventListener('pointerdown', (e) => { const b = e.target.closest('.mb.kill'); if (b && !b.disabled) { e.preventDefault(); focusAt(b); holdStart(); } });
  addEventListener('pointerup', holdStop); scene.addEventListener('pointercancel', holdCancel);
  async function doDelete() {
    const d = st.modal; if (!d || d.busy) return;
    const c = st.chars[d.i];
    if (!typedOk()) { d.err = ot('delNoMatch'); render(); focusAt(scene.querySelector('.modal .in')); opts.sfx?.('ui', .4); return; }
    d.busy = true; d.err = ''; render();
    try {
      await opts.client.rpc('delete_character', { p_id: c.id, p_confirm_name: String(d.typed).trim() });
      if (!el.isConnected) return;
      opts.sfx?.('break', .8);
      st.modal = null; if (st.rigs[d.i]) { dropHero(st.rigs[d.i].r); st.rigs[d.i] = null; } st.chars[d.i] = null;
      st.note = { text: ot('delDone', { name: c.name }), kind: 'ok' };
      render(); drawHeroes(); focusAt(slotBtn(st.sel));
    } catch (e) {
      if (!el.isConnected) return;
      d.busy = false; d.err = errorText(e, lang()); render(); focusAt(scene.querySelector('.modal .in')); opts.sfx?.('ui', .4);
    }
  }

  // ---- enter, create, settings, sign out
  let leaving = false;
  function finish(fn) {
    if (leaving) return; leaving = true;
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('pointerup', holdStop); removeEventListener('resize', fit);
    st.creator?.destroy(); for (const x of st.rigs) if (x) dropHero(x.r); HS.dispose();
    el.remove(); fn?.();
  }
  function enter() {
    const ch = cur(); if (!ch || st.busy) return;
    opts.sfx?.('door_temple', .8); setNote(ot('entering'), '');
    st.busy = true; scene.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    stage.classList.add('leaving');
    setTimeout(() => finish(() => opts.onEnter?.(ch)), still ? 0 : 450);
  }
  function create() {
    if (st.busy) return;
    if (count() >= SLOTS) { setNote(ot('full'), 'err'); opts.sfx?.('ui', .4); return; }
    opts.sfx?.('ui');
    st.screen = 'create'; st.modal = null; stage.dataset.screen = 'create'; scene.innerHTML = '';
    const back = (note, id) => { st.creator?.destroy(); st.creator = null; st.screen = 'select'; relight(); st.note = note || null; return id ? load({ select: id, keepNote: true }) : (render(), drawHeroes(), focusAt(slotBtn(st.sel))); };
    st.creator = openCreator(scene, {
      client: opts.client, sfx: opts.sfx, temple, rtl, still, cssX,
      back: () => back(),
      made: (row, note) => back(note, row.id),
    });
  }
  async function signOut() {
    if (st.busy) return; st.busy = true; opts.sfx?.('ui');
    try { await opts.client?.signOut(); } finally { finish(() => opts.onSignOut?.()); }
  }
  function act(a, b) {
    if (st.busy && a !== 'keep') return;
    if (a === 'enter') return enter();
    if (a === 'create') return create();
    if (a === 'moveL') return move(-1);
    if (a === 'moveR') return move(1);
    if (a === 'delete') return openDelete();
    if (a === 'keep') return closeModal();
    if (a === 'kill') return; // (held, not clicked)
    if (a === 'retry') { opts.sfx?.('ui'); return load(); }
    if (a === 'settings') { opts.sfx?.('ui'); return opts.onSettings?.(() => focusAt(scene.querySelector('[data-a=settings]'))); }
    if (a === 'signout') return signOut();
    if (a === 'quit') { opts.sfx?.('ui'); return opts.onQuit?.(); }
    if (b?.dataset.slot != null) { const i = +b.dataset.slot; if (i !== st.sel) choose(i); else if (!st.chars[i]) create(); else focusAt(slotBtn(i)); }
  }
  scene.addEventListener('click', (e) => { if (st.screen !== 'select') return; const b = e.target.closest('button'); if (!b || !scene.contains(b) || b.disabled) return; act(b.dataset.a, b); });
  scene.addEventListener('dblclick', (e) => { if (st.screen !== 'select' || st.modal) return; const b = e.target.closest('.splace'); if (!b) return; const i = +b.dataset.slot; if (i === st.sel && st.chars[i]) enter(); });
  scene.addEventListener('input', (e) => { if (st.modal && e.target.name === 'confirm') { st.modal.typed = e.target.value; st.modal.err = ''; st.modal.ready = false; const m = scene.querySelector('.modal .omsg'); if (m) { m.textContent = ''; m.className = 'omsg'; } syncKill(); } });

  function onKey(e) {
    if (!el.isConnected || leaving) return;
    if (opts.busy?.()) return; // the settings window is open over it: it has the keys
    if (st.screen === 'create') { st.creator?.onKey(e); return; }
    const k = e.key, a = document.activeElement;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (st.modal) { // the delete window keeps the focus inside it
      const list = [...scene.querySelectorAll('.modal .in, .modal .mb')].filter((x) => !x.disabled);
      if (k === 'Escape') { stop(); return closeModal(); }
      if (k === 'Tab') { stop(); holdCancel(); const i = list.indexOf(a); focusAt(list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]); return; }
      if (a?.matches('input')) { e.stopPropagation(); if (k === 'Enter') { e.preventDefault(); nameEntered(); } else if (k === 'ArrowDown') { e.preventDefault(); focusAt(scene.querySelector('.mb.keep')); } return; }
      if (k === 'ArrowLeft' || k === 'ArrowRight') { stop(); holdCancel(); const bs = list.filter((x) => x.matches('.mb')); const i = bs.indexOf(a); focusAt(bs[(i + 1) % bs.length] || bs[0]); return; }
      if (k === 'ArrowUp') { stop(); holdCancel(); focusAt(scene.querySelector('.modal .in')); return; }
      if (k === 'Enter' || k === ' ') { stop(); if (a?.dataset?.a === 'kill') { if (!e.repeat) holdStart(); return; } if (!e.repeat && a?.dataset?.a) act(a.dataset.a, a); return; }
      return;
    }
    if (!st.loaded) { if ((k === 'Enter' || k === ' ') && a?.dataset?.a) { stop(); act(a.dataset.a, a); } return; }
    const side = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, vert = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
    const onSlot = !!a?.classList?.contains('splace') || !scene.contains(a);
    if (e.shiftKey && side) { stop(); move(side); return; }
    if (side) {
      stop();
      if (onSlot) return choose(st.sel + (rtl() ? -side : side)); // the temple's places, as seen
      const row = a.closest('.hacts') ? actBtns() : footBtns(), i = row.indexOf(a), d = rtl() ? -side : side;
      focusAt(row[Math.max(0, Math.min(row.length - 1, i + d))]); opts.sfx?.('ui', .3); return;
    }
    if (vert) {
      stop();
      const groups = [[slotBtn(st.sel)], actBtns().filter((b) => b.dataset.a === 'enter'), actBtns().filter((b) => b.dataset.a === 'delete'), footBtns()].filter((g) => g.length && g[0]);
      const gi = groups.findIndex((g) => g.includes(a)), next = groups[Math.max(0, Math.min(groups.length - 1, (gi < 0 ? 0 : gi) + vert))];
      if (next && !next.includes(a)) { focusAt(next[0]); opts.sfx?.('ui', .3); }
      return;
    }
    if (k === 'Delete') { stop(); if (cur()) openDelete(); return; }
    if (k === 'Enter' || k === ' ') {
      stop(); if (e.repeat) return;
      if (onSlot) return cur() ? enter() : create();
      if (a?.dataset?.a) return act(a.dataset.a, a);
      return;
    }
    if (k === 'Escape') { stop(); focusAt(slotBtn(st.sel)); }
  }
  function onKeyUp(e) { if (st.modal && (e.key === 'Enter' || e.key === ' ')) holdStop(); }
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);

  // ---- loading the characters (and painting the picture of any that has none yet, for the website)
  async function load({ select, keepNote } = {}) {
    st.loaded = false; st.failed = ''; if (!keepNote) st.note = null; render();
    try {
      const rows = await opts.client.select(CHAR_SELECT);
      if (!el.isConnected) return;
      st.chars = Array(SLOTS).fill(null);
      for (const r of rows || []) if (r.slot >= 0 && r.slot < SLOTS) st.chars[r.slot] = r;
      const pick = select ?? opts.select, i = st.chars.findIndex((c) => c && c.id === pick);
      st.sel = i >= 0 ? i : Math.max(0, st.chars.findIndex(Boolean));
      st.loaded = true; render(); place(); drawHeroes(); focusAt(slotBtn(st.sel));
      portraits();
    } catch (e) {
      if (!el.isConnected) return;
      st.failed = `${ot('loadFail')} ${errorText(e, lang())}`; render(); focusAt(scene.querySelector('[data-a=retry]'));
    }
  }
  let painting = false;
  // the Hall of Fame's picture of each hero: painted when missing or more than a day old (leaving the world paints it too)
  const stale = (c) => !c.portrait_at || Date.now() - Date.parse(c.portrait_at) > 864e5;
  async function portraits() {
    if (painting) return; painting = true;
    try {
      for (const c of st.chars) {
        if (!c || (c.portrait_png && !stale(c)) || !el.isConnected) continue;
        try { c.portrait_png = await uploadPortrait(opts.client, c.id, c); c.portrait_at = new Date().toISOString(); } catch (e) { console.warn('portrait', e?.code || e); }
        await new Promise((r) => setTimeout(r, 50));
      }
    } finally { painting = false; }
  }

  // ---- the frame: the harbour's loop, the temple's fire, the chosen hero breathing; the hour every half a minute
  let last = performance.now(), lastSea = 0, lastHero = 0, lastHour = performance.now();
  const t0 = performance.now();
  function setHour(h) { hour = h; sea.setHour(h); temple.setHour(h); relight(); if (st.screen === 'select' && st.loaded) drawHeroes(); st.creator?.relight(); const c = scene.querySelector('.wclock .num'); if (c) c.textContent = fmtHour(h); }
  function frame(now) {
    if (!el.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (forced == null && now - lastHour > 30000) { lastHour = now; const h = hourNow(); if (Math.floor(h * 4) !== Math.floor(hour * 4)) setHour(h); else { hour = h; const c = scene.querySelector('.wclock .num'); if (c) c.textContent = fmtHour(h); } }
    if (now - lastSea >= 33) {
      lastSea = now; const t = still ? 7 : ((now - t0) / 1000 + 7) % LOOP;
      sea.draw(t); temple.draw(t, { sel: st.screen === 'select' && st.loaded ? st.sel : -1 });
    }
    if (st.screen === 'create') { st.creator?.frame(dt, now); return; }
    if (!still && st.loaded && now - lastHero >= 66) {
      const r = st.rigs[st.sel]?.r;
      if (r && st.chars[st.sel]) { settle(r, Math.max(1, Math.round((now - lastHero) / 16.7)), { moving: false, calm: true }); r.root.rotation.y = yawOf(st.sel); HS.draw(r, cv[st.sel]); }
      lastHero = now;
    }
  }
  sea.draw(7); temple.draw(7, { sel: -1 }); place(); requestAnimationFrame(frame);
  opts.music?.('temple');
  // the world clock: asked of the server once; the harbour is redrawn if that moves the hour
  if (forced == null && opts.clock && !opts.clock.synced) opts.clock.sync().then(() => { if (el.isConnected) { lastHour = 0; } });
  load({ select: opts.select, keepNote: true }); // (the notice the home handed over stays: "Your account is ready", an error)
  return { el, state: st, reload: () => load({ keepNote: true }), finish, setHour };
}
