// PARTY DUNGEONS 4 and 5 (The Drowned Reliquary of Helike, The Starfall Abyss), the rules in node (no browser): their table
// (route, levels, lines in three languages, the room names), the bosses' scripts (lint, >= 2 phases, an enraged last phase, the
// soft enrage, every dangerous blow telegraphed >= MIN_WIND, the quake's second ring too, every part used), the weak points,
// the mechanic rooms (the tide locks' Valves: solo window against the current, misses widen it, a party's window; the Orrery:
// never aligned at the start, alone it never drifts and the hint always finishes it, with a party it drifts the same on every
// page and still always finishes), the new shapes (annulus, flood, gaze, the wave's gap, the plates, the beam), the HP
// calibration (data.js = tools/dungeon_calib.mjs; a party of 6; a solo level-150 player does not beat Keteios easily), the
// reward and loot tables (Roy 05.11's shape, existing items only, gear of the band, epic very rare, legendary rarer), the
// page's stand-in server (a party of six, the reward once each, its own potion), the realm's layout and the bodies (every act
// posed without a throw or a NaN).
//   node tests/dungeons_deep.mjs
globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
// (the soft particle texture draws on a canvas: a stand-in that draws nothing)
const ctx2d = new Proxy({}, { get: (o, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}), set: () => true });

const D = await import('../js/online/dungeons/data.js');
const R = await import('../js/online/dungeons/rules.js');
const BC = await import('../js/online/dungeons/bosscore.js');
const DC = await import('../js/online/dungeons/deepcore.js');
const M = await import('../js/online/dungeons/mechanics.js');
const S = await import('../js/online/dungeons/server.js');
const TX = await import('../js/online/dungeons/texts.js');
const RL = await import('../js/online/dungeons/realm.js');
const CAL = await import('../tools/dungeon_calib.mjs');
const W = await import('../js/weapons.js');
const CR = await import('../js/online/craft/data.js');
const DP = await import('../js/online/dungeons/deep.js');
const EX = await import('../js/online/dungeons/ext.js');

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const tri = (o) => !!(o && o.he && o.en && o.es);
const H = D.byId('helike'), F = D.byId('starfall'), BOTH = [H, F];

// ---------------------------------------------------------------- the table
for (const d of BOTH) {
  const kinds = d.route.map((r) => r.kind);
  ok(`${d.id}: built, its route entry -> combat -> mechanic -> mini-boss -> boss gate -> arena -> reward`, d.built && JSON.stringify(kinds) === JSON.stringify(['entry', 'combat', 'mechanic', 'miniboss', 'gate', 'arena', 'reward']), kinds);
  ok(`${d.id}: room ids its own (no clash with another dungeon)`, d.route.every((r) => D.DUNGEONS.every((o) => o === d || !o.route.some((x) => x.id === r.id))));
  ok(`${d.id}: every room named on the tracker in he / en / es`, d.route.every((r) => tri(TX.ROOM[r.id])), d.route.filter((r) => !tri(TX.ROOM[r.id])).map((r) => r.id));
  ok(`${d.id}: every goal has its line (OBJ)`, d.route.every((r) => !r.goal || tri(D.OBJ[r.goal])));
  { const M = TX.MECH_TX[d.route.find((r) => r.kind === 'mechanic').mech.kind];
    ok(`${d.id}: its own words (dx, and its mechanic's MECH_TX lines) in he / en / es, the {n} kept`, Object.values(d.dx).every(tri) && ['sealOpen', 'wipe', 'exposed', 'claim'].every((k) => d.dx[k])
      && M && ['use', 'held', 'back', 'open'].every((k) => tri(TX.DX[M[k]])) && ['he', 'en', 'es'].every((l) => TX.DX[M.held][l].includes('{n}'))); }
  ok(`${d.id}: name, boss, npc, title, blurb and five warnings in three languages`, ['name', 'boss', 'npc', 'title', 'blurb'].every((k) => tri(d[k])) && d.warn.length >= 5 && d.warn.every(tri));
  ok(`${d.id}: a combat room of 2+ waves, of monsters that exist in the bestiary's ids`, d.route[1].waves.length >= 2 && d.route[1].waves.every((w) => w.foes.every(([t]) => /^ob[A-Z]/.test(t))));
  ok(`${d.id}: its boss and mini-boss scripts exist`, !!D.BOSSES[d.bossDef] && !!D.BOSSES[d.route[3].mini]);
  ok(`${d.id}: hooks registered for it (ext.js)`, !!EX.EXT[d.id] && ['register', 'buildRealm', 'mechanic', 'landed', 'update', 'fx', 'cleanup', 'lobby', 'npc'].every((k) => typeof EX.EXT[d.id][k] === 'function'));
}
ok('the two look and play apart: themes, mechanics, bosses, music-free data (style drowned / starfall)', H.theme.style === 'drowned' && F.theme.style === 'starfall' && H.route[2].mech.kind === 'valves' && F.route[2].mech.kind === 'orrery' && H.bossDef !== F.bossDef);
ok('deep.js texts: every line in he / en / es', Object.values(DP.LN).every((v) => tri(v) || Object.values(v).every(tri)));

// ---------------------------------------------------------------- the bosses' scripts
for (const [id, nPh] of [['keteios', 3], ['ouranos', 4], ['strategos', 1], ['shade', 1]]) {
  const B = D.BOSSES[id], L = BC.lint(B);
  ok(`${id}: lint clean (every dangerous part telegraphed >= ${D.MIN_WIND} s, the second rings too, cooldowns, phases)`, L.length === 0, L);
  if (nPh > 1) {
    ok(`${id}: ${nPh} phases, the last enraged (and chaining parts)`, B.phases.length === nPh && B.phases[nPh - 1].enrage && B.phases[nPh - 1].chain > 0);
    ok(`${id}: a soft enrage after ${B.soft.from} s, capped`, BC.softMul(B, B.soft.from - 1) === 1 && BC.softMul(B, B.soft.from + 300) > 1 && BC.softMul(B, 1e6) === 1 + B.soft.max);
    ok(`${id}: four or more dangerous parts`, Object.values(B.parts).filter((A) => BC.DANGER.has(A.kind)).length >= 4);
    ok(`${id}: every phase change pauses (a transition) and has its line`, B.phases.slice(1).every((P) => P.transition > 0 && tri(P.say)));
    const sc = BC.schedule(B, { secs: 420, n: 6 }), used = new Set(sc.map((x) => x.part));
    ok(`${id}: a 420 s fight on paper goes through every phase`, new Set(sc.map((x) => x.phase)).size === B.phases.length);
    ok(`${id}: every dangerous blow of it winds up >= MIN_WIND (enraged too)`, sc.filter((x) => x.kind && BC.DANGER.has(x.kind)).every((x) => x.wind >= D.MIN_WIND));
    const dangerous = Object.entries(B.parts).filter(([, A]) => BC.DANGER.has(A.kind) && A.w > 0).map(([k]) => k);
    const all = new Set([1, 2, 3, 4, 5, 6, 7, 8].flatMap((s) => BC.schedule(B, { secs: 420, n: 6, seed: s }).map((x) => x.part)));
    ok(`${id}: every dangerous part turns up in fights`, dangerous.every((k) => all.has(k)), dangerous.filter((k) => !all.has(k)));
    ok(`${id}: no part twice inside its cooldown`, Object.keys(B.parts).every((k) => { const ts = sc.filter((x) => x.part === k).map((x) => x.t); return ts.every((x, i) => !i || x - ts[i - 1] >= B.parts[k].cd - 1e-6); }));
    ok(`${id}: weak points that break (a share of its HP, a stun, a window or armour lost)`, Object.values(B.weak).length >= 3 && Object.values(B.weak).every((W) => W.share > 0 && W.share < .1 && W.stun > 0 && (W.vuln > 0 || W.armor > 0 || W.off || W.near != null)));
    ok(`${id}: a part it cannot use for a while is skipped (pickPart's off set)`, (() => { const k = Object.keys(B.parts).find((x) => B.parts[x].w > 0); for (let i = 0; i < 50; i++) if (BC.pickPart(B, 0, {}, 0, { crowd: 6, off: new Set([k]) }) === k) return false; return true; })());
  }
}
ok('ouranos: weak points revealed by progress (heart from phase 2, hands from 3, crown in the last)', D.BOSSES.ouranos.weak.heart.from === 1 && D.BOSSES.ouranos.weak.handL.from === 2 && D.BOSSES.ouranos.weak.crown.from === 3);
ok('keteios: arena-changing blows (the flood, the wave, the undertow) and its breakable lantern and gills', ['flood', 'wave', 'pull'].every((k) => Object.values(D.BOSSES.keteios.parts).some((A) => A.kind === k)) && ['lure', 'gillL', 'gillR'].every((k) => D.BOSSES.keteios.weak[k]));
ok('ouranos: arena-changing blows (falling plates, wells, the beam, meteors)', ['shatter', 'well', 'beam', 'meteor'].every((k) => Object.values(D.BOSSES.ouranos.parts).some((A) => A.kind === k)));
ok('the last phases combine what came before (enraged phase uses the most parts)', [D.BOSSES.keteios, D.BOSSES.ouranos].every((B) => B.phases[B.phases.length - 1].parts.length >= Math.max(...B.phases.slice(0, -1).map((P) => P.parts.length))));
ok('dungeon 1\'s script untouched by the new kinds (lint clean)', BC.lint(D.BOSSES.rootmaw).length === 0 && BC.lint(D.BOSSES.overseer).length === 0);

// ---------------------------------------------------------------- the tide locks (Valves)
{
  const mech = H.route[2].mech, LY = RL.layoutOf(H), Rm = LY.rooms[2];
  const spots = [{ x: Rm.x0 + 2.6, z: Rm.z1 + 3 }, { x: Rm.x1 - 2.6, z: Rm.z1 + 3 }, { x: Rm.x1 - 3, z: Rm.z0 - 4 }];
  const V = new DC.Valves(mech, spots), win = V.window(1), walk = DC.tourLen(spots), slow = M.WALK - mech.current * .5;
  ok('valves: the solo window covers the shortest walk against the current, x1.5 + 2 s', win >= walk / slow * 1.5 + 1.9 && win < 60, { win, walk: +walk.toFixed(1) });
  ok('valves: a party gets the party window', V.window(2) === mech.partyWindow);
  // alone, too slow: back; each miss widens it (up to x2); then in time: open (no soft lock)
  let t = 0; V.pull(0, t, 'a', 1); V.pull(1, t + 1, 'a', 1); t += win + 1; const back = V.tick(t, 1);
  ok('valves: too slow alone: they close again (a miss)', back && !V.open && V.misses === 1 && V.turned === 0);
  ok('valves: a miss widens the window by 25%', Math.abs(V.window(1) - win * 1.25) < 1e-6);
  for (let i = 0; i < 6; i++) { V.pull(0, t, 'a', 1); t += V.window(1) + 1; V.tick(t, 1); }
  ok('valves: never wider than x2', Math.abs(V.window(1) - win * 2) < 1e-6);
  t += 1; V.pull(0, t, 'a', 1); V.pull(1, t + 2, 'a', 1); const r = V.pull(2, t + 4, 'a', 1);
  ok('valves: in time: open (no state it cannot be opened from)', r === 'open' && V.open);
}
// ---------------------------------------------------------------- the orrery
{
  const mech = F.route[2].mech, spots = [{ x: -5, z: -100 }, { x: 5, z: -100 }, { x: 0, z: -110 }];
  let allOff = true; for (let s = 1; s < 200; s++) { const O = new DC.Orrery(mech, spots, s); if ([0, 1, 2].some((i) => O.aligned(i))) allOff = false; }
  ok('orrery: never aligned at the start (any seed)', allOff);
  const seed = DC.seedOf('3f2a-instance'), A = new DC.Orrery(mech, spots, seed), B = new DC.Orrery(mech, spots, seed);
  ok('orrery: the start is the instance\'s (every page the same)', JSON.stringify(A.init) === JSON.stringify(B.init) && DC.seedOf('x') !== DC.seedOf('y'));
  // alone: no drift however long; the hint finishes it in at most n x steps turns
  let t = 0, turns = 0; A.pull(A.hint().i, t, 'a', 1); turns++;
  t += 300; ok('orrery alone: no drift after 5 minutes', A.tick(t, 1) === 0 && A.misses === 0);
  while (!A.open && turns < 40) { const h = A.hint(); A.pull(h.i, t, 'a', 1); turns++; t += 2; }
  ok('orrery alone: the hint aligns it', A.open && turns <= mech.n * mech.steps, turns);
  // a party: it drifts every driftS s, deterministically; still always finishes when they keep turning
  const P1 = new DC.Orrery(mech, spots, 77), P2 = new DC.Orrery(mech, spots, 77);
  P1.pull(0, 10, 'a', 3); P2.pull(0, 10, 'b', 3);
  P1.tick(10 + mech.driftS * 3 + .1, 3); P2.tick(10 + mech.driftS * 3 + .1, 3);
  ok('orrery with a party: the stars drift (rings slip back)', P1.misses >= 1, P1.misses);
  ok('orrery with a party: every page drifts the same way (the shared clock)', JSON.stringify([0, 1, 2].map((i) => P1.pos(i))) === JSON.stringify([0, 1, 2].map((i) => P2.pos(i))));
  let tt = 40; let k = 0; while (!P1.open && k < 200) { const h = P1.hint(); P1.pull(h.i, tt, 'a', 3); tt += 1.2; k++; }
  ok('orrery with a party turning about one notch a second: aligned (no soft lock)', P1.open, k);
  const O = new DC.Orrery(mech, spots, 5); ok('orrery: the console contract (never "held", pulled stays empty, open once)', O.pulled.every((x) => x === null) && O.pull(9, 0) === 'bad');
}
// ---------------------------------------------------------------- the shapes
{
  const S = { x: 0, z: 0, r1: 8, r2: 17 };
  ok('annulus: in the ring, not inside it, not past it', DC.inAnnulus(S, 12, 0) && !DC.inAnnulus(S, 5, 0) && !DC.inAnnulus(S, 0, 19));
  const Fd = { x: 0, z: 0, r: 23, a: 0 };
  ok('flood: the side the line faces is water (1 m margin on the dry side), the other dry', DC.inFlood(Fd, 0, 10) && !DC.inFlood(Fd, 0, -10) && !DC.inFlood(Fd, 0, .5) && !DC.inFlood(Fd, 0, 30));
  ok('gaze: facing the lantern caught, back to it safe', DC.facesIt(0, 0, -10, 0, 0) && !DC.facesIt(Math.PI, 0, -10, 0, 0));
  const L = DC.waveLanes(0, 0, 20, 0, 4, 6), BS = await import('../js/online/dungeons/boss.js');
  const inAny = (x, z) => L.some((l) => BS.inShape(l, x, z, 0));
  ok('wave: two lanes, the gap left open where it says, everywhere else covered', L.length === 2 && !inAny(4, 0) && !inAny(5.9, 3) && inAny(-10, 0) && inAny(12, 5), L.map((l) => ({ x: +l.x.toFixed(1), w: +l.w.toFixed(1) })));
  const A = { x: 0, z: 0, r: 25 };
  ok('plates: the inner island is never a plate; each plate\'s middle is that plate (turned too)', DC.plateAt(A, 0, 3) === -1 && [0, .4].every((off) => [...Array(DC.PLATES.n).keys()].every((i) => { const p = DC.plateMid(A, i, off); return DC.plateAt(A, p.x, p.z, off) === i; })));
  ok('beam: turns from a0 through the sweep over its time, held at the ends', DC.beamAngle(1, 2, 0, 3) === 1 && DC.beamAngle(1, 2, 3, 3) === 3 && DC.beamAngle(1, 2, 9, 3) === 3 && Math.abs(DC.beamAngle(1, 2, 1.5, 3) - 2) < 1e-9);
}

// ---------------------------------------------------------------- calibration (Roy 05.11: a party of up to 6)
for (const d of BOTH) {
  const C = CAL.calibrate(d);
  ok(`${d.id}: calibration re-run gives the table's HP and mini-boss HP`, Math.abs(C.hp - d.hp) <= 100 && Math.abs(C.miniHp - d.miniHp) <= 100, { tool: [C.hp, C.miniHp], table: [d.hp, d.miniHp] });
  ok(`${d.id}: reference party of 6 (rules.js REF_PARTY), the floor's ceiling at 15 min`, D.REF_PARTY === 6 && d.weakCapS === 900);
  ok(`${d.id}: a strong full party (6 at the top) in about 7 min or less, a weak full party (6 at the floor) in at most 15`, C.t6 <= 425 && C.t6 >= 240 && C.t6low <= 905, { strong: +(C.t6 / 60).toFixed(2), weak: +(C.t6low / 60).toFixed(2) });
  ok(`${d.id}: solo at the top is very hard (over 30 min)`, C.t1 > 1800, +(C.t1 / 60).toFixed(1));
  console.log(`      report ${d.id}: 6@${d.lv.max} ${(C.t6 / 60).toFixed(2)} min, 6@${C.mid} ${(C.t6mid / 60).toFixed(2)} min, 6@${d.lv.min} ${(C.t6low / 60).toFixed(2)} min, 4@${d.lv.max} ${(C.t4 / 60).toFixed(2)} min, 1@${d.lv.max} ${(C.t1 / 60).toFixed(1)} min; HP ${d.hp}`);
}
{
  // spec 7: a solo level-150 player must not beat dungeon 4's boss easily
  const C = CAL.calibrate(H); ok('helike: a solo level-150 player needs over 40 min of perfect play (and its enrage turns soft after 10)', C.t1 > 2400 && D.BOSSES.keteios.soft.from <= 600, +(C.t1 / 60).toFixed(1));
}

// ---------------------------------------------------------------- reward and loot (Roy 05.11's roller shape)
const exists = (id) => !!W.ITEMS[id] || CR.MATERIAL_IDS.includes(id);
for (const d of BOTH) {
  const L = d.loot, Rw = d.reward;
  ok(`${d.id}: loot in the roller's shape (etc, potions: [id, chance, min, max]; gear: lvl [min, max], chance, rarity)`, Array.isArray(L.etc) && Array.isArray(L.potions)
    && [...L.etc, ...L.potions].every((r) => r.length === 4 && typeof r[0] === 'string' && r[1] > 0 && r[1] <= 1 && Number.isInteger(r[2]) && Number.isInteger(r[3]) && r[2] >= 1 && r[3] >= r[2])
    && Array.isArray(L.gear.lvl) && L.gear.lvl.length === 2 && L.gear.chance > 0 && L.gear.chance <= 1 && ['common', 'rare', 'epic', 'legendary'].every((k) => L.gear.rarity[k] >= 0));
  ok(`${d.id}: every loot item exists (the game's items or the craft's materials)`, [...L.etc, ...L.potions].every((r) => exists(r[0])) && exists(Rw.potion), [...L.etc, ...L.potions].map((r) => r[0]).filter((x) => !exists(x)));
  ok(`${d.id}: everyone who clears gets something (sure rows)`, L.etc.some((r) => r[1] === 1) && L.potions.some((r) => r[1] === 1));
  const rr = L.gear.rarity, sum = rr.common + rr.rare + rr.epic + rr.legendary;
  ok(`${d.id}: gear of its band (within ${d.lv.min + 5}-${d.lv.max + 5}), rarity sums to 1, epic very rare (<5%), legendary extremely rare (< epic / 4)`, L.gear.lvl[0] >= d.lv.min && L.gear.lvl[1] <= d.lv.max + 5 && Math.abs(sum - 1) < 1e-9 && rr.epic < .05 && rr.legendary < rr.epic / 4, { lvl: L.gear.lvl, rr });
  ok(`${d.id}: rare drops stay rare (titan / phoenix cores <= 3%)`, L.etc.filter((r) => /phoenix|titan|selene/.test(r[0])).every((r) => r[1] <= .03));
  ok(`${d.id}: the reward's own potion is the band's draught (tier ${d.n === 4 ? 7 : 8})`, Rw.potion === (d.n === 4 ? 'potion_hp7' : 'potion_hp8') && W.ITEMS[Rw.potion]?.tier === (d.n === 4 ? 7 : 8));
}
ok('the endgame pays more than dungeon 4 (exp, drachma, relics, gear level)', F.reward.exp > H.reward.exp && F.reward.drachma > H.reward.drachma && F.reward.relics > H.reward.relics && F.reward.gearLv > H.reward.gearLv);

// ---------------------------------------------------------------- the stand-in server: a party of six, once each
{
  let t = 1000; const clock = () => t, ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const people = Object.fromEntries(ids.map((id, i) => [id, { id, name: 'P' + id, level: 150 + i * 5, online: true }]));
  let me = 'a', party = { id: 'P6', leader: 'a', members: ids };
  const fixed = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const dev = S.devDungeonServer({ now: clock, who: { me: () => me, char: (id) => people[id], party: () => party }, rnd: fixed });
  const as = (who, name, a = {}) => { me = who; return dev.call(name, { p_char: who, ...a }); };
  const o = as('a', 'dungeon_open', { p_dungeon: 'starfall', p_near: ids.slice(1) });
  ok('stand-in: a party of six opens the Abyss (levels 150-175)', o.ok && o.members.length === 6 && o.boss_hp === F.hp, o.code);
  for (const id of ids) as(id, 'dungeon_enter', { p_inst: o.instance });
  for (let s = 1; s <= 5; s++) as('a', 'dungeon_beat', { p_inst: o.instance, p_stage: s });
  as('a', 'dungeon_boss', { p_inst: o.instance, p_what: 'start' });
  const rate = R.refDpsOf(F) * 1.5; let dn = null;
  for (let i = 0; i < 5000 && !dn; i++) { t += R.DG.hitS; for (const id of ids) { if (i % 6 === 0) as(id, 'dungeon_beat', { p_inst: o.instance }); const v = as(id, 'dungeon_hit', { p_inst: o.instance, p_dmg: Math.min(1e8, Math.round(rate * R.DG.hitS)) }); if (v.state === 'done') { dn = v; break; } } }
  ok('stand-in: the six kill it', !!dn);
  const rolls = ids.map((id) => as(id, 'dungeon_claim', { p_inst: o.instance }));
  const LT = F.loot, rows = [...LT.etc, ...LT.potions], fits = (x) => x.items.length >= 1 && x.items.every(([it, n]) => rows.some((w) => w[0] === it && n >= w[2] && n <= w[3]))
    && (x.gear === null || (x.gear.lv >= LT.gear.lvl[0] && x.gear.lv <= LT.gear.lvl[1]));
  ok('stand-in: each of the six a roll of their own from the Abyss\'s loot table (items of it in range, gear none or of levels 160-200)', rolls.every((r) => r.fresh && r.reward.exp === F.reward.exp && fits(r.reward))
    && new Set(rolls.map((r) => JSON.stringify(r.reward))).size === 6, rolls.map((r) => r.reward));
  ok('stand-in: a second claim is the same roll (once per player)', ids.every((id, i) => { const r = as(id, 'dungeon_claim', { p_inst: o.instance }); return !r.fresh && JSON.stringify(r.reward) === JSON.stringify(rolls[i].reward); }) && dev.rewards.size === 6);
  party = null;
  const lo = { id: 'z', name: 'Low', level: 149, online: true }; people.z = lo;
  ok('stand-in: level 149 cannot enter the Abyss alone', as('z', 'dungeon_open', { p_dungeon: 'starfall' }).code === 'MEMBER_LOW');
  ok('stand-in: level 149 may enter the Reliquary', as('z', 'dungeon_open', { p_dungeon: 'helike' }).ok);
}

// ---------------------------------------------------------------- the realm's layout (the same contract as dungeon 1)
for (const d of BOTH) {
  const LY = RL.layoutOf(d);
  ok(`${d.id}: every room laid out on the spine, each one's middle on the floor`, LY.rooms.length === d.route.length && LY.rooms.every((r) => RL.onFloor(LY, r.cx, r.cz, .5)));
  const A = LY.rooms[5];
  ok(`${d.id}: the arena round, ${d.route[5].r} m`, A.shape === 'c' && A.r === d.route[5].r);
  ok(`${d.id}: the arena is wider than the plates' inner island and its ring`, A.r > DC.PLATES.inner + 8);
}

// ---------------------------------------------------------------- the bodies: built, posed in every act, nothing NaN
{
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) }; // (after the imports: weapons.js reads document at load)
  const K = await import('../js/online/dungeons/keteios.js'), O = await import('../js/online/dungeons/ouranos.js');
  for (const [name, make, anim, acts] of [['keteios', K.makeKeteios, K.animateKeteios, ['idle', 'thrust', 'sweep', 'quake', 'gaze', 'wave', 'pull', 'grasp', 'roar', 'trans', 'stag']],
    ['ouranos', O.makeOuranos, O.animateOuranos, ['idle', 'hand', 'meteor', 'beam', 'well', 'shatter', 'roar', 'trans', 'stag']]]) {
    let r = null, err = null, nan = false, meshes = 0;
    try {
      r = make(); r.root.traverse((o) => { if (o.isMesh || o.isLineSegments || o.isPoints) meshes++; });
      const A = { act: 'idle', k: 0, hit: 0, emerge: 0, ph: 0, wk: 0, wo: 0, vu: 0, ar: 0, h0x: -5, h0z: 2, h0s: 0, h1x: 5, h1z: 2, h1s: 3 };
      for (let e = 0; e <= 1; e += .25) { A.emerge = e; anim(r, .05, A); }
      for (const ph of [0, 1, 2, 3]) for (const act of acts) for (const k of [0, .5, 1]) { Object.assign(A, { act, k, hit: k, ph, wk: ph, wo: 15 - ph, vu: ph ? 1.5 : 0 }); anim(r, .05, A); }
      A.dying = .5; anim(r, .05, A); A.dying = 1; anim(r, .05, A);
      r.root.traverse((o) => { for (const v of [o.position, o.rotation, o.scale]) if (![v.x, v.y, v.z].every(Number.isFinite)) nan = true; });
    } catch (e) { err = String(e.stack || e).slice(0, 300); }
    ok(`${name}: its body builds and plays every act (spawn, phases, stagger, death) without a throw or a NaN`, !!r && !err && !nan, err || { meshes });
    ok(`${name}: a modest body (under 260 meshes: the perf notes)`, meshes > 20 && meshes < 260, meshes);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
