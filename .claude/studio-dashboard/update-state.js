#!/usr/bin/env node
'use strict';
/*
 * Studio Dashboard state store + lead milestone CLI.
 * Node built-ins only. Safe to require from hook-handler.js and dashboard-server.js.
 *
 * State lives in one JSON file (state.json, git-ignored), keyed by Claude Code session_id.
 * Every write: take a directory lock -> read -> mutate -> write temp file -> rename.
 *
 * CLI (run by the lead session through Bash):
 *   node .claude/studio-dashboard/update-state.js milestone "<task>" <phase> [pct|-] [--note "..."] [--agent <id|name|type>] [--session <id>]
 *   node .claude/studio-dashboard/update-state.js block "<task>" "<reason>" [--agent ...]
 *   node .claude/studio-dashboard/update-state.js status
 *   node .claude/studio-dashboard/update-state.js phases
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DASH_DIR = __dirname;
const STATE_DIR = path.resolve(process.env.STUDIO_DASHBOARD_STATE_DIR || DASH_DIR);
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const LOCK_DIR = path.join(STATE_DIR, 'state.lock');
const SCHEMA = 1;

const LIMITS = { sessions: 20, agents: 40, tasks: 80, milestones: 12, text: 160, endedSessionMaxAgeMs: 3 * 24 * 3600e3 };

/* Charter 18.5 milestone model. pct bands are illustrative phase estimates, never measurements. */
const PHASES = {
  queued:        { min: 0,  max: 10,  label: 'Queued' },
  investigating: { min: 10, max: 20,  label: 'Investigating' },
  planning:      { min: 20, max: 30,  label: 'Planning' },
  implementing:  { min: 30, max: 70,  label: 'Implementing' },
  testing:       { min: 70, max: 85,  label: 'Testing' },
  reviewing:     { min: 85, max: 95,  label: 'Reviewing' },
  complete:      { min: 100, max: 100, label: 'Complete' },
  waiting:       { hold: true, label: 'Waiting' },
  blocked:       { hold: true, label: 'Blocked' },
};
const PHASE_ALIASES = { inspect: 'investigating', investigate: 'investigating', plan: 'planning', implement: 'implementing',
  test: 'testing', review: 'reviewing', done: 'complete', completed: 'complete', wait: 'waiting', block: 'blocked' };

function sleepMs(ms) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch { /* ignore */ } }

function clean(v, max = LIMITS.text) {
  if (v === undefined || v === null) return null;
  let s = String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (s.length > max) s = s.slice(0, max - 1) + '…';
  return s;
}
const normId = (id) => clean(id, 80) ? clean(id, 80).replace(/^agent-/, '') : null;

function emptyState() { return { schema: SCHEMA, updatedAt: 0, sessions: {} }; }

function readState() {
  for (let i = 0; i < 5; i++) {
    try {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const s = JSON.parse(raw);
      if (s && typeof s === 'object' && s.sessions && typeof s.sessions === 'object') return s;
      return emptyState();
    } catch (e) {
      if (e.code === 'ENOENT') return emptyState();
      if (e instanceof SyntaxError) return emptyState(); // corrupt file: start fresh rather than crash a hook
      sleepMs(20); // EBUSY / EPERM (Windows, OneDrive) -> retry
    }
  }
  return emptyState();
}

function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, text);
  for (let i = 0; i < 25; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code) || i === 24) { try { fs.unlinkSync(tmp); } catch { /* ignore */ } throw e; }
      sleepMs(20); // Windows: target briefly open by a reader or by OneDrive
    }
  }
}

function acquireLock(timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try { fs.mkdirSync(LOCK_DIR); return true; } catch (e) {
      if (e.code === 'ENOENT') { fs.mkdirSync(STATE_DIR, { recursive: true }); continue; }
      if (e.code !== 'EEXIST') throw e;
      try { // stale lock (a writer crashed): older than 5 s
        const st = fs.statSync(LOCK_DIR);
        if (Date.now() - st.mtimeMs > 5000) { fs.rmdirSync(LOCK_DIR); continue; }
      } catch { /* vanished meanwhile */ }
      if (Date.now() > deadline) return false;
      sleepMs(10 + Math.floor(Math.random() * 15));
    }
  }
}
function releaseLock() { try { fs.rmdirSync(LOCK_DIR); } catch { /* ignore */ } }

/** Locked read-modify-write. fn(state) may return false to skip writing. */
function mutate(fn) {
  if (!acquireLock()) throw new Error('state lock busy');
  try {
    const state = readState();
    const r = fn(state);
    if (r === false) return state;
    state.schema = SCHEMA;
    state.updatedAt = Date.now();
    prune(state);
    writeAtomic(STATE_FILE, JSON.stringify(state));
    return state;
  } finally { releaseLock(); }
}

function prune(state) {
  const now = Date.now();
  const ids = Object.keys(state.sessions);
  for (const id of ids) {
    const s = state.sessions[id];
    if (s.status === 'ended' && now - (s.endedAt || 0) > LIMITS.endedSessionMaxAgeMs) delete state.sessions[id];
  }
  const rest = Object.values(state.sessions).sort((a, b) => (b.lastEventAt || 0) - (a.lastEventAt || 0));
  for (const s of rest.slice(LIMITS.sessions)) delete state.sessions[s.id];
  for (const s of Object.values(state.sessions)) {
    capMap(s.agents, LIMITS.agents, (a) => (a.status === 'active' ? 1e15 : 0) + (a.lastEventAt || 0));
    capMap(s.tasks, LIMITS.tasks, (t) => (t.status !== 'completed' ? 1e15 : 0) + (t.updatedAt || 0));
    if (Array.isArray(s.pendingLaunches)) s.pendingLaunches = s.pendingLaunches.filter((p) => now - p.at < 10 * 60e3).slice(-20);
  }
}
function capMap(map, n, score) {
  if (!map) return;
  const vals = Object.values(map);
  if (vals.length <= n) return;
  vals.sort((a, b) => score(b) - score(a));
  for (const v of vals.slice(n)) delete map[v.id];
}

function ensureSession(state, sessionId, at) {
  const id = clean(sessionId, 100) || 'unknown-session';
  let s = state.sessions[id];
  if (!s) {
    s = state.sessions[id] = {
      id, startedAt: at, lastEventAt: at, lastActivityAt: at, status: 'idle', statusNote: 'Session started',
      source: null, model: null, title: null, request: null, lastAction: null, endedAt: null, endReason: null,
      agents: {}, tasks: {}, pendingLaunches: [], milestones: [],
    };
  }
  s.agents = s.agents || {}; s.tasks = s.tasks || {}; s.pendingLaunches = s.pendingLaunches || []; s.milestones = s.milestones || [];
  if (at > (s.lastEventAt || 0)) s.lastEventAt = at;
  return s;
}

function resolvePhase(p) {
  const k = String(p || '').toLowerCase().trim();
  const key = PHASES[k] ? k : PHASE_ALIASES[k];
  if (!key) throw new Error(`unknown phase "${p}". Use one of: ${Object.keys(PHASES).join(', ')}`);
  return key;
}

/** pctArg: undefined -> band floor; '-' or 'none' -> no percentage; number -> clamped into the band. */
function phasePct(phase, pctArg, previous) {
  const def = PHASES[phase];
  if (def.hold) return previous == null ? null : Math.min(previous, 95);
  if (pctArg === '-' || pctArg === 'none') return null;
  if (pctArg === undefined || pctArg === null || pctArg === '') return def.min;
  const n = Number(String(pctArg).replace('%', ''));
  if (!Number.isFinite(n)) throw new Error(`pct must be a number 0-100 or "-", got "${pctArg}"`);
  return Math.round(Math.max(def.min, Math.min(def.max, n)));
}

function findAgent(session, q) {
  const agents = Object.values(session.agents);
  const nq = normId(q); const lq = String(q).toLowerCase();
  let hit = agents.filter((a) => a.id === nq);
  if (!hit.length) hit = agents.filter((a) => (a.name || '').toLowerCase() === lq);
  if (!hit.length) hit = agents.filter((a) => a.status === 'active' && (a.type || '').toLowerCase() === lq);
  if (!hit.length) hit = agents.filter((a) => a.status === 'active' && (a.task || '').toLowerCase().includes(lq));
  if (hit.length === 1) return hit[0];
  if (!hit.length) throw new Error(`no agent matches "${q}" in this session`);
  throw new Error(`"${q}" matches ${hit.length} agents (${hit.map((a) => a.id).join(', ')}); pass the agent id`);
}

function pickSession(state, explicit) {
  const id = explicit || process.env.CLAUDE_CODE_SESSION_ID;
  if (id) return ensureSession(state, id, Date.now());
  const live = Object.values(state.sessions).filter((s) => s.status !== 'ended').sort((a, b) => b.lastEventAt - a.lastEventAt);
  if (!live.length) throw new Error('no active session in dashboard state; pass --session <id>');
  return live[0];
}

/** Apply a lead-reported milestone. Only explicit 'complete' (or TaskCompleted) ever sets 100%. */
function applyMilestone(state, { task, phase, pct, note, agent, session }) {
  const at = Date.now();
  const ph = resolvePhase(phase);
  const s = pickSession(state, session);
  const name = clean(task, 120);
  if (!name) throw new Error('task name is required');
  s.lastEventAt = at;
  const entry = { at, task: name, phase: ph, pct: null, note: clean(note), agent: null };
  if (agent) {
    const a = findAgent(s, agent);
    a.phase = ph; a.pct = phasePct(ph, pct, a.pct); a.milestoneAt = at; a.lastEventAt = at;
    if (!a.task || a.taskSource !== 'launch') { a.task = name; a.taskSource = 'lead'; }
    a.note = entry.note;
    if (ph === 'blocked') a.status = 'blocked';
    else if (ph === 'waiting') a.status = 'waiting';
    else if (a.status === 'blocked' || a.status === 'waiting') a.status = a.stoppedAt ? 'finished' : 'active';
    entry.pct = a.pct; entry.agent = a.id;
  } else {
    const key = Object.values(s.tasks).find((t) => t.id === name || (t.subject || '').toLowerCase() === name.toLowerCase());
    const t = key || (s.tasks['m:' + name.toLowerCase()] = { id: 'm:' + name.toLowerCase(), subject: name, source: 'lead', createdAt: at, status: 'open' });
    t.phase = ph; t.pct = phasePct(ph, pct, t.pct); t.updatedAt = at; t.note = entry.note;
    if (ph === 'complete') { t.status = 'completed'; t.completedAt = at; }
    else if (ph === 'blocked') t.status = 'blocked';
    else if (ph === 'waiting') t.status = 'waiting';
    else t.status = 'open';
    entry.pct = t.pct;
  }
  s.milestones.push(entry);
  s.milestones = s.milestones.slice(-LIMITS.milestones);
  return entry;
}

module.exports = { STATE_DIR, STATE_FILE, DASH_DIR, PHASES, LIMITS, clean, normId, readState, writeAtomic, mutate, ensureSession, applyMilestone, resolvePhase, phasePct, sleepMs };

/* ---------------------------------- CLI ---------------------------------- */
function parseArgs(argv) {
  const pos = []; const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { opt[a.slice(2)] = argv[i + 1]; i++; } else pos.push(a);
  }
  return { pos, opt };
}

function summary(state) {
  const lines = [];
  const sessions = Object.values(state.sessions).sort((a, b) => b.lastEventAt - a.lastEventAt);
  if (!sessions.length) return 'No sessions recorded yet.';
  for (const s of sessions.slice(0, 5)) {
    lines.push(`session ${s.id.slice(0, 8)}  ${s.status}${s.statusNote ? ' - ' + s.statusNote : ''}`);
    for (const t of Object.values(s.tasks)) lines.push(`  task  ${t.subject}  [${t.status}] ${t.phase || ''}${t.pct != null ? ' ' + t.pct + '% (estimate)' : ''}`);
    for (const a of Object.values(s.agents)) lines.push(`  agent ${a.id}  ${a.type || '?'}  [${a.status}] ${a.task || '(task not reported)'}${a.pct != null ? ' ' + a.pct + '% (estimate)' : ''}`);
  }
  return lines.join('\n');
}

if (require.main === module) {
  const { pos, opt } = parseArgs(process.argv.slice(2));
  const cmd = pos[0];
  try {
    if (cmd === 'milestone' || cmd === 'block') {
      const args = cmd === 'block'
        ? { task: pos[1], phase: 'blocked', note: pos[2] || opt.note }
        : { task: pos[1], phase: pos[2], pct: pos[3], note: opt.note };
      if (!args.task || !args.phase) throw new Error('usage: milestone "<task>" <phase> [pct|-] [--note "..."] [--agent <id|name|type>]');
      let entry;
      mutate((st) => { entry = applyMilestone(st, { ...args, agent: opt.agent, session: opt.session }); });
      console.log(`dashboard: ${entry.agent ? 'agent ' + entry.agent + ' ' : ''}"${entry.task}" -> ${entry.phase}${entry.pct != null ? ' ' + entry.pct + '% (estimate)' : ' (no percentage)'}`);
    } else if (cmd === 'status') {
      console.log(summary(readState()));
    } else if (cmd === 'phases') {
      for (const [k, v] of Object.entries(PHASES)) console.log(`${k.padEnd(14)} ${v.hold ? 'keeps last %, marks ' + k : v.min === v.max ? v.min + '%' : v.min + '-' + v.max + '%'}`);
    } else {
      console.log('usage:\n  update-state.js milestone "<task>" <phase> [pct|-] [--note "..."] [--agent <id|name|type>] [--session <id>]\n  update-state.js block "<task>" "<reason>" [--agent ...]\n  update-state.js status\n  update-state.js phases');
      process.exitCode = cmd ? 1 : 0;
    }
  } catch (e) {
    console.error('dashboard: ' + e.message);
    process.exitCode = 1;
  }
}
