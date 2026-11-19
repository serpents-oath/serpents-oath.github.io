// Chat channels (Roy 19.11): public.chat_group (server/supabase/migrations/20261222100000_chat_channels.sql) on a plain local
// Postgres (tests/sql/pg.mjs: every migration in order). realtime.send is replaced after the migrations by one that writes
// each send into a test table, so the test sees who each line went to.
//   refusals   signed out, not in the world (NOT_IN_WORLD), a bad kind, no party / no guild, an empty or long line,
//              nobody online (NO_ONE_ONLINE spends no rate-limit message), muted (MUTED), the rate limit (CHAT_RATE)
//   party      every other current member (online or not), never someone who left, never a stranger; event gchat on each
//              reader's own player:<id>; the payload's name is the server's (masked), the text masked
//   guild      only members online now, not me, not one who left, not another guild
//   friends    only online friends whose friendship stands both ways (a removed friend gets nothing)
//   grants     anon may not run it; authenticated may; re-running the migration is harmless
//   PG_USER=pgchat PG_PORT=9794 node tests/chat_group_sql.mjs   (needs the Postgres 16 server binaries and root; skipped without)
// Prints one line per check and "CHAT GROUP SQL: n passed, m failed"; exits 1 on any failure.
process.env.PG_USER ||= 'pgchat'; process.env.PG_PORT ||= '9794';
const { startPg, pgAvailable } = await import('./sql/pg.mjs');

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400) : ''}`); return !!cond; };
const done = () => { console.log(`CHAT GROUP SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }

const pg = await startPg({ db: 'chat_group_test', supabaseGrants: true });
pg.q(`create table if not exists public.__sent (id bigserial primary key, payload jsonb, event text, topic text);
  create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
  language sql as $$ insert into public.__sent (payload, event, topic) values (payload, event, topic) $$;`);
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const char = (u, name) => pg.one(`select (public.create_character('${name}', '${LOOK}'::jsonb)).id`, u);
const enter = (u, c) => pg.q(`insert into private.rt_active (account_id, character_id, at) values ('${u}', '${c}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at`);
const online = (c, on = true) => pg.q(`insert into public.social_presence (character_id, seen_at) values ('${c}', now() - interval '${on ? 0 : 3600} seconds') on conflict (character_id) do update set seen_at = excluded.seen_at`);
const P = {};
for (const n of ['Alkmene', 'Bias', 'Kleon', 'Dolon', 'Eudora', 'Phaidra', 'Glaukos']) { const u = user(n.toLowerCase()); P[n] = { u, c: char(u, n) }; enter(u, P[n].c); online(P[n].c); }
const { Alkmene: A, Bias: B, Kleon: K, Dolon: D, Eudora: E, Phaidra: F, Glaukos: G } = P;
const sent = () => pg.q(`select topic || '|' || event || '|' || (payload ->> 'ch') || '|' || (payload ->> 'n') || '|' || (payload ->> 'text') from public.__sent order by id`).map((l) => l.split('|'));
const clear = () => pg.q('truncate public.__sent; truncate private.chat_rate');
const say = (who, kind, text) => { clear(); const r = pg.err(`select public.chat_group('${kind}', '${text.replace(/'/g, "''")}')`, who.u); return { r, s: sent() }; };
const to = (s) => s.map((x) => x[0]).sort();
const topic = (...ps) => ps.map((p) => 'player:' + p.c).sort();

// groups: party A B K (+ D who left); guild A B E (E online), F offline member, G in another guild; friends A-D (both ways), A-K removed
pg.q(`insert into public.parties (id, leader_id) values ('00000000-0000-4000-8000-000000000001', '${A.c}');
  insert into public.party_members (party_id, character_id) values ('00000000-0000-4000-8000-000000000001', '${A.c}'), ('00000000-0000-4000-8000-000000000001', '${B.c}'), ('00000000-0000-4000-8000-000000000001', '${K.c}');
  insert into public.party_members (party_id, character_id, left_at, left_how) values ('00000000-0000-4000-8000-000000000001', '${D.c}', now(), 'left');
  insert into public.guilds (id, name, name_norm, leader_id) values ('00000000-0000-4000-8000-000000000011', 'Oath', 'oath', '${A.c}'), ('00000000-0000-4000-8000-000000000012', 'Other', 'other', '${G.c}');
  insert into public.guild_members (guild_id, character_id, rank) values ('00000000-0000-4000-8000-000000000011', '${A.c}', 'leader'), ('00000000-0000-4000-8000-000000000011', '${B.c}', 'member'),
    ('00000000-0000-4000-8000-000000000011', '${E.c}', 'member'), ('00000000-0000-4000-8000-000000000011', '${F.c}', 'member'), ('00000000-0000-4000-8000-000000000012', '${G.c}', 'leader');
  insert into public.guild_members (guild_id, character_id, rank, left_at, left_how) values ('00000000-0000-4000-8000-000000000011', '${K.c}', 'member', now(), 'left');
  insert into public.friends (character_id, friend_id) values ('${A.c}', '${D.c}'), ('${D.c}', '${A.c}'), ('${A.c}', '${E.c}'), ('${E.c}', '${A.c}');
  insert into public.friends (character_id, friend_id, removed_at) values ('${A.c}', '${K.c}', now()), ('${K.c}', '${A.c}', now());`);
online(F.c, false);

// ---- refusals
ok('signed out: NOT_SIGNED_IN', pg.err(`select public.chat_group('party', 'hi')`, null) === 'NOT_SIGNED_IN');
const u0 = user('nobody'); char(u0, 'Nobody');
ok('not in the world: NOT_IN_WORLD', pg.err(`select public.chat_group('party', 'hi')`, u0) === 'NOT_IN_WORLD');
ok('a bad kind: KIND_INVALID', say(A, 'global', 'hi').r === 'KIND_INVALID');
ok('no party: NOT_IN_PARTY', say(E, 'party', 'hi').r === 'NOT_IN_PARTY');
ok('one who left the party: NOT_IN_PARTY', say(D, 'party', 'hi').r === 'NOT_IN_PARTY');
ok('no guild: NOT_IN_GUILD', say(D, 'guild', 'hi').r === 'NOT_IN_GUILD');
ok('an empty line: CHAT_LENGTH', say(A, 'party', '   ').r === 'CHAT_LENGTH');
ok('a line over 200: CHAT_LENGTH', say(A, 'party', 'x'.repeat(201)).r === 'CHAT_LENGTH');
let x = say(G, 'guild', 'anyone?');
ok('nobody online: NO_ONE_ONLINE, nothing sent', x.r === 'NO_ONE_ONLINE' && !x.s.length, x);
ok('... and no rate-limit message spent', pg.one(`select count(*) from private.chat_rate where account_id = '${G.u}'`) === '0');

// ---- party
x = say(A, 'party', 'to the gate');
ok('party: to B and K (not me, not D who left)', x.r === 'NO_ERROR' && JSON.stringify(to(x.s)) === JSON.stringify(topic(B, K)), x);
ok('party: event gchat, ch party, my name, the text', x.s.every((s) => s[1] === 'gchat' && s[2] === 'party' && s[3] === 'Alkmene' && s[4] === 'to the gate'), x.s);
online(K.c, false);
x = say(A, 'party', 'still there?');
ok('party: an offline member still gets it (the party is small)', JSON.stringify(to(x.s)) === JSON.stringify(topic(B, K)), x);
online(K.c);
const ans = JSON.parse(pg.one(`select public.chat_group('party', 'answer')::text`, B.u));
ok('party: the answer carries id, c, n, ch, text, at and to', ans.c === B.c && ans.n === 'Bias' && ans.ch === 'party' && ans.text === 'answer' && ans.to === 2 && ans.id && ans.at > 0, ans);
x = say(A, 'party', 'fuck this');
ok('party: the text is masked as the global chat', x.s.length && !/fuck/i.test(x.s[0][4]), x.s);

// ---- guild
x = say(A, 'guild', 'guild night');
ok('guild: to B and E online (not F offline, not K who left, not G of another guild)', JSON.stringify(to(x.s)) === JSON.stringify(topic(B, E)), x);
ok('guild: ch guild', x.s.every((s) => s[1] === 'gchat' && s[2] === 'guild'), x.s);

// ---- friends
x = say(A, 'friends', 'hello friends');
ok('friends: to D and E (not K, removed)', JSON.stringify(to(x.s)) === JSON.stringify(topic(D, E)), x);
pg.q(`update public.friends set removed_at = now() where character_id = '${E.c}' and friend_id = '${A.c}'`);
x = say(A, 'friends', 'again');
ok('friends: one side removed: no longer reached', JSON.stringify(to(x.s)) === JSON.stringify(topic(D)), x);
online(D.c, false);
x = say(A, 'friends', 'anyone?');
ok('friends: none online: NO_ONE_ONLINE', x.r === 'NO_ONE_ONLINE' && !x.s.length, x);
online(D.c);
x = say(K, 'friends', 'hi');
ok('friends: only removed friends: NO_ONE_ONLINE', x.r === 'NO_ONE_ONLINE', x);

// ---- mutes and the rate limit (the global chat's)
clear();
let codes = []; for (let i = 0; i < 6; i++) codes.push(pg.err(`select public.chat_group('party', 'spam ${i}')`, A.u));
ok('rate limit: 5 in a burst, the 6th CHAT_RATE', codes.slice(0, 5).every((c) => c === 'NO_ERROR') && codes[5] === 'CHAT_RATE', codes);
ok('rate limit: shared with the global chat (chat_send refused too)', pg.err(`select public.chat_send('global', 'x')`, A.u) === 'CHAT_RATE');
clear();
pg.q(`insert into private.chat_mutes (account_id, until) values ('${B.u}', now() + interval '1 hour') on conflict (account_id) do update set until = excluded.until`);
x = say(B, 'party', 'can I talk');
ok('muted: MUTED, nothing sent', x.r === 'MUTED' && !x.s.length, x);

// ---- grants and re-running
ok('anon may not run it', pg.one(`select has_function_privilege('anon', 'public.chat_group(text, text)', 'execute')`) === 'f');
ok('authenticated may', pg.one(`select has_function_privilege('authenticated', 'public.chat_group(text, text)', 'execute')`) === 't');
let again = 'ok'; try { pg.migrate('20261222100000_chat_channels.sql'); } catch (e) { again = String(e.stderr || e.message).slice(0, 200); }
ok('the migration runs again cleanly', again === 'ok', again);
ok('still works after re-running', say(A, 'party', 'after').r === 'NO_ERROR');
done();
