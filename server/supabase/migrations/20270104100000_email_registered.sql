-- =====================================================================================================================
-- The Serpent's Oath: one "Sign in / Register" (Roy 09.12). The launcher and the website ask for the email first; if an
-- account has that address the next step is its password, if not it is the registration form with the address filled
-- in. Signing in with a username is gone (the public name, profiles.username, stays as it is).
--
-- public.email_registered(p_email) -> true / false: is there an account (any sign-in kind: password or Google; confirmed
-- or not) with this address? Anyone may ask (anon, before signing in). An unusable address (empty, over 254 characters,
-- no '@') is simply false.
--
-- Against walking through addresses to learn who plays (enumeration), it is rate limited with the shared token bucket of
-- 20261211130000_security_hardening.sql (private.rl_take, private.rate_buckets), and RATE_LIMITED (P0001) is raised past:
--   * 10 lookups at once from one address (the caller's IP, hashed as private.ac_ip_hash), then 1 every 6 seconds;
--   * 120 at once from everybody together, then 2 a second (a flood from many addresses cannot run on for long).
-- The clients never wait on this: a refused or failed lookup (RATE_LIMITED, an older database without this function)
-- shows the password step with a "New here? Create an account" link, as before, so signing in is never blocked.
--
-- 20261211130000_security_hardening.sql revokes anon from every public SECURITY DEFINER function not on its keep list;
-- email_registered is on that list now (one word added there), so running that file again keeps this grant.
-- Can be run again (create or replace; grants re-applied). Paste after 20270103100000_skills_wizard.sql.
-- =====================================================================================================================

create or replace function public.email_registered(p_email text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v text := lower(btrim(coalesce(p_email, ''))); v_ip text := private.ac_ip_hash();
begin
  if v = '' or char_length(v) > 254 or position('@' in v) < 2 then return false; end if;
  -- the caller's own bucket first (a caller who is over it does not use up everybody's), then everybody's
  if v_ip is not null and private.rl_take('email_registered:ip:' || v_ip, 10, 1.0 / 6, 1) < 1 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  if private.rl_take('email_registered:all', 120, 2, 1) < 1 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  return exists (select 1 from auth.users u where lower(u.email) = v);
end $$;
revoke all on function public.email_registered(text) from public, anon, authenticated;
grant execute on function public.email_registered(text) to anon, authenticated;
