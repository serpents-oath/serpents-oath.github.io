// Roy 27.11 (item 10, CAMPAIGN ONLY): "Make sure all the skills she gets are relevant to the new skills now. Do it in a logical
// way, mainly warrior skills, and some wizard DMG skills can be mixed in." The campaign's skills are now a set of the online v4
// skills (the warrior's, js/skillsv4/wa/war_data.js, and a few of the wizard's damage calling, js/skillsv4/wiz/wiz_data.js), each
// at a CAMPAIGN level (the level the story or the temple brings it at; never under 10: Roy 05.11, only Charge under 10).
// Pure data (no imports but skillcat.js's catalog), read by campv4.js (the runtime, loaded only in the campaign), rpg.js (old
// saves), main.js (learnSkill, the skills window) and shops.js (the temples). ONLINE never reads it: every hook checks the mode.
//   GIFTS    the story's and the quests' skills, each in the place of the old one at the same moment (story.js, isle.js, quests.js)
//   LESSONS  what the temples' priests teach now (shops.js), by chapter (Roy 05.12)
//   OLD      every old campaign skill id -> its v4 successor (a save's learnt skills, places and ultimate; a grant by an old id).
//            Charge (the start kit, Roy 05.11) and RISE (the Hades story's own ultimate, quest q_rise) stay as they are.
// Each v4 skill is taught once: by one gift or one temple lesson, never both.
import { CAT } from './skillcat.js';

// Roy 05.12 (no levels in the campaign): every skill has its CHAPTER (ch): a gift the chapter it is given in (the story's scene; a
// quest: the first chapter whose power reaches the quest's level, campttk.js chapterFor; 21 = a quest after the story), usable at
// once; a lesson the chapter from which the temples teach it. The campaign level stays its numbers' and price's (skillcat.js tierK).
// New skills by chapter (G gift, L lesson): 1 G G · 2 G G · 3 G G G · 4 G L · 5 G L · 6 L · 7 L · 8 G(ult) · 9 L · 10 G G · 11 G L ·
// 12 L · 13 L · 14 L · 15 G · 16 L · 18 L · 19 G(ult) · 20 L · after the story: 3 ultimates (tests/camp_nolevels.mjs checks it).
// [v4 id, campaign level, chapter, where it comes from]
export const GIFTS = [
  ['SKL-005', 10, 1, 'ch1 Athena (was Skin of Stone)'],
  ['SKL-009', 12, 1, 'quest q_hermes (was Hermes\' Stride)'],
  ['SKL-200', 15, 3, 'quest q_moly (was Holy Heal)'],
  ['SKL-012', 14, 2, 'ch2 Philon (was Cyclone of Ares)'],
  ['SKL-193', 16, 2, 'ch2 Atropos (was Atropos\' Edge)'],
  ['SKL-204', 18, 5, 'quest q_amazons2 (was Dagger Flurry)'],
  ['SKL-120', 19, 3, 'ch3 Hades (was Fire of the Phlegethon)'],
  ['SKL-028', 21, 3, 'ch3 Kampe (was Kampe\'s Venom Trail)'],
  ['SKL-203', 23, 8, 'quest q_oath, ultimate (was The Serpent\'s Oath)'],
  ['SKL-287', 25, 4, 'ch4 Poseidon (was Water Wave)'],
  ['SKL-281', 27, 10, 'quest q_forge (was Deadly Fireball)'],
  ['SKL-021', 28, 10, 'quest q_seer (was Tiresias\' Prophecy)'],
  ['SKL-022', 30, 11, 'quest q_quake (was Axe Smash)'],
  ['SKL-279', 32, 15, 'quest q_thunder (was Lightning Call)'],
  ['SKL-284', 35, 19, 'quest q_zeus, ultimate (was Wrath of Olympus)'],
  ['SKL-211', 40, 21, 'quest q_inferno, ultimate (was Inferno of Hephaestus)'],
  ['SKL-208', 45, 21, 'quest q_gaia, ultimate (was Wrath of Gaia)'],
  ['SKL-298', 60, 21, 'quest q_void, ultimate (was Maw of Chaos)'],
];
// [v4 id, campaign level, chapter]
export const LESSONS = [
  ['SKL-001', 11, 4], ['SKL-004', 13, 5], ['SKL-197', 17, 6], ['SKL-202', 20, 7], ['SKL-196', 22, 9], ['SKL-198', 24, 11], ['SKL-278', 26, 12],
  ['SKL-199', 29, 13], ['SKL-205', 31, 14], ['SKL-207', 33, 16], ['SKL-209', 34, 18], ['SKL-214', 36, 20],
];
export const ROSTER = [...GIFTS.map(([id, lvl, ch, from]) => ({ id, lvl, ch, from, gift: true })), ...LESSONS.map(([id, lvl, ch]) => ({ id, lvl, ch, from: 'temple', gift: false }))];
export const ROSTER_BY = new Map(ROSTER.map((r) => [r.id, r]));

// the old campaign skills -> their successors
const OLD_FIXED = {
  stoneskin: 'SKL-005', dash: 'SKL-009', heal: 'SKL-200', whirl: 'SKL-012', fate: 'SKL-193', flurry: 'SKL-204', hellfire: 'SKL-120',
  venomtrail: 'SKL-028', oath: 'SKL-203', wave: 'SKL-287', fireball: 'SKL-281', prophecy: 'SKL-021', quake: 'SKL-022', thunder: 'SKL-279',
  zeus: 'SKL-284', inferno: 'SKL-211', gaia: 'SKL-208', void: 'SKL-298', hera: 'SKL-203', gaze: 'SKL-202',
  // the temple book (round 23-31)
  pierce: 'SKL-198', impale: 'SKL-198', athena: 'SKL-198', cleave: 'SKL-004', crescent: 'SKL-004', riposte: 'SKL-197', leap: 'SKL-214',
  earthsplit: 'SKL-196', harvest: 'SKL-207', thousand: 'SKL-209', titanedge: 'SKL-199', myrmidons: 'SKL-205', spearrain: 'SKL-205',
  colossus: 'SKL-022', meteor: 'SKL-281', phoenix: 'SKL-281', chimaera: 'SKL-281', chain: 'SKL-279', storm: 'SKL-279', bluearc: 'SKL-120',
  zephyr: 'SKL-287', blizzard: 'SKL-287', shuttle: 'SKL-202', iceprison: 'SKL-202', kronos: 'SKL-202', fangs: 'SKL-028', venom: 'SKL-028',
  hydra: 'SKL-028', phalanx: 'SKL-005', sunshield: 'SKL-005', warcry: 'SKL-200', keres: 'SKL-200', fog: 'SKL-200', veil: 'SKL-009',
  blink: 'SKL-009', bound: 'SKL-009', ember: 'SKL-120', frost: 'SKL-202',
};
// the Path of Ascent (skillcat.js, 96): by the shape of the cast
const BY_SHAPE = { line: 'SKL-198', cone: 'SKL-004', around: 'SKL-205', melee: 'SKL-199', proj: 'SKL-120', point: 'SKL-281', leap: 'SKL-214', dash: 'SKL-009' };
export const KEEP = new Set(['charge', 'rise']);
export function campOld(id) {
  if (!id || KEEP.has(id) || ROSTER_BY.has(id)) return id;
  if (OLD_FIXED[id]) return OLD_FIXED[id];
  const e = CAT[id]; if (!e) return id;
  if (e.slot === 'ult') return 'SKL-203';
  if (e.buff || e.tgt === 'self' && !(e.hits || []).length) return 'SKL-200';
  return BY_SHAPE[e.tgt] || 'SKL-001';
}
