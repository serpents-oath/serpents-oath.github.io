# 05 - Changelog and rollback

## Files (branch `kb46`, from master `bd5ee7d`)
| file | change |
|---|---|
| `js/knockback.js` | **new**: pure rules (bodies, ranks, `refHit`, `configFor`, `decide`, deterministic `roll01`), the switch `KB.on` |
| `js/entities.js` | import + 3 constants (`KB_BUSY`, `KB_RECOVER`, `KB_DUST`, `KB_REDUCED`); in `Enemy.damage` the two old shove lines are wrapped (`if (!K) { old lines } else this.kbApply(...)`); new methods `kbConfig`, `kbBusy`, `kbHit`, `kbApply`, `kbFx` |
| `js/hitfx.js` | new method `scuff` (soft dust sprites at the feet, no cubes); nothing else |
| `js/prefs.js` | `monsterKnockback: true` default (+ header comment) |
| `js/online/bestiary.js` | one field per row type: `kbH` (the body's own height; the row's `height` grows with level) |
| `tests/knockback.mjs`, `docs/knockback/*`, `Documentation/CHANGE_LEDGER.md` | new / entry |

`git diff bd5ee7d..kb46 -- js` is the whole code change (about 120 lines outside the new module). Authority, skills, bosses, damage, EXP, drops, saves, server: not touched.

## Kill switch (default ON)
- One page: add `?kb=0` to the URL (`?kb=1` forces on). Off, `Enemy.damage` runs the **old lines exactly** (every hit shoves, bosses a little): tested (`?kb=0` shoves a 1-point hit).
- Persistent: pref `monsterKnockback` (`so_prefs` in the browser; `setPref('monsterKnockback', false)` in the console, `__g` pages); there is no settings button yet.
- Rollback of the feature = flip the pref default in `prefs.js` to `false`; full removal = revert the commit (everything is additive except the wrapped lines).

## Existing behaviour changed (rule zero)
1. A hit under the monster's threshold no longer shoves or hops it (master: every hit slid it ~1.3 m, heavy ~2.1 m). Bodies, thresholds: 02.
2. Bosses and giants are no longer shoved (master: boss.js moved them ~.4 m) and keep the flash.
3. Stationary monsters (turrets) and flyers are never translated; a hit while a monster is in a move (feat, ability, stun, spawn, rush / leap / charge) no longer pushes it.
4. A qualifying slide gives a short recovery (the existing `stagger` state, .2-.28 s) to a free chasing / attacking monster that is not `noStagger`.
5. A skill's later lines and ticks (`knock: 0`) are tested on their own (they may slide if they alone reach the threshold, once per immunity window).
Everything else (damage numbers, hit sounds, shake, stagger/stun rules, the 30 percent flinch layer, death, EXP, drops, aggro) is untouched.
