// SKILLS V2 (Roy 05.11, skills-redesign-brief.md: "4 classes x 5 jobs", 226 skills): the catalog's shared vocabulary, units
// and the expander that turns a compact authored row into the full design record of the brief's section 12.
// PURE DATA + ARITHMETIC (no imports from the game): node reads it as it is (tests/skillsv2_catalog.mjs, tools/skillsv2_export.mjs),
// the browser the same file (js/skillsv2/catalog.js).
//
// Units are the game's own (docs/skills-rework.md "Units"; js/online/jobt1data.js):
//   BEU   one blow of the weapon in hand (rpg.js skillBase). A hit's mul = beu x tierK(level, tier) x the job's knob
//         (jobt1data.js JOB_MUL, warrior_data.js TIER_K, rogue_data.js ROG_MUL, archer_data.js, magedata.js TIER_MUL)
//   mana  manaFor(cost, level, tier) = round(cost x (1 + (clamp(level, tierStart, tierStart+30) - 1) x .04)); ultimates 250 flat
//   rule  js/skillrules.js (Roy 05.11): a non-ultimate skill that deals damage has NO cooldown and lands x.8 of its BEU; every
//         cast closes the shared gate (one basic blow of the weapon in hand); buffs / heals / shields / summons / no-damage
//         control and ultimates keep their cooldowns; only basic blows give mana back
// Every attack's BEU is DERIVED here from its cast time and its shape (beuFor), never typed by hand, so that with no cooldowns
// no skill out-damages the others per second of the hero's time (the brief's 13: "DPS over a realistic window").

export const CLASSES = ['warrior', 'rogue', 'archer', 'wizard'];
// the online code's id for each class (js/online/balance.js JOB_IDS): the brief's "Wizard" is the game's 'mage'
export const GAME_JOB = { warrior: 'warrior', rogue: 'rogue', archer: 'archer', wizard: 'mage' };
export const TIER_START = [0, 10, 40, 80, 150, 200]; // = js/online/balance.js TIER_LEVEL
export const MAX_LEVEL = 300;

// ---- unlock levels (the brief's 2-3; Roy: Charge is the only skill before 10)
export const CORE_LVL = { // regular classes: 8 core per job, in authoring order
  1: [10, 10, 13, 16, 20, 24, 28, 33], 2: [40, 40, 45, 50, 56, 62, 68, 74], 3: [80, 80, 88, 96, 105, 115, 125, 136],
  4: [150, 150, 155, 161, 168, 175, 183, 191], 5: [200, 200, 212, 226, 242, 258, 274, 290],
};
export const WIZ_LVL = { // wizard: 7 a path, the same ladder for Damage and Support
  1: [10, 12, 15, 19, 24, 29, 34], 2: [40, 44, 49, 55, 61, 67, 74], 3: [80, 88, 97, 107, 117, 127, 138],
  4: [150, 155, 161, 168, 175, 183, 191], 5: [200, 212, 226, 242, 258, 274, 290],
};
// mobility (brief 8: "level 40"). Job 1 and job 2 can honour 40 literally; jobs 3-5 start at 80 / 150 / 200, so a literal 40 is
// impossible there. PROPOSAL (needs Roy): job 1's move at 40 (the Herald's Road, as today), each later job's at a mid-tier
// milestone, so every tier gets one move of its own and no two arrive on the same day
export const MOB_LVL = { 1: 40, 2: 60, 3: 110, 4: 170, 5: 240 };
export const ULT_LVL = { 2: 50, 3: 95, 4: 160, 5: 230 };          // = today's ultimate levels (warrior_data.js ULTS ...)
export const ULT_CD = { 2: 90, 3: 100, 4: 110, 5: 120 };          // = today's (warrior_data.js WAR ult rows)
export const ULT_MANA = 250;                                      // = warrior_data.js ULT_MANA (flat)

// ---- the budget model (checked by js/skillsv2/validate.js)
export const RATE = 2.4;           // raw BEU per second of cast time on ONE foe (x.8 rule -> 1.92/s ~ the jobs spec 13.3 target 1.89)
export const GATE_MIN = .5;        // a cast never counts shorter than this (skillrules.js CAST_GAP_MIN .45 + the gate)
// per-target share of RATE by how many foes a cast reaches (the jobs simulator's SHAPE_REACH, jobt1data.js): an AoE never
// beats a single-target skill on one foe, and wins on a crowd of 4+ (validate.js checks both)
export const REACH_K = { single: 1, multi: .62, aoe: .42, ground: .42, ult: 1 };
export const COST_PER_BEU = 10;    // spec cost units per BEU on one foe (jobt1data.js T1: pierce 1.43 -> 15, bluearc 1.85 -> 17)
export const AOE_COST_K = 1.3;     // a crowd-reaching cast costs more per BEU on one foe
export const ULT_BEU = { 2: 6, 3: 6.9, 4: 7.8, 5: 8.7 }; // single-target ultimate budget; an AoE ultimate x.5 a foe (= today's 3.0 / 3.45 / 3.9 / 4.35)
export const ATTACK_DMG_MUL = .8;  // = js/skillrules.js ATTACK_DMG_MUL

export const round2 = (x) => Math.round(x * 100) / 100;
const tierOf = (t) => Math.min(5, Math.max(1, t | 0 || 1));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const manaFor = (cost, lvl, tier) => { const s = TIER_START[tierOf(tier)]; return Math.round(cost * (1 + (clamp(lvl, s, s + 30) - 1) * .04)); };
export const tierK = (lvl, tier) => { const t = tierOf(tier), s = TIER_START[t], e = TIER_START[t + 1] ?? MAX_LEVEL; return 1 + (clamp(lvl, s, e) - 1) * .06; };

// ---- vocabularies (validate.js refuses anything else; dupaudit.js compares on them)
export const CATEGORY = ['Attack', 'Buff', 'Heal', 'Shield', 'Utility', 'Mobility', 'Ultimate', 'Passive'];
export const TARGET = ['Single Target', 'Multi Target', 'AoE', 'Self', 'Party', 'Ground Target'];
export const ROLE = ['Burst', 'Sustained DPS', 'Crowd Control', 'Tank', 'Sustain', 'Support', 'Engage', 'Execute', 'Debuff', 'Mobility', 'Zone Control', 'Counter', 'Summon'];
export const SHAPE = ['melee', 'line', 'cone', 'circle', 'ring', 'proj', 'beam', 'chain', 'ground', 'zone', 'dash', 'leap', 'blink', 'self', 'aura', 'summon', 'trap', 'wall', 'tether', 'orbit'];
export const MOVE = ['none', 'step', 'lunge', 'dash', 'leap', 'vault', 'blink', 'back', 'pull', 'grapple', 'slide', 'ride', 'teleport', 'phase', 'glide', 'orbit', 'rise', 'swap', 'sprint', 'plough', 'carry'];
export const TIMING = ['instant', 'combo', 'charge', 'channel', 'delayed', 'counter', 'sustain', 'summon', 'toggle', 'trap', 'store', 'sequence'];
// the statuses the online game already knows (jobt1data.js STATUS, synergy.js FIELDS, skillcore.js cc) plus the new ones the
// catalog needs (marked NEW in the Buff Bar / status registry: js/skillsv2/buffs.js)
export const STATUSES = ['sunder', 'mark', 'expose', 'chill', 'freeze', 'shock', 'taunt', 'blind', 'burn', 'poison', 'bleed', 'stun', 'root', 'slow', 'push', 'pull', 'launch', 'break', 'interrupt', 'weaken', 'stagger',
  'stealth', 'cleanse', 'reveal', 'venom', 'momentum', 'wrath', 'petrify', 'silence', 'vuln', 'star', 'brand', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune'];
// the on-character buff looks (js/skillsv2/buffvfx.js KINDS): one visual language each, never a recoloured aura
export const VIS = ['orbit_orbs', 'orbit_runes', 'shell_dome', 'plate_bands', 'ward_ring', 'rise_motes', 'reticle', 'haste_streaks', 'fury_flames', 'shadow_wisps', 'thorn_ring', 'halo_crown'];

// ---- each class's look and sound (brief 11: "each class its own language: material, motion, colour, sound, impact")
export const CLASS_LOOK = {
  warrior: { palette: ['#c88a3a', '#b42a2a', '#e8d9a0', '#6a5040'], material: 'hammered bronze, dust and hot sparks; heavy chunky voxels', motion: 'grounded, heavy, follow-through with weight; shockwaves along the ground', sound: 'bronze clang, leather creak, stone crack, low drum', impact: 'hit-stop 60-90 ms, ground cracks, debris chips' },
  rogue: { palette: ['#7a4ab0', '#2a1838', '#7fe08a', '#d8d8f0'], material: 'violet-black smoke, venom-green droplets, silver glints; thin sharp trails', motion: 'quick, snapping, afterimages; strikes from odd angles', sound: 'steel whisper, cloth snap, hiss of venom, soft thud', impact: 'short hit-stop 30-40 ms, a slash glint, a puff of shade' },
  archer: { palette: ['#e8c070', '#d8e8ff', '#8ee08a', '#5a7a3a'], material: 'gold and moon-silver arrows, wind lines, star glints; crisp straight lines', motion: 'precise, poised draws, a clean release, recoil in the shoulders', sound: 'string twang, fletching whistle, crisp thock, wind', impact: 'a precise flash at the point, feather sparks, a tiny camera nudge on a crit' },
  wizard: { palette: ['#9a6aff', '#7fd0ff', '#ff8a3a', '#ffe08a'], material: "Hecate's violet arcana with the element's colour (fire orange, frost cyan, storm white-blue, earth ochre); Asclepius' gold-green light and serpent coils", motion: 'gestures and staff work, floating sigils, energy gathered then released', sound: 'glass chime, low hum, crackle, choir pad (support)', impact: 'element bursts (fire: embers, frost: shards, storm: forks), soft bloom without blur' },
};
export const JOB_ACCENT = { // tier -> extra colour and how loud the effects may be (brief 6: the curve)
  1: { accent: null, layers: 1, particles: 24, scale: 'small, clean, few phases' },
  2: { accent: 'first signature colour', layers: 2, particles: 40, scale: 'first combos, a clearer AoE' },
  3: { accent: 'mechanic glyphs (marks, stacks)', layers: 2, particles: 56, scale: 'stacks, marks, summons' },
  4: { accent: 'secondary element', layers: 3, particles: 72, scale: 'multi-stage, chains, lingering effects' },
  5: { accent: 'signature finale palette', layers: 3, particles: 96, scale: 'layered, chaotic, still readable' },
};
export const PERF = { maxLights: 0, overdrawLayers: 3, reducedParticles: .4 }; // no real lights on skills (additive emissive only)

// ---- range bands (dupaudit.js: "Range")
export const rangeBand = (r) => (!(r > 0) ? 'self' : r <= 3.2 ? 'melee' : r <= 8 ? 'short' : r <= 16 ? 'mid' : 'long');
// how many foes the cast reaches (for the budget)
export function reachOf(t, cap) {
  if (t === 'Single Target') return 'single';
  if (t === 'Multi Target') return (cap || 3) <= 3 ? 'multi' : 'aoe';
  if (t === 'AoE') return 'aoe';
  if (t === 'Ground Target') return 'ground';
  return 'single';
}
// a damaging non-ultimate's BEU on one foe: RATE x its time x its reach share x its authored knob (bm: 1 normal, >1 only with a
// condition the player must meet, cond text required; <1 when it carries strong control)
export function beuFor(ct, reach, bm = 1) { return round2(RATE * Math.max(ct, GATE_MIN) * (REACH_K[reach] ?? 1) * bm); }
export function costFor(beu, reach) { return Math.max(6, Math.round(beu * COST_PER_BEU * (reach === 'single' ? 1 : AOE_COST_K))); }
