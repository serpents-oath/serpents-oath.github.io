---
name: documentation-update
description: Update only the Serpent's Oath documentation affected by a change (module header comments, DESIGN/ENGINE/PROGRESSION, server/README, docs/, Documentation/ roadmap and decision log). Use at the end of a feature, fix or decision, not as a general rewrite.
argument-hint: "[change or commit range]"
---

# Documentation update: $ARGUMENTS

## Find what is affected
`git diff --stat <base>...HEAD` (or the given range). For each changed area, the docs that describe it:
| Changed | Doc to check |
|---|---|
| a module's behavior | its header comment at the top of `js/<file>.js` (the house style is a "what / why / who asked" header) |
| art, camera, units, file ownership | `DESIGN.md` |
| engine, render pipeline, world | `ENGINE.md` |
| exp, levels, stats, pacing | `PROGRESSION.md` |
| online schema, RLS, setup steps | `server/README.md` and the migration's own header |
| launcher, release flow | `docs/launcher-architecture.md`, the `launcher/build/make-release.sh` header |
| anti-cheat | `hercules/README.md` |
| a decision, priority or roadmap change | the decision log or roadmap in `Documentation/` |
| a skill, agent or tool workflow | `Documentation/AI_SKILLS_CATALOG.md` and the skill's own `SKILL.md` |

## Rules
- Edit only the sections the change made wrong or incomplete. Do not restyle or reorganize, and do not add new doc files unless asked.
- Keep the facts exact: file paths, function names, commands, numbers. Remove statements that are no longer true instead of adding caveats.
- Docs in the repo are in English. Guides for the client (`START-HERE.md`, setup steps) are in Hebrew.
- Do not edit a file another agent owns in a parallel task. Note the needed change in your report instead.

## Output
The list of the docs you updated (one line each, what changed), and any doc you found stale but left alone.
