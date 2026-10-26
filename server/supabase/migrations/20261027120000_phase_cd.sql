-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE, Phases C and D: the character-selection sanctuary and character creation.
-- Runs after 20261026120000_phase_b.sql. Like it, every statement can run again safely.
--
--   * world_clock(): the server's time, for the shared game-speed world clock (js/online/worldclock.js). The sanctuary
--     and online play show the same in-game hour for every player, at the game's own speed (sky.js HOUR_SECONDS), never
--     the computer's clock (the campaign's home screen keeps the computer's clock, as Roy asked on 25.10).
--   * character_skills: what a character has learned and at what rank (Phase F ranks them, the tutorial phase grants the
--     first ones; a new character starts with none). World saves strip skills (save_character_world), so the server
--     must hold them.
--   * online_config 'start': where and with what a new character starts: a small neutral hamlet near Elaia, with no
--     skills but the basic attack, no Dash (Roy 26.10 18:21; the tutorial phase hands skills out later). Online characters
--     do not play the main story (Roy 26.10 16:08).
--   * create_character(): as in Phase B (name, appearance, five slots, the name race), and now also gives the start skills (none for now).
--   * valid_appearance(): Phase B's ids plus a hair colour (Roy 26.10 18:50), with its own test, so the client registry
--     (js/online/appearance.js) and the server keep one list; create_character() stores the hair colour too.
--   * Nothing here takes anything away, and no destructive word appears (the live project is set up and takes this
--     through a connector; Roy 26.10 18:25): the policy is made only if missing, Phase B's column check on the
--     picture's size stays, and character_skills has no foreign key yet (see there).
--   * set_character_portrait(): the picture is the WHOLE character now (Roy 26.10 18:08: head to feet, with today's gear;
--     js/online/portrait.js paints 160 x 320), so it takes up to 256 x 512 (was 256 x 256), still at most 30 KB.
--     It also notes when (characters.portrait_at), so the sanctuary repaints any picture older than a day.
--     leaderboard_top() is unchanged (its field is still portrait_png_base64).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- The shared world clock. Seconds since the epoch, from the database's clock (clock_timestamp: the real now, not the
-- transaction's start). Anyone may ask (the site could show the hour too); it reads nothing.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.world_clock() returns double precision
language sql volatile set search_path = ''
as $$ select extract(epoch from clock_timestamp())::double precision $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Skills a character has. Acquired = rank 1; Phase F adds ranks 2-5 (skill points) and the other sources.
-- source: shop, quest, boss, potion (Roy 26.10: a skill potion teaches its skill), story (the tutorial / story grants),
-- admin. source_ref: which quest, boss, potion or grant (one-time claims, Phase F).
-- character_id names its character without a foreign key, on purpose: this file goes to the live project through a
-- connector that stops on destructive words, and a key that lets a character be removed with its skills needs one. A
-- removed character's rows (none yet: no skills are granted before the tutorial phase) reach no one: the policy reads
-- skills only through a character the player owns, and character ids are random uuids, never reused. The tutorial
-- phase's migration, pasted by Roy in the SQL Editor, adds the key and its clean-up.
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.character_skills (
  character_id uuid not null,
  skill_id     text not null check (skill_id ~ '^[a-z0-9_]{1,40}$'),
  rank         smallint not null default 1 check (rank between 1 and 5),
  source       text not null check (source in ('shop', 'quest', 'boss', 'potion', 'story', 'admin')),
  source_ref   text check (source_ref is null or char_length(source_ref) <= 80),
  acquired_at  timestamptz not null default now(),
  primary key (character_id, skill_id)
);
alter table public.character_skills enable row level security;
revoke all on public.character_skills from anon, authenticated;
grant select on public.character_skills to authenticated;
do $$ begin -- (made once: a re-run finds it there and leaves it)
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'character_skills' and policyname = 'character_skills_select_own') then
    create policy character_skills_select_own on public.character_skills for select to authenticated
      using (exists (select 1 from public.characters c where c.id = character_id and c.account_id = (select auth.uid())));
  end if;
end $$;

-- Where and with what a new online character starts (provisional, like the rest of the online config; js/online/appearance.js
-- START holds the client's copy and the server test checks they agree). The place: the hamlet nearest Elaia (poi.js
-- planHamlets), or a road point 320 m out of Elaia if none stands within 1500 m; the client finds it (js/online/play.js
-- onlineSpawn), the server only keeps the rule. The skills: none, not even the campaign's Dash ('charge'): only the basic
-- attack (Roy 26.10 18:21). create_character gives whatever this list holds.
insert into private.online_config (key, value) values ('start', '{
  "near": "elaia", "at": "hamlet", "within": 1500, "fallback": 320, "skills": []
}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

-- ---------------------------------------------------------------------------------------------------------------------
-- Appearance ids (spec 6.3), one list: body f / m; three hairstyles and two outfits per body; three skin tones for both;
-- sword, spear or axe (no shield); and (Roy 26.10 18:50) a hair colour for both: teal, black, brown, auburn, blonde or
-- white. The hair colour may be missing (a look stored before it: the body's default, teal for a woman, black for a man).
-- Val's look: {"body":"f","hair":"f_braids","hair_color":"teal","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.valid_appearance(a jsonb) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select jsonb_typeof(a) = 'object'
    and coalesce(a ->> 'skin', '') in ('skin_1', 'skin_2', 'skin_3')
    and coalesce(a ->> 'weapon', '') in ('sword', 'spear', 'axe')
    and (not (a ? 'hair_color') or coalesce(a ->> 'hair_color', '') in ('teal', 'black', 'brown', 'auburn', 'blonde', 'white'))
    and case a ->> 'body'
      when 'f' then a ->> 'hair' in ('f_braids', 'f_bun', 'f_loose') and a ->> 'outfit' in ('f_white_dress', 'f_battle_dress')
      when 'm' then a ->> 'hair' in ('m_crop', 'm_curls', 'm_locks') and a ->> 'outfit' in ('m_white_chiton', 'm_battle_kit')
      else false end
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Create (spec 6.4): everything checked again on the server, the lowest free position taken, the start skills given.
-- Errors: NOT_SIGNED_IN, NAME_INVALID:<rule>, NAME_TAKEN, APPEARANCE_INVALID, SLOTS_FULL.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.create_character(p_name text, p_appearance jsonb) returns public.characters
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); problem text; free_slot int; pools jsonb := private.start_pools(); r public.characters;
  start jsonb := (select value from private.online_config where key = 'start');
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  perform 1 from public.profiles where id = uid for update; -- one create / reorder at a time per account
  if not found then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  problem := public.character_name_problem(p_name);
  if problem is not null then raise exception 'NAME_INVALID:%', problem using errcode = 'P0001'; end if;
  if not public.valid_appearance(p_appearance) then raise exception 'APPEARANCE_INVALID' using errcode = 'P0001'; end if;
  select min(s) into free_slot from generate_series(0, 4) s
    where not exists (select 1 from public.characters c where c.account_id = uid and c.slot = s);
  if free_slot is null then raise exception 'SLOTS_FULL' using errcode = 'P0001'; end if;
  begin
    insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance)
    values (uid, free_slot, normalize(p_name, NFKC), public.norm_name(p_name), (pools ->> 'hp')::int, (pools ->> 'mp')::int,
      jsonb_build_object('v', 1, 'body', p_appearance ->> 'body', 'hair', p_appearance ->> 'hair',
        'hair_color', coalesce(p_appearance ->> 'hair_color', case p_appearance ->> 'body' when 'm' then 'black' else 'teal' end),
        'skin', p_appearance ->> 'skin', 'outfit', p_appearance ->> 'outfit', 'weapon', p_appearance ->> 'weapon'))
    returning * into r;
  exception when unique_violation then
    raise exception 'NAME_TAKEN' using errcode = 'P0001';
  end;
  insert into public.character_skills (character_id, skill_id, source, source_ref)
    select r.id, s, 'story', 'start' from jsonb_array_elements_text(coalesce(start -> 'skills', '[]'::jsonb)) s
    on conflict do nothing;
  return r;
end $$;

-- characters made before this migration (none on the live project yet; the local tests make some) get the start skills too
insert into public.character_skills (character_id, skill_id, source, source_ref)
  select c.id, s, 'story', 'start' from public.characters c
    cross join jsonb_array_elements_text(coalesce((select value -> 'skills' from private.online_config where key = 'start'), '[]'::jsonb)) s
  where not exists (select 1 from public.character_skills k where k.character_id = c.id)
  on conflict do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- The character's picture (the website's Hall of Fame): the whole character, upright. Store or clear (null): base64 PNG
-- (a data: prefix is allowed), at most 30 KB (30720 bytes: Phase B's column check, 41000 characters of base64, stays as it
-- is; the game's 160 x 320 pictures are 10 to 16 KB), at most 256 wide and 512 tall (was 256 x 256).
-- Errors: NOT_SIGNED_IN, NOT_FOUND, PORTRAIT_INVALID, PORTRAIT_TOO_LARGE.
-- ---------------------------------------------------------------------------------------------------------------------
-- when it was painted: the game paints it again on leaving the world, and the sanctuary repaints any older than a day
-- (Roy 26.10 18:08: the Hall of Fame shows the character as it is today)
alter table public.characters add column if not exists portrait_at timestamptz;

create or replace function public.set_character_portrait(p_id uuid, p_png_base64 text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); b bytea; w int; h int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  perform 1 from public.characters where id = p_id and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_png_base64 is null then update public.characters set portrait_png = null, portrait_at = null where id = p_id; return; end if;
  if octet_length(p_png_base64) > 120000 then raise exception 'PORTRAIT_TOO_LARGE' using errcode = 'P0001'; end if;
  begin
    b := decode(regexp_replace(regexp_replace(p_png_base64, '^data:image/png;base64,', ''), '\s', '', 'g'), 'base64');
  exception when others then raise exception 'PORTRAIT_INVALID' using errcode = 'P0001';
  end;
  if octet_length(b) > 30720 then raise exception 'PORTRAIT_TOO_LARGE' using errcode = 'P0001'; end if;
  -- a PNG: the signature, then the IHDR chunk with the width and height
  if octet_length(b) < 33 or substring(b from 1 for 8) <> '\x89504e470d0a1a0a'::bytea or substring(b from 13 for 4) <> '\x49484452'::bytea then
    raise exception 'PORTRAIT_INVALID' using errcode = 'P0001';
  end if;
  w := (get_byte(b, 16) << 24) | (get_byte(b, 17) << 16) | (get_byte(b, 18) << 8) | get_byte(b, 19);
  h := (get_byte(b, 20) << 24) | (get_byte(b, 21) << 16) | (get_byte(b, 22) << 8) | get_byte(b, 23);
  if w < 1 or h < 1 or w > 256 or h > 512 then raise exception 'PORTRAIT_INVALID' using errcode = 'P0001'; end if;
  update public.characters set portrait_png = translate(encode(b, 'base64'), E'\n', ''), portrait_at = now() where id = p_id;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Who may call what (as in Phase B: take back the default grants, then grant each function where it belongs)
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on function public.world_clock(), public.valid_appearance(jsonb), public.create_character(text, jsonb), public.set_character_portrait(uuid, text) from public, anon, authenticated;
grant execute on function public.world_clock(), public.valid_appearance(jsonb) to anon, authenticated, service_role;
grant execute on function public.create_character(text, jsonb), public.set_character_portrait(uuid, text) to authenticated;
