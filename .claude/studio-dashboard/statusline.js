#!/usr/bin/env node
'use strict';
/* Claude Code statusLine: one short line with the lead's status, agent counts and the dashboard URL.
 * Reads local files only (no network), prints nothing on any error. */
const fs = require('fs');
const path = require('path');
const t = setTimeout(() => process.exit(0), 1500);
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  try {
    let input = {};
    try { input = JSON.parse(raw); } catch { /* none */ }
    const dir = process.env.STUDIO_DASHBOARD_STATE_DIR || __dirname;
    const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } };
    const state = read('state.json') || { sessions: {} };
    const server = read('server.json');
    const s = state.sessions[input.session_id] || null;
    const agents = s ? Object.values(s.agents || {}) : [];
    const active = agents.filter((a) => a.status === 'active').length;
    const review = agents.filter((a) => a.status === 'finished').length;
    const parts = ['Studio'];
    if (s && s.statusNote) parts.push(s.statusNote.length > 48 ? s.statusNote.slice(0, 47) + '…' : s.statusNote);
    parts.push(active ? `${active} agent${active > 1 ? 's' : ''} active` : 'no agents active');
    if (review) parts.push(`${review} awaiting review`);
    parts.push(server && server.url ? server.url : 'dashboard off: node .claude/studio-dashboard/open.js');
    process.stdout.write(parts.join(' · ') + '\n');
  } catch { /* print nothing */ }
  clearTimeout(t);
});
