// SKILLS V4: the decisions taken on top of Roy's manifest (batch 0, 15.11; the coordinator's, Roy trusts our judgement and may
// overrule any of them: /mnt/project-files/serpents-oath/docs/skills-v4-review.md). data.js stays exactly what the manifest
// says (generated, --check); index.js applies these when it builds each record, keeping the manifest's own value beside the
// effective one (categoryManifest / lvlManifest / buffManifest). Pure data, no imports: node, the tests and the atlas tool read it.

// review 3 (B3-B6): the category the description actually describes. The BUFF "+" follows the EFFECTIVE category
// (the icon sheet draws it where the art lacks it; the review lists the art that has one it should not)
export const CATEGORY_FIX = {
  'SKL-002': 'CONTROL', // Shield Knell: a shield blow that interrupts
  'SKL-010': 'DEBUFF', // Aegis Crack: a shield blow that breaks armour
  'SKL-069': 'STRIKE', // Fatepiercer: an arrow through a shield
  'SKL-141': 'DEBUFF', // Cloudbreaker: lightning that strips a shield
  'SKL-015': 'GUARD', // Guardian's Debt: takes an ally's damage
  'SKL-023': 'BUFF', // Vital Forge: regeneration while standing
  'SKL-019': 'BUFF', // Hoplite Echo: a spirit that repeats the next blow
  'SKL-006': 'CONTROL', // Groundhook: a pull
  'SKL-147': 'CONTROL', // Runic Gravity: a pull to the centre
  'SKL-073': 'AOE', // Thousand Suns: dozens of arrows on an area
  'SKL-021': 'BUFF', // Banner of Ash: a banner that strengthens a group
  'SKL-189': 'BUFF', // Sanctify All: a group cleanse
  'SKL-062': 'DEBUFF', // Warden's Seal: a seal that raises the damage taken in an area
  'SKL-064': 'DEBUFF', // Constellation Lock: stars that mark a target
  'SKL-170': 'DEBUFF', // Omen Seal: marks a foe (no "+")
};
// review 2: the support wizard had no heal until 65; Harmony Pulse (heal) and Radiant Dart swap levels (and so their slots)
export const LEVEL_FIX = { 'SKL-164': 44, 'SKL-161': 65 };
// review 2: the wizard's job 1 is shared by both callings, so Mana Bloom serves both: a small heal over time on herself and the
// allies near her, plus mana (its category stays BUFF, its lotus icon fits)
export const DESIGN = {
  'SKL-126': { he: 'פריחת מאנה: ריפוי קטן לאורך זמן לעצמך ולחברים קרובים, ומאנה.', en: 'Mana Bloom: a small heal over time on you and the allies near you, plus mana.', es: 'Flor de maná: una pequeña curación a lo largo del tiempo para ti y los aliados cercanos, y maná.' },
};
// review 6 "swapped on the board": the right picture sits on the neighbouring skill; the icon sheet swaps the pairs back
export const ICON_SWAP = [['SKL-003', 'SKL-004'], ['SKL-133', 'SKL-134'], ['SKL-070', 'SKL-071'], ['SKL-033', 'SKL-034'], ['SKL-180', 'SKL-183']];

// review 5: the pure moves (no damage) get a short cooldown, else one could run on them without a pause. Today's job-2 moves are
// written 9-12 s (mobility_data.js: Ajax 12, Hind 10, Echidna 9, Iris 10) and Blink 8, but Roy 05.11 (skillrules.js) reads every
// move's cooldown as 0. Proposal: 4 s, as read (no further x.8): about a third of today's written 9-12, longer than any move's
// pose (.6-.85 s) plus the shared gate, so a move is a choice every few seconds, not a way to travel.
export const PURE_MOBILITY = ['SKL-009', 'SKL-048', 'SKL-088', 'SKL-128', 'SKL-160'];
export const MOBILITY_CD = 4;
// review 5: Salmon Toss keeps the manifest's 4 s (an exception to Roy 05.11's "no cooldown on an attack"), and takes the
// tutorial's first-skill place (Charge, skillrules.js FIRST_SKILL) online
export const FIXED_CD = { 'SKL-000': 4 };
// the numbers the manifest leaves TBD, by Roy 05.11's rules and the tier (proposals; the batch that authors each takes them):
//   SKL-083 Shadow Haste (rogue job 1, BUFF, replaces Hermes' Stride +30% / 8 s, written cd 5): +20% speed (the manifest's), 6 s,
//     written cooldown 10 (a blessing keeps its cooldown, read x.8 = 8 s): up about 3/4 of the time, as Stride's 8 of 12 was 2/3
//     at +30%; cost 15 (Stride's)
//   SKL-192 Chthonic Crocodile (warrior job 4, AOE, level 194): an attack, so no cooldown (Roy 05.11; its pose, 1.4 s, is the wait)
//     and its damage x.8 like every attack; budget 5.0 BEU per target (job 4's area blows run 3.9-5.8: skill_061 3.93, skill_081
//     5.80; the 7th slot's signature sits high), one bite per foe per cast, at most 8 foes (the manifest's per-target cap),
//     radius 3.5 m (the manifest's), cost 52 (skill_081's, level 168), a .75 s telegraph (an eruption under the feet must be
//     readable). The manifest's 2.8 "damage multiplier" is its own unit (a prototype), not the job tables' BEU.
export const PROPOSED = {
  'SKL-083': { speed: .2, dur: 6, cd: 10, cost: 15 },
  'SKL-192': { budget: 5.0, cap: 8, radius: 3.5, cost: 52, cd: 0, tele: .75 },
};
// the role rule (Roy 16.11 18:27: "the archer and the rogue must be the strongest against bosses, but less good at AOE ... the
// attacks that are specifically good against bosses are SINGLE TARGET attacks"). Per tier, with each class's best weapon: solo
// boss DPS relative to the top (archer = rogue = 1, within 5%; the damage wizard <= .90, the warrior <= .80, the support wizard
// .75), and the clear of `foes` foes relative to the wizard's and the warrior's (on top; the archer and the rogue <= .75). The
// knobs that hold it: curve.js V4_K (single target), AOE_K (a cast's damage on every foe after the first), CALLING_K; tuned by
// tools/skillsv4_roles.mjs --tune, checked by tests/skillsv4_roles.mjs
export const ROLE = { boss: { rogue: 1, archer: 1, mage: .9, warrior: .8, support: .75 }, aoe: { mage: 1, warrior: 1, archer: .75, rogue: .75 }, foes: 5 };
