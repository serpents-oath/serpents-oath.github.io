// THE FATEFORGE's tab in the alchemist's window (online only, Roy 20.11: fusion.js shows no tab in the campaign) (fusion.js draws the window, the tabs and the Goodbye button; this file the tab's
// body, with the same UI kit and the same classes as the fusion tab: .offers / .offer / .fz-* / .qtext / .qbtns / .slab).
// Spec 7 "frontend and feedback": the item's +N, its 13 slots (the successes gold, the failed burnt, the rest open), the best it
// can still reach, its upgrades one by one; ONLY the types its family allows (a type the piece cannot take, e.g. DEF on an item
// with no Defense, shows greyed with the reason); the thread it takes and how many she has, the chance, the fee, the warning,
// and a word when it is the last slot. Event-driven only: nothing here runs per frame.
import { t } from './i18n.js';
import { itemOf, iconFor, itemLevel, ITEMS } from './weapons.js';
import * as R from './fateforge_rules.js';
import { forgeList, checkFor, classify, craftCheck, FFTX, STAT_AB } from './fateforge.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const num = (n) => Number(n).toLocaleString('en-US');
const fmtAmt = (ty, v, stat) => (ty === 'stats' ? `+${v} ${STAT_AB[stat] || ''}` : `+${+v.toFixed(2)}%`);

export function ffTabHtml(g, K, S) {
  const { esc, tx, iconAttr, rar } = K, H = g.hero, list = forgeList(H);
  const coin = (n) => `<span class="coin"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b>${esc(num(n))}</b></span>`;
  const icon = (id, cls = 'bigic') => `<span class="${cls} r-${rar(itemOf(id)?.rarity || ITEMS[id]?.rarity)}"><span class="tic" ${iconAttr(iconFor(id), id, 'diamond')}></span></span>`;
  const wallet = `<div class="wallet">${coin(H.count('drachma'))}</div>`;
  if (S.res) { // the result of the last attempt
    const r = S.res, d = itemOf(r.to);
    return `${wallet}<div class="fz-done ff-done ${r.success ? 'ff-won' : 'ff-lost'}" role="status"><div class="kicker"><span>${tx(r.success ? FFTX.ok : FFTX.fail)}</span></div>
      ${icon(r.to, 'bigic fz-big')}<h3 class="nm r-${rar(d?.rarity)}">${tx(d?.name || { en: r.to })}</h3>${slotsHtml(R.ffState(r.to))}
      <div class="qbtns"><button type="button" class="slab go ff-ok">${tx(FFTX.again)}</button></div></div>`;
  }
  if (!list.length) return `${wallet}<p class="qtext">${tx(FFTX.intro)}</p><p class="qtext">${tx(FFTX.empty)}</p>${craftHtml(g, K, S)}`;
  if (!S.sel || !list.some((x) => x.id === S.sel)) S.sel = list[0].id;
  const rows = list.map((x) => { const st = x.c.st;
    return `<li class="offer r-${rar(x.def?.rarity)}${x.id === S.sel ? ' fz-sel' : ''}" data-ff="${esc(x.id)}" tabindex="0" role="button" aria-pressed="${x.id === S.sel}">
      ${icon(x.id)}<span class="otx"><b class="nm r-${rar(x.def?.rarity)}">${tx(x.def?.name || { en: x.id })}</b><span class="tags shoptags"><span class="rar r-${rar(x.def?.rarity)}">${tx(g.ui.gradeTxt(x.def?.rarity))}</span>${g.ui.minLvTag(itemLevel(x.def), H.level)}</span></span>
      <span class="obuy"><small dir="ltr">${st.slots}/${R.FF_SLOTS}</small>${x.worn ? `<small>${tx(FFTX.worn)}</small>` : ''}</span></li>`; }).join('');
  const cur = list.find((x) => x.id === S.sel), c = cur.c, st = c.st;
  if (!S.type || !c.types.includes(S.type)) S.type = c.types.find((ty) => checkFor(H, cur.id, ty).code !== 'FF_NO_DEF' && checkFor(H, cur.id, ty).code !== 'FF_NO_STAT') || c.types[0];
  const hist = R.ffHistory(st.hist);
  const histHtml = hist.length ? `<ol class="ff-hist">${hist.map((h) => `<li><b dir="ltr">+${h.level}</b> ${tx(R.TYPE_NAME[h.type])} <span dir="ltr">${esc(fmtAmt(h.type, h.amount, h.stat))}</span></li>`).join('')}</ol>` : `<p class="ff-none">${tx(FFTX.none)}</p>`;
  const types = c.types.map((ty) => { const k = checkFor(H, cur.id, ty), off = k.code === 'FF_NO_DEF' || k.code === 'FF_NO_STAT';
    const lab = ty === 'stats' && c.statKey ? `${tx(R.TYPE_NAME[ty])} (${STAT_AB[c.statKey]})` : tx(R.TYPE_NAME[ty]);
    return `<button type="button" class="slab ff-type${S.type === ty ? ' on' : ''}" data-type="${ty}" aria-pressed="${S.type === ty}" ${off ? `disabled title="${esc(t(R.WHY[k.code]))}"` : ''}>${lab}</button>`; }).join('');
  let detail = '';
  if (st.level >= R.FF_MAX) detail = `<p class="qlocked">${tx(FFTX.done12)}</p>`;
  else if (st.slots <= 0) detail = `<p class="qlocked">${tx(FFTX.noSlots)}</p>`;
  else {
    const k = checkFor(H, cur.id, S.type), target = st.level + 1, need = R.threadFor(target, S.type), fee = R.feeAt(target), amt = R.bonusAt(S.type, target);
    const T = need && ITEMS[need];
    detail = `<div class="fz-stats ff-plan">
        <div class="fz-row"><span>${tx(FFTX.thread)}</span><span class="ff-thr">${need ? icon(need, 'ff-ic') : ''}<b>${tx(T?.name || { en: '-' })}</b> <small dir="ltr">(${tx(FFTX.have)} ${need ? H.count(need) : 0})</small></span></div>
        <div class="fz-row"><span dir="ltr">+${st.level} → +${target}</span><span><b dir="ltr">${esc(fmtAmt(S.type, amt, c.statKey))}</b> ${S.type === 'stats' ? '' : tx(FFTX.effect[S.type])}</span></div>
        <div class="fz-row"><span>${tx(FFTX.chance)}</span><b dir="ltr">${pct(R.FF_CHANCE[target])}</b></div>
        <div class="fz-row"><span>${tx(FFTX.fee)}</span>${coin(fee)}</div></div>
      <p class="ff-warn">${tx(FFTX.warn)}</p>${st.slots === 1 ? `<p class="ff-warn last">${tx(FFTX.last)}</p>` : ''}
      ${k.ok ? '' : `<p class="qlocked">${tx(R.WHY[k.code] || { en: k.code })}</p>`}
      <div class="qbtns"><button type="button" class="slab go ff-go" ${k.ok ? '' : 'disabled'}>${tx(FFTX.go)}</button></div>`;
  }
  return `${wallet}<p class="qtext">${tx(FFTX.intro)}</p><p class="qtext">${tx(FFTX.pick)}</p><ul class="offers ff-list">${rows}</ul>
    <div class="mzr" aria-hidden="true"></div>
    <div class="ff-item">${icon(cur.id, 'bigic fz-big')}<div class="ff-head"><b class="nm r-${rar(cur.def?.rarity)}">${tx(cur.def?.name || { en: cur.id })}</b>
      <small>${tx(FFTX.family[c.family])}</small>${slotsHtml(st)}
      <small dir="ltr">${tx(FFTX.slots)} ${st.slots}/${R.FF_SLOTS} · ${tx(FFTX.maxPot)} +${R.maxPotential(st)}</small></div></div>
    <div class="ff-histbox"><b>${tx(FFTX.hist)}</b>${histHtml}</div>
    ${st.level < R.FF_MAX && st.slots > 0 ? `<p class="qtext ff-tl">${tx(FFTX.type)}</p><div class="ff-types" role="group">${types}</div>` : ''}
    ${detail}${craftHtml(g, K, S)}`;
}
// the 13 slots: gold a success, dark a failure, open the rest
function slotsHtml(st) {
  const cells = []; for (let i = 0; i < R.FF_SLOTS; i++) cells.push(`<i class="${i < st.level ? 'ok' : i < st.used ? 'burnt' : ''}"></i>`);
  return `<span class="ff-slots" aria-hidden="true">${cells.join('')}</span>`;
}
// spinning threads (the JSON's FF-CRAFT-01..05; Roy 20.11: 03-05 with the Forge Embers and Moirai Splinters). One type picker for
// the typed recipes (a typed recipe takes threads of that type only and makes that type: spec 4 "same type"); each row its inputs
// (have/need), what it makes, "100%" (the craft is sure) and the fee. The line under them says the gear's chance is another thing.
function craftHtml(g, K, S) {
  const { esc, tx, iconAttr } = K, H = g.hero;
  if (!S.ctype) S.ctype = 'power';
  const ic = (id) => `<span class="ff-ic"><span class="tic" ${iconAttr(iconFor(id), id, 'diamond')}></span></span>`;
  const rows = R.RECIPES.map((rec) => {
    const k = craftCheck(H, rec, S.ctype), out = k.out || R.recipeOut(rec, S.ctype), ins = k.ins || R.recipeIns(rec, S.ctype) || [];
    const inHtml = ins.map(([id, n]) => `<span class="ff-in${H.count(id) >= n ? '' : ' short'}" title="${esc(t(ITEMS[id]?.name || { en: id }))}">${ic(id)}<small dir="ltr">${H.count(id)}/${n}</small></span>`).join('<i aria-hidden="true">+</i>');
    return `<li class="ff-rec">${inHtml}<i aria-hidden="true">⇒</i>${ic(out)}<b>${tx(ITEMS[out].name)}</b><small class="ff-sure">${tx(FFTX.sure)}</small>
      <span class="coin"><i class="tic" ${iconAttr(iconFor('drachma'), 'drachma', 'diamond')}></i><b>${esc(num(rec.fee))}</b></span>
      <button type="button" class="slab ff-make" data-rec="${rec.id}" ${k.ok ? '' : `disabled title="${esc(t(R.WHY[k.code] || { en: k.code }))}"`}>${tx(FFTX.make)}</button></li>`;
  }).join('');
  const pick = `<div class="ff-ctypes" role="group"><small>${tx(FFTX.type)} (${tx(FFTX.sameType)})</small>${R.FF_TYPES.map((ty) => `<button type="button" class="slab ff-ctype${S.ctype === ty ? ' on' : ''}" data-ctype="${ty}" aria-pressed="${S.ctype === ty}">${tx(R.TYPE_NAME[ty])}</button>`).join('')}</div>`;
  return `<div class="ff-craft"><div class="kicker"><span>${tx(FFTX.craft)}</span></div>${pick}<ul class="ff-recs">${rows}</ul><p class="qtext ff-note">${tx(FFTX.craftSure)}</p></div>`;
}

export function ffTabBind(g, K, S, sheet, draw) {
  const say = (code) => g.ui?.toast?.(t(R.WHY[code] || { he: code, en: code }), 3500);
  sheet.querySelectorAll('.offer[data-ff]').forEach((li) => {
    const pick = () => { S.sel = li.dataset.ff; S.type = null; K.sfx('ui'); draw(); };
    li.onclick = (e) => { e.stopPropagation(); pick(); };
    li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(); } };
  });
  sheet.querySelectorAll('.ff-type').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); S.type = b.dataset.type; K.sfx('ui'); draw('.ff-type.on'); }; });
  sheet.querySelectorAll('.ff-ctype').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); S.ctype = b.dataset.ctype; K.sfx('ui'); draw('.ff-ctype.on'); }; });
  const go = sheet.querySelector('.ff-go');
  if (go) go.onclick = async (e) => {
    e.stopPropagation(); if (go.disabled) return; go.disabled = true;
    const r = await g.fateforge.attempt(S.sel, S.type);
    if (!r?.ok) { say(r?.code); K.sfx('ui'); draw(); return; }
    S.res = r; S.sel = r.to; K.sfx(r.success ? 'equip' : 'ui'); draw();
  };
  const ok = sheet.querySelector('.ff-ok'); if (ok) ok.onclick = (e) => { e.stopPropagation(); S.res = null; draw(); };
  sheet.querySelectorAll('.ff-make').forEach((b) => { b.onclick = async (e) => {
    e.stopPropagation(); if (b.disabled) return; b.disabled = true;
    const r = await g.fateforge.craft(b.dataset.rec, S.ctype);
    if (!r?.ok) say(r?.code); else { K.sfx('equip'); g.ui?.toast?.(`${t(FFTX.made)}: ${t(ITEMS[r.out]?.name || { en: r.out })}`, 3000); }
    draw();
  }; });
}
export { classify };
