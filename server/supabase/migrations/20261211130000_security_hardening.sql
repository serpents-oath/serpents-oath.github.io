-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: SECURITY HARDENING (Roy 11.11, branch logic92: "I want the game as protected as
-- possible, both in the logic of how things work and physically"). The findings and what is still open:
-- Documentation/SECURITY_AUDIT.md. Runs after 20261202184000_jobs_no_stat_req.sql. It can be run again (every part is
-- idempotent: create or replace, add column if not exists, grants re-applied).
--
--   1. Who may run what. Supabase lets anon (anyone holding the public key, never signed in) run every new public function
--      unless a migration revokes it. Signed-out callers keep exactly these, which the sign-in screens, the bug reporter of
--      the campaign and the forum's public pages need: login_email, username_status, legal_info, submit_bug_report,
--      leaderboard_top and the forum's readers (forum_home, forum_topics, forum_topic, forum_user, forum_ranks,
--      forum_filter_words, forum_me). Every other public SECURITY DEFINER function is revoked from anon, among them the
--      forum's writers (forum_new_topic, forum_reply, forum_edit, forum_delete, forum_mod), which refused a signed-out
--      caller inside already (NOT_SIGNED_IN) but were still reachable. Nothing changes for a signed-in player.
--   2. The caller's address. private.req_ip() takes Cloudflare's cf-connecting-ip first (set by the edge, a client cannot
--      forge it), then x-real-ip, then the first x-forwarded-for entry (which a client CAN write itself). ac_ip_hash (the
--      witness reports' "different network" rule) now uses it too, so a witness can no longer pick its own address.
--   3. login_email (anon): besides 10 failed tries a username and 300 for everyone in 15 minutes, at most 30 failed tries
--      from one address in 15 minutes. One machine can no longer use up the 300 alone and lock the fallback for everybody.
--   4. submit_bug_report (anon for the campaign): a report without an account also counts against its address (5 an hour,
--      as per sender), and reports without an account may fill at most 100 of the 150 an hour, so a flood from signed-out
--      callers with made-up fingerprints never blocks signed-in players' reports.
--   5. private.ac_grant_claim: a grant made for one character's satchel (a dungeon's reward: items, gear, DRACHMAS) could be
--      claimed by ANY other character first (the order only preferred the owner). The drachma part is paid straight into
--      the purse by report_progress, so another player could take someone's dungeon coins. Now a 'satchel' grant is only
--      its own character's; a GM's /drop (ground, stable, or the GM's own satchel, made by admin_grant_record) stays for
--      whoever picks it up, as before.
--   6. private.ac_check_save: the item and weapon/gear allowances were worked out from the time since the previous save
--      only, so a save sent a second after the last one had the whole burst (3,000 units, 60 pieces) again: saving in a
--      loop added thousands of units a minute with no flag at all. Now each is also a bucket kept per character (it fills
--      at the same rate up to the same top the single-save allowance had: burst + rate x window_s); going past the bucket
--      raises the same kind of flag at 'medium' (the rules' alert, never a ban). The single-save check and its severities
--      are unchanged, so an honest save is judged exactly as before.
--   7. Rate limits on calls that cost others: cave_kills_add (one account marking every monster of every cave dead for the
--      whole cycle) takes at most 200 kills at once and 2 a second after that, per account (more are passed over, no
--      error: the cave's own channel still tells the players inside); rt_nudge (a "look at your social list" ping to any
--      player) at most 30 at once and 1 a second per account (more are dropped silently, as a nudge is only a hint).
--      private.rl_take is the shared bucket (private.rate_buckets).
-- No signature changes; no new errors for the game (cave_kills_add and rt_nudge answer as before).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- a token bucket per key: up to p_cost taken now (fills at p_rate a second up to p_burst); returns what was taken
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.rate_buckets (
  key    text primary key,
  credit numeric not null,
  at     timestamptz not null default now()
);
alter table private.rate_buckets enable row level security;
revoke all on private.rate_buckets from public, anon, authenticated;

create or replace function private.rl_take(p_key text, p_burst numeric, p_rate numeric, p_cost numeric) returns numeric
language plpgsql volatile security definer set search_path = ''
as $$
declare b private.rate_buckets; cr numeric; took numeric;
begin
  if p_key is null or p_cost is null or p_cost <= 0 then return 0; end if;
  insert into private.rate_buckets (key, credit, at) values (p_key, p_burst, now()) on conflict (key) do nothing;
  select * into b from private.rate_buckets where key = p_key for update;
  cr := least(p_burst, b.credit + p_rate * greatest(0, extract(epoch from (now() - b.at))));
  took := least(p_cost, greatest(0, floor(cr)));
  update private.rate_buckets set credit = cr - took, at = now() where key = p_key;
  if random() < 0.01 then delete from private.rate_buckets where at < now() - interval '1 day'; end if;
  return took;
end $$;
revoke all on function private.rl_take(text, numeric, numeric, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. the caller's address (null when the request carries none: the SQL editor, the tests)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.req_ip() returns text
language plpgsql stable security definer set search_path = ''
as $$
declare h jsonb; ip text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  if h is null then return null; end if;
  ip := btrim(coalesce(nullif(btrim(h ->> 'cf-connecting-ip'), ''), nullif(btrim(h ->> 'x-real-ip'), ''),
                       split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)));
  return nullif(left(ip, 64), '');
end $$;
revoke all on function private.req_ip() from public, anon, authenticated;

create or replace function private.ac_ip_hash() returns text
language sql stable security definer set search_path = ''
as $$ select case when private.req_ip() is null then null else left(md5('so-ac:' || private.req_ip()), 16) end $$;
revoke all on function private.ac_ip_hash() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. login_email: the address's own limit too
-- ---------------------------------------------------------------------------------------------------------------------
alter table private.login_attempts add column if not exists ip text; -- (hashed, as ac_ip_hash)
create index if not exists login_attempts_ip_at on private.login_attempts (ip, at) where ip is not null;

create or replace function public.login_email(p_username text, p_password text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare n text; h text; addr text; mine int; everyone int; ipn int := 0; v_ip text := private.ac_ip_hash();
begin
  if p_username is null or p_password is null or char_length(p_username) > 64 or octet_length(p_password) > 72 then return null; end if;
  n := public.norm_name(trim(p_username));
  perform pg_advisory_xact_lock(hashtext('serpents-oath:login_email:' || n));
  delete from private.login_attempts where at < now() - interval '1 day';
  select count(*) into mine from private.login_attempts where name_norm = n and not ok and at > now() - interval '15 minutes';
  select count(*) into everyone from private.login_attempts where not ok and at > now() - interval '15 minutes';
  if v_ip is not null then
    select count(*) into ipn from private.login_attempts a where a.ip = v_ip and not a.ok and a.at > now() - interval '15 minutes';
  end if;
  if mine >= 10 or ipn >= 30 or everyone >= 300 then raise exception 'RATE_LIMITED' using errcode = 'P0001'; end if;
  select u.email, u.encrypted_password into addr, h from public.profiles p join auth.users u on u.id = p.id where p.username_norm = n;
  if h is null or h = '' then
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10)); -- the same work as a real check: both answers take as long
  elsif extensions.crypt(p_password, h) = h then
    insert into private.login_attempts (name_norm, ok, ip) values (n, true, v_ip);
    return addr;
  end if;
  insert into private.login_attempts (name_norm, ok, ip) values (n, false, v_ip);
  return null;
end $$;
revoke all on function public.login_email(text, text) from public, anon, authenticated;
grant execute on function public.login_email(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. submit_bug_report: signed-out reports count against their address, and fill at most 100 of the hour's 150
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.bug_report_ips (
  report_id bigint primary key references public.bug_reports (id) on delete cascade,
  ip        text not null,
  at        timestamptz not null default now()
);
create index if not exists bug_report_ips_ip_at on private.bug_report_ips (ip, at);
alter table private.bug_report_ips enable row level security;
revoke all on private.bug_report_ips from public, anon, authenticated;

create or replace function public.submit_bug_report(
  p_text text,
  p_mode text,
  p_fingerprint text,
  p_category text default null,
  p_build text default null,
  p_launcher text default null,
  p_platform text default null,
  p_lang text default null,
  p_context jsonb default null,
  p_client_at timestamptz default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim jsonb := private.bug_limits();
  win interval := make_interval(mins => (lim ->> 'window_min')::int);
  body text := btrim(coalesce(p_text, ''), E' \t\r\n');
  cat text := nullif(btrim(coalesce(p_category, '')), '');
  v_ip text := private.ac_ip_hash();
  mine int; everyone int; anons int := 0; from_ip int := 0; new_id bigint;
begin
  -- the fields
  if char_length(body) < 10 or char_length(body) > 2000 then raise exception 'TEXT_LENGTH' using errcode = 'P0001'; end if;
  if cat is not null and cat not in ('gameplay', 'visual', 'performance', 'crash', 'other') then raise exception 'CATEGORY_INVALID' using errcode = 'P0001'; end if;
  if p_mode is null or p_mode not in ('campaign', 'online') then raise exception 'MODE_INVALID' using errcode = 'P0001'; end if;
  if p_fingerprint is null or p_fingerprint !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'FINGERPRINT_INVALID' using errcode = 'P0001'; end if;
  if char_length(coalesce(p_build, '')) > 40 or char_length(coalesce(p_launcher, '')) > 40
     or char_length(coalesce(p_platform, '')) > 200 or char_length(coalesce(p_lang, '')) > 12 then
    raise exception 'FIELD_TOO_LONG' using errcode = 'P0001';
  end if;
  if p_context is not null and (jsonb_typeof(p_context) <> 'object' or octet_length(p_context::text) > 2000) then
    raise exception 'CONTEXT_INVALID' using errcode = 'P0001';
  end if;
  -- one submit at a time, so the check below and the counts hold
  perform pg_advisory_xact_lock(hashtext('serpents-oath:submit_bug_report'));
  -- the same report a second time (see 20261026180000_bug_reports.sql): the same id back, not counted
  if p_client_at is not null then
    select b.id into new_id from public.bug_reports b
      where b.fingerprint = p_fingerprint and b.client_at = p_client_at and b.text = body
      order by b.id limit 1;
    if new_id is not null then return jsonb_build_object('ok', true, 'id', new_id); end if;
  end if;
  -- the limits
  if uid is not null then
    select count(*) into mine from public.bug_reports where user_id = uid and created_at > now() - win;
  else
    select count(*) into mine from public.bug_reports where fingerprint = p_fingerprint and user_id is null and created_at > now() - win;
    select count(*) into anons from public.bug_reports where user_id is null and created_at > now() - win;
    if v_ip is not null then
      select count(*) into from_ip from private.bug_report_ips x where x.ip = v_ip and x.at > now() - win;
    end if;
  end if;
  select count(*) into everyone from public.bug_reports where created_at > now() - win;
  if mine >= (lim ->> 'per_sender')::int or from_ip >= (lim ->> 'per_sender')::int or everyone >= (lim ->> 'global')::int
     or (uid is null and anons >= coalesce((lim ->> 'global_anon')::int, ((lim ->> 'global')::int * 2) / 3)) then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  insert into public.bug_reports (text, category, mode, build, launcher, platform, lang, context, user_id, fingerprint, client_at)
  values (body, cat, p_mode, nullif(p_build, ''), nullif(p_launcher, ''), nullif(p_platform, ''), nullif(p_lang, ''), p_context, uid, p_fingerprint,
    case when p_client_at between now() - interval '60 days' and now() + interval '1 day' then p_client_at end)
  returning id into new_id;
  if uid is null and v_ip is not null then insert into private.bug_report_ips (report_id, ip) values (new_id, v_ip); end if;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.submit_bug_report(text, text, text, text, text, text, text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.submit_bug_report(text, text, text, text, text, text, text, text, jsonb, timestamptz) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. a satchel grant is its own character's (a GM's drop on the ground stays anyone's)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.ac_grant_claim(p_char uuid, p_item text, p_need numeric) returns numeric
language plpgsql volatile security definer set search_path = ''
as $$
declare got numeric := 0; r record; take bigint;
begin
  if p_need is null or p_need <= 0 or p_item is null then return 0; end if;
  for r in select g.id, g.left_n from private.admin_grants g
            where g.item = p_item and g.left_n > 0 and g.at > now() - make_interval(secs => private.ac_num('grant_ttl_s', 86400))
              and (g.character_id = p_char or coalesce(g."where", 'ground') <> 'satchel'
                   or coalesce((select a.is_admin from public.profiles a where a.id = g.by_account), false)) -- (a GM's own /drop: as before)
            order by (g.character_id = p_char) desc nulls last, g.at
            for update loop
    take := least(r.left_n, ceil(p_need - got))::bigint;
    if take <= 0 then exit; end if;
    update private.admin_grants set left_n = left_n - take where id = r.id;
    insert into private.admin_grant_claims (grant_id, character_id, n) values (r.id, p_char, take);
    got := got + take;
    exit when got >= p_need;
  end loop;
  return least(got, p_need);
end $$;
revoke all on function private.ac_grant_claim(uuid, text, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. the save check: the item and kit allowances are also buckets kept per character (20261110180000 otherwise unchanged)
-- ---------------------------------------------------------------------------------------------------------------------
alter table private.ac_save_state add column if not exists item_credit numeric; -- (null: full)
alter table private.ac_save_state add column if not exists kit_credit numeric;

create or replace function private.ac_check_save(p_uid uuid, p_id uuid, p_old jsonb, p_level int) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w jsonb; nh jsonb; oh jsonb; ni jsonb; oi jsonb; fixed jsonb; st private.ac_save_state; secs numeric; raw_secs numeric;
  smax numeric := private.ac_num('stack_max', 959904); qmax numeric := private.ac_num('quest_max', 99);
  margin numeric := private.ac_num('equip_margin', 5);
  k text; v jsonb; n numeric; o numeric; kind text; changed boolean := false; gr numeric; eff numeric; granted jsonb := '{}'::jsonb;
  unknown text[] := '{}'; bad text[] := '{}'; over text[] := '{}'; qx text[] := '{}'; units numeric := 0; allow numeric;
  kgain numeric; kallow numeric; kgr numeric := 0; nk jsonb; ok_ jsonb; carry jsonb := '[]'::jsonb;
  e text; lv int; was text[]; hi jsonb := '[]'::jsonb; ow jsonb; ow2 jsonb := '{}'::jsonb; nowe numeric := extract(epoch from now());
  px numeric; pz numeric; qx_ numeric; qz_ numeric; dist numeric; jn int; js timestamptz;
  win numeric := private.ac_num('window_s', 900); ibank numeric; kbank numeric; itop numeric; ktop numeric;
begin
  select c.world into w from public.characters c where c.id = p_id;
  if jsonb_typeof(w) <> 'object' then return; end if;
  nh := case when jsonb_typeof(w -> 'hero') = 'object' then w -> 'hero' else '{}'::jsonb end;
  oh := case when jsonb_typeof(p_old) = 'object' and jsonb_typeof(p_old -> 'hero') = 'object' then p_old -> 'hero' else '{}'::jsonb end;
  ni := case when jsonb_typeof(nh -> 'items') = 'object' then nh -> 'items' else '{}'::jsonb end;
  oi := case when jsonb_typeof(oh -> 'items') = 'object' then oh -> 'items' else '{}'::jsonb end;
  select * into st from private.ac_save_state s where s.character_id = p_id for update;
  raw_secs := case when st.character_id is null then null else greatest(0, extract(epoch from (now() - st.at))) end;
  secs := least(win, coalesce(raw_secs, win));
  insert into private.ac_save_state (character_id, at) values (p_id, now()) on conflict (character_id) do update set at = excluded.at;
  -- the buckets: they fill at the allowance's rate up to the most one save could ever be allowed (burst + rate x window)
  itop := private.ac_num('item_burst', 3000) + private.ac_num('item_rate', 10) * win;
  ktop := private.ac_num('kit_burst', 60) + private.ac_num('kit_rate', 0.5) * win;
  ibank := least(itop, coalesce(st.item_credit, itop) + private.ac_num('item_rate', 10) * coalesce(raw_secs, win));
  kbank := least(ktop, coalesce(st.kit_credit, ktop) + private.ac_num('kit_rate', 0.5) * coalesce(raw_secs, win));

  -- the items, one by one (what a /drop granted is taken out of a gain first)
  fixed := ni;
  for k, v in select * from jsonb_each(ni) loop
    o := case when jsonb_typeof(oi -> k) = 'number' then greatest(0, (oi ->> k)::numeric) else 0 end;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric < 0 then
      bad := bad || k; fixed := fixed - k; changed := true; continue;
    end if;
    n := (v #>> '{}')::numeric;
    if n <> floor(n) then bad := bad || k; n := floor(n); fixed := jsonb_set(fixed, array[k], to_jsonb(n)); changed := true; end if;
    gr := case when n > o then private.ac_grant_claim(p_id, k, n - o) else 0 end;
    if gr > 0 then granted := granted || jsonb_build_object(k, gr); end if;
    if n > smax then
      if n - gr > smax then over := over || k; end if; -- (a stack a /drop pushed over the cap is cut, not flagged)
      n := smax; fixed := jsonb_set(fixed, array[k], to_jsonb(n)); changed := true;
    end if;
    eff := greatest(0, n - o - gr);
    kind := private.ac_item_kind(k);
    if kind is null and eff > 0 then unknown := unknown || k; end if;
    if kind in ('quest', 'key') then
      if n - gr > qmax and eff > 0 then qx := qx || k; end if;
    else
      units := units + eff;
    end if;
  end loop;
  if changed then
    update public.characters set world = jsonb_set(world, '{hero,items}', fixed) where id = p_id;
  end if;
  if cardinality(bad) > 0 or cardinality(over) > 0 then
    perform private.ac_flag(p_uid, p_id, 'item_count', 'critical', jsonb_build_object('invalid', to_jsonb(bad[1:20]), 'over_max', to_jsonb(over[1:20]), 'max', smax), 'save');
  end if;
  if cardinality(unknown) > 0 then
    perform private.ac_flag(p_uid, p_id, 'item_unknown', 'medium', jsonb_build_object('ids', to_jsonb(unknown[1:20]), 'n', cardinality(unknown)), 'save');
  end if;
  if cardinality(qx) > 0 then
    perform private.ac_flag(p_uid, p_id, 'quest_item_excess', 'low', jsonb_build_object('ids', to_jsonb(qx[1:20]), 'max', qmax), 'save');
  end if;
  allow := private.ac_num('item_burst', 3000) + private.ac_num('item_rate', 10) * secs;
  if units > allow then
    perform private.ac_flag(p_uid, p_id, 'item_rate', case when units > private.ac_num('rate_crit_x', 20) * allow then 'critical' else 'medium' end,
      jsonb_build_object('units', units, 'allow', round(allow), 'seconds', round(secs), 'granted', granted), 'save');
  elsif units > ibank then -- (within one save's allowance, but many quick saves together are past it)
    perform private.ac_flag(p_uid, p_id, 'item_rate', 'medium',
      jsonb_build_object('units', units, 'bucket', round(ibank), 'seconds', round(coalesce(raw_secs, win)), 'granted', granted, 'via', 'bucket'), 'save');
  end if;
  ibank := greatest(0, ibank - units);

  -- weapons and gear: the gain, less what /drop granted of each id; a new one over her level in the satchel is only noted
  nk := private.ac_kit_ids(nh); ok_ := private.ac_kit_ids(oh);
  for k, v in select * from jsonb_each(nk) loop
    o := coalesce((ok_ ->> k)::numeric, 0); n := (v #>> '{}')::numeric;
    if n > o then
      gr := private.ac_grant_claim(p_id, k, n - o);
      kgr := kgr + gr;
      lv := private.ac_item_level(k);
      if o = 0 and lv is not null and lv > p_level + margin and jsonb_array_length(carry) < 20 then carry := carry || jsonb_build_object('id', k, 'level', lv); end if;
    end if;
  end loop;
  kgain := private.ac_kit_count(nh) - private.ac_kit_count(oh) - kgr;
  kallow := private.ac_num('kit_burst', 60) + private.ac_num('kit_rate', 0.5) * secs;
  if kgain > kallow then
    perform private.ac_flag(p_uid, p_id, 'kit_rate', case when kgain > 10 * kallow then 'high' else 'medium' end,
      jsonb_build_object('gained', kgain, 'allow', round(kallow), 'seconds', round(secs), 'granted', kgr), 'save');
  elsif kgain > kbank then
    perform private.ac_flag(p_uid, p_id, 'kit_rate', 'medium',
      jsonb_build_object('gained', kgain, 'bucket', round(kbank), 'seconds', round(coalesce(raw_secs, win)), 'granted', kgr, 'via', 'bucket'), 'save');
  end if;
  kbank := greatest(0, kbank - greatest(kgain, 0));
  update private.ac_save_state set item_credit = ibank, kit_credit = kbank where character_id = p_id;
  if jsonb_array_length(carry) > 0 then
    perform private.ac_flag(p_uid, p_id, 'carry_level', 'info', jsonb_build_object('carried', carry, 'level', p_level), 'save');
  end if;

  -- what she wears: over her level + margin, still worn and still over the server's level equip_confirm_s later => equip_level
  -- (a piece first seen worn is remembered; one worn before the anticheat first saw her, and not remembered, is grandfathered)
  ow := coalesce(st.over_worn, '{}'::jsonb);
  was := private.ac_worn(oh);
  foreach e in array private.ac_worn(nh) loop
    lv := private.ac_item_level(e);
    if lv is null or lv <= p_level + margin then continue; end if;
    if ow ? e and jsonb_typeof(ow -> e) = 'number' then
      ow2 := ow2 || jsonb_build_object(e, ow -> e);
      if nowe - (ow ->> e)::numeric >= private.ac_num('equip_confirm_s', 60) then
        hi := hi || jsonb_build_object('id', e, 'level', lv, 'worn_s', round(nowe - (ow ->> e)::numeric));
      end if;
    elsif not (e = any (was)) then
      ow2 := ow2 || jsonb_build_object(e, round(nowe));
    end if;
  end loop;
  update private.ac_save_state set over_worn = ow2 where character_id = p_id;
  if jsonb_array_length(hi) > 0 then
    perform private.ac_flag(p_uid, p_id, 'equip_level', 'high', jsonb_build_object('worn', hi, 'level', p_level, 'margin', margin), 'save');
  end if;

  -- where she stands: a jump between two saves (portals, ferries and death jump too: a line in the log; many: an alert)
  if raw_secs is not null and jsonb_typeof(w -> 'pos') = 'array' and jsonb_typeof(p_old -> 'pos') = 'array'
     and jsonb_typeof(w -> 'pos' -> 0) = 'number' and jsonb_typeof(w -> 'pos' -> 1) = 'number'
     and jsonb_typeof(p_old -> 'pos' -> 0) = 'number' and jsonb_typeof(p_old -> 'pos' -> 1) = 'number' then
    px := (w -> 'pos' ->> 0)::numeric; pz := (w -> 'pos' ->> 1)::numeric; qx_ := (p_old -> 'pos' ->> 0)::numeric; qz_ := (p_old -> 'pos' ->> 1)::numeric;
    dist := sqrt(power(least(1e7, abs(px - qx_)), 2) + power(least(1e7, abs(pz - qz_)), 2));
    if dist > private.ac_num('pos_min_m', 300) and dist / greatest(raw_secs, 1) > private.ac_num('pos_speed', 60) then
      jn := case when st.jump_since is not null and st.jump_since > now() - interval '1 hour' then st.jump_n + 1 else 1 end;
      js := case when jn = 1 then now() else st.jump_since end;
      update private.ac_save_state set jump_n = jn, jump_since = js where character_id = p_id;
      perform private.ac_flag(p_uid, p_id, 'pos_jump', 'low', jsonb_build_object('m', round(dist), 'seconds', round(raw_secs, 1)), 'save');
      if jn >= private.ac_num('pos_jump_many', 20) then
        perform private.ac_flag(p_uid, p_id, 'pos_jump_many', 'medium', jsonb_build_object('jumps_1h', jn, 'last_m', round(dist)), 'save');
      end if;
    end if;
  end if;
end $$;
revoke all on function private.ac_check_save(uuid, uuid, jsonb, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. rate limits: cave_kills_add and rt_nudge (same answers as before)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.cave_kills_add(p_cave text, p_cycle integer, p_idx integer[]) returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare c integer := private.cave_cycle_now(); n integer := 0; ids smallint[]; room int;
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT' using errcode = 'P0001'; end if;
  perform private.cave_check(p_cave);
  if p_cycle is null or p_cycle < c - 1 or p_cycle > c + 1 then raise exception 'CYCLE_INVALID' using errcode = 'P0001'; end if;
  if p_idx is null or cardinality(p_idx) < 1 or cardinality(p_idx) > 64 or exists (select 1 from unnest(p_idx) i where i is null or i < 0 or i > 399) then
    raise exception 'KILLS_INVALID' using errcode = 'P0001';
  end if;
  -- only the deaths not on the list yet cost: the account's bucket (200 at once, 2 a second) decides how many of them count
  select coalesce(array_agg(d.i order by d.i), '{}') into ids from (select distinct unnest(p_idx)::smallint i) d
    where not exists (select 1 from public.cave_cycle_kills k where k.cave_id = p_cave and k.cycle = p_cycle and k.idx = d.i);
  if cardinality(ids) = 0 then return 0; end if;
  room := private.rl_take('cave:' || auth.uid()::text, 200, 2, cardinality(ids))::int;
  if room <= 0 then return 0; end if;
  insert into public.cave_cycle_kills (cave_id, cycle, idx)
    select p_cave, p_cycle, i from unnest(ids[1:room]) i
    on conflict do nothing;
  get diagnostics n = row_count;
  delete from public.cave_cycle_kills where cycle < c - 2; -- (the cycles that are over: a small table)
  return n;
end $$;
revoke all on function public.cave_kills_add(text, integer, integer[]) from public, anon, authenticated;
grant execute on function public.cave_kills_add(text, integer, integer[]) to authenticated;

create or replace function public.rt_nudge(p_to uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select a.character_id into me from private.rt_active a where a.account_id = auth.uid();
  if me is null then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
  if p_to is null or not exists (select 1 from public.characters where id = p_to) then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  if private.rl_take('nudge:' || auth.uid()::text, 30, 1, 1) < 1 then return; end if; -- (a flood: dropped; a nudge is only a hint)
  perform realtime.send(jsonb_build_object('type', 'social', 'from', me), 'social', 'player:' || p_to::text, true);
end $$;
revoke all on function public.rt_nudge(uuid) from public, anon, authenticated;
grant execute on function public.rt_nudge(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. last: anon keeps only the public functions it needs (every other public SECURITY DEFINER function, also any made in
--    the dashboard outside these files, is revoked from anon; PUBLIC is revoked too, as anon is one of PUBLIC)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare f record;
  keep text[] := array['login_email', 'email_registered', 'username_status', 'legal_info', 'submit_bug_report', 'leaderboard_top',
                       'forum_home', 'forum_topics', 'forum_topic', 'forum_user', 'forum_ranks', 'forum_filter_words', 'forum_me'];
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and p.prokind = 'f' and not (p.proname = any (keep)) loop
    -- (who may run it now through PUBLIC keeps it by name: authenticated and service_role lose nothing)
    if has_function_privilege('authenticated', f.sig, 'execute') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if has_function_privilege('service_role', f.sig, 'execute') then execute format('grant execute on function %s to service_role', f.sig); end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;
-- the forum's writers: signed-in players only (they were granted to authenticated by 20261111120000_forum.sql)
grant execute on function public.forum_new_topic(text, text, text), public.forum_reply(bigint, text), public.forum_edit(bigint, text, text),
  public.forum_delete(bigint), public.forum_mod(bigint, text, text) to authenticated;
