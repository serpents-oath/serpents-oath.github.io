// BETA ONLINE, SPECIAL EVENT "TARTARUS": the rules in node (js/online/events/tartarus/core.js, server.js's stand-in). No
// browser, no Postgres. What it checks:
//   * the script is fair (lint: every blow has a warning of MIN_WIND or more, no blow takes half her hit points, the shield
//     is down more than it is up) and the same on every page (attacksAt / resolve from the seed alone)
//   * the state machine in the stand-in: start twice = one event; the lock chooses at most 10 of those in the ring, one per
//     account, nobody after the lock; nobody there = cancelled; cancel leaves no reward; a reconnect keeps the place
//   * the phase gates hold the pool; a hand that is down takes nothing; the shield refuses the hands until the anchors break;
//     the Final Seal: the last 8% is the hands' own, a missed window heals the standing ones
//   * rewards: only the chosen who were there, the same roll on every claim, one premium each
//   * THE FIGHT ON PAPER (Roy 20.11: "It should take 3 minutes to kill him", at any level): parties of 1, 5 and 10 at levels
//     30, 100 and 200 with the project's own damage numbers (tools/dungeon_calib.mjs: TT.refDps x levelW) fight the stand-in
//     server with the land's real schedule, from GOOD LUCK (the eruption's end) to TARTARUS SEALED; time lost to dodging,
//     walking between hands, the gates, the shield and the seal is played, not assumed. STRONG = +25% damage (best gear, party
//     buffs) and clean dodging; ORDINARY = on-level gear, slower feet. One alone is played twice: melee and ranged. Printed:
//     the table of kill times (docs/tartarus_event.md keeps a copy). A simulation of the rules, not real players.
//   node tests/tartarus_rules.mjs
import { TT, SITES, PARTS, PHASE, HAND_SLOTS, ANCHORS, MAW, lint, attacksAt, resolve, inShape, bossHpFor, handHpFor, handsFor, sealHandsFor, levelW, phaseOf, partSpan, premiumCount, shieldAt } from '../js/online/events/tartarus/core.js';
import { devTartarusServer } from '../js/online/events/tartarus/server.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const seeded = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const code = (fn) => { try { fn(); return 'NO_ERROR'; } catch (e) { return e.code || String(e); } };

// ------------------------------------------------------------------ the script
ok('lint: every blow warned, none over half her hit points, the shield down more than up', lint().length === 0, lint());
{
  const T = { seed: 123456, n: 10, phaseAtS: [0, 110, 230, 350] };
  const a = [], b = []; for (let j = 0; j < 480; j++) { a.push(...attacksAt(T, j)); b.push(...attacksAt({ ...T }, j)); }
  ok('the same seed gives the same attacks on every page', JSON.stringify(a) === JSON.stringify(b) && a.length > 60, a.length);
  const kinds = new Set(a.map((x) => x.kind));
  ok('all eight parts are played in a fight', Object.keys(PARTS).every((k) => kinds.has(k)), [...kinds]);
  ok('nothing begins in the first seconds or inside a phase gate', a.every((x) => x.j >= 3 && !T.phaseAtS.slice(1).some((p) => x.j >= p && x.j - p < TT.phaseHoldS + 1)));
  ok('heavy parts only from phase III', a.filter((x) => PARTS[x.kind].heavy).every((x) => x.p >= 2));
  const env = { n: 10, target: (i) => ({ x: Math.sin(i) * 12, z: Math.cos(i) * 12 }), hands: [0, 1, 2] };
  let bad = 0, shapes = 0; for (const A of a) for (const S of resolve(A, env)) { shapes++; if (!(S.at - (S.from || 0) >= .99) || !(S.frac > 0)) bad++; }
  ok('every shape is on the ground a second or more before it lands', bad === 0 && shapes > 100, { shapes, bad });
  const pulse = a.find((x) => x.kind === 'pulse'), PS = resolve(pulse, env);
  let safe = 0; for (let r = 0; r < TT.arenaR; r += .5) if (!PS.some((S) => inShape(S, r, 0))) safe++;
  ok('the Underworld Pulse leaves a safe ring', safe >= 12, safe / 2 + ' m');
}
ok('hands up: 3 / 4 / 4 / 5 for ten, fewer for one; the seal 6 and 3', [0, 1, 2, 3].map((p) => handsFor(p, 10)).join() === '3,4,4,5' && handsFor(0, 1) === 1 && sealHandsFor(10) === 6 && sealHandsFor(1) === 3);
ok('hit points: ten at 200 = base; fewer or lower = less', bossHpFor(Array(10).fill(200)) === TT.baseHp && bossHpFor([200]) < TT.baseHp / 10 && bossHpFor(Array(10).fill(150)) < TT.baseHp * .4, [bossHpFor([200]), bossHpFor(Array(10).fill(150))]);
ok('hit points follow the levels linearly (ten of a level = base x its weight) and the size by (n / 10) ^ hpExp', [30, 60, 100, 150].every((L) => Math.abs(bossHpFor(Array(10).fill(L)) - TT.baseHp * levelW(L)) <= 50)
  && [1, 5].every((n) => Math.abs(bossHpFor(Array(n).fill(100)) / (TT.baseHp * levelW(100) * Math.pow(n / 10, TT.hpExp)) - 1) < 1e-4), [1, 5, 10].map((n) => bossHpFor(Array(n).fill(100))));
ok('a hand: 3.5% of the pool for ten, bigger for a small party ((10 / n) ^ handExp)', handHpFor(1e9, 10) === 35e6 && handHpFor(1e9, 5) === Math.round(35e6 * Math.pow(2, TT.handExp)) && handHpFor(1e9, 1) > handHpFor(1e9, 5));
ok('the sites: ten, all different, none within 250 m of another', SITES.length >= 8 && SITES.every((a, i) => SITES.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) > 250)));

// ------------------------------------------------------------------ the state machine (the stand-in)
const world = ({ levels = Array(14).fill(200), cfg = {}, seed = 7 } = {}) => {
  let t = 1000, cur = 'c0';
  const chars = levels.map((level, i) => ({ id: 'c' + i, name: 'P' + i, level, account: 'a' + i }));
  const sv = devTartarusServer({ now: () => t, rnd: seeded(seed), cfg, who: { me: () => cur, admin: () => true, char: (id) => chars.find((c) => c.id === id) } });
  const as = (id, name, a = {}) => { cur = id; return sv.call(name, { p_char: id, ...a }); };
  return { sv, chars, as, get t() { return t; }, set t(v) { t = v; }, adv: (s) => { t += s; } };
};
{
  const W = world(); const { sv, as } = W;
  const s1 = sv.start({}), s2 = sv.start({});
  ok('start: an event; start again: the same one (no second)', s1.ok && s1.existing === false && s2.existing === true && s2.id === s1.id && sv.events.length === 1);
  ok('the site is one of the catalog, the clock is 5:00 + the eruption', SITES.some((s) => s.id === s1.site) && s1.lock_at - s1.announced_at === 300000 && s1.fight_at - s1.lock_at === TT.eruptS * 1000);
  W.adv(290);
  for (let i = 0; i < 13; i++) as('c' + i, 'tartarus_attend', { p_x: s1.x + i, p_z: s1.z }); // 13 in the ring
  as('c13', 'tartarus_attend', { p_x: s1.x + 200, p_z: s1.z });                              // one outside it
  W.chars[12].account = 'a11';                                                               // (c12 is a second character of c11's account)
  sv.att.get(s1.id + '|c12').account = 'a11';
  as('c5', 'tartarus_attend', { p_x: s1.x, p_z: s1.z, p_alive: false });                      // one lies dead
  W.adv(11);
  const v = as('c0', 'tartarus_state');
  ok('the lock: active, exactly 10 chosen of the 12 eligible accounts', v.state === 'active' && v.n === 10 && v.roster.length === 10, v.roster.map((r) => r.id).join(' '));
  const ids = v.roster.map((r) => r.id);
  ok('never the one outside the ring, never the dead one, never two of one account', !ids.includes('c13') && !ids.includes('c5') && !(ids.includes('c11') && ids.includes('c12')));
  const out = ['c0', 'c1', 'c2', 'c3', 'c4', 'c6', 'c7', 'c8', 'c9', 'c10', 'c11', 'c12'].find((c) => !ids.includes(c));
  as(out, 'tartarus_attend', { p_x: s1.x, p_z: s1.z });
  ok('after the lock nobody is added (attend from one not chosen changes nothing)', as(out, 'tartarus_state').roster.length === 10 && as(out, 'tartarus_state').me.selected === false);
  ok('one not chosen cannot hit: NOT_CHOSEN', code(() => as(out, 'tartarus_hit', { p_event: s1.id, p_hand: 0, p_dmg: 5 })) === 'NOT_CHOSEN');
  const A = ids[0];
  ok('before the fight begins a hit takes nothing', as(A, 'tartarus_hit', { p_event: s1.id, p_hand: 0, p_dmg: 1000 }).took === 0);
  W.adv(TT.eruptS + 1);
  const act = as(A, 'tartarus_state').active;
  ok('phase I: three hands up', act.length === 3, act);
  const down = [0, 1, 2, 3, 4, 5].find((h) => !act.includes(h));
  ok('a hand that is not up takes nothing', as(A, 'tartarus_hit', { p_event: s1.id, p_hand: down, p_dmg: 1000 }).why === 'hand_down');
  const big = as(A, 'tartarus_hit', { p_event: s1.id, p_hand: act[0], p_dmg: 3e9 });
  ok('a forged report is cut to the allowance (the bucket)', big.took > 0 && big.took <= TT.refDps * TT.capMul * TT.burstS + 1, big.took);
  ok('bad reports are refused: HIT_INVALID', code(() => as(A, 'tartarus_hit', { p_event: s1.id, p_hand: 9, p_dmg: 5 })) === 'HIT_INVALID' && code(() => as(A, 'tartarus_hit', { p_event: s1.id, p_hand: 0, p_dmg: -1 })) === 'HIT_INVALID');
  // a reconnect: the place is hers, the roster is the same ten
  W.adv(60); const back = as(ids[3], 'tartarus_attend', { p_x: s1.x, p_z: s1.z });
  ok('a chosen one who was away a minute still has her place; still ten', back.me.selected && back.roster.length === 10 && back.roster.find((r) => r.id === ids[3]).here);
  const c1 = sv.cancel('gm'), c2 = sv.cancel('gm');
  ok('cancel: cancelled; cancel again: nothing to cancel', c1.cancelled === true && c1.state === 'cancelled' && c2.cancelled === false);
  ok('a cancelled event pays nothing: NOT_DONE', code(() => as(A, 'tartarus_claim', { p_event: s1.id })) === 'NOT_DONE' && sv.rewards.size === 0 && sv.premium.size === 0);
  ok('after a cancel a new one may start at once (no cooldown), at another site', (() => { const n = sv.start({}); return n.ok && n.existing === false && n.site !== s1.site; })());
}
{
  const W = world(); const s = W.sv.start({ notice_s: 20 }); W.adv(25);
  const v = W.as('c0', 'tartarus_state');
  ok('nobody in the ring at the lock: cancelled (no_attendees), nothing fought', v.state === 'cancelled' && v.end_reason === 'no_attendees' && s.test === true);
}

// ------------------------------------------------------------------ the fight on paper
// P: [{id, dps, melee}]; skill: 1 clean dodging .. 1.4 slow feet; ranged: the first is a ranged one (melee and ranged take turns)
// Plays the stand-in server with the land's real schedule.
function fight({ n = 10, level = 200, dpsMul = 1, skill = 1, seed = 11, cfg = {}, quiet = false, ranged = false } = {}) {
  const W = world({ levels: Array(n).fill(level), cfg, seed }), { sv, as } = W;
  const s = sv.start({ notice_s: 20 });
  W.adv(10); for (let i = 0; i < n; i++) as('c' + i, 'tartarus_attend', { p_x: s.x, p_z: s.z });
  W.adv(11 + TT.eruptS);
  let v = as('c0', 'tartarus_state'); if (v.state !== 'active') throw new Error('not active');
  const fight0 = v.fight_at / 1000, P = v.roster.map((r, i) => ({ id: r.id, dps: TT.refDps * levelW(level) * dpsMul, melee: (i + (ranged ? 1 : 0)) % 2 === 0, busy: 0, tgt: -1, acc: 0, x: 0, z: 0, lost: 0 }));
  const DT = .25, stand = (p) => { // where she stands to strike her target
    const S = p.tgt >= 6 ? ANCHORS[p.tgt - 6] : HAND_SLOTS[p.tgt] || { x: 0, z: 0 }, d = Math.hypot(S.x, S.z) || 1, back = p.melee ? 3.2 : 11;
    const side = ((P.indexOf(p) % 5) - 2) * (p.melee ? .5 : .28), cx = -S.x / d, cz = -S.z / d;
    return { x: S.x + cx * back - cz * side * back, z: S.z + cz * back + cx * side * back };
  };
  const go = (p, tgt, t) => { if (p.tgt === tgt) return; p.tgt = tgt; const q = stand(p), d = Math.hypot(q.x - p.x, q.z - p.z); p.x = q.x; p.z = q.z; const w = p.melee ? d / 6.2 : Math.min(1.2, d / 9) * .6; p.busy = Math.max(p.busy, t + w * skill); };
  const lose = (p, s2, t) => { p.busy = Math.max(p.busy, t) + s2 * skill; p.lost += s2 * skill; };
  const live = []; let lastJ = -1, reportT = 0, hits = 0, sealWaves = 0; const phaseT = [0];
  for (let t = fight0; t < fight0 + TT.fightMaxS + 5; t += DT) {
    W.t = t; const ft = t - fight0;
    // targets
    const seal = !!v.seal, sh = v.shield?.up, act = v.active || [];
    P.forEach((p, i) => { if (sh) go(p, 6 + (i % 2 === 0 && v.shield.a[0] > 0 || v.shield.a[1] <= 0 ? 0 : 1), t); else if (act.length) { if (!act.includes(p.tgt)) go(p, act[i % act.length], t); } });
    // the land's attacks of this second (the same schedule a page plays)
    const j = Math.floor(ft);
    if (j !== lastJ) {
      lastJ = j;
      const T = { seed: v.seed, n, phaseAtS: v.phase_at.map((x) => (x == null ? null : x - fight0)), quietS: [] };
      if (v.seal) for (let k = 1; k <= v.seal.fails + 1; k++) { const w = v.seal.at / 1000 - fight0 + k * TT.seal.windowS; T.quietS.push([w - 3, w + TT.seal.restS]); }
      for (const A of attacksAt(T, j)) for (const S of resolve(A, { n, target: (i) => P[i] && { x: P[i].x, z: P[i].z }, hands: act })) live.push({ S, t0: fight0 + A.t0, A });
    }
    for (let i = live.length - 1; i >= 0; i--) {
      const L = live[i], S = L.S, show = L.t0 + (S.from || 0);
      if (t < show) continue;
      if (!L.seen) { // the warning appears: whoever stands in it steps out (and loses that time), a follower's shape is on her
        L.seen = true;
        if (S.follow != null && P[S.follow]) { S.x = P[S.follow].x; S.z = P[S.follow].z; }
        for (const p of P) if (inShape(S, p.x, p.z, .5)) lose(p, S.s === 'o' ? 1.5 : S.s === 'l' ? .9 : S.s === 'r' ? 2.0 : S.pull ? 4.2 : S.r > 8 ? 2.0 : 1.1, t);
        if (S.pull) for (const p of P) if (!inShape(S, p.x, p.z, .5)) lose(p, p.melee ? 2.6 : 1.8, t); // (the inhale drags everyone: running against it)
      }
      if (t >= L.t0 + (S.until || S.at)) live.splice(i, 1);
    }
    // damage
    for (const p of P) if (t >= p.busy && p.tgt >= 0) p.acc += p.dps * DT;
    if (t >= reportT) {
      reportT = t + TT.hitS;
      for (const p of P) { if (p.acc <= 0 || p.tgt < 0) continue; const r = as(p.id, 'tartarus_hit', { p_event: s.id, p_hand: p.tgt, p_dmg: Math.round(p.acc) }); p.acc = 0; hits++; v = r; if (r.why === 'hand_down' || r.why === 'shield' || r.why === 'no_shield') p.tgt = -1; }
      v = as('c0', 'tartarus_attend', { p_x: s.x, p_z: s.z });
      if (v.phase >= phaseT.length) phaseT.push(Math.round(ft));
      if (v.seal && v.seal.fails > sealWaves) sealWaves = v.seal.fails;
      if (v.state !== 'active') break;
    }
  }
  const secs = v.done_at / 1000 - fight0;
  const up = 1 - P.reduce((a, p) => a + p.lost, 0) / (n * secs);
  if (!quiet) console.log(`      n=${n} lvl=${level} dps x${dpsMul} skill ${skill}: ${v.state} in ${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}  phases at ${phaseT.join(' / ')} s  seal ${v.seal ? Math.round(v.seal.at / 1000 - fight0) + ' s, ' + sealWaves + ' missed' : '-'}  hp ${v.boss_hp}  free of dodging ${(up * 100).toFixed(0)}%  reports ${hits}`);
  return { secs, state: v.state, v, W, s, phaseT, sealWaves };
}
{
  console.log('  THE FIGHT ON PAPER (from GOOD LUCK to TARTARUS SEALED; the project\'s damage numbers; a simulation of the rules, not players):');
  const mm = (x) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, '0')}`, mean = (a) => a.reduce((x, y) => x + y.secs, 0) / a.length;
  const KIND = { ordinary: { dpsMul: 1, skill: 1.35 }, strong: { dpsMul: 1.25, skill: 1 } }, SEEDS = [11, 12, 13], LV = [30, 100, 200], N = [1, 5, 10];
  const runs = {}; // runs[kind][level][n | '1r'] = [fights]
  for (const kind of Object.keys(KIND)) for (const level of LV) for (const n of [...N, '1r']) ((runs[kind] ||= {})[level] ||= {})[n] = SEEDS.map((seed) => fight({ n: n === '1r' ? 1 : n, level, seed, ranged: n === '1r', quiet: true, ...KIND[kind] }));
  console.log('      | party | level | 1 alone (melee / ranged) | 5 | 10 |');
  console.log('      |---|---|---|---|---|');
  for (const kind of Object.keys(KIND)) for (const level of LV) { const R = runs[kind][level]; console.log(`      | ${kind} | ${level} | ${mm(mean(R[1]))} / ${mm(mean(R['1r']))} | ${mm(mean(R[5]))} | ${mm(mean(R[10]))} |`); }
  const all = Object.values(runs).flatMap((a) => Object.values(a).flatMap((b) => Object.values(b).flat()));
  ok('every party in the table seals it, within the 20 minutes', all.every((r) => r.state === 'defeated'), all.filter((r) => r.state !== 'defeated').length);
  const O = runs.ordinary;
  ok('an ORDINARY ten at level 200: about 3 minutes (2:45-3:20)', mean(O[200][10]) >= 165 && mean(O[200][10]) <= 200, Math.round(mean(O[200][10])));
  ok(`every ORDINARY party of 1, 5 or 10 at levels 30, 100, 200: within ${mm(TT.targetMinS)}-${mm(TT.targetMaxS)} (one alone: melee and ranged together)`,
    LV.every((L) => [mean([...O[L][1], ...O[L]['1r']]), mean(O[L][5]), mean(O[L][10])].every((x) => x >= TT.targetMinS && x <= TT.targetMaxS)));
  ok('the level does not change the length (each size: levels 30, 100, 200 within 10% of each other)', Object.values(runs).every((K) => [...N, '1r'].every((n) => { const xs = LV.map((L) => mean(K[L][n])); return Math.max(...xs) / Math.min(...xs) <= 1.1; })));
  const strong = runs.strong[200][10];
  ok('a STRONG ten is quicker than an ordinary one, and still over two minutes', mean(strong) < mean(O[200][10]) && strong.every((r) => r.secs >= 120), strong.map((r) => Math.round(r.secs)));
  ok('every phase is played (no burst skips one): four phase times, each a gate apart or more', strong.every((r) => r.phaseT.length === 4 && r.phaseT.every((t, i) => !i || t - r.phaseT[i - 1] >= TT.phaseHoldS)));
  const cheat = fight({ dpsMul: 50, skill: 0, seed: 3, quiet: true });
  ok('a forged page (x50 damage, never dodging): the allowances and the gates still hold it over a minute', cheat.secs > 60, Math.round(cheat.secs));

  // ---------------------------------------------------------------- the rewards of that fight
  const { W, s, v } = strong[0], { sv, as } = W, ids = v.roster.map((r) => r.id);
  ok('sealed: all ten who were there are eligible; premium drops = ceil(10 x .3) = 3', v.roster.every((r) => r.eligible) && v.premium.length === premiumCount(10) && v.premium.length === 3, v.premium);
  const r1 = as(ids[0], 'tartarus_claim', { p_event: s.id }), r2 = as(ids[0], 'tartarus_claim', { p_event: s.id });
  ok('claim: a reward; claim again (a reconnect, a second window): the same one, not fresh', r1.fresh && !r2.fresh && JSON.stringify(r1.reward) === JSON.stringify(r2.reward) && r1.reward.exp > 0 && r1.reward.items.length > 0 && !!r1.reward.gear, r1.reward);
  ok('the gear is of her level (never over 200)', r1.reward.gear.lv <= 200 && r1.reward.gear.lv >= 185);
  const a1 = as(ids[0], 'tartarus_ack', { p_event: s.id, p_gear: 'some_gear_id' }), a2 = as(ids[0], 'tartarus_ack', { p_event: s.id, p_gear: 'some_gear_id' });
  ok('ack once; again says so', a1.again === false && a2.again === true);
  W.chars.push({ id: 'cx', name: 'X', level: 200, account: 'ax' });
  ok('one who was not chosen gets nothing: NOT_ELIGIBLE (claim and grab)', code(() => as('cx', 'tartarus_claim', { p_event: s.id })) === 'NOT_ELIGIBLE' && code(() => as('cx', 'tartarus_grab', { p_event: s.id, p_slot: 0 })) === 'NOT_ELIGIBLE');
  const g1 = as(ids[0], 'tartarus_grab', { p_event: s.id, p_slot: 0 }), g1b = as(ids[0], 'tartarus_grab', { p_event: s.id, p_slot: 0 }), g2 = as(ids[1], 'tartarus_grab', { p_event: s.id, p_slot: 0 }), g3 = as(ids[0], 'tartarus_grab', { p_event: s.id, p_slot: 1 });
  ok('premium: the first to reach it has it; again = the same; another = SLOT_TAKEN; a second one for her = ALREADY_HAVE', g1.ok && !g1.again && g1b.again && g2.code === 'SLOT_TAKEN' && g3.code === 'ALREADY_HAVE');
  const pend = as(ids[0], 'tartarus_pending');
  ok('pending: her premium until acknowledged, then nothing', pend.premium.length === 1 && pend.rewards.length === 0 && as(ids[0], 'tartarus_ack_premium', { p_event: s.id }).acked && as(ids[0], 'tartarus_pending').premium.length === 0);
  W.adv(TT.lootWindowS + 1);
  ok('after the loot window the drops are gone (WINDOW_OVER); the reward can still be claimed', as(ids[2], 'tartarus_grab', { p_event: s.id, p_slot: 1 }).code === 'WINDOW_OVER' && as(ids[2], 'tartarus_claim', { p_event: s.id }).fresh);
  const cd = sv.start({});
  ok('the cooldown holds the next start; force passes it', cd.ok === false && cd.code === 'COOLDOWN' && sv.start({ force: true }).existing === false);
}
{
  // a hand-made run of the gates, the shield and the seal with a small boss (one player, big allowance)
  const W = world({ levels: [200], cfg: { capMul: 400, phaseHoldS: 6, handExp: 0 } }), { sv, as } = W; // (handExp 0: a hand smaller than a phase)
  const s = sv.start({ notice_s: 20 }); W.adv(10); as('c0', 'tartarus_attend', { p_x: s.x, p_z: s.z }); W.adv(11 + TT.eruptS + 40);
  let v = as('c0', 'tartarus_state'); const hp = v.boss_hp;
  const hit = (h, d) => (v = as('c0', 'tartarus_hit', { p_event: s.id, p_hand: h, p_dmg: d }));
  const pound = (untilPhase) => { let guard = 0; while (v.phase < untilPhase && guard++ < 400) { W.adv(2); v = as('c0', 'tartarus_state'); if (v.active.length) hit(v.active[0], hp); } };
  hit(v.active[0], hp);
  ok('one huge blow breaks one hand, never more than the hand has', v.took <= Math.round(hp * TT.handHpFrac) && v.hands.some((h) => h.dn > 0));
  pound(1);
  ok('the pool stops at 75% and the gate holds (a hit in it takes nothing)', v.phase === 1 && v.hp_left === hp - Math.ceil(hp * .25) && hit(0, 1000).why === 'gate');
  pound(3);
  ok('phases III and IV reached, each at its line', v.phase === 3 && v.hp_left <= hp * .25 + 1);
  // the shield
  const p3 = v.phase_at[2]; W.t = p3 + TT.shield.firstS + TT.shield.everyS * (Math.floor((W.t - p3 - TT.shield.firstS) / TT.shield.everyS) + 1) + 1;
  v = as('c0', 'tartarus_state');
  ok('Chains of Erebus: the shield is up by the clock', v.shield.up === true && v.shield.a[0] === v.shield.mx);
  ok('...the hands take nothing (shield)', hit(v.active[0] ?? 0, 1e6).why === 'shield');
  hit(6, 4e9); W.adv(1); hit(7, 4e9);
  ok('...both anchors broken: the shield is down early, the hands take again', v.shield.up === false && (W.adv(1), hit(as('c0', 'tartarus_state').active[0], 1000).took === 1000));
  W.adv(TT.shield.maxS + 2); ok('...and by itself after its 18 s at most', as('c0', 'tartarus_state').shield.up === false && shieldAt(TT.shield.firstS + TT.shield.maxS + .1).up === false);
  // the seal
  let guard = 0; while (!v.seal && guard++ < 400) { W.adv(2); v = as('c0', 'tartarus_state'); if (v.shield.up) { hit(6, 4e9); hit(7, 4e9); } else if (v.active.length) hit(v.active[0], hp); }
  const sn = sealHandsFor(1);
  ok('The Final Seal: at 8% the rest of the pool is the seal hands\' own', !!v.seal && v.seal.n === sn && v.active.length === sn && Math.abs(v.hp_left - hp * TT.seal.frac) <= sn + 1, [v.hp_left, v.active]);
  W.adv(1); hit(0, 4e9);
  ok('...a seal hand broken stays broken', v.hands[0].dn === -1 && v.active.length === sn - 1);
  const left = v.hp_left; hit(1, Math.round(v.hands[1].hp / 2));
  W.t = v.seal.at / 1000 + TT.seal.windowS + 1; v = as('c0', 'tartarus_state');
  ok('...a window missed: the standing hands heal, the broken one does not come back', v.seal.fails === 1 && v.hp_left === left && v.hands[0].dn === -1);
  for (const h of [...v.active]) { W.adv(1); hit(h, 4e9); }
  ok('...all broken: TARTARUS SEALED (defeated)', v.state === 'defeated' && v.hp_left === 0 && v.end_reason === 'sealed');
}
{
  const W = world({ levels: [200, 200] }), { sv, as } = W; const s = sv.start({ notice_s: 20 }); W.adv(10); as('c0', 'tartarus_attend', { p_x: s.x, p_z: s.z }); W.adv(11 + TT.eruptS + 5);
  as('c0', 'tartarus_state'); W.adv(TT.graceS + 40);
  ok('everyone chosen gone past the grace: failed (abandoned), no reward', as('c1', 'tartarus_state').state === 'failed' && as('c1', 'tartarus_state').end_reason === 'abandoned' && code(() => as('c0', 'tartarus_claim', { p_event: s.id })) === 'NOT_DONE');
  const W2 = world({ levels: [200] }); const s2 = W2.sv.start({ notice_s: 20 }); W2.adv(10); W2.as('c0', 'tartarus_attend', { p_x: s2.x, p_z: s2.z }); W2.adv(11 + TT.eruptS);
  for (let i = 0; i < TT.fightMaxS / 20 + 2; i++) { W2.adv(20); W2.as('c0', 'tartarus_attend', { p_x: s2.x, p_z: s2.z }); }
  ok('the 20 minutes run out: failed (timeout)', W2.as('c0', 'tartarus_state').state === 'failed' && W2.as('c0', 'tartarus_state').end_reason === 'timeout');
}

console.log(`TARTARUS RULES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
