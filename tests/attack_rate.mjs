// combat57 (Roy 09.11): basic attacks a further 15% slower (catalog.js BASIC_SLOW 1.15): the factors below are 1.25 x 1.15 = 1.4375 against the v31 cadence.
// Attack speed 20% slower (Roy 07.11, v38: "make the attacks 20% slower"): catalog.js ATK_RATE .8 rides in ATK_SLOW
// (1.3 / .8), the one place every basic blow's cadence comes from. The catalog, entities' STYLE and skillrules read in the
// real game (headless Chromium, campaign; the modules want a page):
//   1. the constants: ATK_RATE .8, ATK_SLOW 1.3 / .8, BLOW_SLOW 1.3 (the cadence the blows are sized at)
//   2. every style's move (entities.js startMove: M.dur / (paceOf(W) / ATK_SLOW)) and the finisher's pause take 1.25 x
//      what they took at ATK_SLOW 1.3, at the same weapon and the same attack-speed stat; the engine's own atkDur too
//   3. the skills' cast gate (skillrules.js attackInterval, one basic blow) is 1.25 x; an attack-speed buff still shortens it
//      in the same proportion as before
//   4. the catalog's whole-combo time (comboTime) is longer for every style, by 1.25 x on its moves and pause (the hit-stops
//      are per blow and stay), and a blow's damage (blowOf, every base's power, its skill-equal blow) is exactly what the
//      model gives at BLOW_SLOW: the same as before
//   combat1201 (Roy 01.12): the move itself plays in combatfeel.js SNAP.k of its slot; the slot (atkGapT, blowGap) is what is checked
//   PORT=9793 node tests/attack_rate.mjs
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9793);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, label: 'attack rate' });
  const r = await page.evaluate(async () => {
    const C = await import('/js/catalog.js'), E = await import('/js/entities.js'), R = await import('/js/skillrules.js');
    const OLD = 1.3, out = { rate: C.ATK_RATE, slow: C.ATK_SLOW, blowSlow: C.BLOW_SLOW, moves: {}, gate: {}, combo: {}, blow: {} };
    for (const [style, S] of Object.entries(E.STYLE)) {
      out.moves[style] = {};
      for (const rate of [1, 1.5]) { const pace = C.paceOf({ style, rate }); out.moves[style][rate] = S.steps.map((M) => (M.dur / (pace / C.ATK_SLOW)) / (M.dur / (pace / OLD))); }
      const g1 = R.attackInterval(S, C.paceOf({ style, rate: 1 }), C.ATK_SLOW), g0 = R.attackInterval(S, C.paceOf({ style, rate: 1 }), OLD);
      const f1 = R.attackInterval(S, C.paceOf({ style, rate: 1.5 }), C.ATK_SLOW), f0 = R.attackInterval(S, C.paceOf({ style, rate: 1.5 }), OLD);
      out.gate[style] = { g0, g1, k: g1 / g0, buffNow: f1 / g1, buffOld: f0 / g0 };
    }
    out.pause = (.25 * C.ATK_SLOW) / (.25 * OLD);
    for (const style of Object.keys(C.STYLE_T)) {
      const sp = C.TEMPO_FIT[style], now = C.comboTime(style, sp), old = C.comboTime(style, sp, OLD);
      const stops = C.STYLE_T[style].reduce((u, x) => u + x[3].reduce((a, s) => a + (Math.floor(s * 60 + 1e-6) + 1) / 60 * .84, 0), 0);
      out.combo[style] = { old, now, k: (now - stops - 1 / 60) / (old - stops - 1 / 60) };
    }
    // a blow's damage: the catalog at BLOW_SLOW (what the model gave before the change) for every weapon category
    for (const c of Object.keys(C.CATS)) { const K = C.CATS[c]; if (!K.style) continue; out.blow[c] = { now: C.blowOf(K), want: K.dps * C.styleRate('blade', 1, OLD) / C.styleRate(K.style, K.tempo, OLD) }; }
    const id = Object.keys(C.BASES).find((k) => C.BASES[k].cat === 'sword1'), st = C.itemStats(C.BASES[id], 40, 'normal');
    out.swordPower = st.power;
    // the engine itself: her move's length at the sword in hand vs the same at the old slow
    const p = __g.player, W = __g.hero.W, S = E.STYLE[W.style] || E.STYLE.blade;
    p.startMove(S, 0, { move: { x: 0, y: 0 } }, { x: 0, y: 0 }, false); const F = await import('/js/combatfeel.js'); out.engine = { atkDur: p.atkDur / F.SNAP.k, want: S.steps[0].dur / (C.paceOf(W) / C.ATK_SLOW), old: S.steps[0].dur / (C.paceOf(W) / OLD), gap: p.atkGapT, wantGap: C.blowGap(W.style, C.paceOf(W)) }; p.cancelAttack();
    return out;
  });
  const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
  ok('ATK_RATE is .8 / 1.15 (combat57: basic attacks 15% slower on top of v38), ATK_SLOW 1.3 / ATK_RATE (1.869), BLOW_SLOW 1.3', near(r.rate, .8 / 1.15, 1e-12) && near(r.slow, 1.3 / (.8 / 1.15)) && r.blowSlow === 1.3, { rate: r.rate, slow: r.slow, blowSlow: r.blowSlow });
  for (const [style, by] of Object.entries(r.moves)) for (const rate of [1, 1.5]) ok(`${style} (attack speed x${rate}): each move is 1.4375 x its old length`, by[rate].every((k) => near(k, 1.4375, 1e-9)), by[rate].map((k) => k.toFixed(4)));
  ok('the finisher pause is 1.4375 x', near(r.pause, 1.4375));
  for (const [style, G] of Object.entries(r.gate)) ok(`${style}: the cast gate is 1.4375 x (${G.g0.toFixed(3)} -> ${G.g1.toFixed(3)} s); +50% attack speed shortens it by the same share as before`, near(G.k, 1.4375, 1e-9) && near(G.buffNow, G.buffOld, 1e-9), G);
  for (const [style, X] of Object.entries(r.combo)) ok(`${style}: comboTime ${X.old.toFixed(3)} -> ${X.now.toFixed(3)} s: its moves and pause x1.4375, the hit-stops as they were`, near(X.k, 1.4375, 1e-6), X.k);
  ok('every category\'s blow (blowOf) is exactly the model\'s at the old cadence: damage per hit unchanged', Object.values(r.blow).every((b) => near(b.now, b.want, 1e-9)), r.blow);
  ok('a level-40 sword\'s power is a number (itemStats still works)', r.swordPower > 0, r.swordPower);
  ok(`the engine: her first move's atkDur is M.dur / (paceOf(W) / ATK_SLOW) = ${r.engine.want.toFixed(3)} s (was ${r.engine.old.toFixed(3)})`, near(r.engine.atkDur, r.engine.want, 1e-9) && near(r.engine.atkDur / r.engine.old, 1.4375, 1e-9) && near(r.engine.gap, r.engine.wantGap, 1e-9), r.engine); // (combat1201: the move itself plays in SNAP.k of that, the gap between blows is blowGap)
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`ATTACK RATE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
