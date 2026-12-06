// v31b (Roy): "every monster in the game needs an animation of being hit, too. The trigger is the damage: if a blow or a
// skill takes more than 10% of the monster's life, the animation plays. And every monster that is struck needs a sound of
// its own." Two parts, both here:
//
// 1. THE HIT REACTION (a flinch). A blow, or one tick of a skill, that takes MORE than BIG_HIT (30%, Roy 30.10; 10% before) of the monster's
//    maximum health starts a short recoil (about .26-.4 s) shaped for its body plan (PLAN_OF / planOf): four-legged beasts
//    rear and jerk back, flyers are knocked up and back, the two-legged snap head and torso back, serpents coil, stone and
//    bronze give one stiff jolt and a puff of dust (or sparks), oozes squash, plants sway, shades are blown back, fish twist.
//    It builds on what the game already has: the monsters' own animators already turn Enemy.flinch (anim.flinch) into
//    their authored recoil of head, body and neck (bestiary.js, species/kit.js, horde.js, underfoes.js, boss.js, knights.js),
//    so a big hit drives that value higher and for longer, and an additive layer on the rig's root adds the plan's gross
//    motion on top of whatever the monster is doing. Nothing here touches its state, its wind-up, its moves or its
//    position: the game's own stagger rules (Enemy.damage) are unchanged, a boss or a noStagger kind visibly flinches and
//    is never interrupted, and a wind-up being telegraphed only flinches at half strength so it stays readable. One
//    reaction per REACT_GAP seconds, so a many-hit skill cannot make it jitter.
//    The layer is put on after the monster's update (post) and taken off again before its next update (pre), from the one
//    place every monster is updated (main.js), so it never builds up in an animator that eases from its last value.
//
// 2. THE MONSTER'S OWN HURT SOUND. Every type gets a profile (hurtProfile): a cry (VOICES, picked by its family, name and
//    body: a boar squeals, a bull bellows, a goose honks, a crab clicks, a golem grinds, a bronze one clangs) over the sound
//    of its body taking the blow (BODIES: meat, scale, feather, chitin, bone, wood, slime, ether, stone, metal, crystal),
//    pitched by its size and given its own variation (pitch, length, brightness) from its id, so no two types sound the same
//    (the profile's sig is unique). A big hit plays the strong version. It replaces sound.js's family 'hurt' voice
//    (SoundDirector.enemyHurt) while it is on; the weapon's impact (Enemy.hitSound) still plays under it as before.
//
// 3. feel62 (Roy 09.11, "combat more fun"): THE RECOIL. Every blow that lands (not only a big one) knocks the struck MODEL back a few cm
//    along the blow and tips it, for RECOIL.dur (js/combatfeel.js: light / heavy / finisher / crit, a boss or a tall body less), laid on
//    the same root layer (with the flinch when both run). Visual only: its position, AI and online sync are untouched. combatJuice
//    'low' halves it, 'off' leaves it out.
// THE SWITCH: HITREACT_IN says which games have it (the campaign, BETA ONLINE). It is the only mode check.
import { audio, addSfx } from './audio.js';
import * as AD from './audiodata.js';
import { gameMode } from './mode.js';
import { RECOIL, recoilDist, juiceK } from './combatfeel.js'; // feel62 (Roy 09.11): every blow that lands knocks the model back a little

// ---------------------------------------------------------------- the switch (the one place the mode is decided)
export const HITREACT_IN = { campaign: true, online: true };
export const hitReactOn = (mode = gameMode()) => !!HITREACT_IN[mode];

// ---------------------------------------------------------------- the rules
export const BIG_HIT = .30; // a blow (or a skill's tick) that takes MORE than this share of the max health (Roy 30.10: 30%, was 10%)
export const REACT_CHANCE = .7; // Roy 30.10: and then it flinches 70% of the time
export const REACT_GAP = .6; // seconds from one reaction's start to the next one's, at the soonest
const SND_GAP = { small: .5, big: .28 }; // a monster's own hurt cry, at the soonest, per monster
// how loud it plays (sfxPlay vol), and its level inside the sound: a small hit's cry sits well under the weapon's own impact
// (Enemy.hitSound, which still plays), a big hit's about as loud as that impact (tests/hitreact.mjs measures both against it)
export const SND_VOL = { small: .7, big: 1.15 };
const SND_LEVEL = { small: .42, big: .28 };
const WIND = new Set(['windup', 'aim', 'leapWind', 'rushWind', 'sgChargeWind', 'sgCrouch']); // telegraphs: a half-strength flinch

// ---------------------------------------------------------------- body plans
// dur: seconds; fl: how far it drives the animators' own flinch (Enemy.flinch, peak); the rest is the root layer (fn)
// fn(o, e, u, k, s): o the offsets to fill, u 0..1 through the reaction, k strength, s the body's size (m)
// o: pitch (+ leans the top back, away from the blow), roll (to the side it was pushed), yaw, lift (m), back (m, along the
//    push), sx/sy/sz (scale multipliers)
const env = (u, a = .16) => (u <= 0 || u >= 1 ? 0 : u < a ? Math.sin(Math.PI / 2 * u / a) : .5 * (1 + Math.cos(Math.PI * (u - a) / (1 - a))));
const damp = (u, n) => Math.exp(-3.2 * u) * Math.cos(u * Math.PI * n) * (1 - u); // a damped wobble, n half-swings, 0 at both ends
export const PLANS = {
  // four legs: it rears (the front comes up off the hind legs) and jerks back
  quad: { dur: .36, fl: .42, fn(o, e, u, k, s) { const v = env(u, .2) * k; o.pitch = .28 * v; o.back = .16 * s * v; o.rear = 1; } },
  // low four legs (lizards, crocodiles, turtles): a sharp jerk back with a twist of the body
  lizard: { dur: .3, fl: .45, fn(o, e, u, k, s) { const v = env(u, .14) * k; o.pitch = .14 * v; o.back = .22 * s * v; o.yaw = .3 * damp(u, 3) * k; } },
  // two legs: head and torso snap back (the animators' flinch), the body rocks back a little on its heels
  humanoid: { dur: .34, fl: .38, fn(o, e, u, k, s) { const v = env(u, .15) * k; o.pitch = .1 * v; o.back = .1 * s * v; o.roll = .06 * v; } },
  // the big ones and the bosses: a slower, heavier rock back; it never leaves its place
  giant: { dur: .4, fl: .35, fn(o, e, u, k, s) { const v = env(u, .22) * k; o.pitch = .09 * v; o.back = .05 * s * v; o.roll = .03 * v; } },
  // wings: knocked up and back, tipped back, a wobble as it catches the air again
  flyer: { dur: .38, fl: .5, fn(o, e, u, k, s) { const v = env(u, .18) * k; o.lift = .28 * s * v; o.back = .3 * s * v; o.pitch = .32 * v; o.roll = .22 * damp(u, 3) * k; } },
  // birds on foot (geese, cocks, herons): a hop back with the wings up
  fowl: { dur: .3, fl: .5, fn(o, e, u, k, s) { const v = env(u, .2) * k; o.lift = .2 * s * Math.sin(Math.PI * Math.min(1, u * 1.4)) * k; o.back = .2 * s * v; o.pitch = .3 * v; } },
  // serpents and worms: it coils (draws its length in, rears its head) and writhes
  serpent: { dur: .36, fl: .5, fn(o, e, u, k, s) { const v = env(u, .2) * k; o.sz = 1 - .24 * v; o.sx = 1 + .1 * v; o.sy = 1 + .06 * v; o.pitch = .1 * v; o.yaw = .26 * damp(u, 4) * k; o.back = .06 * s * v; } },
  // legs and shells: it hunkers (flattens) and skitters back
  bug: { dur: .28, fl: .45, fn(o, e, u, k, s) { const v = env(u, .14) * k; o.sy = 1 - .16 * v; o.sx = o.sz = 1 + .06 * v; o.back = .25 * s * v; o.pitch = .16 * v; o.roll = .08 * damp(u, 4) * k; } },
  // stone, bronze, clay: one stiff jolt, a shiver through it, no give at all (and the dust: see JOLT_FX)
  construct: { dur: .3, fl: .25, fn(o, e, u, k, s) { const j = u < .12 ? u / .12 : Math.max(0, 1 - (u - .12) / .5), sh = Math.sin(u * Math.PI * 9) * (1 - u) * k; o.back = .07 * s * j * k; o.pitch = .05 * j * k; o.roll = .045 * sh; o.yaw = .02 * sh; } },
  // oozes and jellies: squash, then a wobble back into shape
  blob: { dur: .4, fl: .4, fn(o, e, u, k, s) { const w = Math.exp(-3 * u) * Math.cos(u * Math.PI * 3.2) * (1 - u) * k; o.sy = 1 - .3 * w; o.sx = o.sz = 1 + .18 * w; o.back = .1 * s * env(u) * k; } },
  // trees, vines, flowers: it sways back from the blow and springs back past upright
  plant: { dur: .4, fl: .45, fn(o, e, u, k, s) { o.pitch = .26 * damp(u, 2.6) * k; o.roll = .05 * damp(u, 3.4) * k; } },
  // a tentacle (the Kraken's arms): a slow heavy recoil
  tentacle: { dur: .4, fl: .3, fn(o, e, u, k, s) { o.pitch = .07 * damp(u, 2) * k; o.roll = .03 * damp(u, 3) * k; } },
  // shades, wraiths, lights: blown back and up, swirling
  spirit: { dur: .38, fl: .5, fn(o, e, u, k, s) { const v = env(u, .18) * k; o.back = .36 * s * v; o.lift = .12 * s * v; o.pitch = .22 * v; o.roll = .2 * Math.sin(u * Math.PI * 2) * (1 - u) * k; o.sy = 1 + .08 * v; o.sx = o.sz = 1 - .06 * v; } },
  // fish, rays, squid: a twist away and a flick back
  fish: { dur: .3, fl: .45, fn(o, e, u, k, s) { const v = env(u, .15) * k; o.roll = .45 * damp(u, 2.4) * k; o.back = .24 * s * v; o.pitch = .12 * v; } },
};
// stone kinds puff dust where they are struck; bronze and gold kinds throw sparks too
const JOLT_FX = { stone: ['#b8b0a0', '#8a8478', '#d8d0c0'], metal: ['#ffd04a', '#fff2b0', '#8a7a5a'], crystal: ['#d8f4ff', '#9fd8ff', '#ffffff'] };

// every type in the game, by its body (the newer species fall back on their plan, T.kind, see KIND_PLAN)
export const PLAN_OF = {
  hound: 'quad', shade: 'humanoid', mimic: 'construct', wolf: 'quad', boar: 'quad', harpy: 'flyer', skeleton: 'humanoid', satyr: 'humanoid', cyclops: 'giant',
  crab: 'bug', serpent: 'serpent', scorpion: 'bug', stoneSoldier: 'construct', centaur: 'quad', lostsoul: 'spirit',
  krakenArm: 'tentacle', kampe: 'giant', thirster: 'humanoid', boneHoplite: 'humanoid', erinys: 'flyer', emberHound: 'quad', lampad: 'humanoid', sminthRat: 'quad',
  corax: 'flyer', marathonBull: 'quad', gadfly: 'flyer', maenad: 'humanoid', myrmex: 'bug', dryad: 'humanoid', arcadianBear: 'quad', ceryneianHind: 'quad',
  lycan: 'humanoid', strix: 'flyer', kallikantzaros: 'humanoid', centaurBrute: 'quad', teumessianFox: 'quad', gryphon: 'flyer', aethon: 'flyer', stoneborn: 'construct',
  gegenes: 'giant', blemmyes: 'humanoid', basilisk: 'lizard', sphinx: 'quad', boread: 'flyer', khione: 'humanoid', hydraling: 'serpent', lernaSnake: 'serpent',
  letoFrog: 'blob', empusa: 'humanoid', lamia: 'humanoid', triton: 'humanoid', scyllaPup: 'serpent', polypus: 'blob', karkinos: 'bug', telchine: 'humanoid',
  hippocamp: 'quad', seaNettle: 'blob', siren: 'flyer', cetusWhelp: 'serpent', laistrygon: 'giant', khalkotauros: 'construct', kourai: 'construct', tripod: 'construct',
  salamander: 'lizard', enceladusBrood: 'serpent', chimeraWhelp: 'quad', keres: 'flyer', vrykolakas: 'humanoid', gorgonite: 'humanoid', boneArcher: 'humanoid',
  heroWraith: 'humanoid', spiderling: 'bug', arachne: 'bug', nykteris: 'flyer', ladonWhelp: 'serpent', goldenRam: 'quad', lotusBloom: 'plant', orthrus: 'quad',
  typhonling: 'giant', stymphalian: 'flyer', minotaurKin: 'giant', kouretes: 'humanoid', amphisbaena: 'serpent', scolopendra: 'serpent', pythonling: 'serpent',
  lion: 'quad', nemean: 'quad', hamadryad: 'plant', mormo: 'humanoid', heifer: 'giant',
  giant_erymanthos: 'quad', giant_polyphemos: 'giant', giant_lykaon: 'quad', giant_talos: 'construct', giant_colossus: 'construct', giant_knight: 'quad',
  isleDrowned: 'humanoid', isleSquall: 'spirit', isleCyclops: 'giant', isleEcholing: 'spirit', isleEcho: 'humanoid',
  // species whose plan is not their body's best fit
  templeGoose: 'fowl', warRooster: 'fowl', spearHeron: 'fowl', dustWraith: 'spirit', medusaJelly: 'blob', puffer: 'blob', urchinRoller: 'blob',
};
// monsterdb.js species plans (species/kit.js) and the older bestiary classes (bestiary.js T.kind)
const KIND_PLAN = {
  beast: 'quad', saurian: 'lizard', bird: 'fowl', bug: 'bug', crust: 'bug', fish: 'fish', worm: 'serpent', folk: 'humanoid', golem: 'construct', wraith: 'spirit',
  blob: 'blob', plant: 'plant', sky: 'flyer', undead: 'humanoid', giant: 'giant', construct: 'construct', crawler: 'bug', sea: 'fish', myth: 'humanoid', spirit: 'spirit',
};
export function planOf(type, T = {}) {
  let p = PLAN_OF[type] || KIND_PLAN[T.kind];
  if (!p) p = T.mimic || T.stone || /stone|metal/.test(T.mat || '') ? 'construct' : T.flying ? 'flyer' : T.swims ? 'fish' : T.quad || T.charge ? 'quad' : (T.height || 2) > 4.2 ? 'giant' : 'humanoid';
  if (T.flying && (p === 'fowl' || p === 'bug' || p === 'quad')) p = 'flyer'; // (gulls, vultures, wasps on the wing)
  return p;
}
const isBoss = (e) => !!(e.T.boss || e.T.bossScale || e.boss || e.giant);

// ---------------------------------------------------------------- the hurt sounds
// the cries (hurt, pitched at f, weight w .2..2.4, B {big, d (length k), br (brightness k)})
const VOICES = {
  yelp: { f0: 520, f(A, t, f, w, B) { const d = .16 * B.d; A.tone(t, { w: 'triangle', fc: [[0, f * 1.25], [d * .3, f * 1.7], [d, f * .9]], a: .006, d, v: .12 * w }); A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.25], [d * .3, f * 1.7], [d, f * .9]], a: .006, d: d * .8, v: .035 * w, filt: ['bandpass', 1800 * B.br, 2] }); } },
  yowl: { f0: 330, f(A, t, f, w, B) { const d = .24 * B.d; A.nz(t, { type: 'bandpass', q: 1.8, fc: [[0, f * 3.5], [d, f * 2.4]], a: .015, d, v: .16 * w, am: [rnd(30, 42), .55] }); A.tone(t, { w: 'sawtooth', fc: [[0, f], [d * .4, f * 1.3], [d, f * .8]], a: .015, d, v: .07 * w, filt: ['lowpass', 2200 * B.br, 1.2] }); } },
  squeal: { f0: 720, f(A, t, f, w, B) { const d = .22 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * .9], [d * .35, f * 1.25], [d, f * 1.05]], a: .01, d, v: .085 * w, vib: [22, 70, .01], filt: ['bandpass', f * 2.2 * B.br, 2.5] }); A.nz(t, { type: 'bandpass', q: 3, f: Math.min(3200, f * 3), a: .01, d: d * .7, v: .05 * w }); } },
  squeak: { f0: 1250, f(A, t, f, w, B) { const d = .1 * B.d; A.tone(t, { w: 'triangle', fc: [[0, f], [d * .4, f * 1.35], [d, f * .95]], a: .004, d, v: .1 * w, vib: [30, 50, .005] }); } },
  bellow: { f0: 120, f(A, t, f, w, B) { const d = .34 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.1], [d * .3, f * 1.3], [d, f * .8]], a: .03, d, v: .13 * w, filt: ['lowpass', Math.min(1000, f * 6) * B.br, 1], vib: [5, 22, .1] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, f: Math.min(1100, f * 4), a: .03, d, v: .16 * w, am: [rnd(14, 20), .4] }); A.tone(t, { f: f / 2, a: .03, d, v: .09 * w }); } },
  bleat: { f0: 380, f(A, t, f, w, B) { const d = .26 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.1], [d, f * .92]], a: .012, d, v: .08 * w, am: [rnd(13, 17), .7], filt: ['bandpass', 1100 * B.br, 1.6] }); A.tone(t, { w: 'triangle', fc: [[0, f * 1.1], [d, f * .92]], a: .012, d, v: .05 * w, am: [rnd(13, 17), .7] }); } },
  whinny: { f0: 560, f(A, t, f, w, B) { const d = .32 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.3], [d * .25, f * 1.45], [d, f * .7]], a: .01, d, v: .07 * w, vib: [16, 120, .02], filt: ['bandpass', 1500 * B.br, 1.8] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, f: 1200, a: .01, d: d * .6, v: .06 * w }); } },
  grunt: { f0: 150, f(A, t, f, w, B) { const d = .17 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.5], [d, f * .85]], a: .008, d, v: .14 * w, filt: ['lowpass', Math.min(1300, f * 6) * B.br, 1.4], am: [rnd(16, 24), .5] }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 520, d: d * .8, v: .2 * w }); } },
  roar: { f0: 110, f(A, t, f, w, B) { const d = .32 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f], [d * .3, f * 1.2], [d, f * .78]], a: .03, d, v: .13 * w, filt: ['lowpass', Math.min(900, f * 5) * B.br, .9], vib: [5, 25, .1] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, f: Math.min(1200, f * 4), a: .03, d, v: .2 * w, am: [rnd(14, 22), .4] }); } },
  roarFire: { f0: 140, f(A, t, f, w, B) { VOICES.roar.f(A, t, f, w, B); A.crk(t + .03, .3 * B.d, 60, .12 * w, 2200); } },
  screech: { f0: 760, f(A, t, f, w, B) { const d = .17 * B.d; A.tone(t, { w: 'triangle', fc: [[0, f], [d * .3, f * 1.4], [d, f * .85]], a: .008, d, v: .11 * w, vib: [16, 60, .01], filt: ['lowpass', 3000 * B.br, .7] }); A.nz(t, { type: 'bandpass', q: 4, f: Math.min(3000, f * 2), a: .01, d: d * .6, v: .05 * w }); } },
  honk: { f0: 440, f(A, t, f, w, B) { const d = .2 * B.d; A.tone(t, { w: 'square', fc: [[0, f * 1.1], [d, f * .9]], a: .01, d, v: .06 * w, filt: ['bandpass', 900 * B.br, 3] }); A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.1], [d, f * .9]], a: .01, d, v: .04 * w, filt: ['bandpass', 2100 * B.br, 4] }); } },
  caw: { f0: 420, f(A, t, f, w, B) { const d = .18 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.2], [d, f * .85]], a: .006, d, v: .08 * w, am: [rnd(50, 70), .5], filt: ['bandpass', 1400 * B.br, 1.5] }); A.nz(t, { type: 'bandpass', q: 2, f: 1600, a: .006, d: d * .8, v: .09 * w }); } },
  buzz: { f0: 230, f(A, t, f, w, B) { const d = .2 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.4], [d, f * .8]], a: .004, d, v: .06 * w, am: [rnd(40, 55), .6], filt: ['bandpass', 1800 * B.br, 1.5] }); } },
  croak: { f0: 170, f(A, t, f, w, B) { const d = .22 * B.d; A.tone(t, { w: 'square', fc: [[0, f * 1.2], [d, f * .9]], a: .006, d, v: .07 * w, am: [rnd(24, 32), .85], filt: ['lowpass', 900 * B.br, 2] }); } },
  hiss: { f0: 300, f(A, t, f, w, B) { const d = .2 * B.d, c = clamp(f * 6, 1300, 4200) * B.br; A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.4, fc: [[0, c * .8], [d * .2, c * 1.15], [d, c]], a: .008, d, v: .22 * w }); A.nz(t, { type: 'highpass', f: 3500, a: .006, d: d * .5, v: .04 * w }); } },
  rattle: { f0: 260, f(A, t, f, w, B) { const d = .22 * B.d; A.crk(t, d, [120, 40], .26 * w, Math.min(2600, f * 7) * B.br, 'bandpass', 2); A.tone(t, { w: 'triangle', fc: [[0, f * 1.2], [d, f * .8]], a: .01, d: d * .6, v: .06 * w, filt: ['bandpass', f * 2, 2] }); } },
  moan: { f0: 190, f(A, t, f, w, B) { const d = .3 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.15], [d, f * .75]], a: .03, d, v: .07 * w, filt: ['bandpass', 650 * B.br, 3] }); A.tone(t, { w: 'sawtooth', fc: [[0, f * 1.15], [d, f * .75]], a: .03, d, v: .04 * w, filt: ['bandpass', 1000 * B.br, 4] }); A.crk(t, d * .7, 40, .08 * w, 1800); } },
  wail: { f0: 560, f(A, t, f, w, B) { const d = .3 * B.d; A.tone(t, { fc: [[0, f * 1.15], [d * .4, f * 1.35], [d, f * .85]], a: .02, d, v: .08 * w, vib: [6, 40, .05] }); A.tone(t + .02, { fc: [[0, f * 1.72], [d, f * 1.5]], a: .03, d: d * .8, v: .03 * w }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2600 * B.br], [d, 900]], a: .01, d, v: .05 * w }); } },
  shout: { f0: 165, f(A, t, f, w, B) { const d = .17 * B.d, fe = [[0, f * 1.35], [d, f * .9]]; A.tone(t, { w: 'sawtooth', fc: fe, a: .01, d, v: .1 * w, filt: ['bandpass', 720 * B.br, 2.2] }); A.tone(t, { w: 'sawtooth', fc: fe, a: .01, d, v: .05 * w, filt: ['bandpass', 1220 * B.br, 3] }); A.nz(t, { type: 'bandpass', f: 1600, q: 2, d: .05, v: .05 * w }); } },
  cry: { f0: 300, f(A, t, f, w, B) { const d = .2 * B.d, fe = [[0, f * 1.3], [d * .3, f * 1.4], [d, f * .95]]; A.tone(t, { w: 'sawtooth', fc: fe, a: .01, d, v: .08 * w, filt: ['bandpass', 880 * B.br, 2.4] }); A.tone(t, { w: 'sawtooth', fc: fe, a: .01, d, v: .045 * w, filt: ['bandpass', 1750 * B.br, 3] }); } },
  oof: { f0: 80, f(A, t, f, w, B) { const d = .3 * B.d, fe = [[0, f * 1.3], [d, f * .75]]; A.tone(t, { w: 'sawtooth', fc: fe, a: .02, d, v: .13 * w, filt: ['bandpass', 420 * B.br, 1.8] }); A.tone(t, { w: 'sawtooth', fc: fe, a: .02, d, v: .06 * w, filt: ['bandpass', 800 * B.br, 2.5] }); A.tone(t, { f: f / 2, a: .02, d, v: .12 * w }); } },
  chitter: { f0: 1100, f(A, t, f, w, B) { const d = .16 * B.d; A.crk(t, d, [200, 70], .3 * w, Math.min(3200, f * 2) * B.br, 'bandpass', 3); A.tone(t, { w: 'square', fc: [[0, f * .55], [d, f * .4]], a: .002, d: d * .5, v: .03 * w, am: [45, .9], filt: ['lowpass', 1800, 1] }); } },
  click: { f0: 900, f(A, t, f, w, B) { for (const dt of [0, .05, .09]) A.nz(t + dt * B.d, { type: 'bandpass', f: Math.min(3200, f * 2) * B.br, q: 6, d: .02, v: .3 * w }); A.tone(t, { w: 'triangle', fc: [[0, f * .6], [.08, f * .4]], d: .08, v: .05 * w }); } },
  gurgle: { f0: 180, f(A, t, f, w, B) { const d = .3 * B.d; for (let i = 0; i < 5; i++) A.tone(t + i * d / 5 + rnd(0, .02), { fc: [[0, f * rnd(1.5, 2.5) * B.br], [.05, f * rnd(3, 4.5) * B.br]], a: .002, d: .05, v: .06 * w }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 650, d, v: .22 * w }); } },
  creak: { f0: 210, f(A, t, f, w, B) { const d = .3 * B.d; A.tone(t, { w: 'sawtooth', fc: [[0, f], [d, f * .68]], a: .015, d, v: .06 * w, am: [rnd(26, 38), .9], filt: ['bandpass', f * 3 * B.br, 3] }); A.crinkle(t, d * .7, .2 * w, 1100 * B.br, 1, .01, .03); } },
  grind: { f0: 90, f(A, t, f, w, B) { const d = .3 * B.d, r = A.nz(t, { buf: 'brown', type: 'bandpass', q: 1.2, f: Math.max(140, f * 2.6) * B.br, a: .02, d, v: .42 * w }); A.wobble(r.g2, t, d, .04, .015); A.crk(t, d, [90, 30], .14 * w, 1400, 'bandpass', 1.2); } },
  clang: { f0: 420, f(A, t, f, w, B) { A.metal(t, f * 2 * B.br, [1, 1.51, 2.27, 3.05], [.5, .32, .2, .12], [.5 * B.d, .36 * B.d, .25, .16], .1 * w); A.tone(t, { w: 'triangle', fc: [[0, f], [.25, f * .97]], a: .003, d: .3 * B.d, v: .05 * w }); } },
  chime: { f0: 880, f(A, t, f, w, B) { A.metal(t, f * 1.5 * B.br, [1, 2.76, 5.4], [.5, .3, .15], [.6 * B.d, .4, .25], .08 * w); A.tone(t + .01, { f: f * 2.01, a: .003, d: .4 * B.d, v: .03 * w }); } },
};
// the body taking the blow: (A, t, w, big, k: size pitch)
const BODIES = {
  meat(A, t, w, big, k) { A.tone(t, { fc: [[0, 140 * k], [.1, 50]], a: .002, d: .12, v: .4 * w }); A.nz(t, { type: 'bandpass', f: 700 * k, q: 1.1, d: .06, v: .3 * w }); if (big) { A.tone(t, { fc: [[0, 85 * k], [.24, 34]], a: .002, d: .26, v: .5 * w }); A.nz(t, { buf: 'pink', type: 'lowpass', f: 900, d: .16, v: .35 * w }); } },
  scale(A, t, w, big, k) { BODIES.meat(A, t, w * .8, big, k); A.nz(t, { type: 'highpass', f: 2600 * k, d: .03, v: .22 * w }); },
  feather(A, t, w, big, k) { BODIES.meat(A, t, w * .6, big, k * 1.2); A.nz(t + .01, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 500], [.08, 1400], [.18, 500]], a: .02, d: big ? .2 : .12, v: .22 * w }); },
  chitin(A, t, w, big, k) { A.crk(t, .06, 240, .28 * w, 3000); A.nz(t, { type: 'bandpass', f: 1800 * k, q: 3, d: .04, v: .4 * w }); A.tone(t, { w: 'triangle', fc: [[0, 480 * k], [.06, 300]], d: .06, v: .18 * w }); if (big) { A.crk(t + .02, .14, [160, 40], .3 * w, 2200, 'bandpass', 1.5); A.tone(t, { fc: [[0, 160 * k], [.12, 60]], d: .14, v: .3 * w }); } },
  bone(A, t, w, big, k) { A.nz(t, { type: 'bandpass', f: 2200 * k, q: 4, d: .03, v: .45 * w }); A.nz(t + .012, { type: 'bandpass', f: 1300 * k, q: 5, d: .03, v: .3 * w }); A.crk(t + .01, .07, 140, .2 * w, 2600); if (big) A.crk(t + .03, .22, [120, 20], .3 * w, 1800, 'bandpass', 1.2); },
  wood(A, t, w, big, k) { A.nz(t, { type: 'bandpass', f: 620 * k, q: 4, d: .05, v: .5 * w }); A.tone(t, { fc: [[0, 230 * k], [.08, 160 * k]], d: .09, v: .22 * w }); if (big) { A.crinkle(t + .02, .25, .3 * w, 900, 1, .008, .02); A.tone(t + .03, { w: 'sawtooth', fc: [[0, 120], [.3, 80]], a: .02, d: .3, v: .05 * w, am: [30, .9], filt: ['bandpass', 400, 3] }); } },
  slime(A, t, w, big, k) { A.nz(t, { type: 'lowpass', fc: [[0, 380 * k], [.07, 1600 * k], [.2 * (big ? 1.5 : 1), 300]], a: .005, d: big ? .3 : .18, v: .4 * w }); A.tone(t + .02, { fc: [[0, 260 * k], [.06, 520 * k]], d: .06, v: .1 * w }); },
  ether(A, t, w, big, k) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3000 * k], [.18, 520]], a: .004, d: big ? .3 : .16, v: .32 * w }); A.tone(t, { f: 900 * k, a: .003, d: big ? .4 : .22, v: .05 * w, vib: [9, 40, .02] }); },
  stone(A, t, w, big, k) { A.nz(t, { type: 'lowpass', f: 520 * k, d: .1, v: .5 * w }); A.tone(t, { fc: [[0, 120 * k], [.1, 58]], d: .12, v: .38 * w }); A.crk(t + .004, .14, [180, 30], .3 * w, 1900, 'bandpass', .9); if (big) { const r = A.nz(t, { buf: 'brown', type: 'lowpass', f: 380, d: .4, v: .5 * w }); A.wobble(r.g2, t, .4, .04, .02); A.crk(t + .05, .4, [90, 10], .3 * w, 1500, 'bandpass', 1); } },
  metal(A, t, w, big, k) { A.metal(t, 820 * k, [1, 1.52, 2.31, 3.1], [.5, .3, .2, .12], big ? [.7, .5, .32, .2] : [.35, .25, .16, .1], .14 * w); A.nz(t, { type: 'highpass', f: 2400, d: .03, v: .25 * w }); if (big) A.tone(t, { fc: [[0, 160 * k], [.3, 70]], d: .32, v: .35 * w }); },
  crystal(A, t, w, big, k) { A.metal(t, 2100 * k, [1, 2.3, 3.9], [.5, .3, .2], big ? [.6, .4, .25] : [.3, .2, .12], .1 * w); A.crk(t, big ? .25 : .08, 160, .25 * w, 4200); if (big) BODIES.stone(A, t, w * .6, false, k); },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// the cry of a type, where its family's default does not fit it
const VOICE_OF = {
  // undead with flesh on (they moan), the bare ones rattle (the family default)
  thirster: 'moan', vrykolakas: 'moan', isleDrowned: 'moan', eurynomos: 'moan', heroWraith: 'wail', mormo: 'cry',
  // women (and the female monsters of the myths)
  maenad: 'cry', lampad: 'cry', dryad: 'cry', khione: 'cry', empusa: 'cry', lamia: 'cry', gorgonite: 'cry', arachne: 'cry', sandSeer: 'cry', erinys: 'cry', kampe: 'roar',
  siren: 'cry', harpy: 'screech', isleEcho: 'wail',
  // beasts the name rules would miss
  arcadianBear: 'roar', nemean: 'roar', lion: 'roar', sphinx: 'yowl', chimeraWhelp: 'roarFire', emberHound: 'roarFire', orthrus: 'yelp', cerberusWhelp: 'yelp',
  hippocamp: 'whinny', centaur: 'shout', centaurBrute: 'shout', giant_knight: 'whinny', marathonBull: 'bellow', heifer: 'bellow', khalkotauros: 'bellow',
  letoFrog: 'croak', batrachian: 'croak', basilisk: 'hiss', salamander: 'hiss', templeGoose: 'honk', plunderGull: 'honk', spearHeron: 'honk', warRooster: 'screech',
  corax: 'caw', boneVulture: 'caw', boneBreaker: 'caw', nykteris: 'squeak', strix: 'screech', gryphon: 'screech', aethon: 'screech', stymphalian: 'clang',
  badger: 'squeal', polecat: 'squeak', marmot: 'squeak', grassHare: 'squeak', fieldMole: 'squeak', sminthRat: 'squeak',
  gadfly: 'buzz', aristaeusWasp: 'buzz', marshGnat: 'buzz', locust: 'buzz', seaNettle: 'gurgle', medusaJelly: 'gurgle', polypus: 'gurgle',
  crystalGolem: 'chime', tragicMask: 'wail', hollowHoplite: 'clang', kourai: 'clang', tripod: 'clang', bronzeAutomaton: 'clang', giant_talos: 'clang',
  lernaSnake: 'hiss', giant_lykaon: 'yelp', lotusBloom: 'creak', toadstool: 'creak', sporeling: 'creak', strawWatch: 'creak', isleSquall: 'wail', krakenArm: 'gurgle',
  cyclops: 'oof', laistrygon: 'oof', gegenes: 'oof', giant_polyphemos: 'oof', isleCyclops: 'oof', typhonling: 'roar', minotaurKin: 'bellow',
};
// the family's cry, then the name rules for the hoofed and the birds
const FAM_VOICE = { canine: 'yelp', feline: 'yowl', bear: 'roar', rodent: 'squeak', avian: 'screech', undead: 'rattle', spirit: 'wail', humanoid: 'shout', giant: 'oof',
  serpent: 'hiss', insect: 'chitter', shell: 'click', stone: 'grind', marine: 'gurgle', plant: 'creak', fire: 'roarFire', slime: 'gurgle', beast: 'grunt' };
function voiceOf(type, T, fam, plan) {
  if (VOICE_OF[type]) return VOICE_OF[type];
  const nm = (type + ' ' + (T.name?.en || '')).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  if (plan === 'construct') return /metal/.test(T.mat || '') ? 'clang' : /crystal|glass/.test(nm) ? 'chime' : 'grind';
  if (fam === 'beast') {
    if (/boar|hog|pig|erymanth/.test(nm)) return 'squeal';
    if (/bull|aurochs|tauros|\box\b|minotaur|heifer/.test(nm)) return 'bellow';
    if (/goat|\bram\b|billy|sheep|stag|hind|deer/.test(nm)) return 'bleat';
    if (/mare|horse|mule|hippocamp/.test(nm)) return 'whinny';
  }
  if (fam === 'insect' && T.flying) return 'buzz';
  return FAM_VOICE[fam] || 'grunt';
}
// what its body sounds like struck: its material, else its plan and family
const BODY_OF = { strawWatch: 'wood', sporeling: 'wood', isleEcho: 'ether', krakenArm: 'slime', lavaSpawn: 'stone' };
function bodyOf(type, T, fam, plan, voice) {
  if (BODY_OF[type]) return BODY_OF[type];
  const m = T.mat || ({ skeleton: 'bone', stoneSoldier: 'stone', crab: 'shell', scorpion: 'shell', shade: 'spirit', lostsoul: 'spirit' })[type];
  if (voice === 'chime') return 'crystal';
  if (m === 'stone' || m === 'metal' || m === 'bone' || m === 'wood') return m;
  if (m === 'shell') return 'chitin';
  if (m === 'spirit') return 'ether';
  if (plan === 'construct') return voice === 'clang' ? 'metal' : 'stone';
  if (plan === 'blob') return 'slime';
  if (plan === 'spirit') return 'ether';
  if (plan === 'plant') return 'wood';
  if (plan === 'bug') return 'chitin';
  if (fam === 'undead' && voice === 'rattle') return 'bone';
  if (plan === 'flyer' || plan === 'fowl') return fam === 'insect' ? 'chitin' : 'feather';
  if (plan === 'serpent' || plan === 'lizard' || plan === 'fish') return 'scale';
  return 'meat';
}
// a type's whole hurt profile, made once (sig: the numbers it is played with; no two types share one)
const PROFILES = new Map(), SIGS = new Map();
export function hurtProfile(type, T = {}) {
  let P = PROFILES.get(type); if (P) return P;
  const MA = AD.monsterAudio(type, T), plan = planOf(type, T), voice = voiceOf(type, T, MA.fam, plan), body = bodyOf(type, T, MA.fam, plan, voice);
  const Z = AD.MONSTER_SIZES[MA.size] || AD.MONSTER_SIZES.medium, h = hash(String(type));
  const pk = .86 + (h % 997) / 997 * .32, dk = .85 + ((h >>> 10) % 991) / 991 * .3, br = .8 + ((h >>> 20) % 983) / 983 * .45;
  let f0 = VOICES[voice].f0 * Z.k * pk, sig;
  for (let i = 0; ; i++) { sig = `${voice}/${body}/${Math.round(f0)}Hz/${dk.toFixed(2)}`; if (!SIGS.has(sig) || SIGS.get(sig) === type) break; f0 *= 1.04; } // (a clash: the next step up)
  SIGS.set(sig, type);
  P = { id: 'hurt.' + type, type, fam: MA.fam, size: MA.size, plan, voice, body, f0, dk, br, w: Z.w * (MA.heavy ? 1.1 : 1), bk: Math.sqrt(Z.k), reach: MA.reach, sig };
  PROFILES.set(type, P);
  return P;
}
// the sound itself: o {p: a profile (or its parts), big}
addSfx('mon_hurt', { rv: .2, gap: .015, grp: 'mhurt', f(A, t, o) {
  const P = o.p || {}, big = !!o.big, w = Math.pow(clamp(P.w || 1, .2, 2.4), .55) * SND_LEVEL[big ? 'big' : 'small'];
  const V = VOICES[P.voice] || VOICES.grunt, B = { big, d: (P.dk || 1) * (big ? 1.45 : 1), br: P.br || 1 };
  (BODIES[P.body] || BODIES.meat)(A, t, w * (big ? 1.25 : .8), big, P.bk || 1);
  if (!o.noVoice) V.f(A, t + (big ? .015 : .01), clamp((P.f0 || 200) * (big ? 1.06 : 1), 30, 3000), w * (big ? 1.35 : 1), B);
} });

// ---------------------------------------------------------------- the director (g.hitReact)
export class HitReact {
  constructor(g, mode = gameMode()) {
    this.g = g; this.mode = mode; this.on = hitReactOn(mode);
    this.stats = { hits: 0, big: 0, reacts: 0, held: 0, sounds: 0, ms: 0, frames: 0 };
    this.log = []; // the last few decisions (tests): {type, frac, big, react, snd}
    this.freeze = null; // tests only (the contact sheet): hold every reaction at this point (0..1)
  }
  profile(e) { return hurtProfile(e.type, e.T || {}); }
  // from Enemy.damage, after the blow has been taken (amount: what it actually lost)
  hit(e, amount, from, o = {}, knockBlow = false) {
    if (!this.on || !e || e.dead || !(amount > 0) || o.dot || !(e.hp > 0)) return null; // (a killing blow: its death is its reaction)
    const g = this.g, now = g.time || 0, frac = amount / Math.max(1, e.maxHp || 1), big = frac > BIG_HIT;
    const H = e._hr || (e._hr = { t: 0, dur: 0, on: false, at: -9, snd: -9, n: 0, s: null });
    this.stats.hits++; if (big) this.stats.big++;
    let react = false;
    if (big) {
      if (now - H.at >= REACT_GAP && Math.random() < REACT_CHANCE) {
        react = true; H.at = now; H.n++; this.stats.reacts++;
        const plan = planOf(e.type, e.T), Pl = PLANS[plan];
        H.plan = plan; H.dur = Pl.dur; H.t = 0; H.on = true;
        // its strength: more for a bigger share of its life; a boss, a giant and a heavy body less; a wind-up being telegraphed half
        H.k = clamp(.8 + (frac - BIG_HIT) * 1.6, .8, 1.15) * (isBoss(e) ? .6 : e.T.heavy ? .8 : 1);
        H.ha = from ? Math.atan2(e.pos.x - from.x, e.pos.z - from.z) : e.facing + Math.PI; // the push: from the blow's side
        if (plan === 'construct') this.jolt(e);
      } else this.stats.held++;
    }
    // feel62 (combatfeel.js RECOIL): every blow that lands, big or not, knocks its MODEL back a few cm and tips it for a fifth of a
    // second (the root layer below; its position, AI and online sync are untouched); a boss or a giant barely, a tall body less
    { const jk = juiceK(); if (jk > 0) { const ht = (e.T?.height || 2) * (e.elite ? 1.25 : 1), size = Math.min(1, RECOIL.sizeRef / Math.max(.4, ht));
      const d = recoilDist(o) * jk * (isBoss(e) || e.T?.heavy || e.giant ? RECOIL.bossK : 1) * (ht > RECOIL.sizeRef ? size : 1);
      H.rc = d; H.rcT = 0; H.rcA = from ? Math.atan2(e.pos.x - from.x, e.pos.z - from.z) : e.facing + Math.PI; } }
    this.sound(e, big || react || knockBlow, H, now, react || knockBlow);
    this.log.push({ type: e.type, frac: +frac.toFixed(4), big, react, n: H.n }); if (this.log.length > 40) this.log.shift();
    return react;
  }
  // Roy 06.12 (CAMPAIGN ONLY, camphit.js): start the body plan's reaction (the one a big hit starts above) whatever the blow's share,
  // and the monster's knock cry; under the same REACT_GAP. Only the campaign's camphit.js calls it: BETA ONLINE never does.
  react(e, from) {
    if (!this.on || !e || e.dead || !(e.hp > 0) || !e.T) return false;
    const now = this.g.time || 0, H = e._hr || (e._hr = { t: 0, dur: 0, on: false, at: -9, snd: -9, n: 0, s: null });
    if (now - H.at < REACT_GAP) return false;
    const plan = planOf(e.type, e.T), Pl = PLANS[plan];
    H.at = now; H.n++; this.stats.reacts++; H.plan = plan; H.dur = Pl.dur; H.t = 0; H.on = true;
    H.k = .8 * (isBoss(e) ? .6 : e.T.heavy ? .8 : 1);
    H.ha = from ? Math.atan2(e.pos.x - from.x, e.pos.z - from.z) : e.facing + Math.PI;
    if (plan === 'construct') this.jolt(e);
    this.sound(e, true, H, now, true);
    return true;
  }
  // Roy 06.11 (deathvoice.js, the MapleStory set): its family's 'hit' cry, or 'knock' when the blow sends it back (a heavy /
  // knocking blow, or a big hit's flinch); the old per-type cry (mon_hurt) stays only where sound.js is missing or the foe
  // has its own set (_noVoice: the Kraken's arms keep their body sound)
  sound(e, big, H, now, knock = big) {
    const gap = big ? SND_GAP.big : SND_GAP.small;
    if (now - H.snd < gap && !(big && !H.sndBig)) return; // (a big hit always gets through a small one's wait)
    H.snd = now; H.sndBig = big; this.stats.sounds++;
    const P = this.profile(e); this.lastSound = { id: P.id, sig: P.sig, big, type: e.type };
    try {
      if (this.g.sound?.monHit && !e._noVoice) { this.g.sound.monHit(e, knock); this.lastSound.dv = knock ? 'knock' : 'hit'; }
      else audio.sfxPlay('mon_hurt', { p: P, big, noVoice: !!e._noVoice, pos: e.pos, max: P.reach * (big ? 1.2 : 1), vol: SND_VOL[big ? 'big' : 'small'] });
    } catch (err) { /* a sound must never break the game */ }
  }
  // stone, bronze, crystal: a puff where it was struck
  jolt(e) {
    const g = this.g; if (!g.fx?.spawn) return;
    const P = this.profile(e), C = JOLT_FX[P.body] || JOLT_FX.stone, hy = e.T.hy ?? (e.T.height || 2) * .55;
    if (g.hitFx?.dust) return void g.hitFx.dust(e, C, P.body === 'metal'); // v31b (Roy 27.10, hitfx.js): soft dust at the contact point, no cubes
    const p = { x: e.pos.x, y: e.pos.y + hy, z: e.pos.z };
    g.fx.spawn(p, 10, { colors: C, speed: 2.2, up: .6, life: .55, gravity: -.6, size: .16, spread: Math.min(1.4, (e.radius || .5) * 1.4) });
    if (P.body === 'metal') g.fx.spawn(p, 5, { colors: ['#ffffff', '#ffe08a'], speed: 5, life: .25, gravity: 9, size: .07 });
  }
  // the loop (main.js): pre() before the monsters update, post() after
  pre(list) {
    for (const e of list) {
      const H = e._hr; if (!H) continue;
      if (H.s) this.restore(e, H); // (even when switched off this frame: nothing is left on a rig)
      if (!this.on) { H.on = false; continue; }
      if (H.on && !e.dead) { // the animators' own flinch, driven up for the length of the reaction
        const Pl = PLANS[H.plan], u = this.freeze ?? H.t / H.dur, F = Pl.fl * H.k * env(u, .15) * this.windK(e);
        if (typeof e.flinch === 'number' && e.flinch < F) e.flinch = F;
        if (e.st && typeof e.st.flinch === 'number' && e.st.flinch < F * .6) e.st.flinch = F * .6; // (Kampe, Echo: their own state)
      }
    }
  }
  post(list, dt) {
    if (!this.on) return;
    const t0 = performance.now(); let n = 0;
    for (const e of list) {
      const H = e._hr; if (!H || !(H.on || H.rc > 0)) continue;
      if (e.dead || !e.rig?.root) { H.on = false; H.rc = 0; H.s = null; continue; }
      let u = -1;
      if (H.on) { if (this.freeze == null) H.t += dt; u = this.freeze ?? H.t / H.dur; if (u >= 1) { H.on = false; u = -1; } }
      let rc = 0; // feel62: the recoil, laid on with (or without) the big hit's reaction
      if (H.rc > 0) { H.rcT += dt; const v = H.rcT / RECOIL.dur; if (v >= 1) H.rc = 0; else rc = H.rc * (v < RECOIL.rise ? Math.sin(Math.PI * .5 * v / RECOIL.rise) : .5 + .5 * Math.cos(Math.PI * (v - RECOIL.rise) / (1 - RECOIL.rise))); }
      if (u < 0 && !(rc > 0)) continue;
      this.apply(e, H, u, rc); n++;
    }
    this.stats.ms += performance.now() - t0; this.stats.frames++;
    return n;
  }
  windK(e) { return WIND.has(e.state) || e.feat?.ph === 'wind' || e.mabS?.ph === 'wind' || (e.act && e.act.ph === 'wind') ? .5 : 1; }
  // the layer: the plan's offsets, in its own frame, on the root (taken off by restore before the next update)
  apply(e, H, u, rc = 0) {
    const r = e.rig.root, o = (this._o ||= {});
    o.pitch = o.roll = o.yaw = o.lift = o.back = 0; o.sx = o.sy = o.sz = 1; o.rear = 0;
    if (u >= 0) { const s = clamp((e.T.height || 2) * (e.elite ? 1.25 : 1), .4, 12) * .5; PLANS[H.plan].fn(o, e, u, H.k * this.windK(e), s); }
    else H.ha = H.rcA; // (the recoil alone: pushed from its own blow's side)
    if (rc > 0) { o.back += rc; o.pitch += rc * RECOIL.tilt; } // feel62: the recoil (H.rc m at its most)
    H.s = [r.position.x, r.position.y, r.position.z, r.rotation.x, r.rotation.y, r.rotation.z, r.scale.x, r.scale.y, r.scale.z, r.rotation.order];
    // the push in its own frame: px to its side, pz along its facing (-1: pushed straight back, a blow from in front)
    const rel = H.ha - r.rotation.y, px = Math.sin(rel), pz = Math.cos(rel);
    const back = pz <= 0 ? 1 : .55; // (a blow from behind tips it forward, less far)
    r.rotation.order = 'YXZ'; // pitch and roll about its own axes, after its facing
    r.rotation.x += o.pitch * pz * back; r.rotation.z += -o.roll * (px >= 0 ? 1 : -1) - o.pitch * px * .6; r.rotation.y += o.yaw;
    if (o.rear) r.position.y += Math.abs(Math.sin(o.pitch)) * (e.radius || .5) * .7; // it rears on its hind legs: the hind feet stay down
    r.position.x += Math.sin(H.ha) * o.back; r.position.z += Math.cos(H.ha) * o.back; r.position.y += o.lift;
    if (o.sx !== 1 || o.sy !== 1 || o.sz !== 1) r.scale.set(r.scale.x * o.sx, r.scale.y * o.sy, r.scale.z * o.sz);
    const m = Math.abs(r.rotation.x - H.s[3]) + Math.abs(r.rotation.z - H.s[5]) + Math.abs(o.yaw) + Math.abs(o.lift) + Math.abs(o.back) + Math.abs(o.sx - 1) + Math.abs(o.sy - 1) + Math.abs(o.sz - 1);
    if (m > (H.peak || 0)) H.peak = m; // (tests: how far it moved at its most)
  }
  restore(e, H) {
    const r = e.rig?.root, S = H.s; H.s = null; if (!r) return;
    r.position.set(S[0], S[1], S[2]); r.rotation.set(S[3], S[4], S[5], S[9]); r.scale.set(S[6], S[7], S[8]);
  }
}
export function installHitReact(g) { const H = new HitReact(g); g.hitReact = H; return H; }
