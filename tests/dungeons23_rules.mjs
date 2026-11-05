// PARTY DUNGEONS 2 and 3 (The Kabeiroi Furnace, The Vault of the Anemoi), the rules in node (no browser): the table (built,
// three languages, a route of their own, each unlike dungeon 1 and unlike each other), the bosses' scripts (lint, more parts
// and phases than Rootmaw's, every blow telegraphed >= MIN_WIND even enraged, every phase on paper, the 'behind' vent only
// with company), every new part kind played by bossparts.js, the mechanic rooms solo-safe (the levers' solo window; the
// pylons in order, no soft lock), the layouts, the calibration (data.js HP = the tool's; six at the top ~420 s), the cap of 6,
// the loot tables (every item exists, never empty, odds by level band) and the stand-in server for a party of six (the
// loot rolled once each, the ack without gear, a report over hitMax refused).
//   node tests/dungeons23_rules.mjs
globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const D = await import('../js/online/dungeons/data.js');
const R = await import('../js/online/dungeons/rules.js');
const BC = await import('../js/online/dungeons/bosscore.js');
const M = await import('../js/online/dungeons/mechanics.js');
const S = await import('../js/online/dungeons/server.js');
const TX = await import('../js/online/dungeons/texts.js');
const RL = await import('../js/online/dungeons/realm.js');
const BP = await import('../js/online/dungeons/bossparts.js');
const CAL = await import('../tools/dungeon_calib.mjs');
const { ITEMS } = await import('../js/weapons.js');
const { MATERIALS } = await import('../js/monsterdb.js');

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const throws = (fn, code) => { try { fn(); return false; } catch (e) { return !code || e.code === code; } };
const L3 = (x) => !!(x?.he && x?.en && x?.es);
const d1 = D.byId('rootbound'), NEW = [D.byId('kabeiroi'), D.byId('anemoi')];
const KINDS = ['entry', 'combat', 'mechanic', 'miniboss', 'gate', 'arena', 'reward'];

// ---------------------------------------------------------------- the table
for (const d of NEW) {
  ok(`${d.id}: built, levels ${d.lv.min}-${d.lv.max}, its own NPC body`, d.built && d.npcRig && d.npcRig !== d1.npcRig, d.npcRig);
  ok(`${d.id}: named in he / en / es (name, boss, npc, title, blurb, warnings, objectives, its own lines)`, ['name', 'boss', 'npc', 'title', 'blurb'].every((k) => L3(d[k])) && d.warn.length >= 4 && d.warn.every(L3) && Object.values(d.obj).every(L3) && Object.values(d.dx).every(L3));
  ok(`${d.id}: its route: ${KINDS.join(', ')}`, JSON.stringify(d.route.map((r) => r.kind)) === JSON.stringify(KINDS));
  ok(`${d.id}: every room named in three languages`, d.route.every((r) => L3(TX.ROOM[r.id])), d.route.filter((r) => !L3(TX.ROOM[r.id])).map((r) => r.id));
  const hall = d.route[1];
  ok(`${d.id}: the hall: three waves, an elite in the last`, hall.waves.length >= 3 && hall.waves[hall.waves.length - 1].foes.some((f) => f[2]?.elite));
  ok(`${d.id}: a theme kind of its own, a boss and a mini-boss of its own`, d.theme.kind && d.theme.kind !== d1.theme.kind && d.bossDef !== d1.bossDef && d.route[3].mini && d.route[3].mini !== 'overseer');
  ok(`${d.id}: its mechanic's lines (use / held / back / open) in three languages`, (() => { const T = TX.MECH_TX[d.route[2].mech.kind]; return T && ['use', 'held', 'back', 'open'].every((k) => L3(TX.DX[T[k]])) && L3(D.OBJ[d.route[2].goal]); })(), d.route[2].mech.kind);
}
ok('the two are unlike each other (theme, mechanic, boss, arena)', NEW[0].theme.kind !== NEW[1].theme.kind && NEW[0].route[2].mech.kind !== NEW[1].route[2].mech.kind && NEW[0].bossDef !== NEW[1].bossDef && !!NEW[0].route[5].channels && !!NEW[1].route[5].rods);
ok('every mechanic kind is unlike dungeon 1\'s (twin winches)', NEW.every((d) => d.route[2].mech.kind !== (d1.route[2].mech.kind || 'twin')));
ok('the gear rarity names in three languages', ['common', 'rare', 'epic', 'legendary'].every((k) => L3(TX.RARITY_TX[k])) && L3(TX.DX.lootH) && L3(TX.DX.noGear) && L3(TX.DX.rewardsLoot));

// ---------------------------------------------------------------- the bosses
const RM = D.BOSSES[d1.bossDef];
for (const k of ['akmon', 'forgewarden', 'thyella', 'galeherald']) ok(`${k}: lint clean (every dangerous part telegraphed, wind-up >= ${D.MIN_WIND} s, a cooldown)`, BC.lint(D.BOSSES[k]).length === 0, BC.lint(D.BOSSES[k]));
const OLD = ['bite', 'ring', 'burrow', 'roots', 'charge', 'roar'];
for (const d of NEW) {
  const B = D.BOSSES[d.bossDef];
  ok(`${d.bossDef}: more fight parts and phases than Rootmaw (${Object.keys(B.parts).length} > ${Object.keys(RM.parts).length}, ${B.phases.length} > ${RM.phases.length})`, Object.keys(B.parts).length > Object.keys(RM.parts).length && B.phases.length > RM.phases.length);
  ok(`${d.bossDef}: much larger than Rootmaw (height ${B.height} m)`, B.height > RM.height);
  ok(`${d.bossDef}: every part's kind is played (boss.js or bossparts.js)`, Object.values(B.parts).every((A) => OLD.includes(A.kind) || BP.NEW_KINDS.includes(A.kind)), Object.values(B.parts).map((A) => A.kind));
  ok(`${d.bossDef}: every phase after the first has a transition (a pause, a banner in three languages)`, B.phases.slice(1).every((P) => P.transition > 0 && L3(P.say)) && L3(B.phases[0].say));
  ok(`${d.bossDef}: its last phase is enraged; every wind-up stays >= MIN_WIND there`, B.phases[B.phases.length - 1].enrage && Object.values(B.parts).every((A) => !BC.isDanger(A) || BC.windOf(B, A, B.phases.length - 1) >= D.MIN_WIND));
  for (const n of [1, 6]) {
    const sc = BC.schedule(B, { secs: 900, n });
    ok(`${d.bossDef} (${n} player${n > 1 ? 's' : ''}): every blow telegraphed >= MIN_WIND, no part inside its cooldown`, sc.filter((x) => x.kind && BC.isDanger(B.parts[x.part])).every((x) => x.wind >= D.MIN_WIND)
      && Object.keys(B.parts).every((k) => { const ts = sc.filter((x) => x.part === k).map((x) => x.t); return ts.every((x, i) => !i || x - ts[i - 1] >= B.parts[k].cd - 1e-6); }));
  }
  const sc6 = BC.schedule(B, { secs: 420, n: 6 });
  ok(`${d.bossDef}: a 420 s fight on paper goes through every phase`, new Set(sc6.map((x) => x.phase)).size === B.phases.length);
  const used = new Set(BC.schedule(B, { secs: 900, n: 6 }).map((x) => x.part));
  ok(`${d.bossDef}: every part turns up in a long fight of six`, Object.keys(B.parts).filter((k) => B.parts[k].kind !== 'roar').every((k) => used.has(k)), [...used]);
  ok(`${d.bossDef}: soft enrage after 600 s, capped at x1.5`, BC.softMul(B, 599) === 1 && BC.softMul(B, 1e5) === 1.5);
}
ok('akmon: the vent comes out of its back only when someone stands there (never alone in front of it)', !BC.schedule(D.BOSSES.akmon, { secs: 900, n: 1 }).some((x) => x.part === 'vent') && BC.schedule(D.BOSSES.akmon, { secs: 900, n: 4 }).some((x) => x.part === 'vent'));
ok('akmon: its overheat phase (the channels) is the enraged one', D.BOSSES.akmon.phases.some((P) => P.overheat && P.enrage));
ok('thyella: the rim falls in a later phase, the eye (ascend) after it, her aloft parts listed', D.BOSSES.thyella.phases.findIndex((P) => P.rim) > 0 && D.BOSSES.thyella.phases.findIndex((P) => P.parts.includes('ascend')) > D.BOSSES.thyella.phases.findIndex((P) => P.rim) && D.BOSSES.thyella.aloftParts.every((k) => D.BOSSES.thyella.parts[k]));
ok('thyella: aloft she takes x0.3, grounded and stunned x1.5; four rods', D.BOSSES.thyella.parts.ascend.aloftMul === .3 && D.BOSSES.thyella.exposedMul === 1.5 && D.BOSSES.thyella.parts.ascend.rods === 4 && NEW[1].route[5].rods === 4);
ok('bosscore: a part with a blow (mul) is dangerous (linted), whatever its kind', BC.isDanger({ kind: 'cyclone', mul: .5 }) && !BC.isDanger({ kind: 'roar' }));

// ---------------------------------------------------------------- the mechanic rooms: solo-safe, no soft lock
{
  const d = NEW[0], mech = d.route[2].mech, LY = RL.layoutOf(d), SL = LY.rooms.find((r) => r.kind === 'mechanic');
  const spots = [{ x: SL.x0 + 2.6, z: SL.z1 + 3.4 }, { x: SL.x1 - 2.6, z: SL.z1 + 3.4 }], far = Math.hypot(spots[0].x - spots[1].x, spots[0].z - spots[1].z);
  const W = M.makeMech(mech, spots);
  ok('levers: a two-lever mechanic (the winches\' rules)', W instanceof M.Winches && mech.kind === 'levers');
  ok('levers alone: the window covers the walk between them', W.window(1) > far / M.WALK, { win: W.window(1), walk: +(far / M.WALK).toFixed(1) });
  ok('levers alone: one, the walk, the other: open', W.pull(0, 0, 'a', 1) === 'held' && W.pull(1, far / 6.5 + .5, 'a', 1) === 'open');
  ok('levers party: the party window', M.makeMech(mech, spots).window(2) === mech.partyWindow);
}
{
  const d = NEW[1], mech = d.route[2].mech, LY = RL.layoutOf(d), SL = LY.rooms.find((r) => r.kind === 'mechanic');
  const step = (SL.len - 10) / 3, spots = [0, 1, 2, 3].map((i) => ({ x: i % 2 ? SL.x1 - 2.8 : SL.x0 + 2.8, z: SL.z0 - 5 - i * step }));
  const walk = spots.slice(1).reduce((a, s, i) => a + Math.hypot(s.x - spots[i].x, s.z - spots[i].z), 0);
  let P = M.makeMech(mech, spots);
  ok('pylons: four, in order', P instanceof M.Pylons && P.n === 4 && P.next === 0);
  ok('pylons: a wrong one is refused (the order matters), the next one stays the first', P.pull(2, 0, 'a', 1) === 'wrong' && P.next === 0 && P.turned === 0);
  ok('pylons alone: the window covers the walk along the order (x1.5 + 2 s)', P.window(1) > walk / M.WALK && P.window(1) > P.window(2), { win: P.window(1), walk: +(walk / M.WALK).toFixed(1), party: P.window(2) });
  let t = 0, res = []; for (let i = 0; i < 4; i++) { if (i) t += Math.hypot(spots[i].x - spots[i - 1].x, spots[i].z - spots[i - 1].z) / 6.5 + .4; res.push(P.pull(i, t, 'a', 1)); }
  ok('pylons alone: at her pace all four: open', JSON.stringify(res) === JSON.stringify(['held', 'held', 'held', 'open']) && P.open, res);
  P = M.makeMech(mech, spots); P.pull(0, 0, 'a', 1); P.pull(1, 1, 'a', 1);
  const w0 = P.window(1), back = P.tick(w0 + .1, 1);
  ok('pylons alone: too slow, every charge fades (a miss), the order starts again, the window widens', back === 2 && P.turned === 0 && P.next === 0 && P.misses === 1 && P.window(1) > w0);
  ok('pylons: the window stops widening at x2', (() => { const X = M.makeMech(mech, spots); const w = X.window(1); X.misses = 40; return Math.abs(X.window(1) - 2 * w) < 1e-9; })());
  ok('pylons: no soft lock (after any number of misses a try opens it)', (() => { const X = M.makeMech(mech, spots); for (let k = 0; k < 12; k++) { X.pull(0, k * 100, 'a', 1); X.tick(k * 100 + 99, 1); } const T0 = 5000; return ['held', 'held', 'held', 'open'].every((want, i) => X.pull(i, T0 + i * 2, 'a', 1) === want); })());
  ok('pylons party: the party window (9 s), already-charged says already', (() => { const X = M.makeMech(mech, spots); return X.window(3) === 9 && X.pull(0, 0, 'a', 3) === 'held' && X.pull(0, 1, 'b', 3) === 'already'; })());
  ok('pylons: left(i) runs from 1 down to 0 over the window', (() => { const X = M.makeMech(mech, spots); X.pull(0, 0, 'a', 2); return X.left(0, 0, 2) === 1 && Math.abs(X.left(0, 4.5, 2) - .5) < 1e-9 && X.left(1, 1, 2) === 0; })());
}

// ---------------------------------------------------------------- the layouts
for (const d of NEW) {
  const LY = RL.layoutOf(d);
  let reach = true;
  for (const G of LY.gates) { const a = LY.rooms[G.from], b = LY.rooms[G.to]; if (RL.onFloor(LY, G.x, G.c.z0 + .3) !== a || RL.onFloor(LY, G.x, G.c.z1 - .3) !== b || !RL.onFloor(LY, G.x, G.z)?.passage) reach = false; }
  ok(`${d.id}: a room per step, every room reachable from the door`, LY.rooms.length === d.route.length && LY.gates.length === d.route.length - 1 && reach);
  const A = LY.rooms.find((r) => r.kind === 'arena');
  ok(`${d.id}: the arena is round and wider than dungeon 1's`, A.shape === 'c' && A.r > (d1.route.find((r) => r.kind === 'arena').r || 18), A.r);
}
ok('anemoi: the rim leaves a floor wide enough to fight on (rimR >= 14, the rods inside it)', NEW[1].route[5].rimR >= 14 && NEW[1].route[5].rimR - 3 > 8);

// ---------------------------------------------------------------- the calibration (Roy 05.11: six at the top ~7 min)
for (const d of NEW) {
  const C = CAL.calibrate(d);
  ok(`${d.id}: data.js HP = the tool's (${C.hp})`, Math.abs(C.hp - d.hp) <= 100, { tool: C.hp, table: d.hp });
  ok(`${d.id}: the mini-boss HP = the tool's`, Math.abs(C.miniHp - d.miniHp) <= 100, { tool: C.miniHp, table: d.miniHp });
  ok(`${d.id}: six at the top in ~420 s; six at the middle ~10-17 min; four at the top longer; alone very hard`, Math.abs(C.t6 - 420) <= 5 && C.t6mid > 600 && C.t6mid < 1020 && C.t4 > C.t6 && C.t1 > 1200, { t6: Math.round(C.t6), t6mid: Math.round(C.t6mid), t4: Math.round(C.t4), t1: Math.round(C.t1) });
  console.log(`      ${d.id}: 6@${d.lv.max} ${(C.t6 / 60).toFixed(1)} min, 6@${C.mid} ${(C.t6mid / 60).toFixed(1)}, 4@${d.lv.max} ${(C.t4 / 60).toFixed(1)}, 6@${d.lv.min} ${(C.t6low / 60).toFixed(1)}, 1@${d.lv.max} ${(C.t1 / 60).toFixed(1)}; uptime(6) melee ${(C.uptime[6].melee * 100).toFixed(0)}% ranged ${(C.uptime[6].ranged * 100).toFixed(0)}%`);
}
ok('the reference: HP / (6 x 420); the dungeon cap is 6', D.REF_PARTY === 6 && R.DG.cap === 6 && NEW.every((d) => Math.abs(R.refDpsOf(d) - d.hp / 2520) < 1e-6));
ok('one honest report of the strongest boss stays far under hitMax', NEW.every((d) => R.refDpsOf(d) * R.DG.capMul * R.DG.hitS < R.DG.hitMax));

// ---------------------------------------------------------------- the loot (Roy 05.11)
const BUILT = D.DUNGEONS.filter((d) => d.built);
const { MATERIAL_IDS } = await import('../js/online/craft/data.js'); // (the craft's materials: items online, craft/index.js registerCraftItems)
const known = (id) => !!(ITEMS[id] || MATERIALS[id] || MATERIAL_IDS.includes(id));
const fixed = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
for (const d of BUILT) {
  const L = d.loot;
  ok(`${d.id}: a loot table of the documented shape`, Array.isArray(L?.etc) && Array.isArray(L.potions) && L.potions.length && Array.isArray(L.gear?.lvl) && L.gear.chance > 0 && ['common', 'rare', 'epic', 'legendary'].every((k) => typeof L.gear.rarity[k] === 'number'));
  ok(`${d.id}: every item of it exists (the item catalog / the materials)`, [...L.etc, ...L.potions].every((r) => known(r[0]) && r[1] > 0 && r[1] <= 1 && r[2] >= 1 && r[3] >= r[2]), [...L.etc, ...L.potions].filter((r) => !known(r[0])).map((r) => r[0]));
  ok(`${d.id}: its gear levels inside the dungeon's range (the band's own gear)`, L.gear.lvl[0] >= d.lv.min && L.gear.lvl[1] <= d.lv.max && L.gear.lvl[0] <= L.gear.lvl[1]);
  const rnd = fixed(11 + d.n), N = 20000; let empty = 0, gear = 0, ep = 0, lg = 0, bad = 0;
  for (let i = 0; i < N; i++) {
    const r = R.rollReward(d, rnd);
    if (!r.items.length) empty++;
    if (!r.items.every(([id, n]) => [...L.etc, ...L.potions].some((x) => x[0] === id && n >= x[2] && n <= x[3]))) bad++;
    if (r.gear) { gear++; if (r.gear.grade === 1) ep++; if (r.gear.grade === 2) lg++; if (r.gear.lv < L.gear.lvl[0] || r.gear.lv > L.gear.lvl[1]) bad++; }
  }
  const O = R.lootOdds(L);
  ok(`${d.id}: every clear gives at least one item; every roll within the table`, empty === 0 && bad === 0, { empty, bad });
  ok(`${d.id}: the gear roll's odds as the table says (+-1.5%)`, Math.abs(gear / N - O.gear) < .015 && Math.abs(ep / N - O.epic) < .006 && Math.abs(lg / N - O.legendary) < .004, { gear: gear / N, epic: ep / N, leg: lg / N, O });
  ok(`${d.id}: under level 120: Epic rare (< 5% a clear), Legendary very rare (< 1%)`, d.lv.max >= 120 || (O.epic < .05 && O.legendary < .01), O);
}
ok('higher dungeons give somewhat better gear (levels up, Epic odds not down)', BUILT.every((d, i) => !i || (d.loot.gear.lvl[1] > BUILT[i - 1].loot.gear.lvl[1] && R.lootOdds(d.loot).epic >= R.lootOdds(BUILT[i - 1].loot).epic)));
ok('dungeon 1: no Legendary at its level', R.lootOdds(d1.loot).legendary === 0);
ok('a table without potions or etc still gives the guaranteed one', (() => { const r = R.rollLoot({ etc: [['m_bone', 0, 1, 1]], potions: [['potion_hp', 0, 2, 3]], gear: { lvl: [1, 2], chance: 0, rarity: { common: 1, rare: 0, epic: 0, legendary: 0 } } }, fixed(5)); return r.items.length === 1 && r.items[0][0] === 'potion_hp' && r.items[0][1] === 2 && r.gear === null; })());
ok('rare: a Normal piece at the top of the band; epic/legendary: that grade at the top', (() => { const G = { lvl: [50, 60], chance: 1, rarity: { common: 0, rare: 1, epic: 0, legendary: 0 } }; const a = R.rollLoot({ etc: [], potions: [['potion_hp', 1, 1, 1]], gear: G }, fixed(3)).gear; const b = R.rollLoot({ etc: [], potions: [['potion_hp', 1, 1, 1]], gear: { ...G, rarity: { common: 0, rare: 0, epic: 1, legendary: 0 } } }, fixed(3)).gear; return a.grade === 0 && a.rarity === 'rare' && a.lv === 60 && b.grade === 1 && b.lv === 60; })());
ok('a dungeon without loot keeps the first round\'s fixed reward', (() => { const x = { ...d1, loot: undefined }; const r = R.rollReward(x, fixed(9)); return r.items.length === 2 && r.items[1][0] === 'relic' && r.gear.lv === d1.reward.gearLv; })());

// ---------------------------------------------------------------- the stand-in server: a party of six in the Furnace
{
  let t = 1000, me = 'p0'; const clock = () => t;
  const people = Object.fromEntries(Array.from({ length: 7 }, (_, i) => ['p' + i, { id: 'p' + i, name: 'Hero' + i, level: 52 + i, online: true }]));
  let party = { id: 'P6', leader: 'p0', members: ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'] };
  const dev = S.devDungeonServer({ now: clock, who: { me: () => me, char: (id) => people[id], party: () => party }, rnd: fixed(17) });
  const as = (who, name, a = {}) => { me = who; return dev.call(name, { p_char: who, ...a }); };
  const d = NEW[0];
  const big = as('p0', 'dungeon_open', { p_dungeon: d.id, p_near: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] });
  ok('a party of seven: refused at the dungeon (cap 6; the party itself may be 8)', !big.ok && big.code === 'PARTY_TOO_BIG' && big.cap === 6, big);
  party = { ...party, members: party.members.slice(0, 6) };
  const o = as('p0', 'dungeon_open', { p_dungeon: d.id, p_near: ['p1', 'p2', 'p3', 'p4', 'p5'] });
  ok('a party of six: in, the boss at the Furnace\'s HP', o.ok && o.boss_hp === d.hp, o);
  const I = o.instance;
  for (let i = 0; i < 6; i++) as('p' + i, 'dungeon_enter', { p_inst: I });
  for (let s = 1; s <= 5; s++) as('p0', 'dungeon_beat', { p_inst: I, p_stage: s });
  as('p0', 'dungeon_boss', { p_inst: I, p_what: 'start' });
  ok('a report over hitMax is refused (HIT_INVALID)', throws(() => as('p0', 'dungeon_hit', { p_inst: I, p_dmg: R.DG.hitMax + 1 }), 'HIT_INVALID'));
  const rate = R.refDpsOf(d) * 1.0; let dn = null, secs = 0; // (six at the reference DPS each)
  for (let k = 0; k < 4000 && !dn; k++) { t += R.DG.hitS; secs += R.DG.hitS; for (let i = 0; i < 6; i++) { if (k % 6 === 0) as('p' + i, 'dungeon_beat', { p_inst: I }); const v = as('p' + i, 'dungeon_hit', { p_inst: I, p_dmg: Math.round(rate * R.DG.hitS) }); if (v.state === 'done') dn = v; } }
  ok('six at the reference DPS fell it in ~7 min (the server\'s clock)', !!dn && Math.abs(secs - 420) < 10, Math.round(secs));
  const rolls = Array.from({ length: 6 }, (_, i) => as('p' + i, 'dungeon_claim', { p_inst: I }));
  ok('everyone who cleared gets loot of their own (six rolls, each at least one item)', rolls.every((r) => r.fresh && r.reward.items.length >= 1) && new Set(rolls.map((r) => JSON.stringify(r.reward))).size === 6);
  ok('a second claim is the same roll, not fresh', rolls.every((r, i) => { const x = as('p' + i, 'dungeon_claim', { p_inst: I }); return !x.fresh && JSON.stringify(x.reward) === JSON.stringify(r.reward); }));
  const noG = rolls.findIndex((r) => !r.reward.gear), withG = rolls.findIndex((r) => r.reward.gear);
  if (noG >= 0) ok('a roll without gear: ack with none; a made-up gear id is refused', throws(() => as('p' + noG, 'dungeon_ack', { p_inst: I, p_gear: 'sword@55' }), 'GEAR_INVALID') && as('p' + noG, 'dungeon_ack', { p_inst: I, p_gear: 'none' }).acked);
  if (withG >= 0) ok('a roll with gear: ack with a piece of its level', as('p' + withG, 'dungeon_ack', { p_inst: I, p_gear: `blade@${rolls[withG].reward.gear.lv}` }).acked);
  ok('(this seed has both a roll with gear and one without)', noG >= 0 && withG >= 0, { noG, withG });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
