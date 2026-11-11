// BETA ONLINE ONLY: the skills window's view of the jobs (Roy 31.10; the data and the rules are jobtree.js). jobsui.js installs
// it; it sets ui.skillView(d), which ui.js reads only online: the campaign's window (four trees and the Path of Ascent) is
// untouched. The view follows the ACTIVE job (g.jobs.active), so a Switch Main shows the switched-to job's tree.
// panels83 (Roy 11.11: "don't show skills that don't belong to the current job; a job's skills appear after taking that job"):
// a player's tree holds only the job tiers she has taken (and the mage's own path); the "Other professions" tab is not shown.
// STAFF (Roy 2.11): a GM / an admin (staffrole.js isStaff) holds every skill of every job, so the window is no one job's
// tree for them: it lists every skill by profession (the four main jobs), and inside each by job (its tiers: Job I Hoplite,
// Job II Myrmidon...; the mage's paths each under their own label, then the spells of both paths), with the skills of no
// profession (the game's general ones, staff-only ones) in a last group of their own (jobtree.js staffSections; ui.js draws
// mode 'list'). A player's window is never this one.
import { t } from '../i18n.js';
import { SKILLS, iconFor } from '../weapons.js';
import { JOB_SKILLS } from './jobskills.js';
import { TIER_NAME, JOB_NAME } from './jobs.js';
import { jobTree, jobNodeState, staffSections, STARTER, TX, GROUP_NAME, PATH_NAME, SRC_TEXT, TIER_TOP } from './jobtree.js';
import { isStaff } from './staffrole.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const L0 = { he: '', en: '', es: '' };
// panels83 (Roy 11.11): another profession's skills are not this job's, so the window no longer lists them (they stay hers,
// locked, as before: jobs.js skillLock 'job'; the switch brings that profession's tree back with them in it)
const SHOW_OTHER_PROF = false; // Roy 11.11: hidden for everyone but GM / ADMIN (they get staffView)
// a city's name for the priest line (the towns' own names live in the world modules; the id reads well enough capitalised)
const cityName = (c) => (c ? c.charAt(0).toUpperCase() + c.slice(1) : '');
// each profession's colour and icon in the staff's list (the job's own first category's), the last group's
const PROF_LOOK = { warrior: ['#e8a050', 'sword'], archer: ['#8ee08a', 'target'], rogue: ['#b08aff', 'chevrons'], mage: ['#7fd0ff', 'star'], general: ['#d29a3a', 'diamond'] };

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
  ui.skillViewSig = () => [isStaff() ? 'staff' : '-', J.active || '-', J.tier, J.path || '-', J.second || '-'].join(':');
  ui.skillView = (d) => {
    const job = J.active, H = g.hero; if (!H) return null;
    const learnt = new Set(d.skills.filter((s) => s.learned).map((s) => s.id));
    if (isStaff()) return staffView(d, H, learnt);
    // ---- no job yet: no tree (Roy: "what would it show them?"): the skills she holds, Dash first
    if (!job) {
      const ids = [...new Set([...STARTER, ...(H.skills || []).filter((id) => SKILLS[id] && !SKILLS[id].mount && !SKILLS[id].switchMain && J.skillLock?.(id) !== 'general')])].filter((id) => SKILLS[id]); // (Roy 05.11 A: no shared path online)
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
    // panels83 (Roy 11.11: "don't show skills that don't belong to the current job; a job's skills appear after taking that
    // job"): only the tiers she has taken (and, for the mage, her own path); a category with none of them is left out
    const taken = (n) => { const ov = JOB_SKILLS[n.id]; return !ov || (ov.tier <= tier && !(ov.path && ov.path !== path)); };
    const cats = jobTree(job).map((b) => ({ ...b, nodes: b.nodes.filter(taken) })).filter((b) => b.nodes.length);
    const common = (H.skills || []).filter((id) => SKILLS[id] && !JOB_SKILLS[id] && !SKILLS[id].mount && !SKILLS[id].switchMain && J.skillLock?.(id) !== 'general'); // (Roy 05.11 A: only Charge, the start kit)
    if (common.length) cats.push({ id: 'common', name: TX.common, color: '#d29a3a', icon: 'star', blurb: TX.commonBlurb, group: null, cols: Math.min(6, common.length), nodes: common.map((id, i) => ({ id, branch: 'common', col: i % 6, row: Math.floor(i / 6), req: [], tier: 0 })) });
    // Roy r37: another profession's skills she bought (jobshops.js asks first): a tab of their own, locked until that profession
    // is her active job (jobs.js skillLock 'job'), each saying whose it is
    const foreign = (H.skills || []).filter((id) => SKILLS[id] && JOB_SKILLS[id] && JOB_SKILLS[id].job !== job), isForeign = (id) => foreign.includes(id);
    if (foreign.length && SHOW_OTHER_PROF) cats.push({ id: 'otherprof', name: TX.otherProf, color: '#c0563a', icon: 'lock', blurb: TX.otherProfBlurb, group: null, cols: Math.min(6, foreign.length), nodes: foreign.map((id, i) => ({ id, branch: 'otherprof', col: i % 6, row: Math.floor(i / 6), req: [], tier: 0 })) });
    const all = cats.flatMap((b) => b.nodes), node = (id) => all.find((n) => n.id === id) || null;
    const extra = all.filter((n) => !SKILLS[n.id]).map((n) => {
      const ov = JOB_SKILLS[n.id]; if (!icons[n.id]) icons[n.id] = iconFor(n.id);
      return { id: n.id, name: ov.name, icon: icons[n.id], learned: false, unlocked: false, soon: true, note: null, slot: -1, color: '#8a7a6a', ult: !!ov.ult };
    });
    const O = { job, tier, path, level: H.level, has, exists };
    const lock = (id) => J.skillLock?.(id) || null;
    const state = (id) => (isForeign(id) ? 'tier' : JOB_SKILLS[id] ? jobNodeState(id, O) : has(id) ? 'learned' : 'soon');
    const cls = (s) => (s === 'tier' ? 'level tier' : s);
    const stateText = (id) => {
      const s = state(id), ov = JOB_SKILLS[id];
      if (isForeign(id)) return fmt(t(TX.otherProfState), { p: t(JOB_NAME[ov.job][body()]) });
      if (s === 'learned') { const k = lock(id); return k === 'weapon' || k === 'arrows' ? `${t(TX.state.learned)} · ${J.lockText(id)}` : t(TX.state.learned); }
      if (s === 'level') return fmt(t(TX.state.level), { n: ov.lvl });
      if (s === 'tier') return ov.path && !path && ov.tier <= tier + 1 && tier < 2 ? fmt(t(TX.state.pathPick), { p: t(PATH_NAME[ov.path]) }) : fmt(t(TX.state.tier), { n: ov.tier, title: tierTitle(job, ov.tier, ov.path || path) });
      if (s === 'path') return fmt(t(TX.state.path), { p: t(PATH_NAME[ov.path]) });
      if (s === 'soon') return t(TX.state.soon);
      return t(TX.state.ready);
    };
    const reqHtml = (id) => {
      const ov = JOB_SKILLS[id]; if (!ov || isForeign(id)) return '';
      const okT = tier >= ov.tier, okL = H.level >= ov.lvl, okP = !ov.path || ov.path === path;
      const chip = (ok, txt) => `<span class="rq${ok ? ' ok' : ''}"><span dir="auto">${esc(txt)}</span></span>`;
      const n = node(id), up = n?.req?.[0] && (SKILLS[n.req[0]]?.name || JOB_SKILLS[n.req[0]]?.name);
      return `<div class="sreq jreq"><span>${esc(t(TX.needs))}:</span>${chip(okT, fmt(t(TX.rqTier), { n: ov.tier, title: tierTitle(job, ov.tier, ov.path || path) || t(JOB_NAME[job][body()]) }))}${chip(okL, fmt(t(TX.rqLevel), { n: ov.lvl }))}${job === 'mage' ? chip(okP, ov.path ? fmt(t(TX.rqPath), { p: t(PATH_NAME[ov.path]) }) : t(TX.bothPaths)) : ''}</div>${up ? `<p class="jafter">${esc(fmt(t(TX.after), { x: t(up) }))}</p>` : ''}`;
    };
    const whereHtml = (id) => {
      if (isForeign(id) || (has(id) && state(id) === 'learned')) return '';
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
      rowLabel: (r, b) => { const tr = r + 1; if (b.id === 'common' || b.id === 'otherprof') return ''; const ttl = tierTitle(job, tr, b.group || (job === 'mage' ? path : null)); return `${fmt(t(TX.tierRow), { n: ROMAN[tr] || tr })}${ttl ? ' · ' + ttl : ''}`; },
    };
  };
  // ---- STAFF: every skill, by profession and then by job (no tabs, one list); the skills of no profession last
  const extraOf = (id) => { const ov = JOB_SKILLS[id]; if (!icons[id]) icons[id] = iconFor(id); return { id, name: ov.name, icon: icons[id], learned: false, unlocked: false, soon: true, note: null, slot: -1, color: '#8a7a6a', ult: !!ov.ult }; };
  function staffView(d, H, learnt) {
    const b = body(), runHead = (job, r) => {
      if (r.path === 'both') return fmt(t(TX.bothRun), { p: t(TX.bothPaths) });
      const ttl = tierTitle(job, r.tier, r.path); return `${fmt(t(TX.tierRow), { n: ROMAN[r.tier] || r.tier })}${ttl ? ' · ' + ttl : ''}`;
    };
    const sections = staffSections().map((S) => {
      let lastPath = null;
      const runs = S.runs.map((r) => { const p = r.path && r.path !== 'both' ? r.path : null, sub = p && p !== lastPath ? t(GROUP_NAME[p]) : null; if (p) lastPath = p; return { key: r.key, tier: r.tier, head: runHead(S.job, r), sub, ids: r.ids }; });
      const [color, icon] = PROF_LOOK[S.job];
      return { id: S.job, name: JOB_NAME[S.job][b], color, icon, blurb: L0, runs };
    });
    const general = [...new Set([...(H.skills || []), ...d.skills.filter((s) => s.learned).map((s) => s.id)])].filter((id) => SKILLS[id] && !JOB_SKILLS[id] && !SKILLS[id].mount && !SKILLS[id].switchMain);
    if (general.length) sections.push({ id: 'general', name: TX.general, color: PROF_LOOK.general[0], icon: PROF_LOOK.general[1], blurb: TX.generalBlurb, runs: [{ key: 'general', tier: null, head: '', sub: null, ids: general }] });
    const where = {}; for (const S of sections) for (const r of S.runs) for (const id of r.ids) where[id] ||= { id, branch: S.id, run: r.key, req: [] };
    const node = (id) => where[id] || null;
    const extra = Object.keys(where).filter((id) => !SKILLS[id] && JOB_SKILLS[id]).map(extraOf);
    const state = (id) => (learnt.has(id) || has(id) ? 'learned' : JOB_SKILLS[id] && !exists(id) ? 'soon' : 'ready');
    const jobOf = (id) => { const ov = JOB_SKILLS[id]; if (!ov) return ''; const r = staffSections().find((S) => S.job === ov.job)?.runs.find((x) => x.ids.includes(id)); return r ? runHead(ov.job, { ...r, tier: r.path === 'both' ? ov.tier : r.tier, path: r.path === 'both' ? null : r.path }) : ''; };
    return {
      mode: 'list', sections, branches: sections, node, extra, curRow: -1,
      note: t(TX.staffNote),
      state, cls: (s) => s,
      stateText: (id) => t(TX.state[state(id)] || TX.state.ready),
      reqHtml: (id) => {
        const ov = JOB_SKILLS[id]; if (!ov) return '';
        const chip = (txt) => `<span class="rq ok"><span dir="auto">${esc(txt)}</span></span>`;
        return `<div class="sreq jreq">${chip(t(JOB_NAME[ov.job][b]))}${chip(jobOf(id))}${ov.path ? chip(fmt(t(TX.rqPath), { p: t(PATH_NAME[ov.path]) })) : ''}${chip(fmt(t(TX.rqLevel), { n: ov.lvl }))}</div>`;
      },
      whereHtml: () => '',
      level: (id) => JOB_SKILLS[id]?.lvl || SKILLS[id]?.unlock || 1,
      lvText: (id) => { const ov = JOB_SKILLS[id]; return ov ? `${t(TX.tierShort).replace('{n}', ov.tier)} · ${t(TX.lv)} ${ov.lvl}` : ''; },
      groupName: () => '', rowLabel: () => '',
    };
  }
  addStyle();
  return { TIER_TOP };
}

let styled = false;
function addStyle() {
  if (styled || typeof document === 'undefined') return; styled = true;
  const s = document.createElement('style'); s.id = 'jobtree-css';
  s.textContent = `
#skillwin.skwin { width: min(740px, calc(100vw - 16px)); height: min(560px, calc(100vh - 16px)); } /* (panels83, Roy 11.11: was 1220 x 960) */
#skillwin .sktabs.jtabs { flex-direction: column; gap: 3px; padding-top: 3px; }
#skillwin .sktabs.jtabs .jtgrp { display: flex; align-items: stretch; gap: 6px; }
#skillwin .sktabs.jtabs .sktab { flex: 1 1 0; min-width: 0; min-height: 28px; font-size: 11.5px; padding: 2px 6px; }
#skillwin .sktabs.jtabs .sktab span { unicode-bidi: plaintext; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#skillwin .sktabs.jtabs .jtg { flex: 0 0 96px; display: flex; align-items: center; font: 700 10.5px/1.2 var(--font-body); color: var(--bc, var(--ink-3)); text-shadow: 0 1px 0 rgba(0, 0, 0, .35); unicode-bidi: plaintext; }
#skillwin .jtrow { position: absolute; left: 6px; right: 6px; border-top: 2px dashed rgba(168, 116, 44, .35); pointer-events: none; }
#skillwin .jtrow span { position: absolute; top: 4px; left: 2px; width: 58px; font: 700 10px/1.2 var(--font-body); color: var(--ink-3); unicode-bidi: plaintext; text-align: left; }
#skillwin .jtrow.cur { background: linear-gradient(90deg, rgba(242, 207, 114, .22), rgba(242, 207, 114, .04)); border-top-color: rgba(201, 162, 74, .8); }
#skillwin .jtrow.cur span { color: #f6d67a; }
#skillwin .jtblurb { unicode-bidi: plaintext; }
#skillwin .jtnone { position: absolute; top: 10px; left: 10px; right: 10px; display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; text-align: center; border: 2px dashed rgba(168, 116, 44, .55); background: rgba(242, 207, 114, .14); }
#skillwin .jtnone b { font: 700 15px/1.25 var(--font-body); color: #f6d67a; unicode-bidi: plaintext; }
#skillwin .jtnone span { font: 500 12.5px/1.35 var(--font-body); color: #e2d4b8; unicode-bidi: plaintext; }
#skillwin .snode.st-tier .sic .tic { filter: grayscale(1) brightness(.5); }
#skillwin .snode .snm, #skillwin .skdet .nm, #skillwin .skdet .desc, #skillwin .skdet .sstate span, #skillwin .skdet .note { unicode-bidi: plaintext; }
#skillwin .skdet .jreq { flex-wrap: wrap; }
#skillwin .tgrid.stf { width: auto; padding: 10px 12px 16px; display: flex; flex-direction: column; gap: 14px; }
#skillwin .stfnote { margin: 0; font: 600 14px/1.3 var(--font-body); color: #e2d4b8; text-align: left; unicode-bidi: plaintext; }
#skillwin .stsec { border: 3px solid var(--night); background: rgba(242, 207, 114, .08); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--bc) 55%, transparent); }
#skillwin .stph { display: flex; align-items: center; gap: 8px; margin: 0; padding: 6px 10px; background: color-mix(in srgb, var(--bc) 30%, #2a1a12); border-bottom: 3px solid var(--night); font: 700 20px/1.2 var(--font-body); color: #f6e6c0; text-shadow: 0 2px 0 rgba(0, 0, 0, .5); }
#skillwin .stph .ico { color: var(--bc); }
#skillwin .stph b { unicode-bidi: plaintext; font: inherit; }
#skillwin .stph small { margin-left: auto; font: 700 13px/1 var(--font-num); color: #e2d4b8; }
#skillwin .stsub { margin: 10px 10px 0; padding: 3px 8px; font: 700 14px/1.25 var(--font-body); color: var(--bc); background: rgba(20, 10, 16, .55); border-left: 4px solid var(--bc); text-align: left; unicode-bidi: plaintext; }
#skillwin .strun { margin: 8px 10px 0; }
#skillwin .strun:last-child { margin-bottom: 10px; }
#skillwin .strh { display: flex; align-items: baseline; gap: 8px; margin: 0 0 6px; padding-bottom: 2px; border-bottom: 2px dashed rgba(201, 162, 74, .55); font: 700 16px/1.25 var(--font-body); color: #f6d67a; text-shadow: 0 1px 0 rgba(0, 0, 0, .45); text-align: left; }
#skillwin .strh span { unicode-bidi: plaintext; }
#skillwin .strh small { margin-left: auto; font: 700 12px/1 var(--font-num); color: #e2d4b8; }
#skillwin .strun .stnodes { display: flex; flex-wrap: wrap; gap: 12px 6px; padding: 10px 0 2px; }
#skillwin .tgrid.stf .snode { position: relative; left: auto; top: auto; width: 80px; }
#skillwin .tgrid.stf .snode .snm { max-width: 80px; unicode-bidi: plaintext; }
/* panels83: the job bar (jobsui.js) at the window's smaller size */
#skillwin.skwin .jobbar { margin: 4px 12px 0; padding: 3px 8px; gap: 8px; font-size: 12px; }
#skillwin.skwin .jobbar .jseal { width: 22px; height: 22px; }
#skillwin.skwin .jobbar .jsw { height: 26px; padding: 0 10px; font-size: 12px; }
#skillwin .skdet .jafter { margin: 2px 0 0; font-size: 13px; color: var(--ink-3); unicode-bidi: plaintext; }
`;
  document.head.appendChild(s);
}
