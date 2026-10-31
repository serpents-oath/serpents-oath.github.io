-- =====================================================================================================================
-- The Serpent's Oath: THE FORUM on the website (Roy 31.10: "Make the site have Sign in and Register ... Build a full forum
-- where you can write whatever you want, by topics ... make it impossible to write curse words ... Under each existing
-- user show the date the account was opened, and by number of replies + posts they go up in levels, from 1 to the number
-- of Olympian gods").
-- The site (serpents-oath.github.io: forum.html, account.html, user.html) signs in with the SAME Supabase accounts as the
-- launcher and the game (one account for everything); this file is only the forum's part of the database.
-- Runs after every earlier migration (it uses phase B's profiles and admin_log, the account's private.account_ready(),
-- the anticheat's private.ac_kicked_uid(), private.ac_account_of() and private.ac_sql_only()). It can be run again:
-- tables are created if missing, functions and policies are replaced, the categories are upserted, the word list only
-- gains the words it is missing (words Roy added or removed by hand stay as he left them).
--
-- Security model (the game's own): row level security is on for every forum table and the players may not touch them
-- directly; the site reads through the forum_* functions below (anyone, signed in or not) and writes through the other
-- forum_* functions (signed-in players), which check the caller (auth.uid()) and every rule. The tables' own triggers
-- check the lengths and the word filter again, so no future write path can skip them.
--   * Reading: forum_home(), forum_topics(category, page), forum_topic(topic, page), forum_user(username), forum_me(),
--     forum_ranks(), forum_filter_words(). Authors appear by USERNAME only (never an account id or an email), with the
--     join date, the rank and the post count.
--   * Writing (signed in, the account finished as the game asks: profile, age, current terms; not banned by the
--     anticheat): forum_new_topic(category, title, body), forum_reply(topic, body), forum_edit(post, body, title),
--     forum_delete(post). A player edits and deletes only their own posts.
--   * Forum admins (a list in the private schema, set only from the SQL Editor like the game's GMs):
--       select public.forum_admin_add('username', 'note');   select public.forum_admin_remove('username');
--       select public.forum_admin_list();
--     A forum admin may start topics in Announcements, pin / unpin, lock / unlock, move, delete and restore any topic
--     (forum_mod(topic, action, category)) and delete any post (forum_delete). They get an ADMIN badge on their posts.
--   * The word filter (Hebrew, English, Spanish): private.forum_words. Add or remove a word in the SQL Editor:
--       select public.forum_word_add('word');   select public.forum_word_remove('word');
--     (forum_word_add('a phrase of words', 'p') for a phrase, 's' for a stem that is never part of an innocent word.)
-- Error codes (P0001, the site turns each into the player's text): NOT_SIGNED_IN, NO_PROFILE, PROFILE_INCOMPLETE, BANNED,
--   NOT_FOUND, CATEGORY_INVALID, ADMIN_ONLY, TOPIC_LOCKED, NOT_OWNER, NOT_FORUM_ADMIN, TOPIC_HAS_REPLIES,
--   TITLE_LENGTH, BODY_LENGTH, PROFANITY, RATE_LIMITED, ACTION_INVALID; from the SQL-only functions FORBIDDEN, NO_SUCH_PLAYER,
--   WORD_INVALID.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- Settings and ranks
-- ---------------------------------------------------------------------------------------------------------------------
-- rate_s: at least this many seconds between two posts (topics and replies) of one player; the lengths count characters
create or replace function private.forum_cfg() returns jsonb
language sql immutable set search_path = ''
as $$ select '{"rate_s": 20, "title_min": 3, "title_max": 120, "body_min": 2, "body_max": 10000,
               "topics_per_page": 25, "posts_per_page": 20, "points_topic": 3, "points_reply": 1}'::jsonb $$;
revoke all on function private.forum_cfg() from public, anon, authenticated;

-- The ranks: the twelve Olympians, from the hearth to the throne of the sky. A new player sits by Hestia's hearth; the
-- climb goes out through Demeter's fields, Hephaestus's forge (you start to make things) and Hermes's roads (your words
-- travel), into Artemis's wilds and to Aphrodite (people warm to you), Ares (you hold your ground), Apollo (your words
-- shed light) and Athena (others come to you for counsel), then to the three eldest powers: Poseidon's sea, Hera,
-- queen of Olympus, and Zeus, king of the sky. Points: a topic 3, a reply 1 (deleted posts do not count). The thresholds
-- grow about one and a half times per rank, so the first ranks come quickly and Zeus takes about 1300 points.
create or replace function private.forum_ranks() returns jsonb
language sql immutable set search_path = ''
as $$ select '[{"lv": 1, "god": "hestia", "min": 0}, {"lv": 2, "god": "demeter", "min": 5}, {"lv": 3, "god": "hephaestus", "min": 15},
  {"lv": 4, "god": "hermes", "min": 30}, {"lv": 5, "god": "artemis", "min": 60}, {"lv": 6, "god": "aphrodite", "min": 100},
  {"lv": 7, "god": "ares", "min": 160}, {"lv": 8, "god": "apollo", "min": 250}, {"lv": 9, "god": "athena", "min": 400},
  {"lv": 10, "god": "poseidon", "min": 600}, {"lv": 11, "god": "hera", "min": 900}, {"lv": 12, "god": "zeus", "min": 1300}]'::jsonb $$;
revoke all on function private.forum_ranks() from public, anon, authenticated;

create or replace function public.forum_ranks() returns jsonb
language sql stable security definer set search_path = ''
as $$ select jsonb_build_object('ranks', private.forum_ranks(), 'points_topic', (private.forum_cfg() ->> 'points_topic')::int,
  'points_reply', (private.forum_cfg() ->> 'points_reply')::int) $$;

-- the rank for a number of points: {lv, god, min, next (the next rank's min, or null at Zeus)}
create or replace function private.forum_rank_of(p_points int) returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object('lv', (r ->> 'lv')::int, 'god', r ->> 'god', 'min', (r ->> 'min')::int,
    'next', (select (n ->> 'min')::int from jsonb_array_elements(private.forum_ranks()) n where (n ->> 'lv')::int = (r ->> 'lv')::int + 1))
  from jsonb_array_elements(private.forum_ranks()) r
  where (r ->> 'min')::int <= greatest(0, coalesce(p_points, 0))
  order by (r ->> 'min')::int desc limit 1
$$;
revoke all on function private.forum_rank_of(int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Forum admins (SQL Editor only, as the game's GMs: private.ac_sql_only refuses any call that carries a player's JWT)
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.forum_admins (
  account_id uuid primary key references public.profiles (id) on delete cascade,
  note       text check (char_length(note) <= 200),
  at         timestamptz not null default now()
);
alter table private.forum_admins enable row level security;
revoke all on private.forum_admins from public, anon, authenticated;

create or replace function private.forum_is_admin(p_uid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_uid is not null and exists (select 1 from private.forum_admins a where a.account_id = p_uid) $$;
revoke all on function private.forum_is_admin(uuid) from public, anon, authenticated;

-- by a username, a character's name or the account's id. Returns {account_id, username}. Errors: FORBIDDEN, NO_SUCH_PLAYER.
create or replace function public.forum_admin_add(p_name text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid;
begin
  perform private.ac_sql_only();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  insert into private.forum_admins (account_id, note) values (a, left(p_note, 200))
    on conflict (account_id) do update set note = coalesce(excluded.note, forum_admins.note);
  insert into private.admin_log (user_id, action, detail) values (null, 'forum_admin_add', jsonb_build_object('account', a, 'by', 'sql'));
  return jsonb_build_object('account_id', a, 'username', (select username from public.profiles where id = a));
end $$;

create or replace function public.forum_admin_remove(p_name text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid; n int;
begin
  perform private.ac_sql_only();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  delete from private.forum_admins where account_id = a;
  get diagnostics n = row_count;
  insert into private.admin_log (user_id, action, detail) values (null, 'forum_admin_remove', jsonb_build_object('account', a, 'by', 'sql'));
  return n > 0;
end $$;

create or replace function public.forum_admin_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.ac_sql_only();
  return coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'note', x.note, 'at', x.at) order by x.at)
    from private.forum_admins x join public.profiles p on p.id = x.account_id), '[]'::jsonb);
end $$;
revoke all on function public.forum_admin_add(text, text), public.forum_admin_remove(text), public.forum_admin_list() from public, anon, authenticated;
grant execute on function public.forum_admin_add(text, text), public.forum_admin_remove(text), public.forum_admin_list() to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- The word filter. The site runs the same steps in the browser (forum-filter.js) on the list forum_filter_words() hands
-- out, for an instant message; these are the ones that count.
--   1. The text is normalized: Unicode NFKC, lower case, Hebrew points (niqqud) and cantillation dropped, the Hebrew final
--      letters made ordinary (ך ם ן ף ץ -> כ מ נ פ צ), accents dropped (ñ kept), quote marks and the geresh dropped, the
--      symbols @ -> a, $ -> s, and ! before a letter -> i.
--   2. Its words: split at everything that is not a letter or a digit. In a word with a Latin letter, the digits read
--      as letters (0 o, 1 i, 3 e, 4 a, 5 s, 7 t), so "sh1t" is caught and "455" stays a number. Also each run of text
--      between spaces with its inside punctuation dropped ("f.u.c.k", "fu-ck"), and runs of single letters joined
--      ("f u c k").
--   3. A listed word must be a WHOLE word ("class", "assassin", "Scunthorpe" and "computadora" are fine), each of its
--      letters may repeat ("fuuuuck"), and a Hebrew one may carry up to two of the prefixes ו ה ב ל ש כ ("וזונה");
--      a phrase ('p') must be whole words in a row; a stem ('s') counts inside any word.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.forum_norm(p text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select regexp_replace(replace(replace(
      translate(
        translate(
          translate(
            regexp_replace(
              lower(translate(normalize(coalesce(p, ''), NFKC), 'ÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÇÝÑ', 'áàâäãåéèêëíìîïóòôöõúùûüçýñ')),
              '[֑-ׇ]', '', 'g'),
            'ךםןףץ', 'כמנפצ'),
          'áàâäãåéèêëíìîïóòôöõúùûüçý', 'aaaaaaeeeeiiiiooooouuuucy'),
        '''’‘׳״"`', ''),
      '@', 'a'), '$', 's'),
    '!(?=[a-z])', 'i', 'g')
$$;
revoke all on function private.forum_norm(text) from public, anon, authenticated;

-- the digits of a word with a Latin letter in it read as letters
create or replace function private.forum_leet(w text) returns text
language sql immutable parallel safe set search_path = ''
as $$ select case when w ~ '[a-z]' then translate(w, '013457', 'oieast') else w end $$;
revoke all on function private.forum_leet(text) from public, anon, authenticated;

-- the regular expression of a listed word: each run of one letter becomes "that letter, at least that many times"
create or replace function private.forum_word_re(p_word text, p_kind text) returns text
language plpgsql immutable set search_path = ''
as $$
declare body text := ''; i int := 1; n int; c text; len int := char_length(p_word); pre text := '';
begin
  while i <= len loop
    c := substr(p_word, i, 1); n := 1;
    while i + n <= len and substr(p_word, i + n, 1) = c loop n := n + 1; end loop;
    body := body || case when c = ' ' then ' ' else c || '{' || n || ',}' end;
    i := i + n;
  end loop;
  if p_word ~ '^[א-ת]' and p_kind <> 's' then pre := '[והבלשכ]{0,2}'; end if;
  return case p_kind when 'w' then '^' || pre || body || '$' when 'p' then '(^| )' || pre || body || '( |$)' else body end;
end $$;
revoke all on function private.forum_word_re(text, text) from public, anon, authenticated;

create table if not exists private.forum_words (
  word text primary key check (word ~ '^[a-zñא-ת]+( [a-zñא-ת]+)*$'),  -- as forum_norm makes it
  kind text not null default 'w' check (kind in ('w', 'p', 's')),     -- a whole word, a phrase, a stem
  re   text not null,
  at   timestamptz not null default now()
);
alter table private.forum_words enable row level security;
revoke all on private.forum_words from public, anon, authenticated;

-- a word as the list keeps it (normalized; letters and single spaces only), or null when nothing is left
create or replace function private.forum_word_clean(p text) returns text
language sql immutable set search_path = ''
as $$ select nullif(btrim(regexp_replace(regexp_replace(private.forum_norm(p), '[^a-zñא-ת ]', '', 'g'), ' +', ' ', 'g')), '') $$;
revoke all on function private.forum_word_clean(text) from public, anon, authenticated;

-- every way the text can be read as words (step 2 above), and its words in a line (for the phrases)
create or replace function private.forum_problem(p_text text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  s text := private.forum_norm(p_text);
  words text[]; cands text[] := '{}'; line text; tok text; run text := ''; runlen int := 0; chunk text;
begin
  if s = '' then return null; end if;
  select coalesce(array_agg(private.forum_leet(t) order by o), '{}') into words
    from unnest(regexp_split_to_array(s, '[^a-z0-9ñא-ת]+')) with ordinality as u(t, o) where t <> '';
  cands := words;
  line := array_to_string(words, ' ');
  for chunk in select c from unnest(regexp_split_to_array(s, '\s+')) c loop
    tok := private.forum_leet(regexp_replace(chunk, '[^a-z0-9ñא-ת]', '', 'g'));
    if tok <> '' then cands := cands || tok; end if;
  end loop;
  foreach tok in array words || '{""}'::text[] loop  -- (the empty one at the end closes the last run)
    if char_length(tok) = 1 then run := run || tok; runlen := runlen + 1;
    else
      if runlen >= 2 then cands := cands || run; end if;
      run := ''; runlen := 0;
    end if;
  end loop;
  if exists (select 1 from private.forum_words w
             where (w.kind in ('w', 's') and exists (select 1 from unnest(cands) c where c ~ w.re))
                or (w.kind = 'p' and line ~ w.re)) then
    return 'PROFANITY';
  end if;
  return null;
end $$;
revoke all on function private.forum_problem(text) from public, anon, authenticated;

-- for the site's instant check (the same list; the site cannot change it)
create or replace function public.forum_filter_words() returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce(jsonb_agg(jsonb_build_object('w', word, 'k', kind) order by word), '[]'::jsonb) from private.forum_words $$;

-- Roy, in the SQL Editor:  select public.forum_word_add('word');  ('p': a phrase; 's': a stem counted inside words)
create or replace function public.forum_word_add(p_word text, p_kind text default 'w') returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare w text := private.forum_word_clean(p_word);
begin
  perform private.ac_sql_only();
  if w is null or char_length(w) < 2 or coalesce(p_kind, '') not in ('w', 'p', 's') or (p_kind <> 'p' and w like '% %') then
    raise exception 'WORD_INVALID' using errcode = 'P0001';
  end if;
  insert into private.forum_words (word, kind, re) values (w, p_kind, private.forum_word_re(w, p_kind))
    on conflict (word) do update set kind = excluded.kind, re = excluded.re;
  return w;
end $$;
create or replace function public.forum_word_remove(p_word text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare n int;
begin
  perform private.ac_sql_only();
  delete from private.forum_words where word = private.forum_word_clean(p_word);
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.forum_word_add(text, text), public.forum_word_remove(text) from public, anon, authenticated;
grant execute on function public.forum_word_add(text, text), public.forum_word_remove(text) to service_role;

-- the starting list (only missing words are added: a word Roy removed comes back only if this file is run again, and
-- then he removes it again; the list is short enough to read here).
-- English
insert into private.forum_words (word, kind, re)
select w, k, private.forum_word_re(w, k) from (values
  ('fuck', 's'), ('fuk', 'w'), ('fuks', 'w'), ('fuking', 'w'), ('fukin', 'w'), ('fck', 'w'), ('fcking', 'w'), ('fcuk', 'w'),
  ('fuq', 'w'), ('fvck', 's'), ('phuck', 's'), ('shit', 'w'), ('shits', 'w'), ('shitty', 'w'), ('shithead', 'w'), ('shithole', 'w'),
  ('bullshit', 'w'), ('horseshit', 'w'), ('bitch', 'w'), ('bitches', 'w'), ('bitchy', 'w'), ('biatch', 'w'), ('asshole', 'w'),
  ('assholes', 'w'), ('ass', 'w'), ('arse', 'w'), ('arsehole', 'w'), ('jackass', 'w'), ('dumbass', 'w'), ('cunt', 'w'),
  ('cunts', 'w'), ('dick', 'w'), ('dicks', 'w'), ('dickhead', 'w'), ('cocksucker', 'w'), ('pussy', 'w'), ('pussies', 'w'),
  ('bastard', 'w'), ('bastards', 'w'), ('slut', 'w'), ('sluts', 'w'), ('whore', 'w'), ('whores', 'w'), ('wanker', 'w'),
  ('wankers', 'w'), ('twat', 'w'), ('nigger', 'w'), ('niggers', 'w'), ('nigga', 'w'), ('niggas', 'w'), ('faggot', 'w'),
  ('faggots', 'w'), ('fag', 'w'), ('fags', 'w'), ('retard', 'w'), ('retarded', 'w'), ('dildo', 'w'), ('douchebag', 'w'),
  ('motherfucker', 'w'), ('stfu', 'w')
) v(w, k)
on conflict (word) do nothing;
-- Spanish
insert into private.forum_words (word, kind, re)
select w, k, private.forum_word_re(w, k) from (values
  ('puta', 'w'), ('putas', 'w'), ('puto', 'w'), ('putos', 'w'), ('putada', 'w'), ('hijoputa', 'w'), ('hijueputa', 'w'),
  ('mierda', 'w'), ('mierdas', 'w'), ('cabron', 'w'), ('cabrona', 'w'), ('cabrones', 'w'), ('coño', 'w'), ('gilipollas', 'w'),
  ('gilipolla', 'w'), ('pendejo', 'w'), ('pendeja', 'w'), ('pendejos', 'w'), ('joder', 'w'), ('jodete', 'w'), ('jodido', 'w'),
  ('jodida', 'w'), ('verga', 'w'), ('vergas', 'w'), ('chingar', 'w'), ('chinga', 'w'), ('chingada', 'w'), ('chingado', 'w'),
  ('chingadera', 'w'), ('culero', 'w'), ('culera', 'w'), ('maricon', 'w'), ('maricones', 'w'), ('marica', 'w'), ('follar', 'w'),
  ('malparido', 'w'), ('malparida', 'w'), ('mamon', 'w'), ('mamada', 'w'), ('pajero', 'w'), ('cojones', 'w'), ('culiao', 'w'),
  ('culiado', 'w'), ('conchetumare', 'w'), ('conchatumadre', 'w')
) v(w, k)
on conflict (word) do nothing;
-- Hebrew (normalized: no final letters; כוס alone is also "a cup", so only its phrases and joined forms)
insert into private.forum_words (word, kind, re)
select private.forum_word_clean(w), k, private.forum_word_re(private.forum_word_clean(w), k) from (values
  ('זונה', 'w'), ('זונות', 'w'), ('בנזונה', 'w'), ('שרמוט', 's'), ('מניאק', 'w'), ('מניאקים', 'w'), ('מניאקית', 'w'),
  ('מזדיין', 'w'), ('מזדיינת', 'w'), ('מזדיינים', 'w'), ('תזדיין', 'w'), ('תזדייני', 'w'), ('תזדיינו', 'w'), ('יזדיין', 'w'),
  ('להזדיין', 'w'), ('כוסית', 'w'), ('כוסיות', 'w'), ('כוסאמ', 's'), ('כוסעמ', 's'), ('כוסומו', 'w'), ('כוסאומו', 'w'),
  ('חרא', 'w'), ('פאק', 'w'), ('פאקינג', 'w'), ('ביץ', 'w'), ('קוקסינל', 'w'), ('ערבוש', 'w'), ('ערבושים', 'w'), ('כושי', 'w'),
  ('כוס אמא', 'p'), ('כוס אמק', 'p'), ('כוס אמאשך', 'p'), ('כוס עמק', 'p'), ('כוס אמך', 'p'), ('כוס אחותך', 'p'), ('כוס אוחתק', 'p')
) v(w, k)
on conflict (word) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- The tables
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.forum_categories (
  id         text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  section    text not null default 'game' check (section in ('news', 'game', 'community', 'support')),
  sort       int not null default 0,
  icon       text,
  admin_only boolean not null default false,   -- only forum admins start topics here (anyone may reply)
  name       jsonb not null,                   -- {he, en, es}
  blurb      jsonb not null,                   -- {he, en, es}: one line under the name
  created_at timestamptz not null default now()
);
create table if not exists public.forum_topics (
  id           bigint generated by default as identity primary key,
  category_id  text not null references public.forum_categories (id) on update cascade,
  author_id    uuid references public.profiles (id) on delete set null,  -- (a deleted account: its posts stay, nameless)
  title        text not null,
  pinned       boolean not null default false,
  locked       boolean not null default false,
  created_at   timestamptz not null default now(),
  last_post_at timestamptz not null default now(),
  last_post_by uuid references public.profiles (id) on delete set null,
  reply_count  int not null default 0,
  deleted_at   timestamptz,
  deleted_by   uuid
);
create index if not exists forum_topics_list on public.forum_topics (category_id, pinned desc, last_post_at desc) where deleted_at is null;
create index if not exists forum_topics_author on public.forum_topics (author_id);
create table if not exists public.forum_posts (
  id         bigint generated by default as identity primary key,
  topic_id   bigint not null references public.forum_topics (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  is_op      boolean not null default false,   -- the topic's first post (its text)
  body       text not null,
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  deleted_at timestamptz,
  deleted_by uuid
);
create unique index if not exists forum_posts_one_op on public.forum_posts (topic_id) where is_op;
create index if not exists forum_posts_topic on public.forum_posts (topic_id, id) where deleted_at is null;
create index if not exists forum_posts_author on public.forum_posts (author_id, created_at desc);

alter table public.forum_categories enable row level security;
alter table public.forum_topics enable row level security;
alter table public.forum_posts enable row level security;
-- Supabase grants every new public table to anon and authenticated: take that back. The categories may be read
-- directly; topics and posts only through the functions (which never show an account id).
revoke all on public.forum_categories, public.forum_topics, public.forum_posts from anon, authenticated;
grant select on public.forum_categories to anon, authenticated;
drop policy if exists forum_categories_read on public.forum_categories;
create policy forum_categories_read on public.forum_categories for select to anon, authenticated using (true);

-- the categories (names and lines in Hebrew, English and Spanish; the game's own words from the wiki)
insert into public.forum_categories (id, section, sort, icon, admin_only, name, blurb) values
  ('announcements', 'news', 10, 'gstar', true,
   '{"he": "הודעות", "en": "Announcements", "es": "Anuncios"}',
   '{"he": "חדשות מהצוות: גרסאות חדשות, אירועים ותחזוקה.", "en": "News from the team: new versions, events and maintenance.", "es": "Noticias del equipo: versiones nuevas, eventos y mantenimiento."}'),
  ('general', 'news', 20, 'emblem', false,
   '{"he": "דיון כללי", "en": "General Discussion", "es": "Discusión general"}',
   '{"he": "כל מה שקשור ל-The Serpent''s Oath.", "en": "Anything about The Serpent''s Oath.", "es": "Todo sobre The Serpent''s Oath."}'),
  ('quests', 'game', 30, 'compass', false,
   '{"he": "משימות", "en": "Quests", "es": "Misiones"}',
   '{"he": "פרקי הסיפור, משימות צד, שיעורי המקצועות ודרך הכרוז: לאן ללכת ומה לעשות.", "en": "Story chapters, side quests, job lessons and the Herald''s Road: where to go and what to do.", "es": "Capítulos de la historia, misiones secundarias, lecciones de oficio y el Camino del Heraldo: adónde ir y qué hacer."}'),
  ('items', 'game', 40, 'sword', false,
   '{"he": "חפצים ושלל", "en": "Items & Loot", "es": "Objetos y botín"}',
   '{"he": "נשקים, שריון, סטים, ירושות וחפצי משימה: רגיל, אפי ואגדי.", "en": "Weapons, armour, sets, heirlooms and quest items: normal, epic and legendary.", "es": "Armas, armaduras, conjuntos, reliquias y objetos de misión: normal, épico y legendario."}'),
  ('builds', 'game', 50, 'axe', false,
   '{"he": "בילדים וכישורים", "en": "Builds & Skills", "es": "Builds y habilidades"}',
   '{"he": "נקודות סטט (STR, DEX, INT, LUK, VIT), כישורים וקומבו.", "en": "Stat points (STR, DEX, INT, LUK, VIT), skills and combos.", "es": "Puntos de atributo (STR, DEX, INT, LUK, VIT), habilidades y combos."}'),
  ('jobs', 'game', 60, 'spear', false,
   '{"he": "מקצועות", "en": "Jobs", "es": "Oficios"}',
   '{"he": "לוחם, קשת, נוכל ואשף: הדרגות, השבועה השנייה והחלפת מקצוע.", "en": "Warrior, Archer, Rogue and Mage: the tiers, the Second Oath and switching jobs.", "es": "Guerrero, Arquero, Pícaro y Mago: los rangos, el Segundo Juramento y el cambio de oficio."}'),
  ('bosses', 'game', 70, 'medal', false,
   '{"he": "בוסים ואזורים", "en": "Bosses & Regions", "es": "Jefes y regiones"}',
   '{"he": "מאטיקה ועד האיים: מפלצות, מערות הבוסים (האריה מקיתאירון, אסטריון, מלך הנחשים...) ואיך מנצחים אותם.", "en": "From Attica to the islands: monsters, the boss caves (the Lion of Kithairon, Asterion, the Serpent King...) and how to beat them.", "es": "De Ática a las islas: monstruos, las cuevas de jefes (el León del Citerón, Asterión, el Rey Serpiente...) y cómo vencerlos."}'),
  ('trading', 'community', 80, 'gold', false,
   '{"he": "מסחר ושוק", "en": "Trading & Market", "es": "Comercio y mercado"}',
   '{"he": "קונים, מוכרים ומחליפים עם שחקנים אחרים, בדרכמות. רק עסקאות הוגנות.", "en": "Buy, sell and trade with other players for drachmas. Fair deals only.", "es": "Compra, vende e intercambia con otros jugadores por dracmas. Solo tratos justos."}'),
  ('guilds', 'community', 90, 'horse', false,
   '{"he": "גילדות ופארטי", "en": "Guilds & Parties", "es": "Gremios y grupos"}',
   '{"he": "מוצאים פארטי, מגייסים לגילדה ומתכננים ריצת בוס.", "en": "Find a party, recruit for your guild, plan a boss run.", "es": "Busca grupo, recluta para tu gremio, planea una incursión contra un jefe."}'),
  ('online', 'community', 100, 'emblem', false,
   '{"he": "בטא אונליין", "en": "Online Beta", "es": "Beta en línea"}',
   '{"he": "העולם המקוון: השרת, הצ''אט, החיבור והמשגר.", "en": "The online world: the server, chat, connection and the launcher.", "es": "El mundo en línea: el servidor, el chat, la conexión y el lanzador."}'),
  ('lore', 'community', 110, 'scroll', false,
   '{"he": "עלילה ומיתולוגיה", "en": "Lore & Story", "es": "Historia y mitología"}',
   '{"he": "המסע של Val להחזיר את Roye הביתה, האלים, המפלצות והמיתוסים שמאחוריהם.", "en": "Val''s journey to bring Roye home, the gods, the monsters and the myths behind them.", "es": "El viaje de Val para traer a Roye a casa, los dioses, los monstruos y los mitos que hay detrás."}'),
  ('fanart', 'community', 120, 'gstar', false,
   '{"he": "יצירות מעריצים ומדיה", "en": "Fan Art & Media", "es": "Fan art y medios"}',
   '{"he": "ציורים, צילומי מסך, סרטונים וסיפורים שלכם (קישורים).", "en": "Your drawings, screenshots, videos and stories (links).", "es": "Tus dibujos, capturas, vídeos e historias (enlaces)."}'),
  ('offtopic', 'community', 130, 'compass', false,
   '{"he": "שונות", "en": "Off-topic", "es": "Fuera de tema"}',
   '{"he": "כל השאר, בנימוס.", "en": "Everything else, politely.", "es": "Todo lo demás, con educación."}'),
  ('help', 'support', 140, 'scroll', false,
   '{"he": "עזרה ושאלות", "en": "Help & Questions", "es": "Ayuda y preguntas"}',
   '{"he": "התקנה, המשגר, החשבון ואיך עושים משהו במשחק.", "en": "Installing, the launcher, your account and how to do things in the game.", "es": "Instalación, el lanzador, tu cuenta y cómo hacer cosas en el juego."}'),
  ('bugs', 'support', 150, 'axe', false,
   '{"he": "דיווח על באגים", "en": "Bug Reports", "es": "Errores"}',
   '{"he": "משהו לא עובד? מה קרה, איפה, ובאיזו גרסה.", "en": "Something broken? What happened, where, and in which version.", "es": "¿Algo falla? Qué pasó, dónde y en qué versión."}'),
  ('ideas', 'support', 160, 'medal', false,
   '{"he": "הצעות", "en": "Suggestions", "es": "Sugerencias"}',
   '{"he": "רעיונות לשיפור המשחק.", "en": "Ideas to make the game better.", "es": "Ideas para mejorar el juego."}')
on conflict (id) do update set section = excluded.section, sort = excluded.sort, icon = excluded.icon, admin_only = excluded.admin_only,
  name = excluded.name, blurb = excluded.blurb;

-- ---------------------------------------------------------------------------------------------------------------------
-- The tables' own checks: the lengths and the word filter (on every insert and every edit), the pace of posting
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.forum_topics_check() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare cfg jsonb := private.forum_cfg();
begin
  new.title := btrim(regexp_replace(coalesce(new.title, ''), '\s+', ' ', 'g'));
  if char_length(new.title) < (cfg ->> 'title_min')::int or char_length(new.title) > (cfg ->> 'title_max')::int then
    raise exception 'TITLE_LENGTH' using errcode = 'P0001';
  end if;
  if private.forum_problem(new.title) is not null then raise exception 'PROFANITY' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function private.forum_topics_check() from public, anon, authenticated;
drop trigger if exists forum_topics_check on public.forum_topics;
create trigger forum_topics_check before insert or update of title on public.forum_topics for each row execute function private.forum_topics_check();

create or replace function private.forum_posts_check() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare cfg jsonb := private.forum_cfg();
begin
  -- line breaks kept (\r\n -> \n), trailing spaces of the whole text dropped, at most two empty lines in a row
  new.body := btrim(regexp_replace(replace(coalesce(new.body, ''), E'\r\n', E'\n'), E'\n{4,}', E'\n\n\n', 'g'), E' \t\n\r');
  if char_length(new.body) < (cfg ->> 'body_min')::int or char_length(new.body) > (cfg ->> 'body_max')::int then
    raise exception 'BODY_LENGTH' using errcode = 'P0001';
  end if;
  if private.forum_problem(new.body) is not null then raise exception 'PROFANITY' using errcode = 'P0001'; end if;
  if tg_op = 'INSERT' and new.author_id is not null and not private.forum_is_admin(new.author_id)
     and exists (select 1 from public.forum_posts p where p.author_id = new.author_id
                 and p.created_at > now() - make_interval(secs => (cfg ->> 'rate_s')::int)) then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.forum_posts_check() from public, anon, authenticated;
drop trigger if exists forum_posts_check on public.forum_posts;
create trigger forum_posts_check before insert or update of body on public.forum_posts for each row execute function private.forum_posts_check();

-- ---------------------------------------------------------------------------------------------------------------------
-- Helpers: who may write, the author card, a topic's counts
-- ---------------------------------------------------------------------------------------------------------------------
-- the caller, when they may write: signed in, with a profile, the account finished (the game's own rule:
-- private.account_ready), not banned by the anticheat now
create or replace function private.forum_poster() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'NO_PROFILE' using errcode = 'P0001'; end if;
  if not private.account_ready(uid) then raise exception 'PROFILE_INCOMPLETE' using errcode = 'P0001'; end if;
  if private.ac_kicked_uid(uid) and not private.forum_is_admin(uid) then raise exception 'BANNED' using errcode = 'P0001'; end if;
  return uid;
end $$;
revoke all on function private.forum_poster() from public, anon, authenticated;

-- a player's visible topics and replies (a deleted post, or any post of a deleted topic, does not count)
create or replace function private.forum_counts(p_uid uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('topics', count(*) filter (where p.is_op), 'replies', count(*) filter (where not p.is_op))
  from public.forum_posts p join public.forum_topics t on t.id = p.topic_id
  where p.author_id = p_uid and p.deleted_at is null and t.deleted_at is null
$$;
revoke all on function private.forum_counts(uuid) from public, anon, authenticated;

-- what every post shows under its author: {u: username, joined, posts, points, rank: {lv, god, min, next}, admin}
create or replace function private.forum_card(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare p public.profiles; c jsonb; cfg jsonb := private.forum_cfg(); pts int;
begin
  if p_uid is null then return null; end if;
  select * into p from public.profiles where id = p_uid;
  if not found then return null; end if;
  c := private.forum_counts(p_uid);
  pts := (c ->> 'topics')::int * (cfg ->> 'points_topic')::int + (c ->> 'replies')::int * (cfg ->> 'points_reply')::int;
  return jsonb_build_object('u', p.username, 'joined', p.created_at, 'topics', (c ->> 'topics')::int, 'replies', (c ->> 'replies')::int,
    'posts', (c ->> 'topics')::int + (c ->> 'replies')::int, 'points', pts, 'rank', private.forum_rank_of(pts), 'admin', private.forum_is_admin(p_uid));
end $$;
revoke all on function private.forum_card(uuid) from public, anon, authenticated;

-- a topic's reply count and last post, again from its visible posts
create or replace function private.forum_topic_refresh(p_topic bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare lp record;
begin
  select p.created_at, p.author_id into lp from public.forum_posts p where p.topic_id = p_topic and p.deleted_at is null order by p.id desc limit 1;
  update public.forum_topics t set
    reply_count = (select count(*) from public.forum_posts p where p.topic_id = p_topic and p.deleted_at is null and not p.is_op),
    last_post_at = coalesce(lp.created_at, t.created_at), last_post_by = coalesce(lp.author_id, t.author_id)
  where t.id = p_topic;
end $$;
revoke all on function private.forum_topic_refresh(bigint) from public, anon, authenticated;

create or replace function private.forum_cat_json(c public.forum_categories) returns jsonb
language sql stable set search_path = ''
as $$ select jsonb_build_object('id', c.id, 'section', c.section, 'sort', c.sort, 'icon', c.icon, 'admin_only', c.admin_only, 'name', c.name, 'blurb', c.blurb) $$;
revoke all on function private.forum_cat_json(public.forum_categories) from public, anon, authenticated;

-- may the caller start a topic in this category? (for the page's button; the write checks again)
create or replace function private.forum_can_start(p_category text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.forum_poster();
  return not coalesce((select admin_only from public.forum_categories where id = p_category), true) or private.forum_is_admin(auth.uid());
exception when others then return false;
end $$;
revoke all on function private.forum_can_start(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Reading (anyone)
-- ---------------------------------------------------------------------------------------------------------------------
-- the caller: {signed_in, has_profile, username, ready, problem, banned, admin, card}
create or replace function public.forum_me() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); p public.profiles;
begin
  if uid is null then return jsonb_build_object('signed_in', false); end if;
  select * into p from public.profiles where id = uid;
  if not found then return jsonb_build_object('signed_in', true, 'has_profile', false, 'ready', false, 'problem', 'NO_PROFILE'); end if;
  return jsonb_build_object('signed_in', true, 'has_profile', true, 'username', p.username, 'ready', private.account_ready(uid),
    'problem', private.profile_problem(p.birth_date, p.gender, p.terms_version), 'banned', private.ac_kicked_uid(uid),
    'admin', private.forum_is_admin(uid), 'card', private.forum_card(uid));
end $$;

-- the front page: every category with its counts and its newest post
create or replace function public.forum_home() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(private.forum_cat_json(c) || jsonb_build_object(
        'topics', (select count(*) from public.forum_topics t where t.category_id = c.id and t.deleted_at is null),
        'posts', (select count(*) from public.forum_posts p join public.forum_topics t on t.id = p.topic_id
                  where t.category_id = c.id and t.deleted_at is null and p.deleted_at is null),
        'last', (select jsonb_build_object('topic', t.id, 'title', t.title, 'at', t.last_post_at,
                   'by', (select username from public.profiles where id = t.last_post_by))
                 from public.forum_topics t where t.category_id = c.id and t.deleted_at is null order by t.last_post_at desc, t.id desc limit 1))
      order by c.sort, c.id) from public.forum_categories c), '[]'::jsonb),
    'stats', jsonb_build_object(
      'topics', (select count(*) from public.forum_topics t where t.deleted_at is null),
      'posts', (select count(*) from public.forum_posts p join public.forum_topics t on t.id = p.topic_id where t.deleted_at is null and p.deleted_at is null),
      'members', (select count(*) from public.profiles),
      'newest', (select username from public.profiles order by created_at desc limit 1)))
$$;

-- one category's topics, a page at a time: pinned first, then by the last post
create or replace function public.forum_topics(p_category text, p_page int default 1) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare per int := (private.forum_cfg() ->> 'topics_per_page')::int; total int; pages int; pg int; cat public.forum_categories;
begin
  select * into cat from public.forum_categories where id = p_category;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  select count(*) into total from public.forum_topics where category_id = cat.id and deleted_at is null;
  pages := greatest(1, ceil(total::numeric / per)::int);
  pg := least(greatest(1, coalesce(p_page, 1)), pages);
  return jsonb_build_object('category', private.forum_cat_json(cat), 'total', total, 'page', pg, 'pages', pages, 'per_page', per,
    'can_post', private.forum_can_start(cat.id), 'admin', private.forum_is_admin(auth.uid()),
    'topics', coalesce((select jsonb_agg(x.j order by x.pinned desc, x.last_post_at desc, x.id desc) from (
        select t.pinned, t.last_post_at, t.id, jsonb_build_object('id', t.id, 'title', t.title, 'pinned', t.pinned, 'locked', t.locked,
          'created_at', t.created_at, 'last_post_at', t.last_post_at, 'replies', t.reply_count, 'author', private.forum_card(t.author_id),
          'last_by', (select username from public.profiles where id = t.last_post_by)) j
        from public.forum_topics t where t.category_id = cat.id and t.deleted_at is null
        order by t.pinned desc, t.last_post_at desc, t.id desc limit per offset (pg - 1) * per) x), '[]'::jsonb));
end $$;

-- one topic and a page of its posts (p_page 0 or less, or past the end: the last page). Each post: {id, body, op,
-- created_at, edited_at, mine, author: card}
create or replace function public.forum_topic(p_topic bigint, p_page int default 1) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  per int := (private.forum_cfg() ->> 'posts_per_page')::int; t public.forum_topics; cat public.forum_categories;
  total int; pages int; pg int; uid uuid := auth.uid(); adm boolean := private.forum_is_admin(auth.uid()); can boolean;
begin
  select * into t from public.forum_topics where id = p_topic and deleted_at is null;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  select * into cat from public.forum_categories where id = t.category_id;
  select count(*) into total from public.forum_posts where topic_id = t.id and deleted_at is null;
  pages := greatest(1, ceil(total::numeric / per)::int);
  pg := case when coalesce(p_page, 1) < 1 then pages else least(p_page, pages) end;
  begin perform private.forum_poster(); can := (not t.locked) or adm; exception when others then can := false; end;
  return jsonb_build_object(
    'topic', jsonb_build_object('id', t.id, 'title', t.title, 'pinned', t.pinned, 'locked', t.locked, 'created_at', t.created_at,
       'replies', t.reply_count, 'author', (select username from public.profiles where id = t.author_id), 'mine', coalesce(t.author_id = uid, false)),
    'category', private.forum_cat_json(cat), 'total', total, 'page', pg, 'pages', pages, 'per_page', per, 'can_reply', can, 'admin', adm,
    'posts', coalesce((select jsonb_agg(x.j order by x.id) from (
        select p.id, jsonb_build_object('id', p.id, 'body', p.body, 'op', p.is_op, 'created_at', p.created_at, 'edited_at', p.edited_at,
          'mine', coalesce(p.author_id = uid, false), 'author', private.forum_card(p.author_id)) j
        from public.forum_posts p where p.topic_id = t.id and p.deleted_at is null order by p.id limit per offset (pg - 1) * per) x), '[]'::jsonb));
end $$;

-- a player's public page: {username, joined, topics, replies, posts, points, rank, admin, recent: their newest topics}
create or replace function public.forum_user(p_username text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare p public.profiles;
begin
  select * into p from public.profiles where username_norm = public.norm_name(btrim(coalesce(p_username, '')));
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  return private.forum_card(p.id) || jsonb_build_object('username', p.username, 'me', coalesce(p.id = auth.uid(), false),
    'recent', coalesce((select jsonb_agg(x.j order by x.created_at desc) from (
        select t.created_at, jsonb_build_object('id', t.id, 'title', t.title, 'created_at', t.created_at, 'replies', t.reply_count,
          'category', jsonb_build_object('id', c.id, 'name', c.name)) j
        from public.forum_topics t join public.forum_categories c on c.id = t.category_id
        where t.author_id = p.id and t.deleted_at is null order by t.created_at desc limit 10) x), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Writing (signed-in players)
-- ---------------------------------------------------------------------------------------------------------------------
-- a new topic: its title and its first post. Returns {id}.
create or replace function public.forum_new_topic(p_category text, p_title text, p_body text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.forum_poster(); cat public.forum_categories; tid bigint;
begin
  perform pg_advisory_xact_lock(hashtext('serpents-oath:forum:' || uid::text)); -- one post at a time per player (the pace holds)
  select * into cat from public.forum_categories where id = p_category;
  if not found then raise exception 'CATEGORY_INVALID' using errcode = 'P0001'; end if;
  if cat.admin_only and not private.forum_is_admin(uid) then raise exception 'ADMIN_ONLY' using errcode = 'P0001'; end if;
  insert into public.forum_topics (category_id, author_id, title, last_post_by) values (cat.id, uid, p_title, uid) returning id into tid;
  insert into public.forum_posts (topic_id, author_id, is_op, body) values (tid, uid, true, p_body);
  perform private.forum_topic_refresh(tid);
  return jsonb_build_object('id', tid);
end $$;

-- a reply. Returns {id, topic, page} (the page it is on, for the site to open).
create or replace function public.forum_reply(p_topic bigint, p_body text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.forum_poster(); t public.forum_topics; pid bigint; pos int; per int := (private.forum_cfg() ->> 'posts_per_page')::int;
begin
  perform pg_advisory_xact_lock(hashtext('serpents-oath:forum:' || uid::text));
  select * into t from public.forum_topics where id = p_topic and deleted_at is null for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if t.locked and not private.forum_is_admin(uid) then raise exception 'TOPIC_LOCKED' using errcode = 'P0001'; end if;
  insert into public.forum_posts (topic_id, author_id, body) values (t.id, uid, p_body) returning id into pid;
  perform private.forum_topic_refresh(t.id);
  select count(*) into pos from public.forum_posts where topic_id = t.id and deleted_at is null and id <= pid;
  return jsonb_build_object('id', pid, 'topic', t.id, 'page', greatest(1, ceil(pos::numeric / per)::int));
end $$;

-- edit one's own post (and, for a topic's first post, its title). Returns {ok}.
create or replace function public.forum_edit(p_post bigint, p_body text, p_title text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.forum_poster(); p public.forum_posts; t public.forum_topics;
begin
  select * into p from public.forum_posts where id = p_post and deleted_at is null for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  select * into t from public.forum_topics where id = p.topic_id and deleted_at is null for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p.author_id is distinct from uid then raise exception 'NOT_OWNER' using errcode = 'P0001'; end if;
  if t.locked and not private.forum_is_admin(uid) then raise exception 'TOPIC_LOCKED' using errcode = 'P0001'; end if;
  update public.forum_posts set body = p_body, edited_at = now() where id = p.id;
  if p.is_op and p_title is not null and p_title is distinct from t.title then
    update public.forum_topics set title = p_title where id = t.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- delete a post: one's own, or any (a forum admin). A topic's first post deletes the topic; its author may do that only
-- while no one else has replied (TOPIC_HAS_REPLIES; an admin always may). Returns {ok, topic_deleted}.
create or replace function public.forum_delete(p_post bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); adm boolean; p public.forum_posts; t public.forum_topics;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  adm := private.forum_is_admin(uid);
  if not adm then uid := private.forum_poster(); end if;
  select * into p from public.forum_posts where id = p_post and deleted_at is null for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  select * into t from public.forum_topics where id = p.topic_id and deleted_at is null for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not adm and p.author_id is distinct from uid then raise exception 'NOT_OWNER' using errcode = 'P0001'; end if;
  if not adm and t.locked then raise exception 'TOPIC_LOCKED' using errcode = 'P0001'; end if;
  if p.is_op then
    if not adm and exists (select 1 from public.forum_posts r where r.topic_id = t.id and r.deleted_at is null and not r.is_op
                           and r.author_id is distinct from uid) then
      raise exception 'TOPIC_HAS_REPLIES' using errcode = 'P0001';
    end if;
    update public.forum_topics set deleted_at = now(), deleted_by = uid where id = t.id;
    if adm then insert into private.admin_log (user_id, action, detail) values (uid, 'forum_delete_topic', jsonb_build_object('topic', t.id)); end if;
    return jsonb_build_object('ok', true, 'topic_deleted', true);
  end if;
  update public.forum_posts set deleted_at = now(), deleted_by = uid where id = p.id;
  perform private.forum_topic_refresh(t.id);
  if adm and p.author_id is distinct from uid then
    insert into private.admin_log (user_id, action, detail) values (uid, 'forum_delete_post', jsonb_build_object('post', p.id));
  end if;
  return jsonb_build_object('ok', true, 'topic_deleted', false);
end $$;

-- a forum admin's tools on a topic: pin, unpin, lock, unlock, move (p_category), delete, restore. Returns {ok}.
create or replace function public.forum_mod(p_topic bigint, p_action text, p_category text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); t public.forum_topics;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if not private.forum_is_admin(uid) then raise exception 'NOT_FORUM_ADMIN' using errcode = 'P0001'; end if;
  select * into t from public.forum_topics where id = p_topic for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  case p_action
    when 'pin' then update public.forum_topics set pinned = true where id = t.id;
    when 'unpin' then update public.forum_topics set pinned = false where id = t.id;
    when 'lock' then update public.forum_topics set locked = true where id = t.id;
    when 'unlock' then update public.forum_topics set locked = false where id = t.id;
    when 'delete' then update public.forum_topics set deleted_at = now(), deleted_by = uid where id = t.id;
    when 'restore' then update public.forum_topics set deleted_at = null, deleted_by = null where id = t.id;
    when 'move' then
      if not exists (select 1 from public.forum_categories where id = p_category) then raise exception 'CATEGORY_INVALID' using errcode = 'P0001'; end if;
      update public.forum_topics set category_id = p_category where id = t.id;
    else raise exception 'ACTION_INVALID' using errcode = 'P0001';
  end case;
  insert into private.admin_log (user_id, action, detail) values (uid, 'forum_' || p_action, jsonb_build_object('topic', t.id, 'category', p_category));
  return jsonb_build_object('ok', true);
end $$;

-- who may call what: reading for everyone, writing for signed-in players
revoke all on function public.forum_ranks(), public.forum_filter_words(), public.forum_me(), public.forum_home(), public.forum_topics(text, int),
  public.forum_topic(bigint, int), public.forum_user(text), public.forum_new_topic(text, text, text), public.forum_reply(bigint, text),
  public.forum_edit(bigint, text, text), public.forum_delete(bigint), public.forum_mod(bigint, text, text) from public;
grant execute on function public.forum_ranks(), public.forum_filter_words(), public.forum_me(), public.forum_home(), public.forum_topics(text, int),
  public.forum_topic(bigint, int), public.forum_user(text) to anon, authenticated;
grant execute on function public.forum_new_topic(text, text, text), public.forum_reply(bigint, text), public.forum_edit(bigint, text, text),
  public.forum_delete(bigint), public.forum_mod(bigint, text, text) to authenticated;
