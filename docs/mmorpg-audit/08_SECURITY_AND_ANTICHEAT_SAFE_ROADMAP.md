# 08 Security & Anticheat: SAFE ROADMAP

Requires Roy's approval per batch. Security fixes must not block honest players: every enforcement ships in shadow mode first (flag but do not cut/ban), measured, then switched by a config key, with the previous function body kept in git for rollback. Do not disable or weaken anything that exists (RLS, Hercules, flags).

## Do NOT change
RLS and revokes; `search_path = ''` rule; role guard trigger; `admin_unlock` limits; Realtime policies (only tighten with tests); Hercules splash/launch flow; ban rules (loosening needs data first).

## Batch S1: dashboard-only hygiene (no code)
Turn on leaked-password protection (Auth settings); check sign-up rate limit/CAPTCHA and that email confirmation is off intentionally; note the plan/backups (doc 02 P0-A). Rollback: toggle back. Approval: Roy.

## Batch S2: regression tests that lock today's good state (tests only, in `server/supabase/test` or a new `tests/*_sql.mjs`)
Add checks: no table write grants for anon/authenticated; `profiles` grant stays `UPDATE(gender)`; every SECURITY DEFINER function has empty search_path; admin functions not executable by authenticated. No product change. Acceptance: tests pass on a fresh migration run. Rollback: delete test file.

## Batch S3: shadow-mode server limits for saves (ties to doc 07 E2)
Minimum interval between `save_character_world` calls per character (soft), persistent item bucket, unknown-id rejection, all in shadow with log rows first. Acceptance: 14 days of shadow data show zero honest hits; then enforce via `online_config`. Rollback: config key off. Risk: medium, behaviour change for modified clients only if tuned right.

## Batch S4: witness bans need a human (config only)
Set rule for `vacuum` witness kinds from `ban` to `alert` until a GM confirms (`online_config.anticheat.rules`); or require EXP evidence plus a second signal. One UPDATE of a config row; rollback: restore the JSON. Approval: Roy.

## Batch S5: block/ignore/report (feature, schema additive; see doc 09 roadmap S-A)
Needed for harassment control; not security-critical. Do not build guilds/trading extras with it.

## Batch S6: tighter `login_email` and bug report limits
Per-IP/fingerprint dimension instead of a single global cap; keep the equalized timing. Low risk, small migration.

## Batch S7: private penetration pass on a disposable tenant
Run T-S6, T-S7, T-S9..T-S13 with two test accounts. Report privately; no live exploitation. Needs Roy to create the tenant.

## Later (design, not now)
Server-authoritative grants for EXP, drops and sales (the real fix for S-01). Prefer growing from observation (doc 07 E1) rather than a rewrite.
