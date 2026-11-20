// gm157 (the rebuild of gm144, Roy 13.11 "Complete GM / admin command system"): the client side.
//   data   registry.js against Documentation/GM_COMMANDS.md (every command of the audit table, its disposition, role and state;
//          the counts 157 / 69 / 33 / 55 since gmcmds) and the stand-in server (js/online/gmcmd/dev.js) against the registry's role filter
//   game   a real page (?mode=online, a dev start), a real chat (js/online/chat.js) on a stand-in realtime layer whose rpc is the
//          stand-in server (built from the registry, the same rules as the SQL; the SQL itself: tests/gm157_sql.mjs):
//          the server part missing (the window says so, a new command gets the chat's usual answer, /specialevent says so);
//          a player (7 commands, no switch); an admin (69 run, 157 with the switch, categories, search, a detail page with the
//          warning, "To chat" fills the field and sends nothing); /ban asks in a dialog (Cancel: nothing; Run it: the nonce);
//          a grant carries an idempotency key and is taken once; /spawn, /warp, /hpmp, /recharge on the page; the ignore
//          list hides lines; the server's notice and countdown; Hebrew: the same layout (not mirrored)
//   PORT=9767 node tests/gm157.mjs [data|game]     SHOTS=/dir/ saves screenshots (the list, the detail)
// Serves the worktree itself (python3 -m http.server PORT, stopped at the end). Prints one line per check and
// "GM157: n passed, m failed"; exits 1 on any failure.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS, resolve, roleOf } from '../js/online/gmcmd/registry.js';
import { devGmServer } from '../js/online/gmcmd/dev.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PW = process.env.PW_CORE || process.env.PW || '/opt/node-tools/node_modules/playwright/index.js';
const PORT = +(process.env.PORT || 9767), SHOTS = process.env.SHOTS || '';
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 500) : ''}`); return !!cond; };

// ================================================================== data
if (want('data')) {
  const md = readFileSync(path.join(ROOT, 'Documentation/GM_COMMANDS.md'), 'utf8');
  const rows = [...md.matchAll(/^\| `\/([a-z]+)` \| ([A-Z_]+)[^|]*\| ([^|]+) \| ([^|]+) \|/gm)].map((m) => ({ name: m[1], disp: m[2], role: m[3].trim(), state: m[4].trim() }));
  ok('data: GM_COMMANDS.md lists every one of the 157 commands once (and 3 aliases of their own: /reach /follow /summon)', rows.length === 160 && new Set(rows.map((r) => r.name)).size === 160 && COMMANDS.every((c) => rows.some((r) => r.name === c.name)) && rows.every((r) => resolve(r.name)), rows.length);
  const roleWord = { player: 'player', gm: 'GM', admin: 'admin', owner: 'owner (SQL only)' };
  const bad = rows.filter((r) => { const c = COMMANDS.find((x) => x.name === r.name) || { ...resolve(r.name), disp: 'ALIAS' }; return c.disp !== r.disp || roleWord[roleOf(c.min)] !== r.role || ({ on: 'on', off: 'off', na: 'n/a' })[c.avail] !== r.state; });
  ok('data: each command\'s disposition, least role and state are as the audit says', !bad.length, bad.slice(0, 5));
  const n = (f) => COMMANDS.filter(f).length;
  ok('data: 69 run, 33 off, 55 not applicable (gmcmds)', n((c) => c.avail === 'on') === 69 && n((c) => c.avail === 'off') === 33 && n((c) => c.avail === 'na') === 55);
  ok('data: confirmation on /ban, /level, /item, /givedrachma; every IMPLEMENT that runs has a usage and an example', ['ban', 'level', 'item', 'givedrachma'].every((x) => resolve(x).confirm) && COMMANDS.filter((c) => c.disp === 'IMPLEMENT' && c.avail === 'on').every((c) => c.usage.startsWith('/' + c.name) && c.ex.length));
  const D0 = devGmServer({ level: 0 }), D3 = devGmServer({ level: 3 }), D5 = devGmServer({ level: 5 });
  const [r0, r3, r5] = await Promise.all([D0, D3, D5].map((D) => D.rpc('gm_registry')));
  const on = (r) => r.commands.filter((c) => c.state === 'on').length;
  ok('data: the stand-in server lists as the SQL does (player 7, GM 40 run, admin 157 / 69)', r0.commands.length === 7 && on(r3) === 40 && r5.commands.length === 157 && on(r5) === 69, [r0.commands.length, on(r3), r5.commands.length, on(r5)]);
  ok('data: the client never grants: no role in registry.js or index.js is written anywhere', !/setStaffRole|is_admin\s*=|role\s*=\s*'(gm|admin)'/.test(readFileSync(path.join(ROOT, 'js/online/gmcmd/index.js'), 'utf8') + readFileSync(path.join(ROOT, 'js/online/gmcmd/panel.js'), 'utf8')));
}

// ================================================================== game
if (want('game')) {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await sleep(800);
  const PWM = await import(PW), chromium = PWM.chromium || PWM.default?.chromium;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    await page.goto(`http://127.0.0.1:${PORT}/index.html?mode=online&play=1&lang=en&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&gfx=low`, { timeout: 300000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
    await sleep(1500);
    // the stand-ins: a realtime layer whose rpc is the stand-in server, and the real chat on it
    await page.evaluate(async () => {
      const C = await import('/js/online/chat.js'), I = await import('/js/online/gmcmd/index.js'), Dv = await import('/js/online/gmcmd/dev.js');
      const subs = new Map();
      const D = Dv.devGmServer({ level: 0, installed: false, me: { id: 'me', name: 'Phaidra' }, players: [{ id: 'q1', name: 'Dolon' }, { id: 's1', name: 'Arete', staff: true }] });
      const rt = { status: 'on', rpc: (f, a) => D.rpc(f, a), meId: () => 'me', me: () => ({ zone: 'elaia' }),
        on(topic, fn) { let s = subs.get(topic); if (!s) subs.set(topic, (s = new Set())); s.add(fn); return () => s.delete(fn); },
        deliver(topic, m, event) { for (const fn of subs.get(topic) || []) fn(m, { event, topic, signed: false }); } };
      const chat = C.createChat(__g, rt, null, {});
      const G = I.installGmCommands(__g, chat, rt, {});
      window.__T = { D, rt, chat, G, last: (n = 1) => chat.lines().slice(-n).map((l) => l.text) };
    });
    const T = (fn, arg) => page.evaluate(fn, arg);
    // (clicks and typing go through the page itself: under the software renderer a real mouse click can wait on a frame for long)
    const click = (sel) => T((q) => document.querySelector(q).click(), sel);
    const fill = (sel, v) => T(([q, v]) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
    const shot = async (f) => { const b = await page.locator('#gmcmd').boundingBox(); if (b) await page.screenshot({ path: SHOTS + f, clip: b, timeout: 60000 }); };
    const send = (line) => T(async (l) => { await __T.chat.send(l); await new Promise((r) => setTimeout(r, 120)); return __T.chat.lines().slice(-4).map((x) => x.text); }, line);

    // ---- the server part missing
    await send('/cmd'); await sleep(300);
    const ni = await T(() => ({ win: !!document.getElementById('gmcmd'), text: document.querySelector('#gmcmd .gmmain')?.textContent || '' }));
    ok('game: not installed: /cmd opens and says the server part is not installed', ni.win && /not installed/.test(ni.text), ni);
    const un = await send('/notice hello');
    ok('game: not installed: a new command gets the chat\'s usual "No such command"', /No such command/.test(un.at(-1)), un);
    const sp = await send('/specialevent');
    ok('game: not installed: /specialevent says the server part is missing (nothing starts)', /needs the server part/.test(sp.at(-1)), sp);
    await T(() => __T.G.panel.close());

    // ---- a player
    await T(() => { __T.D.installed = true; __T.D.level = 0; });
    await send('/cmd'); await sleep(300);
    const pl = await T(() => ({ rows: [...document.querySelectorAll('#gmcmd .gmrow .gmname')].map((e) => e.textContent), sub: document.querySelector('#gmcmd .whead .sub').textContent, sw: !document.querySelector('#gmcmd .gmoff').hidden, cats: [...document.querySelectorAll('#gmcmd .gmcat')].map((e) => e.textContent) }));
    ok('game: a player sees the 7 player commands, no unavailable switch', pl.rows.length === 7 && pl.rows[0] === '/cmd' && /7 available · Your role: Player/.test(pl.sub) && !pl.sw, pl);
    if (SHOTS) await shot('gm157_player.png');
    const fb = await send('/spawn obFieldRat');
    ok('game: a player asking for /spawn: the private refusal, nothing spawned', /unavailable or insufficient permissions/.test(fb.at(-1)), fb);
    await T(() => __T.G.panel.close());

    // ---- an admin
    await T(() => { __T.D.level = 5; });
    await send('/cmd'); await sleep(300);
    const ad = await T(() => ({ n: document.querySelectorAll('#gmcmd .gmrow').length, sub: document.querySelector('#gmcmd .whead .sub').textContent, sw: !document.querySelector('#gmcmd .gmoff').hidden, pager: document.querySelector('#gmcmd .gmpager span').textContent }));
    ok('game: an admin: 69 available, 8 a page, the unavailable switch', ad.n === 8 && /69 available · Your role: Admin/.test(ad.sub) && ad.sw && /Page 1 of 9 · 69/.test(ad.pager), ad);
    await click('#gmcmd .gmoff input'); await sleep(150);
    const all = await T(() => ({ all: document.querySelector('#gmcmd .gmcat small').textContent, cats: [...document.querySelectorAll('#gmcmd .gmcat')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()) }));
    ok('game: with the switch: all 157 in 9 categories', all.all === '157' && all.cats.length === 10 && all.cats.includes('Moderation18'), all);
    await click('#gmcmd .gmcat[data-v="moderation"]'); await sleep(150);
    const mod = await T(() => [...document.querySelectorAll('#gmcmd .gmrow')].map((e) => e.querySelector('.gmname').textContent + (e.querySelector('.gmbang') ? '!' : '') + '|' + [...e.querySelectorAll('.gmtag')].map((x) => x.textContent).join(',')));
    ok('game: Moderation: /ban first with its "!", /jail marked "Not in this game"', mod[0] === '/ban!|GM' && mod.some((x) => x === '/jail|Not in this game,GM'), mod);
    if (SHOTS) await shot('gm157_cmd.png');
    await fill('#gmcmd .gmq', 'boss'); await sleep(150);
    const se = await T(() => [...document.querySelectorAll('#gmcmd .gmrow .gmname')].map((e) => e.textContent));
    ok('game: search "boss" finds the boss commands (names and descriptions; gmcmds: the boss-spoils events too)', se.includes('/zakum') && se.includes('/startevent'), se);
    await fill('#gmcmd .gmq', ''); await click('#gmcmd .gmcat[data-v="moderation"]'); await click('#gmcmd .gmrow[data-v="ban"]'); await sleep(150);
    const det = await T(() => ({ warn: document.querySelector('#gmcmd .gmwarn')?.textContent, usage: document.querySelector('#gmcmd .gmcode code')?.textContent, ex: document.querySelectorAll('#gmcmd .gmcode').length, facts: document.querySelector('#gmcmd .gmfacts')?.textContent }));
    ok('game: the /ban page: the warning, the usage, 2 examples, the role it needs, confirmation', /Careful/.test(det.warn) && det.usage === '/ban <name> <minutes|perm> <reason>' && det.ex === 3 && /GM \(2: Moderator\)/.test(det.facts) && /Allowed for you/.test(det.facts) && /confirmation/.test(det.facts), det);
    if (SHOTS) await shot('gm157_detail.png');
    const c0 = await T(() => __T.D.calls.filter((c) => c[0] === 'gm_exec').length);
    await click('#gmcmd .gmdet > .gmbtn.go'); await sleep(200);
    const pre = await T(() => ({ v: document.querySelector('#rt-chat input').value, open: __T.chat.isOpen, calls: __T.D.calls.filter((c) => c[0] === 'gm_exec').length }));
    ok('game: "To chat" puts "/ban " in the chat line and sends nothing', pre.v === '/ban ' && pre.open && pre.calls === c0, pre);
    await T(() => { __T.chat.close(); __T.G.panel.close(); });

    // ---- confirmation
    const p1 = T(() => __T.chat.send('/ban Dolon 60 spamming the chat')); p1.catch(() => {});
    await page.waitForFunction(() => !!document.querySelector('.gmconfirm'), null, { polling: 100, timeout: 15000 }).catch(async (e) => { console.log('NO DIALOG', await T(() => __T.last(4))); throw e; });
    const dlg = await T(() => ({ text: document.querySelector('.gmconfirm').textContent, focus: document.activeElement?.dataset?.a }));
    ok('game: /ban: a dialog with the server\'s preview, Cancel is the default', /Dolon/.test(dlg.text) && /spamming the chat/.test(dlg.text) && dlg.focus === 'no', dlg);
    await click('.gmconfirm [data-a="no"]'); await p1;
    const can = await T(() => ({ bans: __T.D.bans.length, line: __T.last()[0] }));
    ok('game: Cancel: nothing banned', can.bans === 0 && /Cancelled/.test(can.line), can);
    const p2 = T(() => __T.chat.send('/ban Dolon 60 spamming the chat'));
    await page.waitForFunction(() => !!document.querySelector('.gmconfirm'), null, { polling: 100, timeout: 15000 }); await click('.gmconfirm [data-a="yes"]'); await p2; await sleep(100);
    const yes = await T(() => ({ bans: __T.D.bans, line: __T.last()[0], nonce: __T.D.calls.filter((c) => c[0] === 'gm_exec').at(-1)[1].p_nonce }));
    ok('game: Run it: the same line with the server\'s nonce, banned', yes.bans.length === 1 && /Dolon is banned: 60 minutes/.test(yes.line) && !!yes.nonce, yes);

    // ---- grants, idempotency
    const gi = await T(async () => {
      const c0 = __g.hero.count('exp_potion');
      await __T.chat.send('/item exp_potion 2'); await new Promise((r) => setTimeout(r, 100));
      const call = __T.D.calls.filter((c) => c[0] === 'gm_exec').at(-1)[1];
      const c1 = __g.hero.count('exp_potion');
      __T.rt.deliver('player:me', { k: 'give', item: 'exp_potion', n: 2, g: __T.D.grants, by: 'Arete' }, 'gm_cmd'); // (the same grant told twice)
      const c2 = __g.hero.count('exp_potion');
      await __T.chat.send('/givedrachma 5');
      const k2 = __T.D.calls.filter((c) => c[0] === 'gm_exec').at(-1)[1].p_idem;
      return { idem: call.p_idem, k2, c0, c1, c2, line: __T.last()[0] };
    });
    ok('game: /item to oneself: an idempotency key goes with it, the satchel gets it once (not again from the server\'s message)', /^gm-[A-Za-z0-9]{8,}$/.test(gi.idem) && gi.c1 === gi.c0 + 2 && gi.c2 === gi.c1 && gi.k2 !== gi.idem, gi);

    // ---- what the page does
    const pg = await T(async () => {
      const e0 = __g.enemies.length; await __T.chat.send('/spawn obFieldRat 2'); const e1 = __g.enemies.filter((e) => e.gmSpawn && !e.dead).length;
      __g.hero.mp = 0; __g.hero.cds = { x: 5 }; await __T.chat.send('/recharge'); const rc = { mp: __g.hero.mp, cd: __g.hero.cds.x };
      await __T.chat.send('/hpmp 10 3'); const hp = { hp: __g.hero.hp, mp: __g.hero.mp };
      await __T.chat.send('/whereami'); const wh = __T.last()[0];
      const p0 = { x: __g.player.pos.x, z: __g.player.pos.z }; await __T.chat.send('/warp 500 300'); await new Promise((r) => setTimeout(r, 1500));
      return { e0, e1, rc, hp, wh, p0, p1: { x: __g.player.pos.x, z: __g.player.pos.z }, warp: __T.last()[0] };
    });
    ok('game: /spawn obFieldRat 2: two monsters beside her (they leave after 10 minutes)', pg.e1 === 2, pg);
    ok('game: /recharge: mana full, cooldowns cleared; /hpmp 10 3: clamped values', pg.rc.mp > 0 && pg.rc.cd === 0 && pg.hp.hp === 10 && pg.hp.mp === 3, pg);
    ok('game: /whereami names the place, the zone and the coordinates', /zone elaia · x -?\d+, z -?\d+/.test(pg.wh), pg.wh);
    ok('game: /warp 500 300: she stands near there, on land', Math.hypot(pg.p1.x - 500, pg.p1.z - 300) < 400 && Math.hypot(pg.p1.x - pg.p0.x, pg.p1.z - pg.p0.z) > 50 && /Warped to 500, 300/.test(pg.warp), pg);

    // ---- ignore, the server's notice and countdown
    const ig = await T(async () => {
      await __T.chat.send('/ignore Dolon');
      __T.rt.deliver('chat:global', { c: 'q1', n: 'Dolon', text: 'buy gold here', at: 1 }, 'msg');
      __T.rt.deliver('chat:global', { c: 's1', n: 'Arete', text: 'hello all', at: 2 }, 'msg');
      __T.rt.deliver('chat:global', { n: 'Arete', text: 'The gate opens at noon', at: 3 }, 'gm_notice');
      __T.rt.deliver('chat:global', { ends: Date.now() + 90000, secs: 90, label: 'Race' }, 'gm_timer');
      __T.rt.deliver('chat:global', { n: 'Mallory', text: 'fake notice', at: 4 }, 'gm_notice_x');
      await new Promise((r) => setTimeout(r, 400));
      const L = __T.chat.lines().map((l) => l.text);
      return { gold: L.some((x) => /buy gold/.test(x)), hello: L.some((x) => /hello all/.test(x)), notice: [...document.querySelectorAll('#rt-chat .gmnotice')].map((e) => e.textContent), timer: document.getElementById('gmtimer')?.textContent };
    });
    ok('game: an ignored player\'s line is not shown; others are', !ig.gold && ig.hello, ig);
    ok('game: the server\'s notice and countdown', ig.notice.length === 1 && /Notice · Arete: The gate opens at noon/.test(ig.notice[0]) && /^01:(2|3)\d/.test(ig.timer || ''), ig);

    // ---- gmcmds (Roy 19.11): a rate event (confirmed, then followed here), a zone's event elsewhere, /checkdmg, the big message
    const evr = await T(async () => {
      const wait = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); };
      const m0 = __g.expMult?.() || 1;
      const p = __T.chat.send('/startevent exp 2 30'); await wait(() => document.querySelector('.gmconfirm'));
      document.querySelector('.gmconfirm [data-a="yes"]').click(); await p; await new Promise((r) => setTimeout(r, 100));
      const started = __T.last()[0], mult = (__g.expMult?.() || 1) / m0, live = __T.G.events.live().length;
      __T.rt.deliver('chat:global', { k: 'end', events: [], kinds: ['exp'], n: 'Arete' }, 'gm_event');
      const after = (__g.expMult?.() || 1) / m0, ended = __T.last()[0];
      __T.rt.deliver('chat:global', { k: 'start', events: [{ id: 9, kind: 'drachma', x: 3, zone: 'nowhere', ends: Date.now() + 60000 }], kinds: ['drachma'], x: 3, minutes: 1, zone: 'nowhere', n: 'Arete' }, 'gm_event');
      const elsewhere = __T.G.events.mult('drachma');
      __T.rt.deliver('chat:global', { k: 'start', events: [{ id: 10, kind: 'drachma', x: 3, zone: 'elaia', ends: Date.now() + 60000 }], kinds: ['drachma'], x: 3, minutes: 1, zone: 'elaia', n: 'Arete' }, 'gm_event');
      const here = __T.G.events.mult('drachma');
      await __T.chat.send('/checkdmg'); const cd = __T.last()[0];
      __T.rt.deliver('chat:global', { n: 'Arete', text: 'Server restarts soon', big: true, at: 5 }, 'gm_notice');
      return { started, mult, live, after, ended, elsewhere, here, cd, big: [...document.querySelectorAll('#rt-chat .gmnotice')].length };
    });
    ok('game: /startevent exp 2 30 (the rate events; /specialevent is the special events\' list since specialevents, tests/specialevents.mjs): confirmed, announced, x2 on her EXP; the server\'s end takes it off', /Event started: EXP ×2 for 30 minutes/.test(evr.started) && evr.mult === 2 && evr.live === 1 && evr.after === 1 && /is over/.test(evr.ended), evr);
    ok('game: a zone\'s event counts only in that zone', evr.elsewhere === 1 && evr.here === 3, evr);
    ok('game: /checkdmg: her damage numbers; /servermessage\'s big notice shows in the chat', /weapon damage [\d.]+ · power [\d.]+ · crit \d+%/.test(evr.cd) && evr.big === 2, evr);
    await T(() => __T.rt.deliver('chat:global', { k: 'end', events: [], kinds: ['drachma'], n: 'Arete' }, 'gm_event'));

    // ---- Hebrew: the same layout
    await T(() => __T.G.panel.close());
    await page.evaluate(() => { localStorage.setItem('serpents-oath-lang', 'he'); });
    const he = await T(async () => {
      const I18 = await import('/js/i18n.js'); I18.setLang?.('he');
      await __T.G.panel.open(''); await new Promise((r) => setTimeout(r, 300));
      const s = document.querySelector('#gmcmd .gmside').getBoundingClientRect(), m = document.querySelector('#gmcmd .gmmain').getBoundingClientRect();
      return { title: document.querySelector('#gmcmd-t').textContent, sideLeft: s.left < m.left, lang: I18.LANG };
    });
    ok('game: Hebrew: the window in Hebrew, the categories still on the left (not mirrored)', (he.lang !== 'he' || he.title === 'פקודות') && he.sideLeft, he);
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally {
    await browser.close(); srv.kill();
  }
}
console.log(`GM157: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
