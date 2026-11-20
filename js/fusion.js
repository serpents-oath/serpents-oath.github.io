// Round 28 (Roy): the Alchemist of every town fuses THREE copies of the same item into ONE of the next grade
// (Normal -> Masterwork -> Heroic; Heroic cannot be fused). Copies are counted by hero.spare (rpg.js): the first copy lives in
// hero.weapons / hero.gearOwned, every further one in hero.spare[id]. Weapons and gear alike, forged ids included.
// The panel (this file) draws itself with the UI kit (ui.kit) in the style of the shops.
// THE FATEFORGE (Roy 19.11: "there is the NPC that combines ITEMS, so it can be used to also combine these threads"): the same
// window has a second tab, "Fateforge" (fateforge.js: upgrading a piece with Fate Threads, spinning threads into finer ones);
// "Fusion" opens first and is exactly as it was. An upgraded piece (+N) is never offered for fusion (its upgrades are its own).
// Roy 20.11 ("In the campaign you turn this system off"): the campaign's window has no tabs at all, only Fusion, as before the
// Fateforge (g.fateforge.available(): online only).
import { L } from './text.js';
import { moveKey } from './input.js';
import { t, NAMES } from './i18n.js';
import { itemOf, gradeOf, withGrade, itemLevel, iconFor, ITEMS } from './weapons.js';
import { GRADES, gradeIndex } from './progress.js';
import { hasFF } from './fateforge_rules.js';
import { ffTabHtml, ffTabBind } from './fateforge_ui.js';

export const FUSE_N = 3; // copies it takes
export const fuseFee = (id) => { const d = itemOf(id); return 20 + Math.round(6 * itemLevel(d) * (gradeOf(id) + 1)); }; // drachmas: small, grows with level and grade
const TXT = {
  title: L('האלכימאי: איחוד פריטים', 'The Alchemist: fusion'),
  intro: L('שלושה פריטים זהים הופכים לאחד, בדרגה גבוהה יותר: רגיל למעולה, מעולה לגיבורי. פריט גיבורי כבר אי אפשר לשדרג.',
    'Three identical items become one of the next grade: Normal to Masterwork, Masterwork to Heroic. A Heroic item cannot be fused any higher.'),
  empty: L('אין לך שלושה פריטים זהים. קני עוד עותקים, או הביאי שלל ממפלצות ומשימות.', 'You have no three identical items yet. Buy more copies, or bring spoils from monsters and quests.'),
  fuse: L('לאחד', 'Fuse'), close: L('להתראות', 'Goodbye'), pick: L('בחרי פריט לאיחוד', 'Pick an item to fuse'),
  copies: (n) => L(`${n} עותקים`, `${n} copies`), fee: L('תשלום', 'Fee'), takes: L('שלושה עותקים', 'Three copies'), gives: L('עותק אחד', 'One copy'),
  worn: L('ענדת או אוחזת בו: החליפי אותו קודם, כדי שלא יישארו לך רק שלושה עותקים בשימוש.', 'It is in use and these are your only three copies: put something else on first.'),
  poor: L('אין מספיק דרכמות.', 'Not enough drachmas.'),
  done: L('האיחוד הצליח!', 'Fusion complete!'), made: L('נוצר', 'Created'), again: L('להמשיך', 'Continue'),
  left: (n) => L(`נשארו לך ${n}`, `${n} left`),
};
const FFT = { fusionTab: L('איחוד', 'Fusion'), tab: L('כור הגורל', 'Fateforge') };
const STAT = { dmg: L('נזק', 'Damage'), speed: L('מהירות', 'Speed'), guard: L('הגנה', 'Guard'), hp: L('חיים', 'Health'), mp: L('מאנה', 'Mana'), power: L('עוצמה', 'Power'), crit: L('קריט', 'Crit'),
  mpRegen: L('מאנה/שנ׳', 'Mana regen'), hpRegen: L('חיים/שנ׳', 'Health regen'), exp: L('ניסיון', 'Exp'), lifesteal: L('מנצל חיים', 'Lifesteal'), speedB: L('מהירות', 'Speed'), block: L('חסימה', 'Block') };

export class Fusion {
  constructor(g) { this.g = g; }
  // every id with at least three copies that can still go up a grade
  list() {
    const H = this.g.hero, ids = [...new Set([...H.weapons, ...H.gearOwned])];
    return ids.filter((id) => H.copies(id) >= FUSE_N && gradeOf(id) < 2 && itemOf(id) && !hasFF(id)).map((id) => ({ id, def: itemOf(id), copies: H.copies(id), fee: fuseFee(id), grade: gradeOf(id) }))
      .sort((a, b) => itemLevel(b.def) - itemLevel(a.def) || b.grade - a.grade);
  }
  // null when it can go ahead, else the text why not
  why(id) {
    const H = this.g.hero;
    if (gradeOf(id) >= 2) return L('גיבורי: אין דרגה גבוהה יותר', 'Heroic: no higher grade');
    if (hasFF(id)) return L('פריט משודרג בכור הגורל לא מתאחד', 'A Fateforge-upgraded item is not fused');
    if (H.copies(id) < FUSE_N) return L('חסרים עותקים', 'Not enough copies');
    if (H.copies(id) === FUSE_N && H.isWorn(id)) return TXT.worn;
    if (H.count('drachma') < fuseFee(id)) return TXT.poor;
    return null;
  }
  // returns the new id, or null
  fuse(id) {
    const g = this.g, H = g.hero;
    if (this.why(id)) return null;
    const out = withGrade(id, gradeOf(id) + 1);
    H.takeItem('drachma', fuseFee(id));
    H.loseCopies(id, FUSE_N);
    g.give(out, 1); // (a second copy of it counts as a spare; announces itself)
    g.syncHud?.(true); g.autosave?.();
    return out;
  }
  async open(npc) {
    const g = this.g, ui = g.ui;
    if (ui.modal || npc?.talking) return;
    if (npc) npc.talking = true;
    g.shops?.saleAt?.(npc); // (the shop dock prices a sale at this town's level)
    try { // Roy 27.10 (#11): the alchemist buys too: her "Sell" opens the sale window (shops.js sellWin), "Back" returns here
      while ((await this.panel(npc)) === 'sell' && g.shops && (await g.shops.sellWin(npc)) === 'back');
    } finally { if (npc) { npc.talking = false; if (npc.anim) npc.anim.talk = false; } g.autosave?.(); }
  }
  panel(npc) {
    const g = this.g, ui = g.ui, K = ui.kit, { esc, tx, iconAttr, rar, h } = K, H = g.hero;
    return new Promise((resolve) => {
      ui.closeShop?.();
      K.sfx('ui');
      const info = npc && NAMES[npc.key];
      const el = h(`<div id="shop" class="overlay qov shopov fusion" role="dialog" aria-modal="true" aria-labelledby="fusettl">
        <div class="qscroll"><div class="rod" aria-hidden="true"></div><div class="sheet scrolly"></div><div class="rod" aria-hidden="true"></div></div></div>`);
      K.root.appendChild(el);
      ui.questOpen = true; ui._adv = null;
      const sheet = el.querySelector('.sheet'), prevFocus = document.activeElement;
      // dragall (Roy 19.11: "all the windows in the game can be moved"): a window like the shop's (winmgr.js), dragged by its
      // rods and by its title (the title is drawn again with the sheet: draw() hands the new one over)
      const rods = el.querySelectorAll('.qscroll > .rod'), fWin = K.makeDraggable(el.querySelector('.qscroll'), { id: 'fusion', handle: rods[0], layer: el });
      fWin.addHandle(rods[1]);
      let sel = null, result = null, tab = 'fuse'; const ffS = {}; // (tab: 'fuse' as before, or 'ff' the Fateforge; ffS: its own state, fateforge_ui.js)
      const gname = (id) => tx(itemOf(id).name);
      const tags = (d, id, lvl) => `<span class="tags shoptags"><span class="rar r-${rar(d.rarity)}">${tx(ui.gradeTxt(d.rarity))}</span>${ui.minLvTag(itemLevel(d), lvl)}</span>`;
      const icon = (id, cls = 'bigic') => `<span class="${cls} r-${rar(itemOf(id).rarity)}"><span class="tic" ${iconAttr(iconFor(id), id, 'diamond')}></span></span>`;
      const fmtv = (k, v) => (k === 'speed' ? (+v).toFixed(2) : Math.abs(v) < 1.5 && k !== 'dmg' && k !== 'hp' && k !== 'mp' ? Math.round(v * 100) + '%' : Math.round(v * 10) / 10);
      const stats = (a, b) => {
        const rows = [];
        if (a.dmg != null) for (const k of ['dmg']) rows.push([k, a[k], b[k]]);
        const keys = new Set([...Object.keys(a.bonus || {}), ...Object.keys(b.bonus || {})]);
        for (const k of keys) rows.push([k, a.bonus?.[k] ?? 0, b.bonus?.[k] ?? 0]);
        return rows.filter(([, x, y]) => x || y).map(([k, x, y]) => `<div class="fz-row"><span>${tx(STAT[k] || { he: k, en: k })}</span><span>${esc(fmtv(k, x))} <i aria-hidden="true">→</i> <b>${esc(fmtv(k, y))}</b></span></div>`).join('');
      };
      const tabs = () => (!g.fateforge?.available?.() ? '' : `<div class="ff-tabs" role="tablist">${[['fuse', FFT.fusionTab], ['ff', FFT.tab]].map(([k, l]) => `<button type="button" role="tab" class="slab ff-tab${tab === k ? ' on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${tx(l)}</button>`).join('')}</div>`);
      const draw = (focus) => {
        if (tab === 'ff' && !g.fateforge?.available?.()) tab = 'fuse';
        if (tab === 'ff') { // the Fateforge tab (fateforge_ui.js draws and binds it)
          sheet.innerHTML = `<div class="kicker"><span id="fusettl">${tx(TXT.title)}</span></div>
            ${info ? `<div class="giver"><span class="name" style="--spk:${esc(info.c)}"><span class="rb">${esc(t(info.n))}</span></span></div>` : ''}${tabs()}
            ${ffTabHtml(g, K, ffS)}
            <div class="qbtns"><button type="button" class="slab ghost close">${tx(TXT.close)}</button></div>`;
          bindTabs(); dragTitle(); sheet.querySelector('.close').onclick = (e) => { e.stopPropagation(); done(); };
          ffTabBind(g, K, ffS, sheet, draw);
          setTimeout(() => (sheet.querySelector(focus || '.ff-go:not([disabled]), .ff-ok') || sheet.querySelector('.ff-tab.on'))?.focus({ preventScroll: true }), 20);
          return;
        }
        const items = this.list();
        if (sel && !items.some((x) => x.id === sel)) sel = null;
        if (!sel && items.length) sel = items[0].id;
        const coins = H.count('drachma');
        let body;
        if (result) {
          const d = itemOf(result);
          body = `<div class="fz-done"><div class="kicker"><span>${tx(TXT.done)}</span></div>${icon(result, 'bigic fz-big')}
            <h3 class="nm r-${rar(d.rarity)}">${gname(result)}</h3>${tags(d, result, H.level)}
            <p class="qtext">${tx(TXT.left(H.copies(result)))}</p>
            <div class="qbtns"><button type="button" class="slab go fz-ok">${tx(TXT.again)}</button></div></div>`;
        } else {
          const rows = items.map((x) => `<li class="offer r-${rar(x.def.rarity)}${x.id === sel ? ' fz-sel' : ''}" data-id="${esc(x.id)}" tabindex="0" role="button" aria-pressed="${x.id === sel}">
            ${icon(x.id)}<span class="otx"><b class="nm r-${rar(x.def.rarity)}">${gname(x.id)}</b>${tags(x.def, x.id, H.level)}</span>
            <span class="obuy"><small>${tx(TXT.copies(x.copies))}</small></span></li>`).join('');
          let prev = '';
          const cur = items.find((x) => x.id === sel);
          if (cur) {
            const nid = withGrade(cur.id, cur.grade + 1), nd = itemOf(nid), why = this.why(cur.id);
            prev = `<div class="mzr" aria-hidden="true"></div>
              <div class="fz-prev"><div class="fz-side">${icon(cur.id)}<b class="nm r-${rar(cur.def.rarity)}">${gname(cur.id)}</b><small>× ${FUSE_N}</small></div>
                <div class="fz-arrow" aria-hidden="true">⇒</div>
                <div class="fz-side">${icon(nid)}<b class="nm r-${rar(nd.rarity)}">${gname(nid)}</b><small>× 1</small>${tags(nd, nid, H.level)}</div></div>
              <div class="fz-stats">${stats(cur.def, nd)}</div>
              <p class="fz-fee">${tx(TXT.fee)}: <span class="coin"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b>${esc(cur.fee)}</b></span></p>
              ${why ? `<p class="qlocked">${tx(why)}</p>` : ''}
              <div class="qbtns"><button type="button" class="slab go fz-do" ${why ? 'disabled' : ''}>${tx(TXT.fuse)}</button></div>`;
          }
          body = items.length ? `<p class="qtext">${tx(TXT.pick)}</p><ul class="offers">${rows}</ul>${prev}` : `<p class="qtext">${tx(TXT.empty)}</p>`;
        }
        sheet.innerHTML = `
          <div class="kicker"><span id="fusettl">${tx(TXT.title)}</span></div>
          ${info ? `<div class="giver"><span class="name" style="--spk:${esc(info.c)}"><span class="rb">${esc(t(info.n))}</span></span></div>` : ''}${tabs()}
          ${result ? '' : `<p class="qtext">${tx(TXT.intro)}</p>`}
          <div class="wallet"><span class="coin"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b>${esc(coins)}</b><span>${tx(ITEMS.drachma.name)}</span></span></div>
          ${body}
          <div class="qbtns">${g.shops ? `<button type="button" class="slab sellwin">${tx({ he: 'למכור', en: 'Sell' })}</button>` : ''}<button type="button" class="slab ghost close">${tx(TXT.close)}</button></div>`;
        sheet.querySelectorAll('.offer[data-id]').forEach((li) => {
          const pick = () => { sel = li.dataset.id; K.sfx('ui'); draw(); };
          li.onclick = (e) => { e.stopPropagation(); pick(); };
          li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(); } };
        });
        const doIt = sheet.querySelector('.fz-do');
        if (doIt) doIt.onclick = (e) => { e.stopPropagation(); const r = this.fuse(sel); if (r) { result = r; K.sfx('equip'); draw(); } else K.sfx('ui'); };
        const ok = sheet.querySelector('.fz-ok'); if (ok) ok.onclick = (e) => { e.stopPropagation(); result = null; draw(); };
        sheet.querySelector('.close').onclick = (e) => { e.stopPropagation(); done(); };
        const sw = sheet.querySelector('.sellwin'); if (sw) sw.onclick = (e) => { e.stopPropagation(); done('sell'); };
        bindTabs(); dragTitle();
        setTimeout(() => (sheet.querySelector(focus || '.fz-ok, .fz-do') || sheet.querySelector('.close'))?.focus({ preventScroll: true }), 20);
      };
      function dragTitle() { const kk = sheet.querySelector('.kicker'); if (kk) { kk.dataset.drag = ''; fWin.addHandle(kk); } } // (data-drag: inside the scrolling sheet)
      function bindTabs() { sheet.querySelectorAll('.ff-tab').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); if (tab === b.dataset.tab) return; tab = b.dataset.tab; K.sfx('ui'); draw('.ff-tab.on'); }; }); }
      const done = (v) => {
        if (!el.isConnected) return;
        if (typeof v === 'string') el.dataset.swap = '1'; // (inv156: on to the sale window: shopdock.js keeps the satchel)
        fWin.destroy(); el.remove(); ui.questOpen = false; ui.closeShop = null; K.sfx('ui'); window.removeEventListener('keydown', keyClose, true);
        if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
        resolve(typeof v === 'string' ? v : undefined);
      };
      ui.closeShop = () => done();
      const keyClose = (e) => { if (e.code === 'KeyX' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
      window.addEventListener('keydown', keyClose, true);
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } if (!moveKey(e)) e.stopPropagation(); }); // (nopause: WASD still walk her)
      draw();
      fWin.restore();
    });
  }
}
