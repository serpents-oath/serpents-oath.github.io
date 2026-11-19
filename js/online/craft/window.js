// BETA ONLINE: the craft window (Roy 27.10: the artificer of every town, and the hidden forges). The shops' scroll, in the
// alchemist's manner (fusion.js), drawn with the UI kit (ui.kit):
//   the materials she carries, tier by tier (what drops from which monsters' level is in each tooltip);
//   the recipes this place makes: a town's artificer lists hers up to data.js SHOW_AHEAD levels above V (a goal to hunt
//   for), a forge only its own; each row says Ready, Missing materials or Needs level N;
//   the chosen recipe: its pieces (every armour piece and weapon of the set) to pick from, the piece's numbers, the
//   materials it takes against what she has, the fee, and Craft;
//   in a town, "Hidden forges": the rumours she has heard, her chart pieces, the forges she found (late game only);
//   the craft moment: the piece rises out of a burst of sparks, the anvil rings, then Continue.
// openCraft(g, { npc, forge, where }) -> a promise that settles when the window closes.
import * as THREE from '../../three.module.min.js';
import { t, NAMES } from '../../i18n.js';
import { L } from '../../text.js';
import { moveKey } from '../../input.js';
import { ITEMS, itemOf, itemLevel, iconFor } from '../../weapons.js';
import { SET_BY } from '../../catalog.js';
import { audio } from '../../audio.js';
import * as D from './data.js';
import { recipesAt, recipePieces, pieceCost, whyNot, craftPiece, rumoursFor } from './index.js';

const TX = {
  title: L('האומנית: יצירת ציוד', 'The Artificer: crafting'),
  intro: L('הביאי לי חומרים ממפלצות חזקות, ואחשל לך ציוד שאף חנות לא מוכרת. כל חלק של הסט באותו מחיר; שריון גוף ונשק דו־ידני דורשים יותר.',
    'Bring me materials from strong monsters and I will forge you gear no shop sells. Every piece of a set costs the same; body armour and two-handed weapons take more.'),
  forgeIntro: L('האש כאן לא כבתה מאז ימי האלים. כאן אפשר לחשל את מה שאף אומנית בעיר לא יכולה.', 'The fire here has not gone out since the days of the gods. Here can be forged what no town artificer can.'),
  mats: L('החומרים שלך', 'Your materials'),
  recipes: L('מתכונים', 'Recipes'), none: L('עוד אין מתכונים לרמה שלך. חזרי כשתתחזקי.', 'No recipes for your level yet. Come back when you are stronger.'),
  ready: L('מוכן', 'Ready'), missing: L('חסרים חומרים', 'Missing materials'), needLv: (n) => L(`צריך רמה ${n}`, `Needs level ${n}`),
  pieces: L('בחרי חלק', 'Pick a piece'), needs: L('דרוש', 'Needs'), have: L('יש לך', 'You have'),
  fee: L('תשלום', 'Fee'), craft: L('ליצור', 'Craft'), close: L('להתראות', 'Goodbye'), sell: L('למכור', 'Sell'),
  done: L('נוצר!', 'Crafted!'), again: L('להמשיך', 'Continue'),
  more: L('עוד מתכונים ייפתחו ככל שתתחזקי.', 'More recipes open as you grow stronger.'),
  secrets: L('מקומות נסתרים', 'Hidden forges'),
  hush: L('את העבודה הטובה ביותר לא עושים בעיר. מחפשים סימנים הרחק מהדרכים, אצל המפלצות החזקות ביותר.', 'The finest work is not done in towns. Look for signs far from the roads, on the strongest monsters.'),
  foundF: L('נמצא', 'Found'), pieceOf: (n, m) => L(`קרעי מפה: ${n} מתוך ${m}`, `Chart pieces: ${n} of ${m}`),
  rumour: L('שמועה', 'Rumour'),
  dropsFrom: (n) => L(`נופל ממפלצות מרמה ${n}`, `Drops from monsters of level ${n}+`),
  coreFrom: (n) => L(`נדיר: ממפלצות מרמה ${n}, בעיקר ממנהיגים ומבוסים`, `Rare: from monsters of level ${n}+, mostly leaders and bosses`),
};
const STAT = { dmg: L('נזק', 'Damage'), guard: L('הגנה', 'Guard'), hp: L('חיים', 'Health'), power: L('עוצמה', 'Power'), crit: L('קריט', 'Crit'), atkSpeed: L('מהירות התקפה', 'Attack speed'), speed: L('מהירות', 'Speed'), block: L('חסימה', 'Block') };
const fmt = (k, v) => (k === 'dmg' || k === 'hp' ? Math.round(v) : Math.round(v * 1000) / 10 + '%');

export function openCraft(g, { npc, forge, where = 'town' } = {}) {
  const ui = g.ui, K = ui?.kit; if (!K || (ui.modal && !g.shopDock?.holding()) || npc?.talking) return Promise.resolve();
  if (npc) npc.talking = true;
  g.shops?.saleAt?.(npc);
  const { h, esc, tx, iconAttr, rar } = K, H = g.hero;
  return new Promise((resolve) => {
    ui.closeShop?.();
    K.sfx('ui'); ensureCss();
    const info = npc && NAMES[npc.key];
    const el = h(`<div id="shop" class="overlay qov shopov craftov${forge ? ' cr-forge' : ''}" role="dialog" aria-modal="true" aria-labelledby="crttl">
      <div class="qscroll"><div class="rod" aria-hidden="true"></div><div class="sheet scrolly"></div><div class="rod" aria-hidden="true"></div></div></div>`);
    K.root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    const sheet = el.querySelector('.sheet'), prevFocus = document.activeElement;
    // dragall (Roy 19.11: "all the windows in the game can be moved"): a window like the shop's (winmgr.js), dragged by its rods
    // and by its title (the title is drawn again with the sheet: draw() hands the new one over)
    const rods = el.querySelectorAll('.qscroll > .rod'), cWin = K.makeDraggable(el.querySelector('.qscroll'), { id: 'craft', handle: rods[0], layer: el });
    cWin.addHandle(rods[1]);
    const rumours = where === 'town' ? rumoursFor(g) : [];
    let selR = null, selP = null, result = null;
    const icon = (id, cls = 'bigic') => `<span class="${cls} r-${rar(itemOf(id)?.rarity || ITEMS[id]?.rarity)}"><span class="tic" ${iconAttr(iconFor(id), id, K.fbIcon(itemOf(id) || ITEMS[id]))}></span></span>`;
    const coin = (n) => `<span class="coin"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b dir="ltr">${esc(n.toLocaleString('en-US'))}</b></span>`;
    const status = (R) => { if (H.level < R.lvl && !H.noLocks) return ['lock', TX.needLv(R.lvl)]; return recipePieces(R).some((p) => !whyNot(g, R, p.id, where)) ? ['ok', TX.ready] : ['miss', TX.missing]; };
    const tierShown = (T) => H.level + D.SHOW_AHEAD >= T.min || H.count(T.mat) > 0 || H.count(T.coreId) > 0;
    const statRows = (id) => {
      const d = itemOf(id); if (!d) return '';
      const rows = []; if (d.dmg != null) rows.push(['dmg', d.dmg]);
      for (const k of ['guard', 'hp', 'power', 'crit', 'atkSpeed', 'speed', 'block']) if (d.bonus?.[k]) rows.push([k, d.bonus[k]]);
      return rows.slice(0, 5).map(([k, v]) => `<div class="cr-row"><span>${tx(STAT[k])}</span><b dir="ltr">${esc(fmt(k, v))}</b></div>`).join('');
    };
    const draw = (focus) => {
      const list = recipesAt(where, H.level).sort((a, b) => a.lvl - b.lvl);
      if (!selR || !list.includes(selR)) selR = list.find((R) => status(R)[0] === 'ok') || list.filter((R) => R.lvl <= H.level).pop() || list[0] || null;
      const pieces = selR ? recipePieces(selR) : [];
      if (!pieces.some((p) => p.id === selP)) selP = pieces[0]?.id || null;
      let body;
      if (result) {
        const d = itemOf(result);
        body = `<div class="cr-done" role="status"><div class="kicker"><span>${tx(TX.done)}</span></div>
          <div class="cr-burst r-${rar(d.rarity)}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>${icon(result, 'bigic cr-big')}
          <h3 class="nm r-${rar(d.rarity)}">${tx(d.name)}</h3><span class="tags shoptags"><span class="rar r-${rar(d.rarity)}">${tx(ui.gradeTxt(d.rarity))}</span>${ui.minLvTag(itemLevel(d), H.level)}</span>
          <div class="cr-stats">${statRows(result)}</div>
          <div class="qbtns"><button type="button" class="slab go cr-ok">${tx(TX.again)}</button></div></div>`;
      } else {
        const mats = D.TIERS.filter(tierShown).map((T) => [[T.mat, TX.dropsFrom(T.min)], [T.coreId, TX.coreFrom(T.min)]]).flat()
          .map(([id, tip]) => `<li class="cr-mat${H.count(id) ? '' : ' none'}" title="${tx(ITEMS[id].name)}: ${tx(tip)}">${icon(id, 'bigic cr-mic')}<span><b dir="ltr">${H.count(id)}</b><small>${tx(ITEMS[id].name)}</small></span></li>`).join('');
        const rows = list.map((R) => { const S = SET_BY[R.set], [k, txt] = status(R), p0 = recipePieces(R)[0];
          return `<li class="offer cr-rec cr-${k}${R === selR ? ' fz-sel' : ''}" data-r="${esc(R.id)}" tabindex="0" role="button" aria-pressed="${R === selR}">
            ${p0 ? icon(p0.id) : ''}<span class="otx"><b class="nm r-${R.g > 1 ? 'legendary' : 'epic'}">${tx(S.name)}</b>
            <span class="tags shoptags"><span class="rar r-${R.g > 1 ? 'legendary' : 'epic'}">${tx(ui.gradeTxt(R.g > 1 ? 'legendary' : 'epic'))}</span>${ui.minLvTag(R.lvl, H.level)}</span></span>
            <span class="obuy"><span class="cr-chip ${k}">${tx(txt)}</span></span></li>`; }).join('');
        let detail = '';
        if (selR && selP) {
          const P = pieces.find((p) => p.id === selP), d = itemOf(selP), c = pieceCost(selR, P.cat), why = whyNot(g, selR, selP, where);
          const grid = pieces.map((p) => `<button type="button" class="cr-piece${p.id === selP ? ' on' : ''}" data-p="${esc(p.id)}" aria-pressed="${p.id === selP}" aria-label="${tx(itemOf(p.id).name)}" title="${tx(itemOf(p.id).name)}">${icon(p.id, 'bigic cr-pic')}</button>`).join('');
          const needs = Object.entries(c.mats).map(([m, n]) => { const have = H.count(m), ok = have >= n;
            return `<li class="cr-need ${ok ? 'ok' : 'miss'}">${icon(m, 'bigic cr-nic')}<span class="cr-nn">${tx(ITEMS[m].name)}</span><b dir="ltr">${have} / ${n}</b></li>`; }).join('');
          detail = `<div class="mzr" aria-hidden="true"></div>
            <p class="qtext cr-sub">${tx(TX.pieces)}</p><div class="cr-pieces" role="group">${grid}</div>
            <div class="cr-detail">${icon(selP, 'bigic cr-big')}<div class="cr-dtx"><b class="nm r-${rar(d.rarity)}">${tx(d.name)}</b>
              <span class="tags shoptags"><span class="rar r-${rar(d.rarity)}">${tx(ui.gradeTxt(d.rarity))}</span>${ui.minLvTag(itemLevel(d), H.level)}</span><div class="cr-stats">${statRows(selP)}</div></div></div>
            <p class="qtext cr-sub">${tx(TX.needs)}</p><ul class="cr-needs">${needs}</ul>
            <p class="fz-fee">${tx(TX.fee)}: ${coin(c.drachma)} <small class="cr-have">(${tx(TX.have)}: ${esc(H.count('drachma').toLocaleString('en-US'))})</small></p>
            ${why ? `<p class="qlocked">${tx(why)}</p>` : ''}
            <div class="qbtns"><button type="button" class="slab go cr-do" ${why ? 'disabled' : ''}>${tx(TX.craft)}</button></div>`;
        }
        // the hidden forges (a town's artificer, late game only)
        let secrets = '';
        if (where === 'town') {
          const S = g.flags?.craft || {}, minHint = Math.min(...D.FORGES.map((F) => F.hintLvl)), lines = [];
          for (const F of D.FORGES) {
            if (S.found?.[F.id]) lines.push(`<li class="cr-sec found"><b>${tx(F.name)}</b> <span class="cr-chip ok">${tx(TX.foundF)}</span></li>`);
            else {
              const n = S.pieces?.[F.id] | 0, heard = rumours.includes(F);
              if (n || heard) lines.push(`<li class="cr-sec">${n ? `<small>${tx(TX.pieceOf(n, D.HINTS.pieces))}</small>` : ''}${n ? `<p>${tx(F.riddle)}</p>` : ''}${heard ? `<p class="cr-rumour"><b>${tx(TX.rumour)}:</b> ${tx(F.rumour)}</p>` : ''}</li>`);
            }
          }
          if (lines.length || H.level >= minHint - 20) secrets = `<div class="mzr" aria-hidden="true"></div><div class="cr-secrets"><div class="kicker"><span>${tx(TX.secrets)}</span></div>${lines.length ? `<ul>${lines.join('')}</ul>` : `<p class="qtext">${tx(TX.hush)}</p>`}</div>`;
        }
        const later = where === 'town' && D.RECIPES.some((R) => R.at === 'town' && R.lvl > H.level + D.SHOW_AHEAD);
        body = `<p class="qtext cr-sub">${tx(TX.mats)}</p><ul class="cr-mats">${mats}</ul>
          <p class="qtext cr-sub">${tx(TX.recipes)}</p>${list.length ? `<ul class="offers cr-list">${rows}</ul>` : `<p class="qtext">${tx(TX.none)}</p>`}
          ${later ? `<p class="qtext cr-more">${tx(TX.more)}</p>` : ''}${detail}${secrets}`;
      }
      sheet.innerHTML = `
        <div class="kicker"><span id="crttl">${tx(forge ? forge.name : TX.title)}</span></div>
        ${info ? `<div class="giver"><span class="name" style="--spk:${esc(info.c)}"><span class="rb">${esc(t(info.n))}</span></span></div>` : ''}
        ${result ? '' : `<p class="qtext">${tx(forge ? TX.forgeIntro : TX.intro)}</p>`}
        <div class="wallet">${coin(H.count('drachma'))}</div>
        ${body}
        <div class="qbtns">${g.shops && npc && !result ? `<button type="button" class="slab sellwin">${tx(TX.sell)}</button>` : ''}<button type="button" class="slab ghost close">${tx(TX.close)}</button></div>`;
      sheet.querySelectorAll('.cr-rec[data-r]').forEach((li) => {
        const pick = () => { selR = D.RECIPES.find((R) => R.id === li.dataset.r); selP = null; K.sfx('ui'); draw('.cr-piece.on'); };
        li.onclick = (e) => { e.stopPropagation(); pick(); };
        li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(); } };
      });
      sheet.querySelectorAll('.cr-piece[data-p]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); selP = b.dataset.p; K.sfx('ui'); draw(`.cr-piece[data-p="${CSS.escape(selP)}"]`); }; });
      const doIt = sheet.querySelector('.cr-do');
      if (doIt) doIt.onclick = (e) => { e.stopPropagation(); const r = craftPiece(g, selR, selP, where); if (r) { result = r; moment(); draw(); } else K.sfx('ui'); };
      const ok = sheet.querySelector('.cr-ok'); if (ok) ok.onclick = (e) => { e.stopPropagation(); result = null; draw(); };
      sheet.querySelector('.close').onclick = (e) => { e.stopPropagation(); done(); };
      const sw = sheet.querySelector('.sellwin'); if (sw) sw.onclick = (e) => { e.stopPropagation(); done('sell'); };
      { const kk = sheet.querySelector('.kicker'); if (kk) { kk.dataset.drag = ''; cWin.addHandle(kk); } } // (data-drag: inside the scrolling sheet)
      setTimeout(() => (sheet.querySelector(focus || '.cr-ok, .cr-do:not([disabled])') || sheet.querySelector('.close'))?.focus({ preventScroll: true }), 20);
    };
    // the craft moment in the world too: the anvil rings, sparks fly from her hands (or the forge's fire)
    const moment = () => {
      audio.sfxPlay?.(audio.has?.('charge_slam') === false ? 'equip' : 'charge_slam', { vol: .7 }); setTimeout(() => audio.sfxPlay?.('levelup'), 380);
      const at = npc?.pos || (forge && { x: forge.x, y: g.world?.ground(forge.x, forge.z) ?? 0, z: forge.z });
      if (at && g.fx) try { g.fx.spawn(new THREE.Vector3(at.x, (at.y || 0) + 1.3, at.z), 40, { colors: ['#ffd27a', '#ff8a2a', '#fff6d0'], speed: 5, gravity: 6, life: .9, spread: .6, size: .08 }); } catch { /* no sparks */ }
      if (npc?.anim) { npc.anim.attackT = 0; npc.anim.combo = 2; setTimeout(() => { if (npc.anim) npc.anim.attackT = undefined; }, 600); }
    };
    const done = (v) => {
      if (!el.isConnected) return;
      cWin.destroy(); el.remove(); ui.questOpen = false; ui.closeShop = null; K.sfx('ui'); window.removeEventListener('keydown', keyClose, true);
      if (npc) { npc.talking = false; if (npc.anim) npc.anim.talk = false; }
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      g.autosave?.();
      if (v === 'sell' && g.shops) { Promise.resolve(g.shops.sellWin(npc)).then((r) => { if (r === 'back') openCraft(g, { npc, forge, where }).then(resolve); else resolve(); }); return; }
      resolve();
    };
    ui.closeShop = () => done();
    const keyClose = (e) => { if (e.code === 'KeyX' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } };
    window.addEventListener('keydown', keyClose, true);
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } if (!moveKey(e)) e.stopPropagation(); });
    draw();
    cWin.restore();
  });
}

export function ensureCss() {
  if (document.getElementById('so-craft-css') || !import.meta.url) return; // no url: the launcher's build has it in style.css
  const l = document.createElement('link'); l.id = 'so-craft-css'; l.rel = 'stylesheet'; l.href = new URL('./craft.css', import.meta.url).href;
  document.head.appendChild(l);
}
