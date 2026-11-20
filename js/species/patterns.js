// telegraph (Roy 20.11: "most monsters attack pretty much the same... really vary it so killing monsters is interesting. DO keep that
// they all mark the telegraph in RED, but you can play a bit with the shape and the way they do it + how it's marked on the
// ground"; reference sheet refs/telegraphs/telegraph_ref_20.png, 20 example attacks, each "1. Telegraph -> 2. Attack").
// Roy 20.11 (after picking the look, option 2 MOLTEN): "No problem at all if many monsters give a plain hit... But those that
// don't need to be varied. Monsters up to level 10: no reason they shouldn't attack plainly." And from the second and third
// sheets (telegraph_ref_50.png, telegraph_ref_monsters_21_30.png): "LOTS of options for how a monster attacks you, even from
// range and hitting no matter what (but it must be seen visually)"; "monsters above some level, say 40, also BUFF themselves...
// but not every monster, it must be varied".
// Thirty-two attack patterns, each a red decal of its own shape (js/telegraph.js) laid for its whole wind-up, and a blow that
// lands exactly where the red is (the hit tests are the decal's own shape: telegraph.js shapeSd). They run as monster moves of
// species/abilities.js (ABIL kind 'pat', the Enemy's 'mab' state: cooldown, range, recovery), so online they run on the
// monster's runner like every other move (online/authority.js: its decals go to every page, its blows to the player they land
// on). Nothing a monster already did is taken away: a pattern is ADDED to its moves (patternsOf / monsterdb.js initEnemy):
//   * level 10 and under: none (they fight exactly as before);
//   * over 10, a kind that already has a special move (a feat, a species move, a pounce or charge, a shot, a heavy blow): its
//     family's basic pattern, and its fancier one when it is an elite, a leader, large or huge, or level 30 and over;
//   * over 10, a kind with only its plain blow stays plain; only its elites and leaders get its family's fancier pattern.
// Self-buffs (BUFFS): level 40 and over, only some families (beasts and myths enrage, golems / constructs / shelled things grow
// a stone skin, plants, oozes and wraiths knit, birds and fliers quicken); a visible wind-up, a coloured aura while it lasts
// (Enemy.finish -> buffAura, synced online through its animation state), a word over its head as it starts.
// Balance: a pattern is one blow's worth (the hero's hit grace, entities.js HIT_IFRAMES 1.5 s, lets one hit of a pattern
// through), mul 1.0-1.5 of the monster's blow over a move of 1.5-3 s (the band of its existing specials: slam 1.3, trample 1.5,
// breath 1.1), the time its plain swings would have taken. The one that cannot be dodged (soulbolt) hits for .55. The buffs
// are small and short (enrage x1.15 for 7 s of every ~24 s).
import * as THREE from '../three.module.min.js';
import { audio } from '../audio.js';
import { shapeSd } from '../telegraph.js';
import { t } from '../i18n.js';
import { L } from '../text.js';
const sfx = (n, alt, o) => { try { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); } catch { /* a sound never stops a move */ } };
const tmp = new THREE.Vector3();
const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const lerpAng = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

// ------------------------------------------------------------------ the patterns (ABIL rows: kind 'pat'; wind / act / rec in s)
const P = (o) => Object.assign({ kind: 'pat', min: 0, max: 8, cd: 9, wind: 1, rec: .5, mul: 1.15 }, o);
export const PATTERNS = {
  rake: P({ pat: 'rake', tier: 1, max: 3.6, cd: 7, wind: .6, rec: .45, mul: 1, len: 3.4, w: .45, gap: .75, anim: 'slam', snd: 'heavy_swing' }),
  gore: P({ pat: 'gore', tier: 1, min: 3.5, max: 12, cd: 9, wind: .85, rec: .6, mul: 1.25, len: 11, w: 1.9, speed: 16, anim: 'slam', snd: 'pounce', moves: true }),
  cleave: P({ pat: 'cleave', tier: 1, max: 3.8, cd: 7.5, wind: .7, rec: .5, mul: 1.15, r0: .7, r1: 3.6, half: 1.15, anim: 'slam', snd: 'heavy_swing' }),
  sting: P({ pat: 'sting', tier: 1, min: 2, max: 10, cd: 8, wind: .9, lock: .5, rec: .4, mul: 1.2, r: 1.15, anim: 'summon', snd: 'boss_spit' }),
  stomp: P({ pat: 'stomp', tier: 1, min: 1.5, max: 8, cd: 9, wind: .75, rec: .5, mul: 1.15, n: 6, step: 1.15, gap: .5, r: .62, every: .16, anim: 'slam', snd: 'quake_slam' }),
  crescent: P({ pat: 'crescent', tier: 1, max: 3.4, cd: 7, wind: .6, rec: .45, mul: 1.05, R: 2.8, anim: 'slam', snd: 'heavy_swing' }),
  glare: P({ pat: 'glare', tier: 2, min: 2, max: 9, cd: 10, wind: 1.1, rec: .5, mul: .85, len: 8, half: .36, slow: [.55, 2.2], anim: 'breath', snd: 'petrify' }),
  thunder: P({ pat: 'thunder', tier: 2, min: 0, max: 11, cd: 10, wind: 1, rec: .5, mul: 1.15, n: 3, r: 1.3, every: .22, anim: 'summon', snd: 'magic' }),
  coil: P({ pat: 'coil', tier: 2, min: 3, max: 10, cd: 9, wind: .85, rec: .6, mul: 1.2, w: 1.5, amp: 1.1, wl: 4.5, speed: 13, anim: 'slam', snd: 'boss_hiss', moves: true }),
  teeth: P({ pat: 'teeth', tier: 2, min: 1.5, max: 10, cd: 9.5, wind: .9, rec: .55, mul: 1.25, len: 10, w: 1.6, run: .5, anim: 'slam', snd: 'quake_slam' }),
  vortex: P({ pat: 'vortex', tier: 2, min: 2, max: 9, cd: 11, wind: 1.2, rec: .5, mul: .6, mul2: .9, r: 3.2, r2: 1.4, burst: .5, anim: 'breath', snd: 'boss_hiss' }),
  echo: P({ pat: 'echo', tier: 2, max: 7, cd: 10, wind: 1, rec: .5, mul: 1, rings: 3, band: 1.05, gap: 2.05, r0: 1.4, every: .25, anim: 'roar', snd: 'boss_roar' }),
  bloom: P({ pat: 'bloom', tier: 2, min: 1, max: 10, cd: 10, wind: 1.1, rec: .5, mul: .95, n: 5, r: .95, spread: 2.6, every: .16, slow: [.3, 1.6], anim: 'summon', snd: 'boss_hiss' }),
  lunge: P({ pat: 'lunge', tier: 2, min: 3, max: 10, cd: 9.5, wind: .85, rec: .6, mul: 1.2, w: 1.15, gap: 1.7, speed: 18, anim: 'slam', snd: 'dash_zip', moves: true }),
  fan: P({ pat: 'fan', tier: 2, min: 3, max: 12, cd: 9, wind: 1, rec: .4, mul: .5, n: 5, spread: .22, len: 10, w: .7, shot: 'feather', anim: 'summon', snd: 'proj_bow' }),
  sun: P({ pat: 'sun', tier: 3, min: 2, max: 12, cd: 13, wind: 1.6, rec: .6, mul: 1.5, r: 4.2, anim: 'summon', snd: 'fire_boom' }),
  prison: P({ pat: 'prison', tier: 3, min: 1, max: 10, cd: 13, wind: 1.25, act: .75, rec: .5, mul: 1.1, R: 3.2, th: .7, anim: 'summon', snd: 'rumble' }),
  dial: P({ pat: 'dial', tier: 3, max: 4.6, cd: 13, wind: 1, act: 1.2, rec: .5, mul: 1.3, R: 5, hand: .6, anim: 'slam', snd: 'magic' }),
  cross: P({ pat: 'cross', tier: 3, min: 1, max: 11, cd: 12, wind: 1.2, rec: .55, mul: 1.35, arm: 6, w: 1.6, anim: 'summon', snd: 'magic' }),
  chain: P({ pat: 'chain', tier: 3, min: 2, max: 11, cd: 12.5, wind: 1.1, rec: .5, mul: 1.2, n: 4, r: 1.3, link: 2.6, every: .25, anim: 'summon', snd: 'magic' }),
  quakering: P({ pat: 'quakering', tier: 3, max: 5, cd: 11, wind: 1, rec: .6, mul: 1.3, r0: 1.8, r1: 4.6, anim: 'slam', snd: 'quake_slam' }),
  // the second and third sheets
  soulbolt: P({ pat: 'soulbolt', tier: 2, min: 4, max: 14, cd: 12, wind: 1.3, lock: .35, rec: .4, mul: .55, w: .55, anim: 'summon', snd: 'magic' }), // (it cannot be dodged: a beam ties it to her the whole wind-up, then the bolt runs down it)
  meteors: P({ pat: 'meteors', tier: 3, min: 0, max: 12, cd: 14, wind: 1, rec: .5, mul: 1.1, n: 6, r: 1.5, every: .32, scatter: 1.4, anim: 'summon', snd: 'fire_boom' }),
  tide: P({ pat: 'tide', tier: 2, max: 6, cd: 11, wind: .9, run: .7, rec: .5, mul: 1.2, len: 9, w: 6, anim: 'roar', snd: 'wave_crash' }),
  hook: P({ pat: 'hook', tier: 2, min: 2.5, max: 9, cd: 10, wind: .8, rec: .6, mul: .8, len: 9, w: .9, anim: 'tongue', snd: 'heavy_swing' }),
  riddle: P({ pat: 'riddle', tier: 3, min: 0, max: 10, cd: 14, wind: 1.1, act: .8, rec: .5, mul: 1.15, tile: 1.9, anim: 'summon', snd: 'magic' }),
  tunnel: P({ pat: 'tunnel', tier: 2, min: 3, max: 11, cd: 10, wind: 1, rec: .6, mul: 1.25, r: 1.8, w: 1.1, anim: 'slam', snd: 'rumble', moves: true }),
  swoop: P({ pat: 'swoop', tier: 2, min: 3, max: 12, cd: 10, wind: 1.2, rec: .6, mul: 1.25, r: 1.8, dive: .25, anim: 'slam', snd: 'caw' }),
  puddles: P({ pat: 'puddles', tier: 2, min: 2.5, max: 9, cd: 10, wind: .9, rec: .4, mul: 1, n: 3, r: 1.1, every: .25, zone: { r: 1.1, dur: 3, every: .5, tick: .1, slow: .3, colors: ['#8fe05a', '#3f7a3a'] }, anim: 'breath', snd: 'boss_spit' }),
  punch: P({ pat: 'punch', tier: 1, max: 5, cd: 7, wind: .55, rec: .45, mul: 1.15, len: 5.5, w: 1.2, step: 2, anim: 'slam', snd: 'heavy_swing' }),
  bite: P({ pat: 'bite', tier: 1, max: 3.6, cd: 7, wind: .6, rec: .45, mul: 1.2, len: 3.6, half: .55, anim: 'slam', snd: 'heavy_swing' }),
  mirror: P({ pat: 'mirror', tier: 2, min: 3, max: 10, cd: 10, wind: .9, rec: .6, mul: 1.2, w: 1.1, spread: .45, speed: 18, anim: 'slam', snd: 'dash_zip', moves: true }), // (two afterimages split off and dash beside it)
};
// the ids as monster moves (ABIL keys), never clashing with the old moves
export const PAT_ABIL = Object.fromEntries(Object.entries(PATTERNS).map(([k, v]) => ['p_' + k, v]));

// ------------------------------------------------------------------ who uses which: [basic, fancy]
const BY_ID = {
  wolf: ['crescent', 'lunge'], hound: ['crescent', 'lunge'], lynx: ['crescent', 'lunge'], pardus: ['crescent', 'lunge'], stripedHyena: ['rake', 'lunge'], cerberusWhelp: ['crescent', 'sun'], emberHound: ['crescent', 'sun'], lion: ['crescent', 'lunge'], nemean: ['crescent', 'quakering'], lycan: ['crescent', 'lunge'], teumessianFox: ['crescent', 'mirror'], orthrus: ['crescent', 'sun'], chimeraWhelp: ['crescent', 'sun'], arcadianBear: ['rake', 'stomp'],
  boar: ['gore', 'stomp'], aurochs: ['gore', 'stomp'], artemisStag: ['gore', 'cross'], rockRam: ['gore', 'stomp'], wildGoat: ['gore', 'stomp'], diomedesMare: ['gore', 'stomp'], muleKicker: ['stomp', 'quakering'], marathonBull: ['gore', 'stomp'], khalkotauros: ['gore', 'meteors'], minotaurKin: ['gore', 'quakering'], goldenRam: ['gore', 'stomp'], ceryneianHind: ['gore', 'echo'], centaurBrute: ['gore', 'cross'], hippocamp: ['tide', 'gore'],
  serpent: ['coil', 'vortex'], asp: ['puddles', 'coil'], cinderViper: ['puddles', 'sun'], boneAsp: ['coil', 'chain'], plainsAdder: ['coil', 'vortex'], seaKrait: ['coil', 'vortex'], sandEel: ['tunnel', 'teeth'], glowLeech: ['coil', 'vortex'], giantLeech: ['coil', 'vortex'], hydraling: ['puddles', 'coil'], lernaSnake: ['puddles', 'coil'], pythonling: ['coil', 'puddles'], amphisbaena: ['coil', 'puddles'], ladonWhelp: ['coil', 'puddles'], lamia: ['coil', 'glare'], basilisk: ['glare', 'coil'], scolopendra: ['coil', 'sting'], urchinRoller: ['coil', 'gore'],
  scorpion: ['sting', 'bloom'], sunSpider: ['sting', 'bloom'], aristaeusWasp: ['sting', 'bloom'], bloodTick: ['sting', 'bloom'], trapdoorSpider: ['bloom', 'prison'], stingRay: ['sting', 'vortex'], scarab: ['gore', 'sting'], arachne: ['bloom', 'prison'], spiderling: ['bloom', 'prison'], myrmex: ['sting', 'bloom'], gadfly: ['sting', 'swoop'],
  tragicMask: ['glare', 'dial'], sandSeer: ['riddle', 'dial'], sphinx: ['riddle', 'glare'], reaper: ['mirror', 'dial'], mourner: ['soulbolt', 'chain'], frostShade: ['meteors', 'chain'], marshLight: ['thunder', 'chain'], lampad: ['soulbolt', 'chain'], shade: ['glare', 'soulbolt'], fetteredShade: ['glare', 'chain'], smokeShade: ['glare', 'sun'], lostsoul: ['glare', 'chain'], keres: ['mirror', 'chain'], vrykolakas: ['mirror', 'soulbolt'], empusa: ['mirror', 'soulbolt'], heroWraith: ['cleave', 'mirror'], gorgonite: ['glare', 'prison'], telchine: ['soulbolt', 'chain'], boneArcher: ['soulbolt', 'fan'],
  cyclops: ['stomp', 'sun'], obsidianBrute: ['stomp', 'meteors'], lavaSpawn: ['puddles', 'sun'], ashSmith: ['cleave', 'sun'], bronzeAutomaton: ['cross', 'dial'], screeGolem: ['teeth', 'quakering'], crystalGolem: ['teeth', 'quakering'], coralWarden: ['teeth', 'tide'], amphoraGolem: ['stomp', 'quakering'], hollowHoplite: ['cleave', 'cross'], kourai: ['soulbolt', 'dial'], tripod: ['soulbolt', 'dial'], laistrygon: ['stomp', 'meteors'], gegenes: ['stomp', 'meteors'], stoneborn: ['stomp', 'meteors'], typhonling: ['vortex', 'meteors'], salamander: ['puddles', 'sun'], enceladusBrood: ['stomp', 'meteors'],
  centaur: ['fan', 'soulbolt'], harpy: ['fan', 'swoop'], templeGoose: ['echo', 'fan'], plunderGull: ['swoop', 'fan'], boneVulture: ['swoop', 'fan'], boneBreaker: ['swoop', 'meteors'], cinderHawk: ['swoop', 'sun'], warRooster: ['echo', 'fan'], spearHeron: ['rake', 'echo'], gryphon: ['swoop', 'fan'], stymphalian: ['fan', 'swoop'], corax: ['fan', 'swoop'], strix: ['swoop', 'echo'], nykteris: ['swoop', 'echo'], aethon: ['swoop', 'sun'], boread: ['meteors', 'prison'], khione: ['meteors', 'prison'],
  brambleLash: ['teeth', 'prison'], marshSnapper: ['bloom', 'prison'], thornPillar: ['teeth', 'prison'], asphodelCreeper: ['bloom', 'prison'], toadstool: ['bloom', 'vortex'], hamadryad: ['bloom', 'prison'], dryad: ['bloom', 'prison'], lotusBloom: ['bloom', 'prison'],
  medusaJelly: ['echo', 'vortex'], reefSquid: ['hook', 'vortex'], lanternAngler: ['hook', 'chain'], puffer: ['echo', 'vortex'], siren: ['echo', 'vortex'], triton: ['tide', 'hook'], scyllaPup: ['hook', 'vortex'], cetusWhelp: ['tide', 'vortex'], polypus: ['hook', 'vortex'], seaNettle: ['echo', 'vortex'], letoFrog: ['hook', 'puddles'],
  satyr: ['crescent', 'echo'], maenad: ['cleave', 'echo'], kouretes: ['cleave', 'echo'], skeleton: ['cleave', 'cross'], stoneSoldier: ['cleave', 'cross'], roadBandit: ['cleave', 'cross'], deserter: ['cleave', 'cross'], wrecker: ['hook', 'chain'], jackalRaider: ['rake', 'cross'], banditSlinger: ['fan', 'cross'], blemmyes: ['cleave', 'stomp'], kallikantzaros: ['rake', 'mirror'], tombRobber: ['mirror', 'cross'],
  crab: ['bite', 'quakering'], shellHermit: ['bite', 'quakering'], fiddlerBrute: ['cleave', 'quakering'], snapTurtle: ['bite', 'quakering'], spinyLobster: ['rake', 'quakering'], mantisShrimp: ['punch', 'lunge'], caveIsopod: ['quakering', 'teeth'], karkinos: ['bite', 'quakering'], marshCroc: ['bite', 'tide'], desertMonitor: ['bite', 'coil'],
  fieldMole: ['tunnel', 'quakering'], badger: ['rake', 'teeth'], sandMaw: ['tunnel', 'vortex'], marmot: ['rake', 'teeth'],
  eurynomos: ['rake', 'chain'], thirster: ['rake', 'lunge'], erinys: ['fan', 'chain'], dustWraith: ['vortex', 'thunder'], miasma: ['puddles', 'vortex'], pitchOoze: ['vortex', 'bloom'], bogMound: ['bloom', 'quakering'],
};
const BY_PLAN = {
  beast: ['rake', 'lunge'], bird: ['fan', 'swoop'], sky: ['fan', 'swoop'], bug: ['sting', 'bloom'], crawler: ['sting', 'bloom'], folk: ['cleave', 'cross'], crust: ['bite', 'quakering'],
  fish: ['hook', 'echo'], sea: ['hook', 'tide'], worm: ['coil', 'puddles'], golem: ['stomp', 'teeth'], construct: ['stomp', 'dial'], wraith: ['glare', 'mirror'], spirit: ['glare', 'mirror'],
  blob: ['puddles', 'vortex'], plant: ['teeth', 'prison'], saurian: ['bite', 'coil'], undead: ['cleave', 'chain'], myth: ['crescent', 'thunder'], giant: ['stomp', 'meteors'],
};
// the self-buffs (level 40 and over), by family: what it does, how long, how often, its colour and its word
export const BUFFS = {
  enrage: { kind: 'buff', buff: 'enrage', min: 0, max: 9, cd: 24, cd0: 4, wind: .8, rec: .3, dur: 7, dmg: 1.15, spd: .15, color: '#ff5a2a', colors: ['#ff5a2a', '#ffb04a'], word: L('זעם', 'ENRAGED'), anim: 'howl', snd: 'boss_roar' },
  stoneskin: { kind: 'buff', buff: 'stoneskin', min: 0, max: 9, cd: 24, cd0: 4, wind: .8, rec: .3, dur: 6, k: .65, color: '#b0a890', colors: ['#c8c0a8', '#8a8270'], word: L('עור אבן', 'STONESKIN'), anim: 'slam', snd: 'rumble' },
  regen: { kind: 'buff', buff: 'regen', min: 0, max: 12, cd: 22, cd0: 5, wind: .8, rec: .3, dur: 6, heal: .016, color: '#8fe05a', colors: ['#8fe05a', '#e8ffd0'], word: L('התחדשות', 'REGEN'), anim: 'rally', snd: 'skill_heal' },
  haste: { kind: 'buff', buff: 'haste', min: 0, max: 14, cd: 22, cd0: 4, wind: .7, rec: .2, dur: 6, spd: .3, color: '#9fe8ff', colors: ['#9fe8ff', '#ffffff'], word: L('מהירות', 'HASTE'), anim: 'roar', snd: 'dash_zip' },
};
export const BUFF_ABIL = Object.fromEntries(Object.entries(BUFFS).map(([k, v]) => ['b_' + k, v]));
const BUFF_OF = { beast: 'enrage', myth: 'enrage', golem: 'stoneskin', construct: 'stoneskin', crust: 'stoneskin', plant: 'regen', blob: 'regen', wraith: 'regen', spirit: 'regen', bird: 'haste', sky: 'haste' };
export const BUFF_LV = 40, PLAIN_LV = 10;
export function buffOf(id, M) { const plan = M?.plan || M?.cls; return BUFF_OF[plan] || null; }
// the patterns a kind's monster carries (ids of PATTERNS). M: its META (monsterdb.js), T: its ETYPES row, o: { fancy }
export function patternsOf(id, M, T, o = {}) {
  const base = M?.base || id, plan = M?.plan || M?.cls || T?.kind;
  let L2 = BY_ID[base] || BY_ID[id] || BY_PLAN[plan] || (M?.combatRole === 'charger' ? ['gore', 'stomp'] : M?.combatRole === 'pounce' ? ['crescent', 'lunge'] : ['rake', 'cleave']);
  if (!BY_ID[base] && !BY_ID[id] && M?.combatRole === 'charger') L2 = ['gore', 'stomp']; // (a charging beast of a plan with no charge of its own)
  else if (!BY_ID[base] && !BY_ID[id] && M?.combatRole === 'pounce' && plan === 'beast') L2 = ['crescent', 'lunge'];
  const fancy = o.fancy ?? true, out = o.only === 'fancy' ? [L2[1] || L2[0]] : [L2[0]];
  if (fancy && L2[1] && o.only !== 'fancy') out.push(L2[1]);
  // a rooted or a flying body never charges, slithers or dashes along the ground; only a flier swoops
  return out.map((p) => ((T?.turret || T?.flying || (T?.speed ?? 1) < .2) && PATTERNS[p]?.moves ? (T?.flying ? 'fan' : 'teeth') : p === 'swoop' && !T?.flying ? 'fan' : p)).filter((p, i, a) => a.indexOf(p) === i);
}
// fancy: an elite, a leader, a large or huge body, or one of level 30 and over
export const fancyOf = (e, M) => !!(e.elite || e.leader || M?.elite || M?.sizeClass === 'large' || M?.sizeClass === 'huge' || (e.level || 1) >= 30);
// has the kind a move of its own already (its plain blow aside)?
export const hasSpecial = (T) => !!(T && (T.feat || T.mab?.length || T.leap || T.ranged || T.heavy || T.stone || T.heal));
// the moves (ABIL ids) a new monster gets on top of its own: none at level 10 and under (Roy 20.11)
export function extraMoves(e, M, T) {
  if (!M || (e.level || 1) <= PLAIN_LV || T.boss || T.bossScale || T.mimic || e.story) return [];
  const special = hasSpecial(T), fancy = fancyOf(e, M), out = [];
  if (special) for (const p of patternsOf(e.type, M, T, { fancy })) out.push('p_' + p);
  else if (e.elite || e.leader || M.elite) for (const p of patternsOf(e.type, M, T, { only: 'fancy' })) out.push('p_' + p);
  const b = (e.level || 1) >= BUFF_LV ? buffOf(e.type, M) : null; if (b) out.push('b_' + b);
  return out;
}

// ------------------------------------------------------------------ runtime (from species/abilities.js start / step / end)
const pad = (p) => (p?.radius || .4) * .5;
const PR = [0, 0, 0, 0], QR = [0, 0, 0, 0];
// is she inside decal T (its own shape, at its own place)? Q2 (steps: the index to test) through q2
function inT(T, p, q2 = -1) {
  if (!T || !p) return false;
  const dx = p.pos.x - T.x, dz = p.pos.z - T.z, c = Math.cos(T.a), s = Math.sin(T.a);
  for (let i = 0; i < 4; i++) { PR[i] = T.P[i]; QR[i] = T.Q[i]; } QR[2] = q2;
  return shapeSd(T.s, PR, QR, dx * c - dz * s, dx * s + dz * c) < pad(p);
}
function hurt(e, mul, x, z, o) {
  const p = e.g.player; if (!p || p.dead) return false;
  const r = p.damage(e.dmg * mul, new THREE.Vector3(x, 0, z), { heavy: !!o?.heavy, ground: true });
  if (r === true) { e.onHitV(p); if (o?.slow) p.slowBy?.(o.slow[0], o.slow[1], '#ff6a50'); }
  return r === true;
}
const dust = (g, x, z, n, colors) => g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .3, z), n, { colors: colors || ['#8a7b62', '#b0a080', '#5a4a3a'], speed: 4.5, life: .5, gravity: 8, spread: .5 });
const deco = (g, o) => g.proj.deco(o);
// a lingering puddle goes on the clouds' own ticking list (species/abilities.js zone, handed in from there: no import cycle)
let zoneFn = null; export const setZone = (f) => { zoneFn = f; };
// a spot clear for a decal's centre (not a wall, not deep water): else the spot itself, unmoved
const clear = (g, x, z) => !(g.world.realm?.blocked?.(x, z) || g.world.depthAt(x, z) > .6);

export function patStart(e, S, tp) {
  const g = e.g, A = S.A, x = e.pos.x, z = e.pos.z, a = S.a; S.list = []; S.i = 0;
  const add = (o) => { const T = deco(g, o); S.list.push(T); return T; };
  switch (A.pat) {
    case 'rake': S.T = add({ shape: 'multi', x, z, a, P: [3, A.len, A.w, A.gap], Q: [0, 0, 0, 0], pat: 'claws', fill: 'radial', appear: 'trace' }); break;
    case 'gore': S.len = Math.min(A.len, Math.hypot(tp.x - x, tp.z - z) + 4); S.T = add({ shape: 'lane', x, z, a, P: [S.len + e.radius, A.w, 0, 0], pat: 'chevron', fill: 'radial', appear: 'trace' }); break;
    case 'cleave': S.T = add({ shape: 'arc', x, z, a, P: [A.r0, A.r1, A.half, 0], pat: 'hatch', fill: 'sweep', appear: 'sweep' }); break;
    case 'sting': S.T = add({ shape: 'reticle', x: tp.x, z: tp.z, a: 0, P: [A.r, 0, 0, 0], pat: 'reticle', fill: 'edgein', appear: 'pop' }); break;
    case 'stomp': { const R = A.r * Math.max(1, e.baseScale || 1); S.n = Math.max(3, Math.min(10, Math.round((Math.hypot(tp.x - x, tp.z - z) + 2) / A.step))); S.T = add({ shape: 'steps', x, z, a, P: [S.n, A.step, A.gap, 0], Q: [0, R, -1, 0], pat: 'foot', fill: 'seq', appear: 'trace' }); break; }
    case 'crescent': S.T = add({ shape: 'crescent', x, z, a, P: [A.R, A.R * .35, A.R * .82, A.R * .45], pat: 'claws', fill: 'sweep', appear: 'sweep' }); break;
    case 'glare': S.T = add({ shape: 'cone', x, z, a, P: [A.len, A.half, 0, 0], pat: 'eye', fill: 'radial', appear: 'sweep' }); break;
    case 'thunder': {
      for (let i = 0; i < A.n; i++) {
        const an = a + Math.PI + (i - (A.n - 1) / 2) * 2.1, d = i === 0 ? 0 : 1.9, sx = tp.x + (i === 0 ? 0 : Math.sin(an + i) * d), sz = tp.z + (i === 0 ? 0 : Math.cos(an + i) * d);
        add({ shape: 'circle', x: clear(g, sx, sz) ? sx : tp.x, z: clear(g, sx, sz) ? sz : tp.z, a: 0, P: [A.r, 0, 0, 0], pat: 'bolt', fill: 'edgein', appear: 'pop' });
      }
      break;
    }
    case 'coil': S.len = Math.min(12, Math.hypot(tp.x - x, tp.z - z) + 2.5); S.T = add({ shape: 'wave', x, z, a, P: [S.len, A.w, A.amp, A.wl], pat: 'chevron', fill: 'radial', appear: 'trace' }); break;
    case 'teeth': S.T = add({ shape: 'lane', x, z, a, P: [A.len, A.w, 0, 0], pat: 'teeth', fill: 'radial', appear: 'trace' }); break;
    case 'vortex': S.cx = tp.x; S.cz = tp.z; S.T = add({ shape: 'circle', x: tp.x, z: tp.z, a: 0, P: [A.r, 0, 0, 0], pat: 'spiral', fill: 'edgein', appear: 'grow' }); break;
    case 'echo': for (let i = 0; i < A.rings; i++) { const r0 = A.r0 + i * A.gap; add({ shape: 'ring', x, z, a: 0, P: [r0, r0 + A.band, 0, 0], pat: 'waves', fill: 'radial', appear: 'grow' }); } break;
    case 'bloom': {
      for (let i = 0; i < A.n; i++) {
        const an = Math.random() * Math.PI * 2, d = i === 0 ? 0 : A.spread * (.45 + Math.random() * .55), sx = tp.x + Math.sin(an) * d, sz = tp.z + Math.cos(an) * d;
        if (i && !clear(g, sx, sz)) continue;
        add({ shape: 'circle', x: sx, z: sz, a: an, P: [A.r, 0, 0, 0], pat: 'petals', fill: 'radial', appear: 'pop' });
      }
      break;
    }
    case 'lunge': S.len = Math.min(12, Math.hypot(tp.x - x, tp.z - z) + 3); S.T = add({ shape: 'multi', x, z, a, P: [3, S.len, A.w, A.gap], Q: [0, 0, 0, 0], pat: 'chevron', fill: 'radial', appear: 'trace' }); break;
    case 'fan': S.T = add({ shape: 'multi', x, z, a, P: [A.n, A.len, A.w, 0], Q: [A.spread, 0, 0, 1], pat: 'feathers', fill: 'radial', appear: 'trace' }); break;
    case 'sun': S.T = add({ shape: 'circle', x: tp.x, z: tp.z, a: 0, P: [A.r, 0, 0, 0], pat: 'rays', fill: 'edgein', appear: 'grow' }); break;
    case 'prison': S.cx = tp.x; S.cz = tp.z; S.T = add({ shape: 'poly', x: tp.x, z: tp.z, a: Math.random() * Math.PI, P: [6, A.R, A.th, 0], pat: 'thorns', fill: 'radial', appear: 'trace' }); break;
    case 'dial': S.dir = Math.random() < .5 ? 1 : -1; S.T = add({ shape: 'dial', x, z, a: 0, P: [A.R, A.hand, S.dir, a], Q: [0, 0, 0, 0], pat: 'ticks', fill: 'sweep', appear: 'sweep' }); break;
    case 'cross': S.T = add({ shape: 'cross', x: tp.x, z: tp.z, a: a + Math.PI / 4 * (Math.random() < .5 ? 1 : 0), P: [A.arm, A.w, 0, 0], pat: 'runes', fill: 'radial', appear: 'trace' }); break;
    case 'chain': {
      let px = tp.x, pz = tp.z, an = Math.random() * Math.PI * 2; const pts = [];
      for (let i = 0; i < A.n; i++) { pts.push([px, pz]); an += (Math.random() < .5 ? 1 : -1) * (.7 + Math.random() * .9); const nx = px + Math.sin(an) * A.link, nz = pz + Math.cos(an) * A.link; if (clear(g, nx, nz)) { px = nx; pz = nz; } }
      S.pts = pts;
      for (let i = 0; i < pts.length; i++) add({ shape: 'circle', x: pts[i][0], z: pts[i][1], a: 0, P: [A.r, 0, 0, 0], pat: 'runes', fill: 'radial', appear: 'pop' });
      for (let i = 1; i < pts.length; i++) { const [x0, z0] = pts[i - 1], [x1, z1] = pts[i]; S.list.push(deco(g, { shape: 'lane', x: x0, z: z0, a: Math.atan2(x1 - x0, z1 - z0), P: [Math.hypot(x1 - x0, z1 - z0), .45, 0, 0], pat: 'chain', fill: 'rise', appear: 'trace', alpha: .75 })); }
      break;
    }
    case 'quakering': S.T = add({ shape: 'ring', x, z, a: 0, P: [A.r0, A.r1, 0, 0], pat: 'cracks', fill: 'edgein', appear: 'grow' }); break;
    // the second and third sheets
    case 'soulbolt': { // a beam from it to her that follows her the whole wind-up, and a sight on her that locks: it cannot be dodged, only seen
      const d = Math.hypot(tp.x - x, tp.z - z);
      S.T = add({ shape: 'lane', x, z, a, P: [d, A.w, 0, 0], pat: 'bolt', fill: 'radial', appear: 'trace', alpha: .8 });
      S.T2 = add({ shape: 'reticle', x: tp.x, z: tp.z, a: 0, P: [.95, 0, 0, 0], pat: 'reticle', fill: 'edgein', appear: 'pop' });
      break;
    }
    case 'meteors': case 'puddles': { // stones fall (spit lands) in turn: around her, or in a line from its mouth through her
      for (let i = 0; i < A.n; i++) {
        let sx, sz;
        if (A.pat === 'meteors') { const an = Math.random() * Math.PI * 2, d = i === 0 ? 0 : A.scatter * (1 + Math.random() * .9); sx = tp.x + Math.sin(an) * d; sz = tp.z + Math.cos(an) * d; }
        else { const d = Math.max(1.5, Math.hypot(tp.x - x, tp.z - z) + (i - (A.n - 1) / 2) * A.r * 1.7); sx = x + Math.sin(a) * d; sz = z + Math.cos(a) * d; }
        if (i && !clear(g, sx, sz)) continue;
        add({ shape: 'circle', x: sx, z: sz, a: Math.random() * 6.28, P: [A.r, 0, 0, 0], pat: A.pat === 'meteors' ? 'cracks' : 'petals', fill: 'edgein', appear: 'pop' });
      }
      break;
    }
    case 'tide': S.T = add({ shape: 'lane', x, z, a, P: [A.len, A.w, 0, 0], pat: 'waves', fill: 'radial', appear: 'trace' }); break;
    case 'hook': S.T = add({ shape: 'lane', x, z, a, P: [A.len, A.w, 0, 0], pat: 'chain', fill: 'radial', appear: 'trace' }); break;
    case 'punch': S.T = add({ shape: 'lane', x, z, a, P: [A.len, A.w, 0, 0], pat: 'chevron', fill: 'radial', appear: 'trace' }); break;
    case 'bite': S.T = add({ shape: 'cone', x, z, a, P: [A.len, A.half, 0, 0], pat: 'teeth', fill: 'radial', appear: 'sweep' }); break;
    case 'mirror': S.len = Math.min(12, Math.hypot(tp.x - x, tp.z - z) + 3); S.T = add({ shape: 'multi', x, z, a, P: [3, S.len, A.w, 0], Q: [A.spread, 0, 0, 0], pat: 'blades', fill: 'radial', appear: 'trace' }); break;
    case 'riddle': { // the sphinx's floor: seven triangles round her; one set burns, then the other (step onto what just burned)
      const rot = Math.random() * Math.PI * 2, R = A.tile * .62; S.cx = tp.x; S.cz = tp.z; S.B = [];
      for (let i = 0; i < 7; i++) {
        const an = rot + (i - 1) * Math.PI / 3, d = i === 0 ? 0 : A.tile, sx = tp.x + Math.sin(an) * d, sz = tp.z + Math.cos(an) * d;
        const o = { shape: 'poly', x: sx, z: sz, a: an + (i % 2 ? Math.PI : 0), P: [3, R, 0, 1], pat: 'runes', fill: 'edgein', appear: 'pop' };
        if (i % 2 === 0) add(o); else S.B.push(o); // (the even ones and the middle first; the odd ones are drawn when the first set strikes)
      }
      break;
    }
    case 'tunnel': case 'swoop': // a sand-eel's dashed run under the ground to where it bursts up; a vulture's dive mark that hunts her, then holds
      S.T = add({ shape: 'circle', x: tp.x, z: tp.z, a: 0, P: [A.r, 0, 0, 0], pat: A.pat === 'tunnel' ? 'cracks' : 'feathers', fill: 'edgein', appear: 'grow' });
      if (A.pat === 'tunnel') S.T2 = add({ shape: 'lane', x, z, a, P: [Math.max(.5, Math.hypot(tp.x - x, tp.z - z) - A.r), A.w, 0, 1], pat: 'ticks', fill: 'radial', appear: 'trace', alpha: .7 });
      break;
  }
}
export function patEnd(S, e) {
  if (S.list) for (const T of S.list) T.kill(); S.list = null;
  if (e && S.under) { S.under = false; e.hidden = false; e.rig.root.visible = true; e.hop = 0; } // (the eel cut short under the ground comes up where it is)
}
// all decals of the move: their wind-up k, and where the ones that ride with the monster are
function windAll(S, k) { for (const T of S.list) T.set(k); }

// one step of the move (Enemy.update -> abilities.step while e.state === 'mab'); returns true when it is over
export function patStep(e, S, dt, tp) {
  const g = e.g, p = g.player, A = S.A, anim = e.anim;
  if (S.ph === 'wind') {
    const aimFor = A.wind * (A.pat === 'sting' ? 1 : .45), k = Math.min(1, S.t / A.wind);
    anim.windup = Math.max(0, A.wind - S.t);
    // aiming: the shapes laid from its body turn with it while it still aims; the ones on her (a sight) follow her
    if (S.t < aimFor) {
      if (A.pat === 'sting') { S.T.move(p.pos.x, p.pos.z, 0); }
      else if (A.pat === 'tunnel' || A.pat === 'swoop') { S.T.move(p.pos.x, p.pos.z, 0); if (S.T2) { const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z); S.a = angTo(e.pos, p.pos); S.T2.move(e.pos.x, e.pos.z, S.a); S.T2.param(0, Math.max(.5, d - A.r)); } }
      else if (S.T && (A.pat === 'punch' || A.pat === 'bite' || A.pat === 'tide' || A.pat === 'hook' || A.pat === 'mirror' || A.pat === 'rake' || A.pat === 'gore' || A.pat === 'cleave' || A.pat === 'stomp' || A.pat === 'crescent' || A.pat === 'glare' || A.pat === 'coil' || A.pat === 'teeth' || A.pat === 'lunge' || A.pat === 'fan')) {
        S.a = lerpAng(S.a, angTo(e.pos, tp), 1 - Math.pow(.03, dt)); S.T.move(e.pos.x, e.pos.z, S.a);
      }
    }
    if (A.pat === 'soulbolt' && p) { // the beam stays on her all the way (it is the one she cannot step out of): the sight locks late
      const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z); S.a = angTo(e.pos, p.pos); S.T.move(e.pos.x, e.pos.z, S.a); S.T.param(0, d); S.T2.move(p.pos.x, p.pos.z, 0);
      if (S.t >= A.wind - A.lock && !S.locked) { S.locked = true; S.T2.param(4, 1); sfx('magic', null, { vol: .35 }); }
    }
    if (A.pat === 'tunnel' && S.t > A.wind * .5) { const k = Math.min(1, (S.t - A.wind * .5) / (A.wind * .5)); e.hop = -(e.T.height || 1.5) * k; anim.sink = k; if (Math.random() < dt * 20) dust(g, e.pos.x, e.pos.z, 2); }
    if (A.pat === 'swoop' && Math.random() < dt * 10) g.fx.spawn(tmp.set(e.pos.x, e.pos.y + 1, e.pos.z), 1, { colors: ['#3a3030', '#8a7a6a'], speed: 1.5, life: .4, gravity: 2, size: .14 });
    if (A.pat !== 'dial') e.facing = lerpAng(e.facing, A.pat === 'soulbolt' || A.pat === 'meteors' || A.pat === 'riddle' || A.pat === 'swoop' || A.pat === 'tunnel' || A.pat === 'sting' || A.pat === 'thunder' || A.pat === 'bloom' || A.pat === 'sun' || A.pat === 'prison' || A.pat === 'cross' || A.pat === 'chain' || A.pat === 'vortex' ? angTo(e.pos, S.T ? S.T : tp) : S.a, 1 - Math.pow(.001, dt));
    if (A.pat === 'sting') { if (S.t >= aimFor && !S.locked) { S.locked = true; S.T.param(4, 1); sfx('magic', null, { vol: .35 }); } S.T.set(Math.min(1, S.t / (A.wind + A.lock))); if (S.t < A.wind + A.lock) return false; }
    else if (A.pat === 'meteors' || A.pat === 'puddles') { for (let i = 0; i < S.list.length; i++) S.list[i].set(Math.min(1, S.t / (A.wind + i * A.every))); } // (each fills to the moment it lands)
    else if (A.pat === 'thunder' || A.pat === 'bloom' || A.pat === 'chain') { for (let i = 0; i < S.list.length; i++) S.list[i].set(Math.min(1, Math.max(0, (S.t - i * .08) / A.wind))); } // (one after another, as they popped up)
    else windAll(S, k);
    if (A.pat === 'vortex' && S.t > A.wind * .3 && inT(S.T, p)) { // the whirl drags her feet toward its eye (her own page only; a stand-in has no feet to drag)
      if (!p.remote) { const b = Math.atan2(S.cx - p.pos.x, S.cz - p.pos.z); p.knock?.set(Math.sin(b) * 2.2, 0, Math.cos(b) * 2.2); }
    }
    if (Math.random() < dt * 8 && (A.pat === 'gore' || A.pat === 'stomp')) dust(g, e.pos.x - Math.sin(e.facing) * .6, e.pos.z - Math.cos(e.facing) * .6, 2);
    if (S.t < A.wind) return false;
    S.ph = 'go'; S.t = 0; S.run = 0; S.hitDone = false; e.facing = A.pat === 'dial' ? e.facing : S.a;
    if (A.snd) sfx(A.snd, 'swing', { vol: .6 });
    return goStart(e, S);
  }
  if (S.ph === 'go') return goStep(e, S, dt);
  anim.attackT = Math.min(1, .45 + S.t / Math.max(.01, A.rec) * .55);
  return S.t >= A.rec;
}
// the blow comes: the strike of the shapes that land at once
function goStart(e, S) {
  const g = e.g, p = g.player, A = S.A, T = S.T;
  switch (A.pat) {
    case 'rake': case 'cleave': case 'crescent': case 'glare': case 'cross': case 'sun': case 'quakering': case 'bite': {
      if (inT(T, p)) hurt(e, A.mul, e.pos.x, e.pos.z, { heavy: A.pat !== 'rake' && A.pat !== 'glare', slow: A.slow });
      T.strike(); S.ph = 'rec';
      if (A.pat === 'sun' || A.pat === 'quakering' || A.pat === 'cross') { g.shake(.25); const n = A.pat === 'cross' ? 0 : 12; for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2, r = A.pat === 'sun' ? A.r * .7 : (A.r0 + A.r1) / 2; dust(g, T.x + Math.sin(an) * r, T.z + Math.cos(an) * r, 2, A.pat === 'sun' ? ['#ff8a2a', '#ffd04a', '#ff5a2a'] : null); } }
      return false;
    }
    case 'sting': if (inT(T, p)) hurt(e, A.mul, T.x, T.z, { heavy: true }); T.strike(); g.fx.spawn(tmp.set(T.x, g.world.ground(T.x, T.z) + .4, T.z), 8, { colors: ['#ff5a3a', '#ffd0c0'], speed: 3, life: .35, gravity: 6 }); S.ph = 'rec'; return false;
    case 'vortex': if (inT(T, p)) { if (hurt(e, A.mul, T.x, T.z, {})) { const b = Math.atan2(T.x - p.pos.x, T.z - p.pos.z), d = Math.hypot(T.x - p.pos.x, T.z - p.pos.z); p.knock?.set(Math.sin(b) * d * 3, 0, Math.cos(b) * d * 3); } } T.strike();
      S.T2 = deco(g, { shape: 'circle', x: T.x, z: T.z, a: 0, P: [A.r2, 0, 0, 0], pat: 'spiral', fill: 'edgein', appear: 'pop' }); S.list.push(S.T2); return false;
    case 'fan': {
      const kind = A.shot, h = e.flying ? .5 : (e.T.height || 1.8) * .6, from = new THREE.Vector3(e.pos.x + Math.sin(S.a) * .6, e.pos.y + h, e.pos.z + Math.cos(S.a) * .6), to = { x: e.pos.x + Math.sin(S.a) * 20, z: e.pos.z + Math.cos(S.a) * 20 };
      for (let i = 0; i < A.n; i++) g.proj.fire(kind, from, to, e.dmg * A.mul, { spread: (i - (A.n - 1) / 2) * A.spread, src: e.pos.clone(), reach: A.len });
      T.strike(); S.ph = 'rec'; return false;
    }
    case 'dial': T.param(5, 1); return false;
    case 'prison': if (inT(T, p)) hurt(e, A.mul, T.x, T.z, { heavy: true }); T.strike(); S.T2 = deco(g, { shape: 'poly', x: T.x, z: T.z, a: T.a, P: [6, A.R - A.th * .5, 0, 1], pat: 'thorns', fill: 'edgein', appear: 'fade' }); S.list.push(S.T2); g.shake(.12); return false;
    case 'soulbolt': S.T2.param(4, 1); S.ph = 'go'; return false; // (the bolt runs down the beam: goStep)
    case 'hook': { // the hook flies down its lane: caught, she is hauled to its mouth
      if (inT(T, p) && hurt(e, A.mul, e.pos.x, e.pos.z, {})) { const b = angTo(p.pos, e.pos), k = Math.min(10, Math.max(0, Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) - e.radius - .8) * 2.2); p.knock?.set(Math.sin(b) * k, 0, Math.cos(b) * k); }
      for (let i = 0; i < 9; i++) { const u = i / 8; g.fx.spawn(tmp.set(e.pos.x + Math.sin(S.a) * A.len * u, e.pos.y + 1 - .5 * u, e.pos.z + Math.cos(S.a) * A.len * u), 1, { colors: ['#8a7a6a', '#d8d0c0'], speed: .4, life: .3, gravity: 0, size: .13 }); }
      T.strike(); S.ph = 'rec'; return false;
    }
    case 'punch': { // the mantis shrimp's blow: it shoots forward a step and the whole lane is struck at once
      if (inT(T, p)) hurt(e, A.mul, e.pos.x, e.pos.z, { heavy: true });
      const st = Math.min(A.step, Math.max(0, Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) - e.radius - .6)); if (st > 0) e.moveBy(Math.sin(S.a) * st, Math.cos(S.a) * st);
      g.fx.spawn(tmp.set(e.pos.x + Math.sin(S.a) * 1.2, e.pos.y + .8, e.pos.z + Math.cos(S.a) * 1.2), 8, { colors: ['#ffffff', '#ff8a6a'], speed: 4, life: .25, gravity: 0 });
      T.strike(); g.shake(.1); S.ph = 'rec'; return false;
    }
    case 'riddle': { // the first set burns; the second is drawn now and burns after A.act
      for (const D of S.list) { if (!S.hitDone && inT(D, p)) { S.hitDone = true; hurt(e, A.mul, D.x, D.z, { heavy: true }); } D.strike(); }
      S.L2 = S.B.map((o) => { const D = deco(g, o); S.list.push(D); return D; }); S.B = []; g.shake(.1);
      return false;
    }
    case 'tunnel': S.under = true; e.hidden = true; e.rig.root.visible = false; e.bar.visible = false; S.T2.strike(); sfx('rumble', null, { vol: .5 }); return false;
    default: return false; // (the moves that play out over time: goStep)
  }
}
function goStep(e, S, dt) {
  const g = e.g, p = g.player, A = S.A, T = S.T, anim = e.anim; anim.attackT = .4;
  switch (A.pat) {
    case 'gore': case 'coil': case 'lunge': case 'mirror': { // it runs its lane (the snake its S, the phantom lunge its middle lane with two shades beside it)
      anim.moving = true; anim.speed = 2.4;
      const sp = A.speed * Math.max(.4, 1 - Math.max(0, e.slow)) * dt, run0 = S.run; S.run += sp;
      let dx = Math.sin(S.a) * sp, dz = Math.cos(S.a) * sp;
      if (A.pat === 'coil') { // along the S: its across offset now and a step on
        const w = Math.PI * 2 / A.wl, tp0 = Math.min(1, run0 / 2), tp1 = Math.min(1, S.run / 2), o0 = A.amp * Math.sin(w * run0) * tp0, o1 = A.amp * Math.sin(w * S.run) * tp1, c = Math.cos(S.a), s = Math.sin(S.a);
        dx += (o1 - o0) * c; dz += -(o1 - o0) * s;
      }
      const ok = e.moveBy(dx, dz); e.facing = Math.atan2(dx, dz);
      const len = S.len || A.len, two = A.pat === 'lunge' || A.pat === 'mirror';
      if (A.pat === 'mirror' && !S.flash) for (const sg of [-1, 1]) { const an = S.a + sg * A.spread, r = Math.min(len, S.run); g.fx.spawn(tmp.set(T.x + Math.sin(an) * r, e.pos.y + .8, T.z + Math.cos(an) * r), 2, { colors: ['#ff6a50', '#2a2440', '#ffd0c0'], speed: .6, life: .35, gravity: 0, size: .3, spread: .4 }); } // (its two afterimages dash the side lanes)
      if (!S.hitDone && (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < e.radius + .8 || (two && S.run > len * .5 && inT(T, p)))) { S.hitDone = true; hurt(e, A.mul, e.pos.x, e.pos.z, { heavy: true }); }
      if (two && S.run > len * .5 && !S.flash) { S.flash = true; T.strike(); } // (the two phantoms strike as it passes half way)
      if (S.run >= len || !ok) { if (T.alive) T.strike(); S.ph = 'rec'; S.t = 0; if (!ok) { g.shake(.12); e.stunT = Math.max(e.stunT || 0, .5); } }
      return false;
    }
    case 'stomp': { // the steps land one after another
      while (S.i < S.n && S.t >= S.i * A.every) {
        const i = S.i++; T.param(4 + 2, i); // (its index: the hit test of that one step)
        const sx = (i % 2 ? 1 : -1) * A.gap, sz = (i + .5) * A.step, c = Math.cos(T.a), s = Math.sin(T.a), wx = T.x + sx * c + sz * s, wz = T.z - sx * s + sz * c;
        if (!S.hitDone && inT(T, p, i)) { S.hitDone = true; hurt(e, A.mul, wx, wz, { heavy: true }); }
        dust(g, wx, wz, 3); g.shake(.05); sfx('quake_slam', 'rumble', { vol: .25 });
      }
      if (S.i >= S.n && S.t >= S.n * A.every) { T.param(6, -1); T.strike(); S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'teeth': { // spikes erupt from its feet down the lane, the front running out over A.run s
      const front = Math.min(1, S.t / A.run) * A.len, c = Math.cos(T.a), s = Math.sin(T.a), dx = p.pos.x - T.x, dz = p.pos.z - T.z, along = dx * s + dz * c;
      if (!S.hitDone && along <= front && inT(T, p)) { S.hitDone = true; hurt(e, A.mul, e.pos.x, e.pos.z, { heavy: true }); }
      if (front > (S.i || 0)) { S.i = (S.i || 0) + 1.2; dust(g, T.x + s * front, T.z + c * front, 4); }
      if (S.t >= A.run) { T.strike(); g.shake(.2); S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'soulbolt': { // the bolt runs down the beam in .2 s and lands, wherever she went (within its reach: past it the beam snaps)
      const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z), u = Math.min(1, S.t / .2), an = angTo(e.pos, p.pos);
      T.move(e.pos.x, e.pos.z, an); T.param(0, d); S.T2.move(p.pos.x, p.pos.z, 0);
      g.fx.spawn(tmp.set(e.pos.x + Math.sin(an) * d * u, e.pos.y + 1.1, e.pos.z + Math.cos(an) * d * u), 2, { colors: ['#ffffff', '#ff6a50'], speed: .5, life: .25, gravity: 0, size: .2 });
      if (u >= 1) { if (d < A.max + 3) hurt(e, A.mul, e.pos.x, e.pos.z, {}); T.strike(); S.T2.strike(); g.fx.spawn(tmp.set(p.pos.x, p.pos.y + 1, p.pos.z), 10, { colors: ['#ff5a3a', '#ffffff'], speed: 3, life: .35, gravity: 2 }); S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'meteors': case 'puddles': { // each lands at its own time; a puddle stays and stings
      const n = S.list.length;
      for (let j = S.i; j < n; j++) S.list[j].set(Math.min(1, (A.wind + S.t) / (A.wind + j * A.every)));
      while (S.i < n && S.t >= S.i * A.every) {
        const D = S.list[S.i++], y = g.world.ground(D.x, D.z);
        if (!S.hitDone && inT(D, p)) { S.hitDone = true; hurt(e, A.mul, D.x, D.z, { heavy: A.pat === 'meteors' }); }
        D.strike();
        if (A.pat === 'meteors') { g.fx.spawn(tmp.set(D.x, y + 5, D.z), 5, { colors: ['#3a2a20', '#ff8a2a'], speed: .5, life: .25, gravity: 40 }); dust(g, D.x, D.z, 8, ['#ff8a2a', '#5a4a3a', '#ffd04a']); g.shake(.06); sfx('rock_land', 'quake_slam', { vol: .35 }); }
        else { g.fx.spawn(tmp.set(D.x, y + .3, D.z), 8, { colors: A.zone.colors, speed: 2.5, life: .4, gravity: 6 }); zoneFn?.(g, e, D.x, D.z, A.zone); }
      }
      if (S.i >= n && S.t >= n * A.every) { S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'tide': { // a wave rolls out from it over A.run s: what it reaches it hurts and throws back
      const front = Math.min(1, S.t / A.run) * A.len, c = Math.cos(T.a), s = Math.sin(T.a), along = (p.pos.x - T.x) * s + (p.pos.z - T.z) * c;
      if (!S.hitDone && along <= front && inT(T, p)) { S.hitDone = true; if (hurt(e, A.mul, e.pos.x, e.pos.z, { heavy: true })) p.knock?.set(s * 11, 0, c * 11); }
      if (front > (S.i || 0)) { S.i = (S.i || 0) + 1; for (let k = -2; k <= 2; k++) g.fx.spawn(tmp.set(T.x + s * front + c * k * A.w * .2, g.world.ground(T.x, T.z) + .5, T.z + c * front - s * k * A.w * .2), 2, { colors: ['#e8f8ff', '#7ab8d8', '#ffffff'], speed: 3, life: .45, gravity: 7 }); }
      if (S.t >= A.run) { T.strike(); g.shake(.15); S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'riddle': { const k = Math.min(1, S.t / A.act); for (const D of S.L2) D.set(k); if (k >= 1) { for (const D of S.L2) { if (!S.hitDone && inT(D, p)) { S.hitDone = true; hurt(e, A.mul, D.x, D.z, { heavy: true }); } D.strike(); } g.shake(.1); S.ph = 'rec'; S.t = 0; } return false; }
    case 'tunnel': { // under the ground along the dashes, up through the circle
      const dx = T.x - e.pos.x, dz = T.z - e.pos.z, d = Math.hypot(dx, dz), st = Math.min(d, 22 * dt);
      const ok = d > .05 ? e.moveBy(dx / d * st, dz / d * st) : true;
      if (Math.random() < dt * 25) g.fx.spawn(tmp.set(e.pos.x, g.world.ground(e.pos.x, e.pos.z) + .05, e.pos.z), 2, { colors: ['#c8b080', '#8a7b62'], speed: 1.6, life: .5, gravity: 5, size: .16 });
      if (d < .3 || !ok || S.t > .8) {
        S.under = false; e.hidden = false; e.rig.root.visible = true; e.hop = 0; anim.sink = 0; e.facing = angTo(e.pos, p.pos);
        if (inT(T, p)) hurt(e, A.mul, T.x, T.z, { heavy: true });
        T.strike(); g.fx.spawn(tmp.set(e.pos.x, e.pos.y + .3, e.pos.z), 22, { colors: ['#c8b080', '#8a7b62', '#5a4a3a'], speed: 6, life: .6, gravity: 9, spread: 1 }); g.shake(.25); sfx('rock_land', 'quake_slam', { vol: .7 });
        S.ph = 'rec'; S.t = 0;
      }
      return false;
    }
    case 'swoop': { // down onto the mark in A.dive s
      const dx = T.x - e.pos.x, dz = T.z - e.pos.z, d = Math.hypot(dx, dz), st = Math.min(d, Math.max(d / Math.max(.05, A.dive - S.t + dt), 0) * dt);
      if (d > .05) e.moveBy(dx / d * st, dz / d * st); e.facing = Math.atan2(dx, dz); anim.moving = true;
      if (S.t >= A.dive) { if (inT(T, p)) hurt(e, A.mul, T.x, T.z, { heavy: true }); T.strike(); dust(g, T.x, T.z, 10, ['#8a7a6a', '#3a3030', '#d8d0c0']); g.shake(.12); S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'thunder': case 'bloom': case 'chain': { // the spots go off in turn
      const n = A.pat === 'chain' ? S.pts.length : S.list.length;
      while (S.i < n && S.t >= S.i * A.every) {
        const D = S.list[S.i++];
        if (!S.hitDone && inT(D, p)) { S.hitDone = true; hurt(e, A.mul, D.x, D.z, { heavy: A.pat !== 'bloom', slow: A.slow }); }
        D.strike();
        const y = g.world.ground(D.x, D.z);
        if (A.pat === 'thunder') { g.fx.spawn(tmp.set(D.x, y + 2.5, D.z), 10, { colors: ['#ffffff', '#ff8a6a'], speed: 2, life: .3, gravity: -12, spread: .1 }); sfx('lightning', 'magic', { vol: .4 }); }
        else g.fx.spawn(tmp.set(D.x, y + .3, D.z), 9, { colors: A.pat === 'bloom' ? ['#c84a8a', '#ff8ac8', '#8fe05a'] : ['#ff5a3a', '#ffd0c0'], speed: 3, life: .45, gravity: 4 });
      }
      if (S.i >= n && S.t >= n * A.every) { if (A.pat === 'chain') for (const D of S.list) D.strike(); S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'echo': { // the rings roll out one after another
      while (S.i < S.list.length && S.t >= S.i * A.every) { const D = S.list[S.i++]; if (!S.hitDone && inT(D, p)) { S.hitDone = true; hurt(e, A.mul, e.pos.x, e.pos.z, {}); } D.strike(); }
      if (S.i >= S.list.length) { S.ph = 'rec'; S.t = 0; }
      return false;
    }
    case 'vortex': { const k = Math.min(1, S.t / A.burst); S.T2.set(k); if (k >= 1) { if (inT(S.T2, p)) hurt(e, A.mul2, S.T2.x, S.T2.z, { heavy: true }); S.T2.strike(); g.shake(.15); S.ph = 'rec'; S.t = 0; } return false; }
    case 'prison': { const k = Math.min(1, S.t / A.act); S.T2.set(k); if (k >= 1) { if (inT(S.T2, p)) hurt(e, A.mul, S.T2.x, S.T2.z, { heavy: true }); S.T2.strike(); g.shake(.15); S.ph = 'rec'; S.t = 0; } return false; }
    case 'dial': { // the hand sweeps once round: it strikes whatever it passes
      const k = Math.min(1, S.t / A.act); T.param(4, k);
      if (!S.hitDone) {
        const dx = p.pos.x - T.x, dz = p.pos.z - T.z, r = Math.hypot(dx, dz);
        if (r < A.R + pad(p)) { let rel = ((Math.atan2(dx, dz) - T.P[3]) * T.P[2] / (Math.PI * 2)) % 1; if (rel < 0) rel += 1; const d = k - rel; if (d >= 0 && d < A.hand / (Math.PI * 2) + .02) { S.hitDone = true; hurt(e, A.mul, T.x, T.z, { heavy: true }); } }
      }
      e.facing = T.P[3] + T.P[2] * k * Math.PI * 2; anim.attackT = .5;
      if (k >= 1) { T.strike(); S.ph = 'rec'; S.t = 0; }
      return false;
    }
  }
  S.ph = 'rec'; S.t = 0; return false;
}

// ------------------------------------------------------------------ the self-buffs (ABIL kind 'buff', level 40 and over)
// the wind-up: it gathers itself (its colour rising round it); then the buff is on for A.dur s, its aura drawn by buffAura
export function buffStep(e, S, dt) {
  const g = e.g, A = S.A, anim = e.anim;
  if (S.ph === 'wind') {
    anim.windup = Math.max(0, A.wind - S.t);
    if (Math.random() < dt * 30) { const an = Math.random() * Math.PI * 2, r = (e.radius || .5) + .6; g.fx.spawn(tmp.set(e.pos.x + Math.sin(an) * r, e.pos.y + .2, e.pos.z + Math.cos(an) * r), 1, { colors: A.colors, speed: 1.2, life: .6, gravity: -5, size: .16 }); }
    if (S.t < A.wind) return false;
    S.ph = 'rec'; S.t = 0;
    const until = g.time + A.dur; e.buffEnd = until; anim.buff = A.buff;
    if (A.dmg) { e.buffK = A.dmg; e.buffUntil = until; }
    if (A.spd) { e.slow = Math.min(e.slow, -A.spd); e.slowT = Math.max(e.slowT || 0, A.dur); }
    if (A.k) { e.skinUntil = until; e.skinK = A.k; }
    if (A.heal) e.regenUntil = until;
    g.skillFx?.ring?.(e.pos, { r0: .3, r1: (e.radius || .5) + 1.6, color: A.color, life: .45 });
    return false;
  }
  anim.attackT = .5; return S.t >= A.rec;
}
// every frame while anim.buff is set (Enemy.finish), on every page (the key is synced with its animation): its aura, the word
// over its head as it starts, a regenerating one's healing (where its mind runs: a copy's hit points are its runner's), and
// the end. A copy has no end of its own: its runner stops sending the key; it keeps one of 8 s in case that page goes.
export function buffAura(e, dt) {
  const g = e.g, A = BUFFS[e.anim.buff]; if (!A || e.dead) { e.anim.buff = null; return; }
  if (!(e.buffEnd > g.time) && g.time - (e._bfLast ?? -9) > .3) e.buffEnd = g.time + 8;
  if (g.time - (e._bfLast ?? -9) > .3) g.floatAt?.(e.pos, t(A.word), 'miss', (e.T.height || 2) + .5);
  e._bfLast = g.time;
  if (g.time > e.buffEnd) { e.anim.buff = null; e.buffEnd = 0; return; }
  if (e.hidden) return;
  const h = e.T.height || 1.6, r = (e.radius || .5) + .25;
  if (Math.random() < dt * 26) { const an = Math.random() * Math.PI * 2; g.fx.spawn(tmp.set(e.pos.x + Math.sin(an) * r, e.pos.y + Math.random() * h, e.pos.z + Math.cos(an) * r), 1, { colors: A.colors, speed: .5, life: .6, gravity: A.buff === 'stoneskin' ? 3 : -3, size: .22 }); }
  if (Math.random() < dt * 1.6) g.skillFx?.ring?.(e.pos, { r0: r * .6, r1: r + .7, color: A.color, life: .5 }); // (a slow beat of its colour on the ground)
  if (A.heal && e.regenUntil > g.time && e.hp > 0 && e.hp < e.maxHp) { e._rg = (e._rg || 0) + e.maxHp * A.heal * dt; if (e._rg >= 1) { const n = Math.floor(e._rg); e._rg -= n; e.hp = Math.min(e.maxHp, e.hp + n); } }
}
