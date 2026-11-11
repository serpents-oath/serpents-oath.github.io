// BETA ONLINE reward budgets (Roy 11.11, branch logic94; server/supabase/migrations/20261211140000_reward_budgets.sql,
// Documentation/SECURITY_AUDIT.md) on a plain local Postgres (tests/sql/pg.mjs: every migration in order):
//   setup    setup.sql is up to date; the migration runs twice; private.item_base_level is tools/item_base_levels.mjs's rows
//   honest   at every level the hour's EXP / drachma budget is above the fastest honest hour the game's own numbers allow
//            (js/pacing.js: 1,000 kills an hour of level L+5 with every multiplier stacked + two effort-2 quests with the
//            potion; js/rpg.js lootFor coins, 30 sales) and a play of honest-sized reports is never cut
//   exp      reports inside the per-report bucket but past the hour's budget: the rest refused (level kept at the budget),
//            exp_budget (medium) alerts the GMs, no ban; a dungeon's EXP paid by the server makes room
//   drachma  a purse jump past the budget: the excess dropped (not held), drachma_budget, no ban; a dungeon's coins owed
//            (an unclaimed grant) are never dropped
//   items    a save past the item bucket keeps only what fits (item_budget); past the kit bucket the extra pieces come off
//   dungeon  4 rewarded runs of one dungeon an hour, then REWARD_CAP (another dungeon still pays); dungeon_ack refuses a gear
//            id with no level, of another grade or outside the loot table's levels, takes a catalog id at its base level
//   refund   job_refund: a character made after the cutoff gets nothing for kit-only skills, a learnt skill's fee at most;
//            an older one as before
//   witness  a witness 'ban' rule only alerts; admin_anticheat_confirm (GM only) bans
//   potion   exp_potion_boost: no potion in the saved satchel -> NO_POTION, no time; one potion -> 30 minutes, one fewer saved;
//            a re-sync of a running window uses none
//   PG_USER=pgl94 PG_PORT=9899 node tests/reward_budget_sql.mjs
// Prints one line per check and "REWARD BUDGET SQL: n passed, m failed"; exits 1 on any failure.
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expFor, killExp, questExp } from '../js/pacing.js';
import { itemBaseRows, itemBaseSql } from '../tools/item_base_levels.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIG = '20261211140000_reward_budgets.sql';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const done = () => { console.log(`REWARD BUDGET SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); ok('setup.sql is up to date', true); }
catch { ok('setup.sql is up to date', false, 'run node server/supabase/make-setup.mjs'); }
const src = readFileSync(path.join(ROOT, 'server/supabase/migrations', MIG), 'utf8');
const between = (tag) => src.slice(src.indexOf(`-- ${tag}:begin`) + `-- ${tag}:begin`.length, src.indexOf(`-- ${tag}:end`)).trim().replace(/;$/, '');
ok('private.item_base_level holds the game\'s item levels (tools/item_base_levels.mjs)', between('item_base_level') === itemBaseSql(await itemBaseRows()).trim());
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }

const pg = await startPg({ db: 'reward_budget' });
ok('the migration is in the run', pg.files.includes(MIG));
try { pg.migrate(MIG); ok('the migration runs a second time', true); } catch (e) { ok('the migration runs a second time', false, String(e.stderr || e).slice(0, 300)); }
const err = (sql, uid) => { try { pg.q(sql, uid); return 'NO_ERROR'; } catch (e) { const m = String(e.stderr || e).match(/ERROR:\s+([A-Z_]+)/); return m ? m[1] : String(e.stderr || e).slice(0, 200); } };
const J = (s) => JSON.parse(s);
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
let nu = 0;
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const char = (uid, name) => pg.one(`select (public.create_character('${name}', '${LOOK}'::jsonb)).id`, uid);
const fresh = (name) => { const u = user(name.toLowerCase() + (nu++)); return { u, c: char(u, name) }; };
const flags = (c, kind) => pg.q(`select severity from private.anticheat_flags where character_id = '${c}' and kind = '${kind}' order by id`);
const banned = (u) => pg.one(`select private.ac_kicked_uid('${u}')`) === 't';
const setLevel = (c, L, d = 0) => pg.q(`update public.characters set level = ${L}, exp = 0, drachma = ${d} where id = '${c}'`);
const full = (c) => pg.q(`update private.character_progress set at = now() - interval '2 hours' where character_id = '${c}'`); // (the per-report bucket full again)
const need = (L) => +pg.one(`select need from private.exp_curve where level = ${L}`);
const hour = (k, L) => +pg.one(`select private.rw_hour('${k}', ${L})`);

// ---- honest: the fastest honest hour stays under the hour's budget at every level
const price = (x) => Math.max(5, Math.round((20 + 25 * x + 0.45 * x * x) / 5) * 5);
let worstX = 0, worstD = 0;
for (let L = 1; L < 300; L += 7) {
  const kills = 1000 * killExp(Math.min(300, L + 5)) * 0.7 * 2 * 1.3 * 1.4 * 1.2 * 1.2; // EXP_RATE, potion, night, kill growth, gear, low boost
  const quests = 2 * questExp(Math.min(300, L + 5), 2) * 1.5 * 0.7 * 2 * 1.2;          // two effort-2 quests, online x1.5, potion, gear
  worstX = Math.max(worstX, (kills + quests) / hour('exp', L));
  const coins = 1000 * 0.6 * (2 + 1.2 * (L + 5)) * 1.5 * 1.5;                             // 60% drop, online x1.5, elites / luck x1.5
  const sales = 30 * price(L + 5) * 0.75;                                                // 30 level-(L+5) pieces at half price x1.5
  worstD = Math.max(worstD, (coins + sales) / hour('dr', L));
}
ok('EXP: the fastest honest hour is under the hour\'s budget at every level (worst share)', worstX < 1, worstX.toFixed(2));
ok('drachmas: the same', worstD < 1, worstD.toFixed(2));
{
  // an honest hour of reports, level 30: one a minute, each ~1/60 of the alert line's hour (4,800 kills at 30 an hour ... no: 1,000)
  const { u, c } = fresh('Honesta'); setLevel(c, 30);
  pg.q(`select public.report_progress('${c}', 30, 0, 0)`, u);
  let L = 30, e = 0, cut = 0;
  for (let m = 0; m < 60; m++) {
    e += Math.round(1000 * killExp(30) * 0.7 * 2 / 60);
    while (e >= need(L)) { e -= need(L); L++; }
    pg.q(`update private.character_progress set at = now() - interval '60 seconds' where character_id = '${c}'`);
    pg.q(`update private.reward_ledger set at = at - interval '60 seconds' where character_id = '${c}'`);
    const r = J(pg.one(`select public.report_progress('${c}', ${L}, ${e}, 60)`, u));
    cut += +r.exp_rejected || 0;
  }
  ok('an hour of honest reports (1,000 on-level kills with the potion): nothing cut, no flag', cut === 0 && flags(c, 'exp_budget').length === 0, { cut, L });
}

// ---- exp: past the hour's budget
{
  const { u, c } = fresh('Kerdon'); setLevel(c, 30);
  pg.q(`select public.report_progress('${c}', 30, 0, 0)`, u);
  let L = 30, last = null, n = 0;
  while (n < 12) {
    full(c);
    const cap = +pg.one(`select private.progress_cap(${L})`);
    const tot = +pg.one(`select cum from private.exp_curve where level = ${L}`) + Math.floor(cap * 0.95);
    const to = J(pg.one(`select row_to_json(a) from private.add_exp(1, 0, ${tot}) a`));
    last = J(pg.one(`select public.report_progress('${c}', ${to.level}, ${to.exp}, 60)`, u));
    n++;
    if (last.exp_rejected > 0) break;
    L = last.level;
  }
  const H = hour('exp', L); // (the budget at the level she had when it ran out)
  const gained = +pg.one(`select sum(amount) from private.reward_ledger where character_id = '${c}' and kind = 'exp'`);
  ok('reports inside the bucket but past the hour\'s budget: the rest refused (exp_rejected), the level kept below the report', last.exp_rejected > 0 && n > 1, { n, rej: last.exp_rejected, level: last.level });
  ok('...the EXP taken in the hour is the budget (to the point)', Math.abs(gained - H) <= 1, { gained, H });
  ok('...exp_budget (medium): an alert, not a ban', JSON.stringify(flags(c, 'exp_budget')) === '["medium"]' && !banned(u));
  full(c);
  const L2 = last.level;
  // (the budget is her level's: a higher level has a larger one, so the next report may take only what the new level adds)
  const big = J(pg.one(`select row_to_json(a) from private.add_exp(${L2}, 0, floor(private.progress_cap(${L2}) * 0.95)::bigint) a`));
  const nx = J(pg.one(`select public.report_progress('${c}', ${big.level}, ${big.exp}, 60)`, u));
  const sumNow = +pg.one(`select sum(amount) from private.reward_ledger where character_id = '${c}' and kind = 'exp'`);
  ok('...a forged report right after: cut again; what she took in the hour never exceeds her level\'s hour budget', nx.exp_rejected > 0 && nx.level < big.level && sumNow <= hour('exp', L2) + 1, { level: nx.level, sumNow, hb: hour('exp', L2) });
  pg.q(`insert into private.reward_ledger (character_id, kind, amount, src) values ('${c}', 'exp_srv', ${need(L2 + 10) * 2}, 'dungeon')`);
  full(c);
  const L3 = nx.level;
  ok('...a payout of the server (a dungeon\'s EXP) makes room again', J(pg.one(`select public.report_progress('${c}', ${L3 + 1}, 0, 60)`, u)).level === L3 + 1);
  pg.q(`update private.reward_ledger set at = at - interval '61 minutes' where character_id = '${c}'`); full(c);
  ok('...an hour later the budget is back', J(pg.one(`select public.report_progress('${c}', ${L3 + 2}, 0, 60)`, u)).level === L3 + 2);
}
{
  const { u, c } = fresh('Admeta'); setLevel(c, 30); pg.makeAdmin(u, c);
  pg.q(`select public.report_progress('${c}', 30, 0, 0)`, u);
  ok('an unlocked ADMIN is not budgeted', J(pg.one(`select public.report_progress('${c}', 120, 0, 60)`, u)).level === 120 && flags(c, 'exp_budget').length === 0);
}

// ---- drachmas
{
  const { u, c } = fresh('Plutis'); setLevel(c, 20, 100);
  const S = '11111111-1111-4111-8111-111111111111';
  const D = hour('dr', 20);
  let purse = 100, base = 100, rej = 0, n = 0, r;
  pg.q(`select public.report_progress('${c}', 20, 0, 0, ${purse}, ${base}, '${S}')`, u);
  while (n < 40 && !rej) {
    full(c); n++;
    purse += 30000;
    r = J(pg.one(`select public.report_progress('${c}', 20, 0, 60, ${purse}, ${base}, '${S}')`, u));
    rej = +r.drachma_rejected || 0;
    purse = r.drachma + (r.drachma_held || 0); base = r.drachma; // (what the page does with the answer: progress.js)
  }
  const got = +pg.one(`select sum(amount) from private.reward_ledger where character_id = '${c}' and kind = 'dr'`);
  // (the per-report bucket still holds part back for later, as before: held + paid is what the budget let through)
  ok('purse jumps past the hour\'s drachma budget: the excess dropped (drachma_rejected)', rej > 0, { n, rej, held: r.drachma_held });
  ok('...paid + still held is exactly the budget; the page\'s purse comes back to that', Math.abs(got + (r.drachma_held || 0) - D) <= 1 && r.drachma === 100 + got && purse === 100 + got + (r.drachma_held || 0), { got, held: r.drachma_held, D, purse });
  ok('...drachma_budget (medium), no ban', JSON.stringify(flags(c, 'drachma_budget')) === '["medium"]' && !banned(u));
  pg.q(`insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values ('${u}', '${c}', 'drachma', 2500, 2500, 'satchel')`);
  full(c);
  r = J(pg.one(`select public.report_progress('${c}', 20, 0, 60, ${base + 2500}, ${base}, '${S}')`, u));
  ok('...a dungeon\'s coins still owed to her are never dropped (paid from the grant)', r.drachma === base + 2500 && !(+r.drachma_rejected), r);
}

// ---- items and kit
{
  const { u, c } = fresh('Skeuos');
  const rev = () => +pg.one(`select rev from public.characters where id = '${c}'`);
  const save = (hero) => pg.one(`select public.save_character_world('${c}', '${JSON.stringify({ hero })}'::jsonb, ${rev()})`, u);
  const w = () => J(pg.one(`select (world -> 'hero')::text from public.characters where id = '${c}'`));
  pg.q(`update public.characters set world = '{"hero":{"items":{}}}'::jsonb where id = '${c}'`);
  save({ items: { potion_hp: 1 } });
  save({ items: { potion_hp: 2501 } });
  ok('a save of 2,500 new units is kept whole', w().items.potion_hp === 2501 && flags(c, 'item_budget').length === 0);
  save({ items: { potion_hp: 2501, wolf_pelt: 20000 } });
  const kept = w().items.wolf_pelt;
  ok('20,000 more at once: only what fits the bucket is kept (~9,500), item_budget (medium), no ban', kept > 9000 && kept < 10000 && JSON.stringify(flags(c, 'item_budget')) === '["medium"]' && !banned(u), kept);
  ok('...a stack she had before is left as it was', w().items.potion_hp === 2501);
  const many = Array.from({ length: 600 }, (_, i) => `f~kopis~${10 + (i % 50)}~0~${i}`);
  save({ items: w().items, weapon: many[599], weapons: ['village_blade', ...many], gearOwned: [], spare: {} });
  const h = w();
  ok('601 new weapons at once (her first): the kit keeps what fits the kit bucket (510), kit_budget (medium)', h.weapons.length === 510 && JSON.stringify(flags(c, 'kit_budget')) === '["medium"]', h.weapons.length);
  ok('...a piece taken off that was in her hand: her hand goes back to what it held', !h.weapons.includes(h.weapon) ? h.weapon === null : true, h.weapon);
}

// ---- dungeons
{
  const { u, c } = fresh('Kabeira');
  const inst = (dg, ago = 0) => {
    const i = pg.one(`insert into private.dungeon_instances (dungeon, leader_id, state, boss_hp, done_at) values ('${dg}', '${c}', 'done', 1, now()) returning id`);
    pg.q(`insert into private.dungeon_members (instance_id, character_id, level, joined_at, eligible) values ('${i}', '${c}', 50, now(), true)`);
    if (ago) pg.q(`update private.dungeon_instances set created_at = now() - interval '${ago} minutes' where id = '${i}'`);
    return i;
  };
  const claim = (i) => err(`select public.dungeon_claim('${c}', '${i}')`, u);
  const ids = [];
  for (let k = 0; k < 4; k++) { const i = inst('kabeiroi'); ids.push(i); ok(`kabeiroi run ${k + 1} in the hour: paid`, claim(i) === 'NO_ERROR'); }
  const i5 = inst('kabeiroi');
  ok('the 5th rewarded run of one dungeon in an hour: REWARD_CAP, nothing rolled', claim(i5) === 'REWARD_CAP' && pg.one(`select count(*) from private.dungeon_rewards where instance_id = '${i5}'`) === '0');
  ok('...another dungeon still pays', claim(inst('rootbound')) === 'NO_ERROR');
  ok('...a claim of a run already paid answers again (no cap)', claim(ids[0]) === 'NO_ERROR');
  ok('...the server\'s payout is in the ledger (EXP x3, the coins)', +pg.one(`select count(*) from private.reward_ledger where character_id = '${c}' and kind = 'exp_srv'`) === 5
    && +pg.one(`select sum(amount) from private.reward_ledger where character_id = '${c}' and kind = 'exp_srv'`) === 3 * (4 * 28200 + 5200));
  pg.q(`update private.dungeon_rewards set created_at = now() - interval '61 minutes' where character_id = '${c}'`);
  ok('...an hour later it pays again', claim(i5) === 'NO_ERROR');
  // dungeon_ack: a roll with gear at level 56, Epic
  const ia = inst('kabeiroi', 0); pg.q(`delete from private.dungeon_rewards where character_id = '${c}'`);
  pg.q(`insert into private.dungeon_rewards (instance_id, character_id, reward) values ('${ia}', '${c}', '{"exp":1,"drachma":1,"items":[],"gear":{"grade":1,"lv":56,"seed":1}}'::jsonb)`);
  const ack = (g) => err(`select public.dungeon_ack('${c}', '${ia}', '${g}')`, u);
  ok('dungeon_ack: an id with no level the server can read -> GEAR_INVALID', ack('made_up_blade^e') === 'GEAR_INVALID');
  ok('...another grade than the roll\'s -> GEAR_INVALID', ack('sa_thessalian_longblade@56^l') === 'GEAR_INVALID' && ack('sa_thessalian_longblade@56') === 'GEAR_INVALID');
  ok('...a level outside the loot table (52-60, +-2) -> GEAR_INVALID', ack('sa_thessalian_longblade@49^e') === 'GEAR_INVALID');
  const lvBase = +pg.one(`select lvl from private.item_base_level where id = 'set_dawn_body'`);
  pg.q(`update private.dungeon_rewards set reward = jsonb_set(reward, '{gear,lv}', '${lvBase}') where instance_id = '${ia}'`);
  ok(`...a catalog piece at its base's own level (set_dawn_body^e, level ${lvBase}, no '@'): accepted`, ack('set_dawn_body^e') === 'NO_ERROR', lvBase);
}

// ---- job_refund
{
  const sk = pg.one(`select skill_id || '|' || job || '|' || price from private.job_skill_price where path is null and unlock <= 20 order by skill_id limit 1`).split('|');
  const other = { warrior: 'archer', archer: 'rogue', rogue: 'mage', mage: 'warrior' }[sk[1]];
  const setup = (name, old) => {
    const { u, c } = fresh(name);
    pg.q(`update public.characters set level = 30, active_job = '${other}', jobs = '{"${other}": {"level": 30, "exp": 0, "tier": 1}}'::jsonb,
      world = '{"hero":{"jobKit":{"${other}":{"skills":["${sk[0]}"]}}}}'::jsonb ${old ? `, created_at = now() - interval '30 days'` : ''} where id = '${c}'`);
    return { u, c, rev: () => +pg.one(`select rev from public.characters where id = '${c}'`) };
  };
  const refund = (x) => J(pg.one(`select public.job_refund('${x.c}', ${x.rev()}, array['${sk[0]}'])`, x.u));
  const o = setup('Palaia', true);
  ok(`job_refund, a character older than the cutoff: the kit's ${sk[0]} paid as before (${sk[2]})`, refund(o).refund === +sk[2]);
  const n1 = setup('Neara', false);
  ok('...a new character naming the same skill from her saved kit only: nothing paid', refund(n1).refund === 0);
  const n2 = setup('Neotera', false);
  pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${n2.c}', '${sk[0]}', 'learn', 500)`);
  ok('...a new character the server sold it to: paid, at most the fee she paid (500)', refund(n2).refund === Math.min(500, +sk[2]));
}

// ---- witnesses, a GM confirms
{
  ok('a witness flag whose rule says ban: only an alert', pg.one(`select private.ac_action('vacuum', 'high', 'witness')`) === 'alert');
  ok('...the rules table says alert for the vacuum, no witness kind may ban', pg.one(`select value -> 'rules' ->> 'vacuum' from private.online_config where key = 'anticheat'`) === 'alert'
    && pg.one(`select value ->> 'witness_ban_kinds' from private.online_config where key = 'anticheat'`) === '[]');
  ok('...a server flag still follows the table (equip_level bans)', pg.one(`select private.ac_action('equip_level', 'high', 'save')`) === 'ban');
  const t = fresh('Thoas'), gm = fresh('Gnomon'); pg.makeAdmin(gm.u, gm.c);
  const f = pg.one(`insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail) values ('${t.u}', '${t.c}', 'vacuum', 'high', 'witness', '{}') returning id`);
  ok('admin_anticheat_confirm: a player may not (NOT_ADMIN)', err(`select public.admin_anticheat_confirm(${f})`, t.u) === 'NOT_ADMIN' && !banned(t.u));
  const r = J(pg.one(`select public.admin_anticheat_confirm(${f}, 'seen it')`, gm.u));
  ok('...a GM confirms: banned, a cheat review written', r.banned && !r.already && banned(t.u) && pg.one(`select verdict from private.anticheat_reviews where flag_id = ${f}`) === 'cheat');
  ok('...the GM can lift it as before (/unban)', +pg.one(`select public.admin_anticheat_lift('${t.u}')`, gm.u) >= 1 && !banned(t.u));
}

// ---- exp potion
{
  const { u, c } = fresh('Hebe');
  const boost = (s) => J(pg.one(`select public.exp_potion_boost('${c}', ${s})`, u));
  const potions = () => pg.one(`select coalesce(world #>> '{hero,items,exp_potion}', '0') from public.characters where id = '${c}'`);
  pg.q(`update public.characters set world = '{"hero":{"items":{}}}'::jsonb where id = '${c}'`);
  let r = boost(1800);
  ok('exp_potion_boost with no potion in the saved satchel: NO_POTION, no doubled time', r.refused === 'NO_POTION' && r.granted === 0 && pg.one(`select private.exp_boosted()`, u) === 'f');
  pg.q(`update public.characters set world = '{"hero":{"items":{"exp_potion":2}}}'::jsonb where id = '${c}'`);
  r = boost(1800);
  ok('...with two: 30 minutes, one potion taken out of the saved satchel', r.granted === 1800 && r.potions === 1 && potions() === '1' && pg.one(`select private.exp_boosted()`, u) === 't', r);
  r = boost(1790);
  ok('...the window told again (a reload): no potion used', r.potions === 0 && potions() === '1', r);
  r = boost(1800 + 3600);
  ok('...asking for an hour more with one potion left: 30 minutes more (+ the clocks\' slack), the last potion taken', r.potions === 1 && potions() === '0' && r.left <= 3600 + 120 && r.left >= 3590, r);
}
done();
