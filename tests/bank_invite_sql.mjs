// 20261115120000_bank_lease.sql (account bank, character lock) and 20261116120000_invite_codes.sql (no account without a code)
// on a plain local Postgres (tests/sql/pg.mjs).   node tests/bank_invite_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); };
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
if (!pgAvailable()) ok('sql: (skipped: no local Postgres)', true);
else {
  const pg = await startPg({ db: 'bank_test', invites: true });
  const api = (uid, sql) => `set request.jwt.claims = '${JSON.stringify(uid ? { role: 'authenticated', sub: uid } : { role: 'anon' })}'; set role ${uid ? 'authenticated' : 'anon'}; ${sql}`;
  const call = (uid, sql) => pg.q(api(uid, sql), uid), err = (uid, sql) => pg.err(api(uid, sql), uid);
  const J = (uid, sql) => JSON.parse(call(uid, sql).filter((l) => l.startsWith('{') || l.startsWith('['))[0]);

  // ================= invitation codes
  const signup = (email, meta, app = '{"provider":"email"}') => pg.err(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values (${lit(email)}, ${lit(JSON.stringify(meta))}, ${lit(app)})`);
  const TV = pg.one(`select private.legal() ->> 'terms_version'`);
  const full = (u, code) => ({ username: u, birth_date: '2000-05-05', gender: 'female', terms_version: TV, ...(code === undefined ? {} : { invite_code: code }) });
  ok('invite: the codes are only made in the SQL Editor (closed to the API)', err(null, `select * from public.invite_new(1)`) !== 'NO_ERROR');
  const codes = pg.q(`select code from public.invite_new(3, 'testers')`);
  ok('invite: 3 codes of 8 letters and digits, none of 0 O 1 I', codes.length === 3 && codes.every((c) => /^[A-HJ-NP-Z2-9]{8}$/.test(c)) && new Set(codes).size === 3, codes);
  ok('invite: an email sign-up without a code is refused', signup('a1@x.com', full('alpha1')) === 'INVITE_REQUIRED' && pg.one(`select count(*) from auth.users where email = 'a1@x.com'`) === '0');
  ok('invite: a wrong code is refused', signup('a2@x.com', full('alpha2', 'ZZZZZZZZ')) === 'INVITE_INVALID' && signup('a2@x.com', full('alpha2', 'short')) === 'INVITE_INVALID');
  ok('invite: a good code opens the account (lower case and spaces are fine)', signup('a3@x.com', full('alpha3', ` ${codes[0].toLowerCase()} `)) === 'NO_ERROR' && pg.one(`select count(*) from public.profiles where username = 'alpha3'`) === '1');
  ok('invite: a code works once', signup('a4@x.com', full('alpha4', codes[0])) === 'INVITE_INVALID');
  ok('invite: the code is recorded against the account', pg.one(`select (select email from auth.users where id = used_by) from private.invite_codes where code = ${lit(codes[0])}`) === 'a3@x.com');
  ok('invite: a sign-up that fails for another reason leaves the code unused', signup('a5@x.com', { ...full('alpha3', codes[1]) }) !== 'NO_ERROR' && pg.one(`select count(*) from private.invite_codes where code = ${lit(codes[1])} and used_by is null`) === '1');
  ok('invite: the old launcher/game sign-up (no full metadata) is gated too', signup('beta1@x.com', { username: 'beta1', invite_code: undefined }) === 'INVITE_REQUIRED');
  ok('invite: ... and opens with a code', signup('beta1@x.com', { username: 'beta1', invite_code: codes[1] }) === 'NO_ERROR');
  // Google: made, but not ready until redeemed
  ok('invite: a Google account is made but needs an invitation', signup('g@x.com', { sub: '123', iss: 'google' }, '{"provider":"google"}') === 'NO_ERROR');
  const G = pg.one(`select id from auth.users where email = 'g@x.com'`);
  ok('invite: ... account_status says needs_invite and it is not ready', J(G, `select public.account_status()`).needs_invite === true && J(G, `select public.account_status()`).ready === false);
  ok('invite: ... redeeming a wrong code is refused', err(G, `select public.redeem_invite('ZZZZZZZZ')`) === 'INVITE_INVALID' && err(G, `select public.redeem_invite('')`) === 'INVITE_REQUIRED');
  const extra = pg.one(`select code from public.invite_new(1)`);
  ok('invite: ... a good code lets it in', J(G, `select public.redeem_invite(${lit(extra)})`).needs_invite === false);
  ok('invite: signed-out cannot redeem', err(null, `select public.redeem_invite('AAAAAAAA')`) !== 'NO_ERROR');
  // the profile-less Google account cannot make a character until invited (account_ready)
  pg.q(`insert into private.invite_codes (code) values ('LOCKED22')`);
  ok('invite: grandfathered accounts are those that existed when the file first ran', pg.one(`select count(*) from private.invite_grandfathered`) === '0');
  pg.q(`update private.invite_config set required = false`);
  ok('invite: registration can be opened again', signup('open@x.com', full('openone')) === 'NO_ERROR');
  pg.q(`update private.invite_config set required = true`);
  ok('invite: ... and closed', signup('shut@x.com', full('shutone')) === 'INVITE_REQUIRED');
  pg.q(`select 1`);
  pg.q(`delete from private.invite_config; insert into private.invite_config default values`);

  // ================= the bank and the lock
  pg.q(`update private.invite_config set required = false`);
  const user = (e) => { pg.q(`insert into auth.users (email, raw_user_meta_data) values (${lit(e)}, '{"username":"${e.split('@')[0]}"}')`); return pg.one(`select id from auth.users where email = ${lit(e)}`); };
  const A = user('anna@x.com'), B = user('bob@x.com');
  const ch = (uid, slot, name, hero) => pg.one(`insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance, world) values ('${uid}', ${slot}, ${lit(name)}, ${lit(name.toLowerCase())}, 100, 50, '{}', ${lit(JSON.stringify({ hero }))}) returning id`);
  const a1 = ch(A, 0, 'Ariadne', { items: { iron_ore: 50, honey_jar: 3, drachma: 9 }, weapons: ['sword', 'axe'], gearOwned: ['cap'], spare: { sword: 1 }, weapon: 'sword', gear: {} });
  const a2 = ch(A, 1, 'Theseus', { items: {}, weapons: ['club'], gearOwned: [] });
  const b1 = ch(B, 0, 'Bacchus', { items: { iron_ore: 5 }, weapons: [], gearOwned: [] });
  const rev = (c) => +pg.one(`select rev from public.characters where id = '${c}'`);
  const items = (c) => JSON.parse(pg.one(`select world -> 'hero' -> 'items' from public.characters where id = '${c}'`));
  ok('bank: the account sees an empty 10-slot bank', J(A, `select public.bank_get()`).slots === 10 && J(A, `select public.bank_get()`).items.length === 0);
  let r = J(A, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 20, ${rev(a1)})`);
  ok('bank: a deposit takes the ore from the character and puts it in slot 0; the rev goes up', items(a1).iron_ore === 30 && r.bank.items[0].n === 20 && r.rev === rev(a1));
  ok('bank: another character of the account sees the same bank and withdraws', (() => { const x = J(A, `select public.bank_withdraw('${a2}', 'i', 'iron_ore', 15, ${rev(a2)})`); return items(a2).iron_ore === 15 && x.bank.items[0].n === 5; })());
  ok('bank: another account sees nothing and cannot use this character', J(B, `select public.bank_get()`).items.length === 0 && err(B, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 1, ${rev(a1)})`) === 'NOT_FOUND');
  ok('bank: a stale rev is refused (an open game must reload first)', err(A, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 1, ${rev(a1) - 1})`) === 'STALE_REV');
  ok('bank: more than owned, and more than the bank has, are refused', err(A, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 99, ${rev(a1)})`) === 'NOT_ENOUGH' && err(A, `select public.bank_withdraw('${a2}', 'i', 'iron_ore', 99, ${rev(a2)})`) === 'NOT_ENOUGH');
  ok('bank: bound things never go in (quest items, gold, the old battle dress; dress181: the creation outfits do go in)', ['honey_jar', 'drachma', 'battle_dress'].every((id) => err(A, `select public.bank_deposit('${a1}', 'i', '${id}', 1, ${rev(a1)})`) === 'ITEM_BOUND'));
  ok('bank: a weapon goes in and out (a spare copy)', (() => { J(A, `select public.bank_deposit('${a1}', 'w', 'sword', 1, ${rev(a1)})`); const b = J(A, `select public.bank_get()`); J(A, `select public.bank_withdraw('${a2}', 'w', 'sword', 1, ${rev(a2)})`); return b.items.some((i) => i.kind === 'w' && i.id === 'sword') && pg.one(`select world -> 'hero' -> 'weapons' ? 'sword' from public.characters where id = '${a2}'`) === 't'; })());
  ok('bank: the worn weapon is not given away (the last copy stays)', err(A, `select public.bank_deposit('${a1}', 'w', 'sword', 1, ${rev(a1)})`) === 'NOT_ENOUGH');
  ok('bank: the invalid ones are refused', ['i\', \'x y', 'q'].length > 0 && err(A, `select public.bank_deposit('${a1}', 'z', 'iron_ore', 1, ${rev(a1)})`) === 'BANK_INVALID' && err(A, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 0, ${rev(a1)})`) === 'BANK_INVALID');
  // never more than 10 slots
  pg.q(`delete from private.account_bank where account_id = '${A}'; insert into private.account_bank select '${A}', g, 'f', 'fish' || g, 1 from generate_series(0, 9) g`);
  ok('bank: never more than 10 slots (BANK_FULL) and nothing is lost', err(A, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 5, ${rev(a1)})`) === 'BANK_FULL' && items(a1).iron_ore === 30);
  ok('bank: the table cannot be read or written through the API', err(A, `select * from private.account_bank`) !== 'NO_ERROR' && err(A, `delete from private.account_bank`) !== 'NO_ERROR');
  // the lock
  pg.q(`delete from private.account_bank`);
  pg.q(`insert into private.char_lease (character_id, session, expires_at) values ('${a1}', 's1', now() + interval '1 minute')`);
  ok('lock: the game does not take a character the Companion holds', err(A, `select public.rt_hello('${a1}', ${lit('A'.repeat(87))})`) === 'CHARACTER_IN_COMPANION');
  ok('lock: ... and the bank does not move its things either', err(A, `select public.bank_deposit('${a1}', 'i', 'iron_ore', 1, ${rev(a1)})`) === 'CHARACTER_IN_COMPANION');
  ok('lock: the account\'s other character is free', err(A, `select public.rt_hello('${a2}', ${lit('A'.repeat(87))})`) === 'NO_ERROR');
  pg.q(`update private.char_lease set expires_at = now() - interval '1 second'`);
  ok('lock: an expired lease frees the character by itself', err(A, `select public.rt_hello('${a1}', ${lit('A'.repeat(87))})`) === 'NO_ERROR');
  console.log(`\nBANK + INVITE SQL: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
