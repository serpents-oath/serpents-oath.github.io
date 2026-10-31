// BETA ONLINE Phases C and D in the real game: the sanctuary (character select) and character creation, against a local
// Supabase stand-in (server/supabase/test/stack.mjs, with every migration), in headless Chromium, by keys and by mouse:
//   1. the sanctuary (Roy 26.10 18:50 redesign; select v2, Roy 27.10): the harbour and the big temple (no Val, no list on
//      the side), the heroes in its five places with their names over them, a "+" in each empty place, Enter world by the
//      chosen one (the last played chosen: on a new device the one the server saved last; tests/select_v2.mjs has more)
//   2. choosing (arrows, clicks), moving (Shift+arrows; saved on the server), deleting (from the bottom bar: mark, Continue,
//      the typed name, then the button held for two seconds: a click or a short press does nothing)
//   3. creating: the rows by keys and clicks (the hair colour among them), the name check (taken, invalid, available), the
//      confirmation, the picture (160 x 320, stored on the server), back with Esc; one floating window on the right in every
//      language, the hero on the left in the temple brought closer (uilang, Roy 27.10)
//   4. entering the world: a hamlet near Elaia, no skills, the chosen weapon, the world clock's hour; leaving saves and
//      paints the picture again
//   5. Hebrew (laid out as in English, Roy 31.10) and Spanish; the campaign's saves untouched throughout
//   node tests/online_cd.mjs        (starts its own static server on PORT, default 8996, and the docker stack)
// Prints one line per check and "ONLINE CD: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8996);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const s = await startStack({ log: (m) => console.log('[stack]', m) });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
async function newContext() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  return ctx;
}
const CAMPAIGN = {
  'serpents-oath-save-1': JSON.stringify({ v: 2, hero: { level: 9 }, story: { ch: 'ch1' }, t: 1700000000000 }),
  'serpents-oath-active': '1', 'serpents-oath-player': JSON.stringify({ music: false, keys: { up: 'w' }, t: 1 }),
};
const sameCampaign = (page) => page.evaluate((c) => Object.entries(c).every(([k, v]) => localStorage.getItem(k) === v), CAMPAIGN);

// the server, as the service (checks) and as a player (setup through the API, as the game would)
const H = { apikey: s.keys.publishable, 'content-type': 'application/json' };
const sql = (q) => s.psql(q, { user: 'supabase_admin' });
async function player(user, pass, chars = []) {
  const r = await (await fetch(s.url + '/auth/v1/signup', { method: 'POST', headers: H, body: JSON.stringify({ email: `${user.toLowerCase()}@${DOMAIN}`, password: pass, data: { username: user } }) })).json();
  for (const [name, look] of chars) {
    const c = await (await fetch(s.url + '/rest/v1/rpc/create_character', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + r.access_token }, body: JSON.stringify({ p_name: name, p_appearance: look }) })).json();
    if (!c?.id) throw new Error('setup: ' + JSON.stringify(c));
  }
}
const VAL = { body: 'f', hair: 'f_braids', hair_color: 'teal', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
const rect = (page, q) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; }, q);
// the creator's layout (uilang, Roy 27.10 07:30/07:41): one floating window on the RIGHT in every language (not a half-screen
// drawer), the hero on the LEFT, the temple brought closer (the stage zoomed through --cz)
const creatorLayout = (page) => page.evaluate(() => {
  const r = (q) => document.querySelector(q)?.getBoundingClientRect(), w = r('#title .cpanel'), h = r('#title .cstage'), st = document.querySelector('#title .hstage');
  return { right: w ? Math.round(innerWidth - w.right) : -1, width: w ? Math.round(w.width) : -1, top: w ? Math.round(w.top) : -1, hero: h ? Math.round(h.x + h.width / 2) : -1, left: w ? Math.round(w.left) : -1, zoom: !!st?.style.getPropertyValue('--cz') };
});
const layOk = (l) => l.right > 0 && l.right < 80 && l.width > 400 && l.width < 700 && l.top > 0 && l.hero > 0 && l.hero < l.left && l.zoom;
const place = (i) => `#title .splace[data-slot="${i}"]`;
const pngSize = (b64) => { const b = Buffer.from(b64 || '', 'base64'); return b.subarray(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20), b.length] : null; };

async function signIn(ctx, user, pass, q = 'lang=en&hour=21&still=1') {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`${GAME}?mode=online&${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#title.sanct .splace') || document.querySelector('#title form.login'), null, { timeout: 90000 });
  if (await page.$('#title form.login')) {
    await page.fill('#title input[name=username]', user); await page.fill('#title input[name=password]', pass); await page.keyboard.press('Enter');
  }
  await page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(400);
  return { page, errors };
}
const view = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('#title .splace')];
  return {
    rows: rows.map((r) => (r.classList.contains('empty') ? '' : document.querySelector(`#title .swin[data-slot="${r.dataset.slot}"] bdi`)?.textContent || '?')),
    sel: rows.findIndex((r) => r.getAttribute('aria-checked') === 'true'),
    focus: document.activeElement?.dataset?.a || document.activeElement?.name || (document.activeElement?.classList.contains('splace') ? 'place' + document.activeElement.dataset.slot : document.activeElement?.className || ''),
    note: document.querySelector('#title .snote')?.textContent || '',
    text: document.querySelector('#title .scene')?.innerText || '',
    modal: !!document.querySelector('#title .modal'),
    kill: document.querySelector('#title .mb.kill')?.disabled,
    creator: !!document.querySelector('#title .cpanel'),
    acts: [...document.querySelectorAll('#title .hacts [data-a]')].map((b) => b.dataset.a).join(),
  };
});
const slotsOnServer = (user) => sql(`select string_agg(c.name || ':' || c.slot, ',' order by c.slot) from public.characters c join public.profiles p on p.id = c.account_id where p.username_norm = '${user}'`);

await player('Hera', 'hera-pass-123', [
  ['Ariadne', VAL],
  ['Leon', { body: 'm', hair: 'm_curls', skin: 'skin_3', outfit: 'm_dark_chiton', weapon: 'axe' }],
  ['Thalia', { body: 'f', hair: 'f_loose', hair_color: 'white', skin: 'skin_1', outfit: 'f_dark_dress', weapon: 'spear' }],
]);

try {
  const ctx = await newContext();
  { const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' }); await p0.evaluate((c) => { localStorage.clear(); for (const [k, v] of Object.entries(c)) localStorage.setItem(k, v); }, CAMPAIGN); await p0.close(); }

  // ============================================================== 1. the sanctuary
  {
    const { page, errors } = await signIn(ctx, 'Hera', 'hera-pass-123');
    let v = await view(page);
    ok('sanctuary: after sign-in, the five places with the three heroes in order, the one the server saved last (Thalia, made last) chosen and focused', v.rows.join() === 'Ariadne,Leon,Thalia,,' && v.sel === 2 && v.focus === 'place2', v.rows.join() + ' ' + v.focus);
    ok('sanctuary: "Your characters 3 / 5", the hour, no "Signed in as" (select v2)', /Your characters/.test(v.text) && /3\s*\/\s*5/.test(v.text) && !/Signed in as/.test(v.text) && /21:00/.test(v.text));
    await page.click(place(0)); await sleep(150); v = await view(page);
    ok('sanctuary: in the chosen hero\'s window: Enter world only (no arrows, no Delete: select v2)', v.acts === 'enter', v.acts);
    const scene = await page.evaluate(() => {
      const ink = (c) => { try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; } catch { return -1; } };
      return { sea: !!document.querySelector('#title.sanct canvas.sea'), temple: ink(document.querySelector('#title canvas.ktemple')), heroes: [...document.querySelectorAll('#title .heroes canvas')].map(ink), val: !!document.querySelector('#title.sanct .val, #title.sanct canvas.val'), size: [...document.querySelectorAll('#title .heroes canvas')].map((c) => c.width + 'x' + c.height)[0],
        list: !!document.querySelector('#title .srail, #title .slist, #title .srow'), plus: document.querySelectorAll('#title .splace.empty .splus').length };
    });
    ok('sanctuary: the harbour of the home screen, with the temple drawn over it, no Val and no list on the side', scene.sea && scene.temple > 5000 && !scene.val && !scene.list, JSON.stringify({ temple: scene.temple, val: scene.val, list: scene.list }));
    ok('sanctuary: the three heroes stand in their places, whole (head to feet), the two empty places are empty', scene.heroes.length === 5 && scene.heroes.slice(0, 3).every((n) => n > 400) && scene.heroes.slice(3).every((n) => n === 0), `${scene.size} ${scene.heroes.join()}`);
    ok('sanctuary: each empty place shows a "+"', scene.plus === 2);
    const geo = { p: await rect(page, place(0)), p1: await rect(page, place(1)), tag: await rect(page, '#title .swin[data-slot="0"]'), tag1: await rect(page, '#title .swin[data-slot="1"]'), go: await rect(page, '#title .hacts [data-a=enter]'), del: await rect(page, '#title .sfoot [data-a=delmode]'), set: await rect(page, '#title .sfoot [data-a=settings]') };
    ok('sanctuary: a window with the name and level over each hero, clear of the head', geo.tag && Math.abs(geo.tag.cx - geo.p.cx) < 4 && geo.tag.y + geo.tag.h <= geo.p.y && Math.abs(geo.tag1.cx - geo.p1.cx) < 4, JSON.stringify(geo.tag));
    ok('sanctuary: the places side by side, well apart (over 100 px)', geo.p1.cx - geo.p.cx > 100, String(geo.p1.cx - geo.p.cx));
    ok('sanctuary: Enter world in the window over the chosen hero', Math.abs(geo.go.cx - geo.p.cx) < 40 && geo.go.y + geo.go.h <= geo.p.y && geo.go.y > geo.tag.y, JSON.stringify(geo.go));
    ok('sanctuary: no buttons at the feet, no plates', !(await page.$('#title .stag, #title .hacts.feet, #title .hacts.plinth, #title .hacts.hbar')));
    ok('delete: in the bottom bar beside Settings (select v2), not by the hero', geo.del && geo.set && Math.abs(geo.del.cy - geo.set.cy) < 2 && geo.del.y > geo.p.y + geo.p.h - 60, JSON.stringify({ del: geo.del, set: geo.set }));
    // choosing
    await page.keyboard.press('ArrowRight'); await sleep(150);
    v = await view(page); ok('keys: Right chooses the next place', v.sel === 1 && v.focus === 'place1');
    await page.keyboard.press('ArrowLeft'); await sleep(150);
    v = await view(page); ok('keys: Left the one before', v.sel === 0);
    await page.keyboard.press('ArrowDown'); await sleep(100); const d1 = (await view(page)).focus;
    await page.keyboard.press('ArrowDown'); await sleep(100); const d2 = (await view(page)).focus;
    await page.keyboard.press('ArrowDown'); await sleep(100); const d3 = (await view(page)).focus;
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await sleep(100);
    ok('keys: Down goes to Enter world, then the bottom bar (Settings), and stays there; Up comes back to the hero', d1 === 'enter' && d2 === 'settings' && d3 === 'settings' && (await view(page)).focus === 'place0', [d1, d2, d3].join());
    await page.click(place(2)); await sleep(150);
    v = await view(page); ok('mouse: a click on a hero chooses it', v.sel === 2);
    await page.click('#title .swin[data-slot="1"]'); await sleep(150);
    v = await view(page); ok('mouse: a click on a hero\'s window chooses it too', v.sel === 1 && v.focus === 'place1', v.focus);
    await page.click(place(2)); await sleep(150);
    await page.click(place(3)); await sleep(150);
    v = await view(page); ok('mouse: a click on a "+" chooses the empty place (no buttons by it)', v.sel === 3 && v.acts === '', v.acts);
    await page.click(place(3)); await page.waitForSelector('#title .cpanel', { timeout: 15000 }); await sleep(200);
    await page.keyboard.press('Escape'); await sleep(300);
    ok('mouse: a second click on the "+" opens the creator there (Esc back)', !(await view(page)).creator && (await view(page)).sel === 3);
    await page.click(place(0)); await sleep(150);
    // moving
    await page.keyboard.press('Shift+ArrowRight');
    await page.waitForFunction(() => /Order saved/.test(document.querySelector('#title .snote')?.textContent || ''), null, { timeout: 15000 });
    v = await view(page);
    ok('keys: Shift+Right moves the hero one place along, and the server keeps the order', v.rows.join() === 'Leon,Ariadne,Thalia,,' && v.sel === 1 && slotsOnServer('hera') === 'Leon:0,Ariadne:1,Thalia:2', slotsOnServer('hera'));
    await page.keyboard.press('Shift+ArrowLeft');
    await page.waitForFunction(() => document.querySelector('#title .swin[data-slot="0"] bdi')?.textContent === 'Ariadne', null, { timeout: 15000 }); await sleep(600);
    ok('keys: Shift+Left moves it back (saved; no arrow buttons since select v2)', slotsOnServer('hera') === 'Ariadne:0,Leon:1,Thalia:2' && (await view(page)).focus === 'place0', slotsOnServer('hera'));
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(300);
    ok('reload: the session goes straight to the sanctuary, in the saved order', (await view(page)).rows.join() === 'Ariadne,Leon,Thalia,,');
    // deleting (select v2: from the bottom bar): mark, Continue; Esc keeps; the typed name; then the held button
    await page.click(place(1)); await page.keyboard.press('Delete'); await sleep(200);
    await page.keyboard.press('Enter'); await sleep(150); await page.click('#title [data-a=delgo]'); await sleep(200);
    v = await view(page);
    ok('delete: Del, Enter (marks Leon), Continue: the warning with the name field focused and the delete button locked', v.modal && v.focus === 'confirm' && v.kill === true);
    await page.keyboard.press('Escape'); await sleep(200); await page.keyboard.press('Escape'); await sleep(200);
    v = await view(page); ok('delete: Esc closes it (and Esc again leaves delete mode), nothing deleted', !v.modal && v.acts === 'enter' && v.rows[1] === 'Leon' && slotsOnServer('hera').includes('Leon'));
    await page.click('#title [data-a=delmode]'); await sleep(150); await page.click(place(2)); await sleep(150); await page.click('#title [data-a=delgo]'); await sleep(200);
    await page.keyboard.type('Thal'); await sleep(100);
    ok('delete: part of the name keeps it locked', (await view(page)).kill === true);
    await page.keyboard.press('Enter'); await sleep(200);
    v = await view(page); ok('delete: Enter with the wrong name says so, nothing deleted', v.modal && /does not match|exactly/i.test(await page.$eval('#title .modal .omsg', (e) => e.textContent)) && slotsOnServer('hera').includes('Thalia'));
    await page.fill('#title .modal input[name=confirm]', 'tHALIA'); await page.dispatchEvent('#title .modal input[name=confirm]', 'input'); await sleep(100);
    ok('delete: the whole name (any case) unlocks the button', (await view(page)).kill === false);
    await page.keyboard.press('Enter'); await sleep(300);
    v = await view(page);
    ok('delete: Enter in the field deletes nothing: it goes to the button, which has to be held', v.modal && v.focus === 'kill' && /hold the button/i.test(await page.$eval('#title .modal .omsg', (e) => e.textContent)) && slotsOnServer('hera').includes('Thalia'));
    await page.click('#title .mb.kill'); await sleep(800);
    ok('delete: a click on it does nothing', (await view(page)).modal && slotsOnServer('hera').includes('Thalia'));
    await page.keyboard.down('Enter'); await sleep(700); await page.keyboard.up('Enter'); await sleep(1800);
    ok('delete: a short press (under two seconds) does nothing', (await view(page)).modal && slotsOnServer('hera').includes('Thalia'));
    const kb = await rect(page, '#title .mb.kill');
    await page.mouse.move(kb.cx, kb.cy); await page.mouse.down(); await sleep(2400); await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector('#title .modal'), null, { timeout: 15000 }); await sleep(200);
    v = await view(page);
    ok('delete: held for two seconds: gone for good, on the server too, and said so', v.rows.join() === 'Ariadne,Leon,,,' && /Thalia has been deleted/.test(v.note) && slotsOnServer('hera') === 'Ariadne:0,Leon:1', slotsOnServer('hera'));
    ok('sanctuary: the pictures of the heroes without one were painted and stored (160 x 320)', (() => { const p = pngSize(sql(`select portrait_png from public.characters where name = 'Leon'`)); return p && p[0] === 160 && p[1] === 320; })());
    ok('sanctuary: no page errors', !errors.length, errors[0]?.slice(0, 200));
    ok('sanctuary: the campaign\'s saves are untouched', await sameCampaign(page));
    await page.close();
  }

  // ============================================================== 2. creating
  let made = null;
  {
    const { page, errors } = await signIn(ctx, 'Hera', 'hera-pass-123');
    await page.click(place(2)); await page.keyboard.press('Enter'); await page.waitForSelector('#title .cpanel', { timeout: 15000 }); await sleep(300);
    const cr = () => page.evaluate(() => ({
      rows: Object.fromEntries([...document.querySelectorAll('#title .crow')].map((r) => [r.dataset.row, r.querySelector('.chip.on')?.dataset.v])),
      focus: document.activeElement?.dataset?.row || document.activeElement?.dataset?.a || document.activeElement?.name || '',
      stat: document.querySelector('#title .nstat')?.textContent || '', create: document.querySelector('#title [data-a=create]')?.disabled,
      conf: !!document.querySelector('#title .cconf'), hair: [...document.querySelectorAll('#title .crow[data-row=hair] .chip')].map((c) => c.dataset.v).join(),
      colors: [...document.querySelectorAll('#title .crow[data-row=hair_color] .chip')].map((c) => c.dataset.v).join(),
      prev: (() => { const c = document.querySelector('#title .cstage canvas'); if (!c) return -1; try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; } catch { return -2; } })(),
    }));
    let c = await cr();
    ok('create: Enter on an empty place opens the creator, starting from Val\'s look, its first row focused', c.rows.body === 'f' && c.rows.hair === 'f_braids' && c.rows.hair_color === 'teal' && c.rows.weapon === 'sword' && c.focus === 'body', JSON.stringify(c.rows) + ' ' + c.focus);
    ok('create: a hair colour row of six, white among them', c.colors === 'teal,black,brown,auburn,blonde,white', c.colors);
    ok('create: the hero stands in the temple as a preview', c.prev > 400, String(c.prev));
    ok('create: Create is locked before a name is checked', c.create === true);
    let L = await creatorLayout(page);
    ok('create: one floating window on the right (not half the screen), the hero on the left, the temple brought closer', layOk(L), JSON.stringify(L));
    await page.keyboard.press('ArrowRight'); await sleep(200);
    c = await cr(); ok('keys: Right on the body row makes a man, with the men\'s hairstyles (and the men\'s default hair colour)', c.rows.body === 'm' && c.hair === 'm_crop,m_curls,m_locks' && c.rows.outfit === 'm_white_chiton' && c.rows.hair_color === 'black', JSON.stringify(c.rows));
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await sleep(150);
    c = await cr(); ok('keys: Down, then Right twice: the third hairstyle', c.focus === 'hair' && c.rows.hair === 'm_locks');
    const p0 = (await cr()).prev;
    await page.keyboard.press('ArrowDown'); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight'); await sleep(400);
    c = await cr(); ok('keys: Down to the hair colour, Right four times: white, on the hero too', c.focus === 'hair_color' && c.rows.hair_color === 'white' && c.prev > 400, JSON.stringify(c.rows));
    await page.click('#title .chip[data-row=hair_color][data-v=auburn]'); await sleep(200);
    c = await cr(); ok('mouse: a click picks auburn', c.rows.hair_color === 'auburn'); void p0;
    await page.click('#title .chip[data-row=skin][data-v=skin_3]'); await page.click('#title .chip[data-row=outfit][data-v=m_dark_chiton]'); await page.click('#title .chip[data-row=weapon][data-v=axe]'); await sleep(200);
    c = await cr(); ok('mouse: clicks pick the skin, the dark chiton and the axe', c.rows.skin === 'skin_3' && c.rows.outfit === 'm_dark_chiton' && c.rows.weapon === 'axe');
    await page.click('#title input[name=cname]'); await page.keyboard.type('Leon'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => /taken/i.test(document.querySelector('#title .nstat')?.textContent || ''), null, { timeout: 15000 });
    ok('name: a taken name (Enter in the field checks it)', (await cr()).create === true);
    await page.fill('#title input[name=cname]', ' ab'); await page.dispatchEvent('#title input[name=cname]', 'input'); await page.click('#title [data-a=check]');
    await page.waitForFunction(() => /Invalid/i.test(document.querySelector('#title .nstat')?.textContent || ''), null, { timeout: 15000 });
    c = await cr(); ok('name: an invalid one, with the rule it breaks', /Invalid name/.test(c.stat) && c.stat.length > 'Invalid name'.length + 8 && c.create === true, c.stat);
    await page.fill('#title input[name=cname]', 'Kastor'); await page.dispatchEvent('#title input[name=cname]', 'input'); await page.click('#title [data-a=check]');
    await page.waitForFunction(() => /available/i.test(document.querySelector('#title .nstat')?.textContent || ''), null, { timeout: 15000 });
    c = await cr(); ok('name: a free one: "Name available", and Create unlocks', c.create === false, c.stat);
    await page.fill('#title input[name=cname]', 'Kastorr'); await page.dispatchEvent('#title input[name=cname]', 'input'); await sleep(100);
    ok('name: editing it locks Create again until it is checked', (await cr()).create === true);
    await page.fill('#title input[name=cname]', 'Kastor'); await page.dispatchEvent('#title input[name=cname]', 'input'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#title [data-a=create]')?.disabled === false, null, { timeout: 15000 });
    await page.click('#title [data-a=create]'); await sleep(200);
    c = await cr(); ok('create: a confirmation first, Create focused in it', c.conf && c.focus === 'confirm');
    await page.keyboard.press('Escape'); await sleep(150);
    c = await cr(); ok('create: Esc goes back to the choices, nothing made', !c.conf && !slotsOnServer('hera').includes('Kastor'));
    await page.click('#title [data-a=create]'); await sleep(150); await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#title .cpanel') && document.querySelector('#title .swin[data-slot="2"] bdi')?.textContent === 'Kastor', null, { timeout: 60000 }); await sleep(300);
    const v = await view(page);
    ok('create: made, back in the sanctuary with Kastor chosen and a word of welcome', v.rows.join() === 'Ariadne,Leon,Kastor,,' && v.sel === 2 && /Kastor waits in the sanctuary/.test(v.note), v.note);
    made = JSON.parse(sql(`select json_build_object('id', id, 'a', appearance, 'p', portrait_png, 'at', portrait_at, 'skills', (select count(*) from public.character_skills k where k.character_id = c.id)) from public.characters c where name = 'Kastor'`));
    ok('create: on the server with the look chosen', made.a.body === 'm' && made.a.hair === 'm_locks' && made.a.hair_color === 'auburn' && made.a.skin === 'skin_3' && made.a.outfit === 'm_dark_chiton' && made.a.weapon === 'axe', JSON.stringify(made.a));
    ok('create: no skills (no Dash): only the basic attack', made.skills === 0);
    const ps = pngSize(made.p);
    ok(`picture: a full-body PNG, 160 x 320 (1:2), ${ps ? Math.round(ps[2] / 102.4) / 10 : '?'} KB, stored for the Hall of Fame`, ps && ps[0] === 160 && ps[1] === 320 && ps[2] <= 61440 && !!made.at, JSON.stringify(ps));
    // the creator's way back, and a full temple
    await page.click(place(3)); await page.keyboard.press('Enter'); await page.waitForSelector('#title .cpanel', { timeout: 15000 });
    await page.keyboard.press('Escape'); await sleep(300);
    ok('create: Esc in the creator goes back to the sanctuary', !(await view(page)).creator && (await view(page)).rows.length === 5);
    ok('create: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }

  // ============================================================== 3. into the world and back
  {
    const { page, errors } = await signIn(ctx, 'Hera', 'hera-pass-123', 'lang=en&still=1&nohow=1');
    await page.click(place(2)); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 }); await sleep(2500);
    const w = await page.evaluate(async () => {
      const g = __g;
      const el = (await import('./js/terrain.js')).PLACES.elaia;
      return { at: g.onlineSpawnAt, x: g.player.pos.x, z: g.player.pos.z, elaia: [el.x, el.z, el.r], skills: g.hero.skills, slots: g.hero.slots.filter(Boolean).length, weapon: g.hero.weapon, body: g.hero.gear.body,
        story: g.story.ch, char: g.onlineChar?.name, own: typeof g.heroRig === 'function' };
    });
    const dEl = Math.hypot(w.x - w.elaia[0], w.z - w.elaia[1]);
    ok(`world: a new character starts by ${w.at?.hamlet} (${Math.round(dEl)} m from Elaia: outside the town, near it)`, !!w.at?.hamlet && dEl > w.elaia[2] && dEl < 1500 && Math.hypot(w.x - w.at.x, w.z - w.at.z) < 2, JSON.stringify(w.at));
    ok('world: no skills, no Dash: only the basic attack', w.skills.length === 0 && w.slots === 0);
    ok('world: with the starter axe and the dark chiton, in its own body, past the story\'s prologue', w.weapon === 'village_axe' && w.body === 'dark_chiton' && w.own && w.char === 'Kastor' && w.story === 'ch1', JSON.stringify(w));
    const hourNow = await page.evaluate(async () => { const WC = await import('./js/online/worldclock.js'); const { online } = await import('./js/online/client.js'); const sec = await online.rpc('world_clock'); return { want: WC.hourAt(sec), sky: __g.world.sky.hour }; });
    const dh = Math.abs(((hourNow.want - hourNow.sky) % 24 + 36) % 24 - 12);
    ok('world: the sky shows the shared world clock\'s hour', dh < 1.5, JSON.stringify(hourNow));
    const before = sql(`select extract(epoch from portrait_at) from public.characters where name = 'Kastor'`);
    await page.keyboard.press('Escape'); await page.waitForSelector('#pause [data-a=quit]', { timeout: 20000 }); await sleep(300);
    await page.click('#pause [data-a=quit]');
    await page.waitForSelector('#title.sanct .splace', { timeout: 120000 }); await sleep(500);
    const after = JSON.parse(sql(`select json_build_object('pos', world -> 'pos', 'at', extract(epoch from portrait_at), 'p', portrait_png, 'rev', rev) from public.characters where name = 'Kastor'`));
    ok('leave: Back to title saves at once (the place it stood), and comes back to the sanctuary', Array.isArray(after.pos) && Math.hypot(after.pos[0] - w.x, after.pos[1] - w.z) < 20 && after.rev >= 1, JSON.stringify(after.pos));
    const ps = pngSize(after.p);
    ok('leave: the picture is painted again with what it wears now (160 x 320)', +after.at > +before && ps && ps[0] === 160 && ps[1] === 320, `${before} -> ${after.at}`);
    ok('world and back: the campaign\'s saves are untouched', await sameCampaign(page));
    ok('world and back: no page errors', !errors.length, errors[0]?.slice(0, 200));
    // a second visit starts where it left off
    await page.click(place(2)); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 }); await sleep(1000);
    const again = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, spawn: __g.onlineSpawnAt || null }));
    ok('world: the next visit starts where it left (not the spawn again)', Math.hypot(again.x - after.pos[0], again.z - after.pos[1]) < 20 && !again.spawn, JSON.stringify(again));
    await page.close();
  }

  // ============================================================== 4. Hebrew and Spanish
  {
    const { page, errors } = await signIn(ctx, 'Hera', 'hera-pass-123', 'lang=he&hour=10&still=1');
    let v = await view(page);
    ok('Hebrew: the sanctuary in Hebrew, laid out as in English, its lines right to left (no "מחוברים בתור"), the last played (Kastor) chosen', /הדמויות שלך/.test(v.text) && !/מחוברים בתור/.test(v.text) && /כניסה לעולם/.test(v.text) && v.sel === 2 && (await page.evaluate(() => document.documentElement.dir === 'ltr' && getComputedStyle(document.body).unicodeBidi === 'plaintext')));
    await page.keyboard.press('ArrowRight'); await sleep(150);
    v = await view(page); ok('Hebrew: Right is the next place, as in English (the temple is not mirrored, Roy 31.10)', v.sel === 3);
    const bx = [(await rect(page, place(0))).x, (await rect(page, place(1))).x];
    ok('Hebrew: the first place is on the left, as in English', bx[0] < bx[1], bx.join());
    await page.click(place(3)); await page.keyboard.press('Enter'); await page.waitForSelector('#title .cpanel', { timeout: 15000 }); await sleep(200);
    ok('Hebrew: the creator in Hebrew (gender-neutral: "המסע מתחיל")', /דמות חדשה/.test(await page.$eval('#title .cpanel', (e) => e.innerText)) && /המסע מתחיל/.test(await page.$eval('#title .cpanel', (e) => e.innerText)));
    { const L = await creatorLayout(page); ok('Hebrew: the creator\'s window stays on the right, the hero on the left (Roy 27.10 07:41)', layOk(L), JSON.stringify(L)); }
    await page.keyboard.press('Escape'); await sleep(200);
    ok('Hebrew: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
    const es = await signIn(ctx, 'Hera', 'hera-pass-123', 'lang=es&hour=10&still=1');
    v = await view(es.page);
    ok('Spanish: the sanctuary in Spanish', /Tus personajes/.test(v.text) && /Entrar al mundo/.test(v.text) && (await es.page.evaluate(() => document.documentElement.lang)) === 'es', v.text.slice(0, 80));
    await es.page.click('#title [data-a=signout]'); await es.page.waitForSelector('#title form.login', { timeout: 30000 }); await sleep(200);
    ok('Spanish: Sign out goes back to the sign-in, said in Spanish', /Sesión cerrada|cerrad/i.test(await es.page.$eval('#title .omsg', (e) => e.textContent)), await es.page.$eval('#title .omsg', (e) => e.textContent));
    ok('sign out: the campaign\'s saves are untouched', await sameCampaign(es.page));
    ok('Spanish: no page errors', !es.errors.length, es.errors[0]?.slice(0, 200));
    await es.page.close();
  }
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await s.stop(); srv.close();
}
console.log(`ONLINE CD: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
