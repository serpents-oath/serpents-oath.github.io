# 00 - Existing system audit (phase A, read-only findings)

Verified against master `bd5ee7d`. Spec: `skillrefs/SerpentsOath_MapleStyle_Knockback_System.md`. Line numbers are master's.

## The damage funnel
- **Every hit from her side onto a monster ends in `Enemy.damage(amount, from, o)`** (`js/entities.js` ~1576): basic swings (`main.js hitEnemy`), skill blows
  and their lines (`main.js hitLines`, `skillcore.js` 217), projectiles, allies and spirits, procs. `Boss`, `Knight`, `UnderFoe`, `IsleFoe`, the roaming `Giant`
  and `Heifer` are `Enemy` subclasses and reach it through `super.damage` (boss.js 486, knights.js 282). Damage is resolved inside it, in this order:
  ward / hidden / mimic block -> player-vs-monster level gate (`g.mdb.levelGate`) -> leader hide x.9 -> shell / shield wall / marked / guard -> `Math.round` ->
  `this.hp -= amount`. **The "resolved hit" is the `amount` after the guard and before `hp -=`** (post-mitigation); nothing about damage, EXP or drops changes.
- DOT never goes through the hit path: `Enemy.addDot` + the `dots` loop in `update` (entities.js ~1197) subtract HP directly; a skill's burn/poison tick calls
  `e.damage(amt, pos, {skill, knock: 0, dot})` (skillcore.js 254) and `damage` already treats `o.dot` as quiet (no flinch, no stagger).

## What already existed (the "knockback" of master)
| mechanism | where | behaviour on master |
|---|---|---|
| **shove** | entities.js 1645 (`this.knock`), applied 400 / 1210 (`moveBy(knock*dt)`, decays `.003^dt`) | **every** non-DOT, non-later-line hit sets a start speed of 7.5 (heavy blow 12) x1, x.25 on `T.heavy`, x0 on a turret, x `o.knock`. Slide = v / 5.81 = **~1.3 m per plain hit, ~2.1 m per heavy hit**, regardless of damage |
| boss shove | boss.js 643 | `knock` applied at x.3 speed (~.4 m); knights.js 282/349 zero it; giants shrug it |
| hop + flinch | entities.js 1646 | vy 3.2 / 5 hop and `flinch` .22 / .32 on every hit (not `T.heavy`, hop not on a later line) |
| stagger | entities.js 1653-1656 | heavy blow or `o.stagger`: state `stagger` .45 s (not `noStagger`, not under a feat / ability; a leader shrugs half); a non-heavy blow breaks a wind-up / aim for .3 s |
| stun (CC) | entities.js 1658 | `o.stun` -> `stunT` |
| hit-reaction layer | hitreact.js | a hit over 30 percent of max HP (70 percent of the time) plays a body-plan recoil (visual only; bosses and `noStagger` flinch, are never interrupted); picks the "knock" cry via the `knockBlow` argument |
| hit effects | hitfx.js, fx2d.js | contact burst at the blade, `hitFx.dust`, skill 2D star; bounded by `fxCount` / `fxLow` |
| `Player.knock` | entities.js 667 | her own shove from monster blows; separate, untouched |

Collision safety already exists: `Enemy.moveBy` -> `Actor.moveBy` (`World.step` / `walkable`, `resolve`) + realm rim checks; `keepOut` undoes an outside move into a wall.

## Online (BETA ONLINE)
- `online/authority.js`: a named monster is run by exactly one page (`N.own`). A hit on a **copy** (`hurt`, 338) runs `Enemy.damage` locally (numbers, flinch) and
  sends `[id, raw, flags, from.x, from.z, knock, stun, stagger]` in the existing `out.d` damage batch; the runner applies it with `takeDamage` -> the original
  `Enemy.damage` (`noLevel`, `knock`, `mline/tick2` for a skill's lines). Positions travel in the existing monster state batch (`puppet()` interpolates).
  **So the runner's `Enemy.damage` is the single decision point and the slide reaches other pages by the existing monster sync: no new message type.**
- No hit or knockback is written to Supabase; monster state is memory only. Nothing in `server/` is touched.
- Bestiary rows (`online/bestiary.js register`) are `ETYPES` rows with a fixed level; their body fields (`heavy`, `flying`, `turret`, `height`) decide the new
  archetype. Their `height` grows with level (x.85-1.65), so one field was added: `kbH`, the body's own height.

## Skill inventory (no category was changed)
- `o.knock` is a multiplier on the old shove: weapon combo steps 0.7-1.7 (entities.js 163-197), skills `knock ?? .3` (skillcore.js 217), later lines of a
  multi-hit skill and second ticks `knock: 0, stun: 0, stagger: 0` (main.js 418, 440), DOT `knock: 0`. `o.stun` / `o.stagger` feed the stun / stagger paths above and are left
  exactly as they are.
- Mapping used: `knock: 0` on a first hit = NO_KNOCKBACK (flash only); a later line is tested on its own like any other hit (spec: multi-hit tests each
  hit; the old `knock: 0` there only meant "one shove per skill"); `knock` > 0 scales the slide (clamped x.6-x1.4); `o.push` (metres) is a new explicit FORCED_PUSH that no skill sets yet.

## Conflicts and decisions
1. The spec's "threshold" **replaces** the old "every hit shoves ~1.3 m" rule. That is an intended behaviour change (Roy asked); the old lines stay in the code and run exactly with the switch off.
2. Bosses used to be shoved (boss.js x.3): now immune to displacement, keep the flash. Listed in the ledger.
3. A hit during a charge / leap / spawn / ability or stun no longer pushes the monster (it would break the move); it becomes a hitHeavy.
4. Stagger, stun and the hit-reaction layer are left as they are (separate from displacement, as the spec asks).
5. Online copies do not slide on their own; they flash and flinch and then see the runner's slide in the sync (a rare hit on a copy has the usual one-sync-interval delay).
