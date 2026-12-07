// Roy 05.12 (CAMPAIGN ONLY): DIVINE PATHS, the campaign's skill system (js/divine/, Documentation/CAMPAIGN_SKILLS.md).
//   node part (no browser): the registry (60 = 1 starter + 20 chapter rewards + 39 draft cards, one reward per chapter, icons on
//   disk), the picker over many seeds and every pick line incl. both branches of the light / dark lock (three distinct eligible
//   cards, no fourth exposure, the start pick (gate 1, Roy 06.12) three base AOE cards of three elements, gate 2 an ordinary pick (not mobility-only), nothing
//   past its gate's reach), the
//   persisted offer (a reload / crash shows the same three, exposures counted once), the pick rules, the loadout rules, a legacy
//   save's migration (Charge + one reward per completed chapter; the missed picks wait).
//   browser part (campaign page at chapter 7, then chapter 5 with the draft window, then the online page): no CP id online, the
//   Divine Paths window in place of the old skills window (no Path of Ascent section), no skill sold by a temple or a trader, a CP
//   skill casts and hurts, an old skill gift / quest reward gives drachmas and relics, each chapter's reward is the move its boss
//   uses (the boss's attack exists), the draft window (three cards, the offer saved before it shows, pick by keys, layout never
//   mirrored in Hebrew), the save record carries the state.
//   PORT=9893 node tests/divine_paths.mjs      (serves this folder itself; one Chromium; run under flock /tmp/chrome.lock)
//   NODEONLY=1 node tests/divine_paths.mjs     (the node part alone)
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..');
const R = await import('../js/divine/registry.js'), P = await import('../js/divine/picker.js'), ST = await import('../js/divine/state.js');
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || info === undefined ? '' : '  ' + JSON.stringify(info).slice(0, 400)}`); };

// ---------------------------------------------------------------- registry
const ALL = R.SKILLS_CP;
ok('60 CP skills, ids CP-001..CP-060, unique', ALL.length === 60 && new Set(ALL.map((s) => s.id)).size === 60 && ALL.every((s, i) => s.id === 'CP-' + String(i + 1).padStart(3, '0')));
ok('1 starter record (CP-001 Charge, granted with chapter 2\'s reward: Roy 06.12) + 20 chapter rewards + 39 draft cards', ALL.filter((s) => s.src === 'starter').length === 1 && R.STARTER === 'CP-001' && ALL.filter((s) => s.src === 'reward').length === 20 && R.DRAFT.length === 39);
ok('one reward per chapter 1..20 (CP-002..CP-021), the REWARDS table agrees', Array.from({ length: 20 }, (_, i) => i + 1).every((c) => R.REWARD_OF.get(c) === 'CP-' + String(c + 1).padStart(3, '0') && R.REWARDS[c]?.id === R.REWARD_OF.get(c)));
ok('20 gates: the start pick (1, Roy 06.12) and one before each of chapters 2..20', R.GATES.length === 20 && R.GATES[0] === 1 && R.START_GATE === 1 && R.GATES[19] === 20);
ok('every skill: names in Hebrew and English, an element, a role, a cooldown, a stamina cost', ALL.every((s) => s.n?.he && s.n?.en && [...R.BASE, ...R.OVERLAY, 'neutral'].includes(s.el) && s.role && s.cd > 0 && s.sta > 0));
// (Roy 06.12: the costs x .7 rounded to whole numbers fold 16 amounts into 11, cpdata.js; was >= 12)
ok('stamina costs and cooldowns vary by skill (the spec\'s numbers x .7; parallel cards of one role share them)', new Set(ALL.map((s) => s.sta)).size >= 10 && new Set(ALL.map((s) => s.cd)).size >= 12, [new Set(ALL.map((s) => s.sta)).size, new Set(ALL.map((s) => s.cd)).size]);
ok('light / dark cards only from chapter 15', R.DRAFT.filter((s) => R.OVERLAY.includes(s.el)).every((s) => s.ch >= R.OVERLAY_CH));
ok('an icon for every skill (assets/skills/divine/cp-NNN.png, ASCII names)', ALL.every((s) => existsSync(path.join(REPO, 'assets/skills/divine', s.id.toLowerCase() + '.png'))));
{ const J = '/mnt/project-files/serpents-oath/divine-paths-0512/SerpentsOath_Campaign_Skills.json';
  if (existsSync(J)) ok('cpdata.js comes from the package JSON (sha256)', createHash('sha256').update(readFileSync(J)).digest('hex').startsWith(R.SPEC_SHA), R.SPEC_SHA);
  else console.log('      (package JSON not here: its hash not checked)'); }
ok('chapters 3..20: the reward names a boss and its move; chapters 1-2 (no boss) name the encounter', [1, 2].every((c) => !R.REWARDS[c].foe && R.REWARDS[c].from?.en) && Array.from({ length: 18 }, (_, i) => i + 3).every((c) => R.REWARDS[c].foe && R.REWARDS[c].move));

{ // each chapter's reward is a move its boss really uses (the boss's source: its attack table / its attack kinds)
  const src = (f) => readFileSync(path.join(REPO, f), 'utf8'), miss = [];
  for (const [c, r] of Object.entries(R.REWARDS)) { if (!r.foe) continue;
    const f = r.foe === 'kampe' ? 'js/boss.js' : r.foe === 'isleEcho' ? 'js/isle_foes.js' : `js/campaign/ch${String(c).padStart(2, '0')}.js`, t = src(f);
    const reg = r.foe === 'kampe' || r.foe === 'isleEcho' ? true : t.includes(`registerCBoss('${r.foe}'`);
    const mv = new RegExp(`(^|[\\s{,])${r.move}\\s*:\\s*\\{|kind === '${r.move}'|\\['${r.move}',`, 'm').test(t);
    if (!reg || !mv) miss.push([c, r.foe, r.move, reg, mv]); }
  ok('chapters 3-20: each reward is a move its boss really uses (found in the boss\'s attacks)', !miss.length, miss); }

// ---------------------------------------------------------------- the picker over many seeds
const N = +(process.env.SEEDS || 160);
const sPick = (o, st, r) => o[Math.floor(r() * 3)];
const LINES = [
  ['random', (o, st, r) => sPick(o, st, r)],
  ['light', (o, st, r) => o.find((id) => R.BY.get(id).el === 'light') || sPick(o, st, r)],
  ['dark', (o, st, r) => o.find((id) => R.BY.get(id).el === 'dark') || sPick(o, st, r)],
];
const bad = [], affs = { light: 0, dark: 0, none: 0 }; let runs = 0, maxExp = 0, relaxed = 0, firstOk = 0, gate2Mixed = 0, t0 = Date.now();
for (let n = 0; n < N; n++) for (const [name, pick] of LINES) {
  if (name !== 'random' && n % 4) continue; // (the overlay lines on a quarter of the seeds: the lookahead is the slow part)
  const seed = 'T' + n, r = P.rng(seed + ':' + name); let D = ST.fresh(seed); runs++;
  for (const gate of R.GATES) {
    let x; try { x = ST.openGate(D, gate); } catch (e) { bad.push([seed, name, gate, String(e.message)]); break; }
    const before = { ...D.exp }; for (const id of x.ids) before[id]--; // (openGate counted them)
    const ids = x.ids;
    if (new Set(ids).size !== 3) bad.push([seed, gate, 'dup', ids]);
    for (const id of ids) { const s = R.BY.get(id);
      if (s.src !== 'draft' || (gate === 1 ? !(s.role === 'AOE' && R.BASE.includes(s.el)) : s.ch > P.reach(gate)) || D.owned.includes(id) || (before[id] || 0) >= R.MAX_EXPOSE) bad.push([seed, gate, 'ineligible', id, s.ch, before[id]]);
      if (D.aff && R.OVERLAY.includes(s.el) && s.el !== D.aff) bad.push([seed, gate, 'opposite alignment', id]); }
    if (gate === 1) { const els = ids.map((id) => R.BY.get(id).el); if (ids.every((id) => R.BY.get(id).role === 'AOE') && new Set(els).size === 3 && els.every((e) => R.BASE.includes(e))) firstOk++; else bad.push([seed, 'gate1', ids]); }
    if (gate === 2 && !ids.every((id) => R.BY.get(id).role === 'MOBILITY')) gate2Mixed++;
    if (x.log.some((l) => /relaxed/.test(l))) relaxed++;
    // a reload (crash) here: the stored state shows the same three, no new exposure
    if (gate === 9) { const D2 = ST.validate(JSON.parse(JSON.stringify(D))); const y = ST.openGate(D2, gate); if (y.ids.join() !== ids.join() || JSON.stringify(D2.exp) !== JSON.stringify(D.exp)) bad.push([seed, 'reload', y.ids, ids]); D = D2; }
    const id = pick(ids, D, r); if (ST.confirmPick(D, gate, id) !== id) bad.push([seed, gate, 'pick refused', id]);
    ST.grantReward(D, gate); // (the chapter before the next gate)
  }
  for (const v of Object.values(D.exp)) maxExp = Math.max(maxExp, v);
  affs[D.aff || 'none']++;
}
console.log(`      picker: ${runs} full runs in ${((Date.now() - t0) / 1000).toFixed(1)} s, max exposure ${maxExp}, relaxations ${relaxed}, affinity`, affs);
ok(`picker: ${runs} runs x 20 gates, every offer three distinct eligible cards, never a fourth exposure, the lock kept`, !bad.length && maxExp <= R.MAX_EXPOSE, bad.slice(0, 5));
ok('picker: the start pick (gate 1) is three base AOE cards of three elements, no mobility (every run)', firstOk === runs);
ok('picker: gate 2 is an ordinary pick, not mobility-only (every run)', gate2Mixed === runs, { gate2Mixed, runs });
ok('picker: both branches of the light / dark lock are played', affs.light > 0 && affs.dark > 0, affs);
ok('picker: the same seed, the same offers (deterministic)', JSON.stringify(P.offerFor(5, ST.pickerState(ST.fresh('Z')), 'Z')) === JSON.stringify(P.offerFor(5, ST.pickerState(ST.fresh('Z')), 'Z')));

// ---------------------------------------------------------------- pick rules, loadout, legacy
{ const D = ST.fresh('L'); ST.grantReward(D, 1); const x = ST.openGate(D, 2); const other = R.DRAFT.find((s) => !x.ids.includes(s.id)).id;
  ok('a pick must be one of the persisted three, and only once', ST.confirmPick(D, 2, other) === null && ST.confirmPick(D, 2, x.ids[1]) === x.ids[1] && ST.confirmPick(D, 2, x.ids[0]) === null);
  ok('a drafted mobility card is an ordinary bar skill: no mobility slot, the roll is not replaced (Roy 06.12)', !('mob' in D.load) && D.load.bar.includes(x.ids[1]) && ST.equip(D, null, 'mob') === 'badSlot');
  ST.grantReward(D, 2); // (chapter 2's reward brings Charge)
  ok('an id sits in one place only (moving it swaps)', (() => { const a = D.load.bar.indexOf('CP-001'); ST.equip(D, 'CP-001', 'bar', 12); return D.load.bar.indexOf('CP-001') === 12 && D.load.bar[a] === null; })());
  ok('a card not owned cannot be equipped', ST.equip(D, R.DRAFT.find((s) => !D.owned.includes(s.id)).id, 'bar', 0) === 'notOwned');
  ok('a passive works while its card sits anywhere on the 20-cell bar (Roy 06.12)', ST.enabled(D).has('CP-001') && (ST.equip(D, null, 'bar', 12), !ST.enabled(D).has('CP-001')) && (ST.equip(D, 'CP-001', 'bar', 19), ST.enabled(D).has('CP-001')));
  ok('the bar takes items and actions too (one put on a card takes its cell; the card goes back to the collection)', ST.equip(D, 'i:potion_hp2', 'bar', 19) === null && D.load.bar[19] === 'i:potion_hp2' && !D.load.bar.includes('CP-001') && ST.equip(D, 'i:potion_hp2', 'bar', 6) === null && D.load.bar[6] === 'i:potion_hp2' && D.load.bar[19] === 'a:potion0');
  ok('a fresh state owns NO skill (Charge is no starter any more) and its bar holds only the health potion, cell 6 (key 1)', (() => { const F = ST.fresh('f'); return F.owned.length === 0 && F.load.bar.length === 20 && F.load.bar[6] === 'a:potion0' && F.load.bar.filter(Boolean).length === 1; })());
  ok('Charge joins with chapter 2\'s reward (once), after chapter 1\'s reward alone: the roll puzzles of chapter 2 stay on the plain roll', (() => { const F = ST.fresh('c'); ST.grantReward(F, 1); const a = !F.owned.includes('CP-001'); ST.grantReward(F, 2); const b = F.owned.includes('CP-001') && F.owned.includes('CP-003'); const n = F.owned.length; ST.grantReward(F, 2); return a && b && F.owned.length === n && R.CHARGE_CH === 2; })());
  ok('an old save that owns Charge keeps it (validate adds nothing and removes nothing)', (() => { const o = ST.validate({ owned: ['CP-001'], load: { bar: ['CP-001'] } }); const n = ST.validate({ owned: [], load: { bar: [] } }); return o.owned.join() === 'CP-001' && o.load.bar[0] === 'CP-001' && n.owned.length === 0; })());
  ok('an old save with a skill in the mobility slot keeps it, moved to a bar cell; no mobility slot is left (Space is the roll)', (() => { const o = ST.validate({ owned: ['CP-001', 'CP-003'], load: { bar: ['CP-003'], mob: 'CP-001' } }); return o.owned.includes('CP-001') && o.load.bar.includes('CP-001') && o.load.bar.includes('CP-003') && !('mob' in o.load); })());
  const v1 = ST.validate({ owned: ['CP-001', 'CP-002', 'CP-003', 'CP-004'], load: { act: ['CP-001', null, 'CP-002', null, null], mob: null, pas: ['CP-003', null, 'CP-004', null] } });
  ok('a v1 loadout moves in: 5 active places -> cells 0-4, the potion -> cell 6, 4 passive sockets -> cells 7-10', v1.load.bar[0] === 'CP-001' && v1.load.bar[2] === 'CP-002' && v1.load.bar[6] === 'a:potion0' && v1.load.bar[7] === 'CP-003' && v1.load.bar[9] === 'CP-004' && !('act' in v1.load));
  const bad2 = ST.validate({ owned: ['CP-001', 'SKL-005', 'whirl', 'CP-004'], load: { act: ['CP-004', 'CP-004', 'whirl'], mob: 'CP-004', pas: [] }, gates: { 2: { ids: ['x'] } } });
  ok('a stored state is repaired (unknown ids dropped, places unique, the old mobility slot folded into the bar)', bad2.owned.join() === 'CP-001,CP-004' && bad2.load.bar.filter((v) => /^CP-/.test(v || '')).join() === 'CP-004' && !('mob' in bad2.load) && !bad2.gates[2]); }
{ // Roy 06.12: the first skill at the start (no temple): a new game owns nothing and its start pick (gate 1) is due at once; a save that
  // owns a skill (or a legacy one) has none; a save that owned nothing at all (a new game before this) gets it
  const F = ST.fresh('s'), O = ST.validate({ owned: ['CP-001'], load: { bar: ['CP-001'] } }), E = ST.validate({ owned: [], load: { bar: [] } }), Lg = ST.migrateLegacy('o', 0);
  ok('start pick: due on a new game only (not on a save that owns a skill, not on a legacy save); kept across a save', ST.pendingGates(F, 0).join() === '1' && ST.validate(JSON.parse(JSON.stringify(F))).first === true && !O.first && ST.pendingGates(O, 0).length === 0 && E.first && !Lg.first && ST.pendingGates(Lg, 0).length === 0, { F: ST.pendingGates(F, 0), O: O.first, E: E.first, Lg: Lg.first });
  // the schedule of a new game to chapter 5 (first card each time): start pick; ch1: reward, gate 2; ch2: reward + Charge, gate 3; ...
  const S = ST.fresh('sched'), rows = [], take = (gt) => { const x = ST.openGate(S, gt); ST.confirmPick(S, gt, x.ids[0]); return { gate: gt, offer: x.ids.map((id) => R.BY.get(id).role[0] + ':' + id).join(' '), pick: x.ids[0] }; };
  rows.push({ when: 'start', ...take(1) });
  for (let c = 1; c <= 5; c++) { const o0 = S.owned.length; ST.grantReward(S, c); rows.push({ when: 'end ch' + c, reward: S.owned.slice(o0).join('+'), ...take(c + 1) }); }
  console.log('      schedule (new game, seed sched):\n' + rows.map((r) => `        ${r.when}: ${r.reward ? 'reward ' + r.reward + ', ' : ''}gate ${r.gate} [${r.offer}] -> ${r.pick}`).join('\n'));
  ok('schedule to chapter 5: 1 start pick, then per chapter its reward (= boss move from ch3) and one pick; Charge with chapter 2', rows.length === 6 && S.owned.length === 1 + 5 + 1 + 5 && S.rewards.charge === 'CP-001' && S.rewards[2] === 'CP-003' && R.BY.get(rows[0].pick).role === 'AOE' && [3, 4, 5].every((c) => R.REWARDS[c].foe && R.REWARDS[c].move), S.owned); }
{ const L7 = ST.migrateLegacy('old', ST.chaptersDone({ ch: 'ch8', done: [] }));
  ok('legacy save in chapter 8 (7 done): Charge + the rewards of chapters 1-7, exactly once', L7.owned.join() === ['CP-001', ...Array.from({ length: 7 }, (_, i) => 'CP-' + String(i + 2).padStart(3, '0'))].join() && Object.keys(L7.rewards).length === 8 && !ST.grantReward(L7, 3));
  ok('legacy: the missed picks wait, oldest first (gates 2..8)', ST.pendingGates(L7, 7).join() === '2,3,4,5,6,7,8');
  ok('legacy: the story over (c20_end) counts 20 chapters; the prologue none', ST.chaptersDone({ ch: 'ch20', done: ['c20_end'] }) === 20 && ST.chaptersDone({ ch: 'prologue', done: [] }) === 0);
  const g3 = ST.openGate(L7, 3); ok('legacy: a missed gate offers only cards of its own chapter or earlier (no spoiler)', g3.ids.every((id) => R.BY.get(id).ch <= 3)); }

if (process.env.NODEONLY) { console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

// ---------------------------------------------------------------- the browser part
const { serve, ROOT, browserUp, noDraw, openGame } = await import('./jobs_testkit.mjs');
const PORT = +(process.env.PORT || 9893);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
async function camp(q, label) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', label, String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&god=1&diff=hero&hour=11${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.divine, null, { timeout: 600000 });
  await noDraw(page);
  return { ctx, page, errors };
}
{ // chapter 7, picks made by the dev start
  const { ctx, page, errors } = await camp('&lang=en&story=ch7&place=elaia&dpseed=T7', 'ch7');
  const A = await page.evaluate(async () => {
    const g = __g, H = g.hero, W = await import('/js/weapons.js'), Q = await import('/js/quests.js'), reg = await import('/js/divine/registry.js');
    const o = {};
    o.cp = Object.keys(W.SKILLS).filter((id) => reg.isCP(id)).length;
    o.heroSkills = H.skills.filter((id) => !reg.isCP(id));
    o.owned = g.divine.state.owned.length; o.rewards = Object.keys(g.divine.state.rewards).join();
    o.slots = H.slots.slice(); o.mob = g.divine.state.load.mob; o.noDodgeHook = typeof g.divine.dodge === 'undefined';
    o.rec = SKILLS_ok(W.SKILLS['CP-003'], reg.BY.get('CP-003'));
    function SKILLS_ok(r, s) { return r.cd === s.cd && r.mana === s.sta; }
    // shops: a temple and a trader sell no skill
    const town = g.poiTowns.find((x) => x.id === 'elaia'), H0 = H.items.drachma;
    const rows = [];
    for (const role of ['priest', 'merchant', 'trader', 'smith']) { try { const st = g.shops.state({ place: 'elaia', role, key: role, S: town }); rows.push(...(st?.offers || []).map((r) => r.kind)); } catch { /* not a shop */ } }
    o.shopKinds = [...new Set(rows)]; o.skillRows = rows.filter((k) => k === 'skill').length;
    // the old gifts: a story gift's old id gives drachmas; a quest's skill reward is drachmas / relics now
    g.learnSkill('whirl', true); o.giftDr = (H.items.drachma | 0) - (H0 | 0); o.learnt = H.skills.includes('whirl');
    o.questSkills = Q.QUESTS.filter((q) => q.reward?.skill || (q.reward?.ult && q.reward.ult !== 'rise')).map((q) => q.id);
    o.qZeus = JSON.stringify(Q.QUESTS.find((q) => q.id === 'q_zeus')?.reward?.items || []);
    // the save record carries the state
    const rec = g.divine.record(); o.recOk = rec.owned.length === o.owned && !!rec.load && JSON.stringify(rec) === JSON.stringify(g.divine.state);
    // chapter rewards = boss moves: each boss's attack exists
    // a CP skill casts and hurts (out of town)
    for (const [dx, dz] of [[200, 0], [-200, 0], [0, 200], [0, -200]]) { await g.teleport(g.player.pos.x + dx, g.player.pos.z + dz); await new Promise((r) => setTimeout(r, 1200)); if (!g.townPeace && !g.player.swimming) break; }
    for (let i = 0; i < 240 && g.cutscene; i++) { const b = document.querySelector('.choices button'); if (b && b.offsetParent) b.click(); else g.ui._adv?.(); await new Promise((r) => setTimeout(r, 500)); } // (a scene: its lines advanced)
    // the skills window: the Divine Paths window; no Path of Ascent / old skill tree
    g.ui.onOpenSkills();
    await new Promise((r) => setTimeout(r, 600));
    o.win = !!document.querySelector('#dpwin'); o.oldWin = !!document.querySelector('#skillwin') && getComputedStyle(document.querySelector('#skillwin')).display !== 'none';
    o.ascent = /Path of Ascent/i.test(document.querySelector('#dpwin')?.innerText || '');
    o.winSlots = document.querySelectorAll('#dpwin .dps').length;
    (await import('/js/divine/draft.js')).closePaths();
    const p = g.player, e = g.spawnEnemy('hound', p.pos.x + 1.5, p.pos.z + 1, { level: 10, spawnFx: false }); p.st = p.stMax; H.gcd = 0; H.cds['CP-003'] = 0;
    const hp0 = e.hp, st0 = p.st, cast = g.castSkillId('CP-003'), paid = Math.round(st0 - p.st); await new Promise((r) => setTimeout(r, 1500));
    o.cast = { cast, dmg: Math.round(hp0 - e.hp), paid, sta: reg.BY.get('CP-003').sta, cd: +(H.cds['CP-003'] || 0).toFixed(1), peace: !!g.townPeace };
    e.dead = true;
    // the ultimates are ultimates (a roll cannot cut one: skills.js skillNoRoll); RISE stays on the bar; the effects are pooled (js/divine/vfx.js)
    const U = reg.SKILLS_CP.filter((s) => s.role === 'ULTIMATE').map((s) => s.id);
    o.ult = { n: U.length, flag: U.every((id) => W.SKILLS[id].ult === true) && reg.SKILLS_CP.every((s) => s.role === 'ULTIMATE' || !W.SKILLS[s.id].ult), rise: W.SKILLS.rise?.ult === true && (!H.skills.includes('rise') || H.slots.includes('rise')) }; // (Roy 06.12: any cell takes anything; RISE starts on F when free)
    { const id = U[0]; if (!H.skills.includes(id)) H.skills.push(id); await new Promise((r) => setTimeout(r, 900)); p.st = p.stMax; H.gcd = 0; H.cds[id] = 0;
      const e2 = g.spawnEnemy('hound', p.pos.x + 1.5, p.pos.z + 1, { level: 10, spawnFx: false }); o.ult.id = id; o.ult.cast = g.castSkillId(id); await new Promise((r) => setTimeout(r, 80)); o.ult.noRoll = p.skillNoRoll === true; o.ult.slot3 = H.slots[3]; e2.dead = true; }
    for (const id of ['CP-044', 'CP-047', 'CP-003', 'CP-021', 'CP-005']) { if (!H.skills.includes(id)) H.skills.push(id); p.st = p.stMax; H.gcd = 0; H.cds[id] = 0; p.skillT = -1; g.castSkillId(id); await new Promise((r) => setTimeout(r, 120)); }
    const VX = await import('/js/divine/vfx.js'), GLF = await import('/js/divine/glowfx.js'); o.vfx = VX.stats(); o.glow = GLF.stats();
    // Roy 06.12, later: the bar is 20 cells (10 on the HUD, 10 on the row the arrow opens), the potion a cell like any other
    for (let i = 0; i < 240 && g.cutscene; i++) { const b = document.querySelector('.choices button'); if (b && b.offsetParent) b.click(); else g.ui._adv?.(); await new Promise((r) => setTimeout(r, 500)); } // (a scene: its lines advanced)
    { const K = await import('/js/keys.js'), sb = document.querySelector('#skillbar'), D = g.divine.state, cnt0 = H.count('potion_hp');
      g.syncHud(true); await new Promise((r) => setTimeout(r, 100));
      const vis = (el) => !!el && getComputedStyle(el).display !== 'none';
      o.bar = { cells: sb.classList.contains('cells'), row1: sb.querySelectorAll('.skslots:not(.sk2) .slot.skill').length, row2: sb.querySelectorAll('.sk2 .slot.skill').length,
        potHidden: [...sb.querySelectorAll('.slot.potion')].every((e) => !vis(e)), row2Hidden0: !vis(sb.querySelector('.sk2')), cell6: D.load.bar[6],
        keys: ['skill6', 'skill7', 'skill9', 'skill10', 'skill15', 'skill16', 'skill19'].map((a) => K.keys.keyOf(a)).join(), potionKey: K.keys.keyOf('potion0') };
      sb.querySelector('.cbarrow').click(); await new Promise((r) => setTimeout(r, 50));
      o.bar.open = vis(sb.querySelector('.sk2')) && g.flags.cbarOpen === true;
      const r1 = sb.querySelector('.skslots:not(.sk2)').getBoundingClientRect(), r2 = sb.querySelector('.sk2').getBoundingClientRect(); o.bar.above = r2.bottom <= r1.top;
      sb.querySelector('.cbarrow').click(); o.bar.closed = !vis(sb.querySelector('.sk2')) && !g.flags.cbarOpen;
      // (this chapter-7 save starts with the HUD's row full: its hint showed once on load; dismissed, and asked for again below)
      o.bar.hintAtLoad = g.flags.cbarHint === 1; sb.querySelector('.cbhintbox button')?.click();
      await new Promise((r) => setTimeout(r, 1000)); o.bar.arrowHidden = +getComputedStyle(sb.querySelector('.cbarrow')).opacity < .05; // (Roy 06.12: shown only on hover)
      g.flags.cbarHint = 0; D.load.bar[9] = null; g.divine.syncHero(); g.syncHud(true); await new Promise((r) => setTimeout(r, 200));
      o.bar.noHint0 = !sb.querySelector('.cbhintbox');
      { const fill = ['a:dodge', 'a:block', 'a:interact', 'a:map', 'a:inventory', 'a:whistle', 'a:quests', 'a:pause', 'a:skills', 'a:camcentre']; let k = 0; for (let c = 0; c < 10; c++) if (!D.load.bar[c]) D.load.bar[c] = fill[k++]; g.divine.syncHero(); g.syncHud(true); await new Promise((r) => setTimeout(r, 400)); }
      const hb = sb.querySelector('.cbhintbox'); o.bar.hint = !!hb && g.flags.cbarHint === 1 && sb.classList.contains('cbhint') && /10/.test(hb.innerText);
      hb?.querySelector('button').click(); g.syncHud(true); await new Promise((r) => setTimeout(r, 100)); o.bar.hintOnce = !sb.querySelector('.cbhintbox');
      const hpPots = () => Object.entries(H.items).filter(([k]) => /^potion_hp/.test(k)).reduce((a, [, n]) => a + (n | 0), 0);
      H.hp = Math.max(1, H.maxHp - 200); if (!cnt0) H.addItem?.('potion_hp', 1); const c1 = hpPots(); p.drinkT = -1; p.skillT = -1;
      g.castFromSlot(6); await new Promise((r) => setTimeout(r, 500)); o.bar.drank = hpPots() === c1 - 1;
      const dr = g.ui.barApi.drop({ kind: 'item', id: 'potion_hp' }, 'S', 16); o.bar.itemDrop = !!dr?.ok && D.load.bar[16] === 'i:potion_hp';
      const c0 = D.load.bar[0] === 'i:potion_hp' ? null : D.load.bar[0]; // (the card on cell 0 whichever it is: Charge no longer starts there)
      const sw = g.ui.barApi.drop({ kind: 'slot', zone: 'S', i: 16 }, 'S', 0); o.bar.swap = !!sw?.ok && D.load.bar[0] === 'i:potion_hp' && D.load.bar[16] === c0 && H.slots[16] === c0;
    }
    return o;
  });
  console.log(JSON.stringify(A));
  ok('campaign: the 60 CP skills are registered; the hero holds CP skills only (RISE aside)', A.cp === 60 && A.heroSkills.every((id) => id === 'rise'), A.heroSkills);
  ok('campaign: chapter 7 dev start = Charge (chapter 2 reward) + rewards 1-6 + the start pick + six picks (14, Roy 06.12), slots from the loadout', A.owned === 14 && A.rewards === '1,2,3,4,5,6,charge' && A.slots.filter(Boolean).length >= 5, A);
  ok('a CP skill keeps the spec\'s cooldown and stamina cost (not the old rules\')', A.rec);
  ok('the K window is the Divine Paths window (the bar\'s 20 cells, no mobility place: Roy 06.12); no Path of Ascent, no old skill tree', A.win && !A.oldWin && !A.ascent && A.winSlots === 20 && A.noDodgeHook && A.mob === undefined, A);
  ok('campaign shops: no skill sold (temple, trader)', A.skillRows === 0, A.shopKinds);
  ok('an old skill gift gives its drachmas (Philon\'s whirl: 200), not the skill', A.giftDr === 200 && !A.learnt, [A.giftDr, A.learnt]);
  ok('no quest gives a skill in the campaign (RISE aside); q_zeus gives drachmas and relics', !A.questSkills.length && /drachma/.test(A.qZeus) && /relic/.test(A.qZeus), [A.questSkills, A.qZeus]);
  ok('the save record carries the Divine Paths state', A.recOk);
  ok('a CP skill casts out of town, hurts a foe, costs its stamina, starts its cooldown', A.cast.cast && A.cast.dmg > 0 && A.cast.paid === A.cast.sta && A.cast.cd > 4, A.cast); // (Roy 06.12: CP-003's cooldown 9 -> 6.5 s, read ~1.5 s after the cast; was > 6)
  ok('the Divine Paths ultimates are ultimates (and only they); RISE stays on the bar', A.ult.n >= 3 && A.ult.flag && A.ult.rise, A.ult);
  ok('a Divine Paths ultimate cast cannot be cut by a roll (skillNoRoll)', A.ult.cast && A.ult.noRoll, A.ult);
  ok('campaign bar (Roy 06.12): 10 + 10 cells, the arrow opens the upper row above the HUD (kept in flags), no fixed potion slot, keys 1-4 / 5-0 C V G B, the potion a cell (1 drinks), items and cards move between cells',
    A.bar.cells && A.bar.row1 === 10 && A.bar.row2 === 10 && A.bar.potHidden && A.bar.row2Hidden0 && A.bar.open && A.bar.above && A.bar.closed && A.bar.cell6 === 'a:potion0'
    && A.bar.keys === 'Digit1,Digit2,Digit4,Digit5,Digit0,KeyC,KeyB' && A.bar.potionKey === 'Numpad1' && A.bar.drank && A.bar.itemDrop && A.bar.swap, A.bar);
  ok('the arrow is hidden until hovered; the first full HUD row shows the hint once (kept in flags)', A.bar.hintAtLoad && A.bar.arrowHidden && A.bar.noHint0 && A.bar.hint && A.bar.hintOnce, A.bar);
  ok('the skill effects are pooled: pieces made <= the cap (51 ground pieces + 16 glow pieces: Roy 07.12, the online look), none per cast', A.vfx.made > 0 && A.vfx.made <= A.vfx.cap && A.vfx.cap === 51 && A.glow.made === 16 && A.glow.cap === 16, [A.vfx, A.glow]);
  ok('no page errors (campaign, chapter 7)', !errors.length, errors[0]?.slice(0, 300));
  await ctx.close();
}
{ // chapter 5, Hebrew, the draft window shows the missed picks (dpui=1)
  const { ctx, page, errors } = await camp('&lang=he&story=ch5&place=elaia&dpui=1&dpseed=T5', 'draft');
  // the chapter's opening scene plays out (its lines advanced), then the first safe moment brings the draft
  await page.waitForFunction(() => { if (document.querySelector('#dpdraft .dpcard')) return true; const g = __g, b = document.querySelector('.choices button'); if (b && b.offsetParent) b.click(); else if (g.cutscene) g.ui._adv?.(); return false; }, null, { timeout: 300000, polling: 300 }).catch(() => {});
  const B = await page.evaluate(async () => {
    const g = __g, D = g.divine.state, o = {};
    const el = document.querySelector('#dpdraft'); o.shown = !!el; if (!el) return o;
    o.cards = [...el.querySelectorAll('.dpcard')].map((c) => c.dataset.id);
    const gate = Object.keys(D.gates).map(Number).sort((a, b) => a - b).find((k) => !D.gates[k].pick); o.gate = gate;
    o.persisted = D.gates[gate]?.ids.join() === o.cards.join();
    o.dir = getComputedStyle(el.querySelector('.dprow')).direction; o.rowFlex = getComputedStyle(el.querySelector('.dprow')).flexDirection;
    const xs = [...el.querySelectorAll('.dpcard')].map((c) => c.getBoundingClientRect().x); o.ltrOrder = xs.every((x, i) => !i || x > xs[i - 1]);
    o.paused = !!g.paused; o.pending0 = g.divine.pending().join();
    // Roy 06.12: the pick is mandatory (no Later button, Esc does not close it); a click marks a card, Confirm stays off until one is marked
    o.noLater = !el.querySelector('.later') && !/Later|אחר כך/.test(el.textContent); o.noGateLine = !/Before chapter|לפני פרק/.test(el.textContent);
    o.goOff = el.querySelector('.go').disabled;
    // Roy 06.12 (the Greek cards): the cards come face down and flip; a click before a card is face up is ignored; the confirm then sits under the marked card, in its slot (Roy 06.12, later)
    el.querySelectorAll('.dpcard')[0].click(); o.earlyIgnored = !el.querySelector('.dpslot.on') && el.querySelector('.go').disabled;
    for (let i = 0; i < 80 && !el.classList.contains('ready'); i++) await new Promise((r) => setTimeout(r, 50)); o.flipped = el.classList.contains('ready') && el.querySelectorAll('.dpslot.up').length === 3;
    o.noPassiveNote = !el.querySelector('.dpnote') && !/passive works only|הפסיבי של קלף פועל רק/.test(el.textContent);
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 150)); // (from the focused element, as a real key: one sent to the window itself reaches its listeners in the order they were added)
    o.escStays = !!document.querySelector('#dpdraft') && !document.querySelector('#pause:not(.hidden) .ptab');
    el.querySelectorAll('.dpcard')[0].click(); await new Promise((r) => setTimeout(r, 50));
    o.clickMarks = el.querySelectorAll('.dpslot')[0].classList.contains('on') && !el.querySelector('.go').disabled && !!document.querySelector('#dpdraft') && !D.gates[gate].pick;
    o.goInCard = el.querySelector('.go').parentNode === el.querySelectorAll('.dpslot')[0] && !el.querySelector('.go').hidden;
    const key = (k) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k === 'Enter' ? 'Enter' : 'Digit' + k, bubbles: true })); // (from the focused element, as a real key: the window's own listeners would see it first, Roy 06.12 put 2 on a cell)
    const t9 = Date.now(); key('2'); await new Promise((r) => setTimeout(r, 150)); key('Enter'); await new Promise((r) => setTimeout(r, 150)); key('Enter'); for (let i = 0; i < 60 && (el.isConnected || !document.querySelector('#dpdraft .dpcard')); i++) await new Promise((r) => setTimeout(r, 100)); o.nextMs = Date.now(); // (Enter marks the card, Enter again confirms; the next waits for the 2 Hz watch)
    o.picked = D.gates[gate].pick; o.nextMs -= t9; o.owns = D.owned.includes(o.cards[1]);
    o.next = document.querySelector('#dpdraft .dpcard') ? [...document.querySelectorAll('#dpdraft .dpcard')].map((c) => c.dataset.id) : null;
    o.pending1 = g.divine.pending().join();
    o.sfx = { ...(await import('/js/divine/cardsfx.js')).CARD_SFX_LOG }; // (Roy 06.12, the window's sounds: the calls are counted, sound on or off)
    return o;
  });
  console.log(JSON.stringify(B));
  ok('draft: the missed picks show at a safe moment, three cards', B.shown && B.cards?.length === 3, B);
  ok('draft: the offer was saved before it showed (the cards = the persisted three)', B.persisted, B);
  ok('draft: Hebrew page, the layout is not mirrored (cards left to right in offer order)', B.dir === 'ltr' && B.rowFlex === 'row' && B.ltrOrder, B);
  ok('draft: the game pauses while it is open', B.paused);
  ok('draft (Roy 06.12): no Later, no "Before chapter" line; Esc leaves it open; a click marks a card and only lights Confirm', B.noLater && B.noGateLine && B.goOff && B.escStays && B.clickMarks, B);
  ok('draft (Roy 06.12, the sounds): the window opens, three cards dealt, three turned, two marks, the confirm and the leaving each call their sound', B.sfx && B.sfx.open >= 1 && B.sfx.deal >= 3 && B.sfx.flip >= 3 && B.sfx.mark >= 2 && B.sfx.confirm >= 1 && B.sfx.leave >= 1, B.sfx);
  ok('draft (Roy 06.12, the Greek cards): face down first, a click before the flip is ignored, all three flip; the confirm sits under the marked card (in its slot); no passive note', B.earlyIgnored && B.flipped && B.goInCard && B.noPassiveNote, B);
  ok('draft: picked by keys (2, Enter, Enter): the second card is hers; the next missed gate follows', B.picked === B.cards?.[1] && B.owns && B.pending1 !== B.pending0 && !!B.next, B);
  ok('no page errors (draft)', !errors.length, errors[0]?.slice(0, 300));
  await ctx.close();
}
{ // online: untouched
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, label: 'online', draw: false });
  const O = await page.evaluate(async () => { const W = await import('/js/weapons.js'); return { cp: Object.keys(W.SKILLS).filter((id) => /^CP-\d{3}$/.test(id)).length, divine: !!__g.divine, hero: __g.hero.skills.filter((id) => /^CP-/.test(id)).length, onBossMove: typeof __g.onBossMove }; });
  console.log(JSON.stringify(O));
  ok('online: no CP skill, no Divine Paths, no boss hook', O.cp === 0 && !O.divine && O.hero === 0 && O.onBossMove === 'undefined', O);
  ok('no page errors (online)', !errors.length, errors[0]?.slice(0, 300));
  await ctx.close();
}
await browser.close(); srv.close?.();
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
