# Change ledger

Durable record of intentional changes. One entry per piece of work (newest at the top): date, branch/commit,
what changed, why, verification. Keep entries to a few lines; details belong in commits and system docs.

## 2026-11-05 — Skill rules: one skill under 10, no attack cooldowns (branch `skills-cd`, base 04db653)
- **Changed:** new `js/skillrules.js` (classes, rules); weapons.js / skillcat.js raise every pre-10 skill but Charge to 10
  (owned ones locked until then); attack skills cooldown 0 and damage x0.8, moves cooldown 0, buffs/heals/summons/ultimates
  unchanged; one shared gate of one basic blow per cast (scales with attack speed) plus a skill's own animation; skill blows
  give no mana back; online: Piercing Arrow -> Ricochet Arrow, no shared (non-job) skills (locked 'general', not sold).
- **Why:** Roy 05.11 (four requests and two clarifications). PROGRESSION.md "Skill rules".
- **Verification:** `tests/skills_cd.mjs` (new) and the related job / tree / quest tests against master (see the commit).

## 2026-11-04 — GPU/CPU pass (branch `gpu-pass`, base 350f126)
- **Changed:** `seethru.js` no longer raycasts the far land or anything with a world radius ≥1000, and its candidate
  rebuild walks the scene without a closure (skips inside rigs). New `fxbatch.js`: particles drawn as one instanced
  mesh (`?nofxinst` = old path). New `shadowmerge.js`: still (frozen) casters of a town/site merged per 48 m cell
  for the shadow pass only (`?noshadowmerge` = off).
- **Why:** client's `gpu-brief.md`. Audit: see-through raycasts against the 80k-triangle far land were 54–66% of the
  busy main thread; particles cost one draw each; static props cost one shadow draw each.
- **Verification:** A/B interleaved on SwiftShader (CPU ms only): loop median quiet 251→17, town 143→49, 120 mobs
  230→53–106, particles 104→44 ms; fx scene draws 701→~275; Elaia shadow merge 303→262 draws. Frame pixel checks
  identical (Elaia: 1 pixel of 518k). Tests freeze, see_through, seraph_draws, mob_marks, mouse_aim, hitfx,
  hitreact, perfhud, online_looks, online_mobs_r36, remote_vfx pass; map_marks 23/1 is a fixed-wait timing flake
  under load (passes with longer waits). GPU ms not measured: needs the client's F3.

## 2026-11-04 — Studio setup: project documentation (branch `studio`, base 777e434)
- **Added:** root `CLAUDE.md`; `Documentation/` PROJECT_OVERVIEW, ARCHITECTURE, ROADMAP, BACKLOG, DECISIONS,
  KNOWN_ISSUES, RELEASE_NOTES, CHANGE_LEDGER, CONTINUATION_HANDOFF.
- **Why:** client's Studio Charter §3.1, §4.2, §8, §20.6 (small always-loaded context, evidence-based system map,
  one source of truth, continuation handoff).
- **Not changed:** no game, server, launcher or test code. Existing docs (`ENGINE.md`, `DESIGN.md`, `PROGRESSION.md`,
  `server/README.md`, `docs/*.md`, `hercules/README.md`) kept and linked. `.claude/` and
  `Documentation/AI_SKILLS_CATALOG.md` are owned by other setup agents.
- **Verification:** docs only; facts checked against the repository and the v37 handoff (`START-HERE.md`). No tests run.
- 2026-11-04 — NPC overlap fix (branch npc-overlap): shopkeepers, temple keepers, crowd figures and wandering townsfolk keep apart; Chiron/Guild Master/Banker reserve separate square spots online; click/[E] picks the person under the cursor. Test: `tests/npc_overlap.mjs` (0 overlaps in 37 campaign + 42 online places).
