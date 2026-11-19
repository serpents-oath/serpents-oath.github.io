// The chat's channel picker (Roy 19.11: ALL / PARTY / GUILD / FRIENDS / WHISPER at the field's LEFT, ALL by default, a click
// opens the list; the list exactly the button's width) and where each channel's line goes: a real page (?mode=online, a dev
// start) and the real chat (js/online/chat.js) on a stand-in realtime layer and social state.
//   picker     Enter opens on ALL; the button left of the field, one width whatever is picked; the list opens above it, left-
//              aligned, exactly its width, every name fits; arrows + Enter, a click, Esc (only the list), Tab / Shift+Tab;
//              the channel kept across opening again; whisper prefills "/w <last name> " and leaving it takes that away
//   fallback   chat_group not deployed (404): party = a signed broadcast on party:<id> (a member's line shown, an unsigned or
//              stranger's dropped), guild / friends = a whisper to each online member, as before the server chat
//   server     chat_group deployed: party / guild / friends go through it (one call, its kind); a 'gchat' from the server on
//              my player:<id> shows with its tag; one that claims to be signed by a player is dropped; NOT_IN_PARTY / NO_ONE_ONLINE
//   LANGS=en,he,es (default)   PORT=9791 node tests/chat_channels.mjs   SHOT=/dir/ saves the closed / open crops
// Serves the worktree itself (python3 -m http.server PORT, stopped at the end). Prints one line per check and
// "CHAT CHANNELS: n passed, m failed"; exits 1 on any failure.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = +(process.env.PORT || 9791), SHOT = process.env.SHOT || '';
const PW = process.env.PW_CORE || process.env.PW || '/opt/node-tools/node_modules/playwright/index.js'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}  ${i === '' ? '' : JSON.stringify(i).slice(0, 400)}`); };
const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await sleep(800);
const PWM = await import(PW), chromium = PWM.chromium || PWM.default?.chromium;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const lang of (process.env.LANGS || 'en,he,es').split(',')) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mode=online&play=1&lang=${lang}&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&gfx=low`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(async () => {
    const C = await import('/js/online/chat.js');
    document.querySelectorAll('#rt-chat').forEach((e) => e.remove());
    const subs = new Map(), calls = [];
    const ST = { party: { id: '11111111-2222-3333-4444-555555555555', members: [{ id: 'me', name: 'Phaidra', online: true }, { id: 'p2', name: 'Dolon', online: true }] },
      guild: { id: 'g', members: [{ id: 'me', name: 'Phaidra', online: true }, { id: 'g1', name: 'Arete', online: true }, { id: 'g2', name: 'Kleon', online: false }, { id: 'g3', name: 'Ione', online: true }] },
      friends: [{ id: 'f1', name: 'Myrto', online: true }, { id: 'f2', name: 'Nikias', online: false }] };
    __g.social = { ...(__g.social || {}), state: () => ST, rt: __g.social?.rt || { on: () => () => {}, send: () => {} } };
    const rt = { status: 'on', meId: () => 'me', me: () => ({ zone: 'elaia', name: 'Phaidra' }),
      rpc: async (f, a) => { calls.push([f, a]);
        if (f === 'chat_group') {
          if (!window.__T.srv) throw Object.assign(new Error('UNEXPECTED: 404 PGRST202 Could not find the function'), { code: 'UNEXPECTED', status: 404, detail: '404 PGRST202 Could not find the function public.chat_group' });
          const e = window.__T.srvErr; if (e) throw Object.assign(new Error(e), { code: e });
          return { id: 'g' + calls.length, c: 'me', n: 'Phaidra', ch: a.p_kind, text: a.p_text, at: Date.now(), to: 2 };
        }
        if (f === 'whisper') { if (a.p_to_name === 'Nobody') { const e = new Error('x'); e.code = 'NO_SUCH_PLAYER'; throw e; } return { id: 'w' + calls.length, c: 'me', n: 'Phaidra', to_n: a.p_to_name, text: a.p_text, at: Date.now() }; } return { id: 'm', c: 'me', n: 'Phaidra', text: a.p_text, at: Date.now() }; },
      send: async (topic, payload, event) => { calls.push(['send', topic, payload, event]); return 'ok'; },
      on(topic, fn) { let s = subs.get(topic); if (!s) subs.set(topic, (s = new Set())); s.add(fn); return () => s.delete(fn); },
      deliver(topic, m, meta) { for (const fn of subs.get(topic) || []) fn(m, { topic, ...meta }); } };
    const chat = C.createChat(__g, rt, null, {});
    window.__T = { rt, chat, calls, ST, subs, srv: false, srvErr: null };
    setInterval(() => window.__T?.chat?.update(), 100);
  });
  const T = (fn, a) => page.evaluate(fn, a);
  const key = async (k) => { await page.keyboard.press(k); await sleep(200); };
  const st = () => T(() => ({ label: document.querySelector('.rt-chcur').textContent, ch: document.querySelector('.rt-entry').dataset.ch, val: document.querySelector('.rt-entry input').value, list: !document.querySelector('.rt-chans').hidden, open: __T.chat.isOpen, focus: document.activeElement === document.querySelector('.rt-entry input'), chan: __T.chat.channel }));
  const last = (n = 1) => T((n) => __T.chat.lines().slice(-n).map((l) => l.kind + ' | ' + l.text), n);
  await T(() => document.body.focus());
  await key('Enter');
  let s = await st();
  ok(`${lang}: Enter opens; default ALL`, s.open && s.chan === 'all' && s.ch === 'all' && s.focus, s);
  const geo = await T(() => { const b = document.querySelector('.rt-chan').getBoundingClientRect(), i = document.querySelector('.rt-entry input').getBoundingClientRect(), f = document.querySelector('.rt-entry').getBoundingClientRect(); return { b: b.left, bw: b.width, i: i.left, f: [f.left, f.width, f.height] }; });
  ok(`${lang}: button left of the field`, geo.b < geo.i, geo);
  if (SHOT) await page.screenshot({ path: SHOT + `closed_${lang}.png`, clip: { x: 0, y: 360, width: 640, height: 360 } });
  // click opens list
  await page.click('.rt-chan'); await sleep(100);
  s = await st(); ok(`${lang}: click opens list, focus stays in field`, s.list && s.focus, s);
  const items = await T(() => [...document.querySelectorAll('.rt-chans li')].map((l) => l.textContent));
  ok(`${lang}: list has 5 localized items`, items.length === 5, items);
  const lg = await T(() => { const l = document.querySelector('.rt-chans').getBoundingClientRect(), b = document.querySelector('.rt-chan').getBoundingClientRect(); return { lb: l.bottom, bt: b.top, ll: l.left, bl: b.left }; });
  ok(`${lang}: list opens above the button, same left`, lg.lb <= lg.bt && Math.abs(lg.ll - lg.bl) < 1, lg);
  const wd = await T(() => { const l = document.querySelector('.rt-chans'), b = document.querySelector('.rt-chan'); return { l: l.getBoundingClientRect().width, b: b.getBoundingClientRect().width, fit: [...l.children].every((li) => li.scrollWidth <= li.clientWidth) }; });
  ok(`${lang}: the list is exactly the button's width, every name fits`, Math.abs(wd.l - wd.b) < 0.5 && wd.fit, wd);
  const bw = await T(() => { const ws = []; for (const c of ['all', 'party', 'guild', 'friends']) { __T.chat.setChannel(c); ws.push(document.querySelector('.rt-chan').getBoundingClientRect().width); } __T.chat.setChannel('all'); document.querySelector('.rt-chan').click(); return ws; });
  ok(`${lang}: the button keeps one width whatever channel is picked`, bw.every((w) => Math.abs(w - bw[0]) < 0.5), bw);
  await key('ArrowDown'); // hi to party

  if (SHOT) await page.screenshot({ path: SHOT + `open_${lang}.png`, clip: { x: 0, y: 360, width: 640, height: 360 } });
  await key('Enter');
  s = await st(); ok(`${lang}: arrow+Enter picks PARTY, list closes, chat stays open`, s.chan === 'party' && !s.list && s.open && s.focus, s);
  await page.keyboard.type('hello party'); await key('Enter');
  await sleep(200);
  let c = await T(() => __T.calls.at(-1));
  ok(`${lang}: party line is a signed send on party:<id>, event chat`, c[0] === 'send' && c[1] === 'party:' + '11111111-2222-3333-4444-555555555555' && c[3] === 'chat' && c[2].text === 'hello party' && c[2].from === 'me', c);
  ok(`${lang}: party echo line`, /ch party mine/.test((await last())[0]) && /hello party/.test((await last())[0]), await last());
  // incoming party
  await T(() => { __T.rt.deliver('party:11111111-2222-3333-4444-555555555555', { type: 'chat', from: 'p2', text: 'hi from Dolon', at: 1 }, { event: 'chat', signed: true, from: 'p2' });
    __T.rt.deliver('party:11111111-2222-3333-4444-555555555555', { type: 'chat', from: 'p2', text: 'forged', at: 2 }, { event: 'chat', signed: false, from: null });
    __T.rt.deliver('party:11111111-2222-3333-4444-555555555555', { type: 'chat', from: 'zz', text: 'outsider', at: 3 }, { event: 'chat', signed: true, from: 'zz' }); });
  const L3 = await last(2);
  ok(`${lang}: party in: member shown under server name; unsigned / non-member dropped`, /Dolon: hi from Dolon/.test(L3.join()) && !/forged|outsider/.test(L3.join()), L3);
  // reopen: channel persists
  await key('Enter'); s = await st(); ok(`${lang}: reopen keeps PARTY`, s.open && s.chan === 'party', s);
  // Tab cycles
  await key('Tab'); s = await st(); ok(`${lang}: Tab -> GUILD`, s.chan === 'guild', s);
  await page.keyboard.type('guild hi'); await key('Enter'); await sleep(200);
  c = await T(() => __T.calls.filter((x) => x[0] === 'whisper').map((x) => x[1].p_to_name));
  ok(`${lang}: guild = whisper to each online member (not me, not offline)`, c.join() === 'Arete,Ione', c);
  ok(`${lang}: guild echo line`, /ch guild mine/.test((await last())[0]), await last());
  await key('Enter'); await key('Tab'); s = await st(); ok(`${lang}: Tab -> FRIENDS`, s.chan === 'friends', s);
  await page.keyboard.type('yo'); await key('Enter'); await sleep(200);
  c = await T(() => __T.calls.filter((x) => x[0] === 'whisper').map((x) => x[1].p_to_name).slice(2));
  ok(`${lang}: friends = whisper to online friends`, c.join() === 'Myrto', c);
  await T(() => __T.chat.send('/w Myrto first')); await sleep(150);
  await key('Enter'); await key('Tab'); s = await st(); ok(`${lang}: Tab -> WHISPER prefills /w <last target>`, s.chan === 'whisper' && /^\/w Myrto $/.test(s.val) && s.ch === 'whisper', s);
  await page.keyboard.type('psst'); await key('Enter'); await sleep(200);
  c = await T(() => __T.calls.at(-1)); ok(`${lang}: whisper sent to Myrto`, c[0] === 'whisper' && c[1].p_to_name === 'Myrto' && c[1].p_text === 'psst', c);
  await key('Enter'); s = await st(); ok(`${lang}: reopen in WHISPER prefills the name`, /^\/w Myrto $/.test(s.val), s);
  await key('Tab'); s = await st(); ok(`${lang}: Tab -> ALL removes the /w prefix`, s.chan === 'all' && s.val === '', s);
  await key('Shift+Tab'); s = await st(); ok(`${lang}: Shift+Tab -> WHISPER`, s.chan === 'whisper', s);
  await key('Shift+Tab'); await key('Shift+Tab'); await key('Shift+Tab'); await key('Shift+Tab'); s = await st(); ok(`${lang}: Shift+Tab x4 -> ALL`, s.chan === 'all', s);
  await page.keyboard.type('everyone'); await key('Enter'); await sleep(200);
  c = await T(() => __T.calls.at(-1)); ok(`${lang}: ALL -> chat_send global`, c[0] === 'chat_send' && c[1].p_channel === 'global', c);
  // escape with list open closes only list
  await key('Enter'); await page.click('.rt-chan'); await sleep(80); await key('Escape'); s = await st(); ok(`${lang}: Esc closes only the list`, s.open && !s.list, s);
  // click an item
  await page.click('.rt-chan'); await sleep(80); await page.click('.rt-chans li[data-ch="guild"]'); await sleep(80); s = await st(); ok(`${lang}: click item picks GUILD`, s.chan === 'guild' && !s.list && s.focus, s);
  // no party
  await T(() => { __T.ST.party = null; }); await T(() => __T.chat.setChannel('party')); await page.keyboard.type('x'); await key('Enter'); await sleep(150);
  ok(`${lang}: party with no party -> message`, /sys bad/.test((await last())[0]), await last());
  await key('Escape');
  // ---- the server's chat (chat_group deployed)
  await T(() => { __T.srv = true; __T.ST.party = { id: '11111111-2222-3333-4444-555555555555', members: [{ id: 'me', name: 'Phaidra' }, { id: 'p2', name: 'Dolon' }] }; __T.chat.setChannel('all'); });
  // (a fresh chat: the one above learned that chat_group is not there and keeps its fallback for the page's life)
  await T(async () => { const C = await import('/js/online/chat.js'); __T.chat.dispose(); __T.chat = C.createChat(__g, __T.rt, null, {}); });
  for (const kind of ['party', 'guild', 'friends']) {
    const r = await T(async (k) => { __T.calls.length = 0; __T.chat.setChannel(k); await __T.chat.send('to ' + k); await new Promise((r) => setTimeout(r, 100)); return { calls: __T.calls.map((c) => [c[0], c[1]?.p_kind, c[1]?.p_text]), last: __T.chat.lines().at(-1) }; }, kind);
    ok(`${lang}: server: ${kind} = one chat_group call, echoed with its tag`, r.calls.length === 1 && r.calls[0][0] === 'chat_group' && r.calls[0][1] === kind && r.calls[0][2] === 'to ' + kind && new RegExp(`ch ${kind} mine`).test(r.last.kind), r);
  }
  const gin = await T(() => {
    const P = 'player:me';
    __T.rt.deliver(P, { id: 'x1', c: 'p9', n: 'Arete', ch: 'guild', text: 'guild news', at: 1 }, { event: 'gchat', signed: false, from: null });
    __T.rt.deliver(P, { id: 'x1', c: 'p9', n: 'Arete', ch: 'guild', text: 'guild news', at: 1 }, { event: 'gchat', signed: false, from: null });
    __T.rt.deliver(P, { id: 'x2', c: 'p8', n: 'Fake', ch: 'party', text: 'forged', at: 2 }, { event: 'gchat', signed: true, from: 'p8' });
    __T.rt.deliver(P, { id: 'x3', c: 'p7', n: 'Myrto', ch: 'friends', text: 'hi friend', at: 3 }, { event: 'gchat', signed: false, from: null });
    return __T.chat.lines().slice(-3).map((l) => l.kind + ' | ' + l.text);
  });
  ok(`${lang}: server: a gchat shows with its tag, once; one signed by a player is dropped`, /ch guild \| \[.+\] Arete: guild news/.test(gin[1]) && /ch friends \| \[.+\] Myrto: hi friend/.test(gin[2]) && !gin.join().includes('forged') && gin.filter((l) => l.includes('guild news')).length === 1, gin);
  const er = await T(async () => { const out = []; for (const [k, e] of [['party', 'NOT_IN_PARTY'], ['guild', 'NO_ONE_ONLINE'], ['friends', 'CHAT_RATE']]) { __T.srvErr = e; __T.chat.setChannel(k); await __T.chat.send('x'); await new Promise((r) => setTimeout(r, 60)); out.push(__T.chat.lines().at(-1)); } __T.srvErr = null; return out; });
  ok(`${lang}: server: its refusals show as the chat's own messages`, er.every((l) => /sys bad/.test(l.kind)) && !er.some((l) => /\(/.test(l.text)), er);
  await T(() => __T.chat.setChannel('all'));
  await ctx.close();
  }
} finally { await browser.close(); srv.kill(); }
console.log(`CHAT CHANNELS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
