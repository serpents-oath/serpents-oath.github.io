// gmcmds (Roy 19.11: "many things in the COMMANDS do not work; SPECIAL EVENT not built yet? build it; JOB; SKILLS and get
// everything; ADMIN without the code every time, kept forever; ADMIN uses every weapon and skill"): the server part on a plain
// local Postgres (the Supabase stand-in + the whole setup.sql, as tests/gm157_sql.mjs), migration
// server/supabase/migrations/20261224100000_gm_admin_events.sql:
//   admin      an ADMIN character is admin on entering (no code): is_admin, gm_level 5, the account's flag; its NORMAL sibling
//              is not; "/admin <code>" answers yes without a code; a role change in the database follows at once
//   events     /startevent (confirmation; /specialevent until specialevents, Roy 19.11: now the list of special events, tests/specialevents_sql.mjs) (confirmation, replace, status, refusals), the server's EXP / drachma limits x the event,
//              gm_registry().events, /endevent and its aliases, /exprate, /startmapevent / /stopmapevent (one zone), expiry
//   job        /job: tier, the wizard's calling, back to a held job, the archive past two jobs, refusals, another character
//   skills     /skills: a GM for herself, an admin for anyone (confirmation), free 'admin' rows, never refunded, once
//   others     /warpmap (position, confirmation), /servermessage, /checkdmg handed to the page
//   PG_USER=pggm PG_PORT=9757 node tests/gmcmds_sql.mjs      (needs the Postgres 16 server binaries and root; skipped without)
// Prints one line per check and "GMCMDS SQL: n passed, m failed"; exits 1 on any failure.
process.env.PG_USER ||= 'pggm'; process.env.PG_PORT ||= '9757';
const { startPg, pgAvailable, TEST_COMPLETE_PROFILES } = await import('./sql/pg.mjs');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 500) : ''}`); return !!cond; };
const done = () => { console.log(`GMCMDS SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }

const pg = await startPg({ db: process.env.PG_DB || 'gmcmds_test', upTo: '0' });
pg.migrate('../setup.sql');
pg.q(TEST_COMPLETE_PROFILES);
pg.q(`do $$ begin if to_regclass('private.invite_config') is not null then update private.invite_config set required = false; end if; end $$;`);
const pgq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const J = (sql, u) => JSON.parse(pg.one(sql, u));
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const char = (u, name) => pg.one(`select (public.create_character('${name}', '${LOOK}'::jsonb)).id`, u);
const enter = (u, c, zone = 'elaia') => pg.q(`insert into private.rt_active (account_id, character_id, at) values ('${u}', '${c}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at;
  insert into public.social_presence (character_id, seen_at, zone) values ('${c}', now(), '${zone}') on conflict (character_id) do update set seen_at = now(), zone = '${zone}'`);
const exec = (u, line, nonce = null, idem = null, ctx = {}) => J(`select public.gm_exec(${pgq(line)}, '${JSON.stringify(ctx)}'::jsonb, ${nonce ? `'${nonce}'` : 'null'}, ${idem ? pgq(idem) : 'null'})`, u);
const fresh = () => pg.q('delete from private.rate_buckets');
// a line that asks for the confirmation, then the same line with the server's nonce
const confirmed = (u, line, ctx = {}) => { fresh(); const a = exec(u, line, null, null, ctx); if (a.error !== 'CONFIRM') return { first: a }; return { ...exec(u, line, a.nonce, null, ctx), first: a }; };
const setRole = (id, r) => pg.q(`update public.characters set role = '${r}' where id = '${id}'`);
const isAdmin = (u) => pg.one('select public.is_admin()', u) === 't';
const flagOn = (u) => pg.one(`select is_admin from public.profiles where id = '${u}'`) === 't';
const level = (u) => +pg.one(`select private.gm_level('${u}')`);
const mult = (k) => +pg.one(`select private.gm_event_mult('${k}')`);
const row = (id) => J(`select to_jsonb(c) from public.characters c where c.id = '${id}'`);
pg.q(`update private.online_config set value = value || '{"burst": 1000, "per_s": 100}'::jsonb where key = 'gm'`);
pg.q(`select public.admin_set_code('gmcmds-code-1')`);

const uP = user('gcplayer'), uG = user('gcgm'), uA = user('admin2671'), uT = user('gctarget');
const P = char(uP, 'Phaidra'), G = char(uG, 'Lykon'), T = char(uT, 'Tyche');
const adam = char(uA, 'Adam'), hyst = char(uA, 'Hysteria');
for (const [u, c] of [[uP, P], [uG, G], [uT, T]]) enter(u, c);
setRole(G, 'gm'); setRole(adam, 'admin');

// ------------------------------------------------------------------ 1. ADMIN ALWAYS
enter(uA, hyst);
ok('admin: playing the NORMAL sibling (Hysteria): not admin, level 0, the flag off', !isAdmin(uA) && level(uA) === 0 && !flagOn(uA));
enter(uA, adam);
ok('admin: entering with Adam (role admin): admin at once, no code (is_admin, gm_level 5, staff_role admin, the flag on)',
  isAdmin(uA) && level(uA) === 5 && pg.one(`select private.staff_role('${uA}')`) === 'admin' && flagOn(uA));
const un = J(`select public.admin_unlock('anything at all')`, uA);
ok('admin: "/admin <code>" on Adam answers yes without comparing a code, and counts no try', un.ok === true && un.already === true && un.permanent === true
  && +pg.one(`select count(*) from private.admin_attempts where user_id = '${uA}'`) === 0, un);
ok('admin: the admin functions work without the code (admin_set_level)', pg.err(`select public.admin_set_level('${hyst}', 5)`, uA) === 'NO_ERROR');
ok('admin: ... about Adam only: admin_for(Hysteria) is false while Adam is played', pg.one(`select private.admin_for('${uA}', '${hyst}')`) === 'f' && pg.one(`select private.admin_for('${uA}', '${adam}')`) === 't');
pg.q(`select public.admin_lock()`, uA);
ok('admin: "/admin off" on Adam leaves admin on (the flag too): it is the role, kept forever', isAdmin(uA) && flagOn(uA) && level(uA) === 5);
enter(uA, hyst);
ok('admin: switching to Hysteria: a normal character again (not admin, the flag off, /admin NOT_ALLOWED)', !isAdmin(uA) && !flagOn(uA) && level(uA) === 0
  && J(`select public.admin_unlock('gmcmds-code-1')`, uA).error === 'NOT_ALLOWED');
enter(uA, adam);
ok('admin: back on Adam: admin again, still no code (kept forever)', isAdmin(uA) && flagOn(uA) && level(uA) === 5);
setRole(adam, 'normal');
ok('admin: the owner sets Adam to normal in the database: admin ends at once', !isAdmin(uA) && !flagOn(uA) && level(uA) === 0);
setRole(adam, 'admin');
ok('admin: ... and back to admin while Adam is played: admin at once (the flag too)', isAdmin(uA) && flagOn(uA));
ok('admin: a GM character stays a GM (level 3, not admin)', level(uG) === 3 && !isAdmin(uG));

// ------------------------------------------------------------------ 2. SPECIAL EVENTS
const rate0 = +pg.one('select private.progress_rate(50)'), cap0 = +pg.one('select private.progress_cap(50)'), hour0 = +pg.one(`select private.rw_hour('exp', 50)`);
const dr0 = +pg.one('select private.drachma_rate(50)'), dc0 = +pg.one('select private.drachma_cap(50)'), dh0 = +pg.one(`select private.rw_hour('dr', 50)`);
ok('events: a player and a GM may not start one (FORBIDDEN)', exec(uP, '/startevent exp 2 30').error === 'FORBIDDEN' && exec(uG, '/startevent exp 2 30').error === 'FORBIDDEN');
fresh();
const e1 = exec(uA, '/startevent exp 2 30 Double EXP tonight!');
ok('events: /startevent exp 2 30 <message> asks for the confirmation first; nothing runs yet', e1.error === 'CONFIRM' && e1.preview.kinds.join() === 'exp' && +e1.preview.x === 2
  && e1.preview.minutes === 30 && e1.preview.label === 'Double EXP tonight!' && mult('exp') === 1, e1);
const e2 = exec(uA, '/startevent exp 2 30 Double EXP tonight!', e1.nonce);
ok('events: confirmed: it runs (one event, EXP x2, 30 minutes)', e2.ok && e2.data.started && e2.data.events.length === 1 && e2.data.events[0].kind === 'exp' && +e2.data.events[0].x === 2
  && Math.abs(e2.data.events[0].ends - Date.now() - 30 * 60000) < 120000 && e2.data.events[0].by === 'Adam' && mult('exp') === 2, e2);
ok('events: the server\'s EXP limits follow it (progress_rate, progress_cap, the hour\'s budget x2); drachmas unchanged',
  Math.abs(+pg.one('select private.progress_rate(50)') - 2 * rate0) < 1e-6 && Math.abs(+pg.one('select private.progress_cap(50)') - 2 * cap0) < 1e-6
  && Math.abs(+pg.one(`select private.rw_hour('exp', 50)`) - 2 * hour0) < 1e-6 && +pg.one('select private.drachma_rate(50)') === dr0);
const regP = J('select public.gm_registry()', uP);
ok('events: every page learns it (gm_registry().events, a player\'s too)', regP.events?.length === 1 && regP.events[0].kind === 'exp' && regP.events[0].label === 'Double EXP tonight!', regP.events);
const e3 = confirmed(uA, '/startevent all 1.5 10');
ok('events: /startevent all 1.5 10: four kinds; the EXP one replaces the x2 (never stacked)', e3.ok && e3.data.events.length === 4 && mult('exp') === 1.5 && mult('drop') === 1.5 && mult('drachma') === 1.5 && mult('boss') === 1.5, e3);
ok('events: the drachma limits follow too (drachma_rate, drachma_cap, the hour\'s budget x1.5)', Math.abs(+pg.one('select private.drachma_rate(50)') - 1.5 * dr0) < 1e-6
  && Math.abs(+pg.one('select private.drachma_cap(50)') - 1.5 * dc0) < 1e-6 && Math.abs(+pg.one(`select private.rw_hour('dr', 50)`) - 1.5 * dh0) < 1e-6);
fresh();
const st = exec(uA, '/startevent');
ok('events: /startevent with no words: what runs (nothing started)', st.ok && st.data.status && st.data.events.length === 4, st);
fresh();
const es = exec(uG, '/eventstatus');
ok('events: /eventstatus (a GM) lists them', es.ok && es.data.events.length === 4, es.data);
fresh();
ok('events: refusals: a kind that does not exist, x9, 0 minutes, no multiplier', exec(uA, '/startevent gems 2').error === 'EVENT_KIND' && (fresh(), exec(uA, '/startevent exp 9')).error === 'MULT_INVALID'
  && (fresh(), exec(uA, '/startevent exp 2 0')).error === 'MINUTES_INVALID' && (fresh(), exec(uA, '/startevent exp')).error === 'USAGE');
fresh();
const en1 = exec(uA, '/endevent drop');
ok('events: /endevent drop ends that one only', en1.ok && en1.data.ended === 1 && mult('drop') === 1 && mult('exp') === 1.5, en1);
fresh();
const en2 = exec(uA, '/eventcancel');
ok('events: /eventcancel (an alias of /endevent) ends the rest', en2.ok && en2.data.ended === 3 && mult('exp') === 1 && mult('boss') === 1 && J('select public.gm_registry()', uP).events.length === 0, en2);
const r1 = confirmed(uA, '/exprate 3 15');
ok('events: /exprate 3 15 (confirmed): EXP x3 for 15 minutes', r1.ok && mult('exp') === 3 && r1.data.minutes === 15, r1);
fresh();
const r2 = exec(uA, '/exprate 1');
ok('events: /exprate 1 ends it', r2.ok && r2.data.stopped && mult('exp') === 1, r2);
const m1 = confirmed(uA, '/startmapevent drop 2 20 Hunt here');
ok('events: /startmapevent: one zone (the caller\'s, elaia)', m1.ok && m1.data.zone === 'elaia' && m1.data.events[0].zone === 'elaia' && mult('drop') === 2, m1);
fresh();
ok('events: /endevent (the whole server) leaves a zone\'s event alone; /stopmapevent ends it', exec(uA, '/endevent').data.ended === 0 && mult('drop') === 2
  && (fresh(), exec(uA, '/stopmapevent')).data.ended === 1 && mult('drop') === 1);
pg.q(`insert into private.gm_events (kind, mult, ends_at, starts_at) values ('exp', 4, now() - interval '1 minute', now() - interval '1 hour')`);
ok('events: an event past its time counts for nothing (no process ends it: the time does)', mult('exp') === 1 && J('select public.gm_registry()', uP).events.length === 0);
ok('events: written down: the audit rows (confirm and ok) and the admin log', +pg.one(`select count(*) from private.gm_audit where command = 'startevent' and result = 'ok'`) >= 3
  && +pg.one(`select count(*) from private.gm_audit where command = 'startevent' and result = 'confirm'`) >= 2 && +pg.one(`select count(*) from private.admin_log where action = 'gm_event'`) === 4);
ok('events: no client role may read private.gm_events', pg.one(`select has_table_privilege('authenticated', 'private.gm_events', 'select') or has_table_privilege('anon', 'private.gm_events', 'select')`) === 'f');

// ------------------------------------------------------------------ 3. /job
fresh();
ok('job: a GM may not (an admin\'s)', exec(uG, '/job mage').error === 'FORBIDDEN');
pg.q(`update public.characters set level = 120, exp = 7 where id = '${adam}'`);
fresh();
const j1 = exec(uA, '/job mage 3 hecate');
let a = row(adam);
ok('job: /job mage 3 hecate (herself): the active job, its tier and calling; her level kept', j1.ok && j1.data.self && a.active_job === 'mage' && a.jobs.mage.tier === 3 && a.jobs.mage.path === 'hecate' && a.level === 120, [j1, a.jobs]);
pg.q(`update public.characters set level = 130 where id = '${adam}'`);
fresh();
const j2 = exec(uA, '/job warrior 2');
a = row(adam);
ok('job: /job warrior 2: the mage is written back (level 130), the warrior active at tier 2', j2.ok && a.active_job === 'warrior' && a.jobs.warrior.tier === 2 && a.jobs.mage.level === 130 && !a.jobs.warrior.path, a.jobs);
fresh();
const j3 = exec(uA, '/job wizard');
a = row(adam);
ok('job: /job wizard (= mage): back to the held job with its own tier and calling and level', j3.ok && a.active_job === 'mage' && a.jobs.mage.tier === 3 && a.jobs.mage.path === 'hecate' && a.level === 130, a.jobs);
fresh();
const j4 = exec(uA, '/job rogue 5');
a = row(adam);
const held = Object.entries(a.jobs).filter(([, v]) => !v.archived).map(([k]) => k).sort().join();
ok('job: a third job: at most two stay held (the other goes to the archive), the new one active', j4.ok && a.active_job === 'rogue' && a.jobs.rogue.tier === 5 && held === 'mage,rogue' && a.jobs.warrior.archived === true, a.jobs);
fresh();
ok('job: refusals: a job that does not exist, tier 9, a calling for a warrior', exec(uA, '/job knight').error === 'JOB_INVALID' && (fresh(), exec(uA, '/job mage 9')).error === 'TIER_INVALID'
  && (fresh(), exec(uA, '/job warrior 2 hecate')).error === 'PATH_INVALID');
const j5 = confirmed(uA, '/job archer 2 --to Tyche');
ok('job: another character: the confirmation first (its preview), then done', j5.first.error === 'CONFIRM' && j5.first.preview.name === 'Tyche' && j5.first.preview.job === 'archer'
  && j5.ok && row(T).active_job === 'archer' && row(T).jobs.archer.tier === 2, j5);
ok('job: logged (admin_log gm_job)', +pg.one(`select count(*) from private.admin_log where action = 'gm_job'`) === 5);

// ------------------------------------------------------------------ 4. /skills
const allV4 = +pg.one('select count(*) from private.skill_v4_source where tier >= 1'), mageV4 = +pg.one(`select count(*) from private.skill_v4_source where tier >= 1 and job = 'mage'`);
fresh();
ok('skills: a player may not', exec(uP, '/skills').error === 'FORBIDDEN');
fresh();
const s1 = exec(uG, '/skills mage');
ok('skills: a GM, for herself: every mage skill learnt', s1.ok && s1.data.n === mageV4 && JSON.parse(pg.one(`select private.skill_v4_owned('${G}')`)).length === mageV4, s1.data?.n);
fresh();
ok('skills: a GM may not give them to another character', exec(uG, '/skills --to Tyche').error === 'FORBIDDEN_TARGET');
fresh();
const s2 = exec(uA, '/skills');
ok('skills: /skills (an admin, herself): every skill of every job, free (admin rows, fee 0)', s2.ok && s2.data.n === allV4 && s2.data.owned.length === allV4
  && +pg.one(`select count(*) from private.job_skill_learnt where character_id = '${adam}' and source = 'admin' and fee = 0`) === allV4, s2.data?.n);
fresh();
ok('skills: again: nothing new', exec(uA, '/skills all').data.n === 0);
const s3 = confirmed(uA, '/skills warrior --to Tyche');
ok('skills: to another character: the confirmation first, then the warrior\'s', s3.first.error === 'CONFIRM' && s3.ok && s3.data.n === +pg.one(`select count(*) from private.skill_v4_source where tier >= 1 and job = 'warrior'`), s3);
const rev = pg.one(`select rev from public.characters where id = '${adam}'`);
const sy = J(`select public.skills_v4_sync('${adam}', ${rev})`, uA);
ok('skills: never paid back (skills_v4_sync refunds nothing for them) and her owned list holds them', sy.refund === 0 && sy.skills.length === allV4, { refund: sy.refund, n: sy.skills?.length });

// ------------------------------------------------------------------ 5. the others
enter(uP, P); enter(uT, T); enter(uA, adam);
fresh();
ok('warpmap: with no position: NO_POSITION', exec(uA, '/warpmap').error === 'NO_POSITION');
const w1 = confirmed(uA, '/warpmap', { x: 10.5, z: -4, zone: 'elaia' });
ok('warpmap: the confirmation (how many) then every player of the zone summoned', w1.first.error === 'CONFIRM' && w1.first.preview.n >= 2 && w1.ok && w1.data.n === w1.first.preview.n, w1);
fresh();
ok('warparea: an alias of /warpmap (an admin\'s: a GM is refused)', exec(uG, '/warparea').error === 'FORBIDDEN');
fresh();
const sm = exec(uA, '/servermessage The server restarts in 10 minutes');
ok('servermessage: sent by the server (masked text)', sm.ok && sm.data.text === 'The server restarts in 10 minutes', sm);
fresh();
ok('servermessage: a GM may not', exec(uG, '/servermessage hi').error === 'FORBIDDEN');
fresh();
const cd = exec(uG, '/checkdmg');
ok('checkdmg: allowed and logged, the page shows the numbers (run client)', cd.ok && cd.run === 'client', cd);
ok('audit: the chain still holds', +pg.one('select private.gm_audit_broken(2000)') === 0);
ok('rerun: the migration runs again safely (events kept, 157 commands)', (() => { pg.migrate('20261224100000_gm_admin_events.sql'); return +pg.one('select count(*) from private.gm_commands') === 157 && +pg.one('select count(*) from private.gm_events') > 0; })());
done();
