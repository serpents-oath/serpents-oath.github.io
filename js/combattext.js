// combat57 (Roy 09.11: "enlarge the floating damage text and all other combat-relevant text by 40%"): the one factor. The floating numbers and
// labels (ui.js floatText: damage, crit, heal, miss / block labels, EXP and level popups, status callouts), the monsters' level boxes and name
// tags (entities.js tagPass) read it; style.css reads it as --ftk (set on #floats by ui.js). 1 = as before.
export const COMBAT_TEXT_K = 1.4;
