-- The Serpent's Oath, BETA ONLINE (Roy 31.10): "In the game, limit curse words, asterisks should come out instead."
-- Curse words (Hebrew, English, Spanish) in every chat line become asterisks, one for each character, before the server
-- publishes the line or keeps it for the translator: private.chat_recent never holds the raw word, and neither does any
-- realtime message. The speaker's page masks first and every reader's page masks again on display
-- (js/online/profanity.js, the same steps; tests/chat_filter.mjs checks the two agree on the list and on the results).
--   * private.chat_mask(text): the masker (the steps are explained in js/online/profanity.js)
--   * private.chat_words: the list (the website forum's starting list; Roy adds or removes a word in the
--     SQL Editor:  select public.chat_word_add('word');  ('s' a stem counted inside words, 'p' a phrase)
--                  select public.chat_word_remove('word');
--     and the same word in js/online/profanity.js WORDS for the pages)
--   * private.chat_text (the one check every chat line passes) now also masks; chat_send and whisper mask the speaker's
--     and the target's names they publish; tr_publish masks each translation
--   * whisper takes an optional tag: 'trade:<trade id>' marks a line of the trade window's chat (js/online/trade.js), so
--     the two traders' pages show it there and not in the main chat (an old page shows it as an ordinary whisper)
-- Safe to run again.

create table if not exists private.chat_words (
  word text primary key check (word ~ '^[a-z0-9ñא-ת]+( [a-z0-9ñא-ת]+)*$'),   -- as private.chat_norm_char makes it
  kind text not null default 'w' check (kind in ('w', 's', 'p')),             -- a whole word, a stem, a phrase
  at   timestamptz not null default now()
);
alter table private.chat_words enable row level security;
revoke all on private.chat_words from public, anon, authenticated;

-- one character, normalized (js/online/profanity.js normChar)
create or replace function private.chat_norm_char(c text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select case when c in ('ñ', 'Ñ') then 'ñ' else
    translate(regexp_replace(normalize(c, NFKD), '[̀-֑ͯ-ׇ­​-‍⁠﻿''’‘`"׳״]', '', 'g'),
      'ABCDEFGHIJKLMNOPQRSTUVWXYZАЕОРСУХКІЅаеорсухкіѕךםןףץ@$', 'abcdefghijklmnopqrstuvwxyzaeopcyxkisaeopcyxkisכמנפצas') end
$$;
-- a word as the list keeps it
create or replace function private.chat_norm(p text) returns text
language sql immutable parallel safe set search_path = ''
as $$ select btrim(regexp_replace(coalesce(string_agg(private.chat_norm_char(c), '' order by o), ''), ' +', ' ', 'g'))
      from unnest(regexp_split_to_array(coalesce(p, ''), '')) with ordinality as u(c, o) $$;
-- in a word with a Latin letter, the digits read as letters
create or replace function private.chat_leet(w text) returns text
language sql immutable parallel safe set search_path = ''
as $$ select case when w ~ '[a-z]' then translate(w, '013457', 'oieast') else w end $$;
-- a listed word's pattern: each run of one letter becomes "that letter, at least that many times"
create or replace function private.chat_word_re(p_word text) returns text
language plpgsql immutable set search_path = ''
as $$
declare a text[] := regexp_split_to_array(coalesce(p_word, ''), ''); len int := coalesce(array_length(a, 1), 0); i int := 1; n int; o text := '';
begin
  while i <= len loop
    n := 1;
    while i + n <= len and a[i + n] = a[i] loop n := n + 1; end loop;
    o := o || a[i] || '{' || n || ',}';
    i := i + n;
  end loop;
  return o;
end $$;
create or replace function private.chat_bad(p_w text, p_lat text, p_heb text, p_stem text) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare w text := private.chat_leet(p_w);
begin
  return coalesce(w ~ p_lat, false) or coalesce(w ~ p_heb, false) or coalesce(w ~ p_stem, false);
end $$;

-- the masker: the same text, each curse word's characters replaced by '*'
create or replace function private.chat_mask(p_text text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  ch text[]; nx text[]; cl text[]; mark boolean[]; n int; i int; j int; k int; a int; b int; last int; txt text; chunk int := 0;
  ts int[] := '{}'; te int[] := '{}'; tt text[] := '{}'; tc int[] := '{}'; nt int;
  re_lat text; re_heb text; re_stem text; joined text; pw text[]; m int; okp boolean; hit boolean := false; o text := '';
begin
  if p_text is null or p_text = '' then return p_text; end if;
  ch := regexp_split_to_array(p_text, ''); n := array_length(ch, 1);
  nx := array_fill(''::text, array[n]); cl := array_fill('P'::text, array[n]); mark := array_fill(false, array[n]);
  -- classes: W a letter or digit, T dropped (inside a word it keeps it whole), S a space, P anything else
  for i in 1..n loop
    nx[i] := private.chat_norm_char(ch[i]);
    cl[i] := case when nx[i] = '' then 'T' when nx[i] ~ '^ +$' then 'S' when nx[i] ~ '^[a-z0-9ñא-ת]+$' then 'W' else 'P' end;
  end loop;
  for i in 2..n - 1 loop
    if nx[i] = '!' and nx[i - 1] ~ '^[a-z]+$' and nx[i + 1] ~ '^[a-z]+$' then nx[i] := 'i'; cl[i] := 'W'; end if;
  end loop;
  -- the words: first and last letter, text, the run between spaces they are in
  i := 1;
  while i <= n loop
    if cl[i] = 'S' then chunk := chunk + 1; i := i + 1; continue; end if;
    if cl[i] <> 'W' then i := i + 1; continue; end if;
    j := i; last := i; txt := '';
    while j <= n and cl[j] in ('W', 'T') loop
      if cl[j] = 'W' then last := j; txt := txt || nx[j]; end if;
      j := j + 1;
    end loop;
    ts := ts || i; te := te || last; tt := tt || txt; tc := tc || chunk;
    i := j;
  end loop;
  nt := coalesce(array_length(ts, 1), 0);
  if nt = 0 then return p_text; end if;
  select '^(?:' || string_agg(private.chat_word_re(word), '|') || ')$' into re_lat from private.chat_words where kind = 'w' and word !~ '^[א-ת]';
  select '^[והבלשכ]{0,2}(?:' || string_agg(private.chat_word_re(word), '|') || ')$' into re_heb from private.chat_words where kind = 'w' and word ~ '^[א-ת]';
  select '(?:' || string_agg(private.chat_word_re(word), '|') || ')' into re_stem from private.chat_words where kind = 's';
  -- each word; words joined inside one run between spaces; runs of single letters (at most 12 words joined)
  for a in 1..nt loop
    if private.chat_bad(tt[a], re_lat, re_heb, re_stem) then for k in ts[a]..te[a] loop mark[k] := true; end loop; hit := true; end if;
    joined := tt[a]; b := a + 1;
    while b <= nt and b - a < 12 and tc[b] = tc[a] loop
      joined := joined || tt[b];
      if private.chat_bad(joined, re_lat, re_heb, re_stem) then for k in ts[a]..te[b] loop mark[k] := true; end loop; hit := true; end if;
      b := b + 1;
    end loop;
    if char_length(tt[a]) = 1 then
      joined := tt[a]; b := a + 1;
      while b <= nt and b - a < 12 and char_length(tt[b]) = 1 loop
        joined := joined || tt[b];
        if private.chat_bad(joined, re_lat, re_heb, re_stem) then for k in ts[a]..te[b] loop mark[k] := true; end loop; hit := true; end if;
        b := b + 1;
      end loop;
    end if;
  end loop;
  -- phrases: whole words in a row
  for pw in select regexp_split_to_array(word, ' ') from private.chat_words where kind = 'p' loop
    m := array_length(pw, 1);
    for a in 1..nt - m + 1 loop
      okp := true;
      for k in 1..m loop
        if not (private.chat_leet(tt[a + k - 1]) ~ ('^' || case when k = 1 and pw[1] ~ '^[א-ת]' then '[והבלשכ]{0,2}' else '' end || private.chat_word_re(pw[k]) || '$')) then okp := false; exit; end if;
      end loop;
      if okp then for k in ts[a]..te[a + m - 1] loop mark[k] := true; end loop; hit := true; end if;
    end loop;
  end loop;
  if not hit then return p_text; end if;
  for i in 1..n loop o := o || case when mark[i] then '*' else ch[i] end; end loop;
  return o;
end $$;
revoke all on function private.chat_norm_char(text), private.chat_norm(text), private.chat_leet(text), private.chat_word_re(text),
  private.chat_bad(text, text, text, text), private.chat_mask(text) from public, anon, authenticated;

-- Roy, in the SQL Editor (service_role): add or remove a word
create or replace function public.chat_word_add(p_word text, p_kind text default 'w') returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare w text := nullif(private.chat_norm(p_word), '');
begin
  perform private.ac_sql_only();
  if w is null or char_length(w) < 2 or w !~ '^[a-z0-9ñא-ת]+( [a-z0-9ñא-ת]+)*$' or coalesce(p_kind, '') not in ('w', 's', 'p')
     or ((p_kind = 'p') <> (w like '% %')) then
    raise exception 'WORD_INVALID' using errcode = 'P0001';
  end if;
  insert into private.chat_words (word, kind) values (w, p_kind) on conflict (word) do update set kind = excluded.kind;
  return w;
end $$;
create or replace function public.chat_word_remove(p_word text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare n int;
begin
  perform private.ac_sql_only();
  delete from private.chat_words where word = private.chat_norm(p_word);
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.chat_word_add(text, text), public.chat_word_remove(text) from public, anon, authenticated;
grant execute on function public.chat_word_add(text, text), public.chat_word_remove(text) to service_role;

-- the starting list (as js/online/profanity.js WORDS, normalized: no final letters); only missing words are added
insert into private.chat_words (word, kind) values
  ('fuck', 's'), ('fuk', 'w'), ('fuks', 'w'), ('fuking', 'w'), ('fukin', 'w'), ('fck', 'w'), ('fcking', 'w'),
  ('fcuk', 'w'), ('fuq', 'w'), ('fvck', 's'), ('phuck', 's'), ('shit', 'w'), ('shits', 'w'), ('shitty', 'w'),
  ('shithead', 'w'), ('shithole', 'w'), ('bullshit', 'w'), ('horseshit', 'w'), ('bitch', 'w'), ('bitches', 'w'),
  ('bitchy', 'w'), ('biatch', 'w'), ('asshole', 'w'), ('assholes', 'w'), ('ass', 'w'), ('arse', 'w'), ('arsehole', 'w'),
  ('jackass', 'w'), ('dumbass', 'w'), ('cunt', 'w'), ('cunts', 'w'), ('dick', 'w'), ('dicks', 'w'), ('dickhead', 'w'),
  ('cocksucker', 'w'), ('pussy', 'w'), ('pussies', 'w'), ('bastard', 'w'), ('bastards', 'w'), ('slut', 'w'),
  ('sluts', 'w'), ('whore', 'w'), ('whores', 'w'), ('wanker', 'w'), ('wankers', 'w'), ('twat', 'w'), ('nigger', 'w'),
  ('niggers', 'w'), ('nigga', 'w'), ('niggas', 'w'), ('faggot', 'w'), ('faggots', 'w'), ('fag', 'w'), ('fags', 'w'),
  ('retard', 'w'), ('retarded', 'w'), ('dildo', 'w'), ('douchebag', 'w'), ('motherfucker', 'w'), ('stfu', 'w'),
  ('puta', 'w'), ('putas', 'w'), ('puto', 'w'), ('putos', 'w'), ('putada', 'w'), ('hijoputa', 'w'), ('hijueputa', 'w'),
  ('mierda', 'w'), ('mierdas', 'w'), ('cabron', 'w'), ('cabrona', 'w'), ('cabrones', 'w'), ('coño', 'w'),
  ('gilipollas', 'w'), ('gilipolla', 'w'), ('pendejo', 'w'), ('pendeja', 'w'), ('pendejos', 'w'), ('joder', 'w'),
  ('jodete', 'w'), ('jodido', 'w'), ('jodida', 'w'), ('verga', 'w'), ('vergas', 'w'), ('chingar', 'w'), ('chinga', 'w'),
  ('chingada', 'w'), ('chingado', 'w'), ('chingadera', 'w'), ('culero', 'w'), ('culera', 'w'), ('maricon', 'w'),
  ('maricones', 'w'), ('marica', 'w'), ('follar', 'w'), ('malparido', 'w'), ('malparida', 'w'), ('mamon', 'w'),
  ('mamada', 'w'), ('pajero', 'w'), ('cojones', 'w'), ('culiao', 'w'), ('culiado', 'w'), ('conchetumare', 'w'),
  ('conchatumadre', 'w'), ('זונה', 'w'), ('זונות', 'w'), ('בנזונה', 'w'), ('שרמוט', 's'), ('מניאק', 'w'),
  ('מניאקימ', 'w'), ('מניאקית', 'w'), ('מזדיינ', 'w'), ('מזדיינת', 'w'), ('מזדיינימ', 'w'), ('תזדיינ', 'w'),
  ('תזדייני', 'w'), ('תזדיינו', 'w'), ('יזדיינ', 'w'), ('להזדיינ', 'w'), ('כוסית', 'w'), ('כוסיות', 'w'), ('כוסאמ', 's'), ('כוסעמ', 's'), ('כוסומו', 'w'),
  ('כוסאומו', 'w'), ('חרא', 'w'), ('פאק', 'w'), ('פאקינג', 'w'), ('ביצ', 'w'), ('קוקסינל', 'w'), ('ערבוש', 'w'),
  ('ערבושימ', 'w'), ('כושי', 'w'), ('כוס אמא', 'p'), ('כוס אמק', 'p'), ('כוס אמאשכ', 'p'), ('כוס עמק', 'p'),
  ('כוס אמכ', 'p'), ('כוס אחותכ', 'p'), ('כוס אוחתק', 'p')
on conflict (word) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- every chat line passes here (phase H): now masked too (the same length, so the length check is unchanged)
create or replace function private.chat_text(p_text text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare t text; mx int := coalesce((select (value ->> 'max_len')::int from private.online_config where key = 'chat'), 200);
begin
  t := btrim(regexp_replace(normalize(coalesce(p_text, ''), NFC), '[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩﻿]', '', 'g'));
  if char_length(t) < 1 or char_length(t) > mx then raise exception 'CHAT_LENGTH' using errcode = 'P0001'; end if;
  return private.chat_mask(t);
end $$;
revoke all on function private.chat_text(text) from public, anon, authenticated;

-- chat_send as before (chat_translate), the speaker's name masked
create or replace function public.chat_send(p_channel text, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters; t text; msg jsonb; mid uuid := gen_random_uuid(); want boolean;
begin
  c := private.rt_speaker(uid);
  if p_channel is null or p_channel !~ '^(global|zone:[a-z0-9._-]{1,48})$' then raise exception 'CHANNEL_INVALID' using errcode = 'P0001'; end if;
  t := private.chat_text(p_text);
  perform private.chat_take(uid);
  msg := jsonb_build_object('id', mid, 'c', c.id, 'n', private.chat_mask(c.name), 'text', t, 'ch', p_channel,
    'at', (extract(epoch from now()) * 1000)::bigint);
  perform realtime.send(msg, 'msg', 'chat:' || p_channel, true);
  want := private.tr_wanted(uid, null);
  if want then perform private.chat_keep(mid, uid, 'chat:' || p_channel, 'msg', t, null); end if;
  return msg || jsonb_build_object('tr', want);
end $$;

-- whisper as before, the names masked, and an optional tag ('trade:<uuid>': a line of the trade window's chat)
drop function if exists public.whisper(text, text);
create or replace function public.whisper(p_to_name text, p_text text, p_tag text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters; tgt public.characters; t text; msg jsonb; mid uuid := gen_random_uuid(); want boolean;
begin
  c := private.rt_speaker(uid);
  if p_tag is not null and p_tag !~ '^trade:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'TAG_INVALID' using errcode = 'P0001'; end if;
  select * into tgt from public.characters where name_norm = public.norm_name(p_to_name);
  if not found then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  if tgt.id = c.id then raise exception 'WHISPER_SELF' using errcode = 'P0001'; end if;
  t := private.chat_text(p_text);
  perform private.chat_take(uid);
  msg := jsonb_build_object('id', mid, 'c', c.id, 'n', private.chat_mask(c.name), 'to', tgt.id, 'to_n', private.chat_mask(tgt.name), 'text', t,
    'at', (extract(epoch from now()) * 1000)::bigint);
  if p_tag is not null then msg := msg || jsonb_build_object('tag', p_tag); end if;
  perform realtime.send(msg, 'whisper', 'player:' || tgt.id::text, true);
  want := private.tr_wanted(uid, tgt.account_id);
  if want then perform private.chat_keep(mid, uid, 'player:' || tgt.id::text, 'whisper', t, tgt.account_id); end if;
  return msg || jsonb_build_object('tr', want);
end $$;
revoke all on function public.chat_send(text, text), public.whisper(text, text, text) from public, anon;
grant execute on function public.chat_send(text, text), public.whisper(text, text, text) to authenticated;

-- tr_publish as before (chat_translate), each translation masked (a translator can bring a word back)
create or replace function public.tr_publish(p_msg uuid, p_src text, p_tr jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare r private.chat_recent; k text; v text; tr jsonb := '{}'::jsonb;
begin
  select * into r from private.chat_recent where id = p_msg;
  if not found or p_tr is null or jsonb_typeof(p_tr) <> 'object' then return; end if;
  for k, v in select key, value from jsonb_each_text(p_tr) loop
    if private.tr_lang_ok(k) and v is not null and char_length(v) between 1 and 800 then
      tr := tr || jsonb_build_object(k, private.chat_mask(btrim(regexp_replace(v, '[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩﻿]', '', 'g'))));
    end if;
  end loop;
  if tr = '{}'::jsonb then return; end if;
  perform realtime.send(jsonb_build_object('id', p_msg, 'src', left(coalesce(p_src, ''), 12), 'tr', tr), 'tr', r.topic, true);
end $$;
revoke all on function public.tr_publish(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.tr_publish(uuid, text, jsonb) to service_role;
