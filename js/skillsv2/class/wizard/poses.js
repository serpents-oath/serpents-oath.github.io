// SKILLS V2, package Z: the wizard's own poses (through the poses.js registry, POSES.SV2; never models.js). Every one of her 80
// records gets a pose registered under its own key ('wz:<skill id>'), so no two of her skills share a body even where two
// records share an animation language (sigil-draw, staff-plant, staff-sky): the pose is built from a language of the motion
// the skill's animation_spec describes (STAGING below: the family word first, then modifiers poses.js reads: low, high, sky,
// back, heavy, snap, twin, wing, arms, ground, spin...), then a small staging of its own (crouch, lean, turn, how high the
// hands go), then the record's own hash nudge. The phases stay the record's (animation_spec seconds), so the impact key is
// still exactly on hit_frame_s and a mobility pose lasts exactly its cast time (finite, honest: its cooldown follows it).
// The ultimates play a pose per variant: her calling picks it at the frame (an apply() that lays the variant's keys).
import * as THREE from '../../../three.module.min.js';
import { buildPose, registerPose, applyPose, hashOf } from '../../poses.js';

// id -> [language of the motion, staging { c crouch, p pitch, y turn, h hand lift, l free-hand lift, j hop, r roll, b spin }]
export const STAGING = {
  // ---- job 1
  wiz1_needle: ['flick-cast-snap', { y: -.1 }], wiz1_shards: ['palm-push-twin-quick', { h: .06, y: .15 }], wiz1_fireball: ['orb-hurl-heavy-high', { p: .06 }],
  wiz1_static: ['point-finger-sky', { hd: -.1, h: .08 }], wiz1_spike: ['staff-stomp-ground-heavy', { c: .06 }], wiz1_cascade: ['sweep-arms-wing-low', { y: .1 }],
  wiz1_nova: ['kneel-palms-down-low', { c: .1 }], wiz1_heal: ['staff-raise-high', { h: .1 }], wiz1_ward: ['circle-hands-arms', { l: .05 }],
  wiz1_renew: ['touch-glow-light', { y: -.12 }], wiz1_athena: ['sigil-gesture-high', { h: .12, y: .2 }], wiz1_cleanse: ['sprinkle-flick-light', { h: -.05 }],
  wiz1_aegis: ['staff-plant-set-heavy', { c: .05 }], wiz1_lantern: ['lantern-raise-sky', { h: .1 }], wiz1_mob: ['blink-flicker-snap', { p: .1 }],
  // ---- job 2
  wiz2_prism: ['prism-cast-twin', { y: .1 }], wiz2_blizzard: ['staff-sky-spin-arms', { hd: -.15 }], wiz2_meteor: ['hammer-overhead-heavy-sky', { c: .05 }],
  wiz2_lightning: ['finger-sky-point-call', { hd: -.2 }], wiz2_ring: ['circle-sweep-spin-low', { c: .06 }], wiz2_chimera: ['breath-beam-push-heavy', { p: .08 }],
  wiz2_comet: ['comet-hurl-throw-high', { y: .15 }], wiz2_touch: ['beam-channel-push-light', { h: .04 }], wiz2_aegis: ['shield-palm-guard', { l: .08 }],
  wiz2_coil: ['coil-throw-curve', { r: .08 }], wiz2_prophecy: ['eyes-gaze-heaven', { hd: -.25 }], wiz2_dome: ['sun-palm-raise-sky', { h: .12 }],
  wiz2_sandals: ['heel-tap-hop-light', { j: .08 }], wiz2_dispel: ['clap-hands-snap', { h: .05 }], wiz2_ult: null, wiz2_mob: ['rainbow-glide-arms-wing', { j: .1 }],
  // ---- job 3
  wiz3_cage: ['cage-gesture-arms-high', { h: .08 }], wiz3_tomb: ['fist-freeze-clench-low', { c: .05 }], wiz3_anvil: ['anvil-hammer-overhead-heavy', { c: .08 }],
  wiz3_siphon: ['drain-pull-claw-back', { p: -.06 }], wiz3_gravity: ['palm-press-down-heavy-low', { c: .1 }], wiz3_familiar: ['summon-circle-raise-light', { h: .05 }],
  wiz3_overload: ['arms-spread-raise-wing', { h: .1 }], wiz3_lance: ['spear-thrust-light-high', { y: -.1 }], wiz3_phoenix: ['feather-plant-kneel-light', { c: .04 }],
  wiz3_gaia: ['palms-down-kneel-ground-low', { c: .12 }], wiz3_blood: ['blood-drop-kneel-flick', { h: -.04 }], wiz3_mantle: ['cloak-sweep-wing-arms', { y: .25 }],
  wiz3_spring: ['staff-strike-ground-set', { c: .06 }], wiz3_kronos: ['clock-halt-gesture-high', { h: .1 }], wiz3_ult: null, wiz3_mob: ['phase-step-through-light', { p: .05 }],
  // ---- job 4
  wiz4_brand: ['brand-press-push-heavy', { p: .06 }], wiz4_frostfall: ['staff-plant-ground-low', { c: .1 }], wiz4_column: ['pillar-raise-sky-twin', { h: .14 }],
  wiz4_maw: ['claw-gesture-pull-low', { c: .06 }], wiz4_rupture: ['tear-sweep-twin-heavy-low', { c: .1 }], wiz4_torches: ['torch-raise-spin-snap', { h: .06 }],
  wiz4_stasis: ['clock-sigil-gesture-point', { y: -.15 }], wiz4_paean: ['sing-call-heaven-light', { hd: -.2 }], wiz4_chariot: ['chariot-ride-dash-wing', { p: .08 }],
  wiz4_chronos: ['clock-hourglass-gesture-back', { p: -.05 }], wiz4_muse: ['lyre-strum-light', { y: .12 }], wiz4_breath: ['breath-kneel-low', { c: .12 }],
  wiz4_bulwark: ['wall-guard-sweep-arms', { y: .2 }], wiz4_furnace: ['sun-hands-push-twin', { h: .04 }], wiz4_ult: null, wiz4_mob: ['door-open-raise-arms', { h: .06 }],
  // ---- job 5
  wiz5_flame: ['hurl-throw-two-heavy-back', { p: .06 }], wiz5_zero: ['freeze-fist-clench-snap', { c: .04 }], wiz5_zeus: ['staff-sky-call-heaven', { hd: -.25 }],
  wiz5_rift: ['tear-split-twin-arms', { y: .1 }], wiz5_convergence: ['triad-gesture-circle-twin', { h: .06 }], wiz5_unmaking: ['unmake-beam-push-twin-heavy', { p: .1 }],
  wiz5_echo: ['whisper-gesture-light', { hd: .1 }], wiz5_judgment: ['smite-point-sky', { h: .08 }], wiz5_panacea: ['potion-cup-raise-sky', { h: .12 }],
  wiz5_flare: ['sun-burst-arms-spread-wing', { j: .04 }], wiz5_hebe: ['cup-offer-light', { y: -.1 }], wiz5_aegis: ['aegis-shield-raise-high', { h: .1 }],
  wiz5_fields: ['meadow-arms-spread-wing-light', { y: .1 }], wiz5_serpent: ['release-staff-sweep-light', { y: .15 }], wiz5_ult: null, wiz5_mob: ['ascend-rise-sky-jump', { j: .12 }],
};
// the ultimates: one language per variant (damage, support)
export const ULT_STAGING = {
  wiz2_ult: { damage: ['serpent-sweep-spin-arms-heavy', { y: .2 }], support: ['serpent-raise-wing-light', { h: .1 }] },
  wiz3_ult: { damage: ['crown-call-sky-heavy', { hd: -.2 }], support: ['staff-plant-call-heaven', { c: .06 }] },
  wiz4_ult: { damage: ['three-faces-torch-raise-high', { h: .1 }], support: ['three-faces-key-light-arms', { y: .15 }] },
  wiz5_ult: { damage: ['sky-split-tear-twin-heavy', { j: .1 }], support: ['heaven-raise-wing-arms-sky', { j: .12 }] },
};

const nudge = (keys, st, h) => keys.map((k0, i) => {
  const k = { ...k0, h: k0.h ? [...k0.h] : null, l: k0.l ? [...k0.l] : null }, w = i === 0 ? .5 : 1, u = (n) => ((h >>> (n * 4)) & 15) / 15 - .5;
  k.c = Math.max(0, Math.min(.45, k.c + (st.c || 0) * w + u(1) * .03)); k.p += (st.p || 0) * w; k.y += (st.y || 0) * w + u(0) * .1; k.r += (st.r || 0) * w; k.hd += (st.hd || 0) * w;
  if (i >= 1) { k.j += st.j || 0; k.b += st.b || 0; }
  if (k.h) k.h[1] += (st.h || 0) * w + u(2) * .04; if (k.l) k.l[1] += (st.l || 0) * w;
  return k;
});
function build(key, [lang, st]) {
  const P = buildPose(lang);
  return registerPose(key, { base: P.base, family: P.family, keys: nudge(P.keys, st, hashOf(key)) });
}
// variant of the hero's ultimate (her calling): set by the pack (index.js) so the pose and the look agree
let variantOf = () => 'damage';
export function setVariantSource(fn) { variantOf = fn; }
export const poseKey = (id) => 'wz:' + id;

export function registerWizardPoses() {
  const out = {};
  for (const [id, row] of Object.entries(STAGING)) if (row) out[id] = build(poseKey(id), row);
  for (const [id, v] of Object.entries(ULT_STAGING)) {
    const D = build(poseKey(id) + ':damage', v.damage), S = build(poseKey(id) + ':support', v.support);
    out[id] = registerPose(poseKey(id), { base: D.base, family: 'variant', keys: D.keys, // (keys: the damage form, for readers that sample it)
      apply(r, st, t, phase, { times }) { return applyPose(r, st, variantOf() === 'support' ? S : D, times, t, { THREE, style: st?.style }); } });
    out[id + ':damage'] = D; out[id + ':support'] = S;
  }
  return out;
}
