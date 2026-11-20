// telegraph (Roy 20.11: "most monsters attack pretty much the same... really vary it so killing monsters is interesting. DO keep that
// they all mark the telegraph in RED, but you can play a bit with the shape and the way they do it + how it's marked on the
// ground"; reference sheet refs/telegraphs/telegraph_ref_20.png, 20 example attacks, each "1. Telegraph -> 2. Attack").
// Twenty-one monster attack patterns, each a red decal of its own shape (js/telegraph.js) laid for its whole wind-up, and a blow
// that lands exactly where the red is (the hit tests are the decal's own shape: telegraph.js shapeSd). They run as monster moves
// of species/abilities.js (ABIL kind 'pat', the Enemy's 'mab' state: cooldown, range, recovery, a leader's move), so online
// they run on the monster's runner like every other move (online/authority.js: its decals go to every page, its blows to the
// player they land on). Which monster gets which: patternsOf below (a basic one for the kind, a fancier one for elites,
// leaders, the large and huge, and from level 30).
// Balance: a pattern is one blow's worth (the hero's hit grace, entities.js HIT_IFRAMES 1.5 s, lets one hit of a pattern
// through), mul 1.0-1.5 of the monster's blow over a move of 1.5-3 s, the time its plain swings would have taken: the damage a
// monster deals a second stays about where it was. Every wind-up is at least .6 s (small) and 1 s or more (the big ones).
//   tier 1 (basic):  rake (three claw lanes), gore (a chevron lane it charges down), cleave (a bronze arc), sting (a sight that
//                    follows, locks, strikes), stomp (a trail of footprints), crescent (a moon-shaped swipe)
//   tier 2:          glare (a cone with an eye: slows), thunder (three bolts round her), coil (an S-path it slithers down),
//                    teeth (spikes erupting down a lane), vortex (a whirl that pulls, then bursts), echo (three rings rolling
//                    out), bloom (flowers at spots that burst), lunge (three lanes: it and two phantoms dash), fan (a feather fan)
//   tier 3 (fancy):  sun (a great closing circle), prison (a thorn hexagon: its border, then its floor), dial (a clock hand
//                    sweeping round it), cross (two crossed lanes on her), chain (linked circles going off in turn),
//                    quakering (a shockwave donut: safe at its feet)
import * as THREE from '../three.module.min.js';
import { audio } from '../audio.js';
import { shapeSd, SHAPE } from '../telegraph.js';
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
};
// the ids as monster moves (ABIL keys), never clashing with the old moves
export const PAT_ABIL = Object.fromEntries(Object.entries(PATTERNS).map(([k, v]) => ['p_' + k, v]));

// ------------------------------------------------------------------ who uses which: [basic, fancy]
const BY_ID = {
  wolf: ['crescent', 'lunge'], hound: ['crescent', 'lunge'], lynx: ['crescent', 'lunge'], pardus: ['crescent', 'lunge'], stripedHyena: ['rake', 'lunge'], cerberusWhelp: ['crescent', 'sun'], emberHound: ['crescent', 'sun'],
  boar: ['gore', 'stomp'], aurochs: ['gore', 'stomp'], artemisStag: ['gore', 'cross'], rockRam: ['gore', 'stomp'], wildGoat: ['gore', 'stomp'], diomedesMare: ['gore', 'stomp'], muleKicker: ['stomp', 'quakering'],
  serpent: ['coil', 'vortex'], asp: ['coil', 'vortex'], cinderViper: ['coil', 'sun'], boneAsp: ['coil', 'chain'], plainsAdder: ['coil', 'vortex'], seaKrait: ['coil', 'vortex'], sandEel: ['coil', 'teeth'], glowLeech: ['coil', 'vortex'], giantLeech: ['coil', 'vortex'],
  scorpion: ['sting', 'bloom'], sunSpider: ['sting', 'bloom'], aristaeusWasp: ['sting', 'bloom'], bloodTick: ['sting', 'bloom'], trapdoorSpider: ['bloom', 'prison'], stingRay: ['sting', 'vortex'], scarab: ['sting', 'bloom'],
  tragicMask: ['glare', 'dial'], sandSeer: ['thunder', 'dial'], reaper: ['crescent', 'dial'], mourner: ['echo', 'chain'], frostShade: ['thunder', 'chain'], marshLight: ['thunder', 'chain'], lampad: ['thunder', 'chain'], shade: ['glare', 'chain'], fetteredShade: ['glare', 'chain'], smokeShade: ['glare', 'sun'], lostsoul: ['glare', 'chain'],
  cyclops: ['stomp', 'sun'], obsidianBrute: ['stomp', 'sun'], lavaSpawn: ['bloom', 'sun'], ashSmith: ['cleave', 'sun'], bronzeAutomaton: ['cross', 'dial'], screeGolem: ['teeth', 'quakering'], crystalGolem: ['teeth', 'quakering'], coralWarden: ['teeth', 'quakering'], amphoraGolem: ['stomp', 'quakering'], hollowHoplite: ['cleave', 'cross'],
  centaur: ['fan', 'cross'], harpy: ['fan', 'echo'], templeGoose: ['echo', 'fan'], plunderGull: ['fan', 'echo'], boneVulture: ['fan', 'echo'], boneBreaker: ['fan', 'sun'], cinderHawk: ['fan', 'sun'], warRooster: ['echo', 'fan'], spearHeron: ['rake', 'echo'],
  brambleLash: ['teeth', 'prison'], marshSnapper: ['bloom', 'prison'], thornPillar: ['teeth', 'prison'], asphodelCreeper: ['bloom', 'prison'], toadstool: ['bloom', 'vortex'], hamadryad: ['bloom', 'prison'],
  medusaJelly: ['echo', 'vortex'], reefSquid: ['vortex', 'chain'], lanternAngler: ['vortex', 'chain'], puffer: ['echo', 'vortex'],
  satyr: ['crescent', 'echo'], skeleton: ['cleave', 'cross'], stoneSoldier: ['cleave', 'cross'], roadBandit: ['cleave', 'cross'], deserter: ['cleave', 'cross'], wrecker: ['cleave', 'chain'], jackalRaider: ['rake', 'cross'], banditSlinger: ['fan', 'cross'],
  crab: ['rake', 'quakering'], shellHermit: ['rake', 'quakering'], fiddlerBrute: ['cleave', 'quakering'], snapTurtle: ['quakering', 'teeth'], spinyLobster: ['rake', 'quakering'], mantisShrimp: ['rake', 'lunge'], caveIsopod: ['quakering', 'teeth'],
  fieldMole: ['teeth', 'quakering'], badger: ['rake', 'teeth'], sandMaw: ['teeth', 'vortex'], marmot: ['rake', 'teeth'],
  eurynomos: ['rake', 'chain'], thirster: ['rake', 'lunge'], erinys: ['fan', 'chain'], dustWraith: ['vortex', 'thunder'], miasma: ['bloom', 'vortex'], pitchOoze: ['vortex', 'bloom'], bogMound: ['bloom', 'quakering'],
};
const BY_PLAN = {
  beast: ['rake', 'lunge'], bird: ['fan', 'echo'], sky: ['fan', 'echo'], bug: ['sting', 'bloom'], crawler: ['sting', 'bloom'], folk: ['cleave', 'cross'], crust: ['rake', 'quakering'],
  fish: ['vortex', 'echo'], sea: ['vortex', 'echo'], worm: ['coil', 'vortex'], golem: ['stomp', 'teeth'], construct: ['stomp', 'dial'], wraith: ['glare', 'chain'], spirit: ['glare', 'chain'],
  blob: ['bloom', 'vortex'], plant: ['teeth', 'prison'], saurian: ['rake', 'coil'], undead: ['cleave', 'chain'], myth: ['crescent', 'thunder'], giant: ['stomp', 'sun'],
};
// the patterns a kind's monster carries (ids of PATTERNS). M: its META (monsterdb.js), T: its ETYPES row, o: { fancy }
export function patternsOf(id, M, T, o = {}) {
  const base = M?.base || id, plan = M?.plan || M?.cls || T?.kind;
  let L = BY_ID[base] || BY_ID[id] || BY_PLAN[plan] || (M?.combatRole === 'charger' ? ['gore', 'stomp'] : M?.combatRole === 'pounce' ? ['crescent', 'lunge'] : ['rake', 'cleave']);
  if (BY_PLAN[plan] === L && M?.combatRole === 'charger') L = ['gore', 'stomp']; // (a charging beast of a plan with no charge of its own)
  else if (BY_PLAN[plan] === L && M?.combatRole === 'pounce' && plan === 'beast') L = ['crescent', 'lunge'];
  const fancy = o.fancy ?? true, out = [L[0]];
  if (fancy && L[1]) out.push(L[1]);
  // a rooted or a flying body never charges, slithers or dashes along the ground
  return out.map((p) => ((T?.turret || T?.flying || (T?.speed ?? 1) < .2) && PATTERNS[p]?.moves ? (T?.flying ? 'fan' : 'teeth') : p)).filter((p, i, a) => a.indexOf(p) === i);
}
// fancy: an elite, a leader, a large or huge body, or one of level 30 and over
export const fancyOf = (e, M) => !!(e.elite || e.leader || M?.sizeClass === 'large' || M?.sizeClass === 'huge' || (e.level || 1) >= 30);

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
  }
}
export function patEnd(S) { if (S.list) for (const T of S.list) T.kill(); S.list = null; }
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
      else if (S.T && (A.pat === 'rake' || A.pat === 'gore' || A.pat === 'cleave' || A.pat === 'stomp' || A.pat === 'crescent' || A.pat === 'glare' || A.pat === 'coil' || A.pat === 'teeth' || A.pat === 'lunge' || A.pat === 'fan')) {
        S.a = lerpAng(S.a, angTo(e.pos, tp), 1 - Math.pow(.03, dt)); S.T.move(e.pos.x, e.pos.z, S.a);
      }
    }
    if (A.pat !== 'dial') e.facing = lerpAng(e.facing, A.pat === 'sting' || A.pat === 'thunder' || A.pat === 'bloom' || A.pat === 'sun' || A.pat === 'prison' || A.pat === 'cross' || A.pat === 'chain' || A.pat === 'vortex' ? angTo(e.pos, S.T ? S.T : tp) : S.a, 1 - Math.pow(.001, dt));
    if (A.pat === 'sting') { if (S.t >= aimFor && !S.locked) { S.locked = true; S.T.param(4, 1); sfx('magic', null, { vol: .35 }); } S.T.set(Math.min(1, S.t / (A.wind + A.lock))); if (S.t < A.wind + A.lock) return false; }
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
    case 'rake': case 'cleave': case 'crescent': case 'glare': case 'cross': case 'sun': case 'quakering': {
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
    default: return false; // (the moves that play out over time: goStep)
  }
}
function goStep(e, S, dt) {
  const g = e.g, p = g.player, A = S.A, T = S.T, anim = e.anim; anim.attackT = .4;
  switch (A.pat) {
    case 'gore': case 'coil': case 'lunge': { // it runs its lane (the snake its S, the phantom lunge its middle lane with two shades beside it)
      anim.moving = true; anim.speed = 2.4;
      const sp = A.speed * Math.max(.4, 1 - Math.max(0, e.slow)) * dt, run0 = S.run; S.run += sp;
      let dx = Math.sin(S.a) * sp, dz = Math.cos(S.a) * sp;
      if (A.pat === 'coil') { // along the S: its across offset now and a step on
        const w = Math.PI * 2 / A.wl, tp0 = Math.min(1, run0 / 2), tp1 = Math.min(1, S.run / 2), o0 = A.amp * Math.sin(w * run0) * tp0, o1 = A.amp * Math.sin(w * S.run) * tp1, c = Math.cos(S.a), s = Math.sin(S.a);
        dx += (o1 - o0) * c; dz += -(o1 - o0) * s;
      }
      const ok = e.moveBy(dx, dz); e.facing = Math.atan2(dx, dz);
      const len = S.len || A.len;
      if (!S.hitDone && (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < e.radius + .8 || (A.pat === 'lunge' && S.run > len * .5 && inT(T, p)))) { S.hitDone = true; hurt(e, A.mul, e.pos.x, e.pos.z, { heavy: true }); }
      if (A.pat === 'lunge' && S.run > len * .5 && !S.flash) { S.flash = true; T.strike(); } // (the two phantoms strike as it passes half way)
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
