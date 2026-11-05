# Skills v2 — implementation plan

## How the work is split

The work is cut into packages that separate agents can take **in parallel without editing the same files**. Each package below names the files it owns. A package may read anything, but it writes only its own files plus the single hook line listed for it.

**Gates.** Every package keeps these green and adds its own test:

- `node tests/skillsv2_catalog.mjs`: the validator, the duplicate audit, and the data files being current. Run `node tools/skillsv2_export.mjs` after any catalog change.
- `PORT=<free> node tests/skillsv2_buffs.mjs`: the flag off gives master's game; the bar and the looks work.

## Done on this branch (package F: the shared foundation)

| File | What |
|---|---|
| `js/skillsv2/catalog/common.js` | Units and rules: ladders, the BEU budget (`RATE`, `REACH_K`), cost and mana, the vocabularies, the class looks, the performance budget |
| `js/skillsv2/catalog/define.js` | The expander: compact rows become full §12 records, and every number that follows a rule is derived |
| `js/skillsv2/catalog/{warrior,rogue,archer,wizard}.js` | The 226 skills, as design rows |
| `js/skillsv2/catalog.js` | Loader: `SKILLS`, `skill(id)`, `fromLegacy`, `jobSkills`, `learnable`, `ultimate(cls, tier, major)`, `spCost`, `spPool`, `validate()` |
| `js/skillsv2/validate.js`, `dupaudit.js` | The rules gate and the duplicate audit |
| `js/skillsv2/flags.js`, `install.js` | The switch, and the one entry point (the hook in `main.js`) |
| `js/skillsv2/buffs.js` | The buff model: old blessings, party blessings, the potion, v2 buffs with stacks, her own debuffs; arrangement and overflow |
| `js/skillsv2/buffbar.js`, `skillsv2.css` | The Buff Bar (brief §10.1) |
| `js/skillsv2/buffvfx.js` | The buff looks (brief §10.2): 12 kinds, pooled, budgets, fades |
| `tools/skillsv2_export.mjs` | Writes `catalog.json` and `inventory.csv` |
| `tests/skillsv2_catalog.mjs`, `tests/skillsv2_buffs.mjs` | The gates |

## Work packages

| Pkg | Title | Owns (writes) | Hook | Depends on | Done when |
|---|---|---|---|---|---|
| **R** | Runtime adapter | `js/skillsv2/runtime.js`, `tests/skillsv2_runtime.mjs` | `install.js` (one line: `installRuntime(g)`) | F | A v2 record casts through `castSkill`: mana from `resource_cost`, the cast gate, `cooldown.seconds`, damage from `beu_per_hit` × `tierK` × job knob × skillBase × 0.8, the hit on `hit_frame_s`, statuses through `synergy.js`, buffs into `g.skillsV2.store` + `bless`. A generic look per `vfx_spec.shape` until the class packs land. |
| **W** | Warrior: 40 skills | `js/skillsv2/class/warrior/*.js` (effects, VFX packs, SFX cues, poses), `tests/skillsv2_warrior.mjs` | `install.js` (one line under `sv2cls`) | R | Every warrior record plays its own animation, VFX and SFX spec; its statuses work; save mapping from `legacy_ids`; per-skill screenshots for Roy |
| **G** | Rogue: 40 skills | `js/skillsv2/class/rogue/*.js`, `tests/skillsv2_rogue.mjs` | `install.js` (one line) | R | As W |
| **A** | Archer: 40 skills | `js/skillsv2/class/archer/*.js`, `tests/skillsv2_archer.mjs` | `install.js` (one line) | R | As W. Every skill is an arrow (Roy 31.10). |
| **Z** | Wizard: 80 skills | `js/skillsv2/class/wizard/*.js`, `tests/skillsv2_wizard.mjs` | `install.js` (one line) | R | As W, plus the ultimate's variant by major path and the basic spells untouched |
| **P** | Poses | `js/skillsv2/poses.js` (registers into `models.js POSES` at runtime; never edits `models.js`) | `install.js` (one line) | — | One pose per `animation_spec.pose` (the `al` language): 5 phases timed on the cast. W, G, A and Z call it; it is split out so two classes never edit one pose file. |
| **T** | Tree | `js/skillsv2/tree.js` (nodes, points, respec), `js/skillsv2/treeview.js` (feeds `ui.skillView` when on), `tests/skillsv2_tree.mjs` | `install.js` (one line) | F | The K window shows the catalog's branches, costs and prerequisites; points per TREE.md §3; the wizard's major path; respec |
| **S** | Server | `server/supabase/migrations/<ts>_skills_v2_points.sql`, regenerated `setup.sql` if the repo does that, `tests/skillsv2_sql.mjs` (local Postgres) | — | — | `v2_skill_learnt` + points spent, `learn_v2_skill` RPC (level, prerequisites, points from a generated cost table), a backfill from `job_skill_learnt` via the legacy map. Never applied to the live DB; Roy applies it. |
| **N** | Network | `js/skillsv2/net.js`, `tests/skillsv2_net.mjs` | `install.js` (one line) | R | The legacy-id rule (MIGRATION.md §4), the remote fallback look, party buff looks via `showOn`, foes' statuses via `showOn(e, …, 'enemy')` |
| **U** | Settings | `js/skillsv2/settings.js` | `install.js` (one line) | F | Buff looks quality: self / party / enemy each full / reduced / off (`vfx.setQuality`), stored per player; a row in the settings window via its existing extension point |

**Why they don't conflict:**

- Each class package writes only under `js/skillsv2/class/<class>/`.
- Poses go through one registry (P).
- The only shared file is `install.js`, which gets exactly one line per package, so merges there are trivial.
- No package edits `main.js`, `skills.js`, `models.js`, `weapons.js` or the old job modules. The adapter wraps them from outside, as `install.js` does with the tray today.

**Order:**

- F (done).
- Then in parallel: R, T, S, U, P.
- Then in parallel: W, G, A, Z, N, once R lands.
- Last: Roy's flip (MIGRATION.md step 7).

## Package Z (the wizard): how it is built

- `js/skillsv2/class/wizard/`: `index.js` (installWizard, loaded by one `install.js` line behind `?skillsv2=1&sv2cls=wizard`), `fx.js` (the soft effect kit: round shader motes, glows, ribbons, rune circles, rim-lit shells and pillars, ground decals, curtains; no box anywhere), `elements.js` (each element's own language), `looks1.js`..`looks5.js` (one look per record), `ults.js` (the four ultimates by calling, the two biting summons), `poses.js` (a registered pose `wz:<id>` per record, per variant for the ultimates), `sfx.js` (three synth cues per record from its `sfx_spec` words), `saves.js` (the legacy map), `common.js`.
- The catalog has **79** wizard records (job 1: 15, jobs 2-5: 16 each, an ultimate from job 2), so the sheets show 79 casts plus the four support variants.
- Each look silences the generic look's hooks (`QUIET`), so nothing of the placeholder shows under hers. Pieces that outlive her pose (impacts, zones, auras) are unowned kit pieces on their own clock.
- The support ultimates are a cast of their own (the runtime's support blessing is one flat +15% guard / regen for every tier); their numbers come from the variant text (`ults.js` header). The Three Faces' echo is in `index.js` (`withEcho`).
- The familiar and the torches spread `beu_per_target` over their seconds as bolts (the first on the hit frame), and keep their cooldown.
- Evade, tenacity, reflect, lifesteal and the like work from the records' buff stats (package U, `stats.js`). Not done here: Overload's next spells and Spell Echo's echoes (their tiles and looks show; their effect needs a spell-count hook).
- Other players (package N, `net.js`): the looks replay from the overrides' hooks; her cues are named (not functions) so they replay too; the two summons give a `remote` look (the summon without its bolts). A support ultimate is drawn with its damage look on other pages: the caster's calling is not in the cast act.

- Readability at the game camera: each light piece has a dark normal-blended "ink" copy under it (glows, rings, ground runes, shells, pillars, beams), every lasting self-buff draws its own rune under her feet, and fades are capped in seconds (a 10 s aura is there within .3 s). The contact sheet (`SHEET=dir node tests/skillsv2_wizard.mjs`) holds the world clock (`g.timeK`), lifts the opening fade, pins midday, and steps each cast by hand to its peak, so frames do not depend on the machine load. Looks that move on `performance.now()` (the chariot, ribbons) show at their start in it.
## Decisions for Roy

1. **Mobility levels.** *Decided by Roy (05.11): 40 / 60 / 110 / 170 / 240, as proposed (already in the catalog).* The brief says "level 40", but jobs 3-5 start at 80 / 150 / 200, so a literal 40 is impossible there.
   - **Proposed:** `MOB_LVL {1: 40, 2: 60, 3: 110, 4: 170, 5: 240}`, each move from its own quest.
   - The tier-1 move keeps today's level 40 and today's Herald's Road. Level 40 is also where job 2 begins, so the hero earns it on the day she advances.
2. **Mobility cooldowns.** *Decided by Roy (05.11): a mobility skill's cooldown is the length of its own move (the pose's phase time, the cast time or a sustained move's duration, whichever is longest), so it is ready the moment the move is over. It replaces the proposed 6-12 s (`runtime.js moveTime`, RUNTIME_API.md §5).*
3. **Skill points.** The proposal is points (TREE.md §3: 14 + 3 veteran for regular classes, 22 + 5 for the wizard). Roy chooses between **replacing** drachma prices (recommended) and points **on top of** them (TREE.md §5).
4. **Wizard path lock.** DECIDED (Roy 05.11): the wizard splits at job 2 for good (TREE.md §4); each calling learns only its own skills.
5. **One ultimate per wizard tier.** One record per tier with a damage and a support variant; her calling is the variant (2a-5a / 2b-5b).
6. **Removals:** Mana Font, Avernus Bloom, Scatter Shot, Zephyr's Gust, Eagle Eye, Banner of Ares (`inventory.csv` has the reasons).
7. **Summons that bite keep their cooldown.** For example Hecate's Torches and Hound of Artemis. Their budget is 35% of the class rate over their life, recast once per cooldown.
8. **Level cap and tier levels stay as they are:** 300, and 10 / 40 / 80 / 150 / 200. The catalog fits them without change.
