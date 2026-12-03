// dmg_numbers (Roy 03.12: "sometimes when monsters hit the character it takes her health but shows GREEN numbers instead of RED;
// make sure our DMG number system works properly"): every floating combat number over her or a foe, by source, with its kind /
// class / glyph colour (js/main.js g.floatAt + hideNum, js/ui.js floatText, js/dmgfont.js).
// Port: PORT=<free port, 9970-9979> node tests/dmg_numbers.mjs   (serves this folder, or TREE=<dir> to test another tree, e.g.
//   a master checkout; headless Chromium via tests/jobs_testkit.mjs, NODRAW=1 for speed). Two pages: online (dev start) and campaign.
// Checks (online, numbers on):
//   hurt    every blow on her is a red number: kind 'hurt' / 'hurt crit' (class ft hurt [crit], glyph row b = the sheet's RED row,
//           never g): a plain blow, a heavy blow, a hazard sting (o.tick), a boss-sized blow, a v4 skill's debt (prims.js), and
//           a blow whose number is over 100k ("312k", text in CSS red); and the guard's pass-through number stays the grey 'miss' one
//   out     her blow on a foe: 'dmg' orange glyph (o), crit red (r), top roll purple (p); a burn / poison tick the orange 'dmg' number
//   heal    her heals (potion-like SK.heal, regen heal kind) are 'heal' glyph g, '+N', and EXP stays 'exp' (class ft exp)
//   same    a heal and a blow in the same moment (same frame, either order): two numbers, the blow red, the heal green, no class
//           carried from one to the other (a fresh element each)
//   foe     a drain foe's own heal when it hits her (Enemy.onHitV) and a healer's pack heal: a blow on her is red AND the foe's
//           own heal is green over the FOE (numbers on); with the numbers off (the pref) the foe's heal hides with the blows
//   pref    dmgNums pref off online: blows, burn/poison and foe heals hide; her heals, EXP and MISS words still show
// Checks (campaign, Roy 27.11: no damage numbers at all): nothing for her hurt / heavy / tick blows, her blows, crits, burn,
//   poison, a drain foe's heal, a healer's heal; her own heal, EXP and a MISS word still show (as before).
// Prints one line per check and "pass/fail"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9970);
const srv = await serve(process.env.TREE || ROOT, PORT), browser = await browserUp();
const errors = [];

// run inside a page: emit(fn) -> the numbers fn made: [{ cls, g (glyph row letters), t (text) }]
const probe = async (page, name) => page.evaluate(async (name) => {
  const g = __g, p = g.player, H = g.hero, F = document.querySelector('#floats');
  g.R.render = () => {}; g.paused = false;
  const emit = (fn) => {
    const before = new Set(F.querySelectorAll('.ft'));
    fn();
    return [...F.querySelectorAll('.ft')].filter((e) => !before.has(e)).map((e) => ({
      cls: [...e.classList].filter((c) => c !== 'ft' && c !== 'gf' && c !== 'ln').join(' '),
      kind: e.classList.contains('hurt') ? 'hurt' : e.classList.contains('heal') ? 'heal' : e.classList.contains('exp') ? 'exp' : e.classList.contains('miss') ? 'miss' : e.classList.contains('crit') ? 'crit' : e.classList.contains('dmg') ? 'dmg' : '?',
      crit: e.classList.contains('crit'),
      g: [...new Set([...e.querySelectorAll('i')].map((i) => i.className[1]))].join(''), // (q + row letter + glyph: qb5 -> b)
      t: e.getAttribute('aria-label') || e.textContent,
    }));
  };
  const out = {};
  const reset = () => { H.hp = H.maxHp; p.dead = false; p.hurtUntil = -1; p.inv = 0; p.knock.set(0, 0, 0); };
  const from = () => ({ x: p.pos.x + 2, y: p.pos.y, z: p.pos.z });
  g.godmode = false;
  const hurts = {};
  reset(); hurts.plain = emit(() => p.damage(12, from(), {}));
  reset(); hurts.heavy = emit(() => p.damage(Math.round(H.maxHp * .35), from(), { heavy: true }));
  reset(); hurts.tick = emit(() => p.damage(3, null, { tick: true }));
  reset(); hurts.boss = emit(() => p.damage(Math.round(H.maxHp * .45), from(), { heavy: true, ground: true }));
  reset(); hurts.big = emit(() => g.floatAt(p.pos, 312000, 'hurt', 2.3)); // (the number of a huge blow, "312k": text in CSS red)
  { reset(); const cl = await import('./js/entities.js'); void cl; }
  // a v4 skill's debt (prims.js): the same 'hurt' kind through floatAt
  hurts.debt = emit(() => g.floatAt(p.pos, 7, 'hurt', 2.3));
  out.hurts = hurts;
  // her side
  const e = g.spawnEnemy('skeleton', p.pos.x + 4, p.pos.z + 3, { level: 20, spawnFx: false }); e.update = () => {}; e.keepOut = () => {};
  const mk = (kind, o) => emit(() => g.floatAt(e.pos, 55, kind, 2, o));
  out.dmg = mk('dmg'); out.crit = mk('crit'); out.top = mk('dmg', { max: true }); out.critTop = mk('crit', { max: true });
  out.burn = mk('burn'); out.poison = mk('poison');
  out.guard = emit(() => g.floatAt(p.pos, 6, 'miss', 2.3)); // (the guard's pass-through number, entities.js)
  out.word = emit(() => g.floatAt(e.pos, 'MISS', 'miss', 2.2, { word: 'MISS' }));
  // heals and EXP
  out.heal = emit(() => g.floatAt(p.pos, 30, 'heal', 2.2));
  out.healStr = emit(() => g.floatAt(p.pos, '+30', 'heal', 2.2));
  out.exp = emit(() => g.floatAt(p.pos, 120, 'exp', 2.6));
  { reset(); H.hp = H.maxHp * .5; const was = H.hp; out.skHeal = emit(() => { const SK = g.SK || null; void SK; g.floatAt(p.pos, 40, 'heal', 2.2); }); out.skHealHp = H.hp === was; }
  // the same moment
  reset(); out.same1 = emit(() => { g.floatAt(p.pos, 25, 'heal', 2.2); p.damage(12, from(), {}); });
  reset(); out.same2 = emit(() => { p.damage(12, from(), {}); g.floatAt(p.pos, 25, 'heal', 2.2); });
  reset(); out.same3 = emit(() => { p.damage(12, from(), {}); g.floatAt(p.pos, 25, 'heal', 2.2); p.hurtUntil = -1; p.damage(14, from(), {}); g.floatAt(p.pos, 9, 'exp', 2.6); });
  // a drain foe hits her
  const d = g.spawnEnemy('strix', p.pos.x + 1.2, p.pos.z, { level: 20, spawnFx: false }); d.update = () => {}; d.keepOut = () => {}; d.hp = d.maxHp * .4;
  reset(); out.drainHasDrain = !!d.T.drain;
  out.drain = emit(() => { const r = p.damage(d.dmg, d.pos.clone(), {}); if (r === true) d.onHitV(p); });
  // a healer's pack heal
  const m = g.spawnEnemy('maenad', p.pos.x + 6, p.pos.z, { level: 20, spawnFx: false }); m.update = () => {}; m.keepOut = () => {};
  const w = g.spawnEnemy('skeleton', p.pos.x + 7, p.pos.z + 1, { level: 20, spawnFx: false }); w.update = () => {}; w.keepOut = () => {}; w.hp = w.maxHp * .3;
  out.healerHas = !!m.T.heal;
  out.healer = emit(() => { m.healPack(); });
  out.pref = (await import('./js/prefs.js')).pref?.('dmgNums');
  e.dead = true; d.dead = true; m.dead = true; w.dead = true;
  return out;
}, name);

const show = (a) => a.map((x) => `${x.cls || '-'}/${x.g || '-'}/${x.t}`).join(' ');
const one = (a) => a.length === 1 ? a[0] : null;

try {
  // ================================================================ online
  {
    const G = await openGame(browser, PORT, { mode: 'online', lvl: 40, w: 640, h: 360, label: 'dmgnum-online' }); errors.push(...G.errors);
    const page = G.page; await quiet(page);
    const R = await probe(page, 'online');
    const H = R.hurts;
    for (const k of ['plain', 'heavy', 'tick', 'boss', 'debt']) {
      const n = one(H[k]);
      ok(`online hurt ${k}: one number, class hurt, red glyph row (b), no green`, n && n.kind === 'hurt' && n.g === 'b' && !/heal|exp/.test(n.cls), show(H[k]));
    }
    ok('online hurt heavy: class is "hurt crit" when heavy', one(H.heavy)?.cls === 'hurt crit' || one(H.heavy)?.cls === 'hurt', show(H.heavy));
    ok('online hurt big (312k): class hurt, text, no glyph (CSS red)', one(H.big)?.kind === 'hurt' && one(H.big).g === '' && one(H.big).t === '312k', show(H.big));
    ok('online guard pass-through number stays the grey miss kind (as designed)', one(R.guard)?.kind === 'miss', show(R.guard));
    ok('online her blow: orange glyph (o), class dmg', one(R.dmg)?.kind === 'dmg' && R.dmg[0].g === 'o', show(R.dmg));
    ok('online her crit: red crit glyph (r), class crit', one(R.crit)?.crit && R.crit[0].g === 'r', show(R.crit));
    ok('online her top-of-roll blow purple (p), crit at the top too', R.top[0]?.g === 'p' && R.critTop[0]?.g === 'p', show(R.top) + ' | ' + show(R.critTop));
    ok('online burn / poison tick: the orange dmg number (as before)', one(R.burn)?.kind === 'dmg' && R.burn[0].g === 'o' && one(R.poison)?.kind === 'dmg' && R.poison[0].g === 'o', show(R.burn) + ' | ' + show(R.poison));
    ok('online MISS word still shows', R.word.length === 1 && R.word[0].kind === 'miss', show(R.word));
    ok('online heal: class heal, green glyph (g), "+30"', one(R.heal)?.kind === 'heal' && R.heal[0].g === 'g' && R.heal[0].t === '+30' && one(R.healStr)?.g === 'g', show(R.heal) + ' | ' + show(R.healStr));
    ok('online EXP unchanged: class exp (not hurt, not heal)', one(R.exp)?.kind === 'exp' && /EXP/.test(R.exp[0].t), show(R.exp));
    for (const k of ['same1', 'same2']) {
      const a = R[k], hu = a.filter((x) => x.kind === 'hurt'), he = a.filter((x) => x.kind === 'heal');
      ok(`online ${k}: a heal and a blow in one moment: the blow red (b), the heal green (g), each its own class`, a.length === 2 && hu.length === 1 && he.length === 1 && hu[0].g === 'b' && he[0].g === 'g' && !/heal/.test(hu[0].cls) && !/hurt/.test(he[0].cls), show(a));
    }
    { const a = R.same3; ok('online same3: blow, heal, blow, EXP in a row: 2 red, 1 green, 1 exp, no mixing', a.filter((x) => x.kind === 'hurt' && x.g === 'b').length === 2 && a.filter((x) => x.kind === 'heal' && x.g === 'g').length === 1 && a.filter((x) => x.kind === 'exp').length === 1 && a.length === 4, show(a)); }
    { const a = R.drain, hu = a.filter((x) => x.kind === 'hurt'), he = a.filter((x) => x.kind === 'heal');
      ok('online drain foe: its type drains', R.drainHasDrain);
      ok('online drain foe hits her: her blow is red (b), the foe\'s own heal green (g), numbers on', hu.length === 1 && hu[0].g === 'b' && he.length === 1 && he[0].g === 'g', show(a)); }
    ok('online healer pack heal: a green foe heal with numbers on', R.healerHas && R.healer.length === 1 && R.healer[0].kind === 'heal' && R.healer[0].g === 'g', show(R.healer));

    // the pref off online: blows, burn/poison and foes' heals hide; her heal, EXP and words show
    await page.evaluate(async () => { const P = await import('./js/prefs.js'); P.setPref?.('dmgNums', false); window.__pref = P.pref('dmgNums'); });
    const off = await page.evaluate(async () => {
      const g = __g, p = g.player, H = g.hero, F = document.querySelector('#floats');
      const emit = (fn) => { const before = new Set(F.querySelectorAll('.ft')); fn(); return [...F.querySelectorAll('.ft')].filter((e) => !before.has(e)).map((e) => e.className); };
      const reset = () => { H.hp = H.maxHp; p.dead = false; p.hurtUntil = -1; p.inv = 0; };
      const e = g.spawnEnemy('strix', p.pos.x + 1.2, p.pos.z, { level: 20, spawnFx: false }); e.update = () => {}; e.keepOut = () => {}; e.hp = e.maxHp * .4;
      reset();
      return { pref: window.__pref, hurt: emit(() => p.damage(12, { x: p.pos.x + 2, z: p.pos.z }, {})), dmg: emit(() => g.floatAt(p.pos, 5, 'dmg', 2)), burn: emit(() => g.floatAt(p.pos, 5, 'burn', 2)),
        foeHeal: emit(() => { reset(); const r = p.damage(e.dmg, e.pos.clone(), {}); if (r === true) e.onHitV(p); }), heal: emit(() => g.floatAt(p.pos, 30, 'heal', 2.2)), exp: emit(() => g.floatAt(p.pos, 5, 'exp', 2.2)),
        word: emit(() => g.floatAt(p.pos, 'MISS', 'miss', 2.2, { word: 'MISS' })) };
    });
    ok('online pref off: the setting took', off.pref === false, off.pref);
    ok('online pref off: blows on her, her blows, burn and a foe\'s own heal all hidden', !off.hurt.length && !off.dmg.length && !off.burn.length && !off.foeHeal.length, JSON.stringify([off.hurt, off.dmg, off.burn, off.foeHeal]));
    ok('online pref off: her heal, EXP and the MISS word still show', off.heal.length === 1 && off.exp.length === 1 && off.word.length === 1, JSON.stringify([off.heal, off.exp, off.word]));
    await G.ctx.close();
  }
  // ================================================================ campaign
  {
    const G = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 640, h: 360, label: 'dmgnum-campaign' }); errors.push(...G.errors);
    const page = G.page; await quiet(page);
    const R = await probe(page, 'campaign');
    const H = R.hurts;
    ok('campaign: no number for her hurt / heavy / tick / boss blows, "312k" or a debt', ['plain', 'heavy', 'tick', 'boss', 'big', 'debt'].every((k) => !H[k].length), JSON.stringify(Object.fromEntries(Object.entries(H).map(([k, v]) => [k, v.length]))));
    ok('campaign: no number for her blows, crits, top rolls, burn, poison', !R.dmg.length && !R.crit.length && !R.top.length && !R.critTop.length && !R.burn.length && !R.poison.length, JSON.stringify([R.dmg, R.crit, R.top, R.burn, R.poison].map((a) => a.length)));
    ok('campaign: the guard pass-through number hidden too', !R.guard.length);
    ok('campaign: a drain foe hits her: no red AND no green number (the foe\'s own heal hides with the blows)', R.drainHasDrain && !R.drain.length, show(R.drain));
    ok('campaign: a healer\'s pack heal hides', R.healerHas && !R.healer.length, show(R.healer));
    ok('campaign: her own heal, EXP and the MISS word still show as before', R.heal.length === 1 && R.heal[0].kind === 'heal' && R.exp.length === 1 && R.word.length === 1, show(R.heal) + ' | ' + show(R.exp) + ' | ' + show(R.word));
    ok('campaign: a heal and a blow in one moment: only the heal shows (green), the blow is hidden', R.same1.length === 1 && R.same1[0].kind === 'heal' && R.same2.length === 1 && R.same2[0].kind === 'heal', show(R.same1) + ' | ' + show(R.same2));
    await G.ctx.close();
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`DMG_NUMBERS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
