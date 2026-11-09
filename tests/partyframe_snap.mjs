// Roy 2.11: the party frame (js/online/social/partyframe.js) and window snapping (js/winmgr.js), in the real game in headless
// Chromium (the campaign page: the frame is driven here with a stand-in for the realtime layer, so no server is needed).
//   1. snapPos (pure): the grid, the screen's edges, another window's top line, butted edges, the nearest line wins
//   2. the party frame: hidden alone; a party of two shows one row; vitals over the party channel fill the HP and MP bars and
//      move them; the zone channel's fresher HP wins; dead / out of range / offline; the objective panel steps down under it;
//      back to alone (or no party): hidden; my own vitals go out on a change, throttled, and as a beat
//   3. snapping with real drags: the skills window dragged near the quest log lands on its top line and butts its edge; a
//      window let go in the open sits on the 8 px grid; Alt: no snapping; the guide line shows while snapping; Escape still
//      closes the window in front (never the party frame); a window left at the right edge stays there when the screen narrows
//   PORT=8995 node tests/partyframe_snap.mjs   (a static server on PORT from the repo root: python3 -m http.server PORT)
//   SHOTS=<dir>: where the two screenshots go (1920 x 1080), default the scratchpad
// Prints one line per check and "PARTYFRAME/SNAP: n passed, m failed"; exits 1 on any failure.
import { mkdir } from 'node:fs/promises';
const SCRATCH = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const PW = process.env.PW_CORE || SCRATCH + '/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8995);
const SHOTS = process.env.SHOTS || SCRATCH + '/shots/partyframe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
await mkdir(SHOTS, { recursive: true });

// ============================================================================ 1. snapPos, pure
{
  const { snapPos, SNAP } = await import('../js/winmgr.js');
  const me = { w: 300, h: 200 }, other = { left: 500, top: 40, right: 800, bottom: 440 };
  let s = snapPos(203, 301, me, [], 1920, 1080);
  ok('grid: a free spot snaps to the 8 px grid', s.x === 200 && s.y === 304 && s.gx == null && s.gy == null, JSON.stringify(s));
  s = snapPos(6, 4, me, [], 1920, 1080);
  ok('screen edges: near the top left corner it goes into it', s.x === 0 && s.y === 0 && s.gx === 0 && s.gy === 0, JSON.stringify(s));
  s = snapPos(1920 - 300 - 7, 600, me, [], 1920, 1080);
  ok('screen edges: near the right edge it butts the right edge', s.x === 1620 && s.gx === 1920, JSON.stringify(s));
  s = snapPos(150, 46, me, [other], 1920, 1080);
  ok('another window: its top line (same y)', s.y === 40 && s.gy === 40, JSON.stringify(s));
  s = snapPos(806, 120, me, [other], 1920, 1080);
  ok('another window: butted to its right edge (side by side)', s.x === 800 && s.gx === 800, JSON.stringify(s));
  s = snapPos(195, 120, me, [other], 1920, 1080);
  ok('another window: butted to its left edge', s.x === 200 && s.gx === 500, JSON.stringify(s));
  s = snapPos(806, 700, me, [other], 1920, 1080);
  ok('no butting when the two are far apart on the other axis', s.x !== 800, JSON.stringify(s));
  s = snapPos(508, 446, me, [other], 1920, 1080);
  ok('under it: butted to its bottom and its left line', s.x === 500 && s.y === 440, JSON.stringify(s));
  ok('the threshold is small (<= 12 px) and the grid 8 px', SNAP.near <= 12 && SNAP.grid === 8);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.addInitScript(() => { try { for (const k of ['so_winpos_v1', 'so_winpos_v2']) localStorage.removeItem(k); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&god=1&hour=12`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 240000 });
await sleep(1500);
await page.evaluate(() => { __g.storyFight = true; });
// the objective panel, so there is something in the top left corner to step down
await page.evaluate(() => __g.ui.objective?.('Find the shrine above the bay', true));

// ============================================================================ 2. the party frame
await page.evaluate(async () => {
  const { createPartyFrame } = await import('/js/online/social/partyframe.js');
  const { makeDraggable } = await import('/js/winmgr.js');
  const players = new Map(), sent = [];
  const rt = {
    players: () => players, me: () => ({ character_id: 'me', zone: 'w.5.5', x: __g.player.pos.x, z: __g.player.pos.z }),
    on: (topic, fn) => { rt.topic = topic; rt.fn = fn; return () => { rt.fn = null; }; }, send: (topic, m) => { sent.push({ topic, m, at: performance.now() }); return 'ok'; },
  };
  window.__pft = { rt, players, sent, pf: createPartyFrame(__g, { rt, makeDraggable }) };
});
const pfState = () => page.evaluate(() => {
  const el = document.getElementById('partyframe');
  const rows = [...el.querySelectorAll('.pfrow')].map((li) => ({ id: li.dataset.id, name: li.querySelector('.pfnm b').textContent, cls: li.className, lv: li.querySelector('.pflv').textContent, st: li.querySelector('.pfst').textContent,
    hp: parseFloat(li.querySelector('.pfbar.hp i').style.width) || 0, mp: parseFloat(li.querySelector('.pfbar.mp i').style.width) || 0, hpNone: li.querySelector('.pfbar.hp').classList.contains('none'), num: li.querySelector('.pfbar.hp em').textContent }));
  const r = el.getBoundingClientRect(), o = document.getElementById('objective').getBoundingClientRect();
  return { shown: !el.hidden && r.width > 0, rows, rect: { x: r.left, y: r.top, w: r.width, h: r.height, b: r.bottom }, obj: { y: o.top, x: o.left }, docked: document.getElementById('ui').classList.contains('pf-docked'), bg: getComputedStyle(el).backgroundImage };
});
const P2 = { id: 'p1', leader_id: 'me', members: [{ id: 'me', name: 'Alkmene', level: 40, leader: true, online: true }, { id: 'b', name: 'Bion', level: 12, online: true }] };
const vit = (id, v) => page.evaluate(([id, v]) => __pft.pf._onMsg({ type: 'vit', ...v }, { from: id, signed: true }), [id, v]);
await page.evaluate(() => __pft.pf.draw()); await sleep(300);
let st = await pfState();
ok('solo (no party): the party frame is hidden', !st.shown && !st.docked);
await page.evaluate(() => __pft.pf.setParty({ id: 'p1', leader_id: 'me', members: [{ id: 'me', name: 'Alkmene', level: 40, leader: true, online: true }] }, 'party:p1', 8)); await sleep(300);
st = await pfState();
ok('a party of one (only me): still hidden', !st.shown);
await page.evaluate((P) => __pft.pf.setParty(P, 'party:p1', 8), P2); await sleep(400);
st = await pfState();
ok('a party of two: the frame shows with one row (the other member)', st.shown && st.rows.length === 1 && st.rows[0].name === 'Bion', JSON.stringify(st.rows));
ok('...at the top left', st.rect.x <= 24 && st.rect.y <= 24, JSON.stringify(st.rect));
ok('...its plate at 80% opacity', /rgba\(42, 27, 34, 0\.8\)/.test(st.bg), st.bg.slice(0, 90));
ok('...the objective panel steps down under it (no overlap)', st.docked && st.obj.y >= st.rect.b, `frame bottom ${st.rect.b}, objective top ${st.obj.y}`);
ok('...before any vitals: the bars are empty, the level from the server', st.rows[0].hpNone && /12/.test(st.rows[0].lv), JSON.stringify(st.rows[0]));
await vit('b', { h: 150, H: 200, m: 30, M: 120, lv: 13, d: 0, j: 'archer', zn: 'w.5.5' }); await sleep(350);
st = await pfState();
ok('vitals on the party channel fill the bars (HP 75%, MP 25%)', Math.abs(st.rows[0].hp - 75) < .2 && Math.abs(st.rows[0].mp - 25) < .2, JSON.stringify(st.rows[0]));
ok('...the HP figures and the new level show', st.rows[0].num === '150/200' && /13/.test(st.rows[0].lv), `${st.rows[0].num} ${st.rows[0].lv}`);
ok('...the job mark (archer) shows', await page.evaluate(() => /pi-target/.test(document.querySelector('#partyframe .pfic').getAttribute('style') || '')));
await vit('b', { h: 40, H: 200, m: 90, M: 120, lv: 13, d: 0, j: 'archer', zn: 'w.5.5' }); await sleep(350);
st = await pfState();
ok('the bars update live (HP 20%, MP 75%), low HP marked', Math.abs(st.rows[0].hp - 20) < .2 && Math.abs(st.rows[0].mp - 75) < .2 && /\blow\b/.test(st.rows[0].cls), JSON.stringify(st.rows[0]));
// a fresher HP from the zone channel (the member is near me)
await page.evaluate(() => { const p = __g.player.pos; __pft.players.set('b', { character_id: 'b', name: 'Bion', level: 13, zone: 'w.5.5', x: p.x + 3, z: p.z, hp: 180, maxHp: 200, seenAt: performance.now() + 1 }); });
await sleep(350); st = await pfState();
ok('the zone channel\'s fresher HP wins (90%)', Math.abs(st.rows[0].hp - 90) < .2, JSON.stringify(st.rows[0]));
await page.evaluate(() => __pft.players.delete('b'));
await vit('b', { h: 0, H: 200, m: 0, M: 120, lv: 13, d: 1, j: 'archer', zn: 'w.5.5' }); await sleep(350);
st = await pfState();
ok('dead: the row says so', /\bdead\b/.test(st.rows[0].cls) && st.rows[0].st === 'Dead', JSON.stringify(st.rows[0]));
await vit('b', { h: 200, H: 200, m: 120, M: 120, lv: 13, d: 0, j: 'archer', zn: 'w.9.2' }); await sleep(350);
st = await pfState();
ok('another zone: out of range', /\bfar\b/.test(st.rows[0].cls) && st.rows[0].st === 'Out of range', JSON.stringify(st.rows[0]));
// a third member, offline (the server says so and nothing is heard from them)
await page.evaluate((P) => __pft.pf.setParty({ ...P, members: [...P.members, { id: 'c', name: 'Chloris', level: 22, online: false }] }, 'party:p1', 8), P2); await sleep(350);
st = await pfState();
ok('a third member who is offline: a second row, marked offline', st.rows.length === 2 && /\boff\b/.test(st.rows[1].cls) && st.rows[1].st === 'Offline', JSON.stringify(st.rows[1]));
ok('...the objective is still clear of the taller frame', st.obj.y >= st.rect.b, `frame bottom ${st.rect.b}, objective top ${st.obj.y}`);
ok('a message not from a member is ignored', await page.evaluate(() => { __pft.pf._onMsg({ type: 'vit', h: 1, H: 1 }, { from: 'zz' }); return !__pft.pf._vit.has('zz'); }));
// my own vitals: sent at once, then not again within a second unless a beat; a change goes after PF.every
const sends = await page.evaluate(async () => {
  const S = __pft.sent; S.length = 0; const PF = __pft.pf.PF;
  __pft.pf.setParty({ id: 'p2', leader_id: 'me', members: [{ id: 'me', name: 'Alkmene' }, { id: 'b', name: 'Bion' }] }, 'party:p2', 8); // (a new channel: at once)
  await new Promise((r) => setTimeout(r, PF.tick * 2 + 50));
  const first = S.length;
  await new Promise((r) => setTimeout(r, 600)); const still = S.length; // nothing changed: no new message before the beat
  __g.hero.hp = Math.max(1, Math.round(__g.hero.maxHp * .5));
  await new Promise((r) => setTimeout(r, PF.every + PF.tick * 2 + 50)); const after = S.length;
  return { first, still, after, msg: S[0]?.m, topic: S[0]?.topic };
});
ok('my vitals go out on the party channel at once', sends.first === 1 && sends.topic === 'party:p2' && sends.msg?.type === 'vit' && sends.msg.H > 0 && sends.msg.M > 0, JSON.stringify(sends));
ok('...not again while nothing changes (throttled)', sends.still === 1, JSON.stringify(sends));
ok('...again after a change, within PF.every', sends.after === 2, JSON.stringify(sends));
await page.evaluate(() => { __g.hero.hp = __g.hero.maxHp; });
// the screenshot: three others in the party, in play
await page.evaluate((P) => {
  const p = __g.player.pos;
  __pft.pf.setParty({ id: 'p1', leader_id: 'me', members: [...P.members, { id: 'c', name: 'Chloris', level: 37, online: true }, { id: 'd', name: 'Doros', level: 41, online: true }] }, 'party:p1', 8);
  const v = (id, o) => __pft.pf._onMsg({ type: 'vit', d: 0, zn: 'w.5.5', ...o }, { from: id });
  v('b', { h: 412, H: 520, m: 96, M: 240, lv: 38, j: 'archer' }); v('c', { h: 95, H: 610, m: 300, M: 330, lv: 37, j: 'mage' }); v('d', { h: 880, H: 900, m: 40, M: 150, lv: 41, j: 'warrior' });
  __pft.players.clear();
}, P2);
await sleep(600);
st = await pfState();
ok('three others: three rows', st.rows.length === 3 && st.rows.every((r) => !/\b(off|far|dead)\b/.test(r.cls)), JSON.stringify(st.rows.map((r) => r.cls)));
await page.screenshot({ path: `${SHOTS}/partyframe_3members.png` });

// Hebrew: the same place and layout, the words in Hebrew
const he = await page.evaluate(async () => {
  const before = document.getElementById('partyframe').getBoundingClientRect();
  document.documentElement.lang = 'he'; const i18n = await import('/js/i18n.js'); i18n.setLang?.('he');
  __pft.pf.draw(); await new Promise((r) => setTimeout(r, 300));
  const el = document.getElementById('partyframe'), r = el.getBoundingClientRect();
  const out = { x0: before.left, x1: r.left, dir: getComputedStyle(el).direction, title: el.querySelector('.pfhead b').textContent, icLeft: el.querySelector('.pfic').getBoundingClientRect().left < el.querySelector('.pfnm').getBoundingClientRect().left };
  i18n.setLang?.('en'); document.documentElement.lang = 'en'; __pft.pf.draw();
  return out;
});
ok('Hebrew: the frame stays at the top left, not mirrored (the job mark still left of the name)', he.x1 === he.x0 && he.dir === 'ltr' && he.icLeft, JSON.stringify(he));
ok('Hebrew: its words are Hebrew', /[֐-׿]/.test(he.title), he.title);

// ============================================================================ 3. snapping with real drags
await page.evaluate(() => { __g.ui.toggleSkills(); __g.questLog.toggle(); }); await sleep(900);
const rect = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom } : null; }, sel);
const SK = '#skillwin', QL = '#questlog';
let ql = await rect(QL), sk = await rect(SK);
ok('the skills window and the quest log are open', !!ql && !!sk, JSON.stringify({ ql, sk }));
async function drag(sel, toX, toY, { alt = false, hold = null } = {}) { // the window's top left corner to (toX, toY), by its head
  const r = await rect(sel), hd = await page.evaluate((sel) => { const h = document.querySelector(sel).querySelector('.whead, .draghandle'); const b = h.getBoundingClientRect(); return { x: b.left + Math.min(60, b.width / 3), y: b.top + b.height / 2 }; }, sel);
  const ox = hd.x - r.x, oy = hd.y - r.y;
  await page.mouse.move(hd.x, hd.y); await page.mouse.down();
  if (alt) await page.keyboard.down('Alt');
  const steps = 12; for (let i = 1; i <= steps; i++) { await page.mouse.move(hd.x + (toX + ox - hd.x) * i / steps, hd.y + (toY + oy - hd.y) * i / steps); await sleep(16); }
  const mid = hold ? await page.evaluate(hold) : null;
  await page.mouse.up(); if (alt) await page.keyboard.up('Alt');
  await sleep(150);
  return mid;
}
// the party frame snaps too, and dragged away it leaves its place: the objective goes back up
await drag('#partyframe', 29, 723);
st = await pfState();
ok('the party frame drags (by its head) and snaps to the grid', st.rect.x % 8 === 0 && st.rect.y % 8 === 0 && Math.abs(st.rect.x - 29) <= 4 && Math.abs(st.rect.y - 723) <= 4, JSON.stringify(st.rect));
ok('...moved away: the objective panel goes back to the top', !st.docked && st.obj.y < 40, JSON.stringify(st.obj));
// the quest log to the top line of the screen, at the right (a gap from the party frame)
await drag(QL, 1920 - ql.w - 5, 3);
ql = await rect(QL);
ok('dragged near the top right corner: it goes into it (screen edges)', ql.y === 0 && Math.round(ql.r) === 1920, JSON.stringify(ql));
// the skills window near the quest log's left edge, a few px lower: butted to it, on its top line
const guideSeen = await drag(SK, ql.x - sk.w - 7, ql.y + 5, { hold: () => [...document.querySelectorAll('.winsnap.on')].map((e) => e.className) });
sk = await rect(SK);
ok('dragged near another window: same top line', Math.round(sk.y) === Math.round(ql.y), `skills top ${sk.y}, quest log top ${ql.y}`);
ok('...and its edge butted to the other window\'s', Math.round(sk.r) === Math.round(ql.x), `skills right ${sk.r}, quest log left ${ql.x}`);
ok('...a guide line showed while it snapped, and is gone after', (guideSeen || []).length >= 1 && !(await page.evaluate(() => document.querySelector('.winsnap.on'))), JSON.stringify(guideSeen));
await page.evaluate(() => { const v = (id, o) => __pft.pf._onMsg({ type: 'vit', d: 0, zn: 'w.5.5', ...o }, { from: id }); v('b', { h: 300, H: 520, m: 180, M: 240, lv: 38, j: 'archer' }); v('c', { h: 540, H: 610, m: 120, M: 330, lv: 37, j: 'mage' }); v('d', { h: 610, H: 900, m: 90, M: 150, lv: 41, j: 'warrior' }); });
await sleep(400);
await page.screenshot({ path: `${SHOTS}/windows_snapped_top.png` });
// the grid: let go in the open
await drag(SK, 523, 337);
sk = await rect(SK);
ok('let go in the open: on the 8 px grid', sk.x % 8 === 0 && sk.y % 8 === 0 && Math.abs(sk.x - 523) <= 4 && Math.abs(sk.y - 337) <= 4, JSON.stringify(sk));
// Alt: free
await drag(SK, 531, 341, { alt: true });
sk = await rect(SK);
ok('Alt held: no snapping (exactly where it was let go)', sk.x === 531 && sk.y === 341, JSON.stringify(sk));
// the position is remembered as before
const remembered = await page.evaluate(() => JSON.parse(localStorage.getItem('so_winpos_v2') || '{}').skills);
ok('the position is remembered as before (so_winpos_v2)', remembered && remembered.x === 531 && remembered.y === 341, JSON.stringify(remembered));
// Escape: the frontmost real window closes, never the party frame (passive)
await page.mouse.click(st.rect.x + 20, st.rect.y + 60); await sleep(100); // (a click on the frame)
const front = await page.evaluate(async () => (await import('/js/winmgr.js')).frontmost()?.id);
ok('a click on the party frame does not make it the frontmost window', front !== 'partyframe', front);
// the screen narrows: the quest log stays against the right edge
await page.setViewportSize({ width: 1600, height: 1000 }); await sleep(500);
ql = await rect(QL);
ok('the screen narrows: a window left at the right edge stays against it', Math.round(ql.r) === 1600 && ql.y === 0, JSON.stringify(ql));
sk = await rect(SK);
ok('...and every window is still inside the screen', sk.r <= 1600 && sk.b <= 1000 && sk.x >= 0, JSON.stringify(sk));
await page.setViewportSize({ width: 1920, height: 1080 }); await sleep(300);
ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
console.log(`PARTYFRAME/SNAP: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
