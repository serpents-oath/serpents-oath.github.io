// ANTICHEAT email: the edge function server/supabase/functions/ac-notify/index.ts, without Deno and without the network.
//   node --experimental-strip-types tests/ac_notify_edge.test.mjs [path/to/index.ts]
// Checks: the shared secret is required; the pg_net body and the Database Webhook body both work; the Resend call carries
// the key, the sender, the recipients (database + AC_MAIL_TO, deduplicated) and the offence in Hebrew and English.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
process.env.AC_NOTIFY_SECRET = 's3cret';
process.env.RESEND_API_KEY = 're_test';
process.env.AC_MAIL_FROM = "Serpent's Oath <anticheat@example.org>";
const file = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../server/supabase/functions/ac-notify/index.ts');
const { handle, buildEmail, recipients, sameSecret } = await import(pathToFileURL(path.resolve(file)).href);

let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS ', m); } else { fail++; console.log('FAIL ', m, x === undefined ? '' : JSON.stringify(x)); } };
const calls = [];
const fake = async (url, o = {}) => { calls.push({ url, headers: o.headers, body: JSON.parse(o.body) }); return new Response(JSON.stringify({ id: 'em_1' }), { status: 200 }); };
const req = (body, secret = 's3cret', method = 'POST') => new Request('https://f/ac-notify', { method, headers: { 'content-type': 'application/json', ...(secret ? { 'x-ac-secret': secret } : {}) }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const notice = { id: 15, kind: 'ban', name: 'Sinon', offence: 'item_unknown', severity: 'medium', source: 'save', until: 'infinity', account_id: 'a-1', character_id: 'c-1', broadcast: true, gms_alerted: 2, detail: { ids: ['sword_of_god'] } };

ok('no secret -> 401, nothing sent', (await handle(req({ type: 'ac_notice', notice, to: ['x@y.z'] }, null), { fetchImpl: fake })).status === 401 && calls.length === 0);
ok('a wrong secret -> 401', (await handle(req({ type: 'ac_notice', notice, to: ['x@y.z'] }, 's3cres'), { fetchImpl: fake })).status === 401 && calls.length === 0);
ok('GET -> 405', (await handle(req(null, 's3cret', 'GET'), { fetchImpl: fake })).status === 405);
ok('no notice -> 400', (await handle(req({ type: 'ac_notice' }), { fetchImpl: fake })).status === 400);

process.env.AC_MAIL_TO = 'roy@example.org, SERPENTS-OATH@proton.me';
let r = await (await handle(req({ type: 'ac_notice', notice, to: ['serpents-oath@proton.me'] }), { fetchImpl: fake })).json();
ok('pg_net body -> sent through Resend', r.sent === true && r.id === 'em_1' && calls.length === 1, r);
const c = calls[0];
ok('Resend: POST api.resend.com/emails with the key', c.url === 'https://api.resend.com/emails' && c.headers.authorization === 'Bearer re_test');
ok('Resend: from AC_MAIL_FROM; to = the database\'s + AC_MAIL_TO, deduplicated', c.body.from === process.env.AC_MAIL_FROM && JSON.stringify(c.body.to) === '["serpents-oath@proton.me","roy@example.org"]', c.body.to);
ok('the subject names the player and the offence', /Sinon banned/.test(c.body.subject) && /does not exist/.test(c.body.subject), c.body.subject);
ok('the text: Hebrew and English, banned until further notice, how to lift', c.body.text.includes('השחקן "Sinon" ביצע עבירה "חפץ שלא קיים במשחק" לפי החשדות, והורחק עד להודעה חדשה')
  && c.body.text.includes('is banned until further notice') && c.body.text.includes('/unban Sinon') && c.body.html.includes('dir="rtl"'));
delete process.env.AC_MAIL_TO;

calls.length = 0;
r = await (await handle(req({ type: 'INSERT', table: 'ac_notices', schema: 'private', record: { ...notice, kind: 'alert', offence: 'witness_speed', email: true, emails: ['gm@example.org'] } }), { fetchImpl: fake })).json();
ok('a Database Webhook body (record) works; an alert says no ban', r.sent && calls[0].body.to[0] === 'gm@example.org' && /alert/i.test(calls[0].body.subject) && calls[0].body.text.includes('No ban'), calls[0]?.body);
calls.length = 0;
r = await (await handle(req({ type: 'INSERT', record: { ...notice, email: false, emails: [] } }), { fetchImpl: fake })).json();
ok('a webhook row not meant for mail -> nothing sent', r.sent === false && calls.length === 0);
r = await (await handle(req({ type: 'ac_notice', notice, to: [] }), { fetchImpl: fake })).json();
ok('no recipients -> nothing sent', r.sent === false && r.reason === 'no_recipients' && calls.length === 0);
const bad = async () => new Response('{"message":"domain not verified"}', { status: 403 });
ok('Resend refuses -> 502', (await handle(req({ type: 'ac_notice', notice, to: ['a@b.co'] }), { fetchImpl: bad })).status === 502);

ok('recipients(): bad ones dropped, at most 20', JSON.stringify(recipients(['a@b.co', 'nope', ' A@B.CO '], 'c@d.io')) === '["a@b.co","c@d.io"]' && recipients(Array.from({ length: 30 }, (_, i) => `u${i}@x.io`)).length === 20);
ok('sameSecret(): equal / different / empty', sameSecret('abc', 'abc') && !sameSecret('abc', 'abd') && !sameSecret('abc', 'abcd') && !sameSecret('', ''));
ok('buildEmail(): a timed ban says until when; an unknown kind reads "abnormal activity"', buildEmail({ ...notice, offence: 'zzz', until: '2026-11-01T10:00:00Z' }, ['a@b.co'], 'f').text.includes('until 2026-11-01T10:00:00Z')
  && buildEmail({ ...notice, offence: 'zzz' }, ['a@b.co'], 'f').subject.includes('abnormal activity'));

console.log(`AC NOTIFY: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
