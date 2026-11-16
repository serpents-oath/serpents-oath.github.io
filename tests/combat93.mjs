// combat93 (Roy 11.11: "Do exactly what is written in the MD", the combat spec 7.1 / 15): the swept melee contact in the REAL
// engine (headless Chromium, the campaign, her own Player stepped by hand so nothing else runs between frames).
//   PORT=9800 node tests/combat93.mjs            (serves this folder on PORT)
// Checks (spec 15's table, where the engine can show it):
//   whiff        a foe out of reach / behind her / behind a wall: 0 HP lost, no flinch, a whiff counted
//   hit          a foe ahead: exactly ONE damage call per defined damage event (sword 1, the pair's cross 2, its finisher 1)
//   timing       the contact moment follows where the foe stands: the side the blade comes from is struck earlier in the move;
//                the sword's 1st and 2nd moves sweep opposite ways (R->L, L->R)
//   moved        a foe that steps into reach after the wind-up began is struck; one that steps out before the window is not
//   thrust       the polearm's thrust misses a foe well off its line that the old cone would have caught
//   fps          30 / 60 / 144 steps a second: the same move start times and the same damage count over a held combo
//   hitstop      the move's length is the same whether it lands or whiffs (the pose stop is visual only), and her pose does hold
//   reactions    spec 8.2's family push x the body's mass, a boss that flinches but never moves, the anti-stunlock
//   grips        level 70 (spec 9): a second one-handed sword in the off hand (refused at 69), two copies for the same id, the pair's
//                moves with a damage event per hand, 2H + shield; the pairs retired (an old save / a gift -> two halves, none rolled)
//   online       the rogue's dual daggers at 70, a sword refused beside a dagger, the eight dagger archetypes (item, geo, model), no
//                paired blades sold, the tier gift = two daggers
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9800);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const BENCH = `window.__C = (() => {
  const g = __g, p = g.player;
  let DT = 1 / 60; const home = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
  const step = (ctl = {}) => { g.time = (g.time || 0) + DT; p.update(DT, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false, ...ctl }); for (let j = g.updaters.length - 1; j >= 0; j--) if (g.updaters[j].fn(DT) === false) g.updaters.splice(j, 1); for (const e of g.enemies) if (e.visHold > 0) e.visHold -= DT; };
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const foe = (fx, fz) => { // a still foe at (fx, fz) relative to her, facing +z
    const e = g.spawnEnemy('hound', p.pos.x + fx, p.pos.z + fz, { spawnFx: false, level: 1 }); e.update = () => {}; e.pos.y = p.pos.y;
    e.maxHp = e.hp = 1e7; e.calls = []; const D = e.damage.bind(e); e.damage = (a, f, o) => { e.calls.push(+p.atk.toFixed(3)); return D(a, f, o); }; return e; };
  const wear = (id) => { const H = g.hero; if (!H.weapons.includes(id)) H.weapons.push(id); H.gear.shield = null; p.equip(id); return H.W.style; };
  const reset = () => { clear(); p.pos.set(home.x, home.y, home.z); p.cancelAttack(); p.atkCd = 0; p.comboWin = 0; p.atkBuf = 0; p.atkQ = 0; p.facing = 0; p.knock?.set(0, 0, 0); p.visHold = 0; for (let i = 0; i < 5; i++) step(); p.facing = 0; };
  // one move (combo step i) with no aim: returns the frames it took and each foe's damage-call times
  const one = (foes, o = {}) => {
    reset(); const F = foes.map(([x, z]) => foe(x, z)); p.facing = 0;
    for (let k = 0; k < (o.combo || 0); k++) { p.combo = k; }
    const w0 = g.combatStats.whiffs; let n = 0, starts = [];
    step({ attack: true }); p.facing = 0;
    let held = 0;
    for (let i = 0; i < 400 && (p.atk >= 0 || p.atkCd > 0 || (o.hold && i < o.hold)); i++) {
      if (o.during) o.during(i, F);
      const a0 = p.atk; step({ attack: !!o.hold && i < o.hold && p.atk < 0 }); if (p.atk >= 0 && (a0 < 0 || p.atk < a0)) starts.push(+(i * DT).toFixed(4)); if (p.visHold > 0) held++; n++;
      if (!o.hold) { if (p.atk < 0) break; }
      p.facing = 0;
    }
    const r = { frames: n, calls: F.map((e) => e.calls), whiffs: g.combatStats.whiffs - w0, flinch: F.map((e) => e.flinch || 0), held, starts, style: g.hero.W.style };
    clear(); return r;
  };
  // n blows in a row (v1.121126 loop blows: one blow per move, a short gap between moves): attack pressed while she is
  // between moves, until the n-th move has begun and ended; returns each foe's damage-call times (p.atk) and the move starts
  const blows = (foes, n) => {
    reset(); const F = foes.map(([x, z]) => foe(x, z)); p.facing = 0; const starts = []; let a0 = -1;
    for (let i = 0; i < 600; i++) {
      step({ attack: starts.length < n && p.atk < 0 }); p.facing = 0;
      if (p.atk >= 0 && (a0 < 0 || p.atk < a0)) starts.push(+(i * DT).toFixed(4)); a0 = p.atk;
      if (starts.length >= n && p.atk < 0) break;
    }
    const r = { calls: F.map((e) => e.calls), starts, style: g.hero.W.style }; clear(); return r;
  };
  return { step, one, blows, wear, reset, foe, setDT: (d) => { DT = d; }, g };
})();`;
const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, q: '&god=1', label: 'c93' });
await quiet(page); await page.evaluate(BENCH);
const R = (fn, a) => page.evaluate(fn, a);
// --- the sword
await R(() => __C.wear('village_blade'));
let r = await R(() => __C.one([[0, 4.2]]));
ok('whiff: out of reach: no damage, no flinch, a whiff counted', r.calls[0].length === 0 && r.whiffs === 1 && r.flinch[0] === 0, r);
r = await R(() => __C.one([[0, -0.9]]));
ok('whiff: a foe pressed BEHIND her is not struck (the old cone took anything within 1 m)', r.calls[0].length === 0, r);
r = await R(() => __C.one([[0, 1.8]]));
ok('hit: a foe ahead takes exactly one damage call for the move\'s one event', r.calls[0].length === 1, r);
const dur = r.frames;
r = await R(() => __C.one([[0, 1.8]]));
const hitHeld = r.held;
r = await R(() => __C.one([[0, 4.2]]));
ok('visual hit-stop: the move lasts the same whether it lands or whiffs (the simulation never slows)', Math.abs(r.frames - dur) <= 1, { hit: dur, whiff: r.frames });
ok('visual hit-stop: her pose held on contact (frames of hold > 0) and not on a whiff', hitHeld > 0 && r.held === 0, { hitHeld, whiffHeld: r.held });
// the sweep: foes either side, struck at different moments; the second move sweeps the other way
const side = await R(() => { const a = __C.one([[-1.3, 1.3], [1.3, 1.3]]); __C.g.player.comboWin = 0; return a; });
ok('timing: both side foes struck once, at different moments (the blade reaches one side first)', side.calls.every((c) => c.length === 1) && side.calls[0][0] !== side.calls[1][0], side.calls);
// (v1.121126 loop blows: each move is one blow with a gap between moves, so the 2nd blow is a new move pressed after the gap)
const two = await R(() => __C.blows([[-1.3, 1.3], [1.3, 1.3]], 2).calls);
const firstL = two[0][0] < two[1][0], secondL = two[0][1] < two[1][1];
ok('alternation: the 2nd move sweeps the opposite way (the other side is struck first)', two[0].length >= 2 && two[1].length >= 2 && firstL !== secondL, two);
// a wall between her and the foe
r = await R(() => { const g = __C.g, p = g.player; __C.reset(); const c = g.world.collide.add({ type: 'box', x: p.pos.x, z: p.pos.z + 1.0, hw: 2, hd: .1, rot: 0 }); const b0 = g.combatStats.blocked; const res = __C.one([[0, 1.9]]); g.world.collide.remove(c); res.blocked = g.combatStats.blocked - b0; return res; });
ok('wall: a foe behind a wall in reach is not struck (sight line on the world collision)', r.calls[0].length === 0 && r.blocked >= 1, r);
// the foe moves: into reach after the wind-up began / out before the window
r = await R(() => __C.one([[0, 4.5]], { during: (i, F) => { if (i === 2) F[0].pos.z = __C.g.player.pos.z + 1.7; } }));
ok('moved in: a foe that steps into reach during the wind-up is struck', r.calls[0].length === 1, r);
r = await R(() => __C.one([[0, 1.7]], { during: (i, F) => { if (i === 2) F[0].pos.z = __C.g.player.pos.z + 5; } }));
ok('moved out: a foe that leaves reach before the window is not struck', r.calls[0].length === 0, r);
// --- the polearm's thrust (straight)
await R(() => __C.wear('village_spear'));
r = await R(() => __C.one([[1.9, 3.0]]));
ok('thrust: the polearm\'s first move misses a foe 1.9 m off its line (the old .55-rad cone took it)', r.style === 'polearm' && r.calls[0].length === 0, r);
r = await R(() => __C.one([[0.2, 3.2]]));
ok('thrust: a foe on its line at 3.2 m is struck once', r.calls[0].length === 1, r);
// --- the pair: the cross has two events (right blade, left blade), the finisher one (both blades: one combined event)
const pair = await R(() => { const { WEAPONS } = __C.g; return null; });
const dualId = await R(async () => { const { WEAPONS } = await import('/js/weapons.js'); return Object.keys(WEAPONS).find((k) => WEAPONS[k].style === 'dual'); });
if (dualId) {
  await R((id) => __C.wear(id), dualId);
  // (v1.121126 loop blows: the blades take turns, one blow per move: the cross is two moves, right blade then left)
  r = await R(() => { const g = __C.g, hands = [], ph = g.playerHit; g.playerHit = (pp, c, h, ev) => { if (ev?.list?.length) hands.push(ev.hand); return ph(pp, c, h, ev); };
    const b = __C.blows([[0, 1.6]], 2); g.playerHit = ph; b.hands = hands; return b; });
  ok(`pair (${dualId}): the cross strikes once per blade (2 events, 2 calls)`, r.calls[0].length === 2 && r.hands.join() === 'R,L', r);
  const fin = await R(() => { __C.reset(); const e = __C.foe(0, 1.6), p = __C.g.player; p.combo = 1; p.comboWin = 1; p.facing = 0; __C.step({ attack: true }); for (let i = 0; i < 300 && p.atk >= 0; i++) { p.facing = 0; __C.step(); } return { combo: p.combo, calls: e.calls, n: p.style.steps[2].h.length }; });
  ok('pair: the finisher (both blades down) is ONE combined event: one call, not two', fin.combo === 2 && fin.calls.length === fin.n, fin);
}
// --- reactions (spec 8): the family's push, the boss that never moves but flinches, the anti-stunlock
await R(() => __C.wear('village_blade')); // (a one-handed sword: one damage event per first move)
const react = await R(async () => { const KB = await import('/js/knockback.js'); const p = __C.g.player;
  const run = (boss) => { __C.reset(); const e = __C.foe(0, 1.8); if (boss) e.boss = true; e.state = 'chase'; p.facing = 0; __C.step({ attack: true }); let kn = 0, fl = 0;
    for (let i = 0; i < 80 && p.atk >= 0; i++) { p.facing = 0; __C.step(); kn = Math.max(kn, Math.hypot(e.knock.x, e.knock.z)); fl = Math.max(fl, e.flinch || 0); } return { dist: +(kn / KB.SLIDE_RATE).toFixed(3), fl, body: e.kbConfig().body, calls: e.calls.length }; };
  const small = run(false), boss = run(true);
  // anti-stunlock: hits on one chasing foe in quick succession (stun lengths)
  __C.reset(); const e = __C.foe(0, 1.8); const st = []; for (let i = 0; i < 5; i++) { e.state = 'chase'; e.t = 0; e.damage(5, p.pos, { fam: 'sword1', basic: true }); st.push(e.state === 'stagger' ? +e.t.toFixed(3) : 0); __C.g.time += .1; }
  return { small, boss, st }; });
ok(`reaction: a sword blow pushes a ${react.small.body} foe within spec 8.2's sword range x its mass (.06-.20 m)`, react.small.dist >= .05 && react.small.dist <= .2 + 1e-6 && react.small.fl > 0, react.small);
ok('reaction: a boss is not displaced but still flinches', react.boss.dist === 0 && react.boss.fl > 0 && react.boss.calls === 1, react.boss);
ok('anti-stunlock: repeated stuns get shorter, then stop', react.st[0] > 0 && react.st[1] < react.st[0] && react.st[3] === 0, react.st);
// --- frame rate: a held combo at 30 / 60 / 144
await R(() => __C.wear('village_blade'));
const fps = {};
for (const hz of [30, 60, 144]) {
  fps[hz] = await R((hz) => { __C.setDT(1 / hz); __C.reset(); const e = __C.foe(0, 1.7), p = __C.g.player; const starts = []; let a0 = -1;
    for (let i = 0; i < hz * 4; i++) { p.facing = 0; __C.step({ attack: true }); if (p.atk >= 0 && (a0 < 0 || p.atk < a0)) starts.push(+(i / hz).toFixed(3)); a0 = p.atk; }
    __C.setDT(1 / 60); return { starts, n: e.calls.length }; }, hz);
}
const same = (a, b) => a.n === b.n && a.starts.length === b.starts.length && a.starts.every((t, i) => Math.abs(t - b.starts[i]) <= 1 / 30 + 1e-6);
ok('fps: 30 / 60 / 144 Hz give the same move starts (within a 30 Hz frame) and the same damage count', same(fps[30], fps[60]) && same(fps[144], fps[60]), fps);
// --- the level-70 grips (spec 9, 10.2, 11.1, 23): a second weapon in the off hand, the 2H + shield, the pairs retired
const grips = await R(async () => {
  const C = await import('/js/catalog.js'), { Hero } = await import('/js/rpg.js'); const g = __C.g, H = g.hero, p = g.player, out = {};
  const base = (cat, lv) => C.BASE_IDS.map((b) => C.BASES[b]).find((d) => d.cat === cat && d.kind === 'set' && d.lvl <= lv && d.max >= lv && !d.retired);
  const sw = C.makeId(base('sword1', 60).id, 60, 0), ax = C.makeId(base('axe1', 60).id, 60, 0), gs = C.makeId(base('sword2', 60).id, 60, 0), sh = C.makeId(base('shield', 60).id, 60, 0);
  for (const id of [sw, ax, gs]) H.addWeapon(id); H.addGear(sh);
  H.level = 69; p.equip(sw); out.r69 = [H.equipOff(ax), H.lastRefusal];
  H.level = 70; out.r70 = H.equipOff(ax); p.wearGear();
  out.W = { style: H.W.style, stance: H.W.stance, grip: H.W.grip, offW: H.W.offW, dmg: H.W.dmg, K: C.DUAL_GRIP.dual };
  out.rig = { R: !!p.rig.weaponR, L: !!p.rig.weaponL, anim: p.anim.style };
  H.equipOff(null); for (const k of [sw]) { delete H.spare[k]; } out.copy = [H.equipOff(sw), H.lastRefusal]; H.addWeapon(sw); out.copy2 = H.equipOff(sw); H.equipOff(ax); p.wearGear();
  // one cross with a foe ahead: two damage events (right blade, then left), each its own hand (v1.121126: two blows in a row)
  const hands = []; const ph = g.playerHit; g.playerHit = (pp, c, h, ev) => { if (ev?.list?.length) hands.push(ev.hand + ':' + (+ev.handK.toFixed(3))); return ph(pp, c, h, ev); };
  const cross = __C.blows([[0, 1.6]], 2); g.playerHit = ph; out.cross = { calls: cross.calls[0].length, hands, style: cross.style };
  // a two-hander in hand: the off weapon goes back to the satchel; 2H + shield at 70, not at 69
  p.equip(gs); out.offAfter2H = H.offWeapon();
  H.level = 69; out.sh69 = [!!H.wear(sh, 'shield'), H.lastRefusal]; H.level = 70; out.sh70 = !!H.wear(sh, 'shield'); p.wearGear(); out.mastery = H.W.stance;
  // the pairs: an old save's pair -> two halves (one in each hand at 70); a pair received -> two halves; none sold / rolled
  const pairB = C.BASE_IDS.map((b) => C.BASES[b]).find((d) => d.cat === 'dualSword' && d.kind === 'set'), pair = C.makeId(pairB.id, pairB.lvl, 1);
  const old = new Hero({ level: 70, weapon: pair, weapons: [pair], spare: { [pair]: 1 }, gear: {} }), half = C.halfOf(pair);
  out.split = { half, weapon: old.weapon, off: old.offWeapon(), copies: old.copies(half), pairLeft: old.weapons.includes(pair), cat: C.catOf(half) };
  const young = new Hero({ level: 40, weapon: pair, weapons: [pair], gear: {} }); out.young = { weapon: young.weapon, off: young.offWeapon(), copies: young.copies(half) };
  const n0 = H.copies(half); H.addWeapon(pair); out.recv = { got: H.copies(half) - n0, pair: H.weapons.includes(pair) };
  out.rolled = Array.from({ length: 400 }, (_, i) => C.rollItem(40 + (i % 200), Math.random, { kind: 'weapon' })).filter((id) => C.isPairId(id)).length;
  return out; });
ok('grips: a second sword in the off hand is refused at level 69 (offSwordLevel), taken at 70', grips.r69[0] === null && grips.r69[1] === 'offSwordLevel' && grips.r70 === true, grips);
ok('grips: two real one-handers: the pair\'s moves (dual), DUAL_ONE_HANDED, K > 1 on the main item\'s blow', grips.W.style === 'dual' && grips.W.stance === 'dual' && grips.W.grip === 'DUAL_ONE_HANDED' && grips.W.K > 1, grips.W);
ok('grips: both blades drawn (right and left hand)', grips.rig.R && grips.rig.L && grips.rig.anim === 'dual', grips.rig);
ok('grips: the same sword in both hands needs two copies (offCopy), then works', grips.copy[0] === null && grips.copy[1] === 'offCopy' && grips.copy2 === true, grips);
ok('grips: the cross lands two damage events, right then left (two swept events, each by its own item)', grips.cross.hands.length === 2 && grips.cross.hands[0]?.startsWith('R:1') && grips.cross.hands[1]?.startsWith('L:'), grips.cross);
ok('grips: a two-hander in hand puts the second weapon back in the satchel', grips.offAfter2H === null);
ok('grips: two-handed sword + shield refused at 69 (noShieldTwo), held at 70 (mastery)', grips.sh69[0] === false && grips.sh69[1] === 'noShieldTwo' && grips.sh70 && grips.mastery === 'mastery', grips);
ok('pairs: an old save\'s 2 pair copies -> 4 copies of the set\'s sword, one in each hand at 70; no pair left', grips.split.cat === 'sword1' && grips.split.copies === 4 && grips.split.weapon === grips.split.half && grips.split.off === grips.split.half && !grips.split.pairLeft, grips.split);
ok('pairs: under 70 the half is in hand, the other in the satchel', grips.young.weapon === grips.split.half && grips.young.off === null && grips.young.copies === 2, grips.young);
ok('pairs: a pair received (a gift, a reward) arrives as two halves; none is rolled any more', grips.recv.got === 2 && !grips.recv.pair && grips.rolled === 0, { recv: grips.recv, rolled: grips.rolled });
// --- online (BETA ONLINE dev start): the rogue's dual daggers at 70, the eight dagger archetypes, the paired blades retired
{
  const { page: op, errors: oerr } = await openGame(browser, PORT, { mode: 'online', lvl: 70, label: 'c93 online' });
  const on = await op.evaluate(async () => {
    const C = await import('/js/catalog.js'), W = await import('/js/weapons.js'); const g = __g, J = g.jobs, H = g.hero, p = g.player, out = {};
    if (!J.active) out.adv = (await J.advance('rogue'))?.code || 'ok'; out.job = J.active;
    const ids = ['talon_knuckles', 'raptor_claws', 'twinfang_punch', 'crescent_wrist', 'scorpion_stinger', 'serpent_fang', 'obsidian_talons', 'moon_hook'].map((k) => 'sa_rog_' + k);
    out.items = ids.map((b) => { const d = C.BASES[b]; const id = d && C.makeId(b, d.lvl, d.grade | 0); const w = id && C.resolve(id); let meshes = 0, err = null; try { const m = W.makeWeapon(id); m.right.traverse((o) => { if (o.isMesh) meshes++; }); } catch (e) { err = String(e).slice(0, 120); } return { b, geo: w?.geo, reach: w?.reach, cat: C.catOf(id), meshes, err }; });
    const dg = C.makeId('set_nightthief_dagger', 60, 0); C.resolve(dg); H.addWeapon(dg); H.addWeapon(dg); p.equip(dg);
    H.level = 69; out.d69 = [H.equipOff(dg), H.lastRefusal]; H.level = 70; out.d70 = H.equipOff(dg); p.wearGear();
    out.W = { style: H.W.style, grip: H.W.grip, anim: p.anim.style, L: !!p.rig.weaponL, K: C.DUAL_GRIP.dagger2 };
    const sw = C.makeId('set_sparta_sword1', 70, 0); C.resolve(sw); H.addWeapon(sw); out.rogSword = [H.equipOff(sw), H.lastRefusal];
    out.pairsSold = (g.rogueGear?.stock?.(80) || []).filter((id) => C.isPairId(id)).length;
    out.tierGift = (() => { const n0 = H.weapons.length + Object.values(H.spare).reduce((a, b) => a + b, 0); const got = g.rogueGear?.tierStarter?.(3); const n1 = H.weapons.length + Object.values(H.spare).reduce((a, b) => a + b, 0); return { got, cat: got && C.catOf(got), added: n1 - n0 }; })();
    return out; });
  ok('online: the rogue at 70 holds a second dagger (refused at 69: offDaggerLevel): dagger2 on the pair\'s poses, both hands drawn', on.d69[0] === null && on.d69[1] === 'offDaggerLevel' && on.d70 === true && on.W.style === 'dagger2' && on.W.grip === 'DUAL_DAGGER' && on.W.anim === 'dual' && on.W.L && on.W.K > 1, on);
  ok('online: a rogue cannot hold a sword in the off hand', on.rogSword[0] === null, on.rogSword);
  ok('online: eight dagger archetypes, each a dagger with its geometryArchetype and a model of its own (claws strike shorter)', on.items.length === 8 && on.items.every((x) => x.cat === 'dagger' && x.geo && x.meshes > 3 && !x.err) && on.items[0].reach < 2 && new Set(on.items.map((x) => x.meshes)).size >= 5, on.items);
  ok('online: the paired blades are not sold; the tier gift is two real daggers', on.pairsSold === 0 && on.tierGift.cat === 'dagger' && on.tierGift.added === 2, { sold: on.pairsSold, gift: on.tierGift });
  ok('online: no page errors', oerr.length === 0, oerr.slice(0, 3));
}
const st = await R(() => __C.g.combatStats);
console.log('stats', JSON.stringify(st));
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); srv.close();
tally();
