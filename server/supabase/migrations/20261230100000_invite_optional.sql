-- The Serpent's Oath BETA (Roy 20.11): for now, no invitation code is needed to register. The invitation system stays
-- as it is (20261116120000_invite_codes.sql: the codes, who used which, invite_new, redeem_invite); it is only switched off:
--   * email sign-up (the launcher, the game, the website) is let through with no code;
--   * Google accounts that were waiting for a code (account_status.needs_invite) are ready as soon as this runs
--     (private.invited() lets everyone in while the codes are off), if the rest of the account is filled in;
--   * public.legal_info() now also says invite_required (true / false), so the sign-up forms hide the code field
--     while it is false and show it again when it is true, with no new launcher or game version.
--
-- TO TURN THE CODES BACK ON, run this one line in the SQL Editor:
--     update private.invite_config set required = true;
-- (and to turn them off again:   update private.invite_config set required = false;)
-- Accounts made while the codes are off have no code. With only the line above they would be asked for one again (not
-- ready until redeem_invite). To let every account that exists at that moment stay in, run this line BEFORE it:
--     insert into private.invite_grandfathered (account_id) select id from auth.users on conflict do nothing;
-- Note: running THIS file again (or the whole setup.sql) switches the codes off again; after that, run the line above
-- once more if they should be on.
-- Can be run again (every statement is idempotent). Paste after 20261229100000_fateforge_sources.sql.

update private.invite_config set required = false;

-- what the sign-up forms need to know (anyone may ask): the legal settings, and whether sign-up needs an invitation code
create or replace function public.legal_info() returns jsonb
language sql stable security definer set search_path = ''
as $$ select private.legal() || jsonb_build_object('invite_required', private.invite_required()) $$;
revoke all on function public.legal_info() from public;
grant execute on function public.legal_info() to anon, authenticated;
