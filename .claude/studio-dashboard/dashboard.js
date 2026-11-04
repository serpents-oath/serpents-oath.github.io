'use strict';
/* Studio Dashboard client. Read-only: renders /events (SSE) or /state (polling fallback). All text via textContent. */
(() => {
  const STALE_MS = 5 * 60e3;            // "No recent update" after 5 minutes without an event
  const SESSION_STALE_MS = 12 * 3600e3; // a session with no events for 12 h is shown as ended/stale
  const PHASE_LABEL = { queued: 'Queued', investigating: 'Investigating', planning: 'Planning', implementing: 'Implementing',
    testing: 'Testing', reviewing: 'Reviewing', complete: 'Complete', waiting: 'Waiting', blocked: 'Blocked' };

  let state = null;
  let skew = 0; // serverNow - local now
  const $ = (id) => document.getElementById(id);
  const now = () => Date.now() + skew;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v; else el.setAttribute(k, String(v));
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return el;
  }
  const chip = (text, tone) => h('span', { class: 'chip', 'data-tone': tone }, text);

  function ago(t) {
    if (!t) return 'never';
    const s = Math.max(0, Math.round((now() - t) / 1000));
    if (s < 10) return 'just now';
    if (s < 60) return `${s}s ago`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m} min ago`;
    const hr = Math.floor(m / 60);
    if (hr < 48) return `${hr} h ${m % 60} min ago`;
    return `${Math.floor(hr / 24)} days ago`;
  }
  const clock = (t) => (t ? new Date(t - skew).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '');
  const stamp = (t) => h('span', { title: t ? new Date(t - skew).toLocaleString() : '' }, `${ago(t)}${t ? ' (' + clock(t) + ')' : ''}`);

  function freshness(t, isActive) {
    if (isActive && t && now() - t > STALE_MS) return h('span', { class: 'nofresh' }, `No recent update — last ${ago(t)}`);
    return stamp(t);
  }

  function progress(phase, pct, blocked) {
    const label = phase ? PHASE_LABEL[phase] || phase : null;
    if (pct === null || pct === undefined) {
      return label ? h('div', { class: 'progress' }, h('div', { class: 'progress-label' }, h('span', {}, `Phase: ${label}`), h('span', { class: 'muted' }, 'no percentage reported'))) : null;
    }
    const v = Math.max(0, Math.min(100, Number(pct)));
    return h('div', { class: 'progress' },
      h('div', { class: 'progress-label' }, h('span', {}, `Phase: ${label || '—'}`), h('span', {}, h('span', { class: 'est' }, 'ESTIMATE'), ` ${v}%`)),
      h('div', { class: 'bar' + (blocked ? ' blocked' : ''), role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': v, 'aria-label': `Illustrative estimate ${v} percent` },
        (() => { const s = h('span'); s.style.width = v + '%'; return s; })()));
  }

  const LEAD_TONE = { active: ['Working', 'ok'], idle: ['Idle', 'muted'], waiting: ['Waiting for you', 'warn'], blocked: ['Blocked', 'bad'], ended: ['Ended', 'muted'] };
  const AGENT_TONE = { active: ['Active', 'ok'], waiting: ['Waiting', 'warn'], blocked: ['Blocked', 'bad'],
    finished: ['Finished — awaiting lead review', 'info'], failed: ['Stopped with an error', 'bad'], stopped: ['Stopped (session ended)', 'muted'] };

  const sessions = () => Object.values((state && state.sessions) || {}).sort((a, b) => (b.lastEventAt || 0) - (a.lastEventAt || 0));
  const isLive = (s) => s.status !== 'ended' && now() - (s.lastEventAt || 0) < SESSION_STALE_MS;
  const agentName = (a) => a.name || a.type || 'Subagent';

  function leadCard(s, multi) {
    const [label, tone] = LEAD_TONE[s.status] || [s.status, 'muted'];
    const tasks = Object.values(s.tasks || {}).filter((t) => t.status !== 'completed').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const doneCount = Object.values(s.tasks || {}).filter((t) => t.status === 'completed').length;
    const activeAgents = Object.values(s.agents || {}).filter((a) => a.status === 'active').length;
    const ms = (s.milestones || []).slice(-3).reverse();
    return h('article', { class: 'card lead' + (s.status === 'active' && now() - s.lastActivityAt > STALE_MS ? ' stale' : '') },
      h('div', { class: 'card-head' },
        h('div', { class: 'card-title' }, 'Studio Director', h('span', { class: 'id' }, multi ? `session ${s.id.slice(0, 8)}` : (s.title || ''))),
        chip(label, tone)),
      h('dl', { class: 'kv' },
        h('dt', {}, 'Status'), h('dd', {}, s.statusNote || label),
        h('dt', {}, 'Request'), h('dd', {}, s.request || h('span', { class: 'unknown' }, 'No request yet')),
        h('dt', {}, 'Last action'), h('dd', {}, s.lastAction || h('span', { class: 'unknown' }, 'None yet')),
        h('dt', {}, 'Agents'), h('dd', {}, activeAgents ? `${activeAgents} active` : 'No subagents active'),
        h('dt', {}, 'Tasks'), h('dd', {}, `${tasks.length} open, ${doneCount} completed`),
        h('dt', {}, 'Last update'), h('dd', {}, freshness(s.lastActivityAt || s.lastEventAt, s.status === 'active'))),
      tasks.length ? h('div', { class: 'tasks' }, tasks.slice(0, 6).map((t) => h('div', {},
        h('div', { class: 'card-head' }, h('span', { class: 'task-name' }, t.subject || t.id),
          t.status === 'blocked' ? chip('Blocked', 'bad') : t.status === 'waiting' ? chip('Waiting', 'warn') : chip(t.owner ? `Owner: ${t.owner}` : 'Open', 'muted')),
        t.note ? h('div', { class: 'small muted' }, t.note) : null,
        progress(t.phase, t.pct, t.status === 'blocked'),
        h('div', { class: 'small muted' }, 'Updated ', stamp(t.updatedAt))))) : null,
      ms.length ? h('ul', { class: 'milestones', 'aria-label': 'Latest milestones' }, ms.map((m) =>
        h('li', {}, `${clock(m.at)}  ${PHASE_LABEL[m.phase] || m.phase}${m.pct != null ? ' ' + m.pct + '% (est.)' : ''} — ${m.task}${m.agent ? ' [agent ' + m.agent.slice(0, 8) + ']' : ''}`))) : null);
  }

  function agentCard(a) {
    const [label, tone] = AGENT_TONE[a.status] || [a.status, 'muted'];
    const task = a.task ? a.task : h('span', { class: 'unknown' }, a.taskNote || 'Task not reported by Claude Code for this agent');
    return h('article', { class: 'card' },
      h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, agentName(a), h('span', { class: 'id' }, `${a.type && a.name ? a.type + ' · ' : ''}${a.id.slice(0, 12)}`)), chip(label, tone)),
      h('dl', { class: 'kv' },
        h('dt', {}, 'Task'), h('dd', {}, task),
        a.note ? [h('dt', {}, 'Note'), h('dd', {}, a.note)] : null,
        h('dt', {}, 'Last action'), h('dd', {}, a.lastAction || h('span', { class: 'unknown' }, 'None reported')),
        h('dt', {}, 'Started'), h('dd', {}, stamp(a.startedAt)),
        h('dt', {}, 'Last update'), h('dd', {}, freshness(Math.max(a.lastActivityAt || 0, a.milestoneAt || 0), a.status === 'active'))),
      progress(a.phase, a.pct, a.status === 'blocked'));
  }

  function row(what, tone, label, meta) {
    return h('div', { class: 'row' }, h('span', { class: 'what', title: what }, what), chip(label, tone), h('span', { class: 'meta' }, meta));
  }

  function render() {
    if (!state) return;
    const all = sessions();
    const live = all.filter(isLive);
    const multi = live.length > 1;

    const leads = $('leads'); leads.replaceChildren();
    if (!live.length) leads.append(h('div', { class: 'empty' }, 'No Claude Code session is active. The dashboard updates by itself when one starts.'));
    else live.forEach((s) => leads.append(leadCard(s, multi)));

    const activeAgents = []; const blocked = []; const done = [];
    for (const s of all) {
      const pre = multi ? `[${s.id.slice(0, 8)}] ` : '';
      for (const a of Object.values(s.agents || {})) {
        if (a.status === 'active' && isLive(s)) activeAgents.push(a);
        else if ((a.status === 'blocked' || a.status === 'waiting') && isLive(s)) blocked.push({ kind: 'agent', a });
        else if (a.status !== 'active') done.push({ at: a.stoppedAt || a.lastEventAt, el: row(`${pre}${agentName(a)}: ${a.task || 'task not reported'}`, (AGENT_TONE[a.status] || [])[1] || 'muted', (AGENT_TONE[a.status] || [a.status])[0], `${a.statusNote ? a.statusNote + ' · ' : ''}${ago(a.stoppedAt || a.lastEventAt)}${a.pct != null ? ' · last estimate ' + a.pct + '%' : ''}`) });
      }
      for (const t of Object.values(s.tasks || {})) {
        if (t.status === 'completed') done.push({ at: t.completedAt, el: row(`${pre}${t.subject || t.id}`, 'ok', 'Task completed', `${t.owner ? 'by ' + t.owner + ' · ' : ''}${ago(t.completedAt)} (${clock(t.completedAt)})`) });
        else if ((t.status === 'blocked' || t.status === 'waiting') && isLive(s)) blocked.push({ kind: 'task', t, s });
      }
      if (isLive(s) && (s.status === 'waiting' || s.status === 'blocked')) blocked.unshift({ kind: 'lead', s });
    }

    const ag = $('agents'); ag.replaceChildren();
    if (!activeAgents.length) ag.append(h('div', { class: 'empty' }, 'No subagents are active right now.'));
    activeAgents.sort((x, y) => (x.startedAt || 0) - (y.startedAt || 0)).forEach((a) => ag.append(agentCard(a)));

    const bl = $('blocked'); bl.replaceChildren();
    if (!blocked.length) bl.append(h('div', { class: 'empty' }, 'Nothing is blocked or waiting.'));
    for (const b of blocked) {
      if (b.kind === 'agent') bl.append(agentCard(b.a));
      else if (b.kind === 'lead') bl.append(h('article', { class: 'card' }, h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, 'Studio Director'), chip(LEAD_TONE[b.s.status][0], LEAD_TONE[b.s.status][1])), h('div', { class: 'small' }, b.s.statusNote || ''), h('div', { class: 'small muted' }, 'Since ', stamp(b.s.statusAt || b.s.lastEventAt))));
      else bl.append(h('article', { class: 'card' }, h('div', { class: 'card-head' }, h('div', { class: 'card-title' }, b.t.subject || b.t.id), chip(b.t.status === 'blocked' ? 'Blocked' : 'Waiting', b.t.status === 'blocked' ? 'bad' : 'warn')), b.t.note ? h('div', { class: 'small' }, b.t.note) : null, h('div', { class: 'small muted' }, 'Since ', stamp(b.t.updatedAt))));
    }

    const dn = $('done'); dn.replaceChildren();
    done.sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 12).forEach((d) => dn.append(d.el));
    if (!done.length) dn.append(h('div', { class: 'empty' }, 'Nothing finished yet.'));

    const en = $('ended'); en.replaceChildren();
    const ended = all.filter((s) => !isLive(s)).slice(0, 6);
    ended.forEach((s) => {
      const t = Object.values(s.tasks || {}); const c = t.filter((x) => x.status === 'completed').length;
      en.append(row(`Session ${s.id.slice(0, 8)}${s.request ? ': ' + s.request : ''}`, 'muted', s.status === 'ended' ? 'Ended' : 'No events for 12 h',
        `${ago(s.endedAt || s.lastEventAt)} · ${c}/${t.length} tasks completed · ${Object.keys(s.agents || {}).length} agents`));
    });
    if (!ended.length) en.append(h('div', { class: 'empty' }, 'None.'));

    let overall = ['No active session', 'muted'];
    const nBlocked = blocked.filter((b) => b.kind !== 'lead' && (b.a || b.t).status === 'blocked').length;
    if (live.some((s) => s.status === 'blocked')) overall = ['Blocked', 'bad'];
    else if (live.some((s) => s.status === 'waiting')) overall = ['Waiting for you', 'warn'];
    else if (live.some((s) => s.status === 'active') || activeAgents.length) overall = ['Working', 'ok'];
    else if (live.length) overall = ['Idle', 'muted'];
    if (nBlocked && overall[0] !== 'Blocked') overall = [`${overall[0]} · ${nBlocked} blocked`, 'bad'];
    const ov = $('overall'); ov.textContent = overall[0]; ov.dataset.tone = overall[1];
    $('updated').textContent = state.updatedAt ? `State updated ${ago(state.updatedAt)}` : 'No events received yet';
  }

  function accept(json) {
    try { const s = JSON.parse(json); if (s && s.sessions) { state = s; if (s.serverNow) skew = s.serverNow - Date.now(); render(); } } catch { /* ignore bad frame */ }
  }
  function setLive(mode, text) { const l = $('live'); l.dataset.state = mode; $('live-text').textContent = text; }

  let pollTimer = null;
  async function poll() {
    try { const r = await fetch('/state', { cache: 'no-store' }); accept(await r.text()); setLive('live', 'Live (polling)'); }
    catch { setLive('down', 'Dashboard server not reachable'); }
  }
  function startPolling() { if (!pollTimer) { poll(); pollTimer = setInterval(poll, 3000); } }
  function stopPolling() { clearInterval(pollTimer); pollTimer = null; }

  if ('EventSource' in window) {
    const es = new EventSource('/events');
    es.addEventListener('state', (e) => { accept(e.data); setLive('live', 'Live'); stopPolling(); });
    es.onerror = () => { setLive('down', 'Reconnecting…'); setTimeout(() => { if (es.readyState !== 1) startPolling(); }, 4000); };
  } else startPolling();

  setInterval(render, 10e3); // refresh relative times and "No recent update" without a reload
})();
