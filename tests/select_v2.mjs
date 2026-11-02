// BETA ONLINE, select v2 (Roy 27.10 06:08, spec-2610.md last section): the character select screen, round 2, in the real
// game against a local Supabase stand-in (server/supabase/test/stack.mjs), in headless Chromium:
//   1. the last character played is chosen when it opens: on a new device the one the server saved last; after entering
//      the world with one, that one (back from the world, after a reload); no "Signed in as" on the screen
//   2. no arrows in the chosen hero's window, only Enter world; no Delete there; one key hint: Enter enters the world
//   3. every hero turned the same way (within a few degrees), each standing on its own plinth in its bay (empty bays too)
//   4. no frame round the chosen hero: the light is on its plinth (the temple canvas), a hovered plinth glows fainter
//   5. deleting from the bottom bar: Delete character (or the Delete key) marks heroes (click, Enter), Continue asks for
//      each in turn ("1 of 2"), the typed name and the held button still required; Keep leaves the marks; Esc leaves the mode
//   6. Enter enters the world; Hebrew laid out as in English (Roy 31.10), the same turn, the hint and the bar in Hebrew; the campaign untouched
//   node tests/select_v2.mjs     (PORT default 8997, the stack's ports from OB_PORT_BASE; SHOTS=<dir> saves screenshots)
// Prints one line per check and "SELECT V2: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8997);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const SHOTS = process.env.SHOTS || '';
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
  'serpents-oath-save-1': JSON.stringify({ v: 2, hero: { level: 12 }, story: { ch: 'ch2' }, t: 1700000000000 }),
  'serpents-oath-active': '1', 'serpents-oath-player': JSON.stringify({ music: false, t: 1 }),
};
const sameCampaign = (page) => page.evaluate((c) => Object.entries(c).every(([k, v]) => localStorage.getItem(k) === v), CAMPAIGN);
const H = { apikey: s.keys.publishable, 'content-type': 'application/json' };
const sql = (q) => s.psql(q, { user: 'supabase_admin' });
async function player(user, pass, chars = []) {
  const r = await (await fetch(s.url + '/auth/v1/signup', { method: 'POST', headers: H, body: JSON.stringify({ email: `${user.toLowerCase()}@${DOMAIN}`, password: pass, data: { username: user } }) })).json();
  for (const [name, look] of chars) {
    const c = await (await fetch(s.url + '/rest/v1/rpc/create_character', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + r.access_token }, body: JSON.stringify({ p_name: name, p_appearance: look }) })).json();
    if (!c?.id) throw new Error('setup: ' + JSON.stringify(c));
  }
  return r.user.id;
}
const place = (i) => `#title .splace[data-slot="${i}"]`;
async function signIn(ctx, user, pass, q = 'lang=en&hour=10&still=1') {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`${GAME}?mode=online&${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#title.sanct .splace') || document.querySelector('#title form.login'), null, { timeout: 90000 });
  if (await page.$('#title form.login')) {
    await page.fill('#title input[name=username]', user); await page.fill('#title input[name=password]', pass); await page.keyboard.press('Enter');
  }
  await page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(500);
  return { page, errors };
}
const view = (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('#title .splace')];
  const scene = document.querySelector('#title .scene');
  return {
    rows: rows.map((r) => (r.classList.contains('empty') ? '' : document.querySelector(`#title .swin[data-slot="${r.dataset.slot}"] bdi`)?.textContent || '?')),
    sel: rows.findIndex((r) => r.getAttribute('aria-checked') === 'true'),
    focus: document.activeElement?.dataset?.a || document.activeElement?.name || (document.activeElement?.classList.contains('splace') ? 'place' + document.activeElement.dataset.slot : document.activeElement?.className || ''),
    note: document.querySelector('#title .snote')?.textContent || '',
    text: scene?.innerText || '',
    modal: !!document.querySelector('#title .modal'), nof: document.querySelector('#title .modal .nof')?.textContent || '',
    kill: document.querySelector('#title .mb.kill')?.disabled,
    acts: [...document.querySelectorAll('#title .hacts [data-a]')].map((b) => b.dataset.a).join(),
    del: !!document.querySelector('#title .sfoot.dbar'), go: document.querySelector('#title [data-a=delgo]')?.disabled,
    marked: [...document.querySelectorAll('#title .splace.marked')].map((b) => +b.dataset.slot),
    foot: [...document.querySelectorAll('#title .sfoot [data-a]')].map((b) => b.dataset.a).join(),
    kbds: [...document.querySelectorAll('#title .scene kbd')].map((k) => k.textContent),
    hint: document.querySelector('#title .shint')?.textContent || '',
    yaws: [...document.querySelectorAll('#title .heroes canvas.hero')].map((c) => c.dataset.yaw ?? null),
    framed: rows.map((r) => getComputedStyle(r).boxShadow + '|' + getComputedStyle(r).outlineStyle + '|' + getComputedStyle(r).borderStyle),
  };
});
const slotsOnServer = (user) => sql(`select coalesce(string_agg(c.name || ':' || c.slot, ',' order by c.slot), '') from public.characters c join public.profiles p on p.id = c.account_id where p.username_norm = '${user}'`);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `select-v2-${name}.png`) }); };
// the temple canvas and the heroes, read in the page: each bay's plinth (an opaque stone pixel just under the soles), each
// hero's soles (its lowest opaque row) against the plinth's top, and the light on the plinths
const geometry = (page) => page.evaluate(async () => {
  const { LAYOUT } = await import('./js/online/sanctuary.js'), T = await import('./js/online/temple.js');
  const G = LAYOUT.geo, B = T.templeBox(G), tc = document.querySelector('#title canvas.ktemple'), tx = tc.getContext('2d');
  const px = (x, y) => tx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
  const lum = (d) => (d[0] * .3 + d[1] * .55 + d[2] * .15);
  const bays = [0, 1, 2, 3, 4].map((i) => {
    const bx = T.bayX(i, G), stone = px(bx - B.plinth.w / 2 + 3, B.stand + 3), floorL = px(bx - B.plinth.w / 2 - 6, B.stand + 3);
    // the ring of light: the plinth's top, a little off the middle (where no foot stands), against the same spot of a plinth with no light
    return { stone: stone[3], top: [...px(bx - B.plinth.w / 2 + 4, B.stand)].slice(0, 3), edge: lum(stone) - lum(floorL) };
  });
  const soles = [...document.querySelectorAll('#title .heroes canvas.hero')].map((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let low = -1;
    for (let y = c.height - 1; y >= 0 && low < 0; y--) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) { low = y; break; }
    if (low < 0) return null;
    const r = c.getBoundingClientRect(), stageK = r.height / c.height; // css px per canvas px (the stage is scaled to fit)
    const stage = document.querySelector('#title .hstage').getBoundingClientRect(), k = stage.height / 720;
    return ((r.top - stage.top) / k + (low + 1) * stageK / k) / 2; // in the temple's pixels (the stage is 2x)
  });
  return { stand: B.stand, sy: G.sy, bays, soles };
});
// how much light a plinth's top holds: how far its colour is from the same spot of an unlit plinth (ref)
const lightOn = (g, i, ref) => g.bays[i].top.reduce((a, c, k) => a + Math.abs(c - g.bays[ref].top[k]), 0);

const LOOKS = {
  Ariadne: { body: 'f', hair: 'f_braids', hair_color: 'teal', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' },
  Leon: { body: 'm', hair: 'm_curls', skin: 'skin_3', outfit: 'm_dark_chiton', weapon: 'axe' },
  Thalia: { body: 'f', hair: 'f_loose', hair_color: 'white', skin: 'skin_1', outfit: 'f_dark_dress', weapon: 'spear' },
  Kastor: { body: 'm', hair: 'm_locks', hair_color: 'auburn', skin: 'skin_2', outfit: 'm_white_chiton', weapon: 'spear' },
};
sql('update private.invite_config set required = false'); // (the invite gate, Phase v35: these test players sign up without a code)
await player('Selene', 'selene-pass-123', Object.entries(LOOKS));
// the server saved Leon last (as if he had just been played on another device)
sql(`update public.characters set updated_at = now() + interval '5 minutes' where name = 'Leon'`);

try {
  const ctx = await newContext();
  { const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' }); await p0.evaluate((c) => { localStorage.clear(); for (const [k, v] of Object.entries(c)) localStorage.setItem(k, v); }, CAMPAIGN); await p0.close(); }

  // ============================================================== 1-4. the screen
  {
    const { page, errors } = await signIn(ctx, 'Selene', 'selene-pass-123');
    let v = await view(page);
    ok('last played: on a new device, the one the server saved last (Leon) is chosen and focused', v.rows.join() === 'Ariadne,Leon,Thalia,Kastor,' && v.sel === 1 && v.focus === 'place1', `${v.rows.join()} sel ${v.sel} ${v.focus}`);
    ok('no "Signed in as" on the screen (the name only in Sign out\'s tooltip)', !/Signed in as|Logged in/i.test(v.text) && /Selene/.test(await page.$eval('#title [data-a=signout]', (b) => b.title)), v.text.slice(0, 60));
    ok('no arrows: the chosen hero\'s window holds Enter world only (no move buttons, no Delete)', v.acts === 'enter' && !(await page.$('#title [data-a=moveL], #title [data-a=moveR], #title .act.mv, #title .hacts [data-a=delete]')), v.acts);
    ok('(Roy 2.11) no key hint among the buttons: Enter world is in the hero\'s window only (no Choose / Move hints)', v.kbds.length === 0 && !v.hint && !/Choose|Move/.test(v.text), JSON.stringify(v.kbds) + ' ' + v.hint);
    ok('(Roy 2.11) the buttons: Create character, Settings, Delete character, Sign out; no + on the empty places', v.foot === 'create,settings,delmode,signout' && !(await page.$('#title .splus')) && /Delete character/.test(v.text), v.foot);
    const yaws = v.yaws.filter((y) => y != null).map(Number);
    ok('every hero is turned the same way (within 3 degrees), Thalia\'s turn', yaws.length === 4 && Math.max(...yaws) - Math.min(...yaws) < 3 * Math.PI / 180 && Math.abs(yaws[0] + .1) < .02, v.yaws.join());
    ok('no frame round the chosen hero (nor any place)', v.framed.every((f) => /^none\|none\|none$/.test(f)), v.framed[1]);
    const g = await geometry(page);
    ok('a plinth in each of the five bays, empty ones too (stone under where the soles stand, its edge against the floor)', g.bays.every((b) => b.stone === 255 && Math.abs(b.edge) > 4), JSON.stringify(g.bays.map((b) => [b.stone, Math.round(b.edge)])));
    ok('each hero stands on its plinth (soles at its top), raised above the temple floor', g.stand < g.sy - 10 && g.soles.slice(0, 4).every((y) => y != null && Math.abs(y - g.stand) <= 4) && g.soles[4] == null, `stand ${g.stand} sy ${g.sy} soles ${g.soles.map((y) => y && y.toFixed(1)).join()}`);
    ok('the chosen hero\'s plinth holds the light (the others none)', lightOn(g, 1, 0) > 30 && lightOn(g, 2, 0) < 4 && lightOn(g, 3, 0) < 4, [1, 2, 3, 4].map((i) => lightOn(g, i, 0)).join());
    await shot(page, 'en-day');
    await page.hover(place(3)); await sleep(300);
    const gh = await geometry(page);
    ok('hover: a fainter light on the hovered plinth (between the chosen one\'s and none)', lightOn(gh, 3, 0) > 8 && lightOn(gh, 3, 0) < lightOn(gh, 1, 0), [1, 2, 3].map((i) => lightOn(gh, i, 0)).join());
    await page.mouse.move(5, 5); await sleep(200);
    // keys: left / right choose, down goes to Enter world, then to the bar
    await page.click(place(0)); await sleep(150);
    await page.keyboard.press('ArrowRight'); await sleep(120);
    v = await view(page); ok('keys: Right chooses the next place', v.sel === 1 && v.focus === 'place1');
    await page.keyboard.press('ArrowDown'); await sleep(80); const d1 = (await view(page)).focus;
    await page.keyboard.press('ArrowDown'); await sleep(80); const d2 = (await view(page)).focus;
    await page.keyboard.press('ArrowRight'); await sleep(80); const d3 = (await view(page)).focus;
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await sleep(100);
    ok('keys: Down goes to Enter world, then to the buttons (Create character, Right: Settings); Up comes back', d1 === 'enter' && d2 === 'create' && d3 === 'settings' && (await view(page)).focus === 'place1', [d1, d2, d3].join());
    // Shift + an arrow still moves a hero (unadvertised), saved on the server
    await page.keyboard.press('Shift+ArrowRight');
    await page.waitForFunction(() => /Order saved/.test(document.querySelector('#title .snote')?.textContent || ''), null, { timeout: 15000 });
    await page.keyboard.press('Shift+ArrowLeft'); await sleep(900);
    ok('Shift+arrows still move a hero (no button for it), saved', slotsOnServer('selene') === 'Ariadne:0,Leon:1,Thalia:2,Kastor:3' && (await view(page)).sel === 1, slotsOnServer('selene'));
    ok('screen: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }

  // ============================================================== 5. deleting from the bottom bar
  {
    const { page, errors } = await signIn(ctx, 'Selene', 'selene-pass-123', 'lang=en&hour=21&still=1');
    await shot(page, 'en-night');
    await page.click(place(2)); await page.keyboard.press('Delete'); await sleep(200);
    let v = await view(page);
    ok('delete mode: the Delete key opens it in the bottom bar, nothing marked, Continue locked, no Enter world', v.del && v.marked.length === 0 && v.go === true && v.acts === '' && /Mark the characters to delete/.test(v.text), v.text.slice(-80));
    await page.keyboard.press('Escape'); await sleep(200);
    v = await view(page); ok('delete mode: Esc leaves it', !v.del && v.acts === 'enter');
    await page.click('#title [data-a=delmode]'); await sleep(200);
    await page.click(place(0)); await sleep(120); await page.click(place(1)); await sleep(120);
    await page.keyboard.press('Enter'); await sleep(120); await page.keyboard.press('Enter'); await sleep(120);
    await page.click(place(4), { force: true }); await sleep(120); // (an empty place says it cannot be marked: aria-disabled)
    v = await view(page);
    ok('delete mode: a click marks a hero, Enter toggles the chosen one, an empty place cannot be marked', JSON.stringify(v.marked) === '[0,1]' && v.go === false && /2 marked to delete/.test(v.text), JSON.stringify(v.marked));
    await page.click(place(4), { force: true }); await sleep(100); await page.hover(place(3)); await sleep(200);
    await shot(page, 'en-delete-mode');
    const gm = await geometry(page);
    const red = (i) => gm.bays[i].top[0] - gm.bays[i].top[1] - (gm.bays[2].top[0] - gm.bays[2].top[1]); // (against Thalia's: not marked, not chosen, not hovered)
    ok('delete mode: the marked plinths hold a red light', red(0) > 15 && red(1) > 15, [0, 1, 3, 4].map(red).join());
    await page.click('#title [data-a=delgo]'); await sleep(250);
    v = await view(page);
    ok('Continue: the warning for the first marked hero, "1 of 2", its name to type, the delete button locked', v.modal && /1 of 2/.test(v.nof) && v.focus === 'confirm' && v.kill === true && /Ariadne/.test(await page.$eval('#title .modal', (e) => e.innerText)));
    await page.keyboard.type('Ariadne'); await sleep(100); await page.keyboard.press('Enter'); await sleep(200);
    await shot(page, 'en-delete-confirm');
    await page.click('#title .mb.kill'); await sleep(700);
    ok('the name typed: a click on the button still does nothing (it has to be held)', (await view(page)).modal && slotsOnServer('selene').includes('Ariadne'));
    const kb = await page.$eval('#title .mb.kill', (b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.mouse.move(kb[0], kb[1]); await page.mouse.down(); await sleep(2400); await page.mouse.up();
    await page.waitForFunction(() => /2 of 2/.test(document.querySelector('#title .modal .nof')?.textContent || ''), null, { timeout: 15000 }); await sleep(200);
    v = await view(page);
    ok('held two seconds: Ariadne is gone (on the server too), and the window asks for the next, "2 of 2" (Leon)', !slotsOnServer('selene').includes('Ariadne') && /Leon/.test(await page.$eval('#title .modal', (e) => e.innerText)) && v.rows[0] === '', slotsOnServer('selene'));
    await page.keyboard.press('Escape'); await sleep(200);
    v = await view(page);
    ok('Keep (Esc): the window closes, delete mode stays with Leon still marked, nothing more deleted', !v.modal && v.del && JSON.stringify(v.marked) === '[1]' && slotsOnServer('selene').includes('Leon'), JSON.stringify(v.marked));
    await page.click('#title [data-a=delgo]'); await sleep(250);
    ok('Continue again: only Leon left to ask for (no "of")', (await view(page)).modal && !(await view(page)).nof);
    await page.keyboard.type('leon'); await sleep(100);
    await page.$eval('#title .mb.kill', (b) => b.focus()); await page.keyboard.down('Enter'); await sleep(2300); await page.keyboard.up('Enter');
    await page.waitForFunction(() => !document.querySelector('#title .modal'), null, { timeout: 15000 }); await sleep(250);
    v = await view(page);
    ok('Enter held two seconds: Leon is gone too, delete mode ends, said so', !v.del && v.rows.join() === ',,Thalia,Kastor,' && /Leon has been deleted/.test(v.note) && slotsOnServer('selene') === 'Thalia:2,Kastor:3', `${slotsOnServer('selene')} | ${v.note}`);
    ok('after deleting, a hero is chosen again (not an emptied place)', v.sel === 2 || v.sel === 3, String(v.sel));
    ok('delete: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }

  // ============================================================== 6. Enter enters the world; the last played; Hebrew
  {
    const { page, errors } = await signIn(ctx, 'Selene', 'selene-pass-123', 'lang=en&still=1&nohow=1');
    const uid = await page.evaluate(async () => (await import('./js/online/client.js')).online.user?.id);
    const kastor = sql(`select id from public.characters where name = 'Kastor'`);
    await page.click(place(3)); await sleep(150); await page.keyboard.press('Enter');
    const last = await page.evaluate((u) => localStorage.getItem('so-online-last-' + u), uid);
    ok('Enter on a hero: remembered as the last played on this device', last === kastor, last);
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 }); await sleep(1500);
    ok('Enter enters the world with that hero', (await page.evaluate(() => __g.onlineChar?.name)) === 'Kastor');
    await page.keyboard.press('Escape'); await page.waitForSelector('#pause [data-a=quit]', { timeout: 20000 }); await sleep(300);
    await page.click('#pause [data-a=quit]');
    await page.waitForSelector('#title.sanct .splace', { timeout: 120000 }); await sleep(600);
    ok('back from the world: the same hero is chosen', (await view(page)).sel === 3);
    await page.click(place(2)); await sleep(150);
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(500);
    ok('a reload: the last played (not the last clicked) is chosen', (await view(page)).sel === 3);
    ok('world and back: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
    // a new device: no memory of it here, so the one the server saved last (Kastor, saved on leaving the world)
    const ctx2 = await newContext();
    const b2 = await signIn(ctx2, 'Selene', 'selene-pass-123');
    ok('a new device: the one the server saved last (Kastor, saved on leaving)', (await view(b2.page)).sel === 3);
    await ctx2.close();
    // Hebrew
    const he = await signIn(ctx, 'Selene', 'selene-pass-123', 'lang=he&hour=10&still=1');
    const v = await view(he.page);
    ok('Hebrew: laid out as in English (Hebrew lines right to left), the same hero chosen, the hint and the bar in Hebrew, no "מחוברים בתור"', (await he.page.evaluate(() => document.documentElement.dir === 'ltr' && getComputedStyle(document.body).unicodeBidi === 'plaintext')) && v.sel === 3 && /כניסה לעולם/.test(v.text) && /מחיקת דמות/.test(v.text) && /יצירת דמות/.test(v.text) && !/מחוברים בתור/.test(v.text), v.hint);
    const yaws = v.yaws.filter((y) => y != null).map(Number);
    ok('Hebrew: every hero turned the same way as in English', yaws.length === 2 && yaws.every((y) => Math.abs(y + .1) < .02), v.yaws.join());
    const bx = [(await he.page.$eval(place(2), (e) => e.getBoundingClientRect().x)), (await he.page.$eval(place(3), (e) => e.getBoundingClientRect().x))];
    ok('Hebrew: the temple as in English (the first place on the left, Roy 31.10)', bx[0] < bx[1], bx.join());
    await shot(he.page, 'he-day');
    await he.page.click('#title [data-a=delmode]'); await sleep(200); await he.page.click(place(2)); await sleep(200);
    ok('Hebrew: delete mode in Hebrew', /מסומנות למחיקה/.test((await view(he.page)).text) && /המשך/.test((await view(he.page)).text));
    await shot(he.page, 'he-delete-mode');
    await he.page.keyboard.press('Escape'); await sleep(200);
    ok('Hebrew: no page errors', !he.errors.length, he.errors[0]?.slice(0, 200));
    ok('the campaign\'s saves are untouched', await sameCampaign(he.page));
    await he.page.close();
    const hn = await signIn(ctx, 'Selene', 'selene-pass-123', 'lang=he&hour=21&still=1');
    await shot(hn.page, 'he-night'); await hn.page.close();
  }
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await s.stop(); srv.close();
}
console.log(`SELECT V2: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
