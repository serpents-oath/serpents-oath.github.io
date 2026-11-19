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
import { audio } from '../../audio.js';
import { shield, partyHeal } from '../prims.js';
import { stick, lasting, hurtMods, inFront, glowArc, glowBeam, glowWall, glowBurst, glowSparks, glowSmoke, glowRing, glowDot, glowStreak } from '../vfx.js';
import { mote, beat, pop } from './b01.js';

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

// ------------------------------------------------------------------------------------------------ the soft-glow look (Phase C)
// Roy 18.11, option 2 (docs/skills-rework.md §9): no props, no masks. The top of the warrior's road drawn with glow.js (via
// ../vfx.js): job 4 marble-white, gold and sky light, job 5 crimson and molten gold; grander than job 3 by layers (bursts with rays,
// smoke, held walls, beams), not by more pieces. A light that rides a moving thing (a thrown spear, a hoplite host, a brand, Ares'
// eyes) is a stream of soft glows (b01.js mote) into the one shared particle draw.
const MARBLE = '#f0e6cc', GOLD = '#f0c040', SKYB = '#9ad0f0', CRIMSON = '#ff3a2a', MOLTEN = '#ff7a1a';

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

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ================================================================================== job 4: Olympian Warlord (marble, gold, sky)
  // ---- Crater Maker (STRIKE, 150): she drives her weapon into the ground before her and it caves in: a crater opens, the foes
  // round it are dragged into the hollow and struck, and its broken rim holds those inside slowed for 3 s
  'SKL-030': {
    e: { tgt: 'point', range: 3.2, radius: 2.4, cap: 6, los: true, anim: 'smash', pv: 70, dur: .85, el: 'earth', tags: ['physical', 'aoe', 'heavy', 'zone'],
      hits: [{ at: .42, beu: 2.99, heavy: true }], cc: [{ k: 'pull', amt: 1.6, center: true, elite: .5, boss: 0 }], cost: 40,
      desc: L('הנשק ננעץ באדמה שלפנים והיא קורסת למכתש: האויבים סביבו (עד 6) נגררים פנימה ונפגעים, ושפת המכתש מאטה את מי שבתוכו למשך 3 שניות.', 'Your weapon is driven into the ground before you and it caves into a crater: the foes round it (6 at most) are dragged into the hollow and struck, and its rim slows whoever is inside for 3 s.', 'Clavas el arma en el suelo ante ti y se hunde en un cráter: los enemigos alrededor (6 como máximo) son arrastrados al hueco y golpeados, y su borde ralentiza a quien quede dentro durante 3 s.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_030_heave', .8);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const P = { x: ctr.x, y: gy(g, ctr.x, ctr.z, ctr.y), z: ctr.z };
          // the ground caves in: a burst of marble light and dust, the hollow cracked, and its broken rim glowing round it for 3 s
          // (soft glows on the rim, streamed), holding those inside slowed
          pop(c, { x: P.x, y: P.y + .6, z: P.z }, '#f0c070', 1.3); glowBurst(c, { x: P.x, y: P.y + .5, z: P.z }, { color: '#f0d8a0', size: 2.2, r: 2.6, n: 18, speed: 6, rays: 8 });
          glowSmoke(c, P, { n: 5, r: 2.2, color: '#b0a690', warm: '#d8ccb0', size: .7, rise: .5 });
          c.kit.wall(P, { color: '#e8d4a8', r0: .6, r1: 2.6, h: .35, life: .35, light: false }); // (the ground thrown up round the hollow)
          lasting(c, c.kit.groundMark(P, { kind: 'crack', r: 2.5, color: '#d8c8a0', life: 3.2, grow: .05 }), 3.2);
          const st = { a: 0 };
          lasting(c, c.kit.add(null, 3.2, (e, k, dt) => {
            const t = e.t, op = t > 2.8 ? Math.max(0, (3.2 - t) / .4) : 1;
            if (beat(st, dt, .1)) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + (i % 3) * .1, r = 2.35 + (i % 2) * .2; mote(g, P.x + Math.sin(a) * r, P.y + .2, P.z + Math.cos(a) * r, i % 4 ? '#ffc860' : '#ff9a40', (.55 + (i % 3) * .1) * op, .16, 1, 1); }
            if (t % .5 < dt && t < 3) for (const f of c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: 2.5, cap: 8, los: false })) c.core.cc(c, f, { k: 'slow', amt: .35, dur: .6 });
          }), 3.2);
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
      // Olympus' aegis over her: a gold four-ray flare round a sky-blue heart, rising and hanging 6 s (streamed); the dome of
      // light closes down over her and the allies, a gold crest on the ground under her
      const st = { a: 0 };
      lasting(c, c.kit.add(null, 6.3, (e, k, dt) => {
        if (!beat(st, dt, .05)) return; const t = e.t, up = ease(clamp01(t / .35)), y = p.pos.y + 1.2 + up * 1.9 + Math.sin(t * 2) * .06, op = t < 5.8 ? Math.min(1, t * 4) : Math.max(0, (6.3 - t) / .5);
        mote(g, p.pos.x, y, p.pos.z, GOLD, (1.3 + (t > .3 && t < .45 ? .6 : 0)) * op, .08, 4, 1); mote(g, p.pos.x, y, p.pos.z, SKYB, .55 * op, .08, 1, 1.1);
      }), 6.3);
      c.at(.3, 'launch', () => {
        shield(g, { pct: .12, time: 6, r: 8, party: true });
        c.kit.wall(p.pos, { color: '#bfe4ff', r0: 8, r1: 1.2, h: 2.6, layers: 3, life: .45 }); // (the dome closing down over them)
        lasting(c, stick(c.kit.groundMark(p.pos, { kind: 'shield', r: 2.2, color: '#f0d070', life: 6, grow: .04, fade: .1, opacity: .7 }), p, .05), 6);
        glowSparks(c, { x: p.pos.x, y: p.pos.y + 3, z: p.pos.z }, { color: '#ffe8a0', n: 12, speed: 3, up: 1, life: .6 });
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
    e: { tgt: 'line', range: 12, width: 1.4, cap: 6, los: true, anim: 'throw', pv: 70, dur: .6, el: 'celestial', tags: ['physical', 'line', 'pierce', 'spear'],
      hits: [{ at: .3, beu: 3.22 }], cc: [{ k: 'push', amt: 1.2, side: true, elite: .5, boss: 0 }], cost: 38,
      desc: L('חנית משפט מוזהבת מוטלת בקו ישר של 12 מטרים: היא עוברת דרך כל האויבים שבדרך (עד 6), פוגעת בכל אחד פעם אחת ומעיפה אותו הצידה, ונשארת נעוצה באדמה בסוף הקו.', 'You hurl a golden spear of judgment in a straight line 12 m long: it goes through every foe on the way (6 at most), strikes each once and throws it aside, and stays standing in the ground where the line ends.', 'Arrojas una lanza dorada del juicio en línea recta de 12 m: atraviesa a todos los enemigos en el camino (6 como máximo), golpea a cada uno una vez y lo aparta, y queda clavada en el suelo al final de la línea.') },
    run(c) {
      const g = c.g, p = c.p, o = c.origin;
      play('sv4_026_draw', .7);
      // the spear of judgment: a gold light raised over her shoulder, then hurled: a bright head flying the 12 m line, a beam of
      // gold behind it; where it ends it stands, a glowing shaft quivering in the ground over a gold sigil
      let end = null; const st = { a: 0 };
      lasting(c, c.kit.add(null, 1.75, (e, k, dt) => {
        const t = e.t, f = p.facing; if (!beat(st, dt, .05)) return;
        if (t < .27) { const P = at(p, f + .5, .35, 1.75 + t * .4); mote(g, P.x, P.y, P.z, '#ffe070', 1.1, .08, 4, 1.2); return; }
        if (!end) { const L0 = 12, x = o.x + Math.sin(c.origin.f) * L0, z = o.z + Math.cos(c.origin.f) * L0; end = { x, y: gy(g, x, z, o.y), z, f: c.origin.f };
          const s = at(p, end.f, .4, 1.5); glowBeam(c, s, { x: end.x, y: end.y + .6, z: end.z }, { w: .45, reach: .14, life: .45, color: '#ffe070' });
          mote(g, s.x, s.y, s.z, '#fff4c0', .3, .16, 2, 1.6, (end.x - s.x) / .14, (end.y + .6 - s.y) / .14, (end.z - s.z) / .14, .1); }
        if (t < .41) return; const op = t > 1.35 ? Math.max(0, (1.75 - t) / .4) : 1, qv = Math.sin(t * 40) * Math.max(0, .5 - (t - .41)) * .25;
        for (let j = 0; j < 4; j++) mote(g, end.x - Math.sin(end.f) * j * .28 + Math.cos(end.f) * qv * j, end.y + .25 + j * .32, end.z - Math.cos(end.f) * j * .28, j === 0 ? '#ffffff' : '#ffd860', (j === 0 ? .6 : .45) * op, .07, 1, 1.1);
      }), 1.8);
      c.at(.28, null, () => play('sv4_026_throw'));
      runStd(c, {
        impact(c, h, ctr, foes) {
          c.at(.42, null, () => { if (!end) return; c.kit.groundMark(end, { kind: 'sigil', r: 1.2, color: GOLD, life: 1.4, grow: .1 }); pop(c, { x: end.x, y: end.y + .6, z: end.z }, '#ffd060', 1); glowBurst(c, { x: end.x, y: end.y + .5, z: end.z }, { color: '#fff0b0', size: 1.4, r: 1.6, n: 12 }); play('sv4_026_stick', .8); });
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
      // the oath: a pillar of marble-gold light rises behind her (a beam from the ground up), gold motes rising round her, and
      // the oath's band glows on the ground under her for 10 s
      c.at(.1, null, () => { const B = at(p, p.facing + PI, .9, 0); glowBeam(c, B, { x: B.x, y: B.y + 3.4, z: B.z }, { w: 1.8, reach: .3, life: 1, color: '#ffe0a0', sparks: false }); });
      c.at(.36, 'launch', () => {
        const A = g.mageAllies; if (A) A.many(A.list({ r: 10 }), { k: 'buff', id: 'sv4_oath', guard: .1, time: 10, color: GOLD, label: L('שבועה שלא נשברת', 'Unbroken Oath', 'Juramento inquebrantable') });
        glowSparks(c, { x: p.pos.x, y: p.pos.y + .2, z: p.pos.z }, { color: '#ffe080', n: 20, speed: 1.6, up: 5.5, gravity: .2, life: .9 });
        pop(c, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, '#ffd060', 1.2); glowRing(c, p.pos, { color: '#ffd060', r0: .4, r: 2.6, life: .45, e: 1.4 }); // (the oath sworn: a gold flare in her, its ring on the ground)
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
      // Ares' brand: a crimson flare flung in an arc onto the foe (streamed, a trail of its light), burning into it; then it
      // smoulders over the foe's head, beating, as long as the mark lasts
      let tg = null, A0 = null; const st = { a: 0 };
      c.kit.add(null, .38, (e, k, dt) => {
        if (!A0) A0 = at(p, p.facing, .7, 1.7);
        tg = c.markTgt && !c.markTgt.dead ? c.markTgt : tg; if (!beat(st, dt, .05)) return;
        const q = clamp01((e.t - .14) / .22), T = tg ? chest(tg, (tg.T?.height || 1.8) + .6) : at(p, p.facing, 6, 1.6);
        mote(g, A0.x + (T.x - A0.x) * q, A0.y + (T.y - A0.y) * q + Math.sin(q * PI) * 1.2, A0.z + (T.z - A0.z) * q, CRIMSON, .8 + q * .6, .14, 4, 1.3);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; play(f ? 'sv4_028_burn' : 'sv4_001_miss', .9); if (!f) return;
          c.kit.groundMark(f.pos, { kind: 'sigil', r: 1.3, color: CRIMSON, life: 1.4, grow: .08 });
          pop(c, chest(f, 1.1), '#ff3a2a', 1.1); glowBurst(c, chest(f, 1.1), { color: '#ff6a3a', size: 1.5, r: 1.6, n: 14, ring: false });
          const H = (f.T?.height || 1.8) + .55, until = (g.time || 0) + 8, sb = { a: 0 };
          c.kit.raw.add(null, 8, (e, k, dt) => { // (the kit's, not the cast's: the brand outlives the cast, as the burn does)
            if (!f || f.dead || (g.time || 0) > until || !(f.marked > (g.time || 0))) return false;
            if (!beat(sb, dt, .05)) return; const pulse = Math.max(0, 1 - ((e.t * 1.25) % 1) * 5), op = Math.min(1, e.t * 6) * (e.t > 7.6 ? (8 - e.t) / .4 : 1);
            mote(g, f.pos.x, f.pos.y + H + Math.sin(e.t * 3) * .06, f.pos.z, CRIMSON, (.9 + pulse * .5) * op, .1, 4, 1.2); mote(g, f.pos.x, f.pos.y + H, f.pos.z, '#ffd040', .2 * op, .1, 1, 1.2);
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
    e: { tgt: 'around', radius: 4.4, cap: 10, los: true, tele: true, anim: 'smash', pv: 71, dur: .95, el: 'earth', tags: ['physical', 'aoe', 'launch', 'zone'],
      hits: [{ at: .55, beu: 3.2, heavy: true }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 48,
      desc: L('מכה באדמה והאדמה עונה בכתר: טבעת קוצי שיש פורצת סביבך ומעיפה באוויר את האויבים שבתוכה (עד 10). הכתר עומד 2.5 שניות כגדר שמאטה את מי שעוד בתוכה.', 'You strike the ground and it answers with a crown: a ring of marble spikes bursts up round you and throws the foes inside it into the air (10 at most). The crown stands 2.5 s, a fence that slows whoever is still within it.', 'Golpeas el suelo y este responde con una corona: un anillo de púas de mármol brota a tu alrededor y lanza al aire a los enemigos de dentro (10 como máximo). La corona se mantiene 2,5 s, una cerca que ralentiza a quien siga dentro.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_027_gather', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 4.4, life, color: '#e8c060' }); },
        impact(c, h, ctr, foes) {
          const C = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          // the crown: ten spikes of marble light burst up on a ring round her (fangs of light flung up, a glow standing on each
          // for 2.5 s, streamed) and a ring wall of light, the crown's fence, stands between them while it holds
          for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + .3, R = 4 + (i % 2) * .35, x = C.x + Math.sin(a) * R, z = C.z + Math.cos(a) * R; mote(g, x, gy(g, x, z, C.y), z, MARBLE, .22, .28, 2, 1.5, 0, 9, 0, .16); }
          lasting(c, glowWall(c, C, { r0: 3.6, r1: 4.2, h: 1.3, life: 2.5, color: '#e8d8a8', hot: .25 }), 2.6);
          c.kit.groundMark(C, { kind: 'crack', r: 4, color: '#c8b080', life: 2.6, grow: .06 });
          glowSparks(c, { x: C.x, y: C.y + .3, z: C.z }, { color: '#f0e0b8', n: 14, speed: 5, up: 3, life: .6 });
          const st = { a: 0 };
          lasting(c, c.kit.add(null, 2.5, (e, k, dt) => {
            if (e.t % .5 < dt) for (const f of c.core.targets({ kind: 'circle', x: C.x, z: C.z, r: 4.2, cap: 10, los: false })) c.core.cc(c, f, { k: 'slow', amt: .3, dur: .6 });
            if (!beat(st, dt, .08)) return; const op = e.t > 2.1 ? Math.max(0, (2.5 - e.t) / .4) : Math.min(1, e.t / .1);
            for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + .3, R = 4 + (i % 2) * .35, x = C.x + Math.sin(a) * R, z = C.z + Math.cos(a) * R, y = gy(g, x, z, C.y); mote(g, x, y + .5 + (i % 2) * .2, z, MARBLE, .45 * op, .14, 1, .9); mote(g, x, y + 1.05 + (i % 2) * .25, z, '#ffffff', .16 * op, .12, 1, 1.2); }
          }), 2.5);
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
      // the road (the telegraph): its two edges in gold light on the ground, 14 x 5 m, pulses of light running ahead along it
      // (streamed ground light, no piece); a gold sigil where she stands
      const cx = Math.cos(f), cz = -Math.sin(f), sr = { a: 0 };
      c.kit.add(null, 2.5, (e, k, dt) => {
        if (!beat(sr, dt, .1)) return; const t = e.t, op = t < 2.1 ? Math.min(1, t / .25) : (2.5 - t) / .4, run = (t * 9) % 14;
        for (let d = 0; d <= 14; d += 2.33) for (let s = -2.5; s <= 2.5; s += 5) { const x = o.x + sx * d + cx * s, z = o.z + sz * d + cz * s; mote(g, x, gy(g, x, z, o.y), z, GOLD, .8, .16, 7, .5 * op); }
        const x = o.x + sx * run, z = o.z + sz * run; mote(g, x, gy(g, x, z, o.y), z, '#ffe8a0', 2.2, .2, 7, .55 * op);
      });
      c.kit.groundMark(o, { kind: 'sigil', r: 2, color: GOLD, life: 2.4, grow: .1, opacity: .8 });
      // three ranks of five spirit hoplites (each a sky-blue body of light, a gold shield flare before it and a pale crest),
      // forming up 2 m behind her and marching 17 m down the road, dust under their feet
      [1.0, 1.55, 2.1].forEach((T, i) => {
        const big = i === 2, t0 = T - .62, st = { a: 0 };
        c.at(Math.max(.05, t0 - .3), null, () => {
          c.kit.add(null, 1.25, (e, k, dt) => {
            if (!beat(st, dt, .05)) return; const t = e.t;
            for (let j = 0; j < 5; j++) {
              const side = (j - 2) * (big ? 1.25 : 1.1), lag = Math.abs(j - 2) * .03, form = ease(clamp01((t - lag) / .3)), q = clamp01((t - .3 - lag) / .9), d = -2 + q * 17;
              const x = o.x + sx * d + cx * side, z = o.z + sz * d + cz * side, y = gy(g, x, z, o.y) - (1 - form) * 1.4, op = Math.min(1, form) * (t > 1.05 ? Math.max(0, (1.25 - t) / .2) : 1), s = big ? 1.2 : 1;
              mote(g, x, y + .9 * s, z, SKYB, .85 * s * op, .07, 1, .8); mote(g, x + sx * .3, y + .85 * s, z + sz * .3, GOLD, .55 * s * op, .07, 4, .9); mote(g, x, y + 1.75 * s, z, '#e8f8ff', .3 * s * op, .07, 1, 1);
              if (q > 0 && (j + Math.floor(t * 20)) % 3 === 0) mote(g, x, y + .1, z, '#c8b8a0', .35, .4, 3, 1, 0, .3, 0);
            }
          });
          if (i === 0) play('sv4_031_form', .8);
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const heavy = h.beu > 2;
          for (const e of foes) if (heavy) c.core.cc(c, e, { k: 'stun', dur: 1, elite: .5, boss: 0 });
          const d = 7, P = { x: o.x + sx * d, y: o.y, z: o.z + sz * d };
          glowRing(c, P, { color: heavy ? '#ffe08a' : '#bfe4ff', r0: 1, r: heavy ? 7.5 : 5.5, life: .35 });
          if (heavy) { // the third rank's clash: the ultimate's one big moment (a ring wall, the rune ring and a ray burst of sky and gold)
            c.kit.wall(P, { color: '#bfe4ff', r0: 1, r1: 7.5, h: 1.6, layers: 3, life: .5 });
            c.kit.runeRing(P, { r: 6, life: .7, color: GOLD, spin: 1.2 });
            glowBurst(c, { x: P.x, y: P.y + 1.4, z: P.z }, { color: '#bfe4ff', size: 4.2, r: 6, n: 20, speed: 8, rays: 14 });
          }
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
    e: { tgt: 'line', range: 11, width: 1.8, cap: 8, los: true, anim: 'smash', pv: 72, dur: .95, el: 'fire', tags: ['physical', 'line', 'heavy', 'burn'],
      hits: [{ at: .45, beu: 3.58, heavy: true }], cc: [{ k: 'stagger', dur: .5, elite: .5, boss: 0 }], dot: { kind: 'burn', n: 3, every: 1, beu: .34, rule: 'refresh' }, cost: 50,
      desc: L('מכה אחת שמבקעת את העולם: בקע של מאגמה רץ מהנשק לאורך האדמה 11 מטרים ופוגע בכל אויב ברגע שהוא מגיע אליו (עד 8). הבקע נשאר פתוח 2 שניות ושורף את מי שעומד בו.', 'One blow that splits the world: a molten rift runs from your weapon along the ground for 11 m and strikes each foe the moment it reaches it (8 at most). It stays open 2 s and burns whoever stands in it.', 'Un golpe que parte el mundo: una grieta de magma corre desde tu arma por el suelo 11 m y golpea a cada enemigo en el instante en que lo alcanza (8 como máximo). Queda abierta 2 s y quema a quien esté en ella.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core, o = c.origin, f = o.f, sx = Math.sin(f), sz = Math.cos(f), LEN = 11, T0 = .45, RUN = .32, hit = new Set(), burnt = new Set();
      play('sv4_032_raise', .8);
      c.at(T0, 'impact', () => {
        g.shake?.(.4); g.hitstop?.(.05); play('sv4_032_split');
        glowBurst(c, at(p, f, 1, .5), { color: '#ffb060', size: 1.8, r: 1.6, n: 12, ring: false });
        // the rift: a molten line of light laid on the ground running out 11 m (a flat beam shooting out), kept glowing while it
        // stays open (ground light streamed along it), sparks and embers off its front as it runs
        const A = { x: o.x + sx * .8, y: gy(g, o.x + sx * .8, o.z + sz * .8, o.y) + .1, z: o.z + sz * .8 }, B = { x: o.x + sx * (LEN + .8), y: 0, z: o.z + sz * (LEN + .8) }; B.y = gy(g, B.x, B.z, o.y) + .1;
        glowBeam(c, A, B, { w: 1.1, flat: true, reach: RUN, life: RUN + 1.6, color: MOLTEN, sparks: false });
        const sm = { a: 0 };
        lasting(c, c.kit.add(null, RUN + 2.3, (e, k, dt) => {
          const t = e.t, q = ease(clamp01(t / RUN)), len = .4 + q * (LEN - .4);
          // the front: the foes it reaches (once each), the burn on whoever stands in it while it is open
          const reach = .8 + len, sh = { kind: 'line', x: o.x, z: o.z, f, len: reach, w: 1.8, cap: 8, los: false };
          if (t <= RUN + .05 && hit.size < 8) for (const fo of core.targets(sh)) {
            if (hit.has(fo) || hit.size >= 8) continue;
            hit.add(fo); core.strike(c, fo, c.e.hits[0].beu, { heavy: true, from: o }); core.cc(c, fo, { k: 'stagger', dur: .5, elite: .5, boss: 0 }, o);
          }
          if (t > .1 && t % .25 < dt && t < RUN + 2) for (const fo of core.targets(sh)) if (!burnt.has(fo)) { burnt.add(fo); core.dot(c, fo, c.e.dot); }
          if (!beat(sm, dt, .05)) return; const op = t > RUN + 1.9 ? Math.max(0, (RUN + 2.3 - t) / .4) : 1;
          for (let j = 0; j < 4; j++) { const d = .8 + Math.random() * len, x = o.x + sx * d, z = o.z + sz * d; mote(g, x, gy(g, x, z, o.y), z, MOLTEN, 1.3, .22, 7, .45 * op); }
          if (Math.random() < .6) { const d = .8 + Math.random() * len, x = o.x + sx * d, z = o.z + sz * d; mote(g, x, gy(g, x, z, o.y) + .1, z, '#ffd070', .05, .6, 2, 1.3, (Math.random() - .5) * 1.5, 2.5, (Math.random() - .5) * 1.5, .06); }
          if (t < RUN) { const x = o.x + sx * reach, z = o.z + sz * reach; glowSparks(c, { x, y: gy(g, x, z, o.y) + .2, z }, { color: '#ffb040', n: 3, speed: 3, life: .4 }); }
        }), RUN + 2.4);
        c.at(T0 + RUN, null, () => { c.kit.groundMark({ x: o.x + sx * 6, y: o.y, z: o.z + sz * 6 }, { kind: 'crack', r: 3.4, color: '#ff5a1a', life: 2.2, rot: f }); play('sv4_032_end', .8); });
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
    e: { tgt: 'melee', range: 3.6, arc: 1.3, cap: 1, los: true, anim: 'smash', pv: 73, dur: 1.1, el: 'earth', tags: ['physical', 'single', 'heavy', 'boss'],
      hits: [{ at: .7, beu: 4.21, heavy: true }], cc: [{ k: 'stagger', dur: .6, elite: .5, boss: 0 }], cost: 36,
      desc: L('פטיש אלים נוצר בידיים, מונף מעל הראש בקשת אחת גדולה ומונחת על האויב שלפנים: גזר דין שנופל הכי חזק על החזקים, 60% יותר נזק לבוס או לאויב עילית.', 'A god-forged hammer forms in your hands, is swung over your head in one great arc and brought down on the foe before you: a sentence that falls hardest on the mighty, 60% more damage to a boss or an elite.', 'Un martillo forjado por los dioses se forma en tus manos, describe un gran arco sobre tu cabeza y cae sobre el enemigo ante ti: una sentencia que cae con más fuerza sobre los poderosos, un 60 % más de daño a un jefe o un élite.') },
    run(c) {
      const g = c.g, p = c.p, f0 = p.facing;
      const tg = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: f0, r: 3.9, arc: 1.3, cap: 1 })[0] || null;
      const mighty = !!tg && (tg.boss || tg.T?.boss || tg.T?.bossScale || tg.elite || tg.leader);
      if (mighty) c.k *= 1.6;
      play('sv4_034_forge', .8);
      // the hammer forms over her head (a molten glow growing, streamed), then comes down in one great upright arc of crimson
      // and gold (a crescent rolled upright, sweeping from over her to the ground before her)
      const st = { a: 0 };
      c.kit.add(null, .5, (e, k, dt) => { if (!beat(st, dt, .05)) return; const q = clamp01(e.t / .45), P = at(p, p.facing, -.3, 2.6 + q * .4); mote(g, P.x, P.y, P.z, '#ff8a3a', .4 + q * .9, .08, 1, 1.1); if (q > .5) mote(g, P.x, P.y, P.z, '#ffd04a', .5 * q, .07, 4, 1); });
      c.at(.45, null, () => glowArc(c, at(p, f0, 0, 1.35), f0, { r0: .6, r1: 3.7, span: 2.7, roll: PI / 2, dir: -1, thick: 1, color: '#ff7a3a', head: .25, tail: 1.4, life: .6, n: 26 }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const T = foes[0], P = T ? { x: T.pos.x, y: T.pos.y, z: T.pos.z } : at(p, f0, 3, 0);
          c.kit.groundMark(P, { kind: 'sigil', r: 2.2, color: mighty ? '#ffcf4a' : '#ff5a2a', life: 1.6, grow: .06 });
          glowBurst(c, { x: P.x, y: P.y + .8, z: P.z }, { color: mighty ? '#ffe08a' : '#ff8a3a', size: mighty ? 3.2 : 2.5, r: 2.4, n: 20, speed: 7, rays: mighty ? 10 : 0 });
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
    e: { tgt: 'line', range: 9, width: 1.3, cap: 5, los: true, anim: 'charge', pv: 70, dur: 1.0, el: 'celestial', tags: ['physical', 'line', 'combo', 'spear'],
      hits: [{ at: .3, beu: .81, n: 3, every: .13 }, { at: .72, beu: 1.84, heavy: true }], cost: 44,
      desc: L('דקירה ועמידה: רומח של אור השחר באורך 9 מטרים יוצא מהנשק ונשאר, ורוד ליד היד ולבן בקצה. הוא פוגע ארבע פעמים בכל אויב שעליו (עד 5) כשהשמש עולה לאורכו, והמכה האחרונה הודפת אותם. בזמן הזה הדמות לא זזה.', 'You thrust and hold: a lance of dawn light 9 m long springs from your weapon and stays, rose at your hand and white at its point. It strikes every foe on it four times (5 at most) as the sun rises along it, and the last blow drives them back. Meanwhile you stand rooted.', 'Atacas y sostienes: una lanza de luz del alba de 9 m brota de tu arma y se queda, rosa junto a la mano y blanca en la punta. Golpea cuatro veces a cada enemigo sobre ella (5 como máximo) mientras el sol sube por ella, y el último golpe los hace retroceder. Mientras tanto no te mueves.') },
    run(c) {
      const g = c.g, p = c.p, f = c.origin.f;
      play('sv4_035_dawn', .8);
      // the lance of dawn: held 9 m from her weapon (a line of light streamed along it, rose at her hand to white at its point),
      // and on each of its four blows a beam shoots along it, rose, amber, gold, then white, the last a burst at its point
      const COLS = ['#ff8aa0', '#ffa060', '#ffd070', '#fff6e0'], st = { a: 0 };
      c.kit.add(null, .98, (e, k, dt) => {
        const t = e.t; if (t < .2 || !beat(st, dt, .05)) return; const grow = ease(clamp01((t - .2) / .08)), op = t > .84 ? Math.max(0, (.98 - t) / .14) : 1;
        for (let j = 0; j < 9; j++) { const q = (j + .5) / 9; if (q > grow) break; const P = at(p, f, .5 + q * 9, 1.2); mote(g, P.x, P.y, P.z, q < .3 ? '#ff8aa0' : q < .6 ? '#ffb070' : '#ffe8a0', .42 * op, .06, 1, .8); }
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const last = !!h.heavy, A = at(p, f, .5, 1.2), B = at(p, f, 9.3, 1.2);
          glowBeam(c, A, B, { w: last ? 1.2 : .7, reach: .06, life: .2, color: COLS[last ? 3 : Math.min(2, i)], sparks: last });
          if (last) { for (const e of foes) c.core.cc(c, e, { k: 'push', amt: 2.2, elite: .5, boss: 0 }, p.pos); glowBurst(c, at(p, f, 9.2, 1.2), { color: '#fff0c0', size: 2.4, r: 1.8, n: 14 }); g.hitstop?.(foes.length ? .05 : 0); }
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
    e: { tgt: 'cone', range: 5, arc: 1.7, cap: 6, los: true, anim: 'aegis', pv: 71, dur: 1.45, el: 'earth', tags: ['physical', 'cleave', 'defense', 'heavy'],
      hits: [{ at: 1.15, beu: 3.91, heavy: true }], cc: [{ k: 'push', amt: 2.4, elite: .5, boss: 0 }], cost: 48,
      desc: L('חומת מגני ברזל שחורים ננעצת לפנים (מכות מלפנים מאבדות חצי מהנזק כל עוד היא עומדת), ואז נשברת להתקפה: המגנים מתפרצים קדימה במניפה, פוגעים בכל אויב שלפנים (עד 6) ודוחפים אותו אחורה.', 'You plant a wall of black iron shields before you (blows from the front lose half their damage while it stands), then break it into an attack: the shields burst forward in a fan, strike every foe ahead (6 at most) and drive it back.', 'Plantas un muro de escudos de hierro negro ante ti (los golpes de frente pierden la mitad de su daño mientras se mantiene) y luego lo rompes en un ataque: los escudos salen disparados en abanico, golpean a todo enemigo de enfrente (6 como máximo) y lo hacen retroceder.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_038_plant', .9);
      // the bastion: a curved wall of crimson light planted before her (a held crescent, the outer rim raised), turning with her
      // and shuddering before it breaks; then it bursts forward: five crimson streaks fanned ahead, a burst and its ring
      const F = { x: p.pos.x, y: p.pos.y + .1, z: p.pos.z };
      const ent = glowArc(c, F, p.facing, { r0: 1, r1: 3, span: 2.6, lift: .45, thick: 1, color: '#ff9a68', head: .16, tail: 1.4, life: .25, hold: .9, n: 14, follow: () => { const sh = c.t > .95 ? Math.sin(c.t * 90) * .04 : 0; F.x = p.pos.x + sh; F.y = p.pos.y + .1; F.z = p.pos.z; return F; } });
      { const u0 = ent.upd; ent.upd = (e, k, dt, cam) => { const r = u0(e, k, dt, cam); e.obj.rotation.y = p.facing; return r; }; }
      let flash = 0;
      hurtMods(g).list.push({ until: (g.time || 0) + 1.15, ent, fn: (a, from) => {
        if (!inFront(p, from, 1.2)) return a;
        if ((g.time || 0) - flash > .25) { flash = g.time || 0; const B = at(p, p.facing, 1.6, .9); mote(g, B.x, B.y, B.z, '#ff8a5a', .9, .14, 4, 1.1); play('sv4_038_block', .7); }
        return a * .5;
      } });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = p.facing;
          glowStreak(c, at(p, f, 1.3, .8), f, { len: 4.2, life: .2, size: .32, count: 5, fan: .32, color: '#ff6a4a' });
          pop(c, at(p, f, 1.8, .9), '#ff6a3a', 1.3); glowBurst(c, at(p, f, 1.6, .8), { color: '#ff8a5a', size: 2, r: 2, n: 18, speed: 7, rays: 8, ring: false });
          glowRing(c, at(p, f, 2.2, 0), { color: '#ff6a3a', r0: .6, r: 4, life: .4, e: 1.4 });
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
      // godblood: three streams of golden ichor spiral up round her (each a run of soft glows with a hot head, streamed) and
      // flood her armour: a gold burst, and a heart of molten gold glows in her chest for 12 s
      const st = { a: 0 };
      c.kit.add(null, .62, (e, k, dt) => {
        if (!beat(st, dt, .05)) return;
        for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + e.t * 7, r = 1.3 * (1 - ease(k)) + .25, y = p.pos.y + .2 + ease(k) * 1.5, op = k < .8 ? 1 : (1 - k) / .2;
          mote(g, p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r, '#ffc040', .7 * op, .2, 1, 1.1); mote(g, p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r, '#ffe890', .22 * op, .05, 4, 1.3); }
      });
      runStd(c, { buffAt: .5, buff(c) {
        pop(c, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, '#ffb020', 1.4); glowBurst(c, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#ffd050', size: 1.6, r: 2, n: 18, speed: 3.5, rays: 8 });
        lasting(c, c.kit.core({ x: p.pos.x, y: p.pos.y + 1.25, z: p.pos.z }, { color: '#ffb030', r: .3, life: 12, upd: (e) => {
          const pulse = .5 + .5 * Math.sin(e.t * 3.2), o = e.obj; o.position.set(p.pos.x, p.pos.y + 1.25, p.pos.z); o.scale.setScalar((1.6 + pulse * .35) * (e.t > 11.5 ? (12 - e.t) / .5 : 1));
        } }), 12);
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
        // the victor's laurel: a crown of green-gold light over her head (eight soft leaves of light turning round a gold heart,
        // streamed) for 15 s; it blooms on each fall near her
        let bloom = 0; const st = { a: 0 };
        const ent = lasting(c, c.kit.add(null, 15, (e, k, dt) => {
          bloom = Math.max(0, bloom - dt * 2.5); if (!beat(st, dt, .05)) return; const op = Math.min(1, e.t * 5) * (e.t > 14.5 ? (15 - e.t) / .5 : 1), y = p.pos.y + 2.3 + Math.sin(e.t * 2) * .05 + bloom * .2, r = .42 + bloom * .25;
          for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + e.t * .8; mote(g, p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r, i % 2 ? '#a8e070' : '#d8f0a0', (.45 + bloom * .3) * op, .08, 1, 1.1); }
          mote(g, p.pos.x, y + .02, p.pos.z, GOLD, (.4 + bloom * .7) * op, .08, 4, 1.1);
        }), 15);
        pop(c, { x: p.pos.x, y: p.pos.y + 2.2, z: p.pos.z }, '#8ad860', 1.2);
        glowSparks(c, { x: p.pos.x, y: p.pos.y + 2.3, z: p.pos.z }, { color: '#a8e070', n: 16, speed: 2, up: 1.5, gravity: .3, life: .8 });
        killMods(g).list.push({ until: (g.time || 0) + 15, ent, fn: (e) => {
          if (!e?.pos || flat(e.pos, p.pos) > 12 || p.dead) return;
          const H = g.hero; if (H?.maxHp) { const add = H.maxHp * .04, room = H.maxHp - H.hp; H.hp = Math.min(H.maxHp, H.hp + add); if (room > 0) g.floatAt?.(p.pos, Math.max(1, Math.round(Math.min(add, room))), 'heal', 2.2); }
          partyHeal(g, { pct: .04, time: 1, every: 1, r: 8 });
          bloom = 1; glowSparks(c, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#8ae08a', n: 8, speed: 1.4, up: 3, gravity: -.3, life: .7 });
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
    e: { tgt: 'around', radius: 9, cap: 6, los: true, anim: 'prophecy', pv: 71, dur: 1.4, el: 'fire', tags: ['aoe', 'mark', 'signature'],
      hits: [{ at: .7, beu: 2.03 }, { at: 1.3, beu: .76 }], cost: 52,
      desc: L('כוכבי מלחמה ארגמניים נדלקים מעל עד 6 אויבים סביבך (9 מטרים) ומתחברים למזל: אחד אחרי השני הם מתפוצצים, כל אחד פוגע באויב שלו ובמי שלידו, וכשהאחרון מתפוצץ כל הצורה מבזיקה שוב ופוגעת בכולם.', 'Crimson war stars kindle over up to 6 foes round you (9 m) and link into a constellation: one by one they burst, each striking its foe and those beside it, and as the last one goes the whole figure flares once more and strikes them all.', 'Estrellas de guerra carmesí se encienden sobre hasta 6 enemigos a tu alrededor (9 m) y se unen en una constelación: una a una estallan, cada una golpea a su enemigo y a los de al lado, y al estallar la última toda la figura destella otra vez y los golpea a todos.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core, o = c.origin;
      play('sv4_037_kindle', .8);
      const foes = core.targets({ kind: 'circle', x: o.x, z: o.z, r: 9, cap: 6 });
      // with no foe in reach the stars still kindle, on three points ahead (the look; nothing to strike)
      const spots = foes.length ? foes.map((e) => e) : [0, 1, 2].map((i) => ({ pos: at(p, o.f + (i - 1) * .7, 4.5, 0), T: { height: 1.2 }, ghost: true }));
      const n = spots.length, hitSet = new Set(), tB = spots.map((F, i) => .7 + i * .1), st = { a: 0 };
      // the stars (crimson four-ray flares over each foe, turning, kindling one after another) and the threads between them (a
      // dotted line of soft crimson glows), all streamed: no piece of their own
      c.kit.add(null, 1.32, (e, k, dt) => {
        if (!beat(st, dt, .05)) return; const t = e.t;
        for (let i = 0; i < n; i++) { const F = spots[i], on = clamp01((t - (.18 + i * .06)) / .12); if (!on || t > tB[i]) continue; const H = (F.T?.height || 1.8) + .45; mote(g, F.pos.x, F.pos.y + H, F.pos.z, CRIMSON, 1.3 * on, .07, 4, 1.3); mote(g, F.pos.x, F.pos.y + H, F.pos.z, '#ffe080', .2 * on, .07, 1, 1.2); }
        const on = clamp01((t - .45) / .12); if (!on || n < 2) return;
        for (let i = 0; i < n - 1 + (n > 2 ? 1 : 0); i++) { const A = spots[i], B = spots[(i + 1) % n], ha = A.pos.y + (A.T?.height || 1.8) + .45, hb = B.pos.y + (B.T?.height || 1.8) + .45, live = t < tB[i] || t > 1.18;
          if (!live) continue; for (let j = 1; j < 6; j++) { const q = j / 6; mote(g, A.pos.x + (B.pos.x - A.pos.x) * q, ha + (hb - ha) * q, A.pos.z + (B.pos.z - A.pos.z) * q, '#ff6a6a', (t > 1.18 ? .5 : .3) * on, .06, 1, 1.1); } }
      });
      spots.forEach((F, i) => c.at(tB[i], i ? null : 'impact', () => {
        pop(c, { x: F.pos.x, y: F.pos.y + 1.3, z: F.pos.z }, '#ff3a3a', 1, { lamp: false }); glowBurst(c, { x: F.pos.x, y: F.pos.y + 1.3, z: F.pos.z }, { color: '#ff4a4a', size: 1.6, r: 2, n: 12, speed: 5 });
        if (!F.ghost) for (const e of core.targets({ kind: 'circle', x: F.pos.x, z: F.pos.z, r: 1.8, cap: 3, los: false })) if (!hitSet.has(e)) { hitSet.add(e); core.strike(c, e, c.e.hits[0].beu, { from: F.pos }); }
        play('sv4_037_burst', .65 + i * .06);
      }));
      // the whole figure flares: every foe of it, once more
      c.at(1.3, null, () => {
        for (const F of spots) { if (!F.ghost && alive(F)) core.strike(c, F, c.e.hits[1].beu, { from: o }); glowDot(c, { x: F.pos.x, y: F.pos.y + (F.T?.height || 1.8) + .45, z: F.pos.z }, { color: '#ff8a8a', size: 1.2, life: .2, flare: true }); }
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
      // the chains round her (a whole ring of iron-grey light at her waist, straining), then broken in a burst of iron sparks
      const F = { x: 0, y: 0, z: 0 };
      glowArc(c, { x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }, 0, { r0: .85, r1: 1.35, span: 6.25, lift: 0, thick: .9, color: '#dcd4e4', head: .2, life: .3, hold: .55, light: false,
        follow: () => { F.x = p.pos.x + Math.sin(c.t * 60) * .03 * c.t; F.y = p.pos.y + .9; F.z = p.pos.z; return F; } });
      c.at(.9, null, () => {
        glowBurst(c, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#ffb090', size: 2.4, r: 1.6, n: 18, speed: 6 });
        glowSparks(c, { x: p.pos.x, y: p.pos.y + .9, z: p.pos.z }, { color: '#c0c0d0', n: 14, speed: 6, life: .6 });
        g.shake?.(.3); play('sv4_039_break');
      });
      // Ares rises behind her (behind as the camera sees it) and watches the whole fight: a towering crimson glow, his crest a
      // column of fire light, two burning eyes (streamed)
      const st = { a: 0 };
      c.kit.add(null, 3.45, (e, k, dt, cam) => {
        if (!beat(st, dt, .05)) return; let bx = 0, bz = 1; if (cam) { bx = p.pos.x - cam.position.x; bz = p.pos.z - cam.position.z; const d = Math.hypot(bx, bz) || 1; bx /= d; bz /= d; }
        const t = e.t, up = ease(clamp01((t - .3) / .7)), roar = t > 2.95 && t < 3.15 ? 1 : 0, op = (t < .3 ? 0 : Math.min(1, (t - .3) * 2)) * (t > 3.15 ? Math.max(0, (3.45 - t) / .3) : 1); if (op <= 0) return;
        const x = p.pos.x + bx * 2.6, z = p.pos.z + bz * 2.6, y = p.pos.y - 1.2 + up * 4.4, sx = -bz * .42, sz = bx * .42;
        mote(g, x, y, z, '#c82a1a', 4.2 * op, .09, 1, .45); mote(g, x, y + 1.4, z, CRIMSON, 1.2 * op, .09, 1, .7); mote(g, x, y + 2.1, z, '#ff6a3a', .8 * op, .09, 1, .8);
        for (let s = -1; s <= 1; s += 2) mote(g, x + sx * s, y + .25, z + sz * s, '#ffb040', (.42 + roar * .3) * op, .08, 4, 1.3);
      });
      // the host's blades: two a volley, on the foes inside (else on the ground), each a crimson streak falling point down onto
      // its spot and a small ring where it strikes
      const drop = (x, z) => { const y0 = gy(g, x, z, C.y); mote(g, x, y0 + 6.5, z, '#ff6a5a', .18, .16, 2, 1.5, 0, -42, 0, .12); glowRing(c, { x, y: y0, z }, { color: '#ff5a3a', r0: .2, r: .9, life: .25, delay: .15 }); };
      runStd(c, {
        telegraph(c, pt) { lasting(c, c.kit.telegraph(C, { r: 7, life: 3.0, color: '#ff3a1a' }), 3.1); },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) {
            for (let j = 0; j < 2; j++) {
              const F = foes.length ? foes[(i * 2 + j) % foes.length] : null, a = (i * 2 + j) * 2.4, r = 1.5 + ((i * 5 + j * 3) % 5);
              drop(F ? F.pos.x : C.x + Math.sin(a) * r, F ? F.pos.z : C.z + Math.cos(a) * r);
            }
            play('sv4_039_rain', .55 + (i % 3) * .1); return;
          }
          // the spear of Ares falls in the centre: a beam of crimson-gold light from the sky to the ground, a ring wall of fire
          // light, the ground broken, the rune ring and the ultimate's ray burst (its one big moment)
          for (const e of foes) c.core.cc(c, e, { k: 'stun', dur: 1.2, elite: .5, boss: 0 });
          const y0 = gy(g, C.x, C.z, C.y);
          glowBeam(c, { x: C.x, y: y0 + 10, z: C.z }, { x: C.x, y: y0, z: C.z }, { w: 1.6, reach: .08, life: .45, color: '#ff8a3a', light: false });
          c.kit.wall(C, { color: '#ff6a2a', r0: .8, r1: 7.5, h: 2, layers: 3, life: .55 });
          c.kit.groundMark(C, { kind: 'crack', r: 5.5, color: '#ff4a1a', life: 2.6 });
          c.kit.runeRing(C, { r: 7.5, life: .8, color: '#ff8a3a', spin: 1.4 });
          glowBurst(c, { x: C.x, y: C.y + 1.6, z: C.z }, { color: '#ff6a2a', size: 5, r: 7, n: 24, speed: 9, rays: 16 });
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
