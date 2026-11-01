// The website's forum, on the server (server/supabase/migrations/20261111120000_forum.sql): every migration on a plain
// local Postgres (tests/sql/pg.mjs; skipped when there is none), then:
//   * sign-up from the website: the same metadata as the launcher (username, birth date, gender, terms) makes the same
//     profile the game reads, and the name is then taken for the game too;
//   * the ranks: 12 Olympians, the thresholds, points = topics x 3 + replies, deleted posts not counted;
//   * the word filter: Hebrew / English / Spanish words, leetspeak, repeated letters, separators, niqqud and final
//     letters refused; innocent words (class, assassin, Scunthorpe, computadora, אמזונה, מזונות, כוס מים ...) accepted;
//     the site's own copy (forum-filter.js) gives the same answers;
//   * lengths, the pace (one post per 20 s), Announcements for forum admins only, the admin list SQL-only;
//   * ownership: only one's own post is edited or deleted; the tables are closed to direct writes and reads;
//   * who may post: no profile, an unfinished account, an anticheat ban are refused;
//   * locks, pins, moves, deleting a topic with replies, pages and the order of topics;
//   * the file runs twice without harm, and on top of a database without it (the live v33 one).
//   node tests/forum_sql.mjs        (SITE_DIR: the website's checkout, for its forum-filter.js; default ../wt/site-forum)
import { startPg, pgAvailable } from './sql/pg.mjs';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); };
const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
else {
  const pg = await startPg({ db: process.env.PG_DB || 'forum_test' });
  const TV = pg.one(`select private.legal() ->> 'terms_version'`);
  // a call as a signed-in player through the API (role authenticated, its JWT claims), or as anon
  const api = (sql, uid) => `set request.jwt.claims = '${JSON.stringify(uid ? { role: 'authenticated', sub: uid } : { role: 'anon' })}'; set role ${uid ? 'authenticated' : 'anon'}; ${sql}`;
  const as = (uid, sql) => pg.q(api(sql, uid), uid);
  const asErr = (uid, sql) => pg.err(api(sql, uid), uid);
  const json = (uid, sql) => JSON.parse(as(uid, sql)[0]);
  const back = () => pg.q(`update public.forum_posts set created_at = created_at - interval '1 minute'`); // past the pace

  // ---- sign-up as the website does it (the launcher's own metadata)
  const signup = (email, meta, app = { provider: 'email' }) => pg.err(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values (${lit(email)}, ${lit(JSON.stringify(meta))}, ${lit(JSON.stringify(app))})`);
  const reg = (u, email) => signup(email, { username: u, birth_date: '2000-05-05', gender: 'female', terms_version: TV });
  const idOf = (email) => pg.one(`select id from auth.users where email = ${lit(email)}`);
  ok('site sign-up (username, email, birth date, gender, terms): accepted', reg('Ariadne', 'ari@example.com') === 'NO_ERROR');
  const A = idOf('ari@example.com');
  ok('site sign-up: the game\'s profile is made (username, normalized name, details) and the account is ready',
    pg.one(`select username || '|' || username_norm || '|' || birth_date || '|' || gender || '|' || terms_version from public.profiles where id = '${A}'`) === `Ariadne|ariadne|2000-05-05|female|${TV}`
    && pg.one(`select private.account_ready('${A}')`) === 't');
  ok('site sign-up: the name is now taken for the launcher and the game too (username_status)', as(null, `select public.username_status('ARIADNE')`)[0] === 'TAKEN');
  ok('site sign-up: a username taken in the game is refused (USERNAME_TAKEN)', reg('ariadne', 'other@example.com') === 'USERNAME_TAKEN');
  ok('site sign-up: the game\'s username rules (a leading digit) are applied', reg('9lives', 'nine@example.com') === 'USERNAME_INVALID');
  ok('site sign-up: under 13 is refused, as in the launcher', signup('kid@example.com', { username: 'Kiddo', birth_date: new Date().toISOString().slice(0, 10), gender: 'male', terms_version: TV }) === 'TOO_YOUNG');
  ok('site sign-up: a Google account is never refused and has no profile until it finishes', signup('g@gmail.com', { sub: '1', iss: 'https://accounts.google.com' }, { provider: 'google' }) === 'NO_ERROR');
  const G = idOf('g@gmail.com');
  ok('finishing a Google account on the site (complete_profile) makes the game profile', as(G, `select public.complete_profile('Gorgo', '1999-01-01', 'other', '${TV}') ->> 'ready'`)[0] === 'true');

  for (const [u, e] of [['Brontes', 'b@example.com'], ['Circe', 'c@example.com'], ['Daphne', 'd@example.com'], ['Echo', 'e@example.com']]) reg(u, e);
  const B = idOf('b@example.com'), C = idOf('c@example.com'), D = idOf('d@example.com'), E = idOf('e@example.com');
  pg.q(`set test.incomplete = 'on'; insert into auth.users (email, raw_user_meta_data) values ('oldie@players.serpents-oath.invalid', '{"username":"oldie"}')`);
  const OLD = idOf('oldie@players.serpents-oath.invalid');

  // ---- the categories
  const home = json(null, 'select public.forum_home()');
  const ids = home.categories.map((c) => c.id);
  ok('16 categories, in order, with three languages each', ids.length === 16 && ids[0] === 'announcements' && ids.includes('quests') && ids.includes('items') && ids.includes('builds') && ids.includes('jobs')
    && home.categories.every((c) => c.name.he && c.name.en && c.name.es && c.blurb.he && c.blurb.en && c.blurb.es), ids);
  ok('only Announcements is for admins', home.categories.filter((c) => c.admin_only).map((c) => c.id).join() === 'announcements');
  ok('anon may read the categories table directly', asErr(null, 'select count(*) from public.forum_categories') === 'NO_ERROR');

  // ---- the ranks
  const rank = (p) => JSON.parse(pg.one(`select private.forum_rank_of(${p})`));
  const R = json(null, 'select public.forum_ranks()');
  ok('12 ranks, Hestia 1 ... Zeus 12, thresholds rising', R.ranks.length === 12 && R.ranks[0].god === 'hestia' && R.ranks[11].god === 'zeus' && R.ranks[11].lv === 12
    && R.ranks.every((r, i) => i === 0 || r.min > R.ranks[i - 1].min) && R.points_topic === 3 && R.points_reply === 1);
  ok('rank of 0 points: 1 Hestia, next at 5', (() => { const r = rank(0); return r.lv === 1 && r.god === 'hestia' && r.next === 5; })());
  ok('rank at the edges: 4 -> 1, 5 -> 2, 14 -> 2, 15 -> 3', rank(4).lv === 1 && rank(5).lv === 2 && rank(14).lv === 2 && rank(15).lv === 3);
  ok('rank at the top: 1299 -> 11 Hera, 1300 -> 12 Zeus (no next), 99999 -> 12', rank(1299).god === 'hera' && rank(1300).god === 'zeus' && rank(1300).next === null && rank(99999).lv === 12);

  // ---- posting, points, cards
  const newTopic = (uid, cat, title, body) => asErr(uid, `select public.forum_new_topic(${lit(cat)}, ${lit(title)}, ${lit(body)})`);
  ok('a player starts a topic in Quests', newTopic(A, 'quests', 'Where is the Herald\'s Road?', 'I am lost after Elaia.\nAny tips?') === 'NO_ERROR');
  const T1 = +pg.one(`select id from public.forum_topics where title like 'Where is%'`);
  ok('the pace: a second post within 20 s is refused (RATE_LIMITED)', asErr(A, `select public.forum_reply(${T1}, 'one more thing')`) === 'RATE_LIMITED');
  back();
  ok('... and taken after 20 s', asErr(A, `select public.forum_reply(${T1}, 'one more thing')`) === 'NO_ERROR');
  back();
  const reply = (uid, t, body) => { const r = asErr(uid, `select public.forum_reply(${t}, ${lit(body)})`); back(); return r; };
  ok('another player replies', reply(B, T1, 'Follow the herald north of Athens.') === 'NO_ERROR');
  let card = JSON.parse(pg.one(`select private.forum_card('${A}')`));
  ok('points: 1 topic x 3 + 1 reply = 4: rank 1, 2 posts', card.points === 4 && card.posts === 2 && card.rank.lv === 1 && card.u === 'Ariadne' && !!card.joined, card);
  reply(A, T1, 'Thanks!');
  card = JSON.parse(pg.one(`select private.forum_card('${A}')`));
  ok('one more reply: 5 points: rank 2 Demeter', card.points === 5 && card.rank.god === 'demeter' && card.rank.lv === 2, card);
  const lastA = pg.one(`select id from public.forum_posts where author_id = '${A}' and not is_op order by id desc limit 1`);
  ok('deleting one\'s own reply', asErr(A, `select public.forum_delete(${lastA})`) === 'NO_ERROR');
  card = JSON.parse(pg.one(`select private.forum_card('${A}')`));
  ok('a deleted post does not count: back to 4 points, rank 1', card.points === 4 && card.rank.lv === 1, card);

  const T = json(null, `select public.forum_topic(${T1}, 1)`);
  ok('reading a topic (anon): the posts in order, each with its author card (name, join date, rank, posts)', T.posts.length === 3 && T.posts[0].op === true
    && T.posts[0].author.u === 'Ariadne' && T.posts[0].author.rank.lv === 1 && T.posts[0].author.posts === 2 && T.posts[2].author.u === 'Brontes'
    && T.posts[0].body === 'I am lost after Elaia.\nAny tips?' && T.topic.replies === 2 && T.can_reply === false);
  ok('the topic page never shows an account id or an email', !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(JSON.stringify(T)) && !/@example\.com/.test(JSON.stringify(T)));
  ok('signed in: "mine" marks one\'s own posts, and may reply', (() => { const t = json(A, `select public.forum_topic(${T1}, 1)`); return t.posts[0].mine === true && t.posts[2].mine === false && t.can_reply === true; })());
  const U = json(null, `select public.forum_user('ariadne')`);
  ok('a player\'s page: username, join date, rank, counts, newest topics, no ids', U.username === 'Ariadne' && U.topics === 1 && U.replies === 1 && U.rank.god === 'hestia'
    && U.recent.length === 1 && U.recent[0].category.id === 'quests' && U.me === false && !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(JSON.stringify(U)));
  ok('forum_user: an unknown name is NOT_FOUND', asErr(null, `select public.forum_user('nobody_here')`) === 'NOT_FOUND');
  ok('forum_me: anon / a player / an admin flag', json(null, 'select public.forum_me()').signed_in === false && (() => { const m = json(A, 'select public.forum_me()'); return m.username === 'Ariadne' && m.ready === true && m.admin === false && m.banned === false; })());

  // ---- the word filter
  const prob = (t) => pg.one(`select coalesce(private.forum_problem(${lit(t)}), 'ok')`);
  const BAD = ['fuck', 'Fuck off', 'FUCK', 'what the f.u.c.k', 'f u c k', 'fuuuuuck', 'sh1t', 'sh!t', '5h1t', 'a55', 'you are a bitch', 'motherfucking idiot', 'fucking', 'bullshit',
    'Ass', 'cunt', 'ｆｕｃｋ', 'n1gger', 'puta', 'hijo de puta', 'mierda', 'Coño', 'cabrón', 'gilipollas', 'joder', 'pendejo',
    'זונה', 'בן זונה', 'וזונה', 'הזונות', 'זֹונָה', 'שרמוטה', 'יא שרמוטות', 'כוס אמא שלך', 'כוסאמק', 'כוס אמק', 'מניאק', 'לך תזדיין', 'ביץ\'', 'חרא'];
  const GOOD = ['class', 'assassin', 'Scunthorpe', 'pass the bass', 'Assassins and classes', 'cockpit', 'Dickens', 'Hitchcock', 'shiitake', 'analysis', 'therapist', 'grape',
    '455 gold', 'title 1337', 'computadora', 'disputa', 'cono de helado', 'concha', 'zorro', 'las clases', 'Asterion of the Labyrinth',
    'אמזונה', 'אמזונות ממירינה', 'מזונות', 'כוס מים', 'כוסות יין', 'שיט בים', 'כלי זין', 'תחת העץ', 'כלבה שמירה', 'שלום לכולם', 'Kallimachos the Polemarch',
    'Hello! How do I get to Thebes?', 'Is the Hydra of Lerna hard?'];
  const badMiss = BAD.filter((t) => prob(t) !== 'PROFANITY'), goodHit = GOOD.filter((t) => prob(t) !== 'ok');
  ok(`the filter refuses all ${BAD.length} curse texts (HE/EN/ES, leetspeak, separators, repeats, niqqud, final letters)`, badMiss.length === 0, badMiss);
  ok(`the filter accepts all ${GOOD.length} innocent texts (no false positives)`, goodHit.length === 0, goodHit);
  ok('a topic title with a curse is refused (PROFANITY)', newTopic(B, 'general', 'This shit is great', 'hello there') === 'PROFANITY');
  ok('a post body with a curse is refused (PROFANITY)', newTopic(B, 'general', 'Hello', 'hello מניאק') === 'PROFANITY' && asErr(B, `select public.forum_reply(${T1}, 'puta madre')`) === 'PROFANITY');
  { const op1 = pg.one(`select id from public.forum_posts where topic_id = ${T1} and is_op`); const r = asErr(A, `select public.forum_edit(${op1}, 'fuck this')`); ok('an edit cannot sneak a curse in', r === 'PROFANITY', r); }
  ok('the filter list is public for the site (forum_filter_words)', json(null, 'select public.forum_filter_words()').length > 100);
  ok('word list: SQL only to change it (FORBIDDEN from the API)', asErr(A, `select public.forum_word_add('badword')`) !== 'NO_ERROR');
  ok('word list: Roy adds a word in the SQL Editor, and it is refused at once', pg.one(`select public.forum_word_add('Grumblefrog')`) === 'grumblefrog' && prob('you grumblefrog') === 'PROFANITY'
    && pg.one(`select public.forum_word_remove('grumblefrog')`) === 't' && prob('you grumblefrog') === 'ok');

  // the site's copy agrees on every text
  const SITE = process.env.SITE_DIR || path.resolve(HERE, '../../wt/site-forum');
  const ff = path.join(SITE, 'forum-filter.js');
  if (!existsSync(ff)) ok('the site\'s forum-filter.js (skipped: not found at ' + ff + ')', true);
  else {
    const F = createRequire(import.meta.url)(ff);
    const compiled = F.compile(json(null, 'select public.forum_filter_words()'));
    const extra = ['f-u-c-k', 'Sh*t', 'p.u.t.a', 'mi3rda', 'וְהַזּוֹנָה', 'ככוסית', 'b i t c h', 'class act', 'kick-ass', 'ass-kicking', '$hit', 'a$$', 'פאקינג', 'Pussy cat'];
    const diff = [...BAD, ...GOOD, ...extra].filter((t) => (F.problem(t, compiled) || 'ok') !== prob(t));
    ok(`the site's filter gives the server's answer on all ${BAD.length + GOOD.length + extra.length} texts`, diff.length === 0, diff.map((t) => [t, F.problem(t, compiled), prob(t)]));
  }

  // ---- lengths
  back();
  ok('a title of 2 characters is refused (TITLE_LENGTH)', newTopic(B, 'general', 'Hi', 'hello there') === 'TITLE_LENGTH');
  ok('a title of 121 characters is refused; 120 is taken', newTopic(B, 'general', 'x'.repeat(121), 'hello there') === 'TITLE_LENGTH' && newTopic(B, 'general', 'y'.repeat(120), 'hello there') === 'NO_ERROR');
  back();
  ok('a body of 10001 characters is refused (BODY_LENGTH); an empty one too', newTopic(B, 'general', 'Long one', 'z'.repeat(10001)) === 'BODY_LENGTH' && newTopic(B, 'general', 'Empty one', '   \n ') === 'BODY_LENGTH');
  back();
  ok('a body of 10000 characters is taken', newTopic(B, 'general', 'Long one', 'z'.repeat(10000)) === 'NO_ERROR');
  back();

  // ---- ownership and the closed tables
  const opOf = (t) => pg.one(`select id from public.forum_posts where topic_id = ${t} and is_op`);
  const replyOfB = pg.one(`select id from public.forum_posts where topic_id = ${T1} and author_id = '${B}' limit 1`);
  ok('edit: one\'s own post (and the title of one\'s own topic)', asErr(A, `select public.forum_edit(${opOf(T1)}, 'I am lost after Elaia. Help!', 'Where is the Herald''s Road? (solved)')`) === 'NO_ERROR'
    && pg.one(`select title from public.forum_topics where id = ${T1}`) === 'Where is the Herald\'s Road? (solved)' && pg.one(`select edited_at is not null from public.forum_posts where id = ${opOf(T1)}`) === 't');
  ok('edit: someone else\'s post is refused (NOT_OWNER)', asErr(A, `select public.forum_edit(${replyOfB}, 'changed by A')`) === 'NOT_OWNER');
  ok('delete: someone else\'s post is refused (NOT_OWNER)', asErr(A, `select public.forum_delete(${replyOfB})`) === 'NOT_OWNER');
  ok('the tables refuse direct writes from players (update / insert / delete)', asErr(B, `update public.forum_posts set body = 'x' where id = ${replyOfB}`) !== 'NO_ERROR'
    && asErr(B, `insert into public.forum_posts (topic_id, body) values (${T1}, 'direct')`) !== 'NO_ERROR' && asErr(A, `delete from public.forum_posts where id = ${replyOfB}`) !== 'NO_ERROR'
    && asErr(A, `update public.forum_topics set pinned = true where id = ${T1}`) !== 'NO_ERROR');
  ok('the tables refuse direct reads (author ids stay hidden)', asErr(null, 'select * from public.forum_posts') !== 'NO_ERROR' && asErr(A, 'select * from public.forum_topics') !== 'NO_ERROR');
  ok('anon cannot write at all', asErr(null, `select public.forum_reply(${T1}, 'hello')`) !== 'NO_ERROR' && asErr(null, `select public.forum_new_topic('general', 'Hello', 'hello')`) !== 'NO_ERROR');
  ok('a topic with someone else\'s replies cannot be deleted by its author (TOPIC_HAS_REPLIES)', asErr(A, `select public.forum_delete(${opOf(T1)})`) === 'TOPIC_HAS_REPLIES');
  newTopic(C, 'offtopic', 'My lonely topic', 'nobody answers'); back();
  const TC = +pg.one(`select id from public.forum_topics where title = 'My lonely topic'`);
  ok('a topic with no one else\'s replies: its author deletes it, and it is gone', asErr(C, `select public.forum_delete(${opOf(TC)}) ->> 'topic_deleted'`) === 'NO_ERROR'
    && asErr(null, `select public.forum_topic(${TC}, 1)`) === 'NOT_FOUND');

  // ---- who may post
  ok('an account without a profile (Google, not finished) cannot post (NO_PROFILE)', (() => { signup('g2@gmail.com', { sub: '2', iss: 'x' }, { provider: 'google' }); return newTopic(idOf('g2@gmail.com'), 'general', 'Hello all', 'hi there'); })() === 'NO_PROFILE');
  ok('an unfinished account (no birth date, no terms) cannot post (PROFILE_INCOMPLETE)', newTopic(OLD, 'general', 'Hello all', 'hi there') === 'PROFILE_INCOMPLETE');
  pg.q(`insert into private.anticheat_kicks (account_id, until, reason) values ('${D}', 'infinity', 'anticheat: test')`);
  ok('an account banned by the anticheat cannot post or reply (BANNED)', newTopic(D, 'general', 'Hello all', 'hi there') === 'BANNED' && asErr(D, `select public.forum_reply(${T1}, 'hi')`) === 'BANNED');
  ok('... and its page says so (forum_me banned)', json(D, 'select public.forum_me()').banned === true);
  pg.q(`update private.anticheat_kicks set lifted_at = now() where account_id = '${D}'`);
  ok('a lifted ban: may post again', newTopic(D, 'general', 'Back again', 'hi there') === 'NO_ERROR');
  back();

  // ---- admins and announcements
  ok('Announcements: a player cannot start a topic there (ADMIN_ONLY)', newTopic(B, 'announcements', 'Free gold', 'not really') === 'ADMIN_ONLY');
  ok('forum admins: SQL only (FORBIDDEN through the API, as the game\'s GM list)', asErr(A, `select public.forum_admin_add('Ariadne')`) !== 'NO_ERROR'
    && pg.err(`set request.jwt.claims = '{"role":"authenticated"}'; select public.forum_admin_add('Ariadne')`) === 'FORBIDDEN');
  ok('forum_admin_add by username in the SQL Editor', JSON.parse(pg.one(`select public.forum_admin_add('echo', 'Roy')`)).username === 'Echo');
  ok('forum_admin_add: an unknown name is NO_SUCH_PLAYER', pg.err(`select public.forum_admin_add('nobody_xyz')`) === 'NO_SUCH_PLAYER');
  ok('forum_admin_list shows the admin', JSON.parse(pg.one('select public.forum_admin_list()')).map((x) => x.username).join() === 'Echo');
  ok('an admin starts a topic in Announcements', newTopic(E, 'announcements', 'Version 34 is coming', 'Soon.') === 'NO_ERROR');
  const TA = +pg.one(`select id from public.forum_topics where title = 'Version 34 is coming'`);
  ok('players may reply to an announcement', reply(B, TA, 'Great news') === 'NO_ERROR');
  ok('the admin\'s card carries the admin badge', JSON.parse(pg.one(`select private.forum_card('${E}')`)).admin === true);
  ok('forum_mod: a player cannot (NOT_FORUM_ADMIN)', asErr(A, `select public.forum_mod(${T1}, 'pin')`) === 'NOT_FORUM_ADMIN');
  ok('forum_mod: an unknown action is ACTION_INVALID', asErr(E, `select public.forum_mod(${T1}, 'explode')`) === 'ACTION_INVALID');
  ok('lock: no more replies from players (TOPIC_LOCKED), no edits either', asErr(E, `select public.forum_mod(${T1}, 'lock')`) === 'NO_ERROR'
    && asErr(B, `select public.forum_reply(${T1}, 'late answer')`) === 'TOPIC_LOCKED' && asErr(A, `select public.forum_edit(${opOf(T1)}, 'edit while locked')`) === 'TOPIC_LOCKED');
  ok('... the admin may still reply in a locked topic', reply(E, T1, 'Locked: solved.') === 'NO_ERROR');
  asErr(E, `select public.forum_mod(${T1}, 'unlock')`);
  ok('move: the topic goes to another category', asErr(E, `select public.forum_mod(${T1}, 'move', 'help')`) === 'NO_ERROR' && pg.one(`select category_id from public.forum_topics where id = ${T1}`) === 'help'
    && asErr(E, `select public.forum_mod(${T1}, 'move', 'nowhere')`) === 'CATEGORY_INVALID');
  ok('an admin deletes anyone\'s post', asErr(E, `select public.forum_delete(${replyOfB})`) === 'NO_ERROR' && pg.one(`select deleted_at is not null from public.forum_posts where id = ${replyOfB}`) === 't');
  ok('an admin deletes a topic with replies, and restores it', asErr(E, `select public.forum_delete(${opOf(T1)})`) === 'NO_ERROR' && asErr(null, `select public.forum_topic(${T1}, 1)`) === 'NOT_FOUND'
    && asErr(E, `select public.forum_mod(${T1}, 'restore')`) === 'NO_ERROR' && asErr(null, `select public.forum_topic(${T1}, 1)`) === 'NO_ERROR');
  ok('the admin\'s actions are in the admin log', +pg.one(`select count(*) from private.admin_log where action like 'forum_%'`) >= 5);
  ok('forum_admin_remove', pg.one(`select public.forum_admin_remove('Echo')`) === 't' && newTopic(E, 'announcements', 'Another one', 'Soon.') === 'ADMIN_ONLY');

  // ---- pages and order
  for (let i = 1; i <= 27; i++) pg.q(`set test.uid = '${C}'; insert into public.forum_topics (category_id, author_id, title, last_post_at) values ('trading', '${C}', 'Selling item ${i}', now() - interval '${100 - i} minutes')`);
  const t27 = pg.one(`select id from public.forum_topics where title = 'Selling item 3'`);
  pg.q(`update public.forum_topics set pinned = true where id = ${t27}`);
  const p1 = json(null, `select public.forum_topics('trading', 1)`), p2 = json(null, `select public.forum_topics('trading', 2)`);
  ok('topics: 25 a page, 2 pages for 27', p1.topics.length === 25 && p2.topics.length === 2 && p1.pages === 2 && p1.total === 27);
  ok('topics: pinned first, then the newest activity', p1.topics[0].title === 'Selling item 3' && p1.topics[0].pinned === true && p1.topics[1].title === 'Selling item 27' && p2.topics[1].title === 'Selling item 1');
  ok('topics: a page past the end shows the last page', json(null, `select public.forum_topics('trading', 9)`).page === 2);
  ok('topics: can_post for a ready player, not for anon', json(B, `select public.forum_topics('trading', 1)`).can_post === true && p1.can_post === false);
  ok('topics: an unknown category is NOT_FOUND', asErr(null, `select public.forum_topics('nope', 1)`) === 'NOT_FOUND');
  newTopic(B, 'guilds', 'Recruiting for the Myrmidons', 'Join us'); back();
  const TG = +pg.one(`select id from public.forum_topics where title = 'Recruiting for the Myrmidons'`);
  for (let i = 1; i <= 24; i++) pg.q(`insert into public.forum_posts (topic_id, author_id, body, created_at) values (${TG}, '${C}', 'reply ${i}', now() - interval '${30 - i} minutes')`);
  pg.q(`select private.forum_topic_refresh(${TG})`);
  const g1 = json(null, `select public.forum_topic(${TG}, 1)`), gl = json(null, `select public.forum_topic(${TG}, 0)`);
  ok('posts: 20 a page; page 0 is the last (5 posts on page 2 of 25)', g1.posts.length === 20 && g1.pages === 2 && gl.page === 2 && gl.posts.length === 5 && g1.total === 25);
  const rr = json(A, `select public.forum_reply(${TG}, 'I want to join')`); back();
  ok('a reply answers with the page it is on', rr.page === 2 && rr.topic === TG);
  ok('the topic list shows the reply count and the last poster', (() => { const t = json(null, `select public.forum_topics('guilds', 1)`).topics[0]; return t.replies === 25 && t.last_by === 'Ariadne'; })());
  const h2 = json(null, 'select public.forum_home()');
  const g = h2.categories.find((c) => c.id === 'guilds');
  ok('the front page: counts and the newest post per category', g.topics === 1 && g.posts === 26 && g.last.title === 'Recruiting for the Myrmidons' && g.last.by === 'Ariadne' && h2.stats.members >= 7);

  // ---- running it again, and on top of the live database (everything before the forum)
  const words = pg.one('select count(*) from private.forum_words'), cats = pg.one('select count(*) from public.forum_categories');
  let again = 'NO_ERROR'; try { pg.migrate('20261111120000_forum.sql'); } catch (e) { again = String(e.stderr || e.message).slice(0, 300); }
  ok('the forum file runs again without harm (same words, same categories, posts kept)', again === 'NO_ERROR' && pg.one('select count(*) from private.forum_words') === words
    && pg.one('select count(*) from public.forum_categories') === cats && +pg.one('select count(*) from public.forum_posts') > 30, again);
  const live = await startPg({ db: (process.env.PG_DB || 'forum_test') + '_live', upTo: '20261110200000' });
  const standalone = process.env.FORUM_SETUP || '/mnt/project-files/serpents-oath/forum/forum-setup.sql';
  const file = existsSync(standalone) ? standalone : path.resolve(HERE, '../server/supabase/migrations/20261111120000_forum.sql');
  const runFile = () => { try { live.q(readFileSync(file, 'utf8')); return 'NO_ERROR'; } catch (e) { return String(e.stderr || e.message).slice(0, 300); } };
  const r1 = runFile(), r2 = runFile();
  ok(`${path.basename(file)} on a database with everything before it (as the live v33 one), twice`, r1 === 'NO_ERROR' && r2 === 'NO_ERROR' && live.one('select count(*) from public.forum_categories') === '16', [r1, r2]);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
