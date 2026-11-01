// BETA ONLINE (Roy 31.10): curse words in the chat become asterisks (js/online/profanity.js; the server's
// private.chat_mask in server/supabase/migrations/20261112120000_chat_filter.sql).
//   1. the masker: English, Spanish, Hebrew; same length; evasions (case, repeated letters, leetspeak, separators, spaced
//      letters, Hebrew final letters and niqqud, fullwidth and Cyrillic look-alikes, zero-width characters); and no false
//      alarms (class, assassin, Scunthorpe, shitake, computadora, cono, כוס קפה, כוסית יין, common Hebrew words...)
//   2. the server (a plain local Postgres, tests/sql/pg.mjs): the same list as the pages; private.chat_mask gives the
//      pages' answer on every line of the corpus; chat_send and whisper answer and keep (private.chat_recent) the masked
//      line, the names masked; whisper's trade tag (and a bad tag refused); tr_publish masks a translation; the list's
//      add / remove (service role only)
//   PG_USER=pgchat PG_PORT=9793 node tests/chat_filter.mjs
// Prints one line per check and "CHAT FILTER: n passed, m failed"; exits 1 on any failure.
import { maskText, hasCurse, WORDS, normText } from '../js/online/profanity.js';
import { startPg, pgAvailable } from './sql/pg.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };

// [input, expected]
const MASKED = [
  ['fuck you', '**** you'], ['FUUUCK', '******'], ['What the fuck?!', 'What the ****?!'], ['motherfucker', '************'],
  ['fuckinghell', '***********'], ['shiiiit', '*******'], ['sh1t happens', '**** happens'], ['a$$hole', '*******'], ['b!tch', '*****'],
  ['@ss', '***'], ['f.u.c.k off', '******* off'], ['f u c k', '*******'], ['f*ck', '****'], ['sh-it', '*****'], ['kiss my a.s.s', 'kiss my *****'],
  ['ＦＵＣＫ', '****'], ['fuсk', '****'], ['fu​ck', '*****'], ['Bitches', '*******'], ['you dumbass', 'you *******'],
  ['puta madre', '**** madre'], ['hijo de puta', 'hijo de ****'], ['coño', '****'], ['Mierda!', '******!'], ['cabrón', '******'], ['GILIPOLLAS', '**********'],
  ['זונה', '****'], ['וזונה!', '*****!'], ['בן זונה', 'בן ****'], ['זוֹנָה', '******'], ['כוס אמא שלך', '******* שלך'], ['כוס אמק', '*******'],
  ['כוסאמק', '******'], ['יא חרא', 'יא ***'], ['שרמוטה', '******'], ['מניאק', '*****'], ['יא מזדיין', 'יא ******'], ['כוס אמך', '*******'], ['כוסית', '*****'], ['יא כוסיות', 'יא ******'],
  ['hola cabrones y putas', 'hola ******** y *****'], ['fuck fuck', '**** ****'],
];
const CLEAN = ['class', 'assassin', 'Scunthorpe', 'shitake', 'computadora', 'cono de helado', 'grass', 'pass', 'Dickens', 'cocktail', 'the 455 cats',
  'hello world', 'as s', 'hi!you', 'Hit the bass', 'classic assessment', 'Essex', 'cockpit', 'peacock', 'therapist', 'title', 'analysis', 'butter',
  'pushit', 'matchbox', 'shift', 'fuchsia', 'puttana', 'disputa', 'reputation', 'computer', 'mierdo', 'hijo', 'cabra', 'joda',
  'כוס קפה', 'שלום', 'שָׁלוֹם', 'אחרא', 'חרב', 'זונח', 'מזון', 'זוגות', 'כושר', 'פארק', 'ביצה', 'מניה', 'ערב טוב', 'אמא שלי',
  'Ἀχιλλεύς', 'Medusa 3', 'gg wp', '/w Bias hi', 'Kampe', 'Scylla & Charybdis'];

// ======================================================== 1. the masker
for (const [s, want] of MASKED) ok(`mask: ${JSON.stringify(s)} -> ${JSON.stringify(want)}`, maskText(s) === want, maskText(s));
ok('mask: always the same length (code points)', MASKED.every(([s]) => [...maskText(s)].length === [...s].length));
for (const s of CLEAN) ok(`clean: ${JSON.stringify(s)} stays`, maskText(s) === s && !hasCurse(s), maskText(s));
ok('mask: empty / null / non-strings are safe', maskText('') === '' && maskText(null) === '' && maskText(undefined) === '' && maskText(42) === '42');
ok('mask: masking a masked line changes nothing', MASKED.every(([s]) => maskText(maskText(s)) === maskText(s)));
ok('mask: every listed word is masked by itself (normalized forms)', WORDS.every(([w]) => /^\*+$/.test(maskText(w).replace(/ /g, '*'))), WORDS.filter(([w]) => !/^\*+$/.test(maskText(w).replace(/ /g, '*'))));
const long = 'a '.repeat(99) + 'fuck';
ok('mask: a long line of single letters is quick and right', (() => { const t0 = performance.now(); const r = maskText(long); return r.endsWith('****') && performance.now() - t0 < 50; })());

// ======================================================== 2. the server
const CORPUS = [...MASKED.map((x) => x[0]), ...CLEAN, 'a s s', 'class.ass', 'f.u.c.k.you', 'ﬁne', 'ǅemal', 'ÑOÑO coño', 'וזונות', 'השרמוטים', 'ש ר מ ו ט', 'f!ck', 'a!b!c', '!!!', 'x', '', ' ', '  fuck  '];
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); }
else {
  const pg = await startPg({ db: 'chat_filter_test' });
  // realtime.send records what it would publish (the stub's is a no-op)
  pg.q(`create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages (topic, payload, event, private) values (topic, payload, event, private) $$`);
  const listSql = pg.q(`select word || ':' || kind from private.chat_words order by word`);
  const listJs = WORDS.map(([w, k]) => normText(w) + ':' + k).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  ok('sql: the server keeps the pages\' word list', JSON.stringify([...listSql].sort()) === JSON.stringify([...listJs].sort()), { onlySql: listSql.filter((x) => !listJs.includes(x)), onlyJs: listJs.filter((x) => !listSql.includes(x)) });
  const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const rows = pg.q(CORPUS.map((s) => `select '[' || coalesce(private.chat_mask(${lit(s)}), '<null>') || ']';`).join('\n'));
  const diff = CORPUS.map((s, i) => [s, maskText(s), (rows[i] ?? '').slice(1, -1)]).filter(([, js, sq]) => js !== sq);
  ok(`sql: private.chat_mask agrees with the pages on all ${CORPUS.length} lines`, diff.length === 0, diff.slice(0, 5));
  const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
  const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
  const ua = user('chata'), ub = user('chatb');
  const A = pg.one(`select (public.create_character('Alkmene', '${LOOK}'::jsonb)).id`, ua);
  const B = pg.one(`select (public.create_character('Bias', '${LOOK}'::jsonb)).id`, ub);
  pg.q(`select public.rt_hello('${A}', '${'k'.repeat(87)}')`, ua); pg.q(`select public.rt_hello('${B}', '${'k'.repeat(87)}')`, ub);
  pg.q(`select public.set_translate_lang('he')`, ub); // (a reader who wants translations: the line is kept for the translator)
  const sent = JSON.parse(pg.one(`select public.chat_send('global', 'well fuck this sh1t')::text`, ua));
  ok('sql: chat_send answers the masked line (the same length)', sent.text === 'well **** this ****' && sent.n === 'Alkmene' && sent.tr === true, sent);
  ok('sql: what it publishes is masked', JSON.parse(pg.one(`select payload::text from realtime.messages where event = 'msg' order by id desc limit 1`)).text === 'well **** this ****');
  ok('sql: private.chat_recent keeps only the masked line', pg.one(`select text from private.chat_recent where id = '${sent.id}'`) === 'well **** this ****' && pg.one(`select count(*) from private.chat_recent where text ~* 'fuck|sh1t'`) === '0');
  const w = JSON.parse(pg.one(`select public.whisper('Bias', 'כוס אמא שלך')::text`, ua));
  ok('sql: whisper answers, publishes and keeps the masked line', w.text === '******* שלך' && !('tag' in w) && JSON.parse(pg.one(`select payload::text from realtime.messages where event = 'whisper' order by id desc limit 1`)).text === '******* שלך', w);
  const TID = '5b0a6c3e-1f2d-4e5f-8a9b-0c1d2e3f4a5b';
  const wt = JSON.parse(pg.one(`select public.whisper('Alkmene', 'una puta oferta', 'trade:${TID}')::text`, ub));
  ok('sql: whisper with the trade tag: tagged, masked, on the other\'s own channel', wt.tag === 'trade:' + TID && wt.text === 'una **** oferta' && pg.one(`select topic from realtime.messages where event = 'whisper' order by id desc limit 1`) === 'player:' + A, wt);
  ok('sql: a bad tag is refused', pg.err(`select public.whisper('Alkmene', 'hi', 'party:x')`, ub) === 'TAG_INVALID');
  ok('sql: the old two-argument call still works (the tag is optional)', pg.err(`select public.whisper(p_to_name => 'Alkmene', p_text => 'hi')`, ub) === 'NO_ERROR');
  pg.q(`select public.tr_publish('${sent.id}', 'en', '{"he": "fuck זה", "es": "joder esto"}'::jsonb);`);
  const tr = JSON.parse(pg.one(`select payload::text from realtime.messages where event = 'tr' order by id desc limit 1`));
  ok('sql: tr_publish masks each translation', tr.tr.he === '**** זה' && tr.tr.es === '***** esto', tr);
  ok('sql: a player cannot add words', pg.err(`select public.chat_word_add('gorgonzola')`, ua) !== 'NO_ERROR');
  pg.q(`select public.chat_word_add('Gorgonzola');`);
  ok('sql: Roy adds a word in the SQL Editor: it is masked from then on', pg.one(`select private.chat_mask('I love gorgonzola')`) === 'I love **********');
  pg.q(`select public.chat_word_remove('gorgonzola');`);
  ok('sql: ... and removes it', pg.one(`select private.chat_mask('I love gorgonzola')`) === 'I love gorgonzola');
  ok('sql: a too-long line is still refused (CHAT_LENGTH)', pg.err(`select public.chat_send('global', '${'x'.repeat(201)}')`, ua) === 'CHAT_LENGTH');
}

console.log(`CHAT FILTER: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
