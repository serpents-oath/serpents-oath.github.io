// BETA ONLINE world life (Roy 08.11: "before you prepare the files, add a few things that happen on the map... it is a bit boring from
// point to point"). The open ground between the places of interest was empty; this file is the TABLE and the LAYOUT of the scenes
// that fill it, and the poses of the cosmetic fights. The runtime (props, monsters, the idle behaviour) is online/worldlifeplay.js;
// docs/worldlife.md has the map of every scene.
//   * a SCENE is a station on a road (every STEP m along it, every other one past the early lands), with a kind drawn from the TEMPLATES
//     below by the station's own seed, and a spot beside the road (or off it, for dens and nests) that passes the ground rules (dry, not
//     steep, off the towns' and landmarks' ground, the road's near edge kept clear): the same scene at the same place for every player,
//     drawn from the world's roads and terrain alone (no clock, no random). A scene that cannot stand at its station gives way to
//     another kind, so the road is never left bare for more than a station or two.
//   * the monsters are the BESTIARY's: a group names a body (wolf, satyr, road bandit...), the species is that body's row in the band the
//     land round the scene belongs to (bestiary.js bandAt: the same area level, rings and bands as every wild spot), at the row's own fixed
//     level. So levels rise outward exactly as the land's do (Elaia 1-6, Attica 7-11, the rings 12-22...), nothing is invented here, and a
//     scene whose bodies the local band does not hold is not drawn there. Every one is an ordinary monster of the shared world (named
//     'wl:<scene>:<window>:<place>', woken, killed, rested and run by its authority page exactly as a mobspots.js spot's pack is).
//   * the cosmetic fights (skirmish, dance, orbit, patrol, sleep) are the monsters' IDLE behaviour only: a pose that is a pure function
//     of the world clock (online/shared.js worldSeconds), so every page that runs one puts it in the same place; the other pages see it
//     through the authority's ordinary state messages (no new message). They stop for the player within WL.notice m (look at her) and
//     are ended by any blow or touch: from then on it is a normal monster in a normal fight (EXP, drops, level rules untouched).
import * as T from '../terrain.js';
import { rng, hashStr } from '../mlevels.js';
import * as OB from './bestiary.js';

export const WL = {
  early: ['elaia', 'temple', 'athenai', 'piraeus'], // the lands the scenes are laid round (the first towns)
  r1: 2300, step1: 150,   // within r1 m of an early town: a station every step1 m of road
  r2: 3200,               // out to r2 m: every other station (the lands farther out are left to the spots)
  wake: 95, near: 30,     // a scene's monsters fill when she is between these many metres from it (as a mobspots.js spot)
  feat: 135,              // its props are built within this many metres
  notice: 18,             // m: the cosmetic fight stops and they look at her
  safe: { place: 'elaia', r: 420 }, // mobspots.js SAFE: no monsters here, only the quiet kinds
  siteGap: 26,            // m: two scenes never closer than this
  view: 100,              // m: how far a scene is taken to be seen from the road (the coverage test)
};
const SETTLE = new Set(['city', 'town', 'village', 'home']);
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ the table
// id, kind, w (weight), where ('road': beside it, 'off': away from it), lat [min, max] m from the road's centre, clr (flat ground radius),
// road (least distance to the road's centre), props [[maker, args, dd, da, rad]] (dd metres from the centre at angle ry + da), groups
// [{ b: body or bodies (the first the band holds), n: [min, max], side, leader, opt, night }], choreo, mon (has monsters), terrain
// ('rocky'), minL (least area level), msg (a line when she first comes near), loot / npc (a chest / a hermit: [dd, da])
export const K = { POINT: 'point', CAMP: 'camp', DEN: 'den', SKIRM: 'skirmish', PATROL: 'patrol' };
const A = (id, o) => ({ id, w: 1, where: 'road', lat: [26, 50], clr: 3.5, road: 14, mon: true, groups: [], props: [], ...o });
const TENT = (seed, dd, da) => ['makeTent', [seed], dd, da, 3.3];
export const TEMPLATES = [
  // ---- points of life (the quiet ones stand in the safe ground too)
  A('cart', { kind: K.POINT, w: .3, mon: false, lat: [7, 13], clr: 2.6, road: 5, props: [['makeCart', [1], 0, 0, 2.6]], loot: [3.2, 2.2], msg: ['עגלה נטושה בצד הדרך. משהו נשאר בה.', 'An abandoned cart by the roadside. Something is left in it.'] }),
  A('hermit', { kind: K.POINT, w: .25, mon: false, lat: [15, 25], clr: 3, road: 9, props: [['makeTent', [1], 0, 0, 3.3], ['makeCampfire', [], 3.4, .9, 2]], npc: [2.6, -.7], msg: ['עשן קל מעל אוהל קטן: מישהו גר כאן.', 'A thin smoke over a small tent: someone lives here.'] }),
  A('stones', { kind: K.POINT, w: .3, mon: false, lat: [32, 70], clr: 6.5, road: 22, props: [['makeStandingStones', [2], 0, 0, 6.5]], msg: ['אבנים עומדות במעגל. הרוח שורקת ביניהן.', 'Standing stones in a ring. The wind sings between them.'] }),
  A('shrine', { kind: K.POINT, w: .3, mon: false, lat: [9, 17], clr: 2.4, road: 6, props: [['makeShrine', [5], 0, 0, 2.2]], msg: ['מקדשון קטן בצד הדרך. מישהו הניח לו פרחים.', 'A little shrine by the road. Someone left it flowers.'] }),
  A('ambush', { kind: K.POINT, w: .3, mon: false, lat: [0, 0], clr: 0, road: 0, props: [], minL: 7, ambush: true }),
  A('shrine_guard', { kind: K.POINT, w: .9, lat: [9, 17], clr: 2.6, road: 6, props: [['makeShrine', [9], 0, 0, 2.2]], choreo: 'sleep',
    groups: [{ b: ['centaurBrute', 'muleKicker', 'satyr', 'boar', 'wildGoat'], n: [1, 1] }], msg: ['משהו גדול ישן ליד המקדשון.', 'Something big lies asleep by the shrine.'] }),
  // ---- camps and dens
  A('camp_bandit', { kind: K.CAMP, w: 2, lat: [26, 50], clr: 5, road: 16, choreo: 'camp', loot: [4.6, 2.5], props: [['makeCampfire', [], 0, 0, 2], TENT(1, 7.2, .9), TENT(2, 7.4, -1.1), ['makeCart', [2], 9, 3.14, 2.6]],
    groups: [{ b: 'roadBandit', n: [3, 4], leader: true }], msg: ['אש מחנה וצחוק גס: מחנה שודדים.', 'A campfire and rough laughter: a bandit camp.'] }),
  A('camp_satyr', { kind: K.CAMP, w: 2, lat: [28, 52], clr: 5, road: 16, choreo: 'camp', loot: [4.6, -2.5], props: [['makeCampfire', [], 0, 0, 2], TENT(0, 7, 1), TENT(1, 7.2, -1)],
    groups: [{ b: 'satyr', n: [2, 3], leader: true }, { b: 'maenad', n: [1, 2], opt: true }], msg: ['ריח של יין ועשן: מחנה סאטירים.', 'A smell of wine and smoke: a satyr camp.'] }),
  A('revelry', { kind: K.CAMP, w: 1.5, lat: [30, 60], clr: 5, road: 18, choreo: 'dance', props: [['makeCampfire', [], 0, 0, 2]],
    groups: [{ b: 'satyr', n: [3, 4] }, { b: 'maenad', n: [1, 2], opt: true }], msg: ['חליל ותיפוף: הסאטירים רוקדים סביב האש.', 'Pipes and drums: the satyrs dance round their fire.'] }),
  A('den_wolf', { kind: K.DEN, w: 1.5, where: 'off', lat: [45, 100], clr: 4, road: 24, props: [['den', [], 0, 0, 3]], choreo: 'den',
    groups: [{ b: 'wolf', n: [3, 4] }], msg: ['עצמות ופרווה ליד מאורה: מאורת זאבים.', 'Bones and fur by a hollow: a wolf den.'] }),
  A('nest_harpy', { kind: K.DEN, w: 1.3, where: 'off', lat: [50, 110], clr: 4, road: 24, terrain: 'rocky', props: [['makeBrokenArch', [3], 0, 0, 3.5], ['nest', [], 4.4, .5, 1.5]], choreo: 'orbit',
    groups: [{ b: 'harpy', n: [3, 4] }], msg: ['צרחות מעל הסלעים: קן של הרפיות.', 'Screeching over the crags: a harpy nest.'] }),
  A('herd_centaur', { kind: K.DEN, w: 1, where: 'off', lat: [40, 90], clr: 4, road: 24, choreo: 'den', props: [], groups: [{ b: 'centaurBrute', n: [2, 3] }], msg: ['פרסות כבדות בשדה: עדר קנטאורים.', 'Heavy hooves in the field: a centaur herd.'] }),
  A('sounder_boar', { kind: K.DEN, w: 1.2, where: 'off', lat: [35, 90], clr: 4, road: 24, choreo: 'den', props: [], groups: [{ b: 'boar', n: [3, 5] }], msg: ['חזירי בר חופרים באדמה.', 'Wild boar rooting in the earth.'] }),
  A('ruins_lamia', { kind: K.DEN, w: 1.2, where: 'off', lat: [50, 100], clr: 6, road: 24, choreo: 'den', props: [['makeRuinedColumns', [3], 0, 0, 6]], groups: [{ b: 'lamia', n: [1, 2], night: true }, { b: 'trapdoorSpider', n: [1, 1], opt: true }], msg: ['עמודים שבורים. משהו נחש בצל.', 'Broken columns. Something coils in the shade.'] }),
  A('infested_cart', { kind: K.CAMP, w: 1, lat: [7, 13], clr: 2.6, road: 5, choreo: 'den', loot: [3.2, -2.2], props: [['makeCart', [0], 0, 0, 2.6]],
    groups: [{ b: ['grainBeetle', 'myrmex', 'sminthRat', 'gadfly', 'corax'], n: [3, 4] }], msg: ['עגלה שהושלכה, ומשהו שורץ סביבה.', 'A cart left behind, and something swarming round it.'] }),
  // ---- skirmishes: one kind against another, or against the wild; they loop until she comes
  A('duel_goats', { kind: K.SKIRM, w: 1.6, lat: [18, 40], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'wildGoat', n: [1, 2], side: 0 }, { b: 'wildGoat', n: [1, 2], side: 1 }], msg: ['שני תישים נוגחים בקרניים.', 'Two billies butting horns.'] }),
  A('duel_boars', { kind: K.SKIRM, w: 1.6, lat: [20, 42], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'boar', n: [1, 2], side: 0 }, { b: 'boar', n: [1, 2], side: 1 }], msg: ['שני חזירי בר נאבקים.', 'Two boars locked in a brawl.'] }),
  A('duel_satyrs', { kind: K.SKIRM, w: 1.6, lat: [20, 42], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'satyr', n: [2, 2], side: 0 }, { b: 'satyr', n: [2, 2], side: 1 }], msg: ['שתי להקות סאטירים מתקוטטות.', 'Two bands of satyrs squabbling.'] }),
  A('duel_harpies', { kind: K.SKIRM, w: 1.6, lat: [20, 45], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'harpy', n: [2, 2], side: 0 }, { b: 'harpy', n: [2, 2], side: 1 }], msg: ['שתי להקות הרפיות מתנפלות זו על זו באוויר.', 'Two flocks of harpies swoop at each other.'] }),
  A('duel_bandits', { kind: K.SKIRM, w: 1.6, lat: [20, 42], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'roadBandit', n: [2, 2], side: 0 }, { b: 'roadBandit', n: [2, 2], side: 1 }], msg: ['שתי כנופיות שודדים רבות על השלל.', 'Two gangs of bandits fight over the spoil.'] }),
  A('duel_ants', { kind: K.SKIRM, w: 1.6, lat: [18, 36], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'myrmex', n: [2, 3], side: 0 }, { b: 'aristaeusWasp', n: [2, 2], side: 1 }], msg: ['נמלים ענקיות נלחמות בצרעות.', 'Giant ants at war with wasps.'] }),
  A('baited_mule', { kind: K.SKIRM, w: 1.6, lat: [18, 36], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'gadfly', n: [2, 3], side: 0 }, { b: 'muleKicker', n: [1, 1], side: 1 }], msg: ['זבובי סוסים מציקים לפרד.', 'Gadflies tormenting a mule.'] }),
  A('crows_mob', { kind: K.SKIRM, w: 1.6, lat: [18, 36], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'corax', n: [2, 3], side: 0 }, { b: 'polecat', n: [1, 1], side: 1 }], msg: ['עורבים תוקפים גנב תרנגולות.', 'Crows mobbing a hen thief.'] }),
  A('baited_boar', { kind: K.SKIRM, w: 1.6, lat: [20, 42], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'satyr', n: [2, 3], side: 0 }, { b: 'boar', n: [1, 1], side: 1 }], msg: ['סאטירים מקנטרים חזיר בר.', 'Satyrs baiting a wild boar.'] }),
  A('wolves_boar', { kind: K.SKIRM, w: 1.6, lat: [20, 42], clr: 4, road: 10, choreo: 'skirm', groups: [{ b: 'wolf', n: [2, 3], side: 0 }, { b: 'boar', n: [1, 1], side: 1 }], msg: ['זאבים מקיפים חזיר בר.', 'Wolves circling a boar.'] }),
  A('wolves_deer', { kind: K.SKIRM, w: 1.6, lat: [26, 50], clr: 7, road: 12, choreo: 'prey', prey: 'deer', groups: [{ b: 'wolf', n: [2, 3] }], msg: ['להקת זאבים רודפת אחרי צבי.', 'A wolf pack chasing a deer.'] }),
  A('thief_hens', { kind: K.SKIRM, w: 1.6, lat: [20, 40], clr: 6, road: 10, choreo: 'prey', prey: 'chicken', groups: [{ b: 'polecat', n: [1, 2] }], msg: ['גנב תרנגולות רודף אחרי תרנגולות.', 'A hen thief chasing hens.'] }),
  // ---- wandering packs (they walk a stretch of the road and back)
  A('patrol_geese', { kind: K.PATROL, w: 1.4, lat: [0, 0], clr: 0, road: 0, choreo: 'patrol', groups: [{ b: 'templeGoose', n: [3, 4] }], msg: ['להקת אווזים צועדת לאורך הדרך.', 'A gaggle of geese marching along the road.'] }),
  A('patrol_ants', { kind: K.PATROL, w: 1.4, lat: [0, 0], clr: 0, road: 0, choreo: 'patrol', groups: [{ b: 'myrmex', n: [3, 4] }], msg: ['טור נמלים ענקיות צועד לאורך הדרך.', 'A column of giant ants on the march.'] }),
  A('patrol_satyrs', { kind: K.PATROL, w: 1.4, lat: [0, 0], clr: 0, road: 0, choreo: 'patrol', groups: [{ b: 'satyr', n: [3, 3] }], msg: ['להקת סאטירים משוטטת בדרך.', 'A band of satyrs wandering the road.'] }),
  A('patrol_bandits', { kind: K.PATROL, w: 1.4, lat: [0, 0], clr: 0, road: 0, choreo: 'patrol', groups: [{ b: 'roadBandit', n: [3, 3], leader: true }], msg: ['סיור של שודדים על הדרך.', 'A bandit patrol on the road.'] }),
  A('patrol_centaurs', { kind: K.PATROL, w: 1.4, lat: [0, 0], clr: 0, road: 0, choreo: 'patrol', groups: [{ b: 'centaurBrute', n: [2, 3] }], msg: ['קנטאורים צועדים לאורך הדרך.', 'Centaurs pacing the road.'] }),
  A('patrol_wolves', { kind: K.PATROL, w: 1.4, lat: [0, 0], clr: 0, road: 0, choreo: 'patrol', groups: [{ b: 'wolf', n: [3, 3] }], msg: ['להקת זאבים מסיירת על הדרך.', 'A wolf pack prowling the road.'] }),
];
export const TEMPLATE_BY_ID = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

// ------------------------------------------------------------------ the species at a place
// the band's rows a group may take (day species, no elite, no cave dweller; a group may ask for a night kind), by body
export function rowsAt(x, z) {
  const { B, L } = OB.bandAt(x, z);
  return { band: B, L, rows: B.rows.filter((r) => !r.elite && r.hab !== 'cave') };
}
function pickRow(G, rows) {
  for (const b of Array.isArray(G.b) ? G.b : [G.b]) for (const r of rows) if (r.b === b && (!r.night || G.night)) return r;
  return null;
}
// the rows a template's groups draw from the land's rows: [[group, row]], or [] when a required group has no species here
function resolveGroups(t, rows) {
  const out = [];
  for (const G of t.groups) { const row = pickRow(G, rows); if (!row) { if (G.opt) continue; return []; } out.push([G, row]); }
  return out;
}

// ------------------------------------------------------------------ ground
const nearestEarly = (x, z) => { let d = Infinity; for (const k of WL.early) { const p = T.PLACES[k]; if (p?.x != null) d = Math.min(d, Math.hypot(x - p.x, z - p.z)); } return d; };
export const inSafe = (x, z) => { const s = T.PLACES[WL.safe.place]; return !!s && Math.hypot(x - s.x, z - s.z) < WL.safe.r; };
// off a town's, village's or landmark's ground
function placeOk(x, z, pad = 0) {
  for (const p of T.placeList) {
    if (p.x == null || p.kind === 'sea') continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (SETTLE.has(p.kind) ? d < p.r * 1.4 + 25 + pad : d < (p.r || 40) + 20 + pad) return false;
  }
  return true;
}
// dry, in the world, not the sea, and (clr > 0) no steeper than `step` m between the centre and a ring of clr m
function groundOk(x, z, clr, step = 1.6) {
  if (!T.inWorld(x, z)) return false;
  const h = T.heightAt(x, z);
  if (h < 1.5) return false;
  const wl = T.waterLevelAt(x, z); if (wl != null && wl > h - .1) return false;
  const b = T.biomeAt(x, z, h, 0); if (b === T.B.SEA || b == null || b < 0) return false;
  for (let i = 0; clr > 0 && i < 8; i++) {
    const a = i / 8 * TAU, qx = x + Math.cos(a) * clr, qz = z + Math.sin(a) * clr, q = T.heightAt(qx, qz);
    if (Math.abs(q - h) > step) return false;
    const w2 = T.waterLevelAt(qx, qz); if (w2 != null && w2 > q - .1) return false;
  }
  return true;
}
const rocky = (x, z) => { const b = T.biomeAt(x, z, T.heightAt(x, z), 0); return b === T.B.ROCK || b === T.B.SCRUB || T.ruggedAt(x, z) > .28; };

// ------------------------------------------------------------------ the layout
let LAY = null;
export function resetLayout() { LAY = null; }
// every scene on the map: { scenes, byId, grid, C }. Pure (terrain + the bestiary's bands), computed once, cached.
export function layout() {
  if (LAY) return LAY;
  const scenes = [], byId = new Map(), taken = [];
  const nRoads = Math.min(T.roads.length, T.ROAD_PLAN?.length ?? T.roads.length); // (the plan's roads: the jobs halls' later roads are not laid on)
  for (let ri = 0; ri < nRoads; ri++) {
    const road = T.roads[ri], pts = road.pts, cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1], off = 40 + rng(hashStr('wl:off:' + ri))() * WL.step1 * .8;
    const bridge = new Set(road.bridges || []);
    let k = 0, lastTpl = '', lastKind = '';
    for (let s = off; s < total - 30; s += WL.step1, k++) {
      let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
      const u = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pz = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u;
      const dE = nearestEarly(px, pz);
      if (dE > WL.r2 || (dE > WL.r1 && k % 2)) continue;
      if (!placeOk(px, pz, -8)) continue; // (a road runs into its towns: nothing on their very ground)
      const tx = pts[i][0] - pts[i - 1][0], tz = pts[i][1] - pts[i - 1][1], tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl; // along the road
      const id = 'w' + ri + '_' + k, R = rng(hashStr('wl:' + id)), safe = inSafe(px, pz);
      // the kinds that can stand here: monsters not in the safe ground, bodies held by the land's band, weighted by the station's own draw
      const { band, L, rows } = rowsAt(px, pz), cand = [];
      for (const t of TEMPLATES) {
        if (t.mon && safe) continue;
        if (t.minL && L < t.minL) continue;
        const ms = t.groups.length ? resolveGroups(t, rows) : [];
        if (t.groups.length && !ms.length) continue;
        cand.push([t, ms, t.w * (t.id === lastTpl ? .2 : t.kind === lastKind ? .6 : 1) * (.55 + R() * .9)]);
      }
      cand.sort((p, q) => q[2] - p[2]);
      let made = null;
      for (const [t, ms] of cand) { made = placeScene(t, ms, { id, ri, k, s, px, pz, ux, uz, i, pts, bridge, R, band, L, taken, safe }); if (made) break; }
      if (made) { lastTpl = made.tpl; lastKind = made.kind; scenes.push(made); byId.set(made.id, made); taken.push([made.x, made.z]); }
      // every other station also holds one off the road (a den, a nest, a herd, a chase): the wild between the roads, not in the safe ground
      if (k % 2 === 1 && !safe && dE <= WL.r1) {
        const id2 = id + 'b', R2 = rng(hashStr('wl:' + id2)), c2 = [];
        for (const [t, ms, w] of cand) if (t.where === 'off' || t.choreo === 'prey') c2.push([t, ms, w * (.55 + R2() * .9)]);
        c2.sort((p, q) => q[2] - p[2]);
        for (const [t, ms] of c2) { const m2 = placeScene(t, ms, { id: id2, ri, k, s, px, pz, ux, uz, i, pts, bridge, R: R2, band, L, taken, safe }); if (m2) { scenes.push(m2); byId.set(m2.id, m2); taken.push([m2.x, m2.z]); break; } }
      }
    }
  }
  const grid = new Map(), C = 128;
  for (const sc of scenes) { const key = Math.floor(sc.x / C) * 65536 + Math.floor(sc.z / C); let a = grid.get(key); if (!a) grid.set(key, (a = [])); a.push(sc); }
  LAY = { scenes, byId, grid, C };
  return LAY;
}
function placeScene(t, ms, c) {
  const { R, px, pz, ux, uz } = c;
  let x, z, ry = 0, path = null;
  if (t.choreo === 'patrol') { // a stretch of the road, ~100-130 m, no bridge, off the towns
    const n = 8 + (R() * 3 | 0), a = Math.max(0, c.i - (n >> 1)), b = Math.min(c.pts.length - 1, a + n);
    if (b - a < 6) return null;
    for (let q = a; q <= b; q++) if (c.bridge.has(q) || !placeOk(c.pts[q][0], c.pts[q][1], -10)) return null;
    const pts = []; for (let q = a; q <= b; q++) pts.push([c.pts[q][0], c.pts[q][1]]);
    if (R() < .5) pts.reverse();
    const cum = [0]; for (let q = 1; q < pts.length; q++) cum.push(cum[q - 1] + Math.hypot(pts[q][0] - pts[q - 1][0], pts[q][1] - pts[q - 1][1]));
    path = { pts, cum, len: cum[cum.length - 1] };
    const m = pointOn(path, path.len / 2); x = m.x; z = m.z;
    if (!groundOk(x, z, 0) || c.taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < WL.siteGap)) return null;
  } else {
    let ok = false;
    for (let tr = 0; tr < 5 && !ok; tr++) {
      const side = (R() < .5 ? -1 : 1) * (tr % 2 ? -1 : 1), lat = t.lat[0] + R() * (t.lat[1] - t.lat[0]) * (tr > 2 ? .7 : 1), along = (R() - .5) * 40;
      x = px + uz * side * lat + ux * along; z = pz - ux * side * lat + uz * along; // (beside the road: its normal is (uz, -ux))
      if (!placeOk(x, z) || (t.road && T.roadAt(x, z) < t.road)) continue;
      if (!groundOk(x, z, t.clr, t.terrain === 'rocky' ? 3.5 : 1.6)) continue;
      if (t.terrain === 'rocky' && !rocky(x, z)) continue;
      if (c.taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < WL.siteGap)) continue;
      ok = true; ry = Math.atan2(px - x, pz - z) + (R() - .5) * .4; // (it faces the road)
    }
    if (!ok) return null;
  }
  const sc = { id: c.id, tpl: t.id, kind: t.kind, x, z, ry, ri: c.ri, k: c.k, s: c.s, band: c.band.id, L: c.L, choreo: t.choreo || null, mon: !!t.groups.length, safe: c.safe,
    props: [], members: [], loot: null, npc: null, path, prey: t.prey || null, msg: t.msg || null, ambush: !!t.ambush, sx: c.px, sz: c.pz };
  for (const [maker, args, dd, da, rad] of t.props) sc.props.push({ maker, args, x: x + Math.sin(ry + da) * dd, z: z + Math.cos(ry + da) * dd, ry: ry + (dd ? Math.PI + da : 0) + (R() - .5) * .3, rad });
  if (t.loot) sc.loot = { x: x + Math.sin(ry + t.loot[1]) * t.loot[0], z: z + Math.cos(ry + t.loot[1]) * t.loot[0] };
  if (t.npc) sc.npc = { x: x + Math.sin(ry + t.npc[1]) * t.npc[0], z: z + Math.cos(ry + t.npc[1]) * t.npc[0] };
  // the monsters, in the order of the netId's last part (the place in the pack)
  for (const [G, row] of ms) {
    const cnt = G.n[0] + Math.floor(R() * (G.n[1] - G.n[0] + 1));
    for (let q = 0; q < cnt; q++) sc.members.push({ row: row.id, b: row.b, lv: row.lv, side: G.side || 0, leader: !!G.leader && q === 0, ph: R() * TAU });
  }
  if (sc.members.length > 6) sc.members.length = 6;
  sc.members.forEach((m, i) => {
    const a = i / sc.members.length * TAU + R() * .6, r = t.choreo === 'camp' ? 2.6 + R() * 1.6 : 1.6 + R() * 3.2;
    m.ox = Math.cos(a) * r; m.oz = Math.sin(a) * r;
  });
  return sc;
}
// the point at distance s along a path { pts, cum, len }, with the direction of the road there
export function pointOn(P, s) {
  s = Math.max(0, Math.min(P.len, s));
  let i = 1; while (i < P.pts.length - 1 && P.cum[i] < s) i++;
  const u = (s - P.cum[i - 1]) / Math.max(1e-6, P.cum[i] - P.cum[i - 1]), dx = P.pts[i][0] - P.pts[i - 1][0], dz = P.pts[i][1] - P.pts[i - 1][1], dl = Math.hypot(dx, dz) || 1;
  return { x: P.pts[i - 1][0] + dx * u, z: P.pts[i - 1][1] + dz * u, ux: dx / dl, uz: dz / dl };
}
export const sceneById = (id) => layout().byId.get(id) || null;
// the scenes within r of (x, z)
export function scenesNear(x, z, r) {
  const { grid, C } = layout(), out = [], i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = grid.get(i * 65536 + j); if (a) for (const sc of a) if (Math.hypot(sc.x - x, sc.z - z) < r) out.push(sc); }
  return out;
}

// ------------------------------------------------------------------ poses: pure functions of the world clock
// (t: worldSeconds). poseOf returns { x, z, face, moving, spd (0..1 of its walk), strike (0..1 | -1) } for member i of a scene, or null when it has
// no pose (the monster then idles as it always did). live = [idle monsters on side 0, on side 1]: a skirmish needs a foe still standing.
// face: the game's own angle (forward is (sin f, cos f)).
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const fract = (x) => x - Math.floor(x);
export const SK = { per: 9, melee: .55, back: .15, hit: 1.5, gap: 2.6, spread: 1.7 }; // s a round, shares of it, s between blows, m between the two lines, m between neighbours
export function poseOf(sc, i, t, live) {
  const m = sc.members[i]; if (!m) return null;
  const hs = hashStr('wl:pose:' + sc.id);
  switch (sc.choreo) {
    case 'skirm': {
      if (live && !live[1 - m.side]) return null;
      const n = Math.floor(t / SK.per), u = t / SK.per - n, mine = sc.members.filter((q) => q.side === m.side), idx = mine.indexOf(m);
      // the axis of the fight turns a little every round; the lines close in for the melee and fall back after it
      const ph = (hs % 628) / 100 + .55 * (n + ease(clamp01((u - (1 - SK.back * 2)) / (SK.back * 2))));
      const closing = u >= 1 - SK.back ? ease((u - (1 - SK.back)) / SK.back) : u < SK.melee ? 1 : u < SK.melee + SK.back ? 1 - ease((u - SK.melee) / SK.back) : 0, gap = SK.gap + (1 - closing) * 3.2, side = m.side ? 1 : -1;
      const lateral = (idx - (mine.length - 1) / 2) * SK.spread, ax = Math.cos(ph), az = Math.sin(ph), c = fract((t + m.ph) / SK.hit);
      return { x: sc.x + ax * side * gap / 2 - az * lateral, z: sc.z + az * side * gap / 2 + ax * lateral, face: Math.atan2(-ax * side, -az * side), moving: closing < .98 || u < .1, spd: .7, strike: closing > .9 && c < .3 ? c / .3 : -1 };
    }
    case 'dance': {
      const w = (hs & 1 ? 1 : -1) * .4, a = i / sc.members.length * TAU + t * w, r = 3.4 + Math.sin(t * .7 + m.ph) * .35;
      return { x: sc.x + Math.cos(a) * r, z: sc.z + Math.sin(a) * r, face: Math.atan2(-Math.cos(a), -Math.sin(a)), moving: true, spd: .55, strike: -1 };
    }
    case 'orbit': {
      const a = i / sc.members.length * TAU + t * .55, r = 5 + (i % 2) * 1.6;
      return { x: sc.x + Math.cos(a) * r, z: sc.z + Math.sin(a) * r, face: Math.atan2(-Math.sin(a), Math.cos(a)), moving: true, spd: .6, strike: -1 };
    }
    case 'patrol': {
      const P = sc.path; if (!P) return null;
      const v = .85, per = 2 * P.len / v + 8, q = fract(t / per + (hs % 97) / 97) * 2; // out and back, a breather at each end
      const tri = q < 1 ? q : 2 - q, dirn = q < 1 ? 1 : -1, hold = clamp01((tri - .04) / .92), s = P.len * ease(hold);
      const lateral = (i - (sc.members.length - 1) / 2) * 1.15, sj = s + (i % 2) * .9; // (abreast: the same whichever way they walk, so no one jumps at the turn)
      const c = pointOn(P, sj), a = pointOn(P, sj - 3), b = pointOn(P, sj + 3), cl = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / cl, uz = (b.z - a.z) / cl; // (the road's bearing over 6 m: no jump at a corner)
      return { x: c.x - uz * lateral, z: c.z + ux * lateral, face: Math.atan2(ux * dirn, uz * dirn), moving: hold > .001 && hold < .999, spd: .5, strike: -1 };
    }
    case 'prey': {
      const ch = prey(sc, t), a = ch.a - ch.dir * (.75 + i * .34), r = ch.r - .6 - (i % 2) * .5, c = fract((t + m.ph) / 2.6);
      return { x: sc.x + Math.cos(a) * r, z: sc.z + Math.sin(a) * r, face: Math.atan2(-Math.sin(a) * ch.dir, Math.cos(a) * ch.dir), moving: true, spd: 1, strike: c < .22 ? c / .22 : -1 };
    }
    default: return null;
  }
}
// the chased animal's place on its loop (decor: worldlifeplay.js; the chasers' pose follows it)
export function prey(sc, t) {
  const hs = hashStr('wl:prey:' + sc.id), dir = hs & 1 ? 1 : -1, r = sc.prey === 'chicken' ? 4.2 : 6.4, w = (sc.prey === 'chicken' ? 3.2 : 4.2) / r;
  const a = (hs % 628) / 100 + t * w * dir;
  return { x: sc.x + Math.cos(a) * r, z: sc.z + Math.sin(a) * r, a, r, dir, face: Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir) };
}
