// Roy 2.11: "Quests need to give more EXP; it makes no sense that a quest gives 100 EXP when a monster gives 20. It needs
// proportions. Up to level 10, there should be 150% EXP." (js/pacing.js questExp / expBoost, js/quests.js settle, js/main.js
// giveExp, js/ui.js the EXP bar's tooltip, server/supabase/migrations/20261120140000_quest_exp_low_boost.sql, PROGRESSION.md)
//   formula  questExp = effort x (expFor(L) + 40 killExp(L)): every level's default quest is worth 18+ on-level kills and at
//            least its old share of the bar; the boost is x1.2 up to level 10 (Roy 07.11: was x1.5) and x1 from 11; the doc says so
//   game     in the real game (headless Chromium), campaign and online: every quest's EXP is questExp(lvl, expMul) (x1.5
//            online, the jobs' quests too); giveExp pays x1.2 at level 10 and x1 at 11 (kills and quests alike: one path);
//            the EXP bar's tooltip has the +20% note at level 10 and under (he / en / es) and not above; the server's EXP
//            bucket (CAP 5.25 x need(L + 20), 20261121120000) takes two of the richest quests she may hold handed in together, at every level
//   levels   Roy 2.11 ("change the quests so they fit ONLINE, only online"): online, a side quest's level is its giver's area
//            level (online/levels.js ANCHORS) + up to 5 for a harder errand of that giver, at least the area it sends her to
//            fight in and at least what it follows (online/questlevels.js), and can be taken 3 levels under that (never under 1); in the game every online side quest's lvl and
//            EXP (questExp at that level x1.5) are that, the campaign's are the source's own and the jobs' are untouched
//   sql      on a plain local Postgres (tests/sql/pg.mjs; skipped without one): exp_level_boost, the new CAP, the EXP log
//            without the boost at level 10 and under and whole above it, a report of quest EXP at level 5 accepted
//   PORT=10460 node tests/quest_exp.mjs [formula] [levels] [game] [sql]
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, ok, tally } from './jobs_testkit.mjs';

const args = process.argv.slice(2), want = (s) => !args.length || args.includes(s);
const P = await import(path.join(ROOT, 'js/pacing.js'));
const { questExp, expBoost, expFor, killExp, QUEST_KILLS, LOW_BOOST, LOW_BOOST_MAX } = P;
const LV = [1, 2, 3, 5, 8, 10, 11, 15, 20, 30, 50, 100, 200, 299];

if (want('formula')) {
  ok('formula: questExp(L, e) = round(e x (expFor(L) + 40 killExp(L)))', QUEST_KILLS === 40 && LV.every((L) => [.45, .6, 1, 2].every((e) => questExp(L, e) === Math.round(e * (expFor(L) + 40 * killExp(L))))));
  ok('formula: the default effort is .45', questExp(7) === questExp(7, .45));
  const kills = LV.map((L) => questExp(L) / killExp(L));
  ok('formula: a default quest is worth 18+ on-level kills at every level (before: 1.7 at level 1)', kills.every((k) => k >= 18), kills.map((k) => k.toFixed(1)));
  ok('formula: and never less than its old share of the bar (.45 x expFor)', LV.every((L) => questExp(L) >= .45 * expFor(L)));
  ok('formula: it grows with the level', Array.from({ length: 298 }, (_, i) => i + 1).every((L) => questExp(L + 1) > questExp(L)));
  ok('formula: past level 50 the bar dominates (the kills add at most ~11%)', [50, 100, 200, 299].every((L) => questExp(L) / (.45 * expFor(L)) < 1.12));
  ok('boost: x1.2 at levels 1-10, x1 from 11 (Roy 07.11: 120%, was 150%)', LOW_BOOST === 1.2 && LOW_BOOST_MAX === 10 && [1, 5, 10].every((L) => expBoost(L) === 1.2) && [11, 50, 300].every((L) => expBoost(L) === 1));
  const doc = await readFile(path.join(ROOT, 'PROGRESSION.md'), 'utf8');
  ok('doc: PROGRESSION.md explains the quest formula and the boost', /Quest EXP/.test(doc) && /40/.test(doc) && /level 10/i.test(doc) && /20261120140000_quest_exp_low_boost/.test(doc));
  for (const L of [1, 3, 5, 10, 20, 50, 100]) {
    const old = Math.round(expFor(L) * .45), now = questExp(L);
    console.log(`      L${L}: kill ${killExp(L)}, default quest ${old} (${(old / killExp(L)).toFixed(1)} kills) -> ${now} (${(now / killExp(L)).toFixed(1)} kills)`);
  }
}

// the side quests as the source writes them (id, giver place, campaign level, after, the places of their fights): the
// campaign's levels, read without a browser
const SRC = await readFile(path.join(ROOT, 'js/quests.js'), 'utf8');
const SIDE = [...SRC.matchAll(/id: '(q_\w+)',(?: ext: true,)? giver: \{ place: '(\w+)', role: '\w+' \}, lvl: (\d+)(?:, after: \[([^\]]*)\])?/g)].map((m) => {
  const i = SRC.indexOf(`id: '${m[1]}'`), j = SRC.indexOf('\n  },', i);
  return { id: m[1], giver: { place: m[2] }, lvl: +m[3], after: m[4] ? [...m[4].matchAll(/'(\w+)'/g)].map((x) => x[1]) : [],
    steps: [...SRC.slice(i, j).matchAll(/\{ k: '(\w+)'[^{}]*?at: '(\w+)'/g)].map((x) => ({ k: x[1], at: x[2] })) };
});
const QL = await import(path.join(ROOT, 'js/online/questlevels.js'));
const { ANCHORS } = await import(path.join(ROOT, 'js/online/levels.js'));
const OLV = QL.onlineQuestLevels(SIDE);

if (want('levels')) {
  ok(`levels: the source has the side quests (${SIDE.length})`, SIDE.length >= 80);
  const anch = SIDE.filter((q) => ANCHORS[q.giver.place] != null);
  ok('levels: every side quest\'s giver place has an online area level but the giants (their own level-50 fight)', SIDE.filter((q) => ANCHORS[q.giver.place] == null).map((q) => q.id).join() === 'q_giants');
  ok('levels: online, a side quest is never under its giver\'s area level', anch.every((q) => OLV[q.id] >= ANCHORS[q.giver.place]));
  ok('levels: ... nor under the area it sends her to fight in', anch.every((q) => OLV[q.id] >= QL.fightArea(q)));
  ok('levels: ... nor under a quest it follows', SIDE.every((q) => q.after.every((a) => OLV[q.id] >= OLV[a])));
  const loose = anch.filter((q) => OLV[q.id] > ANCHORS[q.giver.place] + QL.ONLINE_STEP_MAX && OLV[q.id] > QL.fightArea(q) && !q.after.some((a) => OLV[a] === OLV[q.id]));
  ok('levels: ... and at most 5 over it otherwise', QL.ONLINE_STEP_MAX === 5 && loose.length === 0, loose.map((q) => q.id));
  ok('levels: the easiest quest of each giver place is exactly that place\'s area level (when nothing lifts it)', ['q_boars', 'q_smith', 'q_nets', 'q_hermes', 'q_moly', 'q_amazons', 'q_sun', 'q_wool', 'q_feathers', 'q_scales'].every((id) => OLV[id] === ANCHORS[SIDE.find((q) => q.id === id).giver.place]));
  ok('levels: the Athens smith\'s quest is Athens\' level online (8, was 3)', SIDE.find((q) => q.id === 'q_smith').lvl === 3 && OLV.q_smith === 8 && ANCHORS.athenai === 8);
  ok('levels: Zeus\'s trial (cyclopes at Olympus) is Olympus\' level, and the chain after it never under it', OLV.q_zeus === ANCHORS.olympus && ['q_inferno', 'q_gaia', 'q_void'].every((id) => OLV[id] >= OLV.q_zeus));
  ok('levels: the giants keep their 50', OLV.q_giants === 50);
  ok('levels: online a re-levelled quest can be taken 3 levels under its level, never under 1 (Elaia\'s first quest, level 4: at 1)', QL.ONLINE_TAKE_UNDER === 3 && QL.takeLevel(OLV.q_boars) === 1 && QL.takeLevel(1) === 1 && QL.takeLevel(OLV.q_smith) === 5 && QL.takeLevel(275) === 272);
  for (const id of ['q_boars', 'q_smith', 'q_nets', 'q_hermes', 'q_sun', 'q_sparta', 'q_feathers', 'q_cyclops', 'q_poem']) {
    const q = SIDE.find((x) => x.id === id), A = ANCHORS[q.giver.place], e = .45;
    console.log(`      ${id} (${q.giver.place}, area ${A}, a kill there ${killExp(A)}): level ${q.lvl} -> ${OLV[id]}, EXP online ${Math.round(questExp(q.lvl, e) * 1.5)} -> ${Math.round(questExp(OLV[id], e) * 1.5)}`);
  }
}

if (want('game')) {
  const { serve, browserUp, openGame, quiet } = await import('./jobs_testkit.mjs');
  const PORT = +(process.env.PORT || 10460);
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    for (const mode of ['campaign', 'online']) {
      const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 10, label: mode });
      await quiet(page);
      const r = await page.evaluate(async () => {
        const g = __g, Q = await import('/js/quests.js'), Pc = await import('/js/pacing.js'), M = await import('/js/mode.js');
        const mul = M.isOnline() ? Q.ONLINE_QUEST_EXP : 1;
        // the take gate (online: 3 under the quest's level, never under 1; the campaign: its level), and the scroll's lock
        const QS = g.quests, H0 = g.hero.level, gate = (id, lv) => { g.hero.level = lv; const r = [QS.canTake(id), QS.offerLevel(Q.QUESTS.find((q) => q.id === id))]; return r; };
        const take = { boars1: gate('q_boars', 1), smith5: gate('q_smith', 5), smith4: gate('q_smith', 4), sun36: gate('q_sun', 36), sun33: gate('q_sun', 33), boarsAt: Q.QUESTS.find((q) => q.id === 'q_boars').takeLvl ?? null, giants: Q.QUESTS.find((q) => q.id === 'q_giants').takeLvl ?? null, jobs: Q.QUESTS.filter((q) => q.jobs && q.takeLvl != null).length, s3: gate('q_smith', 3), s2: gate('q_smith', 2) };
        g.hero.level = H0;
        const bad = Q.QUESTS.filter((q) => q.reward.exp !== (q.noExp ? 0 : Math.round(Pc.questExp(q.lvl, q.expMul || .45) * mul))).map((q) => [q.id, q.lvl, q.reward.exp]); // (q.noExp: the campaign's story side quests give none, Roy 05.12, sidequests.js)
        const rows = Q.QUESTS.map((q) => [q.id, q.lvl, q.reward.exp, q.jobs || /^q_(job|ult)_/.test(q.id) ? 1 : 0, q.lvlCampaign ?? null]);
        const H = g.hero, pot = g.expMult; g.expMult = () => 1; const se = H.stats.exp; H.stats.exp = 0;
        const gain = (lv) => { H.level = lv; H.exp = 0; g.giveExp(1000, null); return H.level === lv ? H.exp : -1; };
        const tip = () => { g.ui.setStats({ level: H.level, exp: H.exp + 1, expNext: H.expNext }); return document.querySelector('#hud .bar.exp')?.getAttribute('title') || ''; };
        const at10 = gain(10), t10 = tip(), at11 = gain(11), t11 = tip(), at3 = (H.level = 3, H.exp = 0, g.giveExp(10, null), H.exp);
        g.expMult = pot; H.stats.exp = se; H.level = 10; H.exp = 0;
        const eff = Object.fromEntries(Q.QUESTS.map((q) => [q.id, q.expMul || .45]));
        const LV = await import('/js/online/levels.js'), T = await import('/js/terrain.js');
        // the land round each giver place (its centre and 16 bearings x 100 / 250 / 400 m): the levels its monsters are made at (onlineLevelAt)
        const ring = (P) => { const v = []; for (let a = 0; a < 16; a++) for (const d of [0, 100, 250, 400]) { const x = P.x + Math.sin(a * Math.PI / 8) * d, z = P.z + Math.cos(a * Math.PI / 8) * d; if (T.heightAt(x, z) > 1) v.push(g.onlineLevels.level(x, z)); } v.sort((a, b) => a - b); return [v[0], v[v.length >> 1], v[v.length - 1]]; };
        const areaGap = M.isOnline() ? [...new Set(Q.QUESTS.filter((q) => !q.jobs).map((q) => q.giver?.place))].filter((p) => LV.ANCHORS[p] != null && T.PLACES[p]?.x != null).map((p) => [p, LV.ANCHORS[p], ring(T.PLACES[p])]) : [];
        return { n: Q.QUESTS.length, bad, rows, eff, areaGap, take, at10, at11, at3, t10, t11, online: M.isOnline() };
      });
      ok(`${mode}: every quest's EXP is questExp(lvl, expMul)${mode === 'online' ? ' x1.5' : ''} (${r.n} quests${r.online ? ', the jobs\' too' : ''})`, r.n > 80 && r.bad.length === 0, r.bad.slice(0, 5));
      // Roy 2.11: online, a side quest is levelled by its giver's area (online/questlevels.js); the campaign as written
      const side = r.rows.filter((q) => SIDE.some((x) => x.id === q[0])), src = (id) => SIDE.find((x) => x.id === id).lvl;
      const tk = r.take;
      if (mode === 'campaign') ok('campaign: a quest is taken at its own level (the smith\'s at 3, not 2), no take level', tk.s3[0] && !tk.s2[0] && tk.boars1[0] && tk.boarsAt === null && tk.s3[1] === 3, tk);
      else ok('online: Elaia\'s first quest (level 4) can be taken at level 1; the smith\'s (8) at 5 not 4; the Sun\'s (37) at 34 (36 yes, 33 no); the scroll is open at its recommended level; not the giants\' nor the jobs\'', tk.boars1[0] && tk.boars1[1] === 4 && tk.boarsAt === 1 && tk.smith5[0] && tk.smith5[1] === 8 && !tk.smith4[0] && tk.smith4[1] === 4 && tk.sun36[0] && !tk.sun33[0] && tk.giants === null && tk.jobs === 0, tk);
      if (mode === 'campaign') ok('campaign: every side quest keeps the level the source gives it (and no online level)', side.length === SIDE.length && side.every((q) => q[1] === src(q[0]) && q[4] === null), side.filter((q) => q[1] !== src(q[0])).slice(0, 4));
      else {
        ok('online: every side quest\'s level is its giver\'s area level (online/questlevels.js), its campaign level kept aside', side.length === SIDE.length && side.every((q) => q[1] === OLV[q[0]] && q[4] === src(q[0])), side.filter((q) => q[1] !== OLV[q[0]]).slice(0, 4));
        ok('online: a side quest\'s EXP is questExp at its giver\'s area level x1.5 (e.g. the Athens smith\'s: questExp(8))', side.every((q) => q[2] === Math.round(questExp(OLV[q[0]], r.eff[q[0]]) * 1.5)) && side.find((q) => q[0] === 'q_smith')[2] === Math.round(questExp(8) * 1.5));
        const jobs = r.rows.filter((q) => q[3]);
        ok(`online: the jobs' quests keep their own levels (${jobs.length})`, jobs.length > 0 && jobs.every((q) => q[4] === null));
        ok(`online: the anchor quests.js uses is a level of the land round each giver place (onlineLevelAt within 400 m, ${r.areaGap.length} places), and within 3 of its median for 90% of them`, r.areaGap.length > 30 && r.areaGap.every(([, a, [lo, , hi]]) => a >= lo && a <= hi) && r.areaGap.filter(([, a, [, md]]) => Math.abs(a - md) <= 3).length >= .9 * r.areaGap.length, r.areaGap.filter(([, a, [, md]]) => Math.abs(a - md) > 3));
      }
      ok(`${mode}: 1,000 EXP at level 10 gives 840 (x .7 x 1.2), at level 11 gives 700`, r.at10 === 840 && r.at11 === 700, { at10: r.at10, at11: r.at11 });
      ok(`${mode}: 10 EXP at level 3 gives 8 (x .7 x 1.2, rounded)`, r.at3 === 8, r.at3);
      ok(`${mode}: the EXP bar's tooltip says +20% EXP until level 10 at level 10, not at 11`, /\+20% EXP until level 10/.test(r.t10) && !/\+20%/.test(r.t11), { t10: r.t10, t11: r.t11 });
      if (mode === 'online') {
        // the bucket: two of the richest quests she may hold handed in together (gear +20%, no potion), at the level she takes
        // them (a plain quest up to 10 levels over her: online/balance's rule; a job's quest at its own level)
        const gainOf = (e, L) => Math.round(e * P.EXP_RATE * 1.2 * expBoost(L)), cap = (L) => 5.25 * expFor(Math.min(299, L + 20));
        const atL = (l, j) => (j ? l : Math.max(1, l - 10)), plain = r.rows.filter((q) => !q[3]);
        const two = ([, l, e, j]) => { const L = atL(l, j); return j ? gainOf(e, L) + Math.max(0, ...plain.filter((q) => atL(q[1], 0) <= l).map((q) => gainOf(q[2], L))) : 2 * gainOf(e, L); };
        const over = r.rows.filter((q) => two(q) > cap(atL(q[1], q[3])));
        const worst = r.rows.map((q) => ({ id: q[0], ratio: +(two(q) / cap(atL(q[1], q[3]))).toFixed(3) })).sort((a, b) => b.ratio - a.ratio)[0];
        ok('online: two of the richest quests handed in at once (x1.5 boost and gear counted) always fit CAP 5.25 x need(L + 20) (20261121120000: the online levels\' Void at 275 needs it)', over.length === 0, { over: over.map((q) => q[0]).slice(0, 5), worst });
        for (const lang of ['he', 'es']) {
          const p2 = await ctx.newPage();
          await p2.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=${lang}&mode=online&lvl=4&story=ch2&place=elaia&hour=11`, { waitUntil: 'domcontentloaded', timeout: 120000 });
          await p2.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
          const t = await p2.evaluate(() => { const H = __g.hero; __g.ui.setStats({ level: H.level, exp: H.exp + 1, expNext: H.expNext }); return document.querySelector('#hud .bar.exp')?.getAttribute('title') || ''; });
          ok(`online ${lang}: the tooltip's note is in ${lang}`, lang === 'he' ? /\+20% EXP עד רמה 10/.test(t) : /\+20% de EXP hasta el nivel 10/.test(t), t);
          await p2.close();
        }
      }
      ok(`${mode}: no page errors`, errors.length === 0, errors.slice(0, 2));
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
}

if (want('sql')) {
  const { startPg, pgAvailable } = await import('./sql/pg.mjs');
  if (!pgAvailable()) console.log('SKIP  sql: no local Postgres');
  else {
    const pg = await startPg({ db: process.env.PG_DB || 'quest_exp' });
    try {
      ok('sql: exp_level_boost is 1.2 at 1 and 10 (20261129120000_exp_low_boost_120.sql; was 1.5), 1 at 11 and 300', ['1', '10'].every((L) => +pg.one(`select private.exp_level_boost(${L})`) === 1.2) && ['11', '300'].every((L) => +pg.one(`select private.exp_level_boost(${L})`) === 1));
      ok('sql: CAP is 5.25 x need(L + 20) (was 4.5, then 5), RATE 5 x killExp(L + 20), the boost not in them', [1, 10, 11, 150, 280].every((L) => +pg.one(`select private.progress_cap(${L})`) === 5.25 * expFor(Math.min(299, L + 20)) && +pg.one(`select private.progress_rate(${L})`) === 5 * killExp(L + 20)));
      const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
      const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
      const logged = (c) => +pg.one(`select coalesce(sum(gain), 0) from private.ac_exp_log where character_id = '${c}'`);
      const ua = user('qx_alkmene'), ca = mk(ua, 'Alkmene');
      // level 1 -> 5 and 200 into it: a quest's lump at x1.2; logged / 1.2
      const tot5 = expFor(1) + expFor(2) + expFor(3) + expFor(4) + 200;
      ok('sql: a level-1 report of a boosted quest lump (to level 5) is accepted', pg.err(`select public.report_progress('${ca}', 5, 200, 60)`, ua) === 'NO_ERROR' && +pg.one(`select level from public.characters where id = '${ca}'`) === 5);
      ok('sql: the EXP log keeps it without the boost (gain / 1.2)', Math.abs(logged(ca) - tot5 / 1.2) < .01, { logged: logged(ca), want: tot5 / 1.2 });
      const ub = user('qx_bias'), cb = mk(ub, 'Bias');
      pg.q(`update public.characters set level = 11, exp = 0 where id = '${cb}'`);
      ok('sql: at level 11 the gain is logged whole', pg.err(`select public.report_progress('${cb}', 11, 900, 60)`, ub) === 'NO_ERROR' && logged(cb) === 900, logged(cb));
      ok('sql: no exp_rate / exp_blatant flag for either', +pg.one(`select count(*) from private.anticheat_flags where character_id in ('${ca}', '${cb}') and kind in ('exp_rate', 'exp_blatant')`) === 0);
    } catch (e) { ok('sql: ran to the end', false, String(e.stack || e).slice(0, 600)); }
    pg.stop?.();
  }
}
const { pass, fail } = tally();
console.log(`QUEST EXP: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
