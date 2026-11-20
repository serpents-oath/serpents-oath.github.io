// BETA ONLINE, SPECIAL EVENT "TARTARUS" (Roy 19.11: "build the TARTARUS special boss event"; spec: SerpentsOath_TARTARUS_
// Special_Event_Implementation.md, GM spec section E; Roy 20.11: "Lower the boss's HP, make it low regardless of level. It should
// take 3 minutes to kill him" -> handExp, targetMinS/MaxS; Roy 20.11, the model: "20 people take part, each one deals about 12
// every second, and the fight should be about 3 minutes. So Tartarus's HP = 12 x 20 x 60 x 3 = 43,200. That's it." -> bossHp,
// dps, maxPlayers 20, hitWorth). The rules as pure functions and numbers: no DOM,
// no three.js. Node imports this file (tests/tartarus_rules.mjs plays a whole fight on paper; tests/tartarus_sql.mjs checks that the SQL of
// server/supabase/migrations/20261227100000_tartarus_event.sql keeps the same numbers and answers alike).
//   TT            the numbers (the notice, the 20 places, the arena, the hit points, the phases, the hands, the shield, the seal)
//   SITES         the catalog of places the land can open (never a city: validated flat, dry, off the roads, 300 m+ from a place)
//   bossHpFor     the boss's hit points: TT.bossHp (43,200) for any party at any level; handHpFor: a hand's (bigger for a small
//                 party); hitWorth: what one blow on Tartarus counts for (dps x strikeK x the blow's interval in seconds, split
//                 over its lines, at least 1: about 12 a second from every fighter over the whole fight, at any level)
//   stageOf       the state machine's stage a view is in, by the server's clock (announced -> erupt -> fight -> ...)
//   activeHands   which of the six hands are up (the server and every page agree: the view's hands, the phase, the size)
//   shieldAt      the Chains of Erebus (phases III and IV): up or not, by the clock, until both anchors break
//   attacksAt     what the land does in second j of the fight: every page works the same attacks out of the event's seed, the
//                 phase times and the roster (no page runs the boss: there is nothing to take over when a player drops)
//   resolve       an attack's shapes in the world (circles, rings, cones, lanes), inShape: is a point in one
// Authority: the server holds the state, the site, the chosen, the hit points, the hands, the phases, the shield's anchors, the
// seal, the completion and the rewards. A page reports only what its own blows counted for (capped at capMul x dps x strikeK a second)
// and judges the land's blows on its own hero, as every monster's blow is judged in this game (online/authority.js).
export const TT = {
  id: 'tartarus',
  noticeS: 300,        // s: the announcement to the lock ("SPECIAL EVENT INCOMING — TARTARUS", 05:00)
  eruptS: 14,          // s: the lock to the fight (GOOD LUCK, the quake, the land opens, the barrier seals)
  maxPlayers: 20, minPlayers: 1, // Roy 20.11: up to 20 chosen (was 10)
  refN: 10,            // the party the land's attacks and the hands were made for: a bigger one meets them as ten do (handsFor,
                       // sealHandsFor, periodFor, handHpFor, the Fingers' count), so nothing of the fight changes with 11-20
  arenaR: 30,          // m: the arena's floor; before the lock, the staging ring (who stands inside may be chosen)
  barrierR: 32.5,      // m: the ring of wrists and chains
  outR: 37,            // m: where one who was not chosen is put down
  attendS: 4,          // s between a page's "I stand in the ring" while the notice runs
  attendFreshS: 15,    // s: an attendance older than this at the lock does not count (a dropped page is not chosen)
  beatS: 5,            // s between a chosen one's heartbeats during the fight
  graceS: 120,         // s: a chosen one who dropped keeps the place (and the reward's right) this long after the last word
  hitS: 1.5,           // s between damage reports
  hitMax: 3000,        // the most one report may carry (more: HIT_INVALID; an honest page sends ~45 every 1.5 s, 1500 after a long stall)
  // Roy 20.11, the model: "20 people take part, each one deals about 12 every second, and the fight should be about 3 minutes.
  // So Tartarus's HP = 12 x 20 x 60 x 3 = 43,200. That's it." No level, no party size: a smaller party simply fights longer.
  bossHp: 43200,
  dps: 12,             // what one fighter deals Tartarus a second over the whole fight, at any level, in any gear (Roy's 12)
  strikeK: 2.5,        // ...but nobody strikes the whole fight: an ordinary fighter loses more than half of it to dodging, walking
                       // between hands, the gates, the Chains and the seal (tests/tartarus_rules.mjs, the fight on paper), so a
                       // second of striking counts strikeK x dps (30), and twenty ordinary fighters seal 43,200 in about 3:05, an
                       // average of ~12 a second each. Every blow on a hand, an anchor or a seal hand counts hitWorth (dps x
                       // strikeK x the blow's interval), whatever the game's own damage would have been. (strikeK 1: 12 a second
                       // of striking, and the fight on paper takes about 6 minutes for twenty, and fails for five.)
  chargeS: 1.6,        // s a charged strike or a kneeling shot is counted as (the hold, the wind-up and the blow)
  capMul: 2, burstS: 25, // a report is taken up to capMul x dps x strikeK a second (60), a bucket burstS deep (1500): skills and
                       // bursts pass, a forged page gets twice an honest one at most
  phases: [1, .75, .5, .25], phaseHoldS: 6, // the phase gates: the pool stops at each one for phaseHoldS (no burst skips a phase)
  hands: 6, handsByPhase: [3, 4, 4, 5], handHpFrac: .035, handExp: 1, handRespawnS: 14, // handExp: a small party's hands are bigger (handHpFor)
  shield: { firstS: 8, everyS: 50, maxS: 18, anchors: 2, anchorHpFrac: .011 }, // Chains of Erebus (from phase III)
  seal: { frac: .08, windowS: 45, restS: 5 },  // The Final Seal: the last 8% is the hands' own; a window missed heals the standing ones
  fightMaxS: 1200,     // s: the abyss closes by itself (failed)
  lootWindowS: 120,    // s after the seal: the premium drops lie in the arena
  restoreS: 15,        // s: the land closes (the pages restore the world)
  cooldownS: 900,      // s after an event before the next may start
  targetMinS: 150, targetMaxS: 240, // Roy 20.11: about 3 minutes for 20 ordinary fighters (tests/tartarus_rules.mjs, the fight on paper)
  reviveS: 12,         // s a fallen one waits before rising at the arena's near edge
  premiumShare: .3,    // premium drops = ceil(chosen x this), one per character at most
};

// The catalog (x east, z south; metres). Each: flat within 1.6 m over the arena (the floor is a deck at its highest point),
// dry, 60 m+ of clear land round it, no road, 300 m+ from the nearest place's edge (cities, towns, villages, landmarks).
// Scanned from js/terrain.js (heightAt, waterAt, roadAt, PLACES); the online-only places are checked in the game by
// tests/tartarus_flow.mjs. The mainland only (no island a player may have no boat for).
export const SITES = [
  { id: 'dodona_w', x: -3200, z: -2950, name: { en: 'the plain west of Dodona', he: 'המישור שממערב לדודונה', es: 'la llanura al oeste de Dodona' } },
  { id: 'thebai_se', x: -150, z: -850, name: { en: 'the fields south-east of Thebes', he: 'השדות שמדרום-מזרח לתבאי', es: 'los campos al sureste de Tebas' } },
  { id: 'iolkos_n', x: 950, z: -3600, name: { en: 'the flats north of Iolkos', he: 'המישורים שמצפון ליולקוס', es: 'los llanos al norte de Yolco' } },
  { id: 'olympia_s', x: -2150, z: 1400, name: { en: 'the meadow south of Olympia', he: 'האחו שמדרום לאולימפיה', es: 'el prado al sur de Olimpia' } },
  { id: 'heroes_e', x: 1850, z: -1200, name: { en: 'the heath east of the Road of Dead Heroes', he: 'הערבה שממזרח לדרך הגיבורים המתים', es: 'el páramo al este del Camino de los Héroes Muertos' } },
  { id: 'olympus_w', x: -1700, z: -4200, name: { en: 'the upland west of Mount Olympus', he: 'הרמה שממערב להר אולימפוס', es: 'la meseta al oeste del Olimpo' } },
  { id: 'naupaktos_ne', x: -1950, z: -400, name: { en: 'the plain north-east of Naupaktos', he: 'המישור שמצפון-מזרח לנאופקטוס', es: 'la llanura al noreste de Naupacto' } },
  { id: 'larisa_ne', x: -400, z: -3000, name: { en: 'the plain north-east of Larisa', he: 'המישור שמצפון-מזרח ללריסה', es: 'la llanura al noreste de Larisa' } },
  { id: 'argos_se', x: -600, z: 1300, name: { en: 'the fields south-east of Argos', he: 'השדות שמדרום-מזרח לארגוס', es: 'los campos al sureste de Argos' } },
  { id: 'kastoria_ne', x: -2900, z: -4200, name: { en: 'the flats north-east of Kastoria', he: 'המישורים שמצפון-מזרח לקסטוריה', es: 'los llanos al noreste de Kastoriá' } },
];
export const siteById = (id) => SITES.find((s) => s.id === id) || null;
export const SITE_RECENT = 3; // the last sites used are left out of the draw (never the same place twice running)

// the boss's hit points (Roy 20.11: "HP = 12 x 20 x 60 x 3 = 43,200. That's it."): the same for every party at every level.
// (The levels and the size of the chosen are taken and ignored, so the server's call reads as it always did.)
export const bossHpFor = (levels, { bossHp = TT.bossHp } = {}) => (levels?.length ? bossHp : 0);
// a hand's hit points (the same for the six; set at the lock): handHpFrac of the pool for ten or more; a small party has bigger
// hands, (10 / n) ^ handExp times that (one alone has fewer hands to break and walk between)
export const handHpFor = (hp, n, { handHpFrac = TT.handHpFrac, handExp = TT.handExp, refN = TT.refN } = {}) =>
  Math.max(1, Math.round(hp * handHpFrac * Math.pow(refN / Math.max(1, Math.min(refN, n)), handExp || 0)));
// the most a fighter may report a second (the bucket's rate): the same for every level
export const capRate = (level, { dps = TT.dps, strikeK = TT.strikeK, capMul = TT.capMul } = {}) => dps * strikeK * capMul;
// what one blow on Tartarus counts for (Roy 20.11: "each one deals about 12 every second"): dps x strikeK x the blow's interval
// in seconds (a basic blow: the weapon's blow interval; a skill: the time its cast takes her, never under one basic blow; a
// charged strike: chargeS), split evenly over the blow's lines, rounded, never under 1. So a fighter who keeps striking counts
// the same a second whatever her level, gear, weapon or skills (30; ~12 over the fight); the number over the hand shows it.
export const hitWorth = (intervalS, lines = 1, rate = TT.dps * TT.strikeK) => Math.max(1, Math.round(rate * Math.max(0, +intervalS || 0) / Math.max(1, lines | 0 || 1)));

// ------------------------------------------------------------------ the phases, the hands, the shield, the seal
export const phaseOf = (frac) => { let k = 0; for (let i = 0; i < TT.phases.length; i++) if (frac <= TT.phases[i] + 1e-12) k = i; return k; };
export const handsFor = (phase, n) => Math.max(1, Math.min(TT.hands - 1, Math.round(TT.handsByPhase[phase] * (.4 + .06 * Math.min(TT.refN, n)))));
export const sealHandsFor = (n) => Math.max(2, Math.min(TT.hands, Math.round(TT.hands * (.4 + .06 * Math.min(TT.refN, n)))));
// hands: [{hp, mx, dn}] (dn: the second it is back up at; 0 up; -1 gone for good). The hands that are up now: the first
// `count` standing ones in the phase's order (a broken one's place is taken by the next, so there is always something to strike)
export function activeHands(hands, phase, n, nowS, seal = false) {
  const out = [];
  if (seal) { for (let i = 0; i < hands.length; i++) if (hands[i].dn === 0 && hands[i].hp > 0) out.push(i); return out; }
  const want = handsFor(phase, n), H = hands.length;
  for (let k = 0; k < H && out.length < want; k++) { const i = (k + phase * 2) % H, h = hands[i]; if (h.dn >= 0 && h.dn <= nowS) out.push(i); }
  return out;
}
// the shield at t seconds after phase III began: {idx, up (by the clock alone), left (s of its window)}
export function shieldAt(tSinceP3, S = TT.shield) {
  const u = tSinceP3 - S.firstS; if (!(u >= 0)) return { idx: -1, up: false, left: 0 };
  const idx = Math.floor(u / S.everyS), into = u - idx * S.everyS;
  return { idx, up: into < S.maxS, left: Math.max(0, S.maxS - into) };
}

// ------------------------------------------------------------------ the stage of a view (the server's state + the clock)
// view: the server's answer (server.js view): state announced | active | defeated | failed | cancelled | closed, the times in ms
export function stageOf(v, nowMs) {
  if (!v || !v.state) return 'idle';
  if (v.state === 'announced') return nowMs < v.lock_at ? 'announced' : 'lock';
  if (v.state === 'active') return nowMs < v.fight_at ? 'erupt' : 'fight';
  if (v.state === 'defeated') return nowMs < v.done_at + TT.lootWindowS * 1000 ? 'reward' : nowMs < v.done_at + (TT.lootWindowS + TT.restoreS) * 1000 ? 'restore' : 'over';
  if (v.state === 'failed' || v.state === 'cancelled') return nowMs < (v.done_at || 0) + TT.restoreS * 1000 ? 'restore' : 'over';
  return 'over';
}

// ------------------------------------------------------------------ the arena's layout (metres from its middle)
// The camera looks from +x +z: the head and its mouth lie on the far side (towards -x -z), facing the players' screens.
export const MOUTH_A = -Math.PI * 3 / 4;
const at = (a, r) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r, a });
export const HAND_SLOTS = [.8, -.8, 1.7, -1.7, 2.65, -2.65].map((d) => at(MOUTH_A + d, 17.5));
export const ANCHORS = [1.25, -1.25].map((d) => at(MOUTH_A + d, 25));
export const MAW = { ...at(MOUTH_A, 27), r: 7.5 };   // the open throat: no ground to stand on
export const HEAD = at(MOUTH_A, 36);
export const PILLARS = 14;                           // the barrier's wrists, round the arena (the head closes the far side)
export const pillarAt = (i) => at(MOUTH_A + Math.PI * 2 * (i + 1.5) / (PILLARS + 2), TT.barrierR);
export const REVIVE = at(MOUTH_A + Math.PI, 24);

// ------------------------------------------------------------------ the land's attacks
// A part: wind (s of red warning before it lands; never under MIN_WIND), frac (of the struck hero's own hit points), heavy
// (one of the arena-wide ones: every third beat from phase III), and its shapes (resolve below).
export const MIN_WIND = 1.2;
export const PARTS = {
  knuckle: { wind: 1.7, frac: .30, wind2: 1.0, frac2: .16, r: 5, r2: 9.5 },   // Stone Knuckle: a fist, then its aftershock ring
  sweep:   { wind: 1.9, frac: .30, len: 20, half: .62 },                      // Grasping Sweep: a palm's wedge
  fault:   { wind: 1.5, frac: .26, len: 52, w: 3.2 },                         // Faultline Pursuit: cracks from the maw at players
  fingers: { wind: 1.5, frac: .16, r: 2.4 },                                  // Fingers of the Condemned: small hands in marked cells
  buried:  { wind: 1.5, frac: .26, r: 4, step: 1.0, n: 3 },                   // Buried Judgment: the cracks follow one who stands still
  prison:  { wind: 1.3, frac: .12, r: 1.9, n: 5, holdS: 14, heavy: true },    // Prison of Stone: pillars that stay a while
  pulse:   { wind: 2.6, frac: .38, heavy: true },                             // Underworld Pulse: a wave with a safe ring
  inhale:  { wind: 1.4, frac: .12, tickS: .5, dur: 6, pull: [3.4, 6.2], heavy: true }, // Abyssal Inhalation: the maw draws in
};
export const PHASE = [
  { name: { en: 'The Stirring', he: 'ההתעוררות', es: 'El Despertar' }, period: 6, mul: 1, parts: [['knuckle', 4], ['fault', 3], ['fingers', 2]], heavy: [] },
  { name: { en: 'The Breaking Earth', he: 'האדמה הנשברת', es: 'La Tierra Quebrada' }, period: 5, mul: 1, parts: [['knuckle', 3], ['sweep', 4], ['fault', 3], ['fingers', 2], ['buried', 2]], heavy: [] },
  { name: { en: 'The Mouth of Judgment', he: 'לוע המשפט', es: 'La Boca del Juicio' }, period: 5, mul: 1.08, parts: [['knuckle', 2], ['sweep', 3], ['fault', 2], ['fingers', 2], ['buried', 2]], heavy: [['inhale', 3], ['pulse', 2], ['prison', 2]] },
  { name: { en: 'The Abyss Remembers', he: 'התהום זוכרת', es: 'El Abismo Recuerda' }, period: 4, mul: 1.15, parts: [['knuckle', 3], ['sweep', 3], ['fault', 3], ['fingers', 2], ['buried', 2]], heavy: [['inhale', 2], ['pulse', 3], ['prison', 1]], chain: true },
];
// a small party gets the blows less often (the spec: "scale ... attack density"): the beat's period in whole seconds
export const periodFor = (phase, n) => Math.max(2, Math.round(PHASE[phase].period * (1 + (TT.refN - Math.min(TT.refN, n)) * .05)));
// one number in [0, 1) out of the event's seed, the fight's second and a salt: the same on every page
export function h01(seed, j, salt = 0) {
  let x = (seed | 0) ^ Math.imul(j + 1, 0x9E3779B1) ^ Math.imul(salt + 7, 0x85EBCA6B);
  x = Math.imul(x ^ (x >>> 16), 0x7FEB352D); x = Math.imul(x ^ (x >>> 15), 0x846CA68B); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
const pick = (list, u) => { let s = 0; for (const [, w] of list) s += w; let r = u * s; for (const [k, w] of list) { r -= w; if (r < 0) return k; } return list[list.length - 1][0]; };
// the attacks that begin in second j of the fight. T: {seed, n, phaseAtS: [0, s of phase II, III, IV | null], sealS | null,
// holdS, quietS: [[from, to]] seconds in which nothing new begins (after a missed seal: the breath to recover)}
export function phaseAtSecond(T, j) { let p = 0; for (let i = 1; i < 4; i++) if (T.phaseAtS[i] != null && j >= T.phaseAtS[i]) p = i; return p; }
export function attacksAt(T, j) {
  const p = phaseAtSecond(T, j), P = PHASE[p], out = [];
  if (j < 3) return out;                                              // (the first seconds: the hands only rise)
  if (p > 0 && j - T.phaseAtS[p] < (T.holdS ?? TT.phaseHoldS) + 1) return out;   // (a phase's gate: the land draws breath)
  for (const [a, b] of T.quietS || []) if (j >= a && j < b) return out;
  const per = periodFor(p, T.n); if (j % per) return out;
  const beat = Math.floor(j / per), heavy = P.heavy.length && beat % 3 === 2;
  const kind = pick(heavy ? P.heavy : P.parts, h01(T.seed, j, 1));
  out.push({ kind, j, t0: j, p, u: [h01(T.seed, j, 2), h01(T.seed, j, 3), h01(T.seed, j, 4), h01(T.seed, j, 5)] });
  if (P.chain && !heavy) { // (phase IV: a second blow on the heels of the first, never a second heavy one)
    let k2 = pick(P.parts, h01(T.seed, j, 6)); if (k2 === kind) k2 = kind === 'fault' ? 'knuckle' : 'fault';
    out.push({ kind: k2, j, t0: j + 1.2, p, u: [h01(T.seed, j, 7), h01(T.seed, j, 8), h01(T.seed, j, 9), h01(T.seed, j, 10)] });
  }
  return out;
}
// An attack's shapes in the arena's own metres. env: { n, target(i) -> {x, z} | null (the i-th of the roster, as this page sees
// them, arena metres), hands: [slots that are up] }. Shapes: {s: 'c', x, z, r} | {s: 'r', x, z, r0, r1} | {s: 'o', x, z, a, len,
// half} | {s: 'l', x, z, a, len, w}, each with at (s after the attack begins when it lands), frac, and for the stays: hold.
const spot = (u, v, rMax = TT.arenaR - 4) => { const a = u * Math.PI * 2, r = Math.sqrt(v) * rMax; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };
const inMaw = (p) => Math.hypot(p.x - MAW.x, p.z - MAW.z) < MAW.r + 2;
export function resolve(A, env) {
  const D = PARTS[A.kind], mul = PHASE[A.p].mul, n = Math.max(1, env.n), out = [];
  const tgt = (u, salt = 0) => { const i = Math.min(n - 1, Math.floor(u * n)); return env.target?.((i + salt) % n) || spot(u, A.u[3]); };
  if (A.kind === 'knuckle') {
    const p = tgt(A.u[0]);
    out.push({ s: 'c', x: p.x, z: p.z, r: D.r, at: D.wind, frac: D.frac * mul, fx: 'slam' });
    out.push({ s: 'r', x: p.x, z: p.z, r0: D.r, r1: D.r2, at: D.wind + D.wind2, from: D.wind, frac: D.frac2 * mul, fx: 'ring' });
  } else if (A.kind === 'sweep') {
    const H = env.hands?.length ? env.hands : [0], hi = H[Math.floor(A.u[0] * H.length)], S = HAND_SLOTS[hi];
    const a = Math.atan2(-S.x, -S.z) + (A.u[1] - .5) * .9; // (towards the middle, a little to one side)
    out.push({ s: 'o', x: S.x, z: S.z, a, len: D.len, half: D.half, at: D.wind, frac: D.frac * mul, fx: 'sweep', hand: hi });
  } else if (A.kind === 'fault') {
    const lanes = A.p >= 1 ? Math.min(3, 1 + Math.floor(n / 4) + (A.p >= 3 ? 1 : 0)) : Math.min(2, 1 + Math.floor(n / 6));
    for (let k = 0; k < lanes; k++) { const p = tgt(A.u[0], k * 3); out.push({ s: 'l', x: MAW.x, z: MAW.z, a: Math.atan2(p.x - MAW.x, p.z - MAW.z), len: D.len, w: D.w, at: D.wind + k * .35, from: k * .35, frac: D.frac * mul, fx: 'fault' }); }
  } else if (A.kind === 'fingers') {
    const cnt = 4 + A.p * 2 + Math.floor(Math.min(TT.refN, n) / 3); // (11-20 as ten: the floor's 28 shapes hold every warning)
    for (let k = 0; k < cnt; k++) {
      const p = k < Math.min(3, n) ? tgt(A.u[0], k) : spot(h01(A.j * 31 + k, 11, A.u[1] * 1e6 | 0), h01(A.j * 31 + k, 12, A.u[2] * 1e6 | 0));
      if (!inMaw(p)) out.push({ s: 'c', x: p.x, z: p.z, r: D.r, at: D.wind + (k % 4) * .18, from: (k % 4) * .18, frac: D.frac * mul, fx: 'finger' });
    }
  } else if (A.kind === 'buried') {
    for (let k = 0; k < D.n; k++) out.push({ s: 'c', follow: Math.min(n - 1, Math.floor(A.u[0] * n)), x: 0, z: 0, r: D.r, from: k * D.step, at: k * D.step + D.wind, frac: D.frac * mul, fx: 'burst', fallback: spot(A.u[1], A.u[2]) });
  } else if (A.kind === 'prison') {
    for (let k = 0; k < D.n; k++) { const p = spot(h01(A.j * 17 + k, 21, A.u[0] * 1e6 | 0), .2 + .8 * h01(A.j * 17 + k, 22, A.u[1] * 1e6 | 0), TT.arenaR - 7); if (!inMaw(p)) out.push({ s: 'c', x: p.x, z: p.z, r: D.r, at: D.wind, frac: D.frac * mul, fx: 'pillar', hold: D.holdS }); }
  } else if (A.kind === 'pulse') {
    if (A.u[0] < .5) out.push({ s: 'r', x: 0, z: 0, r0: 11, r1: TT.arenaR + 1, at: D.wind, frac: D.frac * mul, fx: 'pulse' }); // (safe: the middle)
    else { out.push({ s: 'c', x: 0, z: 0, r: 12.5, at: D.wind, frac: D.frac * mul, fx: 'pulse' }); out.push({ s: 'r', x: 0, z: 0, r0: 21.5, r1: TT.arenaR + 1, at: D.wind, frac: D.frac * mul, fx: 'pulse' }); } // (safe: the band between)
  } else if (A.kind === 'inhale') {
    out.push({ s: 'c', x: MAW.x, z: MAW.z, r: MAW.r + 3.5, at: D.wind, until: D.wind + D.dur, tick: D.tickS, frac: D.frac * mul, fx: 'inhale', pull: D.pull });
  }
  return out;
}
const dAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export function inShape(S, x, z, pad = 0) {
  const dx = x - S.x, dz = z - S.z;
  if (S.s === 'c') return Math.hypot(dx, dz) < S.r + pad;
  if (S.s === 'r') { const d = Math.hypot(dx, dz); return d >= S.r0 - pad && d < S.r1 + pad; }
  if (S.s === 'o') { const d = Math.hypot(dx, dz); return d < S.len + pad && (d < 1.5 || dAng(Math.atan2(dx, dz), S.a) < S.half); }
  if (S.s === 'l') { const fx = Math.sin(S.a), fz = Math.cos(S.a), along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx); return along > -1 && along < S.len + pad && across < S.w / 2 + pad; }
  return false;
}
// how long a part keeps the ground red (for the lint and the simulation): its last landing
export const partSpan = (kind) => { const D = PARTS[kind]; return kind === 'knuckle' ? D.wind + D.wind2 : kind === 'buried' ? (D.n - 1) * D.step + D.wind : kind === 'inhale' ? D.wind + D.dur : D.wind; };
// what breaks the rules of a fair fight (the spec: no blow without a warning, no endless shield)
export function lint() {
  const out = [];
  for (const [k, D] of Object.entries(PARTS)) { if (!(D.wind >= MIN_WIND)) out.push(`${k}: wind-up ${D.wind} under ${MIN_WIND}`); if (D.wind2 != null && !(D.wind2 >= .8)) out.push(`${k}: second wind-up`); if (!(D.frac > 0 && D.frac < .5)) out.push(`${k}: a blow of ${D.frac} of her hit points`); }
  PHASE.forEach((P, i) => { for (const [k] of [...P.parts, ...P.heavy]) if (!PARTS[k]) out.push(`phase ${i}: unknown part ${k}`); if (!P.parts.length) out.push(`phase ${i}: no parts`); });
  if (!(TT.shield.maxS < TT.shield.everyS / 2)) out.push('the shield is up more than half the time');
  return out;
}

// ------------------------------------------------------------------ the rewards (the server rolls them: this is the dev stand-in's mirror)
// EXP by the level of the one rewarded (twice the party dungeon of her levels); the loot table in the dungeons' own format
// (online/dungeons/rules.js rollLoot; the SQL: private.dg_roll_loot); the gear is of her own level, never over 200.
export const REWARD = {
  expByLevel: [[30, 10400], [60, 56400], [100, 379000], [150, 864000], [999, 1446000]],
  drachma: 20000,
  loot: {
    etc: [['relic', 1, 4, 8], ['cm_ichor', .7, 3, 6], ['cm_adamant', .7, 2, 5], ['golden_apple', .2, 1, 1], ['cm_phoenix', .06, 1, 1], ['cm_titan_ember', .05, 1, 1]],
    potions: [['potion_hp8', 1, 4, 6], ['potion_mp8', .9, 3, 5]],
    gear: { lvl: [180, 200], chance: 1, rarity: { common: .6, rare: .28, epic: .1, legendary: .02 } },
  },
  premium: [['cm_titan_ember', 1, 3], ['cm_phoenix', 1, 3], ['cm_adamant', 8, 3], ['golden_apple', 2, 2]], // [item, count, weight]
};
export const expFor = (level, R = REWARD) => { for (const [mx, e] of R.expByLevel) if (level <= mx) return e; return R.expByLevel[R.expByLevel.length - 1][1]; };
export const gearBand = (level) => { const hi = Math.max(20, Math.min(200, (level | 0) + 5)); return [Math.max(1, hi - 15), hi]; };
export const premiumCount = (n) => Math.max(1, Math.ceil(n * TT.premiumShare));
// where premium drop k of an event lies (arena metres): a ring round the middle, clear of the maw
export const premiumSpot = (seed, k, total) => { const a = MOUTH_A + Math.PI + (k - (total - 1) / 2) * .55 + (h01(seed, k, 31) - .5) * .2; return { x: Math.sin(a) * 9, z: Math.cos(a) * 9 }; };

export const CODES = ['NOT_SIGNED_IN', 'NOT_FOUND', 'NO_EVENT', 'NOT_CHOSEN', 'NOT_ACTIVE', 'HIT_INVALID', 'NOT_DONE', 'NOT_ELIGIBLE', 'GEAR_INVALID', 'SLOT_TAKEN', 'ALREADY_HAVE', 'COOLDOWN', 'NO_SITE'];
