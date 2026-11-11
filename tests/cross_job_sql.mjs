// Roy r37 on a plain local Postgres (tests/sql/pg.mjs: every migration in order, 20261122120000_cross_job_skills.sql among them):
//   * "you can buy skills that aren't your profession's" (r36 made them unbuyable): a warrior's saved kit KEEPS an archer's
//     skill now (and the bar place); learn_job_skill teaches another profession's skill by her standing in THAT profession
//     (job 1 unless she holds it as her second job; then its tier and path), NO_JOB before any profession, TIER_LOW above
//     her standing, QUEST_NEEDED / the fee as before; an archived second job does not count
//   * "make sure you can obtain items that aren't of your job; the goal is a thriving trade": an Epic ('^e'), a Legendary
//     ('^l') and a forged ('f~...') piece pass the trade's offer check (they were TRADE_INVALID), change hands in a whole
//     trade (the SQL and the page's stand-in, js/online/tradedev.js, agree), and go into the account bank and out again
//     (they were BANK_INVALID); a bad id is still refused by both
//   * the migration runs twice (it can be pasted again)
//   PG_USER=pgcross PG_PORT=9793 node tests/cross_job_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { tradeServer } from '../js/online/tradedev.js';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const end = () => { console.log(`CROSS JOB SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'cross_job' });
ok('every migration applies, 20261122120000_cross_job_skills.sql among them (later ones follow in name order)', pg.files.includes('20261122120000_cross_job_skills.sql'), pg.files.slice(-2));
const MIG = new URL('../server/supabase/migrations/20261122120000_cross_job_skills.sql', import.meta.url);
pg.migrate('20261122120000_cross_job_skills.sql');
ok('the migration runs a second time (it can be pasted again)', true);
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(readFileSync(MIG, 'utf8').trim().split('\n').slice(-3).join('\n')));

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world, drachma from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.one(`select public.save_character_world('${id}', '${JSON.stringify(w).replace(/'/g, "''")}'::jsonb, ${row(id).rev})`, uid);
const learn = (id, uid, s) => pg.err(`select public.learn_job_skill('${id}', ${row(id).rev}, '${s}')`, uid);
const SRC = pg.q(`select skill_id || '|' || job || '|' || src || '|' || tier || '|' || coalesce(path, '') || '|' || coalesce(quest, '') || '|' || lvl || '|' || open from private.job_skill_source where sold`).map((l) => { const [id, job, src, tier, path, quest, lvl, open] = l.split('|'); return { id, job, src, tier: +tier, path: path || null, quest: quest || null, lvl: +lvl, open: open === 't' || open === 'true' }; });

// ------------------------------------------------------------------------------------------------ skills
{
  const hall = (j) => SRC.find((x) => x.job === j && x.src === 'hall' && x.tier === 1).id;
  const [hw, ha] = [hall('warrior'), hall('archer')];
  const u = mkU('cj_war'), c = mkC(u, 'Prokne');
  pg.q(`update public.characters set level = 60, drachma = 9000000, active_job = 'warrior', jobs = '{"warrior":{"level":60,"exp":0,"tier":2,"path":null}}' where id = '${c}'`);
  save(c, u, { hero: { jobKit: { warrior: { skills: [hw, ha, 'charge'], slots: [hw, ha, null, null, null, null], ult: null } } } });
  const k = row(c).world.hero.jobKit.warrior;
  ok(`a warrior's saved kit keeps the archer's skill she bought (${ha}) and its bar place (r36 dropped it)`, JSON.stringify(k.skills) === JSON.stringify([hw, ha, 'charge']) && k.slots[1] === ha, k);
  // a priest's skill of job 1 of another profession, with no quest: learnt by a warrior (her standing in the archer's line: job 1)
  const p1 = SRC.find((x) => x.job === 'archer' && x.src === 'priest' && x.tier === 1 && !x.quest && x.open && x.lvl <= 60);
  if (p1) {
    const d0 = row(c).drachma, r = learn(c, u, p1.id);
    ok(`a warrior learns an archer's job-1 priest skill (${p1.id}): no JOB_NOT_ACTIVE any more, the fee is taken`, r === 'NO_ERROR' && row(c).drachma < d0, { r, d0, d1: row(c).drachma });
    ok('... once (SKILL_KNOWN the second time)', learn(c, u, p1.id) === 'SKILL_KNOWN');
  } else ok('(no archer job-1 priest skill without a quest to try)', true);
  const t2 = SRC.find((x) => x.job === 'archer' && x.tier === 2 && x.src !== 'hall' && x.open && x.lvl <= 60);
  ok(`an archer's job-2 skill (${t2?.id}) is above a warrior's standing in the archer's line (job 1): TIER_LOW`, !!t2 && learn(c, u, t2.id) === 'TIER_LOW');
  // the archer as her second job at job 2: its job-2 skill is judged by that (the quest comes next)
  pg.q(`update public.characters set jobs = '{"warrior":{"level":60,"exp":0,"tier":2,"path":null},"archer":{"level":40,"exp":0,"tier":2,"path":null}}' where id = '${c}'`);
  const r2 = learn(c, u, t2.id);
  ok(`with the archer as her second job at job 2, that skill passes the tier (${r2}: the quest or nothing stands in the way)`, ['NO_ERROR', 'QUEST_NEEDED'].includes(r2) && r2 === (t2.quest ? 'QUEST_NEEDED' : 'NO_ERROR'), { r2, quest: t2.quest });
  pg.q(`update public.characters set jobs = '{"warrior":{"level":60,"exp":0,"tier":2,"path":null},"archer":{"level":40,"exp":0,"tier":2,"path":null,"archived":true}}' where id = '${c}'`);
  ok('an archived second job does not count (TIER_LOW again)', learn(c, u, t2.id) === 'TIER_LOW');
  // a mage's path skill: another profession's path is never hers (PATH_INVALID) unless she walks it as her second job
  const mp = SRC.find((x) => x.job === 'mage' && x.path && x.tier === 2 && x.open && x.lvl <= 60);
  if (mp) {
    pg.q(`update public.characters set jobs = '{"warrior":{"level":60,"exp":0,"tier":2,"path":null},"mage":{"level":40,"exp":0,"tier":2,"path":null}}' where id = '${c}'`);
    ok(`a mage's path skill (${mp.id}) with the mage as her second job but no path chosen: PATH_INVALID`, learn(c, u, mp.id) === 'PATH_INVALID');
  }
  // before any profession
  const u2 = mkU('cj_none'), c2 = mkC(u2, 'Iole');
  pg.q(`update public.characters set level = 40, drachma = 9000000 where id = '${c2}'`);
  ok('before any profession: NO_JOB (the first oath pays back other professions\' skills, so none is sold before it)', learn(c2, u2, (p1 || t2).id) === 'NO_JOB');
}

// ------------------------------------------------------------------------------------------------ items: the trade and the bank
{
  const EP = 'set_hoplite_sword@40^e', LG = 'sa_arc_shepherd_bow^l', FG = 'f~xiphos~30~3~ab12';
  ok('the trade\'s offer check takes an Epic, a Legendary and a forged piece (TRADE_INVALID before)', [EP, LG, FG].every((id) => pg.err(`select private.trade_norm('{"i":[["w","${id}",1]]}'::jsonb)`) === 'NO_ERROR'));
  ok('... and still refuses a bad id (a space, a quote, 81 characters)', ['bad id', "a'b", 'x'.repeat(81)].every((id) => pg.err(`select private.trade_norm('${JSON.stringify({ i: [['w', id, 1]] }).replace(/'/g, "''")}'::jsonb)`) === 'TRADE_INVALID'));
  const ua = mkU('cj_ta'), ub = mkU('cj_tb'), A = mkC(ua, 'Alkmene'), B = mkC(ub, 'Bias');
  const WA = { hero: { weapon: 'village_blade', weapons: ['village_blade', EP, LG], items: {}, gear: { body: 'val_dress' }, gearOwned: ['val_dress'], spare: {}, newWeapons: [], newGear: [] } };
  const WB = { hero: { weapon: 'village_spear', weapons: ['village_spear', FG], items: {}, gear: { body: 'battle_dress' }, gearOwned: ['battle_dress'], spare: {}, newWeapons: [], newGear: [] } };
  pg.q(`update public.characters set world = '${JSON.stringify(WA)}'::jsonb, drachma = 1000, rev = 3 where id = '${A}'`);
  pg.q(`update public.characters set world = '${JSON.stringify(WB)}'::jsonb, drachma = 1000, rev = 3 where id = '${B}'`);
  const S = tradeServer();
  S.addCharacter(A, { account: ua, rev: 3, drachma: 1000, world: WA }); S.addCharacter(B, { account: ub, rev: 3, drachma: 1000, world: WB });
  const T = '00000000-0000-4000-8000-000000000377', mineA = { i: [['w', EP, 1], ['w', LG, 1]] }, mineB = { d: 300, i: [['w', FG, 1]] };
  const call = (acc, me, w, m, t, rev) => {
    let a; try { a = JSON.parse(pg.one(`select public.trade_confirm('${me}'::uuid, '${T}'::uuid, '${w}'::uuid, '${JSON.stringify(m)}'::jsonb, '${JSON.stringify(t)}'::jsonb, ${rev})::text`, acc)); } catch (e) { const x = String(e.stderr || e.message).match(/ERROR:\s+([A-Z_]+)/); a = { error: x ? x[1] : String(e.message).slice(0, 120) }; }
    let b; try { b = S.rpc(acc, 'trade_confirm', { p_char: me, p_trade: T, p_with: w, p_mine: m, p_theirs: t, p_rev: rev }); } catch (e) { b = { error: e.code || e.message }; }
    return [a, b];
  };
  const [a1, b1] = call(ua, A, B, mineA, mineB, 3);
  ok('A offers her Epic sword and Legendary bow for B\'s forged blade and 300 drachmas: open, waiting for B (SQL and stand-in)', a1.state === 'open' && a1.waiting && b1.state === 'open' && b1.waiting, { a1, b1 });
  const [a2, b2] = call(ub, B, A, mineB, mineA, 3);
  ok('B confirms the same: done (SQL and stand-in)', a2.state === 'done' && b2.state === 'done', { a2, b2 });
  const ha = row(A).world.hero, hb = row(B).world.hero;
  ok('A now holds the forged blade, B the Epic sword and the Legendary bow', ha.weapons.includes(FG) && !ha.weapons.includes(EP) && !ha.weapons.includes(LG) && hb.weapons.includes(EP) && hb.weapons.includes(LG) && !hb.weapons.includes(FG), { a: ha.weapons, b: hb.weapons });
  ok('the stand-in\'s rows agree', JSON.stringify(S.chars.get(B).world.hero.weapons.slice().sort()) === JSON.stringify(hb.weapons.slice().sort()));
  // the bank: the account's slots take the Legendary bow and give it back
  const rev = (c) => row(c).rev, J = (u, sql) => JSON.parse(pg.one(sql, u));
  let r = J(ub, `select public.bank_deposit('${B}', 'w', '${LG}', 1, ${rev(B)})`);
  ok('the bank takes the Legendary bow (BANK_INVALID before)', r.bank.items.some((x) => x.id === LG) && !row(B).world.hero.weapons.includes(LG), r.bank);
  r = J(ub, `select public.bank_withdraw('${B}', 'w', '${LG}', 1, ${rev(B)})`);
  ok('... and gives it back', !r.bank.items.some((x) => x.id === LG) && row(B).world.hero.weapons.includes(LG));
  ok('the bank still refuses a bad id', pg.err(`select public.bank_deposit('${B}', 'w', 'bad id', 1, ${rev(B)})`, ub) === 'BANK_INVALID');
}
end();
