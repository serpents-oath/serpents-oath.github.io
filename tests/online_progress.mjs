// BETA ONLINE Phase E: levels, EXP and time played reach the server (rpc/report_progress), online only.
//   1. the server's rules (a local Supabase stand-in, server/supabase/test/stack.mjs): levels never go down, 1..300, EXP fits
//      the level (the game's own curve, every row checked against js/pacing.js), another player's character, the rate bound
//      (a jump refused, a bucket's worth taken, refill with the server's clock, no saving up offline time), level_reached_at
//      set by the server, time played clamped, nothing changed by a refusal, the GM's bypass and admin_set_level
//   2. in the real game (online, entered from the sanctuary): a level-up reaches the row and leaderboard_top at once, the stat
//      points follow without a reload, EXP and time played follow with the saves; refusals are logged and the game plays on
//   node tests/online_progress.mjs     (ports: OB_PORT_BASE 54480 for the stack, PORT 54490 for the game)
// Prints one line per check and "ONLINE PROGRESS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.OB_PORT_BASE ||= '54480';
process.env.OB_TAG ||= 'st' + process.env.OB_PORT_BASE;
const { startStack } = await import('../server/supabase/test/stack.mjs');
const { createClient } = await import('../js/online/client.js');
const { expFor, killExp } = await import('../js/pacing.js');
const B = await import('../js/online/balance.js');

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRATCH = process.env.SCRATCH || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const SHOTS = path.join(SCRATCH, 'progress-shots');
const PREVIEW = process.env.PREVIEW || '/mnt/project-files/serpents-oath/online/preview';
const PORT = +(process.env.PORT || 54490), GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const VAL = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const errCode = async (p) => { try { await p; return 'NO_ERROR'; } catch (e) { return e.code || String(e.message); } };
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

await mkdir(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = await new Promise((r) => {
  const sv = http.createServer(async (req, res) => {
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  sv.listen(PORT, () => r(sv));
});
const s = await startStack({ log: (m) => console.log('[stack]', m) });
let browser = null;

const client = (store = memStore()) => Object.assign(createClient({ url: s.url, key: s.keys.publishable, emailDomain: DOMAIN, storage: store }), { store });
const q = (sql) => s.psql(sql, { user: 'supabase_admin' });
// an unlocked ADMIN playing this character (20261113120000_character_roles.sql): role 'admin', played now, the code typed;
// and back (role 'normal', which ends the unlock)
const adminOn = (uid, cid) => q(`update public.characters set role = 'admin' where id = '${cid}'; insert into private.rt_active (account_id, character_id, at) values ('${uid}', '${cid}', now()) on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at; update public.profiles set is_admin = true where id = '${uid}'`);
const adminOff = (uid, cid) => q(`update public.characters set role = 'normal' where id = '${cid}'; update public.profiles set is_admin = false where id = '${uid}'`);
const rowOf = (id) => JSON.parse(q(`select row_to_json(x) from (select level, exp, play_seconds, level_reached_at, rev, extract(epoch from level_reached_at) as lra from public.characters where id = '${id}') x`));
const report = (c, id, level, exp, secs = 0) => c.rpc('report_progress', { p_id: id, p_level: level, p_exp: exp, p_play_seconds: secs });
const bucket = (id, credit, agoSec) => q(`update private.character_progress set credit = ${credit}, at = now() - interval '${agoSec} seconds' where character_id = '${id}'`);
const cum = (L) => { let t = 0; for (let i = 1; i < L; i++) t += expFor(i); return t; };
// CAP 4.5 -> 5 (Roy 2.11, quest EXP in proportion: 20261120140000_quest_exp_low_boost.sql; the x1.5 up to level 10 needs no more)
const rate = (L) => 5 * killExp(Math.min(300, L + 20));
const cap = (L) => 5.25 * expFor(Math.min(299, L + 20)); // (was 4.5 x: 20261031140000_online_quest_exp_x15.sql; 5 x: 20261120140000; 5.25 x: 20261121120000_online_quest_levels.sql)
const price = (x) => Math.max(5, Math.round((20 + 25 * x + 0.45 * x * x) / 5) * 5); // js/drops.js drachmaPrice (weapons, Normal)
const dRate = (L) => 1.5 * 4.2 * (2 + 1.2 * Math.min(300, L + 20)); // x1.5: 20261031120000_online_coin_x15.sql (Roy 27.10)
const dCap = (L) => 1.5 * 5 * price(Math.min(300, L + 20));
const near = (a, b) => Math.abs(a - b) < 1e-6;

let A, Bp;
try {
  // ============================================================== 1. the server's rules
  A = client(); await A.register('prog_alice', 'alice-pass-1');
  Bp = client(); await Bp.register('prog_bob', 'bobby-pass-1');
  const cA = await A.rpc('create_character', { p_name: 'Arete', p_appearance: VAL });
  const cB = await Bp.rpc('create_character', { p_name: 'Brasidas', p_appearance: { ...VAL, body: 'm', hair: 'm_crop', outfit: 'm_white_chiton' } });

  // the curve: the server's copy is the game's, row by row
  {
    const rows = q(`select string_agg(level || ':' || need || ':' || cum, ',' order by level) from private.exp_curve`).split(',');
    const bad = [];
    let c = 0;
    for (let L = 1; L <= 300; L++) {
      const need = L >= 300 ? 0 : expFor(L), want = `${L}:${need}:${c}`;
      if (rows[L - 1] !== want) bad.push(`${rows[L - 1]} vs ${want}`);
      c += need;
    }
    ok('the server\'s EXP curve is js/pacing.js expFor, all 300 levels (need and running total)', rows.length === 300 && !bad.length, bad.slice(0, 3).join('; '));
    ok('the rate and the cap are the ones explained (5 x killExp(L+20) a second, 5 x need(L+20))',
      [1, 10, 11, 50, 150, 280, 300].every((L) => +q(`select private.progress_rate(${L})`) === rate(L) && +q(`select private.progress_cap(${L})`) === cap(L)));
    // the fastest any client can go from 1 to 300 (always at the rate, never refused), against the honest pace
    const fastest = +q(`select sum(need::numeric / private.progress_rate(level)) from private.exp_curve where level < 300`) / 3600;
    let honest = 0; for (let L = 1; L < 300; L++) honest += expFor(L) / (killExp(L) * 0.7 / 6); honest /= 3600; // an on-level kill every 6 s
    ok('the bound: 1 -> 300 takes a forged client 10+ hours of real time, honest play many times that', fastest >= 10 && honest / fastest >= 20, `fastest ${fastest.toFixed(1)} h, honest ~${honest.toFixed(0)} h`);
    ok('honest play is never near the rate: an elite kill 20 levels up at night with growth is far under a second of refill',
      [1, 100, 299].every((L) => killExp(L + 20) * 3 * 1.3 * 1.4 * 0.7 < rate(L)));
    ok('a hand-in of a quest 20 levels up (2 x need, x .7) fits the bucket', [1, 100, 279].every((L) => 2 * expFor(L + 20) * 0.7 <= cap(L)));
  }

  // simple refusals
  ok('signed out: NOT_SIGNED_IN', (await errCode(client().rpc('report_progress', { p_id: cA.id, p_level: 2, p_exp: 0 }))) !== 'NO_ERROR');
  ok('level 0: LEVEL_INVALID', (await errCode(report(A, cA.id, 0, 0))) === 'LEVEL_INVALID');
  ok('level 301: LEVEL_INVALID', (await errCode(report(A, cA.id, 301, 0))) === 'LEVEL_INVALID');
  ok('negative EXP: EXP_INVALID', (await errCode(report(A, cA.id, 1, -1))) === 'EXP_INVALID');
  ok('EXP of a whole level (need(1) = 61): EXP_INVALID', (await errCode(report(A, cA.id, 1, expFor(1)))) === 'EXP_INVALID');
  ok('EXP at level 300: EXP_INVALID', (await errCode(report(A, cA.id, 300, 5))) === 'EXP_INVALID');
  ok('another player\'s character: NOT_FOUND', (await errCode(report(Bp, cA.id, 2, 0))) === 'NOT_FOUND');
  ok('no such character: NOT_FOUND', (await errCode(report(A, '00000000-0000-4000-8000-000000000000', 2, 0))) === 'NOT_FOUND');
  ok('a refusal changes nothing (level 1, no bucket yet)', rowOf(cA.id).level === 1 && q(`select count(*) from private.character_progress`) === '0');

  // the bound: a new character's bucket is full (CAP(1) = 5 x need(21) = 64970 since 20261120140000; 4.5 x = 58473; 3 x = 38982): level 16 fits, level 20 does not
  {
    ok('a jump from 1 to 20 (69,865 EXP at once): PROGRESS_TOO_FAST', (await errCode(report(A, cA.id, 20, 0))) === 'PROGRESS_TOO_FAST' && rowOf(cA.id).level === 1, `cap ${cap(1)}, needed ${cum(20)}`);
    // (ANTICHEAT, 20261110140000_anticheat.sql: a gain over 10 x the bucket is answered {refused} without an error, so it can be logged)
    { const r = await report(A, cA.id, 300, 0).catch((e) => ({ err: e.code }));
      ok('a jump to 300: refused (PROGRESS_TOO_FAST), the level kept', r?.refused === 'PROGRESS_TOO_FAST' && r.level === 1 && rowOf(cA.id).level === 1, JSON.stringify(r)); }
    const before = rowOf(cA.id);
    await sleep(1100);
    const r = await report(A, cA.id, 16, 100, 30);
    const after = rowOf(cA.id);
    ok('a bucket\'s worth (1 -> 16 + 100 EXP): accepted and recorded', r.level === 16 && r.exp === 100 && after.level === 16 && after.exp === 100 && r.up === 15 && r.total === cum(16) + 100, JSON.stringify({ ...r, level_reached_at: undefined }));
    ok('level_reached_at is set by the server when the level rises', after.lra > before.lra && Math.abs(after.lra - Date.now() / 1000) < 120, `${before.level_reached_at} -> ${after.level_reached_at}`);
    ok('time played is counted (30 s, within the time since the character was made)', after.play_seconds === 30);
    ok('a report never touches the world or its rev (the world saves go on)', after.rev === before.rev);
    // the same level again, more EXP: level_reached_at stays
    await report(A, cA.id, 16, 500);
    ok('more EXP in the same level: level_reached_at stays', rowOf(cA.id).lra === after.lra && rowOf(cA.id).exp === 500);
    ok('a lower level: LEVEL_DOWN (and nothing changes)', (await errCode(report(A, cA.id, 15, 0))) === 'LEVEL_DOWN' && rowOf(cA.id).level === 16);
    // EXP lost on a death (same level, less EXP) is fine
    ok('less EXP in the same level (a death costs EXP): accepted', (await report(A, cA.id, 16, 200)).exp === 200);
    // empty bucket: 16 -> 20 (34,875 EXP) needs ~31 s of refill at RATE(16) = 1130 EXP/s
    bucket(cA.id, 0, 0);
    ok('an empty bucket: 16 -> 20 at once is PROGRESS_TOO_FAST', (await errCode(report(A, cA.id, 20, 0))) === 'PROGRESS_TOO_FAST' && rowOf(cA.id).level === 16, `needs ${cum(20) - cum(16) - 200}, refill ${rate(16)}/s`);
    bucket(cA.id, 0, 40);
    ok('40 s later (server clock) it fits: accepted', (await report(A, cA.id, 20, 0)).level === 20 && rowOf(cA.id).level === 20);
    // time away saves nothing beyond the cap: a week offline, then a jump bigger than CAP(20)
    bucket(cA.id, 0, 7 * 86400);
    const far = cum(20) + cap(20) + 1; let L = 20; while (cum(L + 1) <= far) L++;
    ok('a week offline only fills the bucket to its cap (a jump over CAP(20) is refused)', (await errCode(report(A, cA.id, L + 1, 0))) === 'PROGRESS_TOO_FAST', `cap ${cap(20)}, to level ${L + 1}`);
    ok('... and the refused report did not use up the bucket (a cap-sized gain still fits)', (await report(A, cA.id, L - 1, 0)).level === L - 1);
    // time played: never more than the server's clock allows since the last report (+ 60 s)
    bucket(cA.id, cap(L), 10);
    const ps0 = rowOf(cA.id).play_seconds;
    await report(A, cA.id, L - 1, 0, 100000);
    const ps1 = rowOf(cA.id).play_seconds;
    ok('time played is clamped to the server\'s time since the last report + 60 s', ps1 - ps0 >= 70 && ps1 - ps0 <= 100, `+${ps1 - ps0}`);
    ok('negative time played counts as nothing', (await report(A, cA.id, L - 1, 0, -500)) && rowOf(cA.id).play_seconds === ps1);
  }

  // the Hall of Fame reads it
  {
    const top = await A.rpc('leaderboard_top', { p_limit: 10 });
    ok('leaderboard_top shows the recorded level', top[0]?.name === 'Arete' && top[0].level === rowOf(cA.id).level, JSON.stringify(top.map((x) => [x.name, x.level])));
  }

  // GM: report_progress's bypass (an unlocked ADMIN character played now: set here directly) and admin_set_level
  {
    ok('a player: admin_set_level is NOT_ADMIN', (await errCode(A.rpc('admin_set_level', { p_id: cB.id, p_level: 50 }))) === 'NOT_ADMIN' && rowOf(cB.id).level === 1);
    adminOn(Bp.user.id, cB.id);
    ok('a GM: a jump to 250 on their own character is not held to the rate', (await report(Bp, cB.id, 250, 7)).level === 250 && rowOf(cB.id).level === 250);
    ok('a GM: a lower level on their own character is allowed', (await report(Bp, cB.id, 200, 0)).level === 200 && rowOf(cB.id).level === 200);
    ok('a GM: the curve still holds (EXP_INVALID)', (await errCode(report(Bp, cB.id, 200, expFor(200)))) === 'EXP_INVALID');
    const was = rowOf(cA.id);
    await sleep(1100);
    const r = await Bp.rpc('admin_set_level', { p_id: cA.id, p_level: 120, p_exp: 1000 });
    const now = rowOf(cA.id);
    ok('admin_set_level sets any character\'s level and EXP', r.level === 120 && r.exp === 1000 && now.level === 120 && now.exp === 1000);
    ok('admin_set_level: level_reached_at moves', now.lra > was.lra);
    ok('admin_set_level: down too (120 -> 5)', (await Bp.rpc('admin_set_level', { p_id: cA.id, p_level: 5 })).level === 5 && rowOf(cA.id).level === 5);
    ok('admin_set_level: LEVEL_INVALID, EXP_INVALID, NOT_FOUND', (await errCode(Bp.rpc('admin_set_level', { p_id: cA.id, p_level: 301 }))) === 'LEVEL_INVALID'
      && (await errCode(Bp.rpc('admin_set_level', { p_id: cA.id, p_level: 10, p_exp: expFor(10) }))) === 'EXP_INVALID'
      && (await errCode(Bp.rpc('admin_set_level', { p_id: '00000000-0000-4000-8000-000000000000', p_level: 10 }))) === 'NOT_FOUND');
    const logged = q(`select string_agg(action, ',' order by at) from private.admin_log where user_id = '${Bp.user.id}'`);
    ok('the GM\'s level changes are logged (private.admin_log)', (logged.match(/set_level/g) || []).length === 2 && (logged.match(/report_progress/g) || []).length === 2, logged);
    ok('the player is back to their own rules after admin_set_level (5 -> 4 is LEVEL_DOWN)', (await errCode(report(A, cA.id, 4, 0))) === 'LEVEL_DOWN');
    adminOff(Bp.user.id, cB.id);
    ok('a GM who locks admin again is held to the rules (200 -> 100: LEVEL_DOWN)', (await errCode(report(Bp, cB.id, 100, 0))) === 'LEVEL_DOWN');
  }
  // drachmas: the purse goes with the reports (differences, so the server's own charges stay), through a bucket of its own
  {
    const C = client(); await C.register('prog_cleo', 'cleop-pass-1');
    const cC = await C.rpc('create_character', { p_name: 'Cleobis', p_appearance: VAL });
    const purse = () => +q(`select drachma from public.characters where id = '${cC.id}'`);
    const S1 = crypto.randomUUID(), S2 = crypto.randomUUID();
    const rd = (p, base, session) => C.rpc('report_progress', { p_id: cC.id, p_level: 1, p_exp: 0, p_drachma: p, p_drachma_base: base, p_session: session });
    ok('drachmas: the rate and the cap are the ones explained (4.2 x (2 + 1.2 (L+20)) a second, 5 x drachmaPrice(L+20))',
      [1, 50, 150, 280, 300].every((L) => near(+q(`select private.drachma_rate(${L})`), dRate(L)) && +q(`select private.drachma_cap(${L})`) === dCap(L)), `level 1: ${dRate(1)}/s, cap ${dCap(1)}`);
    ok('drachmas: a frantic honest player (an elite at her level every second, top coins) is under the rate; a quest\'s purse and a sold satchel fit the cap',
      [1, 100, 299].every((L) => (2 + 1.2 * L) * 1.4 * 3 < dRate(L)) && 250 + 100 * 60 / 2 <= dCap(1));
    ok('drachmas: a negative purse, or one without its base or session: DRACHMA_INVALID',
      (await errCode(rd(-1, 0, S1))) === 'DRACHMA_INVALID' && (await errCode(rd(10, null, S1))) === 'DRACHMA_INVALID'
      && (await errCode(rd(10, 0, null))) === 'DRACHMA_INVALID' && (await errCode(rd(10, -5, S1))) === 'DRACHMA_INVALID' && purse() === 0);
    let r = await rd(300, 0, S1);
    ok('drachmas: a gain reaches the purse (0 -> 300)', r.drachma === 300 && r.drachma_held === 0 && purse() === 300, JSON.stringify({ d: r.drachma, h: r.drachma_held }));
    r = await rd(250, 300, S1);
    ok('drachmas: spending is taken (300 -> 250)', r.drachma === 250 && purse() === 250);
    q(`update public.characters set drachma = drachma - 100 where id = '${cC.id}'`); // what guild_create does (the fee)
    r = await rd(300, 250, S1); // the game: +50 since its last answer, and it has not heard of the -100
    ok('drachmas: a charge made on the server stays (150 + the game\'s 50 = 200), and the answer tells the game', r.drachma === 200 && purse() === 200);
    r = await rd(260, 200, S1);
    const again = await rd(260, 200, S1); // the same report again: its answer was lost
    ok('drachmas: a report sent again after its answer was lost counts once', r.drachma === 260 && again.drachma === 260 && purse() === 260);
    r = await rd(270, 200, S1); // still without that answer: only the 10 since counts
    ok('drachmas: the next report from that game counts only what is new (+10)', r.drachma === 270 && purse() === 270);
    q(`update public.characters set drachma = 170 where id = '${cC.id}'`); // charged between two visits
    r = await rd(190, 170, S2); // a new page load: its base is the purse it loaded
    ok('drachmas: a new page load starts from the purse it loaded (170 + 20 = 190)', r.drachma === 190 && purse() === 190);
    q(`update public.characters set drachma = 10 where id = '${cC.id}'`);
    r = await rd(90, 190, S2); // the game spent 100 it no longer had on the server
    ok('drachmas: the purse never goes below 0', r.drachma === 0 && purse() === 0);
    ok('drachmas: a report without them leaves the purse alone', (await C.rpc('report_progress', { p_id: cC.id, p_level: 1, p_exp: 0 })).drachma === 0 && purse() === 0);
    // the bucket: empty, then 5,000 at once; only the time since is taken, the rest is held for later reports
    q(`update public.characters set drachma = 0 where id = '${cC.id}'; update private.character_progress set dcredit = 0, at = now() where character_id = '${cC.id}'`);
    r = await rd(5000, 0, S2);
    const got = r.drachma;
    ok('drachmas: a forged 5,000 at once on an empty bucket: a few seconds\' worth taken, the rest held (not refused)', got < 5000 && r.drachma_held === 5000 - got && got <= dRate(1) * 30 && purse() === got, `taken ${got}, held ${r.drachma_held}`);
    q(`update private.character_progress set dcredit = 0, at = now() - interval '7 days' where character_id = '${cC.id}'`);
    r = await rd(5000, got, S2); // the game kept what was held
    ok('drachmas: a week later the bucket is full but no more (DCAP(1) = ' + dCap(1) + ' taken)', r.drachma === got + Math.min(dCap(1), 5000 - got) && r.drachma_held === 5000 - r.drachma, `${got} -> ${r.drachma}, held ${r.drachma_held}`);
    q(`update private.character_progress set dcredit = 0, at = now() - interval '1 hour' where character_id = '${cC.id}'`);
    r = await rd(5000, r.drachma, S2);
    ok('drachmas: and the held rest arrives with the next reports as it refills', r.drachma === 5000 && r.drachma_held === 0 && purse() === 5000);
    q(`update private.character_progress set dcredit = 0, at = now() where character_id = '${cC.id}'`);
    r = await rd(1000, 5000, S2);
    ok('drachmas: spending is never held back (an empty bucket, 5,000 -> 1,000)', r.drachma === 1000 && r.drachma_held === 0);
    // GM
    ok('drachmas: a player cannot use admin_set_drachma (NOT_ADMIN)', (await errCode(C.rpc('admin_set_drachma', { p_id: cA.id, p_drachma: 99999 }))) === 'NOT_ADMIN');
    adminOn(C.user.id, cC.id);
    r = await rd(1000 + 200000, 1000, S2);
    ok('drachmas: a GM is not held to the bucket (+200,000 at once)', r.drachma === 201000 && r.drachma_held === 0);
    r = await C.rpc('admin_set_drachma', { p_id: cA.id, p_drachma: 777 });
    ok('admin_set_drachma sets any character\'s purse', r.drachma === 777 && +q(`select drachma from public.characters where id = '${cA.id}'`) === 777);
    ok('admin_set_drachma: DRACHMA_INVALID, NOT_FOUND', (await errCode(C.rpc('admin_set_drachma', { p_id: cA.id, p_drachma: -1 }))) === 'DRACHMA_INVALID'
      && (await errCode(C.rpc('admin_set_drachma', { p_id: '00000000-0000-4000-8000-000000000000', p_drachma: 5 }))) === 'NOT_FOUND');
    const logged = q(`select string_agg(action, ',' order by id) from private.admin_log where user_id = '${C.user.id}'`);
    ok('drachmas: the GM\'s changes are logged', logged === 'report_progress,set_drachma', logged);
    adminOff(C.user.id, cC.id);
    ok('drachmas: the owner\'s next report (no drachmas in it) keeps the GM\'s 777', (await report(A, cA.id, 5, 0)).drachma === 777);
  }
  ok('the tables are not reachable through the API', (await errCode(A.select('character_progress?select=*'))) !== 'NO_ERROR' && (await errCode(A.rpc('progress_rate', { p_level: 1 }))) !== 'NO_ERROR');

  // ============================================================== 2. in the real game (online, the sanctuary's Enter world)
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
  const frames = (page, n = 2) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  {
    const D = client(); await D.register('prog_dora', 'dorad-pass-1');
    const cD = await D.rpc('create_character', { p_name: 'Danae', p_appearance: VAL });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
    await ctx.addInitScript((v) => { try { localStorage.setItem('so-online-session', v); } catch { /* */ } }, D.store.getItem('so-online-session'));
    const page = await ctx.newPage(); const errors = [], warns = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    page.on('console', (m) => { if (m.type() === 'warning' && /online progress/.test(m.text())) warns.push(m.text()); });
    await page.goto(`${GAME}?mode=online&lang=en&still=1&nohow=1`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 240000 });
    await page.click('#title .splace[data-slot="0"]'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.online, null, { timeout: 300000 });
    for (let i = 0; i < 300 && await page.evaluate(() => { const g = __g; if (g.cutscene || g.ui?._adv) { g.ui?._adv?.(); return true; } return false; }); i++) await sleep(100);
    const e0 = await page.evaluate(() => ({ level: __g.hero.level, exp: __g.hero.exp, installed: !!__g.onlineProgress, stats: __g.onlineStats.view() }));
    ok('in the world: progress reporting is installed, the hero starts at the row\'s level 1', e0.installed && e0.level === 1 && e0.stats.level === 1 && e0.stats.total === 0, JSON.stringify(e0));

    // a real level-up: EXP through the game's own giveExp (x .7): 600 -> 420 EXP = level 3 and 178 into it
    const before = rowOf(cD.id);
    await page.evaluate(() => __g.giveExp(600));
    const h = await page.evaluate(() => ({ level: __g.hero.level, exp: __g.hero.exp }));
    let row = null;
    for (let i = 0; i < 120; i++) { row = rowOf(cD.id); if (row.level === h.level) break; await sleep(500); }
    ok('a level-up in play reaches the row at once (level, EXP)', h.level === 3 && row.level === 3 && row.exp === h.exp, `hero ${JSON.stringify(h)} row ${row.level}/${row.exp}`);
    ok('level_reached_at moved with it (the server\'s clock)', row.lra > before.lra);
    const top = await D.rpc('leaderboard_top', { p_limit: 10 });
    const mine = top.find((x) => x.name === 'Danae');
    ok('leaderboard_top shows her at level 3', mine?.level === 3, JSON.stringify(top.map((x) => [x.name, x.level])));
    await page.waitForFunction(() => __g.onlineStats.view().level === 3, null, { timeout: 60000 }).catch(() => {});
    const v = await page.evaluate(() => __g.onlineStats.view());
    ok('the stat points follow at once, no reload (level 3: ' + B.pointsTotal(3) + ' to spend)', v.level === 3 && v.unspent === B.pointsTotal(3), JSON.stringify(v));
    // a jobless character's new points are placed for her at once, in the normal split (Roy 28.10, js/online/jobs.js autoAlloc:
    // rpc auto_allocate_stats, balance.js normalSplitAdd its twin); the window opens on them all the same
    const want = B.normalSplitAdd(3, {});
    let al = null; for (let k = 0; k < 60; k++) { al = JSON.parse(q(`select alloc from public.characters where id = '${cD.id}'`)); if (B.spent(al) === B.pointsTotal(3)) break; await sleep(500); }
    ok('the new points are placed at once (jobless: the normal split, on the server)', B.spent(al) === B.pointsTotal(3) && ['str', 'dex', 'vit'].every((k) => al[k] === want[k]), `${JSON.stringify(al)} want ${JSON.stringify(want)}`);
    await page.keyboard.press('KeyO'); await frames(page, 3);
    await frames(page, 2);
    await page.screenshot({ path: path.join(SHOTS, 'progress-levelup-stats.png'), timeout: 240000 });
    await page.keyboard.press('KeyO'); await frames(page, 3);

    // EXP from kills (no level-up) follows with the saves; Back to title flushes
    await page.evaluate(() => __g.giveExp(100)); // 70 EXP, still level 3
    const h2 = await page.evaluate(() => ({ level: __g.hero.level, exp: __g.hero.exp }));
    await page.evaluate(() => __g.onlineProgress.report()); // (what autosave calls: at most one every 10 s)
    row = rowOf(cD.id);
    ok('EXP without a level-up follows with the next save', h2.level === 3 && row.exp === h2.exp, `hero ${h2.exp} row ${row.exp}`);
    await page.evaluate(() => { __g.playTime += 20; return __g.onlineProgress.flush(); });
    const ps = rowOf(cD.id).play_seconds;
    ok('time played reaches the row', ps >= 20, `${ps} s`);

    // drachmas in play: gains reach the row; a fee taken on the server (the real guild_create) reaches her purse
    const dPurse = () => +q(`select drachma from public.characters where id = '${cD.id}'`);
    const heroPurse = () => page.evaluate(() => __g.hero.count('drachma'));
    await page.evaluate(() => { __g.hero.addItem('drachma', 620); return __g.onlineProgress.flush(); });
    ok('drachmas gained in play reach the row (0 -> 620)', dPurse() === 620 && (await heroPurse()) === 620, `row ${dPurse()}`);
    const gc = await D.rpc('guild_create', { p_char: cD.id, p_name: 'Myrmidons' });
    await page.evaluate(() => { __g.hero.addItem('drachma', 30); return __g.onlineProgress.sync(); }); // (30 more found meanwhile)
    ok('the guild fee taken on the server reaches her purse (620 - 500 + 30 = 150), counted once', gc?.fee === 500 && dPurse() === 150 && (await heroPurse()) === 150, `row ${dPurse()} hero ${await heroPurse()}`);
    await page.evaluate(() => { __g.hero.takeItem('drachma', 40); return __g.onlineProgress.flush(); });
    ok('spending in play reaches the row (150 -> 110)', dPurse() === 110 && (await heroPurse()) === 110);

    // refusals: the game plays on and says so in the console only
    q(`update public.characters set level = 40, exp = 0 where id = '${cD.id}'`); // (as if another window had gone further)
    await page.evaluate(() => __g.giveExp(10));
    await page.evaluate(() => __g.onlineProgress.flush());
    const r1 = await page.evaluate(() => ({ refused: __g.onlineProgress.refused, state: __g.state, level: __g.hero.level }));
    await frames(page, 5);
    ok('a refused report (LEVEL_DOWN) is logged, the game plays on', r1.refused === 'LEVEL_DOWN' && r1.state === 'play' && warns.some((w) => /LEVEL_DOWN/.test(w)) && rowOf(cD.id).level === 40, JSON.stringify(r1));
    q(`update public.characters set level = 3, exp = 0 where id = '${cD.id}'; update private.character_progress set credit = 0, at = now() where character_id = '${cD.id}'`);
    await page.evaluate(() => __g.giveExp(400000)); // a forged jump: dozens of levels at once
    const h3 = await page.evaluate(async () => { await __g.onlineProgress.flush(); return { refused: __g.onlineProgress.refused, level: __g.hero.level, state: __g.state }; });
    await frames(page, 5);
    const alive = await page.evaluate(() => __g.state === 'play' && !!__g.player?.rig);
    ok('a forged jump is PROGRESS_TOO_FAST: logged, the row keeps its level, the game plays on', h3.refused === 'PROGRESS_TOO_FAST' && h3.level > 20 && rowOf(cD.id).level === 3 && alive, JSON.stringify(h3));
    ok('the stat points stay with the server\'s level after a refusal', (await page.evaluate(() => __g.onlineStats.view().level)) === 3);
    ok('no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }

  // ============================================================== 3. the campaign never reports
  {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    const page = await ctx.newPage(); const calls = [];
    page.on('request', (r) => { if (/report_progress/.test(r.url())) calls.push(r.url()); });
    await page.goto(`${GAME}?play=1&mode=campaign&nohow=1&lang=en&lvl=5&nosave=1&hour=12&story=ch2`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 });
    await page.evaluate(() => __g.giveExp(100000));
    await frames(page, 5);
    const c = await page.evaluate(() => ({ installed: 'onlineProgress' in __g, level: __g.hero.level }));
    ok('the campaign: nothing installed, a level-up sends nothing', !c.installed && c.level > 5 && !calls.length, JSON.stringify(c));
    await ctx.close();
  }
} catch (e) {
  fail++; console.log('FAIL  (crashed)', e?.stack || e);
} finally {
  try { await mkdir(PREVIEW, { recursive: true }); await copyFile(path.join(SHOTS, 'progress-levelup-stats.png'), path.join(PREVIEW, 'progress-levelup-stats.png')); } catch { /* */ }
  await browser?.close().catch(() => {});
  await s.stop().catch(() => {});
  srv.close();
}
console.log(`ONLINE PROGRESS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
