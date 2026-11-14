// Skill rework (v31): what the skill window (ui.js) shows for a Path of Ascent skill. Pure HTML builders, no state:
//  * pathSeg(level) / segOf(id): which of the twelve segments to open (her current stretch, or the selected skill's)
//  * segStrip(...): the twelve segment chips across the top of the Path tab, each named by its ultimate, framed by tier
//  * catDetail(...): the truthful tooltip: the damage pattern phase by phase (as the core deals it), the estimated damage at
//    her current weapon and level, cooldown, mana, price and teacher, range / radius / width, the cap, ticks and their rule,
//    every control effect with its elite and boss share, the blessing and its group. Every number is read from the data the
//    core runs (skillcat.js), never retyped.
import { CAT, CATALOG, ULT_LEVELS, ULT_TIER_NAME, catPrice, ULT_BOSS_TAKEN } from './skillcat.js';
import { skillBase } from './rpg.js';

const L = (he, en, es) => (es ? { he, en, es } : { he, en }); // (es: dmg155's DoT line; the rest fall back to en)
export const PX_TXT = {
  soon: L('בקרוב: עוד לא נלמדת בשום מקום', 'Coming soon: not taught anywhere yet'),
  seg: L('קטע', 'Stretch'), side: L('צד', 'Side'), optional: L('אופציונלי', 'Optional'),
  pattern: L('דפוס הנזק', 'Damage pattern'), est: L('בערך {n} נזק לפגיעה המלאה, בנשק וברמה שלך עכשיו (לפני קריטי ולפני רמת האויב)', '≈ {n} damage for a full connect with your weapon and level now (before crits and the foe\'s level)'),
  estHit: L('בערך {n} למכה', '≈ {n} per blow'),
  teach: L('כל כוהן במקדש מלמד אותה', 'Any temple priest teaches it'), price: L('{n} דרכמות', '{n} drachmas'),
  range: L('טווח {n} מ׳', 'Range {n} m'), radius: L('רדיוס {n} מ׳', 'Radius {n} m'), width: L('רוחב {n} מ׳', 'Width {n} m'), move: L('תנועה {n} מ׳', 'Moves {n} m'),
  cap: L('עד {n} אויבים', 'Up to {n} foes'), los: L('צריך קו ראייה', 'Needs line of sight'),
  every: L('כל {s} שנ׳', 'every {s}s'), at: L('אחרי {s} שנ׳', 'at {s}s'),
  dotTicks: L('ב־4 טיקים לאורך 2 שנ׳', 'in 4 ticks over 2s', 'en 4 tics durante 2 s'), // dmg155 (Roy 13.11): every damage-over-time
  once: { pulse: L('כל אויב פעם אחת בכל פעימה', 'each foe once per pulse'), cast: L('כל אויב פעם אחת בהטלה', 'each foe once per cast') },
  dot: { burn: L('בעירה', 'Burn'), poison: L('רעל', 'Poison'), chaos: L('כאוס', 'Chaos'), time: L('זמן', 'Time') },
  rule: { refresh: L('הטלה חוזרת מרעננת, לא נערמת', 'reapplying refreshes, never stacks'), stack: L('נערם עד {m}', 'stacks up to {m}') },
  cc: { slow: L('האטה', 'Slow'), root: L('ריתוק', 'Root'), stun: L('הלם', 'Stun'), freeze: L('הקפאה', 'Freeze'), stagger: L('טלטול', 'Stagger'), interrupt: L('קטיעה', 'Interrupt'), push: L('הדיפה', 'Push'), pull: L('משיכה', 'Pull'), launch: L('הרמה', 'Launch'), mark: L('סימון', 'Mark'), weaken: L('החלשה', 'Weaken') },
  tiers: L('עילית ×{e}, בוס ×{b}', 'elite ×{e}, boss ×{b}'), bossSoft: L('בוס: רק האטה קצרה', 'boss: a short slow only'), bossNone: L('לא על בוסים', 'never on bosses'),
  buff: L('ברכה: {x} ל־{d} שנ׳', 'Blessing: {x} for {d}s'), group: L('לא נערמת עם ברכות "{g}" אחרות: החזקה מחליפה את החלשה', 'never stacks with other "{g}" blessings: the stronger replaces the weaker'),
  ultBoss: L('בוסים סופגים {p}% מהכוח העליון', 'Bosses take {p}% of an ultimate'),
  tierU: L('כוח עליון דרג {t}', 'Ultimate tier {t}'), placeholder: L('(מראה זמני)', '(placeholder look)'),
  phase: { hit: L('פגיעה', 'Hit'), impact: L('פגיעה', 'Impact'), shock: L('גל הלם', 'Shock'), path: L('בדרך', 'On the path'), end: L('בסוף', 'At the end'), land: L('נחיתה', 'Landing'), tick: L('פעימה', 'Pulse') },
};
const HARD = new Set(['stun', 'freeze', 'root', 'stagger', 'launch', 'interrupt']);
// the segment for a level: the one whose ultimate she has not reached yet
export const isCatId = (id) => !!CAT[id];
export const catEntry = (id) => CAT[id] || null;
export const pathSeg = (level) => { const i = ULT_LEVELS.findIndex((u) => u >= (level || 1)); return i < 0 ? 12 : i + 1; };
export const segOf = (id) => CAT[id]?.seg || 1;
export const segUlt = (n) => CATALOG.find((e) => e.seg === n && e.slot === 'ult');
export function segStrip(cur, learned, tx, esc) {
  let h = '';
  for (let n = 1; n <= 12; n++) {
    const u = segUlt(n), known = CATALOG.filter((e) => e.seg === n && learned.includes(e.id)).length;
    h += `<button type="button" class="pseg ut-${u.ult}${n === cur ? ' on' : ''}${learned.includes(u.id) ? ' got' : ''}" data-seg="${n}" title="${esc(tx(u.name))} · ${u.lvl}"><b>${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n - 1]}</b><small dir="ltr">${u.lvl}</small>${known ? `<i>${known}</i>` : ''}</button>`;
  }
  return `<div class="psegs" role="group">${h}</div>`;
}
const f2 = (v) => (+v).toFixed(2).replace(/\.?0+$/, '');
// the tooltip of a catalog skill
export function catDetail(id, hero, t, fmt, esc, placeholder) {
  const e = CAT[id]; if (!e) return '';
  const T = (x) => t(x), F = (x, o) => fmt(t(x), o), k = e.k, out = [];
  // estimated damage per BEU with what she holds now (no crit, no level gap)
  let per = 0; try { if (hero?.W) per = skillBase(hero.W) * hero.stats.power * k; } catch { per = 0; }
  const lines = [];
  for (const h of e.hits || []) {
    const n = Math.max(1, h.n | 0), name = T(PX_TXT.phase[h.phase] || PX_TXT.phase[n > 1 ? 'tick' : 'hit']), cond = h.cond === 'others' ? T(L(' (לאויבים שמסביב)', ' (to the foes around)')) : h.cond === 'alt' ? T(L(' (אחרת)', ' (otherwise)')) : h.cond === 'full' ? T(L(' (כשהכול פגע)', ' (on a full connect)')) : h.cond === 'counter' ? T(L(' (בחסימה מוצלחת)', ' (on a successful block)')) : h.cond === 'armored' ? T(L(' (רק נגד מגן או שריון)', ' (shielded or armoured only)')) : '';
    lines.push(`<li><b>${esc(name)}</b>${esc(cond)} · ${n > 1 ? `${n} × ` : ''}${f2(h.beu)} BEU${n > 1 ? ` · ${esc(F(PX_TXT.every, { s: f2(h.every) }))}` : ''} · ${esc(F(PX_TXT.at, { s: f2(h.at) }))}${per ? ` · <span class="est">${esc(F(PX_TXT.estHit, { n: Math.round(h.beu * per) }))}</span>` : ''}${h.once ? ` · <small>${esc(T(PX_TXT.once[h.once]))}</small>` : ''}${h.falloff ? ` · <small>-${Math.round(h.falloff * 100)}%/${esc(T(L('אויב', 'foe')))}</small>` : ''}</li>`);
  }
  if (e.dot) { const d = e.dot, sum = d.n * d.beu; lines.push(`<li><b>${esc(T(PX_TXT.dot[d.kind] || PX_TXT.dot.burn))}</b> · ${f2(sum)} BEU · ${esc(T(PX_TXT.dotTicks))} · <small>${esc(F(PX_TXT.rule[d.rule] || PX_TXT.rule.refresh, { m: d.max }))}</small>${per ? ` · <span class="est">${esc(F(PX_TXT.estHit, { n: Math.round(sum / 4 * per) }))}</span>` : ''}</li>`); } // dmg155 (Roy 13.11): its whole damage, in 4 ticks over 2 s (dotticks.js)
  if (lines.length) {
    out.push(`<div class="cpat"><h4>${esc(T(PX_TXT.pattern))} <small dir="ltr">${f2(e.budget)} BEU${e.budgetMax && e.budgetMax !== e.budget ? ` (max ${f2(e.budgetMax)})` : ''}</small></h4><ul>${lines.join('')}</ul>`
      + (per ? `<p class="est">${esc(F(PX_TXT.est, { n: Math.round(e.budget * per) }))}</p>` : '') + '</div>');
  }
  const geo = [];
  if (e.range) geo.push(F(PX_TXT.range, { n: e.range })); if (e.radius) geo.push(F(PX_TXT.radius, { n: e.radius })); if (e.width) geo.push(F(PX_TXT.width, { n: e.width })); if (e.move) geo.push(F(PX_TXT.move, { n: e.move }));
  if (e.cap && e.tgt !== 'self') geo.push(F(PX_TXT.cap, { n: e.cap })); if (e.los && e.tgt !== 'self') geo.push(T(PX_TXT.los));
  if (geo.length) out.push(`<p class="cgeo">${geo.map((x) => `<span>${esc(x)}</span>`).join('')}</p>`);
  for (const c of e.cc || []) {
    const nm = T(PX_TXT.cc[c.k] || L(c.k, c.k)), amt = c.amt != null && (c.k === 'slow' || c.k === 'weaken') ? ` ${Math.round(c.amt * 100)}%` : c.amt != null ? ` ${f2(c.amt)} m` : '';
    const tiers = HARD.has(c.k) ? (c.boss ? F(PX_TXT.tiers, { e: f2(c.elite ?? .5), b: f2(c.boss) }) : `${F(PX_TXT.tiers, { e: f2(c.elite ?? .5), b: 0 })}; ${T(PX_TXT.bossSoft)}`) : c.boss === 0 ? `${F(PX_TXT.tiers, { e: f2(c.elite ?? .5), b: 0 })}; ${T(PX_TXT.bossNone)}` : F(PX_TXT.tiers, { e: f2(c.elite ?? .5), b: f2(c.boss ?? .5) });
    out.push(`<p class="ccl"><b>${esc(nm)}${esc(amt)}</b>${c.dur ? ` · ${f2(c.dur)}s` : ''} · <small>${esc(tiers)}</small></p>`);
  }
  if (e.buff) {
    const b = e.buff, parts = [];
    if (b.power) parts.push(`+${Math.round(b.power * 100)}% ${T(L('נזק', 'damage'))}`); if (b.speed) parts.push(`${b.speed > 0 ? '+' : ''}${Math.round(b.speed * 100)}% ${T(L('מהירות', 'speed'))}`);
    if (b.guard) parts.push(`-${Math.round(b.guard * 100)}% ${T(L('נזק שנספג', 'damage taken'))}`); if (b.atkSpeed) parts.push(`+${Math.round(b.atkSpeed * 100)}% ${T(L('מהירות התקפה', 'attack speed'))}`);
    if (b.shield) parts.push(`${T(L('מחסום', 'barrier'))} ${Math.round(b.shield * 100)}%`);
    out.push(`<p class="cbuff">${esc(F(PX_TXT.buff, { x: parts.join(', ') || '—', d: b.dur }))}${b.group ? `<br><small>${esc(F(PX_TXT.group, { g: b.group }))}</small>` : ''}</p>`);
  }
  if (e.slot === 'ult') out.push(`<p class="cult">${esc(F(PX_TXT.tierU, { t: ULT_TIER_NAME[e.ult] }))} · <small>${esc(F(PX_TXT.ultBoss, { p: Math.round(ULT_BOSS_TAKEN * 100) }))}</small></p>`);
  out.push(`<p class="cteach">${esc(T(PX_TXT.teach))} · ${esc(F(PX_TXT.price, { n: catPrice(e).toLocaleString('en-US') }))}${e.slot === 'side' ? ` · <small>${esc(T(PX_TXT.side))}: ${esc(T(PX_TXT.optional))}</small>` : ''}${placeholder ? ` <small class="ph">${esc(T(PX_TXT.placeholder))}</small>` : ''}</p>`);
  return `<div class="catdet">${out.join('')}</div>`;
}

// the blessings tray over the skill bar: one tile per running catalog blessing, its time left as a closing wedge and seconds
const TRAY_ICON = new Map();
export function renderTray(list, iconFor) {
  if (typeof document === 'undefined') return;
  const hud = document.getElementById('hud'); if (!hud) return;
  let el = document.getElementById('bufftray');
  if (!list.length) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'bufftray'; el.setAttribute('aria-hidden', 'true'); hud.appendChild(el); }
  const dock = hud.querySelector('.dock'); if (dock) { const r = dock.getBoundingClientRect(), H = hud.getBoundingClientRect(); el.style.bottom = Math.max(8, H.bottom - r.top + 8) + 'px'; }
  el.innerHTML = list.map((b) => {
    if (!TRAY_ICON.has(b.id) && iconFor) { TRAY_ICON.set(b.id, ''); Promise.resolve(iconFor(b.id)).then((u) => TRAY_ICON.set(b.id, u || '')); }
    const u = TRAY_ICON.get(b.id);
    return `<span class="bt" data-id="${b.id}" style="--f:${Math.max(0, Math.min(1, b.left / b.dur)).toFixed(3)};${u ? `background-image:url('${u}')` : ''}"><b>${Math.ceil(b.left)}</b></span>`;
  }).join('');
}
