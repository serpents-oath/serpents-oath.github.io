# Movement V2 changelog
## 2026-11-08 — Stages A, B, C (camera: follow stability only) — branch `move45`
- Audit (`AUDIT.md`) and measured baseline (`BASELINE.json`, `tests/movement_baseline.mjs`).
- `js/movement.js`: flag `movementV2` (`?mv2=`, pref, default on), profiles, exact-for-any-dt velocity law, wrap-safe capped heading.
- `entities.js`: ground velocity through accel/brake/reverse/turn curves; heading through `turnTo`; walls take speed; teleports restart from rest; skill-walk hands its velocity on; stride stays up while braking; cosmetic lean.
- `models.js`: stride speed estimate follows a brake (`gaitK`); body lean hook.
- Movement Lab (`?movementlab=1`), `tests/movement_v2.mjs`, docs. Flight, IK, secondary motion, online reconciliation, camera angle: not touched (see ARCHITECTURE.md).
