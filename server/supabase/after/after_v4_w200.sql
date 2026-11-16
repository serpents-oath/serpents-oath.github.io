-- AFTER PUBLISH: skills v4 + weapons 200 shipped ON for everyone online (Roy 16.11: "ship both").
-- Not a migration and not in setup.sql. Run this file ONCE, by hand, AFTER the release is published. Running it again is safe:
-- a second call finds nothing left to change.
--
-- ORDER (please follow it):
--   1. Apply setup.sql or the migrations first. 20261218100000_skills_v4.sql and 20261220100000_weapons200_replace.sql only add
--      tables and functions. They change nothing a player owns.
--   2. Publish the new client, where both switches are ON by default online. Wait until players are on it: the launcher installs
--      the update; for any web tabs still open, wait for a quiet hour or a maintenance window.
--      WHY: an OLD client still running has the weapons-200 switch OFF. After step 3 it would load ids it does not know, the hero
--      drops unknown ids on load (rpg.js), and its next save would lose those weapons. Never run step 3 before step 2.
--   3. Run the call below.
--      A new client that was already playing during the call may save its old hero back once. Nothing is lost: the old ids still
--      work with the switch on. Run the call again later to replace them; it only changes what is still old.
--
-- SKILLS v4: NO admin call is needed.
--   The conversion runs by itself, once per character, the first time that character opens a v4 page (the new client):
--   js/skillsv4/online.js calls public.skills_v4_sync.
--   - Old skills that have a v4 successor switch to it (private.skill_v4_owned).
--   - Old skills with no successor are refunded in drachmas, once; private.skill_v4_sync records that it was done.
--   - Salmon Toss replaces Charge in the client's kit conversion (js/skillsv4/kit.js).
--   An old client never calls skills_v4_sync, so it cannot get in the way: the old kit stays saved next to jobKitV4.
--
-- WHO CAN RUN THE CALL: private.require_admin checks two things:
--   - auth.uid() is an account with profiles.is_admin;
--   - that account's character in the world right now (private.rt_active) is an 'admin' character.
--   The SQL Editor's default user (postgres, with no JWT) gets NOT_ADMIN, and nothing changes.
--   So, enter the world on your admin character in the game first. Then run this in the SQL Editor as YOUR OWN account: put your
--   account e-mail in the one place below. The whole call is one transaction: an error changes nothing.

begin;
select set_config('request.jwt.claims',
  json_build_object('sub', (select u.id from auth.users u where u.email = 'YOUR-ADMIN-EMAIL@example.com'), 'role', 'authenticated')::text,
  true);
set local role authenticated;

-- WEAPONS 200: every character's world, the account bank's rows, and open trades that offer an old weapon (those are cancelled,
-- reason 'weapons200'). It writes a log row to private.w200_replace_log and returns {"worlds", "bank_rows", "trades"}.
select public.w200_replace_owned();

commit;
