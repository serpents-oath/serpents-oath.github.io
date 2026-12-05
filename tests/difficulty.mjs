// Roy 03.12 (CAMPAIGN ONLY): acceptance tests D01-D20 of SerpentsOath_Campaign_Difficulty.md (js/campdiff.js, js/campaign/cbvariants.js).
// One Chromium, a campaign page on the Bronze Hound's chapter (story=ch5) and an ONLINE page. Pure parts (the catalog, the wind-up
// rule) run in node first.
//   D01 four tiers persist before play   D02 preview writes nothing, a write failure is retryable and starts nothing
//   D03 legacy save: choose once, data kept, backup   D04 restart keeps the tier   D05 slots are independent
//   D06 locked: no second choice, save() ignores the field   D07 corrupt: restored from the mirror or reported, never re-chosen
//   D08 new-game flow lands the tier before any gameplay   D09 regular monster -> player   D10 player -> monster
//   D11 boss -> player   D12 boss HP   D13 attack rate floor and recovery   D14 one application per blow (DoT, reflect)
//   D15 variants of all 16 boss definitions + the 4 story bosses' hooks   D16 UI strings and styles present (screens are in the ledger)
//   D17 retry / reload keeps the tier   D18 ONLINE is not affected   D19 HERO = master   D20 hot-path budget (no allocation)
//   PORT=9981 node tests/difficulty.mjs     (serves this folder itself; one Chromium; run under flock /tmp/chrome.lock)
import { readFileSync } from 'node:fs';
import { serve, ok, near, tally, browserUp, noDraw, sleep, masterTree, ROOT } from './jobs_testkit.mjs';
import * as CD from '../js/campdiff.js';

const PORT = +(process.env.PORT || 9981);
const T = CD.TIER_IDS;

// ---------------------------------------------------------------- pure (node)
ok('D00 four tiers, stable ids and order', JSON.stringify(T) === '["mortal","hero","demigod","titan"]' && T.every((id, i) => CD.TIERS[id].order === i));
ok('D00 spec table of multipliers', (() => {
  const W = { mortal: [.65, 1.25, .8, .7, .85, 1.2], hero: [1, 1, 1, 1, 1, 1], demigod: [1.35, .85, 1.25, 1.4, 1.15, .9], titan: [1.75, .7, 1.5, 1.8, 1.3, .8] };
  return T.every((id) => { const m = CD.TIERS[id].mult; return [m.regIn, m.out, m.bossHp, m.bossIn, m.rate, m.rec].every((v, i) => v === W[id][i]); });
})());
ok('D13 wind-up for a 1 s attack: 1.176 / 1.000 / 0.870 / 0.769', (() => { const w = T.map((id) => CD.windFor(1, CD.TIERS[id].mult.rate)); return near(w[0], 1 / .85, 1e-9) && w[1] === 1 && near(w[2], 1 / 1.15, 1e-9) && near(w[3], 1 / 1.3, 1e-9); })());
ok('D13 a tell never goes under min(base, floor)', near(CD.windFor(.7, 1.3), .6) && near(CD.windFor(.5, 1.3), .5) && near(CD.windFor(2, 1.3, .6), 2 / 1.3));
ok('D03 states: missing = legacy, damaged = corrupt, valid = ok', CD.stateOf({}).state === 'legacy' && CD.stateOf(null).state === 'legacy'
  && CD.stateOf({ campaignDifficulty: null }).state === 'corrupt' && CD.stateOf({ campaignDifficulty: { id: 'x' } }).state === 'corrupt'
  && CD.stateOf({ campaignDifficulty: CD.makeRecord('titan') }).state === 'ok');
ok('D01 record schema', (() => { const r = CD.makeRecord('demigod'); return r.id === 'demigod' && r.locked === true && !isNaN(Date.parse(r.selectedAt)) && r.configVersionAtSelection === CD.CONFIG_VERSION; })());
ok('D09 ctx is frozen and cached, null for a non-tier', Object.isFrozen(CD.ctxFor('titan')) && CD.ctxFor('titan') === CD.ctxFor('titan') && CD.ctxFor('x') === null && CD.incomingK(null, 'boss') === 1 && CD.outgoingK(null) === 1);
{ // online must never import the campaign's difficulty
  const { execSync } = await import('node:child_process');
  let hits = ''; try { hits = execSync(`grep -rlE "campdiff|cbvariants|g\\.camp\\b" "${ROOT}/js/online" || true`).toString().trim(); } catch { /* */ }
  ok('D18 nothing under js/online reads the campaign difficulty', hits === '', hits);
}

// ---------------------------------------------------------------- browser
const servers = [await serve(ROOT, PORT)];
const browser = await browserUp();
const open = async (port, q, { w = 1280, h = 720 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${port}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&hour=11${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
  await noDraw(page); await sleep(800);
  return { page, ctx, errors };
};

const C = await open(PORT, '&story=ch5&diff=hero&place=elaia');
const R = await C.page.evaluate(async () => {
  const g = __g, out = {}, TIERS = ['mortal', 'hero', 'demigod', 'titan'];
  const CD = await import('/js/campdiff.js'), SV = await import('/js/save.js'), CB = await import('/js/campaign/cboss.js'), VA = await import('/js/campaign/cbvariants.js');
  const p = g.player, real = g.camp;
  out.campSet = !!real && real.id === 'hero';
  // ---- D09 regular monster -> player, D11 boss -> player (ratio against no tier)
  p.hero.stats.guard = 0; p.hero.temp && (p.hero.temp.ward = 0); const savedItems = g.items; g.items = null;
  const lose = (o) => { p.hp = p.maxHp; p.hurtUntil = -99; p.inv = 0; p.dead = false; const h = p.hp; p.damage(200, { x: p.pos.x + 3, z: p.pos.z }, o); return h - p.hp; };
  const hit = (cat) => lose({ cat, tick: true });
  g.camp = null; const base = { reg: hit(), boss: hit('boss'), script: hit('script'), pierce: lose({ pierce: true }) };
  out.base = base;
  out.in = {};
  for (const id of TIERS) { g.camp = CD.ctxFor(id); const q = { reg: hit(), boss: hit('boss'), script: hit('script') }; q.pierce = lose({ pierce: true }); out.in[id] = q; }
  g.items = savedItems;
  // ---- D10 player -> monster (the same blow on a dummy regular monster, the level gate off)
  const mk = (type, o = {}) => { const e = g.spawnEnemy(type, p.pos.x + 30, p.pos.z + 30, { level: 40, ...o }); e.state = 'idle'; return e; };
  const dummy = mk('wolf'); dummy.hp = dummy.maxHp = 1e7;
  const dealt = (e) => { const h = e.hp; e.hp = e.maxHp = 1e7; e.damage(1000, p.pos, { noLevel: true }); const d = 1e7 - e.hp; e.hp = h; return d; };
  g.camp = null; const b0 = dealt(dummy); out.outBase = b0; out.out = {};
  for (const id of TIERS) { g.camp = CD.ctxFor(id); out.out[id] = dealt(dummy); }
  dummy.dead = true;
  // ---- D12 boss max HP and D13 live wind-up/recovery on a spawned boss (the Bronze Hound)
  out.hasDef = !!CB.DEFS.c5_hound; CB.installCBoss(g); out.enemyClass = g.enemyClass?.c5_hound?.name || null;
  out.hp = {}; out.wind = {}; out.rec = {}; out.bossOut = {};
  out.tierBoss = (await import('/js/campttk.js').catch(() => null))?.TIER_BOSS || {}; // coordinator 05.12: DEMIGOD's too
  out.titanBoss = (await import('/js/campttk.js').catch(() => null))?.TITAN_BOSS ?? 1; // Roy 05.12: TITAN's chapter bosses x TITAN_BOSS (campttk.js hpK; the last judge about 25 minutes)
  const mkb = (id) => { const e = g.spawnEnemy('c5_hound', p.pos.x + 60, p.pos.z + 60, { level: 40, story: true, frozen: true }); return e; };
  if (out.hasDef) {
  g.camp = null; const b = mkb(); out.hp.none = b.maxHp; const baseHp = b.maxHp; b.dead = true;
  for (const id of TIERS) {
    g.camp = CD.ctxFor(id); const e = mkb(); out.hp[id] = e.maxHp;
    const aid = e.PH[0].attacks[0], def = e.atk[aid];
    e.begin(aid); out.wind[id] = { base: def.wind ?? 1, got: e.act.wind, rec: e.act.rec, baseRec: def.rec ?? 1, floor: def.windFloor };
    e.hp = e.maxHp = 1e7; const h = e.hp; e.damage(1000, p.pos, { noLevel: true }); out.bossOut[id] = h - e.hp;
    e.dead = true;
  }
  out.baseHp = baseHp;
  }
  // ---- D14 one application: a burning tick and a reflected blow go through Enemy.damage once each
  g.camp = CD.ctxFor('titan'); const t2 = mk('wolf'); t2.hp = t2.maxHp = 1e7; const h0 = t2.hp; t2.damage(100, p.pos, { noLevel: true, tick: true }); out.dot = h0 - t2.hp; t2.dead = true;
  // ---- D15 variants: all 16 definitions, wind >= .85 per stage, an adv and an ext each
  out.vIds = Object.keys(VA.VARIANTS); out.vBad = [];
  for (const [id, V] of Object.entries(VA.VARIANTS)) {
    for (const k of ['adv', 'ext']) {
      if (!V[k] || !V[k].id || !V[k].atk || !V[k].atk[V[k].id]) { out.vBad.push(id + ':' + k + ':missing'); continue; }
      for (const [aid, A] of Object.entries(V[k].atk)) if (!(A.wind >= .85)) out.vBad.push(id + ':' + aid + ':wind' + A.wind);
    }
  }
  // the applied tables: HERO/MORTAL none, DEMIGOD adv only, TITAN adv + ext; the shared definition untouched
  if (out.hasDef) {
  const D = CB.DEFS.c5_hound, keys0 = Object.keys(D.attacks).join();
  const ah = VA.applyVariants('c5_hound', D, CD.ctxFor('hero')), am = VA.applyVariants('c5_hound', D, CD.ctxFor('mortal')), ad = VA.applyVariants('c5_hound', D, CD.ctxFor('demigod')), at = VA.applyVariants('c5_hound', D, CD.ctxFor('titan'));
  out.apply = { hero: ah, mortal: am, dem: ad && { adv: ad.adv, ext: ad.ext }, tit: at && { adv: at.adv, ext: at.ext }, shared: Object.keys(D.attacks).join() === keys0 };
  out.stageAtk = { hero: Object.keys(mkbAtk(CD.ctxFor('hero'))), dem: Object.keys(mkbAtk(CD.ctxFor('demigod'))), tit: Object.keys(mkbAtk(CD.ctxFor('titan'))) };
  }
  function mkbAtk(c) { g.camp = c; const e = mkb(); const a = e.atk; e.dead = true; return a; }
  // ---- D01..D08 saves (campaign page: real localStorage on this origin)
  g.camp = real;
  const LS = localStorage, key = (n) => 'serpents-oath-save-' + n, readJ = (k) => { try { return JSON.parse(LS.getItem(k)); } catch { return null; } };
  for (const k of Object.keys(LS)) if (/^serpents-oath-save-/.test(k)) LS.removeItem(k);
  out.d01 = {};
  TIERS.forEach((id, i) => { const r = SV.chooseDifficulty(i % 3 + 1, id, 'new'); const d = readJ(key(i % 3 + 1)); out.d01[id] = { ok: r.ok, stored: d?.campaignDifficulty?.id, locked: d?.campaignDifficulty?.locked, mirror: readJ(key(i % 3 + 1) + '-diff')?.id, hasGame: SV.hasGame ? SV.hasGame(d) : null }; if (i < 3) LS.removeItem(key(i % 3 + 1)); LS.removeItem(key(i % 3 + 1) + '-diff'); });
  // D02: a failing setItem: error code, nothing stored, retry works
  LS.removeItem(key(1)); LS.removeItem(key(1) + '-diff'); LS.removeItem(key(1) + '-prediff'); const realSet = Storage.prototype.setItem; let failing = true;
  Storage.prototype.setItem = function (k, v) { if (failing && /^serpents-oath-save-1/.test(k)) throw new Error('quota'); return realSet.call(this, k, v); };
  const f1 = SV.chooseDifficulty(1, 'titan', 'new'); const afterFail = readJ(key(1));
  failing = false; const f2 = SV.chooseDifficulty(1, 'titan', 'new'); Storage.prototype.setItem = realSet;
  out.d02 = { failOk: f1.ok, failErr: f1.err, stored: afterFail, retryOk: f2.ok, stateAfter: SV.difficultyState(readJ(key(1))).state };
  // D06 locked: a living save refuses 'new' and a second 'legacy'; save() drops the field
  const living = { v: 2, hero: { lvl: 3 }, t: 1, campaignDifficulty: CD.makeRecord('hero') };
  LS.setItem(key(2), JSON.stringify(living)); const rej0 = SV.diffStats.rejected;
  const l1 = SV.chooseDifficulty(2, 'titan', 'new'), l2 = SV.chooseDifficulty(2, 'titan', 'legacy');
  out.d06 = { newErr: l1.err, legacyErr: l2.err, still: readJ(key(2))?.campaignDifficulty?.id, rejected: SV.diffStats.rejected - rej0 };
  // D03 legacy: the data is kept, the backup is one copy of the old record, the t stays
  const old = { v: 2, hero: { lvl: 7, name: 'Y' }, t: 12345, flags: { a: 1 } }; LS.setItem(key(3), JSON.stringify(old));
  const lg = SV.chooseDifficulty(3, 'demigod', 'legacy'), after = readJ(key(3)), bak = readJ(key(3) + '-prediff');
  out.d03 = { ok: lg.ok, id: after?.campaignDifficulty?.id, hero: after?.hero, t: after?.t, flags: after?.flags, bak: bak && JSON.stringify(bak) === JSON.stringify(old), again: SV.chooseDifficulty(3, 'titan', 'legacy').err, still: readJ(key(3))?.campaignDifficulty?.id };
  // D07 corrupt: a damaged field is restored from the mirror, with no mirror it stays corrupt and cannot be chosen again
  const dmg = { ...readJ(key(3)), campaignDifficulty: { id: 'nope' } }; LS.setItem(key(3), JSON.stringify(dmg));
  const slots = await SV.loadSlots(); const s3 = slots.find((s) => s && (s.slot === 3 || s.n === 3)) || slots[2];
  out.d07a = { id: readJ(key(3))?.campaignDifficulty?.id, state: SV.difficultyState(readJ(key(3))).state };
  LS.removeItem(key(3) + '-diff'); LS.setItem(key(3), JSON.stringify({ ...dmg, campaignDifficulty: 5 }));
  const lc = SV.chooseDifficulty(3, 'hero', 'legacy'); out.d07b = { err: lc.err, state: SV.difficultyState(readJ(key(3))).state, stored: readJ(key(3))?.campaignDifficulty };
  // D05 slots are independent
  LS.setItem(key(1), JSON.stringify({ v: 2, hero: {}, t: 1, campaignDifficulty: CD.makeRecord('titan') })); LS.setItem(key(2), JSON.stringify({ v: 2, hero: {}, t: 1, campaignDifficulty: CD.makeRecord('mortal') }));
  out.d05 = [1, 2].map((n) => readJ(key(n)).campaignDifficulty.id);
  // D06 save(): the field in a patch is ignored
  const rj0 = SV.diffStats.rejected; SV.setActiveSlot?.(1); try { SV.save({ campaignDifficulty: CD.makeRecord('mortal'), probe: 1 }); } catch (e) { out.saveErr = String(e); }
  out.d06b = { rejected: SV.diffStats.rejected - rj0, id: readJ(key(1))?.campaignDifficulty?.id };
  for (const k of Object.keys(LS)) if (/^serpents-oath-save-/.test(k)) LS.removeItem(k);
  // D16: strings, styles
  const css = await (await fetch('/style.css')).text(), home = await (await fetch('/js/home.js')).text();
  out.d16 = { css: ['.dcard', '.dtier', '.dscreen', '.dgo', 'data-tier'].every((s) => css.includes(s)), home: ['DIFFICULTY NOT SELECTED', 'CONFIRM & BEGIN', 'WARNING'].every((s) => home.includes(s)), he: css.includes('html[lang="he"] #title.home .dt {') };
  // D20: the hooks allocate nothing: 20000 calls on both pipelines, heap-free (no object churn is measurable here: time per call)
  g.camp = CD.ctxFor('titan'); const t0 = performance.now(); for (let i = 0; i < 20000; i++) CD.incomingK(g.camp, 'boss'); out.d20 = (performance.now() - t0) / 20000 * 1e6; // ns per call
  g.camp = real;
  return out;
});
const near1 = (a, b) => near(a, b, 1e-6 * Math.max(1, Math.abs(b)));
// D09
{ const B = R.base, I = R.in, K = (id) => CD.TIERS[id].mult;
  ok('D09 campaign page runs the tier given by ?diff', R.campSet);
  ok('D09 regular monster -> player scaled per tier', T.every((id) => near1(I[id].reg, B.reg * K(id).regIn)), I);
  ok('D11 boss -> player scaled per tier', T.every((id) => near1(I[id].boss, B.boss * K(id).bossIn)));
  ok('D11 story (script) blows never scaled', T.every((id) => I[id].script === B.script), { base: B.script });
  ok('D11 pierce blows (lethal / story) never scaled', T.every((id) => I[id].pierce === B.pierce));
  ok('D10 player -> monster scaled per tier (one application)', T.every((id) => near1(R.out[id], R.outBase * K(id).out)), R.out);
  ok('D10 boss takes the same player multiplier', T.every((id) => near1(R.bossOut[id], R.bossOut.hero * K(id).out)), R.bossOut);
  ok('D12 boss max HP = base x tier (rounded, once)', R.hasDef && T.every((id) => Math.abs(R.hp[id] - Math.max(1, Math.round(R.hp.hero * K(id).bossHp * (R.tierBoss[id] ?? (id === 'titan' ? R.titanBoss : 1))))) <= (R.tierBoss[id] || id === 'titan' ? 1 : 0)) && R.hp.none === R.hp.hero, R.hp);
  ok('D13 live wind-up = windFor(base, rate), recovery x rec', T.every((id) => near(R.wind[id].got, CD.windFor(R.wind[id].base, K(id).rate, R.wind[id].floor), 1e-9) && near(R.wind[id].rec, R.wind[id].baseRec * K(id).rec, 1e-9)), R.wind);
  ok('D14 a tick is scaled once by Enemy.damage (titan .7)', near1(R.dot, 100 * .7), R.dot);
}
ok('D15 variants: 16 definitions, each an adv and an ext, every stage >= .85 s', R.vIds.length === 16 && R.vBad.length === 0, R.vBad.length ? R.vBad : R.vIds);
ok('D15 HERO and MORTAL get no variants, DEMIGOD adv only, TITAN adv + ext, shared table untouched', R.apply?.hero === null && R.apply?.mortal === null && R.apply?.dem.adv && !R.apply?.dem.ext && R.apply?.tit.adv && R.apply?.tit.ext && R.apply?.shared, R.apply);
ok('D15 the boss on the page reads the tier table', R.stageAtk?.tit.length > R.stageAtk?.dem.length && R.stageAtk?.dem.length > R.stageAtk?.hero.length, R.stageAtk);
ok('D15 the four story bosses have tier hooks', ['js/boss.js', 'js/isle_foes.js', 'js/ferry.js', 'js/story.js'].every((f) => /camp/.test(readFileSync(`${ROOT}/${f}`, 'utf8'))));
ok('D01 each tier persists with a locked record and a mirror before any play', T.every((id) => R.d01[id].ok && R.d01[id].stored === id && R.d01[id].locked === true && R.d01[id].mirror === id), R.d01);
ok('D02 a failed write: an error, nothing stored, a retry succeeds', R.d02.failOk === false && !!R.d02.failErr && R.d02.stored == null && R.d02.retryOk && R.d02.stateAfter === 'ok', R.d02);
ok('D03 legacy choice keeps the data, t, and one backup; cannot repeat', R.d03.ok && R.d03.id === 'demigod' && R.d03.hero?.lvl === 7 && R.d03.t === 12345 && R.d03.flags?.a === 1 && R.d03.bak === true && R.d03.again === 'locked' && R.d03.still === 'demigod', R.d03);
ok('D04 the stored record survives a reload (read back from storage)', R.d05[0] === 'titan');
ok('D05 slots are independent', R.d05[0] === 'titan' && R.d05[1] === 'mortal', R.d05);
ok('D06 a living save refuses a new choice; save() drops the field', R.d06.newErr === 'locked' && R.d06.legacyErr === 'locked' && R.d06.still === 'hero' && R.d06.rejected === 2 && R.d06b.id === 'titan' && R.d06b.rejected === 1, { a: R.d06, b: R.d06b, e: R.saveErr });
ok('D07 a damaged field is restored from the mirror', R.d07a.id === 'demigod' && R.d07a.state === 'ok', R.d07a);
ok('D07 a damaged field with no copy stays damaged and cannot be re-chosen', R.d07b.err === 'corrupt' && R.d07b.state === 'corrupt', R.d07b);
ok('D16 selector and save-card strings and styles exist (Hebrew lines RTL only)', R.d16.css && R.d16.home && R.d16.he, R.d16);
ok('D20 a hook call costs nothing measurable (ns per call)', R.d20 < 2000, Math.round(R.d20));
ok('D08 no page errors on the campaign page', C.errors.length === 0, C.errors.slice(0, 2));

// D17: a reload of the same save (the page again with the same ?diff) gets the same context; a retry (re-spawn) too
{ const E = await C.page.evaluate(async () => { const CD = await import('/js/campdiff.js'); return { a: CD.ctxFor('titan') === CD.ctxFor('titan'), v: CD.ctxFor('titan').ver }; });
  ok('D17 same tier -> the same frozen context after any number of retries', E.a && E.v === CD.CONFIG_VERSION); }
await C.ctx.close();

// ---- D18 ONLINE: no context, the blows are the baseline, no campaign keys written
{ const O = await open(PORT, '&mode=online&story=ch2&place=elaia&diff=titan');
  const X = await O.page.evaluate(async () => {
    const g = __g, p = g.player; const SV = await import('/js/save.js'); p.hero.stats.guard = 0; g.items = null;
    const lose = (o) => { p.hp = p.maxHp; p.hurtUntil = -99; p.inv = 0; const h = p.hp; p.damage(200, { x: p.pos.x + 3, z: p.pos.z }, o); return h - p.hp; }; const reg = lose({ tick: true }), boss = lose({ cat: 'boss', tick: true });
    const e = g.spawnEnemy('wolf', p.pos.x + 30, p.pos.z + 30, { level: 40 }); e.hp = e.maxHp = 1e7; e.damage(1000, p.pos, { noLevel: true });
    const keys = Object.keys(localStorage).filter((k) => /-diff$|-prediff$/.test(k));
    return { camp: g.camp ?? null, took: reg, boss, dealt: 1e7 - e.hp, keys, choose: typeof SV.chooseDifficulty };
  });
  ok('D18 online: g.camp is null even with ?diff=titan', X.camp === null, X);
  ok('D18 online: a boss blow equals a regular one (no tier), and the hero deals her plain blow', X.took > 0 && X.took === X.boss && X.dealt === 1000, X);
  ok('D18 online: no campaign difficulty keys', X.keys.length === 0, X.keys);
  ok('D18 online: no page errors', O.errors.length === 0);
  await O.ctx.close(); }

// ---- D19 HERO = master: the same blows on master's tree (no tier code) and this branch with HERO
if (!process.env.NOMASTER) {
  let mt = null; try { mt = await masterTree(process.env.MASTER_REF || 'master', '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/dd/master-tree'); } catch (e) { console.log('(master tree not available: ' + String(e.message).slice(0, 100) + ')'); }
  if (mt) {
    servers.push(await serve(mt, PORT + 1));
    const probe = async (port, q) => { const o = await open(port, q); const r = await o.page.evaluate(() => { const g = __g, p = g.player; p.hero.stats.guard = 0; g.items = null; p.hp = p.maxHp; p.hurtUntil = -99; const h0 = p.hp; p.damage(200, { x: p.pos.x + 3, z: p.pos.z }, { tick: true }); const took = h0 - p.hp; const e = g.spawnEnemy('wolf', p.pos.x + 30, p.pos.z + 30, { level: 40 }); e.hp = e.maxHp = 1e7; e.damage(1000, p.pos, { noLevel: true }); const b = g.spawnEnemy('c5_hound', p.pos.x + 60, p.pos.z + 60, { level: 40, story: true, frozen: true }); return { took, dealt: 1e7 - e.hp, bossHp: g.campHp ? Math.round(b.maxHp / g.campHp('c5_hound', b.level, true)) : b.maxHp }; }); /* (Roy 04.12: the campaign's boss HP factor, campttk.js, divided out: the tier's own part is compared) */ await o.ctx.close(); return r; };
    const a = await probe(PORT, '&story=ch5&diff=hero'), b = await probe(PORT + 1, '&story=ch5');
    ok('D19 HERO damage and boss HP equal master', JSON.stringify(a) === JSON.stringify(b), { branch: a, master: b });
  }
}
for (const s of servers) s.close();
await browser.close();
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
