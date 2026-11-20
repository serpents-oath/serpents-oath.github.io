// BETA ONLINE: boss caves, levels 30 to 300. Roy 27.10: "We need a system of BOSS CAVES, from level 30 to the end (online
// levels go to 300). The higher the boss's level, of course the stronger, bigger and more impressive it is, and it needs a
// bigger PARTY to kill it. The CAVE itself should also match the boss."
// THE TABLE TO TUNE is BOSS_CAVES below: one line per cave (its level, the party it is made for, the body it borrows, where
// it lies, the cave's theme, its name). Everything else follows from the line:
//   * where: poi.js planCaves calls planBossCaves after every other cave; each is put near the place it names (`near`, an
//     online/levels.js anchor) where the online area level is closest to its own, with a big hill behind its mouth, two skull
//     cairns with torches beside it and a stone stele showing its name, the recommended level and the party it wants
//   * the cave: the den's layout (interiors.js: a tunnel of chambers that ends in a round arena) with a wider arena for a
//     bigger keeper (arenaR), painted in its theme (THEMES: the rock's hue, the light, the fog, the props in the arena:
//     ice for the frost wyrm, a ruined shrine for the gorgon, lava for the titan...), the halls' monsters from its theme
//   * the boss: an existing monster's body (ETYPES[base]) grown to its size (sizeOf: bigger with level), tinted, with an aura
//     on the ground, a crown of shards from level 190, falling strikes from level 235; hit points and blows for its level
//     (pacing.js, as a named boss) times its party (PARTY: hp x players, blows a little harder each); enraged at half health
//   * the party: one page runs the boss (online/authority.js: the lowest character id in the cave) and every other page in the
//     same cave shows it, its moves and its one health bar; each blow goes to that page and is settled there, and everyone who
//     hurt it gets the kill. The older way (each page ran its own copy and sent the damage it dealt, rt.sendZone 'bcd') is
//     kept only for a keeper the authority layer does not run (no name, or no connection)
//   * the rewards: drops.js bossDrops rolled more often the higher it is (rewardRolls), coin, relics, potions; the first kill
//     of each boss also leaves a sure Epic of its level
//   * the map: a boss cave is marked on both maps (g.mapPins, the boss helm) once she has come within DISCOVER_R of its mouth
// ONLINE ONLY: main.js installs this only in online play (installBossCaves); the campaign never loads it and its caves, world
// and fights stay exactly as they were. BOSS_CAVES_ON is the switch (false: no boss caves online either).
import * as THREE from '../three.module.min.js';
import { forLevel as potionFor, ladderDrops } from '../potions.js'; // Roy 1.11 (ladderDrops: potions v1, Roy 19.11: nothing while the ladder's flag is off)
import * as T from '../terrain.js';
import { isOnline } from '../mode.js';
import { L } from '../text.js';
import { t, LANG } from '../i18n.js';
import { Enemy, ETYPES } from '../entities.js';
import { bossBar } from '../boss.js';
import { audio } from '../audio.js';
import { box, tcyl, ball, cone, mat, skull, makeStatue } from '../models.js';
import * as P from '../props.js';
import { bossDrops, dropItem } from '../drops.js';
import { hashStr, rng } from '../mlevels.js';
import { onlineLevelAt, MAX as LV_MAX } from './levels.js';
import { PARTY_MAX } from './social/rules.js';
import { lockLeft, lockText, lockEntrance, restText } from '../caverest.js';
import { lockTag } from '../species/signs.js';

export const BOSS_CAVES_ON = isOnline();
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* */ } };

// ------------------------------------------------------------------ THE TABLE
// id, lv (the boss's level and the sign's recommended level), party (players it is tuned for: 1..PARTY_MAX), base (the
// monster whose body and moves it borrows), near (the online place it lies by), theme (THEMES), tint (its colour, or null),
// name and title (f: she, for the Hebrew). Order by level. Sizes, arenas, hit points and rewards follow from lv and party.
export const BOSS_CAVES = [
  { id: 'kithairon', lv: 30, party: 1, base: 'nemean', near: 'kirrha', theme: 'den', tint: '#d8a050', name: L('האריה מקיתאירון', 'The Lion of Kithairon'), title: L('טורף העדרים של תבאי', 'Bane of the Theban herds') },
  { id: 'orthrus', lv: 45, party: 1, base: 'orthrus', near: 'olympia', theme: 'blood', tint: null, name: L('אורתרוס', 'Orthrus'), title: L('הכלב הדו-ראשי של גריון', "Geryon's two-headed hound") },
  { id: 'arachne', f: true, lv: 60, party: 2, base: 'arachne', near: 'larisa', theme: 'web', tint: '#6a5a8a', name: L('אראכנה האורגת', 'Arachne the Weaver'), title: L('מי שהעזה להתחרות באתנה', 'She who dared to rival Athena') },
  { id: 'asterion', lv: 75, party: 2, base: 'minotaurKin', near: 'labyrinth', theme: 'labyrinth', tint: '#5a3424', name: L('אסטריון', 'Asterion'), title: L('המינוטאור של המבוך', 'The Minotaur of the Labyrinth') },
  { id: 'basilisk', lv: 90, party: 3, base: 'basilisk', near: 'rhodos', theme: 'venom', tint: '#3a8a4a', name: L('מלך הנחשים', 'The Serpent King'), title: L('בזיליסק, שמבטו ממית', 'Basilisk, whose gaze kills') },
  { id: 'frostwyrm', lv: 105, party: 3, base: 'ladonWhelp', near: 'dodona', theme: 'ice', tint: '#9ad8f0', name: L('דרקון הכפור', 'The Frost Wyrm'), title: L('ישן מתחת לאלוני הנבואה', 'Asleep beneath the oracle oaks') },
  { id: 'sphinx', f: true, lv: 120, party: 4, base: 'sphinx', near: 'mykonos', theme: 'tomb', tint: '#e0b860', name: L('הספינקס', 'The Sphinx'), title: L('שואלת החידות', 'Keeper of riddles') },
  { id: 'antiphates', lv: 135, party: 4, base: 'laistrygon', near: 'kastoria', theme: 'larder', tint: '#8a6a50', name: L('אנטיפטס', 'Antiphates'), title: L('מלך הלייסטריגונים אוכלי האדם', 'King of the man-eating Laestrygonians') },
  { id: 'python', lv: 150, party: 5, base: 'pythonling', near: 'samos', theme: 'oracle', tint: '#5a8a3a', name: L('פיתון', 'Python'), title: L('הנחש ששמר על דלפי', 'The serpent who guarded Delphi') },
  { id: 'chimera', f: true, lv: 170, party: 5, base: 'chimeraWhelp', near: 'chios', theme: 'scorch', tint: '#c8602a', name: L('הכימרה', 'The Chimera'), title: L('אריה, עז ונחש, ואש מכולם', 'Lion, goat and serpent, and fire from all three') },
  { id: 'hydra', f: true, lv: 190, party: 6, base: 'hydraling', near: 'mytilene', theme: 'swamp', tint: '#3a6a3a', name: L('ההידרה של לרנה', 'The Hydra of Lerna'), title: L('כל ראש שנכרת, שניים צומחים', 'Cut off one head, two grow back') },
  { id: 'khalkotauros', lv: 215, party: 6, base: 'khalkotauros', near: 'hephaistia', theme: 'forge', tint: '#c88a3a', name: L('שור הנחושת', 'The Bronze Bull'), title: L('מעשה ידי הפייסטוס, נושף אש', 'Forged by Hephaestus, breathing fire') },
  { id: 'enceladus', lv: 235, party: 7, base: 'gegenes', near: 'thera', theme: 'magma', tint: '#5a3a34', name: L('אנקלדוס', 'Enceladus'), title: L('הענק הקבור מתחת להר האש', 'The giant buried beneath the burning mountain') },
  { id: 'medusa', f: true, lv: 255, party: 7, base: 'gorgonite', near: 'gorgon', theme: 'shrine', tint: '#4a7a5a', name: L('מדוזה', 'Medusa'), title: L('מלכת הגורגונות', 'Queen of the Gorgons') },
  { id: 'typhon', lv: 275, party: 8, base: 'typhonling', near: 'olympus', theme: 'storm', tint: '#7a6aa8', name: L('טיפון', 'Typhon'), title: L('אבי כל המפלצות', 'Father of all monsters') },
  { id: 'ladon', lv: 300, party: 8, base: 'ladonWhelp', near: 'hesperides', theme: 'gold', tint: '#e8b840', name: L('לאדון', 'Ladon'), title: L('הדרקון ששומר על תפוחי הזהב', 'The dragon who guards the golden apples') },
];
// the boss's numbers before its level and party: a named boss's (Damalis's) hide and blow
export const BOSS_BASE = { hp: 300, dmg: 24, exp: 14 };
// the party a boss is tuned for: its hit points x hp(n) (n players wear it down together), its blows x dmg(n) (a party spreads
// the hits it takes, so each blow may land harder)
export const PARTY = { hp: (n) => n, dmg: (n) => 1 + .15 * (n - 1) };
// grandeur, from k (0 at level 30, 1 at level 300): the boss's size over its monster's, the arena's radius, the mouth's scale
export const kOf = (lv) => clamp((lv - 30) / 270, 0, 1);
export const sizeOf = (lv) => 1.55 + 2.25 * kOf(lv);
export const arenaOf = (lv) => 15.5 + 12.5 * kOf(lv);
export const mouthOf = (lv) => 1.5 + 1.5 * kOf(lv);
// how many times drops.js bossDrops is rolled for one (main.js rolls once more on top: one roll at 30, five at 270+)
export const rewardRolls = (lv) => 1 + Math.floor(Math.max(0, lv - 30) / 60);
export const DISCOVER_R = 90; // m from its mouth: the cave is marked on the maps
// after she has felled it, a boss is back in its lair this many real minutes later (her own clock, kept in g.flags: the lair
// stays quiet for her until then, so its spoils can't be farmed back to back): 15 at level 30, an hour at 300
export const respawnMin = (lv) => Math.round(15 + 45 * kOf(lv));
const SIGN_NEAR = 160, SIGN_SHOW = 110;

// a cave's party on the sign and the entrance
export const partyLabel = (n) => (n <= 1 ? L('לשחקן אחד', 'Solo: 1 player') : L(`פארטי של ${n} שחקנים`, `Party of ${n} players`));
export const recLabel = (lv) => L(`רמה מומלצת ${lv}`, `Recommended level ${lv}`);

// the table checked: every line whole, levels rising from 30 to 300 in steps of at most MAX_STEP, parties 1..PARTY_MAX that
// never shrink as the level grows, a known theme, a base monster that exists (when ETYPES is given). [] when all is well.
export const MAX_STEP = 25;
export function validateTable(list = BOSS_CAVES, ETY = null) {
  const out = [], ids = new Set();
  if (!list.length) return ['empty'];
  if (list[0].lv > 30) out.push('first above 30');
  if (list[list.length - 1].lv < LV_MAX) out.push('last below ' + LV_MAX);
  list.forEach((B, i) => {
    if (!B.id || ids.has(B.id)) out.push('id ' + B.id); ids.add(B.id);
    if (!(B.lv >= 30 && B.lv <= LV_MAX)) out.push(B.id + ': level');
    if (!(Number.isInteger(B.party) && B.party >= 1 && B.party <= PARTY_MAX)) out.push(B.id + ': party');
    if (!THEMES[B.theme]) out.push(B.id + ': theme');
    if (!B.name?.he || !B.name?.en || !B.title?.he || !B.title?.en) out.push(B.id + ': name');
    if (!T.PLACES[B.near] && T.PLACES && Object.keys(T.PLACES).length) out.push(B.id + ': near ' + B.near);
    if (ETY && !ETY[B.base]) out.push(B.id + ': base ' + B.base);
    if (i) { const A = list[i - 1]; if (B.lv <= A.lv) out.push(B.id + ': order'); if (B.lv - A.lv > MAX_STEP) out.push(B.id + ': gap'); if (B.party < A.party) out.push(B.id + ': party shrinks'); }
  });
  return out;
}

// ------------------------------------------------------------------ the themes
// the mouth outside matches the keeper too (props.js makeCave: 1 overgrown, 2 ancient dressed stone, 3 menacing fangs and a red glow)
const MOUTH = { web: 1, venom: 1, swamp: 1, labyrinth: 2, tomb: 2, oracle: 2, shrine: 2, gold: 2 };
// hue (deg), sat, k: how far the cave's rock and floor move to that hue and saturation; lit: their lightness x; light: the
// lamps' colour; fog/sky/ground: the realm's air; motes: the specks that drift in it (up, or down when snow); fire: the
// candles and braziers burn in the light's colour (a cold or magic flame); props: [builder, count, where] (dress below);
// pool: [colour, glowing]; minions: the halls' monsters
export const THEMES = {
  den: { hue: 32, sat: .38, k: .35, lit: 1.05, light: '#ffb070', fog: '#0a0604', sky: '#8a7058', ground: '#3a2a1a', motes: '#ffd8a0', props: [['bones', 12, 'arena'], ['spike', 10, 'rock']], spike: '#5a4632', minions: ['lion', 'hound', 'boar', 'wolf'] },
  blood: { hue: 2, sat: .45, k: .55, lit: .82, light: '#ff6a4a', fog: '#120404', sky: '#6a3030', ground: '#2a1010', motes: '#ff8a6a', props: [['bones', 16, 'arena'], ['spike', 14, 'rock']], spike: '#3a1414', minions: ['hound', 'emberHound', 'wolf', 'skeleton'] },
  web: { hue: 270, sat: .14, k: .6, lit: .9, light: '#c8b8ff', fog: '#08060c', sky: '#6a6080', ground: '#201a28', motes: '#e8e0ff', fire: true, props: [['web', 10, 'rim'], ['sacs', 12, 'arena'], ['spike', 8, 'rock']], spike: '#3a3448', minions: ['spiderling', 'trapdoorSpider', 'bloodTick', 'scorpion'] },
  labyrinth: { hue: 36, sat: .26, k: .5, lit: 1.1, light: '#ffc070', fog: '#0a0806', sky: '#8a7a60', ground: '#3a3024', motes: '#ffe0a0', props: [['wall', 10, 'chamber'], ['column', 8, 'rim'], ['labrys', 4, 'rim'], ['bones', 8, 'arena']], stone: '#a89a80', minions: ['minotaurKin', 'stoneSoldier', 'boneHoplite', 'skeleton'] },
  venom: { hue: 140, sat: .45, k: .6, lit: .88, light: '#7aff9a', fog: '#030a05', sky: '#3a6a48', ground: '#102016', motes: '#9affb0', fire: true, props: [['crystal', 14, 'rock'], ['pool', 6, 'arena'], ['crystal', 6, 'rim']], crystal: '#3ad87a', pool: ['#2a9a4a', true], minions: ['basilisk', 'asp', 'serpent', 'boneAsp'] },
  ice: { hue: 200, sat: .42, k: .78, lit: 1.4, light: '#a8e0ff', fog: '#0a1420', sky: '#9ac0e0', ground: '#2a3a4a', motes: '#ffffff', snow: true, fire: true, props: [['crystal', 18, 'rock'], ['crystal', 8, 'rim'], ['frost', 12, 'arena'], ['spike', 10, 'rock']], crystal: '#bfefff', spike: '#d8f0ff', minions: ['khione', 'frostShade', 'wolf', 'screeGolem'] },
  tomb: { hue: 42, sat: .5, k: .65, lit: 1.25, light: '#ffd890', fog: '#0c0a04', sky: '#b09868', ground: '#4a3a20', motes: '#ffe8a0', props: [['obelisk', 8, 'rim'], ['gold', 6, 'arena'], ['column', 6, 'chamber']], stone: '#d8b878', minions: ['scarab', 'sunSpider', 'jackalRaider', 'tombRobber'] },
  larder: { hue: 20, sat: .32, k: .45, lit: .9, light: '#ff9a50', fog: '#0a0604', sky: '#7a5a40', ground: '#2a1a10', motes: '#ffc890', props: [['bigbones', 8, 'arena'], ['bones', 14, 'arena'], ['cauldron', 2, 'rim'], ['spike', 6, 'rock']], spike: '#4a3424', minions: ['laistrygon', 'cyclops', 'boar', 'hound'] },
  oracle: { hue: 95, sat: .3, k: .5, lit: 1, light: '#d8ffb0', fog: '#060a04', sky: '#80a070', ground: '#1a2414', motes: '#e0ffc8', vapour: '#c8f0b0', props: [['vent', 7, 'arena'], ['tripod', 4, 'rim'], ['column', 6, 'rim']], stone: '#c8c0a8', minions: ['pythonling', 'serpent', 'lamia', 'empusa'] },
  scorch: { hue: 18, sat: .38, k: .6, lit: .7, light: '#ff7a2a', fog: '#100604', sky: '#7a3a20', ground: '#2a1008', motes: '#ffb060', embers: true, props: [['spike', 14, 'rock'], ['pool', 5, 'arena'], ['bones', 10, 'arena']], spike: '#2a1a18', pool: ['#ff6a1a', true], minions: ['chimeraWhelp', 'emberHound', 'fireBeetle', 'salamander'] },
  swamp: { hue: 110, sat: .3, k: .6, lit: .78, light: '#b0e070', fog: '#050904', sky: '#506040', ground: '#141c10', motes: '#d0f0a0', props: [['pool', 8, 'arena'], ['reeds', 16, 'rim'], ['spike', 6, 'rock']], pool: ['#2a3a1a', false], spike: '#2a3020', minions: ['hydraling', 'marshCroc', 'giantLeech', 'batrachian'] },
  forge: { hue: 28, sat: .45, k: .55, lit: .95, light: '#ffa040', fog: '#0c0604', sky: '#8a5a30', ground: '#2a1a0c', motes: '#ffc060', embers: true, props: [['anvil', 6, 'rim'], ['pool', 4, 'arena'], ['column', 6, 'rim'], ['spike', 8, 'rock']], pool: ['#ff8a20', true], stone: '#6a5a4a', spike: '#3a2a20', minions: ['bronzeAutomaton', 'ashSmith', 'obsidianBrute', 'khalkotauros'] },
  magma: { hue: 8, sat: .5, k: .78, lit: .55, light: '#ff5a1a', fog: '#140402', sky: '#7a2a10', ground: '#200804', motes: '#ff9a40', embers: true, props: [['pool', 9, 'arena'], ['spike', 22, 'rock'], ['spike', 8, 'rim']], pool: ['#ff6a10', true], spike: '#1a1214', minions: ['lavaSpawn', 'obsidianBrute', 'fireBeetle', 'cinderViper'] },
  shrine: { hue: 160, sat: .18, k: .55, lit: 1.15, light: '#c8ffe8', fog: '#040a08', sky: '#90b0a0', ground: '#1a2420', motes: '#c8ffe0', fire: true, props: [['column', 12, 'rim'], ['statue', 8, 'arena'], ['crystal', 6, 'rock']], stone: '#d8d4c8', crystal: '#8affc8', minions: ['gorgonite', 'stoneSoldier', 'serpent', 'hollowHoplite'] },
  storm: { hue: 265, sat: .4, k: .7, lit: .95, light: '#b08aff', fog: '#08041a', sky: '#5a4a8a', ground: '#140c24', motes: '#d8c8ff', fire: true, lightning: true, props: [['floater', 10, 'arena'], ['crystal', 16, 'rock'], ['spike', 10, 'rim']], crystal: '#a07aff', spike: '#2a2438', minions: ['typhonling', 'harpy', 'erinys', 'keres'] },
  gold: { hue: 46, sat: .7, k: .7, lit: 1.3, light: '#ffe070', fog: '#120c02', sky: '#c8a850', ground: '#3a2a08', motes: '#fff0a0', fire: true, props: [['gold', 10, 'arena'], ['crystal', 14, 'rock'], ['column', 8, 'rim'], ['apples', 3, 'rim']], crystal: '#ffd040', stone: '#e8d8a8', minions: ['ladonWhelp', 'serpent', 'gryphon', 'goldenRam'] },
};

// ------------------------------------------------------------------ placing them (poi.js planCaves, at world build)
// a big hill behind a big mouth (as Damalis' den's, poi.js planDen): open dry ground, no road, town, water or lot on it
function bigHill(ctx, x, z, ry, S, turn, yard = 1.8) {
  const base = T.heightAt(x, z);
  for (const u of [-6, -3, 0, 3, 6]) for (const v of [5, 9, 14]) { const [dx, dz] = turn(u * S / 2, v + 1.5 * S, ry); if (Math.abs(T.heightAt(x + dx, z + dz) - base) > yard) return null; } // a level yard before the mouth
  for (const kk of [1, .8, .65]) {
    const Rh = (16 + 6 * S) * kk + T.hash2(x, z) * 4, back = Rh * .5 + 2 * (S - 1);
    let ok = true;
    for (let u = -Rh * 1.3; u <= Rh * 1.3 && ok; u += 5) for (let v = -back - Rh; v <= 6 && ok; v += 5) {
      if (Math.hypot(u / (Rh * 1.3), (v + back) / Rh) > 1.05 && v < -10) continue;
      const [dx, dz] = turn(u, v, ry), px = x + dx, pz = z + dz;
      if (!T.inWorld(px, pz) || T.waterLevelAt(px, pz) > .01 || T.coastDist(px, pz) < 16 || T.roadAt(px, pz) < 8 || T.deckAt(px, pz, true) != null) ok = false;
      else if (T.placeList.some((p) => p.kind !== 'sea' && Math.hypot(p.x - px, p.z - pz) < p.r + 25) || ctx.claimed(px, pz, 2) || ctx.hitsLot(px, pz, 1, 2)) ok = false;
    }
    if (ok) return { base, H: 12 + 4 * S * kk + T.hash2(z, x) * 3, Rh };
  }
  return null;
}
// the spot for one boss: near its place, where the area level is closest to its own
// (the highest levels lie on snow peaks, small islands and the map's edge, where a plain cave never goes: there a second,
// looser pass takes any dry, fairly level ground off the roads, the towns and the shore)
function siteFor(g, B, bag, placed) {
  const { ctx, free, turn, groundOK } = bag, S = mouthOf(B.lv), R = rng('bosscave:' + B.id), P0 = T.PLACES[B.near];
  const loose = (x, z) => T.coastDist(x, z) >= 24 && !(T.roadAt(x, z) < 12) /* (null: no road near) */ && T.heightAt(x, z) > 2.5 && !T.placeList.some((p) => p.kind !== 'sea' && Math.hypot(p.x - x, p.z - z) < p.r + 50)
    && !ctx.claimed(x, z, 16) && !ctx.hitsLot(x, z, 10, 8) && !g.caves.some((c) => Math.hypot(c.x - x, c.z - z) < 160) && (!groundOK || groundOK(x, z, 4.5, 4));
  const tryAt = (x, z, tol, lax) => {
    if (!T.inWorld(x, z) || placed.some((c) => Math.hypot(c.x - x, c.z - z) < 650)) return null;
    const lv = onlineLevelAt(x, z), dl = Math.abs(lv - B.lv); if (dl > tol) return null;
    if (lax ? !loose(x, z) : free(x, z, 22, 200) == null) return null;
    const e = 6, gx = T.heightAt(x + e, z) - T.heightAt(x - e, z), gz = T.heightAt(x, z + e) - T.heightAt(x, z - e);
    const ry = Math.hypot(gx, gz) > .2 ? Math.atan2(-gx, -gz) : R() * TAU, hill = bigHill(ctx, x, z, ry, S, turn, lax ? 2.8 : 1.8); if (!hill) return null;
    return { x, z, ry, hill, dl, lv };
  };
  let best = null;
  for (const lax of [false, true]) {
    if (P0) for (let i = 0; i < 900; i++) {
      const d = 160 + R() * Math.min(2600, 420 + i * 3), a = R() * TAU, s = tryAt(P0.x + Math.sin(a) * d, P0.z + Math.cos(a) * d, 4 + i / 70, lax);
      if (!s) continue;
      s.sc = -s.dl * 2 - d / 500 + T.ruggedAt(s.x, s.z);
      if (!best || s.sc > best.sc) best = s;
      if (best.dl <= 2 && i > 80) break;
    }
    if (!best) { // nothing by its place: anywhere in the world whose level fits
      const H = T.HALF, st = 220;
      for (let gx = -H + st / 2; gx < H; gx += st) for (let gz = -H + st / 2; gz < H; gz += st) {
        const s = tryAt(gx + (R() - .5) * st * .6, gz + (R() - .5) * st * .6, lax ? 22 : 15, lax); if (!s) continue; // (level 300 is past the land's own top, ~290)
        s.sc = -s.dl * 2; if (!best || s.sc > best.sc) best = s;
      }
    }
    if (best) break;
  }
  return best;
}
// poi.js planCaves, online only: every boss cave of the table, laid into the world like Damalis' den. The caves go into
// g.bossCaves.list (not g.caves: the treasure map, the giants' quest and the level signs of the plain caves keep to theirs)
function planAll(g, bag, api) {
  const { ctx, make, addLot, turn } = bag, placed = [];
  const t0 = performance.now();
  for (const B of [...BOSS_CAVES].sort((a, b) => b.lv - a.lv)) { // (the greatest first: the land high enough for them is scarce)
    let s = null; try { s = siteFor(g, B, bag, placed); } catch (e) { console.warn('bosscaves: no site for', B.id, e); }
    if (!s) { console.warn('bosscaves: no ground for', B.id); continue; }
    const S = mouthOf(B.lv), lots = [];
    for (const sx of [-1, 1]) { // two skull cairns with torches flank the way in, bigger for a bigger boss
      const [dx, dz] = turn(sx * (6 + 2.4 * S), 1.5 * S + 8, s.ry);
      lots.push(addLot(ctx, null, { type: 'caveMarker', args: [sx > 0 ? 1 : 3], x: s.x + dx, z: s.z + dz, ry: s.ry + sx * .25, rad: 1.8, s: 1.4 + .5 * S, lampR: 12 + 2 * S, lampI: 2.4 + .3 * S, noPad: true }));
    }
    { const [dx, dz] = turn(0, 1.5 * S + 7, s.ry); g.world.chunks.reserve(s.x + dx, s.z + dz, 10 + S); } // no trees in the yard before the mouth
    const c = make(s.x, s.z, s.ry, MOUTH[B.theme] ?? 3, lots, false, s.hill, { S, id: 'boss_' + B.id, seed: 3001 + (hashStr(B.id) % 9000), den: true, minLv: B.lv, name: B.name,
      label: L(`להיכנס למערת הבוס (רמה ${B.lv})`, `Enter the boss cave (level ${B.lv})`),
      door: L(`מערת הבוס (רמה ${B.lv})`, `The boss cave (level ${B.lv})`, `La cueva del jefe (nivel ${B.lv})`), enter: (cv) => api.enter(cv.id) });
    if (g.caves[g.caves.length - 1] === c) g.caves.pop(); // (made like any cave, kept apart from them)
    Object.assign(c, cave(g, B, api), { siteLevel: s.lv });
    { const P = g.obest?.bossPool(s.x, s.z, B.lv); if (P?.length) c.pool = P; } // the halls: the region's own species nearest the boss's level (online/bestiary.js, Roy 28.10)
    placed.push(c); api.list.push(c);
  }
  api.list.sort((a, b) => a.boss.lv - b.boss.lv);
  api.planMs = Math.round(performance.now() - t0);
  return placed;
}

// ------------------------------------------------------------------ the cave itself (what interiors.js reads from the def)
function cave(g, B, api) {
  const TH = THEMES[B.theme];
  return {
    boss: B, bossCave: true, level: B.lv, arenaR: arenaOf(B.lv), pool: TH.minions,
    sub: L(`${B.title.he} · רמה מומלצת ${B.lv} · ${partyLabel(B.party).he}`, `${B.title.en} · Recommended level ${B.lv} · ${partyLabel(B.party).en}`),
    gateText: L(`השער נטרק מאחורייך! אין דרך החוצה עד ש${B.name.he} ${B.f ? 'תיפול' : 'ייפול'}.`, `The gate slams shut behind you! No way out until ${B.name.en} falls.`),
    dress: (o) => dress(B, o),
    keeper: (def, o) => api.keeper(def, o),
  };
}

// ---------------- the theme: recolour what interiors.js built, then dress the arena with the theme's own things
const _c = new THREE.Color(), _hsl = {};
function shifter(TH) {
  const H = TH.hue / 360, k = TH.k;
  return (c) => {
    c.getHSL(_hsl);
    let dh = H - _hsl.h; if (dh > .5) dh -= 1; if (dh < -.5) dh += 1;
    c.setHSL((_hsl.h + dh * k + 1) % 1, _hsl.s + (TH.sat - _hsl.s) * k, clamp(_hsl.l * TH.lit, 0, .92));
    return c;
  };
}
function recolor(root, own, TH) {
  const sh = shifter(TH), mine = new Set(own), light = new THREE.Color(TH.light);
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) { // the glow pools take the light's colour; the flames burn in it when the theme's fire is cold or magic
      if (o.instanceColor) { const a = o.instanceColor.array; for (let i = 0; i < a.length; i += 3) { _c.fromArray(a, i); const l = _c.r + _c.g + _c.b; _c.copy(light).multiplyScalar(l / 3 * 1.1); _c.toArray(a, i); } o.instanceColor.needsUpdate = true; }
      else if (TH.fire && mine.has(o.material) && o.material.color) o.material.color.lerp(light, .7);
      return;
    }
    const ca = o.geometry?.attributes?.color; if (!ca || !(o.userData.baked || mine.has(o.geometry))) return;
    for (let i = 0; i < ca.count; i++) { _c.fromBufferAttribute(ca, i); sh(_c); ca.setXYZ(i, _c.r, _c.g, _c.b); }
    ca.needsUpdate = true;
  });
}
let WEBTEX = null, CRYS = null;
const CRYSTAL = () => (CRYS ||= new THREE.OctahedronGeometry(1, 0)); // (shared by every cave: never disposed)
function webTex() {
  if (WEBTEX) return WEBTEX;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.strokeStyle = 'rgba(240,236,255,.85)'; x.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); x.stroke(); }
  for (let r = 8; r < 62; r += 7) { x.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU, rr = r * (.92 + .08 * Math.sin(i * 3.1 + r)); x.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } x.stroke(); }
  WEBTEX = new THREE.CanvasTexture(cv); WEBTEX.colorSpace = THREE.SRGBColorSpace;
  return WEBTEX;
}
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getStyle();
// the builders: each puts one thing at (x, y, z) at scale s; solid ones go in `grp` (baked), glowing or see-through ones in `live`
const PROPS = {
  bones(o, x, y, z, s) { const { grp, R } = o; for (let k = 0; k < 4; k++) { const a = R() * TAU, l = (.4 + R() * .5) * s, m = tcyl(grp, .05 * s, .05 * s, l, k % 2 ? '#d8cfb8' : '#c4baa0', x + (R() - .5) * s, y + .05 * s, z + (R() - .5) * s, 5, { noShadow: true }); m.rotation.set(Math.PI / 2, 0, a); } if (R() < .6) { const sk = skull(grp, 2.8 * s, '#d8cfb8', '#100c0a'); sk.position.set(x, y + .14 * s, z); sk.rotation.y = R() * TAU; } },
  bigbones(o, x, y, z, s) { // a giant's ribcage, half sunk in the floor
    const { grp, R } = o, a = R() * TAU, S = s * 2.2;
    for (let k = -3; k <= 3; k++) { const m = tcyl(grp, .1 * S, .13 * S, 1.9 * S, '#d8cfb8', x + Math.sin(a) * k * .45 * S, y + .7 * S, z + Math.cos(a) * k * .45 * S, 6); m.rotation.set(0, a, .45 + R() * .2); }
    const sp = tcyl(grp, .14 * S, .14 * S, 3.4 * S, '#c4baa0', x, y + .12 * S, z, 6); sp.rotation.set(Math.PI / 2, a, 0); sp.rotation.order = 'YXZ'; sp.rotation.y = a;
    o.cols.push({ type: 'circle', x, z, r: .9 * S });
  },
  spike(o, x, y, z, s) { const { grp, R, TH } = o, c = TH.spike || '#4a4038'; for (let k = 0; k < 3; k++) { const h = (1.6 + R() * 2.4) * s * (k ? .6 : 1), r = h * (.16 + R() * .05), ox = k ? (R() - .5) * s : 0, oz = k ? (R() - .5) * s : 0; cone(grp, r, h, k % 2 ? c : shade(c, 1.2), x + ox, y + h / 2 - .05, z + oz, 5); } },
  crystal(o, x, y, z, s) { // a cluster of long shards that glow from within (not baked: the bake keeps no glow)
    const { live, R, TH } = o, c = TH.crystal || '#bfefff', n = 3 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const h = (1.2 + R() * 2.2) * s * (k ? .7 : 1), col = k % 2 ? c : shade(c, .85), m = new THREE.Mesh(CRYSTAL(), mat(col, { emissive: shade(col, .45) }));
      m.scale.set(.22 * h, h * .5, .22 * h); m.position.set(x + (k ? (R() - .5) * s : 0), y + h * .42, z + (k ? (R() - .5) * s : 0)); m.rotation.set((R() - .5) * .6, R() * TAU, (R() - .5) * .6); m.castShadow = true; live.add(m);
    }
    const gl = new THREE.Mesh(new THREE.CircleGeometry(1.4 * s, 14), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending })); gl.rotation.x = -Math.PI / 2; gl.position.set(x, y + .06, z); live.add(gl); o.own.push(gl.geometry, gl.material);
  },
  frost(o, x, y, z, s) { // drifted snow and a few ice spikes in it
    const { grp, R } = o; for (let k = 0; k < 3; k++) { const b = ball(grp, (.5 + R() * .5) * s, k % 2 ? '#f2faff' : '#e0f0fa', x + (R() - .5) * 1.4 * s, y - .15 * s, z + (R() - .5) * 1.4 * s, 1, { noShadow: true }); b.scale.y = .32; }
    for (let k = 0; k < 2; k++) cone(grp, .14 * s, (.6 + R() * .8) * s, '#cfefff', x + (R() - .5) * s, y + .3 * s, z + (R() - .5) * s, 4);
  },
  column(o, x, y, z, s) { const { grp, R, TH } = o, c = TH.stone || '#b0a690', h = R() < .35 ? (1 + R() * 2) * s : (5 + R() * 3) * s; tcyl(grp, .75 * s, .8 * s, .4 * s, shade(c, .85), x, y + .2 * s, z, 10); tcyl(grp, .55 * s, .6 * s, h, c, x, y + .4 * s + h / 2, z, 10); if (h > 4 * s) box(grp, 1.5 * s, .4 * s, 1.5 * s, shade(c, .9), x, y + .4 * s + h + .2 * s, z); o.cols.push({ type: 'circle', x, z, r: .75 * s }); },
  statue(o, x, y, z, s, face) { const { grp, R, TH } = o; try { const r = makeStatue(TH.stone || '#c8c4b8', true); r.root.position.set(x, y, z); r.root.rotation.y = face + (R() - .5) * 1.2; r.root.scale.setScalar(1.15 * s); grp.add(r.root); o.cols.push({ type: 'circle', x, z, r: .5 * s }); } catch { PROPS.column(o, x, y, z, s * .6); } },
  web(o, x, y, z, s, face) { const { live } = o, w = (2.6 + o.R() * 1.6) * s, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .8 })); m.position.set(x, y + w * .55, z); m.rotation.y = face; live.add(m); o.own.push(m.geometry, m.material); },
  sacs(o, x, y, z, s) { const { grp, R } = o; for (let k = 0; k < 3; k++) { const b = ball(grp, (.25 + R() * .25) * s, k % 2 ? '#e8e4f0' : '#d8d0e4', x + (R() - .5) * s, y + .25 * s, z + (R() - .5) * s, 1); b.scale.y = 1.4; } },
  wall(o, x, y, z, s, face) { const { grp, TH } = o, c = TH.stone || '#a89a80'; const w = box(grp, 5 * s, 3.2 * s, .9 * s, c, x, y + 1.6 * s, z); w.rotation.y = face + Math.PI / 2; const cap = box(grp, 5.3 * s, .3 * s, 1.1 * s, shade(c, .85), x, y + 3.3 * s, z); cap.rotation.y = face + Math.PI / 2; o.cols.push({ type: 'circle', x, z, r: 1.2 * s }); },
  labrys(o, x, y, z, s, face) { const { grp } = o, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = face; grp.add(g); tcyl(g, .08 * s, .1 * s, 4 * s, '#5a4030', 0, 2 * s, 0, 6); for (const sx of [-1, 1]) { const b = box(g, .9 * s, 1.1 * s, .08 * s, '#c8a050', sx * .5 * s, 3.6 * s, 0); b.rotation.z = sx * .15; } o.cols.push({ type: 'circle', x, z, r: .4 * s }); },
  obelisk(o, x, y, z, s) { const { grp, R, TH } = o, c = TH.stone || '#d8b878', h = (4 + R() * 3) * s; tcyl(grp, .45 * s, .75 * s, h, c, x, y + h / 2, z, 4).rotation.y = Math.PI / 4; cone(grp, .55 * s, .9 * s, '#e8c040', x, y + h + .4 * s, z, 4).rotation.y = Math.PI / 4; o.cols.push({ type: 'circle', x, z, r: .8 * s }); },
  gold(o, x, y, z, s) { const { grp, R } = o; for (let k = 0; k < 22; k++) { const a = R() * TAU, d = R() * 1.3 * s; tcyl(grp, .1 * s, .1 * s, .04 * s, k % 3 ? '#e8b838' : '#c8962a', x + Math.sin(a) * d, y + .03 * s + (1.3 * s - d) * .12, z + Math.cos(a) * d, 6, { noShadow: true }); } ball(grp, .45 * s, '#d8a830', x, y + .1 * s, z, 1).scale.y = .45; },
  apples(o, x, y, z, s) { // a golden apple tree: the dragon's hoard
    const { grp, R } = o; tcyl(grp, .3 * s, .45 * s, 3.6 * s, '#5a4024', x, y + 1.8 * s, z, 7);
    for (let k = 0; k < 4; k++) ball(grp, (1.1 + R() * .5) * s, k % 2 ? '#4a7a2a' : '#5a8a34', x + (R() - .5) * 1.8 * s, y + (3.8 + R()) * s, z + (R() - .5) * 1.8 * s, 1);
    for (let k = 0; k < 7; k++) ball(grp, .16 * s, '#ffd040', x + (R() - .5) * 2.4 * s, y + (3.2 + R() * 1.6) * s, z + (R() - .5) * 2.4 * s, 1, { noShadow: true });
    o.cols.push({ type: 'circle', x, z, r: .6 * s });
  },
  pool(o, x, y, z, s) { // a pool: lava, venom or bog water; the glowing ones pulse (realm.bc.pools)
    const { live, R, TH } = o, [c, glow] = TH.pool || ['#2a3a2a', false], r = (1.6 + R() * 1.8) * s;
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 18), glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshToonMaterial({ color: c })); m.rotation.x = -Math.PI / 2; m.scale.y = .7 + R() * .3; m.position.set(x, y + .05, z); live.add(m); o.own.push(m.geometry, m.material);
    const rim = new THREE.Mesh(new THREE.RingGeometry(r * .96, r * 1.12, 18), mat(shade(c, glow ? .35 : .6))); rim.rotation.x = -Math.PI / 2; rim.scale.y = m.scale.y; rim.position.set(x, y + .04, z); live.add(rim); o.own.push(rim.geometry);
    if (glow) { o.glows.push(m.material); o.lamps.push({ x, y: y + 1.6, z, color: c, r: 8 + r * 2, i: 2 }); }
  },
  vent(o, x, y, z, s) { const { grp, R } = o; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; ball(grp, (.3 + R() * .2) * s, '#4a4a3a', x + Math.sin(a) * .7 * s, y + .1 * s, z + Math.cos(a) * .7 * s, 0); } o.vents.push({ x, y: y + .3, z, s }); },
  tripod(o, x, y, z, s) { const { grp } = o; for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, m = tcyl(grp, .05 * s, .05 * s, 2.4 * s, '#a88a40', x + Math.sin(a) * .4 * s, y + 1.1 * s, z + Math.cos(a) * .4 * s, 5); m.rotation.set(Math.cos(a) * .25, 0, -Math.sin(a) * .25); } tcyl(grp, .7 * s, .35 * s, .4 * s, '#c8a050', x, y + 2.3 * s, z, 10); o.vents.push({ x, y: y + 2.5 * s, z, s: s * .6 }); o.cols.push({ type: 'circle', x, z, r: .6 * s }); },
  cauldron(o, x, y, z, s) { const { grp } = o, b = ball(grp, 1.3 * s, '#2a2624', x, y + 1.1 * s, z, 1); b.scale.y = .8; tcyl(grp, 1.15 * s, 1.15 * s, .15 * s, '#3a3430', x, y + 1.9 * s, z, 14); o.vents.push({ x, y: y + 2 * s, z, s }); o.cols.push({ type: 'circle', x, z, r: 1.3 * s }); },
  anvil(o, x, y, z, s, face) { const { grp } = o, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = face; grp.add(g); box(g, .7 * s, .7 * s, .5 * s, '#3a3634', 0, .35 * s, 0); box(g, 1.4 * s, .35 * s, .55 * s, '#4a4644', 0, .85 * s, 0); cone(g, .2 * s, .5 * s, '#4a4644', .9 * s, .85 * s, 0, 5).rotation.z = -Math.PI / 2; for (let k = 0; k < 3; k++) box(g, .5 * s, .12 * s, .2 * s, '#c88a3a', -1 * s, .06 * s + k * .12 * s, .5 * s); o.cols.push({ type: 'circle', x, z, r: .8 * s }); },
  reeds(o, x, y, z, s) { const { grp, R } = o; for (let k = 0; k < 6; k++) cone(grp, .05 * s, (1 + R() * 1.4) * s, k % 2 ? '#5a7a3a' : '#6a8a40', x + (R() - .5) * .9 * s, y + .6 * s, z + (R() - .5) * .9 * s, 4, { noShadow: true }); },
  floater(o, x, y, z, s) { const { live, R, TH } = o, m = new THREE.Mesh(new THREE.DodecahedronGeometry((.7 + R() * .9) * s, 0), mat(TH.spike || '#3a3448')); m.position.set(x, y + (4 + R() * 5) * s, z); m.rotation.set(R() * 3, R() * 3, R() * 3); live.add(m); o.own.push(m.geometry); o.floaters.push({ m, y0: m.position.y, ph: R() * TAU }); },
};
// where things go: 'arena' (on the sand, clear of the middle where the boss stands), 'rim' (round the sand's edge, clear of
// the gate), 'rock' (rising out of the rock round the arena and the chambers), 'chamber' (in the halls on the way)
function dress(B, o) {
  const { root, own, cols, lamps, LY, A, ground, floor: f, R, cp } = o, TH = THEMES[B.theme], k = kOf(B.lv);
  recolor(root, own, TH);
  const light = new THREE.Color(TH.light);
  for (const l of lamps) l.color = '#' + new THREE.Color(l.color).lerp(light, .7).getHexString();
  const grp = new THREE.Group(), live = new THREE.Group(); root.add(live);
  const ctx = { grp, live, R, TH, own, cols, lamps, glows: [], vents: [], floaters: [] };
  const s0 = 1 + .7 * k, ent = A?.ent ?? 0, gateA = A ? (A.gw + 2.5) / A.r : .4;
  const nearGate = (a) => Math.abs(Math.atan2(Math.sin(a - ent), Math.cos(a - ent))) < gateA + .2;
  const clearOf = (x, z, r) => Math.hypot(x - cp.x, z - cp.z) > 3.5 + r && (!A || Math.hypot(x - A.x, z - A.z) > 5.5 + r * .5);
  const pick = (where, s) => {
    for (let tries = 0; tries < 30; tries++) {
      if (where === 'arena' && A) { const a = R() * TAU, d = 6 + R() * (A.r - 8), x = A.x + Math.sin(a) * d, z = A.z + Math.cos(a) * d; if (!nearGate(a) && clearOf(x, z, s) && f(x, z) > 1) return { x, z, face: a + Math.PI }; }
      else if (where === 'rim' && A) { const a = R() * TAU, d = A.r - 1.6 - R() * 1.5, x = A.x + Math.sin(a) * d, z = A.z + Math.cos(a) * d; if (!nearGate(a) && clearOf(x, z, s)) return { x, z, face: a + Math.PI }; }
      else if (where === 'rock') { const nd = A && R() < .55 ? A : LY.nodes[Math.floor(R() * LY.nodes.length)], a = R() * TAU, d = nd.r * (1.05 + R() * .5) + (nd === A ? 6 : 0), x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d, fv = f(x, z); if (fv < -.5 && fv > -4.5) return { x, z, face: a }; }
      else { const nd = LY.nodes.filter((q) => q.kind === 'chamber' || q.kind === 'entry')[Math.floor(R() * 3)] || LY.nodes[0], a = R() * TAU, d = nd.r * (.5 + R() * .4), x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d; if (f(x, z) > 1.6 && Math.hypot(x, z - 5.5) > 4 && (o.used || []).every((u) => Math.hypot(u.x - x, u.z - z) > u.r + s)) return { x, z, face: a + Math.PI }; } // (caves2: off the halls' columns and pits)
    }
    return null;
  };
  for (const [kind, n, where] of TH.props) {
    const cnt = Math.round(n * (.8 + .5 * k));
    for (let i = 0; i < cnt; i++) { const s = s0 * (.8 + R() * .5), q = pick(where, s); if (!q) continue; try { PROPS[kind](ctx, q.x, ground(q.x, q.z), q.z, s, q.face); } catch (e) { console.warn('bosscaves prop', kind, e); } }
  }
  P.bake(grp); root.add(grp);
  // the arena's light: high over the sand in the theme's colour, brighter for a greater boss; a ring of it round the sand at the top
  if (A) {
    const y0 = ground(A.x, A.z);
    lamps.push({ x: A.x, y: y0 + 12 + 6 * k, z: A.z, color: TH.light, r: 30 + A.r, i: 2.6 + 1.6 * k, flicker: false });
    const nRing = k > .55 ? 4 : k > .25 ? 2 : 0;
    for (let i = 0; i < nRing; i++) { const a = ent + (i + .5) / nRing * TAU; lamps.push({ x: A.x + Math.sin(a) * (A.r - 3), y: y0 + 5, z: A.z + Math.cos(a) * (A.r - 3), color: TH.light, r: 16 + 4 * k, i: 2.2 }); }
  }
  const sky = { sun: TH.light, sunI: .3, sky: TH.sky, ground: TH.ground, hemiI: 1.15 + .25 * (TH.lit - 1), fog: TH.fog, night: 1, lamps: true };
  return { realm: { sky, fogNear: 4, fogFar: 32 + (arenaOf(B.lv) - 15.5) * 1.8, bc: { B, TH, live, glows: ctx.glows, vents: ctx.vents, floaters: ctx.floaters } } };
}

// ------------------------------------------------------------------ the boss
function scaleFeat(F, k) { const o = { ...F }; for (const key of ['r', 'len', 'max', 'min']) if (o[key] != null) o[key] *= k; return o; }
export function typeOf(g, B) {
  const key = 'bc_' + B.id; if (ETYPES[key]) return key;
  const base = ETYPES[B.base] || ETYPES.cyclops, S = sizeOf(B.lv), k = Math.sqrt(S);
  ETYPES[key] = {
    ...base, hp: BOSS_BASE.hp, dmg: BOSS_BASE.dmg, boss: true, heavy: true, noStagger: true, expMul: BOSS_BASE.exp * (1 + kOf(B.lv)),
    radius: base.radius * S, height: base.height * S, hy: (base.hy ?? base.height * .6) * S, range: base.range * S * .75 + .6, lunge: (base.lunge || 5) * k,
    aggro: 24 + 4 * k, windup: (base.windup || .5) * 1.15, recover: (base.recover || 1) * 1.05, speed: (base.speed || 3.5) * (.82 + .1 * k),
    split: undefined, ambush: undefined, turret: undefined, flying: false, hover: undefined, swims: false, aquatic: false, guard: undefined, mimic: undefined,
    ranged: base.ranged ? { ...base.ranged, max: base.ranged.max * 1.3, cd: base.ranged.cd * 1.15 } : undefined,
    leap: base.leap ? { ...base.leap, min: base.leap.min * k, max: base.leap.max * k * 1.2, r: (base.leap.r || 1.6) * S * .7, h: (base.leap.h || 1) * k } : undefined,
    feat: base.feat ? scaleFeat(base.feat, k) : undefined, bc: B, name: B.name,
  };
  (g.enemyClass ||= {})[key] = CaveBoss;
  return key;
}
// its colour over the monster's own, and from level 100 a glow from within in its cave's light (greater: brighter), so the
// biggest of them never stand as dark shapes in their dark halls
function tintRig(e, color, glow, gk) {
  const c = color ? new THREE.Color(color) : null, G = new THREE.Color(glow);
  if (!c && !(gk > 0)) return;
  e.rig.root.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.userData.fx || o.userData.hd || !o.material?.color || Array.isArray(o.material)) return;
    o.material = o.material.clone(); const l = o.material.color.getHSL({}).l;
    if (c) o.material.color.lerp(_c.copy(c).multiplyScalar(.6 + l * .9), .45);
    if (gk > 0 && o.material.emissive) o.material.emissive.copy(G).multiplyScalar(gk);
  });
  e.mats = e.mats.map(([o]) => [o, o.material]); // (a blow's white flash puts back these, not the untinted ones)
}
// what the party's damage travels on (rt.sendZone 'bcd'): what my blows took off since the last message
const NET = { rt: null, out: 0, t: 0, id: null };
export class CaveBoss extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, boss: true, elite: true, spawnFx: false });
    const B = this.B = this.T.bc, TH = this.TH = THEMES[B.theme];
    this.boss = true; this.title = B.name; this.size = sizeOf(B.lv); this.k = kOf(B.lv);
    this.baseScale = (this.rig.s?.scale || 1) * this.size; this.rig.root.scale.setScalar(this.baseScale);
    tintRig(this, B.tint, TH.light, B.lv >= 100 ? .06 + .16 * this.k : 0);
    this.maxHp = this.hp = Math.round(this.maxHp * PARTY.hp(B.party)); this._dmg *= PARTY.dmg(B.party); this.baseMaxHp = this.maxHp;
    this.noExp = true; this.ui = null; this.engaged = false; this.rage = false; this.quakeCd = 4; this.rainCd = 6; this.moteT = 0; this.seen = this.hp;
    this.state = 'idle'; this.facing = opts.facing ?? 0;
    this.aura = this.makeAura(); g.scene.add(this.aura);
  }
  makeAura() {
    const grp = new THREE.Group(), c = new THREE.Color(this.TH.light), r = this.T.radius * 1.7;
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * .78, r, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; grp.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r * .78, 32), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .08, depthWrite: false, blending: THREE.AdditiveBlending })); disc.rotation.x = -Math.PI / 2; grp.add(disc);
    this.auraRing = ring; this.auraDisc = disc; this.shards = [];
    if (this.B.lv >= 190) { // a crown of shards over its head, from level 190: the greatest of them
      const n = this.B.lv >= 255 ? 8 : 5;
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.28 * Math.sqrt(this.size), 0), new THREE.MeshBasicMaterial({ color: c })); m.scale.y = 1.8; grp.add(m); this.shards.push(m); }
    }
    return grp;
  }
  updateBar() { this.bar.visible = false; if (this.ui) this.drawHp(); }
  drawHp() { const f = this.ui?.querySelector('.bb-fill'); if (f) f.style.width = (Math.max(0, this.hp / this.maxHp) * 100).toFixed(1) + '%'; const gh = this.ui?.querySelector('.bb-ghost'); if (gh) gh.style.width = f?.style.width; }
  engage() {
    if (this.engaged) return;
    this.engaged = true; if (this.state === 'idle') this.state = 'chase';
    this.ui = bossBar(this.B.name, L(`${t(this.B.title)} · רמה ${this.level}`, `${t(this.B.title)} · Level ${this.level}`)); this.drawHp();
    sfx('boss_roar', { vol: .7 + .3 * this.k }); this.g.shake(.3 + .3 * this.k);
  }
  disengage() { this.engaged = false; if (this.ui) { const el = this.ui; el.classList.add('gone'); setTimeout(() => { if (!this.engaged) el.hidden = true; }, 900); this.ui = null; } }
  damage(amount, from, o = {}) {
    if (!this.engaged && !this.dead) this.engage();
    const r = super.damage(amount, from, { ...o, stun: o.stun ? o.stun * .25 : 0 });
    this.drawHp(); if (!this.rage && !this.dead && this.hp < this.maxHp * .5) this.enrage();
    return r;
  }
  // another player's blows in the same cave (rt 'bcd'): the shared health bar
  remoteHit(d, f) {
    if (this.dead || !(d > 0)) return;
    if (!this.engaged) this.engage();
    this.hp -= d;
    // what is left of it in their game (f, 0..1): one who came in late, or missed a message, catches up to the lowest
    if (f >= 0 && f < 1) this.hp = Math.min(this.hp, Math.max(f * this.maxHp, this.hp - this.maxHp * .25));
    this.seen = this.hp; this.drawHp();
    if (!this.rage && this.hp < this.maxHp * .5) this.enrage();
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }
  enrage() {
    const g = this.g, B = this.T; this.rage = true;
    this.T = { ...B, speed: B.speed * 1.2, windup: B.windup * .8, recover: B.recover * .75, combo: Math.max(B.combo || 0, .5) };
    sfx('boss_roar', { vol: 1 }); g.shake(.5); g.flash?.(.22, this.TH.light);
    g.ui?.toast?.(t(L(`${this.B.name.he} ${this.B.f ? 'משתוללת' : 'משתולל'}!`, `${this.B.name.en} is enraged!`)), 3200);
    this.auraRing.material.color.lerp(_c.set('#ff3a2a'), .5);
  }
  die() {
    if (this.dead) return;
    const g = this.g, B = this.B, lv = this.level, H = g.hero, drop = [];
    for (let i = 1; i < rewardRolls(lv); i++) drop.push(...bossDrops('boss', lv, Math.random, H?.level)); // (main.js rolls the first)
    const first = !g.flags?.['bcKill_' + B.id];
    if (first) drop.push([dropItem(lv, 1, Math.random, { heroLvl: H?.level }), 1]); // the first kill: a sure Epic of its level
    drop.push(['drachma', Math.round((60 + lv * 14) * (1 + .25 * (B.party - 1)))], [potionFor('hp', lv), 2 + Math.floor(lv / 100)], ['relic', 1 + Math.floor(lv / 100)]);
    drop.push(...ladderDrops(lv)); // (potions v1: a 75% draught now and then from level 150, only with the ladder on and the server listing it)
    this.drop = drop.filter((d) => d && d[0]);
    if (g.flags) { if (!this._lootless) g.flags['bcKill_' + B.id] = (g.flags['bcKill_' + B.id] || 0) + 1; g.flags['bcNext_' + B.id] = Date.now() + respawnMin(lv) * 60000; } // (another player's kill: her sure first Epic waits for a kill of her own, Roy 28.10: one loot set, the killer's)
    this.disengage(); this.tele?.kill?.(); this.qTele?.kill(); this.qTele = null; for (const r of this.rain || []) r.tele?.kill(); this.rain = null;
    sfx('boss_roar', { vol: 1 }); g.shake(.6);
    g.ui?.toast?.(t(L(`${B.name.he} ${B.f ? 'נפלה' : 'נפל'}!`, `${B.name.en} has fallen!`)), 5000);
    const exp = this.exp; super.die();
    if (exp) g.giveExp?.(exp, this.pos); // (every player who was in the fight gets it whole: noExp keeps the party share from counting it twice)
    this.aura?.removeFromParent();
  }
  dispose() { this.disengage(); this.qTele?.kill(); this.qTele = null; for (const r of this.rain || []) r.tele?.kill(); this.rain = null; this.aura?.removeFromParent(); super.dispose(); }
  update(dt) {
    if (this.dead) return;
    const g = this.g, p = g.player, d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 999, QR = 3 + 1.3 * this.size;
    if (!this.engaged && p && !p.dead && !g.cutscene && d < this.aggro) this.engage();
    if (this.engaged && (!p || p.dead)) this.disengage();
    this.quakeCd -= dt; this.rainCd -= dt;
    // the quake: it rears up, then the ground round it heaves (a red circle first, as every big blow)
    if (this.state === 'quakeWind') { this.t -= dt; this.qTele?.set(1 - this.t / this.qDur); if (this.t <= 0) this.quake(QR); }
    else if (this.state === 'quake') { this.t += dt / .5; if (this.t >= 1) { this.state = 'chase'; this.cd = .6; } }
    else if (this.state === 'chase' && this.engaged && this.quakeCd <= 0 && d < QR + .5 && !g.cutscene && this.stunT <= 0 && !this.feat) {
      this.state = 'quakeWind'; this.qDur = this.t = this.rage ? .85 : 1.15; this.qTele = g.proj.circle(this.pos.x, this.pos.z, QR); sfx('snort', { vol: .8 });
    }
    // from level 235: strikes fall from above round her (lava, ice, lightning: the theme's light), each shown before it lands
    if (this.B.lv >= 235 && this.engaged && this.rainCd <= 0 && p && !p.dead) {
      this.rainCd = this.rage ? 6 : 9; this.rain = [];
      for (let i = 0; i < 3 + (this.rage ? 2 : 0); i++) { const a = Math.random() * TAU, rr = i ? 2 + Math.random() * 5 : 0, x = p.pos.x + Math.sin(a) * rr, z = p.pos.z + Math.cos(a) * rr; this.rain.push({ x, z, t: 1.3 + i * .15, T: 1.3 + i * .15, tele: g.proj.circle(x, z, 2.4) }); }
    }
    if (this.rain) {
      for (const r of this.rain) { if (r.t <= 0) continue; r.t -= dt; r.tele?.set(1 - r.t / r.T); if (r.t <= 0) { r.tele?.kill(); r.tele = null; g.skillFx?.ring?.({ x: r.x, y: g.world.ground(r.x, r.z), z: r.z }, { r0: .3, r1: 2.4, color: this.TH.light, life: .4 }); g.fx.spawn(new THREE.Vector3(r.x, g.world.ground(r.x, r.z) + .3, r.z), 16, { colors: ['#ffffff', this.TH.light], speed: 6, life: .6, gravity: 5, spread: 1 }); sfx('rock_land', { vol: .6 }); if (p && !p.dead && Math.hypot(p.pos.x - r.x, p.pos.z - r.z) < 2.5) p.damage(this.dmg * .9, new THREE.Vector3(r.x, 0, r.z), { heavy: true, ground: true }); } } // (ground: a marked spot; JOBS evasion never takes it)
      if (this.rain.every((r) => r.t <= 0)) this.rain = null;
    }
    super.update(dt);
    if (this.dead) return;
    this.ambience(dt);
    // what my blows (and burns) took off since the last frame goes to the others in the cave (Roy 28.10: online/authority.js
    // runs the keeper on one page and settles every blow there, so then nothing goes out here)
    if (this.hp < this.seen && !(this._n && g.netAuth?.on())) { NET.out += this.seen - this.hp; NET.id = this.B.id; }
    this.seen = this.hp;
  }
  // the aura and the crown follow it; motes rise from it (here, and on the copy another page runs: online/authority.js)
  ambience(dt) {
    const g = this.g, y = g.world.ground(this.pos.x, this.pos.z), tt = g.time || 0, pu = .7 + .3 * Math.sin(tt * 2.4);
    this.aura.position.set(this.pos.x, y + .07, this.pos.z);
    this.auraRing.material.opacity = .32 * pu + (this.rage ? .2 : 0); this.auraRing.rotation.z = tt * .4; this.auraDisc.material.opacity = .06 * pu;
    const hh = this.T.height * 1.05;
    this.shards.forEach((m, i) => { const a = tt * .9 + i / this.shards.length * TAU, rr = this.T.radius * .9; m.position.set(Math.sin(a) * rr, hh + Math.sin(tt * 2 + i) * .3, Math.cos(a) * rr); m.rotation.y = tt * 2 + i; });
    if ((this.moteT -= dt) <= 0) { this.moteT = .25 - .15 * this.k; g.fx.spawn(new THREE.Vector3(this.pos.x + (Math.random() - .5) * this.T.radius * 2, y + .4, this.pos.z + (Math.random() - .5) * this.T.radius * 2), 1 + (this.k > .5 ? 1 : 0), { colors: [this.TH.light, '#ffffff'], speed: .8, life: 1.4, gravity: -1.6, size: .1 + .06 * this.k }); }
  }
  // the copy of a keeper another page runs (online/authority.js): its aura, its quake's pose, its bar and its rage as there
  netPuppet(dt) {
    if (this.state === 'quakeWind') this.t = this.anim.windup; else if (this.state === 'quake') this.t = this.anim.attackT;
    this.ambience(dt); this.seen = this.hp;
  }
  onNetHp() { if (this.ui) this.drawHp(); if (!this.rage && !this.dead && this.hp < this.maxHp * .5) this.enrage(); }
  quake(R) {
    const g = this.g, p = g.player;
    this.state = 'quake'; this.t = 0; this.qTele?.kill(); this.qTele = null; this.quakeCd = this.rage ? 4.5 + Math.random() * 1.5 : 7 + Math.random() * 2;
    sfx('quake_slam', { vol: 1 }); sfx('rock_land', { vol: .8 }); g.shake(.5 + .3 * this.k);
    g.skillFx?.ring?.(this.pos, { r0: .6, r1: R, color: this.TH.light, life: .45 });
    g.fx.spawn(new THREE.Vector3(this.pos.x, this.pos.y + .2, this.pos.z), 30 + Math.round(20 * this.k), { colors: ['#8a7b62', this.TH.light, '#6a5e52'], speed: 9, life: .75, gravity: 6, spread: 2 + this.size * .5 });
    if (p && !p.dead && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < R + .3) p.damage(this.dmg * 1.3, this.pos.clone(), { heavy: true, ground: true }); // (ground: the stomp's ring is marked first; JOBS evasion never takes it)
  }
  finish(dt) {
    const s = this.state;
    if (s === 'quakeWind') this.anim.windup = this.t; else if (s === 'quake') this.anim.attackT = this.t;
    super.finish(dt);
  }
}

// ------------------------------------------------------------------ the stele at the mouth: name, level, party
function paintSign(cv, B, mine) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, he = LANG === 'he', TH = THEMES[B.theme], k = kOf(B.lv);
  const grad = x.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#d6cbb4'); grad.addColorStop(1, '#a89c84'); x.fillStyle = grad; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { x.fillStyle = i % 3 ? 'rgba(80,64,48,.12)' : 'rgba(255,250,235,.18)'; x.fillRect((i * 97) % W, (i * 53) % H, 6 + (i % 5) * 5, 2); }
  x.strokeStyle = '#3a2a24'; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, H - 10);
  x.strokeStyle = TH.light; x.lineWidth = 4; x.strokeRect(16, 16, W - 32, H - 32);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = he ? 'rtl' : 'ltr';
  const font = (px, w = 700) => (he ? `${w} ${px}px Rubik, sans-serif` : `${w} ${px}px "Pixelify Sans", monospace`);
  const fit = (s, px, w, yy, col) => { let p = px; x.font = font(p, w); while (p > 10 && x.measureText(s).width > W - 60) { p -= 1; x.font = font(p, w); } x.fillStyle = col; x.fillText(s, W / 2, yy); };
  fit(t(B.name), 46, 700, H * .17, '#2a1418');
  fit(t(B.title), 22, 500, H * .30, '#4a3430');
  fit(t(L('רמה מומלצת', 'Recommended level')), 24, 600, H * .44, '#2a1a1a');
  fit(String(B.lv), 64, 800, H * .58, k > .6 ? '#8a1a6a' : '#7a1a22');
  fit(t(partyLabel(B.party)), 26, 600, H * .74, '#2a1a1a');
  // a figure for each player it wants (full), out of the party's most (dim); her own party's size marked in gold
  const n = PARTY_MAX, w = 34, x0 = W / 2 - (n * w) / 2 + w / 2, y0 = H * .87;
  for (let i = 0; i < n; i++) {
    const cx = he ? W - (x0 + i * w) : x0 + i * w, on = i < B.party;
    x.fillStyle = on ? '#3a1a1a' : 'rgba(58,26,26,.22)';
    x.beginPath(); x.arc(cx, y0 - 9, 7, 0, TAU); x.fill(); x.fillRect(cx - 8, y0 - 1, 16, 16);
    if (i < mine) { x.strokeStyle = '#e8b840'; x.lineWidth = 3; x.strokeRect(cx - 12, y0 - 19, 24, 38); }
  }
}
function buildSign(c) {
  const g = new THREE.Group(), B = c.boss, S = 1.2 + .5 * kOf(B.lv);
  const stone = '#8a8070', dark = '#5a5248';
  box(g, 2.6, .5, 1.1, dark, 0, .25, 0); box(g, 2.3, 3.2, .45, stone, 0, 2.1, 0); box(g, 2.6, .35, .7, dark, 0, 3.85, 0);
  for (const sx of [-1, 1]) cone(g, .22, .6, THEMES[B.theme].light, sx * 1.05, 4.3, 0, 4);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 640;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.56), new THREE.MeshBasicMaterial({ map: tex, fog: true }));
  face.position.set(0, 2.1, .235); face.userData.fx = true; g.add(face);
  g.scale.setScalar(S); g.userData.seeThru = { y: 2.2, rx: 1.6, ry: 2.4 }; // (seethru.js: kept in view)
  return { g, cv, tex, key: '' };
}
const signSpot = (c) => { const S = c.S || 1, f = c.face || 0, sx = Math.cos(f), sz = -Math.sin(f), fx = Math.sin(f), fz = Math.cos(f), side = 3.4 * S + 2.4, out = 2.4; return { x: c.x + sx * side + fx * out, z: c.z + sz * side + fz * out }; };

// ------------------------------------------------------------------ install (main.js, online only)
export function installBossCaves(g) {
  if (!BOSS_CAVES_ON || g.bossCaves) return g.bossCaves || null;
  const signs = new Map();
  let tick = 0, cur = null, recv = false, wideK = 1;
  const api = {
    list: [], table: BOSS_CAVES, themes: THEMES, planMs: 0,
    validate: () => validateTable(BOSS_CAVES, ETYPES),
    byId: (id) => api.list.find((c) => c.id === id || c.boss.id === id) || null,
    // the party she is in (1 alone), as the social layer knows it
    partySize: () => Math.max(1, g.social?.state?.()?.party?.members?.length || 1),
    current: () => cur, boss: () => (cur?.e && !cur.e.dead ? cur.e : null),
    // the entrance: her level and party against the cave's, a word if she is short of either, then in
    enter(id) {
      const c = api.byId(id); if (!c || !g.interiors) return false;
      const B = c.boss, n = api.partySize(), H = g.hero, back = api.back(id);
      if (lockLeft(g, c.id) > 0) { g.ui?.toast?.(t(lockText(lockLeft(g, c.id), L)), 4800); return false; } // (Roy 28.10: she fell in there this cycle)
      if (back > 0) { g.ui?.toast?.(t(L(`המאורה שקטה. ${B.name.he} ${B.f ? 'תחזור' : 'יחזור'} בעוד ${back} דקות.`, `The lair is quiet. ${B.name.en} returns in ${back} min.`)), 4000); return false; }
      c.level = B.lv;
      const short = [];
      if (H && H.level < B.lv - 5) short.push(L(`רמה ${H.level} מתוך ${B.lv} מומלצת`, `level ${H.level} of ${B.lv} recommended`));
      if (n < B.party) short.push(L(`${n} מתוך ${B.party} שחקנים`, `${n} of ${B.party} players`));
      if (short.length) g.ui?.toast?.(t(L(`זהירות: ${short.map(t).join(', ')}.`, `Beware: ${short.map(t).join(', ')}.`)), 4500);
      return g.interiors.enterCave(c);
    },
    // interiors.js, filling the arena: the boss in the middle, facing the way in
    keeper(def, o) {
      const B = def.boss, nd = o.deep, a = Math.atan2(nd.from.x - nd.x, nd.from.z - nd.z);
      const e = g.spawnEnemy(typeOf(g, B), nd.x, nd.z, { level: B.lv, elite: true, facing: a, boss: true });
      e.home.set(nd.x, 0, nd.z);
      cur = { c: def, e, realm: o.realm };
      return [e];
    },
    discover(id, quiet = false) {
      const c = api.byId(id); if (!c) return false;
      const key = 'bcSeen_' + c.boss.id, was = !!g.flags?.[key];
      if (g.flags) g.flags[key] = 1;
      pin(c);
      if (!was && !quiet) g.ui?.toast?.(t(L(`<b>מערת בוס נמצאה</b>: ${t(c.boss.name)} · רמה ${c.boss.lv} · ${t(partyLabel(c.boss.party))}`, `<b>Boss cave found</b>: ${t(c.boss.name)} · level ${c.boss.lv} · ${t(partyLabel(c.boss.party))}`)), 5000);
      return !was;
    },
    // minutes until a felled boss is back for her (0: it is there)
    back: (id) => { const c = api.byId(id), at = c && +g.flags?.['bcNext_' + c.boss.id]; return at > Date.now() ? Math.ceil((at - Date.now()) / 60000) : 0; },
    seen: (id) => { const c = api.byId(id); return !!(c && g.flags?.['bcSeen_' + c.boss.id]); },
    sign: (id) => signs.get(api.byId(id)?.id)?.read || null,
    signGroups: () => [...signs.values()].map((s) => s.g), // (seethru.js)
    signLock: (id) => { const s = signs.get(api.byId(id)?.id); return !!s?.lk?.sp.visible; },
    // another player's blows on the boss of the cave I am in (rt 'bcd' from my zone: only players in this same cave hear it)
    onRemote(p) {
      const b = api.boss(); if (!b || !p || p.b !== b.B.id || !(+p.d > 0)) return false;
      if (b._n && g.netAuth?.on()) return false; // (Roy 28.10: one page runs the keeper and its bar, online/authority.js: an old page's word is not counted twice)
      b.remoteHit(Math.min(+p.d, b.maxHp * .25), Number.isFinite(+p.f) ? +p.f : -1); return true; // (one message never takes more than a quarter)
    },
    _net: NET, // (tests)
    update,
  };
  const pin = (c) => { (g.mapPins ||= new Map()).set('bc_' + c.boss.id, { x: c.x, z: c.z, kind: 'giant', name: c.boss.name, sub: L(`מערת בוס · רמה ${c.boss.lv} · ${partyLabel(c.boss.party).he}`, `Boss cave · level ${c.boss.lv} · ${partyLabel(c.boss.party).en}`) }); };
  function net() {
    if (recv || NET.rt === null) {
      if (NET.rt === null) { NET.rt = false; import('./realtime.js').then((m) => { NET.rt = m.rt; }).catch(() => {}); }
      if (!NET.rt) return;
    }
    if (!recv) {
      recv = true;
      NET.rt.onZone?.('bcd', (p) => api.onRemote(p));
    }
  }
  function update(dt) {
    net();
    const p = g.player; if (!p) return;
    // the party's damage: sent a few times a second while a fight goes on
    if (NET.out > 0 && (NET.t -= dt) <= 0) { NET.t = .35; const d = Math.round(NET.out); NET.out = 0; const b = api.boss(); if (d > 0 && NET.rt?.status === 'on') NET.rt.sendZone?.('bcd', { b: NET.id, d, f: b ? Math.round(Math.max(0, b.hp) / b.maxHp * 1e4) / 1e4 : 0 }); }
    if (cur && (g.world.realm !== cur.realm || cur.e?.dead)) { if (g.world.realm !== cur.realm) cur = null; }
    const R = g.world.realm, bc = R?.bc;
    if (bc) ambient(dt, R, bc);
    // the follow camera steps back for a big boss (main.js cameraInput reads g.camWide; the knights set it to 1 in a realm first)
    const b = api.boss(), wantW = b && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 70 ? clamp(1 + (b.T.height - 3.5) / 9, 1, 2.2) : 1;
    wideK += (wantW - wideK) * (1 - Math.exp(-2 * dt)); if (wideK > 1.002) g.camWide = Math.max(g.camWide || 1, wideK);
    if ((tick -= dt) > 0) return; tick = .5;
    const out = !!R, party = api.partySize();
    for (const c of api.list) {
      const key = 'bcSeen_' + c.boss.id;
      if (g.flags?.[key] && !g.mapPins?.has('bc_' + c.boss.id)) pin(c);
      const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z);
      if (!out && d < DISCOVER_R && !g.flags?.[key]) api.discover(c.id);
      let s = signs.get(c.id);
      if (!s && (out || d > SIGN_NEAR)) continue;
      if (!s) { s = buildSign(c); const at = signSpot(c); s.g.position.set(at.x, g.world.ground(at.x, at.z), at.z); s.g.rotation.y = c.face || 0; g.scene.add(s.g); signs.set(c.id, s); }
      s.g.visible = !out && d < SIGN_SHOW;
      // Roy 28.10: one who fell in there waits for the next cycle (caverest.js): a red tag over the stele, a word at the mouth
      const lk = out ? 0 : lockLeft(g, c.id); if (d < 40) lockEntrance(g, c); // (and its door's prompt says so)
      if (lk && !s.lk) { s.lk = lockTag(); s.lk.sp.position.set(0, 5.1, .2); s.lk.sp.scale.set(3.4, .64, 1); s.g.add(s.lk.sp); }
      if (s.lk) { s.lk.sp.visible = lk > 0; if (lk) s.lk.set(t(L('נעולה בשבילך · ', 'Locked for you · ')) + t(restText(lk, L))); }
      if (lk && d < 18 && !s.warned) { s.warned = true; g.ui?.toast?.(t(lockText(lk, L)), 4800); } else if (!lk || d > 30) s.warned = false;
      if (!s.g.visible) continue;
      const k2 = LANG + ':' + party;
      if (k2 !== s.key) { s.key = k2; paintSign(s.cv, c.boss, party); s.tex.needsUpdate = true; s.read = { name: t(c.boss.name), level: c.boss.lv, party: c.boss.party, label: t(partyLabel(c.boss.party)), mine: party }; }
    }
  }
  // inside a boss cave: specks in the air, vapour from the vents, lava that pulses, rocks that float, lightning
  let moteT = 0, ventT = 0, boltT = 4;
  function ambient(dt, R, bc) {
    const p = g.player, TH = bc.TH, tt = g.time || 0;
    if ((moteT -= dt) <= 0) { moteT = .12; const a = Math.random() * TAU, d = 2 + Math.random() * 12, x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d; g.fx.spawn(new THREE.Vector3(x, R.ground(x, z) + (TH.snow ? 6 : .3), z), 1, { colors: [TH.motes], speed: .3, life: 2.6, gravity: TH.snow ? .5 : TH.embers ? -1.2 : -.3, size: .06 }); }
    if (bc.vents.length && (ventT -= dt) <= 0) { ventT = .2; const v = bc.vents[Math.floor(Math.random() * bc.vents.length)]; g.fx.spawn(new THREE.Vector3(v.x, v.y, v.z), 2, { colors: [TH.vapour || '#d8d8d0', '#ffffff'], speed: .7, life: 2, gravity: -1.4, size: .2 * v.s, spread: .3 }); }
    for (const m of bc.glows) m.color.set(TH.pool?.[0] || TH.light).multiplyScalar(.85 + .25 * Math.sin(tt * 2.2));
    for (const f of bc.floaters) { f.m.position.y = f.y0 + Math.sin(tt * .8 + f.ph) * .6; f.m.rotation.y += dt * .3; }
    if (TH.lightning && (boltT -= dt) <= 0) { boltT = 5 + Math.random() * 7; g.flash?.(.12, TH.light); sfx('thunder', { vol: .5 }); }
  }
  g.planBossCaves = (bag) => planAll(g, bag, api);
  g.bossCaves = api;
  return api;
}
