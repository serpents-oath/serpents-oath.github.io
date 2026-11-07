# 11 UI/UX/accessibility - SAFE ROADMAP

Module verdict: ISSUES FOUND (no urgent ones; gaps are missing options, not breakage). All batches are PROPOSALS needing Roy's approval. Nothing was applied. Constraints: Greek / micro pixel-art look, HUD option 8 default, layout never mirrored by language, tooltip +20% (Roy 28.10) stays.

| Batch | Scope | Rollback | Acceptance |
|---|---|---|---|
| U0 Measure | Run the resolution sweep at 1920x1080, 2560x1440, 3440x1440 (one Chromium) and keep screenshots under /mnt/project-files/serpents-oath/previews/audit/. No code change. | none | Screenshots + clipped-text/contrast report per screen; decides whether U1 is needed |
| U1 UI scale (opt-in) | A `uiScale` pref (default 1.0 = identical to today) applied through one CSS variable / `zoom` on the HTML HUD root; pixel-art canvas untouched. Optionally auto suggestion only, never auto-applied. | revert commit; default 1.0 means no player sees a change before opting in | at default no pixel diff on the 1080p HUD screenshots; at 1.25 and 1.5 no clipping in `tests/readability_kit.js` checks; windows still clamp inside the screen |
| U2 Colour-blind aid | Option adding a shape/pattern or icon cue next to red/green state (unmet need, HP plate low) and a palette swap for the HP plate. Default off. | revert | default off = no visual change; with it on, state is distinguishable in a greyscale screenshot |
| U3 Buff bar fold-in | Show the v2 Buff Bar behind its own flag only after the v2 skills ship; do not touch the current tray. | flag off | tray identical when flag off |
| U4 Focus ring gaps | Add a visible keyboard-focus indicator on temple slots and the inventory book container WITHOUT altering the mouse look (`:focus-visible` only). Needs Roy's OK because 27.10 item 4 chose "no frame". | revert | mouse look unchanged; Tab focus visible |
| U5 Flash safety | Frame-analyse the biggest skill FX for flash frequency (3 per second rule) first; add an optional "reduce flashing" pref only if a case is found. | revert | measured flash rate documented |

Not proposed: changing key defaults, `P` meaning, window manager, tooltip size.
