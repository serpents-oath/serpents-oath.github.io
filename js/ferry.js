// Round 30 (Roy): the ferries. Every harbour town's dock has a big merchant ship moored along its pier, the captain on
// the lower deck at the top of the gangplank. Talk to him: he names the ports across the water, the nearest one in each
// compass direction (up to six), and takes VAL to the one she picks.
// The crossing is a map of its own (a realm, like the caves): the ship sails on an animated sea under the sky she left,
// distant coasts slide past, gulls wheel round the mast. The cabin under the stern castle is safe (like a cave); on deck
// she watches the sea go by (the bow's "look out" shows the horizon). A normal crossing takes ~2 minutes; then she
// stands on the destination's pier.
// The Kraken: with KRAKEN_CHANCE the crossing takes ~5 minutes and the Kraken rises. Only its arms come out of the
// water, from all round the hull: each is a target with its own hit points, all of them on one boss bar. They slam the
// deck (a red circle first: the planks break, the hull takes it, and VAL a lot if she stands there) and sweep it (a red
// wedge). A level ~170 boss (pacing.js scaling, boss flags): only a level 150+ hero brings it down alone. Kill all eight
// arms for a boss's spoils (drops.js bossDrops, 'story'); else it lets go and sinks before port. Its own music (audio.js
// 'kraken'). The cabin's bunk sleeps her to port at any time (the Kraken, if up, gives up).
// Debug: ?ferry=<place id> boards that port's ship at start (&to=<place id>), &kraken=1 forces the Kraken (0: never),
// &ferryT=<s> sets the crossing's length. Console: __g.ferry.board('elaia', 'naxos', { kraken: true }).
import * as THREE from './three.module.min.js';
import { forLevel as potionFor } from './potions.js'; // Roy 1.11: ten tiers of draughts, the one of the level
import * as T from './terrain.js';
import { mat, box, tcyl, ball, cone, pivot, humanoid, animateRig, finish } from './models.js';
import { bake as bakeRig, hairCap, beard, chiton, chlamys, belt, sandals, pilos, makeVillager } from './cast.js';
import { bake as bakeProp } from './props.js';
import { paTex } from './pxart.js';
import { makeFarIsland, shallowRing } from './farisles.js';
import { SKY_PARS, withSky } from './skydome.js';
import { toonRamp, pxRig, LOOK, addOutline, GFX } from './render.js';
import { Enemy, ETYPES } from './entities.js';
import { bossBar, barTicks, barBanner } from './boss.js';
import { audio, BATTLE_OF } from './audio.js';
import { NAMES, t } from './i18n.js';
import { L } from './text.js';
import { bossDrops, dropItem, itemRoll } from './drops.js';
import { openKnucklebones, closeKnucklebones, isOpen as knucklesOpen } from './astragaloi.js';
import { dotTicks } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second
import { windFor } from './campdiff.js'; // Roy 03.12: the campaign's difficulty (g.camp; null online: nothing below changes)

// ---------------------------------------------------------------- tuning
export const KRAKEN_CHANCE = .95; // Roy's call (round 30): the Kraken rises on 95% of crossings
export const KRAKEN_LEVEL = 170;
const VOYAGE_T = 120, KRAKEN_T = 300; // seconds: a calm crossing, a crossing with the Kraken
const KRAKEN_AT = 22; // it rises this many seconds out of port
const ARMS = 8; // the Kraken's arms (one boss bar for all)
const KRAKEN_EDGE = 1.4; // round 33: the strip along the rail shut while the Kraken fights (see the realm's blocked)
const MAX_DESTS = 6;

const TAU = Math.PI * 2, HP = Math.PI / 2;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const turn = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
const sfx = (n, o) => audio.sfxPlay(n, o);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const qs = new URLSearchParams(location.search);

const TX = {
  talkLabel: L('לדבר עם רב החובל (הפלגה לאי אחר)', 'Talk to the captain (sail to another island)'),
  ask: L('לאן נפליג? אלה הנמלים שמעבר למים, בכל כיוון.', 'Where to? These are the ports across the water, in every direction.'),
  first: L('אני מפליג בין האיים. בחרי נמל ואקח אותך. ההפלגה לוקחת כמה דקות, אם המצולות שקטות.', 'I sail between the islands. Pick a port and I will take you there. The crossing takes a few minutes, if the deep stays quiet.'),
  notNow: L('לא עכשיו', 'Not now'),
  bye: L('הספינה כאן כשתצטרכי אותה.', 'The ship is here when you need her.'),
  aboard: (n) => L(`ל${n.he}! עלי לסיפון, אנחנו מפליגים.`, `${n.en} it is! Come aboard, we sail now.`),
  fight: L('לא כשמפלצות רודפות אחרייך! קודם תיפטרי מהן.', 'Not with monsters on your heels! Deal with them first.'),
  none: L('אין לאן להפליג מכאן היום.', 'There is nowhere to sail from here today.'),
  onBoard: L('על הסיפון', 'On board'),
  bound: (n) => L(`בדרך אל ${n.he}`, `Bound for ${n.en}`),
  hudTo: (n) => L(`בדרך אל ${n.he}`, `To ${n.en}`),
  hull: L('גוף הספינה', 'Hull'),
  cabinDown: L('לרדת אל התא (מקום בטוח)', 'Go down to the cabin (safe)'),
  deckUp: L('לעלות אל הסיפון', 'Climb up to the deck'),
  rest: L('לישון בדרגש עד שנגיע לנמל', 'Sleep in the bunk until we make port'),
  look: L('להביט אל הים', 'Look out over the sea'),
  capTalk: L('לדבר עם רב החובל', 'Talk to the captain'),
  knuckles: L('לשחק עצמות (אסטרגלוי) עם ניקיאס המלח', 'Play knucklebones (astragaloi) with Nikias the sailor'),
  sailor: L('ניקיאס המלח', 'Nikias the sailor'),
  capLines: [
    L('הרוח טובה. נגיע בקרוב.', 'A good wind. We will be there soon.'),
    L('ארבעים שנה אני בים. הוא עדיין מפתיע אותי.', 'Forty years at sea, and she still surprises me.'),
    L('אם את משתעממת, התא למטה. יש בו דרגש.', 'If you are bored, the cabin is below. There is a bunk.'),
  ],
  capKraken: L('תילחמי בזרועות! או רדי לתא, שם הוא לא יגיע אלייך!', 'Fight the arms! Or get below to the cabin, he cannot reach you there!'),
  warn: L('משהו גדול זז מתחת לספינה...', 'Something big moves under the hull...'),
  krakenCry: L('קראקן! כולם לעמדות!', 'KRAKEN! All hands!'),
  krakenHint: L('הקראקן הוא אויב רב עוצמה (רמה 170). אם את חלשה מדי, רדי לתא: שם את בטוחה.', 'The Kraken is a mighty foe (level 170). If you are not strong enough, go down to the cabin: you are safe there.'),
  krakenGone: L('הזרועות מרפות. הקראקן שוקע אל המצולות.', 'The arms let go. The Kraken sinks back into the deep.'),
  krakenDead: L('הקראקן הובס!', 'The Kraken is slain!'),
  krakenDeadSub: L('הים נרגע', 'The sea grows calm'),
  landHo: L('יבשה באופק!', 'Land ho!'),
  arrived: L('הגענו', 'We have arrived'),
  restIn: L('את נרדמת לקול הגלים...', 'You fall asleep to the sound of the waves...'),
  wake: L('בתא. המים שקטים כאן.', 'The cabin. The water is quiet down here.'),
  dirs: [L('צפון', 'north'), L('צפון-מזרח', 'northeast'), L('מזרח', 'east'), L('דרום-מזרח', 'southeast'), L('דרום', 'south'), L('דרום-מערב', 'southwest'), L('מערב', 'west'), L('צפון-מערב', 'northwest')],
  mkPop: (n) => L(`המעבורת של ${n.he}: רב החובל מפליג לנמלים השכנים שמעבר למים.`, `${n.en}'s ferry: her captain sails to the ports across the water.`),
};
Object.assign(NAMES, {
  ferry_cap: { n: { he: 'רב החובל', en: 'The Captain' }, c: '#e8c87a' },
});
export const KRAKEN_NAME = L('הקראקן', 'The Kraken'), KRAKEN_TITLE = L('מה שמתחת לגלים', 'What Lies Beneath the Waves');

// ---------------------------------------------------------------- the ship's shape (bow +z, waterline y 0)
// Round 33 (Roy): the ship is twice the size she was (52 m long), and her main deck is clear: the cargo stands against the
// bulwarks, the hatch lies flush, nothing amidships to get caught on but the masts.
// Round 33, second pass (Roy: "a more impressive ship, a big beautiful deck, a fat high stern like the old voyage ships"):
// she is a carrack now. A broad, flat-sterned hull (the transom 10 m wide), the sheer stepping up twice at the stern: the
// quarterdeck over the cabin (Q), then the poop deck (P) over the great cabin, with two rows of stern windows, a balcony
// gallery, a quarter gallery either side, three great lanterns on the taffrail and a gilded sun over the rudder. The upper
// strakes lean in (tumblehome). Palettes are the round-33 V look: violet-brown shadows, warm honey lights, gold trims.
// L length, HW half beam, D main deck, Q quarterdeck, P poop deck, zQ the stern castle's front (main deck aft end),
// zP the poop house's front (the quarterdeck's aft end), zB the bow's end of the walkable deck, lat her centre's distance
// from the pier's axis, plankZ where the gangplank comes aboard (a berth may move it: B.gz), mast / fore the masts' places,
// pierW the pier's half width (round 33: twice the old 1.2 m; props.js makeDock and poi.js planDock lay it out)
const SHIP = { L: 52, HW: 8, D: 3.0, Q: 5.6, P: 8.2, zQ: -11, zP: -19, zB: 22.6, lat: 14.6, plankZ: -2.5, mast: 2.4, fore: 20, pierW: 2.4 };
const uOf = (z) => (z + SHIP.L / 2) / SHIP.L;
const U_Q = uOf(SHIP.zQ), U_P = uOf(SHIP.zP);
// the greatest half-width at u (0 stern .. 1 bow): broad aft (a flat transom 64% of the beam), fine and sharp forward
const hwU = (u) => { u = clamp01(u); return SHIP.HW * (.64 + .36 * smooth(0, .34, u)) * (u < .52 ? 1 : Math.pow(Math.sin(HP * clamp01((1 - u) / .48)), .62)); };
// the sheer (the bulwark's top): the waist, stepping up to the quarterdeck and the poop at the stern, rising at the bow
const topU = (u) => SHIP.D + .95 + (SHIP.Q - SHIP.D) * smooth(U_Q + .01, U_Q - .012, u) + (SHIP.P - SHIP.Q) * smooth(U_P + .01, U_P - .012, u) + 2.3 * Math.pow(clamp01(u), 6);
const botU = (u) => .35 - 3.2 * Math.pow(Math.sin(Math.PI * clamp01(u)), .35);
// the tumblehome: above the main deck the sides lean in, 8% by the top of the sheer
const thK = (y, tp) => 1 - .08 * clamp01((y - SHIP.D - .3) / Math.max(.5, tp - SHIP.D - .3));
// a point of the hull's section at u: ph -HP (port, the sheer) .. 0 (the keel) .. HP (starboard, the sheer)
function hullPt(u, ph) { const w = hwU(u), tp = topU(u), bt = botU(u), s = Math.sin(ph), y = bt + (tp - bt) * (1 - Math.cos(ph)); return [w * Math.sign(s) * Math.pow(Math.abs(s), .5) * thK(y, tp), y]; }
// the hull's half-width at height y (its outer face)
function sideX(u, y) { const w = hwU(u), tp = topU(u), bt = botU(u), c = 1 - clamp01((y - bt) / (tp - bt)); return w * Math.pow(Math.sqrt(Math.max(0, 1 - c * c)), .5) * thK(y, tp); }
const hwZ = (z) => hwU(uOf(z));
const sideZ = (z, y) => sideX(uOf(z), y);
const railX = (z) => sideZ(z, topU(uOf(z))); // the cap rail
const wIn = (z) => railX(z) - .45; // walkable half-width on the main deck (inside the bulwark, which leans in over it)
const wInQ = wIn; // and on the quarterdeck (its sheer is the castle's)
const wInAt = (z) => (z < SHIP.zQ ? wInQ(z) : wIn(z));
const STAIR = { x0: 4.4, z0: -5 }; // the stairs up to the quarterdeck: |x| from x0 to the bulwark, z from z0 back to zQ
// round 33: the half-width left open while the Kraken fights (the strip along the rail shut; narrower on the stairs, which run
// along it; never under 1.2 m where the bow comes in)
const fightHW = (x, z) => { const w = wInAt(z), e = z > SHIP.zQ && z < STAIR.z0 && Math.abs(x) > STAIR.x0 - .2 ? .55 : KRAKEN_EDGE; return Math.max(Math.min(w, 1.2), w - e); };
const HY0 = 3.4, HYR = 13.4; // the hull texture's rows: y from -HY0 up over HYR metres (to the poop's rail)

// ---------------------------------------------------------------- pixel-art textures (the round-33 V look)
// wood: violet-black in the seams and shadows, honey in the light, 7 tones
const WOOD = ['#1e1220', '#3a2228', '#5a3828', '#7a5232', '#9c6e3e', '#c08e52', '#e0b070'];
const GOLDS = ['#5a3418', '#8a5620', '#c88a30', '#e8b84a', '#fff0a0'];
function texMat(key, W, H, paint, o = {}) {
  const k = key + (o.rx || 1) + 'x' + (o.ry || 1) + (o.side || 0);
  return (texMat.c ||= new Map()).get(k) || (() => {
    let map = paTex(key, W, H, paint);
    if (o.rx || o.ry) { map = map.clone(); map.needsUpdate = true; map.repeat.set(o.rx || 1, o.ry || 1); map.wrapT = THREE.RepeatWrapping; }
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const m = new THREE.MeshToonMaterial({ map, gradientMap: toonRamp(), side: o.side || THREE.FrontSide, transparent: !!o.cut, alphaTest: o.cut ? .5 : 0 });
    if (o.em) m.emissive = new THREE.Color(o.em);
    texMat.c.set(k, m); return m;
  })();
}
// a band of the key meander across row y (h 5), gold on a dark ground, lit along its top edge
function meander(c, y, ground, ink, lit) {
  c.R(0, y - 1, c.W, 7, ground); c.R(0, y - 1, c.W, 1, lit); c.R(0, y + 5, c.W, 1, WOOD[0]);
  const M = ['XXXXX.', 'X...X.', 'X.XXX.', 'X.....', 'XXXXXX'];
  for (let x = 0; x < c.W; x++) for (let j = 0; j < 5; j++) if (M[j][x % 6] === 'X') c.P(x, y + j, ink);
}
// the hull: strakes of planking (honey to violet-brown) with dark seams, a lit upper edge, butt joints and gold nail heads;
// the painted sea-blue wale with a running wave at deck level, an upper wale; on the castle, a red frieze with gold beads at
// the quarterdeck's line and a gold meander at the poop's; the green-black waterline and the tarred bottom
function paintHull(c) {
  const row = (y) => Math.round((1 - (y + HY0) / HYR) * c.H), D = SHIP.D;
  for (let y = 0; y < c.H; y++) {
    const st = Math.floor(y / 4), col = WOOD[2 + (st * 7) % 3];
    c.R(0, y, c.W, 1, col);
    if (y % 4 === 0) c.R(0, y, c.W, 1, WOOD[1]);
    if (y % 4 === 1) for (let x = 0; x < c.W; x++) if (c.rnd() < .3) c.P(x, y, WOOD[5]);
    if (y % 4 === 3) for (let x = 0; x < c.W; x++) if (c.rnd() < .25) c.P(x, y, WOOD[1]);
  }
  for (let st = 0; st < c.H / 4; st++) { const off = (st * 13) % c.W; for (const x of [off, (off + 21) % c.W]) { c.R(x, st * 4, 1, 4, WOOD[0]); c.P(x + 1, st * 4 + 1, GOLDS[3]); c.P(x - 1, st * 4 + 2, GOLDS[2]); } }
  for (let x = 0; x < c.W; x++) if (c.rnd() < .08) { const y = Math.floor(c.rnd() * c.H); c.P(x, y, WOOD[0]); c.P(x + 1, y, WOOD[1]); }
  const r0 = row(D + .35), r1 = row(D - .2); // the painted wale: sea-blue with a gold running wave
  c.R(0, r0, c.W, r1 - r0, '#1f5f6e'); c.R(0, r0 + 1, c.W, 1, '#3a8a96'); c.R(0, r0, c.W, 1, '#0e1e2e'); c.R(0, r1 - 1, c.W, 1, '#0e1e2e');
  for (let x = 0; x < c.W; x += 5) { c.P(x, r0 + 3, GOLDS[3]); c.P(x + 1, r0 + 2, GOLDS[4]); c.P(x + 2, r0 + 3, GOLDS[3]); c.P(x + 3, r0 + 4, GOLDS[2]); }
  const w0 = row(D + 1.0); c.R(0, w0, c.W, 2, WOOD[0]); c.R(0, w0 - 1, c.W, 1, WOOD[5]); // the upper wale at the waist's rail
  const q0 = row(SHIP.Q + .25), q1 = row(SHIP.Q - .2); // the castle's red frieze with gold beads
  c.R(0, q0, c.W, q1 - q0, '#8a2a24'); c.R(0, q0, c.W, 1, '#c84a34'); c.R(0, q1 - 1, c.W, 1, '#3a0e16');
  for (let x = 1; x < c.W; x += 3) c.P(x, (q0 + q1) >> 1, GOLDS[3]);
  meander(c, row(SHIP.P + .2), '#1a2a4a', GOLDS[3], '#4a6a9a'); // the poop's gold meander on night blue
  const wl = row(.35), wb = row(-.05); // the waterline band, the tarred bottom
  c.R(0, wl, c.W, wb - wl, '#22302a'); for (let x = 0; x < c.W; x++) if (c.rnd() < .3) c.P(x, wl, '#4a6a4a');
  for (let y = wb; y < c.H; y++) for (let x = 0; x < c.W; x++) c.P(x, y, c.rnd() < .15 ? '#2a1c22' : '#1a1218');
}
const hullMat = () => texMat('ferryHull3', 40, 134, paintHull, { side: THREE.DoubleSide });
// deck planks running fore and aft: violet seams, butt joints, treenails, warm light worn into the middle of each plank,
// now and then a brass rivet
function paintDeck(c) {
  const P4 = ['#a87a4a', '#9a6e44', '#b4864e', '#946a42'];
  for (let x = 0; x < c.W; x++) { const pl = Math.floor(x / 4), col = P4[pl % 4]; c.R(x, 0, 1, c.H, col); if (x % 4 === 0) c.R(x, 0, 1, c.H, '#3a2230'); if (x % 4 === 2) for (let y = 0; y < c.H; y++) if (c.rnd() < .22) c.P(x, y, '#c89a5c'); }
  for (let pl = 0; pl < c.W / 4; pl++) { const y = (pl * 11) % c.H; c.R(pl * 4 + 1, y, 3, 1, '#3a2230'); c.P(pl * 4 + 2, (y + 2) % c.H, '#4a2a2a'); c.P(pl * 4 + 2, (y + c.H - 2) % c.H, '#4a2a2a'); }
  for (let i = 0; i < 40; i++) c.P(Math.floor(c.rnd() * c.W), Math.floor(c.rnd() * c.H), c.rnd() < .5 ? '#d8aa68' : '#6a4a3a');
  for (let i = 0; i < 3; i++) { const x = Math.floor(c.rnd() * 8) * 4 + 2, y = Math.floor(c.rnd() * c.H); c.P(x, y, GOLDS[3]); c.P(x, y + 1, GOLDS[1]); }
}
const deckMat = (rx = 1, ry = 1) => texMat('ferryDeck3', 32, 32, paintDeck, { rx, ry });
// the waterway along the bulwark's foot: a dark covering board with a gold bead on its inner edge
function paintMargin(c) { for (let y = 0; y < c.H; y++) { c.R(0, y, c.W, 1, y % 8 === 0 ? '#2a1824' : '#5a3428'); } c.R(0, 0, 2, c.H, GOLDS[2]); for (let y = 1; y < c.H; y += 3) c.P(0, y, GOLDS[4]); c.R(2, 0, 1, c.H, '#2a1824'); for (let y = 2; y < c.H; y += 6) c.P(4 + (y % 5), y, '#7a4c32'); }
const marginMat = () => texMat('ferryMargin', 8, 32, paintMargin, { side: THREE.DoubleSide });
// level planking for the castle's walls, the bulwarks' inner lining and the cabin
function paintWall(c) {
  for (let y = 0; y < c.H; y++) { c.R(0, y, c.W, 1, ['#6e4a2a', '#7a5432', '#664428', '#76502e'][Math.floor(y / 4) % 4]); if (y % 4 === 0) c.R(0, y, c.W, 1, '#2e1a26'); if (y % 4 === 1) for (let x = 0; x < c.W; x++) if (c.rnd() < .2) c.P(x, y, '#a07448'); }
  for (let st = 0; st < c.H / 4; st++) { const x = (st * 9) % c.W; c.R(x, st * 4, 1, 4, '#2e1a26'); c.P(x + 1, st * 4 + 2, GOLDS[3]); }
  for (let i = 0; i < 18; i++) c.P(Math.floor(c.rnd() * c.W), Math.floor(c.rnd() * c.H), '#8a6440');
}
const wallMat = (rx = 1, ry = 1) => texMat('ferryWall3', 32, 32, paintWall, { rx, ry });
const liningMat = () => texMat('ferryWall3', 32, 32, paintWall, { side: THREE.DoubleSide });
// the deck's inlay before the mainmast: a sixteen-rayed sun of light and dark woods in a gold ring (cut out round)
function paintRosette(c) {
  const R = c.W / 2;
  for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) {
    const dx = x + .5 - R, dy = y + .5 - R, d = Math.hypot(dx, dy) / R, a = (Math.atan2(dy, dx) / TAU + 1) % 1;
    if (d > 1) continue;
    if (d > .9) { c.P(x, y, d > .96 ? '#3a2230' : (x + y) % 5 ? GOLDS[3] : GOLDS[4]); continue; }
    if (d < .2) { c.P(x, y, d < .13 ? GOLDS[4] : GOLDS[2]); continue; }
    const ray = Math.floor(a * 16), along = (a * 16) % 1, edge = Math.abs(along - .5) * 2;
    c.P(x, y, edge > 1 - d * .9 ? (ray % 2 ? '#7a4e30' : '#c49a5c') : ray % 2 ? '#c49a5c' : '#7a4e30');
    if (Math.abs(d - .55) < .03) c.P(x, y, '#3a2230');
  }
}
// the mainsail: cream and red panels, the brails running down it, stitched seams, a hem with a gold bead, a gold sun on it
function paintSail(c) {
  for (let x = 0; x < c.W; x++) { const red = Math.floor(x / 6) % 2; c.R(x, 0, 1, c.H, red ? '#a63a2c' : '#e6dabc'); if (x % 6 === 0) c.R(x, 0, 1, c.H, red ? '#7a2420' : '#bfae8e'); }
  for (let y = 0; y < c.H; y += 8) for (let x = 0; x < c.W; x += 2) c.P(x, y, '#8a7a60');
  for (let x = 3; x < c.W; x += 8) for (let y = 1; y < c.H; y += 3) c.P(x, y, '#5a4030');
  c.R(0, 0, c.W, 1, '#6a5a44'); c.R(0, c.H - 2, c.W, 2, '#3a2a40'); for (let x = 1; x < c.W; x += 3) c.P(x, c.H - 2, GOLDS[3]);
  const cx = c.W / 2, cy = c.H / 2 - 1;
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) { const d = Math.hypot(x, y); if (d < 5.5) c.P(cx + x, cy + y, d < 3 ? GOLDS[4] : d < 4.5 ? GOLDS[3] : '#7a4a14'); else if (d < 8.5 && (Math.round(Math.atan2(y, x) / TAU * 12 + 12) % 2 === 0) && d > 6.2) c.P(cx + x, cy + y, GOLDS[3]); }
}
const sailMat = () => texMat('ferrySail3', 48, 32, paintSail, { side: THREE.DoubleSide });
// foam: broken white texels on clear, for the wake and the bow wave (cut-out)
function paintFoam(c) { for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) { const e = Math.abs(x - c.W / 2) / (c.W / 2), r = c.rnd(); if (r > .35 + e * .55) c.P(x, y, r > .85 ? '#ffffff' : r > .7 ? '#e4f2f8' : '#b8d8e8'); } }

// ---------------------------------------------------------------- geometry helpers
function hullGeo(nU = 104, nV = 16) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nU; i++) {
    const u = i / nU, z = -SHIP.L / 2 + u * SHIP.L;
    for (let j = 0; j <= nV; j++) { const [x, y] = hullPt(u, (j / nV * 2 - 1) * HP); pos.push(x, y, z); uv.push(u * 13, (y + HY0) / HYR); }
  }
  for (let i = 0; i < nU; i++) for (let j = 0; j < nV; j++) { const a = i * (nV + 1) + j, b = a + nV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // the transom: the stern's section closed flat (a fan from its middle), planked like the hull
  const c0 = pos.length / 3, mid = (botU(0) + topU(0)) / 2; pos.push(0, mid, -SHIP.L / 2); uv.push(0, (mid + HY0) / HYR);
  for (let j = 0; j <= nV; j++) { const [x, y] = hullPt(0, (j / nV * 2 - 1) * HP); pos.push(x, y, -SHIP.L / 2); uv.push(x / 4, (y + HY0) / HYR); if (j) idx.push(c0, c0 + j + 1, c0 + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const geoOf = (pos, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
// a flat strip at height y between z0 and z1 out to the hull at that height (less m): a deck. o.band: only the outer band of
// that width either side (the waterway)
function stripGeo(z0, z1, y, m = 0, n = 20, sx = 1.5, sz = 1.5, band = 0) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + (z1 - z0) * i / n, w = Math.max(.05, sideZ(z, y + .02) - m);
    if (!band) { pos.push(-w, y, z, w, y, z); uv.push(-w / sx, z / sz, w / sx, z / sz); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    else { const v = Math.max(0, w - band); pos.push(-w, y, z, -v, y, z, v, y, z, w, y, z); uv.push(1, z / sz, 0, z / sz, 0, z / sz, 1, z / sz); if (i) { const a = (i - 1) * 4; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5, a + 2, a + 6, a + 3, a + 3, a + 6, a + 7); } }
  }
  return geoOf(pos, uv, idx);
}
// the bulwark's inner lining on side sx, from yb up to just under the sheer, between z0 and z1
function liningGeo(z0, z1, yb, sx, n = 30) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + (z1 - z0) * i / n, tp = topU(uOf(z)) - .06;
    pos.push(sx * (sideZ(z, yb) - .07), yb, z, sx * (sideZ(z, tp) - .07), tp, z); uv.push(z / 2, yb / 2, z / 2, tp / 2);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  return geoOf(pos, uv, idx);
}
function beam(par, a, b, w, h, color, opts) {
  const A = V3(...a), B = V3(...b), m = box(par, w, h, A.distanceTo(B), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, opts);
  m.quaternion.setFromUnitVectors(V3(0, 0, 1), B.sub(A).normalize()); return m;
}
const Y = V3(0, 1, 0);
function rod(par, a, b, r, color, seg = 5, opts) {
  const A = V3(...a), B = V3(...b), m = tcyl(par, r, r, 1, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, seg, opts);
  m.scale.y = A.distanceTo(B); m.quaternion.setFromUnitVectors(Y, B.sub(A).normalize()); return m;
}
// a rope hanging between two points (a few straight pieces along a sag)
function swag(par, a, b, sag, r = .035, color = '#c8a870', n = 4) {
  let prev = a;
  for (let i = 1; i <= n; i++) { const u = i / n, p = [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - 4 * sag * u * (1 - u), lerp(a[2], b[2], u)]; rod(par, prev, p, r, color, 4, { noShadow: true }); prev = p; }
}
const dyn = (o) => { o.userData.dynamic = true; return o; };
function texBox(par, w, h, d, material, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; }
function amphora(par, x, y, z, s = 1, color = '#b4602e') {
  tcyl(par, .12 * s, .07 * s, .28 * s, color, x, y + .14 * s, z, 6); ball(par, .17 * s, color, x, y + .38 * s, z, 0).scale.y = 1.25;
  tcyl(par, .05 * s, .07 * s, .16 * s, color, x, y + .62 * s, z, 6); tcyl(par, .07 * s, .07 * s, .03 * s, '#8a4420', x, y + .7 * s, z, 6, { noShadow: true });
}
function crate(par, x, y, z, s = 1, ry = 0) {
  const g = pivot(par, x, y, z); g.rotation.y = ry;
  box(g, s, s * .8, s, '#8a6438', 0, s * .4, 0);
  for (const e of [-1, 1]) { box(g, s * 1.02, s * .1, .04, '#4a2c2a', 0, s * .4 + e * s * .28, s / 2); box(g, s * 1.02, s * .1, .04, '#4a2c2a', 0, s * .4 + e * s * .28, -s / 2); box(g, .04, s * .1, s * 1.02, '#4a2c2a', s / 2, s * .4 + e * s * .28, 0); box(g, .04, s * .1, s * 1.02, '#4a2c2a', -s / 2, s * .4 + e * s * .28, 0); }
  return g;
}
function barrel(par, x, y, z, s = 1) {
  tcyl(par, .3 * s, .3 * s, .8 * s, '#7a5430', x, y + .4 * s, z, 9); ball(par, .34 * s, '#7a5430', x, y + .4 * s, z, 1).scale.set(1, .9, 1);
  for (const h of [.12, .4, .68]) tcyl(par, .345 * s, .345 * s, .05 * s, '#3a3a48', x, y + h * s, z, 9, { noShadow: true });
}
function coil(par, x, y, z, s = 1) { for (let i = 0; i < 3; i++) { const t2 = new THREE.Mesh(new THREE.TorusGeometry(.28 * s - i * .05, .045, 4, 10), mat('#c8a870')); t2.rotation.x = HP; t2.position.set(x, y + .05 + i * .07, z); par.add(t2); } }
// a lantern: an iron cap and base, a glowing body (dynamic: it is lit at night), a gold finial; s its size
function lantern(par, x, y, z, s = 1) {
  cone(par, .2 * s, .2 * s, '#2a2632', x, y + .3 * s, z, 6); ball(par, .045 * s, GOLDS[3], x, y + .43 * s, z, 0, { noShadow: true });
  box(par, .3 * s, .05 * s, .3 * s, '#2a2632', x, y - .25 * s, z);
  const g = dyn(box(par, .22 * s, .42 * s, .22 * s, '#ffc860', x, y, z, { basic: true, noShadow: true }));
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(par, .03 * s, .46 * s, .03 * s, '#2a2632', x + dx * .12 * s, y, z + dz * .12 * s, { noShadow: true });
  return g;
}
// a window seen from outside: a dark frame, warm glass (lit), mullions, a gilded sill and lintel; on a wall facing (nx, nz)
function windowAt(par, x, y, z, w, h, ry = 0, o = {}) {
  const g = pivot(par, x, y, z); g.rotation.y = ry;
  box(g, w + .16, h + .16, .1, '#2a1824', 0, 0, 0);
  dyn(box(g, w, h, .06, o.glass || '#ffc860', 0, 0, .04, { basic: true, noShadow: true }));
  box(g, .05, h, .08, '#2a1824', 0, 0, .06, { noShadow: true }); box(g, w, .05, .08, '#2a1824', 0, h * .1, .06, { noShadow: true });
  box(g, w + .3, .08, .14, GOLDS[2], 0, -h / 2 - .1, .04); box(g, w + .26, .08, .12, GOLDS[3], 0, h / 2 + .1, .04);
  if (o.arch) { const a = tcyl(g, w / 2 + .08, w / 2 + .08, .1, GOLDS[3], 0, h / 2 + .1, 0, 10, { noShadow: true }); a.rotation.x = HP; a.scale.y = .9; }
  return g;
}

// ---------------------------------------------------------------- the ship model
// the deck cargo, ship-local, all of it against the bulwarks (round 33: the middle of the deck stays clear): what makeShip
// draws, and the colliders the moored ship and the crossing both use ({c: [x, z, r]} circles, {b: [x, z, hw, hd]} boxes)
const CARGO = (() => {
  const at = (z, sx, inset) => sx * (wIn(z) - inset);
  return [
    { kind: 'rack', sx: 1, z: 13.6 }, { kind: 'rack', sx: -1, z: 13.6 },
    { kind: 'crates', x: at(6, 1, .75), z: 6 }, { kind: 'crate', x: at(4.2, -1, .62), z: 4.2 },
    { kind: 'barrel', x: at(1.2, -1, .5), z: 1.2 }, { kind: 'barrel', x: at(2.3, -1, .5), z: 2.3 }, { kind: 'barrel', x: at(3.6, 1, .5), z: 3.6 },
    { kind: 'chest', x: at(8.5, -1, .34), z: 8.5 },
    { kind: 'coil', x: at(9.2, 1, .55), z: 9.2 }, { kind: 'coil', x: at(10, -1, .55), z: 10 }, { kind: 'coil', x: at(17, 1, .5), z: 17 },
  ];
})();
function cargoColliders() {
  const out = [];
  for (const C of CARGO) {
    if (C.kind === 'rack') out.push({ b: [C.sx * (wIn(C.z) - .6), C.z, .6, 1.75] });
    else if (C.kind === 'crates') out.push({ c: [C.x, C.z, .72] });
    else if (C.kind === 'crate') out.push({ c: [C.x, C.z, .6] });
    else if (C.kind === 'barrel') out.push({ c: [C.x, C.z, .42] });
    else if (C.kind === 'chest') out.push({ b: [C.x, C.z, .3, .74] });
  }
  out.push({ c: [0, SHIP.mast, .62] }, { c: [0, SHIP.fore, .35] });
  return out;
}
// o.docked: the sail is furled on the yard; else the sail is full and the pennant streams
function makeShip(o = {}) {
  const root = new THREE.Group(); root.name = 'ferryShip';
  const body = new THREE.Group(); root.add(body);
  const S = SHIP, D = S.D, Q = S.Q, P = S.P, Z0 = -S.L / 2, Z1 = S.L / 2;
  const hull = new THREE.Mesh(hullGeo(), hullMat()); hull.castShadow = hull.receiveShadow = true; body.add(hull);
  // the cap rail along the sheer (it steps up over the castle), gilt at the bow and over the castle; stanchions inside
  const NR = 104;
  for (const sx of [-1, 1]) for (let i = 0; i < NR; i++) {
    const u0 = i / NR, u1 = (i + 1) / NR, gilt = u0 < U_Q || i > NR - 8;
    beam(body, [sx * sideX(u0, topU(u0)) * .99, topU(u0) + .06, Z0 + u0 * S.L], [sx * sideX(u1, topU(u1)) * .99, topU(u1) + .06, Z0 + u1 * S.L], .28, .16, gilt ? GOLDS[3] : '#4a2c2a');
  }
  for (const sx of [-1, 1]) for (let z = S.zQ + .8; z < S.zB; z += 1.5) { const tp = topU(uOf(z)); box(body, .16, tp - D, .16, '#3a2230', sx * (sideZ(z, (tp + D) / 2) - .1), (tp + D) / 2, z); }
  // the bulwarks' inner lining (the hull's own planks face outward), and the waterway's covering board at their foot
  for (const sx of [-1, 1]) {
    const lw = new THREE.Mesh(liningGeo(S.zQ, S.zB + .6, D, sx), liningMat()); lw.receiveShadow = true; body.add(lw);
    const lq = new THREE.Mesh(liningGeo(S.zP, S.zQ + .2, Q, sx, 12), liningMat()); lq.receiveShadow = true; body.add(lq);
    const lp = new THREE.Mesh(liningGeo(Z0 + .4, S.zP + .2, P, sx, 10), liningMat()); body.add(lp);
  }
  // the main deck with its waterway, the quarterdeck, the poop deck
  const deck = new THREE.Mesh(stripGeo(S.zQ - .4, Z1 - .8, D, .02, 60), deckMat()); deck.receiveShadow = true; body.add(deck);
  const wway = new THREE.Mesh(stripGeo(S.zQ - .1, Z1 - 1.2, D + .012, .02, 60, 1.5, 1.5, .5), marginMat()); wway.receiveShadow = true; body.add(wway);
  const qd = new THREE.Mesh(stripGeo(S.zP - .2, S.zQ, Q, .02, 16), deckMat()); qd.receiveShadow = true; qd.castShadow = true; body.add(qd);
  body.add(Object.assign(new THREE.Mesh(stripGeo(S.zP, S.zQ - .1, Q + .012, .02, 16, 1.5, 1.5, .45), marginMat()), { receiveShadow: true }));
  const pd = new THREE.Mesh(stripGeo(Z0 + .2, S.zP + .1, P, .02, 16), deckMat()); pd.receiveShadow = true; pd.castShadow = true; body.add(pd);
  // the sun inlaid in the deck before the mainmast
  { const r = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), texMat('ferryRosette', 48, 48, paintRosette, { cut: true })); r.rotation.x = -HP; r.position.set(0, D + .014, -1.6); r.receiveShadow = true; body.add(r); }
  // the castle's front wall at zQ: the cabin door in the middle (with a gilt pediment), lit windows along it, lanterns by the door,
  // pilasters at the corners
  const fw = sideZ(S.zQ, Q) * 2;
  texBox(body, fw, Q - D, .26, wallMat(fw / 2, (Q - D) / 2), 0, (D + Q) / 2, S.zQ - .13);
  box(body, fw + .1, .2, .34, GOLDS[2], 0, Q - .05, S.zQ - .1); // the gilt string course under the quarterdeck's edge
  box(body, 1.5, 2.15, .1, '#2a1824', 0, D + 1.07, S.zQ + .02); box(body, 1.2, 1.95, .06, '#5a3a22', 0, D + .97, S.zQ + .06);
  for (const y of [.55, 1.35]) box(body, 1.1, .07, .03, '#2a1824', 0, D + y, S.zQ + .1);
  ball(body, .06, GOLDS[3], .42, D + 1, S.zQ + .12, 0, { noShadow: true });
  { const pd2 = pivot(body, 0, D + 2.2, S.zQ + .08); box(pd2, 1.9, .14, .16, GOLDS[3], 0, 0, 0); for (const sx of [-1, 1]) { const r = box(pd2, 1.05, .1, .14, GOLDS[2], sx * .46, .2, 0); r.rotation.z = -sx * .38; } ball(pd2, .1, GOLDS[4], 0, .4, .02, 0, { noShadow: true }); }
  for (const sx of [-1, 1]) for (const x of [1.6, 3.1]) windowAt(body, sx * x, D + 1.35, S.zQ + .03, .5, .5, 0, { arch: true });
  for (const sx of [-1, 1]) { lantern(body, sx * 1.05, D + 1.95, S.zQ + .32, .9); box(body, .06, .06, .3, '#2a2632', sx * 1.05, D + 2.25, S.zQ + .16); }
  for (const sx of [-1, 1]) for (const x of [.95, fw / 2 - .25]) box(body, .22, Q - D, .1, '#5a3428', sx * x, (D + Q) / 2, S.zQ + .02);
  // the rail along the quarterdeck's front edge, open over the stairs, gilded balusters
  for (const sx of [-1, 1]) { beam(body, [sx * .1, Q + .9, S.zQ + .05], [sx * (STAIR.x0 - .05), Q + .9, S.zQ + .05], .14, .12, GOLDS[3]); for (let x = .3; x < STAIR.x0; x += .4) { tcyl(body, .055, .07, .82, '#5a3428', sx * x, Q + .42, S.zQ + .05, 6); ball(body, .07, GOLDS[2], sx * x, Q + .5, S.zQ + .05, 0, { noShadow: true }); } }
  // the stairs up, both sides: treads with gilt nosing, risers, a stringer and a handrail on the inner side
  for (const sx of [-1, 1]) {
    const x0 = STAIR.x0, x1 = wIn(S.zQ + 2) + .3, n = 12, run = STAIR.z0 - S.zQ, rise = Q - D;
    for (let i = 0; i < n; i++) {
      const z = STAIR.z0 - (i + .5) * run / n, y = D + (i + 1) * rise / n;
      box(body, x1 - x0, .1, run / n + .02, '#a07448', sx * (x0 + x1) / 2, y - .05, z);
      box(body, x1 - x0, .04, .05, GOLDS[2], sx * (x0 + x1) / 2, y - .02, z + run / n / 2 - .01, { noShadow: true });
      box(body, x1 - x0, (i + 1) * rise / n, .05, '#4a2c2a', sx * (x0 + x1) / 2, D + (i + 1) * rise / n / 2, z + run / n / 2 - .02);
    }
    beam(body, [sx * x0, D + .05, STAIR.z0], [sx * x0, Q, S.zQ], .12, .36, '#4a2c2a');
    beam(body, [sx * (x0 - .05), D + .98, STAIR.z0 - .3], [sx * (x0 - .05), Q + .9, S.zQ], .11, .11, GOLDS[3]);
    for (const k of [.12, .38, .64, .9]) { const z = lerp(STAIR.z0 - .3, S.zQ, k), y = lerp(D + .98, Q + .9, k); tcyl(body, .05, .06, .92, '#4a2c2a', sx * (x0 - .05), y - .46, z, 5); }
  }
  // the poop house's front wall at zP (the great cabin under the poop deck): a door, two lit windows, lanterns, the rail
  // above with gilded balusters, and the tiller coming out under it to the helm
  {
    const pw = sideZ(S.zP, P) * 2;
    texBox(body, pw, P - Q, .24, wallMat(pw / 2, (P - Q) / 2), 0, (Q + P) / 2, S.zP - .12);
    box(body, pw + .1, .18, .3, GOLDS[2], 0, P - .05, S.zP - .1);
    box(body, 1.2, 1.9, .1, '#2a1824', 0, Q + .95, S.zP + .02); box(body, .95, 1.75, .06, '#5a3a22', 0, Q + .88, S.zP + .06); ball(body, .05, GOLDS[3], .32, Q + .9, S.zP + .1, 0, { noShadow: true });
    for (const sx of [-1, 1]) { windowAt(body, sx * 2.1, Q + 1.25, S.zP + .03, .7, .75, 0, { arch: true }); windowAt(body, sx * 3.9, Q + 1.25, S.zP + .03, .55, .7, 0); lantern(body, sx * .95, Q + 1.85, S.zP + .3, .85); }
    beam(body, [-pw / 2 + .2, P + .9, S.zP + .05], [pw / 2 - .2, P + .9, S.zP + .05], .14, .12, GOLDS[3]);
    for (let x = -pw / 2 + .45; x < pw / 2 - .3; x += .42) { tcyl(body, .055, .07, .82, '#5a3428', x, P + .42, S.zP + .05, 6); ball(body, .07, GOLDS[2], x, P + .5, S.zP + .05, 0, { noShadow: true }); }
    beam(body, [0, Q + .85, S.zP], [0, Q + .78, S.zP + 2.8], .16, .16, '#6a4a2c'); ball(body, .12, GOLDS[3], 0, Q + .78, S.zP + 2.85, 0); // the tiller
    for (const sx of [-1, 1]) { box(body, .7, .5, .5, '#5a3a20', sx * (wInQ(S.zP + 1.5) - .4), Q + .25, S.zP + 1.5); coil(body, sx * (wInQ(S.zP + 3.4) - .4), Q, S.zP + 3.4, .9); }
  }
  // the stern: the transom's windows (the cabin's below, the great cabin's above behind a balcony gallery), the gilded sun
  // over them, three great lanterns on the taffrail, the quarter galleries, the rudder
  {
    const zt = Z0 - .04, wAt = (y) => sideX(0, y);
    // the counter: dark panels framed in gold under the windows
    for (let k = -3; k <= 3; k++) if (k) box(body, .1, P - D - .6, .1, GOLDS[2], k * wAt(Q) / 3.6, (D + P) / 2 - .3, zt - .02);
    // the lower row: the cabin's four windows
    for (const x of [-2.4, -.8, .8, 2.4]) windowAt(body, x, D + 1.05, zt, .62, .7, Math.PI, { arch: true });
    // the balcony gallery: its floor on carved brackets, gilded balusters and rail, the great cabin's five windows behind
    const bw = wAt(Q + .4) * 2 - .4, by = Q + .3;
    box(body, bw, .14, 1, '#5a3428', 0, by, Z0 - .5); box(body, bw + .1, .08, .08, GOLDS[3], 0, by - .07, Z0 - 1);
    for (let x = -bw / 2 + .3; x < bw / 2; x += 1.2) { const k = box(body, .14, .5, .7, '#4a2c2a', x, by - .35, Z0 - .4); k.rotation.x = -.6; }
    for (let x = -bw / 2 + .15; x <= bw / 2 - .1; x += .32) { tcyl(body, .045, .06, .78, '#5a3428', x, by + .46, Z0 - .95, 6); ball(body, .06, GOLDS[2], x, by + .5, Z0 - .95, 0, { noShadow: true }); }
    beam(body, [-bw / 2, by + .88, Z0 - .97], [bw / 2, by + .88, Z0 - .97], .12, .1, GOLDS[3]);
    for (const sx of [-1, 1]) beam(body, [sx * bw / 2, by + .88, Z0 - .97], [sx * bw / 2, by + .88, Z0], .12, .1, GOLDS[3]);
    for (const x of [-3.2, -1.6, 0, 1.6, 3.2]) windowAt(body, x, Q + 1.3, zt, .78, 1.05, Math.PI, { arch: true });
    // the gilded sun of Helios over the windows, rays and all, on a dark blue panel
    box(body, 3.2, 1.1, .08, '#1a2a4a', 0, P - .55, zt - .03);
    const sun = pivot(body, 0, P - .5, zt - .1); sun.rotation.x = HP;
    tcyl(sun, .44, .44, .1, GOLDS[3], 0, 0, 0, 14); tcyl(sun, .3, .3, .12, GOLDS[4], 0, 0, 0, 12, { noShadow: true });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = box(sun, .1, .08, i % 2 ? .34 : .5, GOLDS[3], Math.sin(a) * .66, 0, Math.cos(a) * .66, { noShadow: true }); r.rotation.y = a; }
    // the taffrail's carved crest and the three great lanterns on it
    const ty = topU(0) + .15;
    { // a low gilt arch along the taffrail, a scroll ball at each end
      let prev = null;
      for (let i = 0; i <= 8; i++) { const f = i / 8 * 2 - 1, pt = [f * 2.3, ty + .05 + .4 * (1 - f * f), Z0 + .12]; if (prev) beam(body, prev, pt, .2, .18, GOLDS[3]); prev = pt; }
      for (const sx of [-1, 1]) ball(body, .17, GOLDS[4], sx * 2.35, ty + .05, Z0 + .12, 0);
    }
    tcyl(body, .1, .12, 1.3, GOLDS[2], 0, ty + .65, Z0 + .3, 6); const gl0 = lantern(body, 0, ty + 1.65, Z0 + .3, 1.9);
    for (const sx of [-1, 1]) { const lx = sx * (wAt(P) - .55); tcyl(body, .08, .1, .9, GOLDS[2], lx, ty + .45, Z0 + .45, 6); lantern(body, lx, ty + 1.25, Z0 + .45, 1.35); }
    void gl0;
    // the quarter galleries: a box of windows hung out on each side of the poop, a little dome over it, a finial under it
    for (const sx of [-1, 1]) {
      const z0 = Z0 + .7, z1 = Z0 + 4.4, zm = (z0 + z1) / 2, y0 = Q + .35, y1 = P - .15, xo = sideZ(zm, (y0 + y1) / 2) + .35;
      box(body, .8, y1 - y0, z1 - z0, '#5a3428', sx * xo, (y0 + y1) / 2, zm);
      box(body, .9, .14, z1 - z0 + .2, GOLDS[3], sx * xo, y1 + .02, zm); box(body, .9, .14, z1 - z0 + .2, GOLDS[2], sx * xo, y0 - .02, zm);
      for (const z of [zm - 1.15, zm, zm + 1.15]) windowAt(body, sx * (xo + .41), (y0 + y1) / 2 + .05, z, .62, .9, sx * HP);
      const dome = ball(body, .9, '#2a3a5a', sx * (xo - .1), y1 + .08, zm, 1); dome.scale.set(.6, .55, 1.9);
      cone(body, .24, .7, GOLDS[3], sx * xo, y0 - .45, zm, 6).rotation.x = Math.PI;
    }
    // the rudder on the sternpost: a tall blade with gilt pintles
    const rTop = D + .55;
    box(body, .3, rTop + 2.6, 1.2, '#6a4430', 0, (rTop - 2.6) / 2, Z0 - .55);
    box(body, .34, .16, 1.26, GOLDS[2], 0, rTop, Z0 - .55, { noShadow: true });
    for (const y of [-1.4, -.2, 1, 2.2]) if (y < rTop - .3) box(body, .4, .1, .45, GOLDS[2], 0, y, Z0 - .15, { noShadow: true });
  }
  // the bow: the stem rising and curling out, gilded at its tip; a painted eye either side; the anchor at the cathead
  {
    let prev = [0, topU(1) - .4, Z1 - .2];
    for (let k = 1; k <= 6; k++) { const a = -HP + k * .45, R = 1.8, pt = [0, topU(1) - .4 + 1.8 + R * Math.sin(a), Z1 - .2 + R * Math.cos(a) * .9 + .5]; beam(body, prev, pt, .42, .42, k > 4 ? GOLDS[3] : '#4a2c2a'); prev = pt; }
    ball(body, .26, GOLDS[4], prev[0], prev[1], prev[2], 0);
    for (const sx of [-1, 1]) {
      const z = Z1 - 3.6, u = uOf(z), w = sideX(u, D + .25) + .02, dw = (sideX(u + .01, D + .25) - sideX(u - .01, D + .25)) / (.02 * S.L), e = pivot(body, sx * w, D + .25, z); e.rotation.y = Math.atan2(sx, -dw);
      box(e, 1.5, .76, .04, '#f2ece0', 0, 0, 0, { noShadow: true }); box(e, .6, .6, .04, '#151018', .08, 0, .02, { noShadow: true }); box(e, .2, .2, .03, '#3ad0c0', .12, .1, .04, { noShadow: true }); box(e, 1.56, .14, .03, '#151018', 0, .4, .03, { noShadow: true });
    }
    box(body, .75, 1.05, .27, '#7a7a88', 3.4, D - .3, Z1 - 2.6); rod(body, [3.4, D + .25, Z1 - 2.6], [2.9, topU(.95) + .05, Z1 - 3], .05, '#c8a870');
  }
  // along the waist, outside: round shields hung on the bulwark (night blue with a bronze rim and a pale crescent, V's own)
  for (const sx of [-1, 1]) for (let z = -6; z <= 18; z += 4) { if (Math.abs(z - SHIP.plankZ) < 1.6) continue; // (clear of the gangway)
    const y = D + .45, x = sx * (sideZ(z, y) + .04), sh = pivot(body, x, y, z); sh.rotation.z = -sx * HP;
    tcyl(sh, .5, .5, .07, '#22223a', 0, 0, 0, 12); tcyl(sh, .54, .54, .05, GOLDS[2], 0, -.01, 0, 12, { noShadow: true });
    ball(sh, .13, GOLDS[3], 0, .05, 0, 0, { noShadow: true }).scale.y = .5; const cr = box(sh, .1, .03, .5, '#e6dcc4', .22, .04, 0, { noShadow: true }); cr.rotation.y = .3;
  }
  // lanterns on posts along the rails
  for (const sx of [-1, 1]) for (const z of [.4, 12]) { const x = sx * (railX(z) - .15), y = topU(uOf(z)) + .1; tcyl(body, .06, .08, .8, '#3a2230', x, y + .4, z, 5); lantern(body, x, y + 1.05, z, .9); }
  // the masts: the mainmast with its yard and sail, the foremast (artemon) leaning out over the bow
  const MX = S.mast, mh = D + 24, SW = 20, SH = 14;
  tcyl(body, .34, .46, mh - D + .2, '#6a4a2c', 0, (mh + D) / 2, MX, 10);
  for (const y of [D + 1.6, D + 6, D + 12]) tcyl(body, .5, .5, .14, GOLDS[2], 0, y, MX, 10, { noShadow: true }); // its bronze hoops
  box(body, 1.2, .6, 1.2, '#5a3a20', 0, D + .3, MX); for (const sx of [-1, 1]) box(body, .14, .14, 1.3, GOLDS[3], sx * .6, D + .6, MX, { noShadow: true });
  tcyl(body, .45, .45, .7, GOLDS[3], 0, mh - .3, MX, 10); cone(body, .32, .7, GOLDS[4], 0, mh + .4, MX, 6);
  box(body, 1.4, .5, 1.4, '#5a3a20', 0, mh - 3, MX); // the masthead's lookout platform
  const yardY = D + 21, yardW = SW + 1.4;
  rod(body, [-yardW / 2, yardY, MX + .45], [yardW / 2, yardY, MX + .45], .18, '#6a4a2c', 6);
  for (const sx of [-1, 1]) { rod(body, [0, mh - .7, MX], [sx * yardW / 2, yardY + .15, MX + .45], .04, '#c8a870', 3, { noShadow: true }); for (const z of [-3.5, MX, 8.5]) rod(body, [0, mh - 1.2, MX], [sx * railX(z) * .97, topU(uOf(z)) + .12, z], .04, '#3a2a1c', 3, { noShadow: true }); }
  rod(body, [0, mh - .6, MX], [0, topU(1) + 2.2, Z1 + .5], .05, '#3a2a1c', 3, { noShadow: true });
  rod(body, [0, mh - .6, MX], [0, P + .9, S.zP + .3], .05, '#3a2a1c', 3, { noShadow: true });
  const sail = dyn(pivot(body, 0, yardY, MX + .65));
  const sg = new THREE.PlaneGeometry(SW, SH, 10, 8); sg.translate(0, -SH / 2, 0);
  const sailMesh = new THREE.Mesh(sg, sailMat()); sailMesh.castShadow = true; sail.add(sailMesh);
  const sailBase = Float32Array.from(sg.attributes.position.array);
  const furl = dyn(pivot(body, 0, yardY - .35, MX + .65)); tcyl(furl, .46, .46, SW, '#e6dabc', 0, 0, 0, 8).rotation.z = HP; for (let x = -SW / 2 + .6; x <= SW / 2 - .5; x += 1.9) tcyl(furl, .49, .49, .1, '#8a6a46', x, 0, 0, 8, { noShadow: true }).rotation.z = HP;
  sail.visible = !o.docked; furl.visible = !!o.docked;
  if (!o.docked) for (const sx of [-1, 1]) rod(body, [sx * (SW / 2 - .2), yardY - SH + .1, MX + 2.4], [sx * railX(-6) * .97, topU(uOf(-6)) + .12, -6], .04, '#c8a870', 3, { noShadow: true });
  // the foremast and its small sail
  const fb = [0, D + .1, S.fore], ft = [0, topU(.88) + 9.6, S.fore + 5];
  rod(body, fb, ft, .22, '#6a4a2c', 7); box(body, .8, .5, .8, '#5a3a20', 0, D + .25, S.fore);
  rod(body, [-3.8, ft[1] - .8, ft[2] - .4], [3.8, ft[1] - .8, ft[2] - .4], .1, '#6a4a2c', 5);
  const fsail = dyn(pivot(body, 0, ft[1] - .8, ft[2] - .2)); const fsg = new THREE.PlaneGeometry(7.2, 5.4, 4, 3); fsg.translate(0, -2.7, 0);
  const fsMesh = new THREE.Mesh(fsg, sailMat()); fsMesh.castShadow = true; fsail.add(fsMesh); fsail.rotation.x = -.42; fsail.visible = !o.docked;
  const fsBase = Float32Array.from(fsg.attributes.position.array);
  // the mizzen on the quarterdeck: a short mast with a furled lateen yard (a carrack's third mast)
  { const mz = S.zP + 4.6; tcyl(body, .2, .28, 9.5, '#6a4a2c', 0, Q + 4.7, mz, 8); tcyl(body, .32, .32, .12, GOLDS[2], 0, Q + 1.4, mz, 8, { noShadow: true }); cone(body, .2, .45, GOLDS[4], 0, Q + 9.7, mz, 6);
    const ly = rod(body, [0, Q + 3.2, mz + 4.2], [0, Q + 9, mz - 3.6], .1, '#6a4a2c', 5); void ly; rod(body, [0, Q + 3.6, mz + 3.6], [0, Q + 8.6, mz - 3], .26, '#e6dabc', 6); }
  // the pennant at the masthead
  const pen = dyn(pivot(body, 0, mh + .15, MX)); const pg = new THREE.PlaneGeometry(4, .8, 6, 1); pg.translate(-2, 0, 0);
  const penMesh = new THREE.Mesh(pg, mat('#2fb0a0', { emissive: '#0a2a26' })); penMesh.material.side = THREE.DoubleSide; pen.add(penMesh); const penBase = Float32Array.from(pg.attributes.position.array);
  // on deck: the cargo hatch lying flush (a grating to walk over, framed in gold), and the cargo against the bulwarks
  box(body, 3.4, .06, 3.2, '#4a2c2a', 0, D + .03, 10.4, { noShadow: true });
  for (let x = -1.4; x <= 1.41; x += .4) box(body, .08, .03, 2.9, '#2a1824', x, D + .07, 10.4, { noShadow: true });
  for (let z = 9.1; z <= 11.71; z += .4) box(body, 3.1, .03, .08, '#2a1824', 0, D + .07, z, { noShadow: true });
  for (const sx of [-1, 1]) { box(body, .1, .04, 3.3, GOLDS[3], sx * 1.68, D + .07, 10.4, { noShadow: true }); box(body, 3.46, .04, .1, GOLDS[3], 0, D + .07, 10.4 + sx * 1.58, { noShadow: true }); }
  for (const C of CARGO) {
    if (C.kind === 'rack') { const x = C.sx * (wIn(C.z) - 1.05); box(body, .2, .55, 3.4, '#5a3a20', x, D + .28, C.z); for (let i = 0; i < 7; i++) amphora(body, C.sx * (wIn(C.z) - .5 - (i % 2) * .3), D, C.z - 1.45 + i * .48, .95, i % 2 ? '#b4602e' : '#a8542a'); }
    else if (C.kind === 'crates') { crate(body, C.x, D, C.z, .95, .15); crate(body, C.x + .05, D + .76, C.z + .05, .65, -.3); crate(body, C.x, D, C.z - 1.1, .7, .1); }
    else if (C.kind === 'crate') crate(body, C.x, D, C.z, .85, -.15);
    else if (C.kind === 'barrel') barrel(body, C.x, D, C.z, .95);
    else if (C.kind === 'chest') { const g = pivot(body, C.x, D, C.z); g.rotation.y = HP; box(g, 1.45, .58, .55, '#6a4a2c', 0, .29, 0); box(g, 1.5, .1, .6, GOLDS[3], 0, .6, 0); }
    else if (C.kind === 'coil') coil(body, C.x, D, C.z, 1.1);
  }
  const glows = [];
  body.traverse((m) => { if (m.isMesh && m.material?.color && m.material.isMeshBasicMaterial && m.userData.dynamic) glows.push(m); });
  bakeProp(body);
  const ship = {
    root, body, sail, sailMesh, sailBase, fsMesh, fsBase, pen, penMesh, penBase, glows, t: Math.random() * 10, SW, SH, yardY,
    lampsLocal: [{ x: 0, y: topU(0) + 1.8, z: Z0 - .6, color: '#ffb860', r: 24, i: 3 }, { x: 0, y: D + 2.2, z: S.zQ + 1, color: '#ffb860', r: 16, i: 2.2 }, { x: 0, y: Q + 2, z: S.zP + 1, color: '#ffb860', r: 14, i: 2 }],
    update(dt, k = 1) { // k: 0 moored .. 1 full sail
      ship.t += dt; const tt = ship.t;
      body.rotation.z = Math.sin(tt * .45) * (.006 + .009 * k); body.rotation.x = Math.sin(tt * .33 + 1) * (.003 + .004 * k);
      if (sail.visible) {
        const P2 = sailMesh.geometry.attributes.position, B = sailBase, bil = .8 + k * 1.8;
        for (let i = 0; i < P2.count; i++) { const x = B[i * 3], yy = B[i * 3 + 1], u = x / SW + .5, v = -yy / SH; P2.setZ(i, (bil * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.1)) * (1 + Math.sin(tt * 1.8 + u * 3) * .05)) + Math.sin(tt * 4 + u * 6 + v * 4) * .06); }
        P2.needsUpdate = true; sailMesh.geometry.computeVertexNormals();
        const F = fsMesh.geometry.attributes.position, FB = fsBase;
        for (let i = 0; i < F.count; i++) { const x = FB[i * 3], yy = FB[i * 3 + 1], u = x / 7.2 + .5, v = -yy / 5.4; F.setZ(i, (.4 + .55 * k) * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v)) + Math.sin(tt * 4.5 + u * 5) * .04); }
        F.needsUpdate = true; fsMesh.geometry.computeVertexNormals();
      }
      const PP = penMesh.geometry.attributes.position, PB = penBase;
      for (let i = 0; i < PP.count; i++) { const x = PB[i * 3], a = -x / 4; PP.setZ(i, Math.sin(tt * 6 + a * 5) * .35 * a); PP.setY(i, PB[i * 3 + 1] * (1 - a * .7) - a * .25); }
      PP.needsUpdate = true;
      pen.rotation.y = k > .5 ? Math.PI * .5 + Math.sin(tt * .7) * .2 : Math.PI * .5 + .6 + Math.sin(tt * .5) * .4; // streams aft under way
    },
  };
  ship.update(0, o.docked ? 0 : 1);
  return ship;
}

// ---------------------------------------------------------------- the captain and the crew
function makeCaptain() {
  const SK = '#b47a50', TUN = '#2a4a6e', CL = '#8a2a24';
  const r = humanoid({ skin: SK, top: TUN, bottom: TUN, legs: SK, boots: '#4a3020', eyes: '#2a3a4a', brow: '#d8d0c0', lips: '#8a5040' });
  hairCap(r, '#d8d0c0', { h: .6 });
  beard(r, '#e0d8c8', .26, 1.1);
  chiton(r, TUN, { y0: .3, y1: -.5, top: .24, trim: '#e0b048' });
  chlamys(r, CL, '#e0b048', .7);
  belt(r, '#6a4a2c', .12, '#e0b048', .06);
  sandals(r, '#4a3020', '#6a4428');
  pilos(r, '#4a3828');
  return finish(bakeRig(r));
}

// ---------------------------------------------------------------- ports: berths, and where each ferry sails
// called by poi.js planDock for each dock as it is laid out (before the harbour round it): where the ferry lies along
// the pier (deep water all along her keel, either side), the walkable decks of the pier, the gangplank and her main
// deck, and the lots the harbour must keep clear of. Returns the berth, or null where no ship fits.
export function ferryBerth(g, d, addLot) {
  const a = d.ang, len = d.len, sx = Math.sin(a), sz = Math.cos(a), rx = d.x - sx * (len - 1), rz = d.z - sz * (len - 1);
  const at = (lx, lz) => { const [x, z] = turn(lx, lz, a); return { x: rx + x, z: rz + z }; };
  const fits = (side, zc, lat) => {
    for (let i = 0; i <= 20; i++) {
      const u = i / 20, lz = zc - SHIP.L / 2 + u * SHIP.L, w = hwU(u);
      for (const k of [-1, -.5, 0, .5, 1]) { const q = at(side * lat + k * w, lz); if (T.heightAt(q.x, q.z) > -.22) return false; } // (harbours are shallow: she only needs water under her)
    }
    return true;
  };
  let B = null;
  // round 33: she is longer than any pier, so she lies with her stern half off the pier's end where she must; the gangplank
  // comes aboard wherever her main deck lies along the pier (gz, ship-local: as far aft as the pier allows). The far side
  // of the pier first (the rowing boat is moored on the near one, vehicles.js); on the boat's side keep the gangplank clear
  // of it. Further out from the pier only where the water beside it is too shallow
  // Where no berth along the pier has the water, she lies out past its end and a jetty on piles runs on from the pier to
  // her gangplank (ext: how far it reaches, in the pier's own lengthwise metres)
  const boatZ = len - 3, gzMin = STAIR.z0 + 1.5, gzMax = SHIP.zB - 6;
  const gzFor = (zc) => { const lo = 2 - zc, hi = len - 1.5 - zc; const gz = Math.max(gzMin, Math.min(gzMax, Math.max(lo, Math.min(hi, SHIP.plankZ)))); return gz >= lo && gz <= hi ? gz : null; };
  const zcs = []; for (let k = 0; k <= 34; k += 2) zcs.push(len + 6 + k, len + 5 - k);
  for (const lat of [SHIP.lat, SHIP.lat + 2, SHIP.lat + 4]) {
    for (const side of [-1, 1]) { for (const zc of zcs) { const gz = gzFor(zc); if (gz != null && (side < 0 || Math.abs(zc + gz - boatZ) > 3.2) && fits(side, zc, lat)) { B = { side, zc, gz, lat, ext: 0 }; break; } } if (B) break; }
    if (B) break;
  }
  if (!B) for (let zc = len + 8; zc <= len + 70 && !B; zc += 3) for (const lat of [SHIP.lat, SHIP.lat + 3, SHIP.lat + 6]) {
    for (const side of [-1, 1]) if (fits(side, zc, lat)) { const gz = gzMin; B = { side, zc, gz, lat, ext: zc + gz + 1.2 - len }; break; }
    if (B) break;
  }
  if (!B) return null;
  const { side, zc, gz, lat, ext } = B, ps = -side; // ps: the side of the ship that faces the pier (ship-local x)
  const c = at(side * lat, zc);
  // ship-local (x, z) to world
  const W = (x, z) => at(side * lat + x, zc + z);
  const berth = { place: d.place, name: d.name, ang: a, side, ps, zc, gz, lat, ext, x: c.x, z: c.z, W, dock: d };
  const pw = SHIP.pierW;
  // the gangway (round 33: solid, cleated, railed, Roy "it looked half see-through"), lateral s from the pier's axis toward
  // the ship: its foot lies on the pier's planks (s0), it climbs to the bulwark's top (sR, the rail) at `top`, a little
  // platform over the rail, then four steps down inboard to the main deck (sS). Laid before the pier's deck so its foot
  // rises from the planks without a step (the first deck wins)
  const s0 = pw - .45, sR = lat - railX(gz), top = topU(uOf(gz)) + .12, sP = sR + .45, sS = sR + 1.45, sc = (s0 + sS) / 2, gm = at(side * sc, zc + gz);
  berth.plank = { s0, sR, sP, sS, top, hw: .8 };
  T.addDeck({ x: gm.x, z: gm.z, hw: .8, hd: (sS - s0) / 2, rot: -(a + side * HP), y: (lz) => { const s = sc + lz; return s < sR - .25 ? .5 + clamp01((s - s0) / (sR - .25 - s0)) * (top - .5) : s < sP ? top : top + (SHIP.D - top) * clamp01((s - sP) / (sS - sP)); } });
  // the walkable pier (the dock's own planks, y .5; round 33: twice as wide, SHIP.pierW): she walks out on it instead of wading
  const pm = at(0, len / 2 - .5);
  T.addDeck({ x: pm.x, z: pm.z, hw: pw, hd: len / 2 + .5, rot: -a, y: () => .5 });
  // the jetty on from the pier's end to her gangplank, where she lies out past it (as wide as the pier)
  if (ext > 0) { const jm = at(0, len - .5 + (ext + .5) / 2); T.addDeck({ x: jm.x, z: jm.z, hw: pw, hd: (ext + .5) / 2 + .2, rot: -a, y: () => .5 }); }
  // her main deck (the stern castle and the bow are walled off by colliders)
  T.addDeck({ x: c.x, z: c.z, hw: SHIP.HW, hd: SHIP.L / 2, rot: -a, y: (lz, lx) => (lz > SHIP.zQ && lz < SHIP.zB + .4 && Math.abs(lx) < wIn(lz) + .3 ? SHIP.D : null) });
  for (let s = 1.5; s < len + ext; s += 2.4) for (const k of [-1.2, 1.2]) { const q = at(k, s); g.world.addSurface?.(q.x, q.z, 1.5, 'wood'); }
  for (let z = SHIP.zQ; z <= SHIP.zB; z += 4) for (const x of [-3.6, 3.6]) { const q = W(x, z); g.world.addSurface?.(q.x, q.z, 4.2, 'wood'); }
  // the harbour keeps its piers and moored ships off her berth
  if (addLot) {
    for (let z = -SHIP.L / 2; z <= SHIP.L / 2 + 2; z += 4) { const q = W(0, z); addLot({ x: q.x, z: q.z, rad: Math.max(3, hwZ(z)) + 1.2, type: 'ferry-block' }); }
    for (let s = len; s < len + ext; s += 3) { const q = at(0, s); addLot({ x: q.x, z: q.z, rad: pw + 1, type: 'ferry-block' }); }
  }
  // round 33 (Roy): the captain waits on the pier, at the gangway's foot (on its shore side, by the ship's edge of the pier),
  // turned toward the town she comes from; the ship's deck has no one standing on it
  const cl = { x: ps * (lat - (pw - .75)), z: gz - 1.8 };
  berth.capLocal = cl; berth.cap = W(cl.x, cl.z);
  berth.capFace = a + Math.PI; // (looking along the pier at the town)
  berth.arrive = at(0, zc + gz - .2); berth.arriveFace = a + Math.PI; // where a voyage to this port ends: on the pier by the gangplank, facing the town
  berth.rails = pierRails(berth);
  return berth;
}
// round 33 (Roy: "she must not be able to fall off the pier into the water"): rope railings along both edges of the pier (and
// the jetty) and across its end, open only at the gangway's foot. Ship-local segments {a: [x, z], b: [x, z], gap?}: the
// posts and ropes makeShip's berth draws, and the colliders berthColliders lays along them
function pierRails(B) {
  const len = B.dock.len, pw = SHIP.pierW - .1, zc = B.zc, ax = B.ps * B.lat, near = ax - B.ps * pw, far = ax + B.ps * pw;
  const z0 = 1.6 - zc, z1 = (B.ext > 0 ? len + B.ext + .2 : len) - zc - .12, g0 = B.gz - .95, g1 = B.gz + .95, out = [];
  out.push({ a: [far, z0], b: [far, z1] }, { a: [far, z1], b: [near, z1] });
  if (g0 > z0 + .4) out.push({ a: [near, z0], b: [near, Math.min(z1, g0)] });
  if (g1 < z1 - .4) out.push({ a: [near, Math.max(z0, g1)], b: [near, z1] });
  return out;
}
// the colliders of a moored ferry (world space): her bulwarks with a gap at the gangplank, the stern castle, the bow,
// the masts and the deck cargo, the gangway's rails, the pier's rails, and the captain
function berthColliders(B) {
  const out = [], a = B.ang, box2 = (x, z, hw, hd, rot = 0) => { const q = B.W(x, z); out.push({ type: 'box', x: q.x, z: q.z, hw, hd, rot: -a + rot }); }, circ = (x, z, r) => { const q = B.W(x, z); out.push({ type: 'circle', x: q.x, z: q.z, r }); };
  for (const sx of [-1, 1]) for (let z = SHIP.zQ - .6; z < SHIP.zB + .8; z += .9) {
    if (sx === B.ps && Math.abs(z + .45 - B.gz) < 1.05) continue; // the gangway
    const w = wIn(z + .45) + .5; box2(sx * w, z + .45, .2, .5);
  }
  const zs = -SHIP.L / 2 - .4; box2(0, (zs + SHIP.zQ) / 2, SHIP.HW, (SHIP.zQ - zs) / 2); // the stern castle
  box2(0, SHIP.zB + 1.8, hwZ(SHIP.zB) + .3, 1.8); // the bow
  for (const C of cargoColliders()) { if (C.c) circ(C.c[0], C.c[1], C.c[2]); else box2(C.b[0], C.b[1], C.b[2], C.b[3]); }
  // the gangway's rails: she cannot step off its sides into the harbour (from the pier's edge to the steps inboard)
  const P = B.plank, g0 = SHIP.pierW - .2, g1 = P.sS - .2;
  for (const dz of [-P.hw - .1, P.hw + .1]) box2(B.ps * (B.lat - (g0 + g1) / 2), B.gz + dz, (g1 - g0) / 2, .08);
  // the pier's rails
  for (const R of B.rails) { const [ax, az] = R.a, [bx, bz] = R.b; if (Math.abs(ax - bx) < 1e-3) box2(ax, (az + bz) / 2, .12, Math.abs(bz - az) / 2 + .1); else box2((ax + bx) / 2, az, Math.abs(bx - ax) / 2 + .1, .12); }
  const cq = B.cap; out.push({ type: 'circle', x: cq.x, z: cq.z, r: .35 });
  return out;
}

// ---------------------------------------------------------------- the voyage's world (a realm)
// The ship lies at the origin with her bow to +z and never moves: the sea, the coasts and the gulls go by. Her cabin
// is a room of its own further off (x CAB.x), reached by the door under the quarterdeck.
const CAB = { x: 220, z: 0, hw: 4.4, hd: 3.3 };
export function seaMaterial() {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uT: { value: 0 }, uSpeed: { value: 7 }, uStorm: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) },
    cDeep: { value: new THREE.Color('#0e3a5a') }, cMid: { value: new THREE.Color('#17587e') }, cLight: { value: new THREE.Color('#2f86a8') }, cFoam: { value: new THREE.Color('#d8f0f4') },
  }]);
  return new THREE.ShaderMaterial({
    uniforms: withSky(u), fog: true,
    vertexShader: `uniform float uT; uniform float uSpeed; uniform float uStorm; varying float vH; varying vec2 vW; varying vec3 vWp;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position; float z = p.z + uT * uSpeed;
        float h = sin(p.x * .17 + z * .11 + uT * .9) * .32 + sin(p.x * -.07 + z * .21 + uT * 1.3) * .24 + sin((p.x + z) * .43 + uT * 2.1) * .1;
        h *= 1. + uStorm * 1.3;
        float hull = smoothstep(4.5, 9., length(vec2(p.x * .95, p.z * .275))); h *= .35 + .65 * hull;
        p.y += h; vH = h; vW = vec2(p.x, z); vWp = (modelMatrix * vec4(p, 1.)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    // round 33 (LANDSCAPE; Roy: "the sea looks awful"): the swell in five painted tones (navy troughs to lit crests, the
    // tones stepping on a world pixel grid with an ordered dither), broad slow slicks that shift them, wavelet crest lines
    // across the swell with a dark trough under each (in runs, like the overworld's water.js), small whitecaps only on
    // the highest crests (no more white sheets) and a few warm glints
    fragmentShader: `${SKY_PARS}
      uniform vec3 cDeep; uniform vec3 cMid; uniform vec3 cLight; uniform vec3 cFoam; uniform vec3 uLight; uniform float uStorm; uniform float uT; varying float vH; varying vec2 vW; varying vec3 vWp;
      #include <fog_pars_fragment>
      float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      float bay(vec2 a){ a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
      void main(){
        // the pixel grid: 1/3 m cells near the ship, coarser in whole powers of two with distance (never finer than a pixel or two)
        vec2 fw = fwidth(vW); float cs = clamp(exp2(ceil(log2(max(fw.x, fw.y) * 1.4))), .33, 4.);
        vec2 px = floor(vW / cs) * cs; float g = h1(px), b = bay(px / cs) * .25 + bay(px / cs * .5);
        float n = vn(px * .03 + vec2(uT * .015, 0.)), n2 = vn(px * .11 + vec2(0., uT * .04)), n3 = vn(px * .45 - uT * .2);
        float k = vH * (1.05 / (1. + uStorm * .6)) + .5 + (n - .5) * .55 + (b - .5) * .16;
        vec3 c = k < .2 ? cDeep * .8 : (k < .42 ? cDeep : (k < .62 ? cMid : (k < .8 ? mix(cMid, cLight, .55) : cLight)));
        float wv = px.y * .5 + vn(px * .07) * 2.6 + sin(px.x * .11 + uT * .5) * .5, wf = fract(wv), wr = floor(wv);
        float run = step(.48, vn(vec2(px.x * .16 + wr * 3.1, wr * 1.7)));
        c = mix(c, c * 1.25 + vec3(.03, .05, .05), step(.9, wf) * run);
        c *= 1. - step(.8, wf) * step(wf, .9) * run * .16;
        float cap = step(.4, vH / (1. + uStorm * .5) + (n2 - .5) * .3) * step(.5, g) * step(.5, n3);
        c = mix(c, cFoam, cap * .9);
        c *= uLight;
        // round 33 (SKY): the sky in the swell (its hue by the hour, the tones' values kept; more of it toward the horizon)
        // and the glitter path toward the sun or the moon (skydome.js), crests catching it in the light's own colour
        c = skyRefl(c, vWp, step(.42, k) * .5 + step(.62, k) * .5, vec2(n2 - .5, vn(px * .07 + 5.) - .5) * .5, 1. - cap);
        float ps = skyPath(vWp.xz, uSunV, uPathS), pm = skyPath(vWp.xz, uMoonV, uPathM), pth = min(1., ps + pm) * (1. - cap);
        vec3 pc = mix(uMoonC, uPathC, ps / max(ps + pm, 1e-3));
        c = mix(c, mix(c, pc, .45), step(.6 - pth * .15, k) * step(.25, pth) * pth);
        float gl = step(.66 - pth * .3, k) * step(.95 - pth * .3, h1(floor(vW * vec2(1.2, 4.)) + floor(uT * 2.5))) * (1. - cap);
        c = mix(c, mix(vec3(1., .96, .82), pc * 1.15, pth), gl * (.55 + pth * .4));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
function cutMat(key, paint, W, H, o = {}) { const m = new THREE.MeshBasicMaterial({ map: paTex(key, W, H, paint), transparent: true, alphaTest: .5, depthWrite: false, side: THREE.DoubleSide, fog: true, ...o }); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; return m; }
// a far island (round 33, LANDSCAPE: farisles.js; the old one was a cluster of cones on a disc of sand). The pool holds
// more islands than are in sight at once, of every kind, so the coasts that slide past rarely repeat.
const FAR_KINDS = ['green', 'dry', 'rocky', 'green', 'dry', 'volcanic', 'rocky', 'green'];
function buildFerryRealm(g) {
  const root = new THREE.Group(); root.name = 'ferryRealm'; root.visible = false;
  const S = SHIP, D = S.D, Q = S.Q;
  const ship = makeShip({}); root.add(ship.root);
  // the sea
  const seaG = new THREE.PlaneGeometry(520, 520, 104, 104); seaG.rotateX(-HP); // (round 33: wider, under the far islands on the horizon)
  const seaM = seaMaterial(), sea = new THREE.Mesh(seaG, seaM); sea.frustumCulled = false; sea.receiveShadow = false; root.add(sea);
  // foam: the wake behind her, the bow wave, the froth along her sides (cut-out pixel foam, scrolling)
  const foamM = cutMat('ferryFoam', paintFoam, 16, 64), wakeM = foamM.clone(); wakeM.map = foamM.map.clone(); wakeM.map.needsUpdate = true; wakeM.map.repeat.set(1, 3);
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(13, 90), wakeM); wake.rotation.x = -HP; wake.position.set(0, .12, -S.L / 2 - 45); root.add(wake);
  const side = [];
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 48), foamM.clone()); m.material.map = foamM.map.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(1, 3);
    m.rotation.x = -HP; m.rotation.z = sx * .06; m.position.set(sx * 7.7, .15, 1); root.add(m); side.push(m);
  }
  const bow = []; for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 13), wakeM); m.rotation.set(-HP, 0, sx * .5); m.position.set(sx * 4.4, .16, S.L / 2 - 1.2); root.add(m); bow.push(m); }
  // far coasts sliding past, and the coast ahead at the end of the crossing
  const R0 = (() => { let s = 77; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
  const coasts = [], seaU = seaM.uniforms;
  for (let i = 0; i < 6; i++) {
    const isl = makeFarIsland(301 + i * 37, { kind: FAR_KINDS[i], R: 17 + R0() * 14, e: 1 + R0() * .45 }), sx = i % 2 ? 1 : -1, r = isl.userData.isle.P.size * isl.userData.isle.P.e;
    shallowRing(isl, seaU); isl.userData.r = r;
    isl.position.set(sx * (62 + r * .6 + R0() * 26), 0, -225 + i * 75); isl.userData.sx = sx; root.add(isl); coasts.push(isl);
  }
  // and far out, big islands low on the horizon, half lost in the haze: the layered distance the bow looks out on
  for (let i = 0; i < 4; i++) {
    const isl = makeFarIsland(611 + i * 53, { kind: FAR_KINDS[i + 2], R: 40 + R0() * 22, e: 1.3 + R0() * .6, seg: 44 }), sx = i % 2 ? -1 : 1, r = isl.userData.isle.P.size * isl.userData.isle.P.e;
    isl.userData.r = r; isl.userData.far = 1; isl.position.set(sx * (150 + r * .5 + R0() * 40), 0, -120 + i * 112); isl.userData.sx = sx; root.add(isl); coasts.push(isl);
  }
  // the coast ahead at the end of the crossing: a big island with a harbour town above its bay
  // (rebuilt for each crossing in the destination's own kind: setLand below)
  const makeLand = (seed, kind) => { const l = makeFarIsland(seed, { kind, R: 36, e: 2.1, H: 1.25, town: true, bayTo: -Math.PI / 2 - .15 }); shallowRing(l, seaU); l.rotation.y = .15; l.position.set(-10, 0, 400); l.visible = false; root.add(l); return l; };
  let land = makeLand(977, 'green'), landKey = '977green';
  // gulls wheeling round the mainmast
  const gulls = [];
  for (let i = 0; i < 3; i++) {
    const gg = new THREE.Group(); box(gg, .22, .14, .55, '#f2f2ee', 0, 0, 0, { noShadow: true });
    const wl = pivot(gg, -.1, .04, 0), wr = pivot(gg, .1, .04, 0); box(wl, .7, .04, .25, '#e8e8e4', -.35, 0, 0, { noShadow: true }); box(wr, .7, .04, .25, '#e8e8e4', .35, 0, 0, { noShadow: true }); box(wl, .2, .045, .2, '#3a3a40', -.65, 0, 0, { noShadow: true }); box(wr, .2, .045, .2, '#3a3a40', .65, 0, 0, { noShadow: true });
    gg.userData = { wl, wr, r: 10 + i * 4, h: D + 19 + i * 2.2, sp: .28 + i * .1, ph: i * 2.1 }; root.add(gg); gulls.push(gg);
  }
  // round 33 (Roy: "no extra people standing on the deck"): only the captain, at the helm on the quarterdeck (he steers her,
  // calls out the Kraken and land, and talks when spoken to); the two sailors who stood on the main deck are gone. The
  // knucklebones sailor stands at the cabin's table (the minigame: astragaloi.js, Ferry.knuckles)
  const CREW = { cap: [1.05, S.zP + 2.3] };
  const cap = makeCaptain(); cap.root.position.set(CREW.cap[0], Q, CREW.cap[1]); cap.root.rotation.y = -.35; root.add(cap.root);
  const crew = [cap];
  // the cabin, under the stern castle: a planked room with bunks, a table with a chart and a lamp, sea-chests,
  // amphorae, and two portholes with the sea going by in them. Its walls toward the camera stay low.
  const cab = new THREE.Group(); cab.position.set(CAB.x, 0, CAB.z); root.add(cab);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(CAB.hw * 2 + .6, CAB.hd * 2 + .6), deckMat(CAB.hw * 2 / 1.5, CAB.hd * 2 / 1.5)); fl.rotation.x = -HP; fl.receiveShadow = true; cab.add(fl);
  const wh = 2.8;
  texBox(cab, CAB.hw * 2 + .8, wh, .3, wallMat(6, 2), 0, wh / 2, -CAB.hd - .15);
  texBox(cab, .3, wh, CAB.hd * 2 + .8, wallMat(4, 2), -CAB.hw - .15, wh / 2, 0);
  texBox(cab, CAB.hw * 2 + .8, .7, .3, wallMat(6, .5), 0, .35, CAB.hd + .15);
  texBox(cab, .3, .7, CAB.hd * 2 + .8, wallMat(4, .5), CAB.hw + .15, .35, 0);
  for (const x of [-CAB.hw, -1.5, 1.5, CAB.hw]) box(cab, .25, wh + .1, .25, '#3a2414', x, wh / 2, -CAB.hd - .02);
  beam(cab, [-CAB.hw - .2, wh, -CAB.hd + .2], [CAB.hw + .2, wh, -CAB.hd + .2], .3, .25, '#3a2414');
  // the portholes, with the sea scrolling past in each
  const portM = new THREE.MeshBasicMaterial({ map: paTex('ferryPort', 16, 16, (c) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) c.P(x, y, y < 7 ? (y < 3 ? '#9ac8e0' : '#b8dcec') : ((x + y * 3) % 7 === 0 ? '#e4f2f8' : y < 9 ? '#3f9ab4' : '#1d6a8a')); }), fog: false });
  portM.map.wrapS = THREE.RepeatWrapping; const ports = [];
  for (const x of [-2.6, .6]) { const p = new THREE.Mesh(new THREE.CircleGeometry(.36, 12), portM); p.position.set(x, 1.7, -CAB.hd + .02); cab.add(p); ports.push(p); const ring = new THREE.Mesh(new THREE.TorusGeometry(.4, .07, 5, 14), mat('#c89a3a')); ring.position.set(x, 1.7, -CAB.hd + .05); cab.add(ring); }
  // bunks along the port wall, one over the other, blankets and pillows
  for (const z of [-1.2, 1.3]) { box(cab, 1.1, .45, 2.1, '#5a3a20', -CAB.hw + .6, .23, z); box(cab, .95, .14, 1.9, '#7a3a34', -CAB.hw + .6, .52, z); box(cab, .7, .12, .4, '#e6dabc', -CAB.hw + .6, .64, z - .72); box(cab, 1.1, .08, 2.1, '#5a3a20', -CAB.hw + .6, 1.55, z); box(cab, .95, .12, 1.9, '#2a4a6e', -CAB.hw + .6, 1.66, z); }
  // the table, its chart and lamp, two stools
  tcyl(cab, .12, .16, .75, '#5a3a20', .3, .38, -.6, 6); box(cab, 1.8, .08, 1.1, '#7a5432', .3, .78, -.6);
  box(cab, .9, .01, .65, '#e2d2a8', .2, .83, -.6, { noShadow: true }); for (let i = 0; i < 5; i++) box(cab, .5 - i * .06, .012, .03, '#8a5a3a', .1 + i * .05, .84, -.75 + i * .07, { noShadow: true });
  for (const [x, z] of [[-.9, -.5], [1.4, -.2]]) tcyl(cab, .22, .2, .45, '#6a4a2c', x, .23, z, 7);
  const lampG = new THREE.Group(); lampG.position.set(.3, wh - .05, 0); cab.add(lampG);
  rod(lampG, [0, 0, 0], [0, -.7, 0], .02, '#3a3a40'); box(lampG, .26, .06, .26, '#2a2a30', 0, -.72, 0); const lg = box(lampG, .18, .26, .18, '#ffc860', 0, -.88, 0, { basic: true, noShadow: true }); box(lampG, .26, .05, .26, '#2a2a30', 0, -1.03, 0);
  // chests, amphorae, a coil of rope, a barrel
  crate(cab, CAB.hw - .7, 0, -CAB.hd + .7, .9, .1); box(cab, 1.2, .55, .6, '#6a4a2c', CAB.hw - .9, .28, .9); box(cab, 1.25, .1, .65, '#c89a3a', CAB.hw - .9, .58, .9);
  for (let i = 0; i < 4; i++) amphora(cab, -1.4 + i * .45, 0, -CAB.hd + .35, .95, i % 2 ? '#a8542a' : '#b4602e');
  coil(cab, 2, 0, 2.4); barrel(cab, -CAB.hw + .6, 0, 2.7, .85);
  // Nikias the sailor at the table's end, his four knucklebones and a few coins on it (round 33: the knucklebones game)
  const sailor = makeVillager(41); sailor.root.position.set(1.72, 0, -.62); sailor.root.rotation.y = -HP; cab.add(sailor.root); crew.push(sailor);
  for (let i = 0; i < 4; i++) { const b = box(cab, .1, .07, .06, '#efe4cc', .85 + (i % 2) * .16, .855, -.78 + i * .1, { noShadow: true }); b.rotation.y = i * .9; }
  for (let i = 0; i < 3; i++) tcyl(cab, .05, .05, .02, '#e0b048', .62 + i * .07, .835 + i * .02, -.35, 8, { noShadow: true });
  // the ladder up to the deck, by the back wall
  for (const sx of [-1, 1]) beam(cab, [2.9 + sx * .3, 0, -CAB.hd + .25], [2.9 + sx * .3, wh + .2, -CAB.hd + .05], .08, .08, '#5a3a20');
  for (let i = 1; i <= 6; i++) box(cab, .6, .06, .08, '#7a5432', 2.9, i * .45, -CAB.hd + .25 - i * .03);
  // colliders (the realm's own space is world space)
  const colliders = [];
  const circ = (x, z, r) => colliders.push({ type: 'circle', x, z, r }), boxC = (x, z, hw, hd) => colliders.push({ type: 'box', x, z, hw, hd, rot: 0 });
  for (const C of cargoColliders()) { if (C.c) circ(C.c[0], C.c[1], C.c[2]); else boxC(C.b[0], C.b[1], C.b[2], C.b[3]); }
  circ(CREW.cap[0], CREW.cap[1], .38); circ(0, S.zP + 4.6, .3); // the captain, the mizzen
  boxC(CAB.x - CAB.hw + .6, -1.2, .6, 1.05); boxC(CAB.x - CAB.hw + .6, 1.3, .6, 1.05); boxC(CAB.x + .3, -.6, .9, .55); boxC(CAB.x + CAB.hw - .7, -CAB.hd + .7, .5, .5); boxC(CAB.x + CAB.hw - .9, .9, .6, .3); circ(CAB.x - CAB.hw + .6, 2.7, .35); circ(CAB.x + 1.72, -.62, .34); // (and Nikias)
  const lamps = [...ship.lampsLocal.map((l) => ({ ...l })), { x: CAB.x + .3, y: wh - .9, z: 0, color: '#ffb860', r: 12, i: 2.8 }];
  // the sky she left, a cabin's lamplight, and the Kraken's storm (realm.sky is what the sky reads: sky.js override)
  const col = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new THREE.Color(v)]));
  const CABIN = col({ sun: '#c8a070', sky: '#7a5a40', ground: '#2a1a10', fog: '#160e08' }), STORM = col({ sun: '#a098c0', sky: '#6c6890', ground: '#2a2836', fog: '#34324a' });
  const sky = { sun: new THREE.Color(), sky: new THREE.Color(), ground: new THREE.Color(), fog: new THREE.Color(), sunI: 1, hemiI: 2, night: 0, lamps: false, dome: 1, storm: 0, stars: 1 }; // (dome, storm: the open sky over the deck, skydome.js; stars: round 74, the only place the night's stars show, sky.js starK)
  const realm = {
    id: 'ferry', kind: 'ferry', root, colliders, lamps, sky, music: 'sea', sea: 1, drone: 0, fogNear: 40, fogFar: 190, surface: 'wood',
    ship, cab, crew, cap, base: null, storm: 0, inCabin: 0, speed: 7, coastsK: 1, land, landK: 0,
    points: { board: { x: 2.4, z: 5 }, cabin: { x: CAB.x + 2.9, z: -CAB.hd + 1.2 }, cabinDoor: { x: 0, z: S.zQ + .9 }, shore: { x: CAB.x + 1.5, z: .5 }, exit: { x: 9999, z: 9999 }, bow: { x: 0, z: S.zB - 1.6 } },
    inCab: (x, z) => Math.abs(x - CAB.x) < 30,
    // the coast ahead looks like the port she sails to: volcanic Thera and Lemnos, the green west, the dry Cyclades
    setLand(x, z, id = '') {
      const zn = T.zoneAt(x, z), m = T.moistureAt(x, z);
      const kind = zn?.biome === 'volcanic' ? 'volcanic' : zn?.biome === 'dark' ? 'rocky' : m > .56 ? 'green' : m < .44 ? 'dry' : 'rocky';
      let seed = 977; for (const ch of String(id)) seed = (seed * 31 + ch.charCodeAt(0)) % 100003;
      if (landKey === seed + kind) return; landKey = seed + kind;
      land.removeFromParent(); land.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== land.children[0].material) o.material.dispose(); } });
      land = makeLand(seed, kind); realm.land = land;
    },
    ground(x, z) {
      if (Math.abs(x - CAB.x) < 30) return 0;
      if (z < S.zQ) return Q;
      if (z < STAIR.z0 && Math.abs(x) >= STAIR.x0) return D + (Q - D) * clamp01((STAIR.z0 - z) / (STAIR.z0 - S.zQ));
      return D;
    },
    waterLevel: () => null,
    inBounds: (x, z) => (Math.abs(x - CAB.x) < CAB.hw + 1 && Math.abs(z - CAB.z) < CAB.hd + 1) || (Math.abs(x) < S.HW + 1 && z > -S.L / 2 - 1 && z < S.L / 2 + 1),
    blocked(x, z) {
      if (Math.abs(x - CAB.x) < 30) return Math.abs(x - CAB.x) > CAB.hw - .3 || Math.abs(z - CAB.z) > CAB.hd - .3;
      if (z > S.zB || z < S.zP + .4) return true; // (the poop house's front wall: the great cabin behind it is the captain's)
      // round 33 (Roy: "make it so you can't get near the boat's edge"): while the Kraken fights, a strip along the rail is
      // shut (narrower on the stairs, which run along it), so she is never pinned against the bulwark out of every arm's reach
      if (Math.abs(x) > (realm.kraken && !realm.kraken.done ? fightHW(x, z) : wInAt(z))) return true;
      if (z > S.zQ - .25 && z < S.zQ + .25 && Math.abs(x) < STAIR.x0) return true; // the castle's front wall (and the rail over it)
      if (z > S.zQ && z < STAIR.z0 - .6 && Math.abs(x) > STAIR.x0 - .15 && Math.abs(x) < STAIR.x0 + .02) return true; // the stairs' inner rail
      if (z < S.zP + 3.3 && Math.abs(x) < .35) return true; // the tiller
      return false;
    },
    update(dt, tt) {
      const p = g.player, inC = p && Math.abs(p.pos.x - CAB.x) < 30;
      realm.inCabin += ((inC ? 1 : 0) - realm.inCabin) * Math.min(1, dt * 5);
      const base = realm.base; if (base) {
        const k = realm.inCabin, st = realm.storm * (1 - k);
        for (const key of ['sun', 'sky', 'ground', 'fog']) sky[key].copy(base[key]).lerp(STORM[key], st * .8).lerp(CABIN[key], k);
        sky.sunI = lerp(lerp(base.sunI, base.sunI * .55, st), .5, k); sky.hemiI = lerp(lerp(base.hemiI, base.hemiI * .75, st), 1.1, k);
        sky.night = lerp(base.night, 1, k); sky.lamps = base.lamps || k > .5 || st > .5;
        sky.dome = 1 - k; sky.storm = st; // (the cabin has no sky; the Kraken's storm hides the sun, the moon and the stars)
      }
      const deckVis = realm.inCabin < .5; sea.visible = ship.root.visible = wake.visible = deckVis; for (const c of coasts) c.visible = deckVis; land.visible = deckVis && realm.landK > 0; cab.visible = !deckVis;
      seaM.uniforms.uT.value = tt; seaM.uniforms.uSpeed.value = realm.speed; seaM.uniforms.uStorm.value = realm.storm; seaM.uniforms.uLight.value.copy(g.world.sky.waterLight).multiplyScalar(1.3); // (round 33: 1.6 burnt the sea to neon cyan)
      ship.update(dt, 1);
      // the mainsail goes see-through while it stands between the camera and VAL (she fights on the deck under it)
      { const cam = g.R?.camera, sm = ship.sailMesh.material; let hide = false;
        if (cam && p && deckVis) { const C = cam.position, hy = p.pos.y + 1.2, dz = p.pos.z - C.z, zS = S.mast + 1;
          if (Math.abs(dz) > 1e-3) { const u = (zS - C.z) / dz; if (u > 0 && u < 1) { const x = C.x + (p.pos.x - C.x) * u, y = C.y + (hy - C.y) * u; hide = Math.abs(x) < ship.SW / 2 + .8 && y > ship.yardY - ship.SH - .6 && y < ship.yardY + .6; } } }
        sm.opacity += ((hide ? .28 : 1) - sm.opacity) * Math.min(1, dt * 8); sm.transparent = sm.opacity < .99; sm.depthWrite = !sm.transparent; }
      const sp = realm.speed;
      wakeM.map.offset.y = (wakeM.map.offset.y + dt * sp / 20) % 1;
      for (const m of side) m.material.map.offset.y = (m.material.map.offset.y + dt * sp / 16) % 1;
      for (const m of bow) m.scale.y = 1 + Math.sin(tt * 3 + m.position.x) * .08;
      for (const c of coasts) { c.position.z -= dt * sp * realm.coastsK; if (c.position.z < -240) { c.position.z += 450; c.position.x = c.userData.sx * (c.userData.far ? 150 + c.userData.r * .5 + Math.random() * 40 : 62 + c.userData.r * .6 + Math.random() * 30); c.rotation.y = Math.random() * Math.PI * 2; } }
      if (realm.landK > 0) land.position.z = lerp(270, 112, realm.landK);
      for (const gl of gulls) { const u = gl.userData, a = tt * u.sp + u.ph; gl.position.set(Math.cos(a) * u.r, u.h + Math.sin(a * 2) * .6, S.mast + Math.sin(a) * u.r); gl.rotation.y = -a; gl.rotation.z = .35; const f = Math.sin(tt * 9 + u.ph) * .5; u.wl.rotation.z = f; u.wr.rotation.z = -f; }
      for (const c of crew) { c._a ||= { moving: false }; animateRig(c, dt, c._a); }
      cap.armR && (cap.armR.rotation.x = -.7 + Math.sin(tt * .5) * .08, cap.armL.rotation.x = -.35 + Math.sin(tt * .4) * .05); // a hand on the tiller
      lampG.rotation.z = Math.sin(tt * .9) * .12; lampG.rotation.x = Math.sin(tt * .7 + 1) * .08; lg.scale.setScalar(.95 + Math.sin(tt * 7) * .05);
      portM.map.offset.x = (portM.map.offset.x + dt * .25) % 1;
      if (Math.random() < dt * .04 && deckVis) sfx('gull', { vol: .35 });
      if (Math.random() < dt * .9 && deckVis) g.fx.spawn(tmp.set((Math.random() < .5 ? -1 : 1) * 4.2, .7, S.L / 2 - .8), 4, { colors: ['#ffffff', '#d8f0f4', '#9ac8e0'], speed: 2.4, life: .7, gravity: 6, size: .12 });
      realm.kraken?.realmTick?.(dt, tt);
    },
  };
  pxRig(cap.root);
  return realm;
}

// ---------------------------------------------------------------- the voyage HUD
const CSS = `#ferryhud{position:absolute;left:50%;top:calc(var(--saT,0px) + 14px);transform:translateX(-50%);z-index:11;pointer-events:none;text-align:center;min-width:240px;color:var(--parch-hi,#f4ead0);text-shadow:var(--outline,0 1px 2px #000);font:600 15px/1.2 var(--font-body,serif)}
#ferryhud .fr{display:flex;align-items:center;gap:8px;justify-content:center}
#ferryhud .fb{position:relative;height:7px;width:220px;margin:4px auto 0;background:rgba(20,12,6,.75);border:1px solid #1a110b;box-shadow:0 0 0 1px #8a5a2b;direction:ltr}
#ferryhud .fb i{position:absolute;left:0;top:0;bottom:0;background:#7af0dc;width:0}
#ferryhud .bars{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:4px}#ferryhud .bars>.fb{margin:0}
#ferryhud .hull{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--parch-2,#d8c8a0)}#ferryhud .hull .fb{width:110px;margin:0}#ferryhud .hull .fb i{background:#e0a038}
#ferryhud[hidden],#ferryhud .hull[hidden]{display:none}
html[lang="he"] #ferryhud{font-family:"Rubik",sans-serif}
@media (max-width:640px){#ferryhud{top:calc(var(--saT,0px) + 8px);font-size:13px}#ferryhud .fb{width:120px}#ferryhud .hull .fb{width:70px}}`;
function hudEl() {
  if (hudEl.el) return hudEl.el;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'ferryhud'; el.hidden = true;
  el.innerHTML = '<div class="fr"><span class="to"></span><span class="tm"></span></div><div class="bars"><div class="fb"><i></i></div><div class="hull" hidden><span></span><div class="fb"><i></i></div></div></div>';
  (document.getElementById('hud') || document.getElementById('ui') || document.body).appendChild(el);
  return (hudEl.el = el);
}

// ---------------------------------------------------------------- the Kraken's arms
// An arm's rig: a chain of tapering segments that bend about x (toward +z, the side its suckers are on), lean about z and
// twist about their own length (y). The root is at the water; `lift` raises and sinks it, `tilt` leans the whole arm.
// Faces +z (toward the ship) like every rig.
// Round 33 (Roy): the arms are 1.8 times the size they were (for the ship twice as big), and they fight harder: see start().
// Round 33 later (Roy: "a very threatening octopus"): each segment is one merged mesh of skin, two staggered rows of ringed
// suckers down its underside (pale rim, dark pit, smaller toward the tip; fewer on the low gfx tier) and warts on its back,
// all on one atlas texture (the skin wraps u 0..32 of 40 texels, the suckers' and warts' flat colours are swatches in the
// last 8 columns), so an arm costs no more draws than before. The end thins to a whip that curls (tipSegs). And they move:
// see KrakenArm.pose (springs per segment, a travelling wave, curl, twist, a coiled wind-up, overshoot after a slam)
const N_SEG = 14, AK = 1.8, N_TIP = 3;
const segLen = (i) => 1.08 * AK * (1 - i * .043), segRad = (i) => (.8 * Math.pow(Math.max(0, 1 - i / (N_SEG + .3)), 1.25) + .02) * AK;
// the skin (V's art direction: cool violet in the shadows, warm rose in the light; the underside pale and warm) and the swatches
const SK = ['#1a0c26', '#2c1440', '#46205a', '#66307a', '#8a4a8e', '#c07a9a'];
const UN = ['#6e4a78', '#9a7090', '#c49cac', '#ecd0cc'];
const SW = ['#22081e', '#7a3e6e', '#f2dcd4', '#c89aac', '#2c1440', '#8a4a8e']; // pit, cup wall, rim, rim's outside, wart, wart's light
const KW = 40, KS = 32, KH = 48; // the atlas: KS columns of skin, KW - KS of swatches; KH rows
const swV = (b) => 1 - (b * 8 + 4) / KH, SWU = (KS + 4) / KW;
function paintKraken3(c) {
  for (let x = 0; x < KS; x++) {
    const u = x / KS, dv = Math.min(u, 1 - u); // 0 at the underside's middle .. .5 on the back
    for (let y = 0; y < KH; y++) {
      const d = ((x + y) & 1) * .5, ring = y % 8; // a crease every 8 rows: the arm reads ringed
      if (dv < .23) { let k = Math.floor((1 - dv / .23) * 2.4 + 1 + d); if (ring === 0) k -= 1; else if (ring === 1) k += 1; c.P(x, y, UN[Math.max(0, Math.min(3, k))]); continue; }
      if (dv < .27) { c.P(x, y, (x + y) % 3 ? SK[1] : UN[0]); continue; }
      let k = Math.floor(1 + (dv - .27) / .23 * 3 + d); if (ring === 0) k = 0; else if (ring === 1) k += 1;
      c.P(x, y, SK[Math.max(0, Math.min(4, k))]);
    }
  }
  // mottling on the back: dark rings with a warm glint
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(KS * (.3 + c.rnd() * .4)), y = Math.floor(c.rnd() * KH), r = 1 + Math.floor(c.rnd() * 2);
    for (let a = 0; a < 10; a++) c.P(x + Math.round(Math.cos(a / 10 * TAU) * r), y + Math.round(Math.sin(a / 10 * TAU) * r * 1.3), SK[0]);
    if (c.rnd() < .5) c.P(x + 1, y - 1, SK[5]);
  }
  // the wet ridge of light down the back
  for (let y = 0; y < KH; y++) { const x = Math.round(KS / 2 + Math.sin(y * .4) * 1.2); if (y % 8 > 1 && y % 8 < 7) { c.P(x, y, SK[5]); c.P(x + 1, y, SK[4]); } }
  // the swatches
  for (let b = 0; b < SW.length; b++) c.R(KS, b * 8, KW - KS, 8, SW[b]);
}
const krakenMat = () => (krakenMat.m ||= (() => { const m = new THREE.MeshToonMaterial({ map: paTex('kraken3', KW, KH, paintKraken3), gradientMap: toonRamp() }); m.map.wrapS = THREE.ClampToEdgeWrapping; m.emissive = new THREE.Color('#0a0312'); return m; })());
// merge indexed / non-indexed geometries that all carry position, normal and uv
function mergeGeo(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) {
    const c = g.attributes.position.count; P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3); U.set(g.attributes.uv.array, ov * 2);
    if (g.index) for (let k = 0; k < g.index.count; k++) I[oi++] = g.index.array[k] + ov; else for (let k = 0; k < c; k++) I[oi++] = k + ov;
    ov += c; g.dispose();
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}
const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sn = new THREE.Vector3(), _sy = new THREE.Vector3(0, 1, 0);
// one ringed sucker (a lathe: the dark pit, the cup's wall, the pale rim, its outside sunk into the skin), radius s, its
// mouth facing n, at p; each ring of the profile takes its swatch's colour
function suckerGeo(s, rad, p, n) {
  const h = s * .55, pts = [[s * 1.12, -h * .6, 3], [s * 1.08, h * .3, 3], [s * .95, h * .85, 2], [s * .7, h, 2], [s * .56, h * .95, 1], [s * .42, h * .15, 0], [0, h * .1, 0]]; // (outside in: LatheGeometry's normals face out that way)
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), rad), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, SWU, swV(pts[k % pts.length][2]));
  _sq.setFromUnitVectors(_sy, _sn.copy(n).normalize()); _sm.makeRotationFromQuaternion(_sq); _sm.setPosition(p);
  g.applyMatrix4(_sm); return g;
}
const SEG_GEO = new Map();
// segment i's merged mesh for a gfx tier: high two suckers a row a segment (9-sided), medium two (7), low one (6) and none
// on the last three segments
function segGeo(i, tier = 'high') {
  const key = tier + i; if (SEG_GEO.has(key)) return SEG_GEO.get(key);
  const L0 = segLen(i), r0 = segRad(i), r1 = segRad(i + 1), parts = [];
  const sk = new THREE.CylinderGeometry(r1, r0, L0 + .06, 12, 3, true); sk.translate(0, L0 / 2, 0);
  const P = sk.attributes.position, uv = sk.attributes.uv;
  for (let k = 0; k < P.count; k++) { const y = P.getY(k) / L0, s = 1 + Math.sin(Math.max(0, Math.min(1, y)) * Math.PI) * .07; P.setX(k, P.getX(k) * s); P.setZ(k, P.getZ(k) * s); uv.setX(k, uv.getX(k) * KS / KW); }
  sk.computeVertexNormals(); parts.push(sk);
  const per = tier === 'low' ? 1 : 2, rs = tier === 'high' ? 9 : tier === 'medium' ? 7 : 6;
  if (!(tier === 'low' && i >= N_SEG - 3)) for (const row of [-1, 1]) for (let j = 0; j < per; j++) {
    const k = (j + (row > 0 ? .75 : .25)) / per, y = L0 * k, r = lerp(r0, r1, k) * (1 + Math.sin(k * Math.PI) * .07), th = row * .44;
    const n = new THREE.Vector3(Math.sin(th), (r0 - r1) / L0, Math.cos(th));
    parts.push(suckerGeo(r * .34, rs, new THREE.Vector3(Math.sin(th) * r * .97, y, Math.cos(th) * r * .97), n));
  }
  // warts along the back and flanks
  if (i < N_SEG - 2) for (const [th, k] of [[Math.PI, .5], [Math.PI * .72, .2], [-Math.PI * .72, .8]]) {
    const r = lerp(r0, r1, k), w = new THREE.IcosahedronGeometry(r * .13, 0), wu = w.attributes.uv; for (let q = 0; q < wu.count; q++) wu.setXY(q, SWU, swV(q % 5 ? 4 : 5));
    w.translate(Math.sin(th) * r * .95, L0 * k, Math.cos(th) * r * .95); parts.push(w);
  }
  const g = mergeGeo(parts); SEG_GEO.set(key, g); return g;
}
const TIP_GEO = [];
function tipGeo(j) { // the whip at the end: three short tapering pieces, the last a point
  if (TIP_GEO[j]) return TIP_GEO[j];
  const r0 = segRad(N_SEG) * (1 - j * .3), r1 = j === N_TIP - 1 ? .004 : segRad(N_SEG) * (1 - (j + 1) * .3), L0 = .42 * AK * (1 - j * .18);
  const g = new THREE.CylinderGeometry(r1, r0, L0 + .03, 7, 1, true); g.translate(0, L0 / 2, 0); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * KS / KW);
  return (TIP_GEO[j] = g);
}
const tipLen = (j) => .42 * AK * (1 - j * .18);
function makeKrakenArm() {
  const root = new THREE.Group(), lift = new THREE.Group(), tilt = new THREE.Group(); root.add(lift); lift.add(tilt);
  const skin = krakenMat(), segs = [], tier = GFX.tier || 'high';
  let par = tilt, y = 0;
  for (let i = 0; i < N_SEG; i++) {
    const p = new THREE.Group(); p.position.y = y; par.add(p);
    const m = new THREE.Mesh(segGeo(i, tier), skin); m.castShadow = true; p.add(m);
    segs.push(p); par = p; y = segLen(i);
  }
  const tipSegs = [];
  for (let j = 0; j < N_TIP; j++) { const p = new THREE.Group(); p.position.y = j ? tipLen(j - 1) : segLen(N_SEG - 1); par.add(p); p.add(new THREE.Mesh(tipGeo(j), skin)); tipSegs.push(p); par = p; }
  // the foam ring at the water where it comes up
  const foam = new THREE.Mesh(new THREE.RingGeometry(.7 * AK, 2.2 * AK, 18), new THREE.MeshBasicMaterial({ map: paTex('ferryFoam', 16, 64, paintFoam), transparent: true, alphaTest: .4, depthWrite: false, fog: true }));
  foam.rotation.x = -HP; foam.position.y = .18; foam.userData.fx = true; root.add(foam);
  addOutline(root, (m) => m.userData.noOutline || m.userData.fx || m.material.isMeshBasicMaterial);
  pxRig(root);
  return { root, lift, tilt, segs, tipSegs, tip: tipSegs[N_TIP - 1], foam, s: { scale: 1 } };
}
// the poses, as a bend per segment (the travelling waves, the side-sway, the twist and the curl are added in KrakenArm.pose)
const POSE = {
  idle: (t, i) => .03 + (i > 9 ? (i - 9) * .05 : 0),
  wind: (t, i) => [0, 0, .02, .04, .07, .1, .15, .22, .3, .38, .46, .55, .65, .78][i],
  slam: (t, i) => [0, 0, 0, .12, .95, .5, .05, -.12, -.1, -.05, 0, .06, .12, .2][i],
  lie: (t, i) => [0, 0, 0, .12, .95, .5, .05, -.12, -.1, -.05, 0, .06, .12, .2][i] + (i > 8 ? Math.sin(t * 4 - i) * .12 : 0),
  sink: (t, i) => .2 * Math.sin(t * 3 - i * .6),
};
// hit points: with round 30's pacing (levels to 300, the gentler ladder past 100) an arm at level 170 has ~4.9M, so a
// level-150 hero with a Legendary needs about 18 blows an arm (~145 for all eight, a little under two and a half minutes of
// the five-minute crossing), and one at 120 cannot keep up. A slam (x1.45) takes about a third of a level-150 hero's health.
ETYPES.krakenArm = {
  name: L('זרוע הקראקן', "Kraken's arm"), hp: 150, dmg: 30, speed: 0, range: 0, windup: 1, lunge: 0, radius: 1.7, recover: 1, color: '#45215c', height: 6.5, hy: 4.6,
  splash: ['#ffffff', '#c8acc0', '#62337c'], make: makeKrakenArm, animate: () => {}, expMul: 4, heavy: true, noStagger: true, aggro: 60, mat: 'flesh',
};
BATTLE_OF.krakenArm = 'kraken';
const WHITE_K = new THREE.MeshBasicMaterial({ color: '#ffffff' });
export class KrakenArm extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, story: true, boss: true, spawnFx: false });
    this.K = opts.kraken; this.noTag = true; this.mode = 'sub'; this.mt = 0; this.hidden = true; this.rig.root.visible = false; this.bar.visible = false;
    this.cur = new Float32Array(N_SEG); this.side = new Float32Array(N_SEG); this.tw = new Float32Array(N_SEG); this.vb = new Float32Array(N_SEG); this.vs = new Float32Array(N_SEG); this.vt = new Float32Array(N_SEG); this.curl = .4; this.curlV = 0; this.ph0 = Math.random() * TAU; this.yaw = 0; this.sweepA = 0; this.base = { x, z }; this.spot = null;
    this.liftY = -12 * AK; this.tiltX = 0; this.sweepOff = 0; this.ph = Math.random() * 10; this.attacks = 0; this.act = null; this.state = 'idle';
    this.mats = []; this.rig.root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.fx) this.mats.push([o, o.material]); });
  }
  updateBar() { this.bar.visible = false; }
  sync() { if (!this.base) return; const r = this.rig.root, so = this.sweepOff || 0, y = this.spot?.yaw ?? 0; r.position.set(this.base.x + Math.cos(y) * so, 0, this.base.z - Math.sin(y) * so); r.rotation.y = this.yaw + this.sweepA; }
  emerge(spot) {
    this.spot = spot; spot.arm = this; this.base = { x: spot.x, z: spot.z }; this.yaw = spot.yaw; this.sweepA = 0;
    this.mode = 'rise'; this.mt = 0; this.liftY = -12 * AK; this.attacks = 0; this.sweepOff = 0; this.cd = 1.4 + Math.random() * 1.2;
    this.rig.root.visible = true; this.hidden = true; this.state = 'idle';
    for (let i = 0; i < N_SEG; i++) { this.cur[i] = POSE.idle(this.ph, i); this.side[i] = this.tw[i] = this.vb[i] = this.vs[i] = this.vt[i] = 0; }
    sfx('wave_rise', { vol: .9 }); sfx('splash');
    this.splash(26);
  }
  sink() { if (this.mode === 'sub' || this.mode === 'sink' || this.dead) return; this.endAct(); this.mode = 'sink'; this.mt = 0; this.hidden = true; this.state = 'idle'; sfx('splash'); }
  splash(n = 16, y = .3) { const g = this.g; g.fx.spawn(tmp.set(this.base.x, y, this.base.z), n, { colors: ['#ffffff', '#d8f0f4', '#9ac8e0', '#3f9ab4'], speed: 7, life: 1, gravity: 9, size: .28, spread: 2.4 }); }
  // the point on deck it is aimed at now (VAL if she is on deck and in its reach, else somewhere on the planks)
  pickTarget() {
    const p = this.g.player, bx = this.base.x, bz = this.base.z, inward = this.spot.yaw;
    let a = inward, d = 7;
    if (p && !p.dead && this.onDeck(p)) {
      const pa = Math.atan2(p.pos.x - bx, p.pos.z - bz), pd = Math.hypot(p.pos.x - bx, p.pos.z - bz), da = Math.atan2(Math.sin(pa - inward), Math.cos(pa - inward));
      if (pd < 16 && Math.abs(da) < 1.05) { a = pa; d = Math.max(5, Math.min(9.5, pd)); } else { a = inward + Math.max(-.6, Math.min(.6, da)); }
    } else a = inward + (Math.random() - .5) * .9;
    return { a, x: bx + Math.sin(a) * d, z: bz + Math.cos(a) * d };
  }
  onDeck(v) { return v && Math.abs(v.pos.x) < SHIP.HW + 1 && Math.abs(v.pos.z) < SHIP.L / 2 + 1; }
  // round 33: its four blows, each shown first: the slam (a wide red circle; it lands with a wall of water that throws
  // her back from its edge), the sweep (a red band right across the deck; the arm drags along it), the grab (a closing
  // ring round her; caught, she struggles free with blows on that arm or two rolls, or it dashes her down), the ink (it
  // rears and spits: red circles where it falls, the ink stays a while and slows her)
  start(kind, o = {}) {
    const g = this.g, K = this.K, p = g.player, A = { kind, t: 0, struck: false, ...o };
    if (kind === 'slam') { const q = this.pickTarget(); A.a = q.a; A.x = q.x; A.z = q.z; A.r = 3.6; A.wind = A.again ? .95 : K.p2 ? 1.25 : 1.5; A.tele = g.proj.circle(q.x, q.z, A.r); sfx('boss_hiss', { vol: .7 }); this.mode = 'wind'; }
    else if (kind === 'sweep') {
      const y = this.spot.yaw, px = Math.cos(y), pz = -Math.sin(y), pd = p ? (p.pos.x - this.base.x) * px + (p.pos.z - this.base.z) * pz : 0;
      A.dir = pd >= 0 ? 1 : -1; A.band = 7; A.len = 2 * SHIP.HW + 3; A.px = px; A.pz = pz; A.a = y;
      const cx = this.base.x + px * A.dir * A.band / 2, cz = this.base.z + pz * A.dir * A.band / 2;
      A.wind = K.p2 ? 1.15 : 1.4; A.tele = g.proj.lane(cx, cz, y, A.len, A.band + 1.6, { end: 'cap' }); A.hit = new Set(); sfx('boss_hiss', { vol: .7 }); this.mode = 'swind';
    } else if (kind === 'grab') {
      const q = { x: p.pos.x, z: p.pos.z }; A.x = q.x; A.z = q.z; A.a = Math.atan2(q.x - this.base.x, q.z - this.base.z); A.r = 1.9;
      A.wind = K.p2 ? .95 : 1.15; A.tele = g.proj.circle(q.x, q.z, A.r); sfx('boss_hiss', { vol: .8 }); this.mode = 'gwind';
    } else { // ink
      const n = K.p2 ? 5 : 3, pts = [];
      if (p && this.onDeck(p)) pts.push({ x: p.pos.x, z: p.pos.z });
      for (let k = 0; pts.length < n && k < 40; k++) { const x = (Math.random() * 2 - 1) * (SHIP.HW - 2.2), z = SHIP.zQ + 1.5 + Math.random() * (SHIP.zB - SHIP.zQ - 3); if (Math.abs(x) < wIn(z) - .8 && pts.every((q) => Math.hypot(q.x - x, q.z - z) > 3.2)) pts.push({ x, z }); }
      A.pts = pts; A.r = 1.7; A.wind = K.p2 ? 1.2 : 1.45; A.teles = pts.map((q) => g.proj.circle(q.x, q.z, A.r)); A.a = this.spot.yaw; sfx('boss_hiss', { vol: .6 }); sfx('wave_rise', { vol: .5 }); this.mode = 'iwind';
    }
    if (g.camp && A.wind) A.wind = windFor(A.wind, g.camp.rate); // Roy 03.12 (campaign difficulty): the wind-up by the tier's attack rate (the strike follows it)
    this.act = A; this.mt = 0; this.attacks++;
  }
  endAct() { const A = this.act; if (A?.tele) A.tele.kill(); if (A?.teles) for (const t2 of A.teles) t2.kill(); if (this.K?.held === this) this.release(false); this.act = null; }
  // hits on VAL (and the allies) inside the shape; o.knock pushes them away from (kx, kz)
  hurt(test, mul, o = {}) {
    const g = this.g;
    for (const v of [g.player, ...g.allies]) {
      if (!v || v.dead || !test(v)) continue;
      v.damage(this.dmg * mul, tmp2.set(o.kx ?? this.base.x, 0, o.kz ?? this.base.z), { heavy: true, cat: 'boss' });
      if (o.knock && v.knock) { const a = Math.atan2(v.pos.x - (o.kx ?? this.base.x), v.pos.z - (o.kz ?? this.base.z)); v.knock.set(Math.sin(a) * o.knock, 0, Math.cos(a) * o.knock); }
    }
  }
  // the slam's wave: water thrown up all round where it lands, a ring racing out over the planks, and anyone near its
  // edge thrown back (no harm past the red circle)
  wave(x, z, r) {
    const g = this.g, p = g.player;
    g.fx.spawn(tmp.set(x, SHIP.D + .4, z), 46, { colors: ['#ffffff', '#d8f0f4', '#9ac8e0', '#3f9ab4'], speed: 9, life: 1.1, gravity: 13, size: .26, spread: r * .8, up: 1.4 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.fx.spawn(tmp.set(x + Math.sin(a) * r, SHIP.D + .3, z + Math.cos(a) * r), 3, { colors: ['#ffffff', '#cfe8f4'], vel: tmp2.set(Math.sin(a) * 6, 5, Math.cos(a) * 6), speed: 1.2, life: .8, gravity: 12, size: .2, spread: .3 }); }
    g.skillFx?.ring?.({ x, y: SHIP.D + .12, z }, { r0: r * .6, r1: r + 4.5, color: '#e4f4fc', life: .7, opacity: .75 });
    g.skillFx?.ring?.({ x, y: SHIP.D + .1, z }, { r0: .5, r1: r + 1, color: '#ffffff', life: .4, opacity: .8 });
    for (const v of [p, ...g.allies]) { if (!v || v.dead || !v.knock) continue; const d = Math.hypot(v.pos.x - x, v.pos.z - z); if (d >= r + (v.radius || .4) && d < r + 3.2) { const a = Math.atan2(v.pos.x - x, v.pos.z - z); v.knock.set(Math.sin(a) * 10, 0, Math.cos(a) * 10); } }
  }
  // the grab: she is held where it caught her until she breaks free (or it dashes her down)
  hold(dt) {
    const g = this.g, p = g.player, A = this.act;
    if (!p || p.dead || this.K.realm.inCab(p.pos.x, p.pos.z)) { this.release(false); return; }
    p.pos.x = A.x; p.pos.z = A.z; p.knock?.set(0, 0, 0);
    // the arm's end wound twice round her, tightening and easing
    if (!this.coil) {
      const c = this.coil = new THREE.Group(), m = krakenMat();
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.62 - i * .05, .2 - i * .03, 7, 16), m); r.rotation.x = HP + (i - 1) * .22; r.rotation.y = i * .7; r.position.y = .45 + i * .42; c.add(r); }
      addOutline(c); pxRig(c); this.g.scene.add(c);
    }
    this.coil.visible = true; this.coil.position.set(A.x, p.pos.y ?? SHIP.D, A.z); this.coil.rotation.y += dt * 1.4; this.coil.scale.setScalar(1 + Math.sin(this.mt * 7) * .06);
    if (p.roll >= 0 && !A.rolling) { A.rolling = true; A.rolls = (A.rolls || 0) + 1; sfx('heavy_swing', { vol: .5 }); }
    if (p.roll < 0) A.rolling = false;
    if ((A.tick = (A.tick ?? .5) - dt) <= 0) { A.tick = .5; this.hurt((v) => v === p, .22); }
    if (Math.random() < dt * 10) g.fx.spawn(tmp.set(A.x, SHIP.D + .6 + Math.random(), A.z), 1, { colors: ['#cfe8f4', '#9ac8e0', '#62337c'], speed: 1, life: .5, gravity: 6, size: .12 });
    if ((A.hits || 0) >= 3 || (A.rolls || 0) >= 2) { this.release(true); return; }
    if (this.mt > 2.4) { // it dashes her down on the planks
      sfx('quake_slam', { heavy: true }); this.hurt((v) => v === p, 1.15, { kx: this.base.x, kz: this.base.z }); this.K.hitDeck(A.x, A.z, .8);
      this.release(false); this.toLie(); if (p.knock) { const a = Math.atan2(-this.base.x, 0); p.knock.set(Math.sin(a) * 8, 0, 0); }
    }
  }
  // round 33 (Roy: "on the ship you always get stuck: only when the arms hit the deck, and each time 4 to 8 s to hit
  // them"): an arm can be hurt only while it lies across the planks (or holds her), and it lies there 4-8 s after every blow
  // that lands on the deck (a slam, a grab, the end of a sweep, dashing her down); the first time, a line says so
  toLie() {
    this.mode = 'lie'; this.mt = 0; this.lieT = (4 + Math.random() * 4) * (this.g.camp ? this.g.camp.rec : 1); // (Roy 03.12: the tier's recovery factor)
    const K = this.K; if (!K.hinted) { K.hinted = true; this.g.ui?.toast?.(t(L('הזרוע שוכבת על הסיפון: זה הרגע להכות בה!', 'The arm is down on the deck: strike it now!')), 2600); }
  }
  get open() { return this.mode === 'lie' || this.mode === 'hold'; }
  release(free) {
    const K = this.K; if (this.coil) this.coil.visible = false; if (K.held !== this) return; K.held = null;
    if (free) { this.g.ui?.toast?.(t(L('השתחררת!', 'You broke free!')), 1600); sfx('crack', { vol: .7 }); this.slowBy(.6, 1.5); }
    if (this.mode === 'hold') { this.mode = 'lift'; this.mt = 0; }
  }
  update(dt) {
    const g = this.g; if (this.dead) return;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.restoreMats(); }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i]; d.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (d.t <= 0) this.dots.splice(i, 1);
    }
    for (const d of dotTicks(this, dt)) { const n = d.n; this.hp -= n; g.floatAt?.(this.pos, n, d.kind === 'burn' ? 'burn' : 'poison', 3); this.K.drawBar(); if (this.hp <= 0) { this.die(); return; } }
    this.knock.set(0, 0, 0); this.vy = 0; this.hop = 0; this.stunT = 0; this.petT = 0;
    this.ph += dt; this.mt += dt; const tt = this.ph, sl = 1 - (this.slow || 0) * .5, A = this.act, p = g.player;
    let pose = 'idle', rate = 3, liftT = 0, tiltT = .14, yawK = 0;
    switch (this.mode) {
      case 'sub': this.rig.root.visible = false; this.hidden = true; this.state = 'idle'; return;
      case 'rise': liftT = 0; rate = 2; if (this.mt > 1.5) { this.mode = 'idle'; this.mt = 0; this.hidden = false; this.state = 'chase'; } if (Math.random() < dt * 8) this.splash(4); break;
      case 'idle':
        this.cd -= dt * sl;
        if (this.cd <= 0 && !g.cutscene) {
          if (this.attacks >= 2 + (this.K.p2 ? 1 : 0) && Math.random() < .5) { this.sink(); break; }
          if (this.K.canAttack(this)) {
            const pd = p ? Math.hypot(p.pos.x - this.base.x, p.pos.z - this.base.z) : 99, onDeck = p && !p.dead && this.onDeck(p), r = Math.random();
            let kind = 'slam';
            if (onDeck && pd < 12 && r < .3) kind = 'sweep';
            else if (onDeck && pd < 14 && r < .48 && !this.K.held && this.K.grabCd <= 0) { kind = 'grab'; this.K.grabCd = 9; }
            else if (onDeck && r > .72 && this.K.inkCd <= 0) { kind = 'ink'; this.K.inkCd = 7; }
            this.start(kind); this.K.attacked(this);
          } else this.cd = .4;
        }
        break;
      case 'wind': { pose = 'wind'; rate = 3.5; tiltT = -.32; A.tele.set(clamp01(this.mt / A.wind)); this.yaw += (A.a - this.yaw) * Math.min(1, dt * 5);
        if (this.mt >= A.wind) { this.mode = 'slam'; this.mt = 0; A.tele.kill(); A.tele = null; sfx('heavy_swing', { heavy: true }); }
        break; }
      case 'slam': pose = 'slam'; rate = 16; tiltT = 0;
        if (!A.struck && this.mt > .2) {
          A.struck = true; g.hitstop?.(.06); sfx('quake_slam', { heavy: true }); sfx('crack', { heavy: true }); sfx('wave_crash', { vol: .9 }); sfx('splash');
          this.hurt((v) => Math.hypot(v.pos.x - A.x, v.pos.z - A.z) < A.r + (v.radius || .4) && !this.K.realm.inCab(v.pos.x, v.pos.z), 1.45, { kx: A.x, kz: A.z, knock: 12 });
          this.K.hitDeck(A.x, A.z, 1.5); this.wave(A.x, A.z, A.r);
        }
        if (this.mt > .35) this.toLie();
        break;
      case 'lie': pose = 'lie'; rate = 6; tiltT = 0;
        if (this.mt > this.lieT) {
          // past half its strength it strikes twice: up, and straight down again somewhere new
          // (Roy 03.12, campaign difficulty: DEMIGOD+ strikes twice from the first phase; TITAN also follows a sweep with a slam where she stands, its own circle)
          if (A && A.kind === 'slam' && (this.K.p2 || g.camp?.adv) && !A.again && !g.cutscene) { this.endAct(); this.start('slam', { again: true }); this.K.attacked(this); break; }
          if (A && A.kind === 'sweep' && g.camp?.ext && !A.chain && !g.cutscene) { this.endAct(); this.start('slam', { again: true, chain: true }); this.K.attacked(this); break; }
          this.mode = 'lift'; this.mt = 0; this.endAct();
        }
        break;
      case 'swind': { pose = 'lie'; rate = 4; tiltT = 0; A.tele.set(clamp01(this.mt / A.wind)); this.yaw += (A.a - this.yaw) * Math.min(1, dt * 4); this.sweepOff = -A.dir * .6 * clamp01(this.mt / A.wind);
        if (this.mt >= A.wind) { this.mode = 'sweep'; this.mt = 0; sfx('heavy_swing', { heavy: true }); sfx('tail_strike'); g.shake?.(.3); }
        break; }
      case 'sweep': { pose = 'lie'; rate = 8; tiltT = 0; const k = smooth(0, .75, this.mt), off = A.dir * (A.band * k - .6 * (1 - k)); this.sweepOff = off;
        // it drags across the band: whoever it passes over is thrown along its way
        for (const v of [p, ...g.allies]) {
          if (!v || v.dead || A.hit.has(v)) continue;
          const dx = v.pos.x - this.base.x, dz = v.pos.z - this.base.z, along = dx * Math.sin(A.a) + dz * Math.cos(A.a), across = dx * A.px + dz * A.pz;
          if (along > -1 && along < A.len && Math.abs(across - off) < 1.5 + (v.radius || .4)) { A.hit.add(v); v.damage(this.dmg * 1.1, tmp2.set(v.pos.x - A.px * A.dir, 0, v.pos.z - A.pz * A.dir), { heavy: true, cat: 'boss' }); v.knock?.set(A.px * A.dir * 13, 0, A.pz * A.dir * 13); }
        }
        if (Math.random() < dt * 30) { const along = 2 + Math.random() * (A.len - 4); g.fx.spawn(tmp.set(this.base.x + Math.sin(A.a) * along + A.px * off, SHIP.D + .3, this.base.z + Math.cos(A.a) * along + A.pz * off), 2, { colors: ['#8a6438', '#c8a060', '#ffffff'], speed: 3, life: .5, gravity: 10, size: .14 }); }
        if (!A.struck && this.mt > .3) { A.struck = true; this.K.hull(-.02); g.impact?.(.22, A.px * A.dir, A.pz * A.dir); g.shake?.(.1); g.sound?.krakenStrike?.(.5); }
        if (this.mt > .75 && A.tele) { A.tele.kill(); A.tele = null; }
        if (this.mt > 1.2) { if (A.tele) { A.tele.kill(); A.tele = null; } this.toLie(); }
        break; }
      case 'gwind': { pose = 'wind'; rate = 4; tiltT = -.2; A.tele.set(clamp01(this.mt / A.wind)); this.yaw += (A.a - this.yaw) * Math.min(1, dt * 6);
        if (this.mt >= A.wind) { this.mode = 'grab'; this.mt = 0; A.tele.kill(); A.tele = null; sfx('heavy_swing', { heavy: true }); }
        break; }
      case 'grab': pose = 'slam'; rate = 14; tiltT = 0;
        if (!A.struck && this.mt > .18) {
          A.struck = true; sfx('splash');
          if (p && !p.dead && p.roll < 0 && Math.hypot(p.pos.x - A.x, p.pos.z - A.z) < A.r + (p.radius || .4) && !this.K.realm.inCab(p.pos.x, p.pos.z) && !this.K.held) {
            this.K.held = this; A.hits = 0; this.mode = 'hold'; this.mt = 0; g.shake?.(.4); sfx('crack', { heavy: true });
            g.ui?.toast?.(t(L('הזרוע תפסה אותך! הכי לה או התגלגלי כדי להשתחרר!', 'The arm has you! Strike it or roll to break free!')), 2600);
            break;
          }
        }
        if (this.mt > .5) this.toLie();
        break;
      case 'hold': pose = 'lie'; rate = 6; tiltT = 0; this.hold(dt); break;
      case 'iwind': { pose = 'wind'; rate = 3; tiltT = -.5; liftT = 1.5; const k = clamp01(this.mt / A.wind); for (const t2 of A.teles) t2.set(k);
        if (Math.random() < dt * 14) { this.rig.segs[N_SEG - 2].getWorldPosition(tmp); g.fx.spawn(tmp, 1, { colors: ['#0b0510', '#261236'], speed: .6, life: .6, gravity: 5, size: .16 }); }
        if (this.mt >= A.wind) {
          this.mode = 'ink'; this.mt = 0; for (const t2 of A.teles) t2.kill(); A.teles = null; sfx('wave_crash', { vol: .6 }); sfx('boss_hiss', { vol: .8 });
          this.rig.segs[N_SEG - 2].getWorldPosition(tmp);
          for (const q of A.pts) { for (let i = 0; i < 6; i++) { const u = i / 6; g.fx.spawn(tmp2.set(lerp(tmp.x, q.x, u), lerp(tmp.y, SHIP.D + .5, u) + Math.sin(u * Math.PI) * 3, lerp(tmp.z, q.z, u)), 2, { colors: ['#0b0510', '#261236', '#371a4c'], speed: .5, life: .35, gravity: 0, size: .3 }); } }
          this.hurt((v) => A.pts.some((q) => Math.hypot(v.pos.x - q.x, v.pos.z - q.z) < A.r + (v.radius || .4)) && !this.K.realm.inCab(v.pos.x, v.pos.z), .75);
          for (const q of A.pts) this.K.inkPool(q.x, q.z, A.r + .2);
        }
        break; }
      case 'ink': pose = 'idle'; rate = 3; if (this.mt > .9) { this.mode = 'lift'; this.mt = 0; this.endAct(); } break;
      case 'lift': pose = 'idle'; rate = 3; yawK = 1; this.sweepA *= Math.max(0, 1 - dt * 4); this.sweepOff *= Math.max(0, 1 - dt * 4); if (this.mt > .8) { this.mode = 'idle'; this.mt = 0; this.sweepOff = 0; this.cd = ((this.K.p2 ? 1 : 1.6) + Math.random() * 1.6) * (g.camp ? g.camp.rec : 1); } break;
      case 'sink': pose = 'sink'; liftT = -12 * AK; rate = 2; if (Math.random() < dt * 8) this.splash(4);
        if (this.mt > 1.6) { this.mode = 'sub'; this.rig.root.visible = false; if (this.spot) this.spot.arm = null; this.spot = null; this.K.sunk(this); return; }
        break;
    }
    if (this.mode === 'idle' || this.mode === 'lift') this.yaw += (this.spot.yaw - this.yaw) * Math.min(1, dt * 2 * (yawK || 1));
    if (this.mode === 'hold' && A) this.yaw += (A.a - this.yaw) * Math.min(1, dt * 6);
    // pose the chain (springs: see pose)
    this.pose(dt * sl, pose, tt);
    this.liftY += ((this.mode === 'rise' ? 0 : liftT) - this.liftY) * Math.min(1, dt * (this.mode === 'rise' ? 3 : this.mode === 'sink' ? 2.2 : 4));
    this.tiltX += (tiltT - this.tiltX) * Math.min(1, dt * (this.mode === 'slam' || this.mode === 'grab' ? 14 : 3));
    this.rig.lift.position.y = this.liftY; this.rig.tilt.rotation.x = this.tiltX;
    const f = this.rig.foam; f.scale.setScalar(1 + Math.sin(tt * 2.2) * .08 + (this.mode === 'rise' || this.mode === 'sink' ? .4 : 0)); f.rotation.z += dt * .4;
    // where blows land on it: its base at the rail, or the middle of the part lying across the deck
    const lying = this.mode === 'lie' || this.mode === 'slam' || this.mode === 'sweep' || this.mode === 'swind' || this.mode === 'hold' || this.mode === 'grab', a = this.yaw + this.sweepA;
    const d = lying ? 7 : .4, so = this.sweepOff || 0, px = Math.cos(this.spot?.yaw ?? 0), pz = -Math.sin(this.spot?.yaw ?? 0);
    this.pos.set(this.base.x + Math.sin(a) * d + px * so, SHIP.D, this.base.z + Math.cos(a) * d + pz * so);
    // water running off it
    if (!this.hidden && Math.random() < dt * 8) { const s = this.rig.segs[4 + Math.floor(Math.random() * 8)]; s.getWorldPosition(tmp); g.fx.spawn(tmp, 1, { colors: ['#cfe8f4', '#9ac8e0'], speed: .4, life: .7, gravity: 9, size: .14 }); }
    this.sync();
  }
  // round 33 (Roy: "the arms must move much more, and naturally"): every segment's bend, sway and twist, and the whip's curl,
  // are springs pulled toward a target: the pose's bend plus a wave travelling from base to tip (each arm on its own phase,
  // ph0), a slow writhe while it is up (the tip curling in and opening out), a coil wound tight, trembling, before a blow;
  // stiff and under-damped in the blow itself, so it overshoots and the tip whips on after it lands (the follow-through),
  // and softer toward the tip so the tip lags the base. The twist turns each segment about its length: the suckers roll
  // round with it
  pose(dt, pose, tt) {
    const m = this.mode, ph = this.ph0, R = this.rig, N = N_SEG;
    const coil = m === 'wind' || m === 'gwind' || m === 'iwind', strike = m === 'slam' || m === 'grab', down = m === 'lie' || m === 'hold' || m === 'swind' || m === 'sweep', free = !(coil || strike || down);
    const wk = coil ? smooth(0, 1, this.mt / (this.act?.wind || 1)) : 0;
    const w0 = strike ? 21 : down ? 10 : coil ? 7 : 4.2, z0 = strike ? .5 : down ? .4 : coil ? .75 : .55;
    const n = Math.min(12, Math.ceil(dt * w0 / .2)), h = dt / n;
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      let b = POSE[pose](tt, i), sd = 0, tw = 0;
      if (free) { b += Math.sin(tt * 1.25 - i * .52 + ph) * (.05 + .1 * f) + Math.sin(tt * .45 + ph * 1.7) * .035; sd = Math.sin(tt * .85 - i * .42 + ph * 1.3) * (.04 + .1 * f); tw = Math.sin(tt * .6 - i * .33 + ph * .7) * .11; }
      else if (coil) { if (i >= 7) b += (.12 + (i - 7) * .055) * wk; if (i >= 6) tw = .13 * wk; sd = Math.sin(tt * 2.2 - i * .5 + ph) * .03; b += Math.sin(tt * 19 - i * 1.3) * .012 * wk; }
      else if (down) { sd = Math.sin(tt * 1.6 - i * .5 + ph) * .025 * f + (m === 'hold' ? Math.sin(tt * 9 - i) * .05 : 0); if (i > 8) tw = Math.sin(tt * 2.4 - i * .7 + ph) * .1; }
      const w = w0 * (1 - .42 * f), z = strike ? (i < 6 ? .55 : .26) : z0, c = 2 * z * w, ww = w * w, wt = w * 1.25, ct = 2 * z * wt;
      let x = this.cur[i], v = this.vb[i], y = this.side[i], vy = this.vs[i], q = this.tw[i], vq = this.vt[i];
      for (let s = 0; s < n; s++) {
        v += (ww * (b - x) - c * v) * h; x += v * h;
        vy += (ww * (sd - y) - c * vy) * h; y += vy * h;
        vq += (wt * wt * (tw - q) - ct * vq) * h; q += vq * h;
      }
      this.cur[i] = x; this.vb[i] = v; this.side[i] = y; this.vs[i] = vy; this.tw[i] = q; this.vt[i] = vq;
      R.segs[i].rotation.set(x, q, y);
    }
    // the whip: curls (suckers in) and opens slowly while it is up, wound tight in the coil, flung straight in the blow
    const cT = free ? .3 + .55 * (.5 + .5 * Math.sin(tt * .42 + ph * 2.3)) : coil ? .35 + 1.1 * wk : strike ? -.1 : .3 + .2 * Math.sin(tt * 1.7 + ph);
    const cw = strike ? 16 : 5, cn = Math.min(12, Math.ceil(dt * cw / .2)), chh = dt / cn;
    for (let s = 0; s < cn; s++) { this.curlV += (cw * cw * (cT - this.curl) - 2 * .35 * cw * this.curlV) * chh; this.curl += this.curlV * chh; }
    R.tipSegs.forEach((s2, j) => { s2.rotation.x = this.curl * (.5 + .3 * j); s2.rotation.z = Math.sin(tt * 2 + j + ph) * .08; });
  }
  damage(amount, from, o = {}) {
    if (this.dead || this.hidden || this.mode === 'sub' || !this.open) return false; // (up out of the sea it cannot be hurt)
    const lying = this.mode === 'lie', holding = this.mode === 'hold';
    if (holding && this.act) this.act.hits = (this.act.hits || 0) + 1; // (three blows on the arm that holds her: it lets go)
    const r = super.damage(amount * (holding ? 1.5 : lying ? 1.3 : 1), from, { ...o, stun: 0, stagger: 0, knock: 0 });
    if (this.flashT > 0) for (const [m] of this.mats) m.material = WHITE_K;
    this.K.drawBar();
    return r;
  }
  petrify(dur) { this.slowBy(.5, dur * .6); }
  restoreMats() { for (const [m, mt] of this.mats) m.material = mt; pxRig(this.rig.root); }
  // it does not just vanish: it thrashes, spills ink and sinks
  die() {
    if (this.dead) return;
    const g = this.g; this.endAct(); this.hp = 0; this.dead = true; this.restoreMats(); this.bar.removeFromParent();
    g.sound?.deathAt?.('marine', this.pos, 'huge'); sfx('boss_roar', { vol: .7 }); g.shake?.(.5); // (Roy 06.11: an arm's own kill groan, no kill_blow string)
    g.onEnemyKilled?.(this);
    this.K.armDied(this);
    let t2 = 0; const R = this.rig, spot = this.spot;
    g.updaters.push({ fn: (dt) => {
      t2 += dt; for (let i = 0; i < N_SEG; i++) R.segs[i].rotation.x += (Math.sin(t2 * 9 - i) * .5 - R.segs[i].rotation.x) * Math.min(1, dt * 6);
      R.lift.position.y -= dt * (2 + t2 * 5);
      if (Math.random() < .5) g.fx.spawn(tmp.set(this.base.x + (Math.random() - .5) * 2, .4, this.base.z + (Math.random() - .5) * 2), 3, { colors: ['#170a22', '#371a4c', '#0b0510'], speed: 2.4, life: 1.4, gravity: -.5, size: .35, spread: 1.2 });
      if (t2 > 2) { R.root.removeFromParent(); if (spot) spot.arm = null; return false; }
      return true;
    } });
  }
  dispose() { this.endAct(); if (this.coil) { this.coil.removeFromParent(); this.coil.traverse((o) => o.geometry?.dispose?.()); this.coil = null; } super.dispose(); }
}

// the Kraken itself: never seen, only its arms. It brings them up round the hull (two at once, three under 60%, four
// under 25%), keeps them from striking all at once, sums their health on the boss bar, breaks the deck where they land
class Kraken {
  constructor(g, F, realm) {
    this.g = g; this.F = F; this.realm = realm; this.arms = []; this.t = 0; this.done = false; this.lastAtk = -9; this.decals = [];
    this.held = null; this.grabCd = 6; this.inkCd = 4; this.pools = []; // (the arm holding her; the grab's and the ink's own waits; the ink on the deck)
    // where arms come up: along both sides and at the bow, each aimed at the deck
    this.spots = [];
    for (const sx of [-1, 1]) for (const z of [-8, 0, 8, 15.5]) this.spots.push({ x: sx * (hwZ(z) + 1.7), z, yaw: -sx * HP + (z > 10 ? -sx * -.14 : 0), arm: null });
    this.spots.push({ x: 0, z: SHIP.L / 2 + 2.6, yaw: Math.PI, arm: null });
    for (let i = 0; i < ARMS; i++) { const s = this.spots[i % this.spots.length]; this.arms.push(g.spawnEnemy('krakenArm', s.x, s.z, { level: KRAKEN_LEVEL, night: false, kraken: this })); }
    this.armMax = this.arms[0].maxHp; this.ui = bossBar(KRAKEN_NAME, KRAKEN_TITLE); this.ghost = 1; this.cue = 0; if (g.camp) barTicks(this.ui, [.5, .25]); this.drawBar(); // (Roy 10.12, campaign: the phases are marked on the bar and named)
    this.nextUp = 0; realm.kraken = this;
  }
  get p2() { return this.hp() < .5; }
  hp() { let s = 0; for (const a of this.arms) s += a.dead ? 0 : Math.max(0, a.hp); return s / (this.armMax * ARMS); }
  drawBar() {
    if (!this.ui) return;
    const k = this.hp(); this.ghost = Math.max(k, this.ghost - .004);
    if (this.g.camp && this.cue < 2 && k < (this.cue ? .25 : .5)) { this.cue++; barBanner(this.ui, this.cue === 1 ? L('שלב ב: הים זועם', 'PHASE II: THE SEA RAGES') : L('שלב ג: שמונה זרועות', 'PHASE III: ALL ARMS'), this.cue === 1 ? '#9a6aff' : '#ff4a6a'); this.g.shake?.(.5); sfx('boss_roar'); }
    this.ui.querySelector('.bb-fill').style.width = (k * 100).toFixed(1) + '%'; this.ui.querySelector('.bb-ghost').style.width = (this.ghost * 100).toFixed(1) + '%';
  }
  hideBar() { if (this.ui) { this.ui.classList.add('gone'); const el = this.ui, tok = el.tok; setTimeout(() => { if (el.tok === tok) el.hidden = true; }, 900); this.ui = null; } }
  // two arms never strike in the same breath
  canAttack() { return this.g.time - this.lastAtk > (this.p2 ? .9 : 1.4); }
  attacked() { this.lastAtk = this.g.time; }
  sunk() {}
  armDied() {
    this.drawBar();
    if (this.arms.every((a) => a.dead)) this.slain();
  }
  hull(d) { this.F.hullHit(d); }
  // a blow on the deck breaks the planks where it lands (round 33, Roy: "visible deck damage"): a torn hole with splintered
  // plank ends standing up round it, cracks running out along the planks, and chunks of wood flung up that tumble, bounce and
  // stay where they fall; the frame jolts (g.impact, main.js) and the music hears it (g.sound.krakenStrike). Up to a dozen
  // breaks stay till port, on the ship's body so they roll with her. s: its size
  hitDeck(x, z, s = 1) {
    const g = this.g, body = this.realm.ship?.body || this.realm.root; this.hull(-.035 * Math.min(1.2, s));
    g.impact?.(.4 * s, x / 12, 0); g.shake?.(.12 * s);
    g.sound?.krakenStrike?.(clamp01(s / 1.5));
    g.fx.spawn(tmp.set(x, SHIP.D + .3, z), Math.round(22 * s), { colors: ['#8a6438', '#5a3a20', '#c8a060', '#ffffff'], speed: 6 + s * 2, life: .9, gravity: 12, size: .18, spread: 1.6 * s });
    g.skillFx?.ring?.({ x, y: SHIP.D + .1, z }, { r0: .4, r1: 3 * s, color: '#c8acc0', life: .45 });
    if (this.decals.length >= 12) { const old = this.decals.shift(); old.removeFromParent(); }
    const R = Math.random, grp = new THREE.Group(); grp.position.set(x, SHIP.D, z); body.add(grp);
    const k = .75 + .35 * Math.min(1.5, s), PL = ['#a8844a', '#94704a', '#70502c', '#c8a060'];
    // the hole: a ragged dark gap, its edge a rim of torn, paler wood
    const n = 9, pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, r = (.55 + R() * .45) * k; pts.push(new THREE.Vector2(Math.cos(a) * r * 1.25, Math.sin(a) * r * .8)); }
    const sh = new THREE.Shape(pts), rimS = new THREE.Shape(pts.map((p) => p.clone().multiplyScalar(1.22)));
    const deckM = (c) => { const m = mat(c); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; return m; };
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(rimS), deckM('#d8b070')); rim.rotation.x = -HP; rim.position.y = .02; grp.add(rim);
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(sh), deckM('#120a06')); hole.rotation.x = -HP; hole.position.y = .03; grp.add(hole);
    // splintered plank ends round the hole, tipped up and outward
    for (let i = 0; i < 10; i++) {
      const p = pts[i % n], ox = p.x * 1.05, oz = -p.y * 1.05, yaw = Math.atan2(ox, oz), L = (.35 + R() * .5) * k;
      const sp = box(grp, .16 + R() * .1, .07, L, PL[i % 4], ox, .1 + R() * .08, oz);
      sp.rotation.order = 'YXZ'; sp.rotation.y = yaw + (R() - .5) * .5; sp.rotation.x = -(.3 + R() * .7); sp.rotation.z = (R() - .5) * .5;
      if (i % 2) { const sl = box(grp, .05, .05, L * .6, '#e0c08a', ox * 1.08, .16, oz * 1.08, { noShadow: true }); sl.rotation.order = 'YXZ'; sl.rotation.y = yaw + .4; sl.rotation.x = -.9; }
    }
    // cracks running out along the planks (the planks run fore and aft: the ship's z)
    for (let i = 0; i < 6; i++) {
      const along = i % 2 ? 1 : -1, len = (.8 + R() * 1.4) * k, xo = (R() - .5) * 1.4 * k, zo = along * (.7 * k + len / 2);
      const c = new THREE.Mesh(new THREE.PlaneGeometry(.05 + R() * .04, len).rotateX(-HP), deckM('#2a1408')); c.rotation.y = (R() - .5) * .25; c.position.set(xo, .025, zo); grp.add(c);
    }
    // the chunks: flung up and out, tumbling; they bounce on the planks and lie where they stop
    const bits = [];
    for (let i = 0; i < Math.round(7 * Math.min(1.5, s)); i++) {
      const a = R() * TAU, sp = 2.5 + R() * 3.5, L = .2 + R() * .45, b = box(grp, L, .07 + R() * .05, .12 + R() * .1, PL[i % 4], 0, .15, 0);
      bits.push({ m: b, v: new THREE.Vector3(Math.cos(a) * sp, 4 + R() * 4, Math.sin(a) * sp), w: new THREE.Vector3(R() * 14 - 7, R() * 14 - 7, R() * 14 - 7), h: .04, rest: false });
    }
    let life = 0;
    g.updaters.push({ fn: (dt) => {
      life += dt; let moving = false;
      for (const B of bits) {
        if (B.rest) continue; moving = true; const m = B.m;
        B.v.y -= 22 * dt; m.position.addScaledVector(B.v, dt); m.rotation.x += B.w.x * dt; m.rotation.y += B.w.y * dt; m.rotation.z += B.w.z * dt;
        if (m.position.y < B.h && B.v.y < 0) { // a bounce, less each time; then it lies flat
          m.position.y = B.h; B.v.y *= -.32; B.v.x *= .5; B.v.z *= .5; B.w.multiplyScalar(.45);
          if (Math.abs(B.v.y) < .9) { B.rest = true; m.rotation.x = 0; m.rotation.z = 0; m.position.y = B.h; }
        }
      }
      return moving && life < 4 && !!grp.parent;
    } });
    this.decals.push(grp);
  }
  // a pool of ink where a gob landed: it spreads, glistens and fades over ~8 s; standing in it slows her
  inkPool(x, z, r) {
    const grp = new THREE.Group(); grp.position.set(x, SHIP.D + .02 + this.pools.length * .002, z);
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 18), new THREE.MeshBasicMaterial({ color: '#12081c', transparent: true, opacity: .9, depthWrite: false })); m.rotation.x = -HP; grp.add(m);
    for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, d = r * (.7 + Math.random() * .5), b = new THREE.Mesh(new THREE.CircleGeometry(r * (.18 + Math.random() * .2), 8), m.material); b.rotation.x = -HP; b.position.set(Math.sin(a) * d, .001, Math.cos(a) * d); grp.add(b); }
    const gl = new THREE.Mesh(new THREE.CircleGeometry(r * .25, 8), new THREE.MeshBasicMaterial({ color: '#6a4a8a', transparent: true, opacity: .5, depthWrite: false })); gl.rotation.x = -HP; gl.position.set(r * .2, .003, -r * .25); grp.add(gl);
    grp.scale.setScalar(.3); this.realm.root.add(grp);
    this.g.fx.spawn(tmp.set(x, SHIP.D + .3, z), 18, { colors: ['#0b0510', '#261236', '#371a4c'], speed: 4, life: .7, gravity: 10, size: .2, spread: r * .6 });
    this.pools.push({ grp, mat: m.material, x, z, r, t: 0, life: 8 });
  }
  tickPools(dt) {
    const p = this.g.player;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const P = this.pools[i]; P.t += dt; const k = P.t / P.life;
      P.grp.scale.setScalar(Math.min(1, .3 + P.t * 3)); P.mat.opacity = .9 * (1 - smooth(.7, 1, k));
      if (p && !p.dead && Math.hypot(p.pos.x - P.x, p.pos.z - P.z) < P.r * Math.min(1, .3 + P.t * 3) && k < .85) p.slowBy?.(.5, .35, '#4a2a6a');
      if (k >= 1) { P.grp.removeFromParent(); this.pools.splice(i, 1); }
    }
  }
  update(dt) {
    this.tickPools(dt);
    if (this.done) return;
    this.t += dt; this.grabCd -= dt; this.inkCd -= dt;
    // the strip along the rail is shut while it fights (the realm's blocked): whoever is in it is eased back onto the deck
    for (const v of [this.g.player, ...this.g.allies]) {
      if (!v || v.dead || Math.abs(v.pos.x) > 30 || this.held?.act && v === this.g.player) continue;
      const lim = fightHW(v.pos.x, v.pos.z) - .05;
      if (Math.abs(v.pos.x) > lim) v.pos.x += (Math.sign(v.pos.x) * lim - v.pos.x) * Math.min(1, dt * 10);
    }
    const up = this.arms.filter((a) => !a.dead && a.mode !== 'sub').length, k = this.hp(), want = k < .25 ? 4 : k < .6 ? 3 : 2;
    this.nextUp -= dt;
    if (up < want && this.nextUp <= 0) {
      const sub = this.arms.filter((a) => !a.dead && a.mode === 'sub'), free = this.spots.filter((s) => !s.arm);
      if (sub.length && free.length) {
        // nearer VAL first, mostly
        const p = this.g.player; free.sort((a, b) => (p ? Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z) : 0) + (Math.random() - .5) * 8);
        sub[Math.floor(Math.random() * sub.length)].emerge(free[0]); this.nextUp = 1.2 + Math.random() * 1.8;
      }
    }
    this.drawBar();
  }
  realmTick() {}
  // all eight arms cut: the ink comes up black, the sea calms, the spoils on deck by VAL
  slain() {
    if (this.done) return; this.done = true;
    const g = this.g, p = g.player, H = g.hero;
    this.hideBar(); g.shake?.(1); g.flash?.(.4, '#e6d4f4'); sfx('boss_roar', { heavy: true }); g.sound?.deathAt?.('boss'); sfx('quest_done'); // (Roy 06.11: the Kraken's kill groan)
    for (let i = 0; i < 6; i++) setTimeout(() => g.fx.spawn(tmp.set((Math.random() - .5) * 28, .5, (Math.random() - .5) * 48), 30, { colors: ['#0b0510', '#261236', '#62337c'], speed: 4, life: 2, gravity: -.6, size: .5, spread: 3 }), i * 250);
    const at = p ? { x: p.pos.x, z: p.pos.z } : { x: 0, z: 0 }, lvl = KRAKEN_LEVEL, rnd = Math.random, drops = [];
    for (let i = 0; i < 3; i++) drops.push(...bossDrops('story', lvl, rnd, H?.level));
    if (!drops.length && itemRoll(rnd)) drops.push([dropItem(lvl, 1, rnd, { heroLvl: H?.level }), 1]); // (BETA ONLINE: not always, drops.js DROPS.online) // never empty-handed: one Masterwork at least
    drops.push(['drachma', 400 + Math.floor(rnd() * 300)], [potionFor('hp', lvl), 3], [potionFor('mp', lvl), 2], ['relic', 1]);
    drops.forEach(([id, n], i) => setTimeout(() => { try { g.dropLoot(id, n, at.x + (Math.random() - .5) * 1.5, at.z + (Math.random() - .5) * 1.5, true); } catch (e) { console.warn('kraken drop', id, e); } }, 600 + i * 220));
    g.ui.discover?.(TX.krakenDead, TX.krakenDeadSub);
    g.flags.krakenSlain = (g.flags.krakenSlain || 0) + 1;
    this.F.krakenOver(true);
  }
  // time is up: it lets go
  retreat(quiet) {
    if (this.done) return; this.done = true;
    for (const a of this.arms) if (!a.dead) a.sink();
    this.hideBar();
    if (!quiet) this.g.ui.toast(t(TX.krakenGone), 4200);
    this.F.krakenOver(false);
  }
  dispose() {
    this.hideBar();
    for (const a of this.arms) if (!a.dead) a.dispose();
    for (const d of this.decals) d.removeFromParent(); this.decals = [];
    for (const P of this.pools) P.grp.removeFromParent(); this.pools = [];
    this.held = null; this.realm.kraken = null;
  }
}

// ---------------------------------------------------------------- the ferries
export class Ferry {
  constructor(g) {
    this.g = g; this.list = []; this.R = null; this.voy = null; this.busy = false; this.its = [];
    g.ferries = this.list;
    g.enemyClass = Object.assign(g.enemyClass || {}, { krakenArm: KrakenArm });
    for (const d of g.docks || []) if (d.ferry) this.addPort(d.ferry);
    this.force = qs.get('kraken') === '1' ? 'kraken' : qs.get('kraken') === '0' ? 'calm' : null;
    this.lenT = qs.get('ferryT') ? Math.max(8, +qs.get('ferryT')) : null;
    if (qs.get('ferry')) { const from = qs.get('ferry'), to = qs.get('to'); const go = () => { if (g.state === 'play' && g.player?.rig && !g.cutscene) { this.board(from, to || null); return false; } return true; }; g.updaters.push({ fn: go }); }
  }
  addPort(B) {
    const g = this.g, P = T.PLACES[B.place];
    const F = { ...B, name: B.name || P?.name, built: null, rig: null };
    // the moored ship (lazily built when she comes near), and her captain on the lower deck
    F.feature = g.world.addFeature({
      id: 'ferry_' + B.place, x: B.x, z: B.z, r: 190,
      build: () => {
        const ship = makeShip({ docked: true }); ship.root.position.set(B.x, 0, B.z); ship.root.rotation.y = B.ang;
        // the gangway, ship-local (round 33: solid and railed; Roy "it looked half see-through"): two stringers, thick planks
        // laid across with cleats to climb on, posts with a gilt cap rail and a rope under it each side, a platform over the
        // bulwark and steps down inboard; its foot rests on the pier on a block
        const pl = B.plank, gz = B.gz, X = (s) => B.ps * (B.lat - s), hw = pl.hw, gp = new THREE.Group(); ship.root.add(gp);
        const yAt = (s) => (s < pl.sR - .25 ? .5 + clamp01((s - pl.s0) / (pl.sR - .25 - pl.s0)) * (pl.top - .5) : s < pl.sP ? pl.top : pl.top + (SHIP.D - pl.top) * clamp01((s - pl.sP) / (pl.sS - pl.sP)));
        const sTop = pl.sR - .25, n = Math.max(6, Math.round((sTop - pl.s0) / .32));
        for (const dz of [-hw + .06, hw - .06]) beam(gp, [X(pl.s0), .5, gz + dz], [X(sTop), pl.top - .06, gz + dz], .14, .26, '#4a2c2a'); // the stringers
        for (let i = 0; i < n; i++) { const s = lerp(pl.s0, sTop, (i + .5) / n), y = yAt(s) - .02; const pk = box(gp, (sTop - pl.s0) / n + .04, .1, hw * 2 - .06, i % 3 === 1 ? '#a07448' : i % 3 ? '#94704a' : '#8a6438', X(s), y, gz); pk.rotation.z = -B.ps * Math.atan2(pl.top - .5, sTop - pl.s0); if (i % 2 === 0) box(gp, .07, .07, hw * 2 - .3, '#5a3428', X(s), y + .08, gz, { noShadow: true }); }
        box(gp, .5, .16, hw * 2 + .1, '#4a2c2a', X(pl.s0 + .15), .55, gz); // the foot block on the pier
        box(gp, pl.sP - sTop + .1, .14, hw * 2, '#a07448', X((sTop + pl.sP) / 2), pl.top - .05, gz); // the platform over the rail
        for (let i = 0; i < 4; i++) { const s = pl.sP + (i + .5) * (pl.sS - pl.sP) / 4, y = yAt(s); box(gp, (pl.sS - pl.sP) / 4 + .02, .1, hw * 2, '#a07448', X(s), y - .05, gz); box(gp, .05, pl.top - y + .05, hw * 2, '#4a2c2a', X(s - (pl.sS - pl.sP) / 8), (y + pl.top) / 2 - .05, gz); }
        for (const dz of [-hw - .04, hw + .04]) {
          const posts = [];
          for (let k = 0; k <= 5; k++) { const s = lerp(SHIP.pierW - .05, pl.sS - .1, k / 5), y = yAt(s); tcyl(gp, .055, .07, 1, '#4a2c2a', X(s), y + .5, gz + dz, 6); ball(gp, .07, GOLDS[3], X(s), y + 1.02, gz + dz, 0, { noShadow: true }); posts.push([X(s), y + 1, gz + dz]); }
          for (let k = 0; k < posts.length - 1; k++) { beam(gp, posts[k], posts[k + 1], .08, .08, GOLDS[3]); swag(gp, [posts[k][0], posts[k][1] - .4, posts[k][2]], [posts[k + 1][0], posts[k + 1][1] - .4, posts[k + 1][2]], .12, .028); }
        }
        // the pier's rope railings (pierRails): posts with gilt caps, two ropes between them, stout bollards at the gangway's gap
        for (const R of B.rails) {
          const [ax, az] = R.a, [bx, bz] = R.b, L2 = Math.hypot(bx - ax, bz - az), np = Math.max(1, Math.round(L2 / 2.2));
          const pts = []; for (let k = 0; k <= np; k++) { const u = k / np, x = lerp(ax, bx, u), z = lerp(az, bz, u); pts.push([x, z]); tcyl(gp, .07, .09, 1.05, '#5a3428', x, 1.0, z, 6); ball(gp, .085, GOLDS[3], x, 1.56, z, 0, { noShadow: true }); }
          for (let k = 0; k < np; k++) for (const [y, sg] of [[1.38, .16], [.95, .1]]) swag(gp, [pts[k][0], y, pts[k][1]], [pts[k + 1][0], y, pts[k + 1][1]], sg, .032);
        }
        for (const dz of [-1.05, 1.05]) { const x = B.ps * (B.lat - SHIP.pierW + .15), z = gz + dz; tcyl(gp, .16, .2, .8, '#4a2c2a', x, .9, z, 8); tcyl(gp, .21, .21, .1, GOLDS[2], x, 1.15, z, 8, { noShadow: true }); ball(gp, .12, GOLDS[3], x, 1.32, z, 0, { noShadow: true }); }
        // the jetty on piles from the pier's end (ship-local: the pier's axis is x = ps * lat), as wide as the pier
        if (B.ext > 0) {
          const jx = B.ps * B.lat, z0 = B.dock.len - B.zc - .5, z1 = z0 + B.ext + .5, jl = z1 - z0, jw = SHIP.pierW * 2;
          box(gp, jw, .14, jl, '#8a6438', jx, .43, (z0 + z1) / 2);
          for (let z = z0 + .3; z < z1; z += .6) box(gp, jw + .1, .03, .08, '#4a2c2a', jx, .51, z, { noShadow: true });
          for (let z = z0 + 1; z <= z1; z += 2.6) for (const sx of [-1, 1]) { tcyl(gp, .12, .14, 3.2, '#4a2c2a', jx + sx * (jw / 2 - .1), -1.05, z, 6); tcyl(gp, .13, .13, .08, GOLDS[2], jx + sx * (jw / 2 - .1), .58, z, 6, { noShadow: true }); }
        }
        // mooring lines to the pier (and to the water off its end)
        for (const z of [-16, 16]) { const pz = Math.max(-B.zc + 1, Math.min(B.dock.len - B.zc - 1, z * .6)); rod(gp, [B.ps * (railX(z) - .1), topU(uOf(z)), z], [B.ps * (B.lat - SHIP.pierW + .3), .7, pz], .045, '#c8a870', 3, { noShadow: true }); }
        // the captain, on the pier at the gangway's foot, facing the town
        const cap = makeCaptain(), cl = B.capLocal; cap.root.position.set(cl.x, .5, cl.z); cap.root.rotation.y = Math.atan2(B.ps * .45, -1); ship.root.add(cap.root);
        F.rig = cap; F.anim = { moving: false }; F.ship = ship;
        const lamps = ship.lampsLocal.map((l) => { const [x, z] = turn(l.x, l.z, B.ang); return { x: B.x + x, y: l.y, z: B.z + z, color: l.color, r: l.r, i: l.i }; });
        return { root: ship.root, colliders: berthColliders(B), lamps,
          update: (dt) => { ship.update(dt, 0); if (cap.armL) animateRig(cap, dt, F.anim); },
          dispose: () => { F.rig = null; F.ship = null; } };
      },
    });
    F.use = g.addInteract({ pos: { x: B.cap.x, z: B.cap.z }, r: 3.4, h: 2.2, label: TX.talkLabel, cond: () => !g.world.realm && !this.busy, onUse: () => this.talk(F) });
    this.list.push(F);
  }
  // the ports across the water from F: the nearest in each of the eight directions, nearest first, up to six
  dests(F) {
    const best = new Map();
    for (const o of this.list) {
      if (o === F) continue; const dx = o.x - F.x, dz = o.z - F.z, d = Math.hypot(dx, dz); if (d < 220) continue;
      const a = (Math.atan2(dx, -dz) + TAU) % TAU, sec = Math.round(a / (TAU / 8)) % 8;
      if (!best.has(sec) || best.get(sec).d > d) best.set(sec, { F: o, d, sec });
    }
    let out = [...best.values()].sort((a, b) => a.d - b.d).slice(0, MAX_DESTS);
    if (out.length < 4) { const more = this.list.filter((o) => o !== F && !out.some((q) => q.F === o)).map((o) => { const dx = o.x - F.x, dz = o.z - F.z; return { F: o, d: Math.hypot(dx, dz), sec: Math.round(((Math.atan2(dx, -dz) + TAU) % TAU) / (TAU / 8)) % 8 }; }).sort((a, b) => a.d - b.d); out = out.concat(more.slice(0, 4 - out.length)); }
    return out;
  }
  fighting() { const g = this.g; return typeof g.inCombat === 'function' ? !!g.inCombat() : !!g.inCombat && g.enemies.some((e) => !e.dead && e.state !== 'idle' && Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z) < 30); }
  async talk(F) {
    const g = this.g, S = g.S; if (this.busy || g.cutscene) return;
    if (F.rig) g.speakers.ferry_cap = F.rig;
    if (this.fighting()) { await S.say('ferry_cap', TX.fight); return; }
    const ds = this.dests(F); if (!ds.length) { await S.say('ferry_cap', TX.none); return; }
    if (!g.flags.ferryMet) { g.flags.ferryMet = 1; await S.say('ferry_cap', TX.first); }
    const opts = ds.map(({ F: o, d, sec }) => { const n = o.name, dir = TX.dirs[sec], km = (d / 1000).toFixed(1); return L(`${n.he} (${dir.he}, ${km} ק"מ)`, `${n.en} (${dir.en}, ${km} km)`); });
    const k = await S.choose('ferry_cap', TX.ask, [...opts, TX.notNow]);
    if (k == null || k < 0 || k >= ds.length) { await S.say('ferry_cap', TX.bye); return; }
    const to = ds[k].F;
    await S.say('ferry_cap', TX.aboard(to.name));
    await this.board(F, to);
  }
  port(id) { return typeof id === 'string' ? this.list.find((f) => f.place === id) : id; }
  realm() { return this.R ||= buildFerryRealm(this.g); }
  // aboard: the crossing's world, VAL on the main deck amidships
  async board(fromId, toId, o = {}) {
    const g = this.g; if (this.busy || g.world.realm) return false;
    const F = this.port(fromId) || this.list[0]; let to = this.port(toId); if (!to || to === F) to = this.dests(F)[0]?.F; if (!F || !to) return false;
    this.busy = true; const wasCut = g.cutscene; g.cutscene = true;
    try {
      sfx('board'); await g.fade(1, .7);
      const kraken = o.kraken ?? (this.force === 'kraken' ? true : this.force === 'calm' ? false : Math.random() < KRAKEN_CHANCE);
      const R = this.realm(), sky = g.world.sky;
      const lk = LOOK.sun || 1, lh = LOOK.hemi || 1;
      R.base = { sun: sky.sun.color.clone(), sky: sky.hemi.color.clone(), ground: sky.hemi.groundColor.clone(), fog: sky.fogColor.clone(), sunI: sky.sun.intensity / lk, hemiI: sky.hemi.intensity / lh, night: sky.night, lamps: sky.night > .3 };
      R.update(0, g.time); R.storm = 0; R.landK = 0; R.music = 'sea'; R.speed = 7; R.setLand?.(to.arrive.x, to.arrive.z, to.place); // (round 33: the coast ahead in the port's own kind)
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      g.realmReturn = [to.arrive.x, to.arrive.z]; g.realmCheckpoint = R.points.cabin;
      g.world.enterRealm(R);
      await g.teleport(R.points.board.x, R.points.board.z);
      g.player.facing = 0; g.song = null; g.musicAuto = true;
      const dur = this.lenT ? this.lenT * (kraken ? 2.5 : 1) : kraken ? KRAKEN_T : VOYAGE_T;
      this.voy = { from: F, to, t: 0, dur, kraken, hull: 1, kr: null, warned: false, landHo: false, over: false, capT: 8 };
      this.addUses(R);
      this.hud(true);
      g.ui.discover?.(TX.onBoard, TX.bound(to.name));
      this.shot('board');
      return true;
    } finally {
      g.cutscene = wasCut; this.busy = false;
      g.fade(0, 1);
    }
  }
  addUses(R) {
    const g = this.g, here = () => g.world.realm === R && !this.busy;
    this.dropUses();
    this.its.push(g.addInteract({ pos: { x: 0, z: SHIP.zQ + .7 }, r: 1.8, h: 2.4, kind: 'quiet', label: TX.cabinDown, cond: here, onUse: () => this.toCabin() }));
    this.its.push(g.addInteract({ pos: { x: CAB.x + 2.9, z: -CAB.hd + .9 }, r: 1.6, h: 2.4, kind: 'quiet', label: TX.deckUp, cond: here, onUse: () => this.toDeck() }));
    this.its.push(g.addInteract({ pos: { x: CAB.x - CAB.hw + 1.3, z: -1.2 }, r: 1.7, h: 1.2, kind: 'quiet', label: TX.rest, cond: () => here() && !!this.voy && !this.voy.over, onUse: () => this.rest() }));
    this.its.push(g.addInteract({ pos: { x: 0, z: SHIP.zB - 1.4 }, r: 2.4, h: 2, kind: 'quiet', label: TX.look, cond: () => here() && !this.look, onUse: () => this.shot('look') }));
    this.its.push(g.addInteract({ pos: { x: 1.05, z: SHIP.zP + 3.1 }, r: 2.2, h: 2.4, kind: 'quiet', label: TX.capTalk, cond: here, onUse: () => this.capTalk() }));
    this.its.push(g.addInteract({ pos: { x: CAB.x + 1.3, z: .15 }, r: 1.5, h: 1.6, kind: 'quiet', label: TX.knuckles, cond: () => here() && !!this.voy && !knucklesOpen(), onUse: () => this.knuckles() }));
  }
  dropUses() { for (const it of this.its) this.g.removeInteract(it); this.its = []; }
  async capTalk() {
    const g = this.g, R = this.R; g.speakers.ferry_cap = R.cap;
    const v = this.voy, kr = v?.kr && !v.kr.done;
    await g.S.say('ferry_cap', kr ? TX.capKraken : TX.capLines[(this.capI = ((this.capI ?? -1) + 1) % TX.capLines.length)]);
  }
  // round 33 (Roy): knucklebones with Nikias at the cabin's table (astragaloi.js). The voyage's clock runs on (it never sets
  // busy), the Kraken does not strike while it is open (cutscene), Esc leaves at any moment, and making port closes it.
  // A won match pays 15 drachmas, three times a voyage at most
  async knuckles() {
    const g = this.g, v = this.voy; if (!v || this.busy || knucklesOpen()) return;
    const wasCut = g.cutscene; g.cutscene = true; this.kbCut = wasCut;
    try {
      await openKnucklebones({ name: TX.sailor, sfx, pay: () => { if ((v.kbPaid || 0) >= 3) return 0; v.kbPaid = (v.kbPaid || 0) + 1; g.onLoot?.('drachma', 15); return 15; } });
    } finally { if (this.kbCut !== undefined) { g.cutscene = this.kbCut; this.kbCut = undefined; } } // (arrive may have taken it over)
  }
  async toCabin() { await this.hop(CAB.x + 2.9, -CAB.hd + 1.3, 0, 'door'); g_toast(this.g, TX.wake, 2600); }
  async toDeck() { await this.hop(0, SHIP.zQ + 1.1, 0, 'door'); }
  async hop(x, z, face, snd) {
    const g = this.g; if (this.busy) return; this.busy = true; const wasCut = g.cutscene; g.cutscene = true;
    try { sfx(snd); await g.fade(1, .35); await g.teleport(x, z); g.player.facing = face; } finally { g.cutscene = wasCut; this.busy = false; g.fade(0, .5); }
  }
  // the bunk: she sleeps until the ship makes port (the Kraken, if it is up, gives up on a ship gone quiet)
  async rest() {
    const g = this.g, v = this.voy; if (!v || this.busy) return; this.busy = true; const wasCut = g.cutscene; g.cutscene = true;
    try {
      g_toast(g, TX.restIn, 2400); await g.fade(1, 1.2);
      if (v.kr && !v.kr.done) v.kr.retreat(true);
      if (g.hero) { g.hero.hp = g.hero.maxHp; g.hero.mp = g.hero.maxMp; }
      v.t = Math.max(v.t, v.dur - 1.5); v.landHo = true; v.restArrive = true;
    } finally { g.cutscene = wasCut; this.busy = false; }
  }
  // camera shots: aboard (from off the beam, low, the sails and the sea), looking out (from over the stern toward the
  // bow and the horizon), land ho (the coast ahead). Any step she takes ends one.
  shot(kind) {
    const g = this.g, p = g.player; if (!p) return;
    const C = kind === 'board' ? { pos: V3(46, 15, -18), look: V3(0, 9, 4), dur: 3.6 } : kind === 'land' ? { pos: V3(3.2, 8.4, 12), look: V3(-2, 2.6, 80), dur: 7 } : { pos: V3(3.2, 8.4, 12), look: V3(-2, 2.2, 70), dur: 30 };
    g.cam.mode = 'manual'; g.cam.locked = false; g.cam.tPos.copy(C.pos); g.cam.tLook.copy(C.look); g.cam.k = kind === 'board' ? 6 : 2.2;
    if (kind === 'board') { g.cam.pos.copy(C.pos); g.cam.look.copy(C.look); }
    const at = p.pos.clone(); let tt = 0;
    this.look = { kind, at, end: () => { if (this.look?.kind === kind) { this.look = null; g.cam.mode = 'follow'; g.cam.locked = false; g.cam.k = 3; } } };
    const L0 = this.look;
    g.updaters.push({ fn: (dt) => { tt += dt; if (this.look !== L0) return false; if (tt > C.dur || g.world.realm !== this.R || (tt > .5 && Math.hypot(p.pos.x - at.x, p.pos.z - at.z) > .3)) { L0.end(); return false; } return true; } });
  }
  hullHit(d) { const v = this.voy; if (!v) return; v.hull = Math.max(0, v.hull + d); }
  // ===== THE KRAKEN FIGHT ENDS HERE: won (all arms cut, Kraken.slain) or not (it let go, Kraken.retreat) =====
  krakenOver(won) {
    const v = this.voy, R = this.R; if (!v) return;
    v.krakenWon = won; R.music = 'sea'; this.g.song = null; this.g.musicAuto = true;
    if (!won && v.t < v.dur - 25) v.dur = Math.min(v.dur, v.t + 25);
  }
  hud(on) {
    const el = hudEl(); el.hidden = !on; if (!on) return;
    el.querySelector('.to').textContent = t(TX.hudTo(this.voy.to.name));
    el.querySelector('.hull span').textContent = t(TX.hull);
  }
  hudTick() {
    const v = this.voy, el = hudEl(); if (!v) return;
    const left = Math.max(0, Math.ceil(v.dur - v.t)), mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
    el.querySelector('.tm').textContent = `${mm}:${ss}`;
    el.querySelector('.fb i').style.width = (clamp01(v.t / v.dur) * 100).toFixed(1) + '%';
    const hl = el.querySelector('.hull'); hl.hidden = !v.kr; if (v.kr) hl.querySelector('i').style.width = (v.hull * 100).toFixed(0) + '%';
  }
  update(dt) {
    const g = this.g, v = this.voy, R = this.R;
    if (!v) return;
    if (g.world.realm !== R) { this.end(); return; } // something else took her out
    // the crossing's clock: a battered hull is slower (never under half pace)
    const rate = v.kr && !v.kr.done ? .5 + .5 * v.hull : 1;
    if (!this.busy) v.t += dt * rate;
    R.speed = 7 * (v.kr && !v.kr.done ? .55 + .45 * v.hull : 1);
    R.storm += ((v.kr && !v.kr.done ? 1 : v.kraken && v.t > KRAKEN_AT - 8 && !v.krakenWon && !v.kr ? .6 : 0) - R.storm) * Math.min(1, dt * .5);
    // the Kraken
    if (v.kraken && !v.kr && v.t > KRAKEN_AT - 7 && !v.warned) { v.warned = true; g.shake?.(.5); sfx('rumble'); g_toast(g, TX.warn, 3200); R.music = 'kraken'; g.song = null; }
    // ===== THE KRAKEN FIGHT STARTS HERE (the arms rise; R.music 'kraken'). It ends in krakenOver (slain or gone) =====
    if (v.kraken && !v.kr && v.t > KRAKEN_AT && !v.restArrive) {
      v.kr = new Kraken(g, this, R); R.music = 'kraken'; g.song = null; sfx('boss_roar', { heavy: true }); g.shake?.(.8);
      g_toast(g, `<b>${t(NAMES.ferry_cap.n)}:</b> ${t(TX.krakenCry)}`, 3600);
      if (!g.flags.krakenHint) { g.flags.krakenHint = 1; setTimeout(() => g_toast(g, TX.krakenHint, 6500), 3800); }
    }
    if (v.kr) { if (!v.kr.done) { v.kr.update(dt); if (v.t > v.dur - 22) v.kr.retreat(); } else v.kr.tickPools(dt); }
    if (v.kr?.done && !v.krDone) { v.krDone = true; }
    // lightning over a Kraken sea
    if (R.storm > .5 && Math.random() < dt * .08 && R.inCabin < .5) { g.flash?.(.14, '#e6dcff'); setTimeout(() => sfx('thunder', { vol: .5 }), 400 + Math.random() * 900); }
    // the coast ahead, the last stretch
    if (v.t > v.dur - 16) { R.landK = clamp01((v.t - (v.dur - 16)) / 16); if (!v.landHo) { v.landHo = true; g_toast(g, `<b>${t(NAMES.ferry_cap.n)}:</b> ${t(TX.landHo)}`, 3000); sfx('bell'); if (R.inCabin < .5 && !g.cutscene) this.shot('land'); } }
    // now and then the captain calls out (the Kraken's fight: to go below if it's too much)
    if (v.kr && !v.kr.done && (v.capT -= dt) <= 0) { v.capT = 40; g_toast(g, `<b>${t(NAMES.ferry_cap.n)}:</b> ${t(TX.capKraken)}`, 3600); }
    if (g.tick % 6 === 0) this.hudTick();
    if (v.t >= v.dur && !this.busy && !g.player.dead) this.arrive();
  }
  // port: she stands on the destination's pier by the gangplank of the ship that brought her
  async arrive() {
    if (knucklesOpen()) { closeKnucklebones(); this.g.cutscene = this.kbCut ?? false; this.kbCut = undefined; } // (port: the game ends; before the cutscene state is read)
    const g = this.g, v = this.voy; if (!v || this.busy) return; this.busy = true; const wasCut = g.cutscene; g.cutscene = true;
    try {
      sfx('bell'); await g.fade(1, .8);
      for (const h of [...(g.pickups || [])]) if (h.id != null && h.n != null && h.root) { g.onLoot?.(h.id, h.n, h); h.root.removeFromParent(); g.pickups = g.pickups.filter((x) => x !== h); } // what lay on the deck goes into her bag
      v.kr?.dispose(); v.kr = null;
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      this.look?.end(); this.dropUses(); this.hud(false);
      if (g.world.realm === this.R) g.world.leaveRealm();
      const A = v.to.arrive; await g.teleport(A.x, A.z);
      g.player.facing = v.to.arriveFace; g.cam.mode = 'follow';
      g.realmReturn = null; g.realmCheckpoint = null; g.song = null; g.musicAuto = true; this.voy = null;
      g.discovered?.add?.(v.to.place);
      g.ui.discover?.(v.to.name, TX.arrived);
    } finally { g.cutscene = wasCut; this.busy = false; g.fade(0, 1); g.autosave?.(); }
  }
  // out of the realm some other way (a load, a cheat): tidy up
  end() { closeKnucklebones(); const v = this.voy; if (!v) return; v.kr?.dispose(); this.dropUses(); this.hud(false); this.look = null; this.voy = null; }
  // for the map: every ferry whose port she has found
  mapMarkers() { const g = this.g; return this.list.filter((F) => g.discovered?.has(F.place)).map((F) => ({ id: 'ferry_' + F.place, kind: 'ferry', x: F.cap.x, z: F.cap.z, text: TX.mkPop(F.name), known: true })); } // (no name: the port's own label is beside it)
}
function g_toast(g, html, ms) { g.ui.toast(typeof html === 'string' ? html : t(html), ms); }
