// BETA ONLINE JOBS, phase 4 (Roy's jobs spec 6.1-6.5, 6.2a, 18.1 step 4; 28.10): the archer's, rogue's and mage's weapons and
// off hands, and the warrior's four new pieces. main.js calls installJobArms only when js/mode.js says online; importing this
// file changes nothing (every table below is touched inside installJobArms), so the campaign keeps its 8 weapon kinds, its
// shields and its 155 skills exactly as they are (spec 1.8).
//   * five new weapon kinds in the catalog (catalog.js CATS / STYLE_T): dagger (rogue, off hand: charm), bow and greatbow
//     (archer, off hand: arrows), wand (mage, off hand: focus) and staff (mage, two hands) - "STYLE_DPS" as the spec's table
//     6.1 gives it (the wand's basic blow .45 and its skills 1.0: skillK; the staff .5 / 1.05), sized by the catalog's own
//     cadence model like every other kind, so a level-L bow is as strong over a fight as a level-L sword
//   * a sixth for the rogue's three new pairs (rogPair: the dual swords' numbers; spec 6.3 "all 11 existing pairs move to the
//     rogue's line", jobs.js STYLE_JOB.dual)
//   * three off-hand kinds in the shield's slot (catalog.js shieldAllowed: each weapon takes its own one): arrows, charm, focus
//   * every named item of 6.2-6.5 is a standalone identity of the catalog ('sa_' + its spec id): its window runs to the next
//     named item of its kind, the last one to 300, so the existing generator (rollItem, basesAt, the shops' shelves) makes a
//     bow, a dagger, a wand, a staff, a charm and a focus at every level from 10 to 300 (spec 6.1 "up to 300"). Arrows never
//     drop (spec 6.2a: quests, Teucer's bench, bosses); the 285 rewards of the Oath of the Gods (15.9) are never rolled
//   * the ranged basic attack (spec 6.1 "a projectile basic blow"): a bow with arrows looses three arrows a combo (the third
//     pierces), a wand throws a small orb, a staff strikes and its third move throws one; the arrow or orb flies, homes a
//     little on the foe it was loosed at, and lands as her basic blow (main.js hitEnemy through g.basicHit)
//   * Roy 05.11: the bow drawn at the foe with the string to her cheek and the arrow on it (models.js bowDraw), the arrow flying on
//     from her string head first; a held press holds the draw and goes straight into the charge, which looses on release (drawHold)
//   * a bow with no arrows (spec 6.2a): a close blow with the bow (reach 2.2, the bow's own damage, style 'bowmelee') and no
//     bow skills (jobs.js skillLock 'arrows')
//   * the starter pieces (spec 6.2-6.5, 18.2 "a starter item at every advancement"): given by jobs.js advance
//   * the arrows' effects (6.2a) and the named items' specials (the ones the game can already do; the rest are marked STUB)
import * as THREE from '../three.module.min.js';
import { t } from '../i18n.js';
import { audio, addSfx } from '../audio.js';
import { WEAPONS, GEAR, CATALOG } from '../weapons.js';
import { TEMPO_FIT, CATS, BASES, BASE_IDS, STYLE_T, HANDLING, HERO_SLOT, UNLOCK, EQUIP_TEXT, makeId, parseId, catOf, resolve, styleRate, BLOW_SLOW, bowRatio, bowAloneDmg, comboTime, retirePairs, fitDualGrip, setGripJob } from '../catalog.js';
import { STYLE, Player, buildStyle } from '../entities.js';
import { POSES } from '../models.js';
import { Hero } from '../rpg.js';
import { UI_IX } from '../ui.js';
import { registerJobModels, arrowMesh, orbMesh } from './jobmodels.js';
import { TIER_LEVEL } from './balance.js';
import { isAdmin } from './staffrole.js';
import { hitR, hitH } from '../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const L = (he, en) => ({ he, en });
const MAXL = 300;
// attack speed (catalog.js TEMPO_FIT): the dagger, wand and staff combos take as long as the bow's three shots
Object.assign(TEMPO_FIT, { dagger: .442, bow: .9, greatbow: .6, wand: .635, staff: .763 });

// ------------------------------------------------------------------------------------------- the kinds (spec 6.1)
// tempo / reach / dps / as / cr / cleave as catalog.js CATS reads them; offs: the off hands it takes; ranged: its blows fly
export const JOB_CATS = {
  dagger: { hands: 1, offs: ['charm'], style: 'dagger', name: L('פגיון', 'Dagger'), nameHe: 'פגיון', tempo: TEMPO_FIT.dagger, reach: 2.0, dps: 1.05, as: .09, cr: .07, cleave: 1 },
  bow: { hands: 2, offs: ['arrows'], style: 'bow', ranged: true, name: L('קשת', 'Bow'), nameHe: 'קשת', tempo: TEMPO_FIT.bow, reach: 17, dps: 1.0, as: .07, cr: .06, cleave: 1 },
  greatbow: { hands: 2, offs: ['arrows'], style: 'greatbow', ranged: true, name: L('קשת גדולה', 'Greatbow'), nameHe: 'קשת גדולה', tempo: TEMPO_FIT.greatbow, reach: 22, dps: 1.0, as: .05, cr: .06, cleave: 1 },
  wand: { hands: 1, offs: ['focus'], style: 'wand', ranged: true, name: L('שרביט', 'Wand'), nameHe: 'שרביט', tempo: TEMPO_FIT.wand, reach: 8, dps: .45, skillK: 1 / .45, as: .06, cr: .05, cleave: 1 },
  staff: { hands: 2, offs: [], style: 'staff', name: L('מטה', 'Staff'), nameHe: 'מטה', tempo: TEMPO_FIT.staff, reach: 2.6, dps: .5, skillK: 1.05 / .5, as: .05, cr: .05, cleave: 2 },
  arrows: { hands: 'off', style: null, name: L('חצים', 'Arrows'), nameHe: 'חיצי', def: 0, power: .5 },
  charm: { hands: 'off', style: null, name: L('קמע', 'Charm'), nameHe: 'קמע', def: .05, power: .35, crit: .006 },
  focus: { hands: 'off', style: null, name: L('מוקד', 'Focus'), nameHe: 'מוקד', def: .05, power: .35 },
};
const JOB_HANDLING = {
  dagger: L('ליד אחת: דקירות מהירות. ביד השנייה: קמע.', 'One-handed: quick stabs. In the other hand: a charm.'),
  bow: L('דו־ידנית: יורה חצים מרחוק (16–18 מ׳), החץ השלישי מכל ארבעה חודר. ביד השנייה: חצים. בלי חצים: מכה מקרוב ובלי סקילי קשת.', 'Two-handed: looses arrows from afar (16–18 m); the third of every four pierces. Off hand: arrows. Without arrows: a close blow and no bow skills.'),
  greatbow: L('דו־ידנית: חצים כבדים ואיטיים מטווח 22 מ׳. ביד השנייה: חצים.', 'Two-handed: slow, heavy arrows from 22 m. Off hand: arrows.'),
  wand: L('ליד אחת: כדור קסם קטן מטווח 8 מ׳; הכישופים במלוא הכוח. ביד השנייה: מוקד.', 'One-handed: a small magic orb from 8 m; spells at full strength. Off hand: a focus.'),
  staff: L('דו־ידני: חבטה, ובמכה השלישית כדור קסם; הכישופים במלוא הכוח.', 'Two-handed: a strike, and on the third blow a magic orb; spells at full strength.'),
  rogPair: L('זוג תואם של הנוכל: להב בכל יד, פריט אחד שתופס את שתי הידיים.', "The rogue's matched pair: a blade in each hand, one item that takes both hands."),
  arrows: L('יד שנייה של הקשת: חצים לא נגמרים. העוצמה שלהם לחצים בלבד.', "The bow's off hand: arrows never run out. Their power is for arrows only."),
  charm: L('יד שנייה של הפגיון: קמע.', "The dagger's off hand: a charm."),
  focus: L('יד שנייה של השרביט: מוקד.', "The wand's off hand: a focus."),
};
const SHORT = { dagger: L('פגיון', 'Dagger'), bow: L('קשת', 'Bow'), greatbow: L('קשת גדולה', 'Greatbow'), wand: L('שרביט', 'Wand'), staff: L('מטה', 'Staff'), rogPair: L('זוג להבים', 'Paired Blades'), arrows: L('חצים', 'Arrows'), charm: L('קמע', 'Charm'), focus: L('מוקד', 'Focus') };
// the cadence of each new kind (catalog.js STYLE_T: [length, last hit's fraction, the move's weight, hit-stops]); the arrows and
// orbs hold no hit-stop (they land later, on their own)
const JOB_STYLE_T = {
  dagger: [[.2, .35, 1, [.05]], [.2, .35, 1, [.05]], [.36, .6, 1.65, [.05, .085]]],
  bow: [[.5, .55, 1, []], [.5, .55, 1, []], [.62, .6, 1.4, []]],
  greatbow: [[.7, .6, 1.2, []], [.7, .6, 1.2, []], [.9, .62, 1.9, []]],
  wand: [[.36, .45, 1, []], [.36, .45, 1, []], [.5, .5, 1.4, []]],
  staff: [[.36, .4, 1, [.05]], [.36, .4, 1.05, [.05]], [.62, .55, 1.5, [.05]]],
  // combat93 (Roy's combat spec 9.3, "Rogue dual daggers: faster alternating attacks, lower per-hit damage, high hit frequency"): two
  // real daggers at level 70 play the pair's moves (right cut, left cut; the flurry; both blades) at the dagger's tempo (fitted below)
  dagger2: [[.42, .78, 1.2, [.05, .05]], [.48, .75, 1.35, [.05, .05, .05]], [.5, .5, 1.35, [.085]]],
};
const hit = (at, m, x = {}) => [at, m, x];
// her moves (entities.js STYLE): h [at, weight, extras]; shot / orb: the blow flies (fire below), pierce: foes it passes through
const JOB_STYLE = {
  // the loop (entities.js buildStyle): every move takes the weapon's own blow time, the hit at hit0 seconds into it; pose: the move
  dagger: { block: .45, step: .3, arc: 1, hit0: .2 * .35, loop: [{ pose: 0 }, { pose: 1 }, { pose: 3 }, { pose: 4 }],
    heavy: { dur: .4, h: [hit(.45, 1, { arc: 1.2 })], sfx: 'swing3', pose: 2, step: .55 } },
  // drawHold (Roy 05.11, "charging a strong shot first shoots an arrow and only then charges"): a held press keeps the string
  // drawn short of the loose and goes straight into the charge (entities.js); the charged shot (heavy, pose 3) is already drawn,
  // so it looses at once when she lets go
  bow: { block: .3, step: 0, arc: .5, ranged: true, drawHold: true, hit0: .5 * .55, x: { shot: 1 }, sfx0: 'bow_draw', loop: [{ pose: 0 }, { pose: 1 }, { pose: 2, x: { pierce: 3 } }, { pose: 4 }],
    heavy: { dur: .45, h: [hit(.1, 1, { shot: 1, pierce: 3, heavy: true })], sfx: 'bow_draw', pose: 3, step: 0 } },
  greatbow: { block: .3, step: 0, arc: .5, ranged: true, drawHold: true, hit0: .7 * .6, x: { shot: 1, heavy: true }, sfx0: 'bow_draw', loop: [{ pose: 0 }, { pose: 1 }, { pose: 2, x: { pierce: 4 } }, { pose: 4 }],
    heavy: { dur: .55, h: [hit(.1, 1, { shot: 1, pierce: 4, heavy: true })], sfx: 'bow_draw', pose: 3, step: 0 } },
  wand: { block: .3, step: 0, arc: .6, ranged: true, hit0: .36 * .45, x: { orb: 1 }, sfx0: 'wand_cast', loop: [{ pose: 0 }, { pose: 1 }, { pose: 3 }, { pose: 2 }],
    heavy: { dur: .5, h: [hit(.5, 1, { orb: 1, heavy: true })], sfx: 'wand_cast', pose: 2, step: 0 } },
  staff: { block: .5, step: .35, arc: .9, hit0: .36 * .4, loop: [{ pose: 0 }, { pose: 1, fx: 0 }, { pose: 7, x: { orb: 2 } }, { pose: 3 }],
    heavy: { dur: .5, h: [hit(.45, 1, { arc: 1.4 })], sfx: 'swing3', pose: 2, step: .5 } },
  // combat93: two daggers (the pair's moves, models.js plays them as 'dual': STYLE_ANIM), a little narrower than two swords
  dagger2: { block: .45, step: .35, arc: 1.05, anim: 'dual', hit0: .42 * .28, sfx0: 'dual_swing', loop: [{ pose: 4, hand: 'R' }, { pose: 5, hand: 'L' }, { pose: 6, hand: 'R' }, { pose: 7, hand: 'L' }],
    heavy: { dur: .5, h: [hit(.5, 1, { arc: 1.4 })], sfx: 'swing3', pose: 3, ss: 3, step: .5 } },
  // a bow with no arrows (spec 6.2a): a close blow with the bow, like an ordinary weapon
  bowmelee: { block: .4, step: .35, arc: 1.15, hit0: .25 * .3, loop: [{ pose: 0 }, { pose: 1 }, { pose: 4 }, { pose: 3 }],
    heavy: { dur: .44, h: [hit(.45, 1, { arc: 1.3 })], sfx: 'swing3', pose: 2, step: .55 } },
};

// ------------------------------------------------------------------------------------------- the named items (spec 6.2-6.5)
// [spec id, kind, level, spec rarity, he, en, the special's line he / en (or ''), o]   o: tilt {power, atkSpeed, crit}, perk
// (catalog.js itemStats extras), special (fn of the held weapon, below), reward (15.9: never rolled, never on a shelf),
// starter, stub (the special is written down but the game cannot do it yet: phases 6-8)
const N = (id, cat, lvl, rar, he, en, she = '', sen = '', o = {}) => ({ id, cat, lvl, rar, name: L(he, en), sp: she ? L(she, sen) : null, ...o });
export const NAMED = [
  // archer (6.2): Teucer's shelf in Artemis' Grove
  N('arc_shepherd_bow', 'bow', 10, 'common', 'קשת הרועים', "Shepherd's Bow", 'נשק התחלה: מתנה בשבועה הראשונה.', 'Starter weapon: a gift at the first oath.', { starter: 'archer' }),
  N('arc_cretan_bow', 'bow', 15, 'common', 'קשת ציד כרתית', 'Cretan Hunting Bow'),
  N('arc_horn_bow', 'bow', 22, 'rare', 'קשת קרן', 'Horn Bow', '+קריטי', '+Critical chance', { tilt: { crit: 1.35 } }),
  N('arc_scythian_recurve', 'bow', 30, 'rare', 'קשת סקיתית', 'Scythian Recurve', '+מהירות התקפה', '+Attack speed', { tilt: { atkSpeed: 1.35 } }),
  N('arc_war_greatbow', 'greatbow', 35, 'rare', 'קשת מלחמה', 'War Greatbow'),
  N('arc_pandarus_bow', 'bow', 40, 'epic', 'הקשת של פנדרוס', 'Bow of Pandarus', 'החץ הראשון אחרי 3 שניות בלי לירות: +30%.', 'The first arrow after 3 s without shooting: +30%.', { special: 'pandarus' }),
  N('arc_teucer_bow', 'bow', 55, 'epic', 'הקשת של טאוקרוס', 'Bow of Teucer', '+10% נגד יעד שתוקף מישהו אחר.', '+10% against a target attacking someone else.', { special: 'teucer' }),
  N('arc_eurytus_bow', 'bow', 70, 'epic', 'הקשת של אאוריטוס', 'Bow of Eurytus'),
  N('arc_philoctetes_bow', 'bow', 85, 'legendary', 'הקשת של פילוקטטס', 'Bow of Philoctetes', 'הקשת של הרקלס: חצים טבולים בארס ההידרה מרעילים.', "Heracles' bow: arrows dipped in the Hydra's venom poison.", { special: 'venom' }),
  N('arc_odysseus_bow', 'greatbow', 90, 'legendary', 'הקשת של אודיסאוס', 'Bow of Odysseus', 'רק מי שראויה יכולה למתוח אותה: דורשת STR כפול. החץ עובר דרך 12 אויבים.', 'Only the worthy can draw it: twice the STR. Its arrow passes through 12 foes.', { needMul: 2, pierce: 12 }),
  N('arc_artemis_silver_bow', 'bow', 100, 'legendary', 'קשת הכסף של ארטמיס', 'Silver Bow of Artemis', 'סימן הצייד נמשך 4 שניות יותר.', "Hunter's Mark lasts 4 s longer.", { stub: true }),
  N('arc_ladon_bow', 'bow', 130, 'epic', 'הקשת של לאדון', 'Bow of Ladon'),
  N('arc_apollo_golden_bow', 'bow', 160, 'legendary', 'קשת הזהב של אפולו', 'Golden Bow of Apollo', 'חצים מציתים.', 'Arrows set foes alight.', { special: 'ignite' }),
  N('arc_titan_greatbow', 'greatbow', 180, 'legendary', 'קשת הטיטאנים', 'Titan Greatbow'),
  N('arc_eros_bow', 'bow', 200, 'legendary', 'הקשת של ארוס', 'Bow of Eros', '5%: אויב רגיל שנפגע נלחם בשבילך 3 שניות.', '5%: an ordinary foe it hits fights for you for 3 s.', { stub: true }),
  N('arc_orion_starbow', 'bow', 230, 'legendary', 'קשת הכוכבים של אוריון', "Orion's Starbow"),
  N('arc_artemis_moonbow', 'bow', 285, 'legendary', 'קשת הירח של ארטמיס', 'Moonbow of Artemis', 'פרס של שבועת האלים. סימן הצייד על 2 יעדים.', "The Oath of the Gods' reward. Hunter's Mark on 2 targets.", { reward: true, stub: true }),
  // arrows (6.2a): a piece she wears, never spent
  N('arc_bronze_arrows', 'arrows', 1, 'common', 'חיצי ארד', 'Bronze Arrows', 'חצים פשוטים עם ראש ארד.', 'Plain arrows with bronze heads.', { starter: 'archer', arrow: { shaft: '#c8a878', head: '#c8955a', fl: '#efe8d6' } }),
  N('arc_scythian_arrows', 'arrows', 30, 'common', 'חיצים סקיתיים', 'Scythian Arrows', 'ראש ארד משולש: +10% נזק קריטי.', 'Three-bladed bronze heads: +10% critical damage.', { arrow: { shaft: '#8a5a34', head: '#e5b43a', fl: '#2a1a12' } }),
  N('arc_gryphon_arrows', 'arrows', 80, 'common', 'חיצי נוצת גריפון', 'Gryphon-Fletched Arrows', 'עפים מהר יותר ב־25%, טווח +3 מ׳.', 'Fly 25% faster, +3 m range.', { arrow: { shaft: '#a88a5a', head: '#d8d8d8', fl: '#ffe490', glow: '#ffe490' } }),
  N('arc_hydra_arrows', 'arrows', 140, 'common', 'חיצי ארס ההידרה', 'Hydra-Venom Arrows', 'כל פגיעה מרעילה (3 שניות, מתרענן).', 'Every hit poisons (3 s, refreshed).', { arrow: { shaft: '#3a4a2a', head: '#8dff5a', fl: '#3a5a2a', glow: '#8dff5a' } }),
  N('arc_apollo_arrows', 'arrows', 200, 'common', 'חיצי השמש של אפולו', 'Arrows of Apollo', 'פגיעה מציתה; +15% נגד מתים־חיים ויצורי השאול.', 'Hits ignite; +15% against the undead and the creatures of the underworld.', { arrow: { shaft: '#e5b43a', head: '#fff2b0', fl: '#ffd84a', glow: '#ffb24a' } }),
  N('arc_heracles_arrows', 'arrows', 260, 'common', 'החצים של הרקלס', 'Arrows of Heracles', 'עוברים דרך כל האויבים בקו. (מד Break: שלב 8)', 'Pass through every foe in line. (The Break gauge: phase 8)', { arrow: { shaft: '#c89a4a', head: '#8dff5a', fl: '#efe6cf', glow: '#ffd84a' } }),
  // rogue (6.3): Sinon's shelf in the Den of Autolycus
  N('rog_harbor_shiv', 'dagger', 10, 'common', 'סכין הנמל', 'Harbor Shiv', 'נשק התחלה.', 'Starter weapon.', { starter: 'rogue' }),
  N('rog_parazonium', 'dagger', 18, 'common', 'פרזוניום ארד', 'Bronze Parazonium'),
  N('rog_xiphidion', 'dagger', 30, 'rare', 'קסיפידיון', 'Xiphidion'),
  N('rog_autolycus_dagger', 'dagger', 45, 'epic', 'הפגיון של אוטוליקוס', "Autolycus' Dagger", 'כייסות גונבת כפול.', 'Pickpocket steals double.', { stub: true }),
  N('rog_nyx_thorn', 'dagger', 65, 'epic', 'הקוץ של ניקס', 'Thorn of Nyx', 'מארב +15%.', 'Ambush +15%.', { stub: true }),
  N('rog_heel_seeker', 'dagger', 95, 'epic', 'מחפש העקב', 'Heel-Seeker', '+30% נגד מואטים.', '+30% against slowed foes.', { special: 'heel' }),
  N('rog_medea_knife', 'dagger', 130, 'legendary', 'הסכין של מדאה', "Medea's Knife", 'עוד שכבת רעל.', 'One more layer of poison.', { special: 'medea' }),
  N('rog_erebus_fang', 'dagger', 170, 'legendary', 'הניב של ארבוס', 'Fang of Erebus'),
  N('rog_hermes_fang', 'dagger', 215, 'legendary', 'הניב של הרמס', 'Fang of Hermes', 'זינוקים: 20% פחות זמן המתנה.', 'Dashes: 20% shorter cooldown.', { stub: true }),
  N('rog_nyx_eclipse', 'dagger', 270, 'legendary', 'הליקוי של ניקס', 'Eclipse of Nyx', 'התגנבות באמצע קרב: +1 שנייה.', 'Stealth mid-fight: +1 s.', { stub: true }),
  // combat93 (Roy's combat spec 11): eight dagger silhouettes, each with its geometryArchetype (catalog.js GEO: how it reaches and strikes)
  // DAGGER-family weapons like any other (no new class, slot or skill); outside the named windows (solo), at the rogue's outfitter
  N('rog_talon_knuckles', 'dagger', 20, 'rare', 'אגרופני הטפרים', 'Talon Knuckles', 'אגרופן עם שלושה טפרים קצרים: חבטות ושריטות מקרוב.', 'A knuckle guard with three short talons: close punches and rakes.', { solo: true, geo: 'KNUCKLE_CLAW' }),
  N('rog_raptor_claws', 'dagger', 35, 'rare', 'טופרי הדורס', 'Raptor Claws', 'להבים מעוקלים מעל כף היד: גריפות תוקפניות.', 'Hooked blades over the hand: aggressive rakes.', { solo: true, geo: 'KNUCKLE_CLAW' }),
  N('rog_twinfang_punch', 'dagger', 50, 'rare', 'פגיוני האגרוף כפולי הניב', 'Twin-Fang Punch Daggers', 'שני חודים קדימה מאחיזת אגרוף: דקירות.', 'Two forward spikes from a punch grip: thrusts.', { solo: true, geo: 'PUNCH_DAGGER' }),
  N('rog_crescent_wrist', 'dagger', 70, 'epic', 'להב הסהר של פרק היד', 'Crescent Wrist Blade', 'להב מעוקל לאורך האמה: תנועות קרס מעגליות.', 'A curved blade along the forearm: circular hooking strikes.', { solo: true, geo: 'WRIST_CLAW' }),
  N('rog_scorpion_stinger', 'dagger', 90, 'epic', 'עוקץ העקרב', 'Scorpion Stinger', 'פגיון זוויתי עם קרס בגב הלהב: סיום בדקירה.', 'An angular dagger with a hooked back edge: a stabbing finisher.', { solo: true, geo: 'SHORT_BLADE' }),
  N('rog_serpent_fang', 'dagger', 120, 'epic', 'ניב הנחש', 'Serpent Fang', 'להב גלי ואסימטרי, טבול ארס.', 'A rippled, lopsided, poisoned blade.', { solo: true, geo: 'SHORT_BLADE' }),
  N('rog_obsidian_talons', 'dagger', 160, 'legendary', 'טפרי האובסידיאן', 'Obsidian Hand Talons', 'טפרי גביש שחור משובצים בכפפה.', 'Jagged black crystal claws set in a glove.', { solo: true, geo: 'KNUCKLE_CLAW' }),
  N('rog_moon_hook', 'dagger', 200, 'legendary', 'פגיון קרס הירח', 'Moon Hook Dagger', 'קרס בולט ולהב פנימי רחב: מכת קרס וחיתוך חוזר.', 'A pronounced hook and a broad inner edge: a hooking strike and a reverse cut.', { solo: true, geo: 'HOOKED_DAGGER' }),
  N('rog_twin_keres', 'rogPair', 100, 'epic', 'הקרס התאומות', 'Twin Keres'),
  N('rog_hypnos_thanatos', 'rogPair', 200, 'legendary', 'היפנוס ותנאטוס', 'Hypnos and Thanatos', 'אחד מרדים, אחד הורג.', 'One puts to sleep, one kills.', { stub: true }),
  N('rog_nemesis_pair', 'rogPair', 240, 'legendary', 'הזוג של נמסיס', "Nemesis' Pair"),
  N('rog_moirai_shears', 'rogPair', 285, 'legendary', 'המספריים של המוירות', 'Shears of the Moirai', 'פרס של שבועת האלים.', "The Oath of the Gods' reward.", { reward: true }),
  N('rog_knucklebone_charm', 'charm', 10, 'common', 'קמע עצמות הגורל', 'Knucklebone Charm', 'נשק התחלה: +5 LUK.', 'Starter piece: +5 LUK.', { starter: 'rogue', luk: 5 }),
  N('rog_petasos_pin', 'charm', 50, 'common', 'סיכת הפטסוס', 'Petasos Pin', '+מהירות תנועה.', '+Movement speed.', { perk: { speed: 1 } }),
  N('rog_ring_of_gyges', 'charm', 110, 'common', 'הטבעת של גיגס', 'Ring of Gyges', '+30 LUK. (התגנבות +1 ש׳: שלב 7)', '+30 LUK. (Stealth +1 s: phase 7)', { luk: 30, stub: true }),
  N('rog_hades_cap_shard', 'charm', 180, 'common', 'רסיס מהכובע של האדס', "Shard of Hades' Cap", 'מארב +20%.', 'Ambush +20%.', { stub: true }),
  // mage (6.4): Telchis' shelf at the Temple of Hecate
  N('mag_olive_wand', 'wand', 10, 'common', 'שרביט זית', 'Olive Wand', 'נשק התחלה.', 'Starter weapon.', { starter: 'mage', orb: '#cfe8a0' }),
  N('mag_crook_staff', 'staff', 10, 'common', 'מטה רועה', "Shepherd's Crook", 'התחלה חלופית.', 'The other starter.', { orb: '#cfe8a0' }),
  N('mag_laurel_wand', 'wand', 20, 'common', 'שרביט דפנה', 'Laurel Wand', '', '', { orb: '#cfe8a0' }),
  N('mag_torch_staff', 'staff', 25, 'rare', 'מטה הלפיד', 'Torchbearer Staff', 'הלפיד של הקטה.', "Hecate's torch.", { orb: '#a66bff' }),
  N('mag_dodona_wand', 'wand', 35, 'rare', 'שרביט אלון דודונה', 'Dodona Oak Wand', '', '', { orb: '#e8d080' }),
  N('mag_thyrsus', 'staff', 45, 'epic', 'התירסוס של דיוניסוס', 'Thyrsus of Dionysus', '+5% מהירות התקפה לפארטי קרוב.', '+5% attack speed to a nearby party.', { stub: true, orb: '#b06ae8' }),
  N('mag_moonglass_wand', 'wand', 55, 'epic', 'שרביט זכוכית ירח', 'Moonglass Wand', 'צינה: +1 שכבה.', 'Chill: +1 layer.', { special: 'chill', orb: '#9fe8ff' }),
  N('mag_tiresias_staff', 'staff', 70, 'epic', 'המטה של טירסיאס', 'Staff of Tiresias', 'הנבואה נמשכת 4 שניות יותר.', 'The Prophecy lasts 4 s longer.', { stub: true, orb: '#cfe4ff' }),
  N('mag_circe_wand', 'wand', 85, 'legendary', 'השרביט של קירקה', "Circe's Wand", '3%: אויב רגיל הופך לחזרזיר ל־2 שניות.', '3%: an ordinary foe turns into a piglet for 2 s.', { stub: true, orb: '#6aff9a' }),
  N('mag_rod_of_asclepius', 'staff', 100, 'legendary', 'המטה של אסקלפיוס', 'Rod of Asclepius', 'ריפוי +15%.', 'Healing +15%.', { stub: true, orb: '#8dff9a' }),
  N('mag_selene_wand', 'wand', 130, 'epic', 'השרביט של סלנה', "Selene's Wand", '', '', { orb: '#cfe4ff' }),
  N('mag_aeolus_staff', 'staff', 140, 'epic', 'המטה של איאולוס', 'Staff of Aeolus', 'הכדורים הודפים.', 'Its orbs knock foes back.', { special: 'gust', orb: '#dff6ff' }),
  N('mag_prometheus_ember', 'wand', 175, 'legendary', 'הגחלת של פרומתאוס', "Prometheus' Ember", 'בעירה +30%.', 'Burning +30%.', { special: 'ember', orb: '#ff8a3a' }),
  N('mag_key_of_hecate', 'staff', 185, 'legendary', 'המפתח של הקטה', 'Key of Hecate', 'תגובות יסודות +15%.', 'Elemental reactions +15%.', { stub: true, orb: '#a66bff' }),
  N('mag_wand_of_chaos', 'wand', 220, 'legendary', 'שרביט הכאוס', 'Wand of Chaos', '', '', { orb: '#ff2ad8' }),
  N('mag_primordial_staff', 'staff', 240, 'legendary', 'מטה הכאוס הקדמון', 'Staff of Primordial Chaos', '', '', { orb: '#ff2ad8' }),
  N('mag_ouranos_wand', 'wand', 285, 'legendary', 'שרביט אורנוס', 'Wand of Ouranos', 'פרס של שבועת האלים (הקטה). תגובות יסודות +20%.', "The Oath of the Gods' reward (Hecate). Elemental reactions +20%.", { reward: true, stub: true, orb: '#cfe4ff' }),
  N('mag_staff_of_paean', 'staff', 285, 'legendary', 'המטה של פאיאן', 'Staff of Paean', 'פרס של שבועת האלים (אסקלפיוס). ריפוי +20%.', "The Oath of the Gods' reward (Asclepius). Healing +20%.", { reward: true, stub: true, orb: '#fff1b0' }),
  N('mag_orphic_tablet', 'focus', 10, 'common', 'לוח אורפאי', 'Orphic Tablet', 'נשק התחלה: +מאנה.', 'Starter piece: +Mana.', { starter: 'mage', perk: { mp: 1 } }),
  N('mag_selene_orb', 'focus', 40, 'common', 'הכדור של סלנה', "Selene's Orb", '+קריטי.', '+Critical chance.', { perk: { crit: 1 } }),
  N('mag_sibylline_book', 'focus', 90, 'common', 'ספר הסיבילה', 'Sibylline Book', 'פחות זמן המתנה לכישופים.', 'Shorter spell cooldowns.', { stub: true }),
  N('mag_hecate_mirror', 'focus', 160, 'common', 'המראה של הקטה', "Hecate's Mirror", '+נזק יסודות.', '+Elemental damage.', { stub: true }),
  // warrior (6.5): Lykos at the Marathon camp sells these besides the existing warrior's weapons and shields
  N('war_marathon_hoplon', 'shield', 10, 'common', 'הופלון מרתון', 'Marathon Hoplon', 'מגן התחלה: הינשוף הלבן של אתונה על השחור.', "Starter shield: Athens' white owl on black.", { starter: 'warrior', solo: true, perk: { block: 1 } }),
  N('war_kallimachos_dory', 'spear2', 40, 'epic', 'הדורי של קלימכוס', "Kallimachos' Dory", 'החנית של הפולמרך שנפל במרתון.', 'The spear of the polemarch who fell at Marathon.', { solo: true }),
  N('war_heracles_club', 'axe2', 200, 'legendary', 'האלה של הרקלס', "Heracles' Club", 'עץ זית שנעקר עם שורשיו.', 'An olive tree torn up by the roots.', { solo: true }),
  N('war_aegis_of_zeus', 'shield', 285, 'legendary', 'האגיס של זאוס', 'Aegis of Zeus', 'פרס של שבועת האלים.', "The Oath of the Gods' reward.", { reward: true, solo: true, perk: { block: 1, hpRegen: 1 } }),
];
export const NAMED_BY = Object.fromEntries(NAMED.map((x) => [x.id, x]));
export const GRADE_OF = { common: 0, rare: 0, epic: 1, legendary: 2 }; // the spec's rarities on the catalog's three grades
const QUALITY = { common: 1, rare: 1.08, epic: 1, legendary: 1 };
const BLURB = {
  bow: L('קשת עם חצים: יורה מרחוק.', 'A bow: with arrows on, it shoots from afar.'),
  greatbow: L('קשת גדולה: חצים כבדים מטווח רחוק.', 'A greatbow: heavy arrows from long range.'),
  dagger: L('פגיון קל ומהיר.', 'A light, quick dagger.'),
  rogPair: L('זוג להבים תואמים של הנוכל.', "The rogue's matched pair of blades."),
  wand: L('שרביט: כדור קסם קטן, וכישופים במלוא הכוח.', 'A wand: a small magic orb, and spells at full strength.'),
  staff: L('מטה: חבטה וכדור קסם.', 'A staff: a strike and a magic orb.'),
  arrows: L('חצים שלובשים ביד השנייה של הקשת. לא נגמרים.', "Arrows worn in the bow's off hand. They never run out."),
  charm: L('קמע ליד השנייה של הפגיון.', "A charm for the dagger's off hand."),
  focus: L('מוקד ליד השנייה של השרביט.', "A focus for the wand's off hand."),
  shield: L('מגן הופלון עגול.', 'A round hoplite shield.'), spear2: L('חנית דורי ארוכה.', 'A long dory spear.'), axe2: L('אלה כבדה.', 'A heavy club.'),
};
// the arrows' effect on the bow (spec 6.2a)
const ARROW_FX = {
  arc_scythian_arrows: { critMul: 1.1 },
  arc_gryphon_arrows: { speed: 1.25, range: 3 },
  arc_hydra_arrows: { special: { type: 'poison', chance: 1, dps: 5, dur: 3, stacks: 1 } },
  arc_apollo_arrows: { special: { type: 'burn', chance: 1, dps: 7, dur: 3 }, vsUndead: 1.15 },
  arc_heracles_arrows: { pierce: 99 },
};
const SPECIALS = {
  venom: { type: 'poison', chance: .35, dps: 6, dur: 4, stacks: 3 },
  ignite: { type: 'burn', chance: .35, dps: 8, dur: 3 },
  medea: { type: 'poison', chance: .45, dps: 6, dur: 4, stacks: 4 },
  chill: { type: 'chill', chance: .35, slow: .4, dur: 2.5 },
  ember: { type: 'burn', chance: .45, dps: 10.4, dur: 3 },
};
const UNDEAD = /skeleton|shade|ghost|zombie|lich|wraith|undead|keres|spectre|specter|revenant|mummy|hades|cerberus|erinys|lamia/i;
const STARTERS = { archer: ['arc_shepherd_bow', 'arc_bronze_arrows'], rogue: ['rog_harbor_shiv', 'rog_knucklebone_charm'], mage: ['mag_olive_wand', 'mag_orphic_tablet'], warrior: ['war_marathon_hoplon'] };
const MAIN_CAT = { archer: 'bow', rogue: 'dagger', mage: 'wand', warrior: 'sword1' }; // a later tier's gift: the job's main kind at the tier's level
export const JOB_OF_CAT = { bow: 'archer', greatbow: 'archer', arrows: 'archer', dagger: 'rogue', rogPair: 'rogue', charm: 'rogue', wand: 'mage', staff: 'mage', focus: 'mage' };

const sid = (id) => 'sa_' + id;
const baseOf = (id) => parseId(id)?.def.id || null;
const specOf = (id) => { const b = baseOf(id); return b && b.startsWith('sa_') ? NAMED_BY[b.slice(3)] || null : null; };
let installed = false;

// ------------------------------------------------------------------------------------------- the catalog (online only)
export function addJobCatalog() {
  if (installed) return; installed = true;
  for (const [k, C] of Object.entries(JOB_CATS)) CATS[k] = C;
  CATS.rogPair = { ...CATS.dualSword, name: L('זוג להבים', 'Paired Blades'), nameHe: 'צמד להבים' };
  for (const [k, T] of Object.entries(JOB_STYLE_T)) STYLE_T[k] = T;
  STYLE_T.bowmelee = STYLE_T.blade;
  { // combat93: the dual daggers' tempo: their whole combo as long as one dagger's (bisection on catalog.js comboTime)
    const want = comboTime('dagger', TEMPO_FIT.dagger); let lo = .1, hi = 5;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (comboTime('dagger2', m) > want) lo = m; else hi = m; }
    TEMPO_FIT.dagger2 = Math.round((lo + hi) / 2 * 1e3) / 1e3;
  }
  for (const k of ['arrows', 'charm', 'focus']) HERO_SLOT[k] = 'shield';
  Object.assign(UNLOCK, { dagger: 10, bow: 10, greatbow: 35, wand: 10, staff: 10, rogPair: 1, arrows: 1, charm: 10, focus: 10 });
  Object.assign(HANDLING, JOB_HANDLING);
  for (const [k, v] of Object.entries(SHORT)) { UI_IX.cat[k] ||= CATS[k].name; UI_IX.catShort[k] ||= v; }
  EQUIP_TEXT.offKind = L('היד השנייה לוקחת סוג אחד לכל נשק: מגן ליד חרב או גרזן, חצים לקשת, קמע לפגיון, מוקד לשרביט.', 'The off hand takes one kind per weapon: a shield with a sword or an axe, arrows with a bow, a charm with a dagger, a focus with a wand.');
  EQUIP_TEXT.noArrows = L('קשת בלי חצים: מכה מקרוב ובלי סקילי קשת. שימי חצים ביד השנייה.', 'A bow with no arrows: a close blow and no bow skills. Put arrows in your off hand.');
  // the windows: from each named item of a kind to the next one (the rewards never cut a window: they are never rolled)
  const byCat = {};
  for (const x of NAMED) if (!x.solo) (byCat[x.cat] ||= []).push(x);
  for (const list of Object.values(byCat)) {
    const roll = list.filter((x) => !x.reward).sort((a, b) => a.lvl - b.lvl);
    for (const x of list) {
      const i = roll.indexOf(x), max = x.reward ? MAXL : i + 1 < roll.length ? roll[i + 1].lvl - 1 : MAXL;
      addBase(x, Math.max(x.lvl, x.lvl), Math.max(x.lvl, max));
    }
  }
  for (const x of NAMED) if (x.solo) addBase(x, x.lvl, MAXL);
  registerJobModels((id) => (NAMED_BY[id] && JOB_CATS[NAMED_BY[id].cat]?.hands === 'off' ? NAMED_BY[id].cat : null));
  CATALOG.offKind = (id) => { const c = catOf(id); return !!c && c !== 'shield' && CATS[c]?.hands === 'off'; };
  retirePairs(); fitDualGrip(); // combat93: the paired blades retired, the dual daggers' damage fitted (catalog.js)
}
function addBase(x, lvl, max) {
  const id = sid(x.id); if (BASES[id]) return;
  const tilt = { ...(x.tilt || {}) };
  BASES[id] = { id, kind: 'standalone', setId: null, cat: x.cat, lvl, max, family: null, name: x.name,
    desc: x.sp ? L(`${BLURB[x.cat]?.he || ''} ${x.sp.he}`, `${BLURB[x.cat]?.en || ''} ${x.sp.en}`) : BLURB[x.cat] || L('', ''),
    perk: x.perk || null, geo: x.geo || null, quality: QUALITY[x.rar] || 1, tilt, noRoll: !!(x.reward || x.solo || x.cat === 'arrows'), job: JOB_OF_CAT[x.cat] || 'warrior', grade: GRADE_OF[x.rar] | 0, spec: x.id, color: x.arrow?.head || null };
  BASE_IDS.push(id);
  resolve(id);
}
// the piece a hall's outfitter or a gift hands out for this spec item, in its grade (6.2-6.5: epic and legendary are sold so)
export const namedId = (id, lvl) => { const x = NAMED_BY[id]; return x ? makeId(sid(id), lvl ?? x.lvl, GRADE_OF[x.rar] | 0) : null; };

// ------------------------------------------------------------------------------------------- her moves and poses
function addStyles() {
  for (const [k, s] of Object.entries(JOB_STYLE)) {
    if (STYLE[k]) continue;
    buildStyle(k, s);
    STYLE[k] = s;
  }
  const { KEYS, CARRY, DRAW, pose, seq, ARCH_KEYS, ARCH_CARRY, BASH_KEYS, keyHit, keyCut } = POSES;
  // a bow: held in the LEFT hand, the right hand nocks at the grip and draws the string back to the chin, then lets go. The keys
  // turn her side-on and set her feet; models.js bowDraw puts the arms on the line of the shot, the string and the arrow (Roy 05.11),
  // the loose at DRAW's fraction of each move (the move's hit: the arrow leaves then, fire below). The keys are written for a bow in
  // the right hand and mirrored (lefty: the hands swap, the turns flip)
  const flip = (v) => [-v[0], v[1], v[2]];
  const lefty = (k) => {
    const o = { ...k };
    delete o.h; delete o.d; delete o.hl; delete o.dl;
    if (k.h) o.hl = flip(k.h); if (k.d) o.dl = flip(k.d); if (k.hl) o.h = flip(k.hl); if (k.dl) o.d = flip(k.dl);
    for (const c of ['y', 'rz', 'hx', 'hd', 's']) if (c in k) o[c] = -k[c];
    return o;
  };
  const M_REST = { h: [.27, .14, .2], d: [.06, .93, .35], hl: [-.27, .1, .14], dl: [0, -1, .2], y: .1, p: .03, dr: .03, f: .14, b: .12 }; // (the bow's close blow: the sword's hands)
  const B_REST = { hl: [-.3, .18, .28], dl: [.03, .97, .22], h: [.27, .1, .14], d: [0, -1, .2], y: -.1, p: .03, dr: .03, f: .14, b: .12 };
  const A_REST = pose(0, B_REST);
  const A_AIM = { h: [-.02, .62, .55], d: [-.1, .98, .1], y: -1.05, p: .04, dr: .06, f: .24, b: .24 };
  const draw = (h, k = 0) => seq(A_REST, [0, {}],
    [.16, lefty({ ...A_AIM, hl: [-.02, .66, .4], dl: [0, 0, 1], e: 1 })], // up, the arrow laid on the string
    [h - .06, lefty({ hl: [-.05, .68, .14], h: [-.02, .63, .56], dr: .06 + k })], // drawn to the cheek
    [h + .04, lefty({ hl: [-.1, .66, .02], e: 1 })], // loosed: the string hand flies back past the cheek
    [h + .25, lefty({ hl: [-.14, .58, .04] })], [1, A_REST]);
  const loose = (h) => seq(A_REST, [0, lefty({ ...A_AIM, hl: [-.08, .66, .06], dl: [0, 0, 1], dr: .2, p: .1 })], // the charged shot: drawn and low, as the charge left her
    [h + .04, lefty({ hl: [-.14, .66, -.02], dr: .14, e: 1 })], [h + .3, lefty({ hl: [-.16, .58, .02], dr: .08 })], [1, A_REST]);
  const hitAt = (k) => { const h = JOB_STYLE[k].steps[0].h[0][0]; return [h, h, h, JOB_STYLE[k].heavy.h[0][0], h]; };
  DRAW.bow = hitAt('bow'); DRAW.greatbow = hitAt('greatbow');
  KEYS.bow = [draw(DRAW.bow[0]), draw(DRAW.bow[1], .02), draw(DRAW.bow[2], .05), loose(DRAW.bow[3]), draw(DRAW.bow[4], .035)];
  KEYS.greatbow = [draw(DRAW.greatbow[0], .03), draw(DRAW.greatbow[1], .04), draw(DRAW.greatbow[2], .07), loose(DRAW.greatbow[3]), draw(DRAW.greatbow[4], .055)];
  const M_WALK = { h: [.27, .16, .16], d: [.1, .9, .4], hl: [-.27, .1, .1], dl: [0, -1, .2], y: .05, p: .03 }, M_RUN = { h: [.3, .2, .02], d: [.12, .7, -.7], hl: [-.28, .12, .1], dl: [0, -1, .2], y: 0, p: 0 };
  CARRY.bow = { rest: A_REST, walk: pose(0, { hl: [-.3, .19, .26], dl: [.04, .96, .26], h: [.27, .1, .1], d: [0, -1, .2], y: -.05, p: .03 }), run: pose(0, { hl: [-.31, .13, .1], dl: [-.08, .36, .93], h: [.28, .12, .1], d: [0, -1, .2], y: 0, p: 0 }) };
  CARRY.bow.block = CARRY.bow.rest;
  CARRY.greatbow = { ...CARRY.bow, rest: pose(0, { ...B_REST, hl: [-.3, .3, .26], dl: [.03, .98, .18] }) };
  CARRY.bowmelee = { rest: pose(0, M_REST), walk: pose(0, M_WALK), run: pose(0, M_RUN) };
  CARRY.bowmelee.block = CARRY.bowmelee.rest;
  // a wand: flicked at the foe, the focus floating by the open left hand
  const W_REST = pose(0, { h: [.3, .14, .22], d: [.12, -.15, .98], hl: [-.3, .2, .24], dl: [-.1, .4, .9], y: .05, p: .03, dr: .03, f: .13, b: .12 });
  const flick = (s) => seq(W_REST, [0, {}],
    [.25, { h: [.34 * s, .6, -.04], d: [.2 * s, .9, -.35], y: .45 * s, p: -.04, eu: .6 }],
    [.45, { h: [.12, .48, .58], d: [0, .12, 1], y: -.4 * s, p: .1, dr: .08, f: .22, b: .16, eu: 0, e: 1 }],
    [.7, { h: [.13, .46, .55] }], [1, W_REST]);
  KEYS.wand = [flick(1), flick(-.6), seq(W_REST, [0, {}],
    [.3, { h: [.18, .95, .1], d: [0, 1, -.15], hl: [-.2, .7, .3], dl: [0, .9, .3], p: -.12, j: .04 }],
    [.5, { h: [.12, .44, .62], d: [0, -.1, 1], hl: [-.16, .44, .55], dl: [0, -.1, 1], p: .18, dr: .14, f: .3, b: .22, j: 0, e: 1 }],
    [.75, { h: [.13, .42, .6] }], [1, W_REST]), flick(.6)];
  [.45, .45, .5, .45].forEach((h, i) => keyHit(KEYS.wand[i], h));
  CARRY.wand = { rest: W_REST, walk: pose(0, { h: [.3, .14, .2], d: [.12, -.25, .96], hl: [-.3, .18, .2], dl: [-.1, .3, .95], y: .05, p: .03 }) };
  CARRY.wand.run = CARRY.wand.walk; CARRY.wand.block = W_REST;
  // the wand's bash: a short jab with the wand's head
  const bash = (h) => seq(W_REST, [0, {}], [h * .55, { h: [.3, .42, .08], d: [.1, .1, .99], y: .45, p: .02, dr: .06, eu: .3, e: 1 }],
    [h, { h: [.1, .44, .64], d: [-.04, .05, 1], y: -.35, p: .16, dr: .1, hz: .09, f: .26, b: .2, eu: 0, e: 1 }],
    [h + .2, { h: [.12, .43, .58], y: -.25 }], [1, W_REST]);
  BASH_KEYS.wand = [bash(JOB_STYLE.wand.steps[0].h[0][0])];
  // a dagger: low and forward; two jabs, then two quick stabs (until motion221: a slash right to left, the reverse cut, two stabs)
  // combat81 (Roy 11.11: "a real motion right-to-left, then left-to-right (alternating) for characters with faster attacks"; spec 5:
  // "single dagger: quick close slash -> reverse cut -> stab"): a compact forehand slash (drawn back by the right shoulder, across her
  // front at the blow, through to the left) and its mirror, the whole body turning with them (models.js BODY_SWING)
  const K_REST = pose(0, { h: [.28, .18, .24], d: [.1, -.15, .98], hl: [-.28, .16, .16], dl: [0, -1, .2], y: .1, p: .08, dr: .08, f: .16, b: .16 });
  // motion221 (Roy 21.11: "dagger basic attacks should be a stab, a forward jab, and the hand must point the right way"): the two
  // slashes are now two jabs (a chest-high one, then a low one to the gut): the fist drawn back by the ribs, point forward, then
  // driven straight out with the right shoulder, the blade on the forearm's line (d along shoulder -> hand), and back. The stab
  // pair (moves 3 and 4, and the heavy blow) keeps its timing; its blade now lies on the arm's line too. Hit frames unchanged.
  KEYS.dagger = [
    seq(K_REST, [0, {}], [.15, { h: [.32, .42, -.04], d: [.02, .1, 1], y: .42, p: -.02, dr: .06, f: .18, b: .22, e: 1 }],
      [.35, { h: [.08, .5, .7], d: [-.14, -.1, .98], y: -.32, p: .16, dr: .1, f: .32, b: .22, hz: .09, e: 1 }],
      [.52, { h: [.09, .49, .66], y: -.28, p: .15 }], [1, K_REST]),
    seq(K_REST, [0, {}], [.15, { h: [.3, .28, -.02], d: [.02, .18, .98], y: .36, p: .04, dr: .08, f: .2, b: .22, e: 1 }],
      [.35, { h: [.06, .36, .68], d: [-.14, -.22, .96], y: -.38, p: .22, dr: .14, f: .36, b: .24, hz: .1, e: 1 }],
      [.52, { h: [.07, .36, .64], y: -.32, p: .2 }], [1, K_REST]),
    seq(K_REST, [0, {}], [.15, { h: [.3, .38, -.02], d: [.02, .1, 1], y: .4 }], [.3, { h: [.08, .44, .66], d: [-.14, -.12, .98], y: -.45, p: .16, f: .3, b: .2, e: 1 }], [.45, { h: [.3, .34, .02], d: [.02, .14, .99], y: .35 }],
      [.6, { h: [.06, .32, .68], d: [-.14, -.24, .96], y: -.55, p: .22, dr: .14, f: .38, b: .26, hz: .1, e: 1 }], [.8, { h: [.07, .32, .64] }], [1, K_REST]),
  ];
  // the dagger's archetypes (ARCH_KEYS): a punch dagger and two claws held in the fist, knuckles forward; a hooked dagger
  const F_REST = pose(0, { h: [.24, .32, .3], d: [0, .3, .95], hl: [-.2, .34, .3], dl: [0, .3, .95], y: .25, p: .08, dr: .08, f: .16, b: .16 });
  ARCH_KEYS.PUNCH_DAGGER = { dagger: [
    seq(F_REST, [0, {}], [.18, { h: [.27, .34, .1], y: .5, p: .02, dr: .1, e: 1 }], [.35, { h: [.1, .4, .72], d: [0, .05, 1], y: -.35, p: .18, hz: .1, f: .3, b: .2, e: 1 }], [.55, { h: [.13, .38, .62], y: -.25 }], [1, F_REST]),
    seq(F_REST, [0, {}], [.18, { h: [.3, .26, .08], y: .45, dr: .14, p: .06, e: 1 }], [.35, { h: [.08, .22, .7], d: [0, -.1, 1], y: -.45, p: .26, dr: .2, hz: .12, f: .32, b: .22, e: 1 }], [.55, { h: [.12, .25, .6], y: -.3 }], [1, F_REST]),
    seq(F_REST, [0, {}], [.15, { h: [.26, .34, .14], y: .4 }], [.3, { h: [.1, .4, .7], d: [0, 0, 1], y: -.35, p: .16, hz: .08, f: .28, b: .2, e: 1 }], [.45, { h: [.24, .28, .2], y: .35, p: .08, dr: .14 }],
      [.6, { h: [.08, .56, .62], d: [0, .45, .9], y: -.4, p: .1, dr: .06, hz: .12, f: .34, b: .24, j: .03, e: 1 }], [.8, { h: [.1, .5, .55], j: 0 }], [1, F_REST]),
  ] };
  ARCH_KEYS.KNUCKLE_CLAW = { dagger: [
    seq(F_REST, [0, {}], [.17, { h: [.45, .44, .22], d: [.6, .2, .78], y: .55, p: 0, dr: .08, e: 1 }], [.35, { h: [.04, .38, .58], d: [-.5, -.1, .86], y: -.3, p: .16, dr: .12, hz: .08, f: .28, b: .2, e: 3 }], [.52, { h: [-.2, .34, .42], d: [-.9, -.2, .38], y: -.6, p: .18, e: 1 }], [1, F_REST]),
    seq(F_REST, [0, {}], [.17, { h: [-.18, .44, .32], d: [-.7, .2, .68], y: -.6, p: .05, dr: .08, e: 1 }], [.35, { h: [.18, .38, .56], d: [.45, -.1, .88], y: .2, p: .14, dr: .12, hz: .07, f: .28, b: .2, e: 3 }], [.52, { h: [.42, .36, .36], d: [.9, -.15, .4], y: .6, p: .1, e: 1 }], [1, F_REST]),
    seq(F_REST, [0, {}], [.14, { h: [.32, .62, .3], d: [.3, .6, .74], y: .45, p: -.04, eu: .4 }], [.3, { h: [-.02, .26, .55], d: [-.4, -.5, .76], y: -.4, p: .22, dr: .16, hz: .08, f: .3, b: .22, eu: 0, e: 3 }], [.45, { h: [-.14, .24, .44], d: [-.6, -.3, .74], y: -.55, p: .2 }],
      [.6, { h: [.22, .5, .52], d: [.5, .4, .76], y: .35, p: .1, dr: .1, hz: .1, f: .32, b: .22, e: 3 }], [.78, { h: [.36, .56, .36], d: [.7, .5, .5], y: .55, p: .06, e: 1 }], [1, F_REST]),
  ] };
  ARCH_KEYS.WRIST_CLAW = { dagger: [
    seq(F_REST, [0, {}], [.17, { h: [.46, .5, .14], d: [.7, .1, .7], y: .6, p: -.02, dr: .08, eu: .6, e: 1 }], [.35, { h: [.06, .46, .6], d: [-.6, 0, .8], y: -.35, p: .14, dr: .12, hz: .07, f: .28, b: .2, eu: .45, s: -.18, e: 3 }], [.55, { h: [-.22, .42, .38], d: [-.95, 0, .3], y: -.7, p: .14, s: -.25, e: 1 }], [1, F_REST]),
    seq(F_REST, [0, {}], [.17, { h: [-.2, .48, .3], d: [-.75, .1, .65], y: -.7, p: .04, dr: .08, eu: .3, s: -.15, e: 1 }], [.35, { h: [.2, .46, .56], d: [.55, 0, .83], y: .25, p: .12, dr: .12, hz: .06, f: .28, b: .2, s: .12, e: 3 }], [.55, { h: [.46, .44, .3], d: [.95, 0, .3], y: .65, p: .08, s: .18, e: 1 }], [1, F_REST]),
    seq(F_REST, [0, {}], [.15, { h: [.42, .3, .18], d: [.7, -.1, .7], y: .5, dr: .16, eu: .3 }], [.3, { h: [.02, .24, .56], d: [-.6, -.2, .77], y: -.4, p: .22, dr: .2, hz: .08, f: .3, b: .22, e: 3 }], [.45, { h: [-.16, .3, .42], d: [-.8, 0, .6], y: -.6, p: .16, dr: .14 }],
      [.6, { h: [.2, .54, .52], d: [.6, .4, .7], y: .3, p: .08, dr: .08, hz: .1, f: .32, b: .22, eu: .5, e: 3 }], [.8, { h: [.4, .58, .32], d: [.8, .5, .3], y: .6, e: 1 }], [1, F_REST]),
  ] };
  ARCH_KEYS.HOOKED_DAGGER = { dagger: [
    seq(K_REST, [0, {}], [.18, { h: [.38, .44, .58], d: [.4, .1, .91], y: .45, p: .08, dr: .08, f: .24, b: .2, e: 1 }], [.35, { h: [.04, .38, .46], d: [-.55, -.05, .83], y: -.3, p: .16, dr: .12, hz: .02, f: .26, b: .2, e: 3 }], [.55, { h: [-.16, .32, .28], d: [-.85, -.1, .5], y: -.6, p: .12, hz: -.03, e: 1 }], [1, K_REST]),
    seq(K_REST, [0, {}], [.17, { h: [-.16, .44, .32], d: [-.75, .3, .58], y: -.6, p: .06, dr: .08, e: 1 }], [.35, { h: [.16, .4, .56], d: [.45, -.05, .9], y: .2, p: .14, dr: .1, hz: .06, f: .3, b: .2, e: 3 }], [.52, { h: [.4, .36, .38], d: [.88, -.15, .45], y: .6, p: .1, e: 1 }], [1, K_REST]),
    seq(K_REST, [0, {}], [.14, { h: [.36, .42, .5], d: [.4, .1, .9], y: .4 }], [.3, { h: [.02, .36, .44], d: [-.55, -.05, .83], y: -.35, p: .16, dr: .12, f: .26, b: .2, e: 3 }], [.45, { h: [.26, .32, .1], d: [0, 0, 1], y: .35, p: .08 }],
      [.6, { h: [.07, .32, .66], d: [-.05, -.1, 1], y: -.5, p: .22, dr: .14, f: .38, b: .26, hz: .1, e: 1 }], [.8, { h: [.08, .32, .62] }], [1, K_REST]),
  ] };
  CARRY.dagger = { rest: K_REST, walk: pose(0, { h: [.28, .16, .2], d: [.1, -.3, .95], hl: [-.28, .14, .14], dl: [0, -1, .2], y: .05, p: .05 }) };
  CARRY.dagger.run = CARRY.dagger.walk; CARRY.dagger.block = pose(0, { h: [.12, .45, .3], d: [-.7, .6, .3], hl: [-.24, .3, .2], dl: [0, -1, .2], y: .2, p: .05, dr: .06, f: .14, b: .18 });
  {
    const walk = pose(0, { h: [.24, .3, .26], d: [0, .3, .95], hl: [-.2, .32, .26], dl: [0, .3, .95], y: .15, p: .06 }), fist = { rest: F_REST, walk, run: walk, block: CARRY.dagger.block };
    for (const a of ['PUNCH_DAGGER', 'KNUCKLE_CLAW', 'WRIST_CLAW']) ARCH_CARRY[a] = { dagger: fist };
  }
  // the loop's four moves: the two slashes hit at .35, the stab pair split into its two thrusts (moves 3 and 4)
  for (const K of [KEYS.dagger, ...['PUNCH_DAGGER', 'KNUCKLE_CLAW', 'WRIST_CLAW', 'HOOKED_DAGGER'].map((a) => ARCH_KEYS[a]?.dagger)]) if (K) {
    keyHit(K[0], .35); keyHit(K[1], .35); K[3] = keyCut(K[2], 0, .45, .3); K[4] = keyCut(K[2], .45, 1, .6);
  }
  // a staff: the polearm's moves and carries, its grip kept between 45% and 90% of the haft (key 17) and flagged a staff (27);
  // move 7: the third blow's orb (the polearm's move 2)
  const GRIP = [.45, .9], staffKey = (k) => { const o = k.slice(); if (o[17] === o[17]) o[17] = Math.max(GRIP[0], Math.min(GRIP[1], o[17])); o[27] = 1; return o; };
  KEYS.staff = KEYS.polearm.map((K) => keyHit(K.map(staffKey), K.kh)); KEYS.staff[7] = keyHit(KEYS.staff[2].map((k) => k.slice()), .45);
  CARRY.staff = Object.fromEntries(Object.entries(CARRY.polearm).map(([n, k]) => [n, staffKey(k)]));
  // a bow held with no arrows: the sword's cuts
  KEYS.bowmelee = KEYS.blade;
}

// ------------------------------------------------------------------------------------------- sounds (audio.js addSfx)
function addSounds() {
  addSfx('bow_draw', { rv: .15, gap: .1, f(A, t, o) { const sp = Math.max(.6, Math.min(2, o.sp || 1)); A.nz(t + .04, { type: 'bandpass', q: 6, fc: [[0, 700], [.3 / sp, 1500]], a: .08 / sp, d: .32 / sp, v: .07 }); A.tone(t + .05, { w: 'triangle', fc: [[0, 180], [.3 / sp, 240]], a: .05, d: .3 / sp, v: .03 }); } });
  addSfx('bow_twang', { rv: .25, gap: .04, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.16, 150]], a: .002, d: .22, v: .2, vib: [0, 28, .02] }); A.tone(t, { w: 'sawtooth', fc: [[0, 660], [.1, 300]], a: .002, d: .1, v: .05, filt: ['lowpass', 2200, 1] }); A.nz(t + .01, { type: 'highpass', fc: [[0, 3000], [.25, 6000]], d: .22, v: .07 }); } });
  addSfx('wand_cast', { rv: .4, gap: .08, f(A, t) { for (let i = 0; i < 3; i++) A.tone(t + i * .035, { f: 880 * Math.pow(1.335, i), a: .004, d: .22, v: .05 }); A.tone(t, { w: 'sine', fc: [[0, 420], [.18, 980]], a: .01, d: .2, v: .07 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2500], [.2, 5000]], d: .2, v: .04 }); } });
  addSfx('arrow_hit', { rv: .15, gap: .03, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, f: 900, a: .001, d: .07, v: .22 }); A.tone(t, { fc: [[0, 220], [.08, 110]], a: .001, d: .09, v: .14 }); } });
  addSfx('orb_hit', { rv: .4, gap: .03, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 1200], [.25, 500]], a: .002, d: .28, v: .09 }); A.nz(t, { type: 'highpass', fc: [[0, 4000], [.3, 8000]], d: .25, v: .06 }); } });
}
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };

// ------------------------------------------------------------------------------------------- install (online only)
export function installJobArms(g, { ui } = {}) {
  addJobCatalog(); addStyles(); addSounds();
  const toast = (x, ms = 3200) => ui?.toast?.(typeof x === 'string' ? x : t(x), ms);
  const H = () => g.hero, J = () => g.jobs;
  setGripJob(() => (isAdmin() ? null : g.jobs?.active || '')); // ('' = no job yet: no second weapon; null = an admin, every job's grip: gmcmds, Roy 19.11) // combat93: the level-70 grips are the warrior's and the rogue's (catalog.js offWeaponRule)
  const offOf = (hero) => hero?.gear?.shield || null;
  const arrowsOn = (hero = H()) => { const c = catOf(hero?.weapon); return (c === 'bow' || c === 'greatbow') && catOf(offOf(hero)) === 'arrows'; };
  const arrowSpec = (hero = H()) => (arrowsOn(hero) ? specOf(offOf(hero)) : null);

  // ---- the weapon as held (rpg.js Hero.W): a bow with no arrows hits close (6.2a); the arrows' and the named items' effects
  const D = Object.getOwnPropertyDescriptor(Hero.prototype, 'W');
  Object.defineProperty(Hero.prototype, 'W', { configurable: true, get() {
    const w = D.get.call(this); if (!w) return w;
    const c = catOf(this.weapon), C = CATS[c];
    if (!C || !(JOB_CATS[c] || c === 'rogPair' || specOf(this.weapon))) return w;
    const off = offOf(this), key = off + '|' + this.weapon;
    if (this._jWb === w && this._jWk === key) return this._jW;
    const x = specOf(this.weapon), A = (c === 'bow' || c === 'greatbow') && catOf(off) === 'arrows' ? ARROW_FX[baseOf(off)?.slice(3)] || {} : null;
    const o = { ...w, specials: [...(w.specials || [])], job: JOB_OF_CAT[c] || null };
    if ((c === 'bow' || c === 'greatbow') && !A) { o.style = 'bowmelee'; o.reach = 2.2; o.cleave = 2; o.noArrows = true; o.dmg = bowAloneDmg(w.dmg, bowRatio(C, w.speed)); } // (6.2a, Roy 09.11 "a bow alone must be really weak": its blow in a sword's cadence, times BOW_OWN (weaponstats.js: 15%); with arrows the blow is the whole w.dmg as ever)
    if (A) { o.ranged = true; if (A.range) o.reach = w.reach + A.range; if (A.critMul) o.specials.push({ type: 'crit', mult: 1.75 * A.critMul }); if (A.special) o.specials.push({ ...A.special }); o.shotSpeed = A.speed || 1; if (A.pierce) o.pierce = A.pierce; o.vsUndead = A.vsUndead || 0; }
    if (c === 'wand') o.ranged = true;
    if (x?.special && SPECIALS[x.special]) o.specials.push({ ...SPECIALS[x.special] });
    if (x?.pierce) o.pierce = Math.max(o.pierce || 0, x.pierce);
    if (x?.special) o.jobSpecial = x.special;
    if (x?.orb) o.orbColor = x.orb;
    this._jWb = w; this._jWk = key; this._jW = o;
    return o;
  } });

  // ---- the off hand's own kind (catalog.js shieldAllowed; rpg.js wear says why it was refused)
  const wear0 = Hero.prototype.wear;
  Hero.prototype.wear = function (id, slot) {
    const r = wear0.call(this, id, slot);
    if (!r && id && GEAR[id]?.slot === 'shield' && (this.lastRefusal === 'noShieldTwo' || this.lastRefusal === 'noShieldPair')) {
      const c = catOf(this.weapon), oc = catOf(id);
      if (CATS[c]?.offs || (oc && oc !== 'shield')) this.lastRefusal = 'offKind';
    }
    return r;
  };

  // ---- the jobs' hooks (jobs.js): arrows on, a charm's LUK, the Bow of Odysseus' double need, the starter pieces
  const hookJobs = () => {
    const j = J(); if (!j || j._arms) return; j._arms = true;
    j.arrowsOn = () => arrowsOn();
    j.gearStat = (k) => (k === 'luk' ? (specOf(offOf(H()))?.luk || 0) : 0);
    j.needMul = (id) => specOf(id)?.needMul || 1;
    const adv = j.advance;
    j.advance = async (jobId, path) => {
      const before = j.active ? { job: j.active, tier: j.tier } : null;
      const r = await adv(jobId, path);
      if (r?.ok) giveStarters(jobId, before);
      return r;
    };
  };
  hookJobs();
  function giveStarters(jobId, before) {
    const hero = H(); if (!hero) return;
    const tier = (g.onlineStats?.jobs?.[jobId]?.tier) || (J()?.active === jobId ? J().tier : 1) || 1;
    const first = !before || (before.job !== jobId && tier === 1);
    const got = [];
    if (first) for (const id of STARTERS[jobId] || []) { const it = namedId(id); if (it && resolve(it)) { g.give?.(it, 1); got.push(it); } } // (resolve: a catalog id exists only once registered; main.js give looks in WEAPONS / GEAR)
    else { const lvl = TIER_LEVEL[Math.min(5, tier)] || hero.level, b = baseAtLevel(MAIN_CAT[jobId], lvl); const it = b && makeId(b, lvl, 0); if (it && resolve(it)) { g.give?.(it, 1); got.push(it); } }
    // the first oath of the very first job: she holds them at once (spec 18.2 "a starter item at every advancement")
    if (first && (!before || before.equip) && got.length) { // (and a job taken at Chiron in place of the active one: her old weapon is another job's now)
      for (const it of got) {
        if (WEAPONS[it] || (CATALOG.resolve && resolve(it)?.style)) { if (g.player?.equip) g.player.equip(it); else hero.setWeapon?.(it); }
      }
      for (const it of got) if (GEAR[it]) { hero.wear?.(it); }
      g.player?.wearGear?.(); g.syncHud?.(true);
    }
    if (got.length) toast(L(`קיבלת ${got.length > 1 ? 'פריטי התחלה' : 'פריט התחלה'}: ${got.map((id) => resolve(id)?.name?.he || id).join(', ')}`, `Starter ${got.length > 1 ? 'pieces' : 'piece'}: ${got.map((id) => resolve(id)?.name?.en || id).join(', ')}`), 5000);
  }
  g.jobArms = { arrowsOn, arrowSpec, namedId, specOf, NAMED, NAMED_BY, giveStarters, hookJobs, baseAtLevel: (c, l) => baseAtLevel(c, l) };

  // ---- situational multipliers on a blow (passives.js ItemRuntime.pre, which knows the foe): Heel-Seeker, Pandarus, Apollo
  let items = g.items;
  const wrapItems = (v) => {
    if (!v || v._jobArms) return; v._jobArms = true;
    const pre = v.pre.bind(v);
    v.pre = (e, info = {}) => {
      const P = pre(e, info), W = H()?.W; if (!W) return P;
      let k = 1;
      if (W.jobSpecial === 'heel' && e && ((e.slowT || 0) > 0 || (e.slow || 0) > 0)) k *= 1.3;
      if (W.vsUndead && e && UNDEAD.test(e.type || '')) k *= W.vsUndead;
      if (info.pandarus) k *= 1.3;
      return k === 1 ? P : { ...P, mul: P.mul * k };
    };
  };
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => items, set: (v) => { items = v; wrapItems(v); } });
  wrapItems(items);

  // ---- the ranged basic blow (spec 6.1): aimed at the start of the move, loosed on its hit frame
  const startMove0 = Player.prototype.startMove;
  Player.prototype.startMove = function (st, i, ctl, mv, moving, cm = 1) {
    const W = this.hero?.W, ranged = st?.ranged && W?.ranged && this === g.player;
    const r = startMove0.call(this, st, i, ctl, mv, moving, cm);
    if (ranged) {
      const am = ctl?.aim ? g.mouseAim?.((W.reach || 8) + 1) || g.assistAim?.((W.reach || 8) + 1) : null; // (Roy 05.11: the controller / Keyboard only: the aim assist's target, aimassist.js)
      // Roy 03.11: Mouse and keyboard: the foe under the cursor, else the shot flies at the cursor (mouseaim.js)
      const e = am ? am.foe : pickTarget(this, (W.reach || 8) + 1);
      this._shotTgt = e; this._shotAimed = !!am; if (e && !ctl?.aim) this.atkFace = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      this.stepD = 0;
    }
    return r;
  };
  const playerHit0 = g.playerHit;
  g.playerHit = (p, combo, h, ev) => {
    const x = h?.[2];
    if (p === g.player && !ev && (x?.orb || (x?.shot && p.hero?.W?.ranged))) { fire(p, h[1], x); return true; }
    const any = playerHit0(p, combo, h, ev);
    if (p === g.player && g.dummies?.length) { if (!ev) meleeDummies(p, combo, h); else for (const T of ev.list) if (T.kind === 'd') meleeDummies(p, combo, h, T.o); } // (combat93: a swept blow strikes the dummies it touched, main.js combatSweep)
    return any;
  };
  const alive = (e) => e && !e.dead && e.state !== 'spawn' && !e.hidden;
  function pickTarget(p, range) {
    let best = null, bs = Infinity;
    const cands = [...(g.enemies || []), ...(g.dummies || [])];
    for (const e of cands) {
      if (!alive(e) || e.noAim) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d > range) continue;
      let da = Math.abs(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - p.facing) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
      const s = d + da * 9 + (da > 1.2 ? 30 : 0); if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  const shots = []; let shotsOn = false, lastShot = -9, shotSerial = 0;
  const meshCache = new Map();
  const meshFor = (kind, o) => { const k = kind + JSON.stringify(o); if (!meshCache.has(k)) meshCache.set(k, kind === 'orb' ? orbMesh(o.color, o.r) : arrowMesh(o)); return meshCache.get(k).clone(); };
  const tmpV = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1);
  function fire(p, mul, x) {
    const hero = p.hero, W = hero.W, cm = p.charged ? p.chargeMul || 1 : 1, orb = !!x.orb && !x.shot;
    const range = (W.reach || 8) + (orb ? 1 : 2), speed = (orb ? 20 : 40) * (W.shotSpeed || 1);
    let e = alive(p._shotTgt) ? p._shotTgt : p._shotAimed ? null : pickTarget(p, range); // (_shotAimed: aimed with the mouse, never homed on another foe)
    const y0 = p.pos.y + (orb ? 1.25 : 1.4), fx = Math.sin(p.facing), fz = Math.cos(p.facing);
    const pos = new THREE.Vector3(p.pos.x + fx * .55, y0, p.pos.z + fz * .55);
    const nk = !orb && p.rig?._bowS?.arrow; // (Roy 05.11: the arrow on her string flies on from where it lies: models.js bowDraw)
    if (nk?.visible && nk.parent) { nk.updateWorldMatrix(true, false); nk.getWorldPosition(pos); }
    const aimAt = (q) => tmpV.set(q.pos.x, q.pos.y + ((q.T?.height || 2) * .55), q.pos.z);
    const dir = e ? aimAt(e).sub(pos).normalize() : new THREE.Vector3(fx, 0, fz);
    const A = arrowSpec(hero);
    if (!orb) g.onArrowShot?.(p); // (WEAPONS 200, only with ?weapons200=1: its arrows are counted, 1 a shot: js/weapons200/play.js)
    const mesh = orb ? meshFor('orb', { color: W.orbColor || (W.element === 'fire' ? '#ff8a3a' : '#9ff0ff'), r: x.orb === 2 ? .2 : .14 }) : meshFor('arrow', A?.arrow || {});
    mesh.position.copy(pos); mesh.quaternion.setFromUnitVectors(FWD, dir); g.scene?.add(mesh); // (its head, +z, along the flight)
    let pierce = orb ? 0 : Math.max(x.pierce ? x.pierce - 1 : 0, W.pierce ? W.pierce - 1 : 0);
    // the Bow of Pandarus: the first arrow after 3 s of quiet hits 30% harder
    const pand = W.jobSpecial === 'pandarus' && (g.time ?? 0) - lastShot > 3; lastShot = g.time ?? 0;
    shots.push({ mesh, pos, dir, speed, tgt: e, left: range + 4, pierce, hit: new Set(), at0: g.time, id: ++shotSerial, mul: mul * cm, heavy: !!x.heavy || cm > 1, ch: cm > 1, orb, from: p.pos.clone(), pand, t: 0, gust: W.jobSpecial === 'gust' });
    sfx(orb ? 'wand_cast' : 'bow_twang', { vol: 1.2 });
    if (orb && g.fx) g.fx.spawn(pos, 6, { colors: [W.orbColor || '#9ff0ff', '#ffffff'], speed: 1.5, life: .3, gravity: 0, size: .1 });
    if (!shotsOn) { shotsOn = true; g.updaters?.push({ fn: tick }); }
  }
  function tick(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.t += dt;
      if (alive(s.tgt) && !s.hit.has(s.tgt)) { const want = tmpV.set(s.tgt.pos.x, s.tgt.pos.y + ((s.tgt.T?.height || 2) * .55), s.tgt.pos.z).sub(s.pos).normalize(); s.dir.lerp(want, Math.min(1, dt * (s.orb ? 9 : 6))).normalize(); }
      const step = s.speed * dt, ox = s.pos.x, oy = s.pos.y, oz = s.pos.z; s.pos.addScaledVector(s.dir, step); s.left -= step; // (combat93: ox..oz, the step's start: the hit test sweeps the whole step, spec 7.2)
      s.mesh.position.copy(s.pos); s.mesh.quaternion.setFromUnitVectors(FWD, s.dir);
      if (s.orb) s.mesh.rotation.z += dt * 8;
      let done = s.left <= 0;
      const gy = g.world?.ground?.(s.pos.x, s.pos.z); if (gy != null && s.pos.y < gy + .05) done = true;
      if (!done) for (const e of [...(g.enemies || []), ...(g.dummies || [])]) {
        if (!alive(e) || s.hit.has(e)) continue;
        const r = hitR(e) + (s.orb ? .45 : .3), hy = Math.max(e.T?.height || 2, hitH(e)); // (its hitbox, Roy 13.11 hitbox.js)
        // combat93 (spec 7.2 "continuous hit tests: ray / sweep from old position to new"): the closest point of this step's segment, so a
        // fast arrow at a low frame rate cannot pass through a small foe between two frames
        const sx = s.pos.x - ox, sz = s.pos.z - oz, L2 = sx * sx + sz * sz, u = L2 > 1e-9 ? Math.max(0, Math.min(1, ((e.pos.x - ox) * sx + (e.pos.z - oz) * sz) / L2)) : 1;
        const cx = ox + sx * u, cz = oz + sz * u, cy = oy + (s.pos.y - oy) * u;
        if (Math.hypot(e.pos.x - cx, e.pos.z - cz) > r || cy < e.pos.y - .3 || cy > e.pos.y + hy + .4) continue;
        s.hit.add(e); land(s, e);
        if (s.pierce-- <= 0) { done = true; break; }
      }
      if (done) { s.mesh.removeFromParent(); shots.splice(i, 1); }
    }
    if (!shots.length) { shotsOn = false; return false; }
  }
  function land(s, e) {
    const extra = { fin: s.heavy, knock: s.gust ? 1.6 : s.orb ? .3 : .15, shot: !s.orb, orb: s.orb, fam: s.orb ? 'magic' : 'arrow', hitEv: 's' + s.id, impactAt: g.time, launchAt: s.at0 ?? null, pandarus: s.pand, ...(s.ch ? { charged: true } : {}) }; // (charged: charge65, the Kneeling Shot's lesson counts it: kneelshot.js)
    if (e.dummy) e.struck(s, extra); else g.basicHit?.(e, s.mul, s.heavy, s.from, extra);
    sfx(s.orb ? 'orb_hit' : 'arrow_hit', { vol: 1 });
    if (g.fx) g.fx.spawn(s.pos.clone(), s.orb ? 12 : 6, { colors: s.orb ? [H()?.W?.orbColor || '#9ff0ff', '#ffffff'] : ['#e8d8b8', '#ffffff'], speed: s.orb ? 3 : 2, life: .3, gravity: s.orb ? 0 : 6, size: .1 });
  }
  // a pandarus shot reaches the item runtime through info (main.js hitEnemy's info has no field for it: the extra carries it)
  const basic0 = g.basicHit;
  if (basic0) g.basicHit = (e, mul, heavy, from, extra = {}) => { if (extra.pandarus) { const it = g.items, pre = it?.pre; if (it && pre) { it.pre = (a, info) => pre(a, { ...info, pandarus: true }); try { return basic0(e, mul, heavy, from, extra); } finally { it.pre = pre; } } } return basic0(e, mul, heavy, from, extra); };

  // ---- the training dummies (jobplaces.js puts them up): a close blow lands on them like on a foe
  const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  function meleeDummies(p, combo, h, only) {
    const st = p.style, W = p.hero.W, [, mul, x] = h || st.steps[combo]?.h[0] || st.steps[0].h[0];
    const cm = p.charged ? p.chargeMul || 1 : 1, range = (W.reach || 2.3) + (x.reach || 0) + (cm > 1 ? 1.4 : 0), arc = Math.min(Math.PI, (x.arc ?? st.arc) * (cm > 1 ? 1.35 : 1));
    if (only) { only.struck({ mul: mul * cm, heavy: !!x.heavy || cm > 1, from: p.pos }, { fin: cm > 1 }); return; }
    for (const d of g.dummies) {
      const dd = Math.hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z); let da = Math.abs(angTo(p.pos, d.pos) - p.facing) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
      if (dd < range + d.radius && (da < arc || dd < 1)) d.struck({ mul: mul * cm, heavy: !!x.heavy || cm > 1, from: p.pos }, { fin: cm > 1 });
    }
  }

  // ---- the satchel's word for a bow with no arrows (once a time she holds one)
  let warnedFor = null;
  g.updaters?.push({ fn: () => { const hero = H(); if (!hero || g.state !== 'play') return; const W = hero.W; if (W?.noArrows && warnedFor !== hero.weapon) { warnedFor = hero.weapon; toast(EQUIP_TEXT.noArrows, 4500); } else if (!W?.noArrows) warnedFor = null; } });
  return g.jobArms;
}
// the base of a kind that covers a level (the generator's own window), for a gift
function baseAtLevel(cat, lvl) {
  let best = null;
  for (const b of BASE_IDS) { const d = BASES[b]; if (d.cat !== cat || d.noRoll || d.lvl > lvl || d.max < lvl) continue; if (!best || d.kind === 'standalone') best = b; }
  return best;
}
