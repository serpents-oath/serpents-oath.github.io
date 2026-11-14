// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 9 "archer, jobs 2-5", 6.2a, 6.6, 7.1-7.3, 12.1, 12.3, 13, 16.2;
// Roy 28.10: "make it look good"): the archer's tiers 2-5 (levels 40-300) made playable, ONLINE ONLY (main.js installs it only in
// online mode, after jobt1.js; the campaign's SKILLS records are only changed here, so the campaign never sees any of it).
//   the new ones (17)   Power Shot, Pinning Volley, Artemis' Moonvolley (ult), Caltrops, Eagle Eye; Golden Net, Hound of
//                       Artemis; Orion's Hunt (ult), Sun Volley, Plague Arrows, Laurel Wreath; the Pleiades, the Twins' Hunt
//                       (ult), Sirius Strike, Marked by the Stars: catalog-style entries cast on the combat core (skillcore.js)
//                       through their own pack here (look, sound, icon)
//   the old ones        Rain of Arrows (spearrain) and Tempest Volley (storm) get a catalog entry and a pack of their own online
//                       (arrows in place of spears, three arrows that become three storms); Chain Lightning keeps its cast, its
//                       numbers follow the table and it jumps to every marked foe; the Path of Ascent skills she inherits keep
//                       their packs, and the six that threw lances or orbs (020, 018, 054, 013, 044, 068) loose arrows here
//   numbers             cooldown and mana by her job level (7.2; an ultimate 250), damage = the table's BEU x tierK x the job's
//                       knob x TIER_MUL[her tier] (7.1, 13.4; archer_data.js), the weapon each needs (6.2a: bow AND arrows, the
//                       jobs.js lock reads JOB_SKILLS), tags (an arrow is physical)
//   masteries (9)       Double Shot 3 arrows and Ricochet Arrow (id arc_piercing_arrow, Roy 05.11) a light Break (T2); Hunter's Mark on 2 foes and Snare -3 s
//                       (T3); every arrow +6% on a marked foe and Power Shot charged in .6 s (T4); tier 1-2 skills +15% and the
//                       mark slows a boss 5% (T5)
//   statuses (12.1)     Marked by the Stars (+12%, +10% crit, in place of the Hunter's Mark), Eagle Eye's weak mark (+5%), the
//                       Moonvolley's mark (8 s), the plague that leaps on a death; all inside 12.4's +30% cap (jobt1.js)
//   Break (12.3)        brk(e, n): the gauge itself is phase 8 (g.jobBreak, when it exists); here it is counted on the foe
//   the oath's gifts    each tier's two first skills, free at the advancement (7.3)
//   the shops           the ultimates sold by Iphigenia only after their trial (15.7); set_scythian (6.6) at Teucer; the arrow
//                       recipes' materials as 6.2a writes them
import * as THREE from '../../three.module.min.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SKILLS, EXTRA_ICONS, iconFor, ITEMS, KIT, itemLevel } from '../../weapons.js';
import { toSkill, TEMPLE_PRICE } from '../../skillcat.js';
import { catalogTile } from '../../skillicons.js';
import { PACKS, castCatalog } from '../../skillpacks/index.js';
import { runStd } from '../../skillstd.js';
import { addCast } from '../../skills.js';
import { skillBase } from '../../rpg.js';
import { SETS, SET_BY, SET_PASSIVES, BASES, BASE_IDS, resolve, makeId, setCounts } from '../../catalog.js';
import { Shops, markLevelReq } from '../../shops.js';
import { drachmaPrice } from '../../drops.js';
import { gradeIndex } from '../../progress.js';
import { losClear, tierOf } from '../../skillcore.js';
import { audio } from '../../audio.js';
import { arrowMesh } from '../jobmodels.js';
import { OFF_MOUNTS } from '../../models.js';
import { T1S } from '../jobt1.js';
import { T1, JOB_MUL, STATUS, tierK, manaFor } from '../jobt1data.js';
import { JOB_SKILLS } from '../jobskills.js';
import { ARROW_RECIPES } from '../jobshops.js';
import { ARC_ULT_QUEST, installArcherQuests } from './archer_quests.js';
import { priceOf } from '../skillecon.js';
import { ARC, ULTS, FREE_BY_TIER, MASTERY, ARC_STATUS, TIER_MUL, SCYTHIAN_EVERY } from './archer_data.js';
import { installArcherArrows, flyArrow as zapArrow } from './archer_arrows.js'; // Roy 31.10: every archer skill an arrow
import { hitR, hitH } from '../../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const hand = (p, side = 'R') => { const h = p.rig?.['hand' + side]; if (h) { const v = V3(); h.getWorldPosition(v); return v; } return V3(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + 1.25, p.pos.z + Math.cos(p.facing) * .4); };
const ahead = (p, d, y = 1.2, a = 0) => ({ x: p.pos.x + Math.sin(p.facing + a) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(p.facing + a) * d });
const chest = (e) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .55, z: e.pos.z });
const SRC = L('נלמד אצל איפיגניה, כוהנת ארטמיס, בחורשה (או ניתן בקידום)', "Taught by Iphigenia, Artemis' priestess, in the grove (or given at the advancement)");
export { ARC_ULT_QUEST };
const ULT_TIER = Object.fromEntries(Object.entries(ULTS).map(([k, v]) => [v, +k]));

// ------------------------------------------------------------------------------------------- the new skills (catalog format)
// beu: the table's budget split over the blows (7.1); refresh scales them onto archer_data.js ARC[id].beu and sets k
const NEW = [
  // ---- tier 2 · Scythian Archer
  { id: 'arc_power_shot', el: 'physical', tags: ['physical', 'single', 'line', 'arrow', 'charge'], arrow: true,
    name: L('חץ עוצמה', 'Power Shot'),
    desc: L('את מותחת את הקשת עד הסוף, שנייה שלמה של טעינה, ומשחררת חץ ענק שעובר דרך כל מי שבקו של 22 מטרים. מכה כבדה, ו־Break בינוני לבוס.', 'You draw the bow all the way, a full second of charge, and loose a huge arrow that goes through everyone in a 22 m line. A heavy blow, and a medium Break on a boss.'),
    tgt: 'line', range: 22, width: 1.5, cap: 8, anim: 'bowshot', dur: 1.35, hits: [{ at: 1.12, beu: 3.01, heavy: true }] },
  { id: 'arc_pinning_volley', el: 'physical', tags: ['physical', 'multi', 'control', 'arrow', 'projectile'], arrow: true, custom: true,
    name: L('מטח נעיצה', 'Pinning Volley'),
    desc: L('שלושה חצים לעד שלושה אויבים (מול אויב אחד, כולם בו): אויב רגיל ננעץ במקומו לשנייה וחצי, ובוס סופג Break.', 'Three arrows at up to three foes (against one foe, all of them in it): a normal foe is pinned in place for 1.5 s, and a boss takes a Break.'),
    tgt: 'mark', range: 18, cap: 3, anim: 'bowshot', dur: .65, hits: [{ at: .26, beu: .897, n: 3, every: .09 }], cc: [{ k: 'root', dur: 1.5, elite: .5 }] },
  { id: 'arc_moonvolley', el: 'light', tags: ['physical', 'ultimate', 'aoe', 'arrow', 'mark'], arrow: true, slot: 'ult', ult: 1,
    name: L('מטח הירח של ארטמיס', "Artemis' Moonvolley"),
    desc: L('את מזנקת לאוויר, הירח עולה מאחורייך, ושלושים חיצי אור ירח יורדים על אזור של 10 מטרים. כל מי שנפגע מסומן ל־8 שניות (סימן הצייד).', "You leap into the air, the moon rises behind you, and thirty moonlight arrows rain on a 10 m area. Everyone struck is marked for 8 s (the Hunter's Mark)."),
    tgt: 'point', range: 14, radius: 5, cap: 12, anim: 'bowshot', dur: 2.2, tele: true, hits: [{ at: .8, beu: .3, n: 10, every: .13, once: 'pulse' }] },
  { id: 'arc_caltrops', el: 'earth', tags: ['physical', 'aoe', 'control', 'trap'],
    name: L('דרדרי ברונזה', 'Caltrops'),
    desc: L('חופן דרדרי ברונזה מתפזר על שטח של 5 מטרים ל־6 שניות: מי שעובר בו מואט ב־30% ונפצע קצת בכל צעד.', 'A handful of bronze caltrops scatters over a 5 m field for 6 s: whoever crosses it is slowed by 30% and hurt a little at every step.'),
    tgt: 'point', range: 12, radius: 5, cap: 10, anim: 'throw', dur: .5, hits: [{ at: .45, beu: .2425, n: 12, every: .5, once: 'pulse' }], cc: [{ k: 'slow', amt: .3, dur: .7, every: 1, elite: 1, boss: .5 }] },
  { id: 'arc_eagle_eye', el: 'wind', tags: ['utility', 'mark', 'reveal'],
    name: L('עין הנשר', 'Eagle Eye'),
    desc: L('נשר חג מעלייך: אויבים בלתי נראים ב־20 מטרים נחשפים, ועד שלושה מהם מסומנים ל־10 שניות (סימן חלש: כל מי שפוגע בהם מוריד 5% יותר).', 'An eagle circles over you: unseen foes within 20 m are revealed, and up to three of them are marked for 10 s (a weak mark: everyone who strikes them deals 5% more).'),
    tgt: 'self', anim: 'gaze', dur: .45, hits: [] },
  // ---- tier 3 · Artemis' Huntsman
  { id: 'arc_golden_net', el: 'light', tags: ['physical', 'aoe', 'control', 'root'],
    name: L('רשת הזהב', 'Golden Net'),
    desc: L('רשת של חוטי זהב נזרקת על שטח של 4 מטרים: אויבים רגילים נעוגנים לשתי שניות, ובוס מואט ב־15% וסופג Break.', 'A net of golden threads is cast over a 4 m area: normal foes are held fast for 2 s, and a boss is slowed by 15% and takes a Break.'),
    tgt: 'point', range: 14, radius: 4, cap: 10, anim: 'throw', dur: .6, hits: [{ at: .5, beu: 2.71 }], cc: [{ k: 'root', dur: 2, elite: .5, bossSlow: [.15, 2] }] },
  { id: 'arc_artemis_hound', el: 'light', tags: ['physical', 'single', 'summon', 'expose'], custom: true,
    name: L('כלבת הציד של ארטמיס', 'Hound of Artemis'),
    desc: L('כלבת כסף של ארטמיס רצה לצדך 15 שניות: נושכת את מי שאת יורה בו, משאירה אותו חשוף (3 הפגיעות הקריטיות הבאות בו חזקות ב־25%), ורודפת אחרי מי שבורח.', "A silver hound of Artemis runs at your side for 15 s: it bites whoever you shoot at, leaves it Exposed (the next 3 critical hits on it are 25% stronger), and chases whoever runs."),
    tgt: 'self', anim: 'summon', dur: .6, hits: [{ at: 1, beu: .663, n: 10, every: 1.45 }] },
  // ---- tier 4 · Eye of Apollo
  { id: 'arc_orions_hunt', el: 'celestial', tags: ['physical', 'ultimate', 'line', 'arrow', 'mark'], arrow: true, slot: 'ult', ult: 2,
    name: L('הציד של אוריון', "Orion's Hunt"),
    desc: L('רוחו של אוריון קמה מאחורייך עם סיריוס, כלבו: חץ ענק עובר 25 מטרים, ואחריו הכלב מזנק לאורך הקו ומפיל אויבים רגילים. כל מי שנפגע מסומן.', 'The spirit of Orion rises behind you with Sirius, his hound: a giant arrow goes 25 m, and then the hound leaps along the line and knocks normal foes down. Everyone struck is marked.'),
    tgt: 'line', range: 25, width: 2.4, cap: 12, anim: 'bowshot', dur: 2.4, hits: [{ at: 1.15, beu: 2.4, heavy: true, phase: 'arrow' }, { at: 1.75, beu: 1.5, phase: 'hound' }] },
  { id: 'arc_sun_volley', el: 'light', tags: ['physical', 'single', 'arrow', 'projectile', 'channel'], arrow: true, onMove: true, custom: true,
    name: L('זרם השמש', 'Sun Volley'),
    desc: L('זרם של שמונה חיצי שמש בשנייה וחצי אל היעד שמולך. אפשר ללכת לאט בזמן הירי.', 'A stream of eight sun arrows in a second and a half at the foe before you. You can walk slowly while you shoot.'),
    tgt: 'self', range: 18, anim: 'bowshot', dur: 1.55, hits: [{ at: .1, beu: .511, n: 8, every: .19 }] },
  { id: 'arc_plague_arrows', el: 'poison', tags: ['physical', 'aoe', 'arrow', 'dot', 'poison'], arrow: true,
    name: L('חיצי המגפה', 'Plague Arrows'),
    desc: L('חמישה חצים ירוקים נופלים על שטח של 3.5 מטרים ומדביקים מגפה: נזק מתמשך 6 שניות. כשנגוע מת, המגפה קופצת לאויב הקרוב אליו (עד 6 מטרים).', 'Five green arrows fall on a 3.5 m area and spread a plague: damage over 6 s. When an infected foe dies, the plague leaps to the nearest foe (up to 6 m).'),
    tgt: 'point', range: 16, radius: 3.5, cap: 8, anim: 'bowshot', dur: .6, hits: [{ at: .55, beu: .6 }], dot: { kind: 'poison', n: 6, every: 1, beu: .5, rule: 'refresh', max: 1 } },
  { id: 'arc_laurel_wreath', el: 'light', tags: ['buff', 'crit'], onMove: true,
    name: L('זר הדפנה', 'Laurel Wreath'),
    desc: L('זר דפנה של אפולו על ראשך: 10% יותר סיכוי לפגיעה קריטית ל־10 שניות (בפארטי: גם לבעלי הברית ב־15 מטרים).', "Apollo's laurel on your brow: 10% more chance to land a critical hit for 10 s (in a party: your allies within 15 m too)."),
    tgt: 'self', anim: 'heal', dur: .45, hits: [], buff: { crit: .10, dur: 10, group: 'laurel', rank: 1 } },
  // ---- tier 5 · Starhunter
  { id: 'arc_pleiades', el: 'celestial', tags: ['physical', 'multi', 'arrow', 'projectile'], arrow: true, custom: true,
    name: L('שבע הפליאדות', 'The Pleiades'),
    desc: L('שבעה חיצי כוכב, כל אחד לאויב אחר (מול אויב אחד, כולם בו).', 'Seven star arrows, each at a different foe (against one foe, all of them in it).'),
    tgt: 'mark', range: 18, cap: 7, anim: 'bowshot', dur: .7, hits: [{ at: .3, beu: .383, n: 7, every: .05 }] },
  { id: 'arc_twins_hunt', el: 'celestial', tags: ['physical', 'ultimate', 'aoe', 'arrow', 'mark', 'burn'], arrow: true, slot: 'ult', ult: 3,
    name: L('הציד של התאומים', "The Twins' Hunt"),
    desc: L('ארטמיס ואפולו יורים איתך: מטח כפול על 12 מטרים במשך 3 שניות. חיצי הירח הכסופים מסמנים, וחיצי השמש הזהובים מציתים.', 'Artemis and Apollo shoot with you: a double volley over 12 m for 3 s. The silver moon arrows mark, and the golden sun arrows set alight.'),
    tgt: 'point', range: 14, radius: 6, cap: 12, anim: 'bowshot', dur: 3.2, tele: true, hits: [{ at: .55, beu: .25, n: 15, every: .2, once: 'pulse' }], burn: { kind: 'burn', n: 3, every: 1, beu: .2, rule: 'refresh', max: 1 } },
  { id: 'arc_sirius_strike', el: 'celestial', tags: ['physical', 'single', 'control', 'stun', 'expose'],
    name: L('הזינוק של סיריוס', 'Sirius Strike'),
    desc: L('סיריוס, כוכב הכלב, מזנק מהשמיים על היעד: הלם של שנייה וחצי לאויב רגיל, והוא נחשף (3 הפגיעות הקריטיות הבאות בו חזקות ב־25%).', 'Sirius, the Dog Star, leaps from the sky onto the foe: a 1.5 s stun on a normal foe, and it is Exposed (the next 3 critical hits on it are 25% stronger).'),
    tgt: 'mark', range: 18, cap: 1, anim: 'bowshot', dur: .6, hits: [{ at: .55, beu: 4.4, heavy: true }], cc: [{ k: 'stun', dur: 1.5, elite: .5, boss: 0 }] },
  { id: 'arc_star_mark', el: 'celestial', tags: ['utility', 'mark'],
    name: L('סימן הכוכבים', 'Marked by the Stars'),
    desc: L('עד חמישה אויבים ב־20 מטרים מסומנים בכוכב ל־10 שניות: כל מי שפוגע בהם מוריד 12% יותר, ולך יש 10% יותר סיכוי לקריטי נגדם. מחליף את סימן הצייד (לא נערם איתו).', "Up to five foes within 20 m are marked with a star for 10 s: everyone who strikes them deals 12% more, and you have 10% more chance to land a critical hit on them. It takes the Hunter's Mark's place (they do not stack)."),
    tgt: 'self', anim: 'gaze', dur: .45, hits: [] },
];
// the two old skills that get a catalog entry online (their campaign record stays as it is; only .cat and the cast change)
const OLD_CAT = [
  { id: 'spearrain', el: 'light', tags: ['physical', 'aoe', 'arrow'], arrow: true,
    name: L('גשם החצים', 'Rain of Arrows'),
    desc: L('את יורה לשמיים, ו־14 חיצי אור נופלים על השטח שלפנייך (5 מטרים).', 'You shoot at the sky, and 14 arrows of light fall on the ground ahead of you (5 m).'),
    tgt: 'point', range: 12, radius: 5, cap: 10, anim: 'bowshot', dur: .8, hits: [{ at: .45, beu: .3957, n: 7, every: .12, once: 'pulse' }] },
  { id: 'storm', el: 'wind', tags: ['physical', 'aoe', 'arrow', 'control', 'wind'], arrow: true, custom: true,
    name: L('מטח הסערה', 'Tempest Volley'),
    desc: L('שלושה חצים פוגעים באדמה לפנייך והופכים לשלוש סופות קטנות שמשוטטות 3 שניות, מושכות אליהן ומכות בכל מי שנקלע אליהן.', 'Three arrows strike the ground ahead of you and turn into three small storms that wander for 3 s, pulling in and battering whoever they catch.'),
    tgt: 'point', range: 10, radius: 1.9, cap: 8, anim: 'bowshot', dur: .8, hits: [{ at: .55, beu: .331, n: 10, every: .3 }] },
];
// the Path of Ascent skills she inherits that threw lances or orbs: arrows here (their numbers stay the catalog's, scaled to the table)
const RESKIN = {
  skill_020: { name: L('חץ שעון החול', 'Sandglass Arrow'), desc: L('חץ זכוכית זהב בתוך טבעת של שעון: עובר דרך כל מי שבקו ומאט אותם ב־20% ל־3 שניות (בוס 8%).', 'An arrow of golden glass inside a clock ring: it goes through everyone in its line and slows them by 20% for 3 s (a boss 8%).'), tags: ['physical', 'time', 'pierce', 'slow', 'arrow', 'line'] },
  skill_018: { name: L('חיצי ציד', 'Homing Arrows'), desc: L('שלושה חצים מקיפים אותך ואז יוצאים לאויבים שונים בקשתות שונות. קיר שמסתיר את היעד: החץ מאבד אותו.', 'Three arrows circle you, then go out at different foes along different arcs. A wall that hides the foe: the arrow loses it.'), tags: ['physical', 'projectile', 'seeking', 'arrow', 'multi'], custom: true, tgt: 'mark', cap: 3, range: 16 },
  skill_054: { name: L('מטח כוכבים', 'Star Barrage'), desc: L('שבעה חצי מתכת־כוכב במסלולים מדורגים, אל היעד שמולך קודם.', 'Seven star-metal arrows on staggered paths, at the foe before you first.'), tags: ['physical', 'projectile', 'multihit', 'arrow'] },
  skill_013: { name: L('חץ ברק', 'Lightning Arrow'), desc: L('ברק זיגזג נדחס לחוד החץ ועובר דרך עד 5 אויבים בקו; כל אחד אחרי הראשון סופג 10% פחות. הברק קופץ גם לאויבים מסומנים קרובים.', 'Zigzag lightning packed into the arrowhead goes through up to 5 foes in a line; each after the first takes 10% less. The lightning also leaps to marked foes nearby.'), tags: ['physical', 'lightning', 'pierce', 'arrow', 'line'], cap: 5 },
  skill_044: { name: L('חץ הסדק', 'Rift Arrow'), desc: L('החץ עובר דרך שני סדקים קטנים בעולם; יעד מואט או נעוץ סופג גל נוסף.', 'The arrow passes through two small rifts in the world; a slowed or pinned foe takes one more wave.'), tags: ['physical', 'void', 'projectile', 'combo', 'arrow'] },
  skill_068: { name: L('מטח הסדקים', 'Rift Volley'), desc: L('שני סדקים נפתחים: החץ נכנס לאחד ופורץ מהשני, שלוש מכות לאורך כל הדרך.', 'Two rifts open: the arrow goes into one and bursts out of the other, three blows along the whole path.'), tags: ['physical', 'void', 'combo', 'line', 'arrow'] },
  skill_089: { name: L('גשם החצים השמימי', 'Celestial Arrowfall'), desc: L('אסטרולב שמימי נפתח מעל האזור, ושבעה חצים זהובים ענקיים יורדים בתבנית של כוכב; האחרון מצית טבעת ברקים.', 'A celestial astrolabe opens over the area, and seven giant golden arrows fall in a star pattern; the last one lights a ring of lightning.'), tags: ['ultimate', 'physical', 'lightning', 'celestial', 'aoe', 'arrow'] },
  skill_072: { name: L('הירייה הקדמונית', 'Primordial Shot'), desc: L('אבן, אש, קרח וכוכבים נדחסים לחץ אחד: טעינה עד 0.8 שניות (לחיצה ארוכה), המכה הכי חזקה של הקשתת, ו־Break גבוה לבוס.', "Stone, fire, ice and stars pressed into one arrow: a charge of up to 0.8 s (hold the key), the archer's strongest blow, and a high Break on a boss."), tags: ['physical', 'pierce', 'charge', 'line', 'arrow'] },
  skill_035: { name: L('קרן אפולו', "Apollo's Ray"), desc: L('דיסקת שמש נדחסת לחץ זהב ונוחתת על היעד כקרן אנכית; יעד עם החלשה כלשהי סופג 8% יותר.', 'A sun disc is pressed into a golden arrow and lands on the foe as an upright ray; a foe under any weakening takes 8% more.'), tags: ['physical', 'light', 'single', 'arrow'] },
  skill_084: { name: L('נעילת כוכבים', 'Constellation Lock'), desc: L('ארבע מחטים של קבוצת כוכבים מקיפות את היעד שנייה, מתיישרות ויורות נקודת כוכב. נגד יעד מסומן: 10% יותר.', 'Four constellation needles circle the foe for a second, line up and fire a star point. Against a marked foe: 10% more.'), tags: ['physical', 'single', 'delayed'] },
  skill_083: { name: L('חץ השעון', 'Clockwork Arrow'), desc: L('חרק שעון מברונזה נצמד ליעד: 5 פעימות נזק והאטה של 15% ל־3 שניות (בוס 5%).', 'A bronze clockwork beetle clings to the foe: 5 pulses of damage and a 15% slow for 3 s (a boss 5%).'), tags: ['physical', 'time', 'dot', 'single', 'arrow'] },
};
const NEW_BY = Object.fromEntries([...NEW, ...OLD_CAT].map((e) => [e.id, e]));
// a skill's budget on one foe: its blows (not the splash 'others', not an 'alt' that replaces 'full') and its own dot / burn
const budgetOf = (e) => (e.hits || []).filter((h) => h.cond !== 'others' && h.cond !== 'alt').reduce((a, h) => a + h.beu * Math.max(1, h.n | 0), 0) + (e.dot ? e.dot.beu * e.dot.n : 0) + (e.burn ? e.burn.beu * e.burn.n : 0);

// ------------------------------------------------------------------------------------------- shared state, statuses
export const ARS = { g: null, plagued: new Set() };
const now = () => ARS.g?.time || 0;
const ast = (e) => (e._arc ||= {});
const st1 = (e) => (e._t1 ||= {});
const J = () => ARS.g?.jobs;
const isArcher = () => J()?.active === 'archer';
// her archer tier (the server's, while the archer is her active job; else by her level, for a look in the trainer)
const tierNow = () => { const j = J(); if (j?.active === 'archer') return j.tier || 1; const L0 = ARS.g?.hero?.level || 1; return L0 >= 200 ? 5 : L0 >= 150 ? 4 : L0 >= 80 ? 3 : L0 >= 40 ? 2 : 1; };
const has = (k) => isArcher() && tierNow() >= MASTERY[k].tier;
// Break (12.3): onto the boss's meter (jobs/breakmeter.js, made one for the party by online/synergy.js, phase 8)
export function brk(g, e, amt) { if (!e || !amt || (tierOf(e) !== 'boss' && !e.elite)) return; /* (a boss, or an elite: Roy 29.10) */ try { g.breakMeter?.add?.(e, amt); } catch { /* no meter */ } /* phase 8: the party's one meter (breakmeter.js + online/synergy.js); e._brk is its state, no count of its own here */ g.fx?.spawn?.(V3(e.pos.x, e.pos.y + (e.T?.height || 2) * .8, e.pos.z), 6, { colors: ['#ffffff', '#ffd24a', '#c8a070'], speed: 3, life: .4, gravity: 4, size: .12 }); }
const marked = (e, t0 = now()) => !!e && ((e._t1?.mark > t0) || (e._arc?.star > t0) || (e._arc?.eagle > t0) || (e.marked > t0));
// the 12.4 cap with the stronger of the marks (jobt1.js counts the Hunter's alone): the ratio to put on top of jobt1's
function takenRatio(e) {
  const s = e._t1 || {}, a = e._arc; if (!a) return 1;
  const t0 = now(), C = STATUS;
  let base = 0; if (s.sunder > t0) base += (e.stunT > 0 || (e.slow >= 1 && e.slowT > 0)) ? C.sunder.ctl : C.sunder.add;
  const hm = s.mark > t0 ? C.mark.add : 0, best = Math.max(hm, a.star > t0 ? ARC_STATUS.star.add : 0, a.eagle > t0 ? ARC_STATUS.eagle.add : 0);
  if (best <= hm) return 1;
  const room = Math.max(0, C.cap - (e.marked > t0 ? .25 : 0));
  return (1 + Math.min(room, base + best)) / (1 + Math.min(room, base + hm));
}
// the marks' looks over a foe's head: a turning sigil while the status lasts (gold: hunter, white-blue: star, sky: eagle)
function markFx(g, e, kind, dur, color) {
  const core = g.skillCore; if (!core) return;
  const m = new THREE.Mesh(new THREE.RingGeometry(kind === 'star' ? .18 : .2, kind === 'star' ? .34 : .3, kind === 'star' ? 5 : 3), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  m.material.userData.own = true; m.geometry.userData.own = true;
  core.kit.add(m, dur, (en, k) => { const until = kind === 'star' ? e._arc?.star : e._arc?.eagle; if (!alive(e) || !(until > now())) return false; m.position.set(e.pos.x, e.pos.y + (e.T?.height || 1.8) + .75 + Math.sin(now() * 3 + 1) * .08, e.pos.z); m.rotation.y -= .06; m.material.opacity = k > .85 ? (1 - k) / .15 : .95; });
}
ARS.star = (g, e) => { const d = ARC_STATUS.star.dur; ast(e).star = now() + d; e.revealUntil = Math.max(e.revealUntil || 0, now() + d); if (st1(e).mark > now()) st1(e).mark = 0; markFx(g, e, 'star', d, '#e8f0ff'); };
ARS.eagle = (g, e) => { const d = ARC_STATUS.eagle.dur; ast(e).eagle = now() + d; e.revealUntil = Math.max(e.revealUntil || 0, now() + d); markFx(g, e, 'eagle', d, '#bfe8ff'); };
// a Hunter's Mark of `dur` seconds (the Moonvolley's 8 s, Orion's): the Hunter's own status, so it counts once with it
ARS.mark = (g, e, dur) => { if (ast(e).star > now()) return; const until = now() + dur; if (!(st1(e).mark > until)) { st1(e).mark = until; e.revealUntil = Math.max(e.revealUntil || 0, until); T1S.markFx(g, e); } bossSlow(e); };
const bossSlow = (e) => { if (has('markBossSlow') && tierOf(e) === 'boss') e.slowBy?.(MASTERY.markBossSlow.slow, 10); };

// ------------------------------------------------------------------------------------------- looks: arrows, bolts, beasts
const ARROW = (g, o) => arrowMesh(o || g.jobArms?.arrowSpec?.()?.arrow || {});
const LOOK = {
  moon: { shaft: '#dfe8ff', head: '#ffffff', fl: '#bfd0ff', glow: '#cfe0ff' }, sun: { shaft: '#ffd88a', head: '#fff2c0', fl: '#ffb040', glow: '#ffd24a' },
  star: { shaft: '#e8f0ff', head: '#ffffff', fl: '#9fc8ff', glow: '#bfe4ff' }, plague: { shaft: '#5a7a3a', head: '#8fe05a', fl: '#3a5a2a', glow: '#8fe05a' },
  glass: { shaft: '#e8c070', head: '#fff2c0', fl: '#c89a40', glow: '#ffe9a0' }, rift: { shaft: '#8a6ac8', head: '#e0ccff', fl: '#5a3a8a', glow: '#b08aff' },
  bolt: { shaft: '#bfe4ff', head: '#ffffff', fl: '#6aa8ff', glow: '#bfe4ff' }, tear: { shaft: '#1a0c24', head: '#ffd8f4', fl: '#ff5ad8', glow: '#ff5ad8' }, gold: { shaft: '#ffd24a', head: '#ffffff', fl: '#ffe9a0', glow: '#fff2c0' },
};
// a quick arrow along a line (a look; the damage is the runner's)
function flyArrow(c, from, to, o = {}) {
  const m = ARROW(c.g, o.look); if (o.scale) m.scale.setScalar(o.scale);
  m.position.set(from.x, from.y, from.z); m.lookAt(to.x, to.y, to.z);
  const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), T = Math.max(.06, d / (o.speed || 60));
  const ent = c.kit.add(m, T, (e, k) => { const kk = o.arc ? k : k; m.position.set(from.x + (to.x - from.x) * kk, from.y + (to.y - from.y) * kk + (o.arc ? Math.sin(k * PI) * o.arc : 0), from.z + (to.z - from.z) * kk); if (o.arc) { const k2 = Math.min(1, k + .02); m.lookAt(from.x + (to.x - from.x) * k2, from.y + (to.y - from.y) * k2 + Math.sin(k2 * PI) * o.arc, from.z + (to.z - from.z) * k2); } });
  if (o.trail) c.kit.trail(() => (ent.dead ? null : m.position), { color: o.trail, size: o.size || .07, life: .22, dur: T + .1, every: .012 });
  if (o.launched) ent.launched = true;
  return ent;
}
// an arrow that follows its foe and lands on it (a custom skill's blow); onHit(foe, at) when it reaches; a wall that hides
// the foe as it is loosed: it flies straight and is lost
function homing(c, foe, o = {}) {
  const g = c.g, p = c.p, from = o.from || hand(p), pos = from.clone ? from.clone() : V3(from.x, from.y, from.z), m = ARROW(g, o.look);
  if (o.scale) m.scale.setScalar(o.scale);
  m.position.copy(pos); let lost = !alive(foe) || (o.los !== false && !losClear(g, p.pos, foe.pos));
  const dir = lost ? V3(Math.sin(p.facing), 0, Math.cos(p.facing)) : V3(foe.pos.x - pos.x, foe.pos.y + 1 - pos.y, foe.pos.z - pos.z).normalize();
  if (o.bend) { const side = V3(dir.z, 0, -dir.x).multiplyScalar(o.bend); dir.add(side).add(V3(0, Math.abs(o.bend) * .5, 0)).normalize(); }
  const sp = o.speed || 34, R = o.range || 22; let went = 0;
  const ent = c.kit.add(m, R / sp + 1.2, (e, k, dt) => {
    if (!lost && alive(foe)) { const want = V3(foe.pos.x - pos.x, foe.pos.y + (foe.T?.height || 1.8) * .55 - pos.y, foe.pos.z - pos.z), dd = want.length(); want.normalize(); dir.lerp(want, Math.min(1, dt * Math.max(o.turn || 9, sp / Math.max(.5, dd) * 1.6))).normalize(); } else lost = true; // (it turns harder the closer it is: never circling a foe at arm's length)
    const step = sp * dt, px = pos.x, py = pos.y, pz = pos.z; pos.addScaledVector(dir, step); went += step; m.position.copy(pos); m.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
    // (swept: the closest point of this frame's path to the foe, so a fast arrow on a slow frame cannot pass through it)
    if (!lost && alive(foe)) {
      const sx = pos.x - px, sz = pos.z - pz, L2 = sx * sx + sz * sz || 1e-9, u = Math.max(0, Math.min(1, ((foe.pos.x - px) * sx + (foe.pos.z - pz) * sz) / L2));
      const cx = px + sx * u, cy = py + (pos.y - py) * u, cz = pz + sz * u;
      if (Math.hypot(foe.pos.x - cx, foe.pos.z - cz) < hitR(foe) + .45 && cy > foe.pos.y - .4 && cy < foe.pos.y + Math.max(foe.T?.height || 2, hitH(foe)) + .5) { pos.set(cx, cy, cz); o.onHit?.(foe, pos.clone()); return false; }
    }
    if (went > R || k >= 1) { if (!lost && alive(foe) && flat(pos, foe.pos) < 3) o.onHit?.(foe, pos.clone()); return false; } // (a homing arrow circling close at the end of its flight lands)
  });
  ent.launched = true;
  if (o.trail) c.kit.trail(() => (ent.dead ? null : m.position), { color: o.trail, size: o.size || .06, life: .2, dur: R / sp + 1.2, every: .012 });
  return ent;
}
function bolt(kit, a, b, color = '#bfe4ff', life = .22, w = .07) {
  const grp = new THREE.Group(), n = 6, mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), core = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false });
  mat.userData.own = core.userData.own = true;
  let prev = V3(a.x, a.y, a.z);
  for (let i = 1; i <= n; i++) {
    const k = i / n, j = i < n ? .45 : 0, q = V3(a.x + (b.x - a.x) * k + (Math.random() - .5) * j, a.y + (b.y - a.y) * k + (Math.random() - .5) * j, a.z + (b.z - a.z) * k + (Math.random() - .5) * j);
    const len = prev.distanceTo(q), mid = prev.clone().add(q).multiplyScalar(.5);
    for (const [mm, s] of [[mat, w * 2.2], [core, w]]) { const seg = new THREE.Mesh(new THREE.BoxGeometry(s, s, len), mm); seg.geometry.userData.own = true; seg.position.copy(mid); seg.lookAt(q); grp.add(seg); }
    prev = q;
  }
  return kit.add(grp, life, () => { mat.opacity = Math.max(0, mat.opacity - .08); });
}
const glow = (color, op = .85) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); m.userData.own = true; return m; };
const boxM = (grp, sx, sy, sz, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); b.geometry.userData.own = true; b.position.set(x, y, z); grp.add(b); return b; };
// a hound of light (Artemis' silver bitch, Sirius the Dog Star): blocky, the game's voxel manner; legs swing as it runs
function houndMesh(color, s = 1) {
  const grp = new THREE.Group(), body = glow(color, .9), dark = glow('#ffffff', .95), legs = [];
  boxM(grp, .34, .3, .8, body, 0, .55, 0); boxM(grp, .26, .26, .3, body, 0, .78, .5); boxM(grp, .14, .12, .2, body, 0, .72, .72);
  for (const sx of [-1, 1]) { boxM(grp, .06, .14, .06, body, sx * .08, .96, .45); boxM(grp, .04, .04, .02, dark, sx * .07, .82, .66); }
  const tail = boxM(grp, .06, .06, .36, body, 0, .7, -.52); tail.rotation.x = -.6;
  for (const [x, z] of [[-.12, .3], [.12, .3], [-.12, -.3], [.12, -.3]]) { const pv = new THREE.Group(); pv.position.set(x, .45, z); grp.add(pv); boxM(pv, .08, .42, .08, body, 0, -.21, 0); legs.push(pv); }
  grp.scale.setScalar(s); grp.userData.legs = legs; grp.userData.tail = tail;
  return grp;
}
const runLegs = (m, t, k = 1) => { m.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 14 + (i % 2 ? PI : 0) + (i > 1 ? PI / 2 : 0)) * .7 * k; }); m.userData.tail.rotation.y = Math.sin(t * 9) * .4; };
// a spirit hunter of light (Orion; the Twins): a tall blocky figure drawing a great bow
// Roy 30.10 ("no attack should look like, or be in the style of, another"): the sky's shapes, made once and shared
const SKY_G = {};
const skyG = (k, mk) => SKY_G[k] ||= mk();
// a sun held up in the bow hand: a disc, its white heart and a crown of rays (Sun Volley)
function sunMesh() {
  const grp = new THREE.Group(), disc = new THREE.Mesh(skyG('disc', () => new THREE.CircleGeometry(.3, 20)), glow('#ffb040', .85)), core = new THREE.Mesh(skyG('core', () => new THREE.CircleGeometry(.17, 16)), glow('#fff6d8', .95));
  core.position.z = .01; grp.add(disc, core); const rm = glow('#ffd24a', .85);
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, m = new THREE.Mesh(i % 2 ? skyG('rayS', () => new THREE.PlaneGeometry(.07, .26)) : skyG('rayL', () => new THREE.PlaneGeometry(.07, .4)), rm); m.position.set(Math.sin(a) * .48, Math.cos(a) * .48, 0); m.rotation.z = -a; grp.add(m); }
  grp.userData.mats = [disc.material, core.material, rm]; return grp;
}
// a four-pointed star (the Pleiades): two thin crossed blades of light and a small heart
function starMesh(color) {
  const grp = new THREE.Group(), m = glow(color, .95), w = glow('#ffffff', 1);
  const bl = skyG('blade', () => new THREE.PlaneGeometry(.07, .62)), a = new THREE.Mesh(bl, m), b = new THREE.Mesh(bl, m), h = new THREE.Mesh(skyG('heart', () => new THREE.CircleGeometry(.08, 10)), w);
  b.rotation.z = PI / 2; h.position.z = .01; grp.add(a, b, h); grp.userData.mats = [m, w]; return grp;
}
// a thread of light from a to b (the Pleiades' constellation between two hits)
function thread(c, a, b, color, life) {
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (len < .3) return;
  const m = new THREE.Mesh(skyG('thread', () => new THREE.BoxGeometry(.045, .045, 1)), glow(color, .9));
  m.scale.z = len; m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); m.lookAt(b.x, b.y, b.z);
  c.kit.add(m, life, (en, k) => { m.material.opacity = .9 * (1 - k) * (k < .1 ? k / .1 : 1); });
}
// a flat disc on the ground, cut to `arc` of a circle from `start` (the Moonvolley's pool and crescent, the Twins' halves)
function floorDisc(c, ctr, r, color, op, life, o = {}) {
  const geo = o.ring ? new THREE.RingGeometry(r * o.ring, r, 40, 1, o.start || 0, o.arc || TAU) : new THREE.CircleGeometry(r, 40, o.start || 0, o.arc || TAU); geo.userData.own = true;
  const m = new THREE.Mesh(geo, glow(color, 0)); m.rotation.x = -PI / 2; const gy = gyAt(c, ctr.x, ctr.z, ctr.y);
  c.kit.add(m, life, (en, k) => { m.position.set(ctr.x, gy + (o.lift || .06), ctr.z); m.rotation.z = (o.turn || 0) * en.t + (o.rot || 0); m.material.opacity = op * Math.min(1, en.t * 4) * (k > .8 ? (1 - k) / .2 : 1); });
  return m;
}
function spiritMesh(color, bowColor) {
  const grp = new THREE.Group(), m = glow(color, .55), b = glow(bowColor, .8);
  boxM(grp, .7, 1.2, .4, m, 0, 2.1, 0); boxM(grp, .45, .45, .45, m, 0, 2.95, 0); boxM(grp, .28, 1.2, .28, m, -.2, .9, 0); boxM(grp, .28, 1.2, .28, m, .2, .9, 0);
  const arm = boxM(grp, .2, .2, 1.1, m, -.45, 2.4, .45); arm.rotation.y = .2; boxM(grp, .2, .2, .9, m, .45, 2.4, .2);
  for (let i = 0; i < 9; i++) { const a = -1 + i / 8 * 2, bb = boxM(grp, .09, .26, .09, b, -.55 + Math.cos(a) * .05, 2.4 + Math.sin(a) * 1.1, 1 - Math.cos(a) * .35); bb.rotation.x = a; }
  boxM(grp, .03, 2.1, .03, glow('#ffffff', .9), -.55, 2.4, .62);
  grp.userData.mat = m;
  return grp;
}
// a spot on the ground
const gyAt = (c, x, z, y0) => c.kit.raw.ground(x, z, y0);

// ------------------------------------------------------------------------------------------- the packs
const strike = (c, f, beu, o = {}) => c.core.strike(c, f, beu, { from: o.from || c.p.pos, heavy: !!o.heavy, set: o.set, phase: o.phase });
// the foes a multi-arrow skill spreads over: up to n distinct in reach (her target first), repeated in turn when fewer
function spread(c, n, R) {
  const p = c.p, out = [], t0 = alive(c.tgt) && flat(c.tgt.pos, p.pos) <= R + hitR(c.tgt) ? c.tgt : null;
  if (t0) out.push(t0);
  for (const f of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: R, cap: 12 })) { if (out.length >= n) break; if (!out.includes(f)) out.push(f); }
  return out;
}
const RUN = {
  // ---- tier 2
  arc_power_shot(c) {
    const p = c.p, g = c.g, h = c.e.hits[0], CH = h.at - .12; c.flags.charge = CH;
    play('bow_draw', { sp: .6 });
    runStd(c, {
      windup(c) {
        // the charge: light gathering at the arrowhead, a ring tightening round her, the bow creaking
        const core = c.kit.core(hand(p), { color: '#fff2c0', r: .08, life: CH + .05 });
        c.kit.add(null, CH, (e, k) => { const H = hand(p); core.obj?.position.set(H.x + Math.sin(p.facing) * .5, H.y, H.z + Math.cos(p.facing) * .5); core.obj?.scale.setScalar(1 + k * 3); if (Math.random() < .6) g.fx?.spawn?.(V3(H.x + (Math.random() - .5) * 2, H.y + (Math.random() - .5) * 1.4, H.z + (Math.random() - .5) * 2), 1, { colors: ['#fff2c0', '#ffd24a'], speed: .2, gravity: 0, life: .3, size: .07 }); });
        c.kit.wall(p.pos, { color: '#ffe9a0', r0: 2.4, r1: .5, h: .6, life: CH, layers: 3 });
        c.at(CH * .5, null, () => play('bow_draw', { sp: .8, vol: .6 }));
        c.at(CH - .02, null, () => { c.kit.flash(hand(p), { color: '#ffffff', r: 1.4, life: .14 }); play('magic', .5); });
        c.at(CH + .02, null, () => {
          const a = hand(p), o = c.origin, b = { x: o.x + Math.sin(o.f) * 22, y: a.y, z: o.z + Math.cos(o.f) * 22 };
          play('bow_twang', 1.4); play('spear_thrust', .9); g.shake?.(.22);
          flyArrow(c, a, b, { speed: 85, trail: '#fff2c0', scale: 2.2, size: .14, look: LOOK.gold, launched: true });
          c.kit.shock({ x: a.x, y: p.pos.y, z: a.z }, { color: '#fff2c0', r0: .3, r1: 2.2, life: .3 });
          for (let i = 1; i <= 6; i++) { const d = i * 3.4; c.at(c.t + d / 85, null, () => c.kit.shock({ x: o.x + Math.sin(o.f) * d, y: p.pos.y, z: o.z + Math.cos(o.f) * d }, { color: '#ffe9a0', r0: .2, r1: 1.1, life: .25 })); }
        });
      },
      impact(c, hh, ctr, foes) {
        for (const f of foes) { c.kit.impact(f.pos, { color: '#fff2c0', r: 1.6, ringR: 1.6, chips: 5, h: 1.1 }); brk(g, f, ARC.arc_power_shot.brk); }
        if (foes.length) { play('arrow_hit', 1.2); g.hitstop?.(.06); }
      },
    });
  },
  spearrain(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0];
    play('bow_draw', { sp: 1.2 });
    c.at(.3, null, () => { const a = hand(p); play('bow_twang', 1.1); for (let i = 0; i < 3; i++) flyArrow(c, a, { x: a.x + Math.sin(p.facing) * 2 + (i - 1) * .4, y: a.y + 12, z: a.z + Math.cos(p.facing) * 2 }, { speed: 50, trail: '#ffe8a0', look: LOOK.gold }); });
    runStd(c, {
      telegraph(c, pt, life) { c.kit.telegraph(pt, { r: e.radius, life: Math.max(.3, life), color: '#ffe8a0' }); },
      impact(c, hh, ctr, foes, i) {
        // two arrows of light a pulse, slanting down onto random spots of the field
        for (let j = 0; j < 2; j++) {
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * e.radius, x = ctr.x + Math.sin(a) * r, z = ctr.z + Math.cos(a) * r, gy = gyAt(c, x, z, ctr.y);
          const ent = flyArrow(c, { x: x - 1.2, y: gy + 9, z: z - .4 }, { x, y: gy + .3, z }, { speed: 60, trail: '#fff2c0', look: LOOK.gold, launched: true });
          c.kit.add(null, .16, (en, k) => { if (k >= 1) { c.kit.shock({ x, y: gy, z }, { color: '#fff2c0', r0: .1, r1: 1.2, life: .25 }); c.kit.debris({ x, y: gy + .1, z }, { n: 2, colors: ['#c8a878', '#fff2c0'], size: .08, speed: 2, up: 2, life: .4 }); } }).launched = true;
          void ent;
        }
        for (const f of foes) c.kit.flash(chest(f), { color: '#fff2c0', r: .9, life: .14 });
        if (i % 2 === 0) play('arrow_hit', .6);
        void h;
      },
    });
  },
  arc_pinning_volley(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0], foes = spread(c, 3, e.range);
    if (foes[0]) { p.facing = Math.atan2(foes[0].pos.x - p.pos.x, foes[0].pos.z - p.pos.z); c.origin.f = p.facing; }
    play('bow_draw', { sp: 1.5 });
    for (let i = 0; i < 3; i++) c.at(h.at + i * h.every, 'launch', () => {
      const f = foes.length ? foes[i % foes.length] : null; play('bow_twang', 1);
      if (!f) { flyArrow(c, hand(p), ahead(p, e.range, 1.2, (i - 1) * .2), { speed: 45, trail: '#c8b090', launched: true }); return; }
      homing(c, f, { bend: (i - 1) * .35, speed: 40, trail: '#c8b090', onHit: (foe, at) => {
        if (!strike(c, foe, h.beu)) return;
        play('arrow_hit', 1); c.kit.flash(at, { color: '#e8d8b8', r: .9, life: .16 });
        const r = c.core.cc(c, foe, e.cc[0], p.pos);
        if (tierOf(foe) === 'boss') brk(g, foe, ARC.arc_pinning_volley.brk / 3);
        else if (r === true) { c.kit.groundMark(foe.pos, { kind: 'sigil', color: '#c8a070', r: .9, life: 1.6, fade: .3 }); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; flyArrow(c, { x: foe.pos.x + Math.sin(a) * .8, y: foe.pos.y + 1.4, z: foe.pos.z + Math.cos(a) * .8 }, { x: foe.pos.x + Math.sin(a) * .5, y: foe.pos.y + .05, z: foe.pos.z + Math.cos(a) * .5 }, { speed: 30, launched: true }); } }
      } });
    });
    c.finish(e.dur + .3);
  },
  arc_moonvolley(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0], up = h.at - .1;
    p.inv = Math.max(p.inv || 0, 1.2); c.liftOwner = true; play('dash_zip', .9); play('magic', .8);
    c.kit.afterimage(p.rig, { color: '#dfe8ff', op: .5, life: .4 });
    // she leaps up and hangs there, the moon behind her, while the volley falls
    const hang = h.at + h.n * h.every;
    c.kit.add(null, hang + .45, (en) => { const t0 = en.t; p.lift = t0 < up ? 2.6 * Math.sin(Math.min(1, t0 / up) * PI / 2) : t0 < hang ? 2.6 + Math.sin(t0 * 3) * .1 : Math.max(0, 2.6 * (1 - (t0 - hang) / .45)); if (en.t >= hang + .44) { p.lift = 0; return false; } });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), glow('#e8f0ff', .0)); moon.geometry.userData.own = true;
    c.kit.add(moon, hang + .6, (en, k, dt, cam) => { const o = c.origin; moon.position.set(p.pos.x - Math.sin(o.f) * 2.2, p.pos.y + (p.lift || 0) + 3.4, p.pos.z - Math.cos(o.f) * 2.2); if (cam) moon.quaternion.copy(cam.quaternion); moon.material.opacity = Math.min(.75, en.t * 1.5) * (en.t > hang ? Math.max(0, 1 - (en.t - hang) / .6) : 1); });
    runStd(c, {
      // Roy 30.10 ("no attack should look like ... another"; the Twins' Hunt rained into the same sigil): no sigil here. A pool of
      // moonlight lies on the ground, a silver crescent turning in it, and moon dust drifts down through it while she hangs
      // (The Twins' Hunt: a ground split gold and silver, flames on Apollo's half)
      telegraph(c, pt, life) {
        c.kit.telegraph(pt, { r: e.radius, life: Math.max(.4, life), color: '#dfe8ff' });
        floorDisc(c, pt, e.radius, '#9fb8ff', .2, hang + .6); floorDisc(c, pt, e.radius * .8, '#eef4ff', .45, hang + .6, { ring: .84, arc: PI * 1.25, turn: .6, lift: .08 });
        c.kit.add(null, hang + .3, () => { if (Math.random() < .6) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * e.radius; g.fx?.spawn?.(V3(pt.x + Math.sin(a) * r, gyAt(c, pt.x, pt.z, pt.y) + 3 + Math.random() * 2, pt.z + Math.cos(a) * r), 1, { colors: ['#ffffff', '#dfe8ff', '#9fb8ff'], speed: .2, gravity: 1.6, life: 1.6, size: .11 }); } });
      },
      impact(c, hh, ctr, foes, i) {
        const from = { x: p.pos.x, y: p.pos.y + (p.lift || 0) + 1.6, z: p.pos.z };
        for (let j = 0; j < 3; j++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * e.radius, x = ctr.x + Math.sin(a) * r, z = ctr.z + Math.cos(a) * r, gy = gyAt(c, x, z, ctr.y); flyArrow(c, from, { x, y: gy + .2, z }, { speed: 55, trail: '#dfe8ff', look: LOOK.moon, launched: true }); c.at(c.t + .12, null, () => c.kit.shock({ x, y: gy, z }, { color: '#dfe8ff', r0: .1, r1: 1.1, life: .25 })); }
        if (i === 0) play('bow_twang', 1.2);
        if (i % 3 === 0) play('arrow_hit', .7);
        for (const f of foes) { c.kit.flash(chest(f), { color: '#e8f0ff', r: .9, life: .12 }); ARS.mark(g, f, ARC_STATUS.moon.dur); }
      },
      end(c) { c.kit.shock(c.point || p.pos, { color: '#e8f0ff', r0: .5, r1: e.radius + 1, life: .5 }); g.shake?.(.2); },
    });
    c.finish(hang + .6);
  },
  arc_caltrops(c) {
    const p = c.p, e = c.e, h = e.hits[0], life = h.n * h.every + .3;
    play('bow_draw', { sp: 1.4 });
    runStd(c, {
      telegraph() {},
      // Roy 31.10 (every archer skill an arrow): the caltrops ride an arrow that bursts where it lands
      windup(c) { c.at(.12, null, () => { const pt = c.point || ahead(p, 8, 0); play('bow_twang', .9); flyArrow(c, hand(p), { x: pt.x, y: gyAt(c, pt.x, pt.z, pt.y) + .3, z: pt.z }, { speed: 36, arc: 1.6, trail: '#d8a860', look: LOOK.glass, launched: true }); }); },
      impact(c, hh, ctr, foes, i) {
        if (i === 0) {
          // the field: a scatter of bronze caltrops glinting on the ground for its whole life
          c.kit.groundMark(ctr, { kind: 'crack', color: '#a8783a', r: e.radius, life, fade: .15, opacity: .55 }).launched = true;
          const mat = new THREE.MeshLambertMaterial({ color: '#b8864a' }); mat.userData.own = true;
          const grp = new THREE.Group(), gy = gyAt(c, ctr.x, ctr.z, ctr.y);
          for (let k = 0; k < 34; k++) { const a = k * 2.399, r = Math.sqrt((k + .5) / 34) * e.radius, x = Math.sin(a) * r, z = Math.cos(a) * r; const m = new THREE.Mesh(new THREE.TetrahedronGeometry(.12), mat); m.geometry.userData.own = true; m.position.set(x, gyAt(c, ctr.x + x, ctr.z + z, gy) - gy + .06, z); m.rotation.set(k, k * 1.7, k * .3); grp.add(m); }
          grp.position.set(ctr.x, gy, ctr.z);
          c.kit.add(grp, life, (en, k) => { if (k > .9) grp.scale.setScalar(1 - (k - .9) * 10 + .01); }).launched = true;
          play('pickup', .6); play('heavy_swing', .3);
        }
        for (const f of foes) { c.g.fx?.spawn?.(V3(f.pos.x, f.pos.y + .2, f.pos.z), 2, { colors: ['#b8864a', '#ffffff'], speed: 1.2, life: .3, gravity: 4, size: .06 }); }
      },
    });
    c.finish(life);
  },
  arc_eagle_eye(c) {
    const p = c.p, g = c.g, S = ARC_STATUS.eagle;
    play('bow_twang', .9); play('magic', .7); play('bell', .4);
    flyArrow(c, hand(p), { x: p.pos.x, y: p.pos.y + 4.2, z: p.pos.z }, { speed: 30, trail: '#d8f4ff', look: LOOK.star, launched: true }); // (Roy 31.10: the eagle is an arrow loosed skyward)
    // the eagle: a bird of light wheeling over her
    const bird = new THREE.Group(), m = glow('#d8f4ff', .85); boxM(bird, .2, .12, .5, m, 0, 0, 0); const wl = boxM(bird, .9, .04, .24, m, -.5, 0, 0), wr = boxM(bird, .9, .04, .24, m, .5, 0, 0);
    c.kit.add(bird, 1.6, (en) => { const a = en.t * 3; bird.position.set(p.pos.x + Math.sin(a) * 2.2, p.pos.y + 4 + Math.sin(en.t * 5) * .2, p.pos.z + Math.cos(a) * 2.2); bird.rotation.y = a + PI / 2; wl.rotation.z = Math.sin(en.t * 12) * .5; wr.rotation.z = -wl.rotation.z; }).launched = true;
    c.at(.25, 'launch', () => {
      c.kit.shock(p.pos, { color: '#d8f4ff', r0: 1, r1: S.r, life: .7 });
      let n = 0;
      for (const e of g.enemies || []) { if (e.dead || flat(e.pos, p.pos) > S.r) continue; if (e.hidden || e.state === 'lurk') { e.hidden = false; if (e.state === 'lurk') e.state = 'idle'; n++; g.floatAt?.(e.pos, L('נחשף!', 'Revealed!'), 'miss', (e.T?.height || 2) + .4); } e.revealUntil = Math.max(e.revealUntil || 0, now() + S.dur); }
      const fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: S.r, cap: S.n });
      for (const f of fs) { ARS.eagle(g, f); flyArrow(c, { x: p.pos.x, y: p.pos.y + 4, z: p.pos.z }, chest(f), { speed: 50, trail: '#d8f4ff', look: LOOK.star, launched: true }); }
      g.floatAt?.(p.pos, fs.length ? L(`עין הנשר (${fs.length})`, `Eagle Eye (${fs.length})`) : L('עין הנשר', 'Eagle Eye'), 'exp', 2.8);
      void n;
    });
    c.finish(.6);
  },
  // ---- tier 3
  arc_golden_net(c) {
    const p = c.p, g = c.g, e = c.e;
    play('throw', 1);
    runStd(c, {
      telegraph(c, pt, life) { c.kit.telegraph(pt, { r: e.radius, life: Math.max(.3, life), color: '#ffd24a' }); },
      windup(c) { c.at(.25, null, () => { const a = hand(p), pt = c.point || ahead(p, 6, 0); flyArrow(c, a, { x: pt.x, y: gyAt(c, pt.x, pt.z, pt.y) + 3, z: pt.z }, { speed: 40, trail: '#ffd24a', look: LOOK.gold }); }); },
      impact(c, hh, ctr, foes) {
        // the net: a golden grid dropping and settling, two seconds
        const grp = new THREE.Group(), m = glow('#ffd24a', .8), R = e.radius, gy = gyAt(c, ctr.x, ctr.z, ctr.y);
        for (let i = -4; i <= 4; i++) { const l = Math.sqrt(Math.max(0, 1 - (i / 4.4) ** 2)) * R * 2; boxM(grp, .05, .05, l, m, i * R / 4.4, 0, 0); boxM(grp, l, .05, .05, m, 0, 0, i * R / 4.4); }
        grp.position.set(ctr.x, gy + 3, ctr.z);
        c.kit.add(grp, 2.4, (en, k) => { grp.position.y = gy + .15 + Math.max(0, 3 * (1 - en.t / .2)); m.opacity = k > .8 ? (1 - k) * 4 : .85; }).launched = true;
        c.kit.shock(ctr, { color: '#ffd24a', r0: .4, r1: R, life: .35 });
        play('heavy_swing', .6); play('magic', .5);
        for (const f of foes) { if (tierOf(f) === 'boss') brk(g, f, ARC.arc_golden_net.brk); c.kit.flash(chest(f), { color: '#ffe9a0', r: .9, life: .2 }); }
      },
    });
  },
  arc_artemis_hound(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0], LIFE = h.at + (h.n - 1) * h.every + 4.6; // (+4 s of slack for the run to its prey; it leaves .6 s after its last bite)
    play('magic', .9); play('bell', .5);
    const dog = houndMesh('#dfe8ff', 1.1), pos = V3(p.pos.x - Math.sin(p.facing) * 1.2 + Math.cos(p.facing) * 1.2, p.pos.y, p.pos.z - Math.cos(p.facing) * 1.2 - Math.sin(p.facing) * 1.2);
    flyArrow(c, hand(p), { x: pos.x, y: pos.y + .2, z: pos.z }, { speed: 30, arc: .8, trail: '#dfe8ff', look: LOOK.moon, launched: true }); play('bow_twang', .8); // (Roy 31.10: the hound leaps out of a silver arrow)
    c.kit.runes(pos, { n: 5, r: .9, color: '#dfe8ff', life: .9, rise: 1 }); c.kit.flash({ x: pos.x, y: pos.y + .8, z: pos.z }, { color: '#ffffff', r: 1.6, life: .25 });
    let bites = 0, next = h.at, prey = null, face = p.facing, gone = null;
    const ent = c.kit.add(dog, LIFE, (en, k, dt) => {
      if (p.dead) return false;
      if (gone != null && en.t > gone + .6) return false;
      // its prey: her own target, else the nearest foe to her within 15 m; one that runs is chased (it is faster)
      if (!alive(prey) || flat(prey.pos, p.pos) > 18) { const t0 = alive(p._shotTgt) ? p._shotTgt : alive(c.tgt) ? c.tgt : null; prey = t0 && flat(t0.pos, p.pos) < 18 ? t0 : c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 15, cap: 1 })[0] || null; }
      const goal = prey ? prey.pos : { x: p.pos.x - Math.sin(p.facing) * 1.4 + Math.cos(p.facing) * 1.2, z: p.pos.z - Math.cos(p.facing) * 1.4 - Math.sin(p.facing) * 1.2 };
      const dx = goal.x - pos.x, dz = goal.z - pos.z, d = Math.hypot(dx, dz), want = prey ? (prey.radius || .5) + .7 : .3, sp = 9.5;
      if (d > want) { const st = Math.min(d - want, sp * dt); pos.x += dx / d * st; pos.z += dz / d * st; face = Math.atan2(dx, dz); }
      pos.y = gyAt(c, pos.x, pos.z, pos.y);
      dog.position.copy(pos); dog.rotation.y = face; runLegs(dog, en.t, d > want ? 1 : .15);
      dog.children.forEach((m) => { if (m.material) m.material.opacity = Math.min(.9, en.t * 3) * (gone != null ? Math.max(0, 1 - (en.t - gone) / .6) : k > .95 ? (1 - k) * 20 : 1); });
      if (Math.random() < .3) g.fx?.spawn?.(V3(pos.x, pos.y + .5, pos.z), 1, { colors: ['#dfe8ff', '#ffffff'], speed: .4, gravity: -.5, life: .4, size: .07 });
      if (en.t >= next && bites < h.n) {
        if (prey && alive(prey) && d < want + .6) {
          next = en.t + h.every; bites++;
          if (bites >= h.n) gone = en.t;
          if (strike(c, prey, h.beu, { from: pos })) { T1S.expose(g, prey); c.kit.flash(chest(prey), { color: '#ffffff', r: 1, life: .15 }); play('bite', .7); play('hit', .5); }
        } else next = en.t + .1;
      }
    });
    ent.launched = true;
    c.finish(LIFE);
  },
  storm(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0], T = h.n * h.every;
    play('bow_draw', { sp: 1.2 });
    c.at(.3, 'launch', () => {
      play('bow_twang', 1.2); play('storm_howl', .6);
      const o = c.origin, pts = [-1, 0, 1].map((s) => { const a = o.f + s * .45, d = 7; return { x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d }; });
      pts.forEach((pt, i) => { const gy = gyAt(c, pt.x, pt.z, p.pos.y); flyArrow(c, hand(p), { x: pt.x, y: gy + .2, z: pt.z }, { speed: 40, arc: 1.4, trail: '#d8f4ff', look: LOOK.star, launched: true }); c.at(.55, null, () => tornado(c, pt, i, T, h)); });
    });
    c.finish(.55 + T + .3);
  },
  // ---- tier 4
  arc_orions_hunt(c) {
    const p = c.p, g = c.g, e = c.e, [hA, hH] = e.hits;
    p.inv = Math.max(p.inv || 0, hA.at); play('magic', 1); play('bell', .6);
    const o = c.origin, dx = Math.sin(o.f), dz = Math.cos(o.f);
    // Orion rises behind her and draws; Sirius at his heel
    const orion = spiritMesh('#9fc8ff', '#fff2c0'), sir = houndMesh('#e8f0ff', 1.5);
    const base = { x: o.x - dx * 1.6, z: o.z - dz * 1.6 }, gy = gyAt(c, base.x, base.z, o.y);
    c.kit.add(orion, hA.at + .9, (en, k) => { orion.position.set(base.x, gy + Math.min(0, -3 + en.t * 6), base.z); orion.rotation.y = o.f; orion.scale.setScalar(1.25); orion.userData.mat.opacity = Math.min(.55, en.t) * (en.t > hA.at + .3 ? Math.max(0, 1 - (en.t - hA.at - .3) / .6) : 1); });
    c.kit.runes({ x: base.x, y: gy, z: base.z }, { n: 7, r: 1.6, color: '#9fc8ff', life: 1.2, rise: 2.4 });
    const sirE = c.kit.add(sir, hH.at + .5, (en) => { if (en.t < hA.at) { sir.position.set(o.x + dz * 1.4, gyAt(c, o.x + dz * 1.4, o.z - dx * 1.4, o.y), o.z - dx * 1.4); sir.rotation.y = o.f; runLegs(sir, en.t, .1); } else { const q = Math.min(1, (en.t - hA.at) / (hH.at - hA.at)), d = q * e.range; sir.position.set(o.x + dx * d, gyAt(c, o.x + dx * d, o.z + dz * d, o.y) + Math.sin(q * PI) * 1.4, o.z + dz * d); sir.rotation.y = o.f; runLegs(sir, en.t, 1); if (Math.random() < .5) g.fx?.spawn?.(sir.position.clone().setY(sir.position.y + .6), 2, { colors: ['#e8f0ff', '#9fc8ff'], speed: .6, life: .4, gravity: 0, size: .09 }); } sir.children.forEach((m) => { if (m.material) m.material.opacity = Math.min(.9, en.t * 2); }); });
    void sirE;
    runStd(c, {
      windup(c) {
        c.at(hA.at - .45, null, () => { play('bow_draw', { sp: .7 }); c.kit.flash({ x: base.x, y: gy + 2.6, z: base.z }, { color: '#ffffff', r: 2, life: .3 }); });
        c.at(hA.at - .05, null, () => { const a = { x: base.x + dx * .8, y: gy + 2.6, z: base.z + dz * .8 }, b = { x: o.x + dx * e.range, y: o.y + 1.2, z: o.z + dz * e.range }; play('bow_twang', 1.5); play('thunder_bolt', .5); g.shake?.(.35); flyArrow(c, a, b, { speed: 90, trail: '#fff2c0', scale: 4.5, size: .22, look: LOOK.star, launched: true }); for (let i = 1; i <= 8; i++) c.at(c.t + i * 3 / 90, null, () => c.kit.wall({ x: o.x + dx * i * 3, y: o.y, z: o.z + dz * i * 3 }, { color: '#9fc8ff', r0: .3, r1: 1.4, h: .7, life: .35 })); });
      },
      impact(c, h, ctr, foes) {
        for (const f of foes) {
          ARS.mark(g, f, STATUS.mark.dur); c.kit.flash(chest(f), { color: h.phase === 'hound' ? '#e8f0ff' : '#fff2c0', r: 1.4, life: .2 });
          if (h.phase === 'hound') c.core.cc(c, f, { k: 'launch', elite: .5, boss: 0 }, p.pos);
        }
        if (h.phase === 'hound') { play('heavy_swing', .8); play('bite', .7); g.shake?.(.3); } else if (foes.length) { play('arrow_hit', 1.2); g.hitstop?.(.08); }
      },
    });
  },
  arc_sun_volley(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0];
    c.core.buff(c, { speed: -.45, dur: h.n * h.every + .25, group: 'sunvolley' });
    play('bow_draw', { sp: 1.8 });
    // Roy 30.10 ("no attack should look like ... another"; it and the Pleiades were the same stream of homing arrows): Helios
    // rises in her bow hand, a blazing disc with a crown of turning rays held out before her; every arrow is loosed out of
    // the sun with a flare, and lands as a sunburst: a ring of heat on the ground and embers going up (the Pleiades: seven
    // stars over her head, each loosing its own arrow, threads of starlight joining the hits)
    const D = h.n * h.every + .25, sun = sunMesh(); let pulse = 0;
    c.kit.add(sun, D + .25, (en, k, dt, cam) => {
      const H = hand(p); sun.position.set(H.x + Math.sin(p.facing) * .4, H.y + .08, H.z + Math.cos(p.facing) * .4); if (cam) sun.quaternion.copy(cam.quaternion); sun.rotateZ(-en.t * 2.4);
      pulse = Math.max(0, pulse - (dt || .016) * 5); sun.scale.setScalar(Math.max(.01, Math.min(1, en.t * 5) * (1 + pulse * .6) * (en.t > D ? Math.max(0, 1 - (en.t - D) / .25) : 1)));
    });
    const fromSun = () => V3(sun.position.x, sun.position.y, sun.position.z);
    for (let i = 0; i < h.n; i++) c.at(h.at + i * h.every, 'launch', () => {
      if (p.dead) return;
      let f = alive(c.flags.tg) ? c.flags.tg : null;
      if (!f || flat(f.pos, p.pos) > e.range + 2) { f = (alive(p._shotTgt) && flat(p._shotTgt.pos, p.pos) < e.range ? p._shotTgt : null) || c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: e.range, arc: 2, cap: 1 })[0] || null; c.flags.tg = f; }
      play('bow_twang', .8); pulse = 1; c.kit.flash(fromSun(), { color: '#fff2c0', r: .55, life: .08 });
      if (!f) { flyArrow(c, fromSun(), ahead(p, e.range, 1.2, (Math.random() - .5) * .15), { speed: 60, trail: '#ffb040', look: LOOK.sun, launched: true }); return; }
      p.facing = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z);
      homing(c, f, { from: fromSun(), speed: 55, bend: (Math.random() - .5) * .25, trail: '#ffb040', look: LOOK.sun, onHit: (foe, at) => { if (strike(c, foe, h.beu)) {
        c.kit.shock({ x: at.x, y: foe.pos.y + .05, z: at.z }, { color: '#ffb040', r0: .2, r1: 1.3, life: .3 });
        g.fx?.spawn?.(at, 6, { colors: ['#ffd24a', '#ff8a3a', '#fff2c0'], speed: 2.2, gravity: -2.5, life: .6, size: .12, spread: .4 });
        if (i % 2) play('arrow_hit', .6); } } });
    });
    c.finish(h.at + h.n * h.every + .6);
  },
  arc_plague_arrows(c) {
    const p = c.p, e = c.e;
    play('bow_draw', { sp: 1.3 });
    runStd(c, {
      telegraph(c, pt, life) { c.kit.telegraph(pt, { r: e.radius, life: Math.max(.3, life), color: '#8fe05a' }); },
      windup(c) { c.at(.2, null, () => { const a = hand(p), pt = c.point || ahead(p, 8, 0); play('bow_twang', 1.1); for (let i = 0; i < 5; i++) { const an = i / 5 * TAU, x = pt.x + Math.sin(an) * e.radius * .6, z = pt.z + Math.cos(an) * e.radius * .6; flyArrow(c, a, { x, y: gyAt(c, x, z, pt.y) + .2, z }, { speed: 38, arc: 2.2, trail: '#8fe05a', look: LOOK.plague, launched: true }); } }); },
      impact(c, hh, ctr, foes) {
        c.kit.groundMark(ctr, { kind: 'sigil', color: '#6ac83a', r: e.radius, life: 2, fade: .4, opacity: .55 }).launched = true;
        for (let k = 0; k < 4; k++) c.g.fx?.spawn?.(V3(ctr.x + (Math.random() - .5) * e.radius, gyAt(c, ctr.x, ctr.z, ctr.y) + .4, ctr.z + (Math.random() - .5) * e.radius), 6, { colors: ['#8fe05a', '#3a6a2a', '#c8ff8a'], speed: 1.2, life: 1.4, gravity: -.8, size: .22, spread: 1 });
        play('proc_poison', .8); play('arrow_hit', .8);
        for (const f of foes) { ast(f).plague = true; ARS.plagued.add(f); }
      },
    });
  },
  arc_laurel_wreath(c) {
    const p = c.p, g = c.g;
    play('bow_twang', .8); play('heal_call', .6); play('bell', .5);
    flyArrow(c, hand(p), { x: p.pos.x, y: p.pos.y + 5, z: p.pos.z }, { speed: 28, trail: '#c8e070', look: LOOK.gold, launched: true }); // (Roy 31.10: a laurel arrow, its leaves fall into the wreath)
    // the wreath: a ring of gold leaves turning over her head while it lasts
    const grp = new THREE.Group(), m = glow('#c8e070', .9), m2 = glow('#ffd24a', .9);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, l = boxM(grp, .12, .03, .2, i % 2 ? m : m2, Math.sin(a) * .32, 0, Math.cos(a) * .32); l.rotation.y = a + .6; }
    c.kit.raw.add(grp, 10, (en, k) => { if (p.dead) return false; grp.position.set(p.pos.x, p.pos.y + (p.lift || 0) + 2.05, p.pos.z); grp.rotation.y += .02; m.opacity = m2.opacity = .9 * (k > .93 ? (1 - k) / .07 : Math.min(1, en.t * 3)); });
    c.kit.runes(p.pos, { n: 6, r: 1.1, color: '#ffd24a', life: .9, rise: 1 });
    runStd(c, { buff() { g.floatAt?.(p.pos, L('זר הדפנה: +10% קריטי', 'Laurel Wreath: +10% crit'), 'exp', 2.9); } });
  },
  // ---- tier 5
  arc_pleiades(c) {
    const p = c.p, e = c.e, h = e.hits[0], foes = spread(c, 7, e.range);
    if (foes[0]) { p.facing = Math.atan2(foes[0].pos.x - p.pos.x, foes[0].pos.z - p.pos.z); c.origin.f = p.facing; }
    play('bow_draw', { sp: 1.3 }); play('magic', .5);
    // Roy 30.10 ("no attack should look like ... another"; it and Sun Volley were the same stream of homing arrows): the Seven
    // Sisters kindle in a ring over her head and stay there, twinkling; each arrow leaves its own star, which flares as it
    // lets go, and every hit is joined to the one before by a thread of starlight, drawing the constellation across the foes
    // (Sun Volley: one blazing disc in her bow hand, embers where it lands)
    const S = [], life = Math.max(e.dur, h.at + h.n * h.every) + .35, starAt = (j) => { const a = j / 7 * TAU + c.origin.f; return V3(p.pos.x + Math.sin(a) * .95, p.pos.y + (p.lift || 0) + 2.45 + Math.cos(j * 2.1) * .14, p.pos.z + Math.cos(a) * .95); };
    for (let j = 0; j < 7; j++) { const st = starMesh(j % 2 ? '#bfe4ff' : '#e8f0ff'), d = { m: st, fl: 0 }; S.push(d);
      c.kit.add(st, life, (en, k, dt, cam) => { st.position.copy(starAt(j)); if (cam) st.quaternion.copy(cam.quaternion); d.fl = Math.max(0, d.fl - (dt || .016) * 4); const tw = .8 + .2 * Math.sin(en.t * 9 + j * 1.7); st.scale.setScalar(Math.max(.01, Math.min(1, en.t * 4 - j * .15) * tw * (1 + d.fl * .9) * (k > .85 ? (1 - k) / .15 : 1))); }); }
    let prev = null;
    for (let i = 0; i < h.n; i++) c.at(h.at + i * h.every, 'launch', () => {
      const f = foes.length ? foes[i % foes.length] : null, sj = S[i % 7], from = starAt(i % 7); sj.fl = 1; if (i % 2 === 0) play('bow_twang', .8);
      if (!f) { flyArrow(c, from, ahead(p, e.range, 1.2, (i - 3) * .12), { speed: 55, trail: '#e8f0ff', look: LOOK.star, launched: true }); return; }
      homing(c, f, { from, bend: (i - 3) * .22, speed: 46, trail: '#bfe4ff', look: LOOK.star, onHit: (foe, at) => { if (strike(c, foe, h.beu)) { c.kit.flash(at, { color: '#ffffff', r: .7, life: .14 }); if (prev) thread(c, prev, at, '#bfe4ff', .9); prev = at; if (i % 2) play('arrow_hit', .6); } } });
    });
    c.finish(e.dur + .6);
  },
  arc_twins_hunt(c) {
    const p = c.p, g = c.g, e = c.e, h = e.hits[0], burn = e.burn, T = h.at + h.n * h.every;
    p.inv = Math.max(p.inv || 0, h.at); play('magic', 1); play('bell', .7);
    // the Twins: Artemis silver on her left, Apollo gold on her right, both drawing
    const o = c.origin, sx = Math.cos(o.f), sz = -Math.sin(o.f), twins = [[-1, '#dfe8ff', '#bfd0ff'], [1, '#ffd88a', '#ffe9a0']].map(([s, col, bowC]) => {
      const m = spiritMesh(col, bowC), x = o.x + sx * s * 1.8 - Math.sin(o.f) * .8, z = o.z + sz * s * 1.8 - Math.cos(o.f) * .8, gy = gyAt(c, x, z, o.y);
      c.kit.add(m, T + .5, (en) => { m.position.set(x, gy + Math.min(0, -3 + en.t * 6), z); m.rotation.y = o.f; m.userData.mat.opacity = Math.min(.5, en.t) * (en.t > T ? Math.max(0, 1 - (en.t - T) / .5) : 1); });
      return { x, z, y: gy + 2.6 };
    });
    runStd(c, {
      // Roy 30.10 ("no attack should look like ... another"; the Moonvolley rained into the same sigil): the ground is split
      // between the Twins, a silver half and a gold half turning slowly; Artemis' arrows land in a cold silver ring, Apollo's in
      // tongues of flame (the Moonvolley: one pool of moonlight, a crescent in it and moon dust falling)
      telegraph(c, pt, life) {
        c.kit.telegraph(pt, { r: e.radius, life: Math.max(.4, life), color: '#fff2c0' });
        floorDisc(c, pt, e.radius, '#dfe8ff', .22, T + .4, { arc: PI, rot: c.origin.f, turn: .35 }); floorDisc(c, pt, e.radius, '#ffb040', .2, T + .4, { arc: PI, start: PI, rot: c.origin.f, turn: .35 });
        floorDisc(c, pt, e.radius, '#fff2c0', .8, T + .4, { ring: .94, lift: .08 });
      },
      impact(c, hh, ctr, foes, i) {
        const gold = i % 2 === 1, tw = twins[gold ? 1 : 0];
        for (let j = 0; j < 2; j++) {
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * e.radius, x = ctr.x + Math.sin(a) * r, z = ctr.z + Math.cos(a) * r, gy = gyAt(c, x, z, ctr.y), q = { x, y: gy, z };
          flyArrow(c, tw, { x, y: gy + .2, z }, { speed: 55, arc: 2.5, trail: gold ? '#ffd24a' : '#dfe8ff', look: gold ? LOOK.sun : LOOK.moon, launched: true });
          c.at(c.t + Math.max(.06, Math.hypot(x - tw.x, gy - tw.y, z - tw.z) / 55), null, () => { if (gold) g.fx?.spawn?.(V3(x, gy + .2, z), 5, { colors: ['#ffd24a', '#ff8a3a', '#ff5a1a'], speed: 1.2, gravity: -4, life: .5, size: .16, spread: .25 }); else c.kit.shock(q, { color: '#dfe8ff', r0: .1, r1: .9, life: .3 }); });
        }
        if (i % 3 === 0) play('bow_twang', .9);
        const seen = c.set('gold');
        for (const f of foes) {
          c.kit.flash(chest(f), { color: gold ? '#ffd24a' : '#e8f0ff', r: .8, life: .12 });
          if (!gold) ARS.mark(g, f, STATUS.mark.dur);
          else if (!seen.has(f)) { seen.add(f); c.core.dot(c, f, burn); }
        }
      },
      end(c) { g.shake?.(.25); },
    });
    c.finish(T + .6);
  },
  arc_sirius_strike(c) {
    const p = c.p, g = c.g;
    play('magic', .9);
    runStd(c, {
      windup(c) {
        const tg = c.markTgt || null;
        c.at(.05, null, () => {
          const f = c.markTgt; if (!f) return;
          // the Dog Star falls on its prey: a hound of white fire out of the sky
          const dog = houndMesh('#e8f4ff', 1.6), from = { x: f.pos.x - Math.sin(c.origin.f) * 6, y: f.pos.y + 9, z: f.pos.z - Math.cos(c.origin.f) * 6 };
          c.kit.add(dog, .55, (en, k) => { const q = Math.min(1, en.t / .48); dog.position.set(from.x + (f.pos.x - from.x) * q, from.y + (f.pos.y + .2 - from.y) * q * q, from.z + (f.pos.z - from.z) * q); dog.rotation.y = c.origin.f; dog.rotation.x = .6 * (1 - q); runLegs(dog, en.t, 1); if (Math.random() < .8) g.fx?.spawn?.(dog.position.clone().setY(dog.position.y + .6), 3, { colors: ['#ffffff', '#bfe4ff', '#e8f4ff'], speed: 1, life: .4, gravity: 0, size: .12 }); });
          c.kit.flash({ x: from.x, y: from.y, z: from.z }, { color: '#ffffff', r: 2.4, life: .3 });
          flyArrow(c, from, { x: f.pos.x, y: f.pos.y + .4, z: f.pos.z }, { speed: 22, scale: 4, size: .2, trail: '#e8f4ff', look: LOOK.star, launched: true }); play('bow_twang', 1.2); // (Roy 31.10: the Dog Star is a giant arrow, the hound its flame)
        });
        void tg;
      },
      impact(c, h, ctr, foes) {
        for (const f of foes) { T1S.expose(g, f); c.kit.impact(f.pos, { color: '#e8f4ff', r: 2, ringR: 2.4, chips: 8, h: 1 }); c.kit.groundMark(f.pos, { kind: 'crack', color: '#bfe4ff', r: 1.6, life: 1.6 }); g.floatAt?.(f.pos, L('סיריוס!', 'Sirius!'), 'crit', 2.8); }
        if (foes.length) { play('heavy_swing', 1); play('bite', .9); g.shake?.(.35); g.hitstop?.(.08); }
      },
    });
  },
  arc_star_mark(c) {
    const p = c.p, g = c.g, S = ARC_STATUS.star;
    play('magic', .9); play('bell', .6);
    c.kit.runes(p.pos, { n: 5, r: 1.2, color: '#e8f0ff', life: 1, rise: 1.4 });
    c.at(.25, 'launch', () => {
      const fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: S.r, cap: S.n });
      for (const f of fs) { ARS.star(g, f); flyArrow(c, { x: f.pos.x + .6, y: f.pos.y + 12, z: f.pos.z + .6 }, chest(f), { speed: 70, scale: 1.6, trail: '#e8f0ff', look: LOOK.star, launched: true }); c.kit.flash(chest(f), { color: '#ffffff', r: 1.2, life: .2 }); } // (Roy 31.10: arrows of starlight)
      g.floatAt?.(p.pos, L(`סימן הכוכבים (${fs.length})`, `Marked by the Stars (${fs.length})`), 'exp', 2.8);
      if (fs.length) play('thunder_bolt', .3);
    });
    c.finish(.6);
  },
};
// a storm out of an arrow (Tempest Volley): wanders toward the nearest foe for T s, pulling a little; its pulses strike at
// most once a pulse across the three (the table's budget is one foe's)
function tornado(c, at, i, T, h) {
  const g = c.g, grp = new THREE.Group(), m = glow('#d8f4ff', .45), m2 = glow('#ffffff', .6), rings = [];
  for (let k = 0; k < 7; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.35 + k * .18, .05, 4, 14), k % 2 ? m : m2); r.geometry.userData.own = true; r.rotation.x = PI / 2; r.position.y = k * .4; grp.add(r); rings.push(r); }
  const pos = { x: at.x, z: at.z }; let pulse = 0, acc = 0;
  const ent = c.kit.add(grp, T + .3, (en, k, dt) => {
    let best = null, bd = 6; for (const f of c.core.targets({ kind: 'circle', x: pos.x, z: pos.z, r: 6, cap: 3 })) { const d = flat(f.pos, pos); if (d < bd) { bd = d; best = f; } }
    const wob = Math.sin(en.t * 3 + i * 2) * 1.2;
    if (best) { const dx = best.pos.x - pos.x, dz = best.pos.z - pos.z, d = Math.hypot(dx, dz) || 1; pos.x += dx / d * Math.min(d, 3 * dt); pos.z += dz / d * Math.min(d, 3 * dt); }
    else { pos.x += Math.cos(en.t * 1.3 + i) * wob * dt; pos.z += Math.sin(en.t * 1.1 + i) * wob * dt; }
    const gy = gyAt(c, pos.x, pos.z, at.y || 0); grp.position.set(pos.x, gy, pos.z);
    rings.forEach((r, j) => { r.rotation.z += dt * (6 + j); r.position.x = Math.sin(en.t * 7 + j) * .08 * j; });
    m.opacity = .45 * (k > .85 ? (1 - k) / .15 : 1); m2.opacity = .6 * (k > .85 ? (1 - k) / .15 : 1);
    if (Math.random() < .5) g.fx?.spawn?.(V3(pos.x, gy + .3, pos.z), 1, { colors: ['#d8f4ff', '#a89874'], speed: 2, life: .4, gravity: -1, size: .1, spread: .8 });
    for (const f of c.core.targets({ kind: 'circle', x: pos.x, z: pos.z, r: 2.6, cap: 6 })) { if (tierOf(f) === 'normal' && !f.T?.heavy) { const dx = pos.x - f.pos.x, dz = pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1; if (d > .6) f.moveBy?.(dx / d * 1.6 * dt, dz / d * 1.6 * dt); } }
    acc += dt;
    while (acc >= h.every && pulse < h.n) { acc -= h.every; const set = c.set('pulse:' + pulse++); let n = 0; for (const f of c.core.targets({ kind: 'circle', x: pos.x, z: pos.z, r: c.e.radius, cap: c.e.cap })) if (strike(c, f, h.beu, { set, from: pos })) n++; if (n && pulse % 3 === 1) play('whirl_spin', .4); }
  });
  ent.launched = true;
}

// the reskins' packs (arrows in place of lances and orbs; the mechanics are the data runner's)
const RESKIN_RUN = {
  skill_020(c) {
    const p = c.p; play('bow_draw', { sp: 1.2 });
    runStd(c, {
      windup(c) { c.at(.28, null, () => { const a = hand(p), o = c.origin, b = { x: o.x + Math.sin(o.f) * c.e.range, y: a.y, z: o.z + Math.cos(o.f) * c.e.range }; play('bow_twang', 1); play('magic', .4); const ent = flyArrow(c, a, b, { speed: 55, trail: '#ffe9a0', look: LOOK.glass, launched: true }); const ring = new THREE.Mesh(new THREE.TorusGeometry(.32, .03, 4, 16), glow('#e8c070', .9)); ring.geometry.userData.own = true; c.kit.add(ring, .4, (en) => { if (ent.dead) return false; ring.position.copy(ent.obj.position); ring.lookAt(b.x, b.y, b.z); ring.rotation.z += .3; }).launched = true; }); },
      impact(c, h, ctr, foes) { for (const f of foes) { c.kit.groundMark(f.pos, { kind: 'sigil', color: '#e8c070', r: .9, life: 3, fade: .3 }); c.kit.flash(chest(f), { color: '#ffe9a0', r: .9, life: .18 }); } if (foes.length) play('arrow_hit', .9); },
    });
  },
  skill_018(c) {
    const p = c.p, e = c.e, h = e.hits[0], foes = spread(c, 3, e.range);
    play('magic', .6); play('bow_draw', { sp: 1.4 });
    // three arrows circle her, then go out one after the other on their own arcs
    const orbit = [0, 1, 2].map((i) => { const m = ARROW(c.g); m.scale.setScalar(.9); return c.kit.add(m, h.at, (en) => { const a = en.t * 9 + i * TAU / 3; m.position.set(p.pos.x + Math.sin(a) * 1.1, p.pos.y + 1.4 + Math.sin(en.t * 6 + i) * .1, p.pos.z + Math.cos(a) * 1.1); m.lookAt(p.pos.x + Math.sin(a + .5) * 1.1, p.pos.y + 1.4, p.pos.z + Math.cos(a + .5) * 1.1); }); });
    for (let i = 0; i < 3; i++) c.at(h.at + i * h.every, 'launch', () => {
      const from = orbit[i].obj?.position.clone() || hand(p); orbit[i].kill?.(); play('bow_twang', .8);
      const f = foes.length ? foes[i % foes.length] : null;
      if (!f) { flyArrow(c, from, ahead(p, e.range, 1.2, (i - 1) * .4), { speed: 40, trail: '#fff2c0', launched: true }); return; }
      homing(c, f, { from, bend: (i - 1) * .8, turn: 5, speed: 30, trail: '#fff2c0', look: LOOK.star, onHit: (foe, at) => { if (strike(c, foe, h.beu)) { c.kit.flash(at, { color: '#fff2c0', r: .8, life: .14 }); play('arrow_hit', .7); } } });
    });
    c.finish(h.at + 3 * h.every + 1.2);
  },
  skill_054(c) {
    play('bow_draw', { sp: 1.5 });
    runStd(c, {
      launch(c, from, dir, i) { if (i % 2 === 0) play('bow_twang', .8); const m = ARROW(c.g, LOOK.star); m.position.set(from.x, from.y + (i % 3 - 1) * .25, from.z); const ent = c.kit.add(m, 2); c.kit.trail(() => (ent.dead ? null : m.position), { color: '#bfe4ff', size: .05, life: .18, dur: 1, every: .012 }); return ent; },
      contact(c, at, foe) { if (foe) { c.kit.flash(at, { color: '#e8f0ff', r: .7, life: .12 }); play('arrow_hit', .5); } },
    });
  },
  skill_013(c) {
    const p = c.p, g = c.g; play('bow_draw', { sp: 1.2 }); play('lightning', .4);
    runStd(c, {
      windup(c) { c.at(.28, null, () => { const a = hand(p), o = c.origin, b = { x: o.x + Math.sin(o.f) * c.e.range, y: a.y, z: o.z + Math.cos(o.f) * c.e.range }; play('bow_twang', 1); play('thunder_bolt', .5); flyArrow(c, a, b, { speed: 80, trail: '#bfe4ff', look: LOOK.bolt, launched: true }); bolt(c.kit, a, b, '#bfe4ff', .25, .06); g.flash?.(.05, '#d8ecff'); }); },
      impact(c, h, ctr, foes) {
        for (const f of foes) c.kit.flash(chest(f), { color: '#e8f4ff', r: 1, life: .16 });
        // the combo (9: "lightning, leaps to the marked"): a spark of it to up to 3 marked foes the line missed, within 12 m
        const fx = new Set(foes), first = foes[0]; if (!first) return; let n = 0;
        for (const m of c.core.targets({ kind: 'circle', x: first.pos.x, z: first.pos.z, r: 12, cap: 8 })) { if (n >= 3 || fx.has(m) || !marked(m)) continue; n++; bolt(c.kit, chest(first), chest(m), '#bfe4ff', .25, .05); strike(c, m, h.beu * .25, { from: first.pos }); }
        play('arrow_hit', .9);
      },
    });
  },
  skill_044(c) {
    const p = c.p; play('bow_draw', { sp: 1.2 });
    runStd(c, {
      windup(c) { c.at(.22, null, () => { for (const d of [3, 6.5]) { const q = ahead(p, d, 1.25); const r = new THREE.Mesh(new THREE.RingGeometry(.25, .55, 16), glow('#b08aff', .9)); r.geometry.userData.own = true; r.material.side = THREE.DoubleSide; r.position.set(q.x, q.y, q.z); r.rotation.y = p.facing; c.kit.add(r, .7, (en, k) => { r.material.opacity = .9 * (1 - k); r.rotation.z += .2; }); } }); },
      launch(c, from) { play('bow_twang', 1); const m = ARROW(c.g, LOOK.rift); m.position.set(from.x, from.y, from.z); const ent = c.kit.add(m, 2); c.kit.trail(() => (ent.dead ? null : m.position), { color: '#b08aff', size: .07, life: .22, dur: 1, every: .012 }); return ent; },
      contact(c, at, foe) {
        play('arrow_hit', 1); c.kit.flash(at, { color: '#e0ccff', r: 1, life: .18 });
        // a slowed or pinned foe takes one more wave (9: "pays off: slowed / pinned")
        if (foe && alive(foe) && foe.slowT > 0 && !c.flags.wave) { c.flags.wave = true; const h = c.e.hits[0]; c.at(c.t + .15, null, () => { if (strike(c, foe, h.beu * .3, { from: at })) { c.kit.shock(foe.pos, { color: '#b08aff', r0: .2, r1: 1.8, life: .35 }); play('magic', .5); } }); }
      },
    });
  },
  // Roy 30.10 ("no attack should look like another"): Rift Volley opened the same two violet rings Rift Arrow does, with the
  // same violet arrow. Its rifts are now tears in the world: two tall jagged slits, black inside and burning magenta at the
  // edge, that split open from the middle and suck motes in; the arrow dives into the near one and a black void-arrow
  // (LOOK.tear) bursts from the far one in a spray of dark splinters. The hits, their times and the line are the runner's, as before.
  skill_068(c) {
    const p = c.p; play('bow_draw', { sp: 1.1 });
    runStd(c, {
      windup(c) {
        const o = c.origin, R = c.e.range;
        c.at(.15, null, () => { play('void_open', .5); for (const d of [1.6, R]) { const q = { x: o.x + Math.sin(o.f) * d, y: p.pos.y + 1.25, z: o.z + Math.cos(o.f) * d }; const t = riftTear(); t.position.set(q.x, q.y, q.z); t.rotation.y = o.f + PI / 2; /* (the slit stands along the line: from her camera it reads as a tear, and the arrow runs through its length) */ c.kit.add(t, 1.05, (en, k) => { t.scale.set(1, Math.min(1, en.t * 7) * (k > .8 ? (1 - k) / .2 : 1), 1); t.children[1].material.opacity = .9 * (.75 + Math.sin(en.t * 30) * .25); if (Math.random() < .5) c.g.fx?.spawn?.(V3(q.x + (Math.random() - .5) * 1.6, q.y + (Math.random() - .5) * 1.8, q.z + (Math.random() - .5) * 1.6), 1, { colors: ['#ff5ad8', '#2a1438'], speed: -1.5, gravity: 0, life: .3, size: .07 }); }); } });
        c.at(.35, null, () => { const a = hand(p), q1 = ahead(p, 1.6, 1.25), q2 = { x: o.x + Math.sin(o.f) * R, y: p.pos.y + 1.25, z: o.z + Math.cos(o.f) * R }; play('bow_twang', 1.1); flyArrow(c, a, q1, { speed: 50, look: LOOK.tear }); c.at(c.t + .1, null, () => { play('void_collapse', .4); c.g.fx?.spawn?.(V3(q2.x, q2.y, q2.z), 10, { colors: ['#1a0c24', '#ff5ad8', '#ffd8f4'], speed: 3.2, gravity: 2, life: .4, size: .09 }); flyArrow(c, q2, { x: q2.x + Math.sin(o.f) * 4, y: q2.y, z: q2.z + Math.cos(o.f) * 4 }, { speed: 50, trail: '#ff5ad8', look: LOOK.tear, scale: 1.25, launched: true }); }); });
      },
      impact(c, h, ctr, foes) { for (const f of foes) c.kit.flash(chest(f), { color: '#ff9ae8', r: .9, life: .14 }); if (foes.length) play('arrow_hit', .7); },
    });
  },
};
// Rift Volley's tear (skill_068): a tall jagged slit standing across the line, black core and a magenta rim; its shape is made
// once and shared (the materials are the cast's own: the kit fades them)
let TEAR_G = null, TEAR_RIM = null;
function riftTear() {
  if (!TEAR_G) {
    const pts = [[0, 1], [.12, .55], [.06, .3], [.2, 0], [.08, -.35], [.14, -.6], [0, -1], [-.1, -.55], [-.05, -.25], [-.18, .05], [-.07, .4], [-.13, .7]];
    const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
    TEAR_G = new THREE.ShapeGeometry(sh); TEAR_RIM = new THREE.ShapeGeometry(sh); TEAR_G.scale(1.6, 1.15, 1); TEAR_RIM.scale(3, 1.3, 1);
  }
  const g = new THREE.Group(), core = new THREE.Mesh(TEAR_G, new THREE.MeshBasicMaterial({ color: '#0a0410', side: THREE.DoubleSide, transparent: true, opacity: .95, depthWrite: false })), rim = new THREE.Mesh(TEAR_RIM, glow('#ff5ad8', .9));
  core.material.userData.own = true; rim.material.side = THREE.DoubleSide; rim.position.z = -.01; core.renderOrder = 3; g.add(core, rim); // (children[1]: the rim the update pulses)
  g.scale.set(1, 0, 1); return g;
}
// Primordial Shot (072): its own pack, its full charge a high Break on a boss (12.3)
// Apollo's Ray, Constellation Lock: their own packs (the core's bonus on a debuffed / marked foe)

// the icons (24 px)
const ICON = {
  arc_power_shot(d, c) { d.line(2, 22, 20, 4, '#c8a878', 2); d.poly([[17, 2], [23, 1], [22, 7]], '#ffffff'); d.disk(21, 3, 3, '#fff2c0'); for (let i = 0; i < 3; i++) d.ring(8 + i * 2, 16 - i * 2, 6 - i * 1.5, i ? c : '#ffd24a'); },
  arc_pinning_volley(d, c) { for (let i = 0; i < 3; i++) { const x = 5 + i * 6; d.line(x, 3, x + 2, 17, '#c8a878'); d.poly([[x + 1, 17], [x + 4, 17], [x + 2.5, 21]], '#e8e8e8'); } d.line(2, 21, 22, 21, c); d.p(12, 20, '#ffffff'); },
  arc_moonvolley(d, c) { d.disk(12, 8, 6, '#dfe8ff'); d.disk(14, 7, 5, '#14182c'); for (let i = 0; i < 5; i++) { const x = 4 + i * 4; d.line(x, 12, x - 2, 22, '#e8f0ff'); d.p(x - 2, 22, '#ffffff'); } d.ring(12, 8, 7, c); },
  arc_caltrops(d, c) { for (const [x, y] of [[6, 16], [12, 12], [18, 17], [9, 20], [16, 8]]) { d.poly([[x, y - 3], [x + 3, y + 2], [x - 3, y + 2]], '#b8864a'); d.p(x, y, '#ffe0a0'); } d.ring(12, 15, 10, c); },
  arc_eagle_eye(d, c) { d.poly([[2, 10], [12, 6], [22, 10], [12, 9]], '#d8f4ff'); d.disk(12, 15, 5, '#3a6a8a'); d.disk(12, 15, 3, c); d.disk(12, 15, 1.4, '#14182c'); d.p(11, 14, '#ffffff'); },
  arc_golden_net(d, c) { for (let i = 0; i < 5; i++) { d.line(3 + i * 4.5, 3, 3 + i * 4.5, 21, '#ffd24a'); d.line(3, 3 + i * 4.5, 21, 3 + i * 4.5, '#ffd24a'); } d.ring(12, 12, 10, c); },
  arc_artemis_hound(d, c) { d.rect(5, 11, 12, 5, '#dfe8ff'); d.rect(15, 8, 6, 5, '#dfe8ff'); d.rect(19, 6, 2, 3, '#dfe8ff'); d.rect(5, 16, 2, 5, '#bfd0ff'); d.rect(14, 16, 2, 5, '#bfd0ff'); d.line(5, 12, 1, 8, '#bfd0ff'); d.p(19, 9, c); d.disk(4, 4, 3, '#e8f0ff'); },
  arc_orions_hunt(d, c) { for (const [x, y] of [[6, 4], [10, 6], [14, 5], [9, 12], [12, 12], [15, 12], [7, 20], [17, 19]]) d.disk(x, y, 1.3, '#e8f0ff'); d.line(9, 12, 15, 12, c); d.line(2, 22, 22, 2, '#fff2c0', 2); d.poly([[19, 1], [23, 1], [23, 5]], '#ffffff'); },
  arc_sun_volley(d, c) { d.disk(6, 12, 5, '#ffd24a'); d.disk(6, 12, 3, '#fff2c0'); for (let i = 0; i < 4; i++) { const y = 5 + i * 4.5; d.line(11, y, 22, y + 1, '#ffd88a'); d.p(22, y + 1, '#ffffff'); } d.ring(6, 12, 7, c); },
  arc_plague_arrows(d, c) { for (let i = 0; i < 3; i++) { const x = 5 + i * 6; d.line(x, 3, x + 3, 16, '#5a7a3a'); d.poly([[x + 2, 16], [x + 5, 16], [x + 3.5, 19]], '#8fe05a'); } d.disk(12, 20, 4, '#3a6a2a'); d.disk(10, 19, 2, c); d.p(15, 21, '#c8ff8a'); },
  arc_laurel_wreath(d, c) { for (let i = 0; i < 12; i++) { const a = PI * .15 + i / 11 * PI * 1.7, x = 12 + Math.cos(a) * 8, y = 13 + Math.sin(a) * 8; d.disk(x, y, 2, i % 2 ? '#8ab84a' : '#c8e070'); } d.disk(12, 4, 2, c); },
  arc_pleiades(d, c) { for (const [x, y] of [[5, 6], [9, 4], [13, 7], [7, 11], [11, 12], [16, 10], [19, 5]]) { d.disk(x, y, 1.6, '#e8f0ff'); d.p(x, y, '#ffffff'); } d.line(3, 22, 18, 15, '#bfe4ff'); d.ring(12, 9, 9, c); },
  arc_twins_hunt(d, c) { d.disk(7, 8, 5, '#dfe8ff'); d.disk(9, 7, 4, '#14182c'); d.disk(17, 8, 5, '#ffd24a'); d.disk(17, 8, 3, '#fff2c0'); for (let i = 0; i < 4; i++) { d.line(4 + i * 5, 14, 3 + i * 5, 22, i % 2 ? '#ffd88a' : '#dfe8ff'); } d.p(12, 3, c); },
  arc_sirius_strike(d, c) { d.disk(18, 5, 3, '#ffffff'); d.line(18, 5, 8, 18, '#bfe4ff', 2); d.rect(4, 16, 9, 4, '#e8f4ff'); d.rect(11, 14, 4, 3, '#e8f4ff'); d.ring(9, 19, 6, c); },
  arc_star_mark(d, c) { const pts = []; for (let i = 0; i < 10; i++) { const a = -PI / 2 + i / 10 * TAU, r = i % 2 ? 4 : 10; pts.push([12 + Math.cos(a) * r, 12 + Math.sin(a) * r]); } d.poly(pts, '#e8f0ff'); d.disk(12, 12, 2.5, c); d.p(12, 12, '#ffffff'); },
  spearrain(d, c) { for (let i = 0; i < 6; i++) { const x = 3 + i * 3.6, y = 3 + (i % 3) * 3; d.line(x + 3, y, x, y + 12, '#ffe8a0'); d.poly([[x - 1, y + 11], [x + 2, y + 11], [x, y + 15]], '#ffffff'); } d.line(1, 22, 23, 22, c); },
  storm(d, c) { for (let i = 0; i < 3; i++) { const x = 5 + i * 7; for (let k = 0; k < 4; k++) d.line(x - 3 + k, 20 - k * 5, x + 3 - k, 20 - k * 5, '#d8f4ff'); } d.line(2, 4, 12, 9, '#c8a878'); d.poly([[11, 7], [15, 10], [11, 11]], '#ffffff'); d.p(20, 3, c); },
};

// ------------------------------------------------------------------------------------------- install
export function installJobArcher(g, { ui } = {}) {
  if (g.jobArcher) return g.jobArcher;
  ARS.g = g;
  // ---- the new skills: SKILLS records, casts, packs, icons
  for (const d of NEW) {
    const A = ARC[d.id], e = { ...d, lvl: A.lvl, cost: A.cost, budget: +budgetOf(d).toFixed(3), slot: d.slot || 'job', seg: 0, mana: A.ult ? 250 : manaFor(A.cost, A.lvl, A.tier), cdS: A.cd, k: tierK(A.lvl, A.tier), ready: true, vfx: 'vfx_' + d.id, sfx: 'sfx_' + d.id, icon: 'icon_' + d.id, node: d.node || { req: [] } };
    const s = toSkill(e);
    s.anim = d.anim; s.source = SRC; s.cd = A.cd; s.unlock = A.lvl; s.onMove = !!d.onMove; s.carry = !!d.carry; s.jobArc = true; s.tags = d.tags;
    SKILLS[d.id] = s;
    PACKS[d.id] = { run: RUN[d.id], icon: ICON[d.id] };
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
  }
  // ---- Rain of Arrows and Tempest Volley: a catalog entry and a cast of their own (their campaign record keeps everything else)
  for (const d of OLD_CAT) {
    const s = SKILLS[d.id]; if (!s) continue;
    const A = ARC[d.id], e = { ...d, lvl: A.lvl, cost: A.cost, budget: +budgetOf(d).toFixed(3), slot: 'job', seg: 0, mana: manaFor(A.cost, A.lvl, A.tier), cdS: A.cd, k: tierK(A.lvl, A.tier), ready: true };
    s.cat = e; s.catalog = true; s.name = d.name; s.desc = d.desc; s.source = SRC; s.anim = d.anim; s.dur = d.dur; s.needs = null; s.tags = d.tags; s.radius = d.radius; s.range = d.range; s.aim = Math.max(8, d.range);
    PACKS[d.id] = { run: RUN[d.id], icon: ICON[d.id] };
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, true); p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
  }
  // ---- the inherited Path of Ascent skills: online names, words, tags; the six that loosed lances or orbs loose arrows
  for (const [id, R] of Object.entries(RESKIN)) {
    const s = SKILLS[id], e = s?.cat; if (!e) continue;
    s.name = e.name = R.name; s.desc = e.desc = R.desc; e.tags = s.tags = R.tags; e.arrow = R.tags.includes('arrow');
    for (const k of ['tgt', 'cap', 'range']) if (R[k] != null) e[k] = R[k];
    if (RESKIN_RUN[id]) PACKS[id] = { ...(PACKS[id] || {}), run: RESKIN_RUN[id] };
  }
  for (const id of ['skill_011', 'skill_006', 'skill_080', 'skill_023', 'skill_039', 'skill_062', 'skill_056', 'chain']) { const s = SKILLS[id], ov = JOB_SKILLS[id]; if (s && ov) { s.name = ov.name; if (s.cat) s.cat.name = ov.name; } }
  installArcherArrows(g); // (after the names above: the reworked skills' online names, words and arrows)
  // (7.3 / 6.2a: the weapon each needs is the jobs.js lock's, from JOB_SKILLS; castSkill's own check stays out of it)
  for (const id of Object.keys(ARC)) { const s = SKILLS[id]; if (s) { s.needs = null; s.jobNeeds = ARC[id].needs || null; s.source = SRC; } }
  for (const id of Object.values(ULTS)) { const s = SKILLS[id]; if (s) { s.ult = true; if (s.cat) s.cat.slot = 'ult'; } }

  // ---- the numbers by her job level and tier (7.1, 7.2, 13.4): cooldown, mana, damage
  let key = '';
  const refresh = (force) => {
    const H = g.hero; if (!H) return;
    const L0 = H.level || 1, tier = tierNow(), knob = tier >= 2 ? TIER_MUL[tier] || 1 : 1, W = H.W, unit = W ? skillBase(W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1) : 1;
    const k2 = `${L0}|${tier}|${H.weapon}|${Math.round(unit * 100)}|${g.jobs?.active}`; if (k2 === key && !force) return; key = k2;
    for (const [id, A] of Object.entries(ARC)) {
      const s = SKILLS[id]; if (!s) continue;
      const K = tierK(L0, A.tier) * (JOB_MUL.archer || 1) * knob; // (the skill's own tier window: jobt1data.js)
      s.cd = A.cd; s.mana = A.ult ? 250 : manaFor(A.cost, L0, A.tier);
      const e = s.cat;
      if (e) { e.cdS = A.cd || .01; e.mana = s.mana; e.k = K; }
      if (id === 'chain') { s.power = +(K * A.beu / 5).toFixed(4); continue; } // (the blows on one foe: five zaps of a fifth, below)
      if (!A.beu || !e) continue;
      const b0 = (e._b0 ||= { budget: e.budget || budgetOf(e), hits: (e.hits || []).map((h) => h.beu), dot: e.dot?.beu, burn: e.burn?.beu });
      const f = A.beu / b0.budget;
      (e.hits || []).forEach((h, i) => { h.beu = +(b0.hits[i] * f).toFixed(4); }); if (e.dot) e.dot.beu = +(b0.dot * f).toFixed(4); if (e.burn) e.burn.beu = +(b0.burn * f).toFixed(4);
      e.budget = A.beu; s.power = +((e.hits?.[0]?.beu || 0) * K).toFixed(3);
    }
  };
  // the masteries' numbers and the tier knob on the tier-1 skills (written every half second: jobt1.js rewrites its own on change)
  const masteries = () => {
    const tier = tierNow(), on = isArcher();
    const ds = SKILLS.arc_double_shot?.cat; if (ds?.hits?.[0]) ds.hits[0].n = on && tier >= MASTERY.doubleShotArrows.tier ? MASTERY.doubleShotArrows.n : 2;
    const sn = SKILLS.arc_snare_arrow; if (sn) { sn.cd = T1.arc_snare_arrow.cd - (on && tier >= MASTERY.snareCd.tier ? MASTERY.snareCd.less : 0); if (sn.cat) sn.cat.cdS = sn.cd; }
    const ps = SKILLS.arc_power_shot?.cat; if (ps?.hits?.[0]) { const CH = on && tier >= MASTERY.powerCharge.tier ? MASTERY.powerCharge.secs : 1; ps.hits[0].at = CH + .12; ps.dur = CH + .35; SKILLS.arc_power_shot.dur = ps.dur; }
    // zephyr (an old record, no cast of the core): its power field x the knob (and x1.15 at 5), over whatever jobt1.js last wrote
    const z = SKILLS.zephyr; if (z && z.power != null) { if (z.power !== z._arcSet) z._arcBase = z.power; const m = on ? oldMul('zephyr', tier) : 1; z.power = z._arcSet = +(z._arcBase * m).toFixed(4); }
  };
  // the knob and the T5 mastery on a cast: tier-1 skills x TIER_MUL[tier] (x1.15 at 5); tier-2 ones x1.15 at 5
  function oldMul(id, tier = tierNow()) {
    if (T1[id]?.job === 'archer' && tier >= 2) return (TIER_MUL[tier] || 1) * (tier >= MASTERY.oldSkills.tier ? MASTERY.oldSkills.mul : 1);
    if (ARC[id]?.tier === 2 && tier >= MASTERY.oldSkills.tier) return MASTERY.oldSkills.mul;
    return 1;
  }
  let acc = 0, hookedCore = null, hookedFx = null;
  g.updaters?.push({ fn: (dt) => { if ((acc += dt) < .5) return; acc = 0; refresh(); masteries(); hookCore(); hookFx(); freeGifts(); plagueTick(); scyRefresh(); } });
  setTimeout(() => { refresh(true); masteries(); }, 0);

  // ---- the core: the knob on old skills' casts, the masteries on its events
  function hookCore() {
    const core = g.skillCore; if (!core || hookedCore === core) return; hookedCore = core;
    const start0 = core.start.bind(core);
    core.start = (id, o) => { const c = start0(id, o); if (isArcher()) { const m = oldMul(id); if (m !== 1) c.k *= m; } return c; };
    core.on((ev) => {
      if (ev.type === 'strike' && ev.r === true && ev.cast) {
        const c = ev.cast;
        if (c.id === 'arc_piercing_arrow' && has('piercingBreak')) brk(g, ev.e, MASTERY.piercingBreak.brk);
        if (c.id === 'skill_072') { const hf = c.e.hits?.find((h) => h.cond === 'full'); if (hf && Math.abs(ev.beu - hf.beu) < 1e-6) brk(g, ev.e, ARC.skill_072.brk); } // (its full charge: a high Break)
      }
      if (ev.type === 'status' && ev.cast?.id === 'arc_plague_arrows') { ast(ev.e).plague = true; ARS.plagued.add(ev.e); }
    });
  }
  // ---- Hunter's Mark: on 2 foes from tier 3; a boss slowed 5% from tier 5
  const mark0 = T1S.mark; T1S.mark = (gg, e) => { mark0(gg, e); if (isArcher()) bossSlow(e); };
  const hm = PACKS.arc_hunters_mark;
  if (hm?.run && !hm._arc) {
    const run0 = hm.run; hm._arc = true;
    hm.run = (c) => {
      run0(c);
      if (!has('markTargets')) return;
      const p = c.p, R = c.e.range || 22;
      c.at(.38, 'launch', () => {
        const first = alive(c.tgt) ? c.tgt : null;
        const f2 = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: R, arc: 2.4, cap: 4 }).find((f) => f !== first && !(f._t1?.mark > now()));
        if (!f2) return;
        play('bow_twang', .8); flyArrow(c, hand(p), chest(f2), { speed: 55, trail: '#ffe08a', launched: true });
        c.at(c.t + Math.min(.4, flat(p.pos, f2.pos) / 55), 'impact', () => { if (alive(f2)) { T1S.mark(g, f2); T1S.markFx(g, f2); } });
      });
      c.finish(1.2);
    };
  }

  // ---- Chain Lightning (an old cast, a trigger on her weapon; skillbook.js chainProc): online the struck foe takes a zap of a
  // fifth of the table's budget on each of its first five procs (the table's BEU is one foe's), and every marked foe within
  // 12 m is struck too (9: "the lightning leaps to all the marked"); its own leaps never fire it again
  let cur = null;
  function hookFx() {
    const fx = g.skillFx; if (!fx || hookedFx === fx) return; hookedFx = fx;
    const cp0 = fx.chainProc.bind(fx);
    fx.chainProc = (e) => {
      if (cur && cur.el === 'lightning' && cur.stun != null && !cur.skill) return; // (a leap of its own)
      const A = fx.chainArm, mine = !!A && A.s === SKILLS.chain && isArcher();
      cp0(e);
      if (!mine || !fx.chainArm || !alive(e)) return;
      const s = A.s, from = e.pos.clone();
      if ((A.zaps = (A.zaps || 0)) < 5) { A.zaps++; g.hitEnemy(e, s.power, false, from, { skill: true, el: 'lightning', knock: .1, stun: s.stun, chainZap: true }); bolt(g.skillCore.kit, { x: e.pos.x, y: e.pos.y + 6, z: e.pos.z }, chest(e), '#a8d8ff', .2, .06); zapArrow(g.skillCore.kit, { x: e.pos.x + .4, y: e.pos.y + 6, z: e.pos.z + .4 }, chest(e), { look: LOOK.bolt, speed: 70, trail: '#a8d8ff' }); }
      let n = 0;
      for (const m of g.enemies || []) { if (m === e || !alive(m) || n >= 4 || flat(m.pos, e.pos) > 12 || !marked(m)) continue; n++; bolt(g.skillCore.kit, chest(e), chest(m), '#a8d8ff', .25, .05); g.hitEnemy(m, s.power * .6, false, from, { skill: true, el: 'lightning', stun: s.stun, chainZap: true }); }
    };
  }

  // ---- every blow: the stronger mark (12.4), +6% on a marked foe from tier 4, the Scythian crit
  const wrapItems = (v) => {
    if (!v || v._arc) return; v._arc = true;
    const pre0 = v.pre.bind(v), crit0 = v.critAdd.bind(v);
    v.pre = (e, info = {}) => {
      const P = pre0(e, info); if (!e) return P;
      let k = takenRatio(e);
      if (has('vsMarked') && cur && (cur.shot || cur.tags?.includes('arrow')) && marked(e)) k *= 1 + MASTERY.vsMarked.add;
      return k === 1 ? P : { ...P, mul: P.mul * k };
    };
    v.critAdd = (e) => crit0(e) + (isArcher() && e?._arc?.star > now() && !(e._t1?.mark > now()) ? ARC_STATUS.star.crit : 0);
  };
  const D = Object.getOwnPropertyDescriptor(g, 'items');
  let items = g.items; wrapItems(items);
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => (D?.get ? D.get() : items), set: (v) => { if (D?.set) D.set(v); else items = v; wrapItems(D?.get ? D.get() : v); } });
  // her blow's own extra (an arrow? set_scythian's crit), round g.hitEnemy and g.basicHit (her shots, jobarms.js)
  const arrowBlow = (x) => !!x && (x.shot || x.tags?.includes('arrow')) && !x.chainZap;
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    if (arrowBlow(extra) && isArcher() && scyArrow(e)) extra = { ...extra, critAdd: (extra.critAdd || 0) + 1 };
    const was = cur; cur = extra; try { return hit0(e, mul, heavy, from, extra); } finally { cur = was; }
  };
  const basic0 = g.basicHit;
  if (basic0) g.basicHit = (e, mul, heavy, from, extra = {}) => {
    if (arrowBlow(extra) && isArcher() && scyArrow(e)) extra = { ...extra, critAdd: (extra.critAdd || 0) + 1 };
    const was = cur; cur = extra; try { return basic0(e, mul, heavy, from, extra); } finally { cur = was; }
  };

  // ---- set_scythian (6.6): every Nth arrow on a marked foe is a sure critical (N by the pieces worn: 8 / 7 / 6 / 5 at 2 / 3 / 4 / 5)
  let scyN = 0;
  function scyRefresh() { const H = g.hero; if (!H) return; let c = 0; try { c = setCounts({ weapon: H.weapon, gear: H.gear, level: H.level }).counts.scythian | 0; } catch { c = 0; } scyN = c >= 2 ? SCYTHIAN_EVERY[Math.min(5, c) - 2] : 0; }
  // counts one arrow on e (her shots and her bow skills' blows); true when this one is the sure critical
  const scyArrow = (e) => { if (!scyN || !e || !marked(e)) return false; const a = ast(e); a.scy = (a.scy || 0) + 1; return a.scy % scyN === 0; };

  // ---- the plague's leap (Plague Arrows): a dead infected foe hands it to the nearest within 6 m
  function plagueTick() {
    const core = g.skillCore; if (!core || !ARS.plagued.size) return;
    const c = SKILLS.arc_plague_arrows?.cat; if (!c?.dot) return;
    for (const e of [...ARS.plagued]) {
      if (!e.dead) { if (!core.statusOn(e, 'poison').some((s) => s.id === 'arc_plague_arrows')) { ARS.plagued.delete(e); if (e._arc) e._arc.plague = false; } continue; }
      ARS.plagued.delete(e);
      let best = null, bd = ARC_STATUS.plague.jump;
      for (const f of g.enemies || []) { if (!alive(f) || f === e || f._arc?.plague) continue; const d = flat(f.pos, e.pos); if (d < bd) { bd = d; best = f; } }
      if (!best) continue;
      const pc = { id: 'arc_plague_arrows', s: SKILLS.arc_plague_arrows, e: c, k: c.k || 1, color: '#8fe05a', g, p: g.player, done: false, hitsOn: new Map(), set: () => new Set() };
      core.dot(pc, best, c.dot); ast(best).plague = true; ARS.plagued.add(best);
      bolt(core.kit, chest(e), chest(best), '#8fe05a', .35, .05);
      g.fx?.spawn?.(V3(best.pos.x, best.pos.y + 1, best.pos.z), 10, { colors: ['#8fe05a', '#3a6a2a'], speed: 2, life: .6, gravity: -1, size: .14 });
    }
  }

  // ---- each tier's two first skills, free at the advancement (7.3), on the bar if there is room
  function freeGifts() {
    const Jj = J(), H = g.hero; if (!Jj || Jj.active !== 'archer' || !H || g.state !== 'play' || !g.flags) return;
    const F = (g.flags.arcFree ||= {});
    for (let tr = 2; tr <= Math.min(5, Jj.tier || 1); tr++) {
      if (F[tr]) continue; F[tr] = 1;
      const got = [];
      for (const id of FREE_BY_TIER[tr]) { if (!SKILLS[id] || H.skills.includes(id)) continue; H.skills.push(id); got.push(id); const i = H.slots.indexOf(null); if (i >= 0) H.slots[i] = id; }
      if (got.length) { ui?.toast?.(t(L(`מתנת הקידום: ${got.map((id) => SKILLS[id].name.he).join(', ')}`, `The advancement's gift: ${got.map((id) => SKILLS[id].name.en).join(', ')}`)), 6000); Jj.refresh?.(); g.syncHud?.(true); }
      g.autosave?.();
    }
  }

  // ---- set_scythian (6.6): Scythian Leather, archer, level 30; five pieces: head, body, feet, the bow and a quiver of arrows (the other hand)
  addScythian();
  // ---- the shops: the ultimates after their trial (15.7); Teucer's set pieces; the arrows' true materials (6.2a)
  ARROW_RECIPES.arc_gryphon_arrows.mats = [['m_feather', 30], ['m_claw', 15], ['m_iron', 10]];
  ARROW_RECIPES.arc_hydra_arrows.mats = [['m_venom', 40], ['m_obsidian', 20]];
  ARROW_RECIPES.arc_apollo_arrows.mats = [['m_ember', 50], ['m_soul', 30], ['sun_shard', 1]];
  ARROW_RECIPES.arc_hydra_arrows.d = 20000; ARROW_RECIPES.arc_apollo_arrows.d = 60000;
  ITEMS.sun_shard ||= { id: 'sun_shard', kind: 'quest', stack: true, color: '#ffd24a', name: L('רסיס שמש', 'Sun Shard'), desc: L('רסיס חם של אור השמש. נופל רק מהעקרב של גאיה. טאוקרוס צריך אחד לכל אשפת חיצי שמש.', "A warm shard of sunlight. Only Gaia's Scorpion drops it. Teucer needs one for each quiver of sun arrows.") };
  ITEMS.star_shard ||= { id: 'star_shard', kind: 'quest', stack: true, color: '#e8f0ff', name: L('רסיס כוכב', 'Star Shard'), desc: L('רסיס מאחת הפליאדות, שבע האחיות. אטלנטה ביקשה שבעה.', 'A shard of one of the Pleiades, the Seven Sisters. Atalanta asked for seven.') };
  // (the halls' shops wrap Shops.stock when jobplaces.js installs them, after this: ours goes on top, below)

  for (const id of [...Object.keys(NEW_BY), ...Object.keys(RESKIN)]) iconFor(id).catch(() => {});
  hookShops(); // (the halls' shops: the trainer's ultimates after their trial, the set at Teucer's)
  installArcherQuests(g); // the quests of tiers 2-5, the ultimates' trials, the arrows (15.3, 15.7, 15.8): before main.js makes the Quests
  g.jobArcher = { ARC, ARS, NEW: NEW_BY, RESKIN, refresh: () => { refresh(true); masteries(); scyRefresh(); }, tierNow, oldMul, brk: (e, n) => brk(g, e, n), marked, takenRatio, scy: () => scyN, budgetOf };
  return g.jobArcher;
}

// ------------------------------------------------------------------------------------------- set_scythian (6.6)
const SCY = {
  id: 'scythian', lvl: 30, name: L('עור סקיתי', 'Scythian Leather'), family: 'hunter', motif: 'hide', job: 'archer',
  theme: L('עור צבוע של רוכבי הערבות, לוחות קרן ותכשיטי זהב של צורות חיות.', 'Dyed leather of the steppe riders, horn plates and gold ornaments in the shape of beasts.'),
  mat: L('עור צבוע, קרן וזהב', 'dyed leather, horn and gold'),
  pal: { m: '#8a3a2a', mL: '#c06a4a', mD: '#4e1e14', a: '#e0b040', aL: '#ffe08a', c: '#3a5a6a', l: '#2a1a12', g: '#ffd24a' }, trail: ['#ffe08a', '#8a3a2a'],
  prof: { power: 1.1, atkSpeed: 1.15, crit: 1.25, defense: .8 }, tilt: { crit: 1.04 },
};
const SCY_PIECES = { helmet: L('כובע לבד סקיתי', 'Scythian Felt Cap'), body: L('מעיל עור סקיתי', 'Scythian Leather Coat'), boots: L('מגפי רכיבה סקיתיים', 'Scythian Riding Boots'), bow: L('הקשת הכפולה הסקיתית', 'Scythian Twin-Curved Bow'), arrows: L('אשפת הגוריטוס הסקיתית', 'Scythian Gorytos Quiver') };
export const SCY_IDS = Object.keys(SCY_PIECES).map((c) => `set_scythian_${c}`);
function addScythian() {
  if (SET_BY.scythian) return;
  SETS.push(SCY); SCY.index = SETS.length - 1; SET_BY.scythian = SCY;
  SET_PASSIVES.scythian = { name: L('יד הקשת הסקיתית', 'The Scythian Hand'), kind: 'scythian', v: { every: SCYTHIAN_EVERY }, icd: 0,
    text: (s, v) => L(`כל חץ ${v.every[Math.min(3, s)]} באויב מסומן: פגיעה קריטית בטוחה.`, `Every ${v.every[Math.min(3, s)]}th arrow on a marked foe: a sure critical hit.`) };
  for (const [cat, name] of Object.entries(SCY_PIECES)) {
    const id = `set_scythian_${cat}`; if (BASES[id]) continue;
    BASES[id] = { id, kind: 'set', setId: 'scythian', cat, lvl: SCY.lvl, max: 79, family: cat === 'bow' ? 'hunter' : null, name, job: 'archer',
      desc: L(`${SCY.theme.he} חלק מהסט עור סקיתי (קשתת, רמה 30).`, `${SCY.theme.en} A piece of the Scythian Leather set (archer, level 30).`), quality: 1, tilt: SCY.tilt };
    if (cat === 'arrows') BASES[id].noRoll = true; // (spec 6.2a: arrows are never a drop; the quiver is Teucer's)
    BASE_IDS.push(id);
  }
  // the looks: the Hide of the Hunt's cut in the Scythians' red, horn and gold (gear_armor.js ARM_KITS); the bow: the Scythian recurve's
  try {
    const A = KIT.ARM_KITS?.hunt;
    if (A) for (const cat of ['helmet', 'body', 'boots']) { const id = `set_scythian_${cat}`, kit = () => A(SCY.pal); KIT.GEAR_BUILD[id] = cat === 'helmet' ? (h) => kit().helmet(h) : cat === 'body' ? (tt, b) => kit().body(tt, b) : (tt, b) => kit().boots(tt, b); KIT.PXACC[id] = SCY.pal.a; KIT.PXFAM[id] = { [SCY.pal.m]: 'leather', [SCY.pal.mL]: 'leather', [SCY.pal.mD]: 'leather', [SCY.pal.c]: 'cloth' }; }
    KIT.BUILD.set_scythian_bow ||= KIT.BUILD.sa_arc_scythian_recurve || KIT.BUILD.sa_arc_shepherd_bow;
    // the quiver: the Scythian arrows' look and mount (jobmodels.js registers those online, maybe after this: read at build time)
    for (const [T0, k] of [[KIT.SHIELD_BUILD, 'sa_arc_scythian_arrows'], [OFF_MOUNTS, 'sa_arc_scythian_arrows']]) if (T0 && !Object.getOwnPropertyDescriptor(T0, 'set_scythian_arrows')) Object.defineProperty(T0, 'set_scythian_arrows', { configurable: true, enumerable: true, get: () => T0[k] || T0.sa_arc_bronze_arrows });
  } catch (e) { console.warn('archer set looks', e); }
  for (const id of SCY_IDS) { try { resolve(id); } catch { /* registered on first use */ } }
}

// ------------------------------------------------------------------------------------------- the shops (16.2, 16.3, 15.7)
// (jobshops.js wraps Shops.prototype.stock when jobplaces.js installs, after this: a trap on the property wraps whatever stock is
// set there, at once, so the halls' stock is the archer's from the first frame; online only, like everything here)
function hookShops() {
  const P = Shops.prototype; if (P._arc) return; P._arc = true;
  let cur = wrapStock(P.stock);
  Object.defineProperty(P, 'stock', { configurable: true, get: () => cur, set: (v) => { cur = v?._arc ? v : wrapStock(v); } });
}
function wrapStock(stock0) {
  const f = function (npc) {
    const out = stock0.call(this, npc), g = this.g, H = g.hero;
    if (npc?.job !== 'archer') return out;
    if (npc.role === 'job_trainer') {
      // 15.7: an ultimate is sold once its trial is done (Atalanta sends her to it at the ultimate's level)
      for (const o of out) {
        const tr = ULT_TIER[o.id]; if (!tr) continue;
        const qid = ARC_ULT_QUEST[tr];
        o.price = [{ ...o.price[0], n: priceOf(o.id) }]; // the skill economy (Roy 30.10): an ultimate x2 (skillecon.js)
        if (o.can !== false && !o.owned) o.can = H.count('drachma') >= o.price[0].n;
        if (!g.quests?.done?.has(qid) && !o.owned) { o.can = false; o.note = o.note || L('קודם ניסיון האולטימייט אצל אטלנטה', "First the ultimate's trial with Atalanta"); }
      }
    }
    if (npc.role === 'job_outfitter') {
      // 6.6 / 16.3: the set's pieces, made at her level inside the set's window
      const lv = Math.max(SCY.lvl, Math.min(79, H.level || 1));
      for (const b of SCY_IDS) {
        const id = makeId(b, lv, 0), d = id && resolve(id); if (!d || out.some((o) => o.id === id)) continue;
        const weapon = b.endsWith('_bow');
        out.push({ key: (weapon ? 'w:' : 'g:') + id, id, kind: weapon ? 'weapon' : 'gear', name: d.name, desc: d.desc, icon: iconFor(id), rarity: d.rarity || 'common', style: d.style, slot: d.slot,
          price: [{ id: 'drachma', n: drachmaPrice(itemLevel(d), { gear: !weapon, grade: gradeIndex(d.rarity) }), name: ITEMS.drachma.name, icon: iconFor('drachma') }], owned: weapon ? H.weapons.includes(id) : H.gearOwned.includes(id), min: SCY.lvl,
          note: SCY.lvl > H.level ? L(`החל מרמה ${SCY.lvl}`, `From level ${SCY.lvl}`) : L('סט עור סקיתי', 'Scythian Leather set'), can: H.count('drachma') >= drachmaPrice(itemLevel(d), { gear: !weapon, grade: gradeIndex(d.rarity) }) });
      }
      markLevelReq(H, out); // (shop174, Roy 14.11: sold above her level too, marked)
    }
    return out;
  };
  f._arc = true; return f;
}
