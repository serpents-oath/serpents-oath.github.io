# Studio Dashboard and Claude Code safety settings

**Dashboard.** A local page at `http://127.0.0.1:47821/` shows the lead session, each active subagent with its task,
blocked/waiting work, recent completions and ESTIMATE progress bars. It opens by itself when a Claude Code session
starts here. Open it with `node .claude/studio-dashboard/open.js`; stop it with `node .claude/studio-dashboard/stop.js`.
Details, the milestone model and the hook-to-dashboard mapping are in `.claude/studio-dashboard/README.md`.

**Lead milestones.** At real transitions, the lead runs
`node .claude/studio-dashboard/update-state.js milestone "<task>" <phase> [pct]`, using the phases
queued, investigating, planning, implementing, testing, reviewing, complete, waiting and blocked.
Percentages are illustrative estimates and come with no ETAs. When an agent finishes, the dashboard shows
"awaiting lead review"; the task itself is complete only when it is marked complete.

**Permissions (`.claude/settings.json`).**
- Allowed without asking: test runs (`node tests/*`, `npm test`), version checks and the dashboard scripts. Claude Code's built-in read-only commands also run without asking.
- Asks first: `rm`, `git push`, discarding changes (`git checkout --`, `git restore`, dropping a stash, `git branch -D`), global installs, killing processes.
- Denied: `git reset --hard`, `git clean`, force pushes, recursive deletes, `robocopy /MIR` and `/PURGE`, `format`, `diskpart`, the registry, `setx`, `Set-ExecutionPolicy`, ACL and firewall tools, and reading `.env`, private keys and credential folders.
- `disableBypassPermissionsMode` blocks `--dangerously-skip-permissions`.

Deny rules match the command text that Claude writes. They are a safety net and not a sandbox.

**Verify.** Run `node .claude/studio-dashboard/test.mjs`.
