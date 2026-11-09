// PARTY DUNGEONS, the rules in node (no browser): the table, the entry rules and their messages in three languages, the
// lifecycle, who is rewarded, the page's stand-in server (the migration's rules: reward once, a double completion, a reconnect,
// a dropped page's pending reward), the HP calibration against the 420 s target, the bosses' scripts (phases, telegraph
// timings, the soft enrage), the solo-safe mechanics (no soft lock), the realm's layout (every room reachable) and the blows'
// shapes. Run: node tests/dungeons_rules.mjs   (tests/dungeons_sql.mjs checks the SQL; tests/dungeons_flow.mjs the game)
globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const D = await import('../js/online/dungeons/data.js');
const R = await import('../js/online/dungeons/rules.js');
const BC = await import('../js/online/dungeons/bosscore.js');
const M = await import('../js/online/dungeons/mechanics.js');
const S = await import('../js/online/dungeons/server.js');
const TX = await import('../js/online/dungeons/texts.js');
const RL = await import('../js/online/dungeons/realm.js');
const BS = await import('../js/online/dungeons/boss.js');
const CAL = await import('../tools/dungeon_calib.mjs');

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const throws = (fn, code) => { try { fn(); return false; } catch (e) { return !code || e.code === code; } };

const d1 = D.byId('rootbound'), DG = R.DG;

// ---------------------------------------------------------------- the table
ok('five dungeons, the spec\'s level ranges', D.DUNGEONS.length === 5 && JSON.stringify(D.DUNGEONS.map((d) => [d.lv.min, d.lv.max])) === JSON.stringify([[20, 30], [40, 60], [80, 100], [120, 150], [150, 200]]));
ok('dungeon 1 built; the others built only with a route and an HP (a sealed one: its concept only)', d1.built && D.DUNGEONS.every((d) => d.built === (d.route.length > 0 && d.hp > 0)));
ok('every dungeon named in he / en / es (name, boss, npc, title)', D.DUNGEONS.every((d) => ['name', 'boss', 'npc', 'title'].every((k) => d[k]?.he && d[k]?.en && d[k]?.es)));
const kinds = d1.route.map((r) => r.kind);
ok('dungeon 1\'s route: entry, combat, mechanic, mini-boss, boss gate, arena, reward', JSON.stringify(kinds) === JSON.stringify(['entry', 'combat', 'mechanic', 'miniboss', 'gate', 'arena', 'reward']), kinds);
ok('the hall has waves of monsters', d1.route[1].waves?.length >= 2 && d1.route[1].waves.every((w) => w.foes.length));
const B = D.BOSSES[d1.bossDef];
const parts = Object.values(B.parts).filter((A) => BC.DANGER.has(A.kind));
ok('the boss has at least 4 distinct fight parts', new Set(parts.map((A) => A.kind)).size >= 4, parts.map((A) => A.kind));
ok('the boss changes phase at least once (3 phases, thresholds falling)', B.phases.length >= 2 && B.phases.every((P, i) => !i || P.at < B.phases[i - 1].at));
ok('a phase brings new parts (the charge from phase 2)', !B.phases[0].parts.includes('charge') && B.phases[1].parts.includes('charge'));
ok('the last phase is the enrage', !!B.phases[B.phases.length - 1].enrage);
for (const [k, X] of Object.entries(D.BOSSES)) ok(`${k}: lint clean (every dangerous part has a telegraph, wind-up >= ${D.MIN_WIND} s, a cooldown)`, BC.lint(X).length === 0, BC.lint(X));
ok('the mini-boss has its own HP', d1.miniHp > 0 && d1.miniHp < d1.hp / 5, d1.miniHp);

// ---------------------------------------------------------------- the entry rules
const at = { x: 0, z: 0 }, m = (id, level, o = {}) => ({ id, name: o.name || id, level, online: true, x: 1, z: 1, ...o });
const solo = R.entryCheck(d1, m('a', 22), [], at);
ok('solo: allowed (no minimum party)', solo.ok && solo.n === 1);
ok('a party of 4 in range, all in the circle: allowed', R.entryCheck(d1, m('a', 22), [m('a', 22), m('b', 20), m('c', 30), m('d', 25)], at).ok);
const low = R.entryCheck(d1, m('a', 22), [m('a', 22), m('b', 19, { name: 'Ione' })], at);
ok('a member under the range: refused, naming her', !low.ok && low.code === 'MEMBER_LOW' && low.who === 'Ione' && low.level === 19);
ok('a member over the range: refused', R.entryCheck(d1, m('a', 22), [m('a', 22), m('b', 31)], at).code === 'MEMBER_HIGH');
const away = R.entryCheck(d1, m('a', 22), [m('a', 22), m('b', 24, { name: 'Kleon', x: DG.lobbyR + 5, z: 0 })], at);
ok('a member outside the gathering circle: refused, naming him', !away.ok && away.code === 'MEMBER_AWAY' && away.who === 'Kleon');
ok('a member whose place is unknown (near null): refused', R.entryCheck(d1, m('a', 22), [m('a', 22), m('b', 24, { x: NaN, near: null })], at).code === 'MEMBER_AWAY');
ok('an offline member: refused', R.entryCheck(d1, m('a', 22), [m('a', 22), m('b', 24, { online: false })], at).code === 'MEMBER_OFFLINE');
const big = Array.from({ length: DG.cap + 1 }, (_, i) => m('p' + i, 25));
ok(`the cap: ${DG.cap} allowed, ${DG.cap + 1} refused`, R.entryCheck(d1, big[0], big.slice(0, DG.cap), at).ok && R.entryCheck(d1, big[0], big, at).code === 'PARTY_TOO_BIG');
ok('the cap inside a dungeon is 6 (Roy 05.11), the social party cap stays 8', DG.cap === 6 && (await import('../js/online/social/rules.js')).PARTY_MAX === 8);
ok('not the leader: refused for a party', R.entryCheck(d1, m('b', 22), [m('a', 22), m('b', 22)], at, { isLeader: false }).code === 'NOT_LEADER');
ok('a sealed dungeon: refused', R.entryCheck({ ...D.byId('helike'), built: false }, m('a', 125), [], at).code === 'DUNGEON_CLOSED');
for (const lang of ['he', 'en', 'es']) {
  const line = TX.entryLine('MEMBER_LOW', low, d1, lang, 'Deiokos');
  ok(`the refusal names the member and the levels (${lang})`, line.includes('Ione') && line.includes('19') && line.includes('20') && line.includes('30') && !/[{}]/.test(line), line);
  const away2 = TX.entryLine('MEMBER_AWAY', away, d1, lang, 'Deiokos');
  ok(`"not here" names him and the NPC (${lang})`, away2.includes('Kleon') && away2.includes('Deiokos') && !/[{}]/.test(away2), away2);
}
ok('every server code has a message in three languages', R.CODES.filter((c) => !['NOT_SIGNED_IN', 'NOT_FOUND', 'NOT_DONE', 'NOT_ELIGIBLE', 'HIT_INVALID', 'STAGE_INVALID', 'GEAR_INVALID'].includes(c)).every((c) => TX.ENTRY_TEXT[c]?.he && TX.ENTRY_TEXT[c]?.en && TX.ENTRY_TEXT[c]?.es));
ok('every interface line in three languages', Object.values(TX.DX).every((x) => x.he && x.en && x.es));

// ---------------------------------------------------------------- the lifecycle
{
  const L = R.lifecycle(), seen = [];
  const L2 = R.lifecycle((a, b) => seen.push(a + '>' + b));
  L.move('run'); L.move('boss'); L.move('run'); L.move('boss'); L.move('done'); L.move('closed');
  ok('lifecycle: Create -> Enter -> Start -> (wipe) -> Start -> Complete -> Cleanup', L.state === 'closed' && L.log.length === 7);
  ok('lifecycle: no move out of closed', throws(() => L.move('run'), 'BAD_MOVE'));
  ok('lifecycle: no skipping the fight (run -> done)', throws(() => { const x = R.lifecycle(); x.move('run'); x.move('done'); }, 'BAD_MOVE'));
  L2.move('run'); L2.move('failed'); L2.move('closed');
  ok('lifecycle: Fail -> Cleanup, every move reported', seen.join(',') === 'open>run,run>failed,failed>closed', seen);
}

// ---------------------------------------------------------------- who is rewarded
{
  const mem = [{ id: 'here', joined: 0, left: null, lastBeat: 595 }, { id: 'dead_but_here', joined: 0, left: null, lastBeat: 599 },
    { id: 'dropped_60s', joined: 0, left: null, lastBeat: 540 }, { id: 'dropped_5min', joined: 0, left: null, lastBeat: 300 },
    { id: 'left_early', joined: 0, left: 200, lastBeat: 199 }, { id: 'never_in', joined: null }];
  const E = R.eligible(mem, 600);
  ok('eligible: present (dead or alive) and within the grace', JSON.stringify(E) === JSON.stringify(['here', 'dead_but_here', 'dropped_60s']), E);
}

// ---------------------------------------------------------------- the stand-in server: the migration's rules
let t = 1000; const clock = () => t;
const people = { a: { id: 'a', name: 'Ariadne', level: 25, online: true }, b: { id: 'b', name: 'Brasidas', level: 22, online: true }, c: { id: 'c', name: 'Chloe', level: 18, online: true } };
let me = 'a', party = null;
const fixed = (() => { let s = 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const dev = S.devDungeonServer({ now: clock, who: { me: () => me, char: (id) => people[id], party: () => party }, rnd: fixed });
const as = (who, name, a = {}) => { me = who; return dev.call(name, { p_char: who, ...a }); };
{
  const o = as('a', 'dungeon_open', { p_dungeon: 'rootbound' });
  ok('dev server: solo open (the boss at the solo HP: hp x hpSolo)', o.ok && o.state === 'open' && o.boss_hp === R.bossHpFor(d1, 1) && o.boss_hp === Math.round(d1.hp * d1.hpSolo));
  const o2 = as('a', 'dungeon_open', { p_dungeon: 'rootbound' });
  ok('dev server: a second open finds the same run (existing)', o2.existing && o2.instance === o.instance);
  const I = o.instance;
  ok('dev server: enter starts it', as('a', 'dungeon_enter', { p_inst: I }).state === 'run');
  ok('dev server: a stage may only move one room at a time', throws(() => as('a', 'dungeon_beat', { p_inst: I, p_stage: 3 }), 'STAGE_INVALID'));
  for (let s = 1; s <= 5; s++) as('a', 'dungeon_beat', { p_inst: I, p_stage: s });
  ok('dev server: the route walked to the arena', dev.inst.get(I).stage === 5);
  ok('dev server: telemetry kept', (as('a', 'dungeon_beat', { p_inst: I, p_event: { e: 'phase', ph: 1 } }), dev.log.some((x) => x.e === 'phase')));
  ok('dev server: no claim before the kill', throws(() => as('a', 'dungeon_claim', { p_inst: I }), 'NOT_DONE'));
  as('a', 'dungeon_boss', { p_inst: I, p_what: 'start' });
  // a cheat: everything in one report
  ok('dev server: the fight\'s first instant carries no damage (the allowance starts empty)', as('a', 'dungeon_hit', { p_inst: I, p_dmg: d1.hp }).took === 0);
  t += 2; const h1 = as('a', 'dungeon_hit', { p_inst: I, p_dmg: d1.hp });
  ok('dev server: a report over the plausibility cap is cut to it', h1.took > 0 && h1.took <= R.refDpsOf(d1) * DG.capMul * 2 + 1 && h1.state === 'boss', h1.took);
  // an honest solo fight: 4x the reference DPS (the cap), reported every 1.5 s
  const rate = R.refDpsOf(d1) * DG.capMul; let dn = null, secs = 0;
  for (let i = 0; i < 20000 && !dn; i++) { t += DG.hitS; secs += DG.hitS; if (i % 6 === 0) as('a', 'dungeon_beat', { p_inst: I }); const v = as('a', 'dungeon_hit', { p_inst: I, p_dmg: Math.round(rate * DG.hitS) }); if (v.state === 'done') dn = v; }
  ok('dev server: the tally reaches the boss\'s HP and completes it', !!dn && dn.hp_left === 0);
  { const X = dev.inst.get(I), fs = X.doneAt - X.bossAt; ok('dev server: never faster than the min kill time (the server\'s clock)', fs + 1e-6 >= R.minKillS(d1, 1), { s: +fs.toFixed(1), min: Math.round(R.minKillS(d1, 1)), loop: Math.round(secs) }); }
  const c1 = as('a', 'dungeon_claim', { p_inst: I }), c2 = as('a', 'dungeon_claim', { p_inst: I });
  ok('reward: rolled once (a double claim gets the same roll, not fresh)', c1.fresh && !c2.fresh && JSON.stringify(c1.reward) === JSON.stringify(c2.reward));
  ok('reward: a second kill report after done changes nothing', as('a', 'dungeon_hit', { p_inst: I, p_dmg: 1000 }).state === 'done' && dev.rewards.size === 1);
  ok('reward: waits in pending until acknowledged (a page that closed in between)', as('a', 'dungeon_pending').length === 1);
  ok('reward: a gear id out of the reward\'s level is refused', throws(() => as('a', 'dungeon_ack', { p_inst: I, p_gear: 'sword@90' }), 'GEAR_INVALID'));
  const gw = c1.reward.gear ? `blade@${c1.reward.gear.lv}` : 'none';
  const a1 = as('a', 'dungeon_ack', { p_inst: I, p_gear: gw }), a2 = as('a', 'dungeon_ack', { p_inst: I, p_gear: gw });
  ok('reward: acknowledged once (the second says again)', a1.acked && !a1.again && a2.again);
  ok('reward: nothing pending after the ack', as('a', 'dungeon_pending').length === 0);
  const rows = [...d1.loot.etc, ...d1.loot.potions];
  ok('reward: the reward is what the loot table says (exp, at least one item of the table within its qty, gear none or in its levels)', c1.reward.exp === d1.reward.exp && c1.reward.items.length >= 1
    && c1.reward.items.every(([id, n]) => rows.some((r) => r[0] === id && n >= r[2] && n <= r[3])) && (c1.reward.gear === null || (c1.reward.gear.lv >= d1.loot.gear.lvl[0] && c1.reward.gear.lv <= d1.loot.gear.lvl[1])), c1.reward);
  as('a', 'dungeon_leave', { p_inst: I });
  ok('dev server: the last one out closes it', dev.inst.get(I).state === 'closed');
  ok('reward: a claim after the close still answers the same roll', JSON.stringify(as('a', 'dungeon_claim', { p_inst: I }).reward) === JSON.stringify(c1.reward));
}
{
  // a party of two; one drops mid-fight and comes back within the grace (a reconnect); a third member under the range is refused
  party = { id: 'P1', leader: 'a', members: ['a', 'b', 'c'] };
  const r0 = as('a', 'dungeon_open', { p_dungeon: 'rootbound', p_near: ['b', 'c'] });
  ok('party: a member under the range blocks the open, by name', !r0.ok && r0.code === 'MEMBER_LOW' && r0.who === 'Chloe');
  party = { id: 'P1', leader: 'a', members: ['a', 'b'] };
  ok('party: a member not in the circle blocks it', as('a', 'dungeon_open', { p_dungeon: 'rootbound', p_near: [] }).code === 'MEMBER_AWAY');
  ok('party: only the leader opens it', as('b', 'dungeon_open', { p_dungeon: 'rootbound', p_near: ['a'] }).code === 'NOT_LEADER');
  const o = as('a', 'dungeon_open', { p_dungeon: 'rootbound', p_near: ['b'] }), I = o.instance;
  ok('party: opened with both', o.ok && o.members.length === 2);
  ok('party: the member finds it (existing) from the NPC', as('b', 'dungeon_open', { p_dungeon: 'rootbound' }).instance === I);
  as('a', 'dungeon_enter', { p_inst: I }); as('b', 'dungeon_enter', { p_inst: I });
  for (let s = 1; s <= 5; s++) as('a', 'dungeon_beat', { p_inst: I, p_stage: s });
  as('a', 'dungeon_boss', { p_inst: I, p_what: 'start' });
  // a wipe: the boss is whole again, the attempt counted
  as('a', 'dungeon_hit', { p_inst: I, p_dmg: 5000 }); t += 3; as('a', 'dungeon_hit', { p_inst: I, p_dmg: 5000 });
  const w = as('a', 'dungeon_boss', { p_inst: I, p_what: 'wipe' });
  ok('a wipe: the boss is whole, the attempt counted, unlimited tries', w.state === 'run' && w.hp_left === dev.inst.get(I).hp && w.hp_left === R.bossHpFor(d1, dev.inst.get(I).hp === R.bossHpFor(d1, 2) ? 2 : 1) && w.wipes === 1);
  as('a', 'dungeon_boss', { p_inst: I, p_what: 'start' });
  const rate = R.refDpsOf(d1) * 2; let dn = null, i = 0;
  for (; i < 20000 && !dn; i++) {
    t += DG.hitS;
    if (i === 40) as('b', 'dungeon_leave', { p_inst: I }) && null; // (b's page closes...)
    const bBack = i === 80; if (bBack) as('b', 'dungeon_enter', { p_inst: I }); // (...and comes back 60 s later: a reconnect)
    if (i % 6 === 0) { as('a', 'dungeon_beat', { p_inst: I }); if (i < 40 || i > 80) as('b', 'dungeon_beat', { p_inst: I }); }
    let v = as('a', 'dungeon_hit', { p_inst: I, p_dmg: Math.round(rate * DG.hitS) }); if (v.state === 'done') dn = v;
    if (!dn && (i < 40 || i > 80)) { v = as('b', 'dungeon_hit', { p_inst: I, p_dmg: Math.round(rate * DG.hitS) }); if (v.state === 'done') dn = v; }
  }
  ok('party: completed after the reconnect', !!dn);
  const ca = as('a', 'dungeon_claim', { p_inst: I }), cb = as('b', 'dungeon_claim', { p_inst: I });
  ok('personal loot: each member one roll of their own', ca.fresh && cb.fresh && ca.reward.gear.seed !== cb.reward.gear.seed);
  ok('reconnect: the member who dropped and came back is rewarded once', !as('b', 'dungeon_claim', { p_inst: I }).fresh && dev.rewards.size === 3);
  me = 'z'; ok('an outsider cannot claim', throws(() => dev.call('dungeon_claim', { p_char: 'z', p_inst: I })));
  party = null;
}
{
  // a run nobody touches: failed and closed by the sweep; one that lives too long: closed
  const o = as('a', 'dungeon_open', { p_dungeon: 'rootbound' }); as('a', 'dungeon_enter', { p_inst: o.instance });
  t += DG.idleFailS + 5;
  ok('idle past the limit: the run is gone (Fail -> Cleanup)', throws(() => as('a', 'dungeon_beat', { p_inst: o.instance })) || dev.inst.get(o.instance).state === 'closed');
  ok('...and a new one may open', as('a', 'dungeon_open', { p_dungeon: 'rootbound' }).existing === false);
  const live = [...dev.inst.values()].filter((I) => ['open', 'run', 'boss'].includes(I.state)).length;
  ok('one live run per character at a time', live === 1, live);
}

// ---------------------------------------------------------------- the calibration (Roy 05.11: 6 at the top in ~420 s)
{
  const C = CAL.calibrate(d1);
  ok('calibration: re-run gives the HP in the table (data.js = tool)', Math.abs(C.hp - d1.hp) <= 100, { tool: C.hp, table: d1.hp });
  ok('calibration: 6 players at the top kill it in 420 s (+-5 s)', Math.abs(C.t6 - 420) <= 5, Math.round(C.t6));
  ok('calibration: 6 at the middle of the range (a weak full party) take ~10-17 min', C.t6mid > 600 && C.t6mid < 1020, Math.round(C.t6mid));
  ok('calibration: the reference DPS = HP / (6 x 420)', D.REF_PARTY === 6 && Math.abs(R.refDpsOf(d1) - d1.hp / 2520) < 1e-9);
  ok('calibration: solo is very hard (over 20 min) but possible (the soft enrage caps at x1.5)', C.t1 > 1200 && B.soft.max <= .5, Math.round(C.t1));
  console.log(`      report: 6@${d1.lv.max} ${(C.t6 / 60).toFixed(2)} min, 6@${C.mid} ${(C.t6mid / 60).toFixed(2)} min, 4@${d1.lv.max} ${(C.t4 / 60).toFixed(2)} min, 6@${d1.lv.min} ${(C.t6low / 60).toFixed(2)} min, 1@${d1.lv.max} ${(C.t1 / 60).toFixed(1)} min; ref DPS ${C.ref.toFixed(1)}; HP for 6@${d1.lv.min} in 10:00 = ${C.hp10}`);
  ok('calibration: the mini-boss HP is the tool\'s', Math.abs(C.miniHp - d1.miniHp) <= 100, { tool: C.miniHp, table: d1.miniHp });
}

// ---------------------------------------------------------------- the boss's script
{
  ok('phase from the shared HP: 100% -> 0, 55% -> 1, 22% -> 2', BC.phaseOf(B, 1) === 0 && BC.phaseOf(B, .56) === 0 && BC.phaseOf(B, .55) === 1 && BC.phaseOf(B, .3) === 1 && BC.phaseOf(B, .22) === 2 && BC.phaseOf(B, .01) === 2);
  const sc = BC.schedule(B, { secs: 420, n: 4 });
  const phasesSeen = new Set(sc.map((x) => x.phase));
  ok('a 420 s fight on paper goes through every phase', phasesSeen.size === B.phases.length);
  ok('every dangerous blow is telegraphed at least MIN_WIND before it lands (enrage too)', sc.filter((x) => x.kind && BC.DANGER.has(x.kind)).every((x) => x.wind >= D.MIN_WIND));
  ok('the enraged phase winds up quicker, never under MIN_WIND', B.phases[2].enrage && BC.windOf(B, B.parts.maw, 2) < B.parts.maw.wind && BC.windOf(B, B.parts.maw, 2) >= D.MIN_WIND);
  const used = new Set(sc.map((x) => x.part).filter((k) => k[0] !== '@'));
  ok('every part of the boss turns up in a fight', ['maw', 'upheaval', 'roots', 'charge'].every((k) => used.has(k)), [...used]);
  ok('the thrash (crowd) only with 3+ near', !BC.schedule(B, { secs: 420, n: 1 }).some((x) => x.part === 'thrash'));
  ok('no part comes twice inside its cooldown', Object.keys(B.parts).every((k) => { const ts = sc.filter((x) => x.part === k).map((x) => x.t); return ts.every((x, i) => !i || x - ts[i - 1] >= B.parts[k].cd - 1e-6); }));
  ok('the phase change has a pause (a transition)', sc.some((x) => x.part === '@phase' && x.wind > 0));
  ok('soft enrage: none before 600 s, grows after, capped at x1.5', BC.softMul(B, 599) === 1 && BC.softMul(B, 720) > 1 && BC.softMul(B, 1e5) === 1 + B.soft.max);
  const gaps = sc.filter((x, i) => i && x.kind && sc[i - 1].kind).map((x, i) => x.t - sc.filter((y) => y.kind)[i].t);
  ok('there is room to breathe between two blows (>= 1.5 s)', gaps.every((g) => g >= 1.5), Math.min(...gaps).toFixed(2));
}

// ---------------------------------------------------------------- the mechanics: solo-safe, no soft lock
{
  const mech = d1.route.find((r) => r.kind === 'mechanic').mech;
  const LY = RL.layoutOf(d1), SL = LY.rooms.find((r) => r.kind === 'mechanic');
  const spots = [{ x: SL.x0 + 2.4, z: SL.z1 + 3.2 }, { x: SL.x1 - 2.4, z: SL.z1 + 3.2 }], far = Math.hypot(spots[0].x - spots[1].x, spots[0].z - spots[1].z);
  const Wsolo = M.soloWindowOf(mech, spots);
  ok('winches solo: the window covers the walk between them with room to spare', Wsolo > far / M.WALK, { window: Wsolo, walk: +(far / M.WALK).toFixed(1) });
  let W = new M.Winches(mech, spots);
  ok('winches solo: one, then a walk at her pace, then the other: open', W.pull(0, 0, 'a', 1) === 'held' && W.pull(1, far / 6.5 + .5, 'a', 1) === 'open');
  W = new M.Winches(mech, spots);
  W.pull(0, 0, 'a', 1); const back = W.tick(Wsolo + .1, 1);
  ok('winches solo: too slow, the first springs back (a miss), and the window widens', back === 1 && W.misses === 1 && W.window(1) > Wsolo);
  ok('winches: no soft lock (after any number of misses, a try opens it)', (() => { const X = new M.Winches(mech, spots); for (let k = 0; k < 12; k++) { X.pull(0, k * 100, 'a', 1); X.tick(k * 100 + 99, 1); } return X.pull(0, 5000, 'a', 1) === 'held' && X.pull(1, 5000 + Wsolo * .9, 'a', 1) === 'open'; })());
  ok('winches solo: the window stops widening at x2', (() => { const X = new M.Winches(mech, spots); X.misses = 50; return Math.abs(X.window(1) - 2 * Wsolo) < 1e-9; })());
  ok('winches party: two players get the party window', W.window(2) === (mech.partyWindow || 6));
  const P = new M.Winches(mech, spots);
  ok('winches party: both within the window: open', P.pull(0, 10, 'a', 2) === 'held' && P.pull(1, 13, 'b', 2) === 'open' && P.pull(0, 14, 'a', 2) === 'already');
  const RC = new M.ReadyCheck({ waitS: 20 });
  ok('ready check solo: her word is enough', RC.say('a', 0) && RC.check(['a'], 0));
  const RP = new M.ReadyCheck({ waitS: 20 }); RP.say('a', 0);
  ok('ready check party: waits for everyone...', !RP.check(['a', 'b', 'c'], 5) && RP.countdown(5) === 15);
  ok('...or the first word + 20 s (nobody holds the party at the door)', RP.check(['a', 'b', 'c'], 20));
  ok('ready check: nobody said ready: the gate waits (no auto-start)', !new M.ReadyCheck().check(['a'], 999));
}

// ---------------------------------------------------------------- the realm's layout
{
  const LY = RL.layoutOf(d1);
  ok('layout: a room per step of the route, a gate between each two', LY.rooms.length === d1.route.length && LY.gates.length === d1.route.length - 1);
  let reach = true;
  for (const G of LY.gates) {
    const a = LY.rooms[G.from], b = LY.rooms[G.to];
    const inA = RL.onFloor(LY, G.x, G.c.z0 + .3), inB = RL.onFloor(LY, G.x, G.c.z1 - .3), mid = RL.onFloor(LY, G.x, G.z);
    if (inA !== a || inB !== b || !mid?.passage) reach = false;
  }
  ok('layout: every passage joins its two rooms (every room reachable from the door)', reach);
  ok('layout: each room\'s spot is on its own floor', LY.rooms.every((r) => { const s = { x: r.cx, z: r.shape === 'c' ? r.z0 - 3 : r.z0 - 2.5 }; return RL.roomAt(LY, s.x, s.z) === r; }));
  const A = LY.rooms.find((r) => r.kind === 'arena');
  ok('layout: the arena is round and big enough for the charge', A.shape === 'c' && A.r >= 16, A.r);
  // Roy 09.11 ("cannot get past the first corridor"): realm.blocked is onFloor(pad .35); a doorway must have NO strip a walker at 60 Hz (.09 m a
  // frame) cannot cross. Every built dungeon, three lines of the spine (a body's width either side), a 1 cm grid from the arrival to the far end.
  for (const dd of D.DUNGEONS.filter((x) => x.built)) {
    const L2 = RL.layoutOf(dd), bad = []; const zEnd = L2.rooms[L2.rooms.length - 1].z1;
    for (const x of [-1.8, 0, 1.8]) for (let z = -2.5; z > zEnd + .8; z -= .01) if (!RL.onFloor(L2, x, z, .35)) bad.push([x, +z.toFixed(2)]);
    ok(`layout ${dd.id}: no invisible wall across a doorway (1 cm grid, pad .35, three lanes)`, bad.length === 0, bad.slice(0, 4));
  }
  ok('layout: off the floor is nowhere', RL.onFloor(LY, 500, 500) === null && RL.onFloor(LY, A.cx + A.r + 2, A.cz) === null);
}

// ---------------------------------------------------------------- a blow's shape (every page judges its own hero by it)
{
  const inS = BS.inShape;
  ok('shape circle: in / out', inS({ s: 'c', x: 0, z: 0, r: 3 }, 2, 2, 0) && !inS({ s: 'c', x: 0, z: 0, r: 3 }, 3, 3, 0));
  ok('shape cone: in front / behind', inS({ s: 'o', x: 0, z: 0, a: 0, len: 6, half: .55 }, 0, 4, 0) && !inS({ s: 'o', x: 0, z: 0, a: 0, len: 6, half: .55 }, 0, -4, 0) && !inS({ s: 'o', x: 0, z: 0, a: 0, len: 6, half: .55 }, 4, 1, 0));
  ok('shape lane: on it / beside it', inS({ s: 'l', x: 0, z: 0, a: 0, len: 20, w: 4 }, 1, 10, 0) && !inS({ s: 'l', x: 0, z: 0, a: 0, len: 20, w: 4 }, 4, 10, 0));
  ok('shape: a hero\'s radius counts', inS({ s: 'c', x: 0, z: 0, r: 3 }, 3.2, 0, .4));
}

// ---------------------------------------------------------------- the page's server adapter: falls back without the migration
{
  const g = { onlineChar: { id: 'x1', name: 'X' }, hero: { level: 25 } };
  const rpcErr = { rpc: async () => { throw Object.assign(new Error('UNEXPECTED'), { code: 'UNEXPECTED' }); } };
  const sv = S.dungeonServer(g, { status: 'on' }, { client: rpcErr });
  const v = await sv.call('dungeon_open', { p_dungeon: 'rootbound' });
  ok('adapter: no functions on the server yet -> the stand-in answers (the client degrades safely)', v.ok && sv.mode === 'local' && sv.stats.failed === 1);
  const sv2 = S.dungeonServer(g, { status: 'on' }, { client: { rpc: async () => { throw Object.assign(new Error('MEMBER_AWAY'), { code: 'NOT_MEMBER' }); } } });
  ok('adapter: a rule refusal from the server is an answer, not a fallback', await sv2.call('dungeon_beat', { p_inst: 'q' }).then(() => false, (e) => e.code === 'NOT_MEMBER'));
  const sv3 = S.dungeonServer(g, { status: 'off' }, { client: rpcErr });
  ok('adapter: offline -> the stand-in', (await sv3.call('dungeon_open', { p_dungeon: 'rootbound' })).ok && sv3.stats.failed === 0);
}


// ---------------------------------------------------------------- the boss's HP by the party's size (docs/dungeons/boss_hp_scaling.md)
{
  const SC = await import('../tools/dungeon_scale.mjs');
  ok('hpFactor: solo = hpSolo, a full party (DG.cap) = 1, strictly rising, clamped outside 1..cap', D.DUNGEONS.every((d) => { const f = [1, 2, 3, 4, 5, 6].map((n) => R.hpFactor(d, n)); return Math.abs(f[0] - d.hpSolo) < 1e-12 && f[5] === 1 && f.every((x, i) => !i || x > f[i - 1]) && R.hpFactor(d, 0) === f[0] && R.hpFactor(d, 9) === 1; }));
  ok('hpFactor: a dungeon with no hpSolo gets the full boss for every n', [1, 3, 6].every((n) => R.hpFactor({ hp: 5 }, n) === 1) && R.bossHpFor({ hp: 5 }, 1) === 5);
  ok('the six dungeons\' hpSolo are small enough to be a solo fight (0.03 .. 0.2)', D.DUNGEONS.every((d) => d.hpSolo >= .03 && d.hpSolo <= .2));
  // the stand-in server by n: roster of n at the dungeon's floor level, all online and near
  const GOLD = {}; const goals = [];
  for (const d of D.DUNGEONS.filter((x) => x.built)) {
    for (let n = 1; n <= 6; n++) {
      let tt = 5000; const ids = Array.from({ length: n }, (_, i) => 'p' + i), ppl = Object.fromEntries(ids.map((id) => [id, { id, name: id, level: d.lv.min, online: true }]));
      let who = 'p0'; const dv = S.devDungeonServer({ now: () => tt, who: { me: () => who, char: (id) => ppl[id], party: () => (n > 1 ? { id: 'P', leader: 'p0', members: ids } : null) }, rnd: fixed });
      const o = dv.call('dungeon_open', { p_char: 'p0', p_dungeon: d.id, p_near: ids.slice(1) });
      goals.push([d.id, n, o.ok && o.boss_hp === R.bossHpFor(d, n) && o.hp_left === o.boss_hp && Math.abs(o.boss_hp - d.hp * R.hpFactor(d, n)) <= .5]);
      if (n === 1 || n === 6) GOLD[d.id + n] = o.boss_hp;
    }
  }
  ok('dev server: boss_hp = round(hp x factor(n)) for all 5 dungeons x n 1..6 (hp_left = boss_hp at open)', goals.every((x) => x[2]), goals.filter((x) => !x[2]));
  ok('dev server: solo = hp x hpSolo; a full party = the full hp', D.DUNGEONS.every((d) => GOLD[d.id + 1] === Math.round(d.hp * d.hpSolo) && GOLD[d.id + 6] === d.hp));
  // a solo run at the FLOOR level with the reference solo DPS (tools/dungeon_scale.mjs: the four jobs' mean, the boss's solo uptime):
  // the stand-in finishes it in about 15 game-minutes (12-18), reports one every hitS, and the honest floor min_s is sane
  const res = [];
  for (const d of D.DUNGEONS.filter((x) => x.built)) {
    let tt = 9000; const ppl = { s: { id: 's', name: 's', level: d.lv.min, online: true } }; let who = 's';
    const dv = S.devDungeonServer({ now: () => tt, who: { me: () => who, char: (id) => ppl[id], party: () => null }, rnd: fixed });
    const o = dv.call('dungeon_open', { p_char: 's', p_dungeon: d.id }), I = o.instance;
    dv.call('dungeon_enter', { p_char: 's', p_inst: I }); for (let st = 1; st <= 5; st++) dv.call('dungeon_beat', { p_char: 's', p_inst: I, p_stage: st });
    dv.call('dungeon_boss', { p_char: 's', p_inst: I, p_what: 'start' });
    const dps = SC.soloDps(d, d.lv.min); let v = null, secs = 0;
    for (let i = 0; i < 40000 && !v; i++) { tt += DG.hitS; secs += DG.hitS; if (i % 6 === 0) dv.call('dungeon_beat', { p_char: 's', p_inst: I }); const h = dv.call('dungeon_hit', { p_char: 's', p_inst: I, p_dmg: Math.round(dps * DG.hitS) }); if (h.state === 'done') v = h; }
    res.push({ id: d.id, min: +(secs / 60).toFixed(1), dps: Math.round(dps), minS: Math.round(R.minKillS(d, 1)), done: !!v });
  }
  ok('a solo run at the floor level with the reference solo DPS: done in 12-18 game-minutes, in every dungeon', res.every((r) => r.done && r.min >= 12 && r.min <= 18), res);
  ok('the honest floor min_s of a solo kill is under 2 minutes in every dungeon (the instance lives 2 h)', res.every((r) => r.minS > 10 && r.minS < 120 && r.minS < DG.maxLifeS / 60), res.map((r) => r.minS));
  // gear sensitivity: 20% weaker gear still finishes well inside the 2 h life; a lone player is never refused for being 'too fast' at the floor
  ok('with 20% weaker gear a solo run at the floor still ends under 25 minutes (the 2 h life has lots of margin)', D.DUNGEONS.filter((x) => x.built).every((d) => d.hp * R.hpFactor(d, 1) / (SC.soloDps(d, d.lv.min, .8) / 1) < 25 * 60), 'dps x .8');
  // the plausibility rate is the FULL boss's: a lone player's allowance is the same as a party member's
  { let tt = 1; const ppl = { s: { id: 's', name: 's', level: 25, online: true } }; const dv = S.devDungeonServer({ now: () => tt, who: { me: () => 's', char: (id) => ppl[id], party: () => null }, rnd: fixed });
    const o = dv.call('dungeon_open', { p_char: 's', p_dungeon: 'rootbound' }); dv.call('dungeon_enter', { p_char: 's', p_inst: o.instance }); dv.call('dungeon_boss', { p_char: 's', p_inst: o.instance, p_what: 'start' });
    tt += 10; const h = dv.call('dungeon_hit', { p_char: 's', p_inst: o.instance, p_dmg: 1e8 });
    ok('dev server: a solo report is allowed what a party member is: refDps of the FULL boss x capMul x seconds (not of the scaled hp)', Math.abs(h.took - Math.min(Math.round(R.refDpsOf(d1) * DG.capMul * 10), h.took)) <= 1 && h.took >= R.refDpsOf(d1) * DG.capMul * 10 - 2 && h.took <= R.refDpsOf(d1) * DG.capMul * 10 + 2, h.took); }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
