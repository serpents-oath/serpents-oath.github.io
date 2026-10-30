// BETA ONLINE JOBS (Roy 30.10: "צריך שלכל עבודה יהיה את הMOBILITY סקיל שלה ... MOBILITY סקיל צריך להיות סקיל של עבודה 2 בכל
// מקצוע", and "no attack should look like, or be in the style of, another"): each job's own movement skill, a skill of its
// tier 2 (job 2), as pure data (no imports: tools/jobskills_gen.mjs reads it into js/online/jobskills.js, the job lock's
// table; js/online/jobs/mobility.js plays them). ONLINE ONLY: nothing in the campaign reads it.
//   MOB[id]   job, tier (2), path (null: both of the mage's paths), lvl (the tier's first level: the Herald's Road opens
//             there; never sold, jobs/mobility_quest.js), cd (s, before weapons.js's 20% off for every skill that is not an ultimate), beu (0: a move,
//             not a blow), cost (7.2: mana is round(cost x (1 + (job level - 1) x .04)) over the tier's first 30 levels),
//             cast (s the pose holds her), name {he, en}, and how far it carries her (dist, m)
// Every job had a move already at job 1 (Perseus' Leap, Backstep Shot, Hermes' Stride, Blink) and some at job 2 inside an attack
// (Tempest Vault, Shadow Step); these four are moves first, each with its own way of going: the warrior ploughs along the
// ground behind a shield, the archer is pulled along a cord, the rogue slides low through legs, the mage flies a rainbow.
export const MOB = {
  war_ajax_rush: { job: 'warrior', tier: 2, path: null, lvl: 40, cd: 12, beu: 0, cost: 24, cast: .75, dist: 9, name: { he: 'ההסתערות של אייאקס', en: "Ajax's Tower Rush" } },
  arc_hind_tether: { job: 'archer', tier: 2, path: null, lvl: 40, cd: 10, beu: 0, cost: 22, cast: .85, dist: 13, needs: 'bow', name: { he: 'החבל של איילת הזהב', en: "Golden Hind's Tether" } },
  rog_echidna_slide: { job: 'rogue', tier: 2, path: null, lvl: 40, cd: 9, beu: 0, cost: 20, cast: .7, dist: 8, name: { he: 'הגלישה של אכידנה', en: "Echidna's Slide" } },
  mag_iris_bridge: { job: 'mage', tier: 2, path: null, lvl: 40, cd: 10, beu: 0, cost: 24, cast: .8, dist: 10, name: { he: 'גשר הקשת של איריס', en: "Iris' Rainbow Bridge" } },
};
export const MOB_IDS = Object.keys(MOB);
export const MOB_OF = Object.fromEntries(MOB_IDS.map((id) => [MOB[id].job, id])); // job -> its move
