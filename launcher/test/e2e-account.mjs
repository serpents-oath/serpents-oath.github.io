// The launcher's first page, the account (Roy 30.10), in the real launcher (Electron) against a fake Supabase Auth
// (fake-auth.mjs, real HTTP; SO_LAUNCHER_TEST_AUTH) and the "system browser" stood in by main's net.fetch
// (SO_LAUNCHER_FAKE_BROWSER): the form checks (empty fields, the age gate, the terms required), the Terms reader, register,
// log out, remember me across a restart (and off), Google with "finish your account", forgot password, and ONLINE
// handing the session to the game window (a small fake game reads window.soShell.session); and (Roy 31.10, the third cut)
// the three parts of the page: Val's cinematic behind the whole window, the sign-in card on the left (80% opaque, readable
// over the brightest scene), the crest and the name top right; the gender row (Male | Female exactly as wide as "Other"), and a project
// with "Confirm email" on: the code page after register and after signing in unconfirmed (wrong code, a new code after
// the countdown, back to sign in).
//   ELECTRON=... PLAYWRIGHT=... [SHOTS=<dir>] [SO_TEST_PORT=<p>] xvfb-run -a -s "-screen 0 1920x1080x24" node e2e-account.mjs
// SO_TEST_PORT: the mock release server listens on p, the fake Supabase on p+1, the sign-in return path on p+2..p+4
// (default: any free ports, and the launcher's own 47615-47617).
// Each check prints PASS/FAIL; exit code = failures. SHOTS: sign-in, register, terms, finish, forgot, confirm in en and he.
import fs from 'node:fs';
import path from 'node:path';
import { startWorld, publish, launch as launch0, waitFor as waitFor0, APP, addHercules, passHerculesNotice } from './e2e-harness.mjs';
import { tmpdir, testKeys } from './helpers.mjs';
import { FakeAuth } from './fake-auth.mjs';

const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, name + '.png'), animations: 'disabled' }); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = (fn, o = {}) => waitFor0(fn, { ...o, timeout: Math.max(o.timeout || 0, 60000) });
const iso = (d) => d.toISOString().slice(0, 10);
const yearsAgo = (n) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - n); return d; };

const P0 = +(process.env.SO_TEST_PORT || 0);
const fa = await new FakeAuth().start(P0 ? P0 + 1 : 0);
const TERMS = fa.termsVersion;
const INV = { reg: fa.newCode(), google: fa.newCode(), confirm: fa.newCode() }; // (the invitation codes: one use each)
fa.addUser({ username: 'Selene', email: 'selene@example.com', password: 'selene-pass-7', birth_date: '1994-03-02', gender: 'female', terms_version: TERMS });
fa.addUser({ username: 'Old_Timer', email: 'old_timer@players.serpents-oath.invalid', password: 'old-timer-pass1' }); // made in the game before: no age / terms

// a small installed game (the account does not need the real one): it reports what the launcher handed it
const keys = await testKeys();
const TRUST = path.join(APP, 'trust.json'), trustBefore = fs.existsSync(TRUST) ? fs.readFileSync(TRUST) : null;
fs.writeFileSync(TRUST, JSON.stringify({ manifestPublicKey: keys.pubPem, note: 'TEST KEY - development only' }, null, 1) + '\n');
process.on('exit', () => { if (trustBefore) fs.writeFileSync(TRUST, trustBefore); else fs.rmSync(TRUST, { force: true }); });
const content = await tmpdir('so-acct-content');
fs.writeFileSync(path.join(content, 'index.html'), `<!doctype html><meta charset="utf-8"><title>game</title><script src="game.js"></script>`);
fs.writeFileSync(path.join(content, 'game.js'), `window.__handed = JSON.stringify({ mode: window.soShell && soShell.mode, session: window.soShell && soShell.session });`);
fs.writeFileSync(path.join(content, 'style.css'), 'body{background:#000}');
fs.writeFileSync(path.join(content, 'fonts.css'), '/* fonts */');
addHercules(content); // every release carries HERCULES Anti-Cheat
const server = await startWorld({ withClips: false, port: P0 });
await publish(server, { content, tag: 'v40', round: 40, key: keys.priv, serial: 4000, launcherLatest: '1.2.0' });
const games = await tmpdir('so-acct-games');
const defaultDir = path.join(games, 'The Serpent\'s Oath');

const RESEND_MS = 4000; // the launcher's "send a new code" wait in this run (a minute in the real one)
const ENV = { SO_LAUNCHER_TEST_AUTH: fa.url, SO_LAUNCHER_FAKE_BROWSER: '1', SO_LAUNCHER_TEST_RESEND_MS: String(RESEND_MS), ...(P0 ? { SO_LAUNCHER_TEST_LOOPBACK_PORTS: [P0 + 2, P0 + 3, P0 + 4].join() } : {}) };
async function launch(userData, { lang = 'en', env = {} } = {}) {
  const r = await launch0({ server, userData, defaultDir, env: { ...ENV, ...env }, account: true, askLang: lang !== 'en' });
  r.page.setDefaultTimeout(60000);
  if (lang !== 'en') { await r.page.waitForSelector('#lmodal', { state: 'visible' }); await r.page.click(`#lmodal [data-l=${lang}]`); await sleep(300); }
  return r;
}
const acct = (page) => page.evaluate(() => ({
  gate: !document.querySelector('#gate').hidden, page: document.querySelector('#g-form')?.dataset.page || '',
  msg: document.querySelector('#g-msg')?.textContent || '', kind: document.querySelector('#g-msg')?.className || '',
  bad: [...document.querySelectorAll('#g-form .g-fld.bad')].map((f) => f.dataset.f).join(),
  errs: Object.fromEntries([...document.querySelectorAll('#g-form .g-fld.bad')].map((f) => [f.dataset.f, f.querySelector('.g-err')?.textContent || ''])),
  busy: document.querySelector('#g-card').classList.contains('busy'), main: !document.querySelector('#main')?.hidden,
  name: document.querySelector('#b-acct')?.hidden ? '' : document.querySelector('#b-acct-name')?.textContent || '',
  logout: !document.querySelector('#logout').hidden, dir: document.documentElement.dir,
  store: document.querySelector('#g-form .g-store')?.textContent || '',
  user: document.querySelector('#g-form input[name=username]') ? 1 : 0,
  invite: document.querySelector('#g-form input[name=inviteCode]') ? 1 : 0,
}));
const onPage = (page, p) => waitFor(async () => { const a = await acct(page); return a.gate && a.page === p && !a.busy ? a : null; }, { what: 'page ' + p });
const signedIn = (page) => waitFor(async () => { const a = await acct(page); return !a.gate && a.logout ? a : null; }, { what: 'signed in' });
const settle = (page) => waitFor(async () => { const a = await acct(page); return !a.busy || !a.gate ? a : null; }, { what: 'not busy' });
// (Roy 09.12) "Sign in / Register": the email step, then the password step or the registration form
const toRegister = async (page, email = 'newcomer@example.com') => { await page.fill('#g-form input[name=email]', email); await page.click('#g-form .g-go'); return onPage(page, 'register'); };
const toPassword = async (page, email) => { await page.fill('#g-form input[name=email]', email); await page.click('#g-form .g-go'); return onPage(page, 'password'); };
const submit = async (page) => { await page.click('#g-form .g-go'); await sleep(250); return settle(page); };
async function fillReg(page, v) {
  if (v.invite != null) await page.fill('#g-form input[name=inviteCode]', v.invite);
  for (const k of ['username', 'email', 'password', 'password2']) if (v[k] != null) await page.fill(`#g-form input[name=${k}]`, v[k]);
  if (v.birth) { const [y, m, d] = v.birth.split('-'); await page.selectOption('#g-form .g-birth [data-part=d]', d); await page.selectOption('#g-form .g-birth [data-part=m]', m); await page.selectOption('#g-form .g-birth [data-part=y]', y); }
  if (v.gender) await page.check(`#g-form input[name=gender][value=${v.gender}]`);
  if (v.terms != null) await page.setChecked('#gf-acceptTerms', v.terms);
}
const vault = (ud) => path.join(ud, 'launcher', 'account.dat');
const setLang = async (page, l) => { await page.click('#lang'); await page.click(`#lang-menu [data-l=${l}]`); await sleep(300); };
// the gender row: Male and Female side by side, together exactly as wide as "Other / prefer not to say" under them
const genderRow = (page) => page.evaluate(() => {
  const r = [...document.querySelectorAll('#g-form .g-pill span')].map((s) => s.getBoundingClientRect());
  if (r.length !== 3) return { ok: false, detail: 'pills: ' + r.length };
  const [m, f, o] = r, near = (x, y) => Math.abs(x - y) <= 1;
  const ok = near(m.top, f.top) && o.top > m.bottom && near(Math.min(m.left, f.left), o.left) && near(Math.max(m.right, f.right), o.right) && near(m.width, f.width) && m.width > 40;
  return { ok, detail: `male ${m.left | 0}-${m.right | 0} female ${f.left | 0}-${f.right | 0} other ${o.left | 0}-${o.right | 0}` };
});
// the three parts (Roy 31.10, the third cut): the cinematic behind the whole window (the clip when the files are there,
// else its poster; as it is: no blur, nothing laid over it but a faint shade at the top and the foot), the sign-in card
// (80% opaque, the video showing through), and top right the crest and the name only (no tagline, no panel, no frame)
const brand = (page) => page.evaluate(() => {
  // (Roy 2.11, v5) no logotype over the video: the Medusa emblem, small, in the card above its heading
  const ce = document.querySelector('#g-card > img.g-crest'), h = ce.getBoundingClientRect(), gh = document.querySelector('#g-h').getBoundingClientRect();
  const g = document.querySelector('#g-bg'), gv = document.querySelector('#g-bg-v'), gs = getComputedStyle(g), vs = getComputedStyle(gv), r = gv.getBoundingClientRect();
  const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight, card = getComputedStyle(document.querySelector('#g-card'));
  const alpha = +(/rgba\([^)]*,\s*([\d.]+)\)/.exec(card.backgroundColor) || [])[1] || 1;
  return { brandGone: !document.querySelector('.g-brand, .g-logotype'), crest: !!ce && ce.complete && ce.naturalWidth > 0 && /medusa-emblem\.png/.test(ce.src), crestH: h.height, crestAbove: h.bottom <= gh.top + 1, tbarTxt: document.querySelector('#tbar').innerText.replace(/\s+/g, ' ').trim(), tbarBg: getComputedStyle(document.querySelector('#tbar')).backgroundImage, panel: !!document.querySelector('#g-cine, .g-cine'),
    bg: { fixed: gs.position === 'fixed', poster: /val-cinematic\.jpg/.test(gs.backgroundImage), paused: gv.paused, t: gv.currentTime, src: gv.currentSrc, still: g.classList.contains('still'), shown: vs.display !== 'none',
      sources: [...gv.querySelectorAll('source')].map((s) => s.getAttribute('src')).join(), muted: gv.muted, loop: gv.loop, fit: vs.objectFit, filter: vs.filter, covers: r.left <= 0 && r.top <= 0 && r.right >= W && r.bottom >= H,
      vw: gv.videoWidth, vh: gv.videoHeight, dur: +gv.duration.toFixed(1) },
    card: { alpha, glass: /blur/.test(card.backdropFilter || card.webkitBackdropFilter || '') } };
});
const HAS_CLIP = fs.existsSync(path.join(APP, 'ui', 'assets', 'val-cinematic.webm'));
// one grid (Roy 31.10): the card stands on the left, 440-620 px wide (the video's left part is behind it, where nothing happens),
// the emblem and the name big across the space right of the card (Roy 31.10: bigger, between the card and the right edge), and the margins to the window's sides and to the title / footer bars are
// the same everywhere (the launcher's --g, 16 px)
const grid = (page) => page.evaluate(() => {
  const R = (q) => document.querySelector(q).getBoundingClientRect();
  const c = R('#g-card'), t = R('#tbar'), f = R('.bbar'), W = document.documentElement.clientWidth;
  const m = [c.left, c.top - t.bottom, f.top - c.bottom].map((x) => Math.round(x * 10) / 10);
  const near = (a, b) => Math.abs(a - b) <= 1;
  return { ok: m.every((x) => near(x, 16)) && c.width >= 439 && c.width <= 621 && c.right < W / 2, m, cw: c.width | 0 };
});
// the launcher's own screen after sign-in: the same outer margins
const mainGrid = (page) => page.evaluate(() => {
  const R = (q) => document.querySelector(q).getBoundingClientRect();
  const a = R('.main > .act'), n = R('.main > .news'), t = R('#tbar'), f = R('.bbar'), W = document.documentElement.clientWidth;
  const l = Math.min(a.left, n.left), r = W - Math.max(a.right, n.right);
  const m = [l, r, Math.min(a.top, n.top) - t.bottom, f.top - Math.max(a.bottom, n.bottom)].map((x) => Math.round(x * 10) / 10);
  return { ok: m.every((x) => Math.abs(x - 16) <= 1), m };
});
// the six code boxes
const otp = (page) => page.evaluate(() => {
  const b = [...document.querySelectorAll('#g-form .g-otp-d')], r = b.map((x) => x.getBoundingClientRect());
  return { n: b.length, v: b.map((x) => x.value).join(''), focus: b.indexOf(document.activeElement), dir: document.querySelector('#g-form .g-otp')?.dir,
    ac: b[0] && b[0].autocomplete, numeric: b.every((x) => x.inputMode === 'numeric'), xs: r.map((q) => Math.round(q.left)), ws: r.map((q) => Math.round(q.width)),
    gaps: r.slice(1).map((q, i) => Math.round(q.left - r[i].right)) };
});
const typeCode = async (page, code) => { await page.click('#g-otp-0'); await page.keyboard.type(code, { delay: 40 }); await sleep(300); return settle(page); };
const pasteCode = async (page, text) => {
  await page.evaluate((t) => { const el = document.querySelector('#g-otp-0'); el.focus(); const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
  await sleep(300); return settle(page);
};
// the form's text against the brightest pixel the cinematic puts behind it (the form's content hidden, a few frames apart)
async function formContrast(app, page) {
  const rect = await page.evaluate(() => { for (const e of document.querySelectorAll('#g-card *')) e.style.visibility = 'hidden'; const r = document.querySelector('#g-card').getBoundingClientRect(); return { x: Math.ceil(r.x) + 14, y: Math.ceil(r.y) + 14, width: Math.floor(r.width) - 28, height: Math.floor(r.height) - 28 }; });
  let bgL = 0;
  // (the first capture can still be the frame from before the content was hidden: it only warms up)
  for (let k = 0; k < 6; k++) {
    await sleep(600);
    const m = await app.evaluate(async ({ BrowserWindow }, r) => {
      const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.isVisible()); const b = (await w.webContents.capturePage(r)).toBitmap(); // (BGRA)
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      let m = 0; for (let i = 0; i < b.length; i += 4) { const l = 0.2126 * lin(b[i + 2]) + 0.7152 * lin(b[i + 1]) + 0.0722 * lin(b[i]); if (l > m) m = l; }
      return m;
    }, rect);
    if (k) bgL = Math.max(bgL, m);
  }
  await page.evaluate(() => { for (const e of document.querySelectorAll('#g-card *')) e.style.visibility = ''; });
  const L = (hex) => { const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
  const ratio = (hex) => (L(hex) + 0.05) / (bgL + 0.05);
  return { bgL: +bgL.toFixed(4), hint: +ratio('#ab9b82').toFixed(2), label: +ratio('#c9b896').toFixed(2), text: +ratio('#f1e6cc').toFixed(2) }; // (the card's --tx-3, --tx-2, --tx)
}

let app, page, a;
try {
  // ============================================================== 1. the first page, the checks, the terms, register
  const ud = await tmpdir('so-acct-ud');
  ({ app, page } = await launch(ud));
  a = await onPage(page, 'signin');
  check('first page: a fresh launcher opens on the sign-in page, the launcher itself hidden', a.gate && !a.main && !a.logout);
  check('first page: "Sign in / Register", the email only, Google (no Facebook: Roy 2.11, v5)', await page.evaluate(() => /Sign in \/ Register/.test(document.querySelector('#g-h').textContent) && [...document.querySelectorAll('#g-form .g-fld')].map((f) => f.dataset.f).join() === 'email' && !!document.querySelector('#g-alt .g-soc.google') && !document.querySelector('#g-alt .g-soc.facebook') && !/facebook/i.test(document.querySelector('#g-card').textContent)));
  const lay = () => page.evaluate(() => {
    const c = document.querySelector('#g-card').getBoundingClientRect(), b = { left: document.documentElement.clientWidth / 2 };
    const f = document.querySelector('#g-form .g-forgot')?.getBoundingClientRect(), r = document.querySelector('#g-form .g-toreg')?.getBoundingClientRect();
    return { left: c.right <= b.left, tabs: !!document.querySelector('#g-tabs, .g-tab[data-v]'), formDir: getComputedStyle(document.querySelector('#g-form')).direction,
      reg: !r && !f, regText: document.querySelector('#g-form .g-switch')?.textContent || '' };
  });
  let L0 = await lay();
  check('layout: the form on the left, the brand on the right; one entry (no switch, no separate register link)', L0.left && !L0.tabs && L0.reg && L0.formDir === 'ltr', JSON.stringify(L0));
  check('first page: says where "remember me" keeps the session', /secure storage|this computer/i.test(a.store), a.store);
  let br = await brand(page);
  check('brand (Roy 2.11, v5): no logotype over the video; the Medusa emblem in the card above the heading, in proportion (56-96 px tall); the title bar empty and see-through over the video', br.brandGone && br.crest && br.crestAbove && br.crestH >= 55 && br.crestH <= 97 && !br.panel && br.tbarBg === 'none' && !/Serpent|Launcher/i.test(br.tbarTxt), JSON.stringify({ crest: br.crest, h: br.crestH | 0, above: br.crestAbove, gone: br.brandGone, panel: br.panel, tbar: br.tbarTxt, tbg: br.tbarBg }));
  check('cinematic: behind the whole window (fixed, covering it, object-fit cover, as it is: no blur), muted, looping, the .webm then the .mp4, the poster under it', br.bg.fixed && br.bg.covers && br.bg.fit === 'cover' && br.bg.filter === 'none' && br.bg.poster && br.bg.muted && br.bg.loop && br.bg.sources === 'assets/val-cinematic.webm,assets/val-cinematic.mp4', JSON.stringify(br.bg));
  check('card: a dark glass, 80% opaque (Roy: "a bit transparent, about 20%, no more"), the video softened behind it', Math.abs(br.card.alpha - 0.8) < 0.011 && br.card.glass, JSON.stringify(br.card));
  if (HAS_CLIP) {
    await waitFor(async () => { const x = await brand(page); return !x.bg.paused && x.bg.t > 0.3; }, { what: 'the cinematic playing', timeout: 20000 }).catch(() => null);
    br = await brand(page);
    check('cinematic: plays by itself (the clip is in the app), 1920x1080, 55-65 s (the fourth cut)', !br.bg.paused && br.bg.t > 0.3 && /val-cinematic\.(webm|mp4)$/.test(br.bg.src) && br.bg.vw === 1920 && br.bg.vh === 1080 && br.bg.dur >= 55 && br.bg.dur <= 65, JSON.stringify({ paused: br.bg.paused, t: br.bg.t, src: br.bg.src, size: `${br.bg.vw}x${br.bg.vh}`, dur: br.bg.dur }));
  } else check('cinematic: no clip in the app yet, the poster shows (no broken frame)', br.bg.poster && br.bg.shown, br.bg.src || 'no source');
  const ct = await formContrast(app, page);
  check('card: the form stays readable over the brightest scene behind it (the text 4.5:1 or more, the labels 3:1, the small print 2:1 against the brightest pixel)', ct.text >= 4.5 && ct.label >= 3 && ct.hint >= 2, JSON.stringify(ct));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await sleep(300);
  await toRegister(page); await page.click('#g-form .g-tosignin'); await onPage(page, 'signin'); // (a redraw)
  br = await brand(page);
  check('reduced motion: the cinematic shows its still, nothing plays', br.bg.still && br.bg.paused && !br.bg.shown && br.bg.poster, JSON.stringify({ still: br.bg.still, paused: br.bg.paused, shown: br.bg.shown, mm: await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches) }));
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await sleep(200);
  await toRegister(page); await page.click('#g-form .g-tosignin'); await onPage(page, 'signin');
  let gr = await grid(page);
  check('grid (en, sign in): the card on the left (440-620 px), the crest and the name in the top right corner, 16 px margins all round', gr.ok, JSON.stringify(gr));
  await shot(page, 'signin-en');
  a = await submit(page);
  check('sign in: an empty email is marked before anything is sent', a.page === 'signin' && /email/.test(a.bad) && /err/.test(a.kind), a.bad);
  await toPassword(page, 'selene@example.com');
  check('password step: Forgot password, Remember me (on by default), no "Create an account" for a known address', await page.evaluate(() => !!document.querySelector('#g-form .g-forgot') && document.querySelector('#gf-remember').checked && !document.querySelector('#g-form .g-toreg')));
  await page.fill('#g-form input[name=password]', 'wrong-pass-1');
  a = await submit(page);
  check('sign in: a wrong password is refused with a message', a.page === 'password' && /err/.test(a.kind) && a.msg.length > 5, a.msg);

  await page.click('#g-form .g-toentry'); await onPage(page, 'signin'); a = await toRegister(page);
  check('register: "Already have an account? Sign in" at the top, the form still on the left', await page.evaluate(() => /Already have an account\?\s*Sign in/.test(document.querySelector('#g-form .g-switch-top')?.textContent || '') && document.querySelector('#g-card').getBoundingClientRect().right <= document.documentElement.clientWidth / 2));
  await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await sleep(150);
  let g = await genderRow(page);
  check('register (en): Male | Female on one line, exactly as wide as "Other / prefer not to say"', g.ok, g.detail);
  gr = await grid(page);
  check('grid (en, register): the taller form stays inside the same card (scrolling in it when it must), its edges still on the grid', gr.ok && await page.evaluate(() => { const c = document.querySelector('#g-card'); return c.scrollHeight <= c.clientHeight + 1 || getComputedStyle(c).overflowY === 'auto'; }), JSON.stringify(gr));
  await shot(page, 'register-en');
  const iv = await page.evaluate(() => { const i = document.querySelector('#g-form input[name=inviteCode]'), f = i?.closest('.g-fld'); return { has: !!i, req: f?.querySelector('label')?.textContent || '', ltr: i && getComputedStyle(i).direction, caps: i && getComputedStyle(i).textTransform, wide: f?.classList.contains('wide'), first: document.querySelector('#g-form .g-fld')?.dataset.f }; });
  check('register: an "Invitation code" field (wide, first, left to right, capitals)', iv.has && iv.req === 'Invitation code' && iv.ltr === 'ltr' && iv.caps === 'uppercase' && iv.wide && iv.first === 'inviteCode', JSON.stringify(iv));
  await page.fill('#g-form input[name=inviteCode]', 'ab cd-23x5'); await page.dispatchEvent('#g-form input[name=inviteCode]', 'input');
  check('register: typed in lower case with spaces, the code shows 8 capitals with no spaces', (await page.inputValue('#g-form input[name=inviteCode]')) === 'ABCD23X5', await page.inputValue('#g-form input[name=inviteCode]'));
  await page.fill('#g-form input[name=inviteCode]', '');
  a = await submit(page);
  check('register: an empty form marks every field (code, username, email, password, date, gender, terms)', ['inviteCode', 'username', 'email', 'password2', 'birthDate', 'gender', 'acceptTerms'].every((f) => a.bad.split(',').includes(f)), a.bad);
  await fillReg(page, { invite: INV.reg.toLowerCase(), username: 'Perseus_7', email: 'perseus@example.com', password: 'Gorgon-shield-77', password2: 'Gorgon-shield-77', birth: iso(yearsAgo(11)), gender: 'male', terms: true });
  a = await submit(page);
  check('register: under 13 is refused (the age gate), with the reason on the date', a.page === 'register' && a.bad === 'birthDate' && /13/.test(a.errs.birthDate), JSON.stringify(a.errs));
  await fillReg(page, { birth: iso(yearsAgo(25)), terms: false });
  a = await submit(page);
  check('register: the terms are required', a.page === 'register' && a.bad === 'acceptTerms', a.bad);
  await page.fill('#g-form input[name=password2]', 'Gorgon-shield-78'); await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await page.setChecked('#gf-acceptTerms', true);
  a = await submit(page);
  check('register: two different passwords are caught', a.bad === 'password2', a.bad);
  await page.fill('#g-form input[name=password]', 'perseus1'); await page.fill('#g-form input[name=password2]', 'perseus1');
  a = await submit(page);
  check('register: a weak password (too simple / the username) is refused', /password/.test(a.bad), a.bad);
  // the terms, read in the launcher
  await page.click('#g-form [data-doc=terms]');
  await page.waitForSelector('#legal', { state: 'visible' });
  const terms = await page.evaluate(() => ({ h: document.querySelector('#legal-h').textContent, n: document.querySelectorAll('#legal-body h3').length, len: document.querySelector('#legal-body').innerText.length, meta: document.querySelector('#legal-meta').textContent }));
  check('terms: the Terms of Service open in the launcher (sections, version, the draft note)', /Terms of Service/.test(terms.h) && terms.n >= 10 && terms.len > 4000 && new RegExp(TERMS).test(terms.meta), JSON.stringify(terms));
  await shot(page, 'terms-en');
  await page.click('#legal [data-doc=privacy]'); await sleep(150);
  check('terms: the Privacy Policy tab', /Privacy Policy/.test(await page.textContent('#legal-h')) && /translation/i.test(await page.textContent('#legal-body')));
  await page.keyboard.press('Escape'); await sleep(200);
  check('terms: Esc closes the reader, the form is kept', !(await page.isVisible('#legal')) && (await page.inputValue('#g-form input[name=username]')) === 'Perseus_7');
  await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await page.fill('#g-form input[name=password2]', 'Gorgon-shield-77');
  await page.fill('#g-form input[name=inviteCode]', 'SHORT');
  a = await submit(page);
  check('register: a code that is not 8 letters and digits is refused on the field', a.page === 'register' && a.bad === 'inviteCode' && /8/.test(a.errs.inviteCode), JSON.stringify(a.errs));
  await page.fill('#g-form input[name=inviteCode]', 'ZZZZZZZZ');
  a = await submit(page);
  check('register: a code the server does not know: no account, the message names the invitation code', a.page === 'register' && /invitation code/i.test(a.msg) && !fa.byName('perseus_7'), a.msg);
  await page.fill('#g-form input[name=inviteCode]', INV.reg.toLowerCase());
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('register: success -> the launcher, the account name and Log out in the footer', a.main && a.name === 'Perseus_7' && a.logout, a.name);
  const mg = await mainGrid(page);
  check('grid: the launcher\'s own screen after sign-in has the same 16 px outer margins', mg.ok, JSON.stringify(mg));
  const per = fa.byName('perseus_7');
  check('register: the server got the date of birth, the gender and the accepted terms version', per && per.profile.gender === 'male' && per.profile.terms_version === TERMS && !!per.profile.terms_accepted_at && per.email === 'perseus@example.com');
  check('register: the invitation code went along as invite_code (upper case) and is used up', fa.log.filter((l) => l.path === '/auth/v1/signup').pop().body.data.invite_code === INV.reg && fa.codes.get(INV.reg) === per.id);
  const rec = fs.existsSync(vault(ud)) ? JSON.parse(fs.readFileSync(vault(ud), 'utf8')) : null;
  const mode = fs.existsSync(vault(ud)) ? (fs.statSync(vault(ud)).mode & 0o777).toString(8) : '';
  check('remember me (on): the session is kept in account.dat (OS-encrypted when the OS offers it, else a 0600 file; no password)', rec && rec.v === 1 && mode === '600' && (rec.enc === 'os' ? !/rt_/.test(rec.data) : /rt_/.test(rec.data)) && !/Gorgon-shield/.test(JSON.stringify(rec)), rec ? `${rec.enc}/${rec.mode} ${mode}` : 'no file');
  await app.close();

  // ============================================================== 2. remember me across a restart; log out
  ({ app, page } = await launch(ud));
  a = await signedIn(page);
  check('remember me: a restart skips the sign-in page (same account)', a.name === 'Perseus_7');
  await page.click('#logout');
  a = await onPage(page, 'signin');
  check('log out: back to the sign-in page, the stored session deleted', !fs.existsSync(vault(ud)) && /ok/.test(a.kind), a.msg);
  check('log out: the refresh token is revoked on the server', fa.log.some((l) => l.path === '/auth/v1/logout'));
  await app.close();
  ({ app, page } = await launch(ud));
  a = await onPage(page, 'signin');
  check('after log out a restart asks again', a.gate);

  // remember me off: by email this time
  await toPassword(page, 'selene@example.com'); await page.fill('#g-form input[name=password]', 'selene-pass-7');
  await page.setChecked('#gf-remember', false);
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('sign in by email with remember me off -> the launcher; nothing on disk', a.name === 'Selene' && !fs.existsSync(vault(ud)));
  await app.close();
  ({ app, page } = await launch(ud));
  a = await onPage(page, 'signin');
  check('remember me off: a restart asks again', a.gate);

  // ============================================================== 3. an older in-game account: finish your account
  await toPassword(page, 'old_timer@players.serpents-oath.invalid'); await page.fill('#g-form input[name=password]', 'old-timer-pass1');
  await page.click('#g-form .g-go');
  a = await onPage(page, 'finish');
  check('finish: an older account (by username) must finish its account first; the username is not asked, nor a code (it is let in)', a.user === 0 && a.invite === 0);
  a = await submit(page);
  check('finish: date, gender and the terms are required', ['birthDate', 'gender', 'acceptTerms'].every((f) => a.bad.split(',').includes(f)), a.bad);
  await fillReg(page, { birth: iso(yearsAgo(30)), gender: 'other', terms: true });
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('finish: done -> the launcher', a.name === 'Old_Timer' && fa.byName('old_timer').profile.terms_version === TERMS);
  await page.click('#logout'); await onPage(page, 'signin');

  // ============================================================== 4. Google: no profile yet -> finish (with a username)
  await page.click('#g-alt .g-soc.google');
  a = await onPage(page, 'finish');
  check('Google: through the browser and back (PKCE), a new account must finish: username asked', a.user === 1);
  check('Google: ... and the invitation code (needs_invite), before everything else', a.invite === 1 && await page.evaluate(() => document.querySelector('#g-form .g-fld')?.dataset.f === 'inviteCode'));
  await shot(page, 'finish-en');
  a = await submit(page);
  check('Google finish: the code is required with the other fields', a.bad.split(',').includes('inviteCode'), a.bad);
  await page.fill('#g-form input[name=inviteCode]', INV.google.toLowerCase());
  await page.fill('#g-form input[name=username]', 'Selene'); // taken
  await fillReg(page, { birth: iso(yearsAgo(20)), gender: 'female', terms: true });
  a = await submit(page);
  check('Google finish: a taken username is refused', a.page === 'finish' && /username/.test(a.bad), a.bad + ' ' + a.msg);
  check('Google finish: the code was not spent on a refused form', fa.codes.get(INV.google) === null);
  await page.fill('#g-form input[name=username]', 'Gaia_Player');
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('Google finish: redeem_invite was called with the code, and the code is used up', fa.redeems && fa.redeems.at(-1) === INV.google && fa.codes.get(INV.google) === fa.byName('gaia_player').id);
  check('Google finish: done -> the launcher as the new name', a.name === 'Gaia_Player');
  await page.click('#logout'); await onPage(page, 'signin');

  // ============================================================== 5. forgot password
  await toPassword(page, 'selene@example.com'); // (Roy 09.12: "Forgot password?" is on the password step)
  await page.click('#g-form .g-forgot');
  a = await onPage(page, 'forgot');
  await page.fill('#g-form input[name=email]', 'selene@example.com');
  await shot(page, 'forgot-en');
  await page.click('#g-form .g-go');
  a = await onPage(page, 'reset');
  const mail = fa.mail.filter((m) => m.kind === 'recovery').pop();
  check('forgot: the reset mail is sent, the page asks for its code and a new password', mail && mail.to === 'selene@example.com' && /ok/.test(a.kind));
  await page.fill('#g-form input[name=code]', mail.code); await page.fill('#g-form input[name=password]', 'Fresh-gorgon-41'); await page.fill('#g-form input[name=password2]', 'Fresh-gorgon-41');
  await page.click('#g-form .g-go');
  a = await signedIn(page);
  check('forgot: the code and a new password sign in', a.name === 'Selene' && fa.byName('selene').password === 'Fresh-gorgon-41');

  // ============================================================== 6. ONLINE (the beta) hands the session to the game
  await page.reload(); await page.waitForSelector('#primary', { state: 'attached' }); await sleep(800);
  // install the small game first (DOWNLOAD)
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#primary').dataset.kind)) === 'install', { what: 'download button' });
  await page.click('#primary'); await page.waitForSelector('#ip-go', { state: 'visible' }); await page.click('#ip-go');
  await waitFor(async () => (await page.evaluate(() => document.querySelector('#primary').dataset.kind)) === 'campaign', { timeout: 90000, what: 'installed' });
  await passHerculesNotice(page);
  await page.click('#online');
  const game = await waitFor(async () => app.windows().find((w) => w.url().includes('/game/index.html')), { timeout: 120000, what: 'online game window' });
  await game.waitForFunction(() => window.__handed, null, { timeout: 30000 });
  const h = JSON.parse(await game.evaluate(() => window.__handed));
  const sel = fa.byName('selene');
  check('ONLINE: the game window gets the signed-in session (online mode, the account\'s id, live tokens)', h.mode === 'online' && h.session && h.session.user.id === sel.id && fa.access.has(h.session.access_token) && fa.refresh.has(h.session.refresh_token), JSON.stringify(h).slice(0, 160));
  const att = fa.attests.at(-1);
  check('ONLINE: the launch gate told the server about HERCULES (hercules_attest: version, protocol, mode online)', att && att.user === sel.id && att.info.mode === 'online' && att.info.protocol === 1 && /^\d+\.\d+\.\d+$/.test(att.info.version), JSON.stringify(att || null).slice(0, 200));
  await app.close();
} catch (e) {
  check('crashed', false, String(e.stack || e).slice(0, 600));
  try { if (page) await page.screenshot({ path: path.join(SHOTS || '/tmp', 'e2e-account-crash.png') }); } catch { /* */ }
  try { await app?.close(); } catch { /* */ }
}

// ============================================================== 7. "Confirm email" on: the code from the mail (Roy 31.10)
fa.confirmEmail = true;
try {
  const ud = await tmpdir('so-acct-confirm');
  ({ app, page } = await launch(ud));
  await onPage(page, 'signin');
  // Spanish first: the gender row there too
  await setLang(page, 'es'); await toRegister(page);
  let g = await genderRow(page);
  check('register (es): Hombre | Mujer exactly as wide as "Otro / prefiero no decirlo"', g.ok, g.detail);
  await setLang(page, 'en'); await onPage(page, 'register');
  await fillReg(page, { invite: INV.confirm, username: 'Ariadne_3', email: 'ariadne@example.com', password: 'Labyrinth-thread-5', password2: 'Labyrinth-thread-5', birth: iso(yearsAgo(22)), gender: 'female', terms: true });
  await page.click('#g-form .g-go');
  a = await onPage(page, 'confirm');
  const cp = () => page.evaluate(() => ({ h: document.querySelector('#g-h').textContent, sub: document.querySelector('#g-sub').textContent, code: document.querySelectorAll('#g-form .g-otp-d').length === 6,
    focus: document.activeElement && document.activeElement.id, rs: document.querySelector('#g-alt .g-resend')?.textContent || '', rdis: !!document.querySelector('#g-alt .g-resend')?.disabled, back: !!document.querySelector('#g-alt .g-back'),
    tabs: !!document.querySelector('#g-tabs, #g-form .g-toreg, #g-form .g-tosignin') }));
  let c = await cp();
  check('confirm: register -> "Check your email": the address, a code field (focused), no tabs, no session yet', /Check your email/.test(c.h) && c.sub.includes('ariadne@example.com') && c.code && c.focus === 'g-otp-0' && !c.tabs && !a.main && !a.logout && fa.byEmail('ariadne@example.com').unconfirmed, JSON.stringify(c));
  check('confirm: "Send a new code" waits, counting down; "Back to sign in" is there', c.rdis && /\d:\d\d/.test(c.rs) && c.back, c.rs);
  const grc = await grid(page);
  check('grid (en, code page): on the same grid', grc.ok, JSON.stringify(grc));
  let o = await otp(page);
  const even = (g) => g.length === 5 && [g[0], g[1], g[3], g[4]].every((x) => Math.abs(x - g[0]) <= 1) && g[2] > g[0] + 4;
  check('code: six boxes, left to right, the same size, evenly spaced (a wider gap in the middle); numeric, one-time-code', o.n === 6 && o.dir === 'ltr' && o.xs.every((x, i) => !i || x > o.xs[i - 1]) && o.ws.every((w) => w === o.ws[0] && w >= 40) && even(o.gaps) && o.numeric && o.ac === 'one-time-code', JSON.stringify(o));
  await page.click('#g-otp-0'); await page.keyboard.type('12', { delay: 40 }); o = await otp(page);
  const typed = o.v === '12' && o.focus === 2;
  await page.keyboard.press('Backspace'); o = await otp(page);
  const back = o.v === '1' && o.focus === 1;
  await page.keyboard.press('ArrowLeft'); const left = (await otp(page)).focus === 0;
  await page.keyboard.press('ArrowRight'); const right = (await otp(page)).focus === 1;
  await page.keyboard.type('x'); o = await otp(page);
  check('code: typing moves on, Backspace goes back, the arrows move, a letter is not taken', typed && back && left && right && o.v === '1' && o.focus === 1, JSON.stringify({ typed, back, left, right, o: o.v }));
  a = await submit(page);
  check('confirm: a code that is not 6 digits is caught before anything is sent', a.bad === 'code' && /6 digits/.test(a.errs.code) && !fa.log.some((l) => l.path === '/auth/v1/verify' && l.body.type === 'signup'), JSON.stringify(a.errs));
  const first = fa.lastCode('ariadne@example.com');
  a = await typeCode(page, first === '000000' ? '111111' : '000000');
  o = await otp(page);
  check('confirm: the sixth digit sends it; a wrong code is refused with a clear message, the boxes marked and emptied for the next try', a.page === 'confirm' && a.bad === 'code' && /isn't right/.test(a.msg) && /err/.test(a.kind) && o.v === '' && o.focus === 0, a.msg + ' | ' + JSON.stringify(o));
  await shot(page, 'confirm-error-en');
  await waitFor(() => page.evaluate(() => !document.querySelector('#g-alt .g-resend').disabled), { what: '"send a new code" ready', timeout: RESEND_MS + 5000 });
  c = await cp();
  check('confirm: after the countdown the button says "Send a new code"', c.rs === 'Send a new code', c.rs);
  await page.click('#g-alt .g-resend'); await settle(page); await sleep(200);
  a = await acct(page); c = await cp();
  const second = fa.lastCode('ariadne@example.com');
  check('confirm: "Send a new code" mails a new code, says so, and waits again', second !== first && /ok/.test(a.kind) && /new code/i.test(a.msg) && c.rdis && /\d:\d\d/.test(c.rs), a.msg + ' | ' + c.rs);
  a = await typeCode(page, first);
  check('confirm: the older code no longer works', a.page === 'confirm' && a.bad === 'code');
  await pasteCode(page, second.slice(0, 3) + ' ' + second.slice(3)); // (a paste fills every box, as some mail apps space it, and sends it)
  a = await signedIn(page);
  check('confirm: the right code -> signed in, the launcher, the account name in the footer', a.name === 'Ariadne_3' && !fa.byEmail('ariadne@example.com').unconfirmed, a.name);
  check('confirm: remember me (from the register form) kept the session', fs.existsSync(vault(ud)));
  await page.click('#logout'); await onPage(page, 'signin');

  // an account that never confirmed: back to sign in, then signing in leads to the same code page (with a new code)
  await toRegister(page, 'theseus@example.com');
  await fillReg(page, { username: 'Theseus_8', email: 'theseus@example.com', password: 'Minotaur-maze-21', password2: 'Minotaur-maze-21', birth: iso(yearsAgo(31)), gender: 'other', terms: true });
  await page.click('#g-form .g-go'); await onPage(page, 'confirm');
  await page.click('#g-alt .g-back');
  a = await onPage(page, 'password');
  check('confirm: "Back to sign in" -> the password step for that address', (await page.textContent('#g-sub')).includes('theseus@example.com'));
  const mails = fa.mail.filter((m) => m.kind === 'confirm').length;
  await page.fill('#g-form input[name=password]', 'Minotaur-maze-21');
  await page.click('#g-form .g-go');
  a = await onPage(page, 'confirm');
  c = await cp();
  check('confirm: signing in (by username) with an unconfirmed address -> the code page, a new code mailed', /isn't confirmed yet/.test(c.sub) && c.sub.includes('theseus@example.com') && fa.mail.filter((m) => m.kind === 'confirm').length === mails + 1, c.sub);
  await typeCode(page, fa.lastCode('theseus@example.com'));
  a = await signedIn(page);
  check('confirm: its code -> signed in', a.name === 'Theseus_8');
  await app.close();
} catch (e) {
  check('confirm crashed', false, String(e.stack || e).slice(0, 600));
  try { if (page) await page.screenshot({ path: path.join(SHOTS || '/tmp', 'e2e-account-confirm-crash.png') }); } catch { /* */ }
  try { await app?.close(); } catch { /* */ }
}

// ============================================================== 8. Hebrew (right to left): the same pages
try {
  const ud = await tmpdir('so-acct-he');
  fa.oauthIdentity.google = { email: 'he.player@gmail.com', name: 'He Player' };
  ({ app, page } = await launch(ud, { lang: 'he', env: { SO_LAUNCHER_TEST_RESEND_MS: '' } })); // (the real minute: the code page's shots show it)
  a = await onPage(page, 'signin');
  check('Hebrew: the sign-in page, in Hebrew, its text right to left (the page itself stays dir ltr: never mirrored)', a.dir === 'ltr' && (await page.evaluate(() => getComputedStyle(document.querySelector('#g-h')).direction)) === 'rtl' && /[֐-׿]/.test(await page.textContent('#g-h')));
  const Lh = await page.evaluate(() => ({ left: document.querySelector('#g-card').getBoundingClientRect().right <= document.documentElement.clientWidth / 2,
    formDir: getComputedStyle(document.querySelector('#g-form')).direction, h: document.querySelector('#g-h')?.textContent || '' }));
  check('Hebrew: the form stays on the left (not mirrored), its text right to left; "כניסה / הרשמה"', Lh.left && Lh.formDir === 'ltr' && /כניסה \/ הרשמה/.test(Lh.h), JSON.stringify(Lh));
  const grs = await grid(page);
  check('grid (he, sign in): the same grid, not mirrored', grs.ok, JSON.stringify(grs));
  await shot(page, 'signin-he');
  const brh = await brand(page);
  check('Hebrew: the Medusa emblem in the card above the heading, no logotype, the cinematic behind the whole window', brh.brandGone && brh.crest && brh.crestAbove && !brh.panel && brh.bg.fixed && brh.bg.covers, JSON.stringify({ crest: brh.crest, above: brh.crestAbove, panel: brh.panel }));
  await toRegister(page);
  await page.fill('#g-form input[name=password]', 'Gorgon-shield-77'); await sleep(150);
  const gh = await genderRow(page);
  check('register (he): זכר | נקבה exactly as wide as "אחר / מעדיפים לא לומר"', gh.ok, gh.detail);
  const grr = await grid(page);
  check('grid (he, register): the same grid, not mirrored', grr.ok, JSON.stringify(grr));
  await shot(page, 'register-he');
  await page.click('#g-form .g-go'); await settle(page);
  await shot(page, 'register-he-errors');
  await page.click('#g-form [data-doc=terms]'); await page.waitForSelector('#legal', { state: 'visible' });
  check('Hebrew: the terms in Hebrew', /תנאי/.test(await page.textContent('#legal-h')));
  await shot(page, 'terms-he');
  await page.keyboard.press('Escape'); await sleep(200);
  // the code page in Hebrew (the address stays left to right)
  await fillReg(page, { username: 'Hermia_5', email: 'hermia@example.com', password: 'Olive-grove-88', password2: 'Olive-grove-88', birth: iso(yearsAgo(19)), gender: 'female', terms: true });
  await page.click('#g-form .g-go');
  await onPage(page, 'confirm');
  const ch = await page.evaluate(() => ({ h: document.querySelector('#g-h').textContent, addr: document.querySelector('#g-sub bdi')?.textContent, dir: document.querySelector('#g-sub bdi')?.dir, codeDir: document.querySelector('#g-form .g-otp')?.dir, xs: [...document.querySelectorAll('#g-form .g-otp-d')].map((b) => b.getBoundingClientRect().left) }));
  check('Hebrew: the code page in Hebrew, the address and the code left to right', /אימייל/.test(ch.h) && ch.addr === 'hermia@example.com' && ch.dir === 'ltr' && ch.codeDir === 'ltr' && ch.xs.length === 6 && ch.xs.every((x, i) => !i || x > ch.xs[i - 1]), JSON.stringify(ch));
  const grh = await grid(page);
  check('grid (he, code page): the same grid, not mirrored', grh.ok, JSON.stringify(grh));
  await shot(page, 'confirm-he');
  await setLang(page, 'en'); await onPage(page, 'confirm'); await shot(page, 'confirm-en');
  await setLang(page, 'he'); await onPage(page, 'confirm');
  a = await typeCode(page, '000000');
  check('Hebrew: a wrong code, in Hebrew', a.bad === 'code' && /[֐-׿]/.test(a.msg), a.msg);
  await page.click('#g-alt .g-back'); await onPage(page, 'password');
  await page.click('#g-form .g-forgot'); await onPage(page, 'forgot');
  await shot(page, 'forgot-he');
  await page.click('#g-alt .g-back'); await onPage(page, 'signin');
  await page.click('#g-alt .g-soc.google');
  a = await onPage(page, 'finish');
  check('Hebrew: "finish your account" after Google', a.user === 1);
  await shot(page, 'finish-he');
  await app.close();
} catch (e) {
  check('Hebrew crashed', false, String(e.stack || e).slice(0, 600));
  try { await app?.close(); } catch { /* */ }
}

await server.stop(); await fa.stop();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
process.exit(fails.length);
