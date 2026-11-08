# 03 - Network and animation contract

## Authority (BETA ONLINE)
- A named monster is run by one page, its **runner** (`authority.js N.own`). Eligibility, resistance, window, distance and the slide are decided **once, there**, in
  `Enemy.damage` -> `kbHit`. A hit by another player reaches the runner as the existing damage record in the `out.d` batch (`takeDamage`), with the hit's already-resolved
  amount, so the runner tests the same number the hitter saw. The client's word `knock` is only a scale (clamped) on distance; it can neither create a slide nor skip the threshold.
- **No new message type, no new field, no DB write.** The slide is part of the runner's position, which the existing monster state batch (hot 1/6 s near other players,
  `puppet()` interpolation with a 0.2-0.4 s buffer) already carries. Other pages therefore see the monster glide back smoothly and reconcile on the next state; out-of-order
  or duplicate states are handled by the existing buffer, a death by the existing `mk` path (death has priority: a killing blow never slides).
- A **copy** (a page that does not run the monster) never translates it: `kbHit` forces `move: false` there, so the blow flashes and flinches it (hitHeavy / hitLight) and the
  slide arrives from the runner. If the runner changes (takeover), `seed()` starts from the last state; the `_kb` window is not shared (worst case one extra slide).
- Message budget: unchanged (the same damage record, the same state batches). Persistence: none; only memory (`_kb`, `knock`).
- Campaign: the same `Enemy.damage` on the same page; no connection needed.

## Animation / VFX timing
| beat | time |
|---|---|
| white flash (existing) | .09 s (boss poise .14 s) |
| flinch (animators' own value, existing) | .22-.32, decays 1.4/s |
| slide | ~.4 s to rest (exponential), distance 0.4-1.2 m |
| recovery (stagger state) | .20-.28 s |
| hop | the existing .2 m visual hop, only on a real knockback |
| dust | 5 particles (3 low tier), life .5 s |

The monster keeps its facing and its silhouette: the slide is a root translation of the body (not a rig transform), the hit-reaction layer still adds its body-plan recoil on top.
Not implemented (left out): a separate 2D painted streak per knockback and an extra bossPoise material shader (the existing flash + 2D skill star cover them).

## Budgets
Per hit: one `configFor` (cached by level / rank), one `decide`, no allocation beyond the `{fx, why}` result. Dust capped per 0.1 s. Measured in 04.
