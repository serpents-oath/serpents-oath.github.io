# Campaign difficulty: memory record (Roy 03.12; spec `SerpentsOath_Campaign_Difficulty.md` v1.0)

CAMPAIGN ONLY. Online never reads any of this.

## Stable ids and config
- Tier ids (never renamed): `mortal` (EASY), `hero` (NORMAL, the baseline), `demigod` (HARD), `titan` (EXTREME).
- Config: `js/campdiff.js` (`TIERS`, `CONFIG_VERSION = 1`). Bump `CONFIG_VERSION` when a tier's numbers are re-tuned; a save keeps its tier id.
- Multipliers (regular -> hero / hero -> enemy / boss HP / boss -> hero / attack rate / recovery):
  MORTAL .65 / 1.25 / .8 / .7 / .85 / 1.2; HERO all 1; DEMIGOD 1.35 / .85 / 1.25 / 1.4 / 1.15 / .9; TITAN 1.75 / .7 / 1.5 / 1.8 / 1.3 / .8.
- Wind-up = base / rate, never below min(base, 0.6 s) when the rate is above 1 (`windFor`).

## Save schema
- `campaignDifficulty: { id, locked: true, selectedAt (ISO), configVersionAtSelection (int >= 1) }` in the slot record.
- Missing field = legacy save (selector once, never auto-HERO). Invalid field = corrupt (restored from the mirror or another valid copy, else reported; never re-chosen).
- Extra keys: `serpents-oath-save-<n>-diff` (mirror), `serpents-oath-save-<n>-prediff` (one backup of a legacy save before its choice). Both match the online guard's campaign pattern.
- New game: the choice is written and read back (`chooseDifficulty(n, id, 'new')`) before the game starts; a failed write is retryable and starts nothing. `save()` ignores a `campaignDifficulty` in a patch.

## Where it applies (each exactly once)
- `entities.js Player.damage` (by `o.cat`: boss / script / regular; `o.pierce` never scaled), `Enemy.damage` (everything from her side), `Enemy` constructor (boss max HP).
- Roy 04.12 (`campttk.js`): the `Enemy` constructor first applies the campaign's own HP factor (regular monsters by level, chapter bosses by type: 5-7 blows / 5-10 / 20 minutes on HERO), then the tier's `hpK`; the tier multipliers are unchanged.
- `campaign/cboss.js begin()` and the choose/phase logic; `boss.js` (Kampe), `isle_foes.js` (Echo), `ferry.js` (Kraken arms), `story.js` (Hades trial: scripted, echo rings only).
- `campaign/cbvariants.js`: per boss `adv` (DEMIGOD+, from phase 2) and `ext` (TITAN only, last phase). Ids: c5 v_echoPounce / v_twinLane; c6 v_riptide / v_anchorRing; c7 v_echoBeam / v_witness; c8 v_gorequake / v_crossways; c9 v_backOar / v_cargoRing; c10 v_twoHeads / v_threeHeads; c11 v_crossExam / v_chorus; c12 v_otherRealm / v_realmShift; c13 v_wideFan / v_holeWall; c14 v_bulwark / v_revisedCounter; c15 v_detour / v_crossRun; c16 v_slagRain / v_bloom; c17 v_thread / v_twoVows; c18 v_warcry / v_phalanx; c19 v_wingReturn / v_chainStorm; c20 v_secondBolt / v_storm.
- UI: `home.js` (screens `diff`, `diffok`, tier line on save cards), `style.css` (`.dscreen .dcard .dtier .dgo`).

## Decisions (spec ambiguities)
- "20 bosses" = 4 story bosses (Kampe, Hades trial, Echo, Kraken) + 16 data-driven (ch5-ch20). Chapters 1-2 have no boss encounter. Damalis and the Stone Knights get the HP / damage tiers only.
- Scripted story blows, percentage-of-health stings and instant deaths are never scaled. Unlabelled damage sources count as regular monsters.
- Zone delays and dash speeds are not rate-scaled; only wind-ups and recoveries.
- MORTAL profile: attacks with `mul >= 1.4` are left out while another remains; summons halved.
- `g.flags.c_easy` (the package's Story setting) is untouched. `?diff=<id>` is a dev start, only with `nosave`.

## Tests and evidence
- `tests/difficulty.mjs`: 39/39. Also run green: save_ambiguous 12, v31b_home 85, loadfade 11, loadmusic 8, enter_cue 13, campaign_play ch5 titan / ch5 mortal / ch12 titan (`DIFF=<id>` env). See the ledger entry.
- Tests that click New Game pick HERO first (the selector comes before the game); test saves carry a `campaignDifficulty`.

## Known issues / pending balance
- Numbers are the spec's first tuning; no playtest balance pass has been done. Boss variants were built to the spec's rules (own telegraph, wind >= .85 s, a safe place) but have not been played through by a human.
