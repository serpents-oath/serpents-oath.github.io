// Roy 05.12 (CAMPAIGN ONLY): "let's just drop the levels in the campaign, they are not relevant". Val has no level there: what
// the game asks a level for (a weapon, a set, a skill, a quest) reads as the chapter that opens it ("Unlocks after chapter 9").
// campttk.js sets the hook on the campaign's page; online never sets it, so every caller keeps its own level text there.
// Roy 05.12 (skills by chapter): the skills window's short chip ("Ch. 4" in place of "Lv 8") and its "locked" words come from here too.
let HOOK = null, CHIP = null;
export const setReqWord = (fn, chip = null) => { HOOK = fn; CHIP = chip; };
// the words for a requirement of level n ({he, en}), or null where levels are shown (online)
export const reqWord = (n) => (HOOK ? HOOK(n) : null);
// the short chip for a requirement of level n ({he, en}: the chapter it opens in), or null where levels are shown (online)
export const reqChip = (n) => (CHIP ? CHIP(n) : null);
