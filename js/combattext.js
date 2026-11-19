// combat57 (Roy 09.11: "enlarge the floating damage text and all other combat-relevant text by 40%"): the one factor. The floating numbers and
// labels (ui.js floatText: damage, crit, heal, miss / block labels, EXP and level popups, status callouts), the monsters' level boxes and name
// tags (entities.js tagPass) read it; style.css reads it as --ftk (set on #floats by ui.js). 1 = as before.
export const COMBAT_TEXT_K = 1.4;
// dmg155 (Roy 13.11: "enlarge the DMG numbers by 15% again"): the floating combat numbers and labels (ui.js floatText, the
// columns' spacing, style.css --ftk) are another 15% bigger: 1.4 x 1.15. The monsters' level boxes and name tags keep COMBAT_TEXT_K.
// dmg130 (Roy 18.11: "enlarge the DMG numbers by 30%"): the same floating numbers and labels another 30%: 1.61 x 1.3 = 2.093 (visual size
// only, no value changes). The monsters' level boxes and name tags still keep COMBAT_TEXT_K.
export const FLOAT_TEXT_K = 2.093;
