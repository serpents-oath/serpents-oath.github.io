// gm157 (the rebuild of gm144, Roy 13.11 "Complete GM / admin command system"): the server part on a plain local Postgres.
// The migration files of the rounds after 11.11 are lost; server/supabase/setup.sql is the truth, so the database is made
// from the Supabase stand-in (tests/sql/supabase_stub.sql) + the whole setup.sql (which ends with 20261214100000_gm_commands.sql).
//   registry   js/online/gmcmd/registry.js and the SQL agree (tools/gm/make-registry-sql.mjs --check); 157 rows (gmcmds: /skills)
//   lists      gm_registry(): signed out refused; a player sees the 7 player commands only; a GM up to the GM's level, the
//              unavailable ones marked; an admin all 157 (gmcmds: an ADMIN character, no code)
//   dispatch   unknown, forbidden (aliases too), /specialevent an admin's (gmcmds: built, tests/gmcmds_sql.mjs), owner commands, the
//              chat / panel / client hand-offs and the client bounds, deny-by-default for a player
//   commands   /ignore /unignore /ignored, /notice, /ban (confirmation nonce: once, bound to the line; staff never banned;
//              a reason), /givedrachma and /item with an idempotency key (once), /level, /setstat, /getacc, /auditcommand
//              (redacted), /commandstatus, /eventstatus (the running events)
//   safety     the rate limit, the cooldown, the owner's switch (gm_command_set: SQL only), the audit append-only and chained,
//              no client grant on the private tables or the owner's switch
//   PG_USER=pggm PG_PORT=9757 node tests/gm157_sql.mjs        (needs the Postgres 16 server binaries and root; skipped without)
// Prints one line per check and "GM157 SQL: n passed, m failed"; exits 1 on any failure.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS, resolve } from '../js/online/gmcmd/registry.js';

process.env.PG_USER ||= 'pggm'; process.env.PG_PORT ||= '9757';
const { startPg, pgAvailable, TEST_COMPLETE_PROFILES } = await import('./sql/pg.mjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400) : ''}`); return !!cond; };
const done = () => { console.log(`GM157 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

// ------------------------------------------------------------------ the registry, without a database
let chk = ''; try { chk = execFileSync('node', [path.join(ROOT, 'tools/gm/make-registry-sql.mjs'), '--check'], { encoding: 'utf8' }); } catch (e) { chk = 'FAILED ' + (e.stderr || e.message); }
ok('registry: the migration and setup.sql hold exactly what registry.js makes', /the SQL agrees/.test(chk), chk.trim());
ok('registry: 157 commands, unique names, aliases unique too', COMMANDS.length === 157 && new Set(COMMANDS.flatMap((c) => [c.name, ...c.aliases])).size === 157 + COMMANDS.reduce((n, c) => n + c.aliases.length, 0));
ok('registry: every alias row leads to a command that exists, with the same rules', COMMANDS.filter((c) => c.aliasOf).every((c) => resolve(c.name)?.name === c.aliasOf));
ok('registry: every text in he, en and es', COMMANDS.every((c) => [c.sum, c.why, c.warn].filter(Boolean).every((o) => o.he && o.en && o.es)));
ok('registry: /specialevent (the special events\' list: specialevents, Roy 19.11) and /startevent (the rate events: gmcmds) are built: on, run by the server, an admin\'s', ['specialevent', 'startevent'].every((n) => { const c = resolve(n); return c.name === n && c.avail === 'on' && c.handler === 'server' && c.min === 4; }));

if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }

const pg = await startPg({ db: 'gm157_test', upTo: '0' }); // (no migration files: setup.sql below)
pg.migrate('../setup.sql');
pg.q(TEST_COMPLETE_PROFILES);
pg.q(`do $$ begin if to_regclass('private.invite_config') is not null then update private.invite_config set required = false; end if; end $$;`);
const J = (sql, u) => JSON.parse(pg.one(sql, u));
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const char = (u, name) => pg.one(`select (public.create_character('${name}', '${LOOK}'::jsonb)).id`, u);
const enter = (u, c) => pg.q(`insert into private.rt_active (account_id, character_id, at) values ('${u}', '${c}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at;
  insert into public.social_presence (character_id, seen_at, zone) values ('${c}', now(), 'elaia') on conflict (character_id) do update set seen_at = now(), zone = 'elaia'`);
const exec = (u, line, nonce = null, idem = null, ctx = {}) => J(`select public.gm_exec(${pgq(line)}, '${JSON.stringify(ctx)}'::jsonb, ${nonce ? `'${nonce}'` : 'null'}, ${idem ? pgq(idem) : 'null'})`, u);
const pgq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const fresh = () => pg.q('delete from private.rate_buckets');
pg.q(`update private.online_config set value = value || '{"burst": 1000, "per_s": 100}'::jsonb where key = 'gm'`); // (the rate limit is checked on its own below)

const uP = user('gmplayer'), uQ = user('gmother'), uG = user('gmgm'), uA = user('gmadmin');
const P = char(uP, 'Phaidra'), Q = char(uQ, 'Dolon'), G = char(uG, 'Lykon'), A = char(uA, 'Arete');
for (const [u, c] of [[uP, P], [uQ, Q], [uG, G], [uA, A]]) enter(u, c);
pg.q(`update public.characters set role = 'gm' where id = '${G}'`);
pg.makeAdmin(uA, A);
ok('sql: the roles: player 0, GM 3, admin 5', [uP, uG, uA].map((u) => +pg.one(`select private.gm_level('${u}')`)).join() === '0,3,5');

// ------------------------------------------------------------------ the lists
ok('sql: gm_registry signed out is refused', pg.err('select public.gm_registry()') === 'NOT_SIGNED_IN');
const RP = J('select public.gm_registry()', uP), RG = J('select public.gm_registry()', uG), RA = J('select public.gm_registry()', uA);
const avail = (R) => R.commands.filter((c) => c.state === 'on').length;
ok('sql: a player sees the 7 player commands, nothing else, all runnable', RP.role === 'player' && RP.commands.length === 7 && RP.commands.every((c) => c.need === 0 && c.state === 'on'), RP.commands.map((c) => c.name));
ok('sql: a GM sees every command up to level 3 (40 run), the others marked with a reason', RG.role === 'gm' && RG.commands.every((c) => c.need <= 3) && avail(RG) === 40 && RG.commands.filter((c) => c.state !== 'on').every((c) => c.why?.en), { n: RG.commands.length, avail: avail(RG) });
ok('sql: an admin sees all 157 (69 run)', RA.role === 'admin' && RA.commands.length === 157 && avail(RA) === 69, { n: RA.commands.length, avail: avail(RA) });
ok('sql: the list is in the registry\'s order, with its texts', RA.commands.map((c) => c.name).join() === COMMANDS.map((c) => c.name).join() && RA.commands[0].sum.he === COMMANDS[0].sum.he);
ok('sql: an alias row carries its canonical command\'s rules (summon -> warphere, healperson -> heal)', (() => { const h = RA.commands.find((c) => c.name === 'healperson'); return h.need === 2 && h.handler === 'server' && h.alias_of === 'heal'; })());

// ------------------------------------------------------------------ dispatch
ok('sql: a line that is not a command: UNKNOWN', exec(uP, 'hello').error === 'UNKNOWN' && exec(uP, '//x').error === 'UNKNOWN');
ok('sql: an unknown command: UNKNOWN', exec(uP, '/nosuchthing 1 2').error === 'UNKNOWN');
const n0 = +pg.one(`select count(*) from private.gm_audit where actor_id = '${uP}' and result = 'denied'`);
ok('sql: a player asking for /spawn, /ban, /item, /setgmlevel, /shutdown: FORBIDDEN (deny by default)', ['/spawn obFieldRat', '/ban Dolon 5 x y z', '/item potion_hp', '/setgmlevel Dolon 5', '/shutdown'].every((l) => exec(uP, l).error === 'FORBIDDEN'));
ok('sql: ... and each refusal is written down', +pg.one(`select count(*) from private.gm_audit where actor_id = '${uP}' and result = 'denied'`) === n0 + 5);
ok('sql: an alias asks the same permission (/summon, /reach, /healperson as a player)', ['/summon Dolon', '/reach Dolon', '/healperson Dolon'].every((l) => exec(uP, l).error === 'FORBIDDEN'));
ok('sql: /specialevent is forbidden to a player', exec(uP, '/specialevent').error === 'FORBIDDEN');
ok('sql: /specialevent and /startevent are an admin\'s: a GM is refused (gmcmds, specialevents)', exec(uG, '/specialevent').error === 'FORBIDDEN' && exec(uG, '/startevent exp 2 5').error === 'FORBIDDEN');
ok('sql: an owner command for an unlocked admin: UNAVAILABLE with its reason, for a GM: FORBIDDEN', exec(uA, '/killmap').error === 'UNAVAILABLE' && exec(uG, '/killmap').error === 'FORBIDDEN');
ok('sql: an admin command for a GM: FORBIDDEN (/level, /item, /givedrachma)', ['/level 5', '/item potion_hp', '/givedrachma 5'].every((l) => exec(uG, l).error === 'FORBIDDEN'));
const w = exec(uP, '/w Dolon hi'), cm = exec(uP, '/cmd search warp');
ok('sql: the older chat commands and /cmd are handed back to the page (run chat / panel)', w.ok && w.run === 'chat' && w.name === 'w' && cm.ok && cm.run === 'panel', [w, cm]);
const mx = exec(uG, '/maxstat');
ok('sql: /maxstat is /max (an alias, run by the older chat command)', mx.ok && mx.name === 'max' && mx.run === 'chat' && mx.typed === 'maxstat', mx);
fresh();
const wp = exec(uG, '/warp 120.5 -40');
ok('sql: /warp for a GM: allowed and logged, the page acts (run client)', wp.ok && wp.run === 'client' && wp.args.pos.join() === '120.5,-40' && wp.audit > 0, wp);
ok('sql: client bounds: /spawn with a bad id or 11 of them is refused', exec(uG, '/spawn bad;id').error === 'MONSTER_INVALID' && (fresh(), exec(uG, '/spawn obFieldRat 11')).error === 'COUNT_INVALID');
fresh();
ok('sql: "quoted names" and --flags are parsed', (() => { const r = exec(uG, '/spawn obFieldRat 2 --near self'); return r.ok && r.args.pos.join() === 'obFieldRat,2' && r.args.flags.near === 'self'; })());

// ------------------------------------------------------------------ the commands
const ig = exec(uP, '/ignore Dolon');
ok('sql: /ignore a player', ig.ok && ig.run === 'server' && ig.data.name === 'Dolon' && ig.data.on === true, ig);
ok('sql: /ignored lists them; gm_registry gives their ids to the page', exec(uP, '/ignored').data.list.map((x) => x.name).join() === 'Dolon' && J('select public.gm_registry()', uP).ignored.join() === Q);
fresh();
ok('sql: /ignore yourself or nobody: SELF / NO_SUCH_PLAYER', exec(uP, '/ignore Phaidra').error === 'SELF' && (fresh(), exec(uP, '/ignore Nobodyhere')).error === 'NO_SUCH_PLAYER');
fresh();
ok('sql: /unignore', exec(uP, '/unignore Dolon').data.on === false && exec(uP, '/ignored').data.list.length === 0);
const no = exec(uG, '/notice The oracle speaks');
ok('sql: /notice by a GM: sent by the server, masked text', no.ok && no.data.text === 'The oracle speaks', no);
ok('sql: /notice again at once: COOLDOWN (5 s)', exec(uG, '/notice again').error === 'COOLDOWN');
fresh();
ok('sql: /ban without a reason: REASON_REQUIRED', exec(uG, '/ban Dolon 60').error === 'REASON_REQUIRED');
fresh();
const b1 = exec(uG, '/ban Dolon 60 spamming the chat');
ok('sql: /ban asks for confirmation: a nonce and a preview, nothing banned yet', b1.error === 'CONFIRM' && b1.nonce && b1.preview.name === 'Dolon' && b1.preview.minutes === 60 && +pg.one(`select count(*) from private.anticheat_kicks where account_id = '${uQ}'`) === 0, b1);
ok('sql: the nonce does not fit another line (other minutes)', exec(uG, '/ban Dolon 600 spamming the chat', b1.nonce).error === 'CONFIRM_INVALID');
ok('sql: ... nor another account', exec(uA, '/ban Dolon 60 spamming the chat', b1.nonce).error === 'CONFIRM_INVALID');
const b2 = exec(uG, '/ban Dolon 60 spamming the chat', b1.nonce);
ok('sql: the nonce with its own line: banned (a kick row, a mute, a flag)', b2.ok && b2.data.minutes === 60 && +pg.one(`select count(*) from private.anticheat_kicks where account_id = '${uQ}' and until > now()`) === 1, b2);
ok('sql: the same nonce twice: CONFIRM_INVALID (one use)', exec(uG, '/ban Dolon 60 spamming the chat', b1.nonce).error === 'CONFIRM_INVALID');
fresh();
ok('sql: staff are never banned (STAFF_TARGET)', (() => { const r = exec(uG, '/ban Arete 60 a test reason'); return r.error === 'STAFF_TARGET'; })());
fresh();
ok('sql: /getacc is an admin\'s: a GM is refused, the admin sees status and no account id or address', exec(uG, '/getacc Dolon').error === 'FORBIDDEN' && (() => { const r = exec(uA, '/getacc Dolon'); return r.ok && r.data.name === 'Dolon' && r.data.banned === true && !JSON.stringify(r.data).includes(uQ); })());
const d0 = +pg.one(`select drachma from public.characters where id = '${A}'`);
const g1 = exec(uA, '/givedrachma 250', null, 'idem-key-0001');
ok('sql: /givedrachma to yourself: the purse on the server', g1.ok && g1.data.amount === 250 && +pg.one(`select drachma from public.characters where id = '${A}'`) === d0 + 250, g1);
fresh();
const g2 = exec(uA, '/givedrachma 250', null, 'idem-key-0001');
ok('sql: the same line again with the same key: answered once, not paid twice', g2.ok && g2.replay === true && +pg.one(`select drachma from public.characters where id = '${A}'`) === d0 + 250, g2);
fresh();
ok('sql: a bad idempotency key is refused', exec(uA, '/givedrachma 5', null, 'bad key!').error === 'IDEM_INVALID');
fresh();
const gt = exec(uA, '/givedrachma 40 --to Phaidra', null, 'idem-key-0002');
ok('sql: /givedrachma to another player asks for confirmation first', gt.error === 'CONFIRM' && gt.preview.name === 'Phaidra' && gt.preview.amount === 40, gt);
fresh();
ok('sql: /item of an unknown id: ITEM_UNKNOWN; drachma is not an item here', exec(uA, '/item no_such_item_x').error === 'ITEM_UNKNOWN' && (fresh(), exec(uA, '/item drachma')).error === 'ITEM_UNKNOWN');
fresh();
const itemId = pg.one(`select id from private.ac_items where kind not in ('weapon', 'gear') order by id limit 1`);
const it = exec(uA, `/item ${itemId} 3`, null, 'idem-key-0003');
ok('sql: /item to yourself: a grant row (the anticheat\'s canonical grant path)', it.ok && it.data.n === 3 && it.data.grant > 0 && +pg.one(`select count(*) from private.admin_grants where id = ${it.data.grant || 0} and character_id = '${A}'`) === 1, it);
fresh();
const lv = exec(uA, '/level 42');
ok('sql: /level 42 for yourself', lv.ok && lv.data.level === 42 && +pg.one(`select level from public.characters where id = '${A}'`) === 42, lv);
fresh();
ok('sql: /level out of bounds: LEVEL_INVALID', exec(uA, '/level 301').error === 'LEVEL_INVALID');
fresh();
ok('sql: /setstat with an unknown stat: STAT_UNKNOWN', exec(uA, '/setstat charm 5').error === 'STAT_UNKNOWN');
const au = exec(uA, '/auditcommand 20');
ok('sql: /auditcommand: the latest rows with character names, never account ids', au.ok && au.data.rows.length === 20 && au.data.rows.some((r) => r.actor === 'Lykon') && ![uP, uQ, uG, uA].some((u) => JSON.stringify(au.data).includes(u)), au.data.rows[0]);
const cs = exec(uA, '/commandstatus');
ok('sql: /commandstatus: counts, the environment, the audit chain whole', cs.ok && cs.data.commands === 157 && cs.data.na === 55 && cs.data.off === 33 && cs.data.chain_broken === 0 && cs.data.env === 'production', cs.data);
const es = exec(uG, '/eventstatus');
ok('sql: /eventstatus: the running events (none yet), the dungeons', es.ok && Array.isArray(es.data.events) && es.data.events.length === 0 && Array.isArray(es.data.dungeons), es.data);

// ------------------------------------------------------------------ safety
pg.q(`update private.online_config set value = value || '{"burst": 3, "per_s": 0.01}'::jsonb where key = 'gm'`); fresh();
const rs = [1, 2, 3, 4].map(() => exec(uP, '/ignored').error || 'ok');
ok('sql: the rate limit: a bucket per account (the 4th line in a row: RATE)', rs.join() === 'ok,ok,ok,RATE', rs);
pg.q(`update private.online_config set value = value || '{"burst": 1000, "per_s": 100}'::jsonb where key = 'gm'`); fresh();
ok('sql: the owner\'s switch is refused from a player\'s session', pg.err(`select public.gm_command_set('notice', false)`, uA) === 'FORBIDDEN');
pg.q(`select public.gm_command_set('notice', false)`);
const off = exec(uG, '/notice hi');
ok('sql: switched off by the owner: UNAVAILABLE (flag); /cmd marks it', off.error === 'UNAVAILABLE' && off.state === 'flag' && J('select public.gm_registry()', uG).commands.find((c) => c.name === 'notice').state === 'flag', off);
pg.q(`select public.gm_command_set('notice', true)`);
ok('sql: the audit is append-only', pg.err('update private.gm_audit set result = \'ok\'') === 'APPEND_ONLY' && pg.err('delete from private.gm_audit') === 'APPEND_ONLY');
ok('sql: the audit chain holds', +pg.one('select private.gm_audit_broken(1000)') === 0 && +pg.one('select count(*) from private.gm_audit') > 20);
ok('sql: no client role may read the private tables or run the owner\'s switch', pg.one(`select bool_or(has_table_privilege(r, t, 'select')) from unnest(array['anon','authenticated']) r, unnest(array['private.gm_audit','private.gm_commands','private.gm_confirm','private.gm_idem','private.chat_ignores']) t`) === 'f'
  && pg.one(`select has_function_privilege('authenticated', 'public.gm_command_set(text, boolean)', 'execute')`) === 'f'
  && pg.one(`select has_function_privilege('authenticated', 'public.gm_exec(text, jsonb, uuid, text)', 'execute') and has_function_privilege('authenticated', 'public.gm_registry()', 'execute') and not has_function_privilege('anon', 'public.gm_exec(text, jsonb, uuid, text)', 'execute')`) === 't');
ok('sql: running the file again is safe (the switch kept, the rows the same)', (() => { pg.q(`select public.gm_command_set('spawn', false)`); pg.migrate('20261214100000_gm_commands.sql'); pg.migrate('20261224100000_gm_admin_events.sql'); pg.migrate('20261225100000_special_events.sql'); return +pg.one('select count(*) from private.gm_commands') === 157 && pg.one(`select flag_on from private.gm_commands where name = 'spawn'`) === 'f'; })());
done();
