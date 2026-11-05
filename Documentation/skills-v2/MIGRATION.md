# Skills v2 — migration plan

**Goal:** master keeps working at every step. Old and new skills coexist until each class is wired. Nothing a player owns is lost, and nothing touches the live database except migrations Roy applies himself.

## 1. The flag

- **`js/skillsv2/flags.js`**
  - `skillsV2On()` is off by default.
  - `?skillsv2=1` turns it on and remembers it on that browser (`localStorage 'so.skillsv2'`).
  - `?skillsv2=0` turns it off and forgets it.
- **`js/main.js`** has one guarded line, right after the skill core's HUD beat:
  `if (skillsV2On()) import('./skillsv2/install.js')…`.
  With the flag off, nothing of skills-v2 is even loaded. `tests/skillsv2_buffs.mjs` section `off` checks this: no object, no bar, no stylesheet, and the old tray works.
- **`OLD_SKILLS = true`** (`flags.js`): the old job skills stay live. Each class package adds its own per-class switch on top: `?skillsv2=1&sv2cls=warrior`, read by its installer. This is how a class goes live alone (step 3).

## 2. Ids

- **New skills have new ids:** `<cls3><tier>_<slug>` (`war2_spear`, `wiz3_phoenix`). They never collide with today's ids (`pierce`, `skill_085`, `mag_twin_bolt`), so both tables can be loaded together.
- **Mapping from old to new.** Every record lists the old ids it carries on in `legacy_ids`. `catalog.js fromLegacy(oldId)` resolves them.
- **The full old-to-new table**, with verdicts, is `inventory.csv`. Skills marked Remove have no successor; skills marked Replace name the v2 skill that takes their place.

## 3. Saves and the server's learnt skills

- **Saves.** `jobs.js` drops unknown ids on load (`hero.jobKit`, `hero.loadouts`, lines 163-209). Two rules follow:
  1. While the flag is off, v2 ids are **never written** to a save. Package F's store is in memory only.
  2. When a class goes live, its installer maps the save **before** that drop:
     - each learnt old id becomes `fromLegacy(id).skill_id`;
     - each hotbar slot holding an old id gets the new id, in the same slot;
     - a Removed skill gives back its points (or its drachma price, under option 2 in TREE.md §5) and leaves its slot empty, with a toast.

     The old ids stay in the save next to the new ones for one release, so switching the flag off restores the old kit.
- **Server.**
  - `private.job_skill_learnt` keeps its rows.
  - A new migration (package S) adds `v2_skill_learnt` and the points spent. It backfills them from `job_skill_learnt` through a SQL copy of the legacy map, generated from `catalog.js` by the export tool.
  - Nothing is deleted on the server until Roy retires the old table.
  - The client degrades safely: if the new RPC is missing, learning falls back to `learn_job_skill` with the legacy id (where one exists) or stays local.

## 4. Network

- **The problem.** A cast goes out as `[n, 'k', skillId, dx, dz, pose, dur]` (`realtime.js:361`). A page without v2 does not know a v2 id, so it would replay nothing.
- **The rule while both exist:**
  - When the record has a `legacy_ids[0]`, the sender sends **that old id** as the act, and adds the v2 id as an optional eighth field. Old pages replay the old look; v2 pages replay the new one.
  - A v2 skill with no old id sends its v2 id. `remotefx.js shapeOf` gets a fallback: an unknown id plays a generic cast of its `vfx_spec.shape` (line, cone, circle, proj …) from the catalog. With the flag off, it plays nothing, as today.
- **Buffs on other players** use `g.skillsV2.showOn(host, entries, 'party')` (`buffvfx.js`). The list of looks comes from the party-buff message (`partybuff.js`), which gets an optional `vis`. Old pages ignore the field.

## 5. Order of the steps

| Step | What | Who |
|---|---|---|
| 0 | Catalog, validator, duplicate audit, data files, docs | **done** (this branch) |
| 1 | Shared foundation behind the flag: catalog loader, Buff Bar, buff looks, buff store | **done** (this branch) |
| 2 | Runtime adapter: a v2 record becomes a castable skill through `castSkill` (`skills.js:113`) and `skillGate` (`skills.js:110`): cost, cast gate, cooldown rule, hit frame from `animation_spec.hit_frame_s`. Buffs go to `g.skillsV2.store` and to `bless` (for the stats). | package R |
| 3 | One class at a time behind `sv2cls`: its skills' effects, VFX, SFX and poses; save mapping; tests | packages W, G, A, Z |
| 4 | Tree: points, nodes from the catalog, the wizard's major path | package T |
| 5 | Server: points and v2 learnt skills; migration + local Postgres test | package S |
| 6 | Network: the legacy-id rule and the remote fallback; party buff looks | package N |
| 7 | Flip: the flag defaults on for online; `OLD_SKILLS` false; the old tables stay one release for rollback | Roy |
| 8 | Retire: remove the old job tables and `job_skill_learnt` rows (Roy) | Roy |

## 6. Rollback

- Before step 7, rolling back is just `?skillsv2=0`.
- After step 7, the old tables, saves and server rows are still there for one release. Flipping `OLD_SKILLS` back to true and the flag's default back to off restores master's behaviour without a data change.
