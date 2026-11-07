# Quest audit (Roy 07.11: "all quests must be far clearer ... you cannot do a quest almost to the middle and then discover you must talk to Chiron")

Scope: all 207 quests the game builds (online): the 82 side quests (`js/quests.js`), the jobs' quests (`jobquests.js`: Four Paths, Second Oath, first-oath trials,
oath trials, Scythian arrows), the tiers 2-5 and ultimate quests of the four jobs (`js/online/jobs/*_quests.js`), the 63 lesson quests
(`jobs/lessons_all.js`), the Herald's Road (`mobility_quest.js`), the island's seven (`startisle/content.js`) and the giants'.
Method: `tests/quest_prereqs.mjs` loads every table in node and checks every step (place exists, he/en text, from-prev chains, hidden places); the
steps were then read one by one against `Quests.targetOf / spotFor`, the jobs' `where()` functions and the masters' menus (`jobplaces.js talkMaster`).

Result: places and texts are sound everywhere except one hidden place (the Den, the other agent's branch fix41 fixes its rogue step). The problem was mostly
the step TEXT: the tracker shows only the current step's text, and a number of steps said what but not where, or "the second brazier" with nothing else.

## Fixed (text only; the quests' logic, rewards and levels are untouched)
| quest | step | problem | fix |
|---|---|---|---|
| q_four_paths | #1 `job` | (a)(b) "At level 10: pass one master's trial" - no hall named, no word that the master gives the trial in his HALL (the Temple of the Four Paths only demonstrates) | text names the four halls, "ask its master for his trial, pass it, swear a first oath" |
| q_second_oath | #0 | (b) "Talk to Chiron" - where? | "on Elaia's square" |
| q_second_oath | #1 | (a)(b) "at the hall of another job" - which menu entry? what is "another"? | "a job other than yours ... ask its master for 'The Second Oath trial'" (the exact menu label of `talkMaster`) |
| q_job_war_1 | #2 trial | (b) "by the mound" - which mound | "by the mound on the Plain of Marathon" |
| q_job_arc_1 | #2 gourds | (b) no place | "in Artemis' Grove" |
| q_job_mag_1 | #2, #3 braziers | (b) "Light the second/third brazier" alone in the tracker | "at a crossroads farther from Elaia" / "the farthest crossroads from Elaia" |
| q_oath_rogue | #0 sneak | (b) the lair is not named | "the sphinx's lair near Thebes" |
| q_oath_mage | #3 brazier | (b) "Light the second brazier" alone | "... by Thebes" |
| q_arrows_scythian | #1 ranged | (b)(c) no place (the arrow points at Stymphalos, the text did not) | "round Stymphalos" |
| q_arrows_hydra | #0 collect | (a)(c)(d) "venom sacs from creatures of level 130+" - no place, no marker, a hidden level gate in the text only | names the lands that hold such creatures (Kastoria, Island of No Return, Samos and beyond; from `levels.js ANCHORS`) |
| q_job_arc_5 | #2 scorpion | (b) no place | "on the cliff on Thera" |
| q_job_rog_3 | #3 assassin | (b) no place | "in the heart of the Labyrinth, on Crete" |
| q_job_rog_4 | #2 flee | (b) no place | "Charon's boat by the Acheron" |
| q_job_rog_5 | #2 argus | (b) no place | "in the hall of keys at Hephaistia" |
| q_hermes | #0 use | (b) the shrine is a raw map point (`uv`); the step text never said where (only the offer did) | "at the crossroads on the Athens road" |

## Left (not changed)
| quest | step | problem | why left | for |
|---|---|---|---|---|
| q_job_rog_1 | #3 sneak (`den`), #4 chest | (a)(c)(d) `T.PLACES.den` exists only after Chiron's talk (`showDen`): the sneak has no start marker, text names no place | being fixed on branch fix41 (start marker, den known, text); not touched here to avoid a merge clash | fix41 |
| q_rise | all | (d) needs the story chapter `c3_hades`; online the story never runs (`ONLINE_STORY`), so it is NEVER offered online. `Quests.soon()` has no story check, so its giver (Delphi's elder) can say "come back at level 18" in the campaign before the story has got there, and online forever | design: remove it online, or add a story check to `soon()` | needs Roy's decision |
| lessons (63 quests) | the master's menu | (a) an entry appears only when level, tier, path and `after` are all met (`lessons.js open()`); below that the master shows nothing, so a player cannot tell why there is no lesson | needs a design choice (a "locked: needs level N / the Myrmidon way first" line) | needs Roy's decision |
| q_herald_road | offer | (a) needs job tier 2 and level 40; invisible until then, announced by a single toast when eligible (`mobility_quest.js eligible`) | working as designed; the gate is told only when it opens | needs Roy's decision (a line at Chiron's menu earlier) |
| q_job_war_2..5, arc/rog/mag tiers | master's "Advance" | (a) the requirement (level + primary stat) is told only when she asks to advance ("Not yet. You need level N and X STAT") | text exists at the master, fine; listed so it is known | none |
| most older quests (core, ultimates, tiers) | titles/steps | no Spanish line; `t()` falls back to English | translation work, not clarity | translators |
| q_job_rog_4 / mag_4 / etc. | levels | area levels (`ANCHORS`: the Acheron 16) far under the quest's 150 | balance, not clarity | none |

## Checked and fine
Side quests: every step names its town or place in the text (Athens, Piraeus, Thebes ...), `after` chains exist, givers' towns exist, the stand-in elder rule covers
towns without the giver's trade. Lessons: every step opens with "N/3 · Town:" and names the person or the thing; places all exist. Island quests: each says
where (Skala, the ridge, the ruins, the tower, the pier) and that the crossing is one way. Jobs: the Temple of the Four Paths (Elaia) shows all four masters from
level 1; the three halls are on the map from the start; only the Den is hidden (Chiron tells of it in the very first step of q_four_paths, so by the time the
step 'job' is active it is on the map).
