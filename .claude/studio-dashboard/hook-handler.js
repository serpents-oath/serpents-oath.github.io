#!/usr/bin/env node
'use strict';
/*
 * Claude Code hook handler for the Studio Dashboard.
 * Reads one hook payload (JSON) on stdin, updates state.json, prints nothing, ALWAYS exits 0.
 * It never blocks or decides anything for Claude Code. Any error is swallowed.
 * Set STUDIO_DASHBOARD_DISABLE=1 to turn it off without editing settings.json.
 */
const HARD_LIMIT_MS = 8000; // only SessionStart (server launch) can take more than ~100 ms
const hard = setTimeout(() => process.exit(0), HARD_LIMIT_MS);

function done() { clearTimeout(hard); process.exit(0); }

if (process.env.STUDIO_DASHBOARD_DISABLE === '1') done();

let raw = '';
const stdinTimer = setTimeout(() => handle(raw), 1500); // stdin never closed: use what we have
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; if (raw.length > 2e6) handle(''); });
process.stdin.on('end', () => handle(raw));
process.stdin.on('error', () => done());

let handled = false;
function handle(text) {
  if (handled) return;
  handled = true;
  clearTimeout(stdinTimer);
  let ev = null;
  try { ev = JSON.parse(text); } catch { return done(); }
  if (!ev || typeof ev !== 'object') return done();
  let after = null;
  try { after = apply(ev); } catch { /* never surface errors to Claude Code */ }
  if (after) { Promise.resolve().then(after).catch(() => {}).finally(done); } else done();
}

function apply(ev) {
  const S = require('./update-state.js');
  const { clean, normId } = S;
  const at = Date.now();
  const name = ev.hook_event_name;
  if (!name || !ev.session_id) return null;
  const inAgent = normId(ev.agent_id); // set when the hook fires inside a subagent / teammate

  const toolLabel = (e) => {
    const t = clean(e.tool_name, 60) || 'tool';
    const i = e.tool_input || {};
    const base = (p) => clean(String(p).split(/[\\/]/).pop(), 60);
    if (i.description && /^(Bash|PowerShell|Agent|Task)$/.test(t)) return `${t}: ${clean(i.description, 80)}`;
    if (i.file_path) return `${t}: ${base(i.file_path)}`;
    if (i.notebook_path) return `${t}: ${base(i.notebook_path)}`;
    return t; // never raw commands, contents or outputs
  };

  const setLead = (s, status, note) => { s.status = status; s.statusNote = note; s.statusAt = at; };
  const touchAgent = (s, id, type) => {
    let a = s.agents[id];
    if (!a) a = s.agents[id] = { id, type: clean(type, 60), name: null, task: null, taskSource: null, status: 'active', phase: null, pct: null,
      startedAt: at, lastEventAt: at, lastActivityAt: at, stoppedAt: null, toolUseId: null, lastAction: null };
    if (type && !a.type) a.type = clean(type, 60);
    if (at > (a.lastEventAt || 0)) a.lastEventAt = at;
    return a;
  };
  /* Attach a pending launch description (from PreToolUse on the Agent tool) to an agent, only when unambiguous. */
  const matchLaunch = (s, a) => {
    if (a.task) return;
    const cands = s.pendingLaunches.filter((p) => !p.claimed && (p.type || '').toLowerCase() === (a.type || '').toLowerCase());
    if (cands.length === 1) {
      const p = cands[0]; p.claimed = a.id;
      a.task = p.description; a.taskSource = 'launch'; a.name = p.name || a.name; a.toolUseId = p.toolUseId;
    } else if (cands.length > 1) {
      a.taskNote = `${cands.length} ${a.type || 'agents'} launched together; Claude Code does not say which task this one has yet`;
    }
  };
  let after = null;

  S.mutate((state) => {
    const s = S.ensureSession(state, ev.session_id, at);
    if (s.status === 'ended' && !/^(SessionEnd|SessionStart)$/.test(name)) { s.status = 'idle'; s.endedAt = null; }
    switch (name) {
      case 'SessionStart': {
        s.source = clean(ev.source, 20) || s.source;
        s.model = clean(ev.model, 60) || s.model;
        s.title = clean(ev.session_title, 80) || s.title;
        s.endedAt = null; s.endReason = null;
        setLead(s, 'idle', s.source === 'resume' ? 'Session resumed, waiting for a request' : 'Session started, waiting for a request');
        s.lastActivityAt = at;
        after = () => require('./launcher.js').ensureServer({ open: true, quiet: true });
        break;
      }
      case 'UserPromptSubmit': {
        const firstLine = String(ev.prompt || '').split(/\r?\n/).find((l) => l.trim());
        if (firstLine && !String(ev.prompt).trim().startsWith('<')) s.request = clean(firstLine, 140);
        setLead(s, 'active', 'Working on the request');
        s.lastActivityAt = at;
        break;
      }
      case 'PreToolUse': // registered only for the Agent tool (matcher "Agent|Task")
      case 'PostToolUse':
      case 'PostToolUseFailure': {
        const tool = ev.tool_name;
        const isAgentTool = tool === 'Agent' || tool === 'Task';
        if (isAgentTool && !inAgent) {
          const i = ev.tool_input || {};
          const type = clean(i.subagent_type, 60) || 'general-purpose';
          const desc = clean(i.description, 140) || clean(String(i.prompt || '').split(/\r?\n/)[0], 140);
          const tuid = clean(ev.tool_use_id, 80);
          if (name === 'PreToolUse') {
            if (!s.pendingLaunches.some((p) => p.toolUseId && p.toolUseId === tuid)) {
              const p = { at, type, description: desc, name: clean(i.name, 60), toolUseId: tuid, claimed: null };
              s.pendingLaunches.push(p);
              // SubagentStart may have been processed first (hooks run in parallel): attach if exactly one candidate
              const orphans = Object.values(s.agents).filter((a) => !a.task && a.status === 'active' && (a.type || '').toLowerCase() === type.toLowerCase() && at - a.startedAt < 60e3);
              if (orphans.length === 1) { const a = orphans[0]; p.claimed = a.id; a.task = desc; a.taskSource = 'launch'; a.name = p.name; a.toolUseId = tuid; a.taskNote = null; }
            }
          } else {
            const r = ev.tool_response && typeof ev.tool_response === 'object' ? ev.tool_response : {};
            const id = normId(r.agentId);
            let a = id ? s.agents[id] : Object.values(s.agents).find((x) => x.toolUseId && x.toolUseId === tuid);
            if (!a && id) a = touchAgent(s, id, type);
            if (a) {
              if (a.taskSource !== 'launch' && desc) { a.task = desc; a.taskSource = 'launch'; a.taskNote = null; }
              a.toolUseId = a.toolUseId || tuid;
              const p = s.pendingLaunches.find((x) => x.toolUseId && x.toolUseId === tuid); if (p) p.claimed = a.id;
              if (name === 'PostToolUseFailure') { a.status = 'failed'; a.stoppedAt = a.stoppedAt || at; a.statusNote = 'Agent call failed or was interrupted'; }
              else if (r.status === 'completed' && a.status === 'active') { a.status = 'finished'; a.stoppedAt = a.stoppedAt || at; }
              else if (r.status === 'async_launched') { a.background = true; }
            }
            if (name === 'PostToolUse') { s.lastAction = toolLabel(ev); s.lastActivityAt = at; }
          }
          break;
        }
        if (name === 'PreToolUse') break;
        if (inAgent) {
          const a = touchAgent(s, inAgent, ev.agent_type);
          a.lastActivityAt = at; a.lastAction = toolLabel(ev);
          if (a.status === 'waiting' && !a.milestoneAt) a.status = 'active';
        } else {
          s.lastActivityAt = at; s.lastAction = toolLabel(ev);
          if (s.status === 'waiting' || s.status === 'idle') setLead(s, 'active', 'Working on the request');
        }
        break;
      }
      case 'SubagentStart': {
        const id = normId(ev.agent_id);
        if (!id) break;
        const a = touchAgent(s, id, ev.agent_type);
        if (a.stoppedAt && a.stoppedAt > at) break; // stale start processed after its stop
        a.status = 'active'; a.stoppedAt = null; a.lastActivityAt = at;
        if (a.phase === 'complete') { a.phase = null; a.pct = null; }
        matchLaunch(s, a);
        break;
      }
      case 'SubagentStop': {
        const id = normId(ev.agent_id);
        if (!id) break;
        // Claude Code's internal helper agents (prompt suggestions, /btw) report an empty agent_type and never started here.
        if (!s.agents[id] && !clean(ev.agent_type)) break;
        const a = touchAgent(s, id, ev.agent_type);
        a.status = 'finished'; // finished its turn: the LEAD still has to review the result
        a.stoppedAt = at; a.lastActivityAt = at;
        if (a.pct != null) a.pct = Math.min(a.pct, 95); // an agent stopping is never "100% of the task"
        if (a.phase === 'complete') a.phase = 'reviewing';
        break;
      }
      case 'TaskCreated': {
        const id = clean(ev.task_id, 80);
        if (!id) break;
        const t = s.tasks[id] || (s.tasks[id] = { id, createdAt: at, status: 'open', phase: null, pct: null, source: 'claude' });
        t.subject = clean(ev.task_subject, 140) || t.subject || '(untitled task)';
        t.description = clean(ev.task_description, 200) || t.description || null;
        t.owner = clean(ev.teammate_name, 60) || normId(ev.agent_id) || t.owner || null;
        t.updatedAt = at;
        break;
      }
      case 'TaskCompleted': {
        const id = clean(ev.task_id, 80);
        if (!id) break;
        const t = s.tasks[id] || (s.tasks[id] = { id, createdAt: at, source: 'claude' });
        t.subject = clean(ev.task_subject, 140) || t.subject || '(untitled task)';
        t.owner = clean(ev.teammate_name, 60) || normId(ev.agent_id) || t.owner || null;
        t.status = 'completed'; t.phase = 'complete'; t.pct = 100; t.completedAt = at; t.updatedAt = at;
        break;
      }
      case 'Notification': {
        const type = ev.notification_type;
        if (type === 'permission_prompt') setLead(s, 'waiting', 'Waiting for your approval in Claude Code');
        else if (type === 'elicitation_dialog' || type === 'elicitation_url_dialog' || type === 'agent_needs_input') setLead(s, 'waiting', 'Waiting for your input in Claude Code');
        else if (type === 'idle_prompt') setLead(s, 'idle', 'Waiting for your next request');
        else return false;
        break;
      }
      case 'Stop': {
        const bg = Array.isArray(ev.background_tasks) ? ev.background_tasks.filter((b) => b && b.status === 'running') : [];
        setLead(s, 'idle', bg.length ? `Turn finished; ${bg.length} background job(s) still running` : 'Turn finished, waiting for your next request');
        s.lastActivityAt = at;
        break;
      }
      case 'StopFailure': {
        setLead(s, 'blocked', `Stopped by an API error (${clean(ev.error, 40) || 'unknown'})`);
        break;
      }
      case 'SessionEnd': {
        s.status = 'ended'; s.endedAt = at; s.endReason = clean(ev.reason, 40) || 'other';
        s.statusNote = 'Session ended';
        for (const a of Object.values(s.agents)) if (a.status === 'active') { a.status = 'stopped'; a.stoppedAt = at; a.statusNote = 'Session ended while this agent was running'; }
        break;
      }
      default:
        return false;
    }
    return undefined;
  });
  return after;
}
