# Skills v2 — the skill tree

The tree reuses the online skill window that exists today (K). The data comes from the catalog (`js/skillsv2/catalog.js`); no new UI is built from scratch.

## 1. What is reused

| Today | Reused as |
|---|---|
| `js/online/jobtree.js` | Gives each job its categories (`JOB_CATS`). One tab per category, a row per tier, nodes marked learnt / ready / level / tier / path / soon. The categories become the catalog's **branches** (`skill_tree_requirements.branch`). |
| `js/online/jobtreeui.js` | Sets `ui.skillView`, which `ui.js` reads only online. The same window gets a points counter in its head and a cost badge on each node. A node shows its prerequisite line as the existing grid's connector between rows. |
| The learn / bind / double-click flow (`ui.js`) | Unchanged. "Learn" spends points instead of drachmas (see §5 for the choice Roy has to make). |
| Switch Main (`jobs.js putKit`) | Unchanged. Each job keeps its own kit, and now its own spent points as well. |

Every job's branches come straight from the catalog rows (`br`):

| Job | Branches (tabs) |
|---|---|
| Warrior 1-5 | spear · shield / spear · heavy · shield / command · banner / wrath · rage / labour · beast |
| Rogue 1-5 | venom · shadow / shadow · venom / night · venom / shade · step / herald · thief |
| Archer 1-5 | aim · field / draw · volley · ride / moon · wild / sun · rift / star · sky |
| Wizard 1-5 | **damage** · **support**: the two paths as two groups of tabs, like today's hecate / asclepius groups |

## 2. Nodes and order

- **Core skills.** Every core skill is a node.
  - Its **unlock level** comes from the ladder in `common.js`:
    - Regular classes (`CORE_LVL`), 8 a job: T1 `10 10 13 16 20 24 28 33` … T5 `200 200 212 226 242 258 274 290`.
    - Wizard (`WIZ_LVL`), 7 a path: T1 `10 12 15 19 24 29 34` … T5 `200 212 226 242 258 274 290`.
  - Its **prerequisites** (`prerequisites`) are skills of the same job and path, at a lower level. They are validated: a node never needs a skill from another job, and every path has at least one root.
- **Roots.** Each job opens with **two roots** at its first level (one for each wizard path). A new job therefore always offers a choice, never a single forced first node.
- **Mobility** (`slot: 'mob'`) is **not** a node to buy. It comes from the job's quest (the Herald's Road, `mobility_quest.js`). The tree shows it in a "Road" cell, locked until the quest is done.
- **Ultimates** (`slot: 'ult'`) are **not** bought either. They come from the job's trial (`ult_long.js`), as today. The tree shows the ultimate cell with its trial's state.
- **Charge** and the wizard's **basic spells** stay outside the tree (Common tab / weapon), as today.

## 3. Points

The ladder is `define.js SP_LADDER`: what a node costs by its place in the job.

| | Node costs | Total for the whole job | Points the job gives (`SP_POOL`) | Veteran points (when the next advancement is taken) |
|---|---|---|---|---|
| Warrior, rogue, archer | `1 1 2 2 2 3 3 3` | 17 | 14 | +3 |
| Wizard (each path) | `1 2 2 2 3 3 3` | 16 a path, 32 both | 22 | +5 |

- **The pool covers most of a job, not all of it.**
  - A regular class leaves one 3-point skill out until it advances.
  - The wizard can take one full path plus about 6 points of the other, or split them.

  The pool always sits between half the job and the whole job (validated), which makes a build a choice.
- **The veteran points arrive when the next job is taken**, so the earlier job can be completed later. Nothing is lost by advancing.
- **Points are earned by level inside the tier.** The pool is spread evenly from the tier's first level to the next tier's first level: a point roughly every 2 levels in T1, and every 4-6 levels later. The exact schedule (`tree.js spEarned`, the same integer arithmetic as the SQL `private.v2_sp_earned`): 1 point on the tier's first level, then `1 + floor((pool - 1) x (level - first) / (last - first))`, the whole pool on the tier's last level (39, 79, 149, 199, 300).
- **Respec.** One free reset per job advancement. After that, a reset costs drachmas (the existing economy). Learnt nodes return their points; bound slots that lose their skill are cleared.

## 4. The wizard's split (Roy 05.11)

- The wizard is the only class that splits. **Job 1 is shared**: she learns both halves of it.
- At the **job-2 advancement** (level 40) the master asks her to choose, **for good**, between two callings (`catalog/wizard.js WIZ_CALLINGS`, he/en/es):
  - **The War-Magus** (Hecate's torch; path `damage`, oath `hecate`): Magos, Theurge, Herald of Hecate, Voice of Chaos (jobs 2a-5a).
  - **The Oracle-Hierophant** (Asclepius' sacred light; path `support`, oath `asclepius`): Oracle of Asclepius, Hierophant, Hand of Asclepius, Herald of Elysium (jobs 2b-5b).
- The choice is stored where the game already stores the mage's path (`characters.jobs.mage.path`, sent by `job_advance`): no new table. Behind `?skillsv2`, `jobs/mage_quests.js` asks it and hides "Change my path".
- From job 2 she learns **only her calling's nodes**: `catalog.js pathOpen`, `tree.js` `PATH_LOCKED`, and the server's `private.v2_learn_problem` the same. There is no pick before the oath and no switching after it. Should the server ever report another calling (an old page's priest), the left calling's job 2+ nodes go, free; job 1's stay.
- Each job's one ultimate record carries `variants: { damage, support }`; her calling **is** the variant (2a-5a the damage ultimate, 2b-5b the support one).
- **The K window**: before the oath, the job 1 tab (both halves) plus both callings' jobs 2-5 as a labelled preview (each with its own ultimate); after it, job 1 and her calling's four tabs only.
- **Points (open, for Roy):** the wizard's pool is still 22 a tier (+5). With the split, a calling's jobs 2-5 hold 16 points of nodes, so 22 buys the whole calling. 14 (+3), as the other classes, would keep "a build is a choice"; it is one number in `common.js`/`define.js` `SP_POOL` plus the migration's `v2_sp_pool`.

## 5. Decision for Roy: points vs. drachmas

Today skills are bought with drachmas and quests (`skillecon.js`). There are two options:

1. **Points replace drachma prices for core skills.** The tree becomes the only way to learn core skills. Drachmas pay for respecs. Lessons and gifts become sources of *points*, not of skills.
2. **Points on top of drachmas.** A node needs both its points and today's price. This is slower, and it keeps the gold sink.

**Recommendation:** option 1. It is built as the default and is ONE switch: `js/skillsv2/tree.js PRICE_MODE` for the page, `private.v2_tree_config` (`mode`) for the server. The brief's tree is a points tree, and two currencies for one node is a lot to explain. The economy keeps its sinks in respecs and in the mobility and ultimate quests.

## 6. Server (work package S)

- A migration (in `server/supabase/migrations`, following its naming) adds the points spent per character and job. It sits next to `private.job_skill_learnt`, which keeps the learnt ids, so old and v2 ids live side by side.
- An RPC `learn_v2_skill(character, skill_id)` checks three things: level, prerequisites, and the points left. The points left are computed from the level, as `SP_POOL` plus veteran points minus the points spent.
- The node costs are a SQL table generated from the catalog, so the server never trusts the client's numbers.
- The client degrades safely: until the RPC exists, learning stays local (dev) or uses today's `learn_job_skill` with the legacy id where one exists (`legacy_ids`).

## 7. As built (packages T and S)

- **Window.** The tabs are the five job tiers (the wizard: a Damage group and a Support group, a tab per tier each), not the catalog branches: a tier's prerequisites never leave it, so every connector is drawn. Rows are prerequisite depth (Roots, Step 2 ...), the last row is the shared move and ultimate (in both of the wizard's groups). The branch still orders the nodes inside a row. Categories (attack / buff incl. heal and shield / utility / mobility / ultimate) are the node's frame colour and stripe, with a legend in the bar.
- **Client first.** Until Roy applies `20261125120000_skills_v2_points.sql`, learns are kept on the device (world save `flags.sv2t`) and queued; once `learn_v2_skill` answers, the queue goes out and the server's state wins. A paid respec waits for the server (the fee is the server's to take); the free one works locally.
- **Backfill.** Old purchases (`job_skill_learnt`) become nodes by the same rules; what does not fit (tier, level, prerequisite, points) is listed in `private.v2_backfill_skipped` with its old fee. On the page, the old kit is carried over once per class by the same rules.
