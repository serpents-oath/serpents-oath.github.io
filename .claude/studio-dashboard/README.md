# Studio Dashboard

A small local web page that shows what the Claude Code studio is doing: the lead session, every active
subagent, blocked/waiting work, recent completions, and illustrative (ESTIMATE) progress bars.
Charter section 18. Node.js built-in modules only, no npm packages, no cloud services.

## Use it

| What | Command |
| :- | :- |
| Opens automatically | When a Claude Code session starts in this project (`SessionStart` hook). Opens one browser tab, only if none is connected. |
| Open by hand | `node .claude/studio-dashboard/open.js` (`--new-tab` to force another tab, `--no-open` to only print the URL) |
| Stop | `node .claude/studio-dashboard/stop.js` (stops only the PID the server recorded, after `/health` proves it is this dashboard) |
| Lead milestone | `node .claude/studio-dashboard/update-state.js milestone "<task>" <phase> [pct\|-] [--note "..."] [--agent <id\|name\|type>]` |
| Mark blocked | `node .claude/studio-dashboard/update-state.js block "<task>" "<reason>"` |
| Text summary | `node .claude/studio-dashboard/update-state.js status` |
| Self-test | `node .claude/studio-dashboard/test.mjs` (isolated temp state + port; browser checks need Playwright, skipped otherwise) |

URL: `http://127.0.0.1:47821/` (next free port up to 47830 if taken; the real one is in `server.json`).
The server exits by itself after 30 minutes with no live session and no open tab.

## Milestone model (charter 18.5)

Percentages are **illustrative phase estimates**, set only when the lead reports a milestone. They never grow with
time, tool calls or tokens, and there are no ETAs. A `pct` outside the phase band is clamped into it; `-` shows the
phase with no percentage.

| Phase | Band | Phase | Band |
| :- | :- | :- | :- |
| `queued` | 0-10 | `testing` | 70-85 |
| `investigating` | 10-20 | `reviewing` | 85-95 |
| `planning` | 20-30 | `complete` | 100 (only way to reach 100, besides a real `TaskCompleted`) |
| `implementing` | 30-70 | `waiting` / `blocked` | keeps the last %, listed under Blocked / waiting |

Tiny tasks need no milestones: the dashboard then shows status only, not a bar.

## Which Claude Code features are used (checked against code.claude.com/docs, Nov 2026, CLI 2.1.318)

All hooks run one command: `node "$CLAUDE_PROJECT_DIR/.claude/studio-dashboard/hook-handler.js"`, guarded by
`command -v node` and ending in `exit 0`, so a missing Node or any error is silent and never blocks Claude.
All are `async: true` (Claude never waits for them) except `SessionEnd` (synchronous, 3 s timeout, so it is not cut off at exit).

| Hook event | Dashboard effect |
| :- | :- |
| `SessionStart` | create/resume the session card; start the server (detached) and open the browser once |
| `UserPromptSubmit` | lead = Working; first line of the request shown |
| `PreToolUse` (matcher `Agent\|Task`) | remembers the task description + agent type of the agent being launched |
| `SubagentStart` | agent added as Active (keyed by the real `agent_id`); task attached only if unambiguous |
| `PostToolUse` (all tools) | "last action" for the lead or the agent (`agent_id`); tool name + file name / description only. Never changes progress. On `Agent` it confirms the agent's task via `tool_response.agentId` |
| `PostToolUseFailure` (`Agent\|Task`) | agent shown as "Stopped with an error" |
| `SubagentStop` | agent = **Finished, awaiting lead review**; never marks the task complete, never 100% |
| `TaskCreated` / `TaskCompleted` | real tasks from the task list; only `TaskCompleted` (or a lead `complete` milestone) completes a task |
| `Notification` (permission / input / idle types) | lead = Waiting for you / Idle |
| `Stop` / `StopFailure` | lead = turn finished (Idle) / Blocked by an API error |
| `SessionEnd` | session = Ended; its record stays in "Ended sessions" (pruned after 3 days) |

Also used: `statusLine` (one line: lead status, agent counts, dashboard URL; CLI only). Considered but not used:
`subagentStatusLine` (the native agent panel already shows name, description and token count per subagent, and the
command would spawn Node on every refresh tick), `TeammateIdle` (agent teams are not enabled in this project).

Known limits of the events: `SubagentStart` carries no task text, so the task comes from the `Agent` tool call. When
several agents of the same type launch at once, the card says the task is not reported until `PostToolUse` links it.
Claude Code's internal helper agents (empty `agent_type`) are ignored.

## Files

`dashboard-server.js` (HTTP server), `dashboard.html/.css/.js` (UI), `update-state.js` (state store + CLI),
`hook-handler.js`, `launcher.js` (single-instance start + browser open), `open.js`, `stop.js`, `statusline.js`, `test.mjs`.
Runtime files, all git-ignored: `state.json`, `server.json`, `browser-open.json`, lock directories.

## Security

- Listens on `127.0.0.1` only. Rejects any `Host` header other than `127.0.0.1:<port>` / `localhost:<port>`.
- GET/HEAD only. Routes are matched exactly (`/`, `/dashboard.css`, `/dashboard.js`, `/favicon.svg`, `/state`, `/events`, `/health`);
  the 3 UI files are loaded into memory at start, so no request path ever reaches the filesystem. No exec or write endpoints.
- State holds only summaries (agent type, task description, tool name + file name, first line of the request). No
  transcripts, file contents, command lines, environment variables or model reasoning.
- Strict CSP, `nosniff`, `no-store`, no CORS.

## Settings and environment

| Variable | Effect |
| :- | :- |
| `STUDIO_DASHBOARD_DISABLE=1` | hook handler does nothing |
| `STUDIO_DASHBOARD_NO_OPEN=1` | never open a browser |
| `STUDIO_DASHBOARD_PORT` | first port to try (default 47821) |
| `STUDIO_DASHBOARD_STATE_DIR` | keep state elsewhere (for example outside OneDrive) |
| `STUDIO_DASHBOARD_IDLE_EXIT_MIN` | idle minutes before the server exits (default 30) |

## Windows notes (not verifiable from the Linux build machine)

- Claude Code on Windows runs hook commands with Git Bash. If `node` is not on the PATH that Git Bash sees, every hook
  silently does nothing and the dashboard never starts: check with `node --version` in Git Bash, or install Node.js LTS.
- Without Git Bash, Claude Code falls back to PowerShell, where the Bash guard does not parse. Then each hook shows a
  non-blocking "hook error" notice. All dashboard hooks are async, so none of them can block a tool call either way.
- The project path contains Hebrew and sits in OneDrive. Node handles the path; OneDrive may sync `state.json` often.
  Writes retry when OneDrive briefly locks the file; set `STUDIO_DASHBOARD_STATE_DIR` to a non-synced folder if that is a problem.
- The browser is opened with `cmd /c start "" "<url>"`; the server runs detached with `windowsHide`. Whether Claude Code
  keeps a detached child alive after the hook process exits on Windows has not been tested. If the page does not open, run `open.js`.
- The Claude desktop app shows no `statusLine`; the dashboard page works the same there.

## Troubleshooting

Nothing opens: run `node .claude/studio-dashboard/open.js` and read its message. No cards update: check that the
hooks are listed in `/hooks` and that the folder is trusted. Wrong or stuck data: `stop.js`, then delete `state.json`
(it only holds dashboard state).
