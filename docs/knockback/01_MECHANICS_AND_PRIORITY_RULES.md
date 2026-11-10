# 01 - Mechanics and priority rules

Implemented in `js/knockback.js` (pure `decide`) and `Enemy.kbHit / kbApply / kbFx` (entities.js). On by default; `?kb=0` or the pref `monsterKnockback` = off (see 05).

## Distinct reactions
| reaction | when | what happens |
|---|---|---|
| **hitLight** | resolved hit below the threshold (or a skill with `knock: 0`) | the existing white flash, animators' flinch (.22 / .32), sound and numbers. **No slide, no hop** |
| **nudge** (swing73, Roy 10.11) | a plain (basic) blow below the threshold on a body free to move (not a skill, a tick, a killing blow, a boss / flyer / turret, a copy online, a busy body) | a short slide `NUDGE.dist` (small .5 / humanoid .38 / heavy .16 m, x the rank's distK, x the blow's knock .6-1.4), a .14 s stagger only out of a chase, the flinch; no hop, no immunity window |
| **hitHeavy** | qualified, but it must not move: resisted, inside its immunity window, busy in a move / stun / spawn, stationary, flying, an online copy | flash + flinch .32; no translation (flyers keep their air recoil from hitreact.js) |
| **knockback** | qualified and free to move | slide 0.55-1.6 m (swing73; was 0.4-1.2) away from the blow through `Enemy.moveBy` (the world's own ground / blocked / realm checks; a wall shortens it), hop, dust puff at the feet, a short recovery (see below) |
| **bossPoise** | any qualifying hit on a boss / giant | longer white blink (.14 s); never displaced, never interrupted |
| **push** | `o.push` (metres), an explicit skill push | its own path: ignores the threshold, respects boss / stationary / flyer / busy / window, clamped to 2 m. No skill sets it today |
| stun, stagger | unchanged | the existing CC / stagger code, `o.stun` / `o.stagger` / heavy blow, not touched |

## Decision order (`decide`, spec section 4)
1. amount not finite or <= 0 -> `none`.  2. DOT tick -> `none` (DOT never knocks back).  3. this hit kills it -> `none` (death animation wins).
4. not forced: skill said `knock: 0` -> hitLight; below threshold -> hitLight (**`resolved >= threshold` qualifies; one hit only, hits are never summed**).
5. boss -> poise.  6. archetype cannot move (stationary / flyer) -> hitHeavy.  7. busy (a feat, an ability, `stunT`, hidden, spawning, rush / leap / charge states) -> hitHeavy.
8. inside the immunity window (`nextOk`) -> hitHeavy.  9. resistance roll (deterministic hash of name + hit count) -> hitHeavy.
10. accept: window = now + gap, slide distance = body distance x rank x the skill's `knock` scale (clamped .6-1.4), result 0.55-1.6 m (swing73; was 0.4-1.2).

Multi-hit skills: every line / tick is its own `Enemy.damage` call and is tested on its own (350 / 1100 / 300 -> only the middle one). The window then stops a second slide at once.

## After the slide: recovery, AI
- Speed `v = dist x 5.81` into the existing `this.knock` vector (it decays `.003^dt`, so the slide covers exactly `dist` in the open, ~.4 s).
- A free monster in `chase / windup / aim / attack / leapWind / rushWind` goes to the existing `stagger` state for the body's recovery (.20-.28 s), then back to `chase`
  (not for `noStagger` bodies, not under a feat or ability). Target, aggro, threat, cooldowns (`cd`, ability `cd`) and buffs are untouched; attacks resume (tested).
- Anti stun-lock: after an accepted slide the body's window (.6-1.1 s, x1.6 elite, x2.2 leader) turns further qualifying hits into hitHeavy; resistance adds more (elite .30, leader .55, heavy .20).
- No state outlives death, despawn or teleport: only a velocity vector and `_kb {nextOk, n}` live on the monster (reset with it).

## Cost / VFX
Dust: `fxCount(5)` particles (halved on the low tier), none for `prefers-reduced-motion`, at most 6 bursts per 0.1 s (a mass AoE). No new textures, shaders or sprites; the
2D skill star and the hit-reaction layer are the existing ones. Counters: `KB.stats` (checked / by fx / by reason) for the dev console.
