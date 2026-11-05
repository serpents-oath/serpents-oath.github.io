// SKILLS V2, package G (the rogue): a five-phase pose of its own for each of the rogue's skills, registered in the shared pose
// registry (js/skillsv2/poses.js registerPose, as 'sv2rog:<skill id>'; runtime.js overrideSkill { pose } points the skill at
// it, on her page and on every page that sees her cast). Each is authored from the record's animation_spec texts (the
// anticipation, execution, impact and follow-through peaks: keys A, E, I, F; the recovery eases back to the game's pose) in
// the rogue's motion language (IDENTITY.md): quick and snapping, low, odd angles, the free hand always doing something.
// Key fields (poses.js): c crouch, p torso pitch (+ forward), y torso turn (+ right shoulder back), r roll, b whole-body spin,
// j hop, f / k front / back foot, hd head pitch, h / l right / left hand target in torso space [x right, y up, z ahead].
import { registerPose } from '../../poses.js';

const P = Math.PI, TAU = P * 2;
const k = (o) => o;
// id -> { base (the old pose under it), keys: [A, E, I, F] }
export const ROGUE_POSES = {
  // ---------------- Thief: low, close, two blades
  rog1_bite: { base: 'dash', keys: [ // blades crossed low, a quick lean in | two fang-like cuts, left then right | punctures flash | a twirl
    k({ c: .2, p: .26, y: .1, f: .24, k: .34, h: [-.06, .34, .34], l: [.06, .36, .32] }),
    k({ c: .2, p: .32, y: -.5, f: .34, k: .36, h: [.46, .62, .48], l: [-.16, .42, .3] }),
    k({ c: .22, p: .34, y: .45, f: .36, k: .36, h: [.1, .5, .6], l: [-.48, .6, .5] }),
    k({ c: .14, p: .18, y: .1, r: .08, f: .26, k: .3, h: [.36, .7, .3], l: [-.36, .66, .28] })] },
  rog1_backstab: { base: 'dash', keys: [ // slips to the side, dagger reversed | short upward stab | glint | pulls out sideways
    k({ c: .16, p: .1, y: .65, b: .5, f: .2, k: .32, h: [.34, .38, -.2], l: [-.2, .5, .34] }),
    k({ c: .22, p: .34, y: .1, b: .2, f: .4, k: .36, h: [.14, .42, .48] }),
    k({ c: .2, p: .4, y: -.2, f: .44, k: .38, h: [.12, .74, .62], l: [-.34, .5, .1] }),
    k({ c: .12, p: .16, y: -.55, f: .24, k: .3, h: [.6, .58, .16], l: [-.2, .44, .3] })] },
  rog1_lunge: { base: 'dash', keys: [ // drops a shoulder | darts | one stab | slides past
    k({ c: .24, p: .42, y: .5, f: .14, k: .44, h: [.3, .36, -.1], l: [-.3, .42, .2] }),
    k({ c: .26, p: .6, y: .1, f: .6, k: .66, h: [.18, .5, .56], l: [-.4, .3, -.3] }),
    k({ c: .24, p: .52, y: -.2, f: .6, k: .6, h: [.12, .56, .72], l: [-.44, .34, -.34] }),
    k({ c: .2, p: .26, y: -.4, r: -.1, f: .4, k: .3, h: [.4, .5, .24], l: [-.3, .46, .1] })] },
  rog1_flurry: { base: 'dash', keys: [ // feet planted, both blades up | six rapid stabs | the sixth heavier | arms drop
    k({ c: .14, p: .08, f: .3, k: .32, h: [.22, .66, .18], l: [-.22, .66, .18] }),
    k({ c: .16, p: .22, y: -.18, f: .34, k: .34, h: [.12, .6, .64], l: [-.24, .52, .2] }),
    k({ c: .2, p: .32, y: -.34, f: .42, k: .36, h: [.08, .58, .72], l: [-.3, .44, .02] }),
    k({ c: .1, p: .1, y: 0, f: .3, k: .3, h: [.3, .36, .2], l: [-.3, .36, .2] })] },
  rog1_venom: { base: 'throw', keys: [ // a vial flicked from the belt | lobbed overhand | shatters | she wipes her fingers
    k({ c: .08, p: .02, y: .4, f: .2, k: .26, h: [.3, .24, .02], l: [-.22, .58, .4] }),
    k({ c: .06, p: -.18, y: .6, f: .3, k: .3, h: [.3, 1.08, -.3], l: [-.3, .7, .44] }),
    k({ c: .1, p: .24, y: -.35, f: .4, k: .34, h: [.06, .78, .62], l: [-.36, .4, .04] }),
    k({ c: .06, p: .08, y: -.1, f: .26, k: .28, h: [.06, .5, .3], l: [-.06, .5, .32] })] },
  rog1_fog: { base: 'summon', keys: [ // pinches a pellet | drops it at a spot | the dome blooms | she backs out
    k({ c: .06, p: .04, y: .2, f: .14, k: .2, h: [.28, .66, .26], l: [-.24, .4, .1] }),
    k({ c: .3, p: .42, y: -.05, f: .3, k: .3, h: [.2, .1, .5], l: [-.3, .36, .2] }),
    k({ c: .34, p: .46, f: .32, k: .3, h: [.24, .02, .52], l: [-.34, .4, -.1] }),
    k({ c: .16, p: -.08, f: .12, k: .44, h: [.34, .56, .1], l: [-.34, .56, .1] })] },
  rog1_slip: { base: 'dash', keys: [ // rolls her shoulders loose | a feint left and right | wisps | a flicker
    k({ c: .08, p: .02, y: .2, r: .12, f: .2, k: .2, h: [.3, .4, .1], l: [-.3, .4, .1] }),
    k({ c: .18, p: .14, y: -.4, r: -.22, b: -.35, f: .3, k: .3, h: [.4, .5, .2], l: [-.2, .44, .3] }),
    k({ c: .2, p: .14, y: .45, r: .22, b: .3, f: .3, k: .3, h: [.2, .48, .32], l: [-.42, .5, .2] }),
    k({ c: .12, p: .08, y: 0, f: .22, k: .24, h: [.3, .44, .16], l: [-.3, .44, .16] })] },
  rog1_cutpurse: { base: 'sweep', keys: [ // a casual brush past | a hooked cut at its belt | she pockets a glint | a flourish
    k({ c: .06, p: .06, y: .4, f: .26, k: .2, h: [.3, .38, -.1], l: [-.2, .46, .3] }),
    k({ c: .14, p: .22, y: -.3, f: .34, k: .3, h: [.1, .26, .58], l: [-.3, .4, .1] }),
    k({ c: .12, p: .16, y: -.6, f: .3, k: .28, h: [-.34, .36, .3], l: [-.2, .6, .22] }),
    k({ c: .04, p: -.04, y: .2, j: .08, f: .18, k: .2, h: [.4, .96, .1], l: [-.3, .44, .1] })] },
  rog1_mob: { base: 'dash', keys: [ // drops flat like a serpent | slides weaving | rises
    k({ c: .34, p: .6, f: .3, k: .5, h: [.24, .1, .5], l: [-.24, .1, .5] }),
    k({ c: .42, p: .78, r: .18, f: .6, k: .66, h: [.2, .02, .74], l: [-.3, .04, .5] }),
    k({ c: .42, p: .74, r: -.18, f: .6, k: .66, h: [.3, .04, .5], l: [-.2, .02, .74] }),
    k({ c: .2, p: .3, f: .34, k: .4, h: [.3, .4, .3], l: [-.3, .4, .3] })] },
  // ---------------- Shadowrunner: shadowsteps, afterimages, the venom brand
  rog2_step: { base: 'dash', keys: [ // sinks into her shadow | reappears behind | stabs | crouched
    k({ c: .4, p: .3, y: .1, f: .2, k: .24, h: [.24, .2, .1], l: [-.24, .2, .1] }),
    k({ c: .3, p: .4, y: .6, b: P * .5, f: .3, k: .4, h: [.3, .4, .24] }),
    k({ c: .26, p: .46, y: -.25, b: P, f: .42, k: .4, h: [.1, .6, .7], l: [-.34, .4, -.1] }),
    k({ c: .28, p: .3, b: P, f: .3, k: .34, h: [.26, .4, .3], l: [-.26, .4, .3] })] },
  rog2_brand: { base: 'sweep', keys: [ // blade turned flat | a single S-shaped slash | the sigil burns | flicks venom off
    k({ c: .12, p: .06, y: .7, f: .24, k: .28, h: [.5, .78, -.1], l: [-.2, .5, .3] }),
    k({ c: .16, p: .2, y: .1, r: .14, f: .3, k: .3, h: [.12, .5, .6] }),
    k({ c: .18, p: .24, y: -.6, r: -.14, f: .34, k: .32, h: [-.36, .3, .44], l: [-.4, .5, -.1] }),
    k({ c: .1, p: .08, y: -.2, f: .24, k: .26, h: [.5, .4, .1], l: [-.3, .5, .2] })] },
  rog2_shuttle: { base: 'throw', keys: [ // spun on a finger | thrown side-arm | bounces | returns to her hand
    k({ c: .08, p: .02, y: .3, f: .2, k: .24, h: [.36, .8, .2], l: [-.24, .5, .3] }),
    k({ c: .16, p: .14, y: .9, r: -.18, f: .3, k: .34, h: [.6, .5, -.3], l: [-.3, .5, .4] }),
    k({ c: .18, p: .2, y: -.55, r: .1, f: .4, k: .34, h: [-.1, .52, .66], l: [-.4, .4, -.1] }),
    k({ c: .08, p: .04, y: -.1, f: .24, k: .26, h: [.3, .66, .4], l: [-.26, .5, .2] })] },
  rog2_hamstring: { base: 'dash', keys: [ // drops into a low slide | cuts behind the knee | slides out | springs up
    k({ c: .36, p: .46, y: .2, f: .3, k: .5, h: [.34, .2, .2], l: [-.3, .2, .3] }),
    k({ c: .44, p: .6, y: -.4, r: .2, f: .6, k: .6, h: [.3, -.06, .6], l: [-.3, .1, .2] }),
    k({ c: .44, p: .58, y: -.7, r: .16, f: .64, k: .62, h: [-.2, -.04, .5], l: [-.36, .12, -.1] }),
    k({ c: .1, p: .1, j: .1, f: .26, k: .3, h: [.36, .5, .2], l: [-.3, .5, .2] })] },
  rog2_rupture: { base: 'fireball', keys: [ // presses a palm to the brand | a heartbeat | it bursts | she shakes her hand
    k({ c: .12, p: .2, y: .3, f: .3, k: .3, l: [-.06, .56, .6], h: [.34, .4, -.1] }),
    k({ c: .18, p: .3, y: .2, f: .36, k: .3, l: [-.04, .58, .66], h: [.36, .4, -.14] }),
    k({ c: .2, p: -.06, y: -.2, f: .3, k: .4, l: [-.3, .7, .4], h: [.4, .5, .1] }),
    k({ c: .1, p: .04, y: .1, r: .1, f: .24, k: .3, l: [-.44, .5, .3], h: [.3, .4, .2] })] },
  rog2_cuts: { base: 'whirl', keys: [ // blurs into motion | circles the foe in arcs | eight cuts | stops where she started
    k({ c: .2, p: .24, y: .4, f: .3, k: .34, h: [.4, .5, .1], l: [-.4, .5, .1] }),
    k({ c: .26, p: .34, b: -P, f: .4, k: .4, h: [.6, .56, .3], l: [-.5, .5, .2] }),
    k({ c: .26, p: .36, b: -TAU, f: .4, k: .4, h: [.62, .5, .36], l: [-.6, .54, .2] }),
    k({ c: .14, p: .16, b: -TAU, f: .26, k: .3, h: [.3, .3, .3], l: [-.3, .3, .3] })] },
  rog2_veil: { base: 'aegis', keys: [ // pulls a veil over her head | fades | wisps | the veil flares off
    k({ c: .04, p: -.06, hd: -.1, f: .14, k: .16, h: [.16, 1.02, .1], l: [-.16, 1.02, .1] }),
    k({ c: .12, p: .14, hd: .2, f: .18, k: .2, h: [.1, .7, .2], l: [-.1, .72, .2] }),
    k({ c: .16, p: .2, hd: .24, f: .2, k: .24, h: [.2, .54, .3], l: [-.2, .56, .3] }),
    k({ c: .2, p: .26, f: .26, k: .3, h: [.3, .4, .3], l: [-.3, .4, .3] })] },
  rog2_coat: { base: 'cast', keys: [ // draws both blades over a vial | venom beads on the edges | drops orbit | the last drop falls
    k({ c: .06, p: .14, y: .1, f: .14, k: .16, h: [.1, .46, .46], l: [-.1, .46, .46] }),
    k({ c: .08, p: .18, y: -.2, f: .16, k: .18, h: [.5, .5, .36], l: [-.06, .44, .48] }),
    k({ c: .08, p: .1, y: .2, f: .16, k: .18, h: [.4, .74, .3], l: [-.4, .74, .3] }),
    k({ c: .1, p: .14, f: .2, k: .22, h: [.34, .44, .26], l: [-.34, .44, .26] })] },
  rog2_ult: { base: 'dash', keys: [ // flips a coin and vanishes | five dashes | steals glints | lands, the light bursts over the party
    k({ c: .02, p: -.08, hd: -.2, f: .14, k: .16, h: [.24, .9, .3], l: [-.24, .4, .2] }),
    k({ c: .3, p: .6, b: -P, f: .6, k: .6, h: [.3, .5, .6], l: [-.3, .4, -.2] }),
    k({ c: .3, p: .56, b: -TAU, f: .6, k: .6, h: [-.2, .56, .6], l: [-.4, .4, .3] }),
    k({ c: .06, p: -.2, hd: -.3, b: -TAU, f: .2, k: .2, h: [.5, 1.04, .1], l: [-.5, 1.04, .1] })] },
  rog2_mob: { base: 'dash', keys: [ // a short crouch | blinks forward | lands light
    k({ c: .3, p: .3, f: .2, k: .3, h: [.3, .3, .2], l: [-.3, .3, .2] }),
    k({ c: .1, p: .4, j: .18, f: .4, k: .5, h: [.3, .5, .4], l: [-.3, .44, -.2] }),
    k({ c: .2, p: .2, f: .3, k: .3, h: [.4, .46, .2], l: [-.4, .46, .2] }),
    k({ c: .16, p: .14, f: .24, k: .26, h: [.3, .4, .2], l: [-.3, .4, .2] })] },
  // ---------------- Nyx Assassin: still, measured, marks and executions
  rog3_seal: { base: 'cast', keys: [ // two fingers touch the foe | a black moon seal stamps | it drinks | cracks
    k({ c: .06, p: .1, y: .3, f: .26, k: .2, l: [-.1, .62, .46], h: [.36, .44, -.1] }),
    k({ c: .12, p: .26, y: .2, f: .36, k: .28, l: [-.04, .64, .7], h: [.36, .42, -.16] }),
    k({ c: .14, p: .3, y: .18, f: .4, k: .3, l: [-.02, .6, .74], h: [.38, .4, -.18] }),
    k({ c: .06, p: .04, y: .3, f: .2, k: .22, l: [-.24, .5, .3], h: [.3, .44, .1] })] },
  rog3_chimera: { base: 'dash', keys: [ // three heads rise over her blade | three stabs | fire, poison, a bite | steps back
    k({ c: .06, p: -.1, hd: -.2, y: .3, f: .2, k: .24, h: [.24, 1.06, .2], l: [-.26, .5, .3] }),
    k({ c: .16, p: .28, y: -.3, f: .4, k: .34, h: [.14, .66, .66], l: [-.3, .5, .1] }),
    k({ c: .2, p: .34, y: .3, f: .42, k: .36, h: [.04, .44, .7], l: [-.34, .5, .1] }),
    k({ c: .1, p: .06, f: .14, k: .38, h: [.36, .5, .2], l: [-.3, .5, .2] })] },
  rog3_ambush: { base: 'slam', keys: [ // picks the foe from the dark | drops from above | both blades driven down | stands
    k({ c: .3, p: .2, hd: -.24, f: .2, k: .24, h: [.3, .7, .1], l: [-.3, .7, .1] }),
    k({ c: .04, p: -.1, j: .5, f: .2, k: .2, h: [.2, 1.12, .26], l: [-.2, 1.12, .26] }),
    k({ c: .4, p: .56, f: .34, k: .3, h: [.12, .06, .56], l: [-.12, .06, .56] }),
    k({ c: .22, p: .2, f: .28, k: .28, h: [.34, .3, .3], l: [-.34, .3, .3] })] },
  rog3_rake: { base: 'slam', keys: [ // a rising cut launches the foe | she follows | three star-cuts | slams it down
    k({ c: .3, p: .3, y: .4, f: .3, k: .36, h: [.3, .1, .4], l: [-.3, .3, .2] }),
    k({ c: .04, p: -.24, j: .55, hd: -.3, f: .2, k: .2, h: [.2, 1.14, .4], l: [-.3, .7, .2] }),
    k({ c: .02, p: .1, j: .6, y: -.6, b: -P, f: .2, k: .2, h: [-.4, .9, .5], l: [-.5, .6, .1] }),
    k({ c: .36, p: .5, b: -TAU, f: .34, k: .34, h: [.12, .1, .56], l: [-.3, .2, .3] })] },
  rog3_verdict: { base: 'dash', keys: [ // dagger held to the eye, measuring | a single thrust to the heart | holds | withdraws
    k({ c: .1, p: -.04, y: .55, hd: .05, f: .24, k: .34, h: [.2, .92, -.06], l: [-.3, .7, .5] }),
    k({ c: .16, p: .3, y: 0, f: .46, k: .4, h: [.14, .66, .6], l: [-.4, .5, -.1] }),
    k({ c: .2, p: .38, y: -.2, f: .54, k: .44, h: [.08, .64, .82], l: [-.46, .5, -.2] }),
    k({ c: .2, p: .36, y: -.2, f: .54, k: .44, h: [.1, .64, .78], l: [-.46, .5, -.2] })] },
  rog3_hydra: { base: 'whirl', keys: [ // blades flipped out | she spins, nine snapping heads | unwinds | catches her balance
    k({ c: .16, p: .1, y: .7, f: .26, k: .26, h: [.6, .5, -.1], l: [-.6, .5, -.1] }),
    k({ c: .24, p: .2, b: -P * 1.5, f: .34, k: .34, h: [.7, .56, .2], l: [-.7, .56, .2] }),
    k({ c: .26, p: .22, b: -P * 3, f: .36, k: .36, h: [.72, .5, .26], l: [-.72, .52, .24] }),
    k({ c: .12, p: .06, r: .12, b: -P * 4, f: .22, k: .3, h: [.4, .5, .2], l: [-.5, .6, .1] })] },
  rog3_snare: { base: 'summon', keys: [ // kneels, a black flower in hand | presses it into the ground | hides | vines
    k({ c: .3, p: .3, f: .3, k: .26, h: [.26, .4, .4], l: [-.2, .4, .2] }),
    k({ c: .44, p: .5, f: .34, k: .3, h: [.18, -.08, .56], l: [-.26, .2, .3] }),
    k({ c: .44, p: .5, f: .34, k: .3, h: [.18, -.1, .56], l: [-.12, -.06, .54] }),
    k({ c: .26, p: .2, f: .26, k: .3, h: [.3, .3, .3], l: [-.3, .3, .3] })] },
  rog3_cloak: { base: 'sweep', keys: [ // sweeps her cloak wide | the night spreads | foes lose track | the night lifts
    k({ c: .08, p: .04, y: .8, f: .2, k: .24, h: [.5, .7, -.2], l: [-.1, .7, .2] }),
    k({ c: .14, p: .1, y: -.2, r: .1, f: .3, k: .28, h: [.2, .76, .5], l: [-.6, .66, .2] }),
    k({ c: .16, p: .1, y: -.7, f: .3, k: .28, h: [-.4, .7, .4], l: [-.7, .7, -.1] }),
    k({ c: .06, p: -.04, y: -.2, f: .2, k: .2, h: [.4, .6, .2], l: [-.4, .6, .2] })] },
  rog3_ult: { base: 'rise', keys: [ // arms spread, eyes closed | night falls | blind, stealth | starlight pulses
    k({ c: .1, p: .14, hd: .2, f: .14, k: .14, h: [.3, .3, .2], l: [-.3, .3, .2] }),
    k({ c: .02, p: -.2, hd: -.34, f: .16, k: .16, h: [.7, .96, .1], l: [-.7, .96, .1] }),
    k({ c: 0, p: -.26, hd: -.44, j: .06, f: .16, k: .16, h: [.8, 1.0, .04], l: [-.8, 1.0, .04] }),
    k({ c: .08, p: .04, hd: .1, f: .16, k: .16, h: [.56, .6, .2], l: [-.56, .6, .2] })] },
  rog3_mob: { base: 'dash', keys: [ // goes translucent | steps straight through | becomes solid | turns
    k({ c: .1, p: .14, hd: .1, f: .2, k: .24, h: [.3, .5, .1], l: [-.3, .5, .1] }),
    k({ c: .16, p: .34, f: .5, k: .56, h: [.26, .4, -.2], l: [-.26, .4, -.2] }),
    k({ c: .16, p: .3, f: .5, k: .5, h: [.3, .46, -.1], l: [-.3, .46, -.1] }),
    k({ c: .1, p: .06, y: .5, b: P * .5, f: .24, k: .26, h: [.3, .5, .2], l: [-.3, .5, .2] })] },
  // ---------------- Shade of Erebus: crossed cuts, echoes, the gaze
  rog4_strike: { base: 'sweep', keys: [ // blades crossed | an X-cut | a shade peels off | the shade lingers
    k({ c: .14, p: .1, f: .24, k: .3, h: [-.2, .9, .2], l: [.2, .9, .2] }),
    k({ c: .2, p: .3, y: -.1, f: .36, k: .34, h: [.3, .5, .6], l: [-.3, .5, .6] }),
    k({ c: .24, p: .38, f: .4, k: .36, h: [.62, .2, .4], l: [-.62, .2, .4] }),
    k({ c: .16, p: .18, f: .3, k: .3, h: [.46, .36, .2], l: [-.46, .36, .2] })] },
  rog4_wraith: { base: 'dash', keys: [ // leans like a sprinter | dashes through, cutting | ends past it | turns on her heel
    k({ c: .3, p: .54, f: .16, k: .5, h: [.24, .3, .1], l: [-.3, .3, -.1] }),
    k({ c: .26, p: .62, y: -.3, f: .62, k: .66, h: [.54, .48, .4], l: [-.36, .34, -.3] }),
    k({ c: .24, p: .5, y: -.6, f: .6, k: .6, h: [-.3, .5, .4], l: [-.4, .36, -.3] }),
    k({ c: .2, p: .2, y: .2, b: P, f: .3, k: .3, h: [.4, .44, .2], l: [-.3, .44, .2] })] },
  rog4_triple: { base: 'dash', keys: [ // gone | left: stab | right: stab | behind: stab, she stays behind
    k({ c: .3, p: .24, f: .2, k: .24, h: [.26, .3, .1], l: [-.26, .3, .1] }),
    k({ c: .22, p: .4, y: .5, b: P * .5, f: .4, k: .4, h: [.1, .6, .66], l: [-.3, .4, -.1] }),
    k({ c: .24, p: .44, y: -.5, b: -P * .5, f: .44, k: .4, h: [.14, .62, .7], l: [-.34, .4, -.1] }),
    k({ c: .26, p: .46, y: -.2, b: P, f: .44, k: .42, h: [.1, .66, .74], l: [-.4, .44, -.14] })] },
  rog4_basilisk: { base: 'cast', keys: [ // pulls down her hood, eyes glowing | the gaze locks | stone creeps | she blinks
    k({ c: .04, p: -.04, hd: -.12, f: .16, k: .18, h: [.14, .98, .14], l: [-.14, .98, .14] }),
    k({ c: .1, p: .14, hd: .16, f: .24, k: .26, h: [.34, .44, .3], l: [-.34, .44, .3] }),
    k({ c: .12, p: .22, hd: .22, f: .28, k: .28, h: [.4, .4, .2], l: [-.12, .6, .6] }),
    k({ c: .12, p: .2, hd: .2, f: .28, k: .28, h: [.4, .4, .2], l: [-.14, .6, .56] })] },
  rog4_sever: { base: 'smash', keys: [ // raises a blade, her shades turn | they dive in | she strikes the instant they hit | gone
    k({ c: .04, p: -.2, hd: -.2, y: .2, f: .2, k: .24, h: [.16, 1.12, .1], l: [-.3, .6, .4] }),
    k({ c: .14, p: .1, f: .3, k: .3, h: [.14, .94, .4], l: [-.4, .5, .2] }),
    k({ c: .34, p: .5, y: -.2, f: .4, k: .34, h: [.08, .2, .6], l: [-.4, .4, -.1] }),
    k({ c: .24, p: .3, f: .32, k: .32, h: [.2, .2, .4], l: [-.3, .4, .2] })] },
  rog4_garden: { base: 'throw', keys: [ // scatters black seeds with a sweep | they sprout | a garden blooms | they wither
    k({ c: .1, p: .1, y: .7, f: .24, k: .26, h: [.5, .4, -.2], l: [-.2, .5, .3] }),
    k({ c: .16, p: .22, y: -.1, f: .32, k: .3, h: [.3, .44, .6], l: [-.3, .44, .2] }),
    k({ c: .2, p: .24, y: -.7, f: .34, k: .3, h: [-.5, .4, .4], l: [-.5, .4, -.1] }),
    k({ c: .08, p: .04, y: -.2, f: .2, k: .22, h: [.2, .5, .3], l: [-.3, .5, .2] })] },
  rog4_double: { base: 'rise', keys: [ // she spins and splits in two | the double steps forward | taunts | it cracks
    k({ c: .12, p: .06, y: .6, f: .2, k: .2, h: [.4, .6, .1], l: [-.4, .6, .1] }),
    k({ c: .16, p: .1, b: -P, f: .24, k: .24, h: [.6, .7, .1], l: [-.6, .7, .1] }),
    k({ c: .12, p: .04, b: -TAU, f: .14, k: .34, h: [.5, .74, .3], l: [-.5, .74, .3] }),
    k({ c: .1, p: .04, b: -TAU, f: .16, k: .3, h: [.3, .5, .3], l: [-.3, .5, .3] })] },
  rog4_smoke: { base: 'slam', keys: [ // throws down a cluster of pellets | smoke walls up | allies hard to hit | thins
    k({ c: .04, p: -.16, y: .3, f: .2, k: .22, h: [.2, 1.04, 0], l: [-.24, .6, .3] }),
    k({ c: .28, p: .46, f: .3, k: .3, h: [.16, .1, .5], l: [-.3, .3, .3] }),
    k({ c: .3, p: .44, f: .3, k: .3, h: [.2, 0, .48], l: [-.4, .5, .1] }),
    k({ c: .12, p: .06, f: .2, k: .3, h: [.4, .5, .2], l: [-.4, .5, .2] })] },
  rog4_ult: { base: 'summon', keys: [ // kneels, hands to the ground | four shades rise | they copy her | they bow
    k({ c: .2, p: .2, hd: .1, f: .2, k: .24, h: [.3, .5, .3], l: [-.3, .5, .3] }),
    k({ c: .44, p: .5, f: .34, k: .3, h: [.24, -.1, .5], l: [-.24, -.1, .5] }),
    k({ c: .3, p: -.1, hd: -.3, f: .26, k: .28, h: [.6, .9, .2], l: [-.6, .9, .2] }),
    k({ c: .2, p: .1, f: .24, k: .26, h: [.5, .6, .2], l: [-.5, .6, .2] })] },
  rog4_mob: { base: 'dash', keys: [ // glances at her shade | they flicker and change places | she stands where it stood
    k({ c: .1, p: .04, y: .6, hd: .1, f: .2, k: .22, h: [.3, .5, .1], l: [-.3, .5, .1] }),
    k({ c: .2, p: .2, b: P, f: .3, k: .3, h: [.4, .5, .2], l: [-.4, .5, .2] }),
    k({ c: .16, p: .14, b: P, f: .26, k: .28, h: [.3, .5, .3], l: [-.3, .5, .3] }),
    k({ c: .12, p: .1, b: P, f: .24, k: .26, h: [.3, .44, .2], l: [-.3, .44, .2] })] },
  // ---------------- Hand of Hermes: flourishes, gold, the god's own speed
  rog5_caduceus: { base: 'sweep', keys: [ // serpents coil up her blades | two crossing cuts | they bite as they cross | uncoil
    k({ c: .08, p: .02, f: .2, k: .22, h: [.3, .9, .2], l: [-.3, .9, .2] }),
    k({ c: .16, p: .26, y: -.2, f: .34, k: .3, h: [.5, .7, .5], l: [-.5, .7, .5] }),
    k({ c: .2, p: .34, f: .36, k: .32, h: [-.3, .4, .6], l: [.3, .4, .6] }),
    k({ c: .1, p: .1, f: .24, k: .26, h: [.4, .6, .3], l: [-.4, .6, .3] })] },
  rog5_coup: { base: 'dash', keys: [ // a bow and a flourish | lunges with a rapier-like thrust | gold flash | holds the pose
    k({ c: .14, p: .36, y: .2, hd: .3, f: .2, k: .3, h: [.5, .7, .3], l: [-.4, .36, -.3] }),
    k({ c: .24, p: .3, y: .5, f: .5, k: .5, h: [.3, .66, .2], l: [-.5, .7, -.3] }),
    k({ c: .3, p: .4, y: -.3, f: .7, k: .6, h: [.06, .66, .9], l: [-.6, .8, -.4] }),
    k({ c: .3, p: .38, y: -.3, f: .7, k: .6, h: [.08, .66, .86], l: [-.6, .82, -.4] })] },
  rog5_lethe: { base: 'throw', keys: [ // a pale needle between two fingers | flicked | it sinks in | flexes her fingers
    k({ c: .04, p: .02, y: .3, f: .16, k: .2, h: [.3, .8, .2], l: [-.24, .4, .2] }),
    k({ c: .08, p: .12, y: .1, f: .24, k: .24, h: [.24, .82, .5], l: [-.24, .4, .2] }),
    k({ c: .1, p: .16, y: -.2, f: .28, k: .26, h: [.1, .76, .72], l: [-.3, .4, .1] }),
    k({ c: .06, p: .06, f: .2, k: .22, h: [.34, .6, .4], l: [-.3, .4, .2] })] },
  rog5_barrage: { base: 'throw', keys: [ // six winged daggers fanned | thrown in a fan | they swerve and home | hand empty
    k({ c: .08, p: -.04, y: .5, f: .2, k: .24, h: [.4, .92, -.2], l: [-.3, .6, .3] }),
    k({ c: .14, p: .2, y: -.3, f: .34, k: .3, h: [-.1, .7, .6], l: [-.4, .5, .1] }),
    k({ c: .16, p: .24, y: -.6, f: .38, k: .32, h: [-.5, .6, .5], l: [-.5, .5, -.1] }),
    k({ c: .08, p: .06, y: -.2, f: .24, k: .24, h: [.2, .5, .5], l: [-.3, .5, .2] })] },
  rog5_theft: { base: 'dash', keys: [ // three quick strikes, each a snatch | motes pulled into her | blades glow | a last spin
    k({ c: .12, p: .16, y: .3, f: .3, k: .3, h: [.24, .6, .6], l: [-.3, .5, .3] }),
    k({ c: .18, p: .3, y: -.3, f: .4, k: .34, h: [.1, .56, .7], l: [-.1, .62, .6] }),
    k({ c: .16, p: .1, y: .3, f: .3, k: .34, h: [.3, .56, .2], l: [-.14, .56, .1] }),
    k({ c: .1, p: .04, b: -TAU, f: .2, k: .24, h: [.5, .6, .2], l: [-.5, .6, .2] })] },
  rog5_storm: { base: 'whirl', keys: [ // throws her daggers up | they orbit her | she walks, cutting | they fall back
    k({ c: .1, p: -.16, hd: -.3, f: .2, k: .2, h: [.3, 1.1, .2], l: [-.3, 1.1, .2] }),
    k({ c: .06, p: -.08, hd: -.2, f: .2, k: .2, h: [.6, .9, .1], l: [-.6, .9, .1] }),
    k({ c: .14, p: .06, y: .3, f: .24, k: .24, h: [.7, .62, .2], l: [-.7, .62, .2] }),
    k({ c: .1, p: .04, f: .2, k: .2, h: [.3, .56, .3], l: [-.3, .56, .3] })] },
  rog5_dilation: { base: 'cast', keys: [ // turns a small hourglass in her hand | the foe's time thickens | slower | runs out
    k({ c: .04, p: .1, y: .2, f: .16, k: .18, h: [.16, .6, .46], l: [-.1, .5, .46] }),
    k({ c: .06, p: .12, y: .1, r: .2, f: .2, k: .2, h: [.1, .66, .5], l: [-.16, .44, .44] }),
    k({ c: .08, p: .16, y: -.1, f: .24, k: .2, h: [.16, .72, .62], l: [-.3, .5, .2] }),
    k({ c: .06, p: .1, f: .2, k: .2, h: [.16, .7, .58], l: [-.3, .5, .2] })] },
  rog5_hermes: { base: 'thunder', keys: [ // touches the wings at her heels | wings sprout on every ally | the party streaks
    k({ c: .3, p: .6, f: .3, k: .3, h: [.2, -.2, .3], l: [-.2, -.2, .3] }),
    k({ c: .06, p: -.14, hd: -.3, j: .12, f: .2, k: .2, h: [.5, 1.04, .1], l: [-.5, 1.04, .1] }),
    k({ c: .04, p: -.2, hd: -.36, j: .16, f: .2, k: .2, h: [.6, 1.1, .2], l: [-.6, 1.1, .2] }),
    k({ c: .08, p: .02, f: .2, k: .2, h: [.4, .6, .2], l: [-.4, .6, .2] })] },
  rog5_ult: { base: 'fireball', keys: [ // she opens a black slit in the air | the foe is pulled in | three cuts | they fall out
    k({ c: .06, p: .1, y: .2, f: .24, k: .24, h: [.1, 1.0, .5], l: [-.1, .3, .5] }),
    k({ c: .14, p: .26, y: -.2, f: .34, k: .3, h: [.4, .3, .6], l: [-.4, .9, .6] }),
    k({ c: .3, p: .4, b: -P, f: .4, k: .36, h: [.6, .5, .4], l: [-.6, .5, .3] }),
    k({ c: .26, p: .3, b: -P, f: .36, k: .34, h: [.4, .3, .4], l: [-.4, .3, .4] })] },
  rog5_mob: { base: 'cast', keys: [ // snaps her fingers: a sigil glows | blinks ahead | lands in a shimmer
    k({ c: .04, p: -.02, y: .2, f: .16, k: .16, h: [.2, .9, .3], l: [-.3, .4, .2] }),
    k({ c: .16, p: .36, f: .4, k: .46, h: [.24, .5, .5], l: [-.24, .44, -.2] }),
    k({ c: .2, p: .2, f: .3, k: .3, h: [.4, .5, .2], l: [-.4, .5, .2] }),
    k({ c: .1, p: .06, f: .2, k: .22, h: [.3, .5, .2], l: [-.3, .5, .2] })] },
};
export const poseKey = (id) => 'sv2rog:' + id;
export function registerRoguePoses() {
  for (const [id, spec] of Object.entries(ROGUE_POSES)) registerPose(poseKey(id), { base: spec.base, family: 'rogue', keys: spec.keys });
  return Object.keys(ROGUE_POSES).length;
}
