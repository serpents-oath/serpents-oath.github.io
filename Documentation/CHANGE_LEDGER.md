# Change ledger

Durable record of intentional changes. One entry per piece of work (newest at the top): date, branch/commit,
what changed, why, verification. Keep entries to a few lines; details belong in commits and system docs.

## 2026-11-04 — Studio setup: project documentation (branch `studio`, base 777e434)
- **Added:** root `CLAUDE.md`; `Documentation/` PROJECT_OVERVIEW, ARCHITECTURE, ROADMAP, BACKLOG, DECISIONS,
  KNOWN_ISSUES, RELEASE_NOTES, CHANGE_LEDGER, CONTINUATION_HANDOFF.
- **Why:** client's Studio Charter §3.1, §4.2, §8, §20.6 (small always-loaded context, evidence-based system map,
  one source of truth, continuation handoff).
- **Not changed:** no game, server, launcher or test code. Existing docs (`ENGINE.md`, `DESIGN.md`, `PROGRESSION.md`,
  `server/README.md`, `docs/*.md`, `hercules/README.md`) kept and linked. `.claude/` and
  `Documentation/AI_SKILLS_CATALOG.md` are owned by other setup agents.
- **Verification:** docs only; facts checked against the repository and the v37 handoff (`START-HERE.md`). No tests run.
