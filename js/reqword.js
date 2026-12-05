// Roy 05.12 (CAMPAIGN ONLY): "let's just drop the levels in the campaign, they are not relevant". Val has no level there: what
// the game asks a level for (a weapon, a set, a skill, a quest) reads as the chapter that opens it ("Unlocks after chapter 9").
// campttk.js sets the hook on the campaign's page; online never sets it, so every caller keeps its own level text there.
let HOOK = null;
export const setReqWord = (fn) => { HOOK = fn; };
// the words for a requirement of level n ({he, en}), or null where levels are shown (online)
export const reqWord = (n) => (HOOK ? HOOK(n) : null);
