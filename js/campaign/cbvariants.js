// Roy 03.12 (CAMPAIGN ONLY, campdiff.js): the campaign bosses' tier variants. Overlays on the data-driven boss engine
// (cboss.js): the shared boss definitions (DEFS) are never changed; a boss spawned on DEMIGOD or TITAN reads its own copy of the
// attack table and phase lists with the tier's extra attacks added (applyVariants). HERO and MORTAL read the definitions as they are.
//   adv  DEMIGOD and TITAN: from the second phase on, one extra attack in the boss's own mood (a delayed follow-up, a second strike,
//        a tighter combination of what it already taught)
//   ext  TITAN only: from the last phase on, one more, layered on what the fight taught
// Rules every attack here keeps (spec 4.1): its own telegraph for each stage (the same shapes the core attacks use: lane, sector,
// circle, ring, or b.zone's delayed blast), a different cue sound, a wind-up of at least 0.85 s per stage (the tier's attack rate
// never takes a tell under WIND_FLOOR, campdiff.js windFor), a recovery, and always a safe place: a ring leaves its centre and
// its outside, a fan leaves a gap, blasts around her leave their middle, a second stage never starts on top of where the first
// one's safe place is the only place left. No random numbers beyond the boss's own seeded stream (b.rnd), no extra effects.
// Caps: at most 6 blasts in one attack, each one removed by cboss.js updateZones when it has gone off or the boss yields / dies.
import { angTo } from '../entities.js';

const TAU = Math.PI * 2;
const to = (b) => angTo(b.pos, b.g.player.pos);
// a blast's centre kept inside the boss's arena
function inside(b, x, z) { const c = b.center; if (!c || !c.r) return { x, z }; const d = Math.hypot(x - c.x, z - c.z); return d > c.r ? { x: c.x + (x - c.x) / d * c.r, z: c.z + (z - c.z) / d * c.r } : { x, z }; }
const blast = (b, x, z, r, delay, mul, color, sfx) => { const q = inside(b, x, z); b.zone({ x: q.x, z: q.z, r, delay, mul, color, sfx }); };
// n blasts on a ring of radius rr round (cx, cz), the middle left free (rr - r is well over her body)
function ringOf(b, cx, cz, n, rr, r, delay, stagger, mul, color, sfx, a0 = 0) {
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; blast(b, cx + Math.sin(a) * rr, cz + Math.cos(a) * rr, r, delay + i * stagger, mul, color, sfx); }
}
// two blasts either side of her, the way through between them
function pincer(b, a, d, r, delay, mul, color, sfx) {
  const p = b.g.player.pos, cx = Math.cos(a), cz = -Math.sin(a);
  for (const s of [-1, 1]) blast(b, p.x + cx * d * s, p.z + cz * d * s, r, delay, mul, color, sfx);
}
const lane = (a, len = 15, w = 2.4, track) => (track ? { t: 'lane', len, w, track } : { t: 'lane', len, w, a });
const fan = (a, offs, len = 15, w = 2.2) => offs.map((o) => ({ t: 'lane', a: a + o, len, w }));
const then = (id) => (b) => { if (!b.yielded) b.begin(id); };

// id -> { adv: { id, atk: { <attack id>: def } }, ext: { ... } }
export const VARIANTS = {
  // ch5 the Bronze Hound: a follow-up pounce lands where she ran to; then two flanking lanes and the lane between them
  c5_hound: {
    adv: { id: 'v_echoPounce', atk: {
      v_echoPounce: { wind: 1.4, rec: .2, cd: 10, min: 3, shapes: [{ t: 'circle', r: 3.3, at: 'player', track: .6 }], mul: 1, sfxWind: 'pounce', sfxHit: 'quake_slam', end: then('v_echoPounce2') },
      v_echoPounce2: { wind: .95, rec: 2, shapes: [{ t: 'circle', r: 3, at: 'player', track: .8 }], mul: 1.05, vuln: 1.6, sfxWind: 'glyph', sfxHit: 'charge_slam' } } },
    ext: { id: 'v_twinLane', atk: {
      v_twinLane: { wind: 1.6, rec: .25, cd: 12, min: 4, noFace: true, shapes: (b) => fan(to(b), [-.8, .8], 16, 2.6), mul: 1.1, sfxWind: 'stone_grind', sfxHit: 'charge_slam', end: then('v_twinLane2') },
      v_twinLane2: { wind: 1.1, rec: 2.2, shapes: [lane(0, 16, 2.8, .6)], mul: 1.15, vuln: 1.8, sfxWind: 'glyph', sfxHit: 'charge_slam' } } },
  },
  // ch6 the Tide Warden: two rings in turn, then a ring of anchors round her where she stands
  c6_warden: {
    adv: { id: 'v_riptide', atk: {
      v_riptide: { wind: 1.6, rec: .3, cd: 11, noFace: true, shapes: [{ t: 'ring', r0: 2.6, r1: 6, at: 'self' }], mul: .95, sfxWind: 'bell', sfxHit: 'splash', end: then('v_riptide2') },
      v_riptide2: { wind: 1.2, rec: 2, noFace: true, shapes: [{ t: 'ring', r0: 6, r1: 10.5, at: 'self' }], mul: .95, sfxWind: 'kraken_sink', sfxHit: 'splash' } } },
    ext: { id: 'v_anchorRing', atk: {
      v_anchorRing: { wind: .9, rec: 2.8, cd: 14, noHit: true, shake: 0, shapes: () => [], sfxWind: 'stone_grind',
        strike(b) { const p = b.g.player.pos; ringOf(b, p.x, p.z, 6, 4.4, 2.2, 1.5, .12, .9, '#9fe8e0', 'charge_slam'); b.say('Stand in the middle', 'miss'); } } } },
  },
  // ch7 Medusa's Mirror: the beams turn a sixth and fire again; then the seal and the folding room one after the other
  c7_oracle: {
    adv: { id: 'v_echoBeam', atk: {
      v_echoBeam: { wind: 1.7, rec: .3, cd: 11, noFace: true, sfxWind: 'boss_hiss', sfxHit: 'lightning', mul: 1,
        shapes: (b) => { const a = to(b); b._va = a; return fan(a, [0, 2.094, -2.094], 17, 2.4); }, end: then('v_echoBeam2') },
      v_echoBeam2: { wind: 1.3, rec: 2, noFace: true, sfxWind: 'glyph', sfxHit: 'lightning', mul: 1, shapes: (b) => fan((b._va || 0) + 1.047, [0, 2.094, -2.094], 17, 2.4) } } },
    ext: { id: 'v_witness', atk: {
      v_witness: { wind: 1.5, rec: .3, cd: 14, noFace: true, shapes: [{ t: 'circle', r: 3.4, at: 'player', track: .72 }], mul: .95, sfxWind: 'thread', end: then('v_witness2') },
      v_witness2: { wind: 1.7, rec: 3, noFace: true, mul: 1.1, sfxWind: 'bell', sfxHit: 'quake_slam', shapes: [{ t: 'ring', r0: 4.6, r1: 16.5, at: 'self' }], vuln: 1.4 } } },
  },
  // ch8 Asterion: the rush ends in a hoofquake; then alternating cross lanes (the diagonals are the way out)
  c8_asterion: {
    adv: { id: 'v_gorequake', atk: {
      v_gorequake: { wind: 1.5, rec: .3, cd: 11, min: 4, max: 40, shapes: [{ t: 'lane', len: 16, w: 2.8, track: .55 }], mul: 1.2, dash: true, dashSpeed: 27, sfxWind: 'heavy_step', sfxHit: 'charge_slam', end: then('v_gorequake2') },
      v_gorequake2: { wind: 1.1, rec: 1.8, noFace: true, shapes: [{ t: 'ring', r0: 2.7, r1: 8.6, at: 'self' }], mul: 1, sfxWind: 'stone_grind', sfxHit: 'quake_slam' } } },
    ext: { id: 'v_crossways', atk: {
      v_crossways: { wind: 1.5, rec: .3, cd: 14, noFace: true, shapes: (b) => { const a = to(b); b._va = a; return fan(a, [0, Math.PI / 2, Math.PI, -Math.PI / 2], 15, 3); }, mul: 1.05, sfxWind: 'stone_grind', sfxHit: 'quake_slam', end: then('v_crossways2') },
      v_crossways2: { wind: 1.2, rec: 2.4, noFace: true, mul: 1.05, sfxWind: 'door_bars', sfxHit: 'quake_slam', shapes: (b) => fan((b._va || 0) + Math.PI / 4, [0, Math.PI / 2, Math.PI, -Math.PI / 2], 15, 3), vuln: 1.6 } } },
  },
  // ch9 Charon: the oar's back-swing; a ring of cargo blasts round her
  c9_charon: {
    adv: { id: 'v_backOar', atk: {
      v_backOar: { wind: 1.3, rec: .3, cd: 9, max: 7.5, shapes: [{ t: 'sector', r: 6.2, half: 1.2, track: .5 }], mul: 1, sfxWind: 'whistle', sfxHit: 'heavy_swing', end: then('v_backOar2') },
      v_backOar2: { wind: .95, rec: 1.8, noFace: true, shapes: [{ t: 'sector', r: 5.6, half: 1.3, back: true }], mul: 1, sfxWind: 'bell', sfxHit: 'heavy_swing' } } },
    ext: { id: 'v_cargoRing', atk: {
      v_cargoRing: { wind: .9, rec: 2.8, cd: 14, noHit: true, shake: 0, shapes: () => [], sfxWind: 'fate_bind',
        strike(b) { const p = b.g.player.pos; ringOf(b, p.x, p.z, 5, 4.6, 2.4, 1.5, .14, .9, '#8fd8e8', 'wave_crash', b.rnd() * TAU); } } } },
  },
  // ch10 Cerberus: two heads strike together (a sector and a breath, the way out is behind); then three heads, three gaps
  c10_cerberus: {
    adv: { id: 'v_twoHeads', atk: {
      v_twoHeads: { wind: 1.8, rec: 2.2, cd: 10, max: 14, noFace: true, mul: 1, sfxWind: 'rumble', sfxHit: 'fire_boom', fx: ['#ffffff', '#ff8a4a', '#8a2a1a'],
        shapes: (b) => [{ t: 'sector', r: 8.5, half: .8, a: b.facing + .85 }, { t: 'lane', len: 15, w: 3.6, a: b.facing - .75 }] } } },
    ext: { id: 'v_threeHeads', atk: {
      v_threeHeads: { wind: 2.1, rec: 2.4, cd: 14, noFace: true, mul: 1.05, vuln: 2.6, sfxWind: 'boss_roar', sfxHit: 'fire_boom', fx: ['#ffffff', '#ff8a4a', '#8a2a1a'],
        shapes: (b) => [0, 2.094, -2.094].map((o) => ({ t: 'sector', r: 9, half: .6, a: b.facing + .3 + o })) } } },
  },
  // ch11 the Erinyes: cross-examination (a lash, then the rake); the chorus (flank blasts, then where she stood)
  c11_erinyes: {
    adv: { id: 'v_crossExam', atk: {
      v_crossExam: { wind: 1.3, rec: .3, cd: 9, min: 3, shapes: [lane(0, 15, 2.6, .6)], mul: 1, sfxWind: 'whistle', sfxHit: 'tail_strike', end: then('v_crossExam2') },
      v_crossExam2: { wind: .95, rec: 1.8, shapes: [{ t: 'sector', r: 5.4, half: 1.15, track: .5 }], mul: .95, sfxWind: 'bell', sfxHit: 'tail_strike' } } },
    ext: { id: 'v_chorus', atk: {
      v_chorus: { wind: .9, rec: 2.8, cd: 14, noHit: true, shake: 0, shapes: () => [], sfxWind: 'fate_bind',
        strike(b) { const p = b.g.player.pos, a = to(b); pincer(b, a, 3.4, 2.4, 1.4, .95, '#ff5a6a', 'thunder_bolt'); blast(b, p.x, p.z, 2.6, 2.4, 1, '#ff5a6a', 'thunder_bolt'); } } } },
  },
  // ch12 Hades: an echo from the other realm (blasts where the bident ended and where she stood); the realm shift (front and back, then the ring)
  c12_hades: {
    adv: { id: 'v_otherRealm', atk: {
      v_otherRealm: { wind: 1.4, rec: 2.4, cd: 11, min: 3, shapes: [lane(0, 15, 2.3, .6)], mul: 1.15, sfxWind: 'glyph', fx: ['#ffffff', '#b07aff', '#6aa8ff'],
        strike(b, A) { const Q = A.shapes[0], p = b.g.player.pos; blast(b, Q.x + Math.sin(Q.a) * 12, Q.z + Math.cos(Q.a) * 12, 3.2, 1.7, .9, '#b07aff', 'glyph'); blast(b, p.x, p.z, 3, 2.1, .9, '#6aa8ff', 'glyph'); } } } },
    ext: { id: 'v_realmShift', atk: {
      v_realmShift: { wind: 1.9, rec: .3, cd: 15, noFace: true, mul: 1.1, sfxWind: 'stone_grind', sfxHit: 'boss_roar', fx: ['#ffffff', '#b07aff', '#6aa8ff'],
        shapes: (b) => { const a = to(b); return [{ t: 'sector', r: 13, half: .95, a }, { t: 'sector', r: 13, half: .95, a: a + Math.PI }]; }, end: then('v_realmShift2') },
      v_realmShift2: { wind: 1.3, rec: 2.6, noFace: true, mul: 1.1, sfxWind: 'glyph', sfxHit: 'magic', fx: ['#ffffff', '#6aa8ff', '#3a4a8a'], shapes: [{ t: 'ring', r0: 3.2, r1: 12, at: 'self' }], vuln: 1.8 } } },
  },
  // ch13 Deucalion: a five-lane spear fan with a gap each side of the middle; the hole and the wall
  c13_deucalion: {
    adv: { id: 'v_wideFan', atk: {
      v_wideFan: { wind: 1.5, rec: 2.2, cd: 10, noFace: true, mul: 1, vuln: 1.2, sfxWind: 'splash', fx: ['#ffffff', '#2a8a8a', '#2a6a6a'], shapes: (b) => fan(to(b), [-1.05, -.52, .52, 1.05], 16, 2.2) } } },
    ext: { id: 'v_holeWall', atk: {
      v_holeWall: { wind: 1.5, rec: .3, cd: 14, noFace: true, shapes: [{ t: 'ring', r0: 3, r1: 7.5, at: 'self' }], mul: 1.05, sfxWind: 'rumble', sfxHit: 'splash', end: then('v_holeWall2') },
      v_holeWall2: { wind: 1.1, rec: 2.4, noFace: true, shapes: [{ t: 'circle', r: 3.4, at: 'self' }], mul: 1.1, vuln: 1.8, sfxWind: 'magic', sfxHit: 'quake_slam' } } },
  },
  // ch14 the Bronze Sentinel: a guard response (a sweep, then a blast where she answered it); a revised counter (lane, then the back)
  c14_sentinel: {
    adv: { id: 'v_bulwark', atk: {
      v_bulwark: { wind: 1.6, rec: 2.4, cd: 12, max: 8, mul: 1.1, vuln: 1.6, shapes: [{ t: 'sector', r: 6.4, half: 1.3, track: .5 }], sfxWind: 'glyph', sfxHit: 'hit_bash',
        strike(b) { const p = b.g.player.pos; blast(b, p.x, p.z, 2.8, 1.6, .9, '#9fe8ff', 'hit_bash'); } } } }, // (it answers where she stands after the sweep)
    ext: { id: 'v_revisedCounter', atk: {
      v_revisedCounter: { wind: 1.4, rec: .3, cd: 14, min: 2.5, shapes: [lane(0, 14, 2.2, .75)], mul: 1.15, sfxWind: 'clang', end: then('v_revisedCounter2') },
      v_revisedCounter2: { wind: 1.1, rec: 2.6, shapes: [{ t: 'sector', r: 7, half: 1.4, back: true }], mul: 1.2, vuln: 2.4, sfxWind: 'glyph', sfxHit: 'hit_bash' } } },
  },
  // ch15 Hermes: a detour (the second dash at a right angle); the crossing run (a triangle of three)
  c15_hermes: {
    adv: { id: 'v_detour', atk: {
      v_detour: { wind: 1.1, rec: .3, cd: 8, min: 3, shapes: [lane(0, 14, 2.4, .6)], mul: 1, dash: true, dashSpeed: 34, sfxWind: 'glyph', end: then('v_detour2') },
      v_detour2: { wind: .9, rec: 1.8, shapes: (b) => [{ t: 'lane', a: to(b) + Math.PI / 2 * (b.rnd() < .5 ? 1 : -1), len: 13, w: 2.4 }], mul: 1, dash: true, dashSpeed: 36, vuln: 1.7, sfxWind: 'whistle' } } },
    ext: { id: 'v_crossRun', atk: {
      v_crossRun: { wind: 1.2, rec: .3, cd: 14, min: 3, shapes: [lane(0, 14, 2.4, .6)], mul: 1, dash: true, dashSpeed: 34, sfxWind: 'glyph', end: then('v_crossRun2') },
      v_crossRun2: { wind: .9, rec: .3, shapes: (b) => [{ t: 'lane', a: to(b) + 2.1, len: 13, w: 2.4 }], mul: 1, dash: true, dashSpeed: 36, sfxWind: 'whistle', end: then('v_crossRun3') },
      v_crossRun3: { wind: .9, rec: 2.2, shapes: (b) => [{ t: 'lane', a: to(b) - 2.1, len: 13, w: 2.4 }], mul: 1, dash: true, dashSpeed: 36, vuln: 2, sfxWind: 'whistle' } } },
  },
  // ch16 the Anvil Colossus: slag rain (a ring of blasts round it); the bloom (ring, then a vent)
  c16_colossus: {
    adv: { id: 'v_slagRain', atk: {
      v_slagRain: { wind: .9, rec: 2.6, cd: 11, noHit: true, shake: 0, shapes: () => [], sfxWind: 'rumble',
        strike(b) { ringOf(b, b.pos.x, b.pos.z, 5, 7, 2.2, 1.5, .15, .85, '#ff8a2a', 'quake_slam', b.rnd() * TAU); } } } },
    ext: { id: 'v_bloom', atk: {
      v_bloom: { wind: 1.5, rec: .3, cd: 14, noFace: true, shapes: [{ t: 'ring', r0: 3.4, r1: 9, at: 'self' }], mul: 1.1, sfxWind: 'boss_hiss', sfxHit: 'quake_slam', fx: ['#ffffff', '#ff8a2a', '#8a6a44'], end: then('v_bloom2') },
      v_bloom2: { wind: 1.3, rec: 2.4, max: 12, shapes: [{ t: 'sector', r: 8, half: .8, track: .5 }], mul: 1.05, vuln: 1.6, sfxWind: 'stone_grind', sfxHit: 'stone_whoosh' } } },
  },
  // ch17 Hera: an extra oath thread (two thin lanes closing on the circle at her); two compatible constraints (a ring and two threads)
  c17_hera: {
    adv: { id: 'v_thread', atk: {
      v_thread: { wind: 1.6, rec: 1.8, cd: 10, min: 3, mul: .9, sfxWind: 'thread', fx: ['#ffffff', '#2f8a96', '#c8a24e'],
        shapes: (b) => [{ t: 'lane', a: to(b) + .5, len: 14, w: 1.6 }, { t: 'lane', a: to(b) - .5, len: 14, w: 1.6 }, { t: 'circle', r: 2.6, at: 'player', track: .75 }] } } },
    ext: { id: 'v_twoVows', atk: {
      v_twoVows: { wind: 2, rec: 2.2, cd: 14, noFace: true, mul: 1, sfxWind: 'glyph', fx: ['#ffffff', '#2f8a96', '#c8a24e'],
        shapes: (b) => { const a = to(b); return [{ t: 'ring', r0: 3.4, r1: 7.4, at: 'self' }, { t: 'lane', a: a + 1.3, len: 14, w: 1.8 }, { t: 'lane', a: a - 1.3, len: 14, w: 1.8 }]; } } } },
  },
  // ch18 Ares: war cry (a sector, then the lunge); the phalanx (three lanes, then a blast where she stood)
  c18_ares: {
    adv: { id: 'v_warcry', atk: {
      v_warcry: { wind: 1.3, rec: .3, cd: 11, max: 9, shapes: [{ t: 'sector', r: 7.5, half: 1.2, track: .5 }], mul: .95, sfxWind: 'rise_cry', sfxHit: 'heavy_swing', end: then('v_warcry2') },
      v_warcry2: { wind: 1.2, rec: 1.6, shapes: [lane(0, 17, 2.6, .55)], mul: 1.2, dash: true, dashSpeed: 28, sfxWind: 'charge_start', sfxHit: 'charge_slam' } } },
    ext: { id: 'v_phalanx', atk: {
      v_phalanx: { wind: 1.6, rec: 2, cd: 14, noFace: true, mul: 1.05, sfxWind: 'spear_recall', sfxHit: 'heavy_swing', fx: ['#ffffff', '#ffb070', '#a8241e'], shapes: (b) => fan(to(b), [-.55, 0, .55], 19, 2.2),
        strike(b) { const p = b.g.player.pos; blast(b, p.x, p.z, 2.8, 1.5, .95, '#ffb070', 'charge_slam'); } } } },
  },
  // ch19 the Chain Eagle: the returning wing (a ring, then the talon); the chain storm (two rings of blasts, the middle free both times)
  c19_eagle: {
    adv: { id: 'v_wingReturn', atk: {
      v_wingReturn: { wind: 1.4, rec: .3, cd: 11, noFace: true, shapes: [{ t: 'ring', r0: 3.6, r1: 9, at: 'self' }], mul: 1, sfxWind: 'storm_howl', sfxHit: 'whirl_spin', end: then('v_wingReturn2') },
      v_wingReturn2: { wind: 1.1, rec: 1.8, shapes: [{ t: 'circle', r: 3.2, at: 'player', track: .6 }], mul: 1.15, vuln: 1.6, sfxWind: 'pounce', sfxHit: 'quake_slam' } } },
    ext: { id: 'v_chainStorm', atk: {
      v_chainStorm: { wind: .9, rec: 3.2, cd: 16, noHit: true, shake: 0, shapes: () => [], sfxWind: 'thunder_call',
        strike(b) { const p = b.g.player.pos, a0 = b.rnd() * TAU; ringOf(b, p.x, p.z, 5, 4.4, 2.2, 1.5, .12, .9, '#ffe9a0', 'quake_slam', a0); ringOf(b, p.x, p.z, 5, 4.4, 2.2, 3, .12, .9, '#c8a070', 'quake_slam', a0 + TAU / 10); } } } },
  },
  // ch20 Zeus: the delayed second bolt; the chained storm (spear lane, the heaven ring, then flank bolts: each stage the one the fight taught)
  c20_zeus: {
    adv: { id: 'v_secondBolt', atk: {
      v_secondBolt: { wind: 1.5, rec: 2.2, cd: 10, min: 2.5, shapes: [lane(0, 21, 2.4, .65)], mul: 1.2, sfxWind: 'thunder_call', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#fff3a0', '#cfe0ff'],
        strike(b) { const p = b.g.player.pos; blast(b, p.x, p.z, 3, 1.7, 1, '#fff3a0', 'thunder_bolt'); } } } },
    ext: { id: 'v_storm', atk: {
      v_storm: { wind: 1.5, rec: .3, cd: 18, min: 2.5, shapes: [lane(0, 21, 2.4, .65)], mul: 1.2, sfxWind: 'thunder_call', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#fff3a0', '#cfe0ff'], end: then('v_storm2') },
      v_storm2: { wind: 1.4, rec: .3, noFace: true, shapes: [{ t: 'ring', r0: 3.6, r1: 10, at: 'self' }], mul: 1.15, sfxWind: 'zeus_rise', sfxHit: 'zeus_clap', fx: ['#ffffff', '#cfe0ff', '#8a9ad8'], end: then('v_storm3') },
      v_storm3: { wind: .9, rec: 2.4, noHit: true, shake: 0, shapes: () => [], sfxWind: 'prophecy_call', vuln: 2,
        strike(b) { pincer(b, to(b), 3.4, 2.4, 1.4, 1, '#fff3a0', 'thunder_bolt'); } } } },
  },
};

// the boss's own copy of its attack table and phase lists for this tier: the variant attacks added (adv: from phase 1; ext: in the last
// phase), nothing shared changed. Cached per definition and tier (constants: built once).
const cache = new WeakMap();
export function applyVariants(type, D, camp) {
  if (!camp || !camp.adv) return null;
  const V = VARIANTS[type];
  if (!V) return null;
  let per = cache.get(D); if (!per) cache.set(D, (per = {}));
  const key = camp.ext ? 'ext' : 'adv';
  if (per[key]) return per[key];
  const atk = { ...D.attacks }, last = D.phases.length - 1;
  Object.assign(atk, V.adv.atk); if (camp.ext && V.ext) Object.assign(atk, V.ext.atk);
  const PH = D.phases.map((ph, i) => {
    const extra = [];
    if (i >= 1) extra.push(V.adv.id);
    if (camp.ext && V.ext && i >= last) extra.push(V.ext.id);
    return extra.length ? { ...ph, attacks: [...ph.attacks, ...extra] } : ph;
  });
  return (per[key] = { atk, PH, adv: V.adv.id, ext: camp.ext && V.ext ? V.ext.id : null });
}
