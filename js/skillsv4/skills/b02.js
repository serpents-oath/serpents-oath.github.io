// SKILLS V4, batch 2: warrior jobs 4-5 (Roy 15.11, docs/skills-rework.md "Skills v4"; the pattern is ref.js). The top of the
// warrior's road, so grander than job 3: bigger single pieces (one large pooled voxel model where job 3 had small ones) and staged
// build-ups, inside the same draw budget. Each skill its own pose variant (e.pv, posevar.js; 70-83, numbers no other warrior skill
// plays), its own look from the kit and its own sounds.
//   job 4 Olympian Warlord (150-199): marble, gold and sky        job 5 Avatar of Ares (200-250): crimson, black iron, molten gold
//   SKL-030 Crater Maker (STRIKE)    SKL-025 Olympian Bulwark (GUARD)  SKL-032 Worldsplitter (STRIKE)   SKL-034 Titan's Sentence (STRIKE)
//   SKL-026 Judgment Spear (STRIKE)  SKL-029 Unbroken Oath (BUFF)      SKL-035 Spear of Dawn (STRIKE)   SKL-038 Final Bastion (STRIKE)
//   SKL-028 Ares' Brand (DEBUFF)     SKL-027 Earth Crown (AOE)         SKL-033 Godblood Armor (BUFF)    SKL-036 Bloodless Victory (BUFF)
//   SKL-031 March of the Hundred (ULTIMATE II)                         SKL-037 Crimson Constellation (AOE)  SKL-039 Ares Unchained (ULTIMATE III)
// To author: SKL-025 SKL-026 SKL-027 SKL-028 SKL-029 SKL-030 SKL-031 SKL-032 SKL-033 SKL-034 SKL-035 SKL-036 SKL-037 SKL-038 SKL-039 (all authored)
// The review's near-duplicates (skills-v4-review.md 4), made apart in behaviour AND look:
//   the four ground-breakers  Anvil Verdict (b01): one foe, an anvil falls from the sky, a stun. Hammerfall (b01): a leap, rings
//                             of force and dust, light foes thrown up. Crater Maker: a blow in place that caves the ground into
//                             a crater: foes round it are dragged into the hollow and the crater's rim holds them slowed for 3 s.
//                             Worldsplitter: a molten rift that RUNS out along a line for 11 m, striking each foe as it reaches
//                             it, and stays open 2 s, burning whoever stands in it.
//   the two spears            Judgment Spear: a golden spear THROWN through a line of foes (one blow each, thrown aside), left
//                             standing in the ground. Spear of Dawn: a lance of dawn light HELD from her weapon, striking the
//                             same line four times, rose to gold, the last blow driving them back; she stands rooted.
// Performance (Roy 14.11): looks only from c.kit, the voxel models from the shared pool (../vfx.js vox / pooled: no material or
// geometry made per cast after the first casts), no ink hulls, per-frame updates allocate nothing (module temporaries).
import { runStd } from '../../skillstd.js';
import { setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { shield, partyHeal } from '../prims.js';
import { bill, sparks, stick, lasting, hurtMods, inFront, fl, lightProp, rays } from '../vfx.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const chest = (e, y = 1) => ({ x: e.pos.x, y: e.pos.y + y, z: e.pos.z });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (q) => 1 - (1 - q) * (1 - q);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const gy = (g, x, z, y0) => { const v = g.world?.ground?.(x, z); return Number.isFinite(v) ? v : y0; };
// a model laid flat on the ground, its +x along yaw f (YXZ order: the pool's)
const layFlat = (o, f) => o.rotation.set(-PI / 2, f - PI / 2, 0);
// a model standing, its +x along yaw f (a lance, a rift's side)
const along = (o, f, tilt = 0) => o.rotation.set(tilt, f - PI / 2, 0);
// (a long thing seen from the game's high camera: its face turned up toward the sky, or it reads as a thin edge)
const SKY = -1.05;
const P0 = { x: 0, y: 0, z: 0 }; // (a scratch point: no allocation in a frame)

// ------------------------------------------------------------------------------------------------ voxel masks (cached geometry)
const ring = (N, rIn, rOut, pick) => { const C = (N - 1) / 2, rows = []; for (let y = 0; y < N; y++) { let s = ''; for (let x = 0; x < N; x++) { const dx = x - C, dy = y - C, r = Math.hypot(dx, dy); s += r < rIn || r > rOut ? '.' : pick(x, y, r, Math.atan2(dy, dx)); } rows.push(s); } return rows; };
// the Olympian aegis: a marble shield, a gold rim, Zeus' bolt in sky blue (Olympian Bulwark's crest)
const AEGIS = ['....GGGGG....', '..GGMMMMMGG..', '.GMMMMMMMMMG.', '.GMMMMMBBMMG.', 'GMMMMMBBMMMMG', 'GMMMMBBMMMMMG', 'GMMMBBBBBMMMG', 'GMMMMMBBMMMMG', 'GMMMMBBMMMMMG', '.GMMMBMMMMMG.', '.GMMMMMMMMMG.', '..GGMMMMMGG..', '....GGGGG....'];
const AEGIS_PAL = { G: '#f0c040', M: '#f2ede0', B: '#5ab0ff' };
// a crater's broken marble rim, seen from above (made once, at load)
const CRATER = ring(27, 0, 13, (x, y, r, a) => { const jag = 12 - ((x * 7 + y * 13) % 4) * .6; if (r > jag) return '.'; return r < 5 ? 'K' : r < 8.6 ? ((x + y) % 3 ? 'H' : 'K') : r < 9.6 ? 'D' : (x * 3 + y * 5) % 11 === 0 ? 'G' : r < 11 ? 'M' : 'S'; });
const CRATER_PAL = { K: '#1a1612', H: '#2e2820', D: '#4a4238', M: '#d8d0c0', S: '#9a9282', G: '#f0c040' };
const CRATER_RIM = CRATER.map((r) => r.replace(/[KH]/g, '.')); // (v4look B: the rim alone, in light: the hollow stays the ground's)
// the Judgment Spear, tip to +x: a sky tassel, a gold shaft, a white head
const JSPEAR = ['T........................WW....', 'TT.......................WWW...', 'TTGGGGGGGGGGGGGGGGGGGGGGSWWWWWW', 'TT.......................WWW...', 'T........................WW....'];
const JSPEAR_PAL = { T: '#7ac8ff', G: '#e8b838', S: '#fff0b0', W: '#ffffff' };
const JSPEAR_ARES = { T: '#ff3a1a', G: '#1c1418', S: '#ffcf4a', W: '#ff8a5a' };
// the oath's stele: marble, a gold knot, sky studs
const STELE = ['.MMMMMMM.', 'MMMMMMMMM', 'MMGGGGGMM', 'MMGMMMGMM', 'MMMGMGMMM', 'MMMMGMMMM', 'MMMGMGMMM', 'MMGMMMGMM', 'MMGGGGGMM', 'MMMMMMMMM', 'MMSMSMSMM', 'MMMMMMMMM', 'DDDDDDDDD'];
const STELE_PAL = { M: '#e6e0d0', G: '#f0c040', S: '#7ac8ff', D: '#8a8270' };
// Ares' brand: a crimson shield ring pierced by a black spear, a gold point
const BRAND = ['.....Y.....', '....YYY....', '...RRKRR...', '..R..K..R..', '.R...K...R.', 'R....K....R', 'R...KKK...R', 'R....K....R', '.R...K...R.', '..R..K..R..', '...RRKRR...', '.....K.....', '.....K.....'];
const BRAND_PAL = { R: '#ff2a1a', K: '#1a0c0c', Y: '#ffd040' };
// a marble spike of the Earth Crown, a gold band
const SPIKE = ['..W..', '..W..', '.MWM.', '.MWS.', '.MMS.', 'GGGGG', 'MMMSS', 'MMMSS', 'MMSSS'];
const SPIKE_PAL = { W: '#ffffff', M: '#e0d8c8', S: '#9a9282', G: '#e8b838' };
// a spirit hoplite, front on: crest, helm, round shield, spear (a rank is five of them)
const HOP = ['..CCC..P', '.CCCCC.P', '..HHH..P', '..HEH..P', '.GGGGG.P', 'GGBBBGGP', 'GBBBBBGP', 'GBBGBBGP', 'GBBBBBGP', '.GGGGG.P', '..L.L..P', '..L.L...'];
const RANK_PAL = { C: '#c8f0ff', H: '#9ad0f0', E: '#ffffff', G: '#f0c040', B: '#7ab8e8', P: '#e8f6ff', L: '#9ad0f0' };
// the March's road: a long frame laid on the ground, chevrons pointing ahead (+x)
const BAND = (() => { const W = 28, H = 9, rows = []; for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) { const edge = y === 0 || y === H - 1 || x === 0 || x === W - 1, chev = x % 6 === (Math.abs(y - 4) + 1) % 6 && x > 1 && x < W - 2; s += edge ? 'E' : chev ? 'A' : '.'; } rows.push(s); } return rows; })();
const BAND_PAL = { E: '#f0c040', A: '#ffe8a0' };
// the molten rift, laid flat, its length along +x
const RIFT = (() => { const W = 44, rows = ['', '', '', '', '']; for (let x = 0; x < W; x++) { const w = (x * 7) % 5; rows[0] += w < 2 ? 'K' : '.'; rows[1] += w === 3 ? 'K' : 'R'; rows[2] += x % 4 < 2 ? 'Y' : (x % 9 === 0 ? 'W' : 'O'); rows[3] += (x * 3) % 5 === 1 ? 'K' : 'R'; rows[4] += (x * 5) % 7 < 2 ? 'K' : '.'; } return rows; })();
const RIFT_PAL = { K: '#2a0806', R: '#d02a10', O: '#ff8a1a', Y: '#ffe070', W: '#ffffff' };
// Titan's Sentence: the god-forged hammer, head up (+y)
const HAMMER = ['.KKKKKKKKK.', 'KIIIIIIIIIK', 'KIIYRRRYIIK', 'KIIRYYYRIIK', 'KIIYRRRYIIK', 'KIIIIIIIIIK', '.KKKKKKKKK.', '....KGK....', '....HHH....', '....HGH....', '....HHH....', '....HGH....', '....HHH....', '....HGH....', '....HHH....', '....HGH....', '....HHH....', '....GGG....', '....KKK....', '.....R.....'];
const HAMMER_PAL = { K: '#1a1416', I: '#4a4450', R: '#ff3a1a', Y: '#ffd04a', H: '#5a2a1a', G: '#c89a3a' };
// the lance of dawn, rose at her hand to white at its point (+x)
const LANCE = (() => { const W = 48, rows = ['', '', '']; for (let x = 0; x < W; x++) { const q = x / W, c = q < .25 ? 'R' : q < .5 ? 'O' : q < .8 ? 'Y' : 'W'; rows[1] += c; const e = x > W - 4 ? (x === W - 1 ? '.' : 'W') : x % 3 ? c.toLowerCase() : '.'; rows[0] += e; rows[2] += e; } return rows; })();
const LANCE_PAL = { R: '#ff6a8a', O: '#ffa060', Y: '#ffe08a', W: '#ffffff', r: '#c84a6a', o: '#e08040', y: '#f0c050', w: '#ffffff' };
// Final Bastion: a black iron shield with a crimson rim and a gold boss; five of them a wall
const ISHIELD = ['.KKKKK.', 'KRRRRRK', 'KRIIIRK', 'KRIYIRK', 'KRIIIRK', 'KRIIIRK', 'KRRRRRK', '.KRRRK.', '..KKK..'];
const IWALL = ISHIELD.map((r) => [r, r, r, r, r].join(''));
const ISHIELD_PAL = { K: '#120c0e', R: '#c01a1a', I: '#3a3438', Y: '#ffcf4a' };
// godblood: a stream of ichor, rising
const ICHOR = ['.Y', 'YY', 'YO', 'OY', 'YY', 'OO', 'YO', 'OR', 'RO', 'OO', 'R.', 'O.', 'R.', '.R'];
const ICHOR_PAL = { Y: '#ffe070', O: '#ffb030', R: '#d04010' };
// a victor's laurel
const LAUREL = ['...L.......L...', '..LlL.....LlL..', '.LlL.......LlL.', 'LlL.........LlL', 'LL...........LL', 'lL...........Ll', 'LlL.........LlL', '.LlL.......LlL.', '..LlLL...LLlL..', '....LLLGLLL....', '......GWG......', '.......G.......'];
const LAUREL_PAL = { L: '#8ae08a', l: '#3a9a4a', G: '#f0c040', W: '#ffffff' };
// a crimson war star and the thread that links two
const STAR = ['....W....', '....R....', '..R.R.R..', '...RRR...', 'WRRRYRRRW', '...RRR...', '..R.R.R..', '....R....', '....W....'];
const STAR_PAL = { R: '#ff2a3a', Y: '#ffe080', W: '#ffffff' };
const LINK = ['RRRRRRRRRRRRRRRR'];
const LINK_PAL = { R: '#ff6a6a' };
// Ares' war helm, front on: a crimson crest, black iron, burning eye slits, gold cheek guards
const HELM = ['.......C.......', '......CCC......', '.....CCCCC.....', '....CCCCCCC....', '...CCKKKKKCC...', '...KKIIIIIKK...', '..KIIIIIIIIIK..', '..KIIIIIIIIIK..', '..KIIEEKEEIIK..', '..KGIIIKIIIGK..', '..KGIIIKIIIGK..', '..KGGIIKIIGGK..', '...KGIIKIIGK...', '...KGGIKIGGK...', '....KGIKIGK....', '.....KKKKK.....'];
const HELM_PAL = { C: '#e01a1a', K: '#120a0c', I: '#3a3036', E: '#ff5a1a', G: '#e0a040' };
const HELM_LIT = HELM.map((r) => r.replace(/E/g, '.')); // (v4look B: his helm in light, its eye slits open)
// the chains that hold Ares, laid round her (made once)
const CHAINS = ring(29, 11.4, 13.8, (x, y, r, a) => (Math.floor((a + PI) / TAU * 18) % 2 ? (r > 12.6 ? 'L' : 'D') : (r > 11.9 && r < 13.3 ? 'L' : '.')));
const CHAINS_PAL = { L: '#9a9aa6', D: '#3a3a44' };
// a spectral blade of Ares' host, point down
const BLADE = ['.K.', 'GKG', '.H.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', '.W.', '.W.'];
const BLADE_PAL = { K: '#1a1416', G: '#ffcf4a', H: '#5a2a1a', S: '#ff6a5a', W: '#ffe0d0' };

// ------------------------------------------------------------------------------------------------ local helpers
// a kill hook: g.items.onKill (main.js onEnemyKilled: one call per death) goes through every live listener
// { until, fn(e), ent } (the listener ends with its time or its kit piece). Re-hooked when g.items changes; no allocation a frame.
// CANDIDATE FOR THE KIT (vfx.js, beside hurtMods).
function killMods(g) {
  if (g.sv4Kill) return g.sv4Kill;
  const M = { list: [] }; let wrapped = null;
  const hook = () => {
    const it = g.items; if (!it || wrapped === it) return; wrapped = it;
    const k0 = typeof it.onKill === 'function' ? it.onKill.bind(it) : null;
    it.onKill = (e) => {
      const t = g.time || 0;
      for (let i = M.list.length - 1; i >= 0; i--) { const m = M.list[i]; if (m.until < t || m.ent?.dead) { M.list.splice(i, 1); continue; } try { m.fn(e); } catch { /* its own fault */ } }
      return k0 ? k0(e) : undefined;
    };
  };
  hook(); g.updaters?.push({ fn: hook });
  g.sv4Kill = M;
  return M;
}
// a struck foe's mark of light (one kit flash at its chest)
const struck = (c, foes, color, r = 1, y = 1) => { for (const e of foes) c.kit.flash(chest(e, y), { color, r, life: .16 }); };

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ================================================================================== job 4: Olympian Warlord (marble, gold, sky)
  // ---- Crater Maker (STRIKE, 150): she drives her weapon into the ground before her and it caves in: a crater opens, the foes
  // round it are dragged into the hollow and struck, and its broken rim holds those inside slowed for 3 s
  'SKL-030': {
    e: { fx2d: 'flare', tgt: 'point', range: 3.2, radius: 2.4, cap: 6, los: true, anim: 'smash', pv: 70, dur: .85, el: 'earth', tags: ['physical', 'aoe', 'heavy', 'zone'],
      hits: [{ at: .42, beu: 2.99, heavy: true }], cc: [{ k: 'pull', amt: 1.6, center: true, elite: .5, boss: 0 }], cost: 40,
      desc: L('הנשק ננעץ באדמה שלפנים והיא קורסת למכתש: האויבים סביבו (עד 6) נגררים פנימה ונפגעים, ושפת המכתש מאטה את מי שבתוכו למשך 3 שניות.', 'Your weapon is driven into the ground before you and it caves into a crater: the foes round it (6 at most) are dragged into the hollow and struck, and its rim slows whoever is inside for 3 s.', 'Clavas el arma en el suelo ante ti y se hunde en un cráter: los enemigos alrededor (6 como máximo) son arrastrados al hueco y golpeados, y su borde ralentiza a quien quede dentro durante 3 s.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_030_heave', .8);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const P = { x: ctr.x, y: gy(g, ctr.x, ctr.z, ctr.y), z: ctr.z };
          // the hollow (dark, sunk), the rim of broken marble (rises, then tilts in), a ring of dust drawn INTO it
          const rim = lightProp('b02crater', CRATER_RIM, '#e8dcc0', { px: .2, depth: 2 });
          lasting(c, c.kit.add(rim, 3.2, (e, k, dt) => {
            const t = e.t, up = ease(clamp01(t / .12)); rim.position.set(P.x, P.y + .05 + up * .12 - Math.max(0, t - .3) * .02, P.z);
            layFlat(rim, t * .05); rim.scale.setScalar(.7 + up * .3); if (t > 2.8) setOpacity(rim, Math.max(0, (3.2 - t) / .4));
            if (t % .5 < dt && t < 3) for (const f of c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: 2.5, cap: 8, los: false })) c.core.cc(c, f, { k: 'slow', amt: .35, dur: .6 });
          }), 3.2);
          sparks(g, { x: P.x, y: P.y + .4, z: P.z }, 16, { colors: ['#d8d0c0', '#9a9282', '#f0c040'], speed: 4.5, gravity: 11, life: .8, size: .14 });
          struck(c, foes, '#fff0c8', 1);
          g.shake?.(.3); if (foes.length) g.hitstop?.(.06);
          play('sv4_030_cave');
        },
      });
    },
    sfx: {
      sv4_030_heave: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 300], [.35, 1100]], a: .05, d: .3, v: .22 }); } },
      sv4_030_cave: { rv: .55, f(A, t) { A.tone(t, { fc: [[0, 70], [.5, 28]], a: .002, d: .55, v: .95 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1100], [.5, 200]], d: .55, v: .95 }); A.crk(t + .05, .45, [60, 12], .35, 1300, 'bandpass'); A.nz(t + .2, { buf: 'pink', type: 'lowpass', f: 600, d: .5, v: .25 }); } },
    },
  },

  // ---- Olympian Bulwark (GUARD, 156): she raises Olympus' aegis; a dome of light closes over her and the allies near her: each
  // gets a shell of 12% of their own health for 6 s (a limited one: it takes that much, no more)
  'SKL-025': {
    e: { tgt: 'self', anim: 'aegis', pv: 70, dur: .7, el: 'celestial', tags: ['buff', 'defense', 'shield', 'party'], cost: 60, cd: 30,
      desc: L('מגן האולימפוס מורם וכיפת אור נסגרת מעליך ומעל בני החבורה הקרובים (8 מטרים): כל אחד מקבל מגן של 12% מהבריאות שלו למשך 6 שניות. המגן מוגבל: הוא בולע את הכמות הזו ולא יותר.', 'You raise the aegis of Olympus and a dome of light closes over you and the allies near you (8 m): each gets a shell of 12% of their own health for 6 s. A limited shell: it takes that much and no more.', 'Alzas la égida del Olimpo y una cúpula de luz se cierra sobre ti y los aliados cercanos (8 m): cada uno recibe un escudo del 12 % de su propia salud durante 6 s. Un escudo limitado: absorbe esa cantidad y nada más.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_025_raise', .8);
      const crest = lightProp('b02aegis', AEGIS, '#f0c860', { px: .13, depth: 2 });
      lasting(c, c.kit.add(crest, 6.3, (e, k, dt, cam) => {
        const t = e.t, up = ease(clamp01(t / .35)); crest.position.set(p.pos.x, p.pos.y + 1.2 + up * 1.9 + Math.sin(t * 2) * .06, p.pos.z);
        bill(crest, cam); crest.scale.setScalar(.6 + up * .4 + (t > .3 && t < .45 ? (.45 - t) * 2 : 0));
        setOpacity(crest, t < 5.8 ? Math.min(1, t * 4) * (t > .5 ? .8 : 1) : Math.max(0, (6.3 - t) / .5));
      }), 6.3);
      c.at(.3, 'launch', () => {
        shield(g, { pct: .12, time: 6, r: 8, party: true });
        c.kit.wall(p.pos, { color: '#bfe4ff', r0: 8, r1: 1.2, h: 2.6, layers: 3, life: .45 }); // (the dome closing down over them)
        lasting(c, stick(c.kit.groundMark(p.pos, { kind: 'shield', r: 2.2, color: '#f0d070', life: 6, grow: .04, fade: .1, opacity: .7 }), p, .05), 6);
        play('sv4_025_dome');
      });
      runStd(c, {});
    },
    sfx: {
      sv4_025_raise: { rv: .3, f(A, t) { A.metal(t + .05, 520, [1, 2.01, 3.02], [.2, .1, .05], [.6, .4, .3], .05); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 500], [.3, 1600]], a: .1, d: .2, v: .14 }); } },
      sv4_025_dome: { rv: .8, f(A, t) { for (const [i, f] of [392, 494, 587, 784].entries()) A.tone(t + i * .03, { w: 'triangle', f, a: .02, d: .7, v: .05 }); A.metal(t, 1046, [1, 2.4], [.18, .08], [1, .6], .06); } },
    },
  },

  // ---- Judgment Spear (STRIKE, 163): she hurls a golden spear of judgment; it flies 12 m in a straight line, through every foe
  // on it (6 at most, one blow each, each thrown aside), and stands quivering in the ground where it ends
  'SKL-026': {
    e: { fx2d: 'flare', tgt: 'line', range: 12, width: 1.4, cap: 6, los: true, anim: 'throw', pv: 70, dur: .6, el: 'celestial', tags: ['physical', 'line', 'pierce', 'spear'],
      hits: [{ at: .3, beu: 3.22 }], cc: [{ k: 'push', amt: 1.2, side: true, elite: .5, boss: 0 }], cost: 38,
      desc: L('חנית משפט מוזהבת מוטלת בקו ישר של 12 מטרים: היא עוברת דרך כל האויבים שבדרך (עד 6), פוגעת בכל אחד פעם אחת ומעיפה אותו הצידה, ונשארת נעוצה באדמה בסוף הקו.', 'You hurl a golden spear of judgment in a straight line 12 m long: it goes through every foe on the way (6 at most), strikes each once and throws it aside, and stays standing in the ground where the line ends.', 'Arrojas una lanza dorada del juicio en línea recta de 12 m: atraviesa a todos los enemigos en el camino (6 como máximo), golpea a cada uno una vez y lo aparta, y queda clavada en el suelo al final de la línea.') },
    run(c) {
      const g = c.g, p = c.p, o = c.origin;
      play('sv4_026_draw', .7);
      const sp = lightProp('b02jspear', JSPEAR, '#ffe070', { px: .12, depth: 2, lift: .12 });
      let end = null;
      lasting(c, c.kit.add(sp, 1.75, (e) => {
        const t = e.t, f = p.facing;
        if (t < .27) { const P = at(p, f + .5, .35, 1.75 + t * .4); sp.position.set(P.x, P.y, P.z); along(sp, f, SKY); return; } // (raised over her shoulder)
        if (!end) { const L0 = 12, x = o.x + Math.sin(c.origin.f) * L0, z = o.z + Math.cos(c.origin.f) * L0; end = { x, y: gy(g, x, z, o.y), z, f: c.origin.f }; }
        const q = clamp01((t - .27) / .14), s = at(p, end.f, .4, 1.5), x = s.x + (end.x - s.x) * q, z = s.z + (end.z - s.z) * q, y = s.y + (end.y + .55 - s.y) * q;
        sp.position.set(x, y, z); along(sp, end.f, q < 1 ? SKY : SKY * .6 + Math.sin(t * 40) * Math.max(0, .5 - (t - .41)) * .3); // (stuck in, quivering)
        if (t > 1.35) setOpacity(sp, Math.max(0, (1.75 - t) / .4));
      }), 1.8);
      c.at(.28, null, () => { c.kit.trail(() => (sp.parent ? sp.position : null), { color: '#ffe08a', size: .2, life: .3, dur: .2, every: .012 }); play('sv4_026_throw'); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          struck(c, foes, '#fff4c0', 1.2);
          c.at(.42, null, () => { if (!end) return; c.kit.groundMark(end, { kind: 'sigil', r: 1.2, color: '#f0c040', life: 1.4, grow: .1 }); c.kit.flash({ x: end.x, y: end.y + .5, z: end.z }, { color: '#ffffff', r: 1.1, life: .16 }); play('sv4_026_stick', .8); });
          if (foes.length) play('sv4_026_pierce', .7 + Math.min(.3, foes.length * .06));
        },
      });
    },
    sfx: {
      sv4_026_draw: { rv: .1, f(A, t) { A.metal(t, 1400, [1, 2.7], [.08, .04], [.3, .2], .04); } },
      sv4_026_throw: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 3200], [.16, 700]], a: .005, d: .16, v: .32 }); A.tone(t, { w: 'triangle', fc: [[0, 1320], [.16, 660]], a: .005, d: .16, v: .05 }); } },
      sv4_026_pierce: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2600], [.08, 900]], a: .002, d: .08, v: .4 }); A.metal(t, 980, [1, 2.5], [.25, .1], [.3, .2], .06); } },
      sv4_026_stick: { rv: .3, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .1, v: .6 }); A.tone(t, { w: 'triangle', fc: [[0, 220], [.4, 200]], a: .002, d: .4, v: .05 }); } },
    },
  },

  // ---- Unbroken Oath (BUFF, 171): she swears on a stele of Olympus: she and the allies near her take 10% less damage for 10 s,
  // and the closer she comes to falling, the more her own oath holds (up to 20% more at the edge of death)
  'SKL-029': {
    e: { tgt: 'self', anim: 'cast', pv: 70, dur: .7, el: 'celestial', tags: ['buff', 'defense', 'party'], cost: 58, cd: 32,
      desc: L('שבועה על אסטלת האולימפוס: הנזק שמקבלים מי שבחבורה בטווח 10 מטרים (גם הדמות) קטן ב-10% למשך 10 שניות, וככל שהבריאות שלך יורדת השבועה מחזיקה חזק יותר (עד 20% נוספים על סף המוות).', 'An oath sworn on a stele of Olympus: everyone of your side within 10 m (you too) takes 10% less damage for 10 s, and the lower your health falls, the harder your own oath holds (up to 20% more at the edge of death).', 'Un juramento sobre una estela del Olimpo: todos los de tu bando a 10 m (tú también) reciben un 10 % menos de daño durante 10 s, y cuanto más baja tu salud, más firme se mantiene tu juramento (hasta un 20 % más al borde de la muerte).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_029_swear', .8);
      const st = lightProp('b02stele', STELE, '#e6dcc4', { px: .13, depth: 3 });
      c.kit.add(st, 1.3, (e, k, dt, cam) => {
        const t = e.t, up = ease(clamp01(t / .3)), P = at(p, p.facing + PI, .9, -1 + up * 2.1); st.position.set(P.x, P.y, P.z); bill(st, cam);
        setOpacity(st, t < 1 ? 1 : Math.max(0, (1.3 - t) / .3));
      });
      c.at(.36, 'launch', () => {
        const A = g.mageAllies; if (A) A.many(A.list({ r: 10 }), { k: 'buff', id: 'sv4_oath', guard: .1, time: 10, color: '#f0c040', label: L('שבועה שלא נשברת', 'Unbroken Oath', 'Juramento inquebrantable') });
        c.kit.runes(p.pos, { n: 5, r: 1.1, color: '#f0c040', life: .9, rise: 1.6, spin: .5, seed: 7 });
        const band = lasting(c, stick(c.kit.groundMark(p.pos, { kind: 'sigil', r: 1.1, color: '#e8c050', life: 10, grow: .02, fade: .05, opacity: .8 }), p, .05), 10);
        const H = () => g.hero;
        hurtMods(g).list.push({ until: (g.time || 0) + 10, ent: band, fn: (a) => { const h = H(); if (!h || !h.maxHp) return a; return a * (1 - .2 * clamp01(1 - h.hp / h.maxHp)); } });
        play('sv4_029_seal');
      });
      runStd(c, {});
    },
    sfx: {
      sv4_029_swear: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.3, 600]], a: .05, d: .3, v: .4 }); A.tone(t + .1, { w: 'triangle', fc: [[0, 196], [.4, 262]], a: .1, d: .3, v: .06 }); } },
      sv4_029_seal: { rv: .7, f(A, t) { A.metal(t, 262, [1, 2.01, 3], [.4, .25, .1], [1.2, .8, .5], .1); A.tone(t, { w: 'triangle', f: 523, a: .01, d: .8, v: .05 }); } },
    },
  },

  // ---- Ares' Brand (DEBUFF, 180): she points; a crimson brand of Ares flies to one foe and burns into it: it takes 25% more
  // damage from everything for 8 s, and the brand smoulders on it the whole time (a burn, made worse by the brand itself)
  'SKL-028': {
    e: { tgt: 'mark', range: 10, cap: 1, los: true, anim: 'prophecy', pv: 70, dur: .6, el: 'fire', tags: ['debuff', 'mark', 'single', 'burn'],
      hits: [{ at: .36, beu: 1.38 }], cc: [{ k: 'mark', dur: 8 }], dot: { kind: 'burn', n: 8, every: 1, beu: .35, rule: 'refresh' }, cost: 32, cd: 14,
      desc: L('אות של ארס נצרב באויב אחד (עד 10 מטרים): במשך 8 שניות הוא מקבל 25% יותר נזק מכל מקור, והאות בוער עליו כל הזמן (צריבה שהאות עצמו מחריף).', 'A brand of Ares is burnt into one foe (up to 10 m): for 8 s it takes 25% more damage from everything, and the brand smoulders on it the whole time (a burn the brand itself makes worse).', 'Una marca de Ares se graba a fuego en un enemigo (hasta 10 m): durante 8 s recibe un 25 % más de daño de todo, y la marca arde sobre él todo el tiempo (una quemadura que la propia marca empeora).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_028_call', .8);
      const b = lightProp('b02brand', BRAND, '#ff4a2a', { px: .075, depth: 2 });
      let tg = null, A0 = null;
      c.kit.add(b, .38, (e, k, dt, cam) => {
        if (!A0) A0 = at(p, p.facing, .7, 1.7);
        tg = c.markTgt && !c.markTgt.dead ? c.markTgt : tg; const q = clamp01((e.t - .14) / .22), T = tg ? chest(tg, (tg.T?.height || 1.8) + .6) : at(p, p.facing, 6, 1.6);
        b.position.set(A0.x + (T.x - A0.x) * q, A0.y + (T.y - A0.y) * q + Math.sin(q * PI) * 1.2, A0.z + (T.z - A0.z) * q); bill(b, cam); b.scale.setScalar(.6 + q * .5);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; play(f ? 'sv4_028_burn' : 'sv4_001_miss', .9); if (!f) return;
          c.kit.groundMark(f.pos, { kind: 'sigil', r: 1.3, color: '#ff3a1a', life: 1.4, grow: .08 });
          c.kit.flash(chest(f, 1.1), { color: '#ff7a4a', r: 1.4, life: .2 });
          const m = lightProp('b02brand', BRAND, '#ff4a2a', { px: .075, depth: 2 }), H = (f.T?.height || 1.8) + .55, until = (g.time || 0) + 8;
          c.kit.raw.add(m, 8, (e, k, dt, cam) => { // (the kit's, not the cast's: the brand outlives the cast, as the burn does)
            if (!f || f.dead || (g.time || 0) > until || !(f.marked > (g.time || 0))) return false;
            const beat = Math.max(0, 1 - ((e.t * 1.25) % 1) * 5); m.position.set(f.pos.x, f.pos.y + H + Math.sin(e.t * 3) * .06, f.pos.z); bill(m, cam);
            m.scale.setScalar(1.05 + beat * .25); setOpacity(m, Math.min(1, e.t * 6) * (e.t > 7.6 ? (8 - e.t) / .4 : .92));
          });
        },
      });
    },
    sfx: {
      sv4_028_call: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 700], [.3, 2200]], a: .05, d: .2, v: .18 }); A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.3, 165]], a: .05, d: .25, v: .05, filt: ['lowpass', 900] }); } },
      sv4_028_burn: { rv: .35, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 1800], [.4, 900]], a: .005, d: .4, v: .22 }); A.crinkle(t, .4, .3, 2400, 1); A.metal(t, 330, [1, 2.2], [.3, .15], [.4, .25], .07); } },
    },
  },

  // ---- Earth Crown (AOE, 188): she brings her weapon down and the ground answers with a crown: a ring of marble spikes bursts up
  // round her, throwing the foes inside into the air; the crown stands 2.5 s, a fence that slows those still within it
  'SKL-027': {
    e: { fx2d: 'flare', tgt: 'around', radius: 4.4, cap: 10, los: true, tele: true, anim: 'smash', pv: 71, dur: .95, el: 'earth', tags: ['physical', 'aoe', 'launch', 'zone'],
      hits: [{ at: .55, beu: 3.2, heavy: true }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 48,
      desc: L('מכה באדמה והאדמה עונה בכתר: טבעת קוצי שיש פורצת סביבך ומעיפה באוויר את האויבים שבתוכה (עד 10). הכתר עומד 2.5 שניות כגדר שמאטה את מי שעוד בתוכה.', 'You strike the ground and it answers with a crown: a ring of marble spikes bursts up round you and throws the foes inside it into the air (10 at most). The crown stands 2.5 s, a fence that slows whoever is still within it.', 'Golpeas el suelo y este responde con una corona: un anillo de púas de mármol brota a tu alrededor y lanza al aire a los enemigos de dentro (10 como máximo). La corona se mantiene 2,5 s, una cerca que ralentiza a quien siga dentro.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_027_gather', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 4.4, life, color: '#e8c060' }); },
        impact(c, h, ctr, foes) {
          const C = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          for (let i = 0; i < 10; i++) {
            const a = i / 10 * TAU + .3, R = 4 + (i % 2) * .35, x = C.x + Math.sin(a) * R, z = C.z + Math.cos(a) * R, y0 = gy(g, x, z, C.y), d = (i % 5) * .025, s = lightProp('b02spike', SPIKE, '#e0d4b8', { px: .22, depth: 3 });
            lasting(c, c.kit.add(s, 2.9, (e, k, dt, cam) => { // (each spike faces the camera: from the game's high view a standing spike is only its tip)
              const t = e.t - d, up = t < 0 ? 0 : ease(clamp01(t / .1)), sink = Math.max(0, e.t - 2.5) / .4;
              s.position.set(x, y0 - 1.05 + up * 1.9 - sink * 2.1, z); bill(s, cam); s.rotateZ((i % 3 - 1) * .14); s.scale.set(1, .4 + up * .6 + (i % 2) * .25, 1);
            }), 2.9);
          }
          c.kit.groundMark(C, { kind: 'gcrack', r: 4, color: '#c8b080', life: 2.6, grow: .06 });
          sparks(g, { x: C.x, y: C.y + .3, z: C.z }, 18, { colors: ['#e0d8c8', '#9a9282', '#e8b838'], speed: 5, gravity: 10, life: .9, size: .13 });
          struck(c, foes, '#fff0c0', 1);
          lasting(c, c.kit.add(null, 2.5, (e, k, dt) => { if (e.t % .5 < dt) for (const f of c.core.targets({ kind: 'circle', x: C.x, z: C.z, r: 4.2, cap: 10, los: false })) c.core.cc(c, f, { k: 'slow', amt: .3, dur: .6 }); }), 2.5);
          g.shake?.(.35); g.hitstop?.(foes.length ? .06 : 0); play('sv4_027_crown');
        },
      });
    },
    sfx: {
      sv4_027_gather: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 150], [.5, 500]], a: .3, d: .2, v: .4 }); } },
      sv4_027_crown: { rv: .55, f(A, t) { for (let i = 0; i < 5; i++) A.crk(t + i * .025, .12, [140 - i * 10, 40], .25, 1800 + i * 200, 'bandpass'); A.tone(t, { fc: [[0, 85], [.4, 35]], a: .002, d: .45, v: .85 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1000, d: .4, v: .8 }); } },
    },
  },

  // ---- March of the Hundred (ULTIMATE II, 199): her road ahead is marked; behind her a host of spirit hoplites forms up and marches
  // through it in three ranks, shields first: each rank strikes every foe on the road and drives it on; the third, the heaviest,
  // stuns them
  'SKL-031': {
    e: { tgt: 'line', range: 14, width: 5, cap: 12, los: false, anim: 'ult', pv: 70, dur: 2.6, el: 'celestial', tags: ['physical', 'aoe', 'ultimate', 'summon', 'line'], ult: true,
      hits: [{ at: 1.0, beu: 1.3 }, { at: 1.55, beu: 1.3 }, { at: 2.1, beu: 2.2, heavy: true }], cc: [{ k: 'push', amt: 1.6, every: 1, elite: .5, boss: 0 }], cost: 250, cd: 90,
      desc: L('הדרך שלפנים מסומנת, ומאחוריך מתייצב צבא של רוחות הופליטים וצועד בה בשלוש שורות, מגנים לפנים: כל שורה פוגעת בכל אויב על הדרך (14 מטרים, עד 12) ודוחפת אותו קדימה, והשלישית, הכבדה, גם מהממת.', 'Your road ahead is marked, and behind you a host of spirit hoplites forms up and marches through it in three ranks, shields first: each rank strikes every foe on the road (14 m, 12 at most) and drives it on, and the third, the heaviest, stuns them.', 'Tu camino al frente queda marcado, y tras de ti un ejército de hoplitas espirituales forma y lo recorre en tres filas, escudos al frente: cada fila golpea a todo enemigo en el camino (14 m, 12 como máximo) y lo empuja, y la tercera, la más pesada, lo aturde.') },
    run(c) {
      const g = c.g, o = c.origin, f = o.f, sx = Math.sin(f), sz = Math.cos(f);
      play('sv4_031_horn', 1);
      // the road (the telegraph): a gold frame 14 x 5 m on the ground, chevrons ahead
      const band = lightProp('b02band', BAND, '#f0c040', { px: .5, depth: 1 }), mx = o.x + sx * 7, mz = o.z + sz * 7, my = gy(g, mx, mz, o.y);
      c.kit.add(band, 2.5, (e) => { band.position.set(mx, my + .06, mz); layFlat(band, f); band.scale.set(clamp01(e.t / .25), 1, 1); setOpacity(band, (e.t < 2.1 ? .45 + .2 * Math.sin(e.t * 9) : .45 * (2.5 - e.t) / .4)); });
      c.kit.groundMark(o, { kind: 'sigil', r: 2, color: '#f0c040', life: 2.4, grow: .1, opacity: .8 });
      // three ranks of five: each forms up 2 m behind her (rising from the ground), then marches 17 m down the road; every hoplite
      // faces the camera (the game's high view would see a rank side-on as a thin edge), the rank itself across the road
      const cx = Math.cos(f), cz = -Math.sin(f);
      [1.0, 1.55, 2.1].forEach((T, i) => {
        const big = i === 2, t0 = T - .62;
        c.at(Math.max(.05, t0 - .3), null, () => {
          for (let j = 0; j < 5; j++) {
            const h = lightProp('b02hop' + (big ? 'h' : ''), HOP, '#9ad0f0', { px: big ? .19 : .16, depth: 2 }), side = (j - 2) * (big ? 1.25 : 1.1), lag = Math.abs(j - 2) * .03;
            c.kit.add(h, 1.25, (e, k, dt, cam) => {
              const t = e.t, form = ease(clamp01((t - lag) / .3)), q = clamp01((t - .3 - lag) / .9), d = -2 + q * 17, x = o.x + sx * d + cx * side, z = o.z + sz * d + cz * side;
              h.position.set(x, gy(g, x, z, o.y) + (big ? .95 : .8) - (1 - form) * 1.6 + Math.abs(Math.sin(t * 14 + j)) * .08 * (q > 0 ? 1 : 0), z); bill(h, cam);
              setOpacity(h, Math.min(.9, form) * (t > 1.05 ? Math.max(0, (1.25 - t) / .2) : 1));
            });
          }
          if (i === 0) play('sv4_031_form', .8);
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const heavy = h.beu > 2;
          for (const e of foes) { fl(c, chest(e), { color: heavy ? '#ffffff' : '#c8f0ff', r: heavy ? 1.3 : 1, life: .16 }); // (under the HP plates: one draw for all, vfx.js fl)
            if (heavy) c.core.cc(c, e, { k: 'stun', dur: 1, elite: .5, boss: 0 }); }
          const d = 7, P = { x: o.x + sx * d, y: o.y, z: o.z + sz * d };
          c.kit.shock(P, { color: heavy ? '#ffe08a' : '#bfe4ff', r0: 1, r1: heavy ? 7.5 : 5.5, life: .35 });
          if (heavy) { c.kit.runeRing(P, { r: 6, life: .7, color: '#f0c040', spin: 1.2 }); rays(c, { x: P.x, y: P.y + 1.4, z: P.z }, { size: 5, n: 12, pal: { W: '#ffffff', H: '#9ad0f0', E: '#1a2a4a' } }); } // (v4look B: the third rank's clash, one big moment)
          g.shake?.(heavy ? .45 : .18); if (heavy) g.hitstop?.(.07);
          play(heavy ? 'sv4_031_clash' : 'sv4_031_tramp', .9); void i;
        },
      });
    },
    sfx: {
      sv4_031_horn: { rv: .9, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 147], [.15, 196], [.9, 196]], a: .08, d: .9, v: .1, filt: ['lowpass', 1200] }); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 98], [.9, 98]], a: .1, d: .9, v: .06, filt: ['lowpass', 700] }); } },
      sv4_031_form: { rv: .4, f(A, t) { for (let i = 0; i < 5; i++) A.metal(t + i * .04, 600 + i * 40, [1, 2.4], [.12, .05], [.2, .12], .04); } },
      sv4_031_tramp: { rv: .45, f(A, t) { for (let i = 0; i < 3; i++) { A.tone(t + i * .07, { fc: [[0, 90], [.1, 45]], a: .002, d: .12, v: .5 }); A.nz(t + i * .07, { buf: 'brown', type: 'lowpass', f: 500, d: .08, v: .4 }); } A.metal(t, 520, [1, 2.3, 3.6], [.3, .15, .08], [.4, .25, .15], .1); } },
      sv4_031_clash: { rv: .7, f(A, t) { A.metal(t, 440, [1, 2.2, 3.5, 5.1], [.6, .35, .2, .1], [1, .7, .4, .2], .16); A.tone(t, { fc: [[0, 80], [.4, 30]], a: .002, d: .45, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .4, v: .9 }); } },
    },
  },

  // ================================================================================== job 5: Avatar of Ares (crimson, black iron, molten gold)
  // ---- Worldsplitter (STRIKE, 200): one blow that splits the world: a molten rift runs out from her weapon along the ground for
  // 11 m, striking each foe the moment it reaches it (8 at most); it stays open 2 s and burns whoever stands in it
  'SKL-032': {
    e: { fx2d: 'flare', tgt: 'line', range: 11, width: 1.8, cap: 8, los: true, anim: 'smash', pv: 72, dur: .95, el: 'fire', tags: ['physical', 'line', 'heavy', 'burn'],
      hits: [{ at: .45, beu: 3.58, heavy: true }], cc: [{ k: 'stagger', dur: .5, elite: .5, boss: 0 }], dot: { kind: 'burn', n: 3, every: 1, beu: .34, rule: 'refresh' }, cost: 50,
      desc: L('מכה אחת שמבקעת את העולם: בקע של מאגמה רץ מהנשק לאורך האדמה 11 מטרים ופוגע בכל אויב ברגע שהוא מגיע אליו (עד 8). הבקע נשאר פתוח 2 שניות ושורף את מי שעומד בו.', 'One blow that splits the world: a molten rift runs from your weapon along the ground for 11 m and strikes each foe the moment it reaches it (8 at most). It stays open 2 s and burns whoever stands in it.', 'Un golpe que parte el mundo: una grieta de magma corre desde tu arma por el suelo 11 m y golpea a cada enemigo en el instante en que lo alcanza (8 como máximo). Queda abierta 2 s y quema a quien esté en ella.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core, o = c.origin, f = o.f, sx = Math.sin(f), sz = Math.cos(f), LEN = 11, T0 = .45, RUN = .32, hit = new Set(), burnt = new Set();
      play('sv4_032_raise', .8);
      const rift = lightProp('b02rift', RIFT, '#ff7a1a', { px: .25, depth: 1 });
      c.at(T0, 'impact', () => {
        g.shake?.(.4); g.hitstop?.(.05); play('sv4_032_split');
        c.kit.flash(at(p, f, 1, .5), { color: '#ffd090', r: 2, life: .2 });
        lasting(c, c.kit.add(rift, RUN + 2.3, (e, k, dt) => {
          const t = e.t, q = ease(clamp01(t / RUN)), len = .4 + q * (LEN - .4), mid = .8 + len / 2, x = o.x + sx * mid, z = o.z + sz * mid;
          rift.position.set(x, gy(g, x, z, o.y) + .06, z); layFlat(rift, f); rift.scale.set(len / (44 * .25), 1 + Math.sin(t * 20) * .08 * (t > RUN ? 1 : 0), 1);
          if (t > RUN + 1.9) setOpacity(rift, Math.max(0, (RUN + 2.3 - t) / .4));
          // the front: the foes it reaches (once each), the burn on whoever stands in it while it is open
          const reach = .8 + len, sh = { kind: 'line', x: o.x, z: o.z, f, len: reach, w: 1.8, cap: 8, los: false };
          if (t <= RUN + .05 && hit.size < 8) for (const fo of core.targets(sh)) {
            if (hit.has(fo) || hit.size >= 8) continue;
            hit.add(fo); core.strike(c, fo, c.e.hits[0].beu, { heavy: true, from: o }); core.cc(c, fo, { k: 'stagger', dur: .5, elite: .5, boss: 0 }, o); c.kit.flash(chest(fo), { color: '#ffb060', r: 1.2, life: .16 });
          }
          if (t > .1 && t % .25 < dt && t < RUN + 2) for (const fo of core.targets(sh)) if (!burnt.has(fo)) { burnt.add(fo); core.dot(c, fo, c.e.dot); }
          if (t < RUN && t % .04 < dt) { P0.x = o.x + sx * reach; P0.z = o.z + sz * reach; P0.y = gy(g, P0.x, P0.z, o.y) + .2; sparks(g, P0, 4, { colors: ['#ff8a1a', '#ffe070', '#2a0806'], speed: 3, gravity: 9, life: .5, size: .12 }); }
        }), RUN + 2.4);
        c.at(T0 + RUN * .5, null, () => c.kit.groundMark({ x: o.x + sx * 3.5, y: o.y, z: o.z + sz * 3.5 }, { kind: 'gcrack', r: 2.6, color: '#ff5a1a', life: 2.4, rot: f }));
        c.at(T0 + RUN, null, () => { c.kit.groundMark({ x: o.x + sx * 9, y: o.y, z: o.z + sz * 9 }, { kind: 'gcrack', r: 2.6, color: '#ff5a1a', life: 2.2, rot: f }); play('sv4_032_end', .8); });
      });
      c.finish(Math.max(c.e.dur, T0 + RUN + .3));
    },
    sfx: {
      sv4_032_raise: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 300], [.4, 900]], a: .1, d: .3, v: .2 }); A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.4, 70]], a: .1, d: .35, v: .08, filt: ['lowpass', 400] }); } },
      sv4_032_split: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 75], [.6, 25]], a: .002, d: .6, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1300, d: .55, v: 1 }); A.crk(t + .02, .4, [120, 10], .4, 2400); A.nz(t + .05, { type: 'highpass', fc: [[0, 1500], [.5, 600]], a: .01, d: .45, v: .18 }); } },
      sv4_032_end: { rv: .4, f(A, t) { A.crk(t, .2, [60, 20], .25, 1400, 'bandpass'); A.nz(t, { type: 'highpass', f: 1200, d: .6, v: .12 }); } },
    },
  },

  // ---- Titan's Sentence (STRIKE, 206): a god-forged hammer forms in her hands; she swings it over her head in one great arc and
  // brings it down on the foe before her, a judgment that falls hardest on the mighty: 60% more on a boss or an elite
  'SKL-034': {
    e: { fx2d: 'flare', tgt: 'melee', range: 3.6, arc: 1.3, cap: 1, los: true, anim: 'smash', pv: 73, dur: 1.1, el: 'earth', tags: ['physical', 'single', 'heavy', 'boss'],
      hits: [{ at: .7, beu: 4.21, heavy: true }], cc: [{ k: 'stagger', dur: .6, elite: .5, boss: 0 }], cost: 36,
      desc: L('פטיש אלים נוצר בידיים, מונף מעל הראש בקשת אחת גדולה ומונחת על האויב שלפנים: גזר דין שנופל הכי חזק על החזקים, 60% יותר נזק לבוס או לאויב עילית.', 'A god-forged hammer forms in your hands, is swung over your head in one great arc and brought down on the foe before you: a sentence that falls hardest on the mighty, 60% more damage to a boss or an elite.', 'Un martillo forjado por los dioses se forma en tus manos, describe un gran arco sobre tu cabeza y cae sobre el enemigo ante ti: una sentencia que cae con más fuerza sobre los poderosos, un 60 % más de daño a un jefe o un élite.') },
    run(c) {
      const g = c.g, p = c.p, f0 = p.facing;
      const tg = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: f0, r: 3.9, arc: 1.3, cap: 1 })[0] || null;
      const mighty = !!tg && (tg.boss || tg.T?.boss || tg.T?.bossScale || tg.elite || tg.leader);
      if (mighty) c.k *= 1.6;
      play('sv4_034_forge', .8);
      const hm = lightProp('b02hammer', HAMMER, '#ffa040', { px: .17, depth: 4 }), half = 20 * .17 / 2;
      c.kit.add(hm, 1.15, (e) => {
        const t = e.t, form = clamp01(t / .2), sw = t < .45 ? -.65 * ease(clamp01(t / .45)) : -.65 + 2.62 * clamp01((t - .45) / .25) ** 2, th = Math.min(1.97, sw), f = p.facing;
        const ax = Math.sin(f) * Math.sin(th), ay = Math.cos(th), az = Math.cos(f) * Math.sin(th), d = half + .15;
        hm.position.set(p.pos.x + ax * d, p.pos.y + 1.35 + ay * d, p.pos.z + az * d); hm.rotation.set(th, f, 0); hm.scale.setScalar(.5 + form * .5);
        setOpacity(hm, t < .2 ? form : t > .95 ? Math.max(0, (1.15 - t) / .2) : 1);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const T = foes[0], P = T ? { x: T.pos.x, y: T.pos.y, z: T.pos.z } : at(p, f0, 3, 0);
          c.kit.groundMark(P, { kind: 'sigil', r: 2.2, color: mighty ? '#ffcf4a' : '#ff5a2a', life: 1.6, grow: .06 });
          c.kit.flash({ x: P.x, y: P.y + .8, z: P.z }, { color: mighty ? '#ffffff' : '#ffd090', r: mighty ? 3 : 2.3, life: .22 });
          sparks(g, { x: P.x, y: P.y + .5, z: P.z }, 22, { colors: ['#ff3a1a', '#ffd04a', '#4a4450'], speed: 6.5, gravity: 11, life: .8, size: .14 });
          if (T && mighty) g.floatAt?.(T.pos, L('גזר דין!', 'Sentenced!', '¡Sentenciado!'), 'crit', 2.8);
          g.shake?.(.5); if (T) g.hitstop?.(mighty ? .1 : .07);
          play(T ? 'sv4_034_fall' : 'sv4_001_miss');
        },
      });
    },
    sfx: {
      sv4_034_forge: { rv: .4, f(A, t) { A.metal(t, 180, [1, 2.1, 3.3], [.3, .2, .1], [.6, .4, .3], .08); A.nz(t + .3, { type: 'bandpass', q: .8, fc: [[0, 300], [.35, 900]], a: .1, d: .2, v: .25 }); } },
      sv4_034_fall: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 100], [.5, 30]], a: .002, d: .5, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1000, d: .45, v: 1 }); A.metal(t, 220, [1, 2.76, 4.1, 6.3], [.6, .4, .25, .12], [1.5, 1, .6, .3], .18); } },
    },
  },

  // ---- Spear of Dawn (STRIKE, 213): she thrusts and holds; a lance of dawn light 9 m long springs from her weapon and stays, rose
  // at her hand to white at its point; it strikes every foe on it four times as the sun rises along it, the last blow driving them
  // back. She stands rooted while it burns
  'SKL-035': {
    e: { fx2d: 'flare', tgt: 'line', range: 9, width: 1.3, cap: 5, los: true, anim: 'charge', pv: 70, dur: 1.0, el: 'celestial', tags: ['physical', 'line', 'combo', 'spear'],
      hits: [{ at: .3, beu: .81, n: 3, every: .13 }, { at: .72, beu: 1.84, heavy: true }], cost: 44,
      desc: L('דקירה ועמידה: רומח של אור השחר באורך 9 מטרים יוצא מהנשק ונשאר, ורוד ליד היד ולבן בקצה. הוא פוגע ארבע פעמים בכל אויב שעליו (עד 5) כשהשמש עולה לאורכו, והמכה האחרונה הודפת אותם. בזמן הזה הדמות לא זזה.', 'You thrust and hold: a lance of dawn light 9 m long springs from your weapon and stays, rose at your hand and white at its point. It strikes every foe on it four times (5 at most) as the sun rises along it, and the last blow drives them back. Meanwhile you stand rooted.', 'Atacas y sostienes: una lanza de luz del alba de 9 m brota de tu arma y se queda, rosa junto a la mano y blanca en la punta. Golpea cuatro veces a cada enemigo sobre ella (5 como máximo) mientras el sol sube por ella, y el último golpe los hace retroceder. Mientras tanto no te mueves.') },
    run(c) {
      const g = c.g, p = c.p, f = c.origin.f;
      play('sv4_035_dawn', .8);
      const ln = lightProp('b02lance', LANCE, '#ffb070', { px: .19, depth: 1, lift: .12 }), LEN = 48 * .19;
      let pulse = 0;
      c.kit.add(ln, .98, (e, k, dt) => {
        const t = e.t, grow = ease(clamp01((t - .2) / .08)), len = Math.max(.01, grow) * LEN, P = at(p, f, .5 + len / 2, 1.2);
        ln.position.set(P.x, P.y, P.z); along(ln, f, SKY); pulse = Math.max(0, pulse - dt * 6);
        ln.scale.set(Math.max(.01, grow), 1 + pulse * .9, 1 + pulse * .9); setOpacity(ln, t < .2 ? 0 : t > .84 ? Math.max(0, (.98 - t) / .14) : 1);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          pulse = 1; const last = !!h.heavy;
          for (const e of foes) { c.kit.flash(chest(e, 1.2), { color: last ? '#ffffff' : i === 0 ? '#ff9ab0' : i === 1 ? '#ffc080' : '#ffe8a0', r: last ? 1.4 : .9, life: .14 }); if (last) c.core.cc(c, e, { k: 'push', amt: 2.2, elite: .5, boss: 0 }, p.pos); }
          if (last) { c.kit.flash(at(p, f, 9.2, 1.2), { color: '#fffbe0', r: 2.4, life: .24 }); g.hitstop?.(foes.length ? .05 : 0); }
          play(last ? 'sv4_035_noon' : 'sv4_035_beat', .7 + (last ? .3 : i * .1));
        },
      });
    },
    sfx: {
      sv4_035_dawn: { rv: .5, f(A, t) { A.tone(t + .18, { w: 'triangle', fc: [[0, 392], [.8, 784]], a: .05, d: .8, v: .07 }); A.nz(t + .18, { type: 'bandpass', q: 2, fc: [[0, 1200], [.8, 4000]], a: .1, d: .7, v: .1 }); } },
      sv4_035_beat: { rv: .2, f(A, t) { A.metal(t, 1568, [1, 2.4], [.18, .08], [.2, .12], .06); A.nz(t, { type: 'bandpass', q: 2, f: 2400, d: .05, v: .2 }); } },
      sv4_035_noon: { rv: .5, f(A, t) { A.metal(t, 1046, [1, 2, 3, 4.2], [.4, .25, .15, .08], [.8, .6, .4, .2], .12); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .2, v: .6 }); } },
    },
  },

  // ---- Final Bastion (STRIKE, 221): she plants a wall of black iron shields before her and braces (blows from the front lose half
  // while it stands), then breaks it into an attack: the shields burst forward in a fan, striking every foe ahead and driving it back
  'SKL-038': {
    e: { fx2d: 'flare', tgt: 'cone', range: 5, arc: 1.7, cap: 6, los: true, anim: 'aegis', pv: 71, dur: 1.45, el: 'earth', tags: ['physical', 'cleave', 'defense', 'heavy'],
      hits: [{ at: 1.15, beu: 3.91, heavy: true }], cc: [{ k: 'push', amt: 2.4, elite: .5, boss: 0 }], cost: 48,
      desc: L('חומת מגני ברזל שחורים ננעצת לפנים (מכות מלפנים מאבדות חצי מהנזק כל עוד היא עומדת), ואז נשברת להתקפה: המגנים מתפרצים קדימה במניפה, פוגעים בכל אויב שלפנים (עד 6) ודוחפים אותו אחורה.', 'You plant a wall of black iron shields before you (blows from the front lose half their damage while it stands), then break it into an attack: the shields burst forward in a fan, strike every foe ahead (6 at most) and drive it back.', 'Plantas un muro de escudos de hierro negro ante ti (los golpes de frente pierden la mitad de su daño mientras se mantiene) y luego lo rompes en un ataque: los escudos salen disparados en abanico, golpean a todo enemigo de enfrente (6 como máximo) y lo hacen retroceder.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_038_plant', .9);
      const wall = lightProp('b02iwall', IWALL, '#d04a3a', { px: .15, depth: 3 });
      const ent = c.kit.add(wall, 1.15, (e) => {
        const t = e.t, up = ease(clamp01(t / .18)), P = at(p, p.facing, 1.25, .1 + up * .62); wall.position.set(P.x, P.y, P.z); wall.rotation.set(0, p.facing, 0);
        const sh = t > .95 ? Math.sin(t * 90) * .04 : 0; wall.position.x += sh; wall.scale.set(1, up, 1); // (it shudders just before it breaks)
      });
      let flash = 0;
      hurtMods(g).list.push({ until: (g.time || 0) + 1.15, ent, fn: (a, from) => {
        if (!inFront(p, from, 1.2)) return a;
        if ((g.time || 0) - flash > .25) { flash = g.time || 0; c.kit.flash(at(p, p.facing, 1.3, .9), { color: '#ff8a5a', r: .8, life: .12 }); play('sv4_038_block', .7); }
        return a * .5;
      } });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = p.facing;
          for (let i = 0; i < 5; i++) {
            const a = f + (i - 2) * .32, s = lightProp('b02ishield', ISHIELD, '#d04a3a', { px: .15, depth: 3 }), x0 = p.pos.x + Math.sin(f) * 1.25 + Math.cos(f) * (i - 2) * .55, z0 = p.pos.z + Math.cos(f) * 1.25 - Math.sin(f) * (i - 2) * .55, y0 = p.pos.y + .7;
            c.kit.add(s, .34, (e) => { const q = ease(clamp01(e.t / .2)), d = q * 4.2; s.position.set(x0 + Math.sin(a) * d, y0 + Math.sin(q * PI) * .4, z0 + Math.cos(a) * d); s.rotation.set(-q * 1.2, a, (i - 2) * q * .6); setOpacity(s, e.t < .24 ? 1 : Math.max(0, (.34 - e.t) / .1)); });
          }
          c.kit.flash(at(p, f, 1.4, .8), { color: '#ffb080', r: 2, life: .18 });
          c.kit.shock(at(p, f, 2.2, 0), { color: '#ff6a3a', r0: .6, r1: 3.6, life: .3 });
          struck(c, foes, '#ffd0a0', 1.1);
          g.shake?.(.35); if (foes.length) g.hitstop?.(.06);
          play('sv4_038_burst');
        },
      });
    },
    sfx: {
      sv4_038_plant: { rv: .3, f(A, t) { for (let i = 0; i < 5; i++) A.metal(t + .05 + i * .02, 240 + i * 25, [1, 2.2], [.2, .1], [.4, .25], .07); A.nz(t + .05, { buf: 'brown', type: 'lowpass', f: 600, d: .25, v: .7 }); } },
      sv4_038_block: { rv: .2, f(A, t) { A.metal(t, 520, [1, 2.3, 3.4], [.35, .2, .1], [.3, .2, .1], .08); } },
      sv4_038_burst: { rv: .5, f(A, t) { A.crk(t, .2, [200, 60], .3, 2600); A.metal(t + .02, 360, [1, 2.4, 3.7], [.5, .3, .15], [.6, .4, .25], .14); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .3, v: .9 }); } },
    },
  },

  // ---- Godblood Armor (BUFF, 230): the ichor of the gods rises round her in three golden streams and floods her armour; for 12 s
  // it glows from within: 20% less damage taken and 10% more power
  'SKL-033': {
    e: { tgt: 'self', anim: 'cast', pv: 71, dur: .75, el: 'fire', tags: ['buff', 'defense', 'offense'], buff: { guard: .2, power: .1, dur: 12, group: 'godblood', rank: 2 }, cost: 48, cd: 36,
      desc: L('דם האלים עולה סביבך בשלושה זרמי זהב ומציף את השריון: 12 שניות של שריון זוהר, 20% פחות נזק שמתקבל ו-10% יותר עוצמה.', 'The ichor of the gods rises round you in three golden streams and floods your armour: 12 s of glowing armour, 20% less damage taken and 10% more power.', 'El icor de los dioses asciende a tu alrededor en tres corrientes doradas e inunda tu armadura: 12 s de armadura resplandeciente, un 20 % menos de daño recibido y un 10 % más de poder.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_033_rise', .8);
      for (let i = 0; i < 3; i++) {
        const s = lightProp('b02ichor', ICHOR, '#ffc040', { px: .16, depth: 2 }), a0 = i * TAU / 3;
        c.kit.add(s, .62, (e, k) => { const a = a0 + e.t * 7, r = 1.3 * (1 - ease(k)) + .25; s.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + .2 + ease(k) * 1.5, p.pos.z + Math.cos(a) * r); s.rotation.set(0, a + PI / 2, .3); setOpacity(s, k < .8 ? 1 : (1 - k) / .2); });
      }
      runStd(c, { buffAt: .5, buff(c) {
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#ffe070', r: 2, life: .22 });
        lasting(c, c.kit.core({ x: p.pos.x, y: p.pos.y + 1.25, z: p.pos.z }, { color: '#ffb030', r: .3, life: 12, upd: (e) => {
          const beat = .5 + .5 * Math.sin(e.t * 3.2), o = e.obj; o.position.set(p.pos.x, p.pos.y + 1.25, p.pos.z); o.scale.setScalar((1.6 + beat * .35) * (e.t > 11.5 ? (12 - e.t) / .5 : 1));
        } }), 12);
        sparks(g, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, 12, { colors: ['#ffe070', '#ffb030', '#d04010'], speed: 2.4, gravity: 3, life: .7, size: .1 });
        play('sv4_033_flood');
      } });
    },
    sfx: {
      sv4_033_rise: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 300], [.5, 1400]], a: .2, d: .3, v: .2 }); A.crinkle(t + .1, .5, .25, 1800, 1); } },
      sv4_033_flood: { rv: .7, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 196], [.6, 294]], a: .02, d: .7, v: .08 }); A.metal(t, 392, [1, 2.01, 3.02], [.3, .2, .1], [1, .7, .5], .08); A.tone(t, { fc: [[0, 90], [.3, 50]], a: .002, d: .3, v: .4 }); } },
    },
  },

  // ---- Bloodless Victory (BUFF, 238): a victor's laurel crowns her for 15 s; every foe that falls near her (12 m) while she wears
  // it heals her 8% of her health and her allies near her (8 m) 4%; the laurel blooms each time
  'SKL-036': {
    e: { tgt: 'self', anim: 'heal', pv: 70, dur: .6, el: 'nature', tags: ['buff', 'heal', 'party'], buff: { dur: 15, group: 'victory', rank: 1 }, cost: 42, cd: 40,
      desc: L('זר ניצחון על הראש ל-15 שניות: כל אויב שנופל בקרבתך (12 מטרים) בזמן הזה מרפא אותך ב-8% מהבריאות, ואת בני החבורה הקרובים (8 מטרים) ב-4%. הזר פורח בכל פעם מחדש.', 'A victor\'s laurel crowns you for 15 s: every foe that falls near you (12 m) meanwhile heals you 8% of your health and the allies near you (8 m) 4%. The laurel blooms each time.', 'Un laurel de vencedor te corona durante 15 s: cada enemigo que cae cerca de ti (12 m) mientras tanto te cura un 8 % de tu salud y a los aliados cercanos (8 m) un 4 %. El laurel florece cada vez.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_036_crown', .8);
      runStd(c, { buffAt: .3, buff(c) {
        const lr = lightProp('b02laurel', LAUREL, '#a8e070', { px: .075, depth: 2 }); let bloom = 0;
        const ent = lasting(c, c.kit.add(lr, 15, (e, k, dt, cam) => {
          bloom = Math.max(0, bloom - dt * 2.5); lr.position.set(p.pos.x, p.pos.y + 2.35 + Math.sin(e.t * 2) * .05 + bloom * .2, p.pos.z); bill(lr, cam);
          lr.scale.setScalar(1 + bloom * .7); setOpacity(lr, Math.min(1, e.t * 5) * (e.t > 14.5 ? (15 - e.t) / .5 : .9));
        }), 15);
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 2.3, z: p.pos.z }, { color: '#d8ffd0', r: 1.2, life: .2 });
        killMods(g).list.push({ until: (g.time || 0) + 15, ent, fn: (e) => {
          if (!e?.pos || flat(e.pos, p.pos) > 12 || p.dead) return;
          const H = g.hero; if (H?.maxHp) { const add = H.maxHp * .04, room = H.maxHp - H.hp; H.hp = Math.min(H.maxHp, H.hp + add); if (room > 0) g.floatAt?.(p.pos, Math.max(1, Math.round(Math.min(add, room))), 'heal', 2.2); }
          partyHeal(g, { pct: .04, time: 1, every: 1, r: 8 });
          bloom = 1; c.kit.raw.flash({ x: p.pos.x, y: p.pos.y + 2.3, z: p.pos.z }, { color: '#b8ffb0', r: 1.4, life: .22 });
          P0.x = p.pos.x; P0.y = p.pos.y + 1.2; P0.z = p.pos.z; sparks(g, P0, 8, { colors: ['#8ae08a', '#ffffff', '#f0c040'], speed: 1.4, gravity: -2, life: .7, size: .08 });
          play('sv4_036_bloom', .8);
        } });
      } });
    },
    sfx: {
      sv4_036_crown: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 900], [.4, 2400]], a: .1, d: .3, v: .12 }); A.tone(t + .2, { w: 'triangle', fc: [[0, 523], [.3, 659]], a: .02, d: .4, v: .05 }); } },
      sv4_036_bloom: { rv: .5, f(A, t) { for (const [i, f] of [659, 784, 988].entries()) A.tone(t + i * .05, { w: 'triangle', f, a: .005, d: .3, v: .05 }); A.crinkle(t, .3, .2, 3000, .8); } },
    },
  },

  // ---- Crimson Constellation (AOE, 244): crimson war stars kindle over up to 6 foes round her and link into a constellation; one by
  // one they burst, each striking its foe and those beside it, and as the last goes the whole figure flares once more
  'SKL-037': {
    e: { fx2d: 'flare', tgt: 'around', radius: 9, cap: 6, los: true, anim: 'prophecy', pv: 71, dur: 1.4, el: 'fire', tags: ['aoe', 'mark', 'signature'],
      hits: [{ at: .7, beu: 2.03 }, { at: 1.3, beu: .76 }], cost: 52,
      desc: L('כוכבי מלחמה ארגמניים נדלקים מעל עד 6 אויבים סביבך (9 מטרים) ומתחברים למזל: אחד אחרי השני הם מתפוצצים, כל אחד פוגע באויב שלו ובמי שלידו, וכשהאחרון מתפוצץ כל הצורה מבזיקה שוב ופוגעת בכולם.', 'Crimson war stars kindle over up to 6 foes round you (9 m) and link into a constellation: one by one they burst, each striking its foe and those beside it, and as the last one goes the whole figure flares once more and strikes them all.', 'Estrellas de guerra carmesí se encienden sobre hasta 6 enemigos a tu alrededor (9 m) y se unen en una constelación: una a una estallan, cada una golpea a su enemigo y a los de al lado, y al estallar la última toda la figura destella otra vez y los golpea a todos.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core, o = c.origin;
      play('sv4_037_kindle', .8);
      const foes = core.targets({ kind: 'circle', x: o.x, z: o.z, r: 9, cap: 6 });
      // with no foe in reach the stars still kindle, on three points ahead (the look; nothing to strike)
      const spots = foes.length ? foes.map((e) => e) : [0, 1, 2].map((i) => ({ pos: at(p, o.f + (i - 1) * .7, 4.5, 0), T: { height: 1.2 }, ghost: true }));
      const n = spots.length, stars = [], hitSet = new Set();
      spots.forEach((F, i) => {
        const s = lightProp('b02star', STAR, '#ff4a4a', { px: .1, depth: 2 }), t0 = .18 + i * .06, tBurst = .7 + i * .1; stars.push(s);
        c.kit.add(s, 1.32, (e, k, dt, cam) => {
          const t = e.t, H = (F.T?.height || 1.8) + .45, on = clamp01((t - t0) / .12), burst = t > tBurst ? clamp01((t - tBurst) / .14) : 0;
          s.position.set(F.pos.x, F.pos.y + H, F.pos.z); bill(s, cam); s.rotation.z = t * 1.5;
          s.scale.setScalar(on * (1 + burst * 1.4)); setOpacity(s, burst > 0 ? Math.max(0, 1 - burst) * .9 + (t > 1.18 ? .6 * clamp01((t - 1.18) / .05) * (1.32 - t) / .14 : 0) : on);
        });
        c.at(tBurst, i ? null : 'impact', () => {
          const P = { x: F.pos.x, y: F.pos.y + 1, z: F.pos.z };
          c.kit.flash(P, { color: '#ff5a5a', r: 1.6, life: .18 }); c.kit.shock(F.pos, { color: '#ff3a3a', r0: .3, r1: 1.9, life: .3 });
          if (!F.ghost) for (const e of core.targets({ kind: 'circle', x: F.pos.x, z: F.pos.z, r: 1.8, cap: 3, los: false })) if (!hitSet.has(e)) { hitSet.add(e); core.strike(c, e, c.e.hits[0].beu, { from: F.pos }); }
          play('sv4_037_burst', .65 + i * .06);
        });
      });
      // the links (one thin crimson thread between each star and the next), drawn once all have kindled
      if (n > 1) for (let i = 0; i < n - 1 + (n > 2 ? 1 : 0); i++) {
        const A = spots[i], B = spots[(i + 1) % n], ln = lightProp('b02link', LINK, '#ff7a6a', { px: .08, depth: 1, lift: .12 });
        c.kit.add(ln, 1.32, (e) => {
          const t = e.t, on = clamp01((t - .45) / .12), ha = (A.T?.height || 1.8) + .45, hb = (B.T?.height || 1.8) + .45;
          const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d = Math.hypot(dx, dz) || .01;
          ln.position.set((A.pos.x + B.pos.x) / 2, (A.pos.y + ha + B.pos.y + hb) / 2, (A.pos.z + B.pos.z) / 2); along(ln, Math.atan2(dx, dz), SKY);
          ln.scale.set(on * d / (16 * .08), 1 + (t > 1.18 ? 2 : 0), 1); setOpacity(ln, t < .7 + i * .1 ? on : t > 1.18 ? (1.32 - t) / .14 : .45);
        });
      }
      // the whole figure flares: every foe of it, once more
      c.at(1.3, null, () => {
        for (const F of spots) if (!F.ghost && alive(F)) { core.strike(c, F, c.e.hits[1].beu, { from: o }); c.kit.flash(chest(F, 1.4), { color: '#ffd0d0', r: 1.1, life: .16 }); }
        g.shake?.(.25); play('sv4_037_flare');
      });
      c.finish(c.e.dur);
    },
    sfx: {
      sv4_037_kindle: { rv: .6, f(A, t) { for (let i = 0; i < 4; i++) A.tone(t + .15 + i * .06, { w: 'triangle', f: 880 * (1 + i * .25), a: .005, d: .25, v: .04 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1200], [.5, 3000]], a: .1, d: .35, v: .08 }); } },
      sv4_037_burst: { rv: .35, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .14, v: .7 }); A.metal(t, 700, [1, 2.4], [.25, .12], [.25, .15], .07); A.tone(t, { fc: [[0, 160], [.12, 70]], a: .002, d: .12, v: .35 }); } },
      sv4_037_flare: { rv: .6, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.4, 1200]], a: .005, d: .4, v: .2 }); A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.4, 110]], a: .005, d: .4, v: .06, filt: ['lowpass', 1500] }); } },
    },
  },

  // ---- Ares Unchained (ULTIMATE III, 250): the chains round her break and Ares himself rises behind her, a war helm the height of a
  // temple; his ring of war is marked round her (7 m), his host's spectral blades rain on everything in it eight times, and at last
  // his spear falls in the centre: a heavy blow that stuns and throws the foes up. Ares' might stays in her: 20% more power for 8 s
  'SKL-039': {
    e: { tgt: 'around', radius: 7, cap: 12, los: true, tele: true, anim: 'ult', pv: 71, dur: 3.4, el: 'fire', tags: ['physical', 'aoe', 'ultimate', 'summon'], ult: true,
      hits: [{ at: 1.2, beu: .5, n: 8, every: .2 }, { at: 3.0, beu: 4.0, heavy: true }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 250, cd: 120,
      desc: L('השלשלאות סביבך נשברות וארס עצמו עולה מאחוריך, קסדת מלחמה בגובה מקדש: מעגל המלחמה שלו מסומן סביבך (7 מטרים), להבי הרוחות של צבאו נוחתים על כל מי שבתוכו שמונה פעמים, ולבסוף החנית שלו נופלת במרכז: מכה כבדה שמהממת ומעיפה את האויבים (עד 12). העוצמה של ארס נשארת: 20% יותר עוצמה למשך 8 שניות.', 'The chains round you break and Ares himself rises behind you, a war helm the height of a temple: his ring of war is marked round you (7 m), his host\'s spectral blades rain on everyone inside it eight times, and at last his spear falls in the centre: a heavy blow that stuns and throws the foes up (12 at most). Ares\' might stays in you: 20% more power for 8 s.', 'Las cadenas a tu alrededor se rompen y el propio Ares se alza tras de ti, un yelmo de guerra alto como un templo: su anillo de guerra se marca a tu alrededor (7 m), las espadas espectrales de su hueste caen ocho veces sobre todos los que estén dentro, y al final su lanza cae en el centro: un golpe pesado que aturde y lanza por los aires a los enemigos (12 como máximo). El poder de Ares se queda en ti: un 20 % más de poder durante 8 s.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core, o = c.origin, C = { x: o.x, y: o.y, z: o.z };
      play('sv4_039_strain', 1);
      // the chains round her, then broken
      const ch = lightProp('b02chains', CHAINS, '#c0b0b0', { px: .12, depth: 2 });
      c.kit.add(ch, .95, (e) => { const t = e.t; ch.position.set(p.pos.x, p.pos.y + .9 + Math.sin(t * 30) * .03 * t, p.pos.z); layFlat(ch, t * .3); ch.scale.setScalar(1 - t * .12); if (t > .85) setOpacity(ch, (.95 - t) / .1); });
      c.at(.9, null, () => {
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#ffd0b0', r: 2.4, life: .2 });
        sparks(g, { x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }, 20, { colors: ['#9a9aa6', '#3a3a44', '#ff6a3a'], speed: 6, gravity: 9, life: .8, size: .12 });
        g.shake?.(.3); play('sv4_039_break');
      });
      // Ares rises behind her and watches the whole fight
      const hm = lightProp('b02aresHelm', HELM_LIT, '#ff4a2a', { px: .27, depth: 3 });
      c.kit.add(hm, 3.45, (e, k, dt, cam) => {
        // (behind her as the camera sees it, so he towers over the fight and never stands between the camera and her)
        let bx = 0, bz = 1; if (cam) { bx = p.pos.x - cam.position.x; bz = p.pos.z - cam.position.z; const d = Math.hypot(bx, bz) || 1; bx /= d; bz /= d; }
        const t = e.t, up = ease(clamp01((t - .3) / .7)); hm.position.set(p.pos.x + bx * 2.4, p.pos.y - 1.5 + up * 4.4, p.pos.z + bz * 2.4); bill(hm, cam);
        const roar = t > 2.95 && t < 3.15 ? 1 : 0; hm.scale.setScalar(.7 + up * .3 + roar * .08);
        setOpacity(hm, (t < .3 ? 0 : Math.min(.82, (t - .3) * 2)) * (t > 3.15 ? Math.max(0, (3.45 - t) / .3) : 1));
      });
      // the host's blades: two a volley, on the foes inside (else on the ground), falling point down
      let vol = 0;
      const drop = (x, z, big) => {
        const s = lightProp('b02blade', BLADE, '#ff6a5a', { px: big ? .2 : .17, depth: 2, lift: .12 }), y0 = gy(g, x, z, C.y), tilt = (vol % 3 - 1) * .2;
        c.kit.add(s, .42, (e, k, dt, cam) => { const q = clamp01(e.t / .16); s.position.set(x, y0 + .7 + (1 - q * q) * 6, z); bill(s, cam); s.rotateZ(tilt); setOpacity(s, e.t < .3 ? 1 : Math.max(0, (.42 - e.t) / .12)); });
      };
      runStd(c, {
        telegraph(c, pt) { lasting(c, c.kit.telegraph(C, { r: 7, life: 3.0, color: '#ff3a1a' }), 3.1); },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) {
            vol++;
            for (let j = 0; j < 2; j++) {
              const F = foes.length ? foes[(i * 2 + j) % foes.length] : null, a = (i * 2 + j) * 2.4, r = 1.5 + ((i * 5 + j * 3) % 5);
              const x = F ? F.pos.x : C.x + Math.sin(a) * r, z = F ? F.pos.z : C.z + Math.cos(a) * r; drop(x, z, false);
            }
            c.at(c.t + .16, null, () => { for (const e of foes) fl(c, chest(e, 1), { color: '#ff7a5a', r: .8, life: .12 }); }); // (under the HP plates: one draw for all, vfx.js fl)
            play('sv4_039_rain', .55 + (i % 3) * .1); return;
          }
          // the spear of Ares in the centre
          for (const e of foes) c.core.cc(c, e, { k: 'stun', dur: 1.2, elite: .5, boss: 0 });
          const sp = lightProp('b02aresSpear', JSPEAR, '#ff5a2a', { px: .2, depth: 3, lift: .12 }), y0 = gy(g, C.x, C.z, C.y);
          c.kit.add(sp, .5, (e) => { sp.position.set(C.x, y0 + 2.6, C.z); sp.rotation.set(0, o.f, -PI / 2); setOpacity(sp, e.t < .3 ? 1 : Math.max(0, (.5 - e.t) / .2)); });
          c.kit.wall(C, { color: '#ff6a2a', r0: .8, r1: 7.5, h: 2, layers: 3, life: .55 });
          c.kit.groundMark(C, { kind: 'gcrack', r: 5.5, color: '#ff4a1a', life: 2.6 });
          c.kit.runeRing(C, { r: 7.5, life: .8, color: '#ff8a3a', spin: 1.4 }); rays(c, { x: C.x, y: C.y + 2, z: C.z }, { size: 6, n: 14, pal: { W: '#fff0d0', H: '#ff5a2a', E: '#3a0806' } }); // (v4look B: Ares' spear, the one big moment)
          c.kit.flash({ x: C.x, y: C.y + 1.6, z: C.z }, { color: '#fff0d0', r: 6, life: .3 });
          sparks(g, { x: C.x, y: C.y + 1, z: C.z }, 28, { colors: ['#ff3a1a', '#ffcf4a', '#1c1418'], speed: 8, gravity: 9, life: 1.1, size: .16 });
          core.buff(c, { power: .2, dur: 8, group: 'ares', rank: 3 }, L('ארס המשוחרר', 'Ares Unchained', 'Ares desencadenado'));
          g.flash?.(.14, '#ffb090'); g.shake?.(.65); g.hitstop?.(.1); play('sv4_039_spear');
        },
      });
    },
    sfx: {
      sv4_039_strain: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 41], [.9, 62]], a: .2, d: .7, v: .14, filt: ['lowpass', 400] }); for (let i = 0; i < 6; i++) A.metal(t + i * .12, 700 + i * 60, [1, 2.3], [.08, .04], [.1, .06], .04); } },
      sv4_039_break: { rv: .6, f(A, t) { A.crinkle(t, .4, .5, 3200, 1.4); A.metal(t, 900, [1, 2.4, 3.9], [.4, .2, .1], [.4, .25, .15], .1); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 98], [1.2, 73]], a: .05, d: 1.2, v: .1, filt: ['lowpass', 800] }); } },
      sv4_039_rain: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 3000], [.14, 1000]], a: .005, d: .14, v: .22 }); A.metal(t + .14, 1180, [1, 2.5], [.2, .08], [.15, .1], .05); } },
      sv4_039_spear: { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 95], [.8, 25]], a: .002, d: .8, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1300, d: .7, v: 1 }); A.metal(t, 330, [1, 1.5, 2.3, 3.4], [.6, .4, .25, .12], [1.4, 1, .7, .4], .16); A.crk(t + .03, .5, [140, 12], .4, 2200); } },
    },
  },
};
