// BETA ONLINE Phase E: the stat points (STR DEX INT VIT HP MP SPD), online only.
//   1. the server's rules (rpc/allocate_stats on a local Supabase stand-in, server/supabase/test/stack.mjs): over-allocation,
//      negatives, unknown keys, fractions, lowering a stat, another player's character, a stale rev, a replay, no table writes,
//      the world save cannot carry an allocation; the browser's copy of the rules and numbers (js/online/balance.js) agrees
//   2. in the real game (online): O opens the stats window (centred, the game keeps running), +/- and the preview line,
//      Confirm saves through the RPC, and the hero's real numbers follow (max HP / Mana, guard, crit, attack speed, move
//      speed and its ratio for the fast-run pose, STR on a physical hit, INT on a magic one); spending never heals
//   3. keys: 'stats' is a rebindable action on O (shown in the keyboard window), O is never auto-bound to a new skill online,
//      and typing an O into a text field opens nothing
//   4. the campaign is unchanged: the same hero numbers, weapon and hit as the base commit's own code (served side by side),
//      no 'stats' action, O free, nothing installed
//   node tests/online_stats.mjs     (ports: OB_PORT_BASE 54480 for the stack, PORT 54490 / 54491 for the two game copies)
// Prints one line per check and "ONLINE STATS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.OB_PORT_BASE ||= '54480';
process.env.OB_TAG ||= 'st' + process.env.OB_PORT_BASE; // (the docker containers: st54480-db, -auth, -rest)
const { startStack } = await import('../server/supabase/test/stack.mjs');
const { createClient } = await import('../js/online/client.js');
const B = await import('../js/online/balance.js');

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRATCH = process.env.SCRATCH || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const SHOTS = path.join(SCRATCH, 'stats-shots');
// the master this branch last took in (the merge base): the campaign must match it exactly
const BASE_REV = process.env.BASE_REV || execSync(`git -C ${JSON.stringify(ROOT)} merge-base HEAD master`, { encoding: 'utf8' }).trim().slice(0, 7);
const BASE_DIR = path.join(SCRATCH, 'base-' + BASE_REV);
const PORT = +(process.env.PORT || 54490), BPORT = PORT + 1;
const GAME = `http://localhost:${PORT}/index.html`, BGAME = `http://localhost:${BPORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const VAL = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const errCode = async (p) => { try { await p; return 'NO_ERROR'; } catch (e) { return e.code || String(e.message); } };
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

// the base commit's game, for the campaign comparison
if (!existsSync(path.join(BASE_DIR, 'index.html'))) { await mkdir(BASE_DIR, { recursive: true }); execSync(`git -C ${JSON.stringify(ROOT)} archive ${BASE_REV} | tar -x -C ${JSON.stringify(BASE_DIR)}`); }
await mkdir(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const serve = (root, port) => new Promise((r) => {
  const srv = http.createServer(async (req, res) => {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  srv.listen(port, () => r(srv));
});
const srvA = await serve(ROOT, PORT), srvB = await serve(BASE_DIR, BPORT);
const s = await startStack({ log: (m) => console.log('[stack]', m) });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

const client = (store = memStore()) => Object.assign(createClient({ url: s.url, key: s.keys.publishable, emailDomain: DOMAIN, storage: store }), { store });
const raw = async (method, p, { token, body } = {}) => {
  const h = { apikey: s.keys.publishable, 'content-type': 'application/json' }; if (token) h.authorization = 'Bearer ' + token;
  const r = await fetch(s.url + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};
const tokenOf = (c) => JSON.parse(c.store.getItem('so-online-session')).access_token;
const rowOf = async (c, id) => (await c.select(`characters?select=id,level,alloc,rev,hp,mp&id=eq.${id}`))[0];
const setLevel = (id, lvl) => s.psql(`update public.characters set level = ${lvl | 0} where id = '${id}'`);
const alloc = (c, id, a, rev) => c.rpc('allocate_stats', { p_id: id, p_alloc: a, p_rev: rev });

let A, Bc, cA, cB, cC;
try {
  // ============================================================== 1. the server's rules
  A = client(); await A.register('stat_alice', 'alice-pass-1');
  Bc = client(); await Bc.register('stat_bob', 'bobby-pass-1');
  cA = await A.rpc('create_character', { p_name: 'Atalanta', p_appearance: VAL });
  cB = await Bc.rpc('create_character', { p_name: 'Bellerophon', p_appearance: { ...VAL, body: 'm', hair: 'm_crop', outfit: 'm_white_chiton' } });
  {
    const r0 = await rowOf(A, cA.id);
    ok('a new character: the allocation lists every stat, SPD included, all 0', Object.keys(r0.alloc).sort().join() === [...B.STAT_KEYS].sort().join() && Object.values(r0.alloc).every((v) => v === 0), JSON.stringify(r0.alloc));
    ok('level 1: no points to spend (8 x (1 - 1) = 0)', await errCode(alloc(A, cA.id, { str: 1 }, r0.rev)) === 'ALLOC_OVER');
    setLevel(cA.id, 11); // 80 points
    let rev = (await rowOf(A, cA.id)).rev;
    ok('over-allocation is refused: 81 points at level 11 (80)', await errCode(alloc(A, cA.id, { str: 41, vit: 40 }, rev)) === 'ALLOC_OVER');
    ok('a negative stat is refused (even when the sum fits)', await errCode(alloc(A, cA.id, { str: 5, dex: -5 }, rev)) === 'ALLOC_NEGATIVE');
    ok('an unknown key is refused ("luck")', await errCode(alloc(A, cA.id, { luck: 1 }, rev)) === 'ALLOC_UNKNOWN_KEY');
    ok('keys are exact ("STR" is not "str")', await errCode(alloc(A, cA.id, { STR: 1 }, rev)) === 'ALLOC_UNKNOWN_KEY');
    ok('a fraction is refused', await errCode(alloc(A, cA.id, { str: 1.5 }, rev)) === 'ALLOC_INVALID');
    ok('a number as text is refused', await errCode(alloc(A, cA.id, { str: '3' }, rev)) === 'ALLOC_INVALID');
    ok('not an object is refused', await errCode(alloc(A, cA.id, [1, 2], rev)) === 'ALLOC_INVALID');
    ok('a huge number is refused, not wrapped', await errCode(alloc(A, cA.id, { str: 1e30 }, rev)) === 'ALLOC_OVER');
    ok('another player\'s character: NOT_FOUND (and it is untouched)', await errCode(alloc(Bc, cA.id, { str: 3 }, rev)) === 'NOT_FOUND' && B.spent((await rowOf(A, cA.id)).alloc) === 0);
    ok('a character that does not exist: NOT_FOUND', await errCode(alloc(A, '00000000-0000-0000-0000-000000000000', { str: 1 }, 0)) === 'NOT_FOUND');
    const r1 = await alloc(A, cA.id, { str: 3, vit: 2, spd: 1 }, rev);
    ok('a good allocation is saved; the rev (unchanged: the world saves own it), the points and the full allocation come back',
      r1.rev === rev && r1.total === 80 && r1.spent === 6 && r1.unspent === 74 && r1.alloc.str === 3 && r1.alloc.spd === 1 && r1.alloc.dex === 0 && Object.keys(r1.alloc).length === B.STAT_KEYS.length, JSON.stringify(r1)); // (eight with LUK since 0d060a6, jobs_core)
    ok('a rev that is not the current one is refused (older)', await errCode(alloc(A, cA.id, { str: 4, vit: 2, spd: 1 }, rev - 1)) === 'STALE_REV');
    ok('a rev from the future is refused too', await errCode(alloc(A, cA.id, { str: 4, vit: 2, spd: 1 }, rev + 5)) === 'STALE_REV');
    const w = await A.rpc('save_character_world', { p_id: cA.id, p_world: { pos: [1, 2], alloc: { str: 80 }, hero: { alloc: { hp: 80 }, level: 300 } }, p_rev: rev });
    const r2 = await rowOf(A, cA.id);
    ok('a world save sent with the rev from before the allocation still lands (spending never makes a save stale); it cannot carry an allocation or a level', w === rev + 1 && r2.alloc.str === 3 && r2.alloc.hp === 0 && r2.level === 11);
    ok('after a world save the old rev is stale for the stats too', await errCode(alloc(A, cA.id, { str: 4, vit: 2, spd: 1 }, rev)) === 'STALE_REV');
    rev = r2.rev;
    ok('lowering a stat is refused (no reset in the beta)', await errCode(alloc(A, cA.id, { str: 2, vit: 2, spd: 1, hp: 1 }, rev)) === 'ALLOC_DECREASE');
    ok('a stat left out counts as 0, so leaving out a spent stat lowers it: refused', await errCode(alloc(A, cA.id, { vit: 2, spd: 1 }, rev)) === 'ALLOC_DECREASE');
    const r3 = await alloc(A, cA.id, { str: 3, vit: 2, spd: 1 }, rev);
    ok('a replay of the same allocation changes nothing (it is the whole allocation, not points to add)', r3.spent === 6 && r3.rev === rev && B.spent((await rowOf(A, cA.id)).alloc) === 6);
    const r4 = await alloc(A, cA.id, { str: 3, vit: 2, spd: 1, hp: 74 }, r3.rev);
    ok('exactly every point (80) is allowed', r4.spent === 80 && r4.unspent === 0);
    ok('one more is not', await errCode(alloc(A, cA.id, { str: 4, vit: 2, spd: 1, hp: 74 }, r4.rev)) === 'ALLOC_OVER');
    setLevel(cA.id, 13);
    ok('two levels more: 16 more points, derived (never stored as a counter)', (await alloc(A, cA.id, { str: 19, vit: 2, spd: 1, hp: 74 }, r4.rev)).unspent === 0);
    const anon = await raw('POST', '/rest/v1/rpc/allocate_stats', { body: { p_id: cA.id, p_alloc: { str: 1 }, p_rev: 0 } });
    ok('signed out: the function cannot be called', anon.status >= 400 && anon.status < 500, String(anon.status));
    const patch = await raw('PATCH', `/rest/v1/characters?id=eq.${cA.id}`, { token: tokenOf(A), body: { alloc: { str: 999 } } });
    ok('the table cannot be written directly (no update grant)', patch.status >= 400 && B.spent((await rowOf(A, cA.id)).alloc) === 96, String(patch.status));
    // the browser's copy of the rules and numbers agrees with the server's
    ok('the stat keys agree (balance.js and private.stat_keys())', s.psql(`select array_to_string(private.stat_keys(), ',')`) === B.STAT_KEYS.join(','));
    const lv = [1, 2, 11, 100, 299, 300, 301, 0];
    ok('the points of a level agree (8 x (level - 1), 1..300)', lv.every((l) => +s.psql(`select private.stat_points_total(${l})`) === B.pointsTotal(l)), lv.map((l) => B.pointsTotal(l)).join());
    // allocProblem gives the same code as the server on the same requests
    setLevel(cB.id, 6); // 40 points
    const cases = [{ str: 41 }, { str: -1 }, { luck: 2 }, { str: 0.5 }, { str: 10, int: 10 }, { str: 9 }, { str: 9, dex: 31 }, { str: 9, dex: 32 }];
    const mism = [];
    for (const a of cases) {
      const row = await rowOf(Bc, cB.id), js = B.allocProblem(row.level, a, row.alloc);
      const sv = await errCode(alloc(Bc, cB.id, a, row.rev));
      if ((js || 'NO_ERROR') !== sv) mism.push(`${JSON.stringify(a)}: js ${js} sql ${sv}`);
    }
    ok(`the browser's rules give the server's answer (${cases.length} requests in a row)`, !mism.length, mism.join('; '));
  }

  // ============================================================== 2. in the game (online): the window and the hero
  const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
  async function newContext(session) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
    if (session) await ctx.addInitScript((v) => { try { localStorage.setItem('so-online-session', v); } catch { /* */ } }, session);
    return ctx;
  }
  async function play(ctx, url) {
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 }); await sleep(1500);
    // past any opening scene (story=ch2 has none to speak of; dialogue is moved on as a player would)
    for (let i = 0; i < 300 && await page.evaluate(() => { const g = __g; if (g.cutscene || g.ui?._adv) { g.ui?._adv?.(); return true; } return false; }); i++) await sleep(100);
    return { page, errors };
  }
  // the machine may draw very few frames a second (software GL, a busy host): wait on the game's own frames, not on the clock,
  // and press the window's buttons directly (the same click handler a mouse reaches)
  const frames = (page, n = 2) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const press = async (page, key) => { await page.keyboard.press(key); await frames(page, 3); };
  const tap = (page, sel, shift = false) => page.evaluate(([q, sh]) => { const b = document.querySelector(q); if (!b) throw new Error('no ' + q); if (!b.disabled) b.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: sh })); }, [sel, shift]);
  const shot = (page, f) => page.screenshot({ path: path.join(SHOTS, f), timeout: 240000 });
  const C = client(); await C.register('stat_cara', 'carac-pass-1');
  cC = await C.rpc('create_character', { p_name: 'Cassandra', p_appearance: VAL });
  setLevel(cC.id, 100); // 792 points
  const ctx = await newContext(C.store.getItem('so-online-session'));
  const { page, errors } = await play(ctx, `${GAME}?play=1&mode=online&nohow=1&lang=en&lvl=100&nosave=1&hour=12&story=ch2`);
  const snap = () => page.evaluate(() => { const H = __g.hero, st = H.stats; return { maxHp: st.maxHp, maxMp: st.maxMp, guard: st.guard, crit: st.crit, atkSpeed: st.atkSpeed, speed: st.speed, power: st.power, wspeed: H.W.speed, ratio: H.speedRatio, hp: H.hp, mp: H.mp, phys: __g.statDamage({}), magic: __g.statDamage({ magic: true }), magicTag: __g.statDamage({ skill: true, tags: ['magic', 'projectile'] }), physTag: __g.statDamage({ skill: true, tags: ['physical'] }) }; });
  // one real blow through the game's own hit (main.js hitEnemy via g.hitEnemy), on a stand-in foe that records what it takes
  const blow = (extra) => page.evaluate((x) => {
    const r = Math.random; Math.random = () => .5; const got = [];
    const foe = { T: {}, level: 1, hp: 1e9, maxHp: 1e9, pos: { x: 0, y: 0, z: 0, clone() { return { ...this }; } }, damage(a) { got.push(a); return false; }, addDot() {}, slowBy() {} };
    try { __g.hitEnemy(foe, 1, false, null, x); } finally { Math.random = r; }
    return import('/js/rpg.js').then((m) => ({ amt: got[0], sb: m.skillBase(__g.hero.W) })); // (the skill base moves with the weapon's pace: DEX)
  }, extra);
  {
    const s0 = await snap();
    ok('online, nothing spent: no bonus (STR and INT x1)', s0.phys === 1 && s0.magic === 1);
    const b0 = { phys: await blow({}), magic: await blow({ magic: true }) };
    await page.evaluate((id) => __g.onlineStats.bind(id), cC.id);
    const v = await page.evaluate(() => __g.onlineStats.view());
    ok('the character is read from the server: level 100, 792 points, nothing spent', v.level === 100 && v.total === 792 && v.unspent === 792, JSON.stringify(v));
    ok('online: O is the stats action (keys.js)', await page.evaluate(async () => (await import('/js/keys.js')).keys.actionOf('KeyO')) === 'stats');
    const t0 = await page.evaluate(() => __g.time);
    await press(page, 'KeyO');
    const w = await page.evaluate(() => { const e = document.getElementById('statswin'); if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, text: e.innerText, un: e.querySelector('.un')?.textContent, rows: e.querySelectorAll('.srow').length, paused: __g.paused, pauseMenu: !!document.getElementById('pause') }; });
    ok('O opens the stats window', !!w, JSON.stringify(w)?.slice(0, 120));
    ok('it is centred on the screen', w && Math.abs(w.cx - w.vw / 2) <= 2 && Math.abs(w.cy - w.vh / 2) <= 2, w && `${w.cx},${w.cy} of ${w.vw}x${w.vh}`);
    ok('it lists the seven stats and the unspent points (792)', w?.rows === 7 && w.un === '792' && ['STR', 'DEX', 'INT', 'VIT', 'HP', 'MP', 'SPD'].every((k) => w.text.includes(k)));
    await frames(page, 3);
    const t1 = await page.evaluate(() => __g.time);
    ok('the game does not pause (game time runs on with the window open)', !w?.paused && !w?.pauseMenu && t1 > t0 + .02, `${t0.toFixed(2)} -> ${t1.toFixed(2)}`);
    // two points in HP: the preview line, nothing applied yet
    await tap(page, '#statswin .srow[data-k=hp] .plus'); await tap(page, '#statswin .srow[data-k=hp] .plus');
    const p1 = await page.evaluate(() => ({ line: document.querySelector('#statswin .pl[data-l=maxHp]')?.innerText.replace(/\s+/g, ' '), un: document.querySelector('#statswin .un').textContent, maxHp: __g.hero.maxHp }));
    const fmt = (x) => Math.round(x).toLocaleString('en-US');
    ok('the preview line: "Max HP <now> → <after>" (2 HP points = +0.2%)', p1.line === `Max HP ${fmt(s0.maxHp)} → ${fmt(s0.maxHp * 1.002)}`, p1.line);
    ok('the points left count down (790), and nothing is applied before Confirm', p1.un === '790' && p1.maxHp === s0.maxHp);
    await tap(page, '#statswin .srow[data-k=hp] .minus');
    ok('- takes a point back', await page.evaluate(() => document.querySelector('#statswin .un').textContent) === '791');
    await tap(page, '#statswin .srow[data-k=hp] .plus');
    // Shift: ten at a time; the rest of the build
    const shift = async (k, n) => { for (let i = 0; i < n; i++) await tap(page, `#statswin .srow[data-k=${k}] .plus`, true); };
    await shift('spd', 61); // 610: +30.5% move speed, over the fast-run line
    await shift('str', 5); await shift('int', 3); await shift('vit', 5); await shift('dex', 3);
    await tap(page, '#statswin .srow[data-k=dex] .plus');
    await shift('mp', 2); // (only 19 left by then: the last + adds what there is)
    await page.evaluate(() => { __g.hero.hp = 50; __g.hero.mp = 20; });
    await shot(page, 'stats-window-preview.png');
    const pv = await page.evaluate(() => ({ lines: [...document.querySelectorAll('#statswin .pl')].map((e) => e.innerText.replace(/\s+/g, ' ')), un: document.querySelector('#statswin .un').textContent }));
    ok('Shift adds ten at a time (2 + 610 + 50 + 30 + 50 + 31 + 20 = 793 asked, 792 there: all used, never more)', pv.un === '0', pv.un);
    ok('the preview lists every number that changes, and the fast-run note', ['Max HP', 'Max Mana', 'Physical power', 'Magic power', 'Attack speed', 'Critical chance', 'Guard', 'Move speed'].every((n) => pv.lines.some((l) => l.startsWith(n))) && pv.lines.some((l) => /swept back/.test(l)), pv.lines.join(' | '));
    ok('with nothing left, every + is disabled', await page.evaluate(() => [...document.querySelectorAll('#statswin .plus')].every((b) => b.disabled)));
    const want = await page.evaluate(() => { const o = {}; for (const r of document.querySelectorAll('#statswin .srow')) o[r.dataset.k] = +r.querySelector('.val').firstChild.textContent; return o; });
    await tap(page, '#statswin [data-a=confirm]');
    await page.waitForFunction(() => /saved/.test(document.querySelector('#statswin .msg')?.textContent || ''), null, { timeout: 60000 });
    const srv = await rowOf(C, cC.id), s1 = await snap();
    ok('Confirm saves through the RPC: the server holds exactly what the window showed', JSON.stringify(B.cleanAlloc(srv.alloc)) === JSON.stringify(B.cleanAlloc(want)) && B.spent(srv.alloc) === 792, JSON.stringify(srv.alloc));
    const X = B.statBonus(srv.alloc);
    ok('max HP = (level + gear) x (1 + HP 0.1% + VIT 0.06% a point)', near(s1.maxHp, s0.maxHp * (1 + X.hp)) && X.hp > 0, `${s0.maxHp} -> ${s1.maxHp}`);
    ok('max Mana = (level + gear) x (1 + MP 0.1% + INT 0.03% a point)', near(s1.maxMp, s0.maxMp * (1 + X.mp)) && X.mp > 0, `${s0.maxMp} -> ${s1.maxMp}`);
    ok('guard + VIT 0.005 points a point (under the cap)', near(s1.guard, Math.min(.6, s0.guard + X.guard)) && X.guard > 0, `${s0.guard} -> ${s1.guard}`);
    ok('crit + DEX 0.01% a point; attack speed + DEX 0.03% a point (the weapon\'s pace too)', near(s1.crit, Math.min(.85, s0.crit + X.crit)) && near(s1.atkSpeed, Math.min(.75, s0.atkSpeed + X.atkSpeed)) && s1.wspeed > s0.wspeed, `crit ${s0.crit}->${s1.crit} as ${s0.atkSpeed}->${s1.atkSpeed} w ${s0.wspeed}->${s1.wspeed}`);
    ok('move speed + SPD 0.05% a point; the speed ratio for the run pose is over 1.3', near(s1.speed, s0.speed + X.speed) && near(s1.ratio, 1 + s1.speed) && s1.ratio > B.FAST_RUN && near(await page.evaluate(() => __g.onlineStats.speedRatio()), s1.ratio), `ratio ${s1.ratio}`);
    ok('STR on physical hits (basic, physical-tagged), INT on magic ones (legacy magic, magic-tagged)', near(s1.phys, 1 + X.phys) && near(s1.physTag, 1 + X.phys) && near(s1.magic, 1 + X.magic) && near(s1.magicTag, 1 + X.magic) && X.phys !== X.magic);
    const b1 = { phys: await blow({}), magic: await blow({ magic: true }) };
    const exp = (a, b, k) => Math.round(a.amt / a.sb * b.sb * (1 + k));
    ok('a real blow lands harder by STR (physical) and by INT (magic)', b0.phys.amt > 0 && Math.abs(b1.phys.amt - exp(b0.phys, b1.phys, X.phys)) <= 1 && Math.abs(b1.magic.amt - exp(b0.magic, b1.magic, X.magic)) <= 1, `phys ${b0.phys.amt}->${b1.phys.amt} (want ${exp(b0.phys, b1.phys, X.phys)}) magic ${b0.magic.amt}->${b1.magic.amt} (want ${exp(b0.magic, b1.magic, X.magic)})`);
    ok('power itself is not touched (one stat multiplier, applied once, per hit kind)', s1.power === s0.power);
    ok('spending never heals: HP and Mana stay where they were (50 / 20, plus a few seconds of regeneration)', s1.hp < 50 + s1.maxHp * .05 && s1.mp < 20 + s1.maxMp * .05, `${s1.hp.toFixed(1)} / ${s1.maxHp.toFixed(0)}, ${s1.mp.toFixed(1)} / ${s1.maxMp.toFixed(0)}`);
    await shot(page, 'stats-window-saved.png');
    // a modified client asking for more than the server allows: the server says no, the hero keeps the server's numbers
    const forged = await page.evaluate(async (id) => { const { online } = await import('/js/online/client.js'); const r = (await online.select(`characters?select=rev&id=eq.${id}`))[0]; try { await online.rpc('allocate_stats', { p_id: id, p_alloc: { str: 900 }, p_rev: r.rev }); return 'NO_ERROR'; } catch (e) { return e.code; } }, cC.id);
    ok('a forged request from the page (900 STR) is refused by the server', forged === 'ALLOC_DECREASE' || forged === 'ALLOC_OVER', forged);
    // Escape closes it; O again opens it
    await press(page, 'Escape');
    ok('Escape closes the window (and opens no pause menu)', await page.evaluate(() => !document.getElementById('statswin') && !document.getElementById('pause')));
    // Hebrew
    await page.evaluate(async () => { const I = await import('/js/i18n.js'); I.setLang('he'); });
    await press(page, 'KeyO');
    ok('Hebrew: the window speaks Hebrew', await page.evaluate(() => /תכונות/.test(document.querySelector('#statswin')?.innerText || '') && /נקודות פנויות/.test(document.querySelector('#statswin')?.innerText || '')));
    await shot(page, 'stats-window-he.png');
    await press(page, 'KeyO');
    ok('O again closes it', await page.evaluate(() => !document.getElementById('statswin')));
    await page.evaluate(async () => { const I = await import('/js/i18n.js'); I.setLang('en'); });

    // ============================================================== 3. keys
    // typing an O into a text field opens nothing
    await page.evaluate(() => { const i = document.createElement('input'); i.id = 'typehere'; i.style.cssText = 'position:fixed;left:10px;top:10px;z-index:9999'; document.body.appendChild(i); i.focus(); });
    await page.keyboard.type('Ooo hello'); await frames(page, 3);
    ok('typing O into a text field does not open the window', await page.evaluate(() => !document.getElementById('statswin') && document.getElementById('typehere').value === 'Ooo hello'));
    await page.evaluate(() => { document.getElementById('typehere').remove(); document.activeElement?.blur?.(); });
    // the keyboard window shows it, and it can be moved to another key
    await page.evaluate(() => __g.openKeys()); await frames(page, 2);
    ok('the keyboard window shows the Stats window action on O', await page.evaluate(() => [...document.querySelectorAll('[aria-label]')].some((e) => e.getAttribute('aria-label') === 'O: Stats window')));
    await press(page, 'Escape'); await page.evaluate(() => document.querySelector('.kbov:not(.hidden) .done')?.click()); await frames(page, 2);
    const rb = await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); keys.place('stats', 'KeyU', { from: 'KeyO' }); return { u: keys.actionOf('KeyU'), o: keys.actionOf('KeyO') }; });
    await press(page, 'KeyU');
    ok('rebound to U: U opens it, O is free', rb.u === 'stats' && !rb.o && await page.evaluate(() => !!document.getElementById('statswin')), JSON.stringify(rb));
    await press(page, 'KeyU');
    const fk = await page.evaluate(async () => {
      const { keys } = await import('/js/keys.js'); keys.reset();
      const before = keys.freeKey();
      keys.clear('KeyO'); // O itself free now: a new skill still never takes it online
      ['KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyY', 'KeyU'].forEach((c, i) => keys.place('skill' + (60 + i), c));
      const after = keys.freeKey(); keys.reset();
      return { before, after, o: keys.actionOf('KeyO') };
    });
    ok('online, a newly learnt skill never auto-binds to O (the next free key is N)', fk.before === 'KeyC' && fk.after === 'KeyN' && fk.o === 'stats', JSON.stringify(fk));
    const mig = await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); keys.load({ v: 2, map: { KeyW: 'up', KeyK: 'skills' } }); const a = keys.actionOf('KeyO'); keys.load({ v: 2, map: { KeyO: 'skill7' } }); const b = keys.keysOf('stats').length; keys.load({ v: 3, map: { KeyW: 'up' } }); const c = keys.keysOf('stats').length; keys.reset(); return { a, b, c }; });
    ok('an older key table gets the stats window on O (or in the tray when O is taken); one saved online since keeps the choice', mig.a === 'stats' && mig.b === 0 && mig.c === 0, JSON.stringify(mig));
    ok('online: no page errors', !errors.length, errors[0]?.slice(0, 200));
  }
  await ctx.close();

  // ============================================================== 2b. the real way in: the sanctuary's Enter world (js/online/play.js)
  {
    const D = client(); await D.register('stat_dora', 'dorad-pass-1');
    const cD = await D.rpc('create_character', { p_name: 'Danae', p_appearance: VAL });
    setLevel(cD.id, 21); // 160 points
    await alloc(D, cD.id, { hp: 100, vit: 50 }, 0); // +13% max HP
    s.psql(`update public.characters set hp = 500 where id = '${cD.id}'`); // over the level's own 460, under the stats' 519.8
    const dctx = await newContext(D.store.getItem('so-online-session'));
    const page = await dctx.newPage(); const errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    await page.goto(`${GAME}?mode=online&lang=en&still=1&nohow=1`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 240000 });
    await page.click('#title .splace[data-slot="0"]'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.online, null, { timeout: 300000 });
    for (let i = 0; i < 300 && await page.evaluate(() => { const g = __g; if (g.cutscene || g.ui?._adv) { g.ui?._adv?.(); return true; } return false; }); i++) await sleep(100);
    const e = await page.evaluate(async () => {
      const H = __g.hero, { statsFor } = await import('/js/rpg.js'), S = __g.onlineStats;
      return { id: S.id, view: S.view(), maxHp: H.maxHp, want: (statsFor(H.level).maxHp + H.bonus.hp) * (1 + S.bonus().hp), hp: H.hp, level: H.level };
    });
    ok('entering the world: the character\'s points are read before the hero is made (level 21, 150 spent, 10 left)', e.id === cD.id && e.view.level === 21 && e.view.unspent === 10 && e.level === 21, JSON.stringify(e.view));
    ok('entering the world: max HP carries HP and VIT, and the saved HP (500, over the level\'s own 460) is kept', near(e.maxHp, e.want) && e.maxHp > 500 && e.hp >= 500 && e.hp < 510, `max ${e.maxHp} hp ${e.hp}`); // (a moment's regeneration on top)
    // a world save moves the rev; spending after it still goes through (the save session's rev), and saves go on after it
    const rev0 = (await rowOf(D, cD.id)).rev;
    await page.evaluate(() => __g.online.save(__g.onlineRecord(), { now: true }));
    const rev1 = (await rowOf(D, cD.id)).rev;
    await press(page, 'KeyO'); await tap(page, '#statswin .srow[data-k=str] .plus'); await tap(page, '#statswin [data-a=confirm]');
    await page.waitForFunction(() => /saved|went wrong|changed/i.test(document.querySelector('#statswin .msg')?.textContent || ''), null, { timeout: 60000 });
    const msg = await page.evaluate(() => document.querySelector('#statswin .msg').textContent);
    await page.evaluate(() => __g.online.save(__g.onlineRecord(), { now: true }));
    const r = await rowOf(D, cD.id), stale = await page.evaluate(() => __g.online.stale);
    ok('after a world save, spending a point goes through (the save session\'s rev is the one sent)', rev1 === rev0 + 1 && /saved/i.test(msg) && r.alloc.str === 1, `${rev0} -> ${rev1}; ${msg}`);
    ok('and the world saves go on after it (spending never makes them stale)', !stale && r.rev === rev1 + 1, `rev ${r.rev} stale ${stale}`);
    ok('the real way in: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await shot(page, 'stats-window-ingame.png');
    await dctx.close();
  }

  // ============================================================== 4. the campaign is unchanged
  {
    const cctx = await newContext(null);
    const campUrl = (base) => `${base}?play=1&mode=campaign&nohow=1&lang=en&lvl=60&nosave=1&hour=12&story=ch2`;
    // the hero's every number, a few pieces worn (chosen the same way in both), a blow with a fixed roll
    const probe = (page) => page.evaluate(async () => {
      const H = __g.hero, { GEAR } = await import('/js/weapons.js'), rpg = await import('/js/rpg.js');
      const picks = {}; for (const id of Object.keys(GEAR).sort()) { const sl = GEAR[id].slot; if (!picks[sl] && H.canWear(id) && sl !== 'shield') picks[sl] = id; }
      for (const id of Object.values(picks)) H.wear(id, GEAR[id].slot);
      const out = [];
      for (const lvl of [1, 60, 150, 300]) { H.level = lvl; H._eqK = null; out.push({ lvl, stats: H.stats, W: { speed: H.W.speed, dmg: H.W.dmg, crit: H.W.crit, skill: H.W.skill }, maxHp: H.maxHp, maxMp: H.maxMp, hit: rpg.swingDamage(H, 1.3, () => .5).dmg, skillHit: rpg.swingDamage(H, 2, () => .9, 0, rpg.skillBase(H.W)).dmg }); }
      return { picks, out };
    });
    const now = await play(cctx, campUrl(GAME)), base = await play(cctx, campUrl(BGAME));
    const pa = await probe(now.page), pb = await probe(base.page);
    ok('campaign: the same gear chosen in both', JSON.stringify(pa.picks) === JSON.stringify(pb.picks) && Object.keys(pa.picks).length >= 3, JSON.stringify(pa.picks));
    const diff = pa.out.map((o, i) => (JSON.stringify(o) === JSON.stringify(pb.out[i]) ? null : `lvl ${o.lvl}: ${JSON.stringify(o).slice(0, 200)} vs ${JSON.stringify(pb.out[i]).slice(0, 200)}`)).filter(Boolean);
    ok(`campaign: every hero number, the weapon and the blows are exactly the base commit's (${BASE_REV}; levels 1, 60, 150, 300)`, !diff.length, diff[0]);
    const c = await now.page.evaluate(async () => { const K = await import('/js/keys.js'); return { action: K.ACTIONS.some((a) => a.id === 'stats'), o: K.keys.actionOf('KeyO'), def: K.DEFAULTS.KeyO || null, inst: !!(__g.onlineStats || __g.statsWin || __g.statDamage) }; });
    ok('campaign: no stats action, O holds nothing, nothing installed', !c.action && !c.o && !c.def && !c.inst, JSON.stringify(c));
    await press(now.page, 'KeyO');
    ok('campaign: O opens nothing', await now.page.evaluate(() => !document.getElementById('statswin')));
    await now.page.evaluate(() => __g.openKeys()); await frames(now.page, 2);
    ok('campaign: the keyboard window has no stats action', await now.page.evaluate(() => ![...document.querySelectorAll('.kbov [aria-label], .kbov .kchip')].some((e) => /Stats window/.test(e.getAttribute('aria-label') || e.textContent))));
    const ck = await now.page.evaluate(async () => { const { keys } = await import('/js/keys.js'); keys.reset(); ['KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyY', 'KeyU'].forEach((c, i) => keys.place('skill' + (60 + i), c)); const f = keys.freeKey(); keys.reset(); return f; });
    ok('campaign: a new skill still auto-binds to O as before', ck === 'KeyO', ck);
    ok('campaign: no page errors', !now.errors.length && !base.errors.length, (now.errors[0] || base.errors[0] || '').slice(0, 200));
    await cctx.close();
  }
} catch (e) {
  fail++; console.log('FAIL  (crashed)', e.stack || e);
} finally {
  await browser.close().catch(() => {});
  await s.stop().catch(() => {});
  srvA.close(); srvB.close();
}
// the window's pictures beside the online preview
const PREVIEW = '/mnt/project-files/serpents-oath/online/preview';
if (existsSync(PREVIEW)) for (const f of ['stats-window-preview.png', 'stats-window-saved.png', 'stats-window-he.png', 'stats-window-ingame.png']) { try { await copyFile(path.join(SHOTS, f), path.join(PREVIEW, f)); } catch { /* */ } }
console.log(`ONLINE STATS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
