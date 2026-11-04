#!/usr/bin/env node
// Automated verification of the Studio Dashboard (charter 18.7). Node built-ins; Playwright optional (browser checks skip without it).
// Uses an isolated temporary state dir and port: never touches the real state.json or a running dashboard.
//   node .claude/studio-dashboard/test.mjs
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const TMP = fs.mkdtempSync(path.join(process.env.STUDIO_DASHBOARD_TEST_TMP || os.tmpdir(), 'studio-dash-test-'));
const PORT = 48000 + Math.floor(Math.random() * 900);
const OPENS = path.join(TMP, 'opens.log');
const OPENER = path.join(TMP, 'opener.js');
fs.writeFileSync(OPENER, `require('fs').appendFileSync(${JSON.stringify(OPENS)}, process.argv[2] + '\\n');`);
const ENV = { ...process.env, STUDIO_DASHBOARD_STATE_DIR: TMP, STUDIO_DASHBOARD_PORT: String(PORT), STUDIO_DASHBOARD_TEST_OPENER: OPENER };
delete ENV.STUDIO_DASHBOARD_NO_OPEN; delete ENV.STUDIO_DASHBOARD_DISABLE; delete ENV.CLAUDE_CODE_SESSION_ID;

let failures = 0; let skipped = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const skip = (msg) => { console.log(`SKIP  ${msg}`); skipped++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(path.join(TMP, f), 'utf8')); } catch { return null; } };
const state = () => readJson('state.json');
const opens = () => (fs.existsSync(OPENS) ? fs.readFileSync(OPENS, 'utf8').trim().split('\n').filter(Boolean).length : 0);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

function hook(payload) { // run the real hook handler exactly as Claude Code would: JSON on stdin
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [path.join(DIR, 'hook-handler.js')], { env: ENV, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => resolve({ code, out }));
    c.stdin.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  });
}
const cli = (...args) => spawnSync(process.execPath, [path.join(DIR, 'update-state.js'), ...args], { env: ENV, encoding: 'utf8' });
const base = (sid, ev, extra = {}) => ({ session_id: sid, transcript_path: '/t/x.jsonl', cwd: '/proj', hook_event_name: ev, ...extra });

function raw(reqPath, { method = 'GET', host = `127.0.0.1:${PORT}`, address = '127.0.0.1' } = {}) {
  return new Promise((resolve) => {
    const s = net.connect({ host: address, port: PORT }, () => s.write(`${method} ${reqPath} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`));
    let b = ''; s.setEncoding('utf8');
    s.on('data', (d) => { b += d; }); s.on('end', () => resolve({ status: Number((b.match(/^HTTP\/1\.1 (\d+)/) || [])[1]), body: b }));
    s.on('error', (e) => resolve({ status: 0, error: e.code }));
    s.setTimeout(3000, () => s.destroy());
  });
}

async function main() {
  console.log(`state dir ${TMP}, port ${PORT}`);
  // 1. Session start auto-starts the server and opens the browser once
  const A = 'sess-A-' + Date.now(); const B = 'sess-B-' + Date.now();
  let r = await hook(base(A, 'SessionStart', { source: 'startup', model: 'claude-opus-5' }));
  ok(r.code === 0 && r.out === '', 'SessionStart hook exits 0 with no output');
  const srv = readJson('server.json');
  ok(srv && srv.port === PORT && alive(srv.pid), 'server started detached and recorded its PID/port');
  for (let i = 0; i < 40 && opens() < 1; i++) await sleep(50); // the opener runs detached
  ok(opens() === 1, 'browser opened once on session start');

  // 2. Second session: no duplicate server, no duplicate tab, first session's state intact
  await hook(base(B, 'SessionStart', { source: 'startup' }));
  await sleep(500);
  const srv2 = readJson('server.json');
  ok(srv2.pid === srv.pid && srv2.instance === srv.instance, 'second session reused the same server (no duplicate)');
  ok(opens() === 1, 'second session did not open a duplicate tab');
  const dup = spawnSync(process.execPath, [path.join(DIR, 'dashboard-server.js')], { env: ENV, timeout: 5000 });
  ok(dup.status === 0 && readJson('server.json').instance === srv.instance, 'starting a second server process directly exits and leaves the first one');
  ok(state().sessions[A] && state().sessions[B], 'both sessions are tracked separately by session_id');

  // 3. Loopback only
  if (fs.existsSync('/proc/net/tcp')) {
    const hex = PORT.toString(16).toUpperCase().padStart(4, '0');
    const rows = ['/proc/net/tcp', '/proc/net/tcp6'].flatMap((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').slice(1) : []))
      .map((l) => l.trim().split(/\s+/)).filter((c) => c[1] && c[1].endsWith(':' + hex) && c[3] === '0A');
    ok(rows.length === 1 && rows[0][1] === `0100007F:${hex}`, `listening socket is 127.0.0.1:${PORT} only (${rows.map((c) => c[1]).join(', ')})`);
  } else skip('/proc/net/tcp not available for the socket table check');
  const extIp = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal);
  if (extIp) { const e = await raw('/health', { address: extIp.address }); ok(e.status === 0, `not reachable on ${extIp.address} (${e.error || e.status})`); }
  else skip('no non-loopback interface to probe');

  // 4. No file exposure, read-only
  const secret = fs.readFileSync(path.join(DIR, 'update-state.js'), 'utf8').slice(0, 60);
  for (const p of ['/../update-state.js', '/..%2fupdate-state.js', '/%2e%2e/%2e%2e/CLAUDE.md', '/dashboard.js/../update-state.js', '//etc/passwd', '/etc/passwd',
    '/C:/Windows/win.ini', '/C:%5CWindows%5Cwin.ini', '/state.json', '/server.json', '/.env', '/README.md', '/update-state.js', '/hook-handler.js', '/dashboard.html']) {
    const res = await raw(p);
    ok(res.status === 404 && !res.body.includes(secret) && !res.body.includes('root:'), `GET ${p} -> ${res.status}`);
  }
  ok((await raw('/state', { method: 'POST' })).status === 405, 'POST /state -> 405 (read-only)');
  ok((await raw('/', { host: 'evil.example:80' })).status === 421, 'foreign Host header rejected (DNS-rebinding guard)');
  const st = await raw('/state');
  ok(st.status === 200 && !st.body.includes('transcript') && !st.body.includes('/proj'), '/state carries no transcript paths or cwd');

  // 5. Simulated lifecycle in a real browser: live refresh without reload
  let pw = null;
  for (const req of [createRequire(import.meta.url), createRequire(path.join(process.cwd(), 'x.js'))]) { try { pw = req('playwright'); break; } catch { /* next */ } }
  let browser = null; let page = null;
  if (pw) {
    try { browser = await pw.chromium.launch({ headless: true }); } catch (e) { skip('chromium not launchable: ' + e.message.split('\n')[0]); }
  } else skip('playwright not installed: browser checks skipped');
  const seen = async (text, timeout = 4000) => { try { await page.getByText(text, { exact: false }).first().waitFor({ timeout }); return true; } catch { return false; } };
  if (browser) {
    page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.evaluate(() => { window.__noReload = 1; });
    ok(await seen('Live'), 'page connected (SSE)');
    ok(await seen('ESTIMATE'), 'ESTIMATE warning is visible');
    ok(await seen('No subagents are active'), '"No subagents are active" shown when none are');
    const h = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
    ok(h.clients >= 1, 'server counts the open tab (so later sessions do not open another)');
    await hook(base(B, 'SessionStart', { source: 'resume' }));
    ok(opens() === 1, 'session start with a tab already connected does not open another tab');
  }

  await hook(base(A, 'UserPromptSubmit', { prompt: 'Fix the archer arrow arc\nsecond line' }));
  await hook(base(A, 'TaskCreated', { task_id: 'task-1', task_subject: 'Fix archer arrow arc', task_description: 'Arrows fall short' }));
  r = cli('milestone', 'Fix archer arrow arc', 'implementing', '45', '--session', A);
  ok(r.status === 0, 'milestone CLI accepted (implementing 45)');
  await hook(base(A, 'PreToolUse', { tool_name: 'Agent', tool_use_id: 'toolu_1', tool_input: { description: 'Inspect projectile code', prompt: '...', subagent_type: 'Explore' } }));
  await hook(base(A, 'SubagentStart', { agent_id: 'agent-x1', agent_type: 'Explore' }));
  await hook(base(A, 'PostToolUse', { agent_id: 'x1', agent_type: 'Explore', tool_name: 'Read', tool_input: { file_path: '/proj/js/arrow.js' }, tool_response: {}, tool_use_id: 't2' }));
  let s = state().sessions[A];
  ok(s.agents.x1 && s.agents.x1.status === 'active' && s.agents.x1.task === 'Inspect projectile code', 'SubagentStart adds the agent as active with the task from the Agent call');
  ok(s.agents.x1.lastAction === 'Read: arrow.js', 'tool activity updates last action only (file name, no contents)');
  ok(s.tasks['task-1'].pct === 45 && s.tasks['task-1'].status === 'open', 'tool activity does not change task progress');
  if (page) {
    ok(await seen('Inspect projectile code'), 'agent card appeared live');
    ok(await seen('45%'), 'task estimate bar appeared live');
  }

  // 6. Agent finish != task complete
  await hook(base(A, 'SubagentStop', { agent_id: 'x1', agent_type: 'Explore', stop_hook_active: false, agent_transcript_path: '/t/a.jsonl', last_assistant_message: 'Found it.', background_tasks: [], session_crons: [] }));
  await hook(base(A, 'PostToolUse', { tool_name: 'Agent', tool_use_id: 'toolu_1', tool_input: { description: 'Inspect projectile code', subagent_type: 'Explore' }, tool_response: { status: 'completed', agentId: 'x1', content: [] } }));
  s = state().sessions[A];
  ok(s.agents.x1.status === 'finished', 'SubagentStop -> agent "finished, awaiting lead review"');
  ok(s.tasks['task-1'].status === 'open' && s.tasks['task-1'].pct === 45, 'agent stop did NOT complete the task or raise its %');
  if (page) {
    ok(await seen('awaiting lead review'), 'finished agent moved to the finished section live');
    ok(!(await seen('Task completed', 800)), 'no "Task completed" shown after only the agent stopped');
  }
  cli('milestone', 'Fix archer arrow arc', 'blocked', '--session', A, '--note', 'Needs art decision');
  if (page) ok(await seen('Needs art decision'), 'blocked task shown in the blocked/waiting section');
  await hook(base(A, 'TaskCompleted', { task_id: 'task-1', task_subject: 'Fix archer arrow arc' }));
  ok(state().sessions[A].tasks['task-1'].status === 'completed' && state().sessions[A].tasks['task-1'].pct === 100, 'TaskCompleted marks the task complete (100%)');
  if (page) ok(await seen('Task completed'), 'task completion shown live');

  // 7. "No recent update" for a silent active agent
  await hook(base(B, 'SubagentStart', { agent_id: 'quiet1', agent_type: 'Plan' }));
  process.env.STUDIO_DASHBOARD_STATE_DIR = TMP;
  const { mutate } = createRequire(import.meta.url)(path.join(DIR, 'update-state.js'));
  mutate((st2) => { const a = st2.sessions[B].agents.quiet1; a.startedAt = a.lastActivityAt = a.lastEventAt = Date.now() - 9 * 60e3; });
  if (page) ok(await seen('No recent update'), '"No recent update" shown after the threshold');
  if (page) ok(await page.evaluate(() => window.__noReload === 1), 'all of the above refreshed without a page reload');

  // 8. Robustness: concurrent sessions, missing fields, garbage
  const burst = [];
  for (let i = 0; i < 30; i++) burst.push(hook(base(i % 2 ? A : B, 'PostToolUse', { agent_id: `burst${i}`, agent_type: 'general-purpose', tool_name: 'Grep', tool_input: {} })));
  const codes = await Promise.all(burst);
  s = state();
  const n = Object.values(s.sessions).reduce((k, x) => k + Object.keys(x.agents).filter((id) => id.startsWith('burst')).length, 0);
  ok(codes.every((c) => c.code === 0) && n === 30, `30 concurrent hook writes from 2 sessions all recorded (${n}/30), state valid`);
  ok(s.sessions[A].tasks['task-1'].status === 'completed', "concurrent writes did not corrupt the first session's state");
  for (const bad of ['', 'not json', '{}', '[]', JSON.stringify({ hook_event_name: 'SubagentStop' }), JSON.stringify(base(A, 'SubagentStop', {})), JSON.stringify(base(A, 'SomeFutureEvent', { x: 1 }))]) {
    const res = await hook(bad);
    ok(res.code === 0 && res.out === '', `malformed/partial payload ${JSON.stringify(bad).slice(0, 50)} -> exit 0, silent`);
  }
  ok(!!state().sessions[A], 'state still valid after malformed payloads');
  const internal = await hook(base(A, 'SubagentStop', { agent_id: 'internal9', agent_type: '' }));
  ok(internal.code === 0 && !state().sessions[A].agents.internal9, "Claude Code's internal helper agents (empty agent_type) are not shown");
  const disabled = spawnSync(process.execPath, [path.join(DIR, 'hook-handler.js')], { env: { ...ENV, STUDIO_DASHBOARD_DISABLE: '1' }, input: JSON.stringify(base('sess-off', 'SessionStart')), timeout: 3000 });
  ok(disabled.status === 0 && !state().sessions['sess-off'], 'STUDIO_DASHBOARD_DISABLE=1 turns the handler off');
  ok(cli('milestone', 'X', 'complete', '--session', A).stdout.includes('100%') && cli('milestone', 'Y', 'implementing', '99', '--session', A).stdout.includes('70%'),
    'milestone % is clamped to the phase band; only "complete" reaches 100%');

  // 9. Session end preserves the final state
  await hook(base(B, 'SessionEnd', { reason: 'prompt_input_exit' }));
  ok(state().sessions[B].status === 'ended' && state().sessions[B].agents.quiet1.status === 'stopped', 'SessionEnd marks the session ended and keeps its record');

  if (browser) await browser.close();

  // 10. stop.js never kills a PID it cannot prove is the dashboard
  const decoy = spawn(process.execPath, ['-e', 'setTimeout(()=>{},60000)'], { stdio: 'ignore' });
  const real = readJson('server.json');
  fs.writeFileSync(path.join(TMP, 'server.json'), JSON.stringify({ ...real, pid: decoy.pid, port: PORT + 1, instance: 'fake' }));
  spawnSync(process.execPath, [path.join(DIR, 'stop.js')], { env: ENV, encoding: 'utf8' });
  ok(alive(decoy.pid), 'stop.js refused to kill an unverified PID');
  decoy.kill();
  fs.writeFileSync(path.join(TMP, 'server.json'), JSON.stringify(real));

  // 11. Clean stop
  const stop = spawnSync(process.execPath, [path.join(DIR, 'stop.js')], { env: ENV, encoding: 'utf8' });
  await sleep(200);
  ok(/stopped/.test(stop.stdout) && !alive(real.pid), `stop.js stopped exactly PID ${real.pid}`);
  ok(!fs.existsSync(path.join(TMP, 'server.json')) && (await raw('/health')).status === 0, 'port closed and server.json removed');
}

function cleanupTmp() { // remove only what this test created
  const s = readJson('server.json'); if (s && alive(s.pid)) { try { process.kill(s.pid); } catch { /* ignore */ } }
  for (const f of fs.readdirSync(TMP)) {
    const p = path.join(TMP, f);
    try { fs.statSync(p).isDirectory() ? fs.rmdirSync(p) : fs.unlinkSync(p); } catch { /* ignore */ }
  }
  try { fs.rmdirSync(TMP); } catch { /* ignore */ }
}

main().catch((e) => { console.log('FAIL  test crashed: ' + (e && e.stack)); failures++; })
  .finally(() => { cleanupTmp(); console.log(`\n${failures ? failures + ' FAILED' : 'ALL PASSED'}${skipped ? ` (${skipped} skipped)` : ''}`); process.exit(failures ? 1 : 0); });
