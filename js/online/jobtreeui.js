// BETA ONLINE ONLY: the skills window's view of the jobs (Roy 31.10; the data and the rules are jobtree.js). jobsui.js installs
// it; it sets ui.skillView(d), which ui.js reads only online: the campaign's window (four trees and the Path of Ascent) is
// untouched. The view follows the ACTIVE job (g.jobs.active), so a Switch Main shows the switched-to job's tree.
import { t } from '../i18n.js';
import { SKILLS, iconFor } from '../weapons.js';
import { JOB_SKILLS } from './jobskills.js';
import { TIER_NAME, JOB_NAME } from './jobs.js';
import { jobTree, jobNodeState, STARTER, TX, GROUP_NAME, PATH_NAME, SRC_TEXT, TIER_TOP } from './jobtree.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
// a city's name for the priest line (the towns' own names live in the world modules; the id reads well enough capitalised)
const cityName = (c) => (c ? c.charAt(0).toUpperCase() + c.slice(1) : '');

export function installJobTree(g, { ui, J = g.jobs } = {}) {
  if (!ui || !J) return null;
  const body = () => (g.onlineChar?.body === 'm' ? 'm' : 'f');
  const tierTitle = (job, tier, path) => {
    const b = body(), P = job === 'mage' && tier >= 2 ? TIER_NAME[path || 'hecate'] : TIER_NAME[job];
    const x = P?.[tier]; return x ? t(x[b]) : '';
  };
  const has = (id) => !!g.hero?.skills?.includes(id);
  const exists = (id) => !!SKILLS[id];
  const icons = {}; // the icons of skills not in the game yet (a placeholder record for the window)
  ui.skillViewSig = () => [J.active || '-', J.tier, J.path || '-', J.second || '-'].join(':');
  ui.skillView = (d) => {
    const job = J.active, H = g.hero; if (!H) return null;
    const learnt = new Set(d.skills.filter((s) => s.learned).map((s) => s.id));
    // ---- no job yet: no tree (Roy: "what would it show them?"): the skills she holds, Dash first
    if (!job) {
      const ids = [...new Set([...STARTER, ...(H.skills || []).filter((id) => SKILLS[id] && !SKILLS[id].mount && !SKILLS[id].switchMain)])].filter((id) => SKILLS[id]);
      const nodes = ids.map((id, i) => ({ id, branch: 'start', col: i % 6, row: Math.floor(i / 6), req: [] })); // (six to a row)
      const br = [{ id: 'start', name: TX.starter, color: '#d29a3a', icon: 'star', blurb: TX.noJob, nodes, cols: Math.max(1, Math.min(6, nodes.length)) }];
      const node = (id) => nodes.find((n) => n.id === id) || null;
      return {
        mode: 'start', branches: br, node, curRow: -1,
        msg: `<b>${esc(t(TX.noJob))}</b><span>${esc(t(TX.noJobWhere))}</span>`,
        state: (id) => (learnt.has(id) ? 'learned' : 'ready'), cls: (s) => s,
        stateText: (id) => (learnt.has(id) ? t(TX.state.learned) : t(TX.starterNote)),
        lvText: () => '', level: (id) => SKILLS[id]?.unlock || 1,
        reqHtml: () => '', whereHtml: (id) => (learnt.has(id) ? '' : `<p class="note">${esc(t(TX.starterNote))}</p>`),
        groupName: () => '', rowLabel: () => '',
      };
    }
    // ---- the active job's whole line, by categories (and a Common tab for shared skills she knows)
    const tier = J.tier || 1, path = J.path || null;
    const cats = jobTree(job).map((b) => ({ ...b }));
    const common = (H.skills || []).filter((id) => SKILLS[id] && !JOB_SKILLS[id] && !SKILLS[id].mount && !SKILLS[id].switchMain);
    if (common.length) cats.push({ id: 'common', name: TX.common, color: '#d29a3a', icon: 'star', blurb: TX.commonBlurb, group: null, cols: Math.min(6, common.length), nodes: common.map((id, i) => ({ id, branch: 'common', col: i % 6, row: Math.floor(i / 6), req: [], tier: 0 })) });
    const all = cats.flatMap((b) => b.nodes), node = (id) => all.find((n) => n.id === id) || null;
    const extra = all.filter((n) => !SKILLS[n.id]).map((n) => {
      const ov = JOB_SKILLS[n.id]; if (!icons[n.id]) icons[n.id] = iconFor(n.id);
      return { id: n.id, name: ov.name, icon: icons[n.id], learned: false, unlocked: false, soon: true, note: null, slot: -1, color: '#8a7a6a', ult: !!ov.ult };
    });
    const O = { job, tier, path, level: H.level, has, exists };
    const lock = (id) => J.skillLock?.(id) || null;
    const state = (id) => (JOB_SKILLS[id] ? jobNodeState(id, O) : has(id) ? 'learned' : 'soon');
    const cls = (s) => (s === 'tier' ? 'level tier' : s);
    const stateText = (id) => {
      const s = state(id), ov = JOB_SKILLS[id];
      if (s === 'learned') { const k = lock(id); return k === 'weapon' || k === 'arrows' ? `${t(TX.state.learned)} · ${J.lockText(id)}` : t(TX.state.learned); }
      if (s === 'level') return fmt(t(TX.state.level), { n: ov.lvl });
      if (s === 'tier') return ov.path && !path && ov.tier <= tier + 1 && tier < 2 ? fmt(t(TX.state.pathPick), { p: t(PATH_NAME[ov.path]) }) : fmt(t(TX.state.tier), { n: ov.tier, title: tierTitle(job, ov.tier, ov.path || path) });
      if (s === 'path') return fmt(t(TX.state.path), { p: t(PATH_NAME[ov.path]) });
      if (s === 'soon') return t(TX.state.soon);
      return t(TX.state.ready);
    };
    const reqHtml = (id) => {
      const ov = JOB_SKILLS[id]; if (!ov) return '';
      const okT = tier >= ov.tier, okL = H.level >= ov.lvl, okP = !ov.path || ov.path === path;
      const chip = (ok, txt) => `<span class="rq${ok ? ' ok' : ''}"><span dir="auto">${esc(txt)}</span></span>`;
      const n = node(id), up = n?.req?.[0] && (SKILLS[n.req[0]]?.name || JOB_SKILLS[n.req[0]]?.name);
      return `<div class="sreq jreq"><span>${esc(t(TX.needs))}:</span>${chip(okT, fmt(t(TX.rqTier), { n: ov.tier, title: tierTitle(job, ov.tier, ov.path || path) || t(JOB_NAME[job][body()]) }))}${chip(okL, fmt(t(TX.rqLevel), { n: ov.lvl }))}${job === 'mage' ? chip(okP, ov.path ? fmt(t(TX.rqPath), { p: t(PATH_NAME[ov.path]) }) : t(TX.bothPaths)) : ''}</div>${up ? `<p class="jafter">${esc(fmt(t(TX.after), { x: t(up) }))}</p>` : ''}`;
    };
    const whereHtml = (id) => {
      if (has(id) && state(id) === 'learned') return '';
      const src = g.skillEcon?.source?.(id); if (!src) return '';
      const line = fmt(t(SRC_TEXT[src.src] || SRC_TEXT.lesson), { city: cityName(src.city) });
      return `<p class="note">${esc(t(TX.where))}: ${esc(line)}${src.price ? ` · <span dir="ltr">${esc(src.price)}</span> ₯` : ''}</p>`;
    };
    return {
      mode: 'tree', branches: cats, node, extra, curRow: tier - 1,
      state, cls, stateText, reqHtml, whereHtml,
      level: (id) => JOB_SKILLS[id]?.lvl || SKILLS[id]?.unlock || 1,
      lvText: (id) => { const ov = JOB_SKILLS[id]; return ov ? `${t(TX.tierShort).replace('{n}', ov.tier)} · ${t(TX.lv)} ${ov.lvl}` : ''; },
      groupName: (gid) => t(GROUP_NAME[gid] || ''),
      rowLabel: (r, b) => { const tr = r + 1; if (b.id === 'common') return ''; const ttl = tierTitle(job, tr, b.group || (job === 'mage' ? path : null)); return `${fmt(t(TX.tierRow), { n: ROMAN[tr] || tr })}${ttl ? ' · ' + ttl : ''}`; },
    };
  };
  addStyle();
  return { TIER_TOP };
}

let styled = false;
function addStyle() {
  if (styled || typeof document === 'undefined') return; styled = true;
  const s = document.createElement('style'); s.id = 'jobtree-css';
  s.textContent = `
#skillwin.skwin { width: min(1220px, calc(100vw - 16px)); height: min(960px, calc(100vh - 16px)); }
#skillwin .sktabs.jtabs { flex-direction: column; gap: 4px; padding-top: 8px; }
#skillwin .sktabs.jtabs .jtgrp { display: flex; align-items: stretch; gap: 6px; }
#skillwin .sktabs.jtabs .sktab { flex: 1 1 0; min-width: 0; min-height: 36px; font-size: 14px; padding: 2px 6px; }
#skillwin .sktabs.jtabs .sktab span { unicode-bidi: plaintext; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#skillwin .sktabs.jtabs .jtg { flex: 0 0 132px; display: flex; align-items: center; font: 700 12px/1.2 var(--font-body); color: var(--bc, var(--ink-3)); text-shadow: 0 1px 0 rgba(0, 0, 0, .35); unicode-bidi: plaintext; }
#skillwin .jtrow { position: absolute; left: 6px; right: 6px; border-top: 2px dashed rgba(168, 116, 44, .35); pointer-events: none; }
#skillwin .jtrow span { position: absolute; top: 6px; left: 4px; width: 92px; font: 700 12px/1.25 var(--font-body); color: var(--ink-3); unicode-bidi: plaintext; text-align: left; }
#skillwin .jtrow.cur { background: linear-gradient(90deg, rgba(242, 207, 114, .22), rgba(242, 207, 114, .04)); border-top-color: rgba(201, 162, 74, .8); }
#skillwin .jtrow.cur span { color: #f6d67a; }
#skillwin .jtblurb { unicode-bidi: plaintext; }
#skillwin .jtnone { position: absolute; top: 14px; left: 12px; right: 12px; display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; text-align: center; border: 2px dashed rgba(168, 116, 44, .55); background: rgba(242, 207, 114, .14); }
#skillwin .jtnone b { font: 700 18px/1.25 var(--font-body); color: #f6d67a; unicode-bidi: plaintext; }
#skillwin .jtnone span { font: 500 15px/1.35 var(--font-body); color: #e2d4b8; unicode-bidi: plaintext; }
#skillwin .snode.st-tier .sic .tic { filter: grayscale(1) brightness(.5); }
#skillwin .snode .snm, #skillwin .skdet .nm, #skillwin .skdet .desc, #skillwin .skdet .sstate span, #skillwin .skdet .note { unicode-bidi: plaintext; }
#skillwin .skdet .jreq { flex-wrap: wrap; }
#skillwin .skdet .jafter { margin: 2px 0 0; font-size: 13px; color: var(--ink-3); unicode-bidi: plaintext; }
`;
  document.head.appendChild(s);
}
