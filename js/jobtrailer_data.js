// BETA ONLINE: the four masters' trailers on Prote (Roy 07.11: "short videos like the game's TRAILER... after talking with each
// MASTER, it shows a trailer of only his profession; not all the skills, pick 2-3 from each job and show everything against
// monsters / bosses"). Data only: one script per job, played by js/jobtrailer.js. Times are seconds of the trailer's own clock
// (slow motion stretches them on screen). Every monster is a real one of the game (entities.js ETYPES: the core kinds,
// horde.js, giants.js); every skill is a real SKILLS entry of the job (js/skills.js, the v2 catalogue: js/online/jobs/*_data.js).
//   weapon  the hero's piece, in order of preference (the first the game resolves is used; catalog ids take ^l: legendary)
//   foes    the pack: {type, a (bearing from the stage's forward, radians), d (metres from the hero)}; they come at her
//   boss    the boss and where it enters from (bearing, distance); it walks in on the 'boss' beat
//   beats   [t, what, arg]: 'cast' (a skill: id, or {id, move: metres toward the foe, hop: a leap, behind: blink behind the boss}),
//           'basic' (a basic blow: 1 = one, 3 = the combo), 'doom' (the n nearest may now die: the next blow kills them),
//           'slow' ({dur, k}: slow motion for dur seconds at k speed), 'boss' (the boss enters), 'kill' (whatever still stands
//           falls to the next blow), 'title' (the title card), 'stats' (the requirements card), 'end' (fade out; the trailer closes)
//   cam     keyframes [t, {a: bearing from the stage's forward, d: metres, h: height over her feet, fov}], eased between them
import { L } from './text.js';

// one clock for all four: ~20 s of trailer time, ~23 s on screen with the slow beats
export const TRAILER_SEC = 20;
export const TITLE = {
  warrior: { sub: L('דרך הלוחם', 'The way of the warrior', 'El camino del guerrero') },
  archer: { sub: L('דרך הקשת', 'The way of the archer', 'El camino del arquero') },
  rogue: { sub: L('דרך הנוכל', 'The way of the rogue', 'El camino del pícaro') },
  mage: { sub: L('דרך האשף: הקטה ואסקלפיוס', 'The way of the mage: Hecate and Asclepius', 'El camino del mago: Hécate y Asclepio') },
};

export const SCRIPTS = {
  // the warrior (Kallimachos): Perseus' Leap into the bulls of Marathon, Selene's Crescent through the line, then Polyphemus
  // comes and Titan's First Fall brings him down
  warrior: {
    weapon: ['set_dawn_sword2^l', 'set_sparta_sword2^l', 'set_argive_sword2', 'village_spear'],
    foes: [{ type: 'marathonBull', a: -.3, d: 15 }, { type: 'satyr', a: .25, d: 13 }, { type: 'marathonBull', a: .05, d: 18 }, { type: 'satyr', a: -.65, d: 16 }],
    boss: { type: 'giant_polyphemos', a: .15, d: 26 },
    beats: [[0, 'title'], [2.4, 'cast', { id: 'leap', move: 6, hop: true }], [2.8, 'slow', { dur: .45, k: .35 }], [3.6, 'doom', 1], [3.9, 'basic', 3],
      [5.5, 'doom', 2], [5.6, 'cast', 'crescent'], [5.95, 'slow', { dur: .4, k: .4 }], [6.9, 'kill'], [7.0, 'basic', 2], [8.1, 'boss'],
      [10.6, 'cast', 'crescent'], [11.6, 'basic', 3], [13.2, 'kill'], [13.3, 'cast', 'skill_085'], [14.4, 'slow', { dur: .7, k: .3 }], [15.7, 'stats'], [19.3, 'end']],
    cam: [[0, { a: 2.6, d: 11, h: 3.2, fov: 34 }], [2.4, { a: 2.9, d: 13, h: 4.4, fov: 34 }], [5.6, { a: 3.5, d: 12.5, h: 4.6, fov: 36 }], [8.1, { a: 3.9, d: 14, h: 5, fov: 36 }],
      [10.6, { a: 4.3, d: 20, h: 6.5, fov: 38 }], [13.3, { a: 4.6, d: 19, h: 6, fov: 38 }], [15.7, { a: 5.0, d: 22, h: 8, fov: 38 }], [20, { a: 5.3, d: 24, h: 9, fov: 38 }]],
  },
  // the archer (Atalanta): the wolves of the wood, a Rain of Spears, Chain Lightning through what is left, arrows on the run,
  // then Lykaon the wolf-king and Celestial Spearfall on his head
  archer: {
    weapon: ['sa_arc_artemis_moonbow', 'sa_arc_apollo_golden_bow', 'sa_arc_artemis_silver_bow', 'arc_shepherd_bow'],
    foes: [{ type: 'wolf', a: -.35, d: 17 }, { type: 'wolf', a: .2, d: 15 }, { type: 'lycan', a: -.05, d: 20 }, { type: 'wolf', a: .55, d: 18 }],
    boss: { type: 'giant_lykaon', a: -.1, d: 28 },
    beats: [[0, 'title'], [2.0, 'basic', 3], [3.3, 'doom', 1], [3.5, 'cast', 'spearrain'], [3.9, 'slow', { dur: .45, k: .35 }], [4.9, 'basic', 2],
      [5.8, 'doom', 2], [5.9, 'cast', 'chain'], [6.2, 'slow', { dur: .4, k: .4 }], [7.0, 'kill'], [7.1, 'basic', 3], [8.2, 'boss'],
      [10.6, 'cast', 'chain'], [11.5, 'basic', 3], [13.1, 'kill'], [13.2, 'cast', 'skill_089'], [14.8, 'slow', { dur: .7, k: .3 }], [15.7, 'stats'], [19.3, 'end']],
    cam: [[0, { a: 2.5, d: 10, h: 2.8, fov: 34 }], [2.4, { a: 2.75, d: 12.5, h: 4, fov: 34 }], [5.9, { a: 3.3, d: 13, h: 4.6, fov: 36 }], [8.2, { a: 3.7, d: 15, h: 5.2, fov: 36 }],
      [10.6, { a: 4.1, d: 19, h: 6, fov: 38 }], [13.2, { a: 4.4, d: 18, h: 6, fov: 38 }], [15.7, { a: 4.8, d: 21, h: 8, fov: 38 }], [20, { a: 5.1, d: 23, h: 9, fov: 38 }]],
  },
  // the rogue (Autolycus): the dead of the night (keres, vrykolakes), a Shadow Step in among them, Heads of the Hydra, A Thousand
  // Cuts, then the Erymanthian Boar: a step behind it and the knives
  rogue: {
    weapon: ['sa_rog_twin_keres', 'sa_rog_hypnos_thanatos', 'sa_rog_nyx_eclipse', 'set_dawn_dualSword^l', 'rog_harbor_shiv'],
    foes: [{ type: 'vrykolakas', a: -.3, d: 14 }, { type: 'keres', a: .3, d: 15 }, { type: 'vrykolakas', a: .05, d: 17 }, { type: 'keres', a: -.6, d: 16 }],
    boss: { type: 'giant_erymanthos', a: .1, d: 26 },
    beats: [[0, 'title'], [2.2, 'cast', { id: 'blink', move: 7 }], [2.9, 'doom', 1], [3.1, 'cast', 'hydra'], [3.6, 'slow', { dur: .45, k: .35 }], [4.6, 'basic', 3],
      [5.8, 'doom', 2], [5.9, 'cast', 'thousand'], [6.4, 'slow', { dur: .4, k: .4 }], [7.3, 'kill'], [7.4, 'basic', 2], [8.2, 'boss'],
      [10.6, 'cast', { id: 'blink', behind: true }], [11.3, 'cast', 'hydra'], [12.6, 'basic', 3], [13.8, 'kill'], [13.9, 'cast', 'thousand'], [14.3, 'slow', { dur: .7, k: .3 }], [15.7, 'stats'], [19.3, 'end']],
    cam: [[0, { a: 2.55, d: 10, h: 2.9, fov: 34 }], [2.2, { a: 2.8, d: 12, h: 4, fov: 34 }], [5.9, { a: 3.4, d: 12, h: 4.4, fov: 36 }], [8.2, { a: 3.8, d: 14, h: 5, fov: 36 }],
      [10.6, { a: 4.2, d: 17, h: 5.6, fov: 38 }], [13.9, { a: 4.5, d: 16, h: 5.4, fov: 38 }], [15.7, { a: 4.9, d: 20, h: 7.5, fov: 38 }], [20, { a: 5.2, d: 22, h: 8.5, fov: 38 }]],
  },
  // the mage (Circe's Hecate, Iaso's Asclepius): Hephaestus' Meteor on the harpies and lamiae, the Dome of Helios as they close,
  // Lightning Call, then Talos the bronze giant and the Dragonwake Cataclysm
  mage: {
    weapon: ['sa_mag_key_of_hecate', 'sa_mag_primordial_staff', 'sa_mag_rod_of_asclepius', 'mag_olive_wand'],
    foes: [{ type: 'harpy', a: -.3, d: 16 }, { type: 'lamia', a: .25, d: 14 }, { type: 'harpy', a: .6, d: 17 }, { type: 'empusa', a: -.05, d: 18 }],
    boss: { type: 'giant_talos', a: .12, d: 28 },
    beats: [[0, 'title'], [2.2, 'doom', 1], [2.3, 'cast', 'meteor'], [2.9, 'slow', { dur: .45, k: .35 }], [4.0, 'basic', 2], [5.0, 'cast', 'sunshield'],
      [5.9, 'doom', 2], [6.0, 'cast', 'thunder'], [6.6, 'slow', { dur: .4, k: .4 }], [7.4, 'kill'], [7.5, 'basic', 2], [8.2, 'boss'],
      [10.6, 'cast', 'meteor'], [11.7, 'basic', 3], [13.1, 'kill'], [13.2, 'cast', 'skill_086'], [14.8, 'slow', { dur: .7, k: .3 }], [15.7, 'stats'], [19.3, 'end']],
    cam: [[0, { a: 2.5, d: 10.5, h: 3, fov: 34 }], [2.3, { a: 2.8, d: 12.5, h: 4.2, fov: 34 }], [6, { a: 3.4, d: 13, h: 4.8, fov: 36 }], [8.2, { a: 3.8, d: 15, h: 5.4, fov: 36 }],
      [10.6, { a: 4.2, d: 21, h: 7, fov: 38 }], [13.2, { a: 4.5, d: 20, h: 6.5, fov: 38 }], [15.7, { a: 4.9, d: 23, h: 8.5, fov: 38 }], [20, { a: 5.2, d: 25, h: 9.5, fov: 38 }]],
  },
};
export const JOBS = Object.keys(SCRIPTS);
